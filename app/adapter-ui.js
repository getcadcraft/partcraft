/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * adapter-ui.js — 0.16 MW.1627: the Properties rows and facts of the Adapter (see adapter.js).
 */
import { t } from './i18n.js';
import { ADAPTER_SHAPES, ADAPTER_SIZES, adapterShows, adapterBuild, adapterStrings } from './adapter.js';

const R = (v) => String(+Number(v).toFixed(3));

export function adapterRows(f, grid, { field, selectInput, numInput, set }) {
  adapterStrings();
  const choice = (label, prop, list, key) => grid.push(...field(label, selectInput(list.map((x) => [x, t(key + x)]), f[prop], (v) => set(t('hardware.undo.choice'), (g) => { g[prop] = v; }))));
  const num = (k) => {
    if (!adapterShows(f, k)) return;
    const count = k.endsWith('Sides');
    const opts = k === 'adTurn' ? { min: -3600, max: 3600, kind: 'angle' } : k === 'adOffX' || k === 'adOffY' ? { min: -1000000 } : count ? { min: 3 } : k.endsWith('Col') || k === 'height' || k === 'adARad' || k === 'adBRad' ? { min: 0 } : { min: 0.000001 };
    grid.push(...field(t('hardware.label.adapter.' + k.toLowerCase()), numInput(f[k], (v) => set(t('hardware.undo.size'), (g) => { g[k] = count ? Math.round(v) : v; }), { ...opts, key: f.id + '.' + k })));
  };
  choice(t('hardware.ui.adapter.sizes'), 'adSizes', ADAPTER_SIZES, 'hardware.ui.adapter.sizes.');
  for (const e of ['A', 'B']) {
    choice(t('hardware.ui.adapter.' + e.toLowerCase()), 'ad' + e, ADAPTER_SHAPES, 'hardware.ui.adapter.shape.');
    for (const k of ['Dia', 'Len', 'Wid', 'Rad', 'Sides', 'Col']) num(`ad${e}${k}`);
  }
  for (const k of ['height', 'wall', 'adOffX', 'adOffY', 'adTurn']) num(k);
}

export function adapterNotes(f, el, resolution) {
  adapterStrings();
  const made = adapterBuild(f, resolution || 64);
  if (made.problem) return [];   // the feature's own error says why
  const F = made.facts;
  const end = (e) => (e.shape === 'circle' ? t('hardware.ui.facts.adapter_circle', { d: R(e.dia) })
    : e.shape === 'polygon' ? t('hardware.ui.facts.adapter_polygon', { n: e.sides, d: R(e.dia) })
      : e.shape === 'rounded' ? t('hardware.ui.facts.adapter_rounded', { x: R(e.len), y: R(e.wid), r: R(e.rad) }) : t('hardware.ui.facts.adapter_rect', { x: R(e.len), y: R(e.wid) }));
  const thin = (Math.floor(F.thinnest * 1000 + 0.001) / 1000);
  return [
    el('p', { className: 'pc-note', dataset: { adapterA: JSON.stringify(F.a), adapterB: JSON.stringify(F.b), adapterThin: String(F.thinnest), adapterVolume: String(F.volume), adapterLean: String(F.lean) } },
      t('hardware.ui.facts.adapter', { a: end(F.a), b: end(F.b), thin: R(thin), v: (+F.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 3 }), lean: String(+F.lean.toFixed(1)) })),
    el('p', { className: 'pc-note' }, t('hardware.ui.facts.adapter_note')),
  ];
}
