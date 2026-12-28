#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-spots.mjs — 0.16: Weld with Bead: Spots on the page (/lab/partcraft, Exact Solids on): a sheet 200 x 100 x 2 with a
 * sheet 200 x 40 x 2 lying on it, the lap joints, spots by count and by pitch, longer sheets, undo, redo, save and open again.
 *   tools/gpu-remote/run.sh --session mw1237 --lab -- tools/partcraft-test/browser-weld-spots.mjs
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
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Spots.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
const sheets = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Spots'), front = { kind: 'base', name: 'front' };
  const rect = (plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  rect(front, [0, 0], [200, 100], 2);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 2 });
  rect({ kind: 'ref', feature: at.id }, [0, 60], [200, 100], 2, 'new');
  return P.toJSON(part);
});
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const beads = f ? (p.regen.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => ({ v: b.volume, c: [0, 1, 2].map((k) => Math.round((b.bbox.min[k] + b.bbox.max[k]) * 50) / 100), d: b.bbox.max[0] - b.bbox.min[0], z: [b.bbox.min[2], b.bbox.max[2]] })).sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1]) : [];
  return { f: f ? { ...f } : null, status: r?.status, message: r?.message || '', warning: r?.warning || '', beads, undo: p.undoDepth, bodies: (p.regen.bodies || []).map((b) => b.id),
    joints: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => ({ kind: c.dataset.weldJoint, len: +c.dataset.length, on: c.querySelector('input').checked, text: c.textContent.trim() })),
    sum: document.querySelector('[data-props] [data-weld-sum]')?.textContent || '',
    keys: [...document.querySelectorAll('[data-props] [data-param-key]')].map((x) => x.dataset.paramKey.split('.').pop()),
    status_line: document.querySelector('[data-status]')?.textContent || '' };
});
const typeNum = async (key, v) => { const b = page.locator(`[data-props] [data-param-key$=".${key}"]`).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
const select = async () => { const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'weld').id); await pc((id) => window.partcraft.selectFeature?.(id), id); if (!(await page.locator('[data-props] [data-weld-run]').count())) await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const xs = (s) => JSON.stringify(s.beads.map((b) => b.c[0]));
/** Untick all, then tick the 200 mm lap edge that faces +Y. */
const onlyOuter = async () => {
  await page.locator('[data-props] [data-weld-none]').click(); await built();
  const s = await state(), i = s.joints.findIndex((j) => j.kind === 'lap' && /edge toward \+Y/.test(j.text) && Math.abs(j.len - s.joints.reduce((m, x) => (x.kind === 'lap' ? Math.max(m, x.len) : m), 0)) < 1e-6);
  await page.locator('[data-props] [data-weld-joint] input').nth(i).click(); await built();
};
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await pc(() => window.partcraft.exactReady());
  await openText(await sheets());
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built();
  let s = await state();
  ok(s.status === 'ok' && s.joints.length && s.joints.every((j) => j.kind !== 'lap'), `Weld first as before, no Lap joints: ${s.joints.map((j) => j.kind).join(', ')}`);
  const opts = await pc(() => [...document.querySelectorAll('[data-props] [data-weld-run] option')].map((o) => o.textContent));
  ok(opts.join() === 'Continuous,Tacks,Intermittent,Spots,Seam,Projections,Flare groove,Plug and slot,Along picked edges,Along a path', 'Bead offers ' + opts.join(', '));
  const u0 = s.undo;
  await page.locator('[data-props] [data-weld-run]').selectOption('spots'); await built(); s = await state();
  ok(s.undo === u0 + 1 && s.keys.join() === 'spotDiameter,spotInset,spotPitch,gap' && s.f.spotDiameter === 6 && s.f.spotInset === 10 && s.f.spotPitch === 40 && s.f.spotCount === 5, `Spots shows ${s.keys.join(', ')} with 6, 10, 40`);
  const laps = s.joints.filter((j) => j.kind === 'lap');
  ok(laps.length === 4 && s.joints.some((j) => j.kind === 'fillet') && laps.every((j) => /^Lap \d: (40|200)(\.00)? mm, .+ on .+, edge toward [+−][XY]$/.test(j.text)), 'Lap joints listed, fillet joints still listed: ' + s.joints.map((j) => j.text).join(' | '));
  await onlyOuter();
  await page.locator('[data-props] [data-weld-spot-by]').selectOption('count'); await built(); s = await state();
  ok(s.keys.join() === 'spotDiameter,spotInset,spotCount,gap', 'By count shows Spots: ' + s.keys.join(', '));
  ok(s.beads.length === 5 && xs(s) === '[10,55,100,145,190]' && s.beads.every((b) => Math.abs(b.c[1] - 90) < 0.01 && Math.abs(b.d - 6) < 1e-3 && Math.abs(b.z[0]) < 0.03 && Math.abs(b.z[1] - 4) < 0.03), `five round bodies at x ${xs(s)}, y ${s.beads[0]?.c[1]}, z ${s.beads[0]?.z.join('..')}`);
  ok(s.sum === 'Spots: 5.', `sum line "${s.sum}"`);
  await page.screenshot({ path: 'tmp/mw1237-count.png' });
  await page.locator('[data-props] [data-weld-spot-by]').selectOption('pitch'); await built(); s = await state();
  ok(xs(s) === '[20,60,100,140,180]', 'By pitch 40: ' + xs(s));
  await typeNum('spotPitch', 4); s = await state();
  ok(/cannot be less than the spot diameter/.test(s.status_line) && s.f.spotPitch === 40 && s.beads.length === 5, `a pitch of 4 is refused: "${s.status_line}"`);
  await typeNum('spotPitch', 60); s = await state();
  ok(xs(s) === '[10,70,130,190]' || xs(s) === '[10,70,130,190]', 'pitch 60: ' + xs(s));
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.f.spotPitch === 40 && s.beads.length === 5, 'Undo goes back to 40');
  await page.keyboard.press('Control+y'); await built(); s = await state();
  ok(s.f.spotPitch === 60 && s.beads.length === 4, 'Redo brings 60 back');
  await page.keyboard.press('Control+z'); await built();
  const top = (await state()).bodies[1];
  await pc((id) => { const p = window.partcraft; p.part.bodyInfo = { ...(p.part.bodyInfo || {}), [id]: { hidden: true } }; p.rebuild(); }, top);
  await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  await page.screenshot({ path: 'tmp/mw1237-hidden.png' });
  await pc(() => { const p = window.partcraft; delete p.part.bodyInfo; p.rebuild(); }); await built();
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  await page.screenshot({ path: 'tmp/mw1237-top.png' });
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await sheets()); await openText(txt); await select(); s = await state();
  ok(JSON.parse(txt).version === 161 && s.f.spots === true && s.beads.length === 5 && s.sum === 'Spots: 5.', `saved (version ${JSON.parse(txt).version}) and opened again: ${s.beads.length} spots, "${s.sum}"`);
  const longer = () => pc(() => { const p = window.partcraft; for (const f of p.part.features.filter((f) => f.type === 'sketch')) for (const e of f.sketch.entities) if (e.type === 'point' && Math.abs(e.x - 200) < 1e-9) e.x = 300; p.rebuild(); });
  await longer(); await built(); await select(); s = await state();
  ok(s.beads.length === 8 && xs(s) === '[10,50,90,130,170,210,250,290]', 'sheets 300 long, by pitch: more spots ' + xs(s));
  await page.locator('[data-props] [data-weld-spot-by]').selectOption('count'); await built(); s = await state();
  ok(xs(s) === '[10,80,150,220,290]', 'by count: still five, wider apart ' + xs(s));
  // every lap edge ticked: what is left out is said
  await page.locator('[data-props] [data-weld-find]').click(); await built(); s = await state();
  ok(/^Spots: \d+\. Left out, no room beside another spot: \d+\.$/.test(s.sum), `all ticked: "${s.sum}"`);
  await page.locator('[data-props] [data-weld-run]').selectOption('full'); await built(); s = await state();
  ok(!JSON.stringify(s.f).includes('spot') && s.joints.every((j) => j.kind !== 'lap') && s.keys.join() === 'leg,width,height,gap', 'back to Continuous: no spot fields, no Lap joints');
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Spot welds')), 'the compiled help has the Spot welds paragraph');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1237-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
