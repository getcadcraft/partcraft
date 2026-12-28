/* SPDX-License-Identifier: Apache-2.0 */
/**
 * emboss-turned-mesh.js — MW.1510: the Emboss tool for a turned wall with a curved outline (a spline turned round an axis), with Cut off at the
 * face edges. The pattern is laid from the same picked point as on any free-form face; round the axis it keeps its length at that point's radius,
 * up the wall it keeps its length along the curve (emboss-outline.js turnedMap). It is cut to the face's real outline, holes included.
 */
import * as V from './vec.js';
import { turn } from './emboss-round.js';
import { upFlip } from './emboss.js';
import { faceSurface, nearestSpot, lineSpot } from './emboss-free.js';
import { carried } from './emboss-free-mesh.js';
import { meridian, turnedMap, outlineRegion, cutToOutline } from './emboss-outline.js';
import { t } from './i18n.js';

const TAU = 2 * Math.PI;

export function turnedTool(env) {
  const { f, fc, ref, i, frame, fail, raised, I, vert, tris, M, T, loops, ox, oy, area, res } = env;
  const m = meridian(fc.free.pts);
  if (!m) fail(t('emboss.err.face_type', { face: ref.name }));
  const ids = new Map(), verts = [];
  const local = tris.map((ti) => [0, 1, 2].map((k) => {
    const g = I[ti * 3 + k];
    let l = ids.get(g);
    if (l === undefined) { l = verts.length; ids.set(g, l); verts.push(vert(ti, k)); }
    return l;
  }));
  const S = faceSurface(verts, local);
  if (!S.T.length) fail(t('emboss.err.face_gone', { face: ref.name }));
  let spot = null;
  if (Array.isArray(f.spot)) { const q = nearestSpot(S, f.spot); if (q.dist <= 0.05 * S.size + f.depth) spot = q; }
  const picked = !!spot;
  if (!spot) spot = lineSpot(S, V.toWorld(frame, ox, oy), frame.n);
  const axis = fc.free.axis, d = V.norm(axis.d);
  const probe = turnedMap(axis, m, 1, 0, 0, 1), here = probe.rh(spot.p), s0 = m.sOf(here.r, here.h) + (f.shift || 0), rRef = m.at(s0).r;
  if (!(rRef > 1e-3)) fail(t('emboss.err.face_type', { face: ref.name }));
  let out = 0;   // which side the material is on
  for (const ti of tris) {
    const q = [0, 1, 2].map((k) => vert(ti, k)), c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), nr = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
    const x = probe.rh(c), k = m.at(m.sOf(x.r, x.h)), v = V.sub(c, axis.o), rad = V.sub(v, V.mul(d, V.dot(v, d))), l = V.len(rad) || 1;
    out += V.dot(nr, V.add(V.mul(rad, k.nr / l), V.mul(d, k.nh)));
  }
  const sigma = out > 0 ? 1 : -1;
  const map = turnedMap(axis, m, sigma, here.th, s0, rRef);
  const fl = upFlip(d) ? -1 : 1;
  let lp = loops.map((l) => l.map(([x, y]) => { const p = turn(x - ox, y - oy, f.angle || 0); return [fl * p[0], fl * p[1]]; }));
  const boxOf = () => { let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity; for (const l of lp) for (const [x, y] of l) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); } return [a, b, c, e]; };
  let [ua, ub, va, vb] = boxOf();
  if (!((ub - ua) / rRef < TAU - 1e-9)) fail(t('emboss.err.too_wide', { face: ref.name, width: String(+(ub - ua).toFixed(3)), circ: String(+(TAU * rRef).toFixed(3)) }));
  const region = outlineRegion({ loops: env.outline(), param: map.param, aScale: rRef, toXY: (a, s) => [a * rRef, s], box: { a0: ua / rRef, a1: ub / rRef, s0: va, s1: vb } });
  if (!region) fail(t('emboss.err.outline', { face: ref.name }));
  const exact = cutToOutline(M, T, lp, region), got = exact.area();
  if (!(got > 1e-9 * Math.max(1, area))) fail(t('emboss.err.trim_off', { face: ref.name }));
  let kept = null, keptArea = area, shown = [ub - ua, vb - va];
  if (got < area * (1 - 1e-9)) {
    const b = exact.bounds();
    lp = cutToOutline(M, T, lp, region, raised ? -0.02 : 0.01).toPolygons();
    if (!lp.length) fail(t('emboss.err.trim_off', { face: ref.name }));
    kept = got / area; keptArea = got; shown = [b.max[0] - b.min[0], b.max[1] - b.min[1]];
    [ua, ub, va, vb] = boxOf();
  }
  const rMax = Math.max(...m.pts.map((p) => p[0]));
  const sag = rMax * (1 - Math.cos(Math.PI / res)), eps = Math.min(0.5 * f.depth, 2 * sag + 0.05 + 0.02 * f.depth);
  const zlo = raised ? -eps : -f.depth, zhi = raised ? f.depth : eps;
  const chord = Math.max(0.02, Math.min(2 * rMax * Math.sin(Math.PI / res), 1.2));
  let m0 = T(T(new M.CrossSection(lp, 'EvenOdd')).extrude(zhi - zlo));
  m0 = T(T(m0.translate([0, 0, zlo])).refineToLength(chord));
  const c = carried(env, m0, map.at, zlo, zhi);
  return { m: c.m, oid: c.oid, faceHint: c.surfs.length, op: raised ? 'add' : 'cut', surfs: c.surfs,
    info: { face: ref.name, method: 'wrap', type: 'turned', inside: sigma < 0, area: keptArea, width: shown[0], height: shown[1], turn: (ub - ua) / rRef * 180 / Math.PI,
      expected: null, picked, at: spot.p.map((x) => +x.toFixed(6)), facets: c.m.numTri(), ...(kept === null ? {} : { kept }) } };
}
