/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: layer keys and file tokens only (the words on screen are in kicad.js and the language file). */
/**
 * kicad-layers.js — the outer copper and the solder mask of a .kicad_pcb board as flat shapes and thin layers (MW.1345). DOM-free; our own design
 * from the published S-expression board format; no other program's code. Units mm, 64-bit, Y up (the file's Y is negated once, as in kicad.js).
 *
 *   readStack(root)          → { stack [{ name, type, thickness, color }], tCopper, tMask, tBoard (the dielectric part), maskColor, defaults }
 *   readShapes(root, o)      → { copper { F, B }, mask { F, B } (closed contours, counter-clockwise, to be joined), vias [{ x, y, d, size, F, B (bare) }], counts }
 *   flatLayers(M, board)     → { copper { F, B }, mask { F, B }, outlines { F, B } } joined with the 2D Boolean of manifold-3d (one sweep per face)
 *   layerMeshes(M, board, o) → [{ kind, mesh { positions, indices } unit height z 0..1, board coordinates }]
 *
 * File facts used (UNVERIFIED on real boards): a pad's place is relative to the footprint and turns with it; a pad's angle is the angle on the board (it
 * already holds the footprint's); a back-side footprint's children are stored already mirrored, so nothing is mirrored here (the same rule kicad.js uses
 * for the component boxes). Zone fills are the stored ones; nothing is refilled.
 */
const CHORD = 0.01;   // mm: the most a flattened arc leaves its true curve
const DEFAULT_COPPER = 0.035, DEFAULT_MASK = 0.01;

const txt = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x.s : x);
const kids = (node, key) => (node ? node.filter((x) => Array.isArray(x) && txt(x[0]) === key) : []);
const kid = (node, key) => kids(node, key)[0] || null;
const num = (x, d = 0) => { const v = parseFloat(txt(x)); return Number.isFinite(v) ? v : d; };
const xy = (node) => (node ? [num(node[1]), num(node[2])] : null);
const words = (node) => (node ? node.slice(1).map((x) => String(txt(x))) : []);
const rad = (deg) => deg * Math.PI / 180;

export const COPPER_COLOUR = '#b87333';
const MASK_COLOURS = { green: '#1f7a3d', red: '#b4232a', blue: '#1f4fa8', black: '#1c1c1c', white: '#e8e8e8', yellow: '#d9b21f', purple: '#6b2d8a' };
/** The stack's color word (or #rrggbb) as a color; green when it says nothing we know. */
export const maskColour = (word) => { const w = String(word || '').trim().toLowerCase(); return /^#[0-9a-f]{6}/.test(w) ? w.slice(0, 7) : MASK_COLOURS[w] || MASK_COLOURS.green; };

export const LAYER_KINDS = ['cuF', 'cuB', 'maskF', 'maskFcu', 'maskB', 'maskBcu'];
/**
 * Where a layer lies, [bottom, top] in part Y (mm), from the three thicknesses. y = 0 is the top of the top copper, where parts sit. The mask is its
 * thickness thick on the board face (between the copper) and on the copper (where it covers copper), so the whole is board + 2 copper + 2 mask.
 */
export function layerSpan(kind, cu, mask, board) {
  if (kind === 'cuF') return [-cu, 0];
  if (kind === 'cuB') return [-2 * cu - board, -cu - board];
  if (kind === 'maskF') return [-cu, -cu + mask];
  if (kind === 'maskFcu') return [0, mask];
  if (kind === 'maskB') return [-cu - board - mask, -cu - board];
  return [-2 * cu - board - mask, -2 * cu - board];
}

/** Steps for a whole circle of radius r: chord error at most CHORD, at least 32, a multiple of 4. */
export const circleSteps = (r) => (r > CHORD ? Math.min(512, Math.max(32, 4 * Math.ceil(Math.PI / Math.acos(1 - CHORD / r) / 4))) : 32);
const circle = (c, r) => { const n = circleSteps(r); return Array.from({ length: n }, (_, k) => [c[0] + r * Math.cos(2 * Math.PI * k / n), c[1] + r * Math.sin(2 * Math.PI * k / n)]); };
/** A round-ended strip of width 2r from a to b. */
export function capsule(a, b, r) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 1e-9) return circle(a, r);
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]), n = circleSteps(r) / 2, out = [];
  for (let k = 0; k <= n; k++) { const q = t - Math.PI / 2 + Math.PI * k / n; out.push([b[0] + r * Math.cos(q), b[1] + r * Math.sin(q)]); }
  for (let k = 0; k <= n; k++) { const q = t + Math.PI / 2 + Math.PI * k / n; out.push([a[0] + r * Math.cos(q), a[1] + r * Math.sin(q)]); }
  return out;
}
/** The points of the arc from a through m to b (chord error CHORD); a straight piece for three points in a line. */
export function arcThrough(a, m, b) {
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-12) return [a, b];
  const f = (p) => p[0] * p[0] + p[1] * p[1];
  const cx = (f(a) * (m[1] - b[1]) + f(m) * (b[1] - a[1]) + f(b) * (a[1] - m[1])) / d;
  const cy = (f(a) * (b[0] - m[0]) + f(m) * (a[0] - b[0]) + f(b) * (m[0] - a[0])) / d;
  const r = Math.hypot(a[0] - cx, a[1] - cy), ang = (p) => Math.atan2(p[1] - cy, p[0] - cx), wrap = (v) => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const a0 = ang(a), ccw = wrap(ang(b) - a0), sweep = wrap(ang(m) - a0) <= ccw ? ccw : ccw - 2 * Math.PI;
  const n = Math.max(2, Math.ceil(Math.abs(sweep) / (2 * Math.PI) * circleSteps(r)));
  return Array.from({ length: n + 1 }, (_, k) => [cx + r * Math.cos(a0 + sweep * k / n), cy + r * Math.sin(a0 + sweep * k / n)]);
}
const area2 = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const ccw = (l) => (area2(l) < 0 ? l.slice().reverse() : l);

/** The points of a (pts …) list: xy points and arcs. */
function ptsOf(node) {
  const out = [];
  for (const p of (kid(node, 'pts') || []).filter(Array.isArray)) {
    if (txt(p[0]) === 'xy') out.push(xy(p));
    else if (txt(p[0]) === 'arc') { const s = xy(kid(p, 'start')), m = xy(kid(p, 'mid')), e = xy(kid(p, 'end')); if (s && m && e) out.push(...arcThrough(s, m, e)); }
  }
  return out;
}

export function readStack(root) {
  const setup = kid(root, 'setup');
  const stack = kids(kid(setup, 'stackup'), 'layer').map((l) => ({
    name: String(txt(l[1]) || ''), type: String(txt(kid(l, 'type')?.[1]) || ''),
    thickness: kids(l, 'thickness').reduce((s, n) => s + num(n[1]), 0),   // several sublayers of one dielectric add up
    color: String(txt(kid(l, 'color')?.[1]) || ''),
  }));
  const general = num(kid(kid(root, 'general'), 'thickness')?.[1], 1.6) || 1.6;
  const find = (name) => stack.find((l) => l.name === name && l.thickness > 0);
  const cu = find('F.Cu') || find('B.Cu'), mk = find('F.Mask') || find('B.Mask');
  const tCopper = cu ? cu.thickness : DEFAULT_COPPER, tMask = mk ? mk.thickness : DEFAULT_MASK;
  const core = stack.filter((l) => (l.thickness > 0 && (/^dielectric/i.test(l.name) || /core|prepreg/i.test(l.type) || /^In\d+\.Cu$/.test(l.name)))).reduce((s, l) => s + l.thickness, 0);
  const defaults = !(cu && core > 0);
  let tBoard = core > 0 ? core : general - 2 * tCopper - 2 * tMask;
  if (!(tBoard > 0.01)) tBoard = 0.01;
  return { stack, tCopper, tMask, tBoard: +tBoard.toFixed(6), maskColor: (mk?.color || '').trim(), defaults };
}

/** Local footprint point → board point (Y up). */
const placer = (at, rot) => { const a = rad(rot), c = Math.cos(a), s = Math.sin(a); return (p) => [at[0] + p[0] * c + p[1] * s, -at[1] + p[0] * s - p[1] * c]; };
const flip = (p) => [p[0], -p[1]];

/** Which of F / B a layer list names, for the suffix 'Cu' or 'Mask'. */
function faces(list, suffix) {
  const has = (face) => list.some((l) => l === face + '.' + suffix || l === '*.' + suffix || l === 'F&B.' + suffix);
  return ['F', 'B'].filter(has);
}

/** Outlines of one graphic (gr_* or fp_*) through `to` (file point → board point). → [contour] */
function graphic(g, kind, to) {
  const w = num(kid(g, 'width')?.[1] ?? kid(kid(g, 'stroke'), 'width')?.[1]);
  const fillWord = String(txt(kid(g, 'fill')?.[1]) || '');
  const filled = fillWord === 'yes' || fillWord === 'solid';
  const s = xy(kid(g, 'start')), e = xy(kid(g, 'end')), out = [];
  const stroke = (pts, closed) => { if (w > 0) for (let i = 0; i + 1 < pts.length + (closed ? 1 : 0); i++) out.push(capsule(to(pts[i % pts.length]), to(pts[(i + 1) % pts.length]), w / 2)); };
  if (kind === 'line' && s && e) stroke([s, e], false);
  else if (kind === 'arc' && s && e && kid(g, 'mid')) stroke(arcThrough(s, xy(kid(g, 'mid')), e), false);
  else if (kind === 'rect' && s && e) { const c = [s, [e[0], s[1]], e, [s[0], e[1]]]; if (filled) out.push(c.map(to)); stroke(c, true); }
  else if (kind === 'circle' && kid(g, 'center') && e) {
    const c = xy(kid(g, 'center')), r = Math.hypot(e[0] - c[0], e[1] - c[1]);
    if (filled) out.push(circle(to(c), r + w / 2));
    else if (w > 0) { const ring = circle(to(c), r); for (let i = 0; i < ring.length; i++) out.push(capsule(ring[i], ring[(i + 1) % ring.length], w / 2)); }
  } else if (kind === 'poly') {
    const pts = ptsOf(g);
    if (pts.length > 2) {
      if (fillWord !== 'no' && fillWord !== 'none') out.push(pts.map(to));
      stroke(pts, true);
    }
  }
  return out;
}

/** A pad's copper in its own frame (center at 0, not turned, Y as in the file). → [contour], or null for a shape not handled. */
function padOutlines(g, w, h) {
  const shape = String(txt(g[3]) || '');
  const rect = (rx, ry) => [[-rx, -ry], [rx, -ry], [rx, ry], [-rx, ry]];
  if (shape === 'circle') return [circle([0, 0], w / 2)];
  if (shape === 'rect') return [rect(w / 2, h / 2)];
  if (shape === 'oval') return [w >= h ? capsule([-(w - h) / 2, 0], [(w - h) / 2, 0], h / 2) : capsule([0, -(h - w) / 2], [0, (h - w) / 2], w / 2)];
  if (shape === 'roundrect') {
    const m = Math.min(w, h), r = Math.min(m / 2, Math.max(0, num(kid(g, 'roundrect_rratio')?.[1], 0.25) * m));
    const cut = Math.min(m / 2, Math.max(0, num(kid(g, 'chamfer_ratio')?.[1]) * m)), chamfered = words(kid(g, 'chamfer'));
    const out = [];
    // corners in the file's frame (Y down): top is −y
    for (const [name, sx, sy, a0] of [['bottom_right', 1, 1, 0], ['bottom_left', -1, 1, 90], ['top_left', -1, -1, 180], ['top_right', 1, -1, 270]]) {
      if (cut > 0 && chamfered.includes(name)) {
        const corner = [sx * w / 2, sy * h / 2], a = [corner[0], corner[1] - sy * cut], b = [corner[0] - sx * cut, corner[1]];
        out.push(...(sx * sy > 0 ? [a, b] : [b, a]));
      } else if (r > 0) {
        const c = [sx * (w / 2 - r), sy * (h / 2 - r)], n = Math.ceil(circleSteps(r) / 4);
        for (let k = 0; k <= n; k++) { const q = rad(a0 + 90 * k / n); out.push([c[0] + r * Math.cos(q), c[1] + r * Math.sin(q)]); }
      } else out.push([sx * w / 2, sy * h / 2]);
    }
    return [out];
  }
  if (shape === 'trapezoid') {
    const d = xy(kid(g, 'rect_delta')) || [0, 0], x = w / 2, y = h / 2, dx = d[0] / 2, dy = d[1] / 2;
    return [[[-x - dy, y + dx], [x + dy, y - dx], [x - dy, -y + dx], [-x + dy, -y - dx]]];
  }
  if (shape === 'custom') {
    const anchor = String(txt(kid(kid(g, 'options'), 'anchor')?.[1]) || 'circle');
    const out = [anchor === 'rect' ? rect(w / 2, h / 2) : circle([0, 0], w / 2)];
    let lost = 0;
    for (const p of (kid(g, 'primitives') || []).slice(1).filter(Array.isArray)) {
      const got = graphic(p, String(txt(p[0])).replace(/^gr_/, ''), (q) => q);
      if (got.length) out.push(...got); else lost++;
    }
    out.lost = lost;
    return out;
  }
  return null;
}

/**
 * Every copper shape and mask opening of the board. Contours are counter-clockwise and overlap freely: flatLayers joins them.
 * → { copper, mask: { F: [...], B: [...] }, vias: [{ x, y, d, size, F, B }] (F/B true = bare on that face), drills: [{ x, y, d }] (pad holes),
 *     counts: { pads, tracks, vias, bare, zonesNoFill, customLost, shapeUnknown, text } }
 */
export function readShapes(root, { maskOffset = null } = {}) {   // maskOffset(contours, mm) grows or shrinks a mask opening (flatLayers' Boolean); without it openings keep the copper's size
  const setup = kid(root, 'setup');
  const boardMargin = num(kid(setup, 'pad_to_mask_clearance')?.[1]);
  const version = num(kid(root, 'version')?.[1]);
  const copper = { F: [], B: [] }, mask = { F: [], B: [] }, vias = [], drills = [];
  const openings = [];   // { face, margin, contours }
  const counts = { pads: 0, tracks: 0, vias: 0, bare: 0, zonesNoFill: 0, customLost: 0, shapeUnknown: 0, text: 0 };
  const put = (set, face, list) => { for (const c of list) set[face].push(ccw(c)); };

  /** `(tenting front back)`, `(tenting none)`, `(tenting (front yes) (back no))` → which faces are covered, or null without the token. */
  const tenting = (node) => {
    const tn = kid(node, 'tenting');
    if (!tn) return null;
    const flat = tn.slice(1).filter((x) => !Array.isArray(x)).map((x) => String(txt(x)));
    const out = { F: flat.includes('front'), B: flat.includes('back') };
    for (const [k, f] of [['front', 'F'], ['back', 'B']]) { const s = kid(tn, k); if (s) out[f] = txt(s[1]) !== 'no'; }
    return out;
  };
  const boardTent = tenting(setup);

  const zone = (z, to) => {
    const own = [...words(kid(z, 'layers')), ...words(kid(z, 'layer'))];
    const cu = faces(own, 'Cu'), mk = faces(own, 'Mask');
    if (!cu.length && !mk.length) return;
    if (kid(z, 'keepout')) return;
    const fills = kids(z, 'filled_polygon');
    if (!fills.length) { counts.zonesNoFill++; return; }
    const stroked = txt(kid(z, 'filled_areas_thickness')?.[1]) !== 'no' && version > 0 && version < 20210101;
    const grow = stroked ? num(kid(z, 'min_thickness')?.[1]) / 2 : 0;
    for (const fp of fills) {
      const layer = txt(kid(fp, 'layer')?.[1]);
      let pts = ptsOf(fp).map(to);
      if (pts.length < 3) continue;
      const list = [pts];
      if (grow > 0) for (let i = 0; i < pts.length; i++) list.push(capsule(pts[i], pts[(i + 1) % pts.length], grow));
      const l = layer ? [String(layer)] : own;
      for (const f of faces(l, 'Cu')) put(copper, f, list);
      for (const f of faces(l, 'Mask')) put(mask, f, list);
    }
  };

  const drawn = (g, kind, to, layers) => {
    const cu = faces(layers, 'Cu'), mk = faces(layers, 'Mask');
    if (!cu.length && !mk.length) return;
    if (kind === 'text' || kind === 'text_box') { counts.text++; return; }
    const got = graphic(g, kind, to);
    for (const f of cu) put(copper, f, got);
    for (const f of mk) put(mask, f, got);
  };
  const layersOf = (g) => [...words(kid(g, 'layer')), ...words(kid(g, 'layers'))];

  for (const item of root.filter(Array.isArray)) {
    const k = String(txt(item[0]));
    if (k.startsWith('gr_')) drawn(item, k.slice(3), flip, layersOf(item));
    else if (k === 'zone') zone(item, flip);
    else if (k === 'segment' || k === 'arc') {
      const s = xy(kid(item, 'start')), e = xy(kid(item, 'end')), w = num(kid(item, 'width')?.[1]), m = xy(kid(item, 'mid'));
      if (!s || !e || !(w > 0)) continue;
      const pts = (k === 'arc' && m ? arcThrough(s, m, e) : [s, e]).map(flip);
      const list = [];
      for (let i = 0; i + 1 < pts.length; i++) list.push(capsule(pts[i], pts[i + 1], w / 2));
      for (const f of faces(layersOf(item), 'Cu')) put(copper, f, list);
      for (const f of faces(layersOf(item), 'Mask')) put(mask, f, list);
      if (faces(layersOf(item), 'Cu').length) counts.tracks++;
    } else if (k === 'via') {
      const at = xy(kid(item, 'at')), size = num(kid(item, 'size')?.[1]), d = num(kid(item, 'drill')?.[1]);
      if (!at || !(size > 0)) continue;
      const own = words(kid(item, 'layers'));
      // a through via touches both outer faces; a blind or buried one only the outer face it names
      const through = !kid(item, 'layers') || !(item.includes('blind') || item.includes('micro'));
      const on = through ? ['F', 'B'] : faces(own, 'Cu');
      const tent = tenting(item) || boardTent;
      const via = { x: at[0], y: -at[1], d, size, F: false, B: false, faces: on };
      for (const f of on) {
        put(copper, f, [circle(flip(at), size / 2)]);
        const bare = tent ? !tent[f] : faces(own, 'Mask').includes(f);
        if (bare) { via[f] = true; openings.push({ face: f, margin: boardMargin, contours: [circle(flip(at), size / 2)] }); }
      }
      vias.push(via);
      counts.vias++;
      if (via.F || via.B) counts.bare++;
    } else if (k === 'footprint' || k === 'module') {
      const at = kid(item, 'at') ? [num(kid(item, 'at')[1]), num(kid(item, 'at')[2])] : [0, 0];
      const rot = num(kid(item, 'at')?.[3]);
      const to = placer(at, rot);
      const fpMargin = kid(item, 'solder_mask_margin') ? num(kid(item, 'solder_mask_margin')[1]) : null;
      for (const g of item.filter(Array.isArray)) {
        const gk = String(txt(g[0]));
        if (gk.startsWith('fp_')) drawn(g, gk.slice(3), to, layersOf(g));
        else if (gk === 'zone') zone(g, flip);
        if (gk !== 'pad') continue;
        const pat = xy(kid(g, 'at')) || [0, 0], size = xy(kid(g, 'size')) || [0, 0], prot = num(kid(g, 'at')?.[3]);
        const type = String(txt(g[2]));
        const center = to(pat);
        const dr = kid(g, 'drill');
        const oval = dr && txt(dr[1]) === 'oval';
        const d = dr ? (oval ? Math.min(num(dr[2]), num(dr[3])) : num(dr[1])) : 0;
        if (d > 0 && (type === 'thru_hole' || type === 'np_thru_hole')) drills.push({ x: center[0], y: center[1], d });
        if (!(size[0] > 0 && size[1] > 0)) continue;
        if (type === 'np_thru_hole' && d > 0 && Math.max(size[0], size[1]) <= d + 1e-6) continue;   // a bare hole: no copper
        const local = padOutlines(g, size[0], size[1]);
        if (!local) { counts.shapeUnknown++; continue; }
        counts.customLost += local.lost || 0;
        const off = xy(kid(dr, 'offset')) || [0, 0];
        const a = rad(prot), c = Math.cos(a), s = Math.sin(a);
        // the pad's angle is the angle on the board (counter-clockwise on screen): turn, then Y up
        const world = local.map((l) => l.map(([x, y]) => { const px = x + off[0], py = -(y + off[1]); return [center[0] + px * c - py * s, center[1] + px * s + py * c]; }));
        const layers = words(kid(g, 'layers'));
        const cu = faces(layers, 'Cu');
        for (const f of cu) put(copper, f, world);
        if (cu.length) counts.pads++;
        const margin = kid(g, 'solder_mask_margin') ? num(kid(g, 'solder_mask_margin')[1]) : fpMargin ?? boardMargin;
        for (const f of faces(layers, 'Mask')) openings.push({ face: f, margin, contours: world });
      }
    }
  }
  // openings grown (or shrunk) by their clearance: one offset per face and clearance, not one per pad
  const groups = new Map();
  for (const o of openings) {
    const key = o.face + '|' + o.margin;
    if (!groups.has(key)) groups.set(key, { face: o.face, margin: o.margin, contours: [] });
    const g = groups.get(key);
    for (const c of o.contours) g.contours.push(ccw(c));
  }
  for (const g of groups.values()) put(mask, g.face, maskOffset && g.margin ? maskOffset(g.contours, g.margin) : g.contours);
  return { copper, mask, vias, drills, counts };
}

const NONE = [[[0, 0], [0, 0], [0, 0]]];   // no contours: an empty cross-section

/** The 2D Boolean work: join each face's contours in one sweep. `M` is a set-up manifold-3d module. */
export function flatLayers(M, root) {
  const live = [];
  const T = (x) => { live.push(x); return x; };
  try {
    const join = (list) => T(new M.CrossSection(list.length ? list : NONE, 'Positive'));
    const offset = (contours, mm) => {
      // each pad grows on its own outline; pads that meet are joined afterwards
      return T(join(contours).offset(mm, 'Round', 2, circleSteps(Math.abs(mm) + 0.5))).toPolygons();
    };
    const shapes = readShapes(root, { maskOffset: offset });
    const out = { copper: {}, mask: {}, outlines: {}, vias: shapes.vias, drills: shapes.drills, counts: shapes.counts };
    for (const f of ['F', 'B']) {
      const c = join(shapes.copper[f]);
      out.copper[f] = c.toPolygons();
      out.outlines[f] = out.copper[f].filter((p) => area2(p.map((q) => [q[0], q[1]])) > 0).length;
      out.mask[f] = join(shapes.mask[f]).toPolygons();
    }
    return out;
  } finally {
    for (const x of live) { try { x.delete(); } catch { /* already gone */ } }
  }
}

/** The area of a contour list (holes are wound the other way, so they subtract). */
export const contourArea = (list) => list.reduce((s, l) => s + area2(l.map((q) => [q[0], q[1]])) / 2, 0);

/**
 * The layers as meshes one unit high (z 0..1), board coordinates; refimport.js gives each its place and thickness from t_copper, t_mask, t_board.
 * board: { loops, holes, copper, mask, vias } (kicad.js readBoard with M). o: { copper: bool, mask: bool }.
 * kinds: cuF, cuB (copper), maskF, maskB (mask over bare board), maskFcu, maskBcu (mask over copper). Empty layers are left out.
 */
export function layerMeshes(M, board, { copper = true, mask = true } = {}) {
  const live = [];
  const T = (x) => { live.push(x); return x; };
  try {
    const cs = (list, rule = 'Positive') => T(new M.CrossSection(list.length ? list : NONE, rule));
    const outline = cs(board.loops, 'EvenOdd');
    const disks = (list) => cs(list.map((h) => ccw(circle([h.x, h.y], h.d / 2))));
    const holes = [...board.holes.map((h) => ({ x: h.x, y: h.y, d: h.d })), ...(board.vias || []).filter((v) => v.d > 0).map((v) => ({ x: v.x, y: v.y, d: v.d }))];
    const drilled = disks(holes);
    const out = [];
    const solid = (kind, section) => {
      if (section.isEmpty()) return;
      const man = T(section.extrude(1));
      const g = man.getMesh(), np = g.numProp, nv = g.vertProperties.length / np;
      const positions = new Float64Array(nv * 3);
      for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = g.vertProperties[i * np + k];
      out.push({ kind, mesh: { positions, indices: Uint32Array.from(g.triVerts) } });
    };
    for (const f of ['F', 'B']) {
      const cu = T(T(cs(board.copper[f]).intersect(outline)).subtract(drilled));
      if (copper) solid('cu' + f, cu);
      if (mask) {
        // a covered via keeps its mask over the hole (tented); pad holes and bare vias go through the mask
        const open = [...board.holes.map((h) => ({ x: h.x, y: h.y, d: h.d })), ...(board.vias || []).filter((v) => v.d > 0 && v[f]).map((v) => ({ x: v.x, y: v.y, d: v.d }))];
        const covered = T(T(outline.subtract(cs(board.mask[f]))).subtract(disks(open)));
        const under = cs(board.copper[f]);
        solid('mask' + f, T(covered.subtract(under)));
        solid('mask' + f + 'cu', T(covered.intersect(under)));
      }
    }
    return out;
  } finally {
    for (const x of live) { try { x.delete(); } catch { /* already gone */ } }
  }
}
