/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-orient.js: ways to lay one part on the print bed, ranked (Check for 3D printing › Lay it down). DOM-free.
 *
 *   layWays(mesh, { angle, max, current, maxTris }) → { ways, decimated, sampled, total }
 *     mesh     { positions, indices } in the part's own axes (Y up), mm, welded or not
 *     angle    the support angle, degrees from upright (45)
 *     current  the direction that is down now (part axes; [0, -1, 0] = as drawn)
 *     ways     [{ down: [x, y, z], support (mm² that would need support), height (mm), footprint: [w, d] (mm),
 *                onBed (mm² resting on the bed), side: 'bottom'|'top'|'front'|'back'|'left'|'right'|null (slanted),
 *                large (it rests on the largest area of any way), current }]
 *              ranked by support, then height, then footprint area; at a full tie the current way comes first.
 *              At most `max`; the current way is always among them.
 *
 * The directions tried are the six sides and the normal of every flat face whose area (all faces looking that way) is at
 * least 5 % of the largest; directions closer than 1° are one. A facet of a curved surface (its neighbors are faces of a
 * like size turned a few degrees) is not a flat face. Support is an estimate: the area of the faces that face down more
 * steeply than the support angle and are not flat on the bed. Above `maxTris` triangles every k-th one is counted.
 *
 *   layAll(items, { all, angle, max, maxTris, progress(i, n, name), stopped(), pause() }) → Promise<[result] | null when stopped>
 *     items    [{ key, name, mesh, current, picked, angle }]   picked: the way was chosen by hand
 *     result   { key, name, ways, best (the direction to use), kept (a hand-picked way left as it is), tooLarge }
 * A mesh over `maxTris` triangles is not ranked (tooLarge, best null): it is never guessed.
 */
import { downRot } from './asm-print-plate.js';

export const DRAWN_DOWN = [0, -1, 0];
const SIDES = [['bottom', [0, -1, 0]], ['top', [0, 1, 0]], ['front', [0, 0, 1]], ['back', [0, 0, -1]], ['left', [-1, 0, 0]], ['right', [1, 0, 0]]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const SAME = Math.cos(1 * Math.PI / 180);

/** Which of the six sides a down direction is, or null when it is slanted. */
export const sideOf = (down) => SIDES.find(([, n]) => dot(n, down) >= SAME)?.[0] || null;

function normalsOf(P, I, nt) {
  const N = new Float64Array(nt * 3), A = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    A[t] = l / 2;
    if (l) { N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l; }
  }
  return { N, A };
}

/** The flat faces: triangles of one plane joined by edges, without the facets of curved surfaces. → [{ n, area }] */
function flatFaces(P, I, nt, N, A, adjacency) {
  const region = new Int32Array(nt).fill(-1), regions = [];
  // points at the same place count as one, so a mesh that was not welded still joins up
  const ids = new Map(), at = new Int32Array(P.length / 3);
  for (let i = 0; i < at.length; i++) {
    const k = Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4);
    let v = ids.get(k);
    if (v === undefined) { v = ids.size; ids.set(k, v); }
    at[i] = v;
  }
  const nbr = Array.from({ length: nt }, () => []);
  if (adjacency) {
    const edges = new Map(), nv = ids.size;
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
      const u = at[I[t * 3 + k]], v = at[I[t * 3 + (k + 1) % 3]], key = u < v ? u * nv + v : v * nv + u, o = edges.get(key);
      if (o === undefined) edges.set(key, t); else { nbr[t].push(o); nbr[o].push(t); }
    }
  }
  const like = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
  for (let s = 0; s < nt; s++) {
    if (region[s] >= 0 || !A[s]) continue;
    const id = regions.length, list = [s];
    region[s] = id;
    let area = 0;
    for (let q = 0; q < list.length; q++) {
      const t = list[q];
      area += A[t];
      for (const o of nbr[t]) if (region[o] < 0 && A[o] && like(s, o) > 0.99999) { region[o] = id; list.push(o); }
    }
    regions.push({ n: [N[s * 3], N[s * 3 + 1], N[s * 3 + 2]], area, list });
  }
  const gentle = Math.cos(15 * Math.PI / 180);
  return regions.filter((r, id) => !r.list.some((t) => nbr[t].some((o) => {
    const q = region[o];
    if (q < 0 || q === id) return false;
    const ratio = regions[q].area / r.area;
    return ratio > 0.5 && ratio < 2 && like(t, o) > gentle;
  })));
}

export function layWays(mesh, opts) {
  const run = laySteps(mesh, opts);
  for (;;) { const s = run.next(); if (s.done) return s.value; }
}

/** layWays in pieces: yields after each direction is measured, so a long run can leave the window live and be stopped. */
function* laySteps(mesh, { angle = 45, max = 8, current = DRAWN_DOWN, maxTris = 200000 } = {}) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const { N, A } = normalsOf(P, I, nt);
  const k = Math.max(1, Math.ceil(nt / maxTris));
  const len = Math.hypot(...current) || 1, cur = current.map((v) => v / len);

  // the directions to try: the current one first, then the six sides, then the flat faces, largest first
  const dirs = [cur];
  const add = (d) => { if (!dirs.some((o) => dot(o, d) >= SAME)) dirs.push(d); };
  for (const [, n] of SIDES) add(n);
  const faces = [];
  let flats;
  if (k === 1) flats = flatFaces(P, I, nt, N, A, true);
  else { flats = []; for (let t = 0; t < nt; t += k) if (A[t]) flats.push({ n: [N[t * 3], N[t * 3 + 1], N[t * 3 + 2]], area: A[t] * k }); }
  const cells = new Map();   // one entry per direction: parallel faces add up
  for (const f of flats) {
    const key = f.n.map((v) => Math.round(v * 200)).join(',');
    const have = cells.get(key);
    if (have) have.area += f.area; else { const c = { n: f.n, area: f.area }; cells.set(key, c); faces.push(c); }
  }
  faces.sort((a, b) => b.area - a.area);
  const most = faces[0]?.area || 0;
  for (const f of faces.slice(0, 200)) if (f.area >= 0.05 * most && dirs.length < 64) add(f.n);

  const cosLimit = Math.cos((90 - angle) * Math.PI / 180);
  const nv = P.length / 3, z = new Float64Array(nv);
  const all = [];
  for (const down of dirs) {
    yield;
    const R = downRot(down), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nv; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], w = P[i * 3 + 2];
      for (let j = 0; j < 3; j++) {
        const v = R[j * 3] * x + R[j * 3 + 1] * y + R[j * 3 + 2] * w;
        if (v < lo[j]) lo[j] = v;
        if (v > hi[j]) hi[j] = v;
        if (j === 2) z[i] = v;
      }
    }
    const zTol = Math.max(1e-3, 1e-6 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
    let support = 0, onBed = 0;
    for (let t = 0; t < nt; t += k) {
      if (!A[t]) continue;
      const nz = R[6] * N[t * 3] + R[7] * N[t * 3 + 1] + R[8] * N[t * 3 + 2];
      if (nz >= -cosLimit) continue;
      if (nz < -0.999 && z[I[t * 3]] - lo[2] <= zTol && z[I[t * 3 + 1]] - lo[2] <= zTol && z[I[t * 3 + 2]] - lo[2] <= zTol) onBed += A[t] * k;
      else support += A[t] * k;
    }
    all.push({ down: down.map((v) => v + 0), support, onBed, height: hi[2] - lo[2], footprint: [hi[0] - lo[0], hi[1] - lo[1]], side: sideOf(down), current: down === cur });
  }
  const round = (v, p) => Math.round(v * p) / p;
  all.sort((a, b) => round(a.support, 1) - round(b.support, 1) || round(a.height, 100) - round(b.height, 100)
    || round(a.footprint[0] * a.footprint[1], 1) - round(b.footprint[0] * b.footprint[1], 1) || (b.current - a.current));
  const ways = all.slice(0, max);
  if (!ways.some((w) => w.current)) ways[ways.length - 1] = all.find((w) => w.current);
  const bed = Math.max(...all.map((w) => w.onBed), 0);
  for (const w of all) w.large = w.onBed > 0 && w.onBed >= bed * 0.99;
  return { ways, decimated: k > 1, sampled: Math.ceil(nt / k), total: nt };
}

export async function layAll(items, { all = false, angle = 45, max = 8, maxTris = 200000, progress = null, stopped = () => false, pause = () => new Promise((r) => setTimeout(r, 0)) } = {}) {
  const out = [];
  let since = Date.now();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    progress?.(i, items.length, it.name);
    await pause();
    if (stopped()) return null;
    if (it.mesh.indices.length / 3 > maxTris) { out.push({ key: it.key, name: it.name, ways: [], best: null, kept: false, tooLarge: true }); continue; }
    const current = it.current || DRAWN_DOWN, run = laySteps(it.mesh, { angle: it.angle ?? angle, max, current, maxTris });
    let step = run.next();
    while (!step.done) {
      if (Date.now() - since > 40) { await pause(); since = Date.now(); if (stopped()) return null; }
      step = run.next();
    }
    const ways = step.value.ways, kept = !!it.picked && !all, best = kept ? current : ways[0].down;
    out.push({ key: it.key, name: it.name, ways, best: [...best], kept, tooLarge: false });
  }
  return out;
}

/** The way among `ways` that points like `down` (within 1°), or null. */
export const wayOf = (ways, down) => { const l = Math.hypot(...down) || 1; return ways.find((w) => dot(w.down, down) / l >= SAME) || null; };

/** The printer mesh (Z up, mm) of the check, standing as `down` says (null: as drawn, where the part is), and the way back to
 *  the view's axes for a point (toView) and a direction (dirView). */
export function placeForCheck(S, down) {
  const R = down ? downRot(down) : [1, 0, 0, 0, 0, -1, 0, 1, 0], n = S.length / 3, pos = new Float64Array(S.length);
  const lo = [Infinity, Infinity, Infinity];
  for (let i = 0; i < n; i++) {
    const x = S[i * 3], y = S[i * 3 + 1], w = S[i * 3 + 2];
    for (let k = 0; k < 3; k++) { const v = R[k * 3] * x + R[k * 3 + 1] * y + R[k * 3 + 2] * w; pos[i * 3 + k] = v; if (v < lo[k]) lo[k] = v; }
  }
  const move = down ? lo : [0, 0, 0];
  if (down) for (let i = 0; i < pos.length; i++) pos[i] -= move[i % 3];
  const dirView = (d) => [0, 1, 2].map((k) => R[k] * d[0] + R[3 + k] * d[1] + R[6 + k] * d[2]);
  return { pos, dirView, toView: (p) => dirView([p[0] + move[0], p[1] + move[1], p[2] + move[2]]) };
}

/** The part's mesh turned so that `down` faces the bed, still in the part's axes (Y up), lowest point at Y 0: the files of the check. */
export function turnedForFile(mesh, down, lowOf = null) {   // lowOf (MW.1603): the mesh whose lowest point goes to the bed, when the file leaves some of `mesh` out
  const R = downRot(down), P = mesh.positions, out = new (P.constructor)(P.length);
  let low = Infinity;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], w = P[i + 2];
    const X = R[0] * x + R[1] * y + R[2] * w, Y = R[3] * x + R[4] * y + R[5] * w, Z = R[6] * x + R[7] * y + R[8] * w;   // print axes, Z up
    out[i] = X; out[i + 1] = Z; out[i + 2] = -Y;
    if (Z < low) low = Z;
  }
  if (lowOf) { low = Infinity; const Q = lowOf.positions; for (let i = 0; i < Q.length; i += 3) { const Z = R[6] * Q[i] + R[7] * Q[i + 1] + R[8] * Q[i + 2]; if (Z < low) low = Z; } }
  for (let i = 1; i < out.length; i += 3) out[i] -= low;
  return { ...mesh, positions: out };
}
