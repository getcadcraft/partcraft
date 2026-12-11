/* SPDX-License-Identifier: Apache-2.0 */
/**
 * decals-pc.js — MW.333: decals in PartCraft's Render workspace: a logo or label picture on a flat or round face, moved,
 * turned and scaled by number, drawn by both render engines. Our own design; DOM-free (a picture is decoded by the caller).
 *
 * In the part file (top level `decals`, no file version: an older build ignores it, a file without it opens unchanged):
 *   decals = { pictures: { p<8>: { name, w, h, src: 'data:image/png;base64,…' } },
 *              items: [{ id d<8>, name, pic, faceRef { name, at [x, y, z] mm }, u, v (mm from the face's middle), angle (deg),
 *                        width, height (mm), opacity 0–1, gloss 0–1, over: bool (over other decals on the face), hidden?: bool }] }
 *
 *   cleanDecals(raw) → { pictures, items } | null          the only way a decal from a file gets in (untrusted)
 *   faceFrame(build, fi) → { o, n, u, v, round } | null     the face's own frame (mm): origin = the face's middle
 *   resolve(d, build) → { ok, fi, frame } | { ok: false }   the decal's face after a rebuild (brep.js findFace: name, nearest `at`)
 *   placed(d, frame) → { o, n, u, v, hw, hh, depth }        the decal's box on the face
 *   decalGeometry(box, build, fi, lift) → { pos, nor, uv, n }  the face's triangles clipped to the box (mm; uv in metres)
 *   sceneDecals(part, build, pixels) → [{ geometry data, look }]   what a scene item carries (render-pc-scene.js `decals`)
 *   entryFor(d, pix) → a render/materials.js document-material entry (layers: the picture, its cut-out, gloss)
 *   fitSize(pic, face) → [w, h] mm      a sensible first size with the picture's own aspect
 *   LIMIT 64 decals, PICTURE_LIMIT 24 pictures, MAX_SIDE 4096
 */

/** The face a reference means now (brep.js findFace's rule, kept here so part.js can import this file): same name, nearest its point. */
function findFace(faces, ref) {
  let best = -1, bd = Infinity;
  faces.forEach((f, i) => {
    if (f.name !== ref.name) return;
    const d = ref.at && f.at ? Math.hypot(f.at[0] - ref.at[0], f.at[1] - ref.at[1], f.at[2] - ref.at[2]) : 0;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

export const LIMIT = 64;
export const PICTURE_LIMIT = 24;
export const MAX_SIDE = 4096;
export const MAX_SRC = 6e6;   // characters of one picture's data URL
export const DECAL_ID = /^d[a-z0-9]{8}$/;
export const PIC_ID = /^p[a-z0-9]{8}$/;
const SRC_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

const num = (x, lo, hi, d) => { const v = Number(x); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
const ALNUM = '0123456789abcdefghijklmnopqrstuvwxyz';
export function newId(prefix, taken = () => false) {
  for (;;) { let s = prefix; for (let i = 0; i < 8; i++) s += ALNUM[Math.floor(Math.random() * 36)]; if (!taken(s)) return s; }
}

/** A picture size within the cap: the long side at most MAX_SIDE (an SVG is drawn once at this size). */
export function cappedSize(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), scaled: k < 1 };
}

export function cleanDecals(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const pictures = {};
  if (raw.pictures && typeof raw.pictures === 'object' && !Array.isArray(raw.pictures)) {
    for (const [id, p] of Object.entries(raw.pictures).slice(0, PICTURE_LIMIT)) {
      if (!PIC_ID.test(id) || !p || typeof p.src !== 'string' || p.src.length > MAX_SRC || !SRC_RE.test(p.src)) continue;
      const w = Math.round(num(p.w, 1, MAX_SIDE, 0)), h = Math.round(num(p.h, 1, MAX_SIDE, 0));
      if (!w || !h) continue;
      pictures[id] = { name: typeof p.name === 'string' ? p.name.slice(0, 80) : '', w, h, src: p.src };
    }
  }
  const items = [], seen = new Set();
  for (const x of (Array.isArray(raw.items) ? raw.items : []).slice(0, LIMIT)) {
    if (!x || typeof x.id !== 'string' || !DECAL_ID.test(x.id) || seen.has(x.id) || !pictures[x.pic]) continue;
    const r = x.faceRef;
    if (!r || typeof r.name !== 'string' || r.name.length > 400) continue;
    const at = Array.isArray(r.at) && r.at.length === 3 && r.at.every((k) => Number.isFinite(k) && Math.abs(k) < 1e9) ? r.at.map(Number) : null;
    seen.add(x.id);
    items.push({ id: x.id, name: typeof x.name === 'string' ? x.name.slice(0, 80) : '', pic: x.pic, faceRef: { name: r.name, ...(at ? { at } : {}) },
      u: num(x.u, -1e6, 1e6, 0), v: num(x.v, -1e6, 1e6, 0), angle: num(x.angle, -3600, 3600, 0), width: num(x.width, 0.01, 1e5, 10), height: num(x.height, 0.01, 1e5, 10),
      opacity: num(x.opacity, 0, 1, 1), gloss: num(x.gloss, 0, 1, 0.3), over: x.over === true, ...(x.hidden === true ? { hidden: true } : {}) });
  }
  const used = new Set(items.map((d) => d.pic));
  for (const id of Object.keys(pictures)) if (!used.has(id)) delete pictures[id];
  return items.length ? { pictures, items } : null;
}

/** The face's own frame from its triangles (mm). A flat face: n = its normal, o = the area-weighted middle. A cylinder: n = outward from the axis at the middle. */
export function faceFrame(build, fi) {
  const M = build?.mesh, F = build?.faces?.[fi];
  if (!M || !M.triFace || !F) return null;
  const P = M.positions, I = M.indices;
  let area = 0, c = [0, 0, 0], nn = [0, 0, 0];
  const tris = [];
  for (let t = 0; t < M.triFace.length; t++) {
    if (M.triFace[t] !== fi) continue;
    const a = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3].map((i) => [P[i], P[i + 1], P[i + 2]]);
    const cr = cross([a[1][0] - a[0][0], a[1][1] - a[0][1], a[1][2] - a[0][2]], [a[2][0] - a[0][0], a[2][1] - a[0][1], a[2][2] - a[0][2]]);
    const ar = Math.hypot(...cr) / 2;
    if (!(ar > 0)) continue;
    area += ar;
    for (let k = 0; k < 3; k++) { c[k] += ((a[0][k] + a[1][k] + a[2][k]) / 3) * ar; nn[k] += cr[k] / 2; }
    tris.push({ a, cr, ar });
  }
  if (!(area > 0)) return null;
  c = c.map((x) => x / area);
  const round = (F.type === 'cylinder' || F.type === 'cone') && F.axis ? F.axis : null;
  let n, o = c, v;
  if (round) {
    const d = unit(round.d || round.direction), ao = round.o || round.origin;
    if (!d || !ao) return null;
    // the point of the face nearest its middle, and the axis's distance from it
    let best = null, bd = Infinity;
    for (const T of tris) for (const p of T.a) { const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = dot(q, q); if (l < bd) { bd = l; best = p; } }
    const w = [best[0] - ao[0], best[1] - ao[1], best[2] - ao[2]], s = dot(w, d), wr = [w[0] - d[0] * s, w[1] - d[1] * s, w[2] - d[2] * s], rad = unit(wr);
    if (!rad) return null;
    // the middle along the axis (of the face's triangles), on the surface where the nearest corner is
    const sc = dot([c[0] - ao[0], c[1] - ao[1], c[2] - ao[2]], d), rr = Math.hypot(wr[0], wr[1], wr[2]);
    best = [0, 1, 2].map((k) => ao[k] + d[k] * sc + rad[k] * rr);
    const tn = unit(nn) || rad;   // area-weighted normal: ~0 for a whole cylinder; the nearest triangle's sign decides
    let near = tris[0], nd = Infinity;
    for (const T of tris) { const m = [(T.a[0][0] + T.a[1][0] + T.a[2][0]) / 3 - best[0], (T.a[0][1] + T.a[1][1] + T.a[2][1]) / 3 - best[1], (T.a[0][2] + T.a[1][2] + T.a[2][2]) / 3 - best[2]], l = dot(m, m); if (l < nd) { nd = l; near = T; } }
    const tnorm = unit(near.cr) || tn;
    n = dot(rad, tnorm) >= 0 ? rad : rad.map((x) => -x);
    v = d[1] < -1e-9 ? d.map((x) => -x) : d; o = best;
  } else {
    n = unit(F.n || nn);
    if (!n) return null;
    // PartCraft's view is Y up: v runs up the face; on a level face (a top view: north is -Z) v points north
    v = Math.abs(n[1]) > 0.999 ? [0, 0, -1] : unit([-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]]);
    if (!v) return null;
  }
  const u = unit(cross(v, n));
  return { o, n, u, v, round: !!round };
}

export function resolve(d, build) {
  const fi = build?.faces?.length ? findFace(build.faces, d.faceRef) : -1;
  if (fi < 0) return { ok: false };
  const frame = faceFrame(build, fi);
  return frame ? { ok: true, fi, frame } : { ok: false };
}

/** The decal's box on the frame: offsets in the face, then turned by `angle` about the normal. */
export function placed(d, f) {
  const a = (d.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const o = [0, 1, 2].map((k) => f.o[k] + f.u[k] * d.u + f.v[k] * d.v);
  const u = [0, 1, 2].map((k) => f.u[k] * c + f.v[k] * s), v = cross(f.n, u);
  const hw = d.width / 2, hh = d.height / 2;
  return { o, n: f.n, u, v, hw, hh, depth: f.round ? Math.max(1, 0.25 * Math.max(d.width, d.height)) : 0.5 };
}

const MAXP = 12;
const A = new Float64Array(MAXP * 3), B = new Float64Array(MAXP * 3);
function clipAxis(src, k, dst, axis, s, lim) {
  let m = 0;
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k, a = s * src[i * 3 + axis] - lim, b = s * src[j * 3 + axis] - lim;
    if (a <= 0) { dst[m * 3] = src[i * 3]; dst[m * 3 + 1] = src[i * 3 + 1]; dst[m * 3 + 2] = src[i * 3 + 2]; m++; }
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const t = a / (a - b); for (let c = 0; c < 3; c++) dst[m * 3 + c] = src[i * 3 + c] + (src[j * 3 + c] - src[i * 3 + c]) * t; m++; }
    if (m >= MAXP - 1) break;
  }
  return m;
}

/** The face's triangles clipped to the box, lifted `lift` mm off the face along each triangle's normal; uv in metres from the lower-left corner. */
export function decalGeometry(box, build, fi, lift = 0.01) {
  const M = build.mesh, P = M.positions, I = M.indices, pos = [], nor = [], uv = [];
  const { o, n, u, v, hw, hh, depth } = box;
  for (let t = 0; t < M.triFace.length; t++) {
    if (M.triFace[t] !== fi) continue;
    const p = [0, 1, 2].map((c) => { const i = I[t * 3 + c] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    const fn = unit(cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]));
    if (!fn || dot(fn, n) < 0.17) continue;   // facing away from the decal's side: left out
    for (let c = 0; c < 3; c++) { const q = [p[c][0] - o[0], p[c][1] - o[1], p[c][2] - o[2]]; A[c * 3] = dot(q, u); A[c * 3 + 1] = dot(q, v); A[c * 3 + 2] = dot(q, n); }
    let k = 3;
    k = clipAxis(A, k, B, 0, 1, hw); if (k < 3) continue;
    k = clipAxis(B, k, A, 0, -1, hw); if (k < 3) continue;
    k = clipAxis(A, k, B, 1, 1, hh); if (k < 3) continue;
    k = clipAxis(B, k, A, 1, -1, hh); if (k < 3) continue;
    k = clipAxis(A, k, B, 2, 1, depth); if (k < 3) continue;
    k = clipAxis(B, k, A, 2, -1, depth); if (k < 3) continue;
    for (let j = 1; j + 1 < k; j++) for (const c of [0, j, j + 1]) {
      const x = A[c * 3], y = A[c * 3 + 1], z = A[c * 3 + 2];
      for (let a = 0; a < 3; a++) pos.push(o[a] + u[a] * x + v[a] * y + n[a] * z + fn[a] * lift);
      nor.push(fn[0], fn[1], fn[2]);
      uv.push((x + hw) / 1000, (y + hh) / 1000);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), n: pos.length / 9 };
}

/** A sensible first size (mm): the picture's aspect, its long side a third of the face's shorter extent (at most 200 mm). */
export function fitSize(pic, build, fi) {
  const M = build?.mesh;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  if (M?.triFace) for (let t = 0; t < M.triFace.length; t++) if (M.triFace[t] === fi) for (let c = 0; c < 3; c++) { const i = M.indices[t * 3 + c] * 3; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], M.positions[i + a]); hi[a] = Math.max(hi[a], M.positions[i + a]); } }
  const ext = [0, 1, 2].map((a) => hi[a] - lo[a]).filter((x) => Number.isFinite(x) && x > 1e-6).sort((a, b) => a - b);
  const base = ext.length ? Math.min(200, Math.max(1, ext[0] / 3)) : 20;
  const k = base / Math.max(pic.w, pic.h, 1);
  return [+(pic.w * k).toFixed(3), +(pic.h * k).toFixed(3)];
}

/** The decal's material entry (render/materials.js): the picture as base colour and cut-out; `pix` = { w, h, data: RGBA8, top row first }. */
export function entryFor(d, pix, rev = 1) {
  const size = [d.width / 1000, d.height / 1000], rough = Math.max(0.05, 1 - 0.85 * d.gloss);
  const layers = (n = 512) => {
    const base = new Uint8Array(n * n * 4), data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      const sy = Math.min(pix.h - 1, Math.floor(((n - 1 - y) + 0.5) * pix.h / n));   // rows run bottom-up
      for (let x = 0; x < n; x++) {
        const sx = Math.min(pix.w - 1, Math.floor((x + 0.5) * pix.w / n)), s = (sy * pix.w + sx) * 4, q = (y * n + x) * 4;
        base[q] = pix.data[s]; base[q + 1] = pix.data[s + 1]; base[q + 2] = pix.data[s + 2]; base[q + 3] = 255;
        data[q] = 128; data[q + 1] = 128; data[q + 2] = 0; data[q + 3] = Math.round(pix.data[s + 3] * d.opacity);
      }
    }
    return { base, data, emit: null, size, rough: false, normal: false, metal: false, opacity: true, mapping: 0, sharpness: 0, normalStrength: 1 };
  };
  const bakeInfo = { normalStrength: 1, opacity: 1, flags: { rough: false, metal: false, normal: false, opacity: true } };
  return {
    id: 'dcl-' + d.id, cat: 'mine', node: true, tex: null, bump: 0, rev, name: d.name || 'Decal', color: '#ffffff', rough, metal: 0, glass: 0, size, mapping: 0,
    pbr: { base_color: [1, 1, 1], base_metalness: 0, specular_roughness: rough, geometry_opacity: 1 },
    bake: () => bakeInfo, layers,
  };
}

let REV = 0;
/** Per decal the draw data for a scene item: [{ pos, nor, uv (mm; uv in metres), look }] and the entries they need. `pixels(picId)` → pix | null. */
export function sceneDecals(part, build, pixels) {
  const D = part?.decals, out = [], entries = [];
  if (!D?.items?.length || !build?.mesh?.triFace) return { items: out, entries };
  const ext = build.mesh.positions;
  let big = 0;
  for (let i = 0; i < ext.length; i++) big = Math.max(big, Math.abs(ext[i]));
  for (const d of D.items) {
    if (d.hidden) continue;
    const pix = pixels(d.pic), r = resolve(d, build);
    if (!pix || !r.ok) continue;
    const g = decalGeometry(placed(d, r.frame), build, r.fi, Math.max(0.005, big * 2e-4) * (d.over ? 2 : 1));
    if (!g.n) continue;
    const e = entryFor(d, pix, ++REV);   // a new revision each time: the engines' texture caches never hold an older picture
    entries.push(e);
    out.push({ pos: g.pos, nor: g.nor, uv: g.uv, look: 'mat:' + e.id });
  }
  return { items: out, entries };
}

// ---------------------------------------------------------------- changes (each returns a new block; the caller commits it as one undo step)
const copyBlock = (b) => ({ pictures: { ...(b?.pictures || {}) }, items: (b?.items || []).map((d) => ({ ...d, faceRef: { ...d.faceRef } })) });
const tidy = (b) => { const used = new Set(b.items.map((d) => d.pic)); for (const k of Object.keys(b.pictures)) if (!used.has(k)) delete b.pictures[k]; return b.items.length ? b : null; };

/** A new decal on face `fi` of `build`: at the face's middle, the picture's aspect. pic = { id?, name, w, h, src }. → { block, id } | null (limit) */
export function addDecal(block, pic, build, fi, name = '') {
  const b = copyBlock(block);
  if (b.items.length >= LIMIT) return null;
  const F = build?.faces?.[fi];
  if (!F || typeof F.name !== 'string') return null;
  let pid = pic.id && b.pictures[pic.id] ? pic.id : null;
  if (!pid) {
    if (Object.keys(b.pictures).length >= PICTURE_LIMIT) return null;
    pid = newId('p', (x) => !!b.pictures[x]);
    b.pictures[pid] = { name: String(pic.name || '').slice(0, 80), w: pic.w, h: pic.h, src: pic.src };
  }
  const [width, height] = fitSize(b.pictures[pid], build, fi);
  const id = newId('d', (x) => b.items.some((d) => d.id === x));
  b.items.push({ id, name: String(name || pic.name || '').slice(0, 80), pic: pid, faceRef: { name: F.name, ...(F.at ? { at: F.at.map((v) => +v.toFixed(6)) } : {}) },
    u: 0, v: 0, angle: 0, width, height, opacity: 1, gloss: 0.3, over: false });
  return { block: b, id, pid };
}
export function updateDecal(block, id, patch) {
  const b = copyBlock(block), i = b.items.findIndex((d) => d.id === id);
  if (i < 0) return null;
  const c = cleanDecals({ pictures: b.pictures, items: [{ ...b.items[i], ...patch, id }] });
  if (!c) return null;
  b.items[i] = c.items[0];
  return b;
}
export function removeDecal(block, id) { const b = copyBlock(block); b.items = b.items.filter((d) => d.id !== id); return tidy(b); }
/** A copy of decal `id` (on face `fi` of build when given: "Copy to face…"). */
export function copyDecal(block, id, build = null, fi = -1) {
  const b = copyBlock(block), d = b.items.find((x) => x.id === id);
  if (!d || b.items.length >= LIMIT) return null;
  const nid = newId('d', (x) => b.items.some((q) => q.id === x));
  const n = { ...d, id: nid, faceRef: { ...d.faceRef }, name: d.name };
  if (build && fi >= 0 && build.faces?.[fi]) { const F = build.faces[fi]; n.faceRef = { name: F.name, ...(F.at ? { at: F.at.map((v) => +v.toFixed(6)) } : {}) }; n.u = 0; n.v = 0; }
  b.items.push(n);
  return { block: b, id: nid };
}
/** The decal put on another face (a decal whose face is gone keeps everything else). */
export function moveToFace(block, id, build, fi) {
  const F = build?.faces?.[fi];
  if (!F || typeof F.name !== 'string') return null;
  return updateDecal(block, id, { faceRef: { name: F.name, ...(F.at ? { at: F.at.map((v) => +v.toFixed(6)) } : {}) }, u: 0, v: 0 });
}
