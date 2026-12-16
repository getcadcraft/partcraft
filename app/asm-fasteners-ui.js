/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-fasteners-ui.js — 0.14 MW.142: Assembly › Find fasteners. A card over the stage, like What makes it slow?; the finding is
 * asm-fasteners.js (Node-tested). Opening the card changes nothing: Accept ticked marks the ticked parts in one undo step.
 * The tree's right-click menu (Mark as fastener) is here too.
 *
 *   createFasteners(ctx) → { active, open(), close(), toggle(), refresh(redraw), offer(inAssembly), menu(button, pid), report() }
 *   ctx = { el, btn, stage, status(msg, keep), asm() (null outside assembly mode), builds(), commit(label, fn) (one undo step),
 *           select(instId) }
 */
import * as F from './asm-fasteners.js';
import * as V from './vec.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit

export function createFasteners(ctx) {
  const { el, btn } = ctx;
  const st = { active: false, rows: [], ticks: new Map() };
  let card = null, unregister = null, menu = null;

  const kindName = (k) => t('fast.kind.' + (k || 'none'));
  const n3 = (v) => V.fmt(v, 3);
  function sizeText(r) {
    const z = r.size;
    if (z.d === undefined) return t('fast.dash');
    if (r.kind === 'screw') return z.af ? PU.say(t, 'fast.size.screw_af', { d: n3(z.d), length: n3(z.length), af: n3(z.af) }, { d: 'len', length: 'len', af: 'len' }) : PU.say(t, 'fast.size.screw', { d: n3(z.d), length: n3(z.length) }, { d: 'len', length: 'len' });
    if (r.kind === 'nut') return PU.say(t, 'fast.size.nut', { d: n3(z.d), af: n3(z.af), t: n3(z.t) }, { d: 'len', af: 'len', t: 'len' });
    return PU.say(t, 'fast.size.washer', { d: n3(z.d), od: n3(z.od), t: n3(z.t) }, { d: 'len', od: 'len', t: 'len' });
  }
  const sureText = (r) => (r.mark ? t('fast.sure.marked') : r.known ? t('fast.sure.known') : t('fast.sure.' + (r.sure < F.MAYBE ? 'maybe' : r.sure < 0.8 ? 'likely' : 'sure')));
  const isTicked = (r) => !r.mark && (st.ticks.get(r.pid) ?? F.ticked(r));
  const measure = () => { const a = ctx.asm(); st.rows = a ? F.findFasteners(a, ctx.builds()) : []; return st.rows; };

  function open() {
    if (!ctx.asm()) { ctx.status(t('fast.needs_asm'), true); return; }
    st.active = true; st.ticks.clear(); measure(); render();
  }
  function close() { st.active = false; card?.remove(); card = null; }
  const toggle = () => (st.active ? close() : open());
  /** Called after the assembly changes under the card (Accept, a hand mark, Undo, a rebuild). */
  function refresh(redraw = false) { if (!st.active) return; if (!ctx.asm()) { close(); return; } if (redraw) { measure(); render(); } }

  function accept() {
    const take = st.rows.filter(isTicked);
    if (!take.length) { ctx.status(t('fast.none_ticked')); return; }
    st.ticks.clear();
    ctx.commit(t('fast.undo.accept'), () => { for (const r of take) F.setFastener(ctx.asm(), r.pid, r.kind, 'found'); });
    measure(); render();
    ctx.status(t('fast.accepted', { n: take.length }), true);
  }

  function mark(pid, kind) {
    const p = ctx.asm()?.parts[pid];
    if (!p || (p.fastener?.kind || null) === kind) return;
    ctx.commit(t('fast.undo.mark'), () => F.setFastener(ctx.asm(), pid, kind, 'hand'));
    refresh(true);
    ctx.status(kind ? t('fast.marked_one', { name: p.name, kind: kindName(kind) }) : t('fast.unmarked', { name: p.name }));
  }

  /** The tree's right-click menu on a part's row. */
  async function openMenu(button, pid, first = []) {
    const { openMenu: popup } = await import('/assets/js/app-workspace-popout.js');
    const p = ctx.asm()?.parts[pid];
    if (!p || !button.isConnected) return;
    menu?.close();
    const now = p.fastener?.kind || null;
    menu = popup(button, t('fast.mark_as'), [...first, ...[...F.FASTENER_KINDS, null].map((k) => [t('fast.menu.item', { kind: kindName(k) }), k === now ? 'bi-check-lg' : 'bi-circle', () => mark(pid, k)])]);   // first: 0.14 MW.181
  }

  function select(pid) {
    const a = ctx.asm(), i = a && (a.instances.find((x) => x.part === pid && !x.hidden) || a.instances.find((x) => x.part === pid));
    if (i) ctx.select(i.id);
  }

  function tableNode() {
    const head = ['mark', 'part', 'kind', 'size', 'sure', 'count'].map((k) => el('th', { scope: 'col', className: k === 'count' ? 'pc-asl-n' : '' }, t('fast.col.' + k)));
    return el('table', { className: 'pc-asl-table', dataset: { fastTable: '1' } }, el('thead', {}, el('tr', {}, ...head)), el('tbody', {}, ...st.rows.map((r) => {
      const box = el('input', { type: 'checkbox', checked: r.mark ? true : isTicked(r), disabled: !!r.mark, 'aria-label': t('fast.tick_name', { name: r.name, kind: kindName(r.kind) }), dataset: { fastTick: r.pid } });
      box.addEventListener('change', () => st.ticks.set(r.pid, box.checked));
      return el('tr', { dataset: { fastRow: r.pid, fastKind: r.kind } }, el('td', {}, box),
        el('td', {}, btn(r.name, () => select(r.pid), 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-asl-pick', { title: t('fast.select'), dataset: { fastPick: r.pid } })),
        el('td', { dataset: { fastCell: 'kind' } }, kindName(r.kind)), el('td', { dataset: { fastCell: 'size' } }, sizeText(r)),
        el('td', { dataset: { fastCell: 'sure' } }, sureText(r)), el('td', { className: 'pc-asl-n', dataset: { fastCell: 'count' } }, String(r.count)));
    })));
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk pc-asl', role: 'region', 'aria-label': t('fast.title'), 'data-asm-fasteners': '' }); ctx.stage.append(card); }
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('fast.title')), btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { fastClose: '1' } })),
      el('p', { className: 'pc-props-sub', dataset: { fastNote: '1' } }, t('fast.note'))];
    if (!st.rows.length) kids.push(el('p', { className: 'pc-props-sub', dataset: { fastEmpty: '1' } }, t('fast.empty')));
    else {
      kids.push(el('div', { className: 'pc-asl-scroll' }, tableNode()));
      const open = st.rows.some((r) => !r.mark);
      kids.push(el('div', { className: 'pc-actions' },
        btn(t('fast.accept'), () => accept(), 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', { disabled: !open, dataset: { fastAccept: '1' } }),
        btn(t('fast.tick_all'), () => { for (const r of st.rows) st.ticks.set(r.pid, true); render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !open, dataset: { fastAll: '1' } })));
    }
    card.replaceChildren(...kids);
  }

  /** The command search: listed (with its search words) while an assembly is open, taken out again when it is not. */
  function offer(inAssembly) {
    if (inAssembly && !unregister && window.ccPalette?.register) unregister = window.ccPalette.register([{ id: 'partcraft-asm-fasteners', label: t('fast.title'), group: t('fast.group_label'), keywords: t('fast.keywords'), run: () => open() }]);
    else if (!inAssembly) { if (unregister) { try { unregister(); } catch { /* the palette went away */ } unregister = null; } if (st.active) close(); menu?.close(); }
  }

  return { get active() { return st.active; }, open, close, toggle, refresh, offer, menu: openMenu, report: () => st.rows };
}
