// Arcade progress: XP, levels and badges for exploring simulations.
// Storage is injected (localStorage in the browser, a Map-like stub in tests).

const KEY = 'simulations-arcade-v1';

export const XP = { visit: 50, scenario: 20, param: 5 };
export const LEVEL_XP = 250;

export const BADGES = [
  { id: 'first', label: 'First Run', hint: 'Play any simulation', test: (s) => s.visited.length >= 1 },
  { id: 'explorer', label: 'Explorer', hint: 'Play 5 different simulations', test: (s) => s.visited.length >= 5 },
  { id: 'tinkerer', label: 'Tinkerer', hint: 'Change 10 parameters', test: (s) => s.params >= 10 },
  { id: 'hopper', label: 'Scenario Hopper', hint: 'Try 10 different scenarios', test: (s) => s.scenarios.length >= 10 },
  { id: 'scientist', label: 'Mad Scientist', hint: 'Change 50 parameters', test: (s) => s.params >= 50 },
];

export class Progress {
  constructor(storage = null, total = 0) {
    this.storage = storage;
    this.total = total; // number of simulations, for "visit all"
    this.state = { xp: 0, visited: [], scenarios: [], params: 0, badges: [] };
    try {
      const raw = storage?.getItem(KEY);
      if (raw) this.state = { ...this.state, ...sanitize(JSON.parse(raw)) };
    } catch { /* corrupt or unavailable storage: start fresh */ }
  }

  get level() {
    return 1 + Math.floor(this.state.xp / LEVEL_XP);
  }

  /** XP gained inside the current level, 0…LEVEL_XP. */
  get levelXp() {
    return this.state.xp % LEVEL_XP;
  }

  get badges() {
    const all = [...BADGES];
    if (this.total) all.push({ id: 'all', label: 'Completionist', hint: `Play all ${this.total} simulations`, test: (s) => s.visited.length >= this.total });
    return all.map((b) => ({ ...b, earned: this.state.badges.includes(b.id) }));
  }

  /** Record an event; returns newly earned badges. */
  record(kind, id = '') {
    const s = this.state;
    if (kind === 'visit' && !s.visited.includes(id)) {
      s.visited.push(id);
      s.xp += XP.visit;
    } else if (kind === 'scenario' && !s.scenarios.includes(id)) {
      s.scenarios.push(id);
      s.xp += XP.scenario;
    } else if (kind === 'param') {
      s.params += 1;
      s.xp += XP.param;
    }
    const earned = this.badges.filter((b) => !b.earned && b.test(s));
    for (const b of earned) s.badges.push(b.id);
    this.save();
    return earned;
  }

  save() {
    try { this.storage?.setItem(KEY, JSON.stringify(this.state)); } catch { /* quota or privacy mode */ }
  }
}

function sanitize(raw) {
  const strings = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 500) : []);
  const num = (n) => (Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
  return { xp: num(raw?.xp), visited: strings(raw?.visited), scenarios: strings(raw?.scenarios), params: num(raw?.params), badges: strings(raw?.badges) };
}
