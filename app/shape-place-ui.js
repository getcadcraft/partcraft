/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-place-ui.js — 0.14 MW.268: a ready shape that waits to be placed. Chosen with no face picked on a part that has a solid,
 * the shape's outline follows the pointer; the flat face under it is tinted and dotted at its corners, edge middles, arc middles,
 * circle centers and center (shape-marks.js). A click on a dot places it there, elsewhere on a flat face at the clicked point,
 * off the part on the top plane. Enter: the origin of the top plane. Alt: no dots. Esc: leave. One code path for all nine kinds:
 * the click calls newFeature('shape', …) with the plane and point filled in, so nothing new is stored in the file.
 *
 * mountShapePlace(ctx) → { active, start(props) → bool, stop(), hover(h, e), pick(h, e) }
 */
import { THREE } from './view3d.js';
import * as V from './vec.js';
import { refForName } from './brep.js';
import { faceRefAt, planeFrame } from './kernel.js';
import { SHAPE_DEFAULTS } from './shape.js';
import { faceRecordAt, faceMarks, nearestMark, shapeOutline } from './shape-marks.js';
import { t } from './i18n.js';

const OVERLAY = 'shape-place';
const TOP = { kind: 'base', name: 'top' };
/** Screen pixels a click may miss a dot by. */
const REACH = { mouse: 12, touch: 22 };

let disc = null;
function discTexture() {
  if (disc) return disc;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 2 * Math.PI); g.fill();
  disc = new THREE.CanvasTexture(c);
  return disc;
}

export function mountShapePlace(ctx) {
  const { ST, ui, status, renderAll, showMarks, named, isFlatFace, focusStage, DESIGN } = ctx;
  let job = null;   // { props, name, part, features, tools, regen, faces: Map, last, ev, timer, shown }

  const toolsOn = () => [!!ST.measure?.active, !!ST.section?.active, !!ST.draft?.active, !!ST.compare?.active, !!ST.notes?.cmdActive].join();
  /** Something else was started, or the part changed under the waiting shape. */
  const valid = () => ST.part === job.part && ST.part.features.length === job.features && ST.mode === 'model' && ST.ws === DESIGN
    && !ST.sel && !ST.pick && !ST.multi.length && !ST.pendingSketch && toolsOn() === job.tools;

  const toClient = (p) => {
    const v = ST.view, r = v.canvas.getBoundingClientRect(), s = new THREE.Vector3(p[0], p[1], p[2]).project(v.camera);
    return [r.left + (s.x + 1) / 2 * r.width, r.top + (1 - s.y) / 2 * r.height];
  };

  /** What is known of the face a hit is on: its plane, triangles and dots. Kept until the part is rebuilt. */
  function faceOf(hit) {
    if (job.regen !== ST.regen) { job.regen = ST.regen; job.faces.clear(); job.last = null; }
    const fi = named() && hit.face !== undefined && hit.face >= 0 ? hit.face : null;
    const key = fi !== null ? 'f' + fi : 'g' + hit.group;
    let got = job.faces.get(key);
    if (got) return got;
    const rec = fi !== null ? ST.regen.faces[fi] : null;
    const flat = rec ? rec.type === 'plane' : isFlatFace(hit);
    let tris = hit.tris;
    const triFace = ST.view.data?.triFace;
    if (rec && triFace) { tris = []; for (let i = 0; i < triFace.length; i++) if (triFace[i] === fi) tris.push(i); }
    got = { rec, flat, tris, n: rec?.n || hit.normal, marks: flat && rec ? faceMarks(faceRecordAt(ST.regen, fi)) : [] };
    job.faces.set(key, got);
    return got;
  }

  function faceHit(x, y) {
    const v = ST.view, filter = v.selFilter;
    v.selFilter = null;   // placing needs faces whatever the selection filter says
    try { return v.pickHits(x, y, { planes: false, edges: false }).find((k) => k.hit.kind === 'face')?.hit || null; }
    finally { v.selFilter = filter; }
  }

  /** The stored form of a spot on a face: the plane reference a click gives today, and the point in that plane's axes. */
  function onFace(face, hit, point, exact) {
    const rec = face.rec, n = face.n;
    const fixed = () => ({ kind: 'fixed', o: point.map((x) => +x.toFixed(9)), n: n.map((x) => +x.toFixed(12)) });
    let ref = rec ? (rec.name ? refForName(rec.name) : fixed()) : hit?.feature ? faceRefAt(ST.regen, hit.feature, hit.normal, hit.point) : fixed();
    let fr = planeFrame(ref, ST.regen, ST.part);
    const tol = 1e-5 * Math.max(1, V.len(point));
    if (!fr || V.dot(fr.n, n) < 1 - 1e-6 || Math.abs(V.dot(V.sub(point, fr.o), fr.n)) > tol) { ref = fixed(); fr = planeFrame(ref, ST.regen, ST.part); }
    return fr ? { plane: ref, frame: fr, at: V.toPlane(fr, point).map((x) => +x.toFixed(exact ? 6 : 3) || 0) } : null;
  }

  /** Where the shape would go with the pointer at (x, y): { spot, face, mark } | { curved } | { edgeOn }. */
  function resolve(e) {
    const x = e.clientX, y = e.clientY;
    const hit = faceHit(x, y);
    const cur = hit ? faceOf(hit) : null;
    if (!hit && job.regen !== ST.regen) { job.regen = ST.regen; job.faces.clear(); job.last = null; }
    if (!e.altKey) {
      const reach = e.pointerType === 'touch' ? REACH.touch : REACH.mouse;
      const dir = ST.view.camera.getWorldDirection(new THREE.Vector3()).toArray();
      const last = job.last && V.dot(job.last.n, dir) < 0 ? job.last : null;
      const here = cur?.flat ? nearestMark(cur.marks, [x, y], reach, toClient) : null;
      const held = last ? nearestMark(last.marks, [x, y], reach, toClient) : null;
      // a corner two faces share stays with the face the pointer came from
      const keep = held && (!here || cur.marks.some((m) => V.len(V.sub(m.p, held.p)) < 1e-6 * Math.max(1, V.len(held.p))));
      const face = keep ? last : here ? cur : null, mark = keep ? held : here;
      if (mark) { const spot = onFace(face, null, mark.p, true); if (spot) return { spot, face, mark }; }
    }
    if (cur && !cur.flat) return { curved: true };
    if (cur) { const spot = onFace(cur, hit, hit.point, false); return spot ? { spot, face: cur } : { curved: true }; }
    const fr = planeFrame(TOP, ST.regen, ST.part), ray = ST.view.ray(x, y).ray;
    const o = ray.origin.toArray(), d = ray.direction.toArray(), down = V.dot(d, fr.n);
    if (Math.abs(down) < 1e-3) return { edgeOn: true };
    const p = V.add(o, V.mul(d, V.dot(V.sub(fr.o, o), fr.n) / down));
    return { spot: { plane: { ...TOP }, frame: fr, at: V.toPlane(fr, p).map((v) => +v.toFixed(3) || 0) } };
  }

  function dots(points, color, size, order) {
    const geo = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const m = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, map: discTexture(), alphaTest: 0.5, depthTest: false, transparent: true }));
    m.renderOrder = order;
    return m;
  }

  function draw(res) {
    const v = ST.view, spot = res?.spot, face = res?.face;
    v.setHover(null);
    v.setHighlight(face ? { tris: face.tris } : null);
    job.tint = v.hl;
    job.shown = { marks: face && !job.ev?.altKey ? face.marks : [], mark: res?.mark || null, spot: spot ? { plane: spot.plane, at: spot.at } : null };
    if (!spot) { v.setOverlay(OVERLAY, null); return; }
    const group = new THREE.Group();
    const f = { ...SHAPE_DEFAULTS.shape(job.props.kind), ...job.props };
    const fr = spot.frame, O = V.toWorld(fr, spot.at[0], spot.at[1]);
    const world = ([a, b, w]) => V.add(O, V.add(V.mul(fr.x, a), V.add(V.mul(fr.y, b), V.mul(fr.n, w))));
    const seg = [];
    for (const line of shapeOutline(f)) for (let i = 1; i < line.length; i++) seg.push(new THREE.Vector3(...world(line[i - 1])), new THREE.Vector3(...world(line[i])));
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: v.colors.sk, depthTest: false }));
    lines.renderOrder = 22;
    group.add(lines);
    const marks = job.shown.marks.filter((m) => m !== res.mark).map((m) => m.p);
    if (marks.length) group.add(dots(marks, v.colors.bg, 11, 23), dots(marks, v.colors.ink, 7, 24));
    if (res.mark) group.add(dots([res.mark.p], v.colors.bg, 19, 25), dots([res.mark.p], v.colors.sk, 14, 26));
    v.setOverlay(OVERLAY, group);
  }

  function say(res) {
    const shape = job.name;
    job.said = !res ? t('shape.place.start', { shape }) : res.curved ? t('shape.place.curved') : res.edgeOn ? t('shape.place.edge_on')
      : res.mark ? t('shape.place.mark', { shape, mark: t('shape.mark.' + res.mark.kind) }) : t(res.face ? 'shape.place.face' : 'shape.place.top', { shape });
    status(job.said, true);
  }

  function hover(h, e) {
    if (!job) return;
    if (!valid()) { stop(); return; }
    if (!e) { job.ev = null; job.last = null; draw(null); say(null); return; }
    job.ev = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey, pointerType: e.pointerType };
    const res = resolve(job.ev);
    job.last = res.face || null;
    draw(res); say(res);
  }

  function place(spot) {
    const props = { ...job.props, plane: spot.plane, at: spot.at };
    stop();
    ctx.newFeature('shape', props);
    focusStage();
  }

  function pick(h, e) {
    if (!job) return;
    if (!valid()) { stop(); return; }
    const res = resolve(e);
    if (res.spot) { place(res.spot); return; }
    say(res);
  }

  function keys(e) {
    if (!job) return;
    const tag = e.target?.tagName;
    if (document.querySelector('dialog[open]') || ui.tools.querySelector('details[open]') || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'Alt') {   // dots off while held (and the browser's menu key stays out of it)
      e.preventDefault();
      if (job.ev) hover(null, { ...job.ev, altKey: e.type === 'keydown' });
      return;
    }
    if (e.type !== 'keydown') return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); status(t('shape.place.left')); return; }
    if (e.key === 'Enter' && (e.target === ui.gl || e.target === document.body)) { e.preventDefault(); e.stopImmediatePropagation(); place({ plane: { ...TOP }, at: [0, 0] }); }
  }

  function stop() {
    if (!job) return;
    clearInterval(job.timer);
    window.removeEventListener('keydown', keys, true);
    window.removeEventListener('keyup', keys, true);
    const { tint, said } = job;
    job = null;
    ST.view.setOverlay(OVERLAY, null);
    // only what is still ours: the tool that ended the waiting may have lit something or said something already
    if (tint && ST.view.hl === tint) ST.view.setHighlight(null);
    if (ui.status.textContent === said) status('');
  }

  function start(props) {
    stop();
    if (ST.ws !== DESIGN || ST.mode !== 'model' || !ST.view || !ST.regen?.mesh || ST.view.instances?.length) return false;
    ST.sel = null; ST.pick = null; ST.multi = []; ST.pendingSketch = false;
    showMarks(); ST.view.setHighlight(null); ST.view.setPlaneState(null, null);
    renderAll();
    job = { props: { ...props }, name: t('ui.tb.fmore.shape_' + props.kind), part: ST.part, features: ST.part.features.length, tools: toolsOn(), regen: ST.regen, faces: new Map(), last: null, ev: null, shown: null, tint: null, said: '' };
    job.timer = setInterval(() => { if (job && !valid()) stop(); }, 150);
    window.addEventListener('keydown', keys, true);
    window.addEventListener('keyup', keys, true);
    focusStage();
    say(null);
    return true;
  }

  return { start, stop, hover, pick, get active() { return !!job; }, get kind() { return job?.props.kind || null; }, get shown() { return job?.shown || null; } };
}
