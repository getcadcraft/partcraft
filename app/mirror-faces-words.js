/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1582 (Mirror picked faces), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const MIRROR_FACES_WORDS = {
  'mirror.faces.label': 'Mirror of picked faces',
  'mirror.faces.of': 'Mirror',
  'mirror.faces.of_features': 'Features',
  'mirror.faces.of_body': 'Body',
  'mirror.faces.of_faces': 'Faces',
  'mirror.faces.undo.what': 'What to mirror',
  'mirror.faces.pick_start': '{name}: click a face of the hole, pocket, boss or rib to mirror. Click it again to drop it.',
  'mirror.faces.plane_pick': 'Pick the plane',
  'mirror.faces.plane_picking': 'Picking the plane',
  'mirror.faces.plane_now': '{name}: click a flat face or a reference plane to mirror across.',
  'mirror.faces.plane_flat': 'Click a flat face for the mirror plane.',
  'mirror.faces.result': '{n} faces mirrored.',
  'mirror.faces.exact_note': 'A mirror of picked faces is built by the mesh kernel, so with Exact Solids on the body has facets from this step on.',
  'mirror.faces.preview_note': 'Preview: green is added, red is cut away.',
  'mirror.faces.ok': 'OK',
  'mirror.faces.err.none': 'Pick the faces to mirror',
  'mirror.faces.err.refused': 'These faces cannot be mirrored: {why}',
  'mirror.faces.err.apart': 'The picked faces must be joined to each other',
  'mirror.faces.err.miss': 'The mirrored shape misses the body. Nothing was changed.',
  'mirror.faces.err.partly': 'The mirrored shape lands only partly on the body. Nothing was changed.',
  'mirror.faces.err.foot': 'The mirrored shape does not meet the faces of the body as the original does. Nothing was changed.',
  'mirror.faces.err.overlap': 'The plane passes through the picked shape, so the copy would lie over the original. Choose another plane.',
};

/** The string in the page's language, else the English above. */
export const mirrorWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(MIRROR_FACES_WORDS[key], vars));
