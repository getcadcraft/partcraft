// SPDX-License-Identifier: Apache-2.0
/**
 * edge-profile.js — the cross-section of a router bit's cut (0.14 MW.335, lane 1: outlines only).
 *
 * Frame of an outline: the edge sits at the origin; x runs INTO the part from the side face (the guide line is x = 0),
 * y runs DOWN from the top face (the top of the cutter is y = 0). The outline is the closed region the bit REMOVES, so a
 * sweep of it along an edge, subtracted, leaves the profile. Plain geometry from the sizes, no tables, own design.
 *
 *   outlineOf(kind, sizes, seg = 16) → [[x, y], …]   a closed polygon (the first point is not repeated)
 *   areaOf(outline) → number                          the shoelace area
 *   BIT_KINDS                                          kind → the size names it takes
 *
 * Built: roundover {r}, cove {r}, ogee {r1, r2}, rabbet {w, d}, chamfer {w, h}. Not built: bead, Roman ogee, V-groove,
 * an outline from a sketch (lane 2), and the sweep along edges with miters (lane 1, not yet).
 */
export const BIT_KINDS = { roundover: ['r'], cove: ['r'], ogee: ['r1', 'r2'], rabbet: ['w', 'd'], chamfer: ['w', 'h'] };

const pos = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1e5;

/** Throws an Error with a plain message naming the bad size. */
export function checkBit(kind, sizes) {
  const names = BIT_KINDS[kind];
  if (!names) throw new Error(`Unknown bit kind "${kind}".`);   // i18n-ignore: lane 2 moves this to the language file
  for (const n of names) if (!pos(sizes?.[n])) throw new Error(`The bit size "${n}" must be a number above 0.`);   // i18n-ignore: as above
}

/** Points of a circular arc about (cx, cy), from angle a0 to a1 (rad), `seg` steps, both ends included. */
function arc(cx, cy, r, a0, a1, seg) {
  const out = [];
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}

export function outlineOf(kind, sizes, seg = 16) {
  checkBit(kind, sizes);
  const s = Math.max(2, Math.floor(seg));
  switch (kind) {
    case 'roundover': { const r = sizes.r; return [[0, 0], [r, 0], ...arc(r, r, r, -Math.PI / 2, -Math.PI, s).slice(0, -1), [0, r]]; }
    case 'cove': { const r = sizes.r; return [[0, 0], ...arc(0, 0, r, 0, Math.PI / 2, s).slice(0)]; }
    case 'ogee': {
      const { r1, r2 } = sizes, W = r1 + r2;
      // from the top face at x = W, a curve that begins level, turns down on radius r1, then back to level on r2, ending on the side face at depth W
      const a1 = arc(W, r1, r1, -Math.PI / 2, -Math.PI, s);
      const a2 = arc(W - r1 - r2, r1, r2, 0, Math.PI / 2, s).slice(1);
      return [[0, 0], ...a1, ...a2.slice(0, -1)].concat([[0, W]]);
    }
    case 'rabbet': return [[0, 0], [sizes.w, 0], [sizes.w, sizes.d], [0, sizes.d]];
    case 'chamfer': return [[0, 0], [sizes.w, 0], [0, sizes.h]];
  }
  return [];
}

export function areaOf(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
