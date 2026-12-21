/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-forms-own-ui.js — 0.16: the "Your forms" window of the Formed shape panel (sheet-forms-own.js keeps the list), and Save as a form.
 * A UI module (text through el()); sheet-ui.js hands in its host: { el, ask, download, status, changed }.
 */
import { FILE_EXT, getList, saveForm, removeForm, listText, readListText, clashes, mergeForms, MAX_NAME } from './sheet-forms-own.js';
import { t } from './i18n.js';

const fmt = (v) => String(+Number(v).toFixed(4));

/** Ask for a name and keep the shape's outline, depth and lean as a form → words said (or ''). */
export async function saveAsForm(host, data) {
  const { el } = host;
  const input = el('input', { type: 'text', className: 'pc-input', maxLength: MAX_NAME, autocomplete: 'off', spellcheck: false, dataset: { formName: '' } });
  const err = el('p', { className: 'pc-muted', role: 'alert', dataset: { formError: '' } }, '');
  for (;;) {
    const answer = await host.ask({ title: t('sheet.form.own.save'), body: el('div', {}, el('label', { className: 'pc-row' }, el('span', { className: 'pc-label' }, t('sheet.form.own.save_prompt')), input), err),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('sheet.form.own.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (answer !== 'save') return '';
    const r = saveForm({ ...data, name: input.value, note: '' });
    if (r.error) { err.textContent = r.error; continue; }
    host.changed?.();
    return t('sheet.form.own.saved', { name: r.entry.name });
  }
}

export async function openFormsWindow(host) {
  const { el } = host;
  const body = el('div', { className: 'pc-sizes', dataset: { sheetForms: '' } });
  let said = '', error = '';
  function draw() {
    const list = getList();
    const rows = list.map((e, i) => {
      const del = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { formsRemove: e.name } }, t('sheet.forms.ui.remove'));
      del.addEventListener('click', () => { removeForm(i); said = t('sheet.forms.ui.removed', { name: e.name }); error = ''; draw(); host.changed?.(); });
      return el('li', { dataset: { formsItem: e.name } }, el('span', {}, t('sheet.forms.ui.row', { name: e.name, n: e.loops[0].length, depth: fmt(e.depth), lean: fmt(e.lean) }) + (e.open ? t('sheet.forms.ui.row_open') : '') + ' '), del);
    });
    const saveFile = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { formsSave: '' } }, t('sheet.forms.ui.save_file'));
    saveFile.addEventListener('click', () => {
      if (!getList().length) { error = t('sheet.forms.ui.nothing_to_save'); said = ''; draw(); return; }
      host.download(listText(), 'sheet-forms' + FILE_EXT, 'application/json');
      error = ''; said = t('sheet.forms.ui.saved_file'); draw();
    });
    const pick = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { formsFile: '' } });
    pick.addEventListener('change', async () => {
      const file = pick.files?.[0];
      if (!file) return;
      let text = '';
      try { text = await file.text(); } catch { error = t('sheet.forms.ui.unreadable'); draw(); return; }
      const r = readListText(text);
      if (r.error) { error = r.error; said = ''; draw(); return; }
      let replace = false;
      const same = clashes(r.forms);
      if (same.length) {
        const answer = await host.ask({ title: t('sheet.forms.ui.clash_title'), text: t('sheet.forms.ui.clash_text', { n: same.length, names: same.join(', ') }),
          buttons: [['keep', t('sheet.forms.ui.keep'), 'pc-btn btn-line btn-xs-cc'], ['replace', t('sheet.forms.ui.replace'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
        replace = answer === 'replace';
      }
      const m = mergeForms(r.forms, replace);
      if (m.error) { error = m.error; said = ''; draw(); return; }
      error = ''; said = t('sheet.forms.ui.opened', { added: m.added, replaced: m.replaced, kept: m.kept });
      draw(); host.changed?.();
    });
    const openFile = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { formsOpen: '' } }, t('sheet.forms.ui.open_file'));
    openFile.addEventListener('click', () => pick.click());
    body.replaceChildren(
      el('p', { className: 'pc-muted' }, t('sheet.forms.ui.intro')),
      list.length ? el('ul', { className: 'pc-sizes-list', dataset: { formsList: String(list.length) } }, ...rows) : el('p', { className: 'pc-muted', dataset: { formsEmpty: '' } }, t('sheet.forms.ui.empty')),
      el('p', { className: 'pc-muted', role: 'alert', dataset: { formsError: error ? '1' : '0' } }, error),
      el('p', { className: 'pc-muted', dataset: { formsSaid: said ? '1' : '0' } }, said),
      el('div', {}, saveFile, ' ', openFile, pick),
      el('p', { className: 'pc-muted' }, t('sheet.forms.ui.where')),
    );
  }
  draw();
  await host.ask({ title: t('sheet.forms.ui.title'), body, wide: true, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']] });
}
