#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cone-thread.mjs — 0.17 MW.1173 on /lab/partcraft: a thread on a tapered hole and a turned tapered shaft (picked by
 * clicking), a tapered tapped hole, the refusals, Save and reopen, Exact Solids on; and an inch hole's "Clearance from".
 *   node tools/partcraft-test/browser-cone-thread.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot } = h;
const limited = [];
page.on('response', (r) => { if (r.status() === 429) limited.push(new URL(r.url()).pathname); });
const proj3 = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const info = (id) => pc((id) => { const p = window.partcraft, th = p.regen.threads.get(id), r = p.regen.results.get(id), f = p.part.features.find((x) => x.id === id); return { st: r?.status, msg: r?.warning || r?.message || r?.error || '', callout: th?.callout, rec: th?.list?.[0], vol: p.regen.stats.volume, bodies: p.regen.stats.bodies, f, exact: !!p.regen.exact }; }, id);
const near = (a, b, t) => Math.abs(a - b) <= t;
const tan5 = Math.tan(5 * Math.PI / 180);
/** The smallest and largest distance from the y axis where the mesh crosses the height y (within r < 9 mm). */
const radii = (y) => pc((y) => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices;
  let lo = Infinity, hi = 0;
  for (let t = 0; t < I.length; t += 3) {
    const q = [0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]);
    for (let k = 0; k < 3; k++) {
      const A = q[k], B = q[(k + 1) % 3];
      if ((A[1] < y) === (B[1] < y)) continue;
      const f = (y - A[1]) / (B[1] - A[1]), r = Math.hypot(A[0] + f * (B[0] - A[0]), A[2] + f * (B[2] - A[2]));
      if (r < 9) { lo = Math.min(lo, r); hi = Math.max(hi, r); }
    }
  }
  return [lo, hi];
}, y);

try {
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const block = (props) => {
    const p = P.newPart('Block'), r = S.newSketch(); S.addRect(r, [-20, -20], [20, 20]);
    const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: r });
    const ex = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 30 });
    const pts = S.newSketch(); S.addPoint(pts, 0, 0);
    const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: pts });
    const hole = P.addFeature(p, 'hole', { sketch: s2.id, through: false, depth: 20, ...props });
    return { p, hole };
  };
  const shaftPart = () => {
    const p = P.newPart('Shaft'), sk = S.newSketch(), H = 25, pts = [[0, 0], [5, 0], [5 + H * tan5, H], [0, H]];
    pts.forEach((q, i) => S.addLine(sk, q, pts[(i + 1) % pts.length]));
    const s = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(p, 'revolve', { sketch: s.id, op: 'add', axis: { kind: 'world', axis: 'y' }, angle: 360 });
    return p;
  };
  const openPart = async (p, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [typeof p === 'string' ? p : JSON.stringify(p), name]); await built(); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); };
  const select = async (id) => { await pc((id) => window.partcraft.selectFeature(id), id); await built(); };
  async function threadOn(point) {
    await page.keyboard.press('Escape');
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="thread"]'); await built();
    await page.waitForFunction(() => window.partcraft.mode === 'pick');
    const pt = await proj3(point);
    await page.mouse.click(pt[0], pt[1]); await built();
    await h.tool('pick-done'); await built();
    return pc(() => window.partcraft.part.features.at(-1));
  }
  const modeled = async (on) => { const c = page.locator('.pc-right').getByRole('checkbox', { name: /Modeled/ }); if (on) await c.check(); else await c.uncheck(); await built(); };
  const version = () => pc(() => { const p = window.partcraft; return JSON.parse(p.P.toJSON(p.part)).version; });

  console.log('\n== 1. a tapered simple hole takes a thread');
  const one = block({ kind: 'simple', d: 10, taper: 5 });
  await openPart(one.p, 'Tapered.partcraft.json');
  const r = 4.74 * Math.SQRT1_2;
  let f = await threadOn([-r, 27, -r]);
  ok(f.type === 'thread' && f.faces.length === 1 && /wall/.test(f.faces[0].name), 'More › Thread and a click on the cone wall adds the thread: ' + f.faces[0]?.name);
  let i = await info(f.id);
  ok(i.st === 'ok' && i.f.cone === true && near(i.rec.taper, -tan5, 1e-6), `accepted: "${i.callout}", leans ${i.rec?.taper} ${i.msg}`);
  await modeled(true);
  i = await info(f.id);
  const a = await radii(27), b = await radii(15);
  ok(i.st === 'ok' && i.bodies === 1 && near(a[0] - b[0], 12 * tan5, 0.08) && near(a[1] - b[1], 12 * tan5, 0.08), `modeled: crests and roots lean 5° (at 3 and 15 deep: ${a.map((x) => x.toFixed(3))} / ${b.map((x) => x.toFixed(3))})`);
  ok(near(a[1] - a[0], b[1] - b[0], 0.06) && a[1] - a[0] > 0.4, `the same thread depth at both: ${(a[1] - a[0]).toFixed(3)} and ${(b[1] - b[0]).toFixed(3)} mm`);
  await shot('mw1173-1-hole');
  const saved = await pc(() => { const p = window.partcraft; return p.P.toJSON(p.part); }), vol = i.vol;
  ok(JSON.parse(saved).version === 183, 'the file says version ' + JSON.parse(saved).version);
  await openPart(shaftPart(), 'Shaft.partcraft.json');
  ok(await version() < 183, 'a shaft without a thread asks for no newer version');

  console.log('\n== 2. the turned tapered shaft takes the same thread');
  const rr = (5 + 10 * tan5) * Math.SQRT1_2;
  const g = await threadOn([rr, 10, rr]);
  i = await info(g.id);
  ok(g.type === 'thread' && i.st === 'ok' && /M10/.test(i.callout) && near(i.rec.taper, tan5, 1e-6), `"${i.callout}" leans ${i.rec?.taper} ${i.msg}`);
  const plain = i.vol;
  await modeled(true);
  i = await info(g.id);
  ok(i.st === 'ok' && i.bodies === 1 && i.vol < plain - 20, `modeled: ${(plain - i.vol).toFixed(1)} mm³ cut away`);
  await shot('mw1173-2-shaft');

  console.log('\n== save and reopen');
  await openPart(saved, 'Tapered.partcraft.json');
  i = await info(f.id);
  ok(i.st === 'ok' && near(i.vol, vol, 1e-6) && i.f.cone === true, 'the same part after reopening');

  console.log('\n== 3. a tapered tapped hole');
  const tap = block({ kind: 'tapped', size: 'M10', d: 10, csinkD: 20, csinkAngle: 90 });
  await openPart(tap.p, 'Tapped.partcraft.json');
  await select(tap.hole.id);
  const taper = page.locator('.pc-right').locator('xpath=.//*[normalize-space(text())="Taper angle (°)"]/following::input[1]');
  ok(await taper.count() === 1 && await taper.inputValue() === '0', 'Tapped shows Taper angle, 0 by default');
  await taper.fill('5'); await taper.press('Enter'); await built();
  i = await info(tap.hole.id);
  ok(i.st === 'ok' && near(i.rec.taper, -tan5, 1e-6) && i.callout.split('taper 5° a side').length === 2, `drawn thread leans; callout: "${i.callout}" ${i.msg}`);
  await shot('mw1173-3-tapped-drawn');
  await h.tool('drawing'); await page.waitForTimeout(600);
  const sheet = (await page.locator('.pc-stage, [data-sheet], svg').allTextContents()).join(' ');
  ok(sheet.includes('taper 5° a side'), 'the drawing carries the callout with the taper');
  await shot('mw1173-4-drawing');
  await h.tool('dr-back'); await built();
  await select(tap.hole.id); await modeled(true);
  i = await info(tap.hole.id);
  const c = await radii(27), e = await radii(15);
  ok(i.st === 'ok' && i.bodies === 1 && near(c[0] - e[0], 12 * tan5, 0.08) && near(c[1] - e[1], 12 * tan5, 0.08), `modeled: the tap drill and thread lean (${c.map((x) => x.toFixed(3))} / ${e.map((x) => x.toFixed(3))})`);
  await taper.fill('-20'); await taper.press('Enter'); await built();
  i = await info(tap.hole.id);
  ok(i.st !== 'ok' && /use a straight thread/.test(i.msg), '4. 20° is refused: ' + i.msg);

  console.log('\n== 4. refusals on a Thread');
  const steep = block({ kind: 'simple', d: 10, taper: 16, depth: 10 });
  await openPart(steep.p, 'Steep.partcraft.json');
  const sr = (5 - 2 * Math.tan(16 * Math.PI / 180)) * Math.SQRT1_2;
  f = await threadOn([-sr, 28, -sr]);
  i = await info(f.id);
  const panel = await page.locator('body').innerText();
  ok(i.st !== 'ok' && /use a straight thread/.test(i.msg) && panel.includes('use a straight thread'), 'a 16° cone is refused in words: ' + i.msg);

  console.log('\n== 7-10. clearance from the inch standard');
  const inch = block({ kind: 'simple', d: 6, depth: 10 });
  await openPart(inch.p, 'Inch.partcraft.json');
  await select(inch.hole.id);
  const screw = page.locator('.pc-right [data-hole-screw]'), from = page.locator('.pc-right [data-hole-clear-from]'), fit = page.locator('.pc-right [data-hole-fit]');
  const d = async () => (await info(inch.hole.id)).f.d;
  const pick = async (l, v) => { await l.selectOption(v); await built(); };
  await pick(screw, '1/4');
  ok(await from.inputValue() === 'table' && near(await d(), 7.1374, 1e-6), 'Screw size 1/4: Clearance from = Inch standard table, normal 7.137: ' + await d());
  await pick(fit, 'close'); const cl = await d(); await pick(fit, 'loose'); const lo = await d();
  ok(near(cl, 6.7564, 1e-6) && near(lo, 7.5438, 1e-6), `close ${cl}, loose ${lo}`);
  await pick(fit, 'normal'); await pick(from, 'rule');
  ok(near(await d(), 6.35 + 25.4 / 64, 1e-3) && (await info(inch.hole.id)).f.clearFrom === undefined, 'Our rule: ' + await d());
  await pick(from, 'table');
  await shot('mw1173-5-clearance');
  await h.tool('drawing'); await page.waitForTimeout(600);
  await page.locator('.pc-right').locator('xpath=.//*[normalize-space(text())="Hole table"]/following::select[1]').first().selectOption('top'); await page.waitForTimeout(600);
  const sheet2 = (await page.locator('.pc-stage, [data-sheet], svg').allTextContents()).join(' ');
  ok(/Ø7\.14/.test(sheet2), 'the drawing hole table shows the table diameter: ' + (sheet2.match(/Ø7[^ ]*[^Ø]{0,20}/)?.[0] || ''));
  await h.tool('dr-back'); await built(); await select(inch.hole.id);
  await page.locator('.pc-right select:has(option[value="csink"])').selectOption('csink'); await built();
  let v = (await info(inch.hole.id)).f;
  ok(near(v.csinkD, 0.507 * 25.4, 1e-3) && v.csinkAngle === 82 && near(v.d, 7.1374, 1e-6), `countersink: flat head ${v.csinkD} at ${v.csinkAngle}°`);
  await pick(screw, '#12');
  const note = page.locator('.pc-right [data-hole-clear-note]');
  ok(await note.count() === 1 && /#12/.test(await note.innerText()), '#12: one line says our rule: ' + (await note.count() ? await note.innerText() : ''));
  await pick(screw, '1/4');
  const dia = page.locator('.pc-right').locator('xpath=.//*[normalize-space(text())="Diameter (mm)"]/following::input[1]');
  await dia.fill('9'); await dia.press('Enter'); await built();
  await pick(fit, 'close');
  ok(await d() === 9, 'a typed-over diameter stays typed over');
  const old = block({ kind: 'simple', d: 6.7469, depth: 10, screw: '1/4', fit: 'normal' });
  await openPart(old.p, 'Old.partcraft.json');
  await select(old.hole.id);
  ok(await from.inputValue() === 'rule' && near(await d(), 6.7469, 1e-3) && await version() === 39, `an earlier file keeps Our rule: ${await d()}, version ${await version()}`);

  console.log('\n== Exact Solids on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!(window.ccExactSolids && window.ccExactSolids.on)), 'the add-on is on');
  // the reopened app offers the kept work and may still be building: dismiss it, and open until the part is the one asked for
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 15000 }).catch(() => {});
  const openWhenReady = async (p, name, type) => { for (let k = 0; k < 30; k++) { await openPart(p, name); if (await pc((t) => window.partcraft.part.features.at(-1)?.type === t, type)) return; await page.waitForTimeout(2000); } };
  await openWhenReady(saved, 'Exact.partcraft.json', 'thread');
  f = await pc(() => window.partcraft.part.features.at(-1));
  i = await info(f.id);
  const said = await page.locator('body').innerText();
  ok(i.st === 'ok' && near(i.rec?.taper ?? 0, -tan5, 1e-6), `the cone thread is taken: exact solid ${i.exact}, "${i.callout}" ${i.msg}`);
  ok(!i.exact || /mesh kernel/.test(said), 'when the solid stays exact, the line about the mesh kernel shows');
  await shot('mw1173-6-exact');
  await openWhenReady(tap.p, 'ExactTapped.partcraft.json', 'hole');
  await select(tap.hole.id);
  await taper.fill('5'); await taper.press('Enter'); await built();
  i = await info(tap.hole.id);
  const e1 = await radii(27), e2 = await radii(15);
  ok(i.st === 'ok' && near(e1[0] - e2[0], 12 * tan5, 0.08), `tapped with a taper: exact solid ${i.exact}, leans (${e1[0].toFixed(3)} / ${e2[0].toFixed(3)}) ${i.msg}`);
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); delete (p.on || {})['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  const onlyApi = limited.every((u) => u.startsWith('/api/'));
  const problems = h.problems.filter((x) => !(onlyApi && /status of 429/.test(x)));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
