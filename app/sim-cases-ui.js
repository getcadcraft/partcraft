/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sim-cases-ui.js — the list of load cases in the Simulation panel (MW.1799; top level is DOM-free). The study's model is
 * sim-cases.js; the workspace keeps the results and says what each case's flag is.
 *
 *   caseBlock(host, ctx, K, el, st, { flag(id) → words, show(id), changed() })
 *     show(id): switch the case shown (not an undo step); changed(): a case was added, renamed or deleted (one undo step each)
 */
import { caseList, shownCaseId, hasCases, addCase, renameCase, removeCase, CASE_LIMITS } from './sim-cases.js';
import { edit } from './sim-ui.js';
import { t } from './i18n.js';

async function askName(host, name) {
  const { el } = host;
  const input = el('input', { type: 'text', className: 'pc-input', maxLength: CASE_LIMITS.name, id: 'pc-case-name', value: name, dataset: { caseName: '1' } });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="rename"]')?.click(); } });
  const body = el('div', {}, el('label', { htmlFor: 'pc-case-name' }, t('study.cases.name')), input);
  const answer = await host.ask({ title: t('study.cases.rename_title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['rename', t('study.cases.rename'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return answer === 'rename' ? input.value : null;
}

export function caseBlock(host, ctx, K, el, st, { flag, show, changed, busy = false }) {
  const list = caseList(st), shown = shownCaseId(st), many = hasCases(st);
  const rows = el('div', { className: 'pc-list', role: 'listbox', 'aria-label': t('study.cases.title') });
  for (const c of list) {
    rows.append(el('button', { type: 'button', className: 'pc-node', role: 'option', 'aria-selected': String(c.id === shown), disabled: busy, dataset: { simCase: c.id || '0' }, onclick: () => { if (c.id !== shown) show(c.id); } },
      el('i', { className: 'bi bi-layers', 'aria-hidden': 'true' })   // i18n-ignore: icon class
      , el('span', { className: 'pc-node-name' }, c.name), el('span', { className: 'pc-node-flag' }, flag(c.id))));
  }
  const done = (label, fn) => { if (edit(host, ctx, label, fn)) { ctx.sel = null; ctx.picking = false; changed(); } };
  const full = list.length >= CASE_LIMITS.cases;
  const acts = el('div', { className: 'pc-actions' },
    K.btn(t('study.cases.add'), () => done(t('study.cases.add_undo'), (s) => addCase(s) !== null), 'pc-btn btn-line btn-xs-cc', { disabled: busy || full, dataset: { simCaseAdd: '1' } }),
    K.btn(t('study.cases.duplicate'), () => done(t('study.cases.duplicate_undo'), (s) => addCase(s, { from: s.caseShown || '' }) !== null), 'pc-btn btn-line btn-xs-cc', { disabled: busy || full, dataset: { simCaseDup: '1' } }),
    K.btn(t('study.cases.rename'), async () => {
      const cur = list.find((c) => c.id === shown), name = await askName(host, cur.name);
      if (name === null || name.trim() === '' || name === cur.name) return;
      done(t('study.cases.rename_undo'), (s) => renameCase(s, shown, name));
    }, 'pc-btn btn-line btn-xs-cc', { disabled: busy, dataset: { simCaseRename: '1' } }),
    K.btn(t('study.cases.delete'), () => done(t('study.cases.delete_undo', { name: list.find((c) => c.id === shown).name }), (s) => removeCase(s, shown)), 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: busy || list.length < 2, dataset: { simCaseDelete: '1' } }));
  const block = el('div', { className: 'pc-block', dataset: { simCases: String(list.length) } }, el('p', { className: 'pc-props-sub' }, t('study.cases.title')), rows, acts);
  if (many) block.append(el('p', { className: 'pc-note' }, t(st.kind === 'static' ? 'study.cases.shared_note' : 'study.cases.shown_note')));
  return block;
}
