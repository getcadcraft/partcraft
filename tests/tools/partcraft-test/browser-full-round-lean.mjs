#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-full-round-lean.mjs — MW.1372: Full round between faces that are not parallel and on the rim of a tube, on the page as
 * it ships: the Full round tick, a click on the face, the worked-out radius in the panel, undo, save and reopen, a changed
 * draft, the refusals, and a part with the Exact Solids add-on on.
 *   node tools/partcraft-test/browser-full-round-lean.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const sketched = (plane, draw, extrude) => { const part = P.newPart('Full'), sk = S.newSketch(); draw(sk); const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: plane }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: f.id, ...extrude }); return part; };
const lines = (pts) => (sk) => pts.forEach((a, i) => S.addLine(sk, a, pts[(i + 1) % pts.length]));
const d = 15 * Math.tan(3 * Math.PI / 180);
const draftRib = sketched('front', lines([[0, 0], [60, 0], [60, 5], [32 + d, 5], [32, 20], [28, 20], [28 - d, 5], [0, 5]]), { depth: 30 });
const wedge = (w0, w1) => sketched('top', lines([[-w0 / 2, 0], [w0 / 2, 0], [w1 / 2, 40], [-w1 / 2, 40]]), { depth: 10 });
const tube = sketched('top', (sk) => { S.addCircle(sk, [0, 0], 10); S.addCircle(sk, [0, 0], 8); }, { depth: 20 });

async function run(exact) {
  const h = await startHarness({ state, out, exact: false });
  const { page, ok, pc, built, tool, shot } = h;
  try {
    if (exact) {   // the Exact Solids add-on, switched on as the Add-ons panel does, then the page loaded again
      await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
      await h.open();
    }
    const proj = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
    const open = async (part) => { await pc((t) => window.partcraft.openText(t, 'Full.partcraft.json'), JSON.stringify(part)); await built(); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(250); };
    const lastF = () => pc(() => { const f = window.partcraft.part.features.at(-1); return { f: JSON.parse(JSON.stringify(f)), r: window.partcraft.regen.results.get(f.id), v: window.partcraft.regen.stats.volume, types: window.partcraft.regen.faces.map((x) => x.type) }; });
    const closed = () => pc(() => { const m = window.partcraft.regen.mesh, cnt = new Map(); for (let t = 0; t < m.indices.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.indices[t + k], b = m.indices[t + (k + 1) % 3], e = a < b ? a * 4294967296 + b : b * 4294967296 + a; cnt.set(e, (cnt.get(e) || 0) + 1); } return [...cnt.values()].every((c) => c === 2); });
    const panel = async () => { const id = (await lastF()).f.id; await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(150); return page.textContent('.pc-right'); };
    /** Tick Full round, click the face at `at` (on screen), Done. */
    const full = async (at) => {
      await tool('fillet'); await page.waitForFunction(() => window.partcraft.mode === 'pick');
      await page.getByRole('checkbox', { name: /Full round/ }).check(); await built();
      const [x, y] = await proj(at); await page.mouse.click(x, y); await built(); await page.waitForTimeout(80);
      await tool('pick-done'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built();
      return lastF();
    };

    console.log(`\n== Full round, leaning faces and tube rims (${exact ? 'Exact Solids on' : 'mesh kernel'})`);
    await open(draftRib);
    const v0 = (await pc(() => window.partcraft.regen.stats.volume));
    let lf = await full([30, 20, 15]);
    const R = 2 * Math.tan(93 / 2 * Math.PI / 180);
    ok(lf.f.full?.length === 1 && lf.r.status === 'ok' && near(lf.r.radii[0].r, R, 1e-4), `draft rib: R${lf.r.radii?.[0]?.r} (${R.toFixed(5)}) ${lf.r.message || ''}`);
    ok(lf.types.includes('cylinder') && lf.v < v0 && (await closed()), `a cylinder face, closed solid, ${v0.toFixed(2)} → ${lf.v.toFixed(2)}`);
    let text = await panel();
    ok(/2\.108/.test(text) && /cylinder when they lean/.test(text), 'the panel shows the radius 2.108 and the new note');
    await shot(`frl-1-draft-rib${exact ? '-exact' : ''}`);
    if (exact) {
      await page.waitForTimeout(600);
      const said = await h.statusText();
      ok(/mesh kernel/.test(said), `Exact Solids on: the part rebuilds, and says the mesh kernel made it: "${said}"`);
      return;
    }
    await page.click('.pc-tools [data-cmd="undo"]'); await built();
    ok((await lastF()).f.full?.length === 0, 'undo takes the face away');
    await page.click('.pc-tools [data-cmd="redo"]'); await built();
    ok((await lastF()).f.full?.length === 1, 'redo brings it back');
    const saved = await pc(() => JSON.stringify(window.partcraft.part));
    const d6 = 15 * Math.tan(6 * Math.PI / 180), changed = JSON.parse(saved);
    for (const e of changed.features.find((f) => f.type === 'sketch').sketch.entities) if (e.type === 'point' && Math.abs(e.y - 5) < 1e-6 && e.x > 25 && e.x < 35) e.x = e.x > 30 ? 32 + d6 : 28 - d6;
    await pc((t) => window.partcraft.openText(t, 'Full.partcraft.json'), saved); await built();
    lf = await lastF();
    ok(lf.r.status === 'ok' && near(lf.r.radii[0].r, R, 1e-4), 'saved and reopened: the round is there');
    await pc((t) => window.partcraft.openText(t, 'Full.partcraft.json'), JSON.stringify(changed)); await built();
    lf = await lastF();
    ok(lf.r.status === 'ok' && near(lf.r.radii[0].r, 2 * Math.tan(48 * Math.PI / 180), 1e-4), `draft 3° → 6°: the round follows, R${lf.r.radii?.[0]?.r}`);

    await open(wedge(6, 2));
    lf = await full([0, 10, -20]);
    ok(lf.r.status === 'ok' && lf.types.includes('cone') && (await closed()), `wedge 6 → 2: a cone face (${lf.r.status} ${lf.r.message || ''}) ${JSON.stringify(lf.r.radii)}`);
    text = await panel();
    ok(/1(\.\d+)? to 3(\.\d+)?/.test(text), `the panel shows the radius at each end: ${(text.match(/[\d.]+ to [\d.]+/) || [""])[0]}`);
    await shot('frl-2-wedge');

    await open(wedge(6, 0.05));
    lf = await full([0, 10, -10]);
    ok(lf.r.status === 'error' && /runs to a point/.test(lf.r.message), `a strip that ends in a point is refused: "${lf.r.message}"`);
    await shot('frl-3-point');

    await open(tube);
    const tv = await pc(() => window.partcraft.regen.stats.volume);
    lf = await full([9, 20, 0]);
    const lost = (2 - Math.PI / 2) * 2 * Math.PI * 9;
    ok(lf.r.status === 'ok' && lf.types.includes('torus') && near(lf.r.radii[0].r, 1, 1e-6) && near(tv - lf.v, lost, 0.03 * lost) && (await closed()), `tube 20/16: a torus r 1, ${(tv - lf.v).toFixed(3)} removed (analytic ${lost.toFixed(3)}) ${lf.r.message || ''}`);
    await shot('frl-4-tube');

    // a slot down from the rim on one side
    const slotted = JSON.parse(JSON.stringify(tube));
    {
      const part = P.readPart(P.toJSON(tube)), sk = S.newSketch();
      lines([[-2, 12], [2, 12], [2, 25], [-2, 25]])(sk);
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(part, 'extrude', { sketch: s.id, depth: 15, op: 'cut' });
      Object.assign(slotted, JSON.parse(P.toJSON(part)));
    }
    await open(slotted);
    const sv = await pc(() => window.partcraft.regen.stats.volume);
    lf = await full([-9, 20, 0]);
    ok(lf.r.status === 'ok' && lf.types.includes('torus') && sv - lf.v > 0.85 * lost && sv - lf.v < 0.96 * lost && (await closed()), `slotted tube: rounded between the slot faces, ${(sv - lf.v).toFixed(3)} of ${lost.toFixed(3)} removed ${lf.r.message || ''}`);
    await shot('frl-5-slotted');
    ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
  } catch (err) { await h.failed(err); }
  finally { await h.finish(); }
}

await run(process.argv.includes("--exact"));
