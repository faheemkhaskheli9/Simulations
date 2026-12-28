// Behaviour tests for the Electricity & Magnetism module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ElectroSim } from '../src/sims/electro.js';

const run = (sim, seconds) => { for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60); };
const empty = () => {
  const sim = new ElectroSim();
  sim.loadScenario('dipole');
  sim.charges = [];
  Object.assign(sim.params, { B: 0, Ex: 0, Ey: 0, friction: 0, k: 1, mutual: true });
  return sim;
};

test("Coulomb's law: the field falls off as 1/r² and points away from a positive charge", () => {
  const sim = empty();
  sim.charge(50, 35, 2);
  const [e1] = sim.fieldAt(60, 35), [e2] = sim.fieldAt(70, 35);
  assert.ok(e1 > 0, 'points away');
  assert.ok(Math.abs(e1 / e2 - 4) < 0.05, `ratio ${e1 / e2}`);
  assert.ok(Math.abs(e1 - 2 / 100) < 0.001, `E = ${e1}, k q / r² = 0.02`);
});

test('like charges repel and opposite charges attract', () => {
  const pair = (q2) => {
    const sim = empty();
    sim.charge(45, 35, 5, { fixed: false });
    sim.charge(55, 35, 5 * q2, { fixed: false });
    run(sim, 3);
    return Math.abs(sim.charges[1].x - sim.charges[0].x);
  };
  assert.ok(pair(1) > 10.5, 'like charges move apart');
  assert.ok(pair(-1) < 9.5, 'opposite charges move together');
});

test('without friction the total energy of moving charges is conserved', () => {
  const sim = new ElectroSim();
  sim.loadScenario('coulomb');
  sim.params.friction = 0;
  const e0 = sim.totalEnergy();
  run(sim, 3);
  const e1 = sim.totalEnergy();
  assert.ok(Math.abs(e1 - e0) / Math.abs(e0) < 0.03, `${e0} → ${e1}`);
});

test('a charge in a magnetic field moves in a circle of radius mv/(qB), at constant speed', () => {
  const sim = empty();
  sim.params.B = 1;
  const c = sim.charge(50, 35, 1, { fixed: false, m: 2, vx: 0, vy: -10 });
  let xmin = Infinity, xmax = -Infinity;
  for (let i = 0; i < 60 * 15; i++) { sim.step(1 / 60); xmin = Math.min(xmin, c.x); xmax = Math.max(xmax, c.x); }
  const r = (2 * 10) / 1;
  assert.ok(Math.abs((xmax - xmin) / 2 - r) < 0.5, `radius ${(xmax - xmin) / 2}, expected ${r}`);
  assert.ok(Math.abs(Math.hypot(c.vx, c.vy) - 10) < 1e-6, 'B does no work');
});

test('positive and negative charges circle in opposite directions', () => {
  const sim = empty();
  sim.params.B = 1;
  const p = sim.charge(30, 35, 1, { fixed: false, vx: 5 });
  const n = sim.charge(70, 35, -1, { fixed: false, vx: 5 });
  sim.params.mutual = false;
  sim.step(1 / 60);
  // B out of the page: a positive charge moving right is pushed down the screen (+y), a negative one up.
  assert.ok(p.vy > 0 && n.vy < 0, `vy: + ${p.vy}, − ${n.vy}`);
});

test('the capacitor bends the electron beam towards the positive plate', () => {
  const sim = new ElectroSim();
  sim.loadScenario('capacitor');
  run(sim, 6);
  const past = sim.charges.filter((c) => c.beam && c.x > 72);
  assert.ok(past.length > 0, 'electrons got through');
  for (const e of past) assert.ok(e.y < 33, `y = ${e.y} (positive plate above at y = 24)`);
});

test('the mass spectrometer lands heavier ions farther away, where 60 − 2r predicts', () => {
  const sim = new ElectroSim();
  sim.loadScenario('spectrometer');
  run(sim, 15);
  const means = {};
  for (const m of [1, 2, 3]) {
    const ys = sim.hits.filter((h) => h.m === m).map((h) => h.y);
    assert.ok(ys.length > 0, `mass ${m} landed`);
    means[m] = ys.reduce((a, b) => a + b, 0) / ys.length;
    const r = (m * (sim.params.beamSpeed / Math.sqrt(m))) / Math.abs(sim.params.B);
    assert.ok(Math.abs(means[m] - (60 - 2 * r)) < 1, `mass ${m}: ${means[m]} vs ${60 - 2 * r}`);
  }
  assert.ok(means[1] > means[2] && means[2] > means[3]);
});

test('parallel currents attract, opposite currents repel', () => {
  const gap = (I2) => {
    const sim = empty();
    sim.params.friction = 0;
    sim.wire(40, 35, 3); sim.wire(60, 35, I2);
    run(sim, 2);
    return sim.wires[1].x - sim.wires[0].x;
  };
  assert.ok(gap(3) < 19, 'same direction: closer');
  assert.ok(gap(-3) > 21, 'opposite: farther');
});

test('field lines leave the positive charge and end on the negative one', () => {
  const sim = new ElectroSim();
  sim.loadScenario('dipole');
  const lines = sim.traceLines();
  assert.ok(lines.length >= 8);
  const [p, n] = sim.charges;
  const ending = lines.filter((pts) => (pts[pts.length - 2] - n.x) ** 2 + (pts[pts.length - 1] - n.y) ** 2 < 2);
  assert.ok(ending.length > lines.length / 3, `${ending.length} of ${lines.length} end on the − charge`);
  for (const pts of lines) assert.ok((pts[0] - p.x) ** 2 + (pts[1] - p.y) ** 2 < 2);
});
