/* SPDX-License-Identifier: Apache-2.0 */
/**
 * markmenu-pc.js: PartCraft's side of the marking menu (0.13 MW.22; the ring itself is marking-menu.js, shared by sync).
 * Off by default (Settings › PartCraft › Marking menu). When on:
 *   - a right click (no movement) in the 3D view or an open sketch opens the ring at the pointer; inside a sketch with a tool
 *     running the right click still ends the tool's step and opens nothing;
 *   - a quick flick of the right button (24 px or more, released within 180 ms) runs the command in that direction without
 *     drawing the ring, and puts the view back where it was; a slower or shorter right drag pans as before;
 *   - Shift+M opens the ring at the pointer in every case (also the only way when the open gesture is "key only").
 * The ring's commands are the app's own command ids (input-partcraft.js), run through window.ccInput like a toolbar click.
 * With the setting off nothing here listens to the pointer: no listener is added until it is switched on.
 */
import { openRing, flash, judgePress, resolveRing, RING_SLOTS } from './marking-menu.js';

export const CONTEXTS = ['view', 'face', 'edge', 'sketch'];
// up first, then clockwise
export const DEFAULT_RINGS = {
  view: ['sketch.new', 'feature.extrude', 'view.measure', 'feature.revolve', 'view.fit', 'feature.hole', 'feature.fillet', 'view.section'],
  face: ['sketch.new', 'feature.extrude', 'feature.cut', 'feature.shell', 'feature.hole', 'view.normal', 'view.measure', 'view.fit'],
  edge: ['feature.fillet', 'feature.chamfer', 'view.measure', 'feature.shell', 'view.fit', 'view.normal', 'sketch.new', 'view.section'],
  sketch: ['sketch.line', 'sketch.circle', 'sketch.rect', 'sketch.arc', 'sketch.dimension', 'sketch.trim', 'sketch.construction', 'sketch.exit'],
};

export function mountMarkMenuPC({ ST, root, t, getSettings, sketchTool, sketchView, canUse }) {
  const doc = root.ownerDocument, win = doc.defaultView;
  const inp = () => win.ccInput;
  let press = null, ring = null, last = null, bound = false, snap = null;

  const known = (id) => !!inp()?.commands?.some((c) => c.id === id);
  function context() {
    if (ST.mode === 'sketch') return 'sketch';
    const p = ST.pick, m = ST.multi?.[0];
    const k = p?.kind || m?.kind;
    return k === 'face' ? 'face' : k === 'edge' ? 'edge' : 'view';
  }
  const slotsFor = (ctx) => {
    const ci = inp(), cmds = ci?.commands || [];
    const ids = resolveRing(ctx, getSettings().markRings, DEFAULT_RINGS, known, RING_SLOTS);
    return ids.map((id) => {
      if (!id) return null;
      const c = cmds.find((x) => x.id === id);
      return { id, label: ci.labelOf(id) || id, icon: c?.icon || '', disabled: !!ci.why(id) };
    });
  };
  function show(x, y, keyboard) {
    if (ring?.isOpen()) ring.close(false);
    const ctx = context();
    ring = openRing(x, y, slotsFor(ctx), {
      doc, keyboard, label: t('markmenu.aria.' + ctx),
      onRun: (s) => { inp()?.run(s.id); },
    });
    root.dataset.markmenu = ctx;
    return ring;
  }
  const inView = (e) => { const tg = e.target; return tg && root.contains(tg) && tg.tagName === 'CANVAS'; };
  const sketching = () => ST.mode === 'sketch';
  const toolRunning = () => sketching() && sketchTool() !== 'select';
  const rightOff = () => getSettings().markOpen === 'key';   // "key only": the right button stays as it was
  const active = () => getSettings().markMenu && canUse();
  const viewState = () => (sketching() && !sketchView().kept   // MW.1429: with the view kept, the camera is what moves
    ? { sk: { ...sketchView().view } }
    : { cam: ST.view.camera.position.clone(), up: ST.view.camera.up.clone(), tgt: ST.view.controls.target.clone(), zoom: ST.view.camera.zoom });
  function restoreView(s) {
    if (!s) return;
    if (s.sk) sketchView().setView(s.sk);
    else { ST.view.camera.position.copy(s.cam); ST.view.camera.up.copy(s.up); ST.view.camera.lookAt(s.tgt); ST.view.controls.target.copy(s.tgt); ST.view.camera.zoom = s.zoom; ST.view.controls.update(); ST.view.render(); }
  }

  function onDown(e) {
    if (e.button !== 2 || e.pointerType === 'touch' || !inView(e) || !active() || rightOff() || ring?.isOpen()) { press = null; return; }
    press = { x: e.clientX, y: e.clientY, t: performance.now(), ctx: context(), tool: toolRunning() };
    snap = viewState();
  }
  function onUp(e) {
    const p = press;
    if (!p || e.button !== 2) return;
    press = null;
    const j = judgePress({ from: p, to: { x: e.clientX, y: e.clientY }, elapsed: performance.now() - p.t });
    if (j.kind === 'pan' || p.tool) return;               // a pan is the app's own; a running tool ends its step (sketchview)
    if (j.kind === 'click') { show(p.x, p.y, false); return; }
    // flick: the command in that direction, without drawing the ring
    restoreView(snap);
    const s = slotsFor(p.ctx)[j.sector];
    if (!s) return;
    if (s.disabled) { flash(e.clientX, e.clientY, t('markmenu.cannot', { cmd: s.label }), { doc }); return; }
    flash(p.x, p.y, s.label, { doc });
    inp()?.run(s.id);
  }
  function onMove(e) { if (inView(e)) last = { x: e.clientX, y: e.clientY }; }
  function onCtx(e) { if (inView(e) && active() && !rightOff() && !toolRunning()) e.preventDefault(); }
  function onKey(e) {
    if (e.code !== 'KeyM' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || ring?.isOpen()) return;
    const tg = e.target;
    if (tg && (tg.tagName === 'INPUT' && tg.type !== 'checkbox' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
    if (doc.querySelector('dialog[open]') || !active()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const r = root.getBoundingClientRect();
    const at = last || { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    show(at.x, at.y, true);
  }
  function bind() {
    if (bound) return;
    bound = true;
    root.addEventListener('pointerdown', onDown, true);
    win.addEventListener('pointerup', onUp, true);
    root.addEventListener('pointermove', onMove, true);
    root.addEventListener('contextmenu', onCtx, true);
    win.addEventListener('keydown', onKey, true);
  }
  function unbind() {
    if (!bound) return;
    bound = false; press = null;
    ring?.close(false);
    root.removeEventListener('pointerdown', onDown, true);
    win.removeEventListener('pointerup', onUp, true);
    root.removeEventListener('pointermove', onMove, true);
    root.removeEventListener('contextmenu', onCtx, true);
    win.removeEventListener('keydown', onKey, true);
  }
  /** Called whenever the settings change: listen only while the setting is on. */
  function sync() {
    const s = getSettings();
    if (s.markMenu) bind(); else unbind();
  }
  return { sync, show, context, slotsFor, isOpen: () => !!ring?.isOpen(), destroy: unbind };
}
