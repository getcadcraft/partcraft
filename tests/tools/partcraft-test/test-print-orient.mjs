#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-orient.mjs: ways to lay a part on the bed (partcraft/dev/print-orient.js): a box, an L bracket, a cylinder,
 * a wedge; the ranking, ties and the turned mesh of the files.
 *   node tools/partcraft-test/test-print-orient.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'public_html/assets/apps/partcraft/dev/');
const O = await import(DEV + 'print-orient.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

/** A closed prism: the counter-clockwise profile in ZY (z, y) drawn out along X 0..width. */
function prism(pr, width) {
  const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const left = pr.map((_, i) => i), cap = [];
  while (left.length > 3) {
    const n = left.length, i = left.findIndex((_, k) => {
      const [a, b, c] = [left[(k + n - 1) % n], left[k], left[(k + 1) % n]].map((j) => pr[j]);
      return area2(a, b, c) > 1e-9 && !left.some((j) => ![a, b, c].includes(pr[j]) && area2(a, b, pr[j]) >= -1e-9 && area2(b, c, pr[j]) >= -1e-9 && area2(c, a, pr[j]) >= -1e-9);
    });
    cap.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]); left.splice(i, 1);
  }
  cap.push(left);
  const P = (i, x) => [x, pr[i][1], pr[i][0]], tris = [];
  for (let i = 0; i < pr.length; i++) { const j = (i + 1) % pr.length; tris.push([P(i, 0), P(j, 0), P(j, width)], [P(i, 0), P(j, width), P(i, width)]); }
  for (const c of cap) tris.push(c.map((i) => P(i, width)), [...c].reverse().map((i) => P(i, 0)));
  // ZY with X out of the page is left-handed: fix the winding by the sign of the volume
  const vol = tris.reduce((s, [a, b, c]) => s + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), 0);
  if (vol < 0) for (const t of tris) t.reverse();
  return { positions: Float64Array.from(tris.flat(2)), indices: Uint32Array.from({ length: tris.length * 3 }, (_, i) => i) };
}

// a box 30 (X) × 10 (Y) × 20 (Z): nothing needs support, so the lowest comes first
const box = O.layWays(prism([[0, 0], [20, 0], [20, 10], [0, 10]], 30));
ok(box.ways.length === 6 && box.ways.every((w) => w.support === 0), `box: six ways, none needs support (${box.ways.length})`);
ok(near(box.ways[0].height, 10) && box.ways[0].current && box.ways[0].side === 'bottom', 'box: as drawn (10 mm high) is first: the current way wins a full tie');
ok(box.ways[1].side === 'top' && near(box.ways[1].height, 10), 'box: the same figures upside down come second');
ok(near(box.ways[5].height, 30), 'box: standing on end is last');
const boxTop = O.layWays(prism([[0, 0], [20, 0], [20, 10], [0, 10]], 30), { current: [0, 1, 0] });
ok(boxTop.ways[0].side === 'top' && boxTop.ways[0].current, 'box: with Top down kept, it wins the tie');

// an L bracket: back plate 40 × 60 × 5 at Z 0..5, foot to Z 30 at the bottom
const L = prism([[0, 0], [30, 0], [30, 5], [5, 5], [5, 60], [0, 60]], 40);
const l = O.layWays(L);
const first = l.ways[0];
ok(first.side === 'back' && first.support === 0 && near(first.height, 30) && near(first.footprint[0], 40) && near(first.footprint[1], 60), `L: on the back face, support 0, height ${first.height}, footprint ${first.footprint.join(' x ')}`);
ok(first.large && near(first.onBed, 2400), 'L: the back face is the large one (2400 mm²)');
ok(l.ways.length <= 8 && l.ways.filter((w) => w.current).length === 1 && l.ways.find((w) => w.current).side === 'bottom', 'L: the current way is marked, once');
ok(l.ways.every((w, i) => !i || Math.round(l.ways[i - 1].support) <= Math.round(w.support)), 'L: ranked by support');
ok(l.ways[l.ways.length - 1].support > 0, 'L: the last way needs support');
const few = O.layWays(L, { max: 2 });
ok(few.ways.length === 2 && few.ways.some((w) => w.current), 'L: with 2 ways the current one is still listed');

// a cylinder along Y, radius 5, height 20: its facets are not flat faces
const seg = 64, tris = [];
const rim = (i, y) => [5 * Math.cos(-2 * Math.PI * i / seg), y, 5 * Math.sin(-2 * Math.PI * i / seg)];
for (let i = 0; i < seg; i++) tris.push([rim(i, 0), rim(i + 1, 0), rim(i + 1, 20)], [rim(i, 0), rim(i + 1, 20), rim(i, 20)], [[0, 0, 0], rim(i + 1, 0), rim(i, 0)], [[0, 20, 0], rim(i, 20), rim(i + 1, 20)]);
const cyl = O.layWays({ positions: Float64Array.from(tris.flat(2)), indices: Uint32Array.from({ length: tris.length * 3 }, (_, i) => i) });
ok(cyl.ways.length === 6, `cylinder: only the six sides are tried (${cyl.ways.length})`);
ok(cyl.ways[0].support === 0 && near(cyl.ways[0].height, 20), 'cylinder: standing on an end needs none and is first');
ok(cyl.ways.filter((w) => w.support > 0).length === 4, 'cylinder: the four lying ways need support');

// a wedge: its slanted face is a way of its own
const wedge = O.layWays(prism([[0, 0], [30, 0], [0, 20]], 25));
ok(wedge.ways.some((w) => w.side === null && w.onBed > 800), 'wedge: resting on the slanted face is offered');

ok(O.layWays(L, { maxTris: 5 }).decimated, 'above the triangle cap the result says so');

// the files: Back down → the written Z-up mesh stands 30 high on Z 0
const f = O.turnedForFile(L, [0, 0, -1]);
let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (let i = 0; i < f.positions.length; i += 3) { const q = [f.positions[i], -f.positions[i + 2], f.positions[i + 1]]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
ok(near(lo[2], 0) && near(hi[2], 30) && near(hi[0] - lo[0], 40) && near(hi[1] - lo[1], 60), 'file mesh: 40 × 60 on the bed, 30 high, from Z 0');
// MW.1437: many at once. A plate standing on edge, the bracket, a pin; hand-picked ways kept, too large left alone
const plate = prism([[0, 0], [3, 0], [3, 40], [0, 40]], 40), pin = prism([[0, 0], [6, 0], [6, 30], [0, 30]], 6);
const items = (pinHand) => [{ key: 'a', name: 'Bracket', mesh: L, current: [0, -1, 0] }, { key: 'b', name: 'Plate', mesh: plate, current: [0, -1, 0] }, { key: 'c', name: 'Pin', mesh: pin, current: [0, -1, 0], picked: pinHand }];
const said = [];
let r = await O.layAll(items(false), { progress: (i, n, name) => said.push(i + '/' + n + ' ' + name) });
ok(r.length === 3 && said.join() === '0/3 Bracket,1/3 Plate,2/3 Pin', 'layAll: a result and a progress call for each');
ok(O.sideOf(r[0].best) === 'back' && O.wayOf(r[1].ways, r[1].best).support === 0 && near(O.wayOf(r[1].ways, r[1].best).height, 3), 'layAll: the bracket on its back, the plate flat');
r = await O.layAll(items(true));
ok(r[2].kept && JSON.stringify(r[2].best) === '[0,-1,0]' && !r[0].kept, 'layAll: the way set by hand is kept and marked');
r = await O.layAll(items(true), { all: true });
ok(!r[2].kept && near(O.wayOf(r[2].ways, r[2].best).height, 6), 'layAll: with all, the hand-set pin changes (lies down)');
r = await O.layAll(items(false), { maxTris: 12 });
ok(r[0].tooLarge && r[0].best === null && !r[0].ways.length && !r[1].tooLarge && !r[2].tooLarge, 'layAll: over the cap is too large, not guessed');
let calls = 0;
ok(await O.layAll(items(false), { stopped: () => ++calls > 1 }) === null, 'layAll: stopped answers null');

// each body its own way (print-bodies.js): a tall thin body and a flat one in one mesh
const PB = await import(DEV + 'print-bodies.js');
const tall = prism([[0, 0], [4, 0], [4, 50], [0, 50]], 4), flat = prism([[10, 0], [40, 0], [40, 3], [10, 3]], 30);
const both = { positions: Float64Array.from([...tall.positions, ...flat.positions]), indices: Uint32Array.from([...tall.indices, ...flat.indices.map((i) => i + tall.positions.length / 3)]), triFace: Int32Array.from({ length: 24 }, (_, t) => (t < 12 ? 0 : 1)) };
const inlay = { name: 'in', positions: Float64Array.from([1, 0, 1, 2, 0, 1, 1, 0, 2]), indices: Uint32Array.from([0, 1, 2]) };
const A = PB.arrangeBodies(both, ['f1', 'f2'], { ways: { f1: [0, 0, -1] }, extra: [inlay] });
const extent = (ids) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of ids) for (let c = 0; c < 3; c++) { const v = A.mesh.indices[t * 3 + c]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], A.mesh.positions[v * 3 + k]); hi[k] = Math.max(hi[k], A.mesh.positions[v * 3 + k]); } } return { lo, hi }; };
const a = extent(A.groups[0].tris), b = extent(A.groups[1].tris);
ok(near(a.lo[1], 0) && near(b.lo[1], 0) && near(a.hi[1], 4) && near(b.hi[1], 3), 'bodies: each rests on 0 at its own way (tall one lies, 4 high)');
ok(a.hi[0] <= b.lo[0] - 4.999 || b.hi[0] <= a.lo[0] - 4.999 || a.hi[2] <= b.lo[2] - 4.999 || b.hi[2] <= a.lo[2] - 4.999, 'bodies: side by side, the gap between them');
ok(A.extra[0].positions.every((v, i) => i % 3 !== 1 || (v >= -1e-9 && v <= 4 + 1e-9)), 'bodies: an inlay goes with the body that holds it');
ok(PB.arrangeBodies(both, ['f1', 'f2'], { ways: { f9: [0, 0, -1] } }) === null && PB.bodyWays({}) === null, 'bodies: no way of their own, nothing changes');
const clean = PB.cleanBodyWays({ f1: { down: [0, 0, -1], auto: true }, 'f2:1': { down: [1, 0, 0] }, bad: { down: [1, 0, 0] }, f3: { down: [0, 0, 0] } });
ok(JSON.stringify(clean) === '{"f1":{"down":[0,0,-1],"auto":true},"f2:1":{"down":[1,0,0]}}', 'bodies: a file keeps only well formed ways');
const P = await import(DEV + 'part.js');
const part = P.newPart('x'); part.print = { bodies: clean };
ok(JSON.stringify(P.readPart(JSON.parse(JSON.stringify(part))).print?.bodies) === JSON.stringify(clean), 'bodies: saved and read again with the part');
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
