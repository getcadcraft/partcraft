#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-round.mjs — 0.16 MW.1526: a sketch placed on a cylinder or a cone (sketch-round.js; plane kind 'round'), in Node with manifold-3d:
 * the flat outline and seam, the map both ways, the wrapped curves' chord error, Emboss cut / raised from such a sketch (where the sketch shows),
 * a diameter change, the refusal of Extrude and Revolve, a mirrored part, save and open, damaged files.
 *   node tools/partcraft-test/test-sketch-round.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const FONTS = path.join(REPO, 'public_html/assets/vendor/liberation-fonts/current/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const say = (m) => { if (VERBOSE) console.log('       ' + m); };
const section = (t) => console.log('\n== ' + t);
const rel = (a, b, r) => Math.abs(a - b) <= r * Math.max(1e-12, Math.abs(b));

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const TF = await import(DEV + 'text-font.js');
const PR = await import(DEV + 'print3d.js');
const R = await import(DEV + 'sketch-round.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const front = { kind: 'base', name: 'front' };
const fonts = {};
const font = () => (fonts.sans ||= TF.parseFont(fs.readFileSync(FONTS + TF.fontFile('sans', false, false))));
const area = (flat) => { let s = 0; const n = flat.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += flat[2 * j] * flat[2 * i + 1] - flat[2 * i] * flat[2 * j + 1]; return s / 2; };
const total = (loops) => loops.reduce((a, l) => a + area(l), 0);
const good = (r) => [...r.results.values()].every((x) => x.status === 'ok');
const rm = (part) => K.regenerate(part, M);
const sketchOn = (part, plane, draw) => { const sk = S.newSketch(); const rec = draw(sk); return { f: P.addFeature(part, 'sketch', { plane, sketch: sk }), rec }; };
const textSketch = (part, opts) => sketchOn(part, front, (sk) => TF.addText(sk, { font: 'sans', align: 'center', angle: 0, x: 0, y: 0, ...opts }, font()));
const rectSketch = (part, a, b) => sketchOn(part, front, (sk) => { S.addRect(sk, a, b); });
const faceOf = (r, pick) => B.faceRef(r.faces.find(pick));
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const t0all = Date.now();
// the app's print check on a result: closed, one shell, nothing inside out. Its self-crossing count reads the float32 mesh with a tolerance of 1e-9 of
// the part's size, so near-flat sliver triangles that the boolean leaves on a faceted round face can read as crossings by one ulp: it is shown, not counted
// (the same count shows for an ordinary Extrude cut of text through a cylinder; see the log)
const closedShape = (r, tag) => {
  const m = r.mesh, pc = PR.printCheck({ positions: m.positions ?? m.vertices, indices: m.indices });
  say(`${tag}: print check: open ${pc.open}, non-manifold ${pc.nonManifold}, shells ${pc.shells}, inverted ${pc.inverted}, crossings ${pc.selfIntersections} (float32 slivers), ${pc.triangles} triangles`);
  return { ok: pc.open === 0 && pc.nonManifold === 0 && pc.inverted === 0 && pc.flipped === 0 && pc.shells === 1, pc };
};


const distSeg = (p, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; const l = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; const s = l ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l)) : 0; return dist3(p, [a[0] + ab[0] * s, a[1] + ab[1] * s, a[2] + ab[2] * s]); };
const chordError = (map, a, b, poly) => { let worst = 0; for (let i = 0; i <= 2000; i++) { const u = a[0] + (b[0] - a[0]) * i / 2000, v = a[1] + (b[1] - a[1]) * i / 2000, p = map.at(u, v); let d = Infinity; for (let j = 1; j < poly.length; j++) d = Math.min(d, distSeg(p, poly[j - 1], poly[j])); worst = Math.max(worst, d); } return worst; };
const roundSketch = (part, face, draw, angle = 40) => { const sk = S.newSketch(); if (draw) draw(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'round', feature: face.name.split('.')[0], face: B.faceRef(face), angle, shift: 0, flip: false }, sketch: sk }); };
const verts = (r) => { const p = r.mesh.positions ?? r.mesh.vertices, out = []; for (let i = 0; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]); return out; };
const err = (r, f) => r.results.get(f.id)?.message || '';
const circle = (r, x = 0, y = 0) => (sk) => { S.addCircle(sk, S.addPoint(sk, x, y), r); };

section('cylinder d60 x 80');
{
  const part = P.newPart('c'); part.resolution = 128;
  const cy = P.addFeature(part, 'shape', { kind: 'cylinder', diameter: 60, height: 80 });
  const side = rm(part).faces.find((f) => f.type === 'cylinder');
  const sk = roundSketch(part, side, circle(10));
  let r = rm(part);
  const fr = r.frames.get(sk.id);
  ok(good(r) && !!fr?.round, 'the sketch builds and has a round frame ' + err(r, sk));
  const o = R.roundOutline(fr.round);
  ok(o.info.width.toFixed(2) === '188.50' && o.info.height.toFixed(2) === '80.00', `flat view ${o.info.width.toFixed(2)} x ${o.info.height.toFixed(2)}`);
  ok(o.seams.length === 2 && Math.abs(Math.abs(o.seams[0][0][0]) - 30 * Math.PI) < 1e-9, 'the seam at both ends, opposite the origin');
  const map = R.roundMap(fr.round);
  let worst = 0;
  for (const [u, v] of [[0, 0], [12.5, -7], [-80, 30], [94, -39]]) { const q = map.toFlat(map.at(u, v)); worst = Math.max(worst, Math.hypot(q[0] - u, q[1] - v)); }
  ok(worst < 1e-9, `the map both ways (${worst})`);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  ok(Math.abs(dot(fr.x, fr.y)) < 1e-9 && Math.abs(dot(fr.x, fr.n)) < 1e-9 && Math.abs(Math.hypot(...fr.x) - 1) < 1e-9 && fr.y[1] > 0.999, 'the tangent frame is square and y points up');
  const poly = R.wrapPolyline(map, [[-90, -30], [90, 30]]);
  const ce = chordError(map, [-90, -30], [90, 30], poly);
  ok(ce < 0.01, `wrapped line: chord error ${ce.toFixed(5)} mm over ${poly.length} points`);
  const plain = r.stats.volume;
  const em = P.addFeature(part, 'emboss', { sketch: sk.id, faces: [], mode: 'cut', depth: 1, method: 'wrap' });
  r = rm(part);
  ok(good(r), 'Emboss cut takes face and place from the sketch ' + err(r, em));
  const taken = plain - r.stats.volume, want = Math.PI * 100 * (900 - 841) / 60;
  ok(rel(taken, want, 0.02), `cut volume ${taken.toFixed(2)} against ${want.toFixed(2)}`);
  const floor = verts(r).filter((p) => Math.abs(Math.hypot(p[0], p[2]) - 29) < 0.02 && Math.abs(p[1]) < 79);
  const far = Math.max(...floor.map((p) => { const q = map.toFlat(p); return Math.hypot(q[0], q[1]); }));
  ok(floor.length > 20 && far < 10.02 && far > 9.9, `the cut floor lies under the drawn circle (${floor.length} points, farthest ${far.toFixed(4)})`);

  const json = P.toJSON(part), back = P.readPart(json);
  ok(JSON.parse(json).version === P.VERSION && JSON.stringify(back.features.find((f) => f.type === 'sketch').plane) === JSON.stringify(sk.plane), 'saved and opened: the same place, the newest file version');
  const r2 = rm(back);
  ok(good(r2) && rel(r2.stats.volume, r.stats.volume, 1e-6), 'reopened: rebuilds the same');
  const bad = JSON.parse(json); bad.features.find((f) => f.type === 'sketch').plane.angle = 'x';
  let refused = ''; try { P.readPart(JSON.stringify(bad)); } catch (e) { refused = e.message; }
  ok(!!refused, 'a damaged place is refused: ' + refused);
  const bad2 = JSON.parse(json); bad2.features.push({ ...bad2.features.find((f) => f.type === 'sketch'), type: 'mirror', id: 'f99' });
  refused = ''; try { P.readPart(JSON.stringify(bad2)); } catch (e) { refused = e.message; }
  ok(!!refused, 'a mirror plane of this kind is refused');

  cy.diameter = 80;
  r = rm(part);
  ok(good(r), 'diameter 80 rebuilds ' + err(r, em));
  const m2 = R.roundMap(r.frames.get(sk.id).round);
  const floor2 = verts(r).filter((p) => Math.abs(Math.hypot(p[0], p[2]) - 39) < 0.02 && Math.abs(p[1]) < 79);
  const far2 = Math.max(...floor2.map((p) => { const q = m2.toFlat(p); return Math.hypot(q[0], q[1]); }));
  ok(floor2.length > 20 && far2 < 10.02 && far2 > 9.9, `diameter 80: the cut follows, same flat coordinates (farthest ${far2.toFixed(4)})`);

  part.mirrored = true;
  r = rm(part);
  const fm = r.frames.get(sk.id), mm = R.roundMap(fm.round);
  const floor3 = verts(r).filter((p) => Math.abs(Math.hypot(p[0], p[2]) - 39) < 0.02 && Math.abs(p[1]) < 79);
  const far3 = Math.max(...floor3.map((p) => { const q = mm.toFlat(p); return Math.hypot(q[0], q[1]); }));
  ok(floor3.length > 20 && far3 < 10.02, `the opposite hand: the shown sketch is mirrored with the cut (${far3.toFixed(4)})`);
  part.mirrored = false;

  cy.diameter = 60;
  const ex = P.addFeature(part, 'extrude', { sketch: sk.id, op: 'add', end: 'blind', depth: 5 });
  r = rm(part);
  ok(r.results.get(ex.id).status === 'error' && /Emboss/.test(err(r, ex)), 'Extrude refuses in words: ' + err(r, ex));
  part.features.splice(part.features.indexOf(ex), 1);
  const rv = P.addFeature(part, 'revolve', { sketch: sk.id, op: 'add', angle: 360, axis: { kind: 'world', axis: 'y' } });
  r = rm(part);
  ok(r.results.get(rv.id).status === 'error' && /Emboss/.test(err(r, rv)), 'Revolve refuses in words: ' + err(r, rv));
}

section('text on the cylinder, raised');
{
  const part = P.newPart('t'); part.resolution = 96;
  P.addFeature(part, 'shape', { kind: 'cylinder', diameter: 60, height: 80 });
  const side = rm(part).faces.find((f) => f.type === 'cylinder');
  const sk = roundSketch(part, side, (s) => TF.addText(s, { font: 'sans', align: 'center', angle: 0, x: 0, y: -4, text: 'ROUND', height: 8 }, font()));
  const plain = rm(part).stats.volume;
  const em = P.addFeature(part, 'emboss', { sketch: sk.id, faces: [], mode: 'raised', depth: 0.6, method: 'wrap' });
  const r = rm(part);
  ok(good(r) && r.stats.volume > plain + 1 && r.stats.bodies === 1, 'raised text builds as one body ' + err(r, em));
}

section('cone d40 to d30, 100 high');
{
  const part = P.newPart('k'); part.resolution = 128;
  P.addFeature(part, 'shape', { kind: 'cone', diameter: 40, diameter2: 30, height: 100 });
  const side = rm(part).faces.find((f) => f.type === 'cone');
  const sk = roundSketch(part, side, (s) => { const p = (x, y) => S.addPoint(s, x, y); const c1 = p(-6, 0), c2 = p(6, 0), a = p(-6, 3), b = p(6, 3), c = p(6, -3), d = p(-6, -3); S.addLine(s, a, b); S.addLine(s, d, c); S.addArc(s, c2, c, b); S.addArc(s, c1, a, d); });
  let r = rm(part);
  const fr = r.frames.get(sk.id), o = R.roundOutline(fr.round), h = Math.hypot(1, 0.05);
  ok(good(r) && rel(o.info.inner, 300 * h, 1e-6) && rel(o.info.outer, 400 * h, 1e-6) && rel(o.info.angle, 360 * 0.05 / h, 1e-6), `ring sector: radii ${o.info.inner.toFixed(3)} and ${o.info.outer.toFixed(3)}, ${o.info.angle.toFixed(3)} degrees ` + err(r, sk));
  const map = R.roundMap(fr.round);
  let worst = 0;
  for (const [u, v] of [[0, 0], [20, -30], [-35, 40]]) { const q = map.toFlat(map.at(u, v)); worst = Math.max(worst, Math.hypot(q[0] - u, q[1] - v)); }
  ok(worst < 1e-9, `cone map both ways (${worst})`);
  const poly = R.wrapPolyline(map, [[-50, -20], [50, 20]]), ce = chordError(map, [-50, -20], [50, 20], poly);
  ok(ce < 0.01, `cone: chord error ${ce.toFixed(5)} mm`);
  const em = P.addFeature(part, 'emboss', { sketch: sk.id, faces: [], mode: 'cut', depth: 1, method: 'wrap' });
  r = rm(part);
  ok(good(r), 'slot cut on the cone ' + err(r, em));
  // the floor stands 1 mm under the cone along its normal: (radius - k * distance from the apex) * cos = -1
  const off = (p) => (Math.hypot(p[0], p[2]) - 0.05 * (fr.round.o[1] - p[1]) * (fr.round.d[1] < 0 ? 1 : -1)) / h;
  const floor = verts(r).filter((p) => Math.abs(off(p) + 1) < 0.02);
  const outside = floor.filter((p) => { const q = map.toFlat(p.map((x) => x)); return Math.abs(q[0]) > 9.1 || Math.abs(q[1]) > 3.2; });
  ok(floor.length > 20 && outside.length === 0, `cut normal to the cone, floor under the slot (${floor.length} points, ${outside.length} outside)`);
}

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0all) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
