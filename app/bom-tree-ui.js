/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom-tree-ui.js — 0.14 MW.373: the parts list as a folding tree tied to the view, and the two marks' buttons.
 *
 *   createBomTreeUi(ctx, st) → { tree() → node, marks(rowOrPid), subRow(row, extraCells), leftNote(), leftRows(cols) }
 *   ctx = { el, btn, check, asm(), builds, commitAsm, select(kind, id), selected (the picked thing), renderAll, status }
 *   st  = { bomFold: Set, bomShowLeft: boolean }   (per session, not saved with the assembly)
 * The rules are bom-marks.js (DOM-free). A row's click picks its part in the view; a pick in the view lights its row.
 */
import { t } from './i18n.js';
import { listTree, leftOutText, setPartOut, setSubMark, sameSubs } from './bom-marks.js';

export function createBomTreeUi(ctx, st) {
  const { el, btn } = ctx, asm = () => ctx.asm;   // ctx.asm is the assembly itself (a getter)
  const icon = (c) => el('i', { className: 'bi ' + c, 'aria-hidden': 'true' });   // i18n-ignore: icon class name
  const f3 = (v) => String(Number(v.toFixed(3)));
  st.bomFold ||= new Set();

  function setPart(pid, on) {
    const name = asm().parts[pid]?.name || pid;
    ctx.commitAsm(t(on ? 'mw373.undo.out' : 'mw373.undo.in'), () => setPartOut(asm(), pid, on));
    ctx.status(t(on ? 'mw373.status.out' : 'mw373.status.in', { name }));
  }
  function setSub(gid, which, on, all = sameSubs(asm(), gid)) {   // all: every copy that is the same line of the list, one undo step
    const g = asm().subs.find((x) => x.id === gid);
    ctx.commitAsm(t(which === 'one' ? (on ? 'mw373.undo.one' : 'mw373.undo.many') : on ? 'mw373.undo.out' : 'mw373.undo.in'), () => { for (const id of all) setSubMark(asm(), id, which, on); });
    ctx.status(t(which === 'one' ? (on ? 'mw373.status.one' : 'mw373.status.many') : on ? 'mw373.status.out' : 'mw373.status.in', { name: g?.name || gid }));
  }
  /** The tree's right-click items for a part and for a sub-assembly: [[label, icon, fn]]. */
  const partItem = (pid) => { const on = !asm().parts[pid]?.bomOut; return [t('mw373.out'), on ? 'bi-eye-slash' : 'bi-check-lg', () => setPart(pid, on)]; };
  const subItems = (gid) => {
    const g = asm().subs?.find((x) => x.id === gid);
    if (!g) return [];
    return [[t('mw373.one'), g.bomOne ? 'bi-check-lg' : 'bi-circle', () => setSub(gid, 'one', !g.bomOne)], [t('mw373.out'), g.bomOut ? 'bi-check-lg' : 'bi-eye-slash', () => setSub(gid, 'out', !g.bomOut)]];
  };

  /** The small buttons at the end of a row of the list: a part's Leave out, a sub-assembly's List its parts / Leave out. */
  function marks(row) {
    const kids = [];
    if (row.sub) {
      kids.push(btn(icon('bi-diagram-3'), () => setSub(row.gids[0], 'one', false, row.gids), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('mw373.many_name', { name: row.name }), title: t('mw373.many'), 'data-bom-many': row.pid }));
      kids.push(btn(icon('bi-eye-slash'), () => setSub(row.gids[0], 'out', true, row.gids), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('mw373.out_name', { name: row.name }), title: t('mw373.out'), 'data-bom-out': row.pid }));
    } else {
      kids.push(btn(icon('bi-eye-slash'), () => setPart(row.pid, true), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('mw373.out_name', { name: row.name }), title: t('mw373.out'), 'data-bom-out': row.pid }));
    }
    return kids;
  }

  const items = () => leftOutText(asm());
  /** The status line: how many are left out, and the switch that lists them greyed. [] when none. */
  function leftNote() {
    const n = items().length;
    if (!n) { st.bomShowLeft = false; return []; }
    const sw = ctx.check(t('mw373.show'), !!st.bomShowLeft, (on) => { st.bomShowLeft = on; ctx.renderAll(); });
    sw.dataset.bomShowLeft = '';
    return [el('p', { className: 'span pc-note', 'data-bom-left-out': String(n) }, t('mw373.left', { n })), sw];
  }
  /** The greyed lines of what is left out, each with a button that lists it again (when the switch is on). */
  function leftRows(span, cell = true) {
    if (!st.bomShowLeft) return [];
    return items().map((x) => {
      const again = btn(t('mw373.again'), () => (x.kind === 'part' ? setPart(x.id, false) : setSub(x.id, 'out', false)), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('mw373.again_name', { name: x.name }), 'data-bom-again': x.id });
      return cell ? el('tr', { className: 'is-left-out', dataset: { bomLeftRow: x.id } }, el('td', {}, ''), el('td', {}, String(x.qty)), el('td', { colSpan: span - 3 }, x.name), el('td', {}, again))
        : el('li', { className: 'is-left-out pc-bom-tree-row', dataset: { bomLeftRow: x.id } }, el('span', { className: 'pc-muted' }, x.name + ' × ' + x.qty), again);
    });
  }

  /** The list as a folding tree. A click on a row picks its part (or sub-assembly) in the view; a pick in the view lights its row. */
  function tree() {
    const rows = listTree(asm(), ctx.builds), byKey = new Map(rows.map((r) => [r.key, r]));
    const hasKids = new Set(rows.filter((r) => r.parent).map((r) => r.parent));
    const hidden = (r) => { for (let p = r.parent && byKey.get(r.parent); p; p = p.parent && byKey.get(p.parent)) if (st.bomFold.has(p.key)) return true; return false; };
    // the row the picked thing lights: the deepest row standing for it, or the nearest row not folded away
    const sel = ctx.selected;
    let lit = null;
    if (sel?.kind === 'inst') lit = rows.filter((r) => r.insts.includes(sel.id)).sort((a, b) => b.depth - a.depth)[0] || null;
    else if (sel?.kind === 'sub') lit = rows.find((r) => r.gids?.includes(sel.id)) || null;
    while (lit && hidden(lit)) lit = byKey.get(lit.parent);
    const li = rows.filter((r) => !hidden(r)).map((r) => {
      const open = hasKids.has(r.key) && !st.bomFold.has(r.key);
      const name = r.kind === 'sub' ? r.name : r.name;
      const twist = hasKids.has(r.key)
        ? el('button', { type: 'button', className: 'pc-twist', 'aria-expanded': String(open), 'aria-label': t(open ? 'mw373.fold' : 'mw373.unfold', { name: r.name }), dataset: { bomFold: r.key }, onclick: () => { if (!st.bomFold.delete(r.key)) st.bomFold.add(r.key); ctx.renderAll(); } },
          el('i', { className: 'bi bi-chevron-' + (open ? 'down' : 'right'), 'aria-hidden': 'true' }))
        : el('span', { className: 'pc-twist' });
      const markIcons = [];
      if (r.one) markIcons.push(el('i', { className: 'bi bi-box-seam', role: 'img', title: t('mw373.mark.one'), 'aria-label': t('mw373.mark.one'), dataset: { bomMark: 'one' } }));
      const go = el('button', { type: 'button', className: 'pc-node', 'aria-current': lit === r ? 'true' : 'false', title: t('mw373.pick', { name: r.name }), dataset: { bomRow: r.item, bomKind: r.kind },
        onclick: () => { const id = r.kind === 'sub' ? r.gids[0] : r.insts[0]; if (id) ctx.select(r.kind === 'sub' ? 'sub' : 'inst', id); } },
      el('span', { className: 'pc-node-name' }, name), ...markIcons, el('span', { className: 'pc-node-flag' }, '× ' + r.qty + (r.massTotal === null ? '' : ' · ' + t('ui.asm.mass', { mass: f3(r.massTotal) }))));
      return el('li', { role: 'none', className: 'pc-asm-row pc-bom-tree-row' + (lit === r ? ' is-lit' : ''), style: '--depth:' + r.depth }, twist, go);
    });
    const ul = el('ul', { className: 'pc-tree pc-bom-tree', role: 'tree', 'aria-label': t('mw373.tree.title'), dataset: { bomTreeView: '' } }, ...li, ...leftRows(0, false));
    if (lit) queueMicrotask(() => ul.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' }));
    return ul;
  }

  return { tree, marks, leftNote, leftRows, partItem, subItems };
}
