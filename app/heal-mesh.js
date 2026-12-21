/* SPDX-License-Identifier: Apache-2.0 */
/**
 * heal-mesh.js — 0.16 MW.1086: the Heal step on the mesh kernel. Reads the body as it comes in, runs geom-heal.js and builds the
 * healed solid again. Every triangle that is still there keeps the tool (feature) and face number it had, matched by its three
 * corners; faces the heal made or joined (a filled opening, a collapsed sliver's neighbours) take the first tool's number and a new
 * face number, so a later step that picked a removed face reports the lost reference the usual way (checkRefs), and does not throw.
 * The report of the last build stays in info.report and is written to the step (f.report) by heal-ui.js / the history.
 */
import { healMesh } from './geom-heal.js';
import { weldIndex } from './geom-check.js';
import { t } from './i18n.js';

export function installHealMesh(FEATURES, { fail }) {
  FEATURES.heal = (f, ctx) => {
    if (!ctx.body) fail(t('heal.err.no_body'));
    const gm = ctx.body.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np, nt = gm.triVerts.length / 3;
    const P = new Float64Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = gm.vertProperties[i * np + k];
    const I = new Uint32Array(gm.triVerts);
    const r = healMesh({ positions: P, indices: I }, { loose: f.loose, sliver: f.sliver, flip: f.flip !== false, close: f.close !== false, join: f.join == null ? null : f.join });
    if (!r.ok) fail(t('heal.err.' + r.why, { n: r.openEdges || 0, share: Math.round((r.share || 0) * 100), limit: Number((r.limit || 0).toPrecision(4)) }));
    // each input triangle's tool and face number by its corners
    const key = (p, a, b, c) => [a, b, c].map((i) => p[i * 3].toFixed(5) + ',' + p[i * 3 + 1].toFixed(5) + ',' + p[i * 3 + 2].toFixed(5)).sort().join('|');
    const runOf = new Uint32Array(nt), runs = gm.runIndex, ids = gm.runOriginalID;
    for (let q = 0; q + 1 < runs.length; q++) for (let ti = runs[q] / 3; ti < runs[q + 1] / 3; ti++) runOf[ti] = ids[q];
    const hasFid = gm.faceID && gm.faceID.length === nt;
    const at = new Map();
    // a typed joining distance moves corners: the input is read through the same joining so its faces still match
    const jw = f.join != null ? weldIndex(P, I, f.join) : null, KP = jw ? jw.P : P, KI = jw ? jw.I : I;
    for (let ti = 0; ti < nt; ti++) at.set(key(KP, KI[ti * 3], KI[ti * 3 + 1], KI[ti * 3 + 2]), ti);
    const out = r.indices, n2 = out.length / 3;
    const order = [], run2 = new Uint32Array(n2), fid2 = new Uint32Array(n2);
    let fresh = 1; if (hasFid) for (let ti = 0; ti < nt; ti++) fresh = Math.max(fresh, gm.faceID[ti] + 1);
    for (let k = 0; k < n2; k++) {
      const ti = at.get(key(r.positions, out[k * 3], out[k * 3 + 1], out[k * 3 + 2]));
      run2[k] = ti === undefined ? ids[0] : runOf[ti];
      fid2[k] = ti === undefined ? fresh++ : (hasFid ? gm.faceID[ti] : 0);
      order.push(k);
    }
    order.sort((a, b) => run2[a] - run2[b] || a - b);
    const triVerts = new Uint32Array(n2 * 3), faceID = new Uint32Array(n2), runIndex = [], runOriginalID = [];
    order.forEach((ti, k) => {
      for (let q = 0; q < 3; q++) triVerts[k * 3 + q] = out[ti * 3 + q];
      faceID[k] = fid2[ti];
      if (!runOriginalID.length || runOriginalID[runOriginalID.length - 1] !== run2[ti]) { runIndex.push(k * 3); runOriginalID.push(run2[ti]); }
    });
    runIndex.push(n2 * 3);
    let m;
    try {
      m = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(r.positions), triVerts, runIndex: Uint32Array.from(runIndex), runOriginalID: Uint32Array.from(runOriginalID), ...(hasFid ? { faceID } : {}) })));
    } catch { fail(t('heal.err.build')); }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('heal.err.build'));
    f.report = { ...r.report };   // kept with the step (saved with the part)
    return { body: m, info: { report: r.report } };
  };
}
