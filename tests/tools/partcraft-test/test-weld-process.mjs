#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-weld-process.mjs — 0.16: the welding process of a Weld step (weld-process.js) and the surface its bead is drawn with
 * (weld-surface.js): the spacing, the coordinates, the file, the welding order CSV, and on a part built by the EXACT SOLIDS
 * engines (the surface changes no geometry).
 *   node tools/partcraft-test/test-weld-process.mjs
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
const P = await import(DEV + 'part.js');
const BD = await import(DEV + 'bodies.js');
const W = await import(DEV + 'weld-joints.js');
const O = await import(DEV + 'weld-order.js');
const WP = await import(DEV + 'weld-process.js');
const WS = await import(DEV + 'weld-surface.js');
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

console.log('the process and its spacing');
ok(WP.cleanProcess('tig') === 'tig' && WP.cleanProcess('laser') === '' && WP.cleanProcess(undefined) === '', 'cleanProcess');
ok(WP.WELD_PROCESSES.map(WP.surfaceOf).join() === ',ripples,bands,cups,puddles', 'surfaceOf');
{
  const s = (p, length, leg = 6) => WP.surfaceSpec(p, { leg, length });
  ok(s('', 100) === null && s('stick', 0) === null, 'not said, or no length: nothing');
  ok(s('stick', 100).pitch === 3 && s('wire', 100).pitch === 6 && s('tig', 100).pitch === 6, 'ripples half the leg apart, bands and cups the leg');
  ok(s('stick', 4).pitch === 2 && s('tig', 8).pitch === 4, 'a short bead still has two marks');
  ok(100000 / s('stick', 100000).pitch <= WP.WELD_MARKS_MOST + 1e-9, 'a long bead at most ' + WP.WELD_MARKS_MOST);
  ok(s('spot', 20).pitch === 20 && near(100 / s('spot', 100).pitch, 8), 'one puddle per tack; a long bead a row of them');
  ok(WP.surfaceSpec('stick', { width: 4, length: 50 }).pitch === 2, 'a round edge bead takes the width');
}

console.log('where the corners lie');
{
  const R = Math.SQRT1_2, stretch = { kind: 'fillet', q: [1, 2, 3], e: [R, R, 0], t0: 5, u: [0, 0, 1], v: [R, -R, 0], du: 0, dv: 0 };
  const b = WS.beadAxis('stick', stretch, 0, 60, { leg: 6, width: 6 });
  ok(b.kind === 'ripples' && b.pitch === 3 && near(b.w, 3 * Math.SQRT2), 'a slanted fillet: the face across is its hypotenuse');
  // a point 30 along the bead, half way out across the face
  const at = (t, v) => [0, 1, 2].map((k) => b.a[k] + b.e[k] * t + b.c[k] * b.w * v);
  const got = WS.surfaceCorners(new Float32Array([...at(30, -1), ...at(33, -1), ...at(30, 1)]), () => b);
  ok(near(got.uv[0], 10, 1e-5) && near(got.uv[4], 11, 1e-5) && near(got.uv[1], -1, 1e-5) && near(got.uv[9], 1, 1e-5) && got.uv[2] === 1, `along in marks, across -1..1: ${[...got.uv.slice(0, 12)].map((x) => +x.toFixed(3))}`);
  ok(near(got.half[0], Math.SQRT2, 1e-6), 'half the width in marks');
  const n = [b.e[1] * b.c[2] - b.e[2] * b.c[1], b.e[2] * b.c[0] - b.e[0] * b.c[2], b.e[0] * b.c[1] - b.e[1] * b.c[0]];
  ok(WS.surfaceCorners(new Float32Array([...at(0, -1), ...at(0, 1), ...at(0, 0).map((x, k) => x + n[k])]), () => b) === null, 'an end face stays plain');
  ok(WS.surfaceCorners(new Float32Array(9), () => null) === null, 'no bead: nothing');
  const p2 = WS.beadAxis('tig', stretch, 0, 60, { leg: 6, width: 6 }, 3, 4);
  ok(p2.pitch === 3 && near(p2.w, 3 * Math.SQRT2 * Math.sqrt(3 / 4)), 'pass 3 of 4: spacing from the pass size');
  const r = WS.roundAxis('spot', [0, 0, 0], [0, 0, 1], 8);
  ok(r.kind === 'puddles' && r.pitch === 8 && r.w === 4, 'a spot: one puddle');
}

console.log('the CSV');
{
  const words = { n: 'Number', kind: 'Weld', a: 'Body 1', b: 'Body 2', length: 'L', size: 'S', process: 'Process' };
  const row = { n: 1, kind: 'Fillet', a: 'A', b: 'B', length: '100', size: '6' };
  ok(O.orderCsv([row], words) === 'Number,Weld,Body 1,Body 2,L,S\r\n1,Fillet,A,B,100,6\r\n', 'no process: the CSV as before, no empty column');
  ok(O.orderCsv([{ ...row, process: 'Stick' }], words) === 'Number,Weld,Body 1,Body 2,L,S,Process\r\n1,Fillet,A,B,100,6,Stick\r\n', 'with a process: its column');
}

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
const bad = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');

console.log('on a built part, and in the file');
{
  const { part } = upright();
  const f = weld(part, { leg: 6 });
  const plain = P.toJSON(part), r0 = await run(part);
  ok(!bad(r0) && !info(r0, f).weld.surfaces, 'not said: no surfaces in the build ' + bad(r0));
  const v0 = vol(beadsOf(r0, f)), mesh0 = r0.mesh.positions.join();
  const again = (text) => P.toJSON(P.readPart(JSON.parse(text))), once = again(plain);   // a read puts sketch entities in its own order
  ok(again(once) === once && !/"process"|"surface"/.test(plain) && JSON.parse(plain).version === 115, 'not said: nothing new in the file, version 115, byte-equal over a read');
  f.surface = false;
  ok(again(P.toJSON(part)) === once, 'a tick left without a process is not kept');
  delete f.surface;
  for (const p of ['stick', 'wire', 'tig', 'spot']) {
    f.process = p;
    const r = await run(part), su = info(r, f).weld.surfaces;
    ok(su && Object.keys(su).length === beadsOf(r, f).length && Object.values(su).every((x) => x.kind === WP.surfaceOf(p)), `${p}: a surface for every bead`);
    ok(vol(beadsOf(r, f)) === v0 && r.mesh.positions.join() === mesh0, `${p}: the same volume and the same triangles`);
    freeBuild(r, K);
  }
  const text = P.toJSON(part), j = JSON.parse(text);
  ok(j.version === 191 && P.readPart(j).features.at(-1).process === 'spot', `with a process: version ${j.version}, kept`);
  f.surface = false;
  ok(P.readPart(JSON.parse(P.toJSON(part))).features.at(-1).surface === false, 'unticked is kept');
  const r = await run(part);
  ok(!info(r, f).weld.surfaces, 'unticked: that weld is plain');
  delete f.surface; f.process = 'laser';
  let refused = false;
  try { P.readPart(JSON.parse(P.toJSON(part))); } catch { refused = true; }
  ok(refused, 'an unknown process in a file is refused');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
