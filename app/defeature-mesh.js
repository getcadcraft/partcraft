/* SPDX-License-Identifier: Apache-2.0 */
/**
 * defeature-mesh.js — 0.13 MW.14: the Defeature feature on the mesh kernel. Reads the body as it stands (its named faces),
 * hands it to defeature.js, and builds the healed solid again with every triangle keeping the tool (feature) that made it,
 * so the faces around a removed hole keep their names and later features and references still find them.
 */
import { defeature } from './defeature.js';
import { findFace } from './brep.js';
import { t } from './i18n.js';

export const DEFEATURE_KINDS = ['holes', 'bosses', 'fillets', 'chamfers'];

export function installDefeatureMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.defeature = (f, ctx) => {
    if (!ctx.body) fail(t('defeature.err.no_body'));
    const picked = Array.isArray(f.faces) ? f.faces : [];
    if (!picked.length && !f.find) fail(t('defeature.err.nothing_chosen'));
    if (f.find && !(f.limit > 0)) fail(t('defeature.err.limit'));
    const B = bodyFaces(ctx);
    if (B.triFace.includes(-1) && !B.faces.length) fail(t('defeature.err.no_faces'));
    const idx = picked.map((ref) => {
      const i = findFace(B.faces, ref);
      if (i < 0) fail(t('defeature.err.face_gone', { face: ref.name }));
      return i;
    });
    const gm = B.gm, nt = B.mesh.indices.length / 3;
    const runOf = new Uint32Array(nt);
    for (let r = 0; r + 1 < gm.runIndex.length; r++) for (let ti = gm.runIndex[r] / 3; ti < gm.runIndex[r + 1] / 3; ti++) runOf[ti] = gm.runOriginalID[r];
    const hasFid = gm.faceID && gm.faceID.length === nt;
    const out = defeature({ positions: B.mesh.positions, indices: B.mesh.indices, triFace: B.triFace, faces: B.faces, runOf, fidOf: hasFid ? gm.faceID : null },
      { picks: idx, find: !!f.find, kinds: { holes: f.holes !== false, bosses: f.bosses !== false, fillets: f.fillets !== false, chamfers: f.chamfers !== false }, limit: f.limit });
    // a picked face that cannot be removed is an error in words; found ones that cannot are said, the rest still goes
    const pickedNames = new Set(picked.map((r) => r.name));
    const bad = out.refused.find((x) => x.faces.some((n) => pickedNames.has(n)));
    if (bad) fail(t('defeature.err.refused', { face: bad.faces.join(', '), why: t('defeature.why.' + bad.why) }));
    const info = { removed: out.removed, refused: out.refused };
    if (!out.changed) return { info, warning: t('defeature.warn.nothing') };
    const m = healedSolid(out, ctx, hasFid);
    if (!m) fail(t('defeature.err.heal'));
    const refused = out.refused.length;
    return { body: m, info, ...(refused ? { warning: t('defeature.warn.refused', { n: refused }) } : {}) };
  };
}

/** The solid of a defeature() result, every triangle keeping the tool that made it; null when it does not close. */
export function healedSolid(out, ctx, hasFid) {
    // order the triangles by the tool that made them (one run each) and build the solid
    const order = Array.from({ length: out.indices.length / 3 }, (_, i) => i).sort((a, b) => out.runOf[a] - out.runOf[b] || a - b);
    const triVerts = new Uint32Array(order.length * 3), faceID = new Uint32Array(order.length);
    const runIndex = [], runOriginalID = [];
    order.forEach((ti, k) => {
      for (let q = 0; q < 3; q++) triVerts[k * 3 + q] = out.indices[ti * 3 + q];
      faceID[k] = out.fidOf[ti];
      if (!runOriginalID.length || runOriginalID[runOriginalID.length - 1] !== out.runOf[ti]) { runIndex.push(k * 3); runOriginalID.push(out.runOf[ti]); }
    });
    runIndex.push(order.length * 3);
    let m;
    try {
      m = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: out.positions, triVerts, runIndex: Uint32Array.from(runIndex), runOriginalID: Uint32Array.from(runOriginalID), ...(hasFid ? { faceID } : {}) })));
    } catch { return null; }
    return m.status() !== 'NoError' || m.isEmpty() ? null : m;
}
