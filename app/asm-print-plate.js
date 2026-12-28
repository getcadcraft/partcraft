/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-print-plate.js — 0.13 MW.62: the parts of an assembly laid on the print bed, each in its print orientation. No DOM.
 *
 *   printParts(asm, { buildPart, extras }) → [{ key, name, pids, count, placed, extra, color, mesh }]   one entry per different part (same part, same configuration),
 *       placed = placements that are not hidden (sub-assembly parts are placements like any other); buildPart(pid) → the part's mesh (its own axes, Y up)
 *       count = placed, plus with `extras` the copies added for printing only (asm.print.parts[pid].extra, 0.16 MW.1388); a part with extras and no shown placement is listed too
 *   setExtra(asm, pids, key, n) → the extras kept (0 … 999), written on `key` and taken off the other pids of the same part
 *   suggestDown(mesh) → { down: [x,y,z], area, kind: 'flat' | 'box', reason }   the direction (part axes) of the face that goes on the bed
 *   downRot(down, turns = 0) → 3x3 (row major, 9 numbers): part axes (Y up) → print axes (Z up) with `down` pointing to −Z, then turned about Z
 *   orientMesh(mesh, rot, extraTurns = 0) → { positions, indices }   Z up, lowest point at Z 0, box starting at 0,0
 *   layPlates(items [{ id, w, d, count }], { bedW, bedD, gap, edge }) → { plates: [[{ id, copy, x, y, turned }]], tooBig: [id] }
 *   fillPlate({ w, d }, { bedW, bedD, gap, edge, most }) → { items: [{ copy, x, y, turned }], rows }   one part as many times as fit (0.16 MW.1113)
 *   plate3mf(objects [{ name, mesh, x, y }], { name }) → 3MF bytes, one object per entry placed by its build item transform
 *   partsZip(parts [{ name, mesh, count?, color?, size? }], format 'stl' | '3mf' | 'obj' | 'glb') → zip bytes with `<name>.<ext>` per part
 *       (mm and Z up; GLB in meters, Y up), and print-list.txt when the parts carry `count` (0.14 MW.215)
 *   readPrint(raw) → asm.print clean copy or null · normalPrint(asm) → asm.print with the defaults filled in
 * The Y-up → Z-up turn is done once, here (downRot): +90° about X, the same as export.js (x, y, z) → (x, −z, y).
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import { zipStored, stlBinary } from './print3d.js';
import { objText, glbBinary } from './export.js';   // 0.14 MW.215
import { upPref, turnMeshToY } from './mesh-up.js';   // 0.16 MW.1142
import { cleanChoice, cleanMaterial, cleanPrinter } from './print-lists.js';   // 0.14 MW.369: the printer and material an assembly (and each of its parts) is meant for

const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mulM = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mulV = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const ZUP = [1, 0, 0, 0, 0, -1, 0, 1, 0];   // (x, y, z) → (x, −z, y)

/** The turn that takes the unit vector `n` to −Z by the shortest way (about the axis n × −Z); the part's natural bottom (−Y) gives ZUP. */
function rotToDown(n) {
  n = norm(n);
  const to = [0, 0, -1], c = n[0] * to[0] + n[1] * to[1] + n[2] * to[2];
  if (c > 1 - 1e-12) return IDENT.slice();
  if (c < -1 + 1e-12) return [1, 0, 0, 0, -1, 0, 0, 0, -1];   // straight up: a half turn about X
  const a = [n[1] * to[2] - n[2] * to[1], n[2] * to[0] - n[0] * to[2], n[0] * to[1] - n[1] * to[0]], s = Math.hypot(a[0], a[1], a[2]), k = norm(a), K = [0, -k[2], k[1], k[2], 0, -k[0], -k[1], k[0], 0];
  const K2 = mulM(K, K), sn = s, cs = c, o = new Array(9);
  for (let i = 0; i < 9; i++) o[i] = IDENT[i] + sn * K[i] + (1 - cs) * K2[i];
  return o;
}
const rotZ = (q) => { const a = ((q % 4) + 4) % 4, c = [1, 0, -1, 0][a], s = [0, 1, 0, -1][a]; return [c, -s, 0, s, c, 0, 0, 0, 1]; };
export function downRot(down, turns = 0) {
  return mulM(rotZ(turns), rotToDown(down));
}

// ---------------------------------------------------------------- the parts

/** 0.16 MW.1388: copies added for the print plate only, on top of the placed ones. */
export const EXTRA_MAX = 999;
export const extraOf = (asm, pid) => { const v = asm.print?.parts?.[pid]?.extra; return Number.isInteger(v) && v >= 1 && v <= EXTRA_MAX ? v : 0; };
/** Sets the extras of one part (`pids`: the ids that are that same part); call it inside an undo step. */
export function setExtra(asm, pids, key, n) {
  const extra = Number.isFinite(n) ? Math.min(EXTRA_MAX, Math.max(0, Math.floor(n))) : 0;
  const print = { ...PRINT_DEFAULTS(), ...(asm.print || {}), parts: { ...(asm.print?.parts || {}) } };
  for (const pid of new Set([...pids, key])) {
    const c = { ...(print.parts[pid] || {}) };
    delete c.extra;
    if (pid === key && extra) c.extra = extra;
    if (Object.keys(c).length) print.parts[pid] = c; else delete print.parts[pid];
  }
  asm.print = print;
  return extra;
}

export function printParts(asm, { buildPart, extras = false }) {
  const counts = new Map();
  for (const i of asm.instances || []) if (!i.hidden && asm.parts[i.part]) counts.set(i.part, (counts.get(i.part) || 0) + 1);
  // The color a part shows in the view: a copy's own color, else the first placement's tint (view3d.js paintInstances, the light theme's).
  const TINTS = ['#c8ced6', '#b9c7d9', '#d6cbb9', '#c2d6c0', '#d6c0cd', '#c9c2d9'], own = new Map(), tint = new Map();
  (asm.instances || []).filter((i) => !i.hidden && asm.parts[i.part]).forEach((i, n) => { if (!tint.has(i.part)) tint.set(i.part, TINTS[n % TINTS.length]); if (i.color && !own.has(i.part)) own.set(i.part, i.color); });
  const byKey = new Map(), out = [];
  for (const pid of Object.keys(asm.parts)) {
    const placed = counts.get(pid) || 0, extra = extras ? extraOf(asm, pid) : 0;
    if (!placed && !extra) continue;
    const sig = JSON.stringify(asm.parts[pid].part);
    let e = byKey.get(sig);
    if (!e) { e = { key: pid, name: asm.parts[pid].name, pids: [], count: 0, placed: 0, extra: 0, mesh: null }; byKey.set(sig, e); out.push(e); }
    e.pids.push(pid); e.placed += placed; e.extra += extra; e.count += placed + extra;
    if (!e.own && own.has(pid)) { e.own = true; e.color = own.get(pid); } else if (!e.color) e.color = tint.get(pid) || TINTS[0];
    if (!e.mesh) e.mesh = buildPart(pid) || null;
  }
  return out;
}

// ---------------------------------------------------------------- orientation

const extentAlong = (P, n) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < P.length; i += 3) { const d = P[i] * n[0] + P[i + 1] * n[1] + P[i + 2] * n[2]; if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; };

export function suggestDown(mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  let diag = 0; { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); } diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); }
  const tol = Math.max(diag * 1e-4, 1e-5), cos1 = Math.cos(Math.PI / 180), cells = new Map(), clusters = [];
  const CELL = 60;   // about 1° per cell of the unit normal
  for (let f = 0; f < nt; f++) {
    const a = I[f * 3] * 3, b = I[f * 3 + 1] * 3, c = I[f * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) continue;
    const n = [nx / l, ny / l, nz / l], area = l / 2, d = n[0] * P[a] + n[1] * P[a + 1] + n[2] * P[a + 2];
    const kx = Math.round(n[0] * CELL), ky = Math.round(n[1] * CELL), kz = Math.round(n[2] * CELL);
    let hit = null;
    for (let dx = -1; dx <= 1 && !hit; dx++) for (let dy = -1; dy <= 1 && !hit; dy++) for (let dz = -1; dz <= 1 && !hit; dz++) {
      const list = cells.get((kx + dx) + ',' + (ky + dy) + ',' + (kz + dz));
      if (list) for (const cl of list) if (n[0] * cl.n[0] + n[1] * cl.n[1] + n[2] * cl.n[2] >= cos1 && Math.abs(d - cl.d) <= tol) { hit = cl; break; }
    }
    if (hit) hit.area += area;
    else { hit = { n, d, area }; clusters.push(hit); const k = kx + ',' + ky + ',' + kz; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(hit); }
  }
  clusters.sort((p, q) => q.area - p.area);
  let best = null;
  for (let i = 0, tried = 0; i < clusters.length && tried < 400; i++) {
    const cl = clusters[i];
    if (best && cl.area < best.area * (1 - 1e-6)) break;
    tried++;
    const [lo, hi] = extentAlong(P, cl.n);   // a supporting plane: every vertex on the inside, the face at the top of its own normal
    if (hi - cl.d > tol) continue;
    const h = hi - lo;
    if (!best || h < best.h - 1e-9) best = { n: cl.n, area: cl.area, h };
  }
  if (best) return { down: best.n.map((v) => v + 0), area: best.area, kind: 'flat', reason: PU.say(t, 'mw62.reason.flat', { area: Math.round(best.area * 10) / 10 }, { area: 'area' }) };
  let pick = null;
  for (const n of [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]]) { const [lo, hi] = extentAlong(P, n); if (!pick || hi - lo < pick.h - 1e-9) pick = { n, h: hi - lo }; }
  return { down: pick.n, area: 0, kind: 'box', reason: PU.say(t, 'mw62.reason.box', { h: Math.round(pick.h * 100) / 100 }, { h: 'len' }) };
}

export function orientMesh(mesh, rot, extraTurns = 0) {
  const R = mulM(rotZ(extraTurns), rot), P = mesh.positions, n = P.length / 3, out = new Float32Array(P.length);
  const lo = [Infinity, Infinity, Infinity], tmp = new Float64Array(P.length);
  for (let i = 0; i < n; i++) {
    const v = mulV(R, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    for (let k = 0; k < 3; k++) { tmp[i * 3 + k] = v[k]; if (v[k] < lo[k]) lo[k] = v[k]; }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = tmp[i * 3 + k] - lo[k];
  return { positions: out, indices: mesh.indices };
}

/** Width, depth, height of a mesh as it lies (after orientMesh). */
export function boxOf(mesh) {
  const P = mesh.positions, hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) if (P[i + k] > hi[k]) hi[k] = P[i + k];
  return { w: hi[0], d: hi[1], h: hi[2] };
}

// ---------------------------------------------------------------- the plates

export function layPlates(items, { bedW = 220, bedD = 220, gap = 5, edge = 0 } = {}) {
  const W = bedW - 2 * edge, D = bedD - 2 * edge, EPS = 1e-9, tooBig = [], list = [];
  for (const it of items) {
    const fits = it.w <= W + EPS && it.d <= D + EPS, fitsT = it.d <= W + EPS && it.w <= D + EPS;
    if (!fits && !fitsT) { tooBig.push(it.id); continue; }
    for (let c = 1; c <= Math.max(1, it.count | 0); c++) list.push({ id: it.id, copy: c, w: fits ? it.w : it.d, d: fits ? it.d : it.w, turned: !fits });
  }
  list.sort((p, q) => q.d - p.d || q.w - p.w || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0) || p.copy - q.copy);
  const plates = [];   // { shelves: [{ y, d, x }], items }
  for (const it of list) {
    let done = false;
    for (const pl of plates) {
      for (const sh of pl.shelves) if (it.d <= sh.d + EPS && sh.x + it.w <= W + EPS) { pl.items.push({ id: it.id, copy: it.copy, x: edge + sh.x, y: edge + sh.y, turned: it.turned }); sh.x += it.w + gap; done = true; break; }
      if (done) break;
      const y = pl.shelves.length ? pl.shelves[pl.shelves.length - 1].y + pl.shelves[pl.shelves.length - 1].d + gap : 0;
      if (y + it.d <= D + EPS) { pl.shelves.push({ y, d: it.d, x: it.w + gap }); pl.items.push({ id: it.id, copy: it.copy, x: edge, y: edge + y, turned: it.turned }); done = true; break; }
    }
    if (!done) plates.push({ shelves: [{ y: 0, d: it.d, x: it.w + gap }], items: [{ id: it.id, copy: it.copy, x: edge, y: edge, turned: it.turned }] });
  }
  return { plates: plates.map((p) => p.items), tooBig };
}

/**
 * 0.16 MW.1113: one part, as many copies as fit on one bed. Boxes only (w across, d deep as the part lies).
 * Takes the best of: all upright, all turned, k rows of one way with the strip left over in the other (every k, both orders),
 * and the same split along the width. Ties: fewer turned copies, then the first found. → { items: [{ copy, x, y, turned }], rows }
 */
export function fillPlate({ w, d }, { bedW = 220, bedD = 220, gap = 5, edge = 0, most = 2000 } = {}) {
  const W = bedW - 2 * edge, D = bedD - 2 * edge, EPS = 1e-9, cap = Math.max(0, most | 0);
  const n = (len, s) => (s > 0 && s <= len + EPS ? Math.floor((len + gap + EPS) / (s + gap)) : 0);
  const up = { w, d, turned: false }, tu = { w: d, d: w, turned: true };
  const blk = (o, x0, y0, len, wid) => ({ o, x0, y0, cols: n(len, o.w), rows: n(wid, o.d) });   // a block of boxes o in a region len wide, wid deep
  const cands = [[blk(up, 0, 0, W, D)], [blk(tu, 0, 0, W, D)]];
  for (const [A, B] of [[up, tu], [tu, up]]) {
    const ra = n(D, A.d);
    for (let k = 1; k < ra; k++) {   // k rows of A across the width; the strip left in depth for B
      const used = k * (A.d + gap), a = blk(A, 0, 0, W, 0); a.rows = k;
      cands.push([a, blk(B, 0, used, W, D - used)]);
    }
    const ca = n(W, A.w);
    for (let k = 1; k < ca; k++) {   // the same split along the width: k columns of A over the depth
      const used = k * (A.w + gap), a = blk(A, 0, 0, 0, D); a.cols = k;
      cands.push([a, blk(B, used, 0, W - used, D)]);
    }
  }
  let best = null;
  for (const c of cands) {
    let count = 0, turned = 0;
    for (const b of c) { const m = b.cols * b.rows; count += m; if (b.o.turned) turned += m; }
    if (!best || count > best.count || (count === best.count && turned < best.turned)) best = { c, count, turned };
  }
  if (!best || !best.count || !cap) return { items: [], rows: 0 };
  const items = [];
  for (const b of best.c) for (let r = 0; r < b.rows; r++) for (let q = 0; q < b.cols; q++) items.push({ x: edge + b.x0 + q * (b.o.w + gap), y: edge + b.y0 + r * (b.o.d + gap), turned: b.o.turned });
  items.sort((p, q) => p.y - q.y || p.x - q.x);
  const out = items.slice(0, cap).map((it, i) => ({ copy: i + 1, x: it.x, y: it.y, turned: it.turned }));
  return { items: out, rows: new Set(out.map((it) => it.y)).size };
}

// ---------------------------------------------------------------- files

const xmlEsc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v) => { const r = Math.abs(v) < 1e-12 ? 0 : v; return Number(r.toPrecision(10)).toString(); };
// A name Windows can create: no reserved device names, no trailing dots or spaces (0.14 MW.215).
const safeName = (s) => {
  const n = String(s || 'part').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim().slice(0, 80).replace(/[. ]+$/, '') || 'part';
  return /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]) *(\.|$)/i.test(n) ? '_' + n : n;
};

export function plate3mf(objects, { name = 'plate', app = 'PartCraft' } = {}) {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
    ` <metadata name="Title">${xmlEsc(name)}</metadata>\n <metadata name="Application">${xmlEsc(app)}</metadata>\n <resources>\n`];
  // MW.1302: an entry { name, parts: [{ name, mesh }] } is written as the objects of its parts and one components object made of them
  const list = objects.flatMap((o) => o.parts || [o]);
  list.forEach((o, k) => {
    const P = o.mesh.positions, I = o.mesh.indices;
    out.push(`  <object id="${k + 1}" type="model" name="${xmlEsc(o.name)}">\n   <mesh>\n    <vertices>\n`);
    for (let i = 0; i < P.length; i += 3) out.push(`     <vertex x="${num(P[i])}" y="${num(P[i + 1])}" z="${num(P[i + 2])}"/>\n`);
    out.push('    </vertices>\n    <triangles>\n');
    for (let f = 0; f < I.length; f += 3) out.push(`     <triangle v1="${I[f]}" v2="${I[f + 1]}" v3="${I[f + 2]}"/>\n`);
    out.push('    </triangles>\n   </mesh>\n  </object>\n');
  });
  let meshId = 0, wholeId = list.length;
  const build = objects.map((o) => {
    if (!o.parts) return ++meshId;
    out.push(`  <object id="${++wholeId}" type="model" name="${xmlEsc(o.name)}">\n   <components>\n`, ...o.parts.map(() => `    <component objectid="${++meshId}"/>\n`), '   </components>\n  </object>\n');
    return wholeId;
  });
  out.push(' </resources>\n <build>\n');
  objects.forEach((o, k) => out.push(`  <item objectid="${build[k]}" transform="1 0 0 0 1 0 0 0 1 ${num(o.x || 0)} ${num(o.y || 0)} 0"/>\n`));
  out.push(' </build>\n</model>\n');
  const types = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>\n';
  const rels = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n';
  return zipStored([{ name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: rels }, { name: '3D/3dmodel.model', data: out.join('') }]);
}

export const PART_FORMATS = ['stl', '3mf', 'obj', 'glb'];
/** 0.16 MW.1142: this zip's STL and OBJ are Z up as they always were (As each format expects); the Up axis choice may say Y. */
const zipUp = () => (upPref.get() === 'y' ? 'y' : 'z');
const WRITE = {
  stl: (p, n) => stlBinary(zipUp('stl') === 'y' ? turnMeshToY(p.mesh) : p.mesh, n),   // 0.16 MW.1142: the parts here are held Z up; Y up turns them back
  '3mf': (p, n) => plate3mf([{ name: n, mesh: p.mesh, x: 0, y: 0 }], { name: n }),
  obj: (p, n) => objText(zipUp('obj') === 'y' ? turnMeshToY(p.mesh) : p.mesh, n, { up: zipUp('obj') }),
  glb: (p, n) => glbBinary(p.mesh, n, { color: p.color }),
};
const mm1 = (v) => String(Math.round(v * 100) / 100);

export function partsZip(parts, format = 'stl') {
  const write = WRITE[PART_FORMATS.includes(format) ? format : 'stl'], ext = PART_FORMATS.includes(format) ? format : 'stl';
  const used = new Set(), list = [];
  const files = parts.map((p) => {
    let base = safeName(p.name), n = base, k = 2;
    while (used.has(n.toLowerCase())) n = base + '-' + k++;
    used.add(n.toLowerCase());
    if (p.count) { const s = p.size || boxOf(p.mesh); list.push(t('mw215.list.line', { file: n + '.' + ext, n: p.count, w: mm1(s.w), d: mm1(s.d), h: mm1(s.h) })); }
    return { name: n + '.' + ext, data: write(p, n) };
  });
  if (list.length) files.push({ name: 'print-list.txt', data: list.join('\r\n') + '\r\n' });
  return zipStored(files);
}

/** 0.14 MW.369: volume of a closed mesh in mm³ (signed tetrahedra, 64-bit). */
export function meshVolumeOf(mesh) {
  const P = mesh.positions, I = mesh.indices;
  let v = 0;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return Math.abs(v / 6);
}

// ---------------------------------------------------------------- many ways at once (Lay all down)

/** Writes the ways of many parts into `print.parts` in one go. list [{ key, down, auto }]; auto: chosen by Lay all down, not by hand. */
export function setDowns(print, list) {
  for (const { key, down, auto } of list) {
    const c = { ...(print.parts[key] || {}), down: [...down] };
    if (auto) c.auto = true; else delete c.auto;
    print.parts[key] = c;
  }
  return print;
}

// ---------------------------------------------------------------- what the assembly keeps (asm.print; older readers ignore the key)

export const PRINT_DEFAULTS = () => ({ bed: [220, 220], gap: 5, copies: 'placed', parts: {} });
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** From a file (untrusted) → a clean copy, or null when there is nothing usable. `partIds` limits the part keys (a Set), when given. */
export function readPrint(raw, partIds = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = PRINT_DEFAULTS();
  if (Array.isArray(raw.bed) && raw.bed.length === 2 && raw.bed.every((v) => fin(v, 1, 5000))) o.bed = [raw.bed[0], raw.bed[1]];
  if (fin(raw.gap, 0, 500)) o.gap = raw.gap;
  if (raw.copies === 'one') o.copies = 'one';
  if (Number.isInteger(raw.plates) && raw.plates >= 1 && raw.plates <= 9999) o.plates = raw.plates;   // 0.16 MW.1490: plates of the last downloaded layout
  { const c = cleanChoice(raw.choice); if (c) o.choice = c; }   // 0.14 MW.369: { printer, nozzle, material } copies; no file version (an older reader ignores the key)
  if (raw.parts && typeof raw.parts === 'object') {
    for (const [k, v] of Object.entries(raw.parts).slice(0, 2000)) {
      if (!/^p\d{1,9}$/.test(k) || (partIds && !partIds.has(k)) || !v || typeof v !== 'object') continue;
      const e = {};
      if (Array.isArray(v.down) && v.down.length === 3 && v.down.every((x) => fin(x, -1.0000001, 1.0000001)) && Math.hypot(...v.down) > 0.5) e.down = norm(v.down);
      if (v.auto === true && e.down) e.auto = true;   // the way was set by Lay all down (older builds drop the key)
      if (Number.isInteger(v.turns) && v.turns % 4 !== 0) e.turns = ((v.turns % 4) + 4) % 4;
      if (v.skip === true) e.skip = true;
      if (Number.isInteger(v.extra) && v.extra >= 1 && v.extra <= EXTRA_MAX) e.extra = v.extra;   // 0.16 MW.1388 (older builds drop the key)
      { const m = cleanMaterial(v.material); if (m) e.material = m; }   // 0.14 MW.369: this part prints in its own material
      { const p = cleanPrinter(v.printer); if (p) e.printer = p; }   // 0.15 MW.847: and on its own printer (a copy)
      if (Object.keys(e).length) o.parts[k] = e;
    }
  }
  return o;
}
