/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-check-ui.js — 0.14 MW.294: the Check sheet metal panel (Sheet metal group). Lists what a shop would send back (sheet-check.js),
 * grouped by severity with the measured value and the limit; a click zooms to and marks the bend, flange or hole; plain cases have a
 * fix button (one undo step, edits the feature's own number). The limits table and the stock sheet size are kept in the part
 * (part.sheetCheck); nothing else is stored. UI module: text reaches the DOM only through el().
 *
 *   createSheetCheck(ctx) → { togglePanel(), refresh(), redraw(), reset(), panelOpen, run(), api }
 *   ctx = { view, el, stage, status, changed, part(), regen(), inModel(), change(label, fn) (an undo step, no rebuild), setFeature(id, label, fn) (undo step + rebuild),
 *           dirty() }
 * refresh() runs after every rebuild: while the panel is open the check is run again.
 */
import * as K from './sheet-check.js';
import { formWords } from './sheet-form-words.js';   // MW.1676
import { STRETCH_LIMIT } from './sheet-limits.js';
import { t } from './i18n.js';

const fmt = (v) => (typeof v === 'number' ? String(+v.toFixed(4)) : String(v ?? ''));

export function createSheetCheck(ctx) {
  const { el } = ctx;
  const st = { panel: false, sel: null, result: null, fixed: 0 };
  let card = null;
  const part = () => ctx.part();

  function run() {
    const p = part(), r = ctx.regen();
    if (!p || !r) { st.result = null; return; }
    try { st.result = K.checkSheetMetal(p, r, K.limitsOf(p)); } catch (e) { st.result = { items: [], sheet: true, error: e.message }; }
    st.result.rip = K.closesOnItself(p, r);
    if (st.sel !== null && !st.result.items[st.sel]) st.sel = null;
  }

  // ---------------------------------------------------------------- showing the place
  function show(item) {
    const v = ctx.view;
    v.setMarks?.(null);
    const w = item?.where;
    if (!w?.point) { v.setHighlight(null); return; }
    const P = w.point, R = Math.max(w.radius || 0, 1), mesh = v.data;
    let tris = [];
    if (mesh?.positions && mesh.indices) {
      const pos = mesh.positions, idx = mesh.indices;
      for (let q = 0; q < idx.length / 3; q++) {
        let x = 0, y = 0, z = 0;
        for (let k = 0; k < 3; k++) { x += pos[idx[q * 3 + k] * 3]; y += pos[idx[q * 3 + k] * 3 + 1]; z += pos[idx[q * 3 + k] * 3 + 2]; }
        if (Math.hypot(x / 3 - P[0], y / 3 - P[1], z / 3 - P[2]) <= R) tris.push(q);
      }
      if (tris.length > 4000) tris = [];
    }
    v.setHighlight(tris.length ? { tris } : { kind: 'point', p: [...P] });
    try {   // zoom to it: the same direction, centred on the spot
      const s = v.camState();
      const d = [s.eye[0] - s.target[0], s.eye[1] - s.target[1], s.eye[2] - s.target[2]];
      v.moveTo({ ...s, target: [...P], eye: [P[0] + d[0], P[1] + d[1], P[2] + d[2]], half: Math.max(R * 3, 12) }, 250);
    } catch { /* the view stays where it is */ }
  }
  function select(i) {
    st.sel = i;
    const it = st.result?.items[i];
    show(it);
    if (it?.featureId) ctx.select?.(it.featureId);
    render();
  }

  // ---------------------------------------------------------------- changes
  function setLimits(label, fn) {
    ctx.change(label, () => { const p = part(); const l = K.limitsOf(p); fn(l); p.sheetCheck = l; });
    run();
    render();
  }
  function fix(i) {
    const it = st.result?.items[i];
    if (!it?.fix) return;
    const key = it.fix.key;
    ctx.setFeature(it.fix.featureId, t(key === 'r' ? 'sheet.check.undo.radius' : key === 'length' ? 'sheet.check.undo.length' : 'sheet.check.undo.relief'), (g) => { g[key] = it.fix.value; });
    ctx.status?.(t('sheet.check.fixed'));
    st.sel = null; ctx.view.setHighlight(null);
  }

  /** After a rebuild or an undo: while the panel is open the check runs again. */
  function refresh() { if (!st.panel) return; run(); render(); }
  function reset() { st.result = null; st.sel = null; }

  // ---------------------------------------------------------------- words
  const nameOf = (id) => part()?.features.find((f) => f.id === id)?.name || '';
  function words(it) {
    const name = it.name || nameOf(it.featureId);
    switch (it.code) {
      case 'radius-small': return t('sheet.check.radius-small', { name, value: fmt(it.value), limit: fmt(it.limit) });
      case 'flange-short': return t('sheet.check.flange-short', { name, value: fmt(it.value), limit: fmt(it.limit) });
      case 'hole-near-bend': return t('sheet.check.hole-near-bend', { name, value: fmt(it.value), limit: fmt(it.limit) });
      case 'form-near-bend': return t('sheet.check.form-near-bend', { name, value: fmt(it.value), limit: fmt(it.limit) });
      case 'form-bend': return formWords('sheet.check.form_bend', { name }) + ' ' + (it.why || '');   // MW.1676
      case 'bump-strip': return t('sheet.check.bump-strip', { name, value: fmt(it.value), limit: fmt(it.limit) });
      case 'loft-strip': return t('sheet.check.loft-strip', { name, n: it.count, value: fmt(it.value), limit: fmt(it.limit) });
      case 'gusset': return t('sheet.check.gusset', { name, why: it.why || '' });
      case 'roll-radius': return t('sheet.check.roll-radius', { name, value: fmt(it.value), limit: fmt(it.limit) });   // MW.1430
      case 'roll-stretch': return t('sheet.check.roll-stretch', { name, value: fmt(it.value), limit: fmt(it.limit) });
      case 'no-relief': return t('sheet.check.no-relief', { name });
      case 'walls-clash': return t('sheet.check.walls-clash', { name });
      case 'flat-overlap': return t('sheet.check.flat-overlap');
      case 'flat-too-big': return t('sheet.check.flat-too-big', { value: it.value, limit: it.limit });
      default: return t('sheet.check.no-flat', { why: it.why || '' });
    }
  }
  const fixWords = (it) => (it.fix.key === 'r' ? t('sheet.check.fix.radius', { v: fmt(it.fix.value) }) : it.fix.key === 'length' ? t('sheet.check.fix.length', { v: fmt(it.fix.value) }) : t('sheet.check.fix.relief'));

  // ---------------------------------------------------------------- the card
  function numberBox(value, min, onSet, attr) {
    const i = el('input', { type: 'number', className: 'pc-input', min: String(min), step: 'any', 'aria-label': attr.label, ...attr.data });
    i.value = value === null || value === undefined ? '' : String(value);
    i.addEventListener('change', () => onSet(i.value === '' ? null : Number(i.value)));
    return i;
  }
  function limitsBlock() {
    const p = part(), lim = K.limitsOf(p), row = K.rowOf(lim);
    const sel = el('select', { className: 'pc-input', 'data-sheetcheck-row': '', 'aria-label': t('sheet.check.material') }, ...lim.rows.map((r, i) => el('option', { value: String(i), selected: i === lim.use }, r.name || t('sheet.check.row_n', { n: i + 1 }))));
    sel.addEventListener('change', () => setLimits(t('sheet.check.undo.limits'), (l) => { l.use = Number(sel.value); }));
    const field = (key, label, lo) => el('label', { className: 'pc-field' }, el('span', { className: 'k' }, label), numberBox(row[key], lo, (v) => {
      if (v === null || !Number.isFinite(v) || v < lo) { render(); return; }
      setLimits(t('sheet.check.undo.limits'), (l) => { l.rows[l.use][key] = v; });
    }, { label, data: { 'data-sheetcheck-factor': key } }));
    const wBox = numberBox(lim.stock?.w ?? null, 0.01, () => setStock(), { label: t('sheet.check.stock_w'), data: { 'data-sheetcheck-stock': 'w' } });
    const hBox = numberBox(lim.stock?.h ?? null, 0.01, () => setStock(), { label: t('sheet.check.stock_h'), data: { 'data-sheetcheck-stock': 'h' } });
    // the size counts when both boxes hold a number; both empty clears it; one alone waits for the other
    function setStock() {
      const num = (b) => (b.value === '' ? null : Number(b.value)), w = num(wBox), h = num(hBox);
      const good = (v) => v !== null && Number.isFinite(v) && v >= 0.01;
      if (good(w) && good(h)) setLimits(t('sheet.check.undo.limits'), (l) => { l.stock = { w, h }; });
      else if (w === null && h === null && K.limitsOf(part()).stock) setLimits(t('sheet.check.undo.limits'), (l) => { l.stock = null; });
    }
    const stockBox = (b) => b;
    return el('details', { className: 'pc-sheetcheck-limits', 'data-sheetcheck-limits': '', open: false },
      el('summary', {}, t('sheet.check.limits')),
      el('p', { className: 'pc-note', 'data-sheetcheck-warn': '' }, t('sheet.check.limits_note')),
      el('label', { className: 'pc-field' }, el('span', { className: 'k' }, t('sheet.check.material')), sel),
      field('r', t('sheet.check.f_radius'), 0), field('f', t('sheet.check.f_flange'), 0), field('h', t('sheet.check.f_hole'), 0),
      el('div', { className: 'pc-field' }, el('span', { className: 'k' }, t('sheet.check.stock')), stockBox(wBox), ' × ', stockBox(hBox)),
      el('p', { className: 'pc-note' }, t('sheet.check.stock_note')),
      el('label', { className: 'pc-field' }, el('span', { className: 'k' }, t('sheet.check.f_stretch')), numberBox(lim.stretch ?? STRETCH_LIMIT, 0, (v) => {   // MW.1430
        if (v === null || !Number.isFinite(v) || v < 0 || v > 1000) { render(); return; }
        setLimits(t('sheet.check.undo.limits'), (l) => { l.stretch = v; });
      }, { label: t('sheet.check.f_stretch'), data: { 'data-sheetcheck-stretch': '' } })));
  }
  function render() {
    if (!st.panel || !ctx.inModel()) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-sheetcheck', role: 'region', 'aria-label': t('sheet.check.title'), 'data-sheetcheck': '' }); ctx.stage.append(card); }
    const r = st.result;
    const head = el('div', { className: 'pc-measure-head' }, el('strong', {}, t('sheet.check.title')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-sheetcheck-close': '', onclick: () => close() }, t('ui.measure.close')));
    const kids = [head];
    if (r && !r.sheet) kids.push(el('p', { className: 'pc-note', 'data-sheetcheck-count': '' }, t('sheet.check.no_sheet')));
    else if (r) {
      const items = r.items;
      kids.push(el('p', { className: 'pc-note', 'data-sheetcheck-count': items.length ? String(items.length) : '0' },
        items.length ? t(items.length === 1 ? 'sheet.check.count_one' : 'sheet.check.count', { n: items.length }) : t('sheet.check.none')));
      for (const sev of ['error', 'warning']) {
        const idx = items.map((it, i) => i).filter((i) => items[i].severity === sev);
        if (!idx.length) continue;
        const ul = el('ul', { className: 'pc-checks-list', 'data-sheetcheck-list': sev });
        for (const i of idx) {
          const it = items[i];
          const li = el('li', { className: 'pc-checks-row is-' + (sev === 'error' ? 'broken' : 'stale') + (st.sel === i ? ' is-sel' : ''), 'data-sheetcheck-row-item': it.code, 'data-sheetcheck-index': String(i), tabindex: '0' },
            el('span', { className: 'pc-checks-text' }, el('span', { className: 'pc-checks-words' }, words(it)),
              ...(it.value !== null && it.limit !== null && typeof it.value === 'number' ? [el('small', { 'data-sheetcheck-numbers': '' }, t(it.code === 'roll-stretch' ? 'sheet.check.numbers_pct' : 'sheet.check.numbers', { value: fmt(it.value), limit: fmt(it.limit) }))] : []),
              ...(it.code === 'no-flat' && r.rip ? [el('small', {}, t('sheet.check.rip_hint'))] : [])));
          if (it.fix) {
            const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-sheetcheck-fix': it.fix.key }, fixWords(it));
            b.addEventListener('click', (e) => { e.stopPropagation(); fix(i); });
            li.append(b);
          }
          li.addEventListener('click', () => select(i));
          li.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === li) select(i); });
          ul.append(li);
        }
        kids.push(el('p', { className: 'pc-props-sub', 'data-sheetcheck-group': sev }, t('sheet.check.group.' + sev)), ul);
      }
    }
    kids.push(limitsBlock(),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-sheetcheck-run': '', onclick: () => { run(); render(); } }, t('sheet.check.run'))));
    const keep = card.querySelector('details')?.open;
    card.replaceChildren(...kids);
    if (keep) card.querySelector('details').open = true;
  }
  function close() { st.panel = false; ctx.view.setHighlight(null); render(); ctx.changed?.(); }
  function togglePanel() { st.panel = !st.panel; if (st.panel) run(); else ctx.view.setHighlight(null); render(); ctx.changed?.(); }

  return { state: st, get panelOpen() { return st.panel; }, togglePanel, refresh, redraw: render, reset, run, api: { fix, select, setLimits, get result() { return st.result; } } };
}
