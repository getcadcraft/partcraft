/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * edge-run.js: the pieces one picked edge carries on into, for Fillet and Chamfer (MW.817; DOM-free, both kernels).
 *
 *   edgeRun(build, ei) → [{ i, swapped }]   the picked edge first, then every piece it carries on into. `swapped`: the piece's
 *     faces[1] (names sorted) is the side the picked edge's faces[0] is (two-distance and angle chamfers keep their side).
 *   build = a named build ({ faces, edges }); an edge is straight ('line') or a piece of a circle ('circle', with circ).
 *
 * A piece carries on when it is
 *   - straight, on the same line, between the same two planes: touching, or further along the same two faces (an edge a notch
 *     or a hole has cut in two);
 *   - tangent: it starts where the other ends, goes on in the same direction and shares the flat face (a line into an arc).
 * Full circles have no ends and carry on into nothing. `can(i)` (optional) says which pieces the caller can take; the run does
 * not go into or past one it cannot.
 */
import * as V from './vec.js';

const plane = (build, name) => { const f = build.faces.find((x) => x.name === name); return f?.type === 'plane' ? f : null; };
const same = (a, b) => V.len(V.sub(a, b)) <= 1e-4 * Math.max(1, V.len(a));

/** Are two faces the same side: one name, or two flat faces in one plane facing the same way. */
function sameSide(build, a, b) {
  if (a === b) return true;
  const p = plane(build, a), q = plane(build, b);
  return !!p && !!q && V.dot(p.n, q.n) > 1 - 1e-7 && Math.abs(V.dot(V.sub(q.o, p.o), p.n)) <= 1e-4 * Math.max(1, V.len(p.o));
}

const closed = (e) => same(e.a, e.b);
const usable = (e) => (e.type === 'line' || (e.type === 'circle' && !!e.circ)) && !closed(e);

/** The unit direction leading from the end `p` into the piece. */
function into(e, p) {
  const other = same(e.a, p) ? e.b : e.a;
  if (e.type === 'line') return V.norm(V.sub(other, p));
  const t = V.norm(V.cross(e.circ.n, V.sub(p, e.circ.c)));
  return V.dot(V.sub(e.at, p), t) < 0 ? V.mul(t, -1) : t;
}

/** How `q` carries on from `p`: false (not at all) or { swapped }. */
function follows(build, p, q) {
  const [a, b] = p.faces, [c, d] = q.faces;
  const pair = (test) => (test(a, c) && test(b, d) ? { swapped: false } : test(a, d) && test(b, c) ? { swapped: true } : null);
  const straight = p.type === 'line' && q.type === 'line';
  if (straight) {
    const dir = V.norm(V.sub(p.b, p.a)), tol = 1e-4 * Math.max(1, V.len(p.a));
    const off = (x) => { const w = V.sub(x, p.a); return V.len(V.sub(w, V.mul(dir, V.dot(w, dir)))); };
    if (off(q.a) <= tol && off(q.b) <= tol) {
      if (p.key === q.key) return { swapped: false };
      const touch = [p.a, p.b].some((x) => [q.a, q.b].some((y) => same(x, y)));
      return (touch && pair((x, y) => sameSide(build, x, y))) || false;
    }
    return false;
  }
  for (const x of [p.a, p.b]) {
    if (![q.a, q.b].some((y) => same(x, y))) continue;
    if (V.dot(into(p, x), into(q, x)) > -0.9995) continue;
    // the flat face both lie on says which side is which
    for (const [i, m] of p.faces.entries()) for (const [j, n] of q.faces.entries()) if (plane(build, m) && plane(build, n) && sameSide(build, m, n)) return { swapped: i !== j };
  }
  return false;
}

/** Does the edge carry on tangentially at both of its ends (the mesh kernel builds an arc only then). */
export function runsOn(build, ei) {
  const e = build.edges[ei];
  if (!e || !usable(e)) return false;
  return [e.a, e.b].every((x) => build.edges.some((q, i) => i !== ei && usable(q) && [q.a, q.b].some((y) => same(x, y)) && !!follows(build, e, q) && V.dot(into(e, x), into(q, x)) < -0.9995));
}

export function edgeRun(build, ei, can = () => true) {
  const first = build.edges[ei], out = [{ i: ei, swapped: false }];
  if (!first || !usable(first)) return out;
  const seen = new Set([ei]);
  for (let k = 0; k < out.length; k++) {
    const p = build.edges[out[k].i];
    build.edges.forEach((q, i) => {
      if (seen.has(i) || !usable(q) || q.faces[0] === q.faces[1]) return;
      const f = follows(build, p, q);
      if (!f || !can(i)) return;
      seen.add(i);
      out.push({ i, swapped: out[k].swapped !== f.swapped });
    });
  }
  return out;
}
