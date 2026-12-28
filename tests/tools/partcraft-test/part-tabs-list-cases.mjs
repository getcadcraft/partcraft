/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-tabs-list-cases.mjs: MW.1556 on the page (browser-part-tabs.mjs --list): several files opened at once, each in its own tab.
 * Files are real file handles in the page's private file system, handed out by a stand-in for the browser's file picker, so the
 * app's own Open (Ctrl+O), Save and drop run as for a person. Every case has a fresh browser context (no tabs, no recovery copies).
 */
import { quietInit, BASE } from './browser-harness.mjs';

export async function listCases(h, { P, F }) {
  const { ok } = h;
  const part = (name) => { const p = F.bracket({ name: 'x' }); p.name = name; return P.toJSON(p); };
  const cube = () => { const v = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
    const q = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    return 'solid c\n' + q.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]).map((t) => 'facet normal 0 0 0\nouter loop\n' + t.map((i) => 'vertex ' + v[i].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid c\n'; };
  const state = await h.ctx.storageState();
  const problems = [];
  let ctx = null, page = null;
  const fresh = async (query = '') => {
    if (ctx) await ctx.close();
    ctx = await h.browser.newContext({ viewport: { width: 1200, height: 850 }, storageState: state });
    await quietInit(ctx);
    await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); } catch { /* no storage */ } });
    page = await ctx.newPage();
    watch(page);
    await page.goto(BASE + '/lab/partcraft' + query, { waitUntil: 'load' });
    await ready();
  };
  const watch = (p) => { p.on('pageerror', (e) => problems.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/status of 429|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); }); };
  const ready = async () => { await page.waitForFunction(() => window.partcraft?.built, null, { timeout: 60000 }); await page.evaluate(() => window.partcraft.built()); await page.waitForTimeout(500); };
  /** What the next picker answers: [name, text] pairs written to the page's private file system (kept by name, so a second pick is the same file). */
  const offer = (files) => page.evaluate(async (list) => {
    const dir = await navigator.storage.getDirectory(), out = [];
    for (const [name, text] of list) {
      const fh = await dir.getFileHandle(name, { create: true });
      if (text !== null) { const w = await fh.createWritable(); await w.write(text); await w.close(); }
      out.push(fh);
    }
    window.__picks = [];
    window.showOpenFilePicker = async (o) => { window.__picks.push(!!o.multiple); return out; };
  }, files);
  const read = (name) => page.evaluate(async (n) => (await (await (await navigator.storage.getDirectory()).getFileHandle(n)).getFile()).text(), name);
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('[data-ptab-open]')].map((b) => b.querySelector('.pc-ptab-name').textContent + (b.getAttribute('aria-selected') === 'true' ? '*' : '') + (b.querySelector('[data-ptab-dirty]') ? '!' : '')).join(','));
  const list = () => page.evaluate(() => document.querySelector('dialog[open] [data-open-list]')?.textContent || '');
  const statusLine = () => page.evaluate(() => document.querySelector('[data-status]').textContent);
  const cur = () => page.evaluate(() => ({ name: window.partcraft.part.name, undo: window.partcraft.undoDepth, n: window.partcraft.part.features.length }));
  const ctrlO = async () => { await page.locator('[data-gl]').focus(); await page.keyboard.press('Control+o'); };
  const settled = async (want) => { await page.waitForFunction((w) => [...document.querySelectorAll('[data-ptab-open]')].length === w, want, { timeout: 60000 }).catch(() => {}); await page.evaluate(() => window.partcraft.built()); await page.waitForTimeout(900); };
  const closeList = () => page.click('dialog[open] button[data-key="cancel"]');
  const clickTab = async (name) => { await page.locator('[data-ptab-open]', { has: page.locator('.pc-ptab-name', { hasText: new RegExp('^' + name + '$') }) }).click(); await page.waitForFunction((n) => window.partcraft.part.name === n, name, { timeout: 30000 }).catch(async (e) => { throw new Error('tab ' + name + ': tabs ' + await tabs() + ' front ' + JSON.stringify(await cur()) + ' status ' + await statusLine()); }); await page.evaluate(() => window.partcraft.built()); await page.waitForTimeout(300); };
  const rename = (n) => page.evaluate((x) => window.partcraft.commit('Rename', () => { window.partcraft.part.name = x; }), n);
  const drop = (files) => page.evaluate((list) => {
    const dt = new DataTransfer();
    for (const [name, text] of list) dt.items.add(new File([text], name));
    const stage = document.querySelector('[data-stage]');
    stage.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, files);

  if (process.env.PC_LIST !== 'desktop') {
  console.log('\n== a. three part files by Ctrl+O: three tabs in order, the first in front, own undo');
  await fresh();
  await offer([['Ant.partcraft.json', part('Ant')], ['Bee.partcraft.json', part('Bee')], ['Cat.partcraft.json', part('Cat')]]);
  await ctrlO(); await settled(3);
  ok(await page.evaluate(() => window.__picks.join() === 'true'), 'the picker was asked for several files');
  ok(await tabs() === 'Ant*,Bee,Cat', 'three tabs, Ant in front: ' + await tabs());
  ok(/Opened 3 files\./.test(await statusLine()) && !(await list()), 'one status line: ' + await statusLine());
  await h.browser && await page.screenshot({ path: h.OUT + '/mw1556-1-three.png' });
  await rename('Ant2'); await page.waitForTimeout(400);
  await clickTab('Bee');
  ok((await cur()).undo === 0, 'Bee has no undo step of Ant');
  await rename('Bee2'); await page.waitForTimeout(500);
  await clickTab('Ant2');
  ok((await cur()).undo === 1, 'Ant keeps its one undo step');
  console.log('\n== h. reload: recovery copies come back as tabs');
  await clickTab('Bee2'); await rename('Bee3'); await clickTab('Cat'); await rename('Cat3'); await page.waitForTimeout(3800);
  await page.close();
  page = await ctx.newPage(); watch(page);
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' });
  await page.waitForSelector('[data-autosave-dialog]', { timeout: 20000 });
  const rec = await page.textContent('[data-autosave-dialog]');
  ok(/Bee3/.test(rec) && /Cat3/.test(rec), 'Recover lists both changed files: ' + rec.replace(/\s+/g, ' ').trim().slice(0, 120));
  for (const r of await page.$$('[data-autosave-dialog] [data-autosave-recover]')) { if (await r.isVisible()) { await r.click().catch(() => {}); await page.waitForTimeout(1800); } }
  ok(/Bee3/.test(await tabs()) && /Cat3/.test(await tabs()), 'both are tabs: ' + await tabs());

  console.log('\n== b. one of three cannot be read');
  await fresh();
  await offer([['Ant.partcraft.json', part('Ant')], ['Broken.partcraft.json', 'this is not a part'], ['Cat.partcraft.json', part('Cat')]]);
  await ctrlO(); await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 60000 });
  ok(await tabs() === 'Ant*,Cat', 'two tabs: ' + await tabs());
  ok(/Opened 2 files\./.test(await list()) && /Could not open Broken\.partcraft\.json: .{5,}/.test(await list()), 'the third is named with its reason: ' + await list());
  ok(await page.evaluate(() => document.querySelectorAll('dialog[open]').length) === 1, 'one list, no other box');
  await page.screenshot({ path: h.OUT + '/mw1556-2-bad.png' });
  await closeList();

  console.log('\n== b2. a mesh file and an unknown kind among them');
  await fresh();
  await offer([['Ant.partcraft.json', part('Ant')], ['cube.stl', cube()], ['notes.txt', 'hello'], ['cut.stl', 'solid x\nendsolid x\n'], ['Cat.partcraft.json', part('Cat')]]);
  await ctrlO();
  await page.waitForSelector('dialog[open] [data-mesh-import]', { timeout: 60000 });
  ok(true, 'the mesh file asks its own units question, as it does alone');
  await page.click('dialog[open] button.is-primary');
  await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 60000 });
  ok((await tabs()).replace(/!/g, '') === 'Ant*,cube,Cat', 'tabs: ' + await tabs() + ' (the mesh in a part of its own, nothing left of the two that failed)');
  ok(/notes\.txt/.test(await list()) && /cut\.stl/.test(await list()) && /Opened 3 files/.test(await list()), 'both named: ' + await list());
  await closeList();
  await clickTab('cube');
  ok((await cur()).n === 1, 'the mesh tab holds one body; ' + (await cur()).n);
  await clickTab('Ant');
  ok((await cur()).n > 0, 'Ant was not given the mesh');

  console.log('\n== b3. a mesh whose question is canceled leaves no tab');
  await fresh();
  await offer([['Ant.partcraft.json', part('Ant')], ['cube.stl', cube()]]);
  await ctrlO();
  await page.waitForSelector('dialog[open] [data-mesh-import]', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 60000 });
  ok((await tabs() === '' || await tabs() === 'Ant*') && (await cur()).name === 'Ant', 'Ant alone in front: ' + await tabs() + ' ' + (await cur()).name);
  ok(/cube\.stl/.test(await list()), 'named: ' + await list());
  await closeList();

  console.log('\n== c. ten open, choose four');
  await fresh();
  for (let i = 1; i <= 10; i++) { await page.evaluate(([t, n]) => window.partcraft.openText(t, n), [part('Ten' + i), 'Ten' + i + '.partcraft.json']); await page.evaluate(() => window.partcraft.built()); }
  await page.waitForTimeout(600);
  const before = (await tabs()).replace(/\*/g, '');
  await offer([['W.partcraft.json', part('Wun')], ['X.partcraft.json', part('Xray')], ['Y.partcraft.json', part('Yak')], ['Z.partcraft.json', part('Zed')]]);
  await ctrlO(); await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 60000 });
  const after = (await tabs()).replace(/\*/g, '').split(',');
  ok(after.length === 12 && before.split(',').every((n) => after.includes(n)), 'twelve tabs, the ten untouched: ' + after.join());
  ok(/Opened 2 files/.test(await list()) && /Y\.partcraft\.json, Z\.partcraft\.json/.test(await list()) && /12/.test(await list()), 'two named as not fitting: ' + await list());
  ok(/Wun\*/.test(await tabs()), 'the first new one is in front');
  await closeList();

  console.log('\n== d. one already open and one new');
  await fresh();
  await offer([['Ant.partcraft.json', part('Ant')], ['Bee.partcraft.json', part('Bee')]]);
  await ctrlO(); await settled(2);
  await clickTab('Bee');
  await offer([['Ant.partcraft.json', null], ['Dog.partcraft.json', part('Dog')]]);
  await ctrlO(); await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 60000 });
  ok(await tabs() === 'Ant,Bee,Dog*', 'the new one opens, the old one is not doubled: ' + await tabs());
  ok(/Already open: Ant\.partcraft\.json/.test(await list()), await list());
  await closeList();
  await offer([['Ant.partcraft.json', null], ['Bee.partcraft.json', null]]);
  await ctrlO(); await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 30000 });
  ok(await tabs() === 'Ant*,Bee,Dog', 'all already open: the first of them comes to the front: ' + await tabs());
  await closeList();

  console.log('\n== f. one file through Open: as before (the same file again opens again)');
  await offer([['Ant.partcraft.json', null]]);
  await ctrlO(); await settled(4);
  ok((await tabs()).split(',').length === 4 && !(await list()), 'one file: a fourth tab, no report: ' + await tabs());

  console.log('\n== e. drop two part files: two tabs; drop two STEP files: the batch box');
  await fresh();
  await drop([['Ant.partcraft.json', part('Ant')], ['Bee.partcraft.json', part('Bee')]]); await settled(2);
  ok(await tabs() === 'Ant*,Bee', 'two tabs from a drop: ' + await tabs());
  await drop([['Ant.partcraft.json', part('Ant')], ['Cat.partcraft.json', part('Cat')]]); await settled(4);
  ok(await tabs() === 'Ant,Bee,Ant*,Cat' || (await tabs()).split(',').length === 4, 'a dropped file has no handle, so it opens again: ' + await tabs());
  await drop([['one.step', 'ISO-10303-21;'], ['two.step', 'ISO-10303-21;']]);
  await page.waitForSelector('dialog[open]', { timeout: 30000 });
  const dlg = await page.evaluate(() => document.querySelector('dialog[open]').textContent);
  ok(/one\.step/.test(dlg) && (await tabs()).split(',').length === 4, 'STEP files dropped: the batch box, no new tab: ' + dlg.replace(/\s+/g, ' ').slice(0, 90));

  console.log('\n== the fallback input takes several');
  await fresh();
  ok(await page.evaluate(() => document.querySelector('[data-file]').multiple), 'the plain file input takes several');
  await page.setInputFiles('[data-file]', [{ name: 'Ant.partcraft.json', mimeType: 'application/json', buffer: Buffer.from(part('Ant')) }, { name: 'Bee.partcraft.json', mimeType: 'application/json', buffer: Buffer.from(part('Bee')) }]);
  await settled(2);
  ok(await tabs() === 'Ant*,Bee', 'two tabs: ' + await tabs());

  console.log('\n== inside another program: only the first opens, said');
  await fresh('?embed=1');
  await offer([['Ant.partcraft.json', part('Ant')], ['Bee.partcraft.json', part('Bee')]]);
  await ctrlO(); await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 60000 });
  ok((await cur()).name === 'Ant' && await tabs() === '' && /Bee\.partcraft\.json/.test(await list()), 'only Ant opened: ' + await list());

  }
  console.log('\n== g. and the desktop hand-over, with a stand-in for the desktop bridge: launch files, Open, files handed over, Save in place');
  if (ctx) await ctx.close();
  ctx = await h.browser.newContext({ viewport: { width: 1200, height: 850 }, storageState: state });
  await quietInit(ctx);
  await ctx.addInitScript((disk) => {
    const files = new Map(Object.entries(disk)), enc = new TextEncoder(), dec = new TextDecoder();
    window.__disk = files; window.__dlg = [];
    window.cadcraftDesktop = {
      version: 1,
      openDialog: async (o) => { window.__dlg.push(!!o.multiple); return window.__answer || null; },
      saveDialog: async () => null,
      readFile: async (p) => enc.encode(files.get(p)),
      writeFile: async (p, bytes) => { files.set(p, dec.decode(bytes)); },
      stat: async (p) => (files.has(p) ? { size: files.get(p).length, mtime: 1 } : null),
      launchFiles: async () => { const l = window.__launched ? [] : ['/w/Ant.partcraft.json', '/w/Bee.partcraft.json']; window.__launched = true; return l; },
      onOpenFiles: (fn) => { window.__hand = fn; },
    };
  }, Object.fromEntries(['Ant', 'Bee', 'Cat', 'Dog'].map((n) => ['/w/' + n + '.partcraft.json', part(n)])));
  page = await ctx.newPage(); watch(page);
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' }); await ready(); await settled(2);
  ok(await tabs() === 'Ant*,Bee', 'two files the app was started with: two tabs: ' + await tabs());
  await page.evaluate(() => { window.__hand(['/w/Cat.partcraft.json', '/w/Ant.partcraft.json', '/w/Dog.partcraft.json']); });   // not awaited: it ends when the report is closed
  await page.waitForSelector('dialog[open] [data-open-list]', { timeout: 30000 });
  ok((await tabs()).split(',').length === 4 && /Cat\*/.test(await tabs()), 'files handed over: the new ones open, the open one is not doubled: ' + await tabs() + ' | ' + await list());
  await closeList();
  await rename('Cat2'); await clickTab('Bee'); await rename('Bee2');
  await page.evaluate(() => window.partcraft.run('save')); await page.waitForTimeout(1500);
  await clickTab('Cat2'); await page.evaluate(() => window.partcraft.run('save')); await page.waitForTimeout(1500);
  const disk = await page.evaluate(() => Object.fromEntries(window.__disk));
  ok(/"Bee2"/.test(disk['/w/Bee.partcraft.json']) && /"Cat2"/.test(disk['/w/Cat.partcraft.json']) && /"Ant"/.test(disk['/w/Ant.partcraft.json']) && /"Dog"/.test(disk['/w/Dog.partcraft.json']), 'Save in each tab wrote that tab\'s own file and no other');

  ok(problems.length === 0, 'no console errors: ' + JSON.stringify(problems).slice(0, 500));
  await ctx.close();
}
