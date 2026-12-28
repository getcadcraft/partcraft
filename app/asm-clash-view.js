/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-clash-view.js — 0.16 MW.1266: what the interference list shows in the view, as plain data (no DOM): the order of the
 * rows (Sort by) and which overlaps are drawn, within the caps that keep a big assembly from freezing the page.
 *
 *   sortClashes(list, by, name) → a new array in the asked order (stable): 'vol' largest shared volume first (touching faces,
 *     with no volume, last) · 'name' by the two part names · 'kind' in the order of CLASH_KINDS
 *   overlapMeshes(list, caps) → { drawn: [rows that have a mesh and fit], dropped, tris }: the rows of a kind that has a slab,
 *     in the order given; dropped = those left out by the row or triangle cap (or with no mesh)
 */
import { CLASH_KINDS } from './assembly.js';

export const CLASH_SORTS = ['vol', 'name', 'kind'];
export const MAX_SLAB_ROWS = 200;
export const MAX_SLAB_TRIS = 200000;

/** The kinds whose shared volume is drawn: a thread fit is meant to be there, and touching faces share no volume. */
export const hasSlab = (c) => c.kind === 'overlap' || c.kind === 'thread-depth';
export const clashKey = (c) => c.a + '|' + c.b;

export function sortClashes(list, by = 'vol', name = (id) => id) {
  const text = (x, y) => String(x).localeCompare(String(y), undefined, { numeric: true });
  const cmp = by === 'name' ? (x, y) => text(name(x.a), name(y.a)) || text(name(x.b), name(y.b))
    : by === 'kind' ? (x, y) => CLASH_KINDS.indexOf(x.kind) - CLASH_KINDS.indexOf(y.kind)
      : (x, y) => (y.volume || 0) - (x.volume || 0);
  return [...list].sort(cmp);
}

export function overlapMeshes(list, { maxRows = MAX_SLAB_ROWS, maxTris = MAX_SLAB_TRIS } = {}) {
  const drawn = [];
  let dropped = 0, tris = 0;
  for (const c of list) {
    if (!hasSlab(c)) continue;
    const n = c.mesh ? c.mesh.indices.length / 3 : 0;
    if (!n || drawn.length >= maxRows || tris + n > maxTris) { dropped++; continue; }
    drawn.push(c); tris += n;
  }
  return { drawn, dropped, tris };
}
