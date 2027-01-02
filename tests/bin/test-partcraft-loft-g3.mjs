#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-loft-g3.mjs — MW.1748: a loft end that also takes the change of curvature (G3) of the faces beside it.
 * The readings are held against heights found by halving, the loft beside a bell of known outline r(y) against its first three
 * derivatives, and volumes against hand arithmetic. The last part builds on the Exact Solids engine where its library is present.
 *   node bin/test-partcraft-loft-g3.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
/** A check that throws is a failed check: the others still run. */
const part = async (name, run) => { console.log('\n' + name); try { await run(); } catch (e) { ok(false, `${name}: ${e.code || ''} ${e.message}`); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), V = await import(DEV + 'vec.js'), N = await import(DEV + 'nurbs/index.js');
const LG = await import(DEV + 'loft-guided.js'), NB = await import(DEV + 'loft-neighbor.js'), T = await import(DEV + 'loft-tip.js'), W = await import(DEV + 'loft-ring-words.js');
const near = (a, b, e) => Math.abs(a - b) <= e;

// ------------------------------------------------------------------------------------------------ helpers
/** An end condition as the exact builder makes it, on the faces `tp`; `n`: the normal of the section's plane. */
const cond = (tp, n, kind, strength = 1) => {
  const c = { kind, strength, dir: (p, along) => NB.tangentAway(tp, p, along, n, 's') };
  c.face = (p) => NB.curvedAway(tp, p, n, 's');
  c.bend = (p, along, d1) => NB.bendAway(c.face(p), d1, along, 's');
  if (kind === 'G3') c.bend3 = (p, along, d1, d2) => NB.turnAway(c.face(p), d1, d2);
  return c;
};
const plane = (deg) => { const a = (deg * Math.PI) / 180, n = [Math.sin(a), Math.cos(a), 0], x = [Math.cos(a), -Math.sin(a), 0]; return { n, x, y: V.cross(n, x) }; };
const round = (r, c, deg = 0, turn = 0) => { const p = plane(deg), x = V.add(V.mul(p.x, Math.cos(turn)), V.mul(p.y, Math.sin(turn))); return { n: p.n, ring: [{ kind: 'circle', c, x, y: V.cross(p.n, x), r }] }; };
const box = (a, b, c, deg = 0) => { const p = plane(deg), Q = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => V.add(c, V.add(V.mul(p.x, u / 2), V.mul(p.y, v / 2)))); return { n: p.n, ring: Q.map((q, i) => ({ kind: 'line', a: q, b: Q[(i + 1) % 4] })) }; };
const skin = (s) => { const cvs = Array.from({ length: s.nu }, (_, i) => Array.from({ length: s.nv }, (_, j) => s.cps.slice((i * s.nv + j) * 3, (i * s.nv + j) * 3 + 3))); return { degU: s.du, degV: s.dv, knotsU: s.ku, knotsV: s.kv, cvs, w: s.w ? cvs.map((r, i) => r.map((_, j) => s.w[i * s.nv + j])) : null }; };
const sides = (topo) => topo.faces.filter((f) => /\.side:/.test(f.name)).map((f) => skin(f.s));
const loft = (list, more = {}) => LG.loftGuided(N, { sections: list.map((s) => s.ring), ...more });
/** The largest distance between the edges two neighboring side faces share. */
const apart = (list) => { let d = 0; list.forEach((s, i) => { for (let k = 0; k <= 16; k++) d = Math.max(d, V.len(V.sub(N.surface.point(s, 1, k / 16), N.surface.point(list[(i + 1) % list.length], 0, k / 16)))); }); return d; };

// ------------------------------------------------------------------------------------------------
await part('How the curvature of a face changes, against heights found by halving', async () => {
  const z = V.norm([1, 2, 3]), x = V.norm(V.cross(z, [1, 0, 0])), y = V.cross(z, x), o = [5, -3, 2];
  const at = (r, h, a) => V.add(o, V.add(V.mul(z, h), V.mul(V.add(V.mul(x, Math.cos(a)), V.mul(y, Math.sin(a))), r)));
  const split = (p) => { const q = V.sub(p, o), h = V.dot(q, z); return [V.len(V.sub(q, V.mul(z, h))), h]; };
  const faces = [
    ['cone', { kind: 'cone', a: 0.3 }, at(20 * Math.tan(0.3), 20, 0.7), (p) => { const [r, h] = split(p); return r - h * Math.tan(0.3); }],
    ['ring, outside', { kind: 'torus', R: 30, r: 8 }, at(30 + 8 * Math.cos(1), 8 * Math.sin(1), 0.4), (p) => { const [r, h] = split(p); return Math.hypot(r - 30, h) - 8; }],
    ['ring, inside', { kind: 'torus', R: 30, r: 8 }, at(30 + 8 * Math.cos(2.5), 8 * Math.sin(2.5), 2.4), (p) => { const [r, h] = split(p); return Math.hypot(r - 30, h) - 8; }],
    ['cylinder', { kind: 'cylinder', r: 8 }, at(8, 3, 0.4), (p) => split(p)[0] - 8],
  ];
  for (const [name, s, p, F] of faces) {
    const f = NB.curvedAway([{ edges: [{ c: { kind: 'line', p, d: [1, 0, 0] }, t: [0, 1] }], faces: [{ s: { ...s, o, x, y, z }, loops: [[1]] }] }], p, [0, 0, 1], 's')[0];
    const a = V.norm(V.cross(f.n, [0.3, 0.5, 0.1])), b = V.cross(f.n, a);
    let off = 0;
    for (const turn of [0, 0.5, 1.2, 2.2]) {
      const d = V.add(V.mul(a, Math.cos(turn)), V.mul(b, Math.sin(turn)));
      const height = (X) => { let lo = -2, hi = 2; const g = (h) => F(V.add(p, V.add(V.mul(d, X), V.mul(f.n, h)))), sign = Math.sign(g(lo)); for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (Math.sign(g(m)) === sign) lo = m; else hi = m; } return (lo + hi) / 2; };
      const e = 0.05, third = (height(2 * e) - 2 * height(e) + 2 * height(-e) - height(-2 * e)) / (2 * e ** 3);
      off = Math.max(off, Math.abs(V.dot(f.rate(d), f.n) - third));
    }
    ok(off < 2e-6, `${name}: in four directions within ${off.toExponential(1)} 1/mm2`);
  }
});

/** The face a line in the plane z = 0 sweeps round Y, as the exact engines write it; its top is the circle of 9 mm at y = 0. `slip`: the last column
 *  of points is off by this share, as rounding leaves it. */
function turned(line, slip = 0) {
  const s = N.construct.revolve(line, [0, 0, 0], [0, 1, 0]).surface;
  for (const row of s.cvs) row[row.length - 1] = V.mul(row[row.length - 1], 1 + slip);
  return { faces: [{ edges: [{ c: { kind: 'circle', c: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], a: 9, b: 9 }, t: [0, 2 * Math.PI] }], faces: [{ s: { kind: 'nurbs', du: s.degU, dv: s.degV, nu: s.cvs.length, nv: s.cvs[0].length, ku: s.knotsU, kv: s.knotsV, cps: s.cvs.flat(2), w: s.w ? s.w.flat() : undefined }, loops: [[1]] }] }] };
}
// a bell turned round Y, outline r(y) = 9 - 0.3 y + 0.02 y^2 + 0.002 y^3 for y from -12 to 0: r' = -0.3, r'' = 0.04, r''' = 0.012 at its top
const bell = (() => {
  const r = [9, -0.3, 0.02, 0.002], a = -12, f = (y) => r.reduce((t, c, i) => t + c * y ** i, 0), d = (y) => r[1] + 2 * r[2] * y + 3 * r[3] * y * y;
  const line = { deg: 3, knots: [0, 0, 0, 0, 1, 1, 1, 1], w: null, cvs: [[f(a), a, 0], [f(a) + (d(a) * 12) / 3, a + 4, 0], [f(0) - (d(0) * 12) / 3, -4, 0], [f(0), 0, 0]] };
  return turned(line);
})();
/** r', r'', r''' of the loft's outline where it leaves y = 0, from its own derivatives by the chain rule. */
const outline = (s) => {
  const D = N.surface.derivs(s, 0.37, 0, 3)[0], p = D[0], h = Math.hypot(p[0], p[2]), e = [p[0] / h, 0, p[2] / h];
  const [r1, r2, r3] = [1, 2, 3].map((k) => V.dot(D[k], e)), [y1, y2, y3] = [1, 2, 3].map((k) => D[k][1]);
  const a = r1 / y1, b = (r2 - a * y2) / y1 ** 2, c = (r3 - 3 * b * y1 * y2 - a * y3) / y1 ** 3;
  return [a, b, c];
};
const is = (got, want, e) => got.every((v, i) => near(v, want[i], e));

await part('A loft that leaves a bell runs on with its slope, its bend and the change of its bend', async () => {
  const up = [round(9, [0, 0, 0]), round(14, [0, 20, 0])], start = (k, s) => ({ start: cond(bell.faces, [0, 1, 0], k, s) });
  for (const st of [0.5, 1, 1.5]) {
    const out = loft(up, start('G3', st)), o = outline(sides(out.topo)[0]);
    ok(is(o, [-0.3, 0.04, 0.012], 1e-9), `G3, strength ${st}: r' ${o[0].toFixed(6)}, r'' ${o[1].toFixed(6)}, r''' ${o[2].toFixed(6)}`);
    ok(out.ends.start.level === 'G3' && out.ends.start.dk3 < 1e-9, `and is measured so (${JSON.stringify(out.ends.start)})`);
  }
  const c = loft(up, start('curvature', 1)), o = outline(sides(c.topo)[0]);
  ok(is(o.slice(0, 2), [-0.3, 0.04], 1e-9) && Math.abs(o[2] - 0.012) > 1e-4 && c.ends.start.level === 'G2' && c.ends.start.dk3 === undefined, `Curvature keeps slope and bend only, and says G2 (r''' ${o[2].toFixed(6)})`);
  // the same bell from the other side: the loft arrives at it
  const down = loft([round(14, [0, 20, 0]), round(9, [0, 0, 0])], { end: cond(bell.faces, [0, 1, 0], 'G3') });
  ok(down.ends.end.level === 'G3' && down.ends.end.dk3 < 1e-9, 'as the last section too');
});

await part('Three and four sections', async () => {
  const up = [0, 15, 35, 50], list = [9, 14, 8, 12].map((r, i) => round(r, [0, up[i], 0]));
  for (const n of [3, 4]) {
    const secs = list.slice(0, n), v = up.slice(0, n).map((y) => y / up[n - 1]), g3 = sides(loft(secs, { start: cond(bell.faces, [0, 1, 0], 'G3') }).topo)[0];
    // the same speed with Curvature: three quarters of 0.8 is three fifths of 1
    const g2 = sides(loft(secs, { start: cond(bell.faces, [0, 1, 0], 'curvature', 0.8) }).topo)[0];
    ok(is(outline(g3), [-0.3, 0.04, 0.012], 1e-8), `${n} sections: G3 at the start`);
    const radius = (q) => { const p = N.surface.point(g3, 0.4, q); return Math.hypot(p[0], p[2]); }, gap = (q) => V.len(V.sub(N.surface.point(g3, 0.4, q), N.surface.point(g2, 0.4, q)));
    ok(v.every((q, i) => near(N.surface.point(g3, 0.4, q)[1], up[i], 1e-8) && near(radius(q), [9, 14, 8, 12][i], 1e-8)), 'every section is met');
    const after = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((q) => gap(v[1] + (1 - v[1]) * q))), before = Math.max(...[0.3, 0.5, 0.7].map((q) => gap(v[1] * q)));
    ok(after < 1e-8 && before > 1e-4, `from the second section on it is the loft Curvature makes (${after.toExponential(1)}; before it up to ${before.toFixed(4)} mm apart)`);
  }
});

await part('Faces that lean, twist and meet in corner lines: the side faces get the control points they need', async () => {
  const cases = [
    ['tilted circles', [round(12, [0, 0, 0]), round(15, [2, 15, 0], 10), round(9, [8, 30, 0], 25)], [round(14, [20, 45, 0], 40)]],
    ['tilted rectangles', [box(24, 20, [0, 0, 0]), box(30, 26, [2, 15, 0], 10), box(18, 16, [8, 30, 0], 25)], [box(28, 14, [20, 45, 0], 40)]],
    ['rectangles moved sideways', [box(24, 20, [0, 0, 0]), box(30, 12, [0, 15, 0]), box(18, 16, [5, 30, 3], 12)], [box(28, 14, [0, 45, 0])]],
    ['straight rectangles', [box(30, 20, [0, 0, 0]), box(36, 26, [0, 15, 0]), box(20, 16, [0, 30, 0])], [box(30, 12, [0, 55, 0])]],
  ];
  for (const [name, below, above] of cases) {
    const top = below.at(-1), faces = [loft(below).topo], out = loft([top, ...above], { start: cond(faces, top.n, 'G3') }), e = out.ends.start, list = sides(out.topo);
    ok(e.level === 'G3' && e.angle < 0.1 && e.dk < 0.001, `${name}: G3 all along (angle ${e.angle.toFixed(5)}, curvature ${e.dk.toExponential(1)}, its change ${e.dk3.toExponential(1)})`);
    ok(apart(list) < 1e-9, `the side faces still meet in the same corner lines (${apart(list).toExponential(1)} mm)`);
  }
});

await part('What is not reached is said, and why', async () => {
  // square to round: the faces beside the circle meet in creases of their own, where the curvature jumps
  const ring = round(10, [0, 50, 0]), quarters = (r, c) => ({ n: [0, 1, 0], ring: [0, 1, 2, 3].map((k) => ({ kind: 'arc', c, x: [1, 0, 0], y: [0, 0, -1], r, t0: (k * Math.PI) / 2 + Math.PI / 4, t1: ((k + 1) * Math.PI) / 2 + Math.PI / 4 })) });
  const sq = box(30, 20, [0, 0, 0]), turned = { n: sq.n, ring: [2, 3, 0, 1].map((i) => sq.ring[i]) };
  const duct = [loft([turned, quarters(10, [0, 50, 0])]).topo], e = loft([ring, round(14, [0, 75, 0])], { start: cond(duct, [0, 1, 0], 'G3') }).ends.start;
  ok(e.level < 'G3', `beside a square-to-round duct: ${e.level}`);
  const words = W.loftEndWords(e, 'start', false), full = W.loftEndWords({ angle: 0, dk: 0, dk3: 0, level: 'G3' }, 'end', false);
  ok(/^Start, measured: angle/.test(words) && /Curvature change difference [\d.]+ 1\/mm²\. Reached: /.test(words) && /differ too much/.test(words), words);
  ok(/Reached: curvature change \(G3\)\.$/.test(full) && /^End, measured/.test(full), full);
  ok(/guide curves/.test(W.loftEndWords({ angle: 0, dk: 0.01, dk3: 0.1, level: 'G1' }, 'start', true)), 'guide curves are named as the reason');
  ok(/Reached: curvature \(G2\)\.$/.test(W.loftEndWords({ angle: 0, dk: 0, level: 'G2' }, 'start', false)), 'a Curvature end that reaches G2 says so, without a reason');
});

await part('Just beside the seam of a face that closes on itself', async () => {
  let worst = 0;
  const bulb = { deg: 2, knots: [0, 0, 0, 1, 1, 1], w: null, cvs: [[10, -30, 0], [22.5, -14.5, 0], [9, 0, 0]] }, lean = 13.5 / 14.5;
  for (const slip of [0, 1e-12, -1e-12]) for (let i = -50; i <= 50; i++) {
    const a = i * 0.002 + 0.001, f = NB.curvedAway(turned(bulb, slip).faces, [9 * Math.cos(a), 0, 9 * Math.sin(a)], [0, 1, 0], 's')[0], want = V.norm([Math.cos(a), lean, Math.sin(a)]);
    worst = Math.max(worst, (Math.acos(Math.min(1, Math.abs(V.dot(f.n, want)))) * 180) / Math.PI);
  }
  ok(worst < 1e-3, `the normal is read there as elsewhere (largest error ${worst.toFixed(5)} degrees)`);
});

await part('Into a point', async () => {
  const start = cond(bell.faces, [0, 1, 0], 'G3'), rings = [round(9, [0, 0, 0]).ring];
  const one = T.tipSkin(N, rings, [0, 25, 0], { start }), two = T.tipSkin(N, [...rings, round(8, [0, 12, 0]).ring], [0, 30, 0], { start });
  ok(one.ends.start.level === 'G3' && two.ends.start.level === 'G3', `one outline and two: ${one.ends.start.level}, ${two.ends.start.level}`);
  ok(is(outline(sides(one)[0]), [-0.3, 0.04, 0.012], 1e-8), 'with the slope, bend and change of bend of the bell');
});

// ------------------------------------------------------------------------------------------------ the part
const base = { kind: 'base', name: 'top' };
const at = (p, d) => (d ? { kind: 'ref', feature: P.addFeature(p, 'plane', { mode: 'offset', planes: [base], d }).id } : base);
const sketch = (p, d, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(p, 'sketch', { plane: at(p, d), sketch: sk }).id; };
const rect = (a, b) => (sk) => S.addRect(sk, [-a / 2, -b / 2], [a / 2, b / 2]);
const neck = (more, top = rect(16, 16)) => {
  const p = P.newPart('Neck');
  P.addFeature(p, 'extrude', { sketch: sketch(p, 0, rect(16, 16)), op: 'add', end: 'blind', depth: 10 });
  const a = sketch(p, 10, rect(16, 16)), b = sketch(p, 30, top);
  return { p, f: P.addFeature(p, 'loft', { ruled: false, op: 'add', sections: [{ sketch: a }, { sketch: b }], ...more }) };
};
const G3 = { kind: 'G3', strength: 1 };

await part('The file', async () => {
  const { p, f } = neck({ startCond: { kind: 'G3', strength: 1.5 } }), text = P.toJSON(p), back = P.readPart(text).features.find((x) => x.id === f.id);
  ok(back.startCond?.kind === 'G3' && back.startCond.strength === 1.5, 'the end is kept');
  ok(JSON.parse(text).version === 285 && P.VERSION >= 285, `file version ${JSON.parse(text).version}`);
  ok(JSON.parse(P.toJSON(neck({ startCond: { kind: 'curvature', strength: 1 } }).p)).version < 285, 'a loft without it keeps its version');
  let why = '';
  try { P.readPart(text.replace('"G3"', '"G5"')); } catch (e) { why = e.message; }
  ok(why, `another kind is refused: ${why}`);
});

await part('The default kernel says what is needed', async () => {
  const at3 = path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js');
  const M = await (await import(pathToFileURL(at3).href)).default(); M.setup();
  const { regenerate } = await import(DEV + 'kernel.js'), { p, f } = neck({ startCond: G3 });
  const r = regenerate(p, M, { checkpoints: false }).results.get(f.id);
  ok(r?.status !== 'ok' && /needs Exact Solids/.test(r.message), `${r?.status}: ${r?.message}`);
});

const { modulePath } = await import(pathToFileURL(path.join(ROOT, 'tools/kernel-smlib/engine-node.mjs')).href);
if (!fs.existsSync(modulePath)) console.log('\nExact Solids: its library is not here, these checks are left out');
else await part('Exact Solids', async () => {
  const KRN = await import(DEV + 'kernel/index.js'), { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js'), { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js'), { buildExact } = await import(DEV + 'krn-build.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready(); return e; } };
  const build = async ({ p, f }) => { const r = await buildExact(p, K, { checkpoints: false }); return { ...r.results.get(f.id), V: r.stats?.volume }; };
  let r = await build(neck({ startCond: G3 }));
  ok(r.status === 'ok' && near(r.V, 16 * 16 * 30, 1e-3) && r.loftEnds?.start.level === 'G3', `a 16 mm square neck carried on to the same square stays a 16 x 16 x 30 bar: ${r.V} mm3 ${r.message || ''}`);
  // the Help's example: the loft starts in the middle of the slope of another loft, corner lines and all
  const p = P.newPart('Help'), low = [[0, 30, 20], [15, 36, 26], [30, 20, 16]].map(([y, a, b]) => ({ sketch: sketch(p, y, rect(a, b)) }));
  P.addFeature(p, 'loft', { ruled: false, op: 'add', sections: low });
  const secs = [30, 55].map((y, i) => ({ sketch: sketch(p, y, i ? rect(30, 12) : rect(20, 16)) })), f = P.addFeature(p, 'loft', { ruled: false, op: 'add', sections: secs, startCond: G3 });
  r = await build({ p, f });
  ok(r.status === 'ok' && r.loftEnds?.start.level === 'G3' && r.loftEnds.start.dk3 < 1e-5, `on a loft with leaning corners: ${r.status} ${r.message || ''} ${JSON.stringify(r.loftEnds)}`);
  const line = S.newSketch(); S.addLine(line, [0, 30], [0, 55]);
  const c = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: line }).id;
  p.features.push(...p.features.splice(p.features.indexOf(f), 1));
  f.centerline = [{ sketch: c }];
  r = await build({ p, f });
  ok(r.status === 'error' && /cannot be used with a centerline/.test(r.message), `with a centerline: ${r.message}`);
  delete f.centerline;
  r = await build(neck({ startCond: G3 }, rect(24, 20)));
  ok(r.status === 'ok' && r.loftEnds?.start.level === 'G3', `on to a 24 x 20 rectangle: ${r.status} ${JSON.stringify(r.loftEnds)}`);
});

console.log(`\ntest-partcraft-loft-g3: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
