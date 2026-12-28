/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pmi-out-ui.js — MW.1365: the words around part-pmi-out.js: the Export STEP box with its tick, and the result line after an export.
 *   askData({ ask, el }, schema) → true (write them) | false (the file without them) | null (cancelled)
 *   dataSaid(part, got) → the line said after the file is written
 */
import { t } from './i18n.js';
import * as G from './gdt.js';
import { facePref } from './step-face-names.js';

/** MW.1378: the two ticks Name the faces and Save the list of names, kept as the person leaves them. */
export function faceTicks(el) {
  const have = facePref.get();
  const names = el('input', { type: 'checkbox', checked: have.names, dataset: { stepFaceNames: '' } });
  const list = el('input', { type: 'checkbox', checked: have.list, disabled: !have.names, dataset: { stepFaceList: '' } });
  names.addEventListener('change', () => { facePref.set({ names: names.checked }); list.disabled = !names.checked; });
  list.addEventListener('change', () => facePref.set({ list: list.checked }));
  return [el('label', { className: 'pc-check' }, names, ' ' + t('mw1378.tick')), el('label', { className: 'pc-check' }, list, ' ' + t('mw1378.tick.list'))];
}

export async function askData({ ask, el }, schema) {
  const can = schema === 'AP242';
  const box = el('input', { type: 'checkbox', checked: can, disabled: !can, dataset: { stepPmi: '' } });
  const body = el('div', { dataset: { stepPmiBox: '' } },
    el('label', { className: 'pc-check' }, box, ' ' + t('mw1365.ask.tick')),
    el('p', { className: 'pc-note' }, t(can ? 'mw1365.ask.note' : 'mw1365.ask.needs242')),
    ...faceTicks(el));
  const key = await ask({ title: t('mw1365.ask.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('mw1365.ask.go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return key === 'save' ? can && box.checked : null;
}

function nameOf(a) {
  if (!a) return '';
  if (a.kind === 'datum') return t('mw1365.kind.datum', { letter: a.letter });
  if (a.kind === 'fcf') return t('mw1365.kind.fcf', { name: G.CHARACTERISTICS[a.char]?.label || a.char });
  if (a.kind === 'size') return t('mw1365.kind.size', { text: a.text });
  if (a.kind === 'ord') return t('mw1365.kind.ord');
  return t('mw1365.kind.dim', { text: t('annot.dim.' + a.mode) + (a.val === undefined ? '' : ' ' + Number(a.val.toFixed(3))) });
}

export function dataSaid(part, got) {
  if (got.why) return ' ' + t('mw1365.why.failed');
  const by = new Map((part.annotations || []).map((a) => [a.id, a]));
  const c = got.counts;
  let line = ' ' + t('mw1365.done', { datums: c.datums, tolerances: c.tolerances, dimensions: c.dimensions });
  if (got.leftOut.length) line += ' ' + t('mw1365.left', { n: got.leftOut.length, list: got.leftOut.map((x) => t('mw1365.item', { what: nameOf(by.get(x.id)), why: t('mw1365.why.' + x.why, { letter: x.letter || '' }) })).join('; ') });
  return line;
}
