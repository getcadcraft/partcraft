/* SPDX-License-Identifier: Apache-2.0 */
/**
 * resizehole-handles.js — 0.15 MW.811: the rim of the selected "Resize hole or boss" step in the 3D view.
 *   A ring is drawn on every end of the wall. Drag it: the hole or boss moves in the plane of that end, the part follows live
 *   and the release is one undo step. A place the step refuses is not kept: the old values come back and the status says why.
 *   A press that does not move 4 px stays a click for the view (it picks what is under it).
 * The pointer listeners run in the capture phase, before the view's own, so a press on a ring never turns the view.
 */
import { THREE } from './view3d.js';
import * as V from './vec.js';
import * as P from './part.js';
import { linkOf } from './params-part.js';
import { dragStep, alongDrag, heading, takeNotch } from './drag-wheel.js';   // 0.16 MW.1307
import { t } from './i18n.js';

const NEAR = 9;   // px from the drawn ring that still takes hold of it

export class RimHandles {
  constructor(view, { ST, commit, rebuild, renderAll, built, status }) {
    Object.assign(this, { view, ST, commit, rebuild, renderAll, built, status });
    this.cur = null; this.press = null; this.drag = null; this.hover = false;
    const c = view.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e), { capture: true });
    c.addEventListener('pointermove', (e) => this.move(e), { capture: true });
    c.addEventListener('pointerup', (e) => this.up(e), { capture: true });
    c.addEventListener('pointercancel', () => this.cancel(), { capture: true });
    // MW.1307: a notch while a marker is held is one small step
    window.addEventListener('wheel', (e) => this.wheel(e), { capture: true, passive: false });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.drag) { e.preventDefault(); e.stopPropagation(); this.cancel(); this.swallow = true; } }, { capture: true });
    window.addEventListener('blur', () => { if (this.drag) this.cancel(); });
  }

  get dragging() { return !!this.drag; }

  /** The selected, built step that moves freely (no equation drives its place): { f, info } or null. */
  now() {
    const ST = this.ST;
    if (ST.mode !== 'model' || ST.sel?.kind !== 'feature' || !ST.regen?.mesh) return null;
    const f = P.featureById(ST.part, ST.sel.id);
    if (!f || f.type !== 'resizehole' || f.suppressed) return null;
    const info = ST.regen.results.get(f.id)?.info?.resizedHole;
    if (!info || linkOf(ST.part, f.id + '.moveU') || linkOf(ST.part, f.id + '.moveV')) return null;
    return { f, info };
  }

  /** The points of the circle at one end. */
  circle(rim, axis, n = 72) {
    const fr = V.frameFor(axis, rim.c);
    return Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return V.add(rim.c, V.add(V.mul(fr.x, rim.r * Math.cos(a)), V.mul(fr.y, rim.r * Math.sin(a)))); });
  }

  /** Draw the rings (called after every rebuild and selection change). */
  sync() {
    if (this.drag) return;
    const c = this.now();
    this.cur = c;
    if (!c) { this.view.setOverlay('pc-rim', null); this.setHover(false); return; }
    this.draw(c.info.rims, c.info.axis);
  }

  draw(rims, axis) {
    const b = this.view.box, ext = b ? Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) : 100;
    const tube = Math.max(0.05, (Number.isFinite(ext) ? ext : 100) * 0.004);
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: this.view.colors.pick, depthTest: false, transparent: true, opacity: 0.95 });
    for (const rim of rims) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(rim.r, tube, 8, 72), mat);
      m.position.set(rim.c[0], rim.c[1], rim.c[2]);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(axis[0], axis[1], axis[2]).normalize());
      g.add(m);
    }
    g.renderOrder = 10;
    this.view.setOverlay('pc-rim', g);
  }

  screen(w) {
    const v = this.view, p = new THREE.Vector3(w[0], w[1], w[2]).project(v.camera), r = v.canvas.getBoundingClientRect();
    return [(p.x + 1) / 2 * r.width + r.left, (1 - p.y) / 2 * r.height + r.top];
  }

  /** The ring within NEAR px of the pointer (the nearest), as its index; −1 none. */
  hit(e, c) {
    let best = -1, d = NEAR;
    c.info.rims.forEach((rim, i) => {
      const pts = this.circle(rim, c.info.axis).map((w) => this.screen(w));
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k], b = pts[(k + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
        const s = l2 > 0 ? Math.max(0, Math.min(1, ((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / l2)) : 0;
        const q = Math.hypot(e.clientX - a[0] - dx * s, e.clientY - a[1] - dy * s);
        if (q < d) { d = q; best = i; }
      }
    });
    return best;
  }

  /** The point under the pointer on the plane of an end; null when the plane is seen nearly edge on. */
  planePoint(e, c0, axis) {
    const ray = this.view.ray(e.clientX, e.clientY).ray, o = ray.origin.toArray(), d = ray.direction.toArray();
    const den = V.dot(axis, d);
    if (Math.abs(den) < 0.05) return null;
    const k = V.dot(axis, V.sub(c0, o)) / den;
    return k > 0 ? V.add(o, V.mul(d, k)) : null;
  }

  setHover(on) {
    if (on === this.hover) return;
    this.hover = on;
    this.view.controls.enabled = !on;
    this.view.canvas.style.cursor = on ? 'move' : '';
  }

  down(e) {
    this.press = null; this.swallow = false;
    const c = this.now();
    if (e.button !== 0 || !c) return;
    const i = this.hit(e, c);
    if (i < 0) return;
    const p0 = this.planePoint(e, c.info.rims[i].c, c.info.axis);
    if (!p0) return;
    this.cur = c;
    this.view.controls.enabled = false;   // may become a drag: the view must not turn
    this.press = { x: e.clientX, y: e.clientY, id: e.pointerId, rim: i, p0 };
  }

  move(e) {
    if (this.press && !this.drag) {
      if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) <= 4) return;
      this.begin();
    }
    if (this.drag) {
      e.stopImmediatePropagation();
      const g = this.drag, q = this.planePoint(e, g.info.rims[g.rim].c, g.info.axis);
      if (!q) return;
      const d = V.sub(q, g.p0), round = (x) => +(Math.round(x / g.step) * g.step).toFixed(6);
      g.pu = round(g.u0 + V.dot(d, g.info.u)); g.pv = round(g.v0 + V.dot(d, g.info.v));
      this.place();
      return;
    }
    if (e.buttons) return;
    const c = this.now();
    this.setHover(!!c && this.hit(e, c) >= 0);
  }

  /** A press becomes a drag: by 4 px of movement, or by a notch of the wheel. */
  begin() {
    const c = this.cur, p = this.press;
    this.view.canvas.setPointerCapture?.(p.id);
    this.drag = { f: c.f, info: c.info, rim: p.rim, p0: p.p0, u0: c.f.moveU, v0: c.f.moveV, step: c.info.d >= 200 ? 1 : 0.1, u: c.f.moveU, v: c.f.moveV, pu: c.f.moveU, pv: c.f.moveV, w: [0, 0] };
    this.view.canvas.style.cursor = 'grabbing';
    this.status(t('resizehole.ui.dragging'), true);
  }

  /** The place the pointer and the wheel give, live on the part. */
  place() {
    const g = this.drag, u = +(g.pu + g.w[0]).toFixed(6), v = +(g.pv + g.w[1]).toFixed(6);
    if (u === g.u && v === g.v) return;
    g.u = u; g.v = v;
    g.f.moveU = u; g.f.moveV = v;   // live: the undo step is made when the drag ends
    const by = V.add(V.mul(g.info.u, u - g.u0), V.mul(g.info.v, v - g.v0));
    this.draw(g.info.rims.map((r) => ({ c: V.add(r.c, by), r: r.r })), g.info.axis);
    if (!this.ST.dragRaf) this.ST.dragRaf = requestAnimationFrame(() => { this.ST.dragRaf = 0; this.rebuild(); });
  }

  /** MW.1307: a notch while the rim is held moves it one step along the way it has been dragged. */
  wheel(e) {
    const held = this.drag || this.press;
    if (!held) return;
    const n = takeNotch(held, e);
    if (!n) return;
    if (!this.drag) this.begin();
    const g = this.drag;
    g.w = alongDrag(g.w, heading([g.u0, g.v0], [g.pu, g.pv]), n, dragStep({ size: g.info.d, shift: e.shiftKey, ctrl: e.ctrlKey }));
    this.place();
  }

  up(e) {
    const press = this.press;
    this.press = null;
    if (this.swallow) { this.swallow = false; e.stopImmediatePropagation(); this.view.controls.enabled = !this.hover; return; }
    if (press) this.view.controls.enabled = !this.hover;
    if (!this.drag) return;
    e.stopImmediatePropagation();
    const { f, u0, v0, u, v } = this.drag;
    this.drag = null;
    this.view.canvas.style.cursor = this.hover ? 'move' : '';
    this.swallowClick();
    f.moveU = u0; f.moveV = v0;
    if (u === u0 && v === v0) { this.rebuild(); this.renderAll(); return; }
    const name = f.name;
    this.commit(t('resizehole.undo.move'), () => { const g = P.featureById(this.ST.part, f.id); g.moveU = u; g.moveV = v; });
    this.built().then(() => {
      const r = this.ST.regen.results.get(f.id);
      if (r?.status === 'error') {   // not a place the hole or boss can go: put it back
        const why = r.message;
        this.commit(t('resizehole.undo.move'), () => { const g = P.featureById(this.ST.part, f.id); g.moveU = u0; g.moveV = v0; });
        this.built().then(() => { this.renderAll(); this.sync(); this.status(t('resizehole.ui.put_back', { name, error: why }), true); });
        return;
      }
      this.renderAll(); this.sync();
      this.status(t('resizehole.ui.moved', { name }), true);
    });
  }

  /** The click the browser sends after a drag is ours: the view must not pick (and deselect the step) under it. */
  swallowClick() {
    const c = this.view.canvas, swallow = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    c.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => c.removeEventListener('click', swallow, { capture: true }), 400);
  }

  cancel() {
    if (!this.drag) { this.press = null; return false; }
    const { f, u0, v0 } = this.drag;
    this.drag = null; this.press = null;
    this.view.controls.enabled = true; this.view.canvas.style.cursor = '';
    f.moveU = u0; f.moveV = v0;
    this.rebuild(); this.renderAll();
    return true;
  }
}
