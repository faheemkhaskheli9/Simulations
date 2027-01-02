// Behaviour tests for the Neurons & Action Potentials module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NeuronSim } from '../src/sims/neuron.js';

const run = (scenario, params = {}, ms = 100, setup) => {
  const sim = new NeuronSim();
  sim.loadScenario(scenario);
  Object.assign(sim.params, params);
  if (setup) setup(sim);
  let peak = -Infinity;
  while (sim.time < ms) {
    sim.tick();
    peak = Math.max(peak, sim.neurons[0].V[0]);
  }
  return { sim, peak };
};

test('a weak pulse gives no spike; a strong one fires an all-or-nothing spike near +35 mV', () => {
  const weak = run('spike', { amp: 4 }, 30);
  assert.equal(weak.sim.neurons[0].spikes.length, 0);
  assert.ok(weak.peak < -55, `${weak.peak}`);
  const strong = run('spike', { amp: 15 }, 30);
  const bigger = run('spike', { amp: 40 }, 30);
  assert.equal(strong.sim.neurons[0].spikes.length, 1);
  assert.ok(strong.peak > 25 && strong.peak < 50, `${strong.peak}`);
  assert.ok(Math.abs(bigger.peak - strong.peak) < 10, 'the spike height hardly depends on the stimulus');
});

test('the firing rate rises with a steady current', () => {
  const r = (amp) => run('train', { amp }, 400).sim.neurons[0].spikes.length;
  const lo = r(12), hi = r(40);
  assert.ok(lo > 3 && hi > lo * 1.4, `${lo} → ${hi}`);
});

test('spikes travel faster in wider axons and much faster with myelin', () => {
  const v = (diam) => run('axon', { diam }, 60).sim.neurons[0].vel;
  const thin = v(0.5), thick = v(4);
  assert.ok(thin > 3 && thick > thin * 2, `${thin} → ${thick}`);
  const { sim } = run('myelin', {}, 60);
  const [bare, myelinated] = sim.neurons.map((n) => n.vel);
  assert.ok(bare > 5 && myelinated > bare * 2, `${bare} vs ${myelinated}`);
});

test('a second pulse soon after the first fails (refractory period); later it fires', () => {
  assert.equal(run('refractory', { interval: 5 }, 50).sim.neurons[0].spikes.length, 1);
  assert.equal(run('refractory', { interval: 20 }, 50).sim.neurons[0].spikes.length, 2);
});

test('the target fires only when both synaptic inputs arrive together', () => {
  const both = run('summation', {}, 330).sim.neurons[2].spikes;
  const aOnly = run('summation', {}, 330, (s) => { s.synapses[1].w = 0; }).sim.neurons[2].spikes;
  assert.ok(both.length >= 3, `${both}`);
  assert.equal(aOnly.length, 0);
  // Inputs coincide every 80 ms (B fires at half A's rate).
  for (let i = 1; i < both.length; i++) assert.ok(Math.abs(both[i] - both[i - 1] - 80) < 2, `${both}`);
});

test('an inhibitory synapse cancels an excitatory one', () => {
  const { sim } = run('summation', {}, 330, (s) => { s.synapses[1].inhib = true; s.synapses[1].w = 3; s.synapses[0].w = 1.5; });
  const ex = run('summation', {}, 330, (s) => { s.synapses[1].w = 0; s.synapses[0].w = 1.5; }).sim.neurons[2].spikes.length;
  assert.ok(ex >= 6, `${ex}`);
  assert.ok(sim.neurons[2].spikes.length < ex, `${sim.neurons[2].spikes.length} vs ${ex}`);
});

test('activity keeps circulating around the ring', () => {
  const { sim } = run('ring', {}, 600);
  for (const n of sim.neurons) assert.ok(n.spikes.length >= 15, `${sim.neurons.map((x) => x.spikes.length)}`);
});

test('blocking sodium channels stops spikes; voltages stay finite', () => {
  const { sim } = run('train', { gNa: 0, amp: 50 }, 200);
  assert.equal(sim.neurons[0].spikes.length, 0);
  for (const n of sim.neurons) assert.ok(n.V.every(Number.isFinite));
});
