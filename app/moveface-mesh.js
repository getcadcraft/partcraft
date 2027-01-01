/* SPDX-License-Identifier: Apache-2.0 */
/**
 * moveface-mesh.js — 0.15 MW.790: the Move face feature on the mesh kernel (DOM-free).
 *
 * The same machine as Scale face (scaleface-mesh.js) with a shift instead of a scale: the points of the picked named face's own
 * triangles (never a second face in the same plane elsewhere) all move by distance × direction, the walls that share them follow,
 * and the shared checks refuse a flipped triangle, a body that cuts through itself and a result that is no solid; a point of the
 * face that lands on another part of the surface (a zero-thickness skin) is refused too. Surfaces after the step: the moved face is
 * the same plane, shifted; a wall the shift leaves on its surface (a plane along it, a cylinder whose axis is along it) keeps it;
 * another flat wall is refitted as a plane; anything else is `other`.
 * 0.17 MW.1494: several faces, on any bodies, in one step. All points are solved first and the mesh is warped once, so the step is all
 * or nothing. A point shared by two picked faces moves once: by the common direction, or (straight out of each face) by the smallest
 * shift that puts it on both moved planes. Turn tilts every picked face about one axis and re-meets the neighbors as Replace face does
 * (offsetStep with planes of its own).
 * 0.16 MW.1672: dir { v } (the move itself), and faces of any kind with every direction but 'normal'. A whole hole, pocket or boss
 * moved along the face it sits on is taken out and made again (moveface-whole.js); everything else is the warp. A moved curved
 * face is the same surface shifted. movedFace.beside says per neighbor what happened: longer, leaned, bent or same.
 * Result: { body, info: { movedFace: { face (the last), faces, distance, dir, at, area, volume0, volume, moved, surfaces, bodies?, checked } } }
 * or { body, info: { turnedFaces: { faces, angle, axis, through, volume0, volume, bodies?, checked } } }.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { flatFace, warpFace, surfTables, putSurfs, widen, refit, sizeFault } from './scaleface-mesh.js';
import { movefaceProblem, isVec, isStill } from './moveface.js';
import { wholeMove } from './moveface-whole.js';   // 0.16 MW.1672
import { vecWords } from './moveface-words.js';
import { copyStep } from './copy-faces.js';   // 0.16 MW.1583
import { findFace } from './brep.js';
import { copyWords } from './copy-faces-words.js';
import { t } from './i18n.js';

const TOUCH_CAP = 4e7;   // moved points × triangles; beyond it the touch test is skipped and the step says so

/** Is p on triangle abc (its sides included), within tol? */
export function onTriangle(p, a, b, c, tol) {
  const e1 = V.sub(b, a), e2 = V.sub(c, a), nr = V.cross(e1, e2), l2 = V.dot(nr, nr);
  if (!(l2 > 1e-24)) return false;
  const v = V.sub(p, a);
  if (Math.abs(V.dot(v, nr)) > tol * Math.sqrt(l2)) return false;
  const s = V.dot(V.cross(v, e2), nr) / l2, u = V.dot(V.cross(e1, v), nr) / l2;
  return s >= -1e-9 && u >= -1e-9 && s + u <= 1 + 1e-9;
}

/** Does a moved point land on a triangle that does not move (and was not on it before)? → true | false | null (too big to say). */
export function touches(P, newP, I, onFace, movedTri, tol) {
  const nt = I.length / 3;
  if (onFace.size * nt > TOUCH_CAP) return null;
  const at = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
  for (const i of onFace) {
    const q = at(newP, i), was = at(P, i);
    for (let ti = 0; ti < nt; ti++) {
      if (movedTri[ti]) continue;
      const a = at(P, I[ti * 3]), b = at(P, I[ti * 3 + 1]), c = at(P, I[ti * 3 + 2]);
      if (onTriangle(q, a, b, c, tol) && !onTriangle(was, a, b, c, tol)) return true;
    }
  }
  return false;
}

/** A straight picked edge as { d: unit direction, a: a point on it }. */
function edgeLine(ref, B, { fail, findEdge }) {
  const i = findEdge(B.edges, ref), e = i < 0 ? null : B.edges[i];
  if (!e) fail(t('moveface.err.edge_gone'));
  if (e.type !== 'line') fail(t('moveface.err.edge_round'));
  return { d: V.norm(V.sub(e.b, e.a)), a: e.a };
}
const WORLD = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const firstSign = (d) => d.find((x) => Math.abs(x) > 1e-9) || 1;

/** The direction of the step as a unit vector. A list of directions takes the first face's say on which way an edge points. */
function direction(f, ctx, face, tools) {
  if (f.dir === 'normal') return face.n;
  if (isVec(f.dir)) return V.norm(f.dir.v);
  if (typeof f.dir === 'string') return WORLD[f.dir];
  if (f._dir) return f._dir;   // Exact Solids, faces on several bodies: the way the first body's faces went (krn-build.js)
  const { d } = f._line || edgeLine(f.dir.edge, face.B, tools);
  // an edge has no way round of its own: out of the face when it leans out of it, else toward + along its first axis
  const k = face.n ? V.dot(d, face.n) : 0;
  return (Math.abs(k) > 1e-9 ? k < 0 : firstSign(d) < 0) ? V.mul(d, -1) : d;
}

/** p turned about the unit axis a by the angle whose cosine and sine are c and s. */
const turnVec = (p, a, c, s) => V.add(V.add(V.mul(p, c), V.mul(V.cross(a, p), s)), V.mul(a, V.dot(a, p) * (1 - c)));

/** A face of any kind as flatFace gives a flat one (0.16 MW.1672): no normal of its own (n null). */
function curvedFace(B, fi) {
  const Pp = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, onFace = new Set();
  const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]];
  let area = 0, cen = [0, 0, 0];
  for (let ti = 0; ti < nt; ti++) {
    if (B.triFace[ti] !== fi) continue;
    const a = vert(I[ti * 3]), b = vert(I[ti * 3 + 1]), c = vert(I[ti * 3 + 2]), A = V.len(V.cross(V.sub(b, a), V.sub(c, a))) / 2;
    area += A; cen = V.add(cen, V.mul(V.add(V.add(a, b), c), A / 3));
    for (let k = 0; k < 3; k++) onFace.add(I[ti * 3 + k]);
  }
  return { B, Pp, I, nt, fi, onFace, n: null, area, cen: V.mul(cen, 1 / (area || 1)) };
}

/** The picked faces of a step, each as flatFace gives it, a face picked twice taken once. Straight out of the face, a round wall is
 *  sent to Offset face and another curved face is refused; along an axis, an edge or by X, Y, Z any face goes (MW.1672). */
function pickedFaces(f, ctx, { bodyFaces, fail }) {
  const out = [], B0 = bodyFaces(ctx);
  for (const ref of f.faces) {
    const j = findFace(B0.faces, ref);
    const curved = j >= 0 && B0.faces[j].type !== 'plane';
    if (curved && (f.turn || f.dir === 'normal')) {
      if (B0.faces[j].type === 'cylinder') fail(t('moveface.err.round_wall'));
      fail(f.turn ? t('moveface.err.not_flat', { face: ref.name }) : vecWords('moveface.vec.err.curved_normal', { face: ref.name }));
    }
    const face = curved ? curvedFace(B0, j) : flatFace(ctx, ref, { bodyFaces, fail, ns: 'moveface' });
    if (!(face.area > 0)) fail(t('moveface.err.face_gone', { face: ref.name }));
    if (!out.some((x) => x.fi === face.fi)) out.push({ ...face, ref });
  }
  return out;
}

/** Turn: every picked face's plane is tilted about one axis; the corners are solved as Replace face solves them. */
function turnStep(f, ctx, tools, dry) {
  const { fail, bodyFaces, pointOf, offsetStep } = tools;
  const list = pickedFaces(f, ctx, tools), B = list[0].B;
  const line = typeof f.turn.axis === 'string' ? { d: WORLD[f.turn.axis] } : f._line || edgeLine(f.turn.axis.edge, B, tools);
  const axis = firstSign(line.d) < 0 ? V.mul(line.d, -1) : line.d;
  const through = f.turn.through ? pointOf(f.turn.through, ctx) : list[0].cen;
  const a = f.turn.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  for (const x of list) if (V.len(V.cross(x.n, axis)) < 1e-6) fail(t('moveface.err.turn_flat', { face: x.ref.name }));
  const targets = (B2, M, picked) => new Map([...picked.keys()].map((j) => [j, { n: V.norm(turnVec(M[j].n, axis, c, s)), o: V.add(through, turnVec(V.sub(M[j].cen, through), axis, c, s)), dist: null }]));
  const g = { id: f.id, type: 'offsetface', name: f.name, faces: list.map((x) => x.ref), distance: 1 };
  let out;
  try { out = offsetStep(g, ctx, { fail, bodyFaces, targets }, dry); }
  catch (e) {
    if (e?.constructor?.name !== 'FeatureError') throw e;
    if (['folds', 'cuts', 'not_solid'].includes(e.info?.why)) fail(t('moveface.err.turn_' + e.info.why));   // MW.1766: by the code, not the words
    throw e;
  }
  if (dry) return null;
  const o = out.info.offsetFace;
  return { body: out.body, info: { turnedFaces: { faces: o.faces, angle: f.turn.angle, axis: [...axis], through: [...through], volume0: o.volume0, volume: o.volume, ...(o.bodies ? { bodies: o.bodies } : {}), checked: o.checked } },
    ...(out.warning ? { warning: t('moveface.warn.unchecked') } : {}) };
}

/** Sketch planes are taken from the frames a feature offers for its faces (ctx.candidates), so a later sketch on a moved face or a leaning
 *  wall goes with it; a sketch before this step keeps the old place. The list is replaced, never edited: checkpoints share it. */
export function follow(ctx, name, map) {
  const m = /^(f\d+)\.([A-Za-z]+)(?::([^@#]+))?$/.exec(name || ''), list = m && ctx.candidates?.get(m[1]);
  if (!list) return;
  ctx.candidates.set(m[1], list.map((c) => (c.ref.face === m[2] && (m[3] === undefined || String(c.ref.entity) === m[3]) ? { ...c, frame: map(c.frame) } : c)));
}

const fkey = (p) => `${Math.fround(p[0])},${Math.fround(p[1])},${Math.fround(p[2])}`;   // as warpFace keys the moved points

/** One step: every picked face moved by the distance. Nothing in ctx changes until the whole step has been accepted. */
function moveStep(f, ctx, tools, dry) {
  const { fail, solveCorner, bodiesOf, volumesOf } = tools;
  const list = pickedFaces(f, ctx, tools), first = list[0];
  const { B, Pp, I, nt } = first;
  const vec = isVec(f.dir) ? f.dir.v : null, dist = vec ? V.len(vec) : f.distance;
  if (vec && isStill(vec)) {   // MW.1672: no move yet: the step waits, and the view can draw its arrows
    if (dry) return null;
    const last = list[list.length - 1], v0 = ctx.body.volume();
    return { info: { movedFace: { still: true, face: last.ref.name, faces: list.map((x) => x.ref.name), v: [0, 0, 0], distance: 0, dir: [0, 0, 1], at: last.cen, volume0: v0, volume: v0, beside: [] } }, warning: vecWords('moveface.vec.waits') };
  }
  const common = f.dir === 'normal' ? null : direction(f, ctx, first, tools);
  for (const x of list) { x.u = common || x.n; x.s = vec ? [...vec] : V.mul(x.u, f.distance); }
  // the arrows' and the panel's facts, kept on a refusal too so the move can be pulled back
  const last0 = list[list.length - 1], seen = () => ({ movedFace: { refused: true, face: last0.ref.name, faces: list.map((x) => x.ref.name), ...(vec ? { v: [...vec] } : {}), distance: dist, dir: [...last0.u], at: V.add(last0.cen, last0.s), beside: [] } });
  try {
  if (common) {
    const whole = wholeMove(f, ctx, list, V.mul(common, dist), { ...tools, follow }, dry);
    if (whole !== undefined) return whole;
  }

  // where each point of the picked faces goes: a point of several faces goes once
  const at = new Map();   // point → the picked faces it is on
  for (const x of list) for (const i of x.onFace) (at.get(i) || at.set(i, []).get(i)).push(x);
  const onFace = new Set(at.keys()), disp = new Map();
  for (const [i, xs] of at) {
    let d = xs[0].s;
    if (xs.length > 1 && !common) {
      const got = solveCorner(xs.map((x) => [x.n, f.distance]), 1e-4 * Math.abs(dist) + 1e-9);
      if (got.bad) fail(t('offsetface.err.corner', { face: xs[0].ref.name }));
      d = got.d;
    }
    disp.set(fkey([Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]]), d);
  }

  const { tol, sag, size, byName } = surfTables(ctx);
  const moveP = (p) => { const d = disp.get(fkey(p)); return d ? V.add(p, d) : p; };
  const { newP, movedTri, cut, body, before } = warpFace(ctx, { Pp, I, nt, onFace }, moveP, { fail, ns: 'moveface', name: first.ref.name });
  const touch = touches(Pp, newP, I, onFace, movedTri, tol);
  if (touch) fail(t('moveface.err.cuts', { face: first.ref.name }), sizeFault('moveface', 'cuts'));
  if (dry) return null;

  const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]], np = (i) => [newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]];
  const faceVerts = B.faces.map(() => new Set());
  for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) for (let k = 0; k < 3; k++) faceVerts[B.triFace[ti]].add(I[ti * 3 + k]);
  const taken = new Set(list.map((x) => x.fi));
  const changes = new Map(), added = [], report = [], beside = new Map();
  const RANK = { same: 0, longer: 1, leaned: 2, bent: 3 };
  const said = (name, did) => { if (!beside.has(name) || RANK[did] > RANK[beside.get(name)]) beside.set(name, did); };
  // a record another face of the same name also lies on (a face cut into pieces) stays for that one; the new one is added beside it
  const set = (oid, k, name, rec, own) => {
    if (B.faces.some((o, j) => j !== own && !taken.has(j) && o.name === name && ![...faceVerts[j]].some((i) => onFace.has(i)))) added.push({ oid, rec });
    else changes.set(oid + ':' + k, rec);
  };
  B.faces.forEach((fc, j) => {
    if (taken.has(j) || !fc.name) return;
    const vs = [...faceVerts[j]], ds = vs.filter((i) => onFace.has(i)).map((i) => V.sub(np(i), vert(i)));
    if (!ds.length) return;
    const together = ds.length === vs.length && ds.every((d) => V.len(V.sub(d, ds[0])) < 1e-9);   // the whole neighbor goes along
    for (const { oid, k } of byName.get(fc.name) || []) {
      const old = ctx.toolSurfs.get(oid)[k];
      const unit = ds.map((d) => V.norm(d));
      const stays = (old.type === 'plane' && unit.every((u) => Math.abs(V.dot(old.n, u)) < 1e-9)) || (old.type === 'cylinder' && unit.every((u) => Math.abs(V.dot(old.axis.d, u)) > 1 - 1e-9));
      let did = stays ? (together ? 'same' : 'longer') : 'bent';
      if (stays) { if (old.within || old.span) changes.set(oid + ':' + k, widen(old, vs.map(np), tol)); }
      else if (together && old.type !== 'plane' && old.type !== 'other') { set(oid, k, fc.name, MF.moveSurfs([old], V.translation(ds[0]), '')[0], j); did = 'same'; }
      else {
        const rec = old.type === 'plane' ? refit(old, vs.map(np), vs.map(vert), first.n, first.cen, { uniform: false, tol, sag, size }) : MF.other(fc.name);
        if (rec.type === 'plane') did = together ? 'same' : Math.abs(V.dot(rec.n, old.n)) > 1 - 1e-10 ? 'longer' : 'leaned';
        set(oid, k, fc.name, rec, j);
        if (rec.type === 'plane' && !B.faces.some((o, i) => i !== j && o.name === fc.name)) follow(ctx, fc.name, (fr) => {
          const out = V.dot(fr.n, rec.n) < 0 ? V.mul(rec.n, -1) : rec.n;
          return V.frameFor(out, V.sub(fr.o, V.mul(out, V.dot(V.sub(fr.o, rec.o), out))));
        });
      }
      said(fc.name, did);
      report.push({ name: fc.name, from: old.type, to: stays || did === 'same' ? old.type : did === 'bent' ? 'other' : 'plane' });
    }
  });
  // sketches on a moved face go with it (once for a name, and only when every face of that name moved the same way)
  const followed = new Set();
  for (const x of list) {
    const name = B.faces[x.fi].name;
    if (followed.has(name)) continue;
    followed.add(name);
    const same = B.faces.every((o, i) => o.name !== name || list.some((y) => y.fi === i && V.len(V.sub(y.s, x.s)) < 1e-9));
    if (same) follow(ctx, name, (fr) => ({ ...fr, o: V.add(fr.o, x.s) }));
  }
  // each moved face: the same plane, shifted (with the bounds that tell coincident surfaces apart)
  for (const x of list) {
    const pts = [...x.onFace].map(np), name = B.faces[x.fi].name;
    if (!x.n) {   // MW.1672: a curved face is the same surface, shifted
      const was = [...x.onFace].map(vert);
      for (const { oid, k } of byName.get(name) || []) {
        const old = ctx.toolSurfs.get(oid)[k];
        if (old.type !== 'plane' && old.type !== 'other' && liesOn(old, was, tol, sag)) set(oid, k, name, MF.moveSurfs([old], V.translation(x.s), '')[0], x.fi);
      }
      continue;
    }
    const inPlane = Math.abs(V.dot(x.n, x.u)) < 1e-9;
    for (const { oid, k } of byName.get(name) || []) {
      const old = ctx.toolSurfs.get(oid)[k], ck = oid + ':' + k;
      if (old.type !== 'plane') continue;
      if (inPlane) { if (old.within || old.span) changes.set(ck, widen(changes.get(ck) || old, pts, tol)); continue; }
      const off = (p) => Math.abs(V.dot(V.sub(p, old.o), old.n));
      if (!(off(x.cen) <= tol * 20)) continue;   // another piece's record
      const moved = { ...old, o: V.add(old.o, x.s) };
      if (old.within) moved.within = { ...old.within, o: V.add(old.within.o, x.s) };
      if (old.span) moved.span = { ...old.span, a: V.add(old.span.a, x.s) };
      set(oid, k, name, moved.within || moved.span ? widen(moved, pts, tol) : moved, x.fi);
    }
  }
  putSurfs(ctx, changes);
  for (const { oid, rec } of added) ctx.toolSurfs.set(oid, [...ctx.toolSurfs.get(oid), rec]);

  // faces on several bodies: each of those bodies, before and after
  const shells = bodiesOf(ctx, B), hit = new Map();
  for (const x of list) { const k = shells.ofFace.get(x.fi); if (k !== undefined) hit.set(k, (hit.get(k) || 0) + 1); }
  const after = hit.size > 1 ? volumesOf(shells, newP, I) : null;
  const bodies = after && [...hit.keys()].sort((p, q) => p - q).map((k) => ({ id: shells.list[k].id, name: shells.list[k].name, faces: hit.get(k), volume0: shells.list[k].volume, volume: after[k] }));

  const last = list[list.length - 1];
  return { body, info: { movedFace: { face: last.ref.name, faces: list.map((x) => x.ref.name), ...(vec ? { v: [...vec] } : {}), beside: [...beside].map(([name, did]) => ({ name, did })), distance: dist, dir: [...last.u], at: V.add(last.cen, last.s), area: list.reduce((sum, x) => sum + x.area, 0), volume0: before, volume: body.volume(), moved: onFace.size, surfaces: report, ...(bodies ? { bodies } : {}), checked: cut === false && touch === false } },
    ...(cut === null || touch === null ? { warning: t('moveface.warn.unchecked') } : {}) };
  } catch (e) {
    // MW.1766: only a distance along a direction has a size to search (By X, Y, Z does not)
    if (e && typeof e === 'object') { if (vec && e.info) delete e.info.code; if (!dry && !e.info?.movedFace) e.info = { ...seen(), ...e.info }; }
    throw e;
  }
}

/** Do the points lie on this surface record? (which of several records of one name is the picked face's) */
function liesOn(s, pts, tol, sag) {
  const some = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 16)) === 0), eps = tol * 20;
  const radial = (p) => { const v = V.sub(p, s.axis.o), h = V.dot(v, s.axis.d); return [V.len(V.sub(v, V.mul(s.axis.d, h))), h]; };
  const off = (d, r) => d <= r + eps && d >= r - (eps + sag * r);
  if (s.type === 'cylinder') return some.every((p) => off(radial(p)[0], s.r));
  if (s.type === 'sphere') return some.every((p) => off(V.len(V.sub(p, s.c)), s.r));
  return true;
}

/** `shared`: Offset face's own machinery (directface-mesh.js, which imports this file, so it is handed in). */
export function installMovefaceMesh(FEATURES, { fail, bodyFaces, findEdge, pointOf, shared }) {
  const { refuseByBody } = shared, tools = { ...shared, fail, bodyFaces, findEdge, pointOf };
  FEATURES.moveface = (f, ctx) => {
    const prob = movefaceProblem(f);
    if (prob && !(prob === 'moveface.err.zero' && isVec(f.dir))) fail(f.copy ? copyWords(prob) : t(prob));   // MW.1672: a By X, Y, Z of 0, 0, 0 waits
    if (!ctx.body) fail(t('moveface.err.no_body'));
    if (!f.faces?.length) fail(f.copy ? copyWords('moveface.copy.err.none') : t('moveface.err.pick'));
    if (f.copy) return copyStep(f, ctx, tools);
    const step = f.turn ? turnStep : moveStep;
    try { return step(f, ctx, tools); }
    catch (e) {
      const info = e?.info;
      try { refuseByBody(f, ctx, tools, e, (g) => step(g, ctx, tools, true)); }
      catch (e2) { if (info && e2 && typeof e2 === 'object') e2.info = info; throw e2; }
    }
  };
}
