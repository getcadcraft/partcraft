/* SPDX-License-Identifier: Apache-2.0 */
/**
 * moveface-whole.js — 0.16 MW.1672: Move face on a whole hole, pocket or boss (DOM-free; the mesh kernel). When the picked faces make
 * up whole shapes (pattern-faces.js featureSolid, as Copy uses) and the move lies in the plane of the faces they sit on, nothing is
 * warped: the body is healed as Defeature heals it and each shape is cut or added again at the new place, so a hole stays round and
 * the result does not depend on how far it goes. The place must be on the body as Copy's must; lying over the old place is fine.
 * `follow` comes in with the tools: importing it from moveface-mesh.js would be a cycle, which the Exact Solids loader refuses.
 */
import { featureSolid, copyCheck, FIT_SHARE } from './pattern-faces.js';
import { fullRound } from './resizehole-mesh.js';
import * as MF from './meshfaces.js';
import * as V from './vec.js';
import { findFace } from './brep.js';
import { vecWords } from './moveface-words.js';

const MIN_FLAT = 3;   // flat faces alone are a shape only from three on (a through pocket); one or two are just walls

/** The feature solid of the picked faces when they are whole shapes, else null. Nothing is said: the caller warps instead. */
function wholeShape(f, ctx, list, tools) {
  const B = list[0].B, picked = new Set(list.map((x) => x.fi));
  const round = list.some((x) => !x.n);
  if (!round && list.length < MIN_FLAT) return null;
  // a part of a round (a fillet, a rounded corner) is never a shape of its own
  if (list.some((x) => B.faces[x.fi].type === 'cylinder' && !fullRound(B.faces, { positions: x.Pp, indices: x.I, triFace: B.triFace }, x.fi))) return null;
  const g = { id: f.id, type: 'moveface', faces: f.faces, apart: true, whole: round };
  let sol;
  try { sol = featureSolid(g, ctx, tools); }
  catch (e) { if (e?.constructor?.name !== 'FeatureError') throw e; return null; }
  // a round face picks its floor or top along with it, never another round one (one wall of a counterbore alone is warped)
  if (sol.set.some((i) => !picked.has(i) && sol.body.faces[i].type !== 'plane')) return null;
  return sol.feet.length && list.every((x) => findFace(B.faces, x.ref) === x.fi) ? sol : null;
}

/** A shape with a round face moved off the face it sits on (a post up, a blind hole deeper): where it is attached stays, the rest of
 *  the shape moves, so it gets longer or shorter instead of dragging the face it sits on. A through hole has nothing else to move and
 *  is left to the plain warp. Changes which points the warp takes. */
function stretch(sol, list, u) {
  if (!list.some((x) => !x.n) || !sol.feet.some((c) => Math.abs(V.dot(V.norm(c.n), u)) > 1 - 1e-6)) return;
  const { B, I, nt } = list[0], shape = new Set(sol.set), inside = new Set(), outside = new Set();
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) (shape.has(B.triFace[ti]) ? inside : outside).add(I[ti * 3 + k]);
  const free = [...inside].filter((i) => !outside.has(i));
  if (!free.length) return;
  for (const x of list) x.onFace = new Set([...x.onFace].filter((i) => !outside.has(i)));
  for (const i of free) list[0].onFace.add(i);
}

/** The step done as a whole shape → its result (null on a dry run), or undefined when this way does not apply. */
export function wholeMove(f, ctx, list, move, tools, dry) {
  const { fail, follow } = tools, dist = V.len(move), u = V.norm(move);
  const sol = wholeShape(f, ctx, list, tools);
  if (!sol) return undefined;
  if (!sol.feet.every((c) => Math.abs(V.dot(V.norm(c.n), u)) < 1e-6)) { stretch(sol, list, u); return undefined; }
  const M4 = V.translation(move), before = ctx.body.volume(), healed = sol.healed;
  const moved = sol.parts.map((p) => ({ m: ctx.T(p.m.transform(M4)), op: p.op, surfs: MF.moveSurfs(p.surfs, M4, '') }));
  // checked against the healed body: the old place is gone, so lying over it is fine
  const hm = healed.getMesh(), np = hm.numProp, positions = new Float64Array(hm.vertProperties.length / np * 3);
  for (let i = 0; i < positions.length / 3; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = hm.vertProperties[i * np + k];
  const held = ctx.body;
  let missed = 0, partly = 0, why = null, nothing = false;
  try {
    ctx.body = healed;
    for (const p of moved) if (p.op === 'cut') {
      const v = p.m.volume(), got = ctx.T(p.m.intersect(healed)).volume();
      if (got < (1 - FIT_SHARE) * v) missed++; else if (got < FIT_SHARE * v) partly++;
    }
    const check = copyCheck({ ...sol, body: { mesh: { positions, indices: hm.triVerts } } }, ctx, { standOut: true });   // a boss stands out of the healed body
    why = check(M4);
    nothing = why === 'foot' && check.onNothing(M4);
  } finally { ctx.body = held; }
  if (missed === moved.length || nothing) fail(vecWords('moveface.vec.err.off'));
  if (missed || partly || why) fail(vecWords('moveface.vec.err.partly'));
  let body = healed;
  for (const p of moved) body = ctx.T(p.op === 'cut' ? body.subtract(p.m) : body.add(p.m));
  if (body.status() !== 'NoError' || body.isEmpty() || !(body.volume() > 0)) fail(vecWords('moveface.vec.err.partly'));
  if (dry) return null;
  for (const i of sol.set) {   // sketches on a face of the shape go with it
    const fc = sol.body.faces[i];
    if (fc.type === 'plane' && fc.name && sol.body.faces.every((o, j) => o.name !== fc.name || sol.set.includes(j))) follow(ctx, fc.name, (fr) => ({ ...fr, o: V.add(fr.o, move) }));
  }
  const last = list[list.length - 1], isVecStep = !!f.dir?.v;
  return {
    body: healed, tools: moved,
    info: { movedFace: { face: last.ref.name, faces: list.map((x) => x.ref.name), ...(isVecStep ? { v: [...f.dir.v] } : {}), beside: [], whole: sol.set.length, distance: isVecStep ? dist : f.distance, dir: isVecStep || f.distance >= 0 ? u : V.mul(u, -1), at: V.add(last.cen, move), volume0: before, volume: body.volume(), checked: true } },
  };
}
