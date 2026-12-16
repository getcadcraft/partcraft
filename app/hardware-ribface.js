/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hardware-ribface.js — ORS4.29: do a standoff's ribs stay on the flat face under them? (DOM-free, reads a triangle mesh, 64-bit)
 *
 * The face is the set of triangles of the body that lie in the standoff's plane and face the way the boss is built. Its outline is the edges used by
 * one of those triangles only; per connected piece the loop of largest area is the outer edge and every other loop is a hole. A rib's foot is the
 * rectangle from the boss wall to the end of its reach, as wide as the rib's thickness at the foot. When no such face is under the boss (a plane
 * off the part, or buried in it) there is nothing to read and nothing is refused.
 */
const EPS = 1e-4;   // mm: the mesh holds positions in 32-bit, so touching an edge exactly is not crossing it

const area = (loop) => { let a = 0; for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

function inLoop(p, loop) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

/** Distance from p to the segment a b. */
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const k = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy);
}

/** The faces in the plane: [{ outer, holes, tris }] in plane coordinates. */
export function planeFaces(mesh, frame, up) {
  const np = mesh.numProp, P = mesh.vertProperties, I = mesh.triVerts, { o, x, y, n } = frame;
  const uvd = (i) => {
    const w0 = P[i * np] - o[0], w1 = P[i * np + 1] - o[1], w2 = P[i * np + 2] - o[2];
    return [w0 * x[0] + w1 * x[1] + w2 * x[2], w0 * y[0] + w1 * y[1] + w2 * y[2], w0 * n[0] + w1 * n[1] + w2 * n[2]];
  };
  const ids = new Map(), pts = [], tris = [];
  const id = (p) => { const k = p[0] + ',' + p[1] + ',' + p[2]; let v = ids.get(k); if (v === undefined) { v = pts.length; ids.set(k, v); pts.push(p); } return v; };
  for (let i = 0; i < I.length; i += 3) {
    const a = uvd(I[i]), b = uvd(I[i + 1]), c = uvd(I[i + 2]);
    if (Math.abs(a[2]) > EPS || Math.abs(b[2]) > EPS || Math.abs(c[2]) > EPS) continue;
    // the triangle's normal along the plane's: (b - a) × (c - a) in the plane (x, y, n is right-handed)
    if (((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * up <= 0) continue;
    tris.push([id(a), id(b), id(c)]);
  }
  const par = pts.map((_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const edges = new Set();
  for (const [a, b, c] of tris) { par[find(a)] = find(b); par[find(b)] = find(c); edges.add(a + ' ' + b); edges.add(b + ' ' + c); edges.add(c + ' ' + a); }
  const faces = new Map();
  const face = (v) => { const r = find(v); if (!faces.has(r)) faces.set(r, { tris: [], next: new Map() }); return faces.get(r); };
  for (const tri of tris) {
    const f = face(tri[0]);
    f.tris.push(tri.map((v) => pts[v]));
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      if (!edges.has(b + ' ' + a)) { if (!f.next.has(a)) f.next.set(a, []); f.next.get(a).push(b); }
    }
  }
  return [...faces.values()].map((f) => {
    const loops = [];
    for (const start of f.next.keys()) {
      while (f.next.get(start)?.length) {
        const loop = [];
        let v = start;
        do { loop.push(pts[v]); v = f.next.get(v)?.pop(); } while (v !== undefined && v !== start);
        loops.push(loop);
      }
    }
    loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
    return { outer: loops[0] || [], holes: loops.slice(1), tris: f.tris };
  });
}

/** The part of the segment a b inside the box, as [k0, k1] of its length, or null (Liang-Barsky). */
function clip(a, b, x0, x1, y0, y1) {
  let k0 = 0, k1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-d[0], a[0] - x0], [d[0], x1 - a[0]], [-d[1], a[1] - y0], [d[1], y1 - a[1]]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const k = q / p;
    if (p < 0) { if (k > k1) return null; if (k > k0) k0 = k; } else { if (k < k0) return null; if (k < k1) k1 = k; }
  }
  return [k0, k1];
}

/**
 * ribs: { at: [u, v], angle (° of the standoff), ribs, ribAngle, from, to (mm from the axis), width, boss (circumradius) }
 * → null, or { kind: 'edge' | 'hole', rib (1-based), max (the reach past the boss that would still fit; 0 = none) } for the first rib that does not fit.
 */
export function ribFaceProblem(mesh, frame, up, r) {
  const c = r.at;
  const touches = (face, rad) => face.tris.some((t) => (inLoop(c, t)) || t.some((p, i) => segDist(c, p, t[(i + 1) % 3]) <= rad));
  // the face the boss stands on: one its foot touches, or one with a hole round its middle that a rib's reach can cross
  const faces = planeFaces(mesh, frame, up).filter((f) => touches(f, r.boss) || (f.holes.some((h) => inLoop(c, h)) && touches(f, r.to)));
  if (!faces.length) return null;
  const onFace = (p) => faces.some((f) => inLoop(p, f.outer) && !f.holes.some((h) => inLoop(p, h)));
  for (let i = 0; i < r.ribs; i++) {
    const a = (r.angle + r.ribAngle + 360 * i / r.ribs) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const local = (p) => [(p[0] - c[0]) * ca + (p[1] - c[1]) * sa, -(p[0] - c[0]) * sa + (p[1] - c[1]) * ca];
    let near = Infinity, kind = null;
    for (const f of faces) {
      for (const [loop, what] of [[f.outer, 'edge'], ...f.holes.map((h) => [h, 'hole'])]) {
        for (let j = 0; j < loop.length; j++) {
          const p = local(loop[j]), q = local(loop[(j + 1) % loop.length]);
          const k = clip(p, q, r.from + EPS, r.to - EPS, -r.width / 2 + EPS, r.width / 2 - EPS);
          if (!k) continue;
          const s = Math.min(p[0] + k[0] * (q[0] - p[0]), p[0] + k[1] * (q[0] - p[0]));
          if (s < near) { near = s; kind = what; }
        }
      }
    }
    if (!kind) {   // no edge inside the foot: it is wholly on the face or wholly off it
      const m = (r.from + r.to) / 2, mid = [c[0] + m * ca, c[1] + m * sa];
      if (onFace(mid)) continue;
      kind = faces.some((f) => f.holes.some((h) => inLoop(mid, h))) ? 'hole' : 'edge';
      near = r.from;
    }
    return { kind: kind === 'hole' ? 'over_hole' : 'off_face', rib: i + 1, max: near - r.boss };
  }
  return null;
}
