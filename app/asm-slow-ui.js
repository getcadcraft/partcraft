/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-slow-ui.js — 0.13 MW.119: Assembly › What makes it slow? A card over the stage, like Contact. The report is asm-slow.js (Node-tested);
 * the times are taken in rebuildAsm() (assembly-ui.js) and kept on each build result. The report only reads: nothing in the assembly changes
 * (no undo step, the file is not marked as changed). The numbers are of this computer in this session.
 *
 *   createSlow(ctx) → { active, open(), close(), toggle(), refresh(), offer(inAssembly), report() }
 *   ctx = { el, btn, stage, status(msg, keep), asm() (null outside assembly mode), builds(), placeMs(), lightweight(), problems(),
 *           rebuild() → Promise (clear nothing: the card clears builds itself via clearBuilds()), clearBuilds(), select(instId),
 *           download(text, name, type) (the app's own), fileBase(), copyText(text) → Promise<bool> }
 */
import * as SL from './asm-slow.js';
import { unloadSaving } from './asm-unload.js';   // 0.14 MW.575
import { FEATURE_LABELS } from './part.js';
import { t } from './i18n.js';

export function createSlow(ctx) {
  const { el, btn } = ctx;
  const st = { active: false, busy: false, rep: null };
  let card = null, unregister = null;

  const words = () => ({ head: ['part', 'features', 'build', 'tris_each', 'copies', 'tris_all', 'share'].map((k) => t('asm.slow.col.' + k)), total: t('asm.slow.total'), dash: t('asm.slow.dash') });
  const measure = () => { const a = ctx.asm(); st.rep = a ? SL.slowReport(a, ctx.builds(), { placeMs: ctx.placeMs(), lightweight: ctx.lightweight(), problems: ctx.problems() }) : null; return st.rep; };
  const report = () => st.rep;

  function open() {
    if (!ctx.asm()) { ctx.status(t('asm.slow.needs_asm'), true); return; }
    st.active = true; measure(); render();
  }
  function close() { st.active = false; card?.remove(); card = null; }
  const toggle = () => (st.active ? close() : open());
  /** Called after the assembly changes under the card: closes when the assembly is gone, redraws when still there. */
  function refresh(redraw = false) { if (!st.active) return; if (!ctx.asm()) { close(); return; } if (redraw && !st.busy) { measure(); render(); } }

  async function again() {
    if (st.busy || !ctx.asm()) return;
    st.busy = true; render();
    ctx.status(t('asm.slow.rebuilding'), true);
    try { ctx.clearBuilds(); await ctx.rebuild(); } finally { st.busy = false; }
    if (st.active && ctx.asm()) { measure(); render(); ctx.status(t('asm.slow.measured', { n: st.rep.totals.parts })); }
  }
  async function copy() {
    const rows = SL.table(st.rep, words()), text = rows.map((r) => r.join('\t')).join('\n') + '\n';
    ctx.status(t((await ctx.copyText(text)) ? 'asm.slow.copied' : 'asm.slow.copy_refused'));
  }
  const saveCsv = () => { ctx.download(SL.csv(st.rep, words()), (ctx.fileBase() || 'assembly') + ' - slow.csv', 'text/csv'); ctx.status(t('asm.slow.saved')); };

  function advice(a) {
    const v = { ...a.values };
    if (v.kinds) v.kinds = v.kinds.split(', ').map((k) => String(FEATURE_LABELS[k] || k).toLowerCase()).join(', ');
    if (v.tris !== undefined) v.tris = String(v.tris);
    return t('asm.slow.advice.' + a.code, v);
  }

  function select(row) {
    const a = ctx.asm(), i = a && (a.instances.find((x) => x.part === row.id && !x.hidden) || a.instances.find((x) => x.part === row.id));
    if (i) ctx.select(i.id);
  }

  function tableNode(rep) {
    const rows = SL.table(rep, words()), shown = rep.rows.slice(0, SL.MAX_TABLE_ROWS);
    const num = (k) => k === 1 || k === 2 || k === 3 || k === 4 || k === 5 || k === 6;
    const th = (c, k) => el('th', { scope: 'col', className: num(k) ? 'pc-asl-n' : '' }, c);
    const tbl = el('table', { className: 'pc-asl-table', dataset: { aslTable: '1' } },
      el('thead', {}, el('tr', {}, ...rows[0].map(th))),
      el('tbody', {}, ...shown.map((r, k) => {
        const cells = rows[k + 1], name = el('td', {});
        name.append(btn(cells[0], () => select(r), 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-asl-pick', { dataset: { aslPick: r.id }, title: t('asm.slow.select') }));
        if (r.heavy) name.append(' ', el('span', { className: 'pc-asl-heavy', title: t('asm.slow.heavy.title') }, el('i', { className: 'bi bi-exclamation-triangle-fill', 'aria-hidden': 'true' }), el('span', { className: 'pc-asl-sr' }, t('asm.slow.heavy.sr'))));
        const tr = el('tr', { dataset: { aslRow: r.id, ...(r.heavy ? { aslHeavy: '1' } : {}) }, onclick: (e) => { if (!e.target.closest('button')) select(r); } }, name, ...cells.slice(1).map((c, k) => el('td', { className: 'pc-asl-n' }, c)));
        return tr;
      })),
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, rows[rows.length - 1][0]), ...rows[rows.length - 1].slice(1).map((c) => el('td', { className: 'pc-asl-n' }, c)))));
    return tbl;
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk pc-asl', role: 'region', 'aria-label': t('asm.slow.title'), 'data-asm-slow': '' }); ctx.stage.append(card); }
    const rep = st.rep, kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('asm.slow.title')), btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { aslClose: '1' } })),
      el('p', { className: 'pc-props-sub', dataset: { aslNote: '1' } }, t('asm.slow.note'))];
    if (!rep || !rep.rows.length) { kids.push(el('p', { className: 'pc-props-sub' }, t('asm.slow.empty'))); card.replaceChildren(...kids); return; }
    const T = rep.totals, dash = t('asm.slow.dash'), nz = (v, f = String) => (v === null ? dash : f(v));
    kids.push(el('p', { dataset: { aslTotals: '1' } }, t('asm.slow.totals', { parts: T.parts, copies: T.copies, tris: nz(T.triangles), ms: nz(T.buildMs, (v) => String(Math.round(v * 10) / 10)), place: nz(T.placeMs, (v) => String(Math.round(v * 10) / 10)) })));
    kids.push(el('div', { className: 'pc-asl-scroll' }, tableNode(rep)));
    if (rep.rows.length > SL.MAX_TABLE_ROWS) kids.push(el('p', { className: 'pc-props-sub', dataset: { aslMore: '1' } }, t('asm.slow.more', { n: rep.rows.length - SL.MAX_TABLE_ROWS })));
    { const sv = unloadSaving(rep, ctx.asm()); if (sv.parts.length && (sv.ms > 0 || sv.tris > 0)) kids.push(el('p', { dataset: { aslUnload: '1' } }, t('mw575.slow', { n: sv.parts.length, ms: Math.round(sv.ms), tris: sv.tris })));   // 0.14 MW.575
    }
    kids.push(el('h4', { className: 'pc-asl-h' }, t('asm.slow.try')), el('ul', { className: 'pc-mot-tracks', dataset: { aslAdvice: '1' } }, ...rep.advice.map((a) => el('li', { dataset: { aslCode: a.code, ...(a.part ? { aslPart: a.part } : {}) } }, advice(a)))));
    if (st.busy) kids.push(el('p', { className: 'pc-props-sub', role: 'status', dataset: { aslBusy: '1' } }, t('asm.slow.rebuilding')));
    kids.push(el('div', { className: 'pc-actions' },
      btn(t('asm.slow.again'), () => again(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: st.busy, dataset: { aslAgain: '1' } }),
      btn(t('asm.slow.copy'), () => copy(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { aslCopy: '1' } }),
      btn(t('asm.slow.csv'), () => saveCsv(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { aslCsv: '1' } }),
      btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { aslClose2: '1' } })));
    card.replaceChildren(...kids);
  }

  /** The command search: listed (with its search words) while an assembly is open, taken out again when it is not. */
  function offer(inAssembly) {
    if (inAssembly && !unregister && window.ccPalette?.register) unregister = window.ccPalette.register([{ id: 'partcraft-asm-slow', label: t('asm.slow.title'), group: t('asm.slow.group'), keywords: t('asm.slow.keywords'), run: () => open() }]);
    else if (!inAssembly) { if (unregister) { try { unregister(); } catch { /* the palette went away */ } unregister = null; } if (st.active) close(); }
  }

  return { get active() { return st.active; }, open, close, toggle, refresh, offer, report };
}
