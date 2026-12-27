/**
 * Headless smoke test against the production build (vite preview).
 * Loads the game, clicks through the start overlay, drives W / Space / J / C, and
 * asserts: zero console errors, zero page errors, live non-zero WebGL canvas, actual
 * draw calls, and the skater actually moving.
 *
 * Usage: node scripts/smoke.mjs   (expects `vite preview` on port 4173)
 */
import { setTimeout as sleep } from 'node:timers/promises';

// global playwright install (not a local dependency)
const PW_ENTRY = 'file:///C:/Users/utkar/AppData/Roaming/npm/node_modules/playwright/index.mjs';
const { chromium } = await import(PW_ENTRY);

const URL = 'http://127.0.0.1:4173/';

let browser;
try {
  browser = await chromium.launch({ headless: true });
} catch {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
}

const page = await browser.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__gameReady === true, null, { timeout: 30000 });

const canvasInfo = await page.evaluate(() => {
  const c = document.getElementById('game');
  return {
    width: c.width,
    height: c.height,
    webgl: !!c.getContext('webgl2'),
    drawCalls: window.__game.renderer.info.render.calls,
  };
});

// dismiss the start overlay (also unlocks WebAudio via the click gesture)
await page.click('#start-btn');

// drive inputs: push, ollie, grind attempt, crouch/pump
await page.keyboard.down('KeyW');
await sleep(1200);
await page.keyboard.press('Space');
await sleep(700);
await page.keyboard.down('KeyJ');
await sleep(800);
await page.keyboard.up('KeyJ');
await page.keyboard.down('KeyC');
await sleep(500);
await page.keyboard.up('KeyC');
const midState = await page.evaluate(() => {
  const s = window.__game.state();
  return { speed: s.speed, grounded: s.grounded, grinding: s.grinding, score: s.score, bail: s.bail };
});
await page.keyboard.up('KeyW');
await sleep(1500);

const endState = await page.evaluate(() => {
  const s = window.__game.state();
  return {
    speed: s.speed,
    score: s.score,
    pos: [Number(s.position.x.toFixed(2)), Number(s.position.y.toFixed(2)), Number(s.position.z.toFixed(2))],
    drawCalls: window.__game.renderer.info.render.calls,
  };
});

await browser.close();

console.log(JSON.stringify({ canvasInfo, midState, endState, errors }, null, 2));
const moved = Math.hypot(endState.pos[0] - 0, endState.pos[2] - 16) > 1;
const ok =
  errors.length === 0 &&
  canvasInfo.width > 0 &&
  canvasInfo.height > 0 &&
  canvasInfo.webgl &&
  canvasInfo.drawCalls > 0 &&
  endState.drawCalls > 0 &&
  midState.speed > 0.3 &&
  moved;
console.log(ok ? 'SMOKE PASS' : 'SMOKE FAIL');
process.exit(ok ? 0 : 1);