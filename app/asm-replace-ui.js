/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-replace-ui.js — Replace part on the page (0.14 MW.181): the dialog with its preview of the joints, the right-click on a part in
 * the view, the list of joints that need a new place and picking it. The rules are asm-replace.js (DOM-free).
 * Picking a new place uses the assembly's own face picking (ST.jointPick, with `repick`), so Escape and every selection leave it.
 *
 *   createReplace(ctx) → { open(instId), menuItem(instId) → [label, icon, run], pick(hit), panel() → nodes (what is being picked),
 *     rootNodes() → nodes (joints that need a place, and MW.854 joints whose face changed), jointNodes(joint) → nodes,
 *     noteChanges(plan, pid) keeps what an Update or Replace changed under joint faces, forget() }
 */
import { t } from './i18n.js';
import * as R from './asm-replace.js';
import * as A from './assembly.js';
import * as P from './part.js';
import * as V from './vec.js';
import * as PU from './part-units.js';
import { fileHash } from './asm-links.js';
import { isAssemblyText } from './asm-sub-ui.js';
import { el, swapChildren } from './ui-util.js';

export function createReplace(ctx) {
  const { ST, ui, ask, status, btn, field, selectInput, check, msg, commitAsm, instById, jointById, buildPart, asmBuilt, highlightAsm, renderAll, updateTools, mateFromHit, f3 } = ctx;

  const menuItem = (instId) => [t('mw181.menu'), 'bi-arrow-left-right', () => open(instId)];

  // ---------------------------------------------------------------- the dialog
  async function open(instId) {
    await asmBuilt();
    const inst = ST.asm && instById(instId);
    if (!inst) return;
    ST.jointPick = null;
    const asm = ST.asm, oldPid = inst.part;
    const blocked = R.replaceRefusal(asm, instId, null);
    if (blocked) { status(blocked, true); return; }
    const others = Object.entries(asm.parts).filter(([pid]) => pid !== oldPid);
    const count = asm.instances.filter((i) => i.part === oldPid).length;
    const st = { source: 'file', file: null, pid: others[0]?.[0] || null, all: false, takeName: false, plan: null, seq: 0 };
    let goBtn = null;

    const preview = el('div', { className: 'pc-block', dataset: { replacePreview: '' }, role: 'status' });
    const fileIn = el('input', { type: 'file', className: 'pc-input', id: 'pc-replace-file', accept: '.json,application/json', dataset: { replaceFile: '' } });
    const partSel = others.length ? selectInput(others.map(([pid, p]) => [pid, p.name]), st.pid, (v) => { st.pid = v; plan(); }) : null;
    if (partSel) partSel.dataset.replacePart = '';
    const sourceSel = selectInput([['file', t('mw181.source_file')], ...(others.length ? [['here', t('mw181.source_here')]] : [])], 'file', (v) => { st.source = v; rows(); plan(); });
    sourceSel.dataset.replaceSource = '';
    const scopeSel = selectInput([['one', t('mw181.scope_one')], ...(count > 1 ? [['all', t('mw181.scope_all', { n: count })]] : [])], 'one', (v) => { st.all = v === 'all'; plan(); });
    scopeSel.dataset.replaceScope = '';
    const take = check(t('mw181.take_name'), false, (v) => { st.takeName = v; });
    take.dataset.replaceTake = '';
    const grid = el('div', { className: 'pc-props' });
    const rows = () => swapChildren(grid, [...field(t('mw181.source'), sourceSel), ...(st.source === 'file' ? field(t('mw181.file'), fileIn) : field(t('mw181.part'), partSel)), ...field(t('mw181.scope'), scopeSel)]);
    rows();
    const body = el('div', { dataset: { replaceDialog: '' } }, grid, take, el('p', { className: 'pc-note' }, t('mw181.take_name_note')), preview);

    const say = (...nodes) => swapChildren(preview, nodes);
    const setPlan = (p) => { st.plan = p; if (goBtn) goBtn.disabled = !p; };
    function show(p) {
      const total = p.kept.length + p.moved.length + p.lost.length;
      const line = (kind, r) => el('li', { dataset: { replaceRow: kind, joint: r.joint } }, el('span', { className: 'grow' + (kind === 'lost' ? ' is-bad' : '') }, t('mw181.row_' + kind, { name: r.name, d: kind === 'moved' ? f3(r.dist) : '' })));
      const pattern = p.viaPattern ? el('p', { className: 'pc-note', dataset: { replacePattern: '' } }, t('mw181.pattern_note', { n: p.targets.length })) : null;
      say(...[pattern,
        el('p', { dataset: { replaceSum: '', kept: String(p.kept.length), moved: String(p.moved.length), lost: String(p.lost.length) } }, total ? t('mw181.sum', { total, kept: p.kept.length, moved: p.moved.length, lost: p.lost.length }) : t('mw181.sum_none')),
        total ? el('ul', { className: 'pc-list', style: 'max-height: 12rem; overflow: auto' }, ...p.lost.map((r) => line('lost', r)), ...p.moved.map((r) => line('moved', r)), ...p.kept.map((r) => line('kept', r))) : null,
        p.changed.length ? el('div', { className: 'pc-block', dataset: { replaceChanged: String(p.changed.length) } }, el('p', { className: 'pc-props-sub' }, t('mw854.changed.title')),
          el('ul', { className: 'pc-list', style: 'max-height: 8rem; overflow: auto' }, ...p.changed.map((r) => el('li', {}, el('span', { className: 'grow', style: 'white-space:normal; overflow-wrap:anywhere' }, r.name + ': ' + changeText(r.changes)))))) : null].filter(Boolean));
    }
    async function plan() {
      const seq = ++st.seq;
      setPlan(null);
      if (st.source === 'file' && !st.file) { say(el('p', { className: 'pc-note' }, t('mw181.choose_first'))); return; }
      try {
        let next, nextBuild = null;
        if (st.source === 'here') next = { pid: st.pid };
        else {
          say(el('p', { className: 'pc-note' }, t('mw181.building')));
          if (st.file.assembly) next = { assembly: true };
          else {
            next = { part: st.file.part, name: st.file.part.name };
            st.file.build ||= await buildPart(st.file.part);
            if (seq !== st.seq) return;
            nextBuild = st.file.build;
            if (!nextBuild.mesh) { say(msg(t('mw181.no_solid', { file: st.file.name }), 'is-error')); return; }
          }
        }
        const why = R.replaceRefusal(asm, instId, next, { all: st.all });
        if (why) { say(el('p', { className: 'pc-note is-bad', dataset: { replaceRefused: '' } }, why)); return; }
        const p = R.planReplace(asm, instId, next, { all: st.all, builds: ST.asmBuilds, nextBuild });
        setPlan(p);
        show(p);
      } catch (e) { if (seq === st.seq) say(msg(e.message, 'is-error')); }
    }
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files[0];
      st.file = null;
      if (!f) { plan(); return; }
      const text = await f.text();
      if (isAssemblyText(text)) st.file = { name: f.name, assembly: true };
      else { try { st.file = { name: f.name, part: P.readPart(text) }; } catch (e) { setPlan(null); st.seq++; say(msg(e.message, 'is-error')); return; } }
      plan();
    });

    const answer = ask({ title: t('mw181.title', { name: asm.parts[oldPid].name }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t('mw181.go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    goBtn = body.closest('dialog')?.querySelector('button[data-key="go"]');
    if (goBtn) goBtn.disabled = true;
    plan();
    if (await answer !== 'go' || !st.plan || ST.asm !== asm || !instById(instId)) return;
    apply(st.plan, st.takeName);
  }

  function apply(p, takeName) {
    const world = ST.asmPlace?.world || null;
    let done;
    try { done = commitAsm(t('mw181.undo'), () => R.applyReplace(ST.asm, p, { takeName, world })); } catch (e) { status(e.message, true); return; }
    noteChanges(p, done.pid);
    // joints that need a place, and joints whose face changed, are listed in the assembly's own panel
    ST.asmSel = p.lost.length || p.changed.length ? null : { kind: 'inst', id: p.instId };
    renderAll(); highlightAsm();
    status(t('mw181.done', { kept: p.kept.length, moved: p.moved.length, lost: p.lost.length }) + (p.changed.length ? ' ' + t('mw854.changed.status', { n: p.changed.length }) : ''), true);
  }

  // ---------------------------------------------------------------- MW.854: joints whose face is no longer as it was
  const changeOne = (c) => {
    if (c.kind === 'radius') return PU.say(t, 'mw854.change.radius', { from: f3(c.from), to: f3(c.to) }, { from: 'len', to: 'len' });
    if (c.kind === 'turn') return t('mw854.change.turn_' + c.what, { deg: V.fmt(c.deg, 2) });
    const key = 'mw854.change.' + (c.from === 'round' ? 'now_flat' : 'now_round');
    return PU.say(t, key, { r: f3(c.r) }, { r: 'len' });
  };
  const changeText = (list) => [...new Set(list.map(changeOne))].join('; ');
  /** Kept for this session (not in the file); a row shows while its part is the one the update gave it, so Undo takes it away. */
  function noteChanges(plan, pid) {
    const kept = (ST.jointChanges || []).filter((r) => r.pid !== pid && r.pid !== plan.oldPid);   // what another part's update said stays
    const hash = plan.changed.length ? fileHash(ST.asm.parts[pid].part) : null;
    ST.jointChanges = [...kept, ...plan.changed.map((r) => ({ joint: r.joint, pid, hash, changes: r.changes }))];
  }
  const forget = () => { ST.jointChanges = []; };
  function changedRows() {
    const hashes = new Map();
    const hashOf = (pid) => { if (!hashes.has(pid)) hashes.set(pid, ST.asm.parts[pid] ? fileHash(ST.asm.parts[pid].part) : null); return hashes.get(pid); };
    const rows = new Map();   // one row a joint, also when both its parts changed
    for (const r of ST.jointChanges || []) if (jointById(r.joint) && hashOf(r.pid) === r.hash) rows.set(r.joint, { joint: r.joint, changes: [...(rows.get(r.joint)?.changes || []), ...r.changes] });
    return [...rows.values()];
  }
  function changedNodes() {
    const rows = changedRows();
    if (!rows.length) return [];
    return [el('div', { className: 'pc-block', dataset: { jointsChanged: String(rows.length) } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('mw854.changed.title')),
      el('ul', { className: 'pc-list' }, ...rows.map((r) => el('li', { dataset: { changedRow: r.joint } }, el('button', { type: 'button', className: 'pc-linkbtn grow', style: 'text-align:left; white-space:normal; overflow-wrap:anywhere', dataset: { changedSelect: r.joint },
        onclick: () => { ST.asmSel = { kind: 'joint', id: r.joint }; renderAll(); highlightAsm(); } }, jointById(r.joint).name + ': ' + changeText(r.changes))))),
      el('div', { className: 'pc-actions' }, btn(t('mw854.changed.dismiss'), () => { forget(); renderAll(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { changedDismiss: '' } })))];
  }

  // ---------------------------------------------------------------- picking a new place
  const repick = () => ST.jointPick?.repick || null;

  function startPick(jointId, side = null) {
    const j = jointById(jointId);
    const s = side || (j && R.lostEnds(j)[0]);
    if (!s) return;
    ST.asmSel = { kind: 'joint', id: jointId };
    ST.jointPick = { a: null, repick: { joint: jointId, side: s } };
    renderAll(); updateTools(); highlightAsm();
    status(hint(j, s), true);
  }
  const hint = (j, side) => t(!R.isLostHole(j[side]) ? 'mw181.pick_face' : R.isLostFace(j[side]) ? 'mw181.pick_hole_face' : 'mw181.pick_hole', { name: instById(j[side].inst).name });

  /** A click in the view while a new place is wanted. → true when it was for this. */
  function pick(h) {
    const want = repick();
    if (!want) return false;
    const j = jointById(want.joint);
    if (!j || !R.isLost(j[want.side])) { ST.jointPick = null; renderAll(); return false; }
    const old = j[want.side], inst = instById(old.inst);
    if (!h || h.kind !== 'face' || h.inst !== inst.id) { status(t('mw181.pick_wrong', { name: inst.name }), true); return true; }
    // when the joint still knows its face, a click anywhere at the hole will do (the face itself may be against the other part)
    const end = R.isLostFace(old) ? mateFromHit(h) : { inst: inst.id, plane: old.plane };
    if (!end) { status(t('app.joint.face_curved'), true); return true; }
    if (R.isLostHole(old)) {
      const axis = nearestAxis(end, h.point, ST.asmBuilds.get(inst.part), ST.asm.parts[inst.part].part);
      if (!axis) { status(t('mw181.pick_no_hole'), true); return true; }
      end.axis = axis;
    }
    ST.jointPick = null;
    commitAsm(t('mw181.pick'), () => { jointById(want.joint)[want.side] = { inst: end.inst, plane: end.plane, ...(end.axis ? { axis: end.axis } : {}) }; });
    const left = R.lostEnds(jointById(want.joint))[0];
    if (left) { startPick(want.joint, left); return true; }
    ST.asmSel = R.lostJoints(ST.asm).length ? null : { kind: 'joint', id: want.joint };
    renderAll(); highlightAsm();
    status(t('mw181.mended', { joint: jointById(want.joint).name }));
    return true;
  }

  /** The axis square to the joint's face that passes nearest the click → { feature, index? } or null. */
  function nearestAxis(end, point, build, part) {
    let best = null, d = Infinity;
    for (const a of A.axesOf(build, part)) {
      const ref = { feature: a.feature, ...(a.index !== undefined ? { index: a.index } : {}) };
      try {
        const m = A.mateFrame({ ...end, axis: ref }, build, part);
        const n = V.norm(a.d);
        if (Math.abs(V.dot(n, [m[8], m[9], m[10]])) < Math.cos(Math.PI / 180)) continue;
        const w = V.sub(point, a.o), off = V.len(V.sub(w, V.mul(n, V.dot(w, n))));
        if (off < d) { d = off; best = ref; }
      } catch { /* an axis that does not cross this face */ }
    }
    return best;
  }

  // ---------------------------------------------------------------- panels
  const pickButton = (j) => btn(t('mw181.pick'), () => startPick(j.id), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { replacePick: j.id } });

  function panel() {
    const want = repick();
    const j = want && jointById(want.joint);
    if (!j || !R.isLost(j[want.side])) return null;
    return { head: j.name, nodes: [msg(hint(j, want.side)), el('div', { className: 'pc-block pc-actions' }, btn(t('mw181.pick_stop'), () => { ST.jointPick = null; renderAll(); updateTools(); status(t('mw181.pick_left')); }, 'pc-btn btn-line btn-xs-cc', { dataset: { replaceStop: '' } }))] };
  }

  function rootNodes() {
    const lost = R.lostJoints(ST.asm);
    if (!lost.length) return changedNodes();
    return [...changedNodes(), el('div', { className: 'pc-block', dataset: { replaceLost: String(lost.length) } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('mw181.lost_title')),
      el('ul', { className: 'pc-list' }, ...lost.map((j) => el('li', {}, el('span', { className: 'grow', style: 'white-space:normal; overflow-wrap:anywhere' }, j.name + ' (' + R.lostEnds(j).map((s) => instById(j[s].inst)?.name).join(', ') + ')'), pickButton(j)))))];
  }

  const jointNodes = (j) => {
    const row = changedRows().find((r) => r.joint === j.id);
    return [...(row ? [el('p', { className: 'pc-note', dataset: { jointChange: j.id } }, t('mw854.changed.joint', { what: changeText(row.changes) }))] : []),
      ...(R.lostEnds(j).length ? [el('div', { className: 'pc-block pc-actions' }, pickButton(j))] : [])];
  };

  // ---------------------------------------------------------------- right-click on a part in the view
  let down = null, pop = null;
  ui.gl.addEventListener('pointerdown', (e) => { down = e.button === 2 ? { x: e.clientX, y: e.clientY } : null; });
  ui.gl.addEventListener('pointerup', async (e) => {
    const from = down;
    down = null;
    if (!from || e.button !== 2 || e.pointerType === 'touch' || ST.mode !== 'assembly' || ST.jointPick || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
    const hit = ST.view.pickAt(e.clientX, e.clientY, { planes: false, edges: false });
    if (!hit?.inst) return;
    const x = e.clientX, y = e.clientY;
    const { openMenu } = await import('/assets/js/app-workspace-popout.js');
    ST.asmSel = { kind: 'inst', id: hit.inst };
    renderAll(); highlightAsm();
    pop?.close();
    const anchor = el('button', { type: 'button', tabIndex: -1, 'aria-label': instById(hit.inst).name, style: `position:fixed;left:${x}px;top:${y}px;width:0;height:0;padding:0;border:0;opacity:0` });
    document.body.append(anchor);
    pop = openMenu(anchor, instById(hit.inst).name, [ST.copyNewMenu?.(hit.inst), ST.configMenu?.(hit.inst), ST.noPickMenu?.(hit.inst), menuItem(hit.inst), ST.mountUi?.menuItem(hit.inst), ...(ST.unloadMenus?.([hit.inst]) || [])].filter(Boolean));   // 0.14 MW.245: Change configuration
    pop.onClose = () => anchor.remove();
  });

  return { open, menuItem, pick, panel, rootNodes, jointNodes, noteChanges, forget };
}
