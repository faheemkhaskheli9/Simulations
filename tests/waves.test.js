// Behaviour tests for the Waves & Optics ripple tank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WavesSim, NX, NY } from '../src/sims/waves.js';

const run = (sim, frames) => { for (let i = 0; i < frames; i++) sim.step(1 / 60); };
const CY = NY / 2;

/** Positions of local maxima of an array above a fraction of its peak. */
function peaks(a, frac = 0.3) {
  const m = Math.max(...a), out = [];
  for (let i = 2; i < a.length - 2; i++) if (a[i] > frac * m && a[i] > a[i - 1] && a[i] >= a[i + 1] && a[i] > a[i - 2] && a[i] > a[i + 2]) out.push(i);
  return out;
}

test('double slit: bright fringes on the screen are spaced about λL/d', () => {
  const sim = new WavesSim();
  sim.loadScenario('doubleSlit');
  sim.setParam('slitSep', 50);
  run(sim, 800);
  const prof = [...sim.screenProfile()].slice(20, NY - 20);
  const p = peaks(prof).map((i) => i + 20);
  assert.ok(p.length >= 3, `peaks ${p}`);
  const centre = p.reduce((b, y) => (Math.abs(y - CY) < Math.abs(b - CY) ? y : b));
  assert.ok(Math.abs(centre - CY) < 4, `central fringe at ${centre}`);
  const gaps = p.slice(1).map((y, i) => y - p[i]);
  const predicted = sim.stats().find((s) => s.key === 'fringe').value;
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  // λL/d is the small-angle estimate; at these angles real fringes sit a little wider apart.
  assert.ok(mean > predicted * 0.8 && mean < predicted * 1.35, `mean gap ${mean}, predicted ${predicted}`);
});

test('single slit: a narrower slit spreads the light wider (diffraction)', () => {
  const width = (a) => {
    const sim = new WavesSim();
    sim.loadScenario('singleSlit');
    sim.setParam('slitWidth', a);
    run(sim, 800);
    const prof = sim.screenProfile(), m = prof[CY];
    let y = CY;
    while (y < NY - 20 && prof[y] > m / 2) y++;
    return y - CY;
  };
  const narrow = width(10), wide = width(30);
  assert.ok(narrow > wide * 1.3, `half-widths: a=10 → ${narrow}, a=30 → ${wide}`);
});

test('waves travel slower in glass, by the refractive index', () => {
  const reach = (n) => {
    const sim = new WavesSim();
    sim.loadScenario('twoSources');
    sim.sources = [];
    sim.setParam('index', n);
    sim.mat.fill(n > 1 ? 2 : 0);
    sim.splash(110, CY, 2, 1);
    for (let i = 0; i < 120; i++) sim.tick();
    // Farthest cell along the axis that has clearly moved.
    let r = 0;
    for (let x = 110; x < NX - 20; x++) if (Math.abs(sim.u[CY * NX + x]) > 0.01) r = x - 110;
    return r;
  };
  const air = reach(1), glass = reach(2);
  assert.ok(Math.abs(air / glass - 2) < 0.35, `fronts: air ${air}, glass ${glass}`);
});

test('a convex lens brings a plane wave to a focus near its focal length', () => {
  const sim = new WavesSim();
  sim.loadScenario('lens');
  run(sim, 900);
  let best = 0, bx = 0;
  for (let x = 95; x < NX - 25; x++) { const v = sim.I[CY * NX + x]; if (v > best) { best = v; bx = x; } }
  const f = sim.stats().find((s) => s.key === 'focal').value;
  assert.ok(Math.abs(bx - (70 + f)) < 25, `focus at x = ${bx}, lens at 70, f = ${f}`);
  assert.ok(best > 2 * sim.I[CY * NX + 50], 'the focus is brighter than the incoming wave');
});

test('a parabolic mirror focuses the reflected waves at its focus', () => {
  const sim = new WavesSim();
  sim.loadScenario('mirror');
  run(sim, 900);
  const xv = NX - 18 - 2 - 6, f = 45;
  const focus = sim.I[CY * NX + (xv - f)];
  const off = sim.I[(CY + 30) * NX + (xv - f)];
  assert.ok(focus > 2 * off, `focus ${focus}, off-axis ${off}`);
});

test('Doppler: waves bunch up ahead of a moving source and stretch out behind it', () => {
  const sim = new WavesSim();
  sim.loadScenario('doppler');
  sim.setParam('mach', 0.5);
  for (let i = 0; i < 400; i++) sim.tick();
  const sx = Math.round(sim.sources[0].x);
  const crossings = (from, to) => {
    const xs = [];
    for (let x = from; x < to; x++) if (Math.sign(sim.u[CY * NX + x]) !== Math.sign(sim.u[CY * NX + x + 1])) xs.push(x);
    return xs.length > 1 ? (2 * (xs[xs.length - 1] - xs[0])) / (xs.length - 1) : Infinity;
  };
  const ahead = crossings(sx + 3, Math.min(sx + 60, NX - 20));
  const behind = crossings(Math.max(sx - 90, 20), sx - 3);
  const lam = sim.params.lambda;
  assert.ok(Math.abs(ahead - lam * 0.5) < lam * 0.2, `λ ahead ${ahead}, expected ${lam * 0.5}`);
  assert.ok(Math.abs(behind - lam * 1.5) < lam * 0.35, `λ behind ${behind}, expected ${lam * 1.5}`);
});

test('a ripple keeps its energy until it reaches the absorbing border, which then soaks it up', () => {
  const sim = new WavesSim();
  sim.loadScenario('twoSources');
  sim.sources = [];
  sim.splash(NX / 2, CY, 3, 1);
  for (let i = 0; i < 5; i++) sim.tick();
  const e0 = sim.energyTotal();
  for (let i = 0; i < 60; i++) sim.tick();
  const e1 = sim.energyTotal();
  assert.ok(Math.abs(e1 - e0) / e0 < 0.05, `${e0} → ${e1}`);
  for (let i = 0; i < 1200; i++) sim.tick();
  assert.ok(sim.energyTotal() < 0.05 * e0, `left ${sim.energyTotal()} of ${e0}`);
});

test('painted walls and glass can be erased; changing the slits rebuilds only the barrier', () => {
  const sim = new WavesSim();
  sim.loadScenario('doubleSlit');
  const count = (v) => sim.mat.reduce((s, m) => s + ((m & 0x7f) === v ? 1 : 0), 0);
  const walls = count(1);
  sim.add('glass', 150, 40, 6);
  const glass = count(2);
  assert.ok(glass > 50);
  sim.setParam('slitWidth', 12);
  assert.ok(count(1) < walls, 'wider slits leave less wall');
  assert.equal(count(2), glass, 'painted glass survives');
  sim.removeAt(150, 40, 8);
  assert.equal(count(2), 0);
});
