/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-sheet-flatcut.mjs — 0.16 MW.1523 in /lab/partcraft: a tube and a cone shell converted to sheets, laid flat, cut on the
 * flat with the sketch tools and rolled back with the cuts; refusals; a flat part; save and reopen.
 *   tools/gpu-remote/run.sh --session mw1523 --lab -- tools/partcraft-test/browser-sheet-flatcut.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, machine, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.join(REPO, 'tmp/mw1523');
fs.mkdirSync(OUT, { recursive: true });
const PI = Math.PI;
let pass = 0, fail = 0;
// also kept in a file: the runner fetches tmp/ back even when the console output is lost
const say = (t) => { console.log(t); fs.appendFileSync(path.join(OUT, 'run.txt'), t + '\n'); };
const ok = (c, m) => { if (c) pass++; else fail++; say((c ? '  ok   ' : '  FAIL ') + m); };
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { say(ev + ': ' + (e?.stack || e)); process.exitCode = 1; });
fs.rmSync(path.join(OUT, 'run.txt'), { force: true });
say('start');
process.on('exit', (c) => fs.appendFileSync(path.join(OUT, 'run.txt'), 'exit ' + c + '\n'));
const browser = await launch({ webgl: true });
say('browser up');
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);
await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); localStorage.removeItem('cc-workspace'); } catch { /* no storage */ } });
await quietInit(ctx);
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => page.evaluate(() => window.partcraft.built());
const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const feats = () => pc(() => window.partcraft.part.features.map((f) => ({ ...f, status: window.partcraft.regen.results.get(f.id)?.status, message: window.partcraft.regen.results.get(f.id)?.message, info: window.partcraft.regen.results.get(f.id)?.info })));
const stats = () => pc(() => ({ v: window.partcraft.regen.stats.volume, bodies: window.partcraft.regen.stats.bodies }));
const look = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(700); };
const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
const openText = async (t) => { await pc((x) => window.partcraft.openText(x, 'Flat.partcraft.json'), t); await built(); await look(); };
/** A real click on the round face: the point of it that looks at the camera, at `along` on the axis (axis: 'y' or 'z'). */
const clickRound = async (axis, radius, along, turn = 0) => {
  const p = await pc(([ax, r, h, turn0]) => {
    const c = window.partcraft.view.camera.position, a = ax === 'z' ? [c.x, c.y] : [c.x, c.z], th = Math.atan2(a[1], a[0]) + turn0;
    const q = ax === 'z' ? [r * Math.cos(th), r * Math.sin(th), h] : [r * Math.cos(th), h, r * Math.sin(th)];
    const v = window.partcraft.view, s = c.clone().set(...q).project(v.camera), b = v.canvas.getBoundingClientRect();
    return [b.left + (s.x + 1) / 2 * b.width, b.top + (1 - s.y) / 2 * b.height];
  }, [axis, radius, along, turn]);
  await page.mouse.click(p[0], p[1]); await built();
};
const flatFacts = async () => {
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg], [data-sheet-flat-block] .pc-msg', { timeout: 30000 });
  return (await page.textContent('[data-sheet-flat-block]')).replace(/\s+/g, ' ');
};
const dxfOf = async (name) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-props] [data-sheet-dxf]')]);
  const f = path.join(OUT, name); await d.saveAs(f);
  const t = fs.readFileSync(f, 'utf8').split(/\r?\n/).map((x) => x.trim()), out = [];
  let e = null;
  for (let i = 0; i + 1 < t.length; i += 2) { if (t[i] === '0') { if (e) out.push(e); e = { type: t[i + 1] }; } else if (e) e[t[i]] = t[i + 1]; }
  return out.filter((x) => x['8'] === 'OUTLINE');
};
const flatData = () => pc(async () => { const U = await import('/assets/apps/partcraft/dev/sheet-unfold.js'); const fl = U.flatFromRegen(window.partcraft.part, window.partcraft.regen); return { box: fl.box, area: fl.area, segs: fl.segs }; });
const select = (type) => pc((ty) => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === ty).id), type);
const last = async (type) => (await feats()).filter((f) => f.type === type).pop();
const sk2page = (p) => pc((q) => { const e = window.partcraft.editor, r = e.canvas.getBoundingClientRect(), [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
const move = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x, y, { steps: 4 }); };
const at = async (p) => { await move(p); const [x, y] = await sk2page(p); await page.mouse.click(x, y); await page.waitForTimeout(100); };
const tool = (n) => pc((x) => window.partcraft.editor.setTool(x), n);
const zoomTo = (cx, cy, s = 7) => pc((v) => { const e = window.partcraft.editor; Object.assign(e.view, v); e.draw(); }, { cx, cy, s });
const finish = async () => { await page.click('[data-cmd="exit-sketch"]:visible'); await built(); await page.waitForTimeout(400); };
const tubeJson = (extra) => pc((o) => {
  const { P, S } = window.partcraft, part = P.newPart('Tube'), sk = S.newSketch();
  S.addCircle(sk, [0, 0], 50); S.addCircle(sk, [0, 0], 48);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 150 });
  if (o.hole) { const h = S.newSketch(); S.addCircle(h, [0, -40], 6); const hs = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: h }); P.addFeature(part, 'extrude', { sketch: hs.id, op: 'cut', end: 'through' }); }
  return JSON.stringify(part);
}, extra || {});
const Rn = 48 + 0.44 * 2, W = 2 * PI * Rn;
const r3 = (v) => String(+v.toFixed(3));
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.partcraft?.regen, null, { timeout: 90000 });
  say('machine: ' + await machine(page));
  if ((await pc(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }

  say('\n== (a) a tube: Convert, click the rip line');
  await openText(await tubeJson());
  await clickRound('z', 50, 75);
  await menu('sheetconvert');
  let f = await last('sheetconvert');
  ok(f && f.round && f.rip && f.status === 'ok' && f.info?.round?.t === 2, `converted, ripped where clicked: ${f?.message || ''} ${JSON.stringify(f?.info?.round)} rip ${JSON.stringify(f?.rip)}`);
  let text = await flatFacts();
  ok(text.includes(`${r3(W)} × 150 mm`), `flat ${r3(W)} × 150 (neutral radius ${r3(Rn)}) : ${text.slice(0, 100)}`);
  ok(/Tube, 2 mm wall/.test(await page.textContent('[data-props]')), 'the thickness is read and shown');
  await shot('01-tube-flat');

  say('\n== (b) Cut on the flat, drawn with the sketch tools');
  await menu('sheetflatcut');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 20000 });
  await page.waitForTimeout(800);
  const ref = await pc(() => window.partcraft.editor.sk.entities.filter((e) => e.type === 'line' && e.construction).length);
  ok(ref === 4, 'the sketch opens with the piece outline as reference lines: ' + ref);
  await shot('02a-sketch-opened');
  await zoomTo(184, 75);
  await tool('circle');
  await at([154, 75]); await at([164, 75]);
  await page.keyboard.press('Escape');
  await tool('line');
  await at([189, 80]); await at([209, 80]); await page.keyboard.press('Escape');
  await tool('line');
  await at([209, 70]); await at([189, 70]); await page.keyboard.press('Escape');
  await tool('arc');
  await at([209, 75]); await at([209, 70]); await move([213, 72]); await move([214, 75]); await move([213, 78]); await at([209, 80]);
  await page.keyboard.press('Escape');
  await tool('arc');
  await at([189, 75]); await at([189, 80]); await move([185, 78]); await move([184, 75]); await move([185, 72]); await at([189, 70]);
  await page.keyboard.press('Escape');
  await shot('02-sketch-on-flat');
  const drawn = await pc(() => { const sk = window.partcraft.editor.sk, P = new Map(sk.entities.filter((e) => e.type === 'point').map((e) => [e.id, e])); return sk.entities.filter((e) => !e.construction && e.type !== 'point').map((e) => (e.type === 'circle' ? ['circle', P.get(e.c).x, P.get(e.c).y, e.r] : [e.type])); });
  say('  drawn: ' + JSON.stringify(drawn));
  await finish();
  let c = await last('sheetflatcut');
  ok(c && c.status === 'ok' && (await stats()).bodies === 1, `the cut is built, one body ${c?.message || ''}`);
  ok(await pc(() => window.partcraft.part.features.find((x) => x.name?.includes('outline'))?.hidden === true), 'the drawing on the flat is hidden over the formed part');
  await look(); await shot('03-rolled-with-cuts');
  await select('sheetflatcut');
  await flatFacts(); await shot('04-flat-with-cuts');
  const circle = drawn.find((d) => d[0] === 'circle');
  let dxf = await dxfOf('tube.dxf');
  const dc = dxf.filter((e) => e.type === 'CIRCLE'), da = dxf.filter((e) => e.type === 'ARC');
  ok(circle && Math.abs(circle[3] - 10) < 1e-6 && dc.length === 1 && Math.abs(+dc[0]['40'] - 10) < 1e-6 && Math.abs(+dc[0]['10'] - circle[1]) < 1e-4, 'DXF: a true circle of 20: ' + JSON.stringify(dc));
  ok(da.length === 2 && da.every((a) => Math.abs(+a['40'] - 5) < 1e-4), 'DXF: the slot ends are true arcs of radius 5: ' + JSON.stringify(da.map((a) => [a['10'], a['20'], a['40']])));
  // the hole on the tube: how far its wall reaches along the axis, and that it is cut radially
  const hole = await pc(([cx, cy, rn]) => {
    const R = window.partcraft.regen, P = R.mesh.positions, st = [...R.sheetmetal.values()].pop(), pc0 = st.pieces.find((q) => q.k === 'roll'), g = pc0.g, ys = [], ph = [];
    for (let i = 0; i < P.length; i += 3) {
      const d = [P[i] - g.o[0], P[i + 1] - g.o[1], P[i + 2] - g.o[2]], y = d[0] * g.a[0] + d[1] * g.a[1] + d[2] * g.a[2], rad = d.map((v, k) => v - g.a[k] * y);
      const phi = (Math.atan2(rad[0] * g.et[0] + rad[1] * g.et[1] + rad[2] * g.et[2], rad[0] * g.er[0] + rad[1] * g.er[1] + rad[2] * g.er[2]) + 2 * Math.PI) % (2 * Math.PI);
      if (Math.abs(phi * rn - cx) < 11 && Math.abs(y - cy) < 11) { ys.push(y); ph.push(phi * rn); }
    }
    return { along: Math.max(...ys) - Math.min(...ys), round: Math.max(...ph) - Math.min(...ph) };
  }, [circle?.[1], circle?.[2], Rn]);
  ok(Math.abs(hole.along - 20) < 0.02 && Math.abs(hole.round - 20) < 0.02, `on the tube the hole is 20 along the axis and 20 round the neutral layer: ${JSON.stringify(hole)}`);

  say('\n== (e) the tube length to 200');
  await pc(() => window.partcraft.commit('len', () => { window.partcraft.part.features.find((x) => x.type === 'extrude').depth = 200; })); await built();
  let fl = await flatData();
  let cc = fl.segs.filter((s) => s.type === 'circle')[0];
  ok(Math.abs(fl.box.y1 - fl.box.y0 - 200) < 0.01 && cc && Math.abs(cc.c[0] - circle[1]) < 1e-6 && Math.abs(cc.c[1] - circle[2]) < 1e-6, `length 200: the cuts stay at their flat coordinates ${JSON.stringify(cc)}`);
  await page.keyboard.press('Control+z'); await built();

  say('\n== (h) save, reopen, rebuild');
  const v0 = (await stats()).v;
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(saved);
  c = await last('sheetflatcut');
  ok(c?.status === 'ok' && Math.abs((await stats()).v - v0) < 1e-6 && (await flatData()).segs.some((s) => s.type === 'circle'), 'saved, reopened, the same; file version ' + JSON.parse(saved).version);
  await pc(() => window.partcraft.rebuild()); await built();
  ok(Math.abs((await stats()).v - v0) < 1e-6, 'rebuilt, the same');

  say('\n== (d) a tube with a hole in it');
  await openText(await tubeJson({ hole: true }));
  await clickRound('z', 50, 110);
  await menu('sheetconvert');
  f = await last('sheetconvert');
  fl = await flatData();
  ok(f?.status === 'ok' && fl.area < W * 150 - 100, `converted with its holes; they are on the flat: area ${r3(fl.area)} of ${r3(W * 150)} ${f?.message || ''}`);
  await flatFacts(); await shot('05-holed-flat');

  say('\n== (c) a cone shell, open along one ruling');
  const k = 30 / 80, cos = 1 / Math.sqrt(1 + k * k), sinA = k * cos, off = 1.5 / cos;
  await openText(await pc((o) => {
    const { P, S } = window.partcraft, part = P.newPart('Cone'), sk = S.newSketch(), pts = [[60, 0], [30, 80], [30 - o, 80], [60 - o, 0]];
    pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % 4]));
    const axis = S.addLine(sk, [0, 0], [0, 80], { construction: true });
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'revolve', { sketch: s.id, op: 'add', angle: 359, axis: axis.id });
    return JSON.stringify(part);
  }, off));
  let got = false;
  for (const turn of [0, 0.6, -0.6, 1.2]) {
    await clickRound('y', 45, 40, turn);
    if ((await pc(() => window.partcraft.pick?.info?.type)) === 'cone') { got = true; break; }
  }
  ok(got, 'the cone face is picked');
  await menu('sheetconvert');
  f = await last('sheetconvert');
  const rn = (xo) => (xo - (1 - 0.44) * 1.5 * cos) / sinA, info = f?.info?.round;
  ok(f?.status === 'ok' && info?.kind === 'cone' && Math.abs(info.r1 - rn(30)) < 0.01 && Math.abs(info.r2 - rn(60)) < 0.01 && Math.abs(info.sector - 359 * sinA) < 0.01, `ring sector radii ${r3(rn(30))} and ${r3(rn(60))}, angle ${r3(359 * sinA)}: ${JSON.stringify(info)} ${f?.message || ''}`);
  await flatFacts(); await shot('06-cone-flat');
  fl = await flatData();
  const sk = await pc(() => { const st = [...window.partcraft.regen.sheetmetal.values()].pop(), q = st.pieces[0], r = (q.un.s1 + q.un.s2) / 2, a = q.phi * q.un.sinA / 2; return [r * Math.cos(a), r * Math.sin(a)]; });
  const before = (await stats()).v;
  await menu('sheetflatcut');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  const cen = sk.map((v) => Math.round(v));
  await zoomTo(cen[0], cen[1], 9);
  await tool('circle');
  await at(cen); await at([cen[0] + 7.5, cen[1]]);
  await page.keyboard.press('Escape');
  await finish();
  c = await last('sheetflatcut');
  const gone = before - (await stats()).v;
  ok(c?.status === 'ok' && Math.abs(gone / (PI * 7.5 * 7.5 * 1.5) - 1) < 0.03, `a 15 circle cut on the cone: ${c?.message || ''} volume ${r3(gone)}`);
  // the axis of the hole: from its rim on the inside face to its rim on the outside face, averaged round the hole
  const tilt = await pc(async ([cx, cy, kk, th]) => {
    const R = window.partcraft.regen, q = [...R.sheetmetal.values()].pop().pieces[0], g = q.g, P = R.mesh.positions, Ro = await import('/assets/apps/partcraft/dev/sheet-roll.js');
    const cs = 1 / Math.sqrt(1 + kk * kk), bins = new Map();
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const a = q.cuts[0].a, b = q.cuts[0].b, len = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]), u = [(a.b[0] - a.a[0]) / len, (a.b[1] - a.a[1]) / len], n = [(b.a[0] - a.a[0]) / th, (b.a[1] - a.a[1]) / th];
    for (let i = 0; i < P.length; i += 3) {
      const d = [P[i] - g.o[0], P[i + 1] - g.o[1], P[i + 2] - g.o[2]], y = dot(d, g.a), rad = d.map((v, k) => v - g.a[k] * y), x = Math.hypot(...rad);
      let phi = Math.atan2(dot(rad, g.et), dot(rad, g.er)); if (phi < -0.01) phi += 2 * Math.PI;
      const w = [x - a.a[0], y - a.a[1]], s = w[0] * u[0] + w[1] * u[1], h = w[0] * n[0] + w[1] * n[1];
      const f = Ro.rollFlat(q, phi, s), dist = Math.hypot(f[0] - cx, f[1] - cy);
      if (Math.abs(dist - 7.5) > 0.02) continue;
      const side = Math.abs(h) < 0.15 ? 0 : Math.abs(h - th) < 0.15 ? 1 : -1;
      if (side < 0) continue;
      const bin = Math.floor((Math.atan2(f[1] - cy, f[0] - cx) + Math.PI) / (2 * Math.PI) * 24) % 24;
      const list = bins.get(bin) || [[], []]; list[side].push([P[i], P[i + 1], P[i + 2]]); bins.set(bin, list);
    }
    const mean = (l) => l.reduce((s, p) => s.map((v, k) => v + p[k] / l.length), [0, 0, 0]);
    const axis = [0, 0, 0]; let count = 0;
    for (const [inner, outer] of [...bins.values()].map((l) => [l[1], l[0]])) {
      if (!inner.length || !outer.length) continue;
      const d = mean(outer).map((v, k) => v - mean(inner)[k]); d.forEach((v, k) => { axis[k] += v; }); count++;
    }
    const s = Math.hypot(cx, cy), phi = Math.atan2(cy, cx) / q.un.sinA;
    const rad = g.er.map((v, i) => v * Math.cos(phi) + g.et[i] * Math.sin(phi)), normal = rad.map((v, i) => v * cs - g.a[i] * kk * cs);   // g.a runs toward the big end
    return { count, deg: Math.acos(Math.min(1, Math.abs(dot(axis, normal)) / Math.hypot(...axis))) * 180 / Math.PI };
  }, [cen[0], cen[1], k, 1.5]);
  ok(tilt.count >= 20 && tilt.deg < 0.5, `the hole on the cone: its axis is square to the surface: ${JSON.stringify(tilt)}`);
  await look(); await shot('07-cone-cut');

  say('\n== (f) an oval tube and a sphere shell are refused in words');
  for (const [name, turnAxis] of [['oval', 'z'], ['ball', 'y']]) {
    await openText(await pc((kind) => {
      const { P, S } = window.partcraft, part = P.newPart(kind), sk = S.newSketch();
      if (kind === 'oval') { S.addEllipse(sk, [0, 0], [50, 0], 30); S.addEllipse(sk, [0, 0], [48, 0], 28); }
      else { S.addArc(sk, [0, 0], [0, -30], [0, 30]); S.addLine(sk, [0, 30], [0, 28]); S.addArc(sk, [0, 0], [0, -28], [0, 28]); S.addLine(sk, [0, -28], [0, -30]); }
      const axis = kind === 'oval' ? null : S.addLine(sk, [0, -40], [0, 40], { construction: true });
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      if (kind === 'oval') P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 50 }); else P.addFeature(part, 'revolve', { sketch: s.id, op: 'add', angle: 270, axis: axis.id });
      return JSON.stringify(part);
    }, name));
    await pc((kind) => {   // the face, picked by its record: the curved outer one
      const R = window.partcraft.regen, fc = R.faces.filter((x) => x.type !== 'plane')[0], part = window.partcraft.part;
      window.partcraft.commit('try', () => window.partcraft.P.addFeature(part, 'sheetconvert', { face: { name: fc.name, at: fc.at }, r: 2, k: 0.44 }));
    }, name);
    await built();
    f = await last('sheetconvert');
    ok(f?.status === 'error' && /cylinder or a cone/.test(f.message), `${name}: refused: ${f?.message}`);
  }

  say('\n== (g) a flat converted part: Cut on the flat on a panel');
  await openText(await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Plate'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 2 });
    return JSON.stringify(part);
  }));
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await page.waitForTimeout(600);
  const spot = await pc(() => { const v = window.partcraft.view, s = v.camera.position.clone().set(30, 20, 2).project(v.camera), b = v.canvas.getBoundingClientRect(); return [b.left + (s.x + 1) / 2 * b.width, b.top + (1 - s.y) / 2 * b.height]; });
  await page.mouse.click(spot[0], spot[1]); await built();
  await menu('sheetconvert');
  f = await last('sheetconvert');
  ok(f?.status === 'ok', `the plate converts ${f?.message || ''}`);
  const v1 = (await stats()).v;
  await page.keyboard.press('Escape');
  await menu('sheetflatcut');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  const mid = await pc(() => { const q = window.partcraft.editor.sk.entities.filter((e) => e.type === 'point'); return [q.reduce((a, b) => a + b.x, 0) / q.length, q.reduce((a, b) => a + b.y, 0) / q.length].map(Math.round); });
  await zoomTo(mid[0], mid[1], 7);
  await tool('circle'); await at(mid); await at([mid[0] + 10, mid[1]]); await page.keyboard.press('Escape');
  await finish();
  c = await last('sheetflatcut');
  ok(c?.status === 'ok' && Math.abs(v1 - (await stats()).v - PI * 200) < 1, `a circle cut on the flat wall ${c?.message || ''} ${r3(v1 - (await stats()).v)}`);
  await look(); await shot('08-panel-cut');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) {
  ok(false, e.stack || e.message);
  await shot('99-fail').catch(() => {});
}
await browser.close();
say(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
