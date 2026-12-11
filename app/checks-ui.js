/* SPDX-License-Identifier: Apache-2.0 */
/**
 * checks-ui.js — 0.14 MW.397: the Checks card: the checks an assistant recorded about the part, each with what it is on, the value found,
 * the limit, its state as a word and a color (Holds, Out of date, Broken), who recorded it and when. UI module; the data, the rules and the
 * measuring are part-checks.js (Node-tested).
 *
 *   createChecks(ctx) → { state, togglePanel(), refresh(), reset(), redraw(), api }
 *   ctx = { view, el, stage, status, part() → part, regen() → rebuild, inModel(), change(label, fn) (one undo step, no rebuild),
 *           massOf(part, regen), author() → name, dirty() (a state was written outside an undo step), changed() }
 * refresh() runs after every rebuild or undo: a part that changed makes every holds Out of date (also when an undo brings back an older part);
 * with "Check again after every change" ticked (part.checksAuto) the checks are measured again at once.
 */
import * as C from './part-checks.js';
import * as N from './part-notes.js';
import * as TR from './topo-refs.js';
import { measureOf } from './look-tools.js';
import { t, locale } from './i18n.js';

export function createChecks(ctx) {
  const { el } = ctx;
  const st = { panel: false, sel: null, last: null, regen: null };
  let card = null;
  const part = () => ctx.part();
  const fns = () => ({ measureOf, massOf: ctx.massOf });
  const fmt = (v) => (Number.isFinite(v) ? Number(v.toFixed(4)).toLocaleString(locale(), { maximumFractionDigits: 4 }) : '–');
  const when = (d) => { if (!String(d).includes('T')) return d || ''; try { return new Date(d).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }); } catch { return d; } };
  const withUnit = (v, unit) => fmt(v) + (unit ? ' ' + unit : '');

  /** The limit in words for the card: "40 ± 0.1 mm", "at least 3 mm", "10 to 12 mm". */
  function limitWords(c) {
    const u = C.unitOf(c), l = c.limit, out = [];
    if (l.value !== undefined) out.push(withUnit(l.value, '') + (l.tol !== 0 ? ' ± ' + fmt(l.tol ?? C.DEFAULT_TOL) : '') + (u ? ' ' + u : ''));
    if (l.min !== undefined && l.max !== undefined) out.push(t('ui.checks.limit.between', { min: withUnit(l.min, u), max: withUnit(l.max, u) }));
    else if (l.min !== undefined) out.push(t('ui.checks.limit.min', { v: withUnit(l.min, u) }));
    else if (l.max !== undefined) out.push(t('ui.checks.limit.max', { v: withUnit(l.max, u) }));
    return out.join(', ');
  }
  const onWords = (c) => {
    const one = (on) => (on.kind === 'point' && !on.ref ? t('ui.checks.on.point_at', { at: on.at.map((v) => fmt(v)).join(', ') }) : N.onLabel(part(), { on: { kind: on.kind, ref: on.ref } }));
    const kind = t('ui.checks.kind.' + c.kind) + (c.which ? ' · ' + t('ui.checks.which.' + c.which) : '');
    return [kind, ...(c.a ? [one(c.a)] : []), ...(c.b ? [one(c.b)] : [])].join(' · ');
  };

  // ---------------------------------------------------------------- showing what a check is on
  function highlight(c) {
    ctx.view.setMarks?.(null);
    if (!c) { ctx.view.setHighlight(null); return; }
    const r = ctx.regen();
    if (!r) return;
    const tbl = TR.tables(r), faces = [], edges = [];
    let pt = null;
    for (const on of [c.a, c.b]) {
      if (!on) continue;
      if (on.kind === 'point' && !on.ref) { pt = on.at; continue; }
      const rec = TR.find(on.kind === 'point' ? 'vertex' : on.kind, tbl, on.ref);
      if (!rec) continue;
      if (on.kind === 'face') faces.push(rec.index); else if (on.kind === 'edge') edges.push(rec.index); else pt = rec.at;
    }
    ctx.view.setHighlight(pt && !faces.length && !edges.length ? { kind: 'point', p: [...pt] } : null);
    if (faces.length || edges.length) ctx.view.setMarks?.({ faces, edges });
  }
  function select(id) { st.sel = id; highlight(C.byId(part(), id)); renderCard(); }

  // ---------------------------------------------------------------- changes (one undo step each; never a rebuild)
  function verifyAll() {
    const p = part();
    if (!p?.checks?.length) return;
    ctx.change(t('ui.checks.undo.verify'), () => { C.verify(p, ctx.regen(), fns(), { by: ctx.author() }); });
    st.last = C.printOf(p); st.regen = ctx.regen();
    renderCard();
  }
  function remove(id) {
    ctx.change(t('ui.checks.undo.remove'), () => C.removeCheck(part(), id));
    if (st.sel === id) { st.sel = null; highlight(null); }
    renderCard();
  }
  function setAuto(on) {
    ctx.change(t('ui.checks.undo.auto'), () => { if (on) part().checksAuto = true; else delete part().checksAuto; });
    renderCard();
  }

  /** After a rebuild or an undo. A part that changed since the checks were measured: every holds is Out of date; the auto tick measures again. */
  function refresh() {
    const p = part();
    if (!p?.checks?.length) { st.last = null; st.regen = null; renderCard(); return; }
    const print = C.printOf(p);
    let wrote = false;
    const moved = (st.last !== null && print !== st.last) || p.checks.some((c) => c.state === 'holds' && c.basis !== print);
    if (moved && C.markStale(p)) wrote = true;
    const r = ctx.regen();
    if (p.checksAuto && r?.mesh && (moved || r !== st.regen || p.checks.some((c) => c.state === 'stale'))) { C.verify(p, r, fns(), { by: t('ui.checks.auto_by') }); wrote = true; }
    st.last = C.printOf(p); st.regen = r;
    if (wrote) ctx.dirty?.();
    if (st.sel && !C.byId(p, st.sel)) st.sel = null;
    renderCard();
  }
  /** A file was opened: its checks are of the part as it opens (the reader took the fingerprint). */
  function reset() { st.last = null; st.regen = null; st.sel = null; }

  // ---------------------------------------------------------------- the card
  function togglePanel() { st.panel = !st.panel; renderCard(); ctx.changed?.(); }
  function renderCard() {
    if (!st.panel || !ctx.inModel()) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-checks', role: 'region', 'aria-label': t('ui.checks.title'), 'data-checks': '' }); ctx.stage.append(card); }
    const p = part(), k = C.counts(p);
    const head = el('div', { className: 'pc-measure-head' }, el('strong', { 'data-checks-tab': '' }, t('ui.checks.tab', { n: k.broken })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-checks-close': '', onclick: () => { st.panel = false; renderCard(); ctx.changed?.(); } }, t('ui.measure.close')));
    const ul = el('ul', { className: 'pc-checks-list', 'data-checks-list': '' });
    for (const c of p.checks || []) {
      const state = C.stateOf(p, c);
      const found = c.found === null || c.found === undefined ? t('ui.checks.not_measured') : t('ui.checks.found', { v: withUnit(c.found, C.unitOf(c)) });
      const del = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('ui.checks.delete'), 'aria-label': t('ui.checks.delete'), 'data-check-delete': c.id }, '×');
      del.addEventListener('click', (e) => { e.stopPropagation(); remove(c.id); });
      const li = el('li', { className: 'pc-checks-row is-' + state + (st.sel === c.id ? ' is-sel' : ''), 'data-check-row': c.id, 'data-check-state': state, tabindex: '0' },
        el('span', { className: 'pc-checks-state pc-checks-state-' + state, 'data-check-word': '' }, t('ui.checks.state.' + state)),
        el('span', { className: 'pc-checks-text' }, el('span', { className: 'pc-checks-words' }, c.text),
          el('small', { 'data-check-on': '' }, onWords(c)),
          el('small', { 'data-check-numbers': '' }, found + ' · ' + t('ui.checks.limit', { v: limitWords(c) })),
          ...(c.reason && state !== 'holds' ? [el('small', { className: 'pc-checks-reason', 'data-check-reason': '' }, c.reason)] : []),
          el('small', {}, [c.by, when(c.checkedAt)].filter(Boolean).join(' · '))),
        del);
      li.addEventListener('click', () => select(c.id));
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === li) select(c.id); });
      ul.append(li);
    }
    const auto = el('label', { className: 'pc-check', title: t('ui.checks.auto.title') }, el('input', { type: 'checkbox', checked: !!p.checksAuto, 'data-checks-auto': '' }), ' ' + t('ui.checks.auto'));
    auto.querySelector('input').addEventListener('change', (e) => setAuto(e.target.checked));
    const actions = el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-checks-verify': '', disabled: !p.checks?.length, onclick: verifyAll }, t('ui.checks.verify')));
    card.replaceChildren(head, ...(p.checks?.length ? [] : [el('p', { className: 'pc-note' }, t('ui.checks.empty'))]), ul, auto, el('p', { className: 'pc-note' }, t('ui.checks.auto.note')), actions);
  }

  return { state: st, get panelOpen() { return st.panel; }, togglePanel, refresh, reset, redraw: renderCard, select, api: { verifyAll, remove, setAuto } };
}
