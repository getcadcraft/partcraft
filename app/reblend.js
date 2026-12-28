/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * reblend.js — 0.16 MW.1353: the data and checks of "Replace a round" (DOM-free; Node tests read it too).
 *   reblend { faces: [FaceRef …] (round or chamfer faces; a side edge picked in the view is stored as the blend face it borders),
 *             kind: 'fillet' | 'chamfer' | '' (as each is), size: mm (a fillet's radius, a chamfer's distance; 0 = as found) }
 * Built by the mesh kernel (reblend-mesh.js): each blend is closed to its sharp edge (defeature.js), then the new one is cut.
 */
import { defeature } from './defeature.js';
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const MAX_REBLEND_FACES = 64;
export const REBLEND_LABELS = { get reblend() { return t('model.feature.reblend'); } };
export const REBLEND_BASE = { reblend: 'Reblend' };
export const REBLEND_DEFAULTS = { reblend: () => ({ faces: [], kind: '', size: 0 }) };
registerParamField('reblend', 'size', { get label() { return t('reblend.field.size'); }, kind: 'length', min: 0, max: 1e5 });

/** The one thing wrong with the values, as a language key, or null. */
export function reblendProblem(f) {
  if (!['', 'fillet', 'chamfer'].includes(f.kind)) return 'reblend.err.kind';
  if (typeof f.size !== 'number' || !Number.isFinite(f.size) || f.size < 0 || f.size > 1e5) return 'reblend.err.size';
  return null;
}

/**
 * Is a flat face that defeature.js could close really a chamfer? A built chamfer says so by its name; on an opened file it must
 * be narrower than both faces beside it and lean between them (else any wall of a block would pass).
 */
export function isChamfer(probe, name) {
  if (/\.bevel(:|$)/.test(name || '')) return true;
  const { n, nA, nB } = probe, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return !!n && probe.width < Math.min(probe.widthA, probe.widthB) * (1 - 1e-6) && dot(n, nA) > 0.15 && dot(n, nB) > 0.15;
}

/**
 * What one face of a built part is, asked on the page while picking: { kind: 'fillet' | 'chamfer', size, d2? } or { why } (a
 * defeature.why key, or 'not_blend'). `regen` = a build with its mesh, faces and triFace.
 */
export function blendAt(regen, face) {
  const m = regen?.mesh, F = regen?.faces, triFace = m?.triFace || regen?.triFace;
  if (!m || !F?.[face] || !triFace) return { why: 'not_blend' };
  const p = defeature({ positions: m.positions, indices: m.indices, triFace, faces: F }, { blend: [face] }).blends[0];
  if (p.why) return { why: p.why };
  if (p.kind === 'fillet') return { kind: 'fillet', size: +p.size.toFixed(6) };
  if (!isChamfer(p, F[face].name)) return { why: 'not_blend' };
  const a = +p.backA.toFixed(6), b = +p.backB.toFixed(6);
  return { kind: 'chamfer', size: a, ...(Math.abs(a - b) > 1e-4 * Math.max(a, b) ? { d2: b } : {}) };
}

/** A side edge picked: the round or chamfer face it borders → { face: index, found } or null. A round wall goes first. */
export function blendBesideEdge(regen, edge) {
  const F = regen?.faces, e = regen?.edges?.[edge];
  if (!e || !F) return null;
  const at = e.at || [0, 0, 0], far = (i) => (F[i].at ? Math.hypot(F[i].at[0] - at[0], F[i].at[1] - at[1], F[i].at[2] - at[2]) : 0);
  const list = e.faces.map((name) => F.map((f, i) => (f.name === name ? i : -1)).filter((i) => i >= 0).sort((a, b) => far(a) - far(b))[0]).filter((i) => i !== undefined);
  list.sort((a, b) => (F[a].type === 'cylinder' ? 0 : 1) - (F[b].type === 'cylinder' ? 0 : 1) || (F[a].area || 0) - (F[b].area || 0));
  for (const i of list) { const found = blendAt(regen, i); if (found.kind) return { face: i, found }; }
  return null;
}

export function readReblend(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= MAX_REBLEND_FACES, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  g.kind = f.kind ?? '';
  g.size = f.size ?? 0;
  need(reblendProblem(g) === null, 'reblend.file.bad.value');
}
export const usesReblend = (part) => part.features.some((f) => f.type === 'reblend');
