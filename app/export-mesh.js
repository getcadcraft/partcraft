/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names and comments written into the files, never shown. */
/**
 * export-mesh.js — a part or an assembly as GLB, OBJ or PLY (0.14 MW.169). DOM-free.
 *
 *   partScene(part, mesh, name)                 → scene: one object, the part's name and color
 *   assemblyScene(asm, builds, world, name)     → scene: one object per placed copy that is not hidden
 *       builds = Map(part id → { mesh: { positions, indices } }), world = Map(instance id → 4×4 column-major, mm, Y up)
 *   writeMesh(kind 'glb' | 'gltf' | 'obj' | 'ply' | 'wrl' | 'amf' | 'scad', scene, base, { unit }) → { data, ext, mime, triangles, colors, objects }
 *
 * PartCraft models in millimeters with Y up. GLB: meters (the glTF rule: positions and placements × 0.001), Y up; copies
 * of one part share its numbers; normals split at 30° (export.js creased). OBJ: millimeters, Y up, every object keeps the
 * mesh's own shared points (a closed solid stays closed) with a normal per face corner; with two colors or more it is a
 * zip of .obj and .mtl, else the .obj alone with no material. PLY: binary little-endian, millimeters, Y up, the same
 * shared points as doubles with a color each, no normals (a reader works them out from the faces).
 * WRL (VRML 97) and AMF (0.16 MW.1087): one named shape / object per scene object in its color, placements baked in, the numbers in `unit`
 * (mm, in or m; the unit is named in the file); PartCraft's Y up goes in as is (VRML is Y up; AMF is written as the numbers are). AMF is plain XML.
 * A color is the copy's own color, else the part's finish color (render-finishes.js resolveAppearance).
 */
import { referenceImports } from './refimport.js';   // MW.1345
import { creased, glbScene, zipStored, oneLine, colourGroups, propLines, unitScale } from './export.js';
import { glbToGltf } from './io/meshfmt/gltf-text.js';   // 0.16 MW.1714: glTF text, copied from lib/meshfmt
import { fieldsOf, valueTextOf } from './part-props.js';   // 0.16 ORS4.39
import { resolveAppearance } from './render-finishes.js';
import { bodyLabel, WHOLE_PART } from './bodies.js';
import { triangleColors } from './face-colors.js';   // 0.15 MW.746
import { upFor, turnScene } from './mesh-up.js';   // 0.16 MW.1142: the Up axis setting
import { vrmlText } from './io/meshfmt/write-vrml.js';   // 0.16 MW.1087: the two writers, copied from lib/meshfmt by tools/meshfmt/sync.mjs
import { amfText } from './io/meshfmt/write-amf.js';
import { scadText } from './io/meshfmt/write-scad.js';   // 0.16 MW.1195
const NO_COLOR = '#c8c8c8';   // triangles nobody colored, when others of the object are

export const MESH_KINDS = ['obj', 'glb', 'gltf', 'ply', 'wrl', 'amf', 'scad'];
const MIME = { gltf: 'model/gltf+json', glb: 'model/gltf-binary', obj: 'model/obj', ply: 'application/octet-stream', zip: 'application/zip', wrl: 'model/vrml', amf: 'application/x-amf', scad: 'text/plain' };
/** 0.16 MW.1714: the glTF files (.glb, .gltf): meters, the format's unit, unless a person asks for millimeters. The app sets get / set. */
export const GLTF_UNITS = ['m', 'mm'];
export const gltfUnitPref = { get: () => 'm', set: () => {} };
export const cleanGltfUnit = (u) => (u === 'mm' ? 'mm' : 'm');
/** 0.16 MW.1087: the unit a mesh file (STL, 3MF, OBJ; 0.16 MW.1714) or a VRML or AMF file is written in (mm, in, m); the app sets get / set (the setting, kept with the others). */
export const MESH_UNITS = ['mm', 'in', 'm'];
export const meshUnitPref = { get: () => 'mm', set: () => {} };
export const cleanMeshUnit = (u) => (MESH_UNITS.includes(u) ? u : 'mm');
const HEX = /^#[0-9a-f]{6}$/i;

/** Only the points the triangles use, in doubles (hidden bodies leave points behind in the shared list). */
function used(mesh) {
  const P = mesh.positions, I = mesh.indices, map = new Map(), pos = [], idx = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) {
    let n = map.get(I[i]);
    if (n === undefined) { n = map.size; map.set(I[i], n); pos.push(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]); }
    idx[i] = n;
  }
  return { positions: Float64Array.from(pos), indices: idx };
}

/** 0.16 ORS4.39: the part's own properties, as [{ name, value }] words for a file (yes / no in English: a file is not in the person's language). */
export const propsOf = (part) => fieldsOf(part).map((f) => ({ name: f.name, value: f.kind === 'yesno' ? (f.value ? 'yes' : 'no') : valueTextOf(part, f) })).filter((p) => p.value !== '' && p.value !== undefined);

function partObjects(part, mesh, name = 'part', inlays = []) {   // inlays (0.14 MW.414): Flush Emboss pieces, each a second colored object
  const nm = oneLine(part?.name || name);
  const fin = resolveAppearance(part).color, own = colourGroups(mesh);   // 0.14 MW.418: the colours a STEP file gave (one object per colour; none = the part's finish)
  if (own) return { name: nm, objects: [...own.map((g, i) => ({ name: nm, key: 'part' + i, mesh: used(g), color: g.color || fin, matrix: null })), ...inlays.map((q, i) => ({ name: oneLine(q.name), key: 'inlay' + i, mesh: used(q), color: q.color, matrix: null }))] };
  return { name: nm, objects: [{ name: nm, key: 'part', mesh: used(mesh), color: resolveAppearance(part).color, matrix: null }, ...inlays.map((q, i) => ({ name: oneLine(q.name), key: 'inlay' + i, mesh: used(q), color: q.color, matrix: null }))] };
}

export function partScene(part, mesh, name = 'part', inlays = []) {
  const scene = partObjects(part, mesh, name, inlays), props = propsOf(part);
  return props.length ? { ...scene, props } : scene;   // 0.16 ORS4.39: OBJ, PLY and GLB carry them; the others leave them out
}

/**
 * 0.16 MW.1087: a part for VRML or AMF: one named object per body (regen.faceBody over mesh.triFace) in the body's color: the color most of its
 * triangles were painted (face-colors.js), else the part's finish. One body, a STEP file's colors, or no body list: partScene as before.
 */
export function bodyScene(part, regen, mesh, name = 'part', inlays = []) {
  const flat = partScene(part, mesh, name, inlays), fb = regen?.faceBody, tf = mesh?.triFace;
  if (!fb || !tf || !mesh.indices?.length || colourGroups(mesh)) return flat;
  const by = new Map();
  for (let t = 0; t < tf.length; t++) { const id = fb[tf[t]]; if (!by.has(id)) by.set(id, []); by.get(id).push(t); }
  if (by.size < 2) return flat;
  const paint = triangleColors(part.faceColors, regen?.faces, mesh, part.featureColors), fin = resolveAppearance(part).color, nm = oneLine(part?.name || name);
  const objects = [...by].map(([id, tris], k) => {
    const I = new Uint32Array(tris.length * 3), count = new Map();
    tris.forEach((t, i) => { I[i * 3] = mesh.indices[t * 3]; I[i * 3 + 1] = mesh.indices[t * 3 + 1]; I[i * 3 + 2] = mesh.indices[t * 3 + 2]; const c = paint && paint[t]; if (c) count.set(c, (count.get(c) || 0) + 1); });
    const top = [...count].sort((a, b) => b[1] - a[1])[0];
    const own = (regen.bodies || []).find((b) => b.id === id)?.colour;
    return { name: id ? oneLine(bodyLabel(part, id)) : nm + ' ' + (k + 1), key: 'body' + k, mesh: used({ positions: mesh.positions, indices: I }), color: top ? top[0] : HEX.test(own || '') ? own : fin, matrix: null };
  });
  return { name: nm, objects: [...objects, ...flat.objects.slice(1)] };   // the inlays (partScene's objects after the part's own) follow
}

/**
 * 0.16 MW.1714: a part for OBJ and glTF: one closed object per body. One body: partScene as it always was. Where the colors of a STEP
 * file divide a surface, a body keeps them as colors of its triangles (one object, never an open sheet of one color).
 */
export function splitScene(part, regen, mesh, name = 'part', inlays = []) {
  const flat = partScene(part, mesh, name, inlays), fb = regen?.faceBody, tf = mesh?.triFace;
  if (!fb || !tf || !mesh.indices?.length) return flat;
  const by = new Map();
  for (let t = 0; t < tf.length; t++) { const id = fb[tf[t]]; if (!by.has(id)) by.set(id, []); by.get(id).push(t); }
  const groups = colourGroups(mesh);
  if (by.size < 2 || (groups && groups.every(closedPiece))) return flat;
  const fin = resolveAppearance(part).color, nm = oneLine(part?.name || name);
  const objects = [...by].map(([id, tris], k) => {
    const I = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => { I[i * 3] = mesh.indices[t * 3]; I[i * 3 + 1] = mesh.indices[t * 3 + 1]; I[i * 3 + 2] = mesh.indices[t * 3 + 2]; });
    const tri = groups ? tris.map((t) => (mesh.styles[mesh.triStyle[t]]?.colour || '').toLowerCase()).map((c) => (HEX.test(c) ? c : fin)) : null;
    return { name: id ? oneLine(bodyLabel(part, id)) : nm + ' ' + (k + 1), key: 'body' + k, mesh: used({ positions: mesh.positions, indices: I }), color: tri ? tri[0] : fin, matrix: null, ...(tri && new Set(tri).size > 1 ? { triColors: tri } : {}) };
  });
  return { ...flat, objects: [...objects, ...flat.objects.filter((o) => o.key.startsWith('inlay'))] };
}

/** 0.16 MW.1714: the 3MF objects of a plain export: threeMfObjects, and one object per body when there are two or more (never one merged mesh). */
export function threeMfBodies(part, regen, mesh, name, inlays = [], perBody = false) {
  const got = threeMfObjects(part, regen, mesh, name, inlays, perBody);
  if (got || !regen?.faceBody || !mesh?.triFace) return got;
  return new Set(Array.from(mesh.triFace, (f) => regen.faceBody[f])).size > 1 ? threeMfObjects(part, regen, mesh, name, inlays, true) : got;
}

/** MW.1540: does every edge of this piece have its partner (by the points' places)? A piece of one color that does not is part of a
 *  surface another color shares: written as an object of its own it would be an open sheet. */
function closedPiece({ positions: P, indices: I }) {
  const ids = new Map(), at = new Int32Array(P.length / 3);
  for (let i = 0; i < at.length; i++) { const k = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]; let n = ids.get(k); if (n === undefined) { n = ids.size; ids.set(k, n); } at[i] = n; }
  const open = new Map();
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const u = at[I[t + k]], v = at[I[t + (k + 1) % 3]], back = v + ',' + u, n = open.get(back);
    if (n) { if (n === 1) open.delete(back); else open.set(back, n - 1); } else open.set(u + ',' + v, (open.get(u + ',' + v) || 0) + 1);
  }
  return !open.size;
}

/** 0.14 MW.319: the part's own chosen finish color ('#rrggbb'), or null when it was never given one (then a 3MF stays as it always was). */
export const chosenColor = (part) => { const a = part ? resolveAppearance(part) : null; return a && a.from === 'chosen' && HEX.test(a.color || '') ? a.color.toLowerCase() : null; };

/**
 * 0.14 MW.319: THE one gathering of a part for a 3MF, every plain export path asks here → objects for export.js threeMf, or null (= write the mesh as before).
 *   inlays (MW.414): Flush Emboss pieces, a second colored object each (the part keeps its finish color as it did)
 *   a part with the colors of its file (STEP, 3MF): null when each color is closed surfaces of its own (one object per color, MW.418);
 *   where colors divide a surface, the bodies as objects with the color of each triangle in triColors (MW.1540)
 *   a part with a chosen finish color: one named object per body (regen.faceBody over mesh.triFace) with that color; one body = one object
 */
export function threeMfObjects(part, regen, mesh, name, inlays = [], perBody = false) {   // perBody (MW.1437): an object for each body, colored or not
  if (!part || !mesh?.indices?.length) return null;
  if (part.printObjects?.off === true || part.printObjects?.one === true) perBody = true;   // MW.1761: the choice is about bodies
  // MW.1761: see-through bodies are written with their alpha; an object needs a color to carry it
  const seeing = seeThroughOf(part), alphaOf = (id) => (seeing ? seeing(id) : 1);
  const withAlpha = (o, a) => (a < 1 ? { ...o, color: o.color || NO_COLOR, alpha: a } : o);
  // imported solids on the mesh kernel name their faces' bodies apart (MW.1549); read only when the bodies matter here
  const fb = regen?.faceBody || (seeing || perBody ? regen?.importFaceBody : null);
  const whole = alphaOf(WHOLE_PART);
  let differs = false;
  if (seeing && fb && mesh.triFace) { const got = new Set(Array.from(mesh.triFace, (f) => alphaOf(fb[f]))); differs = got.size > 1; }
  const layers = referenceImports(part).filter((b) => b.layer);   // MW.1345: exportBodies put them last in the mesh: each is an object of its own color
  if (layers.length) {
    const tail = layers.reduce((n, b) => n + b.indices.length, 0), head = mesh.indices.subarray(0, Math.max(0, mesh.indices.length - tail));
    return [...(head.length ? [withAlpha({ id: 'part', name: oneLine(name || part.name || 'part'), color: chosenColor(part) || NO_COLOR, ...used({ positions: mesh.positions, indices: head }) }, whole)] : []),
      ...layers.map((b) => ({ id: b.id, name: oneLine(b.name), color: b.colour, positions: b.positions, indices: b.indices })), ...inlays.map((q) => ({ id: 'inlay:' + q.id, name: oneLine(q.name), color: q.color, positions: q.positions, indices: q.indices }))];
  }
  const fin = chosenColor(part), nm = oneLine(name || part.name || 'part');
  const piece = (q) => ({ id: 'inlay:' + q.id, name: oneLine(q.name), color: q.color, positions: q.positions, indices: q.indices });
  // 0.15 MW.746: colors given to single faces go in per triangle, over the body's color (the finish, else the imported file's, else grey)
  const faces = triangleColors(part.faceColors, regen?.faces, mesh, part.featureColors);
  const filed = !!colourGroups(mesh);
  const fileColor = (t) => (filed ? mesh.styles[mesh.triStyle[t]]?.colour?.toLowerCase() || null : null);
  const tri = faces || filed ? Array.from({ length: mesh.indices.length / 3 }, (_, t) => faces?.[t] || fileColor(t)) : null;
  // MW.1540: an object needs a color of its own for its triangles to have one. With the file's colors: the finish or grey when some
  // triangle has none (it then has the object's), else the color most of its triangles have, so no color is listed that is not there.
  const fileOwn = (tris) => {
    const n = new Map();
    for (const t of tris || tri.keys()) { if (!tri[t]) return fin || NO_COLOR; n.set(tri[t], (n.get(tri[t]) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || fin || NO_COLOR;
  };
  const own = fin || (faces ? NO_COLOR : null);
  const painted = (o, tris) => (tri ? { ...o, triColors: tris ? tris.map((t) => tri[t]) : tri } : o);
  if (inlays.length && !perBody && !differs) return [withAlpha(painted({ id: 'part', name: nm, color: filed ? fileOwn() : resolveAppearance(part).color, positions: mesh.positions, indices: mesh.indices }), seeing && mesh.triFace && fb ? alphaOf(fb[mesh.triFace[0]]) : whole), ...inlays.map(piece)];
  if (!perBody && !faces && !seeing && (filed ? colourGroups(mesh).every(closedPiece) : !fin)) return null;
  const tf = mesh.triFace, by = new Map();
  if (fb && tf) for (let t = 0; t < tf.length; t++) { const id = fb[tf[t]]; if (!by.has(id)) by.set(id, []); by.get(id).push(t); }
  else if (perBody) { const shells = shellTriangles(mesh); if (shells.length > 1) shells.forEach((tris, k) => by.set('shell:' + (k + 1), tris)); }   // MW.1761
  if (by.size < 2) return [withAlpha(painted({ id: 'part', name: nm, color: filed ? fileOwn() : own, positions: mesh.positions, indices: mesh.indices }), by.size ? alphaOf([...by.keys()][0]) : whole)];
  const bodies = [...by].map(([id, tris]) => {
    const I = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => { I[i * 3] = mesh.indices[t * 3]; I[i * 3 + 1] = mesh.indices[t * 3 + 1]; I[i * 3 + 2] = mesh.indices[t * 3 + 2]; });
    const color = filed ? fileOwn(tris) : own;
    return withAlpha(painted({ id: String(id || 'part'), name: oneLine(String(id).startsWith('shell:') ? nm + ' ' + String(id).slice(6) : id ? bodyLabel(part, id) : nm), color, ...used({ positions: mesh.positions, indices: I }) }, tris), alphaOf(id));
  });
  return perBody || differs ? [...bodies, ...inlays.map(piece)] : bodies;
}

/** MW.1761: a mesh whose kernel does not say which body a face is, as its separate shells: [triangle numbers] per body, in the order
 *  the mesh holds them. A shell turned inward (a hollow inside a body) goes with the smallest shell whose box holds it. */
export function shellTriangles({ positions: P, indices: I }) {
  const ids = new Map(), of = new Int32Array(P.length / 3), up = [];
  for (let v = 0; v < P.length / 3; v++) {
    const k = Math.round(P[v * 3] * 1e4) + ',' + Math.round(P[v * 3 + 1] * 1e4) + ',' + Math.round(P[v * 3 + 2] * 1e4);
    let n = ids.get(k);
    if (n === undefined) { ids.set(k, n = up.length); up.push(n); }
    of[v] = n;
  }
  const find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < I.length; t += 3) for (let k = 1; k < 3; k++) up[find(of[I[t]])] = find(of[I[t + k]]);
  const shells = new Map();
  for (let t = 0; t < I.length / 3; t++) {
    const r = find(of[I[t * 3]]);
    let s = shells.get(r);
    if (!s) shells.set(r, s = { tris: [], volume: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], at: I[t * 3] * 3 });
    s.tris.push(t);
    const [a, b, c] = [0, 1, 2].map((k) => I[t * 3 + k] * 3), o = s.at;
    const ax = P[a] - P[o], ay = P[a + 1] - P[o + 1], az = P[a + 2] - P[o + 2], bx = P[b] - P[o], by = P[b + 1] - P[o + 1], bz = P[b + 2] - P[o + 2], cx = P[c] - P[o], cy = P[c + 1] - P[o + 1], cz = P[c + 2] - P[o + 2];
    s.volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) { const x = P[v + k]; if (x < s.min[k]) s.min[k] = x; if (x > s.max[k]) s.max[k] = x; }
  }
  const outer = [...shells.values()].filter((s) => s.volume >= 0), inner = [...shells.values()].filter((s) => s.volume < 0);
  for (const h of inner) {
    const host = outer.filter((s) => [0, 1, 2].every((k) => s.min[k] <= h.min[k] && s.max[k] >= h.max[k])).sort((a, b) => a.volume - b.volume)[0];
    if (host) for (const t of h.tris) host.tris.push(t); else outer.push(h);
  }
  return outer.map((s) => s.tris.sort((a, b) => a - b));
}

/** MW.1761: the see-through of a part's bodies → (body id) → opacity 0.1…1 (the body's own, else the whole part's), or null (all solid). */
export function seeThroughOf(part) {
  const info = part?.bodyInfo;
  if (!info || !Object.values(info).some((e) => e?.opacity < 1)) return null;
  return (id) => info[id]?.opacity ?? info[WHOLE_PART]?.opacity ?? 1;
}

/** MW.1761: what assembly3mf needs of one part: null (solid) | { alpha } (one for the whole mesh) | { tri: [alpha per triangle] }. */
export function seeThroughMesh(part, regen, mesh) {
  const of = seeThroughOf(part);
  if (!of) return null;
  const fb = regen?.faceBody || regen?.importFaceBody, tf = mesh?.triFace;
  if (!fb || !tf) return of(WHOLE_PART) < 1 ? { alpha: of(WHOLE_PART) } : null;
  const tri = Array.from(tf, (f) => of(fb[f]));
  if (tri.every((a) => a === tri[0])) return tri[0] < 1 ? { alpha: tri[0] } : null;
  return { tri };
}

export function assemblyScene(asm, builds, world, name = 'assembly') {
  const meshes = new Map(), objects = [];
  for (const inst of asm.instances || []) {
    if (inst.hidden) continue;
    const entry = asm.parts[inst.part], built = builds.get(inst.part), M = world.get(inst.id);
    if (!entry || !built?.mesh || !M) continue;
    const inner = entry.part && typeof entry.part === 'object' ? entry.part : entry;
    if (!meshes.has(inst.part)) meshes.set(inst.part, used(built.mesh));
    const color = HEX.test(inst.color || '') ? inst.color.toLowerCase() : resolveAppearance(inner, inner.material || entry.material).color;
    objects.push({ name: oneLine(inst.name || entry.name || inner.name || 'part'), key: inst.part, mesh: meshes.get(inst.part), color, matrix: Array.from(M) });
  }
  return { name: oneLine(asm.name || name), objects };
}

// ---------------------------------------------------------------- placements

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const det3 = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
const point = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
/** A direction under a placement (placements are rigid or mirrored: no uneven scale). */
function turn(m, x, y, z) {
  const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z], l = Math.hypot(...v) || 1;
  return v.map((c) => c / l);
}
/** The corners of triangle t, wound the other way under a mirrored placement. */
const corners = (flip, t) => (flip ? [t * 3, t * 3 + 2, t * 3 + 1] : [t * 3, t * 3 + 1, t * 3 + 2]);
const num = (v) => (Math.abs(v) < 1e-9 ? '0' : String(Number(v.toPrecision(12))));

// ---------------------------------------------------------------- GLB

function glb(scene, unit = 'm') {   // unit (0.16 MW.1714): 'm' the format's; 'mm' when asked for
  const k1 = unit === 'mm' ? 1 : 0.001;
  const geoms = [], geomOf = new Map(), materials = [], matOf = new Map(), meshes = [], meshOf = new Map(), nodes = [];
  const material = (c) => { if (!matOf.has(c)) { matOf.set(c, materials.length); materials.push({ name: matName(c), color: c }); } return matOf.get(c); };
  const geometry = (key, mesh) => {
    if (!geomOf.has(key)) {
      const { pos, nor, idx } = creased(mesh);
      geomOf.set(key, geoms.length);
      geoms.push({ position: Float32Array.from(pos, (v) => v * k1), normal: Float32Array.from(nor), indices: idx });
    }
    return geomOf.get(key);
  };
  for (const o of scene.objects) {
    const key = o.key + '|' + o.color;
    if (!meshOf.has(key)) {
      meshOf.set(key, meshes.length);
      if (o.triColors) {   // one mesh, a primitive per color
        const prims = [...new Set(o.triColors)].map((c) => ({ geom: geometry(o.key + '#' + c, used({ positions: o.mesh.positions, indices: o.mesh.indices.filter((_, i) => o.triColors[Math.floor(i / 3)] === c) })), material: material(c) }));
        meshes.push({ name: o.name, ...prims[0], more: prims.slice(1) });
      } else meshes.push({ name: o.name, geom: geometry(o.key, o.mesh), material: material(o.color) });
    }
    const M = o.matrix && o.matrix.some((v, i) => v !== IDENTITY[i]) ? o.matrix.map((v, i) => (i >= 12 && i < 15 ? v * k1 : v)) : null;
    nodes.push({ name: o.name, mesh: meshOf.get(key), matrix: M });
  }
  return glbScene({ geoms, materials, meshes, nodes, props: scene.props, note: unit === 'mm' ? { unit: 'millimeter', note: 'Numbers are in millimeters. The glTF unit is the meter, so other programs will read them as meters.' } : null });
}

// ---------------------------------------------------------------- OBJ

const matName = (hex) => 'color_' + hex.slice(1).toLowerCase();

const UNIT_WORD = { mm: 'millimeters', m: 'meters', in: 'inches' };
export function objFiles(scene, base = 'part', up = 'y', unit = 'mm') {
  const k1 = unitScale(unit);
  const colors = [...new Set(scene.objects.flatMap((o) => o.triColors || [o.color]))], withMtl = colors.length > 1;
  const stem = oneLine(base).replace(/[\s\\/#]+/g, '_') || 'part';
  const out = ['# PartCraft OBJ', `# ${UNIT_WORD[unit] || UNIT_WORD.mm}, ${up === 'z' ? 'Z' : 'Y'} up`, ...propLines(scene.props, '#')];
  if (withMtl) out.push(`mtllib ${stem}.mtl`);
  let nv = 1, nn = 1;
  for (const o of scene.objects) {
    const M = o.matrix || IDENTITY, flip = det3(M) < 0, P = o.mesh.positions, I = o.mesh.indices;
    out.push(`o ${o.name.replace(/\\+$/, '') || 'part'}`);   // a trailing backslash would join the next line on
    for (let i = 0; i < P.length; i += 3) { const q = point(M, P[i], P[i + 1], P[i + 2]); out.push('v ' + (k1 === 1 ? q : q.map((v) => v * k1)).map(num).join(' ')); }
    const { nor, idx } = creased(o.mesh), seen = new Map(), at = new Array(idx.length);
    for (let c = 0; c < idx.length; c++) {
      const k = idx[c] * 3, line = 'vn ' + turn(M, nor[k], nor[k + 1], nor[k + 2]).map((v) => String(Number(v.toFixed(6)))).join(' ');
      let n = seen.get(line);
      if (n === undefined) { n = seen.size; seen.set(line, n); out.push(line); }
      at[c] = n;
    }
    if (withMtl && !o.triColors) out.push('usemtl ' + matName(o.color));
    let cur = null;
    for (let t = 0; t < I.length / 3; t++) {
      if (withMtl && o.triColors && o.triColors[t] !== cur) { cur = o.triColors[t]; out.push('usemtl ' + matName(cur)); }
      out.push('f ' + corners(flip, t).map((c) => `${nv + I[c]}//${nn + at[c]}`).join(' '));
    }
    nv += P.length / 3; nn += seen.size;
  }
  const obj = out.join('\n') + '\n';
  if (!withMtl) return { obj, mtl: null, stem };
  const mtl = ['# PartCraft materials: plain colors (sRGB)', ...colors.flatMap((c) => [`newmtl ${matName(c)}`, 'Kd ' + [1, 3, 5].map((k) => (parseInt(c.slice(k, k + 2), 16) / 255).toFixed(6)).join(' ')])].join('\n') + '\n';
  return { obj, mtl, stem };
}

// ---------------------------------------------------------------- PLY

export function plyBytes(scene, up = 'y') {
  const nv = scene.objects.reduce((s, o) => s + o.mesh.positions.length / 3, 0), nf = scene.objects.reduce((s, o) => s + o.mesh.indices.length / 3, 0);
  const head = new TextEncoder().encode(['ply', 'format binary_little_endian 1.0', `comment PartCraft PLY, millimeters, ${up === 'z' ? 'Z' : 'Y'} up`, ...propLines(scene.props, 'comment'), ...scene.objects.map((o) => 'comment object ' + o.name),
    `element vertex ${nv}`, 'property double x', 'property double y', 'property double z', 'property uchar red', 'property uchar green', 'property uchar blue',
    `element face ${nf}`, 'property list uchar int vertex_indices', 'end_header'].join('\n') + '\n');
  const out = new Uint8Array(head.length + nv * 27 + nf * 13), dv = new DataView(out.buffer);
  out.set(head, 0);
  let at = head.length;
  for (const o of scene.objects) {
    const M = o.matrix || IDENTITY, P = o.mesh.positions, rgb = [1, 3, 5].map((k) => parseInt(o.color.slice(k, k + 2), 16));
    for (let i = 0; i < P.length; i += 3) {
      for (const v of point(M, P[i], P[i + 1], P[i + 2])) { dv.setFloat64(at, v, true); at += 8; }
      for (const c of rgb) out[at++] = c;
    }
  }
  let base = 0;
  for (const o of scene.objects) {
    const flip = det3(o.matrix || IDENTITY) < 0, I = o.mesh.indices;
    for (let t = 0; t < I.length / 3; t++) {
      out[at++] = 3;
      for (const c of corners(flip, t)) { dv.setInt32(at, base + I[c], true); at += 4; }
    }
    base += o.mesh.positions.length / 3;
  }
  return out;
}

// ---------------------------------------------------------------- VRML, AMF (lib/meshfmt writers)

/** The objects with their placements applied (a mirrored placement turns its triangles round), in the writers' plain shape. */
export function placedObjects(scene) {
  return scene.objects.map((o) => {
    const M = o.matrix || IDENTITY, flip = det3(M) < 0, P = o.mesh.positions, I = o.mesh.indices, pos = new Float64Array(P.length), idx = new Uint32Array(I.length);
    for (let i = 0; i < P.length; i += 3) { const q = point(M, P[i], P[i + 1], P[i + 2]); pos[i] = q[0]; pos[i + 1] = q[1]; pos[i + 2] = q[2]; }
    for (let t = 0; t < I.length / 3; t++) { const c = corners(flip, t); idx[t * 3] = I[c[0]]; idx[t * 3 + 1] = I[c[1]]; idx[t * 3 + 2] = I[c[2]]; }
    return { name: o.name, color: o.color, positions: pos, indices: idx };
  });
}
const AMF_UNIT = { mm: 'millimeter', in: 'inch', m: 'meter' };

/**
 * 0.16 MW.1195: the scene as a script. A part shared by several placed copies (the same mesh in more than one object) is ONE module and
 * one multmatrix call per copy; every other object is written with its placement applied. Millimeters, and the scene is already Z up.
 */
export function scadParts(scene) {
  const users = new Map(); for (const o of scene.objects) users.set(o.mesh, (users.get(o.mesh) || 0) + 1);
  const objects = [], instances = [], at = new Map();
  for (const o of scene.objects) {
    if (users.get(o.mesh) < 2) { objects.push(placedObjects({ objects: [o] })[0]); continue; }
    if (!at.has(o.mesh)) { at.set(o.mesh, objects.length); objects.push({ name: o.name, color: o.color, positions: o.mesh.positions, indices: o.mesh.indices }); }
    instances.push({ object: at.get(o.mesh), matrix: o.matrix || IDENTITY, color: o.color });
  }
  return { objects, instances };
}

// ----------------------------------------------------------------

export function writeMesh(kind, scene, base = 'part', opts = {}) {
  if (!MESH_KINDS.includes(kind)) throw new Error('writeMesh: glb, gltf, obj, ply, wrl, amf or scad');   // the callers pass these only
  if (!scene.objects.length) throw new Error('writeMesh: nothing to write');   // the callers check first
  const gl = kind === 'glb' || kind === 'gltf';   // 0.16 MW.1714
  const up = opts.up ?? upFor(kind);   // 0.16 MW.1142: 'y' (the model's own) or 'z' (the whole scene turned as one); GLB is always Y up
  if (up === 'z' && !gl) scene = turnScene(scene);
  const facts = { triangles: scene.objects.reduce((s, o) => s + o.mesh.indices.length / 3, 0), colors: new Set(scene.objects.map((o) => o.color)).size, objects: scene.objects.length };
  if (gl) {
    const unit = cleanGltfUnit(opts.gltfUnit ?? gltfUnitPref.get()), bytes = glb(scene, unit);
    return { data: kind === 'gltf' ? glbToGltf(bytes) : bytes, ext: kind, mime: MIME[kind], unit, up: 'y', ...facts };
  }
  if (kind === 'ply') return { data: plyBytes(scene, up), ext: 'ply', mime: MIME.ply, up, ...facts };
  if (kind === 'scad') {   // 0.16 MW.1195: Z up and millimeters always (the scene was turned above); the part's kept steps are not written, only its shape
    const { objects, instances } = scadParts(scene), r = scadText(objects, { from: 'mm', unit: 'mm', name: scene.name || base, instances });
    return { data: new TextEncoder().encode(r.text), ext: 'scad', mime: MIME.scad, unit: 'mm', up: 'z', open: r.report.open, calls: r.report.calls, ...facts };
  }
  if (kind === 'wrl' || kind === 'amf') {   // 0.16 MW.1087: the unit and the axis are handled in the writers, once
    const unit = cleanMeshUnit(opts.unit ?? meshUnitPref.get()), objs = placedObjects(scene);
    const text = kind === 'wrl' ? vrmlText(objs, { from: 'mm', unit, up: 'y', name: (scene.name || base) + (up === 'z' ? ' (Z up)' : '') }) : amfText(objs, { from: 'mm', unit: AMF_UNIT[unit], name: (scene.name || base) + (up === 'z' ? ' (Z up)' : '') });
    return { data: new TextEncoder().encode(text), ext: kind, mime: MIME[kind], unit, up, ...facts };
  }
  const unit = cleanMeshUnit(opts.unit ?? meshUnitPref.get()), f = objFiles(scene, base, up, unit);   // 0.16 MW.1714
  if (!f.mtl) return { data: new TextEncoder().encode(f.obj), ext: 'obj', mime: MIME.obj, unit, up, ...facts };
  return { data: zipStored([{ name: f.stem + '.obj', data: f.obj }, { name: f.stem + '.mtl', data: f.mtl }]), ext: 'zip', mime: MIME.zip, unit, up, ...facts };
}
