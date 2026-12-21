/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * heal-model.js — 0.16 MW.1086: the Heal step's data (DOM-free).
 *   heal { body, loose, sliver, flip, close }  (+ report, written by the build: what was done)
 *   body    the body's id as Check geometry names it ('_' = the whole solid); loose: share of the volume under which a free piece goes
 *   (0 keeps every piece); sliver: smallest feature in mm; flip, close: booleans; join: joining distance in mm (null/absent = Automatic). Built by the mesh kernel (heal-mesh.js).
 */
import { t } from './i18n.js';

export const HEAL_LABELS = { get heal() { return t('model.feature.heal'); } };
export const HEAL_BASE = { heal: 'Heal' };
export const HEAL_DEFAULTS = { heal: () => ({ body: '_', loose: 0.001, sliver: 0.01, flip: true, close: true, join: null }) };
export const usesHeal = (part) => part.features.some((f) => f.type === 'heal');

/** The step's values from a part file (untrusted): a clean copy or throws through need(). */
export function readHeal(f, g, need, num) {
  need(typeof f.body === 'string' && f.body.length > 0 && f.body.length <= 200, 'model.file.bad.a_body');
  need(num(f.loose, 0, 0.5), 'model.file.bad.the_size');
  need(num(f.sliver, 1e-9, 1e5), 'model.file.bad.the_size');
  if (f.join !== undefined && f.join !== null) need(num(f.join, 1e-9, 1e5), 'model.file.bad.the_size');   // 0.16 MW.1141
  Object.assign(g, { body: f.body, loose: f.loose, sliver: f.sliver, flip: f.flip !== false, close: f.close !== false, join: f.join === undefined ? null : f.join });
  if (f.report && typeof f.report === 'object') {
    const r = {};
    for (const k of ['looseRemoved', 'looseVolume', 'flipped', 'slivers', 'welded', 'holesFilled', 'holesLeft', 'crossingBefore', 'crossingAfter', 'volumeBefore', 'volumeAfter', 'removedShare', 'joined', 'joinDist']) if (Number.isFinite(f.report[k])) r[k] = f.report[k];
    g.report = r;
  }
}
