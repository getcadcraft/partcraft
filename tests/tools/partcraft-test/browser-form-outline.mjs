#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-form-outline.mjs — 0.16 MW.1257 in /lab/partcraft, by real clicks and keys: Form › From an outline. An L-shaped sketch and a
 * circle clicked inside, the fields and the live preview, Sharp corners, Closed ends off, the rim of a flat face, edges of a loop
 * one by one, a circular edge, an open and a self-crossing outline refused in words, then Finish, save and open again.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1257 --lab --timeout 600 -- tools/partcraft-test/browser-form-outline.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const wait = (ms = 150) => page.waitForTimeout(ms);
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const study = () => pc(() => window.partcraft.part.studies?.form || null);
  const status = async () => ((await h.statusText()) || '').trim();
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const look = async (name = 'iso') => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, name); await wait(500); };
  const clickAt = async (p) => { const [x, y] = await screen(p); await page.mouse.click(x, y); await wait(250); };
  const preview = () => pc(() => { const m = window.partcraft.view.overlays.get('form-verts'); if (!m) return null; const a = m.geometry.attributes.position; return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]); });
  const info = async () => ((await page.textContent('[data-outline-info]')) || '').trim();
  const field = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await wait(150); };
  const start = async () => { await page.click('[data-form-outline]'); await page.waitForSelector('[data-outline-ok]'); await wait(200); };
  const discard = async () => { await page.click('[data-form-act="discard"]'); await page.click('dialog.pc-dialog[open] button.is-primary, dialog.pc-dialog[open] button.btn-plot'); await page.waitForSelector('[data-form-outline]'); };
  const frameOf = (id) => pc((id) => { const f = window.partcraft.regen.frames.get(id); return { o: [...f.o], x: [...f.x], y: [...f.y], n: [...f.n] }; }, id);
  const at = (f, u, v) => [0, 1, 2].map((i) => f.o[i] + f.x[i] * u + f.y[i] * v);
  const uvw = (f, p) => { const d = p.map((x, i) => x - f.o[i]); const dot = (a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]; return [dot(f.x), dot(f.y), dot(f.n)]; };
  const L = [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]];

  console.log('\n== form: from an outline (sketches)');
  const ids = await pc((L) => {
    const { P, S } = window.partcraft, part = P.newPart('Outline');
    const poly = (pts, close = true) => { const sk = S.newSketch(); pts.forEach((p, i) => { if (close || i < pts.length - 1) S.addLine(sk, p, pts[(i + 1) % pts.length]); }); return sk; };
    const circle = S.newSketch(); S.addCircle(circle, [120, 30], 20);
    const add = (sketch) => P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch }).id;
    const out = { l: add(poly(L)), c: add(circle), open: add(poly([[0, -60], [40, -60], [40, -20]], false)), bow: add(poly([[80, -60], [120, -20], [120, -60], [80, -20]])) };
    return window.partcraft.openText(JSON.stringify(part), 'Outline.partcraft.json').then(() => out);
  }, L);
  await built();
  await pc(() => window.partcraft.exactReady());
  await choose('form');
  await look('top');
  const fl = await frameOf(ids.l);
  ok(await page.isVisible('[data-form-outline]'), 'the start panel has From an outline beside Faces by clicks');
  await start();
  ok(await pc(() => window.partcraft.view.overlays.has('form-outline')), 'the closed outlines are drawn while one is being chosen');
  await clickAt(at(fl, 15, 15));
  ok(/points around/.test(await info()), 'a click inside the L takes it: ' + await info());
  await field('[data-outline-height]', 40);
  await field('[data-outline-layers]', 2);
  await field('[data-outline-around]', 12);
  let pv = await preview();
  const near = (p, u, v, w) => { const q = uvw(fl, p); return Math.hypot(q[0] - u, q[1] - v, q[2] - w) < 1e-4; };
  ok(pv && pv.length === 36 && L.every(([u, v]) => [0, 20, 40].every((w) => pv.some((p) => near(p, u, v, w)))), `preview: 36 cage points, the six corners at every ring (${pv?.length})`);
  ok(await study() === null, 'the preview is not saved until OK');
  await look(); await shot('outline-preview');
  await page.click('[data-outline-ok]'); await wait(400);
  const c1 = (await study())?.cage;
  ok(c1 && c1.verts.length === 36 && c1.creases.length === 0, 'OK makes the cage: ' + (await status()).slice(0, 100));
  const lim = () => pc(() => { const m = window.partcraft.view.overlays.get('form-surface'); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return { min: b.min.toArray(), max: b.max.toArray() }; });
  const smooth = await lim();
  const span = (b, dir) => Math.abs([0, 1, 2].reduce((s, i) => s + (b.max[i] - b.min[i]) * Math.abs(dir[i]), 0));
  const corner = await pc((q) => { const a = window.partcraft.view.overlays.get('form-surface').geometry.attributes.position; let d = Infinity; for (let i = 0; i < a.count; i++) d = Math.min(d, Math.hypot(a.getX(i) - q[0], a.getY(i) - q[1], a.getZ(i) - q[2])); return d; }, at(fl, 0, 0).map((x, i) => x + fl.n[i] * 20));
  ok(corner > 2 && span(smooth, fl.n) <= 40.0001 && span(smooth, fl.n) > 30 && span(smooth, fl.x) <= 60.001, `Smooth display: a rounded body, the outline's corner pulled in by ${corner.toFixed(1)} (${span(smooth, fl.x).toFixed(1)} × ${span(smooth, fl.y).toFixed(1)} × ${span(smooth, fl.n).toFixed(1)})`);
  await shot('outline-smooth');
  await page.selectOption('[data-display]', 'box'); await wait(300);
  await shot('outline-box');
  await page.selectOption('[data-display]', 'smooth'); await wait(200);
  await page.keyboard.press('Control+z'); await wait(400);
  ok(await study() === null, 'Ctrl+Z takes the cage away in one step');

  await look('top');
  await start();
  await clickAt(at(fl, 15, 15));
  await page.check('[data-outline-sharp]'); await wait(200);
  await page.click('[data-outline-ok]'); await wait(500);
  const c2 = (await study()).cage;
  const up = c2.creases.filter(([a, b]) => Math.abs(uvw(fl, c2.verts[a])[2] - uvw(fl, c2.verts[b])[2]) > 1);
  const upAt = new Set(up.map(([a]) => uvw(fl, c2.verts[a]).slice(0, 2).map((x) => Math.round(x)).join()));
  ok(upAt.size === 6 && up.length === 12, `Sharp corners: the six upright edges creased (${upAt.size} corners, ${up.length} pieces), ${c2.creases.length} creases with the rims`);
  const sharp = await lim();
  ok(span(sharp, fl.x) > 59.5 && span(sharp, fl.y) > 59.5 && Math.abs(span(sharp, fl.n) - 40) < 0.01, `the body keeps its L: ${span(sharp, fl.x).toFixed(2)} × ${span(sharp, fl.y).toFixed(2)} × ${span(sharp, fl.n).toFixed(2)}`);
  await look(); await shot('outline-sharp');
  await discard();

  await look('top');
  const fc = await frameOf(ids.c);
  await start();
  await clickAt(at(fc, 120, 30));
  await page.uncheck('[data-outline-sharp]');
  await field('[data-outline-around]', 8); await field('[data-outline-layers]', 1);
  await page.click('[data-outline-ok]'); await wait(500);
  const c3 = (await study()).cage;
  ok(c3.verts.length === 16 && c3.faces.length === 10 && c3.verts.every((p) => { const q = uvw(fc, p); return Math.abs(Math.hypot(q[0] - 120, q[1] - 30) - 20) < 1e-3 && (Math.abs(q[2]) < 1e-6 || Math.abs(q[2] - 40) < 1e-6); }), 'the circle with 8 points: an eight-sided cage on the circle, its plane and place (16 points, 10 faces)');
  await discard();
  await look('top');
  await start();
  await clickAt(at(fc, 120, 30));
  await page.uncheck('[data-outline-closed]'); await wait(150);
  await page.press('[data-outline-height]', 'Enter'); await wait(500);
  const c4 = (await study())?.cage;
  ok(c4 && c4.faces.length === 8, 'Closed ends off (OK by Enter): a tube open at both ends');
  ok(/open/i.test(await page.textContent('#main')), 'the panel calls the cage open');
  await discard();

  console.log('\n== form: from an outline (refusals)');
  await look('top');
  const fo = await frameOf(ids.open), fb = await frameOf(ids.bow);
  await start();
  await clickAt(at(fo, 30, -45));
  ok(/open|end/i.test(await status()) && await preview() === null, 'an open outline is refused in words: ' + await status());
  await clickAt(at(fb, 85, -40));
  ok(/crosses/i.test(await status()) && await preview() === null, 'a self-crossing outline is refused in words: ' + await status());
  await page.click('[data-outline-ok]'); await wait(200);
  ok(await study() === null, 'OK makes nothing from it');
  await page.keyboard.press('Escape'); await wait(200);
  ok(await page.isVisible('[data-form-outline]'), 'Escape leaves From an outline');

  console.log('\n== form: from an outline (edges of a body)');
  const body = await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Body');
    const a = S.newSketch(); S.addRect(a, [0, 0], [60, 40]);
    const b = S.newSketch(); S.addCircle(b, [120, 20], 15);
    const add = (sk) => { const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 }); };
    add(a); add(b).op = 'new';
    return window.partcraft.openText(JSON.stringify(part), 'Body.partcraft.json');
  });
  await built();
  await choose('form');
  await look('top');
  const top = await pc(() => window.partcraft.regen.faces.map((f, i) => ({ i, ...f })).filter((f) => f.type === 'plane' && f.n && f.n[1] > 0.9).map((f) => ({ at: [...f.at], name: f.name })));
  const rect = top.find((f) => f.at[0] < 80);
  await start();
  await clickAt([rect.at[0] + 5, rect.at[1], rect.at[2] + 3]);
  ok(/points around/.test(await info()), 'a click on a flat face takes its rim: ' + await info());
  await field('[data-outline-around]', 12); await field('[data-outline-layers]', 1); await field('[data-outline-height]', 25);
  pv = await preview();
  ok(pv?.length === 24 && Math.abs(Math.max(...pv.map((p) => p[1])) - 35) < 1e-4 && Math.abs(Math.min(...pv.map((p) => p[1])) - 10) < 1e-4, `the cage stands on the face, 25 up (${pv?.length} points)`);
  await shot('outline-face');
  await page.click('[data-outline-cancel]'); await wait(200);
  // the four edges of the box top, one by one, seen from a corner
  await look();
  const rim = await pc((name) => window.partcraft.regen.edges.map((e, i) => ({ i, faces: e.faces, a: [...e.a], b: [...e.b] })).filter((e) => e.faces.includes(name)), rect.name);
  await start();
  for (let k = 0; k < rim.length; k++) {
    await clickAt([0, 1, 2].map((i) => (rim[k].a[i] + rim[k].b[i]) / 2));
    if (k === 1) {
      ok(/still open/.test(await info()), 'two edges: the panel says the loop is still open: ' + await info());
      await page.click('[data-outline-ok]'); await wait(200);
      ok(/open/i.test(await status()) && await study() === null, 'OK on an open chain is refused: ' + await status());
    }
  }
  ok(rim.length === 4 && /Picked edges/.test(await info()), 'the four edges close the loop: ' + await info());
  await page.click('[data-outline-cancel]'); await wait(200);
  // one circular edge
  const circ = await pc(() => { const e = window.partcraft.regen.edges.find((x) => x.type === 'circle' && x.at[1] > 9); return e && { at: [...e.at], a: [...e.a] }; });
  await start();
  await clickAt(circ.at);
  await page.check('[data-outline-closed]');
  await field('[data-outline-around]', 8);
  pv = await preview();
  ok(pv?.length === 16 && pv.every((p) => Math.abs(Math.hypot(p[0] - 120, Math.abs(p[2]) - 20) - 15) < 1e-3), `one circular edge is a closed loop: 8 points around on the circle (${pv?.length}) ${await info()}`);
  await page.click('[data-outline-ok]'); await wait(500);

  console.log('\n== form: from an outline: edit, finish, save and open');
  const n0 = (await study()).cage.faces.length;
  await look();
  const c5 = (await study()).cage;
  const topY = Math.max(...c5.verts.map((p) => p[1]));
  ok(Math.min(...c5.verts.map((p) => p[1])) > 9.999 && topY > 20, `an edge loop stands up and out of the face it bounds (y ${Math.min(...c5.verts.map((p) => p[1]))} to ${topY})`);
  const cap = c5.faces.findIndex((f) => f.length === 8 && f.every((v) => c5.verts[v][1] > topY - 1e-6));
  await clickAt([0, 1, 2].map((i) => c5.faces[cap].reduce((s, v) => s + c5.verts[v][i], 0) / 8));
  await page.click('[data-form-act="extrude"]'); await wait(400);
  ok((await study()).cage.faces.length === n0 + 8, 'the cage is extruded like any other');
  await page.click('[data-form-act="finish"]');
  await page.waitForFunction(() => window.partcraft.workspace === 'design');
  await built();
  const r = await pc(() => { const p = window.partcraft.part, g = window.partcraft.regen, f = p.features.find((x) => x.type === 'form'); return { status: g.results.get(f.id)?.status, msg: g.results.get(f.id)?.message, faces: f.cage.faces.length, text: JSON.stringify(p) }; });
  ok(r.status === 'ok', 'Finish: a Form feature that builds ' + (r.msg || ''));
  await pc((s) => window.partcraft.openText(s, 'Again.partcraft.json'), r.text);
  await built();
  const again = await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'form'); return { faces: f?.cage.faces.length, status: window.partcraft.regen.results.get(f?.id)?.status }; });
  ok(again.faces === r.faces && again.status === 'ok', 'saved and opened again: the form is there');
  await shot('outline-finished');
  ok(h.problems.length === 0, 'form from an outline: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a0 = cliArgs();
  if (!process.argv.includes('--out')) a0.out = path.join(REPO, 'tmp/shots/mw1257');
  const h = await startHarness(a0);
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
