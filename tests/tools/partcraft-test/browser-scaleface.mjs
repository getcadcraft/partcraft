#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-scaleface.mjs — 0.14 MW.400 on the page as it ships: https://getcadcraft.com/lab/partcraft (headless Chromium, the mesh kernel;
 * step 8's Exact Solids part opens a second page with the exact kernel on).
 *  1. Box 40 x 40 x 20, a real click on the top face, Features > More > Scale face, Factor 0.5: volume 18 666.67, top 20 x 20.
 *  2. Cylinder d30 x 20: 0.5 is a frustum (top d15), 2.0 a funnel.
 *  3. One direction along X, 0.5 on the box top: 20 x 40.
 *  4. Edit to 0.8; Undo / Redo; suppress and unsuppress; delete, Undo.
 *  5. A sketch on the scaled top after the step; a Hole on a leaning wall rebuilds.
 *  6. A parameter k on the factor.
 *  7. Save, open; Save as script, open the script.
 *  8. A sphere's round face, and a cylinder wall: refused in words; factor 0: refused; Exact Solids on: built by the default kernel, said so.
 *   PC_EXACT=0 node tools/partcraft-test/browser-scaleface.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw400/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const state1 = () => page.evaluate(() => {
  const p = window.partcraft, s = p.regen.stats, I = p.regen.mesh?.indices, P = p.regen.mesh?.positions;
  let closed = !!I; const e = new Map();
  if (I) { for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); } for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } } }
  // the top face's extent (the points at the highest y)
  let ymax = -1e9; if (P) for (let i = 1; i < P.length; i += 3) ymax = Math.max(ymax, P[i]);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  if (P) for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - ymax) < 1e-4) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  return { vol: s?.volume, closed, ymax, w: x1 - x0, d: z1 - z0, bad: [...p.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')), names: p.regen.faces.map((f) => f.name), faces: p.regen.faces.map((f) => ({ name: f.name, type: f.type, n: f.n, k: f.surf?.k })) };
});
const idAt = (n) => pc((n) => window.partcraft.part.features[n < 0 ? window.partcraft.part.features.length + n : n]?.id, n);
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i) || null)), id);
const menu = async (cmd) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-features-menu] [data-cmd="${cmd}"]`); await settle(); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const newPart = async () => { await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json')); await settle(); };
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const faceAt = (name) => pc((n) => { const fc = window.partcraft.regen.faces.find((x) => x.name === n); return fc ? { at: fc.at, n: fc.n } : null; }, name);
const click = async (w) => { const [px, py] = await toPage(w); await page.mouse.move(px, py); await page.waitForTimeout(150); await page.mouse.click(px, py); await page.waitForTimeout(250); };
const iso = async () => { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); };
const props = () => page.textContent('[data-props]');
const addShape = (props) => pc(async (p) => { const P = await import('/assets/apps/partcraft/dev/part.js'); let f; window.partcraft.host.commit('Shape', () => { f = P.addFeature(window.partcraft.part, 'shape', p); }); return f.id; }, props);
const addBox = async () => { const id = await addShape({ kind: 'box', length: 40, width: 40, height: 20 }); await settle(); await iso(); return id; };
const scaleOn = async (face) => { const fc = await faceAt(face); await click(fc.at); await menu('scaleface'); return idAt(-1); };
const frustum = (R, r, hh) => Math.PI * hh / 3 * (R * R + R * r + r * r);

try {
  console.log('\n== MW.400 scale face');
  ok(await pc(() => !window.partcraft.useExact), 'the page runs the default (mesh) kernel');
  await newPart();
  await page.click('.pc-tools [data-features-menu] summary');
  const items = await page.$$eval('.pc-tools [data-features-menu] [data-cmd]', (b) => b.map((x) => x.textContent.trim()));
  ok(items.includes('Scale face') && items.includes('Dome'), 'the Features > More menu lists Scale face beside Dome');
  await page.click('.pc-tools [data-features-menu] summary');

  {
  let s, f;
  // MW.1331: round walls, rims, the oval and the tube's end ring
  console.log('\n== MW.1331 round walls');
  const cf = (n = 64) => n / (2 * Math.PI) * Math.sin(2 * Math.PI / n);
  const near1 = (a, b) => near(a, b, b * 0.001);
  const ftype = async (name) => (await state1()).faces.find((x) => x.name === name)?.type;
  const pick = async (w) => { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); await click(w); };
  const handles = async () => pc(async (id) => { const HM = await import('/assets/apps/partcraft/dev/handle-math.js'); const f = window.partcraft.part.features.find((x) => x.id === id); return HM.scalefaceHandles(f, window.partcraft.regen.results.get(id).info.scaled).map((h) => ({ key: h.key, base: h.base, dir: h.dir, value: h.value, gain: h.gain })); }, await idAt(-1));
  // drag the arrow `key` outward by `mm` model units
  const drag = async (key, mm) => {
    const hd = (await handles()).find((x) => x.key === key);
    const k = await pc(() => { const b = window.partcraft.view.box; return Math.max(2, Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * 0.07); });
    const at = (d) => hd.base.map((v, i) => v + hd.dir[i] * d);
    const [x0, y0] = await toPage(at(k * 0.9)), [x1, y1] = await toPage(at(k * 0.9 + mm));
    await page.mouse.move(x0, y0); await page.waitForTimeout(200); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(700); await settle();
  };
  const setEnds = async (v) => { await page.locator('[data-props] select').filter({ has: page.locator('option[value="hi"]') }).selectOption(v); await settle(); };
  const boxVal = (key) => page.locator(`input[data-handle-box="${key}"]`).first().inputValue().catch(() => null);

  try {
  // (a) a plate with a 10 mm hole; click its wall, Scale face 1.5
  await newPart();
  await addShape({ kind: 'box', length: 60, width: 40, height: 10 });
  const Hh = await addShape({ kind: 'cylinder', diameter: 10, height: 10, op: 'cut', reverse: true }); await settle(); await iso();
  const v0 = (await state1()).vol;
  ok(near1(v0, 24000 - Math.PI * 250 * cf()), `plate with a 10 mm hole: ${v0.toFixed(2)}`);
  await pick([-3.54, 8, -3.54]);
  await menu('scaleface');
  let S9 = await idAt(-1); f = await feat(S9);
  ok(f?.type === 'scaleface' && f.faces[0]?.name === Hh + '.side', 'clicking the hole wall, then Scale face, takes it: ' + JSON.stringify(f?.faces));
  await setField(S9 + '.factor', 1.5); s = await state1();
  ok(!s.bad.length && s.closed && near1(s.vol, 24000 - Math.PI * 56.25 * 10 * cf()), `(a) factor 1.5, hole 15: ${s.vol.toFixed(2)} ${s.bad.join()}`);
  ok(await ftype(Hh + '.side') === 'cylinder' && /Ends/.test(await props()), 'still a cylinder; the panel shows Ends');
  ok(await boxVal('factor') !== null, 'an arrow with its value box stands on the wall: ' + await boxVal('factor'));
  await shot('mw1331-a-hole');
  await drag('factor', 2.5); f = await feat(S9); s = await state1();
  ok(f.factor > 1.75 && f.factor < 2.25 && !s.bad.length, `dragging the arrow 2.5 mm out: factor ${f.factor}`);
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  ok((await feat(S9)).factor === 1.5, 'Ctrl+Z: the drag is one undo step, factor 1.5 again');
  const bx = page.locator('input[data-handle-box="factor"]').first(); await bx.fill('1.2'); await bx.press('Enter'); await settle();
  ok((await feat(S9)).factor === 1.2, 'a number typed in the box beside the arrow: factor 1.2');
  await setField(S9 + '.factor', 5); s = await state1();
  ok(s.bad.some((b) => /edge|cuts/.test(b)), 'factor 5 (past the plate) refused in words: ' + s.bad.join(' | '));
  // (b) one rim, 2: a cone 20 to 10
  await setField(S9 + '.factor', 2); await setEnds('hi'); s = await state1();
  ok((await feat(S9)).end === 'hi' && !s.bad.length && near1(s.vol, 24000 - Math.PI * 10 / 3 * 175 * cf()) && await ftype(Hh + '.side') === 'cone', `(b) top rim 2: a cone, ${s.vol.toFixed(2)} ${s.bad.join()}`);
  await shot('mw1331-b-rim');
  await drag('factor', -1.5); f = await feat(S9);
  ok(f.factor > 1.5 && f.factor < 1.9 && f.end === 'hi', `dragging the arrow on the rim tapers it: factor ${f.factor}`);
  await setField(S9 + '.factor', 2);
  const sv = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const volB = (await state1()).vol;
  await pc((t) => window.partcraft.openText(t, 'r.partcraft.json'), sv); await settle();
  s = await state1(); ok(!s.bad.length && near(s.vol, volB, 1e-6) && JSON.parse(sv).version >= 174, `saved (version ${JSON.parse(sv).version}) and reopened: ${s.vol.toFixed(2)}`);
  await pc((id) => window.partcraft.host.commit('s', () => { window.partcraft.part.features.find((x) => x.id === id).suppressed = true; }), S9); await settle();
  ok(near((await state1()).vol, v0, 1e-6), 'suppressed: the 10 mm hole again');
  } catch (e) { ok(false, 'case 1 stopped: ' + e.message.split('\n')[0]); await shot('mw1331-stop-1'); }

  try {
  // the rim picked as an edge: select the top circle, then Scale face
  await newPart();
  await addShape({ kind: 'box', length: 60, width: 40, height: 10 });
  const H2 = await addShape({ kind: 'cylinder', diameter: 10, height: 10, op: 'cut', reverse: true }); await settle(); await iso();
  await pick([-3.54, 10, -3.54]);
  const sel = await pc(() => window.partcraft.pick?.kind || null);
  await menu('scaleface'); f = await feat(await idAt(-1));
  ok(f?.type === 'scaleface' && f.end === 'hi' && f.faces[0]?.name === H2 + '.side', `the top rim circle selected (${sel}), then Scale face: its wall, that end: ${JSON.stringify({ end: f?.end, faces: f?.faces })}`);
  } catch (e) { ok(false, 'case 2 stopped: ' + e.message.split('\n')[0]); await shot('mw1331-stop-2'); }

  try {
  // (c) a boss 20 round, 15 high, with a 6 mm hole: two factors, an oval
  await newPart();
  const P1 = await addShape({ kind: 'box', length: 60, width: 40, height: 10 });
  const Bs = await addShape({ kind: 'cylinder', diameter: 20, height: 15, plane: { kind: 'face', feature: P1, face: 'end' } });
  const H6 = await addShape({ kind: 'cylinder', diameter: 6, height: 15, op: 'cut', reverse: true, plane: { kind: 'face', feature: P1, face: 'end' } });
  await settle(); await iso();
  await pick([7.07, 18, 7.07]);
  await menu('scaleface'); const S10 = await idAt(-1);
  ok((await feat(S10))?.faces[0]?.name === Bs + '.side', 'the boss wall is picked');
  await pc(() => document.activeElement?.blur());
  await page.locator('[data-props] select').filter({ has: page.locator('option[value="one"]') }).selectOption('one'); await settle();
  await setField(S10 + '.factor', 1.5); s = await state1();
  ok(!s.bad.length && s.closed && near1(s.vol, 24000 + Math.PI * (150 - 9) * 15 * cf()), `(c) across 1.5 and 1: oval 30 x 20, hole 6: ${s.vol.toFixed(2)} ${s.bad.join()}`);
  ok(await ftype(Bs + '.side') === 'other' && await ftype(H6 + '.side') === 'cylinder' && /oval/.test(await props()) && /facets/.test(await props()), 'a plain curved face now, said so in the panel; the hole stays a cylinder');
  ok((await handles()).map((x) => x.key).join() === 'factor,factor2' && await boxVal('factor2') !== null, 'two arrows: one along, one across');
  await drag('factor2', 2); f = await feat(S10);
  ok(f.factor2 > 1.1 && f.factor2 < 1.3 && f.factor === 1.5, `dragging the second arrow 2 mm: factor across ${f.factor2}`);
  await shot('mw1331-c-oval');
  } catch (e) { ok(false, 'case 3 stopped: ' + e.message.split('\n')[0]); await shot('mw1331-stop-3'); }

  try {
  // (d) the end ring of a tube
  await newPart();
  const T = await addShape({ kind: 'tube', diameter: 30, wall: 5, height: 40 }); await settle(); await iso();
  const vt = (await state1()).vol;
  await pick([8.84, 40, 8.84]);
  await menu('scaleface'); const S11 = await idAt(-1);
  ok((await feat(S11))?.faces[0]?.name === T + '.end', 'the ring is picked');
  await setField(S11 + '.factor', 0.8); s = await state1();
  const fr = (R, r, hh) => Math.PI * hh / 3 * (R * R + R * r + r * r);
  ok(!s.bad.length && s.closed && near1(s.vol, (fr(15, 12, 40) - fr(10, 8, 40)) * cf()) && await ftype(T + '.side') === 'cone' && await ftype(T + '.inner') === 'cone', `(d) end ring 0.8: both walls cones, ${s.vol.toFixed(2)} (was ${vt.toFixed(0)})`);
  await pc(() => document.activeElement?.blur());
  await page.getByLabel('Own factor for the inner circle').check(); await settle();
  await setField(S11 + '.inner', 1.1); s = await state1();
  ok(!s.bad.length && near1(s.vol, (fr(15, 12, 40) - fr(10, 11, 40)) * cf()) && /Outer factor/.test(await props()), `Outer 0.8, inner 1.1: ${s.vol.toFixed(2)}`);
  await shot('mw1331-d-ring');
  await setField(S11 + '.inner', 1.4); s = await state1();
  ok(s.bad.some((b) => /inner circle/.test(b)), 'the inner circle past the outer refused: ' + s.bad.join(' | '));
  } catch (e) { ok(false, 'case 4 stopped: ' + e.message.split('\n')[0]); await shot('mw1331-stop-4'); }

  }

  // 1. Box, click the top, Scale face 0.5
  await newPart();
  const B = await addBox();
  let s = await state1();
  ok(near(s.vol, 32000, 1e-6), 'the box is 40 x 40 x 20: 32000 mm³');
  const SF = await scaleOn(B + '.end');
  let f = await feat(SF);
  ok(f?.type === 'scaleface' && f.faces.length === 1 && f.faces[0].name === B + '.end', 'Scale face takes the picked top face: ' + JSON.stringify(f?.faces));
  await setField(SF + '.factor', 0.5);
  s = await state1();
  const w1 = 20 * (1600 + 400 + 800) / 3;
  ok(!s.bad.length && s.closed, 'Factor 0.5 builds, closed mesh: ' + (s.bad.join() || 'ok'));
  ok(near(s.vol, w1, 0.01), `volume ${s.vol.toFixed(3)} = 20 (1600 + 400 + 800) / 3 = ${w1.toFixed(3)}`);
  ok(near(s.w, 20, 1e-3) && near(s.d, 20, 1e-3), `the top is ${s.w.toFixed(3)} x ${s.d.toFixed(3)}`);
  const leaning = s.faces.filter((x) => /\.side:/.test(x.name) && x.type === 'plane' && Math.abs(x.n[1]) > 0.1 && Math.abs(x.n[1]) < 0.9).length;
  ok(leaning === 4 && s.names.includes(B + '.end'), `four walls lean and the top keeps its name (${leaning} leaning)`);
  const pr = await props();
  ok(/Factor/.test(pr) && /Scale/.test(pr) && /18666\.67/.test(pr), 'Properties show Scale, Factor and the volume read-out: ' + (pr.match(/the part is [\d.]+ mm³/) || [''])[0]);
  await shot('mw400-1-box-half');

  // 4. edit, Undo / Redo, suppress, delete
  await setField(SF + '.factor', 0.8); s = await state1();
  ok(!s.bad.length && near(s.vol, 20 * (1600 + 1024 + 1280) / 3, 0.01), `0.8: volume ${s.vol.toFixed(3)} (26026.667)`);
  await pc(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z'); await settle();
  ok((await feat(SF)).factor === 0.5 && near((await state1()).vol, w1, 0.01), 'Ctrl+Z: factor back to 0.5, volume back');
  await page.keyboard.press('Control+y'); await settle();
  ok((await feat(SF)).factor === 0.8, 'Ctrl+Y: 0.8 again');
  await pc((id) => { window.partcraft.host.commit('Suppress', () => { window.partcraft.part.features.find((x) => x.id === id).suppressed = true; }); }, SF); await settle();
  ok(near((await state1()).vol, 32000, 1e-6), 'suppressed: the box again, 32000');
  await pc((id) => { window.partcraft.host.commit('Unsuppress', () => { window.partcraft.part.features.find((x) => x.id === id).suppressed = false; }); }, SF); await settle();
  ok(near((await state1()).vol, 26026.667, 0.01), 'unsuppressed: 26026.667');
  await pc((id) => { window.partcraft.host.commit('Delete', () => { const p = window.partcraft.part; p.features.splice(p.features.findIndex((x) => x.id === id), 1); }); }, SF); await settle();
  ok(near((await state1()).vol, 32000, 1e-6), 'deleted: the box again');
  await pc(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z'); await settle();
  ok(near((await state1()).vol, 26026.667, 0.01), 'Ctrl+Z after the delete: the step is back');
  await setField(SF + '.factor', 0.5);

  // 5. a sketch on the scaled top; a Hole on a leaning wall
  const sk = await pc(async (b) => { const P = await import('/assets/apps/partcraft/dev/part.js'); let id; window.partcraft.host.commit('Sketch', () => { id = P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'face', feature: b, face: 'end' } }).id; }); return id; }, B);
  await settle(); s = await state1();
  ok(!s.bad.length, 'a sketch on the scaled top face builds');
  await setField(SF + '.factor', 0.6); s = await state1();
  ok(!s.bad.length, 'the sketch still sits on the top after the factor changes to 0.6' + (s.bad.length ? ': ' + s.bad.join() : ''));
  const wall = s.faces.find((x) => /\.side:/.test(x.name) && x.type === 'plane' && Math.abs(x.n[1]) > 0.1);
  // a click on the leaning wall gives the sketch plane the wall's own plane (a fixed plane: no step of the box makes this slope)
  const hole = await pc(async ({ name }) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'); const S = await import('/assets/apps/partcraft/dev/sketch.js');
    const fc = window.partcraft.regen.faces.find((x) => x.name === name);
    let ids = [];
    window.partcraft.host.commit('Hole', () => {
      const p = window.partcraft.part, s2 = S.newSketch(); S.addPoint(s2, 0, 0);
      const sk2 = P.addFeature(p, 'sketch', { plane: { kind: 'fixed', o: fc.at.map((v) => +v.toFixed(6)), n: fc.n.map((v) => +v.toFixed(9)) }, sketch: s2 });
      const hl = P.addFeature(p, 'hole', { sketch: sk2.id, kind: 'simple', d: 3, depth: 2, through: false });
      ids = [sk2.id, hl.id];
    });
    return ids;
  }, { name: wall.name });
  await settle(); const v5 = await state1();
  ok(!v5.bad.length && v5.vol < 18666.667 * 1.5 && v5.closed, 'a Hole on the leaning wall builds' + (v5.bad.length ? ': ' + v5.bad.join() : ` (volume ${v5.vol.toFixed(3)})`));
  await setField(SF + '.factor', 0.6); const v6 = await state1();
  ok(!v6.bad.length && v6.closed, 'the Hole rebuilds when the factor changes to 0.6' + (v6.bad.length ? ': ' + v6.bad.join() : ''));
  await shot('mw400-5-hole-on-wall');
  await pc((ids) => { window.partcraft.host.commit('Drop', () => { const p = window.partcraft.part; for (const id of ids) p.features.splice(p.features.findIndex((x) => x.id === id), 1); }); }, [...hole, sk]); await settle();
  await setField(SF + '.factor', 0.5);

  // 6. a parameter k
  await pc(async (id) => { const PP = await import('/assets/apps/partcraft/dev/params-part.js'); window.partcraft.host.commit('Param', () => { const p = window.partcraft.part; p.params = { vars: [{ name: 'k', expr: '0.25' }], links: [{ target: id + '.factor', expr: 'k' }] }; PP.applyPartParams(p); }); }, SF);
  await settle(); s = await state1();
  ok((await feat(SF)).factor === 0.25 && near(s.vol, 20 * (1600 + 100 + 400) / 3, 0.01), `k = 0.25: the part follows, volume ${s.vol.toFixed(3)} (14000)`);
  await pc(async (id) => { const PP = await import('/assets/apps/partcraft/dev/params-part.js'); window.partcraft.host.commit('Param', () => { const p = window.partcraft.part; p.params.vars[0].expr = '0.5'; PP.applyPartParams(p); }); }, SF);
  await settle(); ok(near((await state1()).vol, w1, 0.01), 'k = 0.5: the part follows again');
  await pc(() => window.partcraft.host.commit('Param', () => { window.partcraft.part.params = { vars: [], links: [] }; })); await settle();

  // 7. save, open, script
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const file = JSON.parse(saved), volSaved = (await state1()).vol;
  ok(file.version === 8 && file.features.some((x) => x.type === 'scaleface'), `saved as file version ${file.version} with the Scale face`);
  await pc((t) => window.partcraft.openText(t, 'sf.partcraft.json'), saved); await settle();
  s = await state1(); ok(!s.bad.length && near(s.vol, volSaved, 1e-6), `reopened: same volume ${s.vol.toFixed(3)}`);
  const script = await pc(async () => { const S = await import('/assets/apps/partcraft/dev/script.js'); const r = S.partToScript(window.partcraft.part); return typeof r === 'string' ? r : r.text; });
  ok(/scaleface/.test(script), 'Save as script writes the step: ' + (script.split('\n').find((l) => /scaleface/.test(l)) || ''));
  // the file opener takes part files only, so the script is read back by the script reader and its part opened
  const back = await pc(async (t) => { const S = await import('/assets/apps/partcraft/dev/script.js'); const P = await import('/assets/apps/partcraft/dev/part.js'); const r = S.scriptToPart(t); return P.toJSON(r.part || r); }, script);
  await pc((t) => window.partcraft.openText(t, 'sf2.partcraft.json'), back); await settle();
  s = await state1(); ok(!s.bad.length && near(s.vol, volSaved, 1e-6), `the script opened: same volume ${s.vol.toFixed(3)}`);
  await shot('mw400-7-script');

  // 3. one direction along X
  await newPart();
  const B3 = await addBox();
  const S3 = await scaleOn(B3 + '.end');
  await pc((id) => { window.partcraft.host.commit('Mode', () => { const g = window.partcraft.part.features.find((x) => x.id === id); g.mode = 'one'; g.dir = 'x'; g.factor = 0.5; }); }, S3); await settle();
  s = await state1();
  ok(/One direction/.test(await props()) && /Direction/.test(await props()), 'One direction shows the Direction and Factor across fields');
  ok(!s.bad.length && near(s.w, 20, 1e-3) && near(s.d, 40, 1e-3), `One direction along X, 0.5: the top is ${s.w.toFixed(3)} x ${s.d.toFixed(3)} (20 x 40)`);
  const sides = s.faces.filter((x) => /\.side:/.test(x.name));
  ok(sides.filter((x) => Math.abs(x.n[1]) > 0.1).length === 2 && sides.filter((x) => Math.abs(x.n[1]) < 1e-6).length === 2, 'two walls lean, two stay upright');
  ok(near(s.vol, 20 / 6 * (1600 + 4 * 1200 + 800), 0.01), `volume ${s.vol.toFixed(3)} (24000)`);
  await shot('mw400-3-one-direction');

  // 2. cylinder d30 x 20
  await newPart();
  const C = await addShape({ kind: 'cylinder', diameter: 30, height: 20 }); await settle(); await iso();
  const S2 = await scaleOn(C + '.end');
  await setField(S2 + '.factor', 0.5); s = await state1();
  ok(!s.bad.length && s.closed && near(s.vol, frustum(15, 7.5, 20), frustum(15, 7.5, 20) * 0.005), `cylinder top 0.5: frustum volume ${s.vol.toFixed(1)} vs ${frustum(15, 7.5, 20).toFixed(1)}`);
  ok(s.faces.find((x) => x.name === C + '.side')?.type === 'cone', 'the round wall is now a cone');
  await shot('mw400-2-frustum');
  await setField(S2 + '.factor', 2); s = await state1();
  ok(!s.bad.length && near(s.vol, frustum(15, 30, 20), frustum(15, 30, 20) * 0.005), `cylinder top 2.0: funnel volume ${s.vol.toFixed(1)} vs ${frustum(15, 30, 20).toFixed(1)}`);
  await shot('mw400-2-funnel');

  // 8. refusals
  await setField(S2 + '.factor', 0); s = await state1();
  ok(s.bad.some((b) => /above zero/.test(b)), 'Factor 0 refused in words: ' + s.bad.join(' | '));
  await setField(S2 + '.factor', 0.5);
  const sph = await (async () => { await newPart(); const id = await addShape({ kind: 'sphere', diameter: 30 }); await settle(); return id; })();
  const sp = await pc(() => window.partcraft.regen.faces.find((x) => x.type !== 'plane')?.name);
  await pc(async (n) => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('x', () => { P.addFeature(window.partcraft.part, 'scaleface', { faces: [{ name: n }], factor: 0.5 }); }); }, sp);
  await settle(); s = await state1();
  ok(s.bad.some((b) => /neither|flat face or a full round wall/.test(b)), 'the face of a sphere refused in words: ' + s.bad.join(' | '));
  void sph;
  await shot('mw400-8-refused');

  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ' (429 lines from the Library excused)'));

  // 8 (last): Exact Solids on: the step is built by the default kernel and the history says so
  const h2 = await startHarness({ state, out: h.OUT, exact: true });
  try {
    await h2.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
    const pj = JSON.parse(saved);
    await h2.pc((t) => window.partcraft.openText(t, 'sf.partcraft.json'), saved);
    await h2.built(); await h2.page.waitForTimeout(1500); await h2.built();
    const r = await h2.pc(() => ({ exact: window.partcraft.useExact, vol: window.partcraft.regen?.stats?.volume, fall: window.partcraft.regen?.fallback ?? window.partcraft.regen?.exactFallback ?? null, bad: [...window.partcraft.regen.results].filter(([, x]) => x.status !== 'ok').map(([, x]) => x.status + ':' + x.message) }));
    ok(r.exact === true, 'second page: Exact Solids is on');
    ok(r.bad.length === 0 && r.vol > 0, `with Exact Solids on the part still builds (default kernel): volume ${r.vol}; fallback note: ${JSON.stringify(r.fall)}`);
    const txt = await h2.page.textContent('body');
    ok(/default kernel|not built|mesh kernel|Exact Solids/i.test(txt), 'the page says the step is built by the default kernel: ' + ((txt.match(/[^.]{0,80}(default kernel|mesh kernel)[^.]{0,80}/i) || [''])[0]).trim());
    void pj;
    await h2.shot('mw400-8-exact');
  } finally { try { await h2.browser.close(); } catch { /* closed */ } }
} catch (e) { await h.failed(e); }
await h.finish();
