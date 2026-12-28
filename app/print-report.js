/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — codes and numbers for a script or an assistant; no words for people here. */
/**
 * print-report.js: the print check of a built part as data (the print_check tool), DOM-free: what Check for 3D printing judges,
 * with every warning. Nothing about how the window shows it (Blocking only, the colors) can reach it.
 *
 *   printReport(part, regen, { bed }) → { ok, supportAngle, bed, size, volume (mm³ | null), triangles,
 *                                         problems: [{ kind, n }], warnings: [{ kind, n?, share?, angle?, size?, bed?, tipAngle? }],
 *                                         warp?: the last Warp estimate of this solid (print-warp.js warpSummary),
 *                                         fit?: [{ object, name, verdict … } | { object, name, error }] (object-fit.js, without the view's triangles; needs `M`) }
 *   objectReferences(part, regen) → [{ id, name, mesh }]   the reference bodies (modelled, imported, single solids of an import), no board layers
 *   objectFitReport(part, regen, M, { object?, play?, playMax?, dir? }) → the list `fit` above (object = one id)
 *     regen  the built part (model Y up); reference bodies are not printed, as in the window
 *     bed    the bed from Settings, [x, y, z] mm or null; the part's own printer, when it has one, comes first
 */
import { printCheck } from './print3d.js';
import { exportBodies, referenceIds, bodyMesh, bodyLabel } from './bodies.js';
import { referenceImports } from './refimport.js';
import { objectFit } from './object-fit.js';
import { effectiveBed } from './print-lists.js';
import { meshMass } from './measure.js';
import { stability } from './stability.js';
import { recallWarp, warpSignature } from './print-warp.js';

export function objectReferences(part, regen) {
  const out = referenceImports(part).filter((b) => !b.layer).map((b) => ({ id: b.id, name: bodyLabel(part, b.id) || b.name, mesh: { positions: b.positions, indices: b.indices } }));
  const have = new Set(out.map((b) => b.id));
  for (const id of referenceIds(part, regen)) {
    const mesh = have.has(id) ? null : bodyMesh(regen, id);
    if (mesh?.indices?.length) out.push({ id, name: bodyLabel(part, id), mesh });
  }
  return out;
}

export function objectFitReport(part, regen, M, { object = null, play, playMax, dir = null } = {}) {
  const refs = objectReferences(part, regen).filter((r) => !object || r.id === object);
  if (!refs.length) return [];
  const own = regen?.mesh ? exportBodies(part, regen, { hidden: false }).mesh : null;
  const usePlay = play ?? part?.printClearance ?? undefined;
  return refs.map((r) => {
    try {
      const { paint, ...res } = objectFit(M, own, r.mesh, { ...(usePlay !== undefined ? { play: usePlay } : {}), ...(playMax !== undefined ? { playMax } : {}), dir });
      return { object: r.id, name: r.name, ...res };
    } catch (e) { return { object: r.id, name: r.name, error: e.code || String(e.message || e) }; }
  });
}

export function printReport(part, regen, { bed = null, M = null } = {}) {
  const src = regen?.mesh ? exportBodies(part, regen, { hidden: false }).mesh : null;
  if (!src?.indices?.length) return { ok: false, problems: [{ kind: 'empty', n: 0 }], warnings: [] };
  const S = src.positions, pos = new Float64Array(S.length);
  for (let i = 0; i < S.length; i += 3) { pos[i] = S[i]; pos[i + 1] = -S[i + 2]; pos[i + 2] = S[i + 1]; }   // Y up → Z up, as the exports
  const own = effectiveBed(part?.printChoice || null), use = own || (Array.isArray(bed) ? bed : null);
  const angle = part?.print?.supportAngle ?? 45;
  const rep = printCheck({ positions: pos, indices: src.indices, colors: null }, { bed: use, overhang: angle });
  const warnings = rep.warnings.map(({ at, ...w }) => w);
  if (!rep.problems.some((p) => ['empty', 'open', 'nonmanifold', 'flipped', 'inverted'].includes(p.kind))) {
    const s = stability({ points: [{ positions: pos, indices: src.indices }], com: meshMass({ positions: pos, indices: src.indices }).centre, normal: [0, 0, 1] });
    if (s && !s.unstable && s.tipAngle < 10) warnings.push({ kind: 'tip', tipAngle: s.tipAngle });
  }
  const fit = M ? objectFitReport(part, regen, M) : [];
  const warp = recallWarp(part?.name || 'part', warpSignature({ positions: pos, indices: src.indices }));   // MW.1641: the last estimate of this solid, when there is one
  return { ok: rep.ok, supportAngle: angle, bed: use, size: rep.size, volume: rep.volume, triangles: rep.triangles, problems: rep.problems.map((p) => ({ kind: p.kind, n: p.n })), warnings, ...(fit.length ? { fit } : {}), ...(warp ? { warp } : {}) };
}
