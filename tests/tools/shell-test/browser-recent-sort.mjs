#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-recent-sort.mjs — MW.1233: the Sort list under Recent files (Last used, Name A to Z, Name Z to A, Oldest first).
 * In /lab/cadcraft and /lab/partcraft the recent entries are put into the app's own store with real private-storage file
 * handles. Checked: the four orders in tiles and in the plain list, the status line, focus, the choice after a reload and
 * not in another app, a file opened under Last used and under a name order, a description being typed, more entries than
 * are shown, a narrow card, a phone. Screenshots in tmp/mw1233/.
 *   tools/gpu-remote/run.sh --session mw1233 --lab -- tools/shell-test/browser-recent-sort.mjs
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
fs.mkdirSync('tmp/mw1233', { recursive: true });
const ROOT = '[data-recent-files]', SORT = ROOT + ' [data-recent-sort]';
// oldest first: seed() gives each a later time
const NAMES = ['part 10.dxf', 'Beta.dxf', 'part 2.dxf', 'alpha.dxf'];
const ORDER = {
  used: ['alpha.dxf', 'part 2.dxf', 'Beta.dxf', 'part 10.dxf'],
  name: ['alpha.dxf', 'Beta.dxf', 'part 2.dxf', 'part 10.dxf'],
  'name-desc': ['part 10.dxf', 'part 2.dxf', 'Beta.dxf', 'alpha.dxf'],
  oldest: ['part 10.dxf', 'Beta.dxf', 'part 2.dxf', 'alpha.dxf'],
};
const SAID = { used: 'Sorted by last use', name: 'Sorted by name, A to Z', 'name-desc': 'Sorted by name, Z to A', oldest: 'Sorted oldest first' };

const seed = (page, app, names, sample) => page.evaluate(async ({ app, names, sample }) => {
  const bytes = sample ? await (await fetch(sample)).arrayBuffer() : null;
  const dir = await navigator.storage.getDirectory(), made = [];
  for (const n of names) {
    const h = await dir.getFileHandle(n, { create: true });
    if (bytes) { const w = await h.createWritable(); await w.write(bytes); await w.close(); }
    made.push(h);
  }
  await new Promise((res, rej) => {
    const q = indexedDB.open('cadcraft-host', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('recent', { keyPath: 'id' }).createIndex('app', 'app');
    q.onsuccess = () => {
      const t = q.result.transaction('recent', 'readwrite'), s = t.objectStore('recent');
      s.clear();
      const t0 = new Date(2026, 2, 4, 9, 0).getTime();
      names.forEach((name, i) => s.put({ id: 'seed' + i, app, name, size: 100 + i, lastModified: t0, path: null, handle: made[i], openedAt: t0 + i * 60000, savedAt: null }));
      t.oncomplete = () => { q.result.close(); res(); };
      t.onerror = () => rej(t.error);
    };
  });
}, { app, names, sample });

// the recent list only (not the Open now / Last session blocks above it)
const shown = (page) => page.evaluate(() => [...document.querySelectorAll('[data-recent-files] .shell-recent-row[data-recent] .shell-recent-name')].map((n) => n.textContent));
const state = (page) => page.evaluate(() => {
  const r = document.querySelector('[data-recent-files]'), s = r.querySelector('[data-recent-sort]');
  return { value: s?.value, label: s?.closest('label')?.querySelector('span')?.textContent, options: [...(s?.options || [])].map((o) => o.textContent),
    said: r.querySelector('.shell-recent-said')?.textContent, focus: document.activeElement === s,
    tiles: !!r.querySelector('.shell-recent-tiles') };
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function choose(page, how) { await page.locator(SORT).focus(); await page.selectOption(SORT, how); await page.waitForTimeout(500); }

async function context(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en-US', ...opts });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage();
  const errors = [];
  // the account service limits how often one address may ask; many reloads in a row meet that limit. Any other bad answer counts.
  page.on('response', (r) => { const at = r.url().replace(BASE, '').split('?')[0]; if (r.status() >= 400 && !(r.status() === 429 && /^\/api\/(account|library)\//.test(at))) errors.push(r.status() + ' ' + at); });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const ready = async (app) => { await page.goto(`${BASE}/lab/${app}`, { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector(ROOT, { state: 'attached', timeout: 60000 }); await page.waitForTimeout(4000); };
  return { ctx, page, errors, ready };
}

async function run() {
  const { ctx, page, errors, ready } = await context();
  const sample = '/assets/apps/cadcraft/dev/samples/sample-house.dxf';
  try {
    console.log('== /lab/cadcraft');
    await ready('cadcraft');
    await seed(page, 'cadcraft', NAMES, sample);
    await ready('cadcraft');
    let s = await state(page);
    ok(s.value === 'used' && s.label === 'Sort' && same(s.options, ['Last used', 'Name (A to Z)', 'Name (Z to A)', 'Oldest first']) && !s.said, `the Sort list: ${JSON.stringify(s)}`);
    ok(same(await shown(page), ORDER.used), `Last used: ${JSON.stringify(await shown(page))}`);
    const beside = await page.evaluate(() => {
      const b = (q) => document.querySelector('[data-recent-files] ' + q).getBoundingClientRect();
      const a = b('.shell-recent-sortbox'), v = b('.shell-recent-views'), h = b('.shell-recent-head-sort');
      return { left: a.right <= v.left + 1, line: Math.abs((a.top + a.bottom) - (v.top + v.bottom)) < 8, inside: a.left >= h.left - 1 && v.right <= h.right + 1 };
    });
    ok(beside.inside, `beside the view buttons, inside the heading: ${JSON.stringify(beside)}`);
    for (const how of ['name', 'name-desc', 'oldest', 'used', 'name']) {
      await choose(page, how);
      s = await state(page);
      ok(same(await shown(page), ORDER[how]) && s.value === how && s.said === SAID[how] && s.focus && s.tiles, `${how} (tiles): ${JSON.stringify(await shown(page))} "${s.said}" focus on the list ${s.focus}`);
    }
    await page.locator(ROOT).screenshot({ path: 'tmp/mw1233/cadcraft-tiles-name.png' });
    await page.click(ROOT + ' [data-recent-view="list"]');
    await page.waitForTimeout(500);
    s = await state(page);
    ok(!s.tiles && same(await shown(page), ORDER.name) && !s.said, `plain list: same order, the line is not said again: ${JSON.stringify(await shown(page))} "${s.said}"`);
    await page.locator(ROOT).screenshot({ path: 'tmp/mw1233/cadcraft-list-name.png' });

    // the keyboard alone
    await page.locator(SORT).focus();
    await page.keyboard.press('o');   // one letter: "Oldest first"
    await page.waitForTimeout(600);
    s = await state(page);
    ok(s.value === 'oldest' && s.focus && same(await shown(page), ORDER.oldest), `chosen with the keyboard: ${s.value}, focus stays ${s.focus}`);
    await choose(page, 'name');

    // a description being typed survives the redraw
    await page.locator(ROOT + ' [data-recent-note="seed1"]').click();
    await page.fill(ROOT + ' [data-recent-note-input]', 'half typed');
    await page.selectOption(SORT, 'name-desc');
    await page.waitForTimeout(500);
    const kept = await page.evaluate(() => { const i = document.querySelector('[data-recent-files] [data-recent-note-input]'); const b = document.querySelector('[data-recent-files] [data-recent-note="seed1"]'); return i ? i.value : b?.textContent; });
    ok(kept === 'half typed', `a description being typed is not lost: "${kept}"`);
    await page.locator(ROOT + ' [data-recent-note-input]').press('Enter').catch(() => {});
    await choose(page, 'name');

    await ready('cadcraft');
    s = await state(page);
    ok(s.value === 'name' && same(await shown(page), ORDER.name), `after a reload still Name (A to Z): ${s.value}`);

    // open a file under a name order: it keeps its place; the list is locked while it opens
    const locked = await page.evaluate(() => {
      document.querySelector('[data-recent-files] [data-recent-open="seed1"]').click();
      return document.querySelector('[data-recent-files] [data-recent-sort]').disabled;
    });
    ok(locked === true, `the Sort list is disabled while a file is opening`);
    await page.waitForTimeout(6000);
    await ready('cadcraft');
    ok(same(await shown(page), ORDER.name), `opened Beta.dxf under Name (A to Z): it stays in its place ${JSON.stringify(await shown(page))}`);
    await choose(page, 'used');
    let got = await shown(page);
    ok(got[0] === 'Beta.dxf', `and under Last used it is first: ${JSON.stringify(got)}`);
    await page.locator(ROOT + ' [data-recent-open="seed0"]').click();
    await page.waitForTimeout(6000);
    await ready('cadcraft');
    got = await shown(page);
    ok(got[0] === 'part 10.dxf' && got[1] === 'Beta.dxf', `opened part 10.dxf under Last used: it moved to the front ${JSON.stringify(got)}`);

    console.log('== /lab/partcraft');
    await choose(page, 'name');
    await ready('partcraft');
    await seed(page, 'partcraft', NAMES.map((n) => n.replace('.dxf', '.ccm')));
    await ready('partcraft');
    s = await state(page);
    ok(s.value === 'used' && same(await shown(page), ORDER.used.map((n) => n.replace('.dxf', '.ccm'))), `another app still shows Last used: ${s.value}`);
    for (const how of ['name', 'name-desc', 'oldest']) {
      await choose(page, how);
      ok(same(await shown(page), ORDER[how].map((n) => n.replace('.dxf', '.ccm'))), `${how}: ${JSON.stringify(await shown(page))}`);
    }

    // more files than are shown: the order never changes which ones
    const many = Array.from({ length: 12 }, (_, i) => `file-${i + 1}.ccm`);
    await seed(page, 'partcraft', many);
    await ready('partcraft');
    const sets = {};
    for (const how of ['used', 'name', 'name-desc', 'oldest']) { await choose(page, how); sets[how] = await shown(page); }
    const set = (l) => JSON.stringify([...l].sort());
    ok(sets.used.length < 12 && ['name', 'name-desc', 'oldest'].every((h) => set(sets[h]) === set(sets.used)), `12 files, ${sets.used.length} shown, the same ones in every order`);
    await choose(page, 'name');
    got = await shown(page);
    ok(same(got, [...sets.used].sort((a, b) => parseInt(a.slice(5), 10) - parseInt(b.slice(5), 10))), `numbers in number order: ${JSON.stringify(got)}`);
    await page.click(ROOT + ' [data-recent-view="tiles"]');
    await page.waitForTimeout(400);
    await page.locator(ROOT).screenshot({ path: 'tmp/mw1233/partcraft-tiles.png' });

    // a narrow card: the list wraps inside it
    const narrow = await page.evaluate(() => {
      const r = document.querySelector('[data-recent-files]');
      r.style.width = '200px';
      const q = (x) => r.querySelector(x).getBoundingClientRect();
      const h = q('.shell-recent-head-sort');
      const out = ['.shell-recent-sortbox', '.shell-recent-views', '.shell-recent-h'].map((x) => { const b = q(x); return b.width > 0 && b.left >= h.left - 1 && b.right <= h.right + 1; });
      return { out, wrapped: q('.shell-recent-sortbox').top >= q('.shell-recent-h').bottom - 2 };
    });
    await page.locator(ROOT).screenshot({ path: 'tmp/mw1233/partcraft-narrow.png' });
    ok(narrow.out.every(Boolean), `on a 200 px card all stay inside: ${JSON.stringify(narrow)}`);
    await page.evaluate(() => { document.querySelector('[data-recent-files]').style.width = ''; });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.locator(ROOT).screenshot({ path: 'tmp/mw1233/partcraft-dark.png' });
  } catch (e) {
    ok(false, `stopped: ${e.message.slice(0, 300)}`);
    await page.screenshot({ path: 'tmp/mw1233/stopped.png' }).catch(() => {});
  }
  ok(errors.length === 0, 'no console or page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();
}

/** A phone's short start card hides the view buttons; the Sort list goes with them and there is no sideways scroll. */
async function phone() {
  console.log('== phone, /lab/cadcraft');
  const { ctx, page, ready } = await context({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  try {
    await ready('cadcraft');
    await seed(page, 'cadcraft', ['one.dxf', 'two.dxf']);
    await ready('cadcraft');
    const r = await page.evaluate(() => {
      const root = document.querySelector('[data-recent-files]'), box = root.querySelector('.shell-recent-sortbox');
      return { phone: document.documentElement.classList.contains('cc-phone'), inHint: !!root.closest('[data-hint]'), box: box ? getComputedStyle(box).display : null, wide: document.documentElement.scrollWidth };
    });
    ok(r.box === (r.phone && r.inHint ? 'none' : 'flex') && r.wide <= 390, `phone: ${JSON.stringify(r)}`);
    await page.screenshot({ path: 'tmp/mw1233/phone.png' }).catch(() => {});
  } catch (e) { ok(false, `phone: stopped: ${e.message.slice(0, 300)}`); }
  await ctx.close();
}

try {
  await run();
  await phone();
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
