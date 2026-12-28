/* SPDX-License-Identifier: Apache-2.0 */
/**
 * copy-faces.js — 0.16 MW.1583: Move face with Copy (DOM-free; the mesh kernel). The picked faces give their "feature solid"
 * (pattern-faces.js: what a hole cuts or a boss adds); one copy of it, turned about its middle and then moved (moveface.js
 * copyMatrix), is cut from or added to the same body. The original stays. The copy must lie wholly on the body as the original
 * does and may not overlap it; otherwise the step is refused and nothing changes.
 * The result carries what the panel and the view need to draw and drag the copy: info.copiedFaces { faces, center, sit (the normal
 * of the flat face the shape sits on, or null), ghost: [{ op, positions, indices }] }. A refusal carries it too (error.info).
 */
import { featureSolid, copyCheck, FIT_SHARE } from './pattern-faces.js';
import { copyMatrix, copyAxis } from './moveface.js';
import { copyWords } from './copy-faces-words.js';
import * as MF from './meshfaces.js';

/** The normal of the flat face the shape sits on: of its feet, the one that looks most along +Z, else +Y, else +X. */
export function sitNormal(feet) {
  const rank = (n) => [2, 1, 0].map((k) => Math.round(n[k] * 1e6));
  const after = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
  return feet.length ? [...feet.map((f) => f.n)].sort(after)[0].map((v) => (Math.abs(v) < 1e-9 ? 0 : v)) : null;
}

function ghostOf(p) {
  const gm = p.m.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np, positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = gm.vertProperties[i * np + k];
  return { op: p.op, positions, indices: new Uint32Array(gm.triVerts) };
}

export function copyStep(f, ctx, { fail, bodyFaces }) {
  const sol = featureSolid(f, ctx, { fail, bodyFaces });
  const center = [0, 1, 2].map((k) => (Math.min(...sol.boxes.map((b) => b.min[k])) + Math.max(...sol.boxes.map((b) => b.max[k]))) / 2);
  const sit = sitNormal(sol.feet);
  const info = { copiedFaces: { faces: sol.faces, center, sit, ghost: sol.parts.map(ghostOf) } };
  const still = !f.x && !f.y && !f.z && !f.angle;
  if (still) return { info, warning: copyWords('moveface.copy.still') };
  try {
    const dir = copyAxis(f, sit);
    if (f.angle && !dir) fail(copyWords('moveface.copy.err.no_face'));
    const M4 = copyMatrix(f, center, dir);
    const moved = sol.parts.map((p) => ({ m: ctx.T(p.m.transform(M4)), op: p.op, surfs: p.surfs }));
    for (const a of moved) for (const b of sol.parts) {
      const tiny = Math.min(a.m.volume(), b.m.volume()) * (1 - FIT_SHARE) * 0.01;
      if (ctx.T(a.m.intersect(b.m)).volume() > tiny) fail(copyWords('moveface.copy.err.overlap'));
    }
    // how much of a copied hollow is in material
    let missed = 0, partly = 0;
    for (const p of moved) if (p.op === 'cut') {
      const v = p.m.volume(), got = ctx.T(p.m.intersect(ctx.body)).volume();
      if (got < (1 - FIT_SHARE) * v) missed++; else if (got < FIT_SHARE * v) partly++;
    }
    const check = copyCheck(sol, ctx), why = check(M4);
    if (missed === moved.length || (why === 'foot' && check.onNothing(M4))) fail(copyWords('moveface.copy.err.off'));
    if (missed || partly || why) fail(copyWords('moveface.copy.err.partly'));
    return { info, tools: moved.map((p) => ({ m: p.m, op: p.op, surfs: MF.moveSurfs(p.surfs, M4, `@${f.id}#c`) })) };
  } catch (e) { e.info = info; throw e; }
}
