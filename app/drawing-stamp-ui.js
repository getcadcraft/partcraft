/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-stamp-ui.js — 0.14 MW.304: the stamp an exported drawing carries (drawing-stamp.js) and Check an export.
 *
 *   mountStamp({ ctx, el, status, root, settings, drawingOf, drawingViewsNow, built, composeOpts, DV, viewWord, followStamp })
 *     → { apply(sheets, data, format), openCheck() }
 *   apply: the composed sheets with the stamp set for the writer of `format` ('pdf' = every sheet in one stamp, else one stamp per sheet),
 *          and the small printed line at the sheet's edge when the person asked for it (Settings kept in this browser).
 *   openCheck: the dialog that takes a PDF, SVG, DXF or DWG (chosen or dropped) and says whether the open part is still what it was made from.
 */
import { t, locale } from './i18n.js';
import * as ST from './drawing-stamp.js';

export function mountStamp({ ctx, el, status, root, settings, drawingOf, drawingViewsNow, built, composeOpts, DV, viewWord, followStamp }) {
  const loc = () => (locale() === 'en-XA' ? 'en' : locale());
  const revOf = () => { const d = drawingOf(), tt = d.title || {}, revs = d.revisions || []; return tt.rev || (revs.length ? String(revs[revs.length - 1].rev || '') : ''); };
  const facts = (data, sheets) => {
    const fs = followStamp(drawingOf(), data);
    return { name: ctx.part.name || '', rev: revOf(), kernel: fs.kernel, part: fs.part, views: fs.views, sheets: sheets.map((q, i) => ({ id: q.sheetId || 's' + (i + 1), name: String(i + 1), fp: ST.sheetFingerprint(q) })) };
  };

  function apply(sheets, data, format) {
    if (ctx.asm || !sheets.length) return sheets;   // an assembly drawing carries no stamp yet
    const f = facts(data, sheets), at = new Date().toISOString();
    const labels = { rev: t('draw.stamp.line_rev'), sheet: t('draw.stamp.line_sheet'), part: t('draw.stamp.line_part'), sheetfp: t('draw.stamp.line_sheetfp') };
    return sheets.map((q, i) => {
      const stamp = ST.makeStamp({ ...f, at, file: format === 'pdf' ? undefined : i });
      const out = { ...q };
      if (format !== 'pdf' || i === 0) out.stampText = ST.encode(stamp);
      if (settings.stampLine) {
        const one = ST.makeStamp({ ...f, at, file: i });
        out.texts = [...(q.texts || []), { x: 5, y: 1.6, size: 2, anchor: 'start', text: ST.line(one, { sheet: sheets.length > 1 ? (i + 1) + ' / ' + sheets.length : '', labels }) }];
      }
      return out;
    });
  }

  // ---------------------------------------------------------------- Check an export
  const stampOfBytes = async (bytes) => {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 8));
    if (/^AC10\d\d/.test(head)) {
      const { readDwg } = await import('./dwg/read.js');
      return { kind: 'DWG', stamp: ST.fromDwgModel(await readDwg(bytes)) };
    }
    const text = new TextDecoder('latin1').decode(bytes);
    const kind = text.startsWith('%PDF') ? 'PDF' : /<svg[\s>]/.test(text.slice(0, 4000)) ? 'SVG' : /\bSECTION\b/.test(text.slice(0, 4000)) ? 'DXF' : null;
    return { kind, stamp: kind ? ST.findInText(text) : null };
  };

  async function now() {
    await built();
    if (!ctx.regen?.mesh) return null;
    const data = await drawingViewsNow(drawingOf());
    const sheets = DV.sheetsForPdf(data, composeOpts(drawingOf()));
    return facts(data, sheets);
  }

  const when = (iso) => (iso ? new Date(iso).toLocaleString(loc(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }) : '');
  const names = (ids) => ids.map((id) => viewWord(id)).join(', ');
  const sheetNames = (list) => list.map((q) => t('draw.stamp.sheet_n', { n: q.name })).join(', ');

  /** The answer for a judged stamp: [state word, lines]. */
  function words(j, stamp, cur) {
    switch (j.state) {
      case 'none': return ['none', [t('draw.stamp.none')]];
      case 'other': return ['other', [t('draw.stamp.other', { name: j.name || t('draw.stamp.unnamed'), open: cur.name })]];
      case 'kernel': return ['kernel', [t('draw.stamp.kernel', { kernel: t('draw.stamp.kernel_' + j.kernel) })]];
      case 'part': {
        const out = [j.views.length ? t('draw.stamp.part_views', { views: names(j.views) }) : t('draw.stamp.part')];
        if (j.added.length) out.push(t('draw.stamp.added', { views: names(j.added) }));
        if (j.removed.length) out.push(t('draw.stamp.removed', { views: names(j.removed) }));
        if (j.sheets.length) out.push(t('draw.stamp.sheet_also', { sheets: sheetNames(j.sheets) }));
        return ['part', out];
      }
      case 'sheet': return ['sheet', [t('draw.stamp.sheet', { sheets: sheetNames(j.sheets) })]];
      default: return ['current', [t('draw.stamp.current'), ...(j.added.length ? [t('draw.stamp.added', { views: names(j.added) })] : [])]];
    }
  }

  function openCheck() {
    if (ctx.mode === 'sketch' || ctx.mode === 'pick') { status(t('draw.stamp.not_here')); return; }
    const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': 'pc-stamp-h', dataset: { checkExport: '' } });
    const back = document.activeElement;
    const out = el('div', { className: 'pc-note', role: 'status', 'aria-live': 'polite', dataset: { checkExportResult: '' } });
    const input = el('input', { type: 'file', accept: '.pdf,.svg,.dxf,.dwg', className: 'field-cc', dataset: { checkExportFile: '' }, 'aria-label': t('draw.stamp.choose') });
    const drop = el('div', { className: 'pc-note', style: 'border:1px dashed var(--line, #8886);padding:.6rem;margin:.4rem 0;text-align:center', dataset: { checkExportDrop: '' } }, t('draw.stamp.drop'));
    const lineOf = (k, v) => el('div', {}, el('span', { className: 'pc-note' }, k + ' '), v);

    async function check(file) {
      out.replaceChildren(el('span', { className: 'pc-note' }, t('draw.stamp.reading', { file: file.name })));
      let found;
      try {
        if (file.size > 200 * 1024 * 1024) throw new Error(t('draw.stamp.too_big'));
        found = await stampOfBytes(new Uint8Array(await file.arrayBuffer()));
      } catch (err) { out.replaceChildren(el('div', { dataset: { stampState: 'error' } }, t('draw.stamp.unreadable', { file: file.name, error: String(err.message || err) }))); return; }
      if (!found.kind) { out.replaceChildren(el('div', { dataset: { stampState: 'error' } }, t('draw.stamp.not_drawing', { file: file.name }))); return; }
      const cur = await now();
      if (!cur) { out.replaceChildren(el('div', { dataset: { stampState: 'error' } }, t('app.drawing.no_solid'))); return; }
      const j = ST.judge(found.stamp, cur);
      const [state, lines] = words(j, found.stamp, cur);
      const s = found.stamp;
      out.replaceChildren(
        el('p', { dataset: { stampState: state } }, el('strong', {}, t('draw.stamp.state_' + state)), ' ', file.name),
        ...lines.map((l) => el('p', {}, l)),
        ...(s ? [el('div', { className: 'pc-note', dataset: { stampFacts: '' } },
          lineOf(t('draw.stamp.f_part'), s.name || t('draw.stamp.unnamed')), lineOf(t('draw.stamp.f_rev'), s.rev || '-'), lineOf(t('draw.stamp.f_when'), when(s.at) || '-'),
          lineOf(t('draw.stamp.f_sheet'), Number.isInteger(s.file) ? String(s.file + 1) + ' / ' + s.sheets.length : s.sheets.length + ' / ' + s.sheets.length),
          lineOf(t('draw.stamp.f_fp'), s.fp.part.slice(0, 8) + ' / ' + s.sheets.map((q) => q.fp.slice(0, 8)).join(', ')))] : []),
        el('p', { className: 'pc-note' }, t('draw.stamp.not_signature')));
    }
    input.addEventListener('change', () => { const f = input.files?.[0]; if (f) check(f); });
    for (const ev of ['dragenter', 'dragover']) dlg.addEventListener(ev, (e) => { e.preventDefault(); drop.style.borderColor = 'var(--action, #06c)'; });
    dlg.addEventListener('dragleave', () => { drop.style.borderColor = ''; });
    dlg.addEventListener('drop', (e) => { e.preventDefault(); drop.style.borderColor = ''; const f = e.dataTransfer?.files?.[0]; if (f) check(f); });
    const close = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { checkExportClose: '' }, onclick: () => dlg.close() }, t('deleted.close'));
    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-stamp-h' }, t('draw.stamp.title'))),
      el('div', { className: 'pc-dialog-text', style: 'max-height:60vh;overflow:auto' }, el('p', { className: 'pc-note' }, t('draw.stamp.intro')), input, drop, out),
      el('div', { className: 'pc-dialog-foot' }, close));
    dlg.addEventListener('close', () => { dlg.remove(); if (back?.isConnected && back.focus) back.focus({ preventScroll: true }); });
    root.append(dlg);
    dlg.showModal();
    input.focus();
  }

  return { apply, openCheck };
}
