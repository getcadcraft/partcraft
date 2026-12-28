#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-undo-meter.mjs — 0.16 MW.1593 on https://getcadcraft.com/lab/partcraft, by real pointer and keys: the usage meter in the
 * status bar (undo history and browser storage), its tooltip, the step list with sizes, going back and forward from the list,
 * Clear, yellow and red with the once-a-session message (?usagesteps=10 measures against 10 steps), the command search, the
 * setting off (chip gone, no estimate() call) and kept over a reload, a narrow window.
 *   node tools/partcraft-test/browser-undo-meter.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1593/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies([...labCookie(), { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true }]);
await ctx.addInitScript(() => {
  try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-workspace', 'standard'); localStorage.removeItem('cc-workspace-app'); localStorage.setItem('cc-hint-closed:partcraft', '1'); } catch { /* no storage */ }
  // counts the meter's own estimate() calls (others on the page may ask too)
  window.__estimates = 0;
  const real = navigator.storage.estimate.bind(navigator.storage);
  navigator.storage.estimate = () => { if (/usage-meter/.test(new Error().stack)) window.__estimates++; return real(); };
});
const page = await ctx.newPage();
page.setDefaultTimeout(90000);   // this machine can be heavily loaded
const problems = [];
page.on('console', (m) => { if (m.type() !== 'error' || /\/api\/(library|account)\//.test(m.location()?.url || '') || /status of 429/.test(m.text())) return; problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 500) => page.waitForTimeout(ms);
const shot = async (n) => { await wait(250); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const open = async (query = '') => {
  await page.goto(BASE + '/lab/partcraft' + query, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await page.waitForFunction(() => window.partcraft?.commit, null, { timeout: 150000 });
  await pc(async () => { await window.partcraft.ready; await window.partcraft.built(); });
  await wait(900);
  await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
};
const chip = page.locator('[data-usage]');
const state = () => pc(() => {
  const c = document.querySelector('[data-usage]'), bar = (k) => c.querySelector(`[data-half="${k}"]`).dataset.level;
  return { hidden: c.hidden, shown: c.getBoundingClientRect().width > 0, steps: +c.dataset.steps, bytes: +c.dataset.bytes, used: +c.dataset.used, quota: +c.dataset.quota, undo: bar('undo'), storage: bar('storage'), aria: c.getAttribute('aria-label') };
});
const tip = () => pc(() => { const t = document.querySelector('.pc-usage-tip'); return t.hidden ? null : [...t.children].map((n) => n.textContent); });
/** A feature step of its own size: a sketch with `rects` rectangles. */
const add = async (label, rects) => {
  await pc(async ([label, rects]) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const sk = S.newSketch();
    for (let i = 0; i < rects; i++) S.addRect(sk, [i * 12, 0], [i * 12 + 10, 8]);
    window.partcraft.commit(label, () => P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }));
    await window.partcraft.built();
  }, [label, rects]);
  await wait(120);
};
const features = () => pc(() => window.partcraft.part.features.length);
const rows = () => pc(() => [...document.querySelectorAll('.pc-usage-row')].map((b) => ({ label: b.querySelector('.pc-usage-label').textContent, bytes: +b.dataset.bytes, kind: b.dataset.kind, big: b.classList.contains('is-big'), current: b.classList.contains('is-current'), grey: +getComputedStyle(b).opacity < 1, size: b.querySelector('.pc-usage-size').textContent })));
const total = () => pc(() => { const t = document.querySelector('[data-usage-total]'); return { bytes: +t.dataset.bytes, steps: +t.dataset.steps, text: t.textContent }; });
const undoDisabled = () => pc(() => [...document.querySelectorAll('.pc-tools [data-cmd="undo"]')].every((b) => b.disabled));
const sum = (a) => a.reduce((n, r) => n + r.bytes, 0);

console.log('== 1. a new part');
await open();
let s = await state();
ok(!s.hidden && s.shown && s.undo === 'green' && s.steps <= 1, `chip shown, undo green, ${s.steps} steps`);
ok(s.storage === 'green', 'storage half is ' + s.storage);
await chip.hover(); await wait();
let t = await tip();
ok(!!t && /^Undo history: [01] of 200 steps, about .+ of 96 MB$/.test(t[0]), 'tooltip 1: ' + t?.[0]);
await page.mouse.move(5, 300);
await wait(33000);   // the storage answer is kept 30 s, and the page still fills its caches just after loading
const firstAsk = await pc(() => window.__estimates);
const firstUsed = await pc(() => document.querySelector('[data-usage]').dataset.used);
await chip.hover();
await page.waitForFunction((u) => document.querySelector('[data-usage]').dataset.used !== u, firstUsed, { timeout: 20000 }).catch(() => {});
ok(await pc(() => window.__estimates) > firstAsk, 'after 30 s a look at the meter asks the browser again');
t = await tip();
const est = await pc(async () => { const U = await import('/assets/apps/partcraft/dev/usage-meter.js'); const e = await navigator.storage.estimate(); return { used: U.sizeText(e.usage), quota: U.sizeText(e.quota), usage: e.usage, q: e.quota }; });
s = await state();
ok(Math.abs(s.quota - est.q) <= est.q * 0.001 && Math.abs(s.used - est.usage) <= Math.max(1e5, est.usage * 0.02), `storage figures equal estimate(): chip ${s.used}/${s.quota}, page ${est.usage}/${est.q}`);
ok(!!t && t[1] === `Browser storage for this site (all apps): ${est.used} used of about ${est.quota}`, 'tooltip 2: ' + t?.[1]);
await shot('1-new-tooltip');
await page.mouse.move(5, 300);
const base = s.bytes;

console.log('== 2. ten features');
for (let i = 1; i <= 10; i++) await add('Add sketch ' + i, i === 7 ? 9 : i === 3 ? 6 : i === 5 ? 4 : 1);
await wait();
s = await state();
ok(s.steps === 10 && s.bytes > base, `10 steps, ${s.bytes} bytes (was ${base})`);
await chip.focus(); await wait();
t = await tip();
ok(!!t && /^Undo history: 10 of 200 steps, about .+ of 96 MB$/.test(t[0]), 'keyboard focus shows it: ' + t?.[0]);
ok(/^Undo history: 10 of 200 steps/.test(s.aria) && /Browser storage/.test(s.aria), 'the chip has a spoken name');
await page.keyboard.press('Enter'); await wait();
let r = await rows(), tt = await total();
ok(r.length === 10 && r[0].label === 'Add sketch 10' && r[9].label === 'Add sketch 1', 'Enter opens the card: 10 steps, newest first');
ok(r.every((x) => x.size.startsWith('about ') && x.bytes > 0), 'each with its size: ' + r.map((x) => x.size).join(', '));
ok(sum(r) === tt.bytes && tt.bytes === s.bytes, `sizes add up to the total (${sum(r)}): ${tt.text}`);
ok(r.filter((x) => x.big).map((x) => x.label).sort().join() === 'Add sketch 3,Add sketch 5,Add sketch 7', 'the three largest are marked');
await shot('2-card');
await page.keyboard.press('Escape'); await wait(300);
ok(!(await page.$('.pc-usage-card')) && await pc(() => document.activeElement?.matches('[data-usage]')), 'Esc closes it, focus back on the chip');

console.log('== 3. back and forward from the list');
await chip.click(); await wait();
await page.locator('.pc-usage-row').nth(3).click(); await wait(900);
r = await rows();
ok(await features() === 7 && await pc(() => window.partcraft.undoDepth) === 7, 'fourth from the top: the part is back at that step (7 features)');
ok(r.length === 10 && r.slice(0, 3).every((x) => x.kind === 'redo' && x.grey) && r[3].current && r[3].label === 'Add sketch 7', 'the newer three are greyed as redo above the current place');
tt = await total();
ok(tt.steps === 7 && sum(r.filter((x) => x.kind === 'undo')) === tt.bytes, 'total line: ' + tt.text);
await shot('3-redo');
await page.locator('.pc-usage-row').nth(0).click(); await wait(900);
ok(await features() === 10 && (await rows()).every((x) => x.kind === 'undo'), 'a greyed step redoes up to it (10 features)');
await page.mouse.click(400, 400); await wait(300);
ok(!(await page.$('.pc-usage-card')), 'a click outside closes the card');

console.log('== 4. clear');
await chip.click(); await wait();
await page.click('[data-usage-clear]'); await wait();
ok(await pc(() => !!document.querySelector('dialog[open] button[data-key="clear"]')), 'Clear asks first');
await page.click('dialog[open] button[data-key="cancel"]'); await wait(300);
ok(await pc(() => window.partcraft.undoDepth) === 10 && !!(await page.$('.pc-usage-card')), 'Cancel keeps the steps');
await page.click('[data-usage-clear]'); await wait();
await page.click('dialog[open] button[data-key="clear"]'); await wait(900);
s = await state();
ok(await pc(() => window.partcraft.undoDepth) === 0 && s.steps === 0 && await undoDisabled(), '0 steps, Undo disabled');
ok(await features() === 10 && /No undo steps yet/.test(await page.textContent('.pc-usage-card')), 'the part is unchanged; the card says there are none');
await page.click('[data-usage-close]'); await wait(300);
await add('After clear', 1); await wait();
ok((await state()).steps === 1 && !(await undoDisabled()), 'new steps are kept after clearing');
await pc(() => window.partcraft.run('undo')); await wait(900);
ok(await features() === 10, 'and can be undone');

console.log('== 5. yellow, red, the message once (test flag: measured against 10 steps)');
await open('?usagesteps=10');
await pc(() => { window.__said = []; new MutationObserver(() => { const m = document.querySelector('[data-status]').textContent; if (/undo history is nearly full/i.test(m)) window.__said.push(m); }).observe(document.querySelector('[data-status]'), { childList: true, characterData: true, subtree: true }); });
for (let i = 1; i <= 5; i++) await add('S' + i, 1);
await wait();
s = await state();
ok(s.undo === 'green', s.steps + ' of 10: ' + s.undo);
await add('S6', 1); await add('S7', 1); await wait();
s = await state();
ok(s.undo === 'yellow' && (await pc(() => window.__said.length)) === 0, s.steps + ' of 10: ' + s.undo);
await add('S8', 1); await add('S9', 1); await wait(900);
s = await state();
ok(s.undo === 'red', s.steps + ' of 10: ' + s.undo);
await add('S10', 1); await wait(900);
const said = await pc(() => window.__said);
ok(said.length === 1 && /clear the undo history/.test(said[0]), `the message appeared ${said.length} time: ${said[0]}`);
await chip.hover(); await wait(); await shot('5-red');
await page.mouse.move(5, 300);

console.log('== 6. command search');
await page.keyboard.press('Control+k'); await wait(); await page.keyboard.type('undo history sizes'); await wait(); await page.keyboard.press('Enter'); await wait(700);
ok(!!(await page.$('.pc-usage-card')) && (await rows()).length > 0, 'the command search opens the step list');
await page.keyboard.press('Escape'); await wait(300);
await pc(() => document.querySelector('.pc-tools [data-cmd="view-undo-sizes"]').click()); await wait(700);
ok(!!(await page.$('.pc-usage-card')), 'and so does View > Undo history sizes');
await page.click('[data-usage-close]'); await wait(300);

console.log('== 7. the setting');
await open();
const setMeter = (on) => pc((on) => { const i = document.querySelector('[data-app-settings] input[name="pcUsageMeter"]'); if (i.checked !== on) i.click(); return window.partcraft.settings.usageMeter; }, on);
ok((await setMeter(false)) === false, 'unticked in Settings');
await wait();
const before = await pc(() => window.__estimates);
await add('Off', 2); await wait(1200);
s = await state();
ok(s.hidden && !s.shown, 'the chip is gone');
ok(await pc(() => window.__estimates) === before, 'no estimate() call while off (' + before + ')');
await open();
s = await state();
ok(s.hidden && await pc(() => window.partcraft.settings.usageMeter === false && !document.querySelector('[data-app-settings] input[name="pcUsageMeter"]').checked), 'reload: still off');
await add('Still off', 1); await wait(900);
ok(await pc(() => window.__estimates) === 0, 'and estimate() was never asked');
ok((await setMeter(true)) === true, 'ticked again'); await wait(900);
s = await state();
ok(!s.hidden && s.quota > 0 && await pc(() => window.__estimates) > 0, 'the chip is back with the storage figure');

console.log('== 8. narrow window');
await page.setViewportSize({ width: 800, height: 900 }); await wait();
ok(await pc(() => getComputedStyle(document.querySelector('.pc-usage-word')).display === 'none' && document.querySelector('.pc-usage-bars').getBoundingClientRect().width > 0), 'the chip is the bars alone');
await chip.scrollIntoViewIfNeeded(); await chip.click(); await wait();
ok(await pc(() => { const b = document.querySelector('.pc-usage-card')?.getBoundingClientRect(); return !!b && b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; }), 'the card fits in the window');
await shot('8-narrow');

ok(problems.length === 0, 'no page errors: ' + problems.slice(0, 4).join(' | '));
console.log(`\n${pass} passed, ${fail} failed (screenshots in ${OUT})`);
await browser.close();
process.exit(fail ? 1 : 0);
