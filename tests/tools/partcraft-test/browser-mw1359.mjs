#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1359.mjs — MW.1359 on the page (/lab/partcraft, exact kernel): support marks on faces and a sketch area in the print stage, the
 * 3MF's attributes counted, save and reopen, marks following a changed feature, a 3MF with a slicer's settings opened, listed and written back,
 * a filament preset per body. Screenshots. No page errors.
 *   node tools/partcraft-test/browser-mw1359.mjs [--state <file>] [--out <dir>]
 * gpu-with: tools/partcraft-test
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out });   // exact kernel: separate bodies
const { page, ok, pc, built } = h;
page.on('pageerror', (e) => console.log('    stack: ' + String(e.stack).split('\n').slice(0, 6).join(' | ')));
const TMP = path.join(out, 'mw1359');
fs.mkdirSync(TMP, { recursive: true });
const shot = (n) => page.screenshot({ path: path.join(TMP, n + '.png') });
function unzip(b) {
  const o = {};
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) {
    const method = b.readUInt16LE(at + 8), size = b.readUInt32LE(at + 18), nl = b.readUInt16LE(at + 26), el = b.readUInt16LE(at + 28);
    const name = b.toString('utf8', at + 30, at + 30 + nl), data = b.subarray(at + 30 + nl + el, at + 30 + nl + el + size);
    o[name] = (method ? zlib.inflateRawSync(data) : data).toString('utf8'); at += 30 + nl + el + size;
  }
  return o;
}
const xmlTris = (xml) => [...xml.matchAll(/<object id="(\d+)"[\s\S]*?<\/object>/g)].map((o) => {
  const V = [...o[0].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((m) => [+m[1], +m[2], +m[3]]);
  return [...o[0].matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"([^>]*)\/>/g)].map((m) => ({ p: [V[m[1]], V[m[2]], V[m[3]]], ids: [+m[1], +m[2], +m[3]], mark: /custom_supports="(\d)"/.exec(m[4])?.[1] || '' }));
});
const area = (t) => { const [a, b, c] = t.p, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
const openEdges = (tris) => { const e = new Map(); for (const t of tris) for (let k = 0; k < 3; k++) { const a = t.p[k].join(), b = t.p[(k + 1) % 3].join(); e.set(a + '|' + b, (e.get(a + '|' + b) || 0) + 1); } let bad = 0; for (const [k, n] of e) { const [a, b] = k.split('|'); if (n !== 1 || e.get(b + '|' + a) !== 1) bad++; } return bad; };
const download = async (click) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), click()]);
  const f = path.join(TMP, Date.now() + '-' + dl.suggestedFilename()); await dl.saveAs(f); return fs.readFileSync(f);
};
const TAB = '[data-rtab="addon-print3d-stage"]';
const openStage = async () => {
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForSelector(TAB + '[aria-selected="true"]', { timeout: 30000 });
  await page.waitForFunction(() => window.ccPartcraftPrint && document.querySelector('[data-support-marks]'), null, { timeout: 40000 });
  await page.waitForTimeout(600);
};
const save3mf = async () => unzip(await download(() => page.click('[data-ps-save3mf]')));
const toJSON = () => page.evaluate(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
const openFile = async (name, bytes) => { await page.evaluate(({ name, bytes }) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(bytes)], name)); const i = document.querySelector('[data-file]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); }, { name, bytes: Array.from(bytes) }); };
const discardIfAsked = async () => { await page.waitForTimeout(500); if (await page.locator('button[data-key="discard"]').count()) await page.click('button[data-key="discard"]'); };
// the print add-on is off in the harness's quiet start: these checks need it
await h.ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.off) delete p.off.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
await h.open();

try {
  console.log('== an overhang part with a hole');
  const text = await pc(async () => {
    const { P, S } = window.partcraft, p = P.newPart('Overhang'), sk = S.newSketch();
    const pts = [[-5, 0], [5, 0], [5, 20], [20, 20], [20, 26], [-20, 26], [-20, 20], [-5, 20]];
    const first = S.addLine(sk, pts[0], pts[1]); let last = first;
    for (let i = 2; i < pts.length; i++) last = S.addLine(sk, last.p2, pts[i]);
    S.addLine(sk, last.p2, first.p1);
    const c = S.addPoint(sk, 0, 10); S.addCircle(sk, typeof c === 'string' ? c : c.id, 3);
    const s = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(p, 'extrude', { sketch: s.id, depth: 20 });
    // a circle on the top of the right arm (the plane's origin is the world's, so the center is typed in its axes)
    const k = S.newSketch(), q = S.addPoint(k, 12.5, -10); S.addCircle(k, typeof q === 'string' ? q : q.id, 4);
    P.addFeature(p, 'sketch', { plane: { kind: 'fixed', o: [12.5, 26, -10], n: [0, 1, 0] }, sketch: k });
    return P.toJSON(p);
  });
  await pc((t) => window.partcraft.openText(t, 'Overhang.partcraft.json'), text);
  await built();
  const faces = await pc(() => window.partcraft.regen.faces.map((f, i) => ({ i, name: f.name, type: f.type, at: f.at, n: f.n || f.normal || null, tris: [...window.partcraft.regen.mesh.triFace].filter((x) => x === i).length })));
  const under = faces.filter((f) => f.type === 'plane' && Math.abs(f.at[1] - 20) < 0.01);
  const hole = faces.filter((f) => f.type !== 'plane');
  ok(under.length === 2 && hole.length >= 1, 'two undersides and a hole face: ' + faces.map((f) => f.type + '@' + f.at.map((v) => +v.toFixed(1))).join(' '));
  await openStage();
  await page.click('[data-smark-start]');
  await page.waitForSelector('[data-smark-picked="0"]');
  // a real click on one underside, seen from below; the other faces through the view's own pick handler
  await pc(() => window.partcraft.view.view('bottom')); await page.waitForTimeout(700);
  const xy = await pc((at) => { const v = window.partcraft.view, p = new v.camera.position.constructor(...at).project(v.camera), r = v.canvas.getBoundingClientRect(); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, under[0].at);
  await page.mouse.click(xy[0], xy[1]);
  await page.waitForTimeout(400);
  ok(await page.locator('[data-smark-picked="1"]').count() === 1, 'a click on the part picks a face');
  const pick = (i) => pc((i) => window.partcraft.view.onPick({ kind: 'face', face: i }), i);
  await pick(under[1].i);
  await page.click('[data-smark-enforce]');
  await page.waitForSelector('[data-smark-list="2"]');
  for (const f of hole) await pick(f.i);
  await page.click('[data-smark-block]');
  await page.waitForSelector(`[data-smark-list="${2 + hole.length}"]`);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  await shot('01-marks-on-part');
  await page.click('[data-smark-done]');
  await page.waitForTimeout(800);
  await shot('02-marks-on-bed');
  ok(await page.locator('[data-ps-marks-note]').count() === 1, 'the stage says slicing here does not see the marks');
  console.log('== the 3MF');
  const want4 = under.reduce((n, f) => n + f.tris, 0), want8 = hole.reduce((n, f) => n + f.tris, 0);
  let z = await save3mf(), tris = xmlTris(z['3D/3dmodel.model']).flat();
  const count = (l, m) => l.filter((t) => t.mark === m).length;
  ok(count(tris, '4') === want4 && count(tris, '8') === want8, `attributes on exactly those faces: 4 = ${count(tris, '4')} of ${want4}, 8 = ${count(tris, '8')} of ${want8}, ${tris.length} triangles`);
  ok(z['3D/3dmodel.model'].includes('xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06"') && /paint_supports="4"/.test(z['3D/3dmodel.model']), 'both forms');
  ok(await page.locator('[data-smark-only]').count() === 1, 'Supports only where marked is offered');
  await page.click('[data-smark-only]'); await page.waitForTimeout(500);
  z = await save3mf();
  ok(/support_material = 1\b/.test(z['Metadata/Slic3r_PE.config']) && /support_material_auto = 0/.test(z['Metadata/Slic3r_PE.config']) && JSON.parse(z['Metadata/project_settings.config']).support_type === 'normal(manual)', 'only where marked: the two files say so');
  console.log('== a sketch area');
  await page.click('[data-smark-start]');
  const areas = await page.locator('[data-smark-area] option').allTextContents();
  const val = await page.locator('[data-smark-area] option').evaluateAll((o) => o.map((x) => [x.value, x.textContent]));
  const small = val.find(([, t]) => /\(50(\.\d)? mm²\)/.test(t));
  ok(!!small, 'the circle is offered: ' + areas.join(' | '));
  await page.selectOption('[data-smark-area]', small[0]);
  await page.click('[data-smark-area-enforce]');
  await page.waitForSelector(`[data-smark-list="${3 + hole.length}"]`);
  await page.click('[data-smark-done]'); await page.waitForTimeout(800);
  z = await save3mf(); tris = xmlTris(z['3D/3dmodel.model']).flat();
  const patch = tris.filter((t) => t.mark === '4').reduce((a, t) => a + area(t), 0) - 2 * 15 * 20;   // the two undersides, 15 x 20 each
  ok(Math.abs(patch - Math.PI * 16) / (Math.PI * 16) < 0.02, 'a round patch of ' + patch.toFixed(2) + ' mm² for a circle of ' + (Math.PI * 16).toFixed(2));
  ok(openEdges(tris) === 0, 'the mesh in the file is closed (' + tris.length + ' triangles)');
  await shot('03-area');
  console.log('== eye, switch, delete, undo');
  const first = await page.locator('[data-smark-row]').first().getAttribute('data-smark-row');
  await page.selectOption(`[data-smark-mode="${first}"]`, 'block');
  await page.waitForTimeout(300);
  ok(await pc(() => window.partcraft.part.supportMarks[0].mode) === 'block', 'the mode switches');
  await pc(() => window.partcraft.undoRedo(true)); await built(); await page.waitForTimeout(600);
  ok(await pc(() => window.partcraft.part.supportMarks[0].mode) === 'enforce', 'one Undo takes it back');
  await page.click(`[data-smark-eye="${first}"]`); await page.waitForTimeout(200);
  ok(await pc(() => window.partcraft.part.supportMarks[0].hidden) === true, 'the eye hides a mark');
  await page.click(`[data-smark-delete="${first}"]`); await page.waitForTimeout(300);
  ok(await pc(() => window.partcraft.part.supportMarks.length) === 2 + hole.length, 'delete takes one away');
  await pc(() => window.partcraft.undoRedo(true)); await built(); await page.waitForTimeout(400);
  console.log('== save, reopen, change an early feature');
  const saved = await toJSON();
  await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), saved); await discardIfAsked(); await built();
  ok(await pc(() => window.partcraft.part.supportMarks?.length) === 3 + hole.length, 'reopened: the marks are still there');
  await pc(() => { const { P, part } = window.partcraft; window.partcraft.commit('deeper', () => { part.features.find((f) => f.type === 'extrude').depth = 30; }); });
  await built(); await openStage(); await page.waitForTimeout(800);
  z = await save3mf(); tris = xmlTris(z['3D/3dmodel.model']).flat();
  const down = tris.filter((t) => t.mark === '4').reduce((a, t) => a + area(t), 0);
  ok(Math.abs(down - (2 * 15 * 30 + Math.PI * 16)) < 2 && count(tris, '8') >= want8, 'marks follow the longer extrude: ' + down.toFixed(1) + ' mm²');
  console.log('== plain Export > 3MF');
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-3mf"]');
  await page.waitForSelector('[data-export3mf-supports]', { timeout: 30000 });
  ok(await page.locator('[data-export3mf-supports]').isChecked(), 'the tick is there, on');
  await shot('04-export-tick');
  let e = unzip(await download(() => page.click('dialog.pc-dialog button[data-key="export"]')));
  ok(count(xmlTris(e['3D/3dmodel.model']).flat(), '4') > 0, 'Export > 3MF carries the marks');

  console.log('== a filament per body');
  const three = await pc(async () => {
    const { P, S } = window.partcraft, p = P.newPart('Three');
    for (const x of [0, 30, 60]) { const s = S.newSketch(); S.addRect(s, [x, 0], [x + 20, 20]); const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }); P.addFeature(p, 'extrude', { sketch: f.id, depth: 10, ...(x ? { op: 'new' } : {}) }); }
    return P.toJSON(p);
  });
  await pc((t) => window.partcraft.openText(t, 'Three.partcraft.json'), three); await discardIfAsked(); await built();
  const ids = await pc(() => window.partcraft.regen.bodies.map((b) => b.id));
  ok(ids.length === 3, 'three bodies');
  await pc((ids) => {
    const m = (name, kind, extra = {}) => ({ name, kind, density: 1200, price: 0, shrink: 0, wall: 0.8, ...extra });
    const part = window.partcraft.part;
    window.partcraft.commitView('materials', () => { part.printChoice = { printer: { name: 'My printer', bed: [250, 250, 250], shape: 'rect', origin: 'frontleft', nozzles: [0.4], kind: 'filament' }, nozzle: 0.4, material: m('PLA', 'PLA'), bodies: { [ids[1]]: m('PETG', 'PETG'), [ids[2]]: m('TPU', 'TPU', { preset: { orca: 'My TPU' } }) } }; });
  }, ids);
  await openStage(); await page.waitForTimeout(600);
  z = await save3mf();
  const cfg = JSON.parse(z['Metadata/project_settings.config']);
  ok(cfg.filament_settings_id.join() === 'Generic PLA,Generic PETG,My TPU' && cfg.filament_type.join() === 'PLA,PETG,TPU' && cfg.printer_model === 'My printer', 'three filaments: ' + cfg.filament_settings_id.join(', '));
  const extr = [...z['Metadata/model_settings.config'].matchAll(/<object id="\d+">\s*<metadata key="name"[^>]*\/>\s*<metadata key="extruder" value="(\d)"/g)].map((m) => m[1]).join();
  ok(extr === '1,2,3', 'object extruders ' + extr);
  console.log('== the material row has its preset names');
  ok(await pc(() => !!document.querySelector('[data-pc-printlists] [data-pl-field="mpreset-prusa"]') && !!document.querySelector('[data-pc-printlists] [data-pl-field="mpreset-orca"]') && !!document.querySelector('[data-pc-printlists] [data-pl-field="suffix"]')), 'Settings › Printers and print materials has the preset name fields');
  ok(h.problems.length === 0, 'no page errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (err) { await h.failed(err); }
await h.finish();
