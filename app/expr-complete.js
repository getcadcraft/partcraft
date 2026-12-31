/* SPDX-License-Identifier: Apache-2.0 */
/**
 * expr-complete.js — name completion while typing an expression (MW.4). DOM-free parts first (tested in Node), then attach().
 *
 *   fuzzyScore(query, name) → number | null   letters of `query` in order inside `name` (any case); higher = better.
 *       A prefix beats a run of letters, a letter at a word start (after _ or a capital) beats one in the middle, shorter
 *       names beat longer ones.
 *   tokenAt(text, caret) → { start, end, text } | null   the name being typed at the caret. null for numbers and their units
 *       ("5mm", "1e3", "2.5in"): a name never starts right after a digit or a point, so typing numbers never opens the list.
 *   entriesFor(params, values, { exclude }) → [{ name, kind: 'parameter'|'function'|'constant', value?, insert }]   what an
 *       expression may use here: the part's parameters (not the one being defined), the functions and pi.
 *       0.16 MW.1119: with `groups` (part.paramGroups) a parameter entry also carries `group` and `path` ('Frame › Legs'), and each
 *       group that holds a usable parameter has an entry { kind: 'group', name, count, within: [group names], insert: '' }.
 *       No groups: the entries are exactly what they were.
 *   suggest(token, entries, limit) → entries best first
 *   attach(input, { entries: () => [...], label, status? }) → { close(), destroy() }   the list under a text box.
 *       Down/Up move (the first Down opens it), Tab takes the best match or the one moved to, Enter takes only a match
 *       you moved to (otherwise Enter commits what you typed, as before), Esc closes the list only, click takes one.
 *       create(name) → name | null and onCreate(name) (0.15 MW.830): a size box offers "Create name" as the last entry for a
 *       name it does not know; only a click or a moved-to Enter / Tab takes it.
 */
import { FUNCTION_NAMES, CONSTANTS } from './expr.js';
import { allVars } from './params.js';
import { t } from './i18n.js';
import * as PG from './params-groups.js';

const isWord = (c) => /[A-Za-z0-9_]/.test(c);

export function fuzzyScore(query, name) {
  const q = String(query).toLowerCase(), n = String(name).toLowerCase();
  if (!q) return 1;
  if (q.length > n.length) return null;
  let score = 0, ni = 0, run = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const at = n.indexOf(q[qi], ni);
    if (at < 0) return null;
    const boundary = at === 0 || name[at - 1] === '_' || (name[at - 1] >= 'a' && name[at - 1] <= 'z' && name[at] >= 'A' && name[at] <= 'Z');
    run = at === ni && qi > 0 ? run + 1 : 0;
    score += 10 + run * 8 + (boundary ? 12 : 0) - Math.min(at - ni, 6);
    ni = at + 1;
  }
  if (n.startsWith(q)) score += 60;
  if (n === q) score += 20;
  return score - name.length * 0.5;
}

export function tokenAt(text, caret = text.length) {
  const s = String(text);
  let a = Math.min(caret, s.length);
  const end = a;
  while (a > 0 && isWord(s[a - 1])) a--;
  if (a === end) return null;
  if (!/[A-Za-z_]/.test(s[a])) return null;               // starts with a digit: a number
  if (a > 0 && s[a - 1] === '.' ) return null;             // 2.5in, .5mm
  if (/^(mm|cm|m|in|ft|deg)$/.test(s.slice(a, end)) && /[\d.)]\s+$/.test(s.slice(0, a))) return null;   // 0.14 MW.164: "3 cm", "1 1/2 in"
  return { start: a, end, text: s.slice(a, end) };
}

export const PATH_SEP = ' \u203a ';
export function entriesFor(params, values, { exclude = null, groups = null } = {}) {
  const out = [], list = Array.isArray(groups) ? groups : [], fake = { paramGroups: list };
  const known = new Set(list.map((g) => g.name));
  for (const v of params && params.vars ? allVars(params) : []) {
    if (v.name === exclude) continue;
    const val = values && values.get ? values.get(v.name) : undefined;
    const inG = v.group && known.has(v.group);
    out.push({ name: v.name, kind: 'parameter', value: Number.isFinite(val) ? val : undefined, insert: v.name, ...(v.fav ? { fav: true } : {}), ...(inG ? { group: v.group, path: PG.pathOf(fake, v.group).join(PATH_SEP) } : {}) });
  }
  for (const g of PG.treeOrder(list)) {
    const within = PG.within(fake, g.name), count = out.filter((e) => e.kind === 'parameter' && e.group && within.includes(e.group)).length;
    if (count) out.push({ name: g.name, kind: 'group', count, within, insert: '' });
  }
  for (const f of FUNCTION_NAMES) out.push({ name: f, kind: 'function', insert: f + '(' });
  for (const c of Object.keys(CONSTANTS)) out.push({ name: c, kind: 'constant', value: CONSTANTS[c], insert: c });
  return out;
}

export function suggest(token, entries, limit = 8) {
  const q = typeof token === 'string' ? token : token.text;
  const rank = { parameter: 2, group: 2, constant: 1, function: 0 };
  const scored = [];
  for (const e of entries) {
    const s = fuzzyScore(q, e.name);
    if (s !== null) scored.push({ e, s: s + rank[e.kind] * 4 + (e.fav ? 1000 : 0) - (e.kind === 'group' ? 3 : 0) });   // MW.1119: a group row sits after the parameters of an equal score   // 0.14 MW.227: favourites first
  }
  scored.sort((x, y) => y.s - x.s || x.e.name.length - y.e.name.length || (x.e.name < y.e.name ? -1 : 1));
  return scored.slice(0, limit).map((x) => x.e);
}

let uid = 0;
const short = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(7))) : '');

export function attach(input, { entries, label = '', create = null, onCreate = null } = {}) {
  const doc = input.ownerDocument, win = doc.defaultView;
  const id = 'pc-ac' + (++uid);
  const list = doc.createElement('ul');
  Object.assign(list, { id, className: 'pc-ac' });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label || t('ui.params.complete.label'));
  list.hidden = true;
  let items = [], active = -1, moved = false, tok = null, taking = false, view = null;   // view: the group row taken (0.16 MW.1119)
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', id);
  const isOpen = () => !list.hidden;

  function close() {
    if (list.hidden) return;
    list.hidden = true; active = -1; moved = false; items = []; view = null;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    list.remove();
  }
  function paint() {
    list.replaceChildren();
    items.forEach((e, i) => {
      const li = doc.createElement('li');
      li.id = id + '-' + i;
      li.setAttribute('role', 'option');
      li.className = 'pc-ac-item' + (i === active ? ' is-active' : '');
      li.setAttribute('aria-selected', String(i === active));
      li.dataset.name = e.name;
      if (e.create) li.dataset.create = '';
      const nm = doc.createElement('span'); nm.className = 'pc-ac-name'; nm.textContent = e.create ? t('nameoffer.entry', { name: e.name }) : e.kind === 'function' ? e.name + '()' : e.kind === 'group' ? t('ac.group_row', { name: e.name, n: e.count }) : e.kind === 'back' ? t('ac.back') : e.name;
      const kd = doc.createElement('span'); kd.className = 'pc-ac-kind';
      if (e.kind === 'group') { li.dataset.group = e.name; li.setAttribute('aria-label', t('ac.group_row', { name: e.name, n: e.count })); }
      if (e.kind === 'back') li.dataset.back = '';
      if (e.path) {
        const pa = doc.createElement('small'); pa.className = 'pc-ac-path'; pa.textContent = e.path;
        nm.append(' ', pa);
        li.setAttribute('aria-label', t('ac.path_of', { name: e.name, path: e.path }) + (e.value !== undefined ? ', ' + short(e.value) : ''));
      }
      kd.textContent = e.kind === 'group' || e.kind === 'back' ? '' : e.value !== undefined ? (e.kind === 'parameter' ? '= ' : '') + short(e.value) : e.create ? t('nameoffer.entry_kind') : t('ui.params.complete.kind.' + e.kind);
      li.append(nm, kd);
      li.addEventListener('mousedown', (ev) => { ev.preventDefault(); take(i); });
      li.addEventListener('mousemove', () => { if (active !== i) { active = i; moved = true; mark(); } });
      list.append(li);
    });
    if (active >= 0) input.setAttribute('aria-activedescendant', id + '-' + active); else input.removeAttribute('aria-activedescendant');
  }
  function mark() {
    [...list.children].forEach((li, i) => { li.classList.toggle('is-active', i === active); li.setAttribute('aria-selected', String(i === active)); });
    if (active >= 0) { input.setAttribute('aria-activedescendant', id + '-' + active); list.children[active]?.scrollIntoView?.({ block: 'nearest' }); }
  }
  function place() {
    const r = input.getBoundingClientRect();
    list.style.left = Math.max(0, Math.min(r.left, (win.innerWidth || 800) - 200)) + 'px';
    list.style.top = (r.bottom + 2) + 'px';
    list.style.minWidth = Math.max(160, r.width) + 'px';
  }
  function update(force = false) {
    if (doc.activeElement !== input) { close(); return; }
    tok = tokenAt(input.value, input.selectionStart ?? input.value.length);
    if (!tok && !force && !view) { close(); return; }
    const all = entries();
    const q = tok ? tok.text : '';
    if (view) {   // 0.16 MW.1119: inside one group: its parameters (and those of the groups in it), typing narrows them
      const inside = all.filter((e) => e.kind === 'parameter' && e.group && view.within.includes(e.group));
      const qv = q && view.skip && q.startsWith(view.skip) ? q.slice(view.skip.length) : q;   // typing narrows from what comes after the words that found the group
      const hit = qv ? suggest(qv, inside, 12) : inside.slice(0, 12);
      items = [{ name: '', kind: 'back' }, ...hit]; active = hit.length ? 1 : 0; moved = false;
      list.setAttribute('aria-label', t('ac.in_group', { name: view.name }));
      if (!isOpen()) { list.hidden = false; input.setAttribute('aria-expanded', 'true'); (doc.body).append(list); }
      paint(); place();
      return;
    }
    list.setAttribute('aria-label', label || t('ui.params.complete.label'));
    let found = q ? suggest(q, all) : all.filter((e) => e.fav).concat(all.filter((e) => e.kind === 'parameter' && !e.fav), all.filter((e) => e.kind !== 'parameter')).slice(0, 8);
    if (tok && found.length === 1 && found[0].name === q && found[0].kind !== 'group') found = [];   // already typed in full
    const fresh = tok && create ? create(tok.text) : null;   // 0.15 MW.830
    if (fresh) found = found.slice(0, 7).concat({ name: fresh, kind: 'create', create: true });
    if (!found.length) { close(); return; }
    items = found; active = found[0].create ? -1 : 0; moved = false;
    if (!isOpen()) { list.hidden = false; input.setAttribute('aria-expanded', 'true'); (doc.body).append(list); }
    paint(); place();
  }
  function take(i) {
    const e = items[i];
    if (!e) return;
    if (e.create) { close(); onCreate?.(e.name); return; }
    if (e.kind === 'group') { tok = tok || tokenAt(input.value, input.selectionStart ?? input.value.length); view = { name: e.name, within: e.within, skip: tok ? tok.text : '' }; update(true); return; }   // skip: what was typed to find the group does not narrow the list inside it   // does not write into the box
    if (e.kind === 'back') { view = null; update(true); return; }
    const t0 = tok || { start: input.selectionStart ?? input.value.length, end: input.selectionStart ?? input.value.length };
    const v = input.value;
    const next = v.slice(0, t0.start) + e.insert + v.slice(t0.end);
    input.value = next;
    const pos = t0.start + e.insert.length;
    input.setSelectionRange(pos, pos);
    close();
    taking = true;   // the 'input' event below tells others the text changed; it must not open the list again
    try { input.dispatchEvent(Object.assign(new win.Event('input', { bubbles: true }), { ccPicked: true })); } finally { taking = false; }   // ccPicked: a person's pick, not a script typing (decimal-comma.js)
  }
  const keydown = (e) => {
    if (e.isComposing) return;
    if (e.key === ' ' && e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); update(true); return; }
    if (!isOpen()) {
      if (e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        tok = tokenAt(input.value, input.selectionStart ?? input.value.length);
        if (tok) { update(); if (isOpen()) { e.preventDefault(); e.stopImmediatePropagation(); } }
      }
      return;
    }
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'ArrowDown') { stop(); active = (active + 1) % items.length; moved = true; mark(); }
    else if (e.key === 'ArrowUp') { stop(); active = (active - 1 + items.length) % items.length; moved = true; mark(); }
    else if (e.key === 'Tab' && !e.shiftKey) { if (active < 0) close(); else { stop(); take(active); } }   // MW.830: Tab alone never creates
    else if (e.key === 'Enter' && moved) { stop(); take(active); }
    else if (e.key === 'Escape') { stop(); close(); }
  };
  input.addEventListener('keydown', keydown, true);
  const oninput = () => { if (!taking) update(); };
  input.addEventListener('input', oninput);
  input.addEventListener('blur', close);
  input.addEventListener('click', () => { if (isOpen()) update(); });
  const mo = new win.MutationObserver(() => { if (input.hidden || !input.isConnected) close(); });
  mo.observe(input, { attributes: true, attributeFilter: ['hidden'] });
  return {
    close,
    destroy() { close(); mo.disconnect(); input.removeEventListener('keydown', keydown, true); input.removeEventListener('input', oninput); input.removeEventListener('blur', close); },
  };
}
