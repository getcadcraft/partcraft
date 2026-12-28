#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * make-big-mesh.mjs — MW.1534 fixtures: a closed bumpy ball as a binary STL with exactly 250,000, 1,000,000 or 2,000,000
 * triangles (never committed as files). Radius 80 mm ± 3 %, centred on the origin, outward triangles.
 *   node tools/partcraft-test/make-big-mesh.mjs <out dir> [250000 1000000 2000000]
 *   import { bigBall, bigBallStl, SIZES } from './make-big-mesh.mjs';
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RADIUS = 80;
// [around, stacks]: 2 × around × (stacks − 1) triangles (a pole fan at each end)
export const SIZES = { 250000: [500, 251], 1000000: [1000, 501], 2000000: [1250, 801] };

export function bigBall(nt) {
  const [nu, nv] = SIZES[nt] || [];
  if (!nu) throw new Error('no such size: ' + nt);
  const np = nu * (nv - 1) + 2, positions = new Float32Array(np * 3), indices = new Uint32Array(nt * 3);
  for (let j = 1; j < nv; j++) {
    const th = (Math.PI * j) / nv;
    for (let i = 0; i < nu; i++) {
      const ph = (2 * Math.PI * i) / nu, r = RADIUS * (1 + 0.03 * Math.sin(12 * th) * Math.sin(10 * ph)), k = ((j - 1) * nu + i) * 3;
      positions[k] = r * Math.sin(th) * Math.cos(ph);
      positions[k + 1] = r * Math.sin(th) * Math.sin(ph);
      positions[k + 2] = r * Math.cos(th);
    }
  }
  const north = np - 2, south = np - 1;
  positions[north * 3 + 2] = RADIUS; positions[south * 3 + 2] = -RADIUS;
  let o = 0;
  const tri = (a, b, c) => { indices[o++] = a; indices[o++] = b; indices[o++] = c; };
  const at = (i, j) => (j - 1) * nu + (i % nu);
  for (let i = 0; i < nu; i++) tri(north, at(i, 1), at(i + 1, 1));
  for (let j = 1; j < nv - 1; j++) for (let i = 0; i < nu; i++) { tri(at(i, j), at(i, j + 1), at(i + 1, j + 1)); tri(at(i, j), at(i + 1, j + 1), at(i + 1, j)); }
  for (let i = 0; i < nu; i++) tri(at(i, nv - 1), south, at(i + 1, nv - 1));
  return { positions, indices };
}

/** Binary STL bytes, the positions as they are (the file's Z is the ball's axis). Normals are left zero. */
export function bigBallStl(nt) {
  const { positions: P, indices: I } = bigBall(nt);
  const buf = new Uint8Array(84 + nt * 50), dv = new DataView(buf.buffer);
  dv.setUint32(80, nt, true);
  for (let t = 0, o = 84; t < nt; t++, o += 50) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) dv.setFloat32(o + 12 + c * 12 + k * 4, P[I[t * 3 + c] * 3 + k], true);
  return buf;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, ...sizes] = process.argv.slice(2);
  if (!dir) { console.error('usage: make-big-mesh.mjs <out dir> [sizes]'); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true });
  for (const n of sizes.length ? sizes.map(Number) : Object.keys(SIZES).map(Number)) fs.writeFileSync(path.join(dir, `ball-${n}.stl`), bigBallStl(n));
}
