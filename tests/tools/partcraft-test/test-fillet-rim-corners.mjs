#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-fillet-rim-corners.mjs — the corners of a filleted rim (MW.1668; rim-corners.js, kernel.js edgeTools). Standard kernel.
 *   a shelled box: inside corners mitred and swept, volumes against the worked-out sums; 30/60/90 and 60/120 degree rims; arcs
 *   meeting straight edges at sharp corners; the thin rim refused in words; the file, the script and old parts.
 *   node tools/partcraft-test/test-fillet-rim-corners.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js');
const SC = await import(DEV + 'script.js'), V = await import(DEV + 'vec.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const H = 20, T = 3;
/** A closed outline on the top plane (corners, or { arc: [centre, start, end] } pieces), extruded and shelled open at the top. */
function tray(draw, shell = T) {
  const part = P.newPart('Rim'), sk = S.newSketch();
  draw(sk);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, depth: H });
  P.addFeature(part, 'shell', { faces: [{ name: ex.id + '.end' }], t: shell });
  return part;
}
/** The same with the pocket cut from its own outline (walls and rim as drawn). */
function pocket(outer, inner) {
  const part = P.newPart('Rim');
  const add = (draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); };
  const base = P.addFeature(part, 'extrude', { sketch: add(outer).id, depth: H });
  const sk = S.newSketch(); inner(sk);
  const cs = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: cs.id, op: 'cut', depth: H, reverse: true, start: 'offset', startOffset: 3 });
  return part;
}
const polygon = (pts) => (sk) => { const ids = pts.map(([x, y]) => S.addPoint(sk, x, y)); ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length])); };
const box = () => tray(polygon([[0, 0], [40, 0], [40, 30], [0, 30]]));
const rimInner = (e) => [e.a, e.b].every((p) => p[0] > 1 && p[0] < 39 && Math.abs(p[2]) > 1 && Math.abs(p[2]) < 29);
const ref = (e) => ({ faces: [...e.faces], at: [...e.at] });
/** The edges of the rim: everything at the top height between the rim face and a wall. */
const rimEdges = (r) => r.edges.filter((e) => Math.abs(e.at[1] - H) < 1e-6 && Math.abs(e.a[1] - H) < 1e-6 && Math.abs(e.b[1] - H) < 1e-6);
function fillet(part, r1, more = {}) {
  const before = K.regenerate(part, M), edges = rimEdges(before);
  const f = P.addFeature(part, 'fillet', { edges: edges.map(ref), r: r1, run: true, ...more });
  const r = K.regenerate(part, M), res = r.results.get(f.id);
  return { f, r, res, edges, removed: before.stats.volume - r.stats.volume };
}
/** The cut's section (corner of a square less a faceted quarter circle): its area and how far its centre is from a wall. */
function section(r1, n = 16) {
  const pts = [[0, 0], [r1, 0]];
  for (let i = 1; i < n; i++) { const a = (Math.PI / 2) * i / n; pts.push([r1 - r1 * Math.sin(a), r1 - r1 * Math.cos(a)]); }
  pts.push([0, r1]);
  let area = 0, mx = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], c = p[0] * q[1] - q[0] * p[1]; area += c / 2; mx += (p[0] + q[0]) * c / 6; }
  return { A: Math.abs(area), w: mx / area, n };
}
const near = (a, b, rel = 2e-4) => Math.abs(a - b) <= rel * Math.abs(b);
const warnings = (x) => [x.res.warning, x.res.message].filter(Boolean).join(' ');

// the box: 40 × 30 × 20 with a 3 mm wall; the rim face is 3 mm wide
const sec = section(1);
const all = sec.A * (2 * (40 + 30) + 2 * (34 + 24));
{
  const x = fillet(box(), 1);
  ok(x.edges.length === 8, `8 rim edges (${x.edges.length})`);
  ok(x.res.status === 'ok' && near(x.removed, all), `mitred: removed ${x.removed.toFixed(5)}, worked out ${all.toFixed(5)} ${warnings(x)}`);
  ok(/corners mitred\. Outside: 4\. Inside: 4\./.test(warnings(x)), 'the notice counts the corners: ' + warnings(x));
  ok(x.r.stats.bodies === undefined || x.r.stats.bodies === 1, 'one body');
}
{
  const x = fillet(box(), 1, { corners: 'swept' });
  const want = all - 4 * sec.A * sec.w * (2 - sec.n * Math.sin(Math.PI / 2 / sec.n));
  ok(x.res.status === 'ok' && near(x.removed, want), `swept: removed ${x.removed.toFixed(5)}, worked out ${want.toFixed(5)} ${warnings(x)}`);
  ok(/Inside corners swept: 4\./.test(warnings(x)), 'the notice says swept: ' + warnings(x));
  const made = x.r.faces.filter((face) => new RegExp('^' + x.f.id + '\\.corner:[0-3]$').test(face.name || ''));
  ok(new Set(made.map((face) => face.name)).size === 4, `four named corner faces (${made.map((face) => face.name)})`);
}
for (const mode of ['auto', 'swept']) { // two inner edges, one inside corner: each keeps its own length, the corner adds its piece
  const part = box(), before = K.regenerate(part, M);
  const inner = rimEdges(before).filter((e) => [e.a, e.b].every((p) => p[0] > 1 && p[0] < 39 && Math.abs(p[2]) > 1 && Math.abs(p[2]) < 29));
  const shared = (e, f) => [e.a, e.b].some((p) => [f.a, f.b].some((q) => V.len(V.sub(p, q)) < 1e-6));
  const two = [inner[0], inner.slice(1).find((e) => shared(e, inner[0]))];
  const f = P.addFeature(part, 'fillet', { edges: two.map(ref), r: 1, corners: mode });
  const r = K.regenerate(part, M), res = r.results.get(f.id);
  const extra = mode === 'auto' ? 2 * sec.w * sec.A : sec.A * sec.w * sec.n * Math.sin(Math.PI / 2 / sec.n);
  const want = sec.A * (34 + 24) + extra, got = before.stats.volume - r.stats.volume;
  ok(inner.length === 4 && res.status === 'ok' && near(got, want), `two inner edges ${mode}: removed ${got.toFixed(5)} (${want.toFixed(5)}) ${res.warning || res.message || ''}`);
}
for (const mode of ['auto', 'swept']) { // a 2 mm round on both sides of a 3 mm rim
  const x = fillet(box(), 2, { corners: mode });
  ok(x.res.status === 'error' && /Edges \d+ and \d+.*3 mm wide.*1\.[45] mm/.test(warnings(x)), `2 mm on the 3 mm rim is refused, naming the edges: ${warnings(x)}`);
}
// other corner angles: the sum of the outline lengths (outside and inside) still holds for the mitre
const perimeter = (edges) => edges.reduce((s, e) => s + V.len(V.sub(e.b, e.a)), 0);
/** The outline moved d inwards (counter-clockwise corners). */
const inset = (pts, d) => pts.map((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const u = V.norm([a[0] - p[0], a[1] - p[1], 0]), w = V.norm([b[0] - p[0], b[1] - p[1], 0]);
  const half = Math.acos(u[0] * w[0] + u[1] * w[1]) / 2, m = V.norm(V.add(u, w)), k = d / Math.sin(half);
  return [p[0] + m[0] * k, p[1] + m[1] * k];
});
for (const [what, pts] of [['30/60/90', [[0, 0], [60, 0], [0, 60 / Math.sqrt(3)]]], ['60/120', [[0, 0], [50, 0], [65, 15 * Math.sqrt(3)], [15, 15 * Math.sqrt(3)]]]]) {
  for (const mode of ['auto', 'swept']) {
    const x = fillet(pocket(polygon(pts), polygon(inset(pts, 3))), 1, { corners: mode });
    const want = sec.A * perimeter(x.edges);
    const good = mode === 'auto' ? near(x.removed, want, 3e-4) : x.removed < want && near(x.removed, want, 0.03);
    ok(x.res.status === 'ok' && good && new RegExp(mode === 'auto' ? `Inside: ${pts.length}\\.` : `Inside corners swept: ${pts.length}\\.`).test(warnings(x)), `${what} ${mode}: ${x.edges.length} edges, removed ${x.removed.toFixed(4)} (lengths × section ${want.toFixed(4)}) ${warnings(x)}`);
  }
}
{ // a half disc: an arc meets the straight side at sharp corners, outside and inside
  const half = (R, y) => (sk) => { const x = Math.sqrt(R * R - y * y), a = S.addPoint(sk, -x, y), b = S.addPoint(sk, x, y), c = S.addPoint(sk, 0, 0); S.addLine(sk, a, b); S.addArc(sk, c, b, a); };
  for (const mode of ['auto', 'swept']) {
    const x = fillet(pocket(half(20, 0), half(17, 3)), 1, { corners: mode });
    const rough = sec.A * (40 + 2 * Math.sqrt(17 * 17 - 9) + Math.PI * (20 - sec.w) + (17 + sec.w) * (Math.PI - 2 * Math.asin(3 / 17)));
    ok(x.edges.length === 4 && x.res.status === 'ok' && near(x.removed, rough, 0.02), `half disc ${mode}: ${x.edges.length} edges, removed ${x.removed.toFixed(3)} (about ${rough.toFixed(3)}) ${warnings(x)}`);
    ok(/(Inside|swept): 2\./.test(warnings(x)), 'two inside corners: ' + warnings(x));
  }
}
{ // the step follows a new size, and old parts have no corners field
  const part = box(), x = fillet(part, 1);
  x.f.r = 0.5;
  const r = K.regenerate(part, M), before = K.regenerate({ ...part, features: part.features.slice(0, -1) }, M);
  const s2 = section(0.5);
  ok(near(before.stats.volume - r.stats.volume, s2.A * 256, 1e-3), `radius 0.5: removed ${(before.stats.volume - r.stats.volume).toFixed(5)} (${(s2.A * 256).toFixed(5)})`);
}

{ // the file and the script keep the choice; a Mitred fillet stores nothing
  const x = fillet(box(), 1, { corners: 'swept' }), part = box(), y = fillet(part, 1, { corners: 'auto' });
  const saved = P.toJSON(part), sw = box();
  const z = fillet(sw, 1, { corners: 'swept' });
  const json = JSON.parse(P.toJSON(sw)), back = P.readPart(json);
  const g = back.features.find((q) => q.type === 'fillet');
  ok(g.corners === 'swept' && json.version === 241 && near(K.regenerate(back, M).stats.volume, z.r.stats.volume, 1e-9), `saved and reopened: swept, version ${json.version}, same volume`);
  ok(JSON.parse(saved).version < 241 && P.readPart(JSON.parse(saved)).features.find((q) => q.type === 'fillet').corners === undefined, `mitred: not stored, version ${JSON.parse(saved).version}`);
  const tx = SC.partToScript(sw).text, made = SC.scriptToPart(tx), h = (made.part || made).features.find((q) => q.type === 'fillet');
  ok(h.corners === 'swept', 'the part script keeps it');
}
{ // Exact Solids: the outside corners are its own exact faces; a pick with an inside corner is handed to the standard kernel
  const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js'), { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
  const { buildExact, Fallback } = await import(DEV + 'krn-build.js');
  const { modulePath } = await import(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs'));
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const X = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(modulePath).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
  const vol = (r) => r.bodies.reduce((s, b) => s + b.volume, 0);
  const r0 = await buildExact(box(), X, { checkpoints: false });
  const rim = rimEdges(r0), outer = rim.filter((e) => !rimInner(e));
  for (const [what, list, more] of [['the whole rim', rim, {}], ['the whole rim, swept', rim, { corners: 'swept' }], ['the outside loop', outer, {}]]) {
    const part = box(), f = P.addFeature(part, 'fillet', { edges: list.map(ref), r: 1, ...more });
    let handed = null, r = null;
    try { r = await buildExact(part, X, { checkpoints: false }); } catch (e) { if (!(e instanceof Fallback)) throw e; handed = e; }
    if (list === outer) ok(r && near(vol(r0) - vol(r), (1 - Math.PI / 4) * (140 - 8 * (10 - 3 * Math.PI) / (3 * (4 - Math.PI))), 1e-5) && r.results.get(f.id).rimOutside === 4, `exact, ${what}: mitred by the engine, removed ${r && (vol(r0) - vol(r)).toFixed(5)}`);
    else ok(handed?.why === 'feature_type', `exact, ${what}: handed to the standard kernel (${handed?.why || 'built'})`);
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
