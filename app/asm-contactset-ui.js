/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-contactset-ui.js — contact sets on the page (0.14 MW.448): the list in the Assembly panel (new, rename, on or off, delete), the sets a
 * part is in, and the guard that stops a dragged or typed joint value at the first touch. The rules are asm-contactset.js (DOM-free).
 *
 *   createContactSetUi(ctx) → { panel() → { head, nodes } | null, rootNodes() → nodes, instNodes(inst) → nodes,
 *                               guard(jointId, key, from, to) → { value, stopped, a, b } | null, mark(a, b), unmark() }
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import * as CS from './asm-contactset.js';
import { VALUE_UNIT } from './assembly.js';
import { subMembers } from './asm-sub-read.js';
import { el } from './ui-util.js';

export const FRAME_BUDGET_MS = 400;   // a search longer than this while dragging is replaced by one test at the released value

export function createContactSetUi(ctx) {
  const { ST, btn, field, check, msg, status, commitAsm, instById, renderAll, highlightAsm, THREE } = ctx;
  const f = (v) => String(+(+v).toFixed(3));
  const run = (label, fn, said) => { try { commitAsm(label, fn); if (said) status(said); } catch (e) { status(e.code ? t(e.code) : e.message, true); } };
  const active = () => CS.activeSets(ST.asm).length > 0;

  function start() {
    const sel = ST.asmSel, ids = new Set();
    if (sel?.kind === 'inst' && instById(sel.id)) ids.add(sel.id);
    if (sel?.kind === 'sub') for (const i of subMembers(ST.asm, sel.id)) ids.add(i.id);
    ST.setPick = { ids, name: '', all: false };
    ST.asmSel = null; ST.jointPick = null; ST.groupPick = null;
    renderAll(); highlightAsm();
    status(t('mw448.pick_hint'), true);
  }

  function panel() {
    const sp = ST.setPick;
    if (!sp) return null;
    const nodes = [msg(t('mw448.pick_hint'))];
    const allBox = check(t('mw448.all_parts'), sp.all, (v) => { sp.all = v; renderAll(); });
    allBox.dataset.setAll = '';
    nodes.push(el('div', { className: 'pc-block' }, allBox));
    if (!sp.all) {
      const list = el('ul', { className: 'pc-list', style: 'max-height: 14rem; overflow: auto', dataset: { setPick: '' } });
      for (const i of ST.asm.instances) {
        const cb = check(i.name, sp.ids.has(i.id), (v) => { if (v) sp.ids.add(i.id); else sp.ids.delete(i.id); renderAll(); });
        cb.dataset.setPart = i.id;
        list.append(el('li', {}, cb));
      }
      nodes.push(list);
    }
    const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-set-name', value: sp.name, maxLength: 60, placeholder: t('mw448.name_placeholder'), dataset: { setName: '' } });
    nameIn.addEventListener('input', () => { sp.name = nameIn.value; });
    nodes.push(el('div', { className: 'pc-block pc-props' }, ...field(t('mw448.name'), nameIn)));
    const ok = sp.all || sp.ids.size >= 2;
    const make = btn(t('mw448.make'), () => {
      if (!ok) { status(t('contactset.need_two'), true); return; }
      const name = sp.name.trim() || t('mw448.default_name', { n: (ST.asm.contactSets?.length || 0) + 1 });
      run(t('mw448.undo.make'), () => CS.newSet(ST.asm, name, sp.all ? null : [...sp.ids]), t('mw448.made', { name }));
      ST.setPick = null; renderAll(); highlightAsm();
    }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { setMake: '' } });
    make.disabled = !ok;
    nodes.push(el('div', { className: 'pc-block pc-actions' }, make, btn(t('mw448.cancel'), () => { ST.setPick = null; renderAll(); status(''); }, 'pc-btn btn-line btn-xs-cc', { dataset: { setCancel: '' } })));
    return { head: t('mw448.head'), nodes };
  }

  function rootNodes() {
    if (ST.asm.instances.length < 2 && !ST.asm.contactSets?.length) return [];
    const out = [el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('mw448.head'))];
    for (const s of ST.asm.contactSets || []) {
      const on = check(s.name, s.on !== false, (v) => { unmark(); run(t('mw448.undo.on'), () => CS.setSetOn(ST.asm, s.id, v), t(v ? 'mw448.now_on' : 'mw448.now_off', { name: s.name })); });
      on.dataset.setOn = s.id;
      const nameIn = el('input', { type: 'text', className: 'pc-input', value: s.name, maxLength: 60, 'aria-label': t('mw448.rename'), dataset: { setRename: s.id } });
      nameIn.addEventListener('change', () => run(t('mw448.undo.rename'), () => CS.renameSet(ST.asm, s.id, nameIn.value)));
      out.push(el('div', { className: 'pc-props', dataset: { contactSet: s.id } }, on, nameIn,
        el('span', { className: 'pc-note' }, s.parts ? t('mw448.parts_n', { n: CS.setMembers(ST.asm, s).length }) : t('mw448.all_parts')),
        btn(t('mw448.delete'), () => run(t('mw448.undo.delete'), () => CS.deleteSet(ST.asm, s.id), t('mw448.deleted', { name: s.name })), 'pc-linkbtn', { dataset: { setDelete: s.id } })));
    }
    out.push(el('div', { className: 'pc-actions' }, btn(t('mw448.new'), () => start(), 'pc-btn btn-line btn-xs-cc', { dataset: { setNew: '' } })));
    if (ST.asm.contactSets?.length) {
      if (ST.clashSet && !CS.setById(ST.asm, ST.clashSet)) ST.clashSet = '';
      const only = ctx.selectInput([['', t('mw448.only_all')], ...ST.asm.contactSets.map((s) => [s.id, s.name])], ST.clashSet || '', (v) => { ST.clashSet = v; ST.clashes = null; renderAll(); });
      only.dataset.setOnly = '';
      out.push(el('div', { className: 'pc-props' }, ...field(t('mw448.only'), only)), el('p', { className: 'pc-note' }, t('mw448.note')));
    }
    return [el('div', { className: 'pc-block', dataset: { contactSets: '' } }, ...out)];
  }

  function instNodes(i) {
    const sets = CS.setsOf(ST.asm, i.id);
    if (!sets.length) return [];
    return [el('p', { className: 'pc-note', dataset: { setsOf: i.id } }, t('mw448.in_sets', { names: sets.map((s) => s.name + (s.on === false ? ' (' + t('mw448.off') + ')' : '')).join(', ') }))];
  }

  /** Light the two parts that touch (an overlay, the same one the clearance check uses is its own; this one is separate). */
  function mark(a, b, world = ST.asmPlace?.world) {
    const view = ST.view;
    if (!THREE || !view?.setOverlay || !world) return;
    const group = new THREE.Group();
    for (const id of [a, b]) {
      const inst = instById(id), bd = inst && ST.asmBuilds.get(inst.part);
      if (!bd?.mesh || !world.get(id)) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(bd.mesh.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(bd.mesh.indices), 1));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#d97706', transparent: true, opacity: 0.45, depthWrite: false }));
      m.matrixAutoUpdate = false; m.matrix.fromArray(world.get(id)); m.renderOrder = 9;
      group.add(m);
    }
    view.setOverlay('contactset', group); view.render?.();
  }
  const unmark = () => { if (ST.view?.setOverlay) { ST.view.setOverlay('contactset', null); ST.view.render?.(); } };

  /**
   * A joint value about to move from `from` to `to` with the sets on → where it may go. null when no set is on (nothing to guard).
   * Slower than FRAME_BUDGET_MS: only the released value is tested, and the joint snaps back to `from` if it touches there (said in the log).
   */
  function guard(jointId, key, from, to) {
    if (!active() || !ST.M || from === to) return null;
    let r;
    try {
      r = CS.firstTouch(ST.asm, ST.asmBuilds, ST.M, { joint: jointId, key, from, to, budgetMs: FRAME_BUDGET_MS });
      if (r.timedOut) {
        console.info('contact sets: search over ' + FRAME_BUDGET_MS + ' ms (' + ST.asm.instances.length + ' parts, ' + CS.activeSets(ST.asm).reduce((n, s) => n + CS.setMembers(ST.asm, s).length, 0) + ' in sets): tested at the released value');   // i18n-ignore: log text for the console, not shown
        const one = CS.firstTouch(ST.asm, ST.asmBuilds, ST.M, { joint: jointId, key, from, to, steps: 1, halvings: 0 });
        r = one.stopped ? { ...one, value: from } : one;
      }
    } catch (e) { console.info('contact sets: the stop test failed (' + (e.code || e.message) + ')'); return null; }
    if (r.stopped) { status(t('mw448.stopped', { a: instById(r.a)?.name || r.a, b: instById(r.b)?.name || r.b, value: VALUE_UNIT[key] === 'deg' ? f(r.value) : PU.num(r.value), unit: (VALUE_UNIT[key] === 'deg' ? '°' : ' ' + (PU.isMm() ? 'mm' : PU.words('mm'))) }), true); }
    else unmark();
    if (r.resting?.length) status(t('mw448.resting', { pairs: r.resting.map(([a, b]) => (instById(a)?.name || a) + ' / ' + (instById(b)?.name || b)).join(', ') }), true);
    return r;
  }
  /** After the joint is at its stopped value: light the touching parts. */
  const lightStop = (r) => { if (r?.stopped) mark(r.a, r.b); };
  return { lightStop, panel, rootNodes, instNodes, guard, mark, unmark, start };
}
