#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts
/**
 * browser-form-weight.mjs — MW.1632 in /lab/partcraft, by real clicks (MW_PART=1|2 = half of it): a box cage, one corner picked, Point weight 4 (the
 * smooth sheet bulges there), 0.25 (flattens), 1 (the start shape), 20 refused, all points 3 (no change), Undo and Redo,
 * a loop cut, mirror and subdivide keeping the weight, the study saved and opened again, Finish as an exact body.
 *   node tools/partcraft-test/browser-form-weight.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, shot } = h;
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const cageNow = () => pc(() => window.partcraft.part.studies?.form?.cage || null);
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const camDir = () => pc(() => { const { view, host } = window.partcraft; const d = new host.THREE.Vector3(); view.camera.getWorldDirection(d); return [d.x, d.y, d.z]; });
  const said = () => h.statusText();
  const panel = () => page.textContent('#main');
  const clickAt = async (p, shift = false) => { const [x, y] = await screen(p); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(150); };
  const open = (text, name) => pc(([x, n]) => window.partcraft.openText(x, n + '.partcraft.json'), [text, name]);
  const empty = (n) => JSON.stringify({ format: 'partcraft', version: 3, name: n, units: 'mm', resolution: 64, seq: 9, rollback: null, features: [] });
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** How far the drawn smooth sheet reaches toward the direction of point p. */
  const reach = (p) => pc((p) => { const g = window.partcraft.view.overlays.get('form-surface').geometry.getAttribute('position'); const L = Math.hypot(...p); let best = -Infinity; for (let i = 0; i < g.count; i++) best = Math.max(best, (g.getX(i) * p[0] + g.getY(i) * p[1] + g.getZ(i) * p[2]) / L); return best; }, p);
  const colorOf = (i) => pc((i) => { const c = window.partcraft.view.overlays.get('form-verts').geometry.getAttribute('color'); return [c.getX(i), c.getY(i), c.getZ(i)].map((x) => x.toFixed(3)).join(); }, i);
  const at = (cage, p) => cage.verts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-6);
  const weightAt = (cage, p) => (cage.weights || []).find((x) => x[0] === at(cage, p))?.[1] ?? 1;
  const field = () => page.inputValue('[data-point-weight]');
  const setWeight = async (w) => { await page.fill('[data-point-weight]', String(w)); await page.click('[data-set-weight]'); await page.waitForTimeout(300); };
  const pickPoint = async (p) => { await page.keyboard.press('Escape'); await clickAt(p); };

  console.log('\n== form: weights on cage points (MW.1632)');
  await choose('design');
  await open(empty('WeightTest'), 'WeightTest');
  await pc(() => window.partcraft.exactReady());
  await choose('form');
  await page.click('[data-prim="box"]');
  await page.waitForSelector('[data-point-weight]');
  await page.click('[data-gizmo="translate"]');
  await page.selectOption('[data-display]', 'smooth');
  await pc(() => window.partcraft.view.fit());
  await page.waitForTimeout(400);
  const c0 = await cageNow();
  ok(!('weights' in c0) && await field() === '1', `box cage ${c0.verts.length} points, Point weight 1`);
  const d = await camDir();
  const half = Math.max(...c0.verts.map((p) => p[0]));
  const corner = c0.verts.filter((p) => p.every((x) => Math.abs(Math.abs(x) - half) < 1e-9)).sort((a, b) => dot(a, d) - dot(b, d))[0];
  // MW_PART=1 or 2 runs half of the checks (for a loaded server with a time limit); unset runs all
  if (process.env.MW_PART !== '2') {
  await pickPoint(corner);
  ok(/1 (vertex|point|corner)/i.test(await panel()), 'one corner point picked');
  const r0 = await reach(corner);
  await setWeight(4);
  const c4 = await cageNow();
  const r4 = await reach(corner);
  ok(c4.version === 4 && weightAt(c4, corner) === 4 && c4.weights.length === 1, `Set 4: weights ${JSON.stringify(c4.weights)}, cage version ${c4.version}: ${await said()}`);
  ok(r4 > r0 + 3, `the smooth sheet bulges toward the corner: reach ${r0.toFixed(2)} → ${r4.toFixed(2)}`);
  ok(await field() === '4', 'the field shows the picked point’s weight (4)');
  await shot('weight-4');
  const v4 = at(c4, corner), ink = await colorOf((v4 + 1) % c4.verts.length);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const col = await colorOf(v4);
  ok(col !== ink, `the weighted point has its own colour (${col} against ${ink})`);
  await shot('weight-4-unpicked');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  ok(JSON.stringify(await cageNow()) === JSON.stringify(c0), 'Undo gives the start cage');
  await page.keyboard.press('Control+y'); await page.waitForTimeout(300);
  ok(JSON.stringify(await cageNow()) === JSON.stringify(c4), 'Redo puts the weight back');

  await pickPoint(corner);
  await setWeight(0.25);
  const rq = await reach(corner);
  ok(weightAt(await cageNow(), corner) === 0.25 && rq < r0 - 3, `0.25 flattens there: reach ${rq.toFixed(2)} (start ${r0.toFixed(2)})`);
  await shot('weight-quarter');
  await setWeight(20);
  const t20 = await said();
  ok(weightAt(await cageNow(), corner) === 0.25 && /A point weight runs from 0\.1 to 10/.test(t20), 'weight 20 is refused in words: ' + t20);
  await setWeight(1);
  const back = await cageNow();
  ok(JSON.stringify(back) === JSON.stringify(c0) && Math.abs(await reach(corner) - r0) < 1e-6, '1: exactly the start shape');
  await page.keyboard.press('Escape');
  await setWeight(2);
  ok(/Pick at least one cage point/.test(await said()) && JSON.stringify(await cageNow()) === JSON.stringify(c0), 'Set with no point picked says so');

  // every point at 3: two views from opposite sides reach all the points
  const turnRound = () => pc(() => { const { view } = window.partcraft; const c = view.camera, t = view.controls?.target || view.target; c.position.sub(t).negate().add(t); c.lookAt(t); view.controls?.update?.(); view.requestRender?.(); view.render?.(); c.updateMatrixWorld(); });
  const count = () => pc(() => { const dt = [...document.querySelectorAll('dl.pc-dl dt')].find((x) => x.textContent === 'Picked'); const m = /(\d+)/.exec(dt?.nextElementSibling?.textContent || ''); return m ? Number(m[1]) : 0; });
  const done = new Set();
  await page.keyboard.press('Escape');
  // a third view, turned 37° about Y: in the first two, two points lie exactly behind each other
  const turnAside = () => pc(() => { const { view } = window.partcraft; const c = view.camera, t = view.controls?.target || view.target; const p = c.position.clone().sub(t), a = 0.65; p.set(p.x * Math.cos(a) + p.z * Math.sin(a), p.y * 0.7, -p.x * Math.sin(a) + p.z * Math.cos(a)); c.position.copy(p.add(t)); c.lookAt(t); view.controls?.update?.(); view.requestRender?.(); view.render?.(); c.updateMatrixWorld(); });
  for (let view = 0; view < 3; view++) {
    for (let i = 0; i < c0.verts.length; i++) {
      if (done.has(i)) continue;
      const before = await count();
      await clickAt(c0.verts[i], done.size > 0);
      const after = await count();
      if (after === before + 1) done.add(i);
      else if (after < before) await clickAt(c0.verts[i], true);
    }
    if (done.size === c0.verts.length) break;
    await (view ? turnAside() : turnRound()); await page.waitForTimeout(400);
  }
  ok(done.size === c0.verts.length && await count() === c0.verts.length, `all ${c0.verts.length} points picked (${done.size})`);
  await setWeight(3);
  const c3 = await cageNow();
  const r3 = await reach(corner);
  ok(c3.weights.length === c0.verts.length && Math.abs(r3 - r0) < 1e-4, `all points at 3: no change (reach ${r3.toFixed(4)} against ${r0.toFixed(4)})`);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  await pc(() => window.partcraft.view.fit()); await page.waitForTimeout(300);

  }
  if (process.env.MW_PART === '1') return;
  // weight 4 again, then a loop next to the point, mirror, subdivide
  await pickPoint(corner);
  await setWeight(4);
  const w4 = await cageNow();
  await page.keyboard.press('Escape');
  const vc = at(w4, corner);
  const nbs = [];
  for (const f of w4.faces) f.forEach((v, k) => { const n = f[(k + 1) % f.length]; if (v === vc) nbs.push(n); if (n === vc) nbs.push(v); });
  const mid = (a, b) => [0, 1, 2].map((i) => (a[i] + b[i]) / 2);
  let edgePicked = false;
  for (const n of [...new Set(nbs)]) { await page.keyboard.press('Escape'); await clickAt(mid(corner, w4.verts[n])); if (/1 edge/.test(await panel())) { edgePicked = true; break; } }
  ok(edgePicked, 'an edge at the point is picked');
  await page.click('[data-form-act="loop"]'); await page.waitForSelector('[data-loop-cut]');
  await page.click('[data-loop-cut]'); await page.waitForTimeout(300);
  const lc = await cageNow();
  ok(lc.faces.length > w4.faces.length && weightAt(lc, corner) === 4 && lc.weights.some(([, w]) => w === 2.5), `loop cut next to the point: weight stays, new points ${JSON.stringify(lc.weights)}`);
  await pickPoint(corner);
  ok(await field() === '4', 'the field shows 4 after the loop cut');
  await shot('weight-loop');

  await page.keyboard.press('Escape');
  const sign = Math.sign(corner[0]);
  await page.selectOption('[data-sym]', 'x'); await page.waitForTimeout(400);
  let mc = await cageNow();
  if (at(mc, corner) < 0 || weightAt(mc, corner) !== 4) console.log('  note mirrored from the other side', sign);
  const kept = weightAt(mc, corner) === 4 ? corner : [-corner[0], corner[1], corner[2]];
  const other = [-kept[0], kept[1], kept[2]];
  ok(mc.sym?.axis === 'x' && weightAt(mc, kept) === 4 && weightAt(mc, other) === 4, `mirror on: the point and its image carry 4 (${await said()})`);
  await pickPoint(corner);
  ok(await field() === String(weightAt(mc, corner)), `after mirror the field shows ${await field()} on the point`);
  await shot('weight-mirror');

  await page.keyboard.press('Escape');
  const vm = at(mc, corner);
  const cen = (cg, f) => [0, 1, 2].map((i) => f.reduce((s, v) => s + cg.verts[v][i], 0) / f.length);
  const dn = await camDir();
  const around = mc.faces.filter((f) => f.includes(vm)).map((f) => cen(mc, f)).sort((a, b) => dot(a, dn) - dot(b, dn));
  let facePicked = false;
  for (const p of around) { await page.keyboard.press('Escape'); await clickAt(p); if (/1 face/.test(await panel())) { facePicked = true; break; } }
  ok(facePicked, 'a face at the point is picked');
  await page.click('[data-form-act="subdivide"]'); await page.waitForTimeout(300);
  const sd = await cageNow();
  ok(sd.faces.length > mc.faces.length && weightAt(sd, corner) === weightAt(mc, corner), `subdivide: the weight is still on the point (${weightAt(sd, corner)})`);
  await pickPoint(corner);
  ok(await field() === String(weightAt(mc, corner)), 'and the field shows it');
  await shot('weight-subdivide');

  // save and open again with the study open
  await page.keyboard.press('Escape');
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  ok(JSON.parse(saved).version === await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).VERSION) && JSON.parse(saved).studies.form.cage.weights.length === sd.weights.length, `the file with the open study says version ${JSON.parse(saved).version} and holds the weights`);
  await choose('design');
  await open(empty('Other'), 'Other');
  await open(saved, 'WeightSaved');
  await choose('form');
  await page.waitForSelector('[data-point-weight]');
  const re = await cageNow();
  ok(JSON.stringify(re) === JSON.stringify(sd), 'saved and opened again: the weights are kept');
  await pc(() => window.partcraft.view.fit()); await page.waitForTimeout(400);
  await pickPoint(corner);
  ok(await field() === String(weightAt(sd, corner)), `the reopened point shows ${await field()}`);
  await shot('weight-reopened');

  // finish into the part: the exact body (rational patches)
  await page.keyboard.press('Escape');
  await page.click('[data-form-act="finish"]');
  await page.waitForFunction(() => window.partcraft.part.features.some((f) => f.type === 'form'));
  await h.built();
  const res = await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'form'); const r = window.partcraft.host.regen.results.get(f.id); return { status: r?.status, message: r?.message || '', n: f.cage.weights?.length, vol: r?.form?.volume, valid: r?.form?.valid }; });
  ok(res.status === 'ok' && res.n === sd.weights.length, `Finish: the weighted cage becomes a form feature (${res.status} ${res.message} volume ${res.vol} valid ${res.valid})`);
  await shot('weight-finished');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); h.ok(h.problems.length === 0, 'weight: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : '')); } catch (err) { await h.failed(err); }
  await h.finish();
}
