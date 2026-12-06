/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutter-handles.js — 0.13 MW.56: the bridge markers of the selected Cutter in the 3D view.
 *   A round marker sits on the rim at every bridge (the ones placed by hand in the pick colour, the made ones grey).
 *   Drag a hand-placed marker: it slides along the nearest inner outline; the cutter follows live and the release is one undo step.
 *   Click the rim next to an inner outline: a bridge is added there (one undo step). A press that moves more than 4 px stays an orbit.
 * The pointer listeners run in the capture phase, before the view's own, so a press on a marker never turns the view.
 */
import { THREE } from './view3d.js';
import * as V from './vec.js';
import * as P from './part.js';
import { nearestOn, nestOf } from './cutter.js';
import { profile } from './sketch.js';
import { t } from './i18n.js';

export class CutterHandles {
  constructor(view, { ST, commit, rebuild, renderAll, built, status }) {
    Object.assign(this, { view, ST, commit, rebuild, renderAll, built, status });
    this.cur = null; this.press = null; this.drag = null; this.group = null;
    const c = view.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e), { capture: true });
    c.addEventListener('pointermove', (e) => this.move(e), { capture: true });
    c.addEventListener('pointerup', (e) => this.up(e), { capture: true });
    c.addEventListener('pointercancel', () => this.cancel(), { capture: true });
  }

  /** The selected, built cutter: { f, frame, info } or null. */
  now() {
    const ST = this.ST;
    if (ST.mode !== 'model' || ST.sel?.kind !== 'feature' || !ST.regen) return null;   // (a refused cutter has no mesh, and still takes a click)
    const f = P.featureById(ST.part, ST.sel.id);
    if (!f || f.type !== 'cutter') return null;
    const r = ST.regen.results.get(f.id), fr = ST.regen.frames.get(f.sketch), sf = P.featureById(ST.part, f.sketch);
    if (!r || !fr || !sf) return null;
    if (r.status === 'ok' && r.info?.marks) return { f, frame: fr, info: r.info };
    // a refused cutter (no bridge yet, say) has no result to read: its inner outlines come from the sketch, so a click can still add the bridge
    const pr = profile(sf.sketch, Math.max(24, ST.part.resolution || 64));
    if (pr.error || !pr.loops.length) return null;
    const { depth } = nestOf(pr.loops);
    return { f, frame: fr, info: { marks: [], innerLoops: pr.loops.filter((_, i) => depth[i] === 1) } };
  }

  world(c, p) { return V.add(V.toWorld(c.frame, p[0], p[1]), V.mul(c.frame.n, c.f.rimThick)); }

  /** Draw the markers (called after every rebuild and selection change). */
  sync() {
    if (this.drag) return;
    const c = this.now();
    this.cur = c;
    if (!c) { this.view.setOverlay('pc-cutter', null); this.group = null; return; }
    const g = new THREE.Group(), rad = Math.max(c.f.bridges.width * 0.6, c.f.rim * 0.35, 0.4);
    for (const m of c.info.marks) {
      const w = this.world(c, m.p);
      const mat = new THREE.MeshBasicMaterial({ color: m.hand >= 0 ? this.view.colors.pick : 0x8a8f98, depthTest: false, transparent: true, opacity: 0.95 });
      const s = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10), mat);
      s.position.set(w[0], w[1], w[2]);
      g.add(s);
    }
    g.renderOrder = 10;
    this.group = g;
    this.view.setOverlay('pc-cutter', g);
  }

  screen(w) {
    const v = this.view, p = new THREE.Vector3(w[0], w[1], w[2]).project(v.camera), r = v.canvas.getBoundingClientRect();
    return [(p.x + 1) / 2 * r.width + r.left, (1 - p.y) / 2 * r.height + r.top];
  }

  /** The sketch point under the pointer, on the plane of the rim's top. */
  planePoint(e, c) {
    const ray = this.view.ray(e.clientX, e.clientY).ray, o = ray.origin.toArray(), d = ray.direction.toArray();
    const n = c.frame.n, den = V.dot(n, d);
    if (Math.abs(den) < 1e-9) return null;
    const k = V.dot(n, V.sub(V.add(c.frame.o, V.mul(n, c.f.rimThick)), o)) / den;
    if (!(k > 0)) return null;
    const q = V.toPlane(c.frame, V.add(o, V.mul(d, k)));
    return [q[0], q[1]];
  }

  snap(c, q) {
    const nr = nearestOn(c.info.innerLoops, q);
    if (!nr) return null;
    const L = c.info.innerLoops[nr.li];
    let r = nr.s;
    for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (r <= l || i === L.length - 1) { const u = l > 0 ? r / l : 0; return { p: [+(a[0] + (b[0] - a[0]) * u).toFixed(4), +(a[1] + (b[1] - a[1]) * u).toFixed(4)], d: nr.d }; }
      r -= l;
    }
    return null;
  }

  down(e) {
    this.press = null;
    const c = this.now();
    if (e.button !== 0 || !c) return;
    this.cur = c;
    let hit = -1;
    for (const m of c.info.marks) {
      if (m.hand < 0) continue;
      const s = this.screen(this.world(c, m.p));
      if (Math.hypot(e.clientX - s[0], e.clientY - s[1]) <= 12) { hit = m.hand; break; }
    }
    this.press = { x: e.clientX, y: e.clientY, id: e.pointerId, hand: hit };
    if (hit >= 0) this.view.controls.enabled = false;   // may become a drag: the view must not turn
  }

  move(e) {
    const c = this.cur;
    if (this.press && !this.drag && this.press.hand >= 0 && c) {
      if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) <= 4) return;
      this.view.canvas.setPointerCapture?.(this.press.id);
      this.drag = { i: this.press.hand, old: c.f.bridges.at[this.press.hand].slice(), at: null };
      this.view.canvas.style.cursor = 'grabbing';
      this.status(t('cutter.ui.bridge_help'), true);
    }
    if (!this.drag || !c) return;
    e.stopImmediatePropagation();
    const q = this.planePoint(e, c);
    const s = q && this.snap(c, q);
    if (!s) return;
    this.drag.at = s.p;
    c.f.bridges.at[this.drag.i] = s.p;   // live: the undo step is made when the drag ends
    if (!this.ST.dragRaf) this.ST.dragRaf = requestAnimationFrame(() => { this.ST.dragRaf = 0; this.rebuild(); });
  }

  up(e) {
    const c = this.cur, press = this.press;
    this.press = null;
    if (press && press.hand >= 0) this.view.controls.enabled = true;
    if (this.drag) {
      e.stopImmediatePropagation();
      const { i, old, at } = this.drag;
      this.drag = null;
      this.view.canvas.style.cursor = '';
      const f = c.f;
      f.bridges.at[i] = old;
      if (at) this.commit(t('cutter.undo.bridge_move'), () => { f.bridges.at[i] = at; });
      else { this.rebuild(); this.renderAll(); }
      this.built().then(() => { this.sync(); });
      return;
    }
    // a click on the rim, not a drag, adds a bridge
    if (!press || press.hand >= 0 || !c || e.button !== 0 || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) return;
    const q = this.planePoint(e, c);
    const s = q && this.snap(c, q);
    if (!s || s.d > c.f.rim) return;
    e.stopImmediatePropagation();   // the click is ours: the view must not pick (and deselect the cutter) under it
    const swallow = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    this.view.canvas.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => this.view.canvas.removeEventListener('click', swallow, { capture: true }), 400);
    const f = c.f;
    this.commit(t('cutter.undo.bridge_add'), () => { f.bridges.at.push(s.p); });
    this.built().then(() => { this.renderAll(); this.sync(); });
  }

  cancel() {
    if (!this.drag) return;
    const { i, old } = this.drag, c = this.cur;
    this.drag = null; this.press = null;
    this.view.controls.enabled = true; this.view.canvas.style.cursor = '';
    if (c) c.f.bridges.at[i] = old;
    this.rebuild(); this.renderAll();
  }
}
