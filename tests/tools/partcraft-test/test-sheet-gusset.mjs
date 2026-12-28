#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-sheet-gusset.mjs — a gusset pressed across a bend (0.16; sheet-gusset.js, sheet-mesh.js sheetgusset, sheet-unfold.js):
 *  one solid, the wall keeps its thickness, the outside box does not move, places along the bend, every refusal, the flat and the DXF,
 *  the check, the file and an older reader. Light (a 100 × 60 plate).  node tools/partcraft-test/test-sheet-gusset.mjs [--verbose] */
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
const C = await import(DEV + 'sheet-check.js'), G = await import(DEV + 'sheet-gusset.js'), X = await import(DEV + 'export.js');
const { default: Module } = await import(path.resolve(DEV, '../../../vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (part) => K.regenerate(part, M, { checkpoints: false });
const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([, x]) => x.message).join('; ');
const front = { kind: 'base', name: 'front' };

/** 100 × 60 base flange, thickness th, radius r, an edge flange on the long edge y = 60, then a gusset. */
function make({ th = 1.5, r = 2, length = 30, angle = 90, flip = false, gusset = {} , none = false} = {}) {
  const part = P.newPart('Gusset');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const top = sk.entities.filter((e) => e.type === 'line')[2].id;
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t: th, r, k: 0.44 });
  const fl = P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${top}`], at: [50, 60, th] }, angle, length, flip });
  const g = none ? null : P.addFeature(part, 'sheetgusset', { ...G.gussetDefaults(), bend: fl.id + '.0', count: 1, ...gusset });
  return { part, base, fl, g };
}

for (const flip of [false, true]) for (const style of ['flat', 'round']) {
  console.log(`== one ${style} gusset on a 90° flange${flip ? ' bent the other way' : ''}`);
  const plain = build(make({ none: true, flip }).part), t = make({ flip, gusset: { style } }), r = build(t.part);
  ok(!why(plain) && !why(r), 'builds: ' + why(plain) + why(r));
  ok(r.stats.bodies === 1, 'one solid: ' + r.stats.bodies);
  const sh = G.gussetShape(2, Math.PI / 2, { ...G.gussetDefaults(), style }, 1.5);
  ok(Math.abs(r.stats.volume - plain.stats.volume) < 0.02 * sh.added + 0.05, `volume moves ${(r.stats.volume - plain.stats.volume).toFixed(3)} of the gusset's ${sh.added.toFixed(2)}`);
  for (const k of ['min', 'max']) for (let i = 0; i < 3; i++) ok(near(r.stats.bbox[k][i], plain.stats.bbox[k][i], 1e-3), `bounding box ${k}${i} unchanged (${r.stats.bbox[k][i]} ${plain.stats.bbox[k][i]})`);
  ok(sh.c > 0.5 && sh.c < 1, 'the dent is narrower than the rib: ' + sh.c.toFixed(3));
}

console.log('== places and the flat');
const row = make({ gusset: { count: 3 } }), rr = build(row.part);
ok(!why(rr), 'a row of three: ' + why(rr));
ok(rr.stats.bodies === 1, 'one solid');
const bendOf = (regen, part) => U.sheetState(part, regen).state.pieces.find((p) => p.k === 'bend');
const at = (regen, part) => bendOf(regen, part).gussets.map((g) => g.s);
ok(at(rr, row.part).every((s, i) => near(s, 25 * (i + 1), 1e-9)), 'even places: ' + at(rr, row.part));
const plain = make({ none: true }), pr = build(plain.part), flat0 = U.flatFromRegen(plain.part, pr), flat = U.flatFromRegen(row.part, rr);
ok(near(flat.area, flat0.area, 1e-6 * flat0.area), `the flat stays whole: ${flat.area} = ${flat0.area}`);
ok(flat.segs.length === flat0.segs.length, `one outline as without: ${flat.segs.length} = ${flat0.segs.length}`);
ok(flat.bends.length === 1 && near(flat.bends[0].a[0], flat0.bends[0].a[0], 1e-6) && near(flat.bends[0].b[0], flat0.bends[0].b[0], 1e-6), 'the bend line is as before');
ok(flat.forms.length === 3 && flat.forms.every((f) => f.kind === 'gusset' && f.marks.length === 1), 'three marks');
const dxf = X.dxfFlat(flat, () => 'note');
const text = typeof dxf === 'string' ? dxf : dxf.text;
ok((text.match(/\r?\nFORMS\r?\n/g) || []).length >= 6, 'the DXF has them on FORMS');
const long = make({ th: 2, length: 50, gusset: { count: 3 } }), lr = build(long.part);
ok(!why(lr), 'a longer flange and thicker sheet: ' + why(lr));
ok(at(lr, long.part).every((s, i) => near(s, 25 * (i + 1), 1e-9)) && bendOf(lr, long.part).gussets.every((g) => near(g.lp, 8 - 2, 1e-6)), 'same places and reach');
const ds = make({ gusset: { count: 3, spacing: 20, from: 10 } }), dr = build(ds.part);
ok(!why(dr) && at(dr, ds.part).every((s, i) => near(s, 10 + 20 * i)), 'a set distance: ' + why(dr) + (dr && at(dr, ds.part)));
const dsf = make({ gusset: { count: 2, spacing: 20, from: 10, flip: true } }), fr = build(dsf.part);
ok(!why(fr) && near(at(fr, dsf.part)[0], 90) && near(at(fr, dsf.part)[1], 70), 'from the other end');
for (const angle of [60, 120]) { const t = make({ angle, gusset: { count: 2 } }), r = build(t.part); ok(!why(r) && r.stats.bodies === 1, `a ${angle}° flange takes one: ${why(r)}`); const f = U.flatFromRegen(t.part, r), f0 = U.flatFromRegen(t.part, build(make({ angle, none: true }).part)); ok(f.forms.length === 2 && f.segs.length === 4, `flat at ${angle}°: ${f.segs.length} segments`); }

/** Where a ray meets the mesh: the distances along d, ascending. */
function hits(mesh, o, d) {
  const P0 = mesh.positions, I = mesh.indices, out = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let q = 0; q < I.length; q += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((x) => P0[I[q + k] * 3 + x]));
    const e1 = sub(b, a), e2 = sub(c, a), h = cr(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(o, a), u = dot(s, h) / det, qq = cr(s, e1), v = dot(d, qq) / det;
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
    out.push(dot(e2, qq) / det);
  }
  return out.sort((x, y) => x - y).filter((x, i, all) => !i || x - all[i - 1] > 1e-6);
}

console.log('== the wall through a gusset');
for (const th of [1.5, 2]) for (const style of ['flat', 'round']) {
  const t = make({ th, gusset: { count: 1, style } }), r = build(t.part), b = bendOf(r, t.part), g = b.gussets[0];
  const { o, e, u, v } = b.sec, h = b.theta / 2, K = [0, 1, 2].map((k) => o[k] + e[k] * g.s + u[k] * b.r3 * Math.tan(h)), bis = [0, 1, 2].map((k) => -Math.sin(h) * u[k] + Math.cos(h) * v[k]);
  const found = hits(r.mesh, K.map((c, k) => c + bis[k] * (g.H + 1)), bis.map((c) => -c));
  ok(found.length >= 2 && near(found[0], 1, 1e-4) && near(found[1] - found[0], th, 1e-3), `${style}, t ${th}: crest ${g.H.toFixed(3)} from the corner, wall ${(found[1] - found[0]).toFixed(4)}`);
}

console.log('== refusals');
const refused = (opts, re, msg) => { const t = make(opts), r = build(t.part), w = why(r); ok(re.test(w), `${msg}: ${w}`); return { t, r }; };
refused({ gusset: { bend: null } }, /Pick the bend/, 'no bend');
refused({ gusset: { bend: 'f3.7' } }, /no longer there/, 'a bend that is gone');
refused({ gusset: { reach: 40 } }, /EdgeFlange1.*at most/, 'reach past the flange names the wall');
refused({ gusset: { count: 30 } }, /overlap/, '30 at width 6 overlap');
refused({ angle: 150 }, /150 degrees/, 'a 150° flange');
refused({ angle: 45 }, /45 degrees/, 'a 45° flange');
refused({ gusset: { width: 120 } }, /do not fit/, 'wider than the bend');
refused({ gusset: { count: 3, spacing: 60, from: 5 } }, /do not fit/, 'a row longer than the bend');
refused({ gusset: { width: 4 } }, /too narrow/, 'narrower than 3 thicknesses');
refused({ gusset: { reach: 2.5 } }, /too short/, 'reach inside the bend');
const { t: short, r: sr } = refused({ length: 5 }, /at most/, 'flange of 5');
const chk = C.checkSheetMetal(short.part, sr);
ok(chk.items.some((i) => i.code === 'gusset' && i.featureId === short.g.id && i.name === 'BendGusset1'), 'the check names the gusset: ' + JSON.stringify(chk.items.map((i) => i.code)));
ok(!C.checkSheetMetal(row.part, rr).items.length, 'the check is clean on a good row: ' + JSON.stringify(C.checkSheetMetal(row.part, rr).items.map((i) => i.code)));
{ const t = make({ gusset: {} }); P.addFeature(t.part, 'sheetgusset', { ...G.gussetDefaults(), bend: t.fl.id + '.0' }); ok(/already there/.test(why(build(t.part))), 'two on the same place'); }

console.log('== suppress and the file');
row.g.suppressed = true; const off = build(row.part); ok(!why(off) && near(off.stats.volume, pr.stats.volume, 1e-6), 'suppressed: as without'); delete row.g.suppressed;
const json = P.toJSON(row.part), back = P.readPart(json), bf = back.features.find((f) => f.type === 'sheetgusset');
ok(JSON.parse(json).version === 180 && P.fileVersion(row.part) === 180, 'file version ' + JSON.parse(json).version);
ok(P.fileVersion(plain.part) < 180, 'a part without keeps its version');
ok(bf && bf.bend === row.g.bend && bf.count === 3 && bf.spacing === 'even' && bf.style === 'flat', 'round trip');
ok(!why(build(back)), 'the file builds');
const older = JSON.parse(json); older.version = P.VERSION + 1;
let said = ''; try { P.readPart(JSON.stringify(older)); } catch (e) { said = e.message; }
ok(/newer/i.test(said), 'a reader of a lower version refuses: ' + said);
const bad = JSON.parse(json); bad.features.find((f) => f.type === 'sheetgusset').count = 1e9;
let threw = false; try { P.readPart(JSON.stringify(bad)); } catch { threw = true; }
ok(threw, 'a silly count is refused on open');

console.log(`\n${fail ? 'FAILED' : 'ALL PASS'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
