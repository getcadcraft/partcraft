#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-sheet.mjs — 0.16 MW.1690: welds on a sheet metal box on the page (/lab/partcraft): the corner edge, a path, the flat pattern.
 *   node tools/partcraft-test/browser-weld-sheet.mjs
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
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

const partText = (line) => pc((line) => {
  const { P, S } = window.partcraft, part = P.newPart('Box'), front = { kind: 'base', name: 'front' };
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const lines = sk.entities.filter((e) => e.type === 'line').map((e) => e.id);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 });
  const flange = (i, at) => P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${lines[i]}`], at }, angle: 90, length: 20 });
  const a = flange(2, [50, 60, 2]), c = flange(1, [100, 30, 2]);
  P.addFeature(part, 'sheetcorner', { flanges: [a.id, c.id], corner: 'miter', gap: 0 });
  const k = S.newSketch(); S.addLine(k, [10, 30], [80, 30]);
  const at = P.addFeature(part, 'sketch', { plane: front, sketch: k }); at.name = 'Across';
  return P.toJSON(part);
}, line);
const corner = () => pc(() => {
  const p = window.partcraft, i = p.regen.edges.findIndex((e) => e.type === 'line' && Math.abs(e.a[0] - 102) < 1e-3 && Math.abs(e.a[1] - 62) < 1e-3 && Math.abs(e.b[0] - 102) < 1e-3 && Math.abs(e.b[2] - e.a[2]) > 10);
  return i;
});
const flatFacts = async () => {
  const id = await pc(() => window.partcraft.part.features.find((g) => g.type === 'sheetbase').id);
  await pc((id) => window.partcraft.selectFeature(id), id); await built();
  await page.locator('[data-props] [data-sheet-flat]').click(); await built(); await page.waitForTimeout(400);
  return pc(() => ({ facts: document.querySelector('[data-props] [data-sheet-flat-facts]')?.textContent || '', svg: [...document.querySelectorAll('[data-props] [data-sheet-flat-svg] path, [data-props] [data-sheet-flat-svg] line')].map((e) => e.getAttribute('d') || [e.getAttribute('x1'), e.getAttribute('y1'), e.getAttribute('x2'), e.getAttribute('y2')].join()).join(';'), note: document.querySelector('[data-props] [data-sheet-weld-note]')?.textContent || '' }));
};
try {
  console.log('\n== g: a sheet metal box, Weld along the corner edge');
  await openText(await partText());
  const flat0 = await flatFacts();
  ok(!!flat0.facts && !flat0.note, `flat pattern before the weld: ${flat0.facts}`);
  await weld();
  let s = await state();
  ok(s.has && s.mode === 'along' && !!s.note, `Weld starts on the sheet part in Along a path, with the sheet note (${s.mode}) ${s.message}`);
  const off = s.modes.filter((m) => m.off);
  ok(off.length === 8 && off.every((m) => /solid bodies only/.test(m.text)) && s.modes.filter((m) => !m.off).map((m) => m.v).join() === 'picked,along', `i: the other modes say why: ${off.map((m) => m.text).join(' | ')}`);
  await pick('[data-weld-run]', 'picked');
  await typeNum('leg', 2);
  await page.locator('[data-props] [data-weld-pick-start]').click(); await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  const ei = await corner();
  ok(ei >= 0, 'the upright corner edge is there (x 102, y 62)');
  // a click on the edge in the view; the camera is turned to see the inside corner
  const clicked = await pc((i) => {
    const P = window.partcraft, v = P.view, e = P.regen.edges[i], V3 = v.camera.position.constructor;
    const q = new V3((e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, (e.a[2] + e.b[2]) / 2).project(v.camera), box = v.canvas.getBoundingClientRect();
    return { x: box.left + (q.x + 1) / 2 * box.width, y: box.top + (1 - q.y) / 2 * box.height };
  }, ei);
  await page.mouse.click(clicked.x, clicked.y); await built();
  let picks = await pc(() => window.partcraft.part.features.find((x) => x.type === 'weld').picks.length);
  if (picks !== 1) { await page.mouse.click(clicked.x, clicked.y); await built(); await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await page.waitForTimeout(300); }
  picks = await pc(() => window.partcraft.part.features.find((x) => x.type === 'weld').picks.length);
  const byClick = picks === 1;
  if (!byClick) console.log('    (the click did not land on the edge; picks ' + picks + ')');
  ok(byClick, 'the corner edge picked by a click in the view');
  await page.keyboard.press('Escape'); await select(); s = await state();
  ok(s.status === 'ok' && s.beads.length === 1 && s.joints[0]?.kind === 'fillet' && near(s.joints[0].len, 20, 0.01) && !/deleted/.test(s.joints[0].text), `a fillet bead 20 long: ${s.joints.map((j) => j.text)} ${s.message}${s.warning}`);
  const b = s.beads[0];
  ok(b && Math.abs(b.lo[0] - 100) < 0.05 && Math.abs(b.hi[0] - 102) < 0.05 && Math.abs(b.hi[1] - 62) < 0.05, `it lies against both flanges: ${b?.lo.map((v) => v.toFixed(2))} .. ${b?.hi.map((v) => v.toFixed(2))}`);
  ok(!s.failing.length, `every sheet step still built: ${s.failing.join('; ') || 'none skipped, none red'}`);
  await page.screenshot({ path: REPO + '/tmp/mw1690-sheet.png' });
  const flat1 = await flatFacts();
  ok(flat1.facts === flat0.facts && flat1.svg === flat0.svg && /Weld beads are left out of the flat pattern/.test(flat1.note), `flat pattern as before (${flat1.facts}); "${flat1.note}"`);
  await page.screenshot({ path: REPO + '/tmp/mw1690-flat.png' });

  console.log('\n== h: a path bead across the base of the same box');
  await select(); await pick('[data-weld-run]', 'along');
  await pick('[data-weld-along-sketch]', await pc(() => window.partcraft.part.features.find((g) => g.name === 'Across').id));
  s = await state();
  ok(s.status === 'ok' && s.beads.length === 1 && near(s.beads[0].v, Math.PI * 9 * 70, 0.02) && !s.failing.length && /Path, 70 mm/.test(s.joints[0]?.text), `one bead, ${s.beads[0]?.v.toFixed(0)} mm3, "${s.joints[0]?.text}" ${s.message}${s.warning}`);
  const flat2 = await flatFacts();
  ok(flat2.svg === flat0.svg && !!flat2.note, 'the flat pattern is still the same outline');

  console.log('\n== j: save and open again');
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await partText()); await openText(txt); await select(); s = await state();
  ok(s.status === 'ok' && s.beads.length === 1 && JSON.parse(txt).version === 245, `version ${JSON.parse(txt).version}, reopened with ${s.beads.length} bead ${s.message}`);
} catch (e) { fail++; console.log('  FAIL ' + e.stack); await page.screenshot({ path: REPO + '/tmp/mw1690-sheet-error.png' }); }
ok(!problems.length, 'no console errors: ' + problems.join(' | '));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
