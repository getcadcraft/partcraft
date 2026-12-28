#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-kicad-asm.mjs — MW.1644 on /lab/partcraft: a board project opened as an assembly with Exact Solids on: the tree, one part for a model
 * used four times, the exact faces (Measure on a drill wall and a rounded corner, a slot), Export STEP and the file read back, one Undo, the
 * same board as one part, the add-on off and on again, and the single board file with models picked afterwards.
 *   node tools/partcraft-test/browser-kicad-asm.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
import { ASM_PROJECT, asmBoard, PIN, CONN } from './kicad-asm-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../tmp/shots/partcraft-kicad-asm');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const write = (root, files) => { for (const [p, b] of files) { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); } return root; };
const demo = write(path.join(OUT, 'demo'), ASM_PROJECT());
const models = write(path.join(OUT, 'models'), [['pin.step', PIN], ['conn.step', CONN]]);

const browser = await launch({ webgl: true });
const problems = [];
const open = async (exactOn) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript((on) => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': on } })); delete window.showOpenFilePicker; delete window.showSaveFilePicker; delete window.showDirectoryPicker; } catch { /* no storage */ } }, exactOn);
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.built, null, { timeout: 120000 });
  await page.evaluate(() => window.partcraft.built());
  if (exactOn) await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 });
  return { ctx, page };
};
let page, ctx;
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const okBtn = () => page.click('dialog[open] button[data-key="cancel"]');
const drop = async (paths) => {
  const cdp = await ctx.newCDPSession(page);
  const box = await (await page.$('[data-stage]')).boundingBox();
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2, data: { items: [], files: paths, dragOperationsMask: 1 } };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, ...at });
  await cdp.detach();
};
const openAs = async (as, name) => {
  await page.waitForSelector('dialog[open] [data-board-open-as]', { timeout: 90000 });
  if (name) { ok(await page.isChecked('dialog[open] [data-board-as="asm"]'), 'Open as: assembly is the start value'); await shot(name); }
  await page.check(`dialog[open] [data-board-as="${as}"]`);
  await page.click('dialog[open] button[data-key="open"]');
};
const projectReports = async (name) => {
  await page.waitForSelector('dialog[open] [data-kicad-report]', { timeout: 120000 });
  const first = await page.$eval('dialog[open] [data-kicad-report]', (e) => e.textContent);
  await okBtn();
  await page.waitForSelector('dialog[open] [data-kicad-project-report]', { timeout: 90000 });
  const second = await page.$eval('dialog[open] [data-kicad-project-report]', (e) => e.textContent);
  if (name) await shot(name);
  await okBtn();
  return [first, second];
};
const asmState = async () => {
  await page.evaluate(() => window.partcraft.asmBuilt());
  return page.evaluate(() => {
    const p = window.partcraft, a = p.asm;
    if (!a) return null;
    const parts = Object.entries(a.parts).map(([pid, x]) => { const b = p.asmBuilds.get(pid); return { pid, name: x.name, n: a.instances.filter((i) => i.part === pid).length, exact: b?.krn ? (b.krn.fallback ? 'fallback' : b.krn.method) : 'mesh', tris: b?.mesh?.indices.length / 3, bad: [...(b?.results?.values() || [])].filter((r) => r.status !== 'ok').length }; });
    return { names: a.instances.map((i) => i.name), parts, board: parts[0] };
  });
};
const view = (dir) => page.evaluate((d) => { const v = window.partcraft.view, V3 = v.camera.position.constructor; v.lookAlong(new V3(...d).normalize(), new V3(0, 1, 0)); v.camera.updateMatrixWorld(true); }, dir);
const screen = (p) => page.evaluate((p) => { const v = window.partcraft.view; v.camera.updateMatrixWorld(true); const q = new v.camera.position.constructor(...p).project(v.camera), r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
/** The view centered on a point and drawn six times larger. */
const zoom = (p) => page.evaluate((p) => { const v = window.partcraft.view, c = v.camera, t = v.controls.target, d = new c.position.constructor(...p).sub(t); t.add(d); c.position.add(d); c.zoom *= 6; c.updateProjectionMatrix(); c.updateMatrixWorld(true); v.render?.(); v.invalidate?.(); }, p);
const TREE = 'Board,P1,P2,P3,P4,S1,J1,X1';

try {
  ({ ctx, page } = await open(true));
  console.log(await machine(page));
  await drop([demo]);
  await openAs('asm', '01-open-as');
  const [rep, prep] = await projectReports('02-report');
  ok(/As an assembly: the Board is its own part/.test(rep), 'the board report says the limits');
  ok(/From the project by path \(6\)/.test(prep) && /Left as boxes \(1\): X1/.test(prep), 'the project report: ' + prep);
  let s = await asmState();
  ok(s && s.names.join() === TREE, 'the tree: ' + (s && s.names.join()));
  console.log('  parts', JSON.stringify(s.parts));
  ok(s.parts.find((p) => p.n === 4)?.name === 'pin', 'the pin used four times is one part with four instances');
  ok(s.parts.every((p) => p.exact === 'exact' && !p.bad), 'every part is built exact');
  await view([0.5, 0.75, 0.6]);
  await shot('03-assembly');

  // Measure: the drill wall of the board (center world (8, y, 8), radius 1.5) seen from above and to the right
  await page.focus('.pc-stage canvas');
  await page.keyboard.press('m');
  await page.waitForSelector('[data-measure]');
  await view([0.45, 0.9, 0]);
  await page.evaluate(() => { const v = window.partcraft.view; v.camera.updateMatrixWorld(true); });
  const pick = async (p, name) => {
    const [x, y] = await screen(p);
    await page.mouse.click(x, y);
    await page.waitForTimeout(700);
    await shot(name);
    await page.waitForFunction(() => !document.querySelector('[data-measure]')?.textContent.includes('Working it out'), null, { timeout: 30000 });
    return page.textContent('[data-measure]');
  };
  const m1 = await pick([6.5, -0.4, 8], '04-measure-drill');
  console.log('  drill: ' + m1.slice(0, 400));
  ok(/(Ø|⌀|Diameter)\D*3(\.0+)?\b/i.test(m1), 'Measure: the drill wall has diameter 3');
  await page.evaluate(() => document.querySelector('[data-measure-clear]')?.click());
  await view([-0.6, 0.55, -0.6]);
  await zoom([5 - 5 * Math.SQRT1_2, -0.8, 5 - 5 * Math.SQRT1_2]);
  const m2 = await pick([5 - 5 * Math.cos(Math.PI / 6), -0.8, 5 - 5 * Math.sin(Math.PI / 6)], '05-measure-corner');   // the curved wall of the rounded corner
  console.log('  corner: ' + m2.slice(0, 400));
  ok(/FaceCylinder/.test(m2) && /Radius5 mm/.test(m2), 'Measure: the rounded corner is a curved face of radius 5');
  await page.keyboard.press('f');
  await page.evaluate(() => document.querySelector('[data-measure-clear]')?.click());
  await view([0.45, 0.9, 0]);
  await zoom([7, -0.8, 8]);
  const m3 = await pick([6.5, -0.8, 8], '05b-measure-wall');
  console.log('  wall: ' + m3.slice(0, 300));
  ok(/face|cylind/i.test(m3) && /Diameter\s*3 mm/.test(m3), 'Measure: the drill wall is a cylinder face of diameter 3');
  await page.evaluate(() => document.querySelector('[data-measure-clear]')?.click());
  // the oval drill: its end is a half cylinder of radius 1 (axis turned 30 degrees about the center (30, y, 22))
  const u = [Math.cos(Math.PI / 6), -Math.sin(Math.PI / 6)];
  await view([-u[0] * 0.45, 0.9, -u[1] * 0.45]);
  await zoom([30, -0.8, 22]);
  const m4 = await pick([30 + 2 * u[0], -0.5, 22 + 2 * u[1]], '05c-measure-slot');
  console.log('  slot: ' + m4.slice(0, 300));
  ok(/FaceCylinder/.test(m4) && /Radius1 mm/.test(m4), 'Measure: the end of the oval drill is a half cylinder of radius 1 (a slot)');
  await page.keyboard.press('f');
  console.log('  corner: ' + m2.slice(0, 400));
  ok(/(R|Radius)\D*5(\.0+)?\b|(Ø|⌀|Diameter)\D*10(\.0+)?\b/i.test(m2), 'Measure: the rounded corner is an arc of radius 5');
  await page.evaluate(() => document.querySelector('[data-measure-close]')?.click());
  await view([0, 1, 0.001]);
  await shot('06-top');

  // Export STEP of the assembly, read back with the app's own exact reader
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), (async () => {
    await page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click());
    await page.waitForSelector('dialog[open] button[data-key="assembly"]');
    await page.click('dialog[open] button[data-key="assembly"]');
  })()]);
  const stepFile = path.join(OUT, 'board.step');
  await download.saveAs(stepFile);
  const text = fs.readFileSync(stepFile, 'utf8');
  const DEV = pathToFileURL(path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/').href;
  const N = await import(DEV + 'nurbs/index.js');
  const doc = N.step.readStep(text), solids = N.solid.solids(doc);
  ok(!/faceted/i.test(text.slice(0, 600)) && solids.length === 5 && (text.match(/CYLINDRICAL_SURFACE/g) || []).length === 9, `STEP: ${solids.length} solids, ${(text.match(/CYLINDRICAL_SURFACE/g) || []).length} cylinder surfaces (drill, 4 corners, 2 slot ends, pin, pin x2)`);

  // the file opened again in the app, "With exact surfaces"
  {
    const first = { page, ctx };
    ({ ctx, page } = await open(true));
    await page.setInputFiles('[data-file]', stepFile);
    await page.waitForSelector('dialog[open]', { timeout: 90000 });
    console.log('  step dialog: ' + (await page.textContent('dialog[open]')).slice(0, 500));
    console.log('  buttons: ' + JSON.stringify(await page.$$eval('dialog[open] button, dialog[open] input', (l) => l.map((b) => (b.dataset.key || b.value || '') + ':' + b.textContent.trim()))));
    await page.click('dialog[open] button[data-key="exact"]');
    await page.waitForTimeout(12000);
    console.log('  after exact: ' + ((await page.$('dialog[open]')) ? (await page.textContent('dialog[open]')).slice(0, 400) : 'no dialog'));
    console.log('  state: ' + JSON.stringify(await page.evaluate(() => { const p = window.partcraft; return { asm: !!p.asm, types: p.part?.features.map((f) => f.type), keys: p.part?.features[0] ? Object.keys(p.part.features[0]) : [], regenFaces: (p.regen?.faces || []).length, surfaces: p.part?.surfaces ? Object.keys(p.part.surfaces).length : null, nurbs: p.part?.nurbs ? Object.keys(p.part.nurbs) : null, status: document.querySelector('.pc-status, [data-status]')?.textContent }; })));
    await shot('06c-exact-surfaces');
    ok(/8 solids, 42 faces, each on its exact surface/.test(await page.textContent('body')), 'reopened With exact surfaces: every face on its true surface');
    await ctx.close();
    ({ page, ctx } = first);
  }

  // the add-on off and on again, on the open assembly
  const chip = async () => page.evaluate(() => window.partcraft.asm && window.partcraft.asmBuilt());
  const kernelPick = async (on) => {
    await page.click('.pc-chip[data-pick]');
    await page.getByRole('menuitem', { name: on ? /Exact Solids/ : /Mesh/i }).first().click().catch(async () => page.getByText(on ? /Exact Solids/ : /Mesh kernel/i).last().click());
    await page.waitForFunction((v) => !!window.ccExactSolids?.on === v, on, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await chip();
  };
  await kernelPick(false);
  s = await asmState();
  ok(s.names.join() === TREE && s.parts.every((p) => p.exact === 'mesh' && !p.bad), 'add-on switched off: built as triangles, the same tree');
  await shot('07-off');
  await kernelPick(true);
  s = await asmState();
  ok(s.parts.every((p) => p.exact === 'exact' && !p.bad), 'add-on switched on again: built exact again');

  // one Undo
  await page.click('.pc-tools [data-cmd="undo"]');
  await page.waitForTimeout(1500);
  s = await asmState();
  ok(s && s.names.length === 0 && Object.keys(s.parts).length === 0, 'one Undo: empty (' + (s && s.names.length) + ')');
  await shot('08-undo');
  await ctx.close();

  // the same board as one part, as before
  ({ ctx, page } = await open(true));
  await drop([demo]);
  await openAs('part');
  await projectReports();
  await page.evaluate(() => window.partcraft.built());
  const one = await page.evaluate(() => { const p = window.partcraft; return { asm: !!p.asm, f: p.part.features.map((x) => x.type + ':' + x.name), bad: [...p.regen.results.values()].filter((r) => r.status !== 'ok').length, vol: p.regen.stats?.volume }; });
  ok(!one.asm && one.f.filter((x) => x.startsWith('import:')).length === 6 && !one.bad, 'as one part: ' + one.f.join(' ') + ' volume ' + one.vol?.toFixed(1));
  await shot('09-one-part');
  await ctx.close();

  // Exact Solids off, the single board file, models picked afterwards
  ({ ctx, page } = await open(false));
  await page.setInputFiles('[data-file]', { name: 'demo.kicad_pcb', mimeType: 'text/plain', buffer: Buffer.from(asmBoard) });
  await openAs('asm');
  await page.waitForSelector('dialog[open] [data-kicad-report]', { timeout: 90000 });
  await page.check('dialog[open] [data-kicad-layers]');
  await page.waitForFunction(() => /\d/.test(document.querySelector('dialog[open] [data-kicad-layers-note]')?.textContent || ''));
  await okBtn();
  await page.waitForSelector('dialog[open] .pc-dialog-text', { timeout: 90000 });
  await okBtn();
  await page.waitForSelector('dialog[open] [data-kicad-models]', { timeout: 90000 });
  await page.setInputFiles('dialog[open] [data-kicad-folder-input]', models);
  await page.waitForFunction(() => /box/i.test(document.querySelector('dialog[open] .pc-dialog-text')?.textContent || ''), null, { timeout: 90000 });
  await shot('10-picked');
  await okBtn();
  s = await asmState();
  ok(s.names.join() === TREE && s.parts.every((p) => p.exact === 'mesh' && !p.bad), 'add-on off, layers, models picked: the same tree as triangles');
  ok(s.parts.find((p) => p.n === 4)?.name === 'pin', 'picked models: the pin is one part, four instances');
  const lay = await page.evaluate(() => { const a = window.partcraft.asm; const b = Object.values(a.parts)[0].part.features; return { layers: b.filter((f) => f.type === 'import' && f.reference).length, p4y: a.instances.find((i) => i.name === 'P4').place[13] }; });
  ok(lay.layers >= 2 && Math.abs(lay.p4y + 1.58) < 1e-6, 'copper and mask are reference pictures on the Board part; the back pin hangs from the layered back face (y ' + lay.p4y + ')');
  await view([0.5, 0.75, 0.6]);
  await shot('11-off-layers');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join('; ') : ''));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e && e.stack || e)); try { await shot('failed'); } catch { /* page gone */ } }
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
