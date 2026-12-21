/* SPDX-License-Identifier: Apache-2.0 */
/**
 * brep-thread.js — the Thread feature on the exact kernel (0.5 WL.29): installThread(FEATURES, LIB) from brep.js.
 *
 * Cosmetic only: each picked cylinder of the body gets a thread record (ctx.threads: the dashed circles in the view and the
 * callout on the drawing), sized like the mesh kernel's (threads.js). A modelled thread is built by the mesh kernel
 * (kernel.js); here it stays cosmetic and the feature says so. The thread starts at the face's lower end along its axis
 * (Flip: the other end); the open-end test is the mesh kernel's.
 *
 * 0.14 MW.412: a relief groove IS cut here, as a revolved ring (rounded inner corners as true arcs) taken from the thread's far
 * end, named `<feature>.relief:<i>` (the floor) and `<feature>.rwall:<i>`; the thread itself stays cosmetic.
 */
import * as V from './vec.js';
import { threadDims, resolveSize, startsOf, threadCallout, reliefSpec, threadName, leadOk, maxLead } from './threads.js';
import { t } from './i18n.js';

export function installThread(FEATURES, lib) {
  const { fail, nearest, SMap } = lib;

  /** The groove's ring as a solid of revolution, in the plane through the axis: → { shape, names } */
  function reliefTool(ctx, f, i, o, dz, X, spec, external, r, z0, z1, rounded1) {
    const { oc, T, H } = ctx;
    const s = external ? 1 : -1, rho = spec.dia / 2, rc = Math.min(spec.radius, (z1 - z0) / 2);
    const far = external ? r * 1.1 + 1 : r * 0.5;
    const W = (p) => V.add(o, V.add(V.mul(X, p[0]), V.mul(dz, p[1])));
    const line = (a, b) => T(T(new oc.BRepBuilderAPI_MakeEdge(H.pnt(W(a)), H.pnt(W(b)))).Edge());
    const arc = (a, m, b) => T(T(new oc.BRepBuilderAPI_MakeEdge(T(T(new oc.GC_MakeArcOfCircle(H.pnt(W(a)), H.pnt(W(m)), H.pnt(W(b)))).Value()))).Edge());
    const k = 1 - Math.SQRT1_2, c0 = rc > 1e-9, c1 = rounded1 && c0;
    const edges = [], named = [];
    const add = (e, name) => { edges.push(e); if (name) named.push([e, name]); };
    add(line([far, z0], [rho + s * (c0 ? rc : 0), z0]), `${f.id}.rwall:${i}`);   // i18n-ignore: face names (identifiers)
    if (c0) add(arc([rho + s * rc, z0], [rho + s * rc * k, z0 + rc * k], [rho, z0 + rc]));
    add(line([rho, z0 + (c0 ? rc : 0)], [rho, z1 - (c1 ? rc : 0)]), `${f.id}.relief:${i}`);   // i18n-ignore: face names (identifiers)
    if (c1) add(arc([rho, z1 - rc], [rho + s * rc * k, z1 - rc * k], [rho + s * rc, z1]));
    add(line([rho + s * (c1 ? rc : 0), z1], [far, z1]));
    add(line([far, z1], [far, z0]));
    const mw = T(new oc.BRepBuilderAPI_MakeWire());
    for (const e of edges) mw.Add(e);
    if (!mw.IsDone()) fail(t('thread.err.relief_build'));
    const mf = T(new oc.BRepBuilderAPI_MakeFace(T(mw.Wire()), true));
    if (!mf.IsDone()) fail(t('thread.err.relief_build'));
    const ax1 = T(new oc.gp_Ax1(H.pnt(o), H.dir(dz)));
    const mk = T(new oc.BRepPrimAPI_MakeRevol(T(mf.Face()), ax1, true));
    if (!mk.IsDone()) fail(t('thread.err.relief_build'));
    const names = new SMap(H.hash);
    for (const [e, name] of named) for (const g of H.list(mk.Generated(e))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) names.set(g, name);
    // the floor: the cylinder of the groove's radius (Generated() does not always hand back a face parallel to the axis)
    const shape = T(mk.Shape());
    for (const face of H.unique(shape, 'FACE')) {
      const ad = T(new oc.BRepAdaptor_Surface(T(oc.TopoDS.Face(face)), true));
      if (ad.GetType() === 'GeomAbs_Cylinder' && Math.abs(T(ad.Cylinder()).Radius() - rho) < 1e-9 * Math.max(1, rho)) names.set(face, `${f.id}.relief:${i}`);   // i18n-ignore: a face name (identifier)
    }
    return { shape, op: 'cut', names };
  }

  FEATURES.thread = (f, ctx) => {
    if (!ctx.body) fail(t('thread.err.no_body'));
    if (!f.faces.length) fail(t('thread.err.pick'));
    const table = ctx.faceTable(), list = [], tools = [];
    let ix = -1;
    for (const ref of f.faces) {
      ix++;
      const cands = table.filter((x) => x.name === ref.name);
      if (!cands.length) fail(t('thread.err.face_gone', { face: ref.name }));
      const fc = nearest(cands, ref.at, (x) => x.at);
      if (fc.type !== 'cylinder' || !fc.v) fail(t('thread.err.round'));
      const external = fc.outside, d = V.norm(fc.axis.d);
      const fit = resolveSize(f, 2 * fc.r, external);
      if (fit.error) fail(fit.error);
      const size = fit.size;
      const g = threadDims(f.form, size, external);
      if (!leadOk(g.d, g.p * startsOf(f))) { const r2 = (v) => String(+v.toFixed(2)); fail(t('thread.err.lead_steep', { lead: r2(g.p * startsOf(f)), d: r2(g.d), max: r2(maxLead(g.d)) })); }   // 0.16 MW.1105: 45° at the outside diameter
      const [v0, v1] = fc.v[0] <= fc.v[1] ? fc.v : [fc.v[1], fc.v[0]];
      const full = v1 - v0, run = Math.min(full, f.length ?? full);
      let len = run;
      const from = f.flip ? v1 : v0, dz = f.flip ? V.mul(d, -1) : d, o = V.add(fc.axis.o, V.mul(d, from));
      // 0.14 MW.412: the relief groove takes the last `width` of the run; the thread ends at it
      let relief = null, start = null;
      if (f.relief) {
        relief = reliefSpec(f, g, external, fc.r, full, run);
        if (relief.error) fail(relief.error);
        len = run - relief.width;
        start = reliefSpec({ ...f, relief: {} }, g, external, fc.r, full, run);
        const X = V.norm(Math.abs(dz[0]) < 0.9 ? V.cross(dz, [1, 0, 0]) : V.cross(dz, [0, 1, 0]));
        // an open end (a flat face at the run's end whose outward normal points on along the axis): the ring carries on past it
        const tol = 1e-6 * Math.max(1, full), openEnd = run >= full - 1e-6 && table.some((x) => x.type === 'plane' && Math.abs(V.dot(V.sub(x.o, o), dz) - run) < tol && V.dot(x.n, dz) > 0.9);
        tools.push(reliefTool(ctx, f, ix, o, dz, X, relief, external, fc.r, len, run + (openEnd ? g.p : 0), !openEnd));
      }
      list.push({ external, name: threadName(f.form, size, external), hand: f.hand === 'left' ? 'left' : 'right', starts: startsOf(f), face: fc.r, bore: full, o, d: dz, r: external ? g.d1 / 2 : g.d / 2, r0: Math.min(g.d1 / 2, fc.r), r1: Math.max(g.d / 2, external ? fc.r : 0), depth: len, pitch: g.p, minor: g.d1, major: g.d,
        ...(relief ? { relief: { at: len, width: relief.width, r: relief.radius, dia: relief.dia, ...(start.error ? {} : { start }) } } : {}),
        callout: threadCallout(f.form, size, { external, length: len, hand: f.hand, starts: startsOf(f), relief }) });
    }
    const callouts = [];
    for (const th of list) { const k = callouts.find((x) => x.callout === th.callout); if (k) k.count++; else callouts.push({ callout: th.callout, count: 1 }); }
    ctx.threads.set(f.id, { callout: callouts[0].callout, callouts, modelled: false, list });
    return { ...(tools.length ? { tools } : {}), ...(f.modelled ? { warning: t('thread.warn.exact') } : {}) };
  };
}
