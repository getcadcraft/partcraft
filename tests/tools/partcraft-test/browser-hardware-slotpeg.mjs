#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-slotpeg.mjs — MW.1591 (slot peg) on https://getcadcraft.com/lab/partcraft: the acceptance steps.
 *   node tools/partcraft-test/browser-hardware-slotpeg.mjs --board | --rest | --step   (the whole is over five minutes on a loaded server: one part a run)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1591/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
// the shared lab test account may keep another language (another run sets it): this script reads English labels
await ctx.addCookies([{ name: 'cc_lang', value: 'en', url: BASE }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), print3d: 'user' }; if (p.on) delete p.on.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const limited = [];   // requests the server's rate limit turned away (429), by address
page.on('response', (r) => { if (r.status() === 429) limited.push(new URL(r.url()).pathname); });
page.on('dialog', (d) => d.accept());
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const shot = async (n) => { await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const goto = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); await built(); await noRecover(); };
const noRecover = () => pc(() => { for (const b of document.querySelectorAll('button')) if (/^not now$/i.test(b.textContent.trim())) b.click(); });
const open = async (text, name) => { await pc((a) => window.partcraft.openText(a.text, a.name), { text, name }); await settle(); };
const empty = () => open(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json');
/** A block w x h x d drawn on the front plane (x, y), extruded toward +z; `pocket`: a pocket 2 mm in from each side, leaving that floor. */
const block = async (w, h, d, floor = 0) => {
  const text = await pc(async ({ w, h, d, floor }) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Block');
    const sk = (plane, a, b) => { const s = S.newSketch(); S.addRect(s, a, b); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
    const ex = P.addFeature(part, 'extrude', { sketch: sk({ kind: 'base', name: 'front' }, [0, 0], [w, h]).id, depth: d });
    if (floor) P.addFeature(part, 'extrude', { sketch: sk({ kind: 'face', feature: ex.id, face: 'end' }, [2, 2], [w - 2, h - 2]).id, depth: d - floor, op: 'cut' });
    return P.toJSON(part);
  }, { w, h, d, floor });
  await empty(); await open(text, 'Block.partcraft.json');
};
const feats = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features)));
const last = async () => (await feats()).at(-1);
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status));
const volume = () => pc(() => window.partcraft.regen.stats.volume);
const view = async (k) => { await pc((n) => window.partcraft.view.view(n), { f: 'front', t: 'top', r: 'right', b: 'back', i: 'iso' }[k]); await page.waitForTimeout(900); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const click = async (w) => { const [x, y] = await toPage(w); await page.mouse.click(x, y); await page.waitForTimeout(300); return pc(() => { const p = window.partcraft.pick; return p ? { kind: p.kind, point: p.point, normal: p.normal } : null; }); };
const cmd = async (c) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-cmd="${c}"]`); await settle(); };
const setField = async (id, k, v) => { const i = page.locator(`input[data-param-key="${id}.${k}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const selectBy = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
const note = (attr) => pc((a) => { const n = document.querySelector(`[data-props] [data-${a}]`); return n ? { ...n.dataset, text: n.textContent.trim() } : null; }, attr);
const panel = () => pc(() => document.querySelector('[data-props]').textContent.replace(/\s+/g, ' '));
/** Connected pieces of a triangle soup (binary STL bytes). */
const stlShells = () => pc(async () => {
  const E = await import('/assets/apps/partcraft/dev/export.js'), buf = E.stlBinary(window.partcraft.regen.mesh, 'x');
  const dv = new DataView(buf.buffer ?? buf, buf.byteOffset ?? 0), n = dv.getUint32(80, true), par = new Map();
  const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
  for (let t = 0; t < n; t++) {
    const ks = [0, 1, 2].map((v) => [0, 1, 2].map((c) => dv.getFloat32(84 + t * 50 + 12 + v * 12 + c * 4, true).toFixed(4)).join());
    for (const k of ks) if (!par.has(k)) par.set(k, k);
    par.set(find(ks[0]), find(ks[1])); par.set(find(ks[1]), find(ks[2]));
  }
  return { triangles: n, shells: new Set([...par.keys()].map(find)).size };
});
const save = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.keyboard.press('Control+s')]); return fs.readFileSync(await dl.path(), 'utf8'); };


const OPTS = { Legs: '2,1', 'On the front': 'peg,hook,none' };
const rowSelect = async (label, value) => { await pc(([o, v]) => { const s = [...document.querySelectorAll('[data-props] select')].find((x) => [...x.options].map((q) => q.value).join() === o); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [OPTS[label], value]); await settle(); };
/** The mesh on screen, in the peg's own axes: X through the board, Y along the slot, Z across (lying on the top plane: world x, -z, y). */
const meshNow = () => pc(() => { const m = window.partcraft.regen.mesh; return { p: Array.from(m.positions), i: Array.from(m.indices) }; });
const measureSolid = (peg, board, plan) => pc(async ({ peg, board, plan }) => {
  const Module = (await import('/assets/vendor/manifold-3d/current/manifold.js')).default; const M = await Module(); M.setup();
  const solid = (m) => { const v = new Float32Array(m.p.length); for (let i = 0; i < v.length; i += 3) { v[i] = m.p[i]; v[i + 1] = -m.p[i + 2]; v[i + 2] = m.p[i + 1]; } return new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: v, triVerts: new Uint32Array(m.i) })); };
  const s = solid(peg), slice = (x0, x1) => s.intersect(M.Manifold.cube([x1 - x0, 60, 40]).translate([x0, -30, -10])).boundingBox();
  const body = slice(3, 6), catchBox = slice(7.39, 9);
  const out = { body: [body.max[2] - body.min[2], body.max[1] - body.min[1]], catches: [catchBox.max[1], catchBox.min[1]] };
  if (board) {
    const b = solid(board), [hx, hy] = plan, placed = s.translate([-2, 0, -2.3]).rotate([0, -90, 0]).translate([hx, hy, 0]);
    out.inPlace = placed.intersect(b).volume(); out.pulled = placed.translate([0, 0, -1.5]).intersect(b).volume(); out.lifted = placed.translate([0, 1, 0]).intersect(b).volume();
  }
  return out;
}, { peg, board, plan });
const select = async (i) => { await pc((i) => window.partcraft.selectFeature(i), i); await settle(); };
const oneSolid = async () => (await stlShells()).shells === 1;

try {
  await goto();
  const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? 0);
  let v0 = 0;
  console.log('\n== 1: Printed hardware > Slot peg, defaults');
  await empty();
  await page.click('.pc-tools [data-features-menu] summary');
  const items = await page.$$eval('.pc-tools [data-features-menu] [data-cmd^="hardware-"]', (b) => b.map((x) => x.textContent.trim()));
  ok(items.includes('Slot peg'), 'the menu lists Slot peg');
  await pc(() => { document.querySelector('.pc-tools [data-features-menu]').open = false; });
  await cmd('hardware-slotpeg');
  let f = await last();
  ok(f.kind === 'slotpeg' && f.op === 'new' && f.legs === 2 && f.front === 'peg', 'Slot peg added with the defaults');
  const id = f.id;
  ok((await bad()).length === 0, 'builds: ' + (await bad()).join(' '));
  ok(await oneSolid(), 'one closed piece');
  const n = async (a) => (await note(a))?.text;
  console.log('  labels: ' + (await pc(() => [...document.querySelectorAll('[data-props] .k')].map((e) => e.textContent).filter(Boolean).join(' / '))));
  for (const a of ['slotpeg-body', 'slotpeg-catch', 'slotpeg-strain', 'slotpeg-volume', 'slotpeg-in', 'slotpeg-print']) console.log('  panel: ' + await n(a));
  const st = await note('slotpeg-strain');
  ok(st && +st.slotpegStrain < +st.slotpegAllow && +st.slotpegAllow === 2.5, `bend ${(+st?.slotpegStrain).toFixed(2)} % under the allowed 2.5 %`);
  ok(+(await note('slotpeg-volume')).slotpegVolume > 1000, 'volume shown');
  const pegMesh = await meshNow();
  v0 = await vol();
  if (!process.argv.includes('--rest')) { await view('i'); await shot('1-defaults'); await view('t'); await shot('1-top'); }

  let saved = await save();
  if (!process.argv.includes('--rest')) {
  console.log('\n== 2: in a slot of a Slot board made with the same sizes');
  const boardText = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'), W = await import('/assets/apps/partcraft/dev/wallmount.js'); const part = P.newPart('Board'); P.addFeature(part, 'hardware', { kind: 'boardpanel', boardHoles: 'slot', ...W.SLOT_BOARD_DEFAULTS, boardT: 5 }); return P.toJSON(part); });
  await empty(); await open(boardText, 'board.partcraft.json');
  ok((await bad()).length === 0, 'the Slot board builds');
  const boardMesh = await meshNow();
  const plan = await pc(async () => { const B = await import('/assets/apps/partcraft/dev/boardpanel.js'), H = await import('/assets/apps/partcraft/dev/hardware.js'); return B.boardPlan(window.partcraft.part.features[0], { holeOf: () => null, screws: H.SCREWS }, B.boardSides(64)).holes[0]; });
  const m = await measureSolid(pegMesh, boardMesh, plan);
  console.log('  measured: ' + JSON.stringify(m));
  ok(near(m.body[0], 4.6, 0.01) && near(m.body[1], 14.6, 0.01), `body ${m.body[0].toFixed(3)} x ${m.body[1].toFixed(3)} = slot less fit`);
  ok(m.catches[0] - 7.5 > 0.4 && -7.5 - m.catches[1] > 0.4, `catches stand ${(m.catches[0] - 7.5).toFixed(3)} and ${(-7.5 - m.catches[1]).toFixed(3)} past the slot, more than the fit`);
  ok(m.inPlace < 1e-3, 'interference in place: ' + m.inPlace.toFixed(5) + ' mm3');
  ok(m.pulled > 0.5 && m.lifted > 0.5, `pulled ${m.pulled.toFixed(2)} and lifted ${m.lifted.toFixed(2)} mm3 meet the board`);

  }
  if (process.argv.includes('--board')) throw 'board only';
  if (!process.argv.includes('--step')) {
  console.log('\n== 3: refusal, one leg, the fronts');
  await empty(); await open(saved, 'peg.partcraft.json');
  await select(id);
  await settle();
  await setField(id, 'legT', 3); await setField(id, 'legL', 5);
  let msg = (await bad()).join(' ');
  ok(/would strain a leg .*over the allowed 2\.5 %.*long/.test(msg), 'leg 3 mm, 5 long refused: ' + msg);
  await shot('3-refused');
  await setField(id, 'legT', 1.2); await setField(id, 'legL', 10);
  ok((await bad()).length === 0 && near(await vol(), v0, 0.01), 'back to the defaults');
  await rowSelect('Legs', '1');
  ok((await last()).legs === 1 && (await bad()).length === 0 && await oneSolid() && /fixed lip/.test(await n('slotpeg-in')), 'one leg: the fixed lip and how it goes in: ' + await n('slotpeg-in'));
  await view('t'); await shot('3-one-leg');
  await rowSelect('Legs', '2');
  for (const front of ['hook', 'none', 'peg']) {
    await rowSelect('On the front', front);
    ok((await last()).front === front && (await bad()).length === 0 && await oneSolid(), `${front}: one closed piece, volume ${(await vol()).toFixed(1)}`);
    await view('i'); await shot('3-' + front);
  }
  await page.locator('[data-props] label', { hasText: 'Flat on the side it prints on' }).locator('input[type=checkbox]').setChecked(false); await settle();
  ok((await bad()).length === 0 && await oneSolid() && (await note('slotpeg-print')).slotpegPrint === 'support', 'flange all round: ' + await n('slotpeg-print'));
  await page.locator('[data-props] label', { hasText: 'Flat on the side it prints on' }).locator('input[type=checkbox]').setChecked(true); await settle();

  }
  if (process.argv.includes('--step')) { await empty(); await open(saved, 'peg.partcraft.json'); await select(id); }
  console.log('\n== 4: STEP out and back');
  await pc(() => window.partcraft.exactReady?.());
  await page.click('[data-export-menu] > summary');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-export-menu] [data-cmd="export-step"]')]);
  const step = path.join(OUT, 'slotpeg.step'); await dl.saveAs(step);
  const text = fs.readFileSync(step, 'utf8');
  const count = (re) => (text.match(re) || []).length;
  const faces = count(/ADVANCED_FACE\(/g), planes = count(/=\s*PLANE\(/g), cyls = count(/CYLINDRICAL_SURFACE\(/g);
  ok(faces > 10 && faces < 120 && planes > 5 && cyls >= 2, `STEP: ${faces} faces, ${planes} planes, ${cyls} cylinders (no facets)`);
  await empty();
  await page.setInputFiles('input[data-file]', step);
  await page.waitForSelector('dialog.pc-dialog[open] button[data-key="exact"]', { timeout: 60000 });
  const said = (await page.locator('dialog.pc-dialog[open]').last().innerText()).replace(/\s+/g, ' ');
  ok(new RegExp('1 solid, ' + faces + ' faces').test(said), 'the Open dialog reads it: ' + said.slice(0, 80));
  await page.click('dialog.pc-dialog[open] button[data-key="exact"]');
  await page.waitForFunction(() => /exact surface/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
  const status = await pc(() => document.querySelector('[data-status]')?.textContent || '');
  ok(new RegExp('1 solid, ' + faces + ' faces, each on its exact surface').test(status) && /Left out: nothing/.test(status), 'reopened with exact surfaces: ' + status);
  await view('i'); await shot('4-step-back');

  console.log('\n== 5: save, reload');
  await goto(); await empty(); await open(saved, 'peg.partcraft.json');
  const again = await save();
  await goto(); await open(again, 'again.partcraft.json');
  f = await last();
  ok(f.kind === 'slotpeg' && f.legT === 1.2 && f.legL === 10 && f.front === 'peg' && (await bad()).length === 0 && near(await vol(), v0, 0.01), `reopened after a reload, file version ${JSON.parse(again).version}`);
  console.log('  console errors: ' + problems.length + (problems.length ? ' (' + problems.join(' | ').slice(0, 400) + ')' : ''));
  ok(!problems.filter((m) => !/status of 429/.test(m)).length, 'no console errors but the rate limit\'s');
} catch (e) { if (e !== 'board only') { fail++; console.log('  FAIL threw: ' + e.stack); } }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
