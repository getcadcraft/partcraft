/* SPDX-License-Identifier: Apache-2.0 */
/**
 * reblend-mesh.js — 0.16 MW.1353: "Replace a round" on the mesh kernel. Each picked fillet or chamfer is closed to the sharp
 * edge it replaced (defeature.js), that edge is found again on the closed body, and the mesh fillet or chamfer cuts the new one
 * there. All picked blends are closed first, then the new ones are cut, so two on one face do not disturb each other. The step
 * changes the body only when every pick works.
 */
import { defeature } from './defeature.js';
import { healedSolid } from './defeature-mesh.js';
import { isChamfer, reblendProblem } from './reblend.js';
import { findFace, edgeRef } from './brep.js';
import { t } from './i18n.js';

const fmt = (v) => String(+v.toFixed(3));

export function installReblendMesh(FEATURES, { fail, bodyFaces, edgeTools }) {
  FEATURES.reblend = (f, ctx) => {
    const bad0 = reblendProblem(f);
    if (bad0) fail(t(bad0));
    if (!ctx.body) fail(t('reblend.err.no_body'));
    if (!f.faces?.length) fail(t('reblend.err.pick'));
    const B = bodyFaces(ctx);
    const idx = f.faces.map((ref) => {
      const i = findFace(B.faces, ref);
      if (i < 0) fail(t('reblend.err.face_gone', { face: ref.name }));
      return i;
    }).filter((i, k, all) => all.indexOf(i) === k);
    const gm = B.gm, nt = B.mesh.indices.length / 3;
    const runOf = new Uint32Array(nt);
    for (let r = 0; r + 1 < gm.runIndex.length; r++) for (let ti = gm.runIndex[r] / 3; ti < gm.runIndex[r + 1] / 3; ti++) runOf[ti] = gm.runOriginalID[r];
    const hasFid = gm.faceID && gm.faceID.length === nt;
    const src = { positions: B.mesh.positions, indices: B.mesh.indices, triFace: B.triFace, faces: B.faces, runOf, fidOf: hasFid ? gm.faceID : null };
    // what each pick is now
    const probes = defeature(src, { blend: idx }).blends;
    const bad = [];
    const found = probes.map((p, k) => {
      const face = B.faces[idx[k]].name || '?';
      if (p.why) { bad.push(t('reblend.err.one', { face, why: t('defeature.why.' + p.why) })); return null; }
      if (p.kind === 'chamfer' && !isChamfer(p, face)) { bad.push(t('reblend.err.one', { face, why: t('reblend.why.not_blend') })); return null; }
      if (p.kind === 'fillet') return { face, was: 'fillet', size: +p.size.toFixed(6), p };
      const [a, b] = [p.backA, p.backB].map((v) => +v.toFixed(6));
      return { face, was: 'chamfer', size: a, ...(Math.abs(a - b) > 1e-4 * Math.max(a, b) ? { d2: b } : {}), p };
    });
    if (bad.length) fail(t('reblend.err.refused', { list: bad.join('; ') }));
    const kindOf = (x) => f.kind || x.was, sizeOf = (x) => (f.size > 0 ? f.size : x.size);
    const info = { picks: found.map((x) => ({ face: x.face, was: x.was, size: x.size, ...(x.d2 !== undefined ? { d2: x.d2 } : {}), kind: kindOf(x), now: sizeOf(x) })) };
    if (!f.kind && !(f.size > 0)) return { info };
    // close them all
    const out = defeature(src, { picks: idx, find: false });
    if (out.refused.length) fail(t('reblend.err.refused', { list: out.refused.map((x) => t('reblend.err.one', { face: x.faces.join(', '), why: t('defeature.why.' + x.why) })).join('; ') }));
    if (!out.changed || out.removed.length !== idx.length) fail(t('reblend.err.heal'));
    const healed = healedSolid(out, ctx, hasFid);
    if (!healed) fail(t('reblend.err.heal'));
    const before = ctx.body;
    const tools = [], warnings = [];
    try {
      ctx.body = healed;
      // one cut per kind and size (picks of one kind and size go together, so corners between them are mitred as a Fillet step does)
      const groups = new Map();
      for (const x of found) { const key = kindOf(x) + ' ' + sizeOf(x); if (!groups.has(key)) groups.set(key, { kind: kindOf(x), size: sizeOf(x), list: [] }); groups.get(key).list.push(x); }
      const H = bodyFaces(ctx);
      let g = 0;
      for (const { kind, size, list } of groups.values()) {
        const edges = list.map((x) => { const i = sharpEdge(H.edges, x.p); if (i < 0) fail(t('reblend.err.no_edge', { face: x.face })); return edgeRef(H.edges[i]); });
        // the first group keeps the step's own face names (fN.blend:0 …); a second kind or size adds a mark
        const synth = { id: g ? `${f.id}#${g}` : f.id, type: kind, edges, noKeep: true, ...(kind === 'fillet' ? { r: size } : { d: size }) };
        ctx.edgeSurfs = [];
        const made = edgeTools(synth, ctx, kind);
        for (const tl of made.tools) tl.surfs = ctx.edgeSurfs;
        tools.push(...made.tools);
        if (made.warning) warnings.push(made.warning);
        g++;
      }
    } finally { ctx.body = before; }
    return { body: healed, tools, info, ...(warnings.length ? { warning: warnings.join(' ') } : {}) };
  };
}

/** The straight edge of the closed body where the blend stood: between its two side faces and on their meeting line. */
function sharpEdge(edges, p) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const d = sub(p.c2, p.c1), L = Math.hypot(...d), u = d.map((x) => x / L), tol = 1e-4 * Math.max(1, L);
  const along = (q) => sub(q, p.c1).reduce((s, x, i) => s + x * u[i], 0);
  const off = (q) => { const w = sub(q, p.c1), s = along(q); return Math.hypot(w[0] - u[0] * s, w[1] - u[1] * s, w[2] - u[2] * s); };
  const want = [...p.sides].sort().join('|');
  let best = -1, bl = 0;
  edges.forEach((e, i) => {
    if (e.type !== 'line' || [...e.faces].sort().join('|') !== want || off(e.a) > tol || off(e.b) > tol) return;
    const s0 = along(e.a), s1 = along(e.b), inside = Math.min(Math.max(s0, s1), L) - Math.max(Math.min(s0, s1), 0);
    if (inside > L * 0.5 && inside > bl) { bl = inside; best = i; }
  });
  return best;
}
