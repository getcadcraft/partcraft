/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad.js — a KiCad board (.kicad_pcb) as a PartCraft part, so an enclosure can be designed around it (0.8 SU.897, owner 2026-10-29:
 * "a box per part with an editable height is enough for 0.8"). DOM-free; tools/partcraft-test/test-kicad.mjs drives it in Node.
 * Clean room: written from KiCad's published file-format documentation (S-expression board format); no KiCad code or library is
 * read or linked, and nothing is written back to KiCad. Units are mm.
 *
 *   parseSexp(text)       → the tree: arrays of atoms (strings; a quoted string is { s } so a name never reads as a keyword)
 *   readBoard(text, { M }) → also stack [{ name, type, thickness, color }], tCopper, tMask, tBoard (MW.1345); with M (manifold-3d) copper { F, B } and
 *                             mask { F: openings, B } as closed contours (holes wound the other way), joined, and vias (kicad-layers.js)
 *   readBoard(text)       → { thickness, loops [[ [x, y] … ] closed outlines, Y up], holes [{ x, y, d, plated, slot }],
 *                             parts [{ ref, footprint, side 'F'|'B', box [[x, y] × 4], size [w, d], model, height }], notes [string] }
 *   boardPart(board, o)   → a part (part.js shape): the board extruded down from the top plane, its holes cut through, and one body
 *                             per component whose height is a parameter `h_<ref>` (Parameters panel) — the guess is a placeholder
 *   importKicad(text, name) → { part, board, report: [lines] }
 *
 * Conventions (UNVERIFIED against real boards until three of them arrive, docs/community-tests/SU.897.md): KiCad's Y points down,
 * so every Y is negated once, here; a footprint's `(at x y angle)` is counter-clockwise on screen, i.e. counter-clockwise after the
 * flip. A component's box is its courtyard (F.CrtYd / B.CrtYd) when it has one, else the bounding box of its pads. KiCad stores a
 * part's height only in its 3-D model, so the height is a guess from the reference letter, said in the report. Copper, zones, nets,
 * silkscreen are not read unless the outer copper and mask layers are asked for (kicad-layers.js). A footprint's model block is read (readModel, modelPoint); the STEP files are read by kicad-models.js when the person picks them.
 */
import * as P from './part.js';
import * as S from './sketch.js';
import * as MI from './meshimport.js';
import { readStack, flatLayers, layerMeshes, maskColour, COPPER_COLOUR } from './kicad-layers.js';   // MW.1345: copper and mask as layers
import { t } from './i18n.js';

export class KicadError extends Error {}   // i18n-ignore (developer message: the importer shows the report, not this)

/** S-expression tokens → nested arrays. Strings in quotes become { s }. */
export function parseSexp(text) {
  const src = String(text).replace(/^﻿/, '');
  let i = 0;
  const n = src.length;
  const stack = [[]];
  while (i < n) {
    const c = src[i];
    // i18n-ignore-start: tokenizer assertions, developer text (the importer shows the report)
    if (c === '(') { const a = []; stack[stack.length - 1].push(a); stack.push(a); i++; if (stack.length > 200) throw new KicadError('nested too deeply'); }
    else if (c === ')') { if (stack.length < 2) throw new KicadError('unbalanced ")"'); stack.pop(); i++; }
    else if (c === '"') {
      let s = ''; i++;
      while (i < n && src[i] !== '"') { if (src[i] === '\\' && i + 1 < n) { i++; s += src[i] === 'n' ? '\n' : src[i]; } else s += src[i]; i++; }
      if (i >= n) throw new KicadError('unterminated string');
      i++; stack[stack.length - 1].push({ s });
    } else if (/\s/.test(c)) i++;
    else { let j = i; while (j < n && !/[\s()"]/.test(src[j])) j++; stack[stack.length - 1].push(src.slice(i, j)); i = j; }
  }
  if (stack.length !== 1) throw new KicadError('unbalanced "("');   // i18n-ignore-end
  return stack[0];
}

const txt = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x.s : x);
const kids = (node, key) => node.filter((x) => Array.isArray(x) && txt(x[0]) === key);
const kid = (node, key) => kids(node, key)[0] || null;
const num = (x, d = 0) => { const v = parseFloat(txt(x)); return Number.isFinite(v) ? v : d; };
const xy = (node) => (node ? [num(node[1]), num(node[2])] : null);
const rad = (deg) => deg * Math.PI / 180;

/** Height guesses by reference letters (mm). Placeholders: the person edits them. */
const HEIGHTS = [[/^(R|RN|FB|F|D|LED)$/, 1], [/^(C|CP|L|Q|TP|Y|X)$/, 2.5], [/^(U|IC|IC\d*)$/, 2], [/^(J|P|CN|USB|JP)$/, 8], [/^(SW|S|BT|K|RV|RLY)$/, 6]];
export function guessHeight(ref) {
  const letters = String(ref).replace(/[^A-Za-z].*$/, '').toUpperCase();
  for (const [re, h] of HEIGHTS) if (re.test(letters)) return h;
  return 3;
}

function arcPoints(c, r, a0, sweep) {
  const steps = Math.max(2, Math.ceil(Math.abs(sweep) / rad(7.5)));
  return Array.from({ length: steps + 1 }, (_, k) => { const a = a0 + sweep * k / steps; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
}
/** The arc through three points: [centre, radius, start angle, signed sweep] or null for collinear points. */
function threePoint(a, m, b) {
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-12) return null;
  const f = (p) => p[0] * p[0] + p[1] * p[1];
  const cx = (f(a) * (m[1] - b[1]) + f(m) * (b[1] - a[1]) + f(b) * (a[1] - m[1])) / d;
  const cy = (f(a) * (b[0] - m[0]) + f(m) * (a[0] - b[0]) + f(b) * (m[0] - a[0])) / d;
  const c = [cx, cy], r = Math.hypot(a[0] - cx, a[1] - cy);
  const ang = (p) => Math.atan2(p[1] - cy, p[0] - cx);
  const a0 = ang(a), am = ang(m), a1 = ang(b);
  const wrap = (v) => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = wrap(a1 - a0), mid = wrap(am - a0);
  return [c, r, a0, mid <= ccw ? ccw : ccw - 2 * Math.PI];
}

/** A true piece of the outline, kept beside its chords so the board sketch can draw it as it is (MW.1644): { type: 'line', a, b },
 *  { type: 'arc', c, r, a, b, ccw } from a to b, or { type: 'circle', c, r } (a whole circle on its own). */
const turned = (g) => (g.type === 'circle' ? g : { ...g, a: g.b, b: g.a, ...(g.type === 'arc' ? { ccw: !g.ccw } : {}) });
const reversed = (segs) => segs.slice().reverse().map(turned);

/** Closed loops from loose pieces (each a list of points and the segments they stand for), joined where ends meet within 1e-3 mm.
 *  → { loops: [points], outline: [[segment]] } in the same order. */
function chain(pieces, notes) {
  const left = pieces.map((p) => ({ pts: p.pts.slice(), segs: p.segs.slice() }));
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
  const loops = [], outline = [];
  while (left.length) {
    const cur = left.shift();
    const pts = cur.pts;
    let grew = true;
    while (grew && !near(pts[0], pts[pts.length - 1])) {
      grew = false;
      for (let k = 0; k < left.length; k++) {
        const p = left[k].pts, end = pts[pts.length - 1];
        if (near(p[0], end)) { pts.push(...p.slice(1)); cur.segs.push(...left[k].segs); }
        else if (near(p[p.length - 1], end)) { pts.push(...p.slice(0, -1).reverse()); cur.segs.push(...reversed(left[k].segs)); }
        else continue;
        left.splice(k, 1); grew = true; break;
      }
    }
    if (near(pts[0], pts[pts.length - 1]) && pts.length > 3) { loops.push(pts.slice(0, -1)); outline.push(cur.segs); }
    else notes.push(t('kicad.note.open_piece', { n: pts.length }));
  }
  return { loops, outline };
}

/** The straight pieces through a list of points. */
const lines = (pts) => pts.slice(1).map((p, i) => ({ type: 'line', a: pts[i], b: p })).filter((g) => Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1]) > 1e-9);

/** Local point → board point (Y flipped once; angle counter-clockwise after the flip). */
const place = (at, rot, p) => {
  const lx = p[0], ly = -p[1], a = rad(rot);
  return [at[0] + lx * Math.cos(a) - ly * Math.sin(a), -at[1] + lx * Math.sin(a) + ly * Math.cos(a)];
};

/** A footprint's `(model "path" (offset (xyz x y z)) (scale (xyz …)) (rotate (xyz …)))` block (0.15). The older `(at (xyz …))` is in inches, `offset` in mm.
 *  → { path, offset [mm], scale, rotate [degrees], hidden } or null when it names no path. */
export function readModel(m) {
  const path = String(txt(m[1]) || '');
  if (!path) return null;
  const v3 = (key, d) => { const n = kid(kid(m, key) || [], 'xyz'); return n ? [num(n[1], d[0]), num(n[2], d[1]), num(n[3], d[2])] : null; };
  const inch = !kid(m, 'offset') && kid(m, 'at');
  const off = v3('offset', [0, 0, 0]) || (inch ? v3('at', [0, 0, 0]).map((x) => x * 25.4) : [0, 0, 0]);
  const hidden = m.some((x) => x === 'hide' || (Array.isArray(x) && txt(x[0]) === 'hide' && txt(x[1]) !== 'no'));
  return { path, offset: off, scale: v3('scale', [1, 1, 1]) || [1, 1, 1], rotate: v3('rotate', [0, 0, 0]) || [0, 0, 0], hidden };
}

/** A model point (the model file's mm, Z up) → a board point [x, y, z] (mm, Y up, z up from the top face; the board's top face is z = 0).
 *  Order: scale, then turn about X, then Y, then Z, then add the offset: all in the footprint's own 3-D frame (x right, y up the screen, z out of the
 *  board). Each angle turns clockwise looking down its axis from the positive end (KiCad's sign: UNVERIFIED on real boards, see the test log).
 *  A back-side footprint is turned over about its X axis (y, z negated), then turned by the footprint's angle and hung under the board. */
export function modelPoint(part, m, thickness, p) {
  let x = p[0] * m.scale[0], y = p[1] * m.scale[1], z = p[2] * m.scale[2];
  const [ax, ay, az] = m.rotate.map((d) => -rad(d));
  [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
  [z, x] = [z * Math.cos(ay) - x * Math.sin(ay), z * Math.sin(ay) + x * Math.cos(ay)];
  [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
  x += m.offset[0]; y += m.offset[1]; z += m.offset[2];
  const back = part.side === 'B';
  if (back) { y = -y; z = -z; }
  const a = rad(part.rot || 0);
  return [part.at[0] + x * Math.cos(a) - y * Math.sin(a), -part.at[1] + x * Math.sin(a) + y * Math.cos(a), (back ? -thickness : 0) + z];
}

export function readBoard(text, { M = null } = {}) {
  const root = parseSexp(text).find((x) => Array.isArray(x) && txt(x[0]) === 'kicad_pcb');
  if (!root) throw new KicadError(t('kicad.err.not_board'));
  const notes = [];
  const thickness = num(kid(kid(root, 'general') || [], 'thickness')?.[1], 1.6) || 1.6;
  const edge = [];
  const flip = ([x, y]) => [x, -y];
  const flipPts = (pts) => pts.map(flip);
  const straight = (pts) => { const f = flipPts(pts); edge.push({ pts: f, segs: lines(f) }); };
  // an arc in the file's own frame (centre, radius, start angle, signed sweep), from a to b; the Y flip turns its sense over
  const curve = (c, r, a0, sweep, a, b) => edge.push({ pts: flipPts(arcPoints(c, r, a0, sweep)), segs: [{ type: 'arc', c: flip(c), r, a: flip(a), b: flip(b), ccw: sweep < 0 }] });
  for (const g of root.filter(Array.isArray)) {
    const k = txt(g[0]);
    if (!['gr_line', 'gr_arc', 'gr_circle', 'gr_rect', 'gr_poly'].includes(k)) continue;
    const layer = txt(kid(g, 'layer')?.[1]);
    if (layer !== 'Edge.Cuts') continue;
    const s = xy(kid(g, 'start')), e = xy(kid(g, 'end')), m = xy(kid(g, 'mid')), c = xy(kid(g, 'center'));
    if (k === 'gr_line' && s && e) straight([s, e]);
    else if (k === 'gr_rect' && s && e) straight([s, [e[0], s[1]], e, [s[0], e[1]], s]);
    else if (k === 'gr_circle' && c && e) { const r = Math.hypot(e[0] - c[0], e[1] - c[1]); if (r > 1e-6) edge.push({ pts: flipPts(arcPoints([c[0], c[1]], r, 0, 2 * Math.PI)), segs: [{ type: 'circle', c: flip(c), r }] }); }
    else if (k === 'gr_poly') { const pts = (kid(kid(g, 'pts') || [], 'xy') ? kids(kid(g, 'pts'), 'xy').map(xy) : []); if (pts.length > 2) straight([...pts, pts[0]]); }
    else if (k === 'gr_arc' && s && e) {
      if (m) { const a = threePoint(s, m, e); if (a) curve(a[0], a[1], a[2], a[3], s, e); else straight([s, e]); }
      else {   // the old spelling: start is the centre, end the arc's first point, turned by `angle`
        const ang = num(kid(g, 'angle')?.[1]); const r = Math.hypot(e[0] - s[0], e[1] - s[1]); const a0 = Math.atan2(e[1] - s[1], e[0] - s[0]);
        const last = [s[0] + r * Math.cos(a0 + rad(ang)), s[1] + r * Math.sin(a0 + rad(ang))];
        if (r > 1e-6 && Math.abs(ang) > 1e-6 && Math.abs(ang) < 360) curve(s, r, a0, rad(ang), e, last);
        else edge.push({ pts: flipPts(arcPoints(s, r, a0, rad(ang))), segs: r > 1e-6 && Math.abs(ang) >= 360 ? [{ type: 'circle', c: flip(s), r }] : [] });
        notes.push(t('kicad.note.old_arc'));
      }
    }
  }
  const { loops, outline } = chain(edge, notes);
  if (!loops.length) notes.push(t('kicad.note.no_outline'));
  const holes = [], parts = [];
  const seen = new Set();
  for (const f of root.filter(Array.isArray)) {
    const k = txt(f[0]);
    if (k !== 'footprint' && k !== 'module') continue;
    const at = kid(f, 'at') ? [num(kid(f, 'at')[1]), num(kid(f, 'at')[2])] : [0, 0];
    const rot = num(kid(f, 'at')?.[3]);
    const side = /^B\./.test(txt(kid(f, 'layer')?.[1]) || '') ? 'B' : 'F';
    let ref = '';
    for (const p of kids(f, 'property')) if (txt(p[1]) === 'Reference') ref = String(txt(p[2]) || '');
    if (!ref) for (const t of kids(f, 'fp_text')) if (txt(t[1]) === 'reference') ref = String(txt(t[2]) || '');
    if (!ref) ref = 'part' + (parts.length + 1);
    const local = [];
    const court = [];
    let pads = 0, npPads = 0;
    for (const g of f.filter(Array.isArray)) {
      const gk = txt(g[0]);
      const layer = txt(kid(g, 'layer')?.[1]) || '';
      if (/CrtYd/.test(layer)) {
        if (gk === 'fp_line' || gk === 'fp_rect') { const s = xy(kid(g, 'start')), e = xy(kid(g, 'end')); if (s && e) court.push(s, e); }
        else if (gk === 'fp_circle') { const c = xy(kid(g, 'center')), e = xy(kid(g, 'end')); if (c && e) { const r = Math.hypot(e[0] - c[0], e[1] - c[1]); court.push([c[0] - r, c[1] - r], [c[0] + r, c[1] + r]); } }
        else if (gk === 'fp_poly') for (const p of kids(kid(g, 'pts') || [], 'xy')) court.push(xy(p));
      }
      if (gk === 'pad') {
        const pat = xy(kid(g, 'at')) || [0, 0], size = xy(kid(g, 'size')) || [0, 0], prot = num(kid(g, 'at')?.[3]) - rot;   // the file's pad angle holds the footprint's (MW.1345)
        const quarter = Math.abs(Math.round(prot / 90)) % 2 === 1;
        const [w, h] = quarter ? [size[1], size[0]] : size;
        local.push([pat[0] - w / 2, pat[1] - h / 2], [pat[0] + w / 2, pat[1] + h / 2]);
        const kind = txt(g[2]);
        pads++; if (kind === 'np_thru_hole') npPads++;
        const dr = kid(g, 'drill');
        if (dr && (kind === 'thru_hole' || kind === 'np_thru_hole')) {
          const oval = txt(dr[1]) === 'oval';
          const d = oval ? Math.min(num(dr[2]), num(dr[3])) : num(dr[1]);
          const slot = oval && Math.abs(num(dr[2]) - num(dr[3])) > 1e-6;
          if (d > 0) {
            const [hx, hy] = place(at, rot, pat);
            // MW.1644: an oval drill is a slot: its length, and the angle of its long axis on the board (the file's pad angle holds the footprint's)
            const long = slot ? (num(dr[2]) >= num(dr[3]) ? 0 : 90) : 0;
            holes.push({ x: hx, y: hy, d, plated: kind === 'thru_hole', slot, ...(slot ? { len: Math.max(num(dr[2]), num(dr[3])), angle: num(kid(g, 'at')?.[3]) + long } : {}) });
          }
        }
      }
    }
    if (!court.length && pads && pads === npPads) continue;   // a mounting hole: the hole is cut, nothing stands up
    const pts = court.length ? court : local;
    if (!pts.length) { notes.push(t('kicad.note.no_box', { ref })); continue; }
    const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    let name = ref, n = 2;
    while (seen.has(name)) name = ref + '_' + n++;
    seen.add(name);
    parts.push({ ref: name, footprint: String(txt(f[1]) || ''), side, box: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => place(at, rot, p)), size: [x1 - x0, y1 - y0],
      model: txt(kid(f, 'model')?.[1]) || null, models: kids(f, 'model').map(readModel).filter(Boolean), at, rot, height: guessHeight(ref), fromCourtyard: court.length > 0 });
  }
  const stack = readStack(root);
  const board = { thickness, loops, outline, holes, parts, notes, ...stack };
  if (M) Object.assign(board, flatLayers(M, root));
  return board;
}

const LAYER_NAMES = { cuF: 'kicad.layer.cu_top', cuB: 'kicad.layer.cu_bottom', maskF: 'kicad.layer.mask_top', maskFcu: 'kicad.layer.mask_top_cu', maskB: 'kicad.layer.mask_bottom', maskBcu: 'kicad.layer.mask_bottom_cu' };
const ident = (ref) => 'h_' + String(ref).replace(/[^A-Za-z0-9]/g, '_');

/** A closed polygon of lines with coincident corners. */
function polygon(sk, pts) {
  const lines = pts.map((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length]));
  for (let i = 0; i < lines.length; i++) S.addConstraint(sk, 'coincident', [lines[i].p2, lines[(i + 1) % lines.length].p1]);
}

/** MW.1644: one closed outline drawn as it is: true lines and arcs joined at their ends, or one true circle. */
function outlineLoop(sk, segs) {
  if (segs.length === 1 && segs[0].type === 'circle') { S.addCircle(sk, segs[0].c, segs[0].r); return; }
  const ends = segs.map((g) => {
    if (g.type === 'line') { const l = S.addLine(sk, g.a, g.b); return [l.p1, l.p2]; }
    const arc = S.addArc(sk, g.c, g.ccw ? g.a : g.b, g.ccw ? g.b : g.a);   // an arc runs counter-clockwise from its start
    return g.ccw ? [arc.s, arc.e] : [arc.e, arc.s];
  });
  for (let i = 0; i < ends.length; i++) S.addConstraint(sk, 'coincident', [ends[i][1], ends[(i + 1) % ends.length][0]]);
}

/** MW.1644: an oval drill: two half circles of the drill's width and the two straight sides between them. */
function slot(sk, h) {
  const a = rad(h.angle || 0), r = h.d / 2, half = (h.len - h.d) / 2;
  const u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]];
  const at = (s, q) => [h.x + u[0] * s + v[0] * q, h.y + u[1] * s + v[1] * q];
  outlineLoop(sk, [
    { type: 'line', a: at(-half, -r), b: at(half, -r) },
    { type: 'arc', c: at(half, 0), r, a: at(half, -r), b: at(half, r), ccw: true },
    { type: 'line', a: at(half, r), b: at(-half, r) },
    { type: 'arc', c: at(-half, 0), r, a: at(-half, r), b: at(-half, -r), ccw: true },
  ]);
}

/** models: Map ref → { file, mesh (meshimport.encodeMesh, already in board coordinates, Z up), solids?, fcol? } (kicad-models.js): that part is built from its model, not a box. */
export function boardPart(board, { name = 'Board', models = null, M = null, components = true } = {}) {
  if (!board.loops.length) throw new KicadError(t('kicad.err.nothing_to_build'));
  // MW.1345: board.layers = { copper, mask, meshes } (addLayers): the substrate is the dielectric alone, under the copper; parts stay on the copper top (y = 0)
  const L = board.layers && (board.layers.copper || board.layers.mask) ? board.layers : null;
  const part = P.newPart(name);
  const vars = L ? [['t_board', board.tBoard], ['t_copper', board.tCopper], ['t_mask', board.tMask]].map(([n, v]) => ({ name: n, expr: String(+v.toFixed(4)) })) : [{ name: 'board_t', expr: String(+board.thickness.toFixed(4)) }];
  const links = [];
  const TOP = { kind: 'base', name: 'top' };
  const sketch = (plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
  // with layers the via drills go through the substrate too (one that meets a pad hole is that hole already)
  const drills = L ? (board.vias || []).filter((v, i, all) => v.d > 0 && ![...board.holes, ...all.slice(0, i)].some((h) => Math.hypot(h.x - v.x, h.y - v.y) < (h.d + v.d) / 2 + 1e-3)) : [];
  const sb = sketch(TOP, (sk) => {
    board.loops.forEach((l, i) => { const segs = board.outline && board.outline[i]; if (segs && segs.length) outlineLoop(sk, segs); else polygon(sk, l); });
    for (const h of [...board.holes, ...drills]) { if (h.slot && h.len - h.d > 1e-6) slot(sk, h); else S.addCircle(sk, [h.x, h.y], h.d / 2); }
  });
  const eb = P.addFeature(part, 'extrude', { sketch: sb.id, depth: L ? board.tBoard : board.thickness, reverse: true, ...(L ? { start: 'offset', startOffset: board.tCopper } : {}) });
  links.push({ target: eb.id + '.depth', expr: L ? 't_board' : 'board_t' });
  if (L) links.push({ target: eb.id + '.startOffset', expr: 't_copper' });
  const under = { kind: 'fixed', o: [0, L ? 0 : -board.thickness, 0], n: [0, 1, 0] };
  for (const p of components ? board.parts : []) {   // MW.1644: an assembly's board part holds the board alone
    const mdl = models && models.get(p.ref);
    if (mdl) { const e = P.addFeature(part, 'import', { file: mdl.file, mesh: mdl.mesh, units: 'mm', up: 'z', op: 'add', ...(mdl.solids ? { solids: mdl.solids } : {}), ...(mdl.fcol ? { fcol: mdl.fcol } : {}) }); e.name = p.ref; continue; }
    const v = ident(p.ref);
    vars.push({ name: v, expr: String(p.height) });
    const s = sketch(p.side === 'B' ? under : TOP, (sk) => polygon(sk, p.box));
    // with layers the box reaches through the copper to the board, so it stays one solid with it; its top (and h_) are still measured from the copper
    const back = p.side === 'B', BITE = 0.001, start = L ? (back ? board.tBoard + board.tCopper - BITE : -board.tCopper - BITE) : 0;   // it bites 1 um into the board: faces that only touch are not joined
    const e = P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: L ? p.height + board.tCopper + BITE : p.height, reverse: back, ...(L ? { start: 'offset', startOffset: start } : {}) });
    e.name = p.ref;
    links.push({ target: e.id + '.depth', expr: L ? v + ' + t_copper + 0.001' : v });
    if (L) links.push({ target: e.id + '.startOffset', expr: back ? 't_board + t_copper - 0.001' : '-t_copper - 0.001' });
  }
  if (L) for (const { kind, mesh } of L.meshes) {
    const isCopper = kind.startsWith('cu');
    const f = P.addFeature(part, 'import', { file: t(LAYER_NAMES[kind]), mesh: MI.encodeMesh(mesh), units: 'mm', up: 'z', op: 'add', reference: true,
      layer: kind, layerColor: isCopper ? COPPER_COLOUR : maskColour(board.maskColor), layerCu: board.tCopper, layerMask: board.tMask, layerBoard: board.tBoard });
    f.name = t(LAYER_NAMES[kind]);
    links.push({ target: f.id + '.layerCu', expr: 't_copper' }, { target: f.id + '.layerBoard', expr: 't_board' });
    if (!isCopper) links.push({ target: f.id + '.layerMask', expr: 't_mask' });
  }
  part.params = { vars, links };
  return part;
}

/** MW.1644: the box of a part without a model as a part of its own, for a board assembly: in board coordinates, standing on the top face or
 *  hung under the back face (`thickness` below it), its height the parameter h_<ref>. */
export function boxPart(p, thickness, name = p.ref) {
  const part = P.newPart(name), v = ident(p.ref), back = p.side === 'B';
  const sk = S.newSketch();
  polygon(sk, p.box);
  const s = P.addFeature(part, 'sketch', { plane: back ? { kind: 'fixed', o: [0, -thickness, 0], n: [0, 1, 0] } : { kind: 'base', name: 'top' }, sketch: sk });
  const e = P.addFeature(part, 'extrude', { sketch: s.id, depth: p.height, reverse: back });
  e.name = p.ref;
  part.params = { vars: [{ name: v, expr: String(p.height) }], links: [{ target: e.id + '.depth', expr: v }] };
  return part;
}

/** MW.1345: make the layers of a board read with M: o = { copper, mask }. Sets board.layers (boardPart then builds them) and says what was made. */
export function addLayers(M, board, { copper = true, mask = true } = {}) {
  board.layers = copper || mask ? { copper, mask, meshes: layerMeshes(M, board, { copper, mask }) } : null;
  if (!board.layers) return [];
  const c = board.counts, mm = (v) => +v.toFixed(4);
  return [
    t('kicad.layers.report', { copper: mm(board.tCopper), mask: mm(board.tMask), board: mm(board.tBoard), total: mm(2 * (board.tCopper + board.tMask) + board.tBoard), pads: c.pads, tracks: c.tracks, vias: c.vias, bare: c.bare }),
    ...(board.defaults ? [t('kicad.layers.defaults')] : []),
    ...(c.zonesNoFill ? [t('kicad.layers.zones', { n: c.zonesNoFill })] : []),
    ...(c.customLost ? [t('kicad.layers.custom', { n: c.customLost })] : []),
    ...(c.shapeUnknown ? [t('kicad.layers.shapes', { n: c.shapeUnknown })] : []),
    ...(c.text ? [t('kicad.layers.text', { n: c.text })] : []),
  ];
}

export function importKicad(text, name = 'Board') {
  const board = readBoard(text);
  const part = boardPart(board, { name: String(name).replace(/\.kicad_pcb$/i, '') || 'Board' });
  const report = [
    t('kicad.report.summary', { thickness: board.thickness, outlines: t('kicad.report.outlines', { n: board.loops.length }), holes: board.holes.length, parts: board.parts.length }),
    'Part heights are placeholders guessed from the reference letter (KiCad keeps them only in the 3-D model): edit h_<reference> in Parameters.',
    ...(board.parts.some((p) => p.model) ? [t('kicad.note.no_models')] : []),
    ...board.notes,
  ];
  return { part, board, report };
}
