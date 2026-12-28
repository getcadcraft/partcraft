/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stdparts.js — parametric part templates for mechanical standard parts (0.5 MQ.4). DOM-free: Node runs it
 * (tools/partcraft-test/test-stdparts.mjs). The sizes come from shapes/parts.js, a byte-identical copy of the site's
 * lib/shapes/parts.js (tools/shapes/sync.mjs) — the same tables CadCraft's Standard tab and the library's
 * items/standard-parts are made from.
 *
 *   TEMPLATES                     [{ id (= parts.js family id), name, standard, params: [names] }] — the families with a
 *                                 template (the spur gear is the Gear feature: involute teeth, 0.13 MW.18)
 *   templateSizes(id)             → [{ size, name }] the sizes (configurations) a template has
 *   makeTemplate(id, size)        → a part (part.js shape): fully constrained sketches whose dimensions are driven by
 *                                 parameters, one configuration per size of the table (configs.js rows), the chosen
 *                                 size active. Open it with P.toJSON → openText, like any part file.
 *
 * What each template models (mm, Y up; threads are not modelled, as the drawing convention leaves them out):
 *   hex bolts / screws (ISO 4017, ISO 4014, ASME B18.2.1)  head: hexagon across flats `s`, `k` high, up from the top plane;
 *                                                          shank: Ø`d`, `l` long, down from it
 *   hex nuts (ISO 4032, ASME B18.2.2)                       hexagon `s` with a Ø`d` hole (the thread's nominal size), `height` (m)
 *   plain washers (ISO 7089)                                ring Ø`d2` / Ø`d1`, `h` thick
 *   parallel pins (ISO 2338)                                Ø`d` × `l` (the end chamfers are left out)
 *   deep groove ball bearings (ISO 15)                      the boundary envelope: ring Ø`D` / Ø`d`, `B` wide
 *   parallel keys (DIN 6885-1, form A)                      round-ended `b` × `l`, `h` high
 *   spur gears (ISO 54 modules, ISO 53 basic rack)          one Gear feature on the top plane: module `module`, `teeth`, face `width`, `bore`; 20°
 *                                                           pressure angle, no backlash; each size (module) is a configuration
 * The part's material is steel (7.85 g/cm³), so the mass panel and the BOM read a weight.
 *
 * PartCraft's own families (0.15 MW.734; OWN_TEMPLATES, a second list beside TEMPLATES: they are not in shapes/parts.js, whose tables are
 * shared). ALL_TEMPLATES is what the pickers list.
 *   rivet nuts M3 to M10 (rivet-nut.js, our own typical sizes)   flange Ø`D`, `k` high, up from the top plane; round body Ø`b`, `l` long,
 *                                                          down from it; bore Ø`d` through both; one configuration per size and grip range
 *
 *   round nuts M5 to M12 (0.16 MW.1105)                    ring Ø`D` (the hex nut's width across flats unless typed; at least 1 mm of wall round the thread),
 *                                                          `height` (the hex nut's m), bore Ø`d` (a modeled thread: the minor size); one configuration per size
 *   hammer-head bolts M5 to M12 (0.16 MW.1105)             head a rectangle `hl` × `hw`, `hk` high, centered, up from the top plane; shank Ø`d`, `l` long, down from it.
 *                                                          Starting values of ours, not a standard's: hw = 1.15 d (it must pass a profile's slot), hl = 2 d, hk = 0.8 d; no drive
 *
 * Modeled thread (0.14 MW.217), hex bolts, screws and nuts only (0.16 MW.1105: and the two above): makeTemplate(id, size, { thread: 'modelled', clearance (mm,
 * radial), length (mm, screws and bolts) }) gives one size (no parameters or configurations: the thread would not follow
 * them) with a real helical thread for printing: a Thread feature (threads.js) on the nut's bore, drawn at the thread's minor
 * size, or on the shank (ISO 4017: the whole shank; ISO 4014 and inch bolts: the standard's b from the tip), and a lead-in
 * cut 30° to the axis at both ends of the bore or at the tip. part.stdPart keeps the choice.
 */
import * as P from './part.js';
import * as S from './sketch.js';
import { addPolygon, addSlot } from './sketch-tools.js';
import { applyPartParams } from './params-part.js';
import { PART_FAMILIES, partSizes, partOptions, makePart, PART_STANDARDS, nominalLengths } from './shapes/parts.js';
import { threadDims, DEFAULT_CLEARANCE } from './threads.js';   // 0.14 MW.217
import { t } from './i18n.js';
import { defaultMate } from './mate-defaults.js';   // ORS4.16
import { THREADED_IDS, DEFAULT_LENGTH, buildThreaded, threadedRows, threadedProblem, threadedThread } from './stdparts-threaded.js';   // 0.16 MW.1171
import { RIVET_NUTS, RIVET_SIZES, rivetBody, rivetBodyD, gripText } from './rivet-nut.js';   // 0.15 MW.734

const IN = 25.4;
const num = (v) => String(Number(Number(v).toFixed(4)));
export const TEMPLATES = [
  ['iso4017', ['d', 's', 'k', 'l']], ['iso4014', ['d', 's', 'k', 'l']], ['asme-hex-bolt', ['d', 's', 'k', 'l']],
  ['iso4032', ['d', 's', 'height']], ['asme-hex-nut', ['d', 's', 'height']], ['iso7089', ['d1', 'd2', 'h']], ['iso2338', ['d', 'l']],
  ['iso15', ['d', 'D', 'B']], ['din6885', ['b', 'h', 'l']],
  ['spur-gear', ['module', 'teeth', 'width', 'bore']],
].map(([id, params]) => { const f = PART_FAMILIES.find((x) => x.id === id); return { id, name: f.name, standard: f.standard, title: PART_STANDARDS[f.standard].title, params }; });
/** 0.15 MW.734: families of PartCraft's own, not of a standard (names are read when shown, never at import). */
export const OWN_TEMPLATES = [
  { id: 'rivet-nut', get name() { return t('std.rivet.name'); }, get standard() { return t('std.rivet.standard'); }, params: ['d', 'D', 'k', 'b', 'l'] },
  { id: 'round-nut', get name() { return t('std.roundnut.name'); }, get standard() { return t('std.roundnut.standard'); }, params: ['d', 'D', 'height'] },   // 0.16 MW.1105
  { id: 'hammer-bolt', get name() { return t('std.hammer.name'); }, get standard() { return t('std.hammer.standard'); }, params: ['d', 'hl', 'hw', 'hk', 'l'] },   // 0.16 MW.1105
  // 0.16 MW.1171: a threaded rod, printed screws and nuts (stdparts-threaded.js)
  { id: 'thread-rod', get name() { return t('std.rod.name'); }, get standard() { return t('std.rod.standard'); }, params: ['d', 'l'] },
  { id: 'print-screw', get name() { return t('std.pscrew.name'); }, get standard() { return t('std.pscrew.standard'); }, params: ['d', 'l', 's', 'k'] },
  { id: 'print-nut', get name() { return t('std.pnut.name'); }, get standard() { return t('std.pnut.standard'); }, params: ['d', 's', 'height'] },
];
export const ALL_TEMPLATES = [...TEMPLATES, ...OWN_TEMPLATES];
export const findTemplate = (id) => ALL_TEMPLATES.find((x) => x.id === id) || null;

// ---------------------------------------------------------------- 0.16 MW.1105: a round nut and a hammer-head bolt
/** The family whose sizes (thread and pitch, height, lengths) our own two take. */
const BASE = { 'round-nut': 'iso4032', 'hammer-bolt': 'iso4017' };
const baseOf = (id) => BASE[id] || id;
/**
 * Our own starting values for the hammer head, from the thread size d (mm): width 1.15 d (it must pass the slot of a profile),
 * length 2 d, height 0.8 d. They are not a standard's: check them against the slot of your own profile.
 */
export const HAMMER = { hw: 1.15, hl: 2, hk: 0.8 };
export const MIN_WALL = 1;   // mm of ring left round the thread of a round nut
export const MAX_OWN = 1000;   // mm: the dialogs' limit for a typed outside diameter or head size
const inRange = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_OWN;
/** The thread size and starting values of an own family at one size (the hex rows it takes them from), mm. */
function ownValues(id, size) {
  const x = makePart(baseOf(id), size, partOptions(baseOf(id), size)).part.dims;
  if (id === 'round-nut') return { d: x.d, D: x.s, height: x.m };
  return { d: x.d, hl: HAMMER.hl * x.d, hw: HAMMER.hw * x.d, hk: HAMMER.hk * x.d, l: x.l };
}
/**
 * What a person typed for an own family at a size, checked: null, or { error } in words. opts: D (round nut: outside diameter),
 * hl, hw, hk (hammer-head bolt: the head's length, width and height); a field left out takes the starting value.
 */
export function ownProblem(id, size, opts = {}) {
  if (THREADED_IDS.includes(id)) return threadedProblem(id, size, opts);   // 0.16 MW.1171
  if (id !== 'round-nut' && id !== 'hammer-bolt') return null;
  const base = ownValues(id, size), no = (key, vars) => ({ error: t(key, vars) }), f = (v) => String(+Number(v).toFixed(2));
  const keys = id === 'round-nut' ? ['D'] : ['hl', 'hw', 'hk'];
  for (const k of keys) if (opts[k] !== undefined && opts[k] !== null && !inRange(opts[k])) return no('std.own.err.number', { max: MAX_OWN });
  const v = { ...base, ...Object.fromEntries(keys.filter((k) => typeof opts[k] === 'number').map((k) => [k, opts[k]])) };
  if (id === 'round-nut') {
    const wall = (v.D - v.d) / 2;
    if (wall < MIN_WALL - 1e-9) return no('std.roundnut.err.wall', { D: f(v.D), d: f(v.d), wall: f(Math.max(0, wall)), min: f(MIN_WALL), least: f(v.d + 2 * MIN_WALL) });
    return null;
  }
  if (v.hl <= v.d + 1e-9 || v.hw <= v.d + 1e-9) return no('std.hammer.err.small', { hl: f(v.hl), hw: f(v.hw), d: f(v.d) });
  return null;
}

/** One row per rivet nut size and grip range; `size` is 'M5/0' (short) or 'M5/1' (long). */
function rivetRows() {
  return RIVET_SIZES.flatMap((s) => RIVET_NUTS[s].grips.map(([lo, hi], i) => ({
    size: s + '/' + i, name: t('std.rivet.config', { size: s, lo: gripText(lo), hi: gripText(hi) }), title: t('std.rivet.title', { size: s, lo: gripText(lo), hi: gripText(hi) }),
    values: { d: RIVET_NUTS[s].thread, D: RIVET_NUTS[s].flange, k: RIVET_NUTS[s].flangeH, b: rivetBodyD(s), l: rivetBody(s, i) },
  })));
}

const TOP = { kind: 'base', name: 'top' };

/** A hexagon across flats `s` about the sketch origin, one flat along X; returns the across-flats dimension. */
function hexagon(sk, s) {
  const e = s * 2 / Math.sqrt(3);
  const poly = addPolygon(sk, [0, 0], [e / 2, 0], 6);
  const circ = sk.entities.find((x) => x.id === poly.circle);
  S.addConstraint(sk, 'coincident', [circ.c, S.ORIGIN]);
  S.addConstraint(sk, 'horizontal', [poly.lines[1]]);
  return S.addConstraint(sk, 'distance', [poly.lines[1], poly.lines[4]], s);
}
/** A circle Ø`d` about the origin; returns its diameter dimension. */
function round(sk, d) {
  const c = S.addCircle(sk, S.ORIGIN, d / 2);
  return S.addConstraint(sk, 'diameter', [c.id], d);
}

/** One configuration row per size: { name, values } in the template's parameters (mm). */
function rows(id, opts = {}) {
  if (THREADED_IDS.includes(id)) return threadedRows(id, opts);   // 0.16 MW.1171
  if (id === 'rivet-nut') return rivetRows();
  if (id === 'round-nut' || id === 'hammer-bolt') {   // 0.16 MW.1105: one configuration per size of the hex nut or screw it takes its sizes from
    return partSizes(baseOf(id)).filter((z) => z.size.startsWith('M') && +z.size.slice(1) <= 12).map((z) => {
      const v = ownValues(id, z.size);
      for (const k of Object.keys(v)) v[k] = Number(v[k].toFixed(4));
      return { name: id === 'round-nut' ? z.size : makePart('iso4017', z.size, partOptions('iso4017', z.size)).part.sizeText, size: z.size, values: v };
    });
  }
  return partSizes(id).map((z) => {
    const p = makePart(id, z.size, partOptions(id, z.size)).part, x = p.dims;
    const values = {
      iso4017: { d: x.d, s: x.s, k: x.k, l: x.l }, iso4014: { d: x.d, s: x.s, k: x.k, l: x.l }, 'asme-hex-bolt': { d: x.d, s: x.s, k: x.k, l: x.l },
      iso4032: { d: x.d, s: x.s, height: x.m }, 'asme-hex-nut': { d: x.d, s: x.s, height: x.m }, iso7089: { d1: x.d1, d2: x.d2, h: x.h },
      iso2338: { d: x.d, l: x.l }, iso15: { d: x.d, D: x.D, B: x.B }, din6885: { b: x.b, h: x.h, l: x.l },
      'spur-gear': { module: x.m, teeth: x.z, width: x.width, bore: x.bore },
    }[id];
    for (const k of Object.keys(values)) values[k] = Number(values[k].toFixed(4));
    return { name: p.sizeText, size: z.size, values };
  });
}

/** The starting values of a size's row ({ d, D, … } mm), or null. */
export const templateValues = (id, size, opts = {}) => (rows(id, opts).find((r) => r.size === size) || null)?.values || null;

/** The sizes a template opens at: [{ size, name }] (name = the configuration's, e.g. "M10 × 40"). */
export const templateSizes = (id, opts = {}) => rows(id, opts).map((r) => ({ size: r.size, name: r.name }));

// ---------------------------------------------------------------- 0.14 MW.217: a modeled thread

/** The families that can carry a modeled thread, and which side of it they are. */
export const THREADABLE = { iso4017: 'screw', iso4014: 'screw', 'asme-hex-bolt': 'screw', iso4032: 'nut', 'asme-hex-nut': 'nut', 'round-nut': 'nut', 'hammer-bolt': 'screw', 'thread-rod': 'rod', 'print-screw': 'screw', 'print-nut': 'nut' };
export const MAX_CLEARANCE = 1;   // mm: the dialogs' limit
export const goodClearance = (c) => typeof c === 'number' && Number.isFinite(c) && c >= 0 && c <= MAX_CLEARANCE;
const lengthOpt = (id, mm) => ({ length: id === 'asme-hex-bolt' ? mm / IN : mm });   // parts.js takes the inch family's length in inches

/** The thread of a size: { form, size, d, d1, p } (ISO metric coarse; UNC for the inch families), or null. */
export function threadOf(id, size, opts = {}) {
  if (THREADED_IDS.includes(id)) { const x = threadedThread(size, opts); return x ? { form: x.form, size: x.size, d: x.d, d1: x.d1, p: x.p } : null; }   // 0.16 MW.1171
  const z = THREADABLE[id] ? partSizes(baseOf(id)).find((x) => x.size === size) : null;
  if (!z) return null;
  const form = id.startsWith('asme') ? 'unc' : 'iso', name = form === 'unc' ? z.label : z.size;
  const g = threadDims(form, name);
  return g ? { form, size: name, d: g.d, d1: g.d1, p: g.p } : null;
}

/** The nominal lengths a screw or bolt can be made at: [{ length (mm), name }]. */
export function templateLengths(id, size) {
  if (THREADABLE[id] !== 'screw' || THREADED_IDS.includes(id)) return [];   // 0.16 MW.1171: those take a typed length
  return nominalLengths(baseOf(id)).flatMap((length) => { const r = makePart(baseOf(id), size, lengthOpt(id, length)); return r.ok ? [{ length, name: r.part.sizeText }] : []; });
}

/** A cut turned about the part's Y axis: the region through the [radius, height] corners. */
function turnedCut(part, corners) {
  const sk = S.newSketch();
  S.addLine(sk, [0, 0], [0, 1], { construction: true });
  const first = S.addLine(sk, corners[0], corners[1]);
  let last = first;
  for (let k = 2; k < corners.length; k++) last = S.addLine(sk, last.p2, corners[k]);
  S.addLine(sk, last.p2, first.p1);
  const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  return P.addFeature(part, 'revolve', { sketch: f.id, op: 'cut', angle: 360 });
}

const LEAD = Math.tan(30 * Math.PI / 180);   // the lead-in makes 30° with the thread's axis

/** The thread and its lead-ins on a built template: the round face `face`; a nut `height` high, or a shank `length` long. */
function modelThread(part, { th, kind, face, threadLength, height, length, clearance }) {
  P.addFeature(part, 'thread', { faces: [{ name: face }], form: th.form, size: th.size, length: threadLength, flip: false, modelled: true, clearance, hand: 'right' });
  const over = 0.25 * th.p;
  if (kind === 'nut') {
    // from the thread's major radius (with the clearance) on the end face in to just inside the bore
    const R = th.d / 2 + clearance, rin = 0.45 * th.d1, deep = (R - rin) / LEAD;
    for (const [y, into] of [[0, 1], [height, -1]]) turnedCut(part, [[rin, y - into * over], [R + over * LEAD, y - into * over], [rin, y + into * deep]]);
  } else {
    // from the thread's root radius (less the clearance) on the tip face out to past the crest
    const r0 = th.d1 / 2 - clearance, out = th.d / 2 + over;
    turnedCut(part, [[r0 - over * LEAD, -length - over], [out, -length - over], [out, -length + (out - r0) / LEAD]]);
    if (kind === 'rod') turnedCut(part, [[r0 - over * LEAD, over], [out, over], [out, -(out - r0) / LEAD]]);   // 0.16 MW.1171
  }
}

/** The part for a family, set to one of its sizes (default the first). opts: see the top of this file. */
export function makeTemplate(id, size = null, opts = {}) {
  const tpl = findTemplate(id);
  if (!tpl) throw new Error('No template for ' + id);   // i18n-ignore (developer message: the UI lists only ALL_TEMPLATES)
  if (THREADED_IDS.includes(id)) return makeThreaded(id, size, opts);   // 0.16 MW.1171
  const all = rows(id);
  const row = all.find((r) => r.size === size) || all[0];
  const th = opts.thread === 'modelled' ? threadOf(id, row.size) : null;
  // 0.16 MW.1105: a typed outside diameter or head size is honored at creation (for this size's row; a modeled thread has one size)
  const typed = ownProblem(id, row.size, opts);
  if (typed) throw new Error(typed.error);
  const own = Object.fromEntries((id === 'round-nut' ? ['D'] : id === 'hammer-bolt' ? ['hl', 'hw', 'hk'] : []).filter((k) => typeof opts[k] === 'number').map((k) => [k, Number(opts[k].toFixed(4))]));
  if (Object.keys(own).length) row.values = { ...row.values, ...own };
  const v = { ...row.values };
  const clearance = th ? opts.clearance ?? DEFAULT_CLEARANCE : 0;
  if (th && !goodClearance(clearance)) throw new Error('Bad clearance ' + clearance);   // i18n-ignore (developer message: the dialogs check it first)
  if (th && THREADABLE[id] === 'screw' && opts.length) {
    if (!makePart(baseOf(id), row.size, lengthOpt(id, opts.length)).ok) throw new Error('Bad length ' + opts.length);   // i18n-ignore (developer message: the dialogs offer templateLengths)
    v.l = Number(opts.length.toFixed(4));
  }
  let face = null;   // the round face a modeled thread goes on
  const part = P.newPart(id === 'rivet-nut' ? row.title : id === 'round-nut' || id === 'hammer-bolt' ? tpl.name + ' ' + row.name : tpl.name + ' ' + tpl.standard);
  const links = [];
  const sketch = (draw) => { const sk = S.newSketch(); const dims = draw(sk); return { f: P.addFeature(part, 'sketch', { plane: TOP, sketch: sk }), dims }; };
  const extrude = (sk, depth, expr, extra = {}) => { const f = P.addFeature(part, 'extrude', { sketch: sk.f.id, depth, ...extra }); links.push({ target: f.id + '.depth', expr }); return f; };
  const dim = (sk, c, expr) => links.push({ target: sk.f.id + '.' + c.id, expr });
  switch (id) {
    case 'rivet-nut': {   // 0.15 MW.734: the flange up from the top plane, the body down from it, the bore through both
      const flange = sketch((s) => ({ D: round(s, v.D), d: round(s, v.d) }));
      dim(flange, flange.dims.D, 'D'); dim(flange, flange.dims.d, 'd');
      extrude(flange, v.k, 'k');
      const body = sketch((s) => ({ b: round(s, v.b), d: round(s, v.d) }));
      dim(body, body.dims.b, 'b'); dim(body, body.dims.d, 'd');
      extrude(body, v.l, 'l', { reverse: true });
      part.stdPart = { family: id, size: row.size };   // the fastener finder counts it as a nut (asm-fasteners.js)
      break;
    }
    case 'round-nut': {   // 0.16 MW.1105: the ring Ø`D`, `height` high, the bore at the thread's nominal size (a modeled thread: its minor size)
      const sk = sketch((s) => ({ D: round(s, v.D), d: round(s, th ? th.d1 : v.d) }));
      dim(sk, sk.dims.D, 'D'); if (!th) dim(sk, sk.dims.d, 'd');
      const nut = extrude(sk, v.height, 'height');
      face = nut.id + '.side:' + sk.dims.d.refs[0];   // i18n-ignore: a face name (identifier)
      break;
    }
    case 'hammer-bolt': {   // 0.16 MW.1105: the head a rectangle `hl` × `hw`, `hk` high, up from the top plane; the shank Ø`d`, `l` long, down from it
      const head = sketch((s) => {
        const a = v.hl / 2, b = v.hw / 2;
        const A = S.addLine(s, [-a, -b], [a, -b]), B = S.addLine(s, A.p2, [a, b]), C = S.addLine(s, B.p2, [-a, b]), D = S.addLine(s, C.p2, A.p1);
        S.addConstraint(s, 'horizontal', [A.id]); S.addConstraint(s, 'horizontal', [C.id]);
        S.addConstraint(s, 'vertical', [B.id]); S.addConstraint(s, 'vertical', [D.id]);
        // centered on the origin: the corners are mirrored about two fixed construction lines through it
        const ay = S.addLine(s, S.ORIGIN, [0, 1], { construction: true }), ax = S.addLine(s, S.ORIGIN, [1, 0], { construction: true });
        S.addConstraint(s, 'vertical', [ay.id]); S.addConstraint(s, 'fix', [ay.p2]);
        S.addConstraint(s, 'horizontal', [ax.id]); S.addConstraint(s, 'fix', [ax.p2]);
        S.addConstraint(s, 'symmetric', [A.p1, A.p2, ay.id]); S.addConstraint(s, 'symmetric', [A.p1, C.p2, ax.id]);
        return { hl: S.addConstraint(s, 'distance', [B.id, D.id], v.hl), hw: S.addConstraint(s, 'distance', [A.id, C.id], v.hw) };
      });
      dim(head, head.dims.hl, 'hl'); dim(head, head.dims.hw, 'hw');
      extrude(head, v.hk, 'hk');
      const shank = sketch((sk) => ({ d: round(sk, v.d) }));
      dim(shank, shank.dims.d, 'd');
      const rod = extrude(shank, v.l, 'l', { reverse: true });
      face = rod.id + '.side:' + shank.dims.d.refs[0];   // i18n-ignore: a face name (identifier)
      break;
    }
    case 'iso4017': case 'iso4014': case 'asme-hex-bolt': {
      const head = sketch((sk) => ({ s: hexagon(sk, v.s) }));
      dim(head, head.dims.s, 's');
      extrude(head, v.k, 'k');
      const shank = sketch((sk) => ({ d: round(sk, v.d) }));
      dim(shank, shank.dims.d, 'd');
      const rod = extrude(shank, v.l, 'l', { reverse: true });
      face = rod.id + '.side:' + shank.dims.d.refs[0];   // i18n-ignore: a face name (identifier)
      break;
    }
    case 'iso4032': case 'asme-hex-nut': {
      const sk = sketch((s) => ({ s: hexagon(s, v.s), d: round(s, th ? th.d1 : v.d) }));   // a modeled thread: the bore at the minor size
      dim(sk, sk.dims.s, 's'); if (!th) dim(sk, sk.dims.d, 'd');
      const nut = extrude(sk, v.height, 'height');   // "m" is the metre in an expression
      face = nut.id + '.side:' + sk.dims.d.refs[0];   // i18n-ignore: a face name (identifier)
      break;
    }
    case 'iso7089': {
      const sk = sketch((s) => ({ d2: round(s, v.d2), d1: round(s, v.d1) }));
      dim(sk, sk.dims.d2, 'd2'); dim(sk, sk.dims.d1, 'd1');
      extrude(sk, v.h, 'h');
      break;
    }
    case 'iso2338': {
      const sk = sketch((s) => ({ d: round(s, v.d) }));
      dim(sk, sk.dims.d, 'd');
      extrude(sk, v.l, 'l');
      break;
    }
    case 'iso15': {
      const sk = sketch((s) => ({ D: round(s, v.D), d: round(s, v.d) }));
      dim(sk, sk.dims.D, 'D'); dim(sk, sk.dims.d, 'd');
      extrude(sk, v.B, 'B');
      break;
    }
    case 'spur-gear': {
      const g = P.addFeature(part, 'gear', { kind: 'spur', plane: TOP, module: v.module, teeth: v.teeth, width: v.width, bore: v.bore });
      for (const k of ['module', 'teeth', 'width', 'bore']) links.push({ target: g.id + '.' + k, expr: k });
      break;
    }
    case 'din6885': {
      const sk = sketch((s) => {
        const half = (v.l - v.b) / 2;
        const slot = addSlot(s, [-half, 0], [half, 0], v.b);
        const [ca, cb] = slot.centres;
        S.addConstraint(s, 'horizontal', [ca, cb]);
        // symmetric about a fixed construction line up the Y axis through the origin
        const ax = S.addLine(s, S.ORIGIN, [0, 1], { construction: true });
        S.addConstraint(s, 'vertical', [ax.id]);
        S.addConstraint(s, 'fix', [ax.p2]);
        S.addConstraint(s, 'symmetric', [ca, cb, ax.id]);
        return { len: S.addConstraint(s, 'distance', [ca, cb], v.l - v.b), r: S.addConstraint(s, 'radius', [slot.arcs[0]], v.b / 2) };
      });
      dim(sk, sk.dims.len, 'l - b'); dim(sk, sk.dims.r, 'b / 2');
      extrude(sk, v.h, 'h');
      break;
    }
  }
  part.material = { name: 'Steel', density: 7.85 };
  const mate = defaultMate(id, row.size);   // ORS4.16: how it snaps in an assembly (mate-rules.js)
  if (mate) part.mate = mate;
  part.params = { vars: tpl.params.map((name) => ({ name, expr: num(v[name]) })), links };
  part.configs = { rows: all.map((r) => ({ name: r.name, values: r.values })), active: row.name };
  const res = applyPartParams(part);
  if (res && res.ok === false) throw new Error('The template does not solve: ' + (res.errors || []).map((e) => e.message).join('; '));   // i18n-ignore (developer message: the test solves every size)
  if (th) {
    delete part.params; delete part.configs;   // one size: the thread and the lead-ins would not follow a parameter
    const kind = THREADABLE[id];
    const dims = kind === 'screw' ? makePart(baseOf(id), row.size, lengthOpt(id, v.l)).part.dims : null;
    modelThread(part, { th, kind, face, clearance, height: v.height, length: v.l, threadLength: dims && id !== 'iso4017' && dims.b < v.l ? dims.b : null });
    part.name = t('std.thread.name', { name: part.name });
    part.stdPart = { family: id, size: row.size, ...(kind === 'screw' ? { length: v.l } : {}), thread: 'modelled', clearance };
  }
  return part;
}

/** 0.16 MW.1171: a threaded rod, printed screw or nut; with a modeled thread, one size with its thread and lead-ins. */
function makeThreaded(id, size, opts) {
  const modelled = opts.thread === 'modelled';
  const clearance = modelled ? opts.clearance ?? DEFAULT_CLEARANCE : 0;
  if (modelled && !goodClearance(clearance)) throw new Error('Bad clearance ' + clearance);   // i18n-ignore (developer message: the dialogs check it first)
  const made = buildThreaded(id, size, { ...opts, length: opts.length || DEFAULT_LENGTH[id] }, modelled);
  if (modelled) {
    const x = made.thread;
    modelThread(made.part, { ...x, clearance });
    made.part.name = t('std.thread.name', { name: made.part.name });
    Object.assign(made.part.stdPart, { thread: 'modelled', clearance });
  }
  return made.part;
}
