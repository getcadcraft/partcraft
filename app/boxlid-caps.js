/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words go through t(); the rest are identifiers. */
/**
 * boxlid-caps.js — 0.15: the two cap lids of a round box typed in sizes, Screw-on and Bayonet, and their optional tether.
 *
 *   screwcap  the thread stands OUT from the outside of the box's top (the neck); the cap has the same thread inside, moved out by the
 *             clearance, so the radial gap is the clearance at every angle (the thread form is the screw-in lid's)
 *   bayonet   2 or 3 lugs on the neck; L slots in the cap: push down, turn clockwise a quarter turn (seen from above). The slot is the lug
 *             grown by the clearance on every side.
 *   tether    a flat strip from the cap's plate to a ring round the neck, one printed piece with the cap, lying flat. The ring turns freely
 *             on the neck, so it follows the cap while it unscrews (no swivel is printed). A bead under the ring keeps it from sliding down,
 *             the thread or the lugs from coming off the top.
 *
 * Everything is built in the seated frame (box axis = z, box base z = 0, rim z = H, cap on top), then the cap is turned over to print:
 * capPrint = (x, -y, H + thick - z). DOM-free.
 */
import { boltSolid } from './threads.js';
import { screwCorners, autoScrewPitch, gripOutline, notchDims } from './boxlid-screw.js';

export const CAP_STYLES = ['screwcap', 'bayonet'];
export const CAP_LUGS = [2, 3];
export const CAP_DEFAULTS = { turns: 2.5, grip: 'plain', flats: 6, lugs: 2, lugW: 5, lugH: 2, lugD: 1.2, tetherLen: 0, tetherW: 6, tetherT: 1 };
/** The fields each cap style writes to a file. */
export const SCREWCAP_KEYS = ['pitch', 'threadDepth', 'turns', 'grip', 'flats', 'notches', 'notchW', 'notchD'];
export const BAYONET_KEYS = ['lugs', 'lugW', 'lugH', 'lugD', 'grip', 'flats', 'notches', 'notchW', 'notchD'];
export const TETHER_KEYS = ['tetherLen', 'tetherW', 'tetherT'];
export const CAP_ALL_KEYS = ['lugs', 'lugW', 'lugH', 'lugD', 'tether', ...TETHER_KEYS];   // those no other style has
const RING_GAP = 0.25, BEAD = 0.8, MOUTH = 0.5, MIN_WALL = 0.8, SLOT_LAND = 1.2;
const R6 = (v) => +Number(v).toPrecision(6);

/** All the numbers of a cap and neck from the feature. `error` is [message key, values] when they cannot be made. */
export function capDims(f) {
  const d = { ...CAP_DEFAULTS, ...Object.fromEntries(Object.keys(CAP_DEFAULTS).filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) };
  const c = f.clearance, H = f.height, w = f.wall, T = f.thick, R = f.length / 2;
  const pos = (v) => Number.isFinite(v) && v > 0;
  const bad = (key, vals) => ({ error: [key, vals] });
  if (w < MIN_WALL) return bad('boxlid.err.cap_wall', { min: MIN_WALL });
  let out, depth, pitch = 0, zone, alpha = 0;   // out: how far the neck's thread or lugs stand out; zone: the cap's skirt below the rim
  if (f.style === 'screwcap') {
    pitch = f.pitch ?? autoScrewPitch(f.length);
    depth = f.threadDepth ?? 0.3 * pitch;
    if (!(pos(pitch) && pos(depth) && pos(d.turns))) return bad('boxlid.err.positive');
    if (!(2 * depth < 0.9 * pitch)) return bad('boxlid.err.screw_depth', { max: +(0.45 * pitch).toPrecision(4) });
    out = depth; zone = d.turns * pitch + MOUTH;
  } else {
    if (!(CAP_LUGS.includes(d.lugs) && pos(d.lugW) && pos(d.lugH) && pos(d.lugD))) return bad('boxlid.err.positive');
    if (d.lugD < 0.5 || d.lugH < 0.8) return bad('boxlid.err.cap_lug_small');
    depth = d.lugD; out = d.lugD;
    alpha = d.lugW / (2 * R);
    // each L slot spans its quarter turn plus the lug and the clearance on both ends; a land must be left before the next one
    const land = (2 * Math.PI / d.lugs - Math.PI / 2 - 2 * (alpha + c / R)) * R;
    if (land < SLOT_LAND - 1e-9) return bad('boxlid.err.cap_lugs', { max: R6(Math.max(0, +((((2 * Math.PI / d.lugs - Math.PI / 2) * R - SLOT_LAND - 2 * c)).toFixed(2)))) });
    zone = 3 * d.lugH + c;   // lug top one lug height under the rim, a ledge one lug height under the slot
  }
  const keep = R + out + c, Ro = keep + w;
  if (f.grip === 'notches') { const nd = notchDims(f, Ro, keep); if (nd.error) return { error: nd.error }; }
  const skirtBottom = H - zone;
  let tether = null, lowest = skirtBottom;
  if (f.tether) {
    const tt = d.tetherT, tw = d.tetherW;
    if (!(pos(tt) && pos(tw) && Number.isFinite(d.tetherLen) && d.tetherLen >= 0)) return bad('boxlid.err.positive');
    if (tt < 0.4 || tt > T + 1e-9) return bad('boxlid.err.cap_strip_thick', { max: R6(T) });
    if (tw < 2 || tw > 2 * R) return bad('boxlid.err.cap_strip_wide', { max: R6(2 * R) });
    if (out < RING_GAP + 0.2 - 1e-9) return bad('boxlid.err.cap_ring_hold', { min: RING_GAP + 0.2 });
    const seatTop = skirtBottom - 0.2, seatH = tt + 0.6, beadTop = seatTop - seatH, beadBottom = beadTop - 2 * BEAD - 0.4;
    lowest = beadBottom;
    // the strip must let the cap come right off: up the skirt, and back down to the ring
    const least = Math.ceil(2 * zone + T + seatH), auto = Math.ceil(least + Ro);
    if (d.tetherLen > 0 && d.tetherLen < least - 1e-9) return bad('boxlid.err.cap_strip_short', { min: least });
    const ri = R + RING_GAP, ro = ri + Math.max(2, w);
    tether = { t: tt, w: tw, len: d.tetherLen > 0 ? d.tetherLen : auto, least, auto: !(d.tetherLen > 0), ri, ro, seatTop, seatH, beadTop, beadBottom };
  }
  if (lowest < f.floor + 0.5 - 1e-9) return bad('boxlid.err.cap_low', { min: R6(Math.ceil((H - lowest + f.floor + 0.5) * 100) / 100) });
  return { ...d, c, R, H, w, T, pitch, depth, zone, out, keep, Ro, alpha, skirtBottom, tether };
}

/** The read-out Properties shows (sizes in mm). null when the sizes are refused. */
export function capFacts(f) {
  const d = capDims(f);
  if (d.error) return null;
  return { neck: 2 * d.R, major: 2 * (d.R + d.out), capInside: 2 * (d.R + d.c), capOutside: 2 * d.Ro, skirt: d.zone, pitch: d.pitch, depth: d.depth, lugs: f.style === 'bayonet' ? d.lugs : 0,
    clearance: d.c, turns: f.style === 'screwcap' ? d.turns : 0, tether: d.tether ? { length: d.tether.len, least: d.tether.least, ring: 2 * d.tether.ri } : null };
}

/**
 * The two pieces in the box's frame (axis z through the origin, base on z = 0): { box, lid, past }. `box` takes the already hollow box; `lid` is
 * the cap turned over to print (plate on z = 0), centred on the origin; `past` is how far the neck stands out past the box.
 */
export function capSolids(M, T, f, box, { res = 64 } = {}) {
  const d = capDims(f);
  const { R, H, w, c } = d;
  const cyl = (r0, r1, z0, z1) => T(T(M.Manifold.cylinder(z1 - z0, r0, r1, res)).translate([0, 0, z0]));
  const tube = (ri, ro, z0, z1) => T(cyl(ro, ro, z0, z1).subtract(cyl(ri, ri, z0 - 1, z1 + 1)));
  const union = (l) => T(M.Manifold.union(l));
  /** A piece of a ring between radii r0, r1 and angles a0..a1 (radians), from z0 to z1. */
  const sector = (r0, r1, a0, a1, z0, z1) => {
    const n = Math.max(2, Math.ceil((a1 - a0) / (2 * Math.PI) * res));
    const p = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([r1 * Math.cos(a), r1 * Math.sin(a)]); }
    for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; p.push([r0 * Math.cos(a), r0 * Math.sin(a)]); }
    return T(T(T(new M.CrossSection([p], 'Positive')).extrude(z1 - z0)).translate([0, 0, z0]));
  };
  const root = R - Math.min(0.3, w / 2);   // what stands on the neck reaches a little into the wall, so the two are one solid
  const lugAt = (i) => 2 * Math.PI * i / d.lugs;
  let boxM = box;
  const outline = T(M.CrossSection.circle(d.Ro, res));
  let cap = T(T(gripOutline(M, T, outline, f, d.keep).extrude(d.zone + d.T)).translate([0, 0, d.skirtBottom]));
  if (f.style === 'screwcap') {
    const lp = d.zone - MOUTH, z0 = H - lp - d.pitch, h = lp + 2 * d.pitch;   // both threads start at z0: the same phase
    const bolt = (minor) => T(T(boltSolid(M, T, screwCorners(d.pitch, d.depth, minor), h, { segments: res })).translate([0, 0, z0]));
    const top = R + d.depth + 0.05, ch = top - R, a = H - lp;
    const band = T(union([cyl(R, top, a, a + ch), cyl(top, top, a + ch, H - ch), cyl(top, R, H - ch, H)]).subtract(cyl(root, root, a - 1, H + 1)));
    boxM = union([boxM, T(bolt(R).intersect(band))]);
    const socket = T(bolt(R + c).intersect(cyl(R + c + d.depth + 1, R + c + d.depth + 1, d.skirtBottom - 0.02, H)));
    const mouth = cyl(R + c + d.depth + 0.02, R + c, d.skirtBottom - 0.02, d.skirtBottom + d.depth);
    cap = T(cap.subtract(union([socket, mouth])));
  } else {
    const h = d.lugH, top = H - h, da = d.alpha + c / R;
    const lugs = [], cuts = [cyl(R + c, R + c, d.skirtBottom - 1, H)];
    for (let i = 0; i < d.lugs; i++) {
      const a = lugAt(i), entry = a - Math.PI / 2;
      lugs.push(sector(root, R + d.lugD, a - d.alpha, a + d.alpha, top - h, top));
      cuts.push(sector(R, R + d.lugD + c, entry - da, entry + da, d.skirtBottom - 1, top + c));   // the way in
      cuts.push(sector(R, R + d.lugD + c, entry - da, a + da, top - h - c, top + c));   // the quarter turn
    }
    boxM = union([boxM, ...lugs]);
    cap = T(cap.subtract(union(cuts)));
  }
  if (d.tether) {
    const q = d.tether;
    // the bead under the ring, both faces 45°
    boxM = union([boxM, T(union([cyl(R, R + BEAD, q.beadTop - 2 * BEAD - 0.4, q.beadTop - BEAD - 0.4), cyl(R + BEAD, R + BEAD, q.beadTop - BEAD - 0.4, q.beadTop - BEAD),
      cyl(R + BEAD, R, q.beadTop - BEAD, q.beadTop)]).subtract(cyl(root, root, q.beadTop - 2 * BEAD - 1, q.beadTop + 1)))]);
  }
  // turned over to print: plate on z = 0
  let lid = T(T(cap.rotate([180, 0, 0])).translate([0, 0, H + d.T]));
  if (d.tether) {
    const q = d.tether, xr = d.Ro + q.len + q.ro, x0 = d.keep + 0.2;
    const strip = T(T(M.Manifold.cube([xr - (q.ri + q.ro) / 2 - x0, q.w, q.t])).translate([x0, -q.w / 2, 0]));
    const ring = T(tube(q.ri, q.ro, 0, q.t).translate([xr, 0, 0]));
    lid = union([lid, strip, ring]);
  }
  return { box: boxM, lid, past: d.out };
}
