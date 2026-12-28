/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-pick.js — MW.1759: what a click means while the section plane is picked "Through picks": a corner, a straight
 * edge, a reference point or a reference axis, on the part or on an assembly's placed parts. Read on the screen from the
 * builds' own edge records (an assembly's edges are not ray-cast, so one way serves both). A corner or an edge that lies
 * behind a face of the model is not taken.
 *
 *   createSectionPick({ view, targets() → [{ id, name, build, matrix }], refs() → Map(id → { kind, p | o, d }), refName(id), label(x) })
 *     → pick(x, y, wanted { point, line }) → { kind: 'point', p, label, key } | { kind: 'line', o, d, a?, b?, label, key } | null
 * Coordinates are world (mm).
 */
import * as ME from './measure.js';
import { t } from './i18n.js';

const CORNER_PX = 10, EDGE_PX = 7;

export function createSectionPick(ctx) {
  const { view } = ctx;
  const corners = new WeakMap();
  const cornersOf = (build) => {
    let c = corners.get(build);
    if (!c) { c = ME.snapCandidates(build).filter((s) => s.kind === 'vertex').map((s) => s.p); corners.set(build, c); }
    return c;
  };
  const world = (M, p) => (M ? [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k]) : [...p]);
  const screen = () => {
    const r = view.canvas.getBoundingClientRect(), v = view.camera.position.clone();
    return (p) => {
      v.set(p[0], p[1], p[2]).project(view.camera);
      if (v.z < -1 || v.z > 1) return null;
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    };
  };
  /** Is the world point p (seen at screen s) free of the model's faces in front of it? */
  function seen(p, s) {
    const filter = view.selFilter;
    view.selFilter = null;   // the selection filter narrows what a click selects, not what hides a corner
    let hits;
    try { hits = view.pickHits(s[0], s[1], { planes: false, edges: false }); } finally { view.selFilter = filter; }
    const face = hits.find((h) => h.hit.kind === 'face');
    if (!face) return true;
    const ray = view.ray(s[0], s[1]);
    const along = (p[0] - ray.ray.origin.x) * ray.ray.direction.x + (p[1] - ray.ray.origin.y) * ray.ray.direction.y + (p[2] - ray.ray.origin.z) * ray.ray.direction.z;
    return face.d > along - Math.max(view.size || 1, 1) * 2e-3;
  }
  const fmt = (p) => p.map((v) => String(+(Math.abs(v) < 1e-9 ? 0 : v).toFixed(2))).join(', ');
  const key = (p) => p.map((v) => v.toFixed(4)).join(',');
  const point = (p, label) => ({ kind: 'point', p, label, key: 'p' + key(p) });
  const line = (o, d, label, a, b) => ({ kind: 'line', o, d, a, b, label, key: a ? 'l' + [key(a), key(b)].sort().join(';') : 'x' + key(o) + ';' + key(d) });

  /** The reference point or axis under the pointer (they are drawn over the model, so they are taken first). */
  function reference(x, y, wanted) {
    const id = view.refAt?.(x, y);
    const g = id ? ctx.refs()?.get(id) : null;
    if (g?.kind === 'point' && wanted.point) return point([...g.p], t('section.picks.ref_point', { name: ctx.refName(id) }));
    if (g?.kind === 'axis' && wanted.line) return line([...g.o], [...g.d], t('section.picks.ref_axis', { name: ctx.refName(id) }));
    return null;
  }
  function nearestCorner(list, pr, x, y) {
    const near = [];
    for (const tg of list) for (const p of cornersOf(tg.build)) {
      const w = world(tg.matrix, p), s = pr(w);
      if (!s) continue;
      const d = Math.hypot(s[0] - x, s[1] - y);
      if (d <= CORNER_PX) near.push({ d, w, s, tg });
    }
    near.sort((a, b) => a.d - b.d);
    const c = near.find((q) => seen(q.w, q.s));
    return c ? point(c.w, t(c.tg.id ? 'section.picks.corner_of' : 'section.picks.corner', { at: fmt(c.w), part: c.tg.name })) : null;
  }
  function nearestLine(list, pr, x, y) {
    const near = [];
    for (const tg of list) for (const e of tg.build.edges || []) {
      if (e.type !== 'line') continue;
      const a = world(tg.matrix, e.a), b = world(tg.matrix, e.b), sa = pr(a), sb = pr(b);
      if (!sa || !sb) continue;
      const dx = sb[0] - sa[0], dy = sb[1] - sa[1], l2 = dx * dx + dy * dy;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - sa[0]) * dx + (y - sa[1]) * dy) / l2)) : 0;
      const d = Math.hypot(sa[0] + u * dx - x, sa[1] + u * dy - y);
      // the place on the edge used to ask what hides it is kept off its very ends, where a ray can slip past the faces
      const v = Math.max(0.02, Math.min(0.98, u));
      if (d <= EDGE_PX && Math.hypot(...[0, 1, 2].map((k) => b[k] - a[k])) > 1e-9) near.push({ d, a, b, w: a.map((q, k) => q + (b[k] - q) * v), tg });
    }
    near.sort((p, q) => p.d - q.d);
    const c = near.find((q) => seen(q.w, pr(q.w) || [x, y]));
    if (!c) return null;
    const length = String(+Math.hypot(...[0, 1, 2].map((k) => c.b[k] - c.a[k])).toFixed(2));
    return line(c.a, [0, 1, 2].map((k) => c.b[k] - c.a[k]), t(c.tg.id ? 'section.picks.edge_of' : 'section.picks.edge', { len: length, part: c.tg.name }), c.a, c.b);
  }

  return function pick(x, y, wanted) {
    const ref = reference(x, y, wanted);
    if (ref) return ref;
    const list = ctx.targets().filter((tg) => tg.build?.mesh), pr = screen();
    return (wanted.point ? nearestCorner(list, pr, x, y) : null) || (wanted.line ? nearestLine(list, pr, x, y) : null);
  };
}
