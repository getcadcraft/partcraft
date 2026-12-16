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
 * Result: { body, info: { movedFace: { face, distance, dir, at, area, volume0, volume, moved, surfaces, checked } } }.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { flatFace, warpFace, surfTables, putSurfs, widen, refit } from './scaleface-mesh.js';
import { movefaceProblem } from './moveface.js';
import { t } from './i18n.js';

const TOUCH_CAP = 4e7;   // moved points × triangles; beyond it the touch test is skipped and the step says so

/** Is p on triangle abc (its sides included), within tol? */
function onTriangle(p, a, b, c, tol) {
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

/** The direction of the step as a unit vector. */
function direction(f, ctx, face, { fail, findEdge }) {
  if (f.dir === 'normal') return face.n;
  if (typeof f.dir === 'string') return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.dir];
  const i = findEdge(face.B.edges, f.dir.edge), e = i < 0 ? null : face.B.edges[i];
  if (!e) fail(t('moveface.err.edge_gone'));
  if (e.type !== 'line') fail(t('moveface.err.edge_round'));
  const d = V.norm(V.sub(e.b, e.a));
  // an edge has no way round of its own: out of the face when it leans out of it, else toward + along its first axis
  const k = V.dot(d, face.n), first = d.find((x) => Math.abs(x) > 1e-9) || 1;
  return (Math.abs(k) > 1e-9 ? k < 0 : first < 0) ? V.mul(d, -1) : d;
}

/** Sketch planes are taken from the frames a feature offers for its faces (ctx.candidates), so a later sketch on a moved face or a leaning
 *  wall goes with it; a sketch before this step keeps the old place. The list is replaced, never edited: checkpoints share it. */
export function follow(ctx, name, map) {
  const m = /^(f\d+)\.([A-Za-z]+)(?::([^@#]+))?$/.exec(name || ''), list = m && ctx.candidates?.get(m[1]);
  if (!list) return;
  ctx.candidates.set(m[1], list.map((c) => (c.ref.face === m[2] && (m[3] === undefined || String(c.ref.entity) === m[3]) ? { ...c, frame: map(c.frame) } : c)));
}

export function installMovefaceMesh(FEATURES, { fail, bodyFaces, findEdge }) {
  FEATURES.moveface = (f, ctx) => {
    const prob = movefaceProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('moveface.err.no_body'));
    if (!f.faces?.length) fail(t('moveface.err.pick'));
    const ref = f.faces[0];
    const face = flatFace(ctx, ref, { bodyFaces, fail, ns: 'moveface' });
    const { B, Pp, I, nt, fi, onFace, n, area, cen } = face;
    const u = direction(f, ctx, face, { fail, findEdge }), shift = V.mul(u, f.distance);
    const { tol, sag, size, byName } = surfTables(ctx);
    const { newP, movedTri, cut, body, before } = warpFace(ctx, face, (p) => V.add(p, shift), { fail, ns: 'moveface', name: ref.name });
    const touch = touches(Pp, newP, I, onFace, movedTri, tol);
    if (touch) fail(t('moveface.err.cuts', { face: ref.name }));

    const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]], np = (i) => [newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]];
    const faceVerts = B.faces.map(() => new Set());
    for (let ti = 0; ti < nt; ti++) if (B.triFace[ti] >= 0) for (let k = 0; k < 3; k++) faceVerts[B.triFace[ti]].add(I[ti * 3 + k]);
    const changes = new Map(), added = [], report = [];
    // a record another face of the same name also lies on (a face cut into pieces) stays for that one; the new one is added beside it
    const set = (oid, k, name, rec, own) => {
      if (B.faces.some((o, j) => j !== own && o.name === name && ![...faceVerts[j]].some((i) => onFace.has(i)))) added.push({ oid, rec });
      else changes.set(oid + ':' + k, rec);
    };
    B.faces.forEach((fc, j) => {
      if (j === fi || !fc.name) return;
      const vs = [...faceVerts[j]];
      if (!vs.some((i) => onFace.has(i))) return;
      for (const { oid, k } of byName.get(fc.name) || []) {
        const old = ctx.toolSurfs.get(oid)[k];
        const stays = (old.type === 'plane' && Math.abs(V.dot(old.n, u)) < 1e-9) || (old.type === 'cylinder' && Math.abs(V.dot(old.axis.d, u)) > 1 - 1e-9);
        if (stays) { if (old.within || old.span) changes.set(oid + ':' + k, widen(old, vs.map(np), tol)); }
        else {
          const rec = old.type === 'plane' ? refit(old, vs.map(np), vs.map(vert), n, cen, { uniform: false, tol, sag, size }) : MF.other(fc.name);
          set(oid, k, fc.name, rec, j);
          if (rec.type === 'plane' && !B.faces.some((o, i) => i !== j && o.name === fc.name)) follow(ctx, fc.name, (fr) => {
            const out = V.dot(fr.n, rec.n) < 0 ? V.mul(rec.n, -1) : rec.n;
            return V.frameFor(out, V.sub(fr.o, V.mul(out, V.dot(V.sub(fr.o, rec.o), out))));
          });
        }
        report.push({ name: fc.name, from: old.type, to: stays ? old.type : old.type === 'plane' ? 'plane' : 'other' });
      }
    });
    if (!B.faces.some((o, i) => i !== fi && o.name === B.faces[fi].name)) follow(ctx, B.faces[fi].name, (fr) => ({ ...fr, o: V.add(fr.o, shift) }));
    // the moved face: the same plane, shifted (with the bounds that tell coincident surfaces apart)
    const pts = [...onFace].map(np), inPlane = Math.abs(V.dot(n, u)) < 1e-9;
    for (const { oid, k } of byName.get(B.faces[fi].name) || []) {
      const old = ctx.toolSurfs.get(oid)[k];
      if (old.type !== 'plane') continue;
      if (inPlane) { if (old.within || old.span) changes.set(oid + ':' + k, widen(old, pts, tol)); continue; }
      const off = (p) => Math.abs(V.dot(V.sub(p, old.o), old.n));
      if (!(off(cen) <= tol * 20)) continue;   // another piece's record
      const moved = { ...old, o: V.add(old.o, shift) };
      if (old.within) moved.within = { ...old.within, o: V.add(old.within.o, shift) };
      if (old.span) moved.span = { ...old.span, a: V.add(old.span.a, shift) };
      set(oid, k, B.faces[fi].name, moved.within || moved.span ? widen(moved, pts, tol) : moved, fi);
    }
    putSurfs(ctx, changes);
    for (const { oid, rec } of added) ctx.toolSurfs.set(oid, [...ctx.toolSurfs.get(oid), rec]);

    return { body, info: { movedFace: { face: ref.name, distance: f.distance, dir: [...u], at: V.add(cen, shift), area, volume0: before, volume: body.volume(), moved: onFace.size, surfaces: report, checked: cut === false && touch === false } },
      ...(cut === null || touch === null ? { warning: t('moveface.warn.unchecked') } : {}) };
  };
}
