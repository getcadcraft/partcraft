/* SPDX-License-Identifier: Apache-2.0 */
/**
 * helix-mesh.js — the Helix and Coil features on the mesh kernel (0.13 MW.2; DOM-free): installHelixMesh(FEATURES, lib) adds
 * FEATURES.helix (reference geometry: nothing is built, the curve is kept in ctx.refGeom) and FEATURES.coil (a closed manifold
 * mesh made straight from the screw motion of the profile, helix.js coilMesh; the usual boolean follows in kernel.js).
 * Both kernels' build loops reach the helix here (krn-build.js runs kernel.js's own features for the references); the Coil is
 * the mesh kernel's alone: with Exact Solids on, a part with a Coil is built by this kernel as a whole (krn-build.js falls back).
 *
 *   ctx.refGeom.get(helixId) = { kind: 'helix', o, d (unit axis), frame, dims (helixDims), pts (the curve, a polyline), length, start, end }
 *   a coil's faces: `<id>.side` (type 'other': a spline-like surface), `<id>.start` and `<id>.end` (the two flat caps; at a ground
 *   end the ground face has that name, and what is left of the wire's own cap is `<id>.start_tip` / `<id>.end_tip`)
 */
import { placedFrame } from './sweep-place.js';   // MW.1662
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile } from './sketch.js';
import { helixDims, helixProblem, helixFrame, helixPolyline, helixLength, circleLoop, coilMesh, coilEnds, coilPath, coilLengths, GROUND_DEPTH, roundFace, onFace, helixPoint } from './helix.js';
import { t } from './i18n.js';

/** The Sweep's own words for what the Coil says (a Sweep along a Helix has no wire and no coil to name). */
const SWEEP_WORDS = { 'coil.err.one_loop': 'sweep.helix.err.one_loop', 'coil.err.sketch_axis': 'sweep.helix.err.plane', 'coil.err.near_axis': 'sweep.helix.err.near_axis',
  'coil.err.overlap': 'sweep.helix.err.overlap', 'coil.err.not_solid': 'sweep.helix.err.not_solid', 'coil.err.outline': 'sweep.helix.err.outline', 'coil.err.too_big': 'sweep.helix.err.too_big' };

export function installHelixMesh(FEATURES, lib) {
  const { fail, resolveDir, pointOf, sketchOf, bodyFaces, findFace } = lib;

  /** MW.1246: the round face a FaceRef means now in this kernel: a roundFace(), null (gone) or 'flat' (no round axis). */
  function faceNow(ref, ctx) {
    if (!ctx.hasBody()) return null;
    const B = bodyFaces(ctx), i = findFace(B.faces, ref);
    return i < 0 ? null : roundFace(B.faces[i], i, B.mesh, B.triFace) || 'flat';
  }

  /** The helix numbers and frame of a Helix feature or of a coil's own fields: { d, fr }. */
  function helixOf(f, ctx) {
    if (f.axis?.kind === 'face') return helixOnFace(f, ctx);
    const prob = helixProblem(f);
    if (prob) fail(t(prob));
    const d = helixDims(f);
    const ax = f.axis ? resolveDir(f.axis, ctx) : { o: [0, 0, 0], d: [0, 0, 1] };
    if (!(V.len(ax.d) > 1e-12)) fail(t('helix.err.axis'));
    const o = f.start ? (ctx.pointOf ? ctx.pointOf(f.start) : pointOf(f.start, ctx)) : ax.o;   // krn-build.js has its own ctx.pointOf (the exact body's vertices)
    return { d, fr: helixFrame(o, ax.d, d.angle) };
  }

  /** MW.1246: the helix on a cylinder or cone face: radius, taper, axis and start end from the face; no longer than the face. */
  function helixOnFace(f, ctx) {
    const face = ctx.faceRound ? ctx.faceRound(f.axis.face) : faceNow(f.axis.face, ctx);   // krn-build.js has its own ctx.faceRound
    if (!face) {
      const owner = ctx.part.features.find((g) => g.id === String(f.axis.face.name).split('.')[0]);
      fail(owner ? t('helix.err.face_gone', { name: owner.name }) : t('helix.err.face_gone_deleted'));
    }
    if (face === 'flat') fail(t('helix.err.face_round'));
    const on = onFace(f, face, f.axis.end);
    const prob = helixProblem(on.h);
    if (prob) fail(t(prob));
    const d = { ...helixDims(on.h), fromFace: true, ...(on.capped ? { capped: true } : {}) };
    return { d, fr: helixFrame(on.o, on.d, d.angle) };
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
    const sweep = !!f.viaSweep;   // 0.14 MW.536: a Sweep whose path is this helix: the same screw motion, its own words
    const W = (key, args) => t(sweep && SWEEP_WORDS[key] ? SWEEP_WORDS[key] : key, args);
    if (f.profile === 'sketch') {
      const { sk, frame } = sketchOf(ctx, f.sketch);
      const pr = profile(sk, res);
      if (pr.error) fail(pr.error);
      if (pr.loops.length !== 1) fail(W('coil.err.one_loop'));
      // each corner as (radius, rise) about the helix axis; the whole outline must lie in one half-plane through the axis
      const w = pr.loops[0].map(([u, v]) => V.sub(V.toWorld(frame, u, v), fr.o));
      const rad = w.map((p) => V.sub(p, V.mul(fr.z, V.dot(p, fr.z))));
      const size = Math.max(1e-9, ...w.map((p) => V.len(p)));
      const ref = rad.reduce((a, b) => (V.len(b) > V.len(a) ? b : a), [0, 0, 0]);
      const ux = V.len(ref) > 1e-9 * size ? V.norm(ref) : null;
      const through = !!ux && rad.every((r) => V.len(V.cross(r, ux)) <= 1e-6 * size && V.dot(r, ux) >= -1e-9 * size);
      if (through) {
        loop = rad.map((r, i) => [Math.max(0, V.dot(r, ux)), V.dot(w[i], fr.z)]);
        fr = { ...fr, x: ux, y: V.cross(fr.z, ux) };   // the sketch sits where it sits: the outline's own half-plane is the start
      } else if (sweep && squareToStart(frame.n, d, fr)) {
        // square to the helix at its start: each corner is carried along the screw to the start half-plane (the screw carries a point
        // on to the same surface wherever it starts: height - u0, radius - u0 tan, u0 = angle about the axis x pitch / 2 pi)
        const tan = Math.tan(d.taper * Math.PI / 180);
        loop = w.map((p, i) => {
          const u0 = Math.atan2(V.dot(rad[i], fr.y), V.dot(rad[i], fr.x)) * d.sign * d.pitch / (2 * Math.PI);
          return [V.len(rad[i]) - u0 * tan, V.dot(p, fr.z) - u0];
        });
      } else fail(W('coil.err.sketch_axis'));
    } else {
      if (!(f.wire > 0)) fail(t('helix.err.positive'));
      if (!(d.radius - f.wire / 2 > 1e-9 * d.radius)) fail(t('coil.err.wire_wide', { wire: String(+f.wire.toFixed(3)), radius: String(+d.radius.toFixed(3)) }));
      loop = circleLoop(d.radius, f.wire / 2, Math.max(16, Math.min(64, Math.round(res / 2))));
    }
    const ends = coilEnds(f);   // MW.195: closed and ground ends (round wire)
    if (ends) {
      d = coilPath(d, ends, f.wire);
      if (d.error) fail(t(d.error, d.args));
    }
    const mesh = coilMesh(loop, d, fr, res);
    if (mesh.error) fail(W(mesh.error, { pitch: String(+d.pitch.toFixed(3)) }));
    const M = ctx.M, oid = M.Manifold.reserveIDs(1);
    const solidOf = (positions, tris, faceID, id, extra = {}) => ctx.T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: positions, triVerts: tris, faceID,
      runIndex: new Uint32Array([0, tris.length]), runOriginalID: new Uint32Array([id]), ...extra })));
    let m;
    try {
      m = d.ends && (d.ends.start === 'ground' || d.ends.end === 'ground') ? ground(mesh, d, fr, f.wire, oid, solidOf, ctx) : solidOf(mesh.positions, mesh.tris, mesh.faceID, oid);
    } catch { fail(W('coil.err.not_solid')); }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(W('coil.err.not_solid'));
    // its faces: the side (named, not classified) and the two end caps (flat, in the half-planes the screw starts and stops in)
    const o0 = fr.o, n0 = mesh.ends.start.n, th1 = mesh.ends.end;
    const surfs = [MF.other(`${f.id}.side`), MF.plane(`${f.id}.start`, n0, o0), MF.plane(`${f.id}.end`, th1.n, o0)];   // i18n-ignore: face names (identifiers)
    if (d.ends) {
      for (const [end, k, at] of [['start', 1, groundAt(d, f.wire).start], ['end', 2, groundAt(d, f.wire).end]]) {
        if (d.ends[end] !== 'ground') continue;
        surfs.push(MF.plane(`${f.id}.${end}_tip`, surfs[k].n, o0));   // i18n-ignore: face names (identifiers); surfs[3], [4] in this order
        surfs[k] = MF.plane(`${f.id}.${end}`, fr.z, V.add(o0, V.mul(fr.z, at)));   // i18n-ignore: face names (identifiers)
      }
    }
    const length = helixLength(d);
    return { tools: [{ m, op: f.op, surfs, oid, faceHint: surfs.length }], info: { length, turns: d.turns, height: d.height, ...(d.fromFace ? { face: { radius: d.radius, taper: d.taper, capped: !!d.capped } } : {}), ...(d.ends ? coilLengths(d, f.wire) : {}) } };
  };

  /** Is a sketch plane with this normal square to the helix at its start (within 1e-4 rad)? The start's direction: radius change (taper), turning, rise. */
  function squareToStart(n, d, fr) {
    const T = V.norm(V.add(V.add(V.mul(fr.x, Math.tan(d.taper * Math.PI / 180)), V.mul(fr.y, d.radius * d.sign * 2 * Math.PI / d.pitch)), fr.z));
    return V.len(V.cross(V.norm(n), T)) <= 1e-4;
  }

  /**
   * 0.14 MW.536: a Sweep whose path is a Helix feature (`helix`). Built as the Coil's screw motion of the profile sketch, by this kernel
   * alone (the exact kernel hands the part over: krn-build.js). Twist and End scale have no meaning on a helix; refused in words.
   */
  FEATURES.sweep = (f, ctx) => {
    if (!f.helix) fail(t('kernel.feature.needs_exact_solids', { label: t('model.feature.sweep') }));
    if (f.twist || (f.scale ?? 1) !== 1) fail(t('sweep.helix.err.twist_scale'));
    if (f.path?.length || f.guide) fail(t('sweep.helix.err.path_too'));
    const coil = () => FEATURES.coil({ id: f.id, type: 'coil', helix: f.helix, profile: 'sketch', sketch: f.sketch, op: f.op, viaSweep: true }, ctx);
    if (f.profileAt !== 'start') return coil();
    // MW.1662: the profile sketch stands square to the helix at its start for this feature only
    const h = ctx.refGeom.get(f.helix);
    if (!h || h.kind !== 'helix') fail(t('helix.err.helix_not_built'));
    const was = ctx.frames.get(f.sketch), e = 1e-6 * h.dims.height, p0 = helixPoint(h.dims, h.frame, 0);
    ctx.frames.set(f.sketch, placedFrame(sketchOf(ctx, f.sketch).frame, p0, V.sub(helixPoint(h.dims, h.frame, e), p0), f.profileTurn));
    try { return coil(); } finally { ctx.frames.set(f.sketch, was); }
  };

  /** The grinding planes' heights along the axis from the helix' centre point. */
  function groundAt(d, wire) {
    const in_ = (GROUND_DEPTH - 0.5) * wire;   // the end section's centre is half a wire inside the outside of the turn
    return { start: in_, end: d.height - in_ };
  }

  /**
   * The ground coil: the swept mesh cut by the grinding planes and made again under the id `oid`, each triangle's faceID the index
   * of its face in the surface list: 0 side, 1 start, 2 end, 3 and 4 what is left of the caps at a ground start and end. The sweep
   * goes into the cut with one faceID a triangle, so the kernel never takes the curved side for one flat face.
   */
  function ground(mesh, d, fr, wire, oid, solidOf, ctx) {
    const g0 = d.ends.start === 'ground', g1 = d.ends.end === 'ground', at = groundAt(d, wire), base = V.dot(fr.o, fr.z);
    const raw = ctx.M.Manifold.reserveIDs(1);
    let m = solidOf(mesh.positions, mesh.tris, Uint32Array.from(mesh.faceID, (_, i) => i), raw);
    if (g0) m = ctx.T(m.trimByPlane(fr.z, base + at.start));
    if (g1) m = ctx.T(m.trimByPlane(V.mul(fr.z, -1), -(base + at.end)));
    const gm = m.getMesh(), P = gm.vertProperties, np = gm.numProp, I = gm.triVerts;
    const faceID = new Uint32Array(I.length / 3);
    for (let r = 0; r + 1 < gm.runIndex.length; r++) {
      const swept = gm.runOriginalID[r] === raw;
      for (let i = gm.runIndex[r] / 3; i < gm.runIndex[r + 1] / 3; i++) {
        if (swept) {
          const was = mesh.faceID[gm.faceID[i]];
          faceID[i] = was === 1 && g0 ? 3 : was === 2 && g1 ? (g0 ? 4 : 3) : was;
        } else {   // a ground face: the plane its triangle is nearer to
          let h = 0;
          for (let c = 0; c < 3; c++) { const v = I[i * 3 + c] * np; h += (P[v] * fr.z[0] + P[v + 1] * fr.z[1] + P[v + 2] * fr.z[2] - base) / 3; }
          faceID[i] = g0 && (!g1 || h - at.start < at.end - h) ? 1 : 2;
        }
      }
    }
    const merge = gm.mergeFromVert?.length ? { mergeFromVert: gm.mergeFromVert, mergeToVert: gm.mergeToVert } : {};
    return solidOf(P, I, faceID, oid, merge);
  }
}
