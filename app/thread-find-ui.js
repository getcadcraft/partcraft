/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thread-find-ui.js — 0.16 MW.1427: the Find threads card (thread-find.js): the threads modelled in the part, a click that paints
 * and frames one, Save as CSV, and "Make plain with a thread note" on the ticked rows. UI module.
 *
 *   createThreadFind(ctx) → { togglePanel(), open(), refresh(), reset(), redraw(), offer(), rows(), makePlain(numbers), describe(row) }
 *   ctx = { view, el, stage, status, statusEl, part(), regen() → rebuild, built(), inModel(), changed(), download, fileBase,
 *           commit(label, fn), offerOn() → setting }
 */
import { findThreads } from './thread-find.js';
import { plainInto } from './plain-thread.js';
import { threadName } from './threads.js';
import { holeCsv } from './hole-inspect.js';
import { addFeature } from './part.js';
import * as DU from './drawing-units.js';
import { t } from './i18n.js';

const OFFER_MAX_TRIS = 1500000;   // larger bodies are searched only when asked: the search would hold the window

export function createThreadFind(ctx) {
  const { el } = ctx;
  const st = { panel: false, sel: null, ticked: new Set(), found: null, regen: null, last: null };
  let card = null, marked = false;

  const units = () => DU.plain(ctx.part()?.sizeUnits);
  const len = (v) => (units() ? DU.figure(v, units()) : String(Number(v.toFixed(3))));

  /** The threads of the part as built now (kept until the next rebuild). */
  function search() {
    const r = ctx.regen();
    if (st.regen === r && st.found) return st.found;
    st.regen = r;
    st.found = r?.mesh ? findThreads(r.mesh, r.faces) : { threads: [], out: [] };
    return st.found;
  }

  const nameWords = (r) => (r.size ? threadName(r.form, r.size, r.kind === 'outside') : t('threadfind.unnamed', { d: len(r.major), pitch: len(r.pitch) }));
  const sureWords = (r) => t('threadfind.sure.' + r.sure) + (r.why.length ? ': ' + r.why.map((c) => t('threadfind.why.' + c)).join(', ') : '');
  const header = () => ['n', 'kind', 'name', 'major', 'minor', 'pitch', 'length', 'hand', 'starts', 'sure'].map((k) => t('threadfind.col.' + k));
  const cells = (r) => [String(r.n), t('threadfind.kind.' + r.kind), nameWords(r) + (r.taper ? ' ' + t('threadfind.tapered') : ''), len(r.major), len(r.minor), len(r.pitch), len(r.length),
    t('holes.hand.' + r.hand), String(r.starts), sureWords(r)];

  function clearMark() { if (marked) { ctx.view.setMarks?.(null); marked = false; } }
  function highlight(r) {
    ctx.view.setMarks?.(null); marked = false;
    if (!r) return;
    ctx.view.setHighlight(null);
    ctx.view.marks = [ctx.view.swapOverlay(null, { tris: r.tris }, ctx.view.colors.pick, -4)];
    marked = true;
    ctx.view.render();
  }
  /** The view moved and zoomed onto one thread. */
  function frame(r) {
    const P = ctx.regen().mesh.positions, I = ctx.regen().mesh.indices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const tr of r.tris) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const x = P[I[tr * 3 + k] * 3 + j]; if (x < lo[j]) lo[j] = x; if (x > hi[j]) hi[j] = x; }
    try { ctx.view.frameBox?.(lo, hi); } catch (e) { console.warn('could not zoom to the thread:', e); }   // i18n-ignore: a developer message
  }
  function select(n) {
    st.sel = n;
    const r = st.found?.threads[n - 1];
    highlight(r || null);
    if (r) frame(r);
    renderCard();
    card?.querySelector(`[data-thread-row="${n}"]`)?.focus();
  }

  function saveCsv() {
    const rows = search().threads;
    if (!rows.length) return;
    const name = t('threadfind.csv.name', { name: ctx.fileBase() || 'part' });
    ctx.download(holeCsv(header(), rows.map(cells)), name, 'text/csv;charset=utf-8');
    ctx.status(t('holes.csv.saved', { file: name, n: rows.length }));
  }

  /**
   * One undo step for each thread: the Make plain step, then an ordinary cosmetic Thread on the new face.
   * → [{ n, plain (feature name), thread (feature name) or null, trianglesBefore, trianglesAfter }]
   */
  async function makePlain(numbers) {
    const rows = search().threads.filter((r) => numbers.includes(r.n));
    if (!rows.length) return [];
    const done = [], before = ctx.regen().mesh.indices.length / 3;
    for (const row of rows) {
      const made = ctx.commit(t('threadfind.undo.plain', { name: nameWords(row) }), () => plainInto(ctx.part(), row, addFeature));
      await ctx.built();
      const bad = [made.plain, made.thread].filter(Boolean).map((f) => ctx.regen().results.get(f.id)).find((x) => x && x.status !== 'ok');
      done.push({ n: row.n, plain: made.plain.name, thread: made.thread?.name || null, ...(bad ? { error: bad.message } : {}) });
      if (bad) break;
    }
    const after = ctx.regen().mesh.indices.length / 3;
    st.last = { before, after };
    st.ticked.clear(); st.sel = null; clearMark(); st.found = null;
    renderCard();
    const failed = done.find((x) => x.error), noteless = done.filter((x) => !x.error && !x.thread).length;
    if (failed) ctx.status(t('threadfind.failed', { error: failed.error }), true);
    else ctx.status(t('threadfind.done', { n: done.length, before, after }) + (noteless ? ' ' + t('threadfind.no_note', { n: noteless }) : ''), true);
    return done.map((x) => ({ ...x, trianglesBefore: before, trianglesAfter: after }));
  }

  // ---------------------------------------------------------------- the card
  function close() { st.panel = false; st.sel = null; renderCard(); ctx.changed?.(); }
  function open() { st.panel = true; st.found = null; st.ticked.clear(); renderCard(); ctx.changed?.(); }
  function togglePanel() { if (st.panel) close(); else open(); }
  function renderCard() {
    if (!st.panel || !ctx.inModel()) { card?.remove(); card = null; clearMark(); return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-holes pc-threadfind', role: 'region', 'aria-label': t('threadfind.title'), 'data-threadfind': '' }); ctx.stage.append(card); }
    const { threads: rows, out } = search();
    const head = el('div', { className: 'pc-measure-head' }, el('strong', { 'data-thread-count': String(rows.length), 'data-thread-out': String(out.length) }, t('threadfind.count', { n: rows.length, m: out.length })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-thread-close': '', onclick: close }, t('ui.measure.close')));
    const body = el('tbody', {});
    const plainBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-thread-plain': '', disabled: !st.ticked.size, onclick: () => makePlain([...st.ticked]) }, t('threadfind.plain'));
    for (const r of rows) {
      const box = el('input', { type: 'checkbox', checked: st.ticked.has(r.n), 'aria-label': t('threadfind.tick', { n: r.n }), 'data-thread-tick': String(r.n) });
      box.addEventListener('click', (e) => e.stopPropagation());
      box.addEventListener('change', () => { if (box.checked) st.ticked.add(r.n); else st.ticked.delete(r.n); plainBtn.disabled = !st.ticked.size; });
      const tr = el('tr', { className: st.sel === r.n ? 'is-sel' : '', tabindex: '0', 'data-thread-row': String(r.n), 'data-sure': r.sure, 'aria-selected': String(st.sel === r.n) },
        el('td', {}, box), ...cells(r).slice(1).map((v) => el('td', {}, v)));
      tr.addEventListener('click', () => select(r.n));
      tr.addEventListener('keydown', (e) => { if (e.target === tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(r.n); } });
      body.append(tr);
    }
    const table = el('table', { className: 'pc-holes-table' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, ''), ...header().slice(1).map((h) => el('th', { scope: 'col' }, h)))), body);
    const actions = el('div', { className: 'pc-actions' }, plainBtn,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-thread-csv': '', disabled: !rows.length, onclick: saveCsv }, t('holes.csv.save')));
    card.replaceChildren(head, rows.length ? el('div', { className: 'pc-holes-scroll' }, table) : el('p', { className: 'pc-note', 'data-thread-empty': '' }, t('threadfind.empty')),
      el('p', { className: 'pc-note', 'data-thread-tris': String(ctx.regen()?.mesh ? ctx.regen().mesh.indices.length / 3 : 0) },
        st.last ? t('threadfind.tris_change', { before: st.last.before, after: st.last.after }) : t('threadfind.tris', { n: ctx.regen()?.mesh ? ctx.regen().mesh.indices.length / 3 : 0 })), actions);
  }

  /** After a rebuild or an undo. */
  function refresh() {
    if (!st.panel) return;
    st.sel = null; st.ticked.clear(); clearMark();
    renderCard();
  }
  function reset() { st.found = null; st.sel = null; st.regen = null; st.last = null; st.ticked.clear(); }

  /** After a file has been opened and shows: a line in the status area when it holds modelled threads (the setting turns it off). */
  function offer() {
    if (!ctx.offerOn()) return;
    const part = ctx.part();
    setTimeout(() => {
      const r = ctx.regen();
      if (ctx.part() !== part || !r?.mesh || r.mesh.indices.length / 3 > OFFER_MAX_TRIS || part.features.some((f) => f.type === 'import' && f.mesh?.nt > 100000) ||   // MW.1534: a large opened mesh is searched only when asked (the search holds the page for seconds)
        !ctx.inModel()) return;
      const n = search().threads.length;
      if (!n) return;
      // added after what the open already said
      const said = ctx.statusEl.textContent.trim();
      ctx.status((said ? said + ' ' : '') + t('threadfind.offer', { n }), true);
      const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm ms-2', 'data-thread-offer': String(n), onclick: () => { ctx.status(''); open(); } }, t('threadfind.offer_open'));
      ctx.statusEl.append(b);
    }, 600);
  }

  return { get panelOpen() { return st.panel; }, togglePanel, open, refresh, reset, redraw: renderCard, offer, search, makePlain };
}
