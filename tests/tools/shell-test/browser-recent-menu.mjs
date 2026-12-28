#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-recent-menu.mjs — MW.1610: the menu of a recent-file row (right-click, menu key, Shift+F10, long press), Rename and Delete of the
 * file itself, F2 and Delete on a focused row. Full checks in /lab/cadcraft, /lab/partcraft, /lab/modelcraft; one right-click in the other
 * five apps. Files are real ones in the browser's private file system. Screenshots in tmp/mw1610/.
 *   node tools/shell-test/browser-recent-menu.mjs [app …]
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
const EXT = { cadcraft: '.dxf', partcraft: '.partcraft.json', modelcraft: '.modelcraft.json' };
const FULL = Object.keys(EXT), LIGHT = ['civilcraft', 'markupcraft', 'detailcraft', 'bimcraft', 'takeoffcraft'];
const APPS = process.argv.slice(2).length ? process.argv.slice(2) : [...FULL, ...LIGHT];
const ROOT = '[data-recent-files]', MENU = '[data-recent-menu]', ASK = 'dialog[data-recent-ask]';
const DXF = '0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n10\n0\nENDSEC\n0\nEOF\n';
fs.mkdirSync('tmp/mw1610', { recursive: true });

const seed = (page, app, ext, body) => page.evaluate(async ({ app, ext, body }) => {
  const dir = await navigator.storage.getDirectory();
  for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true });
  const make = async (name, text) => { const h = await dir.getFileHandle(name, { create: true }); const w = await h.createWritable(); await w.write(text); await w.close(); return h; };
  const a = await make('bracket' + ext, body), b = await make('other' + ext, 'OTHER');
  const c = document.createElement('canvas'); c.width = 40; c.height = 30; const x = c.getContext('2d'); x.fillStyle = '#c00'; x.fillRect(0, 0, 20, 30);
  const picture = await new Promise((r) => c.toBlob(r, 'image/png'));
  await new Promise((res, rej) => {
    const q = indexedDB.open('cadcraft-host', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('recent', { keyPath: 'id' }).createIndex('app', 'app');
    q.onsuccess = () => {
      const t = q.result.transaction('recent', 'readwrite'), s = t.objectStore('recent');
      s.clear();
      const t0 = Date.now() - 3600000;
      s.put({ id: 'seed0', app, name: a.name, size: body.length, lastModified: t0, path: null, handle: a, openedAt: t0, savedAt: t0, note: 'steel one', picture });
      s.put({ id: 'seed3', app, name: b.name, size: 5, lastModified: t0, path: null, handle: b, openedAt: t0 - 1000, savedAt: t0 - 1000 });
      s.put({ id: 'seed1', app, name: 'downloaded.dxf', size: 4, lastModified: t0, path: null, handle: null, openedAt: null, savedAt: t0 - 60000 });
      t.oncomplete = () => { q.result.close(); res(); };
      t.onerror = () => rej(t.error);
    };
  });
}, { app, ext, body });
const tree = (page) => page.evaluate(async () => { const out = {}; const dir = await navigator.storage.getDirectory(); for await (const [n, h] of dir.entries()) if (h.kind === 'file') out[n] = await (await h.getFile()).text(); return out; });
const names = (page) => page.evaluate(() => [...document.querySelectorAll('[data-recent-files] .shell-recent-row[data-recent] .shell-recent-name')].map((n) => n.textContent));
const row = (page, id) => page.locator(ROOT + ' [data-recent="' + id + '"]').first();
const rightClick = async (page, id) => { await row(page, id).evaluate((n) => n.scrollIntoView({ block: 'start' })); await page.waitForTimeout(200); await row(page, id).click({ button: 'right', position: { x: 30, y: 30 } }); };
const msgOf = (page, id) => row(page, id).locator('.shell-recent-msg').allInnerTexts().then((a) => a.join(' ').trim());
const items = (page) => page.locator(MENU + ' [role="menuitem"]').evaluateAll((l) => l.map((b) => ({ text: b.innerText.trim(), off: b.getAttribute('aria-disabled') === 'true', title: b.title })));
// the start card leaves once something is drawn or a file is open: show the list again for the keyboard and menu checks
const reveal = (page) => page.evaluate(() => { for (let n = document.querySelector('[data-recent-files]'); n && n !== document.body; n = n.parentElement) { n.hidden = false; n.removeAttribute('inert'); if (getComputedStyle(n).display === 'none') n.style.display = 'block'; if (getComputedStyle(n).visibility === 'hidden') n.style.visibility = 'visible'; } });

const browser = await launch({ webgl: true });
try {
  for (const app of APPS) {
    console.log('== /lab/' + app);
    const full = FULL.includes(app), ext = EXT[app] || '.dxf';
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', serviceWorkers: 'block' });
    await ctx.addCookies(labCookie());
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    const T = (ms = 500) => page.waitForTimeout(ms);
    const load = async () => { await page.goto(BASE + '/lab/' + app, { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector(ROOT + ' *', { state: 'attached', timeout: 30000 }).catch(() => {}); await T(2500); };
    try {
      await page.goto(BASE + '/lab/' + app, { waitUntil: 'load', timeout: 90000 }); await T(2500);
      await seed(page, app, ext, app === 'cadcraft' ? DXF : 'BRACKET-BYTES');
      await load();
      await row(page, 'seed0').waitFor({ state: 'attached' });
      if (!await row(page, 'seed0').isVisible()) { console.log('  note: the list is not on screen at start in this app; shown by the test'); await reveal(page); }

      // (a)
      await rightClick(page, 'seed0'); await T(300);
      let it = await items(page);
      ok(it.map((x) => x.text).join('|') === 'Open|Duplicate|Rename…|Delete…|Remove from this list' && await page.locator(MENU + ' [role="separator"]').count() === 1, '(a) right-click: the five items in order, a line before the last', JSON.stringify(it));
      const box = await page.locator(MENU).boundingBox();
      ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900, 'the menu is inside the window', JSON.stringify(box));
      await page.locator(MENU).screenshot({ path: 'tmp/mw1610/' + app + '-menu.png' });
      await page.keyboard.press('Escape'); await T(200);
      ok(await page.locator(MENU).count() === 0, 'Esc closes it');
      if (!full) { ok(!errors.length, 'no page or console errors', errors.slice(0, 4).join(' | ')); await ctx.close(); continue; }

      // (h)
      const open0 = row(page, 'seed0').locator('[data-recent-open]');
      for (const key of ['ContextMenu', 'Shift+F10']) {
        await open0.focus(); await page.keyboard.press(key); await T(300);
        ok(await page.locator(MENU).count() === 1, '(h) ' + key + ' on a focused row opens it');
        const f = () => page.evaluate(() => document.activeElement?.getAttribute('data-recent-act'));
        const a = await f(); await page.keyboard.press('ArrowDown'); const b = await f(); await page.keyboard.press('ArrowUp'); const c = await f();
        ok(a === 'open' && b === 'duplicate' && c === 'open', 'arrow keys move in the menu', [a, b, c].join(' '));
        await page.keyboard.press('Escape'); await T(200);
        ok(await page.locator(MENU).count() === 0 && await page.evaluate(() => document.activeElement?.getAttribute('data-recent-open')) === 'seed0', 'Esc: closed, focus back on the row');
      }
      await rightClick(page, 'seed0'); await page.mouse.click(5, 450); await T(300);
      ok(await page.locator(MENU).count() === 0, 'a click outside closes it');
      if (!await row(page, 'seed0').isVisible()) await reveal(page);

      // (b) rename
      await rightClick(page, 'seed0');
      await page.locator(MENU + ' [data-recent-act="rename"]').click(); await T(400);
      const input = page.locator(ROOT + ' [data-recent-rename="seed0"]');
      const sel = await input.evaluate((i) => i.value.slice(i.selectionStart, i.selectionEnd));
      ok(sel === 'bracket', 'Rename: a text box, the name without its ending selected', sel);
      await row(page, 'seed0').screenshot({ path: 'tmp/mw1610/' + app + '-rename.png' });
      await input.fill('other'); await input.press('Enter'); await T(800);
      let t = await tree(page);
      let said = await msgOf(page, 'seed0');
      ok(/A file with that name is already there/.test(said) && t['other' + ext] === 'OTHER' && t['bracket' + ext], '(c) the name of another file: refused in words, both unchanged', said);
      for (const [bad, re] of [['a/b', /cannot hold/], ['b.pdf', /ending of the file cannot be changed/]]) {
        await input.fill(bad); await input.press('Enter'); await T(500);
        said = await msgOf(page, 'seed0');
        ok(re.test(said) && Object.keys(await tree(page)).sort().join() === ['bracket' + ext, 'other' + ext].sort().join(), '(d) "' + bad + '" refused', said);
      }
      await input.press('Escape'); await T(300);
      ok(await input.count() === 0 && (await names(page)).includes('bracket' + ext), 'Esc leaves the box, nothing changed');
      await row(page, 'seed0').locator('[data-recent-open]').focus(); await page.keyboard.press('F2'); await T(400);
      await input.fill('Bracket two'); await input.press('Enter'); await T(1000);
      t = await tree(page);
      const newName = 'Bracket two' + ext;
      ok(t[newName] === (app === 'cadcraft' ? DXF : 'BRACKET-BYTES') && t['bracket' + ext] === undefined, '(b) (g) F2, renamed: the same bytes, the old name gone', Object.keys(t).join(' '));
      const r0 = row(page, 'seed0');
      ok(await r0.locator('.shell-recent-name').textContent() === newName && await r0.locator('.shell-recent-thumb img').count() === 1 && (await r0.locator('.shell-recent-note').textContent()) === 'steel one', '(b) the row shows the new name, keeps picture and description');
      ok((await names(page))[0] === newName, 'and its place in the list');

      // (e) delete
      await row(page, 'seed3').locator('[data-recent-open]').focus(); await page.keyboard.press('Delete'); await T(400);
      ok(await page.locator(ASK).count() === 1 && (await page.locator(ASK + ' p').innerText()) === 'Delete other' + ext + ' from this computer? The file itself is removed, not only this entry.', '(g) Delete on a focused row asks, naming the file');
      ok(await page.evaluate(() => document.activeElement?.textContent) === 'Keep it', 'the focus starts on Keep it');
      await page.locator(ASK).screenshot({ path: 'tmp/mw1610/' + app + '-ask.png' });
      await page.keyboard.press('Enter'); await T(500);
      ok(await page.locator(ASK).count() === 0 && (await tree(page))['other' + ext] === 'OTHER', '(e) Keep it: nothing changes');
      await rightClick(page, 'seed3');
      await page.locator(MENU + ' [data-recent-act="delete"]').click(); await T(300);
      await page.locator(ASK + ' [data-recent-delete-yes]').click(); await T(1000);
      ok((await tree(page))['other' + ext] === undefined && !(await names(page)).includes('other' + ext), '(e) Delete the file: gone from the folder and the list');

      // (f) no handle
      await rightClick(page, 'seed1'); await T(300);
      it = await items(page);
      ok(it.slice(0, 4).every((x) => x.off && /downloaded by the browser/.test(x.title)) && !it[4].off, '(f) a downloaded file: four items disabled with the reason', JSON.stringify(it));
      await page.locator(MENU + ' [data-recent-act="rename"]').click({ force: true }); await T(200);
      ok(await page.locator('[data-recent-rename]').count() === 0, 'and they do nothing');
      await page.locator(MENU + ' [data-recent-act="remove"]').click(); await T(700);
      ok(!(await names(page)).includes('downloaded.dxf'), '(f) Remove from this list works');

      // no remove() in the browser
      await page.evaluate(() => { window.__rm = FileSystemHandle.prototype.remove; delete FileSystemHandle.prototype.remove; });
      await rightClick(page, 'seed0'); await T(300);
      it = await items(page);
      ok(it[3].off && it[3].title === 'This browser does not let a page remove files', 'a browser without remove(): Delete disabled with the reason', it[3].title);
      await page.keyboard.press('Escape');
      await page.evaluate(() => { FileSystemHandle.prototype.remove = window.__rm; });

      // without move(): Save under the new name
      await page.evaluate((e) => {
        window.__mv = FileSystemFileHandle.prototype.move; delete FileSystemFileHandle.prototype.move;
        window.showSaveFilePicker = async (o) => (await navigator.storage.getDirectory()).getFileHandle(o.suggestedName, { create: true });
      });
      await row(page, 'seed0').locator('[data-recent-open]').focus(); await page.keyboard.press('F2'); await T(300);
      await input.fill('Bracket three'); await input.press('Enter'); await T(500);
      ok(await row(page, 'seed0').locator('[data-recent-save-under]').count() === 1 && (await tree(page))[newName] !== undefined, 'no move(): "Save under the new name" is offered, nothing changed yet');
      await row(page, 'seed0').locator('[data-recent-save-under]').click(); await T(1000);
      t = await tree(page);
      ok(t['Bracket three' + ext] === (app === 'cadcraft' ? DXF : 'BRACKET-BYTES') && t[newName] === undefined, 'written under the new name, the old file removed', Object.keys(t).join(' ') + ' / ' + await msgOf(page, 'seed0'));
      await page.evaluate(() => { FileSystemFileHandle.prototype.move = window.__mv; });

      // long press (touch pointer)
      await row(page, 'seed0').evaluate((li) => { const r = li.getBoundingClientRect(); li.querySelector('[data-recent-open]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + 20, clientY: r.top + 20 })); });
      await T(800);
      ok(await page.locator(MENU).count() === 1, 'long press opens the menu');
      await row(page, 'seed0').evaluate((li) => { const b = li.querySelector('[data-recent-open]'); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' })); b.click(); });
      await T(300);
      ok(await page.locator(MENU).count() === 1 && await row(page, 'seed0').locator('[data-recent-opening]').count() === 0, 'lifting the finger does not open the file');
      await page.keyboard.press('Escape'); await page.mouse.click(5, 450); await T(200);

      // (g) the drawing keeps its objects; (b) Open; (i) the open file
      await load(); if (!await row(page, 'seed0').isVisible()) await reveal(page);
      await row(page, 'seed0').locator('[data-recent-open]').click(); await T(3500);
      if (app === 'cadcraft') {
        const count = () => page.evaluate(() => window.cadcraft.doc.all().length);
        const n0 = await count();
        ok(n0 === 1, '(b) Open opens the renamed file (its one line)', String(n0));
        await page.evaluate(() => { const c = window.cadcraft; c.host.setSelection(new Set(c.doc.all().map((e) => e.id))); });
        await reveal(page);
        await row(page, 'seed0').locator('[data-recent-open]').focus(); await page.keyboard.press('Delete'); await T(500);
        const s = await msgOf(page, 'seed0');
        ok(/Close the file first/.test(s) && await page.locator(ASK).count() === 0 && await count() === n0, '(i) (g) the open file: Delete refused, the drawing keeps its objects', s + ' ' + await count());
        await page.keyboard.press('F2'); await T(500);
        ok(/Close the file first/.test(await msgOf(page, 'seed0')) && await page.locator('[data-recent-rename]').count() === 0, '(i) F2 refused too');
        // a row of another file: Delete asks, and the selection stays
        await page.evaluate(async () => { const h = await (await navigator.storage.getDirectory()).getFileHandle('spare.dxf', { create: true }); const w = await h.createWritable(); await w.write('x'); await w.close();
          await new Promise((res) => { const q = indexedDB.open('cadcraft-host', 1); q.onsuccess = () => { const t = q.result.transaction('recent', 'readwrite'); t.objectStore('recent').put({ id: 'spare', app: 'cadcraft', name: 'spare.dxf', size: 1, lastModified: 1, path: null, handle: h, openedAt: Date.now() - 500000, savedAt: null }); t.oncomplete = () => { q.result.close(); res(); }; }; });
          const { getHost } = await import('/assets/apps/cadcraft/dev/host.js'); getHost({ app: 'cadcraft' }).emit('recent'); });
        await T(700); await reveal(page);
        await row(page, 'spare').locator('[data-recent-open]').focus(); await page.keyboard.press('Delete'); await T(400);
        ok(await page.locator(ASK).count() === 1 && await count() === n0, '(g) Delete on another row asks; no object is deleted', String(await count()));
        await page.keyboard.press('Escape'); await T(400);
        ok(await page.locator(ASK).count() === 0 && (await tree(page))['spare.dxf'] === 'x', 'Esc on the question keeps the file');
        await row(page, 'spare').locator('[data-recent-open]').focus(); await page.keyboard.press('F2'); await T(300);
        await page.keyboard.press('Delete'); await T(200);
        ok(await count() === n0, '(g) F2 then typing in the box: no object deleted', String(await count()));
        await page.keyboard.press('Escape');
      } else {
        const s = await msgOf(page, 'seed0').catch(() => '');
        ok(!/moved or deleted|did not allow/.test(s), '(b) Open reads the renamed file', s);
        await reveal(page);
        const gone = await page.locator(ROOT + ' [data-recent="seed0"]').count();
        if (gone) {
          await row(page, 'seed0').locator('[data-recent-open]').focus(); await page.keyboard.press('F2'); await T(600);
          console.log('  note: after Open of a file the app cannot read: ' + (await msgOf(page, 'seed0') || '(box open: the app did not take the file)'));
          await page.keyboard.press('Escape');
        }
      }
      // (i) (g) PartCraft with a real part open
      if (app === 'partcraft') {
        const body = fs.readFileSync('public_html/assets/apps/partcraft/dev/samples/sample-bracket.partcraft.json', 'utf8');
        await seed(page, app, ext, body); await load();
        await row(page, 'seed0').locator('[data-recent-open]').click(); await T(5000);
        const count = () => page.evaluate(() => window.partcraft.part?.features?.length || 0);
        const n0 = await count();
        ok(n0 > 0, '(b) Open reads a real part', n0 + ' features');
        await reveal(page);
        const open = row(page, 'seed0').locator('[data-recent-open]');
        for (const key of ['Delete', 'F2']) {
          await open.focus(); await page.keyboard.press(key); await T(600);
          ok(/Close the file first/.test(await msgOf(page, 'seed0')) && await page.locator(ASK + ', [data-recent-rename]').count() === 0, '(i) ' + key + ' on the open part: refused', await msgOf(page, 'seed0'));
        }
        ok(await count() === n0 && (await tree(page))['bracket' + ext] === body, '(g) (i) the part keeps its features, the file is untouched', String(await count()));
      }
      const real = errors.filter((e) => !(app !== 'cadcraft' && /bracket|JSON|parse|Unexpected token/i.test(e)));
      ok(!real.length, 'no page or console errors', real.slice(0, 4).join(' | '));
    } catch (e) { fail++; console.log('  FAIL ' + app + ' stopped: ' + e.message.split('\n').slice(0, 4).join(' | ')); await page.screenshot({ path: 'tmp/mw1610/' + app + '-stopped.png' }).catch(() => {}); }
    await ctx.close().catch(() => {});
  }
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
