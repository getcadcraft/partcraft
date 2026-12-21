/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-preview.js — 0.16 MW.1152: the colors of a ready shape with Cut or Intersect while its panel is open: what it takes away is red,
 * what stays (Intersect) is blue. A ready shape stays a live step (no Apply): this only draws. The solid before the shape and the part
 * after it are both the mesh kernel's own results, so the pieces are before − after (taken away) and after (kept by Intersect).
 *
 *   shapePreviewParts(M, before, after, op) → { removed, kept, tooLarge?, empty? }  DOM-free (tools/partcraft-test/test-combine-preview.mjs)
 *   mountShapePreview({ ST, P, K, view, on }) → { sync() }  sync() after each redraw of Properties: draws, redraws or clears
 */
import { previewParts, makeAsker, PREVIEW_MS, PREVIEW_BUDGET } from './combine-preview.js';

export function shapePreviewParts(M, before, after, op) {
  if (!before || !after) return { removed: null, kept: null, empty: true, tris: 0 };
  // before − after = the target without the part that stays: previewParts(target, [after], 'intersect') gives kept = after ∩ before and removed = before − after
  const r = previewParts(M, before, [after], 'intersect');
  if (r.tooLarge) return r;
  return { removed: r.removed, kept: op === 'intersect' ? r.kept : null, empty: !r.removed && !(op === 'intersect' && r.kept), tris: r.tris };
}

export function mountShapePreview({ ST, P, K, view, on = () => true }) {
  let shown = null, asker = null, key = '';
  const clear = () => { if (shown) { shown = null; key = ''; asker?.stop(); view()?.setCombinePreview(null); } };
  const sig = (f) => JSON.stringify([f.id, f.op, f.kind, ST.regen?.stats?.volume, P.indexOf(ST.part, f.id)]);
  async function compute(f) {
    const M = ST.M, idx = P.indexOf(ST.part, f.id);
    const before = idx > 0 ? K.regenerate(ST.part, M, { upTo: idx })?.mesh : null;
    const after = ST.regen?.mesh;
    if (!before || !after || !before.indices?.length) return { parts: [] };
    const r = shapePreviewParts(M, { positions: before.positions, indices: before.indices }, { positions: after.positions, indices: after.indices }, f.op);
    const parts = [];
    if (r.removed) parts.push({ kind: 'removed', ...r.removed });
    if (r.kept) parts.push({ kind: 'kept', ...r.kept });
    return { parts, tooLarge: r.tooLarge };
  }
  return {
    sync() {
      const f = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
      const live = on() && f && f.type === 'shape' && (f.op === 'cut' || f.op === 'intersect') && ST.mode === 'model' && ST.regen?.results.get(f.id)?.status === 'ok' && ST.regen?.mesh;
      if (!live) { clear(); return; }
      const k = sig(f);
      if (k === key) return;
      key = k; shown = f.id;
      asker ??= makeAsker((g) => compute(g), PREVIEW_MS);
      const mine = k;
      asker.ask(f).then((r) => { if (r && key === mine && shown === f.id) view()?.setCombinePreview(r.parts); }).catch(() => {});
    },
    clear,
  };
}
export { PREVIEW_BUDGET };
