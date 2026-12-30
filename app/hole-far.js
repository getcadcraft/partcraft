/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hole-far.js — a counterbore or countersink on the far side of a through hole (0.14 MW.189, DOM-free): the fields, their
 * reader, and where a hole's axis leaves the material.
 *
 *   hole + far 'cbore' | 'csink' (absent = none), farD, farDepth (counterbore), farAngle 90|82 (countersink)
 *
 * The far side is cut only where the hole goes through (Through all, or a depth that leaves the part). A tapped hole, and a
 * blind one, ignore the stored values.
 */

export const FAR_KINDS = ['none', 'cbore', 'csink'];
export const farApplies = (f) => (f.far === 'cbore' || f.far === 'csink') && f.kind !== 'tapped';
export const usesFarSide = (part) => part.features.some((f) => f.type === 'hole' && (f.far === 'cbore' || f.far === 'csink'));
/** How deep a countersink of diameter D with the angle `angle` goes into a hole of diameter d. */
export const sinkDepth = (D, d, angle) => (D - d) / 2 / Math.tan(angle * Math.PI / 360);

/** Written only when a far side is set, so an older part reads back byte for byte. */
export function readFar(f, g, need) {
  const opt = (v) => v !== undefined && v !== null;
  const len = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 1e-6 && v <= 1e6;
  need(!opt(f.far) || FAR_KINDS.includes(f.far), 'model.file.bad.the_far_side');
  need((!opt(f.farD) || len(f.farD)) && (!opt(f.farDepth) || len(f.farDepth)) && (!opt(f.farAngle) || f.farAngle === 90 || f.farAngle === 82), 'model.file.bad.the_far_side');
  if (f.far === 'cbore') Object.assign(g, { far: 'cbore', farD: f.farD ?? 11, farDepth: f.farDepth ?? 4 });
  else if (f.far === 'csink') Object.assign(g, { far: 'csink', farD: f.farD ?? 12, farAngle: f.farAngle ?? 90 });
}

/** The panel's Far side choice: sizes start from the near side's where they fit the hole. */
export function setFar(f, kind) {
  const wide = (...v) => v.find((x) => x > f.d) ?? +(f.d * 2).toFixed(3);
  if (kind === 'cbore') {
    f.farD = wide(f.farD, f.cboreD);
    f.farDepth ??= f.cboreDepth > 0 ? f.cboreDepth : +f.d.toFixed(3);
    delete f.farAngle;
  } else if (kind === 'csink') {
    f.farD = wide(f.farD, f.csinkD);
    f.farAngle ??= f.csinkAngle ?? 90;
    delete f.farDepth;
  } else { delete f.far; delete f.farD; delete f.farDepth; delete f.farAngle; return f; }
  f.far = kind;
  return f;
}

const RING = 128;   // rays round a circle: for a flat sloped face the extreme is met to within 0.03 % of the radius times the slope

/** The crossings of lines along `din` with the mesh, within R of `o`: (u, v) → [[distance along din, whether the line leaves the material there]]. ex, ey, din right handed. */
export function rayHits(mesh, o, ex, ey, din, R) {
  const { vertProperties: vp, numProp: np, triVerts: tv } = mesh;
  const nv = vp.length / np, uvw = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const x = vp[i * np] - o[0], y = vp[i * np + 1] - o[1], z = vp[i * np + 2] - o[2];
    uvw[i * 3] = x * ex[0] + y * ex[1] + z * ex[2];
    uvw[i * 3 + 1] = x * ey[0] + y * ey[1] + z * ey[2];
    uvw[i * 3 + 2] = x * din[0] + y * din[1] + z * din[2];
  }
  const tris = [];
  for (let i = 0; i < tv.length; i += 3) {
    const a = tv[i] * 3, b = tv[i + 1] * 3, c = tv[i + 2] * 3;
    if (Math.min(uvw[a], uvw[b], uvw[c]) > R || Math.max(uvw[a], uvw[b], uvw[c]) < -R) continue;
    if (Math.min(uvw[a + 1], uvw[b + 1], uvw[c + 1]) > R || Math.max(uvw[a + 1], uvw[b + 1], uvw[c + 1]) < -R) continue;
    // twice the signed area seen along din: > 0 = the face looks along din (the line leaves there), 0 = edge on
    const area = (uvw[b] - uvw[a]) * (uvw[c + 1] - uvw[a + 1]) - (uvw[c] - uvw[a]) * (uvw[b + 1] - uvw[a + 1]);
    if (Math.abs(area) > 1e-12) tris.push([a, b, c, area]);
  }
  return (u, v) => {
    const out = [], eps = -1e-7;
    for (const [a, b, c, area] of tris) {
      const wa = ((uvw[b] - u) * (uvw[c + 1] - v) - (uvw[c] - u) * (uvw[b + 1] - v)) / area;
      const wb = ((uvw[c] - u) * (uvw[a + 1] - v) - (uvw[a] - u) * (uvw[c + 1] - v)) / area;
      const wc = 1 - wa - wb;
      if (wa < eps || wb < eps || wc < eps) continue;
      out.push([wa * uvw[a + 2] + wb * uvw[b + 2] + wc * uvw[c + 2], area > 0]);
    }
    return out;
  };
}

/**
 * Where the line through `o` along the unit vector `din` leaves the mesh, looked at over the far feature's whole circle.
 * mesh = { vertProperties, numProp, triVerts } (outward wound); ex, ey, din a right-handed unit frame; radii = the circles
 * to look round besides the axis (the hole's and the far feature's); box = the largest distance the body's box allows.
 * → null when nothing is left to leave, else { axis (last exit on the axis, or null), ref (the exit deepest in the part),
 *   hi (the outermost exit), entry (where the wall that holds `ref` begins on the axis) }, all measured along din from o.
 */
export function farExit(mesh, o, ex, ey, din, radii, box = null) {
  const hits = rayHits(mesh, o, ex, ey, din, Math.max(...radii));
  // mesh points come as 32-bit numbers: a face lying on the body's box takes the box's own 64-bit distance
  const snap = (w) => (box !== null && Math.abs(w - box) <= 4e-7 * Math.max(1, Math.abs(box), Math.hypot(...o)) ? box : w);
  const onAxis = hits(0, 0);
  const exits = onAxis.filter(([w, out]) => out && w > 1e-6).map(([w]) => w);
  const axis = exits.length ? Math.max(...exits) : null;
  let ref = axis ?? Infinity, hi = axis ?? -Infinity;
  for (const r of radii) {
    for (let k = 0; k < RING; k++) {
      const a = 2 * Math.PI * k / RING;
      const list = hits(r * Math.cos(a), r * Math.sin(a)).filter(([w, out]) => out && w > 1e-6).map(([w]) => w);
      if (!list.length) continue;   // the circle runs off the part here
      // the exit of the same wall: the one nearest the axis' (the outermost when the axis meets nothing, an earlier hole)
      const w = axis === null ? Math.max(...list) : list.reduce((p, q) => (Math.abs(q - axis) < Math.abs(p - axis) ? q : p));
      ref = Math.min(ref, w); hi = Math.max(hi, w);
    }
  }
  if (!Number.isFinite(ref)) return null;
  const entries = onAxis.filter(([w, out]) => !out && w < ref - 1e-6).map(([w]) => w);
  return { axis: axis === null ? null : snap(axis), ref: snap(ref), hi: snap(hi), entry: entries.length ? Math.max(0, ...entries) : 0 };
}
