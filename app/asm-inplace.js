/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-inplace.js — 0.17 ORS4.31: a joint made where two parts already sit, parts that are the same, and colors to tell parts
 * apart. DOM-free.
 *
 *   fitJoint(asm, builds, world, type, a, b) → the values that leave B where it stands ({ angle, offset, ox?, oy?, dx?, dy?,
 *       slide?, slotDir? }), or null when that kind of joint cannot hold the two faces as they are
 *   flushFit(asm, builds, world, a, b, { level }) → 0.16 MW.1592: the planar joint's { angle, offset, dx, dy, mover } that brings the
 *       two flat faces together without sliding the moving part sideways, or null
 *   identicalParts(asm, builds) → [{ ids: [part id …], same: 'history' | 'shape' }]   groups of two or more parts
 *   partColors(asm) → Map(part id → '#rrggbb')
 */
import * as V from './vec.js';
import { jointChain, mateFrame, rigidInverse } from './assembly.js';

const TOL = 1e-6;
const near = (A, B) => A.every((v, i) => Math.abs(v - B[i]) <= (i >= 12 ? 1e-5 : TOL));

export function fitJoint(asm, builds, world, type, a, b, { level = false } = {}) {
  const at = (id) => world.get(id) || asm.instances.find((i) => i.id === id)?.place;
  const have = V.matMul(rigidInverse(at(a.inst)), at(b.inst));   // B's place in A's coordinates now
  return solve(jointChain(asm, builds, { type, a, b, angle: 0, offset: 0, level }), have, type);
}

/** Is the instance held: the fixed first part, or joined to it through joints? */
function held(asm, id) {
  const seen = new Set([asm.instances[0].id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const j of asm.joints) for (const [p, q] of [[j.a.inst, j.b.inst], [j.b.inst, j.a.inst]]) if (seen.has(p) && !seen.has(q)) { seen.add(q); grew = true; }
  }
  return seen.has(id);
}

/** The middle of the moving part's box: the point of it that must not slide. */
function partMiddle(build) {
  const box = build?.stats?.bbox;
  if (box) return [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2);
  const P = build?.mesh?.positions;
  if (!P?.length) return [0, 0, 0];
  const lo = [1e18, 1e18, 1e18], hi = [-1e18, -1e18, -1e18];
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  return lo.map((v, k) => (v + hi[k]) / 2);
}

/** MW.1592: an end as Flush uses it: the flat face alone, its own origin (a corner, a hole axis or a picked point is left out). */
export const faceEnd = (e) => ({ inst: e.inst, plane: e.plane, ...(e.center ? { center: true, ...(e.at ? { at: e.at } : {}) } : {}) });
/** MW.1592: can this end be Flush (a flat face, not a connector, a round face or a middle plane)? */
export const flatFaceEnd = (e) => !e.con && !e.plane2 && e.plane?.kind !== 'round' && e.origin?.at !== 'torus';   // MW.1756: a ring is no flat face

/** 0.16 MW.1592 Flush: the smallest turn that sets the moving face against the fixed one (or, Faces level, the same way), about an
 *  axis through the moving part's middle, then a move along the fixed face's normal only, until the two faces are on one plane.
 *  The second end moves unless it is already held and the first is not. Throws when a face is gone; null when it cannot be held. */
export function flushFit(asm, builds, world, a, b, { level = false } = {}) {
  const inst = (id) => asm.instances.find((i) => i.id === id);
  const at = (id) => world?.get(id) || inst(id).place;
  const frameOf = (e) => { const p = asm.parts[inst(e.inst).part]; return mateFrame(e, builds.get(inst(e.inst).part), p.part); };
  const mover = held(asm, b.inst) && !held(asm, a.inst) ? a : b, stays = mover === a ? b : a;
  const F = V.matMul(at(stays.inst), frameOf(stays)), M = V.matMul(at(mover.inst), frameOf(mover));
  const nf = V.norm(column(F, 2)), nm = V.norm(column(M, 2)), want = level ? nf : V.mul(nf, -1);
  const axis = V.cross(nm, want), sin = V.len(axis), cos = V.dot(nm, want);
  const pivot = V.applyMat(at(mover.inst), partMiddle(builds.get(inst(mover.inst).part)));
  let turn = null;
  if (sin > 1e-9) turn = V.rotationAbout(pivot, V.mul(axis, 1 / sin), Math.atan2(sin, cos) * 180 / Math.PI);
  else if (cos < 0) turn = V.rotationAbout(pivot, V.norm(column(F, 0)), 180);   // back to back: half a turn about the fixed face's x
  let moved = turn ? V.matMul(turn, at(mover.inst)) : at(mover.inst);
  const face = V.matMul(moved, frameOf(mover)), gap = V.dot(V.sub([face[12], face[13], face[14]], [F[12], F[13], F[14]]), nf);
  moved = V.matMul(V.translation(V.mul(nf, -gap)), moved);
  const worldA = mover === a ? moved : at(a.inst), worldB = mover === b ? moved : at(b.inst);
  const have = V.matMul(rigidInverse(worldA), worldB);
  const fit = solve(jointChain(asm, builds, { type: 'planar', a, b, angle: 0, offset: 0, level }), have, 'planar');
  return fit && { ...fit, mover: mover.inst };
}

/** Read the values back from the difference, then prove them by building the chain again. */
function solve(chain, have, type) {
  const at = (vals) => chain(vals);
  const Z = at({});
  if (type === 'ball' || type === 'tangent') return near(Z, have) ? { angle: 0, offset: 0 } : null;
  // probe the chain to learn FA's axes: how the pose moves for a unit of each translation value
  const unit = (key) => { const m = at({ [key]: 1 }); return [m[12] - Z[12], m[13] - Z[13], m[14] - Z[14]]; };
  const turned = at({ angle: 90 });
  const axis = rotationAxis(V.matMul(turned, rigidInverse(Z)));
  if (!axis) return null;
  const rel = V.matMul(have, rigidInverse(Z));
  const turn = rotationAngle(rel, axis);
  if (turn === null) return null;
  const angle = +turn.toFixed(9);
  const spun = at({ angle });
  const d = [have[12] - spun[12], have[13] - spun[13], have[14] - spun[14]];
  const out = { angle, offset: 0 };
  if (type === 'planar') { const x = unit('dx'), y = unit('dy'); out.dx = +V.dot(d, x).toFixed(9); out.dy = +V.dot(d, y).toFixed(9); }
  else if (type === 'pinslot') {
    const way = (dir) => { const m = at({ slide: 1, slotDir: dir }); return [m[12] - Z[12], m[13] - Z[13], m[14] - Z[14]]; };
    const x = way(0), y = way(90), dx = V.dot(d, x), dy = V.dot(d, y);
    out.slide = +Math.hypot(dx, dy).toFixed(9);
    out.slotDir = out.slide ? +(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(9) : 0;
  } else {
    const z = unit('offset');
    out.offset = +V.dot(d, z).toFixed(9);
    const x = at({ ox: 1 }), y = at({ oy: 1 });
    const ox = V.dot(d, [x[12] - Z[12], x[13] - Z[13], x[14] - Z[14]]), oy = V.dot(d, [y[12] - Z[12], y[13] - Z[13], y[14] - Z[14]]);
    if (Math.abs(ox) > TOL) out.ox = +ox.toFixed(9);
    if (Math.abs(oy) > TOL) out.oy = +oy.toFixed(9);
  }
  return near(at(out), have) ? out : null;
}

const column = (m, k) => [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]];
/** The axis of a quarter turn's rotation part, unit length; null when it is not a turn. */
function rotationAxis(m) {
  const v = [m[6] - m[9], m[8] - m[2], m[1] - m[4]], l = Math.hypot(...v);
  return l > 1e-6 ? v.map((x) => x / l) : null;
}
/** The angle (degrees) a rotation turns about `axis`; null when it is not a turn about that axis. */
function rotationAngle(m, axis) {
  const R = (p) => [0, 1, 2].map((r) => column(m, 0)[r] * p[0] + column(m, 1)[r] * p[1] + column(m, 2)[r] * p[2]);
  if (V.len(V.sub(R(axis), axis)) > 1e-6) return null;
  const u = V.norm(V.cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), w = V.cross(axis, u), ru = R(u);
  return Math.atan2(V.dot(ru, w), V.dot(ru, u)) * 180 / Math.PI;
}

// ---------------------------------------------------------------- parts that are the same
function measure(mesh) {
  const P = mesh.positions, I = mesh.indices;
  let vol = 0, area = 0;
  const lo = [1e18, 1e18, 1e18], hi = [-1e18, -1e18, -1e18];
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
    const n = V.cross(V.sub(b, a), V.sub(c, a));
    area += V.len(n) / 2;
    vol += V.dot(a, V.cross(b, c)) / 6;
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  return [Math.abs(vol), area, ...[0, 1, 2].map((k) => hi[k] - lo[k]).sort((x, y) => x - y), I.length / 3];
}
const alike = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1e-4 * Math.max(1, Math.abs(v)));
const history = (p) => JSON.stringify([p.part?.features, p.part?.params || null, p.part?.material || null, p.material || null]);

export function identicalParts(asm, builds) {
  const rows = [];
  for (const [id, p] of Object.entries(asm.parts)) {
    if (!asm.instances.some((i) => i.part === id)) continue;
    const mesh = builds.get(id)?.mesh;
    if (mesh?.indices.length) rows.push({ id, m: measure(mesh), h: history(p) });
  }
  const groups = [];
  for (const r of rows) {
    const g = groups.find((x) => alike(x.m, r.m));
    if (g) { g.ids.push(r.id); if (r.h !== g.h) g.same = 'shape'; } else groups.push({ m: r.m, h: r.h, ids: [r.id], same: 'history' });
  }
  return groups.filter((g) => g.ids.length > 1).map(({ ids, same }) => ({ ids, same }));
}

// ---------------------------------------------------------------- color by part
function hex(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
/** One color per part, in the order of the parts list, hues the golden angle apart. */
export function partColors(asm) {
  const ids = [...new Set(asm.instances.map((i) => i.part))];
  return new Map(ids.map((id, n) => [id, hex((n * 137.508 + 210) % 360, 0.55, 0.55)]));
}
