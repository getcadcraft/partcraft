/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-faces.js — 0.16 MW.1329: a linear or circular pattern that repeats picked faces (a hole, pocket, boss, fillet or rib)
 * of a body, with or without history (DOM-free; the mesh kernel).
 *
 *   lpattern / cpattern gain, written only when used:
 *     faces   [FaceRef] the picked faces ({ name, at }); seeds is then empty. They must be joined to each other.
 *     whole   false = just these faces; absent = each picked face brings the whole feature it belongs to (defeature.js grow)
 *
 * The "feature solid": the body is healed exactly as Defeature would heal it without those faces. Where the healed body holds
 * material the body does not, the feature is a hollow (healed minus body, cut at each copy); where the body holds material the
 * healed one does not, it stands out (body minus healed, added). Each copy is checked against the body as it stands before the
 * step: inside its bounds, the material a hollow cuts there, and every foot on a flat face that looks the same way.
 */
import { defeature } from './defeature.js';
import { healedSolid } from './defeature-mesh.js';
import { findFace } from './brep.js';
import * as MF from './meshfaces.js';
import * as V from './vec.js';
import { t } from './i18n.js';
import { mirrorWords } from './mirror-faces-words.js';
import { copyWords } from './copy-faces-words.js';

import { FACES_MAX, hasFaces, usesPatternFaces, readPatternFaces } from './pattern-faces-file.js';
export { FACES_MAX, hasFaces, usesPatternFaces, readPatternFaces };
export const FIT_SHARE = 0.999;   // the share of a hollow's volume that must be in material at a copy

/** The surface record (meshfaces.js) of a named face of the body, or null. */
function surfOf(rec) {
  const s = rec.surf;
  if (rec.type === 'plane') return MF.plane(rec.name, rec.n, rec.o);
  if (rec.type === 'cylinder') return MF.cylinder(rec.name, rec.axis.o, rec.axis.d, rec.r);
  if (rec.type === 'cone' && s) return MF.cone(rec.name, s.o, s.d, s.k);
  if (rec.type === 'sphere' && s) return MF.sphere(rec.name, s.c, s.r);
  if (rec.type === 'torus' && s) return MF.torus(rec.name, s.c, s.d, s.R, s.r);
  return null;
}

/** Are the faces `set` of the body one joined piece (each reached from the first over shared edges)? */
function joined(B, set) {
  const I = B.mesh.indices, edges = new Map(), adj = new Map([...set].map((i) => [i, new Set()]));
  for (let ti = 0; ti < I.length / 3; ti++) for (let k = 0; k < 3; k++) {
    const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ':' + v : v + ':' + u, a = B.triFace[ti], b = edges.get(key);
    if (b === undefined) edges.set(key, a);
    else if (a !== b && set.has(a) && set.has(b)) { adj.get(a).add(b); adj.get(b).add(a); }
  }
  const [first] = set, seen = new Set([first]), st = [first];
  while (st.length) for (const y of adj.get(st.pop())) if (!seen.has(y)) { seen.add(y); st.push(y); }
  return seen.size === set.size;
}

/**
 * The feature solid of f.faces on the body in ctx.
 * → { parts: [{ m, op: 'cut' | 'add', surfs }], feet, boxes, faces (how many were taken), names }
 */
export function featureSolid(f, ctx, { fail, bodyFaces }) {
  if (!ctx.hasBody() || !ctx.body) fail(t('pattern.faces.err.no_body'));
  if (!f.faces.length) fail(f.type === 'mirror' ? mirrorWords('mirror.faces.err.none') : f.type === 'moveface' ? copyWords('moveface.copy.err.none') : t('pattern.faces.err.none'));
  const B = bodyFaces(ctx);
  const picked = f.faces.map((ref) => {
    const i = findFace(B.faces, ref);
    if (i < 0) fail(t('pattern.faces.err.gone', { face: ref.name }));
    return i;
  });
  const gm = B.gm, nt = B.mesh.indices.length / 3;
  const runOf = new Uint32Array(nt);
  for (let r = 0; r + 1 < gm.runIndex.length; r++) for (let ti = gm.runIndex[r] / 3; ti < gm.runIndex[r + 1] / 3; ti++) runOf[ti] = gm.runOriginalID[r];
  const hasFid = gm.faceID && gm.faceID.length === nt;
  const src = { positions: B.mesh.positions, indices: B.mesh.indices, triFace: B.triFace, faces: B.faces, runOf, fidOf: hasFid ? gm.faceID : null };
  const mir = f.type === 'mirror';   // 0.16 MW.1582: the same refusals, worded for a mirror
  const cp = f.type === 'moveface';   // 0.16 MW.1583: and for Move face's Copy
  const why = (k) => (cp ? copyWords('moveface.copy.err.refused', { why: t('defeature.why.' + k) }) : mir ? mirrorWords('mirror.faces.err.refused', { why: t('defeature.why.' + k) }) : t('pattern.faces.err.refused', { why: t('defeature.why.' + k) }));
  let set = new Set(picked);
  if (f.whole !== false) {
    const todo = [...new Set(picked)], grown = new Set();
    for (const i of todo) {
      if (grown.has(i)) continue;
      const g = defeature(src, { grow: [i] }).grown[0];
      if (!g.set) fail(why(g.why));
      for (const x of g.set) grown.add(x);
    }
    set = grown;
  }
  if (!f.apart && !joined(B, set)) fail(mir ? mirrorWords('mirror.faces.err.apart') : cp ? copyWords('moveface.copy.err.apart') : t('pattern.faces.err.apart'));
  const out = defeature(src, { picks: [...set], find: false });
  if (out.refused.length) fail(why(out.refused[0].why));
  if (!out.changed) fail(why('not_removable'));
  const healed = healedSolid(out, ctx, hasFid);
  if (!healed) fail(t('defeature.err.heal'));
  const surfs = [...set].map((i) => surfOf(B.faces[i]));
  if (surfs.some((s) => !s)) fail(why('not_removable'));
  for (const c of out.feet) surfs.push(MF.plane(null, c.n, c.tris[0][0]));
  const bb = ctx.body.boundingBox();
  const tiny = Math.max(1e-7, 1e-10 * Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) ** 3);
  const parts = [];
  for (const [m0, op] of [[ctx.T(healed.subtract(ctx.body)), 'cut'], [ctx.T(ctx.body.subtract(healed)), 'add']]) {
    if (m0.isEmpty()) continue;
    const pieces = m0.decompose().map((p) => ctx.T(p));
    const keep = pieces.filter((p) => p.volume() > tiny);
    if (!keep.length) continue;
    const m = keep.length === pieces.length ? m0 : keep.length === 1 ? keep[0] : ctx.T(ctx.M.Manifold.compose(keep));
    parts.push({ m, op, surfs });
  }
  if (!parts.length) fail(why('not_removable'));
  return { parts, feet: out.feet, boxes: parts.map((p) => p.m.boundingBox()), faces: set.size, set: [...set], healed, body: B };   // set, healed: MW.1672 (Move face takes a whole shape out and makes it again)
}

/** Is p on a triangle of the body that lies in a plane facing n? `list` = the body's triangles facing n. */
function onFace(list, p, n, tol) {
  for (const x of list) {
    if (Math.abs(V.dot(V.sub(p, x.a), n)) > tol) continue;
    const s1 = V.dot(V.cross(V.sub(x.b, x.a), V.sub(p, x.a)), n), s2 = V.dot(V.cross(V.sub(x.c, x.b), V.sub(p, x.b)), n), s3 = V.dot(V.cross(V.sub(x.a, x.c), V.sub(p, x.c)), n);
    if (s1 >= -x.e && s2 >= -x.e && s3 >= -x.e) return true;
  }
  return false;
}

/**
 * 0.16 MW.1582: the picked faces mirrored across a plane, cut from or added to the same body. One copy: it fits or the step is
 * refused. M4 = V.reflection (manifold turns the triangles back the right way round for a mirroring matrix).
 *   → { tools: [{ m, op, surfs }] }
 */
export function mirrorFaces(f, ctx, sol, M4, { fail }) {
  const moved = sol.parts.map((p) => ({ m: ctx.T(p.m.transform(M4)), op: p.op, surfs: p.surfs }));
  // the plane through the picked shape: the copy would lie over the original
  for (const a of moved) for (const b of sol.parts) {
    const share = Math.min(a.m.volume(), b.m.volume()) * (1 - FIT_SHARE);
    if (ctx.T(a.m.intersect(b.m)).volume() > share) fail(mirrorWords('mirror.faces.err.overlap'));
  }
  // how much of the mirrored hollow is in material (a shape that stands out is judged by its feet alone)
  let missed = 0, partly = 0;
  for (const p of moved) if (p.op === 'cut') {
    const v = p.m.volume(), got = ctx.T(p.m.intersect(ctx.body)).volume();
    if (got < (1 - FIT_SHARE) * v) missed++; else if (got < FIT_SHARE * v) partly++;
  }
  if (missed) fail(mirrorWords('mirror.faces.err.miss'));
  if (partly) fail(mirrorWords('mirror.faces.err.partly'));
  const why = copyCheck(sol, ctx, { standOut: true })(M4);
  if (why === 'leave') fail(mirrorWords('mirror.faces.err.partly'));
  if (why === 'foot') fail(mirrorWords(copyCheck(sol, ctx).onNothing(M4) ? 'mirror.faces.err.miss' : 'mirror.faces.err.foot'));
  return { tools: moved.map((p) => ({ m: p.m, op: p.op, surfs: MF.moveSurfs(p.surfs, M4, `@${f.id}#m`) })) };
}

/**
 * The check of one copy: (M4) → null, 'leave' (out of the body's bounds, or no material to cut) or 'foot' (a foot not on a face).
 * Built once per step, from the body as it is before the step.
 */
export function copyCheck(sol, ctx, { standOut = false } = {}) {
  const bb = ctx.body.boundingBox();
  const size = Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]);
  const tol = 5e-6 * size + 1e-6;
  const { positions: P, indices: I } = sol.body.mesh;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const tris = [];
  for (let k = 0; k < I.length; k += 3) {
    const a = pt(I[k]), b = pt(I[k + 1]), c = pt(I[k + 2]), cr = V.cross(V.sub(b, a), V.sub(c, a)), l = Math.hypot(...cr);
    if (l > 0) tris.push({ a, b, c, n: V.mul(cr, 1 / l), e: tol * size });
  }
  // sample points of each foot: just inside every corner, side middle and centroid of its patches
  const feet = sol.feet.map((foot) => {
    const pts = [];
    for (const [a, b, c] of foot.tris) {
      const g = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      const inward = (p) => V.add(p, V.mul(V.sub(g, p), 0.002));
      pts.push(g, inward(a), inward(b), inward(c), inward(V.mul(V.add(a, b), 0.5)), inward(V.mul(V.add(b, c), 0.5)), inward(V.mul(V.add(c, a), 0.5)));
    }
    return { n: foot.n, pts };
  });
  // 0.16 MW.1582: true when no foot point of the copy lies on any face looking its way
  const onNothing = (M4) => feet.every((foot) => {
    const n = V.norm(V.sub(V.applyMat(M4, foot.n), V.applyMat(M4, [0, 0, 0])));
    const list = tris.filter((x) => V.dot(x.n, n) > 1 - 1e-6);
    return foot.pts.every((p) => !onFace(list, V.applyMat(M4, p), n, tol * 4));
  });
  const check = (M4) => {
    for (const p of sol.parts) {
      const m = ctx.T(p.m.transform(M4)), b = m.boundingBox();
      // MW.1582: a mirrored boss may stand on the far side of the body, outside its bounds; its feet say whether it stands on a face
      if (!(standOut && p.op === 'add' && feet.length) && [0, 1, 2].some((k) => b.min[k] < bb.min[k] - tol || b.max[k] > bb.max[k] + tol)) return 'leave';
      if (p.op === 'cut') { const v = m.volume(); if (ctx.T(m.intersect(ctx.body)).volume() < FIT_SHARE * v) return 'leave'; }
    }
    for (const foot of feet) {
      const n = V.norm(V.sub(V.applyMat(M4, foot.n), V.applyMat(M4, [0, 0, 0])));
      const list = tris.filter((x) => V.dot(x.n, n) > 1 - 1e-6);
      if (foot.pts.some((p) => !onFace(list, V.applyMat(M4, p), n, tol * 4))) return 'foot';
    }
    return null;
  };
  check.onNothing = onNothing;
  return check;
}

/**
 * The copies of a faces pattern: `places` = [{ i, M4 }] (skips already left out). → { tools, warning?, made }
 * A copy that does not fit is left out and named; when none fits the step is refused.
 */
export function faceCopies(f, ctx, sol, places, total, { fail }) {
  const check = copyCheck(sol, ctx), tools = [], bad = { leave: [], foot: [] };
  let made = 0;
  for (const { i, M4 } of places) {
    const why = check(M4);
    if (why) { bad[why].push(i); continue; }
    made++;
    for (const p of sol.parts) tools.push({ m: ctx.T(p.m.transform(M4)), op: p.op, surfs: MF.moveSurfs(p.surfs, M4, `@${f.id}#${i}`) });
  }
  const notes = Object.entries(bad).filter(([, l]) => l.length).map(([why, l]) => t(`pattern.faces.warn.${why}${l.length > 1 ? '_many' : ''}`, { n: l.join(', '), total: total - 1 }));
  if (!made && places.length) fail(t('pattern.faces.err.all', { why: notes.join(' ') }));
  return { tools, made, ...(notes.length ? { warning: notes.join(' ') } : {}) };
}
