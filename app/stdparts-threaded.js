/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stdparts-threaded.js — 0.16 MW.1171: a threaded rod, printed screws (five heads) and printed nuts (hexagon, square) as
 * File › Standard part families (stdparts.js lists them in OWN_TEMPLATES). DOM-free.
 *
 * The thread's diameter and pitch come from the tables of threads.js (or a size of your own), never from a size's name.
 * Every head and nut measure is a proportion of ours of the thread diameter d, NOT a standard's: a bought key or wrench may
 * not fit. Screws: the head is up from the top plane, the shank down from it, so the length is measured from under the head.
 *
 *   options (all optional): family (FAMILIES, default 'iso'), length (mm, rod and screw), head (HEADS), nutShape
 *   (NUT_SHAPES), threadLength (mm from the tip; screws), and the head measures s, k (hexagon), dk, hk, sw, sd (the others)
 *   and s, height (nut), all in mm.
 *   0.16 MW.1577 (screws): drive ('none' | 'hex' | 'lobe' | 'square' | 'slot'; absent = the head's own), bit (an id of
 *   drive-sizes.js, or 'typed'/absent for sw and sd) and play (mm added on each side of a bit).
 */
import * as P from './part.js';
import * as S from './sketch.js';
import { addPolygon } from './sketch-tools.js';
import { applyPartParams } from './params-part.js';
import { THREAD_TABLES, ISO_METRIC_FINE, USER_SIZES, threadDims, isUserSize, sizeLabel } from './threads.js';
import { t } from './i18n.js';
import { MIN_HEAD, KNURL_DEPTH, words, driveOf, defaultDrive, bitOf, bitName, bitFits, fits, recessValues, recessProblem, lobeOutline } from './drive-sizes.js';   // 0.16 MW.1577
export { MIN_HEAD, KNURL_DEPTH };

export const THREADED_IDS = ['thread-rod', 'print-screw', 'print-nut'];
/** The thread families offered, in the order listed. 'yours' is every size of your own. */
export const FAMILIES = ['iso', 'isof', 'unc', 'unf', 'bsw', 'tr', 'acme', 'yours'];
export const HEADS = ['hex', 'socket', 'csk', 'thumb', 'slot'];
export const NUT_SHAPES = ['hex', 'square'];

export const MIN_LENGTH = 5, MAX_LENGTH = 500;
// a modeled thread is about 8,000 triangles a turn: more turns than this (M8 × 200) take too long to build, or do not finish
export const MAX_TURNS = 160;
export const MAX_MEASURE = 1000;
export const DEFAULT_LENGTH = { 'thread-rod': 60, 'print-screw': 30 };

// our own starting values, not a standard: all times the thread diameter d
export const HEX_FLATS = 1.6, HEX_HEIGHT = 0.65;
export const CYL_DIA = 1.5, CYL_HEIGHT = 1, CYL_SOCKET = 0.8, CYL_SOCKET_DEEP = 0.5;
export const CSK_DIA = 2, CSK_SOCKET = 0.6, CSK_SOCKET_DEEP = 0.3;   // 90°: the cone is (dk − d) / 2 high
export const THUMB_DIA = 2.5, THUMB_HEIGHT = 0.8;
export const ROUND_DIA = 1.8, ROUND_HEIGHT = 0.7, SLOT_WIDE = 0.2, SLOT_DEEP = 0.3;
export const NUT_FLATS = 1.6, NUT_HEIGHT = 0.8;
// the thumb head's straight knurl: V grooves this far apart round the head (so each ridge is at least 1.2 mm wide), this deep
export const KNURL_PITCH = 1.6;

export const HEAD_FIELDS = { hex: ['s', 'k'], socket: ['dk', 'hk', 'sw', 'sd'], csk: ['dk', 'sw', 'sd'], thumb: ['dk', 'hk'], slot: ['dk', 'hk', 'sw', 'sd'] };
export const NUT_FIELDS = ['s', 'height'];

const r4 = (v) => Number(Number(v).toFixed(4));
const f2 = (v) => String(+Number(v).toFixed(2));
export const familyName = (family) => t(family === 'iso' || family === 'isof' || family === 'yours' ? 'std.threaded.family.' + family : 'thread.ui.form.' + family);
// 0.16 MW.1577: the head's name apart from its drive (the drive is a list of its own)
export const headName = (head) => (head === 'socket' ? words('std.pscrew.headd.socket', 'Cylinder') : head === 'csk' ? words('std.pscrew.headd.csk', 'Countersunk') : t('std.pscrew.head.' + head));
export const shapeName = (shape) => t('std.pnut.shape.' + shape);
export function fieldsOf(id, opts = {}) {
  if (id !== 'print-screw') return id === 'print-nut' ? NUT_FIELDS : [];
  const head = opts.head || 'hex', own = HEAD_FIELDS[head].filter((k) => k !== 'sw' && k !== 'sd');
  return driveOf(head, opts.drive) === 'none' ? own : [...own, 'sw', 'sd'];
}

/** The sizes of a family: [{ size, form }]. */
function sizeKeys(family) {
  if (family === 'yours') return [...USER_SIZES.values()].map((e) => ({ size: e.name, form: e.form }));
  if (family === 'isof') return Object.keys(ISO_METRIC_FINE).map((size) => ({ size, form: 'iso' }));
  return Object.keys(THREAD_TABLES[family] || {}).filter((size) => !isUserSize(family, size)).map((size) => ({ size, form: family }));
}
function nameOf(form, size) {
  const g = threadDims(form, size);
  if (form === 'tr') return sizeLabel(form, size);
  if (form === 'iso' && !isUserSize(form, size) && !size.includes('×')) return size + '×' + f2(g.p);
  return size;
}
/** → [{ size, form, name, d, d1, p }] */
export function threadedSizeList(family = 'iso') {
  return sizeKeys(family).map(({ size, form }) => { const g = threadDims(form, size); return { size, form, name: nameOf(form, size), d: g.d, d1: g.d1, p: g.p }; });
}
export function threadedThread(size, opts = {}) {
  return threadedSizeList(opts.family || 'iso').find((z) => z.size === size) || null;
}

/** The starting values of a head or nut at thread diameter d, mm. */
export function startValues(id, head, d, drive) {
  if (id === 'print-nut') return { s: NUT_FLATS * d, height: NUT_HEIGHT * d };
  if (id !== 'print-screw') return {};
  const h = head || 'hex', dr = driveOf(h, drive);
  const base = {
    hex: { s: HEX_FLATS * d, k: HEX_HEIGHT * d },
    socket: { dk: CYL_DIA * d, hk: CYL_HEIGHT * d, sw: CYL_SOCKET * d, sd: CYL_SOCKET_DEEP * d },
    csk: { dk: CSK_DIA * d, sw: CSK_SOCKET * d, sd: CSK_SOCKET_DEEP * d },
    thumb: { dk: THUMB_DIA * d, hk: THUMB_HEIGHT * d },
    slot: { dk: ROUND_DIA * d, hk: ROUND_HEIGHT * d, sw: SLOT_WIDE * d, sd: SLOT_DEEP * d },
  }[h];
  if (dr === 'none' || dr === defaultDrive(h)) return base;
  if (dr === 'slot') return { ...base, sw: SLOT_WIDE * d, sd: SLOT_DEEP * d };
  // 0.16 MW.1577: the typed start of another drive: the head's hexagon socket, the width turned to that drive's shape
  const [w, deep] = h === 'socket' ? [CYL_SOCKET, CYL_SOCKET_DEEP] : h === 'csk' ? [CSK_SOCKET, CSK_SOCKET_DEEP] : [CSK_SOCKET, 0.3];
  return { ...base, sw: w * (dr === 'lobe' ? 1.1 : dr === 'square' ? 0.75 : 1) * d, sd: deep * d };
}
/** 0.16 MW.1577: the bit or key a screw's recess is sized from; null: the typed (or starting) sizes. */
function chosenBit(id, opts) {
  return id === 'print-screw' && opts.bit && opts.bit !== 'typed' ? bitOf(driveOf(opts.head || 'hex', opts.drive), opts.bit) : null;
}
/** Every value of a size: the starting values, then what was typed. */
function valuesOf(id, z, opts) {
  const v = { d: z.d, ...startValues(id, opts.head, z.d, opts.drive) };
  for (const k of fieldsOf(id, opts)) if (typeof opts[k] === 'number') v[k] = opts[k];
  const bit = chosenBit(id, opts);
  if (bit) { const head = opts.head || 'hex', r = recessValues(head, driveOf(head, opts.drive), bit, v, opts.play || 0); v.sw = r.sw; v.sd = r.sd; }   // 0.16 MW.1577
  if (id !== 'print-nut') v.l = opts.length ?? DEFAULT_LENGTH[id];
  for (const k of Object.keys(v)) v[k] = r4(v[k]);
  return v;
}

/** What is wrong with the choices for a size, in words: null, or { error }. */
export function threadedProblem(id, size, opts = {}) {
  const no = (key, vars) => ({ error: t(key, vars) });
  const z = threadedThread(size, opts);
  if (!z) return no('std.threaded.err.nosize');
  for (const k of fieldsOf(id, opts)) if (opts[k] !== undefined && opts[k] !== null && !(typeof opts[k] === 'number' && Number.isFinite(opts[k]) && opts[k] > 0 && opts[k] <= MAX_MEASURE)) return no('std.own.err.number', { max: MAX_MEASURE });
  if (id !== 'print-nut' && opts.length !== undefined && !(Number.isFinite(opts.length) && opts.length >= MIN_LENGTH && opts.length <= MAX_LENGTH)) return no('std.threaded.err.length', { min: MIN_LENGTH, max: MAX_LENGTH });
  const v = valuesOf(id, z, opts);
  if (id === 'print-nut') {
    if ((v.s - v.d) / 2 < MIN_HEAD - 1e-9) return no('std.pnut.err.wall', { s: f2(v.s), d: f2(v.d), min: f2(MIN_HEAD), least: f2(v.d + 2 * MIN_HEAD) });
    if (v.height < z.p - 1e-9) return no('std.pnut.err.low', { height: f2(v.height), pitch: f2(z.p) });
    return null;
  }
  if (v.l < 2 * z.p - 1e-9) return no('std.threaded.err.short', { length: f2(v.l), pitch: f2(z.p), least: f2(2 * z.p) });
  const run = id === 'print-screw' && opts.threadLength > 0 && opts.threadLength < v.l ? opts.threadLength : v.l;
  if (opts.thread === 'modelled' && run > MAX_TURNS * z.p + 1e-9) return no('std.threaded.err.turns', { length: f2(run), most: f2(MAX_TURNS * z.p), turns: MAX_TURNS });
  if (id !== 'print-screw') return null;
  if (opts.threadLength !== undefined && opts.threadLength !== null && !(opts.threadLength >= 2 * z.p - 1e-9 && opts.threadLength <= v.l + 1e-9)) return no('std.pscrew.err.threadlength', { least: f2(2 * z.p), length: f2(v.l) });
  const head = opts.head || 'hex', drive = driveOf(head, opts.drive);
  if (head === 'hex') { if (v.s <= v.d + 1e-9) return no('std.pscrew.err.small', { head: f2(v.s), d: f2(v.d) }); if (v.k < MIN_HEAD - 1e-9) return no('std.pscrew.err.thin', { min: f2(MIN_HEAD) }); }
  else {
    if (v.dk <= v.d + 1e-9) return no('std.pscrew.err.small', { head: f2(v.dk), d: f2(v.d) });
    if (head === 'thumb' && v.hk < MIN_HEAD - 1e-9) return no('std.pscrew.err.thin', { min: f2(MIN_HEAD) });
  }
  if (drive === 'none') return null;
  if (opts.bit && opts.bit !== 'typed') {   // 0.16 MW.1577: the same rule, for the bit's own width and depth
    const bit = chosenBit(id, opts);
    return bit && bitFits(head, drive, bit, v, opts.play || 0) ? null : { error: words('std.pscrew.err.bit', 'That bit or key does not fit this head: choose a smaller one, or Typed size.') };
  }
  const why = recessProblem(head, drive, v), high = head === 'csk' ? (v.dk - v.d) / 2 : head === 'hex' ? v.k : v.hk;
  if (why === 'deep') return no(head === 'csk' ? 'std.pscrew.err.csk' : drive === 'slot' ? 'std.pscrew.err.slot_deep' : 'std.pscrew.err.socket_deep', { deep: f2(v.sd), high: f2(high), left: f2(Math.max(0, high - v.sd)), min: f2(MIN_HEAD), d: f2(v.d) });
  if (why === 'wide') return no('std.pscrew.err.socket_wide', { sw: f2(v.sw), head: f2(head === 'hex' ? v.s : v.dk) });
  return null;
}

/** The sizes of a family that can be made with these choices, each with its values: [{ size, name, z, values }]. */
export function threadedRows(id, opts = {}) {
  const general = { family: opts.family, head: opts.head, nutShape: opts.nutShape, length: opts.length, drive: opts.drive, play: opts.play };
  // 0.16 MW.1577: with a bit chosen, each size takes that bit where it fits, else the largest that does, else its typed start
  const want = id === 'print-screw' && opts.bit && opts.bit !== 'typed';
  const bitFor = (z) => {
    const head = opts.head || 'hex', list = fits(head, driveOf(head, opts.drive), valuesOf(id, z, general), opts.play || 0);
    return (list.find((b) => b.id === opts.bit) || list[list.length - 1])?.id;
  };
  return threadedSizeList(opts.family || 'iso').map((z) => ({ z, o: want ? { ...general, bit: bitFor(z) } : general }))
    .filter(({ z, o }) => !threadedProblem(id, z.size, o)).map(({ z, o }) => ({ size: z.size, name: z.name, z, values: valuesOf(id, z, o) }));
}

// ---------------------------------------------------------------- the shapes

const TOP = { kind: 'base', name: 'top' };
function hexagon(sk, s) {
  const poly = addPolygon(sk, [0, 0], [s / Math.sqrt(3), 0], 6);
  const circ = sk.entities.find((x) => x.id === poly.circle);
  S.addConstraint(sk, 'coincident', [circ.c, S.ORIGIN]);
  S.addConstraint(sk, 'horizontal', [poly.lines[1]]);
  return S.addConstraint(sk, 'distance', [poly.lines[1], poly.lines[4]], s);
}
/** A rectangle w (along X) × h centered on the origin (the middle of a construction diagonal); its two dimensions. */
function rect(sk, w, h) {
  const a = w / 2, b = h / 2;
  const A = S.addLine(sk, [-a, -b], [a, -b]), B = S.addLine(sk, A.p2, [a, b]), C = S.addLine(sk, B.p2, [-a, b]), D = S.addLine(sk, C.p2, A.p1);
  S.addConstraint(sk, 'horizontal', [A.id]); S.addConstraint(sk, 'horizontal', [C.id]);
  S.addConstraint(sk, 'vertical', [B.id]); S.addConstraint(sk, 'vertical', [D.id]);
  const diag = S.addLine(sk, A.p1, B.p2, { construction: true });
  S.addConstraint(sk, 'midpoint', [S.ORIGIN, diag.id]);
  return { w: S.addConstraint(sk, 'distance', [B.id, D.id], w), h: S.addConstraint(sk, 'distance', [A.id, C.id], h) };
}
function circle(sk, d) {
  const c = S.addCircle(sk, S.ORIGIN, d / 2);
  return S.addConstraint(sk, 'diameter', [c.id], d);
}
/** 0.16 MW.1577: the six-lobe outline A across (drive-sizes.js lobeOutline), twelve arcs. The joints and one coordinate of each
 *  centre are dimensioned, each as a share of A, so the whole outline follows one parameter. → [[constraint, share]] */
function lobe(sk, A) {
  const o = lobeOutline(A);
  const made = (list) => list.map((x) => S.addArc(sk, x.c, x.s, x.e));
  const L = made(o.lobes), F = made(o.flutes);
  const xy = (id) => { const p = sk.entities.find((e) => e.id === id); return [p.x, p.y]; };
  const dims = [];
  const dim = (type, p, share) => dims.push([S.addConstraint(sk, type, [S.ORIGIN, p]), share]);
  for (let i = 0; i < 6; i++) {
    S.addConstraint(sk, 'coincident', [F[i].e, L[i].e]);
    S.addConstraint(sk, 'coincident', [F[i].s, L[(i + 1) % 6].s]);
    for (const p of [L[i].s, L[i].e]) { const [x, y] = xy(p); dim('hdistance', p, Math.abs(x) / A); dim('vdistance', p, Math.abs(y) / A); }
    // the centre's other coordinate follows from its joints being one radius away
    for (const c of [L[i].c, F[i].c]) { const [x, y] = xy(c); if (Math.abs(x) >= Math.abs(y)) dim('hdistance', c, Math.abs(x) / A); else dim('vdistance', c, Math.abs(y) / A); }
  }
  return dims;
}
/** The profile of the round head, turned about the part's Y axis: straight side half the height, then an arc to the top. */
function dome(sk, R, hk) {
  const h0 = hk / 2, cy = (hk * hk - R * R - h0 * h0) / (2 * (hk - h0));
  const axis = S.addLine(sk, S.ORIGIN, [0, 1], { construction: true });
  S.addConstraint(sk, 'fix', [axis.p2]);
  const base = S.addLine(sk, S.ORIGIN, [R, 0]);
  const side = S.addLine(sk, base.p2, [R, h0]);
  const back = S.addLine(sk, [0, hk], S.ORIGIN);
  const arc = S.addArc(sk, [0, cy], side.p2, back.p1);
  const centre = sk.entities.find((e) => e.id === arc.id).c;
  S.addConstraint(sk, 'horizontal', [base.id]); S.addConstraint(sk, 'vertical', [side.id]); S.addConstraint(sk, 'vertical', [back.id]);
  S.addConstraint(sk, 'vertical', [S.ORIGIN, centre]);
  return {
    R: S.addConstraint(sk, 'hdistance', [base.p1, base.p2], R),
    h0: S.addConstraint(sk, 'vdistance', [side.p1, side.p2], h0),
    hk: S.addConstraint(sk, 'vdistance', [S.ORIGIN, back.p1], hk),
  };
}

/** The part's name: family, size, length and head. */
function partName(id, z, v, opts) {
  const vars = { size: z.name, family: familyName(opts.family || 'iso'), length: f2(v.l ?? 0) };
  if (id === 'thread-rod') return t('std.rod.part', vars);
  if (id === 'print-screw') {
    const head = opts.head || 'hex', drive = driveOf(head, opts.drive), bit = chosenBit(id, opts);
    // 0.16 MW.1577: a bit, or a drive that is not the head's own, is said in the name; else the name as before
    if (!bit && drive === defaultDrive(head)) return t('std.pscrew.part', { ...vars, head: t('std.pscrew.head.' + head) });
    const said = bit ? bitName(drive, bit) : drive === 'lobe' ? words('std.pscrew.drive.name_lobe', 'six-lobe') : drive === 'square' ? words('std.pscrew.drive.name_square', 'square drive')
      : drive === 'slot' ? words('std.pscrew.drive.name_slot', 'slot') : drive === 'hex' ? words('std.pscrew.drive.name_hex', 'hex socket') : '';
    return words('std.pscrew.part_drive', '{head} screw {size} × {length} {drive}, {family}', { ...vars, head: headName(head), drive: said }).replace(' , ', ', ');
  }
  return t('std.pnut.part', { ...vars, shape: shapeName(opts.nutShape || 'hex') });
}

/**
 * The part of one size, and what a modeled thread needs: { part, row, rows, thread: null | { th, kind, face, height, length,
 * threadLength } }. `modelled`: the bore is drawn at the thread's minor size and no parameters are made.
 */
export function buildThreaded(id, size, opts = {}, modelled = false) {
  const asked = size === null ? threadedRows(id, opts)[0]?.size : size;
  const problem = threadedProblem(id, asked, opts);
  if (problem) throw new Error(problem.error);
  const z = threadedThread(asked, opts);
  const v = valuesOf(id, z, opts), head = opts.head || 'hex', drive = driveOf(head, opts.drive);
  const part = P.newPart(partName(id, z, v, opts));
  const links = [];
  const link = (target, expr) => links.push({ target, expr });
  const sketch = (draw, plane = TOP) => { const sk = S.newSketch(); const dims = draw(sk); return { f: P.addFeature(part, 'sketch', { plane, sketch: sk }), dims }; };
  const dim = (s, c, expr) => link(s.f.id + '.' + c.id, expr);
  const extrude = (s, depth, expr, extra = {}) => { const f = P.addFeature(part, 'extrude', { sketch: s.f.id, depth, ...extra }); link(f.id + '.depth', expr); return f; };
  /** A cut `deep` down from the head's top, `high` above the top plane. */
  // it starts 1 mm above the head: a cut starting on the dome's apex leaves slivers. A cut's start offset runs the way it cuts.
  const cutFromTop = (s, deep, high, highExpr) => { const f = extrude(s, r4(deep + 1), 'sd + 1', { op: 'cut', start: 'offset', startOffset: r4(-high - 1) }); link(f.id + '.startOffset', '-(' + highExpr + ' + 1)'); };
  let face = null, names = ['d', 'l'];

  if (id === 'print-nut') {
    names = ['d', 's', 'height'];
    const sk = sketch((s) => {
      const outer = (opts.nutShape || 'hex') === 'square' ? rect(s, v.s, v.s) : hexagon(s, v.s);
      return { outer, bore: circle(s, modelled ? z.d1 : v.d) };
    });
    if (sk.dims.outer.w) { dim(sk, sk.dims.outer.w, 's'); dim(sk, sk.dims.outer.h, 's'); } else dim(sk, sk.dims.outer, 's');
    if (!modelled) dim(sk, sk.dims.bore, 'd');
    const nut = extrude(sk, v.height, 'height');
    face = nut.id + '.side:' + sk.dims.bore.refs[0];   // i18n-ignore: a face name (identifier)
  } else {
    if (id === 'print-screw') {
      names = ['d', 'l', ...fieldsOf(id, opts)];
      if (head === 'hex') {
        const h = sketch((s) => ({ s: hexagon(s, v.s) }));
        dim(h, h.dims.s, 's'); extrude(h, v.k, 'k');
      } else if (head === 'socket' || head === 'thumb') {
        const h = sketch((s) => ({ dk: circle(s, v.dk) }));
        dim(h, h.dims.dk, 'dk');
        const body = extrude(h, v.hk, 'hk');
        if (head === 'thumb') P.addFeature(part, 'knurl', { faces: [{ name: body.id + '.side:' + h.dims.dk.refs[0] }], style: 'straight', pitch: KNURL_PITCH, depth: KNURL_DEPTH, helix: 30, chamfer: KNURL_DEPTH });
      } else if (head === 'csk') {
        const high = (v.dk - v.d) / 2;
        const h = sketch((s) => ({ d: circle(s, v.d) }));
        dim(h, h.dims.d, 'd');
        extrude(h, high, '(dk - d) / 2', { taper: CSK_TAPER });
      } else {
        const h = sketch((s) => dome(s, v.dk / 2, v.hk), { kind: 'base', name: 'front' });
        dim(h, h.dims.R, 'dk / 2'); dim(h, h.dims.h0, 'hk / 2'); dim(h, h.dims.hk, 'hk');
        P.addFeature(part, 'revolve', { sketch: h.f.id, op: 'add', angle: 360 });
      }
      if (drive !== 'none') {   // 0.16 MW.1577: the recess of the chosen drive, cut from the head's top
        const [high, highExpr] = head === 'csk' ? [(v.dk - v.d) / 2, '(dk - d) / 2'] : head === 'hex' ? [v.k, 'k'] : [v.hk, 'hk'];
        let c;
        if (drive === 'hex') { c = sketch((s) => ({ sw: hexagon(s, v.sw) })); dim(c, c.dims.sw, 'sw'); }
        else if (drive === 'square') { c = sketch((s) => rect(s, v.sw, v.sw)); dim(c, c.dims.w, 'sw'); dim(c, c.dims.h, 'sw'); }
        else if (drive === 'lobe') { c = sketch((s) => ({ all: lobe(s, v.sw) })); for (const [k, share] of c.dims.all) dim(c, k, 'sw * ' + share.toFixed(10)); }
        else {
          const [long, expr] = head === 'hex' ? [v.s * 2 / Math.sqrt(3) + 2, 's * ' + (2 / Math.sqrt(3)).toFixed(10) + ' + 2'] : [v.dk + 2, 'dk + 2'];
          c = sketch((s) => rect(s, v.sw, r4(long))); dim(c, c.dims.w, 'sw'); dim(c, c.dims.h, expr);
        }
        cutFromTop(c, v.sd, high, highExpr);
      }
    }
    const shank = sketch((s) => ({ d: circle(s, v.d) }));
    dim(shank, shank.dims.d, 'd');
    const rod = extrude(shank, v.l, 'l', { reverse: true });
    face = rod.id + '.side:' + shank.dims.d.refs[0];   // i18n-ignore: a face name (identifier)
  }
  part.material = id === 'thread-rod' ? { name: 'Steel', density: 7.85 } : { name: 'PLA', density: 1.24 };   // i18n-ignore: material names stored in the file
  part.stdPart = { family: id, size: z.size, ...(id !== 'print-nut' ? { length: v.l } : {}) };   // the file keeps these (mate-read.js); the name says family and head
  if (id === 'print-screw') {   // 0.16 MW.1577: what Standard part needs to start again from this screw
    const bit = chosenBit(id, opts), play = opts.play > 0 ? r4(opts.play) : 0;
    Object.assign(part.stdPart, { threads: opts.family || 'iso', head, drive, bit: bit ? bit.id : 'typed', ...(play ? { play } : {}) });
    for (const k of fieldsOf(id, opts)) if (typeof opts[k] === 'number' && !(bit && (k === 'sw' || k === 'sd'))) part.stdPart[k] = opts[k];
    if (play) part.printClearance = play;
  }

  if (!modelled) {
    const rows = threadedRows(id, opts).map((r) => (r.size === z.size ? { ...r, values: v } : r));
    if (!rows.some((r) => r.size === z.size)) rows.push({ size: z.size, name: z.name, values: v });
    const pick = (o) => Object.fromEntries(names.map((n) => [n, o[n]]));
    part.params = { vars: names.map((n) => ({ name: n, expr: String(v[n]) })), links };
    part.configs = { rows: rows.map((r) => ({ name: r.name, values: pick(r.values) })), active: z.name };
    const res = applyPartParams(part);
    if (res && res.ok === false) throw new Error('The template does not solve: ' + (res.errors || []).map((e) => e.message).join('; '));   // i18n-ignore (developer message: the test solves every size)
  }
  const kind = id === 'thread-rod' ? 'rod' : id === 'print-screw' ? 'screw' : 'nut';
  const th = { form: z.form, size: z.size, d: z.d, d1: z.d1, p: z.p };
  return { part, size: z.size, thread: { th, kind, face, height: v.height, length: v.l, threadLength: id === 'print-screw' && opts.threadLength && opts.threadLength < v.l - 1e-9 ? r4(opts.threadLength) : null } };
}
/** Extrude taper (°) that opens a 90° countersunk cone upward: 45° each side. */
const CSK_TAPER = -45;
