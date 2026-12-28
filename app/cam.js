/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam.js — PartCraft's Manufacture workspace kernel (DOM-free): the setup (stock, work origin, tool axis),
 * the part seen in machine coordinates, the study saved in `part.studies.manufacture`, and the program
 * (every operation's toolpath, in order). 2.5-axis milling and drilling from the exact model's faces and
 * edges; operations in cam-paths.js, posts in cam-post.js, stock simulation in cam-sim.js, tools in
 * cam-tools.js, 2D curves in cam-offset.js.
 *
 *   study {version:1, setup, tools:[tool], ops:[op]}
 *   setup {axis +x|-x|+y|-y|+z|-z (world axis that becomes machine +Z; default +y = PartCraft's up),
 *          origin stock-top-min|stock-top-centre|stock-bottom-min|stock-bottom-centre|model-top-centre|model-origin,
 *          stock {kind box|cylinder, mode offset|fixed, side, top, bottom (offsets, mm), size [x,y,z] (fixed), r (cylinder)},
 *          material (cam-tools MATERIALS key), machine {post fanuc|grbl|linuxcnc|heidenhain|custom:id, preset (a ready machine entry, cam-machines.js, or empty), maxRpm, rapid (mm/min), toolChange (s), accel? (mm/s²), cornerTol? (mm)},
 *          program (number), coolant flood|mist|off}
 *   op    {id, type face|pocket|adaptive|contour|drill|chamfer|parallel|scallop|blend, name, tool (tool id), suppressed, geo {faces:[FaceRef], edges:[EdgeRef]},
 *          params {...} (OP_PARAMS), orient null | {tilt, turn} (degrees: the tool direction for this operation, cam-kin.js)}
 *
 * 0.11 Track CAM: more operation types (OP_GROUPS says which family each belongs to) — rough3d, rest3d (cam-rough3d.js), five,
 * rotary (cam-multiaxis.js), turnface … turndrill (cam-turn.js), probe (cam-probe.js); setup.machine gains the rotary axes
 * {kin none|a|b|ac|bc, rotaryIn table|head, tcp, pivot [x, y, z], tiltMax}; machineModel(regen, setup, orient) gives the part in a
 * tilted frame (same origin, Z along the tilted tool). The study version stays 1: older builds refuse the new operation types.
 *
 * Machine frame: Z = the chosen world axis, X/Y right-handed (+y → X = world X, Y = −world Z, the top plane's
 * sketch axes). Every coordinate the CAM kernel hands out is in the work frame: machine axes, origin = the
 * setup's work origin (G54). Units: mm.
 */
import { boundaryLoops } from './faces.js';
import { findFace, findEdge } from './brep.js';
import { edgePath } from './cam-blend.js';
import * as O from './cam-offset.js';
import { readTool, starterLibrary, MATERIALS } from './cam-tools.js';
import { parsePost } from './cam-postdef.js';
import { ORIGINS } from './cam-origins.js';
import { KINEMATICS, isTilted, orientMatrix, mulMV, mulTV } from './cam-kin.js';
import { t } from './i18n.js';
import { tw } from './cam-turn-words.js';
import { dot3 as d3 } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { readMachineDef } from './cam-machlib.js';   // 0.14 MW.372: a named machine kept by value in the part
import { machineById } from './cam-machines.js';   // 0.14 MW.428: the ready machine entries
import { cleanTabAt } from './cam-tabs.js';   // 0.14 MW.472: tabs placed by hand
import { LEAD_KINDS } from './cam-lead.js';   // 0.15 MW.742
import { sheetOf } from './cam-2d.js';   // 0.14 MW.275: a job cut straight from a drawing, with no solid
import { readFixtures } from './cam-fixtures.js';   // 0.16 MW.993
import { readMaterial } from './cam-materials.js';
import { cleanPattern, placesOf } from './cam-pattern.js';   // 0.15 MW.727: the same part at more places

export const STUDY_VERSION = 1;

export const AXES = {
  '+y': { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0], get label() { return t('mfg.axis.py'); } },
  '-y': { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], get label() { return t('mfg.axis.ny'); } },
  '+z': { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], get label() { return t('mfg.axis.pz'); } },
  '-z': { x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, -1], get label() { return t('mfg.axis.nz'); } },
  '+x': { x: [0, 0, -1], y: [0, 1, 0], z: [1, 0, 0], get label() { return t('mfg.axis.px'); } },
  '-x': { x: [0, 0, 1], y: [0, 1, 0], z: [-1, 0, 0], get label() { return t('mfg.axis.nx'); } },
};
export { ORIGINS };
/** The UI label of a work origin (ORIGINS keeps the English the G-code comments carry). */
export function originLabel(key) {
  const m = { 'stock-top-min': 'mfg.origin.top_min', 'stock-top-centre': 'mfg.origin.top_centre', 'stock-bottom-min': 'mfg.origin.bottom_min', 'stock-bottom-centre': 'mfg.origin.bottom_centre', 'model-top-centre': 'mfg.origin.model_top_centre', 'model-origin': 'mfg.origin.model_origin' }[key];
  return m ? t(m) : key;
}
export const POSTS = {
  get fanuc() { return t('mfg.post.fanuc'); },
  grbl: 'GRBL (.nc)', linuxcnc: 'LinuxCNC (.ngc)', heidenhain: 'Conversational, Heidenhain-style (.h)',   // i18n-ignore: control names + file extensions
  get 'fanuc-lathe'() { return t('mfg.post.fanuc_lathe'); },
  'linuxcnc-lathe': 'LinuxCNC lathe (.ngc)',   // i18n-ignore: control name + file extension
};
// labels are getters: the table is read at module load (also in workers before their catalog arrives), so t() runs only on use
export const OP_TYPES = {
  get face() { return t('mfg.op.face'); }, get pocket() { return t('mfg.op.pocket'); }, get adaptive() { return t('mfg.op.adaptive'); },
  get contour() { return t('mfg.op.contour'); }, get drill() { return t('mfg.op.drill'); }, get chamfer() { return t('mfg.op.chamfer'); },
  get deburr() { return t('mfg.op.deburr'); },   // 0.16 MW.1783
  get parallel() { return t('mfg.op.parallel'); }, get scallop() { return t('mfg.op.scallop'); }, get blend() { return t('mfg.op.blend'); },
  get radial() { return t('mfg.op.radial'); }, get spiral() { return t('mfg.op.spiral'); }, get flats() { return t('mfg.op.flats'); },   // 0.16 MW.1768
  get waterline() { return t('mfg.op.waterline'); },   // 0.16 MW.1769
  get rough3d() { return t('mfg.op.rough3d'); }, get rest3d() { return t('mfg.op.rest3d'); },
  get five() { return t('mfg.op.five'); }, get rotary() { return t('mfg.op.rotary'); },
  get turnface() { return t('mfg.op.turnface'); }, get turnrough() { return t('mfg.op.turnrough'); }, get turnfinish() { return t('mfg.op.turnfinish'); },
  get turngroove() { return t('mfg.op.turngroove'); }, get turnpart() { return t('mfg.op.turnpart'); }, get turnthread() { return t('mfg.op.turnthread'); },
  get turngroovefinish() { return tw('mfg.op.turngroovefinish'); },   // 0.16 MW.1581
  get bore() { return t('mfg.op.bore'); }, get threadmill() { return t('mfg.op.threadmill'); },   // 0.16 MW.1752
  get turndrill() { return t('mfg.op.turndrill'); }, get probe() { return t('mfg.op.probe'); },
  get manual() { return t('mfg.op.manual'); },
};
/** The family of each operation type: mill (3 axes, may be given a tilted tool direction), multi (the rotary axes move while cutting), turn (lathe), probe. */
export const OP_GROUPS = {
  face: 'mill', pocket: 'mill', adaptive: 'mill', contour: 'mill', drill: 'mill', chamfer: 'mill', parallel: 'mill', scallop: 'mill', blend: 'mill', rough3d: 'mill', rest3d: 'mill',
  radial: 'mill', spiral: 'mill', flats: 'mill',   // 0.16 MW.1768
  waterline: 'mill',   // 0.16 MW.1769
  bore: 'mill', threadmill: 'mill',   // 0.16 MW.1752
  deburr: 'mill',   // 0.16 MW.1783
  five: 'multi', rotary: 'multi',
  turnface: 'turn', turnrough: 'turn', turnfinish: 'turn', turngroove: 'turn', turngroovefinish: 'turn', turnpart: 'turn', turnthread: 'turn', turndrill: 'turn',
  probe: 'probe',
  manual: 'manual',   // 0.15 MW.725: the person's own lines; no tool, no geometry, no toolpath
};
export const canTilt = (type) => OP_GROUPS[type] === 'mill';

export function newSetup() {
  return {
    axis: '+y', origin: 'stock-top-min',
    stock: { kind: 'box', mode: 'offset', side: 2, top: 1, bottom: 0, size: [100, 100, 30], r: 50, margin: 10, thickness: 6 },
    material: 'aluminum', machine: { post: 'grbl', preset: '', maxRpm: 24000, rapid: 5000, toolChange: 15, kin: 'none', rotaryIn: 'table', tcp: false, pivot: [0, 0, 0], tiltMax: 110 }, program: 1001, coolant: 'flood',
  };
}
export function newStudy() { return { version: STUDY_VERSION, setup: newSetup(), tools: starterLibrary(), ops: [], posts: [] }; }

// ---------------------------------------------------------------- the study's own posts (cam-postdef.js text files)

export const POST_LIMITS = { count: 20, text: 60000 };
const POST_ID = /^[A-Za-z0-9_-]{1,40}$/;
/** The study's own posts [{id, text}] from untrusted data: ids unique, every text parses. */
export function readPosts(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list) || list.length > POST_LIMITS.count) throw new Error(t('mfg.study.post_list'));
  const seen = new Set();
  return list.map((p) => {
    if (!p || typeof p.id !== 'string' || !POST_ID.test(p.id) || seen.has(p.id)) throw new Error(t('mfg.study.post_id'));
    seen.add(p.id);
    if (typeof p.text !== 'string' || p.text.length > POST_LIMITS.text) throw new Error(t('mfg.study.post_text'));
    try { parsePost(p.text); } catch (e) { throw new Error(t('mfg.study.post_bad', { id: p.id, line: e.line || 1, error: e.message })); }
    return { id: p.id, text: p.text };
  });
}

// ---------------------------------------------------------------- 0.15 MW.725: a step of the person's own G-code

export const MANUAL_LIMITS = { lines: 40, chars: 120 };
/**
 * The text of a manual step (a string, or a list of lines) as it is kept and written: at most 40 lines of 120 characters, control
 * characters taken out (a tab is a space), empty lines at the end dropped. The text is otherwise as typed; it is only ever written
 * into the program file, never read or run.
 */
export function cleanManualLines(input) {
  const list = Array.isArray(input) ? input : String(input ?? '').split(/\r\n|\r|\n/);
  const out = list.slice(0, 1000).map((l) => Array.from(String(l ?? '').replace(/\t/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '')).slice(0, MANUAL_LIMITS.chars).join('').trimEnd()).slice(0, MANUAL_LIMITS.lines);
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}
/** True when a line holds a motion, tool change or spindle word: the simulation and the time do not read it, and the panel says so. */
export function manualNotRead(lines) {
  return (lines || []).some((raw) => {
    const s = String(raw).replace(/\([^)]*\)/g, ' ').replace(/;.*$/, '').toUpperCase();
    return /(?<![A-Z])(G(0+|0*[1-3])(?![\d.])|M0*[3-6](?![\d.])|[TS] *[+-]?\d)/.test(s) || /^\s*((L|C|CC)\s+I?[XYZ]|TOOL CALL\b)/.test(s);
  });
}

// ---------------------------------------------------------------- operation parameters

// [min, max, default] for numbers, [values…] (first = default) for choices, true/false for flags
const H = { clearance: [0, 500, 10], retract: [0, 500, 5], feedHeight: [0.1, 100, 1], top: [null], bottom: [null], bottomOff: [-200, 200, 0] };
const HF = { clearance: H.clearance, retract: H.retract, bottom: H.bottom };
export const OP_PARAMS = {
  manual: {},
  face: { ...H, stepover: [0.05, 1, 0.75], stepdown: [0.05, 50, 2], overhang: [0, 100, 2], direction: ['x', 'y', 'long'] },
  pocket: { ...H, stepover: [0.05, 0.5, 0.4], stepdown: [0.05, 100, 2], leave: [0, 20, 0], leaveAxial: [0, 20, 0], finish: false, entry: ['helix', 'ramp', 'plunge'], rampAngle: [0.5, 45, 3], helixR: [0.05, 2, 0.4], breakthrough: [0, 20, 1], reliefs: ['none', 'dogbone', 'tbone'], tside: ['long', 'short'], pattern: ['offset', 'raster'], angle: [-180, 180, 0], middle: ['chips', 'keep'], tabs: [0, 32, 3], tabWidth: [0.5, 100, 4], tabHeight: [0.1, 100, 1], grooveWidth: [1, 1.8, 1], grooveStep: [0, 100, 0], minMiddle: [0, 500, 0] },
  // 0.4 P24: engagement = the radial width each pass cuts, as a fraction of the diameter; helixR × D the entry helix
  adaptive: { ...H, engagement: [0.05, 0.45, 0.15], stepdown: [0.05, 100, 6], leave: [0, 20, 0], leaveAxial: [0, 20, 0], helixR: [0.05, 1, 0.25], rampAngle: [0.5, 45, 2], breakthrough: [0, 20, 1] },
  contour: { ...H, side: ['auto', 'outside', 'inside', 'on'], stepdown: [0.05, 100, 2], leave: [0, 20, 0], climb: true, lead: [0, 5, 0.5], tabs: [0, 32, 0], tabWidth: [0.5, 100, 6], tabHeight: [0.1, 100, 2], breakthrough: [0, 20, 1], holes: false, ramp: false, rampAngle: [0.5, 45, 3], reliefs: ['none', 'dogbone', 'tbone'], tside: ['long', 'short'], openSide: ['left', 'right', 'on'], reverse: false, steady: false },
  drill: { ...H, cycle: ['peck', 'drill', 'chipbreak', 'tap', 'ream', 'bore'], peck: [0.05, 100, 3], rPlane: [0.1, 100, 2], breakthrough: [0, 20, 1], fullDiameter: true, diameter: [0, 250, 0] },
  // 0.16 MW.1752 (cam-bore.js): diameter 0 = the hole's own (bore) or not yet known (thread); pitch = Z per turn (bore), the thread's pitch
  bore: { ...H, diameter: [0, 2000, 0], pitch: [0.05, 50, 1], stepover: [0.05, 1, 0.5], finishAllow: [0, 5, 0.1], springPass: false, climb: true, breakthrough: [0, 20, 1] },
  threadmill: { ...H, diameter: [0, 2000, 0], pitch: [0, 50, 0], length: [0, 2000, 0], hand: ['right', 'left'], climb: true, passes: [1, 4, 2], springPass: false },
  chamfer: { ...H, width: [0.05, 20, 0.5], tipOffset: [0, 20, 0.5], holes: true },
  // 0.16 MW.1783 (cam-deburr.js): breakWidth = the edge break; sharp = faces turning at least this many degrees
  deburr: { ...H, breakWidth: [0.02, 5, 0.2], sharp: [1, 170, 30], tipOffset: [0, 20, 0.5], tolerance: [0.001, 1, 0.01], holes: true },
  // 0.7 LC.15, 3D finishing of the whole model (cam-finish.js): stepover × D; tolerance, leave and bottom in mm; angles in degrees
  parallel: { ...HF, stepover: [0.005, 0.5, 0.1], tolerance: [0.001, 1, 0.01], angle: [0, 180, 0], leave: [0, 20, 0], zigzag: true, slopeFrom: [0, 90, 0], slopeTo: [0, 90, 90] },
  scallop: { ...HF, height: [0.001, 1, 0.02], tolerance: [0.001, 1, 0.01], leave: [0, 20, 0], from: ['edge', 'top'], climb: true, slopeFrom: [0, 90, 0], slopeTo: [0, 90, 90] },
  // 0.16: passes blended between lines of picked edges (cam-blend.js): stepover × D; along = the passes run like the lines
  blend: { ...HF, stepover: [0.005, 0.5, 0.1], tolerance: [0.001, 1, 0.01], leave: [0, 20, 0], zigzag: true, along: true },
  // 0.16 MW.1768: finishing about a centre (cam-radial.js) and of every flat floor (cam-flats.js); a blank centre is the middle of
  // the model, a blank outer radius its reach, a blank spoke angle comes from the stepover (× D) at the outer radius
  radial: { ...HF, stepover: [0.005, 0.5, 0.1], spokeAngle: [null], tolerance: [0.001, 1, 0.01], leave: [0, 20, 0], centerX: [null], centerY: [null], radiusIn: [null], radiusOut: [null], startAngle: [-360, 360, 0], sweepAngle: [1, 360, 360], radialDir: ['out', 'in', 'zigzag'], slopeFrom: [0, 90, 0], slopeTo: [0, 90, 90] },
  spiral: { ...HF, stepover: [0.005, 0.5, 0.1], tolerance: [0.001, 1, 0.01], leave: [0, 20, 0], centerX: [null], centerY: [null], radiusIn: [null], radiusOut: [null], spiralDir: ['out', 'in'], climb: true, slopeFrom: [0, 90, 0], slopeTo: [0, 90, 90] },
  flats: { ...HF, feedHeight: H.feedHeight, stepover: [0.05, 0.5, 0.4], leave: [0, 20, 0], leaveAxial: [0, 20, 0], rampAngle: [0.5, 45, 3] },
  // 0.16 MW.1769 (cam-waterline.js): steep walls at constant heights; slopeLimit = degrees from level (0 = everything); lead × D
  waterline: { ...HF, top: H.top, stepdown: [0.05, 100, 1], between: ['step', 'ramp'], slopeLimit: [0, 89, 30], climb: true, leave: [0, 20, 0], lead: [0, 5, 0.25], tolerance: [0.001, 1, 0.01] },
  // 0.11 CAM.1/CAM.2, 3D roughing and rest machining (cam-rough3d.js): stepover × D; minStock = stock thinner than this is not worth a pass (mm)
  rough3d: { ...HF, feedHeight: H.feedHeight, stepover: [0.05, 0.9, 0.5], stepdown: [0.05, 100, 2], leave: [0, 20, 0.5], rampAngle: [0.5, 45, 3], minStock: [0, 20, 0.05], flats: true, keepBeyond: [0, 500, 0] },
  rest3d: { ...HF, feedHeight: H.feedHeight, stepover: [0.05, 0.9, 0.4], stepdown: [0.05, 100, 1], leave: [0, 20, 0.5], rampAngle: [0.5, 45, 3], minStock: [0.01, 20, 0.5], flats: true, keepBeyond: [0, 500, 0] },
  // 0.11 CAM.4 (cam-multiaxis.js). five: parallel passes with the tool leaning; towardNormal 0 = upright … 1 = square to the surface; lean = forward along the cut (°)
  five: { ...HF, stepover: [0.005, 0.5, 0.1], tolerance: [0.001, 1, 0.01], angle: [0, 180, 0], leave: [0, 20, 0], zigzag: true, lean: [0, 45, 10], towardNormal: [0, 1, 1], maxTilt: [0, 90, 30] },
  // rotary: the part turns about the work X axis through (axisY, axisZ); null = the middle of the stock
  rotary: { clearance: [0, 500, 10], stepover: [0.005, 0.5, 0.1], tolerance: [0.001, 1, 0.01], leave: [0, 20, 0], pattern: ['along', 'around'], zigzag: true, axisY: [null], axisZ: [null], xFrom: [null], xTo: [null], angleFrom: [-3600, 3600, 0], angleTo: [-3600, 3600, 360] },
  // 0.11 CAM.5, turning (cam-turn.js): Z along the setup's tool axis, radii from the middle of the stock; feeds per revolution
  turnface: { clearance: [0.1, 100, 2], stepdown: [0.05, 10, 1], leave: [0, 5, 0], past: [0, 5, 0.5] },
  turnrough: { clearance: [0.1, 100, 2], depth: [0.05, 20, 1.5], leave: [0, 5, 0.3], stopZ: [null], pullout: [0, 5, 0.5] },
  turnfinish: { clearance: [0.1, 100, 2], leave: [0, 5, 0], stopZ: [null], tolerance: [0.001, 1, 0.01], feedFactor: [0.1, 1, 0.5] },
  turngroove: { clearance: [0.1, 100, 2], zFrom: [null], zTo: [null], stepover: [0.1, 1, 0.8], minDepth: [0.01, 20, 0.5], leave: [0, 5, 0], peck: [0, 50, 0] },
  turngroovefinish: { clearance: [0.1, 100, 2], zFrom: [null], zTo: [null], minDepth: [0.01, 20, 0.5], leave: [0, 5, 0], feedFactor: [0.1, 1, 0.5], overlap: [0, 5, 0.1] },   // 0.16 MW.1581
  turnpart: { clearance: [0.1, 100, 2], z: [null], past: [0, 5, 0.5], peck: [0, 50, 2] },
  turnthread: { clearance: [0.1, 100, 2], diameter: [0.5, 2000, 20], pitch: [0.05, 50, 1.5], depth: [0, 50, 0], passes: [1, 100, 6], spring: [0, 10, 1], zStart: [null], length: [0.1, 2000, 15] },
  turndrill: { clearance: [0.1, 100, 2], depth: [0.1, 2000, 10], peck: [0, 100, 3] },
  // 0.11 CAM.6, probing (cam-probe.js): approach = how far from the surface the probing move starts, over = how far past it may go
  probe: { clearance: H.clearance, retract: H.retract, action: ['set', 'measure'], approach: [0.5, 100, 5], over: [0.5, 100, 5], depth: [0.5, 200, 5] },
};
/** 0.16 MW.1753: holding tab shapes and Adaptive entries; the first of each is the default and is not written. */
export const TAB_SHAPES = ['box', 'triangle'];
export const ADAPTIVE_ENTRIES = ['helix', 'drilled'];
/** 0.16 MW.1753: the room kept above the tallest fixture when none is typed (mm). */
export const CLAMP_MARGIN = 5;
/** 0.16 MW.1013: the orders a Drill operation can visit its holes in; the first is the default and is not written. */
export const HOLE_ORDERS = ['near', 'x', 'y', 'picked'];
/**
 * The smallest of the person's own blocks that holds the part with the stock's margins (side on X and Y, top and bottom on Z).
 * text = "100 x 50 x 20" entries, one a line or split by commas or semicolons (mm); a block may be laid either way round on the
 * table. → {size: [x, y, z] as it lies, read} or {size: null, read} (read = entries understood).
 */
export function smallestBlock(box, stock, text) {
  const need = [0, 1].map((k) => box.max[k] - box.min[k] + 2 * stock.side).concat(box.max[2] - box.min[2] + stock.top + stock.bottom);
  let size = null, read = 0;
  for (const entry of String(text || '').split(/[\n;,]+/)) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*$/i.exec(entry);
    if (!m) continue;
    const [a, b, c] = m.slice(1).map(Number);
    if (![a, b, c].every((v) => v >= 0.1 && v <= 5000)) continue;
    read++;
    for (const s of [[a, b, c], [b, a, c]]) {
      if (s.every((v, k) => v >= need[k] - 1e-9) && (!size || s[0] * s[1] * s[2] < size[0] * size[1] * size[2])) size = s;
    }
  }
  return { size, read };
}
export function defaultParams(type) {
  const s = OP_PARAMS[type], out = {};
  for (const [k, v] of Object.entries(s)) out[k] = typeof v === 'boolean' ? v : v.length === 1 ? null : typeof v[0] === 'string' ? v[0] : v[2];
  return out;
}
let opSeq = 0;
export function newOp(type, props = {}) {
  if (!OP_PARAMS[type]) throw new Error(t('mfg.op.unknown'));
  return { id: props.id || 'o' + (++opSeq) + Math.random().toString(36).slice(2, 6), type, name: props.name || OP_TYPES[type], tool: props.tool || null, suppressed: false, geo: { faces: [], edges: [], ...(props.geo || {}) }, params: { ...defaultParams(type), ...(props.params || {}) }, orient: props.orient ? readOrient(props.orient) : null, ...(props.side === 'b' ? { side: 'b' } : {}), ...(props.restOf ? { restOf: props.restOf } : {}), ...(type === 'manual' ? { lines: cleanManualLines(props.lines) } : {}) };
}

// ---------------------------------------------------------------- reading untrusted studies

const clean = (s, n = 80) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const numIn = (v, lo, hi, what) => { if (!isNum(v) || v < lo || v > hi) throw new Error(t('mfg.study.range', { what })); return v; };
const NAME_OK = /^f\d{1,16}\.[a-z]+(:[A-Za-z0-9_:-]{1,40})?([@~]f\d{1,16}(#(\d{1,4}|m))?){0,24}$/;
const readAt = (a, what) => { if (!Array.isArray(a) || a.length !== 3 || !a.every((v) => isNum(v) && Math.abs(v) < 1e7)) throw new Error(t('mfg.study.point', { what })); return a.slice(); };
function readFaceRef(r) {
  if (!r || typeof r.name !== 'string' || !NAME_OK.test(r.name)) throw new Error(t('mfg.study.face_ref'));
  return { name: r.name, at: readAt(r.at, t('mfg.study.w.face')) };
}
function readEdgeRef(r) {
  if (!r || !Array.isArray(r.faces) || r.faces.length !== 2 || !r.faces.every((n) => typeof n === 'string' && (NAME_OK.test(n) || n === '?'))) throw new Error(t('mfg.study.edge_ref'));
  return { faces: r.faces.slice(), at: readAt(r.at, t('mfg.study.w.edge')) };
}

/**
 * 0.14 MW.275: shapes of a drawing as an operation's geometry (op.geo.sketch), from untrusted data:
 * {id (the sketch feature), loops [shape ids], side {shape: outside|inside|on}, use {shape: main|detail}, depth (mm) | null}.
 */
export function readSketchGeo(g) {
  const bad = () => { throw new Error(t('mfg.study.sketch_geo')); };
  const OK = /^[A-Za-z0-9_.-]{1,40}$/;
  if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !OK.test(g.id) || !Array.isArray(g.loops) || g.loops.length > 5000 || !g.loops.every((x) => typeof x === 'string' && OK.test(x))) bad();
  const loops = [...new Set(g.loops)];
  const pick = (m, values) => {
    const out = {};
    for (const id of loops) if (m && typeof m === 'object' && Object.hasOwn(m, id) && values.includes(m[id])) out[id] = m[id];
    return out;
  };
  const depth = g.depth === null || g.depth === undefined ? null : numIn(g.depth, 0.001, 10000, t('mfg.sk.depth'));
  return { id: g.id, loops, side: pick(g.side, ['outside', 'inside', 'on']), use: pick(g.use, ['main', 'detail']), depth };
}

/** 0.16: the order of a Blend's lines and their Reverse ticks: a list of edge picks (one edge of each line), from untrusted data. */
export function readBlendLines(a) {
  if (!Array.isArray(a) || a.length > 200) throw new Error(t('mfg.study.geo_list'));
  return a.map((r) => ({ ...readEdgeRef(r), ...(r.rev ? { rev: true } : {}) }));
}

/** 0.14 MW.308: the side of each outline picked on the solid (a list beside the edge picks): '' = automatic. */
export const OUTLINE_SIDES = ['', 'outside', 'inside', 'on', 'left', 'right'];
export function readSides(a) {
  if (!Array.isArray(a) || a.length > 5000) throw new Error(t('mfg.study.range', { what: 'sides' }));
  return a.map((v) => (OUTLINE_SIDES.includes(v) ? v : ''));
}

/** A tool direction from untrusted data: null, or {tilt 0–180, turn −360–360} in degrees. */
export function readOrient(o) {
  if (o === null || o === undefined) return null;
  if (typeof o !== 'object') throw new Error(t('mfg.study.orient'));
  const tilt = numIn(o.tilt, 0, 180, t('mfg.study.w.tilt')), turn = numIn(o.turn ?? 0, -360, 360, t('mfg.study.w.turn'));
  return tilt === 0 ? null : { tilt, turn };
}

/**
 * 0.14 MW.476: cutting a part from both sides: {about 'x'|'y' (the turning line, along that axis of the work frame, through the middle of
 * the stock), split null | mm below the part's top (null = the middle of the part's height), overlap mm, pins [[x, y]…] (side A frame),
 * pinDia, pinDepth (mm below the stock bottom into the board; null = 6)}. From untrusted data.
 */
export function readTwoSides(j) {
  if (!j || typeof j !== 'object') throw new Error(t('mfg.study.range', { what: 'sides' }));
  if (j.about !== 'x' && j.about !== 'y') throw new Error(t('mfg.study.range', { what: 'sides.about' }));
  const pins = j.pins === undefined ? [] : j.pins;
  if (!Array.isArray(pins) || pins.length > 40 || !pins.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => isNum(v) && Math.abs(v) < 1e5))) throw new Error(t('mfg.study.range', { what: 'sides.pins' }));
  const out = { about: j.about, split: j.split === null || j.split === undefined ? null : numIn(j.split, 0.01, 5000, 'sides.split'), overlap: numIn(j.overlap ?? 0.5, 0, 50, 'sides.overlap') };
  if (pins.length) out.pins = pins.map((q) => [q[0], q[1]]);
  if (j.pinDia !== undefined && j.pinDia !== null) out.pinDia = numIn(j.pinDia, 0.1, 100, 'sides.pinDia');
  if (j.pinDepth !== undefined && j.pinDepth !== null) out.pinDepth = numIn(j.pinDepth, 0, 500, 'sides.pinDepth');
  if (typeof j.pinTool === 'string' && j.pinTool.length < 64) out.pinTool = j.pinTool;   // the drill that makes the pin holes
  return out;
}
/** The work-frame z (side A's frame) of the split plane and the floor of what each side may cut → {split, floorA, floorB} for a model of side A. */
export function sideLimits(model, sides) {
  const top = model.box.max[2], bot = model.box.min[2];
  const split = sides.split === null || sides.split === undefined ? (top + bot) / 2 : top - sides.split;
  const zm = (model.stock0.min[2] + model.stock0.max[2]) / 2;
  return { split, floorA: split - sides.overlap, floorB: 2 * zm - split - sides.overlap };
}

/** The turning line's coordinate in the work frame (y for a turn about X, x for a turn about Y) and the stock's mid z, for a side A model. */
export function turnLine(model, sides) {
  const a = model.stock0.min, b = model.stock0.max;
  return sides.about === 'x' ? { axis: 1, at: (a[1] + b[1]) / 2 } : { axis: 0, at: (a[0] + b[0]) / 2 };
}
export const pinDiaOf = (sides, tool) => (isNum(sides.pinDia) ? sides.pinDia : tool ? tool.d : 6);
/**
 * 0.14 MW.476 pins: two proposed on the turning line, 10 mm in from the stock's ends → [[x, y], [x, y]]. In a narrower margin they go
 * in the middle of the room left for a pin of `pinD` between the stock's edge and a cutter of radius `toolR` round the part.
 */
export function proposePins(model, sides, toolR = 0, pinD = 0) {
  const a = model.stock0.min, b = model.stock0.max, ln = turnLine(model, sides), bx = model.box;
  const margin = ln.axis === 1 ? Math.min(bx.min[0] - a[0], b[0] - bx.max[0]) : Math.min(bx.min[1] - a[1], b[1] - bx.max[1]);
  const lo = pinD / 2, hi = margin - pinD / 2 - toolR, e = Math.max(0.5, Math.min(10, hi >= lo ? (lo + hi) / 2 : margin / 2));
  return ln.axis === 1 ? [[a[0] + e, ln.at], [b[0] - e, ln.at]] : [[ln.at, a[1] + e], [ln.at, b[1] - e]];
}
/** The twin of a pin across the turning line, or null for a pin on the line. */
export function pinTwin(model, sides, p) {
  const ln = turnLine(model, sides);
  if (Math.abs(p[ln.axis] - ln.at) < 0.01) return null;
  const q = p.slice(); q[ln.axis] = 2 * ln.at - p[ln.axis];
  return q;
}
/** Why a pin cannot go there (a lang message), or null: outside the stock, or inside the part's outline grown by the pin and the largest tool radius. */
export function pinProblem(model, sides, p, toolR = 0, pinD = 6) {
  const a = model.stock0.min, b = model.stock0.max, r = pinD / 2;
  if (!(p[0] - r >= a[0] - 1e-9 && p[0] + r <= b[0] + 1e-9 && p[1] - r >= a[1] - 1e-9 && p[1] + r <= b[1] + 1e-9)) return t('mfg.sides.pin_outside');
  const g = r + toolR;
  for (let i = 0; i < 16; i++) {
    const an = i * Math.PI / 8;
    for (const k of [g, g / 2]) if (model.heightAt(p[0] + k * Math.cos(an), p[1] + k * Math.sin(an)) > -Infinity) return t('mfg.sides.pin_on_part');
  }
  return model.heightAt(p[0], p[1]) > -Infinity ? t('mfg.sides.pin_on_part') : null;
}
/** Pins in the side A frame with the mirror test: every pin off the line has its twin listed (the app keeps pairs together). */
export function pinsMissingTwin(model, sides) {
  const pins = sides.pins || [];
  return pins.filter((p) => { const q = pinTwin(model, sides, p); return q && !pins.some((o) => Math.abs(o[0] - q[0]) < 0.01 && Math.abs(o[1] - q[1]) < 0.01); });
}

export function readSetup(j) {
  if (!j || typeof j !== 'object') throw new Error(t('mfg.study.no_setup'));
  const d = newSetup();
  const st = j.stock || {};
  const s = {
    axis: AXES[j.axis] ? j.axis : (() => { throw new Error(t('mfg.study.axis')); })(),
    origin: ORIGINS[j.origin] ? j.origin : (() => { throw new Error(t('mfg.study.origin')); })(),
    stock: {
      kind: st.kind === 'cylinder' ? 'cylinder' : 'box', mode: st.mode === 'fixed' ? 'fixed' : 'offset',
      side: numIn(st.side ?? d.stock.side, 0, 1000, t('mfg.study.w.side')), top: numIn(st.top ?? d.stock.top, 0, 1000, t('mfg.study.w.top')),
      bottom: numIn(st.bottom ?? d.stock.bottom, 0, 1000, t('mfg.study.w.bottom')),
      size: Array.isArray(st.size) && st.size.length === 3 ? st.size.map((v, i) => numIn(v, 0.1, 5000, t('mfg.study.w.size', { axis: 'xyz'[i] }))) : d.stock.size.slice(),
      r: numIn(st.r ?? d.stock.r, 0.1, 2500, t('mfg.study.w.radius')),
      margin: numIn(st.margin ?? d.stock.margin, 0, 1000, t('mfg.sk.margin')),
      thickness: numIn(st.thickness ?? d.stock.thickness, 0.01, 1000, t('mfg.sk.thickness')),
    },
    material: MATERIALS[j.material] ? j.material : 'aluminum',
    machine: {
      post: POSTS[j.machine?.post] || /^custom:[A-Za-z0-9_-]{1,40}$/.test(j.machine?.post) ? j.machine.post : 'grbl',
      preset: machineById(j.machine?.preset) ? j.machine.preset : '',   // 0.14 MW.428: the ready machine entry chosen (none on older parts)
      maxRpm: numIn(j.machine?.maxRpm ?? 24000, 100, 200000, t('mfg.study.w.max_rpm')),
      rapid: numIn(j.machine?.rapid ?? 5000, 10, 200000, t('mfg.study.w.rapid')),
      toolChange: numIn(j.machine?.toolChange ?? 15, 0, 3600, t('mfg.study.w.tool_change')),
      kin: KINEMATICS.includes(j.machine?.kin) ? j.machine.kin : 'none',
      rotaryIn: j.machine?.rotaryIn === 'head' ? 'head' : 'table',
      tcp: !!j.machine?.tcp,
      pivot: Array.isArray(j.machine?.pivot) && j.machine.pivot.length === 3 ? j.machine.pivot.map((v, i) => numIn(v, -1e5, 1e5, t('mfg.study.w.pivot', { axis: 'xyz'[i] }))) : [0, 0, 0],
      tiltMax: numIn(j.machine?.tiltMax ?? 110, 0, 180, t('mfg.study.w.tilt_max')),
      // 0.16 MW.1757: acceleration (mm/s²) and corner tolerance (mm) for the cycle time, written only when given
      ...(j.machine?.accel !== undefined && j.machine?.accel !== null ? { accel: numIn(j.machine.accel, 1, 100000, t('mfg.mach.accel')) } : {}),
      ...(j.machine?.cornerTol !== undefined && j.machine?.cornerTol !== null ? { cornerTol: numIn(j.machine.cornerTol, 0.001, 10, t('mfg.mach.corner_tol')) } : {}),
      ...(j.machine?.def ? { def: readMachineDef(j.machine.def) } : {}),   // 0.14 MW.372: older parts have none ("No machine")
      ...(j.machine?.def && Array.isArray(j.machine?.at) && j.machine.at.length === 3 ? { at: j.machine.at.map((v, i) => (v === null ? null : numIn(v, -1e5, 1e5, t('mfg.mach.at_axis', { axis: 'XYZ'[i] })))) } : {}),
    },
    program: numIn(j.program ?? 1001, 1, 9999, t('mfg.study.w.program')),
    coolant: ['flood', 'mist', 'off'].includes(j.coolant) ? j.coolant : 'flood',
  };
  if (!Number.isInteger(s.program)) throw new Error(t('mfg.study.program_whole'));
  if (typeof j.note === 'string') { const n = j.note.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, 400); if (n.trim()) s.note = n; }   // 0.16 MW.902: notes for the operator, written only when typed
  if (j.holdPost === false) s.holdPost = false;   // 0.16 MW.901: written only when the hold is switched off
  if (j.sides !== undefined && j.sides !== null) s.sides = readTwoSides(j.sides);   // 0.14 MW.476: written only when used
  if (j.materialOwn !== undefined && j.materialOwn !== null) { const mo = readMaterial(j.materialOwn); if (mo) { s.materialOwn = mo; s.material = mo.base; } }   // 0.16 MW.1038: the person's own cutting material, written only when used; the ready key stays its base
  if (j.pattern !== undefined && j.pattern !== null) s.pattern = cleanPattern(j.pattern);   // 0.15 MW.727: written only when used
  if (j.fixtures !== undefined && j.fixtures !== null) { const f = readFixtures(j.fixtures); if (f.length) s.fixtures = f; }   // 0.16 MW.993: written only when used
  if (j.clampClear === true) { s.clampClear = true; s.clampMargin = numIn(j.clampMargin ?? CLAMP_MARGIN, 0, 500, t('mfg.fix.clamp_margin')); }   // 0.16 MW.1753: rapids kept above the fixtures, written only when used
  return s;
}

/** 0.16 MW.1804: how 3D roughing clears, and the numbers of Even load [name, least, most]: width × D, the two steps in mm. */
export const ROUGH_CLEARINGS = ['rows', 'even'];
export const ROUGH_EVEN_NUMBERS = [['evenWidth', 0.02, 0.5], ['deepStep', 0.05, 200], ['fineStep', 0.05, 100]];

export function readParams(type, p) {
  const s = OP_PARAMS[type], out = {};
  p = p && typeof p === 'object' ? p : {};
  for (const [k, spec] of Object.entries(s)) {
    const v = p[k];
    if (typeof spec === 'boolean') { out[k] = v === undefined ? spec : !!v; continue; }
    if (spec.length === 1) { out[k] = v === null || v === undefined ? null : numIn(v, -10000, 10000, k); continue; }
    if (typeof spec[0] === 'string') { out[k] = v === undefined ? spec[0] : spec.includes(v) ? v : (() => { throw new Error(t('mfg.study.choice', { name: k, list: spec.join(', ') })); })(); continue; }
    out[k] = v === undefined ? spec[2] : numIn(v, spec[0], spec[1], k);
  }
  for (const k of ['tabs']) if (k in out && !Number.isInteger(out[k])) throw new Error(t('mfg.study.tabs_whole'));
  if (type === 'contour') {   // 0.14 MW.472: kept only when used, so an older job reads and writes as it did
    if (p.tabAt !== undefined) { const a = cleanTabAt(p.tabAt); if (!a) throw new Error(t('mfg.study.range', { what: 'tabAt' })); if (a.length) out.tabAt = a; }
    for (const [k, hi] of [['finish', 20], ['finishFeed', 100000]]) if (p[k] !== undefined) { const v = numIn(p[k], 0, hi, k); if (v > 0) out[k] = v; }
    // 0.15 MW.742: a lead kind for each end, the length of a line lead, a picked start point per path [path, share]
    for (const k of ['leadIn', 'leadOut']) {
      if (p[k] === undefined) continue;
      if (!LEAD_KINDS.includes(p[k])) throw new Error(t('mfg.study.choice', { name: k, list: LEAD_KINDS.join(', ') }));
      out[k] = p[k];
    }
    for (const k of ['leadInLen', 'leadOutLen']) if (p[k] !== undefined) out[k] = numIn(p[k], 0.1, 500, k);
    if (p.startAt !== undefined) {
      const a = cleanTabAt(p.startAt);
      if (!a || new Set(a.map((e) => e[0])).size !== a.length) throw new Error(t('mfg.study.range', { what: 'startAt' }));
      if (a.length) out.startAt = a;
    }
  }
  if (type === 'bore') for (const k of ['diaMin', 'diaMax']) if (p[k] !== undefined) { const v = numIn(p[k], 0, 2000, k); if (v > 0) out[k] = v; }   // 0.16 MW.1752
  if (type === 'threadmill' && !Number.isInteger(out.passes)) throw new Error(t('mfg.thread.passes_whole'));
  // 0.16 MW.1753: the shape of a holding tab and how Adaptive goes down, written only when they are not the usual ones
  for (const [k, on, list] of [['tabShape', type === 'contour' || type === 'pocket', TAB_SHAPES], ['entry', type === 'adaptive', ADAPTIVE_ENTRIES]]) {
    if (!on || p[k] === undefined || p[k] === list[0]) continue;
    if (!list.includes(p[k])) throw new Error(t('mfg.study.choice', { name: k, list: list.join(', ') }));
    out[k] = p[k];
  }
  if (type === 'rough3d' && p.clearing !== undefined && p.clearing !== 'rows') {   // 0.16 MW.1804: written only when used
    if (p.clearing !== 'even') throw new Error(t('mfg.study.choice', { name: 'clearing', list: ROUGH_CLEARINGS.join(', ') }));
    out.clearing = 'even';
    for (const [k, lo, hi] of ROUGH_EVEN_NUMBERS) if (p[k] !== undefined && p[k] !== null) out[k] = numIn(p[k], lo, hi, k);
  }
  if (type === 'face' && p.oneWay) out.oneWay = true;   // 0.16 MW.1013: written only when used
  if (type === 'drill') {   // 0.15 MW.742: written only when used
    if (p.order !== undefined && p.order !== 'near') {   // 0.16 MW.1013
      if (!HOLE_ORDERS.includes(p.order)) throw new Error(t('mfg.study.choice', { name: 'order', list: HOLE_ORDERS.join(', ') }));
      out.order = p.order;
    }
    if (p.chamferDia !== undefined) { const v = numIn(p.chamferDia, 0, 250, 'chamferDia'); if (v > 0) out.chamferDia = v; }
    for (const [k, hi] of [['dwell', 600], ['peckReduce', 100], ['diaMin', 250], ['diaMax', 250]]) if (p[k] !== undefined) { const v = numIn(p[k], 0, hi, k); if (v > 0) out[k] = v; }
    if (p.peckMin !== undefined) out.peckMin = numIn(p.peckMin, 0.05, 100, 'peckMin');
    // MW.1751: a tap's pitch and thread depth (mm; no depth = the hole's), and a boring bar that leaves at rapid with the spindle stopped
    for (const [k, hi] of [['pitch', 10], ['tapDepth', 1000]]) if (p[k] !== undefined) { const v = numIn(p[k], 0, hi, k); if (v > 0) out[k] = v; }
    if (p.boreOut !== undefined && p.boreOut !== 'feed') {
      if (p.boreOut !== 'stop') throw new Error(t('mfg.study.choice', { name: 'boreOut', list: 'feed, stop' }));
      out.boreOut = 'stop';
    }
  }
  return out;
}

/**
 * 0.15 MW.727: why this study cannot be cut at more places → 'cylinder' | 'sides' | 'rotary' | 'turn' | 'tilted', or null.
 * Those are worked out in coordinates a shift in the work plane does not fit.
 */
export function patternRefusal(study) {
  const s = study.setup, ops = study.ops.filter((o) => !o.suppressed);
  if (ops.some((o) => OP_GROUPS[o.type] === 'turn')) return 'turn';
  if (s.stock.kind === 'cylinder') return 'cylinder';
  if (s.sides) return 'sides';
  if ((s.machine.kin || 'none') !== 'none' || ops.some((o) => OP_GROUPS[o.type] === 'multi')) return 'rotary';
  if (ops.some((o) => isTilted(o.orient))) return 'tilted';
  return null;
}
/** The setup the program is made with: without its pattern where the study does not allow one. */
export function effectiveSetup(study) {
  if (!study.setup.pattern || !patternRefusal(study)) return study.setup;
  const { pattern, ...rest } = study.setup;
  return rest;
}

/** A study from untrusted data (part files): every field range-checked; refuses newer versions. */
export function readStudy(j) {
  if (!j || typeof j !== 'object') throw new Error(t('mfg.study.not_object'));
  if (j.version !== STUDY_VERSION) throw new Error(j.version > STUDY_VERSION ? t('mfg.study.newer') : t('mfg.study.version'));
  if (!Array.isArray(j.tools) || j.tools.length > 200) throw new Error(t('mfg.study.tool_list'));
  if (!Array.isArray(j.ops) || j.ops.length > 500) throw new Error(t('mfg.study.op_list'));
  const tools = j.tools.map(readTool);
  const ids = new Set();
  for (const tl of tools) { if (ids.has(tl.id)) throw new Error(t('mfg.study.tool_id')); ids.add(tl.id); }
  const opIds = new Set();
  const ops = j.ops.map((o) => {
    if (!o || typeof o !== 'object' || !OP_PARAMS[o.type]) throw new Error(t('mfg.study.op_type'));
    if (typeof o.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(o.id) || opIds.has(o.id)) throw new Error(t('mfg.study.op_id'));
    opIds.add(o.id);
    if (o.type === 'manual') return { id: o.id, type: 'manual', name: clean(o.name) || OP_TYPES.manual, tool: null, suppressed: !!o.suppressed, geo: { faces: [], edges: [] }, params: {}, orient: null, ...(o.side === 'b' ? { side: 'b' } : {}), lines: cleanManualLines(o.lines) };
    if (o.tool !== null && !ids.has(o.tool)) throw new Error(t('mfg.study.op_tool'));
    const geo = o.geo || {};
    if ((geo.faces && !Array.isArray(geo.faces)) || (geo.edges && !Array.isArray(geo.edges)) || (geo.faces || []).length > 500 || (geo.edges || []).length > 2000) throw new Error(t('mfg.study.geo_list'));
    const flat = o.type === 'pocket' || o.type === 'contour';   // 0.14 MW.275: the two that cut a drawing and take a detail bit
    const restOf = flat && typeof o.restOf === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(o.restOf) ? o.restOf : null;
    return {
      id: o.id, type: o.type, name: clean(o.name) || OP_TYPES[o.type], tool: o.tool ?? null, suppressed: !!o.suppressed,
      geo: { faces: (geo.faces || []).map(readFaceRef), edges: (geo.edges || []).map(readEdgeRef), ...(flat && geo.sketch ? { sketch: readSketchGeo(geo.sketch) } : {}), ...(o.type === 'contour' && Array.isArray(geo.sides) && geo.sides.length ? { sides: readSides(geo.sides) } : {}), ...(o.type === 'blend' && geo.lines !== undefined && !(Array.isArray(geo.lines) && !geo.lines.length) ? { lines: readBlendLines(geo.lines) } : {}) },
      params: readParams(o.type, o.params), orient: canTilt(o.type) ? readOrient(o.orient) : null,
      ...(restOf ? { restOf } : {}),
      ...(o.side === 'b' ? { side: 'b' } : {}),
    };
  });
  const posts = readPosts(j.posts);
  const setup = readSetup(j.setup);
  if (setup.machine.post.startsWith('custom:') && !posts.some((p) => 'custom:' + p.id === setup.machine.post)) throw new Error(t('mfg.study.post_missing'));
  return { version: STUDY_VERSION, setup, tools, ops, posts };
}

// ---------------------------------------------------------------- the part in machine coordinates

/**
 * The part (an exact regen: faces, edges, mesh, stats) seen from the machine: work-frame coordinates,
 * the stock, height queries, face loops and holes. → model
 */
export function machineModel(regen, setup, orient = null, side = 'a') {
  // 0.14 MW.275: no solid but drawings with closed shapes: a flat sheet, its top the drawing's plane, X and Y the drawing's own
  const sheet = regen && !regen.mesh && !isTilted(orient) ? sheetOf(regen.sketches) : null;
  if (!sheet && (!regen || !regen.mesh || !regen.stats)) throw new Error(t('mfg.no_solid'));
  if (sheet) regen = { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0), triFace: [] }, stats: {}, faces: [], edges: [] };
  const ax = sheet ? sheet.axes : AXES[setup.axis] || AXES['+y'];
  const rot = (p) => [d3(p, ax.x), d3(p, ax.y), d3(p, ax.z)];
  // 0.11 CAM.3: a tilted tool direction. Q's columns are the tilted frame's axes in the setup's frame; both share the work origin.
  const tilted = isTilted(orient);
  const Q = orientMatrix(tilted ? orient : null);
  const rotD0 = tilted ? (p) => mulTV(Q, rot(p)) : rot;
  const rotD = (p) => flN(rotD0(p));
  // exact model box (axis-aligned turns keep it exact)
  const wb = regen.stats.bbox;
  const corners = [];
  if (!sheet) for (const x of [wb.min[0], wb.max[0]]) for (const y of [wb.min[1], wb.max[1]]) for (const z of [wb.min[2], wb.max[2]]) corners.push(rot([x, y, z]));
  const thick = sheet ? setup.stock.thickness ?? 6 : 0;
  const bmin = sheet ? [sheet.min[0], sheet.min[1], sheet.max[2] - thick] : [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k])));
  const bmax = sheet ? sheet.max.slice() : [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k])));
  const st = sheet ? { kind: 'box', mode: 'offset', side: setup.stock.margin ?? 10, top: 0, bottom: 0 } : setup.stock;
  // 0.15 MW.727: the part at more places. The stock box grows to cover every place, switched off ones too (so switching one off
  // moves nothing); a typed (fixed) stock keeps its size and is centred on the places. Toolpaths are still worked out on one place's stock.
  const places = setup.pattern && st.kind !== 'cylinder' && !setup.sides && (setup.machine?.kin || 'none') === 'none' && !isTilted(orient) ? placesOf(setup.pattern) : null;
  const span = places ? [0, 1].map((k) => { const v = places.map((p) => (k ? p.y : p.x)); return [Math.min(...v), Math.max(...v)]; }) : null;
  let smin, smax;
  if (st.mode === 'fixed') {
    const cx = (bmin[0] + bmax[0]) / 2 + (span ? (span[0][0] + span[0][1]) / 2 : 0), cy = (bmin[1] + bmax[1]) / 2 + (span ? (span[1][0] + span[1][1]) / 2 : 0), top = bmax[2] + st.top;
    smin = [cx - st.size[0] / 2, cy - st.size[1] / 2, top - st.size[2]]; smax = [cx + st.size[0] / 2, cy + st.size[1] / 2, top];
  } else {
    smin = [bmin[0] - st.side, bmin[1] - st.side, bmin[2] - st.bottom]; smax = [bmax[0] + st.side, bmax[1] + st.side, bmax[2] + st.top];
  }
  let cyl = null;
  if (st.kind === 'cylinder') {
    const c = [(bmin[0] + bmax[0]) / 2, (bmin[1] + bmax[1]) / 2];
    const r = st.mode === 'fixed' ? st.r : Math.hypot(bmax[0] - bmin[0], bmax[1] - bmin[1]) / 2 + st.side;
    cyl = { c, r };
    smin = [c[0] - r, c[1] - r, smin[2]]; smax = [c[0] + r, c[1] + r, smax[2]];
  }
  let one = null;
  if (places) {
    // one place's piece of stock: the part and its margins
    const m = setup.stock.mode === 'fixed' && !sheet ? [setup.stock.side, setup.stock.side] : [st.side, st.side];
    one = { min: [bmin[0] - m[0], bmin[1] - m[1], smin[2]], max: [bmax[0] + m[0], bmax[1] + m[1], smax[2]] };
    if (st.mode !== 'fixed') { smin = [smin[0] + span[0][0], smin[1] + span[1][0], smin[2]]; smax = [smax[0] + span[0][1], smax[1] + span[1][1], smax[2]]; }
  }
  const sc = [(smin[0] + smax[0]) / 2, (smin[1] + smax[1]) / 2];
  const bc = [(bmin[0] + bmax[0]) / 2, (bmin[1] + bmax[1]) / 2];
  const O0 = {
    'stock-top-min': [smin[0], smin[1], smax[2]], 'stock-top-centre': [sc[0], sc[1], smax[2]],
    'stock-bottom-min': [smin[0], smin[1], smin[2]], 'stock-bottom-centre': [sc[0], sc[1], smin[2]],
    'model-top-centre': [bc[0], bc[1], bmax[2]], 'model-origin': [0, 0, 0],
  }[setup.origin] || [smin[0], smin[1], smax[2]];
  const sh = (p) => [p[0] - O0[0], p[1] - O0[1], p[2] - O0[2]];
  // 0.14 MW.476 side B: the stock turned 180 degrees about the turning line (through the middle of the stock, along X or Y of the
  // work frame). The work origin stays at the same corner of the machine table, so the stock box is the same and the part is turned.
  const turn = side === 'b' && setup.sides && !tilted && !sheet ? { about: setup.sides.about } : null;
  let fl = (p) => p, flN = (p) => p;
  const toM0 = tilted ? (p) => mulTV(Q, sh(rot(p))) : (p) => sh(rot(p));
  const toM = (p) => fl(toM0(p));
  const toWorld = (m1) => {
    const m0 = fl(m1);
    const m = tilted ? mulMV(Q, m0) : m0;
    const q = [m[0] + O0[0], m[1] + O0[1], m[2] + O0[2]];
    return [0, 1, 2].map((k) => ax.x[k] * q[0] + ax.y[k] * q[1] + ax.z[k] * q[2]);
  };
  // the setup's own stock and model box (work frame); a tilted frame sees the box that holds the turned stock
  const stock0 = { kind: cyl ? 'cylinder' : 'box', min: sh(one ? one.min : smin), max: sh(one ? one.max : smax), c: cyl ? [cyl.c[0] - O0[0], cyl.c[1] - O0[1]] : null, r: cyl ? cyl.r : null };
  const plate = places ? { kind: 'box', min: sh(smin), max: sh(smax), c: null, r: null } : null;
  let stock = stock0;
  let box = { min: sh(bmin), max: sh(bmax) };
  if (turn) {
    const ym = (stock0.min[1] + stock0.max[1]) / 2, zm = (stock0.min[2] + stock0.max[2]) / 2, xm = (stock0.min[0] + stock0.max[0]) / 2;
    if (turn.about === 'x') { fl = (p) => [p[0], 2 * ym - p[1], 2 * zm - p[2]]; flN = (n) => [n[0], -n[1], -n[2]]; }
    else { fl = (p) => [2 * xm - p[0], p[1], 2 * zm - p[2]]; flN = (n) => [-n[0], n[1], -n[2]]; }
    const a = fl(box.min), b = fl(box.max);
    box = { min: [0, 1, 2].map((k) => Math.min(a[k], b[k])), max: [0, 1, 2].map((k) => Math.max(a[k], b[k])) };
  }

  // mesh
  const P = regen.mesh.positions, I = regen.mesh.indices;
  const nv = P.length / 3;
  const pos = new Float64Array(P.length);
  for (let i = 0; i < nv; i++) { const q = toM([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); pos[i * 3] = q[0]; pos[i * 3 + 1] = q[1]; pos[i * 3 + 2] = q[2]; }
  if (tilted) {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { if (pos[i + k] < mn[k]) mn[k] = pos[i + k]; if (pos[i + k] > mx[k]) mx[k] = pos[i + k]; }
    box = { min: mn, max: mx };
    const sn = [Infinity, Infinity, Infinity], sx = [-Infinity, -Infinity, -Infinity];
    for (const x of [stock0.min[0], stock0.max[0]]) for (const y of [stock0.min[1], stock0.max[1]]) for (const z of [stock0.min[2], stock0.max[2]]) {
      const q = mulTV(Q, [x, y, z]);
      for (let k = 0; k < 3; k++) { sn[k] = Math.min(sn[k], q[k]); sx[k] = Math.max(sx[k], q[k]); }
    }
    stock = { kind: 'box', min: sn, max: sx, c: null, r: null };
  }
  const mesh = { positions: pos, indices: I, triFace: regen.mesh.triFace };
  const faces = (regen.faces || []).map((f) => {
    const g = { ...f, at: toM(f.at) };
    if (f.n) { g.n = rotD(f.n); g.o = toM(f.o); }
    if (f.axis) g.axis = { o: toM(f.axis.o), d: rotD(f.axis.d) };
    return g;
  });
  const edges = (regen.edges || []).map((e) => ({ ...e, a: toM(e.a), b: toM(e.b), at: toM(e.at) }));
  const size = Math.max(1, ...box.max.map((v, k) => v - box.min[k]));
  const tol = 1e-4 + 2e-6 * size;   // float32 mesh vertices vs exact edges

  // triangle bins for height queries (XY)
  const nt = I.length / 3;
  const binN = Math.max(4, Math.min(256, Math.round(Math.sqrt(nt / 2))));
  const bx0 = box.min[0] - 1e-6, by0 = box.min[1] - 1e-6;
  const bw = (box.max[0] - box.min[0] + 2e-6) / binN, bh = (box.max[1] - box.min[1] + 2e-6) / binN;
  const bins = Array.from({ length: binN * binN }, () => []);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const xs = [pos[a * 3], pos[b * 3], pos[c * 3]], ys = [pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]];
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - bx0) / bw)), i1 = Math.min(binN - 1, Math.floor((Math.max(...xs) - bx0) / bw));
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - by0) / bh)), j1 = Math.min(binN - 1, Math.floor((Math.max(...ys) - by0) / bh));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[j * binN + i].push(t);
  }
  /** z values where the vertical line at (x, y) meets the mesh (triangles seen edge-on are skipped). */
  function hits(x, y) {
    const i = Math.floor((x - bx0) / bw), j = Math.floor((y - by0) / bh);
    if (i < 0 || j < 0 || i >= binN || j >= binN) return [];
    const out = [];
    for (const t of bins[j * binN + i]) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const x1 = pos[a], y1 = pos[a + 1], x2 = pos[b], y2 = pos[b + 1], x3 = pos[c], y3 = pos[c + 1];
      const den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (Math.abs(den) < 1e-14) continue;
      const l1 = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / den;
      const l2 = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / den;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-12 || l2 < -1e-12 || l3 < -1e-12) continue;
      out.push({ z: l1 * pos[a + 2] + l2 * pos[b + 2] + l3 * pos[c + 2], up: den > 0 });
    }
    return out;
  }
  /** Top of the part at (x, y) (−Infinity where there is none). */
  function heightAt(x, y) { let m = -Infinity; for (const h of hits(x, y)) if (h.z > m) m = h.z; return m; }
  /** Triangles whose bins touch the window [x0, x1] × [y0, y1] (each once) — the 3D finishing's edge and vertex contacts. */
  function trianglesIn(x0, y0, x1, y1) {
    const i0 = Math.max(0, Math.floor((x0 - bx0) / bw)), i1 = Math.min(binN - 1, Math.floor((x1 - bx0) / bw));
    const j0 = Math.max(0, Math.floor((y0 - by0) / bh)), j1 = Math.min(binN - 1, Math.floor((y1 - by0) / bh));
    const seen = new Set();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const t of bins[j * binN + i]) seen.add(t);
    return [...seen];
  }
  /** The highest triangle at (x, y) as z(X, Y) = z + gx·(X − x) + gy·(Y − y): {z, gx, gy}, null where there is none (3D finishing). */
  function topPlane(x, y) {
    const i = Math.floor((x - bx0) / bw), j = Math.floor((y - by0) / bh);
    if (i < 0 || j < 0 || i >= binN || j >= binN) return null;
    let best = null;
    for (const t of bins[j * binN + i]) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const x1 = pos[a], y1 = pos[a + 1], x2 = pos[b], y2 = pos[b + 1], x3 = pos[c], y3 = pos[c + 1];
      const den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (Math.abs(den) < 1e-14) continue;
      const l1 = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / den;
      const l2 = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / den;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-12 || l2 < -1e-12 || l3 < -1e-12) continue;
      const z = l1 * pos[a + 2] + l2 * pos[b + 2] + l3 * pos[c + 2];
      if (best && z <= best.z) continue;
      const d2 = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
      const z1 = pos[a + 2], z2 = pos[b + 2], z3 = pos[c + 2];
      best = { z, gx: ((z2 - z1) * (y3 - y1) - (z3 - z1) * (y2 - y1)) / d2, gy: ((z3 - z1) * (x2 - x1) - (z2 - z1) * (x3 - x1)) / d2 };
    }
    return best;
  }
  /** Does a hole that ends just above z stop at (x, y)? (ray down, nudged off mesh vertices) Yes when z is inside material (the first
   *  surface below faces down), or when a floor lies within `reach` below (the cone a drill point leaves). 0.15 MW.742: a blind hole
   *  read as through before, and was drilled past its floor. */
  function materialBelow(x, y, z, reach = 0) {
    const hs = hits(x + 1.37e-7, y + 0.91e-7).filter((h) => h.z < z).sort((a, b) => b.z - a.z);
    if (!hs.length) return false;
    return !hs[0].up || z - hs[0].z <= reach;
  }

  // exact vertices and circles from the edge table, for snapping mesh loops
  const ends = [];
  for (const e of edges) { ends.push(e.a); if (O.dist(e.a, e.b) > tol || Math.abs(e.a[2] - e.b[2]) > tol) ends.push(e.b); }
  const circles = [];
  for (const e of edges) {
    if (e.type !== 'circle' || Math.abs(e.a[2] - e.b[2]) > tol || Math.abs(e.a[2] - e.at[2]) > tol) continue;
    let c, r;
    if (Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) < tol) { c = [(e.a[0] + e.at[0]) / 2, (e.a[1] + e.at[1]) / 2]; r = Math.hypot(e.a[0] - e.at[0], e.a[1] - e.at[1]) / 2; }
    else { const cc = circum(e.a, e.at, e.b); if (!cc) continue; c = cc.c; r = cc.r; }
    circles.push({ c, r, z: e.a[2], a: e.a, b: e.b, at: e.at });
  }

  /** Is face i a plane facing +Z (a floor or top the tool can reach)? */
  const isFloor = (f) => f.type === 'plane' && f.n && f.n[2] > 1 - 1e-9;
  /** Loops of planar face i in the work XY plane, curves exact (lines, arcs from the edge table). → {z, loops} */
  function faceLoops(i) {
    const f = faces[i];
    if (!f || f.type !== 'plane' || Math.abs(Math.abs(f.n[2]) - 1) > 1e-9) throw new Error(t('mfg.pick.flat_square'));
    const z = f.o[2];
    const tris = [];
    for (let t = 0; t < nt; t++) if (mesh.triFace[t] === i) tris.push(t);
    const raw = boundaryLoops(mesh, tris);
    const zEnds = ends.filter((p) => Math.abs(p[2] - z) < tol);
    const zCirc = circles.filter((c) => Math.abs(c.z - z) < tol);
    const loops = raw.map((vl) => snapLoop(vl.map((v) => [pos[v * 3], pos[v * 3 + 1]]), zEnds, zCirc, tol));
    return { z, loops: O.orientRegion(loops.filter((l) => l.length)) };
  }
  /** A cylinder face along the tool axis → {c, r, top, bottom, hole (material outside), full, through} or null. */
  function cylinderInfo(i) {
    const f = faces[i];
    if (!f || f.type !== 'cylinder' || Math.abs(Math.abs(f.axis.d[2]) - 1) > 1e-9) return null;
    let zmin = Infinity, zmax = -Infinity, hole = 0, ang = new Set();
    const c = [f.axis.o[0], f.axis.o[1]];
    for (let t = 0; t < nt; t++) {
      if (mesh.triFace[t] !== i) continue;
      const vs = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]].map((v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
      for (const p of vs) { zmin = Math.min(zmin, p[2]); zmax = Math.max(zmax, p[2]); ang.add(Math.floor(((Math.atan2(p[1] - c[1], p[0] - c[0]) + Math.PI) / O.TAU) * 36) % 36); }
      const u = [vs[1][0] - vs[0][0], vs[1][1] - vs[0][1], vs[1][2] - vs[0][2]], w = [vs[2][0] - vs[0][0], vs[2][1] - vs[0][1], vs[2][2] - vs[0][2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const m = [(vs[0][0] + vs[1][0] + vs[2][0]) / 3 - c[0], (vs[0][1] + vs[1][1] + vs[2][1]) / 3 - c[1]];
      hole += n[0] * m[0] + n[1] * m[1] < 0 ? 1 : -1;
    }
    const snapZ = (z) => { let best = z, bd = tol; for (const p of ends) { const d = Math.abs(p[2] - z); if (d < bd) { bd = d; best = p[2]; } } return best; };
    const top = snapZ(zmax), bottom = snapZ(zmin);
    const isHole = hole > 0;
    return { c, r: f.r, top, bottom, hole: isHole, full: ang.size >= 34, through: isHole ? !materialBelow(c[0], c[1], bottom - 1e-3, f.r) : false };
  }
  /** Every full hole along the tool axis → [{face, c, r, d, top, bottom, through}] */
  function holes() {
    const out = [];
    faces.forEach((f, i) => { const h = cylinderInfo(i); if (h && h.hole && h.full) out.push({ face: i, ...h, d: 2 * h.r }); });
    return out;
  }
  /** The picked edges as prims in one plane square to the axis → {z, prims}. */
  function edgePrims(list) {
    const es = list.map((k) => edges[k]);
    if (!es.length) throw new Error(t('mfg.pick.edges_first'));
    const z = es[0].a[2];
    for (const e of es) if (Math.abs(e.a[2] - z) > tol || Math.abs(e.b[2] - z) > tol || Math.abs(e.at[2] - z) > tol) throw new Error(t('mfg.edges.one_plane'));
    const prims = es.map((e) => {
      if (e.type === 'line') return O.line([e.a[0], e.a[1]], [e.b[0], e.b[1]]);
      if (e.type === 'circle') {
        if (Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) < tol) { const c = [(e.a[0] + e.at[0]) / 2, (e.a[1] + e.at[1]) / 2]; return O.circle(c, Math.hypot(e.a[0] - e.at[0], e.a[1] - e.at[1]) / 2, true, Math.atan2(e.a[1] - c[1], e.a[0] - c[0])); }
        const cc = circum(e.a, e.at, e.b);
        return arcThrough(cc.c, cc.r, e.a, e.at, e.b);
      }
      throw new Error(t('mfg.edges.free_form'));
    });
    return { z, prims };
  }
  /**
   * The picked edges (indices) in one plane square to the axis → {z, loop} (a closed chain).
   * With open = true (0.14 MW.308) edges that form one line without branches give {z, open: true, chain} instead.
   */
  function edgeLoop(list, open = false) {
    const { z, prims } = edgePrims(list);
    const loop = chainOpen(prims, tol);
    if (loop) return { z, loop };
    if (!open) throw new Error(t('mfg.edges.not_closed'));
    const chain = chainLine(prims, tol);
    if (!chain) throw new Error(t('mfg.edges.branched'));
    return { z, open: true, chain };
  }

  return {
    ...(places ? { places, plate, order: setup.pattern.order } : {}),
    axis: setup.axis, side: turn ? 'b' : 'a', frame: ax, sheet: !!sheet, origin: O0, toM, toWorld, stock, stock0, orient: tilted ? orient : null, Q, box, top: box.max[2], bottom: box.min[2], faces, edges, mesh, tol,
    heightAt, topPlane, trianglesIn, materialBelow, faceLoops, cylinderInfo, holes, edgeLoop, isFloor,
    faceIndex: (ref) => findFace(regen.faces, ref),   // world-space refs (FaceRef/EdgeRef) → index, −1 when gone
    edgeIndex: (ref) => findEdge(regen.edges, ref),
    edgePath: (k) => edgePath(regen.edges[k])?.map(toM) || null,   // an edge's own shape, seen from the machine
  };
}

function circum(a, b, c) {
  const ax = a[0], ay = a[1], bx = b[0], by = b[1], cx = c[0], cy = c[1];
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-14) return null;
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d, uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  return { c: [ux, uy], r: Math.hypot(ax - ux, ay - uy) };
}
const ang = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]);
const mod = (a, m) => ((a % m) + m) % m;
/** Arc about c from s to e passing through m (all 2D). */
function arcThrough(c, r, s, m, e) {
  const a0 = ang(c, s), am = ang(c, m), a1 = ang(c, e);
  const ccw = mod(am - a0, O.TAU) < mod(a1 - a0, O.TAU) || O.dist(s, e) < 1e-12;
  let sw = ccw ? mod(a1 - a0, O.TAU) : -mod(a0 - a1, O.TAU);
  if (Math.abs(sw) < 1e-12) sw = ccw ? O.TAU : -O.TAU;
  return O.arc(c, r, a0, sw, [s[0], s[1]], [e[0], e[1]]);
}

/** Turn a mesh boundary loop (2D points) into exact prims: corners snapped to edge ends, arcs onto edge circles. */
function snapLoop(pts, zEnds, zCirc, tol) {
  const n = pts.length;
  const corner = pts.map((p) => { let best = null, bd = tol; for (const q of zEnds) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = [q[0], q[1]]; } } return best; });
  const ci = [];
  for (let i = 0; i < n; i++) if (corner[i]) ci.push(i);
  const onC = (p, c) => Math.abs(Math.hypot(p[0] - c.c[0], p[1] - c.c[1]) - c.r) < tol;
  if (!ci.length) {
    // no exact vertex (should not happen with OCCT edges): keep the polyline
    return pts.map((p, i) => O.line(p, pts[(i + 1) % n]));
  }
  const out = [];
  for (let k = 0; k < ci.length; k++) {
    const i = ci[k], j = ci[(k + 1) % ci.length];
    const span = j > i ? j - i : j + n - i;
    const mids = [];
    for (let s = 1; s < span; s++) mids.push(pts[(i + s) % n]);
    const s = corner[i], e = corner[j];
    let cand = null;
    if (mids.length) cand = zCirc.find((c) => onC(s, c) && onC(e, c) && mids.every((p) => onC(p, c)));
    else cand = zCirc.find((c) => O.dist(s, e) > tol && ((O.dist(c.a, s) < tol && O.dist(c.b, e) < tol) || (O.dist(c.a, e) < tol && O.dist(c.b, s) < tol)) && Math.abs(crossDist(c.at, s, e)) > tol);
    if (cand) {
      const m = mids.length ? mids[Math.floor(mids.length / 2)] : [cand.at[0], cand.at[1]];
      out.push(arcThrough(cand.c, cand.r, s, m, e));
    } else if (mids.length && !mids.every((p) => Math.abs(crossDist(p, s, e)) < tol)) {
      // a free-form edge: the mesh polyline (chord tolerance = the display mesh's)
      let prev = s;
      for (const p of mids) { out.push(O.line(prev, p)); prev = p; }
      out.push(O.line(prev, e));
    } else if (O.dist(s, e) > 1e-12) out.push(O.line(s, e));
  }
  // join exactly
  for (let k = 0; k < out.length; k++) {
    const p = out[k], q = out[(k + 1) % out.length];
    if (p.e !== q.s) out[(k + 1) % out.length] = q.k === 'L' ? O.line(p.e, q.e) : O.arc(q.c, q.r, q.a0, q.sw, p.e, q === p ? p.e : q.e);
  }
  return out;
}
function crossDist(p, a, b) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 1e-15) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l;
}
/** Order and orient prims into one open line (no branch, no gap) → prims joined end to start, or null. The first pick's end comes first. */
function chainLine(prims, tol) {
  const n = prims.length;
  const ends = prims.flatMap((p, i) => [{ i, e: 's', p: p.s }, { i, e: 'e', p: p.e }]);
  const cnt = (pt) => ends.filter((x) => O.dist(x.p, pt) < tol).length;
  const free = ends.filter((x) => cnt(x.p) === 1);
  if (free.length !== 2 || ends.some((x) => cnt(x.p) > 2)) return null;
  let cur = free.find((x) => x.i === 0) || free[0];   // start at the free end of the first pick when it has one
  const used = new Set(), out = [];
  for (let k = 0; k < n; k++) {
    const p = prims[cur.i];
    used.add(cur.i);
    const q = cur.e === 's' ? p : O.reversePrim(p);
    out.push(q);
    const nxt = ends.find((x) => !used.has(x.i) && O.dist(x.p, q.e) < tol);
    if (!nxt) break;
    cur = nxt;
  }
  if (out.length !== n) return null;
  for (let k = 1; k < n; k++) { const p = out[k - 1], q = out[k]; if (p.e !== q.s) out[k] = q.k === 'L' ? O.line(p.e, q.e) : O.arc(q.c, q.r, q.a0, q.sw, p.e, q.e); }
  return out;
}
/** Order and orient prims into one closed loop (prims may come in any direction). */
function chainOpen(prims, tol) {
  if (prims.length === 1) return O.dist(prims[0].s, prims[0].e) < tol ? [prims[0]] : null;
  const left = prims.slice(1), loop = [prims[0]];
  while (left.length) {
    const end = loop[loop.length - 1].e;
    let k = left.findIndex((p) => O.dist(p.s, end) < tol), rev = false;
    if (k < 0) { k = left.findIndex((p) => O.dist(p.e, end) < tol); rev = true; }
    if (k < 0) {
      if (loop.length === 1) { loop[0] = O.reversePrim(loop[0]); continue; }
      return null;
    }
    const p = left.splice(k, 1)[0];
    loop.push(rev ? O.reversePrim(p) : p);
  }
  if (O.dist(loop[loop.length - 1].e, loop[0].s) > tol) return null;
  for (let k = 0; k < loop.length; k++) {
    const p = loop[k], q = loop[(k + 1) % loop.length];
    if (p.e !== q.s) loop[(k + 1) % loop.length] = q.k === 'L' ? O.line(p.e, q.e) : O.arc(q.c, q.r, q.a0, q.sw, p.e, q.e);
  }
  return loop;
}

/** The stock's outline in the work XY plane, as a region (counter-clockwise). */
export function stockLoop(model, grow = 0) {
  const s = model.stock;
  if (s.kind === 'cylinder') return [O.circle(s.c, s.r + grow)];
  const x0 = s.min[0] - grow, y0 = s.min[1] - grow, x1 = s.max[0] + grow, y1 = s.max[1] + grow;
  return [O.line([x0, y0], [x1, y0]), O.line([x1, y0], [x1, y1]), O.line([x1, y1], [x0, y1]), O.line([x0, y1], [x0, y0])];
}
