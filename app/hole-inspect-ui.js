/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hole-inspect-ui.js — the Inspect holes card: the table of the part's holes (hole-inspect.js), a click that highlights one, and
 * Save as CSV. UI module; the collection is DOM-free and Node-tested.
 *
 *   createHoleInspect(ctx) → { state, togglePanel(), refresh(), reset(), redraw() }
 *   ctx = { view, el, stage, status, part() → part, regen() → rebuild, inModel(), changed(), download(data, name, type), fileBase() }
 */
import { inspectHoles, holeCsv } from './hole-inspect.js';
import * as DU from './drawing-units.js';
import { t } from './i18n.js';

export function createHoleInspect(ctx) {
  const { el } = ctx;
  const st = { panel: false, sel: null, rows: null, regen: null, part: null };
  let card = null, marked = false;

  const units = () => DU.plain(ctx.part()?.sizeUnits);
  const len = (v) => (units() ? DU.figure(v, units()) : String(Number(v.toFixed(3))));
  const mark = () => { const u = units(); return u?.unit === 'ftin' ? '' : DU.markFor(u); };
  const withMark = (label) => (mark() ? `${label} (${mark()})` : label);

  const header = () => ['n', 'kind', 'dia', 'depth', 'far', 'thread', 'hand', 'note'].map((k) => (k === 'dia' || k === 'depth' ? withMark(t('holes.col.' + k)) : t('holes.col.' + k)));
  function kindWords(r) {
    let s = t('holes.kind.' + r.kind);
    if (r.cbore) s += ' ' + t('holes.cbore_size', { d: len(r.cbore.d), depth: len(r.cbore.depth) });
    if (r.csink) s += ' ' + t('holes.csink_size', { d: len(r.csink.d), angle: r.csink.angle });
    return s;
  }
  const farWords = (r) => (!r.far ? t('holes.far.none') : r.far.type === 'cbore' ? t('holes.far.cbore', { d: len(r.far.d), depth: len(r.far.depth) }) : t('holes.far.csink', { d: len(r.far.d), angle: r.far.angle }));
  const threadWords = (r) => (!r.thread ? t('holes.far.none') : r.threadDepth ? t('holes.thread_deep', { name: r.thread, depth: len(r.threadDepth) }) : r.thread);
  const cells = (r) => [String(r.n), kindWords(r), len(r.dia), r.depth === null || r.depth === undefined ? t('holes.through') : len(r.depth), farWords(r), threadWords(r),
    r.hand ? t('holes.hand.' + r.hand) : t('holes.far.none'), r.notes.map((c) => t('holes.note.' + c)).join(' ')];

  function collect() {
    const p = ctx.part(), r = ctx.regen();
    if (st.regen === r && st.part === p && st.rows) return st.rows;
    st.regen = r; st.part = p;
    st.rows = r?.mesh ? inspectHoles(p, r) : null;
    return st.rows;
  }

  // ---------------------------------------------------------------- showing one hole
  function clearMark() { if (marked) { ctx.view.setMarks?.(null); marked = false; } }
  /** The hole's own surfaces, and a ring at each end drawn over the part so a hole seen end on still shows. */
  function highlight(r) {
    ctx.view.setMarks?.(null); marked = false;
    if (!r) return;
    ctx.view.setHighlight(null);
    const N = 48, segs = new Float32Array(N * 12), a = r.d;
    let x = Math.abs(a[0]) < 0.9 ? [0, a[2], -a[1]] : [-a[2], 0, a[0]];
    x = x.map((v) => v / Math.hypot(...x));
    const y = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]];
    [r.lo, r.hi].forEach((h, e) => {
      for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {
        const th = 2 * Math.PI * (i + k) / N;
        for (let c = 0; c < 3; c++) segs[(e * N + i) * 6 + k * 3 + c] = r.o[c] + a[c] * h + r.reach * (Math.cos(th) * x[c] + Math.sin(th) * y[c]);
      }
    });
    const view = ctx.view, data = { edgeSegs: segs, segEdge: new Int32Array(N * 2) };
    view.marks = [view.swapOverlay(null, { kind: 'edges', edges: [0], data }, view.colors.pick, -5)];
    if (r.tris.length) view.marks.push(view.swapOverlay(null, { tris: r.tris }, view.colors.pick, -4));
    marked = true;
    view.render();
  }
  function select(n) {
    st.sel = n;
    highlight(st.rows?.[n - 1] || null);
    renderCard();
    card?.querySelector(`[data-hole-row="${n}"]`)?.focus();
  }

  function saveCsv() {
    const rows = collect();
    if (!rows?.length) return;
    const name = t('holes.csv.name', { name: ctx.fileBase() || 'part' });
    ctx.download(holeCsv(header(), rows.map(cells)), name, 'text/csv;charset=utf-8');
    ctx.status(t('holes.csv.saved', { file: name, n: rows.length }));
  }

  // ---------------------------------------------------------------- the card
  function close() { st.panel = false; st.sel = null; renderCard(); ctx.changed?.(); }
  function togglePanel() { if (st.panel) { close(); return; } st.panel = true; st.rows = null; renderCard(); ctx.changed?.(); }
  function renderCard() {
    if (!st.panel || !ctx.inModel()) { card?.remove(); card = null; clearMark(); return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-holes', role: 'region', 'aria-label': t('holes.title'), 'data-holes': '' }); ctx.stage.append(card); }
    const rows = collect();
    const head = el('div', { className: 'pc-measure-head' }, el('strong', { 'data-holes-count': String(rows?.length ?? 0) }, t('holes.count', { n: rows?.length ?? 0 })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-holes-close': '', onclick: close }, t('ui.measure.close')));
    const body = el('tbody', {});
    for (const r of rows || []) {
      const c = cells(r), note = c.pop();
      const tr = el('tr', { className: st.sel === r.n ? 'is-sel' : '', tabindex: '0', 'data-hole-row': String(r.n), 'aria-selected': String(st.sel === r.n) },
        ...c.map((v, i) => el('td', {}, v, ...(i === 6 && note ? [el('small', { 'data-hole-note': '' }, note)] : []))));
      tr.addEventListener('click', () => select(r.n));
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(r.n); }
        else if ((e.key === 'ArrowDown' && r.n < rows.length) || (e.key === 'ArrowUp' && r.n > 1)) { e.preventDefault(); e.stopPropagation(); select(r.n + (e.key === 'ArrowDown' ? 1 : -1)); }
      });
      body.append(tr);
    }
    const table = el('table', { className: 'pc-holes-table' }, el('thead', {}, el('tr', {}, ...header().slice(0, -1).map((h) => el('th', { scope: 'col' }, h)))), body);
    const actions = el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-holes-csv': '', disabled: !rows?.length, onclick: saveCsv }, t('holes.csv.save')));
    card.replaceChildren(head, rows?.length ? el('div', { className: 'pc-holes-scroll' }, table) : el('p', { className: 'pc-note', 'data-holes-empty': '' }, t(rows ? 'holes.empty' : 'holes.wait')),
      el('p', { className: 'pc-note', 'data-holes-not-listed': '' }, t('holes.not_listed')), actions);
  }

  /** After a rebuild or an undo: the list is made again; the highlight follows the row, or goes with it. */
  function refresh() {
    if (!st.panel) return;
    st.rows = null;
    renderCard();
    if (st.sel && !st.rows?.[st.sel - 1]) st.sel = null;
    if (card && st.sel) highlight(st.rows[st.sel - 1]);
  }
  function reset() { st.rows = null; st.sel = null; st.regen = null; st.part = null; }

  return { state: st, get panelOpen() { return st.panel; }, togglePanel, refresh, reset, redraw: renderCard };
}
