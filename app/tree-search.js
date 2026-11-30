/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-search.js — the one search box over the tree (the feature tree, or an assembly's Parts; owner 2026-11-27). It sits just before the list,
 * not in it, so typing keeps the focus while the rows are drawn again, and it goes with the tree into a layout's browser panel. Esc empties it.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';

const made = new WeakMap();

export function treeSearch(tree, redraw) {
  if (made.has(tree)) return made.get(tree);
  const input = el('input', { type: 'search', className: 'pc-input pc-tree-search', 'aria-label': t('tree.search.label'), placeholder: t('tree.search.placeholder'), autocomplete: 'off', spellcheck: false, hidden: true, 'data-tree-search': '' });
  input.addEventListener('input', () => redraw());
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();   // typing a name never runs the app's one-key commands
    if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; redraw(); }
  });
  tree.before(input);
  const api = {
    /** Show or hide the box → what is searched for ('' while it is hidden). */
    show(on) { input.hidden = !on && !input.value; return input.value; },
    clear() { input.value = ''; },
  };
  made.set(tree, api);
  return api;
}
