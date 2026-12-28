/* SPDX-License-Identifier: Apache-2.0 */
/**
 * handoff-pc.js — PartCraft's side of the render hand-off (render/handoff.js has the package and the manifest). DOM-free.
 * The Render dialog's `handoff(settings, {w, h})` option is made here:
 *
 *   pcHandoff({ build, name, appVersion }) → async (settings, { w, h, frames?, glb? }) → package { manifest, files }
 *     build = makeScene's function in ws-render.js: the same scene the dialog renders (hidden bodies left out, the lamps on)
 *     glb: true adds scene.glb, for engines that read glTF, not USD
 *
 * The files are written from that scene, not from the part: the camera, sun, lamps and ground in the manifest are in the scene's
 * stage (Y up, the model inside a sphere of radius 1), so the geometry has to be too. The section cut is applied here (open cut,
 * no caps). Colors are flat: a textured finish and decals are not carried (decals are left out, not painted as solid patches).
 */
import { cleanSettings } from './render/looks.js';
import { buildManifest, buildPackage } from './render/handoff.js';
import { material as libMaterial } from './render/materials.js';
import { OPENPBR_DEFAULTS } from './render/pt-pack.js';
import { UsdBuilder, identifier } from './usd/index.js';

/** The scene's Y up → the USD stage's Z up: (x, y, z) → (x, −z, y), column-major. */
export const TO_STAGE = Object.freeze([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1]);
const matName = (key) => 'mat_' + identifier(String(key).replace(/^mat:/, ''));
const primOf = (key) => '/World/Looks/' + matName(key);
const linear = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return +(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(5); });

/** Keep the part of a polygon (corners {p, n}) with n·p ≤ d. */
function clipPolygon(poly, plane) {
  const out = [], side = (c) => plane.n[0] * c.p[0] + plane.n[1] * c.p[1] + plane.n[2] * c.p[2] - plane.d;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
    if (sa <= 0) out.push(a);
    if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) {
      const t = sa / (sa - sb), mix = (u, v) => u.map((x, k) => x + (v[k] - x) * t);
      out.push({ p: mix(a.p, b.p), n: mix(a.n, b.n) });
    }
  }
  return out;
}

/** One placed item as loose triangles in scene space: { points, normals } (9 numbers a triangle each), the cut applied. */
export function bake(item, planes = []) {
  const P = item.geometry.attributes.position.array, N = item.geometry.attributes.normal.array, m = item.matrix;
  // a mirrored placement turns the triangles inside out: their order is swapped back
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  const corner = (i) => {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2];
    const n = [m[0] * a + m[4] * b + m[8] * c, m[1] * a + m[5] * b + m[9] * c, m[2] * a + m[6] * b + m[10] * c];
    const l = Math.hypot(...n) || 1;
    return { p: [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]], n: n.map((v) => v / l) };
  };
  const points = [], normals = [];
  for (let i = 0; i + 2 < P.length / 3; i += 3) {
    let poly = det < 0 ? [corner(i), corner(i + 2), corner(i + 1)] : [corner(i), corner(i + 1), corner(i + 2)];
    for (const plane of planes) if (poly.length) poly = clipPolygon(poly, plane);
    for (let k = 1; k + 1 < poly.length; k++) for (const c of [poly[0], poly[k], poly[k + 1]]) { points.push(...c.p); normals.push(...c.n); }
  }
  return { points: Float32Array.from(points), normals: Float32Array.from(normals) };
}

/** The parts as a binary glTF (Y up): one node per placed body, flat colors. */
function glbOf(parts, materials) {
  const json = { asset: { version: '2.0', generator: 'CadCraft PartCraft' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
  const chunks = [];
  let bytes = 0;
  const accessor = (data, bounds) => {
    json.bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: data.byteLength, target: 34962 });
    chunks.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    bytes += data.byteLength;
    const a = { bufferView: json.bufferViews.length - 1, componentType: 5126, count: data.length / 3, type: 'VEC3' };
    if (bounds) {
      a.min = [Infinity, Infinity, Infinity]; a.max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < data.length; i++) { const k = i % 3; a.min[k] = Math.min(a.min[k], data[i]); a.max[k] = Math.max(a.max[k], data[i]); }
    }
    return json.accessors.push(a) - 1;
  };
  const index = new Map();
  for (const m of materials) {
    if (m.key === '__ground') continue;
    const p = { ...OPENPBR_DEFAULTS, ...m.openpbr }, alpha = p.transmission_weight > 0 ? Math.max(0.05, 1 - p.transmission_weight) : 1;
    index.set(m.key, json.materials.push({ name: 'Material ' + m.key.replace(/^mat:/, ''), pbrMetallicRoughness: { baseColorFactor: [...p.base_color, alpha], metallicFactor: p.base_metalness, roughnessFactor: p.specular_roughness }, ...(alpha < 1 ? { alphaMode: 'BLEND' } : {}) }) - 1);
  }
  for (const part of parts) {
    const primitive = { attributes: { POSITION: accessor(part.points, true), NORMAL: accessor(part.normals) }, mode: 4 };
    if (index.has(part.look)) primitive.material = index.get(part.look);
    json.scenes[0].nodes.push(json.nodes.push({ mesh: json.meshes.push({ primitives: [primitive] }) - 1 }) - 1);
  }
  json.buffers[0].byteLength = bytes;
  const text = new TextEncoder().encode(JSON.stringify(json)), jsonLen = Math.ceil(text.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jsonLen + 8 + bytes), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.length, true);
  v.setUint32(12, jsonLen, true); v.setUint32(16, 0x4e4f534a, true);
  out.fill(32, 20, 20 + jsonLen); out.set(text, 20);
  v.setUint32(20 + jsonLen, bytes, true); v.setUint32(24 + jsonLen, 0x004e4942, true);
  let o = 28 + jsonLen;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export function pcHandoff({ build, name = 'Part', appVersion = '' }) {
  return async (settingsIn, { w, h, frames = null, glb = false }) => {
    const settings = cleanSettings({ ...settingsIn, mode: 'hq' });
    const built = build();
    try {
      // decals are pictures on a face: without the picture they would be solid patches, so they are not sent
      const scene = { ...built, camera: built.camera, items: built.items.filter((it) => !String(it.look).startsWith('mat:dcl-')) };
      const parts = scene.items.map((it) => ({ look: it.look, ...bake(it, scene.clip || []) })).filter((p) => p.points.length);
      const manifest = buildManifest({ app: 'PartCraft', appVersion, scene, settings, w, h, usdFile: 'scene.usdc', primOf, toStage: TO_STAGE, frames, created: new Date().toISOString() });
      // PartCraft's own finishes keep AP1 numbers for the path tracer; the engines read linear Rec.709, from the finish's color
      for (const m of manifest.materials) {
        const mine = m.key.startsWith('mat:pcf-') && libMaterial(m.key.slice(4));
        if (!mine) continue;
        for (const k of ['base_color', 'transmission_color', 'emission_color']) if (m.openpbr[k]) m.openpbr[k] = linear(mine.color);
      }
      const b = new UsdBuilder({ app: 'PartCraft', appVersion, source: name, doc: name });
      const looks = new Map(manifest.materials.filter((m) => m.key !== '__ground').map((m) => [m.key, b.material(matName(m.key), m.openpbr)]));
      parts.forEach((part, i) => {
        const n = part.points.length / 3, pts = new Float32Array(n * 3), nor = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) {
          pts.set([part.points[k * 3], -part.points[k * 3 + 2], part.points[k * 3 + 1]], k * 3);
          nor.set([part.normals[k * 3], -part.normals[k * 3 + 2], part.normals[k * 3 + 1]], k * 3);
        }
        b.mesh(b.root, 'Body_' + (i + 1), { points: pts, counts: new Int32Array(n / 3).fill(3), indices: Int32Array.from({ length: n }, (_, k) => k), normals: { values: nor, interp: 'vertex' } }, { material: looks.get(part.look) });
      });
      return buildPackage({ manifest, usd: b.write('usdc'), ies: manifest.iesFiles, extra: glb ? { 'scene.glb': glbOf(parts, manifest.materials) } : {} });
    } finally { built.dispose?.(); }
  };
}
