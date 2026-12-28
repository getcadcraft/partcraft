/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-form.js — formed shapes in a sheet metal wall (DOM-free; mesh kernel): dimple, round emboss, louver, bridge.
 *
 * A form is made of a pair of closed tools in the wall's own frame (x, y along the wall, z across it; the wall fills z = 0 … t, and
 * the shape rises toward +z): `add` is the metal that stands up on the raised side, `cut` the metal taken from the other side, so
 * the wall keeps its thickness (measured across the wall) through the shape. Add first, then cut. Both tools reach a little into
 * the wall (eps), so no tool touches a wall face face to face.
 *   dimple   a spherical cap: diameter (the footprint), depth (the rise, at most the radius)
 *   emboss   a round flat-topped bump: diameter (footprint), depth, flat top diameter
 *   louver   length × width footprint, height: sheared open along one long side (+y), the other long side and the two ends lean
 *   bridge   the same, sheared along both long sides, the two ends lean
 * The footprint is the outline of the shape on the wall (a circle, or a rectangle), turned `angle` degrees about its centre.
 */
import { t } from './i18n.js';
import { registerParamField } from './params-part.js';
import { formWords } from './sheet-form-words.js';   // MW.1676
import { punchNumbersOk, punchProblem, punchLocal, punchOutline, punchCuts, punchTools } from './sheet-punch.js';   // MW.1676: a form from a body

export const FORM_SHAPES = ['dimple', 'louver', 'bridge', 'emboss', 'knockout', 'lance', 'flange', 'own', 'body'];
/** 0.16: the shapes that turn about their middle by `angle`. */
export const TURNS = ['louver', 'bridge', 'lance', 'own', 'body'];
/** MW.1676: what a shape pressed across a bend carries besides its own numbers. */
export const bendPlaceDefaults = () => ({ place: 'bend', bend: null, from: 10, across: 0, count: 1, spacing: 'even' });
export const OWN_POINTS = 400;   // points in the outline of a shape of your own
/** Our rule for the pre-punch hole of a flanged hole: the metal of the annulus between the pre-punch and the finished hole, and as much again drawn in from around, makes the collar. */
export const DRAW = 2;
export const slitWidth = (th) => Math.max(0.02, 0.05 * th);
/** How far the leaning sides run in across the wall for each unit of height. */
export const LEAN = 0.7;
export const FORM_MAX = 200;   // points in one feature

export const formDefaults = (shape = 'dimple', th = 1) => ({
  shape, diameter: 8, depth: 1.5, top: 4, length: 20, width: 4, height: 3, angle: 0, flip: false,
  ...(shape === 'louver' || shape === 'bridge' ? { height: Math.max(3, +(3 * th).toFixed(3)) } : {}),
  ...(shape === 'knockout' ? { diameter: 20, tabs: 2, tabWidth: 2, offset: +(0.5 * th).toFixed(4) } : {}),
  ...(shape === 'lance' ? { length: 12, width: 5, height: 2 } : {}),
  ...(shape === 'flange' ? { diameter: 6, height: 2 } : {}),
  ...(shape === 'own' ? { outline: null, form: '', loops: [], depth: 1.5, lean: 30, open: false } : {}),
  ...(shape === 'body' ? { punch: null, form: '' } : {}),
});

for (const [key, label, kind, lo, hi, when] of [
  ['diameter', 'sheet.form.diameter', 'length', 0.1, 1000, (f) => ['dimple', 'emboss', 'knockout', 'flange'].includes(f.shape)],
  ['depth', 'sheet.form.depth', 'length', 0.01, 1000, (f) => ['dimple', 'emboss', 'own'].includes(f.shape)],
  ['top', 'sheet.form.top', 'length', 0, 1000, (f) => f.shape === 'emboss'],
  ['length', 'sheet.param.length', 'length', 0.1, 1000, (f) => ['louver', 'bridge', 'lance'].includes(f.shape)],
  ['width', 'sheet.form.width', 'length', 0.1, 1000, (f) => ['louver', 'bridge', 'lance'].includes(f.shape)],
  ['height', 'sheet.form.height', 'length', 0.01, 1000, (f) => ['louver', 'bridge', 'lance', 'flange'].includes(f.shape)],
  ['angle', 'sheet.form.angle', 'angle', -360, 360, (f) => TURNS.includes(f.shape)],
  ['tabWidth', 'sheet.form.tab_width', 'length', 0.1, 1000, (f) => f.shape === 'knockout'],
  ['offset', 'sheet.form.offset', 'length', 0.01, 1000, (f) => f.shape === 'knockout'],
  ['lean', 'sheet.form.lean', 'angle', 5, 60, (f) => f.shape === 'own'],
]) registerParamField('sheetform', key, { get label() { return t(label); }, kind, min: lo, max: hi, when });

for (const [key, label, kind, lo, hi, when] of [   // MW.1676: where a shape across a bend lies
  ['from', 'sheet.form.bend.from', 'length', 0, 1e5, (f) => f.place === 'bend'],
  ['across', 'sheet.form.bend.across', 'length', -1e4, 1e4, (f) => f.place === 'bend'],
  ['count', 'sheet.form.bend.count', 'count', 1, 200, (f) => f.place === 'bend'],
  ['spacing', 'sheet.form.bend.distance', 'length', 0.1, 1e5, (f) => f.place === 'bend' && f.spacing !== 'even'],
]) registerParamField('sheetform', key, { get label() { return formWords(label); }, kind, min: lo, max: hi, when, ...(kind === 'count' ? { integer: true } : {}) });

const finite = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** True when the numbers of a form read from a file are in range (the reader's check). */
export function formNumbersOk(f) {
  if (f.shape === 'knockout' && !(Number.isInteger(f.tabs) && f.tabs >= 1 && f.tabs <= 6 && finite(f.tabWidth, 0.1, 1000) && finite(f.offset, 0.01, 1000))) return false;
  if (f.shape === 'own' && !(finite(f.lean, 5, 60) && typeof f.open === 'boolean' && ownLoopsOk(f.loops) && (f.outline === null || typeof f.outline === 'string') && typeof f.form === 'string' && f.form.length <= 40)) return false;
  if (f.shape === 'body' && !(punchNumbersOk(f.punch) && typeof f.form === 'string' && f.form.length <= 40)) return false;
  return FORM_SHAPES.includes(f.shape) && finite(f.diameter, 0.1, 1000) && finite(f.depth, 0.01, 1000) && finite(f.top, 0, 1000) && finite(f.length, 0.1, 1000)
    && finite(f.width, 0.1, 1000) && finite(f.height, 0.01, 1000) && finite(f.angle, -360, 360);
}

/** True when `loops` is a list of at most one loop of 3 to OWN_POINTS finite points (read from a file: nothing else is trusted), or empty. */
export function ownLoopsOk(loops) {
  if (!Array.isArray(loops) || loops.length > 1) return false;
  return loops.every((l) => Array.isArray(l) && l.length >= 3 && l.length <= OWN_POINTS && l.every((p) => Array.isArray(p) && p.length === 2 && finite(p[0], -1e5, 1e5) && finite(p[1], -1e5, 1e5)));
}
const area2 = (l) => l.reduce((s, p, i) => s + (p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1]), 0) / 2;
/** The loop counter-clockwise, or null when it is not a simple polygon (it crosses itself). */
export function simpleLoop(loop) {
  const l = loop.filter((p, i) => Math.hypot(p[0] - loop[(i + 1) % loop.length][0], p[1] - loop[(i + 1) % loop.length][1]) > 1e-9);
  if (l.length < 3) return null;
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const n = l.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = l[i], b = l[(i + 1) % n], c = l[j], d = l[(j + 1) % n];
    const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
    if (((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12))) return null;
  }
  return area2(l) < 0 ? [...l].reverse() : l;
}
/** The pre-punch radius of a flanged hole (finished radius r, collar height h, thickness th): our volume rule. */
export const prePunch = (r, h, th) => Math.sqrt(Math.max(0, r * r - (2 * r + th) * h / DRAW));
const ownLoop = (f) => (Array.isArray(f.loops) && f.loops[0] ? simpleLoop(f.loops[0]) : null);

/** The words that refuse a size against the sheet thickness th, or null when the size is fine. */
export function formSizeProblem(f, th) {
  const n = (v) => +(+v).toFixed(4);
  switch (f.shape) {
    case 'body': return punchProblem(f.punch, th);
    case 'dimple': case 'emboss': {
      if (f.diameter < 2 * th) return t('sheet.form.err.diameter', { min: n(2 * th) });
      if (f.depth < 0.25 * th) return t('sheet.form.err.shallow', { min: n(0.25 * th) });
      if (f.depth > f.diameter / 2 + 1e-9) return t('sheet.form.err.deep', { max: n(f.diameter / 2) });
      if (f.shape === 'emboss') {
        const run = (f.diameter - f.top) / 2;
        if (f.top < 0 || run < 0.2 * f.depth) return t('sheet.form.err.top', { max: n(f.diameter - 0.4 * f.depth) });
      }
      return null;
    }
    case 'louver': case 'bridge': {
      if (f.height < 1.25 * th) return t('sheet.form.err.low', { min: n(1.25 * th) });
      if (f.width < 2 * th) return t('sheet.form.err.narrow', { min: n(2 * th) });
      if (f.shape === 'louver' && f.width - LEAN * f.height < 0.25 * th) return t('sheet.form.err.tall', { max: n((f.width - 0.25 * th) / LEAN) });
      if (f.length - 2 * LEAN * f.height < th) return t('sheet.form.err.short', { min: n(2 * LEAN * f.height + th) });
      return null;
    }
    case 'knockout': {
      const R = f.diameter / 2;
      if (f.diameter < 4 * th) return t('sheet.form.err.ko_small', { min: n(4 * th) });
      if (f.offset > 0.9 * th + 1e-9) return t('sheet.form.err.ko_offset', { max: n(0.9 * th) });
      if (f.offset < 0.1 * th - 1e-9) return t('sheet.form.err.ko_low', { min: n(0.1 * th) });
      if (f.tabWidth < th) return t('sheet.form.err.ko_tab', { min: n(th) });
      if (f.tabs * (f.tabWidth + 2 * slitWidth(th)) > 0.75 * 2 * Math.PI * R) return t('sheet.form.err.ko_tabs', { max: n(0.75 * 2 * Math.PI * R / f.tabs - 2 * slitWidth(th)) });
      return null;
    }
    case 'lance': {
      if (f.width < 2 * th) return t('sheet.form.err.narrow', { min: n(2 * th) });
      if (f.length < 3 * th) return t('sheet.form.err.lance_short', { min: n(3 * th) });
      if (f.height < 1.25 * th) return t('sheet.form.err.low', { min: n(1.25 * th) });
      if (f.height > f.length / 2 + 1e-9) return t('sheet.form.err.lance_tall', { max: n(f.length / 2) });
      return null;
    }
    case 'flange': {
      const r = f.diameter / 2;
      if (f.diameter < 2 * th) return t('sheet.form.err.fl_small', { min: n(2 * th) });
      if (f.height < th) return t('sheet.form.err.fl_low', { min: n(th) });
      const hmax = DRAW * (r * r - (0.25 * th) ** 2) / (2 * r + th);
      if (f.height > hmax + 1e-9) return t('sheet.form.err.fl_tall', { max: n(hmax) });
      return null;
    }
    case 'own': {
      const l = ownLoop(f);
      if (!(Array.isArray(f.loops) && f.loops[0])) return t('sheet.form.err.own_none');
      if (!l) return t('sheet.form.err.own_cross');
      if (f.depth < 0.25 * th) return t('sheet.form.err.shallow', { min: n(0.25 * th) });
      const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]);
      if (Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 2 * th) return t('sheet.form.err.own_small', { min: n(2 * th) });
      return null;
    }
  }
  return t('sheet.form.err.shape');
}

const rot = (p, c, a) => [c[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), c[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
export const circleSegs = (res) => Math.max(24, Math.min(96, Math.round(res || 64)));
const circLoop = (c, R, n) => Array.from({ length: n }, (_, k) => [c[0] + R * Math.cos(2 * Math.PI * k / n), c[1] + R * Math.sin(2 * Math.PI * k / n)]);
const tabAngles = (f) => Array.from({ length: f.tabs }, (_, k) => 2 * Math.PI * k / f.tabs);
/** A knockout's circle is cut in this many sides (the tab edges snap to them). */
const koSides = (res) => Math.min(192, 2 * circleSegs(res));
/** The runs of sides [first, last) of a knockout's circle that the slit follows (between its tabs). */
function slitRuns(f, n) {
  const R = f.diameter / 2, step = 2 * Math.PI / n, ha = (f.tabWidth / 2) / R, a = tabAngles(f);
  return a.map((t0, k) => [Math.ceil((t0 + ha) / step - 1e-9), Math.floor(((k + 1 < a.length ? a[k + 1] : a[0] + 2 * Math.PI) - ha) / step + 1e-9)]).filter(([k0, k1]) => k1 > k0);
}

/**
 * The footprint of a form with its middle at `c` (the wall's own 2-D coordinates): { loop (counter-clockwise), circle: {c, r} | null, reach (the farthest corner from the middle) }.
 * 0.16: and, as the shape needs them (in the same frame): cuts (segments cut through the flat sheet), marks (segments drawn on layer FORMS),
 * hole ({c, r}: a real hole of the flat sheet), tabs (the places of a knockout's tabs).
 */
export function formFootprint(f, c, res, th = 1) {
  const a = (TURNS.includes(f.shape) ? f.angle : 0) * Math.PI / 180;
  const R2 = (p) => rot(p, c, a);
  if (f.shape === 'dimple' || f.shape === 'emboss') {
    const R = f.diameter / 2, n = circleSegs(res);
    return { loop: circLoop(c, R, n), circle: { c: [...c], r: R }, reach: R };
  }
  if (f.shape === 'knockout') {
    const R = f.diameter / 2, n = koSides(res), k = Math.min(2 * th, R / 4), Rd = R - slitWidth(th), P = (r, i) => [c[0] + r * Math.cos(2 * Math.PI * i / n), c[1] + r * Math.sin(2 * Math.PI * i / n)];
    const fill = [];   // the sheet whole inside the footprint, except where the tabs keep their own metal: the disc, and the slit's ring
    for (let i = 0; i < n; i++) fill.push([c, P(Rd, i), P(Rd, i + 1)]);
    for (const [k0, k1] of slitRuns(f, n)) for (let i = k0; i < k1; i++) fill.push([P(Rd, i), P(R, i), P(R, i + 1)], [P(Rd, i), P(R, i + 1), P(Rd, i + 1)]);
    const tabs = tabAngles(f).map((q) => [c[0] + R * Math.cos(q), c[1] + R * Math.sin(q)]);
    return { loop: circLoop(c, R, n), circle: { c: [...c], r: R }, reach: R, tabs, fill,
      marks: tabAngles(f).map((q) => [[c[0] + (R - k) * Math.cos(q), c[1] + (R - k) * Math.sin(q)], [c[0] + R * Math.cos(q), c[1] + R * Math.sin(q)]]) };
  }
  if (f.shape === 'flange') {
    const r = f.diameter / 2, n = circleSegs(res), Ro = r + 2 * th, r0 = prePunch(r, f.height, th);
    return { loop: circLoop(c, Ro, n), circle: { c: [...c], r }, reach: Ro, hole: { c: [...c], r: r0 } };
  }
  if (f.shape === 'lance') {
    const L = f.length / 2, hw = f.width / 2, w = slitWidth(th);
    const loop = [[-L, -hw - w], [L + w, -hw - w], [L + w, hw + w], [-L, hw + w]].map(R2);
    const P = (x, y) => R2([x, y]);
    return { loop, circle: null, reach: Math.hypot(L + w, hw + w),
      cuts: [[P(-L, -hw), P(L, -hw)], [P(L, -hw), P(L, hw)], [P(L, hw), P(-L, hw)]], marks: [[P(-L, -hw), P(-L, hw)]] };
  }
  if (f.shape === 'body') {
    const L = punchLocal(f.punch), l = L.error ? [[0, 0], [1, 0], [0, 1]] : punchOutline(L);
    return { loop: l.map(R2), circle: null, reach: Math.max(...l.map((p) => Math.hypot(p[0], p[1]))), ...(L.error || !L.through.length ? {} : { cuts: punchCuts(L).map((s) => s.map(R2)) }) };
  }
  if (f.shape === 'own') {
    const l = ownLoop(f) || [[0, 0], [1, 0], [0, 1]];
    return { loop: l.map(R2), circle: null, reach: Math.max(...l.map((p) => Math.hypot(p[0], p[1]))) };
  }
  const hl = f.length / 2, hw = f.width / 2;
  return { loop: [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(R2), circle: null, reach: Math.hypot(hl, hw) };
}

const isConvex = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length], c = l[(i + 2) % l.length], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(z) < 1e-12) continue; if (s && Math.sign(z) !== s) return false; s = Math.sign(z); } return true; };

/**
 * A leaning-sided solid over a loop: the cross-section at height z is the loop moved by `grow` less (z - foot) × tanL (inward when positive).
 * Convex loops give an exact frustum (a hull); others are built in thin steps. Throws the words when the top is empty or splits.
 */
function leanSolid(M, T, loop, z0, z1, foot, tanL, grow, res) {
  const at = (z) => T(T(new M.CrossSection([loop], 'Positive')).offset(grow - (z - foot) * tanL, 'Round', 2, Math.max(16, (res || 64) / 2)));
  const top = at(z1), bot = at(z0);
  if (!(top.area() > 1e-9) || top.decompose().length !== 1) throw new Error(t('sheet.form.err.own_split'));
  const ring = (cs, z) => cs.toPolygons().flat().map((p) => [p[0], p[1], z]);
  if (isConvex(loop)) return T(M.Manifold.hull([...ring(bot, z0), ...ring(top, z1)]));
  const N = 10, parts = [];
  for (let i = 0; i < N; i++) {
    const za = z0 + (z1 - z0) * i / N, zb = z0 + (z1 - z0) * (i + 1) / N;
    parts.push(T(T(at((za + zb) / 2).extrude(zb - za)).translate([0, 0, za])));
  }
  return T(M.Manifold.union(parts));
}

/**
 * The two tools of a form in its own frame (x along the length, y across; the footprint's middle at the origin; the wall fills
 * z = 0 … th), as manifolds of `M`: { add, cut } (0.16: and `slit`, `cut2`: more cuts, when the shape has them). `T` keeps the kernel's temporaries (ctx.T).
 */
export function formTools(M, T, f, th, res, lift = 0) {
  const eps = 0.25 * th, h = f.shape === 'louver' || f.shape === 'bridge' ? f.height : f.depth;
  const pair = (make) => ({ add: make(th, th - eps), cut: make(0, -eps) });   // (the wall's z of the surface line's foot, the tool's lowest z)
  const up = (m, z) => T(m.translate([0, 0, z]));
  if (f.shape === 'body') {
    const L = punchLocal(f.punch);
    if (L.error) throw new Error(L.error);
    const { add, cut } = punchTools(M, T, L, th, res);
    return { add, cut };
  }
  if (f.shape === 'knockout') {
    // the slit's outer edge lies a little inside the footprint's polygon (its sides are chords of the circle), so the flat pattern's fill covers it
    const w = slitWidth(th), n = koSides(res), R = f.diameter / 2, Rd = R - w, o = f.offset;
    const disc = (z0) => up(T(M.Manifold.cylinder(eps + o, Rd, Rd, n)), z0);
    const polys = slitRuns(f, n).map(([k0, k1]) => {
      const out = [], inn = [];
      for (let i = k0; i <= k1; i++) { const q = 2 * Math.PI * i / n; out.push([R * Math.cos(q), R * Math.sin(q)]); inn.push([Rd * Math.cos(q), Rd * Math.sin(q)]); }
      return [...out, ...inn.reverse()];
    });
    const slit = up(T(new M.CrossSection(polys, 'Positive')).extrude(th + 2 * eps), -eps);
    return { add: disc(th - eps), cut: disc(-eps), slit };
  }
  if (f.shape === 'lance') {
    const L = f.length / 2, hw = f.width / 2, H = f.height, w = slitWidth(th), a = 0.25 * w;
    const wedge = (zb, zt0) => T(M.Manifold.hull([[-L, -hw, zb], [L, -hw, zb], [L, hw, zb], [-L, hw, zb], [-L, -hw, zt0], [L, -hw, zt0 + H], [L, hw, zt0 + H], [-L, hw, zt0]]));
    const U = [[-L, -hw - w], [L + w, -hw - w], [L + w, hw + w], [-L, hw + w], [-L, hw - a], [L - a, hw - a], [L - a, -hw + a], [-L, -hw + a]];
    const slit = up(T(new M.CrossSection([U], 'Positive')).extrude(th + 2 * eps + (lift ? H + lift : 0)), -eps);   // (on a bend it goes through the tongue's whole height, or a flake of it is left)
    return { add: wedge(th - eps, th + lift), cut: wedge(-eps, lift), slit };   // MW.1676: on a bend the hinge stands a hair proud, or the faceted round leaves flakes
  }
  if (f.shape === 'flange') {
    const r = f.diameter / 2, n = circleSegs(res), H = f.height, rf = th, e = 0.1 * th;
    const arc = Array.from({ length: 9 }, (_, i) => { const q = -Math.PI / 2 - (Math.PI / 2) * i / 8; return [r + th + rf + rf * Math.cos(q), th + rf + rf * Math.sin(q)]; });
    const poly = [[r - e, th - eps], [r + th + rf, th - eps], ...arc, [r + th, th + H], [r - e, th + H]];
    const add = T(T(new M.CrossSection([poly], 'Positive')).revolve(n));
    const cut = up(T(M.Manifold.cylinder(th + H + 2 * eps, r, r, n)), -eps);
    return { add, cut };
  }
  if (f.shape === 'own') {
    const l = ownLoop(f), tn = Math.tan(f.lean * Math.PI / 180), d = f.depth, rim = th / Math.cos(f.lean * Math.PI / 180);
    const body = (foot, low) => leanSolid(M, T, l, low, foot + d, foot, tn, 0, res);
    const tools = { add: body(th, th - eps), cut: body(0, -eps) };
    if (f.open) tools.cut2 = leanSolid(M, T, l, -eps, th + d + eps, th, tn, -rim, res);
    return tools;
  }
  if (f.shape === 'dimple' || f.shape === 'emboss') {
    const R = f.diameter / 2, n = circleSegs(res), d = f.depth;
    let prof, lean;   // prof: the rim-to-top points (r, rise); lean: how far r grows when the line is carried eps below the rim
    if (f.shape === 'dimple') {
      const rho = (R * R + d * d) / (2 * d), steps = 14;
      prof = [];
      for (let i = steps; i >= 0; i--) { const r = R * i / steps; prof.push([r, i === steps ? 0 : Math.sqrt(Math.max(0, rho * rho - r * r)) - (rho - d)]); }
      lean = (rho - d) / R;   // dr per unit of drop at the rim (the cap's tangent there)
    } else {
      prof = [[R, 0], [f.top / 2, d]];
      if (f.top > 0) prof.push([0, d]); else prof[1] = [0, d];
      lean = (R - f.top / 2) / d;
    }
    return pair((foot, low) => {
      const dz = foot - low, poly = [[0, low], [R + lean * dz, low], ...prof.map(([r, z]) => [r, foot + z])];
      return T(T(new M.CrossSection([poly], 'Positive')).revolve(n));
    });
  }
  const hl = f.length / 2, hw = f.width / 2, k = LEAN, bridge = f.shape === 'bridge';
  return pair((foot, low) => {
    const dz = foot - low;
    // ring at the low end (the surface lines carried eps below the wall face) and at the top
    const ring = (x, ylo, yhi, z) => [[-x, ylo, z], [x, ylo, z], [x, yhi, z], [-x, yhi, z]];
    const pts = [...ring(hl + k * dz, bridge ? -hw : -hw - k * dz, hw, low), ...ring(hl - k * h, bridge ? -hw : -hw + k * h, hw, foot + h)].flat();
    return T(M.Manifold.hull(pts.length ? chunk3(pts) : []));
  });
}
const chunk3 = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 3) out.push([flat[i], flat[i + 1], flat[i + 2]]); return out; };
