/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom-tree-ui.js — 0.14 MW.373: the parts list as a folding tree tied to the view, and the two marks' buttons.
 *
 *   createBomTreeUi(ctx, st) → { tree() → node, marks(rowOrPid), subRow(row, extraCells), leftNote(), leftRows(cols) }
 *   ctx = { el, btn, check, asm(), builds, commitAsm, select(kind, id), selected (the picked thing), renderAll, status,
 *           insertPartFile(file, gid | null) }
 * 0.15 MW.765: a line's right-click menu (Insert part here / inside, New sub-assembly, Hide / Show); hidden lines are greyed.
 *   st  = { bomFold: Set, bomShowLeft: boolean }   (per session, not saved with the assembly)
 * The rules are bom-marks.js (DOM-free). A row's click picks its part in the view; a pick in the view lights its row.
 * A part's row drags onto a sub-assembly's row (into it) or onto the top-level line (out), one undo step; so does a whole sub-assembly's row (0.15).
 * numberCell(row): the Part number of a sub-assembly listed as one item (0.15).
 */
import { t } from './i18n.js';
import { treeKey } from './tree-keys.js';   // 0.16 MW.1542
import { listTree, leftOutText, setPartOut, setSubMark, setSubNumber, planMoveSub, moveSub, sameSubs, planMove, movePart, isLinked, addEmptySub, removeEmptySub, emptyById, setHidden } from './bom-marks.js';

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
  /** 0.15 MW.373: the Part number cell of a sub-assembly listed as one item: typed here, kept on every copy that is the same line. */
  function numberCell(row) {
    const gids = row.gids || [];
    const input = el('input', { type: 'text', className: 'pc-input pc-bom-num-in', maxLength: 40, value: row.number || '', 'aria-label': t('mw373.number_name', { name: row.name }), placeholder: t('mw373.number_ph'), dataset: { bomSubNumber: row.pid } });
    if (!gids.length || gids.every((g) => isLinked(asm(), g))) input.disabled = true;
    input.addEventListener('change', () => {
      const v = input.value;
      ctx.commitAsm(t('mw373.undo.number'), () => { for (const id of gids) setSubNumber(asm(), id, v); });
      ctx.status(t(v.trim() ? 'mw373.status.number' : 'mw373.status.number_clear', { name: row.name, number: v.trim() }));
      ctx.renderAll();
    });
    return input;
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

  // 0.15 MW.765: the line menu (Insert part here / inside, New sub-assembly, Hide / Show); each action is one undo step
  const subName = (gid) => (emptyById(asm(), gid) || asm().subs?.find((g) => g.id === gid))?.name || gid;
  /** A sub-assembly is closed to changes when it (or one around it) comes from a linked file. */
  const closed = (gid) => !!gid && isLinked(asm(), emptyById(asm(), gid)?.parent || gid);
  /** Which copy of a line's sub-assembly an action goes to: the picked one (or the picked part's), else the first one that is not linked. */
  function pickGid(gids) {
    if (!gids?.length) return null;
    const sel = ctx.selected, own = sel?.kind === 'sub' ? sel.id : sel?.kind === 'inst' ? asm().instances.find((i) => i.id === sel.id)?.sub : null;
    return gids.includes(own) && !closed(own) ? own : gids.find((g) => !closed(g)) || gids[0];
  }
  /** The file picker of Insert part; the part lands in `gid` (null = the top assembly). */
  let picker = null, pickInto = null;
  function choosePart(gid) {
    if (!picker) {
      picker = el('input', { type: 'file', className: 'visually-hidden', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true', 'data-bom-insert': '' });
      picker.addEventListener('change', () => { const f = picker.files[0]; picker.value = ''; if (f && asm()) ctx.insertPartFile(f, pickInto); });
      (document.querySelector('[data-partcraft]') || document.body).append(picker);
    }
    pickInto = gid;
    picker.click();
  }
  function newSub(parent) {
    let made;
    try { if (parent && closed(parent)) throw new Error(t('mw765.linked', { name: subName(parent) })); made = ctx.commitAsm(t('mw765.undo.new'), () => addEmptySub(asm(), parent)); }
    catch (e) { ctx.status(e.message, true); return; }
    st.bomFold.clear();
    ctx.renderAll();
    ctx.status(t('mw765.status.new', { name: made.name }), true);
  }
  function setShown(row, hide) {
    ctx.commitAsm(t('ccsc.asm.undo_show'), () => setHidden(asm(), row.insts, hide));
    ctx.status(t(hide ? 'mw765.status.hidden' : 'mw765.status.shown', { name: row.name }));
  }
  /** A line's menu: [[label, icon, fn]]. `parent` = the sub-assembly line it sits under (null at the top). */
  function lineItems(row, parent) {
    const out = [], here = pickGid(parent?.gids), own = row.kind === 'sub' ? pickGid(row.gids) : null;
    const why = (label, name) => [label, 'bi-lock', () => ctx.status(t('mw765.linked', { name }), true)];
    const hereShut = closed(here);
    if (hereShut) out.push(why(t('mw765.no_here'), subName(here)));
    else out.push([t('mw765.here'), 'bi-box-arrow-in-down', () => choosePart(here)]);
    if (own) out.push(closed(own) ? why(t('mw765.no_inside'), subName(own)) : [t('mw765.inside'), 'bi-box-arrow-in-down-right', () => choosePart(own)]);
    if (!hereShut) out.push([t('mw765.new'), 'bi-folder-plus', () => newSub(here)]);
    if (row.empty) out.push([t('mw765.remove_empty'), 'bi-trash', () => { ctx.commitAsm(t('mw765.undo.remove'), () => removeEmptySub(asm(), own)); ctx.status(t('mw765.status.removed', { name: row.name })); }]);
    else if (row.insts.length) {
      const all = allHidden(row);
      out.push([t(all ? 'mw765.show' : 'mw765.hide'), all ? 'bi-eye' : 'bi-eye-slash', () => setShown(row, !all)]);
      if (row.kind === 'part') out.push(partItem(row.pid)); else out.push(...subItems(row.gids[0]));
    }
    return out;
  }
  const allHidden = (row) => row.insts.length > 0 && row.insts.every((id) => asm().instances.find((i) => i.id === id)?.hidden);
  async function lineMenu(node, row, parent) {
    const { openMenu } = await import('/assets/js/app-workspace-popout.js');
    if (node.isConnected) openMenu(node, row.name, lineItems(row, parent));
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

  // drag a part's row: one placed copy moves (the picked one if the row stands for it, else the last), into the picked or first copy of the line
  const DRAG = 'application/x-pc-bomrow';
  let dragged = null;
  function move(row, parent, gids) {
    const sel = ctx.selected, inst = (id) => asm().instances.find((i) => i.id === id);
    const here = row.insts.filter((id) => { const i = inst(id); return i && (parent ? parent.gids.includes(i.sub) : !i.sub) && !i.pat && !i.mir && !i.hs; });
    const id = sel?.kind === 'inst' && here.includes(sel.id) ? sel.id : here.at(-1) || row.insts[0];
    const to = !gids ? null : sel?.kind === 'sub' && gids.includes(sel.id) ? sel.id : gids.find((g) => !closed(g)) || gids[0];
    if (!id) return;
    try { planMove(asm(), ctx.builds, id, to); } catch (e) { ctx.status(e.message, true); return; }
    const was = inst(id), name = was.name.split(' / ').pop(), sub = subName(to || was.sub);
    ctx.commitAsm(t('mw373.undo.move'), () => movePart(asm(), ctx.builds, id, to));
    st.bomFold.clear();
    ctx.renderAll();
    ctx.status(t(to ? 'mw373.status.moved_in' : 'mw373.status.moved_out', { name, sub }));
  }
  /** 0.15 MW.373: a whole sub-assembly's row dropped on another sub-assembly's row (into it) or on the top line (out): one undo step. */
  function moveWhole(row, gids) {
    const gid = pickGid(row.gids), to = !gids ? null : gids.find((g) => !closed(g) && g !== gid) || gids[0];
    if (!gid) return;
    try { planMoveSub(asm(), ctx.builds, gid, to); } catch (e) { ctx.status(e.message, true); return; }
    const name = subName(gid), into = to ? subName(to) : '';
    ctx.commitAsm(t('mw373.undo.move_sub'), () => moveSub(asm(), ctx.builds, gid, to));
    st.bomFold.clear();
    ctx.renderAll();
    ctx.status(t(to ? 'mw373.status.sub_in' : 'mw373.status.sub_out', { name, sub: into }));
  }
  function dropOn(node, gids) {
    node.addEventListener('dragover', (e) => { if (!dragged || !e.dataTransfer.types.includes(DRAG)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; node.classList.add('is-drop'); });
    node.addEventListener('dragleave', (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove('is-drop'); });
    node.addEventListener('drop', (e) => { if (!dragged || !e.dataTransfer.types.includes(DRAG)) return; e.preventDefault(); node.classList.remove('is-drop'); const d = dragged; dragged = null; if (d.row.kind === 'sub') moveWhole(d.row, gids); else move(d.row, d.parent, gids); });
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
      if (r.kind === 'sub' && r.gids.every((g) => isLinked(asm(), g))) markIcons.push(el('i', { className: 'bi bi-lock', role: 'img', title: t('mw373.locked'), 'aria-label': t('mw373.locked'), dataset: { bomLock: '' } }));
      const off = allHidden(r);   // MW.765
      if (off) markIcons.push(el('i', { className: 'bi bi-eye-slash', role: 'img', title: t('mw765.hidden'), 'aria-label': t('mw765.hidden'), dataset: { bomHidden: '' } }));
      if (r.one) markIcons.push(el('i', { className: 'bi bi-box-seam', role: 'img', title: t('mw373.mark.one'), 'aria-label': t('mw373.mark.one'), dataset: { bomMark: 'one' } }));
      const go = el('button', { type: 'button', role: 'treeitem', className: 'pc-node', 'aria-expanded': hasKids.has(r.key) ? String(open) : null, 'aria-current': lit === r ? 'true' : 'false', title: t('mw373.pick', { name: r.name }), dataset: { bomRow: r.item, bomKind: r.kind },
        onclick: () => { if (r.empty) { ctx.status(t('mw765.empty_hint', { name: r.name }), true); return; } const id = r.kind === 'sub' ? r.gids[0] : r.insts[0]; if (id) ctx.select(r.kind === 'sub' ? 'sub' : 'inst', id); } },
      el('span', { className: 'pc-node-name' }, name), ...markIcons, el('span', { className: 'pc-node-flag' }, r.empty ? t('mw765.empty') : '× ' + r.qty + (r.massTotal === null ? '' : ' · ' + t('ui.asm.mass', { mass: f3(r.massTotal) }))));
      const line = el('li', { role: 'none', className: 'pc-asm-row pc-bom-tree-row' + (lit === r ? ' is-lit' : '') + (off ? ' is-hidden' : ''), style: '--depth:' + r.depth }, twist, go);
      line.addEventListener('contextmenu', (e) => { e.preventDefault(); lineMenu(go, r, (r.parent && byKey.get(r.parent)) || null); });   // MW.765
      if (r.kind === 'sub') {
        dropOn(line, r.gids);
        if (!r.empty && !r.gids.every((g) => isLinked(asm(), g))) {   // 0.15 MW.373: the whole sub-assembly drags too
          go.draggable = true;
          go.addEventListener('dragstart', (e) => { dragged = { row: r, parent: r.parent && byKey.get(r.parent) }; e.dataTransfer.setData(DRAG, r.item); e.dataTransfer.effectAllowed = 'move'; });
          go.addEventListener('dragend', () => { dragged = null; });
        }
      } else {
        go.draggable = true;
        go.addEventListener('dragstart', (e) => { dragged = { row: r, parent: r.parent && byKey.get(r.parent) }; e.dataTransfer.setData(DRAG, r.item); e.dataTransfer.effectAllowed = 'move'; });
        go.addEventListener('dragend', () => { dragged = null; });
      }
      return line;
    });
    if (asm().subs?.length || asm().emptySubs?.length) {
      const top = el('li', { role: 'none', className: 'pc-asm-row pc-bom-tree-row pc-bom-top pc-muted', dataset: { bomTop: '' } }, el('i', { className: 'bi bi-arrow-bar-up', 'aria-hidden': 'true' }), ' ' + t('mw373.top'));
      dropOn(top, null);
      li.unshift(top);
    }
    const ul = el('ul', { className: 'pc-tree pc-bom-tree', role: 'tree', 'aria-label': t('mw373.tree.title'), dataset: { bomTreeView: '' } }, ...li, ...leftRows(0, false));
    ul.addEventListener('keydown', (e) => { if (treeKey(e, ul)) e.stopPropagation(); });   // MW.1542
    if (lit) queueMicrotask(() => ul.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' }));
    return ul;
  }

  return { tree, marks, numberCell, leftNote, leftRows, partItem, subItems, lineItems };
}
