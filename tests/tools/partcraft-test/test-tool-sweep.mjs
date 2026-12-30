#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-tool-sweep.mjs — 0.16 MW.1530: the Tool groove step (tool-sweep.js, toolgroove.js, krn-build.js) on the Exact Solids
 * engine. Volumes are worked out by hand beside each check: the tool's own volume plus the path's length times the tool's
 * upright cross-section (a straight move in a level plane), or for a sloped move the tool's shadow square to the move.
 *   node tools/partcraft-test/test-tool-sweep.mjs [--verbose]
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
const near = (a, b, tol) => Math.abs(a - b) <= tol;

await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(REPO, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), TS = await import(DEV + 'tool-sweep.js'), TG = await import(DEV + 'toolgroove.js'), S3 = await import(DEV + 'sketch3d.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const NB = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(NB));
const KK = { N: NB, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: NB, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };

const flat = { kind: 'flat', d: 10 }, ball = { kind: 'ball', d: 10 }, bull = { kind: 'bull', d: 10, cornerR: 2 };
/** The upright cross-section of a tool 5 deep: flat 10 × 5; ball half disc of r 5; bull floor 6 wide with quarter discs of r 2. */
const AREA = { flat: 10 * 5, ball: PI * 25 / 2, bull: 6 * 5 + 2 * (PI * 4 / 4) + 2 * (2 * 3) };
/** Removed by the tool itself, 5 deep: its own volume below the top of the block. */
const TOOL = { flat: PI * 25 * 5, ball: 2 / 3 * PI * 125, bull: PI * 9 * 2 + (PI * 4 / 4) * 2 * PI * 3 + 2 / 3 * PI * 8 + PI * 25 * 3 };
const BLOCK = 100 * 60 * 20;

console.log('== the tool itself');
ok(near(TS.toolVolume(flat, 5), PI * 25 * 5, 1e-9), 'flat tool 5 high');
ok(near(TS.toolVolume(ball, 5), TOOL.ball, 1e-9), 'ball half');
ok(near(TS.toolVolume(bull, 5), TOOL.bull, 1e-9), 'bull-nose 5 high');

/** A block 100 × 60 × 20 and a path sketch on a plane at its top, plus one Tool groove step. */
function make(draw, props, { block = true } = {}) {
  const part = P.newPart('Groove');
  if (block) {
    const sk = S.newSketch();
    S.addRect(sk, [0, 0], [100, 60]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 20, op: 'add' });
  }
  const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 20 });
  const sk = S.newSketch();
  draw(sk);
  const path = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: sk });
  const f = P.addFeature(part, 'toolgroove', { path: [{ sketch: path.id }], depth: 5, ...props });
  return { part, f };
}
const line = (a, b) => (sk) => { S.addLine(sk, a, b); };
const run = async (m) => { const r = await buildExact(m.part, KK, { checkpoints: false }); return { r, x: r.results.get(m.f.id) }; };
const removed = async (label, m, volume, tol = 0.01) => {
  const t0 = Date.now();
  try {
    const { r, x } = await run(m);
    const got = r.stats ? BLOCK - r.stats.volume : NaN;
    ok(x.status === 'ok' && near(got, volume, tol), `${label}: removed ${got} expected ${volume} (${x.message || x.status})`);
    if (VERBOSE) console.log(`       ${Date.now() - t0} ms, ${JSON.stringify(x.info?.toolgroove)}`);
    return { r, x };
  } catch (e) { ok(false, `${label}: ${e.why || e.stack}`); return null; }
};

console.log('== straight level moves (a, b, c)');
for (const tool of [flat, ball, bull]) {
  const got = await removed(`${tool.kind} 50 mm line`, make(line([25, 30], [75, 30]), { tool, op: 'cut' }), TOOL[tool.kind] + 50 * AREA[tool.kind]);
  if (got) {
    const faces = got.r.faces || [];
    const cyl = faces.filter((q) => q.type === 'cylinder' && near(q.radius ?? q.r ?? -1, tool.kind === 'bull' ? 2 : 5, 1e-6)).length;
    if (VERBOSE) console.log('       faces ' + faces.map((q) => q.type + (q.radius ? ' r' + q.radius : '')).join(', '));
    ok(faces.length > 6, `${tool.kind}: the groove has faces (${faces.length}, ${cyl} cylinders)`);
  }
}
console.log('== a level quarter arc (d)');
await removed('flat on a quarter arc of 30', make((sk) => { S.addArc(sk, [20, 10], [50, 10], [20, 40]); }, { tool: flat, op: 'cut' }), PI * 25 * 5 + (PI / 2) * 30 * 50);
console.log('== ramps (e)');
{
  // tip from 0 to 5 deep over 50 mm, above the block's top the tool removes nothing; the exact value is held against sampling
  const sample = (tool) => {
    const R = 5, h = (r) => (tool.kind === 'flat' ? 0 : R - Math.sqrt(Math.max(0, R * R - r * r)));
    let V0 = 0;
    const n = 600;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n / 2; j++) {
        const x = 20 + 70 * (i + 0.5) / n, y = 5 * (j + 0.5) / (n / 2);
        // the lowest the tool reaches over (x, y): the tip's height plus the tool's profile, over every place on the ramp
        // the height over s is convex, so a ternary search finds the lowest
        let low = 20, lo = Math.max(0, x - 25 - R), hi = Math.min(50, x - 25 + R);
        const hw = Math.sqrt(Math.max(0, R * R - y * y));
        lo = Math.max(lo, x - 25 - hw); hi = Math.min(hi, x - 25 + hw);
        const z = (s) => 20 - s / 10 + h(Math.min(R, Math.hypot(x - 25 - s, y)));
        if (hi >= lo) { for (let k = 0; k < 40; k++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (z(a) < z(b)) hi = b; else lo = a; } low = Math.min(20, z(lo)); }
        V0 += (20 - low) * (70 / n) * (5 / (n / 2));
      }
    }
    return 2 * V0;
  };
  for (const tool of [flat, ball]) {
    const part = P.newPart('Ramp');
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 20, op: 'add' });
    const sp = S3.empty ? S3.empty() : { points: [], lines: [], splines: [], arcs: [], circles: [], relations: [] };
    const f = P.addFeature(part, 'toolgroove', { tool, op: 'cut', path: [], moves: [{ k: 'line', a: [25, 30, 20], b: [75, 30, 15] }] });
    void sp;
    const m = { part, f }, want = sample(tool);
    const got = await removed(`${tool.kind} ramp (sampled ${want.toFixed(2)})`, m, want, want * 0.001);
    if (got && VERBOSE) console.log('       exact ' + (BLOCK - got.r.stats.volume));
  }
}
console.log('== splines, figure eight, turning back (f, g)');
for (const tool of [flat]) {
  const m = make((sk) => { S.addSpline ? S.addSpline(sk, [[20, 30], [40, 45], [60, 15], [80, 30]]) : S.addLine(sk, [20, 30], [80, 30]); }, { tool, op: 'cut' });
  const { r, x } = await run(m);
  ok(x.status === 'ok' && BLOCK - r.stats.volume > 2000, `${tool.kind} on a spline: ${x.message || x.status}`);
  const b = make((sk) => { S.addLine(sk, [20, 20], [70, 20]); }, { tool, op: 'cut' });
  b.f.path = []; b.f.moves = [{ k: 'line', a: [20, 20, 20], b: [70, 20, 20] }, { k: 'line', a: [70, 20, 20], b: [30, 20, 20] }];
  const back = await run(b);
  ok(back.x.status === 'ok' && near(BLOCK - back.r.stats.volume, TOOL[tool.kind] + 50 * AREA[tool.kind], 0.01), `${tool.kind} turning back: ${back.x.message || BLOCK - back.r.stats?.volume}`);
}
{
  const m = make(line([10, 10], [20, 10]), { tool: flat, op: 'cut' });
  m.f.path = [];
  const eight = [[20, 15], [40, 45], [60, 45], [60, 15], [40, 15], [20, 45], [20, 15]];
  m.f.moves = eight.slice(1).map((b, i) => ({ k: 'line', a: [...eight[i], 20], b: [...b, 20] }));
  const { r, x } = await run(m);
  ok(x.status === 'ok' && r.bodies?.length <= 1, `a figure eight: ${x.message || x.status}, volume removed ${r.stats ? BLOCK - r.stats.volume : ''}`);
}
console.log('== a plain ball in space (i)');
{
  const m = make(line([0, 0], [1, 0]), { tool: { kind: 'sphere', d: 8 }, op: 'new' }, { block: false });
  m.f.path = []; m.f.moves = [{ k: 'line', a: [0, 0, 0], b: [30, 0, 0] }, { k: 'line', a: [30, 0, 0], b: [30, 30, 10] }];
  m.f.depth = 0;
  const { r, x } = await run(m);
  // two capsules less the overlap inside the corner: between the longer capsule alone and the sum of both
  const cap = (L) => 4 / 3 * PI * 64 + PI * 16 * L, L2 = Math.hypot(30, 10);
  ok(x.status === 'ok' && r.stats.volume > cap(30 + L2) - 200 && r.stats.volume < cap(30 + L2), `round tube: ${r.stats?.volume} (${x.message || x.status})`);
}
console.log('== passes that overlap (flat tool): one body from the outline of the floor');
{
  // two 40 mm passes 2 mm apart (d 4) joined at one end, 5 deep: 40 x 6, the two half discs behind, the turn in front
  const pass = (z) => [{ k: 'line', a: [20, 10, z], b: [60, 10, z] }, { k: 'line', a: [60, 10, z], b: [60, 12, z] }, { k: 'line', a: [60, 12, z], b: [20, 12, z] }];
  const want = 5 * (240 + 8 * PI / 3 + Math.sqrt(3) + 4 + 2 * PI);
  const levels = [...pass(17.5), { k: 'line', a: [20, 12, 17.5], b: [20, 12, 15] }, ...pass(15)];
  for (const [label, moves] of [['one depth', pass(15)], ['two depths and a plunge', levels]]) {
    const m = make(line([0, 0], [1, 0]), { tool: { kind: 'flat', d: 4 }, op: 'new' }, { block: false });
    Object.assign(m.f, { moves, path: [], depth: 0, shank: label === 'one depth' ? 5 : 2.5, frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } });
    const { r, x } = await run(m);
    ok(x.status === 'ok' && near(r.stats.volume, want, 0.01), `${label}: ${r.stats?.volume} expected ${want} ${x.message || ''}`);
  }
  const zig = [];
  for (let k = 0; k < 25; k++) zig.push({ k: 'line', a: [k % 2 ? 60 : 20, 10 + 2 * k, 15], b: [k % 2 ? 20 : 60, 10 + 2 * k, 15] }, { k: 'line', a: [k % 2 ? 20 : 60, 10 + 2 * k, 15], b: [k % 2 ? 20 : 60, 12 + 2 * k, 15] });
  const t0 = Date.now(), ps = TS.pathPieces({ kind: 'flat', d: 4 }, zig, 20);
  ok(ps.length === 1, `a 50-move zigzag is one body: ${ps.length}`);
  if (VERBOSE) console.log(`       ${Date.now() - t0} ms`);
}

console.log('== passes that overlap (ball-end, bull-nose): one body with the ridges between, against sampled heights');
{
  /** The groove 5 deep with 1 of shank over it: at (x, y) it reaches down as far as the tool's profile at the nearest path. */
  const sampled = (tool, moves, step) => {
    const R = tool.d / 2, c = tool.kind === 'ball' ? R : tool.cornerR, a = R - c;
    const xs = moves.flatMap((m) => [m.a[0], m.b[0]]), ys = moves.flatMap((m) => [m.a[1], m.b[1]]);
    let v = 0;
    for (let x = Math.min(...xs) - R + step / 2; x < Math.max(...xs) + R; x += step) for (let y = Math.min(...ys) - R + step / 2; y < Math.max(...ys) + R; y += step) {
      let d = Infinity;
      for (const m of moves) {
        const dx = m.b[0] - m.a[0], dy = m.b[1] - m.a[1], f = Math.max(0, Math.min(1, ((x - m.a[0]) * dx + (y - m.a[1]) * dy) / (dx * dx + dy * dy)));
        d = Math.min(d, Math.hypot(x - m.a[0] - dx * f, y - m.a[1] - dy * f));
      }
      if (d <= R) v += (c + 1 - (d <= a ? 0 : c - Math.sqrt(Math.max(0, c * c - (d - a) ** 2)))) * step * step;
    }
    return v;
  };
  const L = (p, q) => ({ k: 'line', a: [...p, 15], b: [...q, 15] });
  const chainOf = (pts) => pts.slice(1).map((q, i) => L(pts[i], q));
  const paths = {
    'two passes 4 apart': chainOf([[20, 10], [60, 10], [60, 14], [20, 14]]),
    'three passes': chainOf([[20, 10], [60, 10], [60, 14], [20, 14], [20, 18], [60, 18]]),
    'passes 8 apart': chainOf([[20, 10], [60, 10], [60, 18], [20, 18], [20, 26], [60, 26]]),
    'crossing': chainOf([[20, 20], [60, 20], [60, 40], [40, 40], [40, 10]]),
    'pocket loops': chainOf([[30, 25], [50, 25], [50, 31], [30, 31], [30, 25], [30, 21], [54, 21], [54, 35], [26, 35], [26, 21], [30, 21]]),
    'slanted': chainOf([[20, 10], [57, 23], [31, 27], [62, 41]]),
  };
  // the engine takes seconds over each, so a plain run does two passes; --ridges=name does another path (pocket, three, passes 8, crossing, slanted)
  const pick = process.argv.find((v) => v.startsWith('--ridges'))?.split('=')[1];
  const all = process.argv.some((v) => v.startsWith('--ridges'));
  for (const [name, moves] of Object.entries(paths).filter(([n]) => (all ? !pick || n.startsWith(pick) : n === 'two passes 4 apart'))) for (const tool of [ball, bull]) {
    const m = make(line([0, 0], [1, 0]), { tool, op: 'new' }, { block: false });
    Object.assign(m.f, { moves, path: [], depth: 0, shank: tool.kind === 'ball' ? 6 : 3, frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } });
    const want = sampled(tool, moves, 0.08), t0 = Date.now();
    try {
      const { r, x } = await run(m);
      ok(x.status === 'ok' && near(r.stats.volume, want, want * 0.001), `${tool.kind} ${name}: ${r.stats?.volume} sampled ${want.toFixed(2)} ${x.message || ''}`);
    } catch (e) { ok(false, `${tool.kind} ${name}: ${e.why || e.stack}`); }
    if (VERBOSE) console.log(`       ${Date.now() - t0} ms`);
  }
}

console.log('== helices (flat tool, radius 10, 3 per turn), against sampled columns');
for (const [turns, sampled] of [[1, 2082.16], [2, 3589.56]]) {
  const sweep = turns * 2 * PI;
  const m = make(line([0, 0], [1, 0]), { tool: { kind: 'flat', d: 4 }, op: 'new' }, { block: false });
  Object.assign(m.f, { moves: [{ k: 'arc', a: [60, 30, 15], b: [50 + 10 * Math.cos(sweep), 30 + 10 * Math.sin(sweep), 15 - 6 * turns], c: [50, 30], sweep }], path: [], depth: 0, shank: 5, frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } });
  const { r, x } = await run(m);
  ok(x.status === 'ok' && near(r.stats.volume, sampled, sampled * 0.002), `${turns} turn(s): ${r.stats?.volume}, sampled ${sampled} ${x.message || ''}`);
}

console.log('== the 500 limit and the file (h, j)');
{
  const paths = [{ moves: [{ k: 'rapid', p: [0, 0, 10] }, ...Array.from({ length: 501 }, (_, i) => ({ k: 'feed', p: [i + 1, 0, 10] }))], frame: null }];
  ok(/501/.test(TG.movesOfPaths(paths).problem || ''), '501 moves are refused with the count');
  const some = TG.movesOfPaths([{ moves: [{ k: 'rapid', p: [0, 0, 10] }, { k: 'feed', p: [0, 0, -5] }, { k: 'feed', p: [40, 0, -5] }, { k: 'rapid', p: [40, 0, 10] }] }]);
  ok(some.count === 2, `rapids are left out (${some.count})`);
  const m = make(line([25, 30], [75, 30]), { tool: bull, op: 'cut' });
  ok(P.fileVersion(m.part) === 216 && TG.usesToolGroove(m.part), 'the file marker');
  const read = P.readPart(JSON.stringify(m.part)).features.at(-1);
  ok(read.type === 'toolgroove' && read.tool.cornerR === 2 && read.depth === 5 && read.path.length === 1, 'save and read back');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
