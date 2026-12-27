import { Simulation } from '../core/simulation.js';
import { clamp, TAU, fmt } from '../core/math.js';
import { pick } from '../core/serialize.js';
import { KB, CellGrid, contact, bounce, thermalVelocity, wallVelocity } from './gas.js';

export const SPECIES = {
  A2: { label: 'A₂', atoms: ['#ff6b6b', '#ff6b6b'], m: 32, r: 0.55 },
  B2: { label: 'B₂', atoms: ['#5aa9ff', '#5aa9ff'], m: 28, r: 0.55 },
  AB: { label: 'AB', atoms: ['#ff6b6b', '#5aa9ff'], m: 30, r: 0.55 },
  F: { label: 'Fuel F', atoms: ['#9be564'], m: 16, r: 0.5 },
  O2: { label: 'O₂', atoms: ['#ff9f43', '#ff9f43'], m: 32, r: 0.55 },
  P: { label: 'Product P', atoms: ['#cfd6e6', '#ff9f43'], m: 28, r: 0.55 },
  W: { label: 'Product W', atoms: ['#7ce0ff'], m: 20, r: 0.5 },
};

/** Each reaction is X + Y ⇌ P + Q (two in, two out), so momentum and energy can be conserved exactly. */
export const REACTIONS = {
  ab: { fwd: ['A2', 'B2'], rev: ['AB', 'AB'], label: 'A₂ + B₂ ⇌ 2 AB' },
  burn: { fwd: ['F', 'O2'], rev: ['P', 'W'], label: 'F + O₂ → P + W' },
};

const W = 60, H = 40; // box (nm)
const CAT_RANGE = 1.6; // collisions this close to a catalyst plate are catalysed (nm)

const PRESETS = {
  equilibrium: { reaction: 'ab', Ea: 9, dH: -4, reverse: true, thermostat: true, temperature: 400, catalyst: false, counts: { A2: 110, B2: 110 } },
  temperature: { reaction: 'ab', Ea: 14, dH: -6, reverse: false, thermostat: true, temperature: 300, catalyst: false, counts: { A2: 110, B2: 110 } },
  catalyst: { reaction: 'ab', Ea: 16, dH: -6, reverse: false, thermostat: true, temperature: 350, catalyst: true, counts: { A2: 100, B2: 100 } },
  combustion: { reaction: 'burn', Ea: 20, dH: -12, reverse: false, thermostat: false, temperature: 340, catalyst: false, counts: { F: 70, O2: 140 } },
  endothermic: { reaction: 'ab', Ea: 15, dH: 6, reverse: false, thermostat: false, temperature: 650, catalyst: false, counts: { A2: 110, B2: 110 } },
  lechatelier: { reaction: 'ab', Ea: 9, dH: -4, reverse: true, thermostat: true, temperature: 400, catalyst: false, counts: { A2: 40, B2: 40, AB: 140 } },
};

/**
 * Collision theory in a box of gas molecules. Molecules fly and collide as hard
 * discs; a collision between the right partners reacts if its energy along the
 * line of centres exceeds the activation energy (and the orientation is right).
 * Products leave with the collision energy plus the reaction heat, so exothermic
 * reactions heat the gas and endothermic ones cool it.
 */
export class ReactionsSim extends Simulation {
  static meta = {
    id: 'reactions',
    title: 'Chemical Reactions',
    category: 'Matter',
    description:
      'Collision theory with real molecules in motion: reactions happen only when partners hit hard enough. Change temperature, activation energy, reaction heat and catalysts; watch rates, equilibrium (Le Chatelier) and thermal runaway.',
    model: {
      summary: 'Hard-disc gas in which X + Y ⇌ P + Q reacts when the collision energy along the line of centres exceeds the activation energy.',
      equations: [
        'Collision energy E = ½·μ·(v_rel·n)², μ = m₁m₂/(m₁+m₂)',
        'React if E > Eₐ (Eₐ − ΔEcat near a catalyst) and a random number < steric factor p',
        'Reverse barrier Eₐ,rev = Eₐ − ΔH; the products share E_rel − ΔH (energy and momentum conserved)',
        'Rate ∝ p·Z·exp(−Eₐ/RT) (Arrhenius); at equilibrium Q = [AB]²/([A₂][B₂]) settles to K',
        'Temperature from ⟨½mv²⟩ = RT (two dimensions)',
      ],
      assumptions: [
        'Two-dimensional hard discs; no forces between molecules except at contact.',
        'Every reaction has two reactants and two products, so a single collision conserves momentum and energy.',
        'Barriers are a few kJ/mol (scaled down) so that reactions happen within seconds of screen time.',
        'Thermostatted walls re-emit molecules at the wall temperature; insulated walls are perfectly elastic.',
      ],
      references: [
        'Atkins & de Paula, Physical Chemistry — collision theory and the Arrhenius equation',
        'Le Chatelier (1884), shifts of chemical equilibrium',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 'ps';
    this.background = '#090c14';
    this.parts = [];
    this.plates = [];
    this.grid = new CellGrid();
    this.hist = new Float64Array(40); // recent collision energies (display only)
    this.flashes = [];
    this.defineParams([
      { key: 'speed', label: 'Speed (ps per second)', type: 'range', min: 20, max: 4000, value: 250, log: true },
      { key: 'temperature', label: 'Wall temperature (K)', type: 'range', min: 50, max: 2500, step: 10, value: 400 },
      { key: 'thermostat', label: 'Walls hold the temperature (heat bath)', type: 'checkbox', value: true },
      { key: 'Ea', label: 'Activation energy Eₐ (kJ/mol)', type: 'range', min: 0, max: 30, step: 0.5, value: 9 },
      { key: 'dH', label: 'Reaction heat ΔH (kJ/mol, < 0 releases heat)', type: 'range', min: -50, max: 20, step: 1, value: -4 },
      { key: 'reverse', label: 'Reverse reaction allowed', type: 'checkbox', value: true },
      { key: 'steric', label: 'Steric factor (right orientation)', type: 'range', min: 0.02, max: 1, step: 0.02, value: 1 },
      { key: 'catalyst', label: 'Catalyst plates', type: 'checkbox', value: false },
      { key: 'catDrop', label: 'Catalyst lowers Eₐ by (kJ/mol)', type: 'range', min: 0, max: 25, step: 0.5, value: 10 },
      { key: 'showEnergy', label: 'Show energy diagram', type: 'checkbox', value: true },
    ]);
    this.spawnKinds = [
      ...Object.entries(SPECIES).map(([id, s]) => ({ id, label: `${s.label} molecule` })),
      { id: 'puff', label: 'Puff of 20 reactant molecules' },
    ];
    this.scenarios = [
      { id: 'equilibrium', label: 'Reversible reaction reaches equilibrium' },
      { id: 'temperature', label: 'Rate vs. temperature (Arrhenius)' },
      { id: 'catalyst', label: 'A catalyst lowers the barrier' },
      { id: 'combustion', label: 'Exothermic: thermal runaway (insulated)' },
      { id: 'endothermic', label: 'Endothermic: the gas cools itself' },
      { id: 'lechatelier', label: "Le Chatelier: add A₂ to an equilibrium" },
    ];
    this.energyTool = { label: 'Heat', negLabel: 'Cool' };
    this.loadScenario('equilibrium');
  }

  bounds() {
    return { x: -1, y: -1, w: this.params.showEnergy ? W + 38 : W + 2, h: H + 2 };
  }

  get rx() {
    return REACTIONS[this.reaction];
  }

  makePart(s, x, y, T = this.params.temperature) {
    const sp = SPECIES[s];
    const [vx, vy] = thermalVelocity(this.rng, sp.m, T);
    const p = { id: this.nextId++, s, x: clamp(x, sp.r, W - sp.r), y: clamp(y, sp.r, H - sp.r), vx, vy, a: this.rng.range(0, TAU), w: this.rng.gaussian(0, 0.05) };
    this.parts.push(p);
    return p;
  }

  loadScenario(id) {
    super.loadScenario(id);
    this.rng.seed(17);
    const pr = PRESETS[id] ?? PRESETS.equilibrium;
    const P = this.params;
    Object.assign(P, { Ea: pr.Ea, dH: pr.dH, reverse: pr.reverse, thermostat: pr.thermostat, temperature: pr.temperature, catalyst: pr.catalyst });
    this.reaction = pr.reaction;
    this.parts = [];
    this.plates = [{ x: 18, y: 12, w: 2, h: 16 }, { x: 40, y: 12, w: 2, h: 16 }];
    for (const [s, n] of Object.entries(pr.counts)) {
      for (let i = 0; i < n; i++) this.placeRandom(s);
    }
    this.fwdEvents = 0; this.revEvents = 0;
    this.rateF = 0; this.rateR = 0; this.heat = 0;
    this.hist.fill(0);
    this.flashes = [];
    const sp = [...new Set([...this.rx.fwd, ...this.rx.rev])];
    this.chartKeys = sp;
  }

  placeRandom(s) {
    const r = SPECIES[s].r;
    for (let tries = 0; tries < 30; tries++) {
      const x = this.rng.range(r, W - r), y = this.rng.range(r, H - r);
      if (this.params.catalyst && this.inPlate(x, y, r)) continue;
      if (this.parts.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < (r + SPECIES[q.s].r) ** 2)) continue;
      return this.makePart(s, x, y);
    }
    return this.makePart(s, this.rng.range(r, W - r), this.rng.range(r, H - r));
  }

  inPlate(x, y, r) {
    return this.plates.some((b) => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r);
  }

  nearCatalyst(x, y) {
    return this.params.catalyst && this.inPlate(x, y, CAT_RANGE);
  }

  saveState() {
    return {
      reaction: this.reaction,
      parts: this.parts.map((p) => pick(p, ['id', 's', 'x', 'y', 'vx', 'vy', 'a', 'w'])),
      plates: this.plates,
      fwdEvents: this.fwdEvents, revEvents: this.revEvents, rateF: this.rateF, rateR: this.rateR, heat: this.heat,
    };
  }

  loadState(st) {
    this.reaction = REACTIONS[st.reaction] ? st.reaction : 'ab';
    this.parts = (st.parts ?? []).filter((p) => SPECIES[p.s]).map((p) => ({ ...p }));
    this.plates = st.plates ?? this.plates;
    for (const k of ['fwdEvents', 'revEvents', 'rateF', 'rateR', 'heat']) this[k] = Number.isFinite(st[k]) ? st[k] : 0;
    this.nextId = Math.max(this.nextId, ...this.parts.map((p) => p.id + 1));
    this.chartKeys = [...new Set([...this.rx.fwd, ...this.rx.rev])];
  }

  /** Barriers {fwd, rev} in kJ/mol for a collision at (x, y). */
  barriers(x, y) {
    const P = this.params;
    let ea = Math.max(P.Ea, P.dH, 0);
    if (this.nearCatalyst(x, y)) ea = Math.max(ea - P.catDrop, P.dH, 0);
    return { fwd: ea, rev: ea - P.dH };
  }

  collide(a, b) {
    const sa = SPECIES[a.s], sb = SPECIES[b.s];
    const c = contact(a, b, sa.r, sb.r);
    if (!c) return;
    const mu = (sa.m * sb.m) / (sa.m + sb.m);
    const E = 0.5 * mu * c.vn * c.vn;
    if (E < this.hist.length) this.hist[Math.floor(E)] += 1;
    const rx = this.rx, P = this.params;
    const isFwd = (a.s === rx.fwd[0] && b.s === rx.fwd[1]) || (a.s === rx.fwd[1] && b.s === rx.fwd[0]);
    const isRev = P.reverse && ((a.s === rx.rev[0] && b.s === rx.rev[1]) || (a.s === rx.rev[1] && b.s === rx.rev[0]));
    if (isFwd || isRev) {
      const bar = this.barriers((a.x + b.x) / 2, (a.y + b.y) / 2);
      const need = isFwd ? bar.fwd : bar.rev;
      if (E > need && this.rng.next() < P.steric) {
        const out = isFwd ? rx.rev : rx.fwd;
        // Keep the first product with the reactant it shares an atom with.
        const [pa, pb] = isFwd ? out : (a.s === rx.rev[0] ? out : [out[1], out[0]]);
        if (this.react(a, b, pa, pb, isFwd ? -P.dH : P.dH)) {
          if (isFwd) this.fwdEvents++; else this.revEvents++;
          this.lastEvents[isFwd ? 0 : 1]++;
          if (this.flashes.length < 60) this.flashes.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: 0, fwd: isFwd });
          return;
        }
      }
    }
    bounce(a, b, sa.m, sb.m, c);
  }

  /** Turn a and b into products pa and pb, releasing heat q (kJ/mol). False if not enough energy. */
  react(a, b, pa, pb, q) {
    const m1 = SPECIES[a.s].m, m2 = SPECIES[b.s].m, M = m1 + m2;
    const n1 = SPECIES[pa].m, n2 = SPECIES[pb].m;
    const vcx = (m1 * a.vx + m2 * b.vx) / M, vcy = (m1 * a.vy + m2 * b.vy) / M;
    const mu = (m1 * m2) / M;
    const erel = 0.5 * mu * ((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2);
    const e = erel + q;
    if (e <= 0) return false;
    const mu2 = (n1 * n2) / (n1 + n2);
    const u = Math.sqrt((2 * e) / mu2);
    const th = this.rng.range(0, TAU), dx = Math.cos(th), dy = Math.sin(th);
    const cx = (m1 * a.x + m2 * b.x) / M, cy = (m1 * a.y + m2 * b.y) / M;
    const sep = SPECIES[pa].r + SPECIES[pb].r + 0.02;
    const N = n1 + n2;
    a.s = pa; b.s = pb;
    a.vx = vcx + (n2 / N) * u * dx; a.vy = vcy + (n2 / N) * u * dy;
    b.vx = vcx - (n1 / N) * u * dx; b.vy = vcy - (n1 / N) * u * dy;
    a.x = clamp(cx + (n2 / N) * sep * dx, 0.5, W - 0.5); a.y = clamp(cy + (n2 / N) * sep * dy, 0.5, H - 0.5);
    b.x = clamp(cx - (n1 / N) * sep * dx, 0.5, W - 0.5); b.y = clamp(cy - (n1 / N) * sep * dy, 0.5, H - 0.5);
    return true;
  }

  walls(p) {
    const sp = SPECIES[p.s], r = sp.r, P = this.params;
    const thermal = (nx, ny) => {
      // A thermal wall re-emits the molecule at the wall temperature; the energy difference is heat.
      const before = 0.5 * sp.m * (p.vx * p.vx + p.vy * p.vy);
      const [vn, vt] = wallVelocity(this.rng, sp.m, P.temperature);
      p.vx = nx * vn - ny * vt; p.vy = ny * vn + nx * vt;
      this.heat += 0.5 * sp.m * (p.vx * p.vx + p.vy * p.vy) - before;
    };
    if (p.x < r) { p.x = r; if (p.vx < 0) { if (P.thermostat) thermal(1, 0); else p.vx = -p.vx; } }
    else if (p.x > W - r) { p.x = W - r; if (p.vx > 0) { if (P.thermostat) thermal(-1, 0); else p.vx = -p.vx; } }
    if (p.y < r) { p.y = r; if (p.vy < 0) { if (P.thermostat) thermal(0, 1); else p.vy = -p.vy; } }
    else if (p.y > H - r) { p.y = H - r; if (p.vy > 0) { if (P.thermostat) thermal(0, -1); else p.vy = -p.vy; } }
    if (P.catalyst) {
      for (const b of this.plates) {
        if (!(p.x > b.x - r && p.x < b.x + b.w + r && p.y > b.y - r && p.y < b.y + b.h + r)) continue;
        // Leave by the nearest face, reflecting elastically.
        const dl = p.x - (b.x - r), dr = b.x + b.w + r - p.x, dt = p.y - (b.y - r), db = b.y + b.h + r - p.y;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) { p.x = b.x - r; if (p.vx > 0) p.vx = -p.vx; }
        else if (m === dr) { p.x = b.x + b.w + r; if (p.vx < 0) p.vx = -p.vx; }
        else if (m === dt) { p.y = b.y - r; if (p.vy > 0) p.vy = -p.vy; }
        else { p.y = b.y + b.h + r; if (p.vy < 0) p.vy = -p.vy; }
      }
    }
  }

  advance(T) {
    const parts = this.parts;
    let left = T, guard = 0;
    this.lastEvents = [0, 0];
    while (left > 1e-9 && guard++ < 1500) {
      let vmax = 0.1;
      for (const p of parts) vmax = Math.max(vmax, Math.abs(p.vx), Math.abs(p.vy));
      const h = Math.min(left, 0.2 / vmax, 0.25);
      for (const p of parts) {
        p.x += p.vx * h; p.y += p.vy * h; p.a += p.w * h;
        this.walls(p);
      }
      this.grid.build(parts, 0, 0, W, H, 1.2);
      this.grid.pairs((i, j) => this.collide(parts[i], parts[j]));
      left -= h;
    }
    const done = T - left;
    this.time += done;
    if (done > 0) {
      const k = Math.min(1, done / 30); // ~30 ps smoothing
      this.rateF += (this.lastEvents[0] / done - this.rateF) * k;
      this.rateR += (this.lastEvents[1] / done - this.rateR) * k;
    }
    for (let i = 0; i < this.hist.length; i++) this.hist[i] *= 0.995;
  }

  step(dt) {
    this.advance(Math.min(dt, 0.05) * this.params.speed);
    for (const f of this.flashes) f.t += Math.min(dt, 0.05);
    this.flashes = this.flashes.filter((f) => f.t < 0.5);
  }

  count(s) {
    let n = 0;
    for (const p of this.parts) if (p.s === s) n++;
    return n;
  }

  temperatureNow() {
    if (!this.parts.length) return 0;
    let e = 0;
    for (const p of this.parts) e += 0.5 * SPECIES[p.s].m * (p.vx * p.vx + p.vy * p.vy);
    return e / this.parts.length / KB;
  }

  quotient() {
    const rx = this.rx, c = (s) => this.count(s);
    const num = rx.rev[0] === rx.rev[1] ? c(rx.rev[0]) ** 2 : c(rx.rev[0]) * c(rx.rev[1]);
    const den = c(rx.fwd[0]) * c(rx.fwd[1]);
    return den > 0 ? num / den : num > 0 ? Infinity : 0;
  }

  stats() {
    const rx = this.rx;
    const species = [...new Set([...rx.fwd, ...rx.rev])];
    const T = this.temperatureNow();
    const Q = this.quotient();
    const bar = this.barriers(-10, -10);
    return [
      { key: 'reaction', label: 'Reaction', value: this.params.reverse && this.reaction === 'ab' ? rx.label : rx.label.replace('⇌', '→') },
      ...species.map((s) => ({ key: s, label: SPECIES[s].label, value: this.count(s), color: SPECIES[s].atoms[SPECIES[s].atoms.length - 1] === SPECIES[s].atoms[0] ? SPECIES[s].atoms[0] : '#c58cff' })),
      { key: 'T', label: 'Gas temperature', value: Math.round(T), unit: 'K' },
      { key: 'rateF', label: 'Forward reactions', value: Number((this.rateF * 1000).toFixed(1)), unit: '/ns' },
      { key: 'rateR', label: 'Reverse reactions', value: Number((this.rateR * 1000).toFixed(1)), unit: '/ns' },
      { key: 'Q', label: 'Reaction quotient Q', value: Number.isFinite(Q) ? Number(Q.toPrecision(3)) : '∞' },
      { key: 'frac', label: 'Collisions above Eₐ (Arrhenius e^(−Eₐ/RT))', value: Number(Math.exp(-bar.fwd / (KB * Math.max(T, 1))).toPrecision(3)) },
      { key: 'heat', label: 'Heat taken from walls', value: Math.round(this.heat), unit: 'kJ/mol' },
      { key: 'events', label: 'Reactions so far (fwd / rev)', value: `${this.fwdEvents} / ${this.revEvents}` },
    ];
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
    return this.parts.includes(p) ? { x: p.x, y: p.y, r: SPECIES[p.s].r * 2 } : null;
  }

  describe(p) {
    const sp = SPECIES[p.s];
    return {
      title: `${sp.label} molecule #${p.id}`,
      fields: [
        { key: 's', label: 'Species', type: 'select', value: p.s, options: Object.entries(SPECIES).map(([value, s]) => ({ value, label: s.label })) },
        { key: 'mass', label: 'Mass (amu)', type: 'readonly', value: sp.m },
        { key: 'vx', label: 'Velocity x (nm/ps)', type: 'number', value: p.vx, step: 0.05 },
        { key: 'vy', label: 'Velocity y (nm/ps)', type: 'number', value: p.vy, step: 0.05 },
        { key: 'ke', label: 'Kinetic energy (kJ/mol)', type: 'readonly', value: fmt(0.5 * sp.m * (p.vx * p.vx + p.vy * p.vy)) },
      ],
    };
  }

  setProperty(p, key, value) {
    if (key === 's' && SPECIES[value]) p.s = value;
    else if ((key === 'vx' || key === 'vy') && Number.isFinite(value)) p[key] = clamp(value, -20, 20);
  }

  add(kind, x, y) {
    const inBox = (v, hi) => clamp(v, 0.6, hi - 0.6);
    if (kind === 'puff') {
      for (let i = 0; i < 20; i++) this.makePart(this.rx.fwd[i % 2], inBox(x + this.rng.gaussian(0, 2), W), inBox(y + this.rng.gaussian(0, 2), H));
      return null;
    }
    if (!SPECIES[kind]) return null;
    return this.makePart(kind, inBox(x, W), inBox(y, H));
  }

  remove(p) {
    this.parts = this.parts.filter((q) => q !== p);
  }

  move(p, x, y) {
    p.x = clamp(x, 0.6, W - 0.6);
    p.y = clamp(y, 0.6, H - 0.6);
  }

  impulse(p, x, y, dx, dy) {
    const targets = p ? [p] : this.parts.filter((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 25);
    for (const t of targets) { t.vx = clamp(t.vx + dx * 0.1, -20, 20); t.vy = clamp(t.vy + dy * 0.1, -20, 20); }
  }

  energy(x, y, r, amount) {
    const f = Math.sqrt(clamp(1 + amount, 0.2, 3));
    for (const p of this.parts) {
      if ((p.x - x) ** 2 + (p.y - y) ** 2 > r * r) continue;
      p.vx = clamp(p.vx * f, -20, 20); p.vy = clamp(p.vy * f, -20, 20);
    }
  }

  // ---------- drawing ----------

  render(ctx, view, opts = {}) {
    const P = this.params;
    const [x0, y0] = view.toScreen(0, 0), [x1, y1] = view.toScreen(W, H);
    ctx.fillStyle = '#0d1220';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const wallT = clamp((P.temperature - 50) / 1500, 0, 1);
    ctx.strokeStyle = P.thermostat ? `hsl(${220 - 220 * wallT},80%,55%)` : '#59617a';
    ctx.lineWidth = P.thermostat ? 3 : 2;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    if (P.catalyst) {
      for (const b of this.plates) {
        const [a0, b0] = view.toScreen(b.x, b.y), [a1, b1] = view.toScreen(b.x + b.w, b.y + b.h);
        ctx.fillStyle = 'rgba(200,210,230,0.08)';
        const pad = CAT_RANGE * view.scale;
        ctx.fillRect(a0 - pad, b0 - pad, a1 - a0 + 2 * pad, b1 - b0 + 2 * pad);
        ctx.fillStyle = '#8c93a8';
        ctx.fillRect(a0, b0, a1 - a0, b1 - b0);
        ctx.fillStyle = '#c0c7d8';
        for (let yy = b0 + 3; yy < b1 - 2; yy += 6) ctx.fillRect(a0 + 1, yy, a1 - a0 - 2, 1);
      }
    }
    for (const f of this.flashes) {
      const [sx, sy] = view.toScreen(f.x, f.y);
      ctx.strokeStyle = f.fwd ? `rgba(255,230,120,${1 - f.t * 2})` : `rgba(160,200,255,${1 - f.t * 2})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, (1 + f.t * 6) * view.scale, 0, TAU); ctx.stroke();
    }
    for (const p of this.parts) {
      const sp = SPECIES[p.s];
      const [sx, sy] = view.toScreen(p.x, p.y);
      const r = Math.max(1.2, sp.r * view.scale);
      if (sp.atoms.length === 1) {
        ctx.fillStyle = sp.atoms[0];
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
      } else {
        const ox = Math.cos(p.a) * r * 0.55, oy = Math.sin(p.a) * r * 0.55;
        for (let k = 0; k < 2; k++) {
          ctx.fillStyle = sp.atoms[k];
          ctx.beginPath(); ctx.arc(sx + (k ? ox : -ox), sy + (k ? oy : -oy), r * 0.78, 0, TAU); ctx.fill();
        }
      }
      if (p === opts.selected) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sx, sy, r * 2, 0, TAU); ctx.stroke();
      }
    }
    if (P.showEnergy) this.drawPanels(ctx, view);
  }

  drawPanels(ctx, view) {
    const P = this.params;
    const bx = W + 3, bw = 32;
    const box = (y, h) => { const [a, b] = view.toScreen(bx, y), [c, d] = view.toScreen(bx + bw, y + h); return [a, b, c - a, d - b]; };
    const fs = Math.max(9, 1.5 * view.scale);
    ctx.font = `${fs}px system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    // Energy profile along the reaction coordinate.
    {
      const [px, py, pw, ph] = box(0, 19);
      ctx.fillStyle = 'rgba(20,26,42,0.9)'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#cfd6e6'; ctx.fillText('Energy along the reaction', px + 6, py + 4);
      const barF = this.barriers(-10, -10), lo = Math.min(0, P.dH), hi = Math.max(barF.fwd, P.dH, 1) + 2;
      const yOf = (e) => py + ph - 8 - ((e - lo + 2) / (hi - lo + 4)) * (ph - fs - 20);
      const curve = (ea, color) => {
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const s = i / 60;
          const smooth = 0.5 - 0.5 * Math.cos(Math.PI * clamp((s - 0.3) / 0.4, 0, 1));
          const e = smooth * P.dH + (ea - P.dH / 2) * Math.exp(-((s - 0.5) ** 2) / 0.012);
          const X = px + 8 + s * (pw - 16), Y = yOf(e);
          if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
        }
        ctx.stroke();
      };
      curve(barF.fwd, '#ffd166');
      if (P.catalyst) curve(Math.max(barF.fwd - P.catDrop, P.dH, 0), '#9aa3b8');
      ctx.fillStyle = '#9aa3b8';
      ctx.fillText(this.rx.fwd.map((s) => SPECIES[s].label).join(' + '), px + 6, yOf(0) + 4);
      ctx.textAlign = 'right';
      ctx.fillText(this.rx.rev.map((s) => SPECIES[s].label).join(' + '), px + pw - 6, yOf(P.dH) + 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`Eₐ ${fmt(barF.fwd)}  ΔH ${P.dH}`, px + pw - 6, py + 4 + fs * 1.2);
      ctx.textAlign = 'left';
    }
    // Distribution of collision energies with the barrier marked.
    {
      const [px, py, pw, ph] = box(21, 19);
      ctx.fillStyle = 'rgba(20,26,42,0.9)'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#cfd6e6'; ctx.fillText('Collision energies (kJ/mol)', px + 6, py + 4);
      const hmax = Math.max(1e-9, ...this.hist);
      const n = this.hist.length, bwid = (pw - 16) / n, ea = this.barriers(-10, -10).fwd;
      for (let i = 0; i < n; i++) {
        const hgt = (Math.sqrt(this.hist[i] / hmax)) * (ph - fs - 24);
        ctx.fillStyle = i >= ea ? '#ff8c5a' : '#4d6a9c';
        ctx.fillRect(px + 8 + i * bwid, py + ph - 10 - hgt, Math.max(1, bwid - 1), hgt);
      }
      const ex = px + 8 + Math.min(ea, n) * bwid;
      ctx.strokeStyle = '#ffd166'; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(ex, py + fs + 8); ctx.lineTo(ex, py + ph - 8); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd166'; ctx.fillText('Eₐ', ex + 3, py + fs + 8);
    }
    ctx.textBaseline = 'alphabetic';
  }
}
