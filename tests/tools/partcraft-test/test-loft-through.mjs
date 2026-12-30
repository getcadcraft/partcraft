#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-through.mjs — MW.1775: "Straight through" inner sections, on the Exact Solids engine.
 *   node tools/partcraft-test/test-loft-through.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;

await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready(); return e; } };

let pass = 0, failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('FAIL ' + m); } };
const near = (a, b, r) => Math.abs(a - b) <= r * Math.abs(b);
const PI = Math.PI;
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
const offset = (part, base, d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [base], d }).id });
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
const circle = (r, c = [0, 0]) => (s) => S.addCircle(s, c, r);
const rect = (a, b, c = [0, 0]) => (s) => S.addRect(s, [c[0] - a / 2, c[1] - b / 2], [c[0] + a / 2, c[1] + b / 2]);
async function build(label, part, id, say = true) {
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); }
  catch (e) { console.log(label, 'threw', e.stack); failed++; return { res: {}, V: NaN }; }
  const res = r.results.get(id);
  if (say) console.log(label, res?.status, res?.message || '', 'V=', r.stats?.volume, 'faces', r.faces?.length, res?.loftEnds ? JSON.stringify(res.loftEnds) : '');
  return { r, res: res || {}, V: r.stats?.volume, part };
}

const T = await import(DEV + 'loft-through.js'), G = await import(DEV + 'loft-guided.js');
const tilt = (part, at, deg) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'angle', planes: [at], axis: { kind: 'world', axis: 'x' }, angle: deg }).id });
/** Three (or n) sections up the Z axis; `tilts`: degrees each section's plane is turned about X; `marks`: { index: strength }. */
function loft(list, marks = {}, extra = {}) {
  const part = P.newPart('Through');
  const ids = list.map(({ z, draw, deg = 0, plane = null }) => {
    const pl = plane || (deg ? offset(part, tilt(part, top, deg), z * Math.cos((deg * Math.PI) / 180)) : z ? offset(part, top, z) : top);
    return sketchOn(part, pl, draw);
  });
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', sections: ids.map((sketch, i) => ({ sketch, ...(marks[i] ? { through: true, throughStrength: marks[i] } : {}) })), ...extra });
  return { part, id: f.id, ids };
}
const run = async (label, l) => { const i = l.part.features.findIndex((f) => f.id === l.id); l.part.features.push(...l.part.features.splice(i, 1)); return build(label, l.part, l.id); };   // the loft after its guides
const three = () => [{ z: 0, draw: rect(20, 20) }, { z: 30, draw: rect(30, 30), deg: 20 }, { z: 60, draw: rect(14, 14) }];
const smooth = await run('smooth', loft(three()));
ok(smooth.res.status === 'ok', 'smooth ' + smooth.res.message);
const one = await run('through', loft(three(), { 1: 1 }));
ok(one.res.status === 'ok' && Math.abs(one.V - smooth.V) > 1, 'straight through builds another body ' + one.res.message + ' ' + one.V + ' ' + smooth.V);
const two = await run('through 2', loft(three(), { 1: 2 }));
ok(two.res.status === 'ok' && Math.abs(two.V - one.V) > 1, 'strength 2 differs ' + two.V + ' ' + two.res.message);
// the angle itself, measured on the builder's own faces
{
  const c = Math.cos(Math.PI / 9), s = Math.sin(Math.PI / 9);
  const sq = (a, o, x, y) => { const p = (u, v) => o.map((q, k) => q + x[k] * u + y[k] * v); const P4 = [p(-a, -a), p(a, -a), p(a, a), p(-a, a)]; return P4.map((q, i) => ({ kind: 'line', a: q, b: P4[(i + 1) % 4] })); };
  const rings = [sq(10, [0, 0, 0], [1, 0, 0], [0, 1, 0]), sq(15, [0, 0, 30], [1, 0, 0], [0, c, s]), sq(7, [0, 0, 60], [1, 0, 0], [0, 1, 0])];
  const n = [0, -s, c];
  const got = G.loftGuided(N, { sections: rings, through: [null, { n, strength: 1 }, null] });
  ok(got.cross && got.cross.angle < 0.01, 'the faces cross the section square: ' + JSON.stringify(got.cross));
  const free = G.loftGuided(N, { sections: rings });
  const f = free.topo.faces[0].s; ok(!!f && !free.cross, 'no mark, no measure');
  const turned = G.loftGuided(N, { sections: rings, through: [null, { n: n.map((x) => -x), strength: 1 }, null] });
  ok(JSON.stringify(turned.topo) === JSON.stringify(got.topo), 'the normal is turned the way the loft runs');
  ok(JSON.stringify(G.loftGuided(N, { sections: rings, through: [{ n, strength: 1 }, null, { n, strength: 1 }] }).topo) === JSON.stringify(free.topo), 'a mark on an end section of an open loft changes nothing');
  const code = (fn) => { try { fn(); return 'none'; } catch (e) { return e.code || e.message; } };
  ok(code(() => G.loftGuided(N, { sections: rings.slice(0, 2), through: [null, { n, strength: 1 }] })) === 'through_two', 'two sections refused');
  ok(code(() => G.loftGuided(N, { sections: rings, through: [null, { n: [1, 0, 0], strength: 1 }, null] })) === 'through_flat', 'a plane along the way refused');
}
for (const [label, list] of [['two', three().slice(0, 2)]]) { const r = await run(label, loft(list, { 1: 1 })); ok(r.res.status === 'error' && /three|inner/i.test(r.res.message), 'two sections: ' + r.res.message); }
{ const r = await run('ruled', loft(three(), { 1: 1 }, { ruled: true })); ok(r.res.status === 'error' && /Ruled/.test(r.res.message), 'ruled: ' + r.res.message); }
// five sections, all inner, round and square mixed
const five = [{ z: 0, draw: circle(10) }, { z: 20, draw: circle(16), deg: 10 }, { z: 40, draw: circle(9) }, { z: 60, draw: circle(15), deg: -10 }, { z: 80, draw: circle(10) }];
const all = await run('five', loft(five, { 1: 1, 2: 1, 3: 1 }));
ok(all.res.status === 'ok', 'five sections, all inner: ' + all.res.message);
const strong = await run('fold', loft([{ z: 0, draw: circle(20) }, { z: 8, draw: circle(6), deg: 30 }, { z: 16, draw: circle(20) }], { 1: 3 }));
ok(strong.res.status === 'error' && /strength/i.test(strong.res.message), 'a folding strength is refused: ' + strong.res.status + ' ' + strong.res.message);
// the same with a guide curve along one corner
{
  const l = loft([{ z: 0, draw: circle(10) }, { z: 20, draw: circle(14) }, { z: 40, draw: circle(10) }], { 1: 1 });
  const rail = sketchOn(l.part, front, (s) => S.addArc(s, [-38, 20], [10, 0], [10, 40]));
  const g = l.part.features.find((f) => f.id === l.id); g.rails = [{ sketch: rail }];
  const r = await run('guide', l);
  ok(r.res.status === 'ok', 'with a guide that crosses square: ' + r.res.status + ' ' + r.res.message);
  const k = loft([{ z: 0, draw: circle(10) }, { z: 20, draw: circle(14) }, { z: 40, draw: circle(10) }], { 1: 1 });
  const slant = sketchOn(k.part, front, (s) => S.addLine(s, [10, 0], [14, 20]));
  S.addLine(k.part.features.find((f) => f.id === slant).sketch, [14, 20], [10, 40]);
  k.part.features.find((f) => f.id === k.id).rails = [{ sketch: slant }];
  const w = await run('guide wins', k);
  ok(w.res.status === 'error' && /Sketch/.test(w.res.message), 'a guide that crosses at a slant is named: ' + w.res.message);
}
// a closed ring, the first section marked too
{
  const part = P.newPart('Ring');
  const planes = [front, right, front, right], xs = [1, 1, -1, -1];
  const ids = planes.map((pl, i) => sketchOn(part, pl, circle(8, [30 * xs[i], 0])));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', closed: true, sections: ids.map((sketch, i) => ({ sketch, ...(i < 2 ? { through: true } : {}) })) });
  const d = await build('ring', part, f.id);
  const plainRing = P.newPart('Ring0');
  const ids0 = planes.map((pl, i) => sketchOn(plainRing, pl, circle(8, [30 * xs[i], 0])));
  const g0 = P.addFeature(plainRing, 'loft', { ruled: false, op: 'add', closed: true, sections: ids0.map((sketch) => ({ sketch })) });
  const d0 = await build('ring plain', plainRing, g0.id);
  ok(d.res.status === 'ok' && near(d.V, d0.V, 0.15), `ring ${d.V} against ${d0.V} ${d.res.message || ''}`);
}
// along a centerline
for (const [label, z, deg] of [['centerline', 30, 0], ['centerline tilted', 30, 20]]) {
  const part = P.newPart('Line');
  const s0 = sketchOn(part, top, circle(8));
  const mid = sketchOn(part, deg ? offset(part, tilt(part, top, deg), 20 * Math.cos((deg * Math.PI) / 180)) : offset(part, top, 20), circle(11));
  const s2 = sketchOn(part, offset(part, top, 40), circle(8));
  const line = sketchOn(part, front, (s) => S.addLine(s, [0, 0], [0, 40]));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', sections: [{ sketch: s0 }, { sketch: mid, through: true }, { sketch: s2 }], centerline: [{ sketch: line }] });
  const d = await build(label, part, f.id);
  if (deg) ok(d.res.status === 'error' && /centerline/.test(d.res.message), 'a plane not square to the centerline: ' + d.res.message);
  else ok(d.res.status === 'ok', 'centerline: ' + d.res.message);
}
// a loft ending in a point, the last outline inner
{
  const l = loft([{ z: 0, draw: rect(20, 20) }, { z: 20, draw: rect(20, 20) }], { 1: 1 });
  l.part.features.find((x) => x.id === l.id).sections.push({ point: { kind: 'fixed', p: [0, 50, 0] } });
  const r = await run('point', l);
  ok(r.res.status === 'ok', 'ending in a point: ' + r.res.message);
}
// with an opening carried through and with matching points
{
  const hollow = () => [0, 30, 60].map((z, i) => ({ z, draw: (s) => { S.addCircle(s, [0, 0], [10, 15, 9][i]); S.addCircle(s, [0, 0], [4, 7, 4][i]); }, deg: i === 1 ? 15 : 0 }));
  const h = await run('hollow', loft(hollow(), { 1: 1 }));
  ok(h.res.status === 'ok', 'openings carried through a ticked section: ' + h.res.message);
  const m = loft(three(), { 1: 1 }); m.part.features.find((f) => f.id === m.id).match = [[{ corner: 0 }, { corner: 0 }, { corner: 0 }]];
  const r = await run('matched', m);
  ok(r.res.status === 'ok', 'with a matching line: ' + r.res.message);
}
// the file
{
  const l = loft(three(), { 1: 2 }), text = P.toJSON(l.part), obj = JSON.parse(text);
  ok(obj.version === P.fileVersion(l.part) && obj.version === 268, 'file version ' + obj.version);
  const back = P.readPart(text), sec = back.features.find((f) => f.id === l.id).sections[1];
  ok(sec.through === true && sec.throughStrength === 2, 'the fields are read back ' + JSON.stringify(sec));
  const again = await build('reopened', back, l.id);
  ok(again.res.status === 'ok' && near(again.V, two.V, 1e-6), 'reopened gives the same body ' + again.V);
  ok(JSON.parse(P.toJSON(loft(three()).part)).version < obj.version, 'without the mark the old version');
}
// script: part → script → part
{
  const SC = await import(DEV + 'script.js'), l = loft(three(), { 1: 2 });
  const { text } = SC.partToScript(l.part);
  ok(/"through":\s*true/.test(text) && /throughStrength/.test(text), 'the script carries the words: ' + text.split('\n').filter((x) => /sections/.test(x)).join(''));
  const read = SC.scriptToPart ? await SC.scriptToPart(text) : null;
  const part = read?.part || read;
  const sec = part?.features?.find((f) => f.type === 'loft')?.sections?.[1];
  ok(sec?.through === true && sec.throughStrength === 2, 'the script reads back: ' + JSON.stringify(sec));
}
console.log(`test-loft-through: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
