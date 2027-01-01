/* SPDX-License-Identifier: Apache-2.0 */
/**
 * offsetturn-mesh.js — ORS4.27: Offset face on a cone, a ball or a ring that goes all the way round, on the mesh kernel (DOM-free).
 * (The round wall of a hole or boss goes through resizehole-mesh.js.)
 *
 * The face is read as a line or an arc turned about an axis: [distance from the axis, height along it]. The distance moves that line
 * or arc square to itself: a cone keeps its angle, a ball and the tube of a ring keep their centre and get a new radius. What the face
 * meets at an end stays on its own surface and gets longer or shorter, so the new end is where the moved line or arc crosses it:
 *   - a flat face square to the axis (cut out again round the new circle), a round wall or a cone on the same axis (its end slides);
 *   - anything else, a face that runs smoothly into its neighbour (the round of an edge) and part of a turn are refused.
 * Every point of the face goes to the same share of the way between the new ends, on the new surface. Where an arc has grown so much
 * that its facets would be coarser than the part's Curves setting, they are halved.
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import { surfTables, putSurfs, widen } from './scaleface-surf.js';
import { sizeFault } from './scaleface-mesh.js';
import { boundary, loopsOf, rebuildWall, fullRound, joinedMesh } from './resizehole-mesh.js';
import { surfOfFace, sameSurface, wordsOfFace } from './directface-mesh.js';
import { insideMesh } from './boundaryfill.js';
import { t } from './i18n.js';

const KINDS = new Set(['cone', 'sphere', 'torus']);
const SMOOTH = 0.02;   // the sine of the angle (about 1°) under which a face runs smoothly into the one beside it
const TAU = 2 * Math.PI;
const at3 = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
const ek = (a, b) => a * 4294967296 + b;
const add2 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], dot2 = (a, b) => a[0] * b[0] + a[1] * b[1], norm2 = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l]; };

/** Where a straight line { q, d } of the half plane crosses the face's line or arc, on the given side of the arc → { p, side, sine } or null. */
function meet(line, prof, side, near) {
  if (prof.d) {
    const x = line.d[0] * prof.d[1] - line.d[1] * prof.d[0];
    if (Math.abs(x) < 1e-9) return null;
    const w = add2(prof.q, line.q, -1);
    return { p: add2(line.q, line.d, (w[0] * prof.d[1] - w[1] * prof.d[0]) / x), side: 1, sine: Math.abs(x) };
  }
  const foot = add2(line.q, line.d, dot2(add2(prof.c, line.q, -1), line.d)), off = add2(prof.c, foot, -1), s2 = prof.r * prof.r - dot2(off, off);
  if (!(s2 > 0)) return near ? { p: foot, side: 1, sine: 0 } : null;
  const s = Math.sqrt(s2), k = side || Math.sign(dot2(add2(near, foot, -1), line.d)) || 1;
  return { p: add2(foot, line.d, k * s), side: k, sine: s / prof.r };
}

/** The way out of the metal at a point p of the face when it looks away from its axis, a ball's centre or the middle of a ring's tube. */
function away(S, d, { h, w, rho }) {
  const n = S.type === 'cone' ? [1, -S.k] : [rho - (S.R || 0), h];
  return V.norm(V.add(V.mul(w, rho > 0 ? n[0] / rho : 0), V.mul(d, n[1])));
}

/**
 * The picked face as a turned line or arc, with its ends. B = bodyFaces(ctx).
 * → { S (surface), axis { o, d }, sign (+1 it looks away from its axis or centre, −1 toward it), wall (triangle numbers), names, prof, share(p),
 *     ends: [{ loop, line, was (its circle), side, faces, tris, flat }] } or { why, beside? }.
 */
export function readTurn(B, fi, tol, size) {
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, S = KINDS.has(B.faces[fi]?.type) ? surfOfFace(B.faces[fi]) : null;
  if (!S || ![...(S.o || S.c), ...(S.d || []), S.k ?? S.r, S.R ?? 0].every(Number.isFinite)) return { why: 'kind' };
  const half = new Map();   // directed side → its triangle
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) half.set(ek(I[ti * 3 + k], I[ti * 3 + (k + 1) % 3]), ti);
  /** The triangles that join `start` across edges, on the faces `ok` takes. */
  const flood = (start, ok) => {
    const seen = new Set(start), list = [...seen];
    for (let n = 0; n < list.length; n++) for (let k = 0; k < 3; k++) {
      const q = half.get(ek(I[list[n] * 3 + (k + 1) % 3], I[list[n] * 3 + k]));
      if (q !== undefined && !seen.has(q) && B.triFace[q] >= 0 && ok(B.triFace[q])) { seen.add(q); list.push(q); }
    }
    return list;
  };
  const alike = (a, b) => a === b || (B.faces[a].type === B.faces[b].type && sameSurface(surfOfFace(B.faces[a]), surfOfFace(B.faces[b]), tol * 10, size));
  const own = [];
  for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] === fi) own.push(ti);
  const wall = flood(own, (j) => alike(fi, j)), inWall = new Uint8Array(nt);
  for (const ti of wall) inWall[ti] = 1;
  const loops = loopsOf(boundary(I, wall));
  if (!loops) return { why: 'kind' };
  const beside = loops.map((loop) => [...new Set(loop.map((a, i) => B.triFace[half.get(ek(loop[(i + 1) % loop.length], a))] ?? -1))]);

  // the axis: the surface's own; a ball's comes from the face beside it
  const axis = { o: S.o || S.c, d: V.norm(S.d || [0, 1, 0]) };
  if (S.type === 'sphere' && loops.length) { const f = B.faces[beside[0][0]]; if (f?.type === 'plane') axis.d = V.norm(f.n); else if (f?.axis) axis.d = V.norm(f.axis.d); }
  const { o, d } = axis;
  const onAxis = (p) => { const v = V.sub(p, o), h = V.dot(v, d), w = V.sub(v, V.mul(d, h)); return { h, w, rho: V.len(w) }; };
  const turns = loops.map((loop) => Math.round(loop.reduce((sum, i, n) => {
    const a = onAxis(at3(P, i)).w, b = onAxis(at3(P, loop[(n + 1) % loop.length])).w;
    return sum + Math.atan2(V.dot(V.cross(a, b), d), V.dot(a, b));
  }, 0) / TAU));
  if (loops.length && !turns.some((w) => w)) return { why: 'kind' };
  if (turns.some((w) => Math.abs(w) !== 1) || loops.length > 2 || (S.type === 'torus' && loops.length === 1) || (S.type === 'cone' && !loops.length)) return { why: 'cut' };

  const prof = S.type === 'cone' ? { q: [0, 0], d: norm2([S.k, 1]) } : S.type === 'sphere' ? { c: [0, 0], r: S.r } : { c: [S.R, 0], r: S.r };
  const ends = [];
  for (const [n, loop] of loops.entries()) {
    const fs = beside[n], f = B.faces[fs[0]];
    if (!f || fs.some((j) => j < 0)) return { why: 'beside', beside: -1 };
    if (f.type === 'plane' ? fs.length > 1 : fs.some((j) => !alike(fs[0], j))) return { why: 'two' };
    const Q = f.type === 'plane' ? null : surfOfFace(f), z = Q && V.norm(Q.d || [0, 0, 0]);
    let line = null;
    if (!Q) { if (Math.abs(V.dot(f.n, d)) > 1 - 1e-6) line = { q: [0, V.dot(V.sub(f.o, o), f.n) / V.dot(f.n, d)], d: [1, 0] }; }
    else if ((Q.type === 'cylinder' || Q.type === 'cone') && Math.abs(V.dot(z, d)) > 1 - 1e-7 && onAxis(Q.o).rho <= tol * 10) line = Q.type === 'cylinder' ? { q: [Q.r, 0], d: [0, 1] } : { q: [0, onAxis(Q.o).h], d: norm2([Q.k, Math.sign(V.dot(z, d))]) };
    if (!line) return { why: 'beside', beside: fs[0] };
    const mean = loop.map((i) => onAxis(at3(P, i))).reduce((s, x) => [s[0] + x.rho / loop.length, s[1] + x.h / loop.length], [0, 0]);
    const was = meet(line, prof, 0, mean);
    if (!was || was.sine < SMOOTH) return { why: 'smooth' };
    const tris = flood(loop.map((a, i) => half.get(ek(loop[(i + 1) % loop.length], a))), (j) => fs.includes(j) || (!!Q && alike(fs[0], j)));
    ends.push({ loop, line, was: was.p, side: was.side, faces: [...new Set(tris.map((ti) => B.triFace[ti]))], tris, flat: !Q });
  }
  // a corner at an end belongs to the face and the one beside it, to nothing else
  const rim = new Set(loops.flat()), mine = new Set([...wall, ...ends.flatMap((e) => e.tris)]);
  for (let ti = 0; ti < nt; ti++) if (!mine.has(ti) && [0, 1, 2].some((k) => rim.has(I[ti * 3 + k]))) return { why: 'cut' };
  if (ends.some((e) => e.tris.some((ti) => inWall[ti]))) return { why: 'cut' };

  // which share of the arc (or how high on the cone) a point is; a ring's angle starts in the middle of its open side
  let zero = 0;
  if (S.type === 'torus' && loops.length) {
    const all = [...new Set(wall.flatMap((ti) => [I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]]))].map((i) => { const { rho, h } = onAxis(at3(P, i)); return Math.atan2(h, rho - S.R); }).sort((a, b) => a - b);
    let gap = -1;
    all.forEach((a, i) => { const g = (i + 1 < all.length ? all[i + 1] : all[0] + TAU) - a; if (g > gap) { gap = g; zero = a + g / 2; } });
  }
  const share = ([rho, h]) => (S.type === 'cone' ? h : S.type === 'sphere' ? Math.atan2(rho, h) : (((Math.atan2(h, rho - S.R) - zero) % TAU) + TAU) % TAU);
  // does it look away from its axis (or the ball's centre, the tube's middle), or toward it?
  let sum = 0;
  for (const ti of wall) {
    const [a, b, c] = [0, 1, 2].map((k) => at3(P, I[ti * 3 + k]));
    sum += V.dot(V.cross(V.sub(b, a), V.sub(c, a)), away(S, d, onAxis(V.mul(V.add(V.add(a, b), c), 1 / 3))));
  }
  return { S, axis, onAxis, prof, ends, wall, inWall, share, zero, sign: sum < 0 ? -1 : 1, names: [...new Set(wall.map((ti) => B.faces[B.triFace[ti]].name))], faces: [...new Set(wall.map((ti) => B.triFace[ti]))] };
}

/** The round faces Offset face takes (what the screen asks before it offers the step): the wall of a hole or boss, a cone, a ball or a
 *  ring that goes all the way round. One that is refused for another reason counts: the step says that reason. */
export function takesRound(faces, mesh, fi) {
  if (!KINDS.has(faces?.[fi]?.type)) return fullRound(faces, mesh, fi);
  if (!mesh?.triFace) return false;
  const { positions, indices, size } = joinedMesh(mesh);
  return !['kind', 'smooth'].includes(readTurn({ faces, mesh: { positions, indices }, triFace: mesh.triFace }, fi, 2e-6 * size + 1e-7, size).why);
}

/** The face as the kernel's step reads it. */
export const turnOf = (B, fi, ctx) => { const { tol, size } = surfTables(ctx); return readTurn(B, fi, tol, size); };

/** Heights along the axis of what an end slides on: its own points between the end and whatever stays go along in step, so none is run over. */
function slideBeside(P, I, W, news, put, stop, gap, tol) {
  const { ends, onAxis } = W, pieces = new Map();
  ends.forEach((e, n) => { if (!e.flat) { const k = Math.min(...e.tris); (pieces.get(k) || pieces.set(k, { tris: e.tris, on: [] }).get(k)).on.push(n); } });
  for (const { tris, on } of pieces.values()) {
    const rims = new Set(on.flatMap((n) => ends[n].loop)), edge = new Set(boundary(I, tris).flat().filter((_, i) => i % 3 < 2));
    const line = ends[on[0]].line, tip = line.d[0] ? line.q[1] : null;   // a cone's tip: its points run along straight lines from there
    const stay = [], free = [];
    for (const i of new Set(tris.flatMap((ti) => [I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]]))) if (!rims.has(i)) { const { h, rho } = onAxis(at3(P, i)); (edge.has(i) || rho < 10 * tol ? stay : free).push([i, h]); }
    const top = V.add(W.axis.o, V.mul(W.axis.d, tip || 0));
    const slide = (i, h2) => { const p = at3(P, i), { h } = onAxis(p); put(i, tip === null ? V.add(p, V.mul(W.axis.d, h2 - h)) : V.add(top, V.mul(V.sub(p, top), (h2 - tip) / (h - tip)))); };
    const others = [...stay, ...free];
    for (const n of on) {
      const h0 = ends[n].was[1], h1 = news[n][1], twin = on.find((m) => m !== n);
      const way = Math.sign(others.length ? others.reduce((s, x) => s + x[1] - h0, 0) : ends[twin].was[1] - h0);   // the side the neighbour lies on
      let from = Infinity, to = Infinity;   // the nearest thing that way, before and after
      for (const [, h] of stay) if (way * (h - h0) < from) from = to = way * (h - h0);
      const pair = twin !== undefined && way * (ends[twin].was[1] - h0) < from;   // the two ends of the face with nothing but this wall between
      if (pair) { from = way * (ends[twin].was[1] - h0); to = way * (news[twin][1] - h0); }
      const by = way * (h1 - h0);
      if (!(to - by > gap)) stop('folds');
      for (const i of ends[n].loop) slide(i, h1);
      if (from < Infinity && !(pair && n > twin)) for (const [i, h] of free) { const s = Math.max(0, way * (h - h0) / from); if (s < 1) slide(i, h0 + way * (by + s * (to - by))); }
    }
  }
}

/** One face of the step: → { body, wall: what the panel and the arrow show, checked }. The caller puts everything back when it is refused. */
export function offsetTurn(f, ref, ctx, { fail, bodyFaces }) {
  const B = bodyFaces(ctx), fi = findFace(B.faces, ref);
  if (fi < 0) fail(t('offsetface.err.face_gone', { face: ref.name }));
  const { tol, size, byName } = surfTables(ctx), W = readTurn(B, fi, tol, size), face = wordsOfFace(ctx.part, ref.name);
  const stop = (why, j) => {
    if (why === 'kind') fail(t('offsetface.err.round_kind', { face }));
    if (why === 'smooth') fail(t('offsetface.err.turn_smooth', { face }));
    if (why === 'beside') fail(t('offsetface.err.turn_beside', { face, beside: wordsOfFace(ctx.part, B.faces[j]?.name) }));
    if (why === 'cut' || why === 'two') fail(t('offsetface.err.on_face', { why: t(why === 'cut' ? 'resizehole.err.interrupted' : 'resizehole.err.two_faces'), face }));
    if (why === 'meet') fail(t('offsetface.err.turn_meet', { face, beside: wordsOfFace(ctx.part, B.faces[j].name) }), sizeFault('offsetface', 'meet'));
    if (why === 'rebuild' || why === 'not_solid') fail(t('offsetface.err.not_solid'), { why });
    if (why === 'gone') fail(t('offsetface.err.round_gone', { face }), sizeFault('offsetface', 'round_gone'));
    fail(t(why === 'folds' ? 'offsetface.err.folds' : 'offsetface.err.cuts', { face }), sizeFault('offsetface', why === 'folds' ? 'folds' : 'cuts'));
  };
  if (W.why) stop(W.why, W.beside);
  const { S, axis, onAxis, prof, ends, wall, share, zero, sign } = W, { o, d } = axis, by = sign * f.distance, gap = Math.max(0.01, 20 * tol);
  const P = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3;

  // the new line or arc, and where it now ends
  const out = by * Math.hypot(1, S.k || 0), prof2 = S.type === 'cone' ? { q: [out, 0], d: prof.d } : { c: prof.c, r: S.r + by };
  if (S.type !== 'cone' && !(prof2.r > 10 * tol)) stop('gone');
  const news = ends.map((e) => { const m = meet(e.line, prof2, e.side, null); if (!m || !(m.p[0] > 10 * tol)) stop(m ? 'gone' : 'meet', e.faces[0]); return m.p; });
  const wide = S.type === 'cone' ? Math.hypot(1, S.k) : prof2.r;   // share → length along the line or arc
  const was = ends.map((e) => share(e.was)), now = news.map(share);
  if (ends.length === 1) { const pole = S.type === 'cone' ? 0 : share(onEnd()); was.push(pole); now.push(S.type === 'cone' ? -out / S.k : pole); }
  /** The end of a ball on its axis that the face covers: the one its points lie nearer to than its circle does. */
  function onEnd() { const m = wall.reduce((s, ti) => s + onAxis(at3(P, I[ti * 3])).h, 0) / wall.length; return [0, m > ends[0].was[1] ? 1 : -1]; }
  if (was.length === 2 && !((now[1] - now[0]) * Math.sign(was[1] - was[0]) * wide > gap)) stop('folds');
  const place = (u, w) => {   // a share of the new line or arc, in the direction w away from the axis
    const [rho, h] = S.type === 'cone' ? [out + S.k * u, u] : S.type === 'sphere' ? [prof2.r * Math.sin(u), prof2.r * Math.cos(u)] : [S.R + prof2.r * Math.cos(u + zero), prof2.r * Math.sin(u + zero)];
    return V.add(V.add(o, V.mul(d, h)), V.mul(w, rho));
  };

  const newP = Float64Array.from(P), movedV = new Map(), put = (i, q) => { movedV.set(i, q); newP[i * 3] = q[0]; newP[i * 3 + 1] = q[1]; newP[i * 3 + 2] = q[2]; };
  // the ends: on a flat face the new circle; on a round wall or a cone they slide along it
  ends.forEach((e, n) => {
    if (!e.flat) return;
    const whole = boundary(I, e.tris).length === e.loop.length;   // a face this circle alone bounds goes along with it
    e.type = whole ? 'cap' : 'face';
    e.face = e.faces[0];
    if (whole) for (const ti of e.tris) for (let k = 0; k < 3; k++) { const p = at3(P, I[ti * 3 + k]), x = onAxis(p); put(I[ti * 3 + k], V.add(V.add(o, V.mul(d, x.h)), V.mul(x.w, news[n][0] / e.was[0]))); }
    for (const i of e.loop) put(i, V.add(V.add(o, V.mul(d, news[n][1])), V.mul(V.norm(onAxis(at3(P, i)).w), news[n][0])));
  });
  slideBeside(P, I, W, news, put, stop, gap, tol);
  // the points between: the same share of the way. An end cut by facets is not a perfect circle, so its own height is taken at each angle
  const x = V.norm(V.cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), y = V.cross(d, x), angle = (w) => Math.atan2(V.dot(w, y), V.dot(w, x));
  const rings = ends.map((e) => e.loop.map((i) => { const { rho, h, w } = onAxis(at3(P, i)); return [angle(w), share([rho, h])]; }).sort((a, b) => a[0] - b[0]));
  const endAt = (n, a) => {
    const R = rings[n];
    if (!R) return was[n];
    let lo = 0, hi = R.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (R[m][0] < a) lo = m + 1; else hi = m; }
    const p = R[(lo + R.length - 1) % R.length], q = R[lo % R.length], span = (q[0] - p[0] + TAU) % TAU || TAU, k = Math.min(1, ((a - p[0] + TAU) % TAU) / span);
    return p[1] + k * (q[1] - p[1]);
  };
  const rim = new Set(ends.flatMap((e) => e.loop)), inner = new Set(wall.flatMap((ti) => [I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]]).filter((i) => !rim.has(i)));
  for (const i of inner) {
    const p = at3(P, i), { rho, h, w } = onAxis(p);
    if (!ends.length) {   // a whole ball or ring: straight out from the centre, or from the middle of the tube
      const c = S.type === 'sphere' ? S.c : V.add(S.c, V.mul(w, S.R / rho));
      put(i, V.add(c, V.mul(V.norm(V.sub(p, c)), prof2.r)));
    } else if (rho < 10 * tol) put(i, S.type === 'cone' ? V.add(o, V.mul(d, now[1])) : V.add(o, V.mul(d, Math.sign(h) * prof2.r)));
    else {
      const a = angle(w), [u0, u1] = [endAt(0, a), endAt(1, a)], s = Math.min(1 - 1e-4, Math.max(1e-4, (share([rho, h]) - u0) / (u1 - u0)));
      put(i, place(now[0] + s * (now[1] - now[0]), V.mul(w, 1 / rho)));
    }
  }
  if (S.type === 'torus') for (const i of [...inner, ...rim]) if (!(V.dot(onAxis(at3(newP, i)).w, onAxis(at3(P, i)).w) > 0) || !(onAxis(at3(newP, i)).rho > 10 * tol)) stop('gone');

  const { pos, tris } = S.type === 'cone' ? { pos: newP, tris: null } : finer(ctx, P, I, newP, W, prof2, rim);
  if (turnedOver(P, I, newP, W)) stop('folds');
  const volume0 = ctx.body.volume();
  const { body, cut, touch, verts, triVerts } = rebuildWall(ctx, B, W, pos, movedV, { fail, say: (k) => { stop(k === 'touches' ? 'cut' : k); }, tol, wallTris: tris, own: true });
  if (swallows(P, I, W, verts, triVerts, movedV)) stop('cuts');

  // the named surfaces: the face's own, and the bounds of the faces beside it
  const changes = new Map(), np = (i) => at3(newP, i), points = (list) => [...new Set(list.flatMap((ti) => [I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]]))].map(np);
  for (const name of W.names) for (const { oid, k } of byName.get(name) || []) {
    const s = ctx.toolSurfs.get(oid)[k];
    if (s.type !== S.type || !sameSurface(surfOfFace(s), S, tol * 10, size)) continue;
    const rec = S.type === 'cone' ? { ...s, axis: { ...s.axis, o: V.add(s.axis.o, V.mul(d, -out / S.k)) } } : { ...s, r: prof2.r };
    changes.set(oid + ':' + k, rec.within || rec.span ? widen(rec, points(wall), tol) : rec);
  }
  for (const e of ends) for (const j of e.faces) for (const { oid, k } of byName.get(B.faces[j].name) || []) {
    const s = changes.get(oid + ':' + k) || ctx.toolSurfs.get(oid)[k];
    if (s.type === B.faces[j].type && (s.within || s.span)) changes.set(oid + ':' + k, widen(s, points(e.tris), tol));
  }
  putSurfs(ctx, changes);

  // what the panel and the arrow show: a ball's diameter, the thickness of a ring, the circle of a cone that changes most (the wide one when
  // both change alike); the arrow stands half way up the face
  const mid = ends.length ? (now[0] + now[1]) / 2 : S.type === 'sphere' ? Math.PI / 2 : 0, from = place(mid, x), foot = S.type === 'torus' ? V.add(o, V.mul(x, S.R)) : o;
  const dir = V.mul(S.type === 'cone' ? V.norm(V.sub(x, V.mul(d, S.k))) : V.norm(V.sub(from, foot)), sign);
  const circles = ends.map((e, n) => [2 * e.was[0], 2 * news[n][0]]).sort((a, b) => (Math.abs(Math.abs(b[1] - b[0]) - Math.abs(a[1] - a[0])) > tol * 10 ? Math.abs(b[1] - b[0]) - Math.abs(a[1] - a[0]) : b[0] - a[0]));
  const [d0, d2] = S.type === 'cone' ? circles[0] : [2 * S.r, 2 * prof2.r];
  return { body, checked: cut === false && touch === false, wall: { face: ref.name, kind: sign > 0 ? 'boss' : 'hole', type: S.type, d0, d: d2, c: [...foot], axis: [...d], arm: { at: from, dir }, volume0 } };
}

/** The face's triangles with every side that spans too much of the arc halved, on the new surface. → { pos, tris: [{ tri, like }] | null } */
function finer(ctx, P, I, newP, W, prof2, rim) {
  const { S, axis: { o, d }, onAxis, wall } = W, ball = S.type === 'sphere';
  const spread = (A, a, b) => {   // the part of the arc a side spans; on a ball also the angle seen from its centre, where a facet's diagonal is the longer
    const p = at3(A, a), q = at3(A, b), [u, v] = [p, q].map((z) => { const { rho, h } = onAxis(z); return Math.atan2(h, rho - (S.R || 0)); }), part = Math.abs(((u - v + 3 * Math.PI) % TAU) - Math.PI);
    return ball ? Math.max(part, Math.acos(Math.max(-1, Math.min(1, V.dot(V.norm(V.sub(p, S.c)), V.norm(V.sub(q, S.c)))))) / 1.5) : part;
  };
  const key = (a, b) => (a < b ? ek(a, b) : ek(b, a)), sides = (tris) => { const m = new Map(); for (const { tri } of tris) for (let k = 0; k < 3; k++) { const a = tri[k], b = tri[(k + 1) % 3], e = m.get(key(a, b)); if (e) e.n++; else m.set(key(a, b), { a, b, n: 1 }); } return [...m].filter(([, e]) => e.n === 2); };
  let tris = wall.map((ti) => ({ tri: [I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]], like: ti })), most = 1.05 * TAU / (ctx.part.resolution || 64);
  for (const [, { a, b }] of sides(tris)) most = Math.max(most, 1.05 * spread(P, a, b));   // never coarser than it was, nor than the Curves setting
  let pos = newP, extra = [], done = true;
  for (let pass = 0; pass < 6; pass++) {
    const mids = new Map();
    for (const [k, { a, b }] of sides(tris)) if (!(rim.has(a) && rim.has(b)) && spread(pos, a, b) > most) {
      const m = V.mul(V.add(at3(pos, a), at3(pos, b)), 0.5), c = ball ? S.c : V.add(o, V.mul(V.norm(onAxis(m).w), S.R)), q = V.add(c, V.mul(V.norm(V.sub(m, c)), prof2.r));
      mids.set(k, newP.length / 3 + extra.length / 3); extra.push(...q);
    }
    if (!mids.size) break;
    done = false;
    pos = new Float64Array(newP.length + extra.length); pos.set(newP); pos.set(extra, newP.length);
    tris = tris.flatMap(({ tri, like }) => {
      const m = [0, 1, 2].map((k) => mids.get(key(tri[k], tri[(k + 1) % 3]))), n = m.filter((x) => x !== undefined).length;
      if (!n) return [{ tri, like }];
      if (n === 3) return [[tri[0], m[0], m[2]], [m[0], tri[1], m[1]], [m[2], m[1], tri[2]], [m[0], m[1], m[2]]].map((x) => ({ tri: x, like }));
      const s = n === 1 ? m.findIndex((x) => x !== undefined) : (m.findIndex((x) => x === undefined) + 1) % 3;   // turned so that its first side is a halved one
      const [a, b, c] = [tri[s], tri[(s + 1) % 3], tri[(s + 2) % 3]], ab = m[s], bc = m[(s + 1) % 3];
      return (n === 1 ? [[a, ab, c], [ab, b, c]] : [[ab, b, bc], [a, ab, bc], [a, bc, c]]).map((x) => ({ tri: x, like }));
    });
  }
  return { pos, tris: done ? null : tris };
}

/** Is a triangle of the face now inside out, or one of a round wall or cone beside it turned over? A real fold. (Flat faces are cut out again.) */
function turnedOver(P, I, newP, W) {
  const cross = (A, ti) => { const [a, b, c] = [0, 1, 2].map((k) => at3(A, I[ti * 3 + k])); return V.cross(V.sub(b, a), V.sub(c, a)); };
  const least = 1e-6 * W.wall.reduce((s, ti) => s + V.len(cross(P, ti)), 0) / W.wall.length;   // a needle's normal means nothing
  // (an opened file's mesh has triangles standing on edge on a ball: only one that clearly looks the wrong way counts)
  const over = (ti, n) => { const b = cross(newP, ti); return V.len(b) > least && V.dot(n, b) < -0.1 * V.len(n) * V.len(b); };
  return W.wall.some((ti) => over(ti, V.mul(away(W.S, W.axis.d, W.onAxis(V.mul([0, 1, 2].reduce((s, k) => V.add(s, at3(newP, I[ti * 3 + k])), [0, 0, 0]), 1 / 3))), W.sign)))
    || W.ends.some((e) => !e.flat && e.tris.some((ti) => { const a = cross(P, ti); return V.len(a) > least && over(ti, a); }));
}

/** The face can go clean past a hollow or a separate body without cutting it, which the checks for cuts do not see: is a closed shell
 *  that stays now on the other side of the shell the face is on? */
function swallows(P, I, W, Q, J, movedV) {
  const shells = (list) => { const p = new Map(), find = (x) => { let r = x; while (p.has(r)) r = p.get(r); while (p.has(x)) { const n = p.get(x); if (n !== r) p.set(x, r); x = n; } return r; }; for (let k = 0; k < list.length; k += 3) for (const m of [1, 2]) { const a = find(list[k]), b = find(list[k + m]); if (a !== b) p.set(a, b); } return find; };
  const was = shells(I), mine = was(I[W.wall[0] * 3]), stay = new Map();
  for (const i of new Set(I)) if (was(i) !== mine && !movedV.has(i)) { const k = was(i); (stay.get(k) || stay.set(k, []).get(k)).push(at3(P, i)); }
  if (!stay.size) return false;
  const now = shells(J), at = new Map(), key = (p) => p.map(Math.fround).join();
  for (const i of new Set(J)) at.set(key(at3(Q, i)), now(i));
  const gone = new Set([...stay.values()].map((l) => at.get(key(l[0])))), old = I.filter((_, k) => was(I[k - k % 3]) === mine), young = J.filter((_, k) => !gone.has(now(J[k - k % 3])));
  return [...stay.values()].some((l) => { const pts = l.slice(0, 9); return pts.filter((p) => insideMesh(p, P, old) !== insideMesh(p, Q, young)).length * 2 > pts.length; });
}
