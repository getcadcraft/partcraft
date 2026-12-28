/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-place-ui.js — 0.16 MW.1584: Move sketch. A whole sketch is moved and turned from the model view with two arrows and a
 * square in its plane, an arrow square to it, a turn ring and a small panel (U, V, W, Turn). The numbers live on the sketch
 * step (sketch-place.js). While the tool runs the step holds the draft, so the sketch's lines follow at once and the features
 * built on it on release (at once when the part rebuilds fast); OK makes one undo step, Esc or Cancel puts everything back.
 *
 * The handles are an SVG layer over the canvas, so they keep their size on screen and take the pointer before the view does.
 */
import { THREE } from './view3d.js';
import * as P from './part.js';
import * as PP from './params-part.js';
import * as PU from './part-units.js';
import * as V from './vec.js';
import { planeFrame } from './kernel.js';
import { profile, insideLoops } from './sketch.js';
import { KEYS, PARAM_FIELD, LIMIT, zeroPlace, isZero, cleanPlace, placeFrame, linkCounts, unlink, refusal } from './sketch-place.js';
import { tw, registerPlaceWords } from './sketch-place-words.js';

const NS = 'http://www.w3.org/2000/svg';
const ARROW = 74, RING = 52, SQUARE_AT = 24, SQUARE = 14;   // pixels
const LIVE_MS = 60;   // a part whose last build was quicker than this rebuilds while the handle is dragged
const round9 = (v) => Math.round(v * 1e9) / 1e9 || 0;

/** The nice step (1, 2 or 5 × a power of ten) at or just under `x`. */
function niceStep(x) {
  if (!(x > 0)) return 0.001;
  const p = 10 ** Math.floor(Math.log10(x));
  return x >= 5 * p ? 5 * p : x >= 2 * p ? 2 * p : p;
}

export function mountSketchPlace({ ST, el, stage, status, commit, rebuild, renderAll, show3DSketches, selectFeature, ask, editable }) {
  registerPlaceWords();
  let s = null;   // the running tool: { id, part, was: {place, sketch}, bare, draft, keep, svg, panel, inputs, drag }

  const active = () => !!s;
  const feature = () => (s ? P.featureById(ST.part, s.id) : null);

  /** The frame of the sketch's plane or face without any placement, or null. */
  const bareFrame = (f) => { try { return planeFrame(f.plane, ST.regen, ST.part); } catch { return null; } };

  /** The drawn sketch whose closed outline is under the pointer (the nearest), or null: its filled area picks it too. */
  function fillAt(clientX, clientY) {
    const ids = new Set(ST.view.extra.children.filter((l) => l.userData.sketch && !l.userData.nopick).map((l) => l.userData.sketch));
    if (!ids.size) return null;
    const ray = ST.view.ray(clientX, clientY).ray, o = ray.origin.toArray(), d = ray.direction.toArray();
    let best = null, near = Infinity;
    for (const id of ids) {
      const f = P.featureById(ST.part, id), frame = ST.regen?.frames.get(id);
      if (f?.type !== 'sketch' || f.nopick === true || !frame || frame.round) continue;
      const den = V.dot(d, frame.n);
      if (Math.abs(den) < 0.02) continue;   // seen edge on: only its lines pick it
      const t = V.dot(V.sub(frame.o, o), frame.n) / den;
      if (!(t < near)) continue;
      const pr = profile(f.sketch, 64);
      if (!pr.error && pr.loops?.length && insideLoops(pr.loops, V.toPlane(frame, V.add(o, V.mul(d, t))))) { best = id; near = t; }
    }
    return best;
  }

  async function start(id) {
    const f = id ? P.featureById(ST.part, id) : null;
    const no = refusal(f);
    if (no === 'not_sketch') { status(tw('mw1584.pick')); return; }
    if (no) { status(tw('mw1584.' + no, { name: f.name }), true); return; }
    if (s) { if (s.id === id) return; cancel(); }
    if (!editable()) return;
    if (ST.sel?.kind !== 'feature' || ST.sel.id !== id) selectFeature(id);
    if (!ST.regen || ST.regen.results.get(id)?.status !== 'ok' || !bareFrame(f)) { status(tw('mw1584.no_plane', { name: f.name }), true); return; }
    const links = linkCounts(f.sketch);
    let keep = false;
    if (links.total) {
      const part = ST.part;
      const pick = await ask({ title: tw('mw1584.links_title'), text: tw('mw1584.links_text', { name: f.name, model: links.model, sketches: links.sketches }),
        buttons: [['keep', tw('mw1584.links_keep'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['cancel', tw('mw1584.cancel'), 'pc-btn btn-line btn-xs-cc']] });
      if (pick !== 'keep' || ST.part !== part || P.featureById(ST.part, id) !== f) { status(tw('mw1584.links_cancel')); return; }
      keep = true;
    }
    begin(f, keep);
  }

  function begin(f, keep) {
    const was = { place: f.place ? { ...f.place } : undefined, sketch: f.sketch };
    s = { id: f.id, part: ST.part, was, bare: bareFrame(f), draft: { ...zeroPlace(), ...(f.place || {}) }, keep, drag: null, raf: 0 };
    if (keep) { f.sketch = JSON.parse(JSON.stringify(f.sketch)); unlink(f.sketch); }
    f.place = { ...s.draft };
    build();
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keydown', onKeyLate);
    if (keep) rebuild();
    show3DSketches();
    redraw();
    status(tw('mw1584.hint'), true);
  }

  // ------------------------------------------------------------- the panel and the handles

  const driven = (k) => !!PP.linkOf(ST.part, s.id + '.' + PARAM_FIELD[k]);
  const shown = (k) => (k === 'turn' ? String(+s.draft.turn.toFixed(6)) : PU.show(s.draft[k], 'length'));

  function build() {
    const f = feature();
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'pc-skplace-handles');
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    const inputs = {};
    const rows = KEYS.flatMap((k) => {
      const id = 'pc-skplace-' + k;
      const inp = el('input', { type: 'text', className: 'pc-input', id, inputMode: 'decimal', autocomplete: 'off', spellcheck: false, value: shown(k), readOnly: driven(k), dataset: { skPlace: k } });
      if (driven(k)) inp.title = tw('mw1584.driven', { what: tw('mw1584.' + k) });
      inp.addEventListener('change', () => typed(k));
      inputs[k] = inp;
      return [el('label', { htmlFor: id }, tw('mw1584.' + k)), inp];
    });
    const panel = el('div', { className: 'pc-skplace', role: 'group', 'aria-label': tw('mw1584.title', { name: f.name }), dataset: { skPlacePanel: f.id } },
      el('p', { className: 'pc-skplace-title' }, tw('mw1584.title', { name: f.name })),
      el('div', { className: 'pc-skplace-grid' }, ...rows),
      el('div', { className: 'pc-actions' },
        el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { skPlaceDo: 'ok' }, onclick: () => ok() }, tw('mw1584.ok')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { skPlaceDo: 'cancel' }, onclick: () => cancel(true) }, tw('mw1584.cancel')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { skPlaceDo: 'reset' }, onclick: () => reset() }, tw('mw1584.reset'))));
    stage.append(svg, panel);
    Object.assign(s, { svg, panel, inputs });
  }

  function syncInputs() {
    for (const k of KEYS) if (s.inputs[k] !== document.activeElement) s.inputs[k].value = shown(k);
  }

  /** World point → pixels inside the SVG layer. */
  function screen(p) {
    const c = ST.view.canvas, r = c.getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(ST.view.camera);
    return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height];
  }

  /** World units per screen pixel at p. */
  function unitsPerPixel(p) {
    ST.view.camera.updateMatrixWorld();
    const m = ST.view.camera.matrixWorld.elements, right = V.norm([m[0], m[1], m[2]]);
    const a = screen(p), b = screen(V.add(p, right));
    return 1 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
  }

  const frameNow = () => placeFrame(s.bare, s.draft);
  const originNow = () => frameNow().o;

  const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const pts = (list) => list.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');

  /** Draw the handles where they are now (on every frame of the view while the tool runs). */
  function redraw() {
    if (!s) return;
    const c = ST.view.canvas, svg = s.svg;
    Object.assign(svg.style, { left: c.offsetLeft + 'px', top: c.offsetTop + 'px', width: c.clientWidth + 'px', height: c.clientHeight + 'px' });
    ST.view.camera.updateMatrixWorld();
    const O = originNow(), k = unitsPerPixel(O), { x, y, n } = s.bare, o2 = screen(O);
    s.k = k;
    const out = [];
    const at = (a, b) => screen(V.add(O, V.add(V.mul(x, a * k), V.mul(y, b * k))));
    // the turn ring, in the plane
    const ring = [];
    for (let i = 0; i <= 64; i++) { const t = i / 64 * 2 * Math.PI; ring.push(at(RING * Math.cos(t), RING * Math.sin(t))); }
    const group = (name, ...kids) => { const g = node('g', { 'data-handle': name, class: 'pc-skplace-h h-' + name }); g.append(...kids); return g; };
    const title = (g, text) => { const t = node('title', {}); t.textContent = text; g.prepend(t); return g; };
    out.push(title(group('turn', node('polyline', { points: pts(ring), class: 'hit' }), node('polyline', { points: pts(ring), class: 'line' })), tw('mw1584.turn')));
    const half = SQUARE / 2;
    const quad = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([a, b]) => at(SQUARE_AT + a, SQUARE_AT + b));
    out.push(title(group('free', node('polygon', { points: pts(quad), class: 'face' })), tw('mw1584.u') + ', ' + tw('mw1584.v')));
    for (const [name, dir, key] of [['u', x, 'u'], ['v', y, 'v'], ['w', n, 'w']]) {
      const tip = screen(V.add(O, V.mul(dir, ARROW * k))), dx = tip[0] - o2[0], dy = tip[1] - o2[1], L = Math.hypot(dx, dy);
      if (L < 8) continue;   // the arrow points at the eye: nothing to drag along
      const ux = dx / L, uy = dy / L, head = [tip, [tip[0] - ux * 13 - uy * 6, tip[1] - uy * 13 + ux * 6], [tip[0] - ux * 13 + uy * 6, tip[1] - uy * 13 - ux * 6]];
      out.push(title(group(name, node('line', { x1: o2[0], y1: o2[1], x2: tip[0], y2: tip[1], class: 'hit' }), node('line', { x1: o2[0], y1: o2[1], x2: tip[0], y2: tip[1], class: 'line' }), node('polygon', { points: pts(head), class: 'head' })), tw('mw1584.' + key)));
    }
    out.push(node('circle', { cx: o2[0], cy: o2[1], r: 4, class: 'origin' }));
    // a handle being dragged keeps its node (the pointer is captured by the SVG itself, so a redraw is safe)
    svg.replaceChildren(...out);
  }

  // ------------------------------------------------------------- dragging

  const rayOf = (e) => { const r = ST.view.ray(e.clientX, e.clientY).ray; return { o: r.origin.toArray(), d: r.direction.toArray() }; };

  /** Where the pointer's ray meets the plane square to n through O (null when the plane is seen edge on). */
  function onPlane(ray, O, n) {
    const d = V.dot(ray.d, n);
    if (Math.abs(d) < 0.02) return null;
    return V.add(ray.o, V.mul(ray.d, V.dot(V.sub(O, ray.o), n) / d));
  }

  /** How far along the line O + t·a the pointer's ray passes closest (null when the line points at the eye). */
  function onLine(ray, O, a) {
    const b = V.dot(a, ray.d), den = 1 - b * b;
    if (den < 0.01) return null;
    const w = V.sub(O, ray.o);
    return (b * V.dot(ray.d, w) - V.dot(a, w)) / den;
  }

  function reading(kind, ray, O) {
    const { x, y, n } = s.bare;
    if (kind === 'u') return onLine(ray, O, x);
    if (kind === 'v') return onLine(ray, O, y);
    if (kind === 'w') return onLine(ray, O, n);
    const p = onPlane(ray, O, n);
    if (!p) return null;
    const d = V.sub(p, O);
    if (kind === 'free') return [V.dot(d, x), V.dot(d, y)];
    return Math.atan2(V.dot(d, y), V.dot(d, x)) * 180 / Math.PI;
  }

  function onDown(e) {
    if (e.button !== 0) return;
    const kind = e.target.closest?.('[data-handle]')?.getAttribute('data-handle');
    if (!kind) return;
    e.preventDefault(); e.stopPropagation();
    const need = kind === 'free' ? ['u', 'v'] : [kind];
    const held = need.find((k) => driven(k));
    if (held) { status(tw('mw1584.driven', { what: tw('mw1584.' + held) }), true); return; }
    const O = originNow(), at = reading(kind, rayOf(e), O);
    if (at === null) return;
    s.drag = { kind, O, at, from: { ...s.draft }, prev: at, turned: 0, id: e.pointerId };
    s.svg.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    const g = s?.drag;
    if (!g) return;
    e.preventDefault(); e.stopPropagation();
    const now = reading(g.kind, rayOf(e), g.O);
    if (now === null) return;
    const step = e.shiftKey ? 0 : niceStep(5 * s.k), snap = (v) => round9(step ? Math.round(v / step) * step : v);
    const set = (k, v) => { s.draft[k] = Math.max(-LIMIT[k], Math.min(LIMIT[k], v)); };
    if (g.kind === 'turn') {
      let d = now - g.prev;
      d -= 360 * Math.round(d / 360);
      g.turned += d; g.prev = now;
      const v = g.from.turn + g.turned;
      set('turn', e.shiftKey ? round9(v) : Math.round(v / 5) * 5 || 0);
    } else if (g.kind === 'free') {
      set('u', snap(g.from.u + now[0] - g.at[0]));
      set('v', snap(g.from.v + now[1] - g.at[1]));
    } else set(g.kind, snap(g.from[g.kind] + now - g.at));
    preview((ST.meshMs ?? Infinity) < LIVE_MS && !ST.useExact);
  }

  function onUp(e) {
    const g = s?.drag;
    if (!g) return;
    e.preventDefault(); e.stopPropagation();
    s.drag = null;
    preview(true);
  }

  /** Show the draft: the step holds it, the sketch's lines move at once, the features rebuild when asked. */
  function preview(build) {
    const f = feature();
    if (!f) return;
    f.place = { ...s.draft };
    if (build) rebuild();
    // the lines at once, whether or not a build has run (a worker build answers later)
    ST.regen?.frames.set(f.id, placeFrame(s.bare, s.draft));
    show3DSketches();
    syncInputs();
    redraw();
    ST.view.render?.();
  }

  function typed(k) {
    const inp = s.inputs[k];
    if (driven(k)) { inp.value = shown(k); return; }
    const r = PU.read(inp.value, k === 'turn' ? 'angle' : 'length');
    const next = r.ok ? cleanPlace({ ...s.draft, [k]: round9(r.value) }) : null;
    if (!next) { status(tw('mw1584.bad_number'), true); inp.value = shown(k); return; }
    s.draft = next;
    preview(true);
    inp.value = shown(k);
  }

  function reset() {
    if (!s) return;
    const held = KEYS.find((k) => driven(k) && s.draft[k]);
    if (held) status(tw('mw1584.driven', { what: tw('mw1584.' + held) }), true);
    for (const k of KEYS) if (!driven(k)) s.draft[k] = 0;
    preview(true);
  }

  // ------------------------------------------------------------- ending

  /** Put the step back as it was and take the tool's things away. */
  function close() {
    const was = s.was, f = ST.part === s.part ? feature() : null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('keydown', onKeyLate);
    s.svg.remove(); s.panel.remove();
    if (f) {
      f.sketch = was.sketch;
      if (was.place) f.place = was.place; else delete f.place;
    }
    s = null;
    return f;
  }

  function cancel(say = false) {
    if (!s) return;
    const changed = close();
    if (changed) rebuild();
    renderAll();
    if (say) status(tw('mw1584.put_back'));
  }

  function ok() {
    if (!s) return;
    // a number still being typed counts
    for (const k of KEYS) if (s.inputs[k] === document.activeElement && s.inputs[k].value !== shown(k)) typed(k);
    const draft = { ...s.draft }, keep = s.keep, id = s.id, before = { ...zeroPlace(), ...(s.was.place || {}) };
    const f = close();
    if (!f) return;
    if (!keep && KEYS.every((k) => before[k] === draft[k])) { rebuild(); renderAll(); status(tw('mw1584.no_change')); return; }
    const linked = KEYS.some((k) => PP.linkOf(ST.part, id + '.' + PARAM_FIELD[k]));
    commit(tw('mw1584.name'), () => {
      const g = P.featureById(ST.part, id);
      if (keep) unlink(g.sketch);
      if (isZero(draft) && !linked) delete g.place; else g.place = draft;
    });
    const num = (v) => PU.show(v, 'length');
    status(tw('mw1584.done', { name: f.name, u: num(draft.u), v: num(draft.v), w: num(draft.w), turn: +draft.turn.toFixed(6) }));
  }

  // Esc is taken before anything else hears it; Enter only after the focused control had it
  function onKey(e) {
    if (!s || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cancel(true); }
    else if (e.key === 'Enter' && s.panel.contains(e.target) && e.target.tagName === 'INPUT') {
      e.preventDefault(); e.stopImmediatePropagation();
      const k = e.target.dataset.skPlace;
      if (e.target.value !== shown(k)) typed(k); else ok();
    }
  }
  function onKeyLate(e) {
    if (!s || e.defaultPrevented || e.key !== 'Enter' || document.querySelector('dialog[open]')) return;
    if (e.target?.closest?.('button, input, select, textarea, [role="menu"], [role="tree"], a')) return;
    e.preventDefault(); ok();
  }

  /** After the page redrew: the tool ends when its sketch is no longer what is selected. */
  function check() {
    if (!s) return;
    if (ST.part !== s.part) { close(); return; }
    if (ST.mode !== 'model' || ST.sel?.kind !== 'feature' || ST.sel.id !== s.id || !feature()) { const changed = close(); if (changed) rebuild(); }
  }

  return { start, cancel, ok, check, redraw, fillAt, get active() { return active(); }, get id() { return s?.id ?? null; }, get place() { return s ? { ...s.draft } : null; } };
}
