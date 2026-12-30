/* SPDX-License-Identifier: Apache-2.0 */
/**
 * slot-frame.js — connectors, panels and the hardware count of a frame of slotted profile (0.14 MW.453; DOM-free, no words:
 * warnings are codes the page words). weldment.js's memberTools calls slotFrame() once the members are cut:
 *
 *   joint types (feature.conn = { all, over: { 'x,y,z': type }, show }): 'none' | 'bracket' (an angle bracket in the inside of the
 *   corner, 2 screws and 2 slot nuts a leg) | 'endfastener' (the butting member's centre bore is tapped, a cross hole through the
 *   through member lets the screw reach it: 1 screw) | 'hidden' (a piece in the slots, 2 set screws). Square butt joints only.
 *   panels (feature.panels = [{ members: [4 lines], t, depth, gap }]): a sheet in the bay the four members make, its edges
 *   `depth - gap` into the slots, `t` thick, centred on a slot of the rails.
 *
 * slotFrame(c) → { tools, joints, hardware: [{ kind, size, qty }], panels: [{ w, h, t, depth, gap }], warnings: [{ code, … }] }
 *   (it also cuts the cross holes into the through members: m.solid, m.cross = [s], and marks m.tapped = [bool, bool])
 */
import * as V from './vec.js';
import { slotCentres, slotHardware } from './slotted.js';
import { driveFacts, matePulley } from './pulley.js';   // 0.16 MW.1174

export const nodeKey = (P) => P.map((v) => String(Math.round(v * 1000) / 1000 || 0)).join(',');
const SLOT_DEPTH = 0.3;   // of the series: neck + chamber (slotted.js)

export function slotFrame(c) {
  const { f, p, prof, mem, nodes, M, T } = c;
  const out = { tools: [], joints: [], hardware: [], panels: [], warnings: [] };
  if (!p || p.family !== 'SLOT') return out;
  const hw = new Map();
  const count = (kind, size, qty) => { const k = kind + '|' + size; const r = hw.get(k); if (r) r.qty += qty; else hw.set(k, { kind, size, qty }); };
  const cn = f.conn || { all: 'none', over: {}, show: false };
  const H = slotHardware(p), size = H.screw, series = p.series;
  const proj = (m, q, pick) => pick(...prof.loops[0].map(([x, y]) => V.dot(V.add(V.mul(m.u, x), V.mul(m.v, y)), q)));
  const maxP = (m, q) => proj(m, q, Math.max), minP = (m, q) => proj(m, q, Math.min);

  for (const nd of nodes) for (const b of nd.butts || []) {
    const key = nodeKey(nd.P);
    const jk = key + '/' + b.B.i;
    const type = (cn.over && (cn.over[jk] ?? cn.over[key])) ?? cn.all ?? 'none';
    const square = Math.abs(V.dot(b.dIn, b.dOut)) < 1e-6;
    out.joints.push({ key: jk, a: b.A.i, b: b.B.i, type, square });
    if (type === 'none') continue;
    if (!square) { out.warnings.push({ code: 'conn_not_square', key: jk }); continue; }
    if (type === 'bracket') {
      count('bracket', String(series), 1); count('screw', size, 4); count('slotnut', size, 4);
      if (cn.show) {
        // legs lie on A's face toward B and on B's face toward A, in the corner's inside; x = A's direction, y = B's, z = across
        const nG = V.norm(V.cross(b.dIn, b.dOut)), tb = Math.max(2, 0.1 * series), L = 1.5 * series, bw = 0.8 * series;
        const mk = (sx, sy, cx, cy) => out.tools.push({ m: T(T(M.Manifold.cube([sx, sy, bw], true)).translate([cx, cy, 0]).transform(V.basisMatrix(b.dIn, b.dOut, nG, nd.P))), op: 'add' });
        const rA = b.reachA, rB = b.reachB;
        mk(L + tb, tb, (-rB - L + (-rB + tb)) / 2, rA + tb / 2);
        mk(tb, L, -rB - tb / 2, rA + L / 2);
      }
    } else if (type === 'endfastener') {
      count('screw', size, 1); count('tap', size, 1);
      // the cross hole through A along B's direction, through A's whole section at the node
      const len = 2 * prof.R + 2, hole = T(T(M.Manifold.cylinder(len, H.hole / 2, H.hole / 2, 24, true)).transform(V.basisMatrix(...perp(b.dOut), b.dOut, nd.P)));
      b.A.solid = T(b.A.solid.subtract(hole));
      (b.A.cross ||= []).push(V.dot(V.sub(nd.P, b.A.a), b.A.d));
      (b.B.tapped ||= [false, false])[b.eB] = true;
    } else if (type === 'hidden') {
      count('hidden', String(series), 1); count('setscrew', size, 2);
    }
  }

  if (!out.joints.length && (cn.all && cn.all !== 'none' || Object.keys(cn.over || {}).length)) out.warnings.push({ code: 'conn_needs_butt' });

  // panels
  (f.panels || []).forEach((q, n) => {
    const ms = q.members.map((r) => mem.find((m) => m.seg.sketch === r.sketch && m.seg.line === r.line));
    const bad = (why) => out.warnings.push({ code: 'panel_bay', n: n + 1, why });
    if (ms.some((m) => !m)) return bad('gone');
    const e1 = ms[0].d;
    const rails = ms.filter((m) => Math.abs(V.dot(m.d, e1)) > 0.999), stiles = ms.filter((m) => Math.abs(V.dot(m.d, e1)) < 1e-6);
    if (rails.length !== 2 || stiles.length !== 2) return bad('shape');
    const nn = V.norm(V.cross(e1, stiles[0].d)), e2 = V.norm(V.cross(nn, e1));
    const [r1, r2] = rails.sort((x, y) => V.dot(x.a, e2) - V.dot(y.a, e2));
    const [s1, s2] = stiles.sort((x, y) => V.dot(x.a, e1) - V.dot(y.a, e1));
    const planeN = ms.map((m) => V.dot(m.a, nn)), spread = Math.max(...planeN) - Math.min(...planeN);
    if (spread > 1e-3 * Math.max(1, prof.R)) return bad('plane');
    const in2a = V.dot(r1.a, e2) + maxP(r1, e2), in2b = V.dot(r2.a, e2) + minP(r2, e2);
    const in1a = V.dot(s1.a, e1) + maxP(s1, e1), in1b = V.dot(s2.a, e1) + minP(s2, e1);
    if (!(in2b > in2a + 1e-6) || !(in1b > in1a + 1e-6)) return bad('size');
    const depth = q.depth ?? 8, gap = q.gap ?? 1, dd = Math.max(0, depth - gap);
    if (q.t > p.slot + 1e-9) out.warnings.push({ code: 'panel_thick', n: n + 1, t: q.t, slot: p.slot });
    if (depth > SLOT_DEPTH * series) out.warnings.push({ code: 'panel_depth', n: n + 1, depth, max: Math.round(SLOT_DEPTH * series * 10) / 10 });
    // which slot of the rails' bay-facing side the sheet sits in: the one nearest the line's plane
    const cu = V.dot(e2, r1.u), cv = V.dot(e2, r1.v);
    const sideU = Math.abs(cu) > Math.abs(cv);
    const cents = slotCentres(p)[sideU ? (cu > 0 ? '+u' : '-u') : (cv > 0 ? '+v' : '-v')];
    const axis = sideU ? r1.v : r1.u, shift = prof.a[sideU ? 1 : 0];
    let off = Infinity;
    for (const ct of cents) { const o = (ct - shift) * V.dot(axis, nn); if (Math.abs(o) < Math.abs(off)) off = o; }
    const w = in1b - in1a + 2 * dd, h = in2b - in2a + 2 * dd;
    const centre = V.add(V.add(V.mul(e1, (in1a + in1b) / 2), V.mul(e2, (in2a + in2b) / 2)), V.mul(nn, planeN[0] + off));
    out.tools.push({ m: T(T(M.Manifold.cube([w, h, q.t], true)).transform(V.basisMatrix(e1, e2, nn, centre))), op: 'add' });
    out.panels.push({ w: r1d(w), h: r1d(h), t: q.t, depth, gap, n: n + 1, members: ms.map((m) => m.i), centre });
  });
  out.hardware = [...hw.values()];
  return out;
}

const r1d = (v) => Math.round(v * 100) / 100;
/** Two unit vectors across a direction. */
function perp(d) {
  const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const x = V.norm(V.cross(a, d));
  return [x, V.cross(d, x)];
}

/** The hardware and panel rows of the cut list. → [{ kind: 'panel'|'hardware', … }] */
export function slotRows(info) {
  if (!info) return [];
  const rows = [];
  const g = new Map();
  for (const q of info.panels || []) { const k = [q.w, q.h, q.t].join('|'); const r = g.get(k); if (r) { r.qty++; r.items.push(q.n); } else g.set(k, { kind: 'panel', w: q.w, h: q.h, t: q.t, qty: 1, items: [q.n] }); }
  rows.push(...g.values());
  for (const h of info.hardware || []) rows.push({ kind: 'hardware', what: h.kind, size: h.size, qty: h.qty, items: [] });
  return rows;
}

/** 0.16 MW.1174: a Printed hardware pulley or a Gear step whose plane is a face of the frame's members. */
export const driveStep = (f, memberFeatureId) => ((f.type === 'hardware' && f.kind === 'pulley') || f.type === 'gear') && f.plane?.kind === 'face' && f.plane.feature === memberFeatureId;

const r3d = (v) => Math.round(v * 1000) / 1000;
/** The sizes a pulley is listed by. */
const pulleySize = (f) => ({
  ...(f.groove === 'teeth' ? { teeth: f.beltTeeth, pitch: f.beltPitch } : { od: f.od }),
  ...(f.centre === 'bearing' ? { seat: f.seatD } : { bore: f.bore }),
});

/**
 * 0.16 MW.1174: the drives of one frame for its cut list: pulleys, belts and gears made by steps on its members' faces.
 * `built(step)` says whether a step is built now (a suppressed one, one past the history bar or one that failed is not counted).
 * `faceNames` (optional) limits the faces that count. → [{ kind: 'drive', what, size, qty, items: [step names] }], identical ones grouped.
 */
export function driveRows(part, memberFeatureId, built = () => true, faceNames = null) {
  const rows = new Map();
  const add = (what, size, name) => {
    const k = what + '|' + JSON.stringify(size);
    const r = rows.get(k);
    if (r) { r.qty++; if (!r.items.includes(name)) r.items.push(name); }
    else rows.set(k, { kind: 'drive', what, size, qty: 1, items: [name] });
  };
  for (const f of part?.features || []) {
    if (!driveStep(f, memberFeatureId) || f.suppressed || (faceNames && !faceNames.includes(f.plane.entity)) || !built(f)) continue;
    if (f.type === 'gear') {
      const one = (teeth) => add('gear', { ...(f.kind === 'face' || f.kind === 'ratchet' ? {} : { module: f.module }), teeth, ...(f.kind === 'worm' ? { starts: f.starts } : {}), width: f.width }, f.name);
      if (f.kind === 'worm') add('gear', { module: f.module, starts: f.starts, width: f.width }, f.name); else one(f.teeth);
      if (f.pair && f.mate > 0 && ['spur', 'helical', 'bevel', 'worm', 'wheel'].includes(f.kind)) one(f.mate);
      continue;
    }
    add('pulley', pulleySize(f), f.name);
    const d = f.groove === 'teeth' ? driveFacts(f) : null;
    if (!d) continue;
    add('pulley', pulleySize(matePulley(f)), f.name);
    add('belt', { ...(d.toothed ? { teeth: d.n, pitch: f.beltPitch } : {}), length: r3d(d.length), width: r3d(f.width - 2 * f.toothFit) }, f.name);
  }
  const order = { pulley: 0, belt: 1, gear: 2 };
  return [...rows.values()].sort((a, b) => order[a.what] - order[b.what]);
}

/**
 * The rectangular bays the lines make: four members, two parallel pairs, joined end to end in one plane.
 * members: info.members ({ i, a, b }), segs: the feature's lines. → [{ segs: [4 lines], w, h }] (w along the first member)
 */
export function findBays(members, segs, limit = 120) {
  if (!members || members.length < 4 || members.length > limit) return [];
  const ms = members.map((m) => ({ i: m.i, a: m.a, b: m.b, d: V.norm(V.sub(m.b, m.a)), L: V.len(V.sub(m.b, m.a)) }));
  const tol = 1e-3;
  const same = (p, q) => V.len(V.sub(p, q)) <= tol;
  const joins = (x, y) => [x.a, x.b].some((p) => [y.a, y.b].some((q) => same(p, q)));
  const out = [], seen = new Set();
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    const r1 = ms[i], r2 = ms[j];
    if (Math.abs(V.dot(r1.d, r2.d)) < 0.999 || joins(r1, r2)) continue;
    const link = ms.filter((s) => s !== r1 && s !== r2 && Math.abs(V.dot(s.d, r1.d)) < 1e-6 && joins(s, r1) && joins(s, r2));
    if (link.length !== 2) continue;
    const [s1, s2] = link;
    const key = [r1.i, r2.i, s1.i, s2.i].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    // same plane: all four lines' endpoints within a plane
    const n = V.norm(V.cross(r1.d, s1.d));
    const pts = [r1.a, r1.b, r2.a, r2.b, s1.a, s1.b, s2.a, s2.b];
    if (pts.some((p) => Math.abs(V.dot(V.sub(p, r1.a), n)) > tol)) continue;
    seen.add(key);
    const e2 = V.cross(n, r1.d);
    out.push({ segs: [r1, s1, r2, s2].map((m) => segs[m.i]), w: s1.L > 0 ? r1.L : 0, h: s1.L, ids: [r1.i, s1.i, r2.i, s2.i], d2: Math.abs(V.dot(V.sub(r2.a, r1.a), e2)) });
  }
  return out;
}
