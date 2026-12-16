/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-tangent-ui.js — the Tangent joint on the page (MW.82): pick a round face (cylinder or sphere), then the face it rides on (flat,
 * cylinder or sphere). The part moves the shortest way to contact. The picking uses the assembly's own face picking (ST.jointPick,
 * with `tangent`), so Esc and every selection leave it. The geometry is asm-tangent.js; the joint is assembly.js's.
 *
 *   createTangent(ctx) → { start(), pick(hit) → true when it was for this, panel() → { head, nodes } | null, jointNodes(joint) → nodes }
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import { INSIDE_PAIRS, roundRef } from './asm-tangent.js';
import { el } from './ui-util.js';

export function createTangent(ctx) {
  const { ST, status, check, msg, commitAsm, instById, jointById, mateFromHit, highlightAsm, renderAll, updateTools } = ctx;
  const mode = () => ST.jointPick?.tangent || null;

  function start() {
    if (ST.mode !== 'assembly') return;
    if (ST.asm.instances.length < 2) { status(t('app.joint.need_two')); return; }
    ST.fasten?.cancel(); ST.placer?.stop();
    ST.jointPick = { a: null, tangent: { inside: false } };
    ST.asmSel = null;
    highlightAsm(); updateTools(); renderAll();
    status(t('asm.tangent.pick_round'), true);
  }

  /** The round face under a hit → an end, or null. */
  function roundEnd(h) {
    const inst = instById(h.inst), build = ST.asmBuilds.get(inst.part), shown = ST.cuts?.buildOf(inst, build) || build;
    if (h.face === undefined) return null;
    const ref = roundRef(shown, h.face, h.point);
    return ref ? { inst: h.inst, plane: ref } : null;
  }

  function pick(h) {
    const m = mode();
    if (!m) return false;
    if (!h || h.kind !== 'face' || !h.inst) { status(t(ST.jointPick.a ? 'asm.tangent.pick_other_short' : 'asm.tangent.pick_round'), true); return true; }
    const round = roundEnd(h);
    if (!ST.jointPick.a) {
      if (!round) { status(t('asm.tangent.err.round_first'), true); return true; }
      ST.jointPick.a = { ...round, hit: h };
      highlightAsm(); renderAll();
      status(t('asm.tangent.pick_other', { name: instById(h.inst).name }), true);
      return true;
    }
    if (h.inst === ST.jointPick.a.inst) { status(t('app.joint.different_part'), true); return true; }
    const b = round || mateFromHit(h);
    if (!b) { status(t('asm.tangent.err.other_face'), true); return true; }
    const a = { inst: ST.jointPick.a.inst, plane: ST.jointPick.a.plane };
    let opts;
    try {
      opts = A.tangentStart(ST.asm, ST.asmBuilds, ST.asmPlace.world, a, b, { inside: m.inside });
      A.addJoint({ ...ST.asm, joints: [...ST.asm.joints] }, 'tangent', a, b, opts);   // a try on a copy, so a refusal makes no undo step
    } catch (e) { status(e.message, true); return true; }
    ST.jointPick = null;
    const j = commitAsm(t('asm.tangent.undo'), () => A.addJoint(ST.asm, 'tangent', a, b, opts));
    ST.asmSel = { kind: 'joint', id: j.id };
    renderAll(); highlightAsm();
    const pr = ST.asmPlace.problems.find((x) => x.joint === j.id);
    status(pr ? pr.message : t('asm.tangent.made', { joint: j.name, a: instById(a.inst).name, b: instById(b.inst).name }));
    return true;
  }

  const insideBox = (on, set) => { const c = check(t('asm.tangent.inside'), on, set); c.dataset.tangentInside = ''; return c; };

  function panel() {
    const m = mode();
    if (!m) return null;
    const a = ST.jointPick.a;
    return { head: t('asm.tangent.head'), nodes: [
      msg(a ? t('asm.tangent.pick_other', { name: instById(a.inst).name }) : t('asm.tangent.pick_round')),
      el('div', { className: 'pc-block pc-props' }, insideBox(m.inside, (v) => { m.inside = v; renderAll(); })),
      el('p', { className: 'pc-note' }, t('asm.tangent.note'))] };
  }

  /** A tangent joint's own panel rows: what it holds, and Inside where the other face is round. */
  function jointNodes(j) {
    if (j.type !== 'tangent') return [];
    const out = [el('p', { className: 'pc-note', dataset: { tangentPair: j.pair } }, t('asm.tangent.pair.' + j.pair))];
    if (INSIDE_PAIRS.has(j.pair)) {
      const box = insideBox(!!j.inside, (v) => {
        try { A.tangentGeometry(ST.asm, ST.asmBuilds, { ...jointById(j.id), inside: v }); }
        catch (e) { status(e.message, true); renderAll(); return; }
        commitAsm(t('asm.tangent.undo_inside'), () => { const x = jointById(j.id); if (v) x.inside = true; else delete x.inside; });
      });
      if (j.sub) box.querySelector('input')?.setAttribute('disabled', '');
      out.push(el('div', { className: 'pc-block pc-props' }, box));
    }
    return out;
  }

  return { start, pick, panel, jointNodes };
}
