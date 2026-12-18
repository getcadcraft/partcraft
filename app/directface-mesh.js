/* SPDX-License-Identifier: Apache-2.0 */
/**
 * directface-mesh.js — 0.15 ORS4.27: Offset face and Merge faces on the mesh kernel (DOM-free).
 *
 * Offset face: each picked flat face's plane moves along the face's own outward normal. A corner of a moved face is solved from
 * the planes that meet there: the picked faces' planes moved by the distance, every other face's plane where it was. The smallest
 * shift that satisfies them is taken (so a point along an edge stays beside where it was), and when no shift satisfies them all the
 * step is refused. A curved neighbor is carried along only when all of it runs straight along the offset (the wall of a hole drilled
 * square to the face); any other curved neighbor is refused. The body is then warped with the same fold, self-cut and solid checks
 * as Scale face and Move face. Walls keep their surfaces; the moved faces' planes are shifted.
 *
 * Merge faces: nothing about the solid changes. The surface records under the faces of one group (on one surface — a plane,
 * cylinder, cone, sphere or torus —, facing the same way, joined by edges) take one name and a common `join` tag, so meshfaces.js reads their triangles as one face and draws no
 * edge between them. The names that went are kept on the face (`was`), so a later step that points at one finds the merged face.
 *
 * Results: { body, info: { offsetFace: … } } and { info: { mergedFaces: { groups, faces, into, gone } } }.
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import { warpFace, cutsItself, surfTables, putSurfs, widen } from './scaleface-mesh.js';
import { touches, follow } from './moveface-mesh.js';
import { offsetfaceProblem } from './directface.js';
import { t } from './i18n.js';

/** Unit normal of a triangle and whether it can be trusted (a needle's normal means nothing). */
function triNormal(P, I, ti) {
  const at = (k) => { const i = I[ti * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; };
  const a = at(0), b = at(1), c = at(2), cr = V.cross(V.sub(b, a), V.sub(c, a)), l = V.len(cr);
  const long = Math.max(V.len(V.sub(b, a)), V.len(V.sub(c, b)), V.len(V.sub(a, c)));
  return { a, b, c, area: l / 2, n: l > 0 ? V.mul(cr, 1 / l) : [0, 0, 0], good: l > 1e-4 * long * long };
}

/** Area, centre of area and outward normal of every face; a plane's normal is taken from its surface record where they agree
 *  (64-bit, from the sketch) rather than from the 32-bit points. */
function measure(B) {
  const P = B.mesh.positions, I = B.mesh.indices;
  const out = B.faces.map(() => ({ nn: [0, 0, 0], area: 0, cen: [0, 0, 0], n: [0, 0, 0] }));
  for (let ti = 0; ti < I.length / 3; ti++) {
    const j = B.triFace[ti];
    if (j < 0) continue;
    const r = triNormal(P, I, ti), m = out[j];
    m.nn = V.add(m.nn, V.mul(r.n, r.area)); m.area += r.area;
    m.cen = V.add(m.cen, V.mul(V.add(V.add(r.a, r.b), r.c), r.area / 3));
  }
  out.forEach((m, j) => {
    if (!(m.area > 0)) return;
    m.cen = V.mul(m.cen, 1 / m.area);
    m.n = V.norm(m.nn);
    const exact = B.faces[j].type === 'plane' && B.faces[j].n;
    if (exact && V.dot(V.norm(exact), m.n) > 1 - 1e-6) m.n = V.norm(exact);
  });
  return out;
}

/** The smallest shift d with n·d = r for every constraint [n (unit), r, …] → { d } or { bad: the constraint that cannot be met }. */
export function solveCorner(cons, tol) {
  const q = [];
  let d = [0, 0, 0];
  for (const c of cons) {
    const [n, r] = c;
    let p = n;
    for (const u of q) p = V.sub(p, V.mul(u, V.dot(p, u)));
    const l = V.len(p);
    if (q.length < 3 && l > 1e-5) {   // a new direction: move along it until this plane is met (the ones before stay met)
      const u = V.mul(p, 1 / l);
      d = V.add(d, V.mul(u, (r - V.dot(n, d)) / V.dot(n, u)));
      q.push(u);
    }
  }
  for (const c of cons) if (Math.abs(V.dot(c[0], d) - c[1]) > tol) return { bad: c };
  return { d };
}

const fkey = (p) => `${Math.fround(p[0])},${Math.fround(p[1])},${Math.fround(p[2])}`;   // as warpFace keys the moved points
/** Points part way along a wall that runs straight along the offset (an opened STEP part's walls carry many) are slid along that
 *  wall, so the moved face never runs into them: between the face and the nearest point that has to stay, their heights are shrunk
 *  or stretched evenly. They stay on the same surfaces, so the shape is what moving the face alone would give. Point → shift. */
function slides(B, M, picked, onFace, dist, tol) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, side = Math.sign(dist);
  const facesAt = new Map(), vertsOf = B.faces.map(() => new Set()), normals = B.faces.map(() => []);
  for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti];
    for (let k = 0; k < 3; k++) {
      const i = I[ti * 3 + k];
      if (!facesAt.has(i)) facesAt.set(i, new Set());
      facesAt.get(i).add(j);
      if (j >= 0) vertsOf[j].add(i);
    }
    if (j >= 0 && B.faces[j].type !== 'plane') { const r = triNormal(P, I, ti); if (r.good) normals[j].push(r.n); }
  }
  const along = (j, n) => {
    const fc = B.faces[j];
    if (fc.type === 'plane') return Math.abs(V.dot(M[j].n, n)) < 1e-6;
    if (fc.type === 'cylinder') return Math.abs(V.dot(V.norm(fc.axis.d), n)) > 1 - 1e-9;
    return normals[j].every((tn) => Math.abs(V.dot(tn, n)) <= 1e-4);
  };
  const out = new Map();
  for (const [p] of picked) {
    const n = M[p].n, walls = new Set(), queue = [p];
    while (queue.length) for (const i of vertsOf[queue.pop()]) for (const j of facesAt.get(i)) if (j >= 0 && !walls.has(j) && !picked.has(j) && along(j, n)) { walls.add(j); queue.push(j); }
    const free = [], height = (i) => V.dot(V.sub([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], M[p].cen), n);
    let limit = Infinity;   // how far from the face, the way it moves, the first point that stays
    for (const i of new Set([...walls].flatMap((j) => [...vertsOf[j]]))) {
      if (onFace.has(i)) continue;
      const h = side * height(i);
      if (!(h > tol)) continue;
      if ([...facesAt.get(i)].every((j) => walls.has(j))) free.push([i, h]); else limit = Math.min(limit, h);
    }
    if (!(limit < Infinity) || limit <= Math.abs(dist) + tol) continue;   // nothing beyond, or something stands in the way (refused below)
    for (const [i, h] of free) if (h < limit) out.set(i, V.add(out.get(i) || [0, 0, 0], V.mul(n, dist * (limit - h) / limit)));
  }
  return out;
}

/** The faces that have a triangle which the move turns over or flattens (the test warpFace refuses by). */
function overturned(B, newP, moved) {
  const P = B.mesh.positions, I = B.mesh.indices, out = new Set();
  const cross = (Q, ti) => { const at = (k) => { const i = I[ti * 3 + k] * 3; return [Q[i], Q[i + 1], Q[i + 2]]; }; const a = at(0); return V.cross(V.sub(at(1), a), V.sub(at(2), a)); };
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (!moved.has(I[ti * 3]) && !moved.has(I[ti * 3 + 1]) && !moved.has(I[ti * 3 + 2])) continue;
    const a = cross(P, ti), b = cross(newP, ti), la = V.len(a), lb = V.len(b);
    if (la > 1e-12 && (lb < 1e-9 * la || V.dot(a, b) < 0)) out.add(B.triFace[ti]);
  }
  return out;
}

/** Do two segments in a plane cross each other between their ends? */
function crosses(a, b, c, d) {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** A long thin triangle of a flat face can turn over although the face's outline is still sound. Those faces (`bad`) are cut into
 *  triangles afresh from their moved outlines: an edge that would reverse, or an outline that would cross itself, is a real fold.
 *  → the same facts warpFace gives, with the new triangle list. */
function retriangulate(ctx, B, M, newP, moved, bad, { fail, name }) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, gm = B.gm, folds = () => fail(t('offsetface.err.folds', { face: name }));
  const runOf = new Uint32Array(nt);
  for (let r = 0; r + 1 < gm.runIndex.length; r++) for (let ti = gm.runIndex[r] / 3; ti < gm.runIndex[r + 1] / 3; ti++) runOf[ti] = gm.runOriginalID[r];
  const hasFid = gm.faceID && gm.faceID.length === nt;
  const tris = [];   // [a, b, c, run, faceID]
  const halves = new Map();   // face → Map(directed edge "u:v" → [u, v, ti])
  for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti];
    if (!bad.has(j)) { tris.push([I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2], runOf[ti], hasFid ? gm.faceID[ti] : 0]); continue; }
    if (!halves.has(j)) halves.set(j, new Map());
    for (let k = 0; k < 3; k++) { const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3]; halves.get(j).set(u + ':' + v, [u, v, ti]); }
  }
  for (const [j, map] of halves) {
    if (j < 0 || B.faces[j].type !== 'plane') folds();
    const next = new Map();
    let first = 0;
    for (const [u, v, ti] of map.values()) {
      if (map.has(v + ':' + u)) continue;   // inside the face
      if (next.has(u)) folds();   // the outline touches itself
      next.set(u, v); first = ti;
    }
    const n = M[j].n, x = V.norm(V.cross(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = V.cross(n, x);
    const flat = (Q, i) => { const p = [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]]; return [V.dot(p, x), V.dot(p, y)]; };
    const loops = [], order = [], done = new Set();
    for (const start of next.keys()) {
      if (done.has(start)) continue;
      const ids = [];
      for (let i = start; !done.has(i); i = next.get(i)) { if (!next.has(i)) folds(); done.add(i); ids.push(i); }
      const was = ids.map((i) => flat(P, i)), now = ids.map((i) => flat(newP, i));
      const area = (q) => q.reduce((s, a, k) => { const b = q[(k + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
      for (let k = 0; k < ids.length; k++) {
        const m = (k + 1) % ids.length;
        if ((was[m][0] - was[k][0]) * (now[m][0] - now[k][0]) + (was[m][1] - was[k][1]) * (now[m][1] - now[k][1]) < 0) folds();
      }
      if (area(was) * area(now) <= 0) folds();
      loops.push(now); order.push(...ids);
    }
    const sides = loops.flatMap((q) => q.map((a, k) => [a, q[(k + 1) % q.length]]));
    if (sides.length <= 4000) for (let a = 0; a < sides.length; a++) for (let b = a + 1; b < sides.length; b++) if (crosses(...sides[a], ...sides[b])) folds();
    // a face is one piece: one outer outline (turning left) with every inner one inside it, none inside another
    const turn = loops.map((q) => q.reduce((s, a, k) => { const b = q[(k + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0));
    const inside = ([px, py], q) => q.reduce((odd, a, k) => { const b = q[(k + 1) % q.length]; return (a[1] > py) !== (b[1] > py) && px < a[0] + (py - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) ? !odd : odd; }, false);
    const outer = loops.filter((_, k) => turn[k] > 0);
    if (outer.length !== 1) folds();
    loops.forEach((q, k) => { if (turn[k] < 0 && (!inside(q[0], outer[0]) || loops.some((h, m) => m !== k && turn[m] < 0 && inside(q[0], h)))) folds(); });
    let made;
    try { made = ctx.M.triangulate(loops); } catch { folds(); }
    const fid = hasFid ? gm.faceID[first] : 0;
    for (const [a, b, c] of made) tris.push([order[a], order[b], order[c], runOf[first], fid]);
  }
  tris.sort((a, b) => a[3] - b[3]);
  const triVerts = new Uint32Array(tris.length * 3), faceID = new Uint32Array(tris.length), movedTri = new Uint8Array(tris.length);
  const runIndex = [], runOriginalID = [];
  tris.forEach(([a, b, c, run, fid], k) => {
    triVerts.set([a, b, c], k * 3); faceID[k] = fid;
    if (moved.has(a) || moved.has(b) || moved.has(c)) movedTri[k] = 1;
    if (!runOriginalID.length || runOriginalID[runOriginalID.length - 1] !== run) { runIndex.push(k * 3); runOriginalID.push(run); }
  });
  runIndex.push(tris.length * 3);
  const cut = cutsItself(newP, triVerts, movedTri);
  if (cut) fail(t('offsetface.err.cuts', { face: name }));
  const before = ctx.body.volume();
  let body;
  try {
    body = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(newP), triVerts, runIndex: Uint32Array.from(runIndex), runOriginalID: Uint32Array.from(runOriginalID), ...(hasFid ? { faceID } : {}) })));
  } catch { fail(t('offsetface.err.not_solid')); }
  if (body.status() !== 'NoError' || body.isEmpty() || !(body.volume() > 0)) fail(t('offsetface.err.not_solid'));
  return { movedTri, indices: triVerts, cut, body, before };
}

/** The surface records lying under a flat face: of its name, and containing its centre. */
function recordsOf(ctx, byName, name, m, tol) {
  return (byName.get(name) || []).filter(({ oid, k }) => {
    const s = ctx.toolSurfs.get(oid)[k];
    return s.type === 'plane' && Math.abs(V.dot(s.n, m.n)) > 1 - 1e-6 && Math.abs(V.dot(V.sub(m.cen, s.o), s.n)) <= tol * 20;
  });
}

/** The round surfaces Merge faces knows. */
const ROUND = new Set(['cylinder', 'cone', 'sphere', 'torus']);

/** A round face's exact surface as one plain record (from a face record of meshfaces.js, or a tool's surface record). */
export function surfOfFace(f) {
  if (f.type === 'cylinder') return { type: 'cylinder', o: f.axis.o, d: f.axis.d, r: f.r };
  const s = f.surf || f;
  if (f.type === 'cone') return { type: 'cone', o: s.o || s.axis.o, d: s.d || s.axis.d, k: s.k };
  if (f.type === 'sphere') return { type: 'sphere', c: s.c, r: s.r };
  if (f.type === 'torus') return { type: 'torus', c: s.c || s.axis.o, d: s.d || s.axis.d, R: s.R, r: s.r };
  return null;
}

/**
 * Do two records (surfOfFace) describe one surface? tol: a length in model units (the file's own where it says one); size: how
 * far the faces reach, which turns tol into an angle for the axes. A cylinder's axis and a torus's may run either way; its origin
 * may sit anywhere along the axis. A cone opens one way from one apex, so both must agree.
 */
export function sameSurface(a, b, tol, size) {
  if (!a || !b || a.type !== b.type) return false;
  const close = (x, y) => Math.abs(x - y) <= tol;
  const parallel = (u, v) => V.len(V.cross(V.norm(u), V.norm(v))) * size <= tol;
  if (a.type === 'cylinder') {
    const w = V.sub(b.o, a.o), d = V.norm(a.d);
    return close(a.r, b.r) && parallel(a.d, b.d) && V.len(V.sub(w, V.mul(d, V.dot(w, d)))) <= tol;
  }
  if (a.type === 'cone') return V.len(V.sub(b.o, a.o)) <= tol && parallel(a.d, b.d) && V.dot(a.d, b.d) > 0 && Math.abs(Math.atan(a.k) - Math.atan(b.k)) * size <= tol;
  if (a.type === 'sphere') return V.len(V.sub(b.c, a.c)) <= tol && close(a.r, b.r);
  if (a.type === 'torus') return V.len(V.sub(b.c, a.c)) <= tol && parallel(a.d, b.d) && close(a.R, b.R) && close(a.r, b.r);
  return false;
}

/** Which way a round face looks: + away from its axis or centre (a boss), − toward it (a hole). Summed over its triangles. */
function facing(B, s, j, tris) {
  const P = B.mesh.positions, I = B.mesh.indices;
  let sum = 0;
  for (const ti of tris[j]) {
    const r = triNormal(P, I, ti), mid = V.mul(V.add(V.add(r.a, r.b), r.c), 1 / 3);
    let out;
    if (s.type === 'sphere') out = V.sub(mid, s.c);
    else {
      const d = V.norm(s.d), w = V.sub(mid, s.o || s.c), h = V.dot(w, d), radial = V.sub(w, V.mul(d, h));
      if (s.type === 'cylinder') out = radial;
      else if (s.type === 'cone') out = V.sub(V.norm(radial), V.mul(d, s.k));
      else out = V.sub(w, V.mul(V.norm(radial), s.R));
    }
    sum += r.area * V.dot(r.n, V.norm(out));
  }
  return Math.sign(sum);
}

function offsetStep(f, ctx, { fail, bodyFaces }) {
  const prob = offsetfaceProblem(f);
  if (prob) fail(t(prob));
  if (!ctx.body) fail(t('offsetface.err.no_body'));
  if (!f.faces?.length) fail(t('offsetface.err.pick'));
  const B = bodyFaces(ctx), Pp = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, M = measure(B);
  const picked = new Map();   // face index → its name as picked
  for (const ref of f.faces) {
    const j = findFace(B.faces, ref);
    if (j < 0 || !(M[j].area > 0)) fail(t('offsetface.err.face_gone', { face: ref.name }));
    if (B.faces[j].type !== 'plane') fail(t('offsetface.err.not_flat', { face: ref.name }));
    picked.set(j, B.faces[j].name);
  }
  const first = picked.keys().next().value, name = picked.get(first), dist = f.distance;

  const onFace = new Set();
  for (let ti = 0; ti < nt; ti++) if (picked.has(B.triFace[ti])) for (let k = 0; k < 3; k++) onFace.add(I[ti * 3 + k]);
  const around = new Map([...onFace].map((i) => [i, []]));   // moved point → the triangles that use it
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) around.get(I[ti * 3 + k])?.push(ti);

  // a curved neighbor is carried along when every facet of it runs along the normal of each picked face it touches
  const curved = new Map();   // face index → normals of the picked faces it touches
  for (const tris of around.values()) {
    const ns = tris.filter((ti) => picked.has(B.triFace[ti])).map((ti) => B.triFace[ti]);
    for (const ti of tris) {
      const j = B.triFace[ti];
      if (j < 0 || picked.has(j) || B.faces[j].type === 'plane') continue;
      if (!curved.has(j)) curved.set(j, new Set());
      for (const p of ns) curved.get(j).add(p);
    }
  }
  // a round wall whose axis lies along the offset stays on its surface whatever its facets look like (an opened STEP part's may lean)
  for (const [j, ps] of curved) {
    const fc = B.faces[j];
    if (fc.type === 'cylinder' && [...ps].every((p) => Math.abs(V.dot(V.norm(fc.axis.d), M[p].n)) > 1 - 1e-9)) curved.delete(j);
  }
  if (curved.size) for (let ti = 0; ti < nt; ti++) {
    const j = B.triFace[ti], ps = curved.get(j);
    if (!ps) continue;
    const r = triNormal(Pp, I, ti);
    if (r.good) for (const p of ps) if (Math.abs(V.dot(r.n, M[p].n)) > 1e-4) fail(t('offsetface.err.curved_neighbor', { face: B.faces[j].name || '?' }));
  }

  const slack = 1e-4 * Math.abs(dist) + 1e-9;
  const shift = new Map(), disp = new Map();
  for (const [i, tris] of around) {
    const own = [], flat = [], round = [];
    const faces = new Set();
    for (const ti of tris) {
      const j = B.triFace[ti];
      if (j >= 0 && B.faces[j].type === 'plane') {
        if (!faces.has(j)) { faces.add(j); (picked.has(j) ? own : flat).push([M[j].n, picked.has(j) ? dist : 0, j]); }
        continue;
      }
      const r = triNormal(Pp, I, ti);
      if (r.good) round.push([r.n, j]);
    }
    // a round wall runs exactly along the offset (checked above): what a facet's 32-bit normal has along it is dropped
    const cons = [...own, ...flat, ...round.map(([n, j]) => { let m = n; for (const [p] of own) m = V.sub(m, V.mul(p, V.dot(m, p))); return [V.norm(m), 0, j]; })];
    const got = solveCorner(cons, slack);
    if (got.bad) {
      const j = got.bad[2], same = j >= 0 && !picked.has(j) && own.some(([n]) => Math.abs(V.dot(n, got.bad[0])) > 1 - 1e-6);
      fail(t(same ? 'offsetface.err.coplanar' : 'offsetface.err.corner', { face: (j >= 0 && B.faces[j].name) || name }));
    }
    shift.set(i, got.d);
    disp.set(fkey([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), got.d);
  }

  const { tol, byName } = surfTables(ctx);
  const moved = new Set(onFace);
  for (const [i, d] of slides(B, M, picked, onFace, dist, tol)) { moved.add(i); disp.set(fkey([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), d); }
  const moveP = (p) => { const d = disp.get(fkey(p)); return d ? V.add(p, d) : p; };
  let newP = Float64Array.from(Pp);
  for (const i of moved) newP.set(moveP([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), i * 3);
  const bad = overturned(B, newP, moved);
  let movedTri, cut, body, before, indices = I;
  if (bad.size) ({ movedTri, indices, cut, body, before } = retriangulate(ctx, B, M, newP, moved, bad, { fail, name }));
  else ({ newP, movedTri, cut, body, before } = warpFace(ctx, { Pp, I, nt, onFace: moved }, moveP, { fail, ns: 'offsetface', name }));
  const touch = touches(Pp, newP, indices, onFace, movedTri, tol);
  if (touch) fail(t('offsetface.err.cuts', { face: name }));

  // the surfaces after the step
  const np = (i) => [newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]];
  const faceVerts = B.faces.map(() => new Set());
  for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) for (let k = 0; k < 3; k++) faceVerts[B.triFace[ti]].add(I[ti * 3 + k]);
  const changes = new Map(), added = [], planes = new Map();   // planes: "oid:k" → { oid, k, by, pts, keep }
  for (const [j, nm] of picked) {
    for (const { oid, k } of recordsOf(ctx, byName, nm, M[j], tol)) {
      const ck = oid + ':' + k, e = planes.get(ck) || { oid, k, by: V.mul(M[j].n, dist), pts: [], keep: false };
      e.pts.push(...[...faceVerts[j]].map(np));
      // another piece of the same face that stays where it is keeps the old record
      e.keep ||= B.faces.some((o, i) => !picked.has(i) && o.name === nm && Math.abs(V.dot(V.sub(M[i].cen, M[j].cen), M[j].n)) <= tol * 20);
      planes.set(ck, e);
    }
  }
  for (const [ck, e] of planes) {
    const old = ctx.toolSurfs.get(e.oid)[e.k], moved = { ...old, o: V.add(old.o, e.by) };
    if (old.within) moved.within = { ...old.within, o: V.add(old.within.o, e.by) };
    if (old.span) moved.span = { ...old.span, a: V.add(old.span.a, e.by) };
    const rec = moved.within || moved.span ? widen(moved, e.pts, tol) : moved;
    if (e.keep) added.push({ oid: e.oid, rec }); else changes.set(ck, rec);
  }
  // the walls keep their surfaces; the bounds that tell coincident surfaces apart take in the new points
  B.faces.forEach((fc, j) => {
    if (picked.has(j) || !fc.name || ![...faceVerts[j]].some((i) => onFace.has(i))) return;
    for (const { oid, k } of byName.get(fc.name) || []) {
      const ck = oid + ':' + k, old = changes.get(ck) || ctx.toolSurfs.get(oid)[k];
      if (!planes.has(ck) && (old.within || old.span)) changes.set(ck, widen(old, [...faceVerts[j]].map(np), tol));
    }
  });
  // sketches on a moved face, made in later steps, go with it
  for (const [j, nm] of picked) if (!B.faces.some((o, i) => !picked.has(i) && o.name === nm)) follow(ctx, nm, (fr) => (V.dot(fr.n, M[j].n) > 1 - 1e-6 ? { ...fr, o: V.add(fr.o, V.mul(M[j].n, dist)) } : fr));
  putSurfs(ctx, changes);
  for (const { oid, rec } of added) ctx.toolSurfs.set(oid, [...ctx.toolSurfs.get(oid), rec]);

  const at = V.add(M[first].cen, V.mul(M[first].n, dist));
  return { body, info: { offsetFace: { faces: [...picked.values()], distance: dist, dir: [...M[first].n], at, volume0: before, volume: body.volume(), moved: onFace.size, checked: cut === false && touch === false } },
    ...(cut === null || touch === null ? { warning: t('offsetface.warn.unchecked') } : {}) };
}

/** Disjoint sets over face indices. */
function sets(n) {
  const p = Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
  return { find, join: (a, b) => { const x = find(a), y = find(b); if (x !== y) p[x] = y; } };
}

function mergeStep(f, ctx, { fail, bodyFaces }) {
  if (!ctx.body) fail(t('mergefaces.err.no_body'));
  const refs = Array.isArray(f.faces) ? f.faces : [];
  if (!f.all && refs.length < 2) fail(t('mergefaces.err.pick'));
  const B = bodyFaces(ctx), I = B.mesh.indices, nt = I.length / 3, M = measure(B);
  const picks = [...new Set(refs.map((ref) => {
    const j = findFace(B.faces, ref);
    if (j < 0) fail(t('mergefaces.err.face_gone', { face: ref.name }));
    if (B.faces[j].type !== 'plane' && !ROUND.has(B.faces[j].type)) fail(t('mergefaces.err.not_flat', { face: ref.name }));
    return j;
  }))];
  const { tol, byName, size } = surfTables(ctx);
  const onePlane = (a, b) => B.faces[a].type === 'plane' && B.faces[b].type === 'plane' && M[a].area > 0 && M[b].area > 0
    && V.dot(M[a].n, M[b].n) > 1 - 1e-9 && Math.abs(V.dot(V.sub(M[b].cen, M[a].cen), M[a].n)) <= tol * 4;
  // round faces: one surface within the file's own tolerance where it says one (never under the mesh's 32-bit rounding, never
  // over a thousandth of the body however loose a file claims to be), looking the same way
  const tris = B.faces.map(() => []);
  for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) tris[B.triFace[ti]].push(ti);
  const recsNamed = (name) => (byName.get(name) || []).map(({ oid, k }) => ({ oid, k, rec: ctx.toolSurfs.get(oid)[k] }));
  const surf = B.faces.map((fc) => (ROUND.has(fc.type) ? surfOfFace(fc) : null));
  const fileTol = B.faces.map((fc) => Math.max(0, ...recsNamed(fc.name).map((x) => x.rec.tol || 0)));
  const tolOf = (a, b) => Math.max(tol, Math.min(Math.max(fileTol[a], fileTol[b]), 1e-3 * size));
  const way = new Map(), looks = (j) => { if (!way.has(j)) way.set(j, facing(B, surf[j], j, tris)); return way.get(j); };
  const oneRound = (a, b) => surf[a] && sameSurface(surf[a], surf[b], tolOf(a, b), size) && looks(a) === looks(b);
  const oneFace = (a, b) => onePlane(a, b) || !!oneRound(a, b);

  // which faces meet along an edge, and which belong to one piece of the part
  const edges = new Map(), meet = [], body = sets(B.faces.length);
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u * 4294967296 + v : v * 4294967296 + u, j = B.triFace[ti];
    const was = edges.get(key);
    if (was === undefined) edges.set(key, j);
    else if (j >= 0 && was >= 0 && was !== j) { meet.push([was, j]); body.join(was, j); }
  }
  let wanted = null;
  if (!f.all) wanted = new Set(picks);
  else if (picks.length) wanted = new Set(B.faces.map((_, j) => j).filter((j) => picks.some((p) => body.find(p) === body.find(j))));
  const flat = sets(B.faces.length);
  for (const [a, b] of meet) if ((!wanted || (wanted.has(a) && wanted.has(b))) && oneFace(a, b)) flat.join(a, b);
  const groups = new Map();
  B.faces.forEach((_, j) => { if (!wanted || wanted.has(j)) { const r = flat.find(j); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(j); } });
  const joins = [...groups.values()].filter((g) => g.length > 1);
  if (!f.all) {
    const alone = picks.filter((j) => !joins.some((g) => g.includes(j)));
    if (alone.length) {
      const j = alone[0];
      fail(t(picks.some((o) => o !== j && oneFace(j, o)) ? 'mergefaces.err.apart' : 'mergefaces.err.planes', { face: B.faces[j].name }));
    }
  }
  if (!joins.length) return { info: { mergedFaces: { groups: 0, faces: 0, into: [], gone: [] } }, warning: t('mergefaces.warn.nothing') };

  const changes = new Map(), into = [], gone = new Set();
  let count = 0;
  joins.forEach((g, gi) => {
    const keep = g.reduce((a, b) => (M[b].area > M[a].area * (1 + 1e-9) ? b : a));
    const name = B.faces[keep].name, join = `${f.id}:${gi}`;
    const was = new Set();
    for (const j of g) {
      if (B.faces[j].name !== name) was.add(B.faces[j].name);
      for (const w of B.faces[j].was || []) if (w !== name) was.add(w);
    }
    for (const j of g) {
      const recs = surf[j]
        ? recsNamed(B.faces[j].name).filter((x) => x.rec.type === surf[j].type && sameSurface(surf[j], surfOfFace(x.rec), tolOf(j, j), size))
        : recordsOf(ctx, byName, B.faces[j].name, M[j], tol);
      if (!recs.length) fail(t('mergefaces.err.face_gone', { face: B.faces[j].name }));
      for (const { oid, k } of recs) changes.set(oid + ':' + k, { ...ctx.toolSurfs.get(oid)[k], name, join, was: [...was] });
    }
    count += g.length; into.push(name); for (const w of was) gone.add(w);
  });
  putSurfs(ctx, changes);
  return { info: { mergedFaces: { groups: joins.length, faces: count, into, gone: [...gone] } } };
}

export function installDirectfaceMesh(FEATURES, tools) {
  FEATURES.offsetface = (f, ctx) => offsetStep(f, ctx, tools);
  FEATURES.mergefaces = (f, ctx) => mergeStep(f, ctx, tools);
}
