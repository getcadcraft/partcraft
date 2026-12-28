/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-tangent.js (0.14 MW.161): tangent edges in drawing views, where a round runs smoothly into the face beside it.
 * DOM-free. A drawing says whether they are drawn: drawing.tangent ('thin' | 'on'; absent = not drawn) and, for one view,
 * layout[viewId].tangent ('off' | 'thin' | 'on'; absent = as the drawing). They never join a view's visible or hidden lines:
 * a view carries them apart (view.tangent), so a drawing that does not ask for them is composed exactly as before, and
 * nothing that reads a view's lines (snapping, "what changed") sees them.
 */
export const TANGENT_MODES = ['off', 'thin', 'on'];
/** The phantom line: one long dash, two short ones (mm on paper). */
export const PHANTOM = [8, 1.5, 1.5, 1.5, 1.5, 1.5];
export const TANGENT_WIDTH = 0.18;

/** How view `id` of drawing `d` draws tangent edges; MW.1272: of body (assembly: part) `body` when the view says so. */
export const tangentMode = (d, id, body = null) => (body !== null ? d?.layout?.[id]?.perBody?.[body]?.tangent : '') || d?.layout?.[id]?.tangent || d?.tangent || 'off';

/** MW.1272: does any view say something for a body of its own? Only then are the edges worked out body by body. */
export const asksPerBody = (d) => Object.values(d?.layout || {}).some((l) => l?.perBody && Object.keys(l.perBody).length);

/** MW.1136: does drawing `d` ask for tangent edges anywhere (its sheet setting or one view's)? Only then are they worked out. */
export const asksTangent = (d) => !!(d && ((d.tangent && d.tangent !== 'off') || Object.values(d.layout || {}).some((l) => (l?.tangent && l.tangent !== 'off') || Object.values(l?.perBody || {}).some((e) => e.tangent && e.tangent !== 'off'))));

/** MW.1131: are view `id`'s hidden (dashed) edges drawn? layout[id].hiddenEdges ('on'|'off') over drawing.hiddenEdges ('off'); absent = drawn. */
export const hiddenEdgesOn = (d, id, body = null) => ((body !== null ? d?.layout?.[id]?.perBody?.[body]?.hiddenEdges : '') || d?.layout?.[id]?.hiddenEdges || d?.hiddenEdges || 'on') !== 'off';

/**
 * The tangent edges of a mesh as 3D segments [[x1,y1,z1,x2,y2,z2]]: edges between two different faces of the part
 * (mesh.triFace) whose triangles meet at less than the sharp limit (info = drawing.js meshEdges(mesh)). Two flat faces are
 * never tangent to each other, so a flat face split by two features, and the facets of an imported mesh, give none.
 * A mesh with no faces (mesh.triFace) gives none.
 */
export function tangentSegments(mesh, info, owner = null) {   // owner (MW.1272): triangle → body id, kept on each segment as .body
  const F = mesh.triFace;
  if (!F) return [];
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const faces = new Map();   // face → { n: area-weighted normal, c: area-weighted centre, a: area, flat }
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  const tol = 1e-5 * Math.max(1e-9, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  for (let t = 0; t < nt; t++) {
    if (!(F[t] >= 0)) continue;
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], A = Math.hypot(n[0], n[1], n[2]);
    let f = faces.get(F[t]);
    if (!f) faces.set(F[t], f = { n: [0, 0, 0], c: [0, 0, 0], a: 0, flat: true });
    f.a += A;
    for (let k = 0; k < 3; k++) { f.n[k] += n[k]; f.c[k] += A * (P[a + k] + P[b + k] + P[c + k]) / 3; }
  }
  for (const f of faces.values()) {
    const l = Math.hypot(f.n[0], f.n[1], f.n[2]);
    // a face that closes on itself (a whole cylinder) sums to no direction: not flat
    if (!(l > 0.5 * f.a)) { f.flat = false; continue; }
    f.n = f.n.map((v) => v / l); f.c = f.c.map((v) => v / f.a);
  }
  for (let t = 0; t < nt; t++) {
    const f = F[t] >= 0 ? faces.get(F[t]) : null;
    if (!f || !f.flat) continue;
    for (let k = 0; k < 3; k++) {
      const p = I[t * 3 + k] * 3;
      if (Math.abs((P[p] - f.c[0]) * f.n[0] + (P[p + 1] - f.c[1]) * f.n[1] + (P[p + 2] - f.c[2]) * f.n[2]) > tol) { f.flat = false; break; }
    }
  }
  const out = [];
  for (const e of info.edges) {
    if (e.sharp || e.t2 < 0) continue;
    const a = F[e.t1], b = F[e.t2];
    if (!(a >= 0 && b >= 0) || a === b || (faces.get(a).flat && faces.get(b).flat)) continue;
    out.push(tagBody([P[e.a * 3], P[e.a * 3 + 1], P[e.a * 3 + 2], P[e.b * 3], P[e.b * 3 + 1], P[e.b * 3 + 2]], owner?.(e.t1)));
  }
  return out;
}

/** MW.1272: a segment with the id of its body (none: unchanged). */
export const tagBody = (s, body) => { if (body !== undefined && body !== null) s.body = body; return s; };

/** 3D segments cut to the half-space n·p <= d. */
export function clipSegments(segs, { n, d }) {
  const out = [];
  for (const s of segs) {
    const a = n[0] * s[0] + n[1] * s[1] + n[2] * s[2] - d, b = n[0] * s[3] + n[1] * s[4] + n[2] * s[5] - d;
    if (a <= 0 && b <= 0) { out.push(s); continue; }
    if (a > 0 && b > 0) continue;
    const k = a / (a - b), m = [0, 1, 2].map((i) => s[i] + (s[i + 3] - s[i]) * k);
    out.push(tagBody(a <= 0 ? [s[0], s[1], s[2], ...m] : [...m, s[3], s[4], s[5]], s.body));
  }
  return out;
}

/**
 * 2D segments put in running order, end to start, so a dash pattern runs on along a curve instead of starting again at
 * every short piece. → the same segments, some turned round.
 */
export function chainSegments(segs, tol = 1e-4) {
  const key = (x, y) => Math.round(x / tol) + ',' + Math.round(y / tol);
  const at = new Map();
  segs.forEach((s, i) => { for (const k of [key(s[0], s[1]), key(s[2], s[3])]) { const l = at.get(k); if (l) l.push(i); else at.set(k, [i]); } });
  const used = new Uint8Array(segs.length), out = [];
  const walk = (i, from) => {
    let k = from;
    while (i !== undefined) {
      used[i] = 1;
      const s = segs[i], forward = key(s[0], s[1]) === k;
      const q = forward ? [s[0], s[1], s[2], s[3]] : [s[2], s[3], s[0], s[1]];
      const last = out[out.length - 1];
      if (last && key(last[2], last[3]) === k) { q[0] = last[2]; q[1] = last[3]; }   // the same point, to the last bit
      out.push(q);
      k = key(forward ? s[2] : s[0], forward ? s[3] : s[1]);
      i = at.get(k).find((j) => !used[j]);
    }
  };
  // open chains from their ends first, then the closed ones
  segs.forEach((s, i) => { for (const k of [key(s[0], s[1]), key(s[2], s[3])]) if (!used[i] && at.get(k).length === 1) walk(i, k); });
  segs.forEach((s, i) => { if (!used[i]) walk(i, key(s[0], s[1])); });
  return out;
}

/** Chained segments (chainSegments) as polylines [[[x,y]…]]. */
export function polylines(segs) {
  const out = [];
  let cur = null;
  for (const s of segs) {
    const end = cur && cur[cur.length - 1];
    if (end && end[0] === s[0] && end[1] === s[1]) cur.push([s[2], s[3]]);
    else out.push(cur = [[s[0], s[1]], [s[2], s[3]]]);
  }
  return out;
}
