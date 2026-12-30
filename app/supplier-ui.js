/* SPDX-License-Identifier: Apache-2.0 */
/**
 * supplier-ui.js (0.16 MW.1774): in the assembly's bill of materials, Load CSV (supplier order numbers), Fill from my
 * supplier tables, and Order list with its print page. The logic is supplier-numbers.js.
 *
 *   createSupplierUi(ctx) → { actions() → [button…] }
 */
import { t } from './i18n.js';
import { bomRows } from './bom.js';
import * as SN from './supplier-numbers.js';

const CANCEL = 'pc-btn btn-line btn-xs-cc', PRIMARY = 'pc-btn btn-plot btn-xs-cc is-primary', LINE = 'pc-btn btn-line btn-xs-cc';
const LABEL = { orderNo: 'mw1774.order_no', supplier: 'pnum.supplier', number: 'ui.asm.part.number', name: 'ui.asm.bom.name', description: 'ui.asm.part.description', std: 'mw1774.col.std' };
const SHOWN = 100;   // lines of a list drawn in a window

/** The text of a chosen file: UTF-8, or Windows-1252 when it is not (a spreadsheet's plain CSV). */
export async function fileText(file) {
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export function createSupplierUi(ctx) {
  const { el } = ctx;
  const asm = () => ctx.asm;
  const rows = () => bomRows(asm(), ctx.builds, { extra: true });
  const assemblyName = () => asm().name || 'assembly';   // i18n-ignore: download file name
  const rowName = (r) => [r.number, r.name].filter(Boolean).join(' · ') || t('mw1012.own_mark');
  const button = (label, fn, data = {}) => { const b = el('button', { type: 'button', className: LINE, ...data }, label); b.addEventListener('click', fn); return b; };
  const table = (head, body, data = {}) => el('div', { style: 'overflow-x:auto' }, el('table', { className: 'pc-bom', ...data }, ...(head ? [el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h))))] : []), el('tbody', {}, ...body.map((cells) => el('tr', {}, ...cells.map((c) => el('td', {}, c)))))));

  // ---------------------------------------------------------------- what a matching found
  const candidate = (c) => [c.orderNo, c.supplier, c.name || c.number || c.description || c.std].filter(Boolean).join(' · ');
  function list(key, words, items, line) {
    if (!items.length) return [];
    return [el('p', { className: 'pc-props-sub' }, words),
      el('ul', { className: 'pc-list', 'data-so-list': key }, ...items.slice(0, SHOWN).map((r) => el('li', {}, line(r))), ...(items.length > SHOWN ? [el('li', {}, t('mw1774.more', { n: items.length - SHOWN }))] : []))];
  }
  function report(results) {
    const of = (s) => results.filter((r) => r.state === s);
    const fill = of('fill'), same = of('same'), differs = of('differs'), multi = of('multi'), none = of('none');
    return [el('p', { className: 'pc-note', role: 'status', 'data-so-counts': '' }, t('mw1774.counts', { fill: fill.length, same: same.length, differs: differs.length, multi: multi.length, none: none.length })),
      ...list('fill', t('mw1774.list.fill'), fill, (r) => `${rowName(r.row)} → ${r.entry.orderNo}${r.row.supplier || !r.entry.supplier ? '' : ' (' + r.entry.supplier + ')'}`),
      ...list('multi', t('mw1774.list.multi'), multi, (r) => `${rowName(r.row)}: ${r.candidates.map(candidate).join(' | ')}`),
      ...list('differs', t('mw1774.list.differs'), differs, (r) => `${rowName(r.row)}: ${r.row.orderNo} → ${r.entry.orderNo}`),
      ...list('none', t('mw1774.list.none'), none, (r) => rowName(r.row))];
  }
  /** One Undo step for everything filled. → rows changed. */
  function apply(results, replace = false) {
    if (!SN.changes(results, replace).length) return 0;
    let n = 0;
    ctx.commitAsm(t('mw1774.undo'), () => { n = SN.applyMatches(asm(), results, { replace }); });
    return n;
  }

  // ---------------------------------------------------------------- Load CSV
  async function loadCsv() {
    const owner = asm();
    let data = null, cols = null;
    const file = el('input', { type: 'file', className: 'pc-input', accept: '.csv,.tsv,.txt,text/csv', 'data-so-file': '' });
    const typed = el('input', { type: 'text', className: 'pc-input', id: 'pc-so-name', maxLength: 60, 'data-so-name': '' });
    const replace = ctx.check(t('mw1774.replace'), false, () => show());
    replace.dataset.soReplace = '';
    const choice = el('div', {}), found = el('div', {}), kept = el('div', { 'data-so-tables': '' });
    const say = el('p', { className: 'pc-note', role: 'status', 'data-so-say': '' });
    const read = () => SN.readEntries(data, cols, typed.value);
    const replacing = () => !!replace.querySelector('input').checked;
    function show() {
      found.replaceChildren();
      say.textContent = '';
      if (!data) return;
      try {
        const { entries, skipped } = read(), results = SN.matchRows(entries, rows(), asm());
        found.append(...report(results), ...(results.some((r) => r.state === 'differs') ? [replace] : []), ...(skipped ? [el('p', { className: 'pc-note', 'data-so-skipped': '' }, t('mw1774.skipped', { n: skipped }))] : []));
      } catch (e) { say.textContent = e.message; }
    }
    function choose() {
      const selects = SN.COLUMNS.flatMap((c) => {
        const s = el('select', { className: 'pc-input', id: 'pc-so-col-' + c, 'data-so-col': c, 'aria-label': t(LABEL[c]) }, ...[[-1, t('mw1774.col.none')], ...data.header.map((h, i) => [i, h || t('mw1774.col.n', { n: i + 1 })])].map(([v, w]) => el('option', { value: String(v) }, w)));
        s.value = String(cols[c]);
        s.addEventListener('change', () => { cols[c] = Number(s.value); show(); });
        return ctx.field(t(LABEL[c]) + (SN.MATCH_COLUMNS.includes(c) ? ' ' + t('mw1774.col.match') : ''), s);
      });
      choice.replaceChildren(el('p', { className: 'pc-props-sub' }, t('mw1774.preview', { n: data.rows.length })),
        table(data.header, data.rows.slice(0, 5).map((r) => data.header.map((_, i) => r[i] ?? '')), { 'data-so-preview': '' }),
        el('div', { className: 'pc-props' }, ...selects, ...ctx.field(t('mw1774.whole_file'), typed)),
        el('p', { className: 'pc-note' }, t('mw1774.rule')));
    }
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      data = null; choice.replaceChildren(); found.replaceChildren(); say.textContent = '';
      if (!f) return;
      try {
        if (f.size > 4e6) throw new Error(t('mw1774.err.big'));
        data = SN.readTable(await fileText(f));
        cols = SN.columnsFor(data.header, SN.loadTables());
        choose(); show();
      } catch (e) { say.textContent = e.message; }
    });
    typed.addEventListener('input', show);

    // the tables kept in this browser
    const importer = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-so-import': '' });
    const keep = (tables) => { if (SN.saveTables(tables)) return true; say.textContent = t('mw1774.err.storage'); return false; };
    function showKept() {
      const tables = SN.loadTables();
      kept.replaceChildren(el('p', { className: 'pc-props-sub' }, t('mw1774.kept')),
        tables.length ? el('ul', { className: 'pc-list' }, ...tables.map((s) => el('li', { 'data-so-table': s.supplier }, el('span', { className: 'grow' }, t('mw1774.kept_line', { supplier: s.supplier || t('mw1774.unnamed'), n: s.entries.length })),
          button(t('mw1774.forget'), () => { if (keep(SN.loadTables().filter((x) => SN.fold(x.supplier) !== SN.fold(s.supplier)))) showKept(); }, { 'data-so-forget': '' }))))
          : el('p', { className: 'pc-note' }, t('mw1774.kept_none')),
        el('div', { className: 'pc-actions' }, button(t('mw1774.import'), () => importer.click(), { 'data-so-import-btn': '' }),
          ...(tables.length ? [button(t('mw1774.export'), () => ctx.download(SN.tablesJson(SN.loadTables()), 'supplier-numbers.json', 'application/json'), { 'data-so-export': '' })] : [])), importer);   // i18n-ignore: download file name
    }
    importer.addEventListener('change', async () => {
      const f = importer.files?.[0];
      importer.value = '';
      if (!f) return;
      try {
        const more = SN.readTablesFile(await fileText(f));
        if (keep(SN.mergeTables(SN.loadTables(), more))) { showKept(); say.textContent = t('mw1774.imported', { n: more.length }); }
      } catch (e) { say.textContent = e.message; }
    });
    showKept();
    const body = el('div', { 'data-so-load': '' }, el('p', { className: 'pc-note' }, t('mw1774.load.lead')), file, say, choice, found, kept);
    const answer = await ctx.ask({ title: t('mw1774.load.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), CANCEL], ['apply', t('mw1774.apply'), PRIMARY]] });
    if (answer !== 'apply' || asm() !== owner) return;
    if (!data) { ctx.status(t('mw1774.no_file')); return; }
    let entries;
    try { entries = read().entries; } catch (e) { ctx.status(e.message); return; }
    const results = SN.matchRows(entries, rows(), asm());
    const n = apply(results, replacing());
    const saved = !entries.length || SN.saveTables(SN.mergeTables(SN.loadTables(), SN.tablesOf(entries, data, cols)));
    ctx.status(t('mw1774.filled', { n }) + (saved ? '' : ' ' + t('mw1774.err.storage')));
  }

  // ---------------------------------------------------------------- Fill from my supplier tables
  async function fill() {
    const entries = SN.allEntries(SN.loadTables());
    if (!entries.length) { ctx.status(t('mw1774.kept_none')); return; }
    const results = SN.matchRows(entries, rows(), asm());
    const n = apply(results);
    ctx.status(t('mw1774.filled', { n }));
    if (results.some((r) => r.state === 'multi' || r.state === 'differs')) {
      await ctx.ask({ title: t('mw1774.fill'), body: el('div', { 'data-so-filled': '' }, el('p', {}, t('mw1774.filled', { n })), ...report(results.filter((r) => r.state !== 'fill'))), wide: true, buttons: [['cancel', t('app.btn.ok'), PRIMARY]] });
    }
  }

  // ---------------------------------------------------------------- Order list
  const orderTable = (lines, units, data) => table([t('mw1774.order_no'), t('ui.asm.bom.qty'), ...(units ? [t('mw1012.unit')] : []), t('ui.asm.bom.name'), t('ui.asm.part.description'), t('ui.asm.part.number')],
    lines.map((l) => [l.orderNo, String(l.qty), ...(units ? [l.unit] : []), l.name, l.description, l.number]), data);
  const orderBody = (l) => [l.lines.length ? orderTable(l.lines, l.units, { 'data-so-order': '' }) : el('p', { className: 'pc-note' }, t('mw1774.order.none_numbered')),
    ...(l.missing.length ? [el('p', { className: 'pc-props-sub', 'data-so-missing-head': '' }, t('mw1774.order.missing')), orderTable(l.missing, l.units, { 'data-so-missing': '' })] : [])];

  function printSheet(page) {
    const sheet = el('div', { className: 'pc-order-print' }, page.cloneNode(true));
    const done = () => { sheet.remove(); document.body.classList.remove('pc-printing-order'); window.removeEventListener('afterprint', done); };
    document.body.append(sheet);
    document.body.classList.add('pc-printing-order');
    window.addEventListener('afterprint', done);
    window.print();
  }

  async function order() {
    const all = rows(), names = SN.supplierNames(all);
    if (!names.length) { ctx.status(t('mw1774.order.no_supplier')); return; }
    const pick = el('select', { className: 'pc-input', id: 'pc-so-supplier', 'data-so-supplier': '' }, ...names.map((n) => el('option', { value: n }, n)));
    const count = el('input', { type: 'number', className: 'pc-input', id: 'pc-so-count', min: '1', max: String(SN.MAX_COUNT), step: '1', value: '1', 'data-so-count': '' });
    const out = el('div', {}), page = el('div', { className: 'pc-order-page', 'data-so-page': '' });
    let now = null, n = null;
    const csv = button(t('ui.asm.bom.csv'), () => { if (now) ctx.download(SN.orderCsv(now, t('mw1774.order.missing')), `${assemblyName()} - order ${pick.value}.csv`.replace(/[^\p{L}\p{N} _.-]+/gu, '_'), 'text/csv'); }, { 'data-so-csv': '' });   // i18n-ignore: download file name
    const print = button(t('mw1774.order.print'), () => printSheet(page), { 'data-so-print': '' });
    function draw() {
      n = SN.readCount(count.value);
      now = n === null ? null : SN.orderList(all, pick.value, n);
      csv.disabled = print.disabled = !now;
      if (!now) { out.replaceChildren(el('p', { className: 'pc-note', role: 'status' }, t('mw1774.order.bad_count', { max: SN.MAX_COUNT }))); return; }
      page.replaceChildren(el('h3', {}, t('mw1774.order.heading', { name: assemblyName() })),
        el('p', { 'data-so-meta': '' }, t('mw1774.order.meta', { supplier: pick.value, date: new Date().toLocaleDateString(), n })), ...orderBody(now));
      out.replaceChildren(page);
    }
    pick.addEventListener('change', draw);
    count.addEventListener('input', draw);
    draw();
    const body = el('div', { 'data-so-orderlist': '' }, el('div', { className: 'pc-props' }, ...ctx.field(t('pnum.supplier'), pick), ...ctx.field(t('mw1774.order.count'), count)), out, el('div', { className: 'pc-actions' }, csv, print));
    await ctx.ask({ title: t('mw1774.order.title'), body, wide: true, buttons: [['cancel', t('mw1774.close'), CANCEL]] });
  }

  const action = (label, fn, data) => ctx.btn(label, () => { fn().catch((e) => ctx.status(e.message)); }, 'pc-btn btn-line btn-xs-cc', data);
  return { actions: () => [action(t('mw1774.load'), loadCsv, { 'data-so-open': '' }), action(t('mw1774.fill'), fill, { 'data-so-fill': '' }), action(t('mw1774.order.open'), order, { 'data-so-orderbtn': '' })] };
}
