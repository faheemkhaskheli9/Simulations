// The Simulation Arcade: a first-person 3D hall with one booth per simulation.
// Walk up to a booth (or pick one from the menu) to play it in a game console
// with scenario buttons and a control for every parameter.
import { Renderer } from '../../world/engine/renderer.js';
import { mat4, v3 } from '../../world/engine/math3d.js';
import { View } from '../../ui/view.js';
import { fmt } from '../../core/math.js';
import { buildHash, diffParams } from '../../ui/persistence.js';
import {
  layoutBooths, createPlayer, movePlayer, targetBooth, viewDir, yawTowards,
  EYE_HEIGHT, HALL_RADIUS,
} from '../hall.js';
import { Progress, LEVEL_XP } from '../progress.js';

const SCREEN_PX = 512;
const BOOTH_HZ = 8; // live booth screens redraw this often
const LIVE_BOOTHS = 3; // nearest booths keep running in the hall
const SPEEDS = [0.125, 0.25, 0.5, 1, 2, 4, 8];

function el(tag, props = {}, ...children) {
  const n = Object.assign(document.createElement(tag), props);
  for (const c of children) if (c != null) n.append(c);
  return n;
}

const rgb = (c, k = 1) => `rgb(${c.map((x) => Math.round(Math.min(1, x * k) * 255)).join(',')})`;

function textCanvas(text, { w = 1024, h = 160, color = '#fff', glow = '#5b9dff', size = 84, bg = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.font = `800 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let s = size;
  while (g.measureText(text).width > w * 0.92 && s > 20) {
    s -= 4;
    g.font = `800 ${s}px system-ui, sans-serif`;
  }
  g.shadowColor = glow;
  g.shadowBlur = 24;
  g.fillStyle = color;
  g.fillText(text, w / 2, h / 2);
  return c;
}

function floorCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(1024, 1024, 60, 1024, 1024, 1024);
  grad.addColorStop(0, '#1a2146');
  grad.addColorStop(1, '#070912');
  g.fillStyle = grad;
  g.fillRect(0, 0, 2048, 2048);
  g.strokeStyle = 'rgba(91,157,255,0.22)';
  g.lineWidth = 2;
  const step = 2048 / 30; // 2 m squares on a 60 m floor
  for (let i = 0; i <= 30; i++) {
    g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, 2048); g.stroke();
    g.beginPath(); g.moveTo(0, i * step); g.lineTo(2048, i * step); g.stroke();
  }
  g.strokeStyle = 'rgba(255,120,220,0.5)';
  g.lineWidth = 6;
  for (const r of [3.2, 11, 17 + 3.2]) {
    g.beginPath(); g.arc(1024, 1024, (r / 60) * 2048, 0, Math.PI * 2); g.stroke();
  }
  return c;
}

export class ArcadeStage {
  constructor(app) {
    this.app = app;
    this.visible = false;
    this.booths = layoutBooths(app.simulations);
    this.player = createPlayer();
    this.sims = new Map(); // booth id -> simulation instance
    this.keys = new Set();
    this.time = 0;
    this.progress = new Progress(safeStorage(), this.booths.length);
    this.playing = null; // { booth, sim, view, ... } while a console is open
    this.speed = 1;
    this.running = true;
    this.buildDom();
    this.renderer = new Renderer(this.canvas);
    this.screens = new Map(); // booth id -> { canvas, version, last, view }
    this.staticTextures = false;
    this.bindInput();
    window.addEventListener('resize', () => this.visible && this.resize());
  }

  // ---------- DOM ----------

  buildDom() {
    this.root = el('section', { id: 'arcade', hidden: true });
    this.root.setAttribute('role', 'region');
    this.root.setAttribute('aria-label', 'Simulation Arcade');
    this.canvas = el('canvas', { id: 'arcade-gl', tabIndex: 0 });
    this.crosshair = el('div', { className: 'arcade-crosshair' });
    this.prompt = el('div', { className: 'arcade-prompt', hidden: true });
    this.toastBox = el('div', { className: 'arcade-toasts', role: 'status' });
    this.levelLabel = el('b');
    this.xpBar = el('i');
    const xp = el('div', { className: 'arcade-xp', title: 'Experience: play simulations, try scenarios and change parameters' },
      this.levelLabel, el('span', { className: 'arcade-xpbar' }, this.xpBar));
    const menuBtn = el('button', { id: 'arcade-menu-btn', textContent: '☰ Simulations', title: 'Pick any simulation [Tab]' });
    menuBtn.addEventListener('click', () => this.openMenu());
    const badgeBtn = el('button', { id: 'arcade-badges-btn', textContent: '🏅 Badges' });
    badgeBtn.addEventListener('click', () => this.openBadges());
    const exit = el('button', { id: 'arcade-exit', textContent: '✕ Exit arcade', title: 'Back to the sandbox' });
    exit.addEventListener('click', () => this.exit());
    this.hud = el('div', { className: 'arcade-hud' },
      el('div', { className: 'arcade-title' }, el('strong', { textContent: '🎮 Simulation Arcade' }), xp),
      el('div', { className: 'arcade-actions' }, menuBtn, badgeBtn, exit));
    this.help = el('div', { className: 'arcade-help', textContent: 'WASD / arrows: walk · Shift: run · Drag or click to look · E: play the booth in front · Tab: all simulations' });

    // Menu of every simulation.
    this.menu = el('div', { className: 'arcade-menu', hidden: true });
    const grid = el('div', { className: 'arcade-grid' });
    for (const b of this.booths) {
      const card = el('button', { className: 'arcade-card' },
        el('span', { className: 'arcade-chip', textContent: b.category }),
        el('strong', { textContent: b.title }),
        el('small', { textContent: b.Sim.meta.description ?? '' }));
      card.dataset.sim = b.id;
      card.style.setProperty('--c', rgb(b.color));
      card.addEventListener('click', () => { this.closeMenu(); this.play(b); });
      grid.append(card);
    }
    const close = el('button', { className: 'arcade-close', textContent: '✕' });
    close.addEventListener('click', () => this.closeMenu());
    this.menuTitle = el('h2', { textContent: 'Choose a simulation' });
    this.menuBody = el('div');
    this.menuBody.append(grid);
    this.grid = grid;
    this.menu.append(el('div', { className: 'arcade-menu-card' }, close, this.menuTitle, this.menuBody));

    // The play console.
    this.playRoot = el('div', { id: 'arcade-play', hidden: true });
    this.screen = el('canvas', { id: 'arcade-screen' });
    this.console = el('aside', { className: 'arcade-console' });
    this.playRoot.append(this.console, el('div', { className: 'arcade-screen-wrap' }, this.screen));

    this.root.append(this.canvas, this.hud, this.crosshair, this.prompt, this.help, this.menu, this.playRoot, this.toastBox);
    document.body.append(this.root);
    this.updateXp();
  }

  updateXp() {
    this.levelLabel.textContent = `Lv ${this.progress.level}`;
    this.xpBar.style.width = `${(this.progress.levelXp / LEVEL_XP) * 100}%`;
    this.levelLabel.parentElement.title = `${this.progress.state.xp} XP · ${this.progress.state.visited.length}/${this.booths.length} simulations played`;
    for (const card of this.grid?.children ?? []) card.classList.toggle('done', this.progress.state.visited.includes(card.dataset.sim));
  }

  toast(text, kind = '') {
    const t = el('div', { className: `arcade-toast ${kind}`, textContent: text });
    this.toastBox.append(t);
    setTimeout(() => t.remove(), 3200);
  }

  record(kind, id) {
    const before = this.progress.state.xp;
    const earned = this.progress.record(kind, id);
    const gained = this.progress.state.xp - before;
    if (gained >= 20) this.toast(`+${gained} XP`);
    for (const b of earned) this.toast(`🏅 Badge unlocked: ${b.label}`, 'badge');
    this.updateXp();
  }

  openMenu() {
    this.menuTitle.textContent = 'Choose a simulation';
    this.menuBody.replaceChildren(this.grid);
    this.updateXp();
    this.menu.hidden = false;
    this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.grid.querySelector('button')?.focus();
  }

  openBadges() {
    this.menuTitle.textContent = `Badges · Level ${this.progress.level} · ${this.progress.state.xp} XP`;
    const list = el('ul', { className: 'arcade-badges' });
    for (const b of this.progress.badges) {
      list.append(el('li', { className: b.earned ? 'earned' : '' }, el('b', { textContent: `${b.earned ? '🏅' : '🔒'} ${b.label}` }), el('span', { textContent: b.hint })));
    }
    this.menuBody.replaceChildren(list);
    this.menu.hidden = false;
    this.keys.clear();
  }

  closeMenu() {
    this.menu.hidden = true;
    if (!this.playing) this.canvas.focus();
  }

  // ---------- lifecycle ----------

  show(hash) {
    this.visible = true;
    this.root.hidden = false;
    const welcome = document.querySelector('#home-dialog');
    if (welcome?.open) welcome.close();
    this.resize();
    const [, simId = '', scenarioId = ''] = /^#arcade(?:\/([^/?#]*))?(?:\/([^?#]*))?/.exec(hash) ?? [];
    const booth = simId && this.booths.find((b) => b.id === decodeURIComponent(simId));
    if (booth) this.play(booth, decodeURIComponent(scenarioId));
    else if (this.playing) this.leave(false);
    else this.canvas.focus();
  }

  hide() {
    this.visible = false;
    this.root.hidden = true;
    this.keys.clear();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  exit() {
    location.hash = this.app.sim ? buildHash(this.app.sim.meta.id, this.app.sim.scenarioId) : '#gravity';
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.resize(window.innerWidth, window.innerHeight, dpr);
    if (this.playing) this.resizeScreen();
  }

  simFor(booth) {
    let sim = this.sims.get(booth.id);
    if (!sim) {
      sim = new booth.Sim();
      this.sims.set(booth.id, sim);
    }
    return sim;
  }

  // ---------- input ----------

  bindInput() {
    // Capture phase on window, so the sandbox's own shortcuts never see arcade keys.
    window.addEventListener('keydown', (e) => {
      if (!this.visible) return;
      const typing = e.target.closest?.('input[type=text], input[type=number], textarea, select');
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        if (!this.menu.hidden) this.closeMenu();
        else if (this.playing) this.leave();
        return;
      }
      if (typing) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        if (this.menu.hidden) this.openMenu(); else this.closeMenu();
        return;
      }
      if (!this.menu.hidden) return;
      if (this.playing) {
        if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); this.setRunning(!this.running); }
        else if (e.key === 'r' || e.key === 'R') this.loadScenario(this.playing.sim.scenarioId);
        return;
      }
      if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && this.target) {
        e.preventDefault();
        this.play(this.target);
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.code);
      if (e.shiftKey) this.keys.add('ShiftLeft');
    }, true);
    window.addEventListener('keyup', (e) => {
      if (!this.visible) return;
      this.keys.delete(e.code);
      if (!e.shiftKey) { this.keys.delete('ShiftLeft'); this.keys.delete('ShiftRight'); }
    }, true);
    window.addEventListener('blur', () => this.keys.clear());

    const c = this.canvas;
    let drag = null;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.focus();
      drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      c.setPointerCapture?.(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (document.pointerLockElement === c) {
        this.look(e.movementX, e.movementY);
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      this.look(dx * 1.2, dy * 1.2);
    });
    const up = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const click = drag.moved < 6;
      drag = null;
      if (!click || e.type === 'pointercancel') return;
      if (this.target) this.play(this.target);
      else if (e.pointerType === 'mouse' && document.pointerLockElement !== c) c.requestPointerLock?.()?.catch?.(() => {});
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);

    // The console screen: wheel zoom, drag pan, double-click to fit.
    const s = this.screen;
    let pan = null;
    s.addEventListener('wheel', (e) => {
      if (!this.playing) return;
      e.preventDefault();
      const r = s.getBoundingClientRect();
      this.playing.view.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    s.addEventListener('pointerdown', (e) => { pan = { x: e.clientX, y: e.clientY, id: e.pointerId }; s.setPointerCapture?.(e.pointerId); });
    s.addEventListener('pointermove', (e) => {
      if (!pan || pan.id !== e.pointerId || !this.playing) return;
      this.playing.view.pan(e.clientX - pan.x, e.clientY - pan.y);
      pan.x = e.clientX;
      pan.y = e.clientY;
    });
    s.addEventListener('pointerup', () => { pan = null; });
    s.addEventListener('dblclick', () => this.fitScreen());
  }

  look(dx, dy) {
    const p = this.player;
    p.yaw += dx * 0.0035;
    p.pitch = Math.max(-1.2, Math.min(1.2, p.pitch - dy * 0.0035));
  }

  inputVector() {
    const k = this.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const z = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    return { x, z, sprint: k.has('ShiftLeft') || k.has('ShiftRight') };
  }

  // ---------- play console ----------

  play(booth, scenarioId = '') {
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.keys.clear();
    this.menu.hidden = true;
    const sim = this.simFor(booth);
    // Stand in front of the booth, so leaving puts you back there.
    this.player.pos = [...booth.spot];
    this.player.yaw = yawTowards(booth.spot, booth.pos);
    this.player.pitch = -0.05;
    const view = new View();
    view.yUp = !!booth.Sim.meta.yUp;
    this.playing = { booth, sim, view, lastStats: 0 };
    this.running = true;
    this.playRoot.hidden = false;
    this.hud.classList.add('playing');
    this.help.hidden = true;
    this.crosshair.hidden = true;
    this.prompt.hidden = true;
    if (scenarioId && scenarioId !== sim.scenarioId && sim.scenarios.some((s) => s.id === scenarioId)) sim.loadScenario(scenarioId);
    this.buildConsole();
    this.resizeScreen();
    this.fitScreen();
    const hash = `#arcade/${encodeURIComponent(booth.id)}/${encodeURIComponent(sim.scenarioId)}`;
    if (location.hash !== hash) history.replaceState(null, '', hash);
    this.record('visit', booth.id);
    this.record('scenario', `${booth.id}/${sim.scenarioId}`);
  }

  leave(updateHash = true) {
    if (!this.playing) return;
    this.playing = null;
    this.playRoot.hidden = true;
    this.hud.classList.remove('playing');
    this.help.hidden = false;
    this.crosshair.hidden = false;
    if (updateHash && location.hash !== '#arcade') history.replaceState(null, '', '#arcade');
    this.canvas.focus();
  }

  setRunning(on) {
    this.running = on;
    if (this.playBtn) this.playBtn.textContent = on ? '❚❚ Pause' : '▶ Play';
  }

  loadScenario(id) {
    const { sim, booth } = this.playing;
    sim.loadScenario(id);
    this.buildConsole();
    this.fitScreen();
    history.replaceState(null, '', `#arcade/${encodeURIComponent(booth.id)}/${encodeURIComponent(id)}`);
    this.record('scenario', `${booth.id}/${id}`);
  }

  buildConsole() {
    const { booth, sim } = this.playing;
    const back = el('button', { className: 'arcade-back', id: 'arcade-back', textContent: '⟵ Back to the hall', title: 'Esc' });
    back.addEventListener('click', () => this.leave());
    const head = el('header', {},
      back,
      el('span', { className: 'arcade-chip', textContent: booth.category }),
      el('h2', { id: 'arcade-sim-title', textContent: booth.title }),
      el('p', { className: 'small muted', textContent: booth.Sim.meta.description ?? '' }));
    head.style.setProperty('--c', rgb(booth.color));

    const scen = el('div', { className: 'arcade-scenarios', id: 'arcade-scenarios' });
    for (const s of sim.scenarios) {
      const b = el('button', { textContent: s.label, className: s.id === sim.scenarioId ? 'on' : '' });
      b.dataset.scenario = s.id;
      b.addEventListener('click', () => this.loadScenario(s.id));
      scen.append(b);
    }

    this.playBtn = el('button', { id: 'arcade-play-btn' });
    this.playBtn.addEventListener('click', () => this.setRunning(!this.running));
    this.setRunning(this.running);
    const reset = el('button', { textContent: '↺ Reset', title: 'Reload the scenario [R]' });
    reset.addEventListener('click', () => this.loadScenario(sim.scenarioId));
    const random = el('button', { id: 'arcade-random', textContent: '🎲 Randomize', title: 'Give every parameter a random value' });
    random.addEventListener('click', () => this.randomize());
    const speedLabel = el('span', { textContent: `${this.speed}×` });
    const speed = el('input', { type: 'range', min: 0, max: SPEEDS.length - 1, step: 1, value: SPEEDS.indexOf(this.speed) });
    speed.setAttribute('aria-label', 'Speed');
    speed.addEventListener('input', () => {
      this.speed = SPEEDS[Number(speed.value)];
      speedLabel.textContent = `${this.speed}×`;
    });
    const controls = el('div', { className: 'arcade-controls' }, this.playBtn, reset, random,
      el('label', { className: 'arcade-speed' }, 'Speed ', speed, speedLabel));

    this.paramBox = el('div', { className: 'arcade-params', id: 'arcade-params' });
    this.buildParams();
    this.statsBox = el('dl', { className: 'arcade-stats', id: 'arcade-stats' });

    const lab = el('button', { className: 'link', textContent: '🔬 Open in the full lab (tools, charts, lessons)' });
    lab.addEventListener('click', () => this.openInLab());

    this.console.replaceChildren(head,
      el('h3', { textContent: 'Level select' }), scen,
      controls,
      el('h3', { textContent: 'Parameters' }), this.paramBox,
      el('h3', { textContent: 'Live readout' }), this.statsBox,
      lab);
    this.renderStats(true);
  }

  buildParams() {
    const { sim } = this.playing;
    this.paramInputs = [];
    this.paramBox.replaceChildren();
    for (const d of sim.paramDefs) {
      const name = el('span', { className: 'name', textContent: d.label });
      const value = el('span', { className: 'value' });
      let input;
      const row = el('label', { className: 'arcade-param' });
      row.dataset.key = d.key;
      if (d.type === 'checkbox') {
        input = el('input', { type: 'checkbox' });
        input.addEventListener('change', () => this.setParam(d, input.checked));
        row.classList.add('check');
        row.append(input, name);
      } else if (d.type === 'select') {
        input = el('select');
        for (const o of d.options) input.append(el('option', { value: o.value, textContent: o.label }));
        input.addEventListener('change', () => this.setParam(d, input.value));
        row.append(name, input);
      } else {
        input = el('input', { type: 'range', min: 0, max: 1000, step: 1 });
        input.addEventListener('input', () => this.setParam(d, sliderValue(d, Number(input.value)), false));
        input.addEventListener('change', () => this.record('param'));
        row.append(el('div', { className: 'head' }, name, value), input);
      }
      input.setAttribute('aria-label', d.label);
      this.paramInputs.push({ d, input, value });
      this.paramBox.append(row);
    }
    this.syncParams();
  }

  setParam(d, v, record = true) {
    try {
      this.playing.sim.setParam(d.key, v);
    } catch (err) {
      this.toast(err.message, 'error');
    }
    if (record) this.record('param');
    this.syncParams();
  }

  syncParams() {
    const { sim } = this.playing;
    for (const { d, input, value } of this.paramInputs) {
      const v = sim.params[d.key];
      if (d.type === 'checkbox') input.checked = !!v;
      else if (d.type === 'select') input.value = v;
      else {
        if (document.activeElement !== input) input.value = sliderPosition(d, v);
        value.textContent = fmt(v);
      }
    }
  }

  randomize() {
    const { sim } = this.playing;
    const rnd = Math.random;
    for (const d of sim.paramDefs) {
      let v;
      if (d.type === 'checkbox') v = rnd() < 0.5;
      else if (d.type === 'select') v = d.options[Math.floor(rnd() * d.options.length)].value;
      else if (Number.isFinite(d.min) && Number.isFinite(d.max)) v = sliderValue(d, Math.round(rnd() * 1000));
      else continue;
      // Keep "speed"-like parameters sane so the result stays watchable.
      if (/speed|rate|perSecond|maxStep|softening|substeps/i.test(d.key)) continue;
      try { sim.setParam(d.key, v); } catch { /* skip values a module refuses */ }
    }
    this.record('param');
    this.syncParams();
    this.toast('🎲 Parameters randomized');
  }

  renderStats(force = false) {
    const p = this.playing;
    const now = performance.now();
    if (!force && now - p.lastStats < 250) return;
    p.lastStats = now;
    let stats = [];
    try { stats = p.sim.stats(); } catch { /* a module mid-reset */ }
    const rows = [el('dt', { textContent: 'Time' }), el('dd', { textContent: p.sim.formatTime() })];
    for (const s of stats.slice(0, 10)) {
      rows.push(el('dt', { textContent: s.label }), el('dd', { textContent: typeof s.value === 'number' ? fmt(s.value) : String(s.value) }));
    }
    this.statsBox.replaceChildren(...rows);
  }

  openInLab() {
    const { booth, sim } = this.playing;
    const reference = new booth.Sim();
    if (reference.scenarioId !== sim.scenarioId) reference.loadScenario(sim.scenarioId);
    location.hash = buildHash(booth.id, sim.scenarioId, diffParams(sim.params, reference.params));
  }

  resizeScreen() {
    const r = this.screen.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    this.screen.width = Math.round(w * dpr);
    this.screen.height = Math.round(h * dpr);
    const v = this.playing.view;
    const old = { w: v.width, h: v.height };
    v.resize(w, h);
    if (old.w > 1 && old.h > 1) v.scale *= Math.min(w / old.w, h / old.h);
  }

  fitScreen() {
    if (!this.playing) return;
    this.playing.view.fit(this.playing.sim.bounds());
  }

  drawScreen() {
    const { sim, view } = this.playing;
    const ctx = this.screen.getContext('2d');
    const dpr = this.screen.width / Math.max(1, view.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = sim.background;
    ctx.fillRect(0, 0, view.width, view.height);
    sim.render(ctx, view, { selected: null, width: view.width, height: view.height });
  }

  // ---------- frame ----------

  frame(now, dt) {
    this.time += dt;
    if (this.playing) {
      const p = this.playing;
      if (this.running) {
        try { p.sim.step(dt * this.speed); } catch (err) { console.error(err); this.setRunning(false); }
      }
      this.drawScreen();
      this.renderStats();
      return;
    }
    const inp = this.inputVector();
    if (this.menu.hidden) movePlayer(this.player, inp, dt, this.booths, inp.sprint);
    // The nearest booths keep running so the hall feels alive.
    const near = [...this.booths].sort((a, b) => dist2(a.pos, this.player.pos) - dist2(b.pos, this.player.pos)).slice(0, LIVE_BOOTHS);
    for (const b of near) {
      const sim = this.simFor(b);
      try { sim.step(dt); } catch (err) { console.error(err); }
    }
    this.target = targetBooth(this.player, this.booths);
    if (this.target) {
      this.prompt.hidden = false;
      this.prompt.replaceChildren(el('kbd', { textContent: 'E' }), ` Play ${this.target.title}`);
    } else this.prompt.hidden = true;
    this.render3d(near);
  }

  /** Redraw a booth screen's texture from its simulation. */
  updateScreen(booth, live) {
    const r = this.renderer;
    let s = this.screens.get(booth.id);
    const sim = this.simFor(booth);
    if (!s) {
      const b = sim.bounds();
      const aspect = Math.min(0.75, Math.max(0.4, b.h / b.w));
      const canvas = document.createElement('canvas');
      canvas.width = SCREEN_PX;
      canvas.height = Math.round(SCREEN_PX * aspect);
      const view = new View();
      view.yUp = !!booth.Sim.meta.yUp;
      view.resize(canvas.width, canvas.height);
      view.fit(b, 0.02);
      s = { canvas, view, aspect, version: 0, last: -1 };
      this.screens.set(booth.id, s);
    }
    const due = s.version === 0 || (live && this.time - s.last >= 1 / BOOTH_HZ);
    if (!due && r.hasTexture(`booth:${booth.id}`)) return s;
    const ctx = s.canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = sim.background;
    ctx.fillRect(0, 0, s.canvas.width, s.canvas.height);
    try {
      sim.render(ctx, s.view, { selected: null, width: s.canvas.width, height: s.canvas.height });
    } catch (err) { console.error(err); }
    r.texture(`booth:${booth.id}`, s.canvas, ++s.version);
    s.last = this.time;
    return s;
  }

  ensureStatic() {
    const r = this.renderer;
    if (this.staticTextures && r.hasTexture('arcade:floor')) return;
    r.texture('arcade:floor', floorCanvas(), 1);
    r.texture('arcade:sign', textCanvas('SIMULATION ARCADE', { glow: '#ff6ad5', size: 92 }), 1);
    for (const b of this.booths) {
      r.texture(`booth-title:${b.id}`, textCanvas(b.title, { glow: rgb(b.color), size: 96 }), 1);
    }
    this.staticTextures = true;
  }

  render3d(live) {
    const r = this.renderer;
    if (r.lost) return;
    this.ensureStatic();
    const p = this.player;
    const eye = [p.pos[0], EYE_HEIGHT, p.pos[2]];
    const dir = viewDir(p.yaw, p.pitch);
    const rel = (q) => v3.sub(q, eye);
    r.begin([0.02, 0.025, 0.06]);
    r.layer(mat4.lookDir(dir, [0, 1, 0]), 0.05, 400, [0.3, 0.9, 0.35]);

    // Floor.
    r.mesh('quad', mat4.model([[1, 0, 0], [0, 1, 0], [0, 0, 1]], rel([0, 0, 0]), [HALL_RADIUS * 2, 1, HALL_RADIUS * 2]), { texture: 'arcade:floor', lit: 0 });

    // Hall wall: glowing rings, posts and a star dome.
    for (const [h, c] of [[0.02, [1, 0.42, 0.85, 0.9]], [4, [0.36, 0.62, 1, 0.6]], [8, [0.36, 0.62, 1, 0.25]]]) {
      const ring = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        ring.push(...rel([Math.cos(a) * HALL_RADIUS, h, Math.sin(a) * HALL_RADIUS]));
      }
      r.lines(Float32Array.from(ring), c);
    }
    const posts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, x = Math.cos(a) * HALL_RADIUS, z = Math.sin(a) * HALL_RADIUS;
      posts.push(...rel([x, 0, z]), ...rel([x, 8, z]));
    }
    r.lines(Float32Array.from(posts), [0.36, 0.62, 1, 0.35], false);
    if (!this.stars) {
      this.stars = new Float32Array(600 * 8);
      for (let i = 0; i < 600; i++) {
        const a = Math.random() * Math.PI * 2, e = 0.1 + Math.random() * 1.4, d = 180;
        this.stars.set([Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d, 1 + Math.random() * 2, 0.8, 0.85, 1, 0.4 + Math.random() * 0.6], i * 8);
      }
    }
    const stars = Float32Array.from(this.stars);
    for (let i = 0; i < 600; i++) { stars[i * 8] -= eye[0]; stars[i * 8 + 1] -= eye[1]; stars[i * 8 + 2] -= eye[2]; }
    r.points(stars, 600, true);

    // Central pillar with the arcade sign and orbiting "planets".
    r.mesh('box', mat4.model([[1, 0, 0], [0, 1, 0], [0, 0, 1]], rel([0, 3, 0]), [3, 6, 3]), { color: [0.12, 0.14, 0.26, 1], lit: 0.8, night: 0.5 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const f = [Math.sin(a), 0, Math.cos(a)], right = [f[2], 0, -f[0]];
      r.mesh('quad', mat4.model([right, f, [0, -1, 0]], rel([f[0] * 1.52, 4.9, f[2] * 1.52]), [2.9, 1, 0.45]), { texture: 'arcade:sign', lit: 0, depthWrite: false });
    }
    const orbs = new Float32Array(5 * 8);
    for (let i = 0; i < 5; i++) {
      const a = this.time * (0.4 + i * 0.13) + i * 1.3, rad = 2.6 + i * 0.5;
      const c = [[1, 0.8, 0.3], [0.4, 0.7, 1], [1, 0.4, 0.8], [0.4, 1, 0.6], [0.9, 0.5, 0.2]][i];
      orbs.set([...rel([Math.cos(a) * rad, 6.8 + Math.sin(a * 1.7) * 0.4, Math.sin(a) * rad]), 0.25 + i * 0.05, ...c, 0.8], i * 8);
    }
    r.spheres(orbs, 5);

    // Booths.
    const liveIds = new Set(live.map((b) => b.id));
    for (const b of this.booths) this.drawBooth(b, rel, liveIds.has(b.id) || b === this.target);
  }

  drawBooth(b, rel, live) {
    const r = this.renderer;
    const f = b.facing, right = [f[2], 0, -f[0]], up = [0, 1, 0];
    const box = [right, up, f];
    const at = (x, y, z) => rel(v3.add(b.pos, v3.add(v3.scale(right, x), v3.add([0, y, 0], v3.scale(f, z)))));
    const hot = b === this.target;
    const glow = hot ? 1.3 : 1;
    // Cabinet, console desk and marquee.
    r.mesh('box', mat4.model(box, at(0, 1.9, -0.25), [3.2, 3.8, 0.5]), { color: [0.09, 0.1, 0.18, 1], lit: 0.9, night: 0.45 });
    r.mesh('box', mat4.model(box, at(0, 0.5, 0.45), [3.0, 1.0, 0.9]), { color: [b.color[0] * 0.45, b.color[1] * 0.45, b.color[2] * 0.45, 1], lit: 0.8, night: 0.5 });
    r.mesh('box', mat4.model(box, at(0, 1.02, 0.45), [3.02, 0.05, 0.92]), { color: [...b.color.map((x) => Math.min(1, x * glow)), 1], lit: 0 });
    r.mesh('box', mat4.model(box, at(0, 4.15, -0.1), [3.4, 0.7, 0.3]), { color: [0.05, 0.05, 0.1, 1], lit: 0.5 });
    // Screen.
    const s = this.updateScreen(b, live);
    const sw = 2.8, sh = Math.min(2.2, sw * s.aspect);
    r.mesh('quad', mat4.model([right, f, [0, -1, 0]], at(0, 2.35, 0.02), [sw, 1, sh]), { texture: `booth:${b.id}`, lit: 0 });
    r.mesh('quad', mat4.model([right, f, [0, -1, 0]], at(0, 4.15, 0.06), [3.3, 1, 0.52]), { texture: `booth-title:${b.id}`, lit: 0, depthWrite: false });
    // Neon outline.
    const c = [...b.color, hot ? 1 : 0.7];
    const frame = [[-1.6, 0], [-1.6, 3.8], [1.6, 3.8], [1.6, 0]].flatMap(([x, y]) => at(x, y, 0.01));
    r.lines(Float32Array.from(frame), c);
    const scr = [[-sw / 2, 2.35 - sh / 2], [sw / 2, 2.35 - sh / 2], [sw / 2, 2.35 + sh / 2], [-sw / 2, 2.35 + sh / 2], [-sw / 2, 2.35 - sh / 2]]
      .flatMap(([x, y]) => at(x, y, 0.03));
    r.lines(Float32Array.from(scr), hot ? [1, 1, 1, 1] : [...b.color, 0.5]);
    // A pad on the floor where you stand to play.
    const pad = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      pad.push(...rel([b.spot[0] + Math.cos(a) * 0.9, 0.03, b.spot[2] + Math.sin(a) * 0.9]));
    }
    r.lines(Float32Array.from(pad), [...b.color, hot ? 0.9 : 0.35]);
  }
}

function dist2(a, b) {
  return (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2;
}

/** Slider position 0…1000 → parameter value (log-aware, snapped to step). */
export function sliderValue(d, pos) {
  const t = pos / 1000;
  let v = d.log ? d.min * Math.pow(d.max / d.min, t) : d.min + (d.max - d.min) * t;
  if (d.step) v = Math.round(v / d.step) * d.step;
  return Math.min(d.max, Math.max(d.min, v));
}

export function sliderPosition(d, v) {
  const t = d.log ? Math.log(v / d.min) / Math.log(d.max / d.min) : (v - d.min) / (d.max - d.min);
  return Math.round(Math.min(1, Math.max(0, t)) * 1000);
}

function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}
