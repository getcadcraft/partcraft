#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-draft-move.mjs — MW.1773, Chromium on /lab/partcraft: a Draft with an angle for each side, and Move the parting
 * line (the panel's choices, the side-two box, the ledge line, Solve the second angle, a cylinder, an L with a stepped line,
 * a refused wall, both drag arrows, an equation, save and open, Exact Solids). No console errors.
 *   tools/gpu-remote/run.sh --session mw1773 --lab -- tools/partcraft-test/browser-draft-move.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const { startHarness, cliArgs } = await import('./browser-harness.mjs');
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-draft-move');
fs.mkdirSync(args.out, { recursive: true });
const h = await startHarness({ ...args, exact: false });

async function run() {
  const { page, ok, pc, built, shot } = h;
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), BR = await import(DEV + 'brep.js');
  const top = { kind: 'base', name: 'top' };
  const at = (y) => ({ kind: 'fixed', n: [0, 1, 0], o: [0, y, 0] });
  const sketch = (draw) => { const sk = S.newSketch(); draw(sk); return sk; };
  const block = (draw = (sk) => S.addRect(sk, [-30, -20], [30, 20])) => {
    const part = P.newPart('Block');
    const s = P.addFeature(part, 'sketch', { plane: top, sketch: sketch(draw) });
    P.addFeature(part, 'extrude', { sketch: s.id, end: 'mid', depth: 30 });
    return part;
  };
  const draft = (part, extra) => P.addFeature(part, 'draft', { faces: [], neutral: top, angle: 3, ...extra });
  const settle = async () => { await built(); await page.waitForTimeout(200); };
  const open = async (part) => { await pc((t) => window.partcraft.openText(t, 'B.partcraft.json'), P.toJSON(part)); await settle(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(200); };
  const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await settle(); };
  const read = () => pc(() => {
    const R = window.partcraft.regen, f = window.partcraft.part.features.at(-1), x = R.results.get(f.id), Q = R.mesh.positions;
    const ext = (y) => { let a = 0, b = 0; for (let j = 0; j < Q.length; j += 3) if (Math.abs(Q[j + 1] - y) < 1e-3) { a = Math.max(a, Math.abs(Q[j])); b = Math.max(b, Math.abs(Q[j + 2])); } return [+a.toFixed(4), +b.toFixed(4)]; };
    return { vol: R.stats.volume, status: x.status, message: x.message || '', warning: x.warning || '', f: JSON.parse(JSON.stringify(f)), top: ext(15), mid: ext(0), low: ext(-5), bottom: ext(-15),
      lean: R.faces.filter((q) => q.name?.startsWith(f.id + '.draft') && q.type === 'plane' && q.area > 1).map((q) => +(Math.asin(q.n[1]) * 180 / Math.PI).toFixed(4)).sort((a, b) => a - b),
      cones: R.faces.filter((q) => q.type === 'cone').length };
  });
  const props = () => page.textContent('[data-props]');
  const tn = (d) => Math.tan(d * Math.PI / 180);
  const near = (a, b, rel = 2e-4) => Math.abs(a - b) <= rel * Math.abs(b);
  const prism = (w, d, u0, u1, k) => w * d * (u1 - u0) - (w + d) * k * (u1 * u1 - u0 * u0) + 4 / 3 * k * k * (u1 ** 3 - u0 ** 3);
  const type = async (sel, v) => { const i = page.locator(sel).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
  const two = '[data-props] input[data-draft-angle2]';

  console.log('\n== (a) every wall from a plane at one third: 3 above, 8 below');
  const a = block(), da = draft(a, { all: true, neutral: at(-5) });
  await open(a); await select(da.id);
  const old = await read();
  ok((await page.inputValue(two)) === '', 'the side two box starts empty');
  await type(two, 8);
  let r = await read();
  ok(r.status === 'ok' && near(r.vol, prism(60, 40, 0, 20, tn(3)) + prism(60, 40, 0, 10, tn(8))), `volume ${r.vol.toFixed(1)} ${r.message}`);
  ok(JSON.stringify(r.lean) === JSON.stringify([-8, -8, -8, -8, 3, 3, 3, 3]), 'side faces measured: ' + r.lean.join(' '));
  await shot('a-3-8');
  await type(two, '');
  r = await read();
  ok(!('angle2' in r.f) && Math.abs(r.vol - old.vol) < 1e-9, `empty box again: the old result exactly (${r.vol.toFixed(3)})`);

  console.log('\n== (b) Move the parting line, chosen in the panel, plane at mid height');
  const b = block(), db = draft(b, { angle: 5 });
  await open(b); await select(db.id);
  await page.selectOption('[data-draft-type]', 'move'); await settle();
  await pc(() => { if (window.partcraft.mode === 'pick') document.activeElement?.blur(); });
  await page.selectOption('[data-draft-from]', 'plane'); await settle();
  r = await read();
  const k = tn(5);
  ok(r.status === 'ok' && near(r.vol, 2 * prism(60, 40, 0, 15, -k)), `volume ${r.vol.toFixed(1)} ${r.message}`);
  ok(Math.abs(r.top[0] - 30) < 1e-3 && Math.abs(r.top[1] - 20) < 1e-3 && JSON.stringify(r.top) === JSON.stringify(r.bottom), `top ${r.top} and bottom ${r.bottom} as before`);
  ok(Math.abs(r.mid[0] - 30 - 15 * k) < 1e-3 && Math.abs(r.mid[1] - 20 - 15 * k) < 1e-3, `the parting outline ${r.mid} is larger by 15·tan5 = ${(15 * k).toFixed(4)}`);
  ok(/No ledge/.test(await props()), 'the panel says there is no ledge');
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await shot('b-move-mid');

  console.log('\n== (c) plane at one third: a ledge, then Solve the second angle');
  const c = block(), dc = draft(c, { angle: 5, kind: 'move', all: true, edges: [], sides: 'both', neutral: at(-5) });
  await open(c); await select(dc.id);
  r = await read();
  ok(r.status === 'ok' && (await props()).includes('Ledge at the parting line: up to ' + +(10 * k).toFixed(3) + ' mm') && /Ledge/.test(r.warning), `ledge ${(10 * k).toFixed(3)} said in the panel and the note: ${r.warning}`);
  ok((await page.locator('[data-draft-ledge]').count()) === 1, 'ledge line');
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await shot('c-ledge');
  await page.click('[data-draft-solve]'); await settle();
  r = await read();
  ok(Math.abs(r.f.angle2 - Math.atan(20 * k / 10) * 180 / Math.PI) < 1e-9 && /No ledge/.test(await props()) && !r.warning, `solved: angle2 ${r.f.angle2.toFixed(4)}°, no ledge`);
  ok(near(r.vol, prism(60, 40, 0, 20, -k) + prism(60, 40, 0, 10, -2 * k)) && Math.abs(r.low[0] - 30 - 20 * k) < 1e-3, `volume ${r.vol.toFixed(1)}, outline at the line ${r.low}`);
  await shot('c-solved');

  console.log('\n== (g) both arrows, an equation, save and open');
  await select(dc.id);
  await page.waitForSelector('[data-handle-box="angle2"]:not([hidden])', { timeout: 8000 });
  ok((await page.locator('[data-handle-box="angle"]:not([hidden])').count()) === 1, 'an arrow for each angle');
  for (const key of ['angle', 'angle2']) {
    await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
    const before = (await read()).f;
    const pos = await pc((key) => { const hd = window.partcraft.handles, it = hd.items.find((x) => x.h.key === key), k2 = hd.size(), q0 = it.anchor.clone(), d = new q0.constructor(...it.h.dir); q0.addScaledVector(d, -k2); const q = q0.project(hd.view.camera), rc = hd.view.canvas.getBoundingClientRect(); return { x: rc.left + (q.x + 1) / 2 * rc.width, y: rc.top + (1 - q.y) / 2 * rc.height }; }, key);
    let after = before;
    for (const [dx, dy] of [[50, -50], [-50, 50], [50, 50]]) {
      await page.mouse.move(pos.x, pos.y); await page.mouse.down(); await page.mouse.move(pos.x + dx / 2, pos.y + dy / 2, { steps: 4 }); await page.mouse.move(pos.x + dx, pos.y + dy, { steps: 4 }); await page.mouse.up(); await settle();
      after = (await read()).f;
      if (after[key] !== before[key]) break;
    }
    const other = key === 'angle' ? 'angle2' : 'angle';
    ok(after[key] !== before[key] && after[other] === before[other], `the ${key} arrow drags ${before[key].toFixed(3)} → ${after[key]}, ${other} stays`);
  }
  await type(two, '=4*2');
  r = await read();
  const link = await pc(() => window.partcraft.part.params?.links || []);
  ok(r.f.angle2 === 8 && link.some((l) => l.target === r.f.id + '.angle2'), `an equation drives the second angle: ${JSON.stringify(link)}`);
  ok(await page.isDisabled('[data-draft-solve]') && /equation drives/.test(await props()), 'Solve is off while an equation drives it, and says why');
  const v8 = r.vol, text = await pc(() => JSON.stringify(window.partcraft.part));
  await h.open(); await open(P.readPart(JSON.parse(text)));
  r = await read();
  ok(Math.abs(r.vol - v8) < 1e-6 && r.f.angle2 === 8 && r.f.kind === 'move', 'saved, the page reloaded, opened again: equal');

  console.log('\n== (d) a cylinder: two cones meeting at the line');
  const d = P.newPart('Boss'), s = P.addFeature(d, 'sketch', { plane: top, sketch: sketch((sk) => S.addCircle(sk, [0, 0], 10)) });
  P.addFeature(d, 'extrude', { sketch: s.id, end: 'mid', depth: 30 });
  draft(d, { angle: 5, kind: 'move', all: true, edges: [], sides: 'both' });
  await open(d); r = await read();
  const frust = (ht, r0, r1) => Math.PI * ht / 3 * (r0 * r0 + r0 * r1 + r1 * r1);
  ok(r.status === 'ok' && r.cones === 2 && near(r.vol, 2 * frust(15, 10, 10 + 15 * k), 3e-3) && Math.abs(r.top[0] - 10) < 0.02 && Math.abs(r.mid[0] - 10 - 15 * k) < 0.02, `${r.cones} cones, radius ${r.top[0]} at the top, ${r.mid[0]} at the line ${r.message}`);
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await shot('d-cones');

  console.log('\n== (e) an L with a stepped parting line');
  const L = block((sk) => { const p = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 40], [0, 40]]; p.forEach((q, j) => S.addLine(sk, q, p[(j + 1) % p.length])); });
  await open(L);
  const faces0 = await pc(() => window.partcraft.regen.faces.map((q) => JSON.parse(JSON.stringify({ name: q.name, type: q.type, n: q.n, o: q.o, at: q.at, line: q.line }))));
  const faces = await pc(() => window.partcraft.regen.faces.map((q) => q.name));
  ok(faces.length >= 8, 'the L has its faces');
  const pick = (pred) => faces0.filter((q) => q.type === 'plane' && pred(q)).map((q) => BR.faceRef(q));
  const zs = P.addFeature(L, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { const p = [[-5, -5], [30, -5], [30, 5], [65, 5]]; for (let j = 0; j < 3; j++) S.addLine(sk, p[j], p[j + 1]); }) });
  P.addFeature(L, 'splitface', { faces: pick((q) => Math.abs(q.n[2]) > 0.99), sketch: zs.id, tool: { kind: 'sketch' } });
  for (const [xs, y] of [[[0, 20], -5], [[60], 5]]) {
    const sk = P.addFeature(L, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: sketch((q) => S.addLine(q, [-60, y], [60, y])) });
    P.addFeature(L, 'splitface', { faces: pick((q) => Math.abs(q.n[0]) > 0.99 && xs.some((v) => Math.abs(q.o[0] - v) < 1e-6)), sketch: sk.id, tool: { kind: 'sketch' } });
  }
  await open(L);
  const chain = await pc(() => {
    const R = window.partcraft.regen, ny = (n) => R.faces.find((q) => q.name === n)?.n?.[1] ?? 1;
    const jog = (e) => Math.abs(e.a[0] - 30) < 1e-6 && Math.abs(e.b[0] - 30) < 1e-6 && Math.abs(Math.abs(e.a[1] - e.b[1]) - 10) < 1e-6;
    const upright = (e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6 && !jog(e);
    return R.edges.filter((e) => e.faces.length === 2 && e.faces.every((n) => Math.abs(ny(n)) < 0.5) && e.faces.some((n) => /\.flat:/.test(n)) && !upright(e)).map((e) => ({ faces: e.faces, at: e.at }));
  });
  const vl = (await pc(() => window.partcraft.regen.stats.volume));
  const dl = draft(L, { angle: 5, kind: 'move', edges: chain, sides: 'both' });
  await open(L); await select(dl.id);
  r = await read();
  ok(r.status === 'ok' && r.vol > vl && /Ledge/.test(r.warning), `${chain.length} edges: volume ${vl.toFixed(0)} → ${r.vol.toFixed(1)}; ${r.warning} ${r.message}`);
  ok(await page.isDisabled('[data-draft-solve]') && /not the same all along/.test(await props()), 'Solve is off and the sentence says why');
  await shot('e-stepped');

  console.log('\n== (f) two far edges above one another are refused');
  const w = block(), sw = P.addFeature(w, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => S.addRect(sk, [-10, 3], [10, 9])) });
  P.addFeature(w, 'extrude', { sketch: sw.id, op: 'cut', end: 'mid', depth: 80 });
  const dw = draft(w, { angle: 5, kind: 'move', all: true, edges: [], sides: 'both', neutral: at(-5) });
  await open(w); await select(dw.id);
  r = await read();
  ok(r.status === 'error' && /two far edges above one another/.test(r.message) && /two far edges/.test(await props() + await h.statusText()), r.message);
  await shot('f-refused');

  console.log('\n== picked line: the top edges clicked in the view');
  await open(block());
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="draft"]'); await settle();
  await page.selectOption('[data-draft-type]', 'move'); await settle();
  if (await pc(() => window.partcraft.mode !== 'pick')) { await page.locator('[data-props] button', { hasText: 'Pick edges' }).first().click(); await settle(); }
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(250);
  for (const p of [[0, 15, 20], [30, 15, 0], [0, 15, -20], [-30, 15, 0]]) {
    const q = await pc((w0) => { const v = window.partcraft.view, rc = v.canvas.getBoundingClientRect(), q0 = new v.camera.position.constructor(...w0).project(v.camera); return [rc.left + (q0.x + 1) / 2 * rc.width, rc.top + (1 - q0.y) / 2 * rc.height]; }, p);
    await page.mouse.move(q[0], q[1]); await page.waitForTimeout(60); await page.mouse.click(q[0], q[1]); await settle();
  }
  await page.locator('[data-props] button', { hasText: /Done/ }).first().click(); await settle();
  await type('[data-props] input[data-param-key$=".angle"]', 5);
  r = await read();
  ok(r.f.edges.length === 4 && r.status === 'ok' && near(r.vol, prism(60, 40, 0, 30, -k)), `${r.f.edges.length} edges, walls turn about the bottom: ${r.vol.toFixed(1)} ${r.message}`);
  await shot('picked-line');

  console.log('\n== Exact Solids on');
  await pc(() => { const key = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(key) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(key, JSON.stringify(p)); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }); await built();
  for (const [name, part, want] of [
    ['move', c, prism(60, 40, 0, 20, -k) + prism(60, 40, 0, 10, -k)],
    ['every wall 3 and 8', a, prism(60, 40, 0, 20, tn(3)) + prism(60, 40, 0, 10, tn(8))],
  ]) {
    if (part === a) a.features.at(-1).angle2 = 8;
    await open(part); await page.waitForTimeout(500);
    r = await read();
    ok(r.status === 'ok' && near(r.vol, want), `${name} with Exact Solids on: ${r.status} ${r.vol.toFixed(1)} ≈ ${want.toFixed(1)} ${r.message}`);
  }
  ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

try { await run(); } catch (err) { await h.failed(err); }
await h.finish();
