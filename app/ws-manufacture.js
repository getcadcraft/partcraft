/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ws-manufacture.js — the Manufacture workspace (CAM, 2.5-axis milling and drilling). The study lives in
 * `part.studies.manufacture` (cam.js readStudy); toolpaths and the stock simulation run in a compute worker
 * (cam-worker.js); the posts (cam-post.js) run on the page. Panel tabs: Operations (list, editor, picking,
 * simulation, playback, post), Setup (stock, work origin, tool axis, machine), Tools (library, feeds/speeds).
 * Top level is DOM-free (Node imports it); the page is touched only in the hooks, through `host`.
 */
import { registerWorkspace } from './workspaces.js';
import { registerStudyReader } from './part.js';
import { readStudy, newStudy, newOp, OP_TYPES, OP_PARAMS, canTilt, AXES, ORIGINS, POSTS, POST_LIMITS, originLabel, machineModel, proposePins, pinTwin, pinProblem, pinDiaOf } from './cam.js';
import { KINEMATICS, orientFromVector, toolVector, isTilted, mulMV } from './cam-kin.js';
import { parsePost } from './cam-postdef.js';
import { t } from './i18n.js';
import { newTool, KINDS, MATERIALS, speeds, describeTool, validateTool, speedsSource, exportLibrary, readLibrary, mergeTools, savedLibrary, saveToLibrary, removeFromLibrary } from './cam-tools.js';
import { segments, segPoints } from './cam-paths.js';
import { openSimWindow, cleanPlace, STORE_KEY as SIMWIN_KEY } from './cam-simwin.js';   // 0.14 MW.602: the simulation in a window of its own
import { checkShare } from './cam-tabs.js';   // 0.14 MW.472: tabs placed by hand
import { post, postSides, toolpathCsv, toolpathJson, resolvePost } from './cam-post.js';
import { machineList, machineApply, machinePostCode } from './cam-machines.js';
import { newMachineDef, readMachineDef, EXAMPLES, exportMachines, readMachines, savedMachines, saveMachine, saveMachines, removeMachine, applyMachineDef, changedFromMachine, workOriginAt, MACHINE_KINDS } from './cam-machlib.js';   // 0.14 MW.372: named machines
import { travelCheck } from './cam-machcheck.js';   // 0.14 MW.428
import { openPostEditor, readPostFile } from './cam-post-editor.js';
import { postCopy, blankPost } from './cam-posts-builtin.js';
import { GOUGE_RGB, ON_RGB, THIN_RGB, MID_RGB, STOCK_RGB } from './cam-sim.js';
import { faceRef, edgeRef } from './brep.js';
import { exactWhy } from './exact-client.js';
import { renderCost } from './cost-ui.js';   // 0.8 EG.76: the Cost tab
import { dot3 as d } from './geom-vec.js';   // shared helpers (0.11 PERF.74)
import { loopsOf } from './cam-2d.js';   // 0.14 MW.275: shapes of a sketch or a DXF as geometry
import { distToLoops, inside, samplePrim } from './cam-offset.js';

registerStudyReader('manufacture', (raw) => readStudy(raw));

const KEY = 'manufacture';
const S = { tab: 'ops', op: null, tool: null, picking: false, pickOrient: false, adding: false, result: null, resultFor: null, busy: false, req: 0, worker: null, timer: 0, play: 0, showPaths: true, showStock: false, error: null, window: null, tabSel: null, tabDrag: null, tabUp: 0, finished: false, mach: { draft: null, old: '', pick: '' } };
const COLORS = ['#2f7fd8', '#d8772f', '#2fa36b', '#a34fd8', '#c9a227', '#d83f6b', '#3fb8c9', '#7a8a2f'];
const fmt = (v, dp = 3) => (Number.isFinite(v) ? String(+Number(v).toFixed(dp)) : '');
// Parameter labels and choice names: looked up on use (label(k), choice(k, v)), never at import.
const LABEL_KEYS = {
  clearance: 'mfg.param.clearance', retract: 'mfg.param.retract', feedHeight: 'mfg.param.feed_height', top: 'mfg.param.top',
  bottom: 'mfg.param.bottom', bottomOff: 'mfg.param.bottom_off', stepover: 'mfg.param.stepover', stepdown: 'mfg.param.stepdown',
  overhang: 'mfg.param.overhang', direction: 'mfg.param.direction', leave: 'mfg.param.leave', leaveAxial: 'mfg.param.leave_axial',
  finish: 'mfg.param.finish', entry: 'mfg.param.entry', rampAngle: 'mfg.param.ramp_angle', helixR: 'mfg.param.helix_r',
  breakthrough: 'mfg.param.breakthrough', side: 'mfg.param.side', climb: 'mfg.param.climb', lead: 'mfg.param.lead',
  tabs: 'mfg.param.tabs', tabWidth: 'mfg.param.tab_width', tabHeight: 'mfg.param.tab_height', holes: 'mfg.param.holes',
  ramp: 'mfg.param.ramp', cycle: 'mfg.param.cycle', peck: 'mfg.param.peck', rPlane: 'mfg.param.r_plane',
  fullDiameter: 'mfg.param.full_diameter', diameter: 'mfg.param.diameter', width: 'mfg.param.width', tipOffset: 'mfg.param.tip_offset',
  engagement: 'cam.adaptive.engagement',   // 0.4 P24
  tolerance: 'mfg.param.tolerance', angle: 'mfg.param.angle', zigzag: 'mfg.param.zigzag', slopeFrom: 'mfg.param.slope_from', slopeTo: 'mfg.param.slope_to',   // 0.7 LC.15
  height: 'mfg.param.cusp', from: 'mfg.param.from',
  // 0.11 Track CAM
  minStock: 'mfg.param.min_stock', flats: 'mfg.param.flats', lean: 'mfg.param.lean', towardNormal: 'mfg.param.toward_normal', maxTilt: 'mfg.param.max_tilt',
  pattern: 'mfg.param.pattern', axisY: 'mfg.param.axis_y', axisZ: 'mfg.param.axis_z', xFrom: 'mfg.param.x_from', xTo: 'mfg.param.x_to',
  angleFrom: 'mfg.param.angle_from', angleTo: 'mfg.param.angle_to', depth: 'mfg.param.depth', past: 'mfg.param.past', stopZ: 'mfg.param.stop_z',
  pullout: 'mfg.param.pullout', feedFactor: 'mfg.param.feed_factor', zFrom: 'mfg.param.z_from', zTo: 'mfg.param.z_to', minDepth: 'mfg.param.min_depth',
  z: 'mfg.param.part_z', pitch: 'mfg.param.pitch', passes: 'mfg.param.passes', spring: 'mfg.param.spring', zStart: 'mfg.param.z_start', length: 'mfg.param.length',
  action: 'mfg.param.action', approach: 'mfg.param.approach', over: 'mfg.param.over',
  reliefs: 'mfg.param.reliefs', tside: 'mfg.param.relief_side',   // 0.13 MW.19
  openSide: 'mfg.param.open_side', reverse: 'mfg.param.reverse', steady: 'mfg.param.steady',   // 0.14 MW.308
};
const label = (k) => (LABEL_KEYS[k] ? t(LABEL_KEYS[k]) : k);
const CHOICES = { direction: ['x', 'y'], entry: ['helix', 'ramp', 'plunge'], side: ['auto', 'outside', 'inside', 'on'], cycle: ['peck', 'drill', 'chipbreak'], from: ['edge', 'top'], pattern: ['along', 'around', 'offset', 'raster'], action: ['set', 'measure'], reliefs: ['none', 'dogbone', 'tbone'], tside: ['long', 'short'], openSide: ['left', 'right', 'on'] };
const choice = (k, v) => ((CHOICES[k] || []).includes(v) ? t(`mfg.choice.${k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase())}.${v}`) : v);
const NEEDS_GEO = { pocket: true, adaptive: true, contour: true, drill: true, chamfer: true, probe: true };   // the rest take the whole model: nothing to pick
const TOOL_FOR = { face: ['face', 'flat'], pocket: ['flat', 'bull', 'ball'], adaptive: ['flat', 'bull'], contour: ['flat', 'bull'], drill: ['drill'], chamfer: ['chamfer'], parallel: ['ball', 'bull', 'flat'], scallop: ['ball', 'bull'],
  rough3d: ['flat', 'bull', 'ball'], rest3d: ['flat', 'bull', 'ball'], five: ['ball'], rotary: ['ball'],
  turnface: ['turn'], turnrough: ['turn'], turnfinish: ['turn'], turngroove: ['groove'], turnpart: ['groove'], turnthread: ['turn'], turndrill: ['drill'], probe: ['probe'] };
/** The operations behind the toolbar's More button, by family. */
const FAMILIES = [['mfg.add.three_d', ['rough3d', 'rest3d']], ['mfg.add.multi', ['five', 'rotary']], ['mfg.add.turn', ['turnface', 'turnrough', 'turnfinish', 'turngroove', 'turnpart', 'turnthread', 'turndrill']], ['mfg.add.probe', ['probe']]];

// ---------------------------------------------------------------- shapes of a drawing (0.14 MW.275)

const isFlat = (op) => !!op && (op.type === 'pocket' || op.type === 'contour');   // the two that cut a drawing and take a detail bit
const drawnCache = new WeakMap();
/** The built sketches that have closed shapes: [{id, name, sketch, frame, loops, open, used (a feature is made from it)}]. */
function drawn(host) {
  const rg = host.regen, part = host.part;
  if (!rg || !rg.frames) return [];
  let out = drawnCache.get(rg);
  if (out) return out;
  const used = new Set(part.features.filter((f) => f.sketch && typeof f.sketch === 'string').map((f) => f.sketch));
  out = [];
  for (const f of part.features) {
    if (f.type !== 'sketch' || rg.results.get(f.id)?.status !== 'ok' || !rg.frames.get(f.id)) continue;
    const L = loopsOf(f.sketch);
    if (!L.loops.length) continue;
    const fr = rg.frames.get(f.id);
    out.push({ id: f.id, name: f.name, sketch: f.sketch, frame: { o: [...fr.o], x: [...fr.x], y: [...fr.y], n: [...fr.n] }, loops: L.loops, open: L.open + L.branched, used: used.has(f.id) });
  }
  drawnCache.set(rg, out);
  return out;
}
const hasSolid = (host) => !!host.regen?.mesh;
/** No solid, but something to cut: a job straight from the sketch. */
const sheetJob = (host) => !hasSolid(host) && drawn(host).length > 0;
/** The sketches a click may pick from: with a solid only those on show (a feature's own sketch lies on its edges), or the one already used. */
const pickDrawn = (host, op) => drawn(host).filter((s) => !hasSolid(host) || !s.used || op?.geo.sketch?.id === s.id);
const inPlane = (fr, q) => [0, 1, 2].map((k) => fr.o[k] + fr.x[k] * q[0] + fr.y[k] * q[1]);
function shapeName(s, id) {
  const i = s ? s.loops.findIndex((l) => l.id === id) : -1;
  if (i < 0) return t('mfg.geo.gone');
  const l = s.loops[i];
  if (l.prims.length === 1 && l.prims[0].k === 'A') return t('mfg.sk.circle', { n: i + 1, d: fmt(2 * l.prims[0].r) });
  return t('mfg.sk.size', { n: i + 1, w: fmt(l.box[2] - l.box[0], 2), h: fmt(l.box[3] - l.box[1], 2) });
}
const sketchGeo = (o, id) => (o.geo.sketch && o.geo.sketch.id === id ? o.geo.sketch : (o.geo.sketch = { id, loops: [], side: {}, use: {}, depth: o.geo.sketch?.depth ?? null }));
/** Put shapes of one sketch into an operation (or take one out, toggle), in place of any faces or edges it had. */
function pickShapes(host, op, sketchId, ids, toggle = false) {
  edit(host, t('mfg.undo.shapes'), (s) => {
    const o = opOf(s, op.id), g = sketchGeo(o, sketchId);
    o.geo.faces = []; o.geo.edges = [];
    for (const id of ids) {
      const k = g.loops.indexOf(id);
      if (k < 0) g.loops.push(id);
      else if (toggle) { g.loops.splice(k, 1); delete g.side[id]; delete g.use[id]; }
    }
  });
}
/** Every shape a button or a window takes: a pocket takes outlines (what is inside them stands), a contour takes all. */
const takes = (op) => (l) => op.type !== 'pocket' || l.depth % 2 === 0;
/** The shape under the pointer: on its outline (near) before the smallest shape the pointer is inside. */
function shapeAt(host, op, ev) {
  const ray = host.view.ray(ev.clientX, ev.clientY), O0 = ray.ray.origin.toArray(), D = ray.ray.direction.toArray(), tol = ray.params.Line.threshold * 1.6;
  let best = null;
  for (const s of pickDrawn(host, op)) {
    const f = s.frame, den = d(D, f.n);
    if (Math.abs(den) < 1e-9) continue;
    const k = d([f.o[0] - O0[0], f.o[1] - O0[1], f.o[2] - O0[2]], f.n) / den;
    const rel = [0, 1, 2].map((i) => O0[i] + D[i] * k - f.o[i]), q = [d(rel, f.x), d(rel, f.y)];
    for (const l of s.loops) {
      if (q[0] < l.box[0] - tol || q[0] > l.box[2] + tol || q[1] < l.box[1] - tol || q[1] > l.box[3] + tol) continue;
      const dist = distToLoops(q, [l.prims]), near = dist <= tol;
      if (!near && !inside([l.prims], q)) continue;
      const rank = near ? dist : 1e9 + l.area;
      if (!best || rank < best.rank) best = { sketch: s.id, loop: l.id, near, rank };
    }
  }
  return best;
}
function stopWindow() { if (S.window) { S.window.remove(); S.window = null; } }
/** Drag a rectangle over the view: every shape wholly inside it is picked. */
function startWindow(host, op) {
  stopWindow();
  const canvas = host.view.canvas, r = canvas.getBoundingClientRect();
  const cover = host.el('div', { dataset: { mwindow: '1' } }), box = host.el('div', {});
  const css = (n, o) => { for (const [k, v] of Object.entries(o)) n.style.setProperty(k, v); };
  css(cover, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', cursor: 'crosshair', 'z-index': '40', 'touch-action': 'none' });
  css(box, { position: 'absolute', border: '1px dashed #ff8a00', background: 'rgba(255,138,0,.12)', display: 'none' });
  cover.append(box);
  let from = null;
  const rect = (e) => [Math.min(from[0], e.clientX), Math.min(from[1], e.clientY), Math.max(from[0], e.clientX), Math.max(from[1], e.clientY)];
  cover.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; cover.setPointerCapture(e.pointerId); });
  cover.addEventListener('pointermove', (e) => { if (!from) return; const q = rect(e); css(box, { display: 'block', left: q[0] - r.left + 'px', top: q[1] - r.top + 'px', width: q[2] - q[0] + 'px', height: q[3] - q[1] + 'px' }); });
  cover.addEventListener('pointerup', (e) => {
    if (!from) return;
    const q = rect(e), v = new host.THREE.Vector3();
    stopWindow();
    const within = (s, l) => l.prims.every((p) => samplePrim(p, 0.2).every((pt) => {
      v.fromArray(inPlane(s.frame, pt)).project(host.view.camera);
      const x = r.left + ((v.x + 1) / 2) * r.width, y = r.top + ((1 - v.y) / 2) * r.height;
      return x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];
    }));
    const found = pickDrawn(host, op).map((s) => ({ s, ids: s.loops.filter(takes(op)).filter((l) => within(s, l)).map((l) => l.id) })).sort((a, b) => b.ids.length - a.ids.length)[0];
    if (!found || !found.ids.length) { host.status(t('mfg.sk.window_none')); return; }
    pickShapes(host, op, found.s.id, found.ids);
    host.renderPanel();
  });
  document.body.append(cover);
  S.window = cover;
  host.status(t('mfg.sk.window_on'), true);
}
/** The shapes in the view while an operation picks or holds them: picked ones in orange. */
function drawShapes(host) {
  const { view, THREE } = host;
  view.setOverlay('manufacture-shapes', null);
  const op = opOf(study(host), S.op);
  if (S.tab !== 'ops' || !isFlat(op) || op.restOf || !(S.picking || op.geo.sketch)) return;
  const on = [], off = [];
  for (const s of pickDrawn(host, op)) for (const l of s.loops) {
    const picked = op.geo.sketch?.id === s.id && op.geo.sketch.loops.includes(l.id);
    if (!picked && !S.picking) continue;
    for (const p of l.prims) { const pts = samplePrim(p, 0.05); for (let i = 0; i + 1 < pts.length; i++) (picked ? on : off).push(...inPlane(s.frame, pts[i]), ...inPlane(s.frame, pts[i + 1])); }
  }
  const g = new THREE.Group();
  for (const [list, color] of [[off, '#7a8aa0'], [on, '#ff8a00']]) {
    if (!list.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = 35;
    g.add(l);
  }
  view.setOverlay('manufacture-shapes', g);
}
/** The shape list of a Pocket or Contour: which sketch, which shapes, a side and a bit for each, and the depth. */
function renderShapes(host, st, op, K) {
  const { el } = host;
  const list = pickDrawn(host, op);
  const geo = op.geo.sketch;
  if (!list.length && !geo) return null;
  const cur = list.find((s) => s.id === geo?.id) || list[0];
  const set = (label, fn) => edit(host, label, (x) => fn(opOf(x, op.id).geo.sketch));
  const g = el('div', { className: 'pc-props' }, el('p', { className: 'pc-props-sub' }, t('mfg.sk.title')));
  if (list.length > 1) g.append(...K.field(t('mfg.sk.drawing'), K.sel(list.map((s) => [s.id, s.name]), cur?.id, (v) => { edit(host, t('mfg.undo.shapes'), (x) => { const o = opOf(x, op.id); sketchGeo(o, v); o.geo.faces = []; o.geo.edges = []; }); host.renderPanel(); })));
  const acts = el('div', { className: 'pc-actions' },
    K.btn(t('mfg.sk.all'), () => { if (cur) { pickShapes(host, op, cur.id, cur.loops.filter(takes(op)).map((l) => l.id)); host.renderPanel(); } }, 'pc-btn btn-line btn-xs-cc', { title: t('mfg.sk.all.title'), disabled: !cur, dataset: { mshapesall: '1' } }),
    K.btn(t('mfg.sk.window'), () => startWindow(host, op), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.sk.window.title'), disabled: !cur, dataset: { mshapeswindow: '1' } }),
    K.btn(t('mfg.sk.clear'), () => { set(t('mfg.undo.shapes'), (x) => { x.loops = []; x.side = {}; x.use = {}; }); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { disabled: !geo?.loops.length, dataset: { mshapesclear: '1' } }));
  const detail = st.ops.some((o) => o.restOf === op.id);
  const s = drawn(host).find((x) => x.id === geo?.id);
  for (const id of (geo?.loops || []).slice(0, 60)) {
    const name = shapeName(s, id);
    g.append(el('span', { className: 'k', dataset: { mshape: id } }, name), (() => {
      const box = el('span', { className: 'v' });
      if (op.type === 'contour') {
        const sel = K.sel([['', t('mfg.sk.side_auto')], ...['outside', 'inside', 'on'].map((v) => [v, choice('side', v)])], geo.side[id] || '', (v) => set(t('mfg.param.side'), (x) => { if (v) x.side[id] = v; else delete x.side[id]; }));
        sel.setAttribute('aria-label', t('mfg.sk.side_of', { shape: name })); sel.dataset.mshapeside = id; box.append(sel);
      }
      if (detail) {
        const sel = K.sel(['both', 'main', 'detail'].map((v) => [v, t('mfg.sk.use.' + v)]), geo.use[id] || 'both', (v) => set(t('mfg.detail.bit'), (x) => { if (v === 'both') delete x.use[id]; else x.use[id] = v; }));
        sel.setAttribute('aria-label', t('mfg.sk.bit_of', { shape: name })); sel.dataset.mshapeuse = id; box.append(sel);
      }
      return box;
    })());
  }
  if ((geo?.loops.length || 0) > 60) g.append(el('p', { className: 'pc-note span' }, t('mfg.sk.more', { n: geo.loops.length - 60 })));
  if (geo) {
    const depth = K.num(geo.depth, (v) => set(t('mfg.sk.depth'), (x) => { x.depth = v; }), { min: 0.001, max: 10000, nullable: true });
    depth.dataset.mdepth = '1';
    g.append(...K.field(t('mfg.sk.depth'), depth), el('p', { className: 'pc-note span' }, t('mfg.sk.depth_hint')));
  }
  if (cur?.open) g.append(el('p', { className: 'pc-note span' }, t('mfg.sk.open_left', { n: cur.open })));
  return el('div', { dataset: { mshapes: '1' } }, g, acts);
}
/** 0.14 MW.308: the outlines picked on the solid, each with its kind (closed or open), its length and a side of its own. */
function renderOutlines(host, op, p, K) {
  const { el } = host;
  const list = p && p.info && p.info.outlines;
  if (!list || list.length < 1 || !(op.geo.faces.length || op.geo.edges.length)) return null;
  const g = el('div', { className: 'pc-props', dataset: { moutlines: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.outlines.title')));
  list.slice(0, 60).forEach((o, i) => {
    const mine = o.open ? ['left', 'right', 'on'] : ['outside', 'inside', 'on'];
    const cur = op.geo.sides && mine.includes(op.geo.sides[i]) ? op.geo.sides[i] : '';
    const sel = K.sel([['', t('mfg.sk.side_auto')], ...mine.map((v) => [v, choice(v === 'left' || v === 'right' ? 'openSide' : 'side', v)])], cur, (v) => edit(host, t('mfg.param.side'), (s) => {
      const x = opOf(s, op.id); const a = Array.isArray(x.geo.sides) ? x.geo.sides.slice() : [];
      while (a.length < list.length) a.push('');
      a[i] = v; x.geo.sides = a.some((q) => q) ? a : undefined; if (!x.geo.sides) delete x.geo.sides;
    }));
    const name = t(o.open ? 'mfg.outlines.open' : 'mfg.outlines.closed', { n: i + 1, len: fmt(o.length, 2) });
    sel.setAttribute('aria-label', name); sel.dataset.moutlineside = String(i);
    g.append(el('span', { className: 'k', dataset: { moutline: String(i) } }, name), el('span', { className: 'v' }, sel));
  });
  return g;
}
/** The "Detail bit" choice of a Pocket or Contour: it adds, changes or removes the operation that follows this one. */
function detailField(host, st, op, K) {
  const { el } = host;
  const det = st.ops.find((o) => o.restOf === op.id && o.type === op.type);
  const main = st.tools.find((x) => x.id === op.tool);
  const kinds = op.type === 'pocket' ? ['flat', 'bull', 'ball'] : ['flat', 'bull'];
  const small = st.tools.filter((x) => (main && kinds.includes(x.kind) && x.d < main.d - 1e-9) || x.id === det?.tool);
  const sel = K.sel([['', t('mfg.detail.none')], ...small.map((x) => [x.id, `T${x.number} ${x.name || describeTool(x)}`])], det?.tool || '', (v) => {
    const name = det ? det.name : t('mfg.detail.name', { name: op.name }).slice(0, 80);
    edit(host, t('mfg.detail.bit'), (s) => {
      if (!v) { s.ops = s.ops.filter((o) => o.id !== det?.id); return; }
      if (det) { opOf(s, det.id).tool = v; return; }
      const tool = s.tools.find((x) => x.id === v), m = opOf(s, op.id);
      s.ops.splice(s.ops.indexOf(m) + 1, 0, newOp(op.type, { tool: v, restOf: op.id, name, params: { stepdown: Math.max(0.05, Math.min(m.params.stepdown, tool.d / 2)), clearance: m.params.clearance, retract: m.params.retract } }));
    });
    host.status(v ? t('mfg.detail.added', { name }) : t('mfg.detail.removed', { name }));
    host.renderPanel();
  });
  sel.dataset.mdetail = '1';
  return [...K.field(t('mfg.detail.bit'), sel), el('p', { className: 'pc-note span' }, small.length ? t('mfg.detail.note') : t('mfg.detail.no_smaller'))];
}
/** The parameters a detail operation keeps for itself; the rest come from the operation it follows. */
const DETAIL_PARAMS = { pocket: ['clearance', 'retract', 'feedHeight', 'stepover', 'stepdown', 'entry', 'rampAngle', 'helixR'], contour: ['clearance', 'retract', 'feedHeight', 'stepdown', 'rampAngle'] };

const study = (host) => host.study(KEY);
function edit(host, label, fn) {
  const s = JSON.parse(JSON.stringify(study(host) || newStudy()));
  const r = fn(s);
  if (r === false) return;
  host.setStudy(KEY, s, label);
  simNote();
  schedule(host);
}
const opOf = (st, id) => (st ? st.ops.find((o) => o.id === id) : null);

function schedule(host, delay = 150) {
  clearTimeout(S.timer);
  S.timer = setTimeout(() => generate(host), delay);
}

/** Toolpaths + simulation in the worker; the newest request wins. */
async function generate(host) {
  const st = study(host);
  const rg = host.regen;
  if (!st || (!st.ops.length && !(st.setup.sides && st.setup.sides.pins && st.setup.sides.pins.length))) { S.result = null; S.error = null; draw(host); host.renderPanel(); return; }
  const sheet = !!rg && sheetJob(host);   // 0.14 MW.275: no solid, the sketch's shapes are cut from a flat sheet
  if (!sheet && (!rg || !(rg.exact || rg.named) || !rg.mesh || !rg.faces)) { S.result = null; S.error = exactWhy(t('kernel.what.manufacture'), t('mfg.need.exact_solid')); draw(host); host.renderPanel(); return; }
  const id = ++S.req;
  S.busy = true; S.error = null;
  host.renderPanel();
  host.status(t('mfg.generating'), true);
  try {
    S.worker = S.worker || host.computeWorker(['cam-worker.js'], { name: 'PartCraft manufacture' });   // i18n-ignore: worker name (developer tools only)
    const used = new Set(st.ops.map((o) => o.geo.sketch?.id).filter(Boolean));
    const all = drawn(host), mine = all.filter((x) => used.has(x.id));
    const sketches = (sheet && !mine.length ? all : mine).map((x) => ({ id: x.id, sketch: x.sketch, frame: x.frame }));
    const args = { study: st, regen: sheet ? { sketches } : { faces: rg.faces, edges: rg.edges, mesh: { positions: rg.mesh.positions, indices: rg.mesh.indices, triFace: rg.mesh.triFace }, stats: { bbox: rg.stats.bbox }, sketches } };
    const r = await S.worker.call('camProgram', args);
    if (id !== S.req) return;
    S.result = r; S.resultFor = st; S.finished = false; S.play = Math.min(S.play, Math.max(0, segs(host).length));
    const errs = r.paths.filter((p) => p.error).length;
    host.status(errs ? t('mfg.status.failed', { n: errs }) : r.report.gouges ? t('mfg.status.ready_gouges', { time: time(r.time.seconds), n: r.report.gouges }) : t('mfg.status.ready', { time: time(r.time.seconds) }));
  } catch (e) {
    if (id !== S.req) return;
    S.result = null; S.error = e && e.message ? e.message : String(e);
    host.status(t('mfg.status.error', { error: S.error }), true);
  } finally {
    if (id === S.req) { S.busy = false; draw(host); host.renderAll(); simNote(); }   // renderAll also refreshes the toolbar's Post state
  }
}
const time = (s) => { const m = Math.floor(s / 60), r = Math.round(s - m * 60); return m >= 60 ? t('mfg.time.h_min', { h: Math.floor(m / 60), m: m % 60 }) : t('mfg.time.min_s', { m, s: r }); };

/** The program as cam-post.js wants it, from the worker's result and the study it was made from. */
function program(host) {
  const r = S.result, st = S.resultFor;
  if (!r || !st) return null;
  const pinStub = (id) => (id === 'pin-holes' ? { id, type: 'drill', name: t('mfg.sides.pin_op'), side: 'a', pinHoles: true, params: {}, geo: { faces: [], edges: [] } } : null);   // 0.14 MW.476: the pin holes are not in the study's list
  const paths = r.paths.map((p) => ({ op: opOf(st, p.op) || pinStub(p.op), tool: st.tools.find((t) => t.id === p.tool) || null, speeds: p.speeds, moves: p.moves, warnings: p.warnings, info: p.info, error: p.error, sim: p.sim, ...(p.kind ? { kind: p.kind } : {}), ...(p.frame ? { frame: p.frame } : {}), ...(p.tip ? { tip: p.tip } : {}) })).filter((p) => p.op);
  return { setup: st.setup, model: { stock: r.stock }, tools: st.tools, paths };
}
let segCache = null;
function segs(host) {
  const pg = program(host);
  if (!pg) return [];
  if (segCache && segCache.r === S.result) return segCache.s;
  const s = segments(pg.paths.filter((p) => p.moves.length));
  segCache = { r: S.result, s };
  return s;
}
function toWorldFn(r) {
  const ax = r.frame || AXES[r.axis] || AXES['+y'], o = r.origin;
  return (m) => { const q = [m[0] + o[0], m[1] + o[1], m[2] + o[2]]; return [0, 1, 2].map((k) => ax.x[k] * q[0] + ax.y[k] * q[1] + ax.z[k] * q[2]); };
}

// 0.14 MW.476: two sides. Side B's paths are in the turned frame; the view shows them on the part as it lies on side A, or the whole
// scene turned (the part, side A's paths) while an operation of side B is selected.
function turnFn(r, st) {
  const sd = st && st.setup && st.setup.sides;
  if (!sd || !r || !r.stock) return null;
  const a = r.stock.min, b = r.stock.max, xm = (a[0] + b[0]) / 2, ym = (a[1] + b[1]) / 2, zm = (a[2] + b[2]) / 2;
  return sd.about === 'x' ? { p: (q) => [q[0], 2 * ym - q[1], 2 * zm - q[2]], n: (q) => [q[0], -q[1], -q[2]] } : { p: (q) => [2 * xm - q[0], q[1], 2 * zm - q[2]], n: (q) => [-q[0], q[1], -q[2]] };
}
const turnedView = (st) => !!(st && st.setup.sides && S.tab === 'ops' && S.op && opOf(st, S.op) && opOf(st, S.op).side === 'b');
/** The work → world function for one operation's points, with the turn where this view needs it. */
function wFor(r, st, opId) {
  const W = toWorldFn(r), T = turnFn(r, st), o = T && opOf(st, opId);
  return T && o && (o.side === 'b') !== turnedView(st) ? (m) => W(T.p(m)) : W;
}
/** A path point → the work frame: a tilted operation's points are in its own frame (Q), a lathe path's are radii from its axis (o). */
function inWork(fr, p) {
  if (!fr) return p;
  if (fr.Q) return mulMV(fr.Q, p);
  if (fr.o) return [p[0] + fr.o[0], p[1] + fr.o[1], p[2] + fr.o[2]];
  return p;
}

// ---------------------------------------------------------------- 3D overlays

/** Side B selected: the part drawn turned over about the line (its own mesh, moved), the model itself hidden meanwhile. */
function drawTurned(host) {
  const { view, THREE } = host, r = S.result, st = S.resultFor, rg = host.regen;
  const on = !!(r && rg && rg.mesh && turnedView(st) && turnFn(r, st));
  view.setPartVisible(!on);
  if (!on) return;
  const T = turnFn(r, st), W = toWorldFn(r), ax = r.frame || AXES[r.axis] || AXES['+y'], o = r.origin;
  const P = rg.mesh.positions, pos = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    const q = [P[i] , P[i + 1], P[i + 2]], m = [q[0] * ax.x[0] + q[1] * ax.x[1] + q[2] * ax.x[2] - o[0], q[0] * ax.y[0] + q[1] * ax.y[1] + q[2] * ax.y[2] - o[1], q[0] * ax.z[0] + q[1] * ax.z[1] + q[2] * ax.z[2] - o[2]];
    const w = W(T.p(m)); pos[i] = w[0]; pos[i + 1] = w[1]; pos[i + 2] = w[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(rg.mesh.indices, 1));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#9fb4cc', side: THREE.DoubleSide }));
  m.userData.turned = true;
  view.setOverlay('manufacture-turned', m);
}
/** 0.14 MW.476: the dowel pins as rings at the stock's top and bottom with four lines between, in the side A view and in the turned view. */
function drawPins(host) {
  const { view, THREE } = host, r = S.result, st = S.resultFor, sd = st && st.setup.sides;
  if (!r || !r.stock || !sd || !sd.pins || !sd.pins.length) return;
  const tl = st.tools.find((x) => x.id === sd.pinTool) || st.tools.find((x) => x.kind === 'drill');
  const rad = pinDiaOf(sd, tl) / 2, z1 = r.stock.max[2], z0 = r.stock.min[2] - (sd.pinDepth ?? 6);
  const W = toWorldFn(r), T = turnedView(st) ? turnFn(r, st) : null, pts = [];
  const w = (q) => { const m = T ? T.p(q) : q, v = W(m); pts.push(v[0], v[1], v[2]); };
  for (const [x, y] of sd.pins) {
    for (const z of [z1, z0]) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, b = (i + 1) * Math.PI / 12; w([x + rad * Math.cos(a), y + rad * Math.sin(a), z]); w([x + rad * Math.cos(b), y + rad * Math.sin(b), z]); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; w([x + rad * Math.cos(a), y + rad * Math.sin(a), z1]); w([x + rad * Math.cos(a), y + rad * Math.sin(a), z0]); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#d4a017', depthTest: false }));
  l.renderOrder = 30; l.userData.pins = sd.pins.length;
  view.setOverlay('manufacture-pins', l);
}
function draw(host) {
  const { view, THREE } = host;
  const r = S.result;
  for (const id of ['manufacture-pins', 'manufacture-paths', 'manufacture-stock', 'manufacture-gouges', 'manufacture-tool', 'manufacture-finished', 'manufacture-turned']) view.setOverlay(id, null);
  drawTabs(host);
  if (!r) { view.setPartVisible(true); return; }
  drawTurned(host);
  drawPins(host);
  const W = toWorldFn(r);
  const st = S.resultFor;
  if (S.showPaths) {
    const g = new THREE.Group();
    const all = segs(host);
    const byOp = new Map();
    for (const s of all) { if (!byOp.has(s.op)) byOp.set(s.op, { feed: [], rapid: [] }); const b = byOp.get(s.op)[s.k === 'rapid' ? 'rapid' : 'feed']; const pts = segPoints(s, 0.05), WO = wFor(r, st, s.op); for (let i = 0; i < pts.length - 1; i++) b.push(...WO(inWork(s.fr, pts[i])), ...WO(inWork(s.fr, pts[i + 1]))); }
    let k = 0;
    for (const op of st.ops) {
      const b = byOp.get(op.id);
      if (!b) continue;
      const col = new THREE.Color(COLORS[k++ % COLORS.length]);
      if (b.feed.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.feed, 3)); const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col })); l.renderOrder = 30; g.add(l); }
      if (b.rapid.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.rapid, 3)); const l = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: col, dashSize: 2, gapSize: 1.5, transparent: true, opacity: 0.7 })); l.computeLineDistances(); l.renderOrder = 30; g.add(l); }
    }
    view.setOverlay('manufacture-paths', g);
  }
  if (S.showStock && r.zmap && !S.finished) {
    const P = r.zmap.positions, pos = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const w = W([P[i], P[i + 1], P[i + 2]]); pos[i] = w[0]; pos[i + 1] = w[1]; pos[i + 2] = w[2]; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(r.zmap.indices, 1));
    geo.computeVertexNormals();
    // 0.7 LC.15: stock against the model in colour (green on the model, red cut into it, yellow → orange → stock grey left on it)
    const colored = !!(r.zmap.colors && r.zmap.colors.length === P.length);
    if (colored) geo.setAttribute('color', new THREE.BufferAttribute(r.zmap.colors, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial(colored ? { vertexColors: true, transparent: true, opacity: 0.92, side: THREE.DoubleSide } : { color: '#c9a46a', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    view.setOverlay('manufacture-stock', m);
  }
  if (r.gouges.length) {
    const pts = [];
    for (const a of r.gouges) pts.push(...W([a[0], a[1], r.stock.max[2]]));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#e0302a', size: 9, sizeAttenuation: false, depthTest: false }));
    p.renderOrder = 40;
    view.setOverlay('manufacture-gouges', p);
  }
  if (S.finished) drawFinished(host);
  drawTool(host);
}
/** Where the tool is at move s (a cam-paths segment): the tip and the way it points in world space, its radius and length → null with no tool. */
function toolPose(host, s) {
  const r = S.result;
  const ph = program(host).paths.find((p) => p.op.id === s.op);
  const tool = ph && ph.tool;
  if (!tool) return null;
  const W = toWorldFn(r), ax = r.frame || AXES[r.axis] || AXES['+y'];
  const h = Math.max(tool.fluteLen, tool.d);
  const lathe = ph.kind === 'lathe';
  const rad = lathe ? Math.max(tool.kind === 'groove' ? tool.d / 2 : tool.kind === 'drill' ? tool.d / 2 : 2 * tool.cornerR, 0.5) : tool.d / 2;
  const T0 = turnFn(r, S.resultFor), op0 = T0 && opOf(S.resultFor, s.op), flipT = !!(T0 && op0 && (op0.side === 'b') !== turnedView(S.resultFor));
  const tip = (flipT ? (q) => W(T0.p(q)) : W)(inWork(s.fr, s.b));
  // which way the tool points, in the work frame: a leaning move's own direction, a tilted operation's, a lathe tool's (radially out; a drill along Z)
  const dirM0 = s.ta ? s.ta : s.fr && s.fr.Q ? mulMV(s.fr.Q, [0, 0, 1]) : lathe && tool.kind !== 'drill' ? [1, 0, 0] : [0, 0, 1];
  const dirM = flipT ? T0.n(dirM0) : dirM0;
  const up = [0, 1, 2].map((i) => ax.x[i] * dirM[0] + ax.y[i] * dirM[1] + ax.z[i] * dirM[2]);
  return { rad, h, tip, up };
}
function drawTool(host) {
  const { view, THREE } = host;
  view.setOverlay('manufacture-tool', null);
  const r = S.result, all = segs(host);
  if (!r || !all.length || !(S.play > 0)) return;
  const p = toolPose(host, all[Math.min(all.length, S.play) - 1]);
  if (!p) return;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(p.rad, p.rad, p.h, 24), new THREE.MeshLambertMaterial({ color: '#8a94a3', transparent: true, opacity: 0.8 }));
  const up = new THREE.Vector3(...p.up);
  m.position.set(p.tip[0] + up.x * p.h / 2, p.tip[1] + up.y * p.h / 2, p.tip[2] + up.z * p.h / 2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  view.setOverlay('manufacture-tool', m);
}

// ---------------------------------------------------------------- 0.14 MW.602: the simulation in a window of its own

/** What the window draws, from the result already made (no second simulation): the stock in world space, the path as lines, the tool's pose per move. */
function simData(host) {
  const r = S.result, st = S.resultFor;
  if (!r || !st || !r.zmap) return null;
  const all = segs(host), W = toWorldFn(r);
  const P = r.zmap.positions, pos = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const w = W([P[i], P[i + 1], P[i + 2]]); pos[i] = w[0]; pos[i + 1] = w[1]; pos[i + 2] = w[2]; }
  const colors = r.zmap.colors && r.zmap.colors.length === P.length ? r.zmap.colors : null;
  const flat = [], ends = new Int32Array(all.length + 1);
  all.forEach((s, j) => {
    const pts = segPoints(s, 0.05), WO = wFor(r, st, s.op);
    for (let i = 0; i < pts.length - 1; i++) flat.push(...WO(inWork(s.fr, pts[i])), ...WO(inWork(s.fr, pts[i + 1])));
    ends[j + 1] = flat.length / 3;
  });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[i + a]); hi[a] = Math.max(hi[a], pos[i + a]); }
  const gouges = r.paths.map((p) => ({ name: (opOf(st, p.op) || {}).name || '', n: p.sim ? p.sim.gouges || 0 : 0 }));
  return {
    segs: all, nameOf: (id) => (opOf(st, id) || {}).name || '',
    stock: { pos, idx: r.zmap.indices, colors }, trail: { pos: new Float32Array(flat), ends }, bbox: [lo, hi],
    pose: (k) => toolPose(host, all[Math.min(all.length, k) - 1]),
    cycle: time(r.time.seconds), sheet: !!r.sheet, gougeTotal: r.report.gouges, deepest: fmt(r.report.deepest), gouges,
  };
}
const simKey = (host) => JSON.stringify((study(host) || {}).ops || []) + '|' + JSON.stringify((study(host) || {}).setup || {});
const simPlace = () => { try { return JSON.parse(localStorage.getItem(SIMWIN_KEY) || 'null'); } catch { return null; } };
const simSave = (p) => { try { localStorage.setItem(SIMWIN_KEY, JSON.stringify(p)); } catch { /* private mode: not kept */ } };
function openSim(host) {
  if (S.simWin && S.simWin.isOpen()) return S.simWin;
  S.simWin = openSimWindow(host, {
    data: () => simData(host), key: () => simKey(host), place: simPlace, save: simSave,
    rerun: async () => { clearTimeout(S.timer); await generate(host); },
  });
  return S.simWin;
}
/** Close the window with the workspace; its place stays saved and it comes back open with the workspace. */
function closeSim(keepOpen) { if (S.simWin) { S.simWin.close(keepOpen); S.simWin = null; } }
const simNote = () => { if (S.simWin && S.simWin.isOpen()) S.simWin.update(); };

// ---------------------------------------------------------------- 0.14 MW.472: holding tabs by hand, the finished part

/** The Contour that is open, with what its toolpath said about its tabs (the worker's info.tabView). */
function tabsOf(host) {
  const op = opOf(study(host), S.op);
  if (S.tab !== 'ops' || !op || op.type !== 'contour' || op.restOf || !S.result || S.busy || S.picking || S.pickOrient) return null;
  const ph = S.result.paths.find((p) => p.op === op.id);
  const view = ph && ph.info && ph.info.tabView;
  if (!view || !view.length) return null;
  const list = [];
  for (const v of view) { v.cum = null; v.tabs.forEach((x) => list.push({ i: v.i, s: x.s, v })); }
  return { op, view, list };
}
const loopCum = (v) => {
  if (v.cum) return v.cum;
  const c = [0];
  for (let k = 0; k < v.pts.length; k++) { const a = v.pts[k], b = v.pts[(k + 1) % v.pts.length]; c.push(c[k] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return (v.cum = c);
};
/** The point and the direction of travel at share s of a view loop. */
function onLoop(v, s) {
  const c = loopCum(v), tot = c[c.length - 1], at = (((s % 1) + 1) % 1) * tot;
  let k = 0;
  while (k < v.pts.length - 1 && c[k + 1] < at) k++;
  const a = v.pts[k], b = v.pts[(k + 1) % v.pts.length], l = c[k + 1] - c[k] || 1, u = (at - c[k]) / l;
  return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
}
/** The nearest share on a view loop to a point in the work frame → { s, d }. */
function nearOnLoop(v, q) {
  const c = loopCum(v), tot = c[c.length - 1];
  let best = null;
  for (let k = 0; k < v.pts.length; k++) {
    const a = v.pts[k], b = v.pts[(k + 1) % v.pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
    const dd = Math.hypot(q[0] - (a[0] + dx * u), q[1] - (a[1] + dy * u));
    if (!best || dd < best.d) best = { d: dd, s: (c[k] + u * Math.sqrt(l2)) / tot };
  }
  return best;
}
const whyTab = (v, s, skip) => checkShare(v.L, v.corners || [], s, v.w, v.tabs.filter((x, k) => k !== skip && !x.why).map((x) => x.s));
/** A screen point → the work frame, on the plane of the stock's top. */
function workAt(host, ev) {
  const r = S.result, ax = r.frame || AXES[r.axis] || AXES['+y'], o = r.origin;
  const ray = host.view.ray(ev.clientX, ev.clientY), P0 = ray.ray.origin.toArray(), D = ray.ray.direction.toArray();
  const a = [d(P0, ax.x) - o[0], d(P0, ax.y) - o[1], d(P0, ax.z) - o[2]], b = [d(D, ax.x), d(D, ax.y), d(D, ax.z)];
  if (Math.abs(b[2]) < 1e-9) return null;
  const k = (r.stock.max[2] - a[2]) / b[2];
  return { q: [a[0] + b[0] * k, a[1] + b[1] * k], tol: ray.params.Line.threshold };
}
function drawTabs(host) {
  const { view, THREE } = host;
  view.setOverlay('manufacture-tabs', null);
  const th = S.finished ? null : tabsOf(host);   // the finished view is clean: no handles
  if (!th) return;
  const W = toWorldFn(S.result), z = S.result.stock.max[2] + 0.05, g = new THREE.Group();
  const sets = { norm: [], sel: [], bad: [] }, lines = { norm: [], sel: [], bad: [] };
  th.list.forEach((h) => {
    const dr = S.tabDrag && S.tabDrag.i === h.i && Math.abs(S.tabDrag.s0 - h.s) < 1e-9 ? S.tabDrag : null;
    const sh = dr ? dr.s : h.s;
    const bad = dr ? whyTab(h.v, sh, h.v.tabs.findIndex((x) => Math.abs(x.s - h.s) < 1e-9)) : h.v.tabs.find((x) => Math.abs(x.s - h.s) < 1e-9)?.why;
    const sel = S.tabSel && S.tabSel.i === h.i && Math.abs(S.tabSel.s - sh) < 1e-6 || !!dr;
    const key = bad ? 'bad' : sel ? 'sel' : 'norm';
    const c = onLoop(h.v, sh);
    sets[key].push(...W([c.p[0], c.p[1], z]));
    const tot = loopCum(h.v)[h.v.pts.length], half = h.v.w / 2 / (tot || 1);
    let prev = onLoop(h.v, sh - half).p;
    for (let k = 1; k <= 12; k++) { const q = onLoop(h.v, sh - half + (2 * half * k) / 12).p; lines[key].push(...W([prev[0], prev[1], z]), ...W([q[0], q[1], z])); prev = q; }
  });
  for (const [key, color] of [['norm', '#ffffff'], ['sel', '#ff8a00'], ['bad', '#e0302a']]) {
    if (lines[key].length) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(lines[key], 3));
      const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false })); l.renderOrder = 45; g.add(l);
    }
    if (sets[key].length) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(sets[key], 3));
      const p = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 13, sizeAttenuation: false, depthTest: false })); p.renderOrder = 46; g.add(p);
    }
  }
  view.setOverlay('manufacture-tabs', g);
}
/** Write the tabs back: the list of [loop, share] the view holds, changed by `fn`. A first change turns tabs by count into placed ones. */
function setTabs(host, th, label, fn) {
  const list = th.list.map((h) => [h.i, h.s]);
  const next = fn(list);
  if (!next) return;
  edit(host, label, (st) => { const o = opOf(st, th.op.id); if (next.length) o.params.tabAt = next; else delete o.params.tabAt; });
}
const refusal = (v, why, s) => t('mfg.tab.refused.' + why, { at: fmt(((s % 1) + 1) % 1 * 100, 1) });
/** A press on a tab's handle starts a drag (the orbit never sees it); the move shows where it would land, the release writes it. */
function tabDown(host, ev) {
  if (ev.target !== host.view.canvas || ev.button !== 0) return;
  const th = tabsOf(host);
  if (!th) return;
  const w = workAt(host, ev);
  if (!w) return;
  let best = null;
  th.list.forEach((h) => { const c = onLoop(h.v, h.s).p, dd = Math.hypot(c[0] - w.q[0], c[1] - w.q[1]); if (dd < w.tol * 3 && (!best || dd < best.dd)) best = { h, dd }; });
  if (!best) return;
  ev.stopPropagation(); ev.preventDefault();
  try { host.view.canvas.setPointerCapture(ev.pointerId); } catch { /* the pointer is gone */ }
  S.tabSel = { i: best.h.i, s: best.h.s };
  S.tabDrag = { i: best.h.i, s0: best.h.s, s: best.h.s, v: best.h.v, moved: false };
  drawTabs(host);
}
function tabMove(host, ev) {
  if (!S.tabDrag || !S.result) return;
  const w = workAt(host, ev);
  if (!w) return;
  const n = nearOnLoop(S.tabDrag.v, w.q);
  S.tabDrag.s = n.s; S.tabDrag.moved = true; S.tabSel = { i: S.tabDrag.i, s: n.s };
  drawTabs(host);
}
function tabUp(host, ev) {
  const dr = S.tabDrag;
  if (!dr) return;
  S.tabDrag = null; S.tabUp = Date.now();
  const th = tabsOf(host);
  if (!th || !dr.moved) { drawTabs(host); return; }
  const k = dr.v.tabs.findIndex((x) => Math.abs(x.s - dr.s0) < 1e-9), why = whyTab(dr.v, dr.s, k);
  if (why) { S.tabSel = { i: dr.i, s: dr.s0 }; host.status(refusal(dr.v, why, dr.s), true); drawTabs(host); return; }
  setTabs(host, th, t('mfg.undo.tab_move'), (list) => { const at = list.findIndex((e) => e[0] === dr.i && Math.abs(e[1] - dr.s0) < 1e-9); if (at < 0) return null; list[at] = [dr.i, dr.s]; return list; });
  host.status(t('mfg.tab.moved'));
}
/** A click on the outline adds a tab; a click on a handle selects it. true = the click was for the tabs. */
function tabClick(host, ev) {
  if (!ev || Date.now() - S.tabUp < 400) return false;
  const th = tabsOf(host);
  if (!th) return false;
  const w = workAt(host, ev);
  if (!w) return false;
  for (const h of th.list) { const c = onLoop(h.v, h.s).p; if (Math.hypot(c[0] - w.q[0], c[1] - w.q[1]) < w.tol * 3) { S.tabSel = { i: h.i, s: h.s }; drawTabs(host); host.status(t('mfg.tab.selected')); return true; } }
  let best = null;
  for (const v of th.view) { const n = nearOnLoop(v, w.q); if (n.d < w.tol * 2 && (!best || n.d < best.d)) best = { v, ...n }; }
  if (!best) return false;
  const why = whyTab(best.v, best.s, -1);
  if (why) { host.status(refusal(best.v, why, best.s), true); return true; }
  S.tabSel = { i: best.v.i, s: best.s };
  setTabs(host, th, t('mfg.undo.tab_add'), (list) => { list.push([best.v.i, best.s]); return list; });
  host.status(t('mfg.tab.added'));
  return true;
}
function tabDelete(host) {
  const th = tabsOf(host);
  if (!th || !S.tabSel) return false;
  const sel = S.tabSel;
  if (!th.list.some((h) => h.i === sel.i && Math.abs(h.s - sel.s) < 1e-6)) return false;
  S.tabSel = null;
  setTabs(host, th, t('mfg.undo.tab_delete'), (list) => list.filter((e) => !(e[0] === sel.i && Math.abs(e[1] - sel.s) < 1e-6)));
  host.status(t('mfg.tab.deleted'));
  return true;
}
/** The tabs of the open Contour: how they are placed, and the way back to even spacing. */
function tabsBlock(host, op, K) {
  const { el } = host, hand = Array.isArray(op.params.tabAt) && op.params.tabAt.length;
  const th = tabsOf(host);
  const out = [el('p', { className: 'pc-note span', dataset: { mtabsnote: '1' } }, hand ? t('mfg.tabs.by_hand', { n: op.params.tabAt.length }) : t('mfg.tabs.hint'))];
  if (hand) out.push(K.btn(t('mfg.tabs.even'), () => { S.tabSel = null; edit(host, t('mfg.undo.tab_even'), (st) => { delete opOf(st, op.id).params.tabAt; }); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mtabseven: '1' }, title: t('mfg.tabs.even.title') }));
  if (th && S.tabSel) out.push(K.btn(t('mfg.tabs.delete'), () => { tabDelete(host); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mtabsdelete: '1' } }));
  return out;
}
/** A solid from a flat outline (and holes), between two heights, in the work frame → world. */
function solid(host, outer, holes, z0, z1, color, opacity = 1) {
  const { THREE } = host, W = toWorldFn(S.result);
  const shape = new THREE.Shape(outer.map((q) => new THREE.Vector2(q[0], q[1])));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q[0], q[1]))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-3, z1 - z0), bevelEnabled: false, curveSegments: 1 });
  const P = geo.attributes.position, pos = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const w = W([P.getX(i), P.getY(i), z0 + P.getZ(i)]); pos[3 * i] = w[0]; pos[3 * i + 1] = w[1]; pos[3 * i + 2] = w[2]; }
  const g2 = new THREE.BufferGeometry();
  g2.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g2.computeVertexNormals();
  return new THREE.Mesh(g2, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity }));
}
/** What the finished view can show: the contours' cut shapes from the toolpaths. */
const cutViews = () => (S.result ? S.result.paths.flatMap((p) => (p.info && p.info.cutView) || []).filter((c) => c.grow && c.channel.length) : []);
/** The finished part: the model itself, the stock frame round the cut channel, the tab bridges. Clean solids; not a measure of the cut. */
function drawFinished(host) {
  const { view, THREE } = host, r = S.result;
  view.setOverlay('manufacture-finished', null);
  const cvs = cutViews();
  if (!S.finished || !cvs.length) return;
  const g = new THREE.Group();
  const zt = r.stock.max[2], z0 = r.stock.min[2];
  const box = [[r.stock.min[0], r.stock.min[1]], [r.stock.max[0], r.stock.min[1]], [r.stock.max[0], r.stock.max[1]], [r.stock.min[0], r.stock.max[1]]];
  for (const cv of cvs) {
    g.add(solid(host, box, cv.channel, z0, zt, '#c9a46a'));   // the board's frame, the channel through it
    if (r.sheet) for (const o of cv.outline) g.add(solid(host, o, [], cv.z[0], cv.z[1], '#9fb4cc'));   // a drawing has no model of its own: its outline raised; a solid's own surface is the model the view already shows
  }
  const op = r.paths.find((p) => p.info && p.info.tabView);
  for (const v of (op && op.info.tabView) || []) {
    const cv = cvs[0], half = cv.tabW / 2;
    for (const x of v.tabs) {
      if (x.why) continue;
      const c = onLoop(v, x.s), n = [-c.dir[1], c.dir[0]], R = cv.R;
      const q = (a, b) => [c.p[0] + c.dir[0] * a + n[0] * b, c.p[1] + c.dir[1] * a + n[1] * b];
      g.add(solid(host, [q(-half, -R), q(half, -R), q(half, R), q(-half, R)], [], Math.max(z0, cv.tabTop - cv.tabH), cv.tabTop, '#d9822b'));
    }
  }
  view.setOverlay('manufacture-finished', g);
}
function marks(host) {
  drawShapes(host);
  drawTabs(host);
  const st = study(host), op = opOf(st, S.op), rg = host.regen;
  if (!op || !rg || !rg.faces || S.tab !== 'ops') { host.view.setMarks(null); return; }
  const faces = op.geo.faces.map((f) => rg.faces.findIndex((x) => x.name === f.name && Math.hypot(x.at[0] - f.at[0], x.at[1] - f.at[1], x.at[2] - f.at[2]) < 1e-3)).filter((i) => i >= 0);
  const edges = op.geo.edges.map((e) => rg.edges.findIndex((x) => x.key === [...e.faces].sort().join('|') && Math.hypot(x.at[0] - e.at[0], x.at[1] - e.at[1], x.at[2] - e.at[2]) < 1e-3)).filter((i) => i >= 0);
  host.view.setMarks({ faces, edges });
}

// ---------------------------------------------------------------- operations

function addOp(host, type) {
  const flatJob = sheetJob(host);
  if (flatJob && type !== 'pocket' && type !== 'contour') { host.status(t('mfg.sk.needs_solid')); return; }
  if (!flatJob && !(host.regen?.exact || host.regen?.named)) { host.status(exactWhy(t('kernel.what.manufacture'), t('mfg.need.exact_loading'))); return; }
  let made = null;
  edit(host, t('mfg.undo.add_op', { op: OP_TYPES[type].toLowerCase() }), (s) => {
    const want = TOOL_FOR[type];
    let tool = want.map((k) => s.tools.find((t) => t.kind === k)).find(Boolean);
    // the starter tools are a mill's: the first turning or probing operation brings its own tool (a turning insert, a grooving blade, a probe)
    if (!tool && KINDS[want[0]] && (KINDS[want[0]].lathe || KINDS[want[0]].probe)) {
      tool = newTool(want[0], { id: 'tl' + Date.now().toString(36), number: Math.min(999, Math.max(0, ...s.tools.map((x) => x.number)) + 1) });
      s.tools.push(tool);
    }
    made = newOp(type, { tool: tool ? tool.id : null, name: uniqueName(s, OP_TYPES[type]) });
    s.ops.push(made);
  });
  S.tab = 'ops'; S.op = made.id; S.picking = !!NEEDS_GEO[type]; S.pickOrient = false;
  host.renderPanel();
  if (S.picking) host.status(type === 'drill' ? t('mfg.pick.start_drill') : type === 'probe' ? t('mfg.pick.start_probe') : flatJob ? t('mfg.sk.pick') : t('mfg.pick.start'), true);
}
function uniqueName(s, base) { let n = 1; while (s.ops.some((o) => o.name === base + ' ' + n)) n++; return base + ' ' + n; }

/** Which picks an operation takes (in machine terms: the tool axis is the setup's +Z). */
function pickable(host, op, hit) {
  const st = study(host), rg = host.regen, A = AXES[st.setup.axis];
  // the tool's direction in the world: the setup's axis, or this operation's own tilt (0.11 CAM.3)
  const tv = canTilt(op.type) && isTilted(op.orient) ? toolVector(op.orient) : [0, 0, 1];
  const ax = [0, 1, 2].map((k) => A.x[k] * tv[0] + A.y[k] * tv[1] + A.z[k] * tv[2]);
  if (op.type === 'probe') {
    if (hit.kind !== 'face' || hit.face === undefined || hit.face < 0) return { why: t('mfg.why.probe_faces') };
    const f = rg.faces[hit.face];
    if (f.type === 'plane' && (d(f.n, A.z) > 1 - 1e-9 || (Math.abs(d(f.n, A.z)) < 1e-9 && (Math.abs(Math.abs(d(f.n, A.x)) - 1) < 1e-9 || Math.abs(Math.abs(d(f.n, A.y)) - 1) < 1e-9)))) return { face: hit.face };
    if (f.type === 'cylinder' && Math.abs(Math.abs(d(f.axis.d, A.z)) - 1) < 1e-9) return { face: hit.face };
    return { why: t('mfg.why.probe_faces') };
  }
  if (hit.kind === 'edge') {
    if (hit.edge === undefined || hit.edge < 0) return { why: t('mfg.why.edge_not_exact') };
    if (op.type === 'drill') {
      // the rim of a hole means the hole
      const e = rg.edges[hit.edge];
      const k = rg.faces.findIndex((f) => e.faces.includes(f.name) && f.type === 'cylinder');
      if (k < 0) return { why: t('mfg.why.drill_holes') };
      hit = { kind: 'face', face: k };
    } else if (op.type === 'face') return { why: t('mfg.why.face_no_picks') };
    else return { edge: hit.edge };
  }
  if (hit.kind === 'edge') {
    return { edge: hit.edge };
  }
  if (hit.kind !== 'face' || hit.face === undefined || hit.face < 0) return { why: t('mfg.why.click_part') };
  const f = rg.faces[hit.face];
  const dot = (a) => a[0] * ax[0] + a[1] * ax[1] + a[2] * ax[2];
  if (f.type === 'plane') {
    if (op.type === 'drill') return { why: t('mfg.why.drill_axis') };
    if (Math.abs(Math.abs(dot(f.n)) - 1) > 1e-9) return { why: t('mfg.why.flat_not_square') };
    if ((op.type === 'pocket' || op.type === 'adaptive') && dot(f.n) < 0) return { why: t('mfg.why.looks_away') };
    return { face: hit.face };
  }
  if (f.type === 'cylinder') {
    if (Math.abs(Math.abs(dot(f.axis.d)) - 1) > 1e-9) return { why: t('mfg.why.round_not_axis') };
    return { face: hit.face };
  }
  return { why: t('mfg.why.face_type', { type: f.type }) };
}
/** 0.11 CAM.3: point this operation's tool square at a picked flat face (the tool looks at the face: its direction is the face's normal). */
function pickDirection(host, hit) {
  const st = study(host), op = opOf(st, S.op), rg = host.regen;
  if (!op || !canTilt(op.type)) { S.pickOrient = false; return; }
  const f = hit.kind === 'face' && hit.face >= 0 ? rg.faces[hit.face] : null;
  if (!f || f.type !== 'plane' || !f.n) { host.status(t('mfg.orient.flat')); return; }
  const A = AXES[st.setup.axis];
  const o = orientFromVector([d(f.n, A.x), d(f.n, A.y), d(f.n, A.z)]);
  edit(host, t('mfg.undo.tool_direction'), (s) => { opOf(s, op.id).orient = o.tilt > 1e-6 ? o : null; });
  S.pickOrient = false;
  host.status(o.tilt > 1e-6 ? t('mfg.orient.set', { tilt: fmt(o.tilt, 3), turn: fmt(o.turn, 3) }) : t('mfg.orient.same'));
  host.renderPanel();
}
/** 0.14 MW.308: the edges that continue edge `first` tangent to it, both ways, until a branch or a corner sharper than TURN_MAX degrees → indices (first included). */
const TURN_MAX = 20;
function tangentChain(rg, first) {
  const es = rg.edges, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const span = Math.max(1, ...es.map((e) => Math.hypot(...sub(e.a, e.b))));
  const tol = 1e-5 * span;
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < tol;
  // the direction of travel a → b at either end of an edge (null for a closed or free-form edge)
  const dirs = (e) => {
    if (e.type === 'line') { const d = nrm(sub(e.b, e.a)); return { a: d, b: d }; }
    if (e.type !== 'circle' || same(e.a, e.b)) return null;
    const u = sub(e.at, e.a), v = sub(e.b, e.a), w = crs(u, v), w2 = dt(w, w);
    if (w2 < 1e-18) return null;
    const x = crs(v, w), y = crs(w, u), c = [0, 1, 2].map((k) => e.a[k] + (dt(u, u) * x[k] + dt(v, v) * y[k]) / (2 * w2)), wn = nrm(w);
    return { a: nrm(crs(wn, sub(e.a, c))), b: nrm(crs(wn, sub(e.b, c))) };
  };
  const D = es.map(dirs);
  if (!D[first]) return [first];
  const have = new Set([first]);
  const grow = (idx, endKey) => {
    // follow from the `endKey` end ('a' or 'b') of edge idx; `out` = the direction leaving the chain there
    let at = es[idx][endKey], out = endKey === 'b' ? D[idx].b : D[idx].a.map((v) => -v);
    for (let guard = 0; guard < 5000; guard++) {
      const near = [];
      es.forEach((e, k) => { if (have.has(k) || !D[k]) return; if (same(e.a, at)) near.push({ k, into: D[k].a, far: 'b' }); else if (same(e.b, at)) near.push({ k, into: D[k].b.map((v) => -v), far: 'a' }); });
      // edges that leave at a sharper angle (a vertical seam, a corner) are not the continuation; two smooth ones are a branch
      const smooth = near.filter((n) => (Math.acos(Math.max(-1, Math.min(1, dt(out, n.into)))) * 180) / Math.PI <= TURN_MAX);
      if (smooth.length !== 1) return;
      const n = smooth[0];
      have.add(n.k); out = n.far === 'b' ? D[n.k].b : D[n.k].a.map((v) => -v); at = es[n.k][n.far];
    }
  };
  grow(first, 'b'); grow(first, 'a');
  return [...have];
}
function togglePick(host, hit, chain = false) {
  const st = study(host), op = opOf(st, S.op);
  if (!op) return;
  const p = pickable(host, op, hit);
  if (p.why) { host.status(p.why); return; }
  const rg = host.regen;
  if (chain && p.edge !== undefined && op.type === 'contour') {
    const picked = tangentChain(rg, p.edge);
    edit(host, t('mfg.undo.pick', { name: op.name }), (s) => {
      const o = opOf(s, op.id);
      delete o.geo.sketch;
      for (const k of picked) {
        const ref = edgeRef(rg.edges[k]), key = [...ref.faces].sort().join('|');
        if (!o.geo.edges.some((e) => [...e.faces].sort().join('|') === key && Math.hypot(e.at[0] - ref.at[0], e.at[1] - ref.at[1], e.at[2] - ref.at[2]) < 1e-3)) o.geo.edges.push(ref);
      }
    });
    host.status(t('mfg.pick.chain_done', { n: picked.length }));
    return;
  }
  edit(host, t('mfg.undo.pick', { name: op.name }), (s) => {
    const o = opOf(s, op.id);
    delete o.geo.sketch;   // faces or edges of the solid in place of the sketch's shapes
    if (p.face !== undefined) {
      const ref = faceRef(rg.faces[p.face]);
      const k = o.geo.faces.findIndex((f) => f.name === ref.name && Math.hypot(f.at[0] - ref.at[0], f.at[1] - ref.at[1], f.at[2] - ref.at[2]) < 1e-3);
      if (k >= 0) o.geo.faces.splice(k, 1); else o.geo.faces.push(ref);
    } else {
      const ref = edgeRef(rg.edges[p.edge]);
      const key = [...ref.faces].sort().join('|');
      const k = o.geo.edges.findIndex((e) => [...e.faces].sort().join('|') === key && Math.hypot(e.at[0] - ref.at[0], e.at[1] - ref.at[1], e.at[2] - ref.at[2]) < 1e-3);
      if (k >= 0) o.geo.edges.splice(k, 1); else o.geo.edges.push(ref);
    }
  });
}
function geoWords(host, op) {
  const rg = host.regen;
  const words = op.geo.faces.map((f) => {
    const x = rg && rg.faces ? rg.faces.find((g) => g.name === f.name) : null;
    if (!x) return t('mfg.geo.gone');
    return x.type === 'cylinder' ? t('mfg.geo.round', { d: fmt(2 * x.r) }) : x.type === 'plane' ? t('mfg.geo.flat') : t('mfg.geo.other', { type: x.type });
  });
  const counts = {};
  for (const w of words) counts[w] = (counts[w] || 0) + 1;
  const out = Object.entries(counts).map(([w, n]) => (n > 1 ? t('mfg.geo.times', { n, what: w }) : w));
  if (op.geo.edges.length) out.push(t('mfg.geo.edges', { n: op.geo.edges.length }));
  if (op.geo.sketch?.loops.length) out.push(t('mfg.sk.shapes', { n: op.geo.sketch.loops.length, name: drawn(host).find((x) => x.id === op.geo.sketch.id)?.name || t('mfg.geo.gone') }));
  return out.length ? out.join(', ') : t('mfg.geo.nothing');
}

// ---------------------------------------------------------------- panel

function kit(host) {
  const { el } = host;
  let uid = 0;
  const id = () => 'pc-m' + Math.random().toString(36).slice(2, 8) + (++uid);
  const field = (label, input) => [el('label', { htmlFor: input.id }, label), input];
  const num = (value, onchange, { min = null, max = null, nullable = false } = {}) => {
    const i = el('input', { type: 'number', className: 'pc-input', id: id(), value: value === null || value === undefined ? '' : fmt(value, 6), step: 'any', inputMode: 'decimal' });
    i.addEventListener('change', () => {
      if (nullable && i.value.trim() === '') { onchange(null); return; }
      const v = Number(i.value);
      if (i.value.trim() === '' || !Number.isFinite(v) || (min !== null && v < min) || (max !== null && v > max)) { host.status(min !== null && max !== null ? t('mfg.num.range', { min, max }) : min !== null ? t('mfg.num.from', { min }) : max !== null ? t('mfg.num.to', { max }) : t('mfg.num.any')); i.value = value === null ? '' : fmt(value, 6); return; }
      onchange(v);
    });
    return i;
  };
  const sel = (options, value, onchange) => {
    const s = el('select', { className: 'pc-select', id: id() }, ...options.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
    s.addEventListener('change', () => onchange(s.value));
    return s;
  };
  const check = (label, value, onchange, extra = {}) => {
    const i = el('input', { type: 'checkbox', checked: !!value, ...extra });
    i.addEventListener('change', () => onchange(i.checked));
    return el('label', { className: 'pc-check span' }, i, label);
  };
  const btn = (label, onclick, cls = 'pc-btn btn-line btn-xs-cc', extra = {}) => el('button', { type: 'button', className: cls, onclick, ...extra }, label);
  return { field, num, sel, check, btn };
}

function renderPanel(host, box) {
  const { el } = host;
  const K = kit(host);
  const st = study(host);
  const tabs = el('div', { className: 'pc-actions', role: 'group', 'aria-label': t('mfg.panel.aria') },
    ...[['ops', t('mfg.tab.ops')], ['setup', t('mfg.tab.setup')], ['tools', t('mfg.tab.tools')], ['cost', t('mfg.tab.cost')]].map(([k, l]) => K.btn(l, () => { S.tab = k; S.picking = false; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc' + (S.tab === k ? ' is-primary' : ''), { 'aria-pressed': String(S.tab === k), dataset: { mtab: k } })));
  box.append(el('div', { className: 'pc-block' }, tabs));
  if (S.tab === 'cost') { renderCost(host, box, K); marks(host); return t('mfg.ws.label'); }   // needs no CAM setup
  if (!st) {
    box.append(el('div', { className: 'pc-block' },
      el('p', { className: 'pc-note' }, t('mfg.intro')),
      el('div', { className: 'pc-actions' }, K.btn(t('mfg.new_setup'), () => { edit(host, t('mfg.undo.new_setup'), () => {}); S.tab = 'setup'; host.renderPanel(); }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { mnew: '1' } }))));
    marks(host);
    return t('mfg.ws.label');
  }
  if (S.tab === 'setup') renderSetup(host, box, st, K);
  else if (S.tab === 'tools') renderTools(host, box, st, K);
  else renderOps(host, box, st, K);
  marks(host);
  return t('mfg.ws.label');
}

/** 0.14 MW.476: the dowel pins in the setup sheet: tool, diameter, depth, the list (X, Y, why one is refused) and add / remove (a pin off the line brings its twin). */
function pinBlock(host, g, st, K, sd) {
  const { el } = host;
  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
  let model = null;
  try { model = host.regen ? machineModel(host.regen, st.setup) : null; } catch { model = null; }
  const set = (label, fn) => edit(host, label, (x) => fn(x.setup.sides));
  const drills = st.tools.filter((x) => x.kind === 'drill');
  const tl = st.tools.find((x) => x.id === sd.pinTool) || drills[0];
  const used = new Set(st.ops.filter((x) => !x.suppressed && x.type !== 'drill').map((x) => x.tool)), tr = Math.max(0, ...st.tools.filter((x) => used.has(x.id)).map((x) => x.d / 2)), pd = pinDiaOf(sd, tl);
  const pins = sd.pins || [];
  g.append(el('p', { className: 'pc-props-sub' }, t('mfg.sides.pins')));
  if (drills.length) { const ps = K.sel(drills.map((x) => [x.id, x.name || ('D' + x.d)]), tl ? tl.id : '', (v) => set(t('mfg.sides.pins'), (q) => { q.pinTool = v; })); ps.dataset.mpintool = '1'; g.append(...K.field(t('mfg.sides.pin_tool'), ps)); }
  const dia = K.num(Number.isFinite(sd.pinDia) ? sd.pinDia : null, (v) => set(t('mfg.sides.pins'), (q) => { if (v === null) delete q.pinDia; else q.pinDia = v; }), { min: 0.1, max: 100, nullable: true }); dia.dataset.mpindia = '1';
  const dep = K.num(sd.pinDepth ?? 6, (v) => set(t('mfg.sides.pins'), (q) => { q.pinDepth = v; }), { min: 0, max: 500 }); dep.dataset.mpindepth = '1';
  g.append(...K.field(t('mfg.sides.pin_dia'), dia), ...K.field(t('mfg.sides.pin_depth'), dep));
  if (tl && Number.isFinite(pd) && Math.abs(pd - tl.d) > 0.01) g.append(el('p', { className: 'pc-note span', dataset: { mpinwarn: '1' } }, t('mfg.sides.pin_tool_size', { pin: pd, tool: tl.d })));
  pins.forEach((p, i) => {
    const why = model ? pinProblem(model, sd, p, tr, pd) : null;
    const move = (k, v) => set(t('mfg.sides.pins'), (q) => {
      const old = q.pins[i].slice(), tw = model ? pinTwin(model, sd, old) : null, j = tw ? q.pins.findIndex((o, n) => n !== i && same(o, tw)) : -1;
      q.pins[i][k] = v;
      if (j >= 0) q.pins[j] = pinTwin(model, sd, q.pins[i]) || q.pins[j];
    });
    const x = K.num(p[0], (v) => move(0, v), { min: -100000, max: 100000 }); x.dataset.mpinx = String(i);
    const y = K.num(p[1], (v) => move(1, v), { min: -100000, max: 100000 }); y.dataset.mpiny = String(i);
    const del = K.btn(t('mfg.sides.pin_del'), () => { set(t('mfg.sides.pin_del'), (q) => { const me = q.pins[i], tw = model ? pinTwin(model, sd, me) : null; q.pins = q.pins.filter((o) => o !== me && !(tw && same(o, tw))); if (!q.pins.length) delete q.pins; }); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mpindel: String(i) } });
    g.append(el('div', { className: 'pc-row', dataset: { mpin: String(i) } }, el('span', {}, t('mfg.sides.pin_n', { n: i + 1 })), x, y, del));
    if (why) g.append(el('p', { className: 'pc-note span', dataset: { mpinwhy: String(i) } }, why));
  });
  g.append(K.btn(t('mfg.sides.pin_add'), () => {
    set(t('mfg.sides.pins'), (q) => {
      if (!model) return;
      const have = q.pins || [];
      const add = !have.length ? proposePins(model, q) : [[model.stock0.min[0] + 10, model.stock0.min[1] + 10]];
      const all = have.slice();
      for (const p of add) { all.push(p); const tw = pinTwin(model, q, p); if (tw && !all.some((o) => same(o, tw))) all.push(tw); }
      q.pins = all;
    });
    host.renderPanel();
  }, 'pc-btn btn-line btn-xs-cc', { dataset: { mpinadd: '1' } }), el('p', { className: 'pc-note span' }, t('mfg.sides.pins_note')));
}
function renderSetup(host, box, st, K) {
  const { el } = host;
  const s = st.setup;
  const set = (label, fn) => edit(host, label, (x) => fn(x.setup));
  const flatJob = sheetJob(host);
  const g = el('div', { className: 'pc-props' },
    el('p', { className: 'pc-props-sub' }, t('mfg.setup.axis_origin')),
    ...K.field(t('mfg.setup.tool_axis'), K.sel(Object.entries(AXES).map(([k, v]) => [k, v.label]), s.axis, (v) => set(t('mfg.undo.tool_axis'), (x) => { x.axis = v; }))),
    ...K.field(t('mfg.setup.origin'), K.sel(Object.keys(ORIGINS).map((k) => [k, originLabel(k)]), s.origin, (v) => set(t('mfg.undo.origin'), (x) => { x.origin = v; }))),
    el('p', { className: 'pc-props-sub' }, t('mfg.stock')),
    ...K.field(t('mfg.setup.shape'), K.sel([['box', t('mfg.setup.box')], ['cylinder', t('mfg.setup.cylinder')]], s.stock.kind, (v) => set(t('mfg.undo.stock_shape'), (x) => { x.stock.kind = v; }))),
    ...K.field(t('mfg.setup.size'), K.sel([['offset', t('mfg.setup.offsets')], ['fixed', t('mfg.setup.fixed')]], s.stock.mode, (v) => set(t('mfg.undo.stock_size'), (x) => { x.stock.mode = v; }))),
  );
  if (flatJob) {
    // 0.14 MW.275: with no solid the tool axis is the sketch's own and the stock is a sheet round its shapes
    const keep = [...g.children].slice(3, 5);
    const thick = K.num(s.stock.thickness, (v) => set(t('mfg.undo.sheet'), (x) => { x.stock.thickness = v; }), { min: 0.01, max: 1000 });
    const margin = K.num(s.stock.margin, (v) => set(t('mfg.undo.sheet'), (x) => { x.stock.margin = v; }), { min: 0, max: 1000 });
    thick.dataset.msheet = 'thickness'; margin.dataset.msheet = 'margin';
    g.replaceChildren(g.children[0], ...keep, el('p', { className: 'pc-props-sub' }, t('mfg.stock')), ...K.field(t('mfg.sk.thickness'), thick), ...K.field(t('mfg.sk.margin'), margin), el('p', { className: 'pc-note span' }, t('mfg.sk.sheet_note')));
  } else if (s.stock.mode === 'offset') g.append(
    ...K.field(t('mfg.setup.side'), (() => { const e = K.num(s.stock.side, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.side = v; }), { min: 0, max: 1000 }); e.dataset.mstockside = '1'; return e; })()),
    ...K.field(t('mfg.setup.top'), K.num(s.stock.top, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.top = v; }), { min: 0, max: 1000 })),
    ...K.field(t('mfg.param.bottom_off'), K.num(s.stock.bottom, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.bottom = v; }), { min: 0, max: 1000 })));
  else {
    if (s.stock.kind === 'cylinder') g.append(...K.field(t('mfg.setup.radius'), K.num(s.stock.r, (v) => set(t('mfg.undo.stock_radius'), (x) => { x.stock.r = v; }), { min: 0.1, max: 2500 })));
    else ['X', 'Y'].forEach((a, i) => g.append(...K.field(t('mfg.setup.axis_size', { axis: a }), K.num(s.stock.size[i], (v) => set(t('mfg.undo.stock_size'), (x) => { x.stock.size[i] = v; }), { min: 0.1, max: 5000 }))));
    g.append(...K.field(t('mfg.setup.axis_size', { axis: 'Z' }), K.num(s.stock.size[2], (v) => set(t('mfg.undo.stock_size'), (x) => { x.stock.size[2] = v; }), { min: 0.1, max: 5000 })),
      ...K.field(t('mfg.setup.above'), K.num(s.stock.top, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.top = v; }), { min: 0, max: 1000 })));
  }
  g.append(
    el('p', { className: 'pc-props-sub' }, t('mfg.setup.material_machine')),
    ...K.field(t('mfg.setup.material'), K.sel(Object.entries(MATERIALS).map(([k, v]) => [k, v.label]), s.material, (v) => set(t('mfg.setup.material'), (x) => { x.material = v; }))),
    ...machinePick(host, s, K, set),
    ...K.field(t('mfg.machine'), (() => { const e = K.sel([['', t('mfg.machine.own')], ...machineList().map((k) => [k, t('mfg.machine.' + k)])], s.machine.preset || '', (v) => set(t('mfg.machine'), (x) => { machineApply(x.machine, v); })); e.dataset.mmachine = '1'; return e; })()),
    el('p', { className: 'pc-note span' }, t('mfg.machine.note')),
    ...K.field(t('mfg.post'), K.sel(postOptions(st), s.machine.post, (v) => choosePost(host, st, v, t('mfg.post')))),
    ...K.field(t('mfg.setup.max_rpm'), K.num(s.machine.maxRpm, (v) => set(t('mfg.undo.spindle'), (x) => { x.machine.maxRpm = v; }), { min: 100, max: 200000 })),
    ...K.field(t('mfg.setup.rapid'), K.num(s.machine.rapid, (v) => set(t('mfg.undo.rapid'), (x) => { x.machine.rapid = v; }), { min: 10, max: 200000 })),
    ...K.field(t('mfg.setup.tool_change'), K.num(s.machine.toolChange, (v) => set(t('mfg.undo.tool_change'), (x) => { x.machine.toolChange = v; }), { min: 0, max: 3600 })),
    ...K.field(t('mfg.setup.kin'), (() => { const e = K.sel(KINEMATICS.map((k) => [k, t('mfg.kin.' + k)]), s.machine.kin || 'none', (v) => set(t('mfg.undo.machine_axes'), (x) => { x.machine.kin = v; })); e.dataset.mkin = '1'; return e; })()),
    ...K.field(t('mfg.setup.coolant'), K.sel([['flood', t('mfg.setup.flood')], ['mist', t('mfg.setup.mist')], ['off', t('mfg.setup.coolant_off')]], s.coolant, (v) => set(t('mfg.setup.coolant'), (x) => { x.coolant = v; }))),
    ...K.field(t('mfg.setup.program'), K.num(s.program, (v) => { if (!Number.isInteger(v)) { host.status(t('mfg.setup.program_whole')); return; } set(t('mfg.setup.program'), (x) => { x.program = v; }); }, { min: 1, max: 9999 })),
  );
  if ((s.machine.kin || 'none') !== 'none') {
    // 0.11 CAM.3: the rotary axes — who carries them, whether the control keeps the tool tip on the path, and where the table turns
    const mc = s.machine, pv = mc.pivot || [0, 0, 0];
    g.append(
      el('p', { className: 'pc-props-sub' }, t('mfg.setup.rotary')),
      ...K.field(t('mfg.setup.rotary_in'), K.sel([['table', t('mfg.setup.rotary_table')], ['head', t('mfg.setup.rotary_head')]], mc.rotaryIn || 'table', (v) => set(t('mfg.undo.machine_axes'), (x) => { x.machine.rotaryIn = v; }))),
      K.check(t('mfg.setup.tcp'), !!mc.tcp, (v) => set(t('mfg.undo.machine_axes'), (x) => { x.machine.tcp = v; }), { dataset: { mtcp: '1' } }));
    if (mc.kin === 'ac' || mc.kin === 'bc') g.append(...K.field(t('mfg.setup.tilt_max'), K.num(mc.tiltMax ?? 110, (v) => set(t('mfg.undo.machine_axes'), (x) => { x.machine.tiltMax = v; }), { min: 0, max: 180 })));
    if (!mc.tcp && (mc.rotaryIn || 'table') === 'table') ['X', 'Y', 'Z'].forEach((a, i) => g.append(...K.field(t('mfg.setup.pivot', { axis: a }), K.num(pv[i], (v) => set(t('mfg.undo.machine_axes'), (x) => { const q = (x.machine.pivot || [0, 0, 0]).slice(); q[i] = v; x.machine.pivot = q; }), { min: -100000, max: 100000 }))));
    g.append(el('p', { className: 'pc-note' }, !mc.tcp && mc.rotaryIn === 'head' ? t('mfg.setup.head_needs_tcp') : t('mfg.setup.rotary_note')));
  }
  if (!flatJob) {   // 0.14 MW.476: cut the part from both sides; written to the file only while on
    const sd = s.sides;
    g.append(el('p', { className: 'pc-props-sub' }, t('mfg.sides.title')),
      K.check(t('mfg.sides.on'), !!sd, (v) => set(t('mfg.sides.title'), (x) => { if (v) x.sides = { about: 'x', split: null, overlap: 0.5 }; else delete x.sides; }), { dataset: { msides: 'on' } }));
    if (sd) {
      const ab = K.sel([['x', 'X'], ['y', 'Y']], sd.about, (v) => set(t('mfg.sides.about'), (x) => { x.sides.about = v; })); ab.dataset.msides = 'about';
      const sp = K.num(sd.split, (v) => set(t('mfg.sides.split'), (x) => { x.sides.split = v; }), { min: 0.01, max: 5000, nullable: true }); sp.dataset.msides = 'split';
      const ov = K.num(sd.overlap, (v) => set(t('mfg.sides.overlap'), (x) => { x.sides.overlap = v; }), { min: 0, max: 50 }); ov.dataset.msides = 'overlap';
      g.append(...K.field(t('mfg.sides.about'), ab), ...K.field(t('mfg.sides.split'), sp), ...K.field(t('mfg.sides.overlap'), ov), el('p', { className: 'pc-note' }, t('mfg.sides.note')));
      pinBlock(host, g, st, K, sd);
    }
  }
  box.append(el('div', { className: 'pc-block' }, g));
  renderMachines(host, box, st, K);   // 0.14 MW.372
  const r = S.result;
  if (r) box.append(el('div', { className: 'pc-block' }, el('dl', { className: 'pc-dl' },
    el('dt', {}, t('mfg.stock')), el('dd', {}, r.stock.kind === 'cylinder' ? `⌀${fmt(2 * r.stock.r)} × ${fmt(r.stock.max[2] - r.stock.min[2])} mm` : `${fmt(r.stock.max[0] - r.stock.min[0])} × ${fmt(r.stock.max[1] - r.stock.min[1])} × ${fmt(r.stock.max[2] - r.stock.min[2])} mm`),   // i18n-ignore: numbers and units
    el('dt', {}, t('mfg.setup.stock_top')), el('dd', {}, 'Z ' + fmt(r.stock.max[2])))));
  box.append(el('div', { className: 'pc-block' }, el('p', { className: 'pc-note' }, t('mfg.setup.note'))));
}

function renderTools(host, box, st, K) {
  const { el } = host;
  const list = el('div', { className: 'pc-list', role: 'listbox', 'aria-label': t('mfg.tab.tools') });
  for (const tl of st.tools) {
    const b = el('button', { type: 'button', className: 'pc-node', role: 'option', 'aria-selected': String(S.tool === tl.id), dataset: { mtool: tl.id }, onclick: () => { S.tool = tl.id; host.renderPanel(); } },
      el('i', { className: 'bi bi-' + (tl.kind === 'drill' ? 'arrow-down-circle' : 'tools'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, `T${tl.number} ${tl.name || describeTool(tl)}`), el('span', { className: 'pc-node-flag' }, ''));   // i18n-ignore: icon class
    list.append(b);
  }
  let kind = 'flat';
  box.append(el('div', { className: 'pc-block' }, list, el('div', { className: 'pc-actions' },
    K.sel(Object.entries(KINDS).map(([k, v]) => [k, v.label]), kind, (v) => { kind = v; }),
    K.btn(t('mfg.tools.add'), () => {
      const id = 'tl' + Date.now().toString(36);
      edit(host, t('mfg.tools.add'), (s) => { const n = Math.max(0, ...s.tools.map((x) => x.number)) + 1; s.tools.push(newTool(kind, { id, number: Math.min(999, n) })); });
      S.tool = id; host.renderPanel();
    }, 'pc-btn btn-line btn-xs-cc', { dataset: { maddtool: '1' } }))));
  renderLibrary(host, box, st, K);
  const tl = st.tools.find((x) => x.id === S.tool);
  if (!tl) { box.append(el('div', { className: 'pc-block' }, el('p', { className: 'pc-note' }, t('mfg.tools.choose', { source: speedsSource() })))); return; }
  const set = (label, fn) => edit(host, label, (s) => {
    const x = s.tools.find((y) => y.id === tl.id), copy = { ...x };
    fn(copy);
    const why = validateTool(copy);
    if (why) { host.status(why); return false; }
    copy.name = copy.name && copy.name !== describeTool(x) ? copy.name : describeTool(copy);
    Object.assign(x, copy);
  });
  const g = el('div', { className: 'pc-props' },
    el('p', { className: 'pc-props-sub' }, KINDS[tl.kind].label),
    ...K.field(t('mfg.tools.number'), K.num(tl.number, (v) => set(t('mfg.undo.tool_number'), (x) => { x.number = v; }), { min: 1, max: 999 })),
    ...K.field(tl.kind === 'groove' ? t('mfg.tools.blade_width') : tl.kind === 'probe' ? t('mfg.tools.ball_d') : tl.kind === 'turn' ? t('mfg.tools.insert_size') : t('mfg.tools.d'), K.num(tl.d, (v) => set(t('mfg.undo.tool_d'), (x) => { x.d = v; }), { min: 0.05, max: 250 })),
    ...K.field(t('mfg.tools.flutes'), K.num(tl.flutes, (v) => set(t('mfg.tools.flutes'), (x) => { x.flutes = v; }), { min: 1, max: 20 })),
    ...K.field(t('mfg.tools.flute_len'), K.num(tl.fluteLen, (v) => set(t('mfg.tools.flute_len'), (x) => { x.fluteLen = v; }), { min: 0.01, max: 500 })));
  if (tl.kind === 'bull') g.append(...K.field(t('mfg.tools.corner'), K.num(tl.cornerR, (v) => set(t('mfg.tools.corner'), (x) => { x.cornerR = v; }), { min: 0, max: 125 })));
  if (tl.kind === 'turn' || tl.kind === 'groove') g.append(...K.field(tl.kind === 'turn' ? t('mfg.tools.nose') : t('mfg.tools.corner'), K.num(tl.cornerR, (v) => set(t('mfg.tools.nose'), (x) => { x.cornerR = v; }), { min: 0, max: 5 })));
  if (tl.kind === 'turn') g.append(
    ...K.field(t('mfg.tools.insert_angle'), K.num(tl.angle, (v) => set(t('mfg.undo.tool_angle'), (x) => { x.angle = v; }), { min: 20, max: 100 })),
    ...K.field(t('mfg.tools.lead'), K.num(tl.lead ?? 93, (v) => set(t('mfg.undo.tool_angle'), (x) => { x.lead = v; }), { min: 45, max: 120 })));
  if (tl.kind === 'drill' || tl.kind === 'chamfer') g.append(...K.field(tl.kind === 'drill' ? t('mfg.tools.point_angle') : t('mfg.tools.included_angle'), K.num(tl.angle, (v) => set(t('mfg.undo.tool_angle'), (x) => { x.angle = v; }), { min: 0, max: 180 })));
  if (tl.kind === 'chamfer') g.append(...K.field(t('mfg.tools.tip'), K.num(tl.tipD, (v) => set(t('mfg.tools.tip'), (x) => { x.tipD = v; }), { min: 0, max: 250 })));
  g.append(...K.field(t('mfg.tools.material'), K.sel([['carbide', t('mfg.tools.carbide')], ['hss', t('mfg.tools.hss')]], tl.material, (v) => set(t('mfg.undo.tool_material'), (x) => { x.material = v; }))),
    el('p', { className: 'pc-props-sub' }, t('mfg.tools.overrides')),
    ...K.field(t('mfg.tools.vc'), K.num(tl.vc, (v) => set(t('mfg.tools.cutting_speed'), (x) => { x.vc = v; }), { min: 0.001, max: 100000, nullable: true })),
    ...K.field(tl.kind === 'drill' || KINDS[tl.kind].lathe ? t('mfg.tools.fpr') : t('mfg.tools.fz'), K.num(tl.fz, (v) => set(t('mfg.tools.chip_load'), (x) => { x.fz = v; }), { min: 0.000001, max: 100, nullable: true })),
    ...K.field(t('mfg.tools.rpm'), K.num(tl.rpm, (v) => set(t('mfg.undo.spindle'), (x) => { x.rpm = v; }), { min: 1, max: 200000, nullable: true })),
    ...K.field(t('mfg.tools.feed_mm'), K.num(tl.feed, (v) => set(t('mfg.feed'), (x) => { x.feed = v; }), { min: 0.1, max: 100000, nullable: true })));
  const sp = speeds(tl, st.setup.material, st.setup.machine);
  box.append(el('div', { className: 'pc-block' }, g),
    el('div', { className: 'pc-block' }, el('dl', { className: 'pc-dl' },
      ...(sp.lathe ? [
        // a lathe tool: a surface speed the control holds (or the tool's own rpm), and a feed per revolution
        el('dt', {}, t('mfg.spindle')), el('dd', {}, sp.css != null ? `${sp.css} m/min (≤ ${sp.maxRpm} rpm)` : `${sp.rpm} rpm`),   // i18n-ignore: numbers and units
        el('dt', {}, t('mfg.op.feed_rev')), el('dd', {}, `${fmt(sp.feed, 3)} mm`)]   // i18n-ignore: numbers and units
      : sp.probe ? [el('dt', {}, t('mfg.op.probe_feed')), el('dd', {}, `${fmt(sp.feed, 1)} mm/min`)]   // i18n-ignore: numbers and units
      : [el('dt', {}, t('mfg.spindle')), el('dd', {}, sp.clamped === 'max' ? t('mfg.tools.rpm_max', { rpm: sp.rpm }) : `${sp.rpm} rpm`),   // i18n-ignore: unit
        el('dt', {}, t('mfg.feed')), el('dd', {}, `${fmt(sp.feed, 1)} mm/min`), el('dt', {}, t('mfg.plunge')), el('dd', {}, `${fmt(sp.plunge, 1)} mm/min`),   // i18n-ignore: numbers and units
        el('dt', {}, t('mfg.tools.cutting_speed')), el('dd', {}, `${fmt(sp.vc, 1)} m/min`), el('dt', {}, tl.kind === 'drill' ? t('mfg.tools.feed_per_rev') : t('mfg.tools.chip_load')), el('dd', {}, `${fmt(sp.fz, 4)} mm`)])),   // i18n-ignore: numbers and units
    el('p', { className: 'pc-note' }, t('mfg.tools.formula', { source: speedsSource() })),
    el('div', { className: 'pc-actions' }, K.btn(t('mfg.tools.delete'), () => {
      const users = st.ops.filter((o) => o.tool === tl.id);
      if (users.length) { host.status(t('mfg.tools.in_use', { n: users.length, names: users.map((o) => o.name).join(', ') })); return; }
      edit(host, t('mfg.tools.delete'), (s) => { s.tools = s.tools.filter((x) => x.id !== tl.id); });
      S.tool = null; host.renderPanel();
    }, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { mdeltool: '1' } }))));
}

function renderOps(host, box, st, K) {
  const { el } = host;
  const r = S.result && S.resultFor ? S.result : null;
  const res = (id) => (r ? r.paths.find((p) => p.op === id) : null);
  if (S.adding) {
    // the toolbar's More button: the other operations by family, to add with one click each
    const blk = el('div', { className: 'pc-block', dataset: { madding: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.add.title')));
    for (const [label, types] of FAMILIES) blk.append(el('p', { className: 'pc-note' }, t(label)),
      el('div', { className: 'pc-actions' }, ...types.map((type) => K.btn(t('mfg.tb.' + type), () => addOp(host, type), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.tb.' + type + '.title'), dataset: { madd: type } }))));
    blk.append(el('div', { className: 'pc-actions' }, K.btn(t('mfg.add.close'), () => { S.adding = false; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { maddclose: '1' } })));
    box.append(blk);
  }
  const list = el('div', { className: 'pc-list', role: 'listbox', 'aria-label': t('mfg.tab.ops') });
  let headed = null;
  st.ops.forEach((o, i) => {
    if (st.setup.sides) { const sdn = o.side === 'b' ? 'b' : 'a'; if (sdn !== headed) { headed = sdn; list.append(el('p', { className: 'pc-props-sub', dataset: { mside: sdn } }, t(sdn === 'b' ? 'mfg.sides.b' : 'mfg.sides.a'))); } }
    const p = res(o.id);
    const flag = o.suppressed ? t('mfg.flag.off') : !p ? (S.busy ? '…' : '') : p.error ? t('mfg.flag.error') : p.sim && p.sim.gouges ? t('mfg.flag.gouges') : p.warnings.length ? t('mfg.flag.note') : t('mfg.flag.moves', { n: p.moves.length });
    const cls = ['pc-node', p && (p.error || (p.sim && p.sim.gouges)) ? 'is-error' : '', p && p.warnings.length ? 'is-warn' : '', o.suppressed ? 'is-off' : ''].join(' ');
    list.append(el('button', { type: 'button', className: cls, role: 'option', 'aria-selected': String(S.op === o.id), dataset: { mop: o.id }, onclick: () => { S.op = o.id; S.picking = false; S.pickOrient = false; host.renderPanel(); if (st.setup.sides) draw(host); } },
      swatch(el, COLORS[i % COLORS.length]),
      el('span', { className: 'pc-node-name' }, o.name), el('span', { className: 'pc-node-flag' }, flag)));
  });
  if (!st.ops.length) list.append(el('p', { className: 'pc-note' }, t('mfg.ops.none')));
  box.append(el('div', { className: 'pc-block' }, list));
  const op = opOf(st, S.op);
  if (op) renderOpEditor(host, box, st, op, res(op.id), K);
  renderProgram(host, box, st, r, K);
}

function renderOpEditor(host, box, st, op, p, K) {
  const { el } = host;
  const i = st.ops.indexOf(op);
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  const g = el('div', { className: 'pc-props' },
    el('p', { className: 'pc-props-sub' }, OP_TYPES[op.type]),
    ...K.field(t('mfg.op.name'), (() => { const n = el('input', { type: 'text', className: 'pc-input', id: 'pc-mname', value: op.name, maxLength: 80 }); n.addEventListener('change', () => set(t('mfg.undo.rename_op'), (o) => { o.name = n.value.trim() || OP_TYPES[op.type]; })); return n; })()),
    ...K.field(t('mfg.op.tool'), K.sel([['', t('mfg.op.choose_a_tool')], ...st.tools.map((t) => [t.id, `T${t.number} ${t.name || describeTool(t)}`])], op.tool || '', (v) => set(t('mfg.undo.op_tool'), (o) => { o.tool = v || null; }))),
  );
  const follows = op.restOf ? opOf(st, op.restOf) : null;
  if (op.restOf) g.append(el('p', { className: 'pc-note span', dataset: { mfollows: '1' } }, follows ? t('mfg.detail.of', { name: follows.name }) : t('mfg.detail.no_main')));
  else if (NEEDS_GEO[op.type]) g.append(el('span', { className: 'k' }, t('mfg.op.geometry')), el('span', { className: 'v' }, geoWords(host, op)));
  else g.append(el('span', { className: 'k' }, t('mfg.op.geometry')), el('span', { className: 'v' }, t('mfg.op.whole_model')));
  if (canTilt(op.type) && !op.restOf && !sheetJob(host)) {
    // 0.11 CAM.3: this operation's own tool direction (tilt from the setup's axis, turn about it); 0 = the setup's axis
    const o = op.orient || { tilt: 0, turn: 0 };
    const tiltIn = K.num(o.tilt, (x) => set(t('mfg.undo.tool_direction'), (q) => { q.orient = x > 0 ? { tilt: x, turn: (q.orient && q.orient.turn) || 0 } : null; }), { min: 0, max: 180 });
    const turnIn = K.num(o.turn, (x) => set(t('mfg.undo.tool_direction'), (q) => { if (q.orient) q.orient.turn = x; }), { min: -360, max: 360 });
    tiltIn.dataset.morient = 'tilt'; turnIn.dataset.morient = 'turn';
    turnIn.disabled = !op.orient;
    g.append(...K.field(t('mfg.op.tilt'), tiltIn), ...K.field(t('mfg.op.turn'), turnIn));
  }
  if (st.setup.sides && !op.restOf) {   // 0.14 MW.476: which side this operation is cut on (only 3-axis milling and drilling can go on side B)
    const sideSel = K.sel([['a', t('mfg.sides.a')], ['b', t('mfg.sides.b')]], op.side === 'b' ? 'b' : 'a', (v) => set(t('mfg.sides.op_side'), (o) => { if (v === 'b') o.side = 'b'; else delete o.side; }));
    sideSel.dataset.mopside = '1';
    g.append(...K.field(t('mfg.sides.op_side'), sideSel));
  }
  const shapes = isFlat(op) && !op.restOf ? renderShapes(host, st, op, K) : null;
  const outlines = op.type === 'contour' && !op.restOf && !op.geo.sketch ? renderOutlines(host, op, p, K) : null;
  if (isFlat(op) && !op.restOf) g.append(...detailField(host, st, op, K));
  const spec = OP_PARAMS[op.type];
  for (const [k, v] of Object.entries(spec)) {
    if (op.restOf && !DETAIL_PARAMS[op.type].includes(k)) continue;
    if ((k === 'angle' && op.type === 'pocket' && op.params.pattern !== 'raster') || (k === 'holes' && op.type === 'contour' && op.geo.sketch)) continue;
    const label = (x) => (x === 'pattern' && op.type === 'pocket' ? t('mfg.param.pocket_pattern') : LABEL_KEYS[x] ? t(LABEL_KEYS[x]) : x);
    if (typeof v === 'boolean') { g.append(K.check(label(k), op.params[k], (x) => set(label(k), (o) => { o.params[k] = x; }), { dataset: { mparam: k } })); continue; }
    let input;
    if (v.length === 1) input = K.num(op.params[k], (x) => set(label(k), (o) => { o.params[k] = x; }), { min: -10000, max: 10000, nullable: true });
    else if (typeof v[0] === 'string') input = K.sel(v.map((c) => [c, choice(k, c)]), op.params[k], (x) => set(label(k), (o) => { o.params[k] = x; }));
    else input = K.num(op.params[k], (x) => { if (k === 'tabs' && !Number.isInteger(x)) { host.status(t('mfg.op.tabs_whole')); return; } set(label(k), (o) => { o.params[k] = x; }); }, { min: v[0], max: v[1] });
    input.dataset.mparam = k;
    g.append(...K.field(label(k), input));
  }
  if (op.type === 'contour' && !op.restOf) {   // 0.14 MW.472: a finish pass, and the tabs' placing (kept in the file only when used)
    const setOpt = (key, x) => set(label2(key), (o) => { if (x > 0) o.params[key] = x; else delete o.params[key]; });
    const label2 = (key) => (key === 'finish' ? t('mfg.param.finish_amount') : t('mfg.param.finish_feed'));
    const fin = K.num(op.params.finish || 0, (x) => setOpt('finish', x), { min: 0, max: 20 });
    const finFeed = K.num(op.params.finishFeed || 0, (x) => setOpt('finishFeed', x), { min: 0, max: 100000 });
    fin.dataset.mparam = 'finish'; finFeed.dataset.mparam = 'finishFeed';
    g.append(...K.field(label2('finish'), fin), ...K.field(label2('finishFeed'), finFeed), ...tabsBlock(host, op, K));
  }
  const acts = el('div', { className: 'pc-actions' });
  if (canTilt(op.type) && !op.restOf && !sheetJob(host)) acts.append(K.btn(S.pickOrient ? t('mfg.orient.cancel') : t('mfg.orient.pick'), () => { S.pickOrient = !S.pickOrient; S.picking = false; host.status(S.pickOrient ? t('mfg.orient.on') : t('mfg.pick.done')); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { title: t('mfg.orient.pick.title'), dataset: { morientpick: '1' } }));
  if (NEEDS_GEO[op.type] && !op.restOf) acts.append(K.btn(S.picking ? t('mfg.pick.done_btn') : t('mfg.pick.btn'), () => { S.picking = !S.picking; host.status(S.picking ? (sheetJob(host) ? t('mfg.sk.pick') : t('mfg.pick.on')) : t('mfg.pick.done')); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc' + (S.picking ? ' is-primary' : ''), { dataset: { mpick: '1' }, 'aria-pressed': String(S.picking) }));
  if (op.type === 'contour' && !op.restOf && op.geo.edges.length && !op.geo.sketch) acts.append(K.btn(t('mfg.pick.chain'), () => {
    const rg = host.regen, last = op.geo.edges[op.geo.edges.length - 1];
    const k = rg && rg.edges ? rg.edges.findIndex((x) => x.key === [...last.faces].sort().join('|') && Math.hypot(x.at[0] - last.at[0], x.at[1] - last.at[1], x.at[2] - last.at[2]) < 1e-3) : -1;
    if (k < 0) { host.status(t('mfg.pick.chain_none')); return; }
    togglePick(host, { kind: 'edge', edge: k }, true); host.renderPanel();
  }, 'pc-btn btn-line btn-xs-cc', { title: t('mfg.pick.chain.title'), dataset: { mchain: '1' } }));
  acts.append(
    K.btn(t('mfg.op.up'), () => edit(host, t('mfg.undo.move_op'), (s) => { if (i === 0) return false; const [x] = s.ops.splice(i, 1); s.ops.splice(i - 1, 0, x); }), 'pc-btn btn-line btn-xs-cc', { disabled: i === 0, dataset: { mup: '1' } }),
    K.btn(t('mfg.op.down'), () => edit(host, t('mfg.undo.move_op'), (s) => { if (i === s.ops.length - 1) return false; const [x] = s.ops.splice(i, 1); s.ops.splice(i + 1, 0, x); }), 'pc-btn btn-line btn-xs-cc', { disabled: i === st.ops.length - 1, dataset: { mdown: '1' } }),
    K.btn(op.suppressed ? t('mfg.op.unsuppress') : t('mfg.op.suppress'), () => set(op.suppressed ? t('mfg.undo.unsuppress') : t('mfg.undo.suppress'), (o) => { o.suppressed = !o.suppressed; }), 'pc-btn btn-line btn-xs-cc', { dataset: { msuppress: '1' } }),
    K.btn(t('mfg.op.delete'), () => { edit(host, t('mfg.undo.delete_op'), (s) => { s.ops = s.ops.filter((o) => o.id !== op.id && o.restOf !== op.id); }); S.op = null; S.picking = false; host.renderPanel(); }, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { mdelete: '1' } }));
  box.append(el('div', { className: 'pc-block' }, ...(shapes ? [shapes] : []), g, ...(outlines ? [outlines] : []), acts));
  if (p) {
    const rows = [];
    if (p.error) rows.push(el('div', { className: 'pc-msg is-error' }, el('p', {}, p.error)));
    for (const w of p.warnings) rows.push(el('div', { className: 'pc-msg is-warn' }, el('p', {}, w)));
    const dl = el('dl', { className: 'pc-dl' });
    const add = (k, v) => { if (v !== '' && v !== null && v !== undefined) dl.append(el('dt', {}, k), el('dd', {}, String(v))); };
    if (p.speeds && p.speeds.lathe) { add(t('mfg.spindle'), p.speeds.css != null ? `${p.speeds.css} m/min (≤ ${p.speeds.maxRpm} rpm)` : p.speeds.rpm + ' rpm'); add(t('mfg.op.feed_rev'), `${fmt(p.speeds.feed, 3)} mm`); }   // i18n-ignore: numbers and units
    else if (p.speeds && p.speeds.probe) add(t('mfg.op.probe_feed'), `${fmt(p.speeds.feed, 1)} mm/min`);   // i18n-ignore: numbers and units
    else if (p.speeds) { add(t('mfg.spindle'), p.speeds.rpm + ' rpm'); add(t('mfg.op.feed_plunge'), `${fmt(p.speeds.feed, 1)} / ${fmt(p.speeds.plunge, 1)} mm/min`); }   // i18n-ignore: numbers and units
    add(t('mfg.op.moves'), p.moves.length);
    if (p.info.holes) add(t('mfg.op.holes'), p.info.holes);
    if (p.info.loops) add(t('mfg.op.loops'), p.info.loops);
    if (p.info.reliefs) add(t('mfg.op.reliefs'), p.info.reliefs);   // 0.13 MW.19
    if (p.info.entries) add(t('mfg.op.entries'), p.info.entries);
    if (p.info.levels) add(t('mfg.op.levels'), p.info.levels);
    if (p.info.passes) add(t('mfg.op.passes'), p.info.passes);
    if (p.info.corners) add(t('mfg.op.corners'), p.info.corners);   // 0.14 MW.275
    if (p.info.plunges) add(t('mfg.op.plunges'), p.info.plunges);
    if (p.info.wallExtra) add(t('mfg.op.wall_extra'), fmt(p.info.wallExtra, 2) + ' mm');
    if (p.info.maxTilt) add(t('mfg.op.max_tilt'), fmt(p.info.maxTilt, 1) + '°');
    if (p.info.cycles) add(t('mfg.op.touch_cycles'), p.info.cycles);
    if (p.kind === 'multi' || p.kind === 'probe') add(t('mfg.op.simulated'), t('mfg.op.not_simulated'));
    else if (p.frame && p.frame.Q) add(t('mfg.op.simulated'), t('mfg.op.own_simulation'));
    if (S.result && S.result.time.perOp[op.id] !== undefined) add(t('mfg.op.time'), time(S.result.time.perOp[op.id]));
    if (p.sim) { add(t('mfg.op.removed'), fmt(p.sim.removed / 1000, 1) + ' cm³'); add(t('mfg.gouges'), p.sim.gouges ? t('mfg.cells', { n: p.sim.gouges }) : t('mfg.none')); if (p.sim.rapidCuts) add(t('mfg.op.rapid_cuts'), p.sim.rapidCuts); }
    box.append(el('div', { className: 'pc-block' }, ...rows, dl));
  }
}

function renderProgram(host, box, st, r, K) {
  const { el } = host;
  const b = el('div', { className: 'pc-block', dataset: { mprogram: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.sim')));
  if (S.busy) b.append(el('p', { className: 'pc-note' }, t('mfg.generating')));
  if (S.error) b.append(el('div', { className: 'pc-msg is-error' }, el('p', {}, S.error)));
  if (r) {
    const rep = r.report, tm = r.time;
    b.append(el('dl', { className: 'pc-dl', dataset: { msummary: '1' } },
      el('dt', {}, t('mfg.sim.cycle')), el('dd', { dataset: { mtime: String(Math.round(tm.seconds)) } }, time(tm.seconds)),
      el('dt', {}, t('mfg.sim.feeds_rapids')), el('dd', {}, `${time(tm.feed)} / ${time(tm.rapid)}`),
      el('dt', {}, t('mfg.sim.tool_changes')), el('dd', {}, String(tm.toolChanges)),
      // 0.14 MW.275: with no solid there is no part to gouge or to have stock left on
      ...(r.sheet ? [] : [el('dt', {}, t('mfg.gouges')), el('dd', { dataset: { mgouges: String(rep.gouges) } }, rep.gouges ? t('mfg.sim.gouges', { n: rep.gouges, depth: fmt(rep.deepest) }) : t('mfg.none')),
        el('dt', {}, t('mfg.sim.left')), el('dd', {}, t('mfg.sim.left_v', { volume: fmt(rep.remaining / 1000, 1), thick: fmt(rep.maxLeft) }))])),
    ...(r.sheet ? [el('p', { className: 'pc-note', dataset: { msheetsim: '1' } }, t('mfg.sk.sheet_sim'))] : []),
    el('p', { className: 'pc-note' }, t('mfg.sim.note', { cell: fmt(rep.cell), nx: rep.nx, ny: rep.ny, tolv: fmt(rep.tolV), tollat: fmt(rep.tolLat), rapid: tm.rapidRate, change: tm.toolChangeTime })));
    const all = segs(host);
    const slider = el('input', { type: 'range', min: '0', max: String(all.length), step: '1', value: String(Math.min(S.play, all.length)), className: 'pc-range', id: 'pc-mplay', 'aria-label': t('mfg.sim.playback'), dataset: { mplay: '1' } });
    const where = el('p', { className: 'pc-note', dataset: { mwhere: '1' } });
    const say = () => {
      const k = Number(slider.value);
      if (!k) { where.textContent = t('mfg.sim.play_hint', { n: all.length }); return; }
      const s = all[k - 1], o = opOf(S.resultFor, s.op);
      where.textContent = t('mfg.sim.segment', { k, n: all.length, name: o ? o.name : '', move: t(s.k === 'rapid' ? 'mfg.sim.move.rapid' : s.k === 'arc' ? 'mfg.sim.move.arc' : 'mfg.sim.move.feed'), x: fmt(s.b[0]), y: fmt(s.b[1]), z: fmt(s.b[2]) });
    };
    b.append(K.btn(t('mfg.simwin.open'), () => openSim(host), 'pc-btn btn-line btn-xs-cc', { dataset: { msimwinOpen: '1' }, title: t('mfg.simwin.open.title') }));
    const fbtn = K.btn(t('mfg.sim.finished_show'), () => { S.finished = !S.finished; S.play = S.finished ? all.length : S.play; fbtn.setAttribute('aria-pressed', String(S.finished)); fnote.hidden = !S.finished; draw(host); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mfinished: '1' }, 'aria-pressed': String(S.finished) });
    const fnote = el('p', { className: 'pc-note', dataset: { mfinishednote: '1' } }, t('mfg.sim.finished_note'));
    const atEnd = () => Number(slider.value) >= all.length && all.length > 0 && cutViews().length > 0;
    const showEnd = () => { fbtn.hidden = !atEnd(); fnote.hidden = !S.finished; };
    slider.addEventListener('input', () => { S.play = Number(slider.value); if (S.finished) { S.finished = false; fbtn.setAttribute('aria-pressed', 'false'); draw(host); } showEnd(); say(); drawTool(host); });
    say();
    showEnd();
    b.append(el('div', { className: 'pc-props' }, ...K.field(t('mfg.sim.playback'), slider)), where, fbtn, fnote,
      el('div', { className: 'pc-checks' },
        K.check(t('mfg.sim.show_paths'), S.showPaths, (v) => { S.showPaths = v; draw(host); }, { dataset: { mshowpaths: '1' } }),
        K.check(t('mfg.sim.show_stock'), S.showStock, (v) => { S.showStock = v; draw(host); host.renderPanel(); }, { dataset: { mshowstock: '1' } })),
      ...(S.showStock && !r.sheet ? [legend(el)] : []));
  } else if (!S.busy && !S.error) b.append(el('p', { className: 'pc-note' }, st.ops.length ? t('mfg.sim.appear') : t('mfg.sim.add_op')));
  if (r) renderTravel(host, b, st, r, K);   // 0.14 MW.372
  box.append(b);
  const pb = el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub' }, t('mfg.post')),
    el('div', { className: 'pc-props' }, ...K.field(t('mfg.control'), K.sel(postOptions(st), st.setup.machine.post, (v) => choosePost(host, st, v, t('mfg.post'))))),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.post.edit'), () => editSelectedPost(host, st), 'pc-btn btn-line btn-xs-cc', { dataset: { mpostedit: '1' } }),
      K.btn(t('mfg.post.new'), () => runPostEditor(host, st, { text: blankPost(freshPostId(st, 'my-post'), t('mfg.post.new_name')), isNew: true }), 'pc-btn btn-line btn-xs-cc', { dataset: { mpostnew: '1' } }),
      K.btn(t('mfg.post.import'), () => pickFile(host, '.cpost,.txt,text/plain', async (f) => {
        try { runPostEditor(host, st, { text: await readPostFile(f), isNew: true }); } catch (e) { host.status(e.message, true); }
      }), 'pc-btn btn-line btn-xs-cc', { dataset: { mpostimport: '1' } })),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.download_gcode'), () => doPost(host), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: !r, dataset: { mpost: '1' } }),
      ...(machinesReady() ? [K.btn(t('mfg.send'), () => doPost(host, true), 'pc-btn btn-line btn-xs-cc', { disabled: !r, dataset: { msend: '1' }, title: t('mfg.send.title') })] : []),   // 0.8 EG.40: Studio's machines (upload only)
      K.btn(t('mfg.toolpath_csv'), () => { const pg = program(host); if (pg) host.downloadBlob(baseName(host) + '-toolpath.csv', new Blob([toolpathCsv(pg)], { type: 'text/csv' }), 'text/csv'); }, 'pc-btn btn-line btn-xs-cc', { disabled: !r }),
      K.btn(t('mfg.toolpath_json'), () => { const pg = program(host); if (pg) host.downloadBlob(baseName(host) + '-toolpath.json', new Blob([toolpathJson(pg)], { type: 'application/json' }), 'application/json'); }, 'pc-btn btn-line btn-xs-cc', { disabled: !r })),
    // 0.9.1 FIX-091-EXACT-STEP: the part as an exact solid in this setup's work coordinates, for the shop's own CAM or checker
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.step_work'), () => doStepWork(host), 'pc-btn btn-line btn-xs-cc', { disabled: !host.regen?.mesh, dataset: { mstep: '1' }, title: t('mfg.step_work.title') })),
    el('p', { className: 'pc-note' }, t('mfg.lab_note')));
  box.append(pb);
}
/** The key to the stock colours (cam-sim.js colorAt): the same five colours the view uses. */
function legend(el) {
  const rgb = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
  const css = (n, o) => { for (const [k, v] of Object.entries(o)) n.style.setProperty(k, v); return n; };
  const row = (c, text) => css(el('li', {}, swatch(el, rgb(c)), el('span', {}, text)), { display: 'flex', gap: '.4rem', 'align-items': 'center' });
  return css(el('ul', { className: 'pc-note', dataset: { mlegend: '1' } },
    row(ON_RGB, t('mfg.legend.on')), row(GOUGE_RGB, t('mfg.legend.cut')), row(THIN_RGB, t('mfg.legend.thin')), row(MID_RGB, t('mfg.legend.more')), row(STOCK_RGB, t('mfg.legend.stock'))), { 'list-style': 'none', margin: '.25rem 0 0', padding: '0' });
}
function swatch(el, c) {
  const sw = el('span', { 'aria-hidden': 'true' });
  for (const [k, v] of [['display', 'inline-block'], ['width', '.7rem'], ['height', '.7rem'], ['border-radius', '2px'], ['flex', 'none'], ['background', c]]) sw.style.setProperty(k, v);
  return sw;
}
// ---------------------------------------------------------------- posts of one's own (cam-postdef.js)

const postTitle = (p) => { try { return parsePost(p.text).name; } catch { return p.id; } };
/** The Control list: the three built-in posts, then the study's own. */
const postOptions = (st) => [...Object.keys(POSTS).map((k) => [k, POSTS[k]]), ...(st.posts || []).map((p) => ['custom:' + p.id, postTitle(p)])];
/** Another post for the program: a lathe post on a mill (or a mill post on a lathe) from the machine chosen in Setup is refused in words. */
function choosePost(host, st, key, label) {
  const m = st.setup.machine;
  let isLathe = false;
  try { isLathe = !!resolvePost(key, st.posts || []).lathe; } catch { /* a post that cannot be read is refused when it runs */ }
  const code = machinePostCode(m.preset, isLathe);
  if (code) { host.status(t(code, { post: postName(st, key), machine: t('mfg.machine.' + m.preset) }), true); host.renderPanel(); return; }
  edit(host, label, (s) => { s.setup.machine.post = key; });
}
const postName = (st, key) => { const o = postOptions(st).find(([k]) => k === key); return o ? o[1] : key; };
function freshPostId(st, base) {
  const used = new Set((st.posts || []).map((p) => p.id));
  let id = base, n = 2;
  while (used.has(id)) id = base + '-' + n++;
  return id;
}
function pickFile(host, accept, onFile) {
  const input = host.el('input', { type: 'file', accept });
  input.hidden = true;
  input.addEventListener('change', () => { const f = input.files && input.files[0]; input.remove(); if (f) onFile(f); });
  document.body.append(input);
  input.click();
}
async function runPostEditor(host, st, { text, isNew, oldId = null }) {
  await openPostEditor(host, {
    text, isNew, program: program(host),
    exists: (id) => (st.posts || []).some((p) => p.id === id),
    onSave: (txt) => {
      const def = parsePost(txt);
      if (!oldId && (st.posts || []).length >= POST_LIMITS.count) { host.status(t('mfg.post.too_many', { n: POST_LIMITS.count }), true); return false; }
      edit(host, t('mfg.undo.post_save'), (s) => {
        s.posts = s.posts || [];
        const k = oldId ? s.posts.findIndex((p) => p.id === oldId) : -1, rec = { id: def.id, text: txt };
        if (k >= 0) s.posts[k] = rec; else s.posts.push(rec);
        if (!oldId || s.setup.machine.post === 'custom:' + oldId) s.setup.machine.post = 'custom:' + def.id;
      });
      host.status(t('mfg.post.saved', { name: def.name }));
      return true;
    },
    onDelete: oldId ? () => {
      edit(host, t('mfg.undo.post_delete'), (s) => { s.posts = (s.posts || []).filter((p) => p.id !== oldId); if (s.setup.machine.post === 'custom:' + oldId) s.setup.machine.post = 'grbl'; });
      return true;
    } : null,
  });
  host.renderPanel();
}
function editSelectedPost(host, st) {
  const key = st.setup.machine.post;
  const own = key.startsWith('custom:') ? (st.posts || []).find((p) => 'custom:' + p.id === key) : null;
  if (own) runPostEditor(host, st, { text: own.text, isNew: false, oldId: own.id });
  else runPostEditor(host, st, { text: postCopy(key, freshPostId(st, 'my-' + key), t('mfg.post.copy_name', { name: POSTS[key] })), isNew: true });
}

// ---------------------------------------------------------------- 0.14 MW.372: machines saved by name

const machineChoices = () => [...savedMachines().map((m) => ({ key: 's:' + m.name, def: m })), ...EXAMPLES().map((m, i) => ({ key: 'e:' + i, def: m }))];
/** Setup: the Machine list (above the fields it fills), what was typed over it, and where the work origin sits in the machine. */
function machinePick(host, s, K, set) {
  const { el } = host;
  const all = machineChoices(), cur = s.machine.def || null;
  const hit = cur ? all.find((c) => JSON.stringify(c.def) === JSON.stringify(cur)) || all.find((c) => c.def.name === cur.name) : null;
  const opts = [['', t('mfg.mach.none')], ...(cur && !hit ? [['p', t('mfg.mach.in_part', { name: cur.name })]] : []), ...all.map((c) => [c.key, c.def.name + (c.key[0] === 'e' ? ' ' + t('mfg.mach.example_tag') : '')])];
  const sel = K.sel(opts, cur ? (hit ? hit.key : 'p') : '', (v) => {
    if (v === 'p') return;
    const c = all.find((x) => x.key === v);
    set(t('mfg.mach.pick'), (x) => { applyMachineDef(x.machine, c ? c.def : null); });
    host.renderPanel();
  });
  sel.dataset.mmachpick = '1';
  const out = [...K.field(t('mfg.mach.pick'), sel)];
  if (!cur) { out.push(el('p', { className: 'pc-note span' }, t('mfg.mach.pick_note'))); return out; }
  const ch = changedFromMachine(s.machine);
  out.push(el('p', { className: 'pc-note span', dataset: { mmachchanged: ch.join(',') } }, ch.length ? t('mfg.mach.changed', { list: ch.map((k) => t('mfg.mach.f.' + k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()))).join(', ') }) : t('mfg.mach.pick_filled')));
  const at = workOriginAt(cur, s.machine);
  out.push(el('p', { className: 'pc-props-sub span' }, t('mfg.mach.origin_at')));
  ['X', 'Y', 'Z'].forEach((a, i) => { const e = K.num(at[i], (v) => set(t('mfg.mach.origin_at'), (x) => { const q = workOriginAt(x.machine.def, x.machine).slice(); q[i] = v; x.machine.at = q; }), { min: -100000, max: 100000, nullable: true }); e.dataset.mmachat = a; out.push(...K.field(t('mfg.mach.origin_axis', { axis: a }), e)); });
  out.push(el('p', { className: 'pc-note span' }, t('mfg.mach.origin_note', { x: fmt(cur.travel[0]), y: fmt(cur.travel[1]), z: fmt(cur.travel[2]) })));
  return out;
}

/** Setup: my machines (New, Copy, Edit, Delete, to and from a file) and the editor of the one being made. */
function renderMachines(host, box, st, K) {
  const { el } = host;
  const M = S.mach, mine = savedMachines();
  if (!mine.some((m) => m.name === M.pick)) M.pick = mine.length ? mine[0].name : '';
  const open = (def, old) => { M.draft = JSON.parse(JSON.stringify(def)); M.old = old; host.renderPanel(); };
  const list = K.sel(mine.length ? mine.map((m) => [m.name, m.name]) : [['', t('mfg.mach.empty')]], M.pick, (v) => { M.pick = v; });
  list.dataset.mmachlist = '1';
  const cur = () => mine.find((m) => m.name === M.pick);
  const blk = el('div', { className: 'pc-block', dataset: { mmachines: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.mach.title')), el('p', { className: 'pc-note' }, t('mfg.mach.note')),
    el('div', { className: 'pc-props' }, ...K.field(t('mfg.mach.mine'), list)),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.mach.new'), () => open(newMachineDef({ name: t('mfg.mach.new_name') }), ''), 'pc-btn btn-line btn-xs-cc', { dataset: { mmachnew: '1' } }),
      K.btn(t('mfg.mach.copy'), () => { const m = cur(); if (m) open({ ...m, name: t('mfg.mach.copy_name', { name: m.name }) }, ''); }, 'pc-btn btn-line btn-xs-cc', { disabled: !mine.length, dataset: { mmachcopy: '1' } }),
      K.btn(t('mfg.mach.edit'), () => { const m = cur(); if (m) open(m, m.name); }, 'pc-btn btn-line btn-xs-cc', { disabled: !mine.length, dataset: { mmachedit: '1' } }),
      K.btn(t('mfg.mach.delete'), () => { if (M.pick && removeMachine(M.pick)) { host.status(t('mfg.mach.deleted', { name: M.pick })); host.renderPanel(); } }, 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: !mine.length, dataset: { mmachdelete: '1' } })),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.mach.export'), () => host.downloadBlob(baseName(host) + '-machines.json', new Blob([exportMachines(mine, baseName(host))], { type: 'application/json' }), 'application/json'), 'pc-btn btn-line btn-xs-cc', { disabled: !mine.length, dataset: { mmachexport: '1' } }),
      K.btn(t('mfg.mach.import'), () => pickFile(host, '.json,application/json', async (f) => {
        try { const r = saveMachines(readMachines(await f.text())); host.status(r.ok ? t('mfg.mach.loaded', { added: r.added, replaced: r.replaced }) : t('mfg.lib.no_storage'), !r.ok); host.renderPanel(); } catch (e) { host.status(e.message, true); }
      }), 'pc-btn btn-line btn-xs-cc', { dataset: { mmachimport: '1' } })));
  box.append(blk);
  const d = M.draft;
  if (!d) return;
  const n = (v, f, o) => { const e = K.num(v, f, o); return e; };
  const g = el('div', { className: 'pc-props', dataset: { mmachdraft: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.mach.editor')));
  const nm = el('input', { type: 'text', className: 'pc-input', id: 'pc-mmname', value: d.name, maxLength: 60 }); nm.addEventListener('change', () => { d.name = nm.value; }); nm.dataset.mmachname = '1';
  g.append(...K.field(t('mfg.mach.name'), nm),
    ...K.field(t('mfg.mach.kind'), K.sel(MACHINE_KINDS.map((k) => [k, t('mfg.mach.kind.' + k)]), d.kind, (v) => { d.kind = v; })));
  ['X', 'Y', 'Z'].forEach((a, i) => { const e = n(d.travel[i], (v) => { d.travel[i] = v; }, { min: 0.1, max: 100000 }); e.dataset.mmachtravel = a; g.append(...K.field(t('mfg.mach.travel_axis', { axis: a }), e)); });
  const f = (key, label, min, max, dk) => { const e = n(d[key], (v) => { d[key] = v; }, { min, max }); e.dataset.mmachf = key; g.append(...K.field(label, e)); };
  f('rpmMax', t('mfg.mach.rpm'), 100, 200000); f('rapid', t('mfg.mach.rapid'), 10, 200000); f('feedMax', t('mfg.mach.feed'), 1, 200000); f('toolChange', t('mfg.mach.tool_change'), 0, 3600); f('pockets', t('mfg.mach.pockets'), 0, 999);
  const kinSel = K.sel(KINEMATICS.map((k) => [k, t('mfg.kin.' + k)]), d.kin, (v) => { d.kin = v; host.renderPanel(); }); kinSel.dataset.mmachkin = '1';
  g.append(...K.field(t('mfg.setup.kin'), kinSel));
  if (d.kin !== 'none') {
    g.append(...K.field(t('mfg.setup.rotary_in'), K.sel([['table', t('mfg.setup.rotary_table')], ['head', t('mfg.setup.rotary_head')]], d.rotaryIn, (v) => { d.rotaryIn = v; })));
    for (const a of d.kin.split('')) for (const [j, w] of [[0, 'min'], [1, 'max']]) { const e = n(d.rotary[a][j], (v) => { d.rotary[a][j] = v; }, { min: -3600, max: 3600 }); e.dataset.mmachrot = a + w; g.append(...K.field(t('mfg.mach.rot_' + w, { axis: a.toUpperCase() }), e)); }
  }
  g.append(...K.field(t('mfg.post'), K.sel(Object.keys(POSTS).filter((k) => !k.startsWith('custom:')).map((k) => [k, POSTS[k]]), d.post, (v) => { d.post = v; })));
  const note = el('input', { type: 'text', className: 'pc-input', id: 'pc-mmnote', value: d.note || '', maxLength: 300 }); note.addEventListener('change', () => { d.note = note.value; });
  g.append(...K.field(t('mfg.mach.note_field'), note),
    el('div', { className: 'pc-actions span' },
      K.btn(t('mfg.mach.save'), () => {
        try {
          nm.dispatchEvent(new Event('change')); note.dispatchEvent(new Event('change'));
          const def = readMachineDef(d);
          if (!saveMachine(def, M.old)) { host.status(t('mfg.lib.no_storage'), true); return; }
          host.status(t('mfg.mach.saved', { name: def.name })); M.pick = def.name; M.draft = null; host.renderPanel();
        } catch (e) { host.status(e.message, true); }
      }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { mmachsave: '1' } }),
      K.btn(t('mfg.mach.cancel'), () => { M.draft = null; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mmachcancel: '1' } })));
  box.append(el('div', { className: 'pc-block' }, g));
}

/** The program's travel check as lines under the simulation; a line puts the playback on the first offending move. */
function renderTravel(host, b, st, r, K) {
  const { el } = host;
  if (!st.setup.machine.def) return;
  const pg = program(host);
  if (!pg) return;
  const lines = travelCheck(pg.paths, st.setup, pg.model.stock), all = segs(host), nameOf = (id) => (opOf(st, id) || {}).name || id;
  const words = (l) => l.kind === 'travel' ? t('mfg.mach.chk.travel', { op: nameOf(l.op), axis: l.axis, by: fmt(l.by, 2), side: t('mfg.mach.chk.side_' + l.side) })
    : l.kind === 'rotary' ? t('mfg.mach.chk.rotary', { op: nameOf(l.op), axis: l.axis, by: fmt(l.by, 1), angle: fmt(l.angle, 1), side: t('mfg.mach.chk.side_' + l.side) })
    : l.kind === 'pockets' ? t('mfg.mach.chk.pockets', { op: nameOf(l.op), tool: l.tool, n: l.pockets })
    : l.kind === 'feed' ? t('mfg.mach.chk.feed', { op: nameOf(l.op), feed: fmt(l.feed, 0), max: fmt(l.max, 0) })
    : t('mfg.mach.chk.rpm', { op: nameOf(l.op), rpm: fmt(l.rpm, 0) });
  const box = el('div', { dataset: { mtravel: String(lines.length) } }, el('p', { className: 'pc-props-sub' }, t('mfg.mach.chk.title', { name: st.setup.machine.def.name })));
  if (!lines.length) box.append(el('p', { className: 'pc-note', dataset: { mtravelok: '1' } }, t('mfg.mach.chk.ok')));
  else lines.forEach((l) => box.append(el('button', { type: 'button', className: 'pc-node is-warn', dataset: { mtravelline: l.kind, mtravelseg: String(l.seg) }, onclick: () => { S.play = Math.min(all.length, l.seg + 1); S.finished = false; host.renderPanel(); draw(host); } }, el('span', { className: 'pc-node-name' }, words(l)))));
  b.append(box);
}

// ---------------------------------------------------------------- tool library: mine (in the browser) and files

function renderLibrary(host, box, st, K) {
  const { el } = host;
  const saved = savedLibrary();
  const tl = st.tools.find((x) => x.id === S.tool);
  let pick = saved.length ? '0' : '';
  const say = (m) => host.status(t('mfg.lib.merged', { added: m.added.length, skipped: m.skipped.length }) + (m.renumbered.length ? ' ' + t('mfg.lib.renumbered', { list: m.renumbered.map((r) => `${r.name}: T${r.from} → T${r.to}`).join(', ') }) : ''));
  const bring = (incoming, label) => {
    let m;
    try { m = mergeTools(st.tools, incoming); } catch (e) { host.status(e.message, true); return; }
    if (m.added.length) edit(host, label, (s) => { s.tools = mergeTools(s.tools, incoming).tools; });
    say(m);
    host.renderPanel();
  };
  const list = K.sel(saved.length ? saved.map((x, i) => [String(i), `T${x.number} ${x.name || describeTool(x)}`]) : [['', t('mfg.lib.empty')]], pick, (v) => { pick = v; });
  list.dataset.mlibList = '1';
  box.append(el('div', { className: 'pc-block', dataset: { mlibrary: '1' } },
    el('p', { className: 'pc-props-sub' }, t('mfg.lib.title')),
    el('p', { className: 'pc-note' }, t('mfg.lib.note')),
    el('div', { className: 'pc-props' }, ...K.field(t('mfg.lib.mine'), list)),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.lib.add_to_part'), () => { const x = saved[Number(pick)]; if (x) bring([x], t('mfg.lib.add_to_part')); }, 'pc-btn btn-line btn-xs-cc', { disabled: !saved.length, dataset: { mlibadd: '1' } }),
      K.btn(t('mfg.lib.remove'), () => { if (pick !== '' && removeFromLibrary(Number(pick))) { host.status(t('mfg.lib.removed')); host.renderPanel(); } }, 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: !saved.length, dataset: { mlibremove: '1' } })),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.lib.save_tool'), () => { if (!tl) return; const r = saveToLibrary([tl]); host.status(r.ok ? t('mfg.lib.saved', { added: r.added.length, skipped: r.skipped.length }) : t('mfg.lib.no_storage'), !r.ok); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { disabled: !tl, dataset: { mlibsave: '1' } }),
      K.btn(t('mfg.lib.save_all'), () => { const r = saveToLibrary(st.tools); host.status(r.ok ? t('mfg.lib.saved', { added: r.added.length, skipped: r.skipped.length }) : t('mfg.lib.no_storage'), !r.ok); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mlibsaveall: '1' } })),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.lib.export'), () => host.downloadBlob(baseName(host) + '-tools.json', new Blob([exportLibrary(st.tools, baseName(host))], { type: 'application/json' }), 'application/json'), 'pc-btn btn-line btn-xs-cc', { dataset: { mlibexport: '1' } }),
      K.btn(t('mfg.lib.import'), () => pickFile(host, '.json,application/json', async (f) => {
        try { bring(readLibrary(await f.text()), t('mfg.lib.import')); } catch (e) { host.status(e.message, true); }
      }), 'pc-btn btn-line btn-xs-cc', { dataset: { mlibimport: '1' } }))));
}

/** The part as exact STEP (step-exact.js) with the origin at the setup's work origin and Z along the tool axis. */
async function doStepWork(host) {
  const rg = host.regen;
  if (!rg?.mesh) { host.status(t('mfg.no_solid'), true); return; }
  try {
    const st = study(host), model = machineModel(rg, st.setup);
    const SE = await import('./step-exact.js');
    const out = SE.stepExact(rg, host.part.name || 'Part', { map: model.toM, segments: host.part.resolution || 64 });   // i18n-ignore: the solid's name in the file
    const name = baseName(host) + '-work.step';
    host.downloadBlob(name, new Blob([out.text], { type: 'model/step' }), 'model/step');
    host.status(t(out.counts.faceted ? 'mfg.step_work.done_part' : 'mfg.step_work.done', { file: name, origin: originLabel(st.setup.origin), faces: out.counts.faces, exact: out.counts.exact, faceted: out.counts.faceted }));
  } catch (e) { host.status(t('mfg.step_work.failed', { error: e.code === 'open' ? t('app.export.step_open') : e.message }), true); }
}
const baseName = (host) => String(host.part.name || 'Part').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'Part';   // i18n-ignore: file name
// 0.8 EG.40 (part_PART_3): "Send to a machine…". Studio's desktop shell offers `window.ccSendToMachine({ app, kind, files: [{ name, bytes }], note })
// → Promise<{ ok, sent, cancelled?, error? }>` (studio_PART_3's dialog, the same one DetailCraft calls) over the bridge `cadcraftDesktop.machines`; without
// both the button is not shown. The program is uploaded, never started from here (the owner's rule: no remote start of a cutting tool).
const machinesReady = () => typeof window !== 'undefined' && !!(window.ccSendToMachine && window.cadcraftDesktop && window.cadcraftDesktop.machines);
async function sendProgram(host, name, text) {
  if (!machinesReady()) { host.status(t('mfg.send.none'), true); return; }
  try {
    const r = await window.ccSendToMachine({ app: 'partcraft', kind: 'gcode', files: [{ name, bytes: new TextEncoder().encode(text) }], note: host.part.name || '' });
    if (r && r.ok) host.status(t('mfg.send.done', { name }));
    else if (r && r.cancelled) host.status(t('mfg.send.cancelled'));
    else host.status(t('mfg.send.failed', { error: String((r && r.error) || '') }), true);
  } catch (err) { host.status(t('mfg.send.failed', { error: String(err && err.message || err) }), true); }
}
function doPost(host, send = false) {
  const pg = program(host);
  if (!pg) { host.status(t('mfg.make_first')); return; }
  const bad = pg.paths.filter((p) => p.error);
  if (bad.length) host.status(t('mfg.post.left_out', { n: bad.length, names: bad.map((p) => p.op.name).join(', ') }), true);
  // the control and the study's own posts are read now, not from the study the toolpaths were last made from: they do not change the toolpaths
  const cur = study(host) || S.resultFor;
  const kind = cur.setup.machine.post;
  let out, outs = null;
  // a post can refuse a program (a tilted tool on a 3-axis machine, a turning program in a milling post): say why
  try { if (cur.setup.sides) outs = postSides(pg, { post: kind, name: host.part.name || 'Part', posts: cur.posts || [] }); out = outs ? outs[0] : post(pg, { post: kind, name: host.part.name || 'Part', posts: cur.posts || [] }); } catch (e) { host.status(t('mfg.post.refused', { why: e && e.message ? e.message : String(e) }), true); return; }   // i18n-ignore: program name in the G-code
  // 0.9 D8.13: the posted program, for the Factory floor add-on's job queue (it listens; nothing happens when it is off)
  if (!outs) try { window.dispatchEvent(new CustomEvent('cc-cam-posted', { detail: { app: 'partcraft', file: `${baseName(host)}.${out.ext}`, text: out.text, post: kind, postName: postName(cur, kind), part: host.part.name || '' } })); } catch { /* no window (tests) */ }
  if (outs) {   // 0.14 MW.476: one file for each side
    for (const o of outs) {
      const fname = `${baseName(host)}${o.suffix}.${o.ext}`;
      try { window.dispatchEvent(new CustomEvent('cc-cam-posted', { detail: { app: 'partcraft', file: fname, text: o.text, post: kind, postName: postName(cur, kind), part: host.part.name || '' } })); } catch { /* no window (tests) */ }
      if (send) sendProgram(host, fname, o.text); else host.downloadBlob(fname, new Blob([o.text], { type: 'text/plain' }), 'text/plain');
    }
    if (!send && !bad.length) host.status(t('mfg.post.done', { post: postName(cur, kind) }));
    return;
  }
  if (send) { sendProgram(host, `${baseName(host)}.${out.ext}`, out.text); return; }
  host.downloadBlob(`${baseName(host)}.${out.ext}`, new Blob([out.text], { type: 'text/plain' }), 'text/plain');
  if (!bad.length) host.status(t('mfg.post.done', { post: postName(cur, kind) }));
}

// ---------------------------------------------------------------- registration

// Labels, blurb and titles go in as language-file keys (they pass registerWorkspace's checks) and are then turned into
// getters on the stored definition, so t() runs when the toolbar or switcher is drawn, never at import.
function lazyLabels(ws) {
  const lazy = (o, f) => { const key = o[f]; Object.defineProperty(o, f, { get: () => t(key), enumerable: true, configurable: true }); };
  lazy(ws, 'label'); if (ws.blurb !== undefined) lazy(ws, 'blurb');
  for (const g of ws.groups) { lazy(g, 'label'); for (const it of g.items) { lazy(it, 'label'); lazy(it, 'title'); } }
  return ws;
}

lazyLabels(registerWorkspace({
  id: 'manufacture',
  label: 'mfg.ws.label',
  icon: 'gear-wide-connected',
  blurb: 'mfg.ws.blurb',
  groups: [
    { label: 'mfg.tb.ops', items: [
      { cmd: 'manufacture-face', icon: 'border-top', label: 'mfg.tb.face', title: 'mfg.tb.face.title' },
      { cmd: 'manufacture-pocket', icon: 'bounding-box-circles', label: 'mfg.tb.pocket', title: 'mfg.tb.pocket.title' },
      { cmd: 'manufacture-adaptive', icon: 'tornado', label: 'cam.adaptive.label', title: 'cam.adaptive.title' },
      { cmd: 'manufacture-contour', icon: 'bezier2', label: 'mfg.tb.contour', title: 'mfg.tb.contour.title' },
      { cmd: 'manufacture-drill', icon: 'record-circle', label: 'mfg.tb.drill', title: 'mfg.tb.drill.title' },
      { cmd: 'manufacture-chamfer', icon: 'triangle', label: 'mfg.tb.chamfer', title: 'mfg.tb.chamfer.title' },
      { cmd: 'manufacture-parallel', icon: 'list-nested', label: 'mfg.tb.parallel', title: 'mfg.tb.parallel.title' },
      { cmd: 'manufacture-scallop', icon: 'water', label: 'mfg.tb.scallop', title: 'mfg.tb.scallop.title' },
      // 0.11 Track CAM: twelve more operations behind one button, offered at the top of the Operations tab (the toolbar stays one row)
      { cmd: 'manufacture-more', icon: 'three-dots', label: 'mfg.tb.more', title: 'mfg.tb.more.title' },
    ] },
    { label: 'mfg.tb.program', items: [
      { cmd: 'manufacture-simulate', icon: 'play-circle', label: 'mfg.tb.simulate', title: 'mfg.tb.simulate.title' },
      { cmd: 'manufacture-post', icon: 'file-earmark-code', label: 'mfg.tb.post', title: 'mfg.tb.post.title' },
    ] },
  ],
  enter(host) {
    schedule(host, 0);
    if (cleanPlace(simPlace()).open) openSim(host);   // the window comes back where it was
    S.tabHooks = { down: (e) => tabDown(host, e), move: (e) => tabMove(host, e), up: (e) => tabUp(host, e) };
    window.addEventListener('pointerdown', S.tabHooks.down, true);
    window.addEventListener('pointermove', S.tabHooks.move);
    window.addEventListener('pointerup', S.tabHooks.up);
  },
  exit(host) {
    clearTimeout(S.timer); S.req++;
    stopWindow(); closeSim(true);
    if (S.tabHooks) { window.removeEventListener('pointerdown', S.tabHooks.down, true); window.removeEventListener('pointermove', S.tabHooks.move); window.removeEventListener('pointerup', S.tabHooks.up); S.tabHooks = null; }
    S.tabDrag = null; S.tabSel = null; S.finished = false;
    host.view.setOverlay('manufacture-tabs', null); host.view.setOverlay('manufacture-finished', null); host.view.setOverlay('manufacture-turned', null); host.view.setPartVisible(true);
    if (S.worker) { S.worker.terminate(); S.worker = null; }
    S.picking = false; S.busy = false;
    host.view.setMarks(null);
  },
  command(cmd, host) {
    const m = /^manufacture-(face|pocket|adaptive|contour|drill|chamfer|parallel|scallop)$/.exec(cmd);
    if (m) { addOp(host, m[1]); return true; }
    if (cmd === 'manufacture-more') {
      if (!study(host)) edit(host, t('mfg.undo.new_setup'), () => {});
      S.adding = !S.adding; S.tab = 'ops';
      host.renderPanel();
      return true;
    }
    if (cmd === 'manufacture-simulate') { S.showStock = true; S.tab = 'ops'; generate(host); return true; }
    if (cmd === 'manufacture-post') { doPost(host); return true; }
    return false;
  },
  renderPanel,
  onPick(hit, host, ev) {
    if (S.pickOrient) { if (hit) pickDirection(host, hit); return; }
    if (!S.picking && tabClick(host, ev)) return;   // 0.14 MW.472
    if (!S.picking) { if (hit) host.status(t('mfg.pick.choose_op')); return; }
    // 0.14 MW.275: a click on a sketch outline picks that shape; so does a click inside one where there is no solid under it
    const op = opOf(study(host), S.op);
    const shape = isFlat(op) && !op.restOf && ev ? shapeAt(host, op, ev) : null;
    if (shape && (shape.near || !hit || (hit.kind !== 'face' && hit.kind !== 'edge'))) { pickShapes(host, op, shape.sketch, [shape.loop], true); host.renderPanel(); return; }
    if (!hit || !hasSolid(host)) return;
    togglePick(host, hit, !!(ev && ev.altKey));
  },
  onHover(hit, host) {
    if (!(S.picking || S.pickOrient) || !hit) { host.view.setHover(null); return; }
    if (hit.kind === 'face' && hit.face !== undefined) {
      const tris = [];
      const tf = host.regen && host.regen.mesh && host.regen.mesh.triFace;
      if (tf) for (let t = 0; t < tf.length; t++) if (tf[t] === hit.face) tris.push(t);
      host.view.setHover({ tris });
    } else if (hit.kind === 'edge' && hit.edge !== undefined) host.view.setHover({ kind: 'edges', edges: [hit.edge] });
    else host.view.setHover(null);
  },
  keydown(ev, host) {
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && S.tabSel && tabDelete(host)) return true;   // 0.14 MW.472
    if (ev.key === 'Escape' && S.window) { stopWindow(); host.status(t('mfg.pick.done')); return true; }
    if (ev.key === 'Escape' && (S.picking || S.pickOrient)) { S.picking = false; S.pickOrient = false; host.status(t('mfg.pick.done')); host.renderPanel(); return true; }
    return false;
  },
  toolState(cmd, host) {
    const flatJob = sheetJob(host);   // 0.14 MW.275
    if (flatJob && /^manufacture-(face|adaptive|drill|chamfer|parallel|scallop)$/.test(cmd)) return { ok: false, why: t('mfg.sk.needs_solid') };
    if (!flatJob && /^manufacture-(face|pocket|contour|drill|chamfer|parallel|scallop|more)$/.test(cmd) && !(host.regen?.exact || host.regen?.named)) return { ok: false, why: exactWhy(t('kernel.what.manufacture'), t('mfg.need.exact')) };
    const st = study(host);
    if (cmd === 'manufacture-simulate' && !(st && st.ops.length)) return { ok: false, why: t('mfg.add_op_first') };
    if (cmd === 'manufacture-post' && !S.result) return { ok: false, why: t('mfg.make_first') };
    return { ok: true };
  },
  rebuilt(host) { simNote(); schedule(host); },
}));

export const _state = S;   // tests
