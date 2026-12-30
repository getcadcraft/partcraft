#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sheet-loft.mjs — 0.16 MW.1431: Lofted sheet (sheet-loft.js, sheet-mesh.js) and its flat pattern.
 *   node tools/partcraft-test/test-sheet-loft.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const PI = Math.PI;

export async function runSheetLoftTests({ ok, section, M }) {
  const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js');
  const U = await import(DEV + 'sheet-unfold.js'), L = await import(DEV + 'sheet-loft.js'), I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;
  const test = (name, fn) => { try { fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); } };
  /** Sketches on the front plane (at z = 0) and on a plane `h` above it, then the loft. */
  const make = (drawA, drawB, h, extra = {}, plane = null) => {
    const part = P.newPart('Loft');
    const skA = S.newSketch(); drawA(skA);
    const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: skA });
    const up = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: h });
    const skB = S.newSketch(); drawB(skB);
    const b = P.addFeature(part, 'sketch', { plane: plane || { kind: 'ref', feature: up.id }, sketch: skB });
    const f = P.addFeature(part, 'sheetloft', { a: a.id, b: b.id, t: 1, r: 1, k: 0.44, tol: 0.5, ...extra });
    return { part, f, a, b };
  };
  const build = (part) => K.regenerate(part, M, { checkpoints: false });
  const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');
  const run = (m) => { const r = build(m.part); if (why(r)) throw new Error(why(r)); return { r, fl: U.flatFromRegen(m.part, r), info: r.results.get(m.f.id).info.loft, st: r.sheetmetal.get(m.f.id) }; };
  const line = (p, q) => (s) => { S.addLine(s, p, q); };
  const arc = (r) => (s) => { S.addArc(s, [0, 0], [r, 0], [-r, 0]); };
  const square = (w) => (s) => S.addRect(s, [-w / 2, -w / 2], [w / 2, w / 2]);
  const circle = (r) => (s) => { S.addCircle(s, [0, 0], r); };
  const facetArea = (st) => st.pieces.filter((p) => p.k === 'panel').reduce((s, p) => s + Math.abs(p.region[0].reduce((q, v, i, l) => q + v[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * v[1], 0) / 2), 0);

  section('MW.1431: lofted sheet');
  test('two straight lines', () => {
    const m = make(line([0, 0], [100, 0]), line([0, 0], [60, 0]), 40);
    const { r, fl, info } = run(m);
    const slant = 40;   // the second line stands 40 above the first
    ok(r.stats.bodies === 1 && info.bends === 0 && fl.bends.length === 0, `one body, no bend (${info.bends})`);
    ok(near(fl.area, (100 + 60) / 2 * slant, 1e-3), `flat equals the wall: ${fl.area}`);
    ok(near(r.stats.volume, (100 + 60) / 2 * slant * 1, 1e-2), `volume ${r.stats.volume}`);
  });
  test('coaxial arcs: a half cone', () => {
    const m = make(arc(40), arc(20), 60);
    const { r, fl, info, st } = run(m);
    const n = Math.ceil(PI / (2 * Math.acos(1 - 0.5 / 40)) - 1e-9);
    ok(info.chords === n, `chords ${info.chords} = ${n} by the formula`);
    ok(r.stats.bodies === 1 && info.bends === n - 1 && fl.bends.length === n - 1, `one body, ${info.bends} bends, ${fl.bends.length} bend lines`);
    // the neutral layer: (1 − K) t inside the profiles' cone, square to it
    const slantLen = Math.hypot(60, 20), in_ = 0.56 * 60 / slantLen, cone = PI / 2 * (40 - in_ + 20 - in_) * slantLen;
    ok(Math.abs(fl.area - cone) / cone < 0.005, `area ${fl.area} against the cone ${cone}`);
    // unclipped piece edges: the development is an isometry
    const prof = (sk, z) => L.loftProfile(sk, { o: [0, 0, z], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, 0.5);
    const sa = S.newSketch(), sb = S.newSketch(); arc(40)(sa); arc(20)(sb);
    const raw = L.buildLoft(prof(sa, 0), prof(sb, 60), { id: 'x', tol: 0.5, t: 1, r: 1, formed: true, relief: 2, allow: () => null, segCount: () => 1 });
    let worst = 0;
    raw.panels.forEach((p, i) => {
      const want = [2 * 40 * Math.sin(PI / 2 / n), 2 * 20 * Math.sin(PI / 2 / n)];
      const reg = p.region[0], lens = reg.map((v, k) => Math.hypot(v[0] - reg[(k + 1) % reg.length][0], v[1] - reg[(k + 1) % reg.length][1]));
      for (const w of want) worst = Math.max(worst, Math.min(...lens.map((x) => Math.abs(x - w))));
    });
    ok(worst < 1e-6, `piece edges equal the chord lengths (off by ${worst})`);
    ok(st.pieces.filter((p) => p.k === 'bend').every((p) => near(p.ba, p.theta * (1 + 0.44), 1e-12)), 'each bend carries its own allowance');
  });
  const sq = (extra) => make(square(100), circle(30), 80, { seam: { at: 0.125, gap: 1 }, ...extra });
  let base;
  test('square to round', () => {
    const m = sq();
    const { r, fl, info, st } = run(m);
    base = { fl, info };
    ok(r.stats.bodies === 1 && info.closed, 'one closed solid');
    ok(info.fans === 4, `four fans (${info.fans})`);
    ok(fl.bends.length === info.bends && info.bends > 20, `bends ${info.bends}, listed ${fl.bends.length}`);
    ok(!fl.overlap && fl.segs.length > 4, 'the pattern does not overlap');
    const mid = r.stats.volume / 1;
    ok(Math.abs(fl.area - mid) / mid < 0.01, `flat area ${fl.area} within 1 percent of the mid surface ${mid}`);
  });
  test('an edge flange on a side of the square', () => {
    const m = sq();
    const one = run(m);
    const e = one.r.edges.filter((x) => x.type === 'line' && x.len > 80 && x.at[0] > 45 && Math.abs(x.at[2]) < 0.1);
    ok(e.length === 1, `the side of the square is one straight edge (${e.length})`);
    const f = P.addFeature(m.part, 'sheetflange', { edge: { faces: [...e[0].faces], at: [...e[0].at] }, angle: 90, length: 10 });
    const two = run(m);
    ok(two.r.results.get(f.id).status === 'ok' && two.fl.bends.length === one.fl.bends.length + 1 && !two.fl.overlap, 'the flange is added and lies flat');
  });
  test('finer tolerance, moved seam', () => {
    const fine = run(sq({ tol: 0.25 }));
    ok(fine.info.bends > base.info.bends, `tol 0.25 gives ${fine.info.bends} bends, 0.5 gave ${base.info.bends}`);
    const corner = run(sq({ seam: { at: 0, gap: 1 } }));
    ok(Math.abs(corner.fl.area - base.fl.area) / base.fl.area < 0.005 && !near(corner.fl.box.x1 - corner.fl.box.x0, base.fl.box.x1 - base.fl.box.x0, 0.5), `seam at a corner: another pattern (${corner.fl.box.x1 - corner.fl.box.x0} vs ${base.fl.box.x1 - base.fl.box.x0}), same area`);
    const rev = run(sq({ reverse: true }));
    ok(rev.r.stats.bbox.max[0] > 50.5, `reverse puts the thickness outside (${rev.r.stats.bbox.max[0]})`);
  });
  test('formed', () => {
    const { r, fl, info } = run(sq({ output: 'formed' }));
    ok(r.stats.bodies === 1 && info.bends === 0 && fl.bends.length === 0 && fl.notes.some((n) => /Formed/.test(n)), `formed: no bends, noted (${fl.notes.join(' | ')})`);
    ok(Math.abs(fl.area - base.fl.area) / base.fl.area < 0.03, `formed area ${fl.area}`);
  });
  test('an open L to a quarter arc', () => {
    const m = make((s) => { const a = S.addLine(s, [-40, 0], [-40, 40]); S.addLine(s, a.p2, [0, 40]); }, (s) => S.addArc(s, [0, 0], [0, 30], [-30, 0]), 50);
    const { r, info, fl } = run(m);
    ok(r.stats.bodies === 1 && info.fans === 1 && fl.bends.length === info.bends && info.bends > 0, `L to quarter circle: ${info.bends} bends, ${fl.bends.length} lines, ${r.stats.bodies} body, ${info.fans} fan ${fl.notes}`);
  });
  test('an edge flange on a straight top edge of a lofted wall', () => {
    const m = make(line([0, 0], [100, 0]), line([0, 0], [60, 0]), 40);
    const one = run(m);
    const e = one.r.edges.filter((x) => x.type === 'line' && Math.abs(x.at[2] - 40) < 1.5 && Math.abs(x.len - 60) < 1e-3);
    ok(e.length >= 1, `the top edge is there (${e.length})`);
    const f = P.addFeature(m.part, 'sheetflange', { edge: { faces: [...e[0].faces], at: [...e[0].at] }, angle: 90, length: 10 });
    const two = run(m);
    ok(two.r.results.get(f.id).status === 'ok' && two.fl.bends.length === 1, 'the flange is added and lies flat with one bend');
    ok(near(two.fl.area - one.fl.area, 60 * (10 + (PI / 2) * (1 + 0.44)), 1), `flat grew by the leg and the allowance: ${two.fl.area - one.fl.area}`);
  });
  test('a tilted second plane', () => {
    // a short, twisted flat piece here once came out crossing itself (a corner notch reaching past the fold line)
    const part = P.newPart('Tilt');
    const sa = S.newSketch(); S.addRect(sa, [-50, -40], [50, 40]);
    const sb = S.newSketch(); circle(25)(sb);
    const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sa });
    const pl = P.addFeature(part, 'plane', { mode: '3pt', points: [{ kind: 'fixed', p: [0, 0, 60] }, { kind: 'fixed', p: [10, 0, 60] }, { kind: 'fixed', p: [0, 10, 66] }] });
    const b = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: sb });
    const f = P.addFeature(part, 'sheetloft', { a: a.id, b: b.id, t: 1, r: 1, k: 0.44, tol: 0.5, seam: { at: 0.1, gap: 1 } });
    const m = { part, f };
    for (const tol of [0.5, 2]) {
      f.tol = tol;
      const { r, fl, info } = run(m);
      const mid = r.stats.volume;
      ok(r.stats.bodies === 1 && fl.bends.length === info.bends && !fl.overlap && fl.notes.length === 0, `tilted, tol ${tol}: ${info.bends} bends, one outline (${fl.notes.join(' | ')})`);
      ok(Math.abs(fl.area - mid) / mid < 0.01, `tilted, tol ${tol}: flat area ${fl.area} against ${mid}`);
    }
  });
  test('refusals', () => {
    const msg = (m) => why(build(m.part));
    ok(/seam/.test(msg(make(square(100), circle(30), 80))), 'closed profiles with no seam');
    ok(/crosses itself.*profile A.*profile B.*Turn the other way/.test(msg(make(line([0, 0], [100, 0]), line([0, 0], [100, 0]), 40, { flipB: true }))), 'a crossed match names the three choices');
    ok(/one plane/.test(msg(make(line([0, 0], [100, 0]), line([0, 40], [100, 40]), 40, {}, { kind: 'base', name: 'front' }))), 'profiles on one plane');
    ok(/both/.test(msg(make(line([0, 0], [100, 0]), circle(30), 40))), 'one open, one closed');
    ok(msg(sq({ tol: 0.01, r: 20 })) !== '', 'bends that crowd a corner are refused');
  });
  test('rebuild, save and reopen', () => {
    const m = sq();
    const one = run(m);
    m.b.sketch.entities.find((e) => e.type === 'circle').r = 40;
    const two = run(m);
    ok(!near(one.fl.area, two.fl.area, 10), 'an edited sketch rebuilds');
    const back = P.readPart(JSON.parse(P.toJSON(m.part)));
    const f = back.part ? back.part.features.find((g) => g.type === 'sheetloft') : back.features.find((g) => g.type === 'sheetloft');
    ok(JSON.stringify(f.seam) === JSON.stringify(m.f.seam) && f.a === m.a.id && f.tol === 0.5 && f.output === 'bends', 'saved and read back');
    ok(P.dependsOn(m.f).includes(m.a.id) && P.dependsOn(m.f).includes(m.b.id), 'depends on both sketches');
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  let pass = 0, fail = 0;
  await runSheetLoftTests({ M, section: (s) => console.log(s), ok: (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } if (process.argv.includes('--verbose') && c) console.log('  ok ' + m); } });
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
