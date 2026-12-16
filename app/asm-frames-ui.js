/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-frames-ui.js — Frame to frame between two parts of an assembly, on the page (MW.781). The data and the maths are asm-frames.js.
 * The command asks for a frame on the part to move and then a frame on the part it lands on (clicks on flat faces), and makes the
 * placement. It waits in ST.jointPick (with `frames`), so Esc and every new selection leave it, like the other mate commands.
 *
 *   createFrames(ctx) → { start(), pick(hit) → true when it was for this, panel() → { head, nodes } | null, instNodes(inst) → nodes, clear() }
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as F from './asm-frames.js';
import { frameOf, FRAME_KINDS, FRAME_NUMBERS } from './bodies.js';
import { el } from './ui-util.js';

const TRIADS = 'asm-frames';
const STEPS = { corner: ['mw781.step.corner'], face: ['mw781.step.face'], points: ['mw781.step.origin', 'mw781.step.along_x', 'mw781.step.xy'] };

export function createFrames(ctx) {
  const { ST, status, btn, field, numInput, selectInput, check, msg, commitAsm, instById, highlightAsm, renderAll, updateTools } = ctx;
  const waiting = () => ST.jointPick?.frames || null;
  let lastKind = 'corner';   // how to pick is remembered; Place a copy starts off every time

  function start() {
    if (ST.mode !== 'assembly') return;
    if (!ST.asm.instances.length) return;   // one part is enough: a copy of it can be placed on it
    ST.fasten?.cancel(); ST.placer?.stop();
    ST.jointPick = { a: null, frames: { kind: lastKind, copy: false, done: [], picks: [], inst: null } };
    ST.asmSel = null;
    highlightAsm(); updateTools(); renderAll();
    say();
  }

  /** The prompt for the click now waited for. */
  function prompt() {
    const w = waiting();
    const step = t(STEPS[w.kind][w.picks.length]);
    if (!w.done.length) return t('mw781.pick_moving', { step });
    return t('mw781.pick_target', { name: instById(w.done[0].inst).name, step });
  }
  const say = () => status(prompt(), true);
  const nope = (words) => { status(words, true); return true; };

  function pick(h) {
    const w = waiting();
    if (!w) return false;
    if (!h || h.kind !== 'face' || !h.inst) return nope(t('app.joint.pick_flat'));
    const inst = instById(h.inst), build = ST.asmBuilds.get(inst.part);
    if (w.inst && w.inst !== h.inst) return nope(t('mw781.same_part', { name: instById(w.inst).name }));
    if (!w.done.length && !w.copy) {
      if (inst === ST.asm.instances[0]) return nope(t('mw781.err.grounded', { name: inst.name }));
      if (F.placementOf(ST.asm, inst.id)) return nope(t('mw781.err.already', { name: inst.name }));
    }
    if (w.done.length && !w.copy && h.inst === w.done[0].inst) return nope(t('app.joint.different_part'));
    if (!build?.faces || !build.edges || h.face === undefined) return nope(t('mw781.nope.kernel'));
    const face = build.faces[h.face];
    if (!face || face.type !== 'plane' || !face.name || !face.n) return nope(t('mw781.nope.flat'));
    let ref = null;
    try {
      if (w.kind === 'corner') ref = F.cornerRef(build, face, h.point);
      else if (w.kind === 'face') ref = F.faceEdgeRef(build, face, h.point);
      else {
        w.picks.push(F.vertexRef(build, face, h.point));
        if (w.picks.length < 3) { w.inst = h.inst; ST.jointPick.a = { inst: h.inst, hit: h }; highlightAsm(); renderAll(); say(); return true; }
        ref = { kind: 'points', origin: w.picks[0], x: w.picks[1], xy: w.picks[2] };
      }
      frameOf(ref, F.frameReaders(build));   // refused in words when the picks make no frame
    } catch (e) { w.picks = []; w.inst = null; return nope(e.message); }
    w.done.push({ inst: h.inst, ref });
    w.picks = []; w.inst = null;
    ST.jointPick.a = { inst: h.inst, hit: h };   // what the view highlights
    if (w.done.length < 2) { highlightAsm(); renderAll(); say(); return true; }
    finish(w);
    return true;
  }

  function finish(w) {
    const [from, onto] = w.done;
    if (!w.copy) {
      const why = F.refusal(ST.asm, from.inst, onto.inst);
      if (why) { w.done.pop(); ST.jointPick.a = null; highlightAsm(); renderAll(); return nope(why); }
    }
    ST.jointPick = null;
    let moved;
    try {
      moved = commitAsm(t(w.copy ? 'mw781.undo.copy' : 'mw781.undo.place'), () => {
        let id = from.inst;
        if (w.copy) {
          const src = instById(from.inst), c = A.insertPart(ST.asm, null, { pid: src.part, place: src.place });
          if (src.color) c.color = src.color;
          id = c.id;
        }
        F.addPlacement(ST.asm, { inst: id, to: onto.inst, from: from.ref, onto: onto.ref });
        return id;
      });
    } catch (e) { renderAll(); return nope(e.message); }
    ST.asmSel = { kind: 'inst', id: moved };
    renderAll(); highlightAsm(); updateTools();
    const pr = ST.asmPlace?.problems.find((x) => x.inst === moved && x.framePlace);
    status(pr ? pr.message : t('mw781.done', { a: instById(moved).name, b: instById(onto.inst).name }), !!pr);
    return true;
  }

  /** The frames as triads: those picked so far, or those of the selected placed part. */
  function triads() {
    if (!ST.view?.setTriads) return;
    const w = waiting(), world = ST.asmPlace?.world;
    let list = [];
    if (ST.mode === 'assembly' && ST.asm && world) {
      if (w) {
        for (const d of w.done) {
          const i = instById(d.inst), M = i && world.get(i.id);
          try { if (M) list.push(F.inWorld(frameOf(d.ref, F.frameReaders(ST.asmBuilds.get(i.part))), M)); } catch { /* gone */ }
        }
      } else if (ST.asmSel?.kind === 'inst') {
        const p = F.placementOf(ST.asm, ST.asmSel.id);
        if (p) list = F.worldFrames(ST.asm, p, ST.asmBuilds, world);
      }
    }
    ST.view.setTriads(TRIADS, list);
  }
  const clear = () => ST.view?.setTriads?.(TRIADS, []);

  function panel() {
    const w = waiting();
    triads();
    if (!w) return null;
    const how = selectInput(FRAME_KINDS.map((k) => [k, t('ui.bodies.frame.' + k)]), w.kind, (v) => { w.kind = lastKind = v; w.picks = []; w.inst = null; renderAll(); say(); });
    how.dataset.asmFrameKind = '1';
    const copy = check(t('mw781.copy'), w.copy, (v) => { w.copy = v; w.done = []; w.picks = []; w.inst = null; ST.jointPick.a = null; highlightAsm(); renderAll(); say(); });
    copy.dataset.asmFrameCopy = '1';
    return { head: t('mw781.head'), nodes: [msg(prompt()), el('div', { className: 'pc-block pc-props' }, el('label', { htmlFor: how.id }, t('ui.bodies.frame.pick_as')), el('span', { className: 'pc-slot' }, how), copy), el('p', { className: 'pc-note' }, t('mw781.note'))] };
  }

  /** The offsets and turns of the placement that holds a part, with Remove. */
  function instNodes(i) {
    const p = F.placementOf(ST.asm, i.id);
    if (!p) return [];
    const out = [];
    const pr = ST.asmPlace?.problems.find((x) => x.framePlace === p.id);
    if (pr) out.push(msg(pr.message, 'is-error'));
    const grid = [el('span', { className: 'pc-props-sub' }, t('mw781.head')), el('span', { className: 'span pc-note', dataset: { asmFrameOn: p.to } }, t('mw781.on', { name: instById(p.to)?.name || p.to }))];
    for (const k of FRAME_NUMBERS) {
      const turn = k[0] === 'r';
      const n = numInput(p[k], (v) => commitAsm(t('mw781.undo.change'), () => { F.placementOf(ST.asm, i.id)[k] = v; }), { kind: turn ? 'angle' : 'length', ...(turn ? { min: -3600, max: 3600 } : {}) });
      n.dataset.asmFrame = k;
      grid.push(...field(t(turn ? 'ui.bodies.frame.turn' : 'ui.bodies.frame.offset', { axis: k[1].toUpperCase() }), n));
    }
    grid.push(el('span', { className: 'span pc-actions' }, btn(t('mw781.remove'), () => { commitAsm(t('mw781.undo.remove'), () => F.removePlacement(ST.asm, p.id)); status(t('mw781.removed', { name: i.name })); }, 'pc-btn btn-line btn-xs-cc', { dataset: { asmFrameRemove: '' } })));
    out.push(el('div', { className: 'pc-block pc-props', dataset: { asmFramePanel: '' } }, ...grid));
    return out;
  }

  return { start, pick, panel, instNodes, clear };
}
