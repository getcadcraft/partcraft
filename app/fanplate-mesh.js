/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fanplate-mesh.js — 0.15 MW.646: the mesh kernel's fan mount, fan blank and monitor plate (the data and the rules are in fanplate.js).
 * fanplateSolid(f, lib) → { m, info, warn } in the hardware feature's own frame (z up from the plane); hardware-mesh.js places it.
 * A fan mount's solid is the CUTTER (the screw holes and the open parts of the opening), pushed as deep as the wall under the face unless a depth
 * is typed. The wall is measured in the part before the cut: rays from just under the face round each screw hole and round the opening's rim. A ray
 * that does not start inside the part means the mount falls off the face, and the feature is refused.
 */
import * as V from './vec.js';
import { cellOutlines } from './cellgrid-mesh.js';
import { fanSizes, fanHoles, fanblankGeometry, plateHole, plateHoles } from './fanplate.js';
import { t } from './i18n.js';

/** The wall under the face for a mount of sizes `s` → { depth, even } or null when a sample point is not over the part. */
function wallUnder(f, s, { ctx, frame, castWall }) {
  const gm = ctx.body.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np, I = gm.triVerts;
  const a = (f.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), P = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const w = [gm.vertProperties[i * np] - frame.o[0], gm.vertProperties[i * np + 1] - frame.o[1], gm.vertProperties[i * np + 2] - frame.o[2]];
    const u = V.dot(w, frame.x) - f.at[0], v = V.dot(w, frame.y) - f.at[1];
    P[i * 3] = u * ca + v * sa; P[i * 3 + 1] = v * ca - u * sa; P[i * 3 + 2] = -V.dot(w, frame.n);
  }
  const all = []; for (let i = 0; i < I.length; i += 3) all.push(i);
  const pts = [];
  const ringOf = (cx, cy, r, n) => { for (let i = 0; i < n; i++) { const q = 2 * Math.PI * (i + 0.5) / n + 0.0011; pts.push([cx + r * Math.cos(q), cy + r * Math.sin(q)]); } };
  for (const [x, y] of fanHoles(s.spacing)) ringOf(x, y, s.hole / 2 + 0.2, 8);
  ringOf(0, 0, s.open / 2 + 0.2, 24);
  const d = [];
  for (const [x, y] of pts) {
    const w = castWall(P, I, -1, all, [x, y, 1e-3], [0, 0, 1]);
    if (!(w > 0)) return null;
    d.push(w + 1e-3);
  }
  const sorted = [...d].sort((p, q) => p - q), depth = sorted[Math.floor(sorted.length / 2)];
  return { depth, even: d.every((v) => Math.abs(v - depth) < 0.05) };
}

export function fanplateSolid(f, lib) {
  const { M, T, res, E, poly, up, circle, union, ctx, fail } = lib;
  const disc = (r, x = 0, y = 0) => poly([circle(r).map(([a, b]) => [a + x, b + y])]);
  const rect = (x0, y0, x1, y1) => poly([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
  const rounded = (l, w, r) => {
    if (!(r > 0)) return rect(-l / 2, -w / 2, l / 2, w / 2);
    const n = Math.max(4, Math.round(res / 4)), pts = [];
    [[l / 2 - r, -w / 2 + r, -0.5], [l / 2 - r, w / 2 - r, 0], [-l / 2 + r, w / 2 - r, 0.5], [-l / 2 + r, -w / 2 + r, 1]].forEach(([cx, cy, a0]) => {
      for (let i = 0; i <= n; i++) { const a = Math.PI * (a0 + 0.5 * i / n), p = [cx + r * Math.cos(a), cy + r * Math.sin(a)], q = pts[pts.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) pts.push(p); }
    });
    return poly([pts]);
  };
  const join = (list) => (list.length === 1 ? list[0] : T(M.CrossSection.union(list)));
  /** A straight bar of width w through the middle at `deg`, long enough to cross radius R. */
  const bar = (w, R, deg) => T(rect(-R - w, -w / 2, R + w, w / 2).rotate(deg));

  if (f.kind === 'monitorplate') {
    const holes = join(plateHoles(f).map(([x, y]) => disc(plateHole(f) / 2, x, y)));
    return { m: up(T(rounded(f.length, f.width, f.radius).subtract(holes)), f.thick), info: null };
  }
  if (f.kind === 'fanblank') {
    const g = fanblankGeometry(f);
    const holes = join(fanHoles(g.spacing).map(([x, y]) => disc(g.hole / 2, x, y)));
    const block = up(T(rounded(g.size, g.size, g.corner).subtract(holes)), f.height);
    const ring = T(disc(g.open / 2).subtract(disc(g.hub / 2)));
    return { m: T(block.subtract(up(ring, g.recess + E, f.height - g.recess))), info: null };
  }

  // the fan mount's cutter
  const s = fanSizes(f), R = s.open / 2;
  if (!ctx.body || ctx.body.isEmpty?.()) fail(t('hardware.err.fan_room', { size: s.size }));
  const wall = wallUnder(f, s, lib);
  if (!wall) fail(t('hardware.err.fan_room', { size: s.size }));
  let air = disc(R);
  if (f.grille === 'rings') {
    // open rings from the rim inwards, a bar between each, held by a cross of the same width
    const rings = [];
    for (let outer = R; outer > 1e-6; outer -= f.air + f.rib) {
      const inner = outer - f.air;
      rings.push(inner > 1e-6 ? T(disc(outer).subtract(disc(inner))) : disc(outer));
    }
    air = T(join(rings).subtract(join([bar(f.rib, R, 0), bar(f.rib, R, 90)])));
  } else if (f.grille === 'bars') {
    const pitch = f.air + f.rib, slats = [];
    const n = Math.ceil(R / pitch) + 1;
    for (let i = -n; i <= n; i++) slats.push(rect(-R - 1, i * pitch - f.rib / 2, R + 1, i * pitch + f.rib / 2));
    air = T(air.subtract(join(slats)));
  } else if (f.grille === 'hex') {
    const loop = circle(R);
    const grid = cellOutlines(M, [loop], { shape: 'hexagon', size: f.cell, wall: f.rib, margin: 0, angle: 0, at: [0, 0], edge: 'clip', layout: 'staggered' },
      { T, res, fail: (key) => fail(t(key === 'cellgrid.err.too_many' ? 'hardware.err.fan_cells_many' : 'hardware.err.fan_cells_none')) });
    air = poly(grid.cells.flatMap((c) => c.loops));
  }
  if (f.guard > 0) air = T(air.subtract(join(Array.from({ length: f.guard }, (_, i) => bar(f.rib, R, 180 * i / f.guard)))));
  if (air.isEmpty()) fail(t('hardware.err.fan_cells_none'));
  const cs = join([air, ...fanHoles(s.spacing).map(([x, y]) => disc(s.hole / 2, x, y))]);
  const depth = f.depth > 0 ? f.depth : wall.depth;
  const m = up(cs, depth + 0.02, -0.01);
  return {
    m, info: { fan: { depth, measured: !(f.depth > 0), spacing: s.spacing, hole: s.hole, open: s.open } },
    warn: f.depth > 0 || wall.even ? null : t('hardware.warn.fan_wall', { depth: String(+depth.toFixed(3)) }),
  };
}
