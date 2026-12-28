/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-drag-ui.js — 0.14 MW.455: pose a mechanism by dragging a part, and Move point to. The solve is asm-drag-solve.js (DOM-free,
 * Node-tested in tools/partcraft-test/test-asm-drag.mjs); this file is the pointer, the card over the view, the pin toggle and the panel.
 *
 * With the assembly open, no tool running and a jointed part selected, dragging that part in the view pulls the point picked on it
 * toward the pointer (on a plane facing the camera through that point); every free joint on the way follows inside its limits and
 * closed loops stay closed. Shift keeps the part's direction. A part with no joint keeps the free move (Move / Turn), a part held
 * by one planar joint keeps its slide (asm-place-ui.js). One Undo step per drag. The card says the gap to the other parts
 * (refreshed at most every GAP_EVERY_MS, left out above GAP_MAX_PARTS parts) and the joints held at a limit. With a contact
 * set on, the drag stops where two of its parts first touch (the card names them and they are lit).
 *
 * MW.854: what a drag moves is a setting of this browser — 'follow' (joined parts follow, the default) or 'only' (the dragged part
 * alone, as its joints to the parts held still allow: asm-drag-solve.js solveDragOnly). Joints' "return to rest" is not applied to an
 * 'only' drag: it would move the parts that were to stay.
 *
 * MW.1387: a third choice, 'none' (Nothing moves): a left drag on any part is spent. No pull, slide or free move, the view does not turn,
 * the part is selected and there is no card. The assembly may keep its own choice (asm.dragMoves, read in assembly.js): that one is then
 * in use instead of this browser's. Only the open assembly's key is looked at, never a sub-assembly's.
 *
 *   createPosePull(ctx) → { refresh(), rootNodes(), jointNodes(joint), instNodes(inst), flag(joint) → text | null, atLimit(joint) → { key, side } | null }
 */
import { releaseHeld } from './asm-held.js';   // MW.1756
import { askRelease, heldInfo, heldWhy } from './asm-held-ui.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import * as A from './assembly.js';
import * as V from './vec.js';
import * as D from './asm-drag-solve.js';
import { dragStep, alongDrag, heading, takeNotch } from './drag-wheel.js';   // 0.16 MW.1307
import * as C from './asm-clearance.js';
import { captureState } from './asm-states.js';
import { el } from './ui-util.js';

export const GAP_EVERY_MS = 300;   // the gap readout is worked out at most this often while dragging
export const GAP_MAX_PARTS = 40;   // above this many parts the readout is skipped (and the card says so)
const GAP_REACH = 25;   // mm: a gap wider than this reads "more than 25 mm"
const MOVE_PX = 4;
const MODE_KEY = 'cc-pc-drag-moves';
const readMode = () => { try { const v = localStorage.getItem(MODE_KEY); return A.DRAG_MOVES.includes(v) ? v : 'follow'; } catch { return 'follow'; } };

export function createPosePull(ctx) {
  const { ST, ui, btn, numInput, selectInput, check, msg, status, commitAsm, instById } = ctx;
  const st = { pick: null, xyz: [0, 0, 0], armed: false, drag: null, card: null, gapAt: 0, gap: null, last: null, mode: readMode() };
  let bound = false;

  const asm = () => ST.asm;
  const dragMoves = () => asm()?.dragMoves || st.mode;   // MW.1387: the assembly's own choice wins over the browser's
  const view = () => ST.view;
  const world = () => ST.asmPlace?.world;
  const canvas = () => view().canvas;
  const inAsm = () => ST.mode === 'assembly' && !!ST.asm && !ST.asmDraw?.active;
  const ready = () => !!world() && asm().instances.every((i) => ST.asmBuilds.get(i.part)?.mesh && world().get(i.id));
  const num = (v, dp = 3) => V.fmt(v, dp);
  const toolBusy = () => !!(ST.placer?.active || ST.jointPick || ST.fasten?.mode || ST.measure?.active || ST.asmTools?.gizmo || ST.asmTools?.state.viewId || ST.asmClear?.active || ST.motion?.active);

  /** A joint's value held at one of its limits → { key, side } (what the list and the card mark). */
  function atLimit(j) {
    for (const k of A.dofOf(j)) {
      const L = A.limitOf(j, k);
      if (!L) continue;
      const v = A.jointValue(j, k);
      if (v <= L.min + 1e-6) return { key: k, side: 'min' };
      if (v >= L.max - 1e-6) return { key: k, side: 'max' };
    }
    return null;
  }
  const flag = (j) => {
    const a = atLimit(j);
    const bits = [];
    if (D.isPinned(asm(), j.id)) bits.push(t('mw455.flag.pinned'));
    if (a) bits.push(t('mw455.flag.limit'));
    return bits.length ? bits.join(' · ') : null;
  };

  /** The pin toggle on a joint's row in the list; null for a joint with no value to hold. */
  function rowPin(j) {
    if (!A.dofOf(j).length) return null;
    const on = D.isPinned(asm(), j.id);
    const b = el('button', { type: 'button', className: 'btn-icon-cc pc-jointpin', title: t('mw455.pin'), 'aria-label': t('mw455.pin') + ': ' + j.name, 'aria-pressed': String(on), dataset: { rowPin: j.id },
      onclick: () => commitAsm(t('mw455.undo.pin'), () => D.setPinned(asm(), j.id, !D.isPinned(asm(), j.id))) },
    el('i', { className: 'bi bi-pin-angle' + (on ? '-fill' : ''), 'aria-hidden': 'true' }));   // i18n-ignore: icon class names
    return b;
  }

  const snapshot = () => new Map(asm().joints.map((j) => [j.id, Object.fromEntries(A.dofOf(j).map((k) => [k, j[k]]))]));
  const restore = (snap) => { for (const [id, o] of snap) { const j = asm().joints.find((x) => x.id === id); if (!j) continue; for (const [k, v] of Object.entries(o)) { if (v === undefined) delete j[k]; else j[k] = v; } } };
  const valuesOf = (snap) => new Map([...snap].map(([id, o]) => [id, { ...o }]));

  // ---------------------------------------------------------------- the card over the view
  function card() {
    if (!st.card) { st.card = el('div', { className: 'pc-measure', role: 'status', dataset: { asmPose: '' } }); (ctx.ui?.gl?.parentElement || canvas().parentElement).append(st.card); }
    return st.card;
  }
  function dropCard() { st.card?.remove(); st.card = null; }
  function paint({ name, gap, skipped, limits, stopped, done, only, why }) {
    const c = card();
    const rows = [el('p', { className: 'pc-note', dataset: { poseTitle: '' } }, t('mw455.card.pulling', { name }))];
    if (only) rows.push(el('p', { className: 'pc-note', dataset: { poseOnly: why || '' } }, why ? t('mw854.card.' + why) : t('mw854.card.only')));
    if (skipped) rows.push(el('p', { className: 'pc-note', dataset: { poseGap: 'skipped' } }, t('mw455.card.gap_skipped', { max: GAP_MAX_PARTS })));
    else if (gap) rows.push(el('p', { className: 'pc-note', dataset: { poseGap: gap.touch ? 'touch' : gap.d === null ? 'far' : 'near' } }, gap.touch ? t('mw455.card.gap_touch', { n: gap.touch }) : gap.d === null ? PU.say(t, 'mw455.card.gap_far', { max: GAP_REACH }, { max: 'len' }) : PU.say(t, 'mw455.card.gap', { d: num(gap.d), a: gap.a, b: gap.b }, { d: 'len' })));
    for (const j of limits) rows.push(el('p', { className: 'pc-note is-limit', dataset: { poseLimit: j.id } }, t('mw455.card.limit', { name: j.name })));
    if (stopped) rows.push(el('p', { className: 'pc-note is-limit', dataset: { poseStopped: '' } }, stoppedText(stopped)));
    if (done) rows.push(btn(t('mw455.card.save_state'), () => { try { commitAsm(t('mw455.undo.state'), () => captureState(asm(), '')); status(t('mw455.state_saved')); } catch (e) { status(e.message, true); } dropCard(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { poseState: '' } }), btn(t('mw455.card.close'), dropCard, 'pc-btn btn-line btn-xs-cc', { dataset: { poseClose: '' } }));
    c.replaceChildren(...rows);
  }

  const stoppedText = (s) => t('mw455.stopped', { a: instById(s.a)?.name || s.a, b: instById(s.b)?.name || s.b });

  /** The smallest gap between the parts that moved and the others (the Clearance check's own measure) → { d, a, b } | { touch } | { d: null } | null. */
  function gapNow(moved) {
    const M = ST.M;
    if (!M || !ready()) return null;
    const others = asm().instances.filter((i) => !moved.has(i.id));
    const pairs = [];
    for (const m of moved) for (const o of others) pairs.push({ a: m, b: o.id, gap: GAP_REACH });
    if (!pairs.length) return { d: null };
    const r = C.checkClearance(asm(), ST.asmBuilds, world(), M, { pairs });
    if (r.touching.length) return { touch: r.touching.length };
    const row = r.rows[0];
    return row ? { d: row.distance, a: instById(row.a)?.name || row.a, b: instById(row.b)?.name || row.b } : { d: null };
  }

  // ---------------------------------------------------------------- the drag
  function pointerdown(e) {
    if (e.button !== 0 || e.target !== canvas() || !inAsm() || !ready()) return;
    if (st.armed) { pickPoint(e); return; }
    if (toolBusy()) return;
    if (dragMoves() === 'none') { spendDrag(e); return; }
    if (ST.asmSel?.kind !== 'inst') return;
    const id = ST.asmSel.id, inst = instById(id);
    if (!inst || inst === asm().instances[0] || inst.pat || inst.mir || inst.hs) return;
    const mine = asm().joints.filter((j) => j.a.inst === id || j.b.inst === id);
    if (!mine.length) return;   // no joint: the free move stays as it was
    if (mine.length === 1 && mine[0].type === 'planar' && mine[0].b.inst === id && !mine[0].sub && !A.centeredFaces(mine[0])) return;   // a planar joint alone: the slide (asm-place-ui.js)
    const h = view().pickAt(e.clientX, e.clientY, { planes: false, edges: false });
    if (h?.inst !== id) return;
    const w0 = world().get(id);
    const path = D.pathJoints(asm(), ST.asmBuilds, world(), id);
    if (!path) return;
    const only = dragMoves() === 'only';
    if (!path.some((j) => A.dofOf(j).length)) { heldOffer(inst); return; }   // MW.1756: nothing on the way to the grounded part can move
    if (!only && !path.some((j) => !D.isPinned(asm(), j.id) && A.dofOf(j).length)) { status(t('mw455.all_pinned', { name: inst.name }), true); return; }
    const pointW = h.worldPoint;
    const local = V.applyMat(A.rigidInverse(w0), pointW);
    const ray0 = view().ray(e.clientX, e.clientY).ray, n = V.norm(ray0.direction.toArray());
    const worldBefore = new Map(world());
    st.drag = { id, only, why: null, local, pointW, n, snap: snapshot(), x0: e.clientX, y0: e.clientY, moved: false, worldBefore, raf: 0, ev: null, limits: [], answer: null, stopper: undefined, stopped: null };
    view().controls.enabled = false;
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    // MW.1307: a notch moves the part one step along the drag; Esc puts it back
    window.addEventListener('wheel', wheel, { capture: true, passive: false }); window.addEventListener('keydown', key, true); window.addEventListener('blur', up);
  }
  /** MW.1756: a drag that the joints refuse says so, with the offer to remove them. */
  function heldOffer(inst) {
    const info = heldInfo(asm(), inst.id);
    status(info.joints ? t('mw1756.drag', { name: inst.name }) : heldWhy(info.why, inst.name), true);
    if (!info.joints) return;
    ui.status.append(' ', btn(t('mw1756.drag.button'), async () => {
      const now = heldInfo(asm(), inst.id);
      if (!now.joints || !(await askRelease(ctx.ask, now, inst.name))) return;
      commitAsm(t('mw1756.undo'), () => releaseHeld(asm(), inst.id, world(), ST.asmPlace.loops));
      status(t('mw1756.released', { name: inst.name, n: now.joints.length }), true);
    }, 'pc-btn btn-line btn-xs-cc', { dataset: { heldOffer: inst.id } }));
  }
  /** MW.1387 Nothing moves: the view keeps still for this press; once it is a drag the part is selected. A plain click is left to the view. */
  function spendDrag(e) {
    const h = view().pickAt(e.clientX, e.clientY, { planes: false, edges: false });
    const id = h?.inst;
    if (!id || !instById(id)) return;
    const x0 = e.clientX, y0 = e.clientY, pointer = e.pointerId;
    let moved = false;
    view().controls.enabled = false;
    const move = (ev) => { if (ev.pointerId === pointer && Math.hypot(ev.clientX - x0, ev.clientY - y0) > MOVE_PX) moved = true; };
    const end = (ev) => {
      if (ev?.pointerId !== undefined && ev.pointerId !== pointer) return;
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true); window.removeEventListener('blur', end);
      view().controls.enabled = true;
      if (moved && instById(id)) ctx.select(id);
    };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true); window.addEventListener('blur', end);
  }
  function unlisten() {
    window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
    window.removeEventListener('wheel', wheel, { capture: true }); window.removeEventListener('keydown', key, true); window.removeEventListener('blur', up);
  }
  /** Where the pointer alone asks the picked point to be, or null when the view is edge on. */
  function pointerTarget(d) {
    const ray = view().ray(d.ev.x, d.ev.y).ray, o = ray.origin.toArray(), dir = ray.direction.toArray(), den = V.dot(dir, d.n);
    return Math.abs(den) < 1e-6 ? null : V.add(o, V.mul(dir, V.dot(V.sub(d.pointW, o), d.n) / den));
  }
  function wheel(e) {
    const d = st.drag;
    if (!d) return;
    const n = takeNotch(d, e);
    if (!n) return;
    if (!d.ev) d.ev = { x: d.x0, y: d.y0, shift: false };
    const ptr = pointerTarget(d);
    if (!ptr) return;
    const b = view().box, size = b ? Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) : 100;
    const dir = Math.hypot(d.ev.x - d.x0, d.ev.y - d.y0) > MOVE_PX ? heading(d.pointW, ptr) : [1, 0, 0];
    d.w = alongDrag(d.w || [0, 0, 0], dir, n, dragStep({ size, shift: e.shiftKey, ctrl: e.ctrlKey }));
    d.moved = true; d.wheeled = true;
    if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
    step();
    // at a joint limit nothing is stored past it, so turning back answers at once
    if (d.limits.length) d.w = V.sub(V.applyMat(world().get(d.id), d.local), ptr);
  }
  function key(e) {
    const d = st.drag;
    if (e.key !== 'Escape' || !d?.moved) return;
    e.preventDefault(); e.stopImmediatePropagation();
    unlisten();
    view().controls.enabled = true;
    if (d.raf) cancelAnimationFrame(d.raf);
    st.drag = null;
    d.stopper?.dispose();
    restore(d.snap);
    ST.asmPlace = A.placeAll(asm(), ST.asmBuilds, { prev: ST.asmPlace });
    ctx.showInstances(); ctx.sets()?.unmark();
    ctx.renderAll();
    window.addEventListener('pointerup', (ev) => ev.stopPropagation(), { capture: true, once: true });   // the release is not a click
  }
  function move(e) {
    const d = st.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= MOVE_PX) return;
    d.moved = true; d.ev = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; step(); });
  }
  function step(final = false) {
    const d = st.drag;
    if (!d || !d.ev) return;
    const ptr = pointerTarget(d);
    if (!ptr) return;
    const target = d.w ? V.add(ptr, d.w) : ptr;
    const solve = d.only ? D.solveDragOnly : D.solveDrag;
    const ans = solve(asm(), ST.asmBuilds, { inst: d.id, local: d.local, target, keepDirection: d.ev.shift, ...(final ? { maxMs: 400, maxIter: 200 } : {}) });   // on release: a longer look, so the pose settles
    if (d.only) d.why = ans.error === 'held' ? 'held' : ans.error === 'conflict' ? 'conflict' : !ans.error && !ans.free ? 'stuck' : null;
    if (ans.error) { if (d.why) paint({ name: instById(d.id).name, gap: null, skipped: false, limits: [], stopped: null, only: true, why: d.why }); return; }
    // contact sets (MW.448): the way from the pose on screen to the asked one stops at the first touch
    if (d.stopper === undefined) { try { d.stopper = D.contactStopper(asm(), ST.asmBuilds, ST.M); } catch (err) { d.stopper = null; console.info('pose: the contact stop test failed (' + (err.code || err.message) + ')'); } }
    let hit = null;
    if (d.stopper) { try { hit = d.stopper.stop(ans.values); } catch (err) { console.info('pose: the contact stop test failed (' + (err.code || err.message) + ')'); } }
    // MW.854: a stop part of the way is between two poses: the joints to the parts held still are closed again there
    if (hit && d.only) hit = { ...hit, values: D.solveDragOnly(asm(), ST.asmBuilds, { inst: d.id, local: d.local, target, from: hit.values, maxIter: 0 }).values };
    d.answer = hit ? { ...ans, values: hit.values, reached: false } : ans;
    D.applyDragValues(asm(), d.answer);
    ST.asmPlace = A.placeAll(asm(), ST.asmBuilds, { prev: ST.asmPlace });
    ctx.showInstances();
    if (hit?.a) d.stopped = { a: hit.a, b: hit.b };
    else if (!hit) d.stopped = null;
    if (d.stopped) ctx.sets()?.lightStop({ stopped: true, ...d.stopped }); else ctx.sets()?.unmark();
    const limits = asm().joints.filter((j) => atLimit(j));
    d.limits = limits;
    const nowMs = performance.now();
    const tooMany = asm().instances.length > GAP_MAX_PARTS;
    if (!tooMany && nowMs - st.gapAt >= GAP_EVERY_MS) {
      st.gapAt = nowMs;
      const moved = new Set(asm().instances.filter((i) => { const a = d.worldBefore.get(i.id), b = world().get(i.id); return a && b && a.some((v, k) => Math.abs(v - b[k]) > 1e-7); }).map((i) => i.id));
      try { st.gap = gapNow(moved); } catch (err) { st.gap = null; console.info('pose: gap readout failed (' + (err.code || err.message) + ')'); }
    }
    paint({ name: instById(d.id).name, gap: st.gap, skipped: tooMany, limits, stopped: d.stopped, only: d.only, why: d.why });
  }
  function up(e) {
    const d = st.drag;
    unlisten();
    if (d?.wheeled && e?.type === 'pointerup') e.stopPropagation();   // MW.1307: a drag by the wheel alone never moved the pointer: not a click
    view().controls.enabled = true;
    if (!d) return;
    if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
    if (d.ev && d.moved) { st.drag = d; step(true); }   // the last pointer position, settled
    st.drag = null;
    d.stopper?.dispose();
    if (d.moved && d.why) status(t('mw854.card.' + d.why), true);
    if (!d.moved || !d.answer) return;
    const after = snapshot();
    if (JSON.stringify([...after]) === JSON.stringify([...d.snap])) {   // stopped before anything moved: no empty Undo step
      paint({ name: instById(d.id).name, gap: st.gap, skipped: asm().instances.length > GAP_MAX_PARTS, limits: asm().joints.filter((j) => atLimit(j)), stopped: d.stopped, done: true, only: d.only, why: d.why });
      if (d.stopped) status(stoppedText(d.stopped), true);
      return;
    }
    restore(d.snap);
    commitAsm(t('mw455.undo.drag'), () => { restore(after); const back = d.only ? null : ST.rest?.dragReturns(d.snap); if (back?.length) ST.rest.applyTargets(back); });   // 0.14 MW.483: a joint ticked "return to rest" goes back
    const limits = asm().joints.filter((j) => atLimit(j));
    paint({ name: instById(d.id).name, gap: st.gap, skipped: asm().instances.length > GAP_MAX_PARTS, limits, stopped: d.stopped, done: true, only: d.only, why: d.why });
    if (d.stopped) { ctx.sets()?.lightStop({ stopped: true, ...d.stopped }); status(stoppedText(d.stopped), true); }
    else status(d.answer.reached ? t('mw455.dragged', { name: instById(d.id).name }) : PU.say(t, 'mw455.dragged_short', { name: instById(d.id).name, d: num(d.answer.err) }, { d: 'len' }), true);
  }

  // ---------------------------------------------------------------- Move point to
  function pickPoint(e) {
    const sel = ST.asmSel?.kind === 'inst' ? instById(ST.asmSel.id) : null;
    const h = view().pickAt(e.clientX, e.clientY, { planes: false, edges: false });
    e.preventDefault(); e.stopPropagation();
    const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); window.removeEventListener('click', swallow, true); };
    window.addEventListener('click', swallow, true);
    setTimeout(() => window.removeEventListener('click', swallow, true), 400);
    st.armed = false;
    if (!sel || h?.inst !== sel.id) { status(t('mw455.pick_other', { name: sel?.name || '' }), true); ctx.renderAll(); return; }
    st.pick = { inst: sel.id, local: V.applyMat(A.rigidInverse(world().get(sel.id)), h.worldPoint) };
    st.xyz = h.worldPoint.map((v) => +v.toFixed(3));
    status(PU.say(t, 'mw455.picked', { x: num(st.xyz[0]), y: num(st.xyz[1]), z: num(st.xyz[2]) }, { x: 'len', y: 'len', z: 'len' }));
    ctx.renderAll();
  }
  function moveTo() {
    const p = st.pick;
    if (!p || !instById(p.inst)) return;
    if (!st.xyz.every(Number.isFinite)) { status(t('mw455.need_numbers'), true); return; }
    const ans = D.movePointTo(asm(), ST.asmBuilds, { inst: p.inst, local: p.local, target: st.xyz });
    if (ans.error) { status(t('mw455.no_path', { name: instById(p.inst).name }), true); return; }
    commitAsm(t('mw455.undo.move_to'), () => D.applyDragValues(asm(), ans));
    if (ans.reached) status(t('mw455.moved_to', { name: instById(p.inst).name }), true);
    else status(PU.say(t, 'mw455.unreachable', { d: num(ans.err) }, { d: 'len' }), true);
  }

  /** MW.854: the choice of what a drag moves, in the assembly's panel and in a jointed part's. MW.1387: it may be kept with the assembly. */
  function modeNodes() {
    const mode = dragMoves(), kept = !!asm().dragMoves;
    const sel = selectInput([['follow', t('mw854.mode.follow')], ['only', t('mw854.mode.only')], ['none', t('mw1387.mode.none')]], mode, (v) => {
      const next = A.DRAG_MOVES.includes(v) ? v : 'follow';
      if (asm().dragMoves) { commitAsm(t('mw1387.undo'), () => { asm().dragMoves = next; }); return; }   // the file's choice changes; the browser's stays
      st.mode = next;
      try { localStorage.setItem(MODE_KEY, st.mode); } catch { /* no storage: kept until the page closes */ }
      if (next === 'none') dropCard();
      ctx.renderAll();
    });
    sel.dataset.dragMoves = mode;
    const keep = check(t('mw1387.keep'), kept, (v) => commitAsm(t('mw1387.undo'), () => { if (v) asm().dragMoves = dragMoves(); else delete asm().dragMoves; }));
    keep.dataset.dragKeep = kept ? 'on' : 'off';
    const note = { follow: 'mw854.mode.follow_note', only: 'mw854.mode.only_note', none: 'mw1387.mode.none_note' }[mode];
    return [el('div', { className: 'pc-props' }, el('label', { className: 'pc-field' }, el('span', {}, t('mw854.mode.label')), sel), keep),
      el('p', { className: 'pc-note' }, t(note)),
      ...(kept ? [el('p', { className: 'pc-note', dataset: { dragKept: '' } }, t('mw1387.kept_note'))] : [])];
  }
  // MW.1387: also shown with no joint while the choice is Nothing moves or kept, so it can always be changed back
  const rootNodes = () => (asm().joints.length || asm().dragMoves || st.mode === 'none' ? [el('div', { className: 'pc-block' }, ...modeNodes())] : []);

  /** The panel of a part: Move point to. */
  function instNodes(inst) {
    if (inst === asm().instances[0] || inst.pat || inst.mir || inst.hs || !asm().joints.some((j) => j.a.inst === inst.id || j.b.inst === inst.id)) return [];
    const mine = st.pick?.inst === inst.id ? st.pick : null;
    const nodes = [el('p', { className: 'pc-props-sub' }, t('mw455.panel.title')), el('p', { className: 'pc-note' }, t('mw455.panel.drag_note')), ...modeNodes()];
    nodes.push(el('div', { className: 'pc-block pc-actions' }, btn(st.armed ? t('mw455.panel.picking') : t('mw455.panel.pick'), () => { st.armed = !st.armed; if (st.armed) status(t('mw455.pick_hint'), true); ctx.renderAll(); }, 'pc-btn btn-line btn-xs-cc', { 'aria-pressed': String(st.armed), dataset: { posePick: '' } })));
    if (mine) {
      const cur = V.applyMat(world().get(inst.id), mine.local);
      const row = ['X', 'Y', 'Z'].map((lab, k) => {
        const n = numInput(st.xyz[k], (v) => { st.xyz[k] = v; }, { kind: 'length' });
        n.dataset.poseXyz = lab.toLowerCase();
        return el('label', { className: 'pc-field' }, el('span', {}, lab), n);
      });
      nodes.push(el('p', { className: 'pc-note', dataset: { poseNow: '' } }, PU.say(t, 'mw455.panel.now', { x: num(cur[0]), y: num(cur[1]), z: num(cur[2]) }, { x: 'len', y: 'len', z: 'len' })), el('div', { className: 'pc-block pc-props' }, ...row),
        el('div', { className: 'pc-block pc-actions' }, btn(t('mw455.panel.move'), moveTo, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { poseMove: '' } })));
    }
    return nodes;
  }

  /** The panel of a joint: the pin, and a note when a value is held at its limit. */
  function jointNodes(j) {
    if (!A.dofOf(j).length) return [];
    const out = [el('div', { className: 'pc-block pc-props', dataset: { posePin: j.id } }, check(t('mw455.pin'), D.isPinned(asm(), j.id), (v) => commitAsm(t('mw455.undo.pin'), () => D.setPinned(asm(), j.id, v))), el('p', { className: 'pc-note' }, t('mw455.pin_note')))];
    const a = atLimit(j);
    if (a) out.push(el('p', { className: 'pc-note', dataset: { poseAtLimit: a.key } }, t('mw455.at_limit', { value: t('asm.joint.value.' + a.key.toLowerCase()), side: t(a.side === 'min' ? 'mw455.side_min' : 'mw455.side_max') })));
    return out;
  }

  function bind() {
    if (bound || !ST.view) return;
    bound = true;
    canvas().parentElement.addEventListener('pointerdown', pointerdown, true);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.armed) { st.armed = false; ctx.renderAll(); } });
  }
  function refresh() {
    bind();
    if (!inAsm()) { if (st.card) dropCard(); st.pick = null; st.armed = false; return; }
    if (st.pick && !instById(st.pick.inst)) st.pick = null;
    if (st.card && dragMoves() === 'none') dropCard();   // MW.1387
  }
  return { refresh, rootNodes, jointNodes, instNodes, flag, atLimit, rowPin, dragMoves, state: st };
}
