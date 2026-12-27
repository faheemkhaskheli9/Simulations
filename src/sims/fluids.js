import { Simulation } from '../core/simulation.js';
import { clamp, fmt } from '../core/math.js';
import { decodeInto, encodeTyped } from '../core/serialize.js';

export const NX = 160, NY = 64;
const N = NX * NY;
// D2Q9 lattice: rest, 4 axis and 4 diagonal directions.
const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const WT = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
const MIRROR_Y = [0, 1, 4, 3, 2, 8, 7, 6, 5]; // free-slip reflection off a horizontal edge
const FLUID = 0, BODY = 1, WALL = 2, LID = 3;
const U_MAX = 0.3; // clamp keeps the scheme finite if pushed beyond its stable range

const PRESETS = {
  cylinder: { mode: 'tunnel', U: 0.08, nu: 0.016, view: 'vorticity', L: 14 },
  wake: { mode: 'tunnel', U: 0.08, nu: 0.05, view: 'vorticity', L: 14 },
  airfoil: { mode: 'tunnel', U: 0.08, nu: 0.015, view: 'speed', L: 44 },
  channel: { mode: 'channel', U: 0.06, nu: 0.2, view: 'speed', L: NY - 2, steps: 12 },
  step: { mode: 'channel', U: 0.08, nu: 0.02, view: 'vorticity', L: 22 },
  cavity: { mode: 'cavity', U: 0.12, nu: 0.03, view: 'speed', L: NX - 2 },
  draw: { mode: 'tunnel', U: 0.08, nu: 0.02, view: 'dye', L: 10 },
};

/**
 * Two-dimensional incompressible flow with the lattice Boltzmann method (D2Q9,
 * BGK collision). Obstacles are bounce-back walls; the inlet is held at the
 * free-stream velocity and the outlet copies its neighbour. Drag and lift come
 * from the momentum exchanged with the obstacle; dye is carried by the flow.
 */
export class FluidsSim extends Simulation {
  static meta = {
    id: 'fluids',
    title: 'Fluid Dynamics',
    category: 'Matter',
    yUp: true,
    description:
      'Air or water flowing past obstacles: a Kármán vortex street behind a cylinder, lift on a wing, flow in a pipe and behind a step, and a stirred cavity. Change the speed and viscosity (the Reynolds number), draw your own obstacles and inject dye.',
    model: {
      summary: 'Lattice Boltzmann (D2Q9, BGK) solution of the 2D Navier–Stokes equations at low Mach number.',
      equations: [
        'f_i(x + c_i, t + 1) = f_i − (f_i − f_i^eq)/τ',
        'f_i^eq = w_i·ρ·(1 + 3 c_i·u + 4.5 (c_i·u)² − 1.5 u²)',
        'ρ = Σ f_i, ρu = Σ f_i c_i; pressure p = ρ/3 (c_s² = 1/3)',
        'Kinematic viscosity ν = (τ − ½)/3; Reynolds number Re = U·L/ν',
        'Drag and lift from momentum exchange: F = Σ_boundary links 2 f_i c_i; C = 2F/(ρU²L)',
        'Strouhal number St = f·L/U from the period of the lift',
      ],
      assumptions: [
        'Lattice units: one cell, one time step; flow speeds well below the lattice sound speed (Mach < 0.3).',
        'Two-dimensional flow: no turbulence in the third direction, so wakes stay more orderly than in real 3D flow.',
        'Obstacles are staircase approximations on the grid (half-way bounce-back).',
        'The wind tunnel has free-slip top and bottom walls; the pipe and cavity have no-slip walls.',
      ],
      references: [
        'Krüger et al., The Lattice Boltzmann Method: Principles and Practice (2017)',
        'von Kármán (1911), vortex streets behind bluff bodies',
        'Williamson (1996), Vortex dynamics in the cylinder wake',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 'steps';
    this.background = '#05070d';
    this.f = new Float32Array(9 * N);
    this.f2 = new Float32Array(9 * N);
    this.mask = new Uint8Array(N);
    this.dye = new Float32Array(N);
    this.dye2 = new Float32Array(N);
    this.rho = new Float32Array(N);
    this.ux = new Float32Array(N);
    this.uy = new Float32Array(N);
    this.defineParams([
      { key: 'stepsPerFrame', label: 'Steps per frame', type: 'range', min: 1, max: 30, step: 1, value: 8 },
      { key: 'U', label: 'Flow speed U (cells/step)', type: 'range', min: 0.01, max: 0.15, step: 0.005, value: 0.1 },
      { key: 'nu', label: 'Viscosity ν (cells²/step)', type: 'range', min: 0.005, max: 0.2, value: 0.02, log: true },
      { key: 'view', label: 'Show', type: 'select', value: 'vorticity', options: [
        { value: 'vorticity', label: 'Vorticity (spin: red ⟲, blue ⟳)' },
        { value: 'speed', label: 'Speed' },
        { value: 'pressure', label: 'Pressure' },
        { value: 'dye', label: 'Dye' },
      ] },
      { key: 'streaks', label: 'Dye streaks from the inlet', type: 'checkbox', value: true },
      { key: 'arrows', label: 'Velocity arrows', type: 'checkbox', value: false },
    ]);
    this.spawnKinds = [
      { id: 'wall', label: 'Wall (paint obstacle)' },
      { id: 'cylinder', label: 'Cylinder (diameter 10)' },
      { id: 'plate', label: 'Flat plate' },
      { id: 'dye', label: 'Blob of dye' },
    ];
    this.scenarios = [
      { id: 'cylinder', label: 'Kármán vortex street (Re ≈ 70)' },
      { id: 'wake', label: 'Steady wake at low Re (Re ≈ 23)' },
      { id: 'airfoil', label: 'Wing at 10° angle of attack (lift)' },
      { id: 'channel', label: 'Pipe flow: parabolic profile (Poiseuille)' },
      { id: 'step', label: 'Backward-facing step (recirculation)' },
      { id: 'cavity', label: 'Lid-driven cavity' },
      { id: 'draw', label: 'Empty wind tunnel: draw your own' },
    ];
    this.energyTool = { label: 'Inject dye', negLabel: 'Remove dye' };
    this.chartKeys = ['Cd', 'Cl', 'umax'];
    this.loadScenario('cylinder');
  }

  bounds() {
    return { x: 0, y: 0, w: NX, h: NY };
  }

  get tau() {
    return 3 * this.params.nu + 0.5;
  }

  loadScenario(id) {
    super.loadScenario(id);
    const pr = PRESETS[id] ?? PRESETS.cylinder;
    const P = this.params;
    Object.assign(P, { U: pr.U, nu: pr.nu, view: pr.view, streaks: pr.mode !== 'cavity' });
    this.mode = pr.mode;
    this.L = pr.L;
    this.mask.fill(FLUID);
    this.dye.fill(0);
    if (this.mode === 'channel' || this.mode === 'cavity') {
      for (let x = 0; x < NX; x++) { this.mask[x] = WALL; this.mask[(NY - 1) * NX + x] = this.mode === 'cavity' ? LID : WALL; }
    }
    if (this.mode === 'cavity') for (let y = 0; y < NY - 1; y++) { this.mask[y * NX] = WALL; this.mask[y * NX + NX - 1] = WALL; }
    if (id === 'cylinder' || id === 'wake') this.disc(36, NY / 2 + 0.6, 7, BODY);
    if (id === 'airfoil') this.airfoil(30, NY / 2 + 2, 44, (-10 * Math.PI) / 180);
    if (id === 'step') for (let y = 1; y < 24; y++) for (let x = 0; x < 30; x++) this.mask[y * NX + x] = WALL;
    if (id === 'draw') { this.disc(40, 22, 5, BODY); this.disc(40, 42, 5, BODY); }
    // Start at rest everywhere except the free stream, which ramps up.
    // The tunnel and the pipe start with the stream already flowing; a small sideways
    // nudge behind the obstacle breaks the symmetry so that vortex shedding starts sooner.
    for (let i = 0; i < N; i++) {
      const x = i % NX, y = (i / NX) | 0;
      const u = this.mode === 'cavity' || this.mask[i] ? 0 : pr.U;
      const v = this.mode === 'tunnel' && x > 40 && x < 70 && y > NY / 2 ? 0.02 : 0;
      this.setEq(this.f, i, 1, u, v);
    }
    this.params.stepsPerFrame = pr.steps ?? 8;
    this.fx = 0; this.fy = 0; this.cd = 0; this.cl = 0;
    this.lastCross = -1; this.period = 0; this.prevCl = 0;
    this.macros();
  }

  disc(cx, cy, r, type) {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        if (x < 0 || y < 0 || x >= NX || y >= NY) continue;
        const i = y * NX + x;
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r && this.mask[i] === FLUID) {
          this.mask[i] = type;
          this.dye[i] = 0;
        }
      }
    }
  }

  /** A NACA 0012-like section of chord c, nose at (x0, y0), rotated by angle a (radians, y up = +). */
  airfoil(x0, y0, c, a) {
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const dx = x + 0.5 - x0, dy = y + 0.5 - y0;
        const u = (dx * ca + dy * sa) / c, v = (-dx * sa + dy * ca) / c;
        if (u < 0 || u > 1) continue;
        const t = 5 * 0.14 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
        if (Math.abs(v) <= t) this.mask[y * NX + x] = BODY;
      }
    }
  }

  setEq(f, i, rho, ux, uy) {
    const usq = 1.5 * (ux * ux + uy * uy);
    for (let k = 0; k < 9; k++) {
      const cu = 3 * (CX[k] * ux + CY[k] * uy);
      f[k * N + i] = WT[k] * rho * (1 + cu + 0.5 * cu * cu - usq);
    }
  }

  /** Density and velocity of every cell from the current distributions. */
  macros() {
    const f = this.f;
    for (let i = 0; i < N; i++) {
      let r = 0, mx = 0, my = 0;
      for (let k = 0; k < 9; k++) { const v = f[k * N + i]; r += v; mx += CX[k] * v; my += CY[k] * v; }
      this.rho[i] = r;
      this.ux[i] = this.mask[i] ? 0 : mx / r;
      this.uy[i] = this.mask[i] ? 0 : my / r;
    }
  }

  saveState() {
    return {
      mode: this.mode, L: this.L,
      f: encodeTyped(this.f), mask: encodeTyped(this.mask), dye: encodeTyped(this.dye),
      cd: this.cd, cl: this.cl, lastCross: this.lastCross, period: this.period, prevCl: this.prevCl, fx: this.fx, fy: this.fy,
    };
  }

  loadState(st) {
    this.mode = ['tunnel', 'channel', 'cavity'].includes(st.mode) ? st.mode : 'tunnel';
    this.L = Number.isFinite(st.L) ? st.L : 14;
    decodeInto(this.f, st.f);
    decodeInto(this.mask, st.mask);
    decodeInto(this.dye, st.dye);
    for (const k of ['cd', 'cl', 'lastCross', 'period', 'prevCl', 'fx', 'fy']) this[k] = Number.isFinite(st[k]) ? st[k] : 0;
    this.macros();
  }

  /**
   * Where each cell pulls each population from: an index into f (≥ 0), or a code for
   * a boundary: -1 inlet, -2 outlet, -3 wall, -4 moving lid, -5 obstacle (counts for drag).
   * Rebuilt only when the solid cells change.
   */
  sourceTable() {
    if (this.maskSeen && this.maskSeen.every((v, i) => v === this.mask[i]) && this.tableMode === this.mode) return this.table;
    this.maskSeen = Uint8Array.from(this.mask);
    this.tableMode = this.mode;
    const t = this.table ?? (this.table = new Int32Array(9 * N));
    const mask = this.mask;
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x;
        for (let k = 0; k < 9; k++) {
          let sx = x - CX[k], sy = y - CY[k], kk = k;
          if (sy < 0 || sy >= NY) { sy = y; kk = MIRROR_Y[k]; } // free-slip tunnel edge
          let code;
          if (sx < 0) code = -1;
          else if (sx >= NX) code = -2;
          else {
            const j = sy * NX + sx, m = mask[j];
            code = m === FLUID ? kk * N + j : m === LID ? -4 : m === BODY ? -5 : -3;
          }
          t[k * N + i] = code;
        }
      }
    }
    return t;
  }

  /** One lattice Boltzmann step: pull-stream with boundary conditions, then BGK collision. */
  lbm() {
    const P = this.params, f = this.f, out = this.f2, mask = this.mask;
    const omega = 1 / this.tau;
    const Uin = this.mode === 'tunnel' ? P.U : P.U * Math.min(1, (this.time + 1) / 400); // pipes start gently
    const lidU = this.mode === 'cavity' ? P.U : 0;
    const t = this.sourceTable();
    const inl = new Float64Array(9);
    for (let k = 0; k < 9; k++) { const cu = 3 * CX[k] * Uin; inl[k] = WT[k] * (1 + cu + 0.5 * cu * cu - 1.5 * Uin * Uin); }
    const fin = new Float64Array(9);
    const rho = this.rho, uxA = this.ux, uyA = this.uy;
    let fx = 0, fy = 0;
    for (let i = 0; i < N; i++) {
      if (mask[i] !== FLUID) { for (let k = 0; k < 9; k++) out[k * N + i] = f[k * N + i]; continue; }
      let r = 0, mx = 0, my = 0;
      for (let k = 0; k < 9; k++) {
        const s = t[k * N + i];
        let v;
        if (s >= 0) v = f[s];
        else if (s === -1) v = inl[k];
        else if (s === -2) v = f[k * N + i];
        else {
          const o = OPP[k];
          v = f[o * N + i];
          if (s === -4) v += 6 * WT[k] * CX[k] * lidU;
          else if (s === -5) { fx += 2 * v * CX[o]; fy += 2 * v * CY[o]; }
        }
        fin[k] = v; r += v; mx += CX[k] * v; my += CY[k] * v;
      }
      if (!(r > 0.2)) r = 0.2;
      let ux = mx / r, uy = my / r;
      const sp2 = ux * ux + uy * uy;
      if (sp2 > U_MAX * U_MAX) { const c = U_MAX / Math.sqrt(sp2); ux *= c; uy *= c; }
      rho[i] = r; uxA[i] = ux; uyA[i] = uy;
      const usq = 1.5 * (ux * ux + uy * uy);
      const w0 = r * (4 / 9), w1 = r / 9, w2 = r / 36;
      const a = 3 * ux, b = 3 * uy, c5 = a + b, c6 = b - a;
      out[i] = fin[0] + omega * (w0 * (1 - usq) - fin[0]);
      out[N + i] = fin[1] + omega * (w1 * (1 + a + 0.5 * a * a - usq) - fin[1]);
      out[2 * N + i] = fin[2] + omega * (w1 * (1 + b + 0.5 * b * b - usq) - fin[2]);
      out[3 * N + i] = fin[3] + omega * (w1 * (1 - a + 0.5 * a * a - usq) - fin[3]);
      out[4 * N + i] = fin[4] + omega * (w1 * (1 - b + 0.5 * b * b - usq) - fin[4]);
      out[5 * N + i] = fin[5] + omega * (w2 * (1 + c5 + 0.5 * c5 * c5 - usq) - fin[5]);
      out[6 * N + i] = fin[6] + omega * (w2 * (1 + c6 + 0.5 * c6 * c6 - usq) - fin[6]);
      out[7 * N + i] = fin[7] + omega * (w2 * (1 - c5 + 0.5 * c5 * c5 - usq) - fin[7]);
      out[8 * N + i] = fin[8] + omega * (w2 * (1 - c6 + 0.5 * c6 * c6 - usq) - fin[8]);
    }
    this.f = out; this.f2 = f;
    this.fx = fx; this.fy = fy;
  }

  advectDye() {
    const d = this.dye, d2 = this.dye2, ux = this.ux, uy = this.uy, mask = this.mask;
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x;
        if (mask[i]) { d2[i] = 0; continue; }
        const px = clamp(x - ux[i], 0, NX - 1.001), py = clamp(y - uy[i], 0, NY - 1.001);
        const x0 = Math.floor(px), y0 = Math.floor(py), tx = px - x0, ty = py - y0;
        const j = y0 * NX + x0;
        const v = (d[j] * (1 - tx) + d[j + 1] * tx) * (1 - ty) + (d[j + NX] * (1 - tx) + d[j + NX + 1] * tx) * ty;
        d2[i] = v * 0.9995;
      }
    }
    if (this.params.streaks && this.mode !== 'cavity') {
      for (let y = 2; y < NY - 2; y++) if (y % 6 < 2) d2[y * NX] = d2[y * NX + 1] = 1;
    }
    this.dye = d2; this.dye2 = d;
  }

  tick() {
    this.lbm();
    this.advectDye();
    this.time += 1;
    // Drag and lift coefficients, smoothed a little; Strouhal number from the lift's upward zero crossings.
    const U = Math.max(1e-6, this.params.U), q = 0.5 * U * U * this.L;
    const cd = this.fx / q, cl = this.fy / q;
    this.cd += (cd - this.cd) * 0.05;
    this.cl += (cl - this.cl) * 0.05;
    if (this.prevCl < 0 && this.cl >= 0 && this.time > 600) {
      if (this.lastCross > 0) this.period = this.time - this.lastCross;
      this.lastCross = this.time;
    }
    this.prevCl = this.cl;
  }

  step() {
    for (let s = 0; s < this.params.stepsPerFrame; s++) this.tick();
  }

  cellAt(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= NX || cy >= NY) return -1;
    return cy * NX + cx;
  }

  vorticity(x, y) {
    if (x < 1 || y < 1 || x >= NX - 1 || y >= NY - 1) return 0;
    const i = y * NX + x;
    return (this.uy[i + 1] - this.uy[i - 1] - this.ux[i + NX] + this.ux[i - NX]) / 2;
  }

  stats() {
    const P = this.params;
    let umax = 0;
    for (let i = 0; i < N; i++) if (!this.mask[i]) umax = Math.max(umax, Math.hypot(this.ux[i], this.uy[i]));
    let hasBody = false;
    for (let i = 0; i < N && !hasBody; i++) hasBody = this.mask[i] === BODY;
    // Only while the lift keeps oscillating (a steady wake has no shedding frequency).
    const st = this.period > 0 && this.time - this.lastCross < 2.5 * this.period ? (this.L / this.period) / Math.max(P.U, 1e-6) : null;
    return [
      { key: 'Re', label: 'Reynolds number Re = UL/ν', value: Math.round((P.U * this.L) / P.nu) },
      { key: 'tau', label: 'Relaxation time τ', value: Number(this.tau.toFixed(3)) },
      { key: 'umax', label: 'Fastest flow', value: Number(umax.toFixed(3)), unit: 'cells/step', color: '#7fb2ff' },
      { key: 'Ma', label: 'Mach number (keep < 0.3)', value: Number((umax * Math.sqrt(3)).toFixed(2)) },
      { key: 'Cd', label: 'Drag coefficient Cd', value: hasBody ? Number(this.cd.toFixed(2)) : 0, color: '#ff8c5a' },
      { key: 'Cl', label: 'Lift coefficient Cl', value: hasBody ? Number(this.cl.toFixed(2)) : 0, color: '#6ee07a' },
      { key: 'St', label: 'Strouhal number St = fL/U', value: st === null || !hasBody ? '—' : Number(st.toFixed(3)) },
    ];
  }

  // ---------- interaction ----------

  pick(x, y) {
    const i = this.cellAt(x, y);
    if (i < 0) return null;
    return { probe: true, x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 };
  }

  locate(e) {
    return e?.probe ? { x: e.x, y: e.y, r: 2 } : null;
  }

  describe(e) {
    const i = this.cellAt(e.x, e.y);
    if (i < 0) return { title: 'Outside', fields: [{ key: 'x', label: 'x (cells)', type: 'readonly', value: fmt(e.x) }] };
    const solid = this.mask[i] !== FLUID;
    return {
      title: solid ? `Solid cell (${Math.floor(e.x)}, ${Math.floor(e.y)})` : `Flow probe (${Math.floor(e.x)}, ${Math.floor(e.y)})`,
      fields: [
        { key: 'u', label: 'Velocity (cells/step)', type: 'readonly', value: `${fmt(this.ux[i])}, ${fmt(this.uy[i])}` },
        { key: 'speed', label: 'Speed / U', type: 'readonly', value: fmt(Math.hypot(this.ux[i], this.uy[i]) / Math.max(this.params.U, 1e-6)) },
        { key: 'p', label: 'Pressure − p₀ (ρ/3 − 1/3)', type: 'readonly', value: fmt((this.rho[i] - 1) / 3) },
        { key: 'w', label: 'Vorticity (1/step)', type: 'readonly', value: fmt(this.vorticity(Math.floor(e.x), Math.floor(e.y))) },
        { key: 'dye', label: 'Dye', type: 'number', value: this.dye[i], step: 0.1 },
        { key: 'solid', label: solid ? 'Remove this solid cell' : 'Make this cell solid', type: 'action' },
      ],
    };
  }

  setProperty(e, key, value) {
    const i = this.cellAt(e.x, e.y);
    if (i < 0) return;
    if (key === 'dye' && Number.isFinite(value)) this.dye[i] = clamp(value, 0, 5);
    else if (key === 'solid') this.setSolid(i, this.mask[i] === FLUID);
  }

  setSolid(i, on) {
    if (on && this.mask[i] === FLUID) { this.mask[i] = BODY; this.dye[i] = 0; }
    else if (!on && this.mask[i] === BODY) {
      this.mask[i] = FLUID;
      this.setEq(this.f, i, 1, 0, 0);
    }
  }

  add(kind, x, y, r = 3) {
    if (kind === 'wall') this.disc(x, y, clamp(r, 1, 8), BODY);
    else if (kind === 'cylinder') this.disc(x, y, 5, BODY);
    else if (kind === 'plate') for (let k = -8; k <= 8; k++) { const i = this.cellAt(x, y + k); if (i >= 0 && this.mask[i] === FLUID) { this.mask[i] = BODY; this.dye[i] = 0; } }
    else if (kind === 'dye') this.paintDye(x, y, Math.max(r, 4), 1);
    return null;
  }

  paintDye(x, y, r, amount) {
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        const i = this.cellAt(k, j);
        if (i < 0 || this.mask[i]) continue;
        if ((k + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 > r * r) continue;
        this.dye[i] = clamp(this.dye[i] + amount, 0, 2);
      }
    }
  }

  removeAt(x, y, r) {
    const rr = Math.max(r, 1.5);
    for (let j = Math.floor(y - rr); j <= y + rr; j++) {
      for (let k = Math.floor(x - rr); k <= x + rr; k++) {
        const i = this.cellAt(k, j);
        if (i >= 0 && (k + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= rr * rr) this.setSolid(i, false);
      }
    }
    return null;
  }

  move(e, x, y) {
    if (e?.probe) { e.x = clamp(x, 0, NX - 0.01); e.y = clamp(y, 0, NY - 0.01); }
  }

  /** Push the fluid: shift the velocity of cells near (x, y) by (dx, dy), keeping their density. */
  impulse(e, x, y, dx, dy) {
    const R = 6, du = clamp(dx * 0.004, -0.08, 0.08), dv = clamp(dy * 0.004, -0.08, 0.08);
    const f = this.f, a = new Float64Array(9), b = new Float64Array(9);
    for (let j = Math.floor(y - R); j <= y + R; j++) {
      for (let k = Math.floor(x - R); k <= x + R; k++) {
        const i = this.cellAt(k, j);
        if (i < 0 || this.mask[i]) continue;
        const w = 1 - ((k + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2) / (R * R);
        if (w <= 0) continue;
        let r = 0, mx = 0, my = 0;
        for (let q = 0; q < 9; q++) { const v = f[q * N + i]; r += v; mx += CX[q] * v; my += CY[q] * v; }
        const ux = mx / r, uy = my / r;
        this.setEq(a, 0, r, ux, uy);
        this.setEq(b, 0, r, clamp(ux + du * w, -U_MAX, U_MAX), clamp(uy + dv * w, -U_MAX, U_MAX));
        for (let q = 0; q < 9; q++) f[q * N + i] += b[q] - a[q];
      }
    }
  }

  energy(x, y, r, amount) {
    this.paintDye(x, y, Math.max(r, 2), clamp(amount, -1, 1));
  }

  // ---------- drawing ----------

  render(ctx, view) {
    if (!this.img) {
      this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(NX, NY) : Object.assign(document.createElement('canvas'), { width: NX, height: NY });
      this.cctx = this.canvas.getContext('2d');
      this.img = this.cctx.createImageData(NX, NY);
    }
    const d = this.img.data, P = this.params, U = Math.max(P.U, 1e-6), mode = P.view;
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x, o = ((NY - 1 - y) * NX + x) * 4; // y grows upward on screen
        let r, g, b;
        const m = this.mask[i];
        if (m !== FLUID) { r = m === BODY ? 150 : 90; g = m === BODY ? 156 : 96; b = m === BODY ? 172 : 112; if (m === LID) { r = 220; g = 180; b = 90; } }
        else if (mode === 'vorticity') {
          const w = clamp((this.vorticity(x, y) / U) * 4, -1, 1);
          const dye = Math.min(1, this.dye[i]) * 0.25;
          if (w >= 0) { r = 20 + 235 * w; g = 22 + 60 * w; b = 34 + 20 * w; } else { r = 20 - 10 * w; g = 22 - 120 * w; b = 34 - 220 * w; }
          r += dye * 80; g += dye * 80; b += dye * 80;
        } else if (mode === 'speed') {
          const s = clamp(Math.hypot(this.ux[i], this.uy[i]) / (U * 1.6), 0, 1);
          r = 255 * clamp(1.5 * s - 0.5, 0, 1); g = 255 * clamp(Math.sin(Math.PI * s), 0, 1) * 0.85; b = 255 * clamp(1 - 1.6 * s, 0, 1) * 0.9 + 25;
        } else if (mode === 'pressure') {
          const p = clamp(((this.rho[i] - 1) / 3 / (U * U)) * 2.2, -1, 1);
          if (p >= 0) { r = 30 + 225 * p; g = 30 + 140 * p; b = 40; } else { r = 30; g = 30 - 0 * p; b = 40 - 200 * p; }
        } else {
          const v = clamp(this.dye[i], 0, 1);
          r = 10 + 245 * v; g = 14 + 200 * v * v; b = 28 + 80 * v;
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    this.cctx.putImageData(this.img, 0, 0);
    const [x0, yTop] = view.toScreen(0, NY), [x1, yBot] = view.toScreen(NX, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.canvas, x0, Math.min(yTop, yBot), x1 - x0, Math.abs(yBot - yTop));
    if (P.arrows) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = 4; y < NY; y += 6) {
        for (let x = 4; x < NX; x += 6) {
          const i = y * NX + x;
          if (this.mask[i]) continue;
          const [sx, sy] = view.toScreen(x + 0.5, y + 0.5);
          const k = (5 / U) * view.scale;
          const ex = sx + this.ux[i] * k * 0.6, ey = sy - this.uy[i] * k * 0.6 * (view.yUp ? 1 : 1);
          ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
        }
      }
      ctx.stroke();
    }
    if (this.mode === 'channel' && this.scenarioId === 'channel') {
      // The velocity profile across the pipe against the parabola of Poiseuille flow.
      const xs = Math.floor(NX * 0.7);
      let umean = 0, n = 0;
      for (let y = 1; y < NY - 1; y++) { umean += this.ux[y * NX + xs]; n++; }
      umean /= n;
      const scale = (18 / U) * view.scale * 0.12;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let y = 1; y < NY - 1; y++) {
        const [sx, sy] = view.toScreen(xs, y + 0.5);
        const X = sx + this.ux[y * NX + xs] * scale * 10;
        if (y === 1) ctx.moveTo(X, sy); else ctx.lineTo(X, sy);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.setLineDash([5, 4]); ctx.beginPath();
      const Hc = NY - 2;
      for (let y = 1; y < NY - 1; y++) {
        const s = (y - 0.5) / Hc;
        const u = 6 * umean * s * (1 - s);
        const [sx, sy] = view.toScreen(xs, y + 0.5);
        if (y === 1) ctx.moveTo(sx + u * scale * 10, sy); else ctx.lineTo(sx + u * scale * 10, sy);
      }
      ctx.stroke(); ctx.setLineDash([]);
      const [lx, ly] = view.toScreen(xs, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(...view.toScreen(xs, NY)); ctx.stroke();
    }
  }
}

