/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * boardpanel.js — 0.15: the Printed hardware kind Perforated board (`boardpanel`), DOM-free: the grid of round holes, the screw holes on bosses and the
 * split to fit the print bed. Millimetres, 64-bit. The mesh is built in wallmount-mesh.js. The starting sizes are our own, not a standard, and nothing is
 * claimed about the load the board holds.
 *
 *   width, height (the board, u and v), boardT, holeD, spacing (hole centres, both ways), margin (least distance from a hole edge to the board edge; the grid
 *   is centred and holds as many holes as fit), radius (corner round), screwHoles, holeMode 'clear' (screw) | 'typed' (hole), holeShape 'plain' | 'countersunk'
 *   (the bracket's hole: the caller passes it and the screw table as `kit`), screwSpacing (0 = the four corners), bossD (0 = 2.5 screw diameters), standoff (boss height,
 *   0 = no boss), bedW, bedD (0 = not split that way).
 *
 * The board lies as it prints: front face on the plane, bosses standing up from its back.
 */
export const BOARD_MAX_HOLES = 4000, BOARD_MAX_TRIANGLES = 500000, BOARD_MAX_PIECES = 100;
export const BOARD_PIECE_GAP = 10;   // mm between pieces laid side by side
export const BOARD_MIN_MARGIN = 0.4;   // our own least skin between a hole and the board's edge (a printability floor, not a strength figure)
export const BOARD_HOLE_SHAPES = ['plain', 'countersunk'];
export const BOARD_HOLE_MODES = ['clear', 'typed'];
export const BOARD_HOLE_KINDS = ['round', 'slot'];   // 0.15: what the board's holes are
import { boardOpenings } from './boardopenings.js';   // 0.16 MW.1271

const E = 1e-9;
const R6 = (v) => +Number(v).toPrecision(6);

/** Sides of a board hole for the part's Curves setting: a multiple of four (the hole is its full diameter across u and v), kept modest. */
export const boardSides = (resolution = 64) => Math.max(12, Math.min(32, 4 * Math.round(resolution / 8)));
/** How far (x, y) lies inside the rounded outline (negative outside). */
export function insideOutline(x, y, w, h, r) {
  const qx = Math.abs(x) - (w / 2 - r), qy = Math.abs(y) - (h / 2 - r);
  return r - (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0));
}

/** The grid indices of the screw holes in one direction: n grid positions, a typed spacing S (0 = the two ends), even steps put on the nearest position. */
export function screwIndices(n, spacing, S) {
  if (!(S > 0)) return n > 1 ? [0, n - 1] : [0];
  const count = Math.round((n - 1) * spacing / S) + 1;
  if (count < 2) return [Math.floor((n - 1) / 2)];
  const step = (n - 1) / (count - 1);
  // the upper half mirrors the lower, so the places are even from both ends
  const at = Array.from({ length: count }, (_, k) => (2 * k <= count - 1 ? Math.round(k * step) : n - 1 - Math.round((count - 1 - k) * step)));
  return [...new Set(at)].sort((a, b) => a - b);
}

/** Cut places (coordinates) for a length L with max piece B, from the allowed places: fewest pieces, then as even as they can be. null: no way. */
function cutPlaces(L, B, places) {
  const P = [-L / 2, ...places, L / 2], last = P.length - 1;
  let n = 0;
  for (let i = 0; i < last;) {   // greedy: the fewest pieces
    let j = i;
    while (j < last && P[j + 1] - P[i] <= B + E) j++;
    if (j === i) return null;
    i = j; n++;
  }
  if (n === 1) return [];
  if (n > BOARD_MAX_PIECES) return { many: true };
  let cost = P.map((_, i) => (i === 0 ? 0 : Infinity));
  const back = [];
  for (let k = 1; k <= n; k++) {
    const ideal = -L / 2 + L * k / n, next = P.map(() => Infinity), from = P.map(() => -1);
    let lo = 0;
    for (let j = 1; j <= last; j++) {
      while (P[j] - P[lo] > B + E) lo++;
      if (k === n && j !== last) continue;
      if (k < n && j === last) continue;
      const own = k === n ? 0 : (P[j] - ideal) ** 2;
      for (let i = lo; i < j; i++) if (cost[i] + own < next[j] - 1e-9) { next[j] = cost[i] + own; from[j] = i; }
    }
    cost = next; back.push(from);
  }
  const cuts = [];
  for (let k = n - 1, j = last; k > 0; k--) { j = back[k][j]; cuts.unshift(P[j]); }
  return cuts;
}

/**
 * Everything the board is made of. → { err: [key, values] } or { nx, ny, holes: [[x, y]], leftOut, screws: [{ x, y }], hole, bossD, bossR, stepU, stepV,
 * cutsX, cutsY, moved: [{ axis, from, to }], extra: [axis], pieces: [{ x0, x1, y0, y1, screws, col, row }], triangles }.
 */
export function boardPlan(f, kit, sides = boardSides()) {
  const bad = (key, vals) => ({ err: [key, vals] });
  const pos = (v) => Number.isFinite(v) && v > 0, nn = (v) => Number.isFinite(v) && v >= 0;
  // 0.15: boardHoles 'slot' (written only then): slots slotW x slotH with round ends, spacing across and spacingUp up; wall = the least web
  if (f.boardHoles !== undefined && !BOARD_HOLE_KINDS.includes(f.boardHoles)) return bad('hardware.err.kind');
  const slot = f.boardHoles === 'slot';
  if (slot && !(pos(f.slotW) && pos(f.slotH) && pos(f.spacingUp) && pos(f.wall))) return bad('hardware.err.positive');
  if (!(pos(f.width) && pos(f.height) && pos(f.boardT) && (slot || pos(f.holeD)) && pos(f.spacing) && nn(f.margin) && nn(f.radius) && nn(f.screwSpacing) && nn(f.bossD) && nn(f.standoff) && nn(f.bedW) && nn(f.bedD))) return bad('hardware.err.positive');
  if (typeof f.screwHoles !== 'boolean' || !BOARD_HOLE_MODES.includes(f.holeMode) || !BOARD_HOLE_SHAPES.includes(f.holeShape)) return bad('hardware.err.kind');
  const s = f.spacing, sv = slot ? f.spacingUp : s, dw = slot ? f.slotW : f.holeD, dh = slot ? f.slotH : f.holeD;
  const d = Math.min(dw, dh), rs = d / 2, halfX = (dw - d) / 2, halfY = (dh - d) / 2;   // the round end's radius and the straight part's half length
  if (f.margin < BOARD_MIN_MARGIN - E) return bad('hardware.err.board_margin', { min: BOARD_MIN_MARGIN });
  if (slot) {
    const web = Math.min(s - dw, sv - dh);
    if (web < f.wall - E) return bad('hardware.err.board_web', { web: R6(Math.max(0, web)), min: R6(f.wall), s: R6(dw + f.wall), sv: R6(dh + f.wall) });
  } else if (d >= s - E) return bad('hardware.err.board_hole', { d: R6(d), s: R6(s) });
  const count = (len, size, step) => { const room = len - 2 * f.margin - size; return room < -E ? 0 : Math.floor(room / step + 1e-9) + 1; };
  const nx = count(f.width, dw, s), ny = count(f.height, dh, sv);
  if (nx < 1 || ny < 1) return bad('hardware.err.board_none', { need: R6((nx < 1 ? dw : dh) + 2 * f.margin) });
  if (nx * ny > BOARD_MAX_HOLES) return bad('hardware.err.board_many', { n: nx * ny, max: BOARD_MAX_HOLES });
  const radius = Math.min(f.radius, Math.min(f.width, f.height) / 2);
  const X = (i) => (i - (nx - 1) / 2) * s, Y = (j) => (j - (ny - 1) / 2) * sv;

  let hole = null, bossD = 0, bossR = 0, reach = 0, is = [], js = [];
  if (f.screwHoles) {
    hole = kit.holeOf(f);
    if (!(pos(hole.hd) && pos(hole.dk))) return bad('hardware.err.positive');
    if (hole.depth > f.boardT - 0.4 + E) return bad('hardware.err.csk_thin', { min: R6(hole.depth + 0.4) });
    const nominal = f.holeMode === 'typed' ? f.hole : kit.screws[f.screw].d;
    if (f.standoff > 0) {
      bossD = f.bossD > 0 ? f.bossD : R6(2.5 * nominal);
      if (!(bossD >= hole.hd + 1.6 - E)) return bad('hardware.err.board_boss_small', { min: R6(hole.hd + 1.6) });
    }
    reach = Math.max(bossD, hole.dk) / 2; bossR = bossD / 2;
    is = screwIndices(nx, s, f.screwSpacing); js = screwIndices(ny, sv, f.screwSpacing);
    const least = (at, by) => at.slice(1).reduce((m, v, k) => Math.min(m, (v - at[k]) * by), Infinity);
    const gap = Math.min(least(is, s), least(js, sv));
    if (2 * reach > gap + E) return bad('hardware.err.board_boss_fit', { d: R6(2 * reach), gap: R6(gap) });
    const edge = Math.min(...[is[0], is.at(-1)].flatMap((i) => [js[0], js.at(-1)].map((j) => insideOutline(X(i), Y(j), f.width, f.height, radius))));
    if (edge < reach - E) return bad('hardware.err.board_boss_edge', { d: R6(2 * reach), more: R6(Math.ceil((reach - edge) * 100) / 100) });
  }
  const screws = [], taken = new Set();
  for (const j of js) for (const i of is) { screws.push({ x: X(i), y: Y(j) }); taken.add(i + ',' + j); }
  // grid holes a boss (or the screw hole) would cover or cut, and holes the round corners would break, are left out
  const holes = [], nearX = Math.ceil((reach + dw / 2) / s), nearY = Math.ceil((reach + dh / 2) / sv), I = new Set(is), J = new Set(js);
  let leftOut = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (taken.has(i + ',' + j)) continue;
    const x = X(i), y = Y(j);
    // the two ends of a slot (one point for a round hole)
    let out = radius > 0 && [-1, 1].some((e) => { const px = x + e * halfX, py = y + e * halfY; return insideOutline(px, py, f.width, f.height, radius) < rs + 0.2 - E && Math.abs(px) > f.width / 2 - radius && Math.abs(py) > f.height / 2 - radius; });
    for (let dj = -nearY; !out && dj <= nearY; dj++) for (let di = -nearX; di <= nearX; di++) {
      if (!I.has(i + di) || !J.has(j + dj)) continue;
      if (Math.hypot(Math.max(0, Math.abs(di * s) - halfX), Math.max(0, Math.abs(dj * sv) - halfY)) < reach + rs + 0.4 - E) { out = true; break; }
    }
    if (out) leftOut++; else holes.push([x, y]);
  }
  let triangles = 4 * sides * (holes.length + 3 * screws.length);
  if (triangles > BOARD_MAX_TRIANGLES) return bad('hardware.err.board_triangles', { max: BOARD_MAX_TRIANGLES });

  // ---- the split: cuts midway between two rows or columns of holes
  const moved = [], extra = [];
  const split = (axis, L, n, at, bed, used, by) => {
    if (!(bed > 0) || L <= bed + E) return [];
    const gaps = Array.from({ length: n - 1 }, (_, k) => at(k) + by / 2);
    const clear = Math.max(reach, by / 2);
    const free = gaps.filter((c) => used.every((i) => Math.abs(at(i) - c) >= clear - E));
    const got = cutPlaces(L, bed, free), home = cutPlaces(L, bed, gaps);
    if (!got || got.many) return got || null;
    if (home && !home.many) {
      if (home.length !== got.length) extra.push(axis);
      else home.forEach((c, k) => { if (Math.abs(c - got[k]) > 1e-6) moved.push({ axis, from: c, to: got[k] }); });
    }
    return got;
  };
  const cutsX = split('u', f.width, nx, X, f.bedW, is, s), cutsY = split('v', f.height, ny, Y, f.bedD, js, sv);
  if (!cutsX) return bad('hardware.err.board_bed', { bed: R6(f.bedW) });
  if (!cutsY) return bad('hardware.err.board_bed', { bed: R6(f.bedD) });
  if (cutsX.many || cutsY.many || (cutsX.length + 1) * (cutsY.length + 1) > BOARD_MAX_PIECES) return bad('hardware.err.board_pieces', { max: BOARD_MAX_PIECES });
  const xs = [-f.width / 2, ...cutsX, f.width / 2], ys = [-f.height / 2, ...cutsY, f.height / 2], pieces = [];
  for (let row = 0; row + 1 < ys.length; row++) for (let col = 0; col + 1 < xs.length; col++) {
    const p = { x0: xs[col], x1: xs[col + 1], y0: ys[row], y1: ys[row + 1], col, row };
    p.screws = screws.filter((q) => q.x > p.x0 && q.x < p.x1 && q.y > p.y0 && q.y < p.y1).length;
    pieces.push(p);
  }
  // 0.16 MW.1271: openings cut between the holes; `saved` is their share of the board's outline area, in percent
  let openings = [], saved = 0;
  if (f.openings !== undefined) {
    const cut = boardOpenings(f.openings, f, { radius, sides, holes, half: [halfX, halfY], rs, bosses: screws, bossR: hole ? Math.max(bossR, hole.dk / 2) : 0, cutsX, cutsY });
    if (cut.err) return bad(...cut.err);
    openings = cut.openings;
    saved = 100 * cut.area / (f.width * f.height - (4 - Math.PI) * radius * radius);
    for (const q of openings) triangles += 4 * q.length;
    if (triangles > BOARD_MAX_TRIANGLES) return bad('hardware.err.board_triangles', { max: BOARD_MAX_TRIANGLES });
  }
  // the real step between screw holes, least and most, each way
  const step = (at, by) => { const list = at.slice(1).map((v, k) => (v - at[k]) * by); return list.length ? [R6(Math.min(...list)), R6(Math.max(...list))] : null; };
  return { nx, ny, radius, holes, leftOut, screws, hole, bossD, bossR, stepU: step(is, s), stepV: step(js, sv), slot: slot ? { w: dw, h: dh, across: s, up: sv } : null, cutsX, cutsY, moved, extra, pieces, openings, saved, triangles };
}

/** 0.16 MW.1271: a board with openings (written only then). */
export const usesBoardOpenings = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'boardpanel' && !!f.openings);
