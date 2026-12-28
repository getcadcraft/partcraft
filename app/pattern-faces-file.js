/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-faces-file.js — 0.16 MW.1329: the fields of a pattern that repeats picked faces, as the part file reads them. Kept apart from
 * pattern-faces.js so that part.js does not import brep.js through it (the exact kernel's worker refuses a circle of imports).
 */
import { t } from './i18n.js';

export const FACES_MAX = 200;
export const hasFaces = (f) => (f.type === 'lpattern' || f.type === 'cpattern' || f.type === 'mirror') && Array.isArray(f.faces);
export const usesPatternFaces = (part) => part.features.some((f) => f.type !== 'mirror' && hasFaces(f));
export const usesMirrorFaces = (part) => part.features.some((f) => f.type === 'mirror' && hasFaces(f));   // 0.16 MW.1582

/** part.js readPart. Damaged values are refused in words. */
export function readPatternFaces(f, g) {
  if (f.faces === undefined) return;
  const ok = Array.isArray(f.faces) && f.faces.length <= FACES_MAX && f.faces.every((r) => r && typeof r.name === 'string' && r.name.length <= 500
    && (r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((v) => Number.isFinite(v)))));
  if (!ok) throw new Error(t('pattern.faces.err.file', { name: g.name }));
  g.faces = f.faces.map((r) => ({ name: r.name, ...(r.at ? { at: [...r.at] } : {}), ...(typeof r.line === 'string' ? { line: r.line } : {}) }));
  if (f.whole === false) g.whole = false; else delete g.whole;
}
