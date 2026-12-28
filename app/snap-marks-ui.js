/* SPDX-License-Identifier: Apache-2.0 */
/**
 * snap-marks-ui.js — 0.16 MW.1327: Move body's snap marks in the view (dots, the one near the pointer grown and named), the
 * body drawn following the pointer while To is picked, and dragging a mark of a moved body onto another body. What a mark is
 * and what a drag writes is snap-marks.js; bodies-ui.js owns the step and its pick slots.
 * 0.16 MW.1498: a moved body pressed anywhere else and dragged moves freely in the plane through the grab point that faces the view; over
 * another body's mark it snaps as a mark drag does; let go elsewhere it stays. The wheel steps the distance from where the drag started.
 */
import * as THREE from 'three';
import * as V from './vec.js';
import * as BD from './bodies.js';
import { edgeRef, faceRef, refForName } from './brep.js';
import { MANY_EDGES, marksOf, bodyMark, markPoint, edgesOfFace, circleOf, refOfMark, slideAfter, dragFields } from './snap-marks.js';
import { t } from './i18n.js';
import { dragStep, heading, roundStep, takeNotch } from './drag-wheel.js';   // 0.16 MW.1498

const DOTS = 'movebody-snap', GHOST = 'movebody-snap-preview';
const REACH = { mouse: 12, touch: 24 }, NEAR = 90, DRAG_FROM = 5;   // px

let disc = null;
function discTexture() {
  if (disc) return disc;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 2 * Math.PI); g.fill();
  disc = new THREE.CanvasTexture(c);
  return disc;
}

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const forward = (M, p) => [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k]);
const turn = (M, d) => [0, 1, 2].map((k) => M[k] * d[0] + M[4 + k] * d[1] + M[8 + k] * d[2]);
/** a · b⁻¹ for two rigid column-major 4×4. */
function after(a, b) {
  const inv = [b[0], b[4], b[8], 0, b[1], b[5], b[9], 0, b[2], b[6], b[10], 0, 0, 0, 0, 1];
  for (let k = 0; k < 3; k++) inv[12 + k] = -(b[4 * k] * b[12] + b[4 * k + 1] * b[13] + b[4 * k + 2] * b[14]);
  const out = [...IDENT];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[4 * c + r] = a[r] * inv[4 * c] + a[4 + r] * inv[4 * c + 1] + a[8 + r] * inv[4 * c + 2] + a[12 + r] * inv[4 * c + 3];
  return out;
}

/** The marks' name for the tip and the step's words. */
export const markWords = (mark, round) => (mark === 'center' ? t(round === undefined ? 'ui.bodies.mark.circle' : round ? 'ui.bodies.mark.rim' : 'ui.bodies.mark.arc') : t('ui.bodies.mark.' + mark));

/**
 * host: { el, status, view(), regen(), slot(), fail(m), moveOf(f), bodiesBefore(f), word(id), setFeature(f, label, fn), feature(id), alive(f) }
 */
export function installSnapMarks(host) {
  let cur = null;   // { fid, regen, from: [mark], to: [mark], many, near, hover, ev }
  let drag = null;   // { m, x, y, on, plan }
  let tip = null, bound = null;
  let freeId = null, free = null;   // MW.1498: freeId: the Move body whose bodies can be dragged now; free: the drag under way

  const canvas = () => host.view()?.canvas;
  const toScreen = (p) => {
    const v = host.view(), r = v.canvas.getBoundingClientRect(), s = new THREE.Vector3(p[0], p[1], p[2]).project(v.camera);
    return [r.left + (s.x + 1) / 2 * r.width, r.top + (1 - s.y) / 2 * r.height, s.z];
  };
  const viewDir = () => host.view().camera.getWorldDirection(new THREE.Vector3()).toArray();

  /** One body's face and edge rows of the built part. */
  function tableOf(id) {
    const rg = host.regen(), faces = (rg.faces || []).filter((_, i) => rg.faceBody[i] === id);
    const names = new Set(faces.map((f) => f.name));
    return { faces, edges: (rg.edges || []).filter((e) => e.faces.every((n) => names.has(n))) };
  }
  function marksOfBody(id) {
    const tb = tableOf(id);
    return marksOf(tb.faces, tb.edges).map((m) => Object.assign(m, { body: id }));
  }
  const boxOf = (ids) => {
    const bs = ids.map((id) => host.regen().bodies.find((b) => b.id === id)?.bbox).filter(Boolean);
    return bs.length === ids.length && bs.length ? bs : null;
  };
  /** The page's answers for finding a saved mark in the part on screen. */
  function pageRefs() {
    const rg = host.regen();
    const near = (list, at, of) => (at ? [...list].sort((a, b) => V.len(V.sub(of(a), at)) - V.len(V.sub(of(b), at))) : list)[0] || null;
    return {
      face: (r) => near((rg.faces || []).filter((x) => x.name === r.name), r.at, (x) => x.at),
      edge: (r) => { const key = [...r.faces].sort().join('|'); return near((rg.edges || []).filter((x) => [...x.faces].sort().join('|') === key), r.at, (x) => x.at || x.a); },
      edgesOfFace: (f) => edgesOfFace(f, rg.edges || []),
      box: (ids) => { const bs = boxOf(ids); return bs ? { min: [0, 1, 2].map((k) => Math.min(...bs.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...bs.map((b) => b.max[k]))) } : null; },
    };
  }

  /** How far the step has already moved body `id` (none: identity; a copy leaves the original where it was). */
  const movedBy = (f, id) => (!f.copy && host.moveOf(f)?.bodies?.[id]) || IDENT;
  const backFor = (M) => ({ back: (p) => BD.unmove(M, p), backDir: (d) => V.sub(BD.unmove(M, d), BD.unmove(M, [0, 0, 0])) });
  /** A mark as the step saves it (in the places the bodies have before this step). */
  function refFor(f, m) {
    const M = m.bodies ? movedBy(f, m.bodies[0]) : movedBy(f, m.body);
    return refOfMark(m, { edgeRef, faceRef, ...backFor(M) });
  }

  // ---------------------------------------------------------------- showing
  function gather(f) {
    const ids = host.bodiesBefore(f), moved = f.bodies.filter((id) => ids.includes(id) && boxOf([id]));
    const from = moved.flatMap(marksOfBody), others = ids.filter((id) => !moved.includes(id) && boxOf([id])).flatMap(marksOfBody);
    const mid = moved.length ? bodyMark(boxOf(moved), moved) : null;
    if (mid) from.push(mid);
    return { from, others, to: [...from, ...others] };
  }
  const tooMany = () => (host.regen().edges?.length || 0) > MANY_EDGES;
  /** Which marks are up now: To while To is picked, the moved bodies' otherwise (From, and dragging). */
  const listNow = () => (!cur ? [] : drag?.on ? cur.others : host.slot()?.key === 'to' ? cur.to : cur.from);
  function drawn() {
    const list = listNow();
    if (!cur.many) return list;
    const d = viewDir(), at = cur.ev;
    return list.filter((m) => m === cur.hover || (m.normals.length ? m.normals.some((n) => V.dot(n, d) < -1e-6) : true)
      || (at && (() => { const s = toScreen(m.p); return Math.hypot(s[0] - at.clientX, s[1] - at.clientY) < NEAR; })()));
  }
  function dots(points, color, size, order) {
    const geo = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const m = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, map: discTexture(), alphaTest: 0.5, depthTest: false, transparent: true }));
    m.renderOrder = order;
    return m;
  }
  function draw() {
    const v = host.view();
    const list = drawn();
    if (!list.length) { v.setOverlay(DOTS, null); return; }
    const group = new THREE.Group(), pr = window.devicePixelRatio || 1;
    const rest = list.filter((m) => m !== cur.hover).map((m) => m.p);
    if (rest.length) group.add(dots(rest, v.colors.bg, 10 * pr, 23), dots(rest, v.colors.ink, 6 * pr, 24));
    if (cur.hover) group.add(dots([cur.hover.p], v.colors.bg, 19 * pr, 25), dots([cur.hover.p], v.colors.sk, 14 * pr, 26));
    group.userData.marks = list.map((m) => ({ p: m.p, mark: m.mark, body: m.body || null }));
    v.setOverlay(DOTS, group);
  }
  function showTip(m, e) {
    if (!m) { if (tip) tip.hidden = true; return; }
    const stage = canvas().parentElement;
    if (!tip || !tip.isConnected) { tip = host.el('div', { className: 'pc-hovername', 'aria-hidden': 'true', dataset: { snapTip: '' } }); stage.append(tip); }
    tip.textContent = markWords(m.mark, m.round);
    tip.hidden = false;
    const box = stage.getBoundingClientRect(), x = e.clientX - box.left + 14, y = e.clientY - box.top - 26;
    tip.style.left = Math.max(0, Math.min(x, box.width - tip.offsetWidth - 4)) + 'px';
    tip.style.top = Math.max(0, Math.min(y, box.height - tip.offsetHeight - 4)) + 'px';
  }
  /** The mark of `list` under the pointer: the nearest on screen; of two in one place, the one nearer the eye. */
  function under(list, e) {
    const reach = e.pointerType === 'touch' ? REACH.touch : REACH.mouse;
    const hits = list.map((m) => { const s = toScreen(m.p); return { m, d: Math.hypot(s[0] - e.clientX, s[1] - e.clientY), z: s[2] }; }).filter((h) => h.d <= reach && h.z > -1 && h.z < 1);
    if (!hits.length) return null;
    const best = Math.min(...hits.map((h) => h.d));
    return hits.filter((h) => h.d <= best + 3).sort((a, b) => a.z - b.z)[0].m;
  }

  // ---------------------------------------------------------------- the body drawn at a new place
  function ghost(ids, M) {
    const v = host.view();
    if (!M) { v.setOverlay(GHOST, null); return; }
    const key = ids.join('|');
    let g = v.overlays.get(GHOST);
    if (!g || g.userData.key !== key || g.userData.data !== v.data) {
      const data = v.data, rg = host.regen(), P = data.positions, I = data.indices, TF = data.triFace, set = new Set(ids), pts = [], seg = [];
      for (let k = 0; TF && k < TF.length; k++) {
        if (!set.has(rg.faceBody[TF[k]])) continue;
        for (let j = 0; j < 3; j++) { const i = I[3 * k + j] * 3; pts.push(P[i], P[i + 1], P[i + 2]); }
      }
      const names = new Set((rg.faces || []).filter((_, i) => set.has(rg.faceBody[i])).map((f) => f.name));
      if (data.edgeSegs && data.segEdge) for (let s = 0; s < data.segEdge.length; s++) if (rg.edges[data.segEdge[s]]?.faces.every((n) => names.has(n))) for (let j = 0; j < 6; j++) seg.push(data.edgeSegs[6 * s + j]);
      g = new THREE.Group();
      const mesh = new THREE.BufferGeometry();
      mesh.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.add(new THREE.Mesh(mesh, new THREE.MeshBasicMaterial({ color: v.colors.sk, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })));
      const lines = new THREE.BufferGeometry();
      lines.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
      const drawnLines = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: v.colors.sk, depthTest: false }));
      drawnLines.renderOrder = 21;
      g.add(drawnLines);
      g.matrixAutoUpdate = false;
      g.userData = { key, data };
      v.setOverlay(GHOST, g);
    }
    g.matrix.fromArray(M);
    g.userData.matrix = [...M];
    g.matrixWorldNeedsUpdate = true;
    v.render();
  }

  // ---------------------------------------------------------------- following the pointer while To is picked
  /** Where the From point is now, on screen geometry. */
  function fromNow(f) {
    const r = f.from, id = f.bodies[0], M = movedBy(f, id);
    if (!r) return null;
    if (r.kind === 'fixed') return forward(M, r.p);
    if (r.kind === 'mark') { const at = markPoint(r, pageRefs()); return at.lost ? forward(M, at.p) : at.p; }
    if (r.kind === 'vertex') { const e = pageRefs().edge(r.edge); return e ? (V.len(V.sub(e.a, r.p)) <= V.len(V.sub(e.b, r.p)) ? e.a : e.b) : null; }
    return host.regen().refGeom?.get(r.feature)?.p || null;
  }
  function hitAt(e, not) {
    const v = host.view(), rg = host.regen();
    const hits = v.pickHits(e.clientX, e.clientY, { planes: false, all: true });
    return hits.map((h) => h.hit).find((h) => {
      let id = null;
      if (h.kind === 'face') id = rg.faceBody?.[h.face];
      else if (h.kind === 'edge') { const n = rg.edges?.[h.edge]?.faces?.[0]; id = rg.faceBody?.[(rg.faces || []).findIndex((x) => x.name === n)]; }
      return id && !not.includes(id);
    }) || null;
  }
  function follow(f, e) {
    const from = fromNow(f);
    if (!from) { ghost([], null); return; }
    let to = cur.hover?.p || hitAt(e, f.bodies)?.point || null;
    if (!to) {   // the plane through From that faces the viewer
      const ray = host.view().ray(e.clientX, e.clientY).ray, d = viewDir(), o = ray.origin.toArray(), dir = ray.direction.toArray();
      const down = V.dot(dir, d);
      to = Math.abs(down) > 1e-9 ? V.add(o, V.mul(dir, V.dot(V.sub(from, o), d) / down)) : from;
    }
    ghost(f.bodies, V.translation(V.sub(to, from)));
  }

  // ---------------------------------------------------------------- dragging a mark onto another body
  /** What letting go here would write: { fields, M (from where the bodies are drawn now), words } or null. */
  function planAt(f, m, e) {
    const rg = host.regen(), target = under(cur.others, e);
    cur.hover = target;
    const M0 = movedBy(f, m.body || m.bodies[0]), fromRef = refFor(f, m), p0 = fromRef.p;
    let drop = null;
    const saved = (mk) => refOfMark(mk, { edgeRef, faceRef });
    const onRound = (kind, rec, ref) => ({ on: 'axis', ...(kind === 'face' ? { face: rec } : { edge: rec }), ref });
    if (target) {
      if ((target.mark === 'face' || (target.faceAt && m.faceAt && target.mark === 'center')) && !(m.round && target.round)) drop = { on: 'face', face: target.faceAt, ref: saved(target) };
      else if (target.mark === 'center') drop = onRound('edge', target.edge, saved(target));
      else if (target.mark === 'mid') drop = { on: 'edge', edge: target.edge, ref: saved(target) };
      else drop = { on: 'point', ref: saved(target) };
    } else {
      const h = hitAt(e, f.bodies);
      if (h?.kind === 'face') {
        const fc = rg.faces[h.face], at = h.point;
        if (fc?.type === 'plane' && fc.n) drop = { on: 'face', face: fc, ref: { kind: 'mark', mark: 'onface', face: faceRef(fc), p: at } };
        else if (fc?.axis) drop = onRound('face', fc, { kind: 'mark', mark: 'onaxis', face: faceRef(fc), p: p0 });
      } else if (h?.kind === 'edge') {
        const ed = rg.edges[h.edge], at = h.point;
        if (ed?.type === 'line') drop = { on: 'edge', edge: ed, ref: { kind: 'mark', mark: 'onedge', edge: edgeRef(ed), p: at } };
        else if (ed?.type === 'circle') {
          const c = circleOf(ed);
          if (c) drop = onRound('edge', ed, m.round ? { kind: 'mark', mark: 'center', edge: edgeRef(ed), p: c.c } : { kind: 'mark', mark: 'onaxis', edge: edgeRef(ed), p: p0 });
        }
      }
    }
    if (!drop) return null;
    const fields = dragFields({ from: m, fromRef, fromFace: m.faceAt ? { ...m.faceAt, at: BD.unmove(M0, m.faceAt.at) } : null, fromEdge: m.edge ? { ...m.edge, at: BD.unmove(M0, m.edge.at) } : null, drop, faceRef, edgeRef, planeRef: (fc) => refForName(fc.name) });
    let M;
    try { M = matrixOf(f, m, M0, fields, drop, p0); } catch { return null; }
    return { fields, M: after(M, M0), words: target ? markWords(target.mark, target.round) : t('ui.bodies.mark.' + (drop.on === 'axis' ? 'onaxis' : drop.on === 'edge' ? 'onedge' : 'onface')) };
  }
  /** The matrix the fields will build, from the bodies' places before this step (for the preview; the kernel builds the real one). */
  function matrixOf(f, m, M0, fields, drop, p0) {
    const b = backFor(M0), toP = markPoint(fields.to, pageRefs()).p;
    if (fields.mode === 'points') return V.translation(V.sub(toP, p0));
    const fail = (w) => { throw new Error(w); };
    if (fields.align === 'line') {
      const e = m.edge, c = circleOf(e);
      const a = c ? { o: b.back(c.c), d: V.norm(b.backDir(c.n)) } : { o: b.back(V.mul(V.add(e.a, e.b), 0.5)), d: V.norm(b.backDir(V.sub(e.b, e.a))) };
      const tc = drop.edge ? circleOf(drop.edge) : null;
      const to = drop.face ? { o: drop.face.axis.o, d: V.norm(drop.face.axis.d) } : tc ? { o: tc.c, d: tc.n } : { o: V.mul(V.add(drop.edge.a, drop.edge.b), 0.5), d: V.norm(V.sub(drop.edge.b, drop.edge.a)) };
      if (!a.d || !to.d) fail('axis');
      const bs = boxOf(f.bodies), mid = bs ? b.back(bodyMark(bs, f.bodies).p) : null;
      const M = BD.lineMatrix(a, to, false, mid);
      return fields.slide ? slideAfter(M, p0, toP, { d: to.d }) : M;
    }
    const from = { o: p0, center: p0, n: b.backDir(m.faceAt.n) };
    const M = BD.faceMatrix(from, { o: drop.face.at, n: drop.face.n }, false, 0);
    return slideAfter(M, p0, toP, { n: drop.face.n });
  }

  // ---------------------------------------------------------------- the pointer
  function live() {
    if (!cur) return null;
    const f = host.feature(cur.fid);
    if (!f || !host.alive(f) || cur.regen !== host.regen()) { clear(); return null; }
    return f;
  }
  function move(e) {
    const f = live();
    if (!f || drag) return;
    cur.ev = { clientX: e.clientX, clientY: e.clientY };
    const hover = e.buttons ? null : under(listNow(), e);
    const changed = hover !== cur.hover;
    cur.hover = hover;
    if (changed || cur.many) draw();
    showTip(hover, e);
    const slot = host.slot();
    if (slot?.key === 'to' && slot.id === f.id && f.mode === 'points' && !e.buttons) follow(f, e);
  }
  function down(e) {
    if (e.button !== 0 || e.target !== canvas() || e.shiftKey || e.ctrlKey || e.metaKey || host.slot() || drag || free) return;
    const f = live();
    const m = f ? under(cur.from, e) : null;
    if (!m) { freeDown(e); return; }
    e.preventDefault(); e.stopPropagation();   // the view neither turns nor picks: this press is on a mark
    drag = { m, f, x: e.clientX, y: e.clientY, on: false, plan: null, id: e.pointerId };
    window.addEventListener('pointermove', dragMove, true);
    window.addEventListener('pointerup', dragUp, true);
    window.addEventListener('pointercancel', endDrag, true);
    window.addEventListener('keydown', dragKey, true);
  }
  function dragMove(e) {
    if (!drag || !cur) return;
    if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_FROM) return; drag.on = true; }
    e.preventDefault(); e.stopPropagation();
    cur.ev = { clientX: e.clientX, clientY: e.clientY };
    drag.plan = planAt(drag.f, drag.m, e);
    draw();
    showTip(cur.hover, e);
    ghost(drag.f.bodies, drag.plan?.M || null);
    host.status(drag.plan ? t('ui.bodies.mark.drop', { mark: markWords(drag.m.mark, drag.m.round), target: drag.plan.words }) : t('ui.bodies.mark.drag', { mark: markWords(drag.m.mark, drag.m.round) }), true);
  }
  function endDrag() {
    if (!drag) return;
    window.removeEventListener('pointermove', dragMove, true);
    window.removeEventListener('pointerup', dragUp, true);
    window.removeEventListener('pointercancel', endDrag, true);
    window.removeEventListener('keydown', dragKey, true);
    drag = null;
    if (cur) { cur.hover = null; ghost([], null); showTip(null); draw(); }
  }
  function dragKey(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    endDrag();
    host.status(t('ui.bodies.cancelled'));
  }
  function dragUp(e) {
    if (!drag) return;
    const { f, on, plan } = drag;
    if (on) { e.preventDefault(); e.stopPropagation(); }
    endDrag();
    if (!on) return;
    if (!plan) { host.status(t('ui.bodies.mark.no_drop')); return; }
    setPlan(f, plan);
  }
  // ---------------------------------------------------------------- MW.1498: a moved body dragged freely
  /** The ids on screen of the bodies the step moves (a copy's own, not the originals). */
  function freeBody(f, e) {
    const rg = host.regen(), ids = f.bodies.map((id) => (f.copy ? `${id}@${f.id}#1` : id));
    const h = host.view().pickHits(e.clientX, e.clientY, { planes: false, all: false }).map((x) => x.hit).find((x) => x.kind === 'face' || x.kind === 'edge');
    if (!h) return null;
    const face = h.kind === 'face' ? h.face : (rg.faces || []).findIndex((x) => x.name === rg.edges?.[h.edge]?.faces?.[0]);
    return ids.includes(rg.faceBody?.[face]) && (h.worldPoint || h.point) ? { ids, at: [...(h.worldPoint || h.point)] } : null;
  }
  function freeDown(e) {
    const f = freeId ? host.feature(freeId) : null;
    if (!f || !host.alive(f) || host.ringHover?.()) return;
    const b = freeBody(f, e);
    if (!b) return;
    e.preventDefault(); e.stopPropagation();   // the view does not turn: this press is on a body being moved
    // the From mark a snap would use: the moved bodies' mark nearest the place that was grabbed
    const far = (m) => V.len(V.sub(m.p, b.at));
    const mark = cur && !f.copy ? cur.from.filter((m) => m.mark !== 'body').sort((a, c) => far(a) - far(c))[0] || null : null;
    free = { fid: f.id, f, regen: host.regen(), ids: b.ids, at: b.at, mark, x: e.clientX, y: e.clientY, last: [e.clientX, e.clientY], on: false, d: [0, 0, 0], held: null, wheel: { acc: 0 }, plan: null };
    window.addEventListener('pointermove', freeMove, true);
    window.addEventListener('pointerup', freeUp, true);
    window.addEventListener('pointercancel', endFree, true);
    window.addEventListener('keydown', freeKey, true);
    window.addEventListener('wheel', freeWheel, { capture: true, passive: false });
  }
  /** The pointer on the plane through the grab point that faces the view, from that point. */
  function across(e) {
    const ray = host.view().ray(e.clientX, e.clientY).ray, n = viewDir(), o = ray.origin.toArray(), dir = ray.direction.toArray();
    const k = V.dot(dir, n);
    return Math.abs(k) < 1e-9 ? null : V.sub(V.add(o, V.mul(dir, V.dot(V.sub(free.at, o), n) / k)), free.at);
  }
  const num = (v) => Number(v.toFixed(3));
  function freeShow() {
    if (free.plan) ghost(free.ids, free.plan.M); else ghost(free.ids, V.translation(free.d));
    host.status(free.plan ? t('ui.bodies.mark.drop', { mark: markWords(free.mark.mark, free.mark.round), target: free.plan.words })
      : t('ui.bodies.free.live', { x: num(free.d[0]), y: num(free.d[1]), z: num(free.d[2]) }), true);
  }
  function freeMove(e) {
    if (!free) return;
    if (!free.on) { if (Math.hypot(e.clientX - free.x, e.clientY - free.y) < DRAG_FROM) return; free.on = true; }
    e.preventDefault(); e.stopPropagation();
    free.last = [e.clientX, e.clientY];
    if (free.held && Math.hypot(e.clientX - free.held[0], e.clientY - free.held[1]) <= 4) return;   // the body stays where the wheel put it
    free.held = null;
    const d = across(e);
    if (!d) return;
    free.d = d;
    // over another body's snap mark it snaps as a mark drag does
    free.plan = null;
    if (cur && free.mark) {
      cur.ev = { clientX: e.clientX, clientY: e.clientY };
      if (under(cur.others, e)) free.plan = planAt(free.f, free.mark, e); else cur.hover = null;
      const v = host.view(), rest = cur.others;
      if (rest.length) { const g = new THREE.Group(), pr = window.devicePixelRatio || 1, list = rest.map((m) => m.p); g.add(dots(list, v.colors.bg, 10 * pr, 23), dots(list, v.colors.ink, 6 * pr, 24)); if (cur.hover) g.add(dots([cur.hover.p], v.colors.sk, 14 * pr, 26)); g.userData.marks = rest.map((m) => ({ p: m.p, mark: m.mark, body: m.body || null })); v.setOverlay(DOTS, g); }
      showTip(cur.hover, e);
    }
    freeShow();
  }
  function freeWheel(e) {
    if (!free) return;
    const n = takeNotch(free.wheel, e);
    if (!n) return;
    free.on = true;
    const len = V.len(free.d), box = boxOf(free.ids);
    const size = box ? Math.max(...[0, 1, 2].map((k) => Math.max(Math.abs(box[0].max[k]), Math.abs(box[0].min[k])))) : len;
    const step = dragStep({ kind: 'length', size: Math.max(size, len), shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey });
    const dir = heading([0, 0, 0], free.d, 1e-9), to = roundStep(len, n, step, len > 1e-9 ? 0 : -1e9);
    free.d = dir.map((v) => Number((v * to).toFixed(6)));
    free.plan = null;
    free.held = [...free.last];
    if (cur) { cur.hover = null; showTip(null); }
    freeShow();
  }
  function endFree() {
    if (!free) return;
    window.removeEventListener('pointermove', freeMove, true);
    window.removeEventListener('pointerup', freeUp, true);
    window.removeEventListener('pointercancel', endFree, true);
    window.removeEventListener('keydown', freeKey, true);
    window.removeEventListener('wheel', freeWheel, { capture: true });
    free = null;
    if (cur) { cur.hover = null; showTip(null); draw(); }
    host.view()?.setOverlay(GHOST, null);
    host.view()?.render();
  }
  function freeKey(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    endFree();
    host.status(t('ui.bodies.cancelled'));
  }
  function freeUp(e) {
    if (!free) return;
    const { f, on, d, plan } = free;
    e.preventDefault(); e.stopPropagation();
    endFree();
    if (!on) { const v = host.view(); v.onPick?.(v.pickAt(e.clientX, e.clientY), e); return; }   // a click, not a drag: as before
    if (plan) { setPlan(f, plan); return; }
    if (V.len(d) < 1e-6) return;
    const r = (v) => Number(v.toFixed(6));
    host.setFeature(f, t('ui.bodies.free.undo'), (g) => {
      // a step that says nothing yet (no points or planes picked) becomes a plain distance
      const unset = (g.mode === 'points' && (!g.from || !g.to)) || (g.mode === 'align' && !g.lines && (g.planes || []).length < 2);
      if (unset) g.mode = 'translate';
      if (g.mode === 'translate') { g.dx = r((g.dx || 0) + d[0]); g.dy = r((g.dy || 0) + d[1]); g.dz = r((g.dz || 0) + d[2]); delete g.offset; }
      else { const o = g.offset || [0, 0, 0], next = [0, 1, 2].map((k) => r(o[k] + d[k])); if (next.some((v) => v)) g.offset = next; else delete g.offset; }
    });
    host.status(t('ui.bodies.free.done', { name: f.name, x: num(d[0]), y: num(d[1]), z: num(d[2]) }));
  }
  function setPlan(f, plan) {
    host.setFeature(f, t('ui.bodies.mark.undo'), (g) => {
      for (const [k, v] of Object.entries(plan.fields)) { if (v === null || (k === 'slide' && !v) || (k === 'gap' && !v)) delete g[k]; else g[k] = v; }
      delete g.byPoints;
      delete g.offset;   // MW.1498: a mate replaces a free move
    });
    host.status(t('ui.bodies.mark.done', { name: f.name, target: plan.words }));
  }

  function bind() {
    const stage = canvas()?.parentElement;
    if (!stage || bound === stage) return;
    bound = stage;
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerdown', down, true);
    stage.addEventListener('pointerleave', () => { if (cur && !drag) { showTip(null); if (cur.hover) { cur.hover = null; draw(); } } });
  }

  // ---------------------------------------------------------------- what bodies-ui.js calls
  /** Put the marks up for Move body `f` (its panel was just drawn). → whether only part of them is drawn. */
  function show(f) {
    const rg = host.regen(), v = host.view();
    if (!v?.setOverlay || !rg?.faces || !rg.faceBody || !rg.bodies) { clear(); return false; }
    bind();
    if (free && (free.fid !== f.id || free.regen !== rg)) endFree();
    freeId = !host.slot() && f.mode !== 'space' ? f.id : null;   // MW.1498
    const slot = host.slot(), picking = slot?.id === f.id && (slot.key === 'from' || slot.key === 'to');
    const drags = !slot && (f.mode === 'points' || f.mode === 'align' || f.mode === 'translate');
    if (!picking && !drags) { const keep = freeId; clear(); freeId = keep; return false; }
    if (!cur || cur.fid !== f.id || cur.regen !== rg || cur.key !== f.bodies.join('|') + slot?.key) {
      endDrag();
      cur = { fid: f.id, regen: rg, key: f.bodies.join('|') + slot?.key, ...gather(f), many: tooMany(), hover: null, ev: cur?.ev || null };
    }
    draw();
    if (slot?.key !== 'to') ghost([], null);
    return cur.many;
  }
  function clear() {
    if (drag) endDrag();
    if (free) endFree();
    freeId = null;
    cur = null;
    const v = host.view();
    if (v?.overlays?.has(DOTS)) v.setOverlay(DOTS, null);
    if (v?.overlays?.has(GHOST)) v.setOverlay(GHOST, null);
    if (tip) tip.hidden = true;
  }
  /** A click while From or To is picked: the mark under it as the step saves it, or null. */
  function hit(f, ev) {
    if (!cur || cur.fid !== f.id || !ev) return null;
    const m = under(listNow(), ev);
    return m ? refFor(f, m) : null;
  }

  return { show, clear, hit, refFor, fromNow, get dragging() { return !!drag?.on || !!free?.on; } };
}
