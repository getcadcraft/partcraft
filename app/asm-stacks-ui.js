/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-stacks-ui.js — 0.15 MW.747: Assembly › Find hole stacks. A card over the stage, like Find fasteners; the finding is
 * asm-stacks.js (Node-tested). The card reads only: picking a row draws its holes in the view, Fasten opens the Fasten window on it.
 *
 *   createStacks(ctx) → { active, open(), close(), toggle(), refresh(), offer(inAssembly), report() }
 *   ctx = { el, btn, stage, status(msg, keep), view, asm() (null outside assembly mode), builds(), world() (as placed),
 *           shown(world) (as drawn: an exploded view), fasten(hole), unselect() }
 */
import * as S from './asm-stacks.js';
import * as V from './vec.js';
import * as A from './assembly.js';
import { t } from './i18n.js';

const RING = 32;

export function createStacks(ctx) {
  const { el, btn } = ctx;
  const st = { active: false, result: { stacks: [], unchecked: [] }, picked: null };
  let card = null, unregister = null;

  const mm = (v) => V.fmt(v, 3);
  const current = () => st.result.stacks.find((s) => s.key === st.picked) || null;
  const measure = () => {
    const a = ctx.asm(), w = ctx.world();
    st.result = a && w ? S.findStacks(a, ctx.builds(), w) : { stacks: [], unchecked: [] };
    if (!current()) st.picked = null;
  };

  /** The holes of the picked stack, drawn through the parts: a ring at each face and the line they share. */
  function mark() {
    const s = st.active ? current() : null;
    if (!s) return;
    const placed = ctx.world(), shown = ctx.shown(placed), segs = [];
    let lo = Infinity, hi = -Infinity;
    const line = s.walls[0];
    for (const w of s.walls) {
      const P = placed.get(w.inst), Q = shown.get(w.inst) || P;
      if (!P) continue;
      const move = V.matMul(Q, A.rigidInverse(P));
      const x = V.norm(Math.abs(w.n[0]) < 0.9 ? V.cross(w.n, [1, 0, 0]) : V.cross(w.n, [0, 1, 0])), y = V.cross(w.n, x);
      for (const h of [w.bottom, w.top]) {
        const c = V.add(w.o, V.mul(w.n, h));
        const at = (k) => V.applyMat(move, V.add(c, V.add(V.mul(x, w.r * Math.cos(k * 2 * Math.PI / RING)), V.mul(y, w.r * Math.sin(k * 2 * Math.PI / RING)))));
        for (let k = 0; k < RING; k++) segs.push([at(k), at(k + 1)]);
      }
      lo = Math.min(lo, w.bottom); hi = Math.max(hi, w.top);
    }
    const past = Math.max(3, (hi - lo) * 0.4);
    segs.push([V.add(line.o, V.mul(line.n, lo - past)), V.add(line.o, V.mul(line.n, hi + past))]);
    const edgeSegs = new Float32Array(segs.flatMap(([a, b]) => [...a, ...b]));
    ctx.view.setHighlight({ kind: 'edges', data: { edgeSegs, segEdge: new Uint32Array(segs.length) }, edges: [0] });
  }

  function pick(key) {
    st.picked = key;
    ctx.unselect();
    render(); mark();
    const s = current();
    if (s) ctx.status(t('stacks.picked', { parts: s.parts.map((p) => p.name).join(', ') }));
  }

  function open() {
    if (!ctx.asm()) { ctx.status(t('stacks.needs_asm'), true); return; }
    st.active = true; st.picked = null; measure(); render();
  }
  function close() { const had = st.picked; st.active = false; st.picked = null; card?.remove(); card = null; if (had) ctx.view.setHighlight(null); }
  const toggle = () => (st.active ? close() : open());
  /** Called after the assembly is built again under the card (an edit, Fasten, Undo). */
  function refresh() { if (!st.active) return; if (!ctx.asm()) { close(); return; } measure(); render(); mark(); }

  const holeText = (p) => (p.tapped ? t('stacks.hole.tapped', { d: mm(p.tapped) }) : p.cbore ? t('stacks.hole.cbore', { d: mm(p.d), c: mm(p.cbore) }) : t('stacks.hole.plain', { d: mm(p.d) }));
  const fastText = (s) => (s.state === 'open' ? t('stacks.state.open') : t('stacks.state.' + s.state, { names: s.fasteners.join(', ') }));

  function rowNode(s, k) {
    const names = s.parts.map((p) => p.name).join(' + ');
    const why = s.off ? t('stacks.fasten_off') : s.state === 'fastened' ? t('stacks.fasten_done') : t('stacks.fasten_tip');
    const go = btn(t('stacks.fasten'), async () => { st.picked = s.key; render(); mark(); await ctx.fasten(s.hole); if (st.active) mark(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !!s.off || s.state === 'fastened', title: why, dataset: { stackFasten: String(k) } });
    return el('tr', { className: s.key === st.picked ? 'is-picked' : '', dataset: { stackRow: String(k), stackState: s.state, stackOff: String(s.off) } },
      el('td', {}, btn((k + 1) + '. ' + names, () => pick(s.key), 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-asl-pick', { title: t('stacks.show'), 'aria-pressed': String(s.key === st.picked), dataset: { stackPick: String(k) } })),
      el('td', { dataset: { stackCell: 'holes' } }, s.parts.map(holeText).join(' / ')),
      el('td', { className: 'pc-asl-n', dataset: { stackCell: 'grip' } }, t('stacks.mm', { mm: mm(s.grip) })),
      el('td', { dataset: { stackCell: 'state' } }, fastText(s), ...(s.off ? [el('div', { className: 'pc-note', dataset: { stackCell: 'off' } }, t('stacks.off', { mm: mm(s.off) }))] : [])),
      el('td', {}, go));
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk pc-asl pc-hstk', role: 'region', 'aria-label': t('stacks.title'), 'data-asm-stacks': '' }); ctx.stage.append(card); }
    const { stacks, unchecked } = st.result;
    const scrolled = card.querySelector('.pc-asl-scroll')?.scrollTop || 0;
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('stacks.title')), btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stackClose: '1' } })),
      el('p', { className: 'pc-props-sub', dataset: { stackNote: '1' } }, t('stacks.note'))];
    if (!stacks.length) kids.push(el('p', { className: 'pc-props-sub', dataset: { stackEmpty: '1' } }, t('stacks.empty')));
    else {
      const head = ['parts', 'holes', 'grip', 'state'].map((c) => el('th', { scope: 'col', className: c === 'grip' ? 'pc-asl-n' : '' }, t('stacks.col.' + c)));
      kids.push(el('p', { className: 'pc-props-sub', dataset: { stackCount: String(stacks.length) } }, t('stacks.count', { n: stacks.length, fastened: stacks.filter((s) => s.state === 'fastened').length })),
        el('div', { className: 'pc-asl-scroll' }, el('table', { className: 'pc-asl-table', dataset: { stackTable: '1' } },
          el('thead', {}, el('tr', {}, ...head, el('th', { scope: 'col' }, el('span', { className: 'pc-asl-sr' }, t('stacks.fasten'))))),
          el('tbody', {}, ...stacks.map(rowNode)))));
    }
    if (unchecked.length) kids.push(el('p', { className: 'pc-props-sub' }, t('stacks.unchecked')),
      el('ul', { className: 'pc-list', dataset: { stackUnchecked: '1' } }, ...unchecked.map((u) => el('li', { dataset: { stackSkip: u.why } }, t('stacks.skip.' + u.why, { name: u.name, n: u.count })))));
    card.replaceChildren(...kids);
    const box = card.querySelector('.pc-asl-scroll');
    if (box) box.scrollTop = scrolled;
  }

  /** The command search: listed while an assembly is open, taken out again when it is not. */
  function offer(inAssembly) {
    if (inAssembly && !unregister && window.ccPalette?.register) unregister = window.ccPalette.register([{ id: 'partcraft-asm-stacks', label: t('stacks.title'), group: t('fast.group_label'), keywords: t('stacks.keywords'), run: () => open() }]);
    else if (!inAssembly) { if (unregister) { try { unregister(); } catch { /* the palette went away */ } unregister = null; } if (st.active) close(); }
  }

  return { get active() { return st.active; }, open, close, toggle, refresh, offer, report: () => st.result };
}
