#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-fillet-tangent.mjs — MW.1525: the history Fillet's Tangent section and its Weight, on /lab/partcraft as it ships: a 40 mm cube
 * (weight 1 against Circular, 0.5 and 1.5 measured, the angle to the face), weight 3 on a 60° edge (held back, said in words),
 * save and reload, a cylinder's rim.
 *   tools/gpu-remote/run.sh --session mw1525 --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-fillet-tangent.mjs
 */
import fs from 'node:fs';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, tool, shot } = h;
const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;
const stats = async () => { await built(); return pc(() => window.partcraft.regen.stats); };
const pause = async () => { await built(); await page.waitForTimeout(250); };
const proj3 = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const click = async (at) => { const [x, y] = await proj3(at); await page.mouse.click(x, y); await page.waitForTimeout(80); };

try {
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const prism = (name, pts, depth) => {
    const part = P.newPart(name), sk = S.newSketch();
    const ids = pts.map(([x, y]) => S.addPoint(sk, x, y));
    ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth });
    return part;
  };
  const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), text); if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]'); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500); };
  const sel = page.locator('.pc-right select:has(option[value="conic"])');
  const wIn = page.locator('.pc-right [data-param-key$=".weight"]');
  const rIn = page.locator('.pc-right [data-param-key$=".r"]');
  const set = async (loc, v) => { await loc.fill(String(v)); await loc.press('Enter'); await pause(); };
  const fil = () => pc(() => { const f = window.partcraft.part.features.findLast((x) => x.type === 'fillet'); const r = window.partcraft.regen.results.get(f.id); return { f: JSON.parse(JSON.stringify(f)), status: r.status, message: r.message || '', held: r.weightHeld || null }; });
  /** The round's vertices in the section plane, as (dx, dz) from the old upright edge at corner. */
  const section = (corner) => pc((c) => {
    const r = window.partcraft.regen, f = window.partcraft.part.features.findLast((x) => x.type === 'fillet');
    const fi = r.faces.findIndex((x) => x.name === f.id + '.blend:0'), pos = r.mesh.positions, idx = r.mesh.indices, seen = new Map();
    for (let i = 0; i < idx.length / 3; i++) if (r.mesh.triFace[i] === fi) for (let q = 0; q < 3; q++) { const v = idx[i * 3 + q], dx = Math.abs(pos[v * 3] - c[0]), dz = Math.abs(pos[v * 3 + 2] - c[1]); seen.set(dx.toFixed(5) + ',' + dz.toFixed(5), [dx, dz]); }
    return [...seen.values()].sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  }, corner);
  const nearest = (pts) => Math.min(...pts.map((p) => Math.hypot(...p)));
  /** Degrees between the round and the face it leaves at the first touch point, from the three nearest chords (their limit at the point). */
  const angleAt = (pts) => { const ang = (p) => Math.atan2(p[1] - pts[0][1], pts[0][0] - p[0]) * 180 / Math.PI; return 3 * ang(pts[1]) - 3 * ang(pts[2]) + ang(pts[3]); };

  await open(P.toJSON(prism('Cube', [[0, 0], [40, 0], [40, 40], [0, 40]], 40)));
  const ups = await pc(() => window.partcraft.regen.edges.filter((e) => e.type === 'line' && Math.abs(Math.abs(e.b[1] - e.a[1]) - 40) < 1e-6).map((e) => e.at));
  const e0 = ups.find((a) => near(a[0], 0, 1e-4) && near(a[2], 0, 1e-4)), corner = [e0[0], e0[2]];
  await click(e0); await tool('fillet'); await pause();
  await set(rIn, 10);
  ok((await sel.count()) === 1 && (await wIn.count()) === 0, 'the card: Section, and no Weight box while Circular');
  const circVol = (await stats()).volume, circ = await section(corner);
  await sel.selectOption('tangent'); await pause();
  ok((await wIn.count()) === 1 && (await wIn.inputValue()) === '1' && (await page.locator('.pc-right [data-param-key$=".rho"]').count()) === 0, 'Tangent shows Weight, 1, and no Rho');
  const s1 = await section(corner);
  const dev = Math.max(...s1.map(([x, y]) => Math.abs(Math.hypot(x - 10, y - 10) - 10)));
  ok((await fil()).status === 'ok' && dev < 0.01, `weight 1: every point of the section within ${dev.toFixed(4)} mm of the circular round of radius 10 (middle ${nearest(s1).toFixed(3)}, circular ${nearest(circ).toFixed(3)}; volume ${(await stats()).volume.toFixed(2)} vs ${circVol.toFixed(2)})`);
  ok(Math.abs(angleAt(s1)) < 0.5, `weight 1: ${angleAt(s1).toFixed(3)}° between round and face at the touch point`);
  await shot('ft-1-w1');
  for (const [w, want] of [[0.5, 5.61], [1.5, 2.68]]) {
    await set(wIn, w);
    const s = await section(corner), r = await fil();
    ok(r.status === 'ok' && r.f.weight === w && near(nearest(s), want, 0.02) && near(s[0][0], 10, 1e-3), `weight ${w}: the middle is ${nearest(s).toFixed(4)} mm from the sharp corner (${want}), 10 mm along the face`);
    ok(Math.abs(angleAt(s)) < 0.5 && r.held === null, `weight ${w}: ${angleAt(s).toFixed(3)}° to the face at the touch point; nothing held back`);
    await shot('ft-2-w' + w);
  }
  // save, reload the page, open: the same volume
  const vol = (await stats()).volume;
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.pc-tools [data-cmd="save"]')]);
  const saved = fs.readFileSync(await dl.path(), 'utf8');
  await h.open(); await open(saved);
  let r = await fil();
  await page.click('#pc-tab-props'); await page.click(`.pc-tree [data-id="${r.f.id}"]`); await page.waitForTimeout(200);
  const vol2 = (await stats()).volume;
  ok(JSON.parse(saved).version === 214 && r.f.section === 'tangent' && r.f.weight === 1.5 && near(vol2, vol, 1e-6) && (await sel.inputValue()) === 'tangent', `saved (version ${JSON.parse(saved).version}), reloaded, rebuilt: ${vol2.toFixed(6)} = ${vol.toFixed(6)}`);

  // a 60° edge, weight 3: held back and said in words
  const t = 40 * Math.sqrt(3) / 2;
  await h.open(); await open(P.toJSON(prism('Wedge', [[0, 0], [40, 0], [20, t]], 20)));
  const ed = await pc(() => window.partcraft.regen.edges.filter((e) => e.type === 'line' && Math.abs(Math.abs(e.b[1] - e.a[1]) - 20) < 1e-6).map((e) => e.at));
  const sharp = ed.find((a) => near(a[0], 0, 1e-4) && near(a[2], 0, 1e-4)) || ed[0];
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await page.waitForTimeout(500);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400);
  await click(sharp); await tool('fillet'); await pause();
  await set(rIn, 3);
  await sel.selectOption('tangent'); await pause();
  await set(wIn, 3);
  r = await fil();
  const note = await page.locator('.pc-right [data-weight-held]').textContent().catch(() => '');
  ok(r.status === 'ok' && r.f.edges.length === 1 && r.held && near(r.held, 1.96, 1e-3) && /largest weight it takes is 1\.96/.test(note), `weight 3 on a 60° edge: built, held back: "${note}"`);
  await shot('ft-3-held');
  await set(wIn, 1);
  ok((await page.locator('.pc-right [data-weight-held]').count()) === 0, 'back at weight 1 the note goes');

  // a cylinder's rim at weight 1.5
  const cyl = P.newPart('Cyl'), sk2 = S.newSketch(), cp = S.addPoint(sk2, 0, 0);
  S.addCircle(sk2, cp, 20);
  const s2 = P.addFeature(cyl, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 });
  P.addFeature(cyl, 'extrude', { sketch: s2.id, depth: 20 });
  await h.open(); await open(P.toJSON(cyl));
  const cv = (await stats()).volume;
  const rim = await pc(() => { const r = window.partcraft.regen, cam = window.partcraft.view.camera.position; const e = r.edges.find((x) => x.type === 'circle' && x.at[1] > 10); const pos = r.mesh.positions; let best = e.at, bd = -1e18; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - 20) < 1e-3 && Math.abs(Math.hypot(pos[i], pos[i + 2]) - 20) < 1e-2) { const d = pos[i] * cam.x + pos[i + 2] * cam.z; if (d > bd) { bd = d; best = [pos[i], pos[i + 1], pos[i + 2]]; } } return best; });
  await click(rim); await tool('fillet'); await pause();
  await set(rIn, 4);
  await sel.selectOption('tangent'); await pause();
  const t1 = cv - (await stats()).volume;
  await set(wIn, 1.5);
  r = await fil();
  const t15 = cv - (await stats()).volume;
  ok(r.status === 'ok' && r.f.edges.length === 1 && r.f.weight === 1.5 && t15 > 0 && t15 < 0.7 * t1, `the rim of a cylinder at weight 1.5: built (${r.message || 'no message'}), ${t15.toFixed(2)} mm³ off (${t1.toFixed(2)} at weight 1)`);
  await shot('ft-4-rim');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
