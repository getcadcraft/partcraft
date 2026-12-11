/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-status-ui.js (MW.131): the status and stamp controls of the Title block panel (drawing-status.js has the model).
 * Every change is one commit, so one undo step.
 */
import * as S from './drawing-status.js';
import { t } from './i18n.js';

/** → { rows: for the title block's field grid, note }. h: { el, field, selectInput, textInput, check, commitDrawing, status, renderProps } */
export function statusPanel(d, h) {
  const { el, field, selectInput, textInput, check } = h;
  const now = d.status || null, set = d.statusStamp || {};
  const commitStatus = (fn) => h.commitDrawing(t('draw.maturity.undo.status'), (dd) => {
    const s = S.readStatus(fn(dd.status ? { ...dd.status } : null));
    if (s) dd.status = s; else delete dd.status;
  });
  const commitStamp = (patch) => h.commitDrawing(t('draw.maturity.undo.stamp'), (dd) => {
    const s = S.readStatusStamp({ ...(dd.statusStamp || {}), ...patch });
    if (s) dd.statusStamp = s; else delete dd.statusStamp;
  });
  const tag = (node, key) => { node.dataset.stamp = key; return node; };
  const grid = [];
  grid.push(...field(t('draw.maturity.panel.status'), tag(selectInput([['', t('draw.maturity.panel.none')], ...S.STATUS_KEYS.map((k) => [k, k === 'own' ? t('draw.maturity.panel.other') : t('draw.maturity.word.' + k)])], now?.key || '', (v) => {
    // a new status gets today's date
    commitStatus((s) => (v ? { key: v, ...(v === 'own' && s?.text ? { text: s.text } : {}), date: new Date().toISOString().slice(0, 10) } : null));
  }), 'status')));
  if (now?.key === 'own') grid.push(...field(t('draw.maturity.panel.words'), textInput(now.text || '', (v) => commitStatus((s) => ({ ...s, text: v })), { max: S.OWN_MAX, attrs: { 'data-stamp': 'words' } })));
  if (now) {
    grid.push(...field(t('draw.maturity.panel.date'), textInput(now.date || '', (v) => {
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { h.status(t('drawing.panel.date_bad')); h.renderProps(); return; }
      commitStatus((s) => ({ ...s, date: v }));
    }, { max: 10, attrs: { 'data-stamp': 'date' } })));
    grid.push(tag(check(t('draw.maturity.panel.stamp'), !!set.on, (v) => commitStamp({ on: v })), 'on'));
    if (set.on) {
      const pick = (label, key, list, value, word) => grid.push(...field(label, tag(selectInput(list.map((k) => [k, word(k)]), value, (v) => commitStamp({ [key]: v })), key)));
      pick(t('draw.maturity.panel.place'), 'place', S.STAMP_PLACES, set.place || 'across', (k) => t('draw.maturity.place.' + k));
      pick(t('draw.maturity.panel.size'), 'size', S.STAMP_SIZES, set.size || 'medium', (k) => t('draw.maturity.size.' + k));
      pick(t('draw.maturity.panel.color'), 'color', S.STAMP_COLORS, set.color || 'red', (k) => t('draw.maturity.color.' + k));
      const fields = set.fields || [];
      for (let i = 0; i < S.MAX_STAMP_FIELDS && i <= fields.length; i++) {
        grid.push(...field(t('draw.maturity.panel.field', { n: i + 1 }), tag(selectInput([['', t('draw.maturity.panel.none')], ...S.STAMP_FIELDS.filter((k) => k === fields[i] || !fields.includes(k)).map((k) => [k, S.fieldLabel(k)])], fields[i] || '', (v) => {
          const list = [...fields];
          if (v) list[i] = v; else list.splice(i, 1);
          commitStamp({ fields: list });
        }), 'field' + (i + 1))));
      }
    }
  }
  return { rows: grid, note: el('p', { className: 'pc-note' }, t('draw.maturity.panel.note')) };
}
