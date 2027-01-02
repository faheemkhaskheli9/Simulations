import { Simulation } from '../core/simulation.js';
import { clamp, TAU } from '../core/math.js';

const W = 120, H = 80;
const SCOPE_Y = 52; // the oscilloscope fills the world below this line
const DT = 0.025; // integration step (ms)
const DX = 0.5; // compartment length (mm)
const GAX = 134; // axial coupling of a squid-sized axon between compartments (mS/cm²)
const NODE = 8; // a myelinated axon has a node of Ranvier every NODE compartments
const SOMA_A = 15; // membrane area of the soma relative to one axon compartment
const G_HILLOCK = 5; // coupling between the soma and the axon's first compartment (the axon hillock)
const E_NA = 50, E_K = -77, E_L = -54.387, V_REST = -65;
const SAMPLE = 5, TRACE_N = 400; // the scope keeps 400 samples, one every 5 steps (50 ms)
const TAU_E = 2, TAU_I = 6, E_EXC = 0, E_INH = -80, G_SYN = 0.1;
const PROBE_COLORS = ['#ffd166', '#4ad8d8', '#ff6b9a'];

// Hodgkin–Huxley rate constants (1/ms) at 6.3 °C; V in mV.
const lin = (x, k) => (Math.abs(x) < 1e-6 ? k : x / (1 - Math.exp(-x / k)));
const am = (v) => 0.1 * lin(v + 40, 10);
const bm = (v) => 4 * Math.exp(-(v + 65) / 18);
const ah = (v) => 0.07 * Math.exp(-(v + 65) / 20);
const bh = (v) => 1 / (1 + Math.exp(-(v + 35) / 10));
const an = (v) => 0.01 * lin(v + 55, 10);
const bn = (v) => 0.125 * Math.exp(-(v + 65) / 80);
const inf = (a, b) => a / (a + b);

/** Voltage to colour: blue at −80 mV, grey at rest, yellow and white near the peak. */
function vColor(v) {
  const t = clamp((v + 80) / 120, 0, 1);
  if (t < 0.125) return `rgb(70,110,${200 + 55 * (1 - t / 0.125) | 0})`;
  const u = (t - 0.125) / 0.875;
  return `rgb(${90 + 165 * u | 0},${110 + 130 * u ** 1.5 | 0},${140 - 90 * u + 150 * u ** 4 | 0})`;
}

const PRESETS = {
  spike: { amp: 10, width: 1, interval: 40, keys: ['V', 'm', 'h', 'n'] },
  train: { amp: 10, width: 1, interval: 40, keys: ['V', 'rate'] },
  axon: { amp: 20, width: 1, interval: 25, keys: ['V', 'V2', 'V3'] },
  myelin: { amp: 20, width: 1, interval: 30, keys: ['vel', 'vel2'] },
  refractory: { amp: 20, width: 1, interval: 8, keys: ['V', 'h', 'n'] },
  summation: { amp: 20, width: 1, interval: 40, keys: ['V', 'V2', 'V3'] },
  ring: { amp: 20, width: 1, interval: 40, keys: ['V', 'V2', 'V3'] },
};

/**
 * Nerve cells built from Hodgkin–Huxley membrane patches joined into cables:
 * action potentials fire at threshold, travel along axons (faster with myelin),
 * cross synapses after a delay and add up in the next cell.
 */
export class NeuronSim extends Simulation {
  static meta = {
    id: 'neuron',
    title: 'Neurons & Action Potentials',
    category: 'Life',
    description:
      'How nerve cells signal: sodium and potassium channels open and close to fire an all-or-nothing spike, the spike travels down the axon (much faster with myelin), rests through a refractory period, and crosses synapses where inputs add up or cancel.',
    model: {
      summary: 'Hodgkin–Huxley membrane equations in a chain of compartments (cable equation), with synapses as conductances that open after a delay.',
      equations: [
        'C·dV/dt = −g_Na·m³h·(V − E_Na) − g_K·n⁴·(V − E_K) − g_L·(V − E_L) + I_axial + I_stim + I_syn',
        'dx/dt = φ·(α_x(V)·(1 − x) − β_x(V)·x) for the gates x = m, h, n; φ = 3^((T − 6.3 °C)/10)',
        'I_axial = g_a·(V_{i−1} − 2V_i + V_{i+1}), g_a ∝ axon diameter (cable equation)',
        'Conduction speed ∝ √diameter without myelin; myelin lowers the capacitance between nodes of Ranvier',
        'I_syn = g_syn(t)·(E_syn − V), g_syn jumps by w after each presynaptic spike and decays with τ = 2 ms (excitatory) or 6 ms (inhibitory)',
      ],
      assumptions: [
        'Units follow the squid giant axon: mV, ms, µA/cm² and mS/cm²; each compartment is 0.5 mm long.',
        'The soma is an isopotential patch with 15 times the area of an axon compartment, joined to the axon through a narrow hillock.',
        'Myelin is modelled as internodes with 2 % of the normal capacitance and leak and no voltage-gated channels.',
        'Voltage is solved implicitly (backward Euler along the cable); the gates use the exact exponential update.',
        'Synapses are lumped at the soma of the target cell; transmitter release is not modelled.',
      ],
      references: [
        'Hodgkin & Huxley (1952), J. Physiol. 117, 500–544',
        'Dayan & Abbott, Theoretical Neuroscience, ch. 5–6',
        'Kandel et al., Principles of Neural Science, ch. 7–9',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 'ms';
    this.background = '#0a0d14';
    this.defineParams([
      { key: 'speed', label: 'Speed (ms of neuron time per second)', type: 'range', min: 0.5, max: 100, value: 10, log: true },
      { key: 'amp', label: 'Stimulus current (µA/cm²)', type: 'range', min: 0, max: 50, step: 0.5, value: 10 },
      { key: 'width', label: 'Pulse width (ms)', type: 'range', min: 0.1, max: 10, step: 0.1, value: 1 },
      { key: 'interval', label: 'Time between pulses (ms)', type: 'range', min: 1, max: 100, step: 0.5, value: 40 },
      { key: 'gNa', label: 'Sodium conductance g_Na (mS/cm²)', type: 'range', min: 0, max: 240, step: 1, value: 120 },
      { key: 'gK', label: 'Potassium conductance g_K (mS/cm²)', type: 'range', min: 0, max: 72, step: 0.5, value: 36 },
      { key: 'gL', label: 'Leak conductance g_L (mS/cm²)', type: 'range', min: 0, max: 2, step: 0.01, value: 0.3 },
      { key: 'temp', label: 'Temperature (°C)', type: 'range', min: 0, max: 40, step: 0.1, value: 6.3 },
      { key: 'diam', label: 'Axon diameter (× squid axon)', type: 'range', min: 0.2, max: 4, step: 0.05, value: 1 },
      { key: 'synW', label: 'Synapse strength (×)', type: 'range', min: 0, max: 3, step: 0.05, value: 1 },
    ]);
    this.spawnKinds = [
      { id: 'neuron', label: 'Neuron' },
      { id: 'myelinated', label: 'Myelinated neuron' },
      { id: 'electrode', label: 'Stimulating electrode' },
    ];
    this.scenarios = [
      { id: 'spike', label: 'One action potential: channels and gates' },
      { id: 'train', label: 'Steady current: a train of spikes' },
      { id: 'axon', label: 'A spike travelling along an axon' },
      { id: 'myelin', label: 'Myelin: saltatory conduction vs. a bare axon' },
      { id: 'refractory', label: 'Refractory period: paired pulses' },
      { id: 'summation', label: 'Synapses: two inputs add up' },
      { id: 'ring', label: 'A ring of neurons that keeps firing' },
    ];
    this.energyTool = { label: 'Depolarise (excite)', negLabel: 'Hyperpolarise (inhibit)' };
    this.loadScenario('spike');
  }

  bounds() {
    return { x: 0, y: 0, w: W, h: H };
  }

  // ---------- building ----------

  makeNeuron(x, y, angle, n, { myelin = false, len = n * 1.0, label = '' } = {}) {
    n = clamp(n | 0, 4, 160);
    const V = new Array(n).fill(V_REST);
    const m0 = inf(am(V_REST), bm(V_REST)), h0 = inf(ah(V_REST), bh(V_REST)), n0 = inf(an(V_REST), bn(V_REST));
    const nr = {
      id: this.nextId++, x, y, angle, n, len, myelin, label,
      V, m: new Array(n).fill(m0), h: new Array(n).fill(h0), g: new Array(n).fill(n0),
      gE: 0, gI: 0, spikes: [], up: false, endUp: false, upA: false, tA: null, vel: 0,
    };
    this.neurons.push(nr);
    return nr;
  }

  electrode(nr, comp = 0, mode = 'train', t0 = 2, gain = 1) {
    const e = { id: this.nextId++, nid: nr.id, comp: clamp(comp | 0, 0, nr.n - 1), mode, t0, gain, I: 0 };
    this.electrodes.push(e);
    return e;
  }

  synapse(a, b, w, { inhib = false, delay = 1.5 } = {}) {
    const s = { id: this.nextId++, from: a.id, to: b.id, w, inhib, delay, pending: [] };
    this.synapses.push(s);
    return s;
  }

  loadScenario(id) {
    super.loadScenario(id);
    this.rng.seed(7);
    const pr = PRESETS[id] ?? PRESETS.spike;
    Object.assign(this.params, { amp: pr.amp, width: pr.width, interval: pr.interval, gNa: 120, gK: 36, gL: 0.3, temp: 6.3, diam: 1, synW: 1 });
    this.neurons = []; this.electrodes = []; this.synapses = [];
    this.chartKeys = pr.keys;
    this.tt = 0; this.steps = 0; // tt: the integrator's clock (ms), trailing this.time by under one step
    let probes;
    if (id === 'train') {
      const a = this.makeNeuron(14, 24, 0, 40, { len: 92 });
      this.electrode(a, 0, 'step', 5);
      probes = [[a, 0, 'Soma'], [a, 39, 'Axon end']];
    } else if (id === 'axon') {
      const a = this.makeNeuron(8, 24, 0, 100, { len: 104 });
      this.electrode(a, 0, 'train', 2);
      probes = [[a, 0, 'Soma'], [a, 50, 'Middle (25 mm)'], [a, 96, 'End (48 mm)']];
    } else if (id === 'myelin') {
      const a = this.makeNeuron(8, 14, 0, 100, { len: 104, label: 'Bare axon' });
      const b = this.makeNeuron(8, 36, 0, 100, { len: 104, myelin: true, label: 'Myelinated axon' });
      this.electrode(a, 0, 'train', 2); this.electrode(b, 0, 'train', 2);
      probes = [[a, 96, 'End, bare'], [b, 96, 'End, myelinated']];
    } else if (id === 'refractory') {
      const a = this.makeNeuron(14, 24, 0, 40, { len: 92 });
      this.electrode(a, 0, 'pair', 5);
      probes = [[a, 0, 'Soma']];
    } else if (id === 'summation') {
      const A = this.makeNeuron(8, 10, 0.32, 24, { len: 40, label: 'Input A' });
      const B = this.makeNeuron(8, 42, -0.32, 24, { len: 40, label: 'Input B' });
      const C = this.makeNeuron(56, 26, 0, 40, { len: 58, label: 'Target' });
      this.electrode(A, 0, 'train', 5); this.electrode(B, 0, 'train2', 5);
      this.synapse(A, C, 0.75); this.synapse(B, C, 0.75);
      probes = [[C, 0, 'Target soma'], [A, 0, 'Input A'], [B, 0, 'Input B']];
    } else if (id === 'ring') {
      const k = 6, cx = 60, cy = 26, R = 20, ns = [];
      for (let i = 0; i < k; i++) {
        const a0 = (i / k) * TAU - Math.PI / 2, a1 = ((i + 1) / k) * TAU - Math.PI / 2;
        const x = cx + R * Math.cos(a0), y = cy + R * Math.sin(a0);
        const tx = cx + R * Math.cos(a1), ty = cy + R * Math.sin(a1);
        const d = Math.hypot(tx - x, ty - y) - 3.5;
        ns.push(this.makeNeuron(x, y, Math.atan2(ty - y, tx - x), 16, { len: d, label: `N${i + 1}` }));
      }
      for (let i = 0; i < k; i++) this.synapse(ns[i], ns[(i + 1) % k], 2, { delay: 2 });
      this.electrode(ns[0], 0, 'pulse', 2);
      probes = [[ns[0], 0, 'N1'], [ns[2], 0, 'N3'], [ns[4], 0, 'N5']];
    } else {
      const a = this.makeNeuron(14, 24, 0, 40, { len: 92 });
      this.electrode(a, 0, 'train', 5);
      probes = [[a, 0, 'Soma'], [a, 39, 'Axon end']];
    }
    this.probes = probes.map(([nr, comp, label], i) => ({ nid: nr.id, comp, label, color: PROBE_COLORS[i] }));
    this.trace = this.probes.map(() => []);
  }

  saveState() {
    return {
      chartKeys: this.chartKeys, tt: this.tt, steps: this.steps, nextId: this.nextId,
      neurons: this.neurons.map((n) => ({ ...n, spikes: [...n.spikes] })),
      electrodes: this.electrodes.map((e) => ({ ...e })),
      synapses: this.synapses.map((s) => ({ ...s, pending: [...s.pending] })),
      probes: this.probes.map((p) => ({ ...p })),
      trace: this.trace.map((t) => [...t]),
    };
  }

  loadState(st) {
    const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
    this.chartKeys = Array.isArray(st.chartKeys) ? st.chartKeys : ['V'];
    this.tt = num(st.tt); this.steps = num(st.steps);
    this.neurons = (st.neurons ?? []).filter((n) => Array.isArray(n.V) && n.V.length >= 2).map((n) => ({
      ...n, V: [...n.V], m: [...n.m], h: [...n.h], g: [...n.g], spikes: [...(n.spikes ?? [])], n: n.V.length,
    }));
    this.electrodes = (st.electrodes ?? []).map((e) => ({ ...e }));
    this.synapses = (st.synapses ?? []).map((s) => ({ ...s, pending: [...(s.pending ?? [])] }));
    this.probes = (st.probes ?? []).map((p) => ({ ...p }));
    this.trace = this.probes.map((_, i) => [...(st.trace?.[i] ?? [])]);
    const ids = [...this.neurons, ...this.electrodes, ...this.synapses].map((o) => o.id + 1);
    this.nextId = Math.max(num(st.nextId, 1), 1, ...ids);
  }

  byId(id) {
    return this.neurons.find((n) => n.id === id);
  }

  isNode(nr, i) {
    return !nr.myelin || i === 0 || i % NODE === 0 || i === nr.n - 1;
  }

  // ---------- physics ----------

  /** Stimulus current (µA/cm²) an electrode delivers at time t. */
  stimAt(e, t) {
    const P = this.params, amp = P.amp * e.gain, s = t - e.t0;
    if (s < 0) return 0;
    if (e.mode === 'step') return amp;
    if (e.mode === 'pulse') return s < P.width ? amp : 0;
    if (e.mode === 'pair') {
      const period = Math.max(60, 3 * P.interval + P.width), q = s % period;
      return q < P.width || (q >= P.interval && q < P.interval + P.width) ? amp : 0;
    }
    const iv = e.mode === 'train2' ? 2 * P.interval : P.interval;
    return s % iv < P.width ? amp : 0;
  }

  tick() {
    const P = this.params, t = this.tt;
    const phi = Math.pow(3, (P.temp - 6.3) / 10);
    const stim = new Map();
    for (const e of this.electrodes) {
      e.I = this.stimAt(e, t);
      if (e.I) {
        const key = `${e.nid}:${e.comp}`;
        stim.set(key, (stim.get(key) ?? 0) + e.I);
      }
    }
    // Synaptic events arriving now open the target's channels.
    for (const s of this.synapses) {
      while (s.pending.length && s.pending[0] <= t) {
        s.pending.shift();
        const b = this.byId(s.to);
        if (b) { if (s.inhib) b.gI += s.w * G_SYN * P.synW; else b.gE += s.w * G_SYN * P.synW; }
      }
    }
    for (const nr of this.neurons) this.advance(nr, phi, stim, t);
    for (const nr of this.neurons) {
      nr.gE *= Math.exp(-DT / TAU_E);
      nr.gI *= Math.exp(-DT / TAU_I);
    }
    this.tt += DT;
    this.time = Math.max(this.time, this.tt);
    this.steps++;
    if (this.steps % SAMPLE === 0) {
      this.probes.forEach((p, i) => {
        const nr = this.byId(p.nid);
        const tr = this.trace[i];
        tr.push(nr ? Number(nr.V[Math.min(p.comp, nr.n - 1)].toFixed(2)) : V_REST);
        if (tr.length > TRACE_N) tr.shift();
      });
    }
  }

  /** One backward-Euler step of the cable, after the exact update of the gates. */
  advance(nr, phi, stim, t) {
    const P = this.params, n = nr.n, { V, m, h, g } = nr;
    const gc = GAX * P.diam;
    const diag = new Float64Array(n), rhs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const v = V[i];
      const node = this.isNode(nr, i);
      const A = i === 0 ? SOMA_A : 1;
      const cm = node ? 1 : 0.02;
      let G = P.gL * (node ? 1 : 0.02), GE = G * E_L;
      if (node) {
        let a = am(v) * phi, b = bm(v) * phi;
        m[i] = inf(a, b) + (m[i] - inf(a, b)) * Math.exp(-(a + b) * DT);
        a = ah(v) * phi; b = bh(v) * phi;
        h[i] = inf(a, b) + (h[i] - inf(a, b)) * Math.exp(-(a + b) * DT);
        a = an(v) * phi; b = bn(v) * phi;
        g[i] = inf(a, b) + (g[i] - inf(a, b)) * Math.exp(-(a + b) * DT);
        const gna = P.gNa * m[i] ** 3 * h[i], gk = P.gK * g[i] ** 4;
        G += gna + gk; GE += gna * E_NA + gk * E_K;
      }
      if (i === 0) { G += nr.gE + nr.gI; GE += nr.gE * E_EXC + nr.gI * E_INH; }
      const I = stim.get(`${nr.id}:${i}`) ?? 0;
      diag[i] = A * (cm / DT + G) + (i > 0 ? (i === 1 ? G_HILLOCK : gc) : 0) + (i < n - 1 ? (i === 0 ? G_HILLOCK : gc) : 0);
      rhs[i] = A * ((cm / DT) * v + GE + I);
    }
    // Thomas algorithm; the off-diagonal between i and i+1 is −k(i).
    const k = (i) => (i === 0 ? G_HILLOCK : gc);
    const c = new Float64Array(n);
    c[0] = -k(0) / diag[0]; rhs[0] /= diag[0];
    for (let i = 1; i < n; i++) {
      const d = diag[i] + k(i - 1) * c[i - 1];
      c[i] = -k(i) / d;
      rhs[i] = (rhs[i] + k(i - 1) * rhs[i - 1]) / d;
    }
    V[n - 1] = rhs[n - 1];
    for (let i = n - 2; i >= 0; i--) V[i] = rhs[i] - c[i] * V[i + 1];
    for (let i = 0; i < n; i++) V[i] = clamp(V[i], -150, 100);
    const tn = t + DT;
    // Spike at the soma (upward crossing of 0 mV).
    if (!nr.up && V[0] > 0) { nr.spikes.push(Number(tn.toFixed(3))); if (nr.spikes.length > 60) nr.spikes.shift(); }
    nr.up = V[0] > 0 ? true : V[0] < -20 ? false : nr.up;
    // Conduction velocity between the first node and the last one.
    const ia = NODE, ib = Math.floor((n - 2) / NODE) * NODE;
    if (ib > ia) {
      if (!nr.upA && V[ia] > 0) nr.tA = tn;
      nr.upA = V[ia] > 0 ? true : V[ia] < -20 ? false : nr.upA;
      if (!nr.upB && V[ib] > 0 && nr.tA !== null && tn > nr.tA) nr.vel = Number((((ib - ia) * DX) / (tn - nr.tA)).toFixed(2));
      nr.upB = V[ib] > 0 ? true : V[ib] < -20 ? false : nr.upB;
    }
    // A spike reaching the terminal is sent across every outgoing synapse.
    const end = V[n - 1] > 0;
    if (end && !nr.endUp) {
      for (const s of this.synapses) if (s.from === nr.id) s.pending.push(Number((tn + s.delay).toFixed(3)));
    }
    nr.endUp = end ? true : V[n - 1] < -20 ? false : nr.endUp;
  }

  step(dt) {
    this.time += Math.min(dt, 0.05) * this.params.speed;
    let k = 0;
    while (this.tt + DT <= this.time + 1e-9 && k < 4000) { this.tick(); k++; }
    if (k === 4000) this.tt = this.time;
  }

  // ---------- statistics ----------

  probeState(i) {
    const p = this.probes[i], nr = p && this.byId(p.nid);
    if (!nr) return null;
    const c = Math.min(p.comp, nr.n - 1);
    return { nr, c, V: nr.V[c], m: nr.m[c], h: nr.h[c], n: nr.g[c] };
  }

  rate(nr) {
    if (!nr) return 0;
    const win = Math.min(250, Math.max(this.tt, 1));
    return Math.round((nr.spikes.filter((s) => s > this.tt - win).length * 1000) / win);
  }

  stats() {
    const P = this.params, s0 = this.probeState(0);
    const nr = s0?.nr;
    const out = [];
    this.probes.forEach((p, i) => {
      const s = this.probeState(i);
      out.push({ key: i ? `V${i + 1}` : 'V', label: `Voltage: ${p.label} (mV)`, value: s ? Number(s.V.toFixed(1)) : V_REST, color: p.color });
    });
    const f = (v) => Number((v ?? 0).toFixed(3));
    out.push({ key: 'm', label: 'Na activation gate m', value: f(s0?.m), color: '#ff8c5a' });
    out.push({ key: 'h', label: 'Na inactivation gate h', value: f(s0?.h), color: '#5ed37a' });
    out.push({ key: 'n', label: 'K activation gate n', value: f(s0?.n), color: '#6aa8ff' });
    if (s0 && this.isNode(nr, s0.c)) {
      const v = s0.V, iNa = P.gNa * s0.m ** 3 * s0.h * (v - E_NA), iK = P.gK * s0.n ** 4 * (v - E_K);
      out.push({ key: 'INa', label: 'Sodium current (µA/cm², inward < 0)', value: Number(iNa.toFixed(1)) });
      out.push({ key: 'IK', label: 'Potassium current (µA/cm²)', value: Number(iK.toFixed(1)) });
    } else {
      out.push({ key: 'INa', label: 'Sodium current (µA/cm², inward < 0)', value: 0 });
      out.push({ key: 'IK', label: 'Potassium current (µA/cm²)', value: 0 });
    }
    const stim = this.electrodes.reduce((s, e) => s + e.I, 0);
    out.push({ key: 'I', label: 'Stimulus current now (µA/cm²)', value: Number(stim.toFixed(1)) });
    out.push({ key: 'rate', label: `Firing rate, ${this.probes[0]?.label ?? 'soma'} (Hz)`, value: this.rate(nr) });
    out.push({ key: 'spikes', label: 'Spikes so far (first probe cell)', value: nr ? nr.spikes.length : 0 });
    const v1 = this.neurons[0]?.vel ?? 0, v2 = this.neurons[1]?.vel ?? 0;
    out.push({ key: 'vel', label: `Conduction speed, ${this.neurons[0]?.label || 'axon'} (m/s)`, value: v1, color: '#ffd166' });
    out.push({ key: 'vel2', label: `Conduction speed, ${this.neurons[1]?.label || 'second axon'} (m/s)`, value: v2, color: '#4ad8d8' });
    out.push({ key: 'neurons', label: 'Neurons / synapses', value: `${this.neurons.length} / ${this.synapses.length}` });
    return out;
  }

  // ---------- geometry ----------

  /** World position of compartment i (the soma is compartment 0). */
  compPos(nr, i) {
    const r0 = 2.6, d = i === 0 ? 0 : r0 + ((i - 0.5) / (nr.n - 1)) * (nr.len - r0);
    return [nr.x + Math.cos(nr.angle) * d, nr.y + Math.sin(nr.angle) * d];
  }

  nearestComp(x, y, r) {
    let best = null, bd = r * r;
    for (const nr of this.neurons) {
      for (let i = 0; i < nr.n; i++) {
        const [cx, cy] = this.compPos(nr, i), d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < bd) { bd = d; best = [nr, i]; }
      }
    }
    return best;
  }

  // ---------- interaction ----------

  pick(x, y, r) {
    let best = null, bd = Math.max(r, 2.5) ** 2;
    for (const e of this.electrodes) {
      const nr = this.byId(e.nid);
      if (!nr) continue;
      const [ex, ey] = this.compPos(nr, e.comp);
      const d = (ex - x) ** 2 + (ey + 3 - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    if (best) return best;
    const hit = this.nearestComp(x, y, Math.max(r, 2.5));
    return hit ? hit[0] : null;
  }

  locate(o) {
    if (this.neurons.includes(o)) return { x: o.x, y: o.y, r: 3 };
    if (this.electrodes.includes(o)) {
      const nr = this.byId(o.nid);
      if (!nr) return null;
      const [x, y] = this.compPos(nr, o.comp);
      return { x, y: y - 3, r: 2 };
    }
    return null;
  }

  describe(o) {
    if (this.electrodes.includes(o)) {
      return {
        title: `Electrode #${o.id}`,
        fields: [
          { key: 'mode', label: 'Stimulus', type: 'select', value: o.mode, options: [
            { value: 'pulse', label: 'One pulse' }, { value: 'train', label: 'Pulse train' }, { value: 'train2', label: 'Pulse train (half rate)' },
            { value: 'pair', label: 'Paired pulses' }, { value: 'step', label: 'Steady current' },
          ] },
          { key: 'gain', label: 'Strength (× stimulus current)', type: 'number', value: o.gain, step: 0.1 },
          { key: 't0', label: 'Starts at (ms)', type: 'number', value: o.t0, step: 1 },
          { key: 'I', label: 'Current now (µA/cm²)', type: 'readonly', value: o.I.toFixed(1) },
        ],
      };
    }
    const out = this.synapses.filter((s) => s.from === o.id).length, inc = this.synapses.filter((s) => s.to === o.id).length;
    return {
      title: `${o.label || 'Neuron'} #${o.id}`,
      fields: [
        { key: 'myelin', label: 'Myelinated axon', type: 'checkbox', value: o.myelin },
        { key: 'n', label: 'Compartments (0.5 mm each)', type: 'readonly', value: o.n },
        { key: 'V', label: 'Soma voltage (mV)', type: 'readonly', value: o.V[0].toFixed(1) },
        { key: 'rate', label: 'Firing rate (Hz)', type: 'readonly', value: this.rate(o) },
        { key: 'vel', label: 'Last conduction speed (m/s)', type: 'readonly', value: o.vel },
        { key: 'syn', label: 'Synapses in / out', type: 'readonly', value: `${inc} / ${out}` },
      ],
    };
  }

  setProperty(o, key, value) {
    if (this.electrodes.includes(o)) {
      if (key === 'mode' && ['pulse', 'train', 'train2', 'pair', 'step'].includes(value)) o.mode = value;
      else if (key === 'gain' && Number.isFinite(value)) o.gain = clamp(value, 0, 5);
      else if (key === 't0' && Number.isFinite(value)) o.t0 = Math.max(0, value);
    } else if (key === 'myelin') o.myelin = !!value;
  }

  add(kind, x, y) {
    if (kind === 'electrode') {
      const hit = this.nearestComp(x, y, 8);
      if (!hit) return null;
      return this.electrode(hit[0], hit[1], 'train', this.tt + 1);
    }
    const len = clamp(W - 4 - x, 12, 60);
    const nr = this.makeNeuron(clamp(x, 3, W - 16), clamp(y, 3, SCOPE_Y - 3), 0, Math.round(len), { len, myelin: kind === 'myelinated' });
    // A new neuron receives a synapse from the nearest neuron whose axon ends near it.
    let src = null, bd = 15 * 15;
    for (const o of this.neurons) {
      if (o === nr) continue;
      const [ex, ey] = this.compPos(o, o.n - 1), d = (ex - nr.x) ** 2 + (ey - nr.y) ** 2;
      if (d < bd) { bd = d; src = o; }
    }
    if (src) this.synapse(src, nr, 2);
    return nr;
  }

  remove(o) {
    if (this.electrodes.includes(o)) { this.electrodes = this.electrodes.filter((e) => e !== o); return; }
    this.neurons = this.neurons.filter((n) => n !== o);
    this.electrodes = this.electrodes.filter((e) => e.nid !== o.id);
    this.synapses = this.synapses.filter((s) => s.from !== o.id && s.to !== o.id);
  }

  move(o, x, y) {
    if (this.neurons.includes(o)) { o.x = clamp(x, 3, W - 3); o.y = clamp(y, 3, SCOPE_Y - 3); }
  }

  impulse(o, x, y, dx, dy) {
    // Dragging a neuron's soma points its axon in the drag direction.
    const nr = o && this.neurons.includes(o) ? o : this.nearestComp(x, y, 4)?.[0];
    if (nr && (dx || dy)) nr.angle = Math.atan2(dy, dx);
  }

  /** Directly inject charge into the compartments under the brush. */
  energy(x, y, r, amount) {
    for (const nr of this.neurons) {
      for (let i = 0; i < nr.n; i++) {
        const [cx, cy] = this.compPos(nr, i);
        if ((cx - x) ** 2 + (cy - y) ** 2 < r * r) nr.V[i] = clamp(nr.V[i] + amount * 30, -120, 60);
      }
    }
  }

  // ---------- drawing ----------

  render(ctx, view, opts = {}) {
    const sc = view.scale;
    // Synapses: a line from the axon terminal to the target soma, with spikes in flight.
    for (const s of this.synapses) {
      const a = this.byId(s.from), b = this.byId(s.to);
      if (!a || !b) continue;
      const [x0, y0] = view.toScreen(...this.compPos(a, a.n - 1)), [x1, y1] = view.toScreen(b.x, b.y);
      const col = s.inhib ? '#ff6b6b' : '#5ed37a';
      ctx.strokeStyle = col; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1, 0.35 * sc);
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      const hx = x1 - ux * 3.2 * sc, hy = y1 - uy * 3.2 * sc;
      ctx.fillStyle = col; ctx.beginPath();
      if (s.inhib) ctx.arc(hx, hy, Math.max(2.5, 0.7 * sc), 0, TAU);
      else { ctx.moveTo(hx + ux * 6, hy + uy * 6); ctx.lineTo(hx - uy * 4, hy + ux * 4); ctx.lineTo(hx + uy * 4, hy - ux * 4); }
      ctx.fill();
      for (const at of s.pending) {
        const f = clamp(1 - (at - this.tt) / s.delay, 0, 1);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x0 + (hx - x0) * f, y0 + (hy - y0) * f, Math.max(2, 0.6 * sc), 0, TAU); ctx.fill();
      }
    }
    for (const nr of this.neurons) this.drawNeuron(ctx, view, nr, opts.selected === nr);
    for (const e of this.electrodes) {
      const nr = this.byId(e.nid);
      if (!nr) continue;
      const [x, y] = view.toScreen(...this.compPos(nr, e.comp));
      const on = e.I > 0;
      ctx.strokeStyle = on ? '#ffe066' : '#8a93a8'; ctx.lineWidth = Math.max(1.5, 0.3 * sc);
      ctx.beginPath(); ctx.moveTo(x, y - 0.8 * sc); ctx.lineTo(x + 1.5 * sc, y - 5 * sc); ctx.stroke();
      ctx.fillStyle = on ? '#ffe066' : '#59627a';
      ctx.beginPath(); ctx.arc(x + 1.5 * sc, y - 5 * sc, Math.max(2.5, 0.8 * sc), 0, TAU); ctx.fill();
      if (opts.selected === e) { ctx.strokeStyle = '#ff3d7f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 1.5 * sc, y - 5 * sc, 3 + sc * 1.5, 0, TAU); ctx.stroke(); }
    }
    // Probe markers.
    this.probes.forEach((p) => {
      const nr = this.byId(p.nid);
      if (!nr) return;
      const [x, y] = view.toScreen(...this.compPos(nr, Math.min(p.comp, nr.n - 1)));
      ctx.strokeStyle = p.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, Math.max(4, 1.3 * sc), 0, TAU); ctx.stroke();
    });
    this.drawScope(ctx, view);
  }

  drawNeuron(ctx, view, nr, selected) {
    const sc = view.scale, w = Math.max(2, 0.55 * sc * Math.sqrt(this.params.diam));
    ctx.lineCap = 'round';
    for (let i = 1; i < nr.n; i++) {
      const [a, b] = view.toScreen(...this.compPos(nr, i - 1 || 0.5)), [c, d] = view.toScreen(...this.compPos(nr, i));
      ctx.strokeStyle = vColor(nr.V[i]);
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
    }
    if (nr.myelin) {
      // Sheaths between the nodes of Ranvier.
      ctx.strokeStyle = 'rgba(235,225,200,0.5)'; ctx.lineWidth = w * 2.2;
      for (let i = 0; i < nr.n - 1; i += NODE) {
        const j = Math.min(i + NODE, nr.n - 1);
        const [a, b] = view.toScreen(...this.compPos(nr, i + 0.7)), [c, d] = view.toScreen(...this.compPos(nr, j - 0.7));
        ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
      }
    }
    // Axon terminal and soma.
    const [tx, ty] = view.toScreen(...this.compPos(nr, nr.n - 1));
    ctx.fillStyle = vColor(nr.V[nr.n - 1]);
    ctx.beginPath(); ctx.arc(tx, ty, w * 0.9, 0, TAU); ctx.fill();
    const [sx, sy] = view.toScreen(nr.x, nr.y), r = Math.max(5, 2.6 * sc);
    ctx.fillStyle = vColor(nr.V[0]);
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = selected ? '#ff3d7f' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    ctx.lineCap = 'butt';
    if (nr.label) {
      ctx.fillStyle = '#9aa4ba'; ctx.font = `${Math.max(9, 1.9 * sc)}px system-ui, sans-serif`;
      ctx.fillText(nr.label, sx - r, sy - r - 4);
    }
  }

  drawScope(ctx, view) {
    const [x0, y0] = view.toScreen(2, SCOPE_Y + 1), [x1, y1] = view.toScreen(W - 2, H - 1);
    const pw = x1 - x0, ph = y1 - y0;
    ctx.fillStyle = 'rgba(14,20,32,0.95)'; ctx.fillRect(x0, y0, pw, ph);
    const fs = Math.max(9, 2 * view.scale);
    ctx.font = `${fs}px system-ui, sans-serif`;
    const top = y0 + fs * 1.6, bot = y1 - fs * 1.4, left = x0 + fs * 3, right = x1 - 6;
    const vy = (v) => bot - ((clamp(v, -90, 50) + 90) / 140) * (bot - top);
    ctx.lineWidth = 1;
    for (const v of [-80, -65, -40, 0, 40]) {
      ctx.strokeStyle = v === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.moveTo(left, vy(v)); ctx.lineTo(right, vy(v)); ctx.stroke();
      ctx.fillStyle = '#7d879c'; ctx.fillText(`${v}`, x0 + 4, vy(v) + fs * 0.35);
    }
    ctx.fillStyle = '#cfd6e6';
    ctx.fillText('Oscilloscope: membrane voltage (mV), last 50 ms', left, y0 + fs * 1.1);
    let lx = right;
    for (let i = this.probes.length - 1; i >= 0; i--) {
      const p = this.probes[i], wd = ctx.measureText(p.label).width;
      lx -= wd + 18;
      ctx.fillStyle = p.color; ctx.fillRect(lx, y0 + fs * 0.4, 10, 3);
      ctx.fillText(p.label, lx + 13, y0 + fs * 1.1);
    }
    this.trace.forEach((tr, i) => {
      if (tr.length < 2) return;
      ctx.strokeStyle = this.probes[i].color; ctx.lineWidth = 1.6;
      ctx.beginPath();
      tr.forEach((v, k) => {
        const x = right - ((tr.length - 1 - k) / (TRACE_N - 1)) * (right - left);
        if (k) ctx.lineTo(x, vy(v)); else ctx.moveTo(x, vy(v));
      });
      ctx.stroke();
    });
  }
}
