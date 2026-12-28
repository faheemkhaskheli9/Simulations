import { Simulation } from '../core/simulation.js';
import { clamp, TAU, fmt } from '../core/math.js';
import { pick } from '../core/serialize.js';

const W = 100, H = 70; // world size (units)
const EPS = 0.8; // softening length: charges are small balls, not points
const KM = 0.4; // magnetic constant for wires: F/L = 2·KM·I₁I₂/d
const GX = 100, GY = 70; // potential map resolution
const MAX_LINES = 72;

const PRESETS = {
  dipole: { show: 'both', B: 0, Ex: 0, Ey: 0, friction: 0, mutual: true },
  like: { show: 'both', B: 0, Ex: 0, Ey: 0, friction: 0, mutual: true },
  capacitor: { show: 'lines', B: 0, Ex: 0, Ey: 0, friction: 0, mutual: false },
  cyclotron: { show: 'none', B: 1, Ex: 0, Ey: 0, friction: 0, mutual: false },
  spectrometer: { show: 'none', B: -1.2, Ex: 0, Ey: 0, friction: 0, mutual: false },
  wires: { show: 'arrows', B: 0, Ex: 0, Ey: 0, friction: 0.6, mutual: true },
  coulomb: { show: 'potential', B: 0, Ex: 0, Ey: 0, friction: 0.4, mutual: true },
};

/**
 * Electric and magnetic fields in a plane. Point charges (fixed or free) make
 * Coulomb fields, drawn as field lines and equipotentials; free charges move
 * under the Lorentz force q(E + v × B) with a uniform magnetic field out of the
 * page; straight wires carrying current through the page make circular magnetic
 * fields and push or pull on each other.
 */
export class ElectroSim extends Simulation {
  static meta = {
    id: 'electro',
    title: 'Electricity & Magnetism',
    category: 'Classical',
    description:
      'Charges, fields and forces: field lines and equipotentials of a dipole, a capacitor bending an electron beam, charges circling in a magnetic field, a mass spectrometer sorting ions, and currents in wires attracting and repelling. Change charges, field strengths and masses.',
    model: {
      summary: 'Coulomb fields of point charges and the Lorentz force on moving charges; magnetic fields and forces of straight currents.',
      equations: [
        "Coulomb: E = k·q·r̂/r² (softened over 0.8 units); V = k·q/r; F = q·E",
        'Lorentz force: F = q·(E + v × B), integrated with the Boris method',
        'Circle in a uniform field: r = m·v/(|q|·B), period T = 2π·m/(|q|·B)',
        'Straight wire: B = μ₀I/(2πr) around it; parallel currents attract with F/L = μ₀I₁I₂/(2πd)',
        'Energy: ½Σmv² + Σ k·qᵢqⱼ/rᵢⱼ − Σ q·E_ext·r is conserved without friction (B does no work)',
      ],
      assumptions: [
        'Units are scaled (k = 1); charges and distances are in simulation units, not coulombs and metres.',
        'Charges move in the plane; the magnetic field of the B slider points straight out of (or into) the page.',
        'Wires run perpendicular to the page, so their magnetic field lies in the plane; it acts on other wires, not on the moving charges.',
        'No radiation, no relativistic effects, no induction: fields are set up instantly (electrostatics and magnetostatics).',
      ],
      references: [
        'Purcell & Morin, Electricity and Magnetism (3rd ed.)',
        'Griffiths, Introduction to Electrodynamics',
        'Boris (1970), relativistic plasma simulation — the particle pusher',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 's';
    this.background = '#06080f';
    this.charges = [];
    this.wires = [];
    this.emitters = [];
    this.plates = [];
    this.trails = new Map();
    this.V = new Float32Array(GX * GY);
    this.defineParams([
      { key: 'speed', label: 'Time speed', type: 'range', min: 0.05, max: 5, value: 1, log: true },
      { key: 'B', label: 'Magnetic field B out of the page (− = into)', type: 'range', min: -3, max: 3, step: 0.05, value: 0 },
      { key: 'Ex', label: 'Uniform electric field Eₓ', type: 'range', min: -5, max: 5, step: 0.1, value: 0 },
      { key: 'Ey', label: 'Uniform electric field E_y (down +)', type: 'range', min: -5, max: 5, step: 0.1, value: 0 },
      { key: 'k', label: 'Coulomb constant k', type: 'range', min: 0, max: 5, step: 0.05, value: 1 },
      { key: 'mutual', label: 'Free charges push and pull each other', type: 'checkbox', value: true },
      { key: 'friction', label: 'Friction (1/s)', type: 'range', min: 0, max: 3, step: 0.05, value: 0 },
      { key: 'beamSpeed', label: 'Beam speed', type: 'range', min: 1, max: 40, step: 0.5, value: 14 },
      { key: 'show', label: 'Show', type: 'select', value: 'both', options: [
        { value: 'both', label: 'Field lines + potential' },
        { value: 'lines', label: 'Electric field lines' },
        { value: 'potential', label: 'Potential (equipotential contours)' },
        { value: 'arrows', label: 'Field arrows (E and wire B)' },
        { value: 'none', label: 'Charges only' },
      ] },
      { key: 'trails', label: 'Trails', type: 'checkbox', value: true },
    ]);
    this.spawnKinds = [
      { id: 'pos', label: 'Fixed + charge' },
      { id: 'neg', label: 'Fixed − charge' },
      { id: 'freePos', label: 'Free + charge (proton-like)' },
      { id: 'freeNeg', label: 'Free − charge (electron-like)' },
      { id: 'wireOut', label: 'Wire, current out of the page ⊙' },
      { id: 'wireIn', label: 'Wire, current into the page ⊗' },
    ];
    this.scenarios = [
      { id: 'dipole', label: 'Dipole: field lines and equipotentials' },
      { id: 'like', label: 'Two like charges repel' },
      { id: 'capacitor', label: 'Capacitor deflects an electron beam' },
      { id: 'cyclotron', label: 'Charges circling in a magnetic field' },
      { id: 'spectrometer', label: 'Mass spectrometer sorts ions by mass' },
      { id: 'wires', label: 'Currents in wires attract and repel' },
      { id: 'coulomb', label: "Coulomb's law: a crowd of free charges" },
    ];
    this.energyTool = { label: 'Speed up charges', negLabel: 'Slow down' };
    this.chartKeys = ['KE', 'E'];
    this.loadScenario('dipole');
  }

  bounds() {
    return { x: 0, y: 0, w: W, h: H };
  }

  charge(x, y, q, { m = 1, fixed = true, vx = 0, vy = 0, beam = false } = {}) {
    const c = { id: this.nextId++, x, y, q, m, fixed, vx, vy, beam };
    this.charges.push(c);
    return c;
  }

  wire(x, y, I, { fixed = false, m = 1 } = {}) {
    const w = { id: this.nextId++, x, y, I, m, fixed, vx: 0, vy: 0 };
    this.wires.push(w);
    return w;
  }

  loadScenario(id) {
    super.loadScenario(id);
    this.rng.seed(31);
    const pr = PRESETS[id] ?? PRESETS.dipole;
    Object.assign(this.params, pr, { k: 1, beamSpeed: 14 });
    this.charges = []; this.wires = []; this.emitters = []; this.plates = [];
    this.bRegion = null;
    this.detector = null;
    this.hits = [];
    this.trails = new Map();
    this.emitClock = 0; this.emitted = 0;
    if (id === 'dipole') {
      this.charge(36, 35, 6); this.charge(64, 35, -6);
    } else if (id === 'like') {
      this.charge(38, 35, 6); this.charge(62, 35, 6);
    } else if (id === 'capacitor') {
      // Two plates made of many small fixed charges; the beam enters from the left.
      for (let i = 0; i < 26; i++) {
        const x = 30 + i * 1.6;
        this.charge(x, 24, 0.9);
        this.charge(x, 46, -0.9);
      }
      this.plates = [{ x: 29.5, y: 23.2, w: 41, h: 1.6, sign: 1 }, { x: 29.5, y: 45.2, w: 41, h: 1.6, sign: -1 }];
      this.emitters = [{ x: 6, y: 35, q: -1, m: 0.2, every: 0.25 }];
    } else if (id === 'cyclotron') {
      const set = [[50, 35, 1, 1, 8], [50, 35, 1, 1, 14], [50, 35, 1, 2, 10], [50, 35, -1, 1, 10]];
      for (const [x, y, q, m, v] of set) this.charge(x, y, q, { m, fixed: false, vx: 0, vy: -v });
    } else if (id === 'spectrometer') {
      this.bRegion = { x: 40, y: 0, w: 60, h: H };
      this.emitters = [{ x: 4, y: 60, q: 1, m: 1, every: 0.35, alt: [1, 2, 3] }];
      this.detector = { x: 40, y0: 2, y1: 57 };
    } else if (id === 'wires') {
      this.wire(38, 28, 3); this.wire(58, 28, 3); this.wire(48, 50, -3);
    } else if (id === 'coulomb') {
      for (let i = 0; i < 36; i++) {
        this.charge(this.rng.range(15, 85), this.rng.range(10, 60), i % 2 ? 1 : -1, { m: 1, fixed: false, vx: this.rng.gaussian(0, 1), vy: this.rng.gaussian(0, 1) });
      }
    }
    this.fieldVersion = -1;
  }

  saveState() {
    return {
      charges: this.charges.map((c) => pick(c, ['id', 'x', 'y', 'q', 'm', 'fixed', 'vx', 'vy', 'beam'])),
      wires: this.wires.map((w) => pick(w, ['id', 'x', 'y', 'I', 'm', 'fixed', 'vx', 'vy'])),
      emitters: this.emitters.map((e) => ({ ...e })),
      plates: this.plates.map((p) => ({ ...p })),
      bRegion: this.bRegion, emitClock: this.emitClock, emitted: this.emitted, detector: this.detector, hits: this.hits.map((h) => ({ ...h })),
    };
  }

  loadState(st) {
    const ok = (o) => Number.isFinite(o.x) && Number.isFinite(o.y);
    this.charges = (st.charges ?? []).filter(ok).map((c) => ({ ...c }));
    this.wires = (st.wires ?? []).filter(ok).map((w) => ({ ...w }));
    this.emitters = (st.emitters ?? []).filter(ok).map((e) => ({ ...e }));
    this.plates = (st.plates ?? []).map((p) => ({ ...p }));
    this.bRegion = st.bRegion ?? null;
    this.detector = st.detector ?? null;
    this.hits = (st.hits ?? []).filter((h) => Number.isFinite(h.y)).map((h) => ({ ...h }));
    this.emitClock = Number.isFinite(st.emitClock) ? st.emitClock : 0;
    this.emitted = Number.isFinite(st.emitted) ? st.emitted : 0;
    this.nextId = Math.max(this.nextId, ...this.charges.map((c) => c.id + 1), ...this.wires.map((w) => w.id + 1));
    this.trails = new Map();
    this.fieldVersion = -1;
  }

  /** Electric field at (x, y) from all charges except `skip`, plus the uniform field. */
  fieldAt(x, y, skip = null, onlyFixed = false) {
    const k = this.params.k;
    let ex = this.params.Ex, ey = this.params.Ey;
    for (const c of this.charges) {
      if (c === skip || (onlyFixed && !c.fixed)) continue;
      const dx = x - c.x, dy = y - c.y;
      const r2 = dx * dx + dy * dy + EPS * EPS;
      const f = (k * c.q) / (r2 * Math.sqrt(r2));
      ex += f * dx; ey += f * dy;
    }
    return [ex, ey];
  }

  potentialAt(x, y) {
    const k = this.params.k;
    let v = -(this.params.Ex * x + this.params.Ey * y);
    for (const c of this.charges) v += (k * c.q) / Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2 + EPS * EPS);
    return v;
  }

  Bat(x, y) {
    const b = this.bRegion;
    if (b && (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h)) return 0;
    return this.params.B;
  }

  /** In-plane magnetic field of the wires at (x, y) (B ∝ I/r, circling the wire). */
  wireB(x, y, skip = null) {
    let bx = 0, by = 0;
    for (const w of this.wires) {
      if (w === skip) continue;
      const dx = x - w.x, dy = y - w.y, r2 = dx * dx + dy * dy + EPS * EPS;
      // Current out of the page (I > 0) circles counter-clockwise as seen on screen with y down.
      bx += (2 * KM * w.I * dy) / r2;
      by += (-2 * KM * w.I * dx) / r2;
    }
    return [bx, by];
  }

  emit(dt) {
    for (const e of this.emitters) {
      e.t = (e.t ?? 0) + dt;
      while (e.t >= e.every) {
        e.t -= e.every;
        const m = e.alt ? e.alt[this.emitted % e.alt.length] : e.m;
        // Same kinetic energy for every ion from an accelerating voltage: v = √(2qV/m).
        const v = e.alt ? this.params.beamSpeed / Math.sqrt(m) : this.params.beamSpeed;
        this.charge(e.x, e.y + (e.alt ? 0 : this.rng.gaussian(0, 0.3)), e.q, { m, fixed: false, vx: v, vy: 0, beam: true });
        this.emitted++;
      }
    }
  }

  tick(dt) {
    const P = this.params;
    this.emit(dt);
    const free = this.charges.filter((c) => !c.fixed);
    // Electric field on each free charge (from the field of all other charges).
    const E = free.map((c) => (P.mutual ? this.fieldAt(c.x, c.y, c) : this.fieldAt(c.x, c.y, c, true)));
    const fr = Math.exp(-P.friction * dt);
    free.forEach((c, i) => {
      // Boris push: half electric kick, magnetic rotation, half electric kick.
      const qm = c.q / c.m, h = 0.5 * qm * dt;
      let vx = c.vx + h * E[i][0], vy = c.vy + h * E[i][1];
      const t = 0.5 * qm * this.Bat(c.x, c.y) * dt;
      if (t !== 0) {
        // With y pointing down on screen, "out of the page" is −z, so v × B = (−vy·B, vx·B).
        const px = vx - vy * t, py = vy + vx * t;
        const s = (2 * t) / (1 + t * t);
        vx -= py * s; vy += px * s;
      }
      vx += h * E[i][0]; vy += h * E[i][1];
      c.vx = vx * fr; c.vy = vy * fr;
      const sp = Math.hypot(c.vx, c.vy);
      if (sp > 200) { c.vx *= 200 / sp; c.vy *= 200 / sp; }
    });
    for (const c of free) {
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.beam) continue;
      if (c.x < 1) { c.x = 1; c.vx = Math.abs(c.vx); } else if (c.x > W - 1) { c.x = W - 1; c.vx = -Math.abs(c.vx); }
      if (c.y < 1) { c.y = 1; c.vy = Math.abs(c.vy); } else if (c.y > H - 1) { c.y = H - 1; c.vy = -Math.abs(c.vy); }
    }
    // Ions coming back out of the magnet land on the detector plate, which records where.
    const det = this.detector;
    if (det) {
      for (const c of free) {
        if (c.beam && c.vx < 0 && c.x < det.x && c.y > det.y0 && c.y < det.y1) {
          this.hits.push({ y: c.y, m: c.m });
          if (this.hits.length > 90) this.hits.shift();
          c.gone = true;
        }
      }
    }
    this.charges = this.charges.filter((c) => !c.gone && (!c.beam || (c.x > -5 && c.x < W + 5 && c.y > -5 && c.y < H + 5)));
    // Wires: force per length between parallel currents, F = I × B.
    if (this.wires.length > 1 && P.mutual) {
      const F = this.wires.map((w) => { const [bx, by] = this.wireB(w.x, w.y, w); return [w.I * by, -w.I * bx]; });
      this.wires.forEach((w, i) => {
        if (w.fixed) return;
        w.vx = (w.vx + (F[i][0] / w.m) * dt) * fr;
        w.vy = (w.vy + (F[i][1] / w.m) * dt) * fr;
        w.x = clamp(w.x + w.vx * dt, 2, W - 2); w.y = clamp(w.y + w.vy * dt, 2, H - 2);
      });
      // Wires that touch stop (they are rods, not points).
      for (let i = 0; i < this.wires.length; i++) for (let j = i + 1; j < this.wires.length; j++) {
        const a = this.wires[i], b = this.wires[j], d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < 3) {
          const nx = (b.x - a.x) / (d || 1), ny = (b.y - a.y) / (d || 1), push = (3 - d) / 2;
          if (!a.fixed) { a.x -= nx * push; a.y -= ny * push; a.vx = a.vy = 0; }
          if (!b.fixed) { b.x += nx * push; b.y += ny * push; b.vx = b.vy = 0; }
        }
      }
    }
    this.time += dt;
  }

  step(dt) {
    const T = Math.min(dt, 0.05) * this.params.speed;
    const n = Math.max(1, Math.ceil(T / 0.004));
    for (let i = 0; i < n; i++) this.tick(T / n);
    if (this.params.trails) {
      for (const c of this.charges) {
        if (c.fixed) continue;
        let t = this.trails.get(c.id);
        if (!t) this.trails.set(c.id, (t = []));
        t.push(c.x, c.y);
        if (t.length > 600) t.splice(0, 2);
      }
      for (const id of this.trails.keys()) if (!this.charges.some((c) => c.id === id)) this.trails.delete(id);
    }
  }

  kinetic() {
    let e = 0;
    for (const c of this.charges) if (!c.fixed) e += 0.5 * c.m * (c.vx * c.vx + c.vy * c.vy);
    for (const w of this.wires) if (!w.fixed) e += 0.5 * w.m * (w.vx * w.vx + w.vy * w.vy);
    return e;
  }

  /** Total energy of the moving charges: kinetic + Coulomb + external field. */
  totalEnergy() {
    const k = this.params.k, cs = this.charges;
    let u = 0;
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i];
      if (!a.fixed) u -= a.q * (this.params.Ex * a.x + this.params.Ey * a.y);
      for (let j = i + 1; j < cs.length; j++) {
        const b = cs[j];
        if (a.fixed && b.fixed) continue;
        if (!this.params.mutual && !a.fixed && !b.fixed) continue;
        u += (k * a.q * b.q) / Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + EPS * EPS);
      }
    }
    return this.kinetic() + u;
  }

  stats() {
    const P = this.params;
    const free = this.charges.filter((c) => !c.fixed);
    const out = [
      { key: 'n', label: 'Charges (fixed / free)', value: `${this.charges.length - free.length} / ${free.length}` },
      { key: 'Q', label: 'Total charge', value: Number(this.charges.reduce((s, c) => s + c.q, 0).toFixed(2)) },
      { key: 'KE', label: 'Kinetic energy', value: Number(this.kinetic().toFixed(2)), color: '#ff8c5a' },
      { key: 'E', label: 'Total energy (KE + PE)', value: Number(this.totalEnergy().toFixed(2)), color: '#7fb2ff' },
    ];
    const B = P.B;
    if (B !== 0 && free.length) {
      const c = free[0], v = Math.hypot(c.vx, c.vy);
      out.push({ key: 'r', label: `Circle radius m·v/(|q|B) of #${c.id}`, value: Number(((c.m * v) / Math.abs(c.q * B)).toFixed(2)) });
      out.push({ key: 'T', label: 'Period 2πm/(|q|B)', value: Number(((TAU * c.m) / Math.abs(c.q * B)).toFixed(2)), unit: 's' });
    }
    if (this.detector && this.hits.length) {
      for (const m of [...new Set(this.hits.map((h) => h.m))].sort((a, b) => a - b)) {
        const ys = this.hits.filter((h) => h.m === m).map((h) => h.y);
        const r = (m * (this.params.beamSpeed / Math.sqrt(m))) / Math.abs(this.params.B || 1e-9);
        out.push({ key: `hit${m}`, label: `Mass ${m}: lands at (predicted 60 − 2r)`, value: `${(ys.reduce((a, b) => a + b, 0) / ys.length).toFixed(1)} (${(60 - 2 * r).toFixed(1)})` });
      }
    }
    if (this.wires.length >= 2) {
      const [a, b] = this.wires, d = Math.hypot(a.x - b.x, a.y - b.y);
      out.push({ key: 'Fw', label: `Force per length, wires #${a.id}–#${b.id}`, value: `${fmt((2 * KM * Math.abs(a.I * b.I)) / Math.max(d, 1e-6))} (${a.I * b.I > 0 ? 'attract' : 'repel'})` });
    }
    return out;
  }

  // ---------- interaction ----------

  pick(x, y, r) {
    let best = null, bd = Math.max(r, 2) ** 2;
    for (const o of [...this.charges, ...this.wires]) {
      const d = (o.x - x) ** 2 + (o.y - y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  locate(o) {
    return this.charges.includes(o) || this.wires.includes(o) ? { x: o.x, y: o.y, r: 2 } : null;
  }

  describe(o) {
    if ('I' in o) {
      return {
        title: `Wire #${o.id}`,
        fields: [
          { key: 'I', label: 'Current (+ out of the page)', type: 'number', value: o.I, step: 0.5 },
          { key: 'fixed', label: 'Held in place', type: 'select', value: o.fixed ? 'yes' : 'no', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
        ],
      };
    }
    const [ex, ey] = this.fieldAt(o.x, o.y, o);
    return {
      title: `${o.fixed ? 'Fixed' : 'Free'} charge #${o.id}`,
      fields: [
        { key: 'q', label: 'Charge q', type: 'number', value: o.q, step: 0.5 },
        { key: 'm', label: 'Mass m', type: 'number', value: o.m, step: 0.1 },
        { key: 'fixed', label: 'Held in place', type: 'select', value: o.fixed ? 'yes' : 'no', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
        { key: 'vx', label: 'Velocity x', type: 'number', value: o.vx, step: 0.5 },
        { key: 'vy', label: 'Velocity y', type: 'number', value: o.vy, step: 0.5 },
        { key: 'F', label: 'Electric force on it', type: 'readonly', value: fmt(Math.hypot(ex, ey) * Math.abs(o.q)) },
      ],
    };
  }

  setProperty(o, key, value) {
    if (key === 'fixed') { o.fixed = value === 'yes'; o.vx = o.vy = 0; }
    else if (key === 'I' && Number.isFinite(value)) o.I = clamp(value, -20, 20);
    else if (key === 'q' && Number.isFinite(value)) o.q = clamp(value, -20, 20);
    else if (key === 'm' && Number.isFinite(value)) o.m = clamp(value, 0.05, 100);
    else if ((key === 'vx' || key === 'vy') && Number.isFinite(value)) o[key] = clamp(value, -100, 100);
    this.fieldVersion = -1;
  }

  add(kind, x, y) {
    x = clamp(x, 1, W - 1); y = clamp(y, 1, H - 1);
    this.fieldVersion = -1;
    switch (kind) {
      case 'pos': return this.charge(x, y, 3);
      case 'neg': return this.charge(x, y, -3);
      case 'freePos': return this.charge(x, y, 1, { m: 1, fixed: false });
      case 'freeNeg': return this.charge(x, y, -1, { m: 0.2, fixed: false });
      case 'wireOut': return this.wire(x, y, 3);
      case 'wireIn': return this.wire(x, y, -3);
      default: return null;
    }
  }

  remove(o) {
    this.charges = this.charges.filter((c) => c !== o);
    this.wires = this.wires.filter((w) => w !== o);
    this.fieldVersion = -1;
  }

  move(o, x, y) {
    o.x = clamp(x, 0.5, W - 0.5); o.y = clamp(y, 0.5, H - 0.5);
    o.vx = 0; o.vy = 0;
    this.fieldVersion = -1;
  }

  impulse(o, x, y, dx, dy) {
    const targets = o ? [o] : [...this.charges, ...this.wires].filter((c) => !c.fixed && (c.x - x) ** 2 + (c.y - y) ** 2 < 64);
    for (const t of targets) { t.vx = clamp(t.vx + dx * 0.5, -100, 100); t.vy = clamp(t.vy + dy * 0.5, -100, 100); }
  }

  energy(x, y, r, amount) {
    const f = Math.sqrt(clamp(1 + amount, 0.2, 3));
    for (const c of this.charges) {
      if (c.fixed || (c.x - x) ** 2 + (c.y - y) ** 2 > r * r) continue;
      c.vx *= f; c.vy *= f;
    }
  }

  // ---------- drawing ----------

  /** Field lines traced from the positive charges (or from the negative ones, backwards). */
  traceLines() {
    const cs = this.charges;
    const pos = cs.filter((c) => c.q > 0), neg = cs.filter((c) => c.q < 0);
    const srcs = pos.length ? pos : neg, dir = pos.length ? 1 : -1;
    const qsum = srcs.reduce((s, c) => s + Math.abs(c.q), 0);
    const lines = [];
    if (!qsum) return lines;
    const per = MAX_LINES / qsum;
    for (const s of srcs) {
      const n = Math.max(srcs.length > 12 ? 1 : 4, Math.round(Math.abs(s.q) * per));
      for (let k = 0; k < n; k++) {
        const a = (TAU * (k + 0.5)) / n;
        let x = s.x + Math.cos(a) * 1.2, y = s.y + Math.sin(a) * 1.2;
        const pts = [x, y];
        for (let i = 0; i < 260; i++) {
          let [ex, ey] = this.fieldAt(x, y);
          let m = Math.hypot(ex, ey) || 1;
          const h = 0.7 * dir;
          const mx = x + (ex / m) * h * 0.5, my = y + (ey / m) * h * 0.5;
          [ex, ey] = this.fieldAt(mx, my);
          m = Math.hypot(ex, ey) || 1;
          x += (ex / m) * h; y += (ey / m) * h;
          pts.push(x, y);
          if (x < -10 || x > W + 10 || y < -10 || y > H + 10) break;
          const end = (dir > 0 ? neg : pos).some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 < 1.2);
          if (end) break;
        }
        lines.push(pts);
      }
    }
    return lines;
  }

  updateFields() {
    const key = this.charges.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)},${c.q}`).join(';') + `|${this.params.Ex},${this.params.Ey},${this.params.k}`;
    if (key === this.fieldKey) return;
    this.fieldKey = key;
    const show = this.params.show;
    this.lines = show === 'both' || show === 'lines' ? this.traceLines() : [];
    if (show === 'both' || show === 'potential') {
      let vmax = 1e-9;
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
        const v = this.potentialAt(((i + 0.5) * W) / GX, ((j + 0.5) * H) / GY);
        this.V[j * GX + i] = v;
      }
      for (const v of this.V) vmax = Math.max(vmax, Math.abs(v));
      this.vmax = vmax;
    }
  }

  render(ctx, view, opts = {}) {
    const P = this.params;
    if (this.lastShow !== P.show) { this.fieldKey = null; this.lastShow = P.show; }
    this.updateFields();
    const [x0, y0] = view.toScreen(0, 0), [x1, y1] = view.toScreen(W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.fillStyle = '#0b0f1a';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // Magnetic field region (dots = out of the page, crosses = into it).
    if (P.B !== 0) {
      const b = this.bRegion ?? { x: 0, y: 0, w: W, h: H };
      const [bx0, by0] = view.toScreen(b.x, b.y), [bx1, by1] = view.toScreen(b.x + b.w, b.y + b.h);
      ctx.fillStyle = P.B > 0 ? 'rgba(120,200,120,0.06)' : 'rgba(200,120,200,0.06)';
      ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
      ctx.strokeStyle = ctx.fillStyle = 'rgba(160,200,170,0.35)'; ctx.lineWidth = 1;
      for (let y = b.y + 5; y < b.y + b.h; y += 10) for (let x = b.x + 5; x < b.x + b.w; x += 10) {
        const [sx, sy] = view.toScreen(x, y);
        if (P.B > 0) { ctx.beginPath(); ctx.arc(sx, sy, 1.5, 0, TAU); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(sx - 3, sy - 3); ctx.lineTo(sx + 3, sy + 3); ctx.moveTo(sx + 3, sy - 3); ctx.lineTo(sx - 3, sy + 3); ctx.stroke(); }
      }
    }
    if ((P.show === 'both' || P.show === 'potential') && this.charges.length) {
      if (!this.img) {
        this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(GX, GY) : Object.assign(document.createElement('canvas'), { width: GX, height: GY });
        this.cctx = this.canvas.getContext('2d');
        this.img = this.cctx.createImageData(GX, GY);
      }
      // Colour by a compressed potential, with contour lines at equal steps of V.
      const d = this.img.data, vm = Math.log1p(4 * (this.vmax || 1));
      for (let i = 0; i < GX * GY; i++) {
        const V = this.V[i];
        const v = (Math.sign(V) * Math.log1p(4 * Math.abs(V))) / vm;
        const a = Math.min(1, Math.abs(v) * 1.4);
        const f = Math.abs(V / 0.2) % 1;
        const band = f < 0.1 || f > 0.9 ? 0.45 : 0;
        d[i * 4] = v > 0 ? 40 + 170 * a : 25; d[i * 4 + 1] = 28 + 30 * a * 0.5; d[i * 4 + 2] = v < 0 ? 50 + 170 * a : 40;
        d[i * 4 + 3] = Math.round(255 * Math.min(1, 0.7 * a + band));
      }
      this.cctx.putImageData(this.img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.canvas, x0, y0, x1 - x0, y1 - y0);
    }
    if (this.lines?.length && (P.show === 'both' || P.show === 'lines')) {
      ctx.strokeStyle = 'rgba(255,230,160,0.55)'; ctx.lineWidth = 1.2;
      for (const pts of this.lines) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          const [sx, sy] = view.toScreen(pts[i], pts[i + 1]);
          if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
        }
        ctx.stroke();
        // An arrowhead part-way along shows the direction of E.
        const mid = Math.floor(pts.length / 4) * 2;
        if (mid >= 2 && mid + 3 < pts.length) {
          const [ax, ay] = view.toScreen(pts[mid], pts[mid + 1]), [bx, by] = view.toScreen(pts[mid + 2], pts[mid + 3]);
          const an = Math.atan2(by - ay, bx - ax);
          ctx.beginPath(); ctx.moveTo(bx, by);
          ctx.lineTo(bx - 6 * Math.cos(an - 0.4), by - 6 * Math.sin(an - 0.4));
          ctx.moveTo(bx, by); ctx.lineTo(bx - 6 * Math.cos(an + 0.4), by - 6 * Math.sin(an + 0.4));
          ctx.stroke();
        }
      }
    }
    if (P.show === 'arrows') {
      ctx.lineWidth = 1.2;
      for (let y = 3; y < H; y += 5) for (let x = 3; x < W; x += 5) {
        const [sx, sy] = view.toScreen(x, y);
        if (this.charges.length || P.Ex || P.Ey) {
          const [ex, ey] = this.fieldAt(x, y), m = Math.hypot(ex, ey);
          if (m > 1e-6) {
            const L = Math.min(1, Math.log1p(m * 4) / 3) * 2.2 * view.scale;
            ctx.strokeStyle = 'rgba(255,220,140,0.75)';
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (ex / m) * L, sy + (ey / m) * L); ctx.stroke();
          }
        }
        if (this.wires.length) {
          const [bx, by] = this.wireB(x, y), m = Math.hypot(bx, by);
          if (m > 1e-6) {
            const L = Math.min(1, Math.log1p(m * 8) / 3) * 2.2 * view.scale;
            ctx.strokeStyle = 'rgba(140,220,255,0.8)';
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (bx / m) * L, sy + (by / m) * L); ctx.stroke();
            ctx.fillStyle = 'rgba(140,220,255,0.8)';
            ctx.beginPath(); ctx.arc(sx + (bx / m) * L, sy + (by / m) * L, 1.3, 0, TAU); ctx.fill();
          }
        }
      }
    }
    // Capacitor plates.
    for (const p of this.plates) {
      const [a, b] = view.toScreen(p.x, p.y), [c, d] = view.toScreen(p.x + p.w, p.y + p.h);
      ctx.fillStyle = p.sign > 0 ? '#c25a5a' : '#4f73c2';
      ctx.fillRect(a, b, c - a, d - b);
    }
    // Detector plate with the landing spots, coloured by mass.
    if (this.detector) {
      const dt = this.detector;
      const [dx, dy0] = view.toScreen(dt.x, dt.y0), [, dy1] = view.toScreen(dt.x, dt.y1);
      ctx.fillStyle = '#3d4660'; ctx.fillRect(dx - 4, dy0, 4, dy1 - dy0);
      for (const h of this.hits) {
        const [, hy] = view.toScreen(0, h.y);
        ctx.fillStyle = ['#ffd166', '#6ee07a', '#c58cff', '#ff8c5a'][(h.m - 1) % 4];
        ctx.fillRect(dx - 9, hy - 1, 8, 2);
      }
    }
    // Emitters.
    for (const e of this.emitters) {
      const [sx, sy] = view.toScreen(e.x, e.y);
      ctx.fillStyle = '#59617a'; ctx.fillRect(sx - 10, sy - 5, 12, 10);
    }
    // Trails.
    if (P.trails) {
      for (const [id, t] of this.trails) {
        const c = this.charges.find((q) => q.id === id);
        ctx.strokeStyle = c && c.q < 0 ? 'rgba(110,170,255,0.45)' : 'rgba(255,130,110,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < t.length; i += 2) { const [sx, sy] = view.toScreen(t[i], t[i + 1]); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }
        ctx.stroke();
      }
    }
    // Charges.
    for (const c of this.charges) {
      if (this.plates.length && c.fixed) continue; // plate charges are drawn as the plates
      const [sx, sy] = view.toScreen(c.x, c.y);
      const r = Math.max(2.5, (c.fixed ? 1.4 + 0.25 * Math.sqrt(Math.abs(c.q)) : 0.45 + 0.2 * Math.sqrt(c.m)) * view.scale);
      ctx.fillStyle = this.detector && c.beam ? ['#ffd166', '#6ee07a', '#c58cff', '#ff8c5a'][(c.m - 1) % 4] : c.q > 0 ? '#ff5c5c' : c.q < 0 ? '#5c9cff' : '#aaa';
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
      if (r > 5) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.2, r * 0.18);
        ctx.beginPath(); ctx.moveTo(sx - r * 0.5, sy); ctx.lineTo(sx + r * 0.5, sy);
        if (c.q > 0) { ctx.moveTo(sx, sy - r * 0.5); ctx.lineTo(sx, sy + r * 0.5); }
        ctx.stroke();
      }
      if (c === opts.selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, r + 4, 0, TAU); ctx.stroke(); }
    }
    // Wires: ⊙ current out of the page, ⊗ into it.
    for (const w of this.wires) {
      const [sx, sy] = view.toScreen(w.x, w.y);
      const r = Math.max(6, 1.5 * view.scale);
      ctx.fillStyle = '#c98a3a'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2a1d0c'; ctx.lineWidth = 2; ctx.fillStyle = '#2a1d0c';
      if (w.I >= 0) { ctx.beginPath(); ctx.arc(sx, sy, r * 0.25, 0, TAU); ctx.fill(); }
      else { const s = r * 0.5; ctx.beginPath(); ctx.moveTo(sx - s, sy - s); ctx.lineTo(sx + s, sy + s); ctx.moveTo(sx + s, sy - s); ctx.lineTo(sx - s, sy + s); ctx.stroke(); }
      if (w === opts.selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, r + 4, 0, TAU); ctx.stroke(); }
    }
    ctx.restore();
  }
}
