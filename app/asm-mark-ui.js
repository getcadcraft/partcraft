/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-mark-ui.js — MW.1483: the mark of a joint on its face, dragged with the pointer, and the From… pick under Offset X, Y and Z.
 *
 * The mark is at the first side's mate frame moved by the joint's X and Y offsets. While a joint is being made (its first side
 * picked) or a joint is selected, dragging the mark moves it in the face's plane: it catches corners, straight-edge middles, circle
 * centers and the face's middle (asm-from.js), and otherwise whole Length steps from the origin; Shift frees it, the wheel steps it
 * (drag-wheel.js), Esc puts it back, and the release is one Undo step. A Tangent joint on a cylinder moves along its axis and round it.
 *
 *   createJointMark(ctx) → { sync(), pick(h, e) → bool, offsetNodes(joint, key, input) → nodes, moveNodes(joint) → nodes,
 *                            pendingXY() → { ox, oy } }
 */
import * as A from './assembly.js';
import * as F from './asm-from.js';
import * as TR from './topo-refs.js';
import { originEnd } from './asm-origin.js';
import { markLines } from './connectors-ui.js';
import { dragStep, heading, alongDrag, takeNotch } from './drag-wheel.js';
import * as V from './vec.js';
import * as PU from './part-units.js';
import { THREE } from './view3d.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

const GRAB = 11;      // px from the mark that takes hold of it
const EDGE_PX = 7;    // px from a straight edge that picks the edge and not the face
const MOVE_PX = 4;
const R = Math.PI / 180;

export function createJointMark({ ST, btn, check, msg, status, commitAsm, instById, jointById, showInstances, renderAll }) {
  const group = new THREE.Group();
  let bound = false, drawn = '', drag = null, tag = null;

  const inAsm = () => ST.mode === 'assembly' && !!ST.asm && !ST.asmDraw?.active;
  const busy = () => !!(ST.placer?.active || ST.fasten?.mode || ST.measure?.active || ST.asmTools?.gizmo || ST.asmClear?.active || ST.motion?.active || ST.fromPick);
  const making = () => { const p = ST.jointPick; return p?.a && !p.repick && !p.center && !p.frames && !p.tangent ? p : null; };

  /** What the mark stands for now: { id, j (the joint, or a stand-in while it is made), kind: 'plane' | 'cylinder' } or null. */
  function target() {
    if (!inAsm() || !ST.asmBuilds) return null;
    if (making()) { const p = making(); return { id: null, j: { a: p.a, ...p.xy }, kind: 'plane' }; }
    if (ST.jointPick || ST.asmSel?.kind !== 'joint') return null;
    const j = jointById(ST.asmSel.id);
    if (!j || j.sub) return null;
    if (j.type === 'tangent') return j.pair === 'cc' || j.pair === 'sc' ? { id: j.id, j, kind: 'cylinder' } : null;
    return A.XY_TYPES.has(j.type) ? { id: j.id, j, kind: 'plane' } : null;
  }

  const sideOfEnd = (end) => {
    const inst = instById(end.inst), part = inst && ST.asm.parts[inst.part]?.part, build = inst && ST.asmBuilds.get(inst.part);
    const o = ST.view?.instances?.find((i) => i.id === end.inst);
    return inst && part && build && o ? { inst, part, build, matrix: o.matrix } : null;
  };

  /** The face (or cylinder) the mark moves on, as it is now → null when it cannot be read. */
  function geometry(tg) {
    try {
      if (tg.kind === 'cylinder') {
        const s = sideOfEnd(tg.j.b), g = A.tangentGeometry(ST.asm, ST.asmBuilds, tg.j);
        if (!s || !g.B.d) return null;
        const d = V.norm(g.B.d), e1 = V.frameFor(d, [0, 0, 0]).x;
        return { ...s, cyl: { o: g.B.o, d, e1, e2: V.cross(d, e1), r: g.B.r } };
      }
      const s = sideOfEnd(tg.j.a);
      if (!s) return null;
      const m = A.mateFrame(tg.j.a, s.build, s.part), col = (k) => [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]];
      return { ...s, frame: m, x: col(0), y: col(1), z: col(2), o: col(3) };
    } catch { return null; }
  }

  /** The mark's frame in the view. */
  function markFrame(tg, g) {
    if (g.cyl) {
      const c = g.cyl, a = (tg.j.around || 0) * R, n = V.add(V.mul(c.e1, Math.cos(a)), V.mul(c.e2, Math.sin(a)));
      const p = V.add(V.add(c.o, V.mul(c.d, tg.j.along || 0)), V.mul(n, c.r));
      return { o: V.applyMat(g.matrix, p), x: V.applyDir(g.matrix, c.d), y: V.applyDir(g.matrix, V.cross(n, c.d)), z: V.applyDir(g.matrix, n) };
    }
    const p = V.add(g.o, V.add(V.mul(g.x, tg.j.ox || 0), V.mul(g.y, tg.j.oy || 0)));
    return { o: V.applyMat(g.matrix, p), x: V.applyDir(g.matrix, g.x), y: V.applyDir(g.matrix, g.y), z: V.applyDir(g.matrix, g.z) };
  }

  const toScreen = (p) => {   // a point in the view's own coordinates → client [x, y]
    const r = ST.view.canvas.getBoundingClientRect(), v = new THREE.Vector3(...p).project(ST.view.camera);
    return v.z < -1 || v.z > 1 ? null : [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  };
  const screenOf = (matrix) => (p) => toScreen(V.applyMat(matrix, p));

  function clearGroup() {
    for (const o of [...group.children]) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    drawn = '';
    if (ST.view) delete ST.view.canvas.parentElement.dataset.jointMark;
  }

  function bind() {
    if (bound || !ST.view) return;
    bound = true;
    ST.view.scene.add(group);
    const clear = ST.view.clearInstances.bind(ST.view);
    ST.view.clearInstances = (...args) => { clearGroup(); return clear(...args); };   // leaving the assembly takes the mark with it
    ST.view.canvas.parentElement.addEventListener('pointerdown', pointerdown, true);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ST.fromPick && !drag) { e.preventDefault(); e.stopImmediatePropagation(); ST.fromPick = null; status(t('mw1483.from.left')); renderAll(); } }, true);
  }

  /** Draw the mark where it is now (nothing when there is none to drag). */
  function sync() {
    if (!ST.view) return;
    bind();
    if (ST.fromPick && (!inAsm() || ST.jointPick || ST.asmSel?.id !== ST.fromPick.joint)) ST.fromPick = null;
    const tg = target(), g = tg && geometry(tg);
    if (!g) { if (group.children.length) { clearGroup(); ST.view.render(); } return; }
    const f = markFrame(tg, g), size = ST.view.size * 0.07;
    const at = toScreen(f.o);
    if (at) ST.view.canvas.parentElement.dataset.jointMark = at.map((v) => v.toFixed(1)).join(',');
    const key = JSON.stringify([f, size]);
    if (key === drawn && group.children.length) return;
    clearGroup(); drawn = key;
    if (at) ST.view.canvas.parentElement.dataset.jointMark = at.map((v) => v.toFixed(1)).join(',');
    group.add(...markLines(THREE, f, size));
    ST.view.render();
  }

  // ---------------------------------------------------------------- the drag
  const KEYS = ['a', 'ox', 'oy', 'from', 'expr', 'along', 'around'];
  const snap = (j) => JSON.stringify(Object.fromEntries(KEYS.filter((k) => j[k] !== undefined).map((k) => [k, j[k]])));
  function restore(j, s) { const o = JSON.parse(s); for (const k of KEYS) { if (o[k] === undefined) delete j[k]; else j[k] = o[k]; } }

  /** Write the mark's place into a joint (or the stand-in of one being made). */
  function write(j, d, pos) {
    if (d.kind === 'cylinder') { j.along = pos[0]; j.around = pos[1]; return; }
    for (const [key, v] of [['ox', pos[0]], ['oy', pos[1]]]) {
      if (j.expr) delete j.expr[key];
      F.setOffsetValue(j, d.g.frame, d.g.build, key, v);
    }
  }

  /** Where the pointer's ray meets the face or cylinder, in the mark's own two numbers. */
  function underPointer(d, x, y) {
    const ray = ST.view.ray(x, y).ray, inv = A.rigidInverse(d.g.matrix);
    const o = V.applyMat(inv, ray.origin.toArray()), dir = V.applyDir(inv, ray.direction.toArray());
    if (d.kind === 'cylinder') {
      const c = d.g.cyl;
      const w = V.sub(o, c.o), across = (v) => V.sub(v, V.mul(c.d, V.dot(v, c.d)));
      const wa = across(w), da = across(dir), aa = V.dot(da, da);
      if (aa < 1e-12) return null;
      const b = V.dot(wa, da), disc = b * b - aa * (V.dot(wa, wa) - c.r * c.r);
      const s = disc > 0 ? (-b - Math.sqrt(disc)) / aa : -b / aa;   // past the outline: the nearest point of the ray to the axis
      const p = V.sub(V.add(o, V.mul(dir, s)), c.o);
      return [V.dot(p, c.d), Math.atan2(V.dot(p, c.e2), V.dot(p, c.e1)) / R];
    }
    const den = V.dot(dir, d.g.z);
    if (Math.abs(den) < 1e-6) return null;   // the face is seen edge on
    const p = V.sub(V.add(o, V.mul(dir, V.dot(V.sub(d.g.o, o), d.g.z) / den)), d.g.o);
    return [V.dot(p, d.g.x), V.dot(p, d.g.y)];
  }

  const partSize = (build) => { const b = build.stats?.bbox; return b ? Math.max(...b.max.map((v, k) => v - b.min[k]), 1) : 100; };
  const steps = (d, mods) => {
    const length = dragStep({ size: partSize(d.g.build), ...mods });
    return d.kind === 'cylinder' ? [length, dragStep({ kind: 'angle', ...mods })] : [length, length];
  };

  /** The place the drag asks for now → { pos, hit (a catch) | null }. */
  function asked(d) {
    const raw = underPointer(d, d.ev.x, d.ev.y);
    if (!raw) return null;
    let pos = raw.map((v) => +v.toFixed(3)), hit = null;
    if (!d.ev.shift) {
      hit = d.kind === 'plane' ? F.pickCatch(d.catches, screenOf(d.g.matrix), d.ev.x, d.ev.y) : null;
      pos = hit ? [...hit.uv] : raw.map((v, k) => F.toStep(v, steps(d, {})[k]));
    }
    if (d.w && d.w.some((v) => v)) { pos = pos.map((v, k) => +(v + d.w[k]).toFixed(6)); hit = null; }
    return { pos, hit };
  }

  function say(d, got) {
    if (!tag) {
      tag = el('div', { className: 'pc-conn-tag', dataset: { jointMarkTag: '' }, style: 'position:absolute;pointer-events:none;z-index:5;padding:.1rem .4rem;font-size:.75rem;background:var(--sheet);border:1px solid var(--ink);color:var(--ink);white-space:nowrap' });
      ST.view.canvas.parentElement.append(tag);
    }
    const what = got.hit ? t('mw1483.catch.' + got.hit.kind) : d.ev.shift ? t('mw1483.catch.free') : t('mw1483.catch.step');
    tag.dataset.markCatch = got.hit ? got.hit.kind : d.ev.shift ? 'free' : 'step';
    tag.dataset.markAt = got.pos.join(',');
    tag.textContent = d.kind === 'cylinder'
      ? PU.say(t, 'mw1483.tag_round', { what, along: V.fmt(got.pos[0], 3), around: V.fmt(got.pos[1], 2) }, { along: 'len' })
      : PU.say(t, 'mw1483.tag', { what, x: V.fmt(got.pos[0], 3), y: V.fmt(got.pos[1], 3) }, { x: 'len', y: 'len' });
    const r = ST.view.canvas.parentElement.getBoundingClientRect();
    tag.style.left = d.ev.x - r.left + 14 + 'px';
    tag.style.top = d.ev.y - r.top + 10 + 'px';
  }

  function step() {
    const d = drag;
    if (!d || !d.ev) return;
    const got = asked(d);
    if (!got) return;
    d.got = got;
    if (d.id) {
      const j = jointById(d.id);
      restore(j, d.before);
      write(j, d, got.pos);
      ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds, { hold: new Set([d.id + '.along', d.id + '.around']), prev: ST.asmPlace });
      showInstances();
    } else {
      const p = making();
      if (p) p.xy = { ox: got.pos[0], oy: got.pos[1] };
    }
    sync();
    say(d, got);
  }

  function pointerdown(e) {
    if (e.button !== 0 || e.target !== ST.view.canvas || busy() || !group.children.length) return;
    const tg = target(), g = tg && geometry(tg);
    if (!g) return;
    const at = toScreen(markFrame(tg, g).o);
    if (!at || Math.hypot(at[0] - e.clientX, at[1] - e.clientY) > GRAB) return;
    const start = tg.kind === 'cylinder' ? [tg.j.along || 0, tg.j.around || 0] : [tg.j.ox || 0, tg.j.oy || 0];
    drag = { id: tg.id, kind: tg.kind, g, start, x0: e.clientX, y0: e.clientY, moved: false, raf: 0, ev: null, w: null, got: null,
      catches: tg.kind === 'plane' ? F.catchList(g.build, g.frame) : [], before: tg.id ? snap(jointById(tg.id)) : null, xy: tg.id ? null : making()?.xy };
    ST.view.controls.enabled = false;
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    window.addEventListener('wheel', wheel, { capture: true, passive: false }); window.addEventListener('keydown', key, true); window.addEventListener('blur', up);
  }
  function move(e) {
    const d = drag;
    if (!d || (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= MOVE_PX)) return;
    d.moved = true; d.ev = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; step(); });
  }
  function wheel(e) {
    const d = drag;
    if (!d) return;
    const n = takeNotch(d, e);
    if (!n) return;
    if (!d.ev) d.ev = { x: d.x0, y: d.y0, shift: false };
    const [along, around] = steps(d, { shift: e.shiftKey, ctrl: e.ctrlKey });
    const now = d.got?.pos || d.start;
    if (d.kind === 'cylinder') d.w = [(d.w?.[0] || 0) + n * along, d.w?.[1] || 0];
    else d.w = alongDrag(d.w || [0, 0], heading(d.start, now, 1e-6), n, around);
    // a notch with the pointer where it started moves from where the mark was
    if (!d.moved) { d.still = true; }
    d.moved = true; d.wheeled = true;
    if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
    if (d.still && Math.hypot(d.ev.x - d.x0, d.ev.y - d.y0) <= MOVE_PX) {
      const got = { pos: d.start.map((v, k) => +(v + d.w[k]).toFixed(6)), hit: null };
      d.got = got;
      if (d.id) { const j = jointById(d.id); restore(j, d.before); write(j, d, got.pos); ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds, { hold: new Set([d.id + '.along', d.id + '.around']), prev: ST.asmPlace }); showInstances(); }
      else if (making()) making().xy = { ox: got.pos[0], oy: got.pos[1] };
      sync(); say(d, got);
      return;
    }
    step();
  }
  function finish() {
    window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
    window.removeEventListener('wheel', wheel, { capture: true }); window.removeEventListener('keydown', key, true); window.removeEventListener('blur', up);
    ST.view.controls.enabled = true;
    if (drag?.raf) cancelAnimationFrame(drag.raf);
    tag?.remove(); tag = null;
  }
  /** Put the joint back as it was before the drag. */
  function back(d) {
    if (d.id) { const j = jointById(d.id); if (j) restore(j, d.before); ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds, { prev: ST.asmPlace }); showInstances(); }
    else if (making()) making().xy = d.xy;
  }
  function key(e) {
    if (e.key !== 'Escape' || !drag?.moved) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = drag;
    finish(); drag = null;
    back(d);
    renderAll(); sync();
    window.addEventListener('pointerup', () => { ST.view.skipPick = true; }, { capture: true, once: true });   // the release is not a click
  }
  function up(e) {
    const d = drag;
    if (!d) return;
    if (d.moved && e?.type === 'pointerup') { if (d.raf) { d.ev = { x: e.clientX, y: e.clientY, shift: e.shiftKey }; step(); } ST.view.skipPick = true; }
    finish(); drag = null;
    if (!d.moved || !d.got) return;
    const moveOrigin = !!ST.catchMoves && d.got.hit?.cand;
    if (!d.id) {   // a joint being made: its offsets are taken when the second side is picked
      const p = making();
      if (p && moveOrigin && !p.a.plane2 && !p.a.con) { p.a = originEnd(p.a.inst, d.got.hit.cand); p.xy = null; }
      renderAll(); sync();
      return;
    }
    const j = jointById(d.id);
    if (!j) return;
    if (moveOrigin && !j.a.plane2 && !j.a.con && !j.sub) rehome(j, d);
    const after = snap(j);
    restore(j, d.before);
    if (after === d.before) { back(d); renderAll(); sync(); return; }
    ST.asmPlace = null;   // placed afresh with the step
    commitAsm(t('mw1483.undo.move'), () => restore(jointById(d.id), after));
    status(t('mw1483.moved', { name: j.name }), true);
  }
  /** The tick "Move the origin to what I catch": the origin goes onto the caught corner, edge or circle, with no X and Y offset. */
  function rehome(j, d) {
    const end = originEnd(j.a.inst, d.got.hit.cand);
    let frame;
    try { frame = A.mateFrame(end, d.g.build, d.g.part); } catch { return; }
    j.a = end;
    for (const k of ['ox', 'oy']) F.setOffsetValue(j, frame, d.g.build, k, 0);
  }

  const pendingXY = () => Object.fromEntries(Object.entries(making()?.xy || {}).filter(([, v]) => v));

  // ---------------------------------------------------------------- From…
  const endPart = (j) => ST.asm.parts[instById(j.a.inst)?.part];

  /** Under an offset's field: From… (or what it is measured from), and Clear. */
  function offsetNodes(j, k) {
    if (j.sub) return [];
    const rec = j.from?.[k], on = ST.fromPick?.joint === j.id && ST.fromPick.key === k;
    const from = btn(on ? t('mw1483.from.picking') : t('mw1483.from'), () => {
      ST.fromPick = on ? null : { joint: j.id, key: k };
      status(on ? t('mw1483.from.left') : t('mw1483.from.pick', { part: instById(j.a.inst).name }), !on);
      renderAll();
    }, 'pc-btn btn-line btn-xs-cc', { 'aria-pressed': String(on), dataset: { jointFrom: k } });
    const clear = rec ? btn(t('mw1483.from.clear'), () => commitAsm(t('mw1483.undo.clear'), () => F.clearFrom(jointById(j.id), k)), 'pc-btn btn-line btn-xs-cc', { dataset: { jointFromClear: k } }) : null;
    const note = rec ? el('p', { className: 'pc-note span', dataset: { jointFromNote: k } }, t(rec.from.at === 'face' ? 'mw1483.from.face' : 'mw1483.from.edge', { name: rec.name })) : null;
    return [note, el('div', { className: 'span pc-actions' }, ...[from, clear].filter(Boolean))].filter(Boolean);
  }

  /** The tick under the offsets. */
  function moveNodes() {
    const c = check(t('mw1483.move_origin'), !!ST.catchMoves, (v) => { ST.catchMoves = v; });
    c.dataset.jointMoveOrigin = '';
    return [el('div', { className: 'pc-block' }, c), el('p', { className: 'pc-note' }, t('mw1483.move_origin_note'))];
  }

  /** The straight edge of the part under the pointer (on the face hit, when one is) → its index, or undefined. */
  function edgeUnder(s, matrix, h, x, y) {
    const tbl = TR.tables(s.build);
    const name = h?.face !== undefined ? tbl.faces.find((f) => f.index === h.face)?.name : null;
    if (h && !name) return undefined;
    let best, bd = EDGE_PX;
    for (const e of tbl.edges) {
      if (e.type !== 'line' || (name && !e.faces.includes(name))) continue;
      const a = screenOf(matrix)(e.a), b = screenOf(matrix)(e.b);
      if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
      const k = l > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
      const dist = Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
      if (dist < bd) { bd = dist; best = e.index; }
    }
    return best;
  }

  /** A click while From… is waiting: true when it was taken. */
  function pick(h, e) {
    const want = ST.fromPick;
    if (!want) return false;
    const j = jointById(want.joint);
    if (!j) { ST.fromPick = null; return false; }
    const part = endPart(j), build = ST.asmBuilds.get(instById(j.a.inst).part);
    const hitInst = h?.kind === 'face' && h.inst ? instById(h.inst) : null;
    const inst = hitInst && ST.asm.parts[hitInst.part] === part ? hitInst : null;
    if ((hitInst && !inst) || !build) { status(t('mw1483.from.other_part', { part: instById(j.a.inst).name }), true); return true; }
    const matrix = ST.view.instances.find((i) => i.id === (inst?.id || j.a.inst))?.matrix;
    const edge = e && matrix ? edgeUnder({ build }, matrix, inst ? h : null, e.clientX, e.clientY) : undefined;
    const ref = edge !== undefined ? F.refFromPick(build, { edge }) : inst && h.face !== undefined ? F.refFromPick(build, { face: h.face }) : null;
    if (!ref) { status(t('mw1483.from.pick', { part: instById(j.a.inst).name }), true); return true; }
    let frame;
    try { frame = A.mateFrame(j.a, build, part.part); } catch (err) { status(err.message, true); return true; }
    if (!F.setFrom(structuredClone(j), frame, build, part.part, want.key, ref)) { status(t('mw1483.from.not_square', { value: t('asm.joint.value.' + want.key.toLowerCase()) }), true); return true; }
    ST.fromPick = null;
    commitAsm(t('mw1483.undo.from'), () => F.setFrom(jointById(want.joint), frame, build, part.part, want.key, ref));
    status(PU.say(t, 'mw1483.from.set', { value: t('asm.joint.value.' + want.key.toLowerCase()), d: V.fmt(jointById(want.joint).from[want.key].d, 3) }, { d: 'len' }), true);
    return true;
  }

  return { sync, pick, offsetNodes, moveNodes, pendingXY };
}
