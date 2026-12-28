#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-thread-chamfer.mjs — 0.16 MW.1455 on /lab/partcraft: a chamfer at the start, the far end or both ends of a thread.
 * A Ø10 × 30 shaft (M10, modeled) and a 20 plate with a Ø10 hole (M10 inside), picked through the Thread panel; the refusals,
 * the saved file; then Exact Solids on (the developer override) with true cone faces.
 *   node tools/partcraft-test/browser-thread-chamfer.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs, OCCT_URL } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot } = h;
const limited = [];
page.on('response', (r) => { if (r.status() === 429) limited.push(new URL(r.url()).pathname); });
const near = (a, b, t) => Math.abs(a - b) <= t;
const proj3 = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const info = (id) => pc((id) => { const p = window.partcraft, th = p.regen.threads.get(id), r = p.regen.results.get(id); return { st: r?.status, msg: r?.warning || r?.message || '', callout: th?.callout, rec: th?.list?.[0], vol: p.regen.stats.volume, bodies: p.regen.stats.bodies, genus: p.regen.stats.genus, exact: !!p.regen.exact, cones: p.regen.faces.filter((f) => f.type === 'cone').map((f) => f.name), prev: p.regen.results.get(p.part.features.at(-2).id)?.status }; }, id);
/** The largest radius about the axis through (cx, cz) of the mesh points at height y; and the volume below / above a plane. */
const rimR = (y, c = [0, 0], cap = 9) => pc(([y, c, cap]) => { const q = window.partcraft.regen.mesh.positions; let m = 0; for (let i = 0; i < q.length; i += 3) { const r = Math.hypot(q[i] - c[0], q[i + 2] - c[1]); if (Math.abs(q[i + 1] - y) < 1e-4 && r < cap) m = Math.max(m, r); } return m; }, [y, c, cap]);
/** The volume between the start end (height y0) and 5 mm from it, by the signed tetrahedra of the mesh clipped there. */
const nearStart = (y0, dir) => pc(([y0, dir]) => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, pts = [];
  // every mesh point within the first 3 mm from the start: the multiset of (radius, height) rounded, as a fingerprint
  for (let i = 0; i < P.length; i += 3) { const u = (P[i + 1] - y0) * dir; if (u > -1e-6 && u < 3) pts.push(Math.hypot(P[i], P[i + 2]).toFixed(3) + '@' + u.toFixed(3)); }
  return [...new Set(pts)].sort().join(' ');
}, [y0, dir]);

try {
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const F = h.F;
  const g = { d: 10, d1: 10 - 2 * 5 * Math.sqrt(3) / 16 * 1.5, p: 1.5 };   // M10 × 1.5 (threads.js tableDims)
  const depth = (g.d - g.d1) / 2, size = depth + g.p / 10, tip = 5 - size;
  const shaftPart = () => { const p = P.newPart('Shaft'); const k = S.newSketch(); S.addCircle(k, [0, 0], 5); const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(p, 'extrude', { sketch: s1.id, depth: 30 }); return p; };
  const platePart = () => { const p = P.newPart('Plate'); const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(30, 30).sk }); const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 20 }); const k = S.newSketch(); S.addCircle(k, [15, 15], 5); const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: k }); P.addFeature(p, 'extrude', { sketch: s2.id, depth: 20, op: 'cut', end: 'through' }); return p; };
  const openPart = async (p, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [typeof p === 'string' ? p : JSON.stringify(p), name]); await built(); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(250); };
  /** The Thread tool and a click on the shaft's side (a person's way). */
  async function threadShaft() {
    const cyl = await pc(() => window.partcraft.regen.faces.find((f) => f.type === 'cylinder'));
    await page.keyboard.press('Escape');
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="thread"]'); await built();
    await page.waitForFunction(() => window.partcraft.mode === 'pick');
    const pt = await proj3([5 * Math.SQRT1_2, 22, 5 * Math.SQRT1_2]);
    await page.mouse.click(pt[0], pt[1]); await built();
    await h.tool('pick-done'); await built();
    const f = await pc(() => window.partcraft.part.features.at(-1));
    return { id: f.id, cyl };
  }
  /** The bore's face is added through the part (a click inside a Ø10 hole is hard to aim). */
  async function threadBore() {
    const got = await pc(() => { const w = window.partcraft, cyl = w.regen.faces.find((f) => f.type === 'cylinder'); let id; w.commit('Thread', () => { id = w.P.addFeature(w.part, 'thread', { faces: [{ name: cyl.name, at: cyl.at }], form: 'iso', size: 'auto', length: null, flip: false, modelled: false, clearance: 0.1, hand: 'right' }).id; }); w.selectFeature(id); return { id, cyl }; });
    await built();
    return got;
  }
  const tick = async (label, on = true) => { await page.locator('.pc-right label.pc-check', { hasText: label }).locator('input').setChecked(on); await built(); };
  const pickSize = async (v) => { await page.locator('.pc-right select:has(option[value="M10"])').selectOption(v); await built(); };
  const ends = () => page.locator('.pc-right select:has(option[value="far"]):has(option[value="both"])');
  const chamfer = async (v) => { await ends().selectOption(v); await built(); };
  const field = (key) => page.locator(`.pc-right [data-thread-chamfer="${key}"]`);
  const type = async (key, value) => { const i = field(key); await i.fill(value); await i.press('Enter'); await built(); };
  const feature = (id) => pc((id) => window.partcraft.part.features.find((f) => f.id === id), id);

  console.log('\n== 1–2. a Ø10 × 30 shaft, M10 modeled, full length');
  await openPart(shaftPart(), 'Shaft.partcraft.json');
  const t = await threadShaft();
  await pickSize('M10'); await tick('Modeled');
  let none = await info(t.id);
  ok(await ends().count() === 1 && await ends().inputValue() === '' && await field('size').count() === 0, 'End chamfer is None, no fields');
  const startY = none.rec.o[1], dir = none.rec.d[1], farY = startY + dir * 30;
  const nonePrint = await nearStart(startY, dir), noneR = [await rimR(startY), await rimR(farY)];
  await chamfer('far');
  let far = await info(t.id);
  const farR = [await rimR(startY), await rimR(farY)];
  ok(far.st === 'ok' && far.bodies === 1 && far.genus === 0 && far.vol < none.vol, `Far end: built, ${(none.vol - far.vol).toFixed(2)} mm³ less ${far.msg}`);
  ok(near(farR[1], tip, 3e-3) && near(farR[0], noneR[0], 1e-6), `the far tip is ${(2 * farR[1]).toFixed(3)} across (2 × (5 − depth ${depth.toFixed(3)} − 0.15)); the start is ${(2 * farR[0]).toFixed(3)} as with None`);
  ok(await nearStart(startY, dir) === nonePrint, 'the mesh within 3 mm of the start is the same as with None');
  ok(await field('size').getAttribute('placeholder') === String(+size.toFixed(3)) && await field('angle').getAttribute('placeholder') === '45', `the fields show ${await field('size').getAttribute('placeholder')} and 45 as starting values`);
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(300); await shot('mw1455-1-far');
  await chamfer('start');
  let r = await info(t.id);
  ok(r.st === 'ok' && r.vol < none.vol && near(await rimR(startY), tip, 3e-3) && near(await rimR(farY), noneR[1], 1e-6), `Start: the mirror, start ${(2 * await rimR(startY)).toFixed(3)}, far ${(2 * await rimR(farY)).toFixed(3)}`);
  await chamfer('both');
  const both = await info(t.id);
  ok(both.st === 'ok' && both.vol < r.vol && both.vol < far.vol && near(await rimR(startY), tip, 3e-3) && near(await rimR(farY), tip, 3e-3) && both.cones.length === 2, `Both: ${(none.vol - both.vol).toFixed(2)} mm³ less than None, cone faces ${both.cones.join(' ')}`);
  ok(both.callout === none.callout, 'the callout does not change: ' + both.callout);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); await shot('mw1455-2-both');

  console.log('\n== 3. Size 2, Angle 30');
  await chamfer('far'); await type('size', '2'); await type('angle', '30');
  r = await info(t.id);
  const L = 2 / Math.tan(Math.PI / 6);
  // the far chamfer face's reach along the axis from the end
  const coneSpan = await pc(([farY, dir]) => { const p = window.partcraft.regen.mesh, F = window.partcraft.regen.faces, i = F.findIndex((f) => /\.tchamfar:0$/.test(f.name)); let hi = 0; for (let k = 0; k < p.triFace.length; k++) if (p.triFace[k] === i) for (let j = 0; j < 3; j++) { const v = p.indices[3 * k + j]; hi = Math.max(hi, (farY - p.positions[3 * v + 1]) * dir); } return hi; }, [farY, dir]);
  ok(r.st === 'ok' && near(await rimR(farY), 3, 3e-3), `2 deep at the end: tip ${(2 * await rimR(farY)).toFixed(3)} across`);
  // the cone meets the thread's crest (radius 5 less the clearance's sag) just short of its 3.46 to the face radius
  ok(coneSpan > L - 0.25 && coneSpan < L + 0.01, `the cone runs ${coneSpan.toFixed(3)} mm along the axis (2 / tan 30° = ${L.toFixed(3)} to the face's radius)`);
  await type('angle', '80');
  ok((await feature(t.id)).chamfer.angle === 30 && await field('angle').inputValue() === '30', 'Angle 80 is not taken (15 to 75)');
  await type('size', '4');
  r = await info(t.id);
  ok(r.st === 'error' && /quarter of the shaft/.test(r.msg) && r.prev === 'ok', `size 4: "${r.msg}"`);
  await type('size', ''); await type('angle', '');
  ok(JSON.stringify((await feature(t.id)).chamfer) === '{"ends":"far"}', 'cleared fields leave only the ends');
  await pc(() => window.partcraft.undoRedo(true)); await built();
  ok((await feature(t.id)).chamfer.angle === 30, 'Undo brings the typed angle back');
  await pc(() => window.partcraft.undoRedo(false)); await built();
  await pc((i) => window.partcraft.selectFeature(i), t.id); await built();

  console.log('\n== 5. Modeled off: the chamfer is still cut');
  await tick('Modeled', false);
  const cos = await info(t.id); await chamfer(''); const cos0 = await info(t.id); await chamfer('far');
  ok(cos.st === 'ok' && cos0.vol - cos.vol > 5 && near(await rimR(farY), tip, 3e-3), `drawn thread: ${(cos0.vol - cos.vol).toFixed(2)} mm³ cut`);

  console.log('\n== 6. refusals');
  await tick('The whole face', false);
  await pc((id) => { const w = window.partcraft; w.commit('Length', () => { w.part.features.find((f) => f.id === id).length = 15; }); w.selectFeature(id); }, t.id); await built();
  r = await info(t.id);
  ok(r.st === 'error' && /stops short of the end/.test(r.msg) && r.prev === 'ok', `length 15, Far end: "${r.msg}"`);
  await chamfer('start'); r = await info(t.id);
  ok(r.st === 'ok', 'a start chamfer on the short thread builds');
  await chamfer('far'); await tick('The whole face'); await tick('Relief groove'); r = await info(t.id);
  ok(r.st === 'error' && /relief groove/.test(r.msg), `relief groove on, Far end: "${r.msg}"`);
  await tick('Relief groove', false);

  console.log('\n== 8. save and reload');
  await chamfer('both'); await type('size', '2'); await type('angle', '30');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const j = JSON.parse(saved);
  ok(JSON.stringify(j.features.at(-1).chamfer) === '{"ends":"both","size":2,"angle":30}' && j.version >= 193, `saved ${JSON.stringify(j.features.at(-1).chamfer)}, version ${j.version}`);
  await openPart(saved, 'Shaft2.partcraft.json');
  await pc((i) => window.partcraft.selectFeature(i), t.id); await built();
  ok((await info(t.id)).st === 'ok' && await ends().inputValue() === 'both' && await field('size').inputValue() === '2' && await field('angle').inputValue() === '30', 'reopened with the same settings');
  await chamfer('');
  const plain = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(!plain.includes('"chamfer"') && JSON.parse(plain).version < 193, 'None writes no chamfer field and the old version ' + JSON.parse(plain).version);

  console.log('\n== 4. a Ø10 hole through a 20 plate, M10 inside, Both');
  await openPart(platePart(), 'Plate.partcraft.json');
  const b = await threadBore(), axis = [b.cyl.axis.o[0], b.cyl.axis.o[2]];
  await pickSize('M10'); await tick('Modeled'); await chamfer('both');
  r = await info(b.id);
  const m0 = await rimR(0, axis), m1 = await rimR(20, axis);
  ok(r.st === 'ok' && r.bodies === 1 && near(m0, 5 + size, 3e-3) && near(m1, 5 + size, 3e-3) && 2 * m0 >= 10 + 2 * depth, `both mouths open to Ø${(2 * m0).toFixed(3)} and Ø${(2 * m1).toFixed(3)} ${r.msg}`);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); await shot('mw1455-4-bore');

  console.log('\n== 7. Exact Solids on');
  await h.ctx.addInitScript((u) => { try { localStorage.setItem('partcraft.exactKernel', u); } catch { /* no storage */ } }, OCCT_URL);
  await h.open();
  await pc(() => window.partcraft.exactReady());
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 5000 }).catch(() => {});
  const exactCase = async (part, name, thread, chamferEnds) => {
    await openPart(part, name);
    const th = await thread();
    await pickSize('M10');
    const a = await info(th.id);
    await chamfer(chamferEnds);
    return { th, a, b: await info(th.id) };
  };
  const s = await exactCase(shaftPart(), 'ShaftX.partcraft.json', threadShaft, 'far');
  const sY = s.b.rec.o[1], fY = sY + s.b.rec.d[1] * 30;
  ok(s.b.exact && s.b.st === 'ok' && s.b.cones.length === 1 && /tchamfar:0$/.test(s.b.cones[0]), `exact shaft, Far end: ${s.b.cones.join(' ')}, exact ${s.b.exact} ${s.b.msg}`);
  ok(near(await rimR(fY), tip, 3e-3) && near(await rimR(sY), 5, 3e-3) && s.b.vol < s.a.vol, `the same sizes: far tip ${(2 * await rimR(fY)).toFixed(3)}, start ${(2 * await rimR(sY)).toFixed(3)}; far end at y = ${fY.toFixed(1)} (mesh kernel ${farY.toFixed(1)})`);
  ok(near(fY, farY, 1e-3), 'the far end is the same end on both kernels');
  // click the cone face: Properties names it
  await page.keyboard.press('Escape');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
  const coneY = fY - s.b.rec.d[1] * size / 2, coneRr = tip + size / 2;
  if (fY < 15) await pc(() => window.partcraft.view.view('bottom'));
  await page.waitForTimeout(300);
  const cp = await proj3([coneRr * Math.SQRT1_2, coneY, coneRr * Math.SQRT1_2]);
  await page.mouse.click(cp[0], cp[1]); await page.waitForTimeout(500);
  ok(/Cone/.test(await page.textContent('.pc-right')), 'picking the chamfer: Properties says cone');
  await shot('mw1455-7-exact-cone');
  await pc((i) => window.partcraft.selectFeature(i), s.th.id); await built();
  await tick('The whole face', false);
  await pc((id) => { const w = window.partcraft; w.commit('Length', () => { w.part.features.find((f) => f.id === id).length = 15; }); w.selectFeature(id); }, s.th.id); await built();
  r = await info(s.th.id);
  ok(r.st === 'error' && /stops short of the end/.test(r.msg), `exact, length 15: "${r.msg}"`);
  await tick('The whole face'); await tick('Relief groove'); r = await info(s.th.id);
  ok(r.st === 'error' && /relief groove/.test(r.msg), `exact, relief groove: "${r.msg}"`);
  const bx = await exactCase(platePart(), 'PlateX.partcraft.json', threadBore, 'both');
  const x0 = await rimR(0, axis), x1 = await rimR(20, axis);
  ok(bx.b.exact && bx.b.st === 'ok' && bx.b.cones.length === 2 && near(x0, 5 + size, 3e-3) && near(x1, 5 + size, 3e-3), `exact bore, Both: Ø${(2 * x0).toFixed(3)} and Ø${(2 * x1).toFixed(3)}, ${bx.b.cones.join(' ')} ${bx.b.msg}`);

  console.log('\n== help');
  const found = await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js', { cache: 'reload' })).text()).includes('Chamfer the ends'));
  ok(found, 'the help carries the new section');
  const onlyApi = limited.every((u) => u.startsWith('/api/'));
  const problems = h.problems.filter((x) => !(onlyApi && /status of 429/.test(x)));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
