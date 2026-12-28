/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of MW.1695's new keys, used until lang/en.json holds them. */
/**
 * usd-up-words.js: the words of the USD up axis choice. lang/*.json is written by the translation run only, so the English
 * stands here under the key each string will have there; a key the catalogue holds wins.
 */
import { t, has } from './i18n.js';
import { upFor } from './mesh-up.js';

export const USD_UP_EN = {
  'mw1695.ask.title': 'Export USD',
  'mw1695.ask.axis': 'Up axis of this file',
  'mw1695.ask.note': 'Viewers on phones expect Y up; many desktop programs expect Z up. It turns the file, not the part, and is for this file only.',
  'mw1695.ask.export': 'Export',
  'mw1695.setting.note': 'USD: .usdz is Y up and .usda and .usdc are Z up unless Y up or Z up is chosen here.',
};

export const usdWord = (key) => (has(key) ? t(key) : USD_UP_EN[key]);

/** The save window of a USD file: which axis will be used, changeable for this save. → 'y' | 'z' | null (cancelled) */
export async function askUsdUp({ ask, el }) {
  const select = el('select', { dataset: { usdUp: '' }, 'aria-label': usdWord('mw1695.ask.axis') },
    ...['y', 'z'].map((u) => el('option', { value: u }, t('mw1142.up.opt.' + u))));
  select.value = upFor('usdz');
  const body = el('div', { dataset: { usdAsk: '' } },
    el('label', { className: 'pc-check' }, usdWord('mw1695.ask.axis') + ' ', select),
    el('p', { className: 'pc-note' }, usdWord('mw1695.ask.note')));
  const key = await ask({ title: usdWord('mw1695.ask.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['export', usdWord('mw1695.ask.export'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return key === 'export' ? select.value : null;
}
