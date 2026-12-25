import { Simulation } from '../core/simulation.js';
import { clamp, fmt, TAU } from '../core/math.js';
import { pick } from '../core/serialize.js';

// B-DNA geometry (nm).
export const RISE = 0.34;
const PER_TURN = 10.5;
const HALF = 1;
const X0 = 1;

export const PAIR = { A: 'T', T: 'A', G: 'C', C: 'G', U: 'A' };
const RNA_OF = { A: 'U', T: 'A', G: 'C', C: 'G' }; // RNA base made opposite a template base
const BASES = ['A', 'T', 'G', 'C'];
const COLORS = { A: '#5ee05e', T: '#ff5c6c', U: '#ff9f6a', G: '#ffd34d', C: '#6aa8ff' };

// Standard genetic code, codons ordered U, C, A, G.
const CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
export const AA_NAMES = {
  A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys', Q: 'Gln', E: 'Glu', G: 'Gly', H: 'His', I: 'Ile',
  L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro', S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val', '*': 'stop',
};

/** Amino acid (one letter, '*' for stop) of an RNA or DNA codon. */
export function translateCodon(codon) {
  const i = [...codon].map((b) => 'UCAG'.indexOf(b === 'T' ? 'U' : b));
  if (i.length !== 3 || i.some((k) => k < 0)) return '?';
  return CODE[i[0] * 16 + i[1] * 4 + i[2]];
}

// Thermodynamics of base-pair opening (in units of kT).
const DH_R = 35000 / 8.314; // ΔH ≈ 35 kJ/mol per pair, divided by R (K)
const J = 4; // cost of each boundary between paired and melted DNA (cooperativity)
const ATTEMPTS = 20; // opening/closing attempts per pair per second

// A gene as on an expression plasmid: a strong E. coli promoter (−35 TTGACA, 17 bp spacer,
// −10 TATAAT), a Shine–Dalgarno ribosome binding site, the first 10 codons of human β-globin
// (HBB), a stop codon, and an intrinsic terminator (GC hairpin + T-tract).
const PAD = 'GC';
const PROMOTER = 'TTGACAGCTAGCTCAGTCCTAGGTATAATGCTAGC';
const UTR = 'ACAAGGAGGTAAACA';
export const HBB10 = 'ATGGTGCATCTGACTCCTGAGGAGAAGTCT';
const STOP = 'TAA';
const TERM = 'GGCCCGCCGAAAGGCGGGCCTTTTTT';
const SD = 'AGGAGG';
const MAX_MRNA = 4;

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const xOf = (i) => X0 + i * RISE;
const rowY = (row) => -4.3 - row * 2.6;
const comp = (base, rna = false) => (rna && PAIR[base] === 'T' ? 'U' : PAIR[base]);
const matches = (s, ref) => [...ref].reduce((n, c, k) => n + (s[k] === c ? 1 : 0), 0);

/**
 * A stretch of DNA at base-pair resolution. Each pair opens and closes by
 * thermal fluctuation (a cooperative two-state model), so the helix melts
 * near its predicted Tm and G–C-rich DNA holds together longer. A
 * replication fork copies it (helicase, leading strand, Okazaki fragments
 * on the lagging strand, ligase). A gene is transcribed into mRNA and
 * translated by ribosomes with the standard genetic code, so a single
 * changed base can change the protein, as in sickle-cell anaemia.
 */
export class DnaSim extends Simulation {
  static meta = {
    id: 'dna',
    title: 'DNA & Genes',
    category: 'Life',
    description:
      'The double helix base by base: base pairing and melting, a replication fork with leading and lagging strands, and a gene being transcribed into mRNA and translated into protein. Mutate bases, insert or delete them, damage DNA with UV light and watch repair.',
    model: {
      summary: 'A short stretch of B-DNA at base-pair resolution. Each enzyme follows simple rules, and enzymes are slowed so you can watch them.',
      equations: [
        'B-DNA: 0.34 nm rise per base pair, 10.5 bp per turn, 2 nm diameter',
        'Pair opening (Metropolis): ΔG_closed = ΔH·(1 − T/T_i) per pair + J = 4 kT per boundary between paired and melted DNA',
        'Local melting point T_i = 81.5 + 16.6·log₁₀[Na⁺] °C (+41 for G–C); predicted Tm = 81.5 + 16.6·log₁₀[Na⁺] + 0.41·%GC (long-DNA limit)',
        'Replication: error rate ε per nucleotide, ×1/100 with proofreading; mismatch repair corrects the new strand',
        'Promoter strength = (matches to TTGACA + TATAAT ÷ 12)⁴; ribosome loading ∝ (best match to AGGAGG ÷ 6)³',
        'Translation: standard genetic code from the first AUG after the ribosome binding site to the first stop codon',
      ],
      assumptions: [
        'The strands are tethered: melted DNA always re-anneals in register, so there is no strand-separation entropy and short DNA melts near the long-DNA Tm (free oligonucleotides melt lower, by about 675/N °C). No supercoiling.',
        'ΔH ≈ 35 kJ/mol for every pair; real nearest-neighbour energies depend on the neighbouring pairs.',
        'One replication fork moves right from the left end (a real origin fires two). The RNA primers at the very ends are never replaced: the end-replication problem that telomeres solve.',
        'Enzymes are 10–100× slower than real ones (E. coli DNA polymerase ~1000 nt/s, RNA polymerase ~50 nt/s, ribosomes ~15 amino acids/s).',
        'Transcription and translation are coupled, as in bacteria. The gene is the start of human β-globin (HBB) behind a bacterial promoter, as on an expression plasmid; no introns, splicing or protein folding.',
        'Termination happens at the annotated terminator. UV only makes thymine dimers; repair is a fixed rate per lesion, 10× faster under a stalled RNA polymerase (transcription-coupled repair).',
      ],
      references: [
        'Watson & Crick (1953); Franklin & Gosling (1953)',
        'Marmur & Doty (1962); Schildkraut & Lifson (1965), DNA melting',
        'SantaLucia (1998), nearest-neighbour thermodynamics of DNA',
        'Okazaki et al. (1968), discontinuous DNA replication',
        'Ingram (1957), the sickle-cell haemoglobin mutation; Alberts et al., Molecular Biology of the Cell',
      ],
    },
  };

  constructor(opts) {
    super(opts);
    this.timeUnit = 's';
    this.background = '#070b14';
    this.defineParams([
      { key: 'speed', label: 'Time speed (×)', type: 'range', min: 0.1, max: 10, value: 1, log: true },
      { key: 'temperature', label: 'Temperature (°C)', type: 'range', min: 0, max: 110, step: 1, value: 37 },
      { key: 'salt', label: 'Salt, Na⁺ (mM)', type: 'range', min: 10, max: 1000, value: 150, log: true },
      { key: 'view', label: 'Drawing', type: 'select', value: 'helix', options: [
        { value: 'helix', label: 'Double helix' }, { value: 'ladder', label: 'Flat ladder (read the bases)' }] },
      { key: 'forkSpeed', label: 'Replication fork speed (nt/s)', type: 'range', min: 1, max: 40, step: 1, value: 6 },
      { key: 'okazaki', label: 'Okazaki fragment length (nt)', type: 'range', min: 6, max: 40, step: 1, value: 14 },
      { key: 'errorRate', label: 'Polymerase error rate (per nt)', type: 'range', min: 1e-6, max: 0.2, value: 0.01, log: true },
      { key: 'proofreading', label: 'Proofreading (100× fewer errors)', type: 'checkbox', value: true },
      { key: 'mismatchRepair', label: 'Mismatch repair', type: 'checkbox', value: true },
      { key: 'txRate', label: 'Transcription speed (nt/s)', type: 'range', min: 1, max: 60, step: 1, value: 12 },
      { key: 'tlRate', label: 'Translation speed (codons/s)', type: 'range', min: 0.5, max: 20, step: 0.5, value: 3 },
      { key: 'initiation', label: 'Transcription starts (per min, strong promoter)', type: 'range', min: 0, max: 30, step: 1, value: 8 },
      { key: 'ribosomes', label: 'Ribosome loading (per mRNA per min)', type: 'range', min: 0, max: 60, step: 1, value: 20 },
      { key: 'mrnaLife', label: 'mRNA half-life (s)', type: 'range', min: 5, max: 300, step: 5, value: 60 },
      { key: 'repair', label: 'DNA repair (per lesion per min)', type: 'range', min: 0, max: 20, step: 0.5, value: 2 },
    ]);
    this.spawnKinds = [
      { id: 'insA', label: 'Insert base pair A–T' },
      { id: 'insT', label: 'Insert base pair T–A' },
      { id: 'insG', label: 'Insert base pair G–C' },
      { id: 'insC', label: 'Insert base pair C–G' },
      { id: 'rnap', label: 'RNA polymerase (binds the promoter)' },
      { id: 'ribosome', label: 'Ribosome (on the nearest mRNA)' },
      { id: 'fork', label: 'Start replication (from the left end)' },
      { id: 'dntp', label: 'Nucleotides (dNTP) ×100' },
    ];
    this.scenarios = [
      { id: 'helix', label: 'The double helix' },
      { id: 'melting', label: 'Melting: A–T-rich vs. G–C-rich DNA' },
      { id: 'replication', label: 'Replication fork' },
      { id: 'expression', label: 'Gene → mRNA → protein (β-globin)' },
      { id: 'sickle', label: 'Sickle-cell mutation (one base changed)' },
      { id: 'uv', label: 'UV damage blocks transcription' },
    ];
    this.energyTool = { label: 'UV light (thymine dimers)', negLabel: 'Repair light (photolyase)' };
    this.chartKeys = ['melted', 'proteins'];
    this.loadScenario('helix');
  }

  // ---------- setup ----------

  makeBp(t, b = PAIR[t]) {
    return { kind: 'bp', t, b, c: 1, o: 0, dt: false, db: false, nt: null, nb: null, ntR: false, nbR: false, ntF: 0, pull: 0, alive: true };
  }

  setSequence(top) {
    this.bps = [...top].map((t) => this.makeBp(t));
  }

  randomSeq(n, gc) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const strong = this.rng.next() < gc;
      s += strong ? (this.rng.next() < 0.5 ? 'G' : 'C') : (this.rng.next() < 0.5 ? 'A' : 'T');
    }
    return s;
  }

  loadScenario(id) {
    super.loadScenario(id);
    this.rng.seed(53);
    const P = this.params;
    this.rep = null;
    this.features = null;
    this.rnaps = [];
    this.mrnas = [];
    this.ribos = [];
    this.made = { mrna: 0, proteins: 0, errors: 0, last: '', counts: {} };
    this.dntp = 0;
    this.wildType = '';
    P.temperature = 37;
    P.salt = 150;
    P.repair = 2;
    P.view = id === 'helix' || id === 'melting' ? 'helix' : 'ladder';
    if (id === 'helix') {
      this.setSequence(this.randomSeq(42, 0.5));
    } else if (id === 'melting') {
      this.setSequence(this.randomSeq(40, 0.15) + this.randomSeq(40, 0.85));
      P.temperature = 85;
    } else if (id === 'replication') {
      this.setSequence(this.randomSeq(90, 0.5));
      this.dntp = 400;
      this.startReplication();
    } else {
      this.loadGene();
      this.wildType = this.expectedProtein();
      this.newRnap(...this.geneSpan()); // the first polymerase is already on the promoter
      if (id === 'sickle') {
        // Codon 7 GAG (Glu) → GTG (Val): the sickle-cell allele HbS (called E6V, as the
        // first methionine is removed from the mature protein).
        const i = this.features.cds + 19;
        this.bps[i] = this.makeBp('T');
      } else if (id === 'uv') {
        // Thymine dimers on the template (bottom) strand, where the top strand reads AA.
        let n = 0;
        for (let i = this.features.tss; i < this.features.term - 1 && n < 3; i++) {
          if (this.bps[i].t === 'A' && this.bps[i + 1].t === 'A' && !this.bps[i - 1].db) { this.bps[i].db = true; n++; i += 6; }
        }
        P.repair = 0;
      }
    }
  }

  loadGene() {
    const cds = PAD + PROMOTER + UTR;
    this.setSequence(PAD + PROMOTER + UTR + HBB10 + STOP + TERM + 'GC');
    const m35 = PAD.length, m10 = m35 + 23, tss = PAD.length + PROMOTER.length;
    const c = cds.length;
    this.features = { m35, m10, tss, sd: tss + 3, cds: c, stop: c + HBB10.length, term: c + HBB10.length + 3, termLen: TERM.length };
  }

  /** The protein this DNA would make (used as the wild type before a scenario's mutation). */
  expectedProtein() {
    const f = this.features;
    let rna = '';
    for (let i = f.tss; i < Math.min(this.bps.length, f.term + f.termLen); i++) rna += RNA_OF[this.bps[i].b] ?? 'N';
    const start = this.findStart(rna);
    if (start < 0) return '';
    let p = '';
    for (let k = start; k + 3 <= rna.length; k += 3) {
      const aa = translateCodon(rna.slice(k, k + 3));
      if (aa === '*') return p;
      p += aa;
    }
    return p;
  }

  /** Best Shine–Dalgarno match in the first 20 nt: [matches, index after it]. */
  sdMatch(rna) {
    let best = 0, end = 0;
    for (let k = 0; k + SD.length <= Math.min(rna.length, 20); k++) {
      const m = matches(rna.slice(k, k + SD.length), SD);
      if (m > best) { best = m; end = k + SD.length; }
    }
    return [best, end];
  }

  findStart(rna) {
    const [m, end] = this.sdMatch(rna);
    return rna.indexOf('AUG', m >= 3 ? end : 0);
  }

  promoterStrength() {
    const f = this.features;
    if (!f) return 1;
    const seq = (a, n) => this.bps.slice(a, a + n).map((p) => p.t).join('');
    return (( matches(seq(f.m35, 6), 'TTGACA') + matches(seq(f.m10, 6), 'TATAAT')) / 12) ** 4;
  }

  startReplication() {
    for (const p of this.bps) { p.nt = p.nb = null; p.ntR = p.nbR = false; p.ntF = 0; p.c = 1; }
    const N = this.bps.length;
    if (N < 8) return;
    const fork = 3;
    // The leading strand starts from one RNA primer at the left end.
    for (let i = 0; i < fork; i++) { this.bps[i].nb = comp(this.bps[i].b, true); this.bps[i].nbR = true; }
    this.rep = {
      fork, clock: 0, lead: fork, leadClock: 0, leadStall: 0,
      lag: -1, lagFrag: 0, lagClock: 0, lagStall: 0, frag: 0, lastPrimer: 0,
      queue: [], seal: [], nicks: [], done: false,
      helicase: { id: this.nextId++, kind: 'helicase', alive: true },
      leadPol: { id: this.nextId++, kind: 'leadPol', alive: true },
      lagPol: { id: this.nextId++, kind: 'lagPol', alive: true },
    };
    if (this.dntp < 2 * N) this.dntp = 2 * N + 20;
  }

  bounds() {
    const w = 2 * X0 + (this.bps.length - 1) * RISE;
    const top = this.features || this.mrnas.length ? rowY(MAX_MRNA - 1) - 2 : this.rep ? -5 : -3.6;
    const bottom = this.features ? 4.2 : this.rep ? 5 : 3.6;
    return { x: 0, y: top, w, h: bottom - top };
  }

  // ---------- physics ----------

  localTm(p, salt) {
    let t = 81.5 + salt;
    if (PAIR[p.t] !== p.b) t -= 40; // mismatch
    else if (p.t === 'G' || p.t === 'C') t += 41;
    if (p.dt || p.db) t -= 20; // a dimer kinks the helix
    return t + 273.15;
  }

  /** Thermal opening and closing of each pair (Metropolis on a 1D two-state chain). */
  melt(h, forced) {
    const P = this.params, N = this.bps.length;
    const T = P.temperature + 273.15;
    const salt = 16.6 * Math.log10(P.salt / 1000);
    const from = this.rep ? this.rep.fork : 0;
    const pAtt = Math.min(1, ATTEMPTS * h);
    const closed = (j) => (j >= from && j < N && this.bps[j].c === 1 ? 1 : 0);
    for (let i = from; i < N; i++) {
      const p = this.bps[i];
      if (forced[i]) { p.c = 0; continue; }
      if (this.rng.next() >= pAtt) continue;
      const g = DH_R * (1 / this.localTm(p, salt) - 1 / T);
      const nb = closed(i - 1) + closed(i + 1);
      const dE = (p.c ? -1 : 1) * (g + J * (2 - 2 * nb));
      if (dE <= 0 || this.rng.next() < Math.exp(-dE)) p.c ^= 1;
    }
  }

  forcedOpen(h) {
    const N = this.bps.length, f = new Uint8Array(N);
    const open = (a, b) => { for (let i = Math.max(0, a); i <= Math.min(N - 1, b); i++) f[i] = 1; };
    if (this.rep && this.rep.fork < N) open(this.rep.fork, this.rep.fork + 1);
    for (const r of this.rnaps) {
      if (r.state === 'binding') open(r.start - 10, r.start + 1);
      else open(Math.floor(r.pos) - 9, Math.floor(r.pos) + 1);
    }
    for (let i = 0; i < N; i++) {
      const p = this.bps[i];
      if (p.pull > 0) { f[i] = 1; p.pull = Math.max(0, p.pull - h); }
    }
    return f;
  }

  /** Add one nucleotide to a new strand opposite its template. */
  incorporate(i, strand) {
    const P = this.params, p = this.bps[i];
    if (this.dntp < 1) return false;
    const template = strand === 'nb' ? p.b : p.t;
    let base = PAIR[template];
    const eps = P.errorRate * (P.proofreading ? 0.01 : 1);
    if (this.rng.next() < eps) {
      const wrong = BASES.filter((b) => b !== base);
      base = wrong[Math.floor(this.rng.next() * 3)];
      this.made.errors++;
    }
    p[strand] = base;
    this.dntp--;
    return true;
  }

  stepReplication(h) {
    const rep = this.rep, P = this.params, N = this.bps.length;
    if (!rep || rep.done) return;
    const v = P.forkSpeed;
    const bp = this.bps;
    // Helicase unwinds, kept within 12 bp of the leading polymerase.
    if (rep.helicase.alive) {
      rep.clock = Math.min(rep.clock + v * h, 2);
      while (rep.clock >= 1 && rep.fork < N && rep.fork - rep.lead < 12) { rep.fork++; rep.clock--; }
    }
    // Leading strand: continuous, 5'→3' towards the fork, reading the bottom strand.
    rep.leadClock = Math.min(rep.leadClock + 1.5 * v * h, 2);
    while (rep.leadClock >= 1 && rep.lead < rep.fork) {
      const i = rep.lead;
      const blocked = bp[i].db || (i > 0 && bp[i - 1].db);
      if (blocked && rep.leadStall < 2) { rep.leadStall += h; rep.leadClock = 0; break; }
      if (!this.incorporate(i, 'nb')) { rep.leadClock = 0; break; }
      rep.leadStall = 0;
      rep.lead++; rep.leadClock--;
    }
    // Primase lays an RNA primer on the lagging strand every Okazaki-fragment length.
    const L = Math.round(P.okazaki);
    const primeAt = (s) => {
      rep.frag++;
      for (let j = s; j < Math.min(N, s + 3); j++) { bp[j].nt = comp(bp[j].t, true); bp[j].ntR = true; bp[j].ntF = rep.frag; }
      rep.queue.push({ frag: rep.frag, s });
      rep.lastPrimer = s;
    };
    // At the end of the DNA one last primer covers the remaining gap, if there is room for it.
    const lastPrimer = () => rep.fork === N && N - 3 >= (rep.frag ? rep.lastPrimer + 3 : 0);
    if (rep.fork - 3 - rep.lastPrimer >= L || lastPrimer()) primeAt(rep.fork - 3);
    // Lagging polymerase: extends each primer backwards (away from the fork) to the previous fragment.
    if (rep.lag < 0 && rep.queue.length) {
      const q = rep.queue.shift();
      rep.lag = q.s - 1; rep.lagFrag = q.frag; rep.lagClock = 0;
    }
    rep.lagClock = rep.lag >= 0 ? Math.min(rep.lagClock + 2.5 * v * h, 2) : 0;
    while (rep.lagClock >= 1 && rep.lag >= 0) {
      const i = rep.lag;
      if (bp[i].nt !== null) {
        // Reached the previous fragment: leave a nick; DNA polymerase I replaces its primer, then ligase seals.
        rep.nicks.push(i);
        rep.seal.push({ at: i, frag: bp[i].ntF, t: 1.5 });
        rep.lag = -1;
        break;
      }
      const blocked = bp[i].dt || (i > 0 && bp[i - 1].dt);
      if (blocked && rep.lagStall < 2) { rep.lagStall += h; rep.lagClock = 0; break; }
      if (!this.incorporate(i, 'nt')) { rep.lagClock = 0; break; }
      bp[i].ntF = rep.lagFrag;
      rep.lagStall = 0;
      rep.lag--; rep.lagClock--;
    }
    for (const s of rep.seal) {
      s.t -= h;
      if (s.t > 0) continue;
      for (const p of bp) if (p.ntF === s.frag && p.ntR) { p.nt = PAIR[p.t]; p.ntR = false; }
      rep.nicks = rep.nicks.filter((j) => j !== s.at);
    }
    rep.seal = rep.seal.filter((s) => s.t > 0);
    if (P.mismatchRepair) {
      // MutS/MutL recognise the unmethylated new strand and correct it.
      const k = 0.5 * h;
      for (let i = 0; i < Math.min(rep.lead, N); i++) if (bp[i].nb && !bp[i].nbR && bp[i].nb !== PAIR[bp[i].b] && this.rng.next() < k) bp[i].nb = PAIR[bp[i].b];
      for (let i = 0; i < Math.min(rep.fork, N); i++) if (bp[i].nt && !bp[i].ntR && bp[i].nt !== PAIR[bp[i].t] && i !== rep.lag && this.rng.next() < k) bp[i].nt = PAIR[bp[i].t];
    }
    rep.done = rep.fork >= N && rep.lead >= N && rep.lag < 0 && !rep.queue.length && !rep.seal.length && !lastPrimer();
  }

  newRnap(start, end) {
    const r = { id: this.nextId++, kind: 'rnap', start, end, pos: start, state: 'binding', wait: 1, mrna: 0, clock: 0, stall: 0, alive: true };
    this.rnaps.push(r);
    return r;
  }

  geneSpan() {
    const f = this.features, N = this.bps.length;
    return [f.tss, Math.min(N, f.term + f.termLen)];
  }

  promoterFree() {
    const f = this.features;
    return !this.rnaps.some((r) => r.state === 'binding' || r.pos < f.tss + 12) && this.mrnas.length < MAX_MRNA;
  }

  stepTranscription(h) {
    const P = this.params, N = this.bps.length;
    if (this.features && P.initiation > 0 && this.promoterFree() && !this.rep
      && this.rng.next() < (P.initiation / 60) * this.promoterStrength() * h) this.newRnap(...this.geneSpan());
    for (const r of this.rnaps) {
      if (r.state === 'binding') {
        r.wait -= h;
        if (r.wait > 0) continue;
        const used = new Set(this.mrnas.map((m) => m.row));
        let row = 0;
        while (used.has(row)) row++;
        if (row >= MAX_MRNA) continue;
        const m = { id: this.nextId++, kind: 'mrna', seq: '', start: r.start, row, done: false, alive: true };
        this.mrnas.push(m);
        r.mrna = m.id; r.state = 'elongating'; r.pos = r.start;
        continue;
      }
      const m = this.mrnas.find((q) => q.id === r.mrna);
      r.clock = Math.min(r.clock + P.txRate * h, 2);
      while (r.clock >= 1) {
        const i = Math.floor(r.pos);
        if (i >= Math.min(r.end, N) || !m) { r.alive = false; if (m) m.done = true; break; }
        if (this.rnaps.some((o) => o !== r && o.state !== 'binding' && o.pos > r.pos && o.pos - r.pos < 10)) { r.clock = 0; break; }
        if (this.bps[i].db || (i > 0 && this.bps[i - 1].db)) { r.stall += h; r.clock = 0; break; }
        r.stall = 0;
        m.seq += RNA_OF[this.bps[i].b] ?? 'N';
        r.pos++; r.clock--;
      }
      if (!r.alive && m) this.made.mrna++;
    }
    this.rnaps = this.rnaps.filter((r) => r.alive);
  }

  newRibosome(m) {
    const r = { id: this.nextId++, kind: 'ribosome', mrna: m.id, pos: 0, state: 'scanning', peptide: '', clock: 0, alive: true };
    this.ribos.push(r);
    return r;
  }

  stepTranslation(h) {
    const P = this.params;
    for (const m of this.mrnas) {
      if (m.seq.length < 20 || P.ribosomes <= 0) continue;
      const strength = (this.sdMatch(m.seq)[0] / SD.length) ** 3;
      const crowded = this.ribos.some((r) => r.mrna === m.id && r.pos < 12);
      if (!crowded && this.rng.next() < (P.ribosomes / 60) * strength * h) this.newRibosome(m);
    }
    for (const r of this.ribos) {
      const m = this.mrnas.find((q) => q.id === r.mrna);
      if (!m) { r.alive = false; continue; }
      if (r.state === 'scanning') {
        const start = m.seq.length >= 20 ? this.findStart(m.seq) : -1;
        if (start >= 0) { r.pos = start; r.state = 'translating'; } else if (m.done) r.alive = false;
        continue;
      }
      r.clock = Math.min(r.clock + P.tlRate * h, 2);
      while (r.clock >= 1) {
        if (r.pos + 3 > m.seq.length) { if (m.done) r.alive = false; r.clock = 0; break; }
        if (this.ribos.some((o) => o !== r && o.mrna === r.mrna && o.state === 'translating' && o.pos > r.pos && o.pos - r.pos < 9)) { r.clock = 0; break; }
        const aa = translateCodon(m.seq.slice(r.pos, r.pos + 3));
        if (aa === '*') {
          this.made.proteins++;
          this.made.last = r.peptide;
          this.made.counts[r.peptide] = (this.made.counts[r.peptide] || 0) + 1;
          r.alive = false;
          break;
        }
        r.peptide += aa; r.pos += 3; r.clock--;
      }
    }
    this.ribos = this.ribos.filter((r) => r.alive);
    // Finished mRNAs decay.
    const k = (Math.LN2 / P.mrnaLife) * h;
    for (const m of this.mrnas) if (m.done && this.rng.next() < k) m.alive = false;
    const before = this.mrnas.length;
    this.mrnas = this.mrnas.filter((m) => m.alive);
    if (this.mrnas.length !== before) this.ribos = this.ribos.filter((r) => this.mrnas.some((m) => m.id === r.mrna));
  }

  stepRepair(h) {
    const P = this.params;
    if (P.repair <= 0) return;
    const k = (P.repair / 60) * h;
    this.bps.forEach((p, i) => {
      if (!p.dt && !p.db) return;
      const stalled = p.db && this.rnaps.some((r) => r.state === 'elongating' && r.stall > 0 && Math.abs(r.pos - i) <= 1);
      if (this.rng.next() < k * (stalled ? 10 : 1)) { p.dt = false; p.db = false; }
    });
  }

  tick(h) {
    const forced = this.forcedOpen(h);
    this.melt(h, forced);
    const from = this.rep ? this.rep.fork : 0;
    const a = Math.min(1, 10 * h);
    for (let i = from; i < this.bps.length; i++) { const p = this.bps[i]; p.o += ((p.c ? 0 : 1) - p.o) * a; }
    this.stepReplication(h);
    this.stepTranscription(h);
    this.stepTranslation(h);
    this.stepRepair(h);
    this.time += h;
  }

  step(dt) {
    const total = dt * this.params.speed;
    const n = Math.max(1, Math.ceil(total / 0.02));
    for (let i = 0; i < n; i++) this.tick(total / n);
  }

  // ---------- editing the sequence ----------

  indexAt(x) {
    return clamp(Math.round((x - X0) / RISE), 0, this.bps.length - 1);
  }

  insertAt(i, base) {
    const p = this.makeBp(base);
    if (this.rep && i < this.rep.fork) { p.nt = PAIR[p.t]; p.nb = PAIR[p.b]; p.c = 0; }
    this.bps.splice(i, 0, p);
    this.shift(i, 1);
    return p;
  }

  deleteAt(i) {
    if (this.bps.length <= 8) return;
    const [p] = this.bps.splice(i, 1);
    p.alive = false;
    this.shift(i, -1);
  }

  /** Keep annotations and enzymes on the same bases after an insertion or deletion at i. */
  shift(i, d) {
    const N = this.bps.length;
    const mv = (v) => (v > i || (d > 0 && v === i) ? v + d : v);
    if (this.features) for (const k of ['m35', 'm10', 'tss', 'sd', 'cds', 'stop', 'term']) this.features[k] = clamp(mv(this.features[k]), 0, N);
    for (const r of this.rnaps) { r.pos = clamp(mv(r.pos), 0, N); r.start = clamp(mv(r.start), 0, N); r.end = clamp(mv(r.end), 0, N); }
    const rep = this.rep;
    if (rep) {
      for (const k of ['fork', 'lead', 'lastPrimer']) rep[k] = clamp(mv(rep[k]), 0, N);
      if (rep.lag >= 0) rep.lag = clamp(mv(rep.lag), -1, N - 1);
      rep.nicks = rep.nicks.map(mv).filter((j) => j >= 0 && j < N);
      for (const s of rep.seal) s.at = mv(s.at);
      for (const q of rep.queue) q.s = clamp(mv(q.s), 0, N - 1);
    }
  }

  mutate(p, base, strand = 't') {
    if (!BASES.includes(base)) return;
    if (strand === 't') { p.t = base; p.b = PAIR[base]; } else p.b = base;
    p.dt = p.db = false;
  }

  // ---------- interaction ----------

  repPos(e) {
    const rep = this.rep;
    if (!rep) return null;
    const N = this.bps.length;
    if (e.kind === 'helicase') return rep.fork < N ? [xOf(rep.fork), 0] : null;
    if (e.kind === 'leadPol') return rep.lead < N || rep.fork < N ? [xOf(Math.min(rep.lead, N - 1)), 2.2] : null;
    if (e.kind === 'lagPol') return rep.lag >= 0 ? [xOf(rep.lag), -2.2] : null;
    return null;
  }

  riboPos(r) {
    const m = this.mrnas.find((q) => q.id === r.mrna);
    return m ? [xOf(m.start + r.pos + 1), rowY(m.row)] : null;
  }

  entityPos(e) {
    if (e.kind === 'rnap') return [xOf(e.state === 'binding' ? e.start - 4 : e.pos), 0];
    if (e.kind === 'ribosome') return this.riboPos(e);
    if (e.kind === 'mrna') return [xOf(e.start + Math.max(0, e.seq.length - 1) / 2), rowY(e.row)];
    if (e.kind === 'bp') { const i = this.bps.indexOf(e); return i < 0 ? null : [xOf(i), 0]; }
    return this.repPos(e);
  }

  pick(x, y, r) {
    const near = (e, rad) => { const p = this.entityPos(e); return p && (p[0] - x) ** 2 + (p[1] - y) ** 2 < Math.max(r, rad) ** 2; };
    for (const e of this.ribos) if (near(e, 0.9)) return e;
    for (const e of this.rnaps) if (near(e, 1.6)) return e;
    if (this.rep) for (const e of [this.rep.helicase, this.rep.leadPol, this.rep.lagPol]) if (e.alive && near(e, 1)) return e;
    for (const m of this.mrnas) {
      if (Math.abs(y - rowY(m.row)) < Math.max(r, 0.7) && x > xOf(m.start) - 0.3 && x < xOf(m.start + m.seq.length) + 0.3) return m;
    }
    const i = Math.round((x - X0) / RISE);
    const reach = this.rep && i < this.rep.fork ? 4 : 2.5;
    if (i >= 0 && i < this.bps.length && Math.abs(y) < Math.max(r, reach)) return this.bps[i];
    return null;
  }

  locate(e) {
    if (!e || !e.alive) return null;
    const p = this.entityPos(e);
    if (!p) return null;
    const r = { bp: 0.6, rnap: 2, ribosome: 1, mrna: 0.8 }[e.kind] ?? 1.1;
    return { x: p[0], y: p[1], r };
  }

  add(kind, x, y) {
    const i = this.indexAt(x);
    if (kind.startsWith('ins') && BASES.includes(kind[3])) return this.insertAt(clamp(Math.round((x - X0) / RISE), 0, this.bps.length), kind[3]);
    if (kind === 'rnap') {
      if (this.features) return this.promoterFree() ? this.newRnap(...this.geneSpan()) : null;
      return this.mrnas.length < MAX_MRNA ? this.newRnap(i, this.bps.length) : null;
    }
    if (kind === 'ribosome') {
      const ms = this.mrnas.filter((m) => m.seq.length >= 20);
      if (!ms.length) return null;
      const m = ms.reduce((a, b) => (Math.abs(rowY(a.row) - y) <= Math.abs(rowY(b.row) - y) ? a : b));
      return this.newRibosome(m);
    }
    if (kind === 'fork') {
      if (this.rep && !this.rep.done) return null;
      this.rnaps = [];
      this.startReplication();
      return this.rep?.helicase ?? null;
    }
    if (kind === 'dntp') this.dntp = Math.min(1e5, this.dntp + 100);
    return null;
  }

  remove(e) {
    if (!e) return;
    if (e.kind === 'bp') { const i = this.bps.indexOf(e); if (i >= 0) this.deleteAt(i); return; }
    e.alive = false;
    if (e.kind === 'rnap') {
      const m = this.mrnas.find((q) => q.id === e.mrna);
      if (m) m.done = true; // the unfinished transcript is released
      this.rnaps = this.rnaps.filter((r) => r !== e);
    } else if (e.kind === 'ribosome') this.ribos = this.ribos.filter((r) => r !== e);
    else if (e.kind === 'mrna') {
      this.mrnas = this.mrnas.filter((m) => m !== e);
      this.ribos = this.ribos.filter((r) => r.mrna !== e.id);
      for (const r of this.rnaps) if (r.mrna === e.id) r.alive = false;
      this.rnaps = this.rnaps.filter((r) => r.alive);
    }
  }

  move(e, x) {
    const i = this.indexAt(x);
    if (e.kind === 'rnap' && e.state === 'elongating') {
      // Sliding the polymerase: it keeps transcribing from its new place.
      e.pos = clamp(i, e.start, e.end);
    }
  }

  impulse(e, x, y, dx, dy) {
    if (e && e.kind === 'rnap') { this.move(e, xOf(e.pos) + dx); return; }
    // Pulling on the DNA opens the pairs under the drag (like optical tweezers); they zip back up.
    const reach = 0.6 + Math.hypot(dx, dy);
    const cx = e && e.kind === 'bp' ? xOf(Math.max(0, this.bps.indexOf(e))) : x;
    this.bps.forEach((p, i) => { if (Math.abs(xOf(i) - cx) < reach) p.pull = 1.2; });
  }

  energy(x, y, r, amount) {
    const reach = Math.max(r, 1);
    const N = this.bps.length;
    for (let i = 0; i < N; i++) {
      if (Math.abs(xOf(i) - x) > reach) continue;
      const p = this.bps[i], q = this.bps[i + 1];
      if (amount > 0 && q && this.rng.next() < amount * 3) {
        // UV-B joins adjacent thymines on the same strand (cyclobutane pyrimidine dimer).
        if (p.t === 'T' && q.t === 'T' && !this.bps[i - 1]?.dt) p.dt = true;
        else if (p.b === 'T' && q.b === 'T' && !this.bps[i - 1]?.db) p.db = true;
      } else if (amount < 0 && this.rng.next() < -amount * 5) {
        p.dt = false; p.db = false;
      }
    }
  }

  codonInfo(i) {
    const f = this.features;
    if (!f || i < f.cds) return null;
    const k = Math.floor((i - f.cds) / 3);
    const s = f.cds + 3 * k;
    if (s + 3 > this.bps.length) return null;
    const codon = this.bps.slice(s, s + 3).map((p) => p.t).join('');
    const aa = translateCodon(codon);
    return `codon ${k + 1}: ${codon} → ${AA_NAMES[aa] ?? '?'}${aa !== '*' && aa !== '?' ? ` (${aa})` : ''}`;
  }

  describe(e) {
    const baseOpts = BASES.map((b) => ({ value: b, label: b }));
    if (e.kind === 'bp') {
      const i = this.bps.indexOf(e);
      const salt = 16.6 * Math.log10(this.params.salt / 1000);
      const match = PAIR[e.t] === e.b;
      const fields = [
        { key: 't', label: 'Top strand base (5′→3′)', type: 'select', value: e.t, options: baseOpts },
        { key: 'b', label: 'Bottom strand base (mismatch allowed)', type: 'select', value: e.b, options: baseOpts },
        { key: 'bonds', label: 'Hydrogen bonds', type: 'readonly', value: match ? (e.t === 'G' || e.t === 'C' ? 3 : 2) : 'mismatch' },
        { key: 'state', label: 'State', type: 'readonly', value: this.rep && i < this.rep.fork ? 'copied (two daughter helices)' : e.c ? 'paired' : 'melted (open)' },
        { key: 'tm', label: 'Local melting point (°C)', type: 'readonly', value: fmt(this.localTm(e, salt) - 273.15) },
        { key: 'damage', label: 'UV damage', type: 'readonly', value: e.dt ? 'thymine dimer, top strand' : e.db ? 'thymine dimer, bottom strand' : 'none' },
      ];
      const codon = this.codonInfo(i);
      if (codon) fields.push({ key: 'codon', label: 'Codon', type: 'readonly', value: codon });
      fields.push(
        { key: 'pull', label: 'Pull this pair apart', type: 'action' },
        { key: 'del', label: 'Delete this base pair', type: 'action' },
      );
      return { title: `Base pair ${i + 1}: ${e.t}–${e.b}`, fields };
    }
    if (e.kind === 'rnap') {
      return { title: 'RNA polymerase', fields: [
        { key: 'state', label: 'State', type: 'readonly', value: e.state === 'binding' ? 'opening the promoter' : e.stall > 0 ? 'stalled at a thymine dimer' : 'transcribing' },
        { key: 'pos', label: 'Position (bp)', type: 'readonly', value: Math.floor(e.pos) + 1 },
        { key: 'strength', label: 'Promoter strength', type: 'readonly', value: fmt(this.promoterStrength()) },
        { key: 'release', label: 'Knock it off the DNA', type: 'action' },
      ] };
    }
    if (e.kind === 'ribosome') {
      const m = this.mrnas.find((q) => q.id === e.mrna);
      const codon = m ? m.seq.slice(e.pos, e.pos + 3) : '';
      return { title: 'Ribosome', fields: [
        { key: 'state', label: 'State', type: 'readonly', value: e.state === 'scanning' ? 'looking for the start codon' : 'translating' },
        { key: 'codon', label: 'Reading codon', type: 'readonly', value: codon.length === 3 ? `${codon} → ${AA_NAMES[translateCodon(codon)] ?? '?'}` : '—' },
        { key: 'peptide', label: 'Protein so far', type: 'readonly', value: e.peptide || '—' },
      ] };
    }
    if (e.kind === 'mrna') {
      const start = this.findStart(e.seq);
      return { title: e.done ? 'Messenger RNA' : 'Messenger RNA (being made)', fields: [
        { key: 'seq', label: 'Sequence (5′→3′)', type: 'readonly', value: e.seq || '—' },
        { key: 'len', label: 'Length (nt)', type: 'readonly', value: e.seq.length },
        { key: 'start', label: 'Start codon (AUG) at', type: 'readonly', value: start >= 0 ? `nt ${start + 1}` : 'none yet' },
        { key: 'rbs', label: 'Ribosome binding site match', type: 'readonly', value: `${this.sdMatch(e.seq)[0]} / 6` },
        { key: 'ribosome', label: 'Load a ribosome', type: 'action' },
      ] };
    }
    const rep = this.rep;
    const labels = { helicase: 'Helicase (unwinds the DNA)', leadPol: 'DNA polymerase (leading strand)', lagPol: 'DNA polymerase (lagging strand)' };
    return { title: labels[e.kind], fields: [
      { key: 'fork', label: 'Fork position (bp)', type: 'readonly', value: rep ? rep.fork : 0 },
      { key: 'frags', label: 'Okazaki fragments started', type: 'readonly', value: rep ? rep.frag : 0 },
      { key: 'dntp', label: 'Free nucleotides (dNTP)', type: 'number', value: this.dntp, step: 50 },
    ] };
  }

  setProperty(e, key, value) {
    if (e.kind === 'bp') {
      if (key === 't' || key === 'b') this.mutate(e, value, key);
      else if (key === 'pull') e.pull = 1.5;
      else if (key === 'del') this.remove(e);
      return;
    }
    if (key === 'release' && e.kind === 'rnap') this.remove(e);
    else if (key === 'ribosome' && e.kind === 'mrna' && e.seq.length >= 20) this.newRibosome(e);
    else if (key === 'dntp') this.dntp = clamp(Math.round(Number(value) || 0), 0, 1e5);
  }

  // ---------- save / load ----------

  saveState() {
    const rep = this.rep && {
      ...pick(this.rep, ['fork', 'clock', 'lead', 'leadClock', 'leadStall', 'lag', 'lagFrag', 'lagClock', 'lagStall', 'frag', 'lastPrimer', 'done']),
      queue: this.rep.queue.map((q) => ({ ...q })), seal: this.rep.seal.map((s) => ({ ...s })), nicks: [...this.rep.nicks],
      parts: ['helicase', 'leadPol', 'lagPol'].map((k) => pick(this.rep[k], ['id', 'alive'])),
    };
    return {
      nextId: this.nextId, dntp: this.dntp, wildType: this.wildType,
      made: { ...this.made, counts: { ...this.made.counts } },
      features: this.features && { ...this.features },
      bps: this.bps.map((p) => pick(p, ['t', 'b', 'c', 'o', 'dt', 'db', 'nt', 'nb', 'ntR', 'nbR', 'ntF', 'pull'])),
      rep,
      rnaps: this.rnaps.map((r) => pick(r, ['id', 'start', 'end', 'pos', 'state', 'wait', 'mrna', 'clock', 'stall'])),
      mrnas: this.mrnas.map((m) => pick(m, ['id', 'seq', 'start', 'row', 'done'])),
      ribos: this.ribos.map((r) => pick(r, ['id', 'mrna', 'pos', 'state', 'peptide', 'clock'])),
    };
  }

  loadState(st) {
    const base = (b) => (BASES.includes(b) ? b : 'A');
    const nbase = (b) => (b === null || b === undefined ? null : ['A', 'T', 'G', 'C', 'U'].includes(b) ? b : 'A');
    this.bps = st.bps.map((p) => ({
      ...this.makeBp(base(p.t), base(p.b)),
      c: p.c ? 1 : 0, o: clamp(Number(p.o) || 0, 0, 1), dt: !!p.dt, db: !!p.db,
      nt: nbase(p.nt), nb: nbase(p.nb), ntR: !!p.ntR, nbR: !!p.nbR, ntF: Number(p.ntF) || 0, pull: Math.max(0, Number(p.pull) || 0),
    }));
    this.features = st.features ? { ...st.features } : null;
    this.dntp = Math.max(0, Number(st.dntp) || 0);
    this.wildType = String(st.wildType ?? '');
    this.made = { mrna: 0, proteins: 0, errors: 0, last: '', ...st.made, counts: { ...(st.made?.counts ?? {}) } };
    if (st.rep) {
      const r = st.rep;
      const [h, l, g] = r.parts;
      this.rep = {
        ...pick(r, ['fork', 'clock', 'lead', 'leadClock', 'leadStall', 'lag', 'lagFrag', 'lagClock', 'lagStall', 'frag', 'lastPrimer', 'done']),
        queue: r.queue.map((q) => ({ ...q })), seal: r.seal.map((s) => ({ ...s })), nicks: [...r.nicks],
        helicase: { kind: 'helicase', ...h }, leadPol: { kind: 'leadPol', ...l }, lagPol: { kind: 'lagPol', ...g },
      };
    } else this.rep = null;
    this.rnaps = st.rnaps.map((r) => ({ kind: 'rnap', ...r, state: r.state === 'binding' ? 'binding' : 'elongating', alive: true }));
    this.mrnas = st.mrnas.map((m) => ({ kind: 'mrna', ...m, seq: String(m.seq).replace(/[^AUGCN]/g, ''), alive: true }));
    this.ribos = st.ribos.map((r) => ({ kind: 'ribosome', ...r, state: r.state === 'scanning' ? 'scanning' : 'translating', alive: true }));
    this.nextId = Math.max(Number(st.nextId) || 1, ...[...this.rnaps, ...this.mrnas, ...this.ribos].map((o) => o.id + 1));
  }

  // ---------- statistics ----------

  gcPercent() {
    const n = this.bps.filter((p) => p.t === 'G' || p.t === 'C').length;
    return (100 * n) / this.bps.length;
  }

  predictedTm() {
    return 81.5 + 16.6 * Math.log10(this.params.salt / 1000) + 0.41 * this.gcPercent();
  }

  meltedFraction() {
    const from = this.rep ? this.rep.fork : 0;
    const rest = this.bps.slice(from);
    return rest.length ? rest.filter((p) => !p.c).length / rest.length : 0;
  }

  mismatches() {
    let n = 0;
    for (const p of this.bps) {
      if (PAIR[p.t] !== p.b) n++;
      if (p.nt && !p.ntR && p.nt !== PAIR[p.t]) n++;
      if (p.nb && !p.nbR && p.nb !== PAIR[p.b]) n++;
    }
    return n;
  }

  effect(p) {
    const wt = this.wildType;
    if (!p || !wt) return '—';
    if (p === wt) return 'same as wild type';
    if (p.length === wt.length) {
      const d = [...p].map((a, k) => (a !== wt[k] ? k : -1)).filter((k) => k >= 0);
      return d.length === 1 ? `missense: ${wt[d[0]]}${d[0] + 1}${p[d[0]]} (${AA_NAMES[wt[d[0]]]} → ${AA_NAMES[p[d[0]]]})` : `${d.length} amino acids changed`;
    }
    if (p.length < wt.length && wt.startsWith(p)) return `nonsense: stops after ${p.length} amino acids`;
    let k = 0;
    while (k < p.length && p[k] === wt[k]) k++;
    return `changed from amino acid ${k + 1} on (frameshift?)`;
  }

  status() {
    const rep = this.rep;
    if (rep) return rep.done ? 'replication complete' : this.dntp < 1 ? 'out of nucleotides' : !rep.helicase.alive ? 'fork stalled (no helicase)' : 'replicating';
    if (this.rnaps.some((r) => r.stall > 0)) return 'transcription blocked by UV damage';
    const m = this.meltedFraction();
    if (m > 0.9) return 'melted (single strands)';
    if (m > 0.1) return 'partly melted';
    if (this.features) return this.rnaps.length ? 'transcribing' : 'gene idle';
    return 'double helix';
  }

  stats() {
    const rep = this.rep, N = this.bps.length;
    const s = [
      { key: 'status', label: 'Status', value: this.status() },
      { key: 'length', label: 'Length (bp)', value: N },
      { key: 'gc', label: 'G–C content (%)', value: this.gcPercent() },
      { key: 'tm', label: 'Predicted melting point (°C)', value: this.predictedTm() },
      { key: 'melted', label: 'Melted base pairs (%)', value: 100 * this.meltedFraction() },
      { key: 'mismatches', label: 'Mismatched pairs', value: this.mismatches() },
      { key: 'dimers', label: 'Thymine dimers (UV damage)', value: this.bps.filter((p) => p.dt || p.db).length },
    ];
    if (rep) {
      s.push(
        { key: 'replicated', label: 'Copied (%)', value: (100 * this.bps.filter((p) => p.nt && p.nb).length) / N },
        { key: 'nicks', label: 'Unsealed Okazaki fragments', value: rep.nicks.length },
        { key: 'dntp', label: 'Free nucleotides (dNTP)', value: this.dntp },
        { key: 'errors', label: 'Copying errors made', value: this.made.errors },
      );
    }
    s.push(
      { key: 'mrna', label: 'mRNA made', value: this.made.mrna },
      { key: 'proteins', label: 'Proteins made', value: this.made.proteins },
    );
    if (this.features) {
      s.push(
        { key: 'promoter', label: 'Promoter strength (vs. consensus)', value: this.promoterStrength() },
        { key: 'protein', label: 'Last protein', value: this.made.last || '—' },
        { key: 'wildType', label: 'Wild-type protein', value: this.wildType || '—' },
        { key: 'effect', label: 'Effect of mutations', value: this.effect(this.made.last) },
      );
    }
    return s;
  }

  // ---------- drawing ----------

  render(ctx, view) {
    const s = view.scale, N = this.bps.length, bp = this.bps, rep = this.rep;
    const twist = this.params.view === 'helix';
    const f = rep ? rep.fork : 0;
    const letters = s * RISE >= 9;
    const font = `${Math.max(8, Math.min(14, s * RISE * 0.8)) | 0}px ui-monospace, monospace`;
    // Strand positions for every pair.
    const P = bp.map((p, i) => {
      if (i < f) {
        const k = smooth((f - i) / 4);
        const y1 = -HALF - 2.4 * k, y2 = HALF + 2.4 * k;
        return { x: xOf(i), y1, y2, n1: y1 + 2 * HALF * k, n2: y2 - 2 * HALF * k, rep: true };
      }
      const phase = Math.cos((TAU * i) / PER_TURN);
      const hf = twist ? phase : 1;
      const a = HALF * (hf + (1 - hf) * p.o) + 1.2 * p.o;
      return { x: xOf(i), y1: -a, y2: a, rep: false, depth: twist ? Math.abs(Math.sin((TAU * i) / PER_TURN)) : 1 };
    });
    const sc = (x, y) => view.toScreen(x, y);
    const rungW = Math.max(1.5, RISE * s * 0.62);
    ctx.lineCap = 'butt';
    const rung = (x, ya, yb, ba, bb, alpha, bad) => {
      const [sx, sa] = sc(x, ya), [, sb] = sc(x, yb), mid = (sa + sb) / 2;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = rungW;
      ctx.strokeStyle = COLORS[ba] ?? '#999'; ctx.beginPath(); ctx.moveTo(sx, sa); ctx.lineTo(sx, mid); ctx.stroke();
      ctx.strokeStyle = COLORS[bb] ?? '#999'; ctx.beginPath(); ctx.moveTo(sx, mid); ctx.lineTo(sx, sb); ctx.stroke();
      if (bad) {
        ctx.strokeStyle = '#ff3355'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, mid, Math.max(4, rungW), 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    const label = (x, y, b, color = '#0b0f1a') => {
      if (!letters || !b) return;
      const [sx, sy] = sc(x, y);
      ctx.fillStyle = color; ctx.fillText(b, sx, sy);
    };
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Rungs (base pairs).
    for (let i = 0; i < N; i++) {
      const p = bp[i], q = P[i];
      if (q.rep) {
        if (p.nt) rung(q.x, q.y1, q.n1, p.t, p.nt, 1, !p.ntR && p.nt !== PAIR[p.t]);
        else rung(q.x, q.y1, q.y1 + 0.45, p.t, p.t, 1, false);
        if (p.nb) rung(q.x, q.n2, q.y2, p.nb, p.b, 1, !p.nbR && p.nb !== PAIR[p.b]);
        else rung(q.x, q.y2 - 0.45, q.y2, p.b, p.b, 1, false);
      } else if (p.o < 0.5) {
        rung(q.x, q.y1, q.y2, p.t, p.b, 0.45 + 0.55 * q.depth, PAIR[p.t] !== p.b);
      } else {
        rung(q.x, q.y1, q.y1 + 0.45, p.t, p.t, 1, false);
        rung(q.x, q.y2 - 0.45, q.y2, p.b, p.b, 1, false);
      }
    }
    // Base letters (ladder view only).
    if (!twist || f > 0) {
      for (let i = 0; i < N; i++) {
        const p = bp[i], q = P[i];
        if (twist && !q.rep) continue;
        label(q.x, q.y1 + 0.28, p.t);
        label(q.x, q.y2 - 0.28, p.b);
        if (q.rep) { label(q.x, q.n1 - 0.28, p.nt); label(q.x, q.n2 + 0.28, p.nb); }
      }
    }
    // Sugar–phosphate backbones.
    const line = (key, color, width, from = 0, to = N) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      for (let i = from; i < to; i++) { const [x, y] = sc(P[i].x, P[i][key]); if (i === from) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    };
    const bw = Math.max(2, 0.22 * s);
    line('y1', '#c9d6ff', bw);
    line('y2', '#c9d6ff', bw);
    if (rep) {
      // New strands: leading (continuous) and lagging (Okazaki fragments, nicks shown as gaps).
      const runs = (key, rnaKey, fragKey, y) => {
        let a = -1;
        const flush = (b) => {
          if (a < 0) return;
          const frag = fragKey ? bp[a].ntF : 0;
          line(y, fragKey ? (frag % 2 ? '#7ff0c8' : '#4fc3a1') : '#7ff0c8', bw, a, b);
          a = -1;
        };
        for (let i = 0; i < Math.min(f, N); i++) {
          const has = bp[i][key] !== null;
          const brk = a >= 0 && fragKey && (bp[i].ntF !== bp[a].ntF || rep.nicks.includes(i - 1));
          if (!has || brk) flush(i);
          if (has && a < 0) a = i;
        }
        flush(Math.min(f, N));
        // RNA primers.
        ctx.strokeStyle = COLORS.U; ctx.lineWidth = bw * 1.6;
        for (let i = 0; i < Math.min(f, N); i++) {
          if (!bp[i][rnaKey]) continue;
          const [x0, yy] = sc(P[i].x - RISE / 2, P[i][y]), [x1] = sc(P[i].x + RISE / 2, P[i][y]);
          ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke();
        }
      };
      runs('nb', 'nbR', null, 'n2');
      runs('nt', 'ntR', 'ntF', 'n1');
    }
    // Strand ends.
    if (N) {
      ctx.font = '11px system-ui'; ctx.fillStyle = 'rgba(220,230,255,0.75)';
      const [lx, ly1] = sc(P[0].x - 0.5, P[0].y1), [, ly2] = sc(P[0].x - 0.5, P[0].y2);
      const [rx, ry1] = sc(P[N - 1].x + 0.5, P[N - 1].y1), [, ry2] = sc(P[N - 1].x + 0.5, P[N - 1].y2);
      ctx.fillText('5′', lx, ly1); ctx.fillText('3′', lx, ly2); ctx.fillText('3′', rx, ry1); ctx.fillText('5′', rx, ry2);
    }
    // UV damage.
    ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = 3;
    for (let i = 0; i < N - 1; i++) {
      for (const [flag, key] of [['dt', 'y1'], ['db', 'y2']]) {
        if (!bp[i][flag]) continue;
        const [x0, y0] = sc(P[i].x, P[i][key]), [x1, y1] = sc(P[i + 1].x, P[i + 1][key]);
        const off = key === 'y1' ? -6 : 6;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + off); ctx.lineTo(x1, y1 + off); ctx.lineTo(x1, y1); ctx.stroke();
      }
    }
    if (this.features) this.renderGene(ctx, view);
    if (rep) this.renderFork(ctx, view, P);
    this.renderLegend(ctx);
  }

  renderFork(ctx, view, P) {
    const rep = this.rep, s = view.scale, N = this.bps.length;
    ctx.font = '11px system-ui';
    const blob = (x, y, r, color, text, below) => {
      const [sx, sy] = view.toScreen(x, y);
      ctx.fillStyle = color; ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.arc(sx, sy, r * s, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#e8ecff'; ctx.fillText(text, sx, below ? sy + r * s + 9 : sy - r * s - 7);
    };
    if (rep.fork < N && rep.helicase.alive) {
      const [hx, hy] = view.toScreen(xOf(rep.fork), 0);
      ctx.strokeStyle = '#c58cff'; ctx.lineWidth = Math.max(2, 0.3 * s);
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) { const a = (k / 6) * TAU + Math.PI / 6; const px = hx + 1.1 * s * Math.cos(a), py = hy + 1.1 * s * Math.sin(a); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.stroke();
      ctx.fillStyle = '#e8ecff'; ctx.textAlign = 'left'; ctx.fillText('helicase', hx + 1.1 * s + 4, hy); ctx.textAlign = 'center';
    }
    if (rep.lead < N && rep.lead > 0) blob(xOf(rep.lead), P[Math.min(rep.lead, N - 1)].n2 ?? 1.5, 0.8, '#3fd0c9', 'DNA polymerase (leading)', true);
    if (rep.lag >= 0) blob(xOf(rep.lag), P[rep.lag].n1 ?? -1.5, 0.8, '#3fd0c9', 'DNA polymerase (lagging)');
    if (!rep.done && rep.fork < N) blob(xOf(Math.max(0, rep.fork - 1)), -1.9, 0.45, '#ff9f6a', 'primase');
    for (const n of rep.nicks) {
      const [x, y] = view.toScreen(xOf(n + 0.5), P[n].n1 ?? -1);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
    }
  }

  renderGene(ctx, view) {
    const f = this.features, s = view.scale, N = this.bps.length;
    const y = HALF + 2.1;
    ctx.font = '11px system-ui'; ctx.textBaseline = 'middle';
    const bar = (a, n, color, text) => {
      if (a >= N) return;
      const [x0, sy] = view.toScreen(xOf(a) - RISE / 2, y), [x1] = view.toScreen(xOf(Math.min(N, a + n) - 1) + RISE / 2, y);
      ctx.fillStyle = color; ctx.fillRect(x0, sy - 3, x1 - x0, 6);
      ctx.fillStyle = 'rgba(230,236,255,0.85)'; ctx.fillText(text, (x0 + x1) / 2, sy + 12);
    };
    bar(f.m35, 6, '#b06cff', '−35');
    bar(f.m10, 6, '#b06cff', '−10');
    bar(f.sd, 6, '#ffd34d', 'ribosome binding site');
    bar(f.cds, 3, '#5ee05e', 'start');
    bar(f.cds + 3, Math.max(0, f.stop - f.cds - 3), 'rgba(94,224,94,0.35)', 'β-globin codons 2–10');
    bar(f.stop, 3, '#ff5c6c', 'stop');
    bar(f.term, f.termLen, '#6aa8ff', 'terminator');
    // Transcription start arrow.
    const [ax, ay] = view.toScreen(xOf(f.tss), HALF + 1.2);
    ctx.strokeStyle = '#e8ecff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ax, ay + 10); ctx.lineTo(ax, ay); ctx.lineTo(ax + 18, ay); ctx.lineTo(ax + 13, ay - 4); ctx.moveTo(ax + 18, ay); ctx.lineTo(ax + 13, ay + 4); ctx.stroke();
    // RNA polymerases.
    for (const r of this.rnaps) {
      const [px, py] = view.toScreen(...this.entityPos(r));
      ctx.fillStyle = r.stall > 0 ? 'rgba(255,90,120,0.4)' : 'rgba(197,140,255,0.35)';
      ctx.beginPath(); ctx.ellipse(px, py, 2.2 * s, 2 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8ecff'; ctx.textAlign = 'center';
      ctx.fillText(r.stall > 0 ? 'RNA polymerase (stalled)' : 'RNA polymerase', px, py + 2 * s + 10);
      const m = this.mrnas.find((q) => q.id === r.mrna);
      if (m && m.seq.length) {
        const [ex, ey] = view.toScreen(xOf(m.start + m.seq.length - 1), rowY(m.row));
        ctx.strokeStyle = 'rgba(255,159,106,0.7)'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(px, py - 1.2 * s); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    // mRNAs, with codons boxed from the start codon.
    const letters = s * RISE >= 9;
    ctx.font = `${Math.max(8, Math.min(14, s * RISE * 0.8)) | 0}px ui-monospace, monospace`;
    for (const m of this.mrnas) {
      const yy = rowY(m.row);
      const start = this.findStart(m.seq);
      for (let k = 0; k < m.seq.length; k++) {
        const [x, sy] = view.toScreen(xOf(m.start + k), yy);
        if (start >= 0 && k >= start) {
          const codon = Math.floor((k - start) / 3);
          ctx.fillStyle = codon % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.12)';
          ctx.fillRect(x - (RISE * s) / 2, sy - 0.45 * s, RISE * s, 0.9 * s);
        }
        ctx.fillStyle = COLORS[m.seq[k]] ?? '#888';
        ctx.fillRect(x - (RISE * s) * 0.3, sy - 0.3 * s, RISE * s * 0.6, 0.6 * s);
        if (letters) { ctx.fillStyle = '#0b0f1a'; ctx.fillText(m.seq[k], x, sy); }
      }
      const [x0, sy] = view.toScreen(xOf(m.start) - 0.4, yy);
      ctx.fillStyle = 'rgba(255,159,106,0.9)'; ctx.font = '11px system-ui'; ctx.textAlign = 'right';
      ctx.fillText('mRNA 5′', x0, sy); ctx.textAlign = 'center';
      ctx.font = `${Math.max(8, Math.min(14, s * RISE * 0.8)) | 0}px ui-monospace, monospace`;
    }
    // Ribosomes and their growing proteins.
    for (const r of this.ribos) {
      const pos = this.riboPos(r);
      if (!pos) continue;
      const [px, py] = view.toScreen(pos[0], pos[1]);
      ctx.fillStyle = 'rgba(120,200,255,0.45)';
      ctx.beginPath(); ctx.ellipse(px, py - 0.55 * s, 1.1 * s, 0.75 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(120,200,255,0.3)';
      ctx.beginPath(); ctx.ellipse(px, py + 0.45 * s, 0.9 * s, 0.45 * s, 0, 0, TAU); ctx.fill();
      const pep = r.peptide;
      for (let k = 0; k < pep.length; k++) {
        const back = pep.length - k;
        const bx = px - back * 0.5 * s, by = py - 1.35 * s - 0.15 * s * Math.sin(back * 1.3);
        ctx.fillStyle = '#ffe28a';
        ctx.beginPath(); ctx.arc(bx, by, Math.max(3, 0.22 * s), 0, TAU); ctx.fill();
        if (s * 0.22 >= 6) { ctx.fillStyle = '#0b0f1a'; ctx.fillText(pep[k], bx, by); }
      }
    }
  }

  renderLegend(ctx) {
    const x0 = 4, y0 = 4;
    ctx.font = '11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const items = [['A', 'adenine'], ['T', 'thymine'], ['G', 'guanine'], ['C', 'cytosine'], ['U', 'uracil (RNA)']];
    let y = y0 + 14;
    for (const [b, name] of items) {
      ctx.fillStyle = COLORS[b]; ctx.fillRect(x0 + 6, y - 9, 10, 10);
      ctx.fillStyle = 'rgba(220,230,255,0.8)'; ctx.fillText(`${b} ${name}`, x0 + 21, y);
      y += 15;
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  }
}
