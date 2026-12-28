/* SPDX-License-Identifier: Apache-2.0 */
/**
 * deform-handles.js — 0.14 MW.288: the handles of the selected Deform step in the 3D view.
 *   Two round markers sit on the Deform axis at the From and To limits; a third, off to the side, is the amount:
 *     Twist and Bend: it sits at the To limit, turned about the axis by the angle (drag it round);
 *     Taper and Bulge: it sits at the end (Taper) or middle (Bulge) of the limits, as far from the axis as the factor says (drag it out or in);
 *     Stretch: it sits where the far limit moves to (drag it along the axis).
 *   A drag writes the same Properties value (From, To, Angle or Factor); the body follows live on a coarse copy (fewer splits along the axis)
 *   and the release is one undo step that builds it in full. Esc or a cancelled pointer brings the old value back.
 *   Typing in the From, To or Amount box of Properties also shows the coarse copy at once; Enter makes the step, leaving the box undoes the preview.
 * A value driven by a parameter or equation has no marker (the equation sets it). The pointer listeners run in the capture phase, before
 * the view's own, so a press on a marker never turns the view.
 */
import { THREE } from './view3d.js';
import * as V from './vec.js';
import * as P from './part.js';
import { linkOf } from './params-part.js';
import { DEFORM_AMOUNT, deformProblem, bendByRadius, syncBend } from './deform-body.js';
import { deformPreview } from './deform-mesh.js';
import { t } from './i18n.js';
import { dragStep, takeNotch } from './drag-wheel.js';   // 0.16 MW.1307

const TURNS = ['twist', 'bend', 'flow'], RADIAL = ['taper', 'bulge'];
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export class DeformHandles {
  constructor(view, { ST, root, commit, rebuild, renderAll, built, status }) {
    Object.assign(this, { view, ST, root, commit, rebuild, renderAll, built, status });
    this.cur = null; this.press = null; this.drag = null; this.group = null; this.typed = null;
    const c = view.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e), { capture: true });
    c.addEventListener('pointermove', (e) => this.move(e), { capture: true });
    c.addEventListener('pointerup', (e) => this.up(e), { capture: true });
    c.addEventListener('pointercancel', () => this.cancel(), { capture: true });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.drag) { e.preventDefault(); e.stopPropagation(); this.cancel(); this.swallow = true; } }, { capture: true });
    window.addEventListener('blur', () => { if (this.drag) this.cancel(); });
    // MW.1307: a notch while a marker is held is one small step
    window.addEventListener('wheel', (e) => this.wheel(e), { capture: true, passive: false });
    // typing in a Properties box: a coarse preview; the change (Enter) restores the old value first so the undo step starts from it
    root?.addEventListener('input', (e) => this.typing(e), { capture: true });
    // the box commits on Enter, change or blur (params-panel.js numInput): in the capture phase all of them first take the preview back
    root?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') this.typedEnd(); }, { capture: true });
    root?.addEventListener('change', () => this.typedEnd(), { capture: true });
    root?.addEventListener('blur', () => this.typedEnd(), { capture: true });
  }

  /** The selected, built Deform: { f, o, axis, u0, w, R, length } or null. */
  now() {
    const ST = this.ST;
    if (ST.mode !== 'model' || ST.sel?.kind !== 'feature' || !ST.regen?.mesh) return null;
    const f = P.featureById(ST.part, ST.sel.id);
    if (!f || f.type !== 'deform') return null;
    const r = ST.regen.results.get(f.id), d = r?.status === 'ok' ? r.info?.deformed : null;
    if (!d?.axis) return null;
    const axis = d.axis, e = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u0 = V.norm(V.cross(axis, e)), w = V.cross(axis, u0);
    return { f, o: d.origin, axis, u0, w, R: Math.max(d.radius, d.length * 0.05, 1e-3), length: d.length };
  }

  at(c, s, side = 0) { return V.add(V.add(c.o, V.mul(c.axis, s)), V.mul(c.u0, side)); }
  clampS(c, s) { return Math.max(0, Math.min(c.length, s)); }
  free(c, key) { return !linkOf(this.ST.part, c.f.id + '.' + key); }

  /** The markers: [{ key, p }] (key lo, hi or amount) in world coordinates. */
  markers(c) {
    const f = c.f, m = [], k = this.clampS(c, f.hi), j = this.clampS(c, f.lo), a = f.amount;
    if (this.free(c, 'lo')) m.push({ key: 'lo', p: this.at(c, j) });
    if (this.free(c, 'hi')) m.push({ key: 'hi', p: this.at(c, k) });
    if (this.free(c, 'amount') && !bendByRadius(f)) {   // 0.16 MW.1094: a bend by radius has no amount marker (its radius is typed or picked); From and To keep the radius
      let p;
      if (TURNS.includes(f.kind)) { const r = a * Math.PI / 180; p = V.add(this.at(c, k), V.mul(V.add(V.mul(c.u0, Math.cos(r)), V.mul(c.w, Math.sin(r))), c.R * 1.25)); }
      else if (f.kind === 'taper') p = this.at(c, k, c.R * a);
      else if (f.kind === 'bulge') p = this.at(c, (j + k) / 2, c.R * a);
      else p = this.at(c, f.hi + (a - 1) * (f.hi - f.lo), c.R * 1.25);
      m.push({ key: 'amount', p });
    }
    return m;
  }

  /** Draw the markers (called after every rebuild and selection change). */
  sync() {
    if (this.drag) return;
    const c = this.now();
    this.cur = c;
    if (!c) { this.view.setOverlay('pc-deform', null); this.group = null; return; }
    const g = new THREE.Group(), rad = Math.max(c.length * 0.02, c.R * 0.07);
    const ms = this.markers(c);
    for (const m of ms) {
      const col = m.key === 'amount' ? 0xe08a00 : this.view.colors.pick;
      const mat = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 });
      const s = new THREE.Mesh(new THREE.SphereGeometry(m.key === 'amount' ? rad * 1.15 : rad, 14, 10), mat);
      s.position.set(m.p[0], m.p[1], m.p[2]);
      g.add(s);
    }
    // the axis between the limits, and a thread from the amount marker to the axis
    const lo = ms.find((m) => m.key === 'lo')?.p || this.at(c, this.clampS(c, c.f.lo)), hi = ms.find((m) => m.key === 'hi')?.p || this.at(c, this.clampS(c, c.f.hi));
    const lm = new THREE.LineBasicMaterial({ color: this.view.colors.pick, depthTest: false, transparent: true, opacity: 0.8 });
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...lo), new THREE.Vector3(...hi)]), lm));
    g.renderOrder = 10;
    this.group = g;
    this.view.setOverlay('pc-deform', g);
  }

  screen(w) {
    const v = this.view, p = new THREE.Vector3(w[0], w[1], w[2]).project(v.camera), r = v.canvas.getBoundingClientRect();
    return [(p.x + 1) / 2 * r.width + r.left, (1 - p.y) / 2 * r.height + r.top];
  }
  /** Where a marker is on the page (tests and the status line). */
  screenOf(key) { const c = this.now(); const m = c && this.markers(c).find((x) => x.key === key); return m ? this.screen(m.p) : null; }

  ray(e) { const r = this.view.ray(e.clientX, e.clientY).ray; return { o: r.origin.toArray(), d: r.direction.toArray() }; }
  /** Distance along the line (p0 + a*s) of the point nearest to the pointer's ray. */
  onLine(e, p0, a) {
    const { o, d } = this.ray(e), w0 = V.sub(p0, o), b = V.dot(a, d), dd = V.dot(a, w0), ee = V.dot(d, w0), den = 1 - b * b;
    return Math.abs(den) < 1e-6 ? null : (b * ee - dd) / den;
  }
  /** The ray's point on the plane through p0 with normal n, or null. */
  onPlane(e, p0, n) {
    const { o, d } = this.ray(e), den = V.dot(n, d);
    if (Math.abs(den) < 1e-9) return null;
    const k = V.dot(n, V.sub(p0, o)) / den;
    return k > 0 ? V.add(o, V.mul(d, k)) : null;
  }

  /** The value a pointer position gives for the marker being dragged, or null. */
  value(e, key) {
    const c = this.cur, f = c.f, L = c.length, gap = Math.max(L * 1e-3, 1e-6), a = DEFORM_AMOUNT[f.kind];
    const clampA = (v) => Math.max(a.min, Math.min(a.max, v));
    if (key === 'lo' || key === 'hi') {
      const s = this.onLine(e, c.o, c.axis);
      if (s === null) return null;
      return +(key === 'lo' ? Math.max(0, Math.min(f.hi - gap, s)) : Math.min(L, Math.max(f.lo + gap, s))).toFixed(3);
    }
    const k = this.clampS(c, f.hi), mid = (this.clampS(c, f.lo) + k) / 2;
    if (TURNS.includes(f.kind)) {
      const q = this.onPlane(e, this.at(c, k), c.axis);
      if (!q) return null;
      const v = V.sub(q, this.at(c, k)), raw = Math.atan2(V.dot(v, c.w), V.dot(v, c.u0)) * 180 / Math.PI;
      this.drag.angle = this.drag.angle + wrap(raw - this.drag.angle);   // continuous: past a half turn it keeps counting
      return +clampA(this.drag.angle).toFixed(2);
    }
    if (RADIAL.includes(f.kind)) {
      const s = f.kind === 'taper' ? k : mid, q = this.onPlane(e, this.at(c, s), c.axis);
      if (!q) return null;
      const v = V.sub(q, this.at(c, s));
      return +clampA(Math.hypot(V.dot(v, c.u0), V.dot(v, c.w)) / c.R).toFixed(3);
    }
    const s = this.onLine(e, this.at(c, 0, c.R * 1.25), c.axis);   // stretch: along the axis, beside the part
    if (s === null) return null;
    return +clampA(1 + (s - f.hi) / (f.hi - f.lo)).toFixed(3);
  }

  down(e) {
    this.press = null; this.swallow = false;
    const c = this.now();
    if (e.button !== 0 || !c) return;
    this.cur = c;
    let hit = null, best = 14;
    for (const m of this.markers(c)) {
      const s = this.screen(m.p), d = Math.hypot(e.clientX - s[0], e.clientY - s[1]);
      if (d <= best) { best = d; hit = m.key; }
    }
    this.press = { x: e.clientX, y: e.clientY, id: e.pointerId, key: hit };
    if (hit) this.view.controls.enabled = false;   // may become a drag: the view must not turn
  }

  move(e) {
    const c = this.cur;
    if (this.press && !this.drag && this.press.key && c) {
      if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) <= 4) return;
      this.begin();
    }
    if (!this.drag || !c) return;
    e.stopImmediatePropagation();
    const v = this.value(e, this.drag.key);
    if (v === null) return;
    this.drag.p = v;
    this.put(this.limit(v + this.drag.w));
  }

  /** A press becomes a drag: by 4 px of movement, or by a notch of the wheel. */
  begin() {
    const c = this.cur, key = this.press.key;
    this.view.canvas.setPointerCapture?.(this.press.id);
    this.drag = { key, old: c.f[key], now: c.f[key], angle: c.f[key], p: c.f[key], w: 0 };
    deformPreview.coarse = true;
    this.view.canvas.style.cursor = 'grabbing';
    this.status(t('deform.handle.dragging', { name: c.f.name }), true);
  }

  /** `v` inside what the dragged value may be. */
  limit(v) {
    const c = this.cur, f = c.f, key = this.drag.key, gap = Math.max(c.length * 1e-3, 1e-6);
    const [min, max] = key === 'lo' ? [0, f.hi - gap] : key === 'hi' ? [f.lo + gap, c.length] : [DEFORM_AMOUNT[f.kind].min, DEFORM_AMOUNT[f.kind].max];
    return +Math.max(min, Math.min(max, v)).toFixed(3);
  }

  put(v) {
    if (v === this.drag.now) return;
    this.drag.now = v;
    this.cur.f[this.drag.key] = v;   // live: the undo step is made when the drag ends
    if (!this.ST.dragRaf) this.ST.dragRaf = requestAnimationFrame(() => { this.ST.dragRaf = 0; this.rebuild(); });
  }

  /** MW.1307: a notch while a marker is held: a length step for From and To, an angle step for a turn, 0.1 for a factor. */
  wheel(e) {
    const held = this.drag || (this.press?.key ? this.press : null);
    if (!held || !this.cur) return;
    const n = takeNotch(held, e);
    if (!n) return;
    if (!this.drag) this.begin();
    const g = this.drag, f = this.cur.f;
    const kind = g.key !== 'amount' ? 'length' : TURNS.includes(f.kind) ? 'angle' : 'factor';
    const v = this.limit(g.p + g.w + n * dragStep({ kind, size: this.cur.length, shift: e.shiftKey, ctrl: e.ctrlKey }));
    g.w = v - g.p;   // nothing is stored past a limit
    this.put(v);
  }

  up(e) {
    const c = this.cur, press = this.press;
    this.press = null;
    if (this.swallow) { this.swallow = false; e.stopImmediatePropagation(); this.view.controls.enabled = true; return; }
    if (press?.key) this.view.controls.enabled = true;
    if (!this.drag) return;
    e.stopImmediatePropagation();
    const { key, old, now } = this.drag, f = c.f;
    this.drag = null;
    deformPreview.coarse = false;
    this.view.canvas.style.cursor = '';
    f[key] = old;
    const swallow = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };   // the click that ends a drag picks nothing
    this.view.canvas.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => this.view.canvas.removeEventListener('click', swallow, { capture: true }), 400);
    if (now !== old) this.commit(t(key === 'amount' ? 'deform.undo.amount' : 'deform.undo.limits'), () => { f[key] = now; syncBend(f); });
    else { this.rebuild(); this.renderAll(); }
    this.built().then(() => {
      const r = this.ST.regen.results.get(f.id);
      this.status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('deform.handle.done', { name: f.name, key: t('deform.handle.key.' + key), v: String(f[key]) }));
      this.sync();
    });
  }

  cancel() {
    if (!this.drag) return;
    const { key, old } = this.drag, c = this.cur;
    this.drag = null; this.press = null; deformPreview.coarse = false;
    this.view.controls.enabled = true; this.view.canvas.style.cursor = '';
    if (c) c.f[key] = old;
    this.rebuild(); this.renderAll();
    this.status(t('app.handle.cancelled', { v: String(old) }));
  }

  // ---------------------------------------------------------------- typing in Properties: a coarse preview
  typing(e) {
    const el = e.target, key = el?.dataset?.paramKey;
    const f = this.ST.sel?.kind === 'feature' ? P.featureById(this.ST.part, this.ST.sel.id) : null;
    if (!f || f.type !== 'deform' || !key || !key.startsWith(f.id + '.')) return;
    const k = key.slice(f.id.length + 1);
    if (!['lo', 'hi', 'amount'].includes(k) || /^\s*=/.test(el.value)) return;
    const v = Number(el.value.replace(',', '.'));
    if (!Number.isFinite(v) || el.value.trim() === '') return;
    const was = f[k];
    f[k] = v;
    const bad = deformProblem(f);
    f[k] = was;
    if (bad) return;   // not a value the step takes: leave the body as it is
    if (!this.typed) this.typed = { id: f.id, old: {} };
    if (!(k in this.typed.old)) this.typed.old[k] = was;
    f[k] = v;
    deformPreview.coarse = true;
    if (!this.ST.dragRaf) this.ST.dragRaf = requestAnimationFrame(() => { this.ST.dragRaf = 0; this.rebuild(); });
  }
  /** The typed values go back (the commit that follows makes the real step from them); the body is built again in full afterwards. */
  typedEnd() {
    const ty = this.typed;
    if (!ty) return;
    this.typed = null; deformPreview.coarse = false;
    const f = P.featureById(this.ST.part, ty.id);
    if (f) for (const [k, v] of Object.entries(ty.old)) f[k] = v;
    setTimeout(() => this.rebuild(), 0);
  }
}
