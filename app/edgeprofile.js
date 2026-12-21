// SPDX-License-Identifier: Apache-2.0
/* i18n-ignore-file: words go through t(); the rest are identifiers. */
/**
 * edgeprofile.js — the Edge profile feature's data (0.15 MW.335; DOM-free): the outline a router bit leaves, the router bits kept
 * in the tool library, and the reader of the saved step. Own design: plain geometry from the typed sizes, no tables.
 *
 *   edgeprofile { edges: [EdgeRef] (straight edges between flat faces), bit: { kind, name, …sizes } (a copy, so the part does not
 *                 change when the library does), depth (mm down from the face the base rides on; 0 = the bit's own height), flip }
 *
 * Frame of an outline: the edge sits at the origin; x runs INTO the part from the side face (the bit's guide line is x = 0), y runs
 * DOWN from the face the base rides on (the top of the cutter is y = 0). A bit's cutting line is a list of straight and round
 * pieces from (W, 0) on the base face to (0, H) on the side face. Lowering the cutter by `depth` instead of H shifts the line by
 * depth − H: less deep leaves a flat on the side face, deeper cuts a step on the base face.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

/** kind → the size names it takes, in the order shown. `s` is a shoulder (a small square step on both faces); 0 = none. */
export const BIT_KINDS = {
  roundover: ['r', 's'], cove: ['r'], ogee: ['r1', 'r2', 's'], romanogee: ['r1', 'r2', 's'], bead: ['r', 's'],
  rabbet: ['w', 'd'], chamfer: ['a', 'h'], vgroove: ['a', 'd'],
};
export const BIT_DEFAULT_SIZES = {
  roundover: { r: 6, s: 0 }, cove: { r: 6 }, ogee: { r1: 4, r2: 4, s: 0 }, romanogee: { r1: 4, r2: 4, s: 0 }, bead: { r: 4, s: 2 },
  rabbet: { w: 10, d: 6 }, chamfer: { a: 45, h: 6 }, vgroove: { a: 90, d: 4 },
};
export const isAngle = (name) => name === 'a';
/** 0.16: the bit kinds an Outward step takes: it adds a foot or brim instead of cutting. */
export const OUTWARD_KINDS = ['cove', 'chamfer'];
/**
 * The region an Outward step ADDS, in the edge's frame (x into the part from the side face, y down from the base face's plane): it lies at
 * x from -W to 0 and y from 0 to H. cove: the concave quarter round of radius r tangent to both faces (W = H = r); chamfer: the straight line
 * from (-W, 0) to (0, H) with `a` the angle at the base and `h` = H. → { W, H, poly (the corners, the round in `seg` steps), pieces (the line from (-W,0) to (0,H)) }
 */
export function outwardShape(bit, seg = 16) {
  if (!OUTWARD_KINDS.includes(bit?.kind)) throw new Error(t('edgeprofile.err.outward_kind'));
  checkBit(bit.kind, bit);
  if (bit.kind === 'cove') {
    const r = bit.r, pts = [];
    const n = Math.max(2, Math.floor(seg));
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * i / n; pts.push([-r + r * Math.cos(a), r + r * Math.sin(a)]); }
    return { W: r, H: r, poly: [[0, 0], [-r, 0], ...pts.slice(1)], pieces: [arc([-r, r], r, -Math.PI / 2, 0)] };
  }
  const H = bit.h, W = H / Math.tan(bit.a * Math.PI / 180);
  return { W, H, poly: [[0, 0], [-W, 0], [0, H]], pieces: [line([-W, 0], [0, H])] };
}

const MAX = 1e4;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** The one thing wrong with a bit, as { key, size }, or null. */
export function bitProblem(bit) {
  const names = BIT_KINDS[bit?.kind];
  if (!names) return { key: 'edgeprofile.err.kind' };
  for (const n of names) {
    const v = bit[n] ?? (n === 's' && bit.kind !== 'bead' ? 0 : undefined);
    const good = n === 's' && bit.kind !== 'bead' ? num(v, 0, MAX)
      : n === 'a' ? num(v, 1, bit.kind === 'vgroove' ? 170 : 85)
        : num(v, 1e-3, MAX);
    if (!good) return { key: n === 'a' ? 'edgeprofile.err.angle' : 'edgeprofile.err.size', size: n };
  }
  return null;
}
/** Throws an Error with a plain message naming the bad size. */
export function checkBit(kind, sizes) {
  const p = bitProblem({ ...sizes, kind });
  if (p) throw new Error(t(p.key, p.size ? { size: sizeLabel(kind, p.size) } : {}));
}
export const sizeLabel = (kind, n) => t('edgeprofile.size.' + (n === 'a' ? (kind === 'vgroove' ? 'av' : 'a') : n));

const line = (a, b) => ({ type: 'line', a, b });
const arc = (c, r, a0, a1) => ({ type: 'arc', c, r, a0, a1, a: [c[0] + r * Math.cos(a0), c[1] + r * Math.sin(a0)], b: [c[0] + r * Math.cos(a1), c[1] + r * Math.sin(a1)] });
const moved = (p, dx, dy) => (p.type === 'line' ? line([p.a[0] + dx, p.a[1] + dy], [p.b[0] + dx, p.b[1] + dy]) : arc([p.c[0] + dx, p.c[1] + dy], p.r, p.a0, p.a1));

/** The cutting line of a bit at its own height: { pieces (from (W,0) to (0,H)), W, H }. */
export function cuttingLine(bit) {
  checkBit(bit.kind, bit);
  const Q = Math.PI / 2;
  let pieces;
  switch (bit.kind) {
    case 'roundover': case 'bead': { const r = bit.r; pieces = [arc([r, r], r, -Q, -Math.PI)]; break; }
    case 'cove': pieces = [arc([0, 0], bit.r, 0, Q)]; break;
    case 'ogee': { const { r1, r2 } = bit; pieces = [arc([r1 + r2, r1], r1, -Q, -Math.PI), arc([0, r1], r2, 0, Q)]; break; }
    case 'romanogee': { const { r1, r2 } = bit; pieces = [arc([r2, 0], r1, 0, Q), arc([r2, r1 + r2], r2, -Q, -Math.PI)]; break; }
    case 'rabbet': pieces = [line([bit.w, 0], [bit.w, bit.d]), line([bit.w, bit.d], [0, bit.d])]; break;
    case 'chamfer': pieces = [line([bit.h * Math.tan(bit.a * Math.PI / 180), 0], [0, bit.h])]; break;
    case 'vgroove': pieces = [line([bit.d * Math.tan(bit.a * Math.PI / 360), 0], [0, bit.d])]; break;
  }
  let W = pieces[0].a[0], H = pieces[pieces.length - 1].b[1];
  const s = bit.s || 0;
  if (s > 0 && BIT_KINDS[bit.kind].includes('s')) {
    const inner = pieces.map((p) => moved(p, s, s));
    pieces = [line([W + s, 0], [W + s, s]), ...inner, line([s, H + s], [0, H + s])];
    W += s; H += s;
  }
  return { pieces, W, H };
}

/** The points of a cutting line, `seg` steps to a quarter circle, moved down by dy. */
export function linePoints(pieces, seg = 16, dy = 0) {
  const out = [], s = Math.max(2, Math.floor(seg));
  const push = (p) => { const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9) out.push(p); };
  for (const p of pieces) {
    if (p.type === 'line') { push([p.a[0], p.a[1] + dy]); push([p.b[0], p.b[1] + dy]); continue; }
    const n = Math.max(2, Math.ceil(Math.abs(p.a1 - p.a0) / (Math.PI / 2) * s));
    for (let i = 0; i <= n; i++) { const a = p.a0 + (p.a1 - p.a0) * i / n; push([p.c[0] + p.r * Math.cos(a), p.c[1] + p.r * Math.sin(a) + dy]); }
  }
  return out;
}

/** What is really cut from a square corner at this depth: { poly (the region removed, starting at the edge (0,0)), top (how far it
 *  reaches across the base face), side (how far down the side face), H (the bit's own height), W }. */
export function cutRegion(bit, depth = 0, seg = 16) {
  const { pieces, W, H } = cuttingLine(bit);
  const side = depth > 0 ? depth : H, dy = side - H;
  let pts = linePoints(pieces, seg, dy);
  let top = W;
  if (dy < -1e-12) {
    let i = 0;
    while (i < pts.length && pts[i][1] <= 1e-9) i++;
    const a = pts[i - 1], b = pts[i];
    top = a[0] + (b[0] - a[0]) * (0 - a[1]) / (b[1] - a[1]);
    pts = [[top, 0], ...pts.slice(i)];
  } else if (dy > 1e-12) pts = [[W, 0], ...pts];
  return { poly: [[0, 0], ...pts], top, side, H, W };
}

export function outlineOf(kind, sizes, seg = 16, depth = 0) { return cutRegion({ ...sizes, kind }, depth, seg).poly; }

export function areaOf(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
/** The x of the centre of area (the miter at a square corner takes off twice this times the area). */
export function centroidX(poly) {
  let m = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; m += (p[0] + q[0]) * (p[0] * q[1] - q[0] * p[1]); }
  return m / (6 * areaOf(poly));
}

const fmt = (v) => String(+(+v).toFixed(3));
/** A bit's name: the one given, else its kind and sizes ("Round-over 6", "Rabbet 10 × 6"). */
export function bitName(bit) {
  if (bit?.name) return bit.name;
  if (!BIT_KINDS[bit?.kind]) return '';
  const kind = t('edgeprofile.kind.' + bit.kind);
  const vals = BIT_KINDS[bit.kind].filter((n) => !(n === 's' && !(bit.s > 0))).map((n) => fmt(bit[n]) + (n === 'a' ? '°' : ''));
  const sep = bit.kind === 'rabbet' || bit.kind === 'chamfer' || bit.kind === 'vgroove' ? ' × ' : ' + ';
  return kind + ' ' + vals.join(sep);
}

const clean = (s, n = 80) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n);
/** A bit record with only its own fields. */
export function cleanBit(b) {
  const out = { kind: b.kind, name: clean(b.name) };
  for (const n of BIT_KINDS[b.kind] || []) out[n] = n === 's' ? b.s ?? 0 : b[n];
  if (typeof b.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b.id)) out.id = b.id;
  return out;
}
export const sameShape = (a, b) => a?.kind === b?.kind && (BIT_KINDS[a.kind] || []).every((n) => (a[n] ?? 0) === (b[n] ?? 0));

// ---------------------------------------------------------------- router bits in the tool library

/** Kept apart from the milling tools' storage key, so an older PartCraft on the same computer never reads or overwrites them. */
export const BITS_KEY = 'partcraft.routerbits';
export const BITS_FORMAT = 'partcraft-tool-library';
/** The library file version once it holds router bits: an older PartCraft says it is from a newer one and leaves it alone. */
export const BITS_VERSION = 2;
export const BITS_MAX = 200;

/** The starting list: generic round sizes, to edit; no maker's catalogue. */
export function starterBits() {
  const make = (id, kind, sizes, shank = 8) => ({ id, kind, name: '', ...sizes, shank });
  return [
    make('std-ro6', 'roundover', { r: 6, s: 0 }), make('std-ro3', 'roundover', { r: 3, s: 0 }), make('std-ro10', 'roundover', { r: 10, s: 0 }),
    make('std-cv6', 'cove', { r: 6 }), make('std-cv10', 'cove', { r: 10 }),
    make('std-og4', 'ogee', { r1: 4, r2: 4, s: 0 }), make('std-rg4', 'romanogee', { r1: 4, r2: 4, s: 0 }), make('std-bd4', 'bead', { r: 4, s: 2 }),
    make('std-rb10', 'rabbet', { w: 10, d: 6 }), make('std-rb6', 'rabbet', { w: 6, d: 6 }),
    make('std-ch45', 'chamfer', { a: 45, h: 6 }), make('std-vg90', 'vgroove', { a: 90, d: 4 }),
  ];
}
function readEntry(x, k) {
  if (!x || typeof x !== 'object') throw new Error(t('mfg.tool.err.not_object'));
  const b = { ...x, kind: x.bit };
  const p = bitProblem(b);
  if (p) throw new Error(t('edgeprofile.err.lib', { n: k + 1 }));
  const shank = x.shank ?? 8;
  if (!num(shank, 0.5, 100)) throw new Error(t('edgeprofile.err.lib', { n: k + 1 }));
  return { ...cleanBit(b), id: typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.id) ? x.id : 'bit' + k + Math.random().toString(36).slice(2, 6), shank };
}
const toEntry = ({ kind, id, ...rest }) => ({ kind: 'router', bit: kind, id, ...rest });
/** The router bits in a library file (JSON text or an object); a file without any gives an empty list. */
export function readBits(src) {
  const j = typeof src === 'string' ? JSON.parse(src) : src;
  if (!j || j.format !== BITS_FORMAT || !Array.isArray(j.tools)) return [];
  const list = j.tools.filter((x) => x?.kind === 'router');
  if (list.length > BITS_MAX) throw new Error(t('mfg.lib.err.list'));
  return list.map(readEntry);
}
/** A library file's JSON text with these bits added (version 2); with none it stays as it was. */
export function libraryWithBits(json, bits) {
  if (!bits?.length) return json;
  const j = JSON.parse(json);
  j.version = BITS_VERSION;
  j.tools = [...j.tools, ...bits.map(toEntry)];
  return JSON.stringify(j, null, 1) + '\n';
}
export const exportBits = (bits) => libraryWithBits(JSON.stringify({ format: BITS_FORMAT, version: 1, name: '', tools: [] }), bits);

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
/** My router bits: the saved list, else the starting list (never throws). */
export function savedBits(storage = store()) {
  try {
    const raw = storage && storage.getItem(BITS_KEY);
    if (raw !== null && raw !== undefined) { const j = JSON.parse(raw); return j.tools.map(readEntry); }
  } catch { /* unreadable: the starting list */ }
  return starterBits();
}
/** The bits the person saved, or none when the list is still the starting one. */
export function ownBits(storage = store()) {
  try { return storage && storage.getItem(BITS_KEY) !== null ? savedBits(storage) : []; } catch { return []; }
}
export function storeBits(list, storage = store()) {
  try {
    if (!storage) return false;
    storage.setItem(BITS_KEY, JSON.stringify({ format: BITS_FORMAT, version: BITS_VERSION, tools: list.slice(0, BITS_MAX).map(toEntry) }));
    return true;
  } catch { return false; }
}
/** Add the bits of a library file to mine; one with the same shape and name is skipped. → number added */
export function importBits(src, storage = store()) {
  const incoming = readBits(src);
  if (!incoming.length) return 0;
  const list = savedBits(storage);
  let added = 0;
  for (const b of incoming) {
    if (list.some((x) => sameShape(x, b) && x.name === b.name)) continue;
    let id = b.id;
    while (list.some((x) => x.id === id)) id = 'bit' + Math.random().toString(36).slice(2, 8);
    list.push({ ...b, id }); added++;
  }
  if (added) storeBits(list, storage);
  return added;
}

// ---------------------------------------------------------------- the feature

export const EDGEPROFILE_LABELS = { get edgeprofile() { return t('model.feature.edgeprofile'); } };
export const EDGEPROFILE_BASE = { edgeprofile: 'EdgeProfile' };
export const EDGEPROFILE_ICONS = { edgeprofile: 'bezier2' };
export const EDGEPROFILE_DEFAULTS = { edgeprofile: () => ({ edges: [], bit: cleanBit(savedBits()[0] || starterBits()[0]), depth: 0, flip: false }) };
registerParamField('edgeprofile', 'depth', { get label() { return t('edgeprofile.field.depth'); }, kind: 'length', min: 0, max: 1e4 });

export function readEdgeprofile(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.edges) && f.edges.length <= 500, 'model.file.bad.its_edge_list');
  g.edges = f.edges.map((e) => {
    need(e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every(c.goodName) && e.faces.every((n) => c.nameFeatures(n).every((x) => c.ids.has(x))), 'model.file.bad.an_edge_reference');
    need(e.at === undefined || (Array.isArray(e.at) && e.at.length === 3 && e.at.every((x) => num(x, -1e9, 1e9))), 'model.file.bad.an_edge_position');
    return { faces: [...e.faces], ...(e.at ? { at: [...e.at] } : {}) };
  });
  need(f.bit && typeof f.bit === 'object' && !bitProblem(f.bit), 'edgeprofile.file.bad.bit');
  need(f.outward === undefined || (f.outward === true && OUTWARD_KINDS.includes(f.bit.kind)), 'edgeprofile.file.bad.outward');
  need(num(f.depth ?? 0, 0, MAX), 'model.file.bad.the_depth');
  Object.assign(g, { bit: cleanBit(f.bit), depth: f.depth ?? 0, flip: f.flip === true });
  delete g.outward;
  if (f.outward === true) g.outward = true;
}
export const usesEdgeprofile = (part) => part.features.some((f) => f.type === 'edgeprofile');
/** A step with Outward: an older PartCraft would CUT the edge, so it refuses the file (file version 152). */
export const usesOutwardEdge = (part) => part.features.some((f) => f.type === 'edgeprofile' && f.outward === true);
