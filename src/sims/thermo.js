import { Simulation } from '../core/simulation.js';
import { clamp, TAU, fmt } from '../core/math.js';
import { pick } from '../core/serialize.js';
import { KB, CellGrid, contact, bounce, thermalVelocity, wallVelocity, speedColor } from './gas.js';

const W = 60; // cylinder width (nm)
const H_MIN = 8, H_MAX = 110; // piston travel (nm)
const MASS = 40; // argon (amu)
const RADIUS = 0.5; // nm (drawn to scale)
const MNM = 1.66054; // 1 kJ/(mol·nm²) in mN/m (2D pressure)
const DIV_C = 12 * KB; // heat capacity of the dividing wall (kJ/mol/K)

const PRESETS = {
  boyle: { piston: 'free', bottom: 'reservoir', divider: 'none', temperature: 300, load: 0.35, n: 200 },
  charles: { piston: 'free', bottom: 'reservoir', divider: 'none', temperature: 200, load: 0.3, n: 200 },
  adiabatic: { piston: 'free', bottom: 'insulated', divider: 'none', temperature: 300, load: 0.25, n: 200 },
  engine: { piston: 'crank', bottom: 'reservoir', divider: 'none', temperature: 600, load: 0.35, n: 200, speed: 400, period: 2400 },
  heatflow: { piston: 'fixed', bottom: 'insulated', divider: 'conducting', temperature: 300, load: 0.35, n: 240, lid: 45, hot: 900, cold: 150, speed: 40 },
  expansion: { piston: 'fixed', bottom: 'insulated', divider: 'none', temperature: 300, load: 0.35, n: 240, lid: 45, leftOnly: true },
};

/**
 * A gas of hard discs in a cylinder: a free piston loaded with a weight, or a
 * crank-driven piston (heat engine), or a fixed lid with a dividing wall. The
 * floor can be a heat reservoir. Pressure is measured from the impulses on the
 * piston and compared with the ideal-gas law; heat, work and entropy are counted.
 */
export class ThermoSim extends Simulation {
  static meta = {
    id: 'thermo',
    title: 'Thermodynamics',
    category: 'Matter',
    yUp: true,
    description:
      'A gas of atoms under a piston: the gas laws (Boyle, Charles), adiabatic compression, a heat engine on a PV diagram, heat flowing from hot to cold, and entropy rising when a gas expands. Every number comes from atoms bouncing.',
    model: {
      summary: 'Hard-disc argon in a 2D cylinder with a massive piston, thermal walls and a heat-conducting divider.',
      equations: [
        'Ideal gas (2D): P·A = N·k·T, with ⟨½mv²⟩ = kT',
        'Pressure measured as momentum given to the piston per time and length',
        'Adiabatic (2D monatomic): T·A^(γ−1) = const, γ = 2',
        'First law: ΔU = Q − W; engine efficiency η = W/Q_hot ≤ 1 − T_c/T_h (Carnot)',
        'Entropy (coarse-grained): S/k = Σ_cells n·ln(a_cell/n) + Σ N·ln T + const',
        'Maxwell–Boltzmann speeds (2D): f(v) = (m·v/kT)·exp(−m·v²/2kT)',
      ],
      assumptions: [
        'Two dimensions; atoms are hard discs (radius 0.5 nm). Their own area makes PA/NkT about 1.1 instead of 1, as for a real gas.',
        'Thermal walls re-emit atoms with a Maxwell–Boltzmann velocity at the wall temperature; other walls are elastic.',
        'The piston has a finite mass and optional friction; the crank piston follows a prescribed motion.',
        'The divider stores heat with a small heat capacity, so heat passes through it from the hot to the cold side.',
      ],
      references: [
        'Callen, Thermodynamics and an Introduction to Thermostatistics',
        'Schroeder, An Introduction to Thermal Physics',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 'ps';
    this.background = '#080b12';
    this.parts = [];
    this.grid = new CellGrid();
    this.trace = [];
    this.defineParams([
      { key: 'speed', label: 'Speed (ps per second)', type: 'range', min: 5, max: 600, value: 80, log: true },
      { key: 'temperature', label: 'Reservoir temperature (K)', type: 'range', min: 50, max: 1500, step: 10, value: 300 },
      { key: 'bottom', label: 'Floor', type: 'select', value: 'reservoir', options: [
        { value: 'reservoir', label: 'Heat reservoir (thermal contact)' },
        { value: 'insulated', label: 'Insulated (adiabatic)' },
      ] },
      { key: 'piston', label: 'Piston', type: 'select', value: 'free', options: [
        { value: 'free', label: 'Free, pressed down by the load' },
        { value: 'crank', label: 'Driven by a crank (heat engine)' },
        { value: 'fixed', label: 'Fixed lid' },
      ] },
      { key: 'load', label: 'Load on the piston (mN/m)', type: 'range', min: 0.05, max: 3, step: 0.01, value: 0.35 },
      { key: 'pistonMass', label: 'Piston mass (amu)', type: 'range', min: 200, max: 20000, value: 2000, log: true },
      { key: 'friction', label: 'Piston friction (1/ps)', type: 'range', min: 0, max: 0.2, step: 0.002, value: 0.01 },
      { key: 'divider', label: 'Dividing wall', type: 'select', value: 'none', options: [
        { value: 'none', label: 'None' },
        { value: 'insulating', label: 'Insulating' },
        { value: 'conducting', label: 'Conducts heat' },
      ] },
      { key: 'hotT', label: 'Engine: hot reservoir (K)', type: 'range', min: 100, max: 1500, step: 10, value: 900 },
      { key: 'coldT', label: 'Engine: cold reservoir (K)', type: 'range', min: 50, max: 1000, step: 10, value: 250 },
      { key: 'period', label: 'Engine: cycle period (ps)', type: 'range', min: 40, max: 3000, value: 600, log: true },
      { key: 'collisions', label: 'Atoms collide with each other', type: 'checkbox', value: true },
    ]);
    this.spawnKinds = [
      { id: 'atom', label: 'Atom (at the reservoir temperature)' },
      { id: 'hot', label: 'Hot atom (5× the temperature)' },
      { id: 'puff', label: 'Puff of 20 atoms' },
    ];
    this.scenarios = [
      { id: 'boyle', label: "Boyle's law: change the load (constant T)" },
      { id: 'charles', label: "Charles's law: heat the gas (constant P)" },
      { id: 'adiabatic', label: 'Adiabatic: insulated, add load to compress' },
      { id: 'engine', label: 'Heat engine: PV loop and efficiency' },
      { id: 'heatflow', label: 'Heat flows from hot to cold' },
      { id: 'expansion', label: 'Free expansion: entropy rises' },
    ];
    this.energyTool = { label: 'Heat', negLabel: 'Cool' };
    this.chartKeys = ['T', 'P', 'A'];
    this.loadScenario('boyle');
  }

  bounds() {
    return { x: -2, y: -2, w: W + 52, h: H_MAX + 4 };
  }

  makeAtom(x, y, T) {
    const [vx, vy] = thermalVelocity(this.rng, MASS, T);
    const p = { id: this.nextId++, x, y, vx, vy };
    this.parts.push(p);
    return p;
  }

  loadScenario(id) {
    super.loadScenario(id);
    this.rng.seed(23);
    const pr = PRESETS[id] ?? PRESETS.boyle;
    const P = this.params;
    Object.assign(P, { piston: pr.piston, bottom: pr.bottom, divider: pr.divider, temperature: pr.temperature, load: pr.load, speed: pr.speed ?? 80, period: pr.period ?? 600 });
    const T0 = pr.temperature;
    // Start the piston where the ideal-gas law balances the load.
    this.h = pr.lid ?? clamp((pr.n * KB * T0) / (P.load / MNM) / W, H_MIN + 2, H_MAX - 2);
    this.V = 0;
    if (pr.piston === 'crank') this.h = this.crankHeight(0);
    this.parts = [];
    for (let i = 0; i < pr.n; i++) {
      let x;
      if (pr.hot) x = i % 2 ? this.rng.range(W / 2 + 1, W - 1) : this.rng.range(1, W / 2 - 1);
      else x = this.rng.range(1, (pr.leftOnly ? W / 2 : W) - 1);
      const T = pr.hot ? (x < W / 2 ? pr.hot : pr.cold) : T0;
      this.makeAtom(x, this.rng.range(1, this.h - 1), T);
    }
    // Rescale so each side starts at exactly its temperature.
    for (const [side, T] of [[0, pr.hot ?? T0], [1, pr.cold ?? T0]]) {
      const list = this.parts.filter((p) => (pr.hot ? (p.x < W / 2 ? 0 : 1) === side : side === 0));
      const f = list.length ? Math.sqrt(T / this.tempOf(list)) : 1;
      for (const p of list) { p.vx *= f; p.vy *= f; }
    }
    this.divT = pr.hot ? (pr.hot + pr.cold) / 2 : T0;
    this.qIn = 0; this.qOut = 0; this.work = 0;
    this.cycle = { w: 0, qh: 0, n: 0 }; this.lastEff = null; this.cycles = 0;
    this.pMeas = (pr.n * KB * T0) / (W * this.h);
    this.trace = [];
    this.traceClock = 0;
    const L = this.parts.filter((p) => p.x < W / 2), R = this.parts.filter((p) => p.x >= W / 2);
    this.Tsm = [this.tempOf(this.parts), this.tempOf(L), this.tempOf(R)];
    this.S0 = null;
    this.S0 = this.entropy();
  }

  crankHeight(t) {
    const P = this.params;
    return 30 + 18 * Math.cos((TAU * t) / P.period);
  }

  crankVelocity(t) {
    const P = this.params;
    return (-18 * TAU * Math.sin((TAU * t) / P.period)) / P.period;
  }

  saveState() {
    return {
      h: this.h, V: this.V, divT: this.divT,
      qIn: this.qIn, qOut: this.qOut, work: this.work, cycle: { ...this.cycle }, lastEff: this.lastEff, cycles: this.cycles,
      pMeas: this.pMeas, S0: this.S0, traceClock: this.traceClock, Tsm: [...this.Tsm],
      parts: this.parts.map((p) => pick(p, ['id', 'x', 'y', 'vx', 'vy'])),
    };
  }

  loadState(st) {
    const num = (v, d) => (Number.isFinite(v) ? v : d);
    this.h = clamp(num(st.h, 40), H_MIN, H_MAX); this.V = num(st.V, 0); this.divT = num(st.divT, 300);
    this.qIn = num(st.qIn, 0); this.qOut = num(st.qOut, 0); this.work = num(st.work, 0);
    this.cycle = { w: num(st.cycle?.w, 0), qh: num(st.cycle?.qh, 0), n: num(st.cycle?.n, 0) };
    this.lastEff = Number.isFinite(st.lastEff) ? st.lastEff : null;
    this.cycles = num(st.cycles, 0);
    this.Tsm = Array.isArray(st.Tsm) && st.Tsm.length === 3 ? st.Tsm.map((t) => num(t, 300)) : [300, 300, 300];
    this.pMeas = num(st.pMeas, 0); this.S0 = num(st.S0, 0); this.traceClock = num(st.traceClock, 0);
    this.parts = (st.parts ?? []).map((p) => ({ ...p }));
    this.nextId = Math.max(this.nextId, ...this.parts.map((p) => p.id + 1));
    this.trace = [];
  }

  /** Temperature of the floor right now (the engine switches between hot and cold). */
  floorT() {
    const P = this.params;
    if (P.piston === 'crank') return this.V >= 0 ? P.hotT : P.coldT;
    return P.temperature;
  }

  thermal(p, nx, ny, T) {
    const before = 0.5 * MASS * (p.vx * p.vx + p.vy * p.vy);
    const [vn, vt] = wallVelocity(this.rng, MASS, T);
    p.vx = nx * vn - ny * vt; p.vy = ny * vn + nx * vt;
    return 0.5 * MASS * (p.vx * p.vx + p.vy * p.vy) - before;
  }

  advance(T) {
    const P = this.params, parts = this.parts;
    let left = T, guard = 0;
    let jWall = 0;
    while (left > 1e-9 && guard++ < 3000) {
      let vmax = 0.1;
      for (const p of parts) vmax = Math.max(vmax, Math.abs(p.vx), Math.abs(p.vy));
      const dt = Math.min(left, 0.2 / vmax, 0.5);
      // Piston motion.
      if (P.piston === 'crank') {
        const tNext = this.time + (T - left) + dt;
        this.h = this.crankHeight(tNext);
        this.V = this.crankVelocity(tNext);
      } else if (P.piston === 'free') {
        const M = P.pistonMass;
        this.V += (-(P.load / MNM) * W / M) * dt;
        this.V *= Math.exp(-P.friction * dt);
        this.h += this.V * dt;
        if (this.h < H_MIN) { this.h = H_MIN; this.V = Math.max(0, this.V); }
        if (this.h > H_MAX) { this.h = H_MAX; this.V = Math.min(0, this.V); }
      } else this.V = 0;
      const crank = P.piston === 'crank';
      const hot = crank && this.V >= 0;
      const fT = this.floorT();
      const div = P.divider !== 'none';
      for (const p of parts) {
        const ox = p.x;
        p.x += p.vx * dt; p.y += p.vy * dt;
        // Side walls.
        if (p.x < RADIUS || p.x > W - RADIUS) {
          const nx = p.x < RADIUS ? 1 : -1;
          p.x = nx > 0 ? RADIUS : W - RADIUS;
          if (nx * p.vx < 0) {
            const before = p.vx;
            if (crank) {
              // The engine's cylinder walls share the floor's temperature.
              const dE = this.thermal(p, nx, 0, fT);
              if (hot) { this.qIn += dE; this.cycle.qh += dE; } else this.qOut -= dE;
            } else p.vx = -p.vx;
            jWall += MASS * Math.abs(p.vx - before);
          }
        }
        // Divider at W/2.
        if (div) {
          const side = ox < W / 2 ? -1 : 1;
          const lim = W / 2 + side * RADIUS;
          if ((side < 0 && p.x > lim) || (side > 0 && p.x < lim)) {
            p.x = lim;
            if (side * p.vx < 0) {
              if (P.divider === 'conducting') {
                const dE = this.thermal(p, side, 0, this.divT);
                this.divT = Math.max(1, this.divT - dE / DIV_C);
              } else p.vx = -p.vx;
            }
          }
        }
        // Floor.
        if (p.y < RADIUS) {
          p.y = RADIUS;
          if (p.vy < 0) {
            const before = p.vy;
            if (P.bottom === 'reservoir' || crank) {
              const dE = this.thermal(p, 0, 1, fT);
              if (P.piston === 'crank') {
                if (hot) { this.qIn += dE; this.cycle.qh += dE; } else this.qOut -= dE;
              } else if (dE > 0) this.qIn += dE; else this.qOut -= dE;
            } else p.vy = -p.vy;
            jWall += MASS * (p.vy - before);
          }
        }
        // Piston / lid.
        const top = this.h - RADIUS;
        if (p.y > top) {
          p.y = top;
          if (p.vy > this.V) {
            const before = p.vy;
            if (P.piston === 'free') {
              const M = P.pistonMass;
              const v2 = ((MASS - M) * p.vy + 2 * M * this.V) / (MASS + M);
              this.V = ((M - MASS) * this.V + 2 * MASS * p.vy) / (MASS + M);
              p.vy = v2;
            } else p.vy = 2 * this.V - p.vy;
            jWall += MASS * (before - p.vy);
            const w = 0.5 * MASS * (before * before - p.vy * p.vy);
            this.work += w;
            this.cycle.w += w;
          }
        }
      }
      if (P.collisions) {
        this.grid.build(parts, 0, 0, W, H_MAX, 1.1);
        this.grid.pairs((i, j) => {
          const a = parts[i], b = parts[j];
          const c = contact(a, b, RADIUS, RADIUS);
          if (c) bounce(a, b, MASS, MASS, c);
        });
      }
      // Engine bookkeeping: a cycle ends when the piston passes its top dead centre.
      if (P.piston === 'crank') {
        const ph = Math.floor((this.time + (T - left) + dt) / P.period);
        if (ph > this.cycle.n) {
          if (this.cycle.qh > 0 && this.cycle.n > 0) this.lastEff = this.cycle.w / this.cycle.qh;
          if (this.cycle.n > 0) this.cycles++;
          this.cycle = { w: 0, qh: 0, n: ph };
        }
      }
      left -= dt;
    }
    const done = T - left;
    this.time += done;
    if (done > 0) {
      // Pressure: momentum given to all four walls per time and length, smoothed over ~60 ps.
      const k = Math.min(1, done / 60);
      this.pMeas += (jWall / done / (2 * W + 2 * this.h) - this.pMeas) * k;
      const kt = Math.min(1, done / 40);
      const L = this.parts.filter((p) => p.x < W / 2), R = this.parts.filter((p) => p.x >= W / 2);
      this.Tsm = this.Tsm.map((t, i) => t + ((i === 0 ? this.tempOf(this.parts) : this.tempOf(i === 1 ? L : R)) - t) * kt);
    }
    this.traceClock += done;
    if (this.traceClock >= 2) {
      this.traceClock = 0;
      this.trace.push([W * this.h, this.pMeas]);
      if (this.trace.length > 500) this.trace.shift();
    }
  }

  step(dt) {
    this.advance(Math.min(dt, 0.05) * this.params.speed);
  }

  onParamChange(key) {
    if (key === 'piston' && this.params.piston === 'crank') {
      this.cycle = { w: 0, qh: 0, n: Math.floor(this.time / this.params.period) };
    }
  }

  tempOf(list) {
    if (!list.length) return 0;
    let e = 0;
    for (const p of list) e += 0.5 * MASS * (p.vx * p.vx + p.vy * p.vy);
    return e / list.length / KB;
  }

  /** Coarse-grained entropy in units of k (see meta.model). */
  entropy() {
    const parts = this.parts;
    if (!parts.length) return 0;
    const cx = 8, cy = 6, cw = W / cx, ch = this.h / cy;
    const n = new Float64Array(cx * cy);
    for (const p of parts) {
      const i = clamp(Math.floor(p.x / cw), 0, cx - 1), j = clamp(Math.floor(p.y / ch), 0, cy - 1);
      n[j * cx + i]++;
    }
    let s = 0;
    for (const k of n) if (k > 0) s += k * Math.log((cw * ch) / k);
    if (this.params.divider !== 'none') {
      const L = parts.filter((p) => p.x < W / 2), R = parts.filter((p) => p.x >= W / 2);
      if (L.length) s += L.length * Math.log(Math.max(1, this.Tsm[1]));
      if (R.length) s += R.length * Math.log(Math.max(1, this.Tsm[2]));
    } else s += parts.length * Math.log(Math.max(1, this.Tsm[0]));
    return s;
  }

  stats() {
    const P = this.params;
    const N = this.parts.length;
    const T = this.tempOf(this.parts);
    const A = W * this.h;
    const pIdeal = (N * KB * T) / A;
    const L = this.parts.filter((p) => p.x < W / 2), R = this.parts.filter((p) => p.x >= W / 2);
    const carnot = 1 - P.coldT / Math.max(P.hotT, 1);
    const out = [
      { key: 'N', label: 'Atoms', value: N },
      { key: 'T', label: 'Gas temperature', value: Math.round(T), unit: 'K', color: '#ff8c5a' },
      { key: 'A', label: 'Area (2D volume)', value: Math.round(A), unit: 'nm²', color: '#7fb2ff' },
      { key: 'P', label: 'Pressure (measured on the piston)', value: Number((this.pMeas * MNM).toFixed(3)), unit: 'mN/m', color: '#6ee07a' },
      { key: 'Pideal', label: 'Ideal-gas pressure NkT/A', value: Number((pIdeal * MNM).toFixed(3)), unit: 'mN/m' },
      { key: 'PV', label: 'PA / NkT (1 = ideal gas)', value: pIdeal > 0 ? Number((this.pMeas / pIdeal).toFixed(2)) : 0 },
      { key: 'S', label: 'Entropy change ΔS', value: Number((this.entropy() - this.S0).toFixed(1)), unit: 'k' },
      { key: 'Q', label: 'Heat in / out through the floor', value: `${Math.round(this.qIn)} / ${Math.round(this.qOut)} kJ/mol` },
      { key: 'Wk', label: 'Work done by the gas', value: Math.round(this.work), unit: 'kJ/mol' },
    ];
    if (P.divider !== 'none') {
      out.push({ key: 'TL', label: 'Left side temperature', value: Math.round(this.tempOf(L)), unit: 'K' });
      out.push({ key: 'TR', label: 'Right side temperature', value: Math.round(this.tempOf(R)), unit: 'K' });
    }
    if (P.piston === 'crank') {
      out.push({ key: 'eff', label: 'Engine efficiency (last cycle)', value: this.lastEff === null ? '—' : `${(this.lastEff * 100).toFixed(1)} %` });
      out.push({ key: 'carnot', label: 'Carnot limit 1 − Tc/Th', value: `${(carnot * 100).toFixed(1)} %` });
      out.push({ key: 'cycles', label: 'Cycles completed', value: this.cycles });
    }
    return out;
  }

  pick(x, y, r) {
    let best = null, bd = Math.max(r, 1) ** 2;
    for (const p of this.parts) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  locate(p) {
    return this.parts.includes(p) ? { x: p.x, y: p.y, r: 1.2 } : null;
  }

  describe(p) {
    const v = Math.hypot(p.vx, p.vy);
    return {
      title: `Argon atom #${p.id}`,
      fields: [
        { key: 'vx', label: 'Velocity x (nm/ps)', type: 'number', value: p.vx, step: 0.05 },
        { key: 'vy', label: 'Velocity y (nm/ps)', type: 'number', value: p.vy, step: 0.05 },
        { key: 'speed', label: 'Speed (m/s)', type: 'readonly', value: Math.round(v * 1000) },
        { key: 'ke', label: 'Kinetic energy (kJ/mol)', type: 'readonly', value: fmt(0.5 * MASS * v * v) },
      ],
    };
  }

  setProperty(p, key, value) {
    if ((key === 'vx' || key === 'vy') && Number.isFinite(value)) p[key] = clamp(value, -10, 10);
  }

  inside(x, y) {
    return [clamp(x, 1, W - 1), clamp(y, 1, this.h - 1)];
  }

  add(kind, x, y) {
    const T = this.params.temperature;
    if (kind === 'puff') {
      for (let i = 0; i < 20; i++) this.makeAtom(...this.inside(x + this.rng.gaussian(0, 2), y + this.rng.gaussian(0, 2)), T);
      return null;
    }
    return this.makeAtom(...this.inside(x, y), kind === 'hot' ? 5 * T : T);
  }

  remove(p) {
    this.parts = this.parts.filter((q) => q !== p);
  }

  move(p, x, y) {
    [p.x, p.y] = this.inside(x, y);
  }

  impulse(p, x, y, dx, dy) {
    const targets = p ? [p] : this.parts.filter((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 36);
    for (const t of targets) { t.vx = clamp(t.vx + dx * 0.05, -10, 10); t.vy = clamp(t.vy + dy * 0.05, -10, 10); }
  }

  energy(x, y, r, amount) {
    const f = Math.sqrt(clamp(1 + amount, 0.2, 3));
    for (const p of this.parts) {
      if ((p.x - x) ** 2 + (p.y - y) ** 2 > r * r) continue;
      p.vx = clamp(p.vx * f, -10, 10); p.vy = clamp(p.vy * f, -10, 10);
    }
  }

  // ---------- drawing ----------

  render(ctx, view, opts = {}) {
    const P = this.params;
    const T = this.tempOf(this.parts) || 1;
    const vTyp = Math.sqrt((2 * KB * T) / MASS);
    const [x0, yb] = view.toScreen(0, 0), [x1, yt] = view.toScreen(W, this.h);
    const [, yMax] = view.toScreen(0, H_MAX);
    // Cylinder walls.
    ctx.fillStyle = '#0d1322';
    ctx.fillRect(x0, yt, x1 - x0, yb - yt);
    ctx.strokeStyle = '#4a5878'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0, yMax); ctx.lineTo(x0, yb); ctx.moveTo(x1, yb); ctx.lineTo(x1, yMax); ctx.stroke();
    // Floor coloured by its temperature (grey when insulated).
    const fT = this.floorT();
    const thermalFloor = P.bottom === 'reservoir' || P.piston === 'crank';
    ctx.fillStyle = thermalFloor ? `hsl(${220 - 220 * clamp((fT - 50) / 1200, 0, 1)},85%,50%)` : '#59617a';
    ctx.fillRect(x0 - 3, yb, x1 - x0 + 6, Math.max(4, 1.6 * view.scale));
    // Divider.
    if (P.divider !== 'none') {
      const [xm] = view.toScreen(W / 2, 0);
      ctx.strokeStyle = P.divider === 'conducting' ? `hsl(${220 - 220 * clamp((this.divT - 50) / 1200, 0, 1)},80%,55%)` : '#8890a6';
      ctx.lineWidth = Math.max(2, 0.4 * view.scale);
      ctx.beginPath(); ctx.moveTo(xm, yb); ctx.lineTo(xm, yt); ctx.stroke();
    }
    // Atoms coloured by speed.
    const r = Math.max(1.2, RADIUS * view.scale);
    for (const p of this.parts) {
      const [sx, sy] = view.toScreen(p.x, p.y);
      ctx.fillStyle = speedColor(Math.hypot(p.vx, p.vy) / vTyp);
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
      if (p === opts.selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, r * 2.4, 0, TAU); ctx.stroke(); }
    }
    // Piston with its load.
    const pt = Math.max(4, 2.2 * view.scale);
    ctx.fillStyle = P.piston === 'fixed' ? '#59617a' : '#9aa6c4';
    ctx.fillRect(x0 + 1, yt - pt, x1 - x0 - 2, pt);
    if (P.piston === 'free') {
      const blocks = Math.max(1, Math.round(P.load / 0.1));
      const bw = (x1 - x0) / 12, bh = Math.max(3, 1.2 * view.scale);
      ctx.fillStyle = '#c9a25a';
      for (let i = 0; i < blocks; i++) {
        const col = i % 8, row = Math.floor(i / 8);
        ctx.fillRect(x0 + (2 + col) * bw * 1.0, yt - pt - (row + 1) * (bh + 1), bw * 0.85, bh);
      }
    } else if (P.piston === 'crank') {
      const [cxs, cys] = view.toScreen(W / 2, H_MAX - 8);
      const ang = (TAU * this.time) / P.period;
      const R = 18 * view.scale * 0.35;
      const px = cxs + Math.sin(ang) * R, py = cys - Math.cos(ang) * R;
      ctx.strokeStyle = '#c9d2e6'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cxs, cys, R, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo((x0 + x1) / 2, yt - pt); ctx.stroke();
      ctx.fillStyle = '#c9d2e6'; ctx.beginPath(); ctx.arc(px, py, 3, 0, TAU); ctx.fill();
    }
    this.drawPanels(ctx, view, T);
  }

  drawPanels(ctx, view, T) {
    const bx = W + 4, bw = 44;
    const box = (y, h) => { const [a, b] = view.toScreen(bx, y + h), [c, d] = view.toScreen(bx + bw, y); return [a, b, c - a, d - b]; };
    const fs = Math.max(9, 2.2 * view.scale);
    ctx.font = `${fs}px system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    // PV diagram.
    {
      const [px, py, pw, ph] = box(56, 52);
      ctx.fillStyle = 'rgba(20,26,42,0.92)'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#cfd6e6'; ctx.fillText('P–A diagram (PV)', px + 6, py + 4);
      const tr = this.trace;
      if (tr.length > 1) {
        let a0 = Infinity, a1 = -Infinity, p0 = Infinity, p1 = -Infinity;
        for (const [a, p] of tr) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); p0 = Math.min(p0, p); p1 = Math.max(p1, p); }
        a0 = Math.min(a0, a1 * 0.8); p0 = 0; p1 *= 1.1;
        const X = (a) => px + 10 + ((a - a0) / Math.max(1e-9, a1 - a0)) * (pw - 20);
        const Y = (p) => py + ph - 10 - ((p - p0) / Math.max(1e-9, p1 - p0)) * (ph - fs - 22);
        ctx.strokeStyle = '#4a5878'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px + 10, py + fs + 10); ctx.lineTo(px + 10, py + ph - 10); ctx.lineTo(px + pw - 8, py + ph - 10); ctx.stroke();
        ctx.strokeStyle = '#6ee07a'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        tr.forEach(([a, p], i) => (i ? ctx.lineTo(X(a), Y(p)) : ctx.moveTo(X(a), Y(p))));
        ctx.stroke();
        const [a, p] = tr[tr.length - 1];
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(a), Y(p), 3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#9aa3b8';
        ctx.textAlign = 'right'; ctx.fillText('area →', px + pw - 8, py + ph - 10 - fs - 2); ctx.textAlign = 'left';
      }
    }
    // Speed distribution vs Maxwell–Boltzmann.
    {
      const [px, py, pw, ph] = box(0, 52);
      ctx.fillStyle = 'rgba(20,26,42,0.92)'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#cfd6e6'; ctx.fillText('Speeds vs. Maxwell–Boltzmann', px + 6, py + 4);
      const s = Math.sqrt((KB * Math.max(T, 1)) / MASS), vmax = 4 * s, nb = 24;
      const counts = new Array(nb).fill(0);
      for (const p of this.parts) { const k = Math.floor((Math.hypot(p.vx, p.vy) / vmax) * nb); if (k < nb) counts[k]++; }
      const N = Math.max(1, this.parts.length), dv = vmax / nb;
      const f = (v) => (v / (s * s)) * Math.exp(-(v * v) / (2 * s * s));
      const peak = Math.max(f(s), ...counts.map((c) => c / N / dv)) * 1.1;
      const bwid = (pw - 20) / nb, base = py + ph - 10, top = ph - fs - 22;
      counts.forEach((c, k) => {
        const hgt = (c / N / dv / peak) * top;
        ctx.fillStyle = speedColor(((k + 0.5) * dv) / Math.sqrt(2) / s);
        ctx.fillRect(px + 10 + k * bwid, base - hgt, Math.max(1, bwid - 1), hgt);
      });
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const v = (i / 60) * vmax;
        const X = px + 10 + (v / vmax) * (pw - 20), Y = base - (f(v) / peak) * top;
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      ctx.stroke();
    }
    ctx.textBaseline = 'alphabetic';
  }
}
