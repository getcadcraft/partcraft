/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-center-ui.js — the Center joint on the page (0.14 MW.395): a part held midway between two faces of another.
 * The command asks in turn for the two faces on the first part, then the two faces on the second (Enter after one face = a plain
 * end), then makes a planar joint between the two middle planes. The middle is found by assembly.js mateFrame (End.plane2), so the
 * solver is untouched. The picking uses the assembly's own face picking (ST.jointPick, with `center`), so Esc and every selection leave it.
 *
 *   createCenter(ctx) → { start(), pick(hit) → true when it was for this, enter(), panel() → { head, nodes } | null, jointNodes(joint) → nodes }
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import { el } from './ui-util.js';

export function createCenter(ctx) {
  const { ST, status, btn, msg, commitAsm, instById, jointById, mateFromHit, highlightAsm, renderAll, updateTools } = ctx;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const centre = () => ST.jointPick?.center || null;

  function start() {
    if (ST.mode !== 'assembly') return;
    if (ST.asm.instances.length < 2) { status(t('app.joint.need_two')); return; }
    ST.fasten?.cancel(); ST.placer?.stop();
    ST.jointPick = { a: null, center: { step: 0, ends: [[], []] } };
    ST.asmSel = null;
    highlightAsm(); updateTools(); renderAll();
    status(t('mw395.pick_a1'), true);
  }

  /** The refusal in words when `plane2` cannot be the second face of an end on `first` (not parallel, or gone); '' when it can. */
  function refusal(inst, first, second) {
    try { A.mateFrame({ inst, plane: first, plane2: second }, ST.asmBuilds.get(instById(inst).part), ST.asm.parts[instById(inst).part].part); return ''; }
    catch (e) { return e.message; }
  }

  function finishEnd() {
    const c = centre();
    if (c.step === 0) {
      c.step = 1;
      status(t('mw395.pick_b1', { name: instById(c.ends[0][0].inst).name }), true);
      renderAll(); return;
    }
    const mk = (list) => ({ inst: list[0].inst, plane: clone(list[0].plane), ...(list[1] ? { plane2: clone(list[1].plane) } : {}) });
    const a = mk(c.ends[0]), b = mk(c.ends[1]);
    ST.jointPick = null;
    const j = commitAsm(t('mw395.undo'), () => A.addJoint(ST.asm, 'planar', a, b));
    ST.asmSel = { kind: 'joint', id: j.id };
    renderAll(); highlightAsm();
    const pr = ST.asmPlace.problems.find((x) => x.joint === j.id);
    status(pr ? pr.message : t('mw395.done', { joint: j.name, a: instById(a.inst).name, b: instById(b.inst).name }));
  }

  /** Enter: the end being picked uses the one face it has. */
  function enter() {
    const c = centre();
    if (!c || c.again) return false;
    if (!c.ends[c.step].length) { status(t('mw395.need_one'), true); return true; }
    if (c.ends[c.step].length === 1) finishEnd();
    return true;
  }

  function pick(h) {
    const c = centre();
    if (!c) return false;
    if (!h || h.kind !== 'face' || !h.inst) { status(t('app.joint.pick_flat'), true); return true; }
    const end = mateFromHit(h);
    if (!end) { status(t('app.joint.face_curved'), true); return true; }
    if (c.again) {   // one face of a finished joint, picked again
      const j = jointById(c.again.joint), e = j?.[c.again.side];
      if (!e || e.inst !== end.inst) { status(t('mw395.again_same_part', { name: instById(e?.inst)?.name || '' }), true); return true; }
      const key = c.again.key, first = key === 'plane' ? end.plane : e.plane, second = key === 'plane' ? e.plane2 : end.plane;
      const why = second ? refusal(e.inst, first, second) : '';
      if (why) { status(why, true); return true; }
      ST.jointPick = null;
      commitAsm(t('mw395.undo_again'), () => { jointById(c.again.joint)[c.again.side][key] = clone(end.plane); });
      renderAll(); highlightAsm();
      status(t('mw395.again_done'));
      return true;
    }
    const cur = c.ends[c.step];
    if (!cur.length) {
      if (c.step === 1 && end.inst === c.ends[0][0].inst) { status(t('app.joint.different_part'), true); return true; }
      cur.push({ ...end, hit: h });
      ST.jointPick.a = { ...end, hit: h };   // what the view highlights
      highlightAsm(); renderAll();
      status(t('mw395.pick_second', { name: instById(h.inst).name }), true);
      return true;
    }
    if (end.inst !== cur[0].inst) { status(t('mw395.same_part', { name: instById(cur[0].inst).name }), true); return true; }
    const why = refusal(end.inst, cur[0].plane, end.plane);
    if (why) { status(why, true); return true; }
    cur.push({ ...end, hit: h });
    finishEnd();
    return true;
  }

  function panel() {
    const c = centre();
    if (!c) return null;
    const nodes = [msg(c.again ? t('mw395.again_hint') : c.ends[c.step].length ? t('mw395.pick_second', { name: instById(c.ends[c.step][0].inst).name }) : c.step ? t('mw395.pick_b1', { name: instById(c.ends[0][0].inst).name }) : t('mw395.pick_a1')), el('p', { className: 'pc-note' }, t('mw395.note'))];
    if (!c.again && c.ends[c.step].length === 1) nodes.push(el('div', { className: 'pc-block pc-actions' }, btn(t('mw395.use_one_pick'), () => enter(), 'pc-btn btn-line btn-xs-cc', { dataset: { centerOneFace: '' } })));
    return { head: t('mw395.head'), nodes };
  }

  /** The faces of a Center joint's ends, with the buttons to pick one again or to keep one face only. */
  function jointNodes(j) {
    const out = [];
    for (const side of ['a', 'b']) {
      const e = j[side];
      if (!e.plane2) continue;
      const name = instById(e.inst)?.name || '';
      const again = (key) => () => { ST.asmSel = { kind: 'joint', id: j.id }; ST.jointPick = { a: null, center: { again: { joint: j.id, side, key } } }; renderAll(); updateTools(); highlightAsm(); status(t('mw395.again_hint'), true); };
      out.push(el('p', { className: 'pc-note', dataset: { centerFaces: side } }, t('mw395.faces', { name })),
        el('div', { className: 'pc-block pc-actions' },
          btn(t('mw395.first_again'), again('plane'), 'pc-btn btn-line btn-xs-cc', { dataset: { centerAgain: side + ':plane' } }),
          btn(t('mw395.second_again'), again('plane2'), 'pc-btn btn-line btn-xs-cc', { dataset: { centerAgain: side + ':plane2' } }),
          btn(t('mw395.use_one'), () => commitAsm(t('mw395.undo_one'), () => { delete jointById(j.id)[side].plane2; }), 'pc-btn btn-line btn-xs-cc', { dataset: { centerOne: side }, disabled: !!j.sub })));
    }
    return out;
  }

  return { start, pick, enter, panel, jointNodes };
}
