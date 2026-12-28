import { Simulation } from '../core/simulation.js';
import { clamp, TAU, fmt } from '../core/math.js';
import { decodeInto, encodeTyped } from '../core/serialize.js';

export const NX = 220, NY = 140;
const N = NX * NY;
const C = 0.5; // Courant number c·dt/dx in vacuum (stable below 1/√2)
const SPONGE = 18; // absorbing border (cells)
const VAC = 0, WALL = 1, GLASS = 2;
const SCREEN_X = NX - SPONGE - 2;
const BARRIER_X = 70;

const PRESETS = {
  doubleSlit: { lambda: 12, sources: [{ kind: 'line', x: SPONGE + 1 }], barrier: 'double', view: 'wave', slitWidth: 6, slitSep: 40 },
  singleSlit: { lambda: 8, sources: [{ kind: 'line', x: SPONGE + 1 }], barrier: 'single', view: 'wave', slitWidth: 24, slitSep: 30 },
  twoSources: { lambda: 14, sources: [{ kind: 'point', x: 60, y: NY / 2 - 18 }, { kind: 'point', x: 60, y: NY / 2 + 18 }], view: 'wave' },
  refraction: { lambda: 16, sources: [{ kind: 'line', x: SPONGE + 1 }], glass: 'slab', view: 'wave' },
  lens: { lambda: 10, sources: [{ kind: 'line', x: SPONGE + 1 }], glass: 'lens', view: 'wave' },
  mirror: { lambda: 10, sources: [{ kind: 'line', x: SPONGE + 1 }], wall: 'parabola', view: 'wave', screen: false },
  doppler: { lambda: 14, sources: [{ kind: 'point', x: 50, y: NY / 2, moving: true }], view: 'wave' },
};

/**
 * A ripple tank: the scalar wave equation on a grid (finite differences), with
 * reflecting walls, glass where waves travel slower (refractive index n), point
 * and plane-wave sources and absorbing borders. Shows interference, diffraction,
 * refraction, focusing and the Doppler effect.
 */
export class WavesSim extends Simulation {
  static meta = {
    id: 'waves',
    title: 'Waves & Optics',
    category: 'Classical',
    yUp: true,
    description:
      'A ripple tank for light and sound: interference from two slits, diffraction, refraction into glass, a lens and a mirror focusing waves, and the Doppler effect up to a sonic boom. Change the wavelength, slit sizes, refractive index and source speed.',
    model: {
      summary: 'The 2D scalar wave equation solved with finite differences; glass slows the waves, walls reflect them, the borders absorb them.',
      equations: [
        '∂²u/∂t² = (c/n)²·∇²u',
        'u(t+Δt) = 2u(t) − u(t−Δt) + (cΔt/n Δx)²·∇²u, with cΔt/Δx = 0.5',
        'Wavelength λ, frequency f = c/λ; inside glass the wavelength shrinks to λ/n',
        "Snell's law: sin θ₁ = n·sin θ₂; thin lens: 1/f = (n − 1)(1/R₁ + 1/R₂)",
        'Double slit: bright fringes every Δy ≈ λL/d; single slit: first dark band at sin θ = λ/a',
        'Doppler: f′ = f/(1 ∓ v/c) ahead/behind; Mach cone half-angle sin α = c/v',
      ],
      assumptions: [
        'Two-dimensional, scalar waves (no polarisation); one grid cell per length unit.',
        'Walls reflect perfectly (u = 0); glass is lossless with a sharp, staircase edge.',
        'Sources add a sinusoidal displacement to a few cells (soft sources), so they do not scatter waves.',
        'Absorbing borders damp outgoing waves; a little reflection remains for very long wavelengths.',
      ],
      references: [
        'Hecht, Optics (5th ed.)',
        'Young (1804), the double-slit experiment',
        'Taflove & Hagness, Computational Electrodynamics: The FDTD Method',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 'periods';
    this.background = '#05070d';
    this.u = new Float32Array(N);
    this.up = new Float32Array(N);
    this.un = new Float32Array(N);
    this.I = new Float32Array(N); // time-averaged intensity ⟨u²⟩
    this.mat = new Uint8Array(N);
    this.damp = new Float32Array(N);
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const d = Math.min(x, y, NX - 1 - x, NY - 1 - y);
        this.damp[y * NX + x] = d < SPONGE ? 0.12 * ((SPONGE - d) / SPONGE) ** 2 : 0;
      }
    }
    this.defineParams([
      { key: 'stepsPerFrame', label: 'Steps per frame', type: 'range', min: 1, max: 20, step: 1, value: 6 },
      { key: 'lambda', label: 'Wavelength λ (cells)', type: 'range', min: 5, max: 40, step: 0.5, value: 12 },
      { key: 'amplitude', label: 'Source strength', type: 'range', min: 0.1, max: 2, step: 0.05, value: 1 },
      { key: 'slitWidth', label: 'Slit width a (cells)', type: 'range', min: 2, max: 40, step: 1, value: 6 },
      { key: 'slitSep', label: 'Slit separation d (cells)', type: 'range', min: 6, max: 80, step: 1, value: 30 },
      { key: 'index', label: 'Refractive index of glass n', type: 'range', min: 1, max: 3, step: 0.05, value: 1.5 },
      { key: 'mach', label: 'Moving source speed (× wave speed)', type: 'range', min: 0, max: 2, step: 0.05, value: 0.6 },
      { key: 'view', label: 'Show', type: 'select', value: 'wave', options: [
        { value: 'wave', label: 'Wave (crests red, troughs blue)' },
        { value: 'intensity', label: 'Intensity (time-averaged brightness)' },
      ] },
      { key: 'screen', label: 'Show the screen (intensity at the right)', type: 'checkbox', value: true },
    ]);
    this.spawnKinds = [
      { id: 'point', label: 'Point source' },
      { id: 'wall', label: 'Wall (paint)' },
      { id: 'glass', label: 'Glass (paint)' },
      { id: 'drop', label: 'Drop a pebble (one ripple)' },
    ];
    this.scenarios = [
      { id: 'doubleSlit', label: "Young's double slit (interference)" },
      { id: 'singleSlit', label: 'Single slit (diffraction)' },
      { id: 'twoSources', label: 'Two sources (interference pattern)' },
      { id: 'refraction', label: "Refraction into a glass slab (Snell's law)" },
      { id: 'lens', label: 'A convex lens focuses a plane wave' },
      { id: 'mirror', label: 'A parabolic mirror focuses waves' },
      { id: 'doppler', label: 'Doppler effect and the sonic boom' },
    ];
    this.energyTool = { label: 'Make a splash', negLabel: 'Calm the water' };
    this.chartKeys = ['E', 'Imax'];
    this.loadScenario('doubleSlit');
  }

  bounds() {
    return { x: 0, y: 0, w: this.params.screen ? NX + 34 : NX, h: NY };
  }

  get omega() {
    return (TAU * C) / this.params.lambda; // radians per step
  }

  loadScenario(id) {
    super.loadScenario(id);
    const pr = PRESETS[id] ?? PRESETS.doubleSlit;
    Object.assign(this.params, { lambda: pr.lambda, view: pr.view, screen: pr.screen ?? true, slitWidth: pr.slitWidth ?? 6, slitSep: pr.slitSep ?? 30 });
    this.u.fill(0); this.up.fill(0); this.I.fill(0);
    this.steps = 0;
    this.sources = pr.sources.map((s) => ({ id: this.nextId++, phase: 0, y: NY / 2, ...s, x0: s.x }));
    this.barrier = pr.barrier ?? null;
    this.glass = pr.glass ?? null;
    this.wallShape = pr.wall ?? null;
    this.buildMaterials();
    this.scale = 0.5;
  }

  /** Rebuild walls and glass from the scenario's shapes (keeps cells painted by hand). */
  buildMaterials(keepPainted = false) {
    const m = this.mat;
    if (!keepPainted) m.fill(VAC);
    else for (let i = 0; i < N; i++) if (m[i] & 0x80) m[i] = VAC; // clear only generated cells
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < NX && y < NY && !(m[y * NX + x] & 0x7f && !(m[y * NX + x] & 0x80))) m[y * NX + x] = v | 0x80; };
    const P = this.params, cy = NY / 2;
    if (this.barrier) {
      const a = P.slitWidth, d = P.slitSep;
      for (let y = 0; y < NY; y++) {
        const open = this.barrier === 'single' ? Math.abs(y + 0.5 - cy) < a / 2
          : Math.abs(y + 0.5 - (cy - d / 2)) < a / 2 || Math.abs(y + 0.5 - (cy + d / 2)) < a / 2;
        if (!open) { set(BARRIER_X, y, WALL); set(BARRIER_X + 1, y, WALL); }
      }
    }
    if (this.glass === 'slab') {
      // A slab whose front face is tilted by 30°.
      const t = Math.tan((30 * Math.PI) / 180);
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
        const xf = 90 + (y - cy) * t;
        if (x >= xf && x < xf + 70) set(x, y, GLASS);
      }
    }
    if (this.glass === 'lens') {
      const R = 70, half = 16; // two arcs of radius R; thin-lens focus f = R / (2(n − 1))
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
        const dy = y + 0.5 - cy;
        if (Math.abs(dy) > 50) continue;
        const sag = R - Math.sqrt(R * R - dy * dy);
        if (Math.abs(x + 0.5 - 70) <= half - sag) set(x, y, GLASS);
      }
    }
    if (this.wallShape === 'parabola') {
      const f = 45, xv = SCREEN_X - 6; // vertex; focus at xv − f
      for (let y = 0; y < NY; y++) {
        const dy = y + 0.5 - cy;
        if (Math.abs(dy) > 56) continue;
        const x = Math.round(xv - (dy * dy) / (4 * f));
        set(x, y, WALL); set(x + 1, y, WALL); set(x + 2, y, WALL);
      }
    }
  }

  onParamChange(key) {
    if ((key === 'slitWidth' || key === 'slitSep') && this.barrier) this.buildMaterials(true);
  }

  saveState() {
    return {
      u: encodeTyped(this.u), up: encodeTyped(this.up), I: encodeTyped(this.I), mat: encodeTyped(this.mat),
      sources: this.sources.map((s) => ({ ...s })), steps: this.steps, scale: this.scale,
      barrier: this.barrier, glass: this.glass, wallShape: this.wallShape,
    };
  }

  loadState(st) {
    decodeInto(this.u, st.u); decodeInto(this.up, st.up); decodeInto(this.I, st.I); decodeInto(this.mat, st.mat);
    this.sources = (st.sources ?? []).filter((s) => Number.isFinite(s.x) && Number.isFinite(s.y)).map((s) => ({ ...s }));
    this.steps = Number.isFinite(st.steps) ? st.steps : 0;
    this.scale = Number.isFinite(st.scale) ? st.scale : 0.5;
    this.barrier = st.barrier ?? null; this.glass = st.glass ?? null; this.wallShape = st.wallShape ?? null;
    this.nextId = Math.max(this.nextId, ...this.sources.map((s) => s.id + 1));
  }

  tick() {
    const P = this.params, u = this.u, up = this.up, un = this.un, mat = this.mat, damp = this.damp;
    const cg = (C / P.index) ** 2, cv = C * C;
    for (let y = 1; y < NY - 1; y++) {
      for (let x = 1; x < NX - 1; x++) {
        const i = y * NX + x, m = mat[i] & 0x7f;
        if (m === WALL) { un[i] = 0; continue; }
        const lap = u[i - 1] + u[i + 1] + u[i - NX] + u[i + NX] - 4 * u[i];
        const k = m === GLASS ? cg : cv;
        const g = damp[i];
        un[i] = (2 * u[i] - (1 - g) * up[i] + k * lap) / (1 + g);
      }
    }
    // Sources add a sinusoidal displacement (soft sources).
    const A = 0.25 * P.amplitude;
    for (const s of this.sources) {
      const v = A * Math.sin(this.omega * this.steps + (s.phase || 0));
      if (s.kind === 'line') {
        const x = clamp(Math.round(s.x), 1, NX - 2);
        for (let y = 1; y < NY - 1; y++) if ((mat[y * NX + x] & 0x7f) !== WALL) un[y * NX + x] += v * 0.6;
      } else {
        const cx = Math.round(s.x), cy = Math.round(s.y);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x < 1 || y < 1 || x >= NX - 1 || y >= NY - 1) continue;
          const i = y * NX + x;
          if ((mat[i] & 0x7f) !== WALL) un[i] += v * (dx || dy ? 0.5 : 1);
        }
      }
      if (s.moving) {
        s.x += P.mach * C;
        if (s.x > NX - SPONGE - 4) s.x = s.x0 ?? 40;
      }
    }
    this.up = u; this.u = un; this.un = up;
    const I = this.I, cur = this.u;
    for (let i = 0; i < N; i++) I[i] += (cur[i] * cur[i] - I[i]) * 0.01;
    this.steps++;
    this.time = (this.steps * C) / P.lambda;
  }

  step() {
    for (let s = 0; s < this.params.stepsPerFrame; s++) this.tick();
  }

  /** Intensity along the screen column, normalised to its maximum. */
  screenProfile() {
    const out = new Float64Array(NY);
    for (let y = 0; y < NY; y++) out[y] = this.I[y * NX + SCREEN_X];
    return out;
  }

  energyTotal() {
    const u = this.u, up = this.up;
    let e = 0;
    for (let y = SPONGE; y < NY - SPONGE; y++) {
      for (let x = SPONGE; x < NX - SPONGE; x++) {
        const i = y * NX + x;
        const ut = u[i] - up[i], gx = u[i + 1] - u[i], gy = u[i + NX] - u[i];
        e += ut * ut + C * C * (gx * gx + gy * gy);
      }
    }
    return e;
  }

  stats() {
    const P = this.params;
    const prof = this.screenProfile();
    let imax = 0;
    for (const v of prof) imax = Math.max(imax, v);
    const out = [
      { key: 'lambda', label: 'Wavelength λ', value: P.lambda, unit: 'cells' },
      { key: 'E', label: 'Wave energy in the tank', value: Number(this.energyTotal().toFixed(2)), color: '#7fb2ff' },
      { key: 'Imax', label: 'Brightest point on the screen', value: Number((imax * 100).toFixed(2)), color: '#ffd166' },
    ];
    const L = SCREEN_X - BARRIER_X;
    if (this.barrier === 'double') {
      out.push({ key: 'fringe', label: 'Fringe spacing λL/d (predicted)', value: Number(((P.lambda * L) / P.slitSep).toFixed(1)), unit: 'cells' });
    }
    if (this.barrier === 'single') {
      const s = P.lambda / P.slitWidth;
      out.push({ key: 'dark', label: 'First dark band sin θ = λ/a', value: s < 1 ? `${((Math.asin(s) * 180) / Math.PI).toFixed(1)}°` : 'none (a < λ: spreads everywhere)' });
    }
    if (this.glass) {
      out.push({ key: 'cGlass', label: 'Speed in glass c/n', value: Number((1 / P.index).toFixed(3)), unit: '× c' });
      out.push({ key: 'lGlass', label: 'Wavelength in glass λ/n', value: Number((P.lambda / P.index).toFixed(1)), unit: 'cells' });
    }
    if (this.glass === 'slab') {
      const th2 = Math.asin(Math.sin((30 * Math.PI) / 180) / P.index);
      out.push({ key: 'snell', label: "Refracted angle (Snell, 30° in)", value: `${((th2 * 180) / Math.PI).toFixed(1)}°` });
    }
    if (this.glass === 'lens') {
      const f = 70 / (2 * Math.max(P.index - 1, 1e-6));
      out.push({ key: 'focal', label: 'Focal length (thin lens)', value: P.index > 1 ? Number(f.toFixed(0)) : '∞', unit: 'cells' });
    }
    if (this.sources.some((s) => s.moving)) {
      const M = P.mach;
      out.push({ key: 'mach', label: 'Mach number v/c', value: M });
      if (M < 1) {
        out.push({ key: 'fFront', label: 'Frequency ahead f/(1 − M)', value: `${(1 / (1 - M)).toFixed(2)} × f` });
        out.push({ key: 'fBack', label: 'Frequency behind f/(1 + M)', value: `${(1 / (1 + M)).toFixed(2)} × f` });
      } else out.push({ key: 'cone', label: 'Mach cone half-angle asin(1/M)', value: `${((Math.asin(1 / M) * 180) / Math.PI).toFixed(1)}°` });
    }
    return out;
  }

  // ---------- interaction ----------

  cell(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    return cx < 0 || cy < 0 || cx >= NX || cy >= NY ? -1 : cy * NX + cx;
  }

  pick(x, y, r) {
    let best = null, bd = Math.max(r, 3) ** 2;
    for (const s of this.sources) {
      const sy = s.kind === 'line' ? clamp(y, 0, NY) : s.y;
      const d = (s.x - x) ** 2 + (sy - y) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    if (best) return best;
    return this.cell(x, y) >= 0 ? { probe: true, x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 } : null;
  }

  locate(e) {
    if (e?.probe) return { x: e.x, y: e.y, r: 2 };
    return this.sources.includes(e) ? { x: e.x, y: e.kind === 'line' ? NY / 2 : e.y, r: 3 } : null;
  }

  describe(e) {
    if (e.probe) {
      const i = this.cell(e.x, e.y);
      const m = i >= 0 ? this.mat[i] & 0x7f : VAC;
      return {
        title: `Probe (${Math.floor(e.x)}, ${Math.floor(e.y)})`,
        fields: [
          { key: 'mat', label: 'Medium', type: 'readonly', value: m === WALL ? 'Wall' : m === GLASS ? `Glass (n = ${this.params.index})` : 'Vacuum / air' },
          { key: 'u', label: 'Displacement now', type: 'readonly', value: fmt(i >= 0 ? this.u[i] : 0) },
          { key: 'I', label: 'Average intensity ⟨u²⟩', type: 'readonly', value: fmt(i >= 0 ? this.I[i] : 0) },
        ],
      };
    }
    return {
      title: e.kind === 'line' ? `Plane-wave source #${e.id}` : `Point source #${e.id}`,
      fields: [
        { key: 'phase', label: 'Phase (radians)', type: 'number', value: e.phase || 0, step: 0.1 },
        { key: 'x', label: 'x (cells)', type: 'number', value: e.x, step: 1 },
        ...(e.kind === 'line' ? [] : [{ key: 'y', label: 'y (cells)', type: 'number', value: e.y, step: 1 }]),
        { key: 'moving', label: 'Moves right (Doppler)', type: 'select', value: e.moving ? 'yes' : 'no', options: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }] },
      ],
    };
  }

  setProperty(e, key, value) {
    if (e.probe) return;
    if (key === 'phase' && Number.isFinite(value)) e.phase = clamp(value, -TAU, TAU);
    else if (key === 'x' && Number.isFinite(value)) e.x = e.x0 = clamp(value, 1, NX - 2);
    else if (key === 'y' && Number.isFinite(value)) e.y = clamp(value, 1, NY - 2);
    else if (key === 'moving') e.moving = value === 'yes';
  }

  paint(x, y, r, v) {
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        const i = this.cell(k, j);
        if (i < 0 || (k + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 > r * r) continue;
        this.mat[i] = v;
        if (v === WALL) { this.u[i] = 0; this.up[i] = 0; }
      }
    }
  }

  splash(x, y, r, a) {
    for (let j = Math.floor(y - 2 * r); j <= y + 2 * r; j++) {
      for (let k = Math.floor(x - 2 * r); k <= x + 2 * r; k++) {
        const i = this.cell(k, j);
        if (i < 0 || (this.mat[i] & 0x7f) === WALL) continue;
        const w = Math.exp(-((k + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2) / (r * r));
        this.u[i] += a * w; this.up[i] += a * w;
      }
    }
  }

  add(kind, x, y, r = 3) {
    if (kind === 'point') {
      const s = { id: this.nextId++, kind: 'point', x: clamp(x, 1, NX - 2), y: clamp(y, 1, NY - 2), phase: 0 };
      s.x0 = s.x;
      this.sources.push(s);
      return s;
    }
    if (kind === 'wall') this.paint(x, y, clamp(r, 1, 8), WALL);
    else if (kind === 'glass') this.paint(x, y, clamp(r, 2, 15), GLASS);
    else if (kind === 'drop') this.splash(x, y, 3, 1.5);
    return null;
  }

  remove(e) {
    this.sources = this.sources.filter((s) => s !== e);
  }

  removeAt(x, y, r) {
    const e = this.pick(x, y, r);
    if (e && !e.probe) { this.remove(e); return e; }
    this.paint(x, y, Math.max(r, 1.5), VAC);
    return null;
  }

  move(e, x, y) {
    if (e.probe) { e.x = clamp(x, 0, NX - 0.01); e.y = clamp(y, 0, NY - 0.01); return; }
    e.x = e.x0 = clamp(x, 1, NX - 2);
    if (e.kind !== 'line') e.y = clamp(y, 1, NY - 2);
  }

  impulse(e, x, y, dx, dy) {
    this.splash(x, y, 2.5, clamp(Math.hypot(dx, dy) * 0.05, 0.1, 2));
  }

  energy(x, y, r, amount) {
    if (amount > 0) { this.splash(x, y, Math.max(2, Math.min(r, 6)), clamp(amount, 0, 1)); return; }
    const f = clamp(1 + amount, 0, 1);
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        const i = this.cell(k, j);
        if (i < 0 || (k + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 > r * r) continue;
        this.u[i] *= f; this.up[i] *= f;
      }
    }
  }

  // ---------- drawing ----------

  render(ctx, view, opts = {}) {
    if (!this.img) {
      this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(NX, NY) : Object.assign(document.createElement('canvas'), { width: NX, height: NY });
      this.cctx = this.canvas.getContext('2d');
      this.img = this.cctx.createImageData(NX, NY);
    }
    const P = this.params, d = this.img.data, u = this.u, I = this.I;
    // Auto-scale the colours to the waves present (outside the absorbing border).
    let peak = 1e-6, ipeak = 1e-9;
    for (let y = SPONGE; y < NY - SPONGE; y += 2) for (let x = SPONGE; x < NX - SPONGE; x += 2) {
      const i = y * NX + x;
      peak = Math.max(peak, Math.abs(u[i])); ipeak = Math.max(ipeak, I[i]);
    }
    this.scale += (1 / peak - this.scale) * 0.1;
    const s = this.scale * 0.9;
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x, o = ((NY - 1 - y) * NX + x) * 4, m = this.mat[i] & 0x7f;
        let r, g, b;
        if (m === WALL) { r = 150; g = 156; b = 172; }
        else if (P.view === 'intensity') {
          const v = Math.sqrt(clamp(I[i] / ipeak, 0, 1));
          r = 255 * clamp(v * 1.6, 0, 1); g = 255 * clamp(v * 1.6 - 0.5, 0, 1); b = 60 * v + 255 * clamp(v * 2 - 1.6, 0, 1);
        } else {
          const v = clamp(u[i] * s, -1, 1);
          if (v >= 0) { r = 15 + 240 * v; g = 18 + 120 * v; b = 30 + 60 * v; } else { r = 15 - 30 * v; g = 18 - 110 * v; b = 30 - 225 * v; }
        }
        if (m === GLASS) { r = r * 0.8 + 30; g = g * 0.8 + 45; b = b * 0.8 + 55; }
        const dmp = this.damp[i];
        if (dmp > 0) { const f = 1 - Math.min(0.55, dmp * 5); r *= f; g *= f; b *= f; }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    this.cctx.putImageData(this.img, 0, 0);
    const [x0, yTop] = view.toScreen(0, NY), [x1, yBot] = view.toScreen(NX, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.canvas, x0, Math.min(yTop, yBot), x1 - x0, Math.abs(yBot - yTop));
    // Sources.
    for (const src of this.sources) {
      ctx.strokeStyle = src === opts.selected ? '#fff' : '#ffd166';
      ctx.lineWidth = 2;
      if (src.kind === 'line') {
        const [sx, sa] = view.toScreen(src.x, 0), [, sb] = view.toScreen(src.x, NY);
        ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(sx, sa); ctx.lineTo(sx, sb); ctx.stroke(); ctx.setLineDash([]);
      } else {
        const [sx, sy] = view.toScreen(src.x, src.y);
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(3, 1.5 * view.scale), 0, TAU); ctx.stroke();
      }
    }
    if (!P.screen) return;
    // The screen: intensity profile along the column x = SCREEN_X, drawn to the right.
    const prof = this.screenProfile();
    let pm = 1e-12;
    for (const v of prof) pm = Math.max(pm, v);
    const [sx0] = view.toScreen(SCREEN_X, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sx0, yTop); ctx.lineTo(sx0, yBot); ctx.stroke();
    const [bx0] = view.toScreen(NX + 2, 0), [bx1] = view.toScreen(NX + 32, 0);
    ctx.fillStyle = 'rgba(20,26,42,0.92)';
    ctx.fillRect(bx0, Math.min(yTop, yBot), bx1 - bx0, Math.abs(yBot - yTop));
    for (let y = 0; y < NY; y++) {
      const v = Math.sqrt(prof[y] / pm);
      const [, sy] = view.toScreen(0, y + 1);
      ctx.fillStyle = `rgba(255,${Math.round(200 * v)},${Math.round(90 * v)},${v})`;
      ctx.fillRect(bx0, sy, (bx1 - bx0) * 0.25, Math.max(1, view.scale));
    }
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let y = 0; y < NY; y++) {
      const [, sy] = view.toScreen(0, y + 0.5);
      const X = bx0 + (bx1 - bx0) * (0.3 + 0.65 * (prof[y] / pm));
      if (y) ctx.lineTo(X, sy); else ctx.moveTo(X, sy);
    }
    ctx.stroke();
    ctx.fillStyle = '#cfd6e6';
    ctx.font = `${Math.max(9, 2.6 * view.scale)}px system-ui, sans-serif`;
    ctx.fillText('Screen', bx0 + 4, Math.min(yTop, yBot) + Math.max(11, 3 * view.scale));
  }
}
