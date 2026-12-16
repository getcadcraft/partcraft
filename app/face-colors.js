/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-colors.js — 0.15 MW.746: a color on single faces of a modeled part. DOM-free.
 *
 * In the part file (top level `faceColors`; no file version: an older PartCraft opens the file and ignores the key):
 *   faceColors = [{ name (the face's name), at [x, y, z] mm (where it was), color '#rrggbb' }]
 * A color follows its face by name, the face nearest `at` when several share it (brep.js findFace's rule). A face that is
 * gone (its feature deleted or suppressed, or cut away) shows and writes no color; the app says so.
 *
 *   cleanFaceColors(raw) → list                  the only way a color from a file gets in (untrusted)
 *   matchFaces(list, faces) → { of: [color | null] per face, missing: how many entries found no face }
 *   withFaceColor(list, faces, indexes, color | null) → a new list with those faces colored (null = no color)
 *   triangleColors(list, faces, mesh) → [color | null] per triangle (mesh.triFace → faces), or null when none shows
 *   dropMissing(list, faces) → the entries that still have a face
 */

export const LIMIT = 2000;
const HEX = /^#[0-9a-f]{6}$/i;

/** Common filament colors: [key of its name, color]. */
export const SWATCHES = [['white', '#f2f2f0'], ['black', '#1b1b1d'], ['grey', '#8b8f94'], ['silver', '#bfc3c7'], ['red', '#c62828'], ['orange', '#ef6c00'], ['yellow', '#f9d423'], ['green', '#2e7d32'], ['blue', '#1565c0'], ['purple', '#6a3d9a'], ['pink', '#e875a4'], ['brown', '#795548']];

function findFace(faces, ref) {
  let best = -1, bd = Infinity;
  faces.forEach((f, i) => {
    if (f.name !== ref.name) return;
    const d = ref.at && f.at ? Math.hypot(f.at[0] - ref.at[0], f.at[1] - ref.at[1], f.at[2] - ref.at[2]) : 0;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

export function cleanFaceColors(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const e of raw.slice(0, LIMIT)) {
    if (!e || typeof e.name !== 'string' || !e.name || e.name.length > 400 || !HEX.test(e.color || '')) continue;
    const at = Array.isArray(e.at) && e.at.length === 3 && e.at.every((v) => Number.isFinite(v)) ? e.at.map(Number) : null;
    out.push({ name: e.name, ...(at ? { at } : {}), color: e.color.toLowerCase() });
  }
  return out;
}

export function matchFaces(list, faces) {
  const of = new Array(faces?.length || 0).fill(null);
  let missing = 0;
  for (const e of list || []) {
    const i = findFace(faces || [], e);
    if (i < 0) missing++; else of[i] = e.color;
  }
  return { of, missing };
}

export function withFaceColor(list, faces, indexes, color) {
  const picked = new Set(indexes.filter((i) => faces[i]?.name));
  const out = (list || []).filter((e) => !picked.has(findFace(faces, e)));
  if (HEX.test(color || '')) for (const i of picked) out.push({ name: faces[i].name, ...(faces[i].at ? { at: faces[i].at.map((v) => +v.toFixed(6)) } : {}), color: color.toLowerCase() });
  return out.slice(0, LIMIT);
}

export function triangleColors(list, faces, mesh) {
  if (!list?.length || !faces?.length || !mesh?.triFace) return null;
  const { of } = matchFaces(list, faces);
  let any = false;
  const out = Array.from(mesh.triFace, (f) => { const c = of[f] || null; if (c) any = true; return c; });
  return any ? out : null;
}

export const dropMissing = (list, faces) => (list || []).filter((e) => findFace(faces || [], e) >= 0);
