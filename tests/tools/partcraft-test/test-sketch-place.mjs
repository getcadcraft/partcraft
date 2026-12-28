#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-place.mjs — 0.16 MW.1584: a whole sketch moved and turned (sketch-place.js): the frame against the closed form,
 * an extrude and a cut on its face (mesh kernel and exact kernel), zero placement = no placement to the last bit, the file
 * (version, round trip, damaged values), the Code view text, links dropped, parameters.
 *   node tools/partcraft-test/test-sketch-place.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const nearV = (a, b, e = 1e-9) => a.every((x, i) => near(x, b[i], e));

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const V = await import(DEV + 'vec.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const SPL = await import(DEV + 'sketch-place.js');
const PP = await import(DEV + 'params-part.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

section('the frame');
const f0 = V.BASE_PLANES.top;
ok(SPL.placeFrame(f0, undefined) === f0 && SPL.placeFrame(f0, { u: 0, v: 0, w: 0, turn: 0 }) === f0, 'no placement and all zeros give the very same frame');
const fr = SPL.placeFrame(f0, { u: 10, v: 5, w: 4, turn: 30 });
const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
const expect = (a, b) => [0, 1, 2].map((k) => f0.o[k] + 10 * f0.x[k] + 5 * f0.y[k] + 4 * f0.n[k] + (c * a - s * b) * f0.x[k] + (s * a + c * b) * f0.y[k]);
for (const [a, b] of [[0, 0], [20, 15], [-20, 15], [-20, -15], [20, -15], [3, -7]]) ok(nearV(V.toWorld(fr, a, b), expect(a, b)), `point ${a},${b}: turn, then shift`);
ok(nearV(fr.n, f0.n) && near(V.dot(fr.x, fr.y), 0) && nearV(V.cross(fr.x, fr.y), f0.n), 'the frame stays square and the same way up');
ok(nearV(SPL.placeFrame(f0, { turn: 90 }).x, f0.y, 0), 'a quarter turn is exact');
ok(SPL.cleanPlace({ u: 'a' }) === null && SPL.cleanPlace({ w: Infinity }) === null && SPL.cleanPlace({ turn: 1e9 }) === null && SPL.cleanPlace([1]) === null && SPL.cleanPlace({ u: 2 }).v === 0, 'damaged numbers are refused, absent ones are 0');

// a fixed plane without x (the frame works x out again and the origin sits at the foot of the world origin)
const fixed = V.fixedFrame({ kind: 'fixed', o: [0, 0, 12], n: [0, 0, 1] });
const fx = SPL.placeFrame(fixed, { u: 7, turn: 45 });
ok(nearV(fx.o, V.add(fixed.o, V.mul(fixed.x, 7))) && near(V.dot(fx.x, fixed.x), Math.SQRT1_2) && near(fx.o[2], 12), 'a fixed plane without x: the placement comes after its frame');

// ------------------------------------------------------------- a part
function rectPart(plane = { kind: 'base', name: 'top' }) {
  const part = P.newPart('t');
  const sk = P.addFeature(part, 'sketch', { plane });
  S.addRect(sk.sketch, [-20, -15], [20, 15]);
  const ex = P.addFeature(part, 'extrude', { sketch: sk.id, depth: 10, end: 'blind', op: 'add' });
  const sk2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' } });
  S.addCircle(sk2.sketch, [0, 0], 3);
  const cut = P.addFeature(part, 'extrude', { sketch: sk2.id, depth: 4, end: 'blind', op: 'cut' });
  return { part, sk, ex, sk2, cut };
}
const corners = (r, id) => { const f = r.frames.get(id); return [[20, 15], [-20, 15], [-20, -15], [20, -15]].map(([a, b]) => V.toWorld(f, a, b)); };
const bbox = (st) => st.bbox;

section('mesh kernel');
const a = rectPart(), ra = K.regenerate(a.part, M, {});
ok([...ra.results.values()].every((r) => r.status === 'ok'), 'the plain part builds');
const b = rectPart(); b.sk.place = { u: 10, v: 5, w: 0, turn: 30 };
const rb = K.regenerate(b.part, M, {});
ok([...rb.results.values()].every((r) => r.status === 'ok'), 'the moved part builds, the cut on its face too');
const want = [[20, 15], [-20, 15], [-20, -15], [20, -15]].map(([x, y]) => expect(x, y).map((v, k) => v - 4 * f0.n[k]));
ok(corners(rb, b.sk.id).every((p, i) => nearV(p, want[i])), 'every profile point is where the closed form says');
ok(near(rb.stats.volume, ra.stats.volume, 1e-6 * ra.stats.volume), `the volume is the same (${ra.stats.volume} / ${rb.stats.volume})`);
const both = [...want, ...want.map((p) => V.add(p, V.mul(f0.n, 10)))];
ok([0, 1, 2].every((k) => near(bbox(rb.stats).min[k], Math.min(...both.map((p) => p[k])), 1e-4) && near(bbox(rb.stats).max[k], Math.max(...both.map((p) => p[k])), 1e-4)), 'the bounding box moved with the profile');
const w = rectPart(); w.sk.place = { u: 0, v: 0, w: 4, turn: 0 };
const rw = K.regenerate(w.part, M, {});
ok(nearV(rw.stats.bbox.min, V.add(ra.stats.bbox.min, V.mul(f0.n, 4)), 1e-6) && nearV(rw.stats.bbox.max, V.add(ra.stats.bbox.max, V.mul(f0.n, 4)), 1e-6), 'W 4 on a base plane lifts the extrude 4');
const z = rectPart(); z.sk.place = { u: 0, v: 0, w: 0, turn: 0 };
const rz = K.regenerate(z.part, M, {});
ok(Object.is(rz.stats.volume, ra.stats.volume) && JSON.stringify(rz.stats.bbox) === JSON.stringify(ra.stats.bbox) && Buffer.from(rz.mesh.positions.buffer).equals(Buffer.from(ra.mesh.positions.buffer)), 'a zero placement is no placement, to the last bit');
const fc = rectPart(); fc.sk2.place = { u: 6, v: 0, w: 0, turn: 0 };
const rfc = K.regenerate(fc.part, M, {});
ok(nearV(rfc.frames.get(fc.sk2.id).o, V.add(ra.frames.get(a.sk2.id).o, V.mul(ra.frames.get(a.sk2.id).x, 6))), 'a sketch on a face moves in the face, keeping its reference');

section('exact kernel reference (brep.js)');
const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
const oc = await occtInit({ print: () => {}, printErr: () => {} });
const ea = B.regenerateBrep(rectPart().part, oc, {}), eb = B.regenerateBrep(b.part, oc, {});
ok([...eb.results.values()].every((r) => r.status === 'ok'), 'the moved part builds');
ok(corners(eb, b.sk.id).every((p, i) => nearV(p, want[i])), 'the same profile points');
ok(near(eb.stats.volume, ea.stats.volume, 1e-6 * ea.stats.volume) && nearV(eb.stats.bbox.min, rb.stats.bbox.min, 1e-3) && nearV(eb.stats.bbox.max, rb.stats.bbox.max, 1e-3), 'same volume and box as the mesh kernel');

section('file');
ok(P.fileVersion(a.part) < 226 && P.fileVersion(b.part) === 226 && P.VERSION >= 226 && P.fileVersion(z.part) === P.fileVersion(a.part), 'only a moved sketch raises the file version');
const back = P.readPart(P.toJSON(b.part));
ok(JSON.stringify(back.features[0].place) === JSON.stringify(b.sk.place), 'saved and opened again');
ok(back.features[2].place === undefined, 'a sketch that was not moved has no placement');
const old = P.toJSON(a.part);
ok(!/"place"/.test(old) && JSON.stringify(P.readPart(old).features) === JSON.stringify(P.readPart(P.toJSON(P.readPart(old))).features), 'a file without placements loads and saves unchanged');
const bad = JSON.parse(P.toJSON(b.part)); bad.features[0].place.u = 'ten';
let threw = ''; try { P.readPart(bad); } catch (e) { threw = e.message; }
ok(/position/.test(threw), 'a damaged placement is refused with words');

section('Code view text');
const SC = await import(DEV + 'script.js');
const toText = SC.partToScript, fromText = SC.scriptToPart;
if (toText && fromText) {
  const t = toText(b.part), text = typeof t === 'string' ? t : t.text;
  ok(/^  place 10 5 0 30$/m.test(text), 'the sketch writes its place line');
  const r = fromText(text), rp = r.part || r;
  ok(JSON.stringify(rp.features[0].place) === JSON.stringify(b.sk.place), 'and reads it back');
} else ok(false, 'script.js entry points found: ' + Object.keys(SC).join(' '));

section('links');
const l = rectPart();
const line = l.sk2.sketch.entities.length;
const pid = S.addLine(l.sk2.sketch, [1, 1], [4, 1]).id;
S.byId(l.sk2.sketch, pid).proj = { faces: ['f2.end', 'f2.side:l1'], at: [0, 0, 10] };
S.addConstraint(l.sk2.sketch, 'fix', [pid]);
const pid2 = S.addLine(l.sk2.sketch, [1, 2], [4, 2]).id;
S.byId(l.sk2.sketch, pid2).src = { sketch: l.sk.id, entity: 'l1' };
const n = SPL.linkCounts(l.sk2.sketch);
ok(n.model === 1 && n.sketches === 1 && n.total === 2 && line > 0, 'one line from the model and one from another sketch are counted');
const fixes = () => l.sk2.sketch.constraints.filter((k) => k.type === 'fix').length;
const before = fixes();
SPL.unlink(l.sk2.sketch);
ok(SPL.linkCounts(l.sk2.sketch).total === 0 && fixes() === before + 1, 'the links are dropped; the line without a fix relation gets one, the other keeps its own');
ok(SPL.refusal(l.sk) === '' && SPL.refusal({ type: 'sketch', linked: {} }) === 'linked' && SPL.refusal({ type: 'sketch', plane: { kind: 'round' } }) === 'round' && SPL.refusal(l.ex) === 'not_sketch', 'refusals: linked, round, not a sketch');

section('equations');
const e = rectPart(); e.sk.place = { u: 0, v: 0, w: 0, turn: 0 };
e.part.params = { vars: [{ name: 'gap', expr: '6' }], links: [{ target: e.sk.id + '.placeU', expr: 'gap*2' }] };
const errs = PP.applyPartParams(e.part);
ok(e.sk.place.u === 12, 'an equation drives U (' + JSON.stringify(errs.errors || errs) + ')');
const er = P.readPart(P.toJSON(e.part));
ok(er.features[0].place.u === 12 && er.params.links[0].target === e.sk.id + '.placeU', 'and survives the file');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
