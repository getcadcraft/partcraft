/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hole-inspect-ui.js — the Inspect holes card: the table of the part's holes (hole-inspect.js), a click that highlights one, the
 * stages under each row, Same as, two selected holes compared stage by stage, and Save as CSV. UI module; the collection is DOM-free and Node-tested.
 *
 *   createHoleInspect(ctx) → { state, togglePanel(), refresh(), reset(), redraw() }
 *   ctx = { view, el, stage, status, part() → part, regen() → rebuild, inModel(), changed(), download(data, name, type), fileBase() }
 */
import { inspectHoles, holeCsv } from './hole-inspect.js';
import { compareStages } from './hole-stages.js';
import * as DU from './drawing-units.js';
import { t } from './i18n.js';

export function createHoleInspect(ctx) {
  const { el } = ctx;
  const st = { panel: false, sel: null, sel2: null, open: new Set(), rows: null, regen: null, part: null };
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

  // ---------------------------------------------------------------- stages
  const stageKind = (s) => {
    let w = t('holes.stage.' + s.kind);
    if (s.angle) w += ' ' + s.angle + '°';
    if (s.thread) w += ' ' + s.thread + (s.hand ? ', ' + t('holes.hand.' + s.hand) : '');
    return w;
  };
  const stageDia = (s) => (s.kind === 'nut' ? t('holes.stage.across_flats', { d: len(s.d) }) : len(s.d));
  const stageDepth = (s) => (s.through ? t('holes.stage.through', { depth: len(s.depth) }) : len(s.depth));
  const stageName = (s) => t('holes.stage.named', { kind: stageKind(s), d: stageDia(s) });
  const signed = (v, text) => (v > 0 ? '+' : '−') + text;
  const diffWords = (d) => (d.what === 'dia' || d.what === 'depth' ? t('holes.diff.' + d.what, { by: signed(d.by, len(Math.abs(d.by)) + (mark() ? ' ' + mark() : '')) })
    : d.what === 'angle' ? t('holes.diff.angle', { by: signed(d.by, String(+Math.abs(d.by).toFixed(1))) }) : t('holes.diff.' + d.what));

  const stageHead = () => [t('holes.col.kind'), withMark(t('holes.col.dia')), withMark(t('holes.col.depth')), withMark(t('holes.col.from'))];
  function stageTable(r) {
    return el('table', { className: 'pc-holes-table pc-holes-sub' }, el('thead', {}, el('tr', {}, ...stageHead().map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, ...r.stages.map((s) => el('tr', { 'data-hole-stage': s.kind }, ...[stageKind(s), stageDia(s), stageDepth(s), len(s.from)].map((v) => el('td', {}, v))))));
  }
  /** The two selected holes' stage lists side by side, each stage that differs marked. */
  function compareBox(a, b) {
    const side = (s) => (s ? [el('span', {}, stageName(s)), el('small', {}, t('holes.compare.size', { depth: stageDepth(s), from: len(s.from) }))] : ['—']);
    const pairs = compareStages(a.stages, b.stages);
    const lines = pairs.map((p) => {
      const words = !p.a ? [t('holes.diff.lacks', { n: a.n, stage: stageName(p.b) })] : !p.b ? [t('holes.diff.lacks', { n: b.n, stage: stageName(p.a) })]
        : p.diff.length ? p.diff.map(diffWords) : [];
      return el('tr', { className: words.length ? 'is-diff' : '', 'data-compare-stage': words.length ? 'differs' : 'same' },
        el('td', {}, ...side(p.a)), el('td', {}, ...side(p.b)), el('td', {}, words.join(', ') || t('holes.diff.none')));
    });
    return el('div', { className: 'pc-holes-compare', 'data-holes-compare': '' },
      el('strong', {}, t('holes.compare.title', { a: a.n, b: b.n })),
      el('table', { className: 'pc-holes-table pc-holes-sub' }, el('thead', {}, el('tr', {},
        ...[t('holes.compare.hole', { n: a.n }), t('holes.compare.hole', { n: b.n }), t('holes.compare.difference')].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...lines)));
  }
  /** The saved file's columns after today's: how many stages, Same as, and each stage up to the most any hole has. */
  function csvTable(rows) {
    const most = Math.max(...rows.map((r) => r.stages.length));
    const head = [...header(), t('holes.col.stages'), t('holes.col.same')];
    for (let k = 1; k <= most; k++) head.push(...stageHead().map((h) => t('holes.csv.stage_col', { n: k, what: h })));
    const body = rows.map((r) => {
      const line = [...cells(r), String(r.stages.length), r.same];
      for (let k = 0; k < most; k++) { const s = r.stages[k]; line.push(...(s ? [stageKind(s), stageDia(s), stageDepth(s), len(s.from)] : ['', '', '', ''])); }
      return line;
    });
    return [head, body];
  }

  function collect() {
    const p = ctx.part(), r = ctx.regen();
    if (st.regen === r && st.part === p && st.rows) return st.rows;
    st.regen = r; st.part = p;
    st.rows = r?.mesh ? inspectHoles(p, r) : null;
    return st.rows;
  }

  // ---------------------------------------------------------------- showing one hole
  function clearMark() { if (marked) { ctx.view.setMarks?.(null); marked = false; } }
  /** Each hole's own surfaces, and a ring at each end drawn over the part so a hole seen end on still shows. */
  function highlight(list) {
    ctx.view.setMarks?.(null); marked = false;
    const picked = list.filter(Boolean);
    if (!picked.length) return;
    ctx.view.setHighlight(null);
    const N = 48, segs = new Float32Array(picked.length * N * 12);
    picked.forEach((r, m) => {
      const a = r.d;
      let x = Math.abs(a[0]) < 0.9 ? [0, a[2], -a[1]] : [-a[2], 0, a[0]];
      x = x.map((v) => v / Math.hypot(...x));
      const y = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]];
      [r.lo, r.hi].forEach((h, e) => {
        for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {
          const th = 2 * Math.PI * (i + k) / N;
          for (let c = 0; c < 3; c++) segs[((m * 2 + e) * N + i) * 6 + k * 3 + c] = r.o[c] + a[c] * h + r.reach * (Math.cos(th) * x[c] + Math.sin(th) * y[c]);
        }
      });
    });
    const view = ctx.view, data = { edgeSegs: segs, segEdge: new Int32Array(picked.length * N * 2) };
    view.marks = [view.swapOverlay(null, { kind: 'edges', edges: [0], data }, view.colors.pick, -5)];
    const tris = picked.flatMap((r) => r.tris);
    if (tris.length) view.marks.push(view.swapOverlay(null, { tris }, view.colors.pick, -4));
    marked = true;
    view.render();
  }
  const selected = () => [st.rows?.[st.sel - 1], st.rows?.[st.sel2 - 1]];
  /** A click picks one hole; with Ctrl, Command or Shift it picks (or drops) a second one to compare. */
  function select(n, second = false) {
    if (second && st.sel && st.sel !== n) st.sel2 = st.sel2 === n ? null : n;
    else { st.sel = n; st.sel2 = null; }
    highlight(selected());
    renderCard();
    card?.querySelector(`[data-hole-row="${n}"]`)?.focus();
  }
  function setOpen(list) {
    st.open = new Set(list);
    renderCard();
  }

  function saveCsv() {
    const rows = collect();
    if (!rows?.length) return;
    const name = t('holes.csv.name', { name: ctx.fileBase() || 'part' });
    ctx.download(holeCsv(...csvTable(rows)), name, 'text/csv;charset=utf-8');
    ctx.status(t('holes.csv.saved', { file: name, n: rows.length }));
  }

  // ---------------------------------------------------------------- the card
  function close() { st.panel = false; st.sel = st.sel2 = null; st.open.clear(); renderCard(); ctx.changed?.(); }
  function togglePanel() { if (st.panel) { close(); return; } st.panel = true; st.rows = null; renderCard(); ctx.changed?.(); }
  function renderCard() {
    if (!st.panel || !ctx.inModel()) { card?.remove(); card = null; clearMark(); return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-holes', role: 'region', 'aria-label': t('holes.title'), 'data-holes': '' }); ctx.stage.append(card); }
    const rows = collect();
    const small = (attrs, onclick, label) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', ...attrs, onclick }, label);
    const head = el('div', { className: 'pc-measure-head' }, el('strong', { 'data-holes-count': String(rows?.length ?? 0) }, t('holes.count', { n: rows?.length ?? 0 })),
      el('span', { className: 'pc-holes-tools' },
        small({ 'data-holes-open-all': '', disabled: !rows?.length }, () => setOpen(rows.map((r) => r.n)), t('holes.open_all')),
        small({ 'data-holes-close-all': '', disabled: !rows?.length }, () => setOpen([]), t('holes.close_all')),
        small({ 'data-holes-close': '' }, close, t('ui.measure.close'))));
    const body = el('tbody', {});
    for (const r of rows || []) {
      const c = cells(r), note = c.pop(), picked = st.sel === r.n || st.sel2 === r.n, open = st.open.has(r.n);
      const arrow = el('button', { type: 'button', className: 'pc-holes-arrow', 'data-hole-open': String(r.n), 'aria-expanded': String(open), 'aria-label': t('holes.stages_of', { n: r.n }) }, open ? '▾' : '▸');
      arrow.addEventListener('click', (e) => { e.stopPropagation(); if (open) st.open.delete(r.n); else st.open.add(r.n); renderCard(); card?.querySelector(`[data-hole-open="${r.n}"]`)?.focus(); });
      arrow.addEventListener('keydown', (e) => e.stopPropagation());   // Enter and Space press the arrow, not the row
      const tr = el('tr', { className: picked ? 'is-sel' : '', tabindex: '0', 'data-hole-row': String(r.n), 'aria-selected': String(picked) },
        ...c.map((v, i) => {
          if (i === 0) return el('td', { title: t('holes.compare.how') }, v, arrow);
          if (i === 1) return el('td', r.stages.length > 1 ? { title: v, 'data-hole-kind': '' } : {}, r.stages.length > 1 ? t('holes.stages_count', { n: r.stages.length }) : v,
            ...(r.steps.length > 1 ? [el('small', { 'data-hole-steps': '' }, r.feature)] : []));
          return el('td', {}, v, ...(i === 6 && note ? [el('small', { 'data-hole-note': '' }, note)] : []));
        }), el('td', { 'data-hole-same': '' }, r.same));
      tr.addEventListener('click', (e) => select(r.n, e.ctrlKey || e.metaKey || e.shiftKey));
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(r.n, e.ctrlKey || e.metaKey || e.shiftKey); }
        else if ((e.key === 'ArrowDown' && r.n < rows.length) || (e.key === 'ArrowUp' && r.n > 1)) { e.preventDefault(); e.stopPropagation(); select(r.n + (e.key === 'ArrowDown' ? 1 : -1)); }
      });
      body.append(tr);
      if (open) body.append(el('tr', { className: 'pc-holes-stages', 'data-hole-stages': String(r.n) }, el('td', { colspan: String(c.length + 1) }, stageTable(r))));
    }
    const table = el('table', { className: 'pc-holes-table' }, el('thead', {}, el('tr', {}, ...[...header().slice(0, -1), t('holes.col.same')].map((h) => el('th', { scope: 'col' }, h)))), body);
    const [a, b] = selected();
    const actions = el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-holes-csv': '', disabled: !rows?.length, onclick: saveCsv }, t('holes.csv.save')));
    card.replaceChildren(head, rows?.length ? el('div', { className: 'pc-holes-scroll' }, table) : el('p', { className: 'pc-note', 'data-holes-empty': '' }, t(rows ? 'holes.empty' : 'holes.wait')),
      ...(a && b ? [compareBox(a, b)] : []),
      el('p', { className: 'pc-note', 'data-holes-not-listed': '' }, t('holes.not_listed')), actions);
  }

  /** After a rebuild or an undo: the list is made again; the highlight follows the row, or goes with it. */
  function refresh() {
    if (!st.panel) return;
    st.rows = null;
    collect();
    if (st.sel && !st.rows?.[st.sel - 1]) st.sel = st.sel2 = null;
    if (st.sel2 && !st.rows?.[st.sel2 - 1]) st.sel2 = null;
    renderCard();
    if (card && st.sel) highlight(selected());
  }
  function reset() { st.rows = null; st.sel = st.sel2 = null; st.open.clear(); st.regen = null; st.part = null; }

  return { state: st, get panelOpen() { return st.panel; }, togglePanel, refresh, reset, redraw: renderCard };
}
