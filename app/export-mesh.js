/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names and comments written into the files, never shown. */
/**
 * export-mesh.js — a part or an assembly as GLB, OBJ or PLY (0.14 MW.169). DOM-free.
 *
 *   partScene(part, mesh, name)                 → scene: one object, the part's name and color
 *   assemblyScene(asm, builds, world, name)     → scene: one object per placed copy that is not hidden
 *       builds = Map(part id → { mesh: { positions, indices } }), world = Map(instance id → 4×4 column-major, mm, Y up)
 *   writeMesh(kind 'glb' | 'obj' | 'ply' | 'wrl' | 'amf' | 'scad', scene, base, { unit }) → { data, ext, mime, triangles, colors, objects }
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
import { creased, glbScene, zipStored, oneLine, colourGroups, propLines } from './export.js';
import { fieldsOf, valueTextOf } from './part-props.js';   // 0.16 ORS4.39
import { resolveAppearance } from './render-finishes.js';
import { bodyLabel } from './bodies.js';
import { triangleColors } from './face-colors.js';   // 0.15 MW.746
import { upFor, turnScene } from './mesh-up.js';   // 0.16 MW.1142: the Up axis setting
import { vrmlText } from './io/meshfmt/write-vrml.js';   // 0.16 MW.1087: the two writers, copied from lib/meshfmt by tools/meshfmt/sync.mjs
import { amfText } from './io/meshfmt/write-amf.js';
import { scadText } from './io/meshfmt/write-scad.js';   // 0.16 MW.1195
const NO_COLOR = '#c8c8c8';   // triangles nobody colored, when others of the object are

export const MESH_KINDS = ['obj', 'glb', 'ply', 'wrl', 'amf', 'scad'];
const MIME = { glb: 'model/gltf-binary', obj: 'model/obj', ply: 'application/octet-stream', zip: 'application/zip', wrl: 'model/vrml', amf: 'application/x-amf', scad: 'text/plain' };
/** 0.16 MW.1087: the unit a VRML or AMF file is written in (mm, in, m); the app sets get / set (the setting, kept with the others). */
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
  const paint = triangleColors(part.faceColors, regen?.faces, mesh), fin = resolveAppearance(part).color, nm = oneLine(part?.name || name);
  const objects = [...by].map(([id, tris], k) => {
    const I = new Uint32Array(tris.length * 3), count = new Map();
    tris.forEach((t, i) => { I[i * 3] = mesh.indices[t * 3]; I[i * 3 + 1] = mesh.indices[t * 3 + 1]; I[i * 3 + 2] = mesh.indices[t * 3 + 2]; const c = paint && paint[t]; if (c) count.set(c, (count.get(c) || 0) + 1); });
    const top = [...count].sort((a, b) => b[1] - a[1])[0];
    const own = (regen.bodies || []).find((b) => b.id === id)?.colour;
    return { name: id ? oneLine(bodyLabel(part, id)) : nm + ' ' + (k + 1), key: 'body' + k, mesh: used({ positions: mesh.positions, indices: I }), color: top ? top[0] : HEX.test(own || '') ? own : fin, matrix: null };
  });
  return { name: nm, objects: [...objects, ...flat.objects.slice(1)] };   // the inlays (partScene's objects after the part's own) follow
}

/** 0.14 MW.319: the part's own chosen finish color ('#rrggbb'), or null when it was never given one (then a 3MF stays as it always was). */
export const chosenColor = (part) => { const a = part ? resolveAppearance(part) : null; return a && a.from === 'chosen' && HEX.test(a.color || '') ? a.color.toLowerCase() : null; };

/**
 * 0.14 MW.319: THE one gathering of a part for a 3MF, every plain export path asks here → objects for export.js threeMf, or null (= write the mesh as before).
 *   inlays (MW.414): Flush Emboss pieces, a second colored object each (the part keeps its finish color as it did)
 *   a part with a STEP file's colors: null, threeMf writes one object per color (MW.418)
 *   a part with a chosen finish color: one named object per body (regen.faceBody over mesh.triFace) with that color; one body = one object
 */
export function threeMfObjects(part, regen, mesh, name, inlays = []) {
  if (!part || !mesh?.indices?.length) return null;
  const fin = chosenColor(part), nm = oneLine(name || part.name || 'part');
  const piece = (q) => ({ name: oneLine(q.name), color: q.color, positions: q.positions, indices: q.indices });
  // 0.15 MW.746: colors given to single faces go in per triangle, over the body's color (the finish, else the imported file's, else grey)
  const faces = triangleColors(part.faceColors, regen?.faces, mesh);
  const fileColor = (t) => (colourGroups(mesh) ? mesh.styles[mesh.triStyle[t]]?.colour?.toLowerCase() || null : null);
  const tri = faces && faces.map((c, t) => c || fileColor(t));
  const own = fin || (faces ? NO_COLOR : null);
  const painted = (o, tris) => (tri ? { ...o, triColors: tris ? tris.map((t) => tri[t]) : tri } : o);
  if (inlays.length) return [painted({ name: nm, color: resolveAppearance(part).color, positions: mesh.positions, indices: mesh.indices }), ...inlays.map(piece)];
  if (!faces && (colourGroups(mesh) || !fin)) return null;
  const fb = regen?.faceBody, tf = mesh.triFace, by = new Map();
  if (fb && tf) for (let t = 0; t < tf.length; t++) { const id = fb[tf[t]]; if (!by.has(id)) by.set(id, []); by.get(id).push(t); }
  if (by.size < 2) return [painted({ name: nm, color: own, positions: mesh.positions, indices: mesh.indices })];
  return [...by].map(([id, tris]) => {
    const I = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => { I[i * 3] = mesh.indices[t * 3]; I[i * 3 + 1] = mesh.indices[t * 3 + 1]; I[i * 3 + 2] = mesh.indices[t * 3 + 2]; });
    return painted({ name: oneLine(id ? bodyLabel(part, id) : nm), color: own, ...used({ positions: mesh.positions, indices: I }) }, tris);
  });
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

function glb(scene) {
  const geoms = [], geomOf = new Map(), materials = [], matOf = new Map(), meshes = [], meshOf = new Map(), nodes = [];
  for (const o of scene.objects) {
    if (!geomOf.has(o.key)) {
      const { pos, nor, idx } = creased(o.mesh);
      geomOf.set(o.key, geoms.length);
      geoms.push({ position: Float32Array.from(pos, (v) => v * 0.001), normal: Float32Array.from(nor), indices: idx });
    }
    if (!matOf.has(o.color)) { matOf.set(o.color, materials.length); materials.push({ name: matName(o.color), color: o.color }); }
    const key = o.key + '|' + o.color;
    if (!meshOf.has(key)) { meshOf.set(key, meshes.length); meshes.push({ name: o.name, geom: geomOf.get(o.key), material: matOf.get(o.color) }); }
    const M = o.matrix && o.matrix.some((v, i) => v !== IDENTITY[i]) ? o.matrix.map((v, i) => (i >= 12 && i < 15 ? v * 0.001 : v)) : null;
    nodes.push({ name: o.name, mesh: meshOf.get(key), matrix: M });
  }
  return glbScene({ geoms, materials, meshes, nodes, props: scene.props });
}

// ---------------------------------------------------------------- OBJ

const matName = (hex) => 'color_' + hex.slice(1).toLowerCase();

export function objFiles(scene, base = 'part', up = 'y') {
  const colors = [...new Set(scene.objects.map((o) => o.color))], withMtl = colors.length > 1;
  const stem = oneLine(base).replace(/[\s\\/#]+/g, '_') || 'part';
  const out = ['# PartCraft OBJ', `# millimeters, ${up === 'z' ? 'Z' : 'Y'} up`, ...propLines(scene.props, '#')];
  if (withMtl) out.push(`mtllib ${stem}.mtl`);
  let nv = 1, nn = 1;
  for (const o of scene.objects) {
    const M = o.matrix || IDENTITY, flip = det3(M) < 0, P = o.mesh.positions, I = o.mesh.indices;
    out.push(`o ${o.name.replace(/\\+$/, '') || 'part'}`);   // a trailing backslash would join the next line on
    for (let i = 0; i < P.length; i += 3) out.push('v ' + point(M, P[i], P[i + 1], P[i + 2]).map(num).join(' '));
    const { nor, idx } = creased(o.mesh), seen = new Map(), at = new Array(idx.length);
    for (let c = 0; c < idx.length; c++) {
      const k = idx[c] * 3, line = 'vn ' + turn(M, nor[k], nor[k + 1], nor[k + 2]).map((v) => String(Number(v.toFixed(6)))).join(' ');
      let n = seen.get(line);
      if (n === undefined) { n = seen.size; seen.set(line, n); out.push(line); }
      at[c] = n;
    }
    if (withMtl) out.push('usemtl ' + matName(o.color));
    for (let t = 0; t < I.length / 3; t++) out.push('f ' + corners(flip, t).map((c) => `${nv + I[c]}//${nn + at[c]}`).join(' '));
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
  if (!MESH_KINDS.includes(kind)) throw new Error('writeMesh: glb, obj, ply, wrl, amf or scad');   // the callers pass these only
  if (!scene.objects.length) throw new Error('writeMesh: nothing to write');   // the callers check first
  const up = opts.up ?? upFor(kind);   // 0.16 MW.1142: 'y' (the model's own) or 'z' (the whole scene turned as one); GLB is always Y up
  if (up === 'z' && kind !== 'glb') scene = turnScene(scene);
  const facts = { triangles: scene.objects.reduce((s, o) => s + o.mesh.indices.length / 3, 0), colors: new Set(scene.objects.map((o) => o.color)).size, objects: scene.objects.length };
  if (kind === 'glb') return { data: glb(scene), ext: 'glb', mime: MIME.glb, up: 'y', ...facts };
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
  const f = objFiles(scene, base, up);
  if (!f.mtl) return { data: new TextEncoder().encode(f.obj), ext: 'obj', mime: MIME.obj, up, ...facts };
  return { data: zipStored([{ name: f.stem + '.obj', data: f.obj }, { name: f.stem + '.mtl', data: f.mtl }]), ext: 'zip', mime: MIME.zip, up, ...facts };
}
