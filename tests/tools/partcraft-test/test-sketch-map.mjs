#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-sketch-map.mjs — MW.1429: sketch-map.js, the map between sketch coordinates and the stage for any camera. No page. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const { makeMap, polylineNear } = await import(path.join(DEV, 'sketch-map.js'));

let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL ' + m); } };
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (a, b, k) => a.map((v, i) => v + b[i] * k);

// a camera looking along `dir` at `at`, as view3d.js hands one over
function cam(dir, at, more) {
  const fwd = norm(dir), right = norm(cross(fwd, Math.abs(fwd[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0])), up = cross(right, fwd);
  return { eye: along(at, fwd, -500), right, up, fwd, ...more };
}
const TOP = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, -1], n: [0, 1, 0] };   // a ground plane
const TILT = (() => { const nn = norm([1, 2, 3]), x = norm(cross([0, 1, 0], nn)); return { o: [5, -3, 7], x, y: cross(nn, x), n: nn }; })();
const W = 1000, H = 700;

// round trip, five view directions, parallel and perspective, two planes
for (const frame of [TOP, TILT]) {
  for (const dir of [[-1, -1, -1], [0.2, -1, 0.1], [-3, -2, -1], [1, -1.5, -2], [-0.5, -2, -1.2]]) {
    for (const lens of [{ ppu: 4.2 }, { fov: 40 }]) {
      const m = makeMap({ frame, camera: cam(dir, [3, 4, 5], lens), w: W, h: H });
      if (m.edgeOn()) continue;
      for (const p of [[0, 0], [12.5, -7], [-31, 22.25]]) {
        const s = m.toScreen(...p), q = m.toSketch(...s);
        ok(q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9, `round trip ${JSON.stringify(dir)} ${JSON.stringify(lens)} ${p}: ${q}`);
      }
    }
  }
}

// square on: the numbers of the old formula, computed beside it
for (const frame of [TOP, TILT]) {
  const cx = 17.5, cy = -4.25, s = 3.7;
  const at = frame.o.map((v, i) => v + frame.x[i] * cx + frame.y[i] * cy);
  const camera = { eye: along(at, frame.n, 800), right: frame.x, up: frame.y, fwd: frame.n.map((v) => -v), ppu: s };
  const m = makeMap({ frame, camera, w: W, h: H });
  ok(m.square, 'square on is square');
  ok(!m.edgeOn(), 'square on is not edge-on');
  const v = m.view();
  ok(Math.abs(v.cx - cx) < 1e-9 && Math.abs(v.cy - cy) < 1e-9 && Math.abs(v.s - s) < 1e-12, `view() ${JSON.stringify(v)}`);
  for (const [u, w] of [[0, 0], [40, 12], [-7.5, 88]]) {
    const old = [W / 2 + (u - cx) * s, H / 2 - (w - cy) * s], got = m.toScreen(u, w);
    ok(Math.hypot(got[0] - old[0], got[1] - old[1]) < 1e-9, `old formula ${u},${w}: ${got} vs ${old}`);
    const back = m.toSketch(...old);
    ok(Math.hypot(back[0] - u, back[1] - w) < 1e-9, 'old formula back');
  }
  const k = m.scaleAt(3, 4);
  ok(Math.abs(k.u - s) < 1e-6 && Math.abs(k.v - s) < 1e-6, `scaleAt square ${JSON.stringify(k)}`);
  const a = m.affine({ cx, cy, s }, { w: W, h: H });
  ok([1, 0, 0, 1, 0, 0].every((e, i) => Math.abs(a[i] - e) < 1e-9), `affine square is the identity ${a}`);
  ok(!makeMap({ frame, camera: { ...camera, right: frame.y, up: frame.x.map((q) => -q) }, w: W, h: H }).square, 'rolled a quarter turn is not square');
}

// edge-on: the angle between the way of looking and the plane
for (const [deg, on] of [[0, true], [3, true], [10, false], [45, false]]) {
  const a = deg * Math.PI / 180;
  const m = makeMap({ frame: TOP, camera: cam([0, -Math.sin(a), -Math.cos(a)], [0, 0, 0], { ppu: 4 }), w: W, h: H });
  ok(m.edgeOn() === on, `edgeOn at ${deg} degrees = ${on}`);
}
{
  const flat = makeMap({ frame: TOP, camera: cam([0, 0, -1], [0, 10, 0], { ppu: 4 }), w: W, h: H });
  ok(flat.toSketch(300, 200) === null, 'a ray along the plane meets nothing');
  ok(flat.view().cx === undefined && flat.view().s === 4, 'edge-on: view() gives only the scale');
  // the plane behind the eye
  const behind = makeMap({ frame: TOP, camera: { eye: [0, 10, 0], right: [1, 0, 0], up: [0, 0, -1], fwd: [0, 1, 0], ppu: 4 }, w: W, h: H });
  ok(behind.toSketch(500, 350) === null, 'met behind the eye: null');
}

// the isometric view: foreshortening, the affine picture of a flat drawing, and an offset canvas
{
  const camera = cam([-1, -1, -1], [0, 0, 0], { ppu: 5, offset: [12, 8] });
  const m = makeMap({ frame: TOP, camera, w: W, h: H });
  const k = m.scaleAt(0, 0);
  ok(Math.abs(k.u - 5 * Math.sqrt(2 / 3)) < 1e-6 && Math.abs(k.v - 5 * Math.sqrt(2 / 3)) < 1e-6, `isometric foreshortening ${JSON.stringify(k)}`);
  ok(!m.square, 'isometric is not square');
  const o = m.toScreen(0, 0);
  ok(Math.hypot(o[0] - 512, o[1] - 358) < 1e-9, `offset ${o}`);
  const flat = { cx: 3, cy: 9, s: 5 }, size = { w: W, h: H }, a = m.affine(flat, size);
  for (const p of [[0, 0], [20, -11], [-4, 33]]) {
    const f = [W / 2 + (p[0] - flat.cx) * flat.s, H / 2 - (p[1] - flat.cy) * flat.s];
    const t = [a[0] * f[0] + a[2] * f[1] + a[4], a[1] * f[0] + a[3] * f[1] + a[5]], want = m.toScreen(...p);
    ok(Math.hypot(t[0] - want[0], t[1] - want[1]) < 1e-9, `affine ${p}`);
  }
}
{
  // a canvas a little narrower than its camera's frustum: across and up have their own scale
  const m = makeMap({ frame: TOP, camera: cam([-1, -1, -1], [0, 0, 0], { ppu: 5, ppux: 4.996 }), w: 999.5, h: H });
  const p = [31, -14], q = m.toSketch(...m.toScreen(...p));
  ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9, 'round trip with ppux');
}
{
  const near = polylineNear([[0, 0], [10, 0], [10, 10]], 12, 5);
  ok(Math.abs(near.d - 2) < 1e-12 && near.i === 1 && Math.abs(near.t - 0.5) < 1e-12, `polylineNear ${JSON.stringify(near)}`);
}

console.log(fails ? `${fails} of ${n} failed` : `test-sketch-map: ${n} checks passed`);
process.exit(fails ? 1 : 0);
