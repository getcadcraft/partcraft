#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-sheet-form-bend.mjs — MW.1676: a form from a body (sheet-punch.js) and formed shapes across a bend (sheet-foldmap.js,
 *  sheet-mesh.js): closed solid, thickness through the shape, the flat pattern, refusals, the file.
 *  node tools/partcraft-test/test-sheet-form-bend.mjs [--verbose] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev') + '/';
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), U = await import(DEV + 'sheet-unfold.js');
const F = await import(DEV + 'sheet-form.js'), PU = await import(DEV + 'sheet-punch.js'), FM = await import(DEV + 'sheet-foldmap.js');
const FO = await import(DEV + 'sheet-forms-own.js'), X = await import(DEV + 'export.js'), C = await import(DEV + 'sheet-check.js');
const { default: Module } = await import(path.resolve(DEV, '../../../vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (part) => K.regenerate(part, M, { checkpoints: false });
const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([, x]) => x.message).join('; ');
const front = { kind: 'base', name: 'front' };
const volume = (r) => r.stats.volume;
const rd = (text) => { const x = P.readPart(text); return x.part || x; };

/** The Goal's Part A: a rounded bar 20 long, 6 wide, 3 high (a half round extruded), standing on its flat face. */
function barPart() {
  const part = P.newPart('Bar');
  const sk = S.newSketch();
  const a = S.addPoint(sk, 3, 0), b = S.addPoint(sk, -3, 0);
  const ida = a.id || a, idb = b.id || b;
  S.addArc(sk, [0, 0], ida, idb); S.addLine(sk, idb, ida);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 20 });
  return part;
}
const bar = barPart(), rbar = build(bar);
ok(!why(rbar), 'the bar builds: ' + why(rbar));
const cap = PU.capturePunch(rbar.mesh);
ok(cap.punch && !cap.error, 'the bar is captured: ' + cap.error);
const punch = cap.punch;
punch.from = null;
{
  const L = PU.punchLocal(punch);
  ok(near(L.size[0], 20, 0.02) && near(L.size[1], 6, 0.02) && near(L.height, 3, 0.02), 'stands on its flat face, 20 × 6 × 3: ' + [L.size, L.height]);
  ok(PU.punchProblem(punch, 1) === null, 'and presses a 1 mm sheet: ' + PU.punchProblem(punch, 1));
}
const ends = PU.punchFaces(punch, PU.punchLocal(punch).verts).filter((f) => Math.abs(PU.punchLocal(punch).faces.find((x) => x.g === f.g).n[0]) > 0.99).map((f) => f.g);
ok(ends.length === 2, 'two end faces: ' + ends);

/** The Goal's Part B: a 100 × 60 base wall t thick with one edge flange 30 high on its far edge, and a sketch of points. */
function plate(points, form, { angle = 90, t = 1, length = 30, r = 1 } = {}) {
  const part = P.newPart('Form');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const top = sk.entities.filter((e) => e.type === 'line')[2].id;
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t, r, k: 0.44 });
  const fl = P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${top}`], at: [50, 60, t] }, angle, length });
  const pk = S.newSketch(); for (const [x, y] of points) S.addPoint(pk, x, y);
  const ps = P.addFeature(part, 'sketch', { plane: front, sketch: pk });
  const f = form ? P.addFeature(part, 'sheetform', { sketch: ps.id, ...F.formDefaults(form.shape || 'dimple', t), ...form }) : null;
  return { part, base, fl, ps, f };
}
const onBend = (form, opts = {}) => { const q = plate([], null, opts); q.f = P.addFeature(q.part, 'sheetform', { sketch: q.ps.id, ...F.formDefaults(form.shape || 'dimple', opts.t || 1), ...F.bendPlaceDefaults(), bend: q.fl.id + '.0', from: 50, ...form }); return q; };

console.log('== three raised bars on the base wall');
const plain = plate([], null), r0 = build(plain.part), v0 = volume(r0), flat0 = U.flatFromRegen(plain.part, r0);
ok(!why(r0), 'plate builds: ' + why(r0));
const q = plate([[20, 30], [50, 30], [80, 30]], { shape: 'body', punch, angle: 90 });
let r = build(q.part);
ok(!why(r), 'three bars build: ' + why(r));
ok(r.stats.bodies === 1, 'one solid: ' + r.stats.bodies);
ok(Math.abs(volume(r) - v0) < 3 * (20 * 6), `volume change small: ${(volume(r) - v0).toFixed(1)}`);
let fl = U.flatFromRegen(q.part, r);
ok(fl.forms?.length === 3 && near(fl.area, flat0.area, 0.05) && fl.segs.length === flat0.segs.length, `the sheet is whole in the flat: ${fl.forms?.length} ${fl.area} vs ${flat0.area}, ${fl.segs.length}/${flat0.segs.length}`);
function runs(res, o, d) {   // the distances along the ray o + k·d where it crosses the surface
  const P0 = res.mesh.positions, I = res.mesh.indices, hits = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => [P0[I[k + j] * 3], P0[I[k + j] * 3 + 1], P0[I[k + j] * 3 + 2]]);
    const e1 = sub(b, a), e2 = sub(c, a), pv = cr(d, e2), det = dt(e1, pv);
    if (Math.abs(det) < 1e-12) continue;
    const tv = sub(o, a), u = dt(tv, pv) / det, qv = cr(tv, e1), v = dt(d, qv) / det;
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
    hits.push(dt(e2, qv) / det);
  }
  return hits.sort((x, y) => x - y).filter((v, i, a) => !i || v - a[i - 1] > 1e-5);
}
// the wall through the crown (straight up) and through the side of the round (out along the 45° radius): a bar turned 90° runs along y
const thick = (hits) => (hits.length >= 2 ? hits[hits.length - 1] - hits[hits.length - 2] : NaN);
{
  const up = runs(r, [50, 30.01, -10], [0, 0, 1]), down = runs(r, [50, 30.01, 10], [0, 0, -1]);
  const t1 = up.length === 2 ? up[1] - up[0] : NaN;
  ok(near(t1, 1, 0.05), 'thickness through the crown within 5 %: ' + t1 + ' ' + up.map((x) => x - 10) + ' ' + down);
  const s = Math.SQRT1_2, side = runs(r, [50, 30.01, 0.001], [s, 0, -s]).concat(runs(r, [50, 30.01, 0.001], [s, 0, s]).map((x) => x)).filter((x) => x > 0);
  const zs = runs(r, [50, 30.01, 0], [s, 0, -s]).filter((x) => x > 0), zp = runs(r, [50, 30.01, 0], [s, 0, s]).filter((x) => x > 0);
  const wall = zp.length >= 2 ? zp[1] - zp[0] : zs[1] - zs[0];
  ok(near(wall, 1, 0.08), 'and across the leaning side: ' + wall);
}
ok(r.stats.bbox.max[2] > 3.9 || r.stats.bbox.min[2] < -2.9, 'the bars stand out: ' + JSON.stringify([r.stats.bbox.min[2], r.stats.bbox.max[2]]));
{
  const other = plate([[20, 30]], { shape: 'body', punch, angle: 30, flip: true }), ro = build(other.part);
  ok(!why(ro) && ro.stats.bodies === 1, 'turned by 30° and flipped: ' + why(ro));
  const fo = U.flatFromRegen(other.part, ro);
  ok(near(fo.area, flat0.area, 0.05), 'the flat stays whole flipped: ' + fo.area + ' vs ' + flat0.area);
}

console.log('== a face that cuts through');
{
  const th = plate([[50, 30]], { shape: 'body', punch: { ...punch, through: [ends[0]] } }), rt = build(th.part);
  ok(!why(rt) && rt.stats.bodies === 1, 'builds: ' + why(rt));
  const ft = U.flatFromRegen(th.part, rt);
  ok(ft.slits?.length === 1 && near(Math.hypot(ft.slits[0].a[0] - ft.slits[0].b[0], ft.slits[0].a[1] - ft.slits[0].b[1]), 6, 0.05), 'one cut line 6 long in the flat: ' + JSON.stringify(ft.slits));
  ok(near(ft.area, flat0.area, 0.05), 'and the sheet stays whole: ' + ft.area);
  const closed = plate([[50, 30]], { shape: 'body', punch }), rc = build(closed.part);
  ok(volume(rt) < volume(rc) - 5, `the end is open: ${volume(rt)} < ${volume(rc)}`);
}

console.log('== a pyramid punch, and the refusals');
function meshPunch(solid) { const gm = solid.getMesh(); const res = { positions: new Float32Array(gm.vertProperties), indices: new Uint32Array(gm.triVerts) };
  const n = [], tf = [];
  for (let k = 0; k < res.indices.length; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((d) => res.positions[res.indices[k + j] * 3 + d])); const u = [0, 1, 2].map((d) => b[d] - a[d]), v = [0, 1, 2].map((d) => c[d] - a[d]); const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x), key = x.map((y) => Math.round(y / l * 1e3)).join(); let i = n.indexOf(key); if (i < 0) i = n.push(key) - 1; tf.push(i); }
  res.triFace = tf; const c = PU.capturePunch(res); c.punch.from = null; return c.punch; }
const pyramid = meshPunch(M.Manifold.hull([[-5, -5, 0], [5, -5, 0], [5, 5, 0], [-5, 5, 0], [-1, -1, 4], [1, -1, 4], [1, 1, 4], [-1, 1, 4]]));
{
  const p = plate([[50, 30]], { shape: 'body', punch: pyramid }), rp = build(p.part);
  ok(!why(rp) && rp.stats.bodies === 1, 'the pyramid builds: ' + why(rp));
  const up = runs(rp, [50.01, 30.02, -10], [0, 0, 1]);
  ok(up.length === 2 && near(up[1] - up[0], 1, 0.05), 'thickness at its top: ' + up);
  const side = runs(rp, [53.01, 30.02, -10], [0, 0, 1]), leaning = (side[1] - side[0]) * Math.cos(Math.atan2(4, 4));
  ok(side.length === 2 && near(leaning, 1, 0.07), 'thickness across the 45° side: ' + leaning);
  const fp = U.flatFromRegen(p.part, rp);
  ok(near(fp.area, flat0.area, 0.05), 'flat whole: ' + fp.area);
}
{ // a punch that is not convex (an L): the Minkowski sum, not the hull
  const ell = meshPunch(M.Manifold.union([M.Manifold.cube([20, 6, 2.5]), M.Manifold.cube([6, 16, 2.5])]));
  const p = plate([[50, 30]], { shape: 'body', punch: ell }), t0 = Date.now(), rp = build(p.part);
  ok(!why(rp) && rp.stats.bodies === 1 && Date.now() - t0 < 20000, `the L builds: ${why(rp)} in ${Date.now() - t0} ms`);
  if (!why(rp)) {
    const L = PU.punchLocal(ell), fp = U.flatFromRegen(p.part, rp);
    ok(near(fp.area, flat0.area, 0.05), 'flat whole: ' + fp.area + ' ' + L.size);
    const up = runs(rp, [50 - L.size[0] / 2 + 3.01, 30 - L.size[1] / 2 + 3.02, -10], [0, 0, 1]);
    ok(up.length === 2 && near(up[1] - up[0], 1, 0.05), 'thickness through it: ' + up);
  }
}
const refused = (form, pts = [[50, 30]], o = {}) => why(build(plate(pts, form, o).part));
{
  const mush = meshPunch(M.Manifold.hull([[-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0], [-4, -4, 2], [4, -4, 2], [4, 4, 2], [-4, 4, 2], [0, 0, 3]]));
  const under = { ...mush, rest: PU.defaultRest(mush) };
  const bottom = PU.punchFaces(mush).find((f) => f.flat && f.n[2] < -0.99); under.rest = bottom.g;
  ok(/undercut/.test(refused({ shape: 'body', punch: under })), 'an undercut: ' + refused({ shape: 'body', punch: under }));
  ok(/too tall/.test(refused({ shape: 'body', punch: meshPunch(M.Manifold.cube([8, 8, 6])) })), 'too tall');
  ok(/twice the sheet/.test(refused({ shape: 'body', punch: meshPunch(M.Manifold.cube([8, 1.5, 0.5])) })), 'too narrow');
  const open = { ...punch, i: punch.i.slice(3), g: punch.g.slice(1) };
  ok(/closed solid/.test(refused({ shape: 'body', punch: open })), 'not closed: ' + refused({ shape: 'body', punch: open }));
  const curved = PU.punchFaces(punch).find((f) => !f.flat);
  ok(/flat/.test(refused({ shape: 'body', punch: { ...punch, rest: curved.g } })), 'rest face not flat');
  ok(/cuts through/.test(refused({ shape: 'body', punch: { ...punch, through: [punch.rest] } })), 'through = rest');
  ok(/Pick a body/.test(refused({ shape: 'body', punch: null })), 'no body picked');
  ok(/overlap|other|shape/i.test(refused({ shape: 'body', punch }, [[50, 30], [52, 30]])), 'two over each other');
  ok(refused({ shape: 'body', punch }, [[97, 30]]) !== '', 'off the wall');
}

console.log('== the file, and saved as a form');
{
  const text = P.toJSON(q.part), j = JSON.parse(text);
  ok(j.version === 243 && !j.ownForms, 'file version 243: ' + j.version);
  const back = rd(text), rb = build(back);
  ok(!why(rb) && near(volume(rb), volume(r), 1e-3), 'round trip builds the same: ' + why(rb));
  FO.resetForms();
  const saved = FO.saveForm({ name: 'Bar 20', punch, note: '' });
  ok(saved.ok, 'saved as a form: ' + saved.error);
  const list = FO.listText();
  ok(JSON.parse(list).version === 2 && FO.readListText(list).forms?.[0].punch, 'the list file says version 2 and reads back');
  const own = plate([[50, 30]], { shape: 'body', punch: FO.getForm('Bar 20').punch, form: 'Bar 20' }), t2 = P.toJSON(own.part);
  ok(JSON.parse(t2).ownForms?.[0].name === 'Bar 20', 'the part carries the form');
  FO.resetForms();
  const elsewhere = rd(t2), re = build(elsewhere);
  ok(!why(re) && FO.getForm('Bar 20')?.punch, 'and builds with no list: ' + why(re));
  ok(JSON.parse(P.toJSON(plate([[50, 30]], {}).part)).version === 125, 'a plain dimple still says 125');
}

console.log('== the fold map and its inverse');
{
  const rs = build(plain.part), st = rs.sheetmetal.get(plain.fl.id), bend = st.pieces.find((p) => p.k === 'bend');
  let worst = 0;
  for (const inside of [true, false]) for (const x of [3, 50]) for (const y of [-4, -0.1, 0.05, bend.ba / 2, bend.ba * 0.77, bend.ba + 0.2, bend.ba + 9]) for (const z of [0, 0.5, 1, 1.6]) {
    const back = FM.unfoldMap(bend, FM.foldMap(bend, [x, y, z], 1, inside), 1, inside);
    worst = Math.max(worst, Math.hypot(back[0] - x, back[1] - y, back[2] - z));
  }
  ok(worst < 1e-6, 'agree to 1e-6: ' + worst);
}

console.log('== each shape across a bend');
const SHAPES = [['dimple', { diameter: 8 }], ['emboss', {}], ['louver', { angle: 90, length: 14 }], ['bridge', { angle: 90, length: 14 }], ['knockout', { diameter: 12 }], ['lance', { angle: 90 }], ['flange', {}], ['own', { loops: [[[-5, -3], [5, -3], [5, 0], [0, 4], [-5, 0]]] }], ['body', { punch, angle: 90 }]];
for (const angle of [90, 120, 45]) {
  const base = plate([], null, { angle }), rb = build(base.part), fb = U.flatFromRegen(base.part, rb);
  for (const [shape, extra] of SHAPES) {
    const b = onBend({ shape, ...extra }, { angle }), rs = build(b.part), tag = `${shape} at ${angle}°`;
    const w = why(rs);
    ok(!w && rs.stats.bodies === (shape === 'knockout' ? rs.stats.bodies : 1), `${tag}: ${w || 'bodies ' + rs.stats.bodies}`);
    if (w) continue;
    const f2 = U.flatFromRegen(b.part, rs);
    const fm = f2.forms?.[0], line = f2.bends[0];
    ok(fm && fm.onBend, `${tag}: in the flat`);
    if (!fm) continue;
    if (shape === 'flange') ok(f2.area < fb.area && f2.area > fb.area - 40, `${tag}: a real hole in the flat: ${fb.area - f2.area}`);
    else if (shape !== 'knockout') ok(near(f2.area, fb.area, 0.2), `${tag}: the sheet is whole: ${f2.area} vs ${fb.area}`);
    const side = (p) => (line.b[0] - line.a[0]) * (p[1] - line.a[1]) - (line.b[1] - line.a[1]) * (p[0] - line.a[0]);
    ok(fm.outline.some((p) => side(p) > 1) && fm.outline.some((p) => side(p) < -1), `${tag}: the mark straddles the bend line`);
  }
}
{
  const b = onBend({ shape: 'dimple' }), rs = build(b.part), bend = rs.sheetmetal.get(b.f.id).pieces.find((p) => p.k === 'bend');
  // through the middle of the dimple: a ray from the bend's axis outward through the middle of the round
  const mid = FM.foldMap(bend, [50 - 0, bend.ba / 2, 0], 1, false), axis = [0, 1, 2].map((k) => bend.sec.o[k] + bend.sec.e[k] * (mid[0] === undefined ? 0 : 0) + bend.sec.v[k] * bend.r3);
  const s = (mid[0] - bend.sec.o[0]) * bend.sec.e[0] + (mid[1] - bend.sec.o[1]) * bend.sec.e[1] + (mid[2] - bend.sec.o[2]) * bend.sec.e[2];
  const from = [0, 1, 2].map((k) => axis[k] + bend.sec.e[k] * (s + 0.013)), d0 = [0, 1, 2].map((k) => mid[k] - axis[k] - bend.sec.e[k] * s), l = Math.hypot(...d0), d = d0.map((x) => x / l);
  const hits = runs(rs, from, d).filter((x) => x > 0);
  ok(hits.length >= 2 && near(hits[1] - hits[0], 1, 0.08), 'thickness through a dimple on the round: ' + hits);
  const rb = build(plain.part);
  ok(rs.stats.bbox.min[0] === rb.stats.bbox.min[0] && near(rs.stats.bbox.max[0], rb.stats.bbox.max[0]), 'the box along the bend is unchanged');
}
{
  const row = onBend({ shape: 'dimple', count: 3, spacing: 'even' }), rr = build(row.part);
  ok(!why(rr) && U.flatFromRegen(row.part, rr).forms.length === 3, 'a row of three: ' + why(rr));
  const dist = onBend({ shape: 'dimple', count: 3, spacing: 15, from: 20 }), rd2 = build(dist.part);
  const xs = U.flatFromRegen(dist.part, rd2).forms.map((f) => f.centre[0]);
  ok(xs.length === 3 && near(Math.abs(xs[1] - xs[0]), 15, 1e-6), 'a row at 15: ' + xs);
  const across = onBend({ shape: 'dimple', across: 2 }), ra = build(across.part);
  ok(!why(ra), 'offset across: ' + why(ra));
  const inner = onBend({ shape: 'dimple', flip: true, depth: 1, diameter: 6 }, { r: 3 }), ri = build(inner.part);
  ok(!why(ri), 'raised inward with a radius of 3: ' + why(ri));
  // a sketch point on the flat strip is a place too
  const pt = plate([[50, 60.5]], { shape: 'dimple' }, { angle: 90 }), rpt = build(pt.part);
  ok(!why(rpt) && U.flatFromRegen(pt.part, rpt).forms[0]?.onBend, 'a sketch point on the bend: ' + why(rpt));
}
{
  // the shape follows the bend: angle, leg and thickness changed
  const b = onBend({ shape: 'body', punch, angle: 90 });
  let rs = build(b.part);
  b.fl.angle = 120; b.fl.length = 40;
  b.part.features.find((f) => f.type === 'sheetbase').t = 1.5;
  b.fl.edge.at = [50, 60, 1.5];
  rs = build(b.part);
  ok(!why(rs), '120°, leg 40, sheet 1.5: ' + why(rs));
  const t2 = P.toJSON(b.part);
  ok(JSON.parse(t2).version === 243 && !why(build(rd(t2))) && rd(t2).features.at(-1).bend === b.fl.id + '.0', 'the file keeps the bend');
  b.f.suppressed = true;
  ok(!why(build(b.part)), 'suppressed');
  const chk = C.checkSheetMetal(b.part, build(b.part));
  ok(Array.isArray(chk.items), 'check sheet runs');
}
{
  const say = (form, o) => why(build(onBend(form, o).part));
  ok(/wider than the bend/.test(say({ shape: 'body', punch, from: 5 })), 'past the end of the bend: ' + say({ shape: 'body', punch, from: 5 }));
  ok(/flat length/.test(say({ shape: 'body', punch, angle: 90 }, { length: 6 })), 'past the leg: ' + say({ shape: 'body', punch, angle: 90 }, { length: 6 }));
  ok(/inside of the bend/.test(say({ shape: 'dimple', flip: true })), 'too deep inward');
  ok(/30° to 150°/.test(say({ shape: 'dimple' }, { angle: 20 })), 'angle out of range');
  ok(/pick the bend/.test(say({ shape: 'dimple', bend: null })), 'no bend picked');
  ok(/gone/.test(say({ shape: 'dimple', bend: 'f2.7' })), 'bend gone: ' + say({ shape: 'dimple', bend: 'f2.7' }));
  ok(/overlap/.test(say({ shape: 'dimple', count: 2, spacing: 3 })), 'a row that overlaps itself: ' + say({ shape: 'dimple', count: 2, spacing: 3 }));
  const g = plate([], null);
  P.addFeature(g.part, 'sheetgusset', { bend: g.fl.id + '.0', width: 6, reach: 8 });
  P.addFeature(g.part, 'sheetform', { sketch: g.ps.id, ...F.formDefaults('dimple'), ...F.bendPlaceDefaults(), bend: g.fl.id + '.0', from: 25 });
  ok(!why(build(g.part)), 'beside a gusset: ' + why(build(g.part)));
  g.part.features.at(-1).from = 50;
  ok(/overlap/.test(why(build(g.part))), 'on a gusset is refused: ' + why(build(g.part)));
  const bad = onBend({ shape: 'dimple' }), rbad0 = build(bad.part);
  bad.fl.angle = 20;
  const chk = C.checkSheetMetal(bad.part, build(bad.part));
  ok(!why(rbad0) && chk.items.some((i) => i.code === 'form-bend'), 'check sheet says the shape no longer fits: ' + chk.items.map((i) => i.code));
  const d = onBend({ shape: 'dimple' }), dxf = X.dxfFlat(U.flatFromRegen(d.part, build(d.part))).text ?? X.dxfFlat(U.flatFromRegen(d.part, build(d.part)));
  ok(String(dxf).includes('FORMS') && /CIRCLE\s+8\s+FORMS/.test(String(dxf)), 'the DXF has the shape on layer FORMS');
}
console.log('== every kind of bend that takes a shape');
function baseWall() {
  const part = P.newPart('K'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const b = P.addFeature(part, 'sheetbase', { sketch: s.id, t: 1, r: 1, k: 0.44 });
  return { part, b, top: sk.entities.filter((e) => e.type === 'line')[2].id, right: sk.entities.filter((e) => e.type === 'line')[1].id };
}
function press(part, fid, extra = {}) {
  const pk = S.newSketch(); const ps = P.addFeature(part, 'sketch', { plane: front, sketch: pk });
  return P.addFeature(part, 'sheetform', { sketch: ps.id, ...F.formDefaults('dimple'), ...F.bendPlaceDefaults(), bend: fid + '.0', from: 30, ...extra });
}
function report(name, part, f) {
  const r = build(part), w = why(r), fl = w ? null : U.flatFromRegen(part, r);
  ok(!w && r.stats.bodies === 1 && fl.forms.length === 1 && fl.forms[0].onBend, `${name}: ${w || 'one solid, one mark on the bend'}`);
}
{ // sketched bend
  const { part, b } = baseWall(); const l = S.newSketch(); S.addLine(l, [-5, 35], [105, 35]);
  const ls = P.addFeature(part, 'sketch', { plane: front, sketch: l });
  const bd = P.addFeature(part, 'sheetbend', { sketch: ls.id, angle: 90 });
  report('sketched bend', part, press(part, bd.id));
}
{ // miter
  const { part, b, top, right } = baseWall();
  const m = P.addFeature(part, 'sheetmiter', { edges: [{ faces: [`${b.id}.end`, `${b.id}.side:${top}`], at: [50, 60, 1] }, { faces: [`${b.id}.end`, `${b.id}.side:${right}`], at: [100, 30, 1] }], angle: 90, length: 20 });
  report('miter flange', part, press(part, m.id));
}
{ // contour flange
  const { part, b, top } = baseWall(); const l = S.newSketch();
  const a = S.addLine(l, [60, 1], [60, 12]); S.addLine(l, a.p2 ?? [60, 12], [72, 12]);
  const ls = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: l });
  const c = P.addFeature(part, 'sheetcontour', { sketch: ls.id, edge: { faces: [`${b.id}.end`, `${b.id}.side:${top}`], at: [50, 60, 1] } });
  report('contour flange', part, press(part, c.id));
}
{ // a converted solid (a rounded L)
  const part = P.newPart('L'); const s = S.newSketch(); const ri = 1, c = ri + 2;
  const a = S.addLine(s, [0, 30], [0, c]); const o = S.addArc(s, [c, c], a.p2, [c, 0]); const b = S.addLine(s, o.e, [40, 0]); const d0 = S.addLine(s, b.p2, [40, 2]); const d = S.addLine(s, d0.p2, [c, 2]);
  const i = S.addArc(s, [c, c], [2, c], d.p2); const g = S.addLine(s, i.s, [2, 30]); S.addLine(s, g.p2, a.p1);
  const sk = P.addFeature(part, 'sketch', { plane: front, sketch: s }); P.addFeature(part, 'extrude', { sketch: sk.id, depth: 50 });
  const r0 = build(part); const f = r0.faces.filter((x) => x.type === 'plane' && x.n[1] < -0.999).sort((x, y) => y.area - x.area)[0];
  const cv = P.addFeature(part, 'sheetconvert', { face: { name: f.name, at: f.at }, r: 2, k: 0.44 });
  const sh = press(part, cv.id, { from: 25, diameter: 8, depth: 2 });
  report('converted', part, sh);
  cv.bendR = 3; report('converted, new radius 3', part, sh);
}
{ // a point on the flat pattern's bend line is the middle of the round
  const rs = build(plain.part), bend = rs.sheetmetal.get(plain.fl.id).pieces.find((p) => p.k === 'bend');
  const mid = FM.foldMap(bend, [50, bend.ba / 2, 0], 1, false), back = FM.unfoldMap(bend, mid, 1, false);
  const { o, u, v } = bend.sec, d = [mid[0] - o[0], mid[1] - o[1], mid[2] - o[2]], du = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], dv = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
  ok(near(Math.atan2(du, bend.r3 - dv), bend.theta / 2, 1e-6) && near(back[1], bend.ba / 2, 1e-6), 'the bend line is the middle of the round');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
