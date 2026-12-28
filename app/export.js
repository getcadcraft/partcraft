/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export.js — files PartCraft writes (DOM-free, no library):
 *   stlBinary(mesh, name)      binary STL, millimetres, Z up (printing formats are Z-up; the model is Y-up)
 *   threeMf(mesh, name)        3MF core (one object, millimetres, Z up) in a stored zip
 *   objText(mesh, name)        OBJ text (0.14 MW.215): takes a mesh ALREADY in millimeters, Z up (as it lies on the bed)
 *   glbBinary(mesh, name)      binary glTF 2.0 (0.14 MW.215): takes the same Z-up millimeter mesh; writes meters, Y up
 *   glbScene({ geoms, materials, meshes, nodes })  the glTF container itself, several named nodes (0.14 MW.169; export-mesh.js)
 *   compactMesh(mesh)          only the vertices the triangles use (one body of a part shares the whole part's vertex list)
 *   dxfSketch(sketch, name)    a sketch as DXF R12: LINE / ARC / CIRCLE / POINT; construction on layer CONSTRUCTION
 *   dxfLoops(loops, circles)   closed 2D loops (a planar face's profile) as R12 closed POLYLINEs; a loop with a circle
 *                              (faces.js loopCircles: a round hole) as a CIRCLE
 *   stepFaceted(mesh, name)    STEP AP242 (ISO 10303-21) FACETED_BREP: planar faces merged, curved
 *                              surfaces as their facets. Model coordinates (Y up), millimetres.
 * The R12 layout follows CadCraft's dxf.js writer (header $ACADVER AC1009, LTYPE/LAYER/STYLE tables).
 */
import { byId, pointXY, arcAngles, loosePoints, curveBS, isBSCurve } from './sketch.js';
import { tessellateTol } from './sketch-spline.js';
import { allTextLoops, allTextStrokes } from './sketch-text.js';   // 0.13 MW.37: the letters (bridged when a stencil is on) are in the sketch's DXF
import { planarGroupsMesh as planarGroups, boundaryLoops } from './faces.js';
import { escXmlClean as xmlEsc } from './util.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { filamentSlots } from './print3d.js';   // 0.15 MW.746
import { asAp203 } from './step-ap203.js';
import { upFor, stlPoint } from './mesh-up.js';   // 0.16 MW.1142

const zUp = (x, y, z) => [x, -z, y];   // rotate +90° about X: model Y-up → Z-up

function triCount(mesh) { return mesh.indices.length / 3; }

/** 0.16 MW.1714: the units a mesh file's numbers can be written in (millimeters per unit), and the 3MF names of them. */
export const UNIT_MM = { mm: 1, m: 1000, in: 25.4 };
export const unitScale = (u) => 1 / (UNIT_MM[u] || 1);
const UNIT_3MF = { mm: 'millimeter', m: 'meter', in: 'inch' };

export function stlBinary(mesh, name = 'part', { up = upFor('stl'), unit = 'mm' } = {}) {   // 0.16 MW.1142: up 'z' (the usual) or 'y' (the model's own axis)
  const nt = triCount(mesh);
  const buf = new ArrayBuffer(84 + nt * 50);
  const dv = new DataView(buf);
  const k1 = unitScale(unit);   // 0.16 MW.1714: millimeters (the default) keeps the header and the numbers as they always were
  const head = ('PartCraft binary STL ' + (k1 === 1 ? '' : 'unit=' + unit + ' ') + name).slice(0, 79);   // i18n-ignore: STL file header
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i) & 0x7f);
  dv.setUint32(80, nt, true);
  const P = mesh.positions, I = mesh.indices;
  let o = 84;
  for (let t = 0; t < nt; t++) {
    const v = [0, 1, 2].map((k) => { const q = stlPoint(up, P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]); return k1 === 1 ? q : q.map((c) => c * k1); });
    const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((c) => c / l);
    for (const c of n) { dv.setFloat32(o, c, true); o += 4; }
    for (const p of v) for (const c of p) { dv.setFloat32(o, c, true); o += 4; }
    dv.setUint16(o, 0, true); o += 2;
  }
  return new Uint8Array(buf);
}

// ---------------------------------------------------------------- zip (stored) + 3MF

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** files: [{ name, data: Uint8Array | string }] → zip bytes (stored, no compression). */
export function zipStored(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
    ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, b) => s + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, csize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}

const num = (v) => { const r = Math.abs(v) < 1e-12 ? 0 : v; return Number(r.toPrecision(9)).toString(); };

/** 0.14 MW.418: a part whose mesh carries the colours a STEP file gave (mesh.styles with a colour, mesh.triStyle a style per triangle) as one piece per colour:
 *  [{ color '#rrggbb' | null (no colour of its own), positions (only the points it uses), indices }], null when the mesh has no colour. */
export function colourGroups(mesh) {
  const st = mesh && mesh.styles, ts = mesh && mesh.triStyle;
  if (!Array.isArray(st) || !ts || !st.some((x) => x && /^#[0-9a-f]{6}$/i.test(x.colour || ''))) return null;
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, groups = new Map();
  for (let t = 0; t < nt; t++) {
    const k = ts[t], c = k >= 0 && st[k] && /^#[0-9a-f]{6}$/i.test(st[k].colour || '') ? st[k].colour.toLowerCase() : '';
    let g = groups.get(c);
    if (!g) { g = { color: c || null, map: new Map(), pos: [], idx: [] }; groups.set(c, g); }
    for (let j = 0; j < 3; j++) {
      const v = I[t * 3 + j];
      let n = g.map.get(v);
      if (n === undefined) { n = g.map.size; g.map.set(v, n); g.pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      g.idx.push(n);
    }
  }
  return [...groups.values()].map((g) => ({ color: g.color, positions: Float64Array.from(g.pos), indices: Uint32Array.from(g.idx) }));
}

/** MW.1761: an opacity 0…1 as the two hex digits of a color's alpha. */
export const alphaHex = (a) => Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0').toUpperCase();

/** MW.1761: one <base> of a palette key '#RRGGBB' (solid) or '#RRGGBBAA'; the name is the color's. */
export const baseLine = (key, colorNames) => { const rgb = key.slice(0, 7); return `   <base name="${xmlEsc(colorNames?.[rgb.toLowerCase()] || rgb)}" displaycolor="${key.length > 7 ? key : key + 'FF'}"/>\n`; };

/** MW.1761: the filament numbers for palette keys: a color's number goes to one key of that color (the solid one first), so a
 *  see-through color never shares its material with the solid one. */
export function alphaFilaments(filaments, keys) {
  if (!filaments) return filaments;
  const by = Object.fromEntries(Object.entries(filaments).map(([k, v]) => [k.toUpperCase(), v])), out = {}, done = new Set();
  for (const key of [...keys].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))) {
    const rgb = key.slice(0, 7);
    if (!done.has(rgb) && by[rgb] !== undefined) { out[key] = by[rgb]; done.add(rgb); }
  }
  return out;
}

/** `objects` [{ name, color '#rrggbb' | null, positions, indices }] (0.14 MW.154): one named, colored object each; `mesh` is then not read. */
/** MW.1359: one triangle's corners as text, the corner order aside: how a support mark finds its triangle in whatever object holds it. */
const triKey = (P, I, t) => [0, 1, 2].map((k) => { const v = I[t * 3 + k] * 3; return P[v].toFixed(5) + ',' + P[v + 1].toFixed(5) + ',' + P[v + 2].toFixed(5); }).sort().join(';');

export function threeMf(mesh, name = 'part', { objects = null, colorNames = null, filaments = null, props = null, marks = null, finish = null, unit = 'mm' } = {}) {   // unit (0.16 MW.1714): mm, m or in   // marks (MW.1359) { mesh, support }: support-marks.js markedMesh; finish(parts, objectIds) → Metadata parts to add   // colorNames (0.14 MW.319) { '#rrggbb' lower case: the name typed for it }
  const groups = objects && objects.length ? null : colourGroups(mesh);   // 0.14 MW.418: the file's colours, one object each
  const entries = objects && objects.length ? objects : groups ? groups.map((g) => ({ name, ...g })) : [{ name, color: null, positions: mesh.positions, indices: mesh.indices }];
  const list = entries.flatMap((e) => e.parts || [e]);   // MW.1302: an entry { name, parts } is one object made of the objects of its parts
  const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toUpperCase() : null);
  // MW.1761: a see-through object's colors carry their alpha ('#RRGGBBAA'), so they never share a material with solid ones
  const keyed = (o, c) => (c && o.alpha < 1 ? c + alphaHex(o.alpha) : c);
  // 0.15 MW.746: an object may carry triColors (a color per triangle, null = the object's own); materials are listed in filament-number order
  const used = new Map(), count = (c, n) => { if (c) used.set(c, (used.get(c) || 0) + n); };
  for (const o of list) {
    const nt = o.indices.length / 3, own = keyed(o, hex(o.color));
    if (!o.triColors) { count(own, nt); continue; }
    for (const c of o.triColors) count(keyed(o, hex(c)) || own, 1);
    count(own, 0.5);   // the object's own color is listed even when every triangle has another
  }
  const { slots: palette, at } = filamentSlots([...used].map(([color, n]) => ({ color, n })), alphaFilaments(filaments, [...used.keys()]));
  const base = palette.length ? 1 : 0;
  const out = [];
  const marked = new Map();   // MW.1359: triangle → the slicers' support digit (4 = support here, 8 = none)
  if (marks?.support) marks.support.forEach((m, t) => { if (m) marked.set(triKey(marks.mesh.positions, marks.mesh.indices, t), m === 'block' ? '8' : '4'); });
  const own = cleanProps(props), descr = own.find((p) => /^description$/i.test(p.name)), usedNames = new Set(['title', 'application', 'description']);   // 0.16 ORS4.39: the part's own properties
  out.push(`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="${UNIT_3MF[unit] || 'millimeter'}" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"${own.length ? ' xmlns:pc="https://getcadcraft.com/ns/partcraft-properties"' : ''}${marked.size ? ' xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06"' : ''}>\n`);
  out.push(` <metadata name="Title">${xmlEsc(name)}</metadata>\n <metadata name="Application">PartCraft</metadata>\n`);
  if (descr) out.push(` <metadata name="Description">${xmlEsc(descr.value)}</metadata>\n`);
  for (const p of own) out.push(` <metadata name="${metaName(p.name, usedNames)}">${xmlEsc(p.value)}</metadata>\n`);
  out.push(' <resources>\n');
  if (base) out.push('  <basematerials id="1">\n', ...palette.map((c, i) => (c ? baseLine(c, colorNames) : `   <base name="unused filament ${i + 1}" displaycolor="#C8C8C8FF"/>\n`)), '  </basematerials>\n');   // i18n-ignore: written into the file
  list.forEach((o, n) => {
    const P = o.positions, I = o.indices, color = keyed(o, hex(o.color));
    out.push(`  <object id="${base + n + 1}" type="model" name="${xmlEsc(o.name)}"${color ? ` pid="1" pindex="${at.get(color)}"` : ''}>\n   <mesh>\n    <vertices>\n`);
    for (let i = 0; i < P.length / 3; i++) { const [x, y, z] = zUp(P[i * 3] * unitScale(unit), P[i * 3 + 1] * unitScale(unit), P[i * 3 + 2] * unitScale(unit)); out.push(`     <vertex x="${num(x)}" y="${num(y)}" z="${num(z)}"/>\n`); }
    out.push('    </vertices>\n    <triangles>\n');
    for (let t = 0; t < I.length / 3; t++) { const c = o.triColors && color && keyed(o, hex(o.triColors[t])), s = marked.size ? marked.get(triKey(P, I, t)) : null; out.push(`     <triangle v1="${I[t * 3]}" v2="${I[t * 3 + 1]}" v3="${I[t * 3 + 2]}"${c && c !== color ? ` pid="1" p1="${at.get(c)}"` : ''}${s ? ` slic3rpe:custom_supports="${s}" paint_supports="${s}"` : ''}/>\n`); }
    out.push('    </triangles>\n   </mesh>\n  </object>\n');
  });
  // MW.1302: a components object for every group (it has no mesh and no color of its own), and one build item for every entry
  let meshId = base, wholeId = base + list.length;
  const build = entries.map((e) => {
    if (!e.parts) return ++meshId;
    out.push(`  <object id="${++wholeId}" type="model" name="${xmlEsc(e.name)}">\n   <components>\n`, ...e.parts.map(() => `    <component objectid="${++meshId}"/>\n`), '   </components>\n  </object>\n');
    return wholeId;
  });
  out.push(' </resources>\n <build>\n', ...build.map((id) => `  <item objectid="${id}"/>\n`), ' </build>\n</model>\n');
  const parts = finish ? finish([], build).filter((f) => f && /^Metadata\/[^\\:*?"<>|]+$/.test(f.name || '') && !f.name.includes('..')) : [];   // MW.1359: settings kept from a slicer's file
  const types = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' + (parts.length ? '<Default Extension="ini" ContentType="text/plain"/><Default Extension="config" ContentType="text/plain"/><Default Extension="json" ContentType="application/json"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="txt" ContentType="text/plain"/>' : '') + '</Types>\n';
  const rels = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n';
  return zipStored([{ name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: rels }, { name: '3D/3dmodel.model', data: out.join('') }, ...parts]);
}

// ---------------------------------------------------------------- OBJ and GLB (0.14 MW.215)

export function compactMesh(mesh) {
  const P = mesh.positions, I = mesh.indices, map = new Map(), pos = [], idx = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) {
    let n = map.get(I[i]);
    if (n === undefined) { n = map.size; map.set(I[i], n); pos.push(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]); }
    idx[i] = n;
  }
  return { positions: Float32Array.from(pos), indices: idx };
}

export const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim() || 'part';

/**
 * 0.16 ORS4.39: the part's own properties as they go into a mesh file: [{ name, value }] cleaned to one line each (a name 40 characters, a value
 * 200, at most 100 of them), one pair per name. A name or value with no text is left out.
 */
export function cleanProps(props) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(props) ? props : []) {
    const name = String(p?.name ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim().slice(0, 40), value = String(p?.value ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim().slice(0, 200);
    if (!name || !value || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, value });
    if (out.length >= 100) break;
  }
  return out;
}
/** The lines a text header (OBJ '#', PLY 'comment') carries for the properties: "<lead> property <name>: <value>". */
export const propLines = (props, lead) => cleanProps(props).map((p) => `${lead} property ${p.name}: ${p.value}`);
/** A 3MF metadata name for a property (a name with no spaces or marks the format cannot take): pc:Part_number; the same name twice gets -2. */
export function metaName(name, used) {
  let base = String(name).normalize('NFKD').replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^[^A-Za-z_]+/, (m) => 'p' + m.replace(/[^A-Za-z0-9_]/g, '')) || 'property';
  let n = base, k = 2;
  while (used.has(n.toLowerCase())) n = base + '-' + k++;
  used.add(n.toLowerCase());
  return 'pc:' + n;
}

export function objText(mesh, name = 'part', { props = null, up = 'z' } = {}) {
  const P = mesh.positions, I = mesh.indices, nm = oneLine(name).replace(/\\+$/, '') || 'part';   // a trailing backslash would join the next line on
  const out = [`# PartCraft OBJ: ${nm}`, `# millimeters, ${up === 'y' ? 'Y' : 'Z'} up`, ...propLines(props, '#'), `o ${nm}`];
  for (let i = 0; i < P.length; i += 3) out.push(`v ${num(P[i])} ${num(P[i + 1])} ${num(P[i + 2])}`);
  for (let f = 0; f < I.length; f += 3) out.push(`f ${I[f] + 1} ${I[f + 1] + 1} ${I[f + 2] + 1}`);
  return out.join('\n') + '\n';
}

/** Vertices with normals: a corner shares the normals of the faces around it that are within 30° of its own, so edges stay sharp. */
export function creased(mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, fn = new Float64Array(nt * 3), un = new Float64Array(nt * 3);
  const around = Array.from({ length: P.length / 3 }, () => []);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    for (let k = 0; k < 3; k++) { fn[t * 3 + k] = n[k]; un[t * 3 + k] = l ? n[k] / l : (k === 2 ? 1 : 0); around[I[t * 3 + k]].push(t); }
  }
  const limit = Math.cos(Math.PI / 6), seen = new Map(), pos = [], nor = [], idx = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) {
    const t = (i / 3) | 0, v = I[i], s = [0, 0, 0];
    for (const g of around[v]) {
      if (un[g * 3] * un[t * 3] + un[g * 3 + 1] * un[t * 3 + 1] + un[g * 3 + 2] * un[t * 3 + 2] < limit) continue;
      for (let k = 0; k < 3; k++) s[k] += fn[g * 3 + k];   // weighted by area
    }
    let l = Math.hypot(...s);
    const n = l > 0 ? s.map((x) => x / l) : [un[t * 3], un[t * 3 + 1], un[t * 3 + 2]];
    const key = v + '|' + n.map((x) => Math.round(x * 1e5)).join(',');
    let at = seen.get(key);
    if (at === undefined) { at = seen.size; seen.set(key, at); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor.push(n[0], n[1], n[2]); }
    idx[i] = at;
  }
  return { pos, nor, idx };
}

const GLB_GREY = '#c8ced6';
const srgbLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * glTF 2.0 binary from ready arrays (0.14 MW.169). Positions in meters, Y up.
 *   geoms     [{ position: Float32Array, normal: Float32Array, indices: Uint32Array }]
 *   materials [{ name, color '#rrggbb' sRGB, as on screen (glTF wants it linear) }]
 *   meshes    [{ name, geom, material }]         several meshes may share one geom
 *   nodes     [{ name, mesh, matrix? }]          matrix column-major, translation in meters
 */
export function glbScene({ geoms, materials, meshes, nodes, props = null, note = null }) {   // note (0.16 MW.1714): more words for asset.extras
  const bytes = [], views = [], accessors = [];
  let total = 0;
  const view = (a, target) => { views.push({ buffer: 0, byteOffset: total, byteLength: a.byteLength, target }); bytes.push(a); total += a.byteLength; return views.length - 1; };   // all 4-byte numbers: no padding between them
  const first = geoms.map((g) => {
    const n = g.position.length / 3, at = accessors.length;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n * 3; i++) { min[i % 3] = Math.min(min[i % 3], g.position[i]); max[i % 3] = Math.max(max[i % 3], g.position[i]); }
    accessors.push({ bufferView: view(g.position, 34962), componentType: 5126, count: n, type: 'VEC3', min, max });
    accessors.push({ bufferView: view(g.normal, 34962), componentType: 5126, count: n, type: 'VEC3' });
    accessors.push({ bufferView: view(g.indices, 34963), componentType: 5125, count: g.indices.length, type: 'SCALAR' });
    return at;
  });
  const json = {
    asset: { version: '2.0', generator: 'PartCraft', ...(cleanProps(props).length || note ? { extras: { ...(cleanProps(props).length ? { properties: Object.fromEntries(cleanProps(props).map((p) => [p.name, p.value])) } : {}), ...(note || {}) } } : {}) }, scene: 0, scenes: [{ nodes: nodes.map((_, k) => k) }],
    nodes: nodes.map((n) => ({ mesh: n.mesh, name: oneLine(n.name), ...(n.matrix ? { matrix: n.matrix } : {}) })),
    meshes: meshes.map((m) => ({ name: oneLine(m.name), primitives: [m, ...(m.more || [])].map((q) => ({ attributes: { POSITION: first[q.geom], NORMAL: first[q.geom] + 1 }, indices: first[q.geom] + 2, material: q.material })) })),
    materials: materials.map((m) => {
      const hex = /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : GLB_GREY;
      const base = [...[1, 3, 5].map((k) => +srgbLinear(parseInt(hex.slice(k, k + 2), 16) / 255).toFixed(6)), 1];
      return { name: oneLine(m.name), pbrMetallicRoughness: { baseColorFactor: base, metallicFactor: 0, roughnessFactor: 0.75 } };
    }),
    buffers: [{ byteLength: total }], bufferViews: views, accessors,
  };
  const text = new TextEncoder().encode(JSON.stringify(json)), jlen = (text.length + 3) & ~3, blen = (total + 3) & ~3;
  const out = new Uint8Array(12 + 8 + jlen + 8 + blen), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jlen, true); dv.setUint32(16, 0x4e4f534a, true); out.fill(0x20, 20, 20 + jlen); out.set(text, 20);
  dv.setUint32(20 + jlen, blen, true); dv.setUint32(24 + jlen, 0x004e4942, true);
  let o = 28 + jlen;   // the numbers go in little-endian whatever the machine
  for (const a of bytes) {
    if (a instanceof Float32Array) for (const x of a) { dv.setFloat32(o, x, true); o += 4; }
    else for (const x of a) { dv.setUint32(o, x, true); o += 4; }
  }
  return out;
}

/** `color` '#rrggbb' (sRGB). The mesh is Z up in millimeters (as it lies on the bed); the file gets meters, Y up. */
export function glbBinary(mesh, name = 'part', { color = null } = {}) {
  const { pos, nor, idx } = creased(mesh), n = pos.length / 3;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) {   // Z up → Y up: (x, y, z) → (x, z, −y); millimeters → meters
    position[i] = pos[i] * 0.001; position[i + 1] = pos[i + 2] * 0.001; position[i + 2] = -pos[i + 1] * 0.001;
    normal[i] = nor[i]; normal[i + 1] = nor[i + 2]; normal[i + 2] = -nor[i + 1];
  }
  return glbScene({ geoms: [{ position, normal, indices: idx }], materials: [{ name, color }], meshes: [{ name, geom: 0, material: 0 }], nodes: [{ name, mesh: 0 }] });
}

// ---------------------------------------------------------------- DXF R12

function dxfWriter() {
  const lines = [];
  const w = (code, v) => { lines.push(String(code).padStart(3, ' ')); lines.push(String(v)); };
  const f = (n) => (Math.abs(n) < 1e-12 ? '0.0' : Number(n.toPrecision(15)).toString());
  return { lines, w, f };
}

function dxfHead(w, f, layers, ext, { dashed = false } = {}) {
  w(0, 'SECTION'); w(2, 'HEADER');
  w(9, '$ACADVER'); w(1, 'AC1009');
  w(9, '$INSBASE'); w(10, '0.0'); w(20, '0.0'); w(30, '0.0');
  if (ext) { w(9, '$EXTMIN'); w(10, f(ext.x0)); w(20, f(ext.y0)); w(30, '0.0'); w(9, '$EXTMAX'); w(10, f(ext.x1)); w(20, f(ext.y1)); w(30, '0.0'); }
  // Millimetres, said twice (FX.208, Discord 2026-11-11): R12 itself has no units variable, so a strict R12 reader
  // skips $INSUNITS and assumes inches; $MEASUREMENT 1 (metric) is the second variable many readers check.
  w(9, '$INSUNITS'); w(70, 4);
  w(9, '$MEASUREMENT'); w(70, 1);
  w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'TABLES');
  w(0, 'TABLE'); w(2, 'LTYPE'); w(70, dashed ? 2 : 1);
  // i18n-ignore: DXF linetype description (file content)
  w(0, 'LTYPE'); w(2, 'CONTINUOUS'); w(70, 0); w(3, 'Solid line'); w(72, 65); w(73, 0); w(40, '0.0');
  if (dashed) { w(0, 'LTYPE'); w(2, 'DASHED'); w(70, 0); w(3, '__ __ __'); w(72, 65); w(73, 2); w(40, '9.0'); w(49, '6.0'); w(49, '-3.0'); }
  w(0, 'ENDTAB');
  w(0, 'TABLE'); w(2, 'LAYER'); w(70, layers.length);
  for (const [name, color, lt] of layers) { w(0, 'LAYER'); w(2, name); w(70, 0); w(62, color); w(6, lt || 'CONTINUOUS'); }
  w(0, 'ENDTAB');
  w(0, 'TABLE'); w(2, 'STYLE'); w(70, 1);
  w(0, 'STYLE'); w(2, 'STANDARD'); w(70, 0); w(40, '0.0'); w(41, '1.0'); w(50, '0.0'); w(71, 0); w(42, '2.5'); w(3, 'txt'); w(4, '');
  w(0, 'ENDTAB');
  w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'BLOCKS'); w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'ENTITIES');
}

/** A sketch (in its own plane coordinates) as DXF R12. Returns { text, counts }. R12 has no SPLINE entity: a spline
 * goes out as a 2D POLYLINE whose every chord is within SPLINE_DXF_TOL of the curve (closed flag for closed splines). */
export const SPLINE_DXF_TOL = 0.01;
export function dxfSketch(sk) {
  const { lines, w, f } = dxfWriter();
  dxfHead(w, f, [['0', 7], ['PROFILE', 7], ['CONSTRUCTION', 8], ['POINTS', 3]], null);
  const counts = { line: 0, arc: 0, circle: 0, point: 0, spline: 0 };
  const loose = new Set(loosePoints(sk).map((p) => p.id));
  for (const e of sk.entities) {
    const layer = e.construction ? 'CONSTRUCTION' : 'PROFILE';
    if (e.type === 'line') {
      const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2);
      w(0, 'LINE'); w(8, layer); w(10, f(a[0])); w(20, f(a[1])); w(30, '0.0'); w(11, f(b[0])); w(21, f(b[1])); w(31, '0.0'); counts.line++;
    } else if (e.type === 'circle') {
      const c = pointXY(sk, e.c);
      w(0, 'CIRCLE'); w(8, layer); w(10, f(c[0])); w(20, f(c[1])); w(30, '0.0'); w(40, f(e.r)); counts.circle++;
    } else if (e.type === 'arc') {
      const { c, r, a0, sweep } = arcAngles(sk, e);
      const d0 = a0 * 180 / Math.PI, d1 = (a0 + sweep) * 180 / Math.PI;
      const norm = (d) => ((d % 360) + 360) % 360;
      w(0, 'ARC'); w(8, layer); w(10, f(c[0])); w(20, f(c[1])); w(30, '0.0'); w(40, f(r)); w(50, f(norm(d0))); w(51, f(norm(d1))); counts.arc++;
    } else if (isBSCurve(e)) {   // R12 has no ellipse or spline: polylines within SPLINE_DXF_TOL (ORS4.20: conics and ellipses too)
      let pts, bs;
      try { bs = curveBS(sk, e); pts = tessellateTol(bs, SPLINE_DXF_TOL); } catch { continue; }
      const closed = !!(e.closed || bs.closed);
      if (closed) pts.pop();
      w(0, 'POLYLINE'); w(8, layer); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, closed ? 1 : 0);
      for (const [x, y] of pts) { w(0, 'VERTEX'); w(8, layer); w(10, f(x)); w(20, f(y)); w(30, '0.0'); }
      w(0, 'SEQEND'); w(8, layer);
      counts.spline++;
    } else if (e.type === 'point' && loose.has(e.id)) {
      w(0, 'POINT'); w(8, e.construction ? 'CONSTRUCTION' : 'POINTS'); w(10, f(e.x)); w(20, f(e.y)); w(30, '0.0'); counts.point++;
    }
  }
  for (const tl of allTextLoops(sk)) {   // 0.13 MW.37: each outline of a text as a closed polyline on PROFILE
    w(0, 'POLYLINE'); w(8, 'PROFILE'); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, 1);
    for (const [x, y] of tl.loop) { w(0, 'VERTEX'); w(8, 'PROFILE'); w(10, f(x)); w(20, f(y)); w(30, '0.0'); }
    w(0, 'SEQEND'); w(8, 'PROFILE');
    counts.polyline = (counts.polyline || 0) + 1;
  }
  for (const ts of allTextStrokes(sk)) {   // 0.16 MW.1777: single-line strokes as open polylines
    w(0, 'POLYLINE'); w(8, 'PROFILE'); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, 0);
    for (const [x, y] of ts.line) { w(0, 'VERTEX'); w(8, 'PROFILE'); w(10, f(x)); w(20, f(y)); w(30, '0.0'); }
    w(0, 'SEQEND'); w(8, 'PROFILE');
    counts.polyline = (counts.polyline || 0) + 1;
  }
  w(0, 'ENDSEC'); w(0, 'EOF');
  return { text: lines.join('\r\n') + '\r\n', counts };
}

/** Closed 2D loops as R12 closed 2D POLYLINEs on layer PROFILE. */
export function dxfLoops(loops, circles = null) {
  const { lines, w, f } = dxfWriter();
  let nc = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  dxfHead(w, f, [['0', 7], ['PROFILE', 7]], loops.length ? { x0, y0, x1, y1 } : null);
  for (const [i, l] of loops.entries()) {
    // circles[i] (faces.js loopCircles): this outline is a whole circle, written as one (0.9.1)
    const c = circles ? circles[i] : null;
    if (c) { w(0, 'CIRCLE'); w(8, 'PROFILE'); w(10, f(c.c[0])); w(20, f(c.c[1])); w(30, '0.0'); w(40, f(c.r)); nc++; continue; }
    w(0, 'POLYLINE'); w(8, 'PROFILE'); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, 1);
    for (const [x, y] of l) { w(0, 'VERTEX'); w(8, 'PROFILE'); w(10, f(x)); w(20, f(y)); w(30, '0.0'); }
    w(0, 'SEQEND'); w(8, 'PROFILE');
  }
  w(0, 'ENDSEC'); w(0, 'EOF');
  return { text: lines.join('\r\n') + '\r\n', counts: { polyline: loops.length - nc, circle: nc } };
}

/**
 * A sheet metal flat pattern (sheet-flat.js) as DXF R12: the outline on layer OUTLINE as LINE / ARC / CIRCLE (other curves as
 * open 2D POLYLINEs), each bend's centre line on layer BEND (dashed) with a TEXT note above it on BEND_NOTES ("UP 90° R2").
 * Returns { text, counts }. labels(b) → the note (the caller's words; ASCII is safest in R12: ° is written as %%d).
 */
export function dxfFlat(flat, labels = (b) => (b.roll ? `roll R${+b.r.toFixed(3)}` : `${b.up ? 'UP' : 'DOWN'} ${+b.angle.toFixed(2)}%%d R${+b.r.toFixed(3)}`)) {   // i18n-ignore: the shop note's default wording
  const { lines, w, f } = dxfWriter();
  dxfHead(w, f, [['0', 7], ['OUTLINE', 7], ['BEND', 1, 'DASHED'], ['BEND_NOTES', 1], ...(flat.forms?.length ? [['FORMS', 3]] : [])], flat.box, { dashed: true });
  const counts = { line: 0, arc: 0, circle: 0, polyline: 0, bend: 0, text: 0 };
  for (const s of flat.segs) {
    if (s.type === 'line') { w(0, 'LINE'); w(8, 'OUTLINE'); w(10, f(s.a[0])); w(20, f(s.a[1])); w(30, '0.0'); w(11, f(s.b[0])); w(21, f(s.b[1])); w(31, '0.0'); counts.line++; }
    else if (s.type === 'circle') { w(0, 'CIRCLE'); w(8, 'OUTLINE'); w(10, f(s.c[0])); w(20, f(s.c[1])); w(30, '0.0'); w(40, f(s.r)); counts.circle++; }
    else if (s.type === 'arc') { w(0, 'ARC'); w(8, 'OUTLINE'); w(10, f(s.c[0])); w(20, f(s.c[1])); w(30, '0.0'); w(40, f(s.r)); w(50, f(s.a0)); w(51, f(s.a1)); counts.arc++; }
    else if (s.type === 'poly') {
      w(0, 'POLYLINE'); w(8, 'OUTLINE'); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, 0);
      for (const [x, y] of s.pts) { w(0, 'VERTEX'); w(8, 'OUTLINE'); w(10, f(x)); w(20, f(y)); w(30, '0.0'); }
      w(0, 'SEQEND'); w(8, 'OUTLINE'); counts.polyline++;
    }
  }
  for (const s of flat.slits || []) { w(0, 'LINE'); w(8, 'OUTLINE'); w(10, f(s.a[0])); w(20, f(s.a[1])); w(30, '0.0'); w(11, f(s.b[0])); w(21, f(s.b[1])); w(31, '0.0'); counts.line++; }   // slit reliefs: on the cut layer
  // 0.15: formed shapes: the footprint (a true circle where it is round) and a cross at the centre, on their own layer beside the bend lines
  for (const fm of flat.forms || []) {
    const [cx, cy] = fm.centre, k = Math.max(0.5, Math.min(2, 0.25 * Math.sqrt(fm.outline.reduce((s, p) => Math.max(s, (p[0] - cx) ** 2 + (p[1] - cy) ** 2), 0))));
    if (fm.circle) { w(0, 'CIRCLE'); w(8, 'FORMS'); w(10, f(cx)); w(20, f(cy)); w(30, '0.0'); w(40, f(fm.circle.r)); counts.circle++; }
    else {
      w(0, 'POLYLINE'); w(8, 'FORMS'); w(66, 1); w(10, '0.0'); w(20, '0.0'); w(30, '0.0'); w(70, 1);
      for (const [x, y] of fm.outline) { w(0, 'VERTEX'); w(8, 'FORMS'); w(10, f(x)); w(20, f(y)); w(30, '0.0'); }
      w(0, 'SEQEND'); w(8, 'FORMS'); counts.polyline++;
    }
    for (const [a, b] of [...(fm.kind === 'gusset' ? [] : [[[cx - k, cy], [cx + k, cy]], [[cx, cy - k], [cx, cy + k]]]), ...(fm.marks || [])]) { w(0, 'LINE'); w(8, 'FORMS'); w(10, f(a[0])); w(20, f(a[1])); w(30, '0.0'); w(11, f(b[0])); w(21, f(b[1])); w(31, '0.0'); counts.line++; }
  }
  const h = Math.max(1.5, Math.min(5, 0.02 * Math.max(flat.box.x1 - flat.box.x0, flat.box.y1 - flat.box.y0)));
  for (const b of [...flat.bends, ...(flat.rollMarks || [])]) {   // MW.1430: roll marks go on the bend layer
    if (b.arc && Math.abs(((b.arc.a1 - b.arc.a0) % 360 + 360) % 360) < 1e-6) { w(0, 'CIRCLE'); w(8, 'BEND'); w(10, f(b.arc.c[0])); w(20, f(b.arc.c[1])); w(30, '0.0'); w(40, f(b.arc.r)); }   // ORS4.3: a bend along a curved edge
    else if (b.arc) { w(0, 'ARC'); w(8, 'BEND'); w(10, f(b.arc.c[0])); w(20, f(b.arc.c[1])); w(30, '0.0'); w(40, f(b.arc.r)); w(50, f(b.arc.a0)); w(51, f(b.arc.a1)); }
    else { w(0, 'LINE'); w(8, 'BEND'); w(10, f(b.a[0])); w(20, f(b.a[1])); w(30, '0.0'); w(11, f(b.b[0])); w(21, f(b.b[1])); w(31, '0.0'); }
    counts.bend++;
    // the note along the line, a little off it, reading left to right
    let a = Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]);
    if (a > Math.PI / 2 + 1e-9 || a <= -Math.PI / 2 + 1e-9) a += Math.PI;
    const m = [(b.a[0] + b.b[0]) / 2 - Math.sin(a) * h * 0.6, (b.a[1] + b.b[1]) / 2 + Math.cos(a) * h * 0.6];
    w(0, 'TEXT'); w(8, 'BEND_NOTES'); w(10, f(m[0])); w(20, f(m[1])); w(30, '0.0'); w(40, f(h)); w(1, String(labels(b)).replace(/[\r\n]/g, ' ')); w(50, f(a * 180 / Math.PI)); w(72, 1); w(11, f(m[0])); w(21, f(m[1])); w(31, '0.0'); counts.text++;
  }
  w(0, 'ENDSEC'); w(0, 'EOF');
  return { text: lines.join('\r\n') + '\r\n', counts };
}

// ---------------------------------------------------------------- STEP (faceted)

const stepReal = (v) => {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-15) return '0.';
  let s = Number(v.toPrecision(15)).toExponential().toUpperCase();   // 1.2345E+2
  let [m, e] = s.split('E');
  if (!m.includes('.')) m += '.';
  const ex = parseInt(e, 10);
  if (ex === 0) return m;
  return m + 'E' + (ex < 0 ? '-' : '') + String(Math.abs(ex)).padStart(2, '0');
};
const stepStr = (s) => "'" + String(s).replace(/[^\x20-\x7e]/g, '_').replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";

/**
 * STEP faceted solid, AP242 (the default) or AP214 (schema 'AP214': automotive_design, for programs that read only that;
 * 0.4 K.6), or AP203 edition 2 (schema 'AP203', step-ap203.js). Planar regions become one FACE_SURFACE each (outer POLY_LOOP plus holes) on a PLANE; curved surfaces stay as
 * their triangles. Every loop keeps all its mesh vertices, so neighbouring faces share points exactly and the shell closes.
 * `solids` [{ name, color '#rrggbb' | null, positions, indices }] (0.14 MW.154): one named, colored solid each; `mesh` is then not read.
 */
export function stepFaceted(mesh, name = 'part', { date = new Date(), schema = 'AP242', solids = null, faceNames = null, faceGroups = null } = {}) {   // faceNames (MW.1378): a name per face of the part (mesh.triFace); not with `solids`
  const ap214 = schema === 'AP214';
  const ents = [];
  const add = (s) => { ents.push(s); return '#' + ents.length; };
  const iso = date.toISOString().slice(0, 19);
  const nm = stepStr(name);
  const ctx = add(ap214 ? "APPLICATION_CONTEXT('core data for automotive mechanical design processes')" : "APPLICATION_CONTEXT('managed model based 3d engineering')");   // i18n-ignore: STEP file content
  add(ap214 ? `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${ctx})` : `APPLICATION_PROTOCOL_DEFINITION('international standard','ap242_managed_model_based_3d_engineering',2011,${ctx})`);
  const pctx = add(`PRODUCT_CONTEXT('',${ctx},'mechanical')`);
  const prod = add(`PRODUCT(${nm},${nm},'',(${pctx}))`);
  add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${prod}))`);
  const pdf = add(`PRODUCT_DEFINITION_FORMATION('','',${prod})`);
  const pdc = add(`PRODUCT_DEFINITION_CONTEXT('part definition',${ctx},'design')`);
  const pd = add(`PRODUCT_DEFINITION('design','',${pdf},${pdc})`);
  const pds = add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`);
  const lu = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const au = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const su = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),${lu},'distance_accuracy_value','confusion accuracy')`);
  // i18n-ignore: STEP file content
  const gctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${lu},${au},${su}))REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`);
  const o0 = add("CARTESIAN_POINT('',(0.,0.,0.))");
  const zA = add("DIRECTION('',(0.,0.,1.))"), xA = add("DIRECTION('',(1.,0.,0.))");
  const place = add(`AXIS2_PLACEMENT_3D('',${o0},${zA},${xA})`);

  let faceCount = 0, planarFaces = 0, points = 0;
  const breps = [], colored = [], groupIds = new Map();
  for (const piece of solids && solids.length ? solids : [mesh]) {
    const P = piece.positions;
    const vref = new Map();
    const vp = (v) => {
      let r = vref.get(v);
      if (!r) { r = add(`CARTESIAN_POINT('',(${stepReal(P[v * 3])},${stepReal(P[v * 3 + 1])},${stepReal(P[v * 3 + 2])}))`); vref.set(v, r); }
      return r;
    };
    // MW.1378: with names, flat facets merge only within one face, and each written face carries that face's name
    const label = faceNames && piece.triFace ? (t) => faceNames[piece.triFace[t]] || '' : null;
    const group = faceGroups && piece.triFace ? (t) => faceGroups[piece.triFace[t]] || '' : null;   // MW.1517: faces of different colors are written apart too
    const { groups } = planarGroups(piece, 1e-5, label || group ? (t, u) => (!label || label(t) === label(u)) && (!group || group(t) === group(u)) : null);
    const faces = [];
    for (const g of groups) {
      const loops = boundaryLoops(piece, g.tris);
      if (!loops.length) continue;
      // outer loop = the one with the largest area (signed area along the normal is positive)
      const areaOf = (l) => {
        let s = [0, 0, 0];
        for (let i = 0; i < l.length; i++) {
          const a = l[i], b = l[(i + 1) % l.length];
          const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
          s = [s[0] + ay * bz - az * by, s[1] + az * bx - ax * bz, s[2] + ax * by - ay * bx];
        }
        return (s[0] * g.n[0] + s[1] * g.n[1] + s[2] * g.n[2]) / 2;
      };
      loops.sort((a, b) => areaOf(b) - areaOf(a));
      const bounds = loops.map((l, i) => {
        const pl = add(`POLY_LOOP('',(${l.map(vp).join(',')}))`);
        return add(`${i === 0 ? 'FACE_OUTER_BOUND' : 'FACE_BOUND'}('',${pl},.T.)`);
      });
      const n = g.n;
      let xd = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const dd = xd[0] * n[0] + xd[1] * n[1] + xd[2] * n[2];
      xd = [xd[0] - dd * n[0], xd[1] - dd * n[1], xd[2] - dd * n[2]];
      const xl = Math.hypot(...xd); xd = xd.map((c) => c / xl);
      const v0 = loops[0][0];
      const ap = add(`AXIS2_PLACEMENT_3D('',${vp(v0)},${add(`DIRECTION('',(${n.map(stepReal).join(',')}))`)},${add(`DIRECTION('',(${xd.map(stepReal).join(',')}))`)})`);
      const plane = add(`PLANE('',${ap})`);
      faces.push(add(`FACE_SURFACE(${label ? stepStr(label(g.tris[0])) : "''"},(${bounds.join(',')}),${plane},.T.)`));
      if (group) groupIds.set(+faces[faces.length - 1].slice(1), group(g.tris[0]));
      if (g.tris.length > 1) planarFaces++;
    }
    const shell = add(`CLOSED_SHELL('',(${faces.join(',')}))`);
    const brep = add(`FACETED_BREP(${solids ? stepStr(piece.name) : nm},${shell})`);
    breps.push(brep);
    faceCount += faces.length; points += vref.size;
    if (/^#[0-9a-f]{6}$/i.test(piece.color || '') && solids) colored.push([brep, piece.color]);
  }
  const rep = add(`FACETED_BREP_SHAPE_REPRESENTATION(${nm},(${place},${breps.join(',')}),${gctx})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(${pds},${rep})`);
  if (colored.length) {   // the colors, as presentation styles on each solid
    const styled = colored.map(([item, c]) => {
      const rgb = add(`COLOUR_RGB('',${[1, 3, 5].map((k) => stepReal(parseInt(c.slice(k, k + 2), 16) / 255)).join(',')})`);
      const area = add(`FILL_AREA_STYLE('',(${add(`FILL_AREA_STYLE_COLOUR('',${rgb})`)}))`);
      const side = add(`SURFACE_SIDE_STYLE('',(${add(`SURFACE_STYLE_FILL_AREA(${area})`)}))`);
      const use = add(`PRESENTATION_STYLE_ASSIGNMENT((${add(`SURFACE_STYLE_USAGE(.BOTH.,${side})`)}))`);
      return add(`STYLED_ITEM('color',(${use}),${item})`);
    });
    add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join(',')}),${gctx})`);
  }
  const head = [
    'ISO-10303-21;', 'HEADER;',
    "FILE_DESCRIPTION(('PartCraft faceted solid'),'2;1');",
    `FILE_NAME(${stepStr(name + '.step')},'${iso}',(''),(''),'PartCraft','PartCraft','');`,
    ap214 ? "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));" : "FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }'));",
    'ENDSEC;', 'DATA;',
  ];
  const body = ents.map((e, i) => `#${i + 1}=${e};`);
  const text = [...head, ...body, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
  return { text: schema === 'AP203' ? asAp203(text) : text, counts: { faces: faceCount, planarFaces, points }, ...(faceGroups ? { groupIds } : {}) };
}
