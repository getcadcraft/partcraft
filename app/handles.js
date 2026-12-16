/* SPDX-License-Identifier: Apache-2.0 */
/**
 * handles.js — drag handles on the selected feature in the 3D view (0.6 PU.2): an arrow on an Extrude's end face that drags
 * its depth, a curved arrow at the end of a Revolve that drags its angle, each with the value in a box beside it. The maths
 * (where the handle sits, what a drag gives) is handle-math.js; partcraft.js decides which feature has one and owns the
 * part (each drag is one undo step there).
 *
 *   const hd = new FeatureHandles(view, stageEl, { t, fmt, onDragStart(h), onDrag(h, v), onDragEnd(h, v, v0), onCancel(h, v0), onType(h, text) });
 *   hd.show(h | [h…] | null)   the handles for handle-math.js's descriptions, one arrow and one box each (0.15 MW.692), or none;
 *                       while a drag runs the dragged one is kept even when the rebuild in between has no handle for it
 *   hd.update()         after the camera moves: the boxes follow the arrows on screen (partcraft.js calls it from view.onRender)
 *   hd.dragging         true while a drag runs; hd.h, hd.anchor, hd.box, hd.group = the first handle's
 *   hd.cancel()         Esc during a drag: the old value comes back
 *
 * The pointer: hovering the handle turns the orbit off (so a press grabs it instead of turning the view) and shows a grab
 * cursor; a press on it becomes a drag after 4 px (a plain click still picks what is under it), and the drag's moves and
 * release are taken before the view's own listeners (capture phase), so no pick or orbit happens. The value box: type a number (or "=expression") and Enter — onType hands it to the feature's main box.
 */
import { THREE } from './view3d.js';
import * as HM from './handle-math.js';
import { dragScript } from './script-feature.js';

const tv = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class FeatureHandles {
  constructor(view, stage, hooks) {
    this.view = view;
    this.stage = stage;
    this.hooks = hooks;
    this.items = [];   // { h, group, anchor, tip, box }
    this.boxes = [];
    this.drag = null;
    this.hover = false;
    const c = view.canvas;
    c.addEventListener('pointermove', (e) => this.move(e), { capture: true });
    c.addEventListener('pointerdown', (e) => this.down(e), { capture: true });
    c.addEventListener('pointerup', (e) => this.up(e), { capture: true });
    c.addEventListener('pointercancel', () => { if (this.drag) this.cancel(); }, { capture: true });
  }

  get dragging() { return !!this.drag; }
  get h() { return this.items[0]?.h || null; }
  get anchor() { return this.items[0]?.anchor || null; }
  get box() { return this.boxAt(0).el; }
  get group() { return this.items[0]?.group || null; }

  /** The i-th value box, made on first use and kept (so a focused box stays the same element across rebuilds). */
  boxAt(i) {
    while (this.boxes.length <= i) {
      const el = document.createElement('input'), slot = { el, h: null, shown: '' };
      Object.assign(el, { type: 'text', className: 'pc-input pc-handle-val', hidden: true, inputMode: 'decimal', autocomplete: 'off', spellcheck: false });
      el.dataset.handleBox = '';
      el.addEventListener('focus', () => el.select());
      el.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const v = el.value.trim(); el.blur(); if (slot.h && v && v !== slot.shown) this.hooks.onType(slot.h, v); }
        else if (e.key === 'Escape') { e.preventDefault(); el.value = slot.shown; el.blur(); }
      });
      el.addEventListener('blur', () => { if (slot.h && !this.drag) el.value = slot.shown; });
      slot.tag = document.createElement('span');   // MW.769: a mark beside the box that says which edge the size runs along
      slot.tag.className = 'pc-handle-tag badge text-bg-primary';   // i18n-ignore: CSS class names
      Object.assign(slot.tag.style, { position: 'absolute', pointerEvents: 'none', zIndex: 5 });
      slot.tag.hidden = true;
      this.stage.append(el, slot.tag);
      this.boxes.push(slot);
    }
    return this.boxes[i];
  }

  /** The handle's size in model units: about 7 % of the part, at least 2. */
  size() {
    const b = this.view.box;
    const ext = b ? Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) : 100;
    return Math.max(2, (Number.isFinite(ext) ? ext : 100) * 0.07);
  }

  unit(h) { if (h.kind === 'script') return ''; return h.kind === 'extrude' || h.kind === 'offset' ? ' mm' : h.kind === 'size' ? h.unit : '°'; }

  label(h) { if (h.kind === 'script') return this.hooks.t('scriptfeat.handle.label', { name: h.key }); return this.hooks.t(h.label ? h.label : h.kind === 'extrude' ? 'app.handle.depth_label' : h.kind === 'draft' ? 'app.handle.draft_label' : 'app.handle.angle_label', h.labelVars); }

  /** One arrow: its meshes, its invisible grip and where its box goes. */
  build(h) {
    const k = this.size(), col = this.view.colors.pick, g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 });
    const tip = HM.handleTip(h), straight = h.kind !== 'revolve';
    let along, anchor;
    if (straight) {
      along = tv(h.dir);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(k * 0.07, k * 0.07, k * 0.9, 10), mat);
      shaft.position.copy(tv(tip).add(along.clone().multiplyScalar(k * 0.45)));
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(k * 0.22, k * 0.5, 16), mat);
      cone.position.copy(tv(tip).add(along.clone().multiplyScalar(k * 1.15)));
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
      g.add(shaft, cone);
      anchor = tv(tip).add(along.clone().multiplyScalar(k * 1.5));
    } else {
      // along the circle the tip moves on as the angle grows: d × (tip − axis)
      const { o, d } = h.axis, r = tip;
      const c = tv(o).add(tv(d).multiplyScalar(tv(d).dot(tv(r).sub(tv(o)))));
      along = tv(d).cross(tv(r).sub(c)).normalize();
      const rad = tv(r).sub(c).length();
      const pts = [];
      for (let i = -6; i <= 0; i++) pts.push(tv(HM.turn(r, h.axis, (i * k * 0.12 / Math.max(rad, 1e-6)) * 180 / Math.PI)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, k * 0.07, 8, false), mat);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(k * 0.22, k * 0.5, 16), mat);
      cone.position.copy(tv(r).add(along.clone().multiplyScalar(k * 0.25)));
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
      g.add(tube, cone);
      anchor = tv(r).add(tv(r).sub(c).normalize().multiplyScalar(k * 1.2));   // outward from the axis: clear of the arrow
    }
    // a larger, invisible grip around the arrow: easier to catch than its thin shaft
    const grip = new THREE.Mesh(new THREE.SphereGeometry(k * 0.55, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    grip.position.copy(tv(tip).add(along.clone().multiplyScalar(straight ? k * 0.8 : 0)));
    g.add(grip);
    g.renderOrder = 10;
    return { group: g, anchor, tip: tv(tip) };
  }

  show(x) {
    let list = !x ? [] : Array.isArray(x) ? x : [x];
    // a value the kernel refuses has no handle: the dragged one stays until the drag ends
    if (this.drag && !list.some((h) => h.id === this.drag.h.id && h.key === this.drag.h.key)) return;
    this.items = list.map((h, i) => {
      const slot = this.boxAt(i), { group, anchor, tip } = this.build(h);
      slot.h = h;
      slot.shown = this.hooks.fmt(h.value) + this.unit(h);
      if (document.activeElement !== slot.el) slot.el.value = slot.shown;
      slot.el.dataset.handleBox = h.key;
      slot.tag.textContent = h.tag || '';
      slot.el.setAttribute('aria-label', this.label(h));
      slot.el.title = this.label(h) + '. ' + this.hooks.t('app.handle.box_title');
      return { h, group, anchor, tip, box: slot.el };
    });
    for (let i = this.items.length; i < this.boxes.length; i++) { this.boxes[i].h = null; this.boxes[i].el.hidden = true; this.boxes[i].tag.hidden = true; }
    if (!this.items.length) { this.view.setOverlay('pc-handle', null); this.setHover(false); return; }
    const all = new THREE.Group();
    all.userData.handle = true;
    for (const it of this.items) all.add(it.group);
    this.view.setOverlay('pc-handle', all);
    this.update();
  }

  /** Put each value box beside its arrow on screen; a box that would cover an earlier one goes under it. */
  update() {
    const v = this.view, placed = [];
    for (const it of this.items) {
      const p = it.anchor.clone().project(v.camera), r = v.canvas.getBoundingClientRect(), s = this.stage.getBoundingClientRect();
      const x = (p.x + 1) / 2 * r.width + (r.left - s.left), y = (1 - p.y) / 2 * r.height + (r.top - s.top);
      const inside = p.z > -1 && p.z < 1 && x > -40 && y > -20 && x < s.width + 40 && y < s.height + 20;
      // past the arrow's head on the side it points to, so the box never lies over the arrow
      const back = it.h.kind !== 'revolve' && (it.tip.clone().project(v.camera).x - p.x) / 2 * r.width > 4;
      const left = Math.round(Math.max(4, Math.min(back ? x - 8 - (it.box.offsetWidth || 88) : x + 8, s.width - 90)));
      let top = Math.round(Math.max(4, Math.min(y - 12, s.height - 30)));
      for (let n = 0; n < placed.length; n++) if (placed.some(([a, b]) => Math.abs(a - left) < 92 && Math.abs(b - top) < 28)) top += 28;
      it.box.style.left = left + 'px';
      it.box.style.top = top + 'px';
      it.box.hidden = !inside || it.h.kind === 'way';   // 0.15 MW.735: a direction arrow has no value
      if (!it.box.hidden) placed.push([left, top]);
      const tag = this.boxAt(this.items.indexOf(it)).tag;
      tag.hidden = it.box.hidden || !it.h.tag;
      if (!tag.hidden) { tag.style.left = Math.max(0, left - 20) + 'px'; tag.style.top = (top + 4) + 'px'; }
    }
  }

  /** The handle under the pointer (the nearest one), or null. */
  hit(e) {
    if (!this.items.length) return null;
    const ray = this.view.ray(e.clientX, e.clientY);
    let best = null, near = Infinity;
    for (const it of this.items) {
      if (it.h.kind === 'way') continue;   // shows a direction: nothing to drag
      const x = ray.intersectObject(it.group, true)[0];
      if (x && x.distance < near) { near = x.distance; best = it; }
    }
    return best;
  }

  setHover(on) {
    if (on === this.hover) return;
    this.hover = on;
    this.view.controls.enabled = !on;
    this.view.canvas.style.cursor = on ? 'grab' : '';
  }

  /** Where the pointer's ray is along a straight handle's axis. */
  param(h, e) {
    const ray = this.view.ray(e.clientX, e.clientY).ray;
    return h.kind === 'revolve' ? 0 : HM.axisParam(h.base, h.dir, ray.origin.toArray(), ray.direction.toArray());
  }

  move(e) {
    // a press on the handle becomes a drag once the pointer moves 4 px; a plain click stays a click (it picks what is under it)
    if (this.press && !this.drag) {
      if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) <= 4) return;
      const p = this.press;
      this.press = null;
      this.view.canvas.setPointerCapture?.(p.id);
      this.drag = { h: p.h, v0: p.h.value, v: p.h.value, t0: p.t0, box: p.box };
      this.view.canvas.style.cursor = 'grabbing';
      this.hooks.onDragStart(p.h);
    }
    if (this.drag) {
      e.stopImmediatePropagation();
      const h = this.drag.h;
      let v;
      if (h.kind === 'revolve') {
        const ray = this.view.ray(e.clientX, e.clientY).ray;
        v = HM.dragRevolve(h, this.drag.v0, ray.origin.toArray(), ray.direction.toArray(), this.drag.v);
      } else {
        const t = this.param(h, e);
        if (t === null) return;
        if (h.kind === 'extrude') v = HM.dragExtrude(h, this.drag.v0, this.drag.t0, t);
        else if (h.kind === 'size') v = HM.dragSize(h, this.drag.v0, this.drag.t0, t);
        else if (h.kind === 'script') v = dragScript(h, this.drag.v0, this.drag.t0, t);   // MW.764: a script's declared handle
        else if (h.kind === 'offset') v = HM.dragOffset(h, this.drag.v0, this.drag.t0, t);   // 0.15 MW.703
        else v = HM.dragDraft(h, this.drag.v0, this.drag.t0, t, this.size() * 1.5, e.shiftKey || e.altKey);   // 0.14 MW.355: 0.5° steps, free with Shift or Alt
      }
      if (v === this.drag.v) return;
      this.drag.v = v;
      this.drag.box.value = this.hooks.fmt(v) + this.unit(h);
      this.hooks.onDrag(h, v);
      return;
    }
    if (e.buttons) return;
    this.setHover(!!this.hit(e));
  }

  down(e) {
    this.press = null;
    const it = e.button === 0 ? this.hit(e) : null;
    if (!it) return;
    const t0 = this.param(it.h, e);
    if (t0 === null) return;
    this.view.controls.enabled = false;   // this press may become a drag: the view must not turn (its listener runs after this one)
    this.press = { h: it.h, box: it.box, t0, x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  up(e) {
    if (this.press) { this.press = null; this.view.controls.enabled = !this.hover; }
    if (!this.drag) return;
    e.stopImmediatePropagation();
    const { h, v, v0 } = this.drag;
    this.drag = null;
    this.view.canvas.style.cursor = this.hover ? 'grab' : '';
    this.hooks.onDragEnd(h, v, v0);
  }

  cancel() {
    if (!this.drag) return false;
    const { h, v0 } = this.drag;
    this.drag = null;
    this.view.canvas.style.cursor = '';
    this.hooks.onCancel(h, v0);
    return true;
  }
}
