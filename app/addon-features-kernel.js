/* SPDX-License-Identifier: Apache-2.0 */
/**
 * addon-features-kernel.js — an add-on's history feature on the mesh kernel (0.12 ORS4.18; DOM-free). It reads only the plain
 * solids kept in the feature (f.out, checked by addon-features.js cleanOut): no add-on code runs here, so this is the same in the
 * page, in mesh-kernel-worker.js and in a PartCraft without the add-on. Coordinates are in the feature's sketch frame (u, v in the
 * plane, w along its normal) or, without a sketch, in the world (mm, Y up). Mesh result: curved faces are facets.
 * Faces of boxes, cylinders and prisms are named `<feature>.addon:<tool>-<face>`; their flat caps are offered as sketch planes.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { t } from './i18n.js';
import * as TR from './topo-refs.js';   // 0.13 MW.13
import { failWords } from './script-feature.js';   // 0.14 MW.434

const NAMED_EDGES = 400;   // a prism with more straight pieces than this keeps only its two caps named

const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] };
const area2 = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; s += p[0] * q[1] - q[0] * p[1]; } return s; };

/** → { tools: [{ m, op, surfs }] }. `h` = { fail, sketchOf } from kernel.js. */
export function addonFeatureTools(f, ctx, h) {
  const { fail } = h;
  // 0.14 MW.434: a script step keeps its last good shape when a run failed (the page marks the step); with no shape it says why
  if (f.fail && !(f.script && f.out)) fail(typeof f.fail === 'object' ? failWords(f.fail) : t('addonfeat.build_failed', { addon: f.addonName, error: f.fail }));
  if (!f.out) fail(t('addonfeat.no_shape', { addon: f.addonName, id: f.addon }));
  // 0.13 MW.13 (API 1.5): references the feature keeps (face, edge, vertex inputs), read against the body as it stands BEFORE this feature.
  // The page compares this with what it built from and builds again when it differs (addon-features.js refsMoved); the reading is on the result.
  const refInputs = Object.entries(f.inputs || {}).filter(([, v]) => Array.isArray(v) && v.length);
  if (refInputs.length) {
    const tbl = TR.tables(ctx.namesNow ? ctx.namesNow() : null), seen = {}, at = ctx.part.features.indexOf(f);
    for (const [k, v] of refInputs) seen[k] = TR.resolveList(TR.kindOfRef(v[0]), v, tbl, ctx.part, at);
    const r = ctx.results.get(f.id);
    if (r) r.addonRefs = seen;
  }
  const fr = typeof f.sketch === 'string' ? h.sketchOf(ctx, f.sketch).frame : WORLD;
  const at = (u, v, w) => V.add(V.add(V.add(fr.o, V.mul(fr.x, u)), V.mul(fr.y, v)), V.mul(fr.n, w));
  const dir = (u, v, w) => V.add(V.add(V.mul(fr.x, u), V.mul(fr.y, v)), V.mul(fr.n, w));
  const place = (m) => ctx.T(m.transform(V.basisMatrix(fr.x, fr.y, fr.n, fr.o)));
  const cands = [];
  const cap = (n, p) => cands.push({ ref: { face: 'flat', entity: String(cands.length) }, frame: V.frameFor(n, p) });
  const tools = f.out.tools.map((tl, k) => {
    const s = tl.solid, out = tl.op === 'cut' ? -1 : 1;   // a cut's faces point back into the tool
    const name = (x) => `${f.id}.addon:${k}-${x}`;   // i18n-ignore: a face name (identifier)
    const surfs = [];
    const flat = (nm, n, p, offer) => { surfs.push(MF.plane(nm, n, p)); if (offer) cap(V.mul(V.norm(n), out), p); };
    let m;
    try {
      if (s.type === 'box') {
        const d = [0, 1, 2].map((i) => s.max[i] - s.min[i]);
        m = place(ctx.T(ctx.T(ctx.M.Manifold.cube(d)).translate(s.min)));
        flat(name('xmin'), dir(-1, 0, 0), at(...s.min), true); flat(name('xmax'), dir(1, 0, 0), at(...s.max), true);
        flat(name('ymin'), dir(0, -1, 0), at(...s.min), true); flat(name('ymax'), dir(0, 1, 0), at(...s.max), true);
        flat(name('start'), dir(0, 0, -1), at(...s.min), true); flat(name('end'), dir(0, 0, 1), at(...s.max), true);
      } else if (s.type === 'cylinder') {
        const a = V.norm(s.axis);
        const x = V.norm(V.cross(Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], a)), y = V.cross(a, x);
        const segs = Math.max(8, ctx.part.resolution || 64);
        const local = ctx.T(ctx.T(ctx.M.Manifold.cylinder(s.h, s.r, s.r, segs)).transform(V.basisMatrix(x, y, a, s.at)));
        m = place(local);
        const base = at(...s.at), up = dir(...a), top = V.add(base, V.mul(up, s.h));
        surfs.push(MF.cylinder(name('wall'), base, up, s.r));
        flat(name('start'), V.mul(up, -1), base, true); flat(name('end'), up, top, true);
      } else if (s.type === 'prism') {
        const cs = ctx.T(new ctx.M.CrossSection(s.loops, 'EvenOdd'));
        if (cs.isEmpty() || cs.area() < 1e-12) fail(t('model.kernel.profile_no_area'));
        m = place(ctx.T(ctx.T(cs.extrude(s.to - s.from)).translate([0, 0, s.from])));
        const p0 = s.loops[0][0];
        flat(name('start'), dir(0, 0, -1), at(p0[0], p0[1], s.from), true); flat(name('end'), dir(0, 0, 1), at(p0[0], p0[1], s.to), true);
        if (s.loops.reduce((q, l) => q + l.length, 0) <= NAMED_EDGES) {
          let e = 0;
          for (const l of s.loops) {
            const ccw = area2(l) > 0 ? 1 : -1;
            for (let i = 0; i < l.length; i++) {
              const p = l[i], q = l[(i + 1) % l.length], du = q[0] - p[0], dv = q[1] - p[1];
              if (Math.hypot(du, dv) > 1e-9) flat(name('side-' + e), dir(dv * ccw, -du * ccw, 0), at(p[0], p[1], s.from), false);
              e++;
            }
          }
        }
      } else {
        const P = s.positions, vp = new Float32Array(P.length);
        for (let i = 0; i < P.length; i += 3) { const q = at(P[i], P[i + 1], P[i + 2]); vp[i] = q[0]; vp[i + 1] = q[1]; vp[i + 2] = q[2]; }
        const mesh = new ctx.M.Mesh({ numProp: 3, vertProperties: vp, triVerts: Uint32Array.from(s.indices) });
        mesh.merge();
        m = ctx.T(new ctx.M.Manifold(mesh));
      }
    } catch (e) {
      if (e && e.constructor && e.constructor.name === 'FeatureError') throw e;
      fail(t(s.type === 'mesh' ? 'addonfeat.not_solid' : 'model.kernel.build_failed', { addon: f.addonName, error: e && e.message ? e.message : String(e) }));
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('addonfeat.not_solid', { addon: f.addonName }));
    return { m, op: tl.op, surfs: surfs.length ? surfs : undefined };
  });
  if (cands.length) ctx.candidates.set(f.id, cands);
  return { tools };
}
