/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-lines-ui.js (MW.1765): Edit lines on a selected drawing view. Lines light up under the pointer, a click or a dragged
 * box picks them (Shift adds), and the panel hides them, colors them or clears the choice; a choice whose edge is gone is listed
 * and can be cleared. One undo step per action. The store and the matching are drawing-lines.js; nothing marked here is exported.
 */
import * as LN from './drawing-lines.js';
import * as C from './drawing-color.js';
import { setLayout } from './drawing-model.js';
import { namer, edgeLabel } from './topo-names.js';
import { el, swapChildren } from './ui-util.js';
import { t } from './i18n.js';

const PICK_PX = 7;

export function mountDrawingLines({ ctx, ui, btn, status, commitDrawing, drawingOf, composeShow, renderProps, updateTools, viewWord }) {
  const st = () => ctx.drawingState;
  const on = () => st()?.tool === 'editlines';
  const view = () => st().lines.view;

  function start(id) {
    if (!st()?.sheet?.maps?.[id]) return;
    Object.assign(st(), { tool: 'editlines', lines: { view: id, picked: [], under: [], hover: null }, sel: null, view: null, also: [], pts: null, pend: null, attach: null });
    composeShow(); updateTools(); renderProps();
    status(t('mw1765.status'), true);
    ctx.sheetView.svg.focus({ preventScroll: true });
  }
  function stop() {
    if (!on()) return;
    const id = view();
    st().tool = null; st().lines = null; st().view = st().sheet?.maps?.[id] ? id : null;
    ctx.sheetView.setOver(null);
    composeShow(); updateTools(); renderProps(); status('', true);
  }

  /** What composeSheet is asked for while the tool is on. */
  const composeOpts = () => (on() ? { editLines: view() } : {});

  const own = (d = drawingOf()) => d.layout?.[view()]?.lines || [];
  const linectx = () => st().sheet?.lineContext || null;
  const distance = (x, y, s) => {
    const dx = s[2] - s[0], dy = s[3] - s[1], L = dx * dx + dy * dy, k = L > 0 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / L)) : 0;
    return Math.hypot(x - s[0] - dx * k, y - s[1] - dy * k);
  };
  /** The drawn pieces near a sheet point, nearest first. */
  function near(x, y) {
    const tol = PICK_PX / ctx.sheetView.view.k;
    return (st().sheet?.linePieces || []).map((q) => ({ q, d: distance(x, y, q.s) })).filter((h) => h.d <= tol).sort((a, b) => a.d - b.d);
  }
  const has = (list, key) => list.some((k) => LN.sameLine(k, key, linectx()));
  /** The keys under a sheet point: the one a click takes first, then the others lying on it. */
  function keysUnder(x, y) {
    const hits = near(x, y), keys = [], map = st().sheet?.maps?.[view()];
    for (const h of hits) {
      if (h.d > hits[0].d + 0.3) break;
      const g = h.q.g, m = [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2];
      let at = m;   // the point of the piece under the pointer, in view coordinates
      const a = map.toSheet(g[0], g[1]), b = map.toSheet(g[2], g[3]), L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      if (L > 0) { const k = Math.max(0.02, Math.min(0.98, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L)); at = [g[0] + (g[2] - g[0]) * k, g[1] + (g[3] - g[1]) * k]; }
      for (const key of LN.keysAt(g, h.q.t, linectx(), at)) if (!has(keys, key)) keys.push(key);
    }
    return keys.slice(0, 12);
  }

  /** The sheet segments of the lines `keys` name. */
  function segsOf(keys) {
    const c = linectx(), map = st().sheet?.maps?.[view()];
    if (!c || !map || !keys.length) return [];
    const resolved = LN.resolveChoices(keys.map((key) => ({ key })), c), out = [];
    for (const q of st().sheet.linePieces) for (const [g, choice] of LN.cutByChoices(q.g, q.t, resolved, c)) {
      if (choice) for (const p of map.split([g])) out.push([...map.toSheet(p[0], p[1]), ...map.toSheet(p[2], p[3])]);
    }
    return out;
  }
  function paint() {
    if (!on() || !st().sheet?.linePieces) return;
    const L = st().lines;
    ctx.sheetView.setOver([
      { what: 'hidden', segs: st().sheet.linePieces.filter((q) => q.hidden).map((q) => q.s), color: '#777777', width: 1.2, opacity: 0.45, dash: '4 3' },
      { what: 'picked', segs: segsOf(L.picked), color: '#e0701a', width: 5, opacity: 0.6 },
      { what: 'hover', segs: L.hover ? segsOf([L.hover]) : [], color: '#1a7ce0', width: 4, opacity: 0.55 },
    ]);
  }
  function move(x, y) {
    if (!on() || !linectx()) return;
    const key = keysUnder(x, y)[0] || null, L = st().lines;
    const sig = key ? LN.keyText(key) : '';
    if (sig === L.hoverSig) return;
    L.hoverSig = sig; L.hover = key;
    paint();
  }
  function click(x, y, e) {
    if (!linectx()) return;
    const keys = keysUnder(x, y), L = st().lines, add = !!(e?.shiftKey || e?.ctrlKey || e?.metaKey);
    if (!keys.length) { if (!add) { L.picked = []; L.under = []; } } else {
      const key = keys[0];
      if (add) L.picked = has(L.picked, key) ? L.picked.filter((k) => !LN.sameLine(k, key, linectx())) : [...L.picked, key];
      else L.picked = [key];
      L.under = keys.length > 1 ? keys : [];
    }
    paint(); renderProps();
  }
  function box(a, b, add) {
    const L = st().lines, x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    let picked = add ? [...L.picked] : [], done = segsOf(picked);
    const seen = new Set(done.map((s) => s.join()));
    for (const q of st().sheet?.linePieces || []) {
      if (!inside(q.s[0], q.s[1]) || !inside(q.s[2], q.s[3]) || seen.has(q.s.join())) continue;
      const key = LN.keysAt(q.g, q.t, linectx())[0];
      if (!key || has(picked, key)) continue;
      picked.push(key);
      for (const s of segsOf([key])) seen.add(s.join());
      if (picked.length >= LN.MAX_LINE_CHOICES) break;
    }
    L.picked = picked; L.under = [];
    paint(); renderProps();
  }

  function write(label, fn) {
    const id = view();
    commitDrawing(label, (d) => {
      const list = JSON.parse(JSON.stringify(d.layout?.[id]?.lines || []));
      const next = fn(list);
      setLayout(d, id, { lines: next.length ? next.slice(0, LN.MAX_LINE_CHOICES) : null });
    });
    renderProps();
  }
  /** Hide or color the picked lines (patch), or take their choices back (null). */
  function apply(patch) {
    const L = st().lines, c = linectx();
    if (!L.picked.length) { status(t('mw1765.pick_first')); return; }
    if (patch && L.picked.length + own().length > LN.MAX_LINE_CHOICES) { status(t('mw1765.too_many', { n: LN.MAX_LINE_CHOICES })); return; }
    write(t(!patch ? 'mw1765.undo_clear' : patch.hide ? 'mw1765.undo_hide' : 'mw1765.undo_color'), (list) => {
      for (const key of L.picked) {
        const i = list.findIndex((q) => LN.sameLine(q.key, key, c));
        if (!patch) { if (i >= 0) list.splice(i, 1); continue; }
        const now = i >= 0 ? list[i] : { key };
        const next = { key: now.key, ...(patch.hide || (now.hide && !patch.color) ? { hide: true } : {}), ...(patch.color ? { color: patch.color } : now.color ? { color: now.color } : {}) };
        if (i >= 0) list[i] = next; else list.push(next);
      }
      return list;
    });
  }

  function nameOf(key) {
    if (key.faces) return edgeLabel(namer(ctx.part), key);
    return t('mw1765.outline', { len: String(Number(key.n.toFixed(2))), kind: t('mw1765.kind_' + key.t) });
  }

  /** The panel while the tool is on → { head, out }. */
  function panel() {
    const L = st().lines, id = view(), list = own(), lost = st().sheet?.lineChoices?.[id]?.lost || [];
    const sm = 'pc-btn btn-line btn-xs-cc';
    const out = [el('p', { className: 'pc-note' }, t('mw1765.note'))];
    if (ctx.asm) out.push(el('p', { className: 'pc-note', dataset: { linesAsm: '1' } }, t('mw1765.asm_note')));
    out.push(el('p', { className: 'pc-props-sub', dataset: { linesPicked: String(L.picked.length) } }, t('mw1765.picked', { n: L.picked.length })));
    const swatches = C.PALETTE.map(([name, hex]) => {
      const dot = el('span', { 'aria-hidden': 'true' });
      dot.style.cssText = 'display:inline-block;width:1em;height:1em;border-radius:50%;border:1px solid var(--ink-2);vertical-align:-.15em;background:' + (hex || '#000000');
      const b = btn('', () => apply({ color: hex || '#000000' }), sm, { title: t('draw.color.' + name), dataset: { lineColor: name } });
      b.setAttribute('aria-label', t('draw.color.' + name));
      b.append(dot);
      return b;
    });
    const custom = el('input', { type: 'color', value: '#c0161c', dataset: { lineColorCustom: '1' } });
    custom.setAttribute('aria-label', t('draw.color.custom'));
    custom.addEventListener('change', () => { const hex = C.readColor(custom.value); apply({ color: hex || '#000000' }); });
    out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('mw1765.hide'), () => apply({ hide: true }), sm, { dataset: { lineHide: '1' } }), btn(t('mw1765.clear'), () => apply(null), sm, { dataset: { lineClear: '1' } })),
      el('div', { className: 'pc-block pc-actions' }, ...swatches, el('label', { className: 'pc-check' }, custom, t('draw.color.custom'))));
    if (L.under.length > 1) {
      out.push(el('div', { className: 'pc-block', dataset: { linesUnder: String(L.under.length) } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('mw1765.under')),
        el('ul', { className: 'pc-list' }, ...L.under.map((k) => {
          const b = btn(nameOf(k), () => { L.picked = [k]; paint(); renderProps(); }, 'pc-linkbtn');
          b.setAttribute('aria-pressed', String(has(L.picked, k)));
          b.addEventListener('mouseenter', () => { L.hover = k; L.hoverSig = LN.keyText(k); paint(); });
          return el('li', {}, b);
        }))));
    }
    if (lost.length) {
      out.push(el('div', { className: 'pc-block', dataset: { linesLost: String(lost.length) } }, el('p', { className: 'pc-msg is-error' }, t('mw1765.lost', { n: lost.length })),
        el('ul', { className: 'pc-list' }, ...lost.map((i) => list[i] && el('li', {}, nameOf(list[i].key) + ' (' + t(list[i].hide ? 'mw1765.was_hidden' : 'mw1765.was_colored') + ')')).filter(Boolean)),
        el('div', { className: 'pc-actions' }, btn(t('mw1765.clear_lost'), () => write(t('mw1765.undo_lost'), (all) => all.filter((_, i) => !lost.includes(i))), sm, { dataset: { linesClearLost: '1' } }))));
    }
    out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('mw1765.show_all'), () => write(t('mw1765.undo_show_all'), () => []), sm, { dataset: { linesShowAll: String(list.length) } }), btn(t('app.btn.done'), () => stop(), sm, { dataset: { linesDone: '1' } })));
    return { head: t('mw1765.head', { view: viewWord(id) }), out };
  }

  /** The button in the panel of the selected view. */
  const viewBlock = (id) => el('div', { className: 'pc-block', dataset: { editLinesBlock: '1' } },
    el('div', { className: 'pc-actions' }, btn(t('mw1765.edit_lines'), () => start(id), 'pc-btn btn-line btn-xs-cc', { dataset: { editLines: '1' } })),
    drawingOf().layout?.[id]?.lines?.length ? el('p', { className: 'pc-note' }, t('mw1765.has_choices', { n: drawingOf().layout[id].lines.length })) : '');

  function key(e) {
    if (!on()) return false;
    if (e.key === 'Escape') { stop(); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') { apply({ hide: true }); return true; }
    return false;
  }
  /** After a compose: the marks again; the tool ends when its view is no longer on the sheet. */
  function after() {
    if (!on()) { if (ctx.sheetView?.over) ctx.sheetView.setOver(null); return; }
    if (!st().sheet?.maps?.[view()]) { st().tool = null; st().lines = null; ctx.sheetView.setOver(null); updateTools(); return; }
    paint();
  }

  return { on, start, stop, composeOpts, move, click, box, key, panel, viewBlock, after };
}
