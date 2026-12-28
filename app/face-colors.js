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
 *
 * 0.16 MW.1273: a color on a history step (top level `featureColors` = { <step id>: '#rrggbb' }, no file version). It colors the
 * faces the step makes, found by their names, so it follows the step when it is edited. THE ONE RULE, for every kernel: the steps
 * named in a face are read in order (the step that made it, then each pattern, mirror or shell that copied it) and the first one
 * that has a color gives it: copies keep their source's color, and a pattern's own color shows only where the source has none.
 * A color on a single face lies over it.
 *
 *   cleanFeatureColors(raw, ids?) → { id: color }       the only way it gets in from a file (ids: the part's step ids, when known)
 *   stepColorOf(byStep, faceName) → color | null        by the rule above
 *   withStepColor(byStep, id, color | null) → a new map
 */

export const LIMIT = 2000;
const HEX = /^#[0-9a-f]{6}$/i;

/** Common filament colors: [key of its name, color]. */
export const SWATCHES = [['white', '#f2f2f0'], ['black', '#1b1b1d'], ['grey', '#8b8f94'], ['silver', '#bfc3c7'], ['red', '#c62828'], ['orange', '#ef6c00'], ['yellow', '#f9d423'], ['green', '#2e7d32'], ['blue', '#1565c0'], ['purple', '#6a3d9a'], ['pink', '#e875a4'], ['brown', '#795548']];

function findFace(faces, ref) {
  let best = -1, bd = Infinity;
  faces.forEach((f, i) => {
    if (f.name !== ref.name) return;
    // was_at (0.16 MW.1625): where a face was before a wrap moved it, so a color picked then still finds it
    const far = (p) => Math.hypot(p[0] - ref.at[0], p[1] - ref.at[1], p[2] - ref.at[2]);
    const d = ref.at && f.at ? Math.min(far(f.at), f.was_at ? far(f.was_at) : Infinity) : 0;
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

const STEP_ID = /^f\d{1,16}$/;
export function cleanFeatureColors(raw, ids) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, color] of Object.entries(raw).slice(0, LIMIT)) {
    if (STEP_ID.test(id) && typeof color === 'string' && HEX.test(color) && (!ids || ids.has(id))) out[id] = color.toLowerCase();
  }
  return out;
}

export function withStepColor(byStep, id, color) {
  const out = { ...(byStep || {}) };
  if (HEX.test(color || '') && STEP_ID.test(id || '')) out[id] = color.toLowerCase(); else delete out[id];
  return out;
}

/** The steps in a face's name, the maker first (part.js nameFeatures; kept here so this file imports nothing). */
export function stepColorOf(byStep, name) {
  if (!byStep) return null;
  const s = String(name || ''), maker = /^(f\d+)\./.exec(s);
  if (maker && byStep[maker[1]]) return byStep[maker[1]];
  for (const m of s.matchAll(/[@~](f\d+)/g)) if (byStep[m[1]]) return byStep[m[1]];
  return null;
}

export function triangleColors(list, faces, mesh, byStep) {
  const steps = byStep && Object.keys(byStep).length ? byStep : null;
  if ((!list?.length && !steps) || !mesh) return null;
  const { of } = matchFaces(list, faces || []);
  if (steps) (faces || []).forEach((f, i) => { if (!of[i]) of[i] = stepColorOf(steps, f.name); });
  let any = false, out;
  if (faces?.length && mesh.triFace) out = Array.from(mesh.triFace, (f) => { const c = of[f] || null; if (c) any = true; return c; });
  // a mesh with no named faces: the step each triangle is shown as
  else if (steps && mesh.triFeature && mesh.featIds) out = Array.from(mesh.triFeature, (k) => { const c = steps[mesh.featIds[k]] || null; if (c) any = true; return c; });
  return any ? out : null;
}

/**
 * MW.1484: the colors an imported part's triangles carry (mesh.styles + mesh.triStyle, from a STEP file) as a copy in an assembly
 * shows them: every colored triangle, or, on a copy with a color of its own, only those that differ from the part's color `base`.
 * → [color | null] per triangle, or null when none shows.
 */
export function importedColors(mesh, base, copyColored) {
  if (!mesh?.triStyle || !mesh.styles?.length) return null;
  let any = false;
  const out = Array.from(mesh.triStyle, (k) => {
    const c = mesh.styles[k]?.colour?.toLowerCase() || null;
    if (!c || (copyColored && c === base)) return null;
    any = true;
    return c;
  });
  return any ? out : null;
}

export const dropMissing = (list, faces) => (list || []).filter((e) => findFace(faces || [], e) >= 0);
