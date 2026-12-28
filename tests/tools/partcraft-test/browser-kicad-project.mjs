#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-kicad-project.mjs — MW.1423 on /lab/partcraft: a board project as a dropped folder (a real directory drop), as one zip (dropped and
 * opened), by its project file (asks for the folder), with two boards (asks which), a zip of STEP files with no board (Open many STEP files),
 * one Undo, save and reopen, copper layers keeping the models, and a folder of .x3d models in the old models box.
 *   tools/gpu-remote/run.sh --session mw1423 --lab -- tools/partcraft-test/browser-kicad-project.mjs
 */
// gpu-with: tools/partcraft-test/kicad-project-fixture.mjs tools/partcraft-test/kicad-step-fixture.mjs public_html/assets/apps/partcraft/dev/export.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
import { boxStep, MODEL_BOARD } from './kicad-step-fixture.mjs';
import { PROJECT, BOARD, SIZE_A, SIZE_B, SIZE_CHIP } from './kicad-project-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../tmp/shots/partcraft-kicad-project');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const write = (root, files) => { for (const [p, b] of files) { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); } return root; };
const demo = write(path.join(OUT, 'demo'), PROJECT());
const two = write(path.join(OUT, 'two'), [...PROJECT(), ['old.kicad_pcb', BOARD.replace('60 40', '80 50')]]);
const x3dDir = write(path.join(OUT, 'x3d'), [['r_0805.x3d', '<?xml version="1.0"?><X3D><Scene><Shape><IndexedFaceSet coordIndex="0 2 3 1 -1 4 5 7 6 -1 0 1 5 4 -1 2 6 7 3 -1 0 4 6 2 -1 1 3 7 5 -1"><Coordinate point="0 0 0, 1 0 0, 0 1 0, 1 1 0, 0 0 1, 1 0 1, 0 1 1, 1 1 1"/></IndexedFaceSet></Shape></Scene></X3D>']]);

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); delete window.showOpenFilePicker; delete window.showSaveFilePicker; delete window.showDirectoryPicker; } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = []; let n429 = 0;
page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() < 400) return; if (r.status() === 429) { n429++; return; } if (!/addons\/print3d\/lang\//.test(r.url())) problems.push('http ' + r.status() + ' ' + r.url()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const fresh = async () => {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.built, null, { timeout: 120000 });
  await page.evaluate(() => window.partcraft.built());
};
const built = () => page.evaluate(() => window.partcraft.built());
const summary = () => page.evaluate(() => { const p = window.partcraft; return { types: p.part.features.map((f) => f.type + ':' + f.name), vol: p.regen.stats?.volume || 0, bad: [...p.regen.results.values()].filter((r) => r.status !== 'ok').length }; });
const imports = (s) => s.types.filter((x) => x.startsWith('import:')).map((x) => x.slice(7)).join();
const okBtn = () => page.click('dialog[open] button[data-key="cancel"]');
/** A real drop of paths of this machine on the 3D view (a directory stays a directory). */
const drop = async (paths) => {
  const cdp = await ctx.newCDPSession(page);
  const box = await (await page.$('[data-stage]')).boundingBox();
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2, data: { items: [], files: paths, dragOperationsMask: 1 } };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, ...at });
  await cdp.detach();
};
/** The board report (copper layers choice), then the project report → its text. */
const onePart = async () => {   // MW.1644: Open as
  await page.waitForSelector('dialog[open] [data-board-open-as]', { timeout: 90000 });
  await page.check('dialog[open] [data-board-as="part"]'); await page.click('dialog[open] button[data-key="open"]');
};
const reports = async (name, { layers = false } = {}) => {
  await onePart();
  await page.waitForSelector('dialog[open] [data-kicad-report]', { timeout: 90000 });
  if (layers) { await page.check('dialog[open] [data-kicad-layers]'); await page.waitForFunction(() => /\d/.test(document.querySelector('dialog[open] [data-kicad-layers-note]')?.textContent || '')); }
  await okBtn();
  if (layers) { await page.waitForSelector('dialog[open] .pc-dialog-text', { timeout: 90000 }); await okBtn(); }
  await page.waitForSelector('dialog[open] [data-kicad-project-report]', { timeout: 90000 });
  const text = await page.$eval('dialog[open] [data-kicad-project-report]', (e) => e.textContent);
  await shot(name);
  await okBtn();
  await built();
  return text;
};
const want = 60 * 40 * 1.6 + SIZE_A + SIZE_B + SIZE_CHIP + 4 * 2 * 1;   // board, three models, one box of X1
const good = async (rep, label) => {
  ok(/From the project by path \(3\): J1, J2, U1\./.test(rep) && /Left as boxes \(1\): X1 \(no model file named nowhere\.step is in the project\)/.test(rep) && !/by name/.test(rep), label + ' report: ' + rep);
  const s = await summary();
  ok(imports(s) === 'J1,J2,U1' && s.bad === 0, label + ': ' + s.types.join(' '));
  return s;
};

try {
  await fresh();
  console.log(await machine(page));
  // ---- 1: the folder, dropped
  await drop([demo]);
  const s1 = await good(await reports('01-folder'), 'folder');
  const want1 = s1.vol;
  ok(s1.vol > 60 * 40 * 1.6 + SIZE_A + SIZE_B + SIZE_CHIP, 'volume ' + s1.vol.toFixed(1) + ' (board + three models + the box; ' + want.toFixed(0) + ' with a 1 mm box)');
  ok(!(await page.$('dialog[open]')), 'no second models question');
  await shot('02-placed');
  await page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.__saved = P.toJSON(window.partcraft.part); });
  await page.click('.pc-tools [data-cmd="undo"]'); await page.waitForTimeout(1500); await built();
  const u = await summary();
  ok(u.types.length === 0, 'one Undo removes the board: ' + u.types.length + ' features');
  await page.evaluate(async () => { await window.partcraft.openText(window.__saved, 'demo.partcraft.json'); await window.partcraft.built(); });
  const s2 = await summary();
  ok(imports(s2) === 'J1,J2,U1' && s2.bad === 0 && Math.abs(s2.vol - want1) < 0.5, 'saved and reopened: volume ' + s2.vol.toFixed(1));

  // ---- 2: the same folder as one zip, dropped, and through File > Open
  const zipB64 = await page.evaluate(async (files) => {
    const { zipStored } = await import('/assets/apps/partcraft/dev/export.js');
    const u8 = new Uint8Array(zipStored(files.map(([name, body]) => ({ name: 'demo/' + name, data: new TextEncoder().encode(body) }))));
    let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s);
  }, PROJECT());
  const zipPath = path.join(OUT, 'demo.zip'); fs.writeFileSync(zipPath, Buffer.from(zipB64, 'base64'));
  await fresh();
  await drop([zipPath]);
  const s3 = await good(await reports('03-zip-drop'), 'zip dropped');
  ok(Math.abs(s3.vol - want1) < 0.5, 'zip: the same volume ' + s3.vol.toFixed(1));
  await fresh();
  await page.setInputFiles('[data-file]', zipPath);
  await good(await reports('04-zip-open'), 'zip opened');

  // ---- 3: a zip of STEP files with no board
  const stepZip = await page.evaluate(async (body) => {
    const { zipStored } = await import('/assets/apps/partcraft/dev/export.js');
    const u8 = new Uint8Array(zipStored([{ name: 'a.step', data: new TextEncoder().encode(body) }, { name: 'b.step', data: new TextEncoder().encode(body) }]));
    let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s);
  }, boxStep('a', [0, 0, 0], [1, 1, 1]));
  const stepZipPath = path.join(OUT, 'steps.zip'); fs.writeFileSync(stepZipPath, Buffer.from(stepZip, 'base64'));
  await fresh();
  await drop([stepZipPath]);
  await page.waitForSelector('dialog[open][data-step-batch]');
  ok(/steps\.zip|a\.step/.test(await page.$eval('dialog[open][data-step-batch]', (e) => e.textContent)), 'a zip of STEP files: the Open many STEP files window');
  await shot('05-step-zip');

  // ---- 4: the project file alone asks for the folder
  await fresh();
  await page.setInputFiles('[data-file]', path.join(demo, 'demo.kicad_pro'));
  await page.waitForSelector('dialog[open] [data-kicad-project]');
  ok(/demo\.kicad_pro is a project file\. The board is in the same folder/.test(await page.$eval('dialog[open] [data-kicad-project]', (e) => e.textContent)), 'the project file: asks for the folder');
  await shot('06-ask-folder');
  await page.setInputFiles('dialog[open] [data-kicad-project-folder-input]', demo);
  await good(await reports('07-from-pro'), 'by project file');

  // ---- 5: two boards
  await fresh();
  await drop([two]);
  await page.waitForSelector('dialog[open] [data-kicad-boards]');
  const boards = await page.$$eval('dialog[open] [data-kicad-boards] label', (l) => l.map((x) => x.textContent.trim()));
  ok(boards.join() === 'two/demo.kicad_pcb,two/old.kicad_pcb' && (await page.isChecked('dialog[open] [data-kicad-boards] input[value="0"]')), 'asks which board, the project’s own first: ' + boards.join(', '));
  await shot('08-two-boards');
  await page.check('dialog[open] [data-kicad-boards] input[value="1"]');
  await page.click('dialog[open] button[data-key="open"]');
  await reports('09-second-board');
  const s5 = await summary();
  ok(s5.vol > 80 * 50 * 1.6 && imports(s5) === 'J1,J2,U1', 'the second board opened (80 x 50): ' + s5.vol.toFixed(0));

  // ---- 6: copper layers keep the models
  await fresh();
  await drop([demo]);
  await reports('10-layers', { layers: true });
  const s6 = await summary();
  ok(s6.types.filter((x) => /^import:(J1|J2|U1)$/.test(x)).length === 3 && s6.bad === 0, 'with copper and mask layers the models stay: ' + s6.types.join(' '));

  // ---- 7: a folder with only .x3d models in the old models box
  await fresh();
  await page.setInputFiles('[data-file]', { name: 'demo.kicad_pcb', mimeType: 'text/plain', buffer: Buffer.from(MODEL_BOARD) });
  await onePart();
  await page.waitForSelector('dialog[open] [data-kicad-report]'); await okBtn();
  await page.waitForSelector('dialog[open] [data-kicad-models]');
  await page.setInputFiles('dialog[open] [data-kicad-folder-input]', x3dDir);
  await page.waitForFunction(() => /from VRML/.test(document.querySelector('dialog[open] .pc-dialog-text')?.textContent || ''), null, { timeout: 90000 });
  await okBtn(); await built();
  ok(imports(await summary()) === 'R1', 'a folder with only .x3d files places R1');
  // ---- 8: a reload before saving: the recovery copy holds the placed board
  await fresh();
  await page.evaluate(() => indexedDB.databases?.().then((l) => Promise.all(l.filter((d) => /autosave/i.test(d.name)).map((d) => new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = () => r(); })))));
  await fresh();
  await drop([demo]);
  await reports('11-recover');
  await page.waitForTimeout(8000);
  await fresh();
  const rec = page.getByRole('button', { name: 'Recover', exact: true }).first();
  await rec.waitFor(); await shot('12-offer'); await rec.click();
  await page.waitForTimeout(3000); await built();
  const s8 = await summary();
  ok(imports(s8) === 'J1,J2,U1' && s8.bad === 0, 'reload before saving, Recover: the board and its models are back: ' + s8.types.join(' '));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join('; ') : ''));
  if (n429) console.log('  (' + n429 + ' lines with status 429 set aside)');
} catch (e) { fail++; console.log('  FAIL threw: ' + (e && e.stack || e)); try { await shot('failed'); } catch { /* page gone */ } }
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
