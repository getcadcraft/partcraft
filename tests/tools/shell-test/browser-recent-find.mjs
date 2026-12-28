#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-recent-find.mjs — MW.1663: the Find box over Recent files. In /lab/cadcraft and /lab/partcraft the entries are put
 * into the app's own store. Checked: an old file that is not shown is found by name and by description, two words, marked
 * letters, the count line, the caret while typing, Escape, the Clear button, the plain list, Sort over the matches, Remove on a
 * match, more than 20 matches, a reload, a name that looks like HTML, Clear the list, a phone. Screenshots in tmp/mw1663/.
 *   node tools/shell-test/browser-recent-find.mjs [cadcraft|partcraft|opening|phone] [many]
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
fs.mkdirSync('tmp/mw1663', { recursive: true });
const ROOT = '[data-recent-files]', FIND = ROOT + ' [data-recent-find]', SORT = ROOT + ' [data-recent-sort]', CLEAR = ROOT + ' [data-recent-find-clear]';

// files: [{name, note}], oldest first
const seed = (page, app, files) => page.evaluate(async ({ app, files }) => {
  const dir = await navigator.storage.getDirectory(), made = [];
  for (let i = 0; i < files.length; i++) made.push(await dir.getFileHandle('mw1663-' + i + '.bin', { create: true }));
  await new Promise((res, rej) => {
    const q = indexedDB.open('cadcraft-host', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('recent', { keyPath: 'id' }).createIndex('app', 'app');
    q.onsuccess = () => {
      const t = q.result.transaction('recent', 'readwrite'), s = t.objectStore('recent');
      s.clear();
      const t0 = new Date(2026, 2, 4, 9, 0).getTime();
      files.forEach((f, i) => s.put({ id: 'seed' + i, app, name: f.name, note: f.note || undefined, size: 100, lastModified: t0, path: null, handle: made[i], openedAt: t0 + i * 60000, savedAt: null }));
      t.oncomplete = () => { q.result.close(); res(); };
      t.onerror = () => rej(t.error);
    };
  });
}, { app, files });

const state = (page) => page.evaluate(() => {
  const r = document.querySelector('[data-recent-files]'), i = r.querySelector('[data-recent-find]');
  return { names: [...r.querySelectorAll('.shell-recent-row[data-recent] .shell-recent-name')].map((n) => n.textContent),
    marks: [...r.querySelectorAll('.shell-recent-row[data-recent] mark')].map((n) => n.textContent),
    said: r.querySelector('[data-recent-found]')?.textContent, value: i?.value, focus: !!i && document.activeElement === i, caret: i?.selectionStart,
    label: i?.labels?.[0]?.textContent, hint: i?.placeholder, clear: r.querySelector('[data-recent-find-clear]')?.hidden === false,
    tiles: !!r.querySelector('.shell-recent-tiles'), html: !!r.querySelector('.shell-recent-name img') };
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const find = async (page, text) => { await page.fill(FIND, text); await page.waitForTimeout(700); return state(page); };

async function context(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en-US', ...opts });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage();
  const errors = [];
  // the account service limits how often one address may ask; many reloads in a row meet that limit. Any other bad answer counts.
  page.on('response', (r) => { const at = r.url().replace(BASE, '').split('?')[0]; if (r.status() >= 400 && !(r.status() === 429 && /^\/api\/(account|library|v1)\//.test(at))) errors.push(r.status() + ' ' + at); });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const ready = async (app) => { await page.goto(`${BASE}/lab/${app}`, { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector(ROOT, { state: 'attached', timeout: 60000 }); await page.waitForTimeout(4000); };
  return { ctx, page, errors, ready };
}

const only = process.argv[2], part = process.argv[3];   // cadcraft, partcraft or phone: one part at a time where the machine is slow
async function run() {
  for (const [app, ext] of [['cadcraft', 'dxf'], ['partcraft', 'ccm']].filter(([a]) => !only || only === a)) {
    const { ctx, page, errors, ready } = await context();
    try {
      console.log('== /lab/' + app);
      const files = [{ name: `Harbour gate.${ext}`, note: 'Old pier drawing, second crane' }, { name: `Émile bracket.${ext}` }, { name: `<img src=x> & co.${ext}` },
        ...Array.from({ length: 9 }, (_, i) => ({ name: `plate ${i + 1}.${ext}`, note: i === 8 ? 'crane footing' : '' }))];
      let s;
      if (part !== 'many') {
      await ready(app);
      await seed(page, app, files);
      await ready(app);
      s = await state(page);
      const full = s.names;
      ok(s.label === 'Find' && s.hint === 'Name or description' && s.value === '' && !s.said && !s.clear, `the Find box: "${s.label}" / "${s.hint}", empty`);
      ok(full.length < files.length && !full.includes(`Harbour gate.${ext}`), `12 files, ${full.length} shown, the oldest not among them`);
      const place = await page.evaluate(() => {
        const b = (q) => document.querySelector('[data-recent-files] ' + q).getBoundingClientRect();
        const f = b('.shell-recent-findbox'), o = b('.shell-recent-sortbox'), v = b('.shell-recent-views'), h = b('.shell-recent-head-sort');
        return { inside: f.left >= h.left - 1 && f.right <= h.right + 1, beside: f.top < o.bottom + 24, sortLine: Math.abs((o.top + o.bottom) - (v.top + v.bottom)) < 8 };
      });
      ok(place.inside && place.beside && place.sortLine, `in the heading by Sort; Sort and the view buttons on one line: ${JSON.stringify(place)}`);

      // five letters one by one, with the pause between them: the box keeps the focus and the caret
      await page.click(FIND);
      let kept = true;
      for (let i = 0; i < 5; i++) { await page.keyboard.type('harbo'[i]); await page.waitForTimeout(450); s = await state(page); kept = kept && s.focus && s.caret === i + 1 && s.value === 'harbo'.slice(0, i + 1); }
      ok(kept, `typed five letters one by one: focus and caret stay (${s.value}, ${s.caret})`);
      ok(same(s.names, [`Harbour gate.${ext}`]) && same(s.marks, ['Harbo']) && s.said === '1 file matches' && s.clear, `old file found: ${JSON.stringify(s.names)} marked ${JSON.stringify(s.marks)} "${s.said}"`);
      // a letter typed in the middle: the caret stays where it was
      await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
      await page.keyboard.type('x'); await page.waitForTimeout(450);
      s = await state(page);
      ok(s.focus && s.caret === 4 && s.value === 'harxbo' && s.said === 'No file matches “harxbo”' && !s.names.length, `typed in the middle: caret ${s.caret}, "${s.said}"`);
      await page.locator(ROOT).screenshot({ path: `tmp/mw1663/${app}-none.png` });

      s = await find(page, 'crane');
      ok(same(s.names, [`plate 9.${ext}`, `Harbour gate.${ext}`]) && s.said === '2 files match', `by description: ${JSON.stringify(s.names)} "${s.said}"`);
      s = await find(page, 'crane  HARB');
      ok(same(s.names, [`Harbour gate.${ext}`]) && same(s.marks, ['Harb']), `two words, one in the name, one in the description: ${JSON.stringify(s.names)}`);
      s = await find(page, 'emile');
      ok(same(s.names, [`Émile bracket.${ext}`]) && same(s.marks, ['Émile']), `é found by e: ${JSON.stringify(s.marks)}`);
      s = await find(page, '<img');
      ok(same(s.names, [`<img src=x> & co.${ext}`]) && same(s.marks, ['<img']) && !s.html, `a name like HTML stays text: ${JSON.stringify(s.names)}`);

      s = await find(page, 'ga');
      await page.locator(ROOT).screenshot({ path: `tmp/mw1663/${app}-tiles.png` });
      await page.focus(FIND);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
      s = await state(page);
      ok(s.value === '' && same(s.names, full) && !s.said && !s.marks.length && s.focus && !s.clear, `Escape: the list as before, focus on the box`);
      ok(await page.locator(FIND).isVisible(), 'the start screen is still there');
      s = await find(page, 'plate');
      await page.click(CLEAR);
      await page.waitForTimeout(600);
      s = await state(page);
      ok(s.value === '' && same(s.names, full) && s.focus && await page.getAttribute(CLEAR, 'aria-label') === 'Clear the Find box', `Clear button: the list as before`);

      // the plain list, Sort over the matches, Remove on a match
      await page.click(ROOT + ' [data-recent-view="list"]');
      await page.waitForTimeout(500);
      s = await find(page, 'plate');
      ok(!s.tiles && s.names.length === 9 && s.marks.length === 9 && s.said === '9 files match', `plain list: ${s.names.length} matches, marked`);
      await page.selectOption(SORT, 'name');
      await page.waitForTimeout(700);
      s = await state(page);
      ok(same(s.names, Array.from({ length: 9 }, (_, i) => `plate ${i + 1}.${ext}`)) && s.value === 'plate', `Sort by name applies to the matches, filter stays`);
      await page.locator(ROOT).screenshot({ path: `tmp/mw1663/${app}-list.png` });
      await page.click(ROOT + ' [data-recent-remove="seed5"]');
      await page.waitForTimeout(900);
      s = await state(page);
      ok(s.value === 'plate' && s.names.length === 8 && !s.names.includes(`plate 3.${ext}`) && s.said === '8 files match', `Remove on a match keeps the filter: "${s.said}"`);
      await page.selectOption(SORT, 'used');
      await page.waitForTimeout(500);
      await page.click(ROOT + ' [data-recent-view="tiles"]');
      await page.waitForTimeout(500);
      s = await state(page);
      ok(s.tiles && s.value === 'plate' && s.names.length === 8, `back to tiles, filter stays`);

      await ready(app);
      s = await state(page);
      ok(s.value === '' && !s.said && s.names.length > 0, `after a reload the box is empty`);

      }
      // more than 20 matches, then Clear the list
      if (part === 'many') await ready(app);
      await seed(page, app, Array.from({ length: 24 }, (_, i) => ({ name: `many ${i + 1}.${ext}` })));
      await ready(app);
      s = await find(page, 'many');
      ok(s.names.length === 20 && s.said === '24 files match, the first 20 are shown', `24 matches: ${s.names.length} shown, "${s.said}"`);
      await page.click(ROOT + ' [data-recent-clear]');
      await page.waitForTimeout(900);
      await seed(page, app, [{ name: `again.${ext}` }]);
      await ready(app);
      s = await state(page);
      ok(s.value === '' && same(s.names, [`again.${ext}`]), `after Clear the list the box is empty`);
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await find(page, 'aga');
      await page.locator(ROOT).screenshot({ path: `tmp/mw1663/${app}-dark.png` });
    } catch (e) {
      ok(false, `stopped: ${e.message.slice(0, 300)}`);
      await page.screenshot({ path: 'tmp/mw1663/stopped.png' }).catch(() => {});
    }
    ok(errors.length === 0, 'no console or page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  }
}

/** Typing in the box while a file is opening redraws its row with "Opening…" kept and Sort still locked. */
async function opening() {
  console.log('== opening, /lab/cadcraft');
  const { ctx, page, errors, ready } = await context();
  try {
    await ready('cadcraft');
    await page.evaluate(async () => {
      const bytes = await (await fetch('/assets/apps/cadcraft/dev/samples/sample-house.dxf')).arrayBuffer();
      const w = await (await (await navigator.storage.getDirectory()).getFileHandle('mw1663-0.bin', { create: true })).createWritable();
      await w.write(bytes); await w.close();
    });
    await seed(page, 'cadcraft', [{ name: 'house.dxf' }]);
    await ready('cadcraft');
    const r = await page.evaluate(async () => {
      const root = document.querySelector('[data-recent-files]'), box = root.querySelector('[data-recent-find]');
      const first = root.querySelector('[data-recent-open="seed0"]');
      // hold the read of the file, so it is still opening when the list is drawn again
      const read = FileSystemFileHandle.prototype.getFile;
      FileSystemFileHandle.prototype.getFile = async function () { await new Promise((ok) => setTimeout(ok, 4000)); return read.call(this); };
      first.click();
      box.value = 'hou'; box.dispatchEvent(new Event('input'));
      await new Promise((ok) => setTimeout(ok, 1500));
      const now = root.querySelector('[data-recent-open="seed0"]');
      return { redrawn: now !== first, opening: now?.hasAttribute('data-recent-opening'), busy: now?.getAttribute('aria-busy'), locked: root.querySelector('[data-recent-sort]')?.disabled, marks: now?.querySelector('mark')?.textContent };
    });
    ok(r.redrawn && r.opening && r.busy === 'true' && r.locked && r.marks === 'hou', `typed while opening: ${JSON.stringify(r)}`);
  } catch (e) { ok(false, `opening: stopped: ${e.message.slice(0, 300)}`); }
  ok(errors.filter((e) => !/429/.test(e)).length === 0, 'no console or page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();
}

async function phone() {
  console.log('== phone, /lab/cadcraft');
  const { ctx, page, ready } = await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  try {
    await ready('cadcraft');
    await seed(page, 'cadcraft', [{ name: 'one.dxf' }, { name: 'two.dxf' }]);
    await ready('cadcraft');
    const r = await page.evaluate(() => {
      const root = document.querySelector('[data-recent-files]'), box = root.querySelector('.shell-recent-findbox');
      return { phone: document.documentElement.classList.contains('cc-phone'), inHint: !!root.closest('[data-hint]'), box: box ? getComputedStyle(box).display : null, wide: document.documentElement.scrollWidth };
    });
    ok(r.phone && r.inHint && r.box === 'none' && r.wide <= 390, `phone: no Find box: ${JSON.stringify(r)}`);
    await page.screenshot({ path: 'tmp/mw1663/phone.png' }).catch(() => {});
  } catch (e) { ok(false, `phone: stopped: ${e.message.slice(0, 300)}`); }
  await ctx.close();
}

try {
  if (only !== 'phone' && only !== 'opening') await run();
  if (!only || only === 'opening') await opening();
  if (!only || only === 'phone') await phone();
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
