#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-view-hide-bodies.mjs — 0.16 MW.1580 in the lab: /lab/partcraft with the Exact Solids add-on on. A plate, a block and a pin
 * (three bodies): the drawing's view list of bodies with an eye each, a body hidden in one view only, its dimension kept and listed,
 * a projected view starting with the parent's list, the last eye, PDF, save and reopen, and one part of an assembly.
 *   node tools/partcraft-test/browser-view-hide-bodies.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { threeBodies } from './three-bodies.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const imp = (f) => import(pathToFileURL(DEV + f).href);
const TMP = path.join(REPO, 'tmp/mw1580/browser'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1580/shots');
const I18N = await imp('i18n.js'); I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await imp('assembly.js'), P = await imp('part.js'), S = await imp('sketch.js');

// a loaded server can take longer than one page-load timeout: try the start a few times
let h = null;
for (let i = 0; !h; i++) { try { h = await startHarness({ ...a, exact: false }); } catch (e) { if (i >= 2 || !/Timeout/.test(String(e))) throw e; console.log('  info start timed out, again'); } }
const { page, ctx, ok, pc, built, shot, tool } = h;
page.setDefaultNavigationTimeout(120000);
const wait = (ms = 250) => page.waitForTimeout(ms);
const settled = async () => { await wait(200); await page.waitForFunction(() => window.partcraft.drawing?.sheet && !window.partcraft.drawing.pending, null, { timeout: 60000 }); await wait(150); };
const download = async (cmd, as) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), tool(cmd)]); const f = path.join(TMP, as); await d.saveAs(f); return fs.readFileSync(f); };
const openDrawing = async () => { await pc(() => window.partcraft.enterDrawing()); await page.waitForFunction(() => window.partcraft.drawing?.sheet, null, { timeout: 60000 }); await settled(); };
/** Line pieces of each view on the screen's sheet. */
const counts = () => pc(() => {
  const sh = window.partcraft.drawing.sheet, out = {};
  const inside = (m, g) => [[g[0], g[1]], [g[2], g[3]]].every(([x, y]) => x >= m.x - 0.01 && x <= m.x + m.w + 0.01 && y >= m.y - 0.01 && y <= m.y + m.h + 0.01);
  for (const [id, m] of Object.entries(sh.maps)) out[id] = sh.strokes.flatMap((s) => s.segs).filter((g) => inside(m, g)).length;
  return out;
});
/** Line pieces of view `id` whose middle lies inside the model box [u0, v0, u1, v1] of that view. */
const inBox = (id, box) => pc(([id, [u0, v0, u1, v1]]) => {
  const sh = window.partcraft.drawing.sheet, m = sh.maps[id], p = m.toSheet(u0, v0), q = m.toSheet(u1, v1);
  return sh.strokes.flatMap((s) => s.segs).filter((g) => { const x = (g[0] + g[2]) / 2, y = (g[1] + g[3]) / 2; return x > p[0] && x < q[0] && y > p[1] && y < q[1]; }).length;
}, [id, box]);
const select = async (id) => { await page.locator(`[data-props] [data-view-row="${id}"] button`).last().click(); await settled(); };
const done = async () => { await page.click('[data-props] [data-draw="view-done"]'); await settled(); };
const openFold = async (id) => page.locator(`[data-props] details[data-per-body="${id}"] summary`).evaluate((s) => { if (!s.parentElement.open) s.click(); });
const eye = async (body) => { await page.click(`[data-props] [data-body-eye="${body}"]`); await settled(); };
const eyes = () => page.locator('[data-props] [data-body-eye]').evaluateAll((l) => l.map((b) => ({ id: b.dataset.bodyEye, closed: b.getAttribute('aria-pressed') === 'true', off: b.disabled, title: b.title })));
const lay = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.drawing && (window.partcraft.asm?.drawing || window.partcraft.part.drawing)?.layout || {})));

try {
  console.log('\n== MW.1580: bodies of a view');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); localStorage.setItem('cc-autofocus', 'off'); });
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Three.partcraft.json'), P.toJSON(threeBodies(P, S)));
  await built();
  await page.waitForFunction(() => (window.partcraft.regen?.bodies || []).length >= 3, null, { timeout: 240000 }).catch(() => {});
  const [plate, block, pin] = await pc(() => (window.partcraft.regen.bodies || []).map((b) => b.id));
  ok(!!pin, 'three bodies');
  await openDrawing();
  await pc(() => window.partcraft.commit('t', () => { window.partcraft.part.drawing ||= { section: null, detail: null, notes: [] }; window.partcraft.part.drawing.section = { of: 'front', at: -25 }; }));
  await built(); await settled(); await wait(500); await settled();
  const base = await counts();
  ok(base.front > 0 && base.section > 0, 'the standard views and a section: ' + JSON.stringify(base));
  const BLOCK = [7.9, 5.1, 28.1, 20.1], PIN = [53.9, 5.1, 66.1, 30.1];
  ok((await inBox('front', BLOCK)) >= 0 && (await inBox('section', PIN)) > 0, 'the section is hatched at the pin');

  // a dimension on the block in the front view
  const made = await pc((block) => {
    const P = window.partcraft, r = P.regen, fb = new Map(r.faces.map((f, i) => [f.name, r.faceBody[i]]));
    const e = r.edges.find((x) => x.type === 'line' && x.faces.every((f) => fb.get(f) === block) && Math.abs(x.a[0] - x.b[0]) > 5 && Math.abs(x.a[1] - x.b[1]) < 1e-6 && Math.abs(x.a[1] - 20) < 1e-6);
    if (!e) return false;
    P.commit('dim', () => { P.part.drawing.dims = [{ id: 'm1', view: 'front', type: 'aligned', off: [0, 8], refs: [{ k: 'l', faces: e.faces, p: e.at, a: e.a, b: e.b }] }]; });
    return true;
  }, block);
  ok(made, 'a dimension on an edge of the block');
  await built(); await settled(); await wait(400); await settled();
  const dim = () => pc(() => { const d = window.partcraft.drawing.sheet.dims.find((q) => q.id === 'm1'); return d ? { text: d.text, box: d.box.map((v) => +v.toFixed(2)), lost: d.lost } : null; });
  const dim0 = await dim();
  ok(dim0 && !dim0.lost, 'drawn: ' + dim0?.text);
  const all = await counts();
  const pdf0 = await download('dr-pdf', 'all.pdf');

  console.log('\n== the block hidden in the front view');
  await select('front'); await openFold('front');
  ok((await eyes()).length === 3, 'the front view lists three bodies');
  const before = await inBox('front', BLOCK);
  await eye(block);
  ok(await page.locator('[data-props] details[data-per-body="front"][open]').count() === 1, 'the fold stays open');
  const hid = await counts();
  ok(hid.front < all.front, `front loses lines (${all.front} → ${hid.front})`);
  ok(before > 0 && (await inBox('front', BLOCK)) === 0, `no line inside the block's box (was ${before})`);
  ok(['top', 'right', 'iso', 'section'].every((k) => hid[k] === all[k]), 'top, right, iso, section unchanged: ' + JSON.stringify(hid));
  ok((await dim()) === null && (await page.locator('[data-props] [data-body-hidden-row="m1"]').count()) === 1, 'the dimension is listed as not shown, not drawn');
  ok((await page.textContent('[data-props] [data-body-hidden]:not([data-body-hidden-row])').catch(() => '')).length >= 0 && (await page.textContent('[data-props]')).includes('Not shown: body hidden'), 'under "Not shown: body hidden"');
  ok(await page.locator(`[data-props] [data-body-hidden="${block}"]`).isDisabled(), 'its style choices are greyed');
  await shot('1-block-hidden');
  const pdf1 = await download('dr-pdf', 'hidden.pdf');
  ok(!pdf0.equals(pdf1) && pdf1.length < pdf0.length, `the PDF follows (${pdf0.length} → ${pdf1.length} bytes)`);
  await done();
  ok((await page.textContent('[data-props] [data-view-row="front"]')).includes('1 hidden'), 'the view list says "1 hidden"');
  await select('front'); await openFold('front');
  await eye(block);
  const back = await dim();
  ok(back && back.text === dim0.text && JSON.stringify(back.box) === JSON.stringify(dim0.box), 'eye open: the dimension back, same place and value');
  await eye(block);

  console.log('\n== a projected view from the front while the block is hidden');
  const views0 = Object.keys(await counts());
  await page.selectOption('[data-props] [data-draw="projected"]', 'left'); await settled(); await wait(500); await settled();
  const vid = Object.keys(await counts()).find((k) => !views0.includes(k));
  ok(!!vid && (await lay())[vid]?.hideBodies?.join() === block, 'the new view starts without the block');
  if (!(await page.locator(`[data-props] [data-draw-view="${vid}"]`).count())) { if (await page.locator('[data-props] [data-draw="view-done"]').count()) await done(); await select(vid); }
  await openFold(vid);
  await eye(block);
  ok(!(await lay())[vid]?.hideBodies && (await lay()).front.hideBodies.join() === block, 'its eye opened: the front view stays without');
  await eye(plate); await eye(block);
  const list = await eyes();
  const lastOne = list.find((q) => q.id === pin);
  ok(lastOne.off && lastOne.title === 'A view needs one body.' && (await page.locator(`[data-props] [data-bodies-last="${vid}"]`).count()) === 1, 'the last eye cannot be closed');
  await done();
  ok((await page.textContent(`[data-props] [data-view-row="${vid}"]`)).includes('2 hidden'), '"2 hidden" in the view list');
  await select(vid); await openFold(vid);
  await page.click('[data-props] [data-draw="bodies-show-all"]'); await settled();
  ok(!(await lay())[vid]?.hideBodies, 'Show all');
  await done();

  console.log('\n== the pin hidden in the section view');
  const pre = await counts();
  await select('section'); await openFold('section');
  await eye(pin);
  ok((await inBox('section', PIN)) === 0, 'no hatch or line of the pin in the section');
  const sec = await counts();
  ok(sec.section < pre.section && ['front', 'top', 'right', 'iso'].every((k) => sec[k] === pre[k]), `only the section changes (${pre.section} → ${sec.section})`);
  await shot('2-section');
  await done();

  console.log('\n== save and reopen');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(saved).version === 223, `version ${JSON.parse(saved).version} with a hidden body`);
  await h.open();
  await pc(() => { const d = document.querySelector('[data-autosave-dialog]'); if (d) { d.close?.(); d.remove(); } });
  await pc((t) => { window.partcraft.openText(t, 'Three2.partcraft.json'); return true; }, saved);
  await wait(3000);
  console.log('  info dialogs: ' + JSON.stringify(await pc(() => [...document.querySelectorAll('dialog[open]')].map((x) => x.textContent.slice(0, 160)))) + ' name ' + await pc(() => window.partcraft.part.name));
  await built(); await openDrawing();
  ok((await lay()).front.hideBodies.join() === block && (await lay()).section.hideBodies.join() === pin, 'the lists are back');
  const plain = await pc(() => { const q = JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)); for (const l of Object.values(q.drawing.layout || {})) delete l.hideBodies; return window.partcraft.P.toJSON(window.partcraft.P.readPart(JSON.stringify(q))); });
  ok(JSON.parse(plain).version < 223, `without one it keeps the old version (${JSON.parse(plain).version})`);

  console.log('\n== an assembly of two parts');
  const box = (name) => { const part = P.newPart(name), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 }); return part; };
  const asm = A.newAssembly('Pair'); A.insertPart(asm, box('Left')); const two = A.insertPart(asm, box('Right'));
  two.place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 60, 0, 0, 1];
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Pair.partcraft-asm.json'), A.toJSON(asm));
  await pc(() => window.partcraft.asmBuilt()); await wait(500);
  await pc(() => { const d = document.querySelector('[data-autosave-dialog]'); if (d) { d.close?.(); d.remove(); } });
  await openDrawing();
  const asm0 = await counts();
  await select('front'); await openFold('front');
  const ids = (await eyes()).map((q) => q.id);
  ok(ids.length === 2, 'two parts listed');
  await eye(ids[1]);
  const asm1 = await counts();
  ok(asm1.front < asm0.front && ['top', 'right', 'iso'].every((k) => asm1[k] === asm0[k]), `one part out of the front view only (${asm0.front} → ${asm1.front}): ${JSON.stringify(asm1)}`);
  ok((await eyes()).find((q) => q.id === ids[0]).off, 'the last part\'s eye cannot close');
  await shot('3-assembly');
  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
