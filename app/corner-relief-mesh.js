/* SPDX-License-Identifier: Apache-2.0 */
/**
 * corner-relief-mesh.js — 0.13 MW.19: the Corner relief feature on the mesh kernel. It reads the body as it stands (its named faces and
 * edges), finds the inside corners in its scope (corner-relief-find.js), and cuts one cylinder of the tool's diameter along each,
 * through the pocket's depth (to the floor of a blind pocket, through a cut-out). The tool carries its exact surfaces
 * (`<id>.relief:<k>`), so later features can refer to the relief walls. Round holes are facet meshes (`part.resolution` per turn).
 * Says how many corners needed a relief ("3 of 4 corners needed a relief"): a rounded corner already as large as the tool is left alone.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { findFace } from './brep.js';
import { findCorners, reliefCentre } from './corner-relief-find.js';
import { reliefProblem } from './corner-relief.js';
import { t } from './i18n.js';

export function installCornerReliefMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.cornerrelief = (f, ctx) => {
    const prob = reliefProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('corner.err.no_body'));
    const picked = Array.isArray(f.faces) ? f.faces : [];
    if (!picked.length && !f.from) fail(t('corner.err.nothing_chosen'));
    const B = bodyFaces(ctx);
    const idx = picked.map((ref) => {
      const i = findFace(B.faces, ref);
      if (i < 0) fail(t('corner.err.face_gone', { face: ref.name }));
      if (B.faces[i].type !== 'plane') fail(t('corner.err.not_flat', { face: ref.name }));
      return i;
    });
    const r = f.dia / 2;
    const found = f.from && !picked.length ? findCorners(B, { from: f.from }, r) : findCorners(B, { faces: idx }, r);
    const info = { total: found.total, needed: found.needed, skipped: found.skipped, rounded: found.rounded };
    if (!found.total) return { info, warning: t('corner.warn.none') };
    if (!found.needed) return { info, warning: t('corner.warn.none_needed', { total: found.total }) };
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const M = ctx.M, T = ctx.T, cyls = [], surfs = [];
    found.corners.forEach((c, k) => {
      const centre = reliefCentre(c, f.style, f.side, r, f.clearance || 0);
      const X = norm3(perp(c.u)), Y = V.cross(c.u, X);
      const m = T(T(M.Manifold.cylinder(c.len, r, r, res, false)).transform(V.basisMatrix(X, Y, c.u, centre)));
      cyls.push(m);
      surfs.push(MF.cylinder(`${f.id}.relief:${k}`, centre, c.u, r)); // i18n-ignore: mesh face-group identifier, not shown
    });
    const m = cyls.length === 1 ? cyls[0] : T(M.Manifold.union(cyls));
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('corner.err.not_solid'));
    return { info, tools: [{ m, op: 'cut', surfs }] };
  };
}

const perp = (u) => (Math.abs(u[0]) < 0.9 ? V.cross(u, [1, 0, 0]) : V.cross(u, [0, 1, 0]));
const norm3 = (a) => V.norm(a);
