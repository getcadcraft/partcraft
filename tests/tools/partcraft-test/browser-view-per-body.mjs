#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-view-per-body.mjs — 0.16 MW.1272 in the lab: /lab/partcraft with the Exact Solids add-on on (bodies need it). A rounded box
 * with a hole and a pin in it. A drawing: the front view's "Per body" fold (hidden lines and tangent edges by body, Reset, the SVG and
 * DXF follow, a deleted body drops out); a saved view "Inside" that hides the box: Add a view uses it whole, "Follow this saved view",
 * Bodies › As saved view for exports, and Render picture › View, with the screen unchanged.
 *   tools/gpu-remote/run.sh --session mw1272 --lab --timeout 600 -- tools/partcraft-test/browser-view-per-body.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TMP = path.join(REPO, 'tmp/mw1272/browser'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1272/shots');
const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, built, shot, tool } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const settled = async () => { await wait(200); await page.waitForFunction(() => window.partcraft.drawing?.sheet && !window.partcraft.drawing.pending, null, { timeout: 60000 }); await wait(100); };
const download = async (fn, as) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); const f = path.join(TMP, as || d.suggestedFilename()); await d.saveAs(f); return f; };
const propsTab = async (re = 'prop') => { await page.evaluate((re) => { const b = [...document.querySelectorAll('[id^="pc-tab-"]')].find((x) => new RegExp(re).test(x.id)); b?.click(); }, re); await wait(200); };
const selectView = async (id) => { await page.locator(`[data-props] [data-view-row="${id}"] button`).last().click(); await settled(); };
/** Line pieces of each view on the sheet on screen: dashed (hidden), phantom (tangent thin), and all. */
const lines = () => pc(() => {
  const sh = window.partcraft.drawing.sheet, out = {};
  const inside = (m, g) => [[g[0], g[1]], [g[2], g[3]]].every(([x, y]) => x >= m.x - 0.01 && x <= m.x + m.w + 0.01 && y >= m.y - 0.01 && y <= m.y + m.h + 0.01);
  for (const [id, m] of Object.entries(sh.maps)) {
    const of = (f) => sh.strokes.filter(f).flatMap((s) => s.segs).filter((g) => inside(m, g));
    out[id] = { dashed: of((s) => s.dash?.join() === '2,1').length, thin: of((s) => s.tangent).length, all: of(() => true).length, w: +(m.w).toFixed(2), h: +(m.h).toFixed(2) };
  }
  return out;
});
const doc = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.drawing || {})));
const menu = async () => { if (!(await pc(() => document.querySelector('[data-views-menu]').open))) await page.click('[data-views-menu] > summary'); };
const saveView = async (name) => {
  await menu(); await page.click('[data-views-menu] [data-cmd="view-save"]');
  await page.waitForSelector('dialog[open] [data-view-name]');
  await page.fill('dialog[open] [data-view-name]', name); await page.keyboard.press('Enter');
  await page.waitForSelector('dialog.pc-dialog', { state: 'detached' });
};
const act = async (name, what) => { await menu(); await page.click(`[data-saved-views] .pc-views-row:has-text("${name}") [data-saved-view]`, { button: 'right' }); await page.click(`[data-saved-views] [data-view-act="${what}"]`); await wait(300); };
const toggleBody = async (id) => { await pc(([id]) => { const P = window.partcraft; P.commit('t', () => { const i = (P.part.bodyInfo ||= {}); const e = (i[id] ||= {}); if (e.hidden) delete e.hidden; else e.hidden = true; }); }, [id]); await built(); };
const screen = () => pc(() => JSON.stringify([window.partcraft.view.camState(), window.partcraft.part.bodyInfo || {}, window.partcraft.part.exportVisibleOnly || null]));
const stlTriangles = (f) => fs.readFileSync(f).readUInt32LE(80);
const dxfDashed = (f) => (fs.readFileSync(f, 'latin1').match(/PC-HIDDEN\r?\n/g) || []).length;
const openDrawing = async () => { await tool('drawing'); await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 60000 }); await settled(); };
const closeDrawing = async () => { await tool('dr-back'); await page.waitForFunction(() => window.partcraft.mode !== 'drawing', null, { timeout: 30000 }); await wait(300); };

try {
  console.log('\n== MW.1272: per body lines and a saved view used whole');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  const json = await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Housing');
    const sketch = (draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id; };
    const slot = (sk, x0, x1, y0, y1, r) => {
      S.addLine(sk, [x0 + r, y0], [x1 - r, y0]); S.addArc(sk, [x1 - r, y0 + r], [x1 - r, y0], [x1, y0 + r]);
      S.addLine(sk, [x1, y0 + r], [x1, y1 - r]); S.addArc(sk, [x1 - r, y1 - r], [x1, y1 - r], [x1 - r, y1]);
      S.addLine(sk, [x1 - r, y1], [x0 + r, y1]); S.addArc(sk, [x0 + r, y1 - r], [x0 + r, y1], [x0, y1 - r]);
      S.addLine(sk, [x0, y1 - r], [x0, y0 + r]); S.addArc(sk, [x0 + r, y0 + r], [x0, y0 + r], [x0 + r, y0]);
    };
    P.addFeature(part, 'extrude', { sketch: sketch((sk) => { slot(sk, 0, 60, 0, 40, 6); S.addCircle(sk, [30, 20], 10); }), depth: 20 });
    P.addFeature(part, 'extrude', { sketch: sketch((sk) => S.addCircle(sk, [30, 20], 5)), depth: 20, op: 'new' });
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Housing.partcraft.json'), json);
  await built();
  await page.waitForFunction(() => (window.partcraft.regen?.bodies || []).length >= 2, null, { timeout: 240000 }).catch(() => {});
  console.log('  info add-on ' + await pc(() => !!window.ccExactSolids) + ', engine chip: ' + await pc(() => document.querySelector('.pc-kernel, [data-krn]')?.textContent || '') + ', ' + await pc(() => JSON.stringify([...(window.partcraft.regen.results || [])].map(([k, r]) => [k, r.status, r.message || '']))));
  const bodies = await pc(() => (window.partcraft.regen.bodies || []).map((b) => ({ id: b.id, volume: b.volume })));
  ok(bodies.length === 2, 'two bodies: ' + JSON.stringify(bodies));
  if (bodies.length !== 2) throw new Error('no bodies: the rest needs them');
  const [box, pin] = bodies.map((b) => b.id);

  console.log('\n== a saved view "Inside" that hides the box');
  await toggleBody(box);
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); });
  await wait(600);
  await saveView('Inside');
  await toggleBody(box);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await wait(600);
  ok((await pc(() => window.partcraft.part.savedViews[0].hide.bodies.join())) === box, 'the saved view hides the box');

  console.log('\n== per body');
  await propsTab(); await openDrawing();
  const base = await lines();
  await selectView('front');
  await page.waitForSelector('[data-props] details[data-per-body="front"]', { timeout: 20000 });
  ok((await page.textContent('[data-props] details[data-per-body="front"] summary')) === 'Per body', 'the fold is under the view\'s rows');
  await page.click('[data-props] details[data-per-body="front"] summary');
  const opts = async (sel) => (await page.locator(`[data-props] ${sel} option`).allTextContents()).join('|');
  ok(await opts(`[data-body-hidden="${pin}"]`) === 'As the view|Show|Leave out' && await opts(`[data-body-tangent="${pin}"]`) === 'As the view|Show|Thin|Leave out', 'the choices');
  await page.selectOption(`[data-props] [data-body-hidden="${pin}"]`, 'off'); await settled();
  const noPin = await lines();
  ok(noPin.front.dashed > 0 && noPin.front.dashed < base.front.dashed, `pin Leave out: its dashed lines go, the box keeps its own (${base.front.dashed} → ${noPin.front.dashed})`);
  ok(await page.locator('[data-props] details[data-per-body="front"][open]').count() === 1, 'the fold stays open');
  await shot('1-pin-left-out');
  await page.click('[data-props] [data-draw="view-done"]'); await settled();
  const svg1 = await download(() => tool('dr-svg'), 'pin-out.svg'), dxf1 = await download(() => tool('dr-dxf'), 'pin-out.dxf'), pdf1 = await download(() => tool('dr-pdf'), 'pin-out.pdf');
  await selectView('front');
  await page.locator('[data-props] details[data-per-body="front"] summary').evaluate((s) => { if (!s.parentElement.open) s.click(); });
  await page.click('[data-props] [data-draw="per-body-reset"]'); await settled();
  ok(JSON.stringify(await lines()) === JSON.stringify(base) && !(await doc()).layout?.front?.perBody, 'Reset: every body as the view');
  await page.click('[data-props] [data-draw="view-done"]'); await settled();
  const dxf0 = await download(() => tool('dr-dxf'), 'base.dxf'), svg0 = await download(() => tool('dr-svg'), 'base.svg'), pdf0 = await download(() => tool('dr-pdf'), 'base.pdf');
  ok(dxfDashed(dxf1) < dxfDashed(dxf0) && fs.readFileSync(svg1, 'utf8') !== fs.readFileSync(svg0, 'utf8') && !fs.readFileSync(pdf1).equals(fs.readFileSync(pdf0)), `SVG, DXF and PDF follow (DXF hidden ${dxfDashed(dxf0)} → ${dxfDashed(dxf1)})`);
  // tangent edges
  await selectView('front');
  await page.locator('[data-props] details[data-per-body="front"] summary').evaluate((s) => { if (!s.parentElement.open) s.click(); });
  await page.selectOption(`[data-props] [data-body-tangent="${box}"]`, 'thin'); await settled();
  const thin = await lines();
  ok(thin.front.thin > 0, 'box tangent Thin: ' + thin.front.thin + ' phantom pieces');
  await page.selectOption('[data-props] [data-draw="view-tangent"]', 'thin'); await settled();
  await page.selectOption(`[data-props] [data-body-tangent="${box}"]`, 'off'); await settled();
  ok((await lines()).front.thin === 0, 'view Thin, box Leave out: none left');
  await page.selectOption('[data-props] [data-draw="view-tangent"]', ''); await settled();
  await page.click('[data-props] [data-draw="per-body-reset"]'); await settled();

  console.log('\n== Add a view › Inside');
  await page.click('[data-props] [data-draw="view-done"]'); await settled();
  const named = await page.locator('[data-props] [data-draw="add-view"] option').evaluateAll((l) => l.map((o) => o.value).find((v) => v.startsWith('named:')));
  await page.selectOption('[data-props] [data-draw="add-view"]', named); await settled(); await wait(500); await settled();
  const vid = await pc(() => window.partcraft.drawing.view);
  const withView = await lines();
  const sc = await pc(() => window.partcraft.drawing.sheet.maps[window.partcraft.drawing.view].s);
  ok(vid && Math.abs(withView[vid].w / sc - 10) < 0.1, `the view shows the pin only: ${withView[vid]?.w / sc} mm wide (the box is 60)`);
  await shot('2-inside');
  ok(await page.isChecked(`[data-props] [data-saved-follow="${vid}"] input`).catch(() => page.isChecked(`[data-props] input[data-saved-follow="${vid}"]`)), '"Follow this saved view" is ticked');
  // change what Inside hides: hide the pin instead
  await closeDrawing();
  await toggleBody(pin);
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await wait(500);
  await act('Inside', 'update');
  await toggleBody(pin);
  await openDrawing();
  let now = await lines(); let s = await pc((v) => window.partcraft.drawing.sheet.maps[v].s, vid);
  ok(Math.abs(now[vid].w / s - 60) < 0.1, `followed: the view shows the box now (${now[vid].w / s} mm wide)`);
  await selectView(vid);
  await page.locator(`[data-props] [data-saved-follow="${vid}"]`).first().click(); await settled();
  ok((await doc()).layout[vid].saved.follow === false, 'unticked');
  await closeDrawing();
  await toggleBody(box);
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await wait(500);
  await act('Inside', 'update');
  await toggleBody(box);
  await openDrawing();
  now = await lines(); s = await pc((v) => window.partcraft.drawing.sheet.maps[v].s, vid);
  ok(Math.abs(now[vid].w / s - 60) < 0.1, `unticked: it keeps what it had (${now[vid].w / s} mm)`);

  console.log('\n== Bodies › As saved view (exports)');
  await closeDrawing(); await propsTab(); 
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait(500);
  const stlAll = await download(() => pc(() => document.querySelector('[data-cmd="export-stl"]').click()), 'all.stl');
  const before = await screen();
  await page.waitForSelector('select[data-export-view]', { timeout: 20000 });
  await page.selectOption('select[data-export-view]', 'v1'); await built(); await wait(300);
  ok((await screen()) === before, 'the screen and the tick do not change');
  ok(/now hold the bodies this saved view shows, .*\(1\)|\(1\)/.test(await page.textContent('[data-export-view-note]')), 'the app says what the exports hold');
  const stlIn = await download(() => pc(() => document.querySelector('[data-cmd="export-stl"]').click()), 'inside.stl');
  ok(stlTriangles(stlIn) > 0 && stlTriangles(stlIn) < stlTriangles(stlAll), `STL holds the pin only: ${stlTriangles(stlIn)} of ${stlTriangles(stlAll)} triangles`);
  await shot('3-export-choice');
  await page.selectOption('select[data-export-view]', ''); await built();

  console.log('\n== Render picture › View');
  await page.selectOption('[data-workspace]', 'render');
  await page.waitForSelector('select[data-pcrender-view]', { timeout: 30000 });
  ok((await page.locator('select[data-pcrender-view] option').allTextContents()).join('|') === 'Current|Inside', 'View: Current / Inside');
  const state = () => pc(() => { const S = window.partcraft.WS.getWorkspace('render')._state; return { last: S.last, running: !!S.running }; });
  const picture = async () => {
    await page.click('[data-pcrender-go]');
    await page.waitForFunction(() => { const S = window.partcraft.WS.getWorkspace('render')._state; return S.last && !S.running && document.querySelector('[data-pcrender-save]'); }, null, { timeout: 180000 });
    const png = await download(() => page.click('[data-pcrender-save]'), 'r' + Date.now() + '.png');
    await page.click('[data-pcrender-close]'); await wait(200);
    return fs.readFileSync(png);
  };
  await page.selectOption('select[data-pcrender-engine], [data-pcrender-engine]', 'fast');
  const cur = await picture();
  const before2 = await screen();
  await page.selectOption('select[data-pcrender-view]', 'v1'); await wait(200);
  const inside = await picture();
  ok(!cur.equals(inside), `the picture from "Inside" differs (${cur.length} / ${inside.length} bytes)`);
  fs.writeFileSync(path.join(TMP, 'render-inside.png'), inside); fs.copyFileSync(path.join(TMP, 'render-inside.png'), path.join(a.out, 'render-inside.png'));
  fs.writeFileSync(path.join(a.out, 'render-current.png'), cur);
  ok((await screen()) === before2, 'the screen view is as before');
  await page.selectOption('[data-workspace]', 'standard').catch(() => page.selectOption('[data-workspace]', { index: 0 }));
  await wait(500);

  console.log('\n== a body deleted later, a saved view deleted');
  await propsTab(); await openDrawing(); await selectView('front');
  await page.locator('[data-props] details[data-per-body="front"] summary').evaluate((s) => { if (!s.parentElement.open) s.click(); });
  await page.selectOption(`[data-props] [data-body-hidden="${pin}"]`, 'off'); await settled();
  await closeDrawing();
  await pc((id) => { const P = window.partcraft; P.commit('rm', () => { P.P.addFeature(P.part, 'removebody', { bodies: [id] }); }); }, pin);
  await built();
  await openDrawing(); await selectView('front');
  ok(await page.locator(`[data-props] [data-body-hidden="${pin}"]`).count() === 0 && (await doc()).layout.front.perBody[pin].hiddenEdges === 'off', 'the deleted body drops out of the list, without an error');
  await closeDrawing();
  await act('Inside', 'delete');
  await openDrawing(); await selectView(vid);
  ok(await page.locator(`[data-props] [data-saved-gone="${vid}"]`).count() === 1, 'the panel says the saved view is deleted; the view stays');
  ok(vid in (await lines()), 'still drawn');
  await shot('4-gone');
  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
