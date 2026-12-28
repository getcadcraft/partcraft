#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-part-refs.mjs: faces, edges and curves of another part file picked in a preview, and free-form faces (MW.1508) on https://getcadcraft.com/lab/partcraft, the mesh
 * kernel. The files are real File System Access handles (the origin's private folder stands in for the disk, as browser-mw359.mjs).
 * The face and the hole edge are clicked with the mouse.
 *   node tools/partcraft-test/browser-part-refs.mjs [--state <file>] [--out <dir>]
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import { startHarness, cliArgs } from './browser-harness.mjs';
import { sources } from './part-links-fixtures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev')).href + '/';   // a URL: the check also runs on Windows
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1508/shots'), exact: false });
const { page, ctx, ok, pc, built, tool, shot } = h;
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const F = await sources(DEV);
const wait = (ms = 300) => page.waitForTimeout(ms);

const disk = {
  write: (name, text) => pc(async ([n, x]) => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(x); await w.close(); }, [name, text]),
  remove: (name) => pc(async (n) => { const r = await navigator.storage.getDirectory(); await r.removeEntry(n); }, name),
  next: (name) => pc((n) => { (window.__picks ||= []).push(n); }, name),
};
const text = (o) => P.toJSON(F.block(o));
const status = async () => (await page.textContent('[data-status]')).trim();
const rows = () => page.$$eval('[data-body-links] [data-link-row]', (n) => n.map((x) => ({ file: x.dataset.linkRow, state: x.dataset.linkState, text: x.textContent })));
const facts = () => pc(() => { const C = window.partcraft, r = C.regen, p = C.part; return {
  steps: p.features.map((f) => f.name), bodies: (r.bodies || []).map((b) => b.id), ref: Object.entries(p.bodyInfo || {}).filter(([, e]) => e.ref).map(([k]) => k),
  names: Object.values(p.bodyInfo || {}).map((e) => e.name), errors: p.features.filter((f) => r.results.get(f.id)?.status !== 'ok').map((f) => [f.name, r.results.get(f.id)?.message]),
  stl: C.exportBytes('stl').byteLength, volume: r.stats?.volume ?? 0, version: JSON.parse(C.P.toJSON(p)).version, link: !!p.features[0]?.partLink }; });
/** Inside diameter of the ring (the last extrude's smallest round face). */
const inside = () => pc(() => { const C = window.partcraft, ring = C.part.features.findLast((f) => f.type === 'extrude'); return 2 * Math.min(...C.regen.faces.filter((x) => x.name.startsWith(ring.id + '.') && x.type === 'cylinder').map((x) => x.r ?? x.axis?.r)); });
const dialog = async (key) => { await page.click(`dialog[open] button[data-key="${key}"]`); await wait(); await built(); await wait(); };
const card = async () => { await page.waitForSelector('dialog[open] [data-link-card]'); return page.$$eval('dialog[open] [data-link-body]', (n) => n.map((x) => [x.dataset.linkBody, x.checked, x.disabled])); };
const clickWorld = async (p) => {
  const [x, y] = await pc(([a]) => { const v = window.partcraft.view; v.renderNow(); const q = new v.camera.position.constructor(...a).project(v.camera), b = v.renderer.domElement.getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height]; }, [p]);
  await page.mouse.move(x, y, { steps: 3 }); await wait(100); await page.mouse.click(x, y); await wait();
};
const nothing = async () => { await page.keyboard.press('Escape'); await wait(200); };
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); await built(); await wait(); };


const text2 = (p) => P.toJSON(p);
const view = () => page.locator('dialog[open] [data-link-view]');
/** Click in the small view of the other file: a thing by its key, or a spot of the model. */
const pickIn = async (arg, dbl = false) => {
  const [x, y] = await view().evaluate((c, a) => (typeof a === 'string' ? c.pickPoint(a) : c.screenOf(a)), arg);
  await page.mouse.move(x, y, { steps: 3 }); await wait(120);
  if (dbl) await page.mouse.dblclick(x, y); else await page.mouse.click(x, y);
  await wait(250);
};
const chosen = () => page.$$eval('dialog[open] [data-link-chosen] [data-link-pick]', (n) => n.map((x) => x.firstElementChild.textContent));
const newPart = async () => {
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await built(); await wait();
};
const look = () => pc(() => { const C = window.partcraft, r = C.regen, p = C.part; return {
  steps: p.features.map((f) => f.name), types: p.features.map((f) => f.type), bodies: (r.bodies || []).length,
  errors: p.features.filter((f) => r.results.get(f.id)?.status !== 'ok').map((f) => [f.name, r.results.get(f.id)?.message]),
  warnings: p.features.map((f) => r.results.get(f.id)?.warning).filter(Boolean), stl: C.exportBytes('stl').byteLength,
  volume: r.stats?.volume ?? 0, faces: (r.faces || []).map((f) => f.name + ':' + (f.surf?.type || f.type)), edges: (r.edges || []).length, version: JSON.parse(C.P.toJSON(p)).version,
  linked: p.features.filter((f) => f.partLink).length }; });
const link = async (file) => { await disk.next(file); await page.click('[data-fixed-body="link"]'); await page.waitForSelector('dialog[open] [data-link-card]'); };
const update = async () => { await page.keyboard.press('Escape'); await pc(() => window.partcraft.renderAll?.()); await wait(300); await page.click('[data-link-update]'); await wait(900); await built(); await wait(); };

try {
  await ctx.addInitScript(() => {
    localStorage.setItem('cc-autofocus', 'off');
    window.showOpenFilePicker = async () => { const n = (window.__picks || []).shift(); const r = await navigator.storage.getDirectory(); return [await r.getFileHandle(n)]; };
  });
  await h.open();
  await disk.write('bracket.partcraft.json', text2(F.bracket()));
  await disk.write('vase.partcraft.json', text2(F.vase()));
  await newPart();

  console.log('\n== pick the flange top, the slot loop and one sketch arc in the view');
  await link('bracket.partcraft.json');
  await page.click('dialog[open] [data-link-pick-button]');
  await page.waitForFunction(() => document.querySelector('dialog[open] [data-link-view]')?.screenOf); await wait(900);
  await shot('1-preview');
  const keys = await view().evaluate((c) => {
    const it = c.items, top = it.faces.find((f) => f.body === 'Extrude1' && f.rec?.type === 'plane' && Math.abs(f.at[1] - 8) < 0.01);
    return { top: top.key, slot: it.edges.filter((e) => Math.abs(e.at[1] - 8) < 0.01 && Math.abs(e.at[2]) <= 5.001 && Math.abs(e.at[0]) < 25).map((e) => e.key), arc: it.curves.find((x) => x.group === 'Marks' && x.kind === 'arc').key };
  });
  await pickIn([-28, 8, 4]);
  ok((await chosen()).length === 1, 'a click on the flange top picks the face: ' + await chosen());
  ok(await page.$$eval('dialog[open] [data-link-body]', (n) => n.every((x) => !x.checked)), 'the bodies were unticked, with a note: ' + await page.textContent('dialog[open] [data-link-unticked]'));
  await pickIn(keys.slot[0], true);
  ok((await chosen()).length === 5, 'a double click on a slot edge takes the whole tangent loop: ' + await chosen());
  await pickIn(keys.arc);
  ok((await chosen()).length === 6 && (await chosen()).some((x) => /Marks: arc/.test(x)), 'the sketch arc is picked');
  await page.click(`dialog[open] [data-link-remove="${keys.top}"]`);
  ok((await chosen()).length === 5, 'Remove takes one off');
  await pickIn([-28, 8, 4]);
  await page.click('dialog[open] [data-link-filter="faces"]');
  await pickIn([28, 8, -6]);
  ok((await chosen()).length === 6, 'with Faces off a click on a face picks nothing');
  await shot('2-picked');
  await dialog('link');
  let f = await look();
  ok(f.steps.length === 1 && f.bodies === 1 && !f.errors.length && f.faces.length === 1 && f.edges === 9, 'one step, one reference body: ' + JSON.stringify(f));
  ok(f.stl <= 84 && Math.abs(f.volume) < 1e-9 && f.version === 209, `left out of STL (${f.stl} bytes), no volume, version ${f.version}`);
  ok(/Faces: 1, curves: 9/.test(await status()), 'status: ' + await status());
  ok(/Reference body. Faces: 1, curves: 9/.test((await rows())[0]?.text || ''), 'the Links list: ' + JSON.stringify(await rows()));
  await shot('3-linked');

  console.log('\n== a sketch on the linked face, the slot converted, a tongue');
  await pc(() => window.partcraft.view.fit?.()); await wait(600);
  await clickWorld([-28, 8, 4]);
  await page.click('button:has-text("Sketch on this face")');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(500);
  const sid = await pc(() => window.partcraft.editing);
  const plane = await pc((i) => window.partcraft.part.features.find((x) => x.id === i).plane, sid);
  ok(plane.kind === 'face' && /^f1\.flat:\d+$/.test(plane.name || ''), 'the sketch is on the linked face: ' + JSON.stringify(plane));
  const uv = (p) => pc(([a]) => { const fr = window.partcraft.editor.host.frame(), d = a.map((v, k) => v - fr.o[k]), dot = (e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; return [dot(fr.x), dot(fr.y)]; }, [p]);
  const centre = await uv([0, 8, 0]);
  await pc(([x, y]) => window.partcraft.editor.setView({ cx: x, cy: y, s: 14 }), centre); await wait();
  const at = (p) => pc(([a]) => { const E = window.partcraft.editor, b = E.canvas.getBoundingClientRect(), q = E.toScreen(a); return [b.left + q[0], b.top + q[1]]; }, [p]);
  await pc(() => { window.partcraft.run('tool-project'); }); await wait();
  for (const p of [[0, 8, -5], [15, 8, 0], [0, 8, 5], [-15, 8, 0]]) { const [x, y] = await at(await uv(p)); await page.mouse.move(x + 2, y + 1, { steps: 4 }); await wait(100); await page.mouse.down(); await page.mouse.up(); await wait(300); }
  const ents = await pc((i) => window.partcraft.part.features.find((x) => x.id === i).sketch.entities.filter((e) => e.type !== 'point').map((e) => ({ t: e.type, proj: !!e.proj })), sid);
  ok(ents.length === 4 && ents.every((e) => e.proj), 'the four slot edges are converted and follow: ' + JSON.stringify(ents));
  await page.keyboard.press('Escape'); await pc(() => { window.partcraft.run('exit-sketch'); }); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built();
  await pc((i) => window.partcraft.commit('tongue', () => window.partcraft.P.addFeature(window.partcraft.part, 'extrude', { sketch: i, depth: 4 })), sid);
  await built(); await wait();
  const want = (len) => ((len - 10) * 10 + Math.PI * 25) * 4;
  f = await look();
  ok(!f.errors.length && Math.abs(f.volume - want(30)) < 3, `the tongue: ${f.volume.toFixed(1)} (worked ${want(30).toFixed(1)}) ` + JSON.stringify(f.errors));
  await shot('4-tongue');

  console.log('\n== the slot changes length; Update; the arc is deleted');
  await disk.write('bracket.partcraft.json', text2(F.bracket({ len: 40 })));
  await update();
  f = await look();
  ok(!f.errors.length && Math.abs(f.volume - want(40)) < 3, `the tongue followed: ${f.volume.toFixed(1)} (worked ${want(40).toFixed(1)}) ` + await status());
  await disk.write('bracket.partcraft.json', text2(F.bracket({ len: 40, arc: false })));
  await update();
  f = await look();
  ok(/Marks: arc 1|Marks arc 1/.test(await status()), 'the deleted arc is named: ' + await status());
  ok(!f.errors.length && f.edges > 8 && f.warnings.some((w) => /Marks/.test(w)) && Math.abs(f.volume - want(40)) < 3, 'the rest stays: ' + JSON.stringify([f.edges, f.warnings]));
  await shot('5-arc-gone');

  console.log('\n== Break link, Undo, save and open again');
  await page.click('[data-link-break]'); await wait(800); await built(); await wait();
  f = await look();
  ok(f.linked === 0 && f.bodies === 2 && !f.errors.length, 'Break link: the body stays: ' + JSON.stringify(f));
  await undo();
  ok((await look()).linked === 1, 'Undo brings the link back');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await disk.remove('bracket.partcraft.json');
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), saved); await built(); await wait(1200);
  f = await look();
  ok(!f.errors.length && f.linked === 1 && Math.abs(f.volume - want(40)) < 3 && f.faces.some((x) => /^f1\.flat/.test(x)), 'reopened without the file, all kept');

  console.log('\n== the handle wall alone, picked from the list by keyboard; Measure');
  await disk.write('bracket.partcraft.json', text2(F.bracket()));
  await newPart();
  await link('bracket.partcraft.json');
  await page.click('dialog[open] [data-link-pick-button]');
  await page.waitForFunction(() => document.querySelector('dialog[open] [data-link-view]')?.screenOf); await wait(700);
  const wall = await view().evaluate((c) => c.items.faces.find((x) => x.rec?.type === 'extrusion').key);
  await page.click('dialog[open] [data-link-group="Faces of Extrude3"] > summary'); await wait();
  await page.focus(`dialog[open] [data-link-name="${wall}"]`); await page.keyboard.press('Space'); await wait();
  ok((await chosen()).length === 1, 'picked with the keyboard: ' + await chosen());
  await shot('6-by-name');
  await dialog('link');
  f = await look();
  ok(f.faces.length === 1 && /extrusion$/.test(f.faces[0]) && !f.errors.length, 'one free-form face, exact: ' + JSON.stringify(f.faces));

  console.log('\n== the vase: a free-form body; Measure; an extrude up to its wall');
  await newPart();
  await link('vase.partcraft.json');
  await dialog('link');
  f = await look();
  ok(f.bodies === 1 && f.faces.some((x) => /surf:\d+:revolution/.test(x)) && !f.errors.length && f.version === 209, 'the vase links with its record: ' + JSON.stringify(f.faces));
  await shot('7-vase');
  await pc(() => window.partcraft.view.fit?.()); await wait(600);
  await pc(() => { window.partcraft.run('view-measure'); }); await wait(600);
  await clickWorld([0, 15, 10]); await wait(600);
  const said = (await page.textContent('body')).replace(/\s+/g, ' ');
  const rad = said.match(/Radius ?([0-9]+(?:\.[0-9]+)?) mm/);
  ok(!!rad && Math.abs(+rad[1] - 10) < 0.15, 'Measure reads the radius where it was clicked: ' + rad?.[0]);
  await shot('8-measure');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await wait(400);
  const ids = await pc(() => { const C = window.partcraft, sk = C.S.newSketch(); C.S.addRect(sk, [-4, 10], [4, 20]); let ex;
    C.commit('slab', () => { const pl = C.P.addFeature(C.part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 40 });
      const s = C.P.addFeature(C.part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: sk });
      ex = C.P.addFeature(C.part, 'extrude', { sketch: s.id, depth: 5, reverse: true }); });
    return { ex: ex.id }; });
  await built(); await wait();
  await pc((i) => window.partcraft.commit('upto', () => { window.partcraft.part.features.find((x) => x.id === i).end = 'upto'; }), ids.ex);
  await built(); await wait();
  await page.click(`[data-feature="${ids.ex}"]`).catch(() => {}); await wait();
  if (!(await page.$('[data-slot="upto"]'))) await pc((i) => window.partcraft.selectFeature(i), ids.ex), await wait();
  await page.click('[data-slot="upto"]'); await wait(400);
  await clickWorld([0, 30, 17]);
  await built(); await wait();
  const up = await pc((i) => window.partcraft.part.features.find((x) => x.id === i), ids.ex);
  f = await look();
  ok(up.upto?.face === 'named' && /surf:/.test(up.upto.name) && !f.errors.length, 'the curved wall is picked for Up to and builds: ' + JSON.stringify([up.upto, f.errors]));
  await shot('9-upto');

  console.log('\n== Exact Solids on: the picked faces still show');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await page.click('[data-autosave-dialog] button:has-text("Not now")', { timeout: 8000 }).catch(() => {});
  await disk.write('vase.partcraft.json', text2(F.vase()));
  await newPart();
  await link('vase.partcraft.json');
  await page.click('dialog[open] [data-link-pick-button]');
  await page.waitForFunction(() => document.querySelector('dialog[open] [data-link-view]')?.screenOf); await wait(900);
  await page.click('dialog[open] [data-link-group="Faces of Revolve1"] > summary'); await wait();
  const names = await page.$$eval('dialog[open] [data-link-group="Faces of Revolve1"] li', (n) => n.map((x) => [x.querySelector('[data-link-name]').dataset.linkName, x.textContent]));
  const wallKey = (names.find((x) => /curved|revol/i.test(x[1])) || names[names.length - 1])[0];
  await page.click('dialog[open] [data-link-name="' + wallKey + '"]'); await wait();
  await dialog('link');
  await wait(2500);
  f = await look();
  const ex = await pc(() => ({ on: !!window.ccExactSolids?.on, engine: window.partcraft.regen.krn?.engine, why: window.partcraft.regen.krn?.fallback?.why || null }));
  ok(ex.on && f.faces.length === 1 && !f.errors.length, 'Exact Solids on: the reference body is there: ' + JSON.stringify([ex, f.faces, f.errors, f.warnings]));
  await shot('10-exact');

  h.problems = h.problems.filter((p) => !/429/.test(p));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
