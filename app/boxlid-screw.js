/* SPDX-License-Identifier: Apache-2.0 */
/**
 * boxlid-screw.js — 0.14 MW.462: the screw-in style of Box and lid (DOM-free; the solids use the helical solid of threads.js, boltSolid).
 *
 * The thread form is our own print-friendly trapezoid: both flanks at 45° to the axis (so a printed thread never overhangs
 * more than 45°), crest and root flats of one fifth of the pitch, depth 0.3 pitch. The socket's profile is the plug's profile moved
 * out by the clearance, so the radial gap between the two threads is exactly the clearance at every angle.
 *
 *   pitch   2 mm up to 40 mm across the opening, 3 up to 80, 4 above (or typed)
 *   turns   2.5 by default: the plug is turns × pitch long and the socket one pitch deeper
 *   where   'wall'   the socket's grooves are cut into the wall (the wall is thick enough: thread depth + 1 mm), its crest is the opening
 *           'collar' else: the socket's ridges stand inward from the opening's surface on a thin collar fused with the wall
 */
import { boltSolid } from './threads.js';

export const BOXLID_GRIPS = ['plain', 'knurl', 'flats', 'notches'];   // 0.16: notches = finger notches (round lids)
export const SCREW_FORM = 'trapezoid-45';
export const SCREW_DEFAULTS = { turns: 2.5, ring: false, ringWall: 2, grip: 'plain', flats: 6, notchW: 10, notchD: 1.5 };
/** The screw-only fields: written to a file only with the screw style (an older reader refuses the style). */
export const SCREW_KEYS = ['pitch', 'threadDepth', 'turns', 'ring', 'ringWall', 'grip', 'flats', 'notches', 'notchW', 'notchD'];
export const autoScrewPitch = (dia) => (dia <= 40 ? 2 : dia <= 80 ? 3 : 4);
const COLLAR_WALL = 0.6, OVERLAP = 0.3, MIN_CORE = 1;

/** The finger notches' count when none is typed: one per about 18 mm of the rim's edge, at least 4. */
export const defaultNotches = (rim) => Math.max(4, Math.round(2 * Math.PI * rim / 18));
/** The finger-notch numbers of a round plate of radius `rim` whose thread stands on radius `keep`: { n, w, d, rc } or { error: [key, values] }. Only for grip 'notches'. */
export function notchDims(f, rim, keep) {
  const n = f.notches ?? defaultNotches(rim), w = f.notchW ?? SCREW_DEFAULTS.notchW, d = f.notchD ?? SCREW_DEFAULTS.notchD;
  if (!(Number.isInteger(n) && n >= 3 && n <= 48 && Number.isFinite(w) && w > 0 && Number.isFinite(d) && d > 0)) return { error: ['boxlid.err.notch_size'] };
  const maxN = Math.floor(0.85 * 2 * Math.PI * rim / w + 1e-9);
  if (n > maxN) return { error: ['boxlid.err.notch_many', { max: Math.max(0, maxN) }] };
  const maxD = rim - keep - 0.4;
  if (d > maxD + 1e-9) return { error: ['boxlid.err.notch_depth', { max: +Math.max(0, maxD).toPrecision(4) }] };
  if (!(d < w / 2)) return { error: ['boxlid.err.notch_deep', { max: +(w / 2).toPrecision(4) }] };
  return { n, w, d, rc: (w * w / 4 + d * d) / (2 * d) };
}

/** The profile over one pitch as (u, r) corners, crest first, with `r0` the minor radius (the crest of a socket's ridge). */
export function screwCorners(pitch, depth, rMinor) {
  const flat = (pitch - 2 * depth) / 2, R = rMinor + depth;
  return [[0, R], [flat, R], [flat + depth, rMinor], [flat + depth + flat, rMinor], [pitch, R]];
}

/**
 * The numbers of a screw-in lid for an opening of radius `ro` whose wall is `wallT` thick, else { error: [key, values] }.
 * → { pitch, depth, turns, lp (plug length), zone (socket depth), where, ro, c, rSock: [minor, major], rPlug: [minor, major], hole }
 */
export function screwDims(f, ro, wallT, collarOnly = false) {
  const c = f.clearance, pitch = f.pitch ?? autoScrewPitch(2 * ro), turns = f.turns ?? SCREW_DEFAULTS.turns;
  const num = (v) => Number.isFinite(v) && v > 0;
  if (!num(pitch) || !num(turns) || (f.threadDepth !== undefined && !num(f.threadDepth))) return { error: ['boxlid.err.positive'] };
  const depth = f.threadDepth ?? 0.3 * pitch;
  if (!(2 * depth < 0.9 * pitch)) return { error: ['boxlid.err.screw_depth', { max: +(0.45 * pitch).toPrecision(4) }] };
  const where = !collarOnly && wallT >= depth + 1 ? 'wall' : 'collar';
  if (where === 'collar' && wallT < COLLAR_WALL) return { error: ['boxlid.err.screw_wall', { need: COLLAR_WALL, wall: +wallT.toPrecision(4) }] };
  const rSock = where === 'wall' ? [ro, ro + depth] : [ro - depth, ro];
  const rPlug = [rSock[0] - c, rSock[1] - c];
  if (!(rPlug[0] > MIN_CORE)) return { error: ['boxlid.err.screw_small', { min: +(2 * (MIN_CORE + c + (where === 'collar' ? depth : 0))).toPrecision(4) }] };
  let hole = 0;
  if (f.ring) {
    const rw = f.ringWall ?? SCREW_DEFAULTS.ringWall;
    hole = rPlug[0] - rw;
    if (!(rw > 0) || !(hole > 0.5)) return { error: ['boxlid.err.screw_ring', { max: +(rPlug[0] - 0.5).toPrecision(4) }] };
  }
  return { pitch, depth, turns, lp: turns * pitch, zone: turns * pitch + pitch, where, ro, c, rSock, rPlug, hole };
}

/** The plug: a threaded cylinder of length lp from z = z0 up (axis z, centred on the origin), tip chamfered at 45°. → Manifold */
export function screwPlug(M, T, d, { z0 = 0, res = 64, ext = 0 } = {}) {
  const corners = screwCorners(d.pitch, d.depth, d.rPlug[0]);
  const bolt = T(T(boltSolid(M, T, corners, d.lp + ext, { segments: res })).translate([0, 0, z0 - ext]));
  const rMaj = d.rPlug[1] + 0.05, ch = rMaj - d.rPlug[0], top = z0 + d.lp;
  const keep = T(M.Manifold.union([
    T(T(M.Manifold.cylinder(top - ch - (z0 - ext) + 1e-3, rMaj, rMaj, res)).translate([0, 0, z0 - ext])),
    T(T(M.Manifold.cylinder(ch, rMaj, d.rPlug[0], res)).translate([0, 0, top - ch])),
  ]));
  return T(bolt.intersect(keep));
}

/**
 * The socket's material in the frame where the rim is z = 0 and the thread goes down to z = -zone:
 *   wall    → { cut }: the cavity to take from a box whose opening stops at z = -zone (grooves into the wall, chamfered at the rim)
 *   collar  → { add }: the collar to add inside the opening (ridges inward from the opening's surface, chamfered at the rim)
 * Both run a little past z = 0 so the cut is clean; the cavity's phase is the plug's (same corners moved by the clearance).
 */
export function screwSocket(M, T, d, { res = 64 } = {}) {
  const corners = screwCorners(d.pitch, d.depth, d.rSock[0]);
  const ext = 0.5, h = d.zone + ext;
  const bolt = T(T(boltSolid(M, T, corners, h, { segments: res })).translate([0, 0, -d.zone]));
  const ch = d.depth, rMaj = d.rSock[1];   // the lead-in cone: full major radius at the rim, 45° down to the minor radius
  const cone = T(T(M.Manifold.cylinder(ch + ext, d.rSock[0], rMaj + ext, res)).translate([0, 0, -ch]));
  if (d.where === 'wall') return { cut: T(M.Manifold.union([bolt, cone])) };
  const ring = T(T(M.Manifold.cylinder(h, d.ro + OVERLAP, d.ro + OVERLAP, res)).translate([0, 0, -d.zone]));
  const collar = T(T(ring.subtract(bolt)).subtract(cone));
  const box = T(T(M.Manifold.cube([4 * d.ro + 4, 4 * d.ro + 4, d.zone], true)).translate([0, 0, -d.zone / 2]));   // the collar stops at the rim (z = 0)
  return { add: T(collar.intersect(box)) };
}

/** The ray from (0, 0) at angle a meets the outline polygon where? → [x, y] */
function rayHit(poly, a) {
  const dx = Math.cos(a), dy = Math.sin(a);
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], ex = q[0] - p[0], ey = q[1] - p[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const s = (p[0] * dy - p[1] * dx) / den, t = (p[0] * ey - p[1] * ex) / den;
    if (s >= -1e-9 && s <= 1 + 1e-9 && t > 0 && t < best) best = t;
  }
  return Number.isFinite(best) ? [dx * best, dy * best] : [0, 0];
}

/** The plate outline (a CrossSection about its own centre) with the grip: plain, knurl (V grooves round the edge) or flats.
 *  `keep`: the plug's major radius; the grip never reaches inside it plus 0.4 mm, so the plug's thread always stands on the plate. */
export function gripOutline(M, T, outline, f, keep = 0) {
  const grip = f.grip ?? 'plain';
  if (grip === 'plain') return outline;
  const b = outline.bounds(), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
  const span = Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]);
  if (grip === 'flats') {
    const n = f.flats ?? SCREW_DEFAULTS.flats, rp = span / 2, ap = Math.min(rp, Math.max(rp * (1 + Math.cos(Math.PI / n)) / 2, keep + 0.4)), rc = ap / Math.cos(Math.PI / n);
    const pts = Array.from({ length: n }, (_, i) => { const a = Math.PI / n + 2 * Math.PI * i / n; return [cx + rc * Math.cos(a), cy + rc * Math.sin(a)]; });
    return T(outline.intersect(T(new M.CrossSection([pts], 'Positive'))));
  }
  if (grip === 'notches') {
    // finger notches: a circle through two rim points `w` apart and `d` inside the rim at the middle, n evenly spaced; the first on +x
    // (half a step on when a tether strip lies on +x, so a ridge sits there)
    const rim = span / 2, nd = notchDims(f, rim, keep);
    if (nd.error) throw new Error(nd.error[0]);
    const seg = 48, cuts = [], off0 = f.tether ? Math.PI / nd.n : 0;
    for (let k = 0; k < nd.n; k++) {
      const a = off0 + 2 * Math.PI * k / nd.n, rho = rim - nd.d + nd.rc;
      cuts.push(T(T(M.CrossSection.circle(nd.rc, seg)).translate([cx + rho * Math.cos(a), cy + rho * Math.sin(a)])));
    }
    return T(outline.subtract(T(M.CrossSection.union(cuts))));
  }
  // knurl: about one groove every 2.5 mm of edge, 0.8 mm deep (less on a small plate)
  const polys = outline.toPolygons().map((p) => p.map(([x, y]) => [x - cx, y - cy]));
  const poly = polys[0];
  let per = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; per += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  const n = Math.max(12, Math.round(per / 2.5)), gd = Math.max(0.2, Math.min(0.8, 0.06 * span, span / 2 - keep - 0.4)), hw = Math.min(0.7, per / n / 3);
  const cuts = [];
  for (let k = 0; k < n; k++) {
    const a = 2 * Math.PI * (k + 0.5) / n, [hx, hy] = rayHit(poly, a), l = Math.hypot(hx, hy), ux = hx / l, uy = hy / l, tx = -uy, ty = ux;
    const out = 0.5, wide = hw * (gd + out) / gd;
    const ap = [cx + hx - ux * gd, cy + hy - uy * gd], b1 = [cx + hx + ux * out + tx * wide, cy + hy + uy * out + ty * wide], b2 = [cx + hx + ux * out - tx * wide, cy + hy + uy * out - ty * wide];
    const tri = [ap, b1, b2], ar = (b1[0] - ap[0]) * (b2[1] - ap[1]) - (b2[0] - ap[0]) * (b1[1] - ap[1]);
    cuts.push(T(new M.CrossSection([ar < 0 ? tri.reverse() : tri], 'Positive')));
  }
  return T(outline.subtract(T(M.CrossSection.union(cuts))));
}

/** [x, y] of the circle an opening loop is, { cx, cy, r } or null when it is not round (8 or more corners, all within 0.5 % of one radius). */
export function loopCircle(loop) {
  if (!loop || loop.length < 8) return null;
  let cx = 0, cy = 0;
  for (const [x, y] of loop) { cx += x; cy += y; }
  cx /= loop.length; cy /= loop.length;
  const rs = loop.map(([x, y]) => Math.hypot(x - cx, y - cy)), r = rs.reduce((a, b) => a + b, 0) / rs.length;
  return rs.every((q) => Math.abs(q - r) <= 0.005 * r + 1e-9) ? { cx, cy, r } : null;
}
