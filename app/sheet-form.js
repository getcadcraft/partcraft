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

export const FORM_SHAPES = ['dimple', 'louver', 'bridge', 'emboss'];
/** How far the leaning sides run in across the wall for each unit of height. */
export const LEAN = 0.7;
export const FORM_MAX = 200;   // points in one feature

export const formDefaults = (shape = 'dimple', th = 1) => ({
  shape, diameter: 8, depth: 1.5, top: 4, length: 20, width: 4, height: 3, angle: 0, flip: false,
  ...(shape === 'louver' || shape === 'bridge' ? { height: Math.max(3, +(3 * th).toFixed(3)) } : {}),
});

for (const [key, label, kind, lo, hi, when] of [
  ['diameter', 'sheet.form.diameter', 'length', 0.1, 1000, (f) => f.shape === 'dimple' || f.shape === 'emboss'],
  ['depth', 'sheet.form.depth', 'length', 0.01, 1000, (f) => f.shape === 'dimple' || f.shape === 'emboss'],
  ['top', 'sheet.form.top', 'length', 0, 1000, (f) => f.shape === 'emboss'],
  ['length', 'sheet.param.length', 'length', 0.1, 1000, (f) => f.shape === 'louver' || f.shape === 'bridge'],
  ['width', 'sheet.form.width', 'length', 0.1, 1000, (f) => f.shape === 'louver' || f.shape === 'bridge'],
  ['height', 'sheet.form.height', 'length', 0.01, 1000, (f) => f.shape === 'louver' || f.shape === 'bridge'],
  ['angle', 'sheet.form.angle', 'angle', -360, 360, (f) => f.shape === 'louver' || f.shape === 'bridge'],
]) registerParamField('sheetform', key, { get label() { return t(label); }, kind, min: lo, max: hi, when });

const finite = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** True when the numbers of a form read from a file are in range (the reader's check). */
export function formNumbersOk(f) {
  return FORM_SHAPES.includes(f.shape) && finite(f.diameter, 0.1, 1000) && finite(f.depth, 0.01, 1000) && finite(f.top, 0, 1000) && finite(f.length, 0.1, 1000)
    && finite(f.width, 0.1, 1000) && finite(f.height, 0.01, 1000) && finite(f.angle, -360, 360);
}

/** The words that refuse a size against the sheet thickness th, or null when the size is fine. */
export function formSizeProblem(f, th) {
  const n = (v) => +(+v).toFixed(4);
  switch (f.shape) {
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
  }
  return t('sheet.form.err.shape');
}

const rot = (p, c, a) => [c[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), c[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
export const circleSegs = (res) => Math.max(24, Math.min(96, Math.round(res || 64)));

/** The footprint of a form with its middle at `c` (the wall's own 2-D coordinates): { loop (counter-clockwise), circle: {c, r} | null, reach (the farthest corner from the middle) }. */
export function formFootprint(f, c, res) {
  const a = (f.shape === 'louver' || f.shape === 'bridge' ? f.angle : 0) * Math.PI / 180;
  if (f.shape === 'dimple' || f.shape === 'emboss') {
    const R = f.diameter / 2, n = circleSegs(res);
    return { loop: Array.from({ length: n }, (_, k) => [c[0] + R * Math.cos(2 * Math.PI * k / n), c[1] + R * Math.sin(2 * Math.PI * k / n)]), circle: { c: [...c], r: R }, reach: R };
  }
  const hl = f.length / 2, hw = f.width / 2;
  return { loop: [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map((p) => rot(p, c, a)), circle: null, reach: Math.hypot(hl, hw) };
}

/**
 * The two tools of a form in its own frame (x along the length, y across; the footprint's middle at the origin; the wall fills
 * z = 0 … th), as manifolds of `M`: { add, cut }. `T` keeps the kernel's temporaries (ctx.T).
 */
export function formTools(M, T, f, th, res) {
  const eps = 0.25 * th, h = f.shape === 'louver' || f.shape === 'bridge' ? f.height : f.depth;
  const pair = (make) => ({ add: make(th, th - eps), cut: make(0, -eps) });   // (the wall's z of the surface line's foot, the tool's lowest z)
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
