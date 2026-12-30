#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-draft-edges.mjs — MW.1652, headless Chromium on /lab/partcraft: Draft about Fixed edges and a Parting line (real
 * clicks on edges, the panel's Type and Sides, tangent/loop pick, a chain made with Split face, a round boss, a sphere,
 * edit, undo, save and open, a lost edge, Exact Solids). No console errors.
 *   node tools/partcraft-test/browser-draft.mjs's sibling: node tools/partcraft-test/browser-draft-edges.mjs [--out dir]
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = '../../public_html/assets/apps/partcraft/dev/';

async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
  const sketch = (draw) => { const sk = S.newSketch(); draw(sk); return sk; };
  const block = () => {
    const part = P.newPart('Block');
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sketch((sk) => S.addRect(sk, [-30, -20], [30, 20])) });
    P.addFeature(part, 'extrude', { sketch: s.id, end: 'mid', depth: 30 });
    return part;
  };
  const open = async (part) => { await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), typeof part === 'string' ? part : P.toJSON(part)); await built(); await page.waitForTimeout(150); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(200); };
  const vol = () => pc(() => window.partcraft.regen.stats.volume);
  const state = () => pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { kind: f.kind, sides: f.sides, angle: f.angle, edges: f.edges?.length, faces: f.faces?.length, status: r?.status, message: r?.message || '', mode: window.partcraft.mode }; });
  const screen = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
  const click = async (w, mods) => { const p = await screen(w); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(60); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(200); await built(); };
  const look = async (v) => { await pc((v) => { window.partcraft.view.view(v); window.partcraft.view.fit(); }, v); await page.waitForTimeout(250); };
  const addDraft = async () => { await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="draft"]'); await built(); await page.waitForTimeout(150); };
  const setType = async (v) => { await page.selectOption('[data-draft-type]', v); await built(); await page.waitForTimeout(150); };
  const angleBox = () => page.locator('[data-props] label', { hasText: 'Angle' }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::input[1]');
  const angle = async (v) => { await angleBox().fill(String(v)); await angleBox().press('Enter'); await built(); await page.waitForTimeout(150); };
  const startPick = async () => { if (await pc(() => window.partcraft.mode === 'pick')) return; await page.locator('[data-props] button', { hasText: 'Pick edges' }).first().click(); await built(); await page.waitForTimeout(150); };
  const done = async () => { await page.locator('[data-props] button', { hasText: /Done/ }).first().click(); await built(); await page.waitForTimeout(200); };
  const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built(); await page.waitForTimeout(100); };
  const walls = () => pc(() => window.partcraft.regen.faces.filter((f) => /\.draft:/.test(f.name) && f.area > 1).map((f) => +(Math.asin(f.n[1]) * 180 / Math.PI).toFixed(4)));
  const closed = () => pc(() => { const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, key = (v) => [0, 1, 2].map((k) => Math.round(P[v * 3 + k] * 1e3)).join(','), e = new Map(); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = key(I[i + k]), b = key(I[i + (k + 1) % 3]); if (a === b) continue; e.set(a + '|' + b, (e.get(a + '|' + b) || 0) + 1); } for (const [k, n] of e) { const [a, b] = k.split('|'); if (e.get(b + '|' + a) !== n) return false; } return true; });

  console.log('\n== fixed edges on a box');
  await open(block());
  await addDraft();
  await setType('fixed');
  let s = await state();
  ok(s.kind === 'fixed' && s.edges === 0 && s.mode === 'pick', `Type: Fixed edges, the step waits for its edges (${s.mode})`);
  await startPick();
  ok((await pc(() => window.partcraft.mode)) === 'pick', 'picking');
  await look('iso');
  const top = [[0, 15, 20], [30, 15, 0], [0, 15, -20], [-30, 15, 0]];
  for (const p of top) await click(p);
  s = await state();
  ok(s.edges === 4, `four top edges clicked in the view (${s.edges} edges)`);
  ok(/Click edges/.test(await page.textContent('[data-props]')), 'the picking words say edges');
  await shot('fixed-picking');
  await done();
  await angle(5);
  s = await state();
  const w = await walls();
  const k = Math.tan(5 * Math.PI / 180), want = 72000 + 100 * k * 900 + 4 * k * k * 9000;
  ok(s.status === 'ok' && Math.abs((await vol()) - want) < 1e-2 && w.length === 4 && w.every((x) => Math.abs(x - 5) < 1e-3), `5°: every wall at ${w.join(', ')}°, volume ${(await vol()).toFixed(1)} against ${want.toFixed(1)} ${s.message}`);
  const caps = await pc(() => window.partcraft.regen.faces.filter((f) => f.type === 'plane' && Math.abs(f.n[1]) > 0.99).map((f) => [f.n[1] > 0 ? 'top' : 'bottom', +f.area.toFixed(1)]));
  ok(caps.length === 2 && caps.find((c) => c[0] === 'top')[1] === 2400 && caps.find((c) => c[0] === 'bottom')[1] > 2900, `the top keeps its size, the bottom grows ${JSON.stringify(caps)}`);
  ok(await closed(), 'the body is closed');
  await look('front'); await shot('fixed-front'); await look('iso'); await shot('fixed-iso');
  // Measure: the top face and each drafted wall in view
  await page.focus('.pc-stage canvas'); await page.keyboard.press('m'); await page.waitForSelector('[data-measure]');
  await look('iso');
  const rows = async (a, b) => { await pc(() => { const c = document.querySelector('[data-measure-clear]'); if (c && !c.disabled) c.click(); }); await click(a); await click(b); return page.evaluate(() => [...document.querySelectorAll('[data-measure] dt')].map((d) => d.textContent + ': ' + d.nextElementSibling.textContent)); };
  const m2 = await rows([0, 15, 0], [30 + 15 * k, 0, 0]);
  ok(m2.includes('Angle: 85°'), `Measure, the top face and a side wall: ${m2.filter((r) => /^Angle:/.test(r))} (5° off square)`);
  await shot('fixed-measure');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const v5 = await vol();
  await angle(8);
  ok((await vol()) > v5, 'the angle edits to 8°');
  await undo();
  ok(Math.abs((await vol()) - v5) < 1e-6, 'Undo: 5° again');
  const text = await pc(() => JSON.stringify(window.partcraft.part));
  await h.open(); await open(P.toJSON(P.readPart(JSON.parse(text))));
  ok(Math.abs((await vol()) - v5) < 1e-6 && (await state()).kind === 'fixed', 'saved and opened again it builds the same');
  // the step selected again: its edges are picked
  await page.click(`.pc-tree [data-id="${await pc(() => window.partcraft.part.features.at(-1).id)}"]`); await built(); await page.waitForTimeout(200);
  ok((await page.locator('[data-props] ul.pc-list li', { hasText: 'Edge' }).count()) === 4, 'the panel lists its four edges');
  // a lost edge after an earlier step changes
  await pc(() => window.partcraft.commit('gone', () => { const f = window.partcraft.part.features.at(-1); f.edges[0] = { faces: ['f2.side:nothing', 'f2.end'], at: [0, 0, 0] }; }));
  await built(); await page.waitForTimeout(150);
  s = await state();
  ok(s.status === 'error' && /Pick again/.test(s.message), `a lost edge: "${s.message}"`);
  await undo();
  console.log('\n== fixed edges with a face picked');
  await open(block());
  await addDraft(); await setType('fixed'); await startPick();
  await look('iso');
  await click([0, 0, 20]); await click([0, 15, 20]);
  s = await state();
  ok(s.faces === 1 && s.edges === 1, `the front face and its top edge (${s.faces} face, ${s.edges} edge)`);
  await done(); await angle(5);
  ok((await state()).status === 'ok' && (await walls()).length === 1, `one wall drafted (${await walls()}) ${(await state()).message}`);

  console.log('\n== parting line: a chain made with Split face');
  const part = block();
  const zig = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { S.addLine(sk, [-30, -3], [0, 6]); S.addLine(sk, [0, 6], [30, -3]); }) });
  await open(part);
  const faceRefs = await pc(() => window.partcraft.regen.faces.map((f) => ({ name: f.name, at: f.at, n: f.n })));
  const ref = (pred) => faceRefs.filter((f) => pred(f.n)).map((f) => ({ name: f.name, at: f.at }));
  P.addFeature(part, 'splitface', { faces: ref((n) => Math.abs(n[2]) > 0.99), sketch: zig.id, tool: { kind: 'sketch' } });
  const line = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: sketch((sk) => S.addLine(sk, [-20, -3], [20, -3])) });
  P.addFeature(part, 'splitface', { faces: ref((n) => Math.abs(n[0]) > 0.99), sketch: line.id, tool: { kind: 'sketch' } });
  await open(part);
  await addDraft(); await setType('parting'); await startPick();
  await look('iso');
  await click([-12, 2.4, 20]); await click([30, -3, 0]);
  await look('back'); await click([0, 6 - 0.3 * 12, -20]).catch(() => {});
  s = await state();
  if (s.edges < 3) await click([12, 2.4, -20]);
  await pc(() => { const v = window.partcraft.view; v.view('left'); v.fit(); }); await page.waitForTimeout(250); await click([-30, -3, 0]);
  s = await state();
  ok(s.edges === 4, `the chain picked by clicks: ${s.edges} edges`);
  await shot('parting-picking');
  await done(); await angle(3);
  s = await state();
  const both = await vol();
  ok(s.status === 'ok' && s.sides === 'both' && both < 72000 && (await closed()), `Both sides, 3°: ${both.toFixed(1)} mm³, closed ${s.message}`);
  const onBody = (pts) => pc((pts) => { const P = window.partcraft.regen.mesh.positions; return pts.every((p) => { for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i] - p[0], P[i + 1] - p[1], P[i + 2] - p[2]) < 1e-3) return true; return false; }); }, pts);
  ok(await onBody([[0, 6, 20], [0, 6, -20], [30, -3, 20], [-30, -3, -20], [30, -3, -20], [-30, -3, 20]]), 'the chain has not moved');
  await look('front'); await shot('parting-front'); await look('right'); await shot('parting-right'); await look('iso'); await shot('parting-iso');
  await page.selectOption('[data-draft-sides]', 'one'); await built(); await page.waitForTimeout(150);
  const one = await vol();
  await page.selectOption('[data-draft-sides]', 'other'); await built(); await page.waitForTimeout(150);
  const other = await vol();
  ok(one > both && other > both && Math.abs((72000 - one) + (72000 - other) - (72000 - both)) < 0.01 * (72000 - both), `one side ${one.toFixed(1)}, other ${other.toFixed(1)}, both ${both.toFixed(1)}`);
  await undo(); await undo();
  ok(Math.abs((await vol()) - both) < 1e-6, 'Undo twice: both sides again');
  await angle(5);
  const five = await vol();
  ok(five < both, `edit to 5°: ${five.toFixed(1)}`);
  await undo();
  ok(Math.abs((await vol()) - both) < 1e-6, 'Undo: 3° again');
  const ptext = await pc(() => JSON.stringify(window.partcraft.part));
  await h.open(); await open(P.toJSON(P.readPart(JSON.parse(ptext))));
  ok(Math.abs((await vol()) - both) < 1e-6, 'saved and opened again');

  console.log('\n== loop pick in model mode, then Draft: a parting line');
  await open(block());
  await look('iso');
  await click([0, 15, 20]);
  await page.click('details:has([data-cmd="select-loop"]) > summary').catch((e) => console.log(e.message.slice(0, 200)));
  await page.click('[data-cmd="select-loop"]'); await page.waitForTimeout(200);
  await addDraft();
  s = await state();
  ok(s.kind === 'parting' && s.edges === 4 && s.status === 'ok' && (await vol()) !== 72000, `Select loop, then Draft: parting line with ${s.edges} edges (${s.status} ${s.message})`);
  await undo();
  ok((await vol()) === 72000, 'Undo once: the draft is gone');

  console.log('\n== a round boss: its base circle');
  const boss = block();
  const bs = P.addFeature(boss, 'sketch', { plane: { kind: 'fixed', n: [0, 1, 0], o: [0, 15, 0] }, sketch: sketch((sk) => S.addCircle(sk, [0, 0], 10)) });
  P.addFeature(boss, 'extrude', { sketch: bs.id, depth: 10 });
  await open(boss);
  await addDraft(); await setType('parting'); await startPick();
  const circ = await pc(() => window.partcraft.regen.edges.find((e) => e.type === 'circle' && Math.abs(e.circ.c[1] - 15) < 1e-6));
  await look('iso');
  await click(circ.a[2] > 0 ? circ.a : circ.at);
  if (!(await state()).edges) await click([0, 15, 10]);
  await done(); await page.selectOption('[data-draft-sides]', 'one'); await angle(5);
  const cone = await pc(() => window.partcraft.regen.faces.filter((f) => f.type === 'cone').length);
  s = await state();
  ok(s.status === 'ok' && cone === 1 && (await vol()) < 72000 + Math.PI * 1000 && (await closed()), `the boss is a cone (${s.status} ${s.message})`);
  await shot('boss-cone');

  console.log('\n== a sphere face');
  const ball = P.newPart('Ball'), bsk = P.addFeature(ball, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sketch((sk) => { S.addArc(sk, [0, 0], [10, 0], [0, 10]); S.addLine(sk, [0, 10], [0, 0]); S.addLine(sk, [0, 0], [10, 0]); S.addLine(sk, [0, -20], [0, 20], { construction: true }); }) });
  P.addFeature(ball, 'revolve', { sketch: bsk.id });
  await open(ball);
  await addDraft(); await setType('parting'); await startPick();
  await look('iso');
  const c2 = await pc(() => window.partcraft.regen.edges.find((e) => e.type === 'circle'));
  await click(c2.at); if (!(await state()).edges) await click(c2.a);
  await done();
  s = await state();
  ok(s.status === 'error' && /free-form/.test(s.message), `refused in words: "${s.message}"`);
  await shot('sphere-refused');
  ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

/** With Exact Solids on the step is handed to the mesh kernel. */
async function exact(h) {
  const { page, ok, pc, built } = h;
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), BR = await import(DEV + 'brep.js');
  console.log('\n== Exact Solids on (the add-on)');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }); await built();
  const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [-30, -20], [30, 20]);
  const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: f.id, end: 'mid', depth: 30 });
  await pc((t) => window.partcraft.openText(t, 'B.partcraft.json'), P.toJSON(part)); await built();
  const edges = await pc(() => window.partcraft.regen.edges.filter((e) => e.a[1] > 14.9 && e.b[1] > 14.9).map((e) => ({ faces: e.faces, at: e.at })));
  P.addFeature(part, 'draft', { faces: [], neutral: { kind: 'base', name: 'top' }, angle: 5, kind: 'fixed', edges });
  await pc((t) => window.partcraft.openText(t, 'B.partcraft.json'), P.toJSON(part)); await built(); await page.waitForTimeout(500);
  const r = await pc(() => { const g = window.partcraft.part.features.at(-1), x = window.partcraft.regen.results.get(g.id); return { status: x.status, message: x.message || '', volume: window.partcraft.regen.stats.volume, krn: window.partcraft.regen.krn || null, on: !!window.ccExactSolids?.on, note: document.querySelector('[data-props]')?.textContent || '' }; });
  ok(edges.length === 4 && r.status === 'ok' && r.volume > 72000, `Exact Solids (on=${r.on}, engine ${r.krn}): ${r.status} ${r.message} ${r.volume.toFixed(1)}; status line: ${await h.statusText()}`);
  console.log('   panel', r.note.slice(0, 600));
}

const { startHarness, cliArgs } = await import('./browser-harness.mjs');
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-draft-edges');
fs.mkdirSync(args.out, { recursive: true });
const ex = process.argv.includes('--exact');
const h = await startHarness({ ...args, exact: false });
try { await (ex ? exact(h) : run(h)); } catch (err) { await h.failed(err); }
await h.finish();
