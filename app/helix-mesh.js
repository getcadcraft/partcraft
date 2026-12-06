/* SPDX-License-Identifier: Apache-2.0 */
/**
 * helix-mesh.js — the Helix and Coil features on the mesh kernel (0.13 MW.2; DOM-free): installHelixMesh(FEATURES, lib) adds
 * FEATURES.helix (reference geometry: nothing is built, the curve is kept in ctx.refGeom) and FEATURES.coil (a closed manifold
 * mesh made straight from the screw motion of the profile, helix.js coilMesh; the usual boolean follows in kernel.js).
 * Both kernels' build loops reach the helix here (krn-build.js runs kernel.js's own features for the references); the Coil is
 * the mesh kernel's alone: with Exact Solids on, a part with a Coil is built by this kernel as a whole (krn-build.js falls back).
 *
 *   ctx.refGeom.get(helixId) = { kind: 'helix', o, d (unit axis), frame, dims (helixDims), pts (the curve, a polyline), length, start, end }
 *   a coil's faces: `<id>.side` (type 'other': a spline-like surface), `<id>.start` and `<id>.end` (the two flat caps)
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile } from './sketch.js';
import { helixDims, helixProblem, helixFrame, helixPolyline, helixLength, circleLoop, coilMesh } from './helix.js';
import { t } from './i18n.js';

export function installHelixMesh(FEATURES, lib) {
  const { fail, resolveDir, pointOf, sketchOf } = lib;

  /** The helix numbers and frame of a Helix feature or of a coil's own fields: { d, fr }. */
  function helixOf(f, ctx) {
    const prob = helixProblem(f);
    if (prob) fail(t(prob));
    const d = helixDims(f);
    const ax = f.axis ? resolveDir(f.axis, ctx) : { o: [0, 0, 0], d: [0, 0, 1] };
    if (!(V.len(ax.d) > 1e-12)) fail(t('helix.err.axis'));
    const o = f.start ? (ctx.pointOf ? ctx.pointOf(f.start) : pointOf(f.start, ctx)) : ax.o;   // krn-build.js has its own ctx.pointOf (the exact body's vertices)
    return { d, fr: helixFrame(o, ax.d, d.angle) };
  }

  FEATURES.helix = (f, ctx) => {
    const { d, fr } = helixOf(f, ctx);
    const pts = helixPolyline(d, fr, 48);
    ctx.refGeom.set(f.id, { kind: 'helix', o: fr.o, d: fr.z, frame: fr, dims: d, pts, length: helixLength(d), start: pts[0], end: pts[pts.length - 1] });
    return {};
  };

  FEATURES.coil = (f, ctx) => {
    let d, fr;
    if (f.helix) {
      const g = ctx.refGeom.get(f.helix);
      if (!g || g.kind !== 'helix') fail(t('helix.err.helix_not_built'));
      ({ dims: d, frame: fr } = g);
    } else ({ d, fr } = helixOf(f, ctx));
    const res = Math.max(24, ctx.part.resolution || 64);
    let loop;
    if (f.profile === 'sketch') {
      const { sk, frame } = sketchOf(ctx, f.sketch);
      const pr = profile(sk, res);
      if (pr.error) fail(pr.error);
      if (pr.loops.length !== 1) fail(t('coil.err.one_loop'));
      // each corner as (radius, rise) about the helix axis; the whole outline must lie in one half-plane through the axis
      const w = pr.loops[0].map(([u, v]) => V.sub(V.toWorld(frame, u, v), fr.o));
      const rad = w.map((p) => V.sub(p, V.mul(fr.z, V.dot(p, fr.z))));
      const size = Math.max(1e-9, ...w.map((p) => V.len(p)));
      const ref = rad.reduce((a, b) => (V.len(b) > V.len(a) ? b : a), [0, 0, 0]);
      if (!(V.len(ref) > 1e-9 * size)) fail(t('coil.err.sketch_axis'));
      const ux = V.norm(ref);
      for (const r of rad) if (V.len(V.cross(r, ux)) > 1e-6 * size || V.dot(r, ux) < -1e-9 * size) fail(t('coil.err.sketch_axis'));
      loop = rad.map((r, i) => [Math.max(0, V.dot(r, ux)), V.dot(w[i], fr.z)]);
      fr = { ...fr, x: ux, y: V.cross(fr.z, ux) };   // the sketch sits where it sits: the outline's own half-plane is the start
    } else {
      if (!(f.wire > 0)) fail(t('helix.err.positive'));
      if (!(d.radius - f.wire / 2 > 1e-9 * d.radius)) fail(t('coil.err.wire_wide', { wire: String(+f.wire.toFixed(3)), radius: String(+d.radius.toFixed(3)) }));
      loop = circleLoop(d.radius, f.wire / 2, Math.max(16, Math.min(64, Math.round(res / 2))));
    }
    const mesh = coilMesh(loop, d, fr, res);
    if (mesh.error) fail(t(mesh.error, { pitch: String(+d.pitch.toFixed(3)) }));
    const M = ctx.M, oid = M.Manifold.reserveIDs(1);
    let m;
    try {
      m = ctx.T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.tris, faceID: mesh.faceID,
        runIndex: new Uint32Array([0, mesh.tris.length]), runOriginalID: new Uint32Array([oid]) })));
    } catch { fail(t('coil.err.not_solid')); }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('coil.err.not_solid'));
    // its faces: the side (named, not classified) and the two end caps (flat, in the half-planes the screw starts and stops in)
    const o0 = fr.o, n0 = mesh.ends.start.n, th1 = mesh.ends.end;
    const surfs = [MF.other(`${f.id}.side`), MF.plane(`${f.id}.start`, n0, o0), MF.plane(`${f.id}.end`, th1.n, o0)];   // i18n-ignore: face names (identifiers)
    const length = helixLength(d);
    return { tools: [{ m, op: f.op, surfs, oid, faceHint: surfs.length }], info: { length, turns: d.turns, height: d.height } };
  };
}
