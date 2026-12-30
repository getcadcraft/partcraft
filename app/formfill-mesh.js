/* SPDX-License-Identifier: Apache-2.0 */
/**
 * formfill-mesh.js — MW.1689: the Form fill history step on the default mesh kernel (formfill.js does the geometry).
 * The step holds the cage, the held border points (`hold`), where the loop is (`rim` edge references, `on` a face
 * reference, or `sheet` the step of a surface body), `mode` and, for picked edges, `inner`: a face on the side taken.
 * It changes nothing until everything has worked, so a failed step hands the body on unchanged.
 */
import * as MF from './meshfaces.js';
import * as FF from './formfill.js';
import { crossingPoint, WallRefused } from './form-mesh.js';
import { refitFace } from './formface.js';   // MW.1730
import { ff } from './formfill-words.js';

/** The surface record of a face of the body as it is, under its own name. */
function surfFor(rec, i, stepId) {
  const name = rec.name || `${stepId}.rest:${i}`;   // i18n-ignore: a face name (identifier)
  let s;
  if (rec.type === 'plane' && rec.n) s = MF.plane(name, rec.n, rec.o);
  else if (rec.type === 'cylinder' && rec.axis) s = MF.cylinder(name, rec.axis.o, rec.axis.d, rec.r);
  else if (rec.surf?.type === 'sphere') s = MF.sphere(name, rec.surf.c, rec.surf.r);
  else if (rec.surf?.type === 'torus') s = MF.torus(name, rec.surf.c, rec.surf.d, rec.surf.R, rec.surf.r);
  else if (rec.surf?.type === 'cone') s = MF.cone(name, rec.surf.o, rec.surf.d, rec.surf.k);
  else s = MF.other(name);
  return { ...s, noSpread: true, ...(rec.was ? { was: [...rec.was] } : {}), ...(rec.split ? { split: true } : {}) };
}

/** A closed mesh as the part's body: one run for each feature the faces came from, so each face keeps its maker. */
function asBody(ctx, P, I, faceID, surfs, runOf, stepId, fail) {
  const nt = I.length / 3;
  const groups = new Map();
  for (let t = 0; t < nt; t++) { const k = runOf[faceID[t]] ?? stepId; let l = groups.get(k); if (!l) groups.set(k, l = []); l.push(t); }
  const tri = new Uint32Array(I.length), ids = new Uint32Array(nt), runIndex = [0], oids = [], owner = [];
  let n = 0;
  const first = ctx.M.Manifold.reserveIDs(groups.size);
  for (const [k, list] of groups) {
    for (const t of list) { tri.set([I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], n * 3); ids[n] = faceID[t]; n++; }
    runIndex.push(n * 3);
    owner.push(k);
    oids.push(first + oids.length);
  }
  let m;
  try {
    m = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(P), triVerts: tri, faceID: ids, runIndex: Uint32Array.from(runIndex), runOriginalID: Uint32Array.from(oids) })));
  } catch { fail(ff('formfill.err.join')); }
  if (m.status() !== 'NoError' || m.isEmpty() || !(m.volume() > 0)) fail(ff('formfill.err.join'));
  oids.forEach((oid, i) => { ctx.origin.set(oid, owner[i]); ctx.toolSurfs.set(oid, surfs); ctx.faceHints.set(oid, surfs.length); });
  ctx.body = m;
}

export function installFormfillMesh(FEATURES, { fail, bodyFaces, findFace, findEdge }) {
  FEATURES.formfill = (f, ctx) => {
    try { return step(f, ctx); } catch (e) {
      if (e instanceof FF.FillRefused || e instanceof WallRefused) fail(e.message, e.info);
      throw e;
    }
  };

  function step(f, ctx) {
    const names = f.cage.faces.map((_, c) => `${f.id}.face:${f.fids?.[c] ?? c}`);   // i18n-ignore: face names (identifiers)
    let B = null, L, on = null, face = -1;
    if (f.sheet) {
      on = ctx.sheets.get(f.sheet);
      if (!on) fail(ff('formfill.err.sheet_gone'));
      L = FF.rimLoop(on.S.P, on.S.I, { want: f.want });
    } else {
      if (!ctx.hasBody()) fail(ff('formfill.err.no_body'));
      B = bodyFaces(ctx);
      let spec;
      if (f.on) {
        const i = findFace(B.faces, f.on);
        if (i < 0) fail(ff('formfill.err.face_gone', { face: f.on.name }));
        spec = { face: i };
        face = i;
      } else {
        const edges = f.rim.map((ref) => {
          const i = findEdge(B.edges, ref);
          if (i < 0) fail(ff('formfill.err.edge_gone', { face: ref.faces.join(' / ') }));
          return i;
        });
        spec = { edges };
      }
      const inner = f.inner ? findFace(B.faces, f.inner) : -1;
      L = FF.findLoop(B, spec, { side: inner < 0 ? null : inner, want: f.want });
    }
    if (L.loop.sides !== f.sides) fail(ff('formfill.err.side_count', { n: L.loop.sides, was: f.sides }));
    // MW.1730: a form that follows its face fits the start again when the face changed and carries the sculpt
    const R = f.follow === 'face' && face >= 0 ? refitFace(B, face, L, f.cage, f.hold, f.start, f.sig) : null;
    const cage = R ? R.cage : FF.refit(f.cage, f.hold, L.loop);
    const S = FF.fillSurface(cage, f.hold, L.loop, f.level ?? null);
    const info = { cage, sides: L.loop.sides, smoothRim: S.smoothRim, tris: S.I.length / 3, ...(R ? { start: R.start, sig: R.sig } : {}) };
    const own = { f: { ...f, cage }, S, ids: f.fids || null };

    if (f.sheet) {   // the rim of a surface body: the two are stitched; closed all round, they are a solid
      const keep = { P: L.body.P, tris: L.body.tris, ids: L.body.tris.map((_, i) => on.S.triFace[L.body.tri[i]]) };
      const count = on.S.triFace.reduce((m, c) => Math.max(m, c), 0) + 1;
      const J = FF.joinSheet(keep, L.ids, L.loop, S, names, count);
      const otherNames = Array.from({ length: count }, (_, c) => `${f.sheet}.face:${on.ids?.[c] ?? c}`);   // i18n-ignore
      const surfs = [...otherNames, ...names].map((nm) => ({ ...MF.other(nm), noSpread: true }));
      if (J.closed) {
        if (FF.meshVolume(J.P, J.I) < 0) for (let k = 0; k < J.I.length; k += 3) { const x = J.I[k + 1]; J.I[k + 1] = J.I[k + 2]; J.I[k + 2] = x; }
        const runOf = surfs.map((_, i) => (i < count ? f.sheet : f.id));
        const before = ctx.hasBody() ? ctx.body : null;
        asBody(ctx, J.P, J.I, J.faceID, surfs, runOf, f.id, fail);
        if (before) ctx.body = ctx.T(before.add(ctx.body));
        ctx.sheets.delete(f.sheet);
        return { formfill: { ...info, result: 'replaced' } };
      }
      fail(ff('formfill.err.join'));
    }

    if (f.mode === 'sheet') {
      const cross = crossingPoint(S.P, S.I);
      if (cross) throw new FF.FillRefused('formfill.err.crosses', { x: +cross[0].toFixed(2), y: +cross[1].toFixed(2), z: +cross[2].toFixed(2) }, cross);
      ctx.sheets.set(f.id, own);
      return { formfill: { ...info, result: 'sheet' } };
    }

    // Replace: the kept triangles, each under its face's own name and maker
    const triFace = B.triFace;
    const surfs = B.faces.map((rec, i) => surfFor(rec, i, f.id));
    const loose = surfs.length;
    surfs.push({ ...MF.other(`${f.id}.rest`), noSpread: true });   // i18n-ignore: a face name (identifier)
    const base = surfs.length;
    surfs.push(...names.map((nm) => ({ ...MF.other(nm), noSpread: true })));
    const gm = B.gm, runs = gm.runIndex, oid = gm.runOriginalID, featureOfTri = new Array(gm.triVerts.length / 3);
    for (let r = 0; r + 1 < runs.length; r++) for (let t = runs[r] / 3; t < runs[r + 1] / 3; t++) featureOfTri[t] = ctx.origin.get(oid[r]);
    const keep = { P: L.body.P, tris: [], ids: [] }, runOf = surfs.map(() => null);
    for (const i of L.kept) {
      const src = L.body.tri[i], face = triFace[src] >= 0 ? triFace[src] : loose;
      keep.tris.push(L.body.tris[i]);
      keep.ids.push(face);
      runOf[face] ??= featureOfTri[src] ?? null;
    }
    for (let i = base; i < surfs.length; i++) runOf[i] = f.id;
    const J = FF.joinSheet(keep, L.ids, L.loop, S, names, base);
    if (!J.closed) fail(ff('formfill.err.join'));
    asBody(ctx, J.P, J.I, J.faceID, surfs, runOf, f.id, fail);
    return { formfill: { ...info, result: 'replaced' } };
  }
}
