#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-fillet-second.mjs — MW.1660 on /lab/partcraft: a Fillet's second distance in the panel (default solid), Swap sides, the
 * greyed Circular, undo and redo, save and reload, a parameter driving it, a rim, a three-edge corner with its notice; then on
 * Exact Solids the same cube edge as one exact face, written to STEP and opened again.
 *   node tools/partcraft-test/browser-fillet-second.mjs [--part2 | --part3 | --exact]
 */
import fs from 'node:fs';
import { startHarness, cliArgs } from './browser-harness.mjs';

const exact = process.argv.includes('--exact'), second = process.argv.includes('--part2'), third = process.argv.includes('--part3');   // three parts, so each fits a short run on a busy server
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact });
const { page, ok, pc, built, tool, shot, F } = h;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const stats = async () => { await built(); return pc(() => window.partcraft.regen.stats); };
const proj3 = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const clickEdge = async (at, shift) => { const [x, y] = await proj3(at); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(60); };
const pause = async () => { await built(); await page.waitForTimeout(250); };

try {
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const cube = P.newPart('Cube'), sk = S.newSketch();
  const ids = [[0, 0], [40, 0], [40, 40], [0, 40]].map(([x, y]) => S.addPoint(sk, x, y));
  ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % 4]));
  const sf = P.addFeature(cube, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(cube, 'extrude', { sketch: sf.id, depth: 40 });
  const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'Cube.partcraft.json'), text); if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]'); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500); };
  await open(P.toJSON(cube));
  const sel = page.locator('.pc-right select:has(option[value="conic"])');
  const rIn = page.locator('.pc-right [data-param-key$=".r"]');
  const d2In = page.locator('.pc-right input[data-fillet-d2]');
  const rhoIn = page.locator('.pc-right [data-param-key$=".rho"]');
  const fil = () => pc(() => { const f = window.partcraft.part.features.findLast((x) => x.type === 'fillet'); const r = window.partcraft.regen.results.get(f.id); return { f: JSON.parse(JSON.stringify(f)), status: r?.status, message: r?.message || '', warning: r?.warning || '' }; });
  /** From the built mesh: how far the round reaches from the old upright edge at `c`, along x and along z. */
  const measure = (c) => pc((c) => {
    const r = window.partcraft.regen, f = window.partcraft.part.features.findLast((x) => x.type === 'fillet');
    const fi = r.faces.findIndex((x) => x.name === f.id + '.blend:0'), pos = r.mesh.positions, idx = r.mesh.indices;
    let ax = 0, az = 0;
    for (let i = 0; i < idx.length / 3; i++) if (r.mesh.triFace[i] === fi) for (let q = 0; q < 3; q++) { const v = idx[i * 3 + q]; ax = Math.max(ax, Math.abs(pos[v * 3] - c[0])); az = Math.max(az, Math.abs(pos[v * 3 + 2] - c[1])); }
    return { ax, az, type: r.faces[fi]?.type };
  }, c);
  const eightThree = (m) => near(Math.max(m.ax, m.az), 8, 1e-3) && near(Math.min(m.ax, m.az), 3, 1e-3);
  const up = await pc(() => window.partcraft.regen.edges.filter((e) => e.type === 'line' && Math.abs(Math.abs(e.b[1] - e.a[1]) - 40) < 1e-6).map((e) => ({ at: e.at, faces: e.faces })));
  const e0 = up.find((e) => near(e.at[0], 0, 1e-4) && near(e.at[2], 0, 1e-4)), corner = [e0.at[0], e0.at[2]];

  if (exact) {
    console.log('\n== MW.1660 on Exact Solids');
    ok((await pc(() => window.partcraft.exact.state)) !== 'off', `Exact Solids is on (${await pc(() => window.partcraft.exact.state)})`);
    const made = JSON.parse(P.toJSON(cube));
    const part = P.readPart(made);
    P.addFeature(part, 'fillet', { edges: [{ faces: e0.faces, at: e0.at }], r: 8, d2: 3, section: 'conic', rho: 0.5 });
    await open(P.toJSON(part));
    const info = async () => pc(() => { const r = window.partcraft.regen, f = window.partcraft.part.features.findLast((x) => x.type === 'fillet'); return { kind: r.krn?.method || r.exact || r.kernel || null, faces: r.faces.map((x) => x.name), status: r.results.get(f.id)?.status, message: r.results.get(f.id)?.message || '', vol: r.stats.volume, blend: f.id + '.blend:0' }; });
    let i = await info();
    ok(i.status === 'ok' && i.faces.length === 7 && i.faces.includes(i.blend) && near(64000 - i.vol, 160, 0.5), `cube edge 8 / 3, Conic: ${i.faces.length} faces (one of them the round), ${(64000 - i.vol).toFixed(3)} mm³ off, exact build ${JSON.stringify(i.kind)} ${i.message}`);
    await shot('fs-x1-exact');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pc(() => window.partcraft.run('export-step'))]);
    const step = fs.readFileSync(await dl.path(), 'utf8');
    const curved = (step.match(/B_SPLINE_SURFACE\w*\s*\(|SURFACE_OF_LINEAR_EXTRUSION/g) || []).length, planes = (step.match(/=\s*PLANE\s*\(/g) || []).length, all = (step.match(/ADVANCED_FACE\s*\(/g) || []).length;
    ok(all === 7 && planes === 6 && curved >= 1, `exported STEP: ${all} faces, ${planes} planes, one spline face (not facets)`);
    fs.writeFileSync(out + '/fs-fillet.step', step);
    // opening it again in the app: browser-fillet-second-step.mjs (its own run, so each fits a short time limit)
  } else {
    console.log('\n== MW.1660: the Fillet panel, default solid');
    ok((await pc(() => window.partcraft.exact.state)) === 'off', 'on the default solid');
    if (!second && !third) {
    await clickEdge(e0.at, false);
    await tool('fillet'); await pause();
    await rIn.fill('8'); await rIn.press('Enter'); await pause();
    ok((await d2In.count()) === 1 && (await d2In.inputValue()) === '' && (await sel.inputValue()) === 'circular', 'the card has an empty Second distance box under Radius');
    await d2In.fill('3'); await d2In.press('Enter'); await pause();
    let fl = await fil(), m = await measure(corner);
    ok(fl.status === 'ok' && fl.f.d2 === 3 && fl.f.section === 'conic' && fl.f.rho === 0.5 && eightThree(m), `typing 3: Section moves to Conic 0.5; the round reaches ${m.ax.toFixed(3)} and ${m.az.toFixed(3)} mm`);
    ok((await sel.inputValue()) === 'conic' && (await sel.locator('option[value="circular"]').isDisabled()) && /circular arc cannot reach/.test(await page.textContent('[data-fillet-d2-circular]')), 'Circular is greyed and the line says why');
    await shot('fs-1-d2');
    const before = { ax: m.ax, az: m.az };
    await page.click('button[data-fillet-swap]'); await pause();
    let s = await measure(corner);
    ok(near(s.ax, before.az, 1e-3) && near(s.az, before.ax, 1e-3) && (await fil()).f.swap === true, `Swap sides exchanges them: ${s.ax.toFixed(3)} and ${s.az.toFixed(3)}`);
    await shot('fs-2-swapped');
    for (const [name, value, rho] of [['Conic 0.3', 'conic', '0.3'], ['Conic 0.7', 'conic', '0.7'], ['Curvature', 'curvature'], ['Tangent', 'tangent']]) {
      await sel.selectOption(value); await pause();
      if (rho) { await rhoIn.fill(rho); await rhoIn.press('Enter'); await pause(); }
      s = await measure(corner); fl = await fil();
      ok(fl.status === 'ok' && eightThree(s), `${name} keeps 8 and 3 (${s.ax.toFixed(3)}, ${s.az.toFixed(3)}) ${fl.message}`);
    }
    // undo and redo: the second distance, its switch to Conic included, is one step
    await open(P.toJSON(cube));
    await clickEdge(e0.at, false);
    await tool('fillet'); await pause();
    await rIn.fill('8'); await rIn.press('Enter'); await pause();
    await d2In.fill('3'); await d2In.press('Enter'); await pause();
    await page.click('.pc-tools [data-cmd="undo"]'); await pause();
    fl = await fil();
    ok(fl.f.d2 === undefined && fl.f.section === undefined, 'one Undo takes away the second distance and the move to Conic');
    await page.click('.pc-tools [data-cmd="redo"]'); await pause();
    fl = await fil();
    ok(fl.f.d2 === 3 && fl.f.section === 'conic', 'one Redo brings both back');
    } else if (second) {
    await clickEdge(e0.at, false);
    await tool('fillet'); await pause();
    await rIn.fill('8'); await rIn.press('Enter'); await pause();
    await d2In.fill('3'); await d2In.press('Enter'); await pause();
    let fl = await fil(), s;
    await page.click(`.pc-tree [data-id="${fl.f.id}"]`); await page.waitForTimeout(200);
    const vol = (await stats()).volume;
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.pc-tools [data-cmd="save"]')]);
    const saved = fs.readFileSync(await dl.path(), 'utf8');
    await h.open();
    await open(saved);
    fl = await fil();
    await page.click('#pc-tab-props');
    await page.click(`.pc-tree [data-id="${fl.f.id}"]`); await page.waitForTimeout(200);
    ok(fl.f.d2 === 3 && near((await stats()).volume, vol, 1e-6) && (await d2In.inputValue()) === '3', 'saved and reloaded: the same body, the box reads 3');
    // a parameter drives it: =back typed in the box
    const withVar = JSON.parse(saved);
    withVar.params = { vars: [{ name: 'back', expr: '2' }], links: [] };
    await open(JSON.stringify(withVar));
    await page.click(`.pc-tree [data-id="${fl.f.id}"]`); await page.waitForTimeout(200);
    await d2In.fill('=back'); await d2In.press('Enter'); await pause(); await page.waitForTimeout(400);
    s = await measure(corner);
    const linked = await pc((id) => (window.partcraft.part.params?.links || []).some((l) => l.target === id + '.d2' && l.expr === 'back'), fl.f.id);
    ok(linked && (await fil()).status === 'ok' && near(Math.min(s.ax, s.az), 2, 1e-3) && near(Math.max(s.ax, s.az), 8, 1e-3), `a parameter drives the second distance: ${s.ax.toFixed(3)}, ${s.az.toFixed(3)}`);
    } else {
    let fl, s;
    // three edges at a corner
    await open(P.toJSON(cube));
    const v0 = (await stats()).volume;
    const three = await pc(() => {
      const r = window.partcraft.regen, cam = window.partcraft.view.camera.position;
      const ends = r.edges.filter((e) => e.type === 'line').flatMap((e) => [e.a, e.b]);
      const p = ends.reduce((b, q) => (q[0] * cam.x + q[1] * cam.y + q[2] * cam.z > b[0] * cam.x + b[1] * cam.y + b[2] * cam.z ? q : b));
      return r.edges.filter((e) => e.type === 'line' && [e.a, e.b].some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-6)).map((e) => e.at);
    });
    for (let i = 0; i < three.length; i++) await clickEdge(three[i], i > 0);
    await tool('fillet'); await pause();
    await rIn.fill('8'); await rIn.press('Enter'); await pause();
    await d2In.fill('3'); await d2In.press('Enter'); await pause();
    fl = await fil();
    const said = await h.statusText(), panel = await page.textContent('.pc-right');
    ok(three.length === 3 && fl.f.edges.length === 3 && fl.status === 'ok' && /mitered/.test(fl.warning) && /mitered/.test(panel + said) && (await stats()).volume < v0, `three edges at a corner, 8 / 3: built and mitred, the notice shown: "${fl.warning}"`);
    await shot('fs-3-corner');
    await d2In.fill(''); await d2In.press('Enter'); await pause();
    fl = await fil();
    ok(fl.f.d2 === undefined && fl.f.section === 'conic' && fl.status === 'ok' && /mitered/.test(fl.warning) && (await stats()).volume < v0, `the same corner, one size, Conic: built and mitered, the notice shown`);
    // a cylinder's rim
    const cyl = P.newPart('Cyl'), sk2 = S.newSketch(), cp = S.addPoint(sk2, 0, 0);
    S.addCircle(sk2, cp, 20);
    const s2 = P.addFeature(cyl, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 });
    P.addFeature(cyl, 'extrude', { sketch: s2.id, depth: 20 });
    await open(P.toJSON(cyl));
    const rim = await pc(() => { const r = window.partcraft.regen, cam = window.partcraft.view.camera.position; const e = r.edges.find((x) => x.type === 'circle' && x.at[1] > 10); const pos = r.mesh.positions; let best = e.at, bd = -1e18; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - 20) < 1e-3 && Math.abs(Math.hypot(pos[i], pos[i + 2]) - 20) < 1e-2) { const d = pos[i] * cam.x + pos[i + 2] * cam.z; if (d > bd) { bd = d; best = [pos[i], pos[i + 1], pos[i + 2]]; } } return best; });
    await clickEdge(rim, false);
    await tool('fillet'); await pause();
    await rIn.fill('6'); await rIn.press('Enter'); await pause();
    await d2In.fill('2'); await d2In.press('Enter'); await pause();
    const onRim = () => pc(() => {
      const r = window.partcraft.regen, f = window.partcraft.part.features.findLast((x) => x.type === 'fillet'), fi = r.faces.findIndex((x) => x.name === f.id + '.blend:0'), pos = r.mesh.positions, idx = r.mesh.indices;
      let inner = 99, lo = 99, hi = -99;
      for (let i = 0; i < idx.length / 3; i++) if (r.mesh.triFace[i] === fi) for (let q = 0; q < 3; q++) { const v = idx[i * 3 + q]; inner = Math.min(inner, Math.hypot(pos[v * 3], pos[v * 3 + 2])); lo = Math.min(lo, pos[v * 3 + 1]); hi = Math.max(hi, pos[v * 3 + 1]); }
      return { cap: 20 - inner, wall: hi - lo };
    });
    let q = await onRim(); fl = await fil();
    ok(fl.status === 'ok' && near(q.cap, 6, 0.02) && near(q.wall, 2, 1e-3), `a cylinder's rim: ${q.cap.toFixed(3)} mm in on the cap, ${q.wall.toFixed(3)} mm down the wall ${fl.message}`);
    await shot('fs-4-rim');
    await page.click('button[data-fillet-swap]'); await pause();
    q = await onRim();
    ok(near(q.cap, 2, 0.02) && near(q.wall, 6, 1e-3), `rim swapped: ${q.cap.toFixed(3)} on the cap, ${q.wall.toFixed(3)} down the wall`);
    // the box emptied: one size again
    await d2In.fill(''); await d2In.press('Enter'); await pause();
    fl = await fil();
    ok(fl.f.d2 === undefined && fl.f.swap === undefined && fl.status === 'ok', 'emptying the box goes back to one size');
    }
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
