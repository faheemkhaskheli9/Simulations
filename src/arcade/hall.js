// Arcade hall: booth layout, first-person movement and booth targeting.
// Pure logic (no DOM, no WebGL) so it can be tested in Node.

export const HALL_RADIUS = 30; // m, walkable floor
export const BOOTH_RING = 17; // m, booths stand on this circle facing the centre
export const BOOTH_RADIUS = 1.6; // m, collision radius of a booth
export const PLAYER_RADIUS = 0.35; // m
export const EYE_HEIGHT = 1.7; // m
export const WALK = 4.5; // m/s
export const SPRINT = 9; // m/s
export const REACH = 4.5; // m, how close a booth must be to play it
export const AIM = Math.cos((35 * Math.PI) / 180); // booth must lie within 35° of the view

export const CATEGORY_COLORS = {
  Space: [0.35, 0.45, 1.0],
  Matter: [0.95, 0.55, 0.2],
  Classical: [0.95, 0.8, 0.25],
  Earth: [0.25, 0.8, 0.55],
  Life: [0.85, 0.35, 0.75],
};
const FALLBACK_COLOR = [0.7, 0.7, 0.8];

/** One booth per simulation, evenly spaced on a ring and facing the centre. */
export function layoutBooths(simulations) {
  const n = simulations.length;
  return simulations.map((Sim, i) => {
    const a = (i / n) * Math.PI * 2;
    const pos = [Math.sin(a) * BOOTH_RING, 0, -Math.cos(a) * BOOTH_RING];
    const facing = [-Math.sin(a), 0, Math.cos(a)]; // towards the centre
    return {
      index: i,
      id: Sim.meta.id,
      title: Sim.meta.title,
      category: Sim.meta.category,
      color: CATEGORY_COLORS[Sim.meta.category] ?? FALLBACK_COLOR,
      Sim,
      pos,
      facing,
      // Where the player stands to play it: in front of the screen.
      spot: [pos[0] + facing[0] * 3.2, 0, pos[2] + facing[2] * 3.2],
    };
  });
}

/** Horizontal look direction from yaw (0 looks towards -z, positive turns right). */
export function forwardOf(yaw) {
  return [Math.sin(yaw), 0, -Math.cos(yaw)];
}

/** Full view direction from yaw and pitch. */
export function viewDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

/** Yaw that looks from `from` towards `to`. */
export function yawTowards(from, to) {
  return Math.atan2(to[0] - from[0], -(to[2] - from[2]));
}

export function createPlayer() {
  return { pos: [0, 0, 9.5], yaw: Math.PI, pitch: -0.05 }; // by the pillar, facing two booths
}

/**
 * Move the player by an input vector (x: strafe right, z: forward, both −1…1)
 * for `dt` seconds, then resolve collisions with booths and the hall wall.
 */
export function movePlayer(player, input, dt, booths, sprint = false) {
  const len = Math.hypot(input.x, input.z);
  if (len > 0) {
    const speed = (sprint ? SPRINT : WALK) * dt / Math.max(1, len);
    const f = forwardOf(player.yaw);
    const r = [-f[2], 0, f[0]];
    player.pos[0] += (f[0] * input.z + r[0] * input.x) * speed;
    player.pos[2] += (f[2] * input.z + r[2] * input.x) * speed;
  }
  collide(player.pos, booths);
  return player;
}

/** Push a position out of every booth and back inside the hall. */
export function collide(pos, booths) {
  const min = BOOTH_RADIUS + PLAYER_RADIUS;
  for (const b of booths) {
    const dx = pos[0] - b.pos[0], dz = pos[2] - b.pos[2];
    const d = Math.hypot(dx, dz);
    if (d < min) {
      const k = d > 1e-9 ? min / d : 0;
      pos[0] = d > 1e-9 ? b.pos[0] + dx * k : b.pos[0] + b.facing[0] * min;
      pos[2] = d > 1e-9 ? b.pos[2] + dz * k : b.pos[2] + b.facing[2] * min;
    }
  }
  const r = Math.hypot(pos[0], pos[2]), max = HALL_RADIUS - PLAYER_RADIUS;
  if (r > max) {
    pos[0] *= max / r;
    pos[2] *= max / r;
  }
  // The central pillar.
  const pr = Math.hypot(pos[0], pos[2]), pmin = 2.2 + PLAYER_RADIUS;
  if (pr < pmin) {
    if (pr > 1e-9) {
      pos[0] *= pmin / pr;
      pos[2] *= pmin / pr;
    } else pos[2] = pmin;
  }
  return pos;
}

/** The booth the player is looking at and close enough to play, or null. */
export function targetBooth(player, booths) {
  const f = forwardOf(player.yaw);
  let best = null, bestScore = -Infinity;
  for (const b of booths) {
    const dx = b.pos[0] - player.pos[0], dz = b.pos[2] - player.pos[2];
    const d = Math.hypot(dx, dz);
    if (d > REACH + BOOTH_RADIUS) continue;
    const cos = d > 1e-9 ? (dx * f[0] + dz * f[2]) / d : 1;
    if (cos < AIM) continue;
    const score = cos - d * 0.05;
    if (score > bestScore) {
      best = b;
      bestScore = score;
    }
  }
  return best;
}
