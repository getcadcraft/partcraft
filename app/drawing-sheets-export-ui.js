/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-sheets-export-ui.js (0.15 MW.654): the dialog that asks which sheets of a drawing to export, as what, and for PNG
 * at which resolution. The writing is drawing-export-ui.js exportDrawing.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { sheetLabel } from './drawing-papers.js';
import { PNG_DPI, pngSize } from './drawing-png.js';

const FORMATS = ['png', 'pdf', 'svg', 'dxf', 'dwg'];
const last = { format: 'png', dpi: 150 };   // kept while the page is open

/** sheets: the composed sheets. → { ids, format, dpi } or null. */
export async function askSheets({ ask, sheets }) {
  const ticks = sheets.map((q, i) => {
    const box = el('input', { type: 'checkbox', checked: true, dataset: { exportSheet: String(i + 1) } });
    box.value = q.sheetId;
    return { box, q, row: el('label', { className: 'pc-check' }, box, t('draw.export.sheet_row', { n: i + 1, size: sheetLabel(q.paper) })) };
  });
  const sel = (name, opts, value) => el('select', { className: 'pc-select', dataset: { [name]: '1' } }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
  const format = sel('exportFormat', FORMATS.map((f) => [f, f.toUpperCase()]), last.format);
  const dpi = sel('exportDpi', PNG_DPI.map((d) => [String(d), t('draw.export.dpi_of', { n: d })]), String(last.dpi));
  const dpiRow = el('label', { className: 'pc-field' }, el('span', {}, t('draw.export.dpi')), dpi);
  const info = el('p', { className: 'pc-note', role: 'status', dataset: { exportInfo: '1' } });
  const refresh = () => {
    const chosen = ticks.filter((x) => x.box.checked);
    dpiRow.hidden = format.value !== 'png';
    let words = '';
    if (!chosen.length) words = t('draw.export.none');
    else if (format.value === 'png') {
      words = chosen.map((x) => {
        const s = pngSize(x.q.w, x.q.h, Number(dpi.value));
        return t(s.capped ? 'draw.export.pixels_capped' : 'draw.export.pixels', { n: ticks.indexOf(x) + 1, w: s.w, h: s.h, dpi: s.dpi });
      }).join(' ') + (chosen.length > 1 ? ' ' + t('draw.export.zipped') : '');
    } else if (format.value !== 'pdf' && chosen.length > 1) words = t('draw.export.zipped');
    info.textContent = words;
    const save = info.closest('dialog')?.querySelector('button[data-key="save"]');
    if (save) save.disabled = !chosen.length;
  };
  const body = el('div', { className: 'pc-form', dataset: { exportSheets: String(sheets.length) } },
    ...ticks.map((x) => x.row),
    el('label', { className: 'pc-field' }, el('span', {}, t('draw.export.format')), format),
    dpiRow, info);
  body.addEventListener('change', refresh);
  refresh();
  const key = await ask({ title: t('draw.export.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('draw.export.do'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  const ids = ticks.filter((x) => x.box.checked).map((x) => x.q.sheetId);
  if (key !== 'save' || !ids.length) return null;
  Object.assign(last, { format: format.value, dpi: Number(dpi.value) });
  return { ids, ...last };
}
