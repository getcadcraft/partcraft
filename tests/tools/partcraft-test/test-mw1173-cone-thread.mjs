#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw1173-cone-thread.mjs — 0.17 MW.1173: a thread on a cone (a tapered hole or shaft), a tapered tapped hole, the refusals, the file version.
 *   node tools/partcraft-test/test-mw1173-cone-thread.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
await import('./fixtures.mjs');
const [P, S, K, TH, D] = await Promise.all(['part.js', 'sketch.js', 'kernel.js', 'threads.js', 'drawing.js'].map((f) => import(DEV + f)));
const mod = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await mod.default(); M.setup();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, e) => Math.abs(a - b) <= e;
const tan = (a) => Math.tan(a * Math.PI / 180);
const T = (x) => x;

/** A block w × w × h on the top plane with one hole in the middle of its top face. */
function block(props, w = 40, h = 30) {
  const part = P.newPart('Block');
  const r = S.newSketch(); S.addRect(r, [-w / 2, -w / 2], [w / 2, w / 2]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: r });
  const ex = P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: h });
  const pts = S.newSketch(); S.addPoint(pts, 0, 0);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: pts });
  const hole = P.addFeature(part, 'hole', { sketch: s2.id, through: false, ...props });
  return { part, hole };
}
function thread(part, face, extra = {}) {
  return P.addFeature(part, 'thread', { faces: [{ name: face.name, at: face.at }], form: 'iso', size: 'auto', length: null, flip: false, modelled: true, clearance: 0.1, hand: 'right', ...extra });
}
const coneFace = (r) => r.faces.find((f) => f.type === 'cone');
const status = (r, f) => r.results.get(f.id);
/** The built body turned so that the app's up (y) is z, for slicing. */
const solid = (r) => new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(r.mesh.positions), triVerts: Uint32Array.from(r.mesh.indices) })).rotate([90, 0, 0]);
/** The smallest and largest radius of the loop round the z axis at height z. */
function radii(body, z, maxR) {
  const loops = body.slice(z).toPolygons().filter((l) => l.every(([x, y]) => Math.hypot(x, y) < maxR));
  const rs = loops.flat().map(([x, y]) => Math.hypot(x, y));
  return [Math.min(...rs), Math.max(...rs)];
}
const up = (r) => Math.max(...[...r.mesh.positions].filter((_, i) => i % 3 === 1));

// ---- Goal 1: a thread in a tapered hole
let holeCase;
{
  const { part, hole } = block({ kind: 'simple', d: 10, depth: 20, taper: 5 });
  const r0 = K.regenerate(part, M), face = coneFace(r0);
  ok(!!face && status(r0, hole).status === 'ok', 'a tapered simple hole has a cone face');
  const th = thread(part, face);
  const r = K.regenerate(part, M);
  ok(status(r, th).status === 'ok', 'the thread takes the cone: ' + JSON.stringify(status(r, th)));
  const rec = r.threads.get(th.id);
  ok(rec?.cone === true && near(rec.list[0].taper, -tan(5), 1e-9) && near(rec.list[0].face, 5, 0.01), 'the record leans 5° and starts at the mouth (Ø10): ' + JSON.stringify(rec?.list[0]));
  const body = solid(r), top = up(r);
  ok(body.status() === 'NoError' && body.genus() === 0, 'one closed body');
  const g = TH.threadDims('iso', rec.list[0].callout.match(/M\d+/)[0], false);
  const at = (depth) => radii(body, top - depth, 15);
  const a = at(3), b = at(15);
  ok(near(a[1] - b[1], 12 * tan(5), 0.06) && near(a[0] - b[0], 12 * tan(5), 0.06), 'crests and roots both lean 5°: ' + JSON.stringify([a, b]));
  ok(near(a[1] - a[0], b[1] - b[0], 0.05) && a[1] - a[0] > 0.4, `the thread is as deep at the mouth as at the bottom: ${(a[1] - a[0]).toFixed(3)} and ${(b[1] - b[0]).toFixed(3)} mm`);
  // the pitch along the axis: at one angle, the radius less the cone repeats every pitch
  const rayR = (depth) => { const pts = body.slice(top - depth).toPolygons().filter((l) => l.every(([x, y]) => Math.hypot(x, y) < 15)).flat(); const q = pts.reduce((m, p) => (Math.abs(Math.atan2(p[1], p[0])) < Math.abs(Math.atan2(m[1], m[0])) ? p : m)); return Math.hypot(...q) + depth * tan(5); };
  let worst = 0; for (let k = 0; k < 10; k++) { const z = 5 + k * g.p / 10; worst = Math.max(worst, Math.abs(rayR(z) - rayR(z + 3 * g.p))); }
  ok(worst < 0.08, `the pitch (${g.p}) runs along the axis: ${worst.toFixed(3)} mm after three pitches`);
  ok(P.fileVersion(part) < P.VERSION, 'before the app marks it, the file asks for no newer version');
  th.cone = true;
  ok(P.fileVersion(part) === 183, 'a thread on a cone asks for the new file version');
  const back = P.readPart(P.toJSON(part)).features.find((f) => f.type === 'thread');
  ok(back.cone === true, 'the mark reads back');
  holeCase = { part, th, face };
}

// ---- Goal 2: a shaft and a hole of one size, pitch and angle mate
{
  const k = -tan(5), len = 20, pitch = 1.5;
  const cone = (r0) => M.Manifold.cylinder(len, r0, r0 + k * len, 96);
  const tool = (external, r0) => TH.threadTool(M, T, { form: 'iso', size: 'M10', external, len, clearance: 0.1, segments: 96, outer: 5.2, face: { r: r0, segments: 96 }, taper: k });
  const nut = M.Manifold.cube([30, 30, len], false).translate([-15, -15, 0]).subtract(cone(4.25)).subtract(tool(false, 4.25));
  const bolt = cone(5).subtract(tool(true, 5));
  ok(bolt.status() === 'NoError' && nut.status() === 'NoError' && bolt.volume() > 0 && tool(false, 4.25).volume() > 0, 'both tools are closed solids');
  const v = nut.intersect(bolt).volume(), turned = nut.intersect(bolt.rotate([0, 0, 180])).volume();
  ok(v < 1e-3, `in step they share no volume (${v})`);
  ok(turned > 5, `turned half a pitch (${pitch / 2}) they do (${turned.toFixed(2)} mm³)`);
}

// ---- Goal 2: the same thread on a turned tapered shaft
{
  const part = P.newPart('Shaft'), h = 25, sk = S.newSketch();
  const pts = [[0, 0], [5, 0], [5 + h * tan(5), h], [0, h]];
  pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length]));
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  const rv = P.addFeature(part, 'revolve', { sketch: s.id, op: 'add', axis: { kind: 'world', axis: 'y' }, angle: 360 });
  const r0 = K.regenerate(part, M), face = coneFace(r0);
  ok(!!face && status(r0, rv).status === 'ok', 'a revolved tapered shaft has a cone face: ' + JSON.stringify(status(r0, rv)));
  if (face) {
    const th = thread(part, face);
    const r = K.regenerate(part, M), rec = r.threads.get(th.id);
    ok(status(r, th).status === 'ok' && near(rec.list[0].taper, tan(5), 1e-9) && near(rec.list[0].face, 5, 0.01) && /M10/.test(rec.callout), 'it takes the thread from its thin end, M10: ' + JSON.stringify([status(r, th), rec?.callout, rec?.list[0].taper]));
    const body = solid(r);
    ok(body.status() === 'NoError' && body.volume() < solid(r0).volume() && body.decompose().length === 1, 'cut, one closed body');
  }
}

// ---- Goal 3: a tapered tapped hole
{
  const plain = block({ kind: 'tapped', size: 'M10', depth: 20 });
  ok(P.fileVersion(plain.part) < P.VERSION && !P.toJSON(plain.part).includes('"taper"'), 'a straight tapped hole is as before');
  for (const modelled of [true, false]) {
    const { part, hole } = block({ kind: 'tapped', size: 'M10', depth: 20, taper: 5, ...(modelled ? { modelled: true, clearance: 0.1 } : {}) });
    const r = K.regenerate(part, M), rec = r.threads.get(hole.id);
    ok(status(r, hole).status === 'ok', 'a tapered tapped hole builds: ' + JSON.stringify(status(r, hole)));
    ok(near(rec.list[0].taper, -tan(5), 1e-9) && rec.callout.split('taper').length === 2, 'its thread leans and the callout says the taper once: ' + rec.callout);
    const body = solid(r), top = up(r), a = radii(body, top - 3, 15), b = radii(body, top - 15, 15);
    ok(body.status() === 'NoError' && near(a[0] - b[0], 12 * tan(5), 0.06) && near(a[1] - b[1], 12 * tan(5), 0.06), `the ${modelled ? 'thread' : 'tap drill'} leans: ${JSON.stringify([a, b])}`);
    const table = D.partHoles(part, r);
    ok(table?.length === 1 && near(table[0].dia, 8.5, 1e-6) && /taper/.test(table[0].callout), 'the drawing hole table lists it at the tap drill, with its taper: ' + JSON.stringify(table?.map((h) => [h.dia, h.callout])));
    const back = P.readPart(P.toJSON(part)).features.find((f) => f.type === 'hole');
    ok(back.taper === 5 && P.fileVersion(part) === 183, 'saved with its taper, under the new version');
  }
}

// ---- Goal 4: refusals in words
{
  const refused = (props, extra, want, what) => {
    const { part } = block({ kind: 'simple', d: 10, depth: 12, ...props });
    const face = coneFace(K.regenerate(part, M)); const th = thread(part, face, extra);
    const r = K.regenerate(part, M), res = status(r, th), said = res.error || res.message || JSON.stringify(res);
    ok(res.status !== 'ok' && want.test(said), what + ': ' + said);
  };
  refused({ taper: 16 }, {}, /straight thread/, 'steeper than 15°');
  refused({ taper: 0.3 }, {}, /straight thread/, 'flatter than 0.5°');
  refused({ taper: 5 }, { form: 'rc' }, /pipe thread has its own taper/, 'a pipe thread on a 5° cone');
  refused({ taper: 5 }, { relief: {} }, /not built on a cone/, 'a relief on a cone');
  refused({ d: 6, depth: 11, taper: 14 }, { size: 'M6' }, /too small/, 'the thin end too small');
  const own = block({ kind: 'simple', d: 18.6, depth: 15, taper: Math.atan(1 / 32) * 180 / Math.PI });
  const th = thread(own.part, coneFace(K.regenerate(own.part, M)), { form: 'rc' });
  const r = K.regenerate(own.part, M), res = status(r, th);
  ok(res.status === 'ok' && near(r.threads.get(th.id).list[0].taper, -1 / 32, 1e-6), 'an Rc thread on its own 1 in 16 taper follows the face: ' + JSON.stringify(res));
  const steep = block({ kind: 'tapped', size: 'M10', depth: 12, taper: 20 });
  const rs = K.regenerate(steep.part, M);
  ok(status(rs, steep.hole).status !== 'ok', 'a tapped hole steeper than 15° is refused');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
