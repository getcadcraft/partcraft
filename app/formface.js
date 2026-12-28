/* SPDX-License-Identifier: Apache-2.0 */
/**
 * formface.js — MW.1730: a form sheet that starts in the shape of one curved face and follows it (default mesh kernel). DOM-free.
 *
 * The face's own triangles are flattened (its outline on a rectangle, polygon or circle, the inside points by mean value
 * weights), so a face bent past half a turn does not fold. The cage is laid out flat in that picture, carried back onto the
 * face, then fitted: the smooth surface's samples onto the face (the face's exact surface where it has one) and its rim onto the
 * loop. Corner points are held on the loop; the other points lie where the fit puts them.
 *
 * `follow: 'face'`: the step keeps the fitted start cage (`start`) and a mark of the face it was fitted to (`sig`). A rebuild
 * with another face fits the start again and carries the sculpt (cage − start) in each point's own frame.
 */
import * as V from './vec.js';
import * as FM from './form.js';
import { closestOnSurface } from './surfaces.js';
import { meshTarget } from './form-pull.js';

// The fill functions used here. formfill.js imports this file, so it hands them over: an import back would be a cycle, and the
// exact kernel's blob modules (exact-client.js) need the module graph to be a tree.
let FF = null;
export function bindFill(api) { FF = api; }

export const TOL = 0.05;   // mm: the largest distance the automatic density aims for
const at3 = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
const level = (cage) => (cage.faces.length <= 60 ? 3 : cage.faces.length <= 500 ? 2 : 1);

/** Is face fi of the body bent (more than half a degree between the normals of its triangles)? */
export function isCurved(B, fi) {
  if (B.faces?.[fi]?.type === 'plane') return false;
  const m = B.mesh, triFace = B.triFace || m.triFace, P = m.positions, I = m.indices;
  const ns = [];
  let sum = [0, 0, 0];
  for (let t = 0; t < I.length / 3; t++) {
    if (triFace[t] !== fi) continue;
    const a = at3(P, I[t * 3]), n = V.cross(V.sub(at3(P, I[t * 3 + 1]), a), V.sub(at3(P, I[t * 3 + 2]), a));
    const l = V.len(n);
    if (l > 1e-9) { ns.push(V.mul(n, 1 / l)); sum = V.add(sum, n); }
  }
  if (!ns.length) return false;
  if (V.len(sum) < 1e-9) return true;
  const mean = V.norm(sum);
  return ns.some((n) => V.dot(n, mean) < Math.cos(0.5 * Math.PI / 180));
}

/** The closest point of the face to p → { p, n, d }: its exact surface where the face names one, else its triangles. */
export function faceTarget(B, fi, triangles) {
  const rec = B.faces[fi];
  const tri = meshTarget([{ positions: triangles.P, indices: triangles.I }]);
  let exact = null;
  if (rec.type === 'cylinder' && rec.axis) {
    const o = rec.axis.o, d = V.norm(rec.axis.d), r = rec.r;
    exact = (p) => {
      const q = V.sub(p, o), h = V.dot(q, d), w = V.sub(q, V.mul(d, h)), l = V.len(w);
      const n = l > 1e-12 ? V.mul(w, 1 / l) : [1, 0, 0];
      return { p: V.add(V.add(o, V.mul(d, h)), V.mul(n, r)), n, d: Math.abs(l - r) };
    };
  } else if (rec.surf && ['sphere', 'cone', 'torus'].includes(rec.surf.type)) exact = (p) => closestOnSurface(rec.surf, p);
  // a face named for a surface its points do not lie on (a face moved since) is taken as drawn
  if (exact) for (let i = 0; i < triangles.P.length; i += 3) if (exact(at3(triangles.P, i / 3)).d > 0.02) { exact = null; break; }
  const near = exact ? (p) => exact(p) : (p) => tri(p);
  near.distance = (p) => (exact ? exact(p).d : tri(p).d);
  return near;
}

/** The face of a found loop as its own small mesh: { pts (number[][]), tris ([a,b,c]), P (Float64Array), I, edge: Map(point → share) }. */
function faceMesh(found) {
  const { body, loop, ids, taken } = found;
  const map = new Map(), pts = [], tris = [];
  const local = (v) => { let k = map.get(v); if (k === undefined) { k = pts.length; pts.push(body.P[v]); map.set(v, k); } return k; };
  for (const i of taken) tris.push(body.tris[i].map(local));
  const edge = new Map(ids.map((v, i) => [local(v), loop.cum[i] / loop.cum[loop.pts.length]]));
  return { pts, tris, edge, P: Float64Array.from(pts.flat()), I: Uint32Array.from(tris.flat()) };
}

/** The flat picture of the outline: share of the loop → [x, y]. */
function outline2d(loop) {
  const n = loop.sides, len = loop.len, R = len / (2 * Math.PI);
  const ring = (s) => [R * Math.cos(2 * Math.PI * s), R * Math.sin(2 * Math.PI * s)];
  if (loop.smooth) return ring;
  const starts = loop.starts, span = (i) => (((i + 1 < n ? starts[i + 1] : 1 + starts[0]) - starts[i]) + 1) % 1 || 1;
  let corners = starts.map(ring);
  if (n === 4) {
    const w = (span(0) + span(2)) / 2 * len, h = (span(1) + span(3)) / 2 * len;
    corners = [[0, 0], [w, 0], [w, h], [0, h]];
  }
  return (s) => {
    let u = ((s - starts[0]) % 1 + 1) % 1, i = 0;
    if (u > 1 - 1e-9) u = 0;
    while (i < n - 1 && u >= starts[i + 1] - starts[0] - 1e-9) i++;
    const f = Math.max(0, Math.min(1, (u - (starts[i] - starts[0])) / span(i)));
    const a = corners[i], b = corners[(i + 1) % n];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
}

/** The face's points in the flat picture: outline points by their share, the rest by mean value weights (no folds). */
function flatten(mesh, to2d) {
  const n = mesh.pts.length, uv = Array.from({ length: n }, () => [0, 0]);
  const w = Array.from({ length: n }, () => new Map());
  for (const [v, s] of mesh.edge) uv[v] = to2d(s);
  for (const t of mesh.tris) for (let k = 0; k < 3; k++) {
    const v = t[k], a = t[(k + 1) % 3], b = t[(k + 2) % 3];
    if (mesh.edge.has(v)) continue;
    const x = V.sub(mesh.pts[a], mesh.pts[v]), y = V.sub(mesh.pts[b], mesh.pts[v]), la = V.len(x), lb = V.len(y);
    if (!(la > 0 && lb > 0)) continue;
    const half = Math.tan(Math.atan2(V.len(V.cross(x, y)), V.dot(x, y)) / 2);
    w[v].set(a, (w[v].get(a) || 0) + half / la);
    w[v].set(b, (w[v].get(b) || 0) + half / lb);
  }
  const free = [];
  let size = 0;
  for (const p of uv) size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]));
  for (let v = 0; v < n; v++) if (!mesh.edge.has(v) && w[v].size) free.push(v);
  for (let it = 0; it < 5000; it++) {
    let worst = 0;
    for (const v of free) {
      let x = 0, y = 0, s = 0;
      for (const [q, k] of w[v]) { x += uv[q][0] * k; y += uv[q][1] * k; s += k; }
      const nx = uv[v][0] + 1.7 * (x / s - uv[v][0]), ny = uv[v][1] + 1.7 * (y / s - uv[v][1]);
      worst = Math.max(worst, Math.abs(nx - uv[v][0]), Math.abs(ny - uv[v][1]));
      uv[v] = [nx, ny];
    }
    if (worst < size * 1e-7) break;
  }
  return uv;
}

/** A point of the flat picture carried back onto the face. */
function lift(mesh, uv, q) {
  let best = -Infinity, hit = null;
  for (const t of mesh.tris) {
    const [a, b, c] = t.map((v) => uv[v]);
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-10) continue;
    const u = ((q[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (q[1] - a[1])) / det;
    const v = ((b[0] - a[0]) * (q[1] - a[1]) - (q[0] - a[0]) * (b[1] - a[1])) / det;
    const inside = Math.min(u, v, 1 - u - v);
    if (inside > best) { best = inside; hit = { t, u, v }; if (inside >= -1e-9) break; }
  }
  if (!hit) return [...mesh.pts[0]];
  const u = Math.max(0, Math.min(1, hit.u)), v = Math.max(0, Math.min(1 - u, hit.v));
  const [a, b, c] = hit.t.map((k) => mesh.pts[k]);
  return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v);
}

/** The cage's points (any layout with a held border) laid on the face through the flat picture. */
function initial(cage, hold, mesh, uv, to2d) {
  const flat = cage.verts.map(() => [0, 0, 0]);
  for (const [v, s] of hold) flat[v] = [...to2d(s), 0];
  const spread = FF.flatFill(flat, cage.faces, new Set(hold.map((h) => h[0])));
  return spread.map((p) => lift(mesh, uv, p));
}

/** What the smooth surface's points are made of: for each sample, [[cage point, weight]] (the refinement is linear). */
function samples(cage) {
  const n = cage.verts.length, lv = Math.min(2, level(cage));   // fitting needs fewer samples than the drawing
  let rows = null, I = null;
  for (let j = 0; j < n; j += 3) {
    const probe = { ...cage, verts: cage.verts.map((_, v) => (v >= j && v < j + 3 ? [v === j ? 1 : 0, v === j + 1 ? 1 : 0, v === j + 2 ? 1 : 0] : [0, 0, 0])) };
    const lm = FM.limitMesh(probe, lv);
    if (!rows) { rows = Array.from({ length: lm.positions.length / 3 }, () => []); I = lm.indices; }
    for (let i = 0; i < rows.length; i++) for (let k = 0; k < 3 && j + k < n; k++) { const x = lm.positions[i * 3 + k]; if (Math.abs(x) > 1e-7) rows[i].push([j + k, x]); }
  }
  return { rows, I, m: 2 ** lv };
}

/** The rim samples in order round the loop, each with its share of the loop: Map(sample → share). */
function rimShares({ rows, I, m }, hold) {
  const dir = new Set(), key = (a, b) => a * 4194304 + b, next = new Map();
  for (let k = 0; k < I.length; k += 3) for (let j = 0; j < 3; j++) dir.add(key(I[k + j], I[k + (j + 1) % 3]));
  for (let k = 0; k < I.length; k += 3) for (let j = 0; j < 3; j++) { const a = I[k + j], b = I[k + (j + 1) % 3]; if (!dir.has(key(b, a))) next.set(a, b); }
  const cycle = [];
  for (let v = next.keys().next().value; v !== undefined && cycle.length < next.size; v = next.get(v)) cycle.push(v);
  const order = [...hold].sort((a, b) => a[1] - b[1]);
  const out = new Map();
  if (cycle.length !== order.length * m) return out;
  let start = 0, best = -1;
  cycle.forEach((v, i) => { const w = rows[v].find(([c]) => c === order[0][0])?.[1] ?? 0; if (w > best) { best = w; start = i; } });
  order.forEach(([, s], j) => {
    const s2 = j + 1 < order.length ? order[j + 1][1] : 1 + order[0][1];
    for (let f = 0; f < m; f++) out.set(cycle[(start + j * m + f) % cycle.length], (s + (s2 - s) * f / m) % 1);
  });
  return out;
}

/** Solve the symmetric positive system A x = b in place (Cholesky). */
function solve(A, b, n) {
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k];
      A[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j * n + j];
    }
  }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; }
  return b;
}

/** Fit: samples onto the face, rim samples onto the loop; corner points held. → the fitted points. */
function fit(cage, hold, loop, verts, target, rounds = 24) {
  const S = samples(cage), rim = rimShares(S, hold);
  const corners = new Set(cage.corners || []);
  const out = verts.map((p) => [...p]);
  for (const [v, s] of hold) if (corners.has(v)) out[v] = FF.pointAt(loop, s);
  const col = new Int32Array(out.length).fill(-1);
  let nf = 0;
  for (let v = 0; v < out.length; v++) if (!corners.has(v)) col[v] = nf++;
  if (!nf) return out;
  const n = nf * 3;
  const pos = (row) => { let x = 0, y = 0, z = 0; for (const [c, w] of row) { x += out[c][0] * w; y += out[c][1] * w; z += out[c][2] * w; } return [x, y, z]; };
  const first = S.rows.map((row, i) => (rim.has(i) ? null : target(pos(row)).p));
  let weight = null;
  for (let it = 0; it < rounds; it++) {
    const A = new Float64Array(n * n), b = new Float64Array(n);
    const dist = new Float64Array(S.rows.length);
    let worst = 0;
    const now = S.rows.map(pos);
    S.rows.forEach((row, i) => {
      const s = rim.get(i), isRim = s !== undefined;
      const hit = isRim ? { p: FF.pointAt(loop, s), n: null } : target(now[i]);
      dist[i] = V.len(V.sub(now[i], hit.p));
      worst = Math.max(worst, dist[i]);
      const W = weight ? weight[i] : 1;
      // M: how much a miss counts in each direction; rhs: what the sample should be, the fixed points taken off
      const M = [0, 1, 2].map((a) => [0, 1, 2].map((c) => W * (isRim ? (a === c ? 1 : 0) : hit.n[a] * hit.n[c] + (a === c ? 0.01 : 0))));
      const want = [0, 1, 2].map((a) => (isRim ? M[a][a] * hit.p[a] : W * (hit.n[a] * V.dot(hit.n, hit.p) + 0.01 * first[i][a])));
      for (const [c, w] of row) if (col[c] < 0) for (let a = 0; a < 3; a++) for (let d = 0; d < 3; d++) want[a] -= M[a][d] * w * out[c][d];
      for (const [c, w] of row) {
        const p = col[c];
        if (p < 0) continue;
        for (let a = 0; a < 3; a++) b[p * 3 + a] += w * want[a];
        for (const [c2, w2] of row) {
          const q = col[c2];
          if (q < 0 || q > p) continue;
          for (let a = 0; a < 3; a++) for (let d = 0; d < 3; d++) A[(p * 3 + a) * n + q * 3 + d] += w * w2 * M[a][d];
        }
      }
    });
    // damping toward where the points are now
    for (let v = 0; v < out.length; v++) if (col[v] >= 0) for (let a = 0; a < 3; a++) { const k = col[v] * 3 + a; A[k * n + k] += 1e-3; b[k] += 1e-3 * out[v][a]; }
    solve(A, b, n);
    let step = 0;
    for (let v = 0; v < out.length; v++) {
      if (col[v] < 0) continue;
      const p = [b[col[v] * 3], b[col[v] * 3 + 1], b[col[v] * 3 + 2]];
      step = Math.max(step, V.len(V.sub(p, out[v])));
      out[v] = p;
    }
    // later rounds weigh the far samples more, so the largest miss comes down
    if (it >= 6 && worst > 0) weight = Array.from(dist, (d, i) => Math.min(8, (weight ? weight[i] : 1) * 0.5 + 0.5 * (1 + 6 * (d / worst) ** 4)));
    if (step < 1e-3 && it > 8) break;
  }
  return out;
}

/** The largest distance of the finished sheet from the face, inside its rim (the rim itself lies on the body's edges). */
function leftOver(cage, hold, loop, target) {
  const S = FF.fillSurface(cage, hold, loop, null);
  let worst = 0;
  const rim = new Set(S.rim.map((r) => r.v));
  for (let i = 0; i < S.P.length / 3; i++) if (!rim.has(i)) worst = Math.max(worst, target.distance(at3(S.P, i)));
  return worst;
}

/** A short mark of the face a start cage was fitted to. */
export function sigOf(loop, hold, mesh) {
  const r = (x) => Math.round(x * 1000) / 1000;
  const c = mesh.pts.reduce((s, p) => V.add(s, p), [0, 0, 0]).map((x) => x / mesh.pts.length);
  const marks = [...hold].sort((a, b) => a[1] - b[1]).map(([, s]) => FF.pointAt(loop, s).map(r));
  return [r(loop.len), ...c.map(r), ...marks.flat()];
}
const same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 2e-3);

/** One fitted start on a face: { cage, hold, left, sig }. */
function startOn(B, fi, found, per) {
  const { loop } = found, built = FF.buildCage(loop, per, FF.MAX_PER_FACE);
  const mesh = faceMesh(found), to2d = outline2d(loop), uv = flatten(mesh, to2d);
  const target = faceTarget(B, fi, mesh);
  const verts = fit(built.cage, built.hold, loop, initial(built.cage, built.hold, mesh, uv, to2d), target);
  const cage = FM.readForm({ ...built.cage, verts });
  return { cage, hold: built.hold, left: leftOver(cage, built.hold, loop, target), sig: sigOf(loop, built.hold, mesh) };
}

/**
 * Points added until the sheet is within TOL of the face, or the most allowed. A four-sided loop first tries each direction on
 * its own, so a round face is made denser only the way it bends.
 */
function densest(B, fi, found) {
  const tryPer = (p) => ({ ...startOn(B, fi, found, p), per: p });
  const max = FF.MAX_PER_FACE;
  let best = tryPer([2, 2]);
  if (best.left <= TOL) return best;
  let dirs = [1, 1];
  if (found.loop.sides === 4) {
    const a = tryPer([4, 2]), b = tryPer([2, 4]);
    const ga = best.left - a.left, gb = best.left - b.left, top = Math.max(ga, gb);
    dirs = [ga > 0.25 * top ? 1 : 0, gb > 0.25 * top ? 1 : 0];
    for (const r of [a, b]) if (r.left < best.left) best = r;
  }
  let p = [...best.per];
  for (let step = 0; step < 6 && best.left > TOL; step++) {
    const k = Math.min(2.2, (best.left / TOL) ** 0.6);
    const q = p.map((x, d) => (dirs[d] ? Math.min(max, Math.max(x + 1, Math.round((x + 1) * k) - 1)) : x));
    if (found.loop.sides !== 4) q[1] = q[0];
    if (q.every((x, d) => x === p[d])) { if (dirs[0] && dirs[1]) break; dirs = [1, 1]; continue; }
    const r = tryPer(q);
    p = q;
    if (r.left > 0.95 * best.left && !(dirs[0] && dirs[1])) dirs = [1, 1];
    if (r.left < best.left) best = r;
  }
  return best;
}

/**
 * From edges on one curved face. per: cage points along the sides, or null to add points (both ways) until the sheet is
 * within TOL of the face or the most allowed is reached. → { found, props, per, left }.
 */
export function planFace(B, fi, { per = null, mode = 'replace' } = {}) {
  const { body, segs } = FF.segmentsOf(B, { face: fi });
  const ch = segs.length ? FF.chainSegments(segs) : { bad: null, loops: [] };
  if (ch.bad || ch.loops.length !== 1) throw new FF.FillRefused('formfill.err.one_border');
  void body;
  const found = FF.findLoop(B, { face: fi });
  const best = per ? { ...startOn(B, fi, found, per), per: [per[0], per[1] ?? per[0]] } : densest(B, fi, found);
  const at = B.faces[fi].at.map((x) => +x.toFixed(6));
  const { cage, hold, sig, left } = best, { loop } = found;
  const props = { on: { name: B.faces[fi].name, at }, cage, hold, sides: loop.sides, mode, want: { dir: loop.dir.map((x) => +x.toFixed(9)), key: loop.key }, level: null, follow: 'face', start: cage.verts.map((q) => [...q]), sig };
  return { found, props, per: best.per, left };
}

// ---------------------------------------------------------------- the sculpt

/** Each point's own frame on a cage: [normal, along its first edge, across]. */
function frames(cage, verts) {
  const N = verts.map(() => [0, 0, 0]), first = verts.map(() => null);
  for (const f of cage.faces) {
    const n = FF.newell(f.map((v) => verts[v])).n;
    f.forEach((v, i) => { N[v] = V.add(N[v], n); const w = f[(i + 1) % f.length]; if (first[v] === null || w < first[v]) first[v] = w; });
  }
  return verts.map((p, v) => {
    const n = V.len(N[v]) > 1e-12 ? V.norm(N[v]) : [0, 0, 1];
    let x = first[v] === null ? [1, 0, 0] : V.sub(verts[first[v]], p);
    x = V.sub(x, V.mul(n, V.dot(x, n)));
    x = V.len(x) > 1e-9 ? V.norm(x) : [1, 0, 0];
    return [n, x, V.cross(n, x)];
  });
}

/** `verts` moved from the old start to the new one: each point's offset kept in its own frame. */
export function carrySculpt(cage, verts, start, next) {
  const from = frames(cage, start), to = frames(cage, next);
  return verts.map((p, v) => {
    const d = V.sub(p, start[v]), c = from[v].map((a) => V.dot(d, a));
    return [0, 1, 2].map((k) => next[v][k] + to[v][0][k] * c[0] + to[v][1][k] * c[1] + to[v][2][k] * c[2]);
  });
}

/** A rebuild: the cage, start and mark for the face as it is now (the stored ones when the face has not changed). */
export function refitFace(B, fi, found, cage, hold, start, sig) {
  const { loop } = found, mesh = faceMesh(found), target = faceTarget(B, fi, mesh);
  const now = sigOf(loop, hold, mesh);
  if (same(now, sig)) return { cage, start, sig, left: null };
  const to2d = outline2d(loop), uv = flatten(mesh, to2d);
  const next = fit(cage, hold, loop, initial(cage, hold, mesh, uv, to2d), target);
  const moved = carrySculpt(cage, cage.verts, start, next);
  return { cage: { ...cage, verts: moved }, start: next, sig: now, left: leftOver({ ...cage, verts: next }, hold, loop, target) };
}

/** After an edit that changed the cage's layout: a start for the new points, from the old cage's sculpt nearby. */
export function carryStart(oldCage, start, next) {
  const key = (p) => p.map((x) => x.toFixed(6)).join(' ');
  const known = new Map(oldCage.verts.map((p, v) => [key(p), V.sub(p, start[v])]));
  const off = next.verts.map((p) => known.get(key(p)) || null);
  const adj = next.verts.map(() => new Set());
  for (const f of next.faces) f.forEach((a, i) => { const b = f[(i + 1) % f.length]; adj[a].add(b); adj[b].add(a); });
  for (let pass = 0; pass < next.verts.length && off.some((x) => !x); pass++) {
    const add = [];
    off.forEach((x, v) => {
      if (x) return;
      const near = [...adj[v]].map((w) => off[w]).filter(Boolean);
      if (near.length) add.push([v, near.reduce((s, d) => V.add(s, d), [0, 0, 0]).map((c) => c / near.length)]);
    });
    if (!add.length) break;
    for (const [v, d] of add) off[v] = d;
  }
  return next.verts.map((p, v) => (off[v] ? V.sub(p, off[v]) : [...p]));
}
