// Shared hard-disc gas helpers for the Chemical Reactions and Thermodynamics modules.
//
// Units: lengths in nm, time in ps, masses in amu. Then amu·nm²/ps² is exactly
// 1 kJ/mol, so energies are in kJ/mol and Boltzmann's constant is R in kJ/(mol·K).

export const KB = 0.0083144626; // kJ/(mol·K)

/** A Maxwell–Boltzmann velocity (2D) for mass m (amu) at temperature T (K). */
export function thermalVelocity(rng, m, T) {
  const s = Math.sqrt((KB * T) / m);
  return [rng.gaussian(0, s), rng.gaussian(0, s)];
}

/**
 * Velocity of a particle leaving a thermal wall at temperature T:
 * the normal component is flux-weighted (Rayleigh), the tangential one Gaussian.
 * Returns [vNormal ≥ 0, vTangential].
 */
export function wallVelocity(rng, m, T) {
  const s = Math.sqrt((KB * T) / m);
  return [s * Math.sqrt(-2 * Math.log(1 - rng.next() * 0.999999)), rng.gaussian(0, s)];
}

/** Kinetic temperature of a set of 2D particles: <½mv²> = kT. */
export function kineticTemperature(parts, massOf) {
  if (!parts.length) return 0;
  let e = 0;
  for (const p of parts) e += 0.5 * massOf(p) * (p.vx * p.vx + p.vy * p.vy);
  return e / parts.length / KB;
}

/**
 * Uniform grid for finding touching discs. `pairs` calls cb(i, j) once for every
 * pair closer than the cell size, in a deterministic order.
 */
export class CellGrid {
  constructor() {
    this.head = new Int32Array(0);
    this.next = new Int32Array(0);
  }

  build(parts, x0, y0, w, h, cell) {
    this.x0 = x0; this.y0 = y0; this.cell = cell;
    this.nx = Math.max(1, Math.ceil(w / cell)); this.ny = Math.max(1, Math.ceil(h / cell));
    const n = this.nx * this.ny;
    if (this.head.length < n) this.head = new Int32Array(n);
    if (this.next.length < parts.length) this.next = new Int32Array(Math.max(16, parts.length * 2));
    this.head.fill(-1, 0, n);
    for (let i = 0; i < parts.length; i++) {
      const c = this.cellOf(parts[i].x, parts[i].y);
      this.next[i] = this.head[c];
      this.head[c] = i;
    }
  }

  cellOf(x, y) {
    const cx = Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / this.cell)));
    const cy = Math.min(this.ny - 1, Math.max(0, Math.floor((y - this.y0) / this.cell)));
    return cy * this.nx + cx;
  }

  pairs(cb) {
    const { nx, ny, head, next } = this;
    for (let cy = 0; cy < ny; cy++) {
      for (let cx = 0; cx < nx; cx++) {
        const c = cy * nx + cx;
        for (let i = head[c]; i >= 0; i = next[i]) {
          for (let j = next[i]; j >= 0; j = next[j]) cb(i, j);
          // Half of the neighbourhood, so each pair of cells is visited once.
          if (cx + 1 < nx) for (let j = head[c + 1]; j >= 0; j = next[j]) cb(i, j);
          if (cy + 1 < ny) {
            for (let j = head[c + nx]; j >= 0; j = next[j]) cb(i, j);
            if (cx + 1 < nx) for (let j = head[c + nx + 1]; j >= 0; j = next[j]) cb(i, j);
            if (cx > 0) for (let j = head[c + nx - 1]; j >= 0; j = next[j]) cb(i, j);
          }
        }
      }
    }
  }
}

/**
 * Contact test for discs a and b (radii ra, rb). Returns null if apart or separating,
 * else { nx, ny, d, vn } with n pointing from a to b and vn > 0 the approach speed.
 */
export function contact(a, b, ra, rb) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const R = ra + rb, d2 = dx * dx + dy * dy;
  if (d2 >= R * R || d2 === 0) return null;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (vn <= 0) return null;
  return { nx, ny, d, vn, overlap: R - d };
}

/** Elastic collision along the contact normal (conserves momentum and energy). */
export function bounce(a, b, ma, mb, c) {
  const J = (2 * ma * mb * c.vn) / (ma + mb);
  a.vx -= (J / ma) * c.nx; a.vy -= (J / ma) * c.ny;
  b.vx += (J / mb) * c.nx; b.vy += (J / mb) * c.ny;
  // Push apart so the pair does not stay tangled.
  const s = c.overlap / (ma + mb);
  a.x -= c.nx * s * mb; a.y -= c.ny * s * mb;
  b.x += c.nx * s * ma; b.y += c.ny * s * ma;
}

/** Speed-to-colour ramp (blue slow → red fast) for v/vTypical in [0, 2.5]. */
export function speedColor(f) {
  const t = Math.min(1, Math.max(0, f / 2.5));
  return `hsl(${230 - 230 * t},85%,${55 + 10 * t}%)`;
}
