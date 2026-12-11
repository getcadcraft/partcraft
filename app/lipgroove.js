/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * lipgroove.js — 0.14 MW.148: the Lip and groove feature's data (DOM-free; Node tests read it too). Solids: lipgroove-mesh.js.
 *   lipgroove { faces: [FaceRef] (the one flat rim face: a ring, outer loop and one opening),
 *               mode: 'lip' | 'groove', side: 'inner' | 'outer' | 'middle',
 *               width, height (a groove's depth before the gap), gap (per side; only the groove is cut with it),
 *               taper (degrees, 0 to 10), chamfer (the lip's leading edges; 0 = none) }
 * With the same side, width, height and taper on both halves the lip enters the groove with `gap` beside it and under it.
 */
import { registerParamField } from './params-part.js';
import { BOXLID_FITS } from './boxlid.js';
import { t } from './i18n.js';

export const LIP_MODES = ['lip', 'groove'];
export const LIP_SIDES = ['inner', 'outer', 'middle'];
export const LIP_FITS = BOXLID_FITS;
export const MAX_TAPER = 10;
/** A groove leaves at least this much wall on each side that has wall (mm). */
export const MIN_WALL_LEFT = 0.4;
/** What Copy sizes carries from one half to the other. */
export const SIZE_KEYS = ['side', 'width', 'height', 'gap', 'taper', 'chamfer'];

export const LIPGROOVE_LABELS = { get lipgroove() { return t('model.feature.lipgroove'); } };
export const LIPGROOVE_BASE = { lipgroove: 'LipGroove' };
export const LIPGROOVE_ICONS = { lipgroove: 'front' };
export const LIPGROOVE_DEFAULTS = {
  lipgroove: () => ({ faces: [], mode: 'lip', side: 'inner', width: 1.2, height: 1.5, gap: BOXLID_FITS.normal, taper: 0, chamfer: 0 }),
};

const label = (key) => ({ get label() { return t('lipgroove.field.' + key); } });
registerParamField('lipgroove', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('lipgroove', 'height', { ...label('height'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('lipgroove', 'gap', { ...label('gap'), kind: 'length', min: 0, max: 100 });
registerParamField('lipgroove', 'taper', { ...label('taper'), kind: 'angle', min: 0, max: MAX_TAPER });
registerParamField('lipgroove', 'chamfer', { ...label('chamfer'), kind: 'length', min: 0, max: 1e5 });

const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const R = (v) => +Number(v).toFixed(4);

/** [message key, values] for the one thing wrong with the numbers and choices, or null. The wall is checked when it is built. */
export function lipgrooveProblem(f) {
  if (!LIP_MODES.includes(f.mode)) return ['lipgroove.err.mode'];
  if (!LIP_SIDES.includes(f.side)) return ['lipgroove.err.side'];
  if (!(fin(f.width, 1e-6, 1e5) && fin(f.height, 1e-6, 1e5))) return ['lipgroove.err.positive'];
  if (!fin(f.gap, 0, 100)) return ['lipgroove.err.gap'];
  if (!fin(f.taper, 0, MAX_TAPER)) return ['lipgroove.err.taper', { max: MAX_TAPER }];
  if (!fin(f.chamfer, 0, 1e5)) return ['lipgroove.err.chamfer_neg'];
  if (f.mode === 'lip') {
    if (f.chamfer >= f.height) return ['lipgroove.err.chamfer', { max: R(f.height) }];
    if (!(f.width - 2 * (f.height * Math.tan(f.taper * Math.PI / 180) + f.chamfer) > 1e-6)) return ['lipgroove.err.tip'];
  } else {
    const d = f.height + f.gap;
    if (!(f.width + 2 * f.gap - 2 * d * Math.tan(f.taper * Math.PI / 180) > 1e-6)) return ['lipgroove.err.tip'];
  }
  return null;
}

/** The groove's own sizes (a lip's are the typed ones): { width, depth } in mm. */
export const cutSizes = (f) => ({ width: f.width + 2 * f.gap, depth: f.height + f.gap });

/**
 * The wall left beside the lip or groove on the rim: { inside, outside } in mm (null = nothing is meant to be left on that side:
 * a lip or groove on the inner side is flush with, or open to, the inside). rim = { wall: the narrowest wall width }.
 */
export function wallBeside(f, rim) {
  const w = rim.wall, over = f.mode === 'groove' ? f.gap : 0;
  if (f.side === 'inner') return { inside: null, outside: w - f.width - over };
  if (f.side === 'outer') return { inside: w - f.width - over, outside: null };
  const each = (w - f.width) / 2 - over;
  return { inside: each, outside: each };
}

/** The sizes of one feature as Copy sizes takes them. */
export const sizesOf = (f) => Object.fromEntries(SIZE_KEYS.map((k) => [k, f[k]]));

/** Are these (untrusted) sizes usable? */
export const goodSizes = (s) => !!s && LIP_SIDES.includes(s.side) && fin(s.width, 1e-6, 1e5) && fin(s.height, 1e-6, 1e5)
  && fin(s.gap, 0, 100) && fin(s.taper, 0, MAX_TAPER) && fin(s.chamfer, 0, 1e5);

/** Read one Lip and groove from a file (untrusted). `c` is part.js's reader context. Throws Error with a plain message. */
export function readLipgroove(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length === 1, 'lipgroove.file.bad.rim');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => fin(x, -1e9, 1e9))), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  need(LIP_MODES.includes(f.mode) && goodSizes(f), 'lipgroove.file.bad.size');
  Object.assign(g, { mode: f.mode, ...sizesOf(f) });
}

export const usesLipgroove = (part) => part.features.some((f) => f.type === 'lipgroove');
