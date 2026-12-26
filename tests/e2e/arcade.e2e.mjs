// Browser test of the Simulation Arcade: hall, booth targeting, play console, menu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const PORT = 8000 + Math.floor(Math.random() * 900);
const BASE = `http://localhost:${PORT}/`;

let server, browser;

before(async () => {
  server = spawn(process.execPath, ['server.js', String(PORT)], { cwd: root, stdio: 'pipe' });
  await new Promise((res) => server.stdout.once('data', res));
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  server?.kill();
});

async function openArcade(hash = '#arcade') {
  const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + hash);
  await page.waitForFunction(() => window.app?.arcadeStage?.visible);
  return { page, errors };
}

test('walk to a booth, play it, change a parameter and return to the hall', async () => {
  const { page, errors } = await openArcade();
  // Stand in front of the DNA booth.
  await page.evaluate(() => {
    const a = window.app.arcadeStage, b = a.booths.find((x) => x.id === 'dna');
    a.player.pos = [b.spot[0] + b.facing[0], 0, b.spot[2] + b.facing[2]];
    a.player.yaw = Math.atan2(b.pos[0] - a.player.pos[0], -(b.pos[2] - a.player.pos[2]));
  });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(200);
  await page.keyboard.up('KeyW');
  await page.waitForSelector('.arcade-prompt:not([hidden])');
  assert.match(await page.locator('.arcade-prompt').textContent(), /DNA & Genes/);
  await page.keyboard.press('KeyE');
  await page.waitForSelector('#arcade-play:not([hidden])');
  assert.equal(await page.locator('#arcade-sim-title').textContent(), 'DNA & Genes');
  assert.match(await page.evaluate(() => location.hash), /^#arcade\/dna\//);

  // A select parameter and a slider both reach the simulation.
  await page.locator('.arcade-param[data-key="view"] select').selectOption('ladder');
  assert.equal(await page.evaluate(() => window.app.arcadeStage.playing.sim.params.view), 'ladder');
  const slider = page.locator('.arcade-param[data-key="temperature"] input');
  await slider.fill('1000');
  assert.equal(await page.evaluate(() => window.app.arcadeStage.playing.sim.params.temperature),
    await page.evaluate(() => window.app.arcadeStage.playing.sim.paramDefs.find((d) => d.key === 'temperature').max));

  // Scenario buttons load levels.
  await page.click('#arcade-scenarios button[data-scenario="replication"]');
  assert.equal(await page.evaluate(() => window.app.arcadeStage.playing.sim.scenarioId), 'replication');
  assert.ok(await page.evaluate(() => window.app.arcadeStage.progress.state.xp) >= 90);

  await page.keyboard.press('Escape');
  await page.waitForSelector('#arcade-play', { state: 'hidden' });
  assert.equal(await page.evaluate(() => location.hash), '#arcade');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the menu lists every simulation and opens any of them; deep links work', async () => {
  const { page, errors } = await openArcade('#arcade/epidemic');
  await page.waitForSelector('#arcade-play:not([hidden])');
  assert.equal(await page.locator('#arcade-sim-title').textContent(), 'Epidemic Spread');
  await page.click('#arcade-back');
  await page.click('#arcade-menu-btn');
  const cards = await page.locator('.arcade-card').count();
  assert.equal(cards, await page.evaluate(() => window.app.simulations.length));
  await page.click('.arcade-card[data-sim="mechanics"]');
  await page.waitForSelector('#arcade-play:not([hidden])');
  assert.equal(await page.locator('#arcade-sim-title').textContent(), 'Mechanics Lab');
  await page.click('#arcade-random');
  await page.waitForTimeout(300);
  await page.click('#arcade-exit');
  await page.waitForFunction(() => !window.app.arcadeStage.visible && window.app.sim);
  assert.deepEqual(errors, []);
  await page.close();
});
