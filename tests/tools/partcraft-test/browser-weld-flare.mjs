#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-flare.mjs — 0.16: Features › More › Weld with Bead › Flare groove on the page (/lab/partcraft, Exact Solids on): a round
 * bar on a plate, two round bars side by side, the fill width, a gap, a bar lifted off, tacks and intermittent, a Move body step before
 * the weld, undo, save and open again, the welding order CSV.
 *   tools/gpu-remote/run.sh --session mw1313 --lab -- tools/partcraft-test/browser-weld-flare.mjs
 */
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, r = 1e-5) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const browser = await launch({ webgl: true });
const problems = [];
const open = async (exactOn) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript((on) => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; p.off = { ...(p.off || {}), print3d: 'user' }; delete p.on.print3d; if (on) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } }, exactOn);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  if (exactOn) await page.evaluate(() => window.partcraft.exactReady());
  return page;
};
let page = await open(true);
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(250); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Weld.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
/** 'plate': a 200 x 80 x 6 plate, a bar of 20 along X lying on it. 'two': bars of 20 and 16 side by side. o: lift, move (a Move body step). */
const partText = (kind, o = {}) => pc(([kind, o]) => {
  const { P, S } = window.partcraft, part = P.newPart('Flare'), front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
  const rect = (plane, a, b, depth) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth }); };
  // on the Right plane a sketch's u is −Z and its v is Y
  const bar = (r, y, z, op) => { const sk = S.newSketch(); S.addCircle(sk, [-z, y], r); const s = P.addFeature(part, 'sketch', { plane: right, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth: 150, ...(op ? { op } : {}) }); };
  part.bodyInfo = {};
  if (kind === 'two') { const a = bar(10, 0, 0), b = bar(8, 18, 0, 'new'); part.bodyInfo[a.id] = { name: 'Bar 20' }; part.bodyInfo[b.id] = { name: 'Bar 16' }; return P.toJSON(part); }
  const plate = rect(front, [0, -40], [200, 40], 6), b = bar(10, 0, 16 + (o.lift || 0), 'new');
  part.bodyInfo[plate.id] = { name: 'Plate' }; part.bodyInfo[b.id] = { name: 'Bar' };
  if (o.move !== undefined) P.addFeature(part, 'movebody', { bodies: [b.id], mode: 'translate', dx: o.move, dy: 0, dz: 0, from: null, to: null, axis: { kind: 'world', axis: 'y' }, edge: null, face: null, angle: 90, planes: [], flip: false, copy: false });
  return P.toJSON(part);
}, [kind, o]);
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const beads = f ? (p.regen.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => ({ v: b.volume, min: b.bbox.min, max: b.bbox.max })) : [];
  return { has: !!f, f: f && JSON.parse(JSON.stringify(f)), status: r?.status, warning: r?.warning || '', message: r?.message || '', bodies: (p.regen.bodies || []).length, beads, undo: p.undoDepth, krn: p.regen.krn?.engine,
    joints: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => ({ kind: c.dataset.weldJoint, len: +c.dataset.length, on: c.querySelector('input').checked, text: c.textContent.trim() })),
    sum: document.querySelector('[data-props] [data-weld-sum]')?.textContent || '', panel: document.querySelector('[data-props]')?.textContent || '' };
});
const weld = async () => { await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built(); };
const select = async () => { const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'weld').id); if (!(await page.locator('[data-props] [data-weld-run]').count())) await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const typeNum = async (key, v) => { const b = page.locator(`[data-props] [data-param-key$=".${key}"]`).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
const bead = async (v) => { await page.locator('[data-props] [data-weld-run]').selectOption(v); await built(); };
const along = async (v) => { await page.locator('[data-props] [data-weld-flare-along]').selectOption(v); await built(); };
const tick = async (i) => { await page.locator('[data-props] [data-weld-joint] input').nth(i).click(); await built(); };
const box = (b) => [0, 1, 2].map((k) => (b.max[k] - b.min[k]).toFixed(3)).join(' x ');
const area = (r, W, g = 0) => W * (g + r) - (W / 2 * Math.sqrt(r * r - W * W) + r * r / 2 * Math.asin(W / r));
const half = (r, W) => W / 2 * Math.sqrt(r * r - W * W) + r * r / 2 * Math.asin(W / r);
try {
  console.log('\n== 1: a round bar on a plate');
  await openText(await partText('plate'));
  await weld();
  const u0 = await pc(() => window.partcraft.undoDepth);
  await bead('flare');
  let s = await state();
  ok(s.krn === 'nurbs' && s.status === 'ok' && s.f.flare === true && s.f.flareFill === 6, `Weld, Bead: Flare groove (${s.message})`);
  ok(s.joints.length === 2 && s.joints.every((j) => j.on && j.kind === 'flarebevel') && s.joints[0].text.startsWith('Flare bevel 1: 150 mm, Bar on Plate') && s.joints[1].text.startsWith('Flare bevel 2'), `the list: ${s.joints.map((j) => j.text).join(' | ')}`);
  ok(s.beads.length === 2 && s.beads.every((b) => near(b.max[0] - b.min[0], 150) && near(b.max[1] - b.min[1], 6) && near(b.min[2], 6) && near(b.max[2], 8) && near(b.v, 150 * area(10, 6))), `two beads ${s.beads.map(box).join(', ')}, ${s.beads.map((b) => b.v.toFixed(3)).join(', ')} mm3 (worked ${(150 * area(10, 6)).toFixed(3)})`);
  ok(s.sum === 'Flare groove welds: 2, 300 mm.', `the sum line: "${s.sum}"`);
  ok(/Fill width \(mm\)/.test(s.panel) && !/Leg \(mm\)/.test(s.panel) && /no strength is worked out/.test(s.panel), 'Fill width shown, no leg; the note');
  await page.screenshot({ path: 'tmp/mw1313-plate.png' });
  {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pc(() => document.querySelector('[data-cmd="export-step"]').click())]);
    const fs = await import('node:fs'), t = fs.readFileSync(await d.path(), 'utf8'), c = (re) => (t.match(re) || []).length;
    ok(c(/CYLINDRICAL_SURFACE\(/g) >= 3 && c(/MANIFOLD_SOLID_BREP\(/g) === 4 && !/FACETED_BREP|POLY_LOOP/.test(t), `STEP: ${c(/MANIFOLD_SOLID_BREP\(/g)} solids, ${c(/CYLINDRICAL_SURFACE\(/g)} cylindrical surfaces (bar and both beads), exact`);
  }
  await tick(0); s = await state();
  ok(s.beads.length === 1 && s.joints.filter((j) => j.on).length === 1 && s.sum === 'Flare groove welds: 1, 150 mm.', `one side unticked: "${s.sum}"`);
  const side = Math.sign(s.beads[0].min[1] + s.beads[0].max[1]);
  await tick(1); s = await state();
  if (s.joints.filter((j) => j.on).length !== 2) { await tick(0); s = await state(); }
  ok(s.beads.length === 2 && side !== 0, 'ticked again: both sides');

  console.log('\n== 2: the fill width above the radius');
  await typeNum('flareFill', 25); s = await state();
  ok(s.beads.every((b) => near(b.v, 150 * area(10, 10))) && /cut to that radius/.test(s.warning), `cut to 10: ${s.beads.map((b) => b.v.toFixed(2))} "${s.warning}"`);
  await typeNum('flareFill', 6);

  console.log('\n== 3: tacks and intermittent along the groove');
  await along('tacks'); await typeNum('tackLength', 10); await typeNum('pitch', 40); s = await state();
  ok(s.beads.length === 8 && s.beads.every((b) => near(b.max[0] - b.min[0], 10)) && s.sum === 'Flare groove welds: 8, 80 mm.', `tacks: "${s.sum}" at x ${s.beads.map((b) => b.min[0].toFixed(1)).join(', ')}`);
  await along('stitch'); await typeNum('stitchLength', 20); await typeNum('stitchPitch', 50); await page.locator('[data-props] [data-weld-sides]').selectOption('staggered'); await built(); s = await state();
  ok(s.beads.length === 6 && s.sum === 'Flare groove welds: 6, 120 mm.', `intermittent staggered: "${s.sum}" at x ${s.beads.map((b) => b.min[0].toFixed(0)).join(', ')}`);
  await page.screenshot({ path: 'tmp/mw1313-stitch.png' });
  await along('full'); s = await state();
  ok(s.beads.length === 2 && !('stitch' in s.f) && s.f.tacks === false, 'back to Continuous');

  console.log('\n== 4: undo, redo, save and open again');
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.f.stitch === true, 'Undo: intermittent again');
  await page.keyboard.press('Control+y'); await built(); s = await state();
  ok(!s.f.stitch && s.beads.length === 2, 'Redo: continuous');
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part)), version = await pc(() => window.partcraft.P.VERSION);
  await openText(await partText('two')); await openText(txt); await select(); s = await state();
  ok(JSON.parse(txt).version >= 170 && JSON.parse(txt).version <= version && s.status === 'ok' && s.beads.length === 2 && s.f.flare === true && s.joints.length === 2, `saved (version ${JSON.parse(txt).version}) and opened again: ${s.beads.length} welds`);
  const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.locator('[data-props] [data-weld-csv]').click();
  const file = await dl; let csv = '';
  if (file) { const fs = await import('node:fs'); csv = fs.readFileSync(await file.path(), 'utf8'); }
  ok(/1,Flare bevel,Bar,Plate,150,6/.test(csv), 'the welding order CSV: ' + JSON.stringify(csv));
  await bead('full'); s = await state();
  const plain = await pc(() => JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)));
  ok(!('flare' in s.f) && !('flareFill' in s.f) && plain.version === 115, `Continuous again: no flare fields, file version ${plain.version}`);

  console.log('\n== 5: the bar moved 30 along the plate by a Move body step before the weld');
  await openText(await partText('plate', { move: 30 })); await weld(); await bead('flare'); s = await state();
  ok(s.beads.length === 2 && s.beads.every((b) => near(b.min[0], 30) && near(b.max[0], 180)), `the beads follow: x ${s.beads.map((b) => b.min[0].toFixed(2) + '..' + b.max[0].toFixed(2)).join(', ')}`);
  await pc(() => { const p = window.partcraft; p.part.features.find((f) => f.type === 'movebody').dx = 80; p.rebuild(); }); await built(); s = await state();
  ok(s.joints.length === 2 && s.joints.every((j) => near(j.len, 120)), `moved 80: the bar hangs 30 over the end, the welds stop at the plate (${s.joints.map((j) => j.len)})`);

  console.log('\n== 6: a gap and a lifted bar');
  await openText(await partText('plate', { lift: 0.3 })); await weld(); await bead('flare'); s = await state();
  ok(s.beads.length === 2 && s.beads.every((b) => near(b.min[2], 6) && near(b.v, 150 * area(10, 6, 0.3))), `0.3 off the plate: ${s.beads.map((b) => box(b) + ', ' + b.v.toFixed(2) + ' mm3').join(' | ')}`);
  await openText(await partText('plate', { lift: 2 })); await weld(); await bead('flare'); s = await state();
  ok(s.joints.length === 0 && s.beads.length === 0 && /No flare groove found/.test(s.warning), `lifted 2 mm: "${s.warning}"`);

  console.log('\n== 7: two round bars, 20 and 16, side by side');
  await openText(await partText('two')); await weld(); await bead('flare'); await typeNum('flareFill', 5); s = await state();
  const V = 150 * (5 * 18 - half(10, 5) - half(8, 5));
  ok(s.status === 'ok' && s.joints.length === 2 && s.joints[0].text.startsWith('Flare V 1: 150 mm, Bar 20 and Bar 16') && s.joints[1].text.startsWith('Flare V 2'), `the list: ${s.joints.map((j) => j.text).join(' | ')} ${s.message}`);
  ok(s.beads.length === 2 && s.beads.every((b) => near(b.v, V) && near(b.max[0] - b.min[0], 150) && near(Math.max(Math.abs(b.min[2]), Math.abs(b.max[2])), 5)), `two beads ${s.beads.map(box).join(', ')}, ${s.beads.map((b) => b.v.toFixed(3))} mm3 (worked ${V.toFixed(3)})`);
  await pc(() => { window.partcraft.view.view('right'); window.partcraft.view.fit(); }); await page.waitForTimeout(200);
  await page.screenshot({ path: 'tmp/mw1313-two.png' });
  await typeNum('flareFill', 8); s = await state();
  ok(s.status === 'ok' && s.beads.length === 2 && !s.warning, `fill 8, the small bar's radius: ${s.beads.map((b) => b.v.toFixed(2))} ${s.message} ${s.warning}`);

  console.log('\n== the help topic');
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Flare groove welds')), 'the compiled help has Flare groove welds');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1313-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
