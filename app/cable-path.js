/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cable-path.js — 0.16 MW.1629: the path of a cable channel that runs along legs and bends (DOM-free; millimetres, degrees, 64-bit).
 *
 * A row is { len, angle, radius, dir }: a straight leg `len` long, then a bend of `angle` degrees at `radius`. `dir` is 'left', 'right', 'up', 'down' or a
 * typed roll angle about the run, measured against the channel's opening: 0 = toward the opening (up), 90 = right, 180 = down, 270 = left.
 * The path starts at the origin, heading +x, the opening up (+z), left = +y. Directions are always those of the channel as it lies at that row, and the
 * opening turns as little as the path asks. The path line runs along the middle of the floor's underside.
 */
export const CHANNEL_MAX_ROWS = 40;
export const PATH_DIRS = ['left', 'right', 'up', 'down'];
const ROLL = { up: 0, right: 90, down: 180, left: 270 };
export const PATH_DEFAULT = [
  { len: 60, angle: 90, radius: 30, dir: 'left' }, { len: 40, angle: 90, radius: 30, dir: 'right' }, { len: 60, angle: 0, radius: 30, dir: 'left' },
];
export const PATH_PLACES = ['beside', 'on'];
const RAD = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / len3(a));
/** v turned by `ang` (rad) about the unit axis u. */
const turn = (v, u, ang) => add(add(mul(v, Math.cos(ang)), mul(cross(u, v), Math.sin(ang))), mul(u, dot(u, v) * (1 - Math.cos(ang))));

export const rollOf = (dir) => (typeof dir === 'number' ? dir : ROLL[dir]);

/** Whether a row list has the shape a file may hold. */
export function goodRows(rows) {
  const n = (v) => Number.isFinite(v) && v >= 0 && v <= 1e6;
  return Array.isArray(rows) && rows.length >= 1 && rows.length <= 1000 && rows.every((r) => r && typeof r === 'object' && n(r.len) && n(r.angle) && n(r.radius)
    && (PATH_DIRS.includes(r.dir) || (Number.isFinite(r.dir) && r.dir >= -360 && r.dir <= 360)));
}

/** Rows → { segs, total, end: { p, T, U, S } }. A segment: { kind 'line' | 'arc', s0, len, p, T, U, S (at its start), axis, angle, radius, centre, row }. */
export function pathOf(rows) {
  let p = [0, 0, 0], T = [1, 0, 0], U = [0, 0, 1], s = 0;
  const segs = [];
  const side = () => cross(U, T);   // left
  rows.forEach((r, row) => {
    if (r.len > 1e-9) {
      segs.push({ kind: 'line', s0: s, len: r.len, p, T, U, S: side(), row });
      p = add(p, mul(T, r.len)); s += r.len;
    }
    if (r.angle > 1e-9) {
      const roll = rollOf(r.dir) * RAD, right = mul(side(), -1);
      const D = norm(add(mul(U, Math.cos(roll)), mul(right, Math.sin(roll))));   // toward the bend's centre
      const axis = norm(cross(T, D)), a = r.angle * RAD, centre = add(p, mul(D, r.radius));
      const seg = { kind: 'arc', s0: s, len: r.radius * a, p, T, U, S: side(), row, axis, angle: a, radius: r.radius, centre, roll };
      segs.push(seg);
      p = add(centre, turn(sub(p, centre), axis, a)); T = norm(turn(T, axis, a)); U = norm(turn(U, axis, a)); s += seg.len;
    }
  });
  return { segs, total: s, end: { p, T, U, S: side() } };
}

/** The point and frame on one segment, `d` mm from its start. */
function onSeg(g, d) {
  if (g.kind === 'line') return { p: add(g.p, mul(g.T, d)), T: g.T, U: g.U, S: g.S };
  const a = d / g.radius;
  return { p: add(g.centre, turn(sub(g.p, g.centre), g.axis, a)), T: turn(g.T, g.axis, a), U: turn(g.U, g.axis, a), S: turn(g.S, g.axis, a) };
}
export function pathAt(P, s) {
  if (s >= P.total - 1e-9) return { ...P.end, s: P.total };
  const g = P.segs.find((x) => s < x.s0 + x.len - 1e-9) || P.segs[P.segs.length - 1];
  return { ...onSeg(g, Math.max(0, s - g.s0)), s };
}

/** Stations from a to b along the path: a bend is cut into pieces of at most `step` rad, and every value in `breaks` is a station. */
export function pathStations(P, a, b, step, breaks = []) {
  const at = new Set([a, b]);
  for (const g of P.segs) {
    const n = g.kind === 'arc' ? Math.max(2, Math.ceil(g.angle / step - 1e-9)) : 1;
    for (let i = 0; i <= n; i++) { const s = g.s0 + g.len * i / n; if (s > a && s < b) at.add(s); }
  }
  for (const s of breaks) if (s > a && s < b) at.add(s);
  const list = [...at].sort((x, y) => x - y).filter((s, i, l) => i === 0 || i === l.length - 1 || s - l[i - 1] > 1e-6);
  if (list.length > 2 && list.at(-1) - list.at(-2) <= 1e-6) list.splice(-2, 1);
  return list.map((s) => pathAt(P, s));
}

/** The half widths and the height a bend has to clear: the lid's (or without a lid the channel's) outer half width and whole height. */
export function pathRoom(f, plan) {
  return { side: f.lid !== false ? plan.hwO : plan.Wo / 2, height: plan.top + (f.lid !== false ? f.thick : 0) };
}
/** The least radius of a bend in this direction (mm). */
export function leastRadius(f, plan, dir) {
  const R = pathRoom(f, plan), a = rollOf(dir) * RAD;
  return Math.ceil((Math.abs(Math.sin(a)) * R.side + Math.abs(Math.cos(a)) * R.height + 0.5) * 10 - 1e-6) / 10;
}

/** Where two far parts of the path would run into each other, or null. */
function crossing(f, plan, P) {
  const { side, height } = pathRoom(f, plan);
  const ds = Math.max(1, P.total / 2000), list = [];
  for (const g of P.segs) {
    const n = Math.max(1, Math.ceil(g.len / ds));
    for (let i = 0; i < n; i++) list.push({ ...onSeg(g, g.len * i / n), s: g.s0 + g.len * i / n });
  }
  list.push({ ...P.end, s: P.total });
  const apart = 3 * Math.min(side, height), reach = 2 * Math.max(side, height) + ds;
  for (const a of list) {
    for (const b of list) {
      if (b.s - a.s <= apart) continue;
      const d = sub(b.p, a.p);
      if (Math.abs(d[0]) > reach || Math.abs(d[1]) > reach || Math.abs(d[2]) > reach) continue;
      if (Math.abs(dot(d, a.T)) <= Math.max(ds, side * 0.5) && Math.abs(dot(d, a.S)) < 2 * side - 1e-6 && Math.abs(dot(d, a.U)) < height - 1e-6) return [a, b];
    }
  }
  return null;
}

/** [message key, values] when the rows cannot make a channel, else null. */
export function pathProblem(f, plan) {
  const rows = f.path, R6 = (v) => +Number(v).toPrecision(6);
  if (!Array.isArray(rows) || !rows.length) return ['hardware.err.cable_path_empty'];
  if (rows.length > CHANNEL_MAX_ROWS) return ['hardware.err.cable_path_rows', { max: CHANNEL_MAX_ROWS }];
  if (!goodRows(rows)) return ['hardware.err.positive'];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!(r.angle > 1e-9)) continue;
    if (r.angle > 270) return ['hardware.err.cable_path_angle', { n: i + 1 }];
    const min = leastRadius(f, plan, r.dir);
    if (!(r.radius > 0)) return ['hardware.err.cable_path_radius0', { n: i + 1, min: R6(min) }];
    if (r.radius < min - 1e-9) return ['hardware.err.cable_path_tight', { n: i + 1, min: R6(min) }];
  }
  const P = pathOf(rows);
  if (!(P.total >= 1)) return ['hardware.err.cable_path_empty'];
  if (P.total > 1e5) return ['hardware.err.cable_path_long'];
  const hit = crossing(f, plan, P);
  if (hit) return ['hardware.err.cable_path_crosses', { a: R6(+hit[0].s.toFixed(1)), b: R6(+hit[1].s.toFixed(1)) }];
  const cut = pathPieces(f, plan, P);
  if (cut.list.length > 40) return ['hardware.err.cable_many', { max: 40 }];
  return null;
}

/** Whether every point of the path lies in one plane. */
export function pathPlanar(P) {
  const pts = pathStations(P, 0, P.total, 10 * RAD).map((q) => q.p);
  let far = 0, u = null;
  for (const q of pts) { const d = len3(sub(q, pts[0])); if (d > far) { far = d; u = norm(sub(q, pts[0])); } }
  if (!u) return true;
  let out = 0, n = null;
  for (const q of pts) { const c = cross(u, sub(q, pts[0])), d = len3(c); if (d > out) { out = d; n = norm(c); } }
  if (out < 1e-6 * Math.max(1, far)) return true;
  return pts.every((q) => Math.abs(dot(n, sub(q, pts[0]))) < 1e-6 * Math.max(1, far));
}

/** The x and y extent of the part of the path from a to b as laid on the bed (turned so it starts along +x, opening up), half widths included. */
export function pathSpan(P, a, b, half, extra = 0) {
  const o = pathAt(P, a), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const q of pathStations(P, a, b, 5 * RAD)) {
    for (const k of [-half, half]) {
      const d = sub(add(q.p, mul(q.S, k)), o.p), xy = [dot(d, o.T), dot(d, o.S)];
      for (let i = 0; i < 2; i++) { lo[i] = Math.min(lo[i], xy[i]); hi[i] = Math.max(hi[i], xy[i]); }
    }
  }
  return [hi[0] - lo[0] + extra, hi[1] - lo[1]];
}

/**
 * The pieces the run prints in. A tongue (at the run's end), a socket (at its start) and screw holes need a straight end leg of `need` mm. Longer than the
 * bed (or the longest piece), the straight end legs are cut off into straight pieces joined by tongue and socket; the bends stay in one piece.
 * → { list: [{ a, b, socket, tongue, holes: [s] }], head, tail, need, socket, tongue, big: null | [x, y], minStraight }
 */
export function pathPieces(f, plan, P = pathOf(f.path)) {
  const rows = f.path, screws = f.baseStyle === 'screw', need = plan.e + (screws ? f.hole + 2 : 1);
  const straight = P.segs.every((g) => g.kind === 'line');
  const last = rows[rows.length - 1];
  const head = straight ? P.total : P.segs[0]?.kind === 'line' ? P.segs[0].len : 0;
  const tail = straight ? P.total : (last.angle > 1e-9 ? 0 : P.segs.at(-1)?.kind === 'line' ? P.segs.at(-1).len : 0);
  const socket = head >= need - 1e-9, tongue = tail >= need - 1e-9;
  const Lmax = Math.max(plan.minStraight, Math.min(f.bed - f.tongue, f.pieceLen > 0 ? f.pieceLen : Infinity));
  const half = pathRoom(f, plan).side;
  const fits = (a, b) => { const s = pathSpan(P, a, b, half, f.tongue); return Math.max(...s) <= f.bed + 1e-9 && (!(f.pieceLen > 0) || !straight || b - a <= f.pieceLen + 1e-9); };
  const cuts = [];
  if (straight) {
    const n = Math.max(1, Math.ceil(P.total / Lmax - 1e-9));
    for (let i = 1; i < n; i++) cuts.push(P.total * i / n);
  } else if (!fits(0, P.total) || (f.pieceLen > 0 && P.total > f.pieceLen + 1e-9)) {
    // each long end leg gives up all but a joint's room, in equal straight pieces; the piece with the bends keeps the rest
    for (const end of [0, 1]) {
      const off = (end ? tail : head) - need;
      if (off < plan.minStraight - 1e-9) continue;
      const n = Math.max(1, Math.ceil(off / Lmax - 1e-9));
      for (let i = 1; i <= n; i++) cuts.push(end ? P.total - off * i / n : off * i / n);
    }
    cuts.sort((x, y) => x - y);
  }
  const ends = [0, ...cuts, P.total], list = [];
  for (let i = 0; i + 1 < ends.length; i++) {
    const a = ends[i], b = ends[i + 1];
    const pc = { a, b, socket: i > 0 || socket, tongue: i + 2 < ends.length || tongue, holes: [] };
    if (screws) {
      const inset = plan.e + f.hole / 2 + 1;
      // one hole near each end that is a straight leg with room
      const headRoom = i > 0 || head >= need - 1e-9, tailRoom = i + 2 < ends.length || tail >= need - 1e-9;
      if (headRoom && b - a >= inset + 1e-9) pc.holes.push(a + inset);
      if (tailRoom && b - a >= inset + 1e-9 && b - inset > (pc.holes[0] ?? -Infinity) + f.hole + 0.5) pc.holes.push(b - inset);
    }
    list.push(pc);
  }
  const big = list.map((c) => pathSpan(P, c.a, c.b, half, c.tongue ? f.tongue : 0)).find((s) => Math.max(...s) > f.bed + 1e-9) || null;
  return { list, head, tail, need, socket, tongue, big };
}
