/* SPDX-License-Identifier: Apache-2.0 */
/**
 * decals-place.js — 0.15 MW.625: a decal placed by hand in the Render workspace's view (decals-ui.js hosts it; decals-pc.js is the data).
 *
 * Top level, DOM-free (Node tests read it): the maths of the three drags and the snaps.
 *   frameUV(frame, p) → [u, v]                  a world point in the face's frame (mm from the face's middle)
 *   faceExtent(build, fi, frame) → { u: [lo, hi], v: [lo, hi] }   how far the face reaches along u and v
 *   snapMove(d, uv, ext, tol) → { u, v, hits: [..] }   the middle of the face, the face's edges (the decal's side on the edge), per axis
 *   snapAngle(angle, tol) → { angle, hit }        a right angle (multiples of 90°) within tol degrees
 *   cornerSize(d, corner (-1|1 x2), p, keep) → { width, height, u, v }   the corner dragged to p (in face coordinates), the opposite one fixed;
 *                                                  keep = Shift: the decal keeps its proportions
 *   angleAt(d, p) → degrees                     the angle that puts the ring's knob (above the decal's top edge) towards p
 * Then the handles: class DecalHandles (a ring with a knob, four corner markers) and the pointer drags (decal, corner, knob).
 * Each drag is one undo step (the live copy is on the part while dragging; the release restores the old block and commits the new one).
 */
import * as DC from './decals-pc.js';
import { t } from './i18n.js';

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

export const frameUV = (f, p) => { const q = sub(p, f.o); return [dot(q, f.u), dot(q, f.v)]; };

export function faceExtent(build, fi, f) {
  const M = build?.mesh, ext = { u: [Infinity, -Infinity], v: [Infinity, -Infinity] };
  if (!M?.triFace) return ext;
  for (let tr = 0; tr < M.triFace.length; tr++) {
    if (M.triFace[tr] !== fi) continue;
    for (let c = 0; c < 3; c++) {
      const i = M.indices[tr * 3 + c] * 3, [u, v] = frameUV(f, [M.positions[i], M.positions[i + 1], M.positions[i + 2]]);
      ext.u[0] = Math.min(ext.u[0], u); ext.u[1] = Math.max(ext.u[1], u); ext.v[0] = Math.min(ext.v[0], v); ext.v[1] = Math.max(ext.v[1], v);
    }
  }
  return ext;
}
/** The half extents of the decal's box along the face's u and v (it is turned by its angle). */
export function halfExtents(d) {
  const a = d.angle * RAD, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return [(d.width / 2) * c + (d.height / 2) * s, (d.width / 2) * s + (d.height / 2) * c];
}
export function snapMove(d, uv, ext, tol) {
  const [ex, ey] = halfExtents(d), hits = [];
  let [u, v] = uv;
  const axis = (x, lo, hi, half, name) => {
    let best = x, bd = tol + 1e-12, hit = null;
    const tryAt = (target, kind) => { const dd = Math.abs(x - target); if (dd <= bd) { bd = dd; best = target; hit = kind; } };
    tryAt(0, 'middle');
    if (Number.isFinite(lo)) { tryAt(lo + half, 'edge'); tryAt(hi - half, 'edge'); }
    if (hit) hits.push(name + ':' + hit);
    return best;
  };
  u = axis(u, ext.u[0], ext.u[1], ex, 'u');
  v = axis(v, ext.v[0], ext.v[1], ey, 'v');
  return { u, v, hits };
}
export function snapAngle(angle, tol = 4) {
  const a = wrap180(angle), k = Math.round(a / 90) * 90;
  return Math.abs(a - k) <= tol ? { angle: wrap180(k) === -180 ? 180 : wrap180(k), hit: 'right' } : { angle: a, hit: null };
}
/** The corner (sx, sy = ±1 along the decal's own x and y) dragged to the face point p = [u, v]; the opposite corner stays. */
export function cornerSize(d, sx, sy, p, keep = false) {
  const a = d.angle * RAD, c = Math.cos(a), s = Math.sin(a);
  const rel = [p[0] - d.u, p[1] - d.v], lx = rel[0] * c + rel[1] * s, ly = -rel[0] * s + rel[1] * c;   // p in the decal's own axes (origin its middle)
  const ax = -sx * d.width / 2, ay = -sy * d.height / 2;   // the fixed corner
  let w = Math.abs(lx - ax), h = Math.abs(ly - ay);
  const min = 0.01;
  if (keep) { const k = Math.max(w / d.width, h / d.height); w = d.width * k; h = d.height * k; }
  w = Math.max(min, w); h = Math.max(min, h);
  // the dragged corner sits where the pointer says in the sign's direction; the middle is half way between the corners
  const px = ax + sx * w, py = ay + sy * h, mx = (ax + px) / 2, my = (ay + py) / 2;
  return { width: +w.toFixed(4), height: +h.toFixed(4), u: +(d.u + mx * c - my * s).toFixed(4), v: +(d.v + mx * s + my * c).toFixed(4) };
}
export const angleAt = (d, p) => wrap180(Math.atan2(p[1] - d.v, p[0] - d.u) * DEG - 90);
/** The knob's place on the ring (face coordinates). */
export const knobAt = (d, r) => { const a = (d.angle + 90) * RAD; return [d.u + r * Math.cos(a), d.v + r * Math.sin(a)]; };
export const ringRadius = (d) => 0.5 * Math.hypot(d.width, d.height) * 1.15 + 1e-6;

// ---------------------------------------------------------------- the handles and the drags
const G = { host: null, group: null, drag: null, press: null, wired: null, tick: 0 };
export const _state = G;

const sel = (host, S) => {
  const block = host.part?.decals, d = block?.items.find((x) => x.id === S.sel && !x.hidden);
  if (!d) return null;
  const build = host.regen, r = DC.resolve(d, build);
  return r.ok ? { d, r, build } : null;
};

export function clear(host = G.host) {
  G.drag = null; G.press = null;
  try { host?.view?.setOverlay('pc-decal-handles', null); } catch { /* the view is gone */ }
  G.group = null;
}

/** The world point of face coordinates [u, v] (the face's plane, lifted a hair). */
const world = (f, u, v) => [f.o[0] + f.u[0] * u + f.v[0] * v, f.o[1] + f.u[1] * u + f.v[1] * v, f.o[2] + f.u[2] * u + f.v[2] * v];
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const cornersOf = (d, f) => { const a = d.angle * RAD, c = Math.cos(a), s = Math.sin(a); return corners.map(([sx, sy]) => { const x = sx * d.width / 2, y = sy * d.height / 2; return { sx, sy, uv: [d.u + x * c - y * s, d.v + x * s + y * c] }; }); };

/** Draw the handles of the selected decal (after every panel draw). Call with the decals-ui state. */
export function sync(host, S) {
  G.host = host;
  wire(host, S);
  const THREE = host.THREE, c = sel(host, S);
  if (!c || !THREE || !host.view?.setOverlay) { clear(host); return; }
  const { d, r } = c, f = r.frame, lift = Math.max(0.02, 1e-3 * Math.max(d.width, d.height));
  const g = new THREE.Group(), rad = Math.max(d.width, d.height) * 0.04 + lift;
  const P = (uv) => { const w = world(f, uv[0], uv[1]); return new THREE.Vector3(w[0] + f.n[0] * lift * 3, w[1] + f.n[1] * lift * 3, w[2] + f.n[2] * lift * 3); };
  const mat = (col) => new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 });
  const line = (pts, col) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.85 }));
  const cs = cornersOf(d, f);
  g.add(line([...cs, cs[0]].map((q) => P(q.uv)), host.view.colors.pick));
  for (const q of cs) { const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 8), mat(host.view.colors.pick)); m.position.copy(P(q.uv)); g.add(m); }
  const R = ringRadius(d), ring = [];
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * 2 * Math.PI; ring.push(P([d.u + R * Math.cos(a), d.v + R * Math.sin(a)])); }
  g.add(line(ring, 0xe08a00));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.2, 12, 8), mat(0xe08a00)); knob.position.copy(P(knobAt(d, R))); g.add(knob);
  g.renderOrder = 10;
  g.traverse((o) => { o.userData.noPick = true; o.raycast = () => {}; });   // the markers are looked for on the page, never picked as the model
  host.view.setOverlay('pc-decal-handles', g);
  G.group = g;
}

const screenOf = (host, w) => { const v = host.view, p = new host.THREE.Vector3(w[0], w[1], w[2]).project(v.camera), r = v.canvas.getBoundingClientRect(); return [(p.x + 1) / 2 * r.width + r.left, (1 - p.y) / 2 * r.height + r.top]; };
/** Handles on the page: [{ kind: 'corner'|'knob', sx, sy, at: [x, y] }] (tests use it too). */
export function handlesOnPage(host, S) {
  const c = sel(host, S);
  if (!c) return [];
  const { d, r } = c, f = r.frame, out = [];
  for (const q of cornersOf(d, f)) out.push({ kind: 'corner', sx: q.sx, sy: q.sy, at: screenOf(host, world(f, q.uv[0], q.uv[1])) });
  out.push({ kind: 'knob', at: screenOf(host, world(f, ...knobAt(d, ringRadius(d)))) });
  return out;
}
/** Pixels per mm on the face at the decal (for the snap distance). */
const pxPerMm = (host, f, at) => {
  const a = screenOf(host, world(f, at[0], at[1])), b = screenOf(host, world(f, at[0] + 10, at[1])), c = screenOf(host, world(f, at[0], at[1] + 10));
  return Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1])) / 10 || 1;
};
/** The pointer's ray on the face's plane, in the face's coordinates. */
function onFace(host, f, e) {
  const { ray } = host.view.ray(e.clientX, e.clientY), o = ray.origin.toArray(), dd = ray.direction.toArray(), den = dot(f.n, dd);
  if (Math.abs(den) < 1e-9) return null;
  const k = dot(f.n, sub(f.o, o)) / den;
  return k > 0 ? frameUV(f, [o[0] + dd[0] * k, o[1] + dd[1] * k, o[2] + dd[2] * k]) : null;
}

function liveInputs(host, d) {
  const set = (k, v) => { const el = document.querySelector(`[data-pcdecal-${k}="${d.id}"]`); const i = el?.matches?.('input') ? el : el?.querySelector?.('input'); if (i && document.activeElement !== i) i.value = String(+(+v).toFixed(3)); };
  for (const k of ['width', 'height', 'angle', 'u', 'v']) set(k, d[k]);
}

function wire(host, S) {
  const canvas = host.view?.canvas;
  if (!canvas || G.wired === canvas) return;
  G.wired = canvas;
  canvas.addEventListener('pointerdown', (e) => down(e, host, S), { capture: true });
  canvas.addEventListener('pointermove', (e) => move(e, host, S), { capture: true });
  canvas.addEventListener('pointerup', (e) => up(e, host, S), { capture: true });
  canvas.addEventListener('pointercancel', () => cancel(host, S), { capture: true });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && G.drag) { e.stopPropagation(); cancel(host, S); } }, { capture: true });
}

function down(e, host, S) {
  G.press = null;
  const c = G.group ? sel(host, S) : null;
  if (e.button !== 0 || !c || S.pending) return;
  let kind = null, which = null, best = 14;
  for (const h of handlesOnPage(host, S)) { const dd = Math.hypot(e.clientX - h.at[0], e.clientY - h.at[1]); if (dd <= best) { best = dd; kind = h.kind; which = h; } }
  if (!kind) {
    // a press on the decal itself: the face under the pointer is the decal's, and the point is inside its box
    const hit = host.view.pickAt(e.clientX, e.clientY, { planes: false });
    const fi = hit?.kind === 'face' && host.regen?.mesh?.triFace ? host.regen.mesh.triFace[hit.tri] : -1;
    if (fi === c.r.fi && hit.point) {
      const uv = frameUV(c.r.frame, hit.point), a = c.d.angle * RAD, rel = [uv[0] - c.d.u, uv[1] - c.d.v], lx = rel[0] * Math.cos(a) + rel[1] * Math.sin(a), ly = -rel[0] * Math.sin(a) + rel[1] * Math.cos(a);
      if (Math.abs(lx) <= c.d.width / 2 && Math.abs(ly) <= c.d.height / 2) { kind = 'move'; which = { grab: [uv[0] - c.d.u, uv[1] - c.d.v] }; }
    }
  }
  if (!kind) return;
  G.press = { x: e.clientX, y: e.clientY, id: e.pointerId, kind, which };
  host.view.controls.enabled = false;
}

function begin(host, S, c) {
  const p = G.press;
  host.view.canvas.setPointerCapture?.(p.id);
  G.drag = { ...p, old: host.part.decals, id: c.d.id, snaps: [] };
  host.view.canvas.style.cursor = 'grabbing';
}

function move(e, host, S) {
  const c = sel(host, S);
  if (G.press && !G.drag && c) {
    if (Math.hypot(e.clientX - G.press.x, e.clientY - G.press.y) <= 4) return;
    begin(host, S, c);
  }
  if (!G.drag) return;
  e.stopImmediatePropagation();
  if (!c) return;
  const { d, r, build } = c, noSnap = e.altKey;
  let patch = null, snaps = [];
  if (G.drag.kind === 'move') {
    const hit = host.view.pickAt(e.clientX, e.clientY, { planes: false });
    const fi = hit?.kind === 'face' && build?.mesh?.triFace ? build.mesh.triFace[hit.tri] : -1, F = build?.faces?.[fi];
    if (!hit?.point || !F || typeof F.name !== 'string' || (F.type !== 'plane' && F.type !== 'cylinder')) return;
    const frame = fi === r.fi ? r.frame : DC.faceFrame(build, fi);
    if (!frame) return;
    const uv = frameUV(frame, hit.point), grab = fi === r.fi ? G.drag.which.grab : [0, 0];
    let u = uv[0] - grab[0], v = uv[1] - grab[1];
    if (!noSnap) { const tol = 8 / pxPerMm(host, frame, [u, v]), s = snapMove(d, [u, v], faceExtent(build, fi, frame), tol); u = s.u; v = s.v; snaps = s.hits; }
    patch = { u: +u.toFixed(4), v: +v.toFixed(4), ...(fi === r.fi ? {} : { faceRef: { name: F.name, ...(F.at ? { at: F.at.map((x) => +x.toFixed(6)) } : {}) } }) };
  } else if (G.drag.kind === 'corner') {
    const p = onFace(host, r.frame, e);
    if (!p) return;
    const k = cornerSize(G.drag.base || d, G.drag.which.sx, G.drag.which.sy, p, e.shiftKey);
    patch = k;
  } else if (G.drag.kind === 'knob') {
    const p = onFace(host, r.frame, e);
    if (!p) return;
    let ang = angleAt(d, p);
    if (!noSnap) { const s = snapAngle(ang); ang = s.angle; if (s.hit) snaps = ['angle:right']; }
    patch = { angle: +ang.toFixed(3) };
  }
  if (!patch) return;
  if (G.drag.kind === 'corner' && !G.drag.base) G.drag.base = { ...d };
  const b = DC.updateDecal(G.drag.old, d.id, patch);
  if (!b) return;
  G.drag.now = b; G.drag.snaps = snaps; G.drag.patch = patch;
  host.part.decals = b;   // live: the undo step is made when the drag ends
  const nd = b.items.find((x) => x.id === d.id);
  liveInputs(host, nd);
  if (!G.tick) G.tick = requestAnimationFrame(() => { G.tick = 0; DU_overlay(host); });
}

let DU_overlay = () => {};
export function setRedraw(fn) { DU_overlay = fn; }

function up(e, host, S) {
  const press = G.press, drag = G.drag;
  G.press = null;
  if (press) host.view.controls.enabled = true;
  if (!drag) return;
  e.stopImmediatePropagation();
  G.drag = null;
  host.view.canvas.style.cursor = '';
  const swallow = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
  host.view.canvas.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => host.view.canvas.removeEventListener('click', swallow, { capture: true }), 400);
  const label = t(drag.kind === 'move' ? 'pcdecal.undo.drag' : drag.kind === 'corner' ? 'pcdecal.undo.size' : 'pcdecal.undo.turn');
  host.part.decals = drag.old;
  if (drag.now) host.commit(label, () => { host.part.decals = drag.now; }, { rebuild: false });
  host.renderPanel();
  host.status(t('pcdecal.drag.done'));
}
function cancel(host) {
  if (!G.drag && !G.press) return;
  const drag = G.drag; G.drag = null; G.press = null;
  host.view.controls.enabled = true; host.view.canvas.style.cursor = '';
  if (drag) { host.part.decals = drag.old; host.renderPanel(); host.status(t('pcdecal.drag.cancelled')); }
}
