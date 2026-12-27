// Behaviour tests for the Chemical Reactions, Thermodynamics and Fluid Dynamics modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReactionsSim, SPECIES } from '../src/sims/reactions.js';
import { ThermoSim } from '../src/sims/thermo.js';
import { FluidsSim, NX, NY } from '../src/sims/fluids.js';
import { KB } from '../src/sims/gas.js';

const run = (sim, seconds) => { for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60); };
const stat = (sim, key) => sim.stats().find((s) => s.key === key)?.value;

function momentumAndEnergy(sim) {
  let px = 0, py = 0, e = 0;
  for (const p of sim.parts) {
    const m = SPECIES[p.s].m;
    px += m * p.vx; py += m * p.vy; e += 0.5 * m * (p.vx * p.vx + p.vy * p.vy);
  }
  return { px, py, e };
}

// ---------- Chemical Reactions ----------

test('a reactive collision conserves momentum and turns the reaction heat into motion', () => {
  const sim = new ReactionsSim();
  sim.parts = [];
  const a = sim.makePart('A2', 10, 10), b = sim.makePart('B2', 11, 10);
  a.vx = 1; a.vy = 0.2; b.vx = -1.2; b.vy = 0;
  const before = momentumAndEnergy(sim);
  assert.ok(sim.react(a, b, 'AB', 'AB', 5));
  const after = momentumAndEnergy(sim);
  assert.equal(a.s, 'AB'); assert.equal(b.s, 'AB');
  assert.ok(Math.abs(after.px - before.px) < 1e-9 && Math.abs(after.py - before.py) < 1e-9);
  assert.ok(Math.abs(after.e - before.e - 5) < 1e-9, `ΔE = ${after.e - before.e}`);
  // An endothermic step without enough energy does not happen.
  const c = sim.makePart('A2', 20, 20), d = sim.makePart('B2', 21, 20);
  c.vx = 0.01; d.vx = -0.01; c.vy = d.vy = 0;
  assert.equal(sim.react(c, d, 'AB', 'AB', -50), false);
});

test('insulated, the box conserves energy when the reaction heat is zero', () => {
  const sim = new ReactionsSim();
  sim.loadScenario('temperature');
  sim.params.thermostat = false;
  sim.params.dH = 0;
  const e0 = momentumAndEnergy(sim).e;
  run(sim, 4);
  const e1 = momentumAndEnergy(sim).e;
  assert.ok(Math.abs(e1 - e0) / e0 < 1e-6, `${e0} → ${e1}`);
  assert.ok(sim.fwdEvents > 0);
});

test('hotter gas reacts faster (Arrhenius)', () => {
  const made = (T) => {
    const sim = new ReactionsSim();
    sim.loadScenario('temperature');
    sim.params.temperature = T;
    for (const p of sim.parts) { const f = Math.sqrt(T / 300); p.vx *= f; p.vy *= f; }
    run(sim, 4);
    return sim.count('AB');
  };
  const cold = made(300), hot = made(700);
  assert.ok(hot > cold * 1.5, `AB at 300 K: ${cold}, at 700 K: ${hot}`);
});

test('a catalyst speeds the reaction up', () => {
  const made = (cat) => {
    const sim = new ReactionsSim();
    sim.loadScenario('catalyst');
    sim.params.catalyst = cat;
    run(sim, 4);
    return sim.count('AB');
  };
  const without = made(false), withCat = made(true);
  assert.ok(withCat > without * 1.5, `without ${without}, with ${withCat}`);
});

test('a reversible reaction settles at equilibrium, and adding reactant shifts it (Le Chatelier)', () => {
  const sim = new ReactionsSim();
  sim.loadScenario('lechatelier');
  run(sim, 8);
  const ab0 = sim.count('AB');
  assert.ok(sim.count('A2') > 10 && ab0 > 60, `A2 ${sim.count('A2')}, AB ${ab0}`);
  assert.ok(sim.revEvents > 0 && sim.fwdEvents > 0);
  for (let i = 0; i < 80; i++) sim.add('A2', 5 + (i % 50), 5 + Math.floor(i / 50) * 20);
  run(sim, 10);
  assert.ok(sim.count('AB') > ab0 + 15, `AB ${ab0} → ${sim.count('AB')}`);
});

test('an exothermic reaction heats an insulated box; an endothermic one cools it', () => {
  const burn = new ReactionsSim();
  burn.loadScenario('combustion');
  run(burn, 15);
  assert.ok(burn.temperatureNow() > 600, `T = ${burn.temperatureNow()}`);
  assert.ok(burn.count('F') < 20);
  const endo = new ReactionsSim();
  endo.loadScenario('endothermic');
  run(endo, 10);
  assert.ok(endo.temperatureNow() < 500, `T = ${endo.temperatureNow()}`);
});

// ---------- Thermodynamics ----------

test('the measured pressure follows the ideal-gas law (within the excluded-area correction)', () => {
  const sim = new ThermoSim();
  sim.loadScenario('expansion');
  run(sim, 15);
  const ratio = stat(sim, 'PV');
  assert.ok(ratio > 0.95 && ratio < 1.35, `PA/NkT = ${ratio}`);
});

test("Boyle's law: doubling the load roughly halves the area at constant temperature", () => {
  const sim = new ThermoSim();
  sim.loadScenario('boyle');
  run(sim, 12);
  const a1 = W(sim);
  sim.setParam('load', sim.params.load * 2);
  run(sim, 20);
  const a2 = W(sim);
  assert.ok(a2 / a1 > 0.4 && a2 / a1 < 0.65, `A ${a1} → ${a2}`);
  const T = sim.tempOf(sim.parts);
  assert.ok(Math.abs(T - 300) < 60, `T = ${T}`);
});
function W(sim) { return stat(sim, 'A'); }

test('adiabatic compression heats an insulated gas', () => {
  const sim = new ThermoSim();
  sim.loadScenario('adiabatic');
  run(sim, 8);
  const T1 = sim.tempOf(sim.parts);
  sim.setParam('load', 1.5);
  run(sim, 20);
  const T2 = sim.tempOf(sim.parts);
  assert.ok(T2 > T1 * 1.4, `T ${T1} → ${T2}`);
});

test('heat flows from the hot side to the cold side until they match', () => {
  const sim = new ThermoSim();
  sim.loadScenario('heatflow');
  const diff = () => stat(sim, 'TL') - stat(sim, 'TR');
  const d0 = diff();
  run(sim, 30);
  assert.ok(d0 > 600 && Math.abs(diff()) < 150, `ΔT ${d0} → ${diff()}`);
  assert.ok(stat(sim, 'S') > 20, `ΔS = ${stat(sim, 'S')}`);
});

test('free expansion into twice the area raises the entropy by about N k ln 2', () => {
  const sim = new ThermoSim();
  sim.loadScenario('expansion');
  run(sim, 15);
  const N = sim.parts.length, dS = stat(sim, 'S');
  assert.ok(dS > 0.7 * N * Math.LN2 && dS < 1.2 * N * Math.LN2, `ΔS = ${dS}, N ln2 = ${N * Math.LN2}`);
});

test('the heat engine does positive work but stays below the Carnot limit', () => {
  const sim = new ThermoSim();
  sim.loadScenario('engine');
  run(sim, 40);
  assert.ok(sim.cycles >= 2, `cycles ${sim.cycles}`);
  const carnot = 1 - sim.params.coldT / sim.params.hotT;
  assert.ok(sim.lastEff > 0 && sim.lastEff < carnot, `η = ${sim.lastEff}, Carnot ${carnot}`);
});

test('speeds settle into the 2D Maxwell–Boltzmann distribution (⟨v⁴⟩ = 8(kT/m)²)', () => {
  const sim = new ThermoSim();
  sim.loadScenario('expansion');
  run(sim, 10);
  const T = sim.tempOf(sim.parts);
  const v4 = sim.parts.reduce((s, p) => s + (p.vx * p.vx + p.vy * p.vy) ** 2, 0) / sim.parts.length;
  const s2 = (KB * T) / 40;
  // For a 2D Maxwell distribution ⟨v⁴⟩ = 8 (kT/m)².
  assert.ok(Math.abs(v4 / (8 * s2 * s2) - 1) < 0.3, `⟨v⁴⟩ ratio ${v4 / (8 * s2 * s2)}`);
});

// ---------- Fluid Dynamics ----------

const massOf = (sim) => { let m = 0; for (let i = 0; i < sim.f.length; i++) m += sim.f[i]; return m; };

test('a closed cavity conserves mass', () => {
  const sim = new FluidsSim();
  sim.loadScenario('cavity');
  const m0 = massOf(sim);
  run(sim, 3);
  assert.ok(Math.abs(massOf(sim) - m0) / m0 < 1e-4);
});

test('pipe flow develops the parabolic Poiseuille profile (centre ≈ 1.5 × mean)', () => {
  const sim = new FluidsSim();
  sim.loadScenario('channel');
  run(sim, 10);
  const x = Math.floor(NX * 0.7);
  let sum = 0, n = 0;
  for (let y = 1; y < NY - 1; y++) { sum += sim.ux[y * NX + x]; n++; }
  const ratio = sim.ux[(NY >> 1) * NX + x] / (sum / n);
  assert.ok(ratio > 1.35 && ratio < 1.6, `centre/mean = ${ratio}`);
});

test('a cylinder at Re ≈ 70 sheds vortices with a Strouhal number near 0.2', () => {
  const sim = new FluidsSim();
  sim.loadScenario('cylinder');
  run(sim, 12);
  const st = stat(sim, 'St');
  assert.ok(typeof st === 'number' && st > 0.13 && st < 0.28, `St = ${st}`);
  assert.ok(stat(sim, 'Cd') > 0.8);
});

test('a tilted wing feels lift; at low Re the wake stays steady', () => {
  const wing = new FluidsSim();
  wing.loadScenario('airfoil');
  run(wing, 8);
  assert.ok(stat(wing, 'Cl') > 0.3, `Cl = ${stat(wing, 'Cl')}`);
  const slow = new FluidsSim();
  slow.loadScenario('wake');
  run(slow, 10);
  assert.equal(stat(slow, 'St'), '—');
});

test('painting and erasing obstacles changes the solid cells; dye is carried downstream', () => {
  const sim = new FluidsSim();
  sim.loadScenario('draw');
  const solid = () => sim.mask.reduce((s, v) => s + (v === 1 ? 1 : 0), 0);
  const n0 = solid();
  sim.add('cylinder', 100, 32);
  assert.ok(solid() > n0);
  sim.removeAt(100, 32, 6);
  assert.equal(solid(), n0);
  sim.params.streaks = false;
  sim.dye.fill(0);
  sim.add('dye', 70, 32, 3);
  const cx = () => { let s = 0, w = 0; for (let i = 0; i < sim.dye.length; i++) { s += (i % NX) * sim.dye[i]; w += sim.dye[i]; } return s / w; };
  const x0 = cx();
  run(sim, 2);
  assert.ok(cx() > x0 + 5, `dye centre ${x0} → ${cx()}`);
});
