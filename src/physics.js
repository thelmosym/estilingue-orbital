import { WORLD_WIDTH, WORLD_HEIGHT } from './levels.js';

export const PROBE_RADIUS = 8;
const GRAVITY_SCALE = 105;
const SOFTENING_SQ = 320;
const OUT_OF_BOUNDS_MARGIN = 140;

export function getAsteroidPosition(asteroid, simTime) {
  const angle = simTime * asteroid.speed + asteroid.phase;
  return {
    x: asteroid.cx + Math.cos(angle) * asteroid.ampX,
    y: asteroid.cy + Math.sin(angle) * asteroid.ampY,
    rotation: simTime * (asteroid.speed * 0.65) + asteroid.seed
  };
}

export function computeAcceleration(x, y, level) {
  let ax = 0;
  let ay = 0;
  let gravityMag = 0;

  for (const planet of level.planets) {
    const dx = planet.x - x;
    const dy = planet.y - y;
    const distSq = dx * dx + dy * dy + SOFTENING_SQ;
    const dist = Math.sqrt(distSq);
    const force = (GRAVITY_SCALE * planet.mass) / (distSq * dist);
    ax += dx * force;
    ay += dy * force;
    gravityMag += Math.hypot(dx * force, dy * force);
  }

  for (const well of level.wells) {
    const dx = well.x - x;
    const dy = well.y - y;
    const distSq = dx * dx + dy * dy + SOFTENING_SQ * 0.65;
    const dist = Math.sqrt(distSq);
    const force = (GRAVITY_SCALE * well.mass) / (distSq * dist);
    ax += dx * force;
    ay += dy * force;
    gravityMag += Math.hypot(dx * force, dy * force);
  }

  // Gentle magnetic capture pull inside the beacon halo
  const bdx = level.beacon.x - x;
  const bdy = level.beacon.y - y;
  const bDist = Math.hypot(bdx, bdy);
  if (bDist < level.beacon.captureRadius && bDist > 1) {
    const pull = 780 * (1 - bDist / level.beacon.captureRadius);
    ax += (bdx / bDist) * pull;
    ay += (bdy / bDist) * pull;
  }

  return { ax, ay, gravityMag };
}

export function stepProbeRK4(state, dt, level) {
  const { x, y, vx, vy } = state;

  const k1a = computeAcceleration(x, y, level);
  const k1vx = vx;
  const k1vy = vy;

  const k2a = computeAcceleration(x + k1vx * dt * 0.5, y + k1vy * dt * 0.5, level);
  const k2vx = vx + k1a.ax * dt * 0.5;
  const k2vy = vy + k1a.ay * dt * 0.5;

  const k3a = computeAcceleration(x + k2vx * dt * 0.5, y + k2vy * dt * 0.5, level);
  const k3vx = vx + k2a.ax * dt * 0.5;
  const k3vy = vy + k2a.ay * dt * 0.5;

  const k4a = computeAcceleration(x + k3vx * dt, y + k3vy * dt, level);
  const k4vx = vx + k3a.ax * dt;
  const k4vy = vy + k3a.ay * dt;

  const nx = x + (dt / 6) * (k1vx + 2 * k2vx + 2 * k3vx + k4vx);
  const ny = y + (dt / 6) * (k1vy + 2 * k2vy + 2 * k3vy + k4vy);
  const nvx = vx + (dt / 6) * (k1a.ax + 2 * k2a.ax + 2 * k3a.ax + k4a.ax);
  const nvy = vy + (dt / 6) * (k1a.ay + 2 * k2a.ay + 2 * k3a.ay + k4a.ay);

  return {
    x: nx,
    y: ny,
    vx: nvx,
    vy: nvy,
    gravityMag: k1a.gravityMag
  };
}

export function checkProbeEvent(x, y, simTime, level) {
  const bDist = Math.hypot(x - level.beacon.x, y - level.beacon.y);
  if (bDist <= level.beacon.radius + PROBE_RADIUS * 0.9) {
    return { type: 'beacon' };
  }

  for (const planet of level.planets) {
    const dist = Math.hypot(x - planet.x, y - planet.y);
    if (dist <= planet.radius + PROBE_RADIUS - 1) {
      return { type: 'crash', cause: 'planet', x, y };
    }
  }

  for (const well of level.wells) {
    const dist = Math.hypot(x - well.x, y - well.y);
    if (dist <= well.radius + PROBE_RADIUS - 2) {
      return { type: 'crash', cause: 'well', x, y };
    }
  }

  for (const asteroid of level.asteroids) {
    const pos = getAsteroidPosition(asteroid, simTime);
    const dist = Math.hypot(x - pos.x, y - pos.y);
    if (dist <= asteroid.radius + PROBE_RADIUS - 2) {
      return { type: 'crash', cause: 'asteroid', x, y };
    }
  }

  if (
    x < -OUT_OF_BOUNDS_MARGIN ||
    x > WORLD_WIDTH + OUT_OF_BOUNDS_MARGIN ||
    y < -OUT_OF_BOUNDS_MARGIN ||
    y > WORLD_HEIGHT + OUT_OF_BOUNDS_MARGIN
  ) {
    return { type: 'oob' };
  }

  return null;
}

export function predictTrajectory(startX, startY, vx, vy, startSimTime, level, steps = 115) {
  const points = [];
  const stepDt = 1 / 60;
  const substeps = 3;
  let state = { x: startX, y: startY, vx, vy };
  let t = startSimTime;
  let outcome = 'open';

  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < substeps; s++) {
      state = stepProbeRK4(state, stepDt / substeps, level);
      t += stepDt / substeps;
      const ev = checkProbeEvent(state.x, state.y, t, level);
      if (ev) {
        points.push({ x: state.x, y: state.y });
        outcome = ev.type;
        return { points, outcome };
      }
    }
    if (i % 2 === 0) {
      points.push({ x: state.x, y: state.y });
    }
  }

  return { points, outcome };
}

export function calculateLevelScore({ attempts, gravityAccum, launchPowerRatio, flightTime }) {
  const base = 4000;
  const attemptBonus = Math.max(800, Math.round(3500 - (attempts - 1) * 750));
  const gravityBonus = Math.min(1500, Math.round(gravityAccum * 1.35));
  const fuelBonus = Math.max(
    150,
    Math.min(1000, Math.round((1.15 - launchPowerRatio * 0.55) * 900 - Math.max(0, flightTime - 4.5) * 45))
  );
  const total = Math.max(0, Math.min(10000, base + attemptBonus + gravityBonus + fuelBonus));

  let stars = 1;
  if (total >= 7800) {
    stars = 3;
  } else if (total >= 5800) {
    stars = 2;
  }

  return {
    total,
    stars,
    attemptBonus,
    gravityBonus,
    fuelBonus
  };
}
