#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw-copy-taper.mjs — 0.16 MW.1263: a moved pattern copy, a taper angle on Sweep, the settings a restarted tool keeps.
 * sweepAlong) on the Exact Solids engines. Volumes are held to Pappus: the profile's area times the length its centre travels.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const PI = Math.PI, VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const rel = (a, b, r = 1e-9) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));

await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(REPO, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), SF = await import(DEV + 'sweep-frames.js'), CRV = await import(DEV + 'nurbs/curve.js'), V = await import(DEV + 'vec.js');

const { buildExact } = await import(DEV + 'krn-build.js');
const NB = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(NB));
const KK = { N: NB, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: NB, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };

const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' }, right = { kind: 'base', name: 'right' };
const M = await import(DEV + 'pattern-moved.js'), PX = await import(DEV + 'pattern-extent.js'), SK = await import(DEV + 'sweep-taper.js'), AG = await import(DEV + 'again.js');
const make = (profile, paths, props = {}) => {
  const part = P.newPart('T');
  const add = ([plane, draw]) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
  const pf = add(profile), ids = paths.map(add);
  const f = P.addFeature(part, 'sweep', { sketch: pf, path: ids.map((sketch) => ({ sketch })), ...props });
  return { part, f };
};
const run = async (m) => { const r = await buildExact(m.part, KK, { checkpoints: false }); return { r, x: r.results.get(m.f.id) }; };
const square = (a) => [right, (sk) => S.addRect(sk, [-a / 2, -a / 2], [a / 2, a / 2])];
const straight = [front, (sk) => S.addLine(sk, [0, 0], [50, 0])];
const ell = [front, (sk) => { S.addLine(sk, [0, 0], [40, 0]); S.addLine(sk, [40, 0], [40, 40]); }];
const arc = [front, (sk) => S.addArc(sk, [0, 50], [0, 0], [50, 50])];
const vol = (a, t, L) => a * a * L + 2 * a * t * L * L + 4 * t * t * L ** 3 / 3;
const t3 = Math.tan(3 * PI / 180);

console.log('== moved copies, no kernel');
{
  ok(JSON.stringify(M.cleanMoved({ 3: [4, 0, 0], 2: [0, 0, 0], x: [1, 1, 1], 0: [1, 0, 0], 4: [1, 2] })) === '{"3":[4,0,0]}', 'cleanMoved keeps real moves only');
  const f = { type: 'lpattern', count: 5, spacing: 20, reverse: false, moved: { 3: [4, 0, 0], 7: [1, 2, 3] } };
  const lp = (g, d2 = null) => { const pl = PX.patternPlaces(g, { dir: [1, 0, 0], dir2: d2, boxes: () => [] }); return M.movedAt(g, (k) => V.translation(pl.offsets[k]), M.linearFrames(pl, d2)); };
  const at = (fn, k) => fn(k).slice(12, 15);
  ok(rel(at(lp(f), 3)[0], 64) && rel(at(lp(f), 2)[0], 40) && rel(at(lp({ ...f, spacing: 30 }), 3)[0], 94), 'copy 3 is 4 further along, copy 2 stays, a new spacing keeps the offset');
  ok(rel(at(lp({ ...f, spacing: -20 }), 3)[0], -64), 'along is the way the copies run');
  const two = { ...f, count: 3, count2: 3, spacing2: 10, dir2: {} };
  ok(JSON.stringify(at(lp(two, [0, 1, 0]), 7)) === JSON.stringify([21, 22, 3]), 'second direction: place 7 = (1, 2) cell plus along 1, across 2, up 3: ' + JSON.stringify(at(lp(two, [0, 1, 0]), 7)));
  const lay = { ...f, count: 3, layers: 3, layerSpacing: 8, moved: { 7: [1, 0, 0] } };
  ok(JSON.stringify(at(lp(lay), 7)) === JSON.stringify([21, 0, 16]), 'layers: place 7 = layer 2, copy 1, moved 1 along: ' + JSON.stringify(at(lp(lay), 7)));
  const c = { type: 'cpattern', count: 4, angle: 360, moved: { 1: [2, 3, 5] } };
  const ring = PX.ringCopies(c, [0, 0, 0], [0, 0, 1]);
  const cat = M.movedAt(c, ring.at, M.circleFrames([0, 0, 0], [0, 0, 1], ring.at, () => [{ min: [9, -1, 0], max: [11, 1, 2] }], false));
  const q = V.applyMat(cat(1), [10, 0, 0]);   // copy 1 of a seed at (10,0) stands at (0,10); along = -X, across = +Y
  ok(Math.hypot(q[0] + 2, q[1] - 13, q[2] - 5) < 1e-9, 'circular: along on the tangent, across outward, up the axis: ' + q.map((v) => +v.toFixed(4)));
  const part = P.newPart('m');
  const sk = S.newSketch(); S.addCircle(sk, [0, 0], 2);
  const sf = P.addFeature(part, 'sketch', { plane: top, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: sf.id, depth: 3 });
  const pat = P.addFeature(part, 'lpattern', { seeds: [ex.id], count: 5, spacing: 20, skip: [2], moved: { 3: [4, 0, 0] } });
  const back = P.readPart(P.toJSON(part)).features.find((x) => x.id === pat.id);
  ok(P.fileVersion(part) === 176 && JSON.stringify(back.moved) === '{"3":[4,0,0]}' && JSON.stringify(back.skip) === '[2]', 'saved and read back with the skip list, version ' + P.fileVersion(part));
  delete pat.moved; ok(P.fileVersion(part) < 176, 'without a moved copy the file says an older version');
  let bad = null; try { const o = JSON.parse(P.toJSON(part)); o.features.at(-1).moved = { 1: [1] }; P.readPart(JSON.stringify(o)); } catch (e) { bad = e.message; }
  ok(/moved copy/.test(bad || ''), 'a damaged entry is refused: ' + bad);
}

console.log('== a restarted tool keeps the numbers, not the picks');
{
  const s = AG.settingsOf({ id: 'f3', name: 'Fillet1', type: 'fillet', r: 2.5, edges: [{ faces: ['a', 'b'] }] });
  ok(JSON.stringify(s) === '{"r":2.5}', 'fillet: ' + JSON.stringify(s));
  const e = AG.settingsOf({ id: 'f2', type: 'extrude', sketch: 'f1', depth: 7, taper: 2, end: 'upto', upto: {}, op: 'cut' });
  ok(JSON.stringify(e) === '{"depth":7,"taper":2,"end":"blind","op":"cut"}', 'extrude: ' + JSON.stringify(e));
}

console.log('== moved copies of a Point and a Path pattern, built');
{
  for (const [label, type] of [['point', 'pointpattern'], ['path', 'pathpattern']]) {
    const part = P.newPart(label);
    const mk = (plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
    const s1 = mk(top, (sk) => S.addCircle(sk, [0, 0], 2)), ex = P.addFeature(part, 'extrude', { sketch: s1, depth: 3 });
    const s2 = type === 'pointpattern' ? mk(top, (sk) => { S.addPoint(sk, 0, 0); S.addPoint(sk, 20, 0); S.addPoint(sk, 40, 0); }) : mk(top, (sk) => S.addLine(sk, [0, 0], [40, 0]));
    const props = type === 'pointpattern' ? { seeds: [ex.id], sketch: s2 } : { seeds: [ex.id], path: [{ sketch: s2 }], count: 3 };
    const f = P.addFeature(part, type, props);
    const size = async () => { const r = await buildExact(part, KK, { checkpoints: false }); return { r, x: r.results.get(f.id), max: r.stats?.bbox.max }; };
    try {
      const a = await size(); f.moved = { 2: [5, 0, 0] }; const b = await size();
      ok(a.x.status === 'ok' && b.x.status === 'ok' && rel(b.max[0] - a.max[0], 5, 1e-6), `${label}: the last copy moved 5 along: x ${a.max?.[0]} → ${b.max?.[0]} (${a.x.message || ''}${b.x.message || ''})`);
      ok(P.readPart(P.toJSON(part)).features.at(-1).moved?.[2]?.[0] === 5, `${label}: kept in the file`);
    } catch (e) { ok(false, `${label}: ${e.why || e.stack}`); }
  }
}

console.log('== sweep taper');
{
  const loop = { segs: [[[0, 0], [20, 0]], [[20, 0], [20, 20]], [[20, 20], [0, 20]], [[0, 20], [0, 0]]].map(([a, b], i) => ({ id: 'l' + i, type: 'line', a, b })), circleCcw: true };
  const w = SK.offsetLoop(loop, 2);
  ok(rel(w[0].a[0], -2) && rel(w[0].a[1], -2) && rel(w[1].b[0], 22) && rel(w[1].b[1], 22), 'a true offset of a square outward');
  ok(rel(SK.taperFailsAt([{ outer: loop, holes: [] }], -Math.tan(15 * PI / 180), 50), 10 / Math.tan(15 * PI / 180), 1e-6), 'the distance where it shrinks to nothing');
  const part0 = make(square(20), [straight]);
  const plain = await run(part0), zero = await run(make(square(20), [straight], { taper: 0 }));
  ok(plain.x.status === 'ok' && rel(plain.r.stats.volume, 20000, 1e-9) && rel(zero.r.stats.volume, 20000, 1e-9), 'taper 0 is today’s body: ' + zero.r.stats?.volume);
  const check = async (label, path, a, deg, L, tol, props = {}) => {
    const m = make(square(a), [path], { taper: deg, ...props });
    try {
      const { r, x } = await run(m), want = vol(a, Math.tan(deg * PI / 180), L);
      ok(x.status === 'ok' && rel(r.stats.volume, want, tol), `${label}: ${r.stats?.volume} expected ${want} (${x.message || x.status})`);
      return r;
    } catch (e) { ok(false, `${label}: ${e.why || e.stack}`); return null; }
  };
  const s3 = await check('straight +3 widens', straight, 20, 3, 50, 1e-6);
  await check('straight -3 narrows', straight, 20, -3, 50, 1e-6);
  const box = (r) => r?.bodies?.[0]?.box || r?.stats?.box || r?.stats?.bbox;
  const bx = box(s3);
  if (bx) ok(rel(bx.max[1] - bx.min[1], 20 + 100 * t3, 1e-6), 'the end outline moved out by 50 × tan 3 on each side: ' + (bx.max[1] - bx.min[1]));
  else console.log('  (no box on the result)');
  const ex = P.newPart('e'); const sk = S.newSketch(); S.addRect(sk, [-10, -10], [10, 10]);
  const sf = P.addFeature(ex, 'sketch', { plane: right, sketch: sk }), ef = P.addFeature(ex, 'extrude', { sketch: sf.id, depth: 50, taper: -3 });
  const er = await buildExact(ex, KK, { checkpoints: false });
  ok(er.results.get(ef.id).status === 'ok' && s3 && rel(er.stats.volume, s3.stats.volume, 1e-6), `equals the extrude with Taper -3 (its sign is the other way): ${er.stats?.volume}`);
  await check('L path with a sharp corner, +3', ell, 10, 3, 80, 0.02);
  await check('arc path, +3', arc, 10, 3, 50 * PI / 2, 2e-3);
  const gone = await run(make(square(20), [straight], { taper: -15 }));
  ok(gone.x.status === 'error' && /at 37\.32 mm of 50/.test(gone.x.message), 'refused with the distance: ' + gone.x.message);
  const tw = await run(make(square(20), [straight], { taper: 3, twist: 45 }));
  ok(tw.x.status === 'ok' && tw.r.stats.volume > 20000, `taper with twist: ${tw.r.stats?.volume} (${tw.x.message || 'ok'})`);
  const both = await run(make(square(20), [straight], { taper: 3, scale: 2 }));
  ok(both.x.status === 'error' && /one or the other/.test(both.x.message), 'taper with end scale refused: ' + both.x.message);
  const hole = await run(make([right, (s) => { S.addRect(s, [-10, -10], [10, 10]); S.addCircle(s, [0, 0], 4); }], [straight], { taper: 3 }));
  ok(hole.x.status === 'ok', 'a profile with a hole: ' + (hole.x.message || hole.r.stats.volume));
  const tm = make(square(20), [straight], { taper: 3 });
  ok(P.fileVersion(tm.part) === 177 && P.readPart(P.toJSON(tm.part)).features.at(-1).taper === 3 && P.fileVersion(part0.part) < 176, 'saved with version 177 and read back');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
