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
import { finishedParts, pinHoles, usableView, mergeHoles } from './cam-finished.js';
import { smallestBlock, readStudy, newStudy, newOp, OP_TYPES, OP_PARAMS, canTilt, AXES, ORIGINS, POSTS, POST_LIMITS, originLabel, machineModel, proposePins, pinTwin, pinProblem, pinDiaOf, cleanManualLines, manualNotRead, MANUAL_LIMITS, patternRefusal, effectiveSetup , OP_GROUPS, HOLE_ORDERS, TAB_SHAPES, ADAPTIVE_ENTRIES, CLAMP_MARGIN, ROUGH_CLEARINGS, ROUGH_EVEN_NUMBERS } from './cam.js';
import { PATTERN_LIMITS, cleanPattern, placesOf, parsePlaces } from './cam-pattern.js';   // 0.15 MW.727
import { KINEMATICS, orientFromVector, toolVector, isTilted, mulMV } from './cam-kin.js';
import { parsePost } from './cam-postdef.js';
import { t } from './i18n.js';
import { tw } from './cam-turn-words.js';
import { commaRows, says } from './decimal-comma.js';   // MW.1746
import * as PU from './part-units.js';   // 0.15 MW.745: boxes and readouts in the part's unit; stored values and G-code stay millimeters
import { newTool, KINDS, MATERIALS, speeds, describeTool, validateTool, speedsSource, exportLibrary, readLibrary, mergeTools, savedLibrary, saveToLibrary, removeFromLibrary, savedCribs, saveCrib, renameCrib, deleteCrib, importCrib, CRIB_MAX, profile as toolProfile } from './cam-tools.js';
import { routerBitsBlock } from './edgeprofile-ui.js';   // 0.15 MW.335
import { libraryWithBits, importBits, ownBits } from './edgeprofile.js';
import { segments, segPoints, MIN_MIDDLE, clampFloor, ENGRAVE_DEPTH } from './cam-paths.js';
import { movesOfPaths } from './toolgroove.js';   // MW.1530: Groove as a body
import * as PART from './part.js';
import { NEEDS_GEO } from './cam-copy.js';
import { threadForRound } from './cam-bore.js';   // 0.16 MW.1752
import { chainOfEdge } from './cam-deburr.js';   // 0.16 MW.1783
import { createCamCopy } from './cam-copy-ui.js';   // 0.16 MW.900: copy, paste, new operation after, copy settings
import { openSimWindow, cleanPlace, toolObject, STORE_KEY as SIMWIN_KEY } from './cam-simwin.js';   // 0.14 MW.602: the simulation in a window of its own
import { readHolder, newHolder, toolOutline, profileFromMesh, flipSegments, namedHolders, saveHolder, HOLDER_SEGMENTS } from './cam-holder.js';   // 0.15 MW.822
import { checkShare } from './cam-tabs.js';   // 0.14 MW.472: tabs placed by hand
import { LEAD_KINDS, LEAD_LENGTH } from './cam-lead.js';   // 0.15 MW.742: lead kinds, picked start
import { holeGroups, holeOps } from './cam-holeops.js';   // 0.16 MW.1037: one Drill operation per hole size
import { HOLE_CYCLES, CYCLE_TOOL } from './cam-cycle.js';
import { threadOfOp, threadKey } from './cam-tap.js';   // MW.1751
import { holeSizes } from './cam-holes.js';   // 0.15 MW.742: hole sizes and their tap drill threads
import { toolChanges, orderByTool } from './cam-order.js';   // 0.15 MW.721
import { post, postSides, toolpathCsv, toolpathJson, resolvePost } from './cam-post.js';
import { machineList, machineApply, machinePostCode } from './cam-machines.js';
import { materialPick, renderMaterials } from './cam-materials-ui.js';   // 0.16 MW.1038: cutting materials of your own
import { materialOf, materialLabel } from './cam-materials.js';
import { newMachineDef, readMachineDef, EXAMPLES, exportMachines, readMachines, savedMachines, saveMachine, saveMachines, removeMachine, applyMachineDef, changedFromMachine, workOriginAt, MACHINE_KINDS } from './cam-machlib.js';   // 0.14 MW.372: named machines
import { readFixture, newFixture, fixtureName, fixturesMesh, obstacles, viseAroundStock, fixtureRefusal, libraryFixtures, savedFixtures, saveFixture, deleteFixture, FIXTURES_MAX, FIXTURE_SIZES, sizeKey } from './cam-fixtures.js';   // 0.16 MW.993
import { holdNote, postProblems } from './cam-hold.js';   // 0.16 MW.901
import { sheetData, sheetHtml } from './cam-setup-sheet.js';   // 0.16 MW.902
import { travelCheck, machinePlace } from './cam-machcheck.js';
import { fixButton } from './cam-fixes-ui.js';   // 0.16 MW.1039: a Fix button after a warning that names its remedy
import { machineShapes } from './cam-machview.js';   // 0.16 MW.1036: the machine table in the picture   // 0.14 MW.428
import { openPostEditor, readPostFile } from './cam-post-editor.js';
import { postCopy, blankPost } from './cam-posts-builtin.js';
import { GOUGE_RGB, ON_RGB, THIN_RGB, MID_RGB, STOCK_RGB } from './cam-sim.js';
import { faceRef, edgeRef, findEdge } from './brep.js';
import { edgePath, gatherLines, nearMiss, blendProblem } from './cam-blend.js';
import { exactWhy } from './exact-client.js';
import { renderCost } from './cost-ui.js';   // 0.8 EG.76: the Cost tab
import { dot3 as d } from './geom-vec.js';   // shared helpers (0.11 PERF.74)
import { loopsOf } from './cam-2d.js';   // 0.14 MW.275: shapes of a sketch or a DXF as geometry
import { distToLoops, inside, samplePrim, loopLength } from './cam-offset.js';
import { inStepUnit } from './step-unit.js';   // MW.1740

registerStudyReader('manufacture', (raw) => readStudy(raw));

const KEY = 'manufacture';
const S = { tab: 'ops', op: null, tool: null, picking: false, pickOrient: false, adding: false, result: null, resultFor: null, busy: false, req: 0, worker: null, timer: 0, play: 0, showPaths: true, showStock: false, error: null, window: null, pinSel: null, pinDrag: null, pinUp: 0, note: null, tabSel: null, tabDrag: null, tabUp: 0, finished: false, machTable: machTableOn(), mach: { draft: null, old: '', pick: '' }, pickStart: null, pickCentre: null, crib: '', listFocus: false, listAway: null, said: null };
const COLORS = ['#2f7fd8', '#d8772f', '#2fa36b', '#a34fd8', '#c9a227', '#d83f6b', '#3fb8c9', '#7a8a2f'];
const fmt = (v, dp = 3) => (Number.isFinite(v) ? String(+Number(v).toFixed(dp)) : '');
// 0.15 MW.745: words only, in the part's unit. Millimeters write exactly what they always wrote.
const dim = (v, dp = 3) => (PU.isMm() ? fmt(v, dp) : PU.num(v, 'len', undefined, dp) + ' ' + PU.words('mm'));   // a length that stood with no mark
const feedW = (v, dp, per = '') => PU.num(v, 'feed', undefined, dp) + ' ' + (PU.isImperial() ? 'in' : 'mm') + per;
const speedW = (v) => PU.num(v, 'speed', undefined, 1) + ' ' + PU.words('m/min');
/** A tool's name for the panel: a typed name as typed; the default name with its sizes in the part's unit (the data keeps millimeters). */
const toolWords = (x) => {
  const made = describeTool(x);
  if (PU.isMm() || (x.name && x.name !== made)) return x.name || made;
  const mark = ' ' + PU.words('mm');
  return made.replace(/ x(\d+(?:\.\d+)?)/, (all, v) => ' x' + PU.num(Number(v)) + mark).replace(/([⌀R])(\d+(?:\.\d+)?)/g, (all, m, v) => m + PU.num(Number(v)) + mark).replace(/(\d+(?:\.\d+)?) mm/g, (all, v) => PU.num(Number(v)) + mark);
};
// the operation parameters that are not lengths: shares of the diameter, angles and counts
const NOT_LENGTH = new Set(['stepover', 'engagement', 'helixR', 'rampAngle', 'angle', 'lead', 'tabs', 'passes', 'spring', 'feedFactor', 'towardNormal', 'lean', 'maxTilt', 'slopeFrom', 'slopeTo', 'slopeLimit', 'sharp', 'angleFrom', 'angleTo', 'dwell', 'grooveWidth', 'spokeAngle', 'startAngle', 'sweepAngle']);   // MW.1752: 'finishAllow', thread and bore diameters and pitches are lengths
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
  along: 'mfg.param.along', action: 'mfg.param.action', approach: 'mfg.param.approach', over: 'mfg.param.over',
  reliefs: 'mfg.param.reliefs', tside: 'mfg.param.relief_side',   // 0.13 MW.19
  openSide: 'mfg.param.open_side', reverse: 'mfg.param.reverse', steady: 'mfg.param.steady',   // 0.14 MW.308
  overlap: 'mfg.param.overlap',   // 0.16 MW.1581
  centerX: 'mfg.param.center_x', centerY: 'mfg.param.center_y', radiusIn: 'mfg.param.radius_in', radiusOut: 'mfg.param.radius_out', spokeAngle: 'mfg.param.spoke_angle', startAngle: 'mfg.param.start_angle', sweepAngle: 'mfg.param.sweep_angle', radialDir: 'mfg.param.radial_dir', spiralDir: 'mfg.param.spiral_dir',   // 0.16 MW.1768
  slopeLimit: 'mfg.param.slope_limit', between: 'mfg.param.between',   // 0.16 MW.1769
  breakWidth: 'mfg.param.break_width', sharp: 'mfg.param.sharp',   // 0.16 MW.1783
  finishAllow: 'mfg.param.finish_allow', springPass: 'mfg.param.spring_pass', hand: 'mfg.param.hand',   // 0.16 MW.1752
  middle: 'mfg.param.middle', minMiddle: 'mfg.param.min_middle', grooveWidth: 'mfg.param.groove_width', grooveStep: 'mfg.param.groove_step', keepBeyond: 'mfg.param.keep_beyond',
};
const label = (k) => (LABEL_KEYS[k] ? tw(LABEL_KEYS[k]) : k);
const CHOICES = { between: ['step', 'ramp'], hand: ['right', 'left'], middle: ['chips', 'keep'], order: HOLE_ORDERS, direction: ['x', 'y', 'long'], entry: ['helix', 'ramp', 'plunge'], side: ['auto', 'outside', 'inside', 'on'], cycle: ['peck', 'drill', 'chipbreak', 'tap', 'ream', 'bore'], from: ['edge', 'top'], pattern: ['along', 'around', 'offset', 'raster'], action: ['set', 'measure'], reliefs: ['none', 'dogbone', 'tbone'], tside: ['long', 'short'], openSide: ['left', 'right', 'on'], radialDir: ['out', 'in', 'zigzag'], spiralDir: ['out', 'in'] };
const choice = (k, v) => ((CHOICES[k] || []).includes(v) ? t(`mfg.choice.${k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase())}.${v}`) : v);
const TOOL_FOR = { waterline: ['ball', 'bull', 'flat'], face: ['face', 'flat'], pocket: ['flat', 'bull', 'ball'], adaptive: ['flat', 'bull'], contour: ['flat', 'bull'], drill: ['drill', 'tap', 'reamer', 'bore'], bore: ['flat', 'bull'], threadmill: ['threadmill'], chamfer: ['chamfer'], deburr: ['chamfer', 'ball'], radial: ['ball', 'bull', 'flat'], spiral: ['ball', 'bull', 'flat'], flats: ['flat', 'bull'], parallel: ['ball', 'bull', 'flat'], scallop: ['ball', 'bull'], blend: ['ball', 'bull', 'flat'],
  rough3d: ['flat', 'bull', 'ball'], rest3d: ['flat', 'bull', 'ball'], five: ['ball'], rotary: ['ball'],
  turnface: ['turn'], turnrough: ['turn'], turnfinish: ['turn'], turngroove: ['groove'], turngroovefinish: ['groove'], turnpart: ['groove'], turnthread: ['turn'], turndrill: ['drill'], probe: ['probe'] };
/** The operations behind the toolbar's More button, by family. */
const FAMILIES = [['mfg.add.three_d', ['rough3d', 'rest3d']], ['mfg.add.multi', ['five', 'rotary']], ['mfg.add.turn', ['turnface', 'turnrough', 'turnfinish', 'turngroove', 'turngroovefinish', 'turnpart', 'turnthread', 'turndrill']], ['mfg.add.probe', ['probe']], ['mfg.add.own', ['manual']]];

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
    if (f.type !== 'sketch' || rg.results.get(f.id)?.status !== 'ok' || !rg.frames.get(f.id) || rg.frames.get(f.id).round) continue;
    const L = loopsOf(f.sketch);
    if (!L.loops.length && !L.chains.length) continue;
    const fr = rg.frames.get(f.id);
    out.push({ id: f.id, name: f.name, sketch: f.sketch, frame: { o: [...fr.o], x: [...fr.x], y: [...fr.y], n: [...fr.n] }, loops: [...L.loops, ...L.chains], open: L.open, branched: L.branched, used: used.has(f.id) });   // 0.16 MW.1777: open curves and strokes too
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
  if (l.open) return PU.say(t, l.group ? 'mfg.sk.stroke' : 'mfg.sk.line', { n: i + 1, len: fmt(loopLength(l.prims), 2) }, { len: 'len' });   // 0.16 MW.1777
  if (l.prims.length === 1 && l.prims[0].k === 'A') return PU.say(t, 'mfg.sk.circle', { n: i + 1, d: fmt(2 * l.prims[0].r) }, { d: 'len' });
  return PU.say(t, 'mfg.sk.size', { n: i + 1, w: fmt(l.box[2] - l.box[0], 2), h: fmt(l.box[3] - l.box[1], 2) }, { w: 'len', h: 'len' });
}
const sketchGeo = (o, id) => (o.geo.sketch && o.geo.sketch.id === id ? o.geo.sketch : (o.geo.sketch = { id, loops: [], side: {}, use: {}, depth: o.geo.sketch?.depth ?? null }));
/** Put shapes of one sketch into an operation (or take one out, toggle), in place of any faces or edges it had. */
function pickShapes(host, op, sketchId, ids, toggle = false) {
  edit(host, t('mfg.undo.shapes'), (s) => {
    const o = opOf(s, op.id), g = sketchGeo(o, sketchId);
    o.geo.faces = []; o.geo.edges = [];
    if (toggle && ids.length === 1) {   // 0.16 MW.1777: a click on one stroke takes (or gives back) the whole single-line text
      const all = drawn(host).find((x) => x.id === sketchId)?.loops || [], word = all.find((l) => l.id === ids[0])?.group;
      if (word) {
        const whole = all.filter((l) => l.group === word).map((l) => l.id);
        if (g.loops.includes(ids[0])) { g.loops = g.loops.filter((id) => !whole.includes(id)); for (const id of whole) { delete g.side[id]; delete g.use[id]; } }
        else g.loops.push(...whole.filter((id) => !g.loops.includes(id)));
        return;
      }
    }
    for (const id of ids) {
      const k = g.loops.indexOf(id);
      if (k < 0) g.loops.push(id);
      else if (toggle) { g.loops.splice(k, 1); delete g.side[id]; delete g.use[id]; }
    }
  });
}
/** Every shape a button or a window takes: a pocket takes outlines (what is inside them stands), a contour takes all. */
const takes = (op) => (l) => op.type !== 'pocket' || (!l.open && l.depth % 2 === 0);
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
      if (!near && (l.open || !inside([l.prims], q))) continue;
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
        const open = !!s?.loops.find((l) => l.id === id)?.open;   // 0.16 MW.1777: a line has no inside or outside
        const sel = K.sel(open ? [['', choice('side', 'on')]] : [['', t('mfg.sk.side_auto')], ...['outside', 'inside', 'on'].map((v) => [v, choice('side', v)])], open ? '' : geo.side[id] || '', (v) => set(t('mfg.param.side'), (x) => { if (v) x.side[id] = v; else delete x.side[id]; }));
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
    const lines = geo.loops.length > 0 && geo.loops.every((id) => s?.loops.find((l) => l.id === id)?.open);   // 0.16 MW.1777
    const depth = K.num(geo.depth ?? (lines ? ENGRAVE_DEPTH : null), (v) => set(t('mfg.sk.depth'), (x) => { x.depth = v; }), { min: 0.001, max: 10000, nullable: true, q: 'len' });
    depth.dataset.mdepth = '1';
    g.append(...K.field(t('mfg.sk.depth'), depth), el('p', { className: 'pc-note span', dataset: { mdepthhint: lines ? 'lines' : 'shapes' } }, t(lines ? 'mfg.sk.depth_hint_lines' : 'mfg.sk.depth_hint')));
  }
  const left = cur ? (op.type === 'pocket' ? cur.open + cur.branched : cur.branched) : 0;
  if (left) g.append(el('p', { className: 'pc-note span' }, t('mfg.sk.open_left', { n: left })));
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
    const name = PU.say(t, o.open ? 'mfg.outlines.open' : 'mfg.outlines.closed', { n: i + 1, len: fmt(o.length, 2) }, { len: 'len' });
    sel.setAttribute('aria-label', name); sel.dataset.moutlineside = String(i);
    g.append(el('span', { className: 'k', dataset: { moutline: String(i) } }, name), el('span', { className: 'v' }, sel));
  });
  return g;
}
/** The lines a Blend is made between: in the order they are blended, each with its length, a Reverse tick and up and down. */
function renderBlendLines(host, op, K) {
  const { el } = host, rg = host.regen;
  if (!rg || !rg.edges) return null;
  const at = (r) => findEdge(rg.edges, r);
  const found = [...new Set(op.geo.edges.map(at).filter((i) => i >= 0))];
  const pieces = found.map((i) => ({ i, pts: edgePath(rg.edges[i]) })).filter((q) => q.pts);
  const lines = gatherLines(pieces, (op.geo.lines || []).map((r) => ({ i: at(r), rev: r.rev })));
  const box = el('div', { className: 'pc-props', dataset: { mblend: String(lines.length) } }, el('p', { className: 'pc-props-sub' }, t('mfg.blend.title')));
  const note = (text, what) => box.append(el('p', { className: 'pc-note span', dataset: { mblendsay: what } }, text));
  // the list is written to the file in the order shown, one edge of each line
  const write = (label, order) => edit(host, label, (s) => { opOf(s, op.id).geo.lines = order.map((l) => ({ ...edgeRef(rg.edges[l.edges[0]]), ...(l.rev ? { rev: true } : {}) })); });
  lines.slice(0, 60).forEach((l, i) => {
    const role = i === 0 ? 'mfg.blend.first' : i === lines.length - 1 ? 'mfg.blend.last' : 'mfg.blend.between';
    const name = PU.say(t, l.closed ? 'mfg.blend.line_closed' : 'mfg.blend.line', { n: i + 1, len: fmt(l.length, 2) }, { len: 'len' });
    const move = (by) => { const order = lines.slice(); const [x] = order.splice(i, 1); order.splice(i + by, 0, x); write(t('mfg.undo.blend_order'), order); };
    const tick = K.check(t('mfg.blend.reverse'), l.rev, (v) => write(t('mfg.undo.blend_reverse'), lines.map((x) => (x === l ? { ...x, rev: v } : x))), { dataset: { mblendrev: String(i) } });
    const up = K.btn(t('mfg.op.up'), () => move(-1), 'pc-btn btn-line btn-xs-cc', { disabled: i === 0, dataset: { mblendup: String(i) }, 'aria-label': t('mfg.blend.up', { n: i + 1 }) });
    const down = K.btn(t('mfg.op.down'), () => move(1), 'pc-btn btn-line btn-xs-cc', { disabled: i === lines.length - 1, dataset: { mblenddown: String(i) }, 'aria-label': t('mfg.blend.down', { n: i + 1 }) });
    box.append(el('p', { className: 'pc-note span', dataset: { mblendline: String(i) } }, t(role), ' \u00b7 ', name), tick, el('div', { className: 'pc-actions span' }, up, down));
  });
  if (lines.length < 2) note(t('mfg.blend.few'), 'few');
  const bad = lines.findIndex((l) => l.error);
  if (bad >= 0) note(blendProblem('branch', { line: bad }), 'branch');
  if (lines.length > 1 && lines.some((l) => l.closed !== lines[0].closed)) note(t('mfg.blend.mixed'), 'mixed');
  const near = bad < 0 ? nearMiss(lines, op.params.stepover * (study(host).tools.find((x) => x.id === op.tool)?.d || 6)) : null;
  if (near) note(t('mfg.blend.near', { a: near[0] + 1, b: near[1] + 1 }), 'near');
  return box;
}
/** The "Detail bit" choice of a Pocket or Contour: it adds, changes or removes the operation that follows this one. */
function detailField(host, st, op, K) {
  const { el } = host;
  const det = st.ops.find((o) => o.restOf === op.id && o.type === op.type);
  const main = st.tools.find((x) => x.id === op.tool);
  const kinds = op.type === 'pocket' ? ['flat', 'bull', 'ball'] : ['flat', 'bull'];
  const small = st.tools.filter((x) => (main && kinds.includes(x.kind) && x.d < main.d - 1e-9) || x.id === det?.tool);
  const sel = K.sel([['', t('mfg.detail.none')], ...small.map((x) => [x.id, `T${x.number} ${toolWords(x)}`])], det?.tool || '', (v) => {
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
  const was = new Map((s.ops || []).map((o) => [o.id, threadKey(o)]));
  const r = fn(s);
  if (r === false) return;
  // MW.1751: a tapping operation takes pitch and thread depth from the holes when it becomes one, or its holes change
  for (const o of s.ops) if (threadKey(o) && threadKey(o) !== was.get(o.id)) fillThread(host, o);
  host.setStudy(KEY, s, label);
  simNote();
  schedule(host);
}
function fillThread(host, o) {
  const th = threadOfOp(host.part.features, o);
  if (!th || th.mixed) return;
  o.params.pitch = th.pitch;
  if (th.depth > 0) o.params.tapDepth = th.depth; else delete o.params.tapDepth;
}
const opOf = (st, id) => (st ? st.ops.find((o) => o.id === id) : null);
/** 0.16 MW.1039: what a Fix button needs from the panel (the button itself is in cam-fixes-ui.js). */
const fixCtx = (host, opId) => ({ el: host.el, study: () => study(host), resultFor: () => S.resultFor, opId, edit: (label, fn) => edit(host, label, fn), said: (txt) => { S.said = txt; }, status: (txt, warn) => host.status(txt, !!warn), confirm: (a, b, c) => host.confirm(a, b, c) });

function schedule(host, delay = 150) {
  clearTimeout(S.timer);
  S.timer = setTimeout(() => generate(host), delay);
}

/** Toolpaths + simulation in the worker; the newest request wins. */
async function generate(host) {
  const st = study(host);
  const rg = host.regen;
  if (!st || (!st.ops.length && !(st.setup.sides && st.setup.sides.pins && st.setup.sides.pins.length))) { S.result = null; S.error = null; S.note = null; draw(host); host.renderPanel(); return; }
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
    S.result = r; S.resultFor = st; S.resultRg = rg; S.finished = false; S.play = Math.min(S.play, Math.max(0, segs(host).length));
    const errs = r.paths.filter((p) => p.error).length;
    const note = S.note; S.note = null;
    const said = S.said; S.said = null;   // MW.900: what a paste or a settings copy did stays readable   // 0.14 MW.476: what an edit did (pins added, a drill added) is not lost under "ready"
    const hits = new Set(r.paths.filter((p) => p.holder && (p.holder.status === 'hit' || p.holder.status === 'shank')).map((p) => p.op)).size;   // 0.15 MW.822
    const bumps = new Set(r.paths.filter((p) => p.fixture && p.fixture.status === 'hit').map((p) => p.op)).size;   // 0.16 MW.993
    host.status(said || (errs ? t('mfg.status.failed', { n: errs }) : bumps ? t('mfg.status.fixture', { time: time(r.time.seconds), n: bumps }) : hits ? t('mfg.status.holder', { time: time(r.time.seconds), n: hits }) : r.report.gouges ? t('mfg.status.ready_gouges', { time: time(r.time.seconds), n: r.report.gouges }) : note || t('mfg.status.ready', { time: time(r.time.seconds) })));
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
  const paths = r.paths.map((p) => ({ op: opOf(st, p.op) || pinStub(p.op), tool: st.tools.find((t) => t.id === p.tool) || null, speeds: p.speeds, moves: p.moves, warnings: p.warnings, info: p.info, error: p.error, sim: p.sim, ...(p.kind ? { kind: p.kind } : {}), ...(p.frame ? { frame: p.frame } : {}), ...(p.tip ? { tip: p.tip } : {}), ...(p.lines ? { lines: p.lines } : {}), ...(p.place ? { place: p.place } : {}), ...(p.copy ? { copy: true } : {}) })).filter((p) => p.op);
  const firstB = st.setup.sides && paths.find((p) => p.op.side === 'b' && p.moves.length);
  if (firstB) firstB.turnStart = true;   // 0.14 MW.476: no joining move across the turn
  return { setup: st.setup, model: { stock: r.stock }, tools: st.tools, paths };
}
/** 0.14 MW.476: the number of moves of side A (the stock is turned after them), or null with one side. */
function turnAt(host) {
  const st = S.resultFor;
  if (!S.result || !st || !st.setup.sides) return null;
  return segs(host).filter((s) => opOf(st, s.op)?.side !== 'b').length;
}
let segCache = null;
function segs(host) {
  const pg = program(host);
  if (!pg) return [];
  if (segCache && segCache.r === S.result) return segCache.s;
  const s = segments(pg.paths.filter((p) => p.moves.length)), st = S.resultFor;
  segCache = { r: S.result, s, turn: st.setup.sides ? s.filter((q) => opOf(st, q.op)?.side !== 'b').length : s.length };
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
const turnedView = (st) => {
  if (!st || !st.setup.sides || S.tab !== 'ops') return false;
  if (S.play > 0 && !S.finished) return playPhase() === 2;   // the playback: side A as the part lies, side B turned over
  return !!(S.op && opOf(st, S.op) && opOf(st, S.op).side === 'b');
};
/** 0.14 MW.476: 0 = not playing (or one side), 1 = the playback is in side A, 2 = past the turn. */
function playPhase() {
  const st = S.resultFor;
  if (!(S.play > 0) || S.finished || !st || !st.setup.sides || !segCache || segCache.r !== S.result) return 0;
  return S.play > segCache.turn ? 2 : 1;
}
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
/** 0.14 MW.476: the drill, the largest cutter radius and the pin diameter the pin checks use. */
function pinSizes(st, sd) {
  const tl = st.tools.find((x) => x.id === sd.pinTool) || st.tools.find((x) => x.kind === 'drill');
  const used = new Set(st.ops.filter((x) => !x.suppressed && x.type !== 'drill').map((x) => x.tool));
  return { tl, tr: Math.max(0, ...st.tools.filter((x) => used.has(x.id)).map((x) => x.d / 2)), pd: pinDiaOf(sd, tl) };
}
const samePin = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
/** The index of a pin's twin in the list, or −1. */
function twinIndex(model, sd, i) {
  const tw = model ? pinTwin(model, sd, sd.pins[i]) : null;
  return tw ? sd.pins.findIndex((o, n) => n !== i && samePin(o, tw)) : -1;
}
/**
 * Add the pins `list` (each with its twin across the line). With no drill of 8 mm or less in the study a 6 mm one is added and used
 * (the status says so); the first pins are two on the turning line. → the message to show.
 */
function addPins(host, st, at = null) {
  const sd = st.setup.sides;
  let model = null;
  try { model = machineModel(host.regen, st.setup); } catch { return ''; }
  const small = st.tools.filter((x) => x.kind === 'drill' && x.d <= 8).sort((a, b) => a.d - b.d)[0];
  let drill = st.tools.find((x) => x.id === sd.pinTool && x.kind === 'drill') || small, added = null;
  if (!drill) drill = added = newTool('drill', { id: 'pin6', number: 1 + Math.max(0, ...st.tools.map((x) => x.number || 0)), d: 6, fluteLen: 60 });
  const pd = pinDiaOf(sd, drill), { tr } = pinSizes(st, sd), have = sd.pins || [];
  const corner = [model.stock0.min[0] + 10, model.stock0.min[1] + 10];
  const wanted = at ? [at] : !have.length ? proposePins(model, sd, tr || 3, pd) : [corner];
  const all = have.slice();
  for (const p of wanted) for (const q of [p, pinTwin(model, sd, p)]) if (q && !all.some((o) => samePin(o, q))) all.push(q);
  const fresh = all.slice(have.length);
  if (!fresh.length) return '';
  // a click (or the first proposal) never puts a pin where it cannot be; Add pins after that lists it with the reason
  const why = fresh.map((q) => pinProblem(model, sd, q, tr || 3, pd)).find(Boolean);
  if (why && (at || (!have.length && st.autoPins))) return at ? why : t('mfg.sides.pin_no_room');
  sd.pins = all;
  if (added) st.tools.push(added);
  sd.pinTool = drill.id;
  return added ? t('mfg.sides.pin_drill_added', { d: added.d }) : t('mfg.sides.pin_added');
}
/** Run addPins inside one undoable edit. */
function editPins(host, label, at = null, turnOn = false) {
  let msg = '', added = true;
  edit(host, label, (x) => {
    if (turnOn) { x.setup.sides = { about: 'x', split: null, overlap: 0.5 }; x.autoPins = true; }
    const n = x.setup.sides.pins?.length || 0;
    msg = addPins(host, x, at);
    delete x.autoPins;
    added = (x.setup.sides.pins?.length || 0) > n;
    if (!added && !turnOn) return false;   // a refused click is no undo step
  });
  if (msg) { host.status(msg, !added && !turnOn); if (added || turnOn || S.busy) S.note = msg; }   // said again when the paths are ready
  if (!turnOn) drawPins(host);
  host.renderPanel();
}
/** 0.14 MW.476: the dowel pins as rings at the stock's top and bottom with four lines between, in the side A view and in the turned view. */
function drawPins(host) {
  const { view, THREE } = host, r = S.result, st = S.resultFor, sd = st && st.setup.sides && study(host)?.setup.sides;   // the pins as they are now, also while the paths are made
  view.setOverlay('manufacture-pins', null);
  if (!r || !r.stock || !sd || !sd.pins || !sd.pins.length) return;
  const rad = pinSizes(st, sd).pd / 2, z1 = r.stock.max[2], z0 = r.stock.min[2] - (sd.pinDepth ?? 6);
  const W = toWorldFn(r), T = turnedView(st) ? turnFn(r, st) : null;
  const list = S.pinDrag ? S.pinDrag.pins : sd.pins, sel = S.tab === 'setup' ? S.pinSel : null;
  const g = new THREE.Group(), pts = { norm: [], sel: [] }, dots = { norm: [], sel: [] };
  list.forEach(([x, y], n) => {
    const key = n === sel || (S.pinDrag && n === S.pinDrag.i) ? 'sel' : 'norm';
    const w = (q, to) => { const m = T ? T.p(q) : q, v = W(m); to.push(v[0], v[1], v[2]); };
    for (const z of [z1, z0]) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, b = (i + 1) * Math.PI / 12; w([x + rad * Math.cos(a), y + rad * Math.sin(a), z], pts[key]); w([x + rad * Math.cos(b), y + rad * Math.sin(b), z], pts[key]); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; w([x + rad * Math.cos(a), y + rad * Math.sin(a), z1], pts[key]); w([x + rad * Math.cos(a), y + rad * Math.sin(a), z0], pts[key]); }
    w([x, y, T ? r.stock.min[2] : z1], dots[key]);   // the handle, on the face that is up
  });
  for (const [key, color] of [['norm', '#d4a017'], ['sel', '#ff5a00']]) {
    if (!pts[key].length) continue;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts[key], 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false })); l.renderOrder = 30; g.add(l);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dots[key], 3));
    const p = new THREE.Points(dg, new THREE.PointsMaterial({ color, size: 11, sizeAttenuation: false, depthTest: false })); p.renderOrder = 31; g.add(p);
  }
  g.userData.pins = list.length;
  view.setOverlay('manufacture-pins', g);
}
// ---- pins in the view (Setup tab): drag to move, a click on the stock adds one, a selected one goes with Delete; twins with them
const pinsEditable = () => S.tab === 'setup' && !S.finished && S.result && S.resultFor?.setup.sides;   // also while the paths are being made (the stock is the same)
/** A screen point → [x, y] on the stock's face that is up, in side A's frame, and the grab distance. */
function pinAt(host, ev) {
  const w = workAt(host, ev);
  if (!w) return null;
  const st = S.resultFor, T = turnedView(st) ? turnFn(S.result, st) : null;
  const q = T ? T.p([w.q[0], w.q[1], S.result.stock.max[2]]).slice(0, 2) : w.q;
  return { q, tol: w.tol };
}
function pinNear(host, at) {
  const st = study(host), sd = st?.setup.sides;
  if (!sd || !sd.pins) return -1;
  const reach = Math.max(pinSizes(st, sd).pd / 2, at.tol * 3);
  let best = -1, bd = reach;
  sd.pins.forEach((p, i) => { const d = Math.hypot(p[0] - at.q[0], p[1] - at.q[1]); if (d <= bd) { best = i; bd = d; } });
  return best;
}
function pinDown(host, ev) {
  if (ev.target !== host.view.canvas || ev.button !== 0 || !pinsEditable()) return;
  const at = pinAt(host, ev);
  if (!at) return;
  const i = pinNear(host, at);
  if (i < 0) return;
  ev.stopPropagation(); ev.preventDefault();
  try { host.view.canvas.setPointerCapture(ev.pointerId); } catch { /* the pointer is gone */ }
  const st = study(host), sd = st.setup.sides;
  let model = null;
  try { model = machineModel(host.regen, st.setup); } catch { return; }
  S.pinSel = i;
  S.pinDrag = { i, j: twinIndex(model, sd, i), model, pins: sd.pins.map((p) => p.slice()), from: at.q, p0: sd.pins[i].slice(), moved: false };
  drawPins(host);
}
function pinMove(host, ev) {
  const dr = S.pinDrag;
  if (!dr || !S.result) return;
  const at = pinAt(host, ev);
  if (!at) return;
  const p = [0, 1].map((k) => +(dr.p0[k] + at.q[k] - dr.from[k]).toFixed(2)), sd = study(host).setup.sides;
  if (!dr.moved && Math.hypot(at.q[0] - dr.from[0], at.q[1] - dr.from[1]) < at.tol) return;
  dr.pins[dr.i] = p;
  if (dr.j >= 0) dr.pins[dr.j] = pinTwin(dr.model, sd, p) || p.slice();
  dr.moved = true;
  drawPins(host);
}
function pinUp(host) {
  const dr = S.pinDrag;
  if (!dr) return;
  S.pinDrag = null; S.pinUp = Date.now();
  const st = study(host), sd = st?.setup.sides;
  if (!sd || !dr.moved) { drawPins(host); host.status(t('mfg.sides.pin_selected')); return; }
  const p = dr.pins[dr.i].slice(), { tr, pd } = pinSizes(st, sd), line = pinTwin(dr.model, sd, p);
  if (dr.j < 0 && line) dr.pins.push(line);   // a pin taken off the turning line gets its twin
  if (dr.j >= 0 && !line) dr.pins.splice(dr.j, 1);   // and one put onto it loses it
  const why = [p, line].filter(Boolean).map((q) => pinProblem(dr.model, sd, q, tr, pd)).find(Boolean);
  if (why) { drawPins(host); host.status(why, true); if (S.busy) S.note = why; return; }
  S.pinSel = dr.pins.findIndex((q) => samePin(q, p));
  edit(host, t('mfg.sides.pin_move'), (x) => { x.setup.sides.pins = dr.pins; });
  drawPins(host);
  host.status(S.note = t('mfg.sides.pin_moved'));
  host.renderPanel();
}
function pinClick(host, ev) {
  if (!ev || Date.now() - S.pinUp < 400) return Date.now() - S.pinUp < 400;
  if (!pinsEditable()) return false;
  const at = pinAt(host, ev), r = S.result;
  if (!at) return false;
  if (pinNear(host, at) >= 0) return true;
  if (!(at.q[0] >= r.stock.min[0] && at.q[0] <= r.stock.max[0] && at.q[1] >= r.stock.min[1] && at.q[1] <= r.stock.max[1])) { if (S.pinSel !== null) { S.pinSel = null; drawPins(host); } return false; }
  editPins(host, t('mfg.sides.pin_add'), at.q.map((v) => +v.toFixed(2)));
  return true;
}
/** Remove pin i and its twin. */
function removePin(host, i) {
  const st = study(host), sd = st?.setup.sides;
  if (!sd || !sd.pins || !sd.pins[i]) return false;
  let model = null;
  try { model = machineModel(host.regen, st.setup); } catch { model = null; }
  const j = twinIndex(model, sd, i);
  S.pinSel = null;
  edit(host, t('mfg.sides.pin_del'), (x) => { const q = x.setup.sides; q.pins = q.pins.filter((o, n) => n !== i && n !== j); if (!q.pins.length) delete q.pins; });
  drawPins(host);
  host.renderPanel();
  return true;
}
function draw(host) {
  const { view, THREE } = host;
  const r = S.result;
  for (const id of ['manufacture-pins', 'manufacture-paths', 'manufacture-stock', 'manufacture-gouges', 'manufacture-tool', 'manufacture-finished', 'manufacture-turned', 'manufacture-plate', 'manufacture-start', 'manufacture-holderhits', 'manufacture-fixtures', 'manufacture-machine']) view.setOverlay(id, null);
  drawFixtures(host);
  drawMachine(host);   // 0.16 MW.1036   // 0.16 MW.993: shown with or without toolpaths
  drawTabs(host);
  drawStarts(host);
  if (!r) { view.setPartVisible(true); return; }
  drawTurned(host);
  drawPins(host);
  const W = toWorldFn(r);
  const st = S.resultFor;
  if (S.showPaths) {
    const g = new THREE.Group();
    const all = segs(host);
    const byOp = new Map();
    const copies = new Map();   // 0.15 MW.727: the other places' paths, drawn lighter
    for (const s of all) { const to = s.copy ? copies : byOp; if (!to.has(s.op)) to.set(s.op, { feed: [], rapid: [] }); const b = to.get(s.op)[s.k === 'rapid' ? 'rapid' : 'feed']; const pts = segPoints(s, 0.05), WO = wFor(r, st, s.op); for (let i = 0; i < pts.length - 1; i++) b.push(...WO(inWork(s.fr, pts[i])), ...WO(inWork(s.fr, pts[i + 1]))); }
    let k = 0;
    for (const op of st.ops) {
      const b = byOp.get(op.id);
      if (!b) { if (op.type === 'manual') k++; continue; }   // keeps the path colors in step with the list's
      const col = new THREE.Color(COLORS[k++ % COLORS.length]), c = copies.get(op.id);
      if (c) for (const [pts, o] of [[c.feed, 0.45], [c.rapid, 0.3]]) {
        if (!pts.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: o })); l.renderOrder = 29; l.userData.places = 'copy'; g.add(l);
      }
      if (b.feed.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.feed, 3)); const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col })); l.renderOrder = 30; g.add(l); }
      if (b.rapid.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.rapid, 3)); const l = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: col, dashSize: 2, gapSize: 1.5, transparent: true, opacity: 0.7 })); l.computeLineDistances(); l.renderOrder = 30; g.add(l); }
    }
    view.setOverlay('manufacture-paths', g);
  }
  const red = holderRed(host);
  if (red.length) {   // 0.15 MW.822: where the holder or shank hits, over everything
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(red, 3));
    const g = new THREE.Group(), l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#ff3b30', depthTest: false }));
    const dots = new THREE.Points(geo.clone(), new THREE.PointsMaterial({ color: '#ff3b30', size: 4, sizeAttenuation: false, depthTest: false }));
    l.renderOrder = 36; dots.renderOrder = 36; g.add(l, dots);
    view.setOverlay('manufacture-holderhits', g);
  }
  if (r.pattern) {   // 0.15 MW.727: the outline of the stock that holds every place
    const a = r.stock.min, b = r.stock.max, c = (i) => W([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]), pts = [];
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) pts.push(...c(i), ...c(i | bit));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#c9a46a' }));
    l.renderOrder = 29;
    view.setOverlay('manufacture-plate', l);
  }
  if (S.showStock && r.zmap && !S.finished) {
    segs(host);
    const sideAOnly = r.zmapA && playPhase() === 1, zm = sideAOnly ? r.zmapA : r.zmap;
    const P = zm.positions, pos = new Float32Array(P.length), T = turnedView(st) ? turnFn(r, st) : null;
    for (let i = 0; i < P.length; i += 3) { const q = [P[i], P[i + 1], P[i + 2]], w = W(T ? T.p(q) : q); pos[i] = w[0]; pos[i + 1] = w[1]; pos[i + 2] = w[2]; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(zm.indices, 1));
    geo.computeVertexNormals();
    // 0.7 LC.15: stock against the model in colour (green on the model, red cut into it, yellow → orange → stock grey left on it)
    const colored = !!(zm.colors && zm.colors.length === P.length);
    if (colored) geo.setAttribute('color', new THREE.BufferAttribute(zm.colors, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial(colored ? { vertexColors: true, transparent: true, opacity: 0.92, side: THREE.DoubleSide } : { color: '#c9a46a', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    m.userData.stockOf = sideAOnly ? 'a' : r.zmapA ? 'both' : 'one';
    view.setOverlay('manufacture-stock', m);
  }
  if (r.gouges.length) {
    const pts = [];
    const Tg = turnedView(st) ? turnFn(r, st) : null;
    for (const a of r.gouges) { const q = [a[0], a[1], a[3] === 'b' ? r.stock.min[2] : r.stock.max[2]]; pts.push(...W(Tg ? Tg.p(q) : q)); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#e0302a', size: 9, sizeAttenuation: false, depthTest: false }));
    p.renderOrder = 40;
    view.setOverlay('manufacture-gouges', p);
  }
  if (S.finished) drawFinished(host);
  drawTool(host);
}
/** 0.15 MW.822: the parts of the moves where a holder or shank hits, as world-space point pairs. */
function holderRed(host) {
  const r = S.result, st = S.resultFor, out = [];
  if (!r || !st) return out;
  for (const p of r.paths) {
    if (!p.holder || !p.holder.red || !p.holder.red.length || !opOf(st, p.op)) continue;
    const W = wFor(r, st, p.op), dx = p.place ? p.place.x : 0, dy = p.place ? p.place.y : 0, q = p.holder.red;
    for (let i = 0; i < q.length; i += 3) out.push(...W([q[i] + dx, q[i + 1] + dy, q[i + 2]]));
  }
  return out.concat(fixtureRed(host));
}
/** 0.16 MW.993: the parts of the moves that run into a fixture (already at their places), as world-space point pairs. */
function fixtureRed(host) {
  const r = S.result, st = S.resultFor, out = [];
  if (!r || !st) return out;
  for (const p of r.paths) {
    const q = p.fixture && p.fixture.red;
    if (!q || !q.length || !opOf(st, p.op)) continue;
    const W = wFor(r, st, p.op);
    for (let i = 0; i < q.length; i += 3) out.push(...W([q[i], q[i + 1], q[i + 2]]));
  }
  return out;
}
const fixtureHitCache = new WeakMap();
function fixtureHitAt(s) {
  const r = S.result;
  let set = fixtureHitCache.get(r);
  if (!set) {
    set = new Set();
    for (const p of r.paths) for (const b of (p.fixture && p.fixture.hits) || []) set.add(hitKey(p.op, b));
    fixtureHitCache.set(r, set);
  }
  return set.has(hitKey(s.op, s.b));
}
/** 0.16 MW.1036: the switch "Show the machine table" is kept in the browser (on at first); nothing goes into the part. */
const MACHTABLE_KEY = 'pc.mfg.machtable';
function machTableOn() { try { return localStorage.getItem(MACHTABLE_KEY) !== '0'; } catch { return true; } }
function machTableSet(v) { S.machTable = !!v; try { localStorage.setItem(MACHTABLE_KEY, v ? '1' : '0'); } catch { /* private mode: not kept */ } }
/** The machine's table and travel box of the result now shown, in world space: {table: {pos, idx}, lines: Float32Array, over} or null (no machine, a lathe, the switch off, side B turned over). */
function machineWorld(host, st, rg, { force = false, turned = false } = {}) {
  const def = st && st.setup.machine && st.setup.machine.def, r = S.result;
  if ((!S.machTable && !force) || !def || !r || !r.stock || !rg || !rg.mesh || turned) return null;
  const pg = program(host);
  if (!pg) return null;
  let model;
  try { model = machineModel(rg, st.setup); } catch { return null; }
  const place = machinePlace(pg.paths, st.setup, r.stock);
  const sh = machineShapes(def, place, { stock: r.stock, fixtures: (st.setup.fixtures || []).length ? obstacles(st.setup.fixtures, model.origin) : [] });
  if (!sh) return null;
  const pos = new Float32Array(sh.table.positions.length);
  for (let i = 0; i < pos.length; i += 3) pos.set(model.toWorld([sh.table.positions[i], sh.table.positions[i + 1], sh.table.positions[i + 2]]), i);
  const lines = new Float32Array(sh.outline.length * 3);
  sh.outline.forEach((q, i) => lines.set(model.toWorld(q), i * 3));
  return { table: { pos, idx: sh.table.indices }, lines, over: sh.over };
}
function drawMachine(host) {
  const { view, THREE } = host;
  view.setOverlay('manufacture-machine', null);
  if (view.canvas) delete view.canvas.dataset.machtable;
  const m = machineWorld(host, S.resultFor, S.resultRg, { turned: turnedView(S.resultFor) });
  if (!m) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.table.pos, 3));
  geo.setIndex(new THREE.BufferAttribute(m.table.idx, 1));
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const tm = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#9aa1ab', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  tm.renderOrder = -1;
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(m.lines, 3));
  g.add(tm, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#7d8794' })));
  view.setOverlay('manufacture-machine', g);
  if (view.canvas) view.canvas.dataset.machtable = '1';
}
/** 0.16 MW.993: the setup's fixtures in world space → {pos, idx, n} or null. */
function fixtureWorld(host, st, rg) {
  const list = st && st.setup.fixtures;
  if (!list || !list.length || !rg || !rg.mesh) return null;
  let model;
  try { model = machineModel(rg, st.setup); } catch { return null; }
  const m = fixturesMesh(list, model.origin), pos = new Float32Array(m.positions.length);
  for (let i = 0; i < pos.length; i += 3) pos.set(model.toWorld([m.positions[i], m.positions[i + 1], m.positions[i + 2]]), i);
  return { pos, idx: m.indices, n: list.length };
}
function drawFixtures(host) {
  const { view, THREE } = host;
  const f = fixtureWorld(host, study(host), host.regen);
  if (view.canvas) { view.canvas.dataset.fixtures = String(f ? f.n : 0); view.canvas.dataset.fixtureHits = String(fixtureRed(host).length / 6); }
  if (!f) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(f.pos, 3));
  geo.setIndex(new THREE.BufferAttribute(f.idx, 1));
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: '#8d939c', side: THREE.DoubleSide })), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: '#3f444c' })));
  view.setOverlay('manufacture-fixtures', g);
}
const hitKey = (op, b) => op + ':' + b.map((v) => v.toFixed(3)).join(',');
const hitCache = new WeakMap();
/** Does the move that ends at s.b hit (holder or shank)? */
function holderHitAt(s) {
  const r = S.result;
  let set = hitCache.get(r);
  if (!set) {
    set = new Set();
    for (const p of r.paths) for (const b of (p.holder && p.holder.hits) || []) set.add(hitKey(p.op, [b[0] + (p.place ? p.place.x : 0), b[1] + (p.place ? p.place.y : 0), b[2]]));
    hitCache.set(r, set);
  }
  return set.has(hitKey(s.op, s.b));
}
/** Where the tool is at move s (a cam-paths segment): the tip and the way it points in world space, its radius and length → null with no tool. */
function toolPose(host, s, native = false) {
  const r = S.result;
  const ph = program(host).paths.find((p) => p.op.id === s.op);
  const tool = ph && ph.tool;
  if (!tool) return null;
  const W = toWorldFn(r), ax = r.frame || AXES[r.axis] || AXES['+y'];
  const h = Math.max(tool.fluteLen, tool.d);
  const lathe = ph.kind === 'lathe';
  const rad = lathe ? Math.max(tool.kind === 'groove' ? tool.d / 2 : tool.kind === 'drill' ? tool.d / 2 : 2 * tool.cornerR, 0.5) : tool.d / 2;
  const T0 = turnFn(r, S.resultFor), op0 = T0 && opOf(S.resultFor, s.op), flipT = !native && !!(T0 && op0 && (op0.side === 'b') !== turnedView(S.resultFor));
  const tip = (flipT ? (q) => W(T0.p(q)) : W)(inWork(s.fr, s.b));
  // which way the tool points, in the work frame: a leaning move's own direction, a tilted operation's, a lathe tool's (radially out; a drill along Z)
  const dirM0 = s.ta ? s.ta : s.fr && s.fr.Q ? mulMV(s.fr.Q, [0, 0, 1]) : lathe && tool.kind !== 'drill' ? [1, 0, 0] : [0, 0, 1];
  const dirM = flipT ? T0.n(dirM0) : dirM0;
  const up = [0, 1, 2].map((i) => ax.x[i] * dirM[0] + ax.y[i] * dirM[1] + ax.z[i] * dirM[2]);
  return { rad, h, tip, up, body: tool.holder && !lathe && ph.kind !== 'probe' ? toolOutline(tool) : null, hit: holderHitAt(s), fixtureHit: fixtureHitAt(s) };
}
function drawTool(host) {
  const { view, THREE } = host;
  view.setOverlay('manufacture-tool', null);
  const r = S.result, all = segs(host);
  if (!r || !all.length || !(S.play > 0)) return;
  const p = toolPose(host, all[Math.min(all.length, S.play) - 1]);
  if (!p) return;
  view.setOverlay('manufacture-tool', toolObject(THREE, p, '#8a94a3', 0.8));
}

// ---------------------------------------------------------------- 0.14 MW.602: the simulation in a window of its own

/** What the window draws, from the result already made (no second simulation): the stock in world space, the path as lines, the tool's pose per move. */
function simData(host) {
  const r = S.result, st = S.resultFor;
  if (!r || !st || !r.zmap) return null;
  const all = segs(host), W = toWorldFn(r), turn = turnAt(host), T = turn === null ? null : turnFn(r, st);
  // 0.14 MW.476: two sides give three stocks: both sides done (at the start), side A alone, and both sides seen turned over
  const inView = (zm, turned) => {
    const P = zm.positions, out = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const q = [P[i], P[i + 1], P[i + 2]], w = W(turned ? T.p(q) : q); out[i] = w[0]; out[i + 1] = w[1]; out[i + 2] = w[2]; }
    return { pos: out, idx: zm.indices, colors: zm.colors && zm.colors.length === P.length ? zm.colors : null };
  };
  const stock = inView(r.zmap, false), pos = stock.pos;
  const flat = [], ends = new Int32Array(all.length + 1);
  all.forEach((s, j) => {
    const pts = segPoints(s, 0.05), WO = T ? W : wFor(r, st, s.op);   // two sides: each side's path in its own view
    for (let i = 0; i < pts.length - 1; i++) flat.push(...WO(inWork(s.fr, pts[i])), ...WO(inWork(s.fr, pts[i + 1])));
    ends[j + 1] = flat.length / 3;
  });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[i + a]); hi[a] = Math.max(hi[a], pos[i + a]); }
  const gouges = r.paths.filter((p) => p.kind !== 'manual').map((p) => ({ name: (opOf(st, p.op) || {}).name || '', n: p.sim ? p.sim.gouges || 0 : 0 }));
  return {
    segs: all, nameOf: (id) => (opOf(st, id) || {}).name || '',
    stock, ...(T ? { turn, stockA: inView(r.zmapA, false), stockB: inView(r.zmap, true) } : {}), trail: { pos: new Float32Array(flat), ends }, bbox: [lo, hi],
    pose: (k) => toolPose(host, all[Math.min(all.length, k) - 1], !!T), red: new Float32Array(holderRed(host)), fixtures: fixtureWorld(host, st, S.resultRg), machine: (() => { const m = T ? null : machineWorld(host, st, S.resultRg); return m ? { table: m.table, lines: m.lines } : null; })(), fixtureHits: fixtureRed(host).length / 6,
    cycle: r.time.sides ? t('mfg.sides.times', { a: time(r.time.sides.a), b: time(r.time.sides.b), total: time(r.time.seconds) }) : r.time.plain ? t('mfg.time.both', { time: time(r.time.seconds), plain: time(r.time.plain) }) : time(r.time.seconds), sheet: !!r.sheet, gougeTotal: r.report.gouges, deepest: fmt(r.report.deepest), gouges,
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
/** The window takes the table with a new picture of the result (no new simulation). */
const simRefresh = () => { if (S.simWin && S.simWin.isOpen() && S.simWin.refresh) S.simWin.refresh(); };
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
  if (ev.target !== host.view.canvas || ev.button !== 0 || S.pickStart) return;   // 0.15 MW.742: a click while picking a start is the start's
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
  return [...tabShapeField(host, op, K), ...out];
}
/** 0.16 MW.1804: how 3D roughing clears, and the numbers of Even load (each written only when used). */
function evenFields(host, op, K) {
  const how = K.sel(ROUGH_CLEARINGS.map((v) => [v, t('mfg.choice.clearing.' + v)]), op.params.clearing || 'rows', (v) => edit(host, t('mfg.param.clearing'), (st) => {
    const o = opOf(st, op.id);
    if (v === 'even') o.params.clearing = v; else for (const k of ['clearing', ...ROUGH_EVEN_NUMBERS.map((n) => n[0])]) delete o.params[k];
  }));
  how.dataset.mparam = 'clearing';
  const out = [...K.field(t('mfg.param.clearing'), how)];
  if (op.params.clearing !== 'even') return out;
  const names = { evenWidth: t('mfg.param.even_width'), deepStep: t('mfg.param.deep_step'), fineStep: t('mfg.param.fine_step') };
  for (const [k, lo, hi] of ROUGH_EVEN_NUMBERS) {
    const input = K.num(op.params[k] ?? (k === 'evenWidth' ? 0.15 : null), (v) => edit(host, names[k], (st) => { const o = opOf(st, op.id); if (v === null) delete o.params[k]; else o.params[k] = v; }), { min: lo, max: hi, nullable: true, q: k === 'evenWidth' ? null : 'len' });
    input.dataset.mparam = k;
    out.push(...K.field(names[k], input));
  }
  out.push(host.el('p', { className: 'pc-note span', dataset: { mevennote: '1' } }, t('mfg.rough.even.note')));
  return out;
}

/** 0.16 MW.1753: a choice that is written only when it is not the first of its list. */
function optionalChoice(host, op, K, key, list, label, words) {
  const sel = K.sel(list.map((v) => [v, words(v)]), op.params[key] || list[0], (v) => edit(host, label, (st) => { const o = opOf(st, op.id); if (v === list[0]) delete o.params[key]; else o.params[key] = v; }));
  sel.dataset.mparam = key;
  return K.field(label, sel);
}
const tabShapeField = (host, op, K) => optionalChoice(host, op, K, 'tabShape', TAB_SHAPES, t('mfg.param.tab_shape'), (v) => t('mfg.choice.tab_shape.' + v));
// ---------------------------------------------------------------- 0.15 MW.742: leads, the picked start, drill extras

/** The open Contour and what its toolpath said about where each closed path starts (info.startView), or null. */
function startsOf(host) {
  const op = opOf(study(host), S.op);
  if (S.tab !== 'ops' || !op || op.type !== 'contour' || op.restOf || !S.result || S.finished) return null;
  const ph = S.result.paths.find((p) => p.op === op.id);
  const views = ph && ph.info && ph.info.startView;
  return views && views.length ? { op, views } : null;
}
/** A dot where each path is entered; while picking, the outlines to click, drawn at the stock's top. */
function drawStarts(host) {
  const { view, THREE } = host;
  view.setOverlay('manufacture-start', null);
  const th = startsOf(host);
  if (!th) return;
  const W = toWorldFn(S.result), z = S.result.stock.max[2] + 0.05, g = new THREE.Group(), dots = [], lines = [];
  for (const v of th.views) {
    dots.push(...W([v.at[0], v.at[1], z]));
    if (S.pickStart === th.op.id) v.pts.forEach((a, k) => { const b = v.pts[(k + 1) % v.pts.length]; lines.push(...W([a[0], a[1], z]), ...W([b[0], b[1], z])); });
  }
  if (lines.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#2fa36b', depthTest: false })); l.renderOrder = 43; g.add(l);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#2fa36b', size: 12, sizeAttenuation: false, depthTest: false })); pts.renderOrder = 44; g.add(pts);
  g.userData.starts = th.views.map((v) => ({ i: v.i, at: v.at, picked: v.picked }));
  view.setOverlay('manufacture-start', g);
}
/** Keep, change or drop (share null) the start of path i: [path, share of its length] in the operation. */
function setStart(host, op, i, share) {
  edit(host, t('mfg.undo.start_point'), (st) => {
    const o = opOf(st, op.id), list = (o.params.startAt || []).filter((e) => e[0] !== i);
    if (share !== null) list.push([i, share]);
    if (list.length) o.params.startAt = list.sort((a, b) => a[0] - b[0]); else delete o.params.startAt;
  });
}
/** A click while picking a start: the nearest outline point. true = the click was for the start. */
function startClick(host, ev) {
  const th = startsOf(host);
  if (!ev || !th || S.pickStart !== th.op.id) return false;
  const w = workAt(host, ev);
  if (!w) return false;
  let best = null;
  for (const v of th.views) { v.cum = null; const n = nearOnLoop(v, w.q); if (n.d < w.tol * 4 && (!best || n.d < best.d)) best = { v, ...n }; }
  if (!best) { host.status(t('mfg.start.miss'), true); return true; }
  S.pickStart = null;
  setStart(host, th.op, best.v.i, +best.s.toFixed(9));
  host.status(t('mfg.start.set'));
  host.renderPanel();
  return true;
}
/** 0.16 MW.1768 Radial and Spiral: what the settings come to, and picking the centre on the model. */
function roundBlock(host, op, p, K) {
  const { el } = host, out = [], i = p && p.info;
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  if (i && op.type === 'radial' && i.spokes) out.push(el('p', { className: 'pc-note span', dataset: { mroundnote: '1' } }, t('mfg.round.spoke_note', { n: i.spokes, angle: fmt(i.spokeAngle, 3), s: fmt(i.stepover, 3) })));
  if (i && op.type === 'spiral' && i.turns) out.push(el('p', { className: 'pc-note span', dataset: { mroundnote: '1' } }, t('mfg.round.spiral_note', { turns: fmt(i.turns, 1), s: fmt(i.stepover, 3) })));
  const on = S.pickCentre === op.id;
  const acts = el('div', { className: 'pc-actions span' }, K.btn(on ? t('mfg.round.pick_cancel') : t('mfg.round.pick_center'), () => { S.pickCentre = on ? null : op.id; S.picking = false; S.pickOrient = false; S.pickStart = null; host.status(on ? t('mfg.pick.done') : t('mfg.round.picking'), !on); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc' + (on ? ' is-primary' : ''), { dataset: { mpickcentre: '1' }, 'aria-pressed': String(on) }));
  if (op.params.centerX !== null || op.params.centerY !== null) acts.append(K.btn(t('mfg.round.middle'), () => { S.pickCentre = null; set(t('mfg.round.middle'), (o) => { o.params.centerX = null; o.params.centerY = null; }); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mmiddle: '1' } }));
  out.push(acts);
  return out;
}
/** A click while picking a centre. true = the click was for the centre. */
function centreClick(host, ev) {
  const op = opOf(study(host), S.pickCentre);
  if (!ev || !op || S.pickCentre !== S.op || !S.result) return false;
  const w = workAt(host, ev);
  if (!w) return false;
  const x = +w.q[0].toFixed(3), y = +w.q[1].toFixed(3);
  S.pickCentre = null;
  edit(host, t('mfg.round.pick_center'), (s) => { const o = opOf(s, op.id); o.params.centerX = x; o.params.centerY = y; });
  host.status(t('mfg.round.picked', { x: fmt(x, 3), y: fmt(y, 3) }));
  host.renderPanel();
  return true;
}
/** Contour: the lead-in, the lead-out and the start point. */
function leadBlock(host, op, p, K) {
  const { el } = host, out = [];
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  for (const [key, lenKey, name, lenName] of [['leadIn', 'leadInLen', 'mfg.param.lead_in', 'mfg.param.lead_in_len'], ['leadOut', 'leadOutLen', 'mfg.param.lead_out', 'mfg.param.lead_out_len']]) {
    const kind = op.params[key] || 'arc';
    const sel = K.sel(LEAD_KINDS.map((k) => [k, t('mfg.lead.kind.' + k)]), kind, (v) => { set(t(name), (o) => { if (v === 'arc') delete o.params[key]; else o.params[key] = v; }); host.renderPanel(); });
    sel.dataset.mparam = key;
    out.push(...K.field(t(name), sel));
    if (kind === 'square' || kind === 'tangent') {
      const len = K.num(op.params[lenKey] ?? LEAD_LENGTH, (x) => set(t(lenName), (o) => { o.params[lenKey] = x; }), { min: 0.1, max: 500, q: 'len' });
      len.dataset.mparam = lenKey;
      out.push(...K.field(t(lenName), len));
    }
  }
  out.push(el('p', { className: 'pc-note span', dataset: { mleadnote: '1' } }, t('mfg.lead.note')));
  const views = (p && p.info && p.info.startView) || [];
  for (const v of views.slice(0, 12)) {
    const name = views.length > 1 ? t('mfg.start.along_n', { n: v.i + 1 }) : t('mfg.start.along');
    const kept = (op.params.startAt || []).find((e) => e[0] === v.i);
    const num = K.num(kept ? +(kept[1] * 100).toFixed(3) : null, (x) => { setStart(host, op, v.i, x === null ? null : x / 100); host.renderPanel(); }, { min: 0, max: 100, nullable: true });
    num.dataset.mstart = String(v.i); num.setAttribute('aria-label', name);
    out.push(...K.field(name, num));
  }
  if (views.length) {
    const on = S.pickStart === op.id;
    const acts = el('div', { className: 'pc-actions span' }, K.btn(on ? t('mfg.start.cancel') : t('mfg.start.pick'), () => { S.pickStart = on ? null : op.id; S.picking = false; S.pickOrient = false; host.status(on ? t('mfg.pick.done') : t('mfg.start.picking'), !on); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc' + (on ? ' is-primary' : ''), { dataset: { mpickstart: '1' }, 'aria-pressed': String(on) }));
    if (op.params.startAt) acts.append(K.btn(t('mfg.start.auto'), () => { S.pickStart = null; set(t('mfg.undo.start_point'), (o) => { delete o.params.startAt; }); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mstartauto: '1' } }));
    out.push(acts, el('p', { className: 'pc-note span' }, t('mfg.start.note')));
  }
  return out;
}
const holeCache = new WeakMap();
/** The part's round holes along the operation's tool direction (kept until the part or the direction changes). */
function holesOf(host, st, op) {
  const rg = host.regen;
  if (!rg || !rg.mesh || !rg.faces) return [];
  const key = JSON.stringify([st.setup.axis, op.orient || null]);
  let by = holeCache.get(rg);
  if (!by) holeCache.set(rg, (by = new Map()));
  if (!by.has(key)) { try { by.set(key, machineModel(rg, st.setup, op.orient).holes().map((h) => ({ d: h.d }))); } catch { return []; } }
  return by.get(key);
}
/** Drill: the wait at the bottom, shrinking pecks, the diameter range and the sizes found. */
function drillBlock(host, st, op, p, K) {
  const { el } = host, out = [];
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  const opt = (key, name, max, shown, keepZero = false) => {
    const num = K.num(shown, (x) => { set(t(name), (o) => { if (x > 0 || keepZero) o.params[key] = x; else delete o.params[key]; }); host.renderPanel(); }, { min: keepZero ? 0.05 : 0, max, q: /^(peck|dia|chamferDia|pitch|tapDepth)/.test(key) ? 'len' : null });
    num.dataset.mparam = key;
    out.push(...K.field(t(name), num));
  };
  const note = (key, vars, mark, kinds) => out.push(el('p', { className: 'pc-note span', dataset: { [mark]: '1' } }, kinds ? PU.say(t, key, vars, kinds) : t(key, vars)));
  const tl = st.tools.find((x) => x.id === op.tool), fin = HOLE_CYCLES.includes(op.params.cycle) ? op.params.cycle : null;   // MW.1751
  const tip = tl && !fin && toolProfile(tl).tip;
  if (fin && tl?.kind !== CYCLE_TOOL[fin]) out.push(el('p', { className: 'pc-msg is-warn span', role: 'status', dataset: { mneedtool: fin } }, t('mfg.hole.need_' + fin)));
  if (fin === 'tap') {
    opt('pitch', 'mfg.param.pitch', 10, op.params.pitch ?? tl?.pitch ?? 0);
    opt('tapDepth', 'mfg.param.tap_depth', 1000, op.params.tapDepth || 0);
    const th = threadOfOp(host.part.features, op);
    if (th) note(th.mixed ? 'mfg.hole.mixed' : 'mfg.hole.from_hole', th.mixed ? {} : { size: th.size }, th.mixed ? 'mtapmixed' : 'mtapfrom');
    note('mfg.hole.tap_note', {}, 'mtapnote');
    if (tl?.leftHand) note('mfg.hole.left_note', {}, 'mtapleft');
    if (p && p.speeds && p.info?.pitch) note('mfg.hole.tap_feed', { pitch: fmt(p.info.pitch), rpm: p.speeds.rpm, feed: fmt(p.speeds.feed) }, 'mtapfeed', { pitch: 'len', feed: 'feed' });
  }
  if (fin === 'bore') {
    const way = K.sel([['feed', t('mfg.choice.bore_out.feed')], ['stop', t('mfg.choice.bore_out.stop')]], op.params.boreOut || 'feed', (v) => { set(t('mfg.param.bore_out'), (o) => { if (v === 'stop') o.params.boreOut = v; else delete o.params.boreOut; }); host.renderPanel(); });
    way.dataset.mparam = 'boreOut';
    out.push(...K.field(t('mfg.param.bore_out'), way));
    if (op.params.boreOut === 'stop') note('mfg.hole.stop_note', {}, 'mborestop');
  }
  if (tip && op.params.fullDiameter) note('mfg.drill.tip_note', { tip: fmt(tip) }, 'mtipnote', { tip: 'len' });
  {   // 0.16 MW.1013: the order of the holes and a chamfer at the rim, both written only when not the default
    const how = K.sel(HOLE_ORDERS.map((c) => [c, choice('order', c)]), op.params.order || 'near', (v) => { set(t('mfg.param.hole_order'), (o) => { if (v === 'near') delete o.params.order; else o.params.order = v; }); host.renderPanel(); });
    how.dataset.mparam = 'order';
    out.push(...K.field(t('mfg.param.hole_order'), how));
    if (p && p.info && p.info.noPickOrder) note('mfg.drill.no_pick_order', {}, 'mnopickorder');
    if (p && p.info && p.info.travel !== undefined) note('mfg.drill.travel', { len: fmt(p.info.travel, 0) }, 'mtravel', { len: 'len' });
    if (!fin) opt('chamferDia', 'mfg.param.chamfer_dia', 250, op.params.chamferDia || 0);
    if (!fin && op.params.chamferDia > 0) {
      if (tl && !tip) note('mfg.drill.chamfer_flat', {}, 'mchamflat');
      else if (p && p.info && p.info.chamferDepth !== undefined) { note('mfg.drill.chamfer_depth', { depth: fmt(p.info.chamferDepth) }, 'mchamdepth', { depth: 'len' }); note('mfg.drill.chamfer_cycle', {}, 'mchamcycle'); }
    }
  }
  if (fin !== 'tap') opt('dwell', 'mfg.param.dwell', 600, op.params.dwell || 0);
  if (fin !== 'tap' && op.params.dwell > 0) note('mfg.drill.dwell_note', {}, 'mdwellnote');
  if (!fin && op.params.cycle !== 'drill') {
    opt('peckReduce', 'mfg.param.peck_reduce', 100, op.params.peckReduce || 0);
    if (op.params.peckReduce > 0) {
      opt('peckMin', 'mfg.param.peck_min', 100, op.params.peckMin ?? Math.min(1, op.params.peck), true);
      note('mfg.drill.reduce_note', {}, 'mreducenote');
      if (p && p.info && p.info.pecks) note('mfg.drill.pecks', { list: p.info.pecks.slice(0, 40).map((v) => fmt(v)).join(', ') + (p.info.pecks.length > 40 ? ', …' : '') }, 'mpecks', { list: 'len' });
    }
  }
  opt('diaMin', 'mfg.param.dia_min', 250, op.params.diaMin || 0);
  opt('diaMax', 'mfg.param.dia_max', 250, op.params.diaMax || 0);
  if ((op.params.diaMin > 0 || op.params.diaMax > 0) && op.geo.faces.length) note('mfg.drill.range_unused', {}, 'mrangeunused');
  const sizes = holeSizes(holesOf(host, st, op), op.params.diaMin || 0, op.params.diaMax || 0);
  if (sizes.length) {
    const dl = el('dl', { className: 'pc-dl span', dataset: { mholesizes: '1' } });
    for (const g of sizes.slice(0, 40)) dl.append(el('dt', { dataset: { mhole: fmt(g.d), in: g.inRange ? '1' : '0' } }, t(g.inRange ? 'mfg.drill.size_in' : 'mfg.drill.size_row', { d: dim(g.d), n: g.n })),
      el('dd', {}, g.threads.length ? t('mfg.drill.taps', { list: g.threads.join(', ') }) : t('mfg.drill.no_tap')));
    out.push(el('p', { className: 'pc-props-sub span' }, t('mfg.drill.sizes')), dl);
  }
  return out;
}
/** A solid from a flat outline (and holes), between two heights, in the work frame → world. */
let finTurn = null;   // 0.16 MW.1157: set while the finished view is drawn in the turned view
function solid(host, outer, holes, z0, z1, color, opacity = 1) {
  const { THREE } = host, W0 = toWorldFn(S.result), W = finTurn ? (q) => W0(finTurn.p(q)) : W0;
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
/** 0.16 MW.1753: a triangular tab: the box's foot at z0, its ridge at z1. */
function wedge(host, tb, color) {
  const { THREE } = host, W0 = toWorldFn(S.result), W = finTurn ? (q) => W0(finTurn.p(q)) : W0;
  const [a, b, c, d] = tb.poly, [e, f] = tb.ridge;
  const at = (q, z) => W([q[0], q[1], z]);
  const A = at(a, tb.z0), B = at(b, tb.z0), C = at(c, tb.z0), D = at(d, tb.z0), E = at(e, tb.z1), F = at(f, tb.z1);
  const tris = [A, B, C, A, C, D, A, B, E, D, C, F, A, E, F, A, F, D, B, C, F, B, F, E];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flatMap((q) => [q[0], q[1], q[2]])), 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  m.userData.wedge = true;
  return m;
}
/** What the finished view can show: the contours' cut shapes from the toolpaths (0.16 MW.1157: an inside cut too). */
const cutViews = () => (S.result ? S.result.paths.flatMap((p) => (p.info && p.info.cutView) || []).filter(usableView) : []);
/** The finished part: the model itself, the stock frame round the cut channel (and the openings and pin holes), the tab bridges. Clean solids; not a measure of the cut. */
function drawFinished(host) {
  const { view, THREE } = host, r = S.result;
  view.setOverlay('manufacture-finished', null);
  const cvs = cutViews();
  if (!S.finished || !cvs.length) return;
  const g = new THREE.Group();
  const zt = r.stock.max[2], z0 = r.stock.min[2];
  const box = [[r.stock.min[0], r.stock.min[1]], [r.stock.max[0], r.stock.min[1]], [r.stock.max[0], r.stock.max[1]], [r.stock.min[0], r.stock.max[1]]];
  const st = S.resultFor, T = st && turnedView(st) ? turnFn(r, st) : null;   // the turned view of side B: the same turn the pins and the model get
  const parts = finishedParts(r.paths, r.stock, !!r.sheet);
  const sd = st && st.setup.sides && study(host)?.setup.sides;
  let pins = [], pd = 0;
  if (sd && sd.pins && sd.pins.length) {
    let model = null;
    try { model = machineModel(host.regen, st.setup); } catch { model = null; }
    const sz = pinSizes(st, sd);
    pd = sz.pd;
    pins = sd.pins.filter((q) => !model || !pinProblem(model, sd, q, sz.tr || 3, pd));   // a refused pin (one with a reason) is not drawn
  }
  const holes = pinHoles(pins, pd, 32), dz = sd ? (sd.pinDepth ?? 6) : 0;
  finTurn = T;
  try {
    g.add(solid(host, box, mergeHoles([...parts.frameHoles, ...holes]), z0, zt, '#c9a46a'));   // a pin hole that reaches over the channel is one hole with it   // the board's frame, the channel and the openings through it, the pin holes
    for (const rs of parts.raised) g.add(solid(host, rs.outline, rs.holes, rs.z[0], rs.z[1], '#9fb4cc'));   // a drawing has no model of its own: its outline raised, with its openings cut out
    for (const tb of parts.tabs) g.add(tb.ridge ? wedge(host, tb, '#d9822b') : solid(host, tb.poly, [], tb.z0, tb.z1, '#d9822b'));
    if (dz > 0) for (const h of holes) {   // the part of each hole below the stock: a thin dark wall down to the pin depth
      const cx = h.reduce((a, q) => a + q[0], 0) / h.length, cy = h.reduce((a, q) => a + q[1], 0) / h.length;
      const ring = solid(host, h, [h.map((q) => [cx + (q[0] - cx) * 0.85, cy + (q[1] - cy) * 0.85])], z0 - dz, z0, '#3a3228');
      ring.material.opacity = 0.55; ring.material.transparent = true; ring.userData.pinWall = true;
      g.add(ring);
    }
  } finally { finTurn = null; }
  g.userData.pinHoles = holes.length;
  view.setOverlay('manufacture-finished', g);
}
function marks(host) {
  drawShapes(host);
  drawTabs(host);
  drawStarts(host);
  const st = study(host), op = opOf(st, S.op), rg = host.regen;
  if (!op || !rg || !rg.faces || S.tab !== 'ops') { host.view.setMarks(null); return; }
  const faces = op.geo.faces.map((f) => rg.faces.findIndex((x) => x.name === f.name && Math.hypot(x.at[0] - f.at[0], x.at[1] - f.at[1], x.at[2] - f.at[2]) < 1e-3)).filter((i) => i >= 0);
  const edges = op.geo.edges.map((e) => rg.edges.findIndex((x) => x.key === [...e.faces].sort().join('|') && Math.hypot(x.at[0] - e.at[0], x.at[1] - e.at[1], x.at[2] - e.at[2]) < 1e-3)).filter((i) => i >= 0);
  host.view.setMarks({ faces, edges });
}

// ---------------------------------------------------------------- operations

// MW.900: put a new operation behind `afterId` (and its detail operations, on its side), or at the end
function placeOp(s, made, afterId) {
  const after = afterId ? opOf(s, afterId) : null;
  if (!after) { s.ops.push(made); return; }
  let at = s.ops.indexOf(after) + 1;
  while (at < s.ops.length && s.ops[at].restOf === after.id) at++;
  if (after.side === 'b' && s.setup.sides && (made.type === 'manual' || canTilt(made.type))) made.side = 'b';
  s.ops.splice(at, 0, made);
}

function addOp(host, type, afterId = null) {
  if (type === 'manual') { addManual(host, afterId); return; }
  const flatJob = sheetJob(host);
  if (flatJob && type !== 'pocket' && type !== 'contour') { host.status(t('mfg.sk.needs_solid')); return; }
  if (!flatJob && !(host.regen?.exact || host.regen?.named)) { host.status(exactWhy(t('kernel.what.manufacture'), t('mfg.need.exact_loading'))); return; }
  let made = null;
  edit(host, t('mfg.undo.add_op', { op: OP_TYPES[type].toLowerCase() }), (s) => {
    const want = TOOL_FOR[type];
    let tool = want.map((k) => s.tools.find((t) => t.kind === k)).find(Boolean);
    // the starter tools are a mill's: the first turning or probing operation brings its own tool (a turning insert, a grooving blade, a probe)
    if (!tool && KINDS[want[0]] && (KINDS[want[0]].lathe || KINDS[want[0]].probe || want[0] === 'threadmill')) {
      tool = newTool(want[0], { id: 'tl' + Date.now().toString(36), number: Math.min(999, Math.max(0, ...s.tools.map((x) => x.number)) + 1) });
      s.tools.push(tool);
    }
    made = newOp(type, { tool: tool ? tool.id : null, name: uniqueName(s, OP_TYPES[type]) });
    placeOp(s, made, afterId);
  });
  S.tab = 'ops'; S.op = made.id; S.picking = !!NEEDS_GEO[type]; S.pickOrient = false;
  host.renderPanel();
  if (S.picking) host.status(type === 'bore' ? t('mfg.pick.start_bore') : type === 'threadmill' ? t('mfg.pick.start_thread') : type === 'drill' ? t('mfg.pick.start_drill') : type === 'probe' ? t('mfg.pick.start_probe') : flatJob ? t('mfg.sk.pick') : t('mfg.pick.start'), true);
}
/**
 * 0.16 MW.1037: Drill the part's holes. A table of the hole sizes with the drill each would use; Make adds one Drill operation per
 * ticked size (and the drills that are new) in one undo step, after the last operation of the side that is open.
 */
async function drillHoles(host) {
  const flatJob = sheetJob(host);
  if (flatJob) { host.status(t('mfg.sk.needs_solid')); return; }
  if (!(host.regen?.exact || host.regen?.named)) { host.status(exactWhy(t('kernel.what.manufacture'), t('mfg.need.exact_loading'))); return; }
  const st0 = study(host) || newStudy();
  let groups;
  try {
    const side = st0.setup.sides && opOf(st0, S.op)?.side === 'b' ? 'b' : 'a';   // the side that is open: the one the selected operation is on
    const model = machineModel(host.regen, st0.setup, null, side);
    groups = holeGroups(model.holes(), st0.tools, savedLibrary(), st0.ops, { stockTop: model.stock.max[2], faceOf: (ref) => model.faceIndex(ref), side });
  } catch (e) { host.status(e && e.message ? e.message : String(e), true); return; }
  if (!groups.length) { host.status(t('mfg.holes.none')); return; }
  const { el } = host, ticks = [];
  const rows = groups.map((g, i) => {
    const box = el('input', { type: 'checkbox', checked: !g.done, id: 'pc-mholes-' + i, dataset: { mholetick: String(i) } });
    ticks.push(box);
    const tl = g.tool.tool, src = t('mfg.holes.src.' + g.tool.from);
    const depth = dim(g.depth);
    return el('li', { dataset: { mholeline: fmt(g.d), mholedone: g.done ? '1' : '0', mholefrom: g.tool.from, mholedeep: g.deep ? '1' : '0' } },
      el('label', { htmlFor: 'pc-mholes-' + i }, box, ' ', t('mfg.drill.size_row', { d: dim(g.d), n: g.n })),
      el('div', { className: 'pc-note' }, t('mfg.holes.depth_' + g.through, { depth }) + (g.threads.length ? ' · ' + t('mfg.drill.taps', { list: g.threads.join(', ') }) : '')),
      el('div', { className: 'pc-note' }, t('mfg.holes.drill', { name: tl.name, src })),
      ...(g.done ? [el('div', { className: 'pc-note', dataset: { mholehas: '1' } }, '✓ ' + t('mfg.holes.done'))] : []),
      ...(g.deep ? [el('div', { className: 'pc-msg is-warn', role: 'status' }, '⚠ ' + t('mfg.holes.deep', { need: dim(g.reach), flute: dim(tl.fluteLen) }))] : []));
  });
  const body = el('div', { dataset: { mholes: String(groups.length) } }, el('p', {}, t('mfg.holes.intro')),
    el('ul', { className: 'pc-list', style: 'list-style:none;padding:0;margin:0' }, ...rows),
    ...(groups.left ? [el('p', { className: 'pc-note' }, t('mfg.holes.left', { n: groups.left }))] : []));
  const plain = 'pc-btn btn-line btn-xs-cc';
  const answer = host.ask({ title: t('mfg.holes.title'), body, buttons: [['cancel', t('app.btn.cancel'), plain], ['make', t('mfg.holes.make'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  const sync = () => { const b = body.closest('dialog')?.querySelector('button[data-key="make"]'); if (b) b.disabled = !ticks.some((x) => x.checked); };
  for (const x of ticks) x.addEventListener('change', sync);
  sync();
  if ((await answer) !== 'make') return;
  const picked = ticks.map((x, i) => (x.checked ? i : -1)).filter((i) => i >= 0);
  if (!picked.length) return;
  let made = null;
  edit(host, t('mfg.undo.holes'), (s) => {
    made = holeOps(groups, picked, s);
    s.tools.push(...made.tools);
    // after the last operation of the side that is open (the side of the selected operation; side A with none)
    const side = s.setup.sides && opOf(s, S.op)?.side === 'b' ? 'b' : 'a';
    if (side === 'b') for (const o of made.ops) o.side = 'b';
    let at = s.ops.length;
    if (side === 'a' && s.setup.sides) { at = 0; s.ops.forEach((o, i) => { if (o.side !== 'b') at = i + 1; }); }
    s.ops.splice(at, 0, ...made.ops);
  });
  S.tab = 'ops'; S.op = made.ops[0].id; S.picking = false; S.pickOrient = false;
  host.renderPanel();
  const said = t('mfg.holes.made', { ops: made.ops.length, tools: made.tools.length });
  host.status(said); S.note = said;   // said again when the toolpaths are ready
}
// 0.15 MW.725: a step of the person's own G-code. It needs no tool, no geometry and no solid.
function addManual(host, afterId = null) {
  let made = null;
  edit(host, t('mfg.undo.add_manual'), (s) => { made = newOp('manual', { name: uniqueName(s, OP_TYPES.manual) }); placeOp(s, made, afterId); });
  S.tab = 'ops'; S.op = made.id; S.picking = false; S.pickOrient = false;
  host.renderPanel();
  host.status(t('mfg.manual.added'));
}
function renderManual(host, box, st, op, K) {
  const { el } = host;
  const i = st.ops.indexOf(op);
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-mname', value: op.name, maxLength: 80 });
  name.addEventListener('change', () => set(t('mfg.undo.rename_op'), (o) => { o.name = name.value.trim() || OP_TYPES.manual; }));
  const g = el('div', { className: 'pc-props' }, el('p', { className: 'pc-props-sub' }, OP_TYPES.manual), ...K.field(t('mfg.op.name'), name));
  if (st.setup.sides) {
    const sideSel = K.sel([['a', t('mfg.sides.a')], ['b', t('mfg.sides.b')]], op.side === 'b' ? 'b' : 'a', (v) => set(t('mfg.sides.op_side'), (o) => { if (v === 'b') o.side = 'b'; else delete o.side; }));
    sideSel.dataset.mopside = '1';
    g.append(...K.field(t('mfg.sides.op_side'), sideSel));
  }
  const area = el('textarea', { className: 'pc-input', id: 'pc-mlines', rows: 6, wrap: 'off', 'aria-label': t('mfg.manual.lines'), 'aria-describedby': 'pc-mlines-warn', dataset: { mlines: '1' } });
  area.value = (op.lines || []).join('\n');
  area.spellcheck = false;
  for (const [k, v] of [['font-family', 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'], ['width', '100%'], ['white-space', 'pre'], ['overflow', 'auto']]) area.style.setProperty(k, v);   // i18n-ignore: a font list and CSS
  const warn = el('div', { className: 'pc-msg is-warn', id: 'pc-mlines-warn', role: 'status', dataset: { mmanualwarn: '1' } }, el('p', {}, t('mfg.manual.not_read')));
  const say = () => { warn.hidden = !manualNotRead(area.value.split('\n')); };
  area.addEventListener('input', say);
  area.addEventListener('change', () => {
    const lines = cleanManualLines(area.value);
    const cut = area.value.replace(/\s+$/, '').split('\n');
    if (cut.length > MANUAL_LIMITS.lines || cut.some((l) => Array.from(l).length > MANUAL_LIMITS.chars)) host.status(t('mfg.manual.cut', { lines: MANUAL_LIMITS.lines, chars: MANUAL_LIMITS.chars }), true);
    area.value = lines.join('\n');
    set(t('mfg.undo.manual_lines'), (o) => { if (JSON.stringify(o.lines) === JSON.stringify(lines)) return; o.lines = lines; });
  });
  say();
  const acts = el('div', { className: 'pc-actions' },
    K.btn(t('mfg.op.up'), () => edit(host, t('mfg.undo.move_op'), (s) => { if (i === 0) return false; const [x] = s.ops.splice(i, 1); s.ops.splice(i - 1, 0, x); }), 'pc-btn btn-line btn-xs-cc', { disabled: i === 0, dataset: { mup: '1' } }),
    K.btn(t('mfg.op.down'), () => edit(host, t('mfg.undo.move_op'), (s) => { if (i === s.ops.length - 1) return false; const [x] = s.ops.splice(i, 1); s.ops.splice(i + 1, 0, x); }), 'pc-btn btn-line btn-xs-cc', { disabled: i === st.ops.length - 1, dataset: { mdown: '1' } }),
    K.btn(op.suppressed ? t('mfg.op.unsuppress') : t('mfg.op.suppress'), () => set(op.suppressed ? t('mfg.undo.unsuppress') : t('mfg.undo.suppress'), (o) => { o.suppressed = !o.suppressed; }), 'pc-btn btn-line btn-xs-cc', { dataset: { msuppress: '1' } }),
    K.btn(t('mfg.op.delete'), () => { edit(host, t('mfg.undo.delete_op'), (s) => { s.ops = s.ops.filter((o) => o.id !== op.id); }); S.op = null; host.renderPanel(); }, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { mdelete: '1' } }));
  box.append(el('div', { className: 'pc-block' }, g, el('p', { className: 'pc-note' }, t('mfg.manual.lines')), area, warn,
    el('p', { className: 'pc-note' }, t('mfg.manual.note', { lines: MANUAL_LIMITS.lines, chars: MANUAL_LIMITS.chars })), acts));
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
    if (op.type === 'drill' || op.type === 'bore' || op.type === 'threadmill') {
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
  if (op.type === 'blend') return { why: t('mfg.why.blend_edges') };
  if (op.type === 'deburr') return { why: t('mfg.why.deburr_edges') };   // 0.16 MW.1783
  const f = rg.faces[hit.face];
  const dot = (a) => a[0] * ax[0] + a[1] * ax[1] + a[2] * ax[2];
  if (f.type === 'plane') {
    if (op.type === 'drill') return { why: t('mfg.why.drill_axis') };
    if (op.type === 'bore' || op.type === 'threadmill') return { why: t('mfg.why.round_only') };   // 0.16 MW.1752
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
  if (op.type === 'deburr') { leaveOut(host, st, op, p.edge); return; }   // 0.16 MW.1783
  if (chain && p.edge !== undefined && (op.type === 'contour' || op.type === 'blend')) {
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
  // 0.16 MW.1752: a round face for bore or thread milling; a thread of the part on it says size, pitch and length
  let thread = null;
  if (p.face !== undefined && (op.type === 'bore' || op.type === 'threadmill')) {
    const ref = faceRef(rg.faces[p.face]), taking = !op.geo.faces.some((f) => f.name === ref.name && Math.hypot(f.at[0] - ref.at[0], f.at[1] - ref.at[1], f.at[2] - ref.at[2]) < 1e-3);
    const info = taking ? roundInfo(host, st, op, ref) : null;
    if (info && !info.hole && op.type === 'bore') { host.status(t('mfg.why.bore_holes')); return; }
    if (info && op.type === 'threadmill') {
      thread = threadForRound(info, rg.threads, host.part.features, info.toM);
      if (thread && op.geo.faces.length && op.params.diameter > 0 && (Math.abs(op.params.diameter - thread.diameter) > 1e-6 || Math.abs(op.params.pitch - thread.pitch) > 1e-6)) { host.status(t('mfg.thread.other_size')); return; }
      if (op.geo.faces.length) thread = null;   // the first face fills the sizes; what was typed since stays
    }
  }
  edit(host, t('mfg.undo.pick', { name: op.name }), (s) => {
    const o = opOf(s, op.id);
    delete o.geo.sketch;   // faces or edges of the solid in place of the sketch's shapes
    if (thread) Object.assign(o.params, thread);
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
/** 0.16 MW.1783: Deburr's picks are the chains it leaves alone: a click takes the whole chain out, a click on one of them puts it back. */
function leaveOut(host, st, op, edge) {
  const rg = host.regen;
  let ids = [edge], model = null;
  try {
    model = machineModel(rg, st.setup, op.orient);
    ids = chainOfEdge(model, st.tools.find((x) => x.id === op.tool), op.params, edge);
  } catch { /* no tool yet, or one that does not suit: the one edge */ }
  if (!model) return;
  const back = op.geo.edges.some((r) => { const k = model.edgeIndex(r); return k === edge || ids.includes(k); });
  if (!back && !ids.length) { host.status(t('mfg.deburr.not_taken')); return; }
  if (back && !ids.includes(edge)) ids = [...ids, edge];
  edit(host, t('mfg.undo.pick', { name: op.name }), (s) => {
    const o = opOf(s, op.id);
    if (back) o.geo.edges = o.geo.edges.filter((r) => !ids.includes(model.edgeIndex(r)));
    else for (const k of ids) o.geo.edges.push(edgeRef(rg.edges[k]));
  });
  host.status(t(back ? 'mfg.deburr.put_back' : 'mfg.deburr.left_chain', { n: ids.length }));
}
/** 0.16 MW.1783: what Deburr says under its settings: what it found, what it could not take and why. */
function deburrBlock(host, op, p) {
  const { el } = host, out = [], d = p && p.info && p.info.deburr;
  const note = (text, id) => out.push(el('p', { className: 'pc-note span', dataset: { [id]: '1' } }, text));
  if (d) {
    note(t('mfg.deburr.found', { edges: d.edges, chains: d.chains }), 'mdeburrfound');
    for (const [k, key] of [['under', 'mfg.deburr.skip_under'], ['vertical', 'mfg.deburr.skip_vertical'], ['shallow', 'mfg.deburr.skip_shallow'], ['over', 'mfg.deburr.skip_over']]) if (d.skipped[k]) note(t(key, { n: d.skipped[k] }), 'mdeburr' + k);
    if (d.trimmed) note(t('mfg.deburr.trimmed', { n: d.trimmed }), 'mdeburrtrimmed');
  }
  note(t('mfg.deburr.note'), 'mdeburrnote');
  return out;
}
/** 0.16 MW.1752: the round face as the machine sees it (this operation's own tilt), with the way from world to machine. */
function roundInfo(host, st, op, ref) {
  try {
    const model = machineModel(host.regen, st.setup, op.orient);
    const i = model.faceIndex(ref);
    const c = i < 0 ? null : model.cylinderInfo(i);
    return c ? { ...c, toM: model.toM } : null;
  } catch { return null; }
}
/** 0.16 MW.1752: what bore and thread milling say under their settings. */
function boreBlock(host, st, op, p, K) {
  const { el } = host, out = [];
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  const note = (key, vars, id, q) => out.push(el('p', { className: 'pc-note span', dataset: { [id]: '1' } }, q ? PU.say(t, key, vars, q) : t(key, vars)));
  const list = (a) => a.map((v) => dim(+v)).join(', ');
  if (op.type === 'bore') {
    for (const [k, key] of [['diaMin', 'mfg.param.dia_min'], ['diaMax', 'mfg.param.dia_max']]) {
      const inp = K.num(op.params[k] || 0, (x) => set(t(key), (o) => { if (x > 0) o.params[k] = x; else delete o.params[k]; }), { min: 0, max: 2000, q: 'len' });
      inp.dataset.mparam = k;
      out.push(...K.field(t(key), inp));
    }
    if (p && p.info && p.info.boreDia) note('mfg.bore.path_note', { list: list(p.info.boreDia) }, 'mborepath');
    note('mfg.bore.feed_note', {}, 'mborefeed');
    return out;
  }
  if (op.geo.faces.length && host.regen) {
    const info = roundInfo(host, st, op, op.geo.faces[0]);
    const th = info ? threadForRound(info, host.regen.threads, host.part.features, info.toM) : null;
    if (th) note('mfg.thread.from_part', { d: dim(th.diameter), pitch: dim(th.pitch) }, 'mthreadfrom');
    else if (info) note('mfg.thread.typed', {}, 'mthreadtyped');
  }
  if (p && p.info && p.info.threadPath) note(p.info.threadInside.every((x) => x) ? 'mfg.thread.path_inside' : p.info.threadInside.some((x) => x) ? 'mfg.thread.path_both' : 'mfg.thread.path_outside', { list: list(p.info.threadPath), turns: fmt(p.info.threadTurns) }, 'mthreadpath');
  note('mfg.thread.feed_note', {}, 'mthreadfeed');
  note('mfg.thread.no_sim', {}, 'mthreadnosim');
  return out;
}
function geoWords(host, op) {
  const rg = host.regen;
  const words = op.geo.faces.map((f) => {
    const x = rg && rg.faces ? rg.faces.find((g) => g.name === f.name) : null;
    if (!x) return t('mfg.geo.gone');
    return x.type === 'cylinder' ? t('mfg.geo.round', { d: dim(2 * x.r) }) : x.type === 'plane' ? t('mfg.geo.flat') : t('mfg.geo.other', { type: x.type });
  });
  const counts = {};
  for (const w of words) counts[w] = (counts[w] || 0) + 1;
  const out = Object.entries(counts).map(([w, n]) => (n > 1 ? t('mfg.geo.times', { n, what: w }) : w));
  if (op.geo.edges.length) out.push(t('mfg.geo.edges', { n: op.geo.edges.length }));
  if (op.geo.sketch?.loops.length) out.push(t('mfg.sk.shapes', { n: op.geo.sketch.loops.length, name: drawn(host).find((x) => x.id === op.geo.sketch.id)?.name || t('mfg.geo.gone') }));
  return out.length ? out.join(', ') : t('mfg.geo.nothing');
}

// ---------------------------------------------------------------- 0.16 MW.900: copy, paste, reuse

const CC = createCamCopy({ S, study, edit, opOf, addOp, shapes: drawn, pickFile, opName: (type) => OP_TYPES[type],
  toolSuits: (type, tool) => !!TOOL_FOR[type]?.includes(tool.kind),
  kinds: (host) => (sheetJob(host) ? [[t('mfg.tb.ops'), ['pocket', 'contour']], [t('mfg.add.own'), ['manual']]]
    : [[t('mfg.tb.ops'), ['face', 'pocket', 'adaptive', 'contour', 'drill', 'bore', 'threadmill', 'chamfer', 'deburr', 'parallel', 'scallop', 'waterline', 'radial', 'spiral', 'flats', 'blend']], ...FAMILIES.map(([label, types]) => [t(label), types])]) });

// ---------------------------------------------------------------- panel

function kit(host) {
  const { el } = host;
  let uid = 0;
  const id = () => 'pc-m' + Math.random().toString(36).slice(2, 8) + (++uid);
  const field = (label, input) => {
    const unit = input.dataset?.unit;   // MW.745: this box shows another unit than the label was written for
    const words = !unit ? label : PU.words(label) !== label ? PU.words(label) : label + ' (' + unit + ')';
    return [el('label', { htmlFor: input.id }, words), input];
  };
  const num = (value, onchange, { min = null, max = null, nullable = false, q = null } = {}) => {   // q: 'len' | 'feed' | 'speed' (MW.745)
    const i = el('input', { type: 'number', className: 'pc-input', id: id(), value: value === null || value === undefined ? '' : fmt(value, 6), step: 'any', inputMode: 'decimal' });
    if (q) PU.boxFor(i, value ?? '', q);
    const shown = i.value;
    const bound = (v) => (q && !PU.isMm() ? PU.num(v, q) : v);
    i.addEventListener('change', () => {
      if (nullable && i.value.trim() === '') { onchange(null); return; }
      const v = q ? PU.boxMm(i.value, q) : Number(i.value);
      if (i.value.trim() === '' || !Number.isFinite(v) || (min !== null && v < min) || (max !== null && v > max)) { host.status(min !== null && max !== null ? t('mfg.num.range', { min: bound(min), max: bound(max) }) : min !== null ? t('mfg.num.from', { min: bound(min) }) : max !== null ? t('mfg.num.to', { max: bound(max) }) : t('mfg.num.any')); i.value = shown; return; }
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
    ...[['ops', t('mfg.tab.ops')], ['setup', t('mfg.tab.setup')], ['tools', t('mfg.tab.tools')], ['cost', t('mfg.tab.cost')]].map(([k, l]) => K.btn(l, () => { S.tab = k; S.picking = false; S.pickStart = null; host.renderPanel(); if (study(host)?.setup.sides) draw(host); }, 'pc-btn btn-line btn-xs-cc' + (S.tab === k ? ' is-primary' : ''), { 'aria-pressed': String(S.tab === k), dataset: { mtab: k } })));
  box.append(el('div', { className: 'pc-block' }, tabs));
  if (S.tab === 'cost') { renderCost(host, box, K); marks(host); return t('mfg.ws.label'); }   // needs no CAM setup
  if (!st) {
    box.append(el('div', { className: 'pc-block' },
      el('p', { className: 'pc-note' }, t('mfg.intro')),
      el('div', { className: 'pc-actions' }, K.btn(t('mfg.new_setup'), () => { edit(host, t('mfg.undo.new_setup'), () => {}); S.tab = 'setup'; host.renderPanel(); }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { mnew: '1' } }),
        K.btn(t('mfg.copy.paste'), () => CC.paste(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.copy.paste.title'), dataset: { mpaste: '1' } }), CC.templatesButton(host, K))));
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
  const dia = K.num(Number.isFinite(sd.pinDia) ? sd.pinDia : null, (v) => set(t('mfg.sides.pins'), (q) => { if (v === null) delete q.pinDia; else q.pinDia = v; }), { min: 0.1, max: 100, nullable: true, q: 'len' }); dia.dataset.mpindia = '1';
  const dep = K.num(sd.pinDepth ?? 6, (v) => set(t('mfg.sides.pins'), (q) => { q.pinDepth = v; }), { min: 0, max: 500, q: 'len' }); dep.dataset.mpindepth = '1';
  g.append(...K.field(t('mfg.sides.pin_dia'), dia), ...K.field(t('mfg.sides.pin_depth'), dep));
  if (tl && Number.isFinite(pd) && Math.abs(pd - tl.d) > 0.01) g.append(el('p', { className: 'pc-note span', dataset: { mpinwarn: '1' } }, PU.say(t, 'mfg.sides.pin_tool_size', { pin: pd, tool: tl.d }, { pin: 'len', tool: 'len' })));
  pins.forEach((p, i) => {
    const why = model ? pinProblem(model, sd, p, tr, pd) : null;
    const move = (k, v) => set(t('mfg.sides.pins'), (q) => {
      const old = q.pins[i].slice(), tw = model ? pinTwin(model, sd, old) : null, j = tw ? q.pins.findIndex((o, n) => n !== i && same(o, tw)) : -1;
      q.pins[i][k] = v;
      if (j >= 0) q.pins[j] = pinTwin(model, sd, q.pins[i]) || q.pins[j];
    });
    const x = K.num(p[0], (v) => move(0, v), { min: -100000, max: 100000, q: 'len' }); x.dataset.mpinx = String(i);
    const y = K.num(p[1], (v) => move(1, v), { min: -100000, max: 100000, q: 'len' }); y.dataset.mpiny = String(i);
    const del = K.btn(t('mfg.sides.pin_del'), () => { removePin(host, i); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mpindel: String(i) } });
    g.append(el('div', { className: 'pc-row', dataset: { mpin: String(i) } }, el('span', {}, t('mfg.sides.pin_n', { n: i + 1 })), x, y, del));
    if (why) g.append(el('p', { className: 'pc-note span', dataset: { mpinwhy: String(i) } }, why));
  });
  g.append(K.btn(t('mfg.sides.pin_add'), () => { editPins(host, t('mfg.sides.pin_add')); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mpinadd: '1' } }), el('p', { className: 'pc-note span' }, t('mfg.sides.pins_note')));
}
/** 0.15 MW.727: what the program has to say about its places: typed stock too small, parts that overlap. */
function patternWarnings(el, r, host) {
  const p = r && r.pattern;
  if (!p) return [];
  const say = (kind, text, fixBtn = null) => el('div', { className: 'pc-msg is-warn span', role: 'status', dataset: { mpatternwarn: kind } }, el('p', {}, text), ...(fixBtn ? [fixBtn] : []));
  return [...(p.outside.length ? [say('outside', t('mfg.pattern.outside', { list: p.outside.slice(0, 20).join(', ') + (p.outside.length > 20 ? ' …' : ''), n: p.outside.length }))] : []),
    ...(p.overlap ? [say('overlap', t('mfg.pattern.overlap'), p.fix && host ? fixButton(fixCtx(host, null), p.fix) : null)] : [])];
}
/** 0.15 MW.727: Pattern of the setup: the same part at more places (rows and columns, or typed offsets). */
function patternBlock(host, g, st, K) {
  const { el } = host;
  const p = st.setup.pattern || null, why = patternRefusal(st);
  g.append(el('p', { className: 'pc-props-sub' }, t('mfg.pattern.title')));
  const put = (next) => edit(host, t('mfg.undo.pattern'), (x) => { if (next) x.setup.pattern = next; else delete x.setup.pattern; });
  if (why) {
    g.append(el('p', { className: 'pc-note span', dataset: { mpatternno: why } }, t('mfg.pattern.no.' + why)));
    if (p) g.append(K.btn(t('mfg.pattern.remove'), () => put(null), 'pc-btn btn-line btn-xs-cc', { dataset: { mpatternremove: '1' } }));
    return;
  }
  const change = (fn) => {
    const next = JSON.parse(JSON.stringify(p));
    fn(next);
    let clean;
    try { clean = cleanPattern(next); } catch (e) { host.status(e.message, true); host.renderPanel(); return; }
    put(clean);
  };
  const turnOn = (kind) => {
    // the first spacing: one part's stock, so the places do not overlap
    const s = !p && S.result && S.result.stock, w = s ? Math.ceil(s.max[0] - s.min[0]) : 100, h = s ? Math.ceil(s.max[1] - s.min[1]) : 100;
    if (!p) put(cleanPattern({ kind, nx: 2, ny: 1, dx: w, dy: h, list: kind === 'list' ? [[0, 0], [w, 0]] : [] }));   // empty: typed places start from the grid's
    else change((q) => {
      // to typed places with none typed yet: start from the places the rows and columns gave
      if (kind === 'list' && !q.list.length) q.list = placesOf(q).map((x) => [x.x, x.y]);
      q.kind = kind;
      if (kind === 'grid') { if (q.nx > 1 && !q.dx) q.dx = w; if (q.ny > 1 && !q.dy) q.dy = h; }
    });
  };
  const kind = K.sel([['', t('mfg.pattern.off')], ['grid', t('mfg.pattern.grid')], ['list', t('mfg.pattern.list')]], p ? p.kind : '', (v) => (v ? turnOn(v) : put(null)));
  kind.dataset.mpattern = 'kind';
  g.append(...K.field(t('mfg.pattern.kind'), kind));
  if (!p) return;
  if (p.kind === 'grid') {
    for (const [key, label, lo, hi] of [['nx', 'mfg.pattern.nx', 1, PATTERN_LIMITS.count], ['dx', 'mfg.pattern.dx', -PATTERN_LIMITS.span, PATTERN_LIMITS.span], ['ny', 'mfg.pattern.ny', 1, PATTERN_LIMITS.count], ['dy', 'mfg.pattern.dy', -PATTERN_LIMITS.span, PATTERN_LIMITS.span]]) {
      const e = K.num(p[key], (v) => change((q) => { q[key] = v; }), { min: lo, max: hi, q: key[0] === 'd' ? 'len' : null });
      e.dataset.mpattern = key;
      g.append(...K.field(t(label), e));
    }
  } else {
    const area = el('textarea', { className: 'pc-input', id: 'pc-mplaces', rows: 5, wrap: 'off', 'aria-label': PU.words(t('mfg.pattern.typed')), dataset: { mpattern: 'list' } });
    const typed = p.list.map(([x, y]) => `${PU.isMm() ? fmt(x, 6) : PU.num(x, 'len', undefined, 6)}, ${PU.isMm() ? fmt(y, 6) : PU.num(y, 'len', undefined, 6)}`).join('\n');
    area.value = typed;
    area.spellcheck = false;
    area.style.setProperty('width', '100%');
    area.addEventListener('change', () => {
      if (area.value === typed) return;
      const typedPlaces = commaRows(area.value);   // MW.1746
      const r = parsePlaces(PU.isMm() ? typedPlaces : typedPlaces.replace(/-?(\d+(\.\d*)?|\.\d+)/g, (n) => String(Number((Number(n) * PU.perUnit()).toPrecision(15)))));
      if (r.line) { host.status(t('mfg.pattern.err.line', { n: r.line }), true); return; }   // the typed text stays, to be put right
      if (JSON.stringify(r.list) !== JSON.stringify(p.list)) change((q) => { q.list = r.list; q.off = []; });
    });
    g.append(el('p', { className: 'pc-note span' }, says(PU.words(t('mfg.pattern.typed')))), el('div', { className: 'span' }, area));
  }
  const order = K.sel([['op', t('mfg.pattern.order_op')], ['place', t('mfg.pattern.order_place')]], p.order, (v) => change((q) => { q.order = v; }));
  order.dataset.mpattern = 'order';
  g.append(...K.field(t('mfg.pattern.order'), order));
  if (p.order === 'place') g.append(el('p', { className: 'pc-note span' }, t('mfg.pattern.order_place_note')));
  const places = placesOf(p), on = places.filter((x) => x.on).length;
  const list = el('div', { className: 'pc-checks span', role: 'group', 'aria-label': t('mfg.pattern.places'), dataset: { mplaces: String(places.length) } },
    ...places.map((pl) => K.check(t('mfg.pattern.place', { n: pl.n, x: dim(pl.x), y: dim(pl.y) }), pl.on, (v) => change((q) => {
      const off = new Set(q.off);
      if (v) off.delete(pl.n - 1); else off.add(pl.n - 1);
      q.off = [...off];
    }), { dataset: { mplace: String(pl.n) }, disabled: pl.on && on === 1 })));
  list.style.setProperty('max-height', '12rem');
  list.style.setProperty('overflow', 'auto');
  g.append(el('p', { className: 'pc-note span', dataset: { mplacecount: on + '/' + places.length } }, t('mfg.pattern.count', { on, of: places.length })), list,
    el('p', { className: 'pc-note span' }, t('mfg.pattern.note')));
  if (st.ops.some((o) => o.type === 'probe' || o.type === 'manual')) g.append(el('p', { className: 'pc-note span', dataset: { mpatternsteps: '1' } }, t('mfg.pattern.steps_note')));
  g.append(...patternWarnings(el, S.result, host));
}
/**
 * 0.16 MW.993: the Fixtures group of the Setup tab. Numbers are shown from the work origin; the setup keeps them about the part's
 * model origin, so another work origin moves none of them off the stock.
 */
/** 0.16 MW.1753: keep the moves between cuts above the clamps, and say how high that is. */
function clampRows(host, g, st, K, model) {
  const { el } = host, refused = fixtureRefusal(st, OP_GROUPS), on = !!st.setup.clampClear;
  const set = (fn) => edit(host, t('mfg.undo.clamp'), (x) => { fn(x.setup); });
  const box = K.check(t('mfg.fix.clamp_clear'), on && !refused, (v) => set((s) => { if (v) { s.clampClear = true; s.clampMargin ??= CLAMP_MARGIN; } else { delete s.clampClear; delete s.clampMargin; } }), { disabled: !!refused, dataset: { mclampclear: '1' } });
  g.append(box);
  if (refused) { g.append(el('p', { className: 'pc-note span', dataset: { mclampoff: refused } }, t('mfg.fix.unchecked.' + refused))); return; }
  if (!on) return;
  const margin = K.num(st.setup.clampMargin ?? CLAMP_MARGIN, (v) => set((s) => { s.clampMargin = v; }), { min: 0, max: 500, q: 'len' });
  margin.dataset.mclampmargin = '1';
  g.append(...K.field(t('mfg.fix.clamp_margin'), margin));
  const z = model ? clampFloor(st, model) : undefined;
  g.append(el('p', { className: 'pc-note span', dataset: { mclampheight: z === undefined ? '' : String(+z.toFixed(3)) } }, z === undefined ? t('mfg.fix.clamp_none') : t('mfg.fix.clamp_height', { z: PU.sentence(fmt(z) + ' mm') })));
}
function fixtureBlock(host, g, st, K) {
  const { el } = host;
  const list = st.setup.fixtures || [];
  let model = null;
  try { model = host.regen?.mesh ? machineModel(host.regen, st.setup) : null; } catch { model = null; }
  const o = model ? model.origin : [0, 0, 0];
  const box = model ? model.plate || model.stock : null;
  const lo = box ? [0, 1, 2].map((k) => box.min[k] + o[k]) : [0, 0, 0], hi = box ? [0, 1, 2].map((k) => box.max[k] + o[k]) : [0, 0, 0];
  const edit_ = (label, fn) => edit(host, label, (x) => {
    const next = fn((x.setup.fixtures || []).map((f) => ({ ...f })));
    if (!next) return false;
    let clean;
    try { clean = next.map(readFixture); } catch (e) { host.status(e.message, true); host.renderPanel(); return false; }
    if (clean.length) x.setup.fixtures = clean; else delete x.setup.fixtures;
    return true;
  });
  const round = (v) => +v.toFixed(4);
  const uniqueName = (base) => { let name = base; for (let i = 2; list.some((f) => f.name === name); i++) name = `${base} ${i}`; return name; };
  const grip = () => S.grip ?? 8;
  /** Where a fixture first lands: a vise around the stock, a clamp on the stock top at a corner, a block beside it. */
  const placed = (f) => {
    if (f.kind === 'vise') return { ...f, x: round((lo[0] + hi[0]) / 2), y: round((lo[1] + hi[1]) / 2), z: round(hi[2] - grip() - f.jawH - f.base), turn: 0 };
    if (f.kind === 'clamp') return { ...f, x: round(lo[0] + f.l / 2), y: round(lo[1] + f.w / 2), z: round(hi[2]) };
    return { ...f, x: round(lo[0] - f.l / 2), y: round((lo[1] + hi[1]) / 2), z: round(lo[2]) };
  };
  const add = (f) => edit_(t('mfg.undo.fix_add'), (all) => {
    if (all.length >= FIXTURES_MAX) { host.status(t('mfg.fix.err.many', { max: FIXTURES_MAX }), true); return null; }
    return [...all, { ...f, id: 'fx' + Date.now().toString(36) + all.length, name: uniqueName(f.name || t('mfg.fix.kind.' + f.kind)) }];
  });
  g.append(el('p', { className: 'pc-props-sub' }, t('mfg.fix.title')));
  const why = fixtureRefusal(st, OP_GROUPS) || (st.ops.some((x) => !x.suppressed && isTilted(x.orient)) ? 'tilted' : null);
  if (why) g.append(el('p', { className: 'pc-note span', dataset: { mfixunchecked: why } }, t('mfg.fix.unchecked.' + why)));
  g.append(el('p', { className: 'pc-note span' }, t('mfg.fix.note')),
    el('div', { className: 'pc-actions span' }, ...['vise', 'clamp', 'block'].map((kind) => K.btn(t('mfg.fix.add.' + kind), () => add(placed(newFixture(kind, 'new'))), 'pc-btn btn-line btn-xs-cc', { disabled: !model, dataset: { mfixadd: kind } }))));
  clampRows(host, g, st, K, model);   // 0.16 MW.1753
  const gripIn = K.num(grip(), (v) => { S.grip = v; }, { min: 0, max: 500, q: 'len' }); gripIn.dataset.mfixgrip = '1';
  g.append(...K.field(t('mfg.fix.grip'), gripIn),
    el('div', { className: 'pc-actions span' }, K.btn(t('mfg.fix.around'), () => add(viseAroundStock(newFixture('vise', 'new'), lo, hi, grip())), 'pc-btn btn-line btn-xs-cc', { disabled: !model, dataset: { mfixaround: '1' } })));
  const lib = libraryFixtures();
  if (!lib.some((f) => f.name === S.fixLib)) S.fixLib = lib[0]?.name || '';
  const pick = K.sel(lib.map((f) => [f.name, f.name]), S.fixLib, (v) => { S.fixLib = v; host.renderPanel(); }); pick.dataset.mfixlib = '1';
  const own = savedFixtures().some((f) => f.name === S.fixLib);
  g.append(...K.field(t('mfg.fix.library'), pick),
    el('div', { className: 'pc-actions span' },
      K.btn(t('mfg.fix.from_library'), () => { const f = libraryFixtures().find((x) => x.name === S.fixLib); if (f) add(placed({ ...f })); }, 'pc-btn btn-line btn-xs-cc', { disabled: !model || !S.fixLib, dataset: { mfixfromlib: '1' } }),
      K.btn(t('mfg.fix.delete'), () => { if (deleteFixture(S.fixLib)) { host.status(t('mfg.fix.deleted', { name: S.fixLib })); S.fixLib = ''; host.renderPanel(); } }, 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: !own, dataset: { mfixlibdel: '1' } })),
    el('p', { className: 'pc-note span' }, t('mfg.fix.lib_note')));
  list.forEach((f, i) => {
    const change = (patch) => edit_(t('mfg.undo.fix_edit'), (all) => { Object.assign(all[i], patch); return all; });
    const num = (key, value, onchange, opts) => { const n = K.num(value, onchange, opts); n.dataset.mfix = key; return n; };
    const name = el('input', { type: 'text', className: 'pc-input', value: f.name, maxLength: 60, dataset: { mfix: 'name' }, 'aria-label': t('mfg.fix.name') });
    name.addEventListener('change', () => change({ name: name.value.trim() }));
    const rows = el('div', { className: 'pc-props span', dataset: { mfixrow: f.id, mfixkind: f.kind } },
      el('p', { className: 'pc-props-sub' }, t('mfg.fix.row', { n: i + 1, kind: t('mfg.fix.kind.' + f.kind) })),
      ...K.field(t('mfg.fix.name'), name),
      ...['x', 'y', 'z'].flatMap((key, k) => K.field(t('mfg.fix.' + key), num(key, round(f[key] - o[k]), (v) => change({ [key]: round(v + o[k]) }), { min: -100000, max: 100000, q: 'len' }))),
      ...K.field(t('mfg.fix.turn'), num('turn', f.turn, (v) => change({ turn: v }), { min: -360, max: 360 })),
      ...FIXTURE_SIZES[f.kind].flatMap(([key, min, max]) => K.field(t(sizeKey(key)), num(key, f[key], (v) => change({ [key]: v }), { min, max, q: 'len' }))),
      el('div', { className: 'pc-actions span' },
        K.btn(t('mfg.fix.save'), () => {
          if (!f.name) { host.status(t('mfg.fix.name_first'), true); return; }
          const kept = saveFixture(f);
          if (kept) S.fixLib = f.name;
          host.status(kept ? t('mfg.fix.saved', { name: f.name }) : t('mfg.fix.not_saved'), !kept);
          host.renderPanel();
        }, 'pc-btn btn-line btn-xs-cc', { dataset: { mfixsave: '1' } }),
        K.btn(t('mfg.fix.remove'), () => edit_(t('mfg.undo.fix_remove'), (all) => { all.splice(i, 1); return all; }), 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { mfixremove: '1' } })));
    g.append(rows);
  });
}
const BLOCKS_KEY = 'partcraft.cam.blocks';   // the blocks a person has on the shelf: theirs, so kept in the browser and not in the part
/** "Use the smallest block that holds the part", from a typed list of the blocks the person has. */
function blocksBlock(host, g, st, K) {
  const { el } = host;
  let saved = '';
  try { saved = localStorage.getItem(BLOCKS_KEY) || ''; } catch { /* private mode: not kept */ }
  const area = el('textarea', { className: 'pc-input', id: 'pc-mblocks', rows: 3, placeholder: '100 x 80 x 20', 'aria-label': t('mfg.blocks.label'), dataset: { mblocks: 'list' } });
  area.value = saved;
  area.addEventListener('change', () => { try { localStorage.setItem(BLOCKS_KEY, area.value); } catch { /* private mode */ } });
  const use = () => {
    const setup = st.setup;
    let got;
    try { got = smallestBlock(machineModel(host.regen, { ...setup, pattern: null }).box, setup.stock, area.value); } catch (e) { host.status(e.message, true); return; }
    if (!got.read) { host.status(t('mfg.blocks.none_read'), true); return; }
    if (!got.size) { host.status(t('mfg.blocks.none_fits'), true); return; }
    edit(host, t('mfg.undo.stock_size'), (x) => { x.setup.stock.mode = 'fixed'; x.setup.stock.size = got.size.slice(); });
    host.status(t('mfg.blocks.used', { size: PU.sentence(got.size.map((v) => fmt(v)).join(' × ') + ' mm') }));
  };
  g.append(el('p', { className: 'pc-note span' }, t('mfg.blocks.label')), el('div', { className: 'span' }, area),
    K.btn(t('mfg.blocks.use'), use, 'pc-btn btn-line btn-xs-cc span', { dataset: { mblocks: 'use' } }));
}
function renderSetup(host, box, st, K) {
  const { el } = host;
  const s = st.setup;
  const set = (label, fn) => edit(host, label, (x) => fn(x.setup));
  const flatJob = sheetJob(host);
  box.append(el('div', { className: 'pc-block' }, CC.setupRow(host, K)));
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
    const thick = K.num(s.stock.thickness, (v) => set(t('mfg.undo.sheet'), (x) => { x.stock.thickness = v; }), { min: 0.01, max: 1000, q: 'len' });
    const margin = K.num(s.stock.margin, (v) => set(t('mfg.undo.sheet'), (x) => { x.stock.margin = v; }), { min: 0, max: 1000, q: 'len' });
    thick.dataset.msheet = 'thickness'; margin.dataset.msheet = 'margin';
    g.replaceChildren(g.children[0], ...keep, el('p', { className: 'pc-props-sub' }, t('mfg.stock')), ...K.field(t('mfg.sk.thickness'), thick), ...K.field(t('mfg.sk.margin'), margin), el('p', { className: 'pc-note span' }, t('mfg.sk.sheet_note')));
  } else if (s.stock.mode === 'offset') g.append(
    ...K.field(t('mfg.setup.side'), (() => { const e = K.num(s.stock.side, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.side = v; }), { min: 0, max: 1000, q: 'len' }); e.dataset.mstockside = '1'; return e; })()),
    ...K.field(t('mfg.setup.top'), K.num(s.stock.top, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.top = v; }), { min: 0, max: 1000, q: 'len' })),
    ...K.field(t('mfg.param.bottom_off'), K.num(s.stock.bottom, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.bottom = v; }), { min: 0, max: 1000, q: 'len' })));
  else {
    if (s.stock.kind === 'cylinder') g.append(...K.field(t('mfg.setup.radius'), K.num(s.stock.r, (v) => set(t('mfg.undo.stock_radius'), (x) => { x.stock.r = v; }), { min: 0.1, max: 2500, q: 'len' })));
    else ['X', 'Y'].forEach((a, i) => g.append(...K.field(t('mfg.setup.axis_size', { axis: a }), K.num(s.stock.size[i], (v) => set(t('mfg.undo.stock_size'), (x) => { x.stock.size[i] = v; }), { min: 0.1, max: 5000, q: 'len' }))));
    g.append(...K.field(t('mfg.setup.axis_size', { axis: 'Z' }), K.num(s.stock.size[2], (v) => set(t('mfg.undo.stock_size'), (x) => { x.stock.size[2] = v; }), { min: 0.1, max: 5000, q: 'len' })),
      ...K.field(t('mfg.setup.above'), K.num(s.stock.top, (v) => set(t('mfg.undo.stock_offset'), (x) => { x.stock.top = v; }), { min: 0, max: 1000, q: 'len' })));
  }
  if (!flatJob && s.stock.kind !== 'cylinder') blocksBlock(host, g, st, K);
  if (!flatJob) fixtureBlock(host, g, st, K);   // 0.16 MW.993
  patternBlock(host, g, st, K);   // 0.15 MW.727
  g.append(
    el('p', { className: 'pc-props-sub' }, t('mfg.setup.material_machine')),
    ...materialPick(host, s, K, set, MAT_HELP),   // 0.16 MW.1038: the ready six, then the person's own cutting materials
    ...machinePick(host, s, K, set),
    ...K.field(t('mfg.machine'), (() => { const e = K.sel([['', t('mfg.machine.own')], ...machineList().map((k) => [k, t('mfg.machine.' + k)])], s.machine.preset || '', (v) => set(t('mfg.machine'), (x) => { machineApply(x.machine, v); })); e.dataset.mmachine = '1'; return e; })()),
    el('p', { className: 'pc-note span' }, t('mfg.machine.note')),
    ...K.field(t('mfg.post'), K.sel(postOptions(st), s.machine.post, (v) => choosePost(host, st, v, t('mfg.post')))),
    ...K.field(t('mfg.setup.max_rpm'), K.num(s.machine.maxRpm, (v) => set(t('mfg.undo.spindle'), (x) => { x.machine.maxRpm = v; }), { min: 100, max: 200000 })),
    ...K.field(t('mfg.setup.rapid'), K.num(s.machine.rapid, (v) => set(t('mfg.undo.rapid'), (x) => { x.machine.rapid = v; }), { min: 10, max: 200000, q: 'feed' })),
    ...K.field(t('mfg.setup.tool_change'), K.num(s.machine.toolChange, (v) => set(t('mfg.undo.tool_change'), (x) => { x.machine.toolChange = v; }), { min: 0, max: 3600 })),
    ...planFields(K, s.machine, (key, label, v) => set(label, (x) => { if (v === null) delete x.machine[key]; else x.machine[key] = v; })),
    el('p', { className: 'pc-note span' }, t('mfg.mach.plan_note')),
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
    if (!mc.tcp && (mc.rotaryIn || 'table') === 'table') ['X', 'Y', 'Z'].forEach((a, i) => g.append(...K.field(t('mfg.setup.pivot', { axis: a }), K.num(pv[i], (v) => set(t('mfg.undo.machine_axes'), (x) => { const q = (x.machine.pivot || [0, 0, 0]).slice(); q[i] = v; x.machine.pivot = q; }), { min: -100000, max: 100000, q: 'len' }))));
    g.append(el('p', { className: 'pc-note' }, !mc.tcp && mc.rotaryIn === 'head' ? t('mfg.setup.head_needs_tcp') : t('mfg.setup.rotary_note')));
  }
  if (!flatJob) {   // 0.14 MW.476: cut the part from both sides; written to the file only while on
    const sd = s.sides;
    g.append(el('p', { className: 'pc-props-sub' }, t('mfg.sides.title')),
      K.check(t('mfg.sides.on'), !!sd, (v) => { S.pinSel = null; S.play = 0; if (v) editPins(host, t('mfg.sides.title'), null, true); else set(t('mfg.sides.title'), (x) => { delete x.sides; }); }, { dataset: { msides: 'on' } }));
    if (sd) {
      const ab = K.sel([['x', 'X'], ['y', 'Y']], sd.about, (v) => set(t('mfg.sides.about'), (x) => { x.sides.about = v; })); ab.dataset.msides = 'about';
      const sp = K.num(sd.split, (v) => set(t('mfg.sides.split'), (x) => { x.sides.split = v; }), { min: 0.01, max: 5000, nullable: true, q: 'len' }); sp.dataset.msides = 'split';
      const ov = K.num(sd.overlap, (v) => set(t('mfg.sides.overlap'), (x) => { x.sides.overlap = v; }), { min: 0, max: 50, q: 'len' }); ov.dataset.msides = 'overlap';
      g.append(...K.field(t('mfg.sides.about'), ab), ...K.field(t('mfg.sides.split'), sp), ...K.field(t('mfg.sides.overlap'), ov), el('p', { className: 'pc-note' }, t('mfg.sides.note')));
      pinBlock(host, g, st, K, sd);
    }
  }
  // 0.16 MW.902: a line for the person at the machine, printed on the setup sheet; written only when typed
  const opNote = el('textarea', { className: 'pc-input', id: 'pc-mnote', rows: 3, maxLength: 400, dataset: { mnote: '1' } });
  opNote.value = s.note || '';
  opNote.addEventListener('change', () => { const v = opNote.value.trim().slice(0, 400); set(t('mfg.sheet.note'), (x) => { if (v) x.note = v; else delete x.note; }); });
  g.append(...K.field(t('mfg.sheet.note'), opNote));
  // 0.16 MW.901: written into the setup only when switched off
  g.append(
    K.check(t('mfg.hold.switch'), s.holdPost !== false, (v) => set(t('mfg.hold.switch'), (x) => { if (v) delete x.holdPost; else x.holdPost = false; }), { dataset: { mholdpost: '1' } }),
    el('p', { className: 'pc-note span' }, t('mfg.hold.switch_note')));
  box.append(el('div', { className: 'pc-block' }, g));
  renderMachines(host, box, st, K);   // 0.14 MW.372
  renderMaterials(host, box, st, K, MAT_HELP);   // 0.16 MW.1038
  const r = S.result;
  if (r) box.append(el('div', { className: 'pc-block' }, el('dl', { className: 'pc-dl' },
    el('dt', {}, t('mfg.stock')), el('dd', {}, PU.sentence(r.stock.kind === 'cylinder' ? `⌀${fmt(2 * r.stock.r)} × ${fmt(r.stock.max[2] - r.stock.min[2])} mm` : `${fmt(r.stock.max[0] - r.stock.min[0])} × ${fmt(r.stock.max[1] - r.stock.min[1])} × ${fmt(r.stock.max[2] - r.stock.min[2])} mm`)),   // i18n-ignore: numbers and units
    el('dt', {}, t('mfg.setup.stock_top')), el('dd', {}, 'Z ' + dim(r.stock.max[2])))));
  box.append(el('div', { className: 'pc-block' }, el('p', { className: 'pc-note' }, t('mfg.setup.note')), ...(PU.isMm() ? [] : [el('p', { className: 'pc-note', dataset: { munitnote: '1' } }, t('mfg.unit.note'))])));
}

function renderTools(host, box, st, K) {
  const { el } = host;
  const list = el('div', { className: 'pc-list', role: 'listbox', 'aria-label': t('mfg.tab.tools') });
  for (const tl of st.tools) {
    const b = el('button', { type: 'button', className: 'pc-node', role: 'option', 'aria-selected': String(S.tool === tl.id), dataset: { mtool: tl.id }, onclick: () => { S.tool = tl.id; host.renderPanel(); } },
      el('i', { className: 'bi bi-' + (tl.kind === 'drill' ? 'arrow-down-circle' : 'tools'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, `T${tl.number} ${toolWords(tl)}`), el('span', { className: 'pc-node-flag' }, ''));   // i18n-ignore: icon class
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
  renderCribs(host, box, st, K);   // 0.15 MW.863
  routerBitsBlock(host, box, K);   // 0.15 MW.335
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
    ...K.field(tl.kind === 'groove' ? t('mfg.tools.blade_width') : tl.kind === 'probe' ? t('mfg.tools.ball_d') : tl.kind === 'turn' ? t('mfg.tools.insert_size') : t('mfg.tools.d'), K.num(tl.d, (v) => set(t('mfg.undo.tool_d'), (x) => { x.d = v; }), { min: 0.05, max: 250, q: 'len' })),
    ...K.field(t('mfg.tools.flutes'), K.num(tl.flutes, (v) => set(t('mfg.tools.flutes'), (x) => { x.flutes = v; }), { min: 1, max: 20 })),
    ...K.field(t('mfg.tools.flute_len'), K.num(tl.fluteLen, (v) => set(t('mfg.tools.flute_len'), (x) => { x.fluteLen = v; }), { min: 0.01, max: 500, q: 'len' })));
  if (tl.kind === 'threadmill') {   // 0.16 MW.1752
    g.append(...K.field(t('mfg.tools.thread_pitch'), K.num(tl.pitch || 0, (v) => set(t('mfg.tools.thread_pitch'), (x) => { x.pitch = v; }), { min: 0, max: 50, q: 'len' })),
      ...K.field(t('mfg.tools.rows'), K.num(tl.rows || 1, (v) => { if (!Number.isInteger(v)) { host.status(t('mfg.tool.err.thread_teeth')); return; } set(t('mfg.tools.rows'), (x) => { x.rows = v; }); }, { min: 1, max: 50 })),
      el('p', { className: 'pc-note span', dataset: { mthreadtool: '1' } }, t('mfg.tools.thread_note')));
  }
  if (tl.kind === 'bull') g.append(...K.field(t('mfg.tools.corner'), K.num(tl.cornerR, (v) => set(t('mfg.tools.corner'), (x) => { x.cornerR = v; }), { min: 0, max: 125, q: 'len' })));
  if (tl.kind === 'turn' || tl.kind === 'groove') g.append(...K.field(tl.kind === 'turn' ? t('mfg.tools.nose') : t('mfg.tools.corner'), K.num(tl.cornerR, (v) => set(t('mfg.tools.nose'), (x) => { x.cornerR = v; }), { min: 0, max: 5, q: 'len' })));
  if (tl.kind === 'turn') g.append(
    ...K.field(t('mfg.tools.insert_angle'), K.num(tl.angle, (v) => set(t('mfg.undo.tool_angle'), (x) => { x.angle = v; }), { min: 20, max: 100 })),
    ...K.field(t('mfg.tools.lead'), K.num(tl.lead ?? 93, (v) => set(t('mfg.undo.tool_angle'), (x) => { x.lead = v; }), { min: 45, max: 120 })));
  if (tl.kind === 'tap') g.append(...K.field(t('mfg.tools.pitch'), K.num(tl.pitch, (v) => set(t('mfg.tools.pitch'), (x) => { x.pitch = v; }), { min: 0.05, max: 10, q: 'len' })),
    K.check(t('mfg.tools.left_hand'), !!tl.leftHand, (v) => set(t('mfg.tools.left_hand'), (x) => { if (v) x.leftHand = true; else delete x.leftHand; }), { dataset: { mlefthand: '1' } }));
  if (tl.kind === 'drill' || tl.kind === 'chamfer') g.append(...K.field(tl.kind === 'drill' ? t('mfg.tools.point_angle') : t('mfg.tools.included_angle'), K.num(tl.angle, (v) => set(t('mfg.undo.tool_angle'), (x) => { x.angle = v; }), { min: 0, max: 180 })));
  if (tl.kind === 'chamfer') g.append(...K.field(t('mfg.tools.tip'), K.num(tl.tipD, (v) => set(t('mfg.tools.tip'), (x) => { x.tipD = v; }), { min: 0, max: 250, q: 'len' })));
  g.append(...K.field(t('mfg.tools.material'), K.sel([['carbide', t('mfg.tools.carbide')], ['hss', t('mfg.tools.hss')]], tl.material, (v) => set(t('mfg.undo.tool_material'), (x) => { x.material = v; }))),
    el('p', { className: 'pc-props-sub' }, t('mfg.tools.overrides')),
    ...K.field(t('mfg.tools.vc'), K.num(tl.vc, (v) => set(t('mfg.tools.cutting_speed'), (x) => { x.vc = v; }), { min: 0.001, max: 100000, nullable: true, q: 'speed' })),
    ...(tl.kind === 'tap' ? [] : K.field(tl.kind === 'drill' || KINDS[tl.kind].holes || KINDS[tl.kind].lathe ? t('mfg.tools.fpr') : t('mfg.tools.fz'), K.num(tl.fz, (v) => set(t('mfg.tools.chip_load'), (x) => { x.fz = v; }), { min: 0.000001, max: 100, nullable: true, q: 'feed' }))),
    ...K.field(t('mfg.tools.rpm'), K.num(tl.rpm, (v) => set(t('mfg.undo.spindle'), (x) => { x.rpm = v; }), { min: 1, max: 200000, nullable: true })),
    ...(tl.kind === 'tap' ? [] : K.field(t('mfg.tools.feed_mm'), K.num(tl.feed, (v) => set(t('mfg.feed'), (x) => { x.feed = v; }), { min: 0.1, max: 100000, nullable: true, q: 'feed' }))));
  const sp = speeds(tl, materialOf(st.setup), st.setup.machine);
  box.append(el('div', { className: 'pc-block' }, g),
    el('div', { className: 'pc-block' }, el('dl', { className: 'pc-dl' },
      ...(st.setup.materialOwn ? [el('dt', {}, t('mfg.cutmat.row')), el('dd', { dataset: { mmatrow: '1' } }, materialLabel(materialOf(st.setup)))] : []),   // 0.16 MW.1038
      ...(sp.lathe ? [
        // a lathe tool: a surface speed the control holds (or the tool's own rpm), and a feed per revolution
        el('dt', {}, t('mfg.spindle')), el('dd', {}, sp.css != null ? `${sp.css} m/min (≤ ${sp.maxRpm} rpm)` : `${sp.rpm} rpm`),   // i18n-ignore: numbers and units
        el('dt', {}, t('mfg.op.feed_rev')), el('dd', {}, feedW(sp.feed, 3))]   // i18n-ignore: numbers and units
      : sp.probe ? [el('dt', {}, t('mfg.op.probe_feed')), el('dd', {}, feedW(sp.feed, 1, '/min'))]   // i18n-ignore: numbers and units
      : [el('dt', {}, t('mfg.spindle')), el('dd', {}, sp.clamped === 'max' ? t('mfg.tools.rpm_max', { rpm: sp.rpm }) : `${sp.rpm} rpm`),   // i18n-ignore: unit
        el('dt', {}, t('mfg.feed')), el('dd', {}, feedW(sp.feed, 1, '/min')), el('dt', {}, t('mfg.plunge')), el('dd', {}, feedW(sp.plunge, 1, '/min')),   // i18n-ignore: numbers and units
        el('dt', {}, t('mfg.tools.cutting_speed')), el('dd', {}, speedW(sp.vc)), el('dt', {}, tl.kind === 'drill' || KINDS[tl.kind].holes ? t('mfg.tools.feed_per_rev') : t('mfg.tools.chip_load')), el('dd', {}, feedW(sp.fz, 4))])),   // i18n-ignore: numbers and units
    ...(KINDS[tl.kind].lathe || KINDS[tl.kind].probe ? [] : [holderBlock(host, st, tl, K)]),
    el('p', { className: 'pc-note' }, t('mfg.tools.formula', { source: sp.source })),
    el('div', { className: 'pc-actions' }, K.btn(t('mfg.tools.delete'), () => {
      const users = st.ops.filter((o) => o.tool === tl.id);
      if (users.length) { host.status(t('mfg.tools.in_use', { n: users.length, names: users.map((o) => o.name).join(', ') })); return; }
      edit(host, t('mfg.tools.delete'), (s) => { s.tools = s.tools.filter((x) => x.id !== tl.id); });
      S.tool = null; host.renderPanel();
    }, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { mdeltool: '1' } }))));
}

// ---------------------------------------------------------------- 0.15 MW.822: the tool's holder

/** Change the tool's holder; `shape` = the segments changed, which every tool in the part with the same holder name follows. */
function setHolder(host, id, label, fn, shape = false) {
  edit(host, label, (s) => {
    const x = s.tools.find((y) => y.id === id);
    const next = fn(x.holder ? JSON.parse(JSON.stringify(x.holder)) : null, x, s);
    if (next === null) { delete x.holder; return true; }
    try { x.holder = readHolder(next); } catch (e) { host.status(e.message); return false; }
    if (shape && x.holder.name) for (const o of s.tools) if (o !== x && o.holder && o.holder.name === x.holder.name) o.holder.segments = JSON.parse(JSON.stringify(x.holder.segments));
    return true;
  });
  host.renderPanel();
}
/** The holder read off the open part, about the setup's tool axis through the middle of the part. */
function holderFromPart(host, st, tl) {
  const rg = host.regen;
  if (!rg || !rg.mesh || !rg.stats) { host.status(t('mfg.holder.err.no_part')); return; }
  try {
    const { sides, pattern, ...setup } = st.setup;
    const m = machineModel(rg, setup);
    const segments = profileFromMesh(m.mesh, (m.box.min[0] + m.box.max[0]) / 2, (m.box.min[1] + m.box.max[1]) / 2);
    setHolder(host, tl.id, t('mfg.holder.from_part'), (h, x) => ({ ...(h || newHolder(x)), name: (h && h.name) || String(host.part.name || '').slice(0, 80), segments }), true);
    host.status(PU.say(t, 'mfg.holder.made', { n: segments.length, d: fmt(Math.max(...segments.map((q) => Math.max(q.d0, q.d1))), 2) }, { d: 'len' }));
  } catch (e) { host.status(e.message); }
}
function holderBlock(host, st, tl, K) {
  const { el } = host;
  const h = tl.holder;
  const block = el('div', { className: 'pc-block', dataset: { mholderbox: h ? 'set' : 'none' } }, el('p', { className: 'pc-props-sub' }, t('mfg.holder.title')));
  const named = namedHolders(st.tools);
  const pick = () => {
    if (!named.length) return null;
    const sel = K.sel([['', t('mfg.holder.use')], ...named.map((x) => [x.name, x.name])], '', (name) => {
      const src = named.find((x) => x.name === name);
      if (!src) return;
      // the stickout and shank are the tool's own; a tool that had none takes the named holder's
      setHolder(host, tl.id, t('mfg.holder.title'), (cur) => ({ ...src, segments: src.segments.map((q) => ({ ...q })), ...(cur ? { stickout: cur.stickout, shankD: cur.shankD } : {}) }));
    });
    sel.dataset.mholderuse = '1';
    sel.setAttribute('aria-label', t('mfg.holder.use'));
    return sel;
  };
  const fromPart = K.btn(t('mfg.holder.from_part'), () => holderFromPart(host, st, tl), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.holder.from_part.title'), disabled: !host.regen?.mesh, dataset: { mholderpart: '1' } });
  if (!h) {
    const chooser = pick();
    block.append(el('p', { className: 'pc-note', dataset: { mholdernone: '1' } }, t('mfg.holder.none')),
      el('div', { className: 'pc-actions' }, K.btn(t('mfg.holder.add'), () => setHolder(host, tl.id, t('mfg.holder.add'), (cur, x) => newHolder(x)), 'pc-btn btn-line btn-xs-cc', { dataset: { mholderadd: '1' } }), fromPart, ...(chooser ? [chooser] : [])));
    return block;
  }
  const name = el('input', { type: 'text', className: 'pc-input', value: h.name, maxLength: 80, dataset: { mholder: 'name' }, 'aria-label': t('mfg.holder.name') });
  name.addEventListener('change', () => setHolder(host, tl.id, t('mfg.holder.name'), (cur, x, s) => {
    const n = name.value.trim(), other = n && s.tools.find((o) => o !== x && o.holder && o.holder.name === n);
    return { ...cur, name: n, ...(other ? { segments: other.holder.segments.map((q) => ({ ...q })) } : {}) };
  }));
  const num = (key, value, onchange, opts) => { const n = K.num(value, onchange, { q: 'len', ...opts }); n.dataset.mholder = key; return n; };
  const g = el('div', { className: 'pc-props' },
    ...K.field(t('mfg.holder.name'), name),
    ...K.field(t('mfg.holder.stickout'), num('stickout', h.stickout, (v) => setHolder(host, tl.id, t('mfg.holder.stickout'), (cur) => ({ ...cur, stickout: v })), { min: 0.1, max: 500 })),
    el('p', { className: 'pc-note span' }, t('mfg.holder.stickout_hint')),
    ...K.field(t('mfg.holder.shank'), num('shank', h.shankD, (v) => setHolder(host, tl.id, t('mfg.holder.shank'), (cur) => ({ ...cur, shankD: v })), { min: 0.05, max: 300, nullable: true })),
    el('p', { className: 'pc-note span' }, t('mfg.holder.shank_hint')),
    el('p', { className: 'pc-props-sub' }, t('mfg.holder.segments')));
  h.segments.forEach((q, i) => {
    const change = (k) => (v) => setHolder(host, tl.id, t('mfg.holder.title'), (cur) => { cur.segments[i][k] = v; return cur; }, true);
    const gone = K.btn('×', () => setHolder(host, tl.id, t('mfg.holder.title'), (cur) => { cur.segments.splice(i, 1); return cur; }, true), 'pc-btn btn-line btn-xs-cc', { disabled: h.segments.length < 2, title: t('mfg.holder.remove_segment', { n: i + 1 }), 'aria-label': t('mfg.holder.remove_segment', { n: i + 1 }), dataset: { mhdel: String(i) } });
    g.append(el('span', { className: 'k' }, t('mfg.holder.segment', { n: i + 1 })), el('span', { className: 'v' }, gone),
      ...K.field(t('mfg.holder.lower_d'), num('d0.' + i, q.d0, change('d0'), { min: 0, max: 300 })),
      ...K.field(t('mfg.holder.upper_d'), num('d1.' + i, q.d1, change('d1'), { min: 0, max: 300 })),
      ...K.field(t('mfg.holder.length'), num('h.' + i, q.h, change('h'), { min: 0.001, max: 500 })));
  });
  const chooser = pick();
  block.append(g, el('div', { className: 'pc-actions' },
    K.btn(t('mfg.holder.add_segment'), () => setHolder(host, tl.id, t('mfg.holder.add_segment'), (cur) => { const top = cur.segments[cur.segments.length - 1]; cur.segments.push({ d0: top.d1, d1: top.d1, h: 10 }); return cur; }, true), 'pc-btn btn-line btn-xs-cc', { disabled: h.segments.length >= HOLDER_SEGMENTS, dataset: { mhadd: '1' } }),
    fromPart,
    K.btn(t('mfg.holder.flip'), () => setHolder(host, tl.id, t('mfg.holder.flip'), (cur) => ({ ...cur, segments: flipSegments(cur.segments) }), true), 'pc-btn btn-line btn-xs-cc', { dataset: { mhflip: '1' } }),
    K.btn(t('mfg.holder.save'), () => {
      if (!h.name) { host.status(t('mfg.holder.name_first')); return; }
      host.status(saveHolder(h) ? t('mfg.holder.saved', { name: h.name }) : t('mfg.holder.not_saved'));
      host.renderPanel();
    }, 'pc-btn btn-line btn-xs-cc', { title: t('mfg.holder.save.title'), dataset: { mhsave: '1' } }),
    ...(chooser ? [chooser] : []),
    K.btn(t('mfg.holder.remove'), () => setHolder(host, tl.id, t('mfg.holder.remove'), () => null), 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { mholderremove: '1' } })),
    el('p', { className: 'pc-note' }, t('mfg.holder.shared')));
  return block;
}

function renderOps(host, box, st, K) {
  const { el } = host;
  const r = S.result && S.resultFor ? S.result : null;
  const res = (id) => (r ? r.paths.find((p) => p.op === id) : null);
  if (S.adding) {
    // the toolbar's More button: the other operations by family, to add with one click each
    const blk = el('div', { className: 'pc-block', dataset: { madding: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.add.title')));
    blk.append(el('div', { className: 'pc-actions' }, K.btn(t('mfg.tb.holes'), () => drillHoles(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.tb.holes.title'), dataset: { madd: 'holes' } })));   // 0.16 MW.1037
    for (const [label, types] of FAMILIES) blk.append(el('p', { className: 'pc-note' }, t(label)),
      el('div', { className: 'pc-actions' }, ...types.map((type) => K.btn(tw('mfg.tb.' + type), () => addOp(host, type), 'pc-btn btn-line btn-xs-cc', { title: tw('mfg.tb.' + type + '.title'), dataset: { madd: type } }))));
    blk.append(el('div', { className: 'pc-actions' }, K.btn(t('mfg.add.close'), () => { S.adding = false; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { maddclose: '1' } })));
    box.append(blk);
  }
  const list = el('div', { className: 'pc-list', role: 'listbox', 'aria-label': t('mfg.tab.ops'), tabIndex: st.ops.length ? -1 : 0, dataset: { mlist: '1' } });
  CC.listKeys(host, list);
  let headed = null;
  st.ops.forEach((o, i) => {
    if (st.setup.sides) { const sdn = o.side === 'b' ? 'b' : 'a'; if (sdn !== headed) { headed = sdn; list.append(el('p', { className: 'pc-props-sub', dataset: { mside: sdn } }, t(sdn === 'b' ? 'mfg.sides.b' : 'mfg.sides.a'))); } }
    const p = res(o.id);
    const flag = o.suppressed ? t('mfg.flag.off') : o.type === 'manual' ? t('mfg.flag.lines', { n: (o.lines || []).length }) : !p ? (S.busy ? '…' : '') : p.error ? t('mfg.flag.error') : p.sim && p.sim.gouges ? t('mfg.flag.gouges') : p.warnings.length ? t('mfg.flag.note') : t('mfg.flag.moves', { n: p.moves.length });
    const cls = ['pc-node', p && (p.error || (p.sim && p.sim.gouges)) ? 'is-error' : '', p && p.warnings.length ? 'is-warn' : '', o.suppressed ? 'is-off' : ''].join(' ');
    list.append(el('button', { type: 'button', className: cls, role: 'option', 'aria-selected': String(S.op === o.id), dataset: { mop: o.id }, onclick: () => { S.op = o.id; S.picking = false; S.pickOrient = false; S.pickStart = null; if (st.setup.sides) S.play = 0; S.listFocus = true; host.renderPanel(); if (st.setup.sides) draw(host); } },
      swatch(el, COLORS[i % COLORS.length]),
      el('span', { className: 'pc-node-name' }, o.name), el('span', { className: 'pc-node-flag' }, flag)));
  });
  if (!st.ops.length) list.append(el('p', { className: 'pc-note' }, t('mfg.ops.none')));
  box.append(el('div', { className: 'pc-block' }, list, CC.row(host, st, K), ...(st.ops.length > 1 ? [orderRow(host, st, K)] : [])));
  // MW.900: the panel is drawn again after a click or a paste; the list keeps the focus its keys need
  if (S.listFocus) queueMicrotask(() => { if (S.listFocus && (!document.activeElement || document.activeElement === document.body)) list.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }); });
  const op = opOf(st, S.op);
  if (op) renderOpEditor(host, box, st, op, res(op.id), K);
  renderProgram(host, box, st, r, K);
}

// 0.15 MW.721: the tool changes of the list, and the operations grouped by tool (cam-order.js)
function orderOpts(st) {
  const failed = new Set(S.result ? S.result.paths.filter((p) => p.error).map((p) => p.op) : []);
  return { skip: (o) => failed.has(o.id), sides: !!st.setup.sides };
}
function orderRow(host, st, K) {
  const { el } = host;
  return el('div', { className: 'pc-actions' },
    el('span', { className: 'pc-note', dataset: { mchanges: '1' } }, t('mfg.order.changes', { n: toolChanges(st.ops, orderOpts(st)) })),
    K.btn(t('mfg.order.btn'), () => openOrder(host, K), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.order.btn.title'), dataset: { morder: '1' } }));
}
/** The new order, to read before it is taken. */
function openOrder(host, K) {
  const { el } = host;
  const st = study(host), opts = orderOpts(st), r = orderByTool(st.ops, opts);
  if (!r.moved) { host.status(t('mfg.order.none')); return; }
  const toolName = (o) => { if (o.type === 'manual') return OP_TYPES.manual; const x = st.tools.find((q) => q.id === o.tool); return x ? `T${x.number} ${toolWords(x)}` : t('mfg.order.no_tool'); };
  const flag = (o) => (o.suppressed ? t('mfg.flag.off') : o.tool && opts.skip(o) ? t('mfg.flag.error') : '');
  const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': 'pc-order-h', dataset: { morderbox: '1' } });
  const cancel = K.btn(t('mfg.order.cancel'), () => dlg.close(), 'pc-btn btn-line btn-xs-cc', { dataset: { mordercancel: '1' } });
  const ok = K.btn(t('mfg.order.ok'), () => {
    dlg.close();
    edit(host, t('mfg.undo.order_by_tool'), (s) => {
      const by = new Map(s.ops.map((o) => [o.id, o]));
      if (by.size !== r.order.length || r.order.some((o) => !by.has(o.id))) return false;   // the list changed under the box
      s.ops = r.order.map((o) => by.get(o.id));
    });
    host.status(t('mfg.order.done', { before: r.before, after: r.after }));
    host.renderPanel();
  }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { morderok: '1' } });
  dlg.append(
    el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-order-h' }, t('mfg.order.title'))),
    el('div', { className: 'pc-dialog-text', style: 'max-height:60vh;overflow:auto' },
      el('ol', { dataset: { morderlist: '1' } }, ...r.order.map((o) => el('li', {}, el('strong', {}, o.name), ' · ', toolName(o), flag(o) ? ` (${flag(o)})` : ''))),   // i18n-ignore: punctuation
      el('p', { dataset: { mordersaving: '1' } }, t('mfg.order.saving', { before: r.before, after: r.after })),
      el('p', { className: 'pc-note' }, t('mfg.order.read'))),
    el('div', { className: 'pc-dialog-foot' }, cancel, ok));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  ok.focus();
}

function renderOpEditor(host, box, st, op, p, K) {
  if (op.type === 'manual') { renderManual(host, box, st, op, K); return; }
  const { el } = host;
  const i = st.ops.indexOf(op);
  const set = (label, fn) => edit(host, label, (s) => fn(opOf(s, op.id)));
  const g = el('div', { className: 'pc-props' },
    el('p', { className: 'pc-props-sub' }, OP_TYPES[op.type]),
    ...K.field(t('mfg.op.name'), (() => { const n = el('input', { type: 'text', className: 'pc-input', id: 'pc-mname', value: op.name, maxLength: 80 }); n.addEventListener('change', () => set(t('mfg.undo.rename_op'), (o) => { o.name = n.value.trim() || OP_TYPES[op.type]; })); return n; })()),
    ...K.field(t('mfg.op.tool'), K.sel([['', t('mfg.op.choose_a_tool')], ...st.tools.map((t) => [t.id, `T${t.number} ${toolWords(t)}`])], op.tool || '', (v) => set(t('mfg.undo.op_tool'), (o) => { o.tool = v || null; }))),
  );
  const follows = op.restOf ? opOf(st, op.restOf) : null;
  if (op.restOf) g.append(el('p', { className: 'pc-note span', dataset: { mfollows: '1' } }, follows ? t('mfg.detail.of', { name: follows.name }) : t('mfg.detail.no_main')));
  else if (NEEDS_GEO[op.type]) g.append(el('span', { className: 'k' }, t('mfg.op.geometry')), el('span', { className: 'v' }, geoWords(host, op)));
  else if (op.type === 'deburr') g.append(el('span', { className: 'k' }, t('mfg.op.geometry')), el('span', { className: 'v', dataset: { mdeburrgeo: String(op.geo.edges.length) } }, op.geo.edges.length ? t('mfg.deburr.geo_left', { n: op.geo.edges.length }) : t('mfg.deburr.geo_all')));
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
  const blendList = op.type === 'blend' ? renderBlendLines(host, op, K) : null;
  const outlines = op.type === 'contour' && !op.restOf && !op.geo.sketch ? renderOutlines(host, op, p, K) : null;
  if (isFlat(op) && !op.restOf) g.append(...detailField(host, st, op, K));
  const spec = OP_PARAMS[op.type];
  for (const [k, v] of Object.entries(spec)) {
    if (op.restOf && !DETAIL_PARAMS[op.type].includes(k)) continue;
    if (op.type === 'drill' && (k === 'peck' || k === 'fullDiameter') && HOLE_CYCLES.includes(op.params.cycle)) continue;   // MW.1751
    if (op.type === 'deburr' && k === 'tipOffset' && st.tools.find((x) => x.id === op.tool)?.kind === 'ball') continue;   // MW.1783
    if (op.type === 'rough3d' && k === 'stepover') g.append(...evenFields(host, op, K));   // 0.16 MW.1804
    if (op.type === 'rough3d' && op.params.clearing === 'even' && (k === 'stepover' || k === 'stepdown')) continue;   // MW.1804: Even load has its own steps
    if ((k === 'angle' && op.type === 'pocket' && op.params.pattern !== 'raster') || (k === 'holes' && op.type === 'contour' && op.geo.sketch)) continue;
    if (op.type === 'pocket' && ['tabs', 'tabWidth', 'tabHeight', 'grooveWidth', 'grooveStep', 'minMiddle'].includes(k) && op.params.middle !== 'keep') continue;
    const label = (x) => (op.type === 'deburr' && x === 'holes' ? t('mfg.deburr.holes') : op.type === 'waterline' && x === 'top' ? t('mfg.waterline.top') : op.type === 'flats' && x === 'leave' ? t('mfg.flats.leave_walls') : op.type === 'flats' && x === 'leaveAxial' ? t('mfg.flats.leave_floor') : op.type === 'bore' && x === 'diameter' ? t('mfg.bore.diameter') : op.type === 'bore' && x === 'pitch' ? t('mfg.bore.pitch') : op.type === 'bore' && x === 'stepover' ? t('mfg.param.stepover') : op.type === 'threadmill' && x === 'diameter' ? t('mfg.thread.diameter') : op.type === 'threadmill' && x === 'length' ? t('mfg.thread.length') : x === 'minDepth' && op.type === 'turngroovefinish' ? tw('mfg.param.groove_min_depth') : x === 'pattern' && op.type === 'pocket' ? t('mfg.param.pocket_pattern') : LABEL_KEYS[x] ? tw(LABEL_KEYS[x]) : x);
    if (typeof v === 'boolean') { g.append(K.check(label(k), op.params[k], (x) => set(label(k), (o) => { o.params[k] = x; }), { dataset: { mparam: k } })); continue; }
    let input;
    if (v.length === 1) input = K.num(op.params[k], (x) => set(label(k), (o) => { o.params[k] = x; }), { min: -10000, max: 10000, nullable: true, q: NOT_LENGTH.has(k) ? null : 'len' });
    else if (typeof v[0] === 'string') input = K.sel(v.map((c) => [c, c === 'long' && op.params[k] === 'long' && p && p.info && p.info.along ? t('mfg.choice.direction.long_is', { axis: p.info.along.toUpperCase() }) : choice(k, c)]), op.params[k], (x) => set(label(k), (o) => { o.params[k] = x; }));
    else input = K.num(op.params[k], (x) => { if (k === 'stepover' && op.type === 'radial') { set(label(k), (o) => { o.params[k] = x; o.params.spokeAngle = null; }); return; } if (k === 'tabs' && !Number.isInteger(x)) { host.status(t('mfg.op.tabs_whole')); return; } if (k === 'passes' && op.type === 'threadmill' && !Number.isInteger(x)) { host.status(t('mfg.thread.passes_whole')); return; } set(label(k), (o) => { o.params[k] = x; }); }, { min: v[0], max: v[1], q: NOT_LENGTH.has(k) ? null : 'len' });
    input.dataset.mparam = k;
    g.append(...K.field(label(k), input));
    if (k === 'tabHeight' && op.type === 'pocket') g.append(...tabShapeField(host, op, K));   // 0.16 MW.1753
    if (k === 'middle' && op.params.middle === 'keep') g.append(el('p', { className: 'pc-note span', dataset: { mkeepnote: '1' } }, t('mfg.keep.note')));
    if (k === 'minMiddle') g.append(el('p', { className: 'pc-note span', dataset: { mminmiddlenote: '1' } }, t('mfg.keep.min_note', { material: materialLabel(materialOf(st.setup)), width: PU.sentence(fmt(MIN_MIDDLE[materialOf(st.setup).base || st.setup.material] ?? MIN_MIDDLE.aluminum) + ' mm') })));
    if (k === 'keepBeyond') g.append(el('p', { className: 'pc-note span', dataset: { mkeepbeyondnote: '1' } }, t('mfg.keep.beyond_note')));
    if (k === 'direction' && op.type === 'face') {   // 0.16 MW.1013: written only when ticked
      g.append(K.check(t('mfg.param.one_way'), !!op.params.oneWay, (x) => set(t('mfg.param.one_way'), (o) => { if (x) o.params.oneWay = true; else delete o.params.oneWay; }), { dataset: { mparam: 'oneWay' } }),
        el('p', { className: 'pc-note span', dataset: { monewaynote: '1' } }, t('mfg.face.one_way_note')));
    }
  }
  if (op.type === 'radial' || op.type === 'spiral') g.append(...roundBlock(host, op, p, K));   // 0.16 MW.1768
  if (op.type === 'flats') g.append(el('p', { className: 'pc-note span', dataset: { mflatsnote: '1' } }, t('mfg.flats.note')));
  if (op.type === 'turngroovefinish') g.append(el('p', { className: 'pc-note span', dataset: { mgroovenote: '1' } }, tw('mfg.groovefin.confirm')));   // 0.16 MW.1581
  if (op.type === 'adaptive') g.append(...optionalChoice(host, op, K, 'entry', ADAPTIVE_ENTRIES, t('mfg.param.entry'), (v) => t('mfg.choice.adaptive_entry.' + v)),   // 0.16 MW.1753
    ...(op.params.entry === 'drilled' ? [el('p', { className: 'pc-note span', dataset: { mdrillednote: '1' } }, t('mfg.adaptive.drilled_note'))] : []));
  if (op.type === 'contour' && !op.restOf) g.append(...leadBlock(host, op, p, K));   // 0.15 MW.742
  if (op.type === 'drill') g.append(...drillBlock(host, st, op, p, K));
  if (op.type === 'bore' || op.type === 'threadmill') g.append(...boreBlock(host, st, op, p, K));   // 0.16 MW.1752
  if (op.type === 'deburr') g.append(...deburrBlock(host, op, p));   // 0.16 MW.1783
  if (op.type === 'contour' && !op.restOf) {   // 0.14 MW.472: a finish pass, and the tabs' placing (kept in the file only when used)
    const setOpt = (key, x) => set(label2(key), (o) => { if (x > 0) o.params[key] = x; else delete o.params[key]; });
    const label2 = (key) => (key === 'finish' ? t('mfg.param.finish_amount') : t('mfg.param.finish_feed'));
    const fin = K.num(op.params.finish || 0, (x) => setOpt('finish', x), { min: 0, max: 20, q: 'len' });
    const finFeed = K.num(op.params.finishFeed || 0, (x) => setOpt('finishFeed', x), { min: 0, max: 100000, q: 'feed' });
    fin.dataset.mparam = 'finish'; finFeed.dataset.mparam = 'finishFeed';
    g.append(...K.field(label2('finish'), fin), ...K.field(label2('finishFeed'), finFeed), ...tabsBlock(host, op, K));
  }
  const acts = el('div', { className: 'pc-actions' });
  if (canTilt(op.type) && !op.restOf && !sheetJob(host)) acts.append(K.btn(S.pickOrient ? t('mfg.orient.cancel') : t('mfg.orient.pick'), () => { S.pickOrient = !S.pickOrient; S.picking = false; host.status(S.pickOrient ? t('mfg.orient.on') : t('mfg.pick.done')); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { title: t('mfg.orient.pick.title'), dataset: { morientpick: '1' } }));
  if (NEEDS_GEO[op.type] && !op.restOf) acts.append(K.btn(S.picking ? t('mfg.pick.done_btn') : t('mfg.pick.btn'), () => { S.picking = !S.picking; host.status(S.picking ? (sheetJob(host) ? t('mfg.sk.pick') : t('mfg.pick.on')) : t('mfg.pick.done')); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc' + (S.picking ? ' is-primary' : ''), { dataset: { mpick: '1' }, 'aria-pressed': String(S.picking) }));
  if (op.type === 'deburr') {   // 0.16 MW.1783
    acts.append(K.btn(S.picking ? t('mfg.pick.done_btn') : t('mfg.deburr.leave_btn'), () => { S.picking = !S.picking; S.pickOrient = false; host.status(S.picking ? t('mfg.deburr.leave_on') : t('mfg.pick.done')); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc' + (S.picking ? ' is-primary' : ''), { dataset: { mpick: '1' }, 'aria-pressed': String(S.picking) }));
    if (op.geo.edges.length) acts.append(K.btn(t('mfg.deburr.put_all'), () => set(t('mfg.undo.pick', { name: op.name }), (o) => { o.geo.edges = []; }), 'pc-btn btn-line btn-xs-cc', { dataset: { mdeburrall: '1' } }));
  }
  if ((op.type === 'contour' || op.type === 'blend') && !op.restOf && op.geo.edges.length && !op.geo.sketch) acts.append(K.btn(t('mfg.pick.chain'), () => {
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
  if (op.tool && !op.restOf && op.type !== 'threadmill') acts.append(K.btn(t('toolgroove.op.button'), () => grooveOp(host, st, op), 'pc-btn btn-line btn-xs-cc', { title: t('toolgroove.op.button.title'), disabled: !p || !!p.error || op.suppressed, dataset: { mgroove: '1' } }));   // MW.1530
  box.append(el('div', { className: 'pc-block' }, ...(shapes ? [shapes] : []), g, ...(outlines ? [outlines] : []), ...(blendList ? [blendList] : []), acts));
  if (p) {
    const rows = [];
    if (p.error) rows.push(el('div', { className: 'pc-msg is-error' }, el('p', {}, PU.sentence(p.error))));
    p.warnings.forEach((w, wi) => { const fb = (p.fixes || []).find((f) => f.at === wi); rows.push(el('div', { className: 'pc-msg is-warn' }, el('p', {}, PU.sentence(w)), ...(fb ? [fixButton(fixCtx(host, p.op), fb.fix)].filter(Boolean) : []))); });
    const dl = el('dl', { className: 'pc-dl' });
    const add = (k, v) => { if (v !== '' && v !== null && v !== undefined) dl.append(el('dt', {}, k), el('dd', {}, String(v))); };
    if (p.speeds && p.speeds.lathe) { add(t('mfg.spindle'), p.speeds.css != null ? `${PU.sentence(p.speeds.css + ' m/min')} (≤ ${p.speeds.maxRpm} rpm)` : p.speeds.rpm + ' rpm'); add(t('mfg.op.feed_rev'), feedW(p.speeds.feed, 3)); }   // i18n-ignore: numbers and units
    else if (p.speeds && p.speeds.probe) add(t('mfg.op.probe_feed'), feedW(p.speeds.feed, 1, '/min'));   // i18n-ignore: numbers and units
    else if (p.speeds) { add(t('mfg.spindle'), p.speeds.rpm + ' rpm'); add(t('mfg.op.feed_plunge'), `${PU.num(p.speeds.feed, 'feed', undefined, 1)} / ${feedW(p.speeds.plunge, 1, '/min')}`); }   // i18n-ignore: numbers and units
    add(t('mfg.op.moves'), p.moves.length);
    if (p.info && p.info.drilled) add(t('mfg.adaptive.drilled_entries'), p.info.drilled);   // 0.16 MW.1753
    if (p.holder) {   // 0.15 MW.822
      if (p.holder.status === 'none') rows.push(el('p', { className: 'pc-note', dataset: { mholderstate: 'none' } }, t('mfg.holder.op_none')));
      else dl.append(el('dt', {}, t('mfg.holder.state')), el('dd', { dataset: { mholderstate: p.holder.status } }, t('mfg.holder.state.' + p.holder.status)));
    }
    if (p.fixture) dl.append(el('dt', {}, t('mfg.fix.title')), el('dd', { dataset: { mfixstate: p.fixture.status } }, t('mfg.fix.state.' + p.fixture.status)));   // 0.16 MW.993
    if (p.info.holes) add(t('mfg.op.holes'), p.info.holes);
    if (p.info.loops) add(t('mfg.op.loops'), p.info.loops);
    if (p.info.kept) add(t('mfg.op.kept'), PU.sentence(fmt(p.info.kept / 1000, 1) + ' cm³'));
    if (p.info.reliefs) add(t('mfg.op.reliefs'), p.info.reliefs);   // 0.13 MW.19
    if (p.info.entries) add(t('mfg.op.entries'), p.info.entries);
    if (p.info.levels) add(t('mfg.op.levels'), p.info.levels);
    if (p.info.passes) add(t('mfg.op.passes'), p.info.passes);
    if (p.info.corners) add(t('mfg.op.corners'), p.info.corners);   // 0.14 MW.275
    if (p.info.leadView) {   // 0.15 MW.742: what each end of the first path got
      const word = (x) => (x ? `${t('mfg.lead.kind.' + x.kind)} ${PU.sentence(fmt(x.size) + ' mm')}` : t('mfg.lead.kind.none'));   // i18n-ignore: a number and its unit
      add(t('mfg.op.leads'), t('mfg.op.leads_v', { a: word(p.info.leadView[0].in), b: word(p.info.leadView[0].out) }));
    }
    if (p.info.plunges) add(t('mfg.op.plunges'), p.info.plunges);
    if (p.info.wallExtra) add(t('mfg.op.wall_extra'), PU.sentence(fmt(p.info.wallExtra, 2) + ' mm'));
    if (p.info.maxTilt) add(t('mfg.op.max_tilt'), fmt(p.info.maxTilt, 1) + '°');
    if (p.info.cycles) add(t('mfg.op.touch_cycles'), p.info.cycles);
    if (p.kind === 'multi' || p.kind === 'probe') add(t('mfg.op.simulated'), t('mfg.op.not_simulated'));
    else if (p.frame && p.frame.Q) add(t('mfg.op.simulated'), t('mfg.op.own_simulation'));
    if (S.result && S.result.time.perOp[op.id] !== undefined) add(t('mfg.op.time'), time(S.result.time.perOp[op.id]));
    if (p.sim) { add(t('mfg.op.removed'), PU.sentence(fmt(p.sim.removed / 1000, 1) + ' cm³')); add(t('mfg.gouges'), p.sim.gouges ? t('mfg.cells', { n: p.sim.gouges }) : t('mfg.none')); if (p.sim.rapidCuts) add(t('mfg.op.rapid_cuts'), p.sim.rapidCuts); }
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
      ...(tm.sides ? ['a', 'b'].flatMap((k) => [el('dt', {}, t('mfg.sides.time_' + k)), el('dd', { dataset: { mtimeside: k, seconds: String(Math.round(tm.sides[k])) } }, time(tm.sides[k]))]) : []),
      el('dt', {}, t(tm.sides ? 'mfg.sides.time_total' : 'mfg.sim.cycle')), el('dd', { dataset: { mtime: String(Math.round(tm.seconds)), ...(tm.plain ? { mtimeplain: String(Math.round(tm.plain)) } : {}) } }, tm.plain ? t('mfg.time.both', { time: time(tm.seconds), plain: time(tm.plain) }) : time(tm.seconds)),
      el('dt', {}, t('mfg.sim.feeds_rapids')), el('dd', {}, `${time(tm.feed)} / ${time(tm.rapid)}`),
      el('dt', {}, t('mfg.sim.tool_changes')), el('dd', {}, String(tm.toolChanges)),
      // 0.14 MW.275: with no solid there is no part to gouge or to have stock left on
      ...(r.sheet ? [] : [el('dt', {}, t('mfg.gouges')), el('dd', { dataset: { mgouges: String(rep.gouges) } }, rep.gouges ? PU.say(t, 'mfg.sim.gouges', { n: rep.gouges, depth: fmt(rep.deepest) }, { depth: 'len' }) : t('mfg.none')),
        ...(rep.sides ? [el('dt', {}, t('mfg.sides.gouges_by_side')), el('dd', { dataset: { mgougesides: rep.sides.a + ',' + rep.sides.b } }, t('mfg.sides.gouges_each', { a: rep.sides.a, b: rep.sides.b }))] : []),
        el('dt', {}, t('mfg.sim.left')), el('dd', {}, PU.say(t, 'mfg.sim.left_v', { volume: fmt(rep.remaining / 1000, 1), thick: fmt(rep.maxLeft) }, { volume: 'cm3', thick: 'len' }))])),
    ...(r.sheet ? [el('p', { className: 'pc-note', dataset: { msheetsim: '1' } }, t('mfg.sk.sheet_sim'))] : []),
    // 0.15 MW.727: the program cuts more places than the part shown
    ...(r.pattern ? [el('p', { className: 'pc-note', dataset: { mpatternsum: '1' } }, t('mfg.pattern.count', { on: r.pattern.places.filter((x) => x.on).length, of: r.pattern.places.length }))] : []),
    ...(r.patternRefused ? [el('p', { className: 'pc-note', dataset: { mpatternrefused: r.patternRefused } }, t('mfg.pattern.no.' + r.patternRefused))] : []),
    ...patternWarnings(el, r, host),
    ...(tm.sides ? [el('p', { className: 'pc-note', dataset: { msidessim: '1' } }, t('mfg.sides.sim_note'))] : []),
    el('p', { className: 'pc-note' }, PU.say(t, tm.plain ? 'mfg.sim.note_accel' : 'mfg.sim.note', { cell: fmt(rep.cell), nx: rep.nx, ny: rep.ny, tolv: fmt(rep.tolV), tollat: fmt(rep.tolLat), rapid: tm.rapidRate, change: tm.toolChangeTime, ...(tm.plain ? { accel: tm.accel, tol: fmt(tm.cornerTol, 3) } : {}) }, { cell: 'len', ...(tm.plain ? { tol: 'len' } : {}), tolv: 'len', tollat: 'len', rapid: 'feed' })));
    const all = segs(host), turn = turnAt(host);
    const slider = el('input', { type: 'range', min: '0', max: String(all.length), step: '1', value: String(Math.min(S.play, all.length)), className: 'pc-range', id: 'pc-mplay', 'aria-label': t('mfg.sim.playback'), dataset: { mplay: '1' } });
    const where = el('p', { className: 'pc-note', dataset: { mwhere: '1' } });
    const say = () => {
      const k = Number(slider.value);
      if (!k) { where.textContent = t('mfg.sim.play_hint', { n: all.length }); return; }
      const s = all[k - 1], o = opOf(S.resultFor, s.op);
      const side = turn === null ? '' : t(k > turn ? 'mfg.sides.b' : 'mfg.sides.a') + (k === turn ? ' · ' + t('mfg.sides.turn_here') : '') + ' · ';
      where.textContent = side + t('mfg.sim.segment', { k, n: all.length, name: o ? o.name : '', move: t(s.k === 'rapid' ? 'mfg.sim.move.rapid' : s.k === 'arc' ? 'mfg.sim.move.arc' : 'mfg.sim.move.feed'), x: dim(s.b[0]), y: dim(s.b[1]), z: dim(s.b[2]) });
    };
    b.append(K.btn(t('mfg.simwin.open'), () => openSim(host), 'pc-btn btn-line btn-xs-cc', { dataset: { msimwinOpen: '1' }, title: t('mfg.simwin.open.title') }));
    const fbtn = K.btn(t('mfg.sim.finished_show'), () => { S.finished = !S.finished; S.play = S.finished ? all.length : S.play; fbtn.setAttribute('aria-pressed', String(S.finished)); fnote.hidden = !S.finished; draw(host); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mfinished: '1' }, 'aria-pressed': String(S.finished) });
    const fnote = el('p', { className: 'pc-note', dataset: { mfinishednote: '1' } }, t('mfg.sim.finished_note2'));   // 0.16 MW.1157: the old key stays in the file
    const atEnd = () => Number(slider.value) >= all.length && all.length > 0 && !r.pattern && cutViews().length > 0;   // the finished view shows one part only
    const showEnd = () => { fbtn.hidden = !atEnd(); fnote.hidden = !S.finished; };
    slider.addEventListener('input', () => {
      const was = playPhase();
      S.play = Number(slider.value);
      const unfinish = S.finished;
      if (unfinish) { S.finished = false; fbtn.setAttribute('aria-pressed', 'false'); }
      if (unfinish || playPhase() !== was) draw(host); else drawTool(host);
      showEnd(); say();
    });
    say();
    showEnd();
    b.append(el('div', { className: 'pc-props' }, ...K.field(t('mfg.sim.playback'), slider)), ...(turn === null ? [] : [turnMark(el, turn, all.length)]), where, fbtn, fnote,
      el('div', { className: 'pc-checks' },
        K.check(t('mfg.sim.show_paths'), S.showPaths, (v) => { S.showPaths = v; draw(host); }, { dataset: { mshowpaths: '1' } }),
        K.check(t('mfg.sim.show_stock'), S.showStock, (v) => { S.showStock = v; draw(host); host.renderPanel(); }, { dataset: { mshowstock: '1' } }),
        ...(S.resultFor.setup.machine.def && S.resultFor.setup.machine.def.kind !== 'lathe' ? [K.check(t('mfg.mach.table.show'), S.machTable, (v) => { machTableSet(v); draw(host); simRefresh(); }, { dataset: { mshowtable: '1' }, title: t('mfg.mach.table.show.title') })] : [])),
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
      K.btn(t('mfg.tb.sheet'), () => doSheet(host), 'pc-btn btn-line btn-xs-cc', { disabled: !r, dataset: { msheet: '1' }, title: t('mfg.tb.sheet.title') }),   // 0.16 MW.902
      ...(machinesReady() ? [K.btn(t('mfg.send'), () => doPost(host, true), 'pc-btn btn-line btn-xs-cc', { disabled: !r, dataset: { msend: '1' }, title: t('mfg.send.title') })] : []),   // 0.8 EG.40: Studio's machines (upload only)
      K.btn(t('mfg.toolpath_csv'), () => { const pg = program(host); if (pg) host.downloadBlob(baseName(host) + '-toolpath.csv', new Blob([toolpathCsv(pg)], { type: 'text/csv' }), 'text/csv'); }, 'pc-btn btn-line btn-xs-cc', { disabled: !r }),
      K.btn(t('mfg.toolpath_json'), () => { const pg = program(host); if (pg) host.downloadBlob(baseName(host) + '-toolpath.json', new Blob([toolpathJson(pg)], { type: 'application/json' }), 'application/json'); }, 'pc-btn btn-line btn-xs-cc', { disabled: !r })),
    // 0.9.1 FIX-091-EXACT-STEP: the part as an exact solid in this setup's work coordinates, for the shop's own CAM or checker
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.step_work'), () => doStepWork(host), 'pc-btn btn-line btn-xs-cc', { disabled: !host.regen?.mesh, dataset: { mstep: '1' }, title: t('mfg.step_work.title') })),
    el('p', { className: 'pc-note' }, t('mfg.lab_note')));
  box.append(pb);
}
/** 0.14 MW.476: the mark under a playback bar where the stock is turned over, at move `turn` of `n`. */
function turnMark(el, turn, n) {
  const at = n ? turn / n : 0, box = el('div', { className: 'pc-mturn', dataset: { mturn: String(turn) }, title: t('mfg.sides.turn_here') });
  const tick = el('span', {}, '▲ ' + t('mfg.sides.turn_mark'));
  box.style.setProperty('position', 'relative'); box.style.setProperty('height', '1.3em'); box.style.setProperty('font-size', '.75rem');
  tick.style.setProperty('position', 'absolute'); tick.style.setProperty('white-space', 'nowrap');
  tick.style.setProperty('left', (100 * at).toFixed(2) + '%'); tick.style.setProperty('transform', `translateX(-${(100 * at).toFixed(2)}%)`);
  box.append(tick);
  return box;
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
/** 0.16 MW.1757: the two optional values the cycle time plans with (a setup's machine, or a machine being edited). */
function planFields(K, machine, put) {
  return [['accel', t('mfg.mach.accel'), { min: 1, max: 100000 }], ['cornerTol', t('mfg.mach.corner_tol'), { min: 0.001, max: 10, q: 'len' }]].flatMap(([key, label, o]) => {
    const e = K.num(machine[key] ?? null, (v) => put(key, label, v), { ...o, nullable: true });
    e.dataset.mplan = key;
    return K.field(label, e);
  });
}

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
  ['X', 'Y', 'Z'].forEach((a, i) => { const e = K.num(at[i], (v) => set(t('mfg.mach.origin_at'), (x) => { const q = workOriginAt(x.machine.def, x.machine).slice(); q[i] = v; x.machine.at = q; }), { min: -100000, max: 100000, nullable: true, q: 'len' }); e.dataset.mmachat = a; out.push(...K.field(t('mfg.mach.origin_axis', { axis: a }), e)); });
  out.push(el('p', { className: 'pc-note span' }, PU.say(t, 'mfg.mach.origin_note', { x: fmt(cur.travel[0]), y: fmt(cur.travel[1]), z: fmt(cur.travel[2]) }, { x: 'len', y: 'len', z: 'len' })));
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
  ['X', 'Y', 'Z'].forEach((a, i) => { const e = n(d.travel[i], (v) => { d.travel[i] = v; }, { min: 0.1, max: 100000, q: 'len' }); e.dataset.mmachtravel = a; g.append(...K.field(t('mfg.mach.travel_axis', { axis: a }), e)); });
  const f = (key, label, min, max, dk) => { const e = n(d[key], (v) => { d[key] = v; }, { min, max, q: key === 'rapid' || key === 'feedMax' ? 'feed' : null }); e.dataset.mmachf = key; g.append(...K.field(label, e)); };
  f('rpmMax', t('mfg.mach.rpm'), 100, 200000); f('rapid', t('mfg.mach.rapid'), 10, 200000); f('feedMax', t('mfg.mach.feed'), 1, 200000); f('toolChange', t('mfg.mach.tool_change'), 0, 3600); f('pockets', t('mfg.mach.pockets'), 0, 999);
  g.append(...planFields(K, d, (key, label, v) => { if (v === null) delete d[key]; else d[key] = v; }), el('p', { className: 'pc-note span' }, t('mfg.mach.plan_note')));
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

/** One line of the travel check in words (nameOf: operation id → its name). */
const travelWords = (l, nameOf) => l.kind === 'travel' ? PU.say(t, 'mfg.mach.chk.travel', { op: nameOf(l.op), axis: l.axis, by: fmt(l.by, 2), side: t('mfg.mach.chk.side_' + l.side) }, { by: 'len' })
    : l.kind === 'rotary' ? t('mfg.mach.chk.rotary', { op: nameOf(l.op), axis: l.axis, by: fmt(l.by, 1), angle: fmt(l.angle, 1), side: t('mfg.mach.chk.side_' + l.side) })
    : l.kind === 'pockets' ? t('mfg.mach.chk.pockets', { op: nameOf(l.op), tool: l.tool, n: l.pockets })
    : l.kind === 'feed' ? PU.say(t, 'mfg.mach.chk.feed', { op: nameOf(l.op), feed: fmt(l.feed, 0), max: fmt(l.max, 0) }, { feed: 'feed', max: 'feed' })
    : t('mfg.mach.chk.rpm', { op: nameOf(l.op), rpm: fmt(l.rpm, 0) });

/** The program's travel check as lines under the simulation; a line puts the playback on the first offending move. */
function renderTravel(host, b, st, r, K) {
  const { el } = host;
  if (!st.setup.machine.def) return;
  const pg = program(host);
  if (!pg) return;
  let fx = [];
  try { if ((st.setup.fixtures || []).length) fx = obstacles(st.setup.fixtures, machineModel(host.regen, st.setup).origin); } catch { fx = []; }
  const found = travelCheck(pg.paths, st.setup, pg.model.stock, fx), lines = found.filter((l) => l.kind !== 'table'), tableLines = found.filter((l) => l.kind === 'table'), all = segs(host), nameOf = (id) => (opOf(st, id) || {}).name || id;
  const words = (l) => travelWords(l, nameOf);
  const box = el('div', { dataset: { mtravel: String(lines.length) } }, el('p', { className: 'pc-props-sub' }, t('mfg.mach.chk.title', { name: st.setup.machine.def.name })));
  if (!lines.length) box.append(el('p', { className: 'pc-note', dataset: { mtravelok: '1' } }, t('mfg.mach.chk.ok')));
  else lines.forEach((l) => {
    const line = el('button', { type: 'button', className: 'pc-node is-warn', dataset: { mtravelline: l.kind, mtravelseg: String(l.seg) }, onclick: () => { S.play = Math.min(all.length, l.seg + 1); S.finished = false; host.renderPanel(); draw(host); } }, el('span', { className: 'pc-node-name' }, words(l)));
    const fb = l.fix ? fixButton(fixCtx(host, l.op), l.fix) : null;   // 0.16 MW.1039: the line is a button, so the Fix button stands beside it, not inside
    box.append(fb ? el('div', { className: 'pc-fixrow', dataset: { mtravelrow: l.kind } }, line, fb) : line);
  });
  tableLines.forEach((l) => box.append(el('p', { className: 'pc-note is-warn', dataset: { mtableover: l.side, mtablewhat: l.what } }, PU.say(t, 'mfg.mach.table.over', { what: l.what === 'stock' ? t('mfg.mach.table.stock') : l.what, by: fmt(l.by, 1), side: l.side }, { by: 'len' }))));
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
  const list = K.sel(saved.length ? saved.map((x, i) => [String(i), `T${x.number} ${toolWords(x)}`]) : [['', t('mfg.lib.empty')]], pick, (v) => { pick = v; });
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
      K.btn(t('mfg.lib.export'), () => host.downloadBlob(baseName(host) + '-tools.json', new Blob([libraryWithBits(exportLibrary(st.tools, baseName(host)), ownBits())], { type: 'application/json' }), 'application/json'), 'pc-btn btn-line btn-xs-cc', { dataset: { mlibexport: '1' } }),
      K.btn(t('mfg.lib.import'), () => pickFile(host, '.json,application/json', async (f) => {
        try { const text = await f.text(); bring(readLibrary(text), t('mfg.lib.import')); const n = importBits(text); if (n) { host.renderPanel(); host.status(t('edgeprofile.ui.lib_imported', { n })); } } catch (e) { host.status(e.message, true); }
      }), 'pc-btn btn-line btn-xs-cc', { dataset: { mlibimport: '1' } }))));
}

// ---------------------------------------------------------------- tool cribs: named sets of tools, added in one step (0.15 MW.863)

/** A name typed in a dialog; null when cancelled. */
async function askCribName(host, title, value) {
  const { el } = host;
  const input = el('input', { className: 'pc-input', type: 'text', maxLength: 80, autocomplete: 'off', 'aria-label': t('mfg.crib.name'), dataset: { mcribname: '1' } });
  input.value = value;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="ok"]')?.click(); } });
  const answer = host.ask({ title, body: el('div', { className: 'pc-props' }, el('label', {}, t('mfg.crib.name')), input), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  return (await answer) === 'ok' ? input.value : null;
}

function renderCribs(host, box, st, K) {
  const { el } = host;
  const { list, damaged } = savedCribs();
  const chosen = list.find((c) => c.name === S.crib) || list[0] || null;
  S.crib = chosen ? chosen.name : '';
  const count = (n) => t('mfg.crib.count', { n });
  const why = (r) => t(r.why === 'storage' ? 'mfg.crib.err.storage' : 'mfg.crib.err.' + r.why, { name: r.name, n: CRIB_MAX });
  const done = (message, bad = false) => { host.renderPanel(); host.status(message, bad); };
  const failed = (r) => done(r.why === 'many' ? t('mfg.lib.err.list') : why(r), true);
  const sel = K.sel(list.length ? list.map((c) => [c.name, t('mfg.crib.item', { name: c.name, count: count(c.tools.length) })]) : [['', t('mfg.crib.none')]], S.crib, (v) => { S.crib = v; });
  sel.dataset.mcribList = '1';
  const current = () => savedCribs().list.find((c) => c.name === S.crib);   // read again: another window may have changed it
  const addAll = () => {
    const c = current();
    if (!c) { done(t('mfg.crib.err.gone'), true); return; }
    let m;
    try { m = mergeTools(st.tools, c.tools); } catch (e) { host.status(e.message, true); return; }
    if (m.added.length) edit(host, t('mfg.crib.add'), (s) => { s.tools = mergeTools(s.tools, c.tools).tools; });
    done(t('mfg.crib.added', { name: c.name }) + ' ' + t('mfg.lib.merged', { added: m.added.length, skipped: m.skipped.length }) + (m.renumbered.length ? ' ' + t('mfg.lib.renumbered', { list: m.renumbered.map((r) => `${r.name}: T${r.from} → T${r.to}`).join(', ') }) : ''));
  };
  const save = async () => {
    const name = await askCribName(host, t('mfg.crib.save_title'), '');
    if (name === null) return;
    const tools = study(host).tools;
    let r = saveCrib(name, tools);
    if (r.why === 'exists') {
      if (!(await host.confirm(t('mfg.crib.replace_title'), t('mfg.crib.replace_text', { name: r.name }), t('mfg.crib.replace')))) return;
      r = saveCrib(name, tools, undefined, { replace: true });
    }
    if (!r.ok) { failed(r); return; }
    S.crib = r.name; done(t('mfg.crib.saved', { name: r.name, count: count(tools.length) }));
  };
  const rename = async () => {
    const from = S.crib, to = await askCribName(host, t('mfg.crib.rename'), from);
    if (to === null) return;
    const r = renameCrib(from, to);
    if (!r.ok) { failed(r); return; }
    S.crib = r.name; done(t('mfg.crib.renamed', { name: r.name }));
  };
  const remove = async () => {
    const name = S.crib;
    if (!(await host.confirm(t('mfg.crib.delete'), t('mfg.crib.delete_text', { name }), t('app.btn.delete')))) return;
    if (deleteCrib(name)) done(t('mfg.crib.deleted', { name })); else done(t('mfg.crib.err.storage'), true);
  };
  const exportOne = () => {
    const c = current();
    if (!c) { done(t('mfg.crib.err.gone'), true); return; }
    const file = c.name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-') + '-crib.json';   // i18n-ignore: file name
    host.downloadBlob(file, new Blob([exportLibrary(c.tools, c.name)], { type: 'application/json' }), 'application/json');
  };
  const importOne = () => pickFile(host, '.json,application/json', async (f) => {
    try {
      const r = importCrib(await f.text(), f.name.replace(/\.json$/i, ''));
      if (!r.ok) { failed(r); return; }
      S.crib = r.name; done(t('mfg.crib.imported', { name: r.name, count: count(r.count) }));
    } catch (e) { done(e.message, true); }
  });
  const none = { disabled: !chosen };
  box.append(el('div', { className: 'pc-block', dataset: { mcribs: '1' } },
    el('p', { className: 'pc-props-sub' }, t('mfg.crib.title')),
    el('p', { className: 'pc-note' }, t('mfg.crib.note')),
    damaged ? el('p', { className: 'pc-note', dataset: { mcribdamaged: '1' } }, t('mfg.crib.damaged')) : '',
    el('div', { className: 'pc-props' }, ...K.field(t('mfg.crib.list'), sel)),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.crib.add'), addAll, 'pc-btn btn-line btn-xs-cc', { ...none, dataset: { mcribadd: '1' } }),
      K.btn(t('mfg.crib.rename'), rename, 'pc-btn btn-line btn-xs-cc', { ...none, dataset: { mcribrename: '1' } }),
      K.btn(t('mfg.crib.delete'), remove, 'pc-btn btn-line btn-danger btn-xs-cc', { ...none, dataset: { mcribdelete: '1' } }),
      K.btn(t('mfg.crib.export'), exportOne, 'pc-btn btn-line btn-xs-cc', { ...none, dataset: { mcribexport: '1' } })),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.crib.save'), save, 'pc-btn btn-line btn-xs-cc', { disabled: !st.tools.length, dataset: { mcribsave: '1' } }),
      K.btn(t('mfg.crib.import'), importOne, 'pc-btn btn-line btn-xs-cc', { dataset: { mcribimport: '1' } }))));
}

/**
 * MW.1530: a Tool groove step from an operation: its feed and arc moves and the plunges of its cycles (rapids left out), with
 * the operation's tool, on the setup's axis.
 */
async function grooveOp(host, st, op) {
  const tool = st.tools.find((x) => x.id === op.tool), rg = host.regen, pg = program(host);
  if (!tool || !rg?.mesh || !pg) { host.status(t('toolgroove.op.no_moves'), true); return; }
  if (!['flat', 'ball', 'bull'].includes(tool.kind)) { host.status(t('toolgroove.op.kind'), true); return; }
  const got = movesOfPaths(pg.paths.filter((ph) => ph.op?.id === op.id));
  if (got.problem) { host.status(got.problem, true); return; }
  if (got.frame && !got.frame.Q) { host.status(t('toolgroove.op.kind'), true); return; }
  // where the moves' own axes stand in the part
  const model = machineModel(rg, effectiveSetup(st), got.frame?.orient || null, op.side === 'b' ? 'b' : 'a');
  const o = model.toWorld([0, 0, 0]), axis = (v) => model.toWorld(v).map((x, k) => x - o[k]);
  const f = host.commit(t('toolgroove.name'), () => PART.addFeature(host.part, 'toolgroove', {
    tool: { kind: tool.kind, d: tool.d, ...(tool.kind === 'bull' ? { cornerR: tool.cornerR } : {}), name: op.name.slice(0, 80) },
    moves: got.moves, frame: { o, x: axis([1, 0, 0]), y: axis([0, 1, 0]), z: axis([0, 0, 1]) }, op: 'cut', path: [],
  }));
  host.status(t('toolgroove.op.made', { name: op.name, count: got.count }));
  return f;
}

/** The part as exact STEP (step-exact.js) with the origin at the setup's work origin and Z along the tool axis. */
async function doStepWork(host) {
  const rg = host.regen;
  if (!rg?.mesh) { host.status(t('mfg.no_solid'), true); return; }
  try {
    const st = study(host), model = machineModel(rg, effectiveSetup(st));
    const SE = await import('./step-exact.js');
    const out = SE.stepExact(rg, host.part.name || 'Part', { map: model.toM, segments: host.part.resolution || 64 });   // i18n-ignore: the solid's name in the file
    const name = baseName(host) + '-work.step';
    host.downloadBlob(name, new Blob([inStepUnit(out.text, host.part)], { type: 'model/step' }), 'model/step');   // MW.1740
    host.status(t(out.counts.faceted ? 'mfg.step_work.done_part' : 'mfg.step_work.done', { file: name, origin: originLabel(st.setup.origin), faces: out.counts.faces, exact: out.counts.exact, faceted: out.counts.faceted }));
  } catch (e) { host.status(t('mfg.step_work.failed', { error: e.code === 'open' ? t('app.export.step_open') : e.message }), true); }
}
const MAT_HELP = { edit: (host, label, fn) => edit(host, label, (s) => fn(s)), pickFile: (...a) => pickFile(...a), baseName: (h) => baseName(h) };   // 0.16 MW.1038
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
/** 0.16 MW.901: one open finding as a sentence of the "not posted" box. */
function findingWords(f) {
  const name = f.name || t('mfg.hold.program');
  if (f.kind === 'gouge') return PU.say(t, 'mfg.hold.gouge', { name, depth: fmt(f.depth), n: f.n }, { depth: 'len' });
  if (f.kind === 'holder') return t(f.holder === 'shank' ? 'mfg.hold.shank' : f.against === 'stock' ? 'mfg.hold.holder_stock' : 'mfg.hold.holder_part', { name });
  if (f.kind === 'fixture') return t('mfg.hold.fixture', { name, fixtures: f.fixtures.join(', ') });   // 0.16 MW.993
  if (f.kind === 'rapid') return t('mfg.hold.rapid', { name, n: f.n });
  return travelWords(f.line, () => name);
}
/** What the checks found about the program that would be posted now. */
function openFindings(host, pg) {
  const st = S.resultFor, travel = st.setup.machine.def ? travelCheck(pg.paths, st.setup, pg.model.stock) : [];
  return postProblems(S.result, study(host) || st, { madeFrom: st, travel, partChanged: !!S.resultRg && host.regen !== S.resultRg, nameOf: (id) => pg.paths.find((p) => p.op.id === id)?.op.name });
}
/** The box that says why nothing was posted, with what can be done about it. */
async function heldPost(host, send, found, bad) {
  const { el } = host;
  const first = found.list.find((f) => f.op !== null && opOf(study(host), f.op));
  const why = found.stale ? t('mfg.hold.stale') : t('mfg.hold.status');
  host.status(why, true);
  const body = el('div', { dataset: { mhold: found.stale ? 'stale' : String(found.list.length) } }, el('p', {}, why),
    ...(found.stale ? [] : [el('ul', {}, ...found.list.map((f) => el('li', { dataset: { mholdfinding: f.kind } }, findingWords(f))))]),
    ...(bad.length ? [el('p', { className: 'pc-note' }, t('mfg.post.left_out', { n: bad.length, names: bad.map((p) => p.op.name).join(', ') }))] : []));
  const plain = 'pc-btn btn-line btn-xs-cc';
  const answer = await host.ask({ title: t('mfg.hold.title'), body, buttons: [['cancel', t('app.btn.cancel'), plain],
    ['anyway', t(send ? 'mfg.hold.send_anyway' : 'mfg.hold.anyway'), plain],
    ...(found.stale ? [['make', t('mfg.hold.make'), 'pc-btn btn-plot btn-xs-cc is-primary']] : first ? [['show', t('mfg.hold.show'), 'pc-btn btn-plot btn-xs-cc is-primary']] : [])] });
  if (answer === 'anyway') doPost(host, send, true);
  else if (answer === 'make') generate(host);
  else if (answer === 'show') { S.tab = 'ops'; S.op = first.op; S.picking = false; host.renderPanel(); draw(host); }
}
function doPost(host, send = false, anyway = false) {
  const pg = program(host);
  if (!pg) { host.status(t('mfg.make_first')); return; }
  const bad = pg.paths.filter((p) => p.error);
  if (bad.length) host.status(t('mfg.post.left_out', { n: bad.length, names: bad.map((p) => p.op.name).join(', ') }), true);
  // the control and the study's own posts are read now, not from the study the toolpaths were last made from: they do not change the toolpaths
  const cur = study(host) || S.resultFor;
  const kind = cur.setup.machine.post;
  // 0.16 MW.901: a program the checks found something in is held until the person says to post it anyway (Setup can switch this off)
  const found = cur.setup.holdPost !== false ? openFindings(host, pg) : null;
  if (found && !anyway && (found.stale || found.list.length)) { heldPost(host, send, found, bad); return; }
  const note = found ? holdNote(found) : null;
  const done = () => t(found && found.unchecked ? 'mfg.hold.done_unchecked' : 'mfg.post.done', { post: postName(cur, kind) });
  let out, outs = null;
  // a post can refuse a program (a tilted tool on a 3-axis machine, a turning program in a milling post): say why
  try { if (cur.setup.sides) outs = postSides(pg, { post: kind, name: host.part.name || 'Part', posts: cur.posts || [], note }); out = outs ? outs[0] : post(pg, { post: kind, name: host.part.name || 'Part', posts: cur.posts || [], note }); } catch (e) { host.status(t('mfg.post.refused', { why: e && e.message ? e.message : String(e) }), true); return; }   // i18n-ignore: program name in the G-code
  // 0.9 D8.13: the posted program, for the Factory floor add-on's job queue (it listens; nothing happens when it is off)
  if (!outs) try { window.dispatchEvent(new CustomEvent('cc-cam-posted', { detail: { app: 'partcraft', file: `${baseName(host)}.${out.ext}`, text: out.text, post: kind, postName: postName(cur, kind), part: host.part.name || '' } })); } catch { /* no window (tests) */ }
  if (outs) {   // 0.14 MW.476: one file for each side
    for (const o of outs) {
      const fname = `${baseName(host)}${o.suffix}.${o.ext}`;
      try { window.dispatchEvent(new CustomEvent('cc-cam-posted', { detail: { app: 'partcraft', file: fname, text: o.text, post: kind, postName: postName(cur, kind), part: host.part.name || '' } })); } catch { /* no window (tests) */ }
      if (send) sendProgram(host, fname, o.text); else host.downloadBlob(fname, new Blob([o.text], { type: 'text/plain' }), 'text/plain');
    }
    if (!send && !bad.length) host.status(done());
    return;
  }
  if (send) { sendProgram(host, `${baseName(host)}.${out.ext}`, out.text); return; }
  host.downloadBlob(`${baseName(host)}.${out.ext}`, new Blob([out.text], { type: 'text/plain' }), 'text/plain');
  if (!bad.length) host.status(done());
}

// ---------------------------------------------------------------- the operator's setup sheet (0.16 MW.902)

/** Cut a picture down to what was drawn on its white ground → a PNG data URL. */
function cropped(canvas) {
  const w = canvas.width, h = canvas.height, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(canvas, 0, 0);
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 4 * (y * w + x);
    if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y;
  }
  if (x1 < 0) return '';
  const pad = Math.round(Math.max(w, h) * 0.015), out = document.createElement('canvas');
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const k = Math.min(1, 900 / (x1 - x0 + 1));
  out.width = Math.max(1, Math.round((x1 - x0 + 1) * k)); out.height = Math.max(1, Math.round((y1 - y0 + 1) * k));
  out.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
/** The part in its stock with the work origin, from the corner and from the top; the view is put back as it was. None without a 3D view. */
function sheetPictures(host) {
  const { view, THREE } = host, r = S.result;
  if (!r || !view?.frame || !view.scene) return [];
  const W = toWorldFn(r), a = r.stock.min, b = r.stock.max;
  const pts = [], corners = [];
  if (r.stock.kind === 'cylinder') {
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, at = (i, z) => W([cx + r.stock.r * Math.cos(i * Math.PI / 32), cy + r.stock.r * Math.sin(i * Math.PI / 32), z]);
    for (let i = 0; i < 64; i++) { for (const z of [a[2], b[2]]) { pts.push(...at(i, z), ...at(i + 1, z)); corners.push(at(i, z)); } if (i % 16 === 0) pts.push(...at(i, a[2]), ...at(i, b[2])); }
  } else {
    const c = (i) => W([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
    for (let i = 0; i < 8; i++) { corners.push(c(i)); for (const bit of [1, 2, 4]) if (!(i & bit)) pts.push(...c(i), ...c(i | bit)); }
  }
  const ax = r.frame || AXES[r.axis] || AXES['+y'];
  const hidden = [...(view.overlayRoot?.children || []), view.planes, view.refs, view.extra, ...(view.marks || []), view.hl, view.hover].filter((o) => o && o.visible);
  const keep = { extraBox: view.extraBox, background: view.scene.background, part: view.partVisible, ink: view.edges?.material.color.clone() };
  const out = [];
  try {
    for (const o of hidden) o.visible = false;
    view.setPartVisible(true);
    view.scene.background = new THREE.Color('#ffffff');
    view.edges?.material.color.set('#1d232b');
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const at = new THREE.BufferGeometry();
    at.setAttribute('position', new THREE.Float32BufferAttribute(W([0, 0, 0]), 3));
    const dot = new THREE.Points(at, new THREE.PointsMaterial({ color: '#d0241c', size: 11 * view.renderer.getPixelRatio(), sizeAttenuation: false, depthTest: false }));
    dot.renderOrder = 41;   // the work origin, over the part
    const stockLines = new THREE.Group();
    stockLines.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#8a6d3b' })), dot);
    view.setOverlay('manufacture-sheet-stock', stockLines);
    view.setTriads('manufacture-sheet-origin', [{ o: W([0, 0, 0]), x: ax.x, y: ax.y, z: ax.z, scale: 1.2 }]);
    view.setExtraBounds({ min: [0, 1, 2].map((k) => Math.min(...corners.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...corners.map((p) => p[k]))) });
    for (const [side, caption] of [['iso', t('mfg.sheet.pic_corner')], ['top', t('mfg.sheet.pic_top')]]) {
      const src = view.frame(cropped, side);
      if (src) out.push({ src, caption });
    }
  } catch (e) { console.warn('setup sheet picture', e); } finally {
    view.setOverlay('manufacture-sheet-stock', null); view.setOverlay('manufacture-sheet-origin', null);
    for (const o of hidden) o.visible = true;
    view.extraBox = keep.extraBox; view.scene.background = keep.background;
    if (keep.ink) view.edges?.material.color.copy(keep.ink);
    view.setPartVisible(keep.part);
  }
  return out;
}
/** Setup sheet: a print preview in a window of its own with a Save link, or the file alone where no window opens (Studio). */
function doSheet(host) {
  const pg = program(host);
  if (!pg) { host.status(t('mfg.make_first')); return; }
  const inStudio = !!(window.cadcraftStudio || window.cadcraftDesktop);
  const win = inStudio ? null : window.open('', '_blank');   // in the click itself, or a pop-up blocker stops it
  const made = S.resultFor, cur = study(host) || made, found = openFindings(host, pg), mc = cur.setup.machine;
  const data = sheetData(made, { paths: pg.paths, stock: pg.model.stock, partBox: S.result.partBox, origin: S.result.origin, time: S.result.time }, {
    partName: host.part.name || 'Part', date: new Date().toLocaleDateString('sv-SE'), units: PU.current(), setupNow: cur.setup,   // i18n-ignore: an ISO-style date
    material: cur.setup.materialOwn ? materialLabel(materialOf(cur.setup)) : host.part.material?.name || MATERIALS[cur.setup.material]?.label || '', control: postName(cur, mc.post),
    machine: mc.def?.name || (mc.preset ? t('mfg.machine.' + mc.preset) : ''), note: cur.setup.note || '',
    stale: found.stale || S.busy, findings: found.list.map(findingWords), flagged: found.list.map((f) => f.op), toolName: toolWords,
  });
  const html = sheetHtml(data, { pictures: sheetPictures(host) });
  const file = `${baseName(host)} setup sheet.html`, blob = new Blob([html], { type: 'text/html' });   // i18n-ignore: file name
  if (!win) { host.downloadBlob(file, blob, 'text/html'); host.status(t('mfg.sheet.saved', { name: file })); return; }
  const doc = win.document;
  doc.open(); doc.write(html); doc.close();
  const bar = doc.createElement('div'), print = doc.createElement('button'), save = doc.createElement('a');
  bar.className = 'bar';
  print.type = 'button'; print.textContent = t('mfg.sheet.print'); print.dataset.s = 'print'; print.addEventListener('click', () => win.print());
  save.textContent = t('mfg.sheet.save'); save.href = URL.createObjectURL(blob); save.download = file; save.dataset.s = 'save';
  bar.append(print, save);
  doc.body.prepend(bar);
  host.status(t('mfg.sheet.opened'));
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
      { cmd: 'manufacture-holes', icon: 'bullseye', label: 'mfg.tb.holes', title: 'mfg.tb.holes.title' },
      { cmd: 'manufacture-bore', icon: 'bullseye', label: 'mfg.tb.bore', title: 'mfg.tb.bore.title' },   // 0.16 MW.1752
      { cmd: 'manufacture-threadmill', icon: 'nut', label: 'mfg.tb.threadmill', title: 'mfg.tb.threadmill.title' },
      { cmd: 'manufacture-chamfer', icon: 'triangle', label: 'mfg.tb.chamfer', title: 'mfg.tb.chamfer.title' },
      { cmd: 'manufacture-deburr', icon: 'slash-square', label: 'mfg.tb.deburr', title: 'mfg.tb.deburr.title' },   // 0.16 MW.1783
      { cmd: 'manufacture-parallel', icon: 'list-nested', label: 'mfg.tb.parallel', title: 'mfg.tb.parallel.title' },
      { cmd: 'manufacture-scallop', icon: 'water', label: 'mfg.tb.scallop', title: 'mfg.tb.scallop.title' },
      { cmd: 'manufacture-waterline', icon: 'layers', label: 'mfg.tb.waterline', title: 'mfg.tb.waterline.title' },   // 0.16 MW.1769
      { cmd: 'manufacture-radial', icon: 'asterisk', label: 'mfg.tb.radial', title: 'mfg.tb.radial.title' },   // 0.16 MW.1768
      { cmd: 'manufacture-spiral', icon: 'hurricane', label: 'mfg.tb.spiral', title: 'mfg.tb.spiral.title' },
      { cmd: 'manufacture-flats', icon: 'layers', label: 'mfg.tb.flats', title: 'mfg.tb.flats.title' },
      { cmd: 'manufacture-blend', icon: 'bezier', label: 'mfg.tb.blend', title: 'mfg.tb.blend.title' },
      // 0.11 Track CAM: twelve more operations behind one button, offered at the top of the Operations tab (the toolbar stays one row)
      { cmd: 'manufacture-more', icon: 'three-dots', label: 'mfg.tb.more', title: 'mfg.tb.more.title' },
    ] },
    { label: 'mfg.tb.program', items: [
      { cmd: 'manufacture-simulate', icon: 'play-circle', label: 'mfg.tb.simulate', title: 'mfg.tb.simulate.title' },
      { cmd: 'manufacture-post', icon: 'file-earmark-code', label: 'mfg.tb.post', title: 'mfg.tb.post.title' },
      { cmd: 'manufacture-sheet', icon: 'printer', label: 'mfg.tb.sheet', title: 'mfg.tb.sheet.title' },
    ] },
  ],
  enter(host) {
    schedule(host, 0);
    if (cleanPlace(simPlace()).open) openSim(host);   // the window comes back where it was
    S.tabHooks = { down: (e) => { tabDown(host, e); pinDown(host, e); }, move: (e) => { tabMove(host, e); pinMove(host, e); }, up: (e) => { tabUp(host, e); pinUp(host); } };
    window.addEventListener('pointerdown', S.tabHooks.down, true);
    window.addEventListener('pointermove', S.tabHooks.move);
    window.addEventListener('pointerup', S.tabHooks.up);
    S.listAway = (e) => { if (!e.target?.closest?.('[data-mlist], [data-mcopyrow], [data-mpastebox], [data-mtplbox]')) S.listFocus = false; };
    window.addEventListener('pointerdown', S.listAway, true);
    window.addEventListener('focusin', S.listAway);
  },
  exit(host) {
    clearTimeout(S.timer); S.req++;
    window.removeEventListener('pointerdown', S.listAway, true); window.removeEventListener('focusin', S.listAway); S.listFocus = false; S.said = null;
    stopWindow(); closeSim(true);
    if (S.tabHooks) { window.removeEventListener('pointerdown', S.tabHooks.down, true); window.removeEventListener('pointermove', S.tabHooks.move); window.removeEventListener('pointerup', S.tabHooks.up); S.tabHooks = null; }
    S.tabDrag = null; S.tabSel = null; S.pinDrag = null; S.pinSel = null; S.finished = false;
    host.view.setOverlay('manufacture-tabs', null); host.view.setOverlay('manufacture-finished', null); host.view.setOverlay('manufacture-turned', null); host.view.setOverlay('manufacture-pins', null); host.view.setOverlay('manufacture-start', null); host.view.setOverlay('manufacture-fixtures', null); host.view.setOverlay('manufacture-machine', null); delete host.view.canvas?.dataset.machtable; delete host.view.canvas?.dataset.fixtures; delete host.view.canvas?.dataset.fixtureHits; host.view.setPartVisible(true);
    S.pickStart = null;
    if (S.worker) { S.worker.terminate(); S.worker = null; }
    S.picking = false; S.busy = false;
    host.view.setMarks(null);
  },
  command(cmd, host) {
    const m = /^manufacture-(face|pocket|adaptive|contour|drill|bore|threadmill|chamfer|deburr|parallel|scallop|waterline|radial|spiral|flats|blend)$/.exec(cmd);
    if (m) { addOp(host, m[1]); return true; }
    if (cmd === 'manufacture-holes') { drillHoles(host); return true; }
    if (cmd === 'manufacture-more') {
      if (!study(host)) edit(host, t('mfg.undo.new_setup'), () => {});
      S.adding = !S.adding; S.tab = 'ops';
      host.renderPanel();
      return true;
    }
    if (cmd === 'manufacture-simulate') { S.showStock = true; S.tab = 'ops'; generate(host); return true; }
    if (cmd === 'manufacture-post') { doPost(host); return true; }
    if (cmd === 'manufacture-sheet') { doSheet(host); return true; }
    return false;
  },
  renderPanel,
  onPick(hit, host, ev) {
    if (S.pickOrient) { if (hit) pickDirection(host, hit); return; }
    if (S.pickCentre && centreClick(host, ev)) return;   // 0.16 MW.1768
    if (S.pickStart && startClick(host, ev)) return;   // 0.15 MW.742
    if (!S.picking && tabClick(host, ev)) return;   // 0.14 MW.472
    if (!S.picking && pinClick(host, ev)) return;   // 0.14 MW.476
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
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && S.tab === 'setup' && S.pinSel !== null && removePin(host, S.pinSel)) return true;   // 0.14 MW.476
    if (ev.key === 'Escape' && S.pickCentre) { S.pickCentre = null; host.status(t('mfg.pick.done')); host.renderPanel(); return true; }
    if (ev.key === 'Escape' && S.pickStart) { S.pickStart = null; host.status(t('mfg.pick.done')); host.renderPanel(); return true; }
    if (ev.key === 'Escape' && S.window) { stopWindow(); host.status(t('mfg.pick.done')); return true; }
    if (ev.key === 'Escape' && (S.picking || S.pickOrient)) { S.picking = false; S.pickOrient = false; host.status(t('mfg.pick.done')); host.renderPanel(); return true; }
    return false;
  },
  toolState(cmd, host) {
    const flatJob = sheetJob(host);   // 0.14 MW.275
    if (flatJob && /^manufacture-(face|adaptive|drill|holes|bore|threadmill|chamfer|deburr|parallel|scallop|waterline|radial|spiral|flats|blend)$/.test(cmd)) return { ok: false, why: t('mfg.sk.needs_solid') };
    if (!flatJob && /^manufacture-(face|pocket|contour|drill|holes|bore|threadmill|chamfer|deburr|parallel|scallop|waterline|radial|spiral|flats|blend|more)$/.test(cmd) && !(host.regen?.exact || host.regen?.named)) return { ok: false, why: exactWhy(t('kernel.what.manufacture'), t('mfg.need.exact')) };
    const st = study(host);
    if (cmd === 'manufacture-simulate' && !(st && st.ops.length)) return { ok: false, why: t('mfg.add_op_first') };
    if ((cmd === 'manufacture-post' || cmd === 'manufacture-sheet') && !S.result) return { ok: false, why: t('mfg.make_first') };
    return { ok: true };
  },
  rebuilt(host) { simNote(); schedule(host); },
}));

export const _state = S;   // tests
