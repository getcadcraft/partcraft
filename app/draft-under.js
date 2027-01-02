/* SPDX-License-Identifier: Apache-2.0 */
/**
 * draft-under.js — Draft, Fill under round sides (0.16 MW.1737; DOM-free, mesh kernel). A round side that lies across the pull
 * direction is undercut below the line where it reaches the draft angle. The fill is what lies under that part of the side, down to
 * the neutral plane, inside the angle: from every point of it a cone opening against the pull, the draft angle its half angle. So its
 * walls touch the side along that line and run down at the angle. Named `<feature>.draft:<i>`.
 *
 * Under a cylinder, a cone or a sphere that fill is a convex hull: the side's lower points and, on the neutral plane, how far the
 * circles they throw (radius = height × tan angle) reach in each direction. A ring is not convex: its fill is one section, the same
 * hull taken in a plane through the axis, turned round the axis on the ring's own facets. What the side itself goes round (a bore, a
 * pocket) is taken out of the fill again, and a hole or a slot seen right through goes on down through it. The fill stops at an end of a cylinder, a cone or part of a ring, unless that end
 * faces down: then the end is undercut too and the fill runs on under it.
 */
import * as V from './vec.js';
import { weldIndex } from './geom-check.js';
import * as MF from './meshfaces.js';
import { planarGroupsMesh } from './faces.js';
import { findFace } from './brep.js';
import { t } from './i18n.js';

const ROUND = new Set(['cylinder', 'cone', 'sphere', 'torus']);
const TAU = 2 * Math.PI;
const across = (v, along) => V.sub(v, V.mul(along, V.dot(v, along)));   // v without its part along a unit direction
const normalOf = (q) => V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
const centroid = (q) => V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3);
const pointKey = (p) => p.map((v) => v.toFixed(6)).join();
const unique = (points) => [...new Map(points.map((p) => [pointKey(p), p])).values()];
const turnFrom = (from, to) => ((to - from) % TAU + TAU) % TAU;   // how far round from one angle to another, 0 … 2π
const past = (angle, from) => turnFrom(from + Math.PI, angle) - Math.PI;   // the same, −π … π

/** The body's triangles face by face, their corners in double precision, and who shares each edge. The mesh holds single precision;
 *  a fill hulled from rounded points leaves slivers of no area where it touches the body, and those would show as faces. */
function bodyMesh(ctx, B) {
  const P = B.mesh.positions, I = B.mesh.indices, exact = new Map();
  const key = (v) => Math.fround(v[0]) + ' ' + Math.fround(v[1]) + ' ' + Math.fround(v[2]);
  ctx.T(ctx.body.warp((v) => { exact.set(key(v), [v[0], v[1], v[2]]); }));   // warp moves nothing here: it shows each vertex
  const at = (i) => { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; return exact.get(key(p)) || p; };
  const tri = (ti) => [at(I[ti * 3]), at(I[ti * 3 + 1]), at(I[ti * 3 + 2])];
  const edgeKey = (ti, k) => { const i = I[ti * 3 + k], j = I[ti * 3 + (k + 1) % 3]; return i < j ? i + ' ' + j : j + ' ' + i; };
  const own = B.faces.map(() => []), edges = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (B.triFace[ti] >= 0) own[B.triFace[ti]].push(ti);
    for (let k = 0; k < 3; k++) { const e = edgeKey(ti, k), list = edges.get(e); if (list) list.push(ti); else edges.set(e, [ti]); }
  }
  const tris = (fi) => own[fi].map(tri);
  /** Every edge face fi shares with another face: the triangle there, its face, and the edge's two ends. */
  const rim = (fi) => own[fi].flatMap((a) => [0, 1, 2].flatMap((k) => edges.get(edgeKey(a, k)).filter((b) => B.triFace[b] !== fi)
    .map((b) => ({ q: tri(b), face: B.triFace[b], e: [at(I[a * 3 + k]), at(I[a * 3 + (k + 1) % 3])] }))));
  return { tris, rim, points: (fi) => unique(tris(fi).flat()) };
}

/** The part of a polygon on or above the neutral plane (h(p) >= 0). */
function above(poly, h) {
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], hp = h(p), hq = h(q);
    if (hp >= 0) out.push(p);
    if ((hp > 0 && hq < 0) || (hp < 0 && hq > 0)) out.push(V.add(p, V.mul(V.sub(q, p), hp / (hp - hq))));
  });
  return out;
}

/** The normals of the two flat walls under a cylinder (half angle 0) or cone on its side: the draft angle from the pull, and the side's
 *  own normal where they touch it (n · axis = −sin half). Empty when no line of the side reaches the angle. */
function wallNormals(axis, half, pull, a) {
  const up = V.dot(axis, pull), flat = across(axis, pull), len = V.len(flat);
  const c = (-Math.sin(half) - Math.sin(a) * up) / (Math.cos(a) * len);
  if (!(Math.abs(c) <= 1)) return [];
  const e = V.mul(flat, 1 / len), e2 = V.cross(pull, e), s = Math.sqrt(1 - c * c);
  return [s, -s].map((k) => V.add(V.mul(V.add(V.mul(e, c), V.mul(e2, k)), Math.cos(a)), V.mul(pull, Math.sin(a))));
}

/** For each direction in the neutral plane (in turn round the circle), the point whose circle reaches farthest there, thrown onto
 *  the plane: all that the hull needs of the circles, however many points the side has. The directions in between are asked too and
 *  their farthest points thrown along both neighbours, so that no corner of the hull is cut off. */
function reach(points, dirs, { h, thrown, tan, tol }) {
  const out = new Map(), lift = points.map((p) => h(p) * tan);
  const farthest = (u, onto) => {
    let best = -Infinity, far = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i], d = p[0] * u[0] + p[1] * u[1] + p[2] * u[2] + lift[i];
      if (d > best + tol) far = [p];
      else if (d >= best - tol) far.push(p);
      if (d > best) best = d;
    }
    for (const p of far) for (const v of onto) { const q = thrown(p, v); out.set(pointKey(q), q); }
  };
  dirs.forEach((u, i) => {
    farthest(u, [u]);
    const next = dirs[(i + 1) % dirs.length];
    for (const k of [1, 2, 3]) farthest(V.norm(V.add(V.mul(u, 4 - k), V.mul(next, k))), [u, next]);
  });
  return [...out.values()];
}

const middleOf = (points) => points.reduce((sum, p) => sum.map((v, k) => v + p[k] / points.length), points[0].map(() => 0));

/** Points of a section drawn `by` toward their middle: a hull of the side's own corners lies on the part, or a rounding error
 *  outside it far from the origin, and taking the part from it would then leave slivers that pass for rooms in the side. */
function inward(points, by) {
  const mid = middleOf(points);
  return points.map((p) => { const l = Math.hypot(...p.map((v, k) => v - mid[k])); return l > by ? p.map((v, k) => v + (mid[k] - v) * by / l) : p; });
}

/** The flat faces beside a side that stand along the pull, or lean back from it, with all of the side behind them: the fill
 *  stops at them. */
function flatsBeside(B, body, fi, rim, pull, tol) {
  const points = body.points(fi);
  return [...new Set(rim.map((r) => r.face))].map((c) => B.faces[c]).filter((g) => g?.type === 'plane' && g.n
    && V.dot(g.n, pull) > -1e-6 && V.dot(g.n, pull) < 1 - 1e-6 && points.every((p) => V.dot(V.sub(p, g.o), g.n) < tol));
}

/** A point to hull with some of a side's lower points, so that the fill reaches into the part: their middle, drawn `by` toward the middle
 *  of the side, but not below the neutral plane. Points that all lie on one flat face or facet (the end of a tilted cylinder, where the
 *  neutral plane cuts through that end) hull to a fill that only touches the part there, and the union can leave a slit of no width
 *  between the two. The side and all that is under it are convex together, so the point adds nothing outside the part. */
function intoSide(points, side, height, by) {
  const from = middleOf(points), to = middleOf(side), at = (k) => from.map((v, i) => v + (to[i] - v) * k);
  const share = Math.min(1, by / Math.hypot(...to.map((v, i) => v - from[i]))), low = height(at(share));
  return at(low < 0 ? share * height(from) / (height(from) - low) : share);
}

/** Do all the points lie on one straight line, or on one spot? */
function inLine(points, tol) {
  const from = points[0], off = points.map((p) => p.map((v, k) => v - from[k])), far = off.reduce((m, v) => (Math.hypot(...v) > Math.hypot(...m) ? v : m)), long = Math.hypot(...far);
  return long < tol || off.every((v) => { const k = v.reduce((sum, x, i) => sum + x * far[i], 0) / long ** 2; return Math.hypot(...v.map((x, i) => x - k * far[i])) < tol; });
}

/** Where a flat face that faces down goes through the neutral plane between its edges with a side: the two ends of that line, as far as
 *  the edges reach (that face is under the fill too, also where the edge across it lies below the plane). [] where it does not. */
function crossing(points, n, pull, h) {
  const along = V.cross(n, pull), out = [];
  for (const p of points) for (const q of points) if (h(p) > 0 && h(q) < 0) out.push(V.add(p, V.mul(V.sub(q, p), h(p) / (h(p) - h(q)))));
  const far = (k) => out.reduce((m, p) => (k * V.dot(V.sub(p, m), along) > 0 ? p : m), out[0]);
  return out.length ? [far(1), far(-1)] : [];
}

/** The corners of the convex hull of points in a plane, counter-clockwise. */
function outline(points, tol) {
  const list = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const left = (o, p, q) => ((p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])) / Math.hypot(q[0] - o[0], q[1] - o[1]);
  const chain = (run) => {
    const out = [];
    for (const p of run) {
      while (out.length > 1 && !(left(out.at(-2), out.at(-1), p) > tol)) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...chain(list), ...chain(list.reverse())];
}

/** A ring's meridians, in turn round its axis: the angles its facets end on, all round, whatever has been cut off it. A facet faces
 *  the axis, or away from it, halfway between its two meridians, so its normal tells where they are; a corner that a cut leaves
 *  does not. `faced`: [angle, weight] of every triangle's normal; `corners`: the angles of the corners on the true surface. */
function ringFacets(faced, corners, res) {
  const mids = [];
  for (const [w, weight] of faced.sort((x, y) => x[0] - y[0])) {
    const last = mids.at(-1);
    if (last && w - last.w < 1e-4) last.weight += weight; else mids.push({ w, weight });
  }
  if (mids.length > 1 && mids[0].w + TAU - mids.at(-1).w < 1e-4) mids[0].weight += mids.pop().weight;
  const usual = mids.map((m) => m.weight).sort((x, y) => x - y)[mids.length >> 1];
  const kept = mids.filter((m) => m.weight > 0.01 * usual).map((m) => m.w);
  const step = kept.length > 1 ? kept.map((w, i) => turnFrom(w, kept[(i + 1) % kept.length])).sort((x, y) => x - y)[kept.length >> 1] : TAU / res;
  const ends = kept.flatMap((w) => [turnFrom(0, w - step / 2), turnFrom(0, w + step / 2)]).map((w) => (w > TAU - 1e-4 ? 0 : w))
    .sort((x, y) => x - y).filter((w, i, all) => !i || w - all[i - 1] > 1e-4);
  const exact = (w) => corners.find((c) => Math.abs(past(c, w)) < 1e-4) ?? w;   // a corner's own angle where one is there
  const meridians = ends.flatMap((w, i) => {
    const gap = turnFrom(w, ends[(i + 1) % ends.length]), n = Math.max(1, Math.ceil(gap / step - 0.05));
    return Array.from({ length: n }, (_, k) => (k ? turnFrom(0, w + gap * k / n) : turnFrom(0, exact(w))));
  }).map((w) => (w > TAU - 1e-4 ? 0 : w)).sort((x, y) => x - y);
  return { meridians, step };
}

/** A section, its corners [radius, height] counter-clockwise, turned round an axis through the given angles: one closed solid. A
 *  Mesh holds single precision, so warp puts each corner back where it was worked out. */
function turnedSolid(ctx, section, angles, at, tol, middle) {
  const points = [], tris = [];
  const rows = section.map(([r, up]) => {
    if (r > tol) return angles.map((w) => points.push(V.sub(at(r, w, up), middle)) - 1);
    const onAxis = points.push(V.sub(at(0, 0, up), middle)) - 1;
    return angles.map(() => onAxis);
  });
  rows.forEach((row, j) => {
    const next = rows[(j + 1) % rows.length];
    angles.forEach((_, k) => {
      const m = (k + 1) % angles.length;
      for (const [a, b, c] of [[row[k], row[m], next[m]], [row[k], next[m], next[k]]]) if (a !== b && b !== c && c !== a) tris.push(a, b, c);
    });
  });
  const near = (p) => [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])].join(), exact = new Map(points.map((p) => [near(p), p]));
  const rough = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(points.flat()), triVerts: Uint32Array.from(tris) })));
  return ctx.T(ctx.T(rough.warp((v) => { const p = exact.get(near(v)); if (p) { v[0] = p[0]; v[1] = p[1]; v[2] = p[2]; } })).translate(middle));
}

/** The pieces that touch, to be hulled together: one hull round two pieces apart (the two legs of an arch) would fill between them.
 *  Edges against one face that faces down count as touching, that face being under the fill all over. */
function joined(pieces) {
  const up = new Map();
  const root = (k) => { while (up.has(k)) { const p = up.get(k); if (up.has(p)) up.set(k, up.get(p)); k = p; } return k; };
  for (const x of pieces) {
    const keys = [...x.pts.map(pointKey), ...(x.face === undefined ? [] : ['face ' + x.face])];
    for (const k of keys) { const one = root(keys[0]), two = root(k); if (one !== two) up.set(two, one); }
  }
  const out = new Map();
  for (const x of pieces) { const r = root(pointKey(x.pts[0])); if (!out.has(r)) out.set(r, []); out.get(r).push(...x.pts); }
  return [...out.values()].map(unique);
}

/** The flat end past a side that ends in a rounding or a chamfer: walk the faces met at that end, for as long as they stay inside
 *  the side and past its end, to a flat face across it. null when the side runs on into another shape, or has no flat end. */
function flatEnd(B, body, fi, start, inside, isEnd) {
  const seen = new Set([fi]), queue = [...start];
  let found = null;
  while (queue.length) {
    const c = queue.pop();
    if (seen.has(c)) continue;
    seen.add(c);
    if (c < 0 || !body.points(c).every(inside)) return null;
    if (isEnd(B.faces[c])) found ||= B.faces[c];
    else for (const r of body.rim(c)) queue.push(r.face);
  }
  return found;
}

/** The blends at one end of a cylinder or a cone: the round faces on its own axis met at that end (a rounding, a chamfer), and the
 *  flat face across the axis that they lead to: the end cap, or the wall that a boss stands on. → { faces: [index], flat } */
function endBlends(B, body, fi, near, axis, o, tol) {
  const own = (g) => (g?.type === 'torus' || g?.type === 'cone') && g.axis && Math.abs(V.dot(V.norm(g.axis.d), axis)) > 1 - 1e-6
    && V.len(across(V.sub(g.axis.o, o), axis)) < tol;
  const seen = new Set([fi]), queue = [...near], faces = [];
  let flat = null;
  while (queue.length) {
    const c = queue.pop();
    if (c < 0 || seen.has(c)) continue;
    seen.add(c);
    const g = B.faces[c];
    if (own(g)) { faces.push(c); for (const r of body.rim(c)) queue.push(r.face); } else if (g?.type === 'plane' && g.n && Math.abs(V.dot(g.n, axis)) > 1 - 1e-6) flat ||= g;
  }
  return { faces, flat: faces.length ? flat : null };
}

/** Where the fill under a cylinder or a cone stops. Each end is a flat face the side runs into (square or slanted), a rounding or
 *  chamfer with a flat face past it (the side is carried on to that face, or what of the blend faces down is filled under too), a
 *  blend into a wall (filled under on its own, as far as the wall), a point, or none of these (another shape takes over: stop where
 *  the side does). An end that faces down is undercut itself, so nothing stops the fill there.
 *  → { cuts: planes to stop at, extend: what carries the side's points on, cover: the corners of the faces it is carried to,
 *      more: faces whose lower part is under the fill too, roots: blends into walls } */
function axisEnds({ B, body, fi, fc, rim, axis, pull, tol }) {
  const points = body.points(fi), cuts = [], extend = [], cover = [], more = [], roots = [];
  const radius = (p) => V.len(across(V.sub(p, fc.axis.o), axis));
  for (const e of [axis, V.mul(axis, -1)]) {
    const along = (p) => V.dot(V.sub(p, fc.axis.o), e);
    const end = points.reduce((m, p) => Math.max(m, along(p)), -Infinity);
    const caps = [...new Set(rim.map((r) => r.face))].map((c) => B.faces[c])
      .filter((g) => g?.type === 'plane' && g.n && V.dot(g.n, e) > 0.1 && points.every((p) => V.dot(V.sub(p, g.o), g.n) < tol));
    if (caps.length) { cuts.push(...caps.filter((g) => V.dot(g.n, pull) > -1e-6)); continue; }
    const near = rim.filter((r) => r.e.every((p) => along(p) > end - tol)).map((r) => r.face);
    const wide = points.reduce((m, p) => (along(p) > end - tol ? Math.max(m, radius(p)) : m), 0);
    if (wide <= tol) continue;   // a point, a cone's tip: the fill runs round it at the angle
    const blend = endBlends(B, body, fi, near, axis, fc.axis.o, tol);
    if (blend.flat && V.dot(blend.flat.n, e) < 0) {
      roots.push({ faces: blend.faces, e, along, end, wall: blend.flat });
      cuts.push({ n: e, o: V.add(fc.axis.o, V.mul(e, end)), root: true });
      continue;
    }
    const flat = blend.flat || flatEnd(B, body, fi, near, (p) => along(p) > end - tol && radius(p) < wide + tol, (g) => g?.type === 'plane' && g.n && V.dot(g.n, e) > 0.999);
    const n = flat ? flat.n : e, down = V.dot(n, pull) < -1e-6, to = flat ? along(flat.o) : end;
    const carried = !down && to > end + tol && Math.abs(V.dot(e, pull)) < 0.5;   // the rounding's lower half is undercut: the side runs on under it
    if (!carried && blend.faces.length) more.push(...blend.faces, ...(down && flat ? [B.faces.indexOf(flat)] : []));
    if (down) continue;
    if (carried) {
      const on = fc.type === 'cone' ? (p) => V.add(fc.axis.o, V.mul(V.sub(p, fc.axis.o), to / end)) : (p) => V.add(p, V.mul(e, to - end));
      extend.push((p) => (along(p) > end - tol ? on(p) : null));
      cover.push(body.points(B.faces.indexOf(flat)));
    }
    cuts.push({ n, o: flat ? flat.o : V.add(fc.axis.o, V.mul(e, end)), name: flat?.name });
  }
  return { cuts, extend, cover, more, roots };
}

/** The same for part of a ring: the arcs round its axis that the side covers (a cut through a ring's top leaves the arc whole;
 *  only where nothing of the side is left does an arc end), and the flat faces at their ends. An end with a rounding or a chamfer
 *  is carried round to the flat face past it.
 *  → { arcs: what the fill keeps to (null: all round), cuts: the end faces, to name the fill's ends by, trims: those to stop at } */
function ringEnds({ B, body, fi, fc, tris, rim, foot, radial, angle, tube, X, Y, pull, tol }) {
  const spans = tris.map((q) => {
    const mid = angle(centroid(q)), off = q.filter((p) => V.len(radial(p)) > tol).map((p) => past(angle(p), mid)), low = Math.min(0, ...off);
    return [turnFrom(0, mid + low), Math.max(0, ...off) - low];
  });
  const arcs = [], cuts = [];
  for (const [a, w] of spans.sort((x, y) => x[0] - y[0])) {
    const last = arcs.at(-1);
    if (last && a <= last.b + 1e-5) last.b = Math.max(last.b, a + w); else arcs.push({ a, b: a + w });
  }
  while (arcs.length > 1 && arcs.at(-1).b >= arcs[0].a + TAU - 1e-5) { const last = arcs.pop(); arcs[0].a = last.a - TAU; arcs[0].b = Math.max(arcs[0].b, last.b - TAU); }
  const holdsAxis = (g) => g?.type === 'plane' && g.n && Math.abs(V.dot(g.n, pull)) < 1e-6 && Math.abs(V.dot(V.sub(foot, g.o), g.n)) < tol;
  const points = body.points(fi);
  const trims = [...new Set(rim.map((r) => r.face))].map((c) => B.faces[c])
    .filter((g) => g?.type === 'plane' && g.n && !holdsAxis(g) && V.dot(g.n, pull) > -1e-6 && points.every((p) => V.dot(V.sub(p, g.o), g.n) < tol));
  cuts.push(...trims);
  if (arcs.length === 1 && arcs[0].b - arcs[0].a >= TAU - 1e-5) return { arcs: null, cuts, trims };
  for (const arc of arcs) for (const way of [-1, 1]) {
    const q = way < 0 ? arc.a : arc.b, out = (at) => V.mul(V.add(V.mul(X, -Math.sin(at)), V.mul(Y, Math.cos(at))), way);
    const beyond = (p) => past(angle(p), q) * way;
    const near = rim.filter((r) => r.e.every((p) => Math.abs(beyond(p)) < 1e-4)).map((r) => r.face);
    let cap = near.map((c) => B.faces[c]).find((g) => holdsAxis(g) && V.dot(g.n, out(q)) > 0.999);
    if (!cap) {
      cap = flatEnd(B, body, fi, near, (p) => beyond(p) > -1e-4 && beyond(p) < Math.PI / 2 && tube(p) < fc.surf.r + tol,
        (g) => holdsAxis(g) && V.dot(g.n, out(angle(g.at))) > 0.999);
      const by = cap ? beyond(cap.at) : 0;
      if (by > 1e-6) { if (way < 0) arc.a -= by; else arc.b += by; }   // the ring is carried round to the flat face, under its rounding
    }
    if (cap) cuts.push(cap);
  }
  return { arcs, cuts, trims };
}

/** The fill's surfaces: the flat walls, the bottom, the round walls as cones, the ends it shares with the body, and what is left
 *  (under an end that faces down, beside a flat on an upright side) flat or curved. A triangle that no surface claims would go to a
 *  neighbour's face, so each is asked the same question that the faces will ask (meshfaces.js), and no looser one. */
function surfaces(solid, { cones, normals, caps, radial, pull, a, res, name }) {
  const gm = solid.getMesh(), np = gm.numProp, positions = new Float32Array(gm.vertProperties.length / np * 3);
  for (let i = 0; i < positions.length / 3; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = gm.vertProperties[i * np + k];
  const indices = new Uint32Array(gm.triVerts), { faceOf, groups } = planarGroupsMesh({ positions, indices });
  const at = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  const tri = (ti) => [at(indices[ti * 3]), at(indices[ti * 3 + 1]), at(indices[ti * 3 + 2])];
  const sag = 1.5 * (1 - Math.cos(Math.PI / Math.max(8, res)));
  const bb = solid.boundingBox(), near = 2e-6 * V.len(V.sub([...bb.max], [...bb.min])) + 1e-7;
  const lies = (surf, ti) => {
    const q = tri(ti), n = normalOf(q), len = V.len(n), longest = Math.max(...q.map((p, k) => V.len(V.sub(q[(k + 1) % 3], p))));
    return MF.onSurface(surf, q, len > 1e-6 * longest * longest ? V.mul(n, 1 / len) : null, near, sag);   // a needle's normal says nothing
  };
  const list = groups.map((g) => {
    const mid = centroid(tri(g.tris[0])), found = { n: g.n, o: tri(g.tris[0])[0], tris: g.tris };
    const cone = cones.findIndex((c) => V.dot(g.n, V.norm(radial(mid))) * c.sign > 0.5 && Math.abs(V.dot(g.n, pull) - Math.sin(a)) < 0.2
      && g.tris.every((ti) => lies(c.surf(''), ti)));
    if (cone >= 0) return { ...found, kind: 'cone', i: cone };
    const wall = normals.findIndex((m) => V.dot(g.n, m) > Math.cos(Math.PI / 180));
    if (wall >= 0) return { ...found, kind: 'wall', i: wall };
    if (V.dot(g.n, pull) < -1 + 1e-6) return { ...found, kind: 'bottom' };
    if (caps.some((c) => c.name && g.tris.every((ti) => lies(MF.plane(c.name, c.n, c.o), ti)))) return { ...found, kind: 'cap' };
    return { ...found, kind: 'left', smooth: false };
  });
  // what is left and runs smoothly into more of it is one curved side; a flat piece on its own is a flat face
  const seen = new Map(), bend = Math.cos(Math.min(1.2, 1.6 * TAU / Math.max(8, res)));
  for (let ti = 0; ti < indices.length / 3; ti++) for (let k = 0; k < 3; k++) {
    const u = indices[ti * 3 + k], v = indices[ti * 3 + (k + 1) % 3], key = u < v ? u + ' ' + v : v + ' ' + u, other = seen.get(key);
    if (other === undefined) { seen.set(key, ti); continue; }
    const one = list[faceOf[ti]], two = list[faceOf[other]];
    if (one !== two && one.kind === 'left' && two.kind === 'left' && V.dot(one.n, two.n) > bend) one.smooth = two.smooth = true;
  }
  // the planes of one group: one where all its triangles lie on it, else each triangle's own (the chain of nearly flat ones bends)
  const planes = (label, x) => {
    const one = MF.plane(label, x.n, x.o);
    if (x.tris.every((ti) => lies(one, ti))) return [one];
    return x.tris.map((ti) => { const q = tri(ti), n = normalOf(q); return MF.plane(label, V.len(n) > 0 ? V.norm(n) : x.n, q[0]); });
  };
  const walls = [], rest = [], names = new Map();
  const named = (slot) => names.get(slot) || names.set(slot, name()).get(slot);
  normals.forEach((m, i) => list.filter((x) => x.kind === 'wall' && x.i === i).forEach((x) => walls.push(...planes(named('wall' + i), x))));
  list.filter((x) => x.kind === 'bottom').forEach((x) => rest.push(...planes(named('bottom'), x)));
  cones.forEach((c, i) => { if (list.some((x) => x.kind === 'cone' && x.i === i)) walls.push(c.surf(named('cone' + i))); });
  caps.forEach((c) => { if (c.name) rest.push(MF.plane(c.name, c.n, c.o)); });
  list.forEach((x, j) => {
    if (x.kind !== 'left') return;
    if (x.smooth) rest.push(...planes(named('curved'), x).map((p) => ({ ...p, curved: true })));
    else rest.push(...planes(named('flat' + j), x));
  });
  return { walls, rest };
}

/** The separate pieces of a solid: all of them, and those with some volume. A fill that lies against the part can leave closed
 *  shells of no volume in the sum, which are no pieces. */
function pieces(ctx, solid) {
  const all = solid.decompose().map((x) => ctx.T(x)), bb = solid.boundingBox();
  const least = 1e-12 * Math.max(1, V.len(V.sub([...bb.max], [...bb.min]))) ** 3;
  return { all, real: all.filter((x) => Math.abs(x.volume()) > least) };
}

/** The body without those shells. compose joins like a union, which would fill a cavity (a shell turned inside out): the cavities
 *  are cut out again after it. */
function dropShells(ctx, body) {
  const { all, real } = pieces(ctx, body);
  if (!real.length || real.length === all.length) return body;
  const solid = ctx.T(ctx.M.Manifold.compose(real.filter((x) => x.volume() > 0)));
  return real.filter((x) => x.volume() < 0).reduce((left, shell) => ctx.T(left.subtract(flipped(ctx, shell))), solid);
}

/** A cavity's shell as a solid: each triangle's corners the other way round, its face's number and run as they were. */
function flipped(ctx, shell) {
  const gm = shell.getMesh(), triVerts = gm.triVerts.slice();
  for (let i = 0; i < triVerts.length; i += 3) triVerts.set([triVerts[i + 2], triVerts[i + 1]], i + 1);
  const { numProp, vertProperties, faceID, runIndex, runOriginalID } = gm;
  return ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp, vertProperties, triVerts, faceID, runIndex, runOriginalID })));
}

/** The needles of a closed mesh taken out: a triangle of no height, one corner on its own longest edge, goes, and what lies across that
 *  edge is split at that corner. In single precision a needle faces any way at all; the library, which tidies every mesh it is given by
 *  the way its triangles face, can then fold whole faces over. `list`: { v: its three corners, id, run }, changed in place. → how many */
function splitNeedles(list, at, tol) {
  const owner = new Map(), edge = (a, b) => a + ' ' + b;   // each edge, one way round → its triangle, or null where two have it
  for (const x of list) x.v.forEach((a, k) => { const e = edge(a, x.v[(k + 1) % 3]); owner.set(e, owner.has(e) ? null : x); });
  const todo = new Map(), look = (x) => {   // a needle's longest edge: where it starts, and its length
    const q = x.v.map(at), long = q.map((p, k) => V.len(V.sub(q[(k + 1) % 3], p))), k = long.indexOf(Math.max(...long));
    if (V.len(normalOf(q)) < tol * long[k]) todo.set(x, { k, long: long[k] }); else todo.delete(x);
  };
  list.forEach((x) => look(x));
  let split = 0;
  for (let steps = 10 * todo.size; todo.size && steps > 0; steps--) {
    let x = null;   // the longest first: what a step leaves is shorter
    for (const [y, { long }] of todo) if (!x || long > todo.get(x).long) x = y;
    const { k } = todo.get(x), [a, b, c] = [0, 1, 2].map((i) => x.v[(k + i) % 3]), y = owner.get(edge(b, a)), d = y?.v.find((v) => v !== a && v !== b);
    todo.delete(x);
    if (!y || d === c || owner.get(edge(a, b)) !== x || owner.has(edge(c, d)) || owner.has(edge(d, c))) continue;
    owner.delete(edge(a, b));
    owner.delete(edge(b, a));
    Object.assign(x, { v: [c, a, d], id: y.id, run: y.run });
    y.v = [c, d, b];
    for (const z of [x, y]) {
      z.v.forEach((v, i) => { const e = edge(v, z.v[(i + 1) % 3]); if (owner.get(e) !== null) owner.set(e, z); });
      look(z);
    }
    split++;
  }
  return split;
}

/** The triangles that fold flat with their corners numbered by `number`: → { flat: those with two corners in one, pairs: [[two that
 *  then lie back to back, the sides of a slit of no width]] }. */
function foldedFlat(list, number) {
  const flat = [], pairs = [], seen = new Map();
  for (const x of list) {
    const [a, b, c] = x.v.map(number);
    if (a === b || b === c || c === a) { flat.push(x); continue; }
    const key = [a, b, c].sort((p, q) => p - q).join(), turn = (a < b) + (b < c) + (c < a);   // 2 one way round, 1 the other
    const other = seen.get(key);
    if (other && other.turn !== turn) { pairs.push([other.x, x]); seen.delete(key); } else seen.set(key, { x, turn });
  }
  return { flat, pairs };
}

/** The body with points that lie on one spot made one, and with what that folds flat taken out: triangles of no size, and two
 *  lying back to back, the sides of a slit of no width; needles go too. The booleans here work on faces lying almost on one another and
 *  can leave all three, which the geometry check reads as loose pieces. Faces keep their numbers and runs. */
function closeUp(ctx, body, off) {
  const bb = body.boundingBox(), tol = 4e-7 * Math.max(1, off, V.len(V.sub([...bb.max], [...bb.min])));   // past the check's own weld
  const gm = body.getMesh(), { numProp, vertProperties, triVerts, faceID, runIndex, runOriginalID } = gm;
  const points = new Float64Array(vertProperties.length / numProp * 3);
  for (let i = 0; i < points.length; i++) points[i] = vertProperties[(i - i % 3) / 3 * numProp + i % 3];
  const at = (i) => [points[3 * i], points[3 * i + 1], points[3 * i + 2]], first = Array.from({ length: points.length / 3 }, (_, i) => i);
  let list = [], changed = false;
  for (let t = 0, run = 0; t < triVerts.length / 3; t++) {
    while (runIndex[run + 1] <= 3 * t) run++;
    list.push({ v: [...triVerts.subarray(3 * t, 3 * t + 3)], id: faceID[t], run });
  }
  // Points are made one along the mesh's own edges and across a slit, not wherever two sheets lie on one spot: an edge that four
  // triangles share can be joined up crosswise by the library, which then folds whole faces over.
  const spot = weldIndex(points, first, tol).I;
  const root = (i) => { while (first[i] !== i) i = first[i] = first[first[i]]; return i; };
  const unite = (i, j) => { if (spot[i] === spot[j]) { const p = root(i), q = root(j); first[Math.max(p, q)] = Math.min(p, q); } };
  for (let round = 0; round < 4; round++) {   // splitting a needle can lay two triangles back to back
    for (const { v } of list) v.forEach((i, k) => unite(i, v[(k + 1) % 3]));
    for (const [x, y] of foldedFlat(list, (i) => spot[i]).pairs) for (const i of x.v) for (const j of y.v) unite(i, j);
    for (const x of list) x.v = x.v.map(root);
    const { flat, pairs } = foldedFlat(list, (i) => i), gone = new Set([...flat, ...pairs.flat()]);
    list = list.filter((x) => !gone.has(x));
    if (!(splitNeedles(list, at, tol / 2) + gone.size)) break;   // tol / 2: past the library's own tolerance
    changed = true;
  }
  if (!changed) return body;
  list.sort((x, y) => x.run - y.run);
  const starts = new Uint32Array(runIndex.length), area = list.reduce((sum, x) => sum + V.len(normalOf(x.v.map(at))) / 2, 0);
  for (const x of list) starts[x.run + 1] += 3;
  for (let run = 1; run < starts.length; run++) starts[run] += starts[run - 1];   // where each run now begins
  let closed;
  try {
    closed = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp, vertProperties, triVerts: Uint32Array.from(list.flatMap((x) => x.v)), faceID: Uint32Array.from(list, (x) => x.id), runIndex: starts, runOriginalID })));
  } catch { return body; }   // the surface would pinch: the body as it was
  // no point has moved by more than tol: where the volume or the area has changed by more than that gives, it is another body
  const same = () => Math.abs(closed.volume() - body.volume()) <= tol * body.surfaceArea() && Math.abs(closed.surfaceArea() - area) <= 1e-6 * area;
  return closed.status() === 'NoError' && !closed.isEmpty() && same() ? closed : body;
}

/** The draft's tools for f.kind 'under': one solid to add. `B` = the body's faces at this step; `fail` throws in words. */
export function draftUnder(f, ctx, { B, neutral, pull, fail }) {
  if (!(f.angle > 0)) fail(t('kernel.mesh.draft_under_angle'));
  if (Math.abs(V.dot(neutral.n, pull)) < 1 - 1e-6) fail(t('kernel.mesh.draft_under_square'));
  const a = f.angle * Math.PI / 180, tan = Math.tan(a);
  const h = (p) => V.dot(V.sub(p, neutral.o), pull);
  const thrown = (p, u) => { const up = Math.max(0, h(p)); return V.add(V.sub(p, V.mul(pull, up)), V.mul(u, up * tan)); };   // p's circle, on the plane
  const res = ctx.part.resolution || 64, steps = 4 * Math.ceil(Math.max(48, res) / 4);
  const uniform = Array.from({ length: steps }, (_, i) => i * TAU / steps);
  const bb = ctx.body.boundingBox();
  const off = Math.max(...[...bb.min, ...bb.max].map(Math.abs));   // single precision is coarser far from the origin
  const body = bodyMesh(ctx, B), walls = [], rest = [], seen = new Set();
  // the tolerances go by the size of the picked sides: what stands elsewhere in the body has no say in how closely they are filled
  const span = f.faces.map((ref) => findFace(B.faces, ref)).filter((i) => i >= 0).flatMap((i) => body.points(i));
  const reachOf = (k) => span.reduce((m, p) => [Math.min(m[0], p[k]), Math.max(m[1], p[k])], [Infinity, -Infinity]);
  const size = span.length ? Math.max(1, Math.hypot(...[0, 1, 2].map((k) => reachOf(k)[1] - reachOf(k)[0]))) : 1;
  const tol = 1e-7 * size, flatTol = 1e-5 * size + 4e-7 * off;
  let count = 0;
  const name = () => `${f.id}.draft:${count++}`;   // i18n-ignore: face names (identifiers)
  const middle = V.mul(V.add([...bb.min], [...bb.max]), 0.5);   // hulls are taken about here: far from the origin they collapse
  const hull = (points) => ctx.T(ctx.T(ctx.M.Manifold.hull(points.map((p) => V.sub(p, middle)))).translate(middle));
  const union = (list) => (list.length === 1 ? list[0] : ctx.T(ctx.M.Manifold.union(list)));
  const behind = (solid, c) => ctx.T(solid.trimByPlane(V.mul(c.n, -1), -V.dot(c.o, c.n)));
  const under = (q) => { const n = normalOf(q); return V.dot(n, pull) <= (Math.sin(a) + 1e-6) * V.len(n); };   // leans less than the angle

  // What the picked sides go round may hold rooms. A passage open along the pull (a hole or a slot that is seen right through)
  // goes on down through the fill to the neutral plane. Of the other rooms, one with part over it and none under it (a flat or a
  // groove in the underside) is room under the part, and is filled; any other stays open (a bore, a pocket from above). Where
  // the fill would then cover a mouth of an open room, as of a hole drilled in from the side, the draft is refused.
  const X0 = V.norm(V.cross(pull, Math.abs(pull[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Y0 = V.cross(pull, X0), near = Math.max(1e-3 * size, 4 * flatTol);
  const against = (v, d) => ctx.T(ctx.T(v.translate(V.mul(d, near))).intersect(ctx.body)).volume() > 0.05 * near * Math.cbrt(v.volume()) ** 2;
  const moved = (solid, to) => ctx.T(solid.warp((p) => { const q = to([p[0], p[1], p[2]]); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }));
  // v's outline seen along Z (X, Y, Z right-handed, from o), drawn along Z from v's near end, or from `from`, to its far end, or
  // to `to`. The ends run a little past v, so that no skin of fill stays on a mouth.
  const shadow = (v, [X, Y, Z], o, from, to) => {
    const flat = moved(v, (p) => { const q = V.sub(p, o); return [V.dot(q, X), V.dot(q, Y), V.dot(q, Z)]; }), box = flat.boundingBox();
    const lo = from ?? box.min[2] - near, hi = to ?? box.max[2] + near;
    if (!(hi > lo)) return [];
    const outline = ctx.T(ctx.T(ctx.T(flat.project()).simplify(flatTol / 4)).offset(2e-6 * size, 'Miter'));   // off the walls it copies by a hair, so no folds
    if (!(outline.area() > near * near)) return [];   // seen edge-on, a skin has no outline to draw
    const drawn = ctx.T(ctx.T(ctx.M.Manifold.extrude(outline, hi - lo)).translate([0, 0, lo]));
    return [moved(drawn, (p) => V.add(o, V.add(V.add(V.mul(X, p[0]), V.mul(Y, p[1])), V.mul(Z, p[2]))))];
  };
  const farthest = (solid, d) => { const b = solid.boundingBox(); return Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => V.dot(V.sub([0, 1, 2].map((k) => (i >> k & 1 ? b.max : b.min)[k]), middle), d))); };
  const footprint = (v) => ctx.T(moved(v, (p) => { const q = V.sub(p, middle); return [V.dot(q, X0), V.dot(q, Y0), V.dot(q, pull)]; }).project());
  /** An outline of footprint() drawn along the pull again, from height lo to hi. */
  const stood = (outline, lo, hi) => moved(ctx.T(ctx.T(ctx.M.Manifold.extrude(outline, hi - lo)).translate([0, 0, lo])), (p) => V.add(middle, V.add(V.add(V.mul(X0, p[0]), V.mul(Y0, p[1])), V.mul(pull, p[2]))));
  /** Where a passage breaks out of the side: each part of it at the side's outline, and the way the outline faces there. */
  const mouths = (column, shape) => {
    const at = ctx.T(footprint(column).intersect(ctx.T(shape.subtract(ctx.T(shape.offset(-near, 'Miter'))))));
    if (!(at.area() > 0.1 * near * near)) return [];
    const edges = shape.toPolygons().flatMap((poly) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]));
    return at.decompose().map((x) => ctx.T(x)).flatMap((piece) => {
      const corners = piece.toPolygons().flat(), ways = [];   // the outline's normals the piece lies on, those within 45° as one (a curved mouth is one way out, a corner two)
      for (const [p, q] of edges) {
        const e = [q[0] - p[0], q[1] - p[1]], l2 = e[0] * e[0] + e[1] * e[1];
        if (!(l2 > 0) || !corners.some((c) => { const k = Math.max(0, Math.min(1, ((c[0] - p[0]) * e[0] + (c[1] - p[1]) * e[1]) / l2)); return Math.hypot(c[0] - p[0] - k * e[0], c[1] - p[1] - k * e[1]) < near; })) continue;
        const l = Math.sqrt(l2), n = [e[1] / l, -e[0] / l], way = ways.find((w) => (w.n[0] * n[0] + w.n[1] * n[1]) / Math.hypot(...w.n) > 0.7);
        if (way) way.n = [way.n[0] + n[0] * l, way.n[1] + n[1] * l];
        else ways.push({ n: [n[0] * l, n[1] * l] });
      }
      // each way takes only what faces it: the rest of a piece round a corner would clear strips beside the other way
      return ways.filter((w) => Math.hypot(...w.n) > 0).map((w) => {
        const n = [w.n[0] / Math.hypot(...w.n), w.n[1] / Math.hypot(...w.n)], rim = ctx.T(shape.subtract(ctx.T(shape.translate([-n[0] * near, -n[1] * near]))));
        return { piece: ctx.T(piece.intersect(rim)), d: V.norm(V.add(V.mul(X0, n[0]), V.mul(Y0, n[1]))) };
      }).filter((m) => m.piece.area() > 0.1 * near * near);
    });
  };
  /** The passages along the pull through `env`: where it is seen right through, each drawn down to the neutral plane at the
   *  outline of what of `env` is outside the part there (the hole's own wall, so that the part's faces stay where they are). */
  const passages = (env, shape) => {
    const seen = footprint(ctx.T(ctx.body.intersect(env))), hair = 2 * flatTol + 1e-4 * size;
    const see = ctx.T(ctx.T(ctx.T(shape.subtract(seen)).offset(-4 * flatTol, 'Miter')).offset(4 * flatTol, 'Miter'));   // no slivers along the outline
    const lo = V.dot(V.sub(neutral.o, middle), pull) - near, hi = farthest(env, pull) + near, outside = ctx.T(env.subtract(ctx.body));
    return see.decompose().map((x) => ctx.T(x)).filter((x) => x.area() > near * near && hi > lo).flatMap((x) => {
      const through = ctx.T(outside.intersect(stood(ctx.T(x.offset(hair, 'Miter')), lo, hi)));
      return through.volume() > 0 ? shadow(through, [X0, Y0, pull], neutral.o, -near) : [];
    });
  };
  // taken a hair wider where the body is, so that the part's own faces stay where the fill meets or clears them
  const grown = (list, within = ctx.body, hair = 1e-4 * size) => {
    const one = union(list);
    const wider = union([one, ...[0, 1, 2].flatMap((k) => [hair, -hair].map((d) => ctx.T(one.translate([0, 1, 2].map((i) => (i === k ? d : 0))))))]);
    return within ? union([one, ctx.T(wider.intersect(within))]) : wider;
  };
  const picked = [], shut = [];   // each side's fill with its rooms that stay open
  for (const ref of f.faces) {
    const fi = findFace(B.faces, ref);
    if (fi < 0) fail(t('model.brep_design.draft_face_gone', { face: ref.name }));
    if (seen.has(fi)) continue;
    seen.add(fi);
    const fc = B.faces[fi];
    if (!ROUND.has(fc.type)) fail(t(fc.type === 'plane' ? 'kernel.mesh.draft_under_flat' : 'kernel.mesh.draft_under_freeform', { face: ref.name }));
    const axis = fc.type === 'sphere' ? null : V.norm(fc.axis.d), upright = !!axis && Math.abs(V.dot(axis, pull)) > Math.cos(0.5 * Math.PI / 180);
    const ring = fc.type === 'torus';
    if (ring && !upright) fail(t('kernel.mesh.draft_under_ring', { face: ref.name }));
    const turned = fc.type === 'sphere' || upright;   // the walls go round the pull direction: a cone, or two for a ring
    const centre = fc.type === 'sphere' ? fc.surf.c : fc.axis.o, foot = V.sub(centre, V.mul(pull, h(centre)));
    const X = axis && !upright ? V.norm(V.cross(pull, axis)) : V.norm(V.cross(pull, Math.abs(pull[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Y = V.cross(pull, X);
    const radial = (p) => across(V.sub(p, foot), pull);
    const tube = (p) => V.len(V.sub(p, V.add(fc.surf.c, V.mul(V.norm(across(V.sub(p, fc.surf.c), axis)), fc.surf.R))));   // from a ring's middle circle
    const angle = (p) => Math.atan2(V.dot(radial(p), Y), V.dot(radial(p), X));
    const dir = (q) => V.add(V.mul(X, Math.cos(q)), V.mul(Y, Math.sin(q)));
    // out of the round side: from its centre, its axis, or the middle circle of the ring's tube
    const outward = (p) => {
      if (fc.type === 'sphere') return V.sub(p, fc.surf.c);
      const rad = across(V.sub(p, fc.axis.o), axis);
      return ring ? V.sub(p, V.add(fc.surf.c, V.mul(V.norm(rad), fc.surf.R))) : rad;
    };
    // the lower part of the side: what leans less than the draft angle, above the neutral plane
    const tris = body.tris(fi), rim = body.rim(fi), low = [];
    let out = 0;
    for (const q of tris) {
      const n = normalOf(q), len = V.len(n), mid = centroid(q);
      out += V.dot(n, V.norm(outward(mid)));
      if (len > 1e-12 * size * size && V.dot(n, pull) <= (Math.sin(a) + 1e-6) * len) low.push({ pts: above(q, h), mid });
    }
    if (!(out > 0)) fail(t('kernel.mesh.draft_under_hole', { face: ref.name }));
    const end = ring ? ringEnds({ B, body, fi, fc, tris, rim, foot, radial, angle, tube, X, Y, pull, tol: flatTol })
      : axis ? axisEnds({ B, body, fi, fc, rim, axis, pull, tol: flatTol }) : { cuts: [], extend: [], cover: [] };
    for (const c of end.more || []) for (const q of body.tris(c)) if (under(q)) low.push({ pts: above(q, h), mid: centroid(q) });
    // an edge against a face that faces down is under the fill too, since that face is undercut itself (the upper rim of a tilted
    // cylinder's lower end, which the side's own lower part does not reach)
    for (const r of rim) {
      const n = normalOf(r.q);
      if (V.dot(n, pull) < -1e-6 * V.len(n)) low.push({ pts: above(r.e, h), mid: V.mul(V.add(r.e[0], r.e[1]), 0.5), face: r.face });
    }
    for (const face of ring ? [] : new Set(rim.map((r) => r.face))) {   // not under a ring: a line across it goes over its middle
      const g = B.faces[face];
      if (g?.type !== 'plane' || !g.n || V.dot(g.n, pull) > -1e-6) continue;
      const pts = crossing(unique(rim.filter((r) => r.face === face).flatMap((r) => r.e)), g.n, pull, h);
      const more = pts.filter((p) => !low.some((x) => x.face === face && x.pts.some((q) => V.len(V.sub(p, q)) < flatTol)));   // a rim that crosses the plane there has it already
      if (more.length) low.push({ pts: more, mid: middleOf(more), face });
    }
    const pieces = low.filter((x) => x.pts.length);
    if (!pieces.length) fail(t('kernel.mesh.draft_under_nothing', { face: ref.name }));
    if (turned && !ring) end.cuts.push(...flatsBeside(B, body, fi, rim, pull, flatTol));   // a flat down a round side ends it
    const carried = (points) => [...points, ...end.extend.flatMap((on) => points.map(on).filter(Boolean))];
    // The fill. A ring's is one section turned round its axis; any other is the hull of the side's lower points with the points of
    // the neutral plane that their circles reach. `spread`: [radius, height] of those lower points, for the round walls.
    const normals = axis && !upright ? wallNormals(axis, fc.type === 'cone' ? Math.atan(fc.surf.k) : 0, pull, a) : [];
    const side = body.points(fi);
    // all of the side's hull and all that is under it, down to the neutral plane
    const beneath = (points) => hull([...points, ...points.filter((p) => h(p) > 0).map((p) => V.sub(p, V.mul(pull, h(p))))]);
    let solid, around, exact, clean, swept, lean = tan, spread = [];   // around: all that lies inside the side itself, to find its rooms
    // hung: some of the fill meets the side along one edge only, where a flat face that faces down begins. It gets no point inside the
    // part: that would hold a loose wall on by a thread, and the count of the pieces at the end would not see it
    let hung = false;
    if (ring) {
      const faced = tris.flatMap((q) => {
        const n = normalOf(q), flat = across(n, pull);
        if (!(V.len(n) > 1e-9 * size * size && V.len(flat) > 0.02 * V.len(n))) return [];
        const at = angle(centroid(q)), off = past(Math.atan2(V.dot(flat, Y), V.dot(flat, X)), at);
        return [[turnFrom(0, at + off - Math.PI * Math.round(off / Math.PI)), V.len(n)]];
      });
      const corners = body.points(fi).filter((p) => Math.abs(tube(p) - fc.surf.r) < 1e-6 * size + 4e-7 * off).map((p) => turnFrom(0, angle(p)));
      const { meridians, step } = ringFacets(faced, corners, res);
      const below = (w) => { let i = 0, j = meridians.length; while (i < j) { const m = (i + j) >> 1; if (meridians[m] <= turnFrom(0, w)) i = m + 1; else j = m; } return i; };
      lean = tan / Math.cos(step / 2);   // the wall's facets lean at the draft angle, so their edges, on the meridians, a little more
      // p in a plane through the axis: the radius that the facet holding it has on its meridians, and its height
      const section = (p) => {
        const i = below(angle(p)) % meridians.length, from = meridians.at(i - 1), half = turnFrom(from, meridians[i]) / 2;
        return [V.len(radial(p)) * Math.cos(past(angle(p), from + half)) / Math.cos(half), h(p)];
      };
      const revolved = (points) => turnedSolid(ctx, outline(unique(points), tol), meridians, (r, w, up) => V.add(V.add(foot, V.mul(dir(w), r)), V.mul(pull, up)), tol, middle);
      for (const x of pieces) for (const p of x.pts) {
        const [r, high] = section(p), up = Math.max(0, high);
        spread.push([r, up], [r + up * lean, 0]);
        if (r > up * lean) spread.push([r - up * lean, 0]); else spread.push([0, 0], [0, up - r / lean]);   // the inner wall meets the axis
      }
      const whole = unique(side.map(section)), lower = pieces.flatMap((x) => x.pts).map(section);
      hung = lower.every((p) => Math.hypot(p[0] - lower[0][0], p[1] - lower[0][1]) < flatTol);
      solid = (end.trims || []).reduce(behind, revolved(hung ? spread : [...spread, intoSide(lower, whole, ([, high]) => high, near)]));
      // facet by facet round the axis: what a cut has taken off the side is then not taken to be inside it
      const facets = (by_ = 0, made = hull) => {
        const by = new Map();
        for (const q of tris) { const i = below(angle(centroid(q))) % meridians.length; if (!by.has(i)) by.set(i, []); by.get(i).push(...q); }
        const drawn = (p) => { const o = outward(p), l = V.len(o); return l > by_ ? V.sub(p, V.mul(o, by_ / l)) : p; };
        return union([...by.values()].map((points) => made(unique(points).map(drawn))));
      };
      around = (end.trims || []).reduce(behind, revolved(inward(whole, flatTol)));
      exact = () => facets();
      swept = () => facets(0, beneath);
      clean = () => facets(flatTol / 8);
    } else {
      // round a sphere or an upright side the circles are thrown through every one of its corners too
      const own = turned ? body.points(fi).filter((p) => V.len(radial(p)) > tol).map(angle) : [];
      const dirs = [...new Set([...uniform, ...own].map((w) => turnFrom(0, w).toFixed(7)))].map(Number).sort((x, y) => x - y).map(dir);
      const aim = normals.map((m) => V.norm(across(m, pull)));   // the flat walls' directions: every point's circle is thrown in them
      const groups = joined(pieces).map((pts) => { const points = carried(pts); return { points, foot: reach(points, dirs, { h, thrown, tan, tol }), into: inLine(points, flatTol) ? [] : [intoSide(points, side, h, near)] }; });
      hung = groups.some((g) => !g.into.length);
      solid = union(groups.map((g) => hull([...g.points, ...g.into, ...g.foot, ...aim.flatMap((u) => g.points.map((p) => thrown(p, u)))])));
      for (const c of end.cuts) solid = behind(solid, c);
      for (const root of end.roots || []) {
        const { faces, e, along, wall } = root, start = body.points(fi).reduce((m, p) => Math.min(m, along(p)), Infinity);
        const back = Math.min(along(wall.o) - root.end, root.end - start);   // as far back along the side as the blend runs on past it
        const ends = pieces.flatMap((x) => x.pts).filter((p) => along(p) > root.end - flatTol);
        const points = unique([...faces.flatMap((c) => body.tris(c)).filter(under).flatMap((q) => above(q, h)), ...ends, ...ends.map((p) => V.sub(p, V.mul(e, back)))]);
        if (points.length < 4) continue;
        let part = behind(hull([...points, ...reach(points, dirs, { h, thrown, tan, tol }), ...aim.flatMap((u) => points.map((p) => thrown(p, u)))]), { n: e, o: wall.o });
        for (const c of end.cuts) if (!(c.root && V.dot(c.n, e) > 0.5)) part = behind(part, c);
        solid = union([solid, part]);
      }
      const whole = unique([...tris.flat(), ...end.cover.flat()]);
      const mid = middleOf(whole);
      exact = () => hull(whole);
      swept = () => beneath(whole);
      // drawn in (see inward) and kept within the side's own hull: toward the axis is not inward where the side meets a flat
      const drawn = (by) => ctx.T(hull(whole.map((p) => {
        const o = outward(p), l = V.len(o), along = axis ? V.dot(V.sub(p, mid), axis) : 0;
        const q = l > by ? V.sub(p, V.mul(o, by / l)) : p;
        return Math.abs(along) > by ? V.sub(q, V.mul(axis, by * Math.sign(along))) : q;
      })).intersect(exact()));
      around = drawn(flatTol);
      clean = () => drawn(flatTol / 8);
      spread = groups.flatMap((g) => g.points.map((p) => [V.len(radial(p)), h(p)]));
    }
    // part of a ring: nothing past its ends (`into`: by so much of a turn short of them)
    // long enough to pass all the fill: it leans out from a side that may stand high over the neutral plane
    const long = 4 * (1 + tan) * Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => V.len(V.sub([0, 1, 2].map((k) => (i >> k & 1 ? bb.max : bb.min)[k]), foot))));
    const wedges = (into) => (end.arcs || []).flatMap((arc, i) => {
      const next = end.arcs[(i + 1) % end.arcs.length], open = turnFrom(arc.b, next.a), parts = open > 1e-6 ? Math.ceil(open / (Math.PI / 2)) : 0;
      return Array.from({ length: parts }, (_, k) => {
        const far = (w) => V.add(foot, V.mul(dir(w), long)), up = V.mul(pull, long);
        // each runs a little into the next: two that only share a face can leave a sheet of no thickness between them
        const from = arc.b + open * k / parts - (k ? 0 : into), to = arc.b + open * (k + 1) / parts + (k + 1 < parts ? 0.1 : into);
        return hull([foot, far(from), far(to)].flatMap((p) => [V.add(p, up), V.sub(p, up)]));
      });
    });
    const without = (list, solid) => list.reduce((left, gap) => ctx.T(left.subtract(gap)), solid);
    const gaps = wedges(0);
    solid = without(gaps, solid);
    // the rooms in the side: see above
    // a skin left between the envelope and the side is no room: a room has some depth to it
    const least = 1e-6 * around.volume();
    const roomsIn = (m) => ctx.T(m.subtract(ctx.body)).decompose().map((x) => ctx.T(x)).filter((x) => x.volume() > least && 8 * x.volume() > near * x.surfaceArea());
    let rooms = roomsIn(without(gaps, around));
    // a ring's again, kept off its ends: whole where its exact shape, hulls side by side, can hold a sheet of no thickness
    const short = wedges(1e-4), drawnIn = ring ? rooms.map((x) => without(short, x)) : [];
    const gone = [], filled = [];
    let env = null;
    if (rooms.length) {   // taken again from the side's exact shape: its mouths are then on the side itself, no skin over them
      // by a hair inside: on its own facets the exact shape can leave doubled faces of no volume in a room, which tear the fill
      env = without(gaps, clean());
      const shape = footprint(env), columns = passages(env, shape);
      const fall = Math.max(0, ...body.points(fi).map(h)) * lean + near;   // how far the fill can stand out from the side
      for (const column of columns) {
        gone.push(column);
        // one that breaks out of the side is open there all the way down
        for (const { piece, d } of mouths(column, shape)) {
          const out = ctx.T(column.intersect(stood(ctx.T(piece.offset(near / 4, 'Miter')), V.dot(V.sub(neutral.o, middle), pull) - 2 * near, farthest(column, pull) + near)));
          if (out.volume() > 0) gone.push(...shadow(out, [pull, V.cross(d, pull), d], middle, undefined, farthest(out, d) + fall));
        }
      }
      rooms = roomsIn(columns.length ? ctx.T(env.subtract(union(columns))) : env);
    }
    for (const room of rooms) {
      const floor = against(room, V.mul(pull, -1));
      if (!floor && against(room, pull)) { filled.push(room); continue; }
      gone.push(room, ...drawnIn.filter((x) => ctx.T(x.intersect(room)).volume() > x.volume() / 2));
      shut.push({ room, outward, face: ref.name });
      // a mouth on a flat end is carried a hair past it, or a skin of no thickness can stay across it
      for (const c of end.cuts) {
        const Z = V.norm(c.n), X = V.norm(V.cross(Z, Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), o = V.dot(c.o, Z);
        const slab = ctx.T(ctx.T(room.trimByPlane(Z, o - near / 4)).trimByPlane(V.mul(Z, -1), -o - near / 4));
        if (slab.volume() > 0) gone.push(...shadow(slab, [X, V.cross(Z, X), Z], c.o, -near, near));
      }
    }
    if (filled.length) {   // as far as the side goes, which the envelope drawn in stops short of, and all that is under
      const all = grown(filled, union([ctx.body, exact()]), 2 * flatTol + 1e-4 * size);
      // drawn straight down from the room's top, an outline wider than the room is up there (under the feet of an arch that leans)
      // would stand out beside the side: only what is under the side stays
      const drawn = shadow(all, [X0, Y0, pull], neutral.o, 0).map((x) => {
        const room = swept();
        return ctx.T(x.subtract(grown([room], null))).volume() > near ** 3 ? ctx.T(x.intersect(room)) : x;
      });
      solid = union([solid, all, ...drawn]);
    }
    // a room's edge is the part or the drawn-in shape: grown all round, no film of fill stays on a mouth
    // the rooms themselves first: the union of shifted copies lying almost on one another can leave a sliver inside one
    if (gone.length) solid = ctx.T(ctx.T(solid.subtract(union(gone))).subtract(grown(gone, null)));
    // the fill stops at the neutral plane, as what reaches round a root's blend might not
    if (h(middle) - farthest(solid, V.mul(pull, -1)) < -flatTol) solid = ctx.T(solid.trimByPlane(pull, V.dot(neutral.o, pull) - flatTol / 4));
    if (!(ctx.T(solid.subtract(ctx.body)).volume() > 1e-4 * fc.area)) fail(t('kernel.mesh.draft_under_nothing', { face: ref.name }));
    // the round walls as the surfaces they are: the widest reach (and, for a ring, the innermost) of the lower points, carried down
    let outer = 0, inner = Infinity;
    for (const [r, up] of spread) { outer = Math.max(outer, r + up * lean); inner = Math.min(inner, r - up * lean); }
    const cones = !turned ? [] : [
      { sign: 1, r: outer, k: lean, surf: (n) => MF.cone(n, V.add(foot, V.mul(pull, outer / lean)), V.mul(pull, -1), lean) },
      ...(ring ? [{ sign: -1, r: inner, k: lean, surf: (n) => MF.cone(n, V.add(foot, V.mul(pull, -inner / lean)), pull, lean) }] : []),
    ];
    picked.push({ solid, rooms: gone, hung, face: ref.name, surfaced: (part) => surfaces(part, { cones, normals, caps: end.cuts, radial, pull, a, res, name }) });
  }
  const carved = picked.map((side, i) => {   // one side's fill does not close another's rooms
    const theirs = picked.flatMap((o, j) => (j === i ? [] : o.rooms));
    return theirs.length ? ctx.T(side.solid.subtract(grown(theirs))) : side.solid;
  });
  // A room that stays open must not have the fill across its mouth: it is drawn outward to see, and what of the fill it then meets
  // right against itself covers it (farther off, as past the wall of a thin tube, is another matter). A thin skin there is cleared.
  const all = union(carved), skins = [];
  for (const { room, outward, face } of shut) {
    const wide = moved(room, (p) => { const o = outward(p), l = V.len(o); return l > 0 ? V.add(p, V.mul(o, 4 * near / l)) : p; });
    const over = ctx.T(ctx.T(ctx.T(wide.subtract(room)).subtract(ctx.body)).intersect(all));
    const against = over.decompose().map((x) => ctx.T(x)).filter((x) => x.volume() > near ** 3 && x.minGap(room, near) < near / 8);
    const covered = against.reduce((v, x) => v + x.volume(), 0);
    if (covered > 0.05 * near * Math.cbrt(room.volume()) ** 2) fail(t('kernel.mesh.draft_under_closed', { face }));
    if (covered > 20 * near ** 3) skins.push(wide);   // cleared clean through, not along the skin itself
  }
  const total = union(picked.map((side, i) => {   // then each side's faces are named
    const solid = skins.length ? ctx.T(carved[i].subtract(grown(skins))) : carved[i];
    const made = side.surfaced(solid);
    walls.push(...made.walls);
    rest.push(...made.rest);
    return solid;
  }));
  const holed = picked.find((o) => o.rooms.length)?.face, hung = picked.find((o) => o.hung)?.face;
  // a hole or a slot cut through a side can leave the wall across its mouth torn or hanging, or a closed cavity behind it:
  // each shows as a further piece (the fill itself reaches the side, but where it is hung on one edge)
  if (holed && pieces(ctx, ctx.T(ctx.body.add(total))).real.length > pieces(ctx, ctx.body).real.length) fail(t('kernel.mesh.draft_under_cut', { face: holed }));
  const loose = (solid) => solid.decompose().filter((x) => ctx.T(x).volume() > near ** 3).length;
  if (hung && loose(ctx.T(ctx.body.add(total))) > loose(ctx.body)) fail(t('kernel.mesh.draft_under_edge', { face: hung }));
  return { tools: [{ m: total, op: 'add', surfs: [...walls, ...rest], after: (body) => dropShells(ctx, closeUp(ctx, dropShells(ctx, body), off)) }] };
}
