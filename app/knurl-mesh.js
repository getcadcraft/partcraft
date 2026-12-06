/* SPDX-License-Identifier: Apache-2.0 */
/**
 * knurl-mesh.js — 0.13 MW.18: the Knurl feature on the mesh kernel. On each picked round face of the body (outside the material: a shaft) it
 * cuts n = round(π d / pitch) V-grooves, crests left at the face's own diameter and groove bottoms `depth` below it. Straight: the grooves run
 * along the axis (one twisted-free extrusion of the grooved outline); diamond: two sets of grooves at ±`helix` degrees from the axis (the same
 * outline extruded with a twist each way, the two cut together). The chamfer is a 45° cone cut at each open end of the face, `chamfer` mm deep.
 * The cut tool is a thin sliver ring outside the grooved outline, so only the grooves' material is removed. Round faces are facet meshes, so the
 * crests carry small flats where the body's facets lie inside the circle (the Curves setting).
 * Result info: { grooves: [{ face, count, pitch (cut), dia }], ms }.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { findFace } from './brep.js';
import { knurlProblem, grooveCount } from './knurl.js';
import { t } from './i18n.js';

export function installKnurlMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.knurl = (f, ctx) => {
    const prob = knurlProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('knurl.err.no_body'));
    if (!f.faces.length) fail(t('knurl.err.pick'));
    const t0ms = Date.now();
    const B = bodyFaces(ctx);
    const Pp = B.mesh.positions, I = B.mesh.indices, res = Math.max(24, ctx.part.resolution || 64);
    const M = ctx.M, T = ctx.T;
    const inside = (q, s) => { const c = T(T(M.Manifold.cube([s, s, s], true)).translate(q)); return T(ctx.body.intersect(c)).volume() > 0.05 * s * s * s; };
    const tools = [], info = [], warnings = [];
    f.faces.forEach((ref, i) => {
      const fi = findFace(B.faces, ref);
      if (fi < 0) fail(t('knurl.err.face_gone', { face: ref.name }));
      const fc = B.faces[fi];
      if (fc.type !== 'cylinder') fail(t('knurl.err.round'));
      const o = fc.axis.o, d = V.norm(fc.axis.d), r = fc.r;
      let a0 = Infinity, a1 = -Infinity, out = 0;
      for (let ti = 0; ti < I.length / 3; ti++) {
        if (B.triFace[ti] !== fi) continue;
        const q = [0, 1, 2].map((k) => [Pp[I[ti * 3 + k] * 3], Pp[I[ti * 3 + k] * 3 + 1], Pp[I[ti * 3 + k] * 3 + 2]]);
        for (const p of q) { const h = V.dot(V.sub(p, o), d); a0 = Math.min(a0, h); a1 = Math.max(a1, h); }
        const c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), nn = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
        const v = V.sub(c, o), rad = V.sub(v, V.mul(d, V.dot(v, d)));
        out += V.dot(nn, rad) / Math.max(1e-30, V.len(rad));
      }
      if (!(a1 > a0)) fail(t('knurl.err.round'));
      if (!(out > 0)) fail(t('knurl.err.inside', { face: ref.name }));
      if (!(f.depth < r * 0.5)) fail(t('knurl.err.deep', { depth: String(+f.depth.toFixed(3)), dia: String(+(2 * r).toFixed(3)) }));
      const n = grooveCount(2 * r, f.pitch);
      if (f.depth > Math.PI * 2 * r / n) fail(t('knurl.err.deep_pitch'));
      const len = a1 - a0, e = Math.min(f.depth, 0.25 * r, 1);
      const probe = Math.min(0.25 * r, Math.max(e, 0.3)), s = Math.min(probe, 0.25 * r);
      const open0 = !inside(V.add(o, V.mul(d, a0 - probe)), s), open1 = !inside(V.add(o, V.mul(d, a1 + probe)), s);
      const ext0 = open0 ? e : 0, ext1 = open1 ? e : 0, margin = 0.5 * f.depth;
      // the grooved outline (crests at r, bottoms at r - depth) and the sliver between it and a circle a little outside
      const pts = [];
      for (let k = 0; k < n; k++) {
        const a = 2 * Math.PI * k / n, b = 2 * Math.PI * (k + 0.5) / n;
        pts.push([r * Math.cos(a), r * Math.sin(a)], [(r - f.depth) * Math.cos(b), (r - f.depth) * Math.sin(b)]);
      }
      const nd = Math.max(res, 4 * n), ring = [];
      for (let k = 0; k < nd; k++) ring.push([(r + margin) * Math.cos(2 * Math.PI * k / nd), (r + margin) * Math.sin(2 * Math.PI * k / nd)]);
      const cs = T(T(new M.CrossSection([ring], 'Positive')).subtract(T(new M.CrossSection([pts], 'Positive'))));
      const H = len + ext0 + ext1;
      const slab = (tw) => {
        const deg = tw * 180 / Math.PI;
        return T(T(cs.extrude(H, Math.abs(deg) < 1e-9 ? 0 : Math.max(2, Math.ceil(Math.abs(deg) / 4)), deg)).translate([0, 0, -ext0]));
      };
      let parts;
      if (f.style === 'diamond') {
        const tw = H * Math.tan(f.helix * Math.PI / 180) / r;
        parts = [slab(tw), slab(-tw)];
      } else parts = [slab(0)];
      // 45 degree lead-ins at the open ends
      const c = f.chamfer || 0, surfs = [MF.other(`${f.id}.groove:${i}`)]; // i18n-ignore: mesh face-group identifier, not shown
      if (c > 0) {
        if (c >= r) fail(t('knurl.err.chamfer_big'));
        const eps = 0.5 * c;
        const lead = (hi) => {
          const ptsC = [[r - c - eps, -eps], [r + margin, -eps], [r + margin, c + margin]];
          let m = T(M.Manifold.revolve([ptsC], res));
          if (hi) m = T(T(m.mirror([0, 0, 1])).translate([0, 0, len]));
          return m;
        };
        if (open0) parts.push(lead(false));
        if (open1) parts.push(lead(true));
        if (!open0 && !open1) warnings.push(t('knurl.warn.no_open_end'));
      }
      const X = V.norm(Math.abs(d[0]) < 0.9 ? V.cross(d, [1, 0, 0]) : V.cross(d, [0, 1, 0])), Y = V.cross(d, X);
      let m = parts.length === 1 ? parts[0] : T(M.Manifold.union(parts));
      m = T(m.transform(V.basisMatrix(X, Y, d, V.add(o, V.mul(d, a0)))));
      if (m.status() !== 'NoError' || m.isEmpty()) fail(t('knurl.err.not_solid'));
      if (c > 0 && open0) surfs.push(MF.cone(`${f.id}.chamfer:${i}:0`, V.sub(V.add(o, V.mul(d, a0)), V.mul(d, r - c)), d, 1)); // i18n-ignore: mesh face-group identifier, not shown
      if (c > 0 && open1) surfs.push(MF.cone(`${f.id}.chamfer:${i}:1`, V.add(V.add(o, V.mul(d, a1)), V.mul(d, r - c)), V.mul(d, -1), 1)); // i18n-ignore: mesh face-group identifier, not shown
      tools.push({ m, op: 'cut', surfs });
      info.push({ face: ref.name, count: n, pitch: Math.PI * 2 * r / n, dia: 2 * r, open: [open0, open1] });
    });
    return { tools, info: { grooves: info, ms: Date.now() - t0ms }, ...(warnings.length ? { warning: warnings.join(' ') } : {}) };
  };
}
