/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * rim-corners.js: where two rounded edges of one rim meet (MW.1668; DOM-free).
 *
 * At a corner that points out of the face (an outside corner) the two edge cuts, each as long as its edge, overlap and make a
 * mitre by themselves. At a corner that points into the face (an inside corner) each stops at the corner point and leaves a
 * square of the rim sharp. Two ways to finish it:
 *   mitred  both cuts carry on past the corner and only what BOTH would take is taken: h(x) = the smaller of the two depths,
 *           which is the mitre, straight walls or round ones alike;
 *   swept   the round's section turns about the upright line where the two walls meet (a ball rolling round that line).
 *
 * An end = { key (piece), P, d (unit tangent from P into the edge), convex, reach, faces: [{ name, n, u (into the face, square
 * to the edge), square (the other side of the edge is square to this face), poly: [[w, z]] section in that frame, touch: the
 * rounding curve alone, from one tangent point to the other }], ext(len, loop, face) → the section `loop` carried len past P }.
 */
import * as V from './vec.js';

/** Pairs of ends that meet at a corner of a shared flat face. → [{ a, b, fa, fb, inside }] in a fixed order. */
export function cornerPairs(ends) {
  const tol = 1e-6 * Math.max(1, ...ends.map((e) => V.len(e.P)));
  const out = [], seen = new Set();
  ends.forEach((a, i) => {
    if (seen.has(i)) return;
    const here = ends.map((e, j) => j).filter((j) => V.len(V.sub(ends[j].P, a.P)) <= tol);
    here.forEach((j) => seen.add(j));
    if (here.length !== 2) return;   // three or more picked edges at a point are not a rim corner
    const b = ends[here[1]];
    if (a.key === b.key || a.convex !== b.convex || Math.abs(V.dot(a.d, b.d)) > 1 - 1e-7) return;
    for (const fa of a.faces) {
      const fb = b.faces.find((f) => f.name === fa.name && V.dot(f.n, fa.n) > 1 - 1e-6);
      if (!fb) continue;
      const s = V.dot(fa.u, b.d), q = V.dot(fb.u, a.d);
      if (s > 1e-6 && q > 1e-6) out.push({ a, b, fa, fb, inside: false });
      else if (s < -1e-6 && q < -1e-6) out.push({ a, b, fa, fb, inside: true });
      else continue;
      return;
    }
  });
  const p = (x) => x.a.P;
  return out.sort((x, y) => p(x)[2] - p(y)[2] || p(x)[1] - p(y)[1] || p(x)[0] - p(y)[0]);
}

/** The unit tangent of an edge from its end `p` into it: the chord of a line, the circle's tangent for an arc (by three points). */
function leaving(e, p, q) {
  const chord = V.norm(V.sub(q, p));
  if (e.type === 'line' || !e.at) return chord;
  const u = V.sub(e.at, p), v = V.sub(q, p), n = V.cross(u, v), nn = V.dot(n, n);
  if (!(nn > 1e-18 * V.dot(u, u) * V.dot(v, v))) return chord;
  const c = V.mul(V.add(V.mul(V.cross(v, n), V.dot(u, u)), V.mul(V.cross(n, u), V.dot(v, v))), 1 / (2 * nn));   // the centre, from p
  let t = V.norm(V.cross(n, c));
  if (V.dot(t, V.sub(e.at, p)) < 0) t = V.mul(t, -1);
  return t;
}

/** How many of the picked edges' meetings are inside corners and outside corners, told from the faces' outlines alone (for the
 *  Exact Solids engine, which has no mesh here). edges = every edge ({ a, b, at, type, of: [{ row: { type, n } }, …] });
 *  picked = the chosen ones. An arc counts in the outline as its two chords. → { inside, outside } */
export function cornersByOutline(edges, picked) {
  let inside = 0, outside = 0;
  const same = (p, q) => V.len(V.sub(p, q)) <= 1e-6 * Math.max(1, V.len(p));
  const seen = [];
  for (const e of picked) for (const p of [e.a, e.b]) {
    if (same(e.a, e.b) || seen.some((q) => same(q, p))) continue;
    seen.push(p);
    const here = picked.filter((x) => !same(x.a, x.b) && (same(x.a, p) || same(x.b, p)));
    if (here.length !== 2) continue;
    const face = here[0].of.find((f) => f && f.row.type === 'plane' && here[1].of.includes(f));
    if (!face) continue;
    const [d1, d2] = here.map((x) => leaving(x, p, same(x.a, p) ? x.b : x.a));
    if (Math.abs(V.dot(d1, d2)) > 1 - 1e-6) continue;
    // a point just inside the angle between the two edges: it lies on the face at an outside corner, off it at an inside one
    const step = 1e-4 * Math.min(...here.map((x) => V.len(V.sub(x.b, x.a))));
    const at = V.add(p, V.mul(V.norm(V.add(d1, d2)), step)), x = d1, y = V.norm(V.cross(face.row.n, x));
    const tilt = V.norm(V.add(x, V.mul(y, 0.4142)));   // a ray along no edge of a square outline
    const side = V.norm(V.cross(face.row.n, tilt));
    const uv = (q) => [V.dot(V.sub(q, at), tilt), V.dot(V.sub(q, at), side)];
    let odd = false;
    for (const ed of edges.filter((ed) => ed.of.includes(face) && ed.of[0] !== ed.of[1] && !same(ed.a, ed.b))) {
      const pts = ed.type !== 'line' && ed.at ? [ed.a, ed.at, ed.b] : [ed.a, ed.b];
      for (let i = 1; i < pts.length; i++) {
        const s = uv(pts[i - 1]), t = uv(pts[i]);
        if ((s[1] > 0) !== (t[1] > 0) && s[0] + (t[0] - s[0]) * -s[1] / (t[1] - s[1]) > 0) odd = !odd;
      }
    }
    if (odd) outside++; else inside++;
  }
  return { inside, outside };
}

/** The solid that finishes one inside corner as a mitre: what both carried-on cuts hold. `T` = the kernel's keeper. */
export function mitrePiece(pair, T) {
  const { a, b } = pair;
  const c = Math.max(-1, Math.min(1, V.dot(a.d, b.d))), sin = Math.sqrt(1 - c * c);
  const reach = Math.max(...[pair.fa, pair.fb].flatMap((f) => f.poly.map((p) => p[0])));
  const len = reach * (1 + c) / sin * 1.02 + 1e-3 * reach;   // w · cot(α/2): how far the crease runs back
  return T(a.ext(len, widened(pair.fa, len), pair.fa).intersect(b.ext(len, widened(pair.fb, len), pair.fb)));
}

/** The section carried on past the corner: past the wall's line (w < 0) it takes the full depth, so that where the walls meet
 *  at less than a right angle nothing between the two is left standing: h(x) = h(the larger of the two distances, or 0). */
function widened(face, len) {
  let pts = face.touch;
  if (Math.abs(pts[0][1]) > Math.abs(pts[pts.length - 1][1])) pts = [...pts].reverse();   // from the face to the wall
  const deep = pts[pts.length - 1][1], up = -Math.sign(deep) * 0.01 * Math.abs(deep);
  return ccw([[-len, up], [pts[0][0], up], ...pts, [-len, deep]]);
}
function ccw(loop) {
  let area = 0;
  for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; area += p[0] * q[1] - q[0] * p[1]; }
  return area < 0 ? loop.reverse() : loop;
}

/** A straight piece's end as `ext`: the section in the frame (face.u, face.n) at P, run len back past P (and a hair into the piece). */
export function lineExt(M, T, P, d) {
  return (len, loop, face) => {
    const n = face.n, u = face.u, z = V.cross(u, n), over = 1e-3 * Math.min(...face.touch.map((p) => Math.abs(p[1])).filter((v) => v > 1e-9), len);
    const start = V.add(P, V.mul(d, V.dot(z, d) > 0 ? -len : over));
    return T(T(T(new M.CrossSection([loop], 'Positive')).extrude(len + over)).transform(V.basisMatrix(u, n, z, start)));
  };
}

/**
 * s-3329: the corners where THREE rounded edges meet, each pair on a flat face they share (a box's corner with its three edges
 * rounded). A ball of the radius rolling along the edges comes to rest there touching all three faces, so the corner is a patch of
 * that ball; the three edge cuts alone leave what the three cylinders have in common, which stands proud of it (a mitred corner).
 * Taken: plain circular rounds of ONE radius, all three edges convex or all three concave, three faces, each edge long enough to
 * hold the ball. An end also carries r (its radius), plain (a circular round, not kept, not two-sized), len (its edge's length)
 * and arc (the round's own points across the edge, from one face to the other, anywhere along it).
 * → [{ P, c (the ball's centre), r, convex, ends: [three ends], normals: [three face normals], along: [how far along each
 *     end's edge the ball's centre lies: the round of that edge starts there] }]
 */
export function ballCorners(ends) {
  const tol = 1e-6 * Math.max(1, ...ends.map((e) => V.len(e.P)));
  const out = [], seen = new Set();
  ends.forEach((a, i) => {
    if (seen.has(i)) return;
    const here = ends.map((e, j) => j).filter((j) => V.len(V.sub(ends[j].P, a.P)) <= tol);
    here.forEach((j) => seen.add(j));
    if (here.length !== 3) return;
    const three = here.map((j) => ends[j]), r = a.r;
    if (new Set(three.map((e) => e.key)).size !== 3 || !three.every((e) => e.plain && e.convex === a.convex && Math.abs(e.r - r) <= 1e-9 * r)) return;
    const normals = [];
    for (const e of three) for (const f of e.faces) if (!normals.some((n) => V.dot(n, f.n) > 1 - 1e-9)) normals.push(f.n);
    if (normals.length !== 3) return;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) if (three[p].faces.filter((f) => three[q].faces.some((g) => V.dot(f.n, g.n) > 1 - 1e-9)).length !== 1) return;
    // the centre: r from each face, inside the material at a convex corner (s = −1), outside it at a concave one
    const [n0, n1, n2] = normals, det = V.dot(n0, V.cross(n1, n2)), s = a.convex ? -1 : 1;
    if (Math.abs(det) < 1e-9) return;
    const k = s * r / det, c = V.add(a.P, V.mul(V.add(V.add(V.cross(n1, n2), V.cross(n2, n0)), V.cross(n0, n1)), k));
    // each edge reaches at least as far as the ball's centre
    const along = three.map((e) => V.dot(V.sub(c, e.P), e.d));
    if (!three.every((e, q) => along[q] > 1e-9 * r && along[q] <= e.len * (1 + 1e-9))) return;
    out.push({ P: a.P, c, r, convex: a.convex, ends: three, normals, along });
  });
  // an edge with a ball at both ends must hold both
  const room = new Map();
  for (const k of out) k.ends.forEach((e, q) => room.set(e.key, (room.get(e.key) || 0) + k.along[q]));
  return out.filter((k) => k.ends.every((e) => room.get(e.key) <= e.len * (1 + 1e-9)));
}
/** The edges (by key) whose two balls leave no length for the edge's own round: the two corner pieces take all of that edge's cut. */
export function ballSpent(corners) {
  const room = new Map(), len = new Map();
  for (const k of corners) k.ends.forEach((e, q) => { room.set(e.key, (room.get(e.key) || 0) + k.along[q]); len.set(e.key, e.len); });
  return new Set([...room.keys()].filter((key) => room.get(key) >= len.get(key) * (1 - 1e-9)));
}
/**
 * What the three edge cuts must still give up at such corners: at each, the block between the corner point and the three planes
 * square to the edges at the ball's centre, less the ball. Cut at a convex corner, added at a concave one. Corners that share
 * their ball (an edge exactly as long as its two rounds' ends take: a plate rounded at half its thickness has ONE ball for the top
 * and bottom corner of each upright edge, a cube rounded at half its edge one for all eight) make one piece, so no two pieces
 * meet face to face. → [{ piece, convex, c, r, at: [corner points] }]
 */
export function ballPieces(corners, M, T) {
  const groups = [], spent = ballSpent(corners);
  for (const k of corners) {
    const g = groups.find((x) => x.convex === k.convex && Math.abs(x.r - k.r) <= 1e-9 * k.r && V.len(V.sub(x.c, k.c)) <= 1e-7 * k.r);
    if (g) g.list.push(k); else groups.push({ c: k.c, r: k.r, convex: k.convex, list: [k] });
  }
  const out = [];
  for (const g of groups) {
    const { c, r } = g, s = g.convex ? -1 : 1, eps = 0.01 * r, blocks = [], on = [];
    for (const { P, ends, normals } of g.list) {
      // the six planes n·p ≤ h: the faces (pushed a little past, so the Boolean never meets them face to face) and the ends
      const planes = [...normals.map((n) => ({ n: V.mul(n, -s), h: V.dot(V.mul(n, -s), P) + eps })), ...ends.map((e) => ({ n: e.d, h: V.dot(e.d, c) }))];
      const pts = [];
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) for (let k = j + 1; k < 6; k++) {
        const a = planes[i], b = planes[j], d = planes[k], det = V.dot(a.n, V.cross(b.n, d.n));
        if (Math.abs(det) < 1e-9) continue;
        const p = V.mul(V.add(V.add(V.mul(V.cross(b.n, d.n), a.h), V.mul(V.cross(d.n, a.n), b.h)), V.mul(V.cross(a.n, b.n), d.h)), 1 / det);
        if (planes.every((q) => V.dot(q.n, p) <= q.h + 1e-7 * r)) pts.push(p);
      }
      if (pts.length < 4) continue;
      blocks.push(T(M.Manifold.hull(pts)));
      // points of the ball's patch: along each edge the round's OWN points, carried to the plane where that round ends (so the
      // patch meets the three rounds point for point), and points between them
      const rim = ends.map((e) => e.arc.map((p) => V.add(p, V.mul(e.d, V.dot(V.sub(c, p), e.d)))));
      for (const a of rim) on.push(...a);
      // … and the same points a little way into each edge (with the centre), so the ball's piece comes out THROUGH the block's
      // end faces: with only the points on those faces the two would end on the same plane there, and a Boolean may then leave
      // a skin of no thickness between the ball and its edge's round
      // (not into an edge the balls take whole: its two blocks are one there)
      ends.forEach((e, q) => { if (spent.has(e.key)) return; const step = V.mul(e.d, 2e-3 * r); on.push(V.add(c, step)); for (const p of rim[q]) on.push(V.add(p, step)); });
      const t = normals.map((n) => V.mul(n, -s)), m = Math.max(3, ...rim.map((a) => a.length - 1));
      for (let i = 1; i < m; i++) for (let j = 1; i + j < m; j++) on.push(V.add(c, V.mul(V.norm(V.add(V.add(V.mul(t[0], i), V.mul(t[1], j)), V.mul(t[2], m - i - j))), r)));
    }
    if (!blocks.length) continue;
    const block = blocks.length === 1 ? blocks[0] : T(M.Manifold.union(blocks));
    out.push({ piece: T(block.subtract(T(M.Manifold.hull([c, ...on])))), convex: g.convex, c, r, at: g.list.map((k) => k.P) });
  }
  return out;
}

/** Why a sweep cannot be made at this corner: 'square' (a wall leans) | 'same' (the two sections differ) | null. */
export function sweptProblem(pair) {
  const { fa, fb } = pair;
  if (!fa.square || !fb.square) return 'square';
  const box = (poly) => [Math.max(...poly.map((p) => p[0])), Math.min(...poly.map((p) => p[1])), Math.max(...poly.map((p) => p[1]))];
  const x = box(fa.poly), y = box(fb.poly), tol = 1e-6 * Math.max(...x.map(Math.abs));
  const ends = (f) => [f.touch[0], f.touch[f.touch.length - 1]].map((p) => [p[0], p[1]]).sort((p, q) => p[0] - q[0]);
  const same = x.every((v, i) => Math.abs(v - y[i]) <= tol) && ends(fa).every((p, i) => p.every((v, k) => Math.abs(v - ends(fb)[i][k]) <= tol));
  return same ? null : 'same';
}

/** The swept corner: its solid and its face's points { piece, touch }. The section of the first edge turns about the corner line. */
export function sweptPiece(pair, M, T, segments) {
  const { a, fa, fb } = pair, n = fa.n;
  const from = V.dot(V.cross(fa.u, fb.u), n) > 0 ? fa : fb;
  const deg = Math.acos(Math.max(-1, Math.min(1, V.dot(fa.u, fb.u)))) * 180 / Math.PI;
  const loop = ccw(from.poly.map(([w, z]) => [Math.max(0, w), z]));
  const cs = T(new M.CrossSection([loop], 'Positive'));
  const solid = T(T(cs.revolve(segments, deg)).transform(V.basisMatrix(from.u, V.cross(n, from.u), n, a.P)));
  return { piece: solid, touch: from.touch };
}
