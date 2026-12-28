/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-groups-ui.js — rigid groups on the page (0.14 MW.366): the picker that makes a group from two or more parts, the panel of a
 * group (rename, add, remove, dissolve), a group's note on a part, and the right-click item. The rules are asm-groups.js (DOM-free).
 *
 *   createGroupsUi(ctx) → { start(ids?), menuItem(instId), panel() → { head, nodes } | null, groupPanel(group) → { head, nodes },
 *                           instNodes(inst) → nodes, rootNodes() → nodes, dissolveSelected() }
 */
import { t } from './i18n.js';
import * as G from './asm-groups.js';
import { el } from './ui-util.js';

export function createGroupsUi(ctx) {
  const { ST, btn, field, check, msg, status, commitAsm, instById, renderAll, highlightAsm } = ctx;
  const world = () => ST.asmPlace?.world || null;
  const run = (label, fn, said) => {
    try { commitAsm(label, fn); if (said) status(said); }
    catch (e) { status(e.message, true); }
  };
  /** Parts that can join a group: not a copy placed by a pattern, mirror or hole set, and in no group. */
  const canJoin = (i) => !i.pat && !i.mir && !i.hs && !G.groupOf(ST.asm, i.id);

  function start(ids = []) {
    ST.groupPick = { ids: new Set(ids.filter((id) => instById(id) && canJoin(instById(id)))), name: '' };
    ST.asmSel = null; ST.jointPick = null;
    renderAll(); highlightAsm();
    status(t('mw366.pick_hint'), true);
  }
  const menuItem = (instId) => (canJoin(instById(instId) || {}) ? [t('mw366.menu'), 'bi-lock', () => start([instId])] : null);

  function panel() {
    const gp = ST.groupPick;
    if (!gp) return null;
    const nodes = [msg(t('mw366.pick_hint'))];
    const list = el('ul', { className: 'pc-list', style: 'max-height: 14rem; overflow: auto', dataset: { groupPick: '' } });
    for (const i of ST.asm.instances.filter(canJoin)) {
      const cb = check(i.name, gp.ids.has(i.id), (v) => { if (v) gp.ids.add(i.id); else gp.ids.delete(i.id); renderAll(); });
      cb.dataset.groupPart = i.id;
      list.append(el('li', {}, cb));
    }
    const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-group-name', value: gp.name, maxLength: 80, placeholder: t('mw366.name_placeholder'), dataset: { groupName: '' } });
    nameIn.addEventListener('input', () => { gp.name = nameIn.value; });
    nodes.push(list, el('div', { className: 'pc-block pc-props' }, ...field(t('mw366.name'), nameIn)));
    const make = btn(t('mw366.make', { n: gp.ids.size }), () => {
      if (gp.ids.size < 2) { status(t('mw366.err_two'), true); return; }
      let made = null;
      try {
        commitAsm(t('mw366.undo.make'), () => { made = G.makeGroup(ST.asm, [...gp.ids], world(), gp.name); });
        ST.groupPick = null; ST.asmSel = { kind: 'rigid', id: made.id }; renderAll(); highlightAsm();
        status(t('mw366.made', { name: made.name, n: made.parts.length }));
      } catch (e) { status(e.message, true); }
    }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { groupMake: '' } });
    make.disabled = gp.ids.size < 2;
    nodes.push(el('div', { className: 'pc-block pc-actions' }, make, btn(t('mw366.cancel'), () => { ST.groupPick = null; renderAll(); status(''); }, 'pc-btn btn-line btn-xs-cc', { dataset: { groupCancel: '' } })));
    return { head: t('mw366.head'), nodes };
  }

  /** The panel's name box and the group's row (MW.1542). */
  const rename = (id, name) => run(t('mw366.undo.rename'), () => G.renameGroup(ST.asm, id, name));

  function groupPanel(g) {
    const nodes = [];
    const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-group-rename', value: g.name, maxLength: 80, dataset: { groupRename: '' } });
    nameIn.addEventListener('change', () => rename(g.id, nameIn.value));
    nodes.push(el('div', { className: 'pc-block pc-props' }, ...field(t('app.props.name'), nameIn)), el('p', { className: 'pc-note' }, t('mw366.note', { n: g.parts.length })));
    const held = G.heldJointIds(ST.asm);
    const inner = ST.asm.joints.filter((j) => held.has(j.id) && g.parts.includes(j.a.inst));
    if (inner.length) nodes.push(el('p', { className: 'pc-note', dataset: { groupHeld: String(inner.length) } }, t('mw366.held_joints', { n: inner.length })));
    const list = el('ul', { className: 'pc-list', dataset: { groupParts: g.id } });
    for (const id of g.parts) {
      const i = instById(id);
      if (!i) continue;
      list.append(el('li', {}, el('span', { className: 'grow' }, i.name + (id === g.parts[0] ? ' · ' + t('mw366.reference') : '')),
        btn(t('mw366.select_part'), () => { ST.asmSel = { kind: 'inst', id }; renderAll(); highlightAsm(); }, 'pc-linkbtn', { dataset: { groupSelect: id } }),
        btn(t('mw366.remove_part'), () => run(t('mw366.undo.remove'), () => G.removeFromGroup(ST.asm, g.id, [id], world())), 'pc-linkbtn', { dataset: { groupRemove: id } })));
    }
    nodes.push(list);
    const free = ST.asm.instances.filter(canJoin);
    if (free.length) {
      const sel = ctx.selectInput([['', t('mw366.add_pick')], ...free.map((i) => [i.id, i.name])], '', (v) => { if (v) run(t('mw366.undo.add'), () => G.addToGroup(ST.asm, g.id, [v], world())); });
      sel.dataset.groupAdd = g.id;
      nodes.push(el('div', { className: 'pc-block pc-props' }, ...field(t('mw366.add'), sel)));
    }
    nodes.push(el('div', { className: 'pc-block pc-actions' }, btn(t('mw366.dissolve'), () => { run(t('mw366.undo.dissolve'), () => G.dissolveGroup(ST.asm, g.id, world()), t('mw366.dissolved', { name: g.name })); ST.asmSel = null; renderAll(); highlightAsm(); }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { groupDissolve: g.id } })));
    return { head: g.name, nodes };
  }
  function dissolveSelected() {
    const g = ST.asmSel?.kind === 'rigid' ? G.groupById(ST.asm, ST.asmSel.id) : null;
    if (!g) return false;
    run(t('mw366.undo.dissolve'), () => G.dissolveGroup(ST.asm, g.id, world()), t('mw366.dissolved', { name: g.name }));
    ST.asmSel = null; renderAll(); highlightAsm();
    return true;
  }

  /** On a part's panel: the group it is in, or a way to put it in one. */
  function instNodes(i) {
    if (i.pat || i.mir || i.hs) return [];
    const g = G.groupOf(ST.asm, i.id);
    if (g) {
      return [el('p', { className: 'pc-note', dataset: { groupOf: g.id } }, t('mw366.member_of', { name: g.name }) + ' ',
        btn(t('mw366.select_group'), () => { ST.asmSel = { kind: 'rigid', id: g.id }; renderAll(); highlightAsm(); }, 'pc-linkbtn', { dataset: { groupSelectLine: g.id } }),
        btn(t('mw366.remove_from'), () => run(t('mw366.undo.remove'), () => G.removeFromGroup(ST.asm, g.id, [i.id], world())), 'pc-linkbtn', { dataset: { groupRemoveThis: i.id } }))];
    }
    const out = [];
    if (ST.asm.groups?.length) {
      const sel = ctx.selectInput([['', t('mw366.add_to')], ...ST.asm.groups.map((g) => [g.id, g.name])], '', (v) => { if (v) run(t('mw366.undo.add'), () => G.addToGroup(ST.asm, v, [i.id], world())); });
      sel.dataset.groupAddThis = i.id;
      out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('mw366.add'), sel)));
    }
    if (ST.asm.instances.filter(canJoin).length > 1) out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('mw366.menu'), () => start([i.id]), 'pc-btn btn-line btn-xs-cc', { dataset: { groupStart: i.id } })));
    return out;
  }

  function rootNodes() {
    if (ST.asm.instances.filter(canJoin).length < 2 && !ST.asm.groups?.length) return [];
    const out = [el('div', { className: 'pc-block pc-actions' }, btn(t('mw366.menu'), () => start([]), 'pc-btn btn-line btn-xs-cc', { dataset: { groupStart: '' } }))];
    return out;
  }
  return { start, menuItem, panel, groupPanel, instNodes, rootNodes, dissolveSelected, rename };
}
