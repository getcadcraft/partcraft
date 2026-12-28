#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-weld-joints.mjs — 0.15: the Weld step (weld-joints.js, and krn-build.js on the EXACT SOLIDS engines): fillet, edge and tack
 * welds as bodies on the joints between parts. Volumes are checked against arithmetic written beside each check.
 *   node tools/partcraft-test/test-weld-joints.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;

let passed = 0, failed = 0;
const ok = (c, m) => { if (c) passed++; else failed++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const SH = await import(DEV + 'sketch-shapes.js');
const P = await import(DEV + 'part.js');
const BD = await import(DEV + 'bodies.js');
const W = await import(DEV + 'weld-joints.js');
const N = await import(DEV + 'nurbs/index.js');
const KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const front = { kind: 'base', name: 'front' };

console.log('tack spans');
ok(JSON.stringify(W.tackSpans(100, 10, 40)) === '[[5,15],[45,55],[85,95]]', '10 mm at 40 mm pitch on 100 mm: three equal tacks, 5 mm clear at both ends');
ok(JSON.stringify(W.tackSpans(8, 10, 40)) === '[[0,8]]', 'a joint shorter than a tack takes one bead its own length');

const rect = (part, plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
/** A base [-20,180] x [-20,30] x [0,10] and an upright plate [0,L] x [0,5] x [10+lift, 60+lift]. */
const upright = (L = 100, lift = 0, block = false) => {
  const part = P.newPart('Weld');
  const base = rect(part, front, [-20, -20], [180, 30], 10);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 + lift });
  const plate = rect(part, { kind: 'ref', feature: at.id }, [0, 0], [L, 5], 50, 'new');
  let third = null;
  if (block) { const z = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 }); third = rect(part, { kind: 'ref', feature: z.id }, [40, -10], [60, 15], 20, 'new'); }
  return { part, base, plate, third };
};
const weld = (part, props = {}) => P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...props });
const run = async (part) => { const r = await buildExact(part, K, { checkpoints: false }); return r; };
const info = (r, f) => r.results.get(f.id);
const beadsOf = (r, f) => r.bodies.filter((b) => b.id.split(':')[0] === f.id);
const vol = (list) => list.reduce((a, b) => a + b.volume, 0);
/** The corners of one body's triangles in a built part. */
const verts = (r, id) => { const m = r.mesh, seen = new Set(); for (let k = 0; k < m.triFace.length; k++) if (r.faceBody[m.triFace[k]] === id) for (let j = 0; j < 3; j++) seen.add(m.indices[3 * k + j]); return [...seen].map((v) => [m.positions[3 * v], m.positions[3 * v + 1], m.positions[3 * v + 2]]); };
const bad = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');

console.log('an upright plate on a base');
{
  const { part } = upright();
  const f = weld(part);
  let r = await run(part);
  ok(!bad(r), 'builds ' + bad(r));
  const J = info(r, f).weld.joints;
  ok(J.length === 4 && J.every((j) => j.kind === 'fillet'), `four fillet joints (${J.map((j) => j.kind + ' ' + j.length.toFixed(3)).join(', ')})`);
  ok(J.filter((j) => near(j.length, 100, 1e-5)).length === 2 && J.filter((j) => near(j.length, 5, 1e-5)).length === 2, 'two of 100 mm and two ends of 5 mm');
  // only one long joint: a right triangle 4 x 4 over 100 mm = 800 mm3
  const long = J.find((j) => near(j.length, 100, 1e-5));
  f.off = J.filter((j) => j !== long).map((j) => j.key);
  r = await run(part);
  const b = beadsOf(r, f);
  ok(b.length === 1 && near(b[0].volume, 800, 1e-5), `one bead of 800 mm3 (${b.map((x) => x.volume.toFixed(4))})`);
  ok(b.length === 1 && near(b[0].bbox.max[0] - b[0].bbox.min[0], 100, 1e-5), '100 mm long');
  ok(r.bodies.length === 3 && near(vol(r.bodies.filter((x) => x.id.split(':')[0] !== f.id)), 200 * 50 * 10 + 100 * 5 * 50, 1e-9), 'the plates are unchanged: the bead is a body of its own');
  Object.assign(f, { tacks: true });
  r = await run(part);
  const t = beadsOf(r, f);
  ok(t.length === 3 && t.every((x) => near(x.volume, 80, 1e-5)) && info(r, f).weld.beads === 3 && near(info(r, f).weld.total, 30, 1e-5), `three tacks of 80 mm3 each, 30 mm in all (${t.map((x) => x.volume.toFixed(3))})`);
  f.tacks = false; f.off = [];
  r = await run(part);
  ok(near(vol(beadsOf(r, f)), 8 * (100 + 100 + 5 + 5), 1e-5), `all four welded: ${vol(beadsOf(r, f)).toFixed(3)} mm3`);
  const g = weld(part);
  r = await run(part);
  ok(info(r, g).weld.joints.length === 4, 'a second Weld step does not take the beads as parties of a joint: ' + info(r, g).weld.joints.length);
  // the file
  part.features.pop();
  const again = P.readPart(JSON.parse(P.toJSON(part)));
  const h = again.features.at(-1);
  ok(h.type === 'weld' && h.leg === 4 && h.gap === 0.5 && JSON.parse(P.toJSON(part)).version === 115, 'saved and read back, file version 115');
  let refused = false;
  try { const j = JSON.parse(P.toJSON(part)); j.features.at(-1).leg = 1e9; P.readPart(j); } catch { refused = true; }
  ok(refused, 'a leg out of range in a file is refused');
  freeBuild(r, K);
}
console.log('the plate length changes');
{
  const { part } = upright(140);
  const f = weld(part);
  const r = await run(part);
  const J = info(r, f).weld.joints;
  ok(J.filter((j) => near(j.length, 130, 1e-5)).length === 0 && J.filter((j) => near(j.length, 140, 1e-5)).length === 2, `the long joints are 140 mm (${J.map((j) => j.length.toFixed(2))})`);
  const k1 = J.map((j) => j.key).sort().join();
  const s = upright(100); const g = weld(s.part); const r2 = await run(s.part);
  ok(info(r2, g).weld.joints.map((j) => j.key).sort().join() === k1, 'and the joints keep their names, so a tick stays on its joint');
}
console.log('a 1 mm gap');
{
  const { part, base, plate } = upright(100, 1);
  const f = weld(part, { gap: 2 });
  let r = await run(part);
  const J = info(r, f).weld.joints;
  ok(J.length === 4, `found with a largest gap of 2 mm (${J.length} joints)`);
  const b = beadsOf(r, f);
  ok(b.every((x) => near(x.bbox.min[2], 10, 1e-6)) && b.every((x) => x.bbox.max[2] > 11 + 3.9), 'each bead starts on the base (z = 10) and climbs the plate, which starts at z = 11');
  f.gap = 0.5;
  r = await run(part);
  ok(info(r, f).weld.joints.length === 0 && !beadsOf(r, f).length && info(r, f).status === 'ok' && !!info(r, f).warning, 'not found with 0.5 mm, and the step says so: ' + info(r, f).warning);
  void base; void plate;
}
console.log('two plates side by side');
{
  const part = P.newPart('Butt');
  rect(part, front, [0, 0], [100, 50], 5);
  rect(part, front, [100, 0], [200, 50], 5, 'new');
  const f = weld(part);
  let r = await run(part);
  if (r.bodies.filter((x) => x.id.split(':')[0] !== f.id).length !== 2) ok(false, 'two bodies');
  const J = info(r, f).weld.joints;
  ok(J.length >= 1 && J.every((j) => j.kind === 'edge') && J.some((j) => near(j.length, 50, 1e-5)), `edge welds (${J.map((j) => j.kind + ' ' + j.length.toFixed(2))})`);
  const top = J.filter((j) => near(j.length, 50, 1e-5));
  ok(top.length === 2, 'the seam on both faces of the plates');
  // one face: a circular cap 6 wide, 2 high, 50 long: r = (9 + 4) / 4 = 3.25, area = r^2 acos((r - h) / r) - (r - h) sqrt(2 r h - h^2)
  const rr = 3.25, area = rr * rr * Math.acos((rr - 2) / rr) - (rr - 2) * Math.sqrt(2 * rr * 2 - 4);
  f.off = J.slice(1).map((j) => j.key);
  r = await run(part);
  const b = beadsOf(r, f);
  ok(b.length === 1 && near(b[0].volume, area * J[0].length, 1e-5), `one bead of ${(area * J[0].length).toFixed(3)} mm3 (${b.map((x) => x.volume.toFixed(3))})`);
  ok(b.length === 1 && near(b[0].bbox.min[0], 97, 1e-6) && near(b[0].bbox.max[0], 103, 1e-6), 'centred on the seam, 6 mm wide');
  f.off = []; f.gap = 2;
  const q = P.newPart('Butt gap');
  rect(q, front, [0, 0], [100, 50], 5);
  rect(q, front, [101, 0], [200, 50], 5, 'new');
  const h = weld(q, { gap: 2 });
  const r3 = await run(q);
  const g = beadsOf(r3, h);
  ok(info(r3, h).weld.joints.every((j) => j.kind === 'edge') && g.length >= 1 && near(g[0].bbox.min[0], 97, 1e-5) && near(g[0].bbox.max[0], 104, 1e-5), `across a 1 mm gap the bead is 7 mm wide and reaches both (${g.map((x) => x.bbox.min[0].toFixed(2) + '..' + x.bbox.max[0].toFixed(2))})`);
}
console.log('a third block across the joint');
{
  const { part } = upright(100, 0, true);
  const f = weld(part);
  let r = await run(part);
  ok(!bad(r), 'builds ' + bad(r));
  const J = info(r, f).weld.joints;
  // the base / plate long joints are the fillets of bodies (base, plate): each left in two stretches of 40 mm
  const mine = J.filter((j) => j.bodies[0] === part.features[1].id && j.bodies[1] === part.features[4].id && j.length > 50);
  ok(mine.length === 2 && mine.every((j) => near(j.length, 80, 1e-4)), `the long joints are 40 + 40 mm (${mine.map((j) => j.length.toFixed(3))})`);
  f.off = J.filter((j) => j !== mine[0]).map((j) => j.key);
  r = await run(part);
  const b = beadsOf(r, f);
  ok(b.length === 2 && b.every((x) => near(x.volume, 320, 1e-4)), `two beads, one each side (${b.map((x) => x.volume.toFixed(3))})`);
}
console.log('intermittent welds: spans');
{
  const J = (a) => JSON.stringify(a);
  ok(J(W.stitchSpans(0, 200, 50, 100)) === '[[0,50],[100,150]]', 'a 200 mm joint, 50 mm welds at 100 mm pitch: 0-50 and 100-150');
  ok(J(W.stitchSpans(0, 200, 50, 100, 50)) === '[[50,100],[150,200]]', 'shifted by half the pitch: 50-100 and 150-200');
  ok(J(W.stitchSpans(0, 230, 50, 100)) === '[[0,50],[100,150],[200,230]]', 'a 230 mm joint: the last weld is clipped to 30 mm');
  ok(J(W.stitchSpans(0, 200.02, 50, 100)) === '[[0,50],[100,150]]', 'what is left under 0.05 mm is dropped');
  ok(J(W.stitchSpans(0, 30, 50, 100, 25)) === '[[0,30]]', 'a joint shorter than the weld gets one weld over its whole length');
  ok(J(W.stitchSpans(60, 200, 50, 100, 0, 0, 200)) === '[[40,90]]', 'a stretch that starts at 60 of a joint from 0 keeps the rhythm (weld at 100-150)');
  ok(J(W.stitchSpans(0, 40, 50, 100, 0, 0, 200)) === '[[0,40]]', 'and the stretch before it is clipped to 40');
}
const web = (n, o = {}) => {
  const part = P.newPart('Web');
  const base = rect(part, front, [0, -50], [200, 50], 8);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 8 });
  const ys = o.ys || [[-4, 4]];
  const webs = ys.map(([a, b]) => rect(part, { kind: 'ref', feature: at.id }, [0, a], [o.L || 200, b], 60, 'new'));
  void n; return { part, base, webs };
};
const xs = (list) => list.map((b) => [Math.round(b.bbox.min[0] * 1000) / 1000, Math.round(b.bbox.max[0] * 1000) / 1000]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const side = (b) => (b.bbox.min[1] + b.bbox.max[1]) / 2 < 0 ? 'L' : 'R';
const stitchOf = (part, sides, extra = {}) => weld(part, { stitch: true, stitchLength: 50, stitchPitch: 100, stitchSides: sides, ...extra });
console.log('intermittent welds on the two sides of a web');
{
  const { part } = web();
  const f = stitchOf(part, 'chain');
  let r = await run(part);
  ok(!bad(r), 'builds ' + bad(r));
  f.off = info(r, f).weld.joints.filter((j) => j.length < 100).map((j) => j.key);   // the 8 mm ends of the web stay unticked
  r = await run(part);
  ok(info(r, f).weld.joints.filter((j) => j.on).length === 2 && info(r, f).weld.joints.filter((j) => j.on).every((j) => near(j.length, 200, 1e-6)), 'two fillet joints of 200 mm');
  let b = beadsOf(r, f);
  ok(b.length === 4 && info(r, f).weld.beads === 4 && near(info(r, f).weld.total, 200, 1e-6), `in line: four welds, 200 mm (${info(r, f).weld.beads}, ${info(r, f).weld.total})`);
  ok(JSON.stringify(xs(b)) === '[[0,50],[0,50],[100,150],[100,150]]', 'both sides at 0-50 and 100-150, opposite each other: ' + JSON.stringify(xs(b)));
  ok(b.every((x) => near(x.volume, 8 * 50, 1e-5)), 'each weld is a 4 x 4 triangle over 50 mm: 400 mm3');
  f.stitchSides = 'staggered';
  r = await run(part);
  b = beadsOf(r, f);
  const L = b.filter((x) => side(x) === 'L'), R = b.filter((x) => side(x) === 'R');
  ok(b.length === 4 && near(info(r, f).weld.total, 200, 1e-6), 'staggered: still four welds, 200 mm');
  const sets = [JSON.stringify(xs(L)), JSON.stringify(xs(R))].sort();
  ok(sets[0] === '[[0,50],[100,150]]' && sets[1] === '[[150,200],[50,100]]'.split('').join('') || sets.join() === '[[0,50],[100,150]],[[50,100],[150,200]]', 'one side at 0-50, 100-150 and the other at 50-100, 150-200: ' + sets.join(' | '));
  const pairs = JSON.stringify(xs(L)) !== JSON.stringify(xs(R));
  ok(pairs, 'no weld faces another through the web');
  // the file
  const j = JSON.parse(P.toJSON(part));
  ok(j.version === 152 && j.features.at(-1).stitchSides === 'staggered', 'saved with file version 152');
  const again = P.readPart(j).features.at(-1);
  ok(again.stitch === true && again.stitchLength === 50 && again.stitchPitch === 100 && again.stitchSides === 'staggered', 'read back');
  let refused = false;
  try { const k = JSON.parse(P.toJSON(part)); k.features.at(-1).stitchPitch = 20; P.readPart(k); } catch { refused = true; }
  ok(refused, 'a pitch below the length in a file is refused');
  f.stitchPitch = 20;
  r = await run(part);
  ok(info(r, f).status !== 'ok', 'a build with a pitch below the length fails in words: ' + info(r, f).message);
  freeBuild(r, K);
}
console.log('intermittent welds: a body in the way, one side, two webs, no stitch');
{
  // a block across the web keeps the rhythm of the joint
  const part = P.newPart('Block');
  rect(part, front, [0, -50], [200, 50], 8);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 8 });
  rect(part, { kind: 'ref', feature: at.id }, [0, -4], [200, 4], 60, 'new');
  rect(part, { kind: 'ref', feature: at.id }, [60, -20], [80, 20], 20, 'new');
  const f = stitchOf(part, 'chain');
  let r = await run(part);
  f.off = info(r, f).weld.joints.filter((j) => j.length < 100 || j.bodies.length > 2).map((j) => j.key);
  r = await run(part);
  const b = beadsOf(r, f).filter((x) => x.bbox.min[1] < 0 && x.bbox.max[1] <= 0.01);
  ok(JSON.stringify(xs(b)) === '[[0,50],[100,150]]' || JSON.stringify(xs(b)) === '[[0,50],[100,150]]', 'a block in the way at 60-80 changes nothing on the rhythm: ' + JSON.stringify(xs(b)));
}
{
  // an L joint: a bar along one side of the web fills that side, so the web has a fillet on one side only; it is not paired
  const { part, webs } = web(0, { ys: [[-4, 4]] });
  const at2 = part.features.find((x) => x.type === 'plane');
  rect(part, { kind: 'ref', feature: at2.id }, [0, -14], [200, -4], 30, 'new');
  const f = stitchOf(part, 'staggered');
  let r = await run(part);
  const mine = (J) => J.filter((x) => x.bodies.includes(webs[0].id) && x.bodies.some((id) => id === part.features[1].id) && x.length > 100);
  f.off = info(r, f).weld.joints.filter((x) => !mine([x]).length).map((x) => x.key);
  r = await run(part);
  ok(mine(info(r, f).weld.joints).length === 1, 'one long joint of the web on the base: ' + mine(info(r, f).weld.joints).length);
  ok(JSON.stringify(xs(beadsOf(r, f))) === '[[0,50],[100,150]]', 'plain intermittent from its own start: ' + JSON.stringify(xs(beadsOf(r, f))));
}
{
  // two webs on one plate: each pairs with its own other side
  const { part } = web(0, { ys: [[-40, -32], [32, 40]] });
  const f = stitchOf(part, 'staggered');
  let r = await run(part);
  f.off = info(r, f).weld.joints.filter((j) => j.length < 100).map((j) => j.key);
  r = await run(part);
  const b = beadsOf(r, f), at = (lo, hi) => b.filter((x) => x.bbox.min[1] > lo && x.bbox.max[1] < hi);
  const w1 = [at(-45, -36).length ? at(-45, -36) : []];
  ok(b.length === 8 && near(info(r, f).weld.total, 400, 1e-6), 'two webs: eight welds, 400 mm in all');
  const A = b.filter((x) => x.bbox.max[1] < 0), B = b.filter((x) => x.bbox.min[1] > 0);
  const inner = (list, y) => list.filter((x) => Math.abs((y < 0 ? x.bbox.max[1] : x.bbox.min[1]) - y) < 5);
  ok(A.length === 4 && B.length === 4, 'four welds on each web');
  const a1 = JSON.stringify(xs(A.filter((x) => x.bbox.max[1] < -35))), a2 = JSON.stringify(xs(A.filter((x) => x.bbox.max[1] >= -35)));
  ok(a1 !== a2 && [a1, a2].sort().join() === '[[0,50],[100,150]],[[50,100],[150,200]]', 'the two sides of the first web stagger against each other, never against the other web: ' + a1 + ' ' + a2);
  void w1; void inner;
}
{
  // a part without stitch builds the beads it built before
  const { part } = web();
  const f = weld(part);
  let r = await run(part);
  f.off = info(r, f).weld.joints.filter((j) => j.length < 100).map((j) => j.key);
  r = await run(part);
  ok(info(r, f).weld.beads === 2 && near(info(r, f).weld.total, 400, 1e-6), 'continuous: two beads of 200 mm');
  ok(!('stitch' in f) && JSON.parse(P.toJSON(part)).version === 115 && !P.toJSON(part).includes('stitch'), 'no stitch fields in the file, file version 115');
}
console.log('spot spans');
{
  const at = (o, L = 200) => JSON.stringify(W.spotSpans(L, { diameter: 6, ends: 10, ...o }).at);
  ok(at({ by: 'count', count: 5 }) === '[10,55,100,145,190]', 'by count 5 on 200 mm, 10 from the ends: ' + at({ by: 'count', count: 5 }));
  ok(at({ by: 'count', count: 1 }) === '[100]', 'one spot sits in the middle');
  ok(at({ by: 'pitch', pitch: 40 }) === '[20,60,100,140,180]', 'by pitch 40: every 40 mm, centered: ' + at({ by: 'pitch', pitch: 40 }));
  ok(at({ by: 'pitch', pitch: 40, ends: 0 }) === '[20,60,100,140,180]' && W.spotSpans(10, { diameter: 6, by: 'pitch', pitch: 40 }).at.join() === '5', 'never nearer an end than half the diameter');
  ok(at({ by: 'count', count: 3 }, 15) === '[]' && at({ by: 'pitch', pitch: 40 }, 5) === '[]', 'a stretch too short for one spot gets none');
  const c = W.spotSpans(40, { diameter: 6, ends: 10, by: 'count', count: 9 });
  ok(c.at.length === 4 && c.crowded === 5, 'a count that would overlap is cut to what fits: ' + c.at.length + ' made, ' + c.crowded + ' left out');
}
console.log('spot welds on a lap');
/** A sheet 0..L x 0..100 x 0..2 and a second one on it, 0..L x (100 - wide)..100 x 2..4. */
const lapped = (L = 200, wide = 40, block = false) => {
  const part = P.newPart('Weld');
  rect(part, front, [0, 0], [L, 100], 2);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 2 });
  const top = rect(part, { kind: 'ref', feature: at.id }, [0, 100 - wide], [L, 100], 2, 'new');
  if (block) { const z = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 4 }); rect(part, { kind: 'ref', feature: z.id }, [45, 85], [65, 95], 20, 'new'); }
  return { part, top };
};
const spots = (props = {}) => ({ ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SPOT_DEFAULTS, spotBy: 'count', ...props });
/** Tick only the lap edge that faces +Y (the free long edge of both sheets). */
const onlyOuter = async (part, f) => { const r = await run(part); f.off = info(r, f).weld.joints.filter((j) => !(j.kind === 'lap' && j.side[1] > 0.9 && j.length > 100)).map((j) => j.key); return run(part); };
const mids = (b) => b.map((x) => [0, 1, 2].map((k) => Math.round((x.bbox.min[k] + x.bbox.max[k]) / 2 * 100) / 100)).sort((a, c) => a[0] - c[0] || a[1] - c[1]);
{
  const { part } = lapped();
  const f = P.addFeature(part, 'weld', spots());
  let r = await run(part);
  ok(!bad(r), 'builds ' + bad(r));
  const J = info(r, f).weld.joints, laps = J.filter((j) => j.kind === 'lap');
  ok(laps.length === 4 && laps.map((j) => Math.round(j.length)).sort((a, b) => a - b).join() === '40,40,200,200' && J.some((j) => j.kind === 'fillet'), 'four lap edges (200, 200, 40, 40) and the fillet joints still listed: ' + J.map((j) => j.kind + ' ' + j.length.toFixed(1)).join(', '));
  ok(new Set(J.map((j) => j.key)).size === J.length, 'every joint has its own name');
  r = await onlyOuter(part, f);
  let b = beadsOf(r, f);
  ok(info(r, f).weld.spots === 5 && b.length === 5, `outer edge ticked: ${b.length} spots`);
  ok(JSON.stringify(mids(b)) === JSON.stringify([10, 55, 100, 145, 190].map((x) => [x, 90, 2])), 'at 10, 55, 100, 145 and 190 along the edge, 10 in from it, through both sheets: ' + JSON.stringify(mids(b)));
  ok(b.every((x) => near(x.volume, Math.PI * 9 * 4, 1e-6) && near(x.bbox.min[2], 0, 1e-6) && near(x.bbox.max[2], 4, 1e-6)), 'each a round body of 6 mm, 4 mm long: ' + b[0]?.volume.toFixed(4) + ' mm3');
  f.spotBy = 'pitch'; r = await run(part);
  ok(JSON.stringify(mids(beadsOf(r, f)).map((m) => m[0])) === '[20,60,100,140,180]', 'by pitch 40');
  f.spotPitch = 5; r = await run(part);
  ok(info(r, f).status !== 'ok' && /less than their diameter/.test(info(r, f).message), 'a pitch below the diameter fails in words: ' + info(r, f).message);
  f.spotPitch = 40;
  const v = JSON.parse(P.toJSON(part)).version;
  ok(v === 161, 'saved with file version ' + v);
  const back = P.readPart(JSON.parse(P.toJSON(part))).features.find((x) => x.type === 'weld');
  ok(back.spots === true && back.spotDiameter === 6 && back.spotInset === 10 && back.spotBy === 'pitch' && back.spotPitch === 40 && back.spotCount === 5, 'read back');
  // every lap edge ticked: the rows cross at the corners, no spot on top of another
  f.off = []; f.spotBy = 'count'; r = await run(part);
  b = beadsOf(r, f);
  const m = mids(b), close = m.some((p, i) => m.some((q, j) => j > i && Math.hypot(p[0] - q[0], p[1] - q[1]) < 5.999));
  ok(b.length > 5 && !close && info(r, f).weld.leftOut.crowded > 0, `all four edges: ${b.length} spots, none overlapping, ${info(r, f).weld.leftOut.crowded} left out`);
}
{
  const { part } = lapped(300);
  const f = P.addFeature(part, 'weld', spots());
  let r = await onlyOuter(part, f);
  ok(JSON.stringify(mids(beadsOf(r, f)).map((m) => m[0])) === '[10,80,150,220,290]', 'sheets 300 long: still five, wider apart');
  f.spotBy = 'pitch'; r = await run(part);
  ok(beadsOf(r, f).length === 8, 'and by pitch there are more: ' + beadsOf(r, f).length);
}
{
  const { part } = lapped(200, 8);
  const f = P.addFeature(part, 'weld', spots());
  const r = await onlyOuter(part, f);
  ok(info(r, f).weld.spots === 0 && info(r, f).weld.leftOut.off === 5, 'an 8 mm overlap with the row 10 in: all left out ' + JSON.stringify(info(r, f).weld.leftOut));
}
{
  const { part } = lapped(200, 40, true);
  const f = P.addFeature(part, 'weld', spots());
  const r = await onlyOuter(part, f);
  ok(info(r, f).weld.leftOut.blocked === 1 && info(r, f).weld.spots === 4, 'a third body over part of the edge: that spot is left out ' + JSON.stringify(info(r, f).weld.leftOut));
}
{
  const { part } = lapped();
  const f = weld(part);
  const r = await run(part);
  ok(info(r, f).weld.joints.every((j) => j.kind !== 'lap') && info(r, f).weld.spots === undefined, 'without Spots no lap is looked for');
  ok(JSON.parse(P.toJSON(part)).version === 115 && !P.toJSON(part).includes('spot'), 'no spot fields in the file, file version 115');
}
console.log('a seam weld on a lap');
{
  const seam = (props = {}) => ({ ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS, ...props });
  const box = (b) => b.map((x) => [...x.bbox.min, ...x.bbox.max].map((v) => Math.round(v * 1000) / 1000 || 0)).sort((a, c) => a[0] - c[0]);
  const { part } = lapped();
  const f = P.addFeature(part, 'weld', seam());
  let r = await onlyOuter(part, f);
  let b = beadsOf(r, f), w = info(r, f).weld;
  ok(!bad(r) && b.length === 1 && w.seams === 1 && near(w.total, 200, 1e-6), 'one seam of 200 mm ' + bad(r) + JSON.stringify(w.leftOut));
  ok(JSON.stringify(box(b)) === '[[0,87.5,1.2,200,92.5,2.8]]' && near(vol(b), 1600, 1e-6), 'nugget 5 wide, 10 in, 0.8 into each sheet: ' + JSON.stringify(box(b)) + ' ' + vol(b));
  f.seamShow = 'through'; r = await run(part); b = beadsOf(r, f);
  ok(JSON.stringify(box(b)) === '[[0,87.5,0,200,92.5,4]]' && near(vol(b), 4000, 1e-6), 'through reaches both outer faces: ' + JSON.stringify(box(b)));
  const v = JSON.parse(P.toJSON(part)).version;
  ok(v === 165 && P.VERSION >= 165 && BD.usesWeldSeam(part), 'saved with file version ' + v);
  const back = P.readPart(JSON.parse(P.toJSON(part))).features.find((x) => x.type === 'weld');
  ok(back.seam === true && back.seamWidth === 5 && back.seamInset === 10 && back.seamShow === 'through' && back.seamInto === 40, 'read back');
  for (const [k, val] of [['seamWidth', 51], ['seamWidth', 0.4], ['seamInto', 96], ['seamShow', 'x'], ['spots', true]]) {
    const raw = JSON.parse(P.toJSON(part)); Object.assign(raw.features.find((x) => x.type === 'weld'), { [k]: val }, k === 'spots' ? BD.WELD_SPOT_DEFAULTS : {});
    let said = ''; try { P.readPart(raw); } catch (e) { said = e.message; }
    ok(!!said, `a file with ${k} ${val} is refused: ${said}`);
  }
  f.seamShow = 'nugget'; f.off = []; r = await run(part);
  ok(!bad(r) && info(r, f).weld.seams === 4, `every lap edge ticked: ${info(r, f).weld.seams} seams ${bad(r)} ${JSON.stringify(info(r, f).weld.leftOut)}`);
}
{
  const { part } = lapped(300);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS });
  const r = await onlyOuter(part, f);
  ok(info(r, f).weld.seams === 1 && near(info(r, f).weld.total, 300, 1e-6), 'sheets 300 long: the seam follows');
}
{
  const { part } = lapped(200, 12);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS });
  const r = await onlyOuter(part, f);
  ok(info(r, f).weld.seams === 0 && info(r, f).weld.leftOut.off === 1, 'a 12 mm overlap, 10 in and 5 wide: nothing, counted ' + JSON.stringify(info(r, f).weld.leftOut));
}
{
  // two long edges of a 20 mm overlap ask for the same strip
  const { part } = lapped(200, 20);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS });
  let r = await run(part);
  f.off = info(r, f).weld.joints.filter((j) => !(j.kind === 'lap' && j.length > 100)).map((j) => j.key); r = await run(part);
  ok(info(r, f).weld.seams === 1 && info(r, f).weld.leftOut.crowded === 1, 'not twice on one strip ' + JSON.stringify(info(r, f).weld));
}
{
  const { part } = lapped(200, 40, true);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS });
  const r = await onlyOuter(part, f), w = info(r, f).weld, b = beadsOf(r, f);
  ok(w.seams === 2 && w.leftOut.blocked === 1 && near(w.total, 180, 1e-5) && near(vol(b), 180 * 8, 1e-5), `a body on the overlap: the seam stops and goes on (${w.seams}, ${w.total} mm, ${JSON.stringify(w.leftOut)})`);
}
{
  const { part } = lapped();
  const f = weld(part);
  const r = await run(part);
  ok(info(r, f).weld.seams === undefined && JSON.parse(P.toJSON(part)).version === 115 && !/"seam/.test(P.toJSON(part)), 'without Seam: no seam fields, file version 115');
}
console.log('a seam weld on rolled sheets');
const PI = Math.PI;
/** A tube 100 across with a 2 mm wall, 150 long, and one 104 across, 60 long, pushed 40 mm over its end; `half`: cut to the y > 0 half. */
const tubes = (half = false, block = false) => {
  const part = P.newPart('Weld');
  const tube = (plane, R, r, L, op) => { const sk = S.newSketch(); S.addCircle(sk, [0, 0], R); S.addCircle(sk, [0, 0], r); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth: L, ...(op ? { op } : {}) }); };
  const off = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  tube(front, 50, 48, 150);
  tube(off(110), 52, 50, 60, 'new');
  if (half) { rect(part, front, [-60, -60], [60, 0], 200, 'cut'); part.features.at(-1).reverse = true; }   // a cut runs backwards from its plane unless reversed
  if (block) rect(part, off(125), [-5, 51], [5, 60], 10, 'new');   // sunk 1 mm into the outer sheet: it stands on the ring over about 10 mm
  return part;
};
{
  const seam = (props = {}) => ({ ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS, ...props });
  const z = (b) => [Math.round(b.bbox.min[2] * 100) / 100, Math.round(b.bbox.max[2] * 100) / 100];
  const ringV = (lo, hi) => PI * (hi * hi - lo * lo) * 5;
  const part = tubes();
  const f = P.addFeature(part, 'weld', seam());
  let r = await run(part);
  ok(!bad(r), 'builds ' + bad(r));
  let w = info(r, f).weld;
  const laps = w.joints.filter((j) => j.kind === 'lap');
  ok(laps.length === 2 && laps.every((j) => j.round && near(j.length, 100 * PI, 1e-9)), 'a round lap with its two round edges: ' + w.joints.map((j) => j.kind + ' ' + j.length.toFixed(2) + ' ' + (j.side || '')).join(', '));
  const inner = laps.find((j) => j.side[2] > 0.9);   // the edge that faces +Z: the end of the inner tube, at z 150
  f.off = w.joints.filter((j) => j !== inner).map((j) => j.key);
  r = await run(part); w = info(r, f).weld;
  let b = beadsOf(r, f);
  ok(!bad(r) && w.seams === 1 && near(w.total, 100 * PI, 1e-9) && b.length === 1, `one seam ring ${w.total.toFixed(3)} mm ${bad(r)} ${JSON.stringify(w.leftOut)}`);
  ok(JSON.stringify(z(b[0])) === '[137.5,142.5]' && near(b[0].volume, ringV(49.2, 50.8), 1e-6) && near(b[0].bbox.max[0], 50.8, 1e-3), `nugget: 5 wide, 10 in from z 150, radius 49.2 to 50.8 (${z(b[0])}, ${b[0].volume.toFixed(3)} / ${ringV(49.2, 50.8).toFixed(3)}, ${b[0].bbox.max[0]})`);
  f.seamShow = 'through'; r = await run(part); b = beadsOf(r, f);
  ok(near(b[0].volume, ringV(48, 52), 1e-6), `through: radius 48 to 52 (${b[0].volume.toFixed(3)} / ${ringV(48, 52).toFixed(3)})`);
  f.seamShow = 'nugget'; f.off = []; r = await run(part);
  ok(info(r, f).weld.seams === 2, 'both ends ticked: two rings ' + beadsOf(r, f).map((x) => z(x)).join(' '));
  f.seamInset = 38; r = await run(part);
  ok(info(r, f).weld.seams === 0 && info(r, f).weld.leftOut.off === 2, 'wider than the overlap: left out ' + JSON.stringify(info(r, f).weld.leftOut));
  // spots ask for no round laps
  Object.assign(f, BD.WELD_SPOT_DEFAULTS, { seam: false }); r = await run(part);
  ok(info(r, f).weld.joints.every((j) => j.kind !== 'lap'), 'Spots finds no round lap, as before');
}
{
  const part = tubes(true);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS });
  let r = await run(part);
  ok(!bad(r), 'half shells build ' + bad(r));
  let w = info(r, f).weld;
  const laps = w.joints.filter((j) => j.kind === 'lap' && j.round), straight = laps.filter((j) => near(j.length, 40, 1e-9));
  ok(laps.length === 4 && straight.length === 2 && laps.filter((j) => near(j.length, 50 * PI, 1e-9)).length === 2, 'two half round edges and two straight edges: ' + w.joints.map((j) => j.kind + ' ' + j.length.toFixed(2) + ' ' + (j.side || []).map((x) => x.toFixed(1))).join(' | '));
  f.off = w.joints.filter((j) => j !== straight[0]).map((j) => j.key);
  r = await run(part); w = info(r, f).weld;
  const b = beadsOf(r, f), ang = 5 / 50, V = 0.5 * ang * (50.8 * 50.8 - 49.2 * 49.2) * 40;
  ok(!bad(r) && w.seams === 1 && near(w.total, 40, 1e-9) && near(b[0].volume, V, 1e-6), `a straight seam 40 mm along the overlap: ${b[0]?.volume.toFixed(3)} / ${V.toFixed(3)} ${bad(r)} ${JSON.stringify(w.leftOut)}`);
  // its center is 10 mm round the sheet from the edge (an angle of 0.2 at radius 50)
  const c = b[0] && [0, 1].map((k) => (b[0].bbox.min[k] + b[0].bbox.max[k]) / 2), th = c && Math.atan2(c[1], Math.abs(c[0]));
  ok(c && near(th, 0.2, 2e-3), 'its middle is 10 mm round from the edge: ' + (th * 50).toFixed(3));
  f.off = w.joints.filter((j) => !(j.kind === 'lap' && near(j.length, 50 * PI, 1e-9))).map((j) => j.key); f.off = f.off.filter((k) => !/\|u1$/.test(k)); f.off.push(...w.joints.filter((j) => /\|u0$/.test(j.key)).map((j) => j.key));
  r = await run(part); w = info(r, f).weld;
  ok(!bad(r) && w.seams === 1 && near(w.total, 50 * PI, 1e-9) && near(beadsOf(r, f)[0].volume, 0.5 * PI * (50.8 * 50.8 - 49.2 * 49.2) * 5, 1e-6), 'a half ring ' + bad(r));
}
{
  const part = tubes(false, true);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_SEAM_DEFAULTS, seamInset: 20 });
  let r = await run(part);
  f.off = info(r, f).weld.joints.filter((j) => !/\|u1$/.test(j.key)).map((j) => j.key); r = await run(part);
  const w = info(r, f).weld;
  ok(!bad(r) && w.seams === 1 && w.leftOut.blocked === 1 && w.total < 100 * PI - 9 && w.total > 100 * PI - 12, `a block on the ring: the seam stops at it and goes on (${w.total.toFixed(3)} mm, ${JSON.stringify(w.leftOut)}) ${bad(r)}`);
}
console.log('a fillet weld in several passes');
{
  const front2 = upright().part, f = weld(front2), one = await run(front2);
  const s = { kind: 'fillet', q: [0, 0, 0], e: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], t0: 0, t1: 100, du: 0, dv: 0 };
  const name = (kind, i) => `w:${kind}${i === null ? '' : i}`;
  ok(JSON.stringify(W.beadTopo(s, 0, 100, { leg: 9 }, name)) === JSON.stringify(W.beadTopo(s, 0, 100, { leg: 9 }, name, 1, 1)), 'pass 1 of 1 is the one-pass bead, same topology and names');
  // the cross-section of a pass, from its own outline: the start face's vertices in the frame's plane (x = 0 here: e is x)
  const area = (topo) => { const p = topo.vertices.filter((v) => Math.abs(v[0]) < 1e-9).map((v) => [v[1], v[2]]); const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); p.sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); return Math.abs(p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2; };
  for (const [du, dv, v, note] of [[0, 0, [0, 0, 1], 'square'], [0.4, 0.2, [0, 0, 1], 'across a gap'], [0, 0, [0, -0.5, Math.sqrt(3) / 2], 'at 120 degrees']]) {
    const x = { ...s, du, dv, v }, whole = area(W.beadTopo(x, 0, 100, { leg: 9 }, name));
    const parts = [1, 2, 3].map((p) => area(W.beadTopo(x, 0, 100, { leg: 9 }, name, p, 3)));
    ok(parts.every((a) => near(a, whole / 3, 1e-9)) && near(parts.reduce((a, b) => a + b), whole, 1e-9), `3 passes ${note}: ${parts.map((a) => a.toFixed(6)).join(', ')} of ${whole.toFixed(6)} mm2`);
  }
  const verts = (p, n) => W.beadTopo(s, 0, 100, { leg: 9 }, name, p, n).vertices.map((v) => v.map((c) => c.toFixed(9)).join());
  ok(verts(1, 3).length === 6 && verts(2, 3).length === 8 && verts(1, 3).filter((v) => verts(2, 3).includes(v)).length === 4, 'the root is a triangle, the next pass a band on its face');
  ok(info(one, f).weld.passes === undefined && beadsOf(one, f).length === 4, 'one pass: four beads, nothing about passes');
}
{
  const { part } = upright();
  const f = weld(part, { leg: 9 });
  let r = await run(part);
  const one = beadsOf(r, f), ids = one.map((b) => b.id), text1 = P.toJSON(part), v1 = JSON.parse(text1).version;
  f.passes = 1; r = await run(part);
  ok(JSON.parse(P.toJSON(part)).version === v1 && v1 < P.VERSION && !/"passes"/.test(P.toJSON(P.readPart(JSON.parse(P.toJSON(part))))), `passes 1 keeps the file's version (${v1}) and is not written back`);
  f.passes = 3; r = await run(part);
  const three = beadsOf(r, f);
  ok(!bad(r) && three.length === 12 && info(r, f).weld.welds === 4 && info(r, f).weld.passes === 3 && near(info(r, f).weld.total, 210), `3 passes: ${three.length} bodies of ${info(r, f).weld.welds} welds ${bad(r)}`);
  ok(one.every((b, i) => near(vol(three.slice(3 * i, 3 * i + 3)), b.volume, 1e-7) && three.slice(3 * i, 3 * i + 3).every((x) => near(x.volume, b.volume / 3, 1e-7))), `each weld's three volumes are equal and add up: ${three.slice(0, 3).map((b) => b.volume.toFixed(4)).join(', ')} of ${one[0].volume.toFixed(4)}`);
  ok(ids.every((id, i) => i === 0 ? three[0].id === id : true), 'the first body keeps its id');
  ok(JSON.parse(P.toJSON(part)).version === 163 && /"passes": ?3/.test(P.toJSON(part)) && P.VERSION >= 163, `passes 3 is saved (version ${JSON.parse(P.toJSON(part)).version})`);
  for (const bad2 of [0, 11, 2.5]) {
    f.passes = bad2;
    const raw = JSON.parse(text1); raw.features.find((x) => x.type === 'weld').passes = bad2;
    let said = ''; try { P.readPart(raw); } catch (e) { said = e.message; }
    ok(!!said, `a file with passes ${bad2} is refused: ${said}`);
  }
  f.passes = 10; f.leg = 0.1; r = await run(part);
  ok(!bad(r) && beadsOf(r, f).length === 40 && near(vol(beadsOf(r, f)), 0.005 * 210, 1e-4), `the smallest leg at 10 passes builds: ${vol(beadsOf(r, f))} mm3 ${bad(r)}`);
  f.leg = 9; f.passes = 3; f.tacks = true; f.tackLength = 1; f.pitch = 1.2; r = await run(part);
  const n = beadsOf(r, f).length, w = info(r, f);
  ok(w.weld.beads === n && n === 3 * w.weld.welds && n <= 500 && n > 497 - 3 && /passes/.test(w.warning), `the cap cuts whole welds: ${n} bodies, ${w.weld.welds} welds, "${w.warning}"`);
}
console.log('flare groove welds: round bars on a plate and side by side');
{
  const PI = Math.PI;
  /** A round bar along X: center (y, z), diameter 2r, x from x0 to x0 + L, drawn on a plane square to X. */
  const bar = (part, r, y, z, x0 = 0, L = 150, op = 'new') => {
    const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: x0 });
    const sk = S.newSketch(); S.addCircle(sk, [y, z], r);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: at.id }, sketch: sk });
    return P.addFeature(part, 'extrude', { sketch: s.id, depth: L, op });
  };
  // the sketch's u, v on the Right plane: found, not assumed
  const probe = P.newPart('probe'); bar(probe, 10, 7, 3, 0, 1);
  const pr = await run(probe), pb = pr.bodies[0].bbox, mid = [1, 2].map((k) => (pb.min[k] + pb.max[k]) / 2);
  const toUV = (y, z) => { const a = mid; const sx = Math.sign(a[0] / (Math.abs(a[0]) > 5 ? 7 : 3)); return Math.abs(Math.abs(a[0]) - 7) < 1e-6 ? [y * Math.sign(a[0]), z * Math.sign(a[1])] : [z * Math.sign(a[1]), y * Math.sign(a[0])]; };
  const setup = ({ lift = 0, x0 = 0, L = 150, y = 0, block = false, props = {} } = {}) => {
    const part = P.newPart('Flare');
    rect(part, front, [0, -40], [200, 40], 6);
    const [u, v] = toUV(y, 16 + lift);
    bar(part, 10, u, v, x0, L);
    if (block) { const z = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 6 }); rect(part, { kind: 'ref', feature: z.id }, [40, 4], [60, 30], 8, 'new'); }
    const f = weld(part, { ...BD.WELD_FLARE_DEFAULTS, ...props });
    return { part, f };
  };
  const area = (r, W, g = 0) => W * (g + r) - (W / 2 * Math.sqrt(r * r - W * W) + r * r / 2 * Math.asin(W / r));
  let { part, f } = setup();
  let r = await run(part), w = info(r, f).weld, b = beadsOf(r, f);
  ok(!bad(r) && w.joints.length === 2 && w.joints.every((j) => j.kind === 'flarebevel' && near(j.length, 150)), `bar on a plate: two flare bevel joints of 150 ${bad(r)} ${w.joints.map((j) => j.kind + ' ' + j.length).join(', ')}`);
  ok(b.length === 2 && w.flares === 2 && near(w.total, 300) && b.every((x) => near(x.volume, 150 * area(10, 6), 1e-6)), `two beads of ${(150 * area(10, 6)).toFixed(4)} mm3: ${b.map((x) => x.volume.toFixed(4))}`);
  const box = (x) => [0, 1, 2].map((k) => x.bbox.max[k] - x.bbox.min[k]);
  ok(b.every((x) => near(box(x)[0], 150) && near(box(x)[1], 6) && near(box(x)[2], 2) && near(x.bbox.min[2], 6)), `150 x 6 x 2 on the plate: ${b.map((x) => box(x).map((v) => v.toFixed(3)).join('x'))}`);
  f.off = [w.joints[0].key]; r = await run(part);
  ok(beadsOf(r, f).length === 1 && info(r, f).weld.joints.filter((j) => j.on).length === 1, 'one side unticked: one bead');
  f.off = []; f.flareFill = 40; r = await run(part); w = info(r, f);
  ok(w.weld.fillCut === true && beadsOf(r, f).every((x) => near(x.volume, 150 * area(10, 10), 1e-6)) && /radius/i.test(w.warning), `a fill above the radius is cut to it: ${beadsOf(r, f).map((x) => x.volume.toFixed(3))} "${w.warning}"`);
  f.flareFill = 6; f.tacks = true; f.tackLength = 10; f.pitch = 40; r = await run(part);
  ok(beadsOf(r, f).length === 8 && near(info(r, f).weld.total, 80), `tacks: ${beadsOf(r, f).length} of 10 mm`);
  Object.assign(f, { tacks: false, stitch: true, stitchLength: 20, stitchPitch: 50, stitchSides: 'staggered' }); r = await run(part);
  const xs = beadsOf(r, f).map((x) => Math.round(x.bbox.min[0])).join();
  ok(beadsOf(r, f).length === 6 && xs === '0,50,100,25,75,125', `intermittent staggered: starts ${xs}`);
  delete f.stitch; f.stitch = false;
  const text = P.toJSON(part), j = JSON.parse(text);
  ok(j.version === 170 && P.VERSION >= 170 && P.readPart(j).features.at(-1).flare === true && P.readPart(j).features.at(-1).flareFill === 6, `saved and read back, file version ${j.version}`);
  for (const [k, v] of [['flareFill', 0.4], ['flareFill', 501], ['spots', true]]) {
    const raw = JSON.parse(text); Object.assign(raw.features.at(-1), k === 'spots' ? { ...BD.WELD_SPOT_DEFAULTS } : { [k]: v });
    let said = ''; try { P.readPart(raw); } catch (e) { said = e.message; }
    ok(!!said, `a file with ${k} ${v} is refused`);
  }
  delete f.flare; delete f.flareFill; r = await run(part);
  ok(!bad(r) && !/"flare/.test(P.toJSON(part)) && JSON.parse(P.toJSON(part)).version === 115 && info(r, f).weld.joints.every((x) => !/flare/.test(x.kind)), `without the choice: today's joints (${info(r, f).weld.joints.length}) and version 115`);
  ({ part, f } = setup({ lift: 0.3 })); r = await run(part); w = info(r, f).weld;
  ok(!bad(r) && w.joints.length === 2 && beadsOf(r, f).every((x) => near(x.volume, 150 * area(10, 6, 0.3), 1e-6) && near(x.bbox.min[2], 6)), `0.3 off the plate: found, the gap filled ${bad(r)} ${beadsOf(r, f).map((x) => x.volume.toFixed(3))} / ${(150 * area(10, 6, 0.3)).toFixed(3)}`);
  ({ part, f } = setup({ lift: 2 })); r = await run(part);
  ok(info(r, f).weld.joints.length === 0 && !!info(r, f).warning, `lifted 2 mm: no joint, "${info(r, f).warning}"`);
  ({ part, f } = setup({ x0: 100, L: 150 })); r = await run(part); w = info(r, f).weld;
  ok(w.joints.length === 2 && w.joints.every((x) => near(x.length, 100)), `hanging 50 over the end: ${w.joints.map((x) => x.length)}`);
  ({ part, f } = setup({ block: true })); r = await run(part); w = info(r, f).weld;
  ok(!bad(r) && w.joints.length === 2 && w.joints.map((x) => Math.round(x.length)).sort((a, c) => a - c).join() === '130,150', `a block on part of one groove: ${w.joints.map((x) => x.length)} ${bad(r)}`);
  // across the plate at 45 degrees: the bar is turned about Z
  ({ part, f } = setup({ x0: -75 }));
  part.features.splice(part.features.indexOf(f), 0, ...[]);
  part.features.pop();
  r = await run(part);
  const barId = r.bodies.find((x) => x.bbox.max[2] > 20).id;
  freeBuild(r, K);
  P.addFeature(part, 'movebody', { ...BD.BODY_DEFAULTS.movebody(), bodies: [barId], mode: 'rotate', axis: { kind: 'world', axis: 'z' }, angle: 45 });
  P.addFeature(part, 'movebody', { ...BD.BODY_DEFAULTS.movebody(), bodies: [barId], mode: 'translate', dx: 100 });
  const g = weld(part, BD.WELD_FLARE_DEFAULTS);
  r = await run(part); w = info(r, g).weld;
  ok(!bad(r) && w.joints.length === 2 && w.joints.every((x) => Math.abs(x.length - 80 * Math.SQRT2) < 0.02), `across at 45 degrees: ${w.joints.map((x) => x.length.toFixed(3))} (80 √2 = ${(80 * Math.SQRT2).toFixed(3)}) ${bad(r)}`);
  // two bars of 20 and 16, touching
  const two = P.newPart('Two');
  bar(two, 10, ...toUV(0, 0));
  bar(two, 8, ...toUV(18, 0));
  const v = weld(two, { ...BD.WELD_FLARE_DEFAULTS, flareFill: 5 });
  r = await run(two); w = info(r, v).weld; b = beadsOf(r, v);
  const I = (R, W) => W / 2 * Math.sqrt(R * R - W * W) + R * R / 2 * Math.asin(W / R), V = 150 * (5 * 18 - I(10, 5) - I(8, 5));
  ok(!bad(r) && w.joints.length === 2 && w.joints.every((x) => x.kind === 'flarev' && near(x.length, 150)) && b.length === 2 && b.every((x) => near(x.volume, V, 1e-6)), `two bars: two flare V grooves of ${V.toFixed(3)} mm3: ${b.map((x) => x.volume.toFixed(3))} ${bad(r)}`);
  ok(b.every((x) => near(x.bbox.max[0] - x.bbox.min[0], 150) && near(Math.max(Math.abs(x.bbox.min[2]), Math.abs(x.bbox.max[2])), 5)), `flat face 5 from the touching line: ${b.map((x) => x.bbox.min[2].toFixed(3) + '..' + x.bbox.max[2].toFixed(3))}`);
  v.flareFill = 30; r = await run(two);
  ok(!bad(r) && info(r, v).weld.fillCut === true && beadsOf(r, v).every((x) => near(x.volume, 150 * (8 * 18 - I(10, 8) - I(8, 8)), 1e-6)), `cut to the smaller radius ${bad(r)}`);
}

console.log('projection welds (0.16)');
{
  const proj = (sk, props = {}) => ({ ...BD.BODY_DEFAULTS.weld(), ...BD.WELD_PROJ_DEFAULTS, projSketch: sk, ...props });
  /** Sheets 200 x 100 x 2 and 200 x 40 x 2 on it, hanging 20 past the edge; a sketch on top of the upper one with `pts`. */
  const setup = (pts = [[50, 90], [80, 90], [83, 90], [120, 110]], props = {}) => {
    const part = P.newPart('Proj');
    rect(part, front, [0, 0], [200, 100], 2);
    const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 2 });
    rect(part, { kind: 'ref', feature: at.id }, [0, 80], [200, 120], 2, 'new');
    const top = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 4 });
    const sk = S.newSketch(), ids = pts.map(([x, y]) => S.addPoint(sk, x, y));
    S.addCircle(sk, [10, 10], 3);   // its center is no place
    const sf = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: top.id }, sketch: sk });
    const f = P.addFeature(part, 'weld', proj(sf.id, props));
    return { part, f, sf, ids };
  };
  const bad = (r) => [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message).join(' | ');
  const beads = (r, f) => r.bodies.filter((b) => b.id.split(':')[0] === f.id).sort((a, b) => a.bbox.min[0] - b.bbox.min[0]);
  const box = (b) => [0, 1, 2].map((k) => +(b.bbox.max[k] - b.bbox.min[k]).toFixed(4));
  const mid = (b) => [0, 1, 2].map((k) => +((b.bbox.max[k] + b.bbox.min[k]) / 2).toFixed(4));

  let { part, f, sf } = setup();
  let r = await run(part), w = info(r, f).weld, b = beads(r, f);
  ok(!bad(r) && w.projections === 2 && b.length === 2 && w.leftOut.crowded === 1 && w.leftOut.off === 1 && w.leftOut.blocked === 0, `round: ${b.length} welds, left out ${JSON.stringify(w.leftOut)} ${bad(r)}`);
  ok(b.every((x) => near(x.volume, Math.PI * 6.25 * 1.6) && box(x).join() === '5,5,1.6' && near(x.bbox.min[2], 1.2)) && mid(b[0]).join() === '50,90,2' && mid(b[1]).join() === '80,90,2', `5 across, 1.6 thick at the contact: ${b.map((x) => box(x) + ' at ' + mid(x))} ${b.map((x) => x.volume.toFixed(3))}`);
  ok(w.joints.length === 1 && w.joints[0].overlap && w.joints[0].n === 1, `one overlap in the list: ${w.joints.length}`);
  f.off = [w.joints[0].key]; r = await run(part);
  ok(beads(r, f).length === 0 && info(r, f).weld.leftOut.off === 4, `overlap unticked: none, ${JSON.stringify(info(r, f).weld.leftOut)}`);
  f.off = []; f.projShape = 'ring'; r = await run(part); b = beads(r, f);
  ok(b.length === 2 && b.every((x) => near(x.volume, Math.PI * (6.25 - 1) * 1.6) && box(x).join() === '5,5,1.6'), `ring 5 outside, 2 inside: ${b.map((x) => x.volume.toFixed(3))} / ${(Math.PI * 5.25 * 1.6).toFixed(3)} ${bad(r)}`);
  f.projShape = 'oval'; r = await run(part); b = beads(r, f);
  const V = (16 + 4 * Math.PI) * 1.6;
  ok(b.length === 2 && b.every((x) => near(x.volume, V) && box(x).join() === '8,4,1.6'), `oval 8 x 4: ${b.map((x) => box(x))} ${b.map((x) => x.volume.toFixed(3))} / ${V.toFixed(3)} ${bad(r)}`);
  f.projTurn = 90; r = await run(part); b = beads(r, f);
  ok(b.every((x) => box(x).join() === '4,8,1.6') && mid(b[0]).join() === '50,90,2', `turned 90: ${b.map((x) => box(x))} at ${mid(b[0])}`);
  f.projLength = 4; r = await run(part);
  ok(beads(r, f).every((x) => near(x.volume, Math.PI * 4 * 1.6)), 'an oval as long as it is wide is round');
  f.projLength = 3; r = await run(part);
  ok(info(r, f).status !== 'ok' && /shorter/i.test(info(r, f).message), `shorter than wide refused: "${info(r, f).message}"`);
  Object.assign(f, { projShape: 'ring', projRing: 2.5 }); r = await run(part);
  ok(info(r, f).status !== 'ok' && /half/i.test(info(r, f).message), `ring width of half the diameter refused: "${info(r, f).message}"`);
  Object.assign(f, { projShape: 'round', projRing: 1.5, projLength: 8, projTurn: 0 });
  // moving a point moves its weld
  const p1 = sf.sketch.entities.find((e) => e.type === 'point' && e.x === 50);
  p1.x = 30; r = await run(part);
  ok(mid(beads(r, f)[0]).join() === '30,90,2', `the point moved: weld at ${mid(beads(r, f)[0])}`);
  // saved and read back
  const text = P.toJSON(part), j = JSON.parse(text);
  ok(j.version === 175 && P.VERSION >= 175 && P.readPart(j).features.at(-1).projections === true && P.readPart(j).features.at(-1).projSketch === sf.id && P.dependsOn(P.readPart(j).features.at(-1)).has?.(sf.id) !== false, `saved and read back, file version ${j.version}`);
  for (const [k, v] of [['projDiameter', 0.4], ['projInto', 96], ['projShape', 'square'], ['spots', true]]) {
    const raw = JSON.parse(text); Object.assign(raw.features.at(-1), k === 'spots' ? { ...BD.WELD_SPOT_DEFAULTS } : { [k]: v });
    let said = ''; try { P.readPart(raw); } catch (e) { said = e.message; }
    ok(!!said, `a file with ${k} ${v} is refused`);
  }
  part.features = part.features.filter((g) => g.id !== sf.id); r = await run(part);
  ok(info(r, f).status !== 'ok' && /gone/i.test(info(r, f).message), `sketch deleted: "${info(r, f).message}"`);
  for (const k of Object.keys(BD.WELD_PROJ_DEFAULTS)) delete f[k];
  r = await run(part);
  ok(!bad(r) && !/"proj/.test(P.toJSON(part)) && JSON.parse(P.toJSON(part)).version === 115 && info(r, f).weld.projections === undefined && info(r, f).weld.joints.every((x) => x.kind !== 'lap'), 'without Projections: no fields, version 115, today\'s joints');

  // a third body over a point; two overlaps under one point; the cap
  ({ part, f } = setup([[50, 90], [80, 90]]));
  part.features.pop();
  const z = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: -3 });
  rect(part, { kind: 'ref', feature: z.id }, [45, 85], [55, 95], 2.9, 'new');   // under the lower sheet, not touching it
  const top = part.features.find((g) => g.type === 'sketch' && g.sketch.entities.some((e) => e.type === 'circle'));
  let g = P.addFeature(part, 'weld', proj(top.id)); r = await run(part);
  ok(beads(r, g).length === 2, `a body clear of the welds is not in the way: ${beads(r, g).length}`);
  g.projInto = 95; const lowRect = part.features.find((x) => x.type === 'plane' && x.d === -3); lowRect.d = -2.9; r = await run(part);
  ok(beads(r, g).length === 2, `still clear: ${beads(r, g).length}`);
  ({ part, f } = setup([[50, 90], [80, 90]]));
  part.features.pop();
  const up = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 1.5 });
  rect(part, { kind: 'ref', feature: up.id }, [45, 85], [55, 95], 1, 'new');   // a block through the contact under the first point
  g = P.addFeature(part, 'weld', proj(part.features.find((x) => x.type === 'sketch' && x.sketch.entities.some((e) => e.type === 'circle')).id)); r = await run(part);
  ok(beads(r, g).length === 1 && info(r, g).weld.leftOut.blocked === 1, `a third body over a point: ${JSON.stringify(info(r, g).weld.leftOut)} ${bad(r)}`);
  // three sheets: one point, two contacts, one weld (the contact nearest the point)
  ({ part, f } = setup([[50, 90]]));
  part.features.pop();
  const third = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 4 });
  rect(part, { kind: 'ref', feature: third.id }, [0, 80], [200, 120], 2, 'new');
  g = P.addFeature(part, 'weld', proj(part.features.find((x) => x.type === 'sketch' && x.sketch.entities.some((e) => e.type === 'circle')).id)); r = await run(part);
  ok(beads(r, g).length === 1 && info(r, g).weld.joints.length === 2 && near(mid(beads(r, g)[0])[2], 4), `two contacts under one point: ${beads(r, g).length} weld at z ${mid(beads(r, g)[0] || { bbox: { min: [0, 0, 0], max: [0, 0, 0] } })[2]}`);
  // rolled sheets: a point over a round lap (tubes 100 and 104 across, overlapping from z 110 to 150) takes its weld along the radius
  {
    const rolled = tubes(), at = P.addFeature(rolled, 'plane', { mode: 'offset', planes: [front], d: 130 }), sk = S.newSketch();
    S.addPoint(sk, 0, 70); S.addPoint(sk, -30, 0);
    const sf = P.addFeature(rolled, 'sketch', { plane: { kind: 'ref', feature: at.id }, sketch: sk });
    const h = P.addFeature(rolled, 'weld', proj(sf.id)); r = await run(rolled);
    const rb = beads(r, h), names = rb.map((x) => mid(x).join(' '));
    // MW.1521: the ends follow the two cylinders; 32 flat sides give a circle 0.64 % smaller, the curve moves the volume by far less
    ok(!bad(r) && rb.length === 2 && rb.every((x) => near(x.volume, 16 * 6.25 * Math.sin(Math.PI / 16) * 1.6, 1e-3)), `rolled sheets: ${rb.length} welds ${rb.map((x) => x.volume.toFixed(4))} ${bad(r)} ${JSON.stringify(info(r, h)?.weld?.leftOut)}`);
    const radii = rb.map((x) => verts(r, x.id).map((v) => Math.hypot(v[0], v[1])));
    ok(radii.every((l) => l.length > 100 && l.every((q) => Math.abs(q - 49.2) < 0.02 || Math.abs(q - 50.8) < 0.02)), `rolled sheets: every end point 0.8 into its sheet (radius 49.2 or 50.8): ${radii.map((l) => [Math.min(...l).toFixed(4), Math.max(...l).toFixed(4)])}`);
    ok(names.every((n) => /(^| )-?(49\.9\d*)( |$)/.test(n)), `on the contact radius 50, along the radius: ${names}`);
    at.d = 80; r = await run(rolled);
    ok(beads(r, h).length === 0 && info(r, h).weld.leftOut.off === 2, `below the lap: none, ${JSON.stringify(info(r, h).weld.leftOut)}`);
  }
  const many = Array.from({ length: 4 }, (_, i) => [10 + 20 * i, 90]);
  const lap = [{ key: 'k', bodies: ['a', 'b'], faces: ['t', 'b'], joints: [{ bodies: ['a', 'b'], stretches: [{ Fa: null }] }] }];
  const flat = (z, n) => ({ n, o: [0, 0, z], tris: [[[0, 0, z], [200, 0, z], [200, 100, z]], [[0, 0, z], [200, 100, z], [0, 100, z]]] });
  lap[0].joints[0].stretches[0] = { Fa: flat(2, [0, 0, 1]), Fb: flat(2, [0, 0, -1]), n: [0, 0, 1] };
  const sheet = (id, z0, z1) => ({ id, faces: [], tris: [flat(z0, [0, 0, -1]).tris, flat(z1, [0, 0, 1]).tris].flat() });
  const got = W.placeProjections(many.map(([x, y]) => [x, y, 4]), lap, new Map([['a', sheet('a', 0, 2)], ['b', sheet('b', 2, 4)]]), { shape: 'round', diameter: 5, into: 40, turn: 0 }, { frame: { x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, most: 3 });
  ok(got.welds.length === 3 && got.capped, `the cap: ${got.welds.length} of 4, capped ${got.capped}`);
}
console.log('projection welds on sheets of any shape (MW.1521)');
{
  const V3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], L = (a) => Math.hypot(...a);
  const offset = (part, d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  const project = (part, pts, plane = front, extra = {}) => { const sk = S.newSketch(); for (const [x, y] of pts) S.addPoint(sk, x, y); const sf = P.addFeature(part, 'sketch', { plane, sketch: sk }); return weld(part, { ...BD.WELD_PROJ_DEFAULTS, projSketch: sf.id, ...extra }); };
  /** A spherical sheet of radii R0, R1 about the origin, 20 degrees wide, revolved. */
  const dome = (part, R0, R1, op) => {
    const sk = S.newSketch(), t = 20 * Math.PI / 180, A = (R, a) => [R * Math.sin(a), R * Math.cos(a)];
    S.addLine(sk, [0, 0], [0, 300], { construction: true });
    S.addArc(sk, [0, 0], A(R0, t), A(R0, 0)); S.addArc(sk, [0, 0], A(R1, t), A(R1, 0)); S.addLine(sk, A(R0, 0), A(R1, 0)); S.addLine(sk, A(R0, t), A(R1, t));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'revolve', { sketch: s.id, ...(op ? { op } : {}) });
  };
  const five = [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]];
  const domes = P.newPart('Domes'); dome(domes, 200, 201.5); dome(domes, 201.5, 203, 'new');
  const f = project(domes, [...five, [90, 0]]);
  for (const shape of ['round', 'ring', 'oval']) {
    f.projShape = shape;
    const r = await run(domes), w = info(r, f).weld, list = beadsOf(r, f);
    ok(!bad(r) && list.length === 5 && w.leftOut.off === 1, `domes, ${shape}: ${list.length} welds, the point beside the sheets named ${JSON.stringify(w.leftOut)} ${bad(r)}`);
    let worst = 0, depth = 0;
    for (const b of list) {
      const all = verts(r, b.id), lo = all.filter((v) => L(v) < 201.5), hi = all.filter((v) => L(v) > 201.5);
      for (const v of all) depth = Math.max(depth, Math.abs(Math.abs(L(v) - 201.5) - 0.6));
      const mean = (l) => [0, 1, 2].map((k) => l.reduce((a, v) => a + v[k], 0) / l.length), a = mean(lo), d = V3(mean(hi), a);
      worst = Math.max(worst, Math.acos(Math.min(1, Math.abs(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / L(a) / L(d))) * 180 / Math.PI);
    }
    ok(worst < 0.2 && depth < 0.02, `domes, ${shape}: axes through the center within ${worst.toFixed(4)} degrees, ends 0.6 deep within ${depth.toFixed(4)} mm`);
  }
  {
    f.projShape = 'ring';
    const r = await run(domes), eng = reg.get('nurbs'), st = eng.toStep(r.solids.map((x) => x.handle)), read = eng.fromStep(st.text);
    const vols = read.solids.map((x) => eng.measure(x).volume), welds = vols.filter((v) => v < 100);
    ok(r.solids.every((x) => x.engine === 'nurbs') && read.count === 7 && welds.length === 5 && welds.every((v) => near(v, beadsOf(r, f)[0].volume, 1e-4)), `STEP with ring welds on a dome read back: ${read.count} closed solids, welds ${welds.map((v) => v.toFixed(3))}`);
    f.projShape = 'oval';
  }
  const keys = info(await run(domes), f).weld.joints.map((J) => J.key);
  const back = P.readPart(JSON.parse(P.toJSON(domes))), r2 = await run(back);
  ok(keys.length === 1 && /^overlap\|/.test(keys[0]) && info(r2, back.features.at(-1)).weld.joints.map((J) => J.key).join() === keys.join() && beadsOf(r2, back.features.at(-1)).length === 5, `saved and read back: the same welds on the same overlap ${keys}`);
  back.features.at(-1).off = keys;
  ok(beadsOf(await run(back), back.features.at(-1)).length === 0, 'the overlap unticked: no welds');

  const discs = P.newPart('Discs'), disc = (plane, R, op) => { const sk = S.newSketch(); S.addCircle(sk, [0, 0], R); const s = P.addFeature(discs, 'sketch', { plane, sketch: sk }); P.addFeature(discs, 'extrude', { sketch: s.id, depth: 2, ...(op ? { op } : {}) }); };
  disc(front, 40); disc(offset(discs, 2), 25, 'new');
  const g = project(discs, [[0, 0], [10, 0], [30, 0]]);
  let r = await run(discs);
  ok(!bad(r) && beadsOf(r, g).length === 2 && info(r, g).weld.leftOut.off === 1 && beadsOf(r, g).every((b) => near(b.volume, Math.PI * 6.25 * 1.6, 1e-6)), `two round discs: ${beadsOf(r, g).length} welds, flat ends, the plain volume ${beadsOf(r, g).map((b) => b.volume.toFixed(4))}`);
  discs.features.pop();
  const sp = weld(discs, BD.WELD_SPOT_DEFAULTS); r = await run(discs);
  ok(info(r, sp).weld.joints.length === 0 && beadsOf(r, sp).length === 0, `spot welds on the discs: as before, no lap edge (${info(r, sp).message || ''})`);

  const cones = P.newPart('Cones'), cone = (dx, op) => {
    const sk = S.newSketch(), q = [[30 + dx, 0], [60 + dx, 40], [62 + dx, 40], [32 + dx, 0]];
    S.addLine(sk, [0, -50], [0, 200], { construction: true }); for (let i = 0; i < 4; i++) S.addLine(sk, q[i], q[(i + 1) % 4]);
    const s = P.addFeature(cones, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(cones, 'revolve', { sketch: s.id, ...(op ? { op } : {}) });
  };
  cone(0); cone(2, 'new');
  const c = project(cones, [[47, 0], [-47, 0], [0, 47]]);
  r = await run(cones);
  // the contact: radius 32 + 0.75 h; each end 0.8 along the cone's normal (cos = 0.8 from the radius): 0.64 = 0.8 * 0.8 ... on the radius 1.0
  const off = beadsOf(r, c).flatMap((b) => verts(r, b.id).map((v) => Math.abs(Math.abs((Math.hypot(v[0], v[1]) - (32 + 0.75 * Math.abs(v[2]))) * 0.8) - 0.64)));
  ok(!bad(r) && beadsOf(r, c).length === 3 && Math.max(...off) < 0.02, `a cone in a cone: ${beadsOf(r, c).length} welds, ends 40 % of 1.6 deep within ${Math.max(...off).toFixed(4)} mm ${bad(r)}`);

  // free-form: a loft through three arcs of different height, and the same moved up by its thickness
  const free = P.newPart('Free');
  for (const dz of [0, 1.5]) {
    const sections = [[-30, 6], [0, 10], [30, 5]].map(([x, h]) => {
      const sk = S.newSketch(), arc = (y) => S.addArc(sk, [0, y + h - (1600 + h * h) / (2 * h)], [40, y], [-40, y]);
      arc(dz); arc(dz + 1.5); S.addLine(sk, [-40, dz], [-40, dz + 1.5]); S.addLine(sk, [40, dz], [40, dz + 1.5]);
      return { sketch: P.addFeature(free, 'sketch', { plane: { kind: 'ref', feature: P.addFeature(free, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: x }).id }, sketch: sk }).id };
    });
    P.addFeature(free, 'loft', { sections, ...(dz ? { op: 'new' } : {}) });
  }
  const h = project(free, [[-10, -15], [10, 10], [0, 0], [15, -5]], { kind: 'base', name: 'top' });
  r = await run(free);
  ok(!bad(r) && beadsOf(r, h).length === 4 && info(r, h).weld.joints.length === 1, `two free-form sheets: ${beadsOf(r, h).length} welds ${bad(r)} ${JSON.stringify(info(r, h)?.weld?.leftOut)}`);
}
console.log('plug, slot and stud welds');
/** A lower sheet [0,200] x [0,100] x 2 and on it an upper sheet x 3 with a 10 mm hole at (40,50), a 10 x 30 slot round (100,50) and a square hole at (160,50). */
const plugged = () => {
  const part = P.newPart('Plug');
  rect(part, front, [0, 0], [200, 100], 2);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 2 });
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [200, 100]); S.addCircle(sk, [40, 50], 5); SH.addSlotOverall(sk, [85, 50], [115, 50], 10); S.addRect(sk, [155, 45], [165, 55]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: at.id }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 3, op: 'new' });
  return { part, sk, sketch: s };
};
{
  const { part } = plugged();
  const f = weld(part, BD.WELD_PLUG_DEFAULTS);
  let r = await run(part);
  let w = info(r, f).weld;
  ok(!bad(r) && w.joints.map((J) => J.kind).sort().join() === 'plug,slot', `openings listed: ${w.joints.map((J) => J.kind)} (the square hole is not) ${bad(r)}`);
  const plug = Math.PI * 25 * 3, slot = (20 * 10 + Math.PI * 25) * 3;
  ok(near(vol(beadsOf(r, f)), plug + slot, 1e-4) && beadsOf(r, f).every((b) => near(b.bbox.min[2], 2) && near(b.bbox.max[2], 5)), `full depth: ${vol(beadsOf(r, f)).toFixed(3)} = ${(plug + slot).toFixed(3)}`);
  f.plugDepth = 2; r = await run(part);
  ok(beadsOf(r, f).every((b) => near(b.bbox.max[2] - b.bbox.min[2], 2) && near(b.bbox.min[2], 2)), 'fill depth 2: 2 mm high from the lower sheet');
  f.plugDepth = 30; r = await run(part);
  ok(beadsOf(r, f).every((b) => near(b.bbox.max[2], 5)), 'a depth above the sheet fills the thickness only');
  const text = P.toJSON(part), j = JSON.parse(text), back = P.readPart(j).features.at(-1);
  ok(j.version === 178 && back.plug === true && back.plugDepth === 30 && back.studDiameter === 6, `saved and read back, version ${j.version}`);
  delete f.plugDepth; f.off = [info(r, f).weld.joints[0].key]; r = await run(part);
  ok(beadsOf(r, f).length === 1, 'an unticked opening gets no bead');
  ok(W.findOpenings([], {}).list.length === 0, 'no bodies, no openings');
}
{   // no sheet under, and a hole half over the edge of the lower sheet
  const { part } = plugged();
  part.features[1].depth = 2;
  const low = part.features[0].sketch;
  const xs = low.entities.filter((e) => e.type === 'point' && e.x === 200);
  for (const p of xs) p.x = 40;   // the lower sheet now ends under the middle of the round hole
  const f = weld(part, BD.WELD_PLUG_DEFAULTS), r = await run(part);
  ok(info(r, f).weld.joints.length === 0 && beadsOf(r, f).length === 0 && info(r, f).warning, `a hole half over the edge and a slot with nothing under: ${info(r, f).weld.joints.length} listed`);
}
{   // studs
  const { part } = plugged();
  const top = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 5 }), sk = S.newSketch();
  S.addPoint(sk, 20, 20); S.addPoint(sk, 60, 20); S.addPoint(sk, 250, 20); S.addPoint(sk, 40, 50);
  const sf = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: top.id }, sketch: sk });
  const f = weld(part, { ...BD.WELD_PLUG_DEFAULTS, studSketch: sf.id });
  const r = await run(part), w = info(r, f).weld, studs = w.joints.filter((J) => J.kind === 'stud');
  ok(!bad(r) && studs.length === 2 && w.leftOut.off === 2, `two studs, a point off the sheet and one over a hole left out: ${JSON.stringify(w.leftOut)} ${bad(r)}`);
  const made = beadsOf(r, f).filter((b) => studs.some((J) => J.made.includes(b.id)));
  ok(made.length === 2 && made.every((b) => near(b.volume, Math.PI * 9 * 20, 1e-4) && near(b.bbox.min[2], 5) && near(b.bbox.max[2], 25)), 'round, 6 across, 20 long, standing on the face');
  ok([...P.dependsOn(f)].includes(sf.id), 'the step depends on its sketch');
  f.studDiameter = 51;
  let refused = false; try { P.readPart(JSON.parse(P.toJSON(part))); } catch { refused = true; }
  ok(refused, 'a stud of 51 across is refused in a file');
}
console.log('beads along picked edges');
{
  const { part } = upright();
  const f = weld(part, { ...BD.WELD_PICK_DEFAULTS, leg: 4 });
  let r = await run(part);
  ok(info(r, f).status === 'ok' && !beadsOf(r, f).length && info(r, f).warning, 'no picks: nothing made, said in words');
  // the upright's front foot edge (on the base) and its top front edge (no second plate)
  const edgeAt = (z) => r.edges.find((e) => e.type === 'line' && Math.abs(e.a[2] - z) < 1e-6 && Math.abs(e.b[2] - z) < 1e-6 && Math.abs(e.a[1]) < 1e-6 && Math.abs(e.b[1]) < 1e-6 && Math.abs(e.len - 100) < 1e-6);
  const faceBody = (e) => r.faceBody[r.faces.findIndex((x) => x.name === e.faces[0])];
  const pick = (e) => ({ body: faceBody(e), edge: { faces: [...e.faces], at: [...e.at] } });
  const foot = edgeAt(10), top = edgeAt(60);
  f.picks = [pick(foot), pick(top)]; r = await run(part);
  let w = info(r, f).weld;
  ok(!bad(r) && w.joints.map((J) => J.kind).join() === 'fillet,edge', `foot: a fillet; top: a round bead (${w.joints.map((J) => J.kind)}) ${bad(r)}`);
  const cap = (W0, H) => { const a = W0 / 2, R = (a * a + H * H) / (2 * H); return R * R * Math.asin(a / R) - a * (R - H); };
  const vs = beadsOf(r, f).map((b) => b.volume);
  ok(near(vs[0], 0.5 * 16 * 100, 1e-4) && near(vs[1], cap(6, 2) * 100, 1e-3), `volumes ${vs.map((v) => v.toFixed(2))} = 800, ${(cap(6, 2) * 100).toFixed(2)}`);
  f.picks = [pick(foot)]; Object.assign(f, { tacks: true }); r = await run(part);
  ok(beadsOf(r, f).length === 3, 'tacks along a picked edge: ' + beadsOf(r, f).length);
  f.tacks = false;
  f.picks = [{ body: faceBody(foot), edge: { faces: ['gone.a', 'gone.b'], at: [0, 0, 0] } }]; r = await run(part);
  ok(info(r, f).weld.missing.length === 1 && !beadsOf(r, f).length && info(r, f).warning, 'an edge that is gone is counted and said');
  // a line of a sketch on the base's top face
  const top10 = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 }), sk = S.newSketch(), line = S.addLine(sk, [0, -10], [80, -10]);
  const sf = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: top10.id }, sketch: sk });
  part.features.splice(part.features.indexOf(f), 1); part.features.push(f);
  f.picks = [{ sketch: sf.id, line: typeof line === 'string' ? line : line.id }]; r = await run(part);
  w = info(r, f).weld;
  ok(!bad(r) && w.joints.length === 1 && w.joints[0].kind === 'edge' && near(w.total, 80, 1e-6), `a sketch line on a face: a round bead 80 long ${bad(r)} ${JSON.stringify(w.missing)}`);
  const text = P.toJSON(part), j = JSON.parse(text), back = P.readPart(j).features.at(-1);
  ok(j.version === 178 && back.picked === true && back.picks.length === 1 && [...P.dependsOn(back)].includes(sf.id), `saved and read back, version ${j.version}`);
  f.picks = Array.from({ length: 201 }, () => f.picks[0]);
  let refused = false; try { P.readPart(JSON.parse(P.toJSON(part))); } catch { refused = true; }
  ok(refused, '201 picks are refused in a file');
}
{
  const { part } = upright(); const f = weld(part), a = P.toJSON(part);
  ok(!/"(plug|picked|picks|studSketch)"/.test(a) && JSON.parse(a).version === 115, 'without the new modes nothing new is written');
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
