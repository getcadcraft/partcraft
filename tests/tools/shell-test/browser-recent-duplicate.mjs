#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-recent-duplicate.mjs — MW.1558: Duplicate on a recent-file row (button, Ctrl+D) in /lab/partcraft, /lab/modelcraft and
 * /lab/cadcraft, and on a Documents row (CadCraft, PartCraft, BimCraft). Files are real ones in the browser's private file system;
 * the save window is a stand-in that gives the named file there. Screenshots in tmp/mw1558/.
 *   node tools/shell-test/browser-recent-duplicate.mjs [app …]
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
const EXT = { cadcraft: '.dxf', partcraft: '.partcraft.json', modelcraft: '.modelcraft.json', bimcraft: '' };
const only = process.argv.slice(2);
const APPS = (only.length ? only : ['cadcraft', 'partcraft', 'modelcraft', 'bimcraft']);
const ROOT = '[data-recent-files]', P = '[data-vault-panel]';
fs.mkdirSync('tmp/mw1558', { recursive: true });

const init = () => {
  window.__asked = [];
  window.showSaveFilePicker = async (o) => {
    window.__asked.push({ name: o.suggestedName, startIn: o.startIn?.name || null });
    if (window.__cancel) throw new DOMException('cancelled', 'AbortError');
    return (await navigator.storage.getDirectory()).getFileHandle(o.suggestedName, { create: true });
  };
};
const seed = (page, app, name) => page.evaluate(async ({ app, name }) => {
  const dir = await navigator.storage.getDirectory();
  for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true });
  const h = await dir.getFileHandle(name, { create: true });
  const w = await h.createWritable(); await w.write(new Uint8Array([0, 1, 2, 250, 255, 10, 13, 65])); await w.close();
  await new Promise((res, rej) => {
    const q = indexedDB.open('cadcraft-host', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('recent', { keyPath: 'id' }).createIndex('app', 'app');
    q.onsuccess = () => {
      const t = q.result.transaction('recent', 'readwrite'), s = t.objectStore('recent');
      s.clear();
      const t0 = Date.now() - 3600000;
      s.put({ id: 'seed0', app, name, size: 8, lastModified: t0, path: null, handle: h, openedAt: t0, savedAt: null, note: 'steel one' });
      s.put({ id: 'seed1', app, name: 'downloaded.dxf', size: 4, lastModified: t0, path: null, handle: null, openedAt: null, savedAt: t0 - 60000 });
      s.put({ id: 'seed2', app, name: 'sample.dxf', size: 4, lastModified: t0, path: null, handle: null, openedAt: t0 - 90000, savedAt: null });
      t.oncomplete = () => { q.result.close(); res(); };
      t.onerror = () => rej(t.error);
    };
  });
}, { app, name });
const rows = (page) => page.evaluate(() => [...document.querySelectorAll('[data-recent-files] .shell-recent-row[data-recent]')].map((r) => ({ id: r.dataset.recent, name: r.querySelector('.shell-recent-name').textContent, note: r.querySelector('.shell-recent-note')?.textContent })));
const bytesOf = (page, name) => page.evaluate(async (n) => { try { const h = await (await navigator.storage.getDirectory()).getFileHandle(n); return [...new Uint8Array(await (await h.getFile()).arrayBuffer())].join(); } catch { return null; } }, name);
const focused = (page) => page.evaluate(() => document.activeElement?.closest('[data-recent]')?.querySelector('.shell-recent-name')?.textContent || document.activeElement?.tagName);
const row = (page, id) => page.locator(ROOT + ' [data-recent="' + id + '"]');

const vaultHelpers = () => {
  const top = async (name, fresh) => { const root = await navigator.storage.getDirectory(); if (fresh) await root.removeEntry(name, { recursive: true }).catch(() => {}); return root.getDirectoryHandle(name, { create: true }); };
  window.__next = async (name) => { const dir = await top(name); window.showDirectoryPicker = async () => dir; };
  window.__tree = async (name) => {
    const out = {};
    const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, pre + n + '/'); else out[pre + n] = await (await h.getFile()).text(); } };
    await walk(await top(name), '');
    return out;
  };
  window.__make = async (name, files, loose) => {
    const { memoryFs, browserFs } = await import('/assets/apps/cadcraft/dev/vault/vault-fs.js');
    const { initVault } = await import('/assets/apps/cadcraft/dev/vault/vault.js');
    const dir = await top(name, true);
    const m = memoryFs(), te = (s) => new TextEncoder().encode(s);
    for (const [p, text] of Object.entries(files)) await m.write(p, te(text));
    const v = (await initVault(m, { name }, { user: 'Ana', machine: 'WS1' })).vault;
    for (const p of Object.keys(files)) await v.add(p);
    for (const [p, text] of Object.entries(loose)) await m.write(p, te(text));
    const fsx = browserFs(dir);
    for (const [p, f] of m.files) await fsx.write(p, f.bytes);
  };
};

const browser = await launch({ webgl: true });
try {
  for (const app of APPS) {
    console.log('== /lab/' + app);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', serviceWorkers: 'block' });
    await ctx.addCookies(labCookie());
    await ctx.addInitScript(init);
    await ctx.addInitScript(() => { localStorage.setItem('cadcraft.vault.who', JSON.stringify({ user: 'Ana', machine: 'WS1' })); });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    const T = (ms = 500) => page.waitForTimeout(ms);
    const load = async () => { await page.goto(BASE + '/lab/' + app, { waitUntil: 'load', timeout: 90000 }); await T(4000); };
    try {
      await load();
      if (app !== 'bimcraft') {
        const name = 'bracket' + EXT[app], copy = 'bracket copy' + EXT[app], copy2 = 'bracket copy 2' + EXT[app], copy3 = 'bracket copy 3' + EXT[app];
        await seed(page, app, name);
        await load();
        await page.waitForSelector(ROOT + ' [data-recent-duplicate="seed0"]', { state: 'attached' });
        const orig = await bytesOf(page, name);
        ok((await rows(page)).length === 2, 'two rows: the file and the downloaded one (a file only opened, without a folder, stays off)', JSON.stringify(await rows(page)));

        // (a) button
        await row(page, 'seed0').locator('[data-recent-duplicate]').click(); await T(1000);
        let r = await rows(page);
        ok(await bytesOf(page, copy) === orig, '(a) "' + copy + '" written with the same bytes', await bytesOf(page, copy));
        ok(r[0]?.name === copy && r[0].note === 'steel one', '(a) first in the list, with the note', JSON.stringify(r));
        ok(await focused(page) === copy, 'the new row has the focus', await focused(page));
        const asked = await page.evaluate(() => window.__asked[0]);
        ok(asked.name === copy && asked.startIn === name, 'save window: the name filled in, starting beside the original', JSON.stringify(asked));
        // (b) again
        await row(page, 'seed0').locator('[data-recent-duplicate]').click(); await T(1000);
        r = await rows(page);
        ok(r[0]?.name === copy2 && await bytesOf(page, copy2) === orig, '(b) again: "' + copy2 + '"', JSON.stringify(r));
        // (c) Ctrl+D on the focused row
        await row(page, 'seed0').locator('[data-recent-open]').focus();
        await page.evaluate(() => { window.__leak = 0; window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'd' && e.ctrlKey) window.__leak++; }); });
        await page.keyboard.press('Control+d'); await T(1000);
        r = await rows(page);
        ok(r[0]?.name === copy3 && await bytesOf(page, copy3) === orig, '(c) Ctrl+D on the focused row does the same', JSON.stringify(r));
        ok(await page.evaluate(() => window.__leak) === 0, 'and the key stops at the row');
        // (e) cancel
        const n = (await rows(page)).length;
        await page.evaluate(() => { window.__cancel = true; });
        await row(page, 'seed0').locator('[data-recent-duplicate]').click(); await T(800);
        ok((await rows(page)).length === n && await row(page, 'seed0').locator('.shell-recent-msg').innerText().catch(() => '') === '', '(e) Cancel in the save window: no new row, no message');
        await page.evaluate(() => { window.__cancel = false; });
        // (d) the downloaded row
        const d = row(page, 'seed1');
        const why = await d.locator('.shell-recent-why').innerText();
        ok(await d.locator('[data-recent-duplicate]').getAttribute('aria-disabled') === 'true' && /downloaded, not saved to a folder/.test(why) && await d.locator('.shell-recent-why').isVisible(), '(d) downloaded file: disabled, the reason in words', why);
        const before = await page.evaluate(() => window.__asked.length);
        await d.locator('[data-recent-duplicate]').click({ force: true }); await d.locator('[data-recent-duplicate]').focus(); await page.keyboard.press('Control+d'); await T(500);
        ok(await page.evaluate(() => window.__asked.length) === before && (await rows(page)).length === n, 'and it does nothing');
        await page.locator(ROOT).screenshot({ path: 'tmp/mw1558/' + app + '-tiles.png' });
        await page.locator(ROOT + ' [data-recent-view="list"]').click(); await T(500);
        await page.locator(ROOT).screenshot({ path: 'tmp/mw1558/' + app + '-list.png' });
        await page.locator(ROOT + ' [data-recent-view="tiles"]').click(); await T(500);

        // (c) with the focus in the model, Ctrl+D is still the app's duplicate
        if (app === 'cadcraft') {
          const count = () => page.evaluate(() => window.cadcraft.doc.all().length);
          for (const l of ['LINE', '0,0', '100,0', '']) { await page.evaluate((x) => { window.cadcraft.engine.text(x); }, l); await T(200); }
          await page.evaluate(() => { const c = window.cadcraft; c.host.setSelection(new Set(c.doc.all().map((e) => e.id))); document.activeElement?.blur(); });
          const c0 = await count();
          await page.keyboard.press('Control+d'); await T(500);
          for (const l of ['0,0', '0,50', '']) { await page.evaluate((x) => { window.cadcraft.engine.text(x); }, l); await T(200); }
          const c1 = await count();
          ok(c0 === 1 && c1 > c0, '(c) focus in the drawing: Ctrl+D still duplicates the selection', c0 + ' → ' + c1);
        } else {
          const took = await page.evaluate(() => {
            document.activeElement?.blur();
            const ev = new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', ctrlKey: true, bubbles: true, cancelable: true });
            (document.querySelector('canvas') || document.body).dispatchEvent(ev);
            return ev.defaultPrevented;
          });
          ok(took, '(c) focus in the model: the app still takes Ctrl+D');
        }
      }

      // (f) the Documents panel
      if (app !== 'modelcraft') {
        await load();
        await page.evaluate(vaultHelpers);
        await page.evaluate(() => window.__make('ProjectD', { 'sub/bracket.txt': 'BR' }, { 'loose.txt': 'LO' }));
        if (app === 'cadcraft') await page.evaluate(() => { window.cadcraft.engine.text('DOCUMENTS'); });
        else if (app === 'bimcraft') await page.locator('[data-vault-open]').first().evaluate((b) => b.click());
        else await page.locator('button[title^="Open the Documents panel"], [data-act="documents"], [data-cmd="documents"], [data-tb="documents"]').first().evaluate((b) => b.click());
        await page.locator(P).waitFor();
        await page.evaluate(() => window.__next('ProjectD'));
        await page.locator(P + ' [data-vault-pick]').click();
        await page.locator(P + ' .cc-vault-row').first().waitFor(); await T(800);
        await page.locator(P + ' [data-vault-dup="sub/bracket.txt"]').click(); await T(1200);
        let tree = await page.evaluate(() => window.__tree('ProjectD'));
        ok(tree['sub/bracket copy.txt'] === 'BR', '(f) "bracket copy" beside the original, same text', Object.keys(tree).join(' '));
        ok(await page.locator(P + ' .cc-vault-row', { hasText: 'bracket copy.txt' }).count() === 1, 'the list shows it');
        ok(await page.evaluate(() => document.activeElement?.closest('[data-vault-id]')?.textContent.includes('bracket copy.txt')), 'and it has the focus');
        await page.locator(P + ' .cc-vault-row', { hasText: 'sub/bracket.txt' }).first().locator('.cc-vault-name').focus().catch(async () => page.locator(P + ' .cc-vault-row .cc-vault-name').first().focus());
        await page.locator(P + ' [data-vault-dup="sub/bracket.txt"]').locator('xpath=ancestor::li[1]').locator('.cc-vault-name').focus();
        await page.keyboard.press('Control+d'); await T(1200);
        tree = await page.evaluate(() => window.__tree('ProjectD'));
        ok(tree['sub/bracket copy 2.txt'] === 'BR', 'Ctrl+D on the focused row: "bracket copy 2"', Object.keys(tree).join(' '));
        await page.locator(P + ' .cc-vault-untracked summary').click(); await T(400);
        await page.locator(P + ' [data-vault-dup="loose.txt"]').click(); await T(1200);
        tree = await page.evaluate(() => window.__tree('ProjectD'));
        ok(tree['loose copy.txt'] === 'LO' && await page.locator(P + ' [data-vault-dup="loose copy.txt"]').count() === 1, 'a file not in the vault: copied and listed', Object.keys(tree).join(' '));
        await page.locator(P).screenshot({ path: 'tmp/mw1558/' + app + '-documents.png' });
      }
      ok(!errors.length, 'no page or console errors', errors.slice(0, 5).join(' | '));
    } catch (e) { fail++; console.log('  FAIL ' + app + ' stopped: ' + e.message.split('\n').slice(0, 3).join(' | ')); await page.screenshot({ path: 'tmp/mw1558/' + app + '-stopped.png' }).catch(() => {}); }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
