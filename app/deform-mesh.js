/* SPDX-License-Identifier: Apache-2.0 */
/**
 * deform-mesh.js — 0.14 MW.288: the Deform feature on the mesh kernel (DOM-free).
 *
 * The body so far is read as triangles; the edges that run along the axis inside the limits are split (deform-body.js refine) so the map has
 * points to move, every point is mapped, and the solid is built again with every triangle keeping the tool (feature) and flat-face id it had.
 * Named faces afterwards: a face none of whose points moved keeps its record; a flat face that is still flat gets the plane through its
 * new points (a turned end face stays a plane); every other face becomes `other` (a curved result has no closed form), keeping its name.
 * With Exact Solids on, this step runs on the tessellated body as every mesh-only step does, and the result is faceted.
 * Result: { body, info: { deformed: { kind, volume0, volume, tris0, tris, maxEdge, moved, kept, flat, curved } } }.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { deformRefusal, deformEff, deformPoints, deformFrame, bendReach, refine, autoFineness, DEFORM_MAX_TRIS } from './deform-body.js';
import { arcPoints, edgePoints, chain, curveOf, flowPoints } from './flow-curve.js';   // 0.15 MW.614
import { pointXY, curveBS } from './sketch.js';
import * as SP from './sketch-spline.js';
import { t } from './i18n.js';
import { deformWords } from './deform-words.js';   // 0.16 MW.1625

/** 0.14 MW.288: while a handle is dragged or a number typed, the step is built on a coarse copy (fewer splits along the axis); the release builds it in full. */
export const deformPreview = { coarse: false };

const TAU = 2 * Math.PI, wrapAngle = (a) => a - TAU * Math.floor(a / TAU);

/** 0.15 MW.614: the points of one piece of a flow's curve: a sketch's lines, arcs, circles and splines (each a piece), or a model edge of the body. */
function flowPieces(f, ctx, { fail, bodyFaces, sketchOf, findEdge }) {
  const pieces = [];
  let B = null;
  for (const it of f.curve) {
    if (it.edge) {
      B = B || bodyFaces(ctx);
      const ei = findEdge(B.edges, it.edge);
      if (ei < 0) fail(t('deform.err.flow_edge_gone', { a: it.edge.faces[0], b: it.edge.faces[1] }));
      const pts = edgePoints(B.edges[ei]);
      if (!pts) fail(t('deform.err.flow_edge_kind'));
      pieces.push({ pts });
      continue;
    }
    const { sk, frame } = sketchOf(ctx, it.sketch), want = it.entities ? new Set(it.entities) : null, W = (q) => V.toWorld(frame, q[0], q[1]);
    let n = 0;
    for (const e of sk.entities) {
      if (want ? !want.has(e.id) : e.construction || e.type === 'point') continue;
      if (e.type === 'line') pieces.push({ pts: [W(pointXY(sk, e.p1)), W(pointXY(sk, e.p2))] });
      else if (e.type === 'arc') { const c = W(pointXY(sk, e.c)), a = W(pointXY(sk, e.s)), b = W(pointXY(sk, e.e)), va = V.sub(a, c), vb = V.sub(b, c); pieces.push({ pts: arcPoints(c, frame.n, a, wrapAngle(Math.atan2(V.dot(V.cross(va, vb), frame.n), V.dot(va, vb))) || TAU) }); }
      else if (e.type === 'circle') { const c = pointXY(sk, e.c); pieces.push({ pts: arcPoints(W(c), frame.n, W([c[0] + e.r, c[1]]), TAU) }); }
      else if (['spline', 'ellipse', 'conic'].includes(e.type)) pieces.push({ pts: SP.tessellate(curveBS(sk, e), 32).map((q) => W(q)) });
      else continue;
      n++;
    }
    if (!n) fail(t('model.brep_design.path_none', { name: f.name }));
  }
  return pieces;
}

export function installDeformMesh(FEATURES, { fail, bodyFaces, resolveDir, sketchOf, findEdge }) {
  FEATURES.deform = (f0, ctx) => {
    const prob = deformRefusal(f0);   // 0.16 MW.1094: a bend by radius is refused in words when it needs more than the largest angle
    if (prob) fail(t(prob.key, prob.vars));
    const f = deformEff(f0);   // and its amount is the angle the radius gives
    if (f0.bodies?.length) fail(deformWords('deform.err.bodies_need_exact'));   // 0.16 MW.1625: this kernel has one solid; Exact Solids wraps them (krn-build.js)
    if (!ctx.body) fail(t('deform.err.no_body'));
    const M = ctx.M, T = ctx.T;
    const ax = resolveDir(f.dir, ctx), axis = V.norm(ax.d);
    const B = bodyFaces(ctx), gm = B.gm, Pp = B.mesh.positions, I = B.mesh.indices, nt = I.length / 3, nv = Pp.length / 3;
    // where the body starts along the axis: lo and hi count from there
    let s0 = Infinity, s1 = -Infinity;
    for (let i = 0; i < nv; i++) { const s = (Pp[i * 3] - ax.o[0]) * axis[0] + (Pp[i * 3 + 1] - ax.o[1]) * axis[1] + (Pp[i * 3 + 2] - ax.o[2]) * axis[2]; if (s < s0) s0 = s; if (s > s1) s1 = s; }
    const origin = V.add(ax.o, V.mul(axis, s0)), length = s1 - s0;
    if (!(length > 1e-9)) fail(t('deform.err.flat'));
    const o = { kind: f.kind, origin, axis, lo: f.lo, hi: f.hi, amount: f.amount, symmetric: !!f.symmetric, turn: f.turn || 0 };
    // 0.15 MW.614: Flow along a curve: the curve, measured, with the bar's frame carried onto it
    let flow = null;
    if (f.kind === 'flow') {
      const ch = chain(flowPieces(f, ctx, { fail, bodyFaces, sketchOf, findEdge }));
      if (ch.error) fail(t(ch.error, ch.vars));
      const fr = deformFrame(axis, f.turn || 0);
      flow = curveOf(ch.pts, ch.closed, { w: fr.w, a: fr.a });
      if (!(flow.length > 1e-9)) fail(t('deform.err.flow_none'));
      if (flow.closed && (f.fit === 'stretch' || f.hi - f.lo >= flow.length * (1 - 1e-9))) fail(t('deform.err.flow_closed', { length: String(+flow.length.toFixed(3)) }));
      o.flow = { curve: flow, w: fr.w, a: fr.a, b: fr.b };
    }
    const lo = Math.max(0, Math.min(f.lo, length)), hi = Math.max(0, Math.min(f.hi, length));
    const warn = [];
    if (hi - lo < 1e-9 * length) { warn.push(t('deform.warn.outside', { length: String(+length.toFixed(3)) })); }
    const before = ctx.body.volume();
    const span = Math.max(hi - lo, length * 1e-6);
    let maxEdge = f.fineness > 0 ? f.fineness : autoFineness(f, span);
    if (flow && !(f.fineness > 0)) { let turn = 0; for (let i = 1; i < flow.pts.length; i++) turn += Math.acos(Math.min(1, Math.max(-1, flow.T[i - 1][0] * flow.T[i][0] + flow.T[i - 1][1] * flow.T[i][1] + flow.T[i - 1][2] * flow.T[i][2]))); maxEdge = autoFineness({ kind: 'twist', amount: (turn * 180) / Math.PI + Math.abs(f.amount) }, span); }
    if (deformPreview.coarse) maxEdge = Math.max(maxEdge * 4, span / 10);   // a coarse copy while a handle is dragged
    let R;
    try { R = refine({ positions: Pp, indices: I }, maxEdge, { axis, origin, lo: f.lo, hi: f.hi, maxTris: DEFORM_MAX_TRIS }); }
    catch (e) { if (e.tooMany) fail(t('deform.err.too_many', { tris: String(Math.round(e.tris)), cap: String(DEFORM_MAX_TRIS), edge: String(+maxEdge.toFixed(3)) })); throw e; }
    if (f.kind === 'bend') {
      const { R: rad, reach } = bendReach(R.positions, o);
      if (reach >= rad * 0.999) fail(t(f0.by === 'radius' ? 'deform.err.bend_radius_by' : 'deform.err.bend_radius', { radius: String(+rad.toFixed(3)), reach: String(+reach.toFixed(3)) }));
    }
    if (flow) {   // the curve must not turn tighter than the body is thick (where the body is laid along it)
      const fr = o.flow;
      let reach = 0;
      for (let i = 0; i < R.positions.length; i += 3) {
        const p = [R.positions[i] - origin[0], R.positions[i + 1] - origin[1], R.positions[i + 2] - origin[2]], sx = V.dot(p, fr.w);
        if (sx < f.lo - 1e-9 || sx > f.hi + 1e-9) continue;
        reach = Math.max(reach, Math.hypot(V.dot(p, fr.a), V.dot(p, fr.b)));
      }
      if (reach >= flow.minRadius * 0.999) fail(t('deform.err.flow_tight', { radius: String(+flow.minRadius.toFixed(3)), reach: String(+reach.toFixed(3)) }));
    }
    const Q = flow ? flowPoints(R.positions, { curve: flow, origin, w: o.flow.w, a: o.flow.a, b: o.flow.b, lo: f.lo, hi: f.hi, fit: f.fit, twist: f.amount }) : deformPoints(R.positions, o);
    const nt2 = R.indices.length / 3;

    // run (tool) and flat-face id of every new triangle: its parent's
    const runOf = new Uint32Array(nt);
    for (let r = 0; r + 1 < gm.runIndex.length; r++) for (let ti = gm.runIndex[r] / 3; ti < gm.runIndex[r + 1] / 3; ti++) runOf[ti] = gm.runOriginalID[r];
    const hasFid = gm.faceID && gm.faceID.length === nt;
    const order = Array.from({ length: nt2 }, (_, i) => i).sort((a, b) => runOf[R.parent[a]] - runOf[R.parent[b]] || a - b);
    const triVerts = new Uint32Array(nt2 * 3), faceID = new Uint32Array(nt2), runIndex = [], runOriginalID = [];
    order.forEach((ti, k) => {
      for (let q = 0; q < 3; q++) triVerts[k * 3 + q] = R.indices[ti * 3 + q];
      const par = R.parent[ti];
      if (hasFid) faceID[k] = gm.faceID[par];
      const ro = runOf[par];
      if (!runOriginalID.length || runOriginalID[runOriginalID.length - 1] !== ro) { runIndex.push(k * 3); runOriginalID.push(ro); }
    });
    runIndex.push(nt2 * 3);
    let body;
    try { body = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(Q), triVerts, runIndex: Uint32Array.from(runIndex), runOriginalID: Uint32Array.from(runOriginalID), ...(hasFid ? { faceID } : {}) }))); }
    catch { fail(t('deform.err.not_solid')); }
    if (body.status() !== 'NoError' || body.isEmpty() || !(body.volume() > 0)) fail(t('deform.err.not_solid'));

    // the named surfaces after the move (lists are replaced, never edited: checkpoints share them)
    const size = Math.max(1e-9, Math.hypot(...[0, 1, 2].map((k) => { let a = Infinity, b = -Infinity; for (let i = 0; i < nv; i++) { a = Math.min(a, Pp[i * 3 + k]); b = Math.max(b, Pp[i * 3 + k]); } return b - a; })));
    const tol = 1e-5 * size + 1e-7;
    const byName = new Map();
    for (const oid of new Set(gm.runOriginalID)) (ctx.toolSurfs.get(oid) || []).forEach((s, k) => { if (s.name) (byName.get(s.name) || byName.set(s.name, []).get(s.name)).push({ oid, k }); });
    const changes = new Map();
    let kept = 0, flat = 0, curved = 0, moved = 0;
    const RP = R.positions, nv2 = RP.length / 3, shift = (i) => Math.hypot(Q[i * 3] - RP[i * 3], Q[i * 3 + 1] - RP[i * 3 + 1], Q[i * 3 + 2] - RP[i * 3 + 2]);
    for (let i = 0; i < nv; i++) if (shift(i) > tol) moved++;
    // the refined triangles of each named face (their points include the ones the split added)
    const faceTris = B.faces.map(() => []);
    for (let ti = 0; ti < nt2; ti++) { const j = B.triFace[R.parent[ti]]; if (j >= 0) faceTris[j].push(ti); }
    B.faces.forEach((fc, j) => {
      if (!fc.name) return;
      const vs = new Set(), tris = faceTris[j];
      if (!tris.length) return;
      for (const ti of tris) for (let k = 0; k < 3; k++) vs.add(R.indices[ti * 3 + k]);
      let dmax = 0;
      for (const i of vs) dmax = Math.max(dmax, shift(i));
      if (dmax <= tol) { kept++; return; }
      for (const { oid, k } of byName.get(fc.name) || []) {
        const old = ctx.toolSurfs.get(oid)[k];
        let rec = MF.other(old.name);
        if (old.type === 'plane') {
          // still flat after the move? then the plane through the new points (area-weighted normal, turned the way the old one faced)
          let nn = [0, 0, 0], cen = [0, 0, 0], area = 0;
          for (const ti of tris) {
            const p = [0, 1, 2].map((q) => [Q[R.indices[ti * 3 + q] * 3], Q[R.indices[ti * 3 + q] * 3 + 1], Q[R.indices[ti * 3 + q] * 3 + 2]]), cr = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), A = V.len(cr) / 2;
            nn = V.add(nn, cr); area += A; cen = V.add(cen, V.mul(V.add(V.add(p[0], p[1]), p[2]), A / 3));
          }
          if (area > 1e-12) {
            let n = V.norm(nn); cen = V.mul(cen, 1 / area);
            if (V.dot(n, old.n) < 0) n = V.mul(n, -1);
            let dev = 0;
            for (const i of vs) dev = Math.max(dev, Math.abs(V.dot(V.sub([Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]], cen), n)));
            if (dev <= tol * 4) rec = MF.plane(old.name, n, cen);
          }
        }
        changes.set(oid + ':' + k, rec);
        if (rec.type === 'plane') flat++; else curved++;
      }
    });
    const lists = new Map();
    for (const [ck, rec] of changes) {
      const [oid, k] = ck.split(':').map(Number);
      if (!lists.has(oid)) lists.set(oid, [...ctx.toolSurfs.get(oid)]);
      lists.get(oid)[k] = rec;
    }
    // a face that kept (or got) its record must not spread its name over the unmatched triangles beside it (the bent walls)
    for (const oid of new Set(gm.runOriginalID)) if (ctx.toolSurfs.get(oid) && !lists.has(oid)) lists.set(oid, [...ctx.toolSurfs.get(oid)]);
    for (const [oid, list] of lists) ctx.toolSurfs.set(oid, list.map((rec) => (rec.noSpread ? rec : { ...rec, noSpread: true })));

    let radius = 0;   // the farthest the body reaches from the axis: the size the handles are drawn at
    for (let i = 0; i < nv; i++) { const q = [Pp[i * 3] - origin[0], Pp[i * 3 + 1] - origin[1], Pp[i * 3 + 2] - origin[2]], sa = V.dot(q, axis); radius = Math.max(radius, Math.hypot(q[0] - axis[0] * sa, q[1] - axis[1] * sa, q[2] - axis[2] * sa)); }
    return { body, info: { deformed: { origin, axis, radius, kind: f.kind, volume0: before, volume: body.volume(), tris0: nt, tris: nt2, maxEdge, moved, kept, flat, curved, length, ...(flow ? { flow: { length: flow.length, closed: flow.closed, minRadius: flow.minRadius } } : {}) } }, ...(warn.length ? { warning: warn[0] } : {}) };
  };
}
