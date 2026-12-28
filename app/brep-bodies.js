/* SPDX-License-Identifier: Apache-2.0 */
/**
 * brep-bodies.js — the exact kernel's body tools (DOM-free; OCCT comes in through brep.js's ctx, 2026-10-11): body
 * tracking (which solid is which body, across rebuilds), Combine (BRepAlgoAPI_Fuse / Cut / Common between bodies),
 * Move/Copy body (BRepBuilderAPI_Transform: translate, point to point, rotate about an axis, align plane to plane),
 * Scale body (uniform: gp_Trsf scale; non-uniform: brep-gtrsf.js), the path pattern, and body copies for linear and
 * circular patterns. brep.js calls installBodies(FEATURES, lib) after installDesign (it uses lib.combine, lib.pathWire,
 * lib.refResolvers, lib.pointOf from there) and lib.trackBodies(ctx, f) after every feature that changed the solid.
 *
 * Body ids: bodies.js header. Tracking (trackBodies): each solid's faces carry names (brep.js); a solid takes the body
 * id its face names had before the feature (the earliest-made one when a boolean merged bodies), unless the feature
 * gave its result names an id (ctx.bodyHint: Combine → its target, copies → '<src>@<feature>#<i>'); a solid whose
 * faces are all new starts a body named after the feature. Copies and Combine's tool faces get name suffixes
 * (@<feature>#i / @<feature>) so no name is in two bodies.
 *
 * Face names: a moved body keeps its names; a copy's are suffixed @<move>#1, a pattern copy's @<pattern>#i; a scaled body
 * keeps its names; Combine's result keeps the target's names and the tool faces it took gain @<combine>.
 */
import { activeSkips } from './pattern-skip.js';   // 0.13 MW.5: copies of a pattern left out
import { movedAt, straightFrame } from './pattern-moved.js';   // 0.16 MW.1263
import * as V from './vec.js';
import { refFeature } from './refgeom.js';
import * as BD from './bodies.js';
import { affineShape } from './brep-gtrsf.js';
import { byId, pointXY, splineCurve } from './sketch.js';   // 0.13 MW.16: a sketch as the cutter
import { t as tr } from './i18n.js';
import * as PJ from './path-joined.js';   // 0.15: a Surfaces curve as the path
import { slideAfter } from './snap-marks.js';   // 0.16 MW.1327

export function installBodies(FEATURES, lib) {
  const { fail, SMap, occtMessage, resolveDir } = lib;

  // ---------------------------------------------------------------- tracking
  /** After a feature changed ctx.body: give every solid its body id (see the header). */
  lib.trackBodies = (ctx, f) => {
    const { H } = ctx;
    const st = (ctx.bodyState ||= { nameBody: new Map(), order: [], solidBody: null });
    const hint = ctx.bodyHint && ctx.bodyHint.fid === f.id ? ctx.bodyHint.map : null;
    ctx.bodyHint = null;
    st.solidBody = new SMap(H.hash);
    const res = ctx.results.get(f.id);
    if (!ctx.body) { st.nameBody = new Map(); if (res) res.bodies = []; return; }
    const rank = (id) => { const k = st.order.indexOf(id); return k < 0 ? Infinity : k; };
    const next = new Map();
    let fresh = 0;
    const seen = new Set();
    for (const so of H.explore(ctx.body, 'SOLID')) {
      const names = H.unique(so, 'FACE').map((fc) => ctx.names.get(fc)).filter(Boolean);
      const ids = new Set();
      for (const n of names) { const id = hint?.get(n) ?? st.nameBody.get(n); if (id) ids.add(id); }
      let id;
      if (ids.size) id = [...ids].reduce((a, b) => (rank(b) < rank(a) ? b : a));
      else { id = fresh ? `${f.id}:${fresh + 1}` : f.id; fresh++; }
      if (!st.order.includes(id)) st.order.push(id);
      for (const n of names) if (!next.has(n)) next.set(n, id);
      st.solidBody.set(so, id);
      seen.add(id);
    }
    st.nameBody = next;
    // the bodies after this feature, in the order they were made (the page lists what a later feature can pick)
    if (res) res.bodies = st.order.filter((id) => seen.has(id));
  };
  /** The body id of a solid of the current ctx.body. */
  const bodyOf = (ctx, so) => {
    const st = ctx.bodyState;
    if (!st || !st.solidBody) return null;
    const id = st.solidBody.get(so);
    if (id) return id;
    for (const fc of ctx.H.unique(so, 'FACE')) { const n = ctx.names.get(fc); if (n && st.nameBody.has(n)) return st.nameBody.get(n); }
    return null;
  };
  lib.bodyOf = bodyOf;
  /** One body's solids as one shape (a solid, or a compound), or null when it is not there (0.13 MW.16: Export one body alone). */
  lib.bodyShape = (ctx, id) => {
    if (!ctx.body) return null;
    const mine = ctx.H.explore(ctx.body, 'SOLID').filter((so) => bodyOf(ctx, so) === id);
    return !mine.length ? null : mine.length === 1 ? mine[0] : compound(ctx, mine);
  };
  /** Plain data for the page: each body's id, solids, exact volume and box; the body of each face (regen.faces order). */
  lib.bodyList = (ctx) => {
    if (!ctx.body) return { bodies: [], faceBody: [] };
    const { oc, T, H } = ctx;
    const by = new Map(), faceId = new SMap(H.hash);
    for (const so of H.explore(ctx.body, 'SOLID')) {
      const id = bodyOf(ctx, so) || '?';
      const gp = T(new oc.GProp_GProps());
      oc.BRepGProp.VolumeProperties(so, gp, false, false, false);
      const bb = ctx.bbox(so);
      const b = by.get(id) || { id, solids: 0, volume: 0, bbox: { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] } };
      b.solids++; b.volume += gp.Mass();
      for (let k = 0; k < 3; k++) { b.bbox.min[k] = Math.min(b.bbox.min[k], bb.min[k]); b.bbox.max[k] = Math.max(b.bbox.max[k], bb.max[k]); }
      by.set(id, b);
      for (const fc of H.unique(so, 'FACE')) faceId.set(fc, id);
    }
    return { bodies: [...by.values()], faceBody: ctx.faceTable().map((r) => faceId.get(r.face) || null) };
  };

  // ---------------------------------------------------------------- shared helpers
  const word = (ctx, id) => BD.bodyLabel(ctx.part, id);
  /** The solids of the bodies `ids`, failing in words when one is gone. */
  function solidsOf(ctx, ids, what) {
    if (!ctx.body) fail(tr('model.brep_bodies.no_bodies'));
    const all = ctx.H.explore(ctx.body, 'SOLID');
    const out = [];
    for (const id of ids) {
      const mine = all.filter((so) => bodyOf(ctx, so) === id);
      if (!mine.length) fail(what === 'target' ? tr('model.brep_bodies.gone.target', { body: word(ctx, id) }) : what === 'tool' ? tr('model.brep_bodies.gone.tool', { body: word(ctx, id) }) : tr('model.brep_bodies.gone.body', { body: word(ctx, id) }));
      out.push(...mine);
    }
    return out;
  }
  const others = (ctx, used) => ctx.H.explore(ctx.body, 'SOLID').filter((so) => !used.some((u) => u.IsSame(so)));
  function compound(ctx, solids) {
    const { oc, T } = ctx;
    const b = T(new oc.TopoDS_Builder());
    const comp = T(new oc.TopoDS_Compound());
    b.MakeCompound(comp);
    for (const s of solids) b.Add(comp, s);
    return comp;
  }
  /** shape → its image under column-major M4 (rigid: located; with a scale: copied), names carried (+ suffix). */
  function transformed(ctx, shape, M4, suffix = '', { scale = null } = {}) {
    const { oc, T, H } = ctx;
    let tr;
    if (scale) {
      const t = T(new oc.gp_Trsf());
      t.SetScale(H.pnt(scale.c), scale.s);
      tr = T(new oc.BRepBuilderAPI_Transform(shape, t, true, false));
    } else tr = T(new oc.BRepBuilderAPI_Transform(shape, H.trsf(M4), false, false));
    const out = T(tr.Shape());
    const names = new SMap(H.hash);
    for (const fc of H.unique(shape, 'FACE')) {
      const n = ctx.names.get(fc);
      const m = T(tr.ModifiedShape(fc));
      if (n && !m.IsNull()) names.set(m, n + suffix);
    }
    return { shape: out, names };
  }
  /** A new ctx.body made of these solids, names from the given maps. */
  function result(ctx, parts) {
    const { H } = ctx;
    const solids = [], names = new SMap(H.hash);
    for (const p of parts) {
      for (const so of H.explore(p.shape, 'SOLID')) {
        solids.push(so);
        for (const fc of H.unique(so, 'FACE')) { const n = p.names.get(fc) ?? ctx.names.get(fc); if (n) names.set(fc, n); }
      }
    }
    if (!solids.length) return null;
    return { shape: solids.length === 1 ? solids[0] : compound(ctx, solids), names };
  }
  const hintAll = (ctx, f, parts) => {
    const map = new Map();
    for (const { shape, names, id } of parts) for (const fc of ctx.H.unique(shape, 'FACE')) { const n = names.get(fc); if (n) map.set(n, id); }
    ctx.bodyHint = { fid: f.id, map };
  };

  // ---------------------------------------------------------------- kept cut material (0.15 MW.680)
  /** What the cutting `tools` take out of `from` ({ body, names }), as solids of their own (copies: no face in two bodies), names '<name>@<f>#0'; or null. */
  lib.removedBy = (ctx, f, from, tools) => {
    const { oc, T, H } = ctx;
    if (!from.body || !tools.length) return null;
    const got = lib.combine(ctx, 'common', from.body, from.names, tools);
    if (!H.explore(got.shape, 'SOLID').length) return null;
    const tr = T(new oc.BRepBuilderAPI_Transform(got.shape, T(new oc.gp_Trsf()), true, false));
    const shape = T(tr.Shape()), names = new SMap(H.hash);
    let k = 0;
    for (const fc of H.unique(got.shape, 'FACE')) {
      const m = T(tr.ModifiedShape(fc));
      if (!m.IsNull()) names.set(m, `${got.names.get(fc) || `${f.id}.removed:${k++}`}@${f.id}#0`);   // i18n-ignore: face names (identifiers)
    }
    return { shape, names };
  };
  /** After a cut feature: the kept piece joins the part as the feature's own body (trackBodies reads the hint). */
  lib.keepRemoved = (ctx, f, list) => {
    const { H } = ctx;
    const solids = [...(ctx.body ? H.explore(ctx.body, 'SOLID') : []), ...list.flatMap((x) => H.explore(x.shape, 'SOLID'))];
    const names = new SMap(H.hash);
    for (const src of [ctx.names, ...list.map((x) => x.names)]) for (const [face, name] of src.entries()) names.set(face, name);
    ctx.body = solids.length === 1 ? solids[0] : compound(ctx, solids);
    ctx.names = names;
    ctx.dirty();
    hintAll(ctx, f, list.map((x, i) => ({ ...x, id: i ? `${f.id}:${i + 1}` : f.id })));
  };
  /** removedBy for each body of `from` on its own (an extrude or revolve cut through several keeps one piece per body). */
  lib.removedEach = (ctx, f, from, tools) => {
    if (!from.body) return [];
    const byBody = new Map();
    for (const so of ctx.H.explore(from.body, 'SOLID')) { const id = bodyOf(ctx, so) || '?'; if (!byBody.has(id)) byBody.set(id, []); byBody.get(id).push(so); }
    return [...byBody.values()].map((s) => lib.removedBy(ctx, f, { body: s.length === 1 ? s[0] : compound(ctx, s), names: from.names }, tools)).filter(Boolean);
  };

  // ---------------------------------------------------------------- Combine
  FEATURES.combine = (f, ctx) => {
    const { oc, T, H } = ctx;
    if (!ctx.body) fail(tr('model.brep_bodies.combine.no_bodies'));
    if (!f.target) fail(tr('model.brep_bodies.combine.pick_target'));
    if (!f.tools.length) fail(tr('model.brep_bodies.combine.pick_tools'));
    const ids = BD.combineTargets(f), joining = f.op === 'join';   // MW.1779: several targets (a join makes one body of them all)
    if (ids.some((id) => f.tools.includes(id))) fail(tr('model.brep_bodies.combine.target_is_tool'));
    if (BD.cutGap(f)) fail(tr('model.brep_bodies.reference_only', { label: tr('ui.bodies.combine.gap') }));   // 0.15: krn-build.js only
    const targets = ids.map((id) => ({ id, solids: solidsOf(ctx, [id], 'target') }));
    const tools = f.tools.map((id) => ({ id, solids: solidsOf(ctx, [id], 'tool') }));
    const groups = joining ? [...targets.slice(1), ...tools] : tools;   // the other targets of a join are used up like tools
    const toolSolids = groups.flatMap((g) => g.solids);
    const rest = others(ctx, [...targets.flatMap((g) => g.solids), ...tools.flatMap((g) => g.solids)]);
    let mark = '@' + f.id;
    const suffixed = (solids) => { const m = new SMap(H.hash); for (const so of solids) for (const fc of H.unique(so, 'FACE')) { const n = ctx.names.get(fc); if (n) m.set(fc, n + mark); } return m; };
    // 0.16 MW.1188: Options (a tolerance, Merge faces of the result, One at a time); with none set every line below is what it was
    const O = BD.combineOpts(f), shared = BD.sharedFaces(f);
    // 0.16 MW.1468: Shared faces other than 'worked out in full' goes to the boolean, which counts what it did
    const report = shared ? { unmatched: 0, glued: 0, full: 0 } : null;
    const co = O.tol || O.merge || shared ? { tol: O.tol, merge: O.merge, shared, report } : null;
    const started = performance.now();
    if (O.tol) {
      let size = 0;
      for (const so of [...targets.flatMap((g) => g.solids), ...toolSolids]) { const bb = ctx.bbox(so); size = Math.max(size, bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]); }
      if (O.tol > BD.combineTolMax(size)) fail(tr('model.brep_bodies.combine.tol_big', { tol: O.tol, max: +BD.combineTolMax(size).toPrecision(4) }));
    }
    const keeping = BD.keepsRemoved(f);   // 0.15 MW.680: the common part, taken before the cut
    /** One tool at a time: a failure names the tool (and marks it: the result's `tool`). */
    const emptyWhy = () => (f.op === 'cut' ? tr('model.brep_bodies.combine.cut_all') : f.op === 'intersect' ? tr('model.brep_bodies.combine.no_overlap') : tr('model.brep_bodies.combine.no_solid'));
    let res;
    const oneTool = (g, kind) => {
      const named = (why) => { try { fail(tr('model.brep_bodies.combine.tool_failed', { body: word(ctx, g.id), why })); } catch (e2) { e2.tool = g.id; throw e2; } };
      let out;
      try { out = lib.combine(ctx, kind, res.shape, res.names, [{ shape: g.solids.length === 1 ? g.solids[0] : compound(ctx, g.solids), names: suffixed(g.solids) }], co); }
      catch (e) { named(e.message); }
      if (!H.explore(out.shape, 'SOLID').length) named(emptyWhy());
      return out;
    };
    const parts = [], taken = [];
    for (const [k, target] of (joining ? targets.slice(0, 1) : targets).entries()) {
      mark = k ? `@${f.id}#${k + 1}` : '@' + f.id;
      try {
      res = { shape: target.solids.length === 1 ? target.solids[0] : compound(ctx, target.solids), names: ctx.names };
      const hit = keeping ? lib.removedBy(ctx, f, { body: res.shape, names: res.names }, [{ shape: compound(ctx, toolSolids), names: suffixed(toolSolids) }]) : null;
      if (hit) taken.push(hit);
      if (f.op === 'intersect') {
        // SolidWorks' "common": what all of them share, one tool after another
        for (const g of groups) res = O.each ? oneTool(g, 'common') : lib.combine(ctx, 'common', res.shape, res.names, [{ shape: g.solids.length === 1 ? g.solids[0] : compound(ctx, g.solids), names: suffixed(g.solids) }], co);
      } else if (O.each) for (const g of groups) res = oneTool(g, joining ? 'fuse' : 'cut');
      else res = lib.combine(ctx, joining ? 'fuse' : 'cut', res.shape, res.names, [{ shape: compound(ctx, toolSolids), names: suffixed(toolSolids) }], co);
      if (!H.explore(res.shape, 'SOLID').length) fail(f.op === 'cut' ? tr('model.brep_bodies.combine.cut_all') : f.op === 'intersect' ? tr('model.brep_bodies.combine.no_overlap') : tr('model.brep_bodies.combine.no_solid'));
      } catch (e) {   // MW.1779: with several targets the failure says which one
        if (joining || targets.length < 2) throw e;
        try { fail(tr('model.brep_bodies.combine.target_failed', { body: word(ctx, target.id), why: e.message })); } catch (e2) { e2.tool = e.tool; throw e2; }
      }
      parts.push({ shape: res.shape, names: res.names, id: target.id });
    }
    if (f.keepTarget) for (const g of targets) for (const so of g.solids) {
      const cp = transformed(ctx, so, null, `@${f.id}#1`, { scale: { c: [0, 0, 0], s: 1 } });
      parts.push({ ...cp, id: BD.keptOriginalId(f, g.id) });
    }
    if (f.keep) for (const g of tools) for (const so of g.solids) {
      // kept tools are copied, so no face is in two solids
      const cp = transformed(ctx, so, null, '', { scale: { c: [0, 0, 0], s: 1 } });
      parts.push({ ...cp, id: g.id });
    }
    for (const so of rest) parts.push({ shape: so, names: ctx.names, id: bodyOf(ctx, so) });
    taken.forEach((x, i) => parts.push({ ...x, id: i ? `${f.id}:${i + 1}` : f.id }));
    const out = result(ctx, parts);
    hintAll(ctx, f, parts.filter((p) => p.id));
    const info = O.tol || O.merge || O.each ? { combine: { tol: O.tol, merge: O.merge, each: O.each } } : {};   // the figure used is always in the report
    info.shared = { mode: shared || 'full', how: report && report.glued && !report.full ? 'glued' : 'full', unmatched: report?.unmatched || 0, ms: performance.now() - started };   // MW.1468
    const used = { info };
    return { replace: out, ...used, ...(keeping && !taken.length ? { warning: tr('model.bodies.removed_none') } : {}) };
  };

  // ---------------------------------------------------------------- Split (0.13 MW.16)
  /**
   * Split bodies with a plane (a base plane, a reference plane, a flat face, a fixed plane): the side the plane's normal points to
   * is piece 1 ('<body>@<split>#1'), the other piece 2 ('#2'). Piece 1 is Common(solid, half-space box), piece 2 is Cut(solid, the same
   * box), so the two share the cut face exactly and their volumes add up to the solid's. Faces answer to '<name>@<split>#<side>',
   * the cut face to '<split>.cut:<side>'. A solid the plane does not cross stays as it is (or goes, when it lies on the side not kept).
   * A sketch as the tool: one straight line = the plane through it along the sketch normal (piece 1 on the left of the line's
   * direction, seen with the sketch normal up); any other sketch = its lines, arcs, circles and splines carried through the body along
   * the normal as a sheet (BRepAlgoAPI_Splitter), every piece copied so it owns its faces, numbered #1, #2, #3 … by the centre of its
   * box in the sketch (x, then y). The pieces must add up to the body (0.01 %: the volume of a spline face is integrated numerically, about 3e-6 off) and the curve must divide it: a slit that stops inside is refused.
   * Not built: a curved face or another body as the tool (the help says so).
   */
  const volumeOf = (ctx, shape) => { const { oc, T } = ctx; const gp = T(new oc.GProp_GProps()); oc.BRepGProp.VolumeProperties(shape, gp, false, false, false); return gp.Mass(); };
  /** The sketch's curves as world edges, lifted below the body along the normal. */
  function curveSheet(ctx, { sk, frame, ents }, lo, height) {
    const { oc, T, H } = ctx;
    const W = (p) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, lo));
    const faces = [];
    for (const e of ents) {
      let edge;
      if (e.type === 'line') edge = T(new oc.BRepBuilderAPI_MakeEdge(H.pnt(W(pointXY(sk, e.p1))), H.pnt(W(pointXY(sk, e.p2))))).Edge();
      else if (e.type === 'arc') {
        const c = pointXY(sk, e.c), a = pointXY(sk, e.s), z = pointXY(sk, e.e);
        const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
        const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
        let a1 = Math.atan2(z[1] - c[1], z[0] - c[0]);
        if (a1 <= a0) a1 += 2 * Math.PI;
        const m = [c[0] + r * Math.cos((a0 + a1) / 2), c[1] + r * Math.sin((a0 + a1) / 2)];
        edge = T(new oc.BRepBuilderAPI_MakeEdge(T(T(new oc.GC_MakeArcOfCircle(H.pnt(W(a)), H.pnt(W(m)), H.pnt(W(z)))).Value()))).Edge();
      } else if (e.type === 'circle') {
        edge = T(new oc.BRepBuilderAPI_MakeEdge(T(new oc.gp_Circ(T(new oc.gp_Ax2(H.pnt(W(pointXY(sk, e.c))), H.dir(frame.n), H.dir(frame.x))), e.r)))).Edge();
      } else if (e.type === 'spline' || e.type === 'conic' || e.type === 'ellipse') {
        let bs;
        try { bs = splineCurve(sk, e); } catch (err) { fail(err.message); }
        edge = T(new oc.BRepBuilderAPI_MakeEdge(lib.splineGeom(oc, T, bs, W))).Edge();
      } else fail(tr('model.brep_bodies.split.curve_type', { type: e.type }));
      T(edge);
      const mk = T(new oc.BRepPrimAPI_MakePrism(edge, H.vec(V.mul(frame.n, height)), false, true));
      faces.push(T(mk.Shape()));
    }
    return faces;
  }
  function splitByCurve(f, ctx, curve) {
    const { oc, T, H } = ctx;
    const all = H.explore(ctx.body, 'SOLID');
    const scope = f.body ? solidsOf(ctx, [f.body], 'body') : all;
    const rest = others(ctx, scope);
    const [lo, hi] = lib.bodyRange(ctx, curve.frame);
    const margin = 1 + 0.1 * (hi - lo);
    const tools = curveSheet(ctx, curve, lo - margin, hi - lo + 2 * margin);
    const parts = rest.map((so) => ({ shape: so, names: ctx.names, id: bodyOf(ctx, so) }));
    const cutTag = `${f.id}.cut`;
    const U = curve.frame.x, Vv = curve.frame.y;
    let divided = 0;
    for (const so of scope) {
      const src = bodyOf(ctx, so);
      const mk = T(new oc.BRepAlgoAPI_Splitter());
      mk.SetArguments(H.shapeList([so]));
      mk.SetTools(H.shapeList(tools));
      mk.SetRunParallel(false);
      try { mk.Build(H.prog()); } catch (e) { fail(tr('model.brep.boolean_failed_why', { why: occtMessage(oc, e) })); }
      if (!mk.IsDone() || mk.HasErrors()) fail(tr('model.brep_bodies.split.curve_failed'));
      const shape = T(mk.Shape());
      const pieces = H.explore(shape, 'SOLID');
      if (pieces.length < 2) { parts.push({ shape: so, names: ctx.names, id: src }); continue; }   // the curve stops inside this body: left whole
      const nameMap = new SMap(H.hash);
      for (const [face, name] of ctx.names.entries()) {
        if (mk.IsDeleted(face)) continue;
        const mods = H.list(mk.Modified(face));
        if (mods.length) for (const m of mods) nameMap.set(m, name); else nameMap.set(face, name);
      }
      const v0 = volumeOf(ctx, so);
      const info = pieces.map((p) => { const bb = ctx.bbox(p); const c = V.mul(V.add(bb.min, bb.max), 0.5); return { p, u: V.dot(V.sub(c, curve.frame.o), U), v: V.dot(V.sub(c, curve.frame.o), Vv), vol: volumeOf(ctx, p) }; });
      const eps = 1e-6 * Math.max(1, Math.sqrt(v0) );
      info.sort((a, b) => (Math.abs(a.u - b.u) > eps ? a.u - b.u : a.v - b.v));
      const sum = info.reduce((a, b) => a + b.vol, 0);
      if (!(Math.abs(sum - v0) <= 1e-4 * v0) || info.some((x) => !(x.vol > 1e-9 * v0))) fail(tr('model.brep_bodies.split.curve_sum'));
      divided++;
      info.forEach((x, k) => {
        const i = k + 1;
        const t0 = T(new oc.gp_Trsf());
        t0.SetScale(H.pnt([0, 0, 0]), 1);
        const cp = T(new oc.BRepBuilderAPI_Transform(x.p, t0, true, false));   // a copy: no face is in two pieces
        const names = new SMap(H.hash);
        let j = 0;
        for (const fc of H.unique(x.p, 'FACE')) {
          const m = T(cp.ModifiedShape(fc));
          if (m.IsNull()) continue;
          const nm = nameMap.get(fc);
          names.set(m, nm ? `${nm}@${f.id}#${i}` : `${cutTag}:${i}-${++j}`);
        }
        parts.push({ shape: T(cp.Shape()), names, id: `${src}@${f.id}#${i}` });
      });
    }
    if (!divided) fail(f.body ? tr('model.brep_bodies.split.curve_no_cross_body', { body: word(ctx, f.body) }) : tr('model.brep_bodies.split.curve_no_cross'));
    if (f.keep !== 'both') fail(tr('model.brep_bodies.split.curve_keep'));
    const out = result(ctx, parts);
    if (!out) fail(tr('model.brep_bodies.split.nothing_left'));
    hintAll(ctx, f, parts.filter((p) => p.id));
    return { replace: out };
  }
  FEATURES.split = (f, ctx) => {
    const { oc, T, H } = ctx;
    if (!ctx.body) fail(tr('model.brep_bodies.split.no_bodies'));
    if (!f.tool) fail(tr('model.brep_bodies.split.pick_tool'));
    if ((f.pieces ?? 1) > 1) fail(tr('model.brep_bodies.reference_only', { label: tr('ui.bodies.split.pieces') }));   // 0.15 MW.640: equal pieces are cut by the Exact Solids add-on (krn-build.js) only
    let pl = null, curve = null;
    if (f.tool.kind === 'sketch' && f.depth) fail(tr('model.brep_bodies.reference_only', { label: tr('ui.bodies.split.depth') }));   // 0.15 MW.715: a depth is Exact Solids only
    if (f.tool.kind === 'sketch') {
      const { sk, frame } = lib.sketchOf(ctx, f.tool.sketch);
      const ents = sk.entities.filter((e) => !e.construction && e.type !== 'point');
      if (!ents.length) fail(tr('model.brep_bodies.split.sketch_empty'));
      if (ents.length === 1 && ents[0].type === 'line') {   // one straight line: the plane through it, along the sketch normal
        const a = V.toWorld(frame, ...pointXY(sk, ents[0].p1)), b = V.toWorld(frame, ...pointXY(sk, ents[0].p2));
        const d = V.sub(b, a);
        if (V.len(d) < 1e-12) fail(tr('model.brep_bodies.split.line_no_length'));
        pl = { o: a, n: V.cross(d, frame.n) };
      } else curve = { sk, frame, ents };
    } else pl = resolvers(ctx).plane(f.tool);
    if (curve) return splitByCurve(f, ctx, curve);
    const n = V.norm(pl.n);
    if (!n.every(Number.isFinite) || !pl.o.every(Number.isFinite)) fail(tr('model.brep_bodies.split.tool_bad'));
    const off = f.offset || 0;   // 0.15 MW.703: the cut moved along the plane's normal
    const split = { o: pl.o.slice(), n: n.slice() };
    const fr = V.frameFor(n, V.add(pl.o, V.mul(n, off)));
    const all = ctx.H.explore(ctx.body, 'SOLID');
    const scope = f.body ? solidsOf(ctx, [f.body], 'body') : all;
    const rest = others(ctx, scope);
    const cutTag = `${f.id}.cut`;
    const parts = rest.map((so) => ({ shape: so, names: ctx.names, id: bodyOf(ctx, so) }));
    let crossed = 0;
    for (const so of scope) {
      const src = bodyOf(ctx, so);
      const bb = ctx.bbox(so);
      const centre = V.mul(V.add(bb.min, bb.max), 0.5);
      const big = 2 * V.len(V.sub(bb.max, bb.min)) + 2 * Math.abs(V.dot(V.sub(centre, fr.o), n)) + 1;
      const on = V.add(centre, V.mul(n, -V.dot(V.sub(centre, fr.o), n)));   // the centre of the solid's box, put on the plane
      const corner = V.sub(V.sub(on, V.mul(fr.x, big)), V.mul(fr.y, big));
      const box = T(T(new oc.BRepPrimAPI_MakeBox(T(new oc.gp_Ax2(H.pnt(corner), H.dir(n), H.dir(fr.x))), 2 * big, 2 * big, big)).Shape());
      const tn = new SMap(H.hash);
      for (const fc of H.unique(box, 'FACE')) tn.set(fc, cutTag);
      const own = { shape: so, names: ctx.names };
      const pos = lib.combine(ctx, 'common', so, ctx.names, [{ shape: box, names: tn }]);
      const neg = lib.combine(ctx, 'cut', so, ctx.names, [{ shape: box, names: tn }]);
      const v0 = volumeOf(ctx, so), tiny = 1e-9 * Math.max(v0, 1e-300);
      const vp = H.explore(pos.shape, 'SOLID').length ? volumeOf(ctx, pos.shape) : 0, vn = H.explore(neg.shape, 'SOLID').length ? volumeOf(ctx, neg.shape) : 0;
      const hasPos = vp > tiny, hasNeg = vn > tiny;
      if (hasPos && hasNeg) {
        crossed++;
        const piece = (r, side) => {
          const names = new SMap(H.hash);
          for (const fc of H.unique(r.shape, 'FACE')) { const nm = r.names.get(fc); if (nm) names.set(fc, nm === cutTag ? `${cutTag}:${side}` : `${nm}@${f.id}#${side}`); }
          return { shape: r.shape, names, id: `${src}@${f.id}#${side}` };
        };
        if (f.keep !== 'negative') parts.push(piece(pos, 1));
        if (f.keep !== 'positive') parts.push(piece(neg, 2));
      } else if ((hasPos && f.keep !== 'negative') || (hasNeg && f.keep !== 'positive')) parts.push({ ...own, id: src });
    }
    if (!crossed && off) return { split, warning: tr('model.bodies.split.offset_outside', { body: scope.map((so) => word(ctx, bodyOf(ctx, so))).join(', ') }) };   // 0.15 MW.703: nothing is replaced, so the bodies stay whole
    if (!crossed) fail(f.body ? tr('model.brep_bodies.split.no_cross_body', { body: word(ctx, f.body) }) : tr('model.brep_bodies.split.no_cross'));
    const out = result(ctx, parts);
    if (!out) fail(tr('model.brep_bodies.split.nothing_left'));
    hintAll(ctx, f, parts.filter((p) => p.id));
    return { replace: out, split };
  };

  // 0.13 ORS4.28: built by Exact Solids only (said in words on the reference kernel)
  FEATURES.offsetbody = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.offsetbody') }));   // 0.15: the Exact Solids add-on builds it (krn-build.js)
  FEATURES.envelope = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.envelope') }));
  FEATURES.web = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.web') }));
  FEATURES.cells = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.cells') }));

  FEATURES.slidepocket = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.slidepocket') }));   // 0.15 MW.735
  FEATURES.weld = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.weld') }));   // 0.15

  // ---------------------------------------------------------------- Remove body (0.13 ORS4.28)
  /** The bodies leave the part: everything after this step is built without them (what made them stays in the history). */
  FEATURES.separate = () => fail(tr('model.brep_bodies.reference_only', { label: tr('model.feature.separate') }));   // 0.16 MW.1207: Exact Solids (krn-build.js) only
  FEATURES.removebody = (f, ctx) => {
    if (!f.bodies.length) fail(tr('model.bodies.remove.pick_bodies'));
    const used = f.bodies.flatMap((id) => solidsOf(ctx, [id], 'body'));
    const parts = others(ctx, used).map((so) => ({ shape: so, names: ctx.names, id: bodyOf(ctx, so) }));
    const out = result(ctx, parts);
    if (!out) fail(tr('model.brep_bodies.remove.nothing_left'));
    hintAll(ctx, f, parts.filter((p) => p.id));
    return { replace: out };
  };

  // ---------------------------------------------------------------- Move/Copy body
  const resolvers = (ctx) => lib.refResolvers(ctx);
  /** The axis of a rotate: a straight edge or a circle's axis, a cylinder's axis, or a direction reference. */
  function axisOf(f, ctx) {
    if (f.byPoints) {   // 0.14 MW.328: the line through two picked points
      if (!f.from || !f.to) fail(tr('model.brep_bodies.move.pick_points'));
      const o = lib.pointOf(f.from, ctx), d = V.sub(lib.pointOf(f.to, ctx), o);
      if (V.len(d) < 1e-9) fail(tr('model.brep_bodies.move.pick_points'));
      return { o, d: V.norm(d) };
    }
    if (f.edge) return refFeature({ type: 'axis', mode: 'edge', edge: f.edge }, resolvers(ctx));
    if (f.face) return refFeature({ type: 'axis', mode: 'cyl', face: f.face }, resolvers(ctx));
    if (f.axis) { const a = resolveDir(f.axis, ctx); return { o: a.o, d: V.norm(a.d) }; }
    return fail(tr('model.brep_bodies.move.pick_axis'));
  }
  /** The column-major 4×4 a Move body applies. */
  function moveMatrix(f, ctx) {
    if (f.mode === 'translate') return V.translation([f.dx, f.dy, f.dz]);
    if (f.mode === 'points') {
      if (!f.from || !f.to) fail(tr('model.brep_bodies.move.pick_points'));
      return V.translation(V.sub(lib.pointOf(f.to, ctx), lib.pointOf(f.from, ctx)));
    }
    if (f.mode === 'rotate') { const a = axisOf(f, ctx); return V.rotationAbout(a.o, a.d, f.angle); }
    if (f.mode === 'align') {
      const R = resolvers(ctx);
      if (f.align === 'line') {   // 0.14 MW.183: edges, round faces, axes
        if (!f.lines?.[0] || !f.lines[1]) fail(tr('model.bodies.line.pick_both'));
        const bb = ctx.bbox(compound(ctx, f.bodies.flatMap((id) => solidsOf(ctx, [id], 'body'))));
        return BD.lineMatrix(BD.lineOf(f.lines[0], R), BD.lineOf(f.lines[1], R), f.flip, V.mul(V.add(bb.min, bb.max), 0.5));
      }
      if (f.align === 'edgeface') {   // 0.14 MW.555: a straight edge onto a flat face or a main plane
        if (!f.lines?.[0] || !f.planes?.[1]) fail(tr('model.bodies.edgeface.pick_both'));
        const ed = f.lines[0].kind === 'edge' ? R.edge(f.lines[0].edge) : null;
        if (!ed || ed.type !== 'line') fail(tr('model.bodies.edgeface.straight'));
        return BD.edgeOntoPlane(ed, R.plane(f.planes[1]), f.gap || 0, R);
      }
      if (f.planes.length < 2) fail(tr('model.brep_bodies.move.pick_faces'));
      return BD.faceMatrix(R.plane(f.planes[0]), R.plane(f.planes[1]), f.flip, f.gap || 0);
    }
    return fail(tr('model.brep_bodies.move.unknown'));
  }
  /** 0.16 MW.1327: an Align written by a dragged mark slides From onto To within what the faces or lines leave free. */
  function slid(f, M4, ctx) {
    if (!f.slide || f.mode !== 'align' || !f.from || !f.to) return M4;
    const along = f.align === 'line' ? { d: BD.lineOf(f.lines[1], resolvers(ctx)).d } : { n: resolvers(ctx).plane(f.planes[1]).n };
    return slideAfter(M4, lib.pointOf(f.from, ctx), lib.pointOf(f.to, ctx), along);
  }
  lib.moveMatrix = moveMatrix;
  FEATURES.movebody = (f, ctx) => {
    if (!f.bodies.length) fail(tr('model.brep_bodies.move.pick_bodies'));
    const groups = f.bodies.map((id) => ({ id, solids: solidsOf(ctx, [id], 'body') }));
    if (f.mode === 'space') return spaceBodies(f, ctx, groups);
    const frames = f.mode === 'frames' ? BD.frameMove(f, resolvers(ctx)) : null;   // 0.14 MW.183
    ctx.marksLost = 0;
    const M4 = BD.withOffset(f, frames ? frames.M : slid(f, moveMatrix(f, ctx), ctx));   // MW.1498: the free drag's offset
    if (!M4.every(Number.isFinite)) fail(tr('model.brep_bodies.move.not_finite'));
    const used = groups.flatMap((g) => g.solids);
    const parts = others(ctx, used).map((so) => ({ shape: so, names: ctx.names, id: bodyOf(ctx, so) }));
    const move = { bodies: {}, ...(frames ? { from: frames.from, to: frames.to } : {}) };   // the page maps picks back and draws the frames
    if (f.mode === 'rotate') { const ax = axisOf(f, ctx); move.axis = { o: [...ax.o], d: [...ax.d] }; }   // 0.15 MW.875: the page puts the turn ring on it
    for (const g of groups) for (const so of g.solids) {
      const moved = transformed(ctx, so, M4, f.copy ? `@${f.id}#1` : '');
      if (f.copy) parts.push({ shape: so, names: ctx.names, id: g.id }, { ...moved, id: `${g.id}@${f.id}#1` });
      else parts.push({ ...moved, id: g.id });
      move.bodies[f.copy ? `${g.id}@${f.id}#1` : g.id] = M4;
    }
    const out = result(ctx, parts);
    hintAll(ctx, f, parts.filter((p) => p.id));
    return { replace: out, move, ...(ctx.marksLost ? { warning: tr('model.bodies.mark_lost') } : {}) };   // 0.16 MW.1327
  };

  /** 0.14 MW.183: the bodies spread along a direction with equal gaps between their extents; the outer two stay. */
  function spaceBodies(f, ctx, groups) {
    if (groups.length < 3) fail(tr('model.bodies.space.three'));
    const d = V.norm(axisOf(f, ctx).d), turn = BD.alongX(d);
    const items = groups.map((g) => {
      const bb = ctx.bbox(transformed(ctx, g.solids.length === 1 ? g.solids[0] : compound(ctx, g.solids), turn).shape);
      return { id: g.id, lo: bb.min[0], hi: bb.max[0] };
    });
    const { gap, shifts } = BD.spaceShifts(items);
    const used = groups.flatMap((g) => g.solids);
    const parts = others(ctx, used).map((so) => ({ shape: so, names: ctx.names, id: bodyOf(ctx, so) }));
    const move = { gap, bodies: {} };
    for (const g of groups) {
      const M4 = V.translation(V.mul(d, shifts[g.id]));
      for (const so of g.solids) parts.push({ ...(shifts[g.id] ? transformed(ctx, so, M4) : { shape: so, names: ctx.names }), id: g.id });
      move.bodies[g.id] = M4;
    }
    const out = result(ctx, parts);
    hintAll(ctx, f, parts.filter((p) => p.id));
    return { replace: out, move };
  }

  // ---------------------------------------------------------------- Scale body
  FEATURES.scalebody = (f, ctx) => {
    const { oc, T, H } = ctx;
    if (!f.bodies.length) fail(tr('model.brep_bodies.scale.pick_bodies'));
    const groups = f.bodies.map((id) => ({ id, solids: solidsOf(ctx, [id], 'body') }));
    const used = groups.flatMap((g) => g.solids);
    const sel = compound(ctx, used);
    const bb = ctx.bbox(sel);
    let c = f.point ? lib.pointOf(f.point, ctx) : V.mul(V.add(bb.min, bb.max), 0.5);
    const parts = others(ctx, used).map((so) => ({ shape: so, names: ctx.names, id: bodyOf(ctx, so) }));
    let note;
    let s = [f.uniform ? f.s : f.sx, f.uniform ? f.s : f.sy, f.uniform ? f.s : f.sz];
    let matched = null;
    if (f.match) {   // 0.14 MW.555: Match size: the factor comes from the two picked sizes, now
      const R = { ...resolvers(ctx), bodyOf: (n) => ctx.bodyState?.nameBody.get(n) || null };
      matched = BD.matchScale(f, R, f.bodies);
      s = matched.s;
      c = BD.scaleCentre(c, matched.fixed);
    }
    if (!s.every((v) => v > 0)) fail(tr('model.brep_bodies.scale.factor_positive'));
    if ((f.uniform && !matched) || (Math.abs(s[0] - s[1]) < 1e-15 && Math.abs(s[1] - s[2]) < 1e-15)) {
      for (const g of groups) for (const so of g.solids) parts.push({ ...transformed(ctx, so, null, '', { scale: { c, s: s[0] } }), id: g.id });
    } else {
      // non-uniform: an affine map of the BRep (this build has no BRepBuilderAPI_GTransform; brep-gtrsf.js)
      const A = { m: [[s[0], 0, 0], [0, s[1], 0], [0, 0, s[2]]], t: [c[0] * (1 - s[0]), c[1] * (1 - s[1]), c[2] * (1 - s[2])] };
      let out;
      try { out = affineShape(oc, sel, A, { bbox: bb }); } catch (e) { fail(tr('model.brep_bodies.scale.failed', { why: occtMessage(oc, e).replace(/\.$/, '') })); }
      const shape = T(out.shape);
      const check = T(new oc.BRepCheck_Analyzer(shape, true, false));
      if (!check.IsValid()) fail(tr('model.brep_bodies.scale.invalid'));
      const oldF = H.explore(sel, 'FACE'), newF = H.explore(shape, 'FACE');
      if (oldF.length !== newF.length) fail(tr('model.brep_bodies.scale.lost_faces'));
      const names = new SMap(H.hash);
      oldF.forEach((fc, i) => { const n = ctx.names.get(fc); if (n) names.set(newF[i], n); });
      // body ids by solid order (the map keeps the order)
      const oldS = H.explore(sel, 'SOLID'), newS = H.explore(shape, 'SOLID');
      oldS.forEach((so, i) => parts.push({ shape: newS[i], names, id: bodyOf(ctx, so) }));
      note = out.approximated
        ? tr('model.brep_bodies.scale.note_approx', { sx: fmt(s[0]), sy: fmt(s[1]), sz: fmt(s[2]), n: out.approximated, dev: fmtE(out.deviation) })
        : tr('model.brep_bodies.scale.note_exact', { sx: fmt(s[0]), sy: fmt(s[1]), sz: fmt(s[2]) });
    }
    if (matched) note = tr('model.bodies.match.note', { from: fmt(matched.from), to: fmt(matched.to), sx: fmt(s[0]), sy: fmt(s[1]), sz: fmt(s[2]) });
    const out = result(ctx, parts);
    hintAll(ctx, f, parts.filter((p) => p.id));
    return { replace: out, note };
  };
  const fmt = (v) => String(+Number(v).toPrecision(8));
  const fmtE = (v) => (v < 1e-3 ? v.toExponential(1) : String(+v.toFixed(6)));

  // ---------------------------------------------------------------- copies of bodies (patterns)
  /** Tools for copies of f.bodies under matrixOf(i), i = 1 … count−1: new bodies '<src>@<f>#i'. */
  /** 0.14 MW.171: the boxes of the bodies a linear pattern copies (its up-to ends are measured from their center). */
  lib.bodyBoxes = (ctx, ids) => ids.flatMap((id) => solidsOf(ctx, [id], 'body').map((so) => ctx.bbox(so)));
  lib.bodyCopies = (ctx, f, count, matrixOf) => {
    const groups = f.bodies.map((id) => ({ id, solids: solidsOf(ctx, [id], 'body') }));
    const tools = [], parts = [];
    const skip = activeSkips(f);   // 0.13 MW.5
    for (let i = 1; i < count; i++) {
      if (skip.has(i)) continue;
      const M4 = matrixOf(i);
      for (const g of groups) for (const so of g.solids) {
        let t;   // 0.16 MW.1306: with a size step M4 also scales; a size the kernel refuses is said on the step
        try { t = transformed(ctx, so, M4, `@${f.id}#${i}`); } catch (e) { if (!f.sizeStep && !f.sizeStep2) throw e; fail(tr('pattern.bounds.err.body_copy', { n: i })); }
        tools.push({ ...t, op: 'new' });
        parts.push({ ...t, id: `${g.id}@${f.id}#${i}` });
      }
    }
    hintAll(ctx, f, parts);
    return { tools };
  };

  // ---------------------------------------------------------------- path pattern
  /** Arc length along a wire (BRepAdaptor_CompCurve), by 8-point Gauss–Legendre on 24 pieces of every smooth stretch. */
  const GL = [[-0.9602898564975363, 0.1012285362903763], [-0.7966664774136267, 0.2223810344533745], [-0.5255324099163290, 0.3137066458778873], [-0.1834346424956498, 0.3626837833783620],
    [0.1834346424956498, 0.3626837833783620], [0.5255324099163290, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];
  function pathCurve(ctx, wire) {
    const { oc, T, H } = ctx;
    const cc = T(new oc.BRepAdaptor_CompCurve(wire, false));
    const t0 = cc.FirstParameter(), t1 = cc.LastParameter();
    const d1 = (t) => { const r = cc.EvalD1(t); const v = [r.D1.X(), r.D1.Y(), r.D1.Z()]; const p = H.xyz(r.Point); r.Point.delete(); r.D1.delete(); return { p, v }; };
    const speed = (t) => V.len(d1(t).v);
    let br = [t0, t1];
    try {
      const n = cc.NbIntervals(oc.GeomAbs_Shape.GeomAbs_C1);
      const arr = T(new oc.NCollection_Array1_double(1, n + 1));
      cc.Intervals(arr, oc.GeomAbs_Shape.GeomAbs_C1);
      br = []; for (let i = 1; i <= n + 1; i++) br.push(arr.Value(i));
    } catch { br = [t0, t1]; }
    const knots = [], cum = [0];
    for (let k = 0; k < br.length - 1; k++) for (let j = 0; j < 24; j++) knots.push(br[k] + (br[k + 1] - br[k]) * j / 24);
    knots.push(t1);
    const seg = (a, b) => { let s = 0; const h = (b - a) / 2, m = (a + b) / 2; for (const [x, w] of GL) s += w * speed(m + h * x); return s * h; };
    for (let i = 0; i < knots.length - 1; i++) cum.push(cum[i] + seg(knots[i], knots[i + 1]));
    const L = cum[cum.length - 1];
    /** the parameter at arc length s (Newton inside its piece, bisection-guarded) */
    const paramAt = (s) => {
      s = Math.max(0, Math.min(L, s));
      let i = cum.findIndex((c) => c > s) - 1;
      if (i < 0) i = knots.length - 2;
      let a = knots[i], b = knots[i + 1], lo = a, hi = b, t = a + (b - a) * ((s - cum[i]) / Math.max(1e-300, cum[i + 1] - cum[i]));
      for (let it = 0; it < 60; it++) {
        const f0 = cum[i] + seg(a, t) - s;
        if (Math.abs(f0) < 1e-13 * Math.max(1, L)) break;
        if (f0 > 0) hi = t; else lo = t;
        let tn = t - f0 / Math.max(1e-300, speed(t));
        if (!(tn > lo && tn < hi)) tn = (lo + hi) / 2;
        t = tn;
      }
      return t;
    };
    /** the arc length of the path point nearest p: sampled, then the root of (C(s) − p)·C'(s) bisected */
    const nearestS = (p) => {
      let best = 0, bd = Infinity;
      const n = (knots.length - 1) * 8;
      const sAt = (k) => (L * k) / n;
      for (let k = 0; k <= n; k++) { const q = d1(paramAt(sAt(k))).p; const d = V.len(V.sub(q, p)); if (d < bd) { bd = d; best = k; } }
      const g = (s) => { const r = d1(paramAt(s)); return V.dot(V.sub(r.p, p), r.v); };
      const pick = (lo, hi) => {
        let glo = g(lo); const ghi = g(hi);
        if (glo > 0 || ghi < 0) return null;   // no minimum inside
        for (let it = 0; it < 200 && hi - lo > 1e-15 * Math.max(1, L); it++) { const m = (lo + hi) / 2, gm = g(m); if (gm < 0) { lo = m; glo = gm; } else hi = m; }
        return (lo + hi) / 2;
      };
      const cands = [pick(sAt(Math.max(0, best - 1)), sAt(best)), pick(sAt(best), sAt(Math.min(n, best + 1))), sAt(best)].filter((x) => x !== null);
      return cands.reduce((a, b) => (V.len(V.sub(d1(paramAt(b)).p, p)) < V.len(V.sub(d1(paramAt(a)).p, p)) - 1e-15 ? b : a));
    };
    const at = (s) => { const r = d1(paramAt(s)); return { p: r.p, t: V.norm(r.v) }; };
    return { L, at, nearestS };
  }
  lib.pathCurve = pathCurve;

  FEATURES.pathpattern = (f, ctx) => {
    const { H } = ctx;
    const useBodies = f.bodies && f.bodies.length;
    if (!useBodies && !f.seeds.length) fail(tr('model.brep_bodies.path.pick_seeds'));
    let path, pc;
    if (PJ.hasJoined(f.path)) { pc = PJ.joinedPath(ctx.part, f.path); if (pc.error) fail(pc.error); path = pc; }   // 0.15: a Surfaces curve
    else { path = lib.pathWire(ctx, f.path, 'path'); pc = pathCurve(ctx, path.wire); }
    if (!(pc.L > 1e-9)) fail(tr('model.brep_bodies.path.no_length'));
    // what is copied, and where it sits now (the centre of its box picks the start along the path)
    let seedShapes = [];
    let tools = [];
    if (useBodies) seedShapes = solidsOf(ctx, f.bodies, 'body');
    else {
      for (const id of f.seeds) {
        const g = ctx.part.features.find((x) => x.id === id);
        const t = ctx.tools.get(id);
        if (g && ['fillet', 'chamfer', 'shell', 'draft'].includes(g.type)) fail(tr('model.brep_bodies.path.not_copyable', { name: g.name }));
        if (!t) fail(g ? tr('model.brep_bodies.path.no_solid', { name: g.name }) : tr('model.brep_bodies.path.no_solid_any'));
        tools.push(...t);
      }
      seedShapes = tools.map((t) => t.shape);
    }
    const bb = ctx.bbox(compound(ctx, seedShapes.flatMap((s) => H.explore(s, 'SOLID'))));
    const centre = V.mul(V.add(bb.min, bb.max), 0.5);
    const s0 = pc.nearestS(centre);
    const st = BD.pathStations({ L: pc.L, s0, closed: path.closed, count: f.count, spacing: f.spacing, d: f.d, reverse: f.reverse, pointAt: (s) => pc.at(s).p });
    if (st.error) fail(st.error);
    const base = pc.at(s0);
    // the turn of each copy: the tangent carried along the path without twisting (exact for flat paths)
    const dir = f.reverse ? -1 : 1;
    const turns = [];
    const offs = st.map((x) => { let o = (x - s0) * dir; if (path.closed) o = ((o % pc.L) + pc.L) % pc.L; return Math.abs(o); });
    let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], tPrev = base.t, walked = 0;
    for (let i = 0; i < st.length; i++) {
      if (f.orient !== 'path' || i === 0) { turns.push(R); continue; }
      const dist = offs[i] - walked;
      const n = Math.max(1, Math.ceil(dist / (pc.L / 2000)));
      for (let k = 1; k <= n; k++) {
        let s = s0 + dir * (walked + dist * k / n);
        if (path.closed) s = ((s % pc.L) + pc.L) % pc.L;
        const t = pc.at(s).t;
        R = BD.mat3Mul(BD.minimalRotation(tPrev, t), R);
        tPrev = t;
      }
      walked = offs[i];
      turns.push(R);
    }
    const matrixOf = movedAt(f, (i) => BD.rigid(turns[i], base.p, V.sub(pc.at(st[i]).p, base.p)), (i) => straightFrame(V.mul(pc.at(st[i]).t, dir)));
    if (useBodies) return lib.bodyCopies(ctx, f, f.count, matrixOf);
    const out = [];
    const skipP = activeSkips(f);   // 0.14 MW.540: copies of a Path pattern left out (bodies: lib.bodyCopies)
    for (let i = 1; i < f.count; i++) {
      if (skipP.has(i)) continue;
      const M4 = matrixOf(i);
      for (const t of tools) {
        const { oc, T } = ctx;
        const tr = T(new oc.BRepBuilderAPI_Transform(t.shape, ctx.H.trsf(M4), false, false));
        const shape = T(tr.Shape());
        const names = new SMap(H.hash);
        for (const [fc, nm] of t.names.entries()) { const m = T(tr.ModifiedShape(fc)); if (!m.IsNull()) names.set(m, `${nm}@${f.id}#${i}`); }
        out.push({ shape, op: t.op, names });
      }
    }
    return { tools: out };
  };
}
