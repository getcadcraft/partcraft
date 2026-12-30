/* SPDX-License-Identifier: Apache-2.0 */
/**
 * draft-edges.js — 0.16 MW.1652: Draft about edges (mesh kernel, DOM-free; the draft feature with `kind`).
 *   kind 'fixed'    each wall turns about its picked edge (the plane holding that edge and leaning `angle` to the pull).
 *   kind 'parting'  the picked edges are one chain that may rise and fall; each wall of the chain is drafted about its own
 *                   piece of it, on one side (along the pull), the other, or both, leaning away from the chain.
 *   kind 'move'     (0.16 MW.1773) Move the parting line: each wall turns about its FAR edge on each side (the edge farthest
 *                   from the parting line along the pull) and grows outward towards the line, so the far outlines keep their
 *                   size. The parting line is the picked chain, or (with `all`) the parting plane, for every wall. Where the two
 *                   sides arrive at different offsets the booleans leave a flat ledge on the parting surface.
 * `angle` is side one's (the side the pull points to), `angle2` the other side's (absent = the same; 0 = that side stays upright).
 * A wall is never split as a face: every straight piece of the chain on it (a "hinge") gets a wedge of its own, clipped to its
 * part of the wall (between neighbouring hinges: along the line where the two new planes meet; at a step in the chain: half
 * way) and, for a parting line, to the side of the hinge asked for. The booleans divide the faces. Where two walls meet sharply
 * and their wedges do not reach, corner pieces close them (as in draft-parting.js). A cylinder or cone along the pull with a
 * circle edge square to it becomes a cone. Every other curved case is refused, naming the face.
 * The step's info: { draftEdges: { pieces } }.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { findEdge, findFace } from './brep.js';
import { sharedEdges, roundCorners } from './draft-parting.js';
import { wordsOfFace } from './directface-mesh.js';
import { draftEdgeWords as w } from './draft-edge-words.js';
import { t } from './i18n.js';

const ALONG = Math.cos(0.5 * Math.PI / 180);
const pt = (P, v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];

/** The picked edges must be one chain: joined end to end, no point where three meet. */
function oneChain(edges, tol) {
  const points = [];
  const at = (p) => { let i = points.findIndex((q) => V.len(V.sub(q.p, p)) <= tol); if (i < 0) { i = points.length; points.push({ p, edges: [] }); } return i; };
  edges.forEach((e, k) => { points[at(e.a)].edges.push(k); points[at(e.b)].edges.push(k); });
  if (points.some((q) => q.edges.length > 2)) return false;
  const seen = new Set([0]), todo = [0];
  while (todo.length) {
    const k = todo.pop();
    for (const q of points) if (q.edges.includes(k)) for (const j of q.edges) if (!seen.has(j)) { seen.add(j); todo.push(j); }
  }
  return seen.size === edges.length;
}

/** The straight runs of an edge's mesh segments: { p, q, e (unit) }; null when the edge is a curve cut into facets. */
function runsOf(B, ei, tol) {
  const runs = [];
  for (let k = 0; k < B.segEdge.length; k++) {
    if (B.segEdge[k] !== ei) continue;
    const s = B.edgeSegs.subarray(k * 6, k * 6 + 6), p = [s[0], s[1], s[2]], q = [s[3], s[4], s[5]];
    const L = V.len(V.sub(q, p));
    if (L <= tol) continue;
    const e = V.mul(V.sub(q, p), 1 / L);
    const off = (x, r) => V.len(V.cross(V.sub(x, r.p), r.e));
    const r = runs.find((r0) => Math.abs(V.dot(e, r0.e)) > 0.99999 && off(p, r0) <= tol * 4 && off(q, r0) <= tol * 4);
    if (!r) { runs.push({ p, q, e }); continue; }
    const u = (x) => V.dot(V.sub(x, r.p), r.e), lo = [r.p, r.q, p, q].reduce((m, x) => (u(x) < u(m) ? x : m)), hi = [r.p, r.q, p, q].reduce((m, x) => (u(x) > u(m) ? x : m));
    r.p = lo; r.q = hi; r.e = V.norm(V.sub(hi, lo));
  }
  // a curve: several short runs, each turning only a little from the one it joins
  let soft = 0;
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
    const a = runs[i], b = runs[j];
    if (![a.p, a.q].some((x) => [b.p, b.q].some((y) => V.len(V.sub(x, y)) <= tol * 4))) continue;
    if (Math.abs(V.dot(a.e, b.e)) > Math.cos(12 * Math.PI / 180)) soft++;
  }
  return soft >= 3 ? null : runs;
}

/** Face fi's outline (loops in its plane) as a prism square to it, reaching `L` both ways. */
function prismOf(ctx, B, fi, fc, size, hair, fail) {
  const P = B.mesh.positions, I = B.mesh.indices, n = fc.n;
  const X = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = V.cross(n, X);
  const cnt = new Map(), dir = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (B.triFace[ti] !== fi) continue;
    for (let k = 0; k < 3; k++) {
      const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
      cnt.set(key, (cnt.get(key) || 0) + 1); dir.set(key, [u, v]);
    }
  }
  const next = new Map();
  for (const [key, c] of cnt) if (c === 1) { const [u, v] = dir.get(key); next.set(u, v); }
  const loops = [], used = new Set();
  for (const st of next.keys()) {
    if (used.has(st)) continue;
    const loop = [];
    for (let v = st, g = 0; v !== undefined && !used.has(v) && g < next.size + 1; v = next.get(v), g++) { used.add(v); const d = V.sub(pt(P, v), fc.o); loop.push([V.dot(d, X), V.dot(d, Y)]); }
    if (loop.length >= 3) loops.push(loop);
  }
  if (!loops.length) fail(t('model.brep_design.draft_failed'));
  const L = size * 2;
  let outline = ctx.T(new ctx.M.CrossSection(loops, 'EvenOdd'));
  if (hair) outline = ctx.T(outline.offset(hair, 'Miter'));
  return ctx.T(ctx.T(outline.extrude(2 * L)).transform(V.basisMatrix(X, Y, n, V.sub(fc.o, V.mul(n, L)))));
}

/** The two sides' angles in degrees: side one (along the pull) and the other. */
export const sideAngles = (f) => [f.angle, f.angle2 ?? f.angle];

/**
 * MW.1773: the far edges of a flat wall on side `dir`: the level stretches of its outline that face along `dir` and lie beyond
 * the parting line, as { u (height along dir), h0, h1 (reach along h) }, in order along h. Refused: a far edge that is not
 * level with the pull, and two above one another.
 */
function farEdges(B, tris, fc, dir, h, beyond, eps, refuse) {
  const P = B.mesh.positions, I = B.mesh.indices, seen = new Map();
  for (const ti of tris) for (let k = 0; k < 3; k++) {
    const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
    const x = seen.get(key); if (x) x.n++; else seen.set(key, { n: 1, u, v });
  }
  const list = [];
  for (const x of seen.values()) {
    if (x.n !== 1) continue;
    const p = pt(P, x.u), q = pt(P, x.v), d = V.sub(q, p), L = V.len(d);
    if (L <= eps) continue;
    const e = V.mul(d, 1 / L), along = V.dot(e, dir);
    if (Math.abs(along) > Math.SQRT1_2 || V.dot(V.cross(e, fc.n), dir) <= 0) continue;   // a side, or an edge facing the other way
    if (!beyond(p) && !beyond(q)) continue;
    if (Math.abs(along) * L > eps) refuse('level');
    const a = V.dot(p, h), b = V.dot(q, h);
    list.push({ u: (V.dot(p, dir) + V.dot(q, dir)) / 2, h0: Math.min(a, b), h1: Math.max(a, b) });
  }
  list.sort((x, y) => x.u - y.u);
  const levels = [];
  for (const s of list) {
    const l = levels.find((m) => Math.abs(m.u - s.u) <= eps * 2 && s.h0 <= m.h1 + eps && s.h1 >= m.h0 - eps);
    if (l) { l.h0 = Math.min(l.h0, s.h0); l.h1 = Math.max(l.h1, s.h1); } else levels.push({ ...s });
  }
  for (const a of levels) for (const b of levels) if (a !== b && Math.abs(a.u - b.u) > eps * 2 && Math.min(a.h1, b.h1) - Math.max(a.h0, b.h0) > eps) refuse('stacked');
  return levels.sort((x, y) => x.h0 - y.h0);
}

/** MW.1773: the far circle of a round wall on side `dir` (its height along dir), or null when the wall does not reach past the line. */
function farCircle(B, tris, dir, u, eps, refuse) {
  const P = B.mesh.positions, I = B.mesh.indices, seen = new Map();
  let far = -Infinity;
  for (const ti of tris) for (let k = 0; k < 3; k++) {
    const a = I[ti * 3 + k], b = I[ti * 3 + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a;
    far = Math.max(far, V.dot(pt(P, a), dir));
    const x = seen.get(key); if (x) x.n++; else seen.set(key, { n: 1, a, b });
  }
  if (far - u <= eps * 4) return null;
  for (const x of seen.values()) {
    if (x.n !== 1) continue;
    const p = pt(P, x.a), q = pt(P, x.b), L = V.len(V.sub(q, p)), up = Math.abs(V.dot(V.sub(q, p), dir));
    const mid = (V.dot(p, dir) + V.dot(q, dir)) / 2;
    if (L <= eps || up > L * Math.SQRT1_2 || mid <= u + eps * 4) continue;   // a seam, or the line itself and below
    if (far - mid > eps * 4) refuse('level');
  }
  return far;
}

/**
 * MW.1773: what the two sides' walls measure from the parting line, for the ledge and for Solve the second angle.
 * `spots`: { wall (the same for both sides of one wall), side, a, b (reach along the wall), u (the far edge's height along the
 * pull), line: [{ at (place along the wall), u (the line's height) }] }. → { h1, h2, level, ledge }.
 */
function measure(spots, t1, t2, eps) {
  const walls = new Map();
  for (const s of spots) { let w0 = walls.get(s.wall); if (!w0) walls.set(s.wall, w0 = { 1: [], [-1]: [] }); w0[s.side].push(s); }
  let ledge = 0, h1 = null, h2 = null, level = true;
  const same = (x, y) => Math.abs(x - y) <= eps * 4;
  for (const w0 of walls.values()) {
    for (const top of w0[1]) for (const bottom of w0[-1]) {
      const lo = Math.max(top.a, bottom.a), hi = Math.min(top.b, bottom.b);
      if (hi - lo <= eps) continue;
      for (const q of top.line) {
        if (q.at < lo - eps || q.at > hi + eps) continue;
        const up = top.u - q.u, down = q.u - bottom.u;
        if (up <= eps || down <= eps) continue;
        ledge = Math.max(ledge, Math.abs(up * t1 - down * t2));
        if (h1 === null) { h1 = up; h2 = down; } else if (!same(h1, up) || !same(h2, down)) level = false;
      }
    }
  }
  return { h1, h2, level: h1 !== null && level, ledge: ledge <= eps ? 0 : ledge };
}

export function draftEdges(f, ctx, { fail, bodyFaces, resolvePlane, resolveDir, isWall, draftRound }) {
  if (!ctx.body) fail(t('model.brep_design.no_body_draft'));
  if (!(Math.abs(f.angle) > 0)) fail(t('model.brep_design.draft_angle_zero'));
  const move = f.kind === 'move', fromPlane = move && !!f.all;   // MW.1773
  if (!fromPlane && !f.edges?.length) fail(w('draftedge.err.no_edges'));
  const parting = f.kind === 'parting' || move;
  const neutral = resolvePlane(f.neutral, ctx), pull = f.pull && !fromPlane ? V.norm(resolveDir(f.pull, ctx).d) : V.norm(neutral.n);
  const B = bodyFaces(ctx);
  const bb = ctx.body.boundingBox(), size = Math.max(1, V.len(V.sub([...bb.max], [...bb.min])));
  const tol = size * 1e-6, eps = size * 1e-5, hair = 3e-6 * size;
  const [a1, a2] = sideAngles(f).map((x) => x * Math.PI / 180);
  const amin = Math.min(...(f.kind === 'fixed' ? [a1] : [a1, a2]).map(Math.abs).filter((x) => x > 0));
  B.tol = tol;
  const words = (name) => wordsOfFace(ctx.part, name);
  const byName = new Map(B.faces.map((fc, i) => [fc.name, i]));
  const P = B.mesh.positions, I = B.mesh.indices;
  const faceTris = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) { const k = B.triFace[ti]; let l = faceTris.get(k); if (!l) faceTris.set(k, l = []); l.push(ti); }
  const verts = (fi) => (faceTris.get(fi) || []).flatMap((ti) => [0, 1, 2].map((k) => pt(P, I[ti * 3 + k])));

  const picked = fromPlane ? [] : f.edges.map((ref) => {
    const i = findEdge(B.edges, ref);
    if (i < 0) fail(w('draftedge.err.edge_gone', { a: words(ref.faces[0]), b: words(ref.faces[1]) }));
    return i;
  });
  const list = [...new Set(picked)];
  if (parting && !fromPlane && !oneChain(list.map((i) => B.edges[i]), eps)) fail(w('draftedge.err.chain'));

  // the faces picked with Fixed edges: each must be a wall that can be drafted
  const only = new Set();
  const refuseFace = (fc) => fail(fc.type === 'plane' ? w('draftedge.err.facing', { face: words(fc.name) }) : w('draftedge.err.freeform', { face: words(fc.name) }));
  if (!parting) for (const ref of f.faces || []) {
    const fi = findFace(B.faces, ref);
    if (fi < 0) fail(t('model.brep_design.draft_face_gone', { face: ref.name }));
    if (!isWall(B.faces[fi], pull)) refuseFace(B.faces[fi]);
    only.add(fi);
  }

  // hinges by face: straight pieces of flat walls, circle heights of round walls
  const flat = new Map(), round = new Map(), add = (m, k, v) => { let l = m.get(k); if (!l) m.set(k, l = []); l.push(v); };
  const left = [];
  if (fromPlane) {   // MW.1773: the parting plane is the line: every wall gets a level piece of it
    const u0 = V.dot(neutral.o, pull);
    B.faces.forEach((fc, fi) => {
      if (!isWall(fc, pull)) { if (fc.type === 'cylinder' || fc.type === 'cone') left.push({ face: fc.name, why: 'axis' }); return; }
      if (fc.type === 'plane') {
        const vs = verts(fi), h = V.norm(V.cross(pull, fc.n)), upv = V.norm(V.sub(pull, V.mul(fc.n, V.dot(pull, fc.n))));
        const at = (x) => V.add(x, V.mul(upv, (u0 - V.dot(x, pull)) / V.dot(upv, pull)));
        let p = at(vs[0]), q = p;
        for (const x of vs) { const y = at(x); if (V.dot(y, h) < V.dot(p, h)) p = y; if (V.dot(y, h) > V.dot(q, h)) q = y; }
        if (V.len(V.sub(q, p)) > eps) add(flat, fi, { p, q, e: V.norm(V.sub(q, p)), s: 1 });
      } else {
        const d = V.norm(fc.axis.d);
        add(round, fi, { c: V.add(fc.axis.o, V.mul(d, (u0 - V.dot(fc.axis.o, pull)) / V.dot(d, pull))) });
      }
    });
  }
  for (const ei of list) {
    const e = B.edges[ei], faces = e.faces.map((n) => byName.get(n)).filter((i) => i !== undefined);
    let used = false, bad = null;
    for (const fi of faces) {
      const fc = B.faces[fi];
      if (only.size && !only.has(fi)) continue;
      if (!isWall(fc, pull)) {
        if (fc.type !== 'plane') { if (parting) refuseFace(fc); bad = fc; }
        continue;
      }
      if (fc.type === 'plane') {
        const runs = runsOf(B, ei, tol * 4);
        if (!runs) fail(w('draftedge.err.curved', { face: words(fc.name) }));
        for (const r of runs) {
          const s = V.len(V.sub(pull, V.mul(r.e, V.dot(pull, r.e))));
          if (s <= (move ? 0.02 : Math.sin(amin) + 1e-6)) {
            if (!parting) fail(w('draftedge.err.steep', { face: words(fc.name) }));
            continue;   // a step in the parting line: it joins two pieces and is no hinge itself
          }
          add(flat, fi, { ...r, s }); used = true;
        }
      } else {
        const circle = e.type === 'circle' && e.circ && Math.abs(V.dot(V.norm(e.circ.n), pull)) > ALONG;
        if (circle) { add(round, fi, { c: e.circ.c }); used = true; continue; }
        // a straight line along the wall is a step in a parting line
        if (parting && e.type === 'line' && Math.abs(V.dot(V.norm(V.sub(e.b, e.a)), pull)) > ALONG) continue;
        refuseFace(fc);
      }
    }
    if (!used && !parting && bad) refuseFace(bad);
  }
  for (const fi of only) if (!flat.has(fi) && !round.has(fi)) fail(w('draftedge.err.no_edge_on_face', { face: words(B.faces[fi].name) }));
  if (!flat.size && !round.size) fail(w('draftedge.err.none'));

  // MW.1773: one wall's wedges on one side of the line: hinged on its far edges, kept beyond the picked (or plane's) line
  function movePieces(fi, fc, hinges, dir, a, vs, lo, hi) {
    const n = fc.n, c0 = V.dot(fc.o, n), h = V.norm(V.cross(pull, n)), made = [];
    const lines = hinges.map((g) => {
      const ha = V.dot(g.p, h), hb = V.dot(g.q, h);
      let up = V.norm(V.cross(n, g.e)); if (V.dot(up, dir) < 0) up = V.mul(up, -1);
      return { ...g, up, h0: Math.min(ha, hb), h1: Math.max(ha, hb) };
    }).sort((x, y) => x.h0 + x.h1 - y.h0 - y.h1);
    // neighbouring pieces of the line share the wall: split half way (or where they meet)
    const splits = [];
    for (let i = 0; i + 1 < lines.length; i++) {
      if (lines[i + 1].h0 < lines[i].h1 - eps) fail(w('draftedge.err.stacked', { face: words(fc.name) }));
      splits.push((lines[i].h1 + lines[i + 1].h0) / 2);
    }
    lines.forEach((g, i) => {
      if (!vs.some((x) => V.dot(V.sub(x, g.p), g.up) > eps * 4)) return;
      const clip = [[g.up, V.dot(g.p, g.up)]];
      if (i > 0) clip.push([h, splits[i - 1]]);
      if (i < splits.length) clip.push([V.mul(h, -1), -splits[i]]);
      const levels = farEdges(B, faceTris.get(fi), fc, dir, h, (x) => V.dot(V.sub(x, g.p), g.up) > eps * 4, eps, refuseFar(fc));
      levels.forEach((l, k) => {
        const own = [...clip];
        if (k > 0) own.push([h, (levels[k - 1].h1 + l.h0) / 2]);
        if (k + 1 < levels.length) own.push([V.mul(h, -1), -(l.h1 + levels[k + 1].h0) / 2]);
        // the far edge lies at l.u along dir; a point of it on the wall's plane
        const upv = V.norm(V.sub(dir, V.mul(n, V.dot(dir, n)))), base = V.add(g.p, V.mul(h, (l.h0 + l.h1) / 2 - V.dot(g.p, h)));
        const onWall = V.add(base, V.mul(n, c0 - V.dot(base, n)));
        const p = V.add(onWall, V.mul(upv, (l.u - V.dot(onWall, dir)) / V.dot(upv, dir)));
        const u1 = V.norm(V.sub(dir, V.mul(h, V.dot(dir, h))));
        let u2 = V.norm(V.cross(h, u1)); if (V.dot(u2, n) < 0) u2 = V.mul(u2, -1);
        const n2 = V.norm(V.add(V.mul(u2, Math.cos(a)), V.mul(u1, Math.sin(a)))), c1 = V.dot(p, n2);
        let m = a > 0
          ? ctx.T(ctx.T(prismOf(ctx, B, fi, fc, size, 0, fail).trimByPlane(n, c0 - hair)).trimByPlane(V.mul(n2, -1), -c1))
          : ctx.T(ctx.T(prismOf(ctx, B, fi, fc, size, hair, fail).trimByPlane(V.mul(n, -1), -c0 - hair)).trimByPlane(n2, c1));
        for (const [mm, c] of [...own, [pull, lo], [V.mul(pull, -1), -hi]]) m = ctx.T(m.trimByPlane(mm, c));
        if (m.isEmpty() || !(m.volume() > 3 * hair * fc.area)) return;
        (a > 0 ? adds : cuts).push(m);
        surfs.push(MF.plane(`${f.id}.draft:${count++}`, n2, p));   // i18n-ignore: a face name (identifier)
        made.push({ fi, fc, n2, c2: c1, clip: own, tris: faceTris.get(fi) });
      });
    });
    return made;
  }

  const sides = !parting ? [0] : f.sides === 'one' ? [1] : f.sides === 'other' ? [-1] : [1, -1];
  const cuts = [], adds = [], surfs = [], passes = [];
  let count = 0, second = null;
  const spots = [];   // MW.1773: far edges, for the ledge and the second angle
  const refuseFar = (fc) => (why) => fail(t(why === 'level' ? 'draftedge.err.far_level' : 'draftedge.err.far_stacked', { face: words(fc.name) }));
  if (move) for (const side of [1, -1]) {
    const dir = side < 0 ? V.mul(pull, -1) : pull;
    if (!sides.includes(side)) continue;
    for (const [fi, hinges] of flat) {
      const fc = B.faces[fi], h = V.norm(V.cross(pull, fc.n));
      const wall = [...fc.n, V.dot(fc.o, fc.n)].map((x) => Math.round(x / eps / 4)).join(',');
      for (const g of hinges) {
        const ga = V.dot(g.p, h), gb = V.dot(g.q, h);
        let up = V.norm(V.cross(fc.n, g.e)); if (V.dot(up, dir) < 0) up = V.mul(up, -1);
        for (const l of farEdges(B, faceTris.get(fi), fc, dir, h, (x) => V.dot(V.sub(x, g.p), up) > eps * 4, eps, refuseFar(fc))) {
          if (Math.min(l.h1, Math.max(ga, gb)) - Math.max(l.h0, Math.min(ga, gb)) <= eps) continue;
          spots.push({ wall, side, a: Math.max(l.h0, Math.min(ga, gb)), b: Math.min(l.h1, Math.max(ga, gb)), u: side * l.u,
            line: [{ at: ga, u: V.dot(g.p, pull) }, { at: gb, u: V.dot(g.q, pull) }] });
        }
      }
    }
    for (const [fi, hinges] of round) {
      const fc = B.faces[fi], c = hinges[0].c, far = farCircle(B, faceTris.get(fi), dir, V.dot(c, dir), eps, refuseFar(fc));
      if (far === null) continue;
      const u = V.dot(c, pull), d = V.norm(fc.axis.d), foot = V.sub(fc.axis.o, V.mul(d, V.dot(fc.axis.o, d)));
      const wall = 'o' + [...foot, fc.r || 0].map((x) => Math.round(x / eps / 4)).join(',');
      spots.push({ wall, side, a: 0, b: size, u: side * far, line: [{ at: size / 2, u }] });
    }
  }
  for (const side of sides) {
    const dir = side < 0 ? V.mul(pull, -1) : pull, pieces = [], rounds = [];
    const a = side < 0 ? a2 : a1;
    if (!a) continue;   // MW.1773: this side is left upright
    const firstOfSide = count;
    for (const [fi, hinges] of flat) {
      const fc = B.faces[fi], n = fc.n, c0 = V.dot(fc.o, n);
      const h = V.norm(V.cross(dir, n)), vs = verts(fi);
      let lo = Infinity, hi = -Infinity;
      for (const x of vs) { const u = V.dot(x, pull); lo = Math.min(lo, u); hi = Math.max(hi, u); }
      if (move) {
        const made = movePieces(fi, fc, hinges, dir, a, vs, lo, hi);
        pieces.push(...made);
        continue;
      }
      const list1 = hinges.filter((g) => g.s > Math.sin(Math.abs(a)) + 1e-6 || !parting).map((g) => {
        const u1 = V.norm(V.sub(dir, V.mul(g.e, V.dot(dir, g.e))));
        let u2 = V.norm(V.cross(g.e, u1)); if (V.dot(u2, n) < 0) u2 = V.mul(u2, -1);
        const st = Math.sin(a) / g.s, n2 = V.norm(V.add(V.mul(u2, Math.sqrt(1 - st * st)), V.mul(u1, st)));
        const ha = V.dot(g.p, h), hb = V.dot(g.q, h);
        let up = V.norm(V.cross(n, g.e)); if (V.dot(up, dir) < 0) up = V.mul(up, -1);
        return { ...g, n2, c1: V.dot(g.p, n2), h0: Math.min(ha, hb), h1: Math.max(ha, hb), pa: ha <= hb ? g.p : g.q, pb: ha <= hb ? g.q : g.p, up, clip: [] };
      }).sort((x, y) => x.h0 + x.h1 - y.h0 - y.h1);
      for (let i = 0; i + 1 < list1.length; i++) {
        const A = list1[i], C = list1[i + 1];
        const same = V.len(V.sub(A.n2, C.n2)) < 1e-7 && Math.abs(A.c1 - C.c1) < eps;
        if (same) continue;
        if (C.h0 < A.h1 - eps) fail(w('draftedge.err.stacked', { face: words(fc.name) }));
        let m = h, c = (A.h1 + C.h0) / 2;
        if (V.len(V.sub(A.pb, C.pa)) <= eps) {   // the two meet: split along the line where the new planes cross
          const Lx = V.cross(A.n2, C.n2);
          if (V.len(Lx) > 1e-9) { const mx = V.norm(V.cross(n, Lx)); if (Math.abs(V.dot(mx, h)) > 1e-6) m = V.dot(mx, h) < 0 ? V.mul(mx, -1) : mx; }
          c = V.dot(A.pb, m);
        }
        A.clip.push([V.mul(m, -1), -c]); C.clip.push([m, c]);
      }
      for (const g of list1) {
        if (side) {
          if (!vs.some((x) => V.dot(V.sub(x, g.p), g.up) > eps * 4)) continue;   // nothing of the wall on this side (`up` points along `dir`)
          g.clip.push([g.up, V.dot(g.p, g.up)]);
        }
        const prism = prismOf(ctx, B, fi, fc, size, hair, fail);
        let cut = ctx.T(ctx.T(prism.trimByPlane(V.mul(n, -1), -c0 - hair)).trimByPlane(g.n2, g.c1));
        const tight = prismOf(ctx, B, fi, fc, size, 0, fail);   // added material does not reach past the outline
        let more = ctx.T(ctx.T(tight.trimByPlane(n, c0 - hair)).trimByPlane(V.mul(g.n2, -1), -g.c1));
        for (const [m, c] of [...g.clip, [pull, lo], [V.mul(pull, -1), -hi]]) { cut = ctx.T(cut.trimByPlane(m, c)); more = ctx.T(more.trimByPlane(m, c)); }
        const some = (m) => !m.isEmpty() && m.volume() > 3 * hair * fc.area;   // not only the hair the wedge reaches past the face
        const doCut = some(cut) && !(parting && a < 0), doAdd = some(more) && !(parting && a > 0);
        if (!doCut && !doAdd) continue;
        const name = `${f.id}.draft:${count++}`;   // i18n-ignore: a face name (identifier)
        if (doCut) cuts.push(cut);
        if (doAdd) adds.push(more);
        surfs.push(MF.plane(name, g.n2, g.p));
        pieces.push({ fi, fc, n2: g.n2, c2: g.c1, clip: g.clip, tris: faceTris.get(fi) });
      }
    }
    for (const [fi, hinges] of round) {
      const fc = B.faces[fi], c = hinges[0].c, u = V.dot(c, dir);
      if (hinges.some((g) => Math.abs(V.dot(g.c, dir) - u) > eps)) fail(w('draftedge.err.stacked', { face: words(fc.name) }));
      if (side && !verts(fi).some((x) => V.dot(x, dir) - u > eps * 4)) continue;
      // MW.1773: Move turns about the far circle; the wall then grows towards the line
      const far = move ? farCircle(B, faceTris.get(fi), dir, u, eps, refuseFar(fc)) : null;
      if (move && far === null) continue;
      const o = move ? V.add(c, V.mul(dir, far - u)) : c;
      const name = `${f.id}.draft:${count++}`;   // i18n-ignore: a face name (identifier)
      const r = draftRound(fc, fi, { name: fc.name }, name, { B, ctx, neutral: { o, n: dir }, pull: dir, a, range: move ? [u - far, size * 2] : side ? [0, size * 2] : null, facets: true });
      const noCut = move ? a > 0 : parting && a < 0, noAdd = move ? a < 0 : parting && a > 0;
      if (r.cut && !noCut) cuts.push(r.cut);
      if (r.add && !noAdd) adds.push(r.add);
      surfs.push(r.surf);
      rounds.push({ fi, fc, tris: faceTris.get(fi), solid: r.solid, out: r.out, from: side || parting ? u : -size * 1e3 });
    }
    if (side < 0 && count > firstOfSide) second = `${f.id}.draft:${firstOfSide}`;   // i18n-ignore: a face name (identifier)
    passes.push({ dir, pieces, rounds, a });
  }

  // corner pieces: two drafted walls that meet sharply and whose own wedges stop short of each other
  for (const { dir, pieces, rounds, a } of passes) {
    const walls = [...new Map(pieces.map((p) => [p.fi, p])).values()];
    for (const s of sharedEdges(B, walls, dir)) {
      const nA = walls[s.i].fc.n, nB = walls[s.j].fc.n;
      if (Math.abs(V.dot(nA, nB)) > 0.999 || !(s.u1 - s.u0 > tol * 10)) continue;
      let far = 0;
      for (const ti of walls[s.j].tris) for (let k = 0; k < 3; k++) { const d = V.dot(V.sub(pt(P, I[ti * 3 + k]), s.at), nA); if (Math.abs(d) > Math.abs(far)) far = d; }
      const convex = far < 0;
      // the middle of the shared edge: where the new planes pass outside it the wedges add material there, else they cut
      const probe = V.add(s.at, V.mul(dir, (s.u0 + s.u1) / 2 - V.dot(s.at, dir)));
      // MW.1773: with Move the line may lie anywhere along the shared edge: only the clips across the wall decide
      const mine = (fi) => pieces.filter((p) => p.fi === fi && p.clip.every(([m, c]) => (move && Math.abs(V.dot(m, dir)) > 0.1) || V.dot(m, probe) >= c - eps));
      for (const A of mine(walls[s.i].fi)) for (const C of mine(walls[s.j].fi)) {
        const outward = (p) => V.dot(p.n2, probe) < p.c2 - eps;
        const widen = move ? a > 0 : parting ? a < 0 : outward(A) && outward(C);
        if (convex !== widen) continue;
        if (!parting && !widen && (outward(A) || outward(C))) continue;   // one adds, one cuts: the two wedges meet
        let m = ctx.T(ctx.T(ctx.M.Manifold.cube([8 * size, 8 * size, 8 * size], true)).translate(s.at));
        const keep = (nn, c) => { m = ctx.T(m.trimByPlane(nn, c)); };
        for (const p of [A, C]) {
          const n = p.fc.n, c = V.dot(p.fc.o, n);
          if (widen) { keep(n, c - hair); keep(V.mul(p.n2, -1), -p.c2); }
          else { keep(V.mul(n, -1), -c - hair); keep(p.n2, p.c2); }
          for (const [mm, cc] of p.clip) keep(mm, cc);
        }
        keep(dir, s.u0); keep(V.mul(dir, -1), -s.u1);
        if (!m.isEmpty()) (widen ? adds : cuts).push(m);
      }
    }
    if (rounds.length && walls.length) for (const r of rounds) {
      const rc = roundCorners(ctx, B, [...walls, r], dir, move ? -a : a, size, hair, r.from, ctx.part.resolution || 64);
      cuts.push(...rc.cuts); adds.push(...rc.adds);
    }
  }

  // the wedges' end and side faces lie on the body's own flat faces: said here, so they keep those faces' names
  B.faces.forEach((fc, fi) => { if (fc.type === 'plane' && fc.name && !flat.has(fi)) surfs.push(MF.plane(fc.name, fc.n, fc.o)); });

  const join = (l) => (l.length === 1 ? l[0] : ctx.T(ctx.M.Manifold.union(l)));
  const tools = [];
  if (cuts.length) tools.push({ m: join(cuts), op: 'cut', surfs });
  if (adds.length) tools.push({ m: join(adds), op: 'add', surfs });
  if (!tools.length) fail(w('draftedge.err.none'));
  if (!move) return { tools, info: { draftEdges: { pieces: count, ...(second ? { second } : {}) } } };
  const m = measure(spots, sides.includes(1) ? Math.tan(a1) : 0, sides.includes(-1) ? Math.tan(a2) : 0, eps);
  if (sides.length < 2) m.ledge = 0;   // one side only: the step is the draft itself
  return { tools, info: { draftEdges: { pieces: count, move: m, left, ...(second ? { second } : {}) } }, ...(m.ledge ? { warning: t('draftedge.move.ledge_note', { w: String(+m.ledge.toFixed(3)) }) } : {}) };
}
