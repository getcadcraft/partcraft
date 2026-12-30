#!/usr/bin/env node
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1516.mjs — the Gear kind Hypoid pair on https://getcadcraft.com/lab/partcraft: the brief's acceptance. Pinion 11, wheel 41,
 * module 4, width 22, offset 20, spiral 30, pressure 20, backlash 0.1: two closed bodies, bore axes 20 mm apart in Measure, ratio 3.727 and
 * the smallest gap in the card; the built bodies turned in the page at the ratio without overlap; a section through the mean point; offset 0;
 * offset 60 refused; bores 10 and 30; save, reopen, undo, redo; STL export closed.
 *   node tools/partcraft-test/browser-MW.1516.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw1516/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const DEV = '/assets/apps/partcraft/dev/';
const feat = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features[0])));
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const props = () => page.textContent('[data-props]');
const attr = (sel, a) => page.locator(sel).first().getAttribute(a, { timeout: 3000 }).catch(() => null);
const view = async (v) => { await pc((v) => window.partcraft.view.view(v), v); await page.waitForTimeout(500); };

/** The built mesh split into its connected bodies: closed?, volume, box. */
const bodies = () => pc(() => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, up = new Int32Array(P.length / 3).map((_, i) => i);
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < I.length; i += 3) { up[find(I[i + 1])] = find(I[i]); up[find(I[i + 2])] = find(I[i]); }
  const by = new Map();
  for (let i = 0; i < I.length; i += 3) { const k = find(I[i]); if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
  return [...by.values()].map((tris) => {
    const e = new Map(); let vol = 0;
    for (const i of tris) {
      for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); }
      const [a, b, c] = [0, 1, 2].map((k) => [P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]);
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    let closed = true;
    for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } }
    return { closed, vol };
  }).sort((a, b) => b.vol - a.vol);
});
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')));
const bores = () => pc(() => window.partcraft.regen.faces.filter((f) => /\.bore$/.test(f.name) && f.type === 'cylinder').map((f) => ({ name: f.name, r: f.r, o: f.axis.o, d: f.axis.d })));
const skewDist = ([a, b]) => { const n = [a.d[1] * b.d[2] - a.d[2] * b.d[1], a.d[2] * b.d[0] - a.d[0] * b.d[2], a.d[0] * b.d[1] - a.d[1] * b.d[0]]; return Math.abs(n.reduce((s, v, k) => s + v * (b.o[k] - a.o[k]), 0)) / Math.hypot(...n); };

/** Overlap (mm3) of the two built bodies when each is turned about its own bore axis: [wheel degrees, pinion degrees] per case. */
const overlap = (cases) => pc(async (cases) => {
  const { default: Module } = await import('/assets/vendor/manifold-3d/current/manifold.js');
  const M = await Module(); M.setup();
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, up = new Int32Array(P.length / 3).map((_, i) => i);
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < I.length; i += 3) { up[find(I[i + 1])] = find(I[i]); up[find(I[i + 2])] = find(I[i]); }
  const by = new Map();
  for (let i = 0; i < I.length; i += 3) { const k = find(I[i]); if (!by.has(k)) by.set(k, []); by.get(k).push(I[i], I[i + 1], I[i + 2]); }
  const solids = [...by.values()].map((tri) => {
    const map = new Map(), pos = [], t = tri.map((v) => { if (!map.has(v)) { map.set(v, pos.length / 3); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } return map.get(v); });
    return new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(pos), triVerts: Uint32Array.from(t) }));
  }).sort((a, b) => b.volume() - a.volume());
  const faces = window.partcraft.regen.faces.filter((f) => /\.bore$/.test(f.name) && f.type === 'cylinder').sort((a, b) => b.r - a.r);
  const turn = (solid, ax, deg) => {   // rotate about the line (o, d)
    const [x, y, z] = ax.d, o = ax.o, a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), C = 1 - c;
    const R = [c + x * x * C, y * x * C + z * s, z * x * C - y * s, x * y * C - z * s, c + y * y * C, z * y * C + x * s, x * z * C + y * s, y * z * C - x * s, c + z * z * C];
    const T = [0, 1, 2].map((i) => o[i] - (R[i] * o[0] + R[3 + i] * o[1] + R[6 + i] * o[2]));
    return solid.transform([R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, T[0], T[1], T[2], 1]);
  };
  return cases.map(([w, p]) => M.Manifold.intersection(turn(solids[0], faces[0].axis, w), turn(solids[1], faces[1].axis, p)).volume());
}, cases);

try {
  console.log('\n== MW.1516 hypoid pair');
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
  await settle();
  const clicked = await (async () => { try { await page.click('.pc-tools [data-features-menu] summary', { timeout: 2000 }); await page.click('.pc-tools [data-cmd="gear-spur"]', { timeout: 2000 }); return true; } catch { return false; } })();
  if (!clicked) await pc(() => document.querySelector('.pc-tools [data-cmd="gear-spur"]').click());
  await settle();
  const G = await pc(() => window.partcraft.part.features[0].id);
  await page.click(`.pc-tree [data-id="${G}"]`); await page.waitForTimeout(200);
  let t0 = Date.now();
  await page.locator('[data-props] select').first().selectOption('hypoid'); await settle();
  let f = await feat();
  ok(f.kind === 'hypoid' && f.teeth === 11 && f.mate === 41 && f.module === 4 && f.width === 22 && f.offset === 20 && f.spiral === 30 && f.pressure === 20 && f.backlash === 0.1 && f.bore === 10 && f.bore2 === 30,
    `Kind Hypoid pair: pinion ${f.teeth}, wheel ${f.mate}, module ${f.module}, width ${f.width}, offset ${f.offset}, spiral ${f.spiral}, pressure ${f.pressure}, backlash ${f.backlash}, bores ${f.bore} and ${f.bore2} (${Date.now() - t0} ms)`);
  let text = await props();
  ok(!/gear\.[a-z_]+\./.test(text) && /Pinion teeth/.test(text) && /Wheel teeth/.test(text) && /Shaft offset/.test(text), 'the panel has its words, no raw key');
  const ratio = await attr('[data-gear-hypoid]', 'data-gear-ratio'), gap = Number(await attr('[data-gear-hypoid]', 'data-gear-gap'));
  ok(ratio === '3.727' && gap >= 0 && gap <= 0.18, `card: ratio ${ratio}, smallest gap ${gap} mm (between 0 and 0.18)`);
  console.log('  card: ' + ((text.match(/Ratio 3[^]*?Smallest gap[^.]*\.\d+ mm\./) || [''])[0]));
  let b = await bodies();
  ok(!(await bad()).length && b.length === 2 && b.every((x) => x.closed && x.vol > 0), `two closed bodies, volumes ${b.map((x) => x.vol.toFixed(1)).join(' and ')} ${(await bad()).join(' ')}`);
  let bo = await bores();
  ok(bo.length === 2 && Math.abs(skewDist(bo) - 20) < 1e-3 && Math.abs(bo[0].d.reduce((s, v, k) => s + v * bo[1].d[k], 0)) < 1e-9, `bore axes square to each other and ${skewDist(bo).toFixed(4)} mm apart; diameters ${bo.map((x) => (2 * x.r).toFixed(1)).join(' and ')}`);
  await view('iso'); await shot('mw1516-1-pair-iso');
  await view('top'); await shot('mw1516-2-pair-top');
  await view('front'); await shot('mw1516-3-pair-front');

  // Measure: a click on the inner wall of each bore
  await page.focus('.pc-stage canvas'); await page.keyboard.press('m'); await page.waitForSelector('[data-measure]');
  await pc(() => window.partcraft.selFilter.set(['faces']));   // the Select filter's Faces: a narrow bore has facet edges everywhere
  const aim = (big, turn, deep) => pc(([big, turn, deep]) => {
      const v = window.partcraft.view, faces = window.partcraft.regen.faces.filter((x) => /\.bore$/.test(x.name) && x.type === 'cylinder').sort((a, c) => c.r - a.r);
      const face = faces[big ? 0 : 1], other = faces[big ? 1 : 0];
      const m = window.partcraft.regen.mesh, P = m.positions;
      // the far end of this bore, away from the other axis
      const d = face.axis.d, o = face.axis.o;
      let lo = 1e9, hi = -1e9;
      for (let i = 0; i < P.length; i += 3) { const r = [P[i] - o[0], P[i + 1] - o[1], P[i + 2] - o[2]], s = r[0] * d[0] + r[1] * d[1] + r[2] * d[2]; if (Math.abs(Math.hypot(r[0] - s * d[0], r[1] - s * d[1], r[2] - s * d[2]) - face.r) < 1e-3) { lo = Math.min(lo, s); hi = Math.max(hi, s); } }
      const end = big ? (d[1] > 0 ? hi : lo) : (Math.hypot(o[0] + lo * d[0] - other.axis.o[0], o[2] + lo * d[2] - other.axis.o[2]) > Math.hypot(o[0] + hi * d[0] - other.axis.o[0], o[2] + hi * d[2] - other.axis.o[2]) ? lo : hi);
      const out = end === hi ? d : d.map((x) => -x);
      const s0 = Math.abs(out[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const dot0 = s0[0] * out[0] + s0[1] * out[1] + s0[2] * out[2];
      const u = s0.map((x, k) => x - dot0 * out[k]), ul = Math.hypot(...u), e1 = u.map((x) => x / ul);
      const e2 = [out[1] * e1[2] - out[2] * e1[1], out[2] * e1[0] - out[0] * e1[2], out[0] * e1[1] - out[1] * e1[0]];
      const side = e1.map((x, k) => x * Math.cos(turn) + e2[k] * Math.sin(turn));
      const C = o.map((x, k) => x + d[k] * end);
      const W = C.map((x, k) => x - out[k] * face.r * deep - side[k] * face.r * Math.cos(Math.PI / 64));   // on the wall, just inside
      const dir = out.map((x, k) => x * 1 + side[k] * 0.9);
      const L = Math.hypot(...dir);
      const cam = v.camera, c = v.controls;
      c.target.set(...C); cam.position.set(...C.map((x, k) => x + dir[k] / L * 250)); if (!big) { cam.zoom *= 5; cam.updateProjectionMatrix(); } cam.up.set(0, Math.abs(dir[1] / L) > 0.99 ? 0 : 1, Math.abs(dir[1] / L) > 0.99 ? -1 : 0); c.update(); cam.lookAt(...C); cam.updateMatrixWorld(); v.render?.();
      return W;
    }, [big, turn, deep]);
  const click = async (big, turn, deep) => {
    const at = await aim(big, turn, deep);
    await page.waitForTimeout(250);
    const xy = await pc((p) => { const cam = window.partcraft.view.camera, q = cam.position.clone().set(...p).project(cam), r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, at);
    await page.mouse.click(xy[0], xy[1]); await page.waitForTimeout(400);
  };
  // a narrow bore has hidden edges behind it: try spots round the wall until both picks are the bore walls
  let tries = 0, got = false;
  for (const deep of [0.6, 0.3, 1.2]) for (let q = 0; q < 8 && !got; q++) {
    await pc(() => { const b = document.querySelector('[data-measure-clear]'); if (b && !b.disabled) b.click(); });
    await click(true, 0, 0.6); await click(false, q * Math.PI / 4, deep); tries++;
    got = await pc(() => [...document.querySelectorAll('[data-measure] dt')].some((d) => /Axis to axis/i.test(d.textContent)));
  }
  console.log('  Measure: ' + tries + ' tries');
  await shot('mw1516-4-measure');
  const rows = await pc(() => [...document.querySelectorAll('[data-measure] dt')].map((d) => [d.textContent, d.nextElementSibling.textContent]));
  const axis = rows.find((r) => /Axis to axis/i.test(r[0]));
  ok(axis && /^20(\.000)?\s*mm/.test(axis[1]), `Measure, the two bore walls: ${JSON.stringify(rows)}`);
  await shot('mw1516-5-measure');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await pc(() => window.partcraft.selFilter.set([]));

  // turning: whole teeth (Move by one pitch each), and the running positions between
  const k = 41 / 11;
  const whole = await overlap([[360 / 41, 360 / 11], [360 / 41, -360 / 11]]);
  ok(whole.every((v) => v < 1e-3), `pinion turned one tooth pitch and wheel 1/41 turn: overlap ${whole.map((v) => v.toExponential(1)).join(' ')} mm3`);
  const fr = [0, 0.2, 0.4, 0.6, 0.8];
  const run = await overlap(fr.map((q) => [360 / 41 * q, 360 / 11 * q]));
  const run2 = await overlap(fr.map((q) => [360 / 41 * q, -360 / 11 * q]));
  const good = Math.max(...run) < Math.max(...run2) ? run : run2;
  ok(Math.max(...good) < 1e-3 && Math.max(Math.max(...run), Math.max(...run2)) > 0.1, `five positions between, turned at the ratio ${k.toFixed(3)}: no overlap (most ${Math.max(...good).toExponential(1)} mm3; turned the wrong way ${Math.max(Math.max(...run), Math.max(...run2)).toFixed(2)} mm3)`);
  const off = await overlap([[0, 0.4], [0, -0.4]]);
  ok(Math.max(...off) > 0.1, `the pinion alone turned 0.4 degrees does cut (${off.map((v) => v.toFixed(2)).join(', ')} mm3): the check sees the flanks`);

  // section through the mean point: the plane of the wheel's mean pitch point
  const secAt = await pc(async (DEV) => { const H = await import(DEV + 'gear-hypoid.js'); const b = H.hypoidBuild(window.partcraft.part.features[0]); return H.wheelRim(b.d).zBack - b.d.M[2]; }, DEV);
  await pc((c) => window.partcraft.view.setSection({ n: [0, 1, 0], c, caps: true }), secAt);
  await view('top'); await shot('mw1516-6-section-mean');
  await pc(async (DEV) => { const H = await import(DEV + 'gear-hypoid.js'); const b = H.hypoidBuild(window.partcraft.part.features[0]), v = window.partcraft.view, cam = v.camera, c = v.controls;
    const dx = b.d.r2 - c.target.x, dz = -c.target.z; c.target.x += dx; c.target.z += dz; cam.position.x += dx; cam.position.z += dz; cam.zoom *= 4; cam.updateProjectionMatrix(); c.update(); v.render?.(); }, DEV);
  await page.waitForTimeout(500); await shot('mw1516-6b-section-mesh');
  await pc(() => window.partcraft.view.setSection(null));

  // undo, redo, save, reopen
  await view('iso');
  await setField(G + '.offset', 10);
  ok((await feat()).offset === 10 && Math.abs(skewDist(await bores()) - 10) < 1e-3, 'offset 10: rebuilt, axes 10 mm apart');
  await page.focus('.pc-stage canvas'); await page.keyboard.press('Control+z'); await settle();
  ok((await feat()).offset === 20 && Math.abs(skewDist(await bores()) - 20) < 1e-3, 'undo: 20 again');
  await page.focus('.pc-stage canvas'); await page.keyboard.press('Control+y'); await settle();
  ok((await feat()).offset === 10, 'redo: 10');
  await page.focus('.pc-stage canvas'); await page.keyboard.press('Control+z'); await settle();
  const saved = await pc(async (DEV) => (await import(DEV + 'part.js')).toJSON(window.partcraft.part), DEV);
  const v0 = (await bodies()).map((x) => x.vol);
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Empty.partcraft.json')); await settle();
  await pc((t) => window.partcraft.openText(t, 'h.partcraft.json'), saved); await settle();
  b = await bodies();
  ok(JSON.parse(saved).version === 211 && (await feat()).kind === 'hypoid' && b.length === 2 && b.every((x, i) => Math.abs(x.vol - v0[i]) < 1e-3), `saved as file version ${JSON.parse(saved).version}, reopened: the same two bodies`);
  await page.click(`.pc-tree [data-id="${G}"]`); await page.waitForTimeout(200);

  // STL export: closed meshes
  {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-cmd="export-stl"]').click())]);
    const file = path.join(h.OUT, 'hypoid.stl'); await dl.saveAs(file);
    const buf = fs.readFileSync(file), ids = new Map(), edges = new Map();
    const id = (s) => { if (!ids.has(s)) ids.set(s, ids.size); return ids.get(s); };
    const tris = [];
    if (buf.length === 84 + 50 * buf.readUInt32LE(80)) for (let i = 0; i < buf.readUInt32LE(80); i++) tris.push([0, 1, 2].map((q) => id(buf.subarray(84 + 50 * i + 12 + 12 * q, 84 + 50 * i + 24 + 12 * q).toString('hex'))));
    else { const v = [...buf.toString().matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => id(m.slice(1).join(' '))); for (let i = 0; i < v.length; i += 3) tris.push(v.slice(i, i + 3)); }
    for (const t of tris) for (let q = 0; q < 3; q++) { const key = t[q] + ':' + t[(q + 1) % 3]; edges.set(key, (edges.get(key) || 0) + 1); }
    let open = 0;
    for (const [key, n] of edges) { const [a, c] = key.split(':'); if (n !== 1 || edges.get(c + ':' + a) !== 1) open++; }
    ok(tris.length > 50000 && open === 0, `STL export: ${tris.length} triangles, ${open} open or doubled edges`);
  }

  // offset 0, offset 60, one member alone
  await setField(G + '.offset', 0);
  bo = await bores(); b = await bodies(); text = await props();
  ok(!(await bad()).length && b.length === 2 && b.every((x) => x.closed) && skewDist(bo) < 1e-6 && /pinion 30\.00°, wheel 30\.00°/.test(text), `offset 0: a spiral bevel pair, the axes meet (${skewDist(bo).toExponential(1)} mm), both spiral angles 30`);
  await view('iso'); await shot('mw1516-7-offset0');
  await setField(G + '.offset', 60);
  const why = await bad(); text = await props();
  ok(why.length === 1 && /offset is too large: at most \d/.test(why[0]) && /offset is too large/.test(text), 'offset 60 refused in words: ' + why.join(' '));
  await shot('mw1516-8-offset60');
  await setField(G + '.offset', 20);
  await page.locator('[data-props] select').nth(1).selectOption('pinion'); await settle();
  b = await bodies();
  ok((await feat()).member === 'pinion' && b.length === 1 && b[0].closed, `This body: pinion only, one closed body (${b[0]?.vol.toFixed(1)} mm3)`);
  await view('iso'); await shot('mw1516-9-pinion-alone');
  await page.locator('[data-props] select').nth(1).selectOption('wheel'); await settle();
  b = await bodies();
  ok((await feat()).member === 'wheel' && b.length === 1 && b[0].closed, `This body: wheel only, one closed body (${b[0]?.vol.toFixed(1)} mm3)`);

  const real = h.problems.filter((x) => !/status of 429/.test(x));
  console.log('\nproblems on the page: ' + (real.length ? '\n  ' + real.join('\n  ') : 'none'));
  ok(!real.length, 'no console error or page error');
} catch (e) { await h.failed(e); }
await h.finish();
