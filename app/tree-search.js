/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-search.js — the one search box over the tree (the feature tree, or an assembly's Parts; owner 2026-11-27). It sits just before the list,
 * not in it, so typing keeps the focus while the rows are drawn again, and it goes with the tree into a layout's browser panel. Esc empties it.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { FILTERS } from './history-folders.js';

const made = new WeakMap();

export function treeSearch(tree, redraw) {
  if (made.has(tree)) return made.get(tree);
  const input = el('input', { type: 'search', className: 'pc-input pc-tree-search', 'aria-label': t('tree.search.label'), placeholder: t('tree.search.placeholder'), autocomplete: 'off', spellcheck: false, hidden: true, 'data-tree-search': '' });
  input.addEventListener('input', () => redraw());
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();   // typing a name never runs the app's one-key commands
    if (e.key === 'Escape' && anyOn()) { e.preventDefault(); clearAll(); redraw(); }
  });
  // 0.13 MW.20: a Filter menu beside the box (a part's history only: the assembly's Parts list does not turn it on)
  const checks = new Map(), count = el('p', { className: 'pc-filter-count', hidden: true, 'aria-live': 'polite' });
  const pick = el('select', { className: 'pc-select', 'aria-label': t('tree.filter.param_label') }, el('option', { value: '' }, t('tree.filter.param_any')));
  const menu = el('details', { className: 'pc-filter', hidden: true, 'data-tree-filter': '' }, el('summary', {}, t('tree.filter.label')));
  for (const k of FILTERS) {
    const cb = el('input', { type: 'checkbox', dataset: { filter: k } });
    cb.addEventListener('change', () => redraw());
    checks.set(k, cb);
    menu.append(el('label', {}, cb, el('span', {}, t('tree.filter.' + k))));
    if (k === 'param') menu.append(pick);
  }
  pick.addEventListener('change', () => { if (pick.value) checks.get('param').checked = true; redraw(); });
  const anyOn = () => !!input.value.trim() || [...checks.values()].some((c) => c.checked);
  const clearAll = () => { input.value = ''; for (const c of checks.values()) c.checked = false; pick.value = ''; };
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && anyOn()) { e.preventDefault(); e.stopPropagation(); clearAll(); redraw(); input.focus(); } });
  tree.before(input);
  input.after(menu, count);
  const api = {
    /** Show or hide the box → what is searched for ('' while it is hidden). */
    show(on) { input.hidden = !on && !input.value; return input.value; },
    clear() { clearAll(); },
    /** The part's history turns the Filter menu on, with the parameter names the list offers. */
    filters(on, names = []) {
      menu.hidden = !on;
      if (!on) { for (const c of checks.values()) c.checked = false; pick.value = ''; count.hidden = true; return; }
      const have = [...pick.options].slice(1).map((o) => o.value).join('\n');
      if (have !== names.join('\n')) { const keep = pick.value; pick.replaceChildren(el('option', { value: '' }, t('tree.filter.param_any')), ...names.map((n) => el('option', { value: n }, n))); pick.value = names.includes(keep) ? keep : ''; }
    },
    /** What is asked for: { text, filters:Set, param } */
    query() { return { text: input.value, filters: new Set([...checks].filter(([, c]) => c.checked).map(([k]) => k)), param: pick.value }; },
    /** "n of m steps" while a search or filter is on. */
    shown(n, m) { count.hidden = !anyOn() || menu.hidden; count.textContent = count.hidden ? '' : t('tree.filter.count', { n, m }); },
  };
  made.set(tree, api);
  return api;
}
