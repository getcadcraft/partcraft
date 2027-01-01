/* SPDX-License-Identifier: Apache-2.0 */
/**
 * resizehole-mesh.js — 0.15 MW.811: "Resize hole or boss" on the mesh kernel (DOM-free).
 *
 * The wall is the picked round face with every other piece of the same cylinder that carries its name or joins it (a file often
 * splits a cylinder in two halves). Each end of the wall must be a full circle square to the axis, and what it meets must be
 *   - a flat face square to the axis: a face with other boundaries (the face a hole or boss sits on, a counterbore floor) is cut
 *     out again round the new circle; a face the circle alone bounds (a blind hole's floor, a boss top) goes along with the wall;
 *   - or a cone that closes to a point (a drill point), which goes along and keeps its angle.
 * A rounded, countersunk or chamfered rim, a slanted or curved neighbour, a wall that does not go all the way round, and a new
 * size or place that reaches another boundary of the face or cuts another face, are refused.
 * The points of the wall (and of what goes along) are scaled about the axis and moved across it, so depth and length stay; the
 * mesh is otherwise the same, triangle for triangle, so every face keeps its name.
 * Result: { body, info: { resizedHole: { face, kind: 'hole'|'boss', d0, d, u, v, moveU, moveV, axis, rims: [{ c, r }], volume0, volume, checked } } }.
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import { cutsItself, surfTables, putSurfs, widen } from './scaleface-surf.js';
import { resizeholeProblem, moveAxes } from './resizehole.js';
import { t } from './i18n.js';

const TOUCH_CAP = 4e7;   // moved points × triangles; beyond it the touch test is skipped and the step says so

const at3 = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
const ek = (a, b) => a * 4294967296 + b;

/** Is p on triangle abc (its sides included), within tol? */
export function onTriangle(p, a, b, c, tol) {
  const e1 = V.sub(b, a), e2 = V.sub(c, a), nr = V.cross(e1, e2), l2 = V.dot(nr, nr);
  if (!(l2 > 1e-24)) return false;
  const v = V.sub(p, a);
  if (Math.abs(V.dot(v, nr)) > tol * Math.sqrt(l2)) return false;
  const s = V.dot(V.cross(v, e2), nr) / l2, w = V.dot(V.cross(e1, v), nr) / l2;
  return s >= -1e-9 && w >= -1e-9 && s + w <= 1 + 1e-9;
}

/** The boundary of a set of triangles as directed sides: [a, b] as their own triangle runs them. */
export function boundary(I, tris) {
  const sides = new Set();
  for (const ti of tris) for (let k = 0; k < 3; k++) sides.add(ek(I[ti * 3 + k], I[ti * 3 + (k + 1) % 3]));
  const out = [];
  for (const ti of tris) for (let k = 0; k < 3; k++) {
    const a = I[ti * 3 + k], b = I[ti * 3 + (k + 1) % 3];
    if (!sides.has(ek(b, a))) out.push([a, b, ti]);
  }
  return out;
}

/** Sides chained into closed loops of point numbers; null when a point is on two loops (they pinch there). */
export function loopsOf(sides) {
  const next = new Map();
  for (const [a, b] of sides) { if (next.has(a)) return null; next.set(a, b); }
  const loops = [], seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let v = start; !seen.has(v); v = next.get(v)) { if (v === undefined) return null; seen.add(v); loop.push(v); }
    if (next.get(loop[loop.length - 1]) !== start) return null;
    loops.push(loop);
  }
  return loops;
}

function inPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function pointSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const k = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k);
}
/** Do the outlines A and B (closed polygons) come within `gap` of each other? */
function near(A, B, gap) {
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = A[(i + 1) % A.length];
    for (let j = 0; j < B.length; j++) {
      const c = B[j], d = B[(j + 1) % B.length];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
      if (pointSeg(a, c, d) < gap || pointSeg(b, c, d) < gap || pointSeg(c, a, b) < gap || pointSeg(d, a, b) < gap) return true;
    }
  }
  return false;
}

/**
 * The wall and its two or more ends, read from the body. B = bodyFaces(ctx). → { axis, r, wall (triangle numbers), names, kind,
 * ends: [{ loop (point numbers), h, type: 'face'|'cap'|'tip', tris, name, face }] } or a language key that says why not.
 */
export function readWall(B, fi, tol, sag, { cones = false } = {}) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3;
  const face = B.faces[fi];
  const coneWall = cones && face.type === 'cone';   // MW.1331: Scale face takes cone walls too
  if (face.type !== 'cylinder' && !coneWall) return 'resizehole.err.not_round';
  const o = face.axis.o, d = V.norm(face.axis.d), r = face.r;
  const onAxis = (p) => { const v = V.sub(p, o), h = V.dot(v, d), w = V.sub(v, V.mul(d, h)); return { h, w, rho: V.len(w) }; };
  const same = coneWall ? (f) => f.type === 'cone' && V.dot(V.norm(f.axis.d), d) > 1 - 1e-7 && V.len(V.sub(f.axis.o, o)) <= tol * 20 && Math.abs((f.k ?? f.surf?.k) - (face.k ?? face.surf?.k)) <= 1e-5 * (1 + (face.k ?? face.surf?.k))
    : (f) => f.type === 'cylinder' && Math.abs(V.dot(V.norm(f.axis.d), d)) > 1 - 1e-7 && onAxis(f.axis.o).rho <= tol * 10 && Math.abs(f.r - r) <= tol * 10;
  const half = new Map();   // directed side → its triangle
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) half.set(ek(I[ti * 3 + k], I[ti * 3 + (k + 1) % 3]), ti);
  const across = (ti, k) => half.get(ek(I[ti * 3 + (k + 1) % 3], I[ti * 3 + k]));
  const inWall = new Uint8Array(nt), wall = [];
  for (let ti = 0; ti < nt; ti++) { const j = B.triFace[ti]; if (j >= 0 && (j === fi || (B.faces[j].name === face.name && same(B.faces[j])))) { inWall[ti] = 1; wall.push(ti); } }
  for (let n = 0; n < wall.length; n++) for (let k = 0; k < 3; k++) {
    const q = across(wall[n], k);
    if (q !== undefined && !inWall[q] && B.triFace[q] >= 0 && same(B.faces[B.triFace[q]])) { inWall[q] = 1; wall.push(q); }
  }
  const loops = loopsOf(boundary(I, wall));
  if (!loops) return 'resizehole.err.partial';
  // each end goes once round the axis, square to it
  const winding = (loop) => {
    let sum = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = onAxis(at3(P, loop[i])).w, b = onAxis(at3(P, loop[(i + 1) % loop.length])).w;
      sum += Math.atan2(V.dot(V.cross(a, b), d), V.dot(a, b));
    }
    return Math.round(sum / (2 * Math.PI));
  };
  const turns = loops.map(winding);
  if (!turns.some((w) => w !== 0)) return 'resizehole.err.partial';
  if (turns.some((w) => Math.abs(w) !== 1)) return 'resizehole.err.interrupted';
  if (loops.length < 2 || loops.length % 2) return 'resizehole.err.partial';
  const ends = [];
  for (const loop of loops) {
    const hs = loop.map((i) => onAxis(at3(P, i)).h), h = hs.reduce((s, x) => s + x, 0) / hs.length;
    if (hs.some((x) => Math.abs(x - h) > tol * 20)) return 'resizehole.err.slanted';
    ends.push({ loop, h });
  }
  // what lies across each end
  for (const end of ends) {
    const set = new Set();
    for (let i = 0; i < end.loop.length; i++) {
      // the wall's side a → b; the neighbour runs it b → a
      const q = half.get(ek(end.loop[(i + 1) % end.loop.length], end.loop[i]));
      if (q === undefined || B.triFace[q] < 0) return 'resizehole.err.curved';
      set.add(B.triFace[q]);
    }
    const kinds = [...set].map((j) => B.faces[j]);
    if (kinds.some((f) => f.type === 'torus')) return 'resizehole.err.filleted';
    const flat = kinds.every((f) => f.type === 'plane');
    if (!flat) {
      if (coneWall) return 'resizehole.err.curved';
      const c = kinds.length === 1 ? kinds[0] : null;
      if (c?.type !== 'cone') return kinds.some((f) => f.type === 'cone') ? 'resizehole.err.countersunk' : 'resizehole.err.curved';
      if (Math.abs(V.dot(V.norm(c.axis.d), d)) < 1 - 1e-7 || onAxis(c.axis.o).rho > tol * 10) return 'resizehole.err.countersunk';
    } else if (kinds.some((f) => Math.abs(V.dot(f.n, d)) < 1 - 1e-6)) return 'resizehole.err.slanted';
    if (set.size !== 1) return 'resizehole.err.two_faces';
    const j = [...set][0];
    const start = half.get(ek(end.loop[1], end.loop[0]));
    const tris = [start], seen = new Set(tris);
    for (let n = 0; n < tris.length; n++) for (let k = 0; k < 3; k++) {
      const q = across(tris[n], k);
      if (q !== undefined && !seen.has(q) && B.triFace[q] === j) { seen.add(q); tris.push(q); }
    }
    const rim = new Set(end.loop);
    const others = boundary(I, tris).filter(([a, b]) => !(rim.has(a) && rim.has(b)));
    Object.assign(end, { face: j, name: B.faces[j].name, tris });
    if (!flat) {   // a drill point: the cone ends nowhere but at this circle, and stays inside it
      if (others.length || tris.some((ti) => [0, 1, 2].some((k) => onAxis(at3(P, I[ti * 3 + k])).rho > r + tol * 10))) return 'resizehole.err.countersunk';
      end.type = 'tip';
    } else end.type = others.length ? 'face' : 'cap';
  }
  // a hole's wall faces its axis, a boss's faces away
  let facing = 0;
  for (const ti of wall) {
    const a = at3(P, I[ti * 3]), b = at3(P, I[ti * 3 + 1]), c = at3(P, I[ti * 3 + 2]);
    facing += V.dot(V.cross(V.sub(b, a), V.sub(c, a)), onAxis(V.mul(V.add(V.add(a, b), c), 1 / 3)).w);
  }
  return { axis: { o, d }, r, onAxis, wall, inWall, ends, kind: facing < 0 ? 'hole' : 'boss', names: [...new Set(wall.map((ti) => B.faces[B.triFace[ti]].name))] };
}

/**
 * MW.1392: does the round face `fi` of a built part go all the way round? (What the screen asks before it offers Offset face.)
 * `mesh` = the build's mesh (positions, indices, triFace); corners at one place are joined first, so either kernel's mesh reads.
 * A wall that goes round but is refused for another reason counts: the step says that reason.
 */
export function fullRound(faces, mesh, fi) {
  if (faces?.[fi]?.type !== 'cylinder' || !mesh?.triFace) return false;
  const { positions, indices, size } = joinedMesh(mesh);
  const W = readWall({ faces, mesh: { positions, indices }, triFace: mesh.triFace }, fi, 2e-6 * size + 1e-7, 0);
  return W !== 'resizehole.err.partial' && W !== 'resizehole.err.not_round';
}

/** A build's mesh with the corners at one place joined, and how far it reaches. */
export function joinedMesh(mesh) {
  const P = mesh.positions, at = new Map(), to = new Uint32Array(P.length / 3);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length / 3; i++) {
    const key = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2];
    if (!at.has(key)) at.set(key, i);
    to[i] = at.get(key);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  }
  return { positions: P, indices: Uint32Array.from(mesh.indices, (i) => to[i]), size: V.len(V.sub(hi, lo)) };
}

/**
 * The wall's points are already at their new places (newP, movedV): the flat faces around the ends are cut out again round the new
 * outlines, the mesh is rebuilt run by run and checked for cuts and touches. `say(kind)` words a refusal: touches, edge, rebuild,
 * cuts, not_solid. Shared with Scale face on round walls (scaleround-mesh.js, MW.1331).
 * ORS4.27 (offsetturn-mesh.js): newP may hold further points after the body's own, wallTris ([{ tri, like }]) the wall cut into
 * triangles afresh; own: the wall is a sound surface by itself and is not tested against itself.
 */
export function rebuildWall(ctx, B, W, newP, movedV, { fail, say, tol, wallTris = null, own = false }) {
  const { wall, inWall, ends, onAxis } = W, o = W.axis.o;
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, gm = B.gm;
    // the flat faces around the ends: cut them out again round the new circle
    const gone = new Uint8Array(nt), fresh = [];   // fresh: { tri: [a, b, c], like: the triangle whose run and face number it takes }
    const faces = new Map();   // first triangle of the face piece → { tris, ends }
    for (const e of ends) if (e.type === 'face') { const k = Math.min(...e.tris); const g = faces.get(k) || faces.set(k, { tris: e.tris, ends: [] }).get(k); g.ends.push(e); }
    const gap = Math.max(0.01, 20 * tol);
    for (const g of faces.values()) {
      const n = B.faces[g.ends[0].face].n, fr = V.frameFor(n, o);
      const flat = (A, i) => { const v = V.sub(at3(A, i), fr.o); return [V.dot(v, fr.x), V.dot(v, fr.y)]; };
      const loops = loopsOf(boundary(I, g.tris));
      if (!loops) fail(say('touches'));
      const rimPoints = new Set(g.ends.flatMap((e) => e.loop));
      const isRim = loops.map((l) => l.every((i) => rimPoints.has(i)));
      if (loops.some((l, j) => !isRim[j] && l.some((i) => rimPoints.has(i)))) fail(say('touches'));
      const was = loops.map((l) => l.map((i) => flat(P, i))), now = loops.map((l) => l.map((i) => flat(newP, i)));
      for (let a = 0; a < loops.length; a++) for (let b = 0; b < loops.length; b++) {
        if (a === b || !(isRim[a] || isRim[b])) continue;
        if (inPoly(was[a][0], was[b]) !== inPoly(now[a][0], now[b]) || (a < b && near(now[a], now[b], gap))) fail(say('edge'));
      }
      const flatIds = loops.flat(), pts = now.map((l) => l.map((p) => [p[0], p[1]]));
      let tris;
      try { tris = ctx.M.triangulate(pts); } catch { fail(say('rebuild')); }
      if (new Set(tris.flat()).size !== flatIds.length) fail(say('rebuild'));
      for (const ti of g.tris) gone[ti] = 1;
      for (const tri of tris) fresh.push({ tri: tri.map((i) => flatIds[i]), like: g.tris[0] });
    }
    if (wallTris) { for (const ti of wall) gone[ti] = 1; fresh.push(...wallTris); }
    // a point that moves may only be on the wall and on the faces at its ends
    const mine = new Uint8Array(nt);
    for (const ti of wall) mine[ti] = 1;
    for (const e of ends) for (const ti of e.tris) mine[ti] = 1;
    for (let ti = 0; ti < nt; ti++) if (!mine[ti] && (movedV.has(I[ti * 3]) || movedV.has(I[ti * 3 + 1]) || movedV.has(I[ti * 3 + 2]))) fail(say('touches'));

    // the new triangle list, run by run (so every face still says which tool and which flat face it came from)
    const runIndex = gm.runIndex, ids = gm.runOriginalID, fid = gm.faceID;
    const runOf = new Int32Array(nt);
    for (let rn = 0; rn + 1 < runIndex.length; rn++) for (let ti = runIndex[rn] / 3; ti < runIndex[rn + 1] / 3; ti++) runOf[ti] = rn;
    const byRun = Array.from({ length: runIndex.length - 1 }, () => []);
    for (let ti = 0; ti < nt; ti++) if (!gone[ti]) byRun[runOf[ti]].push({ tri: [I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]], like: ti, moved: inWall[ti] === 1 || [0, 1, 2].some((k) => movedV.has(I[ti * 3 + k])) });
    for (const x of fresh) byRun[runOf[x.like]].push({ ...x, moved: true });
    const all = byRun.flat(), count = all.length;
    const used = new Int32Array(newP.length / 3).fill(-1), verts = [];
    const triVerts = new Uint32Array(count * 3), faceID = new Uint32Array(count), movedTri = new Uint8Array(count);
    all.forEach((x, n) => {
      x.tri.forEach((i, k) => { if (used[i] < 0) { used[i] = verts.length / 3; verts.push(newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]); } triVerts[n * 3 + k] = used[i]; });
      faceID[n] = fid && fid.length ? fid[x.like] : x.like;
      movedTri[n] = x.moved ? 1 : 0;
    });
    const newRunIndex = new Uint32Array(byRun.length + 1);
    byRun.forEach((list, rn) => { newRunIndex[rn + 1] = newRunIndex[rn] + list.length * 3; });

    // does the new wall cut or touch anything that stayed?
    const cut = cutsItself(verts, triVerts, movedTri, own ? Uint8Array.from(all, (x) => inWall[x.like]) : null);
    if (cut) fail(say('cuts'));
    const still = [];
    for (let n = 0; n < count; n++) if (!movedTri[n]) still.push(n);
    let touch = movedV.size * (own ? still.length : count) > TOUCH_CAP ? null : false;
    if (touch === false) for (const i of movedV.keys()) {
      if (used[i] < 0) continue;
      const q = at3(verts, used[i]), was = at3(P, i);
      for (const n of still) {
        const a = at3(verts, triVerts[n * 3]), b = at3(verts, triVerts[n * 3 + 1]), c = at3(verts, triVerts[n * 3 + 2]);
        if (onTriangle(q, a, b, c, tol) && !onTriangle(was, a, b, c, tol)) { touch = true; break; }
      }
      if (touch) break;
    }
    if (touch) fail(say('cuts'));

    let body;
    try {
      body = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts), triVerts, faceID, runIndex: newRunIndex, runOriginalID: Uint32Array.from(ids) })));
    } catch { fail(say('not_solid')); }
    if (body.status() !== 'NoError' || body.isEmpty() || !(body.volume() > 0)) fail(say('not_solid'));
  return { body, cut, touch, verts, triVerts };
}

export function installResizeholeMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.resizehole = (f, ctx) => {
    const prob = resizeholeProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('resizehole.err.no_body'));
    if (!f.faces?.length) fail(t('resizehole.err.pick'));
    const ref = f.faces[0];
    const B = bodyFaces(ctx), fi = findFace(B.faces, ref);
    if (fi < 0) fail(t('resizehole.err.face_gone', { face: ref.name }));
    const { tol, sag, size, byName } = surfTables(ctx);
    const W = readWall(B, fi, tol, sag);
    if (typeof W === 'string') fail(t(W, { face: ref.name }));
    const { axis, r, onAxis, wall, inWall, ends, kind } = W, { o, d } = axis;
    const r2 = f.diameter > 0 ? f.diameter / 2 : r, scale = r2 / r;
    const axes = moveAxes(d), shift = V.add(V.mul(axes.u, f.moveU), V.mul(axes.v, f.moveV));
    const volume0 = ctx.body.volume();
    const rimAt = (h, moved) => V.add(V.add(o, V.mul(d, h)), moved ? shift : [0, 0, 0]);
    const info = (body, ok) => ({ resizedHole: { face: ref.name, kind, d0: 2 * r, d: 2 * r2, u: axes.u, v: axes.v, moveU: f.moveU, moveV: f.moveV, axis: [...d],
      rims: ends.map((e) => ({ c: rimAt(e.h, true), r: r2 })), volume0, volume: body.volume(), checked: ok } });
    if (Math.abs(r2 - r) <= tol && V.len(shift) <= tol) return { body: ctx.body, info: info(ctx.body, true) };
    if (!(r2 > 10 * tol)) fail(t('resizehole.err.diameter'));

    const P = B.mesh.positions, I = B.mesh.indices;
    const newP = Float64Array.from(P);
    const goes = (i, h0) => {   // h0: a drill point's circle (its depth grows with the diameter); null: height stays
      const { h, w } = onAxis(at3(P, i));
      const h2 = h0 === null ? h : h0 + (h - h0) * scale;
      return V.add(rimAt(h2, true), V.mul(w, scale));
    };
    const movedV = new Map();   // point → where it goes
    for (const ti of wall) for (let k = 0; k < 3; k++) { const i = I[ti * 3 + k]; movedV.set(i, goes(i, null)); }
    for (const e of ends) if (e.type !== 'face') for (const ti of e.tris) for (let k = 0; k < 3; k++) { const i = I[ti * 3 + k]; movedV.set(i, goes(i, e.type === 'tip' ? e.h : null)); }
    for (const [i, q] of movedV) { newP[i * 3] = q[0]; newP[i * 3 + 1] = q[1]; newP[i * 3 + 2] = q[2]; }

    const { body, cut, touch } = rebuildWall(ctx, B, W, newP, movedV, { fail, say: (k) => t('resizehole.err.' + k), tol });

    // the named surfaces: the wall's cylinder, what goes along with it, the bounds of the faces around it
    const changes = new Map();
    const move = (p) => V.add(p, shift);
    const along = (s) => (s.within && onAxis(s.within.o).rho <= tol * 10 ? { within: { ...s.within, o: move(s.within.o), r: s.within.r * scale } } : {});
    for (const name of W.names) for (const { oid, k } of byName.get(name) || []) {
      const s = ctx.toolSurfs.get(oid)[k];
      if (s.type === 'cylinder' && onAxis(s.axis.o).rho <= tol * 10 && Math.abs(s.r - r) <= tol * 10) {
        changes.set(oid + ':' + k, { ...s, ...along(s), ...(s.span ? { span: { ...s.span, a: move(s.span.a) } } : {}), axis: { ...s.axis, o: move(s.axis.o) }, r: r2 });
      }
    }
    for (const e of ends) {
      const pts = e.loop.map((i) => at3(newP, i));
      for (const { oid, k } of byName.get(e.name) || []) {
        const s = ctx.toolSurfs.get(oid)[k];
        if (e.type === 'tip' && s.type === 'cone') {
          const h = onAxis(s.axis.o).h;
          changes.set(oid + ':' + k, { ...s, ...along(s), axis: { ...s.axis, o: rimAt(e.h + (h - e.h) * scale, true) } });
        } else if (e.type === 'cap' && s.type === 'plane') {
          changes.set(oid + ':' + k, { ...s, ...along(s), ...(s.span ? { span: widen(s, pts, tol).span } : {}) });
        } else if (e.type === 'face' && s.type === 'plane' && (s.within || s.span)) changes.set(oid + ':' + k, widen(s, pts, tol));
      }
    }
    putSurfs(ctx, changes);
    // a later sketch on a blind hole's floor or a boss top goes with it
    for (const e of ends) if (e.type === 'cap' && !B.faces.some((x, j) => j !== e.face && x.name === e.name)) follow(ctx, e.name, (fr) => ({ ...fr, o: move(fr.o) }));

    const checked = cut === false && touch === false;
    return { body, info: info(body, checked), ...(checked ? {} : { warning: t('resizehole.warn.unchecked') }) };
  };
}

/** Sketch planes come from the frames a feature offers for its faces (ctx.candidates); replaced, never edited: checkpoints share them. */
function follow(ctx, name, map) {
  const m = /^(f\d+)\.([A-Za-z]+)(?::([^@#]+))?$/.exec(name || ''), list = m && ctx.candidates?.get(m[1]);
  if (!list) return;
  ctx.candidates.set(m[1], list.map((c) => (c.ref.face === m[2] && (m[3] === undefined || String(c.ref.entity) === m[3]) ? { ...c, frame: map(c.frame) } : c)));
}
