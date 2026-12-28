#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-mw1385.mjs — 0.16 MW.1385 (show one saved view in every open part at once) on https://getcadcraft.com/lab/partcraft,
 * three tabs of one browser: A has the views Front work and Inside, B has its own "front WORK" with a sketch hidden in it,
 * C has no views.
 *   node tools/partcraft-test/browser-mw1385.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, built, shot, problems } = h;
await page.evaluate(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
await h.open();
const tab = async (name) => {
  const p = await h.ctx.newPage();
  p.on('pageerror', (e) => problems.push(name + ' pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push(name + ' console: ' + m.text()); });
  await p.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load' });
  await p.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  return p;
};
/** A part of two boxes; views = [name, eye, up, hideSecondSketch]. */
const load = async (p, name, views, size) => {
  await p.waitForFunction(() => window.ccAddons, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  const text = await p.evaluate(([nm, vs, k]) => {
    const { P, S } = window.partcraft;
    const part = P.newPart(nm);
    const sk = (a, b) => { const s = S.newSketch(); S.addRect(s, a, b); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); };
    const s1 = sk([0, 0], [40 * k, 20 * k]); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 * k });
    const s2 = sk([60 * k, 0], [90 * k, 30 * k]);
    const j = JSON.parse(P.toJSON(part));
    if (vs.length) j.savedViews = vs.map(([n, eye, up, hide], i) => ({ id: 'v' + (i + 1), name: n, cam: { eye, target: [0, 0, 0], up, half: 33, lens: 'parallel' }, hide: { bodies: [], sketches: hide ? [s2.id] : [], planes: false } }));
    return JSON.stringify(j);
  }, [name, views, size]);
  for (let i = 0; i < 20; i++) {   // refused while the page still builds its first part: ask again
    await p.evaluate(([t, f]) => window.partcraft.openText(t, f), [text, name + '.partcraft.json']);
    await p.evaluate(() => window.partcraft.built());
    if (await p.evaluate((n) => window.partcraft.part.name === n, name)) break;
    await p.waitForTimeout(1500);
  }
  await p.waitForTimeout(500);
};
const cam = (p) => p.evaluate(() => window.partcraft.view.camState());
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const dir = (c) => unit(c.target.map((x, i) => x - c.eye[i]));
const near = (a, b, tol = 2e-3) => a.every((x, i) => Math.abs(x - b[i]) < tol);
const snap = (p) => p.evaluate(() => ({ undo: window.partcraft.undoDepth, dirty: window.partcraft.dirty, views: JSON.stringify(window.partcraft.part.savedViews || null), hidden: window.partcraft.part.features.filter((f) => f.type === 'sketch' && f.hidden).map((f) => f.id).join(), mode: window.partcraft.mode }));
const status = (p) => p.textContent('[data-status]');
const viewsMenu = async () => { if (!(await page.evaluate(() => document.querySelector('[data-views-menu]').open))) await page.click('[data-views-menu] > summary'); };
const showFromMenu = async (name) => {
  await viewsMenu();
  await page.click(`[data-saved-views] .pc-views-row:has-text("${name}") [data-view-more]`);
  await page.click('[data-saved-views] [data-view-act="show-all"]');
  await page.waitForTimeout(1500);
};

try {
  console.log('\n== MW.1385: show one view in every open part');
  await load(page, 'Part A', [['Front work', [0, 0, 100], [0, 1, 0], false], ['Inside', [100, 0, 0], [0, 1, 0], false]], 1);
  console.log('-- alone');
  await showFromMenu('Front work');
  ok(/No other open part answered/.test(await status(page)), 'no other part: ' + await status(page));

  console.log('-- three tabs, from the view\'s own menu');
  const b = await tab('B'), c = await tab('C');
  await load(b, 'Part B', [['front WORK', [-100, 0, 0], [0, 1, 0], true]], 1);
  await load(c, 'Part C', [], 3);
  await b.evaluate(() => { window.partcraft.view.orbitBy(90, -20); });
  await c.evaluate(() => { window.partcraft.view.orbitBy(130, -35); });
  await page.waitForTimeout(400);
  const b0 = await snap(b), c0 = await snap(c), a0 = await snap(page), camA0 = await cam(page);
  ok(b0.hidden === '', 'B shows its sketch before');
  await showFromMenu('Front work');
  const sa = await status(page);
  ok(/1 took its own view/.test(sa) && /1 took the camera/.test(sa) && !/busy/.test(sa), 'A says: ' + sa);
  const bc = await cam(b), cc = await cam(c), b1 = await snap(b), c1 = await snap(c);
  ok(near(dir(bc), [1, 0, 0]) && Math.abs(bc.half - 33) < 1e-3, 'B is at its own Front work (its own camera, not A\'s): ' + JSON.stringify(dir(bc)));
  ok(b1.hidden !== '', 'B\'s sketch is hidden: ' + b1.hidden + ' | ' + await status(b));
  ok(near(dir(cc), [0, 0, -1]) && near(cc.up, [0, 1, 0]), 'C looks the same way with the same up: ' + JSON.stringify([dir(cc), cc.up]));
  const box = await c.evaluate(() => { const bx = window.partcraft.view.box; return { mid: [0, 1, 2].map((i) => (bx.min.toArray()[i] + bx.max.toArray()[i]) / 2), r: Math.hypot(...[0, 1, 2].map((i) => bx.max.toArray()[i] - bx.min.toArray()[i])) / 2 }; });
  ok(near(cc.target, box.mid, 0.05) && Math.abs(cc.half - box.r * 1.1) < 0.05, `C fits its own shape (half ${cc.half.toFixed(2)}, its box radius ${box.r.toFixed(2)}, not A's 33)`);
  ok(b1.undo === b0.undo && c1.undo === c0.undo && b1.dirty === false && c1.dirty === false && b1.views === b0.views && c1.views === c0.views, `no undo step, not marked changed, views as they were: ${JSON.stringify([b0.undo, b1.undo, c0.undo, c1.undo, b1.dirty, c1.dirty])}`);
  const a1 = await snap(page), camA1 = await cam(page);
  ok(a1.undo === a0.undo && a1.dirty === a0.dirty && near(dir(camA1), dir(camA0)), 'A itself is as it was');
  for (const [p, n] of [[b, 'b'], [c, 'c'], [page, 'a']]) { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({ path: h.OUT + `/mw1385-${n}.png` }); }

  console.log('-- a sketch open in B; the button in the Views panel');
  const sk = await b.evaluate(() => window.partcraft.part.features.find((f) => f.type === 'sketch').id);
  await b.evaluate((id) => window.partcraft.editSketch(id), sk);
  await b.waitForTimeout(900);
  const bs0 = await snap(b), camB0 = await cam(b);
  ok(bs0.mode === 'sketch', 'B is in a sketch');
  await c.evaluate(() => { window.partcraft.view.orbitBy(70, 25); });
  await viewsMenu(); await page.click('[data-views-menu] [data-cmd="view-panel"]');
  await page.waitForSelector('[data-views-sec]:not([hidden]) [data-vp-row]');
  await page.evaluate(() => { document.querySelector('[data-views-menu]').open = false; });
  const fit = await page.evaluate(() => [...document.querySelectorAll('[data-vp-row]')].map((r) => { const R = r.getBoundingClientRect(); return [...r.querySelectorAll('[data-vp-act]')].every((x) => { const q = x.getBoundingClientRect(); return q.width > 0 && q.left >= R.left - 1 && q.right <= R.right + 1; }); }));
  ok(fit.length === 2 && fit.every(Boolean), 'every button of a row is inside the row: ' + JSON.stringify(fit));
  await page.click('[data-vp-row="v2"] [data-vp-act="show-all"]');
  await page.waitForTimeout(1500);
  const sa2 = await status(page);
  ok(/1 took the camera/.test(sa2) && /1 was busy/.test(sa2) && !/own view/.test(sa2), 'A says: ' + sa2);
  const bs1 = await snap(b), camB1 = await cam(b);
  ok(bs1.mode === 'sketch' && near(camB1.eye, camB0.eye) && bs1.hidden === bs0.hidden && bs1.undo === bs0.undo, 'B stays as it is');
  ok(near(dir(await cam(c)), [-1, 0, 0]), 'C turns to Inside\'s direction');
  await shot('mw1385-panel');
  await b.evaluate(() => window.partcraft.exitSketch());
  await b.waitForTimeout(700);

  await page.bringToFront();
  console.log('-- a dialog open in C');
  await c.evaluate(() => { const d = document.createElement('dialog'); d.id = 'mw1385-d'; document.body.append(d); d.showModal(); });
  const camC0 = await cam(c);
  await page.click('[data-vp-row="v1"] [data-vp-act="show-all"]');
  await page.waitForTimeout(1500);
  const sa3 = await status(page);
  ok(/1 took its own view/.test(sa3) && /1 was busy/.test(sa3), 'A says: ' + sa3);
  ok(near((await cam(c)).eye, camC0.eye), 'C is not turned');
  await c.evaluate(() => document.getElementById('mw1385-d').remove());

  console.log('-- reload B and C');
  for (const [p, n] of [[b, 'B'], [c, 'C']]) {
    await p.bringToFront(); await p.reload({ waitUntil: 'load' });
    await p.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
    await p.waitForTimeout(2500);
    const after = await p.evaluate(() => ({ name: window.partcraft.part.name, undo: window.partcraft.undoDepth, views: (window.partcraft.part.savedViews || []).length, dialog: document.querySelector('dialog[open]')?.textContent.trim().slice(0, 160) || '' }));
    ok(after.undo === 0, `${n} after reload: ${JSON.stringify(after)}`);
  }
  const bad = problems.filter((p) => !/429|Too Many Requests/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.slice(0, 5).join(' / ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
