/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-table-ui.js — 0.14 MW.493 lane 2: the Configurations… window of an assembly (UI; the table itself is asm-table.js).
 *   createTableUi(ctx) → { section() → [block for the assembly panel], open() }
 * ctx: el, asm (getter), btn, selectInput, commitAsm(label, fn), status, ask, download, renderAll.
 * Picking a row is one undo step (commitAsm). A typed cell that is refused stays as typed, is marked, and the row cannot be used until it is fixed.
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as TB from './asm-table.js';

export function createTableUi(ctx) {
  const { el } = ctx;
  const asm = () => ctx.asm;
  const st = { name: '', col: '', note: '' };

  const run = (label, fn) => { try { return { ok: true, value: ctx.commitAsm(label, fn) }; } catch (err) { ctx.status(err.message); st.note = err.message; return { ok: false, error: err }; } };
  const rowName = (id) => asm().table?.rows.find((r) => r.id === id)?.name || '';
  const usedNow = () => { const a = asm(); return a.table ? TB.rowInUse(a) : null; };

  /** What the status line says about the row in use. */
  const sayUse = () => { const u = usedNow(); ctx.status(u ? t('mw493.in_use', { name: rowName(u) }) : t('mw493.in_use_none')); };

  function section() {
    const a = asm(), u = usedNow();
    const out = [el('span', { className: 'pc-props-sub' }, t('mw493.title'))];
    out.push(el('div', { className: 'pc-actions' }, ctx.btn(t('mw493.open'), () => open(), 'pc-btn btn-line btn-xs-cc', { 'data-table-open': '' })));
    if (a.table?.rows.length) out.push(el('p', { className: 'pc-note', 'data-table-now': u || '' }, u ? t('mw493.in_use', { name: rowName(u) }) : t('mw493.in_use_none')));
    out.push(el('p', { className: 'pc-note' }, t('mw493.note')));
    return [el('div', { className: 'pc-block', 'data-table-block': '' }, ...out)];
  }

  const colChoices = () => {
    const a = asm(), list = [];
    for (const i of a.instances) {
      if (i.pat || i.mir || i.hs) continue;
      list.push([JSON.stringify({ kind: 'in', inst: i.id }), i.name + ' | ' + t('mw493.col_in')]);
      list.push([JSON.stringify({ kind: 'cfg', inst: i.id }), i.name + ' | ' + t('mw493.col_cfg')]);
    }
    for (const j of a.joints) for (const k of A.JOINT_DOF[j.type] || []) list.push([JSON.stringify({ kind: 'joint', joint: j.id, key: k }), j.name + ' | ' + k]);
    return list;
  };

  function open() {
    const body = el('div', { className: 'pc-table-win', 'data-table-window': '' });
    let closed = false;
    let drawing = false;
    const redraw = () => {
      if (closed || drawing) return;
      drawing = true;
      try {
        const f = document.activeElement;
        if (f && body.contains(f)) f.blur();   // a typed cell finishes first; the grid is then drawn once
        body.replaceChildren(...build());
      } finally { drawing = false; }
    };
    const edit = (label, fn, then) => { const r = run(label, fn); if (r.ok) { st.note = ''; then?.(r.value); } redraw(); };

    function build() {
      const a = asm(), tb = a.table || TB.newTable(), u = usedNow(), nodes = [];
      if (TB.groundOut(a)) nodes.push(el('p', { className: 'pc-note is-error', 'data-table-ground': '' }, t('mw493.ground_out')));
      if (st.note) nodes.push(el('p', { className: 'pc-note is-error', 'data-table-note': '' }, st.note));
      // the grid
      const bad = new Map();
      for (const r of tb.rows) for (const b of TB.checkTable(a, r.id)) bad.set(r.id + ':' + b.col, b);
      const head = el('tr', {}, el('th', { scope: 'col' }, t('mw493.col_name')),
        ...tb.cols.map((c) => el('th', { scope: 'col', 'data-table-col': c.id }, TB.colHeader(a, c), ' ',
          ctx.btn('×', () => edit(t('mw493.undo_edit'), () => TB.removeColumn(asm(), c.id)), 'pc-btn btn-line btn-xs-cc', { 'data-table-col-delete': c.id, title: t('mw493.delete_col'), 'aria-label': t('mw493.delete_col') + ': ' + TB.colHeader(a, c) }))),
        el('th', { scope: 'col' }, ''));
      const rowsEl = tb.rows.map((r) => {
        const name = el('input', { type: 'text', className: 'pc-input', value: r.name, maxLength: 60, 'data-table-row-name': r.id, 'aria-label': t('mw493.row_name') });
        name.addEventListener('change', () => edit(t('mw493.undo_edit'), () => TB.renameRow(asm(), r.id, name.value)));
        const cells = tb.cols.map((c) => {
          const v = r.cells[c.id], shown = v === undefined ? '' : c.kind === 'in' ? TB.inWord(v) : String(v);
          const b = bad.get(r.id + ':' + c.id);
          const inp = el('input', { type: 'text', className: 'pc-input' + (b ? ' is-error' : ''), value: shown, 'data-table-cell': r.id + ':' + c.id, 'aria-label': r.name + ' | ' + TB.colHeader(a, c), ...(b ? { title: b.reason, 'aria-invalid': 'true' } : {}) });
          inp.addEventListener('change', () => {
            edit(t('mw493.undo_edit'), () => TB.setCell(asm(), r.id, c.id, inp.value), () => {
              const why = TB.checkTable(asm(), r.id).find((x) => x.col === c.id);
              if (why) { st.note = t('mw493.cell_bad', { cell: why.cell, reason: why.reason }); ctx.status(st.note); }
            });
          });
          return el('td', {}, inp);
        });
        const use = ctx.btn(t('mw493.use'), () => useRow(r.id), 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-table-use': r.id });
        const del = ctx.btn(t('mw493.delete_row'), () => edit(t('mw493.undo_edit'), () => TB.deleteRow(asm(), r.id)), 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { 'data-table-row-delete': r.id });
        return el('tr', { 'data-table-row': r.id, ...(u === r.id ? { 'data-table-row-current': '' } : {}) },
          el('td', {}, name, u === r.id ? el('span', { className: 'pc-node-flag', 'data-table-flag': '' }, ' ' + t('mw493.row_marked')) : ''), ...cells, el('td', {}, use, ' ', del));
      });
      nodes.push(tb.rows.length ? el('div', { className: 'pc-table-scroll' }, el('table', { className: 'pc-bom', 'data-table-grid': '' }, el('thead', {}, head), el('tbody', {}, ...rowsEl))) : el('p', { className: 'pc-note' }, t('mw493.empty')));
      // add a row, add a column
      const nameIn = el('input', { type: 'text', className: 'pc-input', value: st.name, maxLength: 60, 'data-table-new-name': '', 'aria-label': t('mw493.row_name'), placeholder: t('mw493.row_name') });
      nameIn.addEventListener('input', () => { st.name = nameIn.value; });
      nodes.push(el('div', { className: 'pc-actions' }, nameIn,
        ctx.btn(t('mw493.add_row'), () => { const nm = st.name; edit(t('mw493.undo_edit'), () => TB.addRowFromNow(asm(), nm), (r) => { st.name = ''; ctx.status(t('mw493.in_use', { name: r.name })); }); }, 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-table-add-row': '' })));
      const choices = colChoices();
      const sel = ctx.selectInput([['', t('mw493.pick_col_none')], ...choices], st.col, (v) => { st.col = v; });
      sel.setAttribute('data-table-col-pick', ''); sel.setAttribute('aria-label', t('mw493.pick_col'));
      nodes.push(el('div', { className: 'pc-actions' }, sel,
        ctx.btn(t('mw493.add_col'), () => { if (!st.col) return; const spec = JSON.parse(st.col); st.col = ''; edit(t('mw493.undo_edit'), () => TB.addColumn(asm(), spec)); }, 'pc-btn btn-line btn-xs-cc', { 'data-table-add-col': '' })));
      // text in and out
      nodes.push(el('div', { className: 'pc-actions' },
        ctx.btn(t('mw493.copy'), copyTable, 'pc-btn btn-line btn-xs-cc', { 'data-table-copy': '' }),
        ctx.btn(t('mw493.paste'), pasteTable, 'pc-btn btn-line btn-xs-cc', { 'data-table-paste': '' }),
        ctx.btn(t('mw493.save_csv'), saveCsv, 'pc-btn btn-line btn-xs-cc', { 'data-table-csv': '' })));
      return nodes;
    }

    function useRow(id) {
      const name = rowName(id);
      edit(t('mw493.undo_use', { name }), () => TB.applyRow(asm(), id), () => ctx.status(t('mw493.using', { name })));
    }
    async function copyTable() {
      const text = TB.toCSV(asm(), '\t');
      try { await navigator.clipboard.writeText(text); } catch { /* the page may not be allowed the clipboard: the text is still saved below the grid */ }
      body.dataset.tableCopied = text;
      ctx.status(t('mw493.copied', { n: asm().table?.rows.length || 0 }));
    }
    async function pasteTable() {
      const area = el('textarea', { className: 'pc-input', rows: 8, 'data-table-paste-text': '', 'aria-label': t('mw493.paste_title') });
      const key = await ctx.ask({ title: t('mw493.paste_title'), body: el('div', {}, el('p', { className: 'pc-note' }, t('mw493.paste_hint')), area),
        buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mw493.paste_ok'), 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-table-paste-ok': '' }]] });
      if (key !== 'ok') return;
      let got = null;
      const r = run(t('mw493.undo_paste'), () => { got = TB.installCSV(asm(), area.value); return got; });
      if (r.ok) {
        const bads = [];
        for (const row of asm().table.rows) bads.push(...TB.checkTable(asm(), row.id));
        const first = bads[0] ? t('mw493.cell_bad', { cell: bads[0].cell, reason: bads[0].reason }) : got.problems[0] ? got.problems[0].cell + ': ' + got.problems[0].reason : '';
        st.note = bads.length || got.problems.length ? t('mw493.pasted_bad', { n: bads.length + got.problems.length, first }) : '';
        ctx.status(st.note || t('mw493.pasted', { n: got.rows.length }));
      }
      redraw();
    }
    function saveCsv() {
      const file = ((asm().name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly') + ' - configurations.csv';   // i18n-ignore: download file name
      ctx.download(TB.toCSV(asm(), ','), file, 'text/csv');
      ctx.status(t('mw493.saved_csv', { file }));
    }

    redraw();
    ctx.ask({ title: t('mw493.window', { name: asm().name }), wide: true, body, buttons: [['close', t('mw493.close'), 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-table-close': '' }]] }).then(() => { closed = true; ctx.renderAll(); sayUse(); });
  }
  return { section, open };
}
