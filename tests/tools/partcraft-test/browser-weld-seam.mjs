#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-seam.mjs — 0.16: Weld with Bead: Seam on the page (/lab/partcraft, Exact Solids on): a sheet 200 x 100 x 2 with a
 * sheet 200 x 40 x 2 lying on it, the nugget and the through strip, a body in the way, a narrow overlap, longer sheets, undo,
 * redo, save and open again; then the seam on lapped tubes and half shells.
 *   tools/gpu-remote/run.sh --session mw1312 --lab -- tools/partcraft-test/browser-weld-seam.mjs
 */
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; p.off = { ...(p.off || {}), print3d: 'user' }; delete p.on.print3d; p.on['exact-solids'] = true; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(250); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Seam.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
const sheets = (o = {}) => pc(({ L = 200, wide = 40, block = false }) => {
  const { P, S } = window.partcraft, part = P.newPart('Seam'), front = { kind: 'base', name: 'front' };
  const rect = (plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  const off = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  rect(front, [0, 0], [L, 100], 2);
  rect(off(2), [0, 100 - wide], [L, 100], 2, 'new');
  if (block) rect(off(4), [45, 85], [65, 95], 20, 'new');
  return P.toJSON(part);
}, o);
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const beads = f ? (p.regen.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => ({ v: b.volume, min: b.bbox.min.map((x) => Math.round(x * 100) / 100 || 0), max: b.bbox.max.map((x) => Math.round(x * 100) / 100 || 0) })).sort((a, b) => a.min[0] - b.min[0] || a.min[1] - b.min[1]) : [];
  return { f: f ? { ...f } : null, status: r?.status, message: r?.message || '', warning: r?.warning || '', beads, undo: p.undoDepth, bodies: (p.regen.bodies || []).map((b) => b.id),
    joints: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => ({ kind: c.dataset.weldJoint, len: +c.dataset.length, on: c.querySelector('input').checked, text: c.textContent.trim() })),
    sum: document.querySelector('[data-props] [data-weld-sum]')?.textContent || '',
    keys: [...document.querySelectorAll('[data-props] [data-param-key]')].map((x) => x.dataset.paramKey.split('.').pop()),
    status_line: document.querySelector('[data-status]')?.textContent || '' };
});
const typeNum = async (key, v) => { const b = page.locator(`[data-props] [data-param-key$=".${key}"]`).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
const select = async () => { const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'weld').id); await pc((id) => window.partcraft.selectFeature?.(id), id); if (!(await page.locator('[data-props] [data-weld-run]').count())) await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const box = (s) => JSON.stringify(s.beads.map((b) => [...b.min, ...b.max]));
/** Untick all, then tick the longest lap edge that faces +Y. */
const onlyOuter = async () => {
  await page.locator('[data-props] [data-weld-none]').click(); await built();
  const s = await state(), most = Math.max(...s.joints.filter((j) => j.kind === 'lap').map((j) => j.len)), i = s.joints.findIndex((j) => j.kind === 'lap' && /edge toward \+Y/.test(j.text) && Math.abs(j.len - most) < 1e-6);
  await page.locator('[data-props] [data-weld-joint] input').nth(i).click(); await built();
};
const addSeam = async (text) => {
  await openText(text);
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built();
  await page.locator('[data-props] [data-weld-run]').selectOption('seam'); await built();
};
const shot = async (name, dir = 'iso') => { await pc((dir) => { window.partcraft.view.view(dir); window.partcraft.view.fit(); }, dir); await page.waitForTimeout(350); await page.screenshot({ path: `tmp/mw1312-${name}.png` }); };
const hide = async (id) => { await pc((id) => { const p = window.partcraft; p.part.bodyInfo = id ? { ...(p.part.bodyInfo || {}), [id]: { hidden: true } } : {}; p.rebuild(); }, id); await built(); };
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await pc(() => window.partcraft.exactReady());
  await openText(await sheets());
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built();
  let s = await state();
  const opts = await pc(() => [...document.querySelectorAll('[data-props] [data-weld-run] option')].map((o) => o.textContent));
  ok(opts.join() === 'Continuous,Tacks,Intermittent,Spots,Seam,Projections,Flare groove,Plug and slot,Along picked edges,Along a path', 'Bead offers ' + opts.join(', '));
  const u0 = s.undo;
  await page.locator('[data-props] [data-weld-run]').selectOption('seam'); await built(); s = await state();
  ok(s.undo === u0 + 1 && s.keys.join() === 'seamWidth,seamInset,seamInto,gap' && s.f.seamWidth === 5 && s.f.seamInset === 10 && s.f.seamInto === 40 && s.f.seamShow === 'nugget', `Seam shows ${s.keys.join(', ')} with 5, 10, 40, Nugget`);
  const labels = await pc(() => document.querySelector('[data-props]').textContent);
  ok(['Seam width (mm)', 'In from the edge (mm)', 'Show', 'Into each sheet (%)'].every((x) => labels.includes(x)), 'the field names are on the panel');
  ok(s.joints.filter((j) => j.kind === 'lap').length === 4, 'Lap joints listed: ' + s.joints.map((j) => j.text).join(' | '));
  await onlyOuter(); s = await state();
  ok(box(s) === '[[0,87.5,1.2,200,92.5,2.8]]', 'nugget 200 x 5 x 1.6, 10 in from the edge: ' + box(s));
  ok(s.sum === 'Seam welds: 1, 200 mm.', `sum line "${s.sum}"`);
  await shot('nugget');
  const top = s.bodies[1];
  await hide(top); await shot('hidden');
  await hide(null);
  await pc(() => window.partcraft.section.start()); await page.waitForTimeout(300);
  const planes = await pc(() => [...document.querySelectorAll('[data-section-plane] option')].map((o) => o.value + '=' + o.textContent));
  const right = planes.find((x) => /right|yz/i.test(x))?.split('=')[0];
  if (right !== undefined) await page.locator('[data-section-plane]').selectOption(right);
  await page.fill('[data-section-at]', '100'); await page.press('[data-section-at]', 'Enter'); await page.waitForTimeout(400);
  await shot('section', 'right');
  await page.click('[data-section-close]'); await built(); await select();
  const u1 = (await state()).undo;
  await page.locator('[data-props] [data-weld-seam-show]').selectOption('through'); await built(); s = await state();
  ok(box(s) === '[[0,87.5,0,200,92.5,4]]' && s.keys.join() === 'seamWidth,seamInset,gap' && s.undo === u1 + 1, 'Through: both outer faces, no percentage field: ' + box(s));
  await shot('through');
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.f.seamShow === 'nugget' && box(s) === '[[0,87.5,1.2,200,92.5,2.8]]', 'Undo brings the nugget back');
  await page.keyboard.press('Control+y'); await built(); s = await state();
  ok(s.f.seamShow === 'through', 'Redo brings Through back');
  await typeNum('seamWidth', 60); s = await state();
  ok(/at most 50/.test(s.status_line) && s.f.seamWidth === 5, `a width of 60 is refused: "${s.status_line}"`);
  await typeNum('seamWidth', 0.2); s = await state();
  ok(/at least 0\.5/.test(s.status_line) && s.f.seamWidth === 5, `and 0.2 is refused: "${s.status_line}"`);
  let csv = '';
  try { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.locator('[data-props] [data-weld-csv]').click()]); csv = (await import('node:fs')).readFileSync(await d.path(), 'utf8'); } catch (e) { csv = 'no download: ' + e.message.split('\n')[0]; }
  ok(/1,Seam weld,.*,200(\.0+)?,5(\.0+)?/.test(csv), 'weld order CSV: ' + JSON.stringify(csv));
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await sheets()); await openText(txt); await select(); s = await state();
  ok(s.f.seam === true && s.f.seamShow === 'through' && box(s) === '[[0,87.5,0,200,92.5,4]]' && s.sum === 'Seam welds: 1, 200 mm.', `saved (version ${JSON.parse(txt).version}) and opened again: "${s.sum}"`);
  await pc(() => { const p = window.partcraft; for (const f of p.part.features.filter((f) => f.type === 'sketch')) for (const e of f.sketch.entities) if (e.type === 'point' && Math.abs(e.x - 200) < 1e-9) e.x = 300; p.rebuild(); });
  await built(); await select(); s = await state();
  ok(box(s) === '[[0,87.5,0,300,92.5,4]]' && s.sum === 'Seam welds: 1, 300 mm.', 'sheets 300 long: the seam follows: ' + box(s));
  await page.locator('[data-props] [data-weld-run]').selectOption('full'); await built(); s = await state();
  ok(!JSON.stringify(s.f).includes('seam') && s.joints.every((j) => j.kind !== 'lap') && s.keys.join() === 'leg,width,height,gap', 'back to Continuous: no seam fields, no Lap joints');
  await addSeam(await sheets({ block: true })); await onlyOuter(); s = await state();
  ok(s.beads.length === 2 && s.beads[0].max[0] === 45 && s.beads[1].min[0] === 65 && s.sum === 'Seam welds: 2, 180 mm. Seams broken off by another body: 1.', `a body on the overlap: ${box(s)} "${s.sum}"`);
  await shot('block');
  await addSeam(await sheets({ wide: 12 })); await onlyOuter(); s = await state();
  ok(s.beads.length === 0 && s.sum === 'Seam welds: 0, 0 mm. Edges left out because the seam would not lie on both sheets: 1.', `a 12 mm overlap: "${s.sum}"`);
  // ---------------- rolled sheets: a tube 100 mm across pushed 40 mm into a wider one
  const tubes = (half) => pc((half) => {
    const { P, S } = window.partcraft, part = P.newPart('Tubes'), front = { kind: 'base', name: 'front' };
    const off = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
    const tube = (plane, R, r, depth, op) => { const sk = S.newSketch(); S.addCircle(sk, [0, 0], R); S.addCircle(sk, [0, 0], r); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
    tube(front, 50, 48, 150);
    tube(off(110), 52, 50, 60, 'new');
    if (half) { const sk = S.newSketch(); S.addRect(sk, [-60, -60], [60, 0]); const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 200, op: 'cut', reverse: true }); }
    return P.toJSON(part);
  }, half);
  /** Untick all, then tick the joint whose text matches. */
  const tick = async (test) => {
    await page.locator('[data-props] [data-weld-none]').click(); await built();
    const s = await state(), i = s.joints.findIndex(test);
    await page.locator('[data-props] [data-weld-joint] input').nth(i).click(); await built();
  };
  const near = (a, b) => Math.abs(a - b) < 0.02;
  const ring = (b, x, z0, z1) => b && near(b.max[0], x) && near(b.min[0], -x) && near(b.min[2], z0) && near(b.max[2], z1);
  await addSeam(await tubes(false)); s = await state();
  let laps = s.joints.filter((j) => j.kind === 'lap');
  ok(laps.length === 2 && laps.every((j) => /^Round lap \d: 314\.1\d* mm, .+ on .+, edge toward [+−]Z$/.test(j.text)), 'a round Lap joint with its two round edges: ' + laps.map((j) => j.text).join(' | '));
  await tick((j) => /Round lap.*edge toward \+Z/.test(j.text)); s = await state();
  const PI = Math.PI, v = (lo, hi) => PI * (hi * hi - lo * lo) * 5;
  ok(s.beads.length === 1 && ring(s.beads[0], 50.8, 137.5, 142.5) && near(s.beads[0].v, v(49.2, 50.8)) && s.sum === 'Seam welds: 1, 314.16 mm.', `a ring 5 wide, 10 in from the end, 0.8 into each sheet (${box(s)}, ${s.beads[0]?.v.toFixed(2)} mm3) "${s.sum}"`);
  const bodies = s.bodies;
  await hide(bodies[1]); await shot('ring-hidden'); await hide(null); await select();
  await page.locator('[data-props] [data-weld-seam-show]').selectOption('through'); await built(); s = await state();
  ok(ring(s.beads[0], 52, 137.5, 142.5) && near(s.beads[0].v, v(48, 52)), `through: radius 48 to 52 (${s.beads[0]?.v.toFixed(2)} mm3)`);
  await shot('ring-through');
  const txt2 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await sheets()); await openText(txt2); await select(); s = await state();
  ok(s.beads.length === 1 && ring(s.beads[0], 52, 137.5, 142.5), 'saved and opened again: the ring is there');
  await addSeam(await tubes(true)); s = await state();
  laps = s.joints.filter((j) => j.kind === 'lap');
  const straight = laps.filter((j) => Math.abs(j.len - 40) < 1e-6);
  ok(laps.length === 4 && straight.length === 2, 'half shells: the lap also lists its two straight edges: ' + laps.map((j) => j.text).join(' | '));
  await tick((j) => j.kind === 'lap' && Math.abs(j.len - 40) < 1e-6); s = await state();
  const V = 0.5 * 0.1 * (50.8 * 50.8 - 49.2 * 49.2) * 40, b = s.beads[0];
  ok(s.beads.length === 1 && near(b.v, V) && near(b.min[2], 110) && near(b.max[2], 150) && s.sum === 'Seam welds: 1, 40 mm.', `a straight seam along the 40 mm overlap, 5 wide round the sheet (${box(s)}, ${b?.v.toFixed(2)} of ${V.toFixed(2)} mm3) "${s.sum}"`);
  await hide(s.bodies[1]); await shot('half'); await hide(null);
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Seam welds')), 'the compiled help has the Seam welds paragraph');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { ok(false, e.stack || String(e)); console.log('  problems: ' + problems.join(' | ')); await page.screenshot({ path: 'tmp/mw1312-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
