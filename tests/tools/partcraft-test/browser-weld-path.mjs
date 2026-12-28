#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-path.mjs — 0.16 MW.1690: Weld with Bead: Along a path on the page (/lab/partcraft, Exact Solids on).
 *   node tools/partcraft-test/browser-weld-path.mjs
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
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
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (429|404)/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() === 404) console.log('    404 ' + r.url()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  if (exactOn) await page.evaluate(() => window.partcraft.exactReady());
  return page;
};
let page = await open(true);
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(250); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Weld.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };

const ids = () => pc(() => window.partcraft.part.features.find((x) => x.type === 'weld')?.id);
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const beads = f ? (p.regen.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => ({ v: b.volume, min: b.bbox?.min, max: b.bbox?.max, id: b.id })) : [];
  const box = (id) => { const m = p.regen.mesh, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < (m?.triFace?.length || 0); k++) if (p.regen.faceBody?.[m.triFace[k]] === id) for (let j = 0; j < 3; j++) { const v = m.indices[3 * k + j]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.positions[3 * v + a]); hi[a] = Math.max(hi[a], m.positions[3 * v + a]); } } return { lo, hi }; };
  for (const b of beads) Object.assign(b, box(b.id));
  const q = (s) => [...document.querySelectorAll('[data-props] ' + s)];
  return { has: !!f, status: r?.status, warning: r?.warning || '', message: r?.message || '', beads, krn: p.regen.krn?.engine, failing: [...p.regen.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ' ' + x.status + ' ' + x.message),
    joints: q('[data-weld-joint]').map((c) => ({ kind: c.dataset.weldJoint, len: +c.dataset.length, text: c.textContent.trim() })),
    paths: q('[data-weld-path]').map((c) => c.textContent.trim()), lost: q('[data-weld-lost]').map((c) => c.textContent.trim()),
    modes: q('[data-weld-run] option').map((o) => ({ v: o.value, off: o.disabled, text: o.textContent })), mode: q('[data-weld-run]')[0]?.value,
    sum: q('[data-weld-sum]')[0]?.textContent || '', note: q('[data-weld-sheet-note]')[0]?.textContent || '' };
});
const weld = async () => {
  for (let k = 0; k < 6; k++) {   // the first command can land while Exact Solids is still loading
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built();
    if (await ids()) return;
    await page.waitForTimeout(3000);
  }
};
const typeNum = async (key, v) => { const b = page.locator(`[data-props] [data-param-key$=".${key}"]`).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
const pick = async (sel, v) => { await page.locator(`[data-props] ${sel}`).selectOption(v); await built(); };
const select = async () => { const id = await ids(); await pc((id) => window.partcraft.selectFeature(id), id); await built(); };

const partText = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Path'), front = { kind: 'base', name: 'front' };
  const sk = (name, plane, draw) => { const s = S.newSketch(); draw(s); const f = P.addFeature(part, 'sketch', { plane, sketch: s }); f.name = name; return f; };
  const base = sk('Base', front, (s) => S.addRect(s, [0, 0], [200, 100]));
  P.addFeature(part, 'extrude', { sketch: base.id, depth: 10 });
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 20 }), up = { kind: 'ref', feature: at.id };
  sk('Line', up, (s) => S.addLine(s, [20, 50], [170, 50]));
  sk('Arc', up, (s) => S.addArc(s, [60, 80], [80, 80], [40, 80]));
  sk('Spline', up, (s) => S.addSpline(s, [[100, 20], [130, 30], [150, 15], [180, 35]]));
  return P.toJSON(part);
});
try {
  console.log('\n== a, e: a part with one body, Weld starts along a path, a line 10 mm above the plate');
  await openText(await partText());
  await weld();
  let s = await state();
  ok(s.has && s.mode === 'along', `Weld starts in a part with one body, in Along a path (${s.mode})`);
  ok(s.modes.find((m) => m.v === 'full')?.off && /needs two bodies/.test(s.modes.find((m) => m.v === 'full').text) && !s.modes.find((m) => m.v === 'picked').off && !s.modes.find((m) => m.v === 'plug').off, 'the modes that need two bodies say so in the list');
  await pick('[data-weld-along-sketch]', await pc(() => window.partcraft.part.features.find((g) => g.name === 'Line').id));
  s = await state();
  ok(s.status === 'ok' && s.beads.length === 1 && near(s.beads[0].v, Math.PI * 9 * 150, 0.02) && s.krn !== 'mesh', `one bead, round 6: ${s.beads[0]?.v.toFixed(1)} mm3 (section x 150 = ${(Math.PI * 9 * 150).toFixed(1)}), Exact Solids ${s.message}${s.warning}`);
  ok(s.beads[0]?.lo[2] > 16.9, `it does not touch the plate (lowest z ${s.beads[0]?.lo[2].toFixed(2)}, plate top 10)`);
  ok(s.joints.length === 1 && /Path, 150 mm, round 6 mm/.test(s.joints[0].text) && s.paths.length === 1 && /150 mm/.test(s.paths[0]) && /150 mm/.test(s.sum), `listed: "${s.joints[0]?.text}" / "${s.paths[0]}" / "${s.sum}"`);
  await page.screenshot({ path: REPO + '/tmp/mw1690-line.png' });

  console.log('\n== c: triangular, turned');
  await pick('[data-weld-section]', 'triangle'); await typeNum('leg', 6); s = await state(); const b0 = s.beads[0];
  await typeNum('alongTurn', 90); s = await state(); const b9 = s.beads[0];
  ok(near(b0.v, 18 * 150) && near(b9.v, 18 * 150) && (Math.abs(b0.lo[1] - b9.lo[1]) > 5 || Math.abs(b0.hi[1] - b9.hi[1]) > 5), `leg 6, Turn 0 then 90: y ${b0.lo[1].toFixed(1)}..${b0.hi[1].toFixed(1)} then ${b9.lo[1].toFixed(1)}..${b9.hi[1].toFixed(1)}`);

  console.log('\n== d: intermittent');
  await pick('[data-weld-section]', 'round'); await pick('[data-weld-along-run]', 'stitch'); await typeNum('stitchPitch', 50); await typeNum('stitchLength', 20); s = await state();
  ok(s.beads.length === 3 && /Beads: 3.*60 mm/.test(s.sum), `20 on, 30 off: ${s.beads.length} beads, "${s.sum}"`);
  await pick('[data-weld-along-run]', 'full');

  console.log('\n== b: an arc, a spline, and picking a curve in the view');
  await pick('[data-weld-along-sketch]', await pc(() => window.partcraft.part.features.find((g) => g.name === 'Arc').id));
  await page.locator('[data-props] [data-curve-slot="along"]').click(); await built();
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await page.waitForTimeout(400);
  const at = await pc(() => {
    const P = window.partcraft, v = P.view, sid = P.part.features.find((g) => g.name === 'Spline').id;
    const line = v.extra.children.find((l) => l.userData.sketch === sid);
    if (!line) return null;
    const a = line.geometry.attributes.position, V3 = v.camera.position.constructor, i = Math.floor(a.count / 2);
    const q = new V3().fromBufferAttribute(a, i).project(v.camera), box = v.canvas.getBoundingClientRect();
    return { x: box.left + (q.x + 1) / 2 * box.width, y: box.top + (1 - q.y) / 2 * box.height };
  });
  if (at) { await page.mouse.click(at.x, at.y); await built(); }
  s = await state();
  ok(!!at && s.beads.length === 3 && s.paths.length === 3, `the spline clicked in the view: ${s.beads.length} beads, ${s.paths.join(' | ')}`);
  await page.keyboard.press('Escape'); await select(); s = await state();
  await page.screenshot({ path: REPO + '/tmp/mw1690-three.png' });
  await page.locator('[data-props] [data-weld-path-remove]').nth(2).click(); await built(); s = await state();
  ok(s.paths.length === 2 && s.beads.length === 2, `Remove takes one path out (${s.paths.length})`);

  console.log('\n== the welding order, saved');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('[data-props] [data-weld-csv]').click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').trim().split(/\r?\n/);
  ok(csv.length === 3 && csv.slice(1).every((l) => /^\d,Path,,,[\d.]+,round 6/.test(l)), 'two rows, Path, length and section: ' + csv.join(' / '));
  console.log('\n== j: save and open again');
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await partText()); await openText(txt); await select(); s = await state();
  ok(s.status === 'ok' && s.beads.length === 2 && JSON.parse(txt).version === 245, `version ${JSON.parse(txt).version}, reopened with ${s.beads.length} beads`);

  console.log('\n== f: the sketch deleted: the bead stays in red with its line');
  const del = await pc(() => window.partcraft.part.features.find((g) => g.name === 'Line').id);
  await pc((id) => window.partcraft.selectFeature(id), del); await built();
  await page.keyboard.press('Delete'); await built();
  if (await page.locator('.modal.show .btn-primary, .modal.show .btn-danger').count()) { await page.locator('.modal.show .btn-danger, .modal.show .btn-primary').last().click(); await built(); }
  await select(); s = await state();
  const gone = await pc((id) => !window.partcraft.part.features.some((g) => g.id === id), del);
  ok(gone && s.lost.length === 1 && /Path/.test(s.lost[0]) && s.beads.length === 1, `deleted: ${gone}, red line "${s.lost[0]}", ${s.beads.length} bead left, ${s.message}${s.warning}`);
  await page.screenshot({ path: REPO + '/tmp/mw1690-lost.png' });
} catch (e) { fail++; console.log('  FAIL ' + e.stack); await page.screenshot({ path: REPO + '/tmp/mw1690-path-error.png' }); }
ok(!problems.length, 'no console errors: ' + problems.join(' | '));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
