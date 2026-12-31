/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weldment.js — the Structural member feature: steel sections along sketch lines (0.7 D7.50, session part-08; DOM-free).
 *
 *   member { segs: [{ sketch, line }], section, rotate, anchor, corner: 'miter'|'butt'|'cope', caps: null|{ t }, gussets: null|{ size, t } }
 *     segs: lines of one or several sketches (sketches on different planes make a frame in 3D); section: a name from the section
 *     table (shapes/sections.js, a copy of lib/shapes: AISC W/S/C/L/HSS/Pipe, EN IPE/HEA/HEB/UPN); rotate: degrees the section
 *     turns about its line; anchor: which point of the section's bounding box sits on the line (c = centre, tl tc tr ml mr bl
 *     bc br); corner: where two members meet end to end, both are cut on the plane halfway between them (miter), or the first
 *     runs through to the far face of the second and the second is cut square at the first's near face (butt) or cut to fit against the first's outside (cope, 0.12 ORS4.16); a member ending on another
 *     one's middle (a T) or where three or more meet is cut to fit against the first of them; caps: plates `t` thick on every free
 *     end (the section's outline); gussets: triangular plates `size` along each member, `t` thick, in the plane of every corner
 *     where two members meet at an angle.
 *   op (MW.1819): 'cut' takes the members out of the part instead of adding them (absent: they add). The hole is the section's outside
 *     shape, so a tube leaves no core; what stands round a member (caps, gussets, plates, connectors, panels) is kept in the step, not cut,
 *     and so are the gap and the clearance of its corners.
 *   Orientation: the section's depth (v) points up (world +Y) unless the line is upright, then toward +Z; then `rotate`.
 *
 *   memberTools(f, ctx, lib) → { tools: [{ m, op: 'add' | 'cut', surfs }], info: { cutList, members } }   (kernel.js builds it)
 *   plates (0.14 MW.305): null | { t, over: number | { w, h }, where: 'free'|'picked'|'tees'|'all', ends?: [{ seg, end }], holes: null | { rows, cols, d, edge } } —
 *     end plates, `over` past the section's box on every side (or a width and height centred on it), drilled with a grid of round holes
 *     (`edge` = hole centre to plate edge); the member is shortened by `t` at a plated end; a plated end gets no cap; mitred, butt or
 *     coped ends are skipped (listed in info.plates.skipped); a T end's plate sits between the member and the face of the other.
 *   jointPlates (MW.1743): null | { t, reach, margin, radius, side, all, over } — a flat plate at each joint of three or more members (joint-plate.js)
 *   cutList(info) → rows [{ kind: 'member'|'cap'|'gusset'|'plate'|'joint', section, length, angles: [a0, a1], ends: [kind0, kind1], qty, items }]
 *   cutListCsv(rows, labels) → CSV text (formula cells escaped)
 */
import * as V from './vec.js';
import { byId, pointXY } from './sketch.js';
import { findSection, outline, displayName, FAMILIES, familyRows } from './shapes/sections.js';
import { OWN_FAMILY, cleanOwn } from './own-section.js';
import { SLOT_FAMILY, SLOT_SIZES, findSlot, isSlot, slotOutline, slotSizeText } from './slotted.js';
import { slotFrame, slotRows, nodeKey } from './slot-frame.js';
import { jointPlates, samePlate, JOINT_SIDES, MAX_JOINT_OVERRIDES } from './joint-plate.js';   // MW.1743
import { registerParamField } from './params-part.js';
import * as MF from './meshfaces.js';
import { t } from './i18n.js';
import { cw } from './weld-corner-words.js';   // 0.16 MW.1727

export const WELD_LABELS = { get member() { return t('model.feature.member'); } };
export const WELD_BASE = { member: 'Member' };
export const ANCHORS = ['c', 'tl', 'tc', 'tr', 'ml', 'mr', 'bl', 'bc', 'br'];
export const CORNERS = ['miter', 'butt', 'cope'];   // cope: ORS4.16
export const DEFAULT_SECTION = 'HSS2X2X1/4';
export const WELD_DEFAULTS = { member: () => ({ segs: [], section: DEFAULT_SECTION, rotate: 0, anchor: 'c', corner: 'miter', caps: null, gussets: null }) };
export const MAX_SEGS = 500;
export const PLATE_WHERE = ['free', 'picked', 'tees', 'all'];
export const CONNECTORS = ['none', 'bracket', 'endfastener', 'hidden'];   // 0.14 MW.453: how a square butt joint of slotted profile is held
export const MAX_PANELS = 200;
export const MAX_CORNERS = 2000;
export const MAX_GAP = 1e5;      // mm
export const MAX_CLEAR = 1000;   // mm
/** 0.16 MW.1727: a corner's name: the two sketch lines that meet there, in sorted order (stable while the sketch moves). */
export const cornerKey = (a, b) => [a.sketch + ':' + a.line, b.sketch + ':' + b.line].sort().join('|');
export const segName = (s) => s.sketch + ':' + s.line;
const CORNER_KEY = /^[^|:]{1,40}:[^|:]{1,40}\|[^|:]{1,40}:[^|:]{1,40}$/;
/** A section by name: a steel/EN section (shapes/sections.js) or a slotted aluminium size (slotted.js). */
export const memberSection = (name) => findSlot(name) || findSection(name);
/** 0.17 ORS4.39: the section of a member feature: the person's own profile kept in it, else the one its name stands for. */
export const sectionOf = (f) => (f.own ? { ...f.own, family: OWN_FAMILY } : memberSection(f.section));
export const memberFamilies = () => [...FAMILIES.map((x) => x.id), SLOT_FAMILY];
export const memberFamilyRows = (id) => (id === SLOT_FAMILY ? SLOT_SIZES : familyRows(id));
export const memberDisplay = (name) => (isSlot(name) ? slotSizeText(findSlot(name)) : displayName(name));

for (const [field, key, min] of [['plateT', 'weld.param.plate_t', 0.1], ['plateOver', 'weld.param.plate_over', 0], ['plateW', 'weld.param.plate_w', 1], ['plateH', 'weld.param.plate_h', 1], ['holeD', 'weld.param.hole_d', 0.1], ['holeEdge', 'weld.param.hole_edge', 0]]) {   // 0.14 MW.305
  registerParamField('member', field, { get label() { return t(key); }, kind: 'length', min, max: 1e5 });
}
registerParamField('member', 'rotate', { get label() { return t('weld.param.rotate'); }, kind: 'angle', min: -360, max: 360 });
for (const [field, key, min, max] of [['jointT', 'weld.param.joint_t', 0.1, 1000], ['jointReach', 'weld.param.joint_reach', 1, 1e5], ['jointMargin', 'weld.param.joint_margin', 0, 1e4], ['jointRadius', 'weld.param.joint_radius', 0, 1e4]]) {   // MW.1743
  registerParamField('member', field, { get label() { return t(key); }, kind: 'length', min, max });
}

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Fill g from the untrusted feature f; c = part.js's reader context. → true for a member. */
export function readMember(f, g, c) {
  if (f.type !== 'member') return false;
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };   // key: "{name}: … is bad."
  need(Array.isArray(f.segs) && f.segs.length <= MAX_SEGS && f.segs.every((s) => s && c.ids.has(s.sketch) && c.types.get(s.sketch) === 'sketch' && typeof s.line === 'string' && s.line.length <= 40), 'model.file.bad.its_lines');
  const own = f.own == null ? null : cleanOwn(f.own);
  need(typeof f.section === 'string' && f.section.length <= 40 && (f.own == null ? !!memberSection(f.section) : !!own && own.name === f.section && !memberSection(f.section)), 'model.file.bad.its_section');
  const ref = (r) => r == null || (typeof r === 'object' && ((r.kind === 'face' && typeof r.feature === 'string' && c.ids.has(r.feature) && typeof r.face === 'string' && r.face.length <= 80 && (r.entity == null || (typeof r.entity === 'string' && r.entity.length <= 80)))
    || (r.kind === 'fixed' && Array.isArray(r.o) && r.o.length === 3 && r.o.every((v) => num(v, -1e9, 1e9)) && Array.isArray(r.n) && r.n.length === 3 && r.n.every((v) => num(v, -1, 1)))));
  need(f.segs.every((s) => ref(s.f0) && ref(s.f1)), 'model.file.bad.its_lines');
  const cn = f.conn;
  need(cn == null || (typeof cn === 'object' && CONNECTORS.includes(cn.all ?? 'none') && (cn.show == null || typeof cn.show === 'boolean') && (cn.over == null || (typeof cn.over === 'object' && Object.keys(cn.over).length <= 2000 && Object.entries(cn.over).every(([k, v]) => k.length <= 80 && CONNECTORS.includes(v))))), 'model.file.bad.its_corners');
  need(f.runs == null || (typeof f.runs === 'object' && Object.keys(f.runs).length <= 2000 && Object.entries(f.runs).every(([k, v]) => k.length <= 80 && Number.isInteger(v) && v >= 0 && v < f.segs.length)), 'model.file.bad.its_corners');
  const pn = f.panels;
  need(pn == null || (Array.isArray(pn) && pn.length <= MAX_PANELS && pn.every((q) => q && Array.isArray(q.members) && q.members.length === 4 && q.members.every((s) => s && typeof s.sketch === 'string' && c.ids.has(s.sketch) && typeof s.line === 'string' && s.line.length <= 40)
    && num(q.t, 0.1, 1000) && num(q.depth ?? 8, 0, 1000) && num(q.gap ?? 1, 0, 1000))), 'model.file.bad.its_lines');
  need(num(f.rotate ?? 0, -360, 360), 'model.file.bad.the_angle');
  need(f.op == null || f.op === 'add' || f.op === 'cut', 'model.file.bad.the_operation');   // MW.1819
  need(ANCHORS.includes(f.anchor ?? 'c'), 'model.file.bad.its_anchor');
  need(CORNERS.includes(f.corner ?? 'miter'), 'model.file.bad.its_corners');
  // 0.16 MW.1727: corners one by one
  const fc = f.corners;
  const okCorner = ([k, v]) => k.length <= 200 && CORNER_KEY.test(k) && v && typeof v === 'object' && (v.type == null || CORNERS.includes(v.type))
    && (v.through == null || (typeof v.through === 'string' && k.split('|').includes(v.through))) && (v.gap == null || num(v.gap, 0, MAX_GAP)) && (v.clear == null || num(v.clear, 0, MAX_CLEAR));
  need(fc == null || (typeof fc === 'object' && !Array.isArray(fc) && Object.keys(fc).length <= MAX_CORNERS && Object.entries(fc).every(okCorner)), 'model.file.bad.its_corners');
  need((f.gap == null || num(f.gap, 0, MAX_GAP)) && (f.clear == null || num(f.clear, 0, MAX_CLEAR)), 'model.file.bad.its_corners');
  need(f.caps == null || (typeof f.caps === 'object' && num(f.caps.t, 0.1, 1000)), 'model.file.bad.its_caps');
  need(f.gussets == null || (typeof f.gussets === 'object' && num(f.gussets.size, 1, 1e5) && num(f.gussets.t, 0.1, 1000)), 'model.file.bad.its_gussets');
  const pq = f.plates;
  const okPlates = (q) => q && typeof q === 'object' && num(q.t, 0.1, 1000) && PLATE_WHERE.includes(q.where ?? 'free')
    && (num(q.over, 0, 1000) || (q.over && typeof q.over === 'object' && num(q.over.w, 1, 1e5) && num(q.over.h, 1, 1e5)))
    && (q.ends == null || (Array.isArray(q.ends) && q.ends.length <= 2 * MAX_SEGS && q.ends.every((x) => x && Number.isInteger(x.seg) && x.seg >= 0 && x.seg < f.segs.length && (x.end === 0 || x.end === 1))))
    && (q.holes == null || (typeof q.holes === 'object' && Number.isInteger(q.holes.rows) && q.holes.rows >= 1 && q.holes.rows <= 20 && Number.isInteger(q.holes.cols) && q.holes.cols >= 1 && q.holes.cols <= 20 && num(q.holes.d, 0.1, 1000) && num(q.holes.edge, 0, 1e5)));
  need(pq == null || okPlates(pq), 'model.file.bad.its_plates');
  const jp = f.jointPlates;
  const may = (v, lo, hi) => v == null || num(v, lo, hi);
  const okOwn = ([k, o]) => k.length <= 80 && !!o && typeof o === 'object' && (o.on == null || typeof o.on === 'boolean') && may(o.t, 0.1, 1000) && may(o.reach, 1, 1e5) && may(o.margin, 0, 1e4);
  need(jp == null || (typeof jp === 'object' && num(jp.t, 0.1, 1000) && num(jp.reach, 1, 1e5) && may(jp.margin, 0, 1e4) && may(jp.radius, 0, 1e4) && JOINT_SIDES.includes(jp.side ?? 'mid')
    && (jp.over == null || (typeof jp.over === 'object' && Object.keys(jp.over).length <= MAX_JOINT_OVERRIDES && Object.entries(jp.over).every(okOwn)))), 'model.file.bad.its_joint_plates');
  Object.assign(g, {
    segs: f.segs.map((s) => ({ sketch: s.sketch, line: s.line, ...(s.f0 ? { f0: clone(s.f0) } : {}), ...(s.f1 ? { f1: clone(s.f1) } : {}) })), section: own ? own.name : memberSection(f.section).name, rotate: f.rotate ?? 0, anchor: f.anchor ?? 'c',
    corner: f.corner ?? 'miter', caps: f.caps ? { t: f.caps.t } : null, gussets: f.gussets ? { size: f.gussets.size, t: f.gussets.t } : null,
  });
  if (f.op === 'cut') g.op = 'cut';
  if (pq) g.plates = { t: pq.t, over: typeof pq.over === 'number' ? pq.over : { w: pq.over.w, h: pq.over.h }, where: pq.where ?? 'free', ...(pq.ends && pq.ends.length ? { ends: pq.ends.map((x) => ({ seg: x.seg, end: x.end })) } : {}), holes: pq.holes ? { rows: pq.holes.rows, cols: pq.holes.cols, d: pq.holes.d, edge: pq.holes.edge } : null }; else delete g.plates;
  if (jp) g.jointPlates = { t: jp.t, reach: jp.reach, margin: jp.margin ?? 0, radius: jp.radius ?? 0, side: jp.side ?? 'mid', all: jp.all !== false, over: Object.fromEntries(Object.entries(jp.over || {}).map(([k, o]) => [k, clone({ on: o.on ?? undefined, t: o.t ?? undefined, reach: o.reach ?? undefined, margin: o.margin ?? undefined })])) }; else delete g.jointPlates;
  if (f.solid === true) g.solid = true; else delete g.solid;
  if (own) g.own = own; else delete g.own;
  const corners = Object.entries(fc || {}).map(([k, v]) => [k, {
    ...(v.type != null ? { type: v.type } : {}), ...(v.through != null ? { through: v.through } : {}),
    ...(v.gap != null ? { gap: v.gap } : {}), ...(v.clear != null ? { clear: v.clear } : {}),
  }]).filter(([, v]) => Object.keys(v).length);
  if (corners.length) g.corners = Object.fromEntries(corners); else delete g.corners;
  if (f.gap > 0) g.gap = f.gap; else delete g.gap;
  if (f.clear > 0) g.clear = f.clear; else delete g.clear;
  if (f.runs && Object.keys(f.runs).length) g.runs = { ...f.runs }; else delete g.runs;
  if (cn && (cn.all && cn.all !== 'none' || cn.show || (cn.over && Object.keys(cn.over).length))) g.conn = { all: cn.all ?? 'none', over: { ...(cn.over || {}) }, show: !!cn.show }; else delete g.conn;
  if (pn && pn.length) g.panels = pn.map((q) => ({ members: q.members.map((s) => ({ sketch: s.sketch, line: s.line })), t: q.t, depth: q.depth ?? 8, gap: q.gap ?? 1 })); else delete g.panels;
  return true;
}
const clone = (o) => JSON.parse(JSON.stringify(o));
export const usesMember = (part) => part.features.some((f) => f.type === 'member');
/** 0.14 MW.305: a member with end plates (an older PartCraft would build none, so it refuses the file). */
export const usesMemberPlates = (part) => part.features.some((f) => f.type === 'member' && f.plates);
/** 0.16 MW.1727: a frame with a corner of its own, a weld gap or a cope clearance (an older PartCraft would mitre them without a word). */
export const usesMemberCorners = (part) => part.features.some((f) => f.type === 'member' && (Object.keys(f.corners || {}).length > 0 || f.gap > 0 || f.clear > 0));
/** MW.1743: a member with joint plates (an older PartCraft would drop them, so it refuses the file). */
export const usesMemberJointPlates = (part) => part.features.some((f) => f.type === 'member' && f.jointPlates);
/** MW.1819: a member that cuts (an older PartCraft would add the bar where the hole is, so it refuses the file). */
export const usesMemberCut = (part) => part.features.some((f) => f.type === 'member' && f.op === 'cut');
/** The sketches a member feature needs. */
export const memberDeps = (f) => (f.type === 'member' && Array.isArray(f.segs) ? [...new Set(f.segs.map((s) => s.sketch))] : []);

/** The section's loops with the anchor point at (0, 0), and its bounding box. */
function profileLoops(p, anchor, solid = false) {
  const loops = p.family === SLOT_FAMILY ? slotOutline(p, 4, solid) : p.family === OWN_FAMILY ? p.loops : outline(p, 4);
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const [u, v] of loops[0]) { lo = [Math.min(lo[0], u), Math.min(lo[1], v)]; hi = [Math.max(hi[0], u), Math.max(hi[1], v)]; }
  const au = anchor[1] === 'l' ? lo[0] : anchor[1] === 'r' ? hi[0] : (lo[0] + hi[0]) / 2;
  const av = anchor[0] === 't' ? hi[1] : anchor[0] === 'b' ? lo[1] : (lo[1] + hi[1]) / 2;
  const a = anchor === 'c' ? [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] : anchor === 'ml' ? [lo[0], (lo[1] + hi[1]) / 2] : anchor === 'mr' ? [hi[0], (lo[1] + hi[1]) / 2] : [au, av];
  const out = loops.map((l) => l.map(([u, v]) => [u - a[0], v - a[1]]));
  return { loops: out, a, w: hi[0] - lo[0], h: hi[1] - lo[1], R: Math.max(...out[0].map(([u, v]) => Math.hypot(u, v))) };
}

/**
 * FX.1025: the round parts of a section's outline. The outline draws a rounded corner as a few equal chords (shapes/sections.js
 * `arc`): a run of at least two chords of one length, each turning the same small angle the same way, whose points all lie on one
 * circle; a round tube is such a run all the way round. → [[cx, cy, r], …] (one per arc). A square corner (a 90 degree turn)
 * and a long straight side are never taken for an arc.
 */
export function sectionArcs(loops) {
  const out = [];
  const fit = (pts) => {   // the circle through the first, middle and last point, when every point is on it
    const [a, m, z] = [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]];
    const d = 2 * (a[0] * (m[1] - z[1]) + m[0] * (z[1] - a[1]) + z[0] * (a[1] - m[1]));
    if (Math.abs(d) < 1e-12) return null;
    const sq = (q) => q[0] * q[0] + q[1] * q[1];
    const ux = (sq(a) * (m[1] - z[1]) + sq(m) * (z[1] - a[1]) + sq(z) * (a[1] - m[1])) / d;
    const uy = (sq(a) * (z[0] - m[0]) + sq(m) * (a[0] - z[0]) + sq(z) * (m[0] - a[0])) / d;
    const r = Math.hypot(a[0] - ux, a[1] - uy);
    return r > 1e-9 && pts.every((q) => Math.abs(Math.hypot(q[0] - ux, q[1] - uy) - r) <= 1e-6 * r + 1e-9) ? [ux, uy, r] : null;
  };
  for (const loop of loops) {
    const n = loop.length;
    if (n < 4) continue;
    const at = (i) => loop[((i % n) + n) % n];
    const len = (i) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);   // segment i: vertex i to i + 1
    const turn = (i) => { const a = at(i - 1), b = at(i), c = at(i + 1); return Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])); };
    // a vertex between two chords of one arc: its two segments are equally long and it turns a small angle (a square corner turns 90 degrees)
    const inner = loop.map((_, i) => { const l0 = len(i - 1), l1 = len(i), tr = Math.abs(turn(i)); return Math.abs(l0 - l1) <= 1e-6 * Math.max(l0, l1, 1e-9) && tr > 1e-3 && tr < 0.9; });
    if (inner.every(Boolean)) { if (n >= 16) { const c = fit(loop); if (c) out.push(c); } continue; }   // all the way round: a round tube
    const start = inner.findIndex((x, i) => x && !inner[(i + n - 1) % n]);
    if (start < 0) continue;
    for (let k = 0; k < n; ) {
      if (!inner[(start + k) % n]) { k++; continue; }
      let e = k;
      while (e + 1 < n && inner[(start + e + 1) % n]) e++;
      const pts = [];
      for (let j = k - 1; j <= e + 1; j++) pts.push(at(start + j));   // one vertex before the first inner one and one after the last: the arc's ends
      if (e - k >= 1) { const c = fit(pts); if (c) out.push(c); }   // two inner vertices at least (three chords)
      k = e + 1;
    }
  }
  return out;
}

/** The member's frame: u across, v the section's depth, d along the line (right-handed: u = v × d). */
function memberFrame(d, rotate) {
  const up = Math.abs(d[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0];
  let v = V.norm(V.sub(up, V.mul(d, V.dot(up, d))));
  let u = V.cross(v, d);
  if (rotate) { const R = V.rotationAbout([0, 0, 0], d, rotate); u = V.applyDir(R, u); v = V.applyDir(R, v); }
  return { u: V.norm(u), v: V.norm(v) };
}

/**
 * Build the members. lib: { fail, frames (sketch id → frame), sketchOf(id) → feature }. Each member is one tool; caps and
 * gussets are tools of their own. Surfaces: each member's long flat sides `<id>.m<i>.side:<k>` and its cut ends `.end0` /
 * `.end1`; caps `<id>.cap<i>:<end>` (planes).
 */
export function memberTools(f, ctx, lib) {
  const { fail } = lib;
  if (!f.segs.length) fail(t('weld.err.no_lines'));
  const p = sectionOf(f);
  if (!p) fail(t('weld.err.section', { section: f.section }));
  const prof = profileLoops(p, f.anchor || 'c', !!f.solid);
  const cut = f.op === 'cut';
  if (cut) {   // MW.1819: the members alone, filled, and without the gaps left for a weld (they would stand as walls in the hole)
    const corners = f.corners && Object.fromEntries(Object.entries(f.corners).map(([k, c]) => [k, { ...c, gap: 0, clear: 0 }]));
    f = { ...f, caps: null, gussets: null, plates: null, jointPlates: null, conn: null, panels: null, gap: 0, clear: 0, ...(corners ? { corners } : {}) };
    prof.loops = [prof.loops[0]];
  }
  // the lines in the world. 0.16 MW.1727: a line that a corner of this frame names and that is gone leaves its member out (the
  // corner is then listed as no longer a corner); any other missing line is an error, as before
  const named = new Set(p.family === SLOT_FAMILY ? [] : Object.keys(f.corners || {}).flatMap((k) => k.split('|')));
  const goneSegs = [];
  const mem = f.segs.map((s, i) => {
    const frame = lib.frames.get(s.sketch), sf = lib.sketchOf(s.sketch);
    if (!frame || !sf) fail(t('weld.err.sketch_not_built'));
    const l = byId(sf.sketch, s.line);
    if ((!l || l.type !== 'line') && named.has(segName(s))) { goneSegs.push(i); return null; }
    if (!l || l.type !== 'line') fail(t('weld.err.line_gone', { sketch: sf.name }));
    let a = V.toWorld(frame, ...pointXY(sf.sketch, l.p1)), b = V.toWorld(frame, ...pointXY(sf.sketch, l.p2));
    // 0.14 MW.453: an end bound to a planar face: the line's end moves to where the line meets that face (the member is cut flush there)
    const d0 = V.norm(V.sub(b, a)), faceEnds = [null, null];
    for (const e of [0, 1]) {
      const ref = e ? s.f1 : s.f0;
      if (!ref) continue;
      const fr = lib.planeOf ? lib.planeOf(ref) : null;
      if (!fr) fail(t('weld.err.face_gone', { sketch: sf.name }));
      const nd = V.dot(d0, fr.n);
      if (Math.abs(nd) < 1e-6) fail(t('weld.err.face_parallel', { sketch: sf.name }));
      const hit = V.add(a, V.mul(d0, V.dot(V.sub(fr.o, a), fr.n) / nd));
      if (e) b = hit; else a = hit;
      faceEnds[e] = { n: fr.n, o: fr.o };
    }
    const L = V.len(V.sub(b, a));
    if (!(L > 1e-6)) fail(t('weld.err.zero_line', { sketch: sf.name }));
    const d = V.mul(V.sub(b, a), 1 / L);
    return { i, a, b, L, d, faceEnds, seg: s, ...memberFrame(d, f.rotate || 0), ends: [{ kind: 'free' }, { kind: 'free' }] };
  }).filter(Boolean);
  if (!mem.length) fail(t('weld.err.no_lines'));
  let size = 0;
  for (const m of mem) size = Math.max(size, V.len(m.a), V.len(m.b), m.L);
  const tol = 1e-6 * Math.max(1, size);
  // nodes: line ends that meet (within tol)
  const nodes = [];
  for (const m of mem) for (const e of [0, 1]) {
    const P = e ? m.b : m.a;
    let nd = nodes.find((n) => V.len(V.sub(n.P, P)) <= tol);
    if (!nd) nodes.push((nd = { P, ends: [] }));
    nd.ends.push({ m, e });
  }
  // a line end on another line's middle: a T
  for (const nd of nodes) {
    if (nd.ends.length !== 1) continue;
    const { m } = nd.ends[0];
    for (const o of mem) {
      if (o === m) continue;
      const s = V.dot(V.sub(nd.P, o.a), o.d);
      if (s <= tol || s >= o.L - tol) continue;
      if (V.len(V.sub(V.add(o.a, V.mul(o.d, s)), nd.P)) <= tol) { nd.through = o; break; }
    }
  }
  const R = prof.R;
  const extFor = (cosA) => { const half = Math.acos(Math.max(-1, Math.min(1, cosA))) / 2; return Math.min(50 * R, R / Math.max(Math.tan(half), 0.02)) + R; };
  // what happens at each end: ext (how far past the node the raw member runs), a plane to keep behind, or a member to fit against
  // 0.14 MW.453: slotted profile with square butt joints: one member runs through (the most upright of those meeting, or the one the
  // feature names in `runs`), every other is cut square at its face; a member ending on another's middle is cut the same way
  const slotButt = p.family === SLOT_FAMILY && (f.corner || 'miter') === 'butt';
  const extent = (m, dir) => Math.max(...prof.loops[0].map(([u, v]) => Math.abs(V.dot(V.add(V.mul(m.u, u), V.mul(m.v, v)), dir))));
  // 0.16 MW.1727: corners one by one (not slotted profiles: their joints have rules of their own)
  const slotted = p.family === SLOT_FAMILY;
  const corners = [], usedKeys = new Set();
  /** The settings in force at a corner or a T: its own over the frame's. */
  const mitres = [];   // MW.1819: of a frame that cuts, the planes on which two members meet
  const settingsOf = (key, tee) => {
    const own = (f.corners && f.corners[key]) || {};
    const refused = tee && own.type === 'miter' ? 'miter' : null;
    const type = refused ? 'cope' : own.type ?? (tee ? 'cope' : f.corner || 'miter');
    return { own, refused, type, gap: own.gap ?? f.gap ?? 0, clear: own.clear ?? f.clear ?? 0 };
  };
  const tooLong = (gap, x, y) => { if (gap > 0 && gap >= Math.min(x.L, y.L)) fail(cw('mw1727.err.gap_long', { gap, a: x.i + 1, b: y.i + 1, len: Math.round(Math.min(x.L, y.L) * 10) / 10 })); };
  const interior = (u, v) => Math.round(Math.acos(Math.max(-1, Math.min(1, V.dot(u, v)))) * 180 / Math.PI * 100) / 100;
  const report = (nd, key, a, b, kind, angle, s, through) => {
    usedKeys.add(key);
    const c = { key, a: a.i, b: b.i, kind, angle, type: s.type, through, gap: s.gap, clear: s.clear, own: Object.keys(s.own), P: [...nd.P], ...(s.refused ? { refused: s.refused } : {}) };
    corners.push(c);
    return c;
  };
  for (const nd of nodes) {
    if (slotButt && (nd.through || nd.ends.length >= 2)) {
      let T, others;
      if (nd.through) { T = { m: nd.through, e: -1 }; others = nd.ends; }
      else {
        const pick = f.runs && f.runs[nodeKey(nd.P)];
        let ti = nd.ends.findIndex((x) => x.m.i === pick), best = -1;
        if (ti < 0) { ti = 0; nd.ends.forEach((x, k) => { const up = Math.abs(x.m.d[1]); if (up > best + 1e-9) { best = up; ti = k; } }); }
        T = nd.ends[ti]; others = nd.ends.filter((_, k) => k !== ti);
      }
      const dT = T.e === 1 ? T.m.d : T.e === 0 ? V.mul(T.m.d, -1) : T.m.d;
      let reach = 0;
      for (const o of others) reach = Math.max(reach, extent(o.m, dT));
      if (T.e >= 0) T.m.ends[T.e] = { kind: 'butt', ext: reach + R, plane: { n: V.mul(dT, -1), off: -V.dot(dT, nd.P) - reach }, cut: dT };
      nd.butts = [];
      for (const o of others) {
        const dOut = o.e === 0 ? o.m.d : V.mul(o.m.d, -1);
        if (Math.abs(V.dot(dOut, T.m.d)) > 1 - 1e-9) fail(t('weld.err.fold_back'));
        const reachA = extent(T.m, dOut), reachB = extent(o.m, dT);
        o.m.ends[o.e] = { kind: 'butt', ext: 0, plane: { n: dOut, off: V.dot(dOut, nd.P) + reachA }, cut: dOut };
        nd.butts.push({ A: T.m, B: o.m, eB: o.e, dIn: dT, dOut, reachA, reachB });
      }
      continue;
    }
    if (nd.through) {
      const { m, e } = nd.ends[0], o = nd.through;
      const away = e === 0 ? m.d : V.mul(m.d, -1);
      const s = slotted ? { own: {}, type: 'cope', gap: 0, clear: 0 } : settingsOf(cornerKey(m.seg, o.seg), true);
      if (!slotted) { tooLong(s.gap, m, o); report(nd, cornerKey(m.seg, o.seg), m, o, 'tee', interior(away, o.d), s, o.i); }
      if (s.type === 'butt') m.ends[e] = { kind: 'butt', ext: 0, tee: true, gap: s.gap, plane: { n: away, off: V.dot(away, nd.P) + extent(o, away) + s.gap }, cut: away };
      else m.ends[e] = { kind: 'cope', ext: R + 1e-3, tee: true, against: [o], clear: s.clear, gap: s.gap, away };
      continue;
    }
    if (nd.ends.length === 1) continue;
    if (nd.ends.length === 2) {
      const [A, B] = nd.ends;
      const dA = A.e === 1 ? A.m.d : V.mul(A.m.d, -1);     // A's direction toward the node
      const dB = B.e === 0 ? B.m.d : V.mul(B.m.d, -1);     // B's direction away from the node
      if (V.dot(dA, dB) < -1 + 1e-9) fail(t('weld.err.fold_back'));
      const key = cornerKey(A.m.seg, B.m.seg);
      const s = slotted ? { own: {}, type: f.corner || 'miter', gap: 0, clear: 0 } : settingsOf(key, false);
      // the member that runs through (butt and cope): the one named, else the earlier line in the list
      const swap = s.own.through === segName(B.m.seg) && s.own.through !== segName(A.m.seg);
      const X = swap ? B : A, Y = swap ? A : B;
      const dIn = X.e === 1 ? X.m.d : V.mul(X.m.d, -1);    // the through member, toward the node
      const dOut = Y.e === 0 ? Y.m.d : V.mul(Y.m.d, -1);   // the other one, away from the node
      if (!slotted) { tooLong(s.gap, A.m, B.m); report(nd, key, A.m, B.m, 'corner', interior(V.mul(dA, -1), dB), s, s.type === 'miter' ? null : X.m.i); }
      if (s.type === 'miter') {
        const n = V.norm(V.add(dA, dB)), ext = extFor(V.dot(dA, dB));
        // A keeps n·x ≤ n·P - gap/2, B keeps n·x ≥ n·P + gap/2
        A.m.ends[A.e] = { kind: 'miter', ext, plane: { n: V.mul(n, -1), off: -V.dot(n, nd.P) + s.gap / 2 }, cut: n };
        B.m.ends[B.e] = { kind: 'miter', ext, plane: { n, off: V.dot(n, nd.P) + s.gap / 2 }, cut: n };
        if (cut) mitres.push({ a: A.m, b: B.m, n, off: V.dot(n, nd.P) });
      } else if (s.type === 'cope') {
        // ORS4.16 cope: X runs on to Y's far face; Y is cut to fit against X's outside (as at a T), so on an open section it fits between X's flanges
        X.m.ends[X.e] = { kind: 'butt', ext: extent(Y.m, dIn) + R, plane: { n: V.mul(dIn, -1), off: -V.dot(dIn, nd.P) - extent(Y.m, dIn) }, cut: dIn };
        Y.m.ends[Y.e] = { kind: 'cope', ext: R + 1e-3, against: [X.m], clear: s.clear, gap: s.gap, away: dOut };
      } else {
        // butt: X runs to Y's far face (Y's section extent along X's direction); Y is cut square at X's near face (X's extent
        // along Y's direction) and back by the gap, as a tube is cut before it is welded on (a fit to X's rounded corners would leave slivers)
        const reachY = extent(Y.m, dIn), reachX = extent(X.m, dOut);
        X.m.ends[X.e] = { kind: 'butt', ext: reachY + R, plane: { n: V.mul(dIn, -1), off: -V.dot(dIn, nd.P) - reachY }, cut: dIn };
        Y.m.ends[Y.e] = { kind: 'butt', ext: 0, plane: { n: dOut, off: V.dot(dOut, nd.P) + reachX + s.gap }, cut: dOut };
      }
      if (f.gussets && Math.abs(V.dot(dA, dB)) < 1 - 1e-6) {
        nd.gusset = { dIn: dA, dOut: dB };
        // a gap that leaves the gusset's leg short of a member: said in the list, never silent
        const need = s.type === 'butt' ? extent(X.m, dOut) + s.gap : s.type === 'miter' && s.gap > 0 ? s.gap / 2 / Math.max(Math.sqrt((1 + V.dot(dA, dB)) / 2), 0.02) : 0;
        if (s.gap > 0 && f.gussets.size <= need && corners.length) corners[corners.length - 1].gussetShort = true;
      }
      continue;
    }
    // three or more: the first runs square to the far side of the others, the others are cut to fit against it
    const [first, ...rest] = nd.ends;
    if (!slotted) {
      const key = nd.ends.map((x) => segName(x.m.seg)).sort().join('|');
      corners.push({ key, a: first.m.i, b: rest[0].m.i, members: nd.ends.map((x) => x.m.i), kind: 'many', P: [...nd.P] });
    }
    const dIn = first.e === 1 ? first.m.d : V.mul(first.m.d, -1);
    let reach = 0;
    for (const o of rest) reach = Math.max(reach, ...prof.loops[0].map(([u, v]) => Math.abs(V.dot(V.add(V.mul(o.m.u, u), V.mul(o.m.v, v)), dIn))));
    first.m.ends[first.e] = { kind: 'butt', ext: reach + R, plane: { n: V.mul(dIn, -1), off: -V.dot(dIn, nd.P) - reach }, cut: dIn };
    for (const o of rest) o.m.ends[o.e] = { kind: 'cope', ext: R + 1e-3, against: [first.m] };
  }
  // a free end bound to a face is cut flush on that face
  for (const m of mem) for (const e of [0, 1]) {
    const fe = m.faceEnds[e];
    if (!fe || m.ends[e].kind !== 'free') continue;
    const out = e ? m.d : V.mul(m.d, -1), cosT = Math.abs(V.dot(out, fe.n)), fo = V.mul(fe.n, Math.sign(V.dot(out, fe.n)));   // fo: the face's normal turned outward
    m.ends[e] = { kind: 'face', ext: Math.min(50 * R, R / Math.max(cosT, 0.02)) + R, plane: { n: V.mul(fo, -1), off: -V.dot(fo, e ? m.b : m.a) }, cut: fo };
  }
  // 0.14 MW.305: end plates: which ends get one, their size and holes; a plated end is shortened by the plate's thickness
  const platePlan = [], plateSkip = [];
  let plateInfo = null;
  const pl = f.plates;
  if (pl) {
    if (p.family === SLOT_FAMILY) fail(t('weld.err.plate_slot'));
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const [u, v] of prof.loops[0]) { lo[0] = Math.min(lo[0], u); lo[1] = Math.min(lo[1], v); hi[0] = Math.max(hi[0], u); hi[1] = Math.max(hi[1], v); }
    const cu = (lo[0] + hi[0]) / 2, cv = (lo[1] + hi[1]) / 2;
    const PW = typeof pl.over === 'number' ? prof.w + 2 * pl.over : pl.over.w, PH = typeof pl.over === 'number' ? prof.h + 2 * pl.over : pl.over.h;
    let holes = [];
    const hs = pl.holes;
    if (hs) {
      const r2 = (x) => Math.round(x * 100) / 100;
      const spots = (n, dim, c) => {
        const span = dim - 2 * hs.edge;
        if (hs.edge < hs.d / 2 || span < 0 || (n > 1 && span / (n - 1) < hs.d)) fail(t('weld.err.plate_holes', { w: r2(PW), h: r2(PH), rows: hs.rows, cols: hs.cols, d: hs.d, edge: hs.edge }));
        return Array.from({ length: n }, (_, i) => (n === 1 ? c : c - dim / 2 + hs.edge + (i * span) / (n - 1)));
      };
      const us = spots(hs.cols, PW, cu), vs = spots(hs.rows, PH, cv);
      for (const v of vs) for (const u of us) holes.push([u, v]);
    }
    const inside = (pt, loop) => { let c = false; for (let a = 0, b = loop.length - 1; a < loop.length; b = a++) { const [xa, ya] = loop[a], [xb, yb] = loop[b]; if ((ya > pt[1]) !== (yb > pt[1]) && pt[0] < ((xb - xa) * (pt[1] - ya)) / (yb - ya) + xa) c = !c; } return c; };
    const behindN = holes.filter((h) => inside(h, prof.loops[0]) && !prof.loops.slice(1).some((l) => inside(h, l))).length;
    const picked = new Set((pl.ends || []).map((x) => x.seg + ':' + x.end));
    const where = pl.where || 'free';
    let behind = 0;
    for (const m of mem) for (const e of [0, 1]) {
      const nd = nodes.find((n) => n.ends.some((x) => x.m === m && x.e === e));
      const kind = nd.ends.length === 1 && !nd.through && m.ends[e].kind === 'free' ? 'free' : nd.ends.length === 1 && nd.through && m.ends[e].tee ? 'tee' : m.ends[e].kind === 'face' ? 'face' : 'joint';
      const isPicked = picked.has(m.i + ':' + e);
      const want = where === 'free' ? kind === 'free' : where === 'tees' ? kind === 'tee' : where === 'all' ? (kind === 'free' || kind === 'tee') : isPicked;
      if (kind === 'free' || kind === 'tee') {
        if (!want && !(where === 'all' && isPicked)) continue;
        if (kind === 'tee' && Math.abs(V.dot(m.d, nd.through.d)) > 1e-6) { plateSkip.push({ member: m.i, end: e, why: 'tee_angle' }); continue; }
        platePlan.push({ m, e, kind, nd });
      } else if (isPicked || where === 'all') plateSkip.push({ member: m.i, end: e, why: kind });
    }
    for (const q of platePlan) {
      const { m, e, nd } = q;
      let dir, origin;
      if (q.kind === 'free') {
        const out = e ? m.d : V.mul(m.d, -1), at = e ? m.b : m.a;
        m.ends[e] = { kind: 'free', plated: true, plane: { n: V.mul(out, -1), off: -V.dot(out, at) + pl.t } };
        dir = out; origin = V.sub(at, V.mul(out, pl.t));
      } else {
        const away = e === 0 ? m.d : V.mul(m.d, -1), reach = extent(nd.through, away) + (m.ends[e].gap || 0);
        m.ends[e] = { kind: 'butt', ext: 0, plated: true, plane: { n: away, off: V.dot(away, nd.P) + reach + pl.t }, cut: away };
        dir = away; origin = V.add(nd.P, V.mul(away, reach));
      }
      q.dir = dir; q.origin = origin;
      behind += behindN;
    }
    plateInfo = { items: platePlan.map((q) => ({ member: q.m.i, end: q.e, kind: q.kind, w: PW, h: PH, t: pl.t, holes: hs ? { rows: hs.rows, cols: hs.cols, d: hs.d } : null })), skipped: plateSkip, behind, capsOff: !!f.caps && platePlan.length > 0 };
    plateInfo.loops = { PW, PH, cu, cv, holes, d: hs ? hs.d : 0 };
  }
  // raw members (each run past its ends as far as its end needs), then the plane cuts
  const M = ctx.M, T = ctx.T;
  const cs = T(new M.CrossSection(prof.loops, 'EvenOdd'));
  const csOuter = T(new M.CrossSection([prof.loops[0]], 'Positive'));   // the outside: what another member is cut to fit against
  for (const m of mem) {
    const e0 = m.ends[0].ext || 0, e1 = m.ends[1].ext || 0;
    const start = V.sub(m.a, V.mul(m.d, e0)), B = V.basisMatrix(m.u, m.v, m.d, start);
    let s = T(T(cs.extrude(m.L + e0 + e1)).transform(B)), env = T(T(csOuter.extrude(m.L + e0 + e1)).transform(B));
    for (const e of [0, 1]) { const end = m.ends[e]; if (end.plane) { s = T(s.trimByPlane(end.plane.n, end.plane.off)); env = T(env.trimByPlane(end.plane.n, end.plane.off)); } }
    m.solid = s; m.env = env;
    if (cut) m.whole = T(T(cs.extrude(m.L + e0 + e1)).transform(B));
  }
  const grown = (o, clear) => {
    const out = T(csOuter.offset(clear, 'Round', 2, 64));
    const e0 = o.ends[0].ext || 0, e1 = o.ends[1].ext || 0;
    let env = T(T(out.extrude(o.L + e0 + e1)).transform(V.basisMatrix(o.u, o.v, o.d, V.sub(o.a, V.mul(o.d, e0)))));
    for (const e of [0, 1]) { const q = o.ends[e]; if (q.plane) env = T(env.trimByPlane(q.plane.n, q.plane.off - clear)); }
    return env;
  };
  // fits: a member cut against the (plane-cut) members it meets
  for (const m of mem) for (const e of [0, 1]) {
    const end = m.ends[e];
    if (end.kind !== 'cope') continue;
    for (const o of end.against) {
      // 0.16 MW.1727: a clearance grows the other member's outline; a gap takes away the same shape once more, moved along this member
      const env = end.clear > 0 ? grown(o, end.clear) : o.env;
      m.solid = T(m.solid.subtract(env));
      if (end.gap > 0) m.solid = T(m.solid.subtract(T(env.translate(V.mul(end.away, end.gap)))));
    }
    // the part of the member on the far side of the one it meets goes (a T in the middle of a tube would otherwise go through)
    const parts = m.solid.decompose();
    if (parts.length > 1) {
      // keep the piece that holds the member's middle
      const mid = V.add(m.a, V.mul(m.d, m.L / 2));
      let keep = parts[0], best = Infinity;
      for (const q of parts) { const bb = q.boundingBox(); const c = [0, 1, 2].map((k) => (bb.min[k] + bb.max[k]) / 2); const dd = V.len(V.sub(c, mid)); if (dd < best) { best = dd; keep = q; } }
      for (const q of parts) if (q !== keep) q.delete(); else T(q);
      m.solid = keep;
    } else parts.forEach((q) => T(q));
  }
  // slotted profile: connectors, panels, the hardware count (slot-frame.js); the cross holes are cut into the members here
  const sf = slotFrame({ f, p, prof, mem, nodes, M, T });
  const tools = [...sf.tools];
  // surfaces of a member: its long flat sides (straight outline edges longer than a tenth of the section), its cut ends
  const arcs = sectionArcs(prof.loops);   // FX.1025: the section's rounded corners and round tubes as circles (center, radius) in section coordinates
  const sideSurfs = (m) => {
    const out = [];
    const big = 0.1 * Math.max(prof.w, prof.h);
    arcs.forEach((c, k) => out.push(MF.cylinder(`${f.id}.m${m.i}.round:${k}`, V.add(m.a, V.add(V.mul(m.u, c[0]), V.mul(m.v, c[1]))), m.d, c[2])));   // i18n-ignore: a face name (identifier)
    prof.loops.forEach((loop) => loop.forEach((q, k) => {
      const r = loop[(k + 1) % loop.length];
      if (Math.hypot(r[0] - q[0], r[1] - q[1]) < big) return;
      const tu = [r[0] - q[0], r[1] - q[1]], nn = [tu[1], -tu[0]];   // outward for a CCW outer loop, into the hole for a CW hole: the plane is the same
      const n = V.norm(V.add(V.mul(m.u, nn[0]), V.mul(m.v, nn[1])));
      const o = V.add(m.a, V.add(V.mul(m.u, q[0]), V.mul(m.v, q[1])));
      out.push(MF.plane(`${f.id}.m${m.i}.side:${out.length}`, n, o));   // i18n-ignore: a face name (identifier)
    }));
    for (const e of [0, 1]) {
      const end = m.ends[e];
      if (end.plane) out.push(MF.plane(`${f.id}.m${m.i}.end${e}`, end.plane.n, V.mul(end.plane.n, end.plane.off)));   // i18n-ignore: a face name
      else if (end.kind === 'free') out.push(MF.plane(`${f.id}.m${m.i}.end${e}`, e ? m.d : V.mul(m.d, -1), e ? m.b : m.a));   // i18n-ignore: a face name
    }
    return out;
  };
  if (cut && mem.length) {
    // MW.1819: one cutter for the whole frame. Two halves that only touch on their mitre plane can leave a skin of no thickness standing
    // in the hole (rounding), so what both members share within 1 mm of that plane is cut as well: it lies inside the two halves.
    const across = mitres.map(({ a, b, n, off }) => T(T(T(a.whole.intersect(b.whole)).trimByPlane(n, off - 1)).trimByPlane(V.mul(n, -1), -off - 1)));
    const m = [...mem.map((x) => x.solid), ...across].reduce((a, b) => T(a.add(b)));
    tools.push({ m, op: 'cut', surfs: mem.flatMap(sideSurfs) });
  }
  else for (const m of mem) tools.push({ m: m.solid, op: 'add', surfs: sideSurfs(m) });
  // caps on free ends: the section's outline, t thick, outside the end
  const caps = [];
  if (f.caps) {
    const outer = T(new M.CrossSection([prof.loops[0]], 'Positive'));
    for (const m of mem) for (const e of [0, 1]) {
      if (m.ends[e].kind !== 'free' || m.ends[e].plated) continue;
      const out = e ? m.d : V.mul(m.d, -1), at = e ? m.b : m.a;
      // the member's own u, v (so a channel's or an angle's cap matches it), extruded outward: at the start end that frame is a
      // mirror image, which manifold turns the right way out
      const plate = T(T(outer.extrude(f.caps.t)).transform(V.basisMatrix(m.u, m.v, out, at)));
      tools.push({ m: plate, op: 'add', surfs: [MF.plane(`${f.id}.cap${m.i}:${e}`, out, V.add(at, V.mul(out, f.caps.t)))] });   // i18n-ignore: a face name
      caps.push({ member: m.i, end: e });
    }
  }
  // end plates: the rectangle (EvenOdd: its holes are loops inside it), t thick, drilled through
  if (plateInfo) {
    const { PW, PH, cu, cv, holes, d } = plateInfo.loops;
    delete plateInfo.loops;
    const loops = [[[cu - PW / 2, cv - PH / 2], [cu + PW / 2, cv - PH / 2], [cu + PW / 2, cv + PH / 2], [cu - PW / 2, cv + PH / 2]]];
    for (const [hu, hv] of holes) loops.push(Array.from({ length: 32 }, (_, k) => [hu + (d / 2) * Math.cos((2 * Math.PI * k) / 32), hv + (d / 2) * Math.sin((2 * Math.PI * k) / 32)]));
    const cross = T(new M.CrossSection(loops, 'EvenOdd'));
    for (const q of platePlan) {
      const plate = T(T(cross.extrude(f.plates.t)).transform(V.basisMatrix(q.m.u, q.m.v, q.dir, q.origin)));
      tools.push({ m: plate, op: 'add', surfs: [MF.plane(`${f.id}.plate${q.m.i}:${q.e}`, q.dir, V.add(q.origin, V.mul(q.dir, f.plates.t)))] });   // i18n-ignore: a face name
    }
  }
  // gussets: a right triangle in the corner's plane, `size` along each member from the node, centred on that plane
  const gussets = [];
  if (f.gussets) for (const nd of nodes) {
    if (!nd.gusset) continue;
    const { dIn, dOut } = nd.gusset;
    const nG = V.norm(V.cross(dIn, dOut));
    const x = V.mul(dIn, -1), y = V.norm(V.cross(nG, x));
    const s = f.gussets.size;
    const q2 = [V.dot(V.mul(dOut, s), x), V.dot(V.mul(dOut, s), y)];
    const tri = [[0, 0], [s, 0], q2];
    const area = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1]);
    const loop = area > 0 ? tri : [tri[0], tri[2], tri[1]];
    const g = T(T(T(new M.CrossSection([loop], 'Positive')).extrude(f.gussets.t)).transform(V.basisMatrix(x, y, nG, V.sub(nd.P, V.mul(nG, f.gussets.t / 2)))));
    tools.push({ m: g, op: 'add' });
    gussets.push({ size: s, t: f.gussets.t, angle: Math.acos(Math.max(-1, Math.min(1, V.dot(x, dOut)))) * 180 / Math.PI });
  }
  // MW.1743: joint plates, a flat plate at each joint of three or more members, or where members land on one that runs through
  const joint = f.jointPlates ? jointPlates({ f, prof, mem, nodes, tol, M, T, fail: (code, values) => fail(t('weld.err.' + code, values)) }) : null;
  if (joint) tools.push(...joint.tools);
  // the cut list: each member's length along its line (its long point to long point) and its end cuts
  const members = mem.map((m) => {
    const gm = m.solid.getMesh();
    const np = gm.numProp, P = gm.vertProperties;
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < P.length; k += np) { const s = (P[k] - m.a[0]) * m.d[0] + (P[k + 1] - m.a[1]) * m.d[1] + (P[k + 2] - m.a[2]) * m.d[2]; if (s < lo) lo = s; if (s > hi) hi = s; }
    m.lo = lo; m.piece = hi - lo;
    const work = { tapped: [!!m.tapped?.[0], !!m.tapped?.[1]], cross: (m.cross || []).map((x) => Math.round((x - lo) * 10) / 10).sort((x, y) => x - y) };
    const ang = (e) => { const end = m.ends[e]; if (!end.cut) return 0; return Math.round(Math.acos(Math.min(1, Math.abs(V.dot(end.cut, m.d)))) * 180 / Math.PI * 100) / 100; };
    const r3 = (v) => Math.round(v * 1000) / 1000;   // 0.11 SU.1811: the line in the world (mm), for "Check this frame"
    return { i: m.i, a: m.a.map(r3), b: m.b.map(r3), length: Math.round((hi - lo) * 10) / 10, angles: [ang(0), ang(1)], ends: m.ends.map((e, k) => (e.kind === 'cope' ? 'fit' : ang(k) > 0.005 ? 'angle' : 'square')), work };
  });
  // 0.16 MW.1174: slotted profile: the members' long faces can carry a step (a belt drive, a pair of gears): the frame's origin is the
  // piece's start on the face's middle line, x along the member, so a distance along it stays with the member when the sketch changes
  const driveFaces = p.family === SLOT_FAMILY && !cut ? memberFaces(f, mem, prof) : null;
  // each face, and the same face DRIVE_GAP out ('<entity>~'): a drive added from the panel stands there, so it stays a body of its own
  if (driveFaces) ctx.candidates?.set(f.id, driveFaces.flat().flatMap((c) => [[c.entity, c.o], [c.entity + '~', V.add(c.o, V.mul(c.n, DRIVE_GAP))]]
    .map(([entity, o]) => ({ ref: { face: 'side', entity }, frame: { o, x: c.x, y: c.y, n: c.n }, span: c.span }))));
  return {
    tools,
    count: mem.length,
    info: { ...(cut ? { cut } : {}), section: p.name, display: memberDisplay(p.name), slot: p.family === SLOT_FAMILY, joints: sf.joints, hardware: sf.hardware, panels: sf.panels, warnings: sf.warnings, w: prof.w, h: prof.h, members, ...(slotted ? {} : { corners, lostCorners: Object.keys(f.corners || {}).filter((k) => !usedKeys.has(k)), goneSegs }), caps: caps.map((c) => ({ ...c, t: f.caps.t, w: prof.w, h: prof.h })), gussets, ...(plateInfo ? { plates: plateInfo } : {}), ...(driveFaces ? { drive: { feature: f.id, faces: driveFaces } } : {}), ...(joint ? { jointPlates: joint.info } : {}) },
  };
}

export const DRIVE_GAP = 0.5;   // mm: a drive's running clearance off the member's face
/** 0.16 MW.1174: the four long faces of each member: { dir, entity, o, x, y, n, look (world way it faces), outer, inner }. */
function memberFaces(f, mem, prof) {
  const C = [0, 1, 2].map((k) => mem.reduce((s, m) => s + m.a[k] + m.b[k], 0) / (2 * mem.length));
  return mem.map((m) => {
    const list = [['+u', m.u], ['-u', V.mul(m.u, -1)], ['+v', m.v], ['-v', V.mul(m.v, -1)]].map(([dir, n]) => {
      const w = V.cross(n, m.d);
      const pts = prof.loops[0].map(([a, b]) => V.add(V.mul(m.u, a), V.mul(m.v, b)));
      const ext = Math.max(...pts.map((q) => V.dot(q, n))), hi = Math.max(...pts.map((q) => V.dot(q, w))), low = Math.min(...pts.map((q) => V.dot(q, w))), mid = (hi + low) / 2;
      const o = V.add(V.add(m.a, V.mul(m.d, m.lo)), V.add(V.mul(n, ext), V.mul(w, mid)));
      const k = [0, 1, 2].reduce((x, y) => (Math.abs(n[y]) > Math.abs(n[x]) + 1e-9 ? y : x), 0);
      return { dir, entity: `${m.seg.sketch}.${m.seg.line}:${dir}`, o, x: m.d, y: w, n, span: { len: m.piece, half: (hi - low) / 2 }, look: (n[k] > 0 ? ['right', 'up', 'front'] : ['left', 'down', 'back'])[k] };
    });
    const mid = V.add(m.a, V.mul(m.d, m.L / 2)), away = V.sub(mid, C), out = V.sub(away, V.mul(m.d, V.dot(away, m.d)));
    if (V.len(out) > 1e-6) {
      const best = list.reduce((a, b) => (V.dot(b.n, out) > V.dot(a.n, out) ? b : a));
      best.outer = true;
      list.find((c) => V.dot(c.n, best.n) < -0.999).inner = true;
    }
    return list;
  });
}

/** The cut list: identical pieces grouped. → rows [{ kind, section, length, angles, ends, qty, items }] (items = member numbers). */
export function cutList(info, drives = []) {   // drives (0.16 MW.1174): slot-frame.js driveRows

  if (!info || info.cut) return [];   // MW.1819: a hole is no piece
  const rows = new Map();
  const add = (key, row, item) => { const r = rows.get(key); if (r) { r.qty++; r.items.push(item); } else rows.set(key, { ...row, qty: 1, items: [item] }); };
  for (const m of info.members) {
    const [a0, a1] = m.angles[0] <= m.angles[1] ? m.angles : [m.angles[1], m.angles[0]];
    const [k0, k1] = m.angles[0] <= m.angles[1] ? m.ends : [m.ends[1], m.ends[0]];
    // 0.14 MW.453: end work (a tapped end, cross holes at positions) splits identical lengths; the tap follows the end sort below
    const wk = m.work || { tapped: [false, false], cross: [] };
    const tapped = (wk.tapped[0] ? 1 : 0) + (wk.tapped[1] ? 1 : 0);
    add(['m', info.section, m.length.toFixed(1), a0, a1, k0, k1, tapped, wk.cross.join(',')].join('|'), { kind: 'member', section: info.display, length: m.length, angles: [a0, a1], ends: [k0, k1], tapped, cross: wk.cross }, m.i + 1);
  }
  for (const c of info.caps) add(['c', c.t, c.w.toFixed(1), c.h.toFixed(1)].join('|'), { kind: 'cap', section: '', length: 0, t: c.t, w: c.w, h: c.h }, c.member + 1);
  for (const q of info.plates?.items || []) add(['p', q.w.toFixed(1), q.h.toFixed(1), q.t, q.holes ? `${q.holes.rows}x${q.holes.cols}x${q.holes.d}` : ''].join('|'), { kind: 'plate', section: '', length: 0, t: q.t, w: q.w, h: q.h, holes: q.holes }, q.member + 1);
  for (const g of info.gussets) add(['g', g.size, g.t, g.angle.toFixed(1)].join('|'), { kind: 'gusset', section: '', length: 0, t: g.t, size: g.size, angle: g.angle }, 0);
  const joints = [];   // MW.1743: joint plates, the equal ones on one line
  for (const q of info.jointPlates?.items || []) {
    let k = joints.findIndex((x) => samePlate(x, q));
    if (k < 0) k = joints.push(q) - 1;
    add('j' + k, { kind: 'joint', section: '', length: 0, t: q.t, radius: q.radius, w: q.w, h: q.h, area: q.area, shape: q.shape }, q.members.map((i) => i + 1).join('+'));
  }
  return [...rows.values(), ...slotRows(info), ...drives];
}

/** "4 x Ø18": the hole pattern of a plate. */
export const plateHoles = (h) => `${h.rows * h.cols} x Ø${h.d}`;   // i18n-ignore: a size written into a list and a CSV
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** CSV of the cut list. labels: { head: [7 column names], member, cap, gusset, joint, area, square, angle, fit } (the page's words). */
export function cutListCsv(rows, labels) {
  const out = [labels.head.map(csvCell).join(',')];
  rows.forEach((r, n) => {
    if (r.kind === 'drive') { out.push([n + 1, r.qty, labels['drive_' + r.what], '', labels.driveSize(r), '', ''].map(csvCell).join(',')); return; }
    const what = r.kind === 'member' ? r.section : r.kind === 'cap' ? labels.cap : r.kind === 'plate' ? labels.plate : r.kind === 'hardware' ? labels['hw_' + r.what] : r.kind === 'panel' ? '' : labels.gusset;
    const size = r.kind === 'member' ? r.length.toFixed(1) : r.kind === 'cap' || r.kind === 'panel' || r.kind === 'plate' ? `${(r.w ?? 0).toFixed(1)} x ${(r.h ?? 0).toFixed(1)} x ${r.t}` : r.kind === 'hardware' ? r.size : `${r.size} x ${r.size} x ${r.t}`;   // i18n-ignore: a size written into a CSV
    const work = r.kind === 'member' ? [r.tapped === 2 ? labels.tapped2 : r.tapped === 1 ? labels.tapped1 : '', r.cross?.length ? `${labels.cross} ${r.cross.join(' / ')}` : ''].filter(Boolean) : [];   // i18n-ignore
    if (r.kind === 'plate') { out.push([n + 1, r.qty, labels.plate, '', size, r.holes ? plateHoles(r.holes) : '', r.items.filter(Boolean).join(' ')].map(csvCell).join(',')); return; }
    if (r.kind === 'joint') { out.push([n + 1, r.qty, labels.joint, '', `${r.w.toFixed(1)} x ${r.h.toFixed(1)} x ${r.t}, ${labels.area} ${Math.round(r.area)} mm2`, '', r.items.join(' ')].map(csvCell).join(',')); return; }   // i18n-ignore: a size written into a CSV
    const ends = r.kind === 'member' ? [r.ends.map((e, k) => (e === 'fit' ? labels.fit : e === 'angle' ? `${r.angles[k]}°` : labels.square)).join(' / '), ...work].join('; ') : '';
    out.push([n + 1, r.qty, labels[r.kind], what, size, ends, r.items.filter(Boolean).join(' ')].map(csvCell).join(','));
  });
  return out.join('\n') + '\n';
}
