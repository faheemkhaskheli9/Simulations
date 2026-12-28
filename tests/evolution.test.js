// Behaviour tests for the Natural Selection module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EvolutionSim } from '../src/sims/evolution.js';

const gens = (sim, n) => { const end = sim.time + n; while (sim.time < end) sim.tick(); };

test('moths evolve camouflage: light moths on dark bark get darker', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('camouflage');
  const m0 = sim.meanTrait();
  gens(sim, 60);
  assert.ok(sim.pop.length > 50, 'population survives');
  assert.ok(m0 < 0.25 && sim.meanTrait() > 0.6, `${m0} → ${sim.meanTrait()}`);
});

test('without predators the darkness does not change on average', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('camouflage');
  sim.params.predation = 0;
  sim.params.mutation = 0.02;
  gens(sim, 40);
  assert.ok(Math.abs(sim.meanTrait() - 0.2) < 0.12, `mean ${sim.meanTrait()}`);
});

test('peppered moth: moths darken with the soot and lighten again when the air clears', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('industrial');
  gens(sim, 95);
  const sooty = sim.meanTrait();
  gens(sim, 85);
  assert.ok(sooty > 0.6, `sooty ${sooty}`);
  assert.ok(sim.meanTrait() < 0.35, `clean ${sim.meanTrait()}`);
});

test('two habitats separated by a barrier evolve apart', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('habitats');
  gens(sim, 60);
  const L = sim.pop.filter((o) => o.x < 60), R = sim.pop.filter((o) => o.x >= 60);
  assert.ok(L.length > 30 && R.length > 30);
  assert.ok(sim.meanTrait(R) - sim.meanTrait(L) > 0.4, `${sim.meanTrait(L)} vs ${sim.meanTrait(R)}`);
});

test('genetic drift: a neutral allele fixes or is lost in a small population', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('drift');
  gens(sim, 150);
  const p = sim.genetics().p;
  assert.ok(p === 0 || p === 1, `p = ${p}`);
});

test('Hardy–Weinberg: genotype frequencies match p², 2pq, q²', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('hardy');
  gens(sim, 10);
  const G = sim.genetics(), n = sim.pop.length;
  assert.ok(Math.abs(G.Aa / n - 2 * G.p * (1 - G.p)) < 0.05, `het ${G.Aa / n} vs ${2 * G.p * (1 - G.p)}`);
  assert.ok(Math.abs(G.AA / n - G.p * G.p) < 0.05);
});

test('bacteria evolve resistance and spread into stronger antibiotic', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('resistance');
  const inner = () => sim.pop.filter((o) => Math.abs(o.x - 60) < 15).length;
  assert.equal(inner(), 0);
  gens(sim, 80);
  assert.ok(inner() > 50, `${inner()} in the strongest band`);
  assert.ok(sim.meanTrait() > 0.4);
});

test('without antibiotic, resistance stays low (it has a cost)', () => {
  const run = (drug) => {
    const sim = new EvolutionSim();
    sim.loadScenario('resistance');
    sim.params.drug = drug;
    gens(sim, 60);
    return sim.meanTrait();
  };
  const none = run(0), some = run(1);
  assert.ok(none < 0.3 && none < some / 2, `no drug ${none}, with drug ${some}`);
});

test('a barrier keeps moths and their offspring on their own side', () => {
  const sim = new EvolutionSim();
  sim.loadScenario('habitats');
  const side = new Map(sim.pop.map((o) => [o.id, o.x < 60]));
  gens(sim, 3);
  for (const o of sim.pop) if (side.has(o.id)) assert.equal(o.x < 60, side.get(o.id));
});
