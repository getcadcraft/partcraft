/* SPDX-License-Identifier: Apache-2.0 */
/**
 * raycast-bvh.js — PERF.81 (0.15): hover and click picking without walking every triangle and every edge segment.
 *
 * three.js `Mesh.raycast` tests EVERY triangle and `LineSegments.raycast` EVERY segment on each call. PartCraft's hover picks once per
 * frame, so a part of several hundred thousand triangles kept the page thread busy while the pointer only moved. `accelerate(obj)`
 * puts a box tree (bvh.js BoxTree) over the triangles / segments of one Mesh or LineSegments and replaces its `raycast` with a version
 * that asks the tree for the few candidates the ray passes and runs the SAME tests three.js runs on those (same side rule, same
 * thresholds, same fields on each hit). Candidates are tried in index order, so the hits come back in the order the full walk gives
 * them: the same thing is picked. Small objects keep three's own walk (the tree is not worth building).
 *
 *   accelerate(mesh)     a THREE.Mesh with one material and a position attribute (indexed or not)
 *   accelerate(lines)    a THREE.LineSegments
 *   MIN_TRIS, MIN_SEGS   the sizes from which the tree is used
 *
 * The tree is built the first time the object is raycast (or by warm()) and again when the geometry, its position or index
 * buffer, or the draw range changes.
 */
import * as THREE from 'three';
import { BoxTree } from './bvh.js';

export const MIN_TRIS = 3000, MIN_SEGS = 3000;
// MW.1534: from BLOCK_FROM items on, the tree is over runs of BLOCK items in index order (the engine writes triangles that lie
// near each other one after the other): a tree of millions of boxes took seconds of the page's time. The same items are tested.
export const BLOCK_FROM = 300000, BLOCK = 32;

const _inv = new THREE.Matrix4(), _ray = new THREE.Ray(), _vA = new THREE.Vector3(), _vB = new THREE.Vector3(), _vC = new THREE.Vector3();
const _pt = new THREE.Vector3(), _ptW = new THREE.Vector3(), _sphere = new THREE.Sphere();
const _vS = new THREE.Vector3(), _vE = new THREE.Vector3(), _onRay = new THREE.Vector3(), _onSeg = new THREE.Vector3();

/** The key the tree was built for: when any part of it changes the tree is built again. */
function keyOf(obj, per) {
  const g = obj.geometry, p = g.attributes.position, ix = g.index, dr = g.drawRange;
  return { g, pa: p.array, pv: p.version, pc: p.count, ia: ix ? ix.array : null, iv: ix ? ix.version : 0, ds: dr.start, dc: dr.count, per };
}
const sameKey = (a, b) => a && a.g === b.g && a.pa === b.pa && a.pv === b.pv && a.pc === b.pc && a.ia === b.ia && a.iv === b.iv && a.ds === b.ds && a.dc === b.dc && a.per === b.per;

/** Item count and a function giving the vertex indexes of item i (3 for a triangle, 2 for a segment) as [first vertex index in index/position order]. */
function range(obj, per) {
  const g = obj.geometry, ix = g.index, pc = g.attributes.position.count, dr = g.drawRange;
  const total = ix ? ix.count : pc;
  const start = Math.max(0, dr.start), end = Math.min(total, dr.start + dr.count);
  return { start, end: Math.max(start, end - (end - start) % per), ix };
}

/** The tree over this object's items (built when missing or stale). Item i is the item whose first corner sits at start + i * per. */
function treeOf(obj, per) {
  const want = keyOf(obj, per);
  if (sameKey(obj.__rcb && obj.__rcb.key, want)) return obj.__rcb;
  const { start, end, ix } = range(obj, per);
  const n = Math.max(0, (end - start) / per), pos = obj.geometry.attributes.position;
  if (n >= BLOCK_FROM) { obj.__rcb = { key: want, tree: new BoxTree(blockBoxes(obj.geometry, start, n, per)), start, n, per, block: BLOCK }; return obj.__rcb; }
  const boxes = new Float64Array(n * 6);
  let ext = 0;
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < per; k++) {
      const j = start + i * per + k, vi = ix ? ix.getX(j) : j;
      v.fromBufferAttribute(pos, vi);
      if (v.x < x0) x0 = v.x; if (v.y < y0) y0 = v.y; if (v.z < z0) z0 = v.z;
      if (v.x > x1) x1 = v.x; if (v.y > y1) y1 = v.y; if (v.z > z1) z1 = v.z;
    }
    boxes.set([x0, y0, z0, x1, y1, z1], i * 6);
    ext = Math.max(ext, x1 - x0, y1 - y0, z1 - z0);
  }
  // a hair of padding so a ray that grazes a triangle's edge is not lost to rounding in the slab test
  const pad = 1e-6 * Math.max(ext, 1e-9) + 1e-12;
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { boxes[i * 6 + k] -= pad; boxes[i * 6 + 3 + k] += pad; } }
  obj.__rcb = { key: want, tree: new BoxTree(boxes), start, n, per };
  return obj.__rcb;
}

/** MW.1534: one box round every run of BLOCK items, read from the arrays themselves. */
function blockBoxes(g, start, n, per) {
  const nb = Math.ceil(n / BLOCK), boxes = new Float64Array(nb * 6), pos = g.attributes.position, ix = g.index;
  const P = pos.isInterleavedBufferAttribute ? null : pos.array, I = ix ? ix.array : null;
  const v = new THREE.Vector3();
  let ext = 0;
  for (let b = 0; b < nb; b++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let j = start + b * BLOCK * per, e = start + Math.min(n, (b + 1) * BLOCK) * per; j < e; j++) {
      const vi = I ? I[j] : j;
      let x, y, z;
      if (P && !pos.normalized) { x = P[vi * 3]; y = P[vi * 3 + 1]; z = P[vi * 3 + 2]; } else { v.fromBufferAttribute(pos, vi); x = v.x; y = v.y; z = v.z; }
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z;
      if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
    }
    boxes[b * 6] = x0; boxes[b * 6 + 1] = y0; boxes[b * 6 + 2] = z0; boxes[b * 6 + 3] = x1; boxes[b * 6 + 4] = y1; boxes[b * 6 + 5] = z1;
    ext = Math.max(ext, x1 - x0, y1 - y0, z1 - z0);
  }
  const pad = 1e-6 * Math.max(ext, 1e-9) + 1e-12;
  for (let b = 0; b < nb; b++) for (let k = 0; k < 3; k++) { boxes[b * 6 + k] -= pad; boxes[b * 6 + 3 + k] += pad; }
  return boxes;
}

/** Ray against a box grown by `grow` (the slab test of BoxTree.ray with room for a line threshold). */
function slab(o, inv, grow, tmax) {
  return (lo, hi) => {
    let t0 = 0, t1 = tmax;
    for (let a = 0; a < 3; a++) {
      const l = lo[a] - grow, h = hi[a] + grow;
      let n = (l - o[a]) * inv[a], f = (h - o[a]) * inv[a];
      if (Number.isNaN(n) || Number.isNaN(f)) { if (o[a] < l || o[a] > h) return false; continue; }   // along a side
      if (n > f) { const s = n; n = f; f = s; }
      if (n > t0) t0 = n;
      if (f < t1) t1 = f;
      if (t0 > t1) return false;
    }
    return true;
  };
}

function candidates(r, ray, grow) {
  const o = [ray.origin.x, ray.origin.y, ray.origin.z], d = [ray.direction.x, ray.direction.y, ray.direction.z];
  const out = [];
  r.tree.walk(slab(o, [1 / d[0], 1 / d[1], 1 / d[2]], grow, Infinity), (i) => { out.push(i); });
  out.sort((a, b) => a - b);
  if (!r.block) return out;
  const items = [];
  for (const b of out) for (let i = b * r.block, e = Math.min(r.n, i + r.block); i < e; i++) items.push(i);
  return items;
}

// ---------------------------------------------------------------- triangles (three.js Mesh.raycast, same tests)

function meshRaycast(raycaster, intersects) {
  const geometry = this.geometry, material = this.material;
  if (material === undefined || Array.isArray(material) || this.isSkinnedMesh || geometry.morphAttributes.position || geometry.groups.length > 1
    || !geometry.attributes.position || !geometry.attributes.position.isBufferAttribute) return this.__rcbOrig(raycaster, intersects);
  const { start, end } = range(this, 3);
  if ((end - start) / 3 < MIN_TRIS) return this.__rcbOrig(raycaster, intersects);
  // the same early outs as three.js
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
  _sphere.copy(geometry.boundingSphere).applyMatrix4(this.matrixWorld);
  if (raycaster.ray.intersectsSphere(_sphere) === false) return;
  _inv.copy(this.matrixWorld).invert();
  _ray.copy(raycaster.ray).applyMatrix4(_inv);
  if (geometry.boundingBox === null) geometry.computeBoundingBox();
  if (geometry.boundingBox !== null && _ray.intersectsBox(geometry.boundingBox) === false) return;

  const r = treeOf(this, 3), ix = geometry.index, att = geometry.attributes, uv = att.uv, uv1 = att.uv1, normal = att.normal;
  for (const i of candidates(r, _ray, 0)) {
    const j = r.start + i * 3;
    const a = ix ? ix.getX(j) : j, b = ix ? ix.getX(j + 1) : j + 1, c = ix ? ix.getX(j + 2) : j + 2;
    this.getVertexPosition(a, _vA); this.getVertexPosition(b, _vB); this.getVertexPosition(c, _vC);
    // three.js checkIntersection: the side of the material decides what faces the ray can meet
    const side = material.side;
    const hit = side === THREE.BackSide ? _ray.intersectTriangle(_vC, _vB, _vA, true, _pt) : _ray.intersectTriangle(_vA, _vB, _vC, side === THREE.FrontSide, _pt);
    if (hit === null) continue;
    _ptW.copy(_pt).applyMatrix4(this.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(_ptW);
    if (distance < raycaster.near || distance > raycaster.far) continue;
    const it = { distance, point: _ptW.clone(), object: this };
    const bary = new THREE.Vector3();
    THREE.Triangle.getBarycoord(_pt, _vA, _vB, _vC, bary);
    if (uv) it.uv = THREE.Triangle.getInterpolatedAttribute(uv, a, b, c, bary, new THREE.Vector2());
    if (uv1) it.uv1 = THREE.Triangle.getInterpolatedAttribute(uv1, a, b, c, bary, new THREE.Vector2());
    if (normal) {
      it.normal = THREE.Triangle.getInterpolatedAttribute(normal, a, b, c, bary, new THREE.Vector3());
      if (it.normal.dot(_ray.direction) > 0) it.normal.multiplyScalar(-1);
    }
    const face = { a, b, c, normal: new THREE.Vector3(), materialIndex: 0 };
    THREE.Triangle.getNormal(_vA, _vB, _vC, face.normal);
    it.face = face; it.barycoord = bary;
    it.faceIndex = Math.floor(j / 3);
    intersects.push(it);
  }
}

// ---------------------------------------------------------------- segments (three.js LineSegments.raycast, same tests)

function linesRaycast(raycaster, intersects) {
  const geometry = this.geometry;
  if (!this.isLineSegments || this.isLineLoop || !geometry.attributes.position || !geometry.attributes.position.isBufferAttribute) return this.__rcbOrig(raycaster, intersects);
  const { start, end } = range(this, 2);
  if ((end - start) / 2 < MIN_SEGS) return this.__rcbOrig(raycaster, intersects);
  const threshold = raycaster.params.Line.threshold;
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
  _sphere.copy(geometry.boundingSphere).applyMatrix4(this.matrixWorld);
  _sphere.radius += threshold;
  if (raycaster.ray.intersectsSphere(_sphere) === false) return;
  _inv.copy(this.matrixWorld).invert();
  _ray.copy(raycaster.ray).applyMatrix4(_inv);
  const localThreshold = threshold / ((this.scale.x + this.scale.y + this.scale.z) / 3), localThresholdSq = localThreshold * localThreshold;

  const r = treeOf(this, 2), ix = geometry.index, pos = geometry.attributes.position;
  for (const i of candidates(r, _ray, localThreshold)) {
    const j = r.start + i * 2;
    _vS.fromBufferAttribute(pos, ix ? ix.getX(j) : j); _vE.fromBufferAttribute(pos, ix ? ix.getX(j + 1) : j + 1);
    const distSq = _ray.distanceSqToSegment(_vS, _vE, _onRay, _onSeg);
    if (distSq > localThresholdSq) continue;
    _onRay.applyMatrix4(this.matrixWorld);   // back to world space for the distance
    const distance = raycaster.ray.origin.distanceTo(_onRay);
    if (distance < raycaster.near || distance > raycaster.far) continue;
    intersects.push({ distance, point: _onSeg.clone().applyMatrix4(this.matrixWorld), index: j, face: null, faceIndex: null, barycoord: null, object: this });
  }
}

/** Use the box tree for this Mesh or LineSegments. Safe to call again; `undo(obj)` puts three.js's own walk back. */
export function accelerate(obj) {
  if (!obj || obj.__rcbOrig) return obj;
  obj.__rcbOrig = obj.raycast.bind(obj);
  obj.raycast = obj.isLineSegments ? linesRaycast : meshRaycast;
  return obj;
}

export function undo(obj) {
  if (obj && obj.__rcbOrig) { obj.raycast = THREE.Object3D.prototype.raycast === obj.__rcbOrig ? obj.raycast : obj.constructor.prototype.raycast; delete obj.__rcbOrig; delete obj.__rcb; }
  return obj;
}

/** Build the tree now (in an idle moment after a rebuild) instead of on the first hover. */
export function warm(obj) {
  if (!obj || !obj.__rcbOrig) return;
  const per = obj.isLineSegments ? 2 : 3, { start, end } = range(obj, per);
  if ((end - start) / per >= (per === 2 ? MIN_SEGS : MIN_TRIS)) treeOf(obj, per);
}
