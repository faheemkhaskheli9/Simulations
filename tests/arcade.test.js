// Arcade hall logic: booth layout, movement, collisions, targeting and progress.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIMULATIONS } from '../src/sims/index.js';
import {
  layoutBooths, createPlayer, movePlayer, targetBooth, yawTowards, collide,
  BOOTH_RADIUS, PLAYER_RADIUS, HALL_RADIUS, BOOTH_RING,
} from '../src/arcade/hall.js';
import { Progress, XP, LEVEL_XP } from '../src/arcade/progress.js';

const booths = layoutBooths(SIMULATIONS);

test('every simulation gets one booth on the ring, facing the centre', () => {
  assert.equal(booths.length, SIMULATIONS.length);
  assert.deepEqual(booths.map((b) => b.id), SIMULATIONS.map((S) => S.meta.id));
  for (const b of booths) {
    assert.ok(Math.abs(Math.hypot(b.pos[0], b.pos[2]) - BOOTH_RING) < 1e-9);
    const toCentre = [-b.pos[0] / BOOTH_RING, -b.pos[2] / BOOTH_RING];
    assert.ok(Math.abs(b.facing[0] * toCentre[0] + b.facing[2] * toCentre[1] - 1) < 1e-9);
    assert.equal(b.color.length, 3);
  }
  // Neighbours do not overlap.
  const gap = Math.hypot(booths[0].pos[0] - booths[1].pos[0], booths[0].pos[2] - booths[1].pos[2]);
  assert.ok(gap > 2 * BOOTH_RADIUS + 2 * PLAYER_RADIUS);
});

test('walking moves the player forward and strafes sideways', () => {
  const p = createPlayer();
  p.pos = [0, 0, 8];
  p.yaw = 0; // looking towards -z
  movePlayer(p, { x: 0, z: 1 }, 0.5, []);
  assert.ok(Math.abs(p.pos[2] - (8 - 2.25)) < 1e-9);
  movePlayer(p, { x: 1, z: 0 }, 0.5, []);
  assert.ok(p.pos[0] > 2.2);
  const q = { pos: [0, 0, 8], yaw: 0 };
  movePlayer(q, { x: 0, z: 1 }, 0.5, [], true);
  assert.ok(8 - q.pos[2] > 2 * 2.2, 'sprint is faster');
});

test('players cannot walk through booths, the pillar or the wall', () => {
  const b = booths[0];
  const p = { pos: [...b.spot], yaw: yawTowards(b.spot, b.pos), pitch: 0 };
  for (let i = 0; i < 200; i++) movePlayer(p, { x: 0, z: 1 }, 0.05, booths);
  assert.ok(Math.hypot(p.pos[0] - b.pos[0], p.pos[2] - b.pos[2]) >= BOOTH_RADIUS + PLAYER_RADIUS - 1e-9);
  const far = collide([100, 0, 0], booths);
  assert.ok(Math.hypot(far[0], far[2]) <= HALL_RADIUS);
  const mid = collide([0.1, 0, 0], booths);
  assert.ok(Math.hypot(mid[0], mid[2]) > 2.2);
});

test('the booth in front and within reach is targeted', () => {
  const b = booths[3];
  const p = { pos: [...b.spot], yaw: yawTowards(b.spot, b.pos), pitch: 0 };
  assert.equal(targetBooth(p, booths), b);
  p.yaw += Math.PI; // turn around
  assert.notEqual(targetBooth(p, booths), b);
  const away = { pos: [0, 0, 6], yaw: 0, pitch: 0 };
  assert.equal(targetBooth(away, booths), null);
});

test('progress awards XP once per simulation and scenario, unlocks badges and persists', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const pr = new Progress(storage, 3);
  let earned = pr.record('visit', 'gravity');
  assert.deepEqual(earned.map((b) => b.id), ['first']);
  pr.record('visit', 'gravity');
  assert.equal(pr.state.xp, XP.visit);
  pr.record('scenario', 'gravity/solar');
  pr.record('scenario', 'gravity/solar');
  assert.equal(pr.state.xp, XP.visit + XP.scenario);
  for (let i = 0; i < 10; i++) pr.record('param');
  assert.ok(pr.badges.find((b) => b.id === 'tinkerer').earned);
  pr.record('visit', 'dna');
  earned = pr.record('visit', 'cell');
  assert.ok(earned.some((b) => b.id === 'all'));
  const again = new Progress(storage, 3);
  assert.deepEqual(again.state, pr.state);
  assert.equal(again.level, 1 + Math.floor(pr.state.xp / LEVEL_XP));
});

test('corrupt saved progress is ignored', () => {
  const storage = { getItem: () => '{"xp":-5,"visited":[1,"x"],"badges":"no"}', setItem() {} };
  const pr = new Progress(storage);
  assert.equal(pr.state.xp, 0);
  assert.deepEqual(pr.state.visited, ['x']);
  assert.deepEqual(pr.state.badges, []);
  assert.equal(new Progress({ getItem: () => '{oops', setItem() {} }).state.xp, 0);
});
