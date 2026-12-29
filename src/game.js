import { LEVELS, WORLD_WIDTH, WORLD_HEIGHT } from './levels.js';
import {
  PROBE_RADIUS,
  getAsteroidPosition,
  stepProbeRK4,
  checkProbeEvent,
  predictTrajectory,
  calculateLevelScore
} from './physics.js';

const MAX_PULL_DISTANCE = 155;
const MIN_PULL_DISTANCE = 16;

function createStarfield(count = 170) {
  const stars = [];
  let s = 42;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rand() * WORLD_WIDTH,
      y: rand() * WORLD_HEIGHT,
      r: 0.6 + rand() * 1.7,
      baseAlpha: 0.25 + rand() * 0.65,
      twinkleSpeed: 0.8 + rand() * 2.2,
      twinklePhase: rand() * Math.PI * 2,
      hue: rand() > 0.78 ? 195 + rand() * 55 : 220
    });
  }
  return stars;
}

function buildAsteroidShape(seed, radius) {
  const vertices = [];
  const count = 9;
  let s = seed * 997 + 17;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const jitter = 0.76 + rand() * 0.36;
    vertices.push({
      x: Math.cos(angle) * radius * jitter,
      y: Math.sin(angle) * radius * jitter
    });
  }
  return vertices;
}

class SoundSynth {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playLaunch(powerRatio) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190 + powerRatio * 120, now);
    osc.frequency.exponentialRampToValueAtTime(520 + powerRatio * 240, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playCrash() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playVictory() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }
}

export class OrbitalGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;
    this.sound = new SoundSynth();

    this.stars = createStarfield(180);
    this.levelIndex = 0;
    this.level = LEVELS[0];
    this.asteroidShapes = new Map();

    this.simTime = 0;
    this.attempts = 1;
    this.mode = 'aiming'; // 'aiming' | 'flying' | 'won' | 'crashed'
    this.probe = null;
    this.trail = [];
    this.particles = [];
    this.shockwaves = [];

    this.dragging = false;
    this.dragCurrent = null;
    this.launchVector = null;
    this.preview = null;

    this.gravityAccum = 0;
    this.flightTime = 0;
    this.launchPowerRatio = 0;
    this.autoResetTimer = 0;

    this.viewScale = 1;
    this.viewOffsetX = 0;
    this.viewOffsetY = 0;

    this.lastFrameTime = performance.now();
    this.rafId = null;

    this._bindEvents();
  }

  start() {
    this._resize();
    this.loadLevel(0);
    this.lastFrameTime = performance.now();
    this._loop(this.lastFrameTime);
  }

  toggleSound() {
    this.sound.enabled = !this.sound.enabled;
    return this.sound.enabled;
  }

  loadLevel(index) {
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.level = LEVELS[this.levelIndex];
    this.attempts = 1;
    this.simTime = 0;
    this.asteroidShapes.clear();
    for (const ast of this.level.asteroids) {
      this.asteroidShapes.set(ast.seed, buildAsteroidShape(ast.seed, ast.radius));
    }
    this._resetProbeState(true);
    this.callbacks.onLevelLoaded?.(this.level, this.attempts);
  }

  resetCurrentAttempt(incrementAttempt = false) {
    if (incrementAttempt) {
      this.attempts += 1;
    } else if (this.mode === 'won') {
      this.attempts = 1;
    }
    this._resetProbeState(false);
    this.callbacks.onStatusChange?.('Pronto para lançar', this.attempts);
  }

  _resetProbeState(clearParticles) {
    this.mode = 'aiming';
    this.probe = {
      x: this.level.launch.x,
      y: this.level.launch.y,
      vx: 0,
      vy: 0
    };
    this.trail = [];
    if (clearParticles) {
      this.particles = [];
      this.shockwaves = [];
    }
    this.dragging = false;
    this.dragCurrent = null;
    this.launchVector = null;
    this.preview = null;
    this.gravityAccum = 0;
    this.flightTime = 0;
    this.launchPowerRatio = 0;
    this.autoResetTimer = 0;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'aiming') {
        if (this.mode === 'flying' || this.mode === 'crashed') {
          this.resetCurrentAttempt(this.mode === 'flying');
        }
        return;
      }
      const pt = this._clientToWorld(e.clientX, e.clientY);
      this.canvas.setPointerCapture(e.pointerId);
      this.dragging = true;
      this.dragCurrent = pt;
      this._updateAimVector();
      this.callbacks.onStatusChange?.('Mirando trajetória...', this.attempts);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.mode !== 'aiming') return;
      this.dragCurrent = this._clientToWorld(e.clientX, e.clientY);
      this._updateAimVector();
    });

    const releaseHandler = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
      if (this.launchVector && this.launchVector.pullDist >= MIN_PULL_DISTANCE) {
        this._launchProbe();
      } else {
        this.launchVector = null;
        this.preview = null;
        this.callbacks.onStatusChange?.('Pronto para lançar', this.attempts);
      }
    };

    this.canvas.addEventListener('pointerup', releaseHandler);
    this.canvas.addEventListener('pointercancel', releaseHandler);
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    const scaleX = rect.width / WORLD_WIDTH;
    const scaleY = rect.height / WORLD_HEIGHT;
    this.viewScale = Math.min(scaleX, scaleY);
    this.viewOffsetX = (rect.width - WORLD_WIDTH * this.viewScale) * 0.5;
    this.viewOffsetY = (rect.height - WORLD_HEIGHT * this.viewScale) * 0.5;
    this.dpr = dpr;
  }

  _clientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return {
      x: (cx - this.viewOffsetX) / this.viewScale,
      y: (cy - this.viewOffsetY) / this.viewScale
    };
  }

  _updateAimVector() {
    if (!this.dragCurrent) return;
    const dx = this.level.launch.x - this.dragCurrent.x;
    const dy = this.level.launch.y - this.dragCurrent.y;
    const rawDist = Math.hypot(dx, dy);
    const pullDist = Math.min(MAX_PULL_DISTANCE, rawDist);
    if (pullDist < MIN_PULL_DISTANCE) {
      this.launchVector = { pullDist, vx: 0, vy: 0, powerRatio: 0, angle: 0 };
      this.preview = null;
      return;
    }

    const ux = dx / rawDist;
    const uy = dy / rawDist;
    const powerRatio = pullDist / MAX_PULL_DISTANCE;
    const speed = powerRatio * this.level.maxPower;
    const vx = ux * speed;
    const vy = uy * speed;

    this.launchVector = {
      pullDist,
      vx,
      vy,
      powerRatio,
      angle: Math.atan2(uy, ux),
      pullX: this.level.launch.x - ux * pullDist,
      pullY: this.level.launch.y - uy * pullDist
    };

    this.preview = predictTrajectory(
      this.level.launch.x,
      this.level.launch.y,
      vx,
      vy,
      this.simTime,
      this.level
    );
  }

  _launchProbe() {
    this.mode = 'flying';
    this.probe = {
      x: this.level.launch.x,
      y: this.level.launch.y,
      vx: this.launchVector.vx,
      vy: this.launchVector.vy
    };
    this.launchPowerRatio = this.launchVector.powerRatio;
    this.gravityAccum = 0;
    this.flightTime = 0;
    this.trail = [{ x: this.probe.x, y: this.probe.y, speed: Math.hypot(this.probe.vx, this.probe.vy), g: 0 }];
    this.preview = null;

    this._spawnBurst(this.probe.x, this.probe.y, 18, '#38e8ff', 140);
    this.sound.playLaunch(this.launchPowerRatio);
    this.callbacks.onStatusChange?.('Sonda em órbita...', this.attempts);
  }

  _spawnBurst(x, y, count, color, maxSpeed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.45 + Math.random() * 0.55,
        maxLife: 1.0,
        size: 1.6 + Math.random() * 2.8,
        color
      });
    }
  }

  _spawnShockwave(x, y, color, maxRadius) {
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius,
      alpha: 0.9,
      color
    });
  }

  _loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    this._update(dt);
    this._render();

    this.rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _update(dt) {
    this.simTime += dt;

    // Refresh curved trajectory preview continuously while aiming so drifting asteroids stay accurate
    if (this.mode === 'aiming' && this.dragging && this.launchVector && this.launchVector.pullDist >= MIN_PULL_DISTANCE) {
      this.preview = predictTrajectory(
        this.level.launch.x,
        this.level.launch.y,
        this.launchVector.vx,
        this.launchVector.vy,
        this.simTime,
        this.level
      );
    }

    if (this.mode === 'flying' && this.probe) {
      const substeps = 4;
      const subDt = dt / substeps;
      let event = null;
      let latestG = 0;

      for (let s = 0; s < substeps; s++) {
        const next = stepProbeRK4(this.probe, subDt, this.level);
        this.probe.x = next.x;
        this.probe.y = next.y;
        this.probe.vx = next.vx;
        this.probe.vy = next.vy;
        latestG = next.gravityMag;
        this.gravityAccum += next.gravityMag * subDt;
        this.flightTime += subDt;

        event = checkProbeEvent(this.probe.x, this.probe.y, this.simTime - dt + subDt * (s + 1), this.level);
        if (event) break;
      }

      const speed = Math.hypot(this.probe.vx, this.probe.vy);
      this.trail.push({ x: this.probe.x, y: this.probe.y, speed, g: latestG });
      if (this.trail.length > 150) {
        this.trail.shift();
      }

      // Luminous thruster trail particles
      if (Math.random() < 0.78) {
        const highG = latestG > 240;
        this.particles.push({
          x: this.probe.x + (Math.random() - 0.5) * 4,
          y: this.probe.y + (Math.random() - 0.5) * 4,
          vx: -this.probe.vx * 0.08 + (Math.random() - 0.5) * 28,
          vy: -this.probe.vy * 0.08 + (Math.random() - 0.5) * 28,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          size: highG ? 2.6 : 1.9,
          color: highG ? '#ffbe4f' : '#38e8ff'
        });
      }

      if (event) {
        if (event.type === 'beacon') {
          this.mode = 'won';
          this._spawnBurst(this.level.beacon.x, this.level.beacon.y, 46, '#ffbe4f', 240);
          this._spawnBurst(this.level.beacon.x, this.level.beacon.y, 26, '#38e8ff', 180);
          this._spawnShockwave(this.level.beacon.x, this.level.beacon.y, '#34d399', 135);
          this.sound.playVictory();
          const scoreData = calculateLevelScore({
            attempts: this.attempts,
            gravityAccum: this.gravityAccum,
            launchPowerRatio: this.launchPowerRatio,
            flightTime: this.flightTime
          });
          this.callbacks.onLevelComplete?.(this.level, scoreData, this.attempts);
        } else if (event.type === 'crash') {
          this.mode = 'crashed';
          this.autoResetTimer = 0.95;
          const color = event.cause === 'well' ? '#e879f9' : '#fb7185';
          this._spawnBurst(this.probe.x, this.probe.y, 34, color, 210);
          this._spawnShockwave(this.probe.x, this.probe.y, color, 82);
          this.sound.playCrash();
          const msg =
            event.cause === 'asteroid'
              ? 'Colisão com asteroide!'
              : event.cause === 'well'
                ? 'Capturada pelo poço gravitacional!'
                : 'Impacto na superfície planetária!';
          this.callbacks.onStatusChange?.(msg, this.attempts);
        } else if (event.type === 'oob') {
          this.mode = 'crashed';
          this.autoResetTimer = 0.65;
          this.callbacks.onStatusChange?.('Sonda perdida no espaço profundo', this.attempts);
        }
      }
    }

    if (this.mode === 'crashed') {
      this.autoResetTimer -= dt;
      if (this.autoResetTimer <= 0) {
        this.resetCurrentAttempt(true);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 6.5);
      sw.alpha -= dt * 1.45;
      if (sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  _render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const cssW = this.canvas.width / this.dpr;
    const cssH = this.canvas.height / this.dpr;
    ctx.clearRect(0, 0, cssW, cssH);

    // Transform into 1200x720 virtual world coordinates
    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);

    this._drawSpaceBackdrop(ctx);
    this._drawGravityWells(ctx);
    this._drawPlanets(ctx);
    this._drawAsteroids(ctx);
    this._drawBeacon(ctx);
    this._drawLaunchPad(ctx);
    this._drawTrajectoryPreview(ctx);
    this._drawTrail(ctx);
    this._drawProbe(ctx);
    this._drawParticles(ctx);
    this._drawShockwaves(ctx);

    ctx.restore();
  }

  _drawSpaceBackdrop(ctx) {
    // Subtle cosmic nebula wash
    const neb1 = ctx.createRadialGradient(260, 180, 20, 260, 180, 420);
    neb1.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    neb1.addColorStop(1, 'rgba(5, 8, 20, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const neb2 = ctx.createRadialGradient(930, 520, 30, 930, 520, 460);
    neb2.addColorStop(0, 'rgba(168, 85, 247, 0.09)');
    neb2.addColorStop(1, 'rgba(5, 8, 20, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle astrometry grid
    ctx.strokeStyle = 'rgba(148, 179, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 100; x < WORLD_WIDTH; x += 100) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 100; y < WORLD_HEIGHT; y += 100) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }

    // Twinkling stars
    for (const s of this.stars) {
      const alpha = s.baseAlpha * (0.65 + 0.35 * Math.sin(this.simTime * s.twinkleSpeed + s.twinklePhase));
      ctx.fillStyle = `hsla(${s.hue}, 85%, 88%, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawPlanets(ctx) {
    for (const planet of this.level.planets) {
      const { x, y, radius, colorInner, colorOuter, glow, ring } = planet;

      // Gravitational influence contour rings
      const fieldR = radius * 3.1;
      const pulse = 0.5 + 0.5 * Math.sin(this.simTime * 1.8);
      ctx.save();
      ctx.strokeStyle = glow.replace(/[\d.]+\)$/, `${(0.11 + pulse * 0.05).toFixed(3)})`);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(x, y, fieldR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer atmospheric bloom
      const halo = ctx.createRadialGradient(x, y, radius * 0.75, x, y, radius * 2.1);
      halo.addColorStop(0, glow);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Back half of ring
      if (ring) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ring.tilt);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(0, 0, ring.radiusX, ring.radiusY, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Planet sphere
      const grad = ctx.createRadialGradient(
        x - radius * 0.32,
        y - radius * 0.32,
        radius * 0.12,
        x,
        y,
        radius
      );
      grad.addColorStop(0, colorInner);
      grad.addColorStop(0.75, colorOuter);
      grad.addColorStop(1, '#090d1f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rim highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, radius - 0.7, 0, Math.PI * 2);
      ctx.stroke();

      // Front half of ring
      if (ring) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ring.tilt);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(0, 0, ring.radiusX, ring.radiusY, 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  _drawGravityWells(ctx) {
    for (const well of this.level.wells) {
      const { x, y, radius, visualRadius, color } = well;
      ctx.save();
      ctx.translate(x, y);

      // Outer lensing aura
      const aura = ctx.createRadialGradient(0, 0, radius * 0.8, 0, 0, visualRadius * 1.4);
      aura.addColorStop(0, `${color}55`);
      aura.addColorStop(0.45, `${color}22`);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, visualRadius * 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Swirling accretion arcs
      for (let i = 0; i < 3; i++) {
        const rot = this.simTime * (1.2 + i * 0.45) + i * 2.1;
        const r = radius + 14 + i * 18;
        ctx.save();
        ctx.rotate(rot);
        ctx.strokeStyle = i === 0 ? color : 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 2.2 - i * 0.4;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 1.2);
        ctx.stroke();
        ctx.restore();
      }

      // Event horizon singularity core
      ctx.fillStyle = '#04050c';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  _drawAsteroids(ctx) {
    for (const ast of this.level.asteroids) {
      const pos = getAsteroidPosition(ast, this.simTime);
      const verts = this.asteroidShapes.get(ast.seed);
      if (!verts) continue;

      // Subtle drift orbit path hint
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.ellipse(ast.cx, ast.cy, Math.max(2, ast.ampX), Math.max(2, ast.ampY), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(pos.x, pos.y);
      ctx.rotate(pos.rotation);

      ctx.beginPath();
      verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();

      const grad = ctx.createRadialGradient(-ast.radius * 0.3, -ast.radius * 0.3, 2, 0, 0, ast.radius);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.7, '#475569');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Crater accent
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(ast.radius * 0.22, -ast.radius * 0.14, ast.radius * 0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawBeacon(ctx) {
    const { x, y, radius, captureRadius } = this.level.beacon;
    const pulse = (this.simTime * 0.9) % 1;

    ctx.save();
    ctx.translate(x, y);

    // Expanding radar wave
    ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - pulse) * 0.55})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius + pulse * (captureRadius - radius + 16), 0, Math.PI * 2);
    ctx.stroke();

    // Capture halo
    const halo = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, captureRadius);
    halo.addColorStop(0, 'rgba(52, 211, 153, 0.38)');
    halo.addColorStop(0.6, 'rgba(56, 232, 255, 0.12)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, captureRadius, 0, Math.PI * 2);
    ctx.fill();

    // Rotating orbital brackets
    ctx.save();
    ctx.rotate(this.simTime * 0.8);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 7, a - 0.28, a + 0.28);
      ctx.stroke();
    }
    ctx.restore();

    // Beacon core
    const core = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.45, '#6ee7b7');
    core.addColorStop(1, '#059669');
    ctx.fillStyle = core;
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawLaunchPad(ctx) {
    const { x, y } = this.level.launch;
    ctx.save();
    ctx.translate(x, y);

    // Outer launch ring
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Slingshot band while dragging
    if (this.mode === 'aiming' && this.dragging && this.launchVector && this.launchVector.pullDist >= MIN_PULL_DISTANCE) {
      const px = this.launchVector.pullX - x;
      const py = this.launchVector.pullY - y;
      const pct = Math.round(this.launchVector.powerRatio * 100);

      // Tension line
      const bandGrad = ctx.createLinearGradient(px, py, 0, 0);
      bandGrad.addColorStop(0, '#ffbe4f');
      bandGrad.addColorStop(1, '#38e8ff');
      ctx.strokeStyle = bandGrad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(0, 0);
      ctx.stroke();

      // Pull handle
      ctx.fillStyle = '#ffbe4f';
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();

      // Power badge
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText(`${pct}%`, px, py - 15);
    }

    ctx.restore();
  }

  _drawTrajectoryPreview(ctx) {
    if (!this.preview || this.preview.points.length === 0) return;
    const pts = this.preview.points;
    const hitBeacon = this.preview.outcome === 'beacon';
    const hitCrash = this.preview.outcome === 'crash';

    ctx.save();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const t = i / pts.length;
      const alpha = Math.max(0.08, (1 - t) * 0.85);
      const radius = 3.2 - t * 1.6;

      if (hitBeacon) {
        ctx.fillStyle = `rgba(52, 211, 153, ${alpha.toFixed(3)})`;
      } else if (hitCrash && i > pts.length - 6) {
        ctx.fillStyle = `rgba(251, 113, 133, ${alpha.toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(56, 232, 255, ${alpha.toFixed(3)})`;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, radius), 0, Math.PI * 2);
      ctx.fill();
    }

    // Impact or lock-on marker at end of preview
    const last = pts[pts.length - 1];
    if (hitBeacon) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 11, 0, Math.PI * 2);
      ctx.stroke();
    } else if (hitCrash) {
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(last.x - 6, last.y - 6);
      ctx.lineTo(last.x + 6, last.y + 6);
      ctx.moveTo(last.x + 6, last.y - 6);
      ctx.lineTo(last.x - 6, last.y + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawTrail(ctx) {
    if (this.trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const prev = this.trail[i - 1];
      const curr = this.trail[i];
      const ratio = i / this.trail.length;
      const isBoost = curr.g > 240;
      ctx.strokeStyle = isBoost
        ? `rgba(255, 190, 79, ${(ratio * 0.85).toFixed(3)})`
        : `rgba(56, 232, 255, ${(ratio * 0.78).toFixed(3)})`;
      ctx.lineWidth = 1.5 + ratio * 3.5;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawProbe(ctx) {
    if (!this.probe || this.mode === 'crashed') return;
    const { x, y, vx, vy } = this.probe;
    const angle =
      this.mode === 'flying'
        ? Math.atan2(vy, vx)
        : this.launchVector && this.launchVector.pullDist >= MIN_PULL_DISTANCE
          ? this.launchVector.angle
          : -0.45;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Glow
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 16;

    // Sleek probe arrowhead body
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(PROBE_RADIUS + 4, 0);
    ctx.lineTo(-PROBE_RADIUS, -PROBE_RADIUS * 0.82);
    ctx.lineTo(-PROBE_RADIUS * 0.55, 0);
    ctx.lineTo(-PROBE_RADIUS, PROBE_RADIUS * 0.82);
    ctx.closePath();
    ctx.fill();

    // Cyan cockpit core
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.arc(1, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawParticles(ctx) {
    ctx.save();
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawShockwaves(ctx) {
    ctx.save();
    for (const sw of this.shockwaves) {
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
