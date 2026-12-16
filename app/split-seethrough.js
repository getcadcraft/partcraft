/* SPDX-License-Identifier: Apache-2.0 */
/**
 * split-seethrough.js — the See-through tick of Split (the body tool's panel and the Split for printing window), DOM-free.
 * While the tool is open the bodies being cut are drawn see-through. This only changes the LOOK handed to the view
 * (bodies.js bodyLook's shape): nothing in the part changes, so nothing is saved and there is no undo step, and what a person
 * made see-through by hand is still there afterwards.
 *
 *   splitCutIds(featureId, body, bodies) → ids of the bodies a Split cuts: its pieces; else the body it names; else all.
 *                                          Its own dowel bodies ('<split>:<n>') are connectors and stay solid.
 *   splitCutFaces(featureId, faces)      → indexes of the faces the cut made (names '<split>.cut:…')
 *   seeThroughLook(look, regen, ids)     → a new look with those bodies (ids null = the whole part) at SEE_OPACITY or thinner
 */
export const SEE_OPACITY = 0.3;

export function splitCutIds(featureId, body, bodies) {
  const all = (bodies || []).map((b) => b.id).filter((id) => !String(id).startsWith(featureId + ':'));
  const made = all.filter((id) => String(id).includes('@' + featureId + '#'));
  if (made.length) return made;
  return body && all.includes(body) ? [body] : all;
}

export const splitCutFaces = (featureId, faces) => (faces || []).flatMap((f, i) => (String(f?.name || '').startsWith(featureId + '.cut') ? [i] : []));

export function seeThroughLook(look, regen, ids) {
  const out = { clear: [], nopick: look?.nopick ?? null, noEdges: look?.noEdges ?? null, wire: look?.wire ?? null };
  if (ids === null || !regen?.faceBody) {
    const by = look?.clear?.find((c) => !c.faces && !c.tint);
    out.clear = [{ opacity: Math.min(by?.opacity ?? 1, SEE_OPACITY), faces: null }];
    return out;
  }
  const want = new Set(ids), cut = new Set();
  regen.faceBody.forEach((id, i) => { if (want.has(id)) cut.add(i); });
  const taken = new Set();
  for (const c of look?.clear || []) {
    // a tinted (reference) body keeps its own look; a plain see-through one is kept at its own opacity when that is thinner
    if (c.tint || (c.faces && c.opacity <= SEE_OPACITY)) { out.clear.push(c); if (c.faces) for (const f of c.faces) taken.add(f); continue; }
    const rest = c.faces && new Set([...c.faces].filter((f) => !cut.has(f)));
    if (rest?.size) out.clear.push({ ...c, faces: rest });
  }
  const mine = new Set([...cut].filter((f) => !taken.has(f)));
  if (mine.size) out.clear.push({ opacity: SEE_OPACITY, faces: mine });
  return out;
}

/** The cut planes of a bed grid as outlines round the box lo–hi (mm): [x, y, z, …] in pairs. planes: print-split.js gridPlanes. */
export function planeLines(lo, hi, planes, pad = 2) {
  const out = [];
  for (const p of planes || []) {
    const k = p.n.indexOf(1);
    if (k < 0) continue;
    const a = (k + 1) % 3, b = (k + 2) % 3;
    const at = (u, v) => { const q = [0, 0, 0]; q[k] = p.d; q[a] = u; q[b] = v; return q; };
    const A = at(lo[a] - pad, lo[b] - pad), B = at(hi[a] + pad, lo[b] - pad), C = at(hi[a] + pad, hi[b] + pad), D = at(lo[a] - pad, hi[b] + pad);
    out.push(...A, ...B, ...B, ...C, ...C, ...D, ...D, ...A);
  }
  return out;
}
