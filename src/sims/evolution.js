import { Simulation } from '../core/simulation.js';
import { Random } from '../core/random.js';
import { SpatialHash } from '../core/spatial-hash.js';
import { clamp, TAU } from '../core/math.js';
import { pick } from '../core/serialize.js';

const W = 120, H = 80;
const NGX = 40, NGY = 27; // background texture
const DT = 0.02; // time step (generations)
const CELL = 4, CGX = W / CELL, CGY = H / CELL; // bacteria crowding grid

const PRESETS = {
  camouflage: { mode: 'moth', bark: 0.85, predation: 3, mutation: 0.05, K: 300, start: { t: 0.2, sd: 0.06, n: 200 }, keys: ['mean', 'N'] },
  industrial: { mode: 'moth', bark: 0.2, predation: 3, mutation: 0.05, K: 300, start: { t: 0.2, sd: 0.06, n: 250 }, timeline: true, keys: ['mean', 'bark'] },
  habitats: { mode: 'moth', bark: 0.85, predation: 3, mutation: 0.05, K: 400, start: { t: 0.5, sd: 0.05, n: 300 }, habitats: true, barrier: true, keys: ['meanL', 'meanR'] },
  drift: { mode: 'moth', bark: 0.5, predation: 0, mutation: 0, K: 50, start: { t: 0.5, sd: 0, n: 50 }, genotype: true, keys: ['p', 'N'] },
  hardy: { mode: 'moth', bark: 0.5, predation: 0, mutation: 0, K: 1500, start: { t: 0.5, sd: 0, n: 1500, p: 0.3 }, genotype: true, keys: ['p', 'het'] },
  resistance: { mode: 'bacteria', bark: 0, predation: 0, mutation: 0.05, K: 2400, start: { t: 0, sd: 0, n: 60 }, keys: ['mean', 'N'] },
};

/**
 * Natural selection in individuals that are born, mate, mutate and die.
 * Moths carry a heritable darkness and a neutral two-allele gene; birds eat the
 * moths that stand out against the bark. Bacteria carry a heritable antibiotic
 * resistance that costs growth, and spread over a plate with bands of drug.
 */
export class EvolutionSim extends Simulation {
  static meta = {
    id: 'evolution',
    title: 'Natural Selection',
    category: 'Life',
    description:
      'Evolution you can watch: moths evolve camouflage when birds hunt them (the peppered moth), populations in two habitats drift apart, small populations lose genes by chance, and bacteria evolve antibiotic resistance step by step across a plate of drugs.',
    model: {
      summary: 'Individual-based population genetics: births with inheritance and mutation, deaths from crowding, predation or drugs.',
      equations: [
        'Birth rate 1.25 per generation; death rate 0.1 + 1.15·N/K (crowding) + predation·(darkness − bark)²',
        'Child darkness = mean of the parents + Gaussian mutation (σ); one allele of the A/a gene from each parent',
        'Hardy–Weinberg: with random mating and no selection, AA : Aa : aa = p² : 2pq : q²',
        'Genetic drift: the allele frequency p wanders by about √(p(1−p)/2N) per generation and eventually fixes',
        'Bacteria: birth b·(1 − cost·r)·(1 − local crowding); death when the drug exceeds the resistance r',
      ],
      assumptions: [
        'Time is measured in generations (an individual lives about one generation).',
        'Moths are diploid and mate with a nearby partner; bacteria divide without sex.',
        'Birds find a moth with a probability that grows with the square of its contrast against the bark beneath it.',
        'Darkness is controlled by many genes of small effect (a continuous trait); the A/a gene has no effect on fitness.',
      ],
      references: [
        'Kettlewell (1955) and Cook et al. (2012), selection on the peppered moth',
        'Baym et al. (2016), the MEGA-plate: spatiotemporal microbial evolution',
        'Hartl & Clark, Principles of Population Genetics',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 'generations';
    this.background = '#0b0e14';
    this.pop = [];
    this.hash = new SpatialHash(8);
    this.noise = new Float32Array(NGX * NGY);
    const nr = new Random(99);
    for (let i = 0; i < this.noise.length; i++) this.noise[i] = nr.next() - 0.5;
    this.flashes = [];
    this.defineParams([
      { key: 'speed', label: 'Speed (generations per second)', type: 'range', min: 0.05, max: 5, value: 0.6, log: true },
      { key: 'bark', label: 'Bark darkness', type: 'range', min: 0, max: 1, step: 0.01, value: 0.85 },
      { key: 'predation', label: 'Bird predation', type: 'range', min: 0, max: 10, step: 0.1, value: 1.5 },
      { key: 'mutation', label: 'Mutation size σ', type: 'range', min: 0, max: 0.2, step: 0.005, value: 0.04 },
      { key: 'K', label: 'Carrying capacity K', type: 'range', min: 10, max: 2000, step: 10, value: 300 },
      { key: 'barrier', label: 'Barrier between the two halves', type: 'checkbox', value: false },
      { key: 'choosy', label: 'Mate choice (prefer similar darkness)', type: 'range', min: 0, max: 1, step: 0.05, value: 0 },
      { key: 'drug', label: 'Antibiotic strength', type: 'range', min: 0, max: 2, step: 0.05, value: 1 },
      { key: 'cost', label: 'Cost of resistance', type: 'range', min: 0, max: 0.6, step: 0.01, value: 0.35 },
      { key: 'colorBy', label: 'Colour individuals by', type: 'select', value: 'trait', options: [
        { value: 'trait', label: 'Darkness / resistance' },
        { value: 'genotype', label: 'Genotype AA / Aa / aa' },
      ] },
    ]);
    this.spawnKinds = [
      { id: 'light', label: 'Light moth' },
      { id: 'dark', label: 'Dark moth' },
      { id: 'flock', label: 'Group of 20 moths' },
      { id: 'resistant', label: 'Resistant bacterium' },
    ];
    this.scenarios = [
      { id: 'camouflage', label: 'Camouflage: light moths on dark bark' },
      { id: 'industrial', label: 'Peppered moth: soot darkens the trees, then clears' },
      { id: 'habitats', label: 'Two habitats: one population splits' },
      { id: 'drift', label: 'Genetic drift in a small population' },
      { id: 'hardy', label: 'Hardy–Weinberg equilibrium' },
      { id: 'resistance', label: 'Antibiotic resistance on a drug plate' },
    ];
    this.energyTool = { label: 'Feed (more births)', negLabel: 'Cull' };
    this.loadScenario('camouflage');
  }

  bounds() {
    return { x: 0, y: 0, w: W + 36, h: H };
  }

  /** Bark darkness under (x, y). */
  barkAt(x, y) {
    const i = clamp(Math.floor((x / W) * NGX), 0, NGX - 1), j = clamp(Math.floor((y / H) * NGY), 0, NGY - 1);
    const base = this.habitats ? (x < W / 2 ? 0.15 : this.params.bark) : this.params.bark;
    return clamp(base + this.noise[j * NGX + i] * 0.16, 0, 1);
  }

  /** Antibiotic concentration on the plate: bands rising towards the centre. */
  drugAt(x) {
    const d = Math.abs(x - W / 2), band = d > 45 ? 0 : d > 30 ? 1 : d > 15 ? 2 : 3;
    return [0, 0.25, 0.55, 0.9][band] * this.params.drug;
  }

  make(x, y, t, a, extra = {}) {
    const o = { id: this.nextId++, x: clamp(x, 0.5, W - 0.5), y: clamp(y, 0.5, H - 0.5), t: clamp(t, 0, 1.5), a, age: 0, h: this.rng.range(0, TAU), ...extra };
    this.pop.push(o);
    return o;
  }

  loadScenario(id) {
    super.loadScenario(id);
    this.rng.seed(41);
    const pr = PRESETS[id] ?? PRESETS.camouflage;
    Object.assign(this.params, { bark: pr.bark, predation: pr.predation, mutation: pr.mutation, K: pr.K, barrier: !!pr.barrier, choosy: 0, colorBy: pr.genotype ? 'genotype' : 'trait' });
    this.mode = pr.mode;
    this.habitats = !!pr.habitats;
    this.timeline = !!pr.timeline;
    this.chartKeys = pr.keys;
    this.pop = [];
    this.eaten = 0; this.births = 0; this.deaths = 0;
    this.flashes = [];
    const s = pr.start, p = s.p ?? 0.5;
    for (let i = 0; i < s.n; i++) {
      const allele = () => (this.rng.next() < p ? 1 : 0);
      if (this.mode === 'bacteria') {
        const left = i % 2 === 0;
        this.make(left ? this.rng.range(1, 6) : this.rng.range(W - 6, W - 1), this.rng.range(1, H - 1), 0, 0);
      } else {
        this.make(this.rng.range(2, W - 2), this.rng.range(2, H - 2), this.rng.gaussian(s.t, s.sd), allele() + allele());
      }
    }
  }

  saveState() {
    return {
      mode: this.mode, habitats: this.habitats, timeline: this.timeline, chartKeys: this.chartKeys,
      eaten: this.eaten, births: this.births, deaths: this.deaths, acc: this.acc ?? 0, nextId: this.nextId,
      pop: this.pop.map((o) => pick(o, ['id', 'x', 'y', 't', 'a', 'age', 'h'])),
    };
  }

  loadState(st) {
    this.mode = st.mode === 'bacteria' ? 'bacteria' : 'moth';
    this.habitats = !!st.habitats; this.timeline = !!st.timeline;
    this.chartKeys = Array.isArray(st.chartKeys) ? st.chartKeys : ['mean', 'N'];
    for (const k of ['eaten', 'births', 'deaths', 'acc']) this[k] = Number.isFinite(st[k]) ? st[k] : 0;
    this.pop = (st.pop ?? []).filter((o) => Number.isFinite(o.x) && Number.isFinite(o.y)).map((o) => ({ ...o }));
    this.nextId = Math.max(Number.isFinite(st.nextId) ? st.nextId : 1, ...this.pop.map((o) => o.id + 1));
  }

  sideOf(x) {
    return x < W / 2 ? 0 : 1;
  }

  tickMoths() {
    const P = this.params, rng = this.rng, pop = this.pop;
    const N = pop.length;
    // With a barrier each half has its own food supply (K/2 each).
    const nSide = [0, 0];
    for (const o of pop) nSide[this.sideOf(o.x)]++;
    this.hash.rebuild(pop);
    const born = [], dead = new Set();
    for (const o of pop) {
      o.age += DT;
      // Wander, staying on its side of the barrier.
      o.h += rng.gaussian(0, 0.6);
      const side = this.sideOf(o.x);
      // Walls and the barrier turn a moth back instead of piling moths up against them.
      let nx = o.x + Math.cos(o.h) * 0.5, ny = o.y + Math.sin(o.h) * 0.5;
      if (nx < 0.5 || nx > W - 0.5 || (P.barrier && this.sideOf(nx) !== side)) { o.h = Math.PI - o.h; nx = o.x; }
      if (ny < 0.5 || ny > H - 0.5) { o.h = -o.h; ny = o.y; }
      o.x = nx; o.y = ny;
      // Death: background mortality, crowding, and birds that spot the moth.
      const contrast = o.t - this.barkAt(o.x, o.y);
      const pred = P.predation * contrast * contrast;
      const crowd = P.barrier ? (2 * nSide[side]) / P.K : N / P.K;
      const mu = 0.1 + 1.15 * crowd + pred;
      if (rng.next() < mu * DT) {
        dead.add(o);
        if (rng.next() * mu < pred) {
          this.eaten++;
          if (this.flashes.length < 40) this.flashes.push({ x: o.x, y: o.y, t: 0 });
        }
        continue;
      }
      // Birth: find a mate nearby (on the same side, possibly choosy).
      if (rng.next() < 1.25 * DT) {
        let mate = null, best = -1;
        this.hash.query(o.x, o.y, 8, (q) => {
          if (q === o || dead.has(q)) return;
          if (P.barrier && this.sideOf(q.x) !== this.sideOf(o.x)) return;
          const like = P.choosy > 0 ? Math.exp(-(((q.t - o.t) / (0.02 + 0.3 * (1 - P.choosy))) ** 2)) : 1;
          const score = like * rng.next();
          if (score > best) { best = score; mate = q; }
        });
        if (mate && (P.choosy === 0 || rng.next() < Math.exp(-(((mate.t - o.t) / (0.02 + 0.3 * (1 - P.choosy))) ** 2)))) {
          const t = (o.t + mate.t) / 2 + (P.mutation ? rng.gaussian(0, P.mutation) : 0);
          const a = (rng.next() < o.a / 2 ? 1 : 0) + (rng.next() < mate.a / 2 ? 1 : 0);
          born.push([o.x + rng.gaussian(0, 1.5), o.y + rng.gaussian(0, 1.5), t, a, this.sideOf(o.x)]);
        }
      }
    }
    this.deaths += dead.size;
    this.pop = pop.filter((o) => !dead.has(o));
    for (const [x, y, t, a, side] of born) {
      // Offspring stay on their parent's side of the barrier.
      const bx = P.barrier ? (side ? Math.max(x, W / 2 + 0.3) : Math.min(x, W / 2 - 0.3)) : x;
      this.make(bx, y, clamp(t, 0, 1), a);
    }
    this.births += born.length;
  }

  tickBacteria() {
    const P = this.params, rng = this.rng;
    const count = new Uint16Array(CGX * CGY);
    const cellOf = (o) => clamp(Math.floor(o.y / CELL), 0, CGY - 1) * CGX + clamp(Math.floor(o.x / CELL), 0, CGX - 1);
    for (const o of this.pop) count[cellOf(o)]++;
    const cap = Math.max(1, P.K / (CGX * CGY));
    const born = [], dead = new Set();
    for (const o of this.pop) {
      o.age += DT;
      const excess = this.drugAt(o.x) - o.t;
      const mu = 0.15 + (excess > 0 ? 6 * excess : 0);
      if (rng.next() < mu * DT) { dead.add(o); continue; }
      const crowd = count[cellOf(o)] / cap;
      const b = 1.6 * Math.max(0, 1 - P.cost * o.t) * Math.max(0, 1 - crowd);
      if (rng.next() < b * DT) {
        const t = Math.max(0, o.t + (P.mutation && rng.next() < 0.5 ? rng.gaussian(0, P.mutation * 3) : 0));
        born.push([o.x + rng.gaussian(0, 2.2), o.y + rng.gaussian(0, 2.2), t]);
        count[cellOf(o)]++;
      }
    }
    this.deaths += dead.size;
    this.pop = this.pop.filter((o) => !dead.has(o));
    for (const [x, y, t] of born) this.make(x, y, t, 0);
    this.births += born.length;
  }

  tick() {
    if (this.timeline) {
      // Soot darkens the bark from generation 10 to 30; clean air lightens it again from 100 to 120.
      const g = this.time;
      this.params.bark = g < 10 ? 0.2 : g < 30 ? 0.2 + 0.0325 * (g - 10) : g < 100 ? 0.85 : g < 120 ? 0.85 - 0.0325 * (g - 100) : 0.2;
    }
    if (this.mode === 'bacteria') this.tickBacteria(); else this.tickMoths();
    this.time += DT;
  }

  step(dt) {
    const T = Math.min(dt, 0.05) * this.params.speed;
    this.acc = (this.acc ?? 0) + T;
    let n = 0;
    while (this.acc >= DT && n < 40) { this.tick(); this.acc -= DT; n++; }
    if (n === 40) this.acc = 0;
    for (const f of this.flashes) f.t += Math.min(dt, 0.05);
    this.flashes = this.flashes.filter((f) => f.t < 0.6);
  }

  /** Allele frequency of A, genotype counts and the Hardy–Weinberg expectation. */
  genetics() {
    const g = [0, 0, 0];
    for (const o of this.pop) g[o.a]++;
    const n = this.pop.length || 1;
    const p = (g[2] * 2 + g[1]) / (2 * n);
    return { p, AA: g[2], Aa: g[1], aa: g[0], het: g[1] / n, hwe: [p * p * n, 2 * p * (1 - p) * n, (1 - p) ** 2 * n] };
  }

  meanTrait(list = this.pop) {
    return list.length ? list.reduce((s, o) => s + o.t, 0) / list.length : 0;
  }

  stats() {
    const N = this.pop.length, m = this.meanTrait();
    const sd = N ? Math.sqrt(this.pop.reduce((s, o) => s + (o.t - m) ** 2, 0) / N) : 0;
    const G = this.genetics();
    const L = this.pop.filter((o) => o.x < W / 2), R = this.pop.filter((o) => o.x >= W / 2);
    const bact = this.mode === 'bacteria';
    const out = [
      { key: 'N', label: bact ? 'Bacteria' : 'Moths', value: N, color: '#cfd6e6' },
      { key: 'mean', label: bact ? 'Mean resistance' : 'Mean darkness', value: Number(m.toFixed(3)), color: '#ffd166' },
      { key: 'sd', label: 'Spread (standard deviation)', value: Number(sd.toFixed(3)) },
    ];
    if (bact) {
      const maxR = this.pop.reduce((s, o) => Math.max(s, o.t), 0);
      const reached = this.pop.reduce((s, o) => Math.max(s, [0.25, 0.55, 0.9].filter((v) => this.drugAt(o.x) >= v * this.params.drug && v * this.params.drug > 0).length), 0);
      out.push({ key: 'maxR', label: 'Most resistant', value: Number(maxR.toFixed(2)) });
      out.push({ key: 'band', label: 'Highest drug band reached (of 3)', value: reached });
    } else {
      out.push({ key: 'bark', label: 'Bark darkness', value: Number(this.params.bark.toFixed(2)), color: '#a07850' });
      out.push({ key: 'meanL', label: 'Mean darkness, left half', value: Number(this.meanTrait(L).toFixed(3)), color: '#ffe8a0' });
      out.push({ key: 'meanR', label: 'Mean darkness, right half', value: Number(this.meanTrait(R).toFixed(3)), color: '#8a7a6a' });
      out.push({ key: 'eaten', label: 'Eaten by birds', value: this.eaten });
      out.push({ key: 'p', label: 'Frequency of allele A (p)', value: Number(G.p.toFixed(3)), color: '#ff6b6b' });
      out.push({ key: 'het', label: 'Heterozygotes Aa (fraction)', value: Number(G.het.toFixed(3)), color: '#c58cff' });
      out.push({ key: 'geno', label: 'AA / Aa / aa (Hardy–Weinberg)', value: `${G.AA} / ${G.Aa} / ${G.aa} (${G.hwe.map((v) => Math.round(v)).join(' / ')})` });
    }
    out.push({ key: 'births', label: 'Births / deaths so far', value: `${this.births} / ${this.deaths}` });
    return out;
  }

  // ---------- interaction ----------

  pick(x, y, r) {
    let best = null, bd = Math.max(r, 1.5) ** 2;
    for (const o of this.pop) {
      const d = (o.x - x) ** 2 + (o.y - y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  locate(o) {
    return this.pop.includes(o) ? { x: o.x, y: o.y, r: 1.5 } : null;
  }

  describe(o) {
    const bact = this.mode === 'bacteria';
    return {
      title: `${bact ? 'Bacterium' : 'Moth'} #${o.id}`,
      fields: [
        { key: 't', label: bact ? 'Resistance' : 'Darkness (0 light … 1 dark)', type: 'number', value: o.t, step: 0.05 },
        ...(bact ? [] : [{ key: 'a', label: 'Genotype', type: 'select', value: String(o.a), options: [{ value: '2', label: 'AA' }, { value: '1', label: 'Aa' }, { value: '0', label: 'aa' }] }]),
        { key: 'age', label: 'Age (generations)', type: 'readonly', value: o.age.toFixed(2) },
        { key: 'env', label: bact ? 'Drug here' : 'Bark here', type: 'readonly', value: (bact ? this.drugAt(o.x) : this.barkAt(o.x, o.y)).toFixed(2) },
      ],
    };
  }

  setProperty(o, key, value) {
    if (key === 't' && Number.isFinite(value)) o.t = clamp(value, 0, 1.5);
    else if (key === 'a') o.a = clamp(Number(value) | 0, 0, 2);
  }

  add(kind, x, y) {
    const a = () => (this.rng.next() < 0.5 ? 1 : 0) + (this.rng.next() < 0.5 ? 1 : 0);
    if (kind === 'flock') {
      for (let i = 0; i < 20; i++) this.make(x + this.rng.gaussian(0, 3), y + this.rng.gaussian(0, 3), this.rng.range(0, 1), a());
      return null;
    }
    if (kind === 'resistant') return this.make(x, y, 1, 0);
    return this.make(x, y, kind === 'dark' ? 0.9 : 0.1, a());
  }

  remove(o) {
    this.pop = this.pop.filter((q) => q !== o);
  }

  move(o, x, y) {
    o.x = clamp(x, 0.5, W - 0.5); o.y = clamp(y, 0.5, H - 0.5);
  }

  impulse(o, x, y, dx, dy) {
    const targets = o ? [o] : this.pop.filter((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 25);
    for (const t of targets) { t.x = clamp(t.x + dx * 0.2, 0.5, W - 0.5); t.y = clamp(t.y + dy * 0.2, 0.5, H - 0.5); }
  }

  energy(x, y, r, amount) {
    const near = this.pop.filter((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < r * r);
    if (amount > 0) {
      for (const o of near) if (this.rng.next() < amount) this.make(o.x + this.rng.gaussian(0, 1), o.y + this.rng.gaussian(0, 1), o.t, o.a);
    } else {
      const kill = new Set(near.filter(() => this.rng.next() < -amount));
      this.pop = this.pop.filter((o) => !kill.has(o));
    }
  }

  // ---------- drawing ----------

  render(ctx, view, opts = {}) {
    const P = this.params, bact = this.mode === 'bacteria';
    const cw = W / NGX, ch = H / NGY;
    // Background: bark (moths) or the drug bands (bacteria).
    if (bact) {
      for (let k = 0; k < 4; k++) {
        const lvl = [0, 0.25, 0.55, 0.9][k];
        const xs = [[0, 15, 105, 120], [15, 30, 90, 105], [30, 45, 75, 90], [45, 75]][k];
        for (let q = 0; q < xs.length; q += 2) {
          const [a, b] = view.toScreen(xs[q], 0), [c, d] = view.toScreen(xs[q + 1], H);
          ctx.fillStyle = `rgb(${18 + 120 * lvl * Math.min(P.drug, 1.5)},${22 + 10 * lvl},${30})`;
          ctx.fillRect(a, b, c - a, d - b);
        }
      }
    } else {
      for (let j = 0; j < NGY; j++) for (let i = 0; i < NGX; i++) {
        const v = this.barkAt((i + 0.5) * cw, (j + 0.5) * ch);
        const g = 235 - 205 * v;
        const [a, b] = view.toScreen(i * cw, j * ch), [c, d] = view.toScreen((i + 1) * cw, (j + 1) * ch);
        ctx.fillStyle = `rgb(${g + 8},${g},${g - 14})`;
        ctx.fillRect(a, b, c - a + 0.5, d - b + 0.5);
      }
    }
    if (P.barrier) {
      const [mx, my0] = view.toScreen(W / 2, 0), [, my1] = view.toScreen(W / 2, H);
      ctx.strokeStyle = '#5a8fd6'; ctx.lineWidth = Math.max(2, 0.6 * view.scale);
      ctx.beginPath(); ctx.moveTo(mx, my0); ctx.lineTo(mx, my1); ctx.stroke();
    }
    // Individuals.
    const geno = P.colorBy === 'genotype';
    for (const o of this.pop) {
      const [sx, sy] = view.toScreen(o.x, o.y);
      if (bact) {
        const r = Math.max(1.2, 0.45 * view.scale);
        ctx.fillStyle = `hsl(${120 - 120 * clamp(o.t, 0, 1)},80%,55%)`;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
      } else {
        const r = Math.max(2, 1.1 * view.scale);
        const g = Math.round(235 - 215 * o.t);
        ctx.fillStyle = geno ? ['#5c9cff', '#c58cff', '#ff6b6b'][o.a] : `rgb(${g},${g - 4},${g - 12})`;
        ctx.beginPath();
        ctx.ellipse(sx - r * 0.55, sy, r * 0.7, r * 0.45, -0.5, 0, TAU);
        ctx.ellipse(sx + r * 0.55, sy, r * 0.7, r * 0.45, 0.5, 0, TAU);
        ctx.fill();
      }
      if (o === opts.selected) { ctx.strokeStyle = '#ff3d7f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 3 + view.scale * 1.5, 0, TAU); ctx.stroke(); }
    }
    for (const f of this.flashes) {
      const [sx, sy] = view.toScreen(f.x, f.y);
      ctx.strokeStyle = `rgba(255,80,60,${1 - f.t / 0.6})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx - 5, sy - 5); ctx.lineTo(sx + 5, sy + 5); ctx.moveTo(sx + 5, sy - 5); ctx.lineTo(sx - 5, sy + 5); ctx.stroke();
    }
    this.drawHistogram(ctx, view);
  }

  drawHistogram(ctx, view) {
    const bact = this.mode === 'bacteria';
    const [px, py] = view.toScreen(W + 3, 0), [px1, py1] = view.toScreen(W + 35, H);
    const pw = px1 - px, ph = py1 - py;
    ctx.fillStyle = 'rgba(20,26,42,0.92)'; ctx.fillRect(px, py, pw, ph);
    const fs = Math.max(9, 2.4 * view.scale);
    ctx.font = `${fs}px system-ui, sans-serif`; ctx.fillStyle = '#cfd6e6'; ctx.textBaseline = 'top';
    const geno = this.params.colorBy === 'genotype' && !bact;
    ctx.fillText(geno ? 'Genotypes vs. Hardy–Weinberg' : bact ? 'Resistance' : 'Darkness of the moths', px + 6, py + 5);
    if (geno) {
      const G = this.genetics(), n = Math.max(1, this.pop.length);
      const vals = [[G.AA, G.hwe[0], '#ff6b6b', 'AA'], [G.Aa, G.hwe[1], '#c58cff', 'Aa'], [G.aa, G.hwe[2], '#5c9cff', 'aa']];
      const bw = (pw - 24) / 3, top = py + fs * 2.4, base = py + ph - fs * 2;
      vals.forEach(([obs, exp, col, lab], k) => {
        const x = px + 12 + k * bw, hh = (obs / n) * (base - top), he = (exp / n) * (base - top);
        ctx.fillStyle = col; ctx.fillRect(x + 4, base - hh, bw - 8, hh);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x + 2, base - he); ctx.lineTo(x + bw - 2, base - he); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#cfd6e6'; ctx.fillText(lab, x + bw / 2 - fs * 0.6, base + 4);
      });
      ctx.fillText(`p(A) = ${this.genetics().p.toFixed(2)}`, px + 6, py + 5 + fs * 1.2);
    } else {
      const nb = 24, max = bact ? 1.5 : 1, counts = new Array(nb).fill(0);
      for (const o of this.pop) counts[clamp(Math.floor((o.t / max) * nb), 0, nb - 1)]++;
      const cmax = Math.max(1, ...counts);
      const top = py + fs * 2.4, base = py + ph - fs * 2, bw = (pw - 16) / nb;
      counts.forEach((c, k) => {
        const hh = (c / cmax) * (base - top);
        const v = (k + 0.5) / nb;
        ctx.fillStyle = bact ? `hsl(${120 - 120 * clamp(v * max, 0, 1)},80%,55%)` : `rgb(${235 - 215 * v},${231 - 215 * v},${223 - 215 * v})`;
        ctx.fillRect(px + 8 + k * bw, base - hh, Math.max(1, bw - 1), hh);
      });
      if (!bact) {
        const marks = this.habitats ? [0.15, this.params.bark] : [this.params.bark];
        for (const b of marks) {
          const x = px + 8 + b * (pw - 16);
          ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, base); ctx.stroke();
        }
        ctx.fillStyle = '#ffb347'; ctx.fillText('bark', px + 6, base + 4);
      } else {
        for (const v of [0.25, 0.55, 0.9]) {
          const x = px + 8 + ((v * this.params.drug) / max) * (pw - 16);
          ctx.strokeStyle = 'rgba(255,120,100,0.8)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, base); ctx.stroke();
        }
        ctx.fillStyle = '#ff8c78'; ctx.fillText('drug bands', px + 6, base + 4);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }
}
