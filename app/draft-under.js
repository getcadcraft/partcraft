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
 * hole, a slot) is taken out of the fill again. The fill stops at an end of a cylinder, a cone or part of a ring, unless that end
 * faces down: then the end is undercut too and the fill runs on under it.
 */
import * as V from './vec.js';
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

/** Points drawn a millionth of the way to their middle: a hull of the side's own corners lies exactly on the part, and taking the
 *  part from it would then leave fragments of no volume, thousands on a fine side, and thin tails to what the side goes round. */
function inward(points) {
  const mid = points.reduce((sum, p) => sum.map((v, k) => v + p[k] / points.length), points[0].map(() => 0));
  return points.map((p) => p.map((v, k) => mid[k] + (v - mid[k]) * (1 - 1e-6)));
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
function turnedSolid(ctx, section, angles, at, tol) {
  const points = [], tris = [];
  const rows = section.map(([r, up]) => {
    if (r > tol) return angles.map((w) => points.push(at(r, w, up)) - 1);
    const onAxis = points.push(at(0, 0, up)) - 1;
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
  return ctx.T(rough.warp((v) => { const p = exact.get(near(v)); if (p) { v[0] = p[0]; v[1] = p[1]; v[2] = p[2]; } }));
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

/** Where the fill under a cylinder or a cone stops. Each end is a flat face the side runs into (square or slanted), or a rounding or
 *  chamfer with a flat face past it (the side is carried on to that face), or neither (another shape takes over: stop where the side
 *  does). An end that faces down is undercut itself, so nothing stops the fill there.
 *  → { cuts: planes to stop at, extend: what carries the side's points on, cover: the corners of the faces it is carried to } */
function axisEnds({ B, body, fi, fc, rim, axis, pull, tol }) {
  const points = body.points(fi), cuts = [], extend = [], cover = [];
  const radius = (p) => V.len(across(V.sub(p, fc.axis.o), axis));
  for (const e of [axis, V.mul(axis, -1)]) {
    const along = (p) => V.dot(V.sub(p, fc.axis.o), e);
    const end = points.reduce((m, p) => Math.max(m, along(p)), -Infinity);
    const caps = [...new Set(rim.map((r) => r.face))].map((c) => B.faces[c])
      .filter((g) => g?.type === 'plane' && g.n && V.dot(g.n, e) > 0.1 && points.every((p) => V.dot(V.sub(p, g.o), g.n) < tol));
    if (caps.length) { cuts.push(...caps.filter((g) => V.dot(g.n, pull) > -1e-6)); continue; }
    const near = rim.filter((r) => r.e.every((p) => along(p) > end - tol)).map((r) => r.face);
    const wide = points.reduce((m, p) => (along(p) > end - tol ? Math.max(m, radius(p)) : m), 0);
    const flat = flatEnd(B, body, fi, near, (p) => along(p) > end - tol && radius(p) < wide + tol, (g) => g?.type === 'plane' && g.n && V.dot(g.n, e) > 0.999);
    const n = flat ? flat.n : e;
    if (V.dot(n, pull) < -1e-6) continue;
    const to = flat ? along(flat.o) : end;
    if (to > end + tol && Math.abs(V.dot(e, pull)) < 0.5) {   // the rounding's lower half is undercut: the side runs on under it
      const on = fc.type === 'cone' ? (p) => V.add(fc.axis.o, V.mul(V.sub(p, fc.axis.o), to / end)) : (p) => V.add(p, V.mul(e, to - end));
      extend.push((p) => (along(p) > end - tol ? on(p) : null));
      cover.push(body.points(B.faces.indexOf(flat)));
    }
    cuts.push({ n, o: flat ? flat.o : V.add(fc.axis.o, V.mul(e, end)), name: flat?.name });
  }
  return { cuts, extend, cover };
}

/** The same for part of a ring: the arcs round its axis that the side covers (a cut through a ring's top leaves the arc whole;
 *  only where nothing of the side is left does an arc end), and the flat faces at their ends. An end with a rounding or a chamfer
 *  is carried round to the flat face past it.
 *  → { arcs: what the fill keeps to (null: all round), cuts: the end faces, to name the fill's ends by } */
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
  if (arcs.length === 1 && arcs[0].b - arcs[0].a >= TAU - 1e-5) return { arcs: null, cuts };
  const holdsAxis = (g) => g?.type === 'plane' && g.n && Math.abs(V.dot(g.n, pull)) < 1e-6 && Math.abs(V.dot(V.sub(foot, g.o), g.n)) < tol;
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
  return { arcs, cuts };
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

/** The draft's tools for f.kind 'under': one solid to add. `B` = the body's faces at this step; `fail` throws in words. */
export function draftUnder(f, ctx, { B, neutral, pull, fail }) {
  if (!(f.angle > 0)) fail(t('kernel.mesh.draft_under_angle'));
  if (Math.abs(V.dot(neutral.n, pull)) < 1 - 1e-6) fail(t('kernel.mesh.draft_under_square'));
  const a = f.angle * Math.PI / 180, tan = Math.tan(a);
  const h = (p) => V.dot(V.sub(p, neutral.o), pull);
  const thrown = (p, u) => { const up = Math.max(0, h(p)); return V.add(V.sub(p, V.mul(pull, up)), V.mul(u, up * tan)); };   // p's circle, on the plane
  const res = ctx.part.resolution || 64, steps = 4 * Math.ceil(Math.max(48, res) / 4);
  const uniform = Array.from({ length: steps }, (_, i) => i * TAU / steps);
  const bb = ctx.body.boundingBox(), size = Math.max(1, V.len(V.sub([...bb.max], [...bb.min])));
  const off = Math.max(...[...bb.min, ...bb.max].map(Math.abs));   // single precision is coarser far from the origin
  const tol = 1e-7 * size, flatTol = 1e-5 * size + 4e-7 * off;
  const body = bodyMesh(ctx, B), solids = [], walls = [], rest = [], seen = new Set();
  let count = 0;
  const name = () => `${f.id}.draft:${count++}`;   // i18n-ignore: face names (identifiers)
  const hull = (points) => ctx.T(ctx.M.Manifold.hull(points));
  const union = (list) => (list.length === 1 ? list[0] : ctx.T(ctx.M.Manifold.union(list)));
  const behind = (solid, c) => ctx.T(solid.trimByPlane(V.mul(c.n, -1), -V.dot(c.o, c.n)));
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
    // an edge against a face that faces down is under the fill too, since that face is undercut itself (the upper rim of a tilted
    // cylinder's lower end, which the side's own lower part does not reach)
    for (const r of rim) {
      const n = normalOf(r.q);
      if (V.dot(n, pull) < -1e-6 * V.len(n)) low.push({ pts: above(r.e, h), mid: V.mul(V.add(r.e[0], r.e[1]), 0.5), face: r.face });
    }
    const pieces = low.filter((x) => x.pts.length);
    if (!pieces.length) fail(t('kernel.mesh.draft_under_nothing', { face: ref.name }));
    const end = ring ? ringEnds({ B, body, fi, fc, tris, rim, foot, radial, angle, tube, X, Y, pull, tol: flatTol })
      : axis ? axisEnds({ B, body, fi, fc, rim, axis, pull, tol: flatTol }) : { cuts: [], extend: [], cover: [] };
    const carried = (points) => [...points, ...end.extend.flatMap((on) => points.map(on).filter(Boolean))];
    // The fill. A ring's is one section turned round its axis; any other is the hull of the side's lower points with the points of
    // the neutral plane that their circles reach. `spread`: [radius, height] of those lower points, for the round walls.
    const normals = axis && !upright ? wallNormals(axis, fc.type === 'cone' ? Math.atan(fc.surf.k) : 0, pull, a) : [];
    let solid, around, lean = tan, spread = [];   // around(shrunk): all that lies inside the side itself, to see what it goes round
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
      const revolved = (points) => turnedSolid(ctx, outline(unique(points), tol), meridians, (r, w, up) => V.add(V.add(foot, V.mul(dir(w), r)), V.mul(pull, up)), tol);
      for (const x of pieces) for (const p of x.pts) {
        const [r, high] = section(p), up = Math.max(0, high);
        spread.push([r, up], [r + up * lean, 0]);
        if (r > up * lean) spread.push([r - up * lean, 0]); else spread.push([0, 0], [0, up - r / lean]);   // the inner wall meets the axis
      }
      solid = revolved(spread);
      const whole = unique(body.points(fi).map(section));
      // exactly, facet by facet round the axis: what a cut has taken off the side is then not taken to be inside it
      const facets = () => {
        const by = new Map();
        for (const q of tris) { const i = below(angle(centroid(q))) % meridians.length; if (!by.has(i)) by.set(i, []); by.get(i).push(...q); }
        return union([...by.values()].map((points) => hull(unique(points))));
      };
      around = (shrunk) => (shrunk ? revolved(inward(whole)) : facets());
    } else {
      // round a sphere or an upright side the circles are thrown through every one of its corners too
      const own = turned ? body.points(fi).filter((p) => V.len(radial(p)) > tol).map(angle) : [];
      const dirs = [...new Set([...uniform, ...own].map((w) => turnFrom(0, w).toFixed(7)))].map(Number).sort((x, y) => x - y).map(dir);
      const aim = normals.map((m) => V.norm(across(m, pull)));   // the flat walls' directions: every point's circle is thrown in them
      const groups = joined(pieces).map((pts) => { const points = carried(pts); return { points, foot: reach(points, dirs, { h, thrown, tan, tol }) }; });
      solid = union(groups.map((g) => hull([...g.points, ...g.foot, ...aim.flatMap((u) => g.points.map((p) => thrown(p, u)))])));
      for (const c of end.cuts) solid = behind(solid, c);
      const whole = unique([...tris.flat(), ...end.cover.flat()]);
      around = (shrunk) => hull(shrunk ? inward(whole) : whole);
      spread = groups.flatMap((g) => g.points.map((p) => [V.len(radial(p)), h(p)]));
    }
    const gaps = [];
    for (const [i, arc] of (end.arcs || []).entries()) {   // part of a ring: nothing past its ends
      const next = end.arcs[(i + 1) % end.arcs.length], open = turnFrom(arc.b, next.a), parts = Math.ceil(open / (Math.PI / 2));
      for (let k = 0; open > 1e-6 && k < parts; k++) {
        const far = (w) => V.add(foot, V.mul(dir(w), 4 * size)), up = V.mul(pull, 4 * size);
        // each runs a little into the next: two that only share a face can leave a sheet of no thickness between them
        const to = arc.b + open * (k + 1) / parts + (k + 1 < parts ? 0.1 : 0);
        const wedge = [foot, far(arc.b + open * k / parts), far(to)].flatMap((p) => [V.add(p, up), V.sub(p, up)]);
        gaps.push(hull(wedge));
        solid = ctx.T(solid.subtract(gaps.at(-1)));
      }
    }
    // what the side itself goes round is not filled: a bore along it, a hole or a slot through it
    const inside = (shrunk) => gaps.reduce((m, gap) => ctx.T(m.subtract(gap)), around(shrunk));
    const within = inside(true), least = 1e-6 * within.volume();
    const holes = (m) => ctx.T(m.subtract(ctx.body)).decompose().map((x) => ctx.T(x)).filter((x) => x.volume() > least);
    const voids = holes(within).length ? holes(inside(false)) : [];
    if (voids.length) {   // taken out a hair wider where the body is, so that a hole's wall stays the body's own face
      const gone = union(voids), hair = 1e-4 * size;
      const wider = union([gone, ...[0, 1, 2].flatMap((k) => [hair, -hair].map((d) => ctx.T(gone.translate([0, 1, 2].map((i) => (i === k ? d : 0))))))]);
      solid = ctx.T(solid.subtract(union([gone, ctx.T(wider.intersect(ctx.body))])));
    }
    if (!(ctx.T(solid.subtract(ctx.body)).volume() > 1e-4 * fc.area)) fail(t('kernel.mesh.draft_under_nothing', { face: ref.name }));
    // a hole or a slot cut through the side can leave the wall across its mouth torn or hanging, or a closed cavity behind it:
    // each shows as further pieces of surface (the fill itself always reaches the side)
    const pieces3d = (m) => m.decompose().map((x) => ctx.T(x)).length;
    if (voids.length && pieces3d(ctx.T(ctx.body.add(solid))) > pieces3d(ctx.body)) fail(t('kernel.mesh.draft_under_cut', { face: ref.name }));
    // the round walls as the surfaces they are: the widest reach (and, for a ring, the innermost) of the lower points, carried down
    let outer = 0, inner = Infinity;
    for (const [r, up] of spread) { outer = Math.max(outer, r + up * lean); inner = Math.min(inner, r - up * lean); }
    const cones = !turned ? [] : [
      { sign: 1, r: outer, k: lean, surf: (n) => MF.cone(n, V.add(foot, V.mul(pull, outer / lean)), V.mul(pull, -1), lean) },
      ...(ring ? [{ sign: -1, r: inner, k: lean, surf: (n) => MF.cone(n, V.add(foot, V.mul(pull, -inner / lean)), pull, lean) }] : []),
    ];
    const made = surfaces(solid, { cones, normals, caps: end.cuts, radial, pull, a, res, name });
    solids.push(solid);
    walls.push(...made.walls);
    rest.push(...made.rest);
  }
  return { tools: [{ m: union(solids), op: 'add', surfs: [...walls, ...rest] }] };
}
