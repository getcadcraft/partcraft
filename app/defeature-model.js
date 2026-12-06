/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * defeature-model.js — 0.13 MW.14: the Defeature feature's data (DOM-free).
 *   defeature { faces: [FaceRef], find: bool, limit: mm, holes, bosses, fillets, chamfers: bool }
 *   faces = faces to remove (picked in the view, { name, at } as Shell keeps them); find = also remove every hole, boss / pocket,
 *   fillet and chamfer no larger than `limit` (each kind switched on or off). Built by the mesh kernel (defeature-mesh.js).
 */
import { t } from './i18n.js';

export const DEFEATURE_LABELS = { get defeature() { return t('model.feature.defeature'); } };
export const DEFEATURE_BASE = { defeature: 'Defeature' };
export const DEFEATURE_ICONS = { defeature: 'eraser' };
export const DEFEATURE_DEFAULTS = { defeature: () => ({ faces: [], find: true, limit: 5, holes: true, bosses: true, fillets: true, chamfers: true }) };
export const DEFEATURE_KINDS = ['holes', 'bosses', 'fillets', 'chamfers'];
export const usesDefeature = (part) => part.features.some((f) => f.type === 'defeature');
