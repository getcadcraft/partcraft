/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-step.js — a STEP file written from the solids of an Exact Solids build (krn-build.js). DOM-free: the add-on's worker
 * (krn-worker.js) and the command line (tools/partcraft-cli) write the same file from it.
 *
 *   stepOfBuild(K, r, { name, body, skip }) → Promise<{ ok, text, method, curves, engine, fitted, edgeDev, fittedEdges, solids } | { ok: false, why, vars }>
 *     K: the contract as krn-build.js takes it (K.reg); r: buildExact's result (r.solids). The handles made here are freed here;
 *     the build's own are the caller's (freeBuild).
 */
import { Y_TO_Z } from './brep.js';
import { rowMajor } from './krn-tools.js';
import { FEATURE_LABELS } from './part.js';

/** MW.1508: must the file hold a linked body? It is not among the exact solids, so the caller's own writer makes the file, with every body. */
export const linkedLeft = (r, skip = []) => (r.linked || []).some((id) => !skip.includes(id));

export async function stepOfBuild(K, r, { name = 'Part', body = null, skip = [], motion = null, motions = null } = {}) {   // motion / motions[body id] (MW.1603): the print check's turn, instead of Y up → Z up
  const made = [];
  const E = K.reg.get('nurbs');
  try {
    if (!body && linkedLeft(r, skip)) return { ok: false, why: 'feature_type', vars: { label: FEATURE_LABELS.import } };
    const list = (r.solids || []).filter((x) => (!body || x.id === body) && !skip.includes(x.id));
    if (!list.length) return { ok: false, why: 'no_body', vars: {} };
    const ups = [];
    for (const sd of list) {
      let h = sd.handle;
      // a body held by the smlib engine crosses as exact topology; its fitted edges (mitred fillet corners) cross as fitted
      // curves with their measured distance from their faces, and the file then says so (curves: 'fitted'), never 'exact'
      if (sd.engine !== 'nurbs') { h = (await K.reg.transfer(h, 'nurbs', { prefer: ['krn.nurbs'] })).solid; made.push(h); }
      // the file is Z up, as PartCraft's other STEP writers make it: the contract's transform (exact on the records)
      const up = E.transform(h, rowMajor(motions?.[sd.id] || motion || Y_TO_Z), { measure: false }).solid;
      made.push(up); ups.push(up);
    }
    const s = E.toStep(ups, { name });
    const curves = s.solids.map((x) => x.curves);
    if (!s.solids.every((x) => x.closed) || curves.includes('polyline')) return { ok: false, why: (s.solids.find((x) => !x.closed || x.curves === 'polyline') || {}).why || 'no_topology', vars: {} };
    const ms = ups.map((u) => E.measure(u));
    return { ok: true, text: s.text, method: s.method, curves, engine: list.some((x) => x.engine === 'smlib') ? 'smlib' : 'nurbs', fitted: curves.includes('fitted'), edgeDev: Math.max(0, ...ms.map((m) => m.edgeDev || 0)), fittedEdges: ms.reduce((a, m) => a + (m.fittedEdges || 0), 0), solids: ups.length };
  } finally { for (const h of made) { try { E.dispose(h); } catch { /* gone */ } } }
}
