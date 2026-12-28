/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom-view-ui.js (MW.1012): what the Parts only bill of materials adds around its table: headings that sort, the Filter box,
 * and the rows of your own (typed in place, removed by the button at their end). The logic is in bom.js.
 *
 *   createBomViewUi(ctx, st) → { heading(col, words, redraw), filterBox(redraw), ownRow(row, { props, checks }), addRow(),
 *       afterDraw(root), reset() }
 * st.bomSort ({ col, dir } | null) and st.bomFilter are page state: never saved. Each add, edit and remove is one Undo step.
 */
import { t } from './i18n.js';
import { EXTRA_TEXT, MAX_EXTRA_ROWS, addExtra, setExtra, removeExtra } from './bom.js';

export function createBomViewUi(ctx, st) {
  const { el } = ctx;
  const asm = () => ctx.asm;
  let focus = null;     // { key, caret? } the box or button of ours that has the keyboard, to give it back after a redraw
  let draft = null;     // { key, value } typed and not yet kept
  const nodes = new Map();   // key → the box or button last made under it
  let down = false;     // a pointer is held: keeping a value draws the panel again, which would lose the click
  const doc = () => globalThis.document;
  doc()?.addEventListener('pointerdown', () => { down = true; }, true);
  for (const type of ['pointerup', 'pointercancel']) doc()?.addEventListener(type, () => { down = false; }, true);
  const later = (fn) => setTimeout(() => {
    if (!down) { fn(); return; }
    doc().addEventListener('pointerup', () => setTimeout(fn, 0), { capture: true, once: true });
  }, 0);

  /** Remember that `node` has the keyboard under `key`, until it is left while still on the page. */
  function track(node, key) {
    node.dataset.bomKey = key;
    nodes.set(key, node);
    node.addEventListener('focus', () => { focus = { key }; });
    node.addEventListener('blur', () => setTimeout(() => { if (focus?.key === key && node.isConnected && node.ownerDocument.activeElement !== node) focus = null; }, 0));
  }
  function restore() {
    const node = focus && nodes.get(focus.key);
    if (!node || !node.isConnected || node.ownerDocument.activeElement === node) return;   // the panel may be in a window of its own
    const caret = focus.caret;
    node.focus({ preventScroll: true });
    if (caret !== undefined && node.setSelectionRange) node.setSelectionRange(caret, caret);
    node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  /** After the list is drawn: give the keyboard back to the box that had it. */
  const afterDraw = () => queueMicrotask(restore);

  /** A column heading that sorts: a click for A to Z, again for Z to A, a third time for the list's own order. */
  function heading(col, words, redraw) {
    const on = st.bomSort?.col === col, dir = on ? st.bomSort.dir : 0;
    const b = el('button', { type: 'button', className: 'pc-bom-sort', title: t('mw1012.sort', { column: words }), 'data-bom-sort': col }, words,
      on ? el('i', { className: 'bi ' + (dir > 0 ? 'bi-arrow-up' : 'bi-arrow-down'), 'aria-hidden': 'true' }) : '');
    b.addEventListener('click', () => {
      st.bomSort = !on ? { col, dir: 1 } : dir > 0 ? { col, dir: -1 } : null;
      focus = { key: 'sort:' + col };
      redraw();
    });
    track(b, 'sort:' + col);
    return el('th', { scope: 'col', 'aria-sort': !on ? 'none' : dir > 0 ? 'ascending' : 'descending' }, b);
  }

  function filterBox(redraw) {
    const input = el('input', { type: 'text', className: 'pc-input', id: 'pc-bom-filter', value: st.bomFilter, maxLength: 200, autocomplete: 'off', spellcheck: false, 'data-bom-filter': '' });
    const clear = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('mw1012.filter_clear'), 'aria-label': t('mw1012.filter_clear'), 'data-bom-filter-clear': '' }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));
    clear.hidden = !st.bomFilter;
    const set = (v) => { st.bomFilter = v; clear.hidden = !v; redraw(); };
    const keep = () => { if (focus?.key === 'filter') focus.caret = input.selectionStart; };
    track(input, 'filter');
    input.addEventListener('input', () => { set(input.value); focus = { key: 'filter' }; keep(); });
    input.addEventListener('keyup', keep);
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; set(''); } });
    clear.addEventListener('click', () => { input.value = ''; set(''); input.focus(); });
    return el('div', { className: 'pc-bom-filter' }, el('label', { htmlFor: 'pc-bom-filter' }, t('mw1012.filter')), input, clear);
  }

  // ---------------------------------------------------------------- rows of your own
  const COLS = { qty: 'ui.asm.bom.qty', unit: 'mw1012.unit', number: 'ui.asm.part.number', name: 'ui.asm.bom.name', description: 'ui.asm.part.description', supplier: 'pnum.supplier', orderNo: 'mw1774.order_no' };

  /** One Undo step. The panel keeps the focused place by position, which a new or re-sorted row shifts: ours is by row. */
  function commit(label, fn, at = () => focus) {
    const held = focus, mine = held && nodes.get(held.key);
    if (mine && mine.ownerDocument.activeElement === mine) mine.blur();   // so the panel does not hand the place to another row's box
    ctx.commitAsm(label, fn);
    focus = at(held);
    restore();
    afterDraw();
  }

  function keep(a, id, field, value) {
    if (a !== asm()) return;
    const list = a.bomExtra || [];
    let changed = false;
    try { changed = setExtra({ bomExtra: structuredClone(list) }, id, field, value); } catch (e) { ctx.status(e.message); ctx.renderAll(); return; }
    if (changed) commit(t('mw1012.undo.edit'), () => { setExtra(asm(), id, field, value); });
    else if (field === 'qty') ctx.renderAll();   // "0,50" typed for 0.5: show it as it is kept
  }

  function box(row, field) {
    const a = asm(), key = row.id + ':' + field, was = String(row[field] ?? '');
    const input = el('input', { type: 'text', className: 'pc-input pc-bom-input pc-bom-own-' + field, value: draft?.key === key ? draft.value : was,
      maxLength: field === 'qty' ? 12 : EXTRA_TEXT[field], 'aria-label': t('pnum.cell', { col: t(COLS[field]), name: row.name || t('mw1012.own_mark') }), 'data-bom-own': field,
      ...(field === 'qty' ? { inputmode: 'decimal' } : {}), ...(field === 'unit' ? { placeholder: t('mw1012.unit') } : {}) });
    const done = () => { if (draft?.key === key) draft = null; if (input.value !== was) keep(a, row.id, field, input.value); };
    track(input, key);
    input.addEventListener('input', () => { draft = { key, value: input.value }; });
    input.addEventListener('change', () => later(done));
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.value = was; draft = null; }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(); }
    });
    return input;
  }

  /** The <tr> of a row of your own. `props` and `checks`: how many empty cells the other columns need. */
  function ownRow(row, { props = 0, checks = 0 } = {}) {
    const rm = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', title: t('mw1012.remove'), 'aria-label': t('mw1012.remove'), 'data-bom-own-remove': '' }, el('i', { className: 'bi bi-trash', 'aria-hidden': 'true' }));
    rm.addEventListener('click', () => { focus = null; draft = null; ctx.commitAsm(t('mw1012.undo.remove'), () => removeExtra(asm(), row.id)); });
    track(rm, row.id + ':remove');
    const td = (...kids) => el('td', { className: 'pc-bom-edit' }, ...kids);
    const none = () => el('td', {}, '');
    return el('tr', { 'data-bom-row': row.pid, 'data-bom-own-row': '' },
      el('td', {}, String(row.item)),
      td(el('span', { className: 'pc-bom-num' }, box(row, 'qty'), box(row, 'unit'))),
      td(box(row, 'number')),
      td(el('span', { className: 'pc-bom-num' }, el('i', { className: 'bi bi-pencil-square', role: 'img', title: t('mw1012.own_mark'), 'aria-label': t('mw1012.own_mark') }), box(row, 'name'))),
      td(box(row, 'description')),
      td(box(row, 'supplier')),
      td(box(row, 'orderNo')),
      none(), none(), ...Array.from({ length: props + checks }, none),
      el('td', { className: 'pc-bom-marks' }, rm));
  }

  function addRow() {
    if ((asm().bomExtra?.length || 0) >= MAX_EXTRA_ROWS) { ctx.status(t('mw1012.err.max', { max: MAX_EXTRA_ROWS })); return; }
    draft = null;
    let id = '';
    commit(t('mw1012.undo.add'), () => { id = addExtra(asm()).id; }, () => ({ key: id + ':name' }));
  }

  return { heading, filterBox, ownRow, addRow, afterDraw, reset: () => { st.bomSort = null; st.bomFilter = ''; focus = null; draft = null; } };
}
