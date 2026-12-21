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
    if (e.key === 'Enter' && onSelect && input.value.trim()) { e.preventDefault(); onSelect(); }   // 0.14 MW.386: Enter = Select all matches
  });
  // 0.14 MW.386: how many match (said politely to a screen reader) and Select all matches; the app gives the action with found()
  let onSelect = null;
  const found = el('p', { className: 'pc-muted pc-search-found', hidden: true, role: 'status', 'aria-live': 'polite', 'data-search-found': '' });
  const selectBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, 'data-select-matches': '', onclick: () => { onSelect?.(); } }, t('tree.search.select_all'));
  const hint = el('p', { className: 'pc-muted pc-search-hint', 'data-search-hint': '' }, t('tree.search.hint'));
  // 0.13 MW.20: a Filter menu beside the box (a part's history only: the assembly's Parts list does not turn it on)
  const lastNames = new Map(), checks = new Map(), count = el('p', { className: 'pc-filter-count', hidden: true, 'aria-live': 'polite' });
  const pick = el('select', { className: 'pc-select', 'aria-label': t('tree.filter.param_label') }, el('option', { value: '' }, t('tree.filter.param_any')));
  const menu = el('details', { className: 'pc-filter', hidden: true, 'data-tree-filter': '' }, el('summary', {}, t('tree.filter.label')));
  // 0.15 MW.802: the steps of one body (offered when the build says which steps made which body)
  const bodyPick = el('select', { className: 'pc-select', 'aria-label': t('tree.filter.body_label'), 'data-filter-body': '' });
  const bodyText = el('span', {}), bodyLine = el('p', { className: 'pc-muted pc-search-found', hidden: true, role: 'status', 'aria-live': 'polite', 'data-body-line': '' }, bodyText, ' ',
    el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'data-body-clear': '', onclick: () => { clearAll(); redraw(); input.focus(); } }, t('tree.filter.body_clear')));
  // 0.16 MW.1046: several bodies at once (a picked set, not a list to choose from: the select shows one entry made for the moment) and which kind of step to keep
  let many = null;   // [body ids] while the set is on
  const MANY = '*';
  const deedPick = el('select', { className: 'pc-select', 'aria-label': t('tree.filter.deed_label'), 'data-tree-deed': '' },
    el('option', { value: '' }, t('tree.filter.deed.all')), el('option', { value: 'moves' }, t('tree.filter.deed.moves')), el('option', { value: 'other' }, t('tree.filter.deed.other')));
  deedPick.addEventListener('change', () => redraw());
  bodyLine.append(' ', deedPick);
  for (const k of FILTERS) {
    const cb = el('input', { type: 'checkbox', dataset: { filter: k } });
    cb.addEventListener('change', () => redraw());
    checks.set(k, cb);
    menu.append(el('label', {}, cb, el('span', {}, t('tree.filter.' + k))));
    if (k === 'param') menu.append(pick);
    if (k === 'body') menu.append(bodyPick);
  }
  pick.addEventListener('change', () => { if (pick.value) checks.get('param').checked = true; redraw(); });
  bodyPick.addEventListener('change', () => { checks.get('body').checked = true; if (bodyPick.value !== MANY) { many = null; bodyPick.querySelector(`option[value="${MANY}"]`)?.remove(); } redraw(); });
  const anyOn = () => !!input.value.trim() || [...checks.values()].some((c) => c.checked);
  const clearAll = () => { input.value = ''; for (const c of checks.values()) c.checked = false; pick.value = ''; many = null; deedPick.value = ''; bodyPick.querySelector(`option[value="${MANY}"]`)?.remove(); };
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && anyOn()) { e.preventDefault(); e.stopPropagation(); clearAll(); redraw(); input.focus(); } });
  tree.before(input);
  input.after(menu, bodyLine, count, found, selectBtn, hint);
  const api = {
    /** Show or hide the box → what is searched for ('' while it is hidden). */
    show(on) { input.hidden = !on && !input.value; hint.hidden = input.hidden; return input.value; },
    clear() { clearAll(); },
    /** The words typed → the matcher's count line and the Select all matches button. text '' hides both. select() runs for the button and for Enter. */
    found(text, line, select) {
      const on = !!text.trim();
      onSelect = on && select ? select : null;
      found.hidden = !on; found.textContent = on ? line : '';
      selectBtn.hidden = !onSelect;
      hint.hidden = input.hidden;
    },
    /** The part's history turns the Filter menu on, with the parameter names the list offers. */
    filters(on, names = []) {
      menu.hidden = !on;
      if (!on) { for (const c of checks.values()) c.checked = false; pick.value = ''; count.hidden = true; bodyLine.hidden = true; many = null; deedPick.value = ''; return; }
      const have = [...pick.options].slice(1).map((o) => o.value).join('\n');
      if (have !== names.join('\n')) { const keep = pick.value; pick.replaceChildren(el('option', { value: '' }, t('tree.filter.param_any')), ...names.map((n) => el('option', { value: n }, n))); pick.value = names.includes(keep) ? keep : ''; }
    },
    /** The bodies to choose from, [[id, name]] (none: the body filter is not offered, and is off) → the name of a body the filter lost, or ''. */
    bodies(list) {
      const cb = checks.get('body'), has = (id) => list.some(([b]) => b === id), nameOf = (id) => list.find(([b]) => b === id)?.[1] || id;
      let gone = '';
      if (many) {   // the set keeps the bodies that are still there; one left is the one-body filter; none left lets go
        const was = many, left = many.filter(has);
        const lostNames = was.filter((id) => !has(id)).map((id) => lastNames.get(id) || id);
        if (left.length !== was.length) {
          if (left.length >= 2) many = left;
          else { many = null; bodyPick.querySelector(`option[value="${MANY}"]`)?.remove(); if (left.length === 1) bodyPick.value = left[0]; else { if (cb.checked) { cb.checked = false; gone = lostNames.join(', '); } } }
        }
      } else {
        const want = bodyPick.value, lost = cb.checked && !has(want);
        gone = lost ? bodyPick.selectedOptions[0]?.textContent || '' : '';
        if (lost) cb.checked = false;
      }
      const key = JSON.stringify(list);
      if (bodyPick.dataset.list !== key) {
        const want = many ? MANY : bodyPick.value;
        bodyPick.dataset.list = key; bodyPick.replaceChildren(...list.map(([id, name]) => el('option', { value: id }, name)));
        if (many) bodyPick.append(el('option', { value: MANY }, t('tree.filter.body_several')));
        if (many || has(want)) bodyPick.value = want;
      }
      for (const [id, name] of list) lastNames.set(id, name);
      cb.closest('label').hidden = bodyPick.hidden = !list.length;
      let line = '';
      if (cb.checked && many) {
        const names = many.map(nameOf), shown = names.slice(0, 3).join(', ');
        line = t('tree.filter.bodies_on', { names: names.length > 3 ? shown + t('tree.filter.bodies_more', { n: names.length - 3 }) : shown });
      } else if (cb.checked) line = t('tree.filter.body_on', { name: bodyPick.selectedOptions[0]?.textContent });
      bodyLine.hidden = !cb.checked; bodyText.textContent = line;
      return gone;
    },
    /** Show the steps of this body only (any other search or filter is cleared). */
    showBody(id) { clearAll(); bodyPick.value = id; checks.get('body').checked = true; redraw(); },
    /** 0.16 MW.1046: the steps of several bodies (two or more ids; one id is the same as showBody). */
    showBodies(ids) {
      if (ids.length < 2) { if (ids.length) api.showBody(ids[0]); return; }
      clearAll(); many = [...ids];
      bodyPick.append(el('option', { value: MANY }, t('tree.filter.body_several'))); bodyPick.value = MANY;
      checks.get('body').checked = true; redraw();
    },
    /** What is asked for: { text, filters:Set, param, body: '' | id | [ids], deed: '' | 'moves' | 'other' } */
    query() { return { text: input.value, filters: new Set([...checks].filter(([, c]) => c.checked).map(([k]) => k)), param: pick.value, body: !checks.get('body').checked ? '' : many ? [...many] : bodyPick.value, deed: checks.get('body').checked ? deedPick.value : '' }; },
    /** "n of m steps" while a search or filter is on. */
    shown(n, m) { count.hidden = !anyOn() || menu.hidden; count.textContent = count.hidden ? '' : t('tree.filter.count', { n, m }); },
  };
  made.set(tree, api);
  return api;
}
