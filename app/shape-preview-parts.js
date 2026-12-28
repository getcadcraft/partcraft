/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-preview-parts.js — 0.16 MW.1152: what a ready shape with Cut or Intersect takes away and keeps, from the solid before it and
 * the part after it (DOM-free; its own file since MW.1534 so the kernel's worker can use it too).
 *
 *   shapePreviewParts(M, before, after, op, opts) → { removed, kept, tooLarge?, empty?, tris }
 */
import { previewParts } from './combine-preview.js';

export function shapePreviewParts(M, before, after, op, opts = {}) {
  if (!before || !after) return { removed: null, kept: null, empty: true, tris: 0 };
  // before − after = the target without the part that stays: previewParts(target, [after], 'intersect') gives kept = after ∩ before and removed = before − after
  const r = previewParts(M, before, [after], 'intersect', false, opts);
  if (r.tooLarge) return r;
  return { removed: r.removed, kept: op === 'intersect' ? r.kept : null, empty: !r.removed && !(op === 'intersect' && r.kept), tris: r.tris };
}
