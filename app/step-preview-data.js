/* SPDX-License-Identifier: Apache-2.0 */
/** step-preview-data.js — what a preview of one history step keeps of a rebuild (0.14 MW.257; DOM-free, used by the page and the mesh worker). */
export function previewAnswer(r) {
  if (!r || r.late) return { late: true };
  const status = [...r.results].map(([id, x]) => [id, x.status]);
  const m = r.mesh;
  return { status, volume: r.stats?.volume ?? 0, mesh: m ? { positions: m.positions, indices: m.indices } : null };
}
