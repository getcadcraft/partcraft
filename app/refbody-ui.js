/* SPDX-License-Identifier: Apache-2.0 */
/**
 * refbody-ui.js — 0.14 MW.248: the question an export asks when reference bodies would be left out (bodies.js exportBodies decides which
 * those are). A part without any asks nothing, so its exports are as before.
 *   askReference({ ask, el }, n) → null (cancelled) | { includeReference }     n = reference bodies this export leaves out
 *   referenceNote(out) → the line an export adds to its status: how many were left out, or that this kernel could not keep them apart
 */
import { t } from './i18n.js';

export async function askReference({ ask, el }, n) {
  if (!n) return { includeReference: false };
  const box = el('input', { type: 'checkbox', dataset: { refInclude: '1' } });
  const body = el('div', { dataset: { refAsk: String(n) } },
    el('p', {}, t('refbody.ask.left', { n })),
    el('label', { className: 'pc-check' }, box, t('refbody.ask.include')));
  const key = await ask({ title: t('refbody.ask.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['export', t('refbody.ask.export'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return key === 'export' ? { includeReference: box.checked } : null;
}

export const referenceNote = (out) => (out.reference ? t('refbody.left_out', { n: out.reference }) : out.unsplit ? t('refbody.unsplit') : '');
