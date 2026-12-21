/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-template-ui.js (0.15 MW.663): the "Drawing templates" block of the Drawing panel: save, apply, start a new drawing
 * from one, the template file, and the drawing's own border read from an SVG, DWG or DXF. The records are drawing-template.js's.
 * mountTemplates(h) is called once by drawing-export-ui.js with what it already has.
 */
import { t } from './i18n.js';
import * as TP from './drawing-template.js';
import { MAX_BYTES } from './sketch-svg.js';
import { loadWords } from './drawing-lang.js';
import { mountBorderEdit } from './drawing-border-edit-ui.js';   // MW.1078

export function mountTemplates({ ctx, el, btn, status, ask, download, drawingOf, commitDrawing, renderProps }) {
  let user = null, picked = '', typed = '', report = null;   // what the last border read said, shown in the panel
  const BE = mountBorderEdit({ ctx, btn, status, drawingOf, commitDrawing, renderProps });   // MW.1078: Edit border…
  const list = () => (user ||= TP.loadUser());
  const keep = (l) => { user = l; return TP.saveUser(l); };
  const danger = 'pc-btn btn-line btn-danger btn-xs-cc';
  const plain = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']];
  const sure = async (title, text, word, cls = 'pc-btn btn-plot btn-xs-cc is-primary') => (await ask({ title, text, buttons: [...plain, ['go', word, cls]] })) === 'go';

  const pickFile = (accept) => new Promise((done) => {
    const inp = el('input', { type: 'file', accept });
    inp.addEventListener('change', () => done(inp.files?.[0] || null)); inp.click();
  });

  async function save() {
    const name = TP.cleanName(typed);
    if (!name) { status(t('draw.template.need_name'), true); return; }
    const old = list().find((q) => q.name === name);
    if (old && !(await sure(t('draw.template.replace_title'), t('draw.template.replace_text', { name }), t('draw.template.replace')))) return;
    if (!old && list().length >= TP.MAX_TEMPLATES) { status(t('draw.template.full', { n: TP.MAX_TEMPLATES }), true); return; }
    const tpl = TP.fromDrawing(drawingOf(), name);
    if (!tpl) { status(t('draw.template.err.file'), true); return; }
    const kept = keep(old ? list().map((q) => (q.name === name ? tpl : q)) : [...list(), tpl]);
    picked = name; typed = '';
    status(t(kept ? 'draw.template.saved' : 'draw.template.not_kept', { name }), true);
    renderProps();
  }

  async function use(tpl, fresh) {
    if (fresh && TP.hasWork(drawingOf()) && !(await sure(t('draw.template.new_title'), t('draw.template.new_text', { name: tpl.name }), t('draw.template.new_go')))) return;
    if (tpl.settings.language) await loadWords(tpl.settings.language);
    commitDrawing(t(fresh ? 'draw.template.undo_new' : 'draw.template.undo_apply', { name: tpl.name }), (d) => (fresh ? TP.newFromTemplate(d, tpl) : TP.applyTemplate(d, tpl)), { refetch: true, asIs: true });
    if (fresh && ctx.drawingState) Object.assign(ctx.drawingState, { sheetId: 's1', sel: null, view: null, tool: null });
    status(t(fresh ? 'draw.template.started' : 'draw.template.applied', { name: tpl.name }), true);
  }

  async function remove(tpl) {
    if (!(await sure(t('draw.template.delete_title'), t('draw.template.delete_text', { name: tpl.name }), t('app.btn.delete'), danger))) return;
    keep(list().filter((q) => q.name !== tpl.name)); picked = '';
    status(t('draw.template.deleted', { name: tpl.name }), true);
    renderProps();
  }

  async function readFile() {
    const f = await pickFile(TP.FILE_EXT + ',.json,.dwg,.dxf,application/json'); if (!f) return;
    if (/\.(dwg|dxf)$/i.test(f.name)) {   // a drawing: its border and title block, ready to be saved as a template
      if (await takeBorder(f)) { typed = TP.cleanName(f.name.replace(/\.[^.]+$/, '')); renderProps(); }
      return;
    }
    let inc; try { inc = TP.readFileText(await f.text()); } catch (e) { status(e.message, true); return; }
    const clash = inc.filter((q) => list().some((u) => u.name === q.name && JSON.stringify(u) !== JSON.stringify(q)));
    const replace = !!clash.length && (await sure(t('draw.template.replace_title'), t('draw.template.replace_text', { name: clash.map((q) => q.name).slice(0, 5).join(', ') }), t('draw.template.replace')));
    const out = [...list()];
    let n = 0;
    for (const q of inc) {
      const i = out.findIndex((u) => u.name === q.name);
      if (i < 0) { if (out.length < TP.MAX_TEMPLATES) { out.push(q); n++; } } else if (replace && clash.includes(q)) { out[i] = q; n++; }
    }
    const kept = keep(out); picked = inc[0].name;
    status(kept ? t('draw.template.read', { n }) : t('draw.template.not_kept', { name: inc[0].name }), true);
    renderProps();
  }

  /** A DWG or DXF file as the drawing model its readers give; Error with a reason. */
  async function cadModel(f) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.dxf$/i.test(f.name)) {
      const DS = await import('./dxf-sketch.js');
      try { return DS.dxfModelOf(bytes).model; } catch (e) { throw new Error(t(e.code === 'dxf.sk.binary_cut' ? e.code : 'ccd3.err.not_dxf')); }
    }
    if (!/^AC\d{4}$/.test(new TextDecoder().decode(bytes.subarray(0, 6)))) throw new Error(t('ccd3.err.not_dwg'));
    const model = await (await import('./dwg/read-async.js')).readDwgAsync(bytes);
    if (!model.blocks?.length) throw new Error(t('ccd3.err.unreadable', { why: model.report?.notes?.[0] || '' }));
    return model;
  }

  function cadNotes(r, fileName) {
    const notes = [t('draw.border.read', { name: fileName })];
    const ratio = (v) => +v.toPrecision(4);
    notes.push(r.scale === 1 ? t('draw.border.scale_real') : t('draw.border.scale_fitted', { scale: r.scale < 1 ? '1:' + ratio(1 / r.scale) : ratio(r.scale) + ':1' }));
    if (r.centred) notes.push(t('draw.border.centred'));
    if (r.unitless) notes.push(t('draw.border.unitless'));
    if (r.layout) notes.push(t('draw.border.from_layout', { name: r.layout }));
    const out = ['hatch', 'picture', 'dimension', 'fill', 'viewport', 'hidden', 'tilted', 'words'].filter((key) => r.left[key]).map((key) => t('draw.border.kind.' + key, { n: r.left[key] }));
    for (const [type, n] of Object.entries(r.left.other)) out.push(t('draw.border.kind.other', { type, n }));
    if (out.length) notes.push(t('draw.border.left_out', { list: out.join(', ') }));
    if (r.left.fonts.length) notes.push(t('draw.border.left_fonts', { list: r.left.fonts.slice(0, 4).join(', ') }));
    return notes.join(' ');
  }

  /** The drawing's own border from an SVG, DWG or DXF file → true when it was taken. */
  async function takeBorder(f) {
    const sheet = ctx.drawingState?.sheet; if (!sheet) return false;
    report = null;
    let r, words;
    try {
      if (f.size > MAX_BYTES) throw new Error(t('draw.border.err.big_file', { max: MAX_BYTES / 1048576 }));
      if (/\.(dwg|dxf)$/i.test(f.name)) {
        status(t('draw.border.reading', { name: f.name }), true);
        r = TP.borderFromModel(await cadModel(f), sheet.w, sheet.h, f.name);
        words = cadNotes(r, f.name);
      } else {
        r = TP.borderFromSvg(await f.text(), sheet.w, sheet.h, f.name);
        const notes = [t('draw.border.read', { name: f.name })];
        if (r.left.pictures) notes.push(t('draw.border.left_pictures', { n: r.left.pictures }));
        if (r.left.words) notes.push(t('draw.border.left_words', { n: r.left.words }));
        if (r.left.fonts.length) notes.push(t('draw.border.left_fonts', { list: r.left.fonts.slice(0, 4).join(', ') }));
        words = notes.join(' ');
      }
    } catch (e) { report = e.message; status(e.message, true); renderProps(); return false; }
    report = words;
    commitDrawing(t('draw.border.undo'), (d) => { d.border = r.border; });
    status(words, true);
    renderProps();
    return true;
  }

  async function pickBorder() {
    const f = await pickFile('.svg,.dwg,.dxf,image/svg+xml'); if (f) await takeBorder(f);
  }

  function removeBorder() {
    BE.leave(true);
    report = null;
    commitDrawing(t('draw.border.undo_remove'), (d) => { delete d.border; });
    ctx.sheetView?.svg.focus({ preventScroll: true });   // this button is gone: keys (Undo) go to the sheet, not to whatever box took its place
  }

  function panel(d) {
    const l = list();
    if (!l.some((q) => q.name === picked)) picked = l[0]?.name || '';
    const now = () => list().find((q) => q.name === picked);
    const sel = el('select', { className: 'pc-input', 'aria-label': t('draw.template.pick'), dataset: { templatePick: '1' } }, ...l.map((q) => el('option', { value: q.name }, q.name)));
    sel.value = picked;
    sel.addEventListener('change', () => { picked = sel.value; renderProps(); });
    const name = el('input', { className: 'pc-input grow', type: 'text', maxLength: TP.MAX_NAME, placeholder: t('draw.template.name'), 'aria-label': t('draw.template.name'), dataset: { templateName: '1' } });
    name.value = typed;
    name.addEventListener('input', () => { typed = name.value; });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    const b = d.border, sheet = ctx.drawingState?.sheet;
    const act = (key, fn, cls, data) => btn(t(key), fn, cls || 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: data });
    return el('div', { className: 'pc-block', dataset: { templatePanel: '1' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.template.title')),
      ...(l.length ? [sel, el('div', { className: 'pc-actions' },
        act('draw.template.apply', () => now() && use(now(), false), null, { templateApply: '1' }),
        act('draw.template.new', () => now() && use(now(), true), null, { templateNew: '1' }),
        act('draw.template.save_file', () => { const q = now(); if (q) download(TP.toFileText([q]), (q.name.replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'template') + TP.FILE_EXT, 'application/json'); }, null, { templateFile: '1' }),
        act('app.btn.delete', () => now() && remove(now()), danger + ' pc-btn-sm', { templateDelete: '1' }))] : [el('p', { className: 'pc-note' }, t('draw.template.empty'))]),
      el('div', { className: 'pc-actions' }, name, act('draw.template.save', () => save(), null, { templateSave: '1' })),
      el('div', { className: 'pc-actions' }, act('draw.template.read_file', () => readFile(), null, { templateRead: '1' })),
      el('p', { className: 'pc-note' }, t('draw.template.note')),
      el('p', { className: 'pc-props-sub' }, t('draw.border.title')),
      el('p', { className: 'pc-note', dataset: { borderState: b ? (sheet?.ownBorder || 'drawn') : 'none' } }, b ? t(sheet?.ownBorder === 'shape' ? 'draw.border.other_shape' : 'draw.border.using', { name: b.name || 'SVG', w: +b.w.toFixed(1), h: +b.h.toFixed(1) }) : t('draw.border.none')),
      el('div', { className: 'pc-actions' },
        act('draw.border.from_svg', () => pickBorder(), null, { borderRead: '1' }),
        ...(b ? [act('draw.border.remove', () => removeBorder(), null, { borderRemove: '1' })] : []),
        ...(b && BE.button() ? [BE.button()] : [])),
      ...(BE.block() ? [BE.block()] : []),
      ...(report ? [el('p', { className: 'pc-note', dataset: { borderReport: '1' } }, report)] : []),
      el('p', { className: 'pc-note' }, t('draw.border.fields', { list: '{title} {drawn_by} {date} {scale} {sheet} {material} {number} {revision} {company}' })));
  }

  return { panel };
}
