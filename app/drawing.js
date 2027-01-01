/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing.js — a drawing sheet from the part (DOM-free): front, top and right orthographic views
 * in third-angle projection (top above front, right to the right) plus an isometric view, with
 * hidden edges dashed, overall dimensions, a border and a title block; written as a vector PDF.
 *
 *   const sheet = makeDrawing(mesh, { name, date, paper: 'a3' })   → display list in mm
 *   const { bytes } = await toPdf(sheet)
 *
 * Edges drawn: sharp edges (faces meeting at more than 20°) and, per view, silhouettes of curved
 * (faceted) surfaces — where a facet turned to the viewer meets one turned away. Visibility:
 * each edge is cut into short pieces and each piece's midpoint is tested against the triangles
 * in front of it (a grid over the view keeps that quick). Curves are their facets, as in the model.
 * The PDF writer is a trimmed copy of CadCraft's plot.js (Helvetica, WinAnsi, FlateDecode).
 * Scales are the ISO 5455 series (1:1, 1:2, 1:5, 1:10 … and 2:1, 5:1, 10:1).
 */
import * as V from './vec.js';
import { CP1252, SUBST, charAdvance, setFace, FACES } from './font.js';
import { t as appT, fill as fillWords, locale } from './i18n.js';
import { wordsFor } from './drawing-lang.js';   // MW.385: the language of the drawing
let words = null;   // the chosen language's words while a sheet is composed (MW.385)
/** The app's word, or the drawing language's while a sheet is composed (a key it lacks stays the app's). */
const t = (key, vars = {}) => { const v = words && words[key]; return typeof v === 'string' ? fillWords(v, vars) : appT(key, vars); };
import { screwValues, FIT_KINDS } from './screw-sizes.js';   // 0.14 MW.159
import { holeThread } from './design-features.js';
import { gripText } from './rivet-nut.js';   // 0.15 MW.734
import { MAX_REVISIONS, nameFeatures } from './part.js';
import { sheetsOf, viewIds, viewSheet, addedView, layoutOf, alignOf, defaultAlign, parentOf, breaksFor, viewNameOf, shadeOf, frameBox, viewHide, ownHidden } from './drawing-model.js';   // ORS4.12: the saved model
import { viewMap, paperSize } from './drawing-map.js';
import { basisOf, foldSide, sectionSight, recipeOf, breakoutRecipe, turnPoint, geometryViews, withFaces } from './drawing-views.js';
import { outlinePoly, clipToPoly, dropStepLines, joinAtSteps } from './drawing-shapes2d.js';   // 0.14 MW.193
import { around, hits, freeSpot, alongSpot, alignShift } from './drawing-layout.js';
import * as DU from './drawing-units.js';   // MW.256
import { placeBorder, sameShape } from './drawing-border.js';   // MW.663
import { flatPartsOf } from './drawing-anchors.js';   // MW.1109
import { putEnd, resolveEnd, needsTail } from './drawing-ends.js';   // MW.1725
import { placeFrames } from './drawing-frames.js';   // MW.1755
import { sheetDims, noteAt } from './drawing-dims.js';   // ORS4.11: dimensions and center marks; ORS4.15: symbols follow their edges
import { sheetOrdinates } from './drawing-ordinate.js';   // MW.188
import * as LN from './drawing-lines.js';   // MW.1765: single lines of a view hidden or colored
import { bodyHideTest } from './drawing-body-hide.js';   // MW.1580
import { composeItems, hatchSegs } from './drawing-items-draw.js';   // ORS4.13 / ORS4.14
import { PATTERNS } from './draftkit/hatch.js';
import { PLAIN_PATTERN, loopsOfSegs } from './drawing-cut.js';   // MW.178
import { crossSegs, revolvePlace, crossRect, revolveLegs, legSpan } from './drawing-cross.js';   // MW.752, MW.803
import { rgbUnit } from './drawing-color.js';
import { composeStamp, statusWord } from './drawing-status.js';   // MW.131
import { fillCodes, fillNote, partLookup } from './prop-codes.js';   // 0.16 MW.1021
import { volumeWords, areaWords } from './measure.js';
import { exportBodies } from './bodies.js';
import { massText, cellWidths } from './drawing-mass.js';   // 0.14 MW.464
import { standardText, fieldsOf, valueTextOf } from './part-props.js';   // 0.17 ORS4.39: the title block reads the part's own properties
import { asksPerBody, tagBody, hiddenEdgesOn, tangentMode, tangentSegments, clipSegments, chainSegments, PHANTOM, TANGENT_WIDTH } from './drawing-tangent.js';   // MW.161

export const VIEWS = {
  front: { dir: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], get label() { return t('model.drawing.view.front'); } },
  top: { dir: [0, 1, 0], right: [1, 0, 0], up: [0, 0, -1], get label() { return t('model.drawing.view.top'); } },
  right: { dir: [1, 0, 0], right: [0, 0, -1], up: [0, 1, 0], get label() { return t('model.drawing.view.right'); } },
  iso: (() => { const d = V.norm([1, 1, 1]); const r = V.norm(V.cross([0, 1, 0], d)); return { dir: d, right: r, up: V.cross(d, r), get label() { return t('model.drawing.view.iso'); } }; })(),
};
// ISO 5455 recommended scales (reduction and enlargement)
export const SCALES = [10, 5, 2, 1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100, 1 / 200, 1 / 500, 1 / 1000];
// what a person may pick: ISO 5455 plus 1:2.5, 1:25 and 1:75 (FX.1033, building drawings). Automatic fitting keeps SCALES, so nobody's sheet changes on its own.
export const SCALES_ALL = [10, 5, 2, 1, 1 / 2, 1 / 2.5, 1 / 5, 1 / 10, 1 / 20, 1 / 25, 1 / 50, 1 / 75, 1 / 100, 1 / 200, 1 / 500, 1 / 1000];
// sheet sizes: drawing-papers.js (MW.654: long sheets and a size of your own). Keys are what part.drawing.sheet stores.
import { PAPERS, paperOf, paperName, sheetLabel, isPaperKey } from './drawing-papers.js';
import { revColumns } from './drawing-revtable.js';   // 0.16 MW.1016
export { PAPERS, paperOf, sheetLabel };
/** The next revision letter after the last one (A, B … Z, AA …; digits count up). */
export function nextRevision(revs) {
  const last = revs && revs.length ? String(revs[revs.length - 1].rev || '') : '';
  if (!last) return 'A';
  if (/^\d+$/.test(last)) return String(Number(last) + 1);
  if (/^[A-Z]+$/.test(last)) {
    const a = last.split('');
    for (let i = a.length - 1; i >= 0; i--) { if (a[i] !== 'Z') { a[i] = String.fromCharCode(a[i].charCodeAt(0) + 1); return a.join(''); } a[i] = 'A'; }
    return 'A' + a.join('');
  }
  return last + '1';
}
const SHARP = Math.cos(20 * Math.PI / 180);
const margin0 = 10;   // border inset (mm)
export const SHEET_MARGIN = margin0;

/** True in the lab (the dev build), false in a released build: the title block says "(lab build)" only in the lab (FX.1033). */
export const isLabBuild = () => { try { return /\/dev\/[^/]*$/.test(import.meta.url) || /^\/lab\//.test(globalThis.location?.pathname || ''); } catch { return false; } };
/** The title block's "Drawn with PartCraft" line (the lab build adds its words; a release does not). */
export const madeWith = (occt = false) => (isLabBuild() ? t(occt ? 'xch.asmdwg.made_occt' : 'drawing.tb.made') : t(occt ? 'xch.asmdwg.made_occt_rel' : 'drawing.tb.made_rel'));
// up to three decimals, trailing zeros cut: the standard scales print as they always did, a typed one as typed (MW.1011)
export const scaleLabel = (s) => (s >= 1 ? `${+s.toFixed(3)}:1` : `1:${+(1 / s).toFixed(3)}`);

/** Edges of a mesh: [{ a, b (vertex indices), t1, t2 (triangles), sharp }] and triangle normals. */
export function meshEdges(mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const normals = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const p = (k) => [P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]];
    const n = V.norm(V.cross(V.sub(p(1), p(0)), V.sub(p(2), p(0))));
    normals.set(n, t * 3);
  }
  const map = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3];
    const key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    const e = map.get(key);
    if (e) e.t2 = t; else map.set(key, { a: Math.min(a, b), b: Math.max(a, b), t1: t, t2: -1 });
  }
  const edges = [];
  const nrm = (t) => [normals[t * 3], normals[t * 3 + 1], normals[t * 3 + 2]];
  for (const e of map.values()) {
    if (e.t2 < 0) { e.sharp = true; edges.push(e); continue; }
    e.sharp = V.dot(nrm(e.t1), nrm(e.t2)) < SHARP;
    edges.push(e);
  }
  return { edges, normals };
}

/** One view: visible and hidden 2D segments (model units, view coordinates u right, v up) and its 2D extents. */
export function projectView(mesh, edgesInfo, view, { hidden = true, tangent = null, owner = null } = {}) {   // owner (MW.1272): triangle → body id; hidden lines are then also given body by body   // tangent (MW.161): 3D segments, returned apart when seen
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const { edges, normals } = edgesInfo;
  const pr = (i) => { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; return [V.dot(p, view.right), V.dot(p, view.up), V.dot(p, view.dir)]; };
  const nv = P.length / 3;
  const Q = new Float64Array(nv * 3);
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity, wMin = Infinity, wMax = -Infinity;
  for (let i = 0; i < nv; i++) {
    const q = pr(i); Q.set(q, i * 3);
    u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); wMin = Math.min(wMin, q[2]); wMax = Math.max(wMax, q[2]);
  }
  const size = Math.max(u1 - u0, v1 - v0, wMax - wMin, 1e-9);
  // grid of triangles facing the viewer (the back faces are behind them in a closed solid)
  const G = 96;
  const cellW = (u1 - u0) / G || 1, cellH = (v1 - v0) / G || 1;
  const grid = Array.from({ length: G * G }, () => []);
  const front = [];
  for (let t = 0; t < nt; t++) {
    const nd = normals[t * 3] * view.dir[0] + normals[t * 3 + 1] * view.dir[1] + normals[t * 3 + 2] * view.dir[2];
    if (nd <= 1e-9) continue;
    front.push(t);
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const tu0 = Math.min(Q[a * 3], Q[b * 3], Q[c * 3]), tu1 = Math.max(Q[a * 3], Q[b * 3], Q[c * 3]);
    const tv0 = Math.min(Q[a * 3 + 1], Q[b * 3 + 1], Q[c * 3 + 1]), tv1 = Math.max(Q[a * 3 + 1], Q[b * 3 + 1], Q[c * 3 + 1]);
    const gi0 = Math.max(0, Math.floor((tu0 - u0) / cellW)), gi1 = Math.min(G - 1, Math.floor((tu1 - u0) / cellW));
    const gj0 = Math.max(0, Math.floor((tv0 - v0) / cellH)), gj1 = Math.min(G - 1, Math.floor((tv1 - v0) / cellH));
    for (let i = gi0; i <= gi1; i++) for (let j = gj0; j <= gj1; j++) grid[j * G + i].push(t);
  }
  const eps = 1e-6 * size;
  let onRim = false;   // the last point lay on the rim of a facet in front of it
  const covered = (u, v, w) => {
    onRim = false;
    const i = Math.min(G - 1, Math.max(0, Math.floor((u - u0) / cellW))), j = Math.min(G - 1, Math.max(0, Math.floor((v - v0) / cellH)));
    for (const t of grid[j * G + i]) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const x1 = Q[a], y1 = Q[a + 1], x2 = Q[b], y2 = Q[b + 1], x3 = Q[c], y3 = Q[c + 1];
      const den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (Math.abs(den) < 1e-12 * size * size) continue;
      const l1 = ((y2 - y3) * (u - x3) + (x3 - x2) * (v - y3)) / den;
      const l2 = ((y3 - y1) * (u - x3) + (x1 - x3) * (v - y3)) / den;
      const l3 = 1 - l1 - l2;
      const m = 1e-7;
      if (l1 < -m || l2 < -m || l3 < -m) continue;
      const depth = l1 * Q[a + 2] + l2 * Q[b + 2] + l3 * Q[c + 2];
      if (!(depth > w + eps * 10)) continue;
      if (l1 < m || l2 < m || l3 < m) { onRim = true; continue; }
      return true;
    }
    return false;
  };
  // ORS4.14: an edge seen exactly along the line where two facets of a face meet (the diagonal of a square top, seen
  // isometrically) was on neither facet and so was drawn as visible. Such a point is hidden when the points just to
  // both sides of the line are hidden too.
  const occluded = (u, v, w, du, dv) => {
    if (covered(u, v, w)) return true;
    if (!onRim) return false;
    const k = 2e-5 * size / (Math.hypot(du, dv) || 1);
    return covered(u - dv * k, v + du * k, w) && covered(u + dv * k, v - du * k, w);
  };
  const visible = [], hid = [];
  const step = size / 150;
  /** One edge A→B (u, v, w) cut into the pieces seen and the pieces behind something. */
  const cutRuns = (A, B, seen, behind) => {
    const len2 = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (len2 < 1e-9 * size) return;   // seen end-on
    const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) / step));
    let runStart = 0, runVis = null;
    const at = (k) => [A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n];
    for (let k = 0; k <= n; k++) {
      let vis = null;
      if (k < n) {
        const tm = (k + 0.5) / n;
        vis = !occluded(A[0] + (B[0] - A[0]) * tm, A[1] + (B[1] - A[1]) * tm, A[2] + (B[2] - A[2]) * tm, B[0] - A[0], B[1] - A[1]);
      }
      if (k === n || (runVis !== null && vis !== runVis)) {
        const p = at(runStart), q = at(k);
        (runVis ? seen : behind).push([p[0], p[1], q[0], q[1]]);
        runStart = k;
      }
      runVis = vis;
    }
  };
  const nd = (t) => normals[t * 3] * view.dir[0] + normals[t * 3 + 1] * view.dir[1] + normals[t * 3 + 2] * view.dir[2];
  const hidBy = owner && hidden ? new Map() : null;
  for (const e of edges) {
    let draw = e.sharp;
    if (!draw && e.t2 >= 0) { const d1 = nd(e.t1), d2 = nd(e.t2); draw = (d1 > 1e-9) !== (d2 > 1e-9); }
    if (!draw) continue;
    const from = hid.length;
    cutRuns([Q[e.a * 3], Q[e.a * 3 + 1], Q[e.a * 3 + 2]], [Q[e.b * 3], Q[e.b * 3 + 1], Q[e.b * 3 + 2]], visible, hid);
    if (hidBy && hid.length > from) {
      const b = owner(e.t1) ?? '';
      let l = hidBy.get(b);
      if (!l) hidBy.set(b, l = []);
      for (let i = from; i < hid.length; i++) l.push(hid[i]);
    }
  }
  const vis = mergeSegments(visible, size);
  const out = { visible: vis, hidden: hidden ? mergeSegments(hid, size, vis) : [], box: { u0, v0, u1, v1 } };
  if (hidBy) out.hiddenBy = Object.fromEntries([...hidBy].map(([b, l]) => [b, mergeSegments(l, size, vis)]));
  if (tangent?.length) {   // MW.161: only what is seen; never where a visible line already runs
    const seen = [], behind = [];
    const to = (s, i) => { const p = [s[i], s[i + 1], s[i + 2]]; return [V.dot(p, view.right), V.dot(p, view.up), V.dot(p, view.dir)]; };
    const by = new Map();   // MW.1272: segments that know their body are also given body by body
    for (const s of tangent) {
      const from = seen.length;
      cutRuns(to(s, 0), to(s, 3), seen, behind);
      if (s.body !== undefined && seen.length > from) { let l = by.get(s.body); if (!l) by.set(s.body, l = []); for (let i = from; i < seen.length; i++) l.push(seen[i]); }
    }
    const tv = mergeSegments(seen, size, vis);
    if (tv.length) out.tangent = tv;
    if (tv.length && by.size) out.tangentBy = Object.fromEntries([...by].map(([b, l]) => [b, mergeSegments(l, size, vis)]));
  }
  return out;
}

/**
 * Join collinear segments that touch or overlap into one (so a dashed line keeps its rhythm and
 * an edge seen twice — front and back edges in line — is drawn once). `minus`: segments to cut out
 * (hidden lines are not drawn where a visible line covers them).
 */
export function mergeSegments(segs, size, minus = []) {
  const tol = 1e-6 * size;
  const lines = new Map();
  const lineOf = (s) => {
    let dx = s[2] - s[0], dy = s[3] - s[1];
    const l = Math.hypot(dx, dy);
    if (l < tol) return null;
    dx /= l; dy /= l;
    if (dx < -1e-12 || (Math.abs(dx) <= 1e-12 && dy < 0)) { dx = -dx; dy = -dy; }
    const off = dx * s[1] - dy * s[0];
    return { dx, dy, off, key: Math.round(Math.atan2(dy, dx) * 1e6) + ':' + Math.round(off / (tol * 10)) };
  };
  const group = (list, into) => {
    for (const s of list) {
      const L = lineOf(s);
      if (!L) continue;
      let g = into.get(L.key);
      if (!g) { g = { ...L, iv: [] }; into.set(L.key, g); }
      const t0 = s[0] * L.dx + s[1] * L.dy, t1 = s[2] * L.dx + s[3] * L.dy;
      g.iv.push([Math.min(t0, t1), Math.max(t0, t1)]);
    }
  };
  group(segs, lines);
  const cut = new Map();
  group(minus, cut);
  const union = (iv) => {
    iv.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const v of iv) { const last = out[out.length - 1]; if (last && v[0] <= last[1] + tol) last[1] = Math.max(last[1], v[1]); else out.push(v.slice()); }
    return out;
  };
  const result = [];
  for (const [key, g] of lines) {
    let iv = union(g.iv);
    const c = cut.get(key);
    if (c) {
      const cu = union(c.iv);
      const left = [];
      for (const [a, b] of iv) {
        let pieces = [[a, b]];
        for (const [x, y] of cu) pieces = pieces.flatMap(([p, q]) => (y <= p + tol || x >= q - tol ? [[p, q]] : [[p, Math.min(q, x)], [Math.max(p, y), q]]).filter(([u, v]) => v - u > tol));
        left.push(...pieces);
      }
      iv = left;
    }
    // a point on the line: foot from the origin
    const px = -g.dy * g.off, py = g.dx * g.off;
    for (const [a, b] of iv) result.push([px + g.dx * a, py + g.dy * a, px + g.dx * b, py + g.dy * b]);
  }
  return result;
}

const fmtLen = (v) => String(Number(v.toFixed(2)));

/** For a section of view k, the main view where its cutting plane is seen edge-on (third-angle layout). */
export const SECTION_TRACE = { front: 'top', top: 'front', right: 'front' };

/**
 * Views of a faceted mesh (the manifold kernel's solid): the same shape of data brep-draw.js makes.
 * With M (the manifold-3d module) and section ({ of, at? }), also the section view (meshSection).
 */
/**
 * 0.14 MW.248: the reference bodies' edges as each view that looks straight at the part sees them (every edge, none hidden), kept
 * apart as view.reference: a view draws them, as phantom lines, only when drawing.layout[view].reference says so. Sections and
 * details have none.
 */
export function addReferenceLines(data, mesh, drawing = null, faceBody = null) {   // drawing, faceBody (MW.1272): a saved view's hidden reference bodies stay out
  if (!mesh) return data;
  const info = meshEdges(mesh);
  for (const [k, view] of Object.entries(data.views)) {
    const basis = view.basis || VIEWS[k];
    if (!basis || view.cut) continue;
    const hide = viewHide(drawing, k), shown = hide.size ? meshWithout(mesh, hide, faceBody) : mesh;
    if (!shown.indices.length) continue;
    const seen = projectView(shown, hide.size ? meshEdges(shown) : info, basis, { hidden: true });
    view.reference = [...seen.visible, ...seen.hidden];
  }
  data.references = true;
  return data;
}

/** MW.1272: triangle → body id (assembly: part id), or null when the mesh does not say. */
export function bodyOwner(mesh, faceBody = null) {
  if (mesh.bodyOfTri) return (t) => mesh.bodyOfTri[t];
  const F = mesh.triFace;
  return F && faceBody?.length ? (t) => faceBody[F[t]] : null;
}

/**
 * MW.1272: `mesh` without the bodies in `hide` (a Set of body ids; assembly: copy ids). A mesh of pieces (an assembly, or a
 * part cut body by body) loses whole pieces; otherwise the triangles of those bodies go, with the corners only they used.
 */
export function meshWithout(mesh, hide, faceBody = null) {
  const P = mesh.positions, I = mesh.indices, F = mesh.triFace;
  let keepTri = null;
  if (mesh.tris) keepTri = (t) => !hide.has(mesh.tris[t]);
  else if (F && faceBody?.length) keepTri = (t) => !hide.has(faceBody[F[t]]);
  if (!keepTri) return mesh;
  const tris = [];
  for (let t = 0; t < I.length / 3; t++) if (keepTri(t)) tris.push(t);
  const at = new Int32Array(P.length / 3).fill(-1), pos = [], indices = new Uint32Array(tris.length * 3);
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const v = I[t * 3 + k];
      if (at[v] < 0) { at[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      indices[i * 3 + k] = at[v];
    }
  });
  const out = { positions: Float64Array.from(pos), indices };
  if (F) out.triFace = Int32Array.from(tris, (t) => F[t]);
  if (mesh.bodyOfTri) out.bodyOfTri = tris.map((t) => mesh.bodyOfTri[t]);
  if (mesh.tris) out.tris = tris.map((t) => mesh.tris[t]);
  if (mesh.pieces) out.pieces = mesh.pieces.filter((p) => !hide.has(p.inst ?? p.part));
  if (mesh.cut) out.cut = mesh.cut;
  if (mesh.triStyle) { out.triStyle = tris.map((t) => mesh.triStyle[t]); out.styles = mesh.styles; }   // MW.1580: a shaded view keeps the colors
  return out;
}

/** MW.1272: the views whose lines depend on bodies (a say for one, or a saved view's hidden ones; a detail's parent too). */
export function viewsByBody(drawing) {
  const out = new Set();
  for (const id of viewIds(drawing)) {
    if (!drawing.layout?.[id]?.perBody && !viewHide(drawing, id).size) continue;
    out.add(id);
    const up = parentOf(drawing, id);
    if (up && (id === 'detail' || addedView(drawing, id)?.type === 'detail')) out.add(up);
  }
  return [...out];
}

export { viewHide };   // MW.1272, MW.1580: drawing-model.js (the dimensions ask it too)

export function meshViews(mesh, { iso = true, M = null, section = null, drawing = null, faces = null, faceBody = null, noDetails = false } = {}) {   // faces (MW.193): for views taken on a face; faceBody (MW.1272): face → body id
  // MW.1580: each standard view, and sheet 1's section, is made of the mesh without what that view leaves out
  const made = new Map();
  const meshFor = (id) => {
    const hide = drawing ? viewHide(drawing, id) : new Set(), key = [...hide].sort().join('\n');
    let got = made.get(key);
    if (!got) {
      const m = hide.size ? meshWithout(mesh, hide, faceBody) : mesh;
      const info = meshEdges(m), owner = asksPerBody(drawing) ? bodyOwner(m, faceBody) : null;
      made.set(key, got = { mesh: m, info, owner, tangent: tangentSegments(m, info, owner), empty: !m.indices.length });
    }
    return got;
  };
  const views = {};
  for (const k of ['front', 'top', 'right', 'iso']) {
    if (k === 'iso' && !iso) continue;
    const q = meshFor(k);
    views[k] = q.empty ? { visible: [], hidden: [], box: { u0: 0, v0: 0, u1: 1, v1: 1 } } : projectView(q.mesh, q.info, VIEWS[k], k === 'iso' ? { hidden: false, tangent: q.tangent } : { tangent: q.tangent, owner: q.owner });
  }
  if (M && section && VIEWS[section.of]) { const q = meshFor('section'); const s = q.empty ? null : meshSection(M, q.mesh, views, section, q.tangent); if (s) views.section = s; }
  const data = { views, exact: false, ...(meshFor('front').tangent.length ? { tangents: true } : {}) };
  if (mesh.partOf) data.partOf = mesh.partOf;   // MW.1479: an assembly: whose part each copy is
  if (drawing) meshAddedViews(M, mesh, data, withFaces(drawing, faces), faceBody);
  if (drawing && !noDetails) addDetailViews(mesh, data, { M, section, drawing, faces, faceBody });
  return data;
}

/**
 * MW.1580: a detail shows its parent's lines. One that leaves out other bodies than its parent gets the parent view made with
 * its own list, kept as data.detailViews[id].
 */
function addDetailViews(mesh, data, opts) {
  const d = opts.drawing, same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  for (const id of ['detail', ...(d.views || []).filter((v) => v.type === 'detail').map((v) => v.id)]) {
    const of = parentOf(d, id);
    if (!of || same(viewHide(d, id), viewHide(d, of))) continue;
    const probe = { ...d, layout: { ...(d.layout || {}), [of]: { ...(d.layout?.[of] || {}), hideBodies: [...ownHidden(d, id)] } } };
    const view = meshViews(mesh, { ...opts, drawing: probe, noDetails: true }).views[of];
    if (view) (data.detailViews ||= {})[id] = view;
  }
}

const meshBox = (mesh) => {
  const P = mesh.positions, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  return { min, max };
};

const boxOfSegs = (segs) => {
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const s of segs) { u0 = Math.min(u0, s[0], s[2]); u1 = Math.max(u1, s[0], s[2]); v0 = Math.min(v0, s[1], s[3]); v1 = Math.max(v1, s[1], s[3]); }
  return u0 === Infinity ? { u0: 0, v0: 0, u1: 1, v1: 1 } : { u0, v0, u1, v1 };
};

const manifoldOf = (M, mesh) => {
  // ORS4.14: an assembly's mesh is its parts side by side (mesh.pieces): each is made a solid on its own, then put together
  // without a Boolean, so parts that touch or overlap do not spoil a cut
  if (mesh.pieces) {
    const made = mesh.pieces.map((p) => manifoldOf(M, p));
    try { return M.Manifold.compose(made); } finally { for (const m of made) m.delete(); }
  }
  const gl = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(mesh.positions), triVerts: Uint32Array.from(mesh.indices) });
  gl.merge();
  return new M.Manifold(gl);
};
const meshOfManifold = (m) => {
  const g = m.getMesh();
  const np = g.numProp, nv = g.vertProperties.length / np;
  const pos = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = g.vertProperties[i * np + k];
  return { positions: pos, indices: Uint32Array.from(g.triVerts) };
};

/**
 * The outline of the facets lying in the plane dir·p = at and facing the viewer: the edges only one of them uses, each
 * running as its facet runs it (counter-clockwise round the cut seen from the viewer, holes clockwise). View segments.
 */
function cutOutline(cutMesh, view, at, tol) {
  const pos = cutMesh.positions, I = cutMesh.indices, nt = I.length / 3;
  const use = new Map(), runs = new Map();   // undirected key → count, and the edge as its facet runs it
  const pt = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  for (let t = 0; t < nt; t++) {
    const a = pt(I[t * 3]), b = pt(I[t * 3 + 1]), c = pt(I[t * 3 + 2]);
    if ([a, b, c].some((q) => Math.abs(V.dot(q, view.dir) - at) > tol)) continue;
    const n = V.cross(V.sub(b, a), V.sub(c, a));
    if (V.dot(n, view.dir) <= 0) continue;
    for (const [p, q] of [[I[t * 3], I[t * 3 + 1]], [I[t * 3 + 1], I[t * 3 + 2]], [I[t * 3 + 2], I[t * 3]]]) {
      const key = p < q ? p + ',' + q : q + ',' + p;
      use.set(key, (use.get(key) || 0) + 1);
      runs.set(key, [p, q]);
    }
  }
  const cut = [];
  for (const [key, n] of use) {
    if (n !== 1) continue;
    const [p, q] = runs.get(key);
    const a = pt(p), b = pt(q);
    cut.push([V.dot(a, view.right), V.dot(a, view.up), V.dot(b, view.right), V.dot(b, view.up)]);
  }
  return cut;
}

/** A piece of a section where it is drawn: turned flat (aligned) or moved onto the cut plane (stepped, MW.193). */
function placeSolid(m, { turn, shift }, keep) {
  if (m.isEmpty()) return m;
  if (turn) return keep(m.warp((p) => { const r = turnPoint([p[0], p[1], p[2]], turn); p[0] = r[0]; p[1] = r[1]; p[2] = r[2]; }));
  return shift ? keep(m.translate(shift)) : m;
}
function placeLine(s, { turn, shift }) {
  if (turn) return tagBody([...turnPoint([s[0], s[1], s[2]], turn), ...turnPoint([s[3], s[4], s[5]], turn)], s.body);
  return shift ? tagBody([...V.add([s[0], s[1], s[2]], shift), ...V.add([s[3], s[4], s[5]], shift)], s.body) : s;
}
const joinedCut = (cut, rc, tol) => (rc.stepped ? joinAtSteps(cut, rc.stepped, tol) : cut);   // MW.193
/** MW.193: no line is drawn where two pieces of a stepped section meet (the cut faces' own outline is kept apart). */
const noStepLines = (v, rc, tol) => (rc.stepped ? { ...v, visible: dropStepLines(v.visible, rc.stepped, tol), ...(v.tangent ? { tangent: dropStepLines(v.tangent, rc.stepped, tol) } : {}), ...(v.tangentBy ? { tangentBy: mapBy(v.tangentBy, (l) => dropStepLines(l, rc.stepped, tol)) } : {}) } : v);
const mapBy = (by, fn) => Object.fromEntries(Object.entries(by).map(([k, l]) => [k, fn(l)]));
const tanOf = (v) => ({ ...(v.tangent ? { tangent: v.tangent } : {}), ...(v.tangentBy ? { tangentBy: v.tangentBy } : {}) });

/**
 * 0.14 MW.178: a section made part by part (an assembly whose drawing says so: mesh.cut(viewId) → the part ids left uncut).
 * `ops` is what the cut does to one solid: [{ cut(solid, keep) → manifold, turn?, planes: [{ n, d }] }]. A part left uncut is
 * shown whole as long as the cut leaves any of it; the other parts' cut faces stop at it. `plane` = where the cut faces lie.
 * → { mesh (what is left, part beside part), tangent, cuts: [{ part, segs }] } or null when nothing is left.
 */
function cutByParts(M, mesh, uncut, ops, view, plane, tol) {
  const live = [];
  const keep = (m) => { live.push(m); return m; };
  const placed = (m, op) => placeSolid(m, op, keep);
  try {
    const meshes = [], tangent = [], whole = [], toCut = [];
    for (const piece of mesh.pieces) {
      const solid = keep(manifoldOf(M, piece));
      const made = ops.map((op) => ({ op, m: op.cut(solid, keep) })).filter((q) => !q.m.isEmpty());
      if (!made.length) continue;
      const lines = tangentSegments(piece, meshEdges(piece), () => piece.part);
      if (uncut.has(piece.part)) {
        const op = made[0].op, m = placed(solid, op);
        whole.push(m);
        meshes.push(meshOfManifold(m));
        for (const s of lines) tangent.push(placeLine(s, op));
        continue;
      }
      let rest = null;
      for (const { op, m } of made) {
        const q = placed(m, op);
        rest = rest ? keep(rest.add(q)) : q;
        let kept = lines;
        for (const h of op.planes) kept = clipSegments(kept, h);
        for (const s of kept) tangent.push(placeLine(s, op));
      }
      meshes.push(meshOfManifold(rest));
      toCut.push({ part: piece.part, rest });
    }
    if (!meshes.length) return null;
    const cuts = [];
    for (const { part, rest } of toCut) {
      let face = rest;
      for (const u of whole) face = keep(face.subtract(u));
      const segs = cutOutline(meshOfManifold(face), view, plane, tol);
      if (segs.length) cuts.push({ part, segs });
    }
    let nv = 0, ni = 0;
    for (const m of meshes) { nv += m.positions.length; ni += m.indices.length; }
    const positions = new Float64Array(nv), indices = new Uint32Array(ni);
    let pv = 0, pi = 0;
    for (const m of meshes) {
      for (const k of m.indices) indices[pi++] = pv / 3 + k;
      positions.set(m.positions, pv);
      pv += m.positions.length;
    }
    return { mesh: { positions, indices }, tangent, cuts };
  } finally {
    for (const m of live) { try { m.delete(); } catch { /* gone */ } }
  }
}
const trimOp = (planes, turn, shift) => ({ planes, turn, shift, cut: (solid, keep) => planes.reduce((m, h) => keep(m.trimByPlane(V.mul(h.n, -1), -h.d)), solid) });

/**
 * ORS4.12: the added views of a drawing (drawing.views) and its broken-out sections from the mesh, into data.views[id] and
 * data.breakouts[id]; what could not be made is named in data.missing. Each follows its recipe (drawing-views.js), the same
 * one the exact kernel follows. Standard and auxiliary views need no solid operation; cuts need the manifold module M.
 */
export function meshAddedViews(M, mesh, data, drawing, faceBody = null) {
  const bbox = meshBox(mesh);
  const size = Math.max(1e-6, V.len(V.sub(bbox.max, bbox.min)));
  const all = mesh;
  // MW.1272: a view that uses a saved view whole is made of the mesh without what that view hides
  const meshes = new Map();
  const meshFor = (id) => {
    const hide = viewHide(drawing, id), key = [...hide].sort().join('\n');
    let got = meshes.get(key);
    if (!got) {
      const m = hide.size ? meshWithout(all, hide, faceBody) : all;
      const info = meshEdges(m), owner = asksPerBody(drawing) ? bodyOwner(m, faceBody) : null;
      meshes.set(key, got = { mesh: m, info, owner, tangent: tangentSegments(m, info, owner), empty: !m.indices.length });
    }
    return got;
  };
  data.breakouts = {};
  data.missing = [];
  data.refused = {};   // MW.803: revolved sections that cannot be placed truthfully, and why
  for (const q of geometryViews(drawing)) {
    const rc = recipeOf(drawing, q, bbox);
    if (!rc) { data.missing.push(q.id); continue; }
    const onLegs = q.cross === 'revolved' && !!rc.cross?.ats;   // MW.803
    const { mesh, info, owner, tangent, empty } = meshFor(q.id);
    if (empty) {   // MW.1272: everything is hidden in the saved view this one uses
      if (!rc.pieces) data.views[q.id] = { visible: [], hidden: [], box: { u0: 0, v0: 0, u1: 1, v1: 1 }, basis: rc.basis }; else data.missing.push(q.id);
      continue;
    }
    if (!rc.pieces) {
      const v = projectView(mesh, info, rc.basis, { hidden: rc.hidden, tangent, owner });
      data.views[q.id] = { ...v, basis: rc.basis };
      continue;
    }
    if (!M) { data.missing.push(q.id); continue; }
    if (mesh.cut) {   // MW.178: part by part
      try {
        if (onLegs) {   // MW.803: each leg by itself
          const legs = rc.pieces.map((p, k) => (cutByParts(M, mesh, mesh.cut(q.id), [trimOp(p.keep, p.turn, p.shift)], rc.basis, rc.cutAt, 1e-5 * size)?.cuts || [])
            .map((c) => ({ ...c, segs: crossSegs(c.segs, legSpan(rc.cross, k)) })).filter((c) => c.segs.length));
          onViewSection(data, drawing, q, rc, legs, size);
          continue;
        }
        const r = cutByParts(M, mesh, mesh.cut(q.id), rc.pieces.map((p) => trimOp(p.keep, p.turn, p.shift)), rc.basis, rc.cutAt, 1e-5 * size);
        if (!r) { data.missing.push(q.id); continue; }
        const v = noStepLines(projectView(r.mesh, meshEdges(r.mesh), rc.basis, { hidden: false, tangent: r.tangent }), rc, 1e-5 * size);
        let cuts = r.cuts.map((c) => ({ ...c, segs: joinedCut(c.segs, rc, 1e-5 * size) }));
        if (rc.cross) {   // MW.752: the cut shape alone, part by part
          cuts = cuts.map((c) => ({ ...c, segs: crossSegs(c.segs, rc.cross) })).filter((c) => c.segs.length);
          if (!cuts.length) { data.missing.push(q.id); continue; }
          data.views[q.id] = { ...crossView(rc, cuts.flatMap((c) => c.segs)), cuts };
          continue;
        }
        const cut = cuts.flatMap((c) => c.segs);
        data.views[q.id] = { visible: v.visible, ...tanOf(v), hidden: [], cut, cuts, box: boxOfSegs(v.visible.concat(cut)), basis: rc.basis, trace: rc.trace || lookTrace(q.look, rc, bbox, data.views), at: rc.cutAt };
      } catch { data.missing.push(q.id); }
      continue;
    }
    const live = [];
    const keep = (m) => { live.push(m); return m; };
    try {
      const whole = keep(manifoldOf(M, mesh));
      if (onLegs) {   // MW.803: each leg by itself
        const legs = rc.pieces.map((piece, k) => {
          let m = whole;
          for (const h of piece.keep) m = keep(m.trimByPlane(V.mul(h.n, -1), -h.d));
          m = placeSolid(m, piece, keep);
          return [{ segs: m.isEmpty() ? [] : crossSegs(cutOutline(meshOfManifold(m), rc.basis, rc.cutAt, 1e-5 * size), legSpan(rc.cross, k)) }];
        });
        onViewSection(data, drawing, q, rc, legs, size);
        continue;
      }
      let rest = null;
      const lines = [];   // MW.161: the tangent edges of what each piece keeps, turned with it
      for (const piece of rc.pieces) {
        let kept = tangent;
        for (const h of piece.keep) kept = clipSegments(kept, h);
        for (const s of kept) lines.push(placeLine(s, piece));
        let m = whole;
        for (const h of piece.keep) m = keep(m.trimByPlane(V.mul(h.n, -1), -h.d));
        m = placeSolid(m, piece, keep);
        rest = rest ? keep(rest.add(m)) : m;
      }
      if (rest.isEmpty()) { data.missing.push(q.id); continue; }
      const cutMesh = meshOfManifold(rest);
      if (rc.cross) {   // MW.752: the cut shape alone, nothing behind it
        const shape = crossSegs(joinedCut(cutOutline(cutMesh, rc.basis, rc.cutAt, 1e-5 * size), rc, 1e-5 * size), rc.cross);   // MW.803: no line at a step
        if (shape.length) data.views[q.id] = crossView(rc, shape); else data.missing.push(q.id);
        continue;
      }
      const v = noStepLines(projectView(cutMesh, meshEdges(cutMesh), rc.basis, { hidden: false, tangent: lines }), rc, 1e-5 * size);
      const cut = joinedCut(cutOutline(cutMesh, rc.basis, rc.cutAt, 1e-5 * size), rc, 1e-5 * size);
      data.views[q.id] = { visible: v.visible, ...tanOf(v), hidden: [], cut, box: boxOfSegs(v.visible.concat(cut)), basis: rc.basis, trace: rc.trace || lookTrace(q.look, rc, bbox, data.views), at: rc.cutAt };
    } catch { data.missing.push(q.id); } finally {
      for (const m of live) { try { m.delete(); } catch { /* gone */ } }
    }
  }
  for (const b of drawing.breakouts || []) {
    const rc = breakoutRecipe(drawing, b, bbox);
    const { mesh, tangent, empty } = meshFor(b.of);
    if (!rc || !M || empty || rc.depth >= rc.top) { data.missing.push(b.id); continue; }
    const live = [];
    const keep = (m) => { live.push(m); return m; };
    try {
      const whole = keep(manifoldOf(M, mesh));
      const { right, up, dir } = rc.basis;
      // the round window is a cylinder about its middle; a rectangle or outline (MW.193) a prism on its own view coordinates
      const o = rc.poly ? V.mul(dir, rc.depth) : V.add(V.add(V.mul(right, rc.at[0]), V.mul(up, rc.at[1])), V.mul(dir, rc.depth));
      const bar = keep(rc.poly ? M.Manifold.extrude([rc.poly], rc.top - rc.depth) : M.Manifold.cylinder(rc.top - rc.depth, rc.r, rc.r, BREAKOUT_SIDES));
      const prism = keep(bar.warp((p) => { const x = p[0], y = p[1], z = p[2]; for (let k = 0; k < 3; k++) p[k] = o[k] + right[k] * x + up[k] * y + dir[k] * z; }));
      const sec = rc.section;   // MW.615: a window on a section view is cut out of what the section shows, to `deep` below its plane
      const shown = sec ? rc.deep : rc.depth;
      if (mesh.cut) {   // MW.178: part by part; a part left uncut stays whole in the pocket
        // an aligned or stepped section moves its pieces: its window with an assembly cut part by part is not made here
        if (sec && sec.pieces.some((q) => q.turn || q.shift) || (sec && sec.pieces.length !== 1)) { data.missing.push(b.id); continue; }
        const planes = sec ? sec.pieces[0].keep : [];
        const op = { planes, cut: (solid, hold) => hold(planes.reduce((m, h) => hold(m.trimByPlane(V.mul(h.n, -1), -h.d)), solid).subtract(prism)) };
        const r = cutByParts(M, mesh, mesh.cut(b.of), [op], rc.basis, rc.depth, 1e-5 * size);
        if (!r) { data.missing.push(b.id); continue; }
        const v = projectView(r.mesh, meshEdges(r.mesh), rc.basis, { hidden: false });
        data.breakouts[b.id] = { of: b.of, depth: shown, visible: inWindow(v.visible, b), cut: r.cuts.flatMap((c) => c.segs), cuts: r.cuts };
        continue;
      }
      let base = whole;
      if (sec) {   // the section first (its pieces turned or moved as the section draws them), then the pocket
        base = null;
        for (const piece of sec.pieces) {
          let m = whole;
          for (const h of piece.keep) m = keep(m.trimByPlane(V.mul(h.n, -1), -h.d));
          m = placeSolid(m, piece, keep);
          base = base ? keep(base.add(m)) : m;
        }
      }
      const rest = keep(base.subtract(prism));
      if (rest.isEmpty()) { data.missing.push(b.id); continue; }
      const cutMesh = meshOfManifold(rest);
      // MW.1136: the part's tangent edges that the cut leaves (the pocket takes the ones inside it away), seen against what is left
      const keepTan = !sec && tangent.length && (tangentMode(drawing, b.of) !== 'off' || asksPerBody(drawing)) ? outsidePocket(tangent, rc) : null;
      const v = projectView(cutMesh, meshEdges(cutMesh), rc.basis, { hidden: false, tangent: keepTan });
      data.breakouts[b.id] = { of: b.of, depth: shown, visible: inWindow(v.visible, b), cut: cutOutline(cutMesh, rc.basis, rc.depth, 1e-5 * size), ...(v.tangent ? { tangent: inWindow(v.tangent, b) } : {}), ...(v.tangentBy ? { tangentBy: mapBy(v.tangentBy, (l) => inWindow(l, b)) } : {}) };
    } catch { data.missing.push(b.id); } finally {
      for (const m of live) { try { m.delete(); } catch { /* gone */ } }
    }
  }
  return data;
}
/** MW.752: the view of a removed or revolved section, from the outlines on its cutting plane. */
export const crossView = (rc, cut) => ({ visible: [], hidden: [], cut, box: boxOfSegs(cut), basis: rc.basis, trace: rc.trace, at: rc.cutAt });

/**
 * MW.803: a revolved section of a stepped or aligned line, from the cut outlines of each leg (legs[k] = [{ segs, part? }]),
 * into data.views[id] in its parent's coordinates, or data.refused[id] and data.missing when it cannot be placed.
 */
export function onViewSection(data, drawing, q, rc, legs, size) {
  const flat = legs.map((cuts) => cuts.flatMap((c) => c.segs));
  if (!flat.some((s) => s.length)) { data.missing.push(q.id); return; }
  const r = revolveLegs(q.line, q.flip, rc.cross, flat, 1e-5 * size);
  if (r.problem) { data.refused[q.id] = r.problem; data.missing.push(q.id); return; }
  const cuts = legs.flatMap((list, k) => list.map((c) => ({ ...c, segs: r.move(k, c.segs) })));
  data.views[q.id] = { ...crossView(rc, cuts.flatMap((c) => c.segs)), basis: basisOf(drawing, q.of), onView: r.parts, ...(cuts[0]?.part !== undefined ? { cuts } : {}) };
}
export const BREAKOUT_SIDES = 96;
export const BREAKOUT_INSIDE = 0.998;   // inside the pocket's own rim (its 96 flats come within 0.99946 of r)
/** The lines of a view inside, and outside, a broken-out section's window (round, or MW.193's rectangle or outline). */
export function inWindow(segs, b) { const p = outlinePoly(b); return p ? clipToPoly(segs, p, true) : clipToCircle(segs, b.at, b.r * BREAKOUT_INSIDE); }
/** MW.661: the lines of a parent view inside a detail's region (its circle, rectangle or outline). */
export function inDetail(segs, dd) { const p = outlinePoly(dd); return p ? clipToPoly(segs, p, true) : clipToCircle(segs, dd.at, dd.r); }
/** MW.661: the box of a detail view in its parent's coordinates: round the region, or round the circle when that is its border. */
export function detailBox(dd) {
  const p = dd.border === 'circle' ? null : outlinePoly(dd);
  if (!p) return { u0: dd.at[0] - dd.r, v0: dd.at[1] - dd.r, u1: dd.at[0] + dd.r, v1: dd.at[1] + dd.r };
  const us = p.map((q) => q[0]), vs = p.map((q) => q[1]);
  return { u0: Math.min(...us), v0: Math.min(...vs), u1: Math.max(...us), v1: Math.max(...vs) };
}
/** MW.1136: 3D segments with the pieces inside a broken-out pocket (rc: its basis, depth, top and round or outlined window) left out. */
function outsidePocket(segs, rc) {
  const { right, up, dir } = rc.basis, N = 48, out = [];
  const inside = (p) => {
    const w = V.dot(p, dir);
    if (w < rc.depth - 1e-9 || w > rc.top + 1e-9) return false;
    const u = V.dot(p, right), v = V.dot(p, up);
    if (!rc.poly) return Math.hypot(u - rc.at[0], v - rc.at[1]) <= rc.r;
    let on = false;
    for (let i = 0, j = rc.poly.length - 1; i < rc.poly.length; j = i++) {
      const [xi, yi] = rc.poly[i], [xj, yj] = rc.poly[j];
      if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) on = !on;
    }
    return on;
  };
  for (const g of segs) {
    let from = null;
    for (let i = 0; i < N; i++) {
      const m = [0, 1, 2].map((k) => g[k] + (g[k + 3] - g[k]) * (i + 0.5) / N);
      if (inside(m)) { if (from !== null) { out.push(tagBody(piece(g, from, i, N), g.body)); from = null; } } else if (from === null) from = i;
    }
    if (from !== null) out.push(tagBody(piece(g, from, N, N), g.body));
  }
  return out;
}
const piece = (g, i0, i1, N) => [0, 1, 2].map((k) => g[k] + (g[k + 3] - g[k]) * i0 / N).concat([0, 1, 2].map((k) => g[k] + (g[k + 3] - g[k]) * i1 / N));
export function outWindow(segs, b) { const p = outlinePoly(b); return p ? clipToPoly(segs, p, false) : clipOutsideCircle(segs, b.at, b.r); }

/** For a section made by looking along a base view (a copy of Section A-A): where its plane shows edge-on in the neighbour. */
export function lookTrace(look, rc, bbox, views) {
  if (!look) return null;
  const view = VIEWS[look], traceView = SECTION_TRACE[look], tv = VIEWS[traceView];
  const centre = V.mul(V.add(bbox.min, bbox.max), 0.5);
  const o = V.add(V.sub(centre, V.mul(view.dir, V.dot(centre, view.dir))), V.mul(view.dir, rc.cutAt));
  const along = V.norm(V.cross(view.dir, tv.dir));
  return { view: traceView, p: [V.dot(o, tv.right), V.dot(o, tv.up)], d: [V.dot(along, tv.right), V.dot(along, tv.up)],
    sight: [V.dot(V.mul(view.dir, -1), tv.right), V.dot(V.mul(view.dir, -1), tv.up)], box: views[traceView].box };
}

/**
 * A section view of a faceted mesh (0.4 K.3, the mesh kernel's own): the solid cut by the plane square to view `sec.of` at
 * `sec.at` along its direction (default: through the middle of the part), the viewer's side taken away (manifold
 * trimByPlane), the rest projected like the other views (visible lines only, as brep-draw.js does); `cut` = the outline of
 * the facets lying in the cutting plane (drawing.js hatches inside it); `trace` = where the plane shows edge-on in the
 * neighbouring view (SECTION_TRACE). The same shape as brep-draw.js's views.section; null when nothing is left behind the plane.
 */
export function meshSection(M, mesh, views, sec, tangent = []) {
  const view = VIEWS[sec.of];
  const P = mesh.positions;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  const centre = V.mul(V.add(min, max), 0.5);
  const size = Math.max(1e-6, V.len(V.sub(max, min)));
  const at = Number.isFinite(sec.at) ? sec.at : V.dot(centre, view.dir);
  const o = V.add(V.sub(centre, V.mul(view.dir, V.dot(centre, view.dir))), V.mul(view.dir, at));
  const finish = (v, cut, cuts) => {
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
    for (const s of v.visible.concat(cut)) { u0 = Math.min(u0, s[0], s[2]); u1 = Math.max(u1, s[0], s[2]); v0 = Math.min(v0, s[1], s[3]); v1 = Math.max(v1, s[1], s[3]); }
    // the cutting plane's trace in the view that sees it edge-on (the same arithmetic as brep-draw.js)
    const traceView = SECTION_TRACE[sec.of], tv = VIEWS[traceView];
    const along = V.norm(V.cross(view.dir, tv.dir));
    const trace = { view: traceView, p: [V.dot(o, tv.right), V.dot(o, tv.up)], d: [V.dot(along, tv.right), V.dot(along, tv.up)],
      sight: [V.dot(V.mul(view.dir, -1), tv.right), V.dot(V.mul(view.dir, -1), tv.up)], box: views[traceView].box };
    return { visible: v.visible, ...tanOf(v), hidden: [], cut, ...(cuts ? { cuts } : {}), box: u0 === Infinity ? { u0: 0, v0: 0, u1: 1, v1: 1 } : { u0, v0, u1, v1 }, of: sec.of, at, trace };
  };
  if (mesh.cut) {   // MW.178: an assembly drawing that says how each part is cut
    const r = cutByParts(M, mesh, mesh.cut('section'), [trimOp([{ n: view.dir, d: at }])], view, at, 1e-6 * size);
    if (!r) return null;
    const v = projectView(r.mesh, meshEdges(r.mesh), view, { hidden: false, tangent: r.tangent });
    return finish(v, r.cuts.flatMap((c) => c.segs), r.cuts);
  }
  const live = [];
  try {
    const gl = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(P), triVerts: Uint32Array.from(mesh.indices) });
    gl.merge();
    const whole = new M.Manifold(gl); live.push(whole);
    // trimByPlane keeps what lies on the normal's side: keep n·p ≥ −at with n = −dir, i.e. dir·p ≤ at (away from the viewer)
    const rest = whole.trimByPlane(V.mul(view.dir, -1), -at); live.push(rest);
    if (rest.isEmpty()) return null;
    const g = rest.getMesh();
    const np = g.numProp, nv = g.vertProperties.length / np;
    const pos = new Float64Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = g.vertProperties[i * np + k];
    const cutMesh = { positions: pos, indices: Uint32Array.from(g.triVerts) };
    const v = projectView(cutMesh, meshEdges(cutMesh), view, { hidden: false, tangent: clipSegments(tangent, { n: view.dir, d: at }) });
    const tol = 1e-6 * size;
    const cut = cutOutline(cutMesh, view, at, tol);
    return finish(v, cut);
  } finally {
    for (const m of live) { try { m.delete(); } catch { /* gone */ } }
  }
}

/** The sheet from a faceted mesh (kept for the manifold fallback and older callers). */
export function makeDrawing(mesh, opts = {}) {
  return composeSheet(meshViews(mesh, { iso: opts.iso !== false }), opts);
}

/** Even-odd hatch lines (45°, `gap` apart) inside the area bounded by `segs` (any order). */
export function hatch(segs, gap, angle = 45) {
  const a = angle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
  const nx = -dy, ny = dx;   // lines are {p : p·n = c}
  let c0 = Infinity, c1 = -Infinity;
  for (const s of segs) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) { const c = x * nx + y * ny; c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
  const out = [];
  if (!(c1 > c0)) return out;
  for (let c = Math.ceil(c0 / gap) * gap; c < c1; c += gap) {
    const ts = [];
    for (const s of segs) {
      const p = s[0] * nx + s[1] * ny - c, q = s[2] * nx + s[3] * ny - c;
      if ((p > 0) === (q > 0) || p === q) continue;
      const k = p / (p - q);
      const x = s[0] + (s[2] - s[0]) * k, y = s[1] + (s[3] - s[1]) * k;
      ts.push(x * dx + y * dy);
    }
    ts.sort((u, v) => u - v);
    for (let i = 0; i + 1 < ts.length; i += 2) {
      const t0 = ts[i], t1 = ts[i + 1];
      if (t1 - t0 < 1e-9) continue;
      out.push([nx * c + dx * t0, ny * c + dy * t0, nx * c + dx * t1, ny * c + dy * t1]);
    }
  }
  return out;
}

/** Clip 2D segments to a circle (centre c, radius r). */
export function clipToCircle(segs, c, r) {
  const out = [];
  for (const s of segs) {
    const ax = s[0] - c[0], ay = s[1] - c[1], bx = s[2] - c[0], by = s[3] - c[1];
    const dx = bx - ax, dy = by - ay;
    const A = dx * dx + dy * dy, B = 2 * (ax * dx + ay * dy), C = ax * ax + ay * ay - r * r;
    if (A < 1e-24) continue;
    const disc = B * B - 4 * A * C;
    if (disc <= 0) continue;
    const sq = Math.sqrt(disc);
    const t0 = Math.max(0, (-B - sq) / (2 * A)), t1 = Math.min(1, (-B + sq) / (2 * A));
    if (t1 - t0 <= 1e-12) continue;
    out.push([s[0] + (s[2] - s[0]) * t0, s[1] + (s[3] - s[1]) * t0, s[0] + (s[2] - s[0]) * t1, s[1] + (s[3] - s[1]) * t1]);
  }
  return out;
}

const circleSegs = (cx, cy, r, n = 72) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a), cx + r * Math.cos(b), cy + r * Math.sin(b)];
});

/**
 * The sheet: { w, h, strokes: [{ width, dash, segs }], fills: [{ pts }], texts: [{ x, y, size, text, anchor }],
 * scale, place: { view: { x, y, s, box } } (to map sheet ↔ view), notes: [{ id, box }], omitted: [] }
 * in millimetres from the sheet's lower-left corner.
 *   data: { views: { front, top, right, iso?, section? }, exact }   (meshViews() or brep-draw.js drawingViews())
 *   drawing: the part's drawing settings { section?, detail?, notes? }   notes are drawn by `annotate`
 *   annotate(note, anchor) → { strokes, fills, texts, box } (gdt.js annotationGeometry), optional
 */
/**
 * The faces the hole features made, one group per axis line of each feature (pattern and mirror copies too): a counterbore's two
 * cylinders are one hole, the smallest radius the drill (a tapped hole's is its tap drill, also where a modeled thread cut the wall away).
 * perCopy also keeps apart two copies of one hole that share an axis line. → [{ fid, d, o, r, pt, suffix, faces: [index] }] or null
 * (no face records). Read by the drawing's hole table and by Inspect holes (hole-inspect.js).
 */
export function holeGroups(part, regen, { perCopy = false } = {}) {
  if (!(regen?.exact || regen?.named) || !Array.isArray(regen.faces)) return null;   // either kernel's named faces (0.4 K.2b)
  const holeF = new Map(part.features.filter((f) => f.type === 'hole').map((f) => [f.id, f]));
  const groups = new Map();
  regen.faces.forEach((fr, index) => {
    if (!fr || (fr.type !== 'cylinder' && fr.type !== 'thread' && fr.type !== 'cone') || !fr.axis || !fr.name) return;
    const fid = nameFeatures(fr.name).find((id) => holeF.has(id));
    if (!fid) return;
    // 0.17 MW.1173: the cone wall of a tapered tapped hole is that hole (other cones, countersinks among them, are not counted)
    if (fr.type === 'cone' && !(holeF.get(fid).kind === 'tapped' && holeF.get(fid).taper && /\.wall:/.test(fr.name))) return;
    let d = V.norm(fr.axis.d);
    if (d[0] < -1e-9 || (Math.abs(d[0]) <= 1e-9 && (d[1] < -1e-9 || (Math.abs(d[1]) <= 1e-9 && d[2] < 0)))) d = V.mul(d, -1);
    const o = V.sub(fr.axis.o, V.mul(d, V.dot(fr.axis.o, d)));
    const suffix = (fr.name.match(/@[^@~]+/g) || []).join('');
    const key = fid + '|' + [...d, ...o].map((v) => Math.round(v * 1e4)).join(',') + (perCopy ? '|' + suffix : '');
    const g = groups.get(key);
    const pt = /\.(?:wall|cbore|fcbore|csink|fcsink|thread):([A-Za-z0-9_-]+)/.exec(fr.name)?.[1];   // the sketch point the hole is at
    const f = holeF.get(fid), tap = f.kind === 'tapped' ? holeThread(f.size) : null, r = tap ? tap[2] / 2 : fr.r;
    if (g) { g.r = Math.min(g.r, r); g.pt ??= pt; g.faces.push(index); } else groups.set(key, { fid, d, o, r, pt, suffix, faces: [index] });
  });
  return [...groups.values()];
}

/**
 * The part's holes for the hole table (0.4 P23): the exact kernel's cylindrical faces made by hole features (pattern copies
 * too), one per axis line (a counterbore's two cylinders are one hole), the smallest radius the drill; the callout in words
 * (THRU / DEEP, counterbore, countersink; a tapped hole's thread callout). → [{ o, d, dia, depth, callout, feature }] or null
 * (the mesh kernel has no face records).
 */
export function partHoles(part, regen) {
  const groups = holeGroups(part, regen);
  if (!groups) return null;
  const holeF = new Map(part.features.filter((f) => f.type === 'hole').map((f) => [f.id, f]));
  const f2 = (v) => String(+v.toFixed(2));
  return groups.map(({ fid, d, o, r, pt }) => {
    const f = holeF.get(fid), gap = f.followHole === true && f.kind !== 'tapped' && f.holeGap > 0 ? f.holeGap : 0, dia = 2 * r - 2 * gap, th = regen.threads?.get?.(fid);
    const farCut = !!regen.results?.get?.(fid)?.far?.includes(pt);
    // words(len): the callout with its lengths written by len (MW.256: inches); callout: in millimeters
    const words = (f2) => {
    let callout = f.through ? t('drawing.holes.thru', { d: f2(dia) }) : t('drawing.holes.deep', { d: f2(dia), depth: f2(f.depth) });
    // 0.14 MW.159: after the diameter, the screw the hole is for (only where the table has that type and size)
    if (f.kind === 'rivetnut' && screwValues(f)) {   // 0.15 MW.734: the rivet nut and its grip range lead the line
      const g = regen.results?.get?.(fid)?.rivet?.range, gw = (v) => (f2(v) === String(+v.toFixed(2)) ? gripText(v) : f2(v));   // millimeters keep the written 3.0
      callout = t(g ? 'drawing.holes.rivetnut' : 'drawing.holes.rivetnut_nogrip', { size: f.screw, hole: callout, ...(g ? { lo: gw(g[0]), hi: gw(g[1]) } : {}) });
    } else if (screwValues(f)) callout += FIT_KINDS.includes(f.kind) ? t('drawing.holes.screw', { size: f.screw, fit: t('drawing.holes.fit.' + (f.fit || 'normal')) }) : t('drawing.holes.' + f.kind, { size: f.screw });
    if (f.kind === 'cbore') callout += t('drawing.holes.cbore', { d: f2(f.cboreD), depth: f2(f.cboreDepth) });
    if (f.kind === 'csink') callout += t('drawing.holes.csink', { d: f2(f.csinkD), angle: f.csinkAngle });
    if (f.kind === 'tapped' && th?.callout) callout = th.callout;
    if (f.kind === 'nut') callout += t('drawing.holes.nut', { af: f2(f.nutAF), depth: f2(f.nutDepth) });   // 0.14 MW.159
    if (f.kind === 'nut' && f.nutSink > 0) callout += t('drawing.holes.nut_sink', { depth: f2(f.nutSink) });   // 0.15 MW.741
    if (f.kind === 'nut' && f.nutSlot) callout += t('drawing.holes.nut_slot');
    // 0.14 MW.189: the far side on its own line, where this hole's was cut
    if (farCut) callout += '\n' + (f.far === 'cbore' ? t('drawing.holes.far_cbore', { d: f2(f.farD), depth: f2(f.farDepth) }) : t('drawing.holes.far_csink', { d: f2(f.farD), angle: f.farAngle }));
    return callout;
    };
    return { o, d, dia, gap, depth: f.through ? null : f.depth, callout: words(f2), words, feature: f.name };
  });
}

/**
 * The hole table's rows (0.4 P23): the holes seen end-on in `view` (axis along its direction), measured from the view box's
 * lower-left corner (u0, v0), tagged by size: A1, A2 … for the first size, B1 … for the next (sizes by diameter, then callout).
 * holes = [{ o, d (unit axis), dia, depth (null = through), callout, feature }] (partcraft.js gathers them from the exact
 * kernel's cylindrical faces, pattern copies included). → { rows: [{ tag, x, y, u, v, dia, size, depth, feature }], skipped }
 */
const oneLine = (s) => s.replace(/\n/g, ', ');   // 0.14 MW.189
export function holeTableRows(holes, view, box, len = null) {   // len (MW.256): how a length is written when not in millimeters
  const V0 = VIEWS[view];
  if (!V0) return { rows: [], skipped: holes.length };
  const rows = [];
  let skipped = 0;
  for (const h of holes) {
    if (Math.abs(V.dot(V.norm(h.d), V0.dir)) < 1 - 1e-9) { skipped++; continue; }
    const u = V.dot(h.o, V0.right), v = V.dot(h.o, V0.up);
    rows.push({ u, v, x: u - box.u0, y: v - box.v0, dia: h.dia, gap: h.gap || 0, size: oneLine(len && h.words ? h.words(len) : h.callout || 'Ø' + (len || fmtLen)(h.dia)), ...(h.callout?.includes('\n') ? { lines: (len && h.words ? h.words(len) : h.callout).split('\n') } : {}), depth: h.depth, feature: h.feature });
  }
  const sizes = [...new Set(rows.map((r) => r.dia.toFixed(6) + '|' + r.size))].sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b));
  rows.sort((a, b) => sizes.indexOf(a.dia.toFixed(6) + '|' + a.size) - sizes.indexOf(b.dia.toFixed(6) + '|' + b.size) || b.y - a.y || a.x - b.x);
  const count = new Map();
  for (const r of rows) {
    const k = sizes.indexOf(r.dia.toFixed(6) + '|' + r.size), n = (count.get(k) || 0) + 1;
    count.set(k, n);
    r.tag = (k < 26 ? String.fromCharCode(65 + k) : 'Z' + (k - 25)) + n;
  }
  return { rows, skipped };
}

/** A paper's [width, height] in mm: landscape, or upright. */

/** The scale composeSheet gives the three main views on a paper (the same rule it uses). opts: { portrait, breaks(id) }. */
export function sheetScale(views, key, revH = 0, { portrait = false, breaks = null } = {}) {
  const [W, H] = paperOf(key, portrait), gap = 18, tbH = 40;
  const areaW = W - 2 * margin0 - 2 * gap, areaH = H - 2 * margin0 - tbH - 2 * gap - revH;
  const size = (k, s) => paperSize(views[k].box, s, breaks ? breaks(k) : []);
  return SCALES.find((s) => size('front', s)[0] + size('right', s)[0] <= areaW * 0.82 && size('front', s)[1] + size('top', s)[1] <= areaH * 0.82) || SCALES[SCALES.length - 1];
}
export const AUTO_PAPERS = ['a4', 'a3', 'a2', 'a1', 'a0'];
/** 0.8 EG.56: the paper an automatic sheet takes — the largest standard scale up to 1:1 that A0 allows, on the smallest sheet giving it. */
export function autoPaper(views, revH = 0, opts = {}) {
  const target = Math.min(1, sheetScale(views, 'a0', revH, opts));
  return AUTO_PAPERS.find((k) => sheetScale(views, k, revH, opts) >= target - 1e-12) || 'a0';
}

/** MW.385: the thin pen of each line group (mm), after the thick one. */
export const LINE_GROUP_THIN = { 0.25: 0.13, 0.35: 0.18, 0.5: 0.25, 0.7: 0.35 };

/** The words under an added view. */
function addedLabel(v, entry, len = fmtLen, std = 'iso') {
  if (v.type === 'standard') return t('draw.std.' + v.std);
  if (v.type === 'proj') return t('mw674.label.proj');   // MW.674
  if (std === 'asme' && v.type === 'section') return t('draw.label.section_asme', { l: v.letter });   // MW.385
  if (std === 'asme' && v.type === 'detail') return t('draw.label.detail_asme', { l: v.letter });
  if (v.type === 'section') return t('draw.label.section', { l: v.letter });
  if (v.type === 'detail') return t('draw.label.detail', { l: v.letter });
  if (v.type === 'aux') return t(v.face ? 'draw.label.aux_face' : 'draw.label.aux', { l: v.letter });
  return t('draw.label.flat', { w: len(entry.box.u1 - entry.box.u0), h: len(entry.box.v1 - entry.box.v0) });
}

/** A flat pattern (sheet-flat.js sheetFlat: segs of lines, arcs, circles, polylines) as straight segments. */
export function flatSegments(fl) {
  const out = [];
  const poly = (pts) => { for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); };
  for (const s of fl.slits || []) out.push([s.a[0], s.a[1], s.b[0], s.b[1]]);   // slit bend reliefs: cut lines, drawn visible
  for (const g of fl.segs || []) {
    if (g.type === 'line') out.push([g.a[0], g.a[1], g.b[0], g.b[1]]);
    else if (g.type === 'poly') poly(g.pts);
    else {
      const a0 = g.type === 'circle' ? 0 : g.a0, sw = g.type === 'circle' ? 360 : ((g.a1 - g.a0) % 360 + 360) % 360 || 360;
      const n = Math.max(2, Math.ceil(sw / 3));
      poly(Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + sw * k / n) * Math.PI / 180; return [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)]; }));
    }
  }
  return out;
}

/** Clip 2D segments to what lies outside a circle. */
export function clipOutsideCircle(segs, c, r) {
  const out = [];
  for (const s of segs) {
    const ax = s[0] - c[0], ay = s[1] - c[1], dx = s[2] - s[0], dy = s[3] - s[1];
    const A = dx * dx + dy * dy, B = 2 * (ax * dx + ay * dy), C = ax * ax + ay * ay - r * r;
    if (A < 1e-24) continue;
    const disc = B * B - 4 * A * C;
    if (disc <= 0) { out.push(s); continue; }
    const sq = Math.sqrt(disc), t0 = (-B - sq) / (2 * A), t1 = (-B + sq) / (2 * A);
    const keep = (p, q) => { if (q - p > 1e-9) out.push([s[0] + dx * p, s[1] + dy * p, s[0] + dx * q, s[1] + dy * q]); };
    if (t1 <= 0 || t0 >= 1) { out.push(s); continue; }
    keep(0, Math.max(0, t0)); keep(Math.min(1, t1), 1);
  }
  return out;
}

/** The free-hand boundary of a broken-out section: a circle with a small ripple, as paper segments. */
const rippleSegs = (cx, cy, r, n = 144) => {
  const p = (i) => { const a = 2 * Math.PI * i / n, k = r + 0.45 * Math.sin(9 * a) + 0.2 * Math.sin(23 * a); return [cx + k * Math.cos(a), cy + k * Math.sin(a)]; };
  return Array.from({ length: n }, (_, i) => [...p(i), ...p(i + 1)]);
};

/** Every sheet of a drawing, in order (composeSheet once per sheet). */
export function composeSheets(data, opts = {}) {
  return sheetsOf(opts.drawing || {}).map((s) => composeSheet(data, { ...opts, sheetId: s.id }));
}

export function composeSheet(data, opts = {}) {
  const dr = opts.drawing || {}, prev = words;
  words = dr.language ? wordsFor(dr.language) : null;   // MW.385: the words come from the app's lang file of that language
  setFace(dr.font);
  try { const sheet = composeSheetIn(data, opts); sheet.font = FACES[dr.font] ? dr.font : 'sans'; return sheet; } finally { words = prev; }
}
/** The volume (mm³) and surface area (mm²) of the kept bodies (reference bodies left out, as the mass is), or nulls. */
function keptMeasures(part, regen) {
  const st = regen?.stats;
  if (!st) return { volume: null, area: null };
  const kept = regen.faceBody ? exportBodies(part, regen, { hidden: false }) : null;
  if (!kept?.reference) return { volume: st.volume, area: st.area };
  const P = kept.mesh?.positions, I = kept.mesh?.indices || [];
  let area = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return { volume: kept.volume, area };
}

/**
 * MW.1021: what the codes on a drawing show. → { values: { code: words }, lookup(inside) → words | null (also prop:Name and
 * param:name), fill(text, note) } — `note` true for a note's multi-line text, false for a table cell's plain words.
 * `model` is null on an assembly drawing: no property, parameter, volume or area there.
 */
/** ORS4.42: the size a logo takes in its title block cell: its own shape, at most 24 wide and the cell's height less 2 mm. */
export function logoBox(logo, cellW, cellH) {
  const k = Math.min(Math.min(24, cellW / 2) / logo.px, (cellH - 2) / logo.py);
  return [+(logo.px * k).toFixed(2), +(logo.py * k).toFixed(2)];
}
export function drawingValues({ name, tt = {}, date, scale, sheet, size, material, revision, mass, model = null, units = null }) {
  const values = { title: tt.title || name, drawn_by: tt.drawnBy || '', date: tt.date || date.toISOString().slice(0, 10), scale, sheet,
    material, number: tt.number || '', revision, company: tt.company || '', checked_by: tt.checkedBy || '', approved_by: tt.approvedBy || '', size, mass,
    tolerance: tt.tolerance || '', finish: tt.finish || '' };
  const part = model?.part, regen = model?.regen;
  if (part && regen?.stats) {
    const m = keptMeasures(part, regen);
    if (Number.isFinite(m.volume)) values.volume = volumeWords(m.volume, units);
    if (Number.isFinite(m.area)) values.area = areaWords(m.area, units);
  }
  const fromPart = part ? partLookup(part, units) : null;
  const lookup = (inside) => (Object.hasOwn(values, inside) ? String(values[inside] ?? '') : fromPart?.(inside) ?? null);
  return { values, lookup, fill: (text, note) => (note ? fillNote(text, lookup) : fillCodes(text, lookup)) };
}

function composeSheetIn(data, { name = t('model.drawing.default_name'), date = new Date(), paper = null, drawing = {}, annotate = null, material = '', holes = null, mass = null, sheetId = 's1', model = null, asm = null, hatchFor = null, editLines = null } = {}) {   // editLines (MW.1765): the view Edit lines is on; model: drawing-dims.js dimModel (ORS4.11); asm: asm-sheet.js (ORS4.14)
  const revs = (drawing.revisions || []).slice(-MAX_REVISIONS), revH = revs.length ? 7 + 5 * revs.length : 0;
  const views = data.views;
  const bw = (v) => v.box.u1 - v.box.u0, bh = (v) => v.box.v1 - v.box.v0;
  const sheets = sheetsOf(drawing);
  const sheetDef = sheets.find((q) => q.id === sheetId) || sheets[0], isFirst = sheetDef.id === 's1';
  const first = drawing.projection === 'first';
  const std = (drawing.viewNames || drawing.standard) === 'asme' ? 'asme' : 'iso';   // MW.385
  // MW.724: the height of view names and of section, detail and view letters; offsets around them grow with it
  const lh = drawing.labelHeight || 3.5, lk = lh / 3.5, grow = lh - 3.5;
  const SU = DU.plain(drawing.units);   // MW.256: null = millimeters
  const rules = DU.dimRules(drawing, locale()), inchFig = !!SU && DU.isInch(SU) && SU.style !== 'fraction';   // MW.385
  const styled = (s) => DU.styleFigure(s, rules, inchFig);
  const len = (v) => styled(SU ? DU.figure(v, SU) : fmtLen(v));
  const frontBreaks = (k) => breaksFor(drawing, k);
  // sheet 1's paper and scale; the other sheets start from the same scale
  // 0.8 EG.56 (part_PART_3): an automatic sheet — the largest standard scale up to 1:1, on the smallest ISO sheet that holds the views at it
  const keyFor = (def) => (def.size === 'auto' ? autoPaper(views, revH, { portrait: def.portrait, breaks: frontBreaks })
    : def.id === 's1' ? (isPaperKey(drawing.sheet) ? drawing.sheet : isPaperKey(paper) ? paper : 'a3') : isPaperKey(def.size) ? def.size : 'a3');
  const key1 = keyFor(sheets[0]);
  const scale1 = sheets[0].scale || sheetScale(views, key1, revH, { portrait: sheets[0].portrait, breaks: frontBreaks });
  const sheetKey = isFirst ? key1 : keyFor(sheetDef);
  const [W, H] = paperOf(sheetKey, sheetDef.portrait);
  const scale = isFirst ? scale1 : sheetDef.scale || scale1;
  // MW.1253: the frame and what stands by it follow the sheet's margins; the views' own places do not. An own border that is drawn stands as it was made
  const fm = frameBox(drawing.border && sameShape(drawing.border.w, drawing.border.h, W, H) ? null : sheetDef, W, H);
  const revBox = revColumns(drawing.revTable, W, (fm.l + fm.r) / 2), revW = revBox.width;   // MW.1016: the columns and the room they take (drawing-revtable.js)
  const margin = margin0, gap = 18, tbH = 40, tbW = Math.min(180, W - 2 * margin0);
  const strokes = { visible: { width: 0.5, dash: null, segs: [] }, hidden: { width: 0.25, dash: [2, 1], segs: [] }, thin: { width: 0.18, dash: null, segs: [] }, chain: { width: 0.18, dash: [8, 1.5, 1.5, 1.5], segs: [] }, border: { width: 0.7, dash: null, segs: [] } };
  if (drawing.lineGroup) { const th = drawing.lineGroup, tn = LINE_GROUP_THIN[th] || th / 2; Object.assign(strokes.visible, { width: th }); strokes.hidden.width = tn; strokes.thin.width = tn; strokes.chain.width = tn; }   // MW.385: the line group
  const extra = [];
  // MW.654: model line colors by kind (absent = black). Section = the cutting-plane lines and the hatch of cut faces: when
  // they have a color they get pens of their own, so the color and the DXF layer are theirs and not the thin or center lines'
  const lineColors = drawing.lineColors || null;
  const cutPen = lineColors?.section || lineColors?.center ? { width: strokes.chain.width, dash: [...strokes.chain.dash], segs: [], kind: 'section' } : null;
  const hatchPen = lineColors?.section ? { width: strokes.thin.width, dash: null, segs: [], kind: 'section' } : null;
  const sectionColor = lineColors?.section ? { color: lineColors.section } : null;
  // MW.165: center marks and lines have the chain pen, or their own when the drawing sets other dashes
  const ownDashes = drawing.centers?.pattern ? { width: strokes.chain.width, dash: [...drawing.centers.pattern], segs: [], center: true } : null;
  const centerPen = ownDashes ? ownDashes.segs : strokes.chain.segs;
  const fills = [], texts = [], omitted = [];
  const x0 = margin + gap, y0 = margin + tbH + gap + 6;

  // ------------------------------------------------ what is on this sheet
  const onSheet = (id) => viewSheet(drawing, id) === sheetDef.id;
  const roleOf = (id) => addedView(drawing, id)?.main || id;   // MW.737: a duplicated sheet's copy of front, top or right
  const entryOf = (id) => {
    const lay = layoutOf(drawing, id), v = addedView(drawing, id);
    const own = (s) => lay.scale || s;
    const e = (kind, src, box, s, more = {}) => ({ id, kind, src, box, s: own(s), breaks: v?.cross === 'revolved' ? [] : breaksFor(drawing, id), basis: kind === 'flat' ? null : src?.basis || basisOf(drawing, id), def: v, lay, ...more });
    const det = (dd) => {
      const src = data.detailViews?.[id] || (dd.of === 'section' ? (drawing.section ? views.section : null) : dd.of && views[dd.of] ? views[dd.of] : null);   // MW.1580
      const flat = addedView(drawing, dd.of)?.type === 'flat';
      return src && !flat ? e('detail', src, detailBox(dd), scale * dd.scale, { detail: dd, breaks: [], basis: src.basis || basisOf(drawing, dd.of) }) : null;
    };
    if (id === 'section') return drawing.section && views.section ? e('section', views.section, views.section.box, scale, { letter: 'A' }) : null;
    if (id === 'detail') return drawing.detail ? det(drawing.detail) : null;
    if (!v) return views[id] ? e(id === 'iso' ? 'iso' : 'main', views[id], views[id].box, scale) : null;
    if (v.type === 'detail') return det(v);
    if (v.type === 'flat') {
      const fl = data.flat;
      return fl?.box ? e('flat', fl, { u0: fl.box.x0, v0: fl.box.y0, u1: fl.box.x1, v1: fl.box.y1 }, scale) : null;
    }
    return views[id] ? e(v.type, views[id], views[id].box, scale, { letter: v.letter }) : null;
  };
  const wantedIds = viewIds(drawing).filter(onSheet);
  const entries = new Map();
  for (const id of wantedIds) {
    const en = entryOf(id);
    // sheet 1's section and detail are listed only when they could be made (as before); an added view that could not is said
    if (en) entries.set(id, en); else if (addedView(drawing, id)) omitted.push(id);
  }
  for (const b of drawing.breakouts || []) if (onSheet(b.of) && data.missing?.includes(b.id)) omitted.push(b.id);

  const place = {}, maps = {};
  const put0 = (id, x, y, s = entries.get(id)?.s) => {
    const en = entries.get(id);
    const m = viewMap({ id, kind: en.kind, sheet: sheetDef.id, parent: parentOf(drawing, id), x, y, s, box: en.box, basis: en.basis, breaks: en.breaks,
      unfold: !!(en.def?.line && en.def.line.length === 3) });
    if (viewHide(drawing, id).size) m.bodyHide = viewHide(drawing, id);   // MW.1580: nothing is picked on these
    en.s = s; maps[id] = m; place[id] = { x, y, s, box: en.box };
  };
  const sizeAt = (en, s = en.s) => paperSize(en.box, s, en.breaks);

  // ------------------------------------------------ sheet 1's automatic layout (front, top, right; extra views in the free areas)
  const HT = drawing.holeTable && VIEWS[drawing.holeTable.view] && drawing.holeTable.view !== 'iso' && holes && onSheet(drawing.holeTable.view) && views[drawing.holeTable.view] ? holeTableRows(holes, drawing.holeTable.view, views[drawing.holeTable.view].box, SU && len) : null;
  const HTC = [12, 22, 22, 0], HTR = 5;
  let htBox = null;
  if (HT) {
    if (SU) for (const [i, k] of [[1, 'x'], [2, 'y']]) HTC[i] = Math.max(22, ...HT.rows.map((r) => textWidth(len(r[k]), 2.5) + 4));   // MW.256: never cut a figure short
    HTC[3] = Math.min(HT.rows.some((r) => r.lines) ? 140 : 90, Math.max(30, ...HT.rows.map((r) => textWidth(r.size, 2.5) + 4), textWidth(t('drawing.holes.size'), 2.5) + 4));
    htBox = { w: HTC.reduce((a, b) => a + b, 0), h: HTR * (HT.rows.length + 1) + 7 };
  }
  if (isFirst) {
    // where the three main views go, from all three, whether or not each is still shown here
    const main = {};
    for (const k of ['front', 'top', 'right']) { const br = breaksFor(drawing, k), s = layoutOf(drawing, k).scale || scale; const [w, h] = paperSize(views[k].box, scale, br); main[k] = { w, h, s }; }
    const pos = {};
    if (!first) {
      pos.front = [x0 + 12, y0 + 8];
      pos.top = [pos.front[0], pos.front[1] + main.front.h + gap];
      pos.right = [pos.front[0] + main.front.w + gap, pos.front[1]];
    } else {
      pos.top = [x0 + 12 + main.right.w + gap, y0 + 8];
      pos.front = [pos.top[0], pos.top[1] + main.top.h + gap + 4];
      pos.right = [x0 + 12, pos.front[1]];
    }
    for (const k of ['front', 'top', 'right']) if (entries.has(k) && !entries.get(k).lay.at) put0(k, pos[k][0], pos[k][1]);
    // the free areas: above the right view (right of the top view), and right of the right view above the title block
    const slots = [];
    if (!first) {
      const left = Math.max(pos.right[0], pos.top[0] + main.top.w + gap);
      const bottom = pos.right[1] + main.right.h + gap + 8;
      slots.push({ x: left, y: bottom, w: W - margin - gap - left, h: H - margin - gap - revH - bottom });
      const l2 = pos.right[0] + main.right.w + gap;
      slots.push({ x: l2, y: margin + tbH + gap + 8, w: W - margin - gap - l2, h: bottom - gap - 8 - (margin + tbH + gap + 8) });
    } else {
      const left = Math.max(pos.front[0] + main.front.w, pos.top[0] + main.top.w) + gap;
      slots.push({ x: left, y: pos.front[1], w: W - margin - gap - left, h: H - margin - gap - revH - pos.front[1] });
      slots.push({ x: left, y: margin + tbH + gap + 8, w: W - margin - gap - left, h: pos.front[1] - gap - 8 - (margin + tbH + gap + 8) });
    }
    if (sheetDef.portrait) {
      const bottom = Math.max(pos.front[1] + main.front.h, pos.top[1] + main.top.h) + gap + 8;
      slots.push({ x: x0, y: bottom, w: W - margin - gap - x0, h: H - margin - gap - revH - bottom });
    }
    // extra views wanted, most important first
    const wanted = [];
    const auto = (k) => entries.has(k) && !entries.get(k).lay.at;
    const sec = drawing.section && views.section ? views.section : null;
    if (auto('section')) wanted.push({ key: 'section', w: bw(sec), h: bh(sec), max: entries.get('section').s, breaks: entries.get('section').breaks, box: sec.box, fixed: entries.get('section').lay.scale || null });
    if (auto('detail')) wanted.push({ key: 'detail', w: bw(entries.get('detail')), h: bh(entries.get('detail')), max: entries.get('detail').s, fixed: entries.get('detail').s });
    // the hole table (0.4 P23): a fixed-size table, before the isometric view
    if (HT) wanted.push({ key: 'holes', w: htBox.w, h: htBox.h, max: 1, fixed: 1 });
    if (auto('iso')) wanted.push({ key: 'iso', w: bw(views.iso), h: bh(views.iso), max: entries.get('iso').s, fixed: entries.get('iso').lay.scale || null });
    const used = slots.map(() => 0);
    for (const it of wanted) {
      let ok = false;
      const sizes = (q) => (it.breaks?.length ? paperSize(it.box, q, it.breaks) : [it.w * q, it.h * q]);
      const fits = (q, free) => sizes(q)[0] <= free.w && sizes(q)[1] + 10 <= free.h;
      for (let i = 0; i < slots.length && !ok; i++) {
        const sl = slots[i];
        const free = { x: sl.x + used[i], w: sl.w - used[i], h: sl.h };
        if (free.w < 20 || free.h < 20) continue;
        const s = it.fixed ? (fits(it.fixed, free) ? it.fixed : null) : SCALES.find((q) => q <= it.max && fits(q, free)) || null;
        if (!s) continue;
        const [wv, hv] = sizes(s);
        const px = free.x + (wanted.length > 1 && slots[i].w > 2 * wv ? 0 : (free.w - wv) / 2), py = sl.y + (free.h - hv) / 2;
        // a third (upright sheet) area lies over the first: keep clear of what is already there
        if (i === 2 && Object.keys(maps).some((k) => hits(around(px, py, wv, hv), around(maps[k].x, maps[k].y, maps[k].w, maps[k].h)))) continue;
        if (it.key === 'holes') place.holes = { x: px, y: py, s: 1, box: { u0: 0, v0: 0, u1: it.w, v1: it.h } };
        else put0(it.key, px, py, s);
        used[i] += wv + gap;
        ok = true;
      }
      if (!ok) omitted.push(it.key);
    }
  }

  // ------------------------------------------------ views the person placed, then lined up with what they belong to
  const revolved = (en) => en?.def?.cross === 'revolved';   // MW.752: placed by its cut, after every other view
  for (const [id, en] of entries) {
    if (!en.lay.at || revolved(en)) continue;
    const [w, h] = sizeAt(en);
    put0(id, en.lay.at[0] - w / 2, en.lay.at[1] - h / 2);
  }
  const paperSide = (id) => { const n = foldSide(drawing, id); if (!n) return null; const l = Math.hypot(n[0], n[1]) || 1, k = (first ? -1 : 1) / l; return [n[0] * k, n[1] * k]; };
  const linedTo = (id) => {
    const al = alignOf(drawing, id);
    if (!al || !maps[al.to]) return null;
    if (al.axis === 'fold' && (!paperSide(id) || Math.abs(maps[al.to].s - entries.get(id).s) > 1e-12)) return null;
    return al;
  };
  const arranged = !!(drawing.layout || drawing.breaks);
  const done = new Set();
  const lineUp = (id) => {
    if (done.has(id) || !maps[id]) return;
    done.add(id);
    const al = linedTo(id);
    if (!al) return;
    lineUp(al.to);
    const [dx, dy] = alignShift(maps[id], maps[al.to], al.axis, al.axis === 'fold' ? paperSide(id) : null);
    if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9) put0(id, maps[id].x + dx, maps[id].y + dy);
  };
  // an old drawing's three views are in line already and are left exactly where the automatic layout put them
  if (arranged) for (const id of Object.keys(maps)) lineUp(id);

  // ------------------------------------------------ views with no place yet: projected from their parent, else in free space
  const area = [margin + 8, margin + 4, W - margin - 8, H - margin - 6];
  const taken = [[W - margin - tbW - 2, margin, W - margin, margin + tbH + (drawing.title?.tolerance || drawing.title?.finish || drawing.title?.projectLine ? 11 : 6)]];
  if (revs.length) taken.push([W - margin - revW - 2, H - margin - revH - 2, W - margin, H - margin]);
  const takeView = (id) => {
    const m = maps[id], cutLines = (drawing.views || []).some((v) => v.type === 'section' && v.of === id);
    const pad = roleOf(id) === 'front' ? { l: 14, r: 7, b: 28, t: first ? 10 : 6 } : roleOf(id) === 'top' ? { l: 14, r: 7, b: 13, t: 6 } : cutLines ? { l: 14, r: 14, b: 14, t: 14 } : { l: 7, r: 7, b: 12, t: 6 };
    taken.push(around(m.x, m.y, m.w, m.h, pad));
  };
  for (const id of Object.keys(maps)) takeView(id);
  if (place.holes) taken.push([place.holes.x - 2, place.holes.y - 2, place.holes.x + htBox.w + 2, place.holes.y + htBox.h + 4]);
  const frontOnly = isFirst;
  for (const [id, en] of entries) {
    if (maps[id] || revolved(en)) continue;
    if (frontOnly && ['section', 'detail', 'iso'].includes(id) && !en.lay.at) continue;   // sheet 1's own extras: the free areas above, or "no room"
    const al = alignOf(drawing, id), parent = al?.to && maps[al.to] ? maps[al.to] : parentOf(drawing, id) ? maps[parentOf(drawing, id)] : null;
    let near = parent ? [parent.x + parent.w / 2, parent.y + parent.h / 2] : null;
    // MW.193: a view on a face goes beside the front view: the free spot nearest its right side, level with it
    if (en.def?.face && maps.front) near = [maps.front.x + maps.front.w + sizeAt(en)[0] / 2 + gap, maps.front.y + maps.front.h / 2];
    const tries = en.lay.scale || en.kind === 'detail' ? [en.s] : [en.s, ...SCALES.filter((q) => q < en.s - 1e-12)];
    let ok = false;
    for (const s of tries) {
      const [w, h] = sizeAt(en, s);
      let spot = null;
      const a = (al?.axis === 'fold' || (!al && en.lay.free && defaultAlign(drawing, id))) && parent && Math.abs(parent.s - s) < 1e-12 ? paperSide(id) : null;   // MW.897: a view not lined up is still first placed on its own side
      if (a) {
        const m = viewMap({ x: 0, y: 0, s, box: en.box, basis: en.basis, breaks: en.breaks });
        spot = alongSpot(area, taken, w, h, m.toSheet(0, 0), parent.toSheet(0, 0), a);
      }
      spot ||= freeSpot(area, taken, w, h, near);
      if (!spot) continue;
      put0(id, spot.x, spot.y, s); takeView(id); ok = true;
      break;
    }
    if (!ok) omitted.push(id);
  }
  if (HT && !place.holes && !isFirst) {
    const spot = freeSpot(area, taken, htBox.w, htBox.h, null);
    if (spot) place.holes = { x: spot.x, y: spot.y, s: 1, box: { u0: 0, v0: 0, u1: htBox.w, v1: htBox.h } }; else omitted.push('holes');
  }

  // ------------------------------------------------ MW.752: revolved sections, on their parent at the cut
  const revMask = new Map(), revAxes = [];   // by parent view: the areas its own lines are broken in; the sections' center lines
  for (const [id, en] of entries) {
    if (!revolved(en)) continue;
    const v = en.def, pm = maps[v.of];
    if (!pm) { omitted.push(id); continue; }
    // MW.803: a stepped or aligned one is already in its parent's coordinates, one place per leg
    const onView = en.src.onView, placed = onView || [revolvePlace(v.line, sectionSight(v.line, v.flip), en.src.cut)];
    const shift = onView ? [0, 0] : placed[0].shift;
    const centre = pm.toSheet((en.box.u0 + en.box.u1) / 2 + shift[0], (en.box.v0 + en.box.v1) / 2 + shift[1]);
    const [w, h] = sizeAt(en, pm.s);
    put0(id, centre[0] - w / 2, centre[1] - h / 2, pm.s);
    for (const p of placed) {
      revAxes.push({ of: v.of, ends: [p.t[0] - 3 / pm.s, p.t[1] + 3 / pm.s].map((t0) => [p.along[0] * t0 + p.across[0] * p.w, p.along[1] * t0 + p.across[1] * p.w]) });
      if (v.keepLines) continue;
      const gap = 3 / pm.s, slim = 0.05 / pm.s;
      for (const b of p.boxes) {
        const list = revMask.get(v.of) || revMask.set(v.of, []).get(v.of);
        list.push({ rect: crossRect(p, b.t[0] - slim, b.t[1] + slim, b.w[0] - gap, b.w[1] + gap), ends: [b.w[0] - gap, b.w[1] + gap].map((w0) => ({ p, t: b.t, w: w0 })) });
      }
    }
  }
  const unmasked = (k, segs) => (revMask.get(k) || []).reduce((s, m) => clipToPoly(s, m.rect, false), segs);

  // ------------------------------------------------ cutting-plane lines on the views that see them edge-on
  const cutLine = (ends, sights, letter, corners = []) => {
    const [a, bb] = ends;
    const pts = [a, ...corners, bb];   // one bend (aligned) or the corners of a stepped line (MW.193)
    for (let i = 0; i + 1 < pts.length; i++) (cutPen || strokes.chain).segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    for (const [e, other, sight] of [[a, pts[1], sights[0]], [bb, pts[pts.length - 2], sights[1]]]) {
      const sl = Math.hypot(sight[0], sight[1]) || 1, sg = [sight[0] / sl, sight[1] / sl];
      const L = Math.hypot(other[0] - e[0], other[1] - e[1]) || 1, uu = [(other[0] - e[0]) / L, (other[1] - e[1]) / L];
      const thickEnd = [e[0] + uu[0] * 5, e[1] + uu[1] * 5];
      extra.push({ width: 0.7, dash: null, segs: [[e[0], e[1], thickEnd[0], thickEnd[1]]], ...(sectionColor && { kind: 'section', ...sectionColor }) });
      // arrow square to the line, pointing the way the section is looked at
      const tail = [e[0] - sg[0] * 7, e[1] - sg[1] * 7];
      (hatchPen || strokes.thin).segs.push([tail[0], tail[1], e[0] - sg[0] * 0.1, e[1] - sg[1] * 0.1]);
      const at = fills.length;
      arrow(fills, [e[0], e[1]], sg);
      if (sectionColor) Object.assign(fills[at], sectionColor);
      texts.push({ x: tail[0] - sg[0] * 3 * lk, y: tail[1] - sg[1] * 3 * lk - 1.2 * lk, size: lh, text: letter, anchor: 'middle', bold: true, ...sectionColor });
    }
    for (let i = 1; i + 1 < pts.length; i++) for (const q of [pts[i - 1], pts[i + 1]]) {   // a bend or corner: short thick strokes along both sides
      const c = pts[i], L = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1;
      extra.push({ width: 0.7, dash: null, segs: [[c[0], c[1], c[0] + (q[0] - c[0]) / L * Math.min(3, L), c[1] + (q[1] - c[1]) / L * Math.min(3, L)]], ...(sectionColor && { kind: 'section', ...sectionColor }) });
    }
  };
  const lengthen = (a, b, by) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] - (b[0] - a[0]) / L * by, a[1] - (b[1] - a[1]) / L * by]; };
  /** One section's cutting line on the view tr.view: a trace seen edge-on (a looked-along section), or the line as drawn. */
  const traced = new Set();
  const traceLine = (tr, letter) => {
    const pm = maps[tr.view] || maps[Object.keys(maps).find((id) => addedView(drawing, id)?.main === tr.view)];
    if (!pm) return;
    const once = JSON.stringify([letter, tr.view, tr.pts || [tr.p, tr.d], tr.sight]);   // a section copied to a second place has one line
    if (traced.has(once)) return;
    traced.add(once);
    if (!tr.pts) {
      const b = tr.box, d = tr.d, len = Math.hypot(d[0], d[1]) || 1, u = [d[0] / len, d[1] / len];
      // extend the line across the view's box plus a little
      const ts = [];
      for (const [x, y] of [[b.u0, b.v0], [b.u1, b.v0], [b.u0, b.v1], [b.u1, b.v1]]) ts.push((x - tr.p[0]) * u[0] + (y - tr.p[1]) * u[1]);
      const ext = 6 / pm.s;
      const A = [tr.p[0] + u[0] * (Math.min(...ts) - ext), tr.p[1] + u[1] * (Math.min(...ts) - ext)];
      const B = [tr.p[0] + u[0] * (Math.max(...ts) + ext), tr.p[1] + u[1] * (Math.max(...ts) + ext)];
      cutLine([pm.toSheet(...A), pm.toSheet(...B)], [tr.sight, tr.sight], letter);
    } else {
      const pts = tr.pts.map((q) => pm.toSheet(q[0], q[1]));
      cutLine([lengthen(pts[0], pts[1], 3), lengthen(pts[pts.length - 1], pts[pts.length - 2], 3)], tr.sight, letter, pts.slice(1, -1));
    }
  };
  // Section A-A's line goes on its neighbour view: with the section where it is on this sheet, or on its own when the section went to another sheet
  const traceA = () => { if (drawing.section && views.section && (maps.section || !onSheet('section'))) traceLine(views.section.trace, 'A'); };

  // ------------------------------------------------ drawing the views
  const toSheet = (k, u, v) => maps[k].toSheet(u, v);
  // MW.1051: a view shown shaded has its picture from data.shadePic (data.shadePic, made by the app and kept until what it shows changes); a view shown as the picture only
  // keeps its lines in shadeLines, which the screen, the PDF and the SVG leave out and the DXF and DWG write; with no picture yet its lines stay drawn
  const shadePic = (k) => { const q = shadeOf(drawing, k) && !entries.get(k)?.breaks?.length && !entries.get(k)?.def?.breaks ? (shadeCache.has(k) ? shadeCache.get(k) : (shadeCache.set(k, data.shadePic?.(k, { basis: maps[k].basis, s: maps[k].s, hide: viewHide(drawing, k) }) || null), shadeCache.get(k))) : null; return q && /^data:image\/jpeg;base64,/.test(q.data) && q.box?.length === 4 ? q : null; };
  const shadeCache = new Map();   // one picture per view per sheet
  const shadeMissing = [];
  const shadeOnly = {};
  // MW.1765: the view's lines that are hidden or colored one by one (drawing-lines.js); the pieces of the view being edited are listed for picking
  const lineChoices = {}, linePieces = [], choicePens = new Map();
  const choicesOf = (k) => {
    if (k in lineChoices) return lineChoices[k];
    const list = LN.choicesFor(drawing, k), en = entries.get(k);
    if ((!list.length && editLines !== k) || !en?.src) return (lineChoices[k] = null);
    const ctx = LN.lineContext({ ix: asm ? null : model?.ix || null, basis: maps[k].basis, src: en.src });
    const resolved = LN.resolveChoices(list, ctx), own = drawing.layout?.[k]?.lines || [];
    return (lineChoices[k] = { ctx, resolved, lost: resolved.filter((r) => r.lost && own.includes(r.choice)).map((r) => own.indexOf(r.choice)) });
  };
  const choicePen = (width, dash, color, more = null) => {
    const key = [width, String(dash), color, !!more].join('|');
    if (!choicePens.has(key)) { const pen = { width, dash: dash ? [...dash] : null, color, segs: [], choice: true, ...more }; choicePens.set(key, pen); extra.push(pen); }
    return choicePens.get(key);
  };
  /** `segs` (view units) of kind `kind` in view k → [[segment, choice | null]…] as the choices cut them, hidden ones left out. */
  const chosen = (k, kind, segs) => {
    const c = kind && choicesOf(k);
    if (!c) return segs.map((g) => [g, null]);
    const out = [];
    for (const g of segs) for (const [part, choice] of LN.cutByChoices(g, kind, c.resolved, c.ctx)) {
      if (editLines === k) for (const q of maps[k].split([part])) linePieces.push({ g: part, s: [...toSheet(k, q[0], q[1]), ...toSheet(k, q[2], q[3])], t: kind, hidden: !!choice?.hide, color: choice?.color || null });
      if (!choice?.hide) out.push([part, choice]);
    }
    return out;
  };
  const put = (k, layer, segs, as = null) => {
    const kind = as || (layer === 'visible' || layer === 'hidden' ? layer : null);
    if ((layer === 'visible' || layer === 'hidden') && shadeOf(drawing, k) === 'only' && shadePic(k)) {
      const own = shadeOnly[layer] || (shadeOnly[layer] = { width: strokes[layer].width, dash: strokes[layer].dash ? [...strokes[layer].dash] : null, segs: [] });
      for (const g of maps[k].split(chosen(k, kind, unmasked(k, segs)).map((q) => q[0]))) { const a = toSheet(k, g[0], g[1]), b = toSheet(k, g[2], g[3]); own.segs.push([a[0], a[1], b[0], b[1]]); }
      return;
    }
    const pen = layer === 'hatch' ? hatchPen || strokes.thin : strokes[layer];   // MW.654: 'hatch' = the lines of cut faces
    const mine = own1131(k, pen);
    for (const [part, choice] of chosen(k, kind, unmasked(k, segs))) {
      const to = choice?.color ? choicePen(pen.width, pen.dash, choice.color) : pen, held = to === pen ? mine : own1131(k, to);
      for (const g of maps[k].split([part])) { const a = toSheet(k, g[0], g[1]), b = toSheet(k, g[2], g[3]); to.segs.push([a[0], a[1], b[0], b[1]]); held.push([a[0], a[1], b[0], b[1]]); }
    }
  };
  // MW.1131: what each view drew itself (its model lines, by pen), so one view can be written alone (drawing-view-alone.js)
  const viewLines = {};
  const own1131 = (k, pen) => { const l = viewLines[k] || (viewLines[k] = []); let q = l.find((x) => x.pen === pen); if (!q) l.push(q = { pen, segs: [] }); return q.segs; };
  const holesIn = (k) => (drawing.breakouts || []).filter((b) => b.of === k && data.breakouts?.[b.id]);
  // MW.161: tangent edges, as view k asks: like the other edges, as a phantom line, or not at all
  const phantom = [];
  /** MW.1479: the id view k's say about `body` is kept under: the copy, else (an assembly) its part. */
  const saidFor = (k, body, field) => (drawing.layout?.[k]?.perBody?.[body]?.[field] ? body : data.partOf?.[body] ?? body);
  /** MW.1272: the tangent edges `src` gives view k as [[mode, segments]…], body by body where the view says so. */
  const tangentsOf = (k, src) => (drawing.layout?.[k]?.perBody && src.tangentBy
    ? Object.entries(src.tangentBy).map(([body, segs]) => [tangentMode(drawing, k, saidFor(k, body, 'tangent')), segs])
    : [[tangentMode(drawing, k), src.tangent]]).filter(([mode, segs]) => mode !== 'off' && segs?.length);
  const phantomLines = (k, segs) => {
    for (const [part, choice] of chosen(k, 'tangent', segs)) {
      const to = choice?.color ? choicePen(TANGENT_WIDTH, PHANTOM, choice.color, { tangent: true }) : null;
      const held = own1131(k, to || 'phantom');
      for (const g of maps[k].split([part])) { const a = toSheet(k, g[0], g[1]), b = toSheet(k, g[2], g[3]); (to ? to.segs : phantom).push([a[0], a[1], b[0], b[1]]); held.push([a[0], a[1], b[0], b[1]]); }
    }
  };
  const putTangent = (k, src, clip = (l) => l) => {
    for (const [mode, segs] of tangentsOf(k, src)) {
      let list = unmasked(k, clip(segs));
      for (const b of holesIn(k)) list = outWindow(list, b);
      if (mode === 'on') put(k, 'visible', list, 'tangent'); else phantomLines(k, list);
    }
  };
  /** MW.248: the reference bodies in view k, when it asks for them. */
  const putReference = (k, segs) => {
    if (!drawing.layout?.[k]?.reference || !segs?.length) return;
    for (const g of maps[k].split(segs)) { const a = toSheet(k, g[0], g[1]), b = toSheet(k, g[2], g[3]); phantom.push([a[0], a[1], b[0], b[1]]); own1131(k, 'phantom').push([a[0], a[1], b[0], b[1]]); }
  };
  /** MW.396: the other saved states of an assembly in view k, in the same phantom pen (their ticks are the view's own). */
  const putStates = (k, segs) => {
    if (!segs?.length || !drawing.layout?.[k]?.states?.length) return;
    for (const g of maps[k].split(segs)) { const a = toSheet(k, g[0], g[1]), b = toSheet(k, g[2], g[3]); phantom.push([a[0], a[1], b[0], b[1]]); own1131(k, 'phantom').push([a[0], a[1], b[0], b[1]]); }
  };
  /** A view's hidden lines without what a drawn tangent edge covers. */
  const hiddenOf = (k, src) => {
    const span = () => Math.max(src.box.u1 - src.box.u0, src.box.v1 - src.box.v0, 1e-9);
    // MW.1272: a view that says something body by body takes each body's own hidden lines, or leaves them
    const hid = drawing.layout?.[k]?.perBody && src.hiddenBy
      ? mergeSegments(Object.entries(src.hiddenBy).flatMap(([body, segs]) => (hiddenEdgesOn(drawing, k, saidFor(k, body, 'hiddenEdges')) ? segs : [])), span(), src.visible)
      : hiddenEdgesOn(drawing, k) ? src.hidden || [] : [];   // MW.1131
    const covered = hid.length ? tangentsOf(k, src).flatMap(([, segs]) => segs) : [];
    return covered.length ? mergeSegments(hid, span(), covered) : hid;
  };
  /** The hatch of a cut view (view units): MW.178, part by part where the geometry says whose face is whose. */
  const hatchCut = (k, src) => {
    const s = maps[k].s;
    const hf = asm?.hatchFor || hatchFor;   // MW.554: a part's bodies take it too
    if (!src.cuts || !hf) return hatch(src.cut, 2.5 / s);
    return src.cuts.flatMap((c) => {
      const h = hf(c.part);
      const lines = h.pattern !== PLAIN_PATTERN && PATTERNS[h.pattern]
        ? hatchSegs(loopsOfSegs(c.segs), h.pattern, h.spacing / 3.175 / s, h.angle - PATTERNS[h.pattern].lines[0].angle) : null;
      return lines || hatch(c.segs, h.spacing / s, h.angle);
    });
  };
  /** One broken-out window of view k: what the pocket shows, its hatched cut faces, and its boundary. */
  const putWindow = (k, b) => {
    const g = data.breakouts[b.id];
    put(k, 'visible', g.visible);
    put(k, 'visible', inWindow(g.cut, b));
    put(k, 'hatch', hatchCut(k, g));
    for (const [mode, segs] of tangentsOf(k, g)) {   // MW.1136: the tangent edges the cut leaves, inside the window
      if (mode === 'on') put(k, 'visible', segs, 'tangent'); else phantomLines(k, segs);
    }
    const poly = outlinePoly(b);
    if (poly) put(k, 'thin', poly.map((p, i) => [...p, ...poly[(i + 1) % poly.length]]));   // MW.193: the drawn boundary itself
    else {
      const c = toSheet(k, b.at[0], b.at[1]);
      strokes.thin.segs.push(...rippleSegs(c[0], c[1], b.r * maps[k].s));
    }
  };
  /** A view's visible and hidden lines, with its broken-out sections let in. */
  const putBody = (k, visible, hidden) => {
    const outs = holesIn(k);
    let vis = visible, hid = hidden;
    for (const b of outs) { vis = outWindow(vis, b); hid = outWindow(hid, b); }
    put(k, 'visible', vis);
    if (hid.length) put(k, 'hidden', hid);
    for (const b of outs) putWindow(k, b);
  };
  const viewNames = new Map();   // ORS4.11: a view's name steps below dimensions put under it
  const ownName = (k) => (asm ? '' : viewNameOf(drawing, k));   // MW.829: a typed name is written as typed
  const viewLabels = [];   // MW.439: a view's label can be taken hold of; labelOffset (sheet mm, layout[view]) moves it from its place
  const under = (k, text, extraDrop = 0) => {
    const m = maps[k];
    // in first angle the top view sits under the front view, so the front view is named above it
    const above = first && roleOf(k) === 'front';
    const off = layoutOf(drawing, k).labelOffset;
    // MW.724: labelOffset is measured from the 3.5 mm place, so a label put by hand stays put when the height changes;
    // one not moved stands lower under its view for a taller height
    const base = above ? m.y + m.h + 4 : m.y - (roleOf(k) === 'front' ? 24 : 9) - extraDrop;
    const x = m.x + m.w / 2 + (off ? off[0] : 0), y = off ? base + off[1] : above ? base : base - grow;
    texts.push({ x, y, size: lh, text, anchor: 'middle' });
    if (!above && !off) viewNames.set(k, texts[texts.length - 1]);   // a label put by hand is not stepped aside
    const half = textWidth(text, lh) / 2;
    viewLabels.push({ id: 'vl:' + k, kind: 'viewlabel', view: k, box: [x - half, y - 0.8 * lk, x + half, y + lh], moved: !!off, ...(!off && y !== base && { rest: [0, y - base] }) });
  };
  const named = (k, label) => (maps[k].s !== scale ? t('model.drawing.view_scaled', { view: label, scale: scaleLabel(maps[k].s) }) : label);
  const order = ['front', 'top', 'right', 'iso', ...[...entries.keys()].filter((k) => !['front', 'top', 'right', 'iso'].includes(k))];
  for (const k of order) {
    const en = entries.get(k);
    if (!en || !maps[k]) continue;
    if (en.kind === 'main' || en.kind === 'iso') {
      if (k === 'iso') put(k, 'visible', views[k].visible); else putBody(k, views[k].visible, hiddenOf(k, views[k]));
      putTangent(k, views[k]);
      putReference(k, views[k].reference);
      putStates(k, views[k].phantom);
      under(k, named(k, ownName(k) || VIEWS[k].label));
    } else if (en.kind === 'standard' || en.kind === 'aux' || en.kind === 'proj') {
      putBody(k, en.src.visible, hiddenOf(k, en.src));
      putTangent(k, en.src);
      putReference(k, en.src.reference);
      putStates(k, en.src.phantom);
      under(k, named(k, ownName(k) || addedLabel(en.def, en, len, std)));
    } else if (en.kind === 'section') {
      // MW.615: broken-out windows on a section view: the section's lines and hatch stay outside each window, the cut-open pocket shows inside
      const outs = holesIn(k);
      let vis = en.src.visible, cutL = en.src.cut, hat = hatchCut(k, en.src);
      for (const b of outs) { vis = outWindow(vis, b); cutL = outWindow(cutL, b); hat = outWindow(hat, b); }
      put(k, 'visible', vis);
      put(k, 'visible', cutL);
      put(k, 'hatch', hat);
      for (const b of outs) putWindow(k, b);
      putTangent(k, en.src);
      if (!revolved(en)) under(k, named(k, ownName(k) || (en.def ? addedLabel(en.def, en, len, std) : std === 'asme' ? t('draw.label.section_asme', { l: 'A' }) : t('model.drawing.section'))));
      if (k === 'section') traceA();
    } else if (en.kind === 'flat') {
      put(k, 'visible', flatSegments(en.src));
      for (const bd of [...(en.src.bends || []), ...(en.src.rollMarks || [])]) {   // MW.1430: a roll's start and end lines go with the bends
        // ORS4.3: a bend along a curved edge carries its centre line as an arc (a full circle when its ends meet)
        put(k, 'chain', bd.arc ? flatSegments({ segs: [Math.abs((((bd.arc.a1 - bd.arc.a0) % 360) + 360) % 360) < 1e-6 ? { type: 'circle', c: bd.arc.c, r: bd.arc.r } : { type: 'arc', ...bd.arc }] }) : [[bd.a[0], bd.a[1], bd.b[0], bd.b[1]]]);
        const a = toSheet(k, bd.a[0], bd.a[1]), b = toSheet(k, bd.b[0], bd.b[1]);
        let rot = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
        if (rot > 90 + 1e-9) rot -= 180; else if (rot < -90 + 1e-9) rot += 180;
        const r = rot * Math.PI / 180;
        texts.push({ x: (a[0] + b[0]) / 2 - Math.sin(r) * 1.2, y: (a[1] + b[1]) / 2 + Math.cos(r) * 1.2, size: 2.5, text: bd.roll ? t('sheet.roll.mark', { r: len(bd.r) }) : t((bd.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down') + (bd.no ? '_n' : ''), { no: bd.no, angle: fmtLen(bd.angle), r: len(bd.r) }).replace('%%d', '°'), anchor: 'middle', rot });
      }
      under(k, named(k, ownName(k) || addedLabel(en.def, en, len, std)));
    } else if (en.kind === 'detail') {
      const dd = en.detail, src = en.src, isSec = !!src.cut;
      const letter = k === 'detail' ? 'B' : en.def.letter;
      const parent = dd.of;
      // MW.661: the region may be a rectangle or an outline; its border is that shape, a circle round it, or none
      const poly = outlinePoly(dd), border = dd.border || 'shape';
      const sides = (view) => { const q = poly.map((p) => toSheet(view, p[0], p[1])); return q.map((p, i) => { const n = q[(i + 1) % q.length]; return [p[0], p[1], n[0], n[1]]; }); };
      if (maps[parent]) {
        const c = toSheet(parent, dd.at[0], dd.at[1]), r = dd.r * maps[parent].s;
        if (border !== 'none') strokes.thin.segs.push(...(poly && border === 'shape' ? sides(parent) : circleSegs(c[0], c[1], r)));
        let by = [c[0] + r * 0.75, c[1] + r * 0.75];
        if (poly && border !== 'circle') by = poly.map((p) => toSheet(parent, p[0], p[1])).reduce((a, p) => (p[0] + p[1] > a[0] + a[1] ? p : a));
        texts.push({ x: by[0] + 1.5, y: by[1] + 1.5, size: lh, text: letter, anchor: 'start', bold: true });
      }
      put(k, 'visible', inDetail(src.visible.concat(isSec ? src.cut : []), dd));
      put(k, 'hidden', inDetail(hiddenOf(k, src), dd));
      putTangent(k, src, (l) => inDetail(l, dd));
      if (isSec) put(k, 'hatch', inDetail(hatchCut(k, src), dd));
      const dc = toSheet(k, dd.at[0], dd.at[1]);
      if (border !== 'none') strokes.thin.segs.push(...(poly && border === 'shape' ? sides(k) : circleSegs(dc[0], dc[1], dd.r * maps[k].s)));
      const under0 = poly && border !== 'circle' ? maps[k].y : dc[1] - dd.r * maps[k].s;   // the label goes under the region
      if (std === 'asme') {   // MW.385: the name, then SCALE beneath it
        const ny = under0 - 6 - grow;
        texts.push({ x: dc[0], y: ny, size: lh, text: ownName(k) || (k === 'detail' ? t('draw.label.detail_asme', { l: 'B' }) : addedLabel(en.def, en, len, std)), anchor: 'middle' });
        texts.push({ x: dc[0], y: ny - 4.4, size: 3, text: t('draw.label.scale_asme', { scale: scaleLabel(maps[k].s) }), anchor: 'middle' });
      } else
      texts.push({ x: dc[0], y: under0 - 6 - grow, size: lh, text: t('model.drawing.view_scaled', { view: ownName(k) || (k === 'detail' ? t('model.drawing.detail') : addedLabel(en.def, en, len, std)), scale: scaleLabel(maps[k].s) }), anchor: 'middle' });
    }
    // the two zigzag lines where a stretch has been taken out
    const m = maps[k];
    for (const b of m.breaks) {
      for (const c of [b.from, b.to]) {
        if (b.axis === 'u') {
          const x = toSheet(k, c, m.box.v0)[0], lo = m.y - 3, hi = m.y + m.h + 3, md = (lo + hi) / 2;
          strokes.thin.segs.push([x, lo, x, md - 2], [x, md - 2, x - 1.5, md - 0.7], [x - 1.5, md - 0.7, x + 1.5, md + 0.7], [x + 1.5, md + 0.7, x, md + 2], [x, md + 2, x, hi]);
        } else {
          const y = toSheet(k, m.box.u0, c)[1], lo = m.x - 3, hi = m.x + m.w + 3, md = (lo + hi) / 2;
          strokes.thin.segs.push([lo, y, md - 2, y], [md - 2, y, md - 0.7, y - 1.5], [md - 0.7, y - 1.5, md + 0.7, y + 1.5], [md + 0.7, y + 1.5, md + 2, y], [md + 2, y, hi, y]);
        }
      }
    }
  }
  if (drawing.detail && isFirst && entries.has('detail') && !maps.detail && !omitted.includes('detail')) omitted.push('detail');
  for (const pen of choicePens.values()) if (pen.tangent) pen.segs = chainSegments(pen.segs);   // MW.1765
  if (phantom.length) extra.push({ width: TANGENT_WIDTH, dash: [...PHANTOM], segs: chainSegments(phantom), tangent: true });   // MW.161: after the other pens, none when not asked for

  if (!maps.section) traceA();
  // the other sections' lines (the cut view itself may be on another sheet)
  for (const v of drawing.views || []) if (v.type === 'section' && v.cross !== 'revolved' && views[v.id]?.trace) traceLine(views[v.id].trace, v.letter);
  // MW.752: a revolved section has no letters: its center line along the cut, and a wavy break line on each side of the gap
  for (const a of revAxes) {
    const pm = maps[a.of], [from, to] = a.ends.map((q) => pm.toSheet(q[0], q[1]));
    (cutPen || strokes.chain).segs.push([from[0], from[1], to[0], to[1]]);
  }
  for (const [of, list] of revMask) {
    const pm = maps[of];
    for (const m of list) for (const { p, t: ts, w } of m.ends) {
      const n = 24, at = (i) => { const k = ts[0] + (ts[1] - ts[0]) * i / n, off = w + 0.45 * Math.sin(Math.PI * 4 * i / n) / pm.s; return [p.along[0] * k + p.across[0] * off, p.along[1] * k + p.across[1] * off]; };
      for (const g of pm.split(Array.from({ length: n }, (_, i) => [...at(i), ...at(i + 1)]))) strokes.thin.segs.push([...pm.toSheet(g[0], g[1]), ...pm.toSheet(g[2], g[3])]);
    }
  }
  // the edge an auxiliary view looks square to: an arrow toward it, with the view's letter
  for (const v of drawing.views || []) {
    if (v.type !== 'aux' || v.face || !maps[v.of] || !views[v.id]) continue;
    const pm = maps[v.of], n = foldSide(drawing, v.id);
    // a little off the middle of the edge, clear of an overall dimension's figure
    const c = pm.toSheet(v.edge[0][0] + (v.edge[1][0] - v.edge[0][0]) * 0.22, v.edge[0][1] + (v.edge[1][1] - v.edge[0][1]) * 0.22);
    const tip = [c[0] + n[0] * 1.5, c[1] + n[1] * 1.5], tail = [c[0] + n[0] * 10, c[1] + n[1] * 10];
    strokes.thin.segs.push([tail[0], tail[1], tip[0], tip[1]]);
    arrow(fills, tip, [-n[0], -n[1]]);
    texts.push({ x: tail[0] + n[0] * 3 * lk, y: tail[1] + n[1] * 3 * lk - 1.2 * lk, size: lh, text: v.letter, anchor: 'middle', bold: true });
  }

  // MW.654: the dimension text height; arrows grow with it, and the overall dimensions stand further off a view for a taller figure
  const th = drawing.textHeight || 3.5, ak = th / 3.5, off = Math.max(0, th - 3.5);
  // MW.256: figures that are a rounded fraction, with their place on the sheet (the sheet view shows the exact size on hover)
  const rounded = [];
  function keepRounded(v, x, y, upright) {
    const r = SU && DU.roundedFrom(v, SU);
    if (!r) return;
    const half = textWidth(len(v), th) / 2 + 0.8;
    rounded.push({ ...r, text: len(v), box: upright ? [x - th, y - half, x + 1, y + half] : [x - half, y - 1, x + half, y + th] });
  }
  // overall dimensions: width and height on the front view, depth on the top view
  // MW.385: level figures stand in a break of the line (too short a line stays whole and carries the figure above)
  // MW.1725: the overall and hole dimensions have no record of their own: the sheet's choice, then the drawing's
  const ownEnd = resolveEnd(undefined, null, sheetDef, drawing);
  const endAt = (at, dir, k) => putEnd(fills, strokes.thin.segs, ownEnd, at, dir, { L: 3 * k, w: 0.9 * k });
  const dimH = (xa, xb, y, yRef, value) => {
    const half = textWidth(value, th) / 2 + ak, brk = rules.level && xb - xa > 2 * half + 6 * ak, mid = (xa + xb) / 2;
    strokes.thin.segs.push([xa, yRef, xa, y - 2], [xb, yRef, xb, y - 2], ...(brk ? [[xa, y, mid - half, y], [mid + half, y, xb, y]] : [[xa, y, xb, y]]));
    endAt([xa, y], [-1, 0], ak); endAt([xb, y], [1, 0], ak);
    texts.push({ x: mid, y: brk ? y - 0.36 * th : y + 1.2 * ak, size: th, text: value, anchor: 'middle' });
  };
  const dimV = (ya, yb, x, xRef, value) => {
    const half = th / 2 + 0.6 * ak, brk = rules.level && yb - ya > 2 * half + 6 * ak;
    let mid = (ya + yb) / 2;
    if (brk) {   // a level figure slides along its line, clear of a cutting line or center line that crosses there
      const wide = textWidth(value, th) / 2 + ak;
      const busy = (y) => [...Object.values(strokes), ...extra, cutPen].some((p) => p?.segs.some((g) => Math.abs(g[1] - g[3]) < 1e-6 && Math.abs(g[1] - y) < half && Math.max(g[0], g[2]) > x - wide && Math.min(g[0], g[2]) < x + wide));
      mid = [0.5, 0.3, 0.7].map((f) => ya + (yb - ya) * f).find((y) => !busy(y)) ?? mid;
    }
    strokes.thin.segs.push([xRef, ya, x - 2, ya], [xRef, yb, x - 2, yb], ...(brk ? [[x, ya, x, mid - half], [x, mid + half, x, yb]] : [[x, ya, x, yb]]));
    endAt([x, ya], [0, -1], ak); endAt([x, yb], [0, 1], ak);
    texts.push(rules.level ? { x: brk ? x : x - 1.2 * ak - textWidth(value, th) / 2, y: mid - 0.36 * th, size: th, text: value, anchor: 'middle' }
      : { x: x - 1.2 * ak, y: mid, size: th, text: value, anchor: 'middle', rot: 90 });
  };
  for (const [k, m] of drawing.noOverall ? [] : Object.entries(maps)) if (roleOf(k) === 'front') {   // a broken view is shorter on paper; the figures stay the part's true sizes (ORS4.11: can be left off)
    const F = views.front;
    const fx0 = m.x, fy0 = m.y, fx1 = fx0 + m.w, fy1 = fy0 + m.h;
    dimH(fx0, fx1, fy0 - 14 - off, fy0 - 1, len(bw(F)));
    dimV(fy0, fy1, fx0 - 8 - off, fx0 - 1, len(bh(F)));
    keepRounded(bw(F), (fx0 + fx1) / 2, fy0 - 14 - off + 1.2 * ak, false);
    keepRounded(bh(F), fx0 - 8 - off - (rules.level ? 0 : 1.2 * ak), rules.level ? texts[texts.length - 1].y : (fy0 + fy1) / 2, !rules.level);
  }
  for (const [k, m] of drawing.noOverall ? [] : Object.entries(maps)) if (roleOf(k) === 'top') {
    const tx0 = m.x, ty0 = m.y, ty1 = ty0 + m.h;
    dimV(ty0, ty1, tx0 - 8 - off, tx0 - 1, len(bh(views.top)));
    keepRounded(bh(views.top), tx0 - 8 - off - (rules.level ? 0 : 1.2 * ak), rules.level ? texts[texts.length - 1].y : (ty0 + ty1) / 2, !rules.level);
  }
  // annotations (GD&T, datums, surface finish) attached to points of the views
  const notes = [];
  const hid = bodyHideTest(drawing, model), bodyHidden = [];   // MW.1580: what sits on a body its view leaves out
  const hung = [];   // MW.1755: frames that hang on a dimension are placed after the dimensions
  for (const n of drawing.notes || []) {
    if (!onSheet(n.view)) continue;
    const m = maps[n.view];
    if (n.dim !== undefined && m && annotate) { hung.push(n); continue; }
    if (m && n.ref && hid.ref(n.view, n.ref)) { bodyHidden.push({ id: n.id, view: n.view, kind: 'symbol' }); continue; }
    if (!m || !annotate) { notes.push({ id: n.id, missing: true }); continue; }
    const onPaper = n.kind === 'edge' && n.general;   // MW.726: the general edge symbol stands on the sheet, whatever the view does
    const held = onPaper ? {} : noteAt(n, model, m);   // ORS4.15: a symbol placed on an edge moves with it
    const anchor = onPaper ? [0, 0] : m.toSheet(held.at[0], held.at[1]);
    const g = annotate(n, anchor, { sheet: sheetDef, drawing });   // MW.1725
    const ink = n.color ? { color: n.color } : null;   // MW.178
    for (const st of g.strokes) extra.push({ width: st.width, dash: st.dash || null, segs: st.segs, ...ink });
    fills.push(...(ink ? g.fills.map((q) => ({ ...q, ...ink })) : g.fills));
    texts.push(...(ink ? g.texts.map((q) => ({ ...q, ...ink })) : g.texts));
    notes.push({ id: n.id, kind: n.kind, box: g.box, anchor, place: [anchor[0] + n.off[0], anchor[1] + n.off[1]], ...(held.lost ? { lost: true } : {}) });
  }
  const tt = drawing.title || {};
  const d = date instanceof Date ? date : new Date(date);
  // 0.17 ORS4.39: with nothing typed for the drawing, the part's own Part number and Revision properties are used
  const ownRev = !asm && model?.part ? fieldsOf(model.part).find((f) => f.kind !== 'yesno' && f.name.toLowerCase() === 'revision') : null;
  const number = tt.number || (!asm && model?.part ? standardText(model.part, 'number').slice(0, 40) : '');
  const rev = tt.rev || (revs.length ? revs[revs.length - 1].rev : '') || (ownRev ? valueTextOf(model.part, ownRev).slice(0, 8) : '');
  const sheetNo = sheets.indexOf(sheetDef) + 1;
  const matText = tt.material || material || '';   // MW.464: typed over the part's own
  const massCell = tt.mass || massText(mass, { inch: DU.isInch(SU) || SU?.unit === 'ft' });
  // MW.1021: the values and codes a border, a note and a table cell may show; an assembly drawing has the title values and {mass} only
  const codes = drawingValues({ name, tt: { ...tt, number }, date: d, scale: scaleLabel(scale), sheet: t('draw.tb.sheet_of', { n: sheetNo, of: sheets.length }), size: paperName(sheetKey), material: matText, revision: rev, mass: massCell, model: asm ? null : model, units: SU });
  // ORS4.13 / ORS4.14: notes, leaders, tables, hatch, pictures, free lines, revision tags, balloons and the assembly's parts list
  const added = composeItems(drawing, { maps, sheetId: sheetDef.id, sheetOfRef: (s) => (sheets.some((q) => q.id === s) ? s : 's1'), sheetOfView: (v) => viewSheet(drawing, v), model, fill: codes.fill, paper: [W, H], asm: asm ? { ...asm, nextRev: nextRevision(revs) } : null, partsFloor: fm.y0 + tbH, partsCorner: [fm.x1, fm.y1] });
  extra.push(...added.strokes);
  // MW.1051: the pictures of shaded views, under the lines and under the added pictures; the corners go through the same map the lines do
  const shadeImages = [];
  for (const k of Object.keys(maps)) {
    if (!shadeOf(drawing, k)) continue;
    const q = shadePic(k);
    if (!q) { shadeMissing.push(k); continue; }
    const a = maps[k].toSheet(q.box[0], q.box[1]), b = maps[k].toSheet(q.box[2], q.box[3]);
    shadeImages.push({ id: 'shade:' + k, shade: true, view: k, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]), data: q.data });
  }
  fills.push(...added.fills);
  texts.push(...added.texts);
  if (!asm && nextRevision(revs) !== null) for (const it of added.items) if (it.pending) it.text = nextRevision(revs);
  // ORS4.11: dimensions, hole callouts, center marks and center lines
  let dims = [], marks = [], ordinates = [];
  const held = model || asm?.dims;   // MW.1433: what the dimensions hold on to
  if (held && (drawing.dims?.length || drawing.marks?.length || drawing.ordinates?.length)) {
    if (data.flat && !data.flatSegs) data.flatSegs = flatSegments(data.flat);
    if (data.flat && !data.flatParts) data.flatParts = flatPartsOf(data.flat);   // MW.1109: its circles, arcs and straight bend lines, for dimensions
    const made = sheetDims(drawing, maps, data, held, { length: t('mw674.dim.ntl'), angle: t('mw674.dim.nta') }, sheetDef);
    strokes.thin.segs.push(...made.thin);
    for (const [color, segs] of made.colored || []) extra.push({ width: strokes.thin.width, dash: null, segs, color });   // MW.178
    centerPen.push(...made.chain);
    if (made.round.length) extra.push({ width: strokes.chain.width, dash: [...(drawing.centers?.pattern || strokes.chain.dash)], segs: made.round, run: true });   // MW.165: bolt circles
    fills.push(...made.fills);
    texts.push(...made.texts);
    dims = made.items; marks = made.marks;
    bodyHidden.push(...made.bodyHidden);
    // MW.1755: tolerance frames on dimensions, under their figures; hidden with the dimension
    for (const p of placeFrames(hung, dims, annotate, { sheet: sheetDef, drawing })) {
      const ink = p.note.color ? { color: p.note.color } : null;
      for (const st of p.strokes) extra.push({ width: st.width, dash: st.dash || null, segs: st.segs, ...ink });
      fills.push(...(ink ? p.fills.map((q) => ({ ...q, ...ink })) : p.fills));
      texts.push(...(ink ? p.texts.map((q) => ({ ...q, ...ink })) : p.texts));
      notes.push(p.entry);
    }
    for (const n of hung) if (made.bodyHidden.some((q) => q.kind === 'dim' && q.id === n.dim)) bodyHidden.push({ id: n.id, view: n.view, kind: 'symbol' });
    const ord = sheetOrdinates(drawing, maps, data, held);   // MW.188
    strokes.thin.segs.push(...ord.thin);
    for (const [color, segs] of ord.colored) extra.push({ width: strokes.thin.width, dash: null, segs, color });
    texts.push(...ord.texts);
    ordinates = ord.items;
    bodyHidden.push(...(ord.bodyHidden || []));
    // MW.1244: the boxes of basic dimensions: thin closed polylines of their own, in the dimensions' colors
    for (const boxes of [made.boxes, ord.boxes]) for (const [color, segs] of boxes) extra.push({ width: strokes.thin.width, dash: null, segs, run: true, boxes: true, ...(color ? { color } : {}) });
    const ordFigures = ordinates.flatMap((q) => q.numbers.map((n) => ({ view: q.view, box: n.box })));
    for (const [k, word] of viewNames) {
      const m = maps[k], half = textWidth(word.text, word.size) / 2 + 1;
      const below = [...dims, ...ordFigures].filter((q) => q.view === k && q.box && q.box[1] < m.y);
      for (let n = 0; n < 12; n++) {
        const hit = below.find((q) => q.box[0] < word.x + half && q.box[2] > word.x - half && q.box[1] < word.y + word.size && q.box[3] > word.y - 1.5);
        if (!hit) break;
        word.y = hit.box[1] - word.size - 1.6;
      }
      // MW.724: a name stepped below a dimension is picked where its text is, and a drag starts from there
      const lv = viewLabels.find((q) => q.view === k), was = lv.box[1] + 0.8 * lk, dy = word.y - was;
      if (Math.abs(dy) > 1e-9) { lv.box = [lv.box[0], lv.box[1] + dy, lv.box[2], lv.box[3] + dy]; lv.rest = [0, (lv.rest?.[1] || 0) + dy]; }
    }
  }
  // the hole table: tags beside each hole on its view, the origin they are measured from, and the table (0.4 P23)
  let holeTable = null;
  if (HT && place.holes && maps[drawing.holeTable.view]) {
    const k = drawing.holeTable.view, b = views[k].box;
    for (const r of HT.rows) {
      const c = toSheet(k, r.u, r.v), off = r.dia / 2 * maps[k].s;
      texts.push({ x: c[0] + off * 0.75 + 1, y: c[1] + off * 0.75 + 1, size: 2.5, text: r.tag, anchor: 'start', bold: true });
    }
    const o = toSheet(k, b.u0, b.v0);
    strokes.thin.segs.push([o[0] - 3, o[1], o[0] + 3, o[1]], [o[0], o[1] - 3, o[0], o[1] + 3]);
    texts.push({ x: o[0] - 1.5, y: o[1] - 4.5, size: 2.5, text: 'X0 Y0', anchor: 'end' });   // i18n-ignore: drawing notation
    const p = place.holes, tw = HTC.reduce((a, c) => a + c, 0), th = HTR * (HT.rows.length + 1);
    const top = p.y + th;
    texts.push({ x: p.x, y: top + 2.5, size: 3, text: t('drawing.holes.title', { view: ownName(k) || t('drawing.view.' + k) }), anchor: 'start', bold: true });
    strokes.thin.segs.push([p.x, top, p.x + tw, top], [p.x, p.y, p.x + tw, p.y], [p.x, p.y, p.x, top], [p.x + tw, p.y, p.x + tw, top]);
    let xx = p.x;
    const head = [t('drawing.holes.tag'), 'X', 'Y', t('drawing.holes.size')];   // i18n-ignore: X and Y are coordinates
    HTC.forEach((w, i) => { if (i) strokes.thin.segs.push([xx, p.y, xx, top]); texts.push({ x: xx + 1.2, y: top - HTR + 1.4, size: 2.5, text: head[i], anchor: 'start', bold: true }); xx += w; });
    const gapNote = Math.max(0, ...HT.rows.map((r) => r.gap || 0));   // 0.14 MW.552: sizes are the drawn ones
    if (gapNote > 0) texts.push({ x: p.x, y: p.y - 3.5, size: 2.5, text: t('drawing.holes.gap', { gap: gapNote.toFixed(2) }), anchor: 'start' });
    HT.rows.forEach((r, i) => {
      const y = top - HTR * (i + 2);
      strokes.thin.segs.push([p.x, y + HTR, p.x + tw, y + HTR]);
      const cells = [r.tag, len(r.x), len(r.y), r.size];
      let x2 = p.x;
      cells.forEach((v, c) => { texts.push({ x: x2 + 1.2, y: y + 1.4, size: 2.5, text: fitText(String(v), HTC[c] - 2.4, 2.5), anchor: 'start' }); x2 += HTC[c]; });
    });
    holeTable = { view: k, rows: HT.rows.map(({ tag, x, y, size, dia, depth }) => ({ tag, x, y, size, dia, depth })), skipped: HT.skipped };
  } else if (drawing.holeTable && !holes && isFirst) omitted.push('holes');
  // 0.8 EG.20 (part_PART_3): hole dimensions — on the main view that sees the most holes end-on: a centre mark on each, one callout per size
  // ("n× ⌀ …" with a leader to the first), and ordinate positions from the view's lower-left corner (X below the view, Y to its left)
  let holeDims = null;
  if (drawing.holeDims && holes && holes.length) {
    const cand = ['front', 'top', 'right'].filter((k) => views[k] && !layoutOf(drawing, k).hidden).map((k) => ({ k, rows: holeTableRows(holes, k, views[k].box, SU && len).rows })).sort((a, b) => b.rows.length - a.rows.length)[0];
    if (cand && cand.rows.length && maps[cand.k]) {
      const k = cand.k, b = views[k].box, s = maps[k].s, o = toSheet(k, b.u0, b.v0), x1 = toSheet(k, b.u1, b.v0)[0], y1 = toSheet(k, b.u0, b.v1)[1];
      const groups = new Map();
      for (const r of cand.rows) { const key = r.dia.toFixed(6) + '|' + r.size; (groups.get(key) || groups.set(key, []).get(key)).push(r); }
      for (const r of cand.rows) { const c = toSheet(k, r.u, r.v), m = drawing.centers?.past !== undefined ? r.dia / 2 * s + drawing.centers.past : Math.max(1.5, r.dia / 2 * s + 1.5); centerPen.push([c[0] - m, c[1], c[0] + m, c[1]], [c[0], c[1] - m, c[0], c[1] + m]); }
      let gi = 0;
      for (const rows of groups.values()) {
        const r = rows[0], c = toSheet(k, r.u, r.v), rr = r.dia / 2 * s, dir = [Math.SQRT1_2, Math.SQRT1_2], start = [c[0] + dir[0] * rr, c[1] + dir[1] * rr];
        const end = [start[0] + 8 + 3 * gi, start[1] + 8 + 3 * gi], [first, ...under] = r.lines || [r.size], label = (rows.length > 1 ? rows.length + '× ' : '') + styled(first);
        strokes.thin.segs.push([start[0], start[1], end[0], end[1]], [end[0], end[1], end[0] + Math.max(...[label, ...under.map(styled)].map((s) => textWidth(s, 3))) + 2, end[1]]);
        putEnd(fills, strokes.thin.segs, resolveEnd(undefined, null, sheetDef, drawing), start, [-dir[0], -dir[1]], { L: 3, w: 0.9 });   // MW.1725
        texts.push({ x: end[0] + 1, y: end[1] + 1, size: 3, text: label, anchor: 'start' });
        under.forEach((s, i) => texts.push({ x: end[0] + 1, y: end[1] - 3.6 * (i + 1), size: 3, text: styled(s), anchor: 'start' }));
        gi++;
      }
      const places = SU ? 6 : 2;   // MW.256: converted from the unrounded millimeters
      const xs = [...new Set(cand.rows.map((r) => +r.x.toFixed(places)))].sort((a, b) => a - b), ys = [...new Set(cand.rows.map((r) => +r.y.toFixed(places)))].sort((a, b) => a - b);
      const yb = o[1] - (k === 'front' ? 24 : 10), xl = o[0] - (k === 'front' || k === 'top' ? 18 : 8);
      strokes.thin.segs.push([o[0], o[1] - 1, o[0], yb + 2]);
      texts.push({ x: o[0], y: yb - 3.5, size: drawing.textHeight || 2.5, text: '0', anchor: 'middle', rot: 90 });
      for (const x of xs) { const sx = toSheet(k, b.u0 + x, b.v0)[0]; strokes.thin.segs.push([sx, o[1] - 1, sx, yb + 2]); texts.push({ x: sx, y: yb - 3.5, size: drawing.textHeight || 2.5, text: len(x), anchor: 'middle', rot: 90 }); }
      strokes.thin.segs.push([o[0] - 1, o[1], xl + 2, o[1]]);
      texts.push({ x: xl - 1, y: o[1] - 1, size: drawing.textHeight || 2.5, text: '0', anchor: 'end' });
      for (const y of ys) { const sy = toSheet(k, b.u0, b.v0 + y)[1]; strokes.thin.segs.push([o[0] - 1, sy, xl + 2, sy]); texts.push({ x: xl - 1, y: sy - 1, size: drawing.textHeight || 2.5, text: len(y), anchor: 'end' }); }
      holeDims = { view: k, holes: cand.rows.length, sizes: groups.size, xs, ys, box: [o[0], o[1], x1, y1] };
    }
  } else if (drawing.holeDims && !holes && isFirst) omitted.push('holes');
  // border, title block (ISO 7200-style cells) and the revision block (top right)
  const rect = (x, y, w, h, layer) => strokes[layer].segs.push([x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]);
  // MW.663: the person's own border and title block takes the built-in frame's and title block's place on a sheet of its shape
  const ftW = Math.min(180, fm.w), bx = fm.x1 - ftW, by = fm.y0;
  const fit = ftW / 180;   // a narrow sheet (ANSI A upright is still wide enough; this keeps any other inside the border)
  const cellsRow = (list) => list.map(([w, ...rest]) => [w * fit, ...rest]);
  const stateWord = statusWord(drawing.status);
  // rows from the top: title + company (14) · number, revision, material (9) · drawn, checked, approved, date (9) · scale, size, notes (8)
  const lastRow = [[25, t('drawing.tb.scale'), scaleLabel(scale), 3.5, true], [30, t('drawing.tb.size'), paperName(sheetKey), 3.5],
    ...(sheets.length > 1 ? [[22, t('draw.tb.sheet'), t('draw.tb.sheet_of', { n: sheetNo, of: sheets.length }), 3.5], [103, null, null]] : [[125, null, null]])];
  const cw = cellWidths(!!stateWord);
  const rows = [[14, cellsRow([[120, t('drawing.tb.title'), tt.title || name, 5, true], [60, t('drawing.tb.company'), tt.company || '', 3]])],
    [9, cellsRow([[60, t('drawing.tb.number'), number, 3.5, true], [20, t('drawing.tb.rev'), rev, 3.5, true],
      ...(stateWord ? [[40, t('draw.maturity.cell'), stateWord, 3.5, true]] : []), [cw.material, t('drawing.tb.material'), matText, 3], [cw.mass, t('drawing.tb.mass'), massCell, 3]])],   // MW.131: Status beside Rev. MW.464: Mass beside Material (60 → 38 + 22, 100 → 70 + 30)
    [9, cellsRow([[45, t('drawing.tb.drawn'), tt.drawnBy || '', 3], [45, t('drawing.tb.checked'), tt.checkedBy || '', 3], [45, t('drawing.tb.approved'), tt.approvedBy || '', 3], [45, t('drawing.tb.date'), tt.date || d.toISOString().slice(0, 10), 3]])],
    [8, cellsRow(lastRow)]];
  const own = drawing.border ? placeBorder(drawing.border, W, H, codes.values, codes.lookup) : null;
  if (own) { strokes.border.segs.push(...own.heavy); strokes.thin.segs.push(...own.thin); texts.push(...own.texts); }
  else { rect(fm.x0, fm.y0, fm.w, fm.h, 'border'); rect(bx, by, ftW, tbH, 'border'); }
  let ry = by + tbH;
  const cells = {}, logos = [];
  (own ? [] : rows).forEach(([h, cs], ri) => {
    ry -= h;
    if (ri) strokes.thin.segs.push([bx, ry + h, bx + ftW, ry + h]);
    let cx = bx;
    cs.forEach(([w, label, value, size, bold], ci) => {
      if (ci) strokes.thin.segs.push([cx, ry, cx, ry + h]);
      if (label) {
        texts.push({ x: cx + 1.5, y: ry + h - 2.6, size: 2, text: label, anchor: 'start' });
        const taken = tt.logo && label === t('drawing.tb.company') ? logoBox(tt.logo, w, h) : null;   // ORS4.42
        if (taken) logos.push({ id: 'logo', x: cx + w - taken[0] - 1, y: ry + (h - taken[1]) / 2, w: taken[0], h: taken[1], data: tt.logo.data });
        if (value) texts.push({ x: cx + 1.5, y: ry + 1.6, size, text: fitText(String(value), (w - 3 - (taken ? taken[0] + 1 : 0)) * (bold ? 0.9 : 1), size), anchor: 'start', bold: !!bold });   // bold runs ~10 % wider
        cells[label] = { x: cx, y: ry, w, h };
      }
      cx += w;
    });
  });
  // MW.131: the status's date at the right of its cell's label line
  const stateCell = stateWord && cells[t('draw.maturity.cell')];
  if (stateCell && drawing.status.date) texts.push({ x: stateCell.x + stateCell.w - 1.5, y: stateCell.y + stateCell.h - 2.6, size: 2, text: drawing.status.date, anchor: 'end' });
  // the last cell: units, projection, kernel, and the notice the LGPL arrangement asks for
  // MW.663: with an own border these two notices go along the foot of the paper, under the frame
  const used8 = (sheets.length > 1 ? 77 : 55) * fit;
  const nx = own ? margin : bx + used8 + 1.5, nw = own ? W - 2 * margin : ftW - used8 - 3;
  texts.push({ x: nx, y: own ? 3.4 : by + 4.6, size: 2, text: fitText((SU ? t('draw.units.tb', { units: t('draw.units.tb.' + SU.unit + (SU.dual ? '_dual' : ''), SU.unit === 'own' ? { name: SU.name, mark: SU.mark, mm: SU.mm } : undefined), projection: t(first ? 'draw.units.tb.first' : 'draw.units.tb.third') }) : t(first ? 'draw.tb.units_first' : 'drawing.tb.units')) + (data.exact ? ' ' + t('drawing.tb.exact') : ' ' + t('drawing.tb.facets')), nw, 2), anchor: 'start' });
  texts.push({ x: nx, y: own ? 0.9 : by + 1.4, size: 2, text: fitText(madeWith(false) + (data.exact ? ' ' + t('drawing.tb.occt') : ''), nw, 2), anchor: 'start' });
  // general tolerance and finish, when given: a line above the title block
  const inBorder = (k) => !!own && drawing.border.texts.some((q) => q.text.includes('{' + k + '}'));   // MW.663: not said twice
  const general = [tt.projectLine || '', tt.tolerance && !inBorder('tolerance') ? t('drawing.tb.tolerance', { v: tt.tolerance }) : '', tt.finish && !inBorder('finish') ? t('drawing.tb.finish', { v: tt.finish }) : ''].filter(Boolean);   // projectLine: the project and client of a host's export set (SC.7), on the line above the block
  const threadsY = by + tbH + 4 + (general.length ? 5 : 0);
  if (general.length) texts.push({ x: bx, y: by + tbH + 4, size: 3, text: fitText(general.join('   '), ftW, 3), anchor: 'start' });
  // tapped holes: the thread is cosmetic in the model, so its callout is a note above the title block
  if (isFirst) (data.threads || []).forEach((th, i) => texts.push({ x: bx, y: threadsY + i * 5, size: 3.5, text: (th.count > 1 ? th.count + '× ' : '') + th.callout, anchor: 'start' }));
  // revisions: newest at the bottom, header on top, in the top-right corner inside the border
  if (revs.length) {
    const rx = fm.x1 - revW, top = fm.y1, cols = revBox.cols;
    rect(rx, top - revH, revW, revH, 'border');
    const rowAt = (i) => top - 7 - 5 * (i + 1);
    strokes.thin.segs.push([rx, top - 7, rx + revW, top - 7]);
    let x = rx;
    cols.forEach(({ k, head, w }, i) => { if (i) strokes.thin.segs.push([x, top - revH, x, top]); texts.push({ x: x + 1.5, y: top - 5, size: 2.5, text: head ? fitText(head, w - 3, 2.5) : drawing.revTable ? fitText(t('drawing.rev.' + k), w - 3, 2.5) : t('drawing.rev.' + k), anchor: 'start', bold: true }); x += w; });
    revs.forEach((r, i) => {
      const y = rowAt(i);
      if (i) strokes.thin.segs.push([rx, y + 5, rx + revW, y + 5]);
      let xx = rx;
      for (const { k, w } of cols) { const v = r[k]; if (v) texts.push({ x: xx + 1.5, y: y + 1.4, size: 2.5, text: fitText(String(v), w - 3, 2.5), anchor: 'start' }); xx += w; }
    });
  }
  // which views stand where their alignment says (a projected view with no room in line is put in free space)
  for (const k of Object.keys(maps)) {
    const al = alignOf(drawing, k) && linedTo(k);
    if (!al) { maps[k].lined = false; continue; }
    const [dx, dy] = alignShift(maps[k], maps[al.to], al.axis, al.axis === 'fold' ? paperSide(k) : null);
    maps[k].lined = Math.hypot(dx, dy) < 1e-6;
  }
  const viewsOut = {}, viewBoxes = [];
  for (const k of Object.keys(maps)) {
    const m = maps[k], v = m.kind === 'detail' || m.kind === 'flat' ? null : entries.get(k).src;
    viewsOut[k] = { x: m.x, y: m.y, w: m.w, h: m.h, s: m.s, visible: v ? v.visible.length : 0, hidden: v ? (v.hidden || []).length : 0 };
    viewBoxes.push({ id: k, box: [m.x, m.y, m.x + m.w, m.y + m.h] });
  }
  // MW.131: the status stamp, kept apart from the sheet's strokes and texts (each writer gives it its colour)
  const statusStamp = composeStamp(drawing, {
    w: W, h: H, margin, frame: fm, top: revs.length ? revH : 0,
    values: { title: tt.title || name, number, rev, material: matText, company: tt.company || '', drawnBy: tt.drawnBy || '', checkedBy: tt.checkedBy || '', approvedBy: tt.approvedBy || '', date: tt.date || d.toISOString().slice(0, 10) },
    avoid: [...viewBoxes.map((v) => v.box), ...(place.holes && htBox ? [[place.holes.x, place.holes.y, place.holes.x + htBox.w, place.holes.y + htBox.h + 4]] : [])],
  });
  // MW.654: the line colors go on the pens now that every line is in them
  if (lineColors) {
    const paint = (pen, kind) => { if (lineColors[kind]) Object.assign(pen, { color: lineColors[kind], kind }); };
    paint(strokes.visible, 'visible'); paint(strokes.hidden, 'hidden'); paint(strokes.chain, 'center');
    if (ownDashes) paint(ownDashes, 'center');
    for (const pen of extra) if (pen.run && !pen.boxes) paint(pen, 'center'); else if (pen.tangent && !pen.choice) paint(pen, 'tangent');
    for (const pen of [cutPen, hatchPen]) if (pen?.segs.length) { paint(pen, 'section'); extra.push(pen); }   // a black cutting line beside colored center lines is still its own pen
  }
  return {
    ...(statusStamp ? { statusStamp } : {}),
    ...(drawing.border ? { ownBorder: own ? 'drawn' : 'shape', borderValues: { ...codes.values } } : {}),   // MW.663: 'shape' = not drawn, this sheet's proportions differ; MW.1078: what each {field} shows, for the border editor's list
    ...(lineColors ? { lineColors } : {}),
    lineChoices: Object.fromEntries(Object.entries(lineChoices).filter(([, c]) => c).map(([k, c]) => [k, { lost: c.lost }])),
    ...(editLines && maps[editLines] ? { linePieces, lineContext: choicesOf(editLines)?.ctx || null } : {}),
    w: W, h: H, paper: sheetKey, name, scale, titleCells: cells, revisions: revs.length, isoScale: place.iso ? place.iso.s : null, strokes: [...Object.values(strokes), ...(ownDashes?.segs.length ? [ownDashes] : []), ...extra], fills, texts,
    views: viewsOut, viewLines, place, maps, frame: fm, viewBoxes, viewLabels, notes, dims, marks, ordinates, bodyHidden: [...bodyHidden, ...added.bodyHidden], items: added.items, guides: added.guides, images: [...shadeImages, ...added.images, ...logos], ...(Object.keys(shadeOnly).length ? { shadeLines: Object.values(shadeOnly).filter((q) => q.segs.length) } : {}), ...(shadeMissing.length ? { shadeMissing } : {}), partsTable: added.parts, omitted, exact: !!data.exact, holeTable, holeDims,
    sheetId: sheetDef.id, sheetNumber: sheetNo, sheetCount: sheets.length, portrait: !!sheetDef.portrait, projection: first ? 'first' : 'third', ...(rounded.length ? { rounded } : {}),
  };
}

/** Width in mm of a text at a size (Helvetica widths). */
export const textWidth = (s, size) => [...String(s)].reduce((a, ch) => a + charAdvance(ch), 0) * size / 1000;

/** Text cut to a width in mm at a size (Helvetica widths), ending in "…" when cut. */
function fitText(s, w, size) {
  const width = (str) => [...str].reduce((a, ch) => a + charAdvance(ch), 0) * size / 1000;
  if (width(s) <= w) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (width(s.slice(0, m) + '…') <= w) lo = m; else hi = m - 1; }
  return s.slice(0, lo) + '…';
}

function arrow(fills, [x, y], [dx, dy], k = 1) {
  const L = 3 * k, w = 0.9 * k;
  fills.push({ pts: [[x, y], [x - dx * L - dy * w, y - dy * L + dx * w], [x - dx * L + dy * w, y - dy * L - dx * w]] });
}

// ---------------------------------------------------------------- PDF (from CadCraft's plot.js)

function num(v) {
  if (!Number.isFinite(v)) return '0';
  const s = (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

/** A string as an escaped PDF literal in WinAnsiEncoding, its width (1/1000 em), and how many characters had no glyph. */
export function winAnsi(s) {
  let str = '', width = 0, missing = 0;
  for (let ch of s) {
    ch = SUBST[ch] || ch;
    let code = ch.codePointAt(0);
    if (CP1252[ch] !== undefined) code = CP1252[ch];
    else if (code > 0xff || (code >= 0x7f && code < 0xa0) || code < 0x20) { code = 0x3f; missing++; width += 556; }
    if (code === 0x28 || code === 0x29 || code === 0x5c) str += '\\' + String.fromCharCode(code);
    else if (code >= 0x20 && code < 0x7f) str += String.fromCharCode(code);
    else str += '\\' + code.toString(8).padStart(3, '0');
    if (code !== 0x3f || ch === '?') width += charAdvance(ch);
  }
  return { str, width, missing };
}

/** One sheet, or a list of sheets (composeSheets) → one PDF with a page for each, each at its own size. */
export async function toPdf(sheetOrSheets) {
  const list = [].concat(sheetOrSheets);
  const pages = [];
  let missing = 0;
  const face = FACES[list[0]?.font] ? list[0].font : 'sans';   // MW.385: the font pick
  setFace(face);
  for (const sheet of list) {
    const page = pageContent(sheet);
    missing += page.missing;
    const content = new TextEncoder().encode(page.ops.join('\n') + '\n');
    const packed = await deflate(content);
    pages.push({ w: sheet.w, h: sheet.h, content: packed || content, flate: !!packed, images: page.images });
  }
  const italic = list.some((s) => [...(s.texts || []), ...(s.statusStamp?.texts || [])].some((t) => t.italic));
  return { bytes: assemble(pages, list[0].name, list[0].stampText, FACES[face], italic), missing };
}

/** ORS4.13: a sheet picture (a JPEG data URL) → { bytes, width, height, colors } for the PDF, or null when it is not a JPEG. */
export function jpegInfo(dataUrl) {
  let bin;
  try { bin = atob(String(dataUrl).slice(String(dataUrl).indexOf(',') + 1)); } catch { return null; }
  const b = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { bytes: b, height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8], colors: b[i + 9] };
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

function pageContent(sheet) {
  const ops = [];
  ops.push((72 / 25.4).toFixed(9) + ' 0 0 ' + (72 / 25.4).toFixed(9) + ' 0 0 cm', '0 0 0 RG 0 0 0 rg 1 J 1 j');
  const images = [];   // ORS4.13: pictures go under the lines
  for (const q of sheet.images || []) {
    const info = jpegInfo(q.data);
    if (!info || ![1, 3].includes(info.colors)) continue;
    images.push(info);
    // i18n-ignore: PDF content-stream operators
    ops.push('q ' + [q.w, 0, 0, q.h, q.x, q.y].map(num).join(' ') + ' cm /Im' + images.length + ' Do Q');
  }
  let missing = 0;
  // MW.131: the status stamp comes before the lines, so the views, dimensions and words lie over it
  const stamp = sheet.statusStamp;
  if (stamp) {
    const rgb = stamp.color.rgb.map(num).join(' ');
    ops.push('q ' + rgb + ' RG ' + rgb + ' rg ' + num(stamp.width) + ' w [] 0 d');
    for (const g of stamp.segs) ops.push(num(g[0]) + ' ' + num(g[1]) + ' m ' + num(g[2]) + ' ' + num(g[3]) + ' l S');
    for (const q of stamp.texts) missing += pdfText(ops, q, stamp.outline ? '1 Tr ' : '');
    ops.push('Q');
  }
  // MW.178: a colored stroke set, fill or word is set apart in its own q … Q, so a black sheet is written as before
  const inked = (color, op) => (color ? rgbUnit(color).map(num).join(' ') + ' ' + op : null);
  for (const s of sheet.strokes) {
    if (!s.segs.length) continue;
    if (s.color) ops.push('q ' + inked(s.color, 'RG'));
    ops.push(num(s.width) + ' w ' + (s.dash ? '[' + s.dash.map(num).join(' ') + '] 0 d' : '[] 0 d'));
    let end = null;   // MW.161: a chained pen runs on, so its dashes do too
    for (const [i, g] of s.segs.entries()) {
      ops.push(((s.tangent || s.run) && end && end[2] === g[0] && end[3] === g[1] ? '' : num(g[0]) + ' ' + num(g[1]) + ' m ') + num(g[2]) + ' ' + num(g[3]) + ' l');
      end = g;
      if (s.boxes && i % 4 === 3) { ops.push('h'); end = null; }   // MW.1244: each box a closed path
    }
    ops.push('S');
    if (s.color) ops.push('Q');
  }
  for (const f of sheet.fills) {
    if (f.color) ops.push('q ' + inked(f.color, 'rg'));
    ops.push(f.pts.map((p, i) => num(p[0]) + ' ' + num(p[1]) + (i ? ' l' : ' m')).join(' ') + ' h f');
    if (f.color) ops.push('Q');
  }
  for (const q of sheet.texts) {
    if (q.color) ops.push('q ' + inked(q.color, 'rg'));
    missing += pdfText(ops, q);
    if (q.color) ops.push('Q');
  }
  return { ops, missing, images };
}

/** One text of a sheet as a PDF text object → how many of its characters had no glyph. mode: a text rendering mode ('1 Tr ' = outline). */
function pdfText(ops, t, mode = '') {
  const enc = winAnsi(t.text);
  const w = enc.width / 1000 * t.size;
  const dx = t.anchor === 'middle' ? -w / 2 : t.anchor === 'end' ? -w : 0;
  const r = (t.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const x = t.x + dx * c, y = t.y + dx * s;
  // i18n-ignore: PDF content stream
  ops.push('BT ' + mode + '/' + (t.italic ? (t.bold ? 'F4' : 'F3') : t.bold ? 'F2' : 'F1') + ' 1 Tf ' + [t.size * c, t.size * s, -t.size * s, t.size * c, x, y].map(num).join(' ') + ' Tm (' + enc.str + ') Tj ET');
  return enc.missing;
}

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

function assemble(pages, title, stampText, fontFace = FACES.sans, italic = false) {
  const enc = new TextEncoder();
  const parts = [], offsets = [];
  let size = 0;
  const push = (b) => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); size += u.length; };
  const obj = (n, body) => { offsets[n] = size; push(n + ' 0 obj\n'); for (const b of [].concat(body)) push(b); push('\nendobj\n'); };
  const pt = (mm) => num(mm * 72 / 25.4);
  const now = new Date(), pad = (x) => String(x).padStart(2, '0');
  const date = 'D:' + now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
  push('%PDF-1.4\n');
  push(Uint8Array.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  // objects 1-7: catalog, page tree, first page and its content, fonts, info; MW.1282: 8 and 9 are the two slanted faces, only when
  // a word is italic; each further page adds a page and a content object
  const free = italic ? 10 : 8;   // the first object number after the fixed ones
  const ids = pages.map((_, i) => (i ? [free + 2 * (i - 1), free + 1 + 2 * (i - 1)] : [3, 4]));
  obj(2, '<< /Type /Pages /Kids [' + ids.map(([p]) => p + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
  let nextImage = free + 2 * (pages.length - 1);   // ORS4.13: picture objects come after the last page's
  const imageStart = pages.map((q) => { const at = nextImage; nextImage += q.images?.length || 0; return at; });
  const page = (i) => {
    const q = pages[i], [pageId, contentId] = ids[i];
    const xo = q.images?.length ? ' /XObject << ' + q.images.map((_, k) => '/Im' + (k + 1) + ' ' + (imageStart[i] + k) + ' 0 R').join(' ') + ' >>' : '';
    obj(pageId, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pt(q.w) + ' ' + pt(q.h) + '] /Resources << /Font << /F1 5 0 R /F2 7 0 R' + (italic ? ' /F3 8 0 R /F4 9 0 R' : '') + ' >>' + xo + ' >> /Contents ' + contentId + ' 0 R >>');
    obj(contentId, ['<< /Length ' + q.content.length + (q.flate ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n', q.content, '\nendstream']);
  };
  page(0);
  obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /' + fontFace.pdf + ' /Encoding /WinAnsiEncoding >>');
  obj(6, '<< /Title (' + winAnsi(String(title || '')).str + ') /Producer (PartCraft) /Creator (PartCraft)' + (stampText && /^CCSTAMP1:[A-Za-z0-9_-]+$/.test(stampText) ? ' /Subject (' + stampText + ')' : '') + ' /CreationDate (' + date + ') >>');   // 0.14 MW.304: Subject holds the stamp of the part this was made from
  obj(7, '<< /Type /Font /Subtype /Type1 /BaseFont /' + fontFace.pdfBold + ' /Encoding /WinAnsiEncoding >>');
  if (italic) [fontFace.pdfItalic, fontFace.pdfBoldItalic].forEach((name, i) => obj(8 + i, '<< /Type /Font /Subtype /Type1 /BaseFont /' + name + ' /Encoding /WinAnsiEncoding >>'));
  for (let i = 1; i < pages.length; i++) page(i);
  pages.forEach((q, i) => (q.images || []).forEach((im, k) => obj(imageStart[i] + k, ['<< /Type /XObject /Subtype /Image /Width ' + im.width + ' /Height ' + im.height + ' /ColorSpace /' + (im.colors === 1 ? 'DeviceGray' : 'DeviceRGB') + ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n', im.bytes, '\nendstream'])));
  const xref = size;
  const count = offsets.length;
  push('xref\n0 ' + count + '\n0000000000 65535 f \n' + offsets.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  push('trailer\n<< /Size ' + count + ' /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
