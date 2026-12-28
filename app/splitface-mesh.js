/* SPDX-License-Identifier: Apache-2.0 */
/**
 * splitface-mesh.js — 0.15 MW.820: the Split face feature on the mesh kernel (DOM-free).
 *
 * The solid does not change; only its triangles are divided. The cutter is a set of straight lines in the picked face's plane (where
 * a plane or a flat face crosses it, or a sketch's lines carried onto it along the face's normal; the first and last line of a sketch
 * chain are carried on). Every edge of the face's own triangles that crosses a line gets a point there, and every triangle that uses
 * such an edge (the walls beside the face too) is divided with it, so the body stays closed. The triangles on one side of the cut then
 * move to a run of their own with a new original id whose one surface is the same plane under a new name (`<feature>.flat:<k>`).
 * A boolean keeps each triangle's original id, so later steps keep the two faces apart.
 * Result: { body, info: { splitFace: { solids, faces: [{ face, made, areas: [kept, made], solid }], volume0, volume } } }.
 * The part's one mesh holds every separate solid, so faces on several solids are cut by the one step (0.16); `solid` is 1-based.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { findFace } from './brep.js';
import { pointXY } from './sketch.js';
import { surfTables, putSurfs } from './scaleface-mesh.js';
import { listBodies } from './body-shells.js';
import { wordsOfFace } from './directface-mesh.js';
import { t } from './i18n.js';

const MAX_LINES = 64;

/** The one chain the sketch's straight lines make, as points in order, or fails in words. */
function chainOf(sk, frame, tol, fail) {
  const ents = sk.entities.filter((e) => !e.construction && e.type !== 'point');
  if (!ents.length) fail(t('splitface.err.sketch_empty'));
  if (ents.some((e) => e.type !== 'line') || sk.texts?.length) fail(t('splitface.err.sketch_curved'));
  if (ents.length > MAX_LINES) fail(t('splitface.err.sketch_many', { n: MAX_LINES }));
  const world = (id) => { const [x, y] = pointXY(sk, id); return V.add(frame.o, V.add(V.mul(frame.x, x), V.mul(frame.y, y))); };
  const pts = [], segs = [];
  const at = (p) => { let i = pts.findIndex((q) => V.len(V.sub(p, q)) <= tol); if (i < 0) i = pts.push(p) - 1; return i; };
  for (const e of ents) {
    const a = at(world(e.p1)), b = at(world(e.p2));
    if (a !== b) segs.push([a, b]);
  }
  const ends = pts.map((_, i) => segs.filter((s) => s.includes(i)).length);
  const start = ends.indexOf(1);
  if (!segs.length || ends.some((n) => n > 2) || start < 0) fail(t('splitface.err.sketch_chain'));
  const out = [pts[start]], used = new Set();
  for (let cur = start; ;) {
    const i = segs.findIndex((s, k) => !used.has(k) && s.includes(cur));
    if (i < 0) break;
    used.add(i);
    cur = segs[i][0] === cur ? segs[i][1] : segs[i][0];
    out.push(pts[cur]);
  }
  if (used.size !== segs.length) fail(t('splitface.err.sketch_chain'));
  return out;
}

/** The cutter on one face (outward normal n, a point c) → { lines: [{ o, m }] (m: unit, in the face), side(p) → true on the new face's side }. */
function cutterOn(n, c, cutter, tol, fail, face, miss) {
  if (cutter.plane) {
    const { o, m } = cutter.plane;
    const inFace = V.sub(m, V.mul(n, V.dot(m, n))), l = V.len(inFace);
    if (l < 1e-6) miss();
    // the line where the two planes meet, inside the face's plane: s(p) = (p − o)·m / l
    const u = V.mul(inFace, 1 / l), p0 = V.add(c, V.mul(u, -V.dot(V.sub(c, o), m) / l));
    return { lines: [{ o: p0, m: u }], side: (p) => V.dot(V.sub(p, p0), u) > 0 };
  }
  const q = cutter.chain.map((p) => V.sub(p, V.mul(n, V.dot(V.sub(p, c), n))));
  const u = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), w = V.cross(n, u);
  const flat = (p) => { const v = V.sub(p, c); return [V.dot(v, u), V.dot(v, w)]; };
  const Q = q.map(flat), k = Q.length - 1;
  for (let i = 0; i < k; i++) if (!(Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]) > tol)) fail(t('splitface.err.sketch_edge_on', { face }));
  const lines = [];
  for (let i = 0; i < k; i++) lines.push({ o: q[i], m: V.norm(V.cross(n, V.sub(q[i + 1], q[i]))) });
  // the chain with its first and last segment carried on without end: segment i runs t ∈ [lo, hi] along Q[i] → Q[i+1]
  const span = (i) => [i === 0 ? -Infinity : 0, i === k - 1 ? Infinity : 1];
  const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
  for (let i = 0; i < k; i++) for (let j = i + 2; j < k; j++) {
    const d = minus(Q[i + 1], Q[i]), e = minus(Q[j + 1], Q[j]), den = cross2(d, e);
    if (Math.abs(den) < 1e-12) continue;
    const g = minus(Q[j], Q[i]), a = cross2(g, e) / den, b = cross2(g, d) / den;
    if (a >= span(i)[0] && a <= span(i)[1] && b >= span(j)[0] && b <= span(j)[1]) fail(t('splitface.err.sketch_chain'));
  }
  // which side: the parity of a ray's crossings changes exactly at the chain (a direction no likely line runs along)
  const ray = [Math.cos(0.7345191), Math.sin(0.7345191)];
  const parity = (p) => {
    let odd = false;
    for (let i = 0; i < k; i++) {
      const d = minus(Q[i + 1], Q[i]), den = cross2(ray, d);
      if (Math.abs(den) < 1e-12) continue;
      const g = minus(Q[i], p), along = cross2(g, d) / den, s = cross2(g, ray) / den, [lo, hi] = span(i);
      if (along > 0 && s >= lo && s < hi) odd = !odd;
    }
    return odd;
  };
  // the new face is the one on the left of the first line, seen from outside the face
  const d0 = minus(Q[1], Q[0]), len0 = Math.hypot(...d0), step = Math.max(tol * 4, len0 * 1e-7);
  const left = parity([(Q[0][0] + Q[1][0]) / 2 - d0[1] / len0 * step, (Q[0][1] + Q[1][1]) / 2 + d0[0] / len0 * step]);
  return { lines, side: (p) => parity(flat(p)) === left };
}

/** The body's triangles as a list that can be divided. */
function soup(gm) {
  const np = gm.numProp, vp = Array.from(gm.vertProperties), rep = Array.from({ length: vp.length / np }, (_, i) => i);
  const from = gm.mergeFromVert ? Array.from(gm.mergeFromVert) : [], to = gm.mergeToVert ? Array.from(gm.mergeToVert) : [];
  from.forEach((a, i) => { rep[a] = to[i]; });
  for (let i = 0; i < rep.length; i++) while (rep[rep[i]] !== rep[i]) rep[i] = rep[rep[i]];
  const tris = [], runs = gm.runIndex, fid = gm.faceID;
  for (let r = 0; r + 1 < runs.length; r++) for (let ti = runs[r] / 3; ti < runs[r + 1] / 3; ti++) {
    tris.push({ v: [gm.triVerts[ti * 3], gm.triVerts[ti * 3 + 1], gm.triVerts[ti * 3 + 2]], run: r, fid: fid?.length ? fid[ti] : undefined, pick: -1, at: ti });
  }
  const pos = (i) => [vp[rep[i] * np], vp[rep[i] * np + 1], vp[rep[i] * np + 2]];
  return { np, vp, rep, from, to, tris, pos };
}

/**
 * The separate solids of a mesh, numbered from 1 in the order the body list counts them (body-shells.js). vertProperties with its
 * merge vectors, triVerts, and a face number per triangle → { n, of(triangle) }.
 */
function solidsOf(part, gm) {
  const S = soup({ ...gm, numProp: gm.numProp, runIndex: [0, gm.triVerts.length], faceID: null });
  const positions = new Float32Array(S.vp.length / S.np * 3);
  for (let i = 0; i < positions.length / 3; i++) positions.set(S.pos(i), i * 3);
  const indices = Uint32Array.from(gm.triVerts, (v) => S.rep[v]);
  const list = listBodies(part, { mesh: { positions, indices, triFace: new Int32Array(indices.length / 3) } });
  const of = new Int32Array(indices.length / 3);
  list.forEach((b, i) => { for (const ti of b.tris) of[ti] = i + 1; });
  return { n: list.length, of: (ti) => of[ti] };
}

/** A face in words for a message: the half a Split face made has its own word; the others as directface-mesh.js says them. */
function faceLabel(part, name) {
  const m = /^(f\d+)\.flat:(\d+)/.exec(name || '');
  const g = m && part.features.find((x) => x.id === m[1] && x.type === 'splitface');
  return g ? t('app.face.words', { feature: g.name, kind: t('splitface.ui.half', { n: m[2] }) }) : wordsOfFace(part, name);
}

/** A place of a triangle that stays the same however the mesh orders its triangles and corners. */
const triKey = (corners) => corners.map((p) => p.map(Math.fround).join(',')).sort().join(';');

/** Divide every triangle that uses an edge of face `pick` which crosses the line. */
function divide(S, pick, line, tol) {
  const s = new Map();
  const side = (i) => { const r = S.rep[i]; let x = s.get(r); if (x === undefined) { x = V.dot(V.sub(S.pos(r), line.o), line.m); if (Math.abs(x) <= tol) x = 0; s.set(r, x); } return x; };
  const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  const crossed = new Set();
  for (const tr of S.tris) if (tr.pick === pick) for (let k = 0; k < 3; k++) {
    const a = tr.v[k], b = tr.v[(k + 1) % 3];
    if (side(a) * side(b) < 0) crossed.add(key(S.rep[a], S.rep[b]));
  }
  if (!crossed.size) return;
  const made = new Map(), first = new Map();
  // the new point on edge a–b (one per pair of property points; those at one place are merged)
  const mid = (a, b) => {
    const k = key(a, b);
    let m = made.get(k);
    if (m !== undefined) return m;
    const [p, q] = a < b ? [a, b] : [b, a];
    const sp = side(p), sq = side(q), u = sp / (sp - sq), { np, vp } = S;
    m = vp.length / np;
    for (let j = 0; j < np; j++) vp.push(vp[p * np + j] + (vp[q * np + j] - vp[p * np + j]) * u);
    const e = key(S.rep[a], S.rep[b]), one = first.get(e);
    if (one === undefined) { first.set(e, m); S.rep.push(m); } else { S.rep.push(one); S.from.push(m); S.to.push(one); }
    made.set(k, m);
    return m;
  };
  const far = (i, j) => V.len(V.sub(S.pos(i), S.pos(j)));
  const out = [];
  for (const tr of S.tris) {
    const [a, b, c] = tr.v;
    const cut = [crossed.has(key(S.rep[a], S.rep[b])), crossed.has(key(S.rep[b], S.rep[c])), crossed.has(key(S.rep[c], S.rep[a]))];
    const n = cut.filter(Boolean).length;
    if (!n) { out.push(tr); continue; }
    const add = (...v) => out.push({ ...tr, v });
    if (n === 3) {
      const x = mid(a, b), y = mid(b, c), z = mid(c, a);
      add(a, x, z); add(x, b, y); add(z, y, c); add(x, y, z);
      continue;
    }
    // turned so that the first edge is cut and, with two, the second too
    const turn = n === 1 ? cut.indexOf(true) : [0, 1, 2].find((i) => cut[i] && cut[(i + 1) % 3]);
    const [p, q, r] = [tr.v[turn], tr.v[(turn + 1) % 3], tr.v[(turn + 2) % 3]];
    if (n === 1) { const x = mid(p, q); add(p, x, r); add(x, q, r); continue; }
    const x = mid(p, q), y = mid(q, r);
    add(x, q, y);
    if (far(p, y) <= far(x, r)) { add(p, x, y); add(p, y, r); } else { add(p, x, r); add(x, y, r); }
  }
  S.tris = out;
}

const areaOf = (S, tr) => { const [a, b, c] = tr.v.map(S.pos); return V.len(V.cross(V.sub(b, a), V.sub(c, a))) / 2; };
const centreOf = (S, tr) => { const [a, b, c] = tr.v.map(S.pos); return V.mul(V.add(V.add(a, b), c), 1 / 3); };

export function installSplitfaceMesh(FEATURES, { fail, bodyFaces, sketchOf }) {
  FEATURES.splitface = (f, ctx) => {
    if (!ctx.body) fail(t('splitface.err.no_body'));
    if (!f.faces?.length) fail(t('splitface.err.pick'));
    const B = bodyFaces(ctx), gm = B.gm;
    const { tol, byName } = surfTables(ctx);

    const picked = new Map();   // face index → the face's name as picked
    for (const ref of f.faces) {
      const j = findFace(B.faces, ref);
      if (j < 0) fail(t('splitface.err.face_gone', { face: ref.name }));
      if (B.faces[j].type !== 'plane') fail(t('splitface.err.not_flat', { face: ref.name }));
      picked.set(j, B.faces[j].name);
    }

    // the cutter: a plane, or a chain of sketch lines
    let cutter;
    const T = f.tool || {};
    if (T.kind === 'base') { const p = V.BASE_PLANES[T.name]; cutter = { plane: { o: p.o, m: p.n } }; }
    else if (T.kind === 'ref') {
      const g = ctx.refGeom?.get(T.feature);
      if (!g || g.kind !== 'plane') fail(t('model.kernel.ref_plane_not_built'));
      cutter = { plane: { o: g.frame.o, m: g.frame.n } };
    } else if (T.kind === 'face') {
      const j = findFace(B.faces, T.face);
      if (j < 0) fail(t('splitface.err.cutter_gone', { face: T.face.name }));
      if (B.faces[j].type !== 'plane') fail(t('splitface.err.cutter_round', { face: T.face.name }));
      if (picked.has(j)) fail(t('splitface.err.cutter_self', { face: T.face.name }));
      cutter = { plane: { o: B.faces[j].o, m: V.norm(B.faces[j].n) } };
    } else if (T.kind === 'plane') {
      cutter = { plane: { o: T.o, m: T.n } };   // draft-parting.js hands the plane itself (never read from a file)
    } else {
      const { sk, frame } = sketchOf(ctx, f.sketch);
      cutter = { chain: chainOf(sk, frame, tol, fail) };
    }

    const S = soup(gm);
    const list = [...picked.keys()];
    for (const tr of S.tris) tr.pick = list.indexOf(B.triFace[tr.at]);

    const done = [], fresh = [], keep = [];
    let before0 = null;   // the solids as they are before the step, counted only when a message needs them
    list.forEach((j, k) => {
      const face = B.faces[j], name = picked.get(j);
      const n = V.norm(face.n), c = face.at;
      // a point of the plane itself (the face's middle can be off it by the float positions' rounding)
      const on = V.sub(c, V.mul(n, V.dot(V.sub(c, face.o), n)));
      const miss = () => {
        before0 ||= solidsOf(ctx.part, gm);
        const words = faceLabel(ctx.part, name);
        fail(before0.n > 1 ? t('splitface.err.misses_solid', { face: words, solid: before0.of(B.triFace.indexOf(j)) }) : t('splitface.err.misses_face', { face: words }));
      };
      const C = cutterOn(n, on, cutter, tol, fail, name, miss);
      for (const line of C.lines) divide(S, k, line, tol);
      const areas = [0, 0], mine = [];
      for (const tr of S.tris) if (tr.pick === k) {
        const isNew = C.side(centreOf(S, tr));
        areas[isNew ? 1 : 0] += areaOf(S, tr);
        if (isNew) mine.push(tr);
      }
      if (!(areas[0] > tol * tol * 100) || !(areas[1] > tol * tol * 100)) miss();
      const made = `${f.id}.flat:${k + 1}`;   // i18n-ignore: a face name (identifier)
      for (const tr of mine) tr.made = k;
      keep.push(triKey(S.tris.find((tr) => tr.pick === k && tr.made === undefined).v.map(S.pos)));
      done.push({ face: name, made, areas });
      fresh.push({ name: made, n, o: on, from: gm.runOriginalID[S.tris.find((tr) => tr.pick === k).run] });
    });

    // the mesh again: the old runs, then one run for each new face
    const runs = gm.runOriginalID.length, base = ctx.M.Manifold.reserveIDs(fresh.length);
    const groups = [...Array(runs + fresh.length)].map(() => []);
    for (const tr of S.tris) groups[tr.made === undefined ? tr.run : runs + tr.made].push(tr);
    const triVerts = new Uint32Array(S.tris.length * 3), faceID = new Uint32Array(S.tris.length);
    const runIndex = [0], runOriginalID = [];
    let at = 0;
    groups.forEach((g, i) => {
      if (!g.length) return;
      for (const tr of g) { triVerts.set(tr.v, at * 3); faceID[at] = tr.fid ?? 0; at++; }
      runIndex.push(at * 3);
      runOriginalID.push(i < runs ? gm.runOriginalID[i] : base + i - runs);
    });
    const data = { numProp: S.np, vertProperties: new Float32Array(S.vp), triVerts, runIndex: new Uint32Array(runIndex), runOriginalID: new Uint32Array(runOriginalID) };
    if (gm.faceID?.length) data.faceID = faceID;
    if (S.from.length) { data.mergeFromVert = new Uint32Array(S.from); data.mergeToVert = new Uint32Array(S.to); }
    const before = ctx.body.volume();
    const body = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh(data)));
    if (body.status() !== 'NoError' || body.isEmpty() || Math.abs(body.volume() - before) > 1e-5 * Math.abs(before) + 1e-9) fail(t('splitface.err.not_solid'));

    // the surfaces: the faces cut in two are marked (Move face and Scale face look for it); the new halves get their own
    const changes = new Map();
    for (const name of new Set(picked.values())) for (const { oid, k } of byName.get(name) || []) changes.set(oid + ':' + k, { ...ctx.toolSurfs.get(oid)[k], split: true });
    putSurfs(ctx, changes);
    fresh.forEach((x, k) => {
      const oid = base + k;
      ctx.toolSurfs.set(oid, [{ ...MF.plane(x.name, x.n, x.o), split: true }]);
      ctx.origin?.set(oid, f.id);
      const style = ctx.styleOf?.get(x.from);
      if (style) ctx.styleOf.set(oid, { oid, body: style.body, colour: style.colour });
    });
    // a sketch on a new half: the frame a sketch on the other half has, else one seen from outside the face
    ctx.candidates.set(f.id, fresh.map((x, k) => {
      let frame = null;
      for (const l of ctx.candidates.values()) { frame = l.find((cand) => V.dot(cand.frame.n, x.n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(x.o, cand.frame.o), cand.frame.n)) <= tol * 20)?.frame ?? null; if (frame) break; }
      return { ref: { face: 'flat', entity: String(k + 1) }, frame: frame || V.frameFor(x.n, V.mul(x.n, V.dot(x.o, x.n))) };
    }));

    // which solid each face is on, counted on the body as it is now
    const gm2 = body.getMesh(), now = solidsOf(ctx.part, gm2);
    if (now.n > 1) {
      const at = new Map(keep.map((k, i) => [k, i])), np = gm2.numProp;
      for (let ti = 0; ti < gm2.triVerts.length / 3; ti++) {
        const k = at.get(triKey([0, 1, 2].map((c) => { const v = gm2.triVerts[ti * 3 + c] * np; return [gm2.vertProperties[v], gm2.vertProperties[v + 1], gm2.vertProperties[v + 2]]; })));
        if (k !== undefined) done[k].solid = now.of(ti);
      }
    } else for (const d of done) d.solid = 1;

    return { body, info: { splitFace: { solids: now.n, faces: done, volume0: before, volume: body.volume() } } };
  };
}
