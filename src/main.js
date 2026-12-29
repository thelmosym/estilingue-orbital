import { LEVELS } from './levels.js';
import { OrbitalGame } from './game.js';
import {
  subscribeAuth,
  signInWithGoogle,
  signOutPlayer,
  sanitizeDisplayName,
  fetchPublicLeaderboard,
  saveBestLevelScore,
  getStandaloneUrl
} from './firebase.js';

// DOM references
const canvas = document.getElementById('game-canvas');
const levelSubtitleEl = document.getElementById('level-subtitle');
const levelStripEl = document.getElementById('level-strip');
const hudAttemptsEl = document.getElementById('hud-attempts');
const hudBestEl = document.getElementById('hud-best');
const hudStatusEl = document.getElementById('hud-status');
const authSlotEl = document.getElementById('auth-slot');

const statusBannerEl = document.getElementById('status-banner');
const statusBannerTextEl = document.getElementById('status-banner-text');
const standaloneLinkEl = document.getElementById('standalone-link');
const btnCloseBanner = document.getElementById('btn-close-banner');

const btnSound = document.getElementById('btn-sound');
const soundIconEl = document.getElementById('sound-icon');
const btnReset = document.getElementById('btn-reset');
const btnLeaderboard = document.getElementById('btn-leaderboard');

const victoryOverlayEl = document.getElementById('victory-overlay');
const victoryKickerEl = document.getElementById('victory-kicker');
const victoryTitleEl = document.getElementById('victory-title');
const victoryStarsEl = document.getElementById('victory-stars');
const victoryScoreEl = document.getElementById('victory-score');
const victoryAttemptBonusEl = document.getElementById('victory-attempt-bonus');
const victoryGravityBonusEl = document.getElementById('victory-gravity-bonus');
const victoryFuelBonusEl = document.getElementById('victory-fuel-bonus');
const victorySaveStatusEl = document.getElementById('victory-save-status');
const btnSaveSignin = document.getElementById('btn-save-signin');
const btnReplay = document.getElementById('btn-replay');
const btnNextLevel = document.getElementById('btn-next-level');

const leaderboardDialog = document.getElementById('leaderboard-dialog');
const leaderboardTabsEl = document.getElementById('leaderboard-tabs');
const leaderboardLoadingEl = document.getElementById('leaderboard-loading');
const leaderboardEmptyEl = document.getElementById('leaderboard-empty');
const leaderboardTableEl = document.getElementById('leaderboard-table');
const leaderboardTbodyEl = document.getElementById('leaderboard-tbody');
const leaderboardAuthNoteEl = document.getElementById('leaderboard-auth-note');
const btnRefreshLeaderboard = document.getElementById('btn-refresh-leaderboard');

// App state
let currentUser = null;
let allScores = [];
let sessionBestByLevel = new Map(); // levelId -> { score, stars }
let activeLeaderboardTab = 'overall'; // 'overall' | 1..6
let pendingVictorySave = null; // { levelId, score, stars }

function showBanner(message, { isInfo = false, showStandaloneLink = false } = {}) {
  statusBannerTextEl.textContent = message;
  statusBannerEl.classList.toggle('info', isInfo);
  if (showStandaloneLink) {
    standaloneLinkEl.href = getStandaloneUrl();
    standaloneLinkEl.hidden = false;
  } else {
    standaloneLinkEl.hidden = true;
  }
  statusBannerEl.hidden = false;
}

function hideBanner() {
  statusBannerEl.hidden = true;
}

btnCloseBanner.addEventListener('click', hideBanner);

// Modern Web Guidance: Safari fallback for <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  leaderboardDialog.addEventListener('pointerdown', (e) => {
    pressedOutside = outside(e, leaderboardDialog);
  });
  leaderboardDialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e, leaderboardDialog)) {
      leaderboardDialog.close();
    }
  });
}

leaderboardDialog.addEventListener('close', () => {
  leaderboardDialog.returnValue = '';
});

function getBestForLevel(levelId) {
  const localBest = sessionBestByLevel.get(levelId);
  if (currentUser) {
    const cloudEntry = allScores.find(
      (s) => s.ownerId === currentUser.uid && s.levelId === levelId
    );
    if (cloudEntry && (!localBest || cloudEntry.score >= localBest.score)) {
      return { score: cloudEntry.score, stars: cloudEntry.stars };
    }
  }
  return localBest || null;
}

function renderLevelStrip(activeIndex = game?.levelIndex ?? 0) {
  levelStripEl.innerHTML = '';
  LEVELS.forEach((lvl, idx) => {
    const best = getBestForLevel(lvl.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `level-pill${idx === activeIndex ? ' active' : ''}`;
    btn.setAttribute('aria-label', `Fase ${lvl.id}: ${lvl.name}`);
    btn.innerHTML = `
      <span class="level-pill-num">F${lvl.id}</span>
      <span class="level-pill-stars${best ? '' : ' empty'}">${
        best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) : '☆☆☆'
      }</span>
    `;
    btn.addEventListener('click', () => {
      victoryOverlayEl.hidden = true;
      game.loadLevel(idx);
    });
    levelStripEl.appendChild(btn);
  });
}

function updateBestHud(levelId = game?.level?.id ?? 1) {
  const best = getBestForLevel(levelId);
  hudBestEl.textContent = best ? `${best.score} (${'★'.repeat(best.stars)})` : '—';
}

function renderAuthSlot() {
  authSlotEl.innerHTML = '';
  if (currentUser) {
    const chip = document.createElement('div');
    chip.className = 'user-chip';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'user-chip-name';
    nameSpan.textContent = sanitizeDisplayName(currentUser.displayName);

    const outBtn = document.createElement('button');
    outBtn.type = 'button';
    outBtn.className = 'user-chip-out';
    outBtn.textContent = 'Sair';
    outBtn.addEventListener('click', async () => {
      await signOutPlayer();
      showBanner('Você saiu da sua conta. Continue jogando como visitante!', { isInfo: true });
    });

    chip.append(nameSpan, outBtn);
    authSlotEl.appendChild(chip);
    leaderboardAuthNoteEl.textContent = `Conectado como ${sanitizeDisplayName(currentUser.displayName)}. Suas melhores pontuações por fase são salvas automaticamente.`;
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.textContent = 'Entrar com Google';
    btn.addEventListener('click', () => handleSignInClick());
    authSlotEl.appendChild(btn);
    leaderboardAuthNoteEl.textContent =
      'Visitantes podem jogar e ver o placar livremente. Faça login com o Google para salvar seu recorde.';
  }
}

async function handleSignInClick(afterSignIn) {
  hideBanner();
  const res = await signInWithGoogle();
  if (res.redirected) return;
  if (res.error) {
    if (res.needsStandalone) {
      showBanner(
        'O login com Google precisa abrir em uma janela própria do navegador.',
        { showStandaloneLink: true }
      );
    } else {
      showBanner('Não foi possível concluir o login com o Google. Tente novamente.');
    }
    return;
  }
  if (typeof afterSignIn === 'function') {
    await afterSignIn();
  }
}

async function refreshLeaderboardData() {
  leaderboardLoadingEl.hidden = false;
  leaderboardTableEl.hidden = true;
  leaderboardEmptyEl.hidden = true;

  try {
    allScores = await fetchPublicLeaderboard();
    renderLevelStrip();
    updateBestHud();
    renderLeaderboardTable();
  } catch {
    leaderboardLoadingEl.hidden = true;
    leaderboardEmptyEl.textContent = 'Não foi possível carregar o placar agora. Tente atualizar em instantes.';
    leaderboardEmptyEl.hidden = false;
  }
}

function renderLeaderboardTabs() {
  leaderboardTabsEl.innerHTML = '';
  const tabs = [
    { id: 'overall', label: 'Geral' },
    ...LEVELS.map((l) => ({ id: l.id, label: `Fase ${l.id}` }))
  ];

  tabs.forEach((tab) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = `tab-btn${activeLeaderboardTab === tab.id ? ' active' : ''}`;
    btn.setAttribute('aria-selected', String(activeLeaderboardTab === tab.id));
    btn.textContent = tab.label;
    btn.addEventListener('click', () => {
      activeLeaderboardTab = tab.id;
      renderLeaderboardTabs();
      renderLeaderboardTable();
    });
    leaderboardTabsEl.appendChild(btn);
  });
}

function renderLeaderboardTable() {
  leaderboardLoadingEl.hidden = true;
  let rows = [];

  if (activeLeaderboardTab === 'overall') {
    const byPlayer = new Map();
    for (const s of allScores) {
      const existing = byPlayer.get(s.ownerId) || {
        ownerId: s.ownerId,
        displayName: s.displayName,
        score: 0,
        stars: 0,
        levelsCount: 0
      };
      existing.displayName = s.displayName;
      existing.score += s.score;
      existing.stars += s.stars;
      existing.levelsCount += 1;
      byPlayer.set(s.ownerId, existing);
    }
    rows = Array.from(byPlayer.values()).sort((a, b) => b.score - a.score || b.stars - a.stars);
  } else {
    rows = allScores
      .filter((s) => s.levelId === activeLeaderboardTab)
      .sort((a, b) => b.score - a.score || b.stars - a.stars);
  }

  if (rows.length === 0) {
    leaderboardTableEl.hidden = true;
    leaderboardEmptyEl.textContent =
      'Nenhuma pontuação registrada nesta fase ainda. Seja o primeiro piloto a entrar no placar!';
    leaderboardEmptyEl.hidden = false;
    return;
  }

  leaderboardEmptyEl.hidden = true;
  leaderboardTableEl.hidden = false;
  leaderboardTbodyEl.innerHTML = '';

  rows.slice(0, 30).forEach((row, index) => {
    const tr = document.createElement('tr');
    if (currentUser && row.ownerId === currentUser.uid) {
      tr.className = 'is-me';
    }

    const rankClass = index < 3 ? ` rank-${index + 1}` : '';
    const starsLabel =
      activeLeaderboardTab === 'overall'
        ? `${row.stars} ★`
        : '★'.repeat(row.stars) + '☆'.repeat(3 - row.stars);

    const tdRank = document.createElement('td');
    tdRank.innerHTML = `<span class="rank-badge${rankClass}">${index + 1}</span>`;

    const tdName = document.createElement('td');
    tdName.textContent = row.displayName;

    const tdStars = document.createElement('td');
    tdStars.className = 'table-stars';
    tdStars.textContent = starsLabel;

    const tdScore = document.createElement('td');
    tdScore.className = 'num';
    tdScore.textContent = row.score.toLocaleString('pt-BR');

    tr.append(tdRank, tdName, tdStars, tdScore);
    leaderboardTbodyEl.appendChild(tr);
  });
}

async function persistVictoryScore(levelId, score, stars) {
  victorySaveStatusEl.className = 'save-status';
  victorySaveStatusEl.textContent = 'Salvando melhor pontuação no placar...';
  btnSaveSignin.hidden = true;

  try {
    const result = await saveBestLevelScore(levelId, score, stars);
    if (result.saved) {
      victorySaveStatusEl.className = 'save-status saved';
      victorySaveStatusEl.textContent = 'Novo recorde salvo no placar público!';
      await refreshLeaderboardData();
    } else if (result.improved === false) {
      victorySaveStatusEl.className = 'save-status';
      victorySaveStatusEl.textContent = `Seu recorde anterior nesta fase (${result.bestScore.toLocaleString('pt-BR')} pts) continua no placar.`;
    }
  } catch {
    victorySaveStatusEl.textContent = 'Erro ao salvar no placar. Tente novamente.';
  }
}

// Initialize Canvas Game
const game = new OrbitalGame(canvas, {
  onLevelLoaded(level, attempts) {
    levelSubtitleEl.textContent = `Fase ${level.id} • ${level.name}`;
    hudAttemptsEl.textContent = String(attempts);
    hudStatusEl.textContent = 'Pronto para lançar';
    renderLevelStrip();
    updateBestHud();
  },
  onStatusChange(statusText, attempts) {
    hudAttemptsEl.textContent = String(attempts);
    hudStatusEl.textContent = statusText;
  },
  async onLevelComplete(level, scoreData, attempts) {
    hudAttemptsEl.textContent = String(attempts);
    hudStatusEl.textContent = 'Farol alcançado!';

    const prevLocal = sessionBestByLevel.get(level.id);
    if (!prevLocal || scoreData.total > prevLocal.score) {
      sessionBestByLevel.set(level.id, { score: scoreData.total, stars: scoreData.stars });
    }
    renderLevelStrip();
    updateBestHud();

    // Populate victory card
    victoryKickerEl.textContent = `Fase ${level.id} • ${level.name}`;
    victoryTitleEl.textContent =
      scoreData.stars === 3
        ? 'Órbita Perfeita!'
        : scoreData.stars === 2
          ? 'Estilingue Preciso!'
          : 'Farol Alcançado!';

    victoryScoreEl.textContent = scoreData.total.toLocaleString('pt-BR');
    victoryAttemptBonusEl.textContent = `+${scoreData.attemptBonus}`;
    victoryGravityBonusEl.textContent = `+${scoreData.gravityBonus}`;
    victoryFuelBonusEl.textContent = `+${scoreData.fuelBonus}`;

    const starEls = victoryStarsEl.querySelectorAll('.star');
    starEls.forEach((el) => {
      const n = Number(el.dataset.star);
      el.classList.toggle('earned', n <= scoreData.stars);
    });

    const isLastLevel = level.id === LEVELS.length;
    btnNextLevel.textContent = isLastLevel ? 'Ver Placar Final 🏆' : 'Próxima Fase →';

    pendingVictorySave = { levelId: level.id, score: scoreData.total, stars: scoreData.stars };
    victoryOverlayEl.hidden = false;

    if (currentUser) {
      await persistVictoryScore(level.id, scoreData.total, scoreData.stars);
    } else {
      victorySaveStatusEl.className = 'save-status';
      victorySaveStatusEl.textContent =
        'Entre com o Google para salvar sua melhor pontuação no placar público.';
      btnSaveSignin.hidden = false;
    }
  }
});

game.start();

// Controls
btnSound.addEventListener('click', () => {
  const on = game.toggleSound();
  soundIconEl.textContent = on ? '🔊' : '🔇';
});

btnReset.addEventListener('click', () => {
  victoryOverlayEl.hidden = true;
  game.resetCurrentAttempt(false);
});

btnReplay.addEventListener('click', () => {
  victoryOverlayEl.hidden = true;
  game.loadLevel(game.levelIndex);
});

btnNextLevel.addEventListener('click', () => {
  victoryOverlayEl.hidden = true;
  if (game.levelIndex < LEVELS.length - 1) {
    game.loadLevel(game.levelIndex + 1);
  } else {
    activeLeaderboardTab = 'overall';
    openLeaderboard();
  }
});

btnSaveSignin.addEventListener('click', async () => {
  if (!pendingVictorySave) return;
  const { levelId, score, stars } = pendingVictorySave;
  await handleSignInClick(async () => {
    await persistVictoryScore(levelId, score, stars);
  });
});

async function openLeaderboard() {
  renderLeaderboardTabs();
  leaderboardDialog.showModal();
  await refreshLeaderboardData();
}

btnLeaderboard.addEventListener('click', () => {
  activeLeaderboardTab = game.level.id;
  openLeaderboard();
});

btnRefreshLeaderboard.addEventListener('click', () => {
  refreshLeaderboardData();
});

window.addEventListener('keydown', (e) => {
  if (leaderboardDialog.open) return;
  if (e.key === 'r' || e.key === 'R') {
    victoryOverlayEl.hidden = true;
    game.resetCurrentAttempt(false);
  }
});

// Auth & initial public leaderboard load
subscribeAuth((user) => {
  currentUser = user;
  renderAuthSlot();
  renderLevelStrip();
  updateBestHud();
  if (leaderboardDialog.open) {
    renderLeaderboardTable();
  }
});

renderAuthSlot();
refreshLeaderboardData();
