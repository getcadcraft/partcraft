/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Harness in 3-D adapter for PartCraft (copied from tools/panels/src/harness3d/hosts/partcraft.js by tools/panels/sync.mjs). 0.12 EC.3.2.
 * Reads the open part's mesh (api.part.mesh(), PartCraft's own Y-up millimetres) as the obstacle, and shows each routed bundle as a tube of display bodies
 * (api.model.addBodies, one undo step, replaced on the next run). The model itself is never changed. If this build cannot give the mesh the panel says so
 * and an OBJ or STL file can be read instead.
 */
import { groupMesh, clipMesh } from './lib/harness.js';

const COLORS = ['#c2410c', '#1f6fd0', '#2e9a48', '#7d4bc2', '#b45309', '#0e7490'];

/** PartCraft's mesh (positions + indices, or a list of them) as a body of triangles. */
function meshToBody(m) {
  const list = Array.isArray(m) ? m : [m];
  const tris = [];
  for (const x of list) {
    const pos = x && (x.positions || x.vertices), idx = x && (x.indices || x.index);
    if (!pos || !pos.length) continue;
    const P = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
    if (idx && idx.length) for (let i = 0; i + 2 < idx.length; i += 3) tris.push([P(idx[i]), P(idx[i + 1]), P(idx[i + 2])]);
    else for (let i = 0; i + 8 < pos.length; i += 9) tris.push([[pos[i], pos[i + 1], pos[i + 2]], [pos[i + 3], pos[i + 4], pos[i + 5]], [pos[i + 6], pos[i + 7], pos[i + 8]]]);
  }
  if (!tris.length) return null;
  const b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
  for (const tr of tris) for (const p of tr) { b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]); b.z0 = Math.min(b.z0, p[2]); b.z1 = Math.max(b.z1, p[2]); }
  return { name: 'part', tris, box: b };
}

export function makeHost(api) {
  const t = api.t;
  return {
    id: 'partcraft', notes: [t('harness3d.part.note')],
    // add-on API 1.7: one click on the model. PartCraft answers in its own millimeters, Y up, which are the panel's axes here (the open part is read the same way).
    pickPoint: api.model && typeof api.model.pickPoint === 'function' ? async (opts) => { const hit = await api.model.pickPoint(opts); return hit ? { at: hit.point, normal: hit.normal } : null; } : undefined,
    async readAssembly() {
      if (!api.part || typeof api.part.mesh !== 'function') throw new Error(t('harness3d.part.nomesh'));
      const body = meshToBody(await api.part.mesh());
      if (!body) throw new Error(t('harness3d.part.empty'));
      return { bodies: [body], name: t('harness3d.part.name') };
    },
    async show(groups, options, clips = []) {
      if (!api.model || typeof api.model.addBodies !== 'function') throw new Error(t('harness3d.part.nobodies'));
      const bodies = groups.map((g, i) => ({ name: g.from + ' - ' + g.to, color: COLORS[i % COLORS.length], mesh: groupMesh(g) }));
      if (!bodies.length) throw new Error(t('harness3d.part.nopaths'));
      for (const c of clips) bodies.push({ name: t('harness3d.via.clip', { size: c.size }) + ' ' + c.id, color: '#475569', mesh: clipMesh(c.at, c.normal, c.along, c.size) });
      const n = await api.model.addBodies('harness', bodies, { name: t('harness3d.part.group'), label: t('harness3d.part.label'), fit: false });
      void options;
      return t('harness3d.part.shown', { n: groups.length });
    },
  };
}
