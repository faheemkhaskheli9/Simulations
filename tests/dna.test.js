import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DnaSim, translateCodon, HBB10 } from '../src/sims/dna.js';

const run = (sim, seconds) => { for (let i = 0; i < seconds * 30; i++) sim.step(1 / 30); };
const stat = (sim, key) => sim.stats().find((s) => s.key === key)?.value;
const scenario = (id) => { const s = new DnaSim(); s.loadScenario(id); return s; };

test('the genetic code: start, stop and β-globin codons 1–10', () => {
  assert.equal(translateCodon('AUG'), 'M');
  for (const c of ['UAA', 'UAG', 'UGA']) assert.equal(translateCodon(c), '*');
  assert.equal(translateCodon('UGG'), 'W');
  let p = '';
  for (let k = 0; k < HBB10.length; k += 3) p += translateCodon(HBB10.slice(k, k + 3));
  assert.equal(p, 'MVHLTPEEKS');
});

test('DNA stays paired at body temperature and melts near its predicted Tm', () => {
  const cold = scenario('helix');
  run(cold, 20);
  assert.ok(stat(cold, 'melted') < 15, `melted at 37 °C: ${stat(cold, 'melted')}%`);
  const tm = stat(cold, 'tm');
  const hot = scenario('helix');
  hot.params.temperature = Math.round(tm + 12);
  run(hot, 20);
  assert.ok(stat(hot, 'melted') > 85, `melted at Tm + 12: ${stat(hot, 'melted')}%`);
  const below = scenario('helix');
  below.params.temperature = Math.round(tm - 15);
  run(below, 20);
  assert.ok(stat(below, 'melted') < 20, `melted at Tm − 15: ${stat(below, 'melted')}%`);
});

test('A–T-rich DNA melts first; more salt stabilises the helix', () => {
  const sim = scenario('melting');
  run(sim, 20);
  const open = (a, b) => sim.bps.slice(a, b).filter((p) => !p.c).length / (b - a);
  assert.ok(open(0, 40) > 0.8 && open(40, 80) < 0.2, `AT ${open(0, 40)}, GC ${open(40, 80)}`);
  const salty = scenario('melting');
  salty.params.salt = 1000;
  run(salty, 20);
  assert.ok(stat(salty, 'melted') < stat(sim, 'melted'));
});

test('replication copies both strands: leading continuously, lagging in Okazaki fragments sealed by ligase', () => {
  const sim = scenario('replication');
  run(sim, 40);
  assert.equal(stat(sim, 'status'), 'replication complete');
  assert.equal(stat(sim, 'replicated'), 100);
  assert.ok(sim.rep.frag >= 4, `fragments: ${sim.rep.frag}`);
  assert.equal(stat(sim, 'nicks'), 0);
  for (const p of sim.bps) {
    if (!p.ntR) assert.equal(p.nt, { A: 'T', T: 'A', G: 'C', C: 'G' }[p.t]);
    if (!p.nbR) assert.equal(p.nb, { A: 'T', T: 'A', G: 'C', C: 'G' }[p.b]);
  }
});

test('proofreading and mismatch repair make copying far more accurate', () => {
  const copy = (proof, repair) => {
    const sim = scenario('replication');
    sim.params.errorRate = 0.1;
    sim.params.proofreading = proof;
    sim.params.mismatchRepair = repair;
    run(sim, 40);
    return stat(sim, 'mismatches');
  };
  const sloppy = copy(false, false);
  assert.ok(sloppy >= 5, `errors without proofreading: ${sloppy}`);
  assert.ok(copy(true, true) < sloppy / 4);
});

test('the gene is transcribed and translated into the start of β-globin', () => {
  const sim = scenario('expression');
  run(sim, 60);
  assert.ok(stat(sim, 'mrna') >= 1 && stat(sim, 'proteins') >= 1);
  assert.equal(stat(sim, 'protein'), 'MVHLTPEEKS');
  assert.equal(stat(sim, 'effect'), 'same as wild type');
});

test('one base change (GAG → GTG) gives sickle-cell valine; a deletion causes a frameshift', () => {
  const sickle = scenario('sickle');
  run(sickle, 60);
  assert.equal(stat(sickle, 'protein'), 'MVHLTPVEKS');
  assert.match(stat(sickle, 'effect'), /missense: E7V/);
  const del = scenario('expression');
  del.remove(del.bps[del.features.cds + 7]);
  run(del, 60);
  assert.notEqual(stat(del, 'protein'), 'MVHLTPEEKS');
  assert.ok(stat(del, 'proteins') >= 1);
});

test('a broken promoter or start codon stops expression', () => {
  const noPromoter = scenario('expression');
  for (let k = 0; k < 6; k++) noPromoter.mutate(noPromoter.bps[noPromoter.features.m10 + k], 'G');
  run(noPromoter, 60);
  assert.ok(noPromoter.promoterStrength() < 0.2);
  const normal = scenario('expression');
  run(normal, 60);
  assert.ok(stat(noPromoter, 'mrna') < stat(normal, 'mrna'), `${stat(noPromoter, 'mrna')} vs ${stat(normal, 'mrna')}`);
  const noStart = scenario('expression');
  noStart.mutate(noStart.bps[noStart.features.cds + 1], 'C'); // ATG → ACG
  run(noStart, 60);
  assert.notEqual(stat(noStart, 'protein'), 'MVHLTPEEKS');
});

test('thymine dimers on the template strand block transcription until they are repaired', () => {
  const sim = scenario('uv');
  run(sim, 30);
  assert.equal(stat(sim, 'mrna'), 0);
  assert.match(stat(sim, 'status'), /blocked/);
  sim.energy(20, 0, 100, -1); // photolyase repair light over everything
  assert.equal(stat(sim, 'dimers'), 0);
  run(sim, 30);
  assert.ok(stat(sim, 'mrna') >= 1);
});

test('UV light makes thymine dimers only at adjacent thymines', () => {
  const sim = scenario('helix');
  for (let k = 0; k < 20; k++) sim.energy(10, 0, 100, 0.5);
  for (let i = 0; i < sim.bps.length; i++) {
    const p = sim.bps[i], q = sim.bps[i + 1];
    if (p.dt) assert.ok(p.t === 'T' && q.t === 'T');
    if (p.db) assert.ok(p.b === 'T' && q.b === 'T');
  }
});
