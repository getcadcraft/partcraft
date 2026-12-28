#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-view-export-set.mjs — 0.16 MW.1479 in the lab: an assembly of a box, a pin inside it and a cover with a hole.
 * Export menu › Parts (All / As saved view), STL, 3MF, STEP (through an assembly cut), the assistant's part_export with savedView,
 * the deleted view; the assembly drawing's hidden lines part by part, DXF, Reset, save and reopen; once more with Exact Solids on.
 *   tools/gpu-remote/run.sh --session mw1479 --lab --timeout 500 -- tools/partcraft-test/browser-view-export-set.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const imp = (f) => import(pathToFileURL(DEV + f).href);
const TMP = path.join(REPO, 'tmp/mw1479/browser'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1479/shots');
const I18N = await imp('i18n.js'); I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await imp('assembly.js'), P = await imp('part.js'), S = await imp('sketch.js'), NV = await imp('named-views.js');
const block = (name, x, y, depth, hole = 0) => {
  const part = P.newPart(name), sk = S.newSketch();
  S.addRect(sk, [0, 0], [x, y]);
  if (hole) S.addCircle(sk, [x / 2, y / 2], hole);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth });
  return part;
};
const asm = A.newAssembly('Set');
const box = A.insertPart(asm, block('Box', 100, 50, 20)), pin = A.insertPart(asm, block('Pin', 10, 10, 10)), cover = A.insertPart(asm, block('Cover', 100, 50, 3, 8));
const at = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
box.place = at(0, 0, 0); pin.place = at(45, 5, -20); cover.place = at(0, 20, 0);
NV.addView(asm, { name: 'Inside', cam: { eye: [0, 0, 500], target: [0, 0, 0], up: [0, 1, 0], half: 100, lens: 'parallel' }, hide: { bodies: [cover.id], sketches: [], planes: false } });
const FILE = A.toJSON(asm);
const withCut = JSON.stringify({ ...JSON.parse(FILE), version: 29, exportSavedView: 'v1', cuts: [{ id: 'c1', name: 'Hole', face: { inst: box.id, plane: { kind: 'base', name: 'front' } }, at: [20, 10, 0], shape: 'round', d: 4, depth: null, parts: [box.id] }] });

const h = await startHarness({ ...a, exact: false });
const { page, ctx, ok, pc, shot, tool } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const settled = async () => { await wait(200); await page.waitForFunction(() => window.partcraft.drawing?.sheet && !window.partcraft.drawing.pending, null, { timeout: 60000 }); await wait(150); };
const download = async (fn, as) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); const f = path.join(TMP, as); await d.saveAs(f); return f; };
const open = async (text) => {
  await pc((t) => window.partcraft.openText(t, 'Set.partcraft-asm.json'), text);
  await wait(300);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await pc(() => window.partcraft.asmBuilt()); await wait(600);
  await pc(() => { const d = document.querySelector('[data-autosave-dialog]'); if (d) { d.close?.(); d.remove(); } });
};
const cmd = (c) => pc((c) => document.querySelector(`[data-cmd="${c}"]`).click(), c);
const stl = async (as) => fs.readFileSync(await download(() => cmd('export-stl'), as));
const tris = (b) => b.readUInt32LE(80);
const exportMenu = async (open) => { await pc((o) => { const m = document.querySelector('[data-export-menu]'); m.open = o; }, open); await wait(200); };
const choose = async (id) => { await exportMenu(true); await page.click(`[data-export-menu] button[data-export-parts="${id}"]`); await wait(200); await exportMenu(false); };
const screen = () => pc(() => JSON.stringify([window.partcraft.view.camState(), window.partcraft.asmText && JSON.parse(window.partcraft.asmText()).instances.map((i) => [i.id, !!i.hidden])]));
const dashes = () => pc(() => { const sh = window.partcraft.drawing.sheet, m = sh.maps.front; return sh.strokes.filter((s) => s.dash?.join() === '2,1').flatMap((s) => s.segs).filter((g) => g[0] >= m.x - 0.01 && g[0] <= m.x + m.w + 0.01 && g[1] >= m.y - 0.01 && g[1] <= m.y + m.h + 0.01).length; });
const dxfDashed = async (as) => (fs.readFileSync(await download(() => tool('dr-dxf'), as), 'latin1').match(/PC-HIDDEN\r?\n/g) || []).length;
const viewSel = async (sel, value) => { await page.selectOption(`[data-props] ${sel}`, value); await settled(); };
const front = async () => {
  await pc(() => window.partcraft.enterDrawing());
  await page.waitForFunction(() => window.partcraft.drawing?.sheet, null, { timeout: 60000 });
  await settled();
  await page.locator('[data-view-row="front"] button').first().click(); await settled();
};
const openFold = () => pc(() => { document.querySelector('[data-props] details[data-per-body="front"]').open = true; });
const perPart = async () => {
  const sel = (kind, id) => `[data-body-${kind}="${id}"]`;
  const before = await dashes(), dxf0 = await dxfDashed('base.dxf');
  await openFold();
  ok(await page.locator('[data-props] [data-body-hidden]').count() === 3 && await page.locator('[data-props] [data-body-tangent]').count() === 3, 'the fold lists the three copies, hidden and tangent edges each');
  await viewSel(sel('hidden', pin.id), 'off');
  const noPin = await dashes(), dxf1 = await dxfDashed('pin-out.dxf');
  ok(before > 0 && noPin > 0 && noPin < before, `pin Leave out: front dashes ${before} -> ${noPin}`);
  ok(dxf1 < dxf0, `DXF hidden layer entries ${dxf0} -> ${dxf1}`);
  await openFold();
  await page.click('[data-props] [data-draw="per-body-reset"]'); await settled();
  ok(await dashes() === before, 'Reset: as before');
  await viewSel('[data-draw="view-hidden-edges"]', 'off');
  const off = await dashes(), dxfOff = await dxfDashed('off.dxf');
  ok(off === 0, 'front view hidden lines off: no dashes (' + off + ')');
  await openFold();
  await viewSel(sel('hidden', cover.id), 'on');
  const onlyCover = await dashes(), dxfCover = await dxfDashed('cover.dxf');
  ok(onlyCover > 0 && onlyCover < before, `cover Show: its dashes only (${onlyCover} of ${before})`);
  ok(dxfCover > dxfOff && dxfCover < dxf0, `DXF hidden: off ${dxfOff}, cover shown ${dxfCover}, all ${dxf0}`);
  await shot('2-cover-only');
  return { onlyCover };
};

try {
  console.log('\n== MW.1479: an assembly export as a saved view');
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  await open(FILE);
  await exportMenu(true);
  ok(await page.locator('[data-export-menu] button[data-export-parts]').count() === 2, 'Export menu: Parts: All / As saved view');
  ok(/Parts/.test(await page.textContent('[data-export-menu] [data-export-parts]')), 'under the heading Parts');
  await shot('1-menu'); await exportMenu(false);
  const all = tris(await stl('all.stl'));
  const was = await screen();
  await choose('v1');
  const inStl = await stl('inside.stl');
  ok(all > 24 && tris(inStl) === 24, `STL: All ${all} triangles, As saved view ${tris(inStl)} (two blocks of 12)`);
  ok(/2 of 3 parts written/.test(await h.statusText()), 'status: ' + await h.statusText());
  const m = fs.readFileSync(await download(() => cmd('export-3mf'), 'inside.3mf'), 'latin1');
  ok((m.match(/<object /g) || []).length === 2 && (m.match(/<item /g) || []).length === 2 && !/name="Cover/.test(m), '3MF: two objects, no Cover');
  ok(await screen() === was, 'the screen is as before: three parts, same camera');

  console.log('\n== the assistant');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const call = (args) => pc(async (args) => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name: 'part_export', arguments: args } }, 'fx', { name: 'Helper', version: '1' }); return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n') }; }, args);
  await choose('all');
  let said;
  const byTool = fs.readFileSync(await download(async () => { said = await call({ format: 'stl', savedView: 'Inside' }); }, 'tool.stl'));
  ok(!said.isError && byTool.equals(inStl), 'part_export savedView "Inside" writes the same STL file: ' + said.text.slice(0, 160));
  const bad = await call({ format: 'stl', savedView: 'Nowhere' });
  ok(bad.isError && /Nowhere/.test(bad.text) && /Inside/.test(bad.text), 'an unknown view is refused, naming the views: ' + bad.text.slice(0, 160));
  await choose('v1');

  console.log('\n== the view is deleted');
  await pc(() => { document.querySelector('[data-views-menu]').open = true; });
  await page.click('[data-saved-views] .pc-views-row:has-text("Inside") [data-saved-view]', { button: 'right' });
  await page.click('[data-saved-views] [data-view-act="delete"]'); await wait(400);
  ok(/Exports hold every part again/.test(await h.statusText()), 'said: ' + await h.statusText());
  ok(!/exportSavedView/.test(await pc(() => window.partcraft.asmText())) && tris(await stl('after.stl')) === all, 'every part is written again');

  console.log('\n== STEP (an assembly cut makes the mesh engine write it)');
  await open(withCut);
  console.log('  info cut ' + await pc(() => JSON.stringify([JSON.parse(window.partcraft.asmText()).cuts, [...document.querySelectorAll('[data-cmd="export-step"]')].map((b) => [b.disabled, b.title])])));
  const step = async (as) => fs.readFileSync(await download(async () => { await cmd('export-step'); await wait(1500); console.log('  info status ' + await h.statusText()); await page.waitForSelector('dialog[open] button[data-key="faceted"]', { timeout: 3000 }).then((b) => b.click()).catch(() => {}); }, as), 'latin1');
  const names = (t) => [...t.matchAll(/FACETED_BREP\('([^']*)'/g)].map((x) => x[1]);
  const s1 = names(await step('inside.step'));
  ok(s1.length === 2 && !s1.some((n) => /Cover/.test(n)), 'STEP as saved view: ' + s1.join(', '));
  await choose('all');
  const s2 = names(await step('all.step'));
  ok(s2.length === 3 && s2.some((n) => /Cover/.test(n)), 'STEP All: ' + s2.join(', '));

  console.log('\n== drawing: hidden lines part by part');
  await open(FILE);
  await front();
  const { onlyCover } = await perPart();
  const text = await pc(() => window.partcraft.asmText());
  await pc(() => window.partcraft.leaveDrawing()); await wait(400);
  await open(text);
  await front();
  ok(await dashes() === onlyCover, 'saved and reopened: the choices are kept (' + await dashes() + ')');
  await pc(() => window.partcraft.leaveDrawing()); await wait(300);

  console.log('\n== once more with Exact Solids on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; if (p.off) delete p.off['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await open(FILE);
  await page.waitForFunction(() => !!window.ccExactSolids, null, { timeout: 30000 }).catch(() => {});
  console.log('  info Exact Solids ' + await pc(() => !!window.ccExactSolids));
  await choose('v1');
  ok(tris(await stl('ex-inside.stl')) === 24, 'As saved view: two parts');
  await front();
  await perPart();

  const badp = h.problems.filter((p) => !/status of 429/.test(p));
  ok(badp.length === 0, 'no console errors' + (badp.length ? ': ' + badp.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
