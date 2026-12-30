/* SPDX-License-Identifier: Apache-2.0 */
/**
 * draft-parting.js — 0.16: Draft, Every wall from the parting plane (mesh kernel, DOM-free; the draft feature with `all: true`).
 * The neutral plane is the parting plane and the pull is square to it ("above" = the side the plane faces). Every wall of the
 * body (flat faces not facing along the pull, cylinders and cones whose axis is along it) is drafted so that material is taken
 * away going away from the plane on both sides (a negative angle adds it): the walls above are drafted with the pull, those
 * below with the pull turned round, both about the parting plane (kernel.js draftWalls). A flat wall that crosses the plane is
 * first divided along it with Split face (splitface-mesh.js). A round one that crosses it (MW.1480) is drafted as two halves,
 * one per side, each a cone of its own about the circle where it meets the plane: two faces with their own names, so later
 * steps and Draft analysis read each as a cone. A wall that already leans by the angle or more is left alone, as is a round
 * wall whose axis is not along the pull. Where two drafted walls meet sharply and each wall's own wedge stops short of the
 * other's new surface (a sharp pocket corner, a D-shaped hole; an outside corner with a negative angle), a corner piece is added.
 * 0.16 MW.1773: each side has its own angle: `angle` above (the side the plane faces), `angle2` below (absent = the same;
 * 0 = that side is left upright).
 * The step's info: { draftAll: { above, below, split, round, left: [{ face, why: 'leans' | 'axis' }] } }.
 */
import * as V from './vec.js';
import { t } from './i18n.js';

const LEAN_EPS = 0.02 * Math.PI / 180;   // facet normals of a cone lean within this of the true cone

/** A face's vertices' reach along `n` from `o`, its area-weighted normal along `n`, and its triangles. */
function faceFacts(B, fi, o, n) {
  const P = B.mesh.positions, I = B.mesh.indices, tris = [];
  let u0 = Infinity, u1 = -Infinity, sum = 0, area = 0, out = 0;
  const fc = B.faces[fi], axis = fc.axis && fc.type !== 'plane' ? V.norm(fc.axis.d) : null;
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (B.triFace[ti] !== fi) continue;
    tris.push(ti);
    const q = [0, 1, 2].map((j) => [P[I[ti * 3 + j] * 3], P[I[ti * 3 + j] * 3 + 1], P[I[ti * 3 + j] * 3 + 2]]);
    for (const p of q) { const u = V.dot(V.sub(p, o), n); u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    const c = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
    sum += V.dot(c, n); area += V.len(c);
    if (axis) { const w = V.sub(V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), fc.axis.o), rd = V.sub(w, V.mul(axis, V.dot(w, axis))); out += V.dot(c, rd) / Math.max(1e-30, V.len(rd)); }
  }
  return { u0, u1, tris, out: out > 0 ? 1 : -1, lean: area > 0 ? Math.asin(Math.max(-1, Math.min(1, sum / area))) : 0 };
}

/** The edges two of the walls share: per pair its reach along the pull, a point on it and each wall's facet normal there. */
export function sharedEdges(B, walls, pull) {
  const P = B.mesh.positions, I = B.mesh.indices;
  const pt = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const tol = B.tol, keyOf = (p) => p.map((x) => Math.round(x / tol)).join(',');
  const edges = new Map();   // edge (by place) → { walls: Set, a, b }
  walls.forEach((w, i) => {
    for (const ti of w.tris) for (let k = 0; k < 3; k++) {
      const p = pt(I[ti * 3 + k]), q = pt(I[ti * 3 + (k + 1) % 3]), kp = keyOf(p), kq = keyOf(q), key = kp < kq ? kp + '|' + kq : kq + '|' + kp;
      let e = edges.get(key);
      if (!e) edges.set(key, e = { walls: new Map(), a: p, b: q });
      const r = pt(I[ti * 3 + (k + 2) % 3]);
      e.walls.set(i, V.norm(V.cross(V.sub(q, p), V.sub(r, p))));
    }
  });
  const pairs = new Map();   // 'i:j' → the shared edge's reach along the pull, and one of its points
  for (const e of edges.values()) {
    if (e.walls.size !== 2) continue;
    const [i, j] = [...e.walls.keys()].sort((x, y) => x - y), key = i + ':' + j + ':' + keyOf([e.a[0] - V.dot(e.a, pull) * pull[0], e.a[1] - V.dot(e.a, pull) * pull[1], e.a[2] - V.dot(e.a, pull) * pull[2]]);
    let s = pairs.get(key);
    if (!s) pairs.set(key, s = { i, j, u0: Infinity, u1: -Infinity, at: e.a, ni: e.walls.get(i), nj: e.walls.get(j) });
    for (const p of [e.a, e.b]) { const u = V.dot(p, pull); s.u0 = Math.min(s.u0, u); s.u1 = Math.max(s.u1, u); }
  }
  return pairs.values();
}

/** The corner pieces of one side's drafted flat walls (see the head). walls = [{ fi, fc, n2, c2, tris }] after the draft. */
function corners(ctx, B, walls, pull, a, size, hair, from) {
  const P = B.mesh.positions, I = B.mesh.indices, out = { cuts: [], adds: [] };
  const pt = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], tol = B.tol;
  for (const s of sharedEdges(B, walls, pull)) {
    const A = walls[s.i], Bw = walls[s.j], nA = A.fc.n, nB = Bw.fc.n;
    if (Math.abs(V.dot(nA, nB)) > 0.999 || !(s.u1 - s.u0 > tol * 10)) continue;   // the same plane or smooth; no height
    // convex: B's face lies behind A's plane
    let far = 0;
    for (const ti of Bw.tris) for (let k = 0; k < 3; k++) { const d = V.dot(V.sub(pt(I[ti * 3 + k]), s.at), nA); if (Math.abs(d) > Math.abs(far)) far = d; }
    const convex = far < 0, adding = a < 0;
    if (convex !== adding) continue;   // the two wedges already meet there
    let m = ctx.T(ctx.T(ctx.M.Manifold.cube([8 * size, 8 * size, 8 * size], true)).translate(s.at));
    const keep = (n, c) => { m = ctx.T(m.trimByPlane(n, c)); };   // keeps n·x ≥ c
    for (const w of [A, Bw]) {
      const n = w.fc.n, c = V.dot(w.fc.o, n);
      if (adding) { keep(n, c - hair); keep(V.mul(w.n2, -1), -w.c2); }   // outside the old plane, inside the new
      else { keep(V.mul(n, -1), -c - hair); keep(w.n2, w.c2); }          // inside the old, outside the new
    }
    keep(pull, Math.max(s.u0 - hair, from)); keep(V.mul(pull, -1), -s.u1 - hair);
    if (!m.isEmpty()) (adding ? out.adds : out.cuts).push(m);
  }
  return out;
}

/**
 * MW.1480: the same where a flat wall meets a round one sharply (a boss with a flat, a D-shaped hole). Near the shared line the
 * wall after the draft is the flat's new half-space and the round's new cone together: both (a solid corner) or either (an
 * inside corner). walls = flats (n2, c2) and rounds (solid = the new cone filled, out = +1 boss, −1 hole).
 */
export function roundCorners(ctx, B, walls, pull, a, size, hair, from, res) {
  const out = { cuts: [], adds: [] }, smooth = Math.cos(Math.max(8, 270 / Math.max(res, 8)) * Math.PI / 180), tan = Math.tan(Math.abs(a));
  const P = B.mesh.positions, I = B.mesh.indices;
  const X = V.norm(V.cross(pull, Math.abs(pull[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Y = V.cross(pull, X);
  for (const s of sharedEdges(B, walls, pull)) {
    const flat = walls[s.i].solid ? walls[s.j] : walls[s.i], round = walls[s.i].solid ? walls[s.i] : walls[s.j];
    if (flat.solid || !round.solid || !(s.u1 - s.u0 > B.tol * 10)) continue;
    const nf = flat === walls[s.i] ? s.ni : s.nj, nr = flat === walls[s.i] ? s.nj : s.ni;
    if (V.dot(nf, nr) > smooth) continue;   // tangent: the two wedges meet along the same line after the draft too
    // convex: the round wall lies behind the flat's plane
    let far = 0;
    for (const ti of round.tris) for (let k = 0; k < 3; k++) { const v = I[ti * 3 + k], d = V.dot(V.sub([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], s.at), nf); if (Math.abs(d) > Math.abs(far)) far = d; }
    const convex = far < 0, adding = a < 0;
    if (convex !== adding) continue;
    const u0 = Math.max(s.u0 - hair, from), u1 = s.u1 + hair;
    const reach = Math.max(Math.abs(s.u0), Math.abs(s.u1)) * tan;
    const rho = Math.min(size / 4, 1.5 * reach / Math.max(0.25, V.len(V.cross(nf, nr))) + 4 * hair);
    const foot = V.sub(s.at, V.mul(pull, V.dot(s.at, pull)));
    const box = ctx.T(ctx.T(ctx.M.Manifold.cube([2 * rho, 2 * rho, u1 - u0], false)).translate([-rho, -rho, u0]));
    const cell = ctx.T(box.transform(V.basisMatrix(X, Y, pull, foot)));
    const round2 = round.out > 0 ? round.solid : ctx.T(cell.subtract(round.solid));   // the material the drafted round wall keeps
    const m = adding
      ? ctx.T(ctx.T(cell.trimByPlane(V.mul(flat.n2, -1), -flat.c2)).intersect(round2))
      : ctx.T(ctx.T(cell.trimByPlane(flat.n2, flat.c2)).subtract(round2));
    if (!m.isEmpty()) (adding ? out.adds : out.cuts).push(m);
  }
  return out;
}

export function draftEveryWall(f, ctx, { fail, bodyFaces, resolvePlane, isWall, draftWalls, splitFace }) {
  if (!ctx.body) fail(t('model.brep_design.no_body_draft'));
  if (!(Math.abs(f.angle) > 0)) fail(t('model.brep_design.draft_angle_zero'));
  const neutral = resolvePlane(f.neutral, ctx), up = V.norm(neutral.n), down = V.mul(up, -1);
  const bb = ctx.body.boundingBox(), size = Math.max(1, V.len(V.sub([...bb.max], [...bb.min])));
  const eps = 1e-5 * size, hair = 3e-6 * size;
  const angles = [f.angle, f.angle2 ?? f.angle].map((x) => x * Math.PI / 180);   // above, below
  const before = ctx.body;
  try {
    // flat walls that cross the plane are divided along it first; the faces are read again after
    let B = bodyFaces(ctx);
    const crossing = [];
    B.faces.forEach((fc, fi) => {
      if (fc.type !== 'plane' || !isWall(fc, up)) return;
      const x = faceFacts(B, fi, neutral.o, up);
      if (x.u0 < -eps && x.u1 > eps) crossing.push({ name: fc.name });
    });
    if (crossing.length) {
      const out = splitFace({ id: f.id, faces: crossing, tool: { kind: 'plane', o: neutral.o, n: up } }, ctx);
      ctx.body = ctx.T(out.body);
      B = bodyFaces(ctx);
    }
    const left = [], sides = [[], []];   // above, below
    let walls = 0, round = 0;
    B.tol = size * 1e-6;
    B.faces.forEach((fc, fi) => {
      if (!isWall(fc, up)) {
        if (fc.type === 'cylinder' || fc.type === 'cone') left.push({ face: fc.name, why: 'axis' });   // its axis is not along the pull
        return;
      }
      walls++;
      const x = faceFacts(B, fi, neutral.o, up);
      const pick = (side, range) => sides[side].push({ ref: { name: fc.name }, fi, fc, tris: x.tris, range });
      if (x.u0 < -eps && x.u1 > eps) {
        // a round wall across the plane: each side is a half of its own. How far a half already leans is read from the
        // cone's surface, not from its facets
        const k = fc.type === 'cone' ? (fc.surf?.k || 0) * Math.sign(V.dot(fc.axis.d, up)) : 0;   // radius gained per unit up
        let taken = 0;
        let skipped = 0;
        for (const side of [0, 1]) {
          const a = angles[side];
          if (!a) { skipped++; continue; }   // MW.1773: this side stays upright
          const lean = Math.atan(-x.out * (side ? -k : k));
          if (Math.sign(a) * lean >= Math.abs(a) - LEAN_EPS) continue;
          pick(side, [0, size * 2]);
          taken++;
        }
        if (taken + skipped < 2) left.push({ face: fc.name, why: 'leans' });
        if (taken) round++;
        return;
      }
      const below = x.u0 + x.u1 < 0, lean = below ? -x.lean : x.lean;   // how far it already leans inward, going away from the plane
      const a = angles[below ? 1 : 0];
      if (!a) return;
      if (Math.sign(a) * lean >= Math.abs(a) - LEAN_EPS) { left.push({ face: fc.name, why: 'leans' }); return; }
      pick(below ? 1 : 0);
    });
    if (!sides[0].length && !sides[1].length) {
      const count = (why) => left.filter((l) => l.why === why).length;
      if (!walls && !left.length) fail(t('draftall.err.no_walls'));
      fail(t('draftall.err.none', { axis: count('axis'), leans: count('leans') }));
    }
    const cuts = [], adds = [], surfs = [];
    let first = 0;
    for (const [picks, pull, a] of [[sides[0], up, angles[0]], [sides[1], down, angles[1]]]) {
      if (!picks.length) continue;
      const made = draftWalls(f, ctx, B, picks, { neutral, pull, a, size, first, hair });
      first += picks.length;
      cuts.push(...made.cuts); adds.push(...made.adds); surfs.push(...made.surfs);
      const flats = picks.filter((p) => p.fc.type === 'plane').map((p) => {
        const s = made.surfs.find((x) => x.name === `${f.id}.draft:${p.at}`);   // i18n-ignore: a face name (identifier)
        return { ...p, n2: s.n, c2: V.dot(s.o, s.n) };
      });
      const from = V.dot(neutral.o, pull);
      const c = corners(ctx, B, flats, pull, a, size, hair, from);
      cuts.push(...c.cuts); adds.push(...c.adds);
      const rounds = picks.filter((p) => p.solid);
      if (rounds.length && flats.length) {
        const rc = roundCorners(ctx, B, [...flats, ...rounds], pull, a, size, hair, from, ctx.part.resolution || 64);
        cuts.push(...rc.cuts); adds.push(...rc.adds);
      }
    }
    const join = (list) => (list.length === 1 ? list[0] : ctx.T(ctx.M.Manifold.union(list)));
    const tools = [];
    if (cuts.length) tools.push({ m: join(cuts), op: 'cut', surfs });
    if (adds.length) tools.push({ m: join(adds), op: 'add', surfs });
    const second = sides[1].length ? `${f.id}.draft:${sides[0].length}` : null;   // i18n-ignore: a face name (identifier); the first face below
    return { tools, info: { draftAll: { above: sides[0].length, below: sides[1].length, split: crossing.length, round, left, ...(second ? { second } : {}) } } };
  } catch (e) {
    ctx.body = before;   // nothing changes on a step that fails
    throw e;
  }
}
