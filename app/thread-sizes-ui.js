/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thread-sizes-ui.js — 0.14 MW.508: the "Your sizes" window of the Thread panel (thread-sizes.js keeps the list). A UI module
 * (text through el()); thread-ui.js hands in its host: { el, ask, download, status, rebuild }.
 */
import { SIZE_FORMS, SIZE_UNITS, FILE_EXT, MAX_NAME, MAX_NOTE, MAX_CLASS, NO_CLASS, getList, saveSize, removeSize, listText, readListText, clashes, mergeSizes, pitchMm } from './thread-sizes.js';
import { MAX_STARTS } from './threads.js';
import { t } from './i18n.js';

const fmt = (v) => String(+Number(v).toFixed(4));
/** The class the form's callout writes when a size has none of its own (a shaft, a bore); '' = none. */
const usualClass = (form, ext) => form === 'tr' ? (ext ? '7e' : '7H') : form === 'unc' || form === 'unf' ? (ext ? '2A' : '2B') : form === 'acme' ? '2G' : form === 'bsw' ? '' : (ext ? '6g' : '6H');   // i18n-ignore: tolerance classes
const clsText = (v) => (v === NO_CLASS ? t('thread.sizes.ui.cls_none') : v ?? '');
const number = (s) => { const x = String(s).trim().replace(/^(-?\d+),(\d+)$/, '$1.$2'); return x === '' ? NaN : Number(x); };

export async function openSizesWindow(host) {
  const { el } = host;
  const body = el('div', { className: 'pc-sizes', dataset: { threadSizes: '' } });
  let editing = -1;   // the list index being changed, or -1 for a new size
  let said = '';
  const state = { error: '' };

  const input = (key, props = {}) => el('input', { type: 'text', className: 'pc-input', autocomplete: 'off', spellcheck: false, dataset: { sizeField: key }, ...props });
  const select = (key, options, value) => { const s = el('select', { className: 'pc-input', dataset: { sizeField: key } }, ...options.map(([k, label]) => el('option', { value: k }, label))); s.value = value; return s; };
  const row = (label, node) => el('label', { className: 'pc-row' }, el('span', { className: 'pc-label' }, label), node);

  function draw() {
    const list = getList();
    const cur = editing >= 0 ? list[editing] : null;
    const f = {
      name: input('name', { maxLength: MAX_NAME, value: cur?.name ?? '' }),
      form: select('form', SIZE_FORMS.map((k) => [k, t('thread.ui.form.' + k)]), cur?.form ?? 'iso'),
      d: input('d', { inputMode: 'decimal', value: cur ? fmt(cur.d) : '' }),
      pitch: input('pitch', { inputMode: 'decimal', value: cur ? fmt(cur.pitch) : '' }),
      unit: select('unit', SIZE_UNITS.map((k) => [k, t('thread.sizes.unit.' + k)]), cur?.unit ?? 'mm'),
      starts: select('starts', Array.from({ length: MAX_STARTS }, (_, k) => [String(k + 1), String(k + 1)]), String(cur?.starts ?? 1)),
      clsExt: input('clsExt', { maxLength: MAX_CLASS + 4, value: clsText(cur?.clsExt) }),
      clsInt: input('clsInt', { maxLength: MAX_CLASS + 4, value: clsText(cur?.clsInt) }),
      note: input('note', { maxLength: MAX_NOTE, value: cur?.note ?? '' }),
    };
    const hint = (ext) => usualClass(f.form.value, ext) || t('thread.sizes.ui.cls_none');
    const setHints = () => { f.clsExt.placeholder = hint(true); f.clsInt.placeholder = hint(false); };
    setHints(); f.form.addEventListener('change', setHints);
    const err = el('p', { className: 'pc-muted', role: 'alert', dataset: { sizesError: state.error ? '1' : '0' } }, state.error);
    const submit = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc is-primary', dataset: { sizesSubmit: '' } }, t(cur ? 'thread.sizes.ui.change' : 'thread.sizes.ui.add'));
    submit.addEventListener('click', () => {
      const r = saveSize({ name: f.name.value, form: f.form.value, d: number(f.d.value), pitch: number(f.pitch.value), unit: f.unit.value, starts: +f.starts.value, clsExt: f.clsExt.value, clsInt: f.clsInt.value, note: f.note.value }, editing);
      if (r.error) { state.error = r.error; said = ''; draw(); return; }
      state.error = ''; said = t('thread.sizes.ui.saved_one', { name: r.entry.name }); editing = -1;
      draw(); host.changed?.();
    });
    const cancel = cur ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { sizesCancel: '' } }, t('thread.sizes.ui.cancel_edit')) : null;
    cancel?.addEventListener('click', () => { editing = -1; state.error = ''; draw(); });

    const rows = list.map((e, i) => {
      const edit = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { sizesEdit: e.name } }, t('thread.sizes.ui.edit'));
      edit.addEventListener('click', () => { editing = i; state.error = ''; draw(); });
      const del = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { sizesRemove: e.name } }, t('thread.sizes.ui.remove'));
      del.addEventListener('click', () => { removeSize(i); editing = -1; said = t('thread.sizes.ui.removed', { name: e.name }); state.error = ''; draw(); host.changed?.(); });
      const pitch = e.unit === 'tpi' ? t('thread.sizes.ui.row_tpi', { tpi: fmt(e.pitch), pitch: fmt(pitchMm(e)) }) : t('thread.sizes.ui.row_mm', { pitch: fmt(e.pitch) });
      const text = t('thread.sizes.ui.row', { name: e.name, form: t('thread.ui.form.' + e.form), d: fmt(e.d), pitch }) + (e.starts > 1 ? t('thread.sizes.ui.row_starts', { n: e.starts }) : '') + (e.clsExt ? t('thread.sizes.ui.row_cls_ext', { cls: clsText(e.clsExt) }) : '') + (e.clsInt ? t('thread.sizes.ui.row_cls_int', { cls: clsText(e.clsInt) }) : '') + (e.note ? ' — ' + e.note : '');
      return el('li', { dataset: { sizesItem: e.name } }, el('span', {}, text + ' '), edit, ' ', del);
    });

    const saveFile = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { sizesSave: '' } }, t('thread.sizes.ui.save_file'));
    saveFile.addEventListener('click', () => {
      if (!getList().length) { state.error = t('thread.sizes.ui.nothing_to_save'); said = ''; draw(); return; }
      host.download(listText(), (host.fileName?.() || 'thread-sizes') + FILE_EXT, 'application/json');
      state.error = ''; said = t('thread.sizes.ui.saved_file'); draw();
    });
    const pick = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { sizesFile: '' } });
    pick.addEventListener('change', async () => {
      const file = pick.files?.[0];
      if (!file) return;
      let text = '';
      try { text = await file.text(); } catch { state.error = t('thread.sizes.ui.unreadable'); draw(); return; }
      const r = readListText(text);
      if (r.error) { state.error = r.error; said = ''; draw(); return; }
      let replace = false;
      const same = clashes(r.sizes);
      if (same.length) {
        const answer = await host.ask({ title: t('thread.sizes.ui.clash_title'), text: t('thread.sizes.ui.clash_text', { n: same.length, names: same.join(', ') }),
          buttons: [['keep', t('thread.sizes.ui.keep'), 'pc-btn btn-line btn-xs-cc'], ['replace', t('thread.sizes.ui.replace'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
        replace = answer === 'replace';
      }
      const m = mergeSizes(r.sizes, replace);
      if (m.error) { state.error = m.error; said = ''; draw(); return; }
      state.error = ''; said = t('thread.sizes.ui.opened', { added: m.added, replaced: m.replaced, kept: m.kept });
      editing = -1; draw(); host.changed?.();
    });
    const openFile = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { sizesOpen: '' } }, t('thread.sizes.ui.open_file'));
    openFile.addEventListener('click', () => pick.click());

    body.replaceChildren(
      el('p', { className: 'pc-muted' }, t('thread.sizes.ui.intro')),
      list.length ? el('ul', { className: 'pc-sizes-list', dataset: { sizesList: String(list.length) } }, ...rows) : el('p', { className: 'pc-muted', dataset: { sizesEmpty: '' } }, t('thread.sizes.ui.empty')),
      row(t('thread.sizes.ui.name'), f.name), row(t('thread.ui.form'), f.form), row(t('thread.sizes.ui.d'), f.d),
      row(t('thread.sizes.ui.pitch'), el('span', {}, f.pitch, ' ', f.unit)), row(t('thread.ui.starts'), f.starts), row(t('thread.sizes.ui.cls_ext'), f.clsExt), row(t('thread.sizes.ui.cls_int'), f.clsInt),
      el('p', { className: 'pc-muted' }, t('thread.sizes.ui.cls_hint')),
      row(t('thread.sizes.ui.note'), f.note),
      el('div', {}, submit, ' ', ...(cancel ? [cancel] : [])),
      err,
      el('p', { className: 'pc-muted', dataset: { sizesSaid: said ? '1' : '0' } }, said),
      el('div', {}, saveFile, ' ', openFile, pick),
      el('p', { className: 'pc-muted' }, t('thread.sizes.ui.where')),
    );
  }
  draw();
  await host.ask({ title: t('thread.sizes.ui.title'), body, wide: true, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']] });
}
