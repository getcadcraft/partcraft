/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the engine's words are keys (dxf.sk.*); dxf-sketch-ui.js words them. */
/**
 * dxf-sketch.js — a DXF file as a PartCraft sketch (0.12 DC.125, session cmp-partcraft). DOM-free, Node-testable.
 *
 * The reading is CadCraft's: dxfread/ holds byte-identical copies of cadcraft/dev's dxf-decode.js, dxf-binary.js and dxf-model.js
 * (tools/dxfread/sync.mjs copies them; nobody edits a copy). This module only turns the model's entities into sketch entities.
 *
 *   dxfModelOf(bytes) -> { model, binary, encoding }       ASCII or binary DXF, any code page the reader knows; throws on a file that is no DXF
 *   describeDxf(model) -> { version, unit: { code, key|null, mm|null }, layers: [{ name, count, hidden }], counts: { TYPE: n }, size: { w, h } | null }
 *   importSketch(model, { unit: 'auto'|UNIT_KEYS, layers: null|[names], join: mm, segFull }) -> { sketch, report }
 *     report = { unit: { key, mm, from: 'file'|'override'|'default' }, made: { line, arc, circle, spline, point }, skipped: { TYPE: n },
 *                notes: [{ key, vars }], loops: n | null (closed loops, when every curve closes), ready: loops found and nothing left open, open: [{ x, y }] (loose ends, mm),
 *                moved: curves put into construction geometry (opts.openToConstruction), size: { w, h } | null }
 *
 * What is read (model space, 2D; z and thickness ignored; an entity whose extrusion is not +/-Z is skipped and counted):
 *   LINE, ARC, CIRCLE; LWPOLYLINE and 2D POLYLINE (bulges become arcs; closed ones close); ELLIPSE (a whole one or a part: a fit
 *   spline through points, within the deviation the notes state; an ellipse that is a circle is a circle); SPLINE (a cubic, non-rational
 *   one with a clamped knot vector is a control spline with those knots: exact; any other is a fit spline through points on the curve,
 *   within the deviation the notes state); POINT; INSERT / MINSERT copies of blocks (moved, turned, scaled alike in x and y or mirrored;
 *   a block copy scaled differently in x and y keeps its lines, polylines without bulges and splines, and skips its arcs and circles).
 *   Everything else (text, dimensions, hatches, images, 3D solids) is not sketch geometry: skipped and counted by type.
 * Layers: a layer that is off or frozen is left out unless named in opts.layers; a layer called CONSTRUCTION (PartCraft's own
 * export writes it) comes in as construction geometry. Ends within `join` mm of each other become ONE sketch point (so a loop
 * closes), which is what sketch.js profile() needs to find closed loops for Extrude and Revolve.
 */
import { readDxfModel } from './dxfread/dxf-model.js';
import { isBinaryDxf, binaryDxfToText } from './dxfread/dxf-binary.js';
import { decodeDxfBytes, decoderFor } from './dxfread/dxf-decode.js';
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';

/** $INSUNITS code -> { key, mm }. */
export const INSUNITS = {
  1: { key: 'in', mm: 25.4 }, 2: { key: 'ft', mm: 304.8 }, 3: { key: 'mi', mm: 1609344 }, 4: { key: 'mm', mm: 1 }, 5: { key: 'cm', mm: 10 }, 6: { key: 'm', mm: 1000 },
  7: { key: 'km', mm: 1e6 }, 8: { key: 'uin', mm: 25.4e-6 }, 9: { key: 'mil', mm: 0.0254 }, 10: { key: 'yd', mm: 914.4 }, 11: { key: 'angstrom', mm: 1e-7 }, 12: { key: 'nm', mm: 1e-6 },
  13: { key: 'um', mm: 0.001 }, 14: { key: 'dm', mm: 100 }, 15: { key: 'dam', mm: 1e4 }, 16: { key: 'hm', mm: 1e5 },
};
/** What the dialog offers to override the file's unit. */
export const UNIT_KEYS = { um: 0.001, mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
export const unitByKey = (k) => (UNIT_KEYS[k] !== undefined ? UNIT_KEYS[k] : Object.values(INSUNITS).find((u) => u.key === k)?.mm ?? null);

export const MAX_ENTITIES = 400000;
export const MAX_FIT_POINTS = 400;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- bytes -> model

const labels = new Map();
/** $DWGCODEPAGE name -> TextDecoder label: dxf-decode.js is asked through decodeDxfBytes (the way cadcraft/dev/dxf-open.js does). */
function labelOf(codepage) {
  const cp = String(codepage || '').toUpperCase();
  if (!cp || !/^[A-Z0-9_-]+$/.test(cp)) return 'windows-1252';
  if (!labels.has(cp)) {
    const probe = new TextEncoder().encode('  9\n$ACADVER\n  1\nAC1009\n  9\n$DWGCODEPAGE\n  3\n' + cp + '\n');
    const b = new Uint8Array(probe.length + 2); b.set(probe); b[probe.length] = 0xff; b[probe.length + 1] = 0xfe;
    let label = 'windows-1252';
    try { label = decodeDxfBytes(b).encoding || label; } catch { /* a code page without a decoder */ }
    labels.set(cp, label === 'utf-8' ? 'windows-1252' : label);
  }
  return labels.get(cp);
}

export function dxfModelOf(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let text, binary = false, encoding;
  if (isBinaryDxf(bytes)) {
    let r;
    try { r = binaryDxfToText(bytes, { labelOf, decoderFor, tolerant: true }); } catch { throw Object.assign(new Error('dxf.sk.binary_cut'), { code: 'dxf.sk.binary_cut' }); }
    text = r.text; binary = true; encoding = 'binary';
  } else { const r = decodeDxfBytes(bytes); text = r.text; encoding = r.encoding; }
  if (!/(^|\n)\s*0\s*\r?\n\s*SECTION\b/.test(text.slice(0, 4096)) && !/(^|\n)\s*0\s*\r?\n\s*SECTION\b/.test(text)) throw Object.assign(new Error('dxf.sk.not_dxf'), { code: 'dxf.sk.not_dxf' });
  let model;
  try { model = readDxfModel(text); } catch (err) { throw Object.assign(new Error('dxf.sk.not_dxf'), { code: 'dxf.sk.not_dxf', detail: String(err && err.message ? err.message : err) }); }
  return { model, binary, encoding, text };   // text: MW.587, the 3D reader scans it for the solids' own data
}

// ---------------------------------------------------------------- what is in the file

export const modelSpace = (model) => model.blocks.find((b) => /^\*model_space$/i.test(b.name)) || null;
export const layerInfo = (model) => new Map((model.tables?.layers || []).map((l) => [l.name, l]));

export function describeDxf(model) {
  const ms = modelSpace(model);
  const hiddenOf = layerInfo(model);
  const counts = {}, per = new Map();
  for (const e of ms ? ms.entities : []) {
    if (e.space === 'paper') continue;
    counts[e.type] = (counts[e.type] || 0) + 1;
    per.set(e.layer, (per.get(e.layer) || 0) + 1);
  }
  const code = Number(model.header?.INSUNITS) || 0;
  const u = INSUNITS[code] || null;
  return {
    version: model.header?.ACADVER || '',
    unit: { code, key: u ? u.key : null, mm: u ? u.mm : null },
    layers: [...per].map(([name, count]) => { const l = hiddenOf.get(name); return { name, count, hidden: !!(l && (l.off || l.frozen)) }; }).sort((a, b) => a.name.localeCompare(b.name)),
    counts,
  };
}

// ---------------------------------------------------------------- 2D affine: x' = a x + c y + e, y' = b x + d y + f

const IDT = [1, 0, 0, 1, 0, 0];
const mulT = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const detT = (m) => m[0] * m[3] - m[1] * m[2];
const isIdentity = (m) => m.every((v, i) => Math.abs(v - IDT[i]) < 1e-15);
/** Similar (same scale in x and y, maybe mirrored)? */
const similar = (m) => Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 1e-9 * Math.max(1, Math.hypot(m[0], m[1])) && Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-9 * Math.max(1, Math.hypot(m[0], m[1]) ** 2);
const scaleOf = (m) => Math.sqrt(Math.abs(detT(m)));

// ---------------------------------------------------------------- bulge, ellipse, spline helpers

/** The arc of a polyline segment p0 -> p1 with bulge b: { c, r, s, e } counter-clockwise from s to e. */
export function bulgeArc(p0, p1, b) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], d = Math.hypot(dx, dy);
  if (d < 1e-12 || Math.abs(b) < 1e-12) return null;
  const R = d * (1 + b * b) / (4 * Math.abs(b)), sag = Math.abs(b) * d / 2;
  const m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], nl = [-dy / d, dx / d];
  const off = Math.sign(b) * (R - sag);
  const c = [m[0] + nl[0] * off, m[1] + nl[1] * off];
  return b > 0 ? { c, r: R, s: p0.slice(), e: p1.slice() } : { c, r: R, s: p1.slice(), e: p0.slice() };
}
/** The circle through three points: { c, r } or null when they are on a line. */
function circum(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-14) return null;
  const a2 = a[0] ** 2 + a[1] ** 2, b2 = b[0] ** 2 + b[1] ** 2, c2 = c[0] ** 2 + c[1] ** 2;
  const ux = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, uy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [ux, uy], r: Math.hypot(a[0] - ux, a[1] - uy) };
}
const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** A DXF spline evaluated at u (NURBS: weights when given). Points are [x, y]. */
function nurbsPoint(deg, U, P, W, u) {
  const m = P.length;
  const k = SP.findSpan(U, deg, m, u), N = SP.basisFuns(k, u, deg, U);
  let x = 0, y = 0, w = 0;
  for (let j = 0; j <= deg; j++) { const i = k - deg + j, wi = W ? W[i] : 1; x += N[j] * wi * P[i][0]; y += N[j] * wi * P[i][1]; w += N[j] * wi; }
  return [x / w, y / w];
}
const distToPolyline = (p, pts) => {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy));
  }
  return best;
};

// ---------------------------------------------------------------- the entities of model space as 2D primitives

/**
 * Walk model space (inserts followed) into primitives { k: 'line'|'arc'|'circle'|'spline'|'point', layer, ... } in DXF units.
 * `skipped` counts what could not be read by type; `notes` collects the spline and ellipse approximations.
 */
function collect(model, want, notes, skipped) {
  const blocks = new Map(model.blocks.map((b) => [b.name, b]));
  const ms = modelSpace(model);
  const out = [];
  let budget = MAX_ENTITIES;
  const skip = (type) => { skipped[type] = (skipped[type] || 0) + 1; };
  const note = (key, vars = {}) => { const n = notes.find((x) => x.key === key); if (n) { n.vars.n = (n.vars.n || 1) + 1; if (vars.dev !== undefined) n.vars.dev = Math.max(n.vars.dev, vars.dev); } else notes.push({ key, vars: { n: 1, ...vars } }); };
  const layerOf = (e, inherit) => (e.layer === '0' && inherit ? inherit : e.layer);

  const walk = (entities, T, depth, inherit) => {
    for (const e of entities) {
      if (budget-- <= 0) { note('dxf.sk.too_many'); return; }
      if (e.invisible) continue;
      const layer = layerOf(e, inherit);
      if (!want(layer)) continue;
      const ex = e.extrusion || { x: 0, y: 0, z: 1 };
      const flip = ex.z < -1 + 1e-9 && Math.abs(ex.x) < 1e-9 && Math.abs(ex.y) < 1e-9;   // extrusion -Z: the entity's own x runs the other way
      const upright = ex.z > 1 - 1e-9 && Math.abs(ex.x) < 1e-9 && Math.abs(ex.y) < 1e-9;
      const ocs = (mTo) => (flip ? mulT(mTo, [-1, 0, 0, 1, 0, 0]) : mTo);   // OCS -> WCS -> sheet
      const type = e.type;
      if (type === 'INSERT' || type === 'MINSERT') {
        const b = blocks.get(e.block);
        if (!b || depth > 8) { skip(type); continue; }
        if (type === 'MINSERT') note('dxf.sk.minsert');
        const sx = e.scale?.x ?? 1, sy = e.scale?.y ?? 1, th = e.rotation || 0, c = Math.cos(th), s = Math.sin(th);
        const base = b.base || { x: 0, y: 0 };
        // block point p -> insert + R(th) * S * (p - base)
        let M = [c * sx, s * sx, -s * sy, c * sy, 0, 0];
        M[4] = e.insert.x - (M[0] * base.x + M[2] * base.y); M[5] = e.insert.y - (M[1] * base.x + M[3] * base.y);
        if (flip) M = mulT([-1, 0, 0, 1, 0, 0], M);   // block point -> the insert's own plane -> world
        else if (!upright) { skip(type); continue; }
        walk(b.entities, mulT(T, M), depth + 1, layer);
        continue;
      }
      const zExt = upright || flip;   // a plane parallel to the sketch plane: the only kind a 2D sketch can take
      if (!zExt && type !== 'LINE' && type !== 'POINT') { skip(type); continue; }
      const Tw = T, To = ocs(T);
      switch (type) {
        case 'LINE': out.push({ k: 'line', layer, a: ap(Tw, [e.start.x, e.start.y]), b: ap(Tw, [e.end.x, e.end.y]) }); break;
        case 'POINT': out.push({ k: 'point', layer, p: ap(Tw, [e.position.x, e.position.y]) }); break;
        case 'CIRCLE': {
          if (!similar(To)) { skip(type); note('dxf.sk.uneven_scale'); break; }
          out.push({ k: 'circle', layer, c: ap(To, [e.center.x, e.center.y]), r: e.radius * scaleOf(To) }); break;
        }
        case 'ARC': {
          if (!similar(To)) { skip(type); note('dxf.sk.uneven_scale'); break; }
          let a1 = e.endAngle; while (a1 <= e.startAngle) a1 += TAU;
          const mid = (e.startAngle + a1) / 2, pt = (a) => ap(To, [e.center.x + e.radius * Math.cos(a), e.center.y + e.radius * Math.sin(a)]);
          out.push(arcFrom(pt(e.startAngle), pt(mid), pt(a1), ap(To, [e.center.x, e.center.y]), e.radius * scaleOf(To), layer, a1 - e.startAngle)); break;
        }
        case 'LWPOLYLINE': case 'POLYLINE_2D': polyline(e.vertices, !!e.closed, To, layer, out, note, skip, type); break;
        case 'ELLIPSE': ellipse(e, flip, Tw, layer, out, note); break;
        case 'SPLINE': spline(e, Tw, layer, out, note, skip); break;
        default: skip(type);
      }
    }
  };
  if (ms) walk(ms.entities.filter((e) => e.space !== 'paper'), IDT, 0, null);
  return out;
}

/** An arc primitive from its start, middle and end points (so mirrors and turns keep the sense), or a circle when it is whole. */
function arcFrom(s, mid, e, cHint, rHint, layer, sweep) {
  if (Math.abs(sweep - TAU) < 1e-9) return { k: 'circle', layer, c: cHint, r: rHint };
  const cc = circum(s, mid, e);
  const ccw = cross2(s, mid, e) > 0;
  const c = cc ? cc.c : cHint, r = cc ? cc.r : rHint;
  return ccw ? { k: 'arc', layer, c, r, s, e } : { k: 'arc', layer, c, r, s: e, e: s };
}

function polyline(vs, closed, To, layer, out, note, skip, type) {
  const n = vs.length;
  if (n < 2) { skip(type); return; }
  const P = vs.map((v) => ap(To, [v.x, v.y]));
  const mirrored = detT(To) < 0;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const bulge = (vs[i].bulge || 0) * (mirrored ? -1 : 1);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-12) continue;
    if (Math.abs(bulge) > 1e-12) {
      if (!similar(To)) { out.push({ k: 'line', layer, a, b }); note('dxf.sk.uneven_scale'); continue; }
      const arc = bulgeArc(a, b, bulge);
      out.push(arc ? { k: 'arc', layer, ...arc } : { k: 'line', layer, a, b });
    } else out.push({ k: 'line', layer, a, b });
  }
}

function ellipse(e, flip, T, layer, out, note) {
  const cx = e.center.x, cy = e.center.y, ax = e.majorAxis.x, ay = e.majorAxis.y, a = Math.hypot(ax, ay), ratio = e.ratio;
  if (!(a > 0) || !(ratio > 0)) return;
  const u = [ax / a, ay / a], nrm = flip ? [-u[1], u[0]].map((v) => -v) : [-u[1], u[0]];   // minor direction = extrusion x major
  let t0 = e.startParam, t1 = e.endParam;
  while (t1 <= t0) t1 += TAU;
  const whole = Math.abs((t1 - t0) - TAU) < 1e-6;
  const pt = (t) => ap(T, [cx + ax * Math.cos(t) + nrm[0] * ratio * a * Math.sin(t), cy + ay * Math.cos(t) + nrm[1] * ratio * a * Math.sin(t)]);
  if (Math.abs(ratio - 1) < 1e-12) {   // a circle drawn as an ellipse
    if (!similar(T)) { note('dxf.sk.uneven_scale'); return; }
    const s0 = pt(t0), s1 = pt((t0 + t1) / 2), s2 = pt(t1);
    out.push(arcFrom(s0, s1, s2, ap(T, [cx, cy]), a * scaleOf(T), layer, t1 - t0)); return;
  }
  const n = whole ? 64 : Math.max(8, Math.ceil((t1 - t0) / (Math.PI / 2) * 12));
  const pts = [];
  for (let i = 0; i < (whole ? n : n + 1); i++) pts.push(pt(t0 + (t1 - t0) * (i / n)));
  // deviation: samples between the fit points against the ellipse's own equation, scaled by the smaller radius
  let dev = 0;
  try {
    const curve = whole ? SP.interpFit(pts, { closed: true }) : SP.interpFit(pts);
    const [lo, hi] = SP.domain(curve);
    const s = scaleOf(T) * Math.min(a, a * ratio);
    const inv = (() => { const d = detT(T); return [T[3] / d, -T[1] / d, -T[2] / d, T[0] / d]; })();
    for (let i = 0; i < 400; i++) {
      const q = SP.pointAt(curve, lo + (hi - lo) * (i + 0.5) / 400);
      const wx = inv[0] * (q[0] - T[4]) + inv[2] * (q[1] - T[5]) - cx, wy = inv[1] * (q[0] - T[4]) + inv[3] * (q[1] - T[5]) - cy;
      const X = (wx * u[0] + wy * u[1]) / a, Y = (wx * nrm[0] + wy * nrm[1]) / (a * ratio);
      dev = Math.max(dev, Math.abs(Math.hypot(X, Y) - 1) * s);
    }
  } catch { /* the fit needs distinct points: a degenerate ellipse */ return; }
  note('dxf.sk.ellipse_spline', { dev });
  out.push({ k: 'spline', kind: 'fit', layer, pts, closed: whole });
}

function spline(e, T, layer, out, note, skip) {
  const deg = e.degree || 3, ctl = (e.control || []).map((p) => [p.x, p.y]), fit = (e.fit || []).map((p) => [p.x, p.y]);
  const tr = (p) => ap(T, p);
  const rational = !!e.rational && e.weights && e.weights.some((w) => Math.abs(w - e.weights[0]) > 1e-12);
  const U = e.knots || [];
  const validCtl = ctl.length >= deg + 1 && U.length === ctl.length + deg + 1;
  if (validCtl && deg === 3 && !rational && !e.closed && !e.periodic) {
    const pts = ctl.map(tr);
    if (!SP.knotProblem(U, pts.length) && pts.every((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-9)) {
      const uniform = SP.clampedUniform(pts.length, Math.min(3, pts.length - 1));
      const same = uniform.every((v, i) => Math.abs(v - (U[i] - U[0]) / (U[U.length - 1] - U[0]) * uniform[uniform.length - 1]) < 1e-9);
      out.push({ k: 'spline', kind: 'control', layer, pts, closed: false, knots: same ? null : U.slice() }); return;
    }
  }
  if (validCtl) {
    // any other spline: points on the curve, a fit spline through them
    const P = ctl.map(tr), W = rational ? e.weights : null;
    const lo = U[deg], hi = U[ctl.length];
    if (!(hi > lo)) { skip('SPLINE'); return; }
    const n = Math.min(MAX_FIT_POINTS, Math.max(12, ctl.length * 6));
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(nurbsPoint(deg, U, P, W, i === n ? hi - (hi - lo) * 1e-12 : lo + (hi - lo) * i / n));
    const clean = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-9);
    if (clean.length < 3) { skip('SPLINE'); return; }
    const closed = Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) < 1e-9;
    if (closed) clean.pop();
    let dev = 0;
    try {
      const curve = closed ? SP.interpFit(clean, { closed: true }) : SP.interpFit(clean);
      const dom = SP.domain(curve), poly = [];
      for (let i = 0; i <= 600; i++) poly.push(SP.pointAt(curve, dom[0] + (dom[1] - dom[0]) * i / 600));
      for (let i = 0; i < 300; i++) dev = Math.max(dev, distToPolyline(nurbsPoint(deg, U, P, W, lo + (hi - lo) * (i + 0.5) / 300 * (1 - 1e-12)), poly));
    } catch { skip('SPLINE'); return; }
    note('dxf.sk.spline_fit', { dev });
    out.push({ k: 'spline', kind: 'fit', layer, pts: clean, closed });
    return;
  }
  if (fit.length >= 2) {
    const pts = fit.map(tr).filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-9);
    if (pts.length >= 2) { out.push({ k: 'spline', kind: 'fit', layer, pts, closed: !!e.closed && pts.length >= 3 }); return; }
  }
  skip('SPLINE');
}

// ---------------------------------------------------------------- sketch

/** Join ends: points within `tol` share one id. Cells of size tol, the nine around a point are searched. */
function pointMaker(sk, tol) {
  const cell = new Map();
  const key = (i, j) => i + ',' + j;
  return (p, { shared = true } = {}) => {
    if (!shared || !(tol > 0)) return S.addPoint(sk, p[0], p[1]);
    const i = Math.floor(p[0] / tol), j = Math.floor(p[1] / tol);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      for (const q of cell.get(key(i + di, j + dj)) || []) if (Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) <= tol) return q.id;
    }
    const id = S.addPoint(sk, p[0], p[1]);
    const k = key(i, j);
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push({ p, id });
    return id;
  };
}

export function importSketch(model, { unit = 'auto', layers = null, join = 0.01, segFull = 64, openToConstruction = false, origin = 'file' } = {}) {
  const notes = [], skipped = {};
  const info = describeDxf(model);
  const lay = layerInfo(model);
  const chosen = layers ? new Set(layers) : null;
  const want = (name) => (chosen ? chosen.has(name) : !(lay.get(name) && (lay.get(name).off || lay.get(name).frozen)));
  if (!chosen) { const n = info.layers.filter((l) => l.hidden).reduce((s, l) => s + l.count, 0); if (n) notes.push({ key: 'dxf.sk.hidden_layers', vars: { n, layers: info.layers.filter((l) => l.hidden).length } }); }
  let mm, from;
  if (unit !== 'auto' && unitByKey(unit)) { mm = unitByKey(unit); from = 'override'; }
  else if (info.unit.mm) { mm = info.unit.mm; from = 'file'; }
  else { mm = 1; from = 'default'; notes.push({ key: 'dxf.sk.no_unit', vars: {} }); }
  const prims = collect(model, want, notes, skipped);
  const sk = S.newSketch();
  const made = { line: 0, arc: 0, circle: 0, spline: 0, point: 0 };
  const tolMm = Math.max(0, join);
  const mk = pointMaker(sk, tolMm);
  const sc = (p) => [p[0] * mm, p[1] * mm];
  const constr = (layer) => /^construction$/i.test(layer);
  const nextId = (prefix) => prefix + (sk.seq++);
  const tiny = 1e-9;
  for (const q of prims) {
    const c = constr(q.layer) ? { construction: true } : {};
    if (q.k === 'line') {
      const a = sc(q.a), b = sc(q.b);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) <= Math.max(tiny, tolMm * 0.5) && tolMm > 0) { notes.push({ key: 'dxf.sk.short_line', vars: { n: 1 } }); continue; }
      const p1 = mk(a), p2 = mk(b);
      if (p1 === p2) continue;
      sk.entities.push({ id: nextId('l'), type: 'line', p1, p2, ...c }); made.line++;
    } else if (q.k === 'circle') {
      const r = q.r * mm;
      if (!(r > tiny)) continue;
      sk.entities.push({ id: nextId('c'), type: 'circle', c: mk(sc(q.c), { shared: false }), r, ...c }); made.circle++;
    } else if (q.k === 'arc') {
      const s = sc(q.s), e = sc(q.e), cc = sc(q.c);
      const p1 = mk(s), p2 = mk(e);
      if (p1 === p2) { sk.entities.push({ id: nextId('c'), type: 'circle', c: mk(cc, { shared: false }), r: q.r * mm, ...c }); made.circle++; continue; }
      sk.entities.push({ id: nextId('a'), type: 'arc', c: mk(cc, { shared: false }), s: p1, e: p2, ...c }); made.arc++;
    } else if (q.k === 'spline') {
      const pts = q.pts.map(sc);
      try {
        const ids = pts.map((p) => mk(p, { shared: false }));
        const opts = { kind: q.kind, closed: q.closed, ...c };
        if (q.kind === 'control' && q.knots) opts.knots = q.knots;
        // the ends of an open spline join other curves: share them when they land on an existing point
        if (!q.closed) { const f = mk(pts[0]), l = mk(pts[pts.length - 1]); if (f !== ids[0]) { sk.entities = sk.entities.filter((x) => x.id !== ids[0]); ids[0] = f; } if (l !== ids[ids.length - 1]) { sk.entities = sk.entities.filter((x) => x.id !== ids[ids.length - 1]); ids[ids.length - 1] = l; } }
        if (new Set(ids).size !== ids.length) throw new Error('same point twice');
        S.addSpline(sk, ids, opts); made.spline++;
      } catch { skipped.SPLINE = (skipped.SPLINE || 0) + 1; }
    } else if (q.k === 'point') {
      S.addPoint(sk, q.p[0] * mm, q.p[1] * mm, c); made.point++;
    }
  }
  // MW.1075 Place: 'file' keeps the drawing's own coordinates; 'center' puts the middle of the bounds on 0, 0; 'corner' puts the lower left corner there
  let shift = { x: 0, y: 0 };
  if (origin === 'center' || origin === 'corner') {
    const b = exactBounds(sk);
    if (b) {
      const dx = origin === 'center' ? -(b.x0 + b.x1) / 2 : -b.x0, dy = origin === 'center' ? -(b.y0 + b.y1) / 2 : -b.y0;
      if (dx !== 0 || dy !== 0) { for (const e of sk.entities) if (e.type === 'point') { e.x += dx; e.y += dy; } shift = { x: dx, y: dy }; }
    }
  }
  // sanity: every id used exists (spline end swaps above remove only unshared points)
  const size = (() => { const b = S.bounds(sk); return b ? { w: b.x1 - b.x0, h: b.y1 - b.y0, x0: b.x0, y0: b.y0 } : null; })();
  let moved = 0;
  if (openToConstruction) moved = constructionForOpen(sk);
  let loops = null, open = [], ready = false;
  if (made.line + made.arc + made.circle + made.spline) {
    const pr = S.profile(sk, segFull);
    if (pr.error) { open = openEnds(sk); if (pr.at && !open.length) open.push({ x: pr.at[0], y: pr.at[1] }); }
    else { loops = pr.loops.length; ready = loops > 0; }
  }
  return { sketch: sk, report: { unit: { key: info.unit.key && from === 'file' ? info.unit.key : unit !== 'auto' ? unit : 'mm', mm, from, code: info.unit.code }, made, skipped, notes, loops, ready, open, moved, size, shift, origin: origin === 'center' || origin === 'corner' ? origin : 'file', version: info.version } };
}

/** The bounds of what is in the sketch: the sketch's own bounds, widened by the exact extremes of arcs (its sampling can miss them). */
export function exactBounds(sk) {
  const b = S.bounds(sk);
  if (!b) return null;
  const inc = (x, y) => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
  for (const e of sk.entities) {
    if (e.type !== 'arc') continue;
    const c = S.pointXY(sk, e.c), s = S.pointXY(sk, e.s), t = S.pointXY(sk, e.e);
    if (!c || !s || !t) continue;
    const r = Math.hypot(s[0] - c[0], s[1] - c[1]);
    const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
    let sweep = Math.atan2(t[1] - c[1], t[0] - c[0]) - a0;
    while (sweep <= 0) sweep += TAU;
    for (let k = 0; k < 4; k++) {   // 0, 90, 180, 270 degrees: the arc's extreme points when the sweep holds them
      let d = k * Math.PI / 2 - a0; while (d < 0) d += TAU; while (d >= TAU) d -= TAU;
      if (d <= sweep) inc(c[0] + r * Math.cos(k * Math.PI / 2), c[1] + r * Math.sin(k * Math.PI / 2));
    }
  }
  return b;
}

/** The ends of curves that meet no other curve (up to 50): why a loop does not close. */
function openEnds(sk, tol = 1e-5) {
  const ends = new Map();
  const add = (id) => ends.set(id, (ends.get(id) || 0) + 1);
  const curves = sk.entities.filter((e) => !e.construction && S.endsOf(e).length);
  for (const e of curves) for (const id of S.endsOf(e)) add(id);
  const out = [];
  for (const [id, n] of ends) {
    if (n !== 1) continue;
    const p = S.pointXY(sk, id);
    let met = false;
    for (const [id2, n2] of ends) { if (id2 === id) continue; const q = S.pointXY(sk, id2); if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol * Math.max(1, S.extent(sk))) { met = true; break; } }
    if (!met) out.push({ x: p[0], y: p[1] });
    if (out.length >= 50) break;
  }
  return out;
}

/** Curves that are part of a chain with a loose end become construction geometry; closed chains stay. → how many were moved. */
function constructionForOpen(sk) {
  const curves = sk.entities.filter((e) => !e.construction && ['line', 'arc', 'spline'].includes(e.type) && S.endsOf(e).length);
  const parent = new Map(curves.map((e) => [e.id, e.id]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const at = new Map();
  for (const e of curves) for (const id of S.endsOf(e)) { if (!at.has(id)) at.set(id, []); at.get(id).push(e.id); }
  for (const list of at.values()) for (let i = 1; i < list.length; i++) parent.set(find(list[i]), find(list[0]));
  const loose = new Set();
  for (const list of at.values()) if (list.length === 1) loose.add(find(list[0]));
  let n = 0;
  for (const e of curves) if (loose.has(find(e.id))) { e.construction = true; n++; }
  return n;
}
