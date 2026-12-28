#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-plate-outline.mjs — MW.1176: plate-outline.js on STEP files made by this app's own exact export (mesh kernel, manifold-3d,
 * in Node), read back by step/read.js, then checked by laser-check.js. Light: seconds.
 *   node tools/partcraft-test/test-plate-outline.mjs [--verbose] [--write <dir>]   --write keeps the STEP files (for the browser check)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
const W = process.argv.indexOf('--write'), OUT = W > 0 ? process.argv[W + 1] : null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const SE = await import(DEV + 'step-exact.js'), RD = await import(DEV + 'step/read.js');
const { plateOf } = await import(DEV + 'plate-outline.js');
const C = await import(REPO + '/lib/laser/laser-check.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };

const sketchOn = (part, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: front, sketch: s }); };
function solid(name, draw, depth, after) {
  const part = P.newPart(name);
  const sk = sketchOn(part, draw);
  P.addFeature(part, 'extrude', { sketch: sk.id, depth });
  after?.(part);
  const r = K.regenerate(part, M);
  const bad = [...r.results.values()].find((x) => x.status !== 'ok');
  if (bad) throw new Error(name + ': ' + bad.message);
  const text = SE.stepExact(r, name, { segments: 64 }).text;
  if (OUT) fs.writeFileSync(path.join(OUT, name + '.step'), text);
  const solids = RD.readStep(new TextEncoder().encode(text)).solids;
  solids.mesh = r.mesh;                      // the same body as facets only, with no surfaces
  return solids;
}
const slot = (s) => { S.addArc(s, [30, 21], [30, 22], [30, 20]); S.addLine(s, [30, 20], [50, 20]); S.addArc(s, [50, 21], [50, 20], [50, 22]); S.addLine(s, [50, 22], [30, 22]); };
const bracket = (s) => {
  S.addArc(s, [5, 5], [0, 5], [5, 0]); S.addLine(s, [5, 0], [30, 0]); S.addLine(s, [30, 0], [30, 2]); S.addLine(s, [30, 2], [5, 2]);
  S.addArc(s, [5, 5], [2, 5], [5, 2]); S.addLine(s, [2, 5], [2, 20]); S.addLine(s, [2, 20], [0, 20]); S.addLine(s, [0, 20], [0, 5]);
};
const list = (f) => f.map((q) => q.code + ' ' + (q.value === null ? '-' : Math.round(q.value * 1000) / 1000)).join(', ');
const check = (p, rules) => C.cutCheck({ shapes: [{ layer: 'plate', loops: p.loops, closed: true }] }, { name: 't', ...rules }, { thickness: p.thickness });
const extent = (p) => { const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (const l of p.loops) for (const q of l) { b.x0 = Math.min(b.x0, q.x); b.y0 = Math.min(b.y0, q.y); b.x1 = Math.max(b.x1, q.x); b.y1 = Math.max(b.y1, q.y); } return [b.x1 - b.x0, b.y1 - b.y0]; };

const plain = solid('plain', (s) => S.addRect(s, [0, 0], [100, 60]), 3);
const pp = plateOf(plain[0]);
ok(pp.ok && near(pp.thickness, 3) && pp.loops.length === 1 && pp.loops[0].length === 4 && near(extent(pp)[0], 100) && near(extent(pp)[1], 60), 'a plain plate 100 x 60 x 3: four corners, 3 thick: ' + JSON.stringify(pp).slice(0, 200));

const holed = solid('plate-holes', (s) => { S.addRect(s, [0, 0], [100, 60]); S.addCircle(s, [15, 30], 1.5); slot(s); }, 3);
ok(holed.length === 1, 'one body');
const hp = plateOf(holed[0]);
ok(hp.ok && near(hp.thickness, 3) && hp.loops.length === 3, 'a plate with a round hole and a slot: three outlines: ' + (hp.ok ? hp.loops.length + ' ' + JSON.stringify(hp.loops.map((l) => l.length)) : hp.why));
if (hp.ok) {
  ok(list(check(hp, { minHole: 3 }).findings) === 'hole-small 2', 'the hole 3 across is measured as round, not as a chord: at a 3 limit it passes (the slot 2 wide is listed): ' + list(check(hp, { minHole: 3 }).findings));
  const r = check(hp, { minHole: 3.1, minSlot: 2.1 });
  ok(list(r.findings) === 'hole-small 3, hole-small 2, slot-narrow 2', 'the values are exact: ' + list(r.findings));
  ok(near(r.findings[0].at[0], 15, 1e-6) && near(r.findings[0].at[1], 30, 1e-6), 'the hole is where it was drawn: ' + r.findings[0].at);
  ok(check(hp, { minHole: { xT: 2 } }).findings.some((f) => f.limit === 6), 'a limit written as 2 x thickness is 6 for this file');
}

// the same plate lying at an angle in space
const turn = (p, t = [7, -3, 11]) => { const a = 0.7, b = 0.4; const y1 = p[1] * Math.cos(a) - p[2] * Math.sin(a), z1 = p[1] * Math.sin(a) + p[2] * Math.cos(a); return [p[0] * Math.cos(b) - y1 * Math.sin(b) + t[0], p[0] * Math.sin(b) + y1 * Math.cos(b) + t[1], z1 + t[2]]; };
const tilted = (s) => {
  const P2 = Float64Array.from(s.positions);
  for (let i = 0; i < P2.length; i += 3) P2.set(turn([P2[i], P2[i + 1], P2[i + 2]]), i);
  return { ...s, positions: P2, surfs: s.surfs.map((q) => q && { ...q, ...(q.o ? { o: turn(q.o) } : {}), ...(q.d ? { d: turn(q.d, [0, 0, 0]) } : {}), ...(q.n ? { n: turn(q.n, [0, 0, 0]) } : {}) }) };
};
const tp = plateOf(tilted(holed[0]));
ok(tp.ok && near(tp.thickness, 3, 1e-5) && tp.loops.length === 3 && near(Math.max(...extent(tp)), 100, 1e-5) && near(Math.min(...extent(tp)), 60, 1e-5), 'a plate lying at an angle is measured in its own plane: ' + (tp.ok ? extent(tp) : tp.why));
if (tp.ok) ok(list(check(tp, { minHole: 3.1, minSlot: 2.1 }).findings) === 'hole-small 3, hole-small 2, slot-narrow 2', 'with the same values: ' + list(check(tp, { minHole: 3.1, minSlot: 2.1 }).findings));

// facets only (no surfaces from the file): round edges are fitted back
const fp = plateOf({ positions: holed.mesh.positions, indices: holed.mesh.indices });
ok(fp.ok && fp.loops.length === 3, 'with triangles only, still a plate: ' + (fp.ok ? fp.loops.length : fp.why));
if (fp.ok) ok(list(check(fp, { minHole: 3 }).findings) === 'hole-small 2', 'facets on one circle become an arc again: ' + list(check(fp, { minHole: 3 }).findings));

const pocket = solid('pocket', (s) => S.addRect(s, [0, 0], [40, 40]), 20, (part) => {
  const k = sketchOn(part, (s) => S.addPoint(s, 20, 20));
  P.addFeature(part, 'hole', { sketch: k.id, reverse: true, kind: 'simple', d: 10, through: false, depth: 8 });
});
const po = plateOf(pocket[0]);
ok(!po.ok && po.why === 'not-plate', 'a block with a pocket is not a flat plate: ' + JSON.stringify(po).slice(0, 80));

const bent = solid('bent-bracket', bracket, 40);
const bp = plateOf(bent[0]);
ok(!bp.ok && bp.why === 'bent', 'an L bracket with a bend radius is a bent part: ' + JSON.stringify(bp).slice(0, 80));

const two = solid('two-bodies', (s) => { S.addRect(s, [0, 0], [50, 30]); S.addRect(s, [60, 0], [90, 30]); }, 2);
ok(two.length === 2 && two.every((b) => { const q = plateOf(b); return q.ok && near(q.thickness, 2); }), 'a part of two bodies: each body is its own plate: ' + two.length);

ok(plateOf({ positions: new Float64Array(0), indices: new Uint32Array(0) }).why === 'empty' && plateOf(null).why === 'empty', 'nothing is empty');
console.log(`plate-outline: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
