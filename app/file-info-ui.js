/* SPDX-License-Identifier: Apache-2.0 */
/** file-info-ui.js — 0.16 MW.1490: the Description box and the Created line in the properties of a part and of an assembly. */
import { t } from './i18n.js';
import { cleanDescription, DESCRIPTION_MAX } from './file-info.js';

/** → [label, control, label, control] for a property grid. `set(words)` puts them on the object inside an undo step. */
export function fileInfoRows({ el, field, doc, set }) {
  const box = el('textarea', { className: 'pc-input', id: 'pc-file-desc', rows: 3, maxLength: DESCRIPTION_MAX, dataset: { fileDescription: '' } });
  box.value = doc.description || '';   // a textarea has no value attribute
  box.addEventListener('change', () => { const words = cleanDescription(box.value); if (words !== (doc.description || '')) set(words); });
  const made = doc.created ? new Date(doc.created).toLocaleString(document.documentElement.lang || undefined) : t('mw1490.created.none');
  const created = el('span', { id: 'pc-file-created', dataset: { fileCreated: doc.created || '' } }, made);
  return [...field(t('mw1490.description'), box), ...field(t('mw1490.created'), created)];
}

export function setDescription(doc, words) { if (words) doc.description = words; else delete doc.description; }
