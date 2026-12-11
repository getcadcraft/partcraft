/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the planner's words are keys (ccd3.*); dwg3d-ui.js words them. */
/**
 * dwg3d.js — the 3D content of a DWG or DXF as PartCraft bodies and parts (MW.587; DOM-free, Node-testable).
 *
 * Our own design, from the idea only: a drawing's 3D solids come in as bodies, its 3D faces and meshes as mesh bodies, and every
 * block placed in model space with 3D content as a part of an assembly, at the insert point, turned and scaled as the drawing does.
 *
 *   gather(model, { acis, extra }) → { blocks, ... }      reads the entities once (the slow step: ACIS solids are tessellated here)
 *     model   cc-dwg's drawing model (readDwg(bytes) or dxfread's readDxfModel(text)): both give blocks with entities
 *     acis    the cc-acis module (readAcis, acisFromDxf, acisFromDxfDataStorage), or null (solids are then counted as not read)
 *     extra   what scan3dDxf(text) found in an ASCII DXF: solids' own groups and MESH entities (dxfread keeps only the type)
 *   plan(read, { name, unit }) → { part | null, assembly | null, report }
 *     unit    millimetres per drawing unit (the caller asks when the file does not say, see unitOf)
 *     part    when the drawing has no block with 3D content: one part with a body per solid or mesh
 *     assembly  otherwise: model space's own bodies as one part, each block as a part (one part per block and scale), placed as drawn
 *   unitOf(model) → { code, key, mm } | null        $INSUNITS (null when the file does not say)
 *   scan3dDxf(text) → { solids: Map(blockUPPER → [entity]) }   ASCII DXF text → the 3DSOLID / REGION / BODY / MESH entities
 *
 * Closed shells (every edge shared by two faces) become solid bodies; a shell that stays open becomes a reference body (shown,
 * not modelled) and is counted as such. Nested blocks are placed as parts of the one assembly (not as sub-assemblies).
 * Report: { solids, meshBodies, reference, parts, placed, shapes, left: { TYPE: n }, unread: n, notes: [{ key, vars }], unit }
 * Words are keys (ccd3.*): this file has no English in it.
 */
import * as P from './part.js';
import * as A from './assembly.js';
import * as MI from './meshimport.js';

export const MAX_PARTS = 200;
export const MAX_PLACED = 2000;
export const MAX_BODIES = 400;
export const INSUNITS = {
  1: { key: 'in', mm: 25.4 }, 2: { key: 'ft', mm: 304.8 }, 3: { key: 'mi', mm: 1609344 }, 4: { key: 'mm', mm: 1 }, 5: { key: 'cm', mm: 10 }, 6: { key: 'm', mm: 1000 },
  7: { key: 'km', mm: 1e6 }, 8: { key: 'uin', mm: 25.4e-6 }, 9: { key: 'mil', mm: 0.0254 }, 10: { key: 'yd', mm: 914.4 }, 11: { key: 'angstrom', mm: 1e-7 }, 12: { key: 'nm', mm: 1e-6 },
  13: { key: 'um', mm: 0.001 }, 14: { key: 'dm', mm: 100 }, 15: { key: 'dam', mm: 1e4 }, 16: { key: 'hm', mm: 1e5 },
};
export function unitOf(model) {
  const code = Number(model?.header?.INSUNITS) || 0;
  const u = INSUNITS[code];
  return u ? { code, key: u.key, mm: u.mm } : null;
}

const MODEL_SPACE = /^\*model_space$/i;
const PAPER = /^\*paper_space/i;
const SOLIDS = new Set(['3DSOLID', 'BODY', 'REGION']);
const FACES = new Set(['3DFACE', 'POLYLINE_PFACE', 'POLYLINE_MESH', 'MESH']);
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);
const hexKey = (h) => String(h || '').toUpperCase().replace(/^0+(?=.)/, '');

// ---- 3 × 4 affine matrices, row-major: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz] ---------------------------------------
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => {
  const o = new Array(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0);
  return o;
};
const shift = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];

/** OCS axes of an extrusion (the "arbitrary axis algorithm" of the DXF reference): [Ax, Ay, Az]. */
function ocsAxes(n) {
  let { x, y, z } = n || { x: 0, y: 0, z: 1 };
  const len = Math.hypot(x, y, z);
  if (!(len > 1e-12)) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  x /= len; y /= len; z /= len;
  let ax;
  // Ax = Wy × Az when |x|,|y| < 1/64, else Wz × Az
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const az = [x, y, z];
  const a = Math.abs(x) < 1 / 64 && Math.abs(y) < 1 / 64 ? cross([0, 1, 0], az) : cross([0, 0, 1], az);
  const al = Math.hypot(...a) || 1;
  ax = a.map((v) => v / al);
  const ay = cross(az, ax);
  return [ax, ay, az];
}

/** The matrix an INSERT puts its block's points through: block point (already minus the block's base) → the insert's space. */
export function insertMatrix(e, col = 0, row = 0) {
  const s = e.scale || { x: 1, y: 1, z: 1 };
  const [ax, ay, az] = ocsAxes(e.extrusion);
  const th = e.rotation || 0, c = Math.cos(th), sn = Math.sin(th);
  // R = [ax ay az] · Rz(th) · diag(s); the insert point is given in the OCS
  const rz = [[c, -sn, 0], [sn, c, 0], [0, 0, 1]];
  const sc = [s.x ?? 1, s.y ?? 1, s.z ?? 1];
  const Q = [0, 1, 2].map((i) => [0, 1, 2].map((j) => ax[i] * rz[0][j] + ay[i] * rz[1][j] + az[i] * rz[2][j]));
  const ip = e.insert || { x: 0, y: 0, z: 0 };
  const dx = (col || 0) * (e.colSpacing || 0), dy = (row || 0) * (e.rowSpacing || 0);
  const o = [ip.x || 0, ip.y || 0, ip.z || 0];
  // the array spacing runs along the rotated block axes (in the OCS)
  const sh = [c * dx - sn * dy, sn * dx + c * dy, 0];
  const l = [o[0] + sh[0], o[1] + sh[1], o[2] + sh[2]];
  const t = [0, 1, 2].map((i) => ax[i] * l[0] + ay[i] * l[1] + az[i] * l[2]);
  return [Q[0][0] * sc[0], Q[0][1] * sc[1], Q[0][2] * sc[2], t[0], Q[1][0] * sc[0], Q[1][1] * sc[1], Q[1][2] * sc[2], t[1], Q[2][0] * sc[0], Q[2][1] * sc[1], Q[2][2] * sc[2], t[2]];
}

// ---- the file's entities → triangle sets ---------------------------------------------------------------------------------------

/** A set of triangles from loose faces: { positions: Float64Array, indices: Uint32Array } (vertices not yet joined). */
function faceSet() {
  const pos = [], idx = [];
  return {
    tri(a, b, c) { const n = pos.length / 3; pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); idx.push(n, n + 1, n + 2); },
    quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); },
    get count() { return idx.length / 3; },
    done: () => ({ positions: Float64Array.from(pos), indices: Uint32Array.from(idx) }),
  };
}
const pt = (p) => [p.x || 0, p.y || 0, p.z || 0];
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** One entity of faces → { positions, indices } or null. */
function facesOf(e) {
  const s = faceSet();
  if (e.type === '3DFACE') {
    const p = (e.points || []).map(pt);
    if (p.length < 3) return null;
    s.tri(p[0], p[1], p[2]);
    if (p[3] && !same(p[3], p[2])) s.tri(p[0], p[2], p[3]);
  } else if (e.type === 'POLYLINE_PFACE') {
    const v = (e.vertices || []).map(pt);
    for (const f of e.faces || []) {
      const ix = (f || []).map((i) => Math.abs(i) - 1).filter((i) => i >= 0 && i < v.length);
      for (let k = 1; k + 1 < ix.length; k++) s.tri(v[ix[0]], v[ix[k]], v[ix[k + 1]]);
    }
  } else if (e.type === 'POLYLINE_MESH') {
    const v = (e.vertices || []).map(pt), m = e.m | 0, n = e.n | 0;
    if (m < 2 || n < 2 || v.length < m * n) return null;
    const at = (i, j) => v[(i % m) * n + (j % n)];
    const mClosed = !!(e.flags & 1), nClosed = !!(e.flags & 32);
    for (let i = 0; i < (mClosed ? m : m - 1); i++) for (let j = 0; j < (nClosed ? n : n - 1); j++) s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  } else if (e.type === 'MESH') {
    const v = e.vertices || [], f = e.faces || [];
    for (const ix of f) for (let k = 1; k + 1 < ix.length; k++) if (v[ix[0]] && v[ix[k]] && v[ix[k + 1]]) s.tri(v[ix[0]], v[ix[k]], v[ix[k + 1]]);
  } else return null;
  return s.count ? s.done() : null;
}

/** Joins the sets of one block's loose faces entity by entity: each entity of faces is joined with the ones that touch it. */
function blockEntities(model, name) {
  return model.blocks.find((b) => String(b.name).toUpperCase() === String(name).toUpperCase()) || null;
}

/**
 * Reads the drawing once. Each block gets { name, base, bodies: [{ kind: 'solid'|'faces', layer, label, mesh: { positions, indices, report } }],
 * inserts: [{ block, layer, mats: [matrix …] }] } — meshes in drawing units, repaired, not yet placed.
 */
export function gather(model, { acis = null, extra = null } = {}) {
  const left = {}, notes = [];
  let unread = 0;
  const hidden = new Set((model.tables?.layers || []).filter((l) => l.off || l.frozen).map((l) => l.name));
  const bump = (t) => { left[t] = (left[t] || 0) + 1; };   // paper space
  const blocks = new Map();
  const acdsMap = acis && extra?.acds ? acis.acisFromDxfDataStorage(extra.acds) : null;
  let triangles = 0, notDrawn = 0;
  const limited = { v: false };

  const read = (b) => {
    const key = String(b.name).toUpperCase();
    if (blocks.has(key)) return blocks.get(key);
    const out = { name: b.name, base: pt(b.base || b.basePoint || { x: 0, y: 0, z: 0 }), bodies: [], inserts: [], hiddenN: 0, left: {} };
    blocks.set(key, out);
    const isMs = MODEL_SPACE.test(b.name);
    const list = [...(b.entities || []), ...((extra?.solids && extra.solids.get(key)) || [])];
    for (const e of list) {
      if (e.space === 'paper' && isMs) { bump('paper'); continue; }
      if (e.invisible || hidden.has(e.layer)) { out.hiddenN++; continue; }
      const type = e.type;
      if (type === 'INSERT' || type === 'MINSERT') {
        const cols = type === 'MINSERT' ? Math.max(1, e.cols | 0) : 1, rows = type === 'MINSERT' ? Math.max(1, e.rows | 0) : 1;
        const mats = [];
        for (let r = 0; r < rows && mats.length < 4000; r++) for (let c = 0; c < cols && mats.length < 4000; c++) mats.push(insertMatrix(e, c, r));
        out.inserts.push({ block: e.block, layer: e.layer, mats, entity: e });
        continue;
      }
      if (SOLIDS.has(type)) {
        if (!e.acis && !e.groups && extra) continue;   // dxfread's type-only copy: scan3dDxf found the same solid with its data
        let data = e.acis || null;
        if (!data && e.groups && acis) {
          data = acis.acisFromDxf(e.groups);
          if (!data && e.handle && acdsMap) data = acdsMap.get(hexKey(e.handle)) || null;
        }
        if (!acis || !data) { unread++; continue; }
        let r;
        try { r = acis.readAcis(data, {}); } catch { r = null; }
        if (!r || !r.bodies || !r.bodies.length) { unread++; continue; }
        for (const body of r.bodies) {
          if (!body.positions?.length || !body.triangles?.length) { unread++; continue; }
          triangles += body.triangles.length / 3;
          if (triangles > MI.MAX_TRIS) { notes.push({ key: 'ccd3.note.too_many_triangles', vars: { max: MI.MAX_TRIS } }); unread++; continue; }
          out.bodies.push({ kind: 'solid', layer: e.layer, type, raw: { positions: body.positions, indices: body.triangles }, round: null });
        }
        if (r.notDrawn?.length) for (const nd of r.notDrawn) notDrawn += nd.n || 1;
        continue;
      }
      if (FACES.has(type)) {
        const raw = facesOf(e);
        if (!raw) { out.left[type] = (out.left[type] || 0) + 1; continue; }
        triangles += raw.indices.length / 3;
        if (triangles > MI.MAX_TRIS) { notes.push({ key: 'ccd3.note.too_many_triangles', vars: { max: MI.MAX_TRIS } }); out.left[type] = (out.left[type] || 0) + 1; continue; }
        out.bodies.push({ kind: 'faces', layer: e.layer, type, raw });
        continue;
      }
      // everything else is 2D drawing content (or a 3D kind this build does not read)
      const w = type === 'UNKNOWN' ? (e.dxfName || e.className || 'UNKNOWN') : type;
      out.left[w] = (out.left[w] || 0) + 1;
    }
    return out;
  };
  for (const b of model.blocks || []) { if (!PAPER.test(b.name)) read(b); }

  // faces of one block that touch (share corners) are one body per entity group: the loose 3DFACEs of a solid are joined into
  // one mesh before the repair, so a box drawn as six faces is one closed body, not six open ones
  for (const blk of blocks.values()) joinFaces(blk);
  for (const blk of blocks.values()) {
    for (const body of blk.bodies) {
      body.mesh = MI.repairMesh({ positions: body.raw.positions, indices: body.raw.indices });
      delete body.raw;
    }
  }
  if (notDrawn) notes.push({ key: 'ccd3.note.not_drawn', vars: { n: notDrawn } });
  return { blocks, left, unread, notes, limited: limited.v };
}

/** Loose faces (3DFACE, polyface, polygon mesh and MESH entities) that share vertices are one mesh: a box of six 3DFACEs is one body. */
function joinFaces(blk) {
  const faces = blk.bodies.filter((b) => b.kind === 'faces');
  if (faces.length < 2) return;
  const parent = faces.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const owner = new Map();
  const keyOf = (p, i, scale) => Math.round(p[i] * scale) + ',' + Math.round(p[i + 1] * scale) + ',' + Math.round(p[i + 2] * scale);
  let size = 0;
  for (const f of faces) for (let i = 0; i < f.raw.positions.length; i++) size = Math.max(size, Math.abs(f.raw.positions[i]));
  const scale = 1 / Math.max(1e-9, size * 1e-9 + 1e-9);
  faces.forEach((f, fi) => {
    const p = f.raw.positions;
    for (let i = 0; i < p.length; i += 3) {
      const k = keyOf(p, i, 1e6 / Math.max(1, size));
      const o = owner.get(k);
      if (o === undefined) owner.set(k, fi); else parent[find(fi)] = find(o);
    }
  });
  void scale;
  const groups = new Map();
  faces.forEach((f, fi) => { const r = find(fi); (groups.get(r) || groups.set(r, []).get(r)).push(f); });
  const keep = blk.bodies.filter((b) => b.kind !== 'faces');
  for (const members of groups.values()) {
    if (members.length === 1) { keep.push(members[0]); continue; }
    let np = 0, ni = 0;
    for (const m of members) { np += m.raw.positions.length; ni += m.raw.indices.length; }
    const positions = new Float64Array(np), indices = new Uint32Array(ni);
    let po = 0, io = 0;
    for (const m of members) {
      for (let i = 0; i < m.raw.indices.length; i++) indices[io + i] = m.raw.indices[i] + po / 3;
      positions.set(m.raw.positions, po); po += m.raw.positions.length; io += m.raw.indices.length;
    }
    keep.push({ kind: 'faces', layer: members[0].layer, type: members[0].type, raw: { positions, indices }, joined: members.length });
  }
  blk.bodies = keep;
}

// ---- placing ----------------------------------------------------------------------------------------------------------------------

/** Column norms of a matrix's 3 × 3, when its columns are at right angles: { rot: 3 × 3 rows, s: [sx, sy, sz] } (signed so rot is a proper rotation) or null. */
function rigidParts(m) {
  const col = (j) => [m[j], m[4 + j], m[8 + j]];
  const c = [0, 1, 2].map(col), n = c.map((v) => Math.hypot(...v));
  if (n.some((x) => !(x > 1e-12))) return null;
  const u = c.map((v, j) => v.map((x) => x / n[j]));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (Math.abs(dot(u[0], u[1])) > 1e-6 || Math.abs(dot(u[0], u[2])) > 1e-6 || Math.abs(dot(u[1], u[2])) > 1e-6) return null;
  const cr = [u[0][1] * u[1][2] - u[0][2] * u[1][1], u[0][2] * u[1][0] - u[0][0] * u[1][2], u[0][0] * u[1][1] - u[0][1] * u[1][0]];
  const s = [...n];
  if (dot(cr, u[2]) < 0) { s[0] = -s[0]; u[0] = u[0].map((x) => -x); }
  return { rot: [[u[0][0], u[1][0], u[2][0]], [u[0][1], u[1][1], u[2][1]], [u[0][2], u[1][2], u[2][2]]], s };
}

/** PartCraft's 16 numbers (column-major, mm) for a drawing placement (z up) in the scene (y up): scene = C · W · C⁻¹, C: (x, y, z) → (x, z, −y). */
export function placeOf(rot, t, mm) {
  const C = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
  const mulM = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const Ct = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
  const R = mulM(mulM(C, rot), Ct);
  const tt = [C[0][0] * t[0] + C[0][1] * t[1] + C[0][2] * t[2], C[1][0] * t[0] + C[1][1] * t[1] + C[1][2] * t[2], C[2][0] * t[0] + C[2][1] * t[1] + C[2][2] * t[2]].map((v) => v * mm);
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, tt[0], tt[1], tt[2], 1];
}

const round6 = (v) => Math.round(v * 1e6) / 1e6;

/** One body's mesh, shifted by −base and scaled by s (per axis), in mm; a mirror turns the triangles. */
function bakeMesh(mesh, base, s, mm) {
  const p = mesh.positions, np = new Float64Array(p.length);
  for (let i = 0; i < p.length; i += 3) { np[i] = (p[i] - base[0]) * s[0] * mm; np[i + 1] = (p[i + 1] - base[1]) * s[1] * mm; np[i + 2] = (p[i + 2] - base[2]) * s[2] * mm; }
  let idx = mesh.indices;
  if (s[0] * s[1] * s[2] < 0) { idx = Uint32Array.from(mesh.indices); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
  return { positions: np, indices: idx, report: mesh.report };
}

/** A part from some bodies of one block at one scale. */
function makePart(name, bodies, base, s, mm, counts) {
  const part = P.newPart();
  part.name = cleanName(name) || 'Part';
  let n = 0;
  for (const b of bodies) {
    const m = bakeMesh(b.mesh, base, s, mm);
    const rep = b.mesh.report;
    const closed = !!rep.closed;
    const f = P.addFeature(part, 'import', { file: part.name, mesh: MI.encodeMesh({ positions: m.positions, indices: m.indices }), units: 'mm', up: 'z', op: 'add', ...(closed ? {} : { reference: true }), report: rep });
    n++;
    f.name = cleanName((b.layer && b.layer !== '0' ? b.layer + ' ' : '') + b.type + ' ' + n);   // i18n-ignore: the layer and entity type, as the drawing names them
    if (b.kind === 'solid') { if (closed) counts.solids++; else counts.reference++; } else if (closed) counts.meshBodies++; else counts.reference++;
  }
  return part;
}

/**
 * The parts and the assembly. `read` = gather()'s result; opts { name, unit (mm per drawing unit) }.
 */
export function plan(read, { name = 'Drawing', unit = 1 } = {}) {
  const mm = unit > 0 ? unit : 1;
  const counts = { solids: 0, meshBodies: 0, reference: 0 };
  const notes = [...read.notes];
  const ms = [...read.blocks.values()].find((b) => MODEL_SPACE.test(b.name));
  const report = { solids: 0, meshBodies: 0, reference: 0, parts: 0, placed: 0, shapes: 0, left: { ...read.left }, unread: read.unread, notes, unit: mm, bodies: 0 };
  if (!ms) { report.notes.push({ key: 'ccd3.note.no_model_space', vars: {} }); return { part: null, assembly: null, report }; }
  const has3d = (blk, seen = new Set()) => {
    if (blk.bodies.length) return true;
    const k = String(blk.name).toUpperCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return blk.inserts.some((i) => { const c = read.blocks.get(String(i.block).toUpperCase()); return c && has3d(c, seen); });
  };

  // every placement of a block with 3D content, nested ones composed: { blk, matrix }
  const leaves = [];
  let deep = 0, skipped2d = 0, cyc = 0;
  const walk = (blk, W, depth, trail) => {
    if (leaves.length > MAX_PLACED) return;
    if (blk.bodies.length) leaves.push({ blk, W, path: trail });
    for (const ins of blk.inserts) {
      const child = read.blocks.get(String(ins.block).toUpperCase());
      if (!child) { skipped2d++; continue; }
      if (!has3d(child)) { skipped2d++; continue; }
      if (depth >= 8 || trail.includes(String(child.name).toUpperCase())) { cyc++; continue; }
      if (depth >= 1) deep++;
      for (const M of ins.mats) walk(child, mul(W, mul(shift(-blk.base[0], -blk.base[1], -blk.base[2]), M)), depth + 1, [...trail, String(child.name).toUpperCase()]);
    }
  };
  walk(ms, ID, 0, [String(ms.name).toUpperCase()]);
  // what was left out: the 2D content of model space and of the blocks that were placed
  const used = new Set([ms, ...leaves.map((l) => l.blk)]);
  for (const b of used) for (const [k, n] of Object.entries(b.left)) report.left[k] = (report.left[k] || 0) + n;
  if (skipped2d) report.left['INSERT (2D)'] = skipped2d;
  if (cyc) notes.push({ key: 'ccd3.note.too_deep', vars: { n: cyc } });
  if (deep) notes.push({ key: 'ccd3.note.nested_flat', vars: { n: deep } });
  if (ms.hiddenN) notes.push({ key: 'ccd3.note.hidden', vars: { n: ms.hiddenN } });

  const own = leaves.find((l) => l.blk === ms);
  const blockLeaves = leaves.filter((l) => l.blk !== ms);
  if (!leaves.length) { notes.push({ key: 'ccd3.note.no_3d', vars: {} }); return { part: null, assembly: null, report }; }
  const countBodies = (bs) => bs.length;
  report.bodies = leaves.reduce((n, l) => n + countBodies(l.blk.bodies), 0);

  // no block carries 3D content: one part
  if (!blockLeaves.length) {
    const part = makePart(name, ms.bodies, [0, 0, 0], [1, 1, 1], mm, counts);
    Object.assign(report, { solids: counts.solids, meshBodies: counts.meshBodies, reference: counts.reference, parts: 1, placed: 0, shapes: 1 });
    return { part, assembly: null, report };
  }

  const assembly = A.newAssembly(cleanName(name) || 'Drawing');
  const shapes = new Map();   // block|scale → { part, pid }
  let n3 = 0;
  const addShape = (key, label, blk, s) => {
    let sh = shapes.get(key);
    if (sh) return sh;
    if (shapes.size >= MAX_PARTS) { notes.push({ key: 'ccd3.note.too_many_parts', vars: { max: MAX_PARTS } }); return null; }
    const part = makePart(label, blk.bodies, blk === ms ? [0, 0, 0] : blk.base, s, mm, counts);
    sh = { part, pid: null };
    shapes.set(key, sh);
    return sh;
  };
  const place = (sh, W3, label, count) => {
    const inst = A.insertPart(assembly, sh.part, { pid: sh.pid, place: W3 });
    sh.pid = inst.part;
    inst.name = cleanName(label).slice(0, 80) + (count > 1 ? '<' + count + '>' : '');
    report.placed++;
  };
  let nonRigid = 0;
  if (own) { const sh = addShape('*MS', name, ms, [1, 1, 1]); if (sh) place(sh, placeOf([[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0], 1), name, 1); }
  const per = new Map();
  for (const l of blockLeaves) {
    const rp = rigidParts(l.W);
    if (!rp) { nonRigid++; continue; }
    const s = rp.s.map(round6);
    const key = String(l.blk.name).toUpperCase() + '|' + s.join(',');
    const label = s.every((v) => v === 1) ? l.blk.name : l.blk.name + ' ×' + s.map((v) => String(v)).join('/');
    const sh = addShape(key, label, l.blk, s);
    if (!sh) continue;
    // the part's geometry is already scaled: the placement is the rotation and the insert point alone
    const c = (per.get(key) || 0) + 1; per.set(key, c);
    place(sh, placeOf(rp.rot, [l.W[3], l.W[7], l.W[11]], mm), l.blk.name, c);
    n3++;
  }
  if (nonRigid) notes.push({ key: 'ccd3.note.not_rigid', vars: { n: nonRigid } });
  report.parts = shapes.size;
  report.shapes = shapes.size;
  Object.assign(report, { solids: counts.solids, meshBodies: counts.meshBodies, reference: counts.reference });
  report.blocksPlaced = n3;
  if (!report.placed) return { part: null, assembly: null, report };
  A.readAssembly(A.toJSON(assembly));   // it must open as an ordinary assembly file
  return { part: null, assembly, report };
}

// ---- DXF: what dxfread keeps only as a type ---------------------------------------------------------------------------------------

/**
 * The 3DSOLID / REGION / BODY entities' own groups (their ACIS text), the MESH entities, and the ACDSDATA section, from ASCII DXF text.
 * → { solids: Map(BLOCKNAME → [entity]), acds: pairs | null }. Entities of the ENTITIES section go to *MODEL_SPACE (paper space left out).
 */
export function scan3dDxf(text) {
  const lines = String(text).split(/\r\n|\n|\r/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) { const c = parseInt(lines[i], 10); if (Number.isFinite(c)) pairs.push([c, lines[i + 1]]); else break; }
  const solids = new Map();
  let acds = null, section = '', block = '', i = 0;
  const push = (e, b) => { const k = String(b).toUpperCase(); (solids.get(k) || solids.set(k, []).get(k)).push(e); };
  const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
  while (i < pairs.length) {
    const [c, v] = pairs[i];
    if (c !== 0) { i++; continue; }
    const type = String(v).trim().toUpperCase();
    let j = i + 1;
    while (j < pairs.length && pairs[j][0] !== 0) j++;
    const g = pairs.slice(i + 1, j);
    const val = (code) => { const x = g.find((q) => q[0] === code); return x ? x[1] : undefined; };
    if (type === 'SECTION') section = String(val(2) || '').trim().toUpperCase();
    else if (type === 'ENDSEC') { section = ''; block = ''; }
    else if (type === 'BLOCK') block = String(val(2) || '').trim();
    else if (type === 'ENDBLK') block = '';
    else if (section === 'ACDSDATA') { /* collected below */ }
    else if ((section === 'ENTITIES' || section === 'BLOCKS') && (type === '3DSOLID' || type === 'REGION' || type === 'BODY')) {
      if (parseInt(val(67), 10) !== 1) push({ type, handle: String(val(5) || '').trim().toUpperCase(), layer: String(val(8) ?? '0'), groups: g }, section === 'ENTITIES' ? '*Model_Space' : block);
    } else if ((section === 'ENTITIES' || section === 'BLOCKS') && type === 'MESH') {
      if (parseInt(val(67), 10) !== 1) {
        const vs = [], faces = [];
        let k = 0;
        // 92 = vertex count, then 10/20/30 per vertex; 93 = size of the face list, then 90 values: n, i1 … in per face
        while (k < g.length && g[k][0] !== 92) k++;
        const nv = parseInt(g[k]?.[1], 10) || 0; k++;
        for (let a = 0; a < nv && k < g.length; a++) { const x = g[k]?.[0] === 10 ? num(g[k][1]) : 0, y = g[k + 1]?.[0] === 20 ? num(g[k + 1][1]) : 0, z = g[k + 2]?.[0] === 30 ? num(g[k + 2][1]) : 0; vs.push({ x, y, z }); k += 3; }
        while (k < g.length && g[k][0] !== 93) k++;
        k++;
        const flat = [];
        while (k < g.length && g[k][0] === 90) { flat.push(parseInt(g[k][1], 10) || 0); k++; }
        for (let a = 0; a < flat.length;) { const cnt = flat[a++]; if (cnt < 3 || a + cnt > flat.length) break; faces.push(flat.slice(a, a + cnt)); a += cnt; }
        push({ type: 'MESH', handle: String(val(5) || '').trim().toUpperCase(), layer: String(val(8) ?? '0'), vertices: vs, faces }, section === 'ENTITIES' ? '*Model_Space' : block);
      }
    }
    i = j;
  }
  // ACDSDATA: everything after its SECTION header up to ENDSEC
  const at = pairs.findIndex((q, ix) => q[0] === 0 && q[1].trim() === 'SECTION' && pairs[ix + 1]?.[0] === 2 && pairs[ix + 1][1].trim().toUpperCase() === 'ACDSDATA');
  if (at >= 0) { let e = at + 2; while (e < pairs.length && !(pairs[e][0] === 0 && pairs[e][1].trim() === 'ENDSEC')) e++; acds = pairs.slice(at + 2, e); }
  return { solids, acds };
}
