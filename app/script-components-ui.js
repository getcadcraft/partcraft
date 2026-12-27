/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-components-ui.js — the Properties block of a component instance (script-components.js): its inputs, position
 * and turn. It is shown on every step of the instance; a change builds the instance's steps again as one undo step.
 */
import { componentInstanceInfo, setComponentInstance } from './script.js';
import { instanceOf } from './script-components.js';
import { t } from './i18n.js';

let cache = null;
/** 0.16 MW.934: how the page reports and controls the reuse of identical instances: { report(), on(), set(on), clear() }. */
export function setComponentCacheHooks(h) { cache = h; }
/** The last rebuild's report, the reuse switch and Clear cache. */
function cacheRows(el) {
  if (!cache) return [];
  const r = cache.report();
  const sw = el('input', { type: 'checkbox', id: 'pc-comp-reuse', dataset: { compReuse: '' } });
  sw.checked = cache.on();
  sw.addEventListener('change', () => cache.set(sw.checked));
  const clear = el('button', { type: 'button', className: 'pc-btn', dataset: { compClear: '' } }, t('comp.cache.clear'));
  clear.addEventListener('click', () => cache.clear());
  return [
    el('p', { className: 'pc-note', dataset: { compReport: '' } }, r ? t('comp.cache.report', { built: r.built + r.stepwise, reused: r.reused }) : t('comp.cache.none')),
    el('p', { className: 'pc-note' }, sw, ' ', el('label', { for: 'pc-comp-reuse' }, t('comp.cache.reuse')), ' ', clear),
    el('p', { className: 'pc-note' }, t('comp.cache.note')),
  ];
}

export function componentBlock(f, { el, part, commit, status }) {
  const own = instanceOf(part, f.id);
  const info = own && componentInstanceInfo(part, own.id);
  if (!info) return null;
  const { folder: fo, def } = info, use = fo.use;
  const apply = (changes) => {
    try { setComponentInstance(JSON.parse(JSON.stringify(part)), fo.id, changes); }   // tried on a copy first: a refused value is no undo step
    catch (e) { status(t('comp.ui.not_changed', { name: fo.name, error: e.message }), true); return; }
    commit(t('comp.ui.undo', { name: fo.name }), () => setComponentInstance(part, fo.id, changes));
  };
  const rows = [];
  const row = (label, key, control) => rows.push(el('label', { className: 'k', for: 'pc-comp-' + key }, label), el('span', { className: 'v' }, control));
  const box = (key, value, set) => {
    const inp = el('input', { type: 'text', className: 'pc-input', id: 'pc-comp-' + key, value, maxLength: 200, autocomplete: 'off', spellcheck: false, dataset: { compInput: key, comma: '' } });
    inp.addEventListener('change', () => set(inp.value.trim()));
    return inp;
  };
  for (const i of def.inputs) {
    const src = use.args[i.key];
    if (i.type === 'boolean') {
      const on = info.values ? info.values[i.key] : i.value;
      const inp = el('input', { type: 'checkbox', id: 'pc-comp-' + i.key, dataset: { compInput: i.key } });
      inp.checked = !!on;
      inp.addEventListener('change', () => apply({ args: { ...use.args, [i.key]: inp.checked ? 'yes' : 'no' } }));
      row(i.key, i.key, el('span', {}, inp, ' ', t('comp.ui.yes')));
      continue;
    }
    if (i.type === 'choice') {
      const sel = el('select', { className: 'pc-input', id: 'pc-comp-' + i.key, dataset: { compInput: i.key } }, ...i.options.map((o) => el('option', { value: o }, o)));
      sel.value = info.values ? info.values[i.key] : i.value;
      sel.addEventListener('change', () => apply({ args: { ...use.args, [i.key]: sel.value } }));
      row(i.key, i.key, sel);
      continue;
    }
    row(i.key, i.key, box(i.key, src ?? String(i.value), (v) => {
      const args = { ...use.args };
      if (v) args[i.key] = v; else delete args[i.key];
      apply({ args });
    }));
  }
  for (const [word, key] of [['at', 'comp.ui.at'], ['turned', 'comp.ui.turned']]) {
    ['X', 'Y', 'Z'].forEach((axis, n) => row(t(key, { axis }), word + axis, box(word + axis, use[word]?.[n] ?? '0', (v) => {
      const next = [...(use[word] || ['0', '0', '0'])];
      next[n] = v || '0';
      apply({ [word]: next.every((x) => x === '0') ? null : next });
    })));
  }
  return el('div', { className: 'pc-block', dataset: { compBlock: fo.name } },
    el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('comp.ui.head', { comp: use.comp, name: fo.name })),
    el('div', { className: 'pc-props' }, ...rows),
    el('p', { className: 'pc-note' }, t('comp.ui.note')),
    ...cacheRows(el));
}
