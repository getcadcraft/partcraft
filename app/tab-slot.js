/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * tab-slot.js — 0.15 MW.753: the Tab and slot feature's data and tab layout (DOM-free; Node tests read it too). Solids: tab-slot-mesh.js.
 *   tabslot { faces: [FaceRef of plate A (a side face or its joint end), FaceRef of plate B (the face A stands on)],
 *             layout: 'count' | 'spacing', count, spacing (mm, centre to centre), length (mm; 0 = worked out),
 *             margin (mm kept free at each end of the joint), gap (mm on each side of a tab), relief (mm cutter diameter; 0 = none),
 *             style: absent = tab and slot, 'finger' = finger joint (MW.857: two plates meeting at a corner, fingers along the whole
 *             edge; count = fingers in all, at least 2; with layout 'spacing', spacing = the finger width; length and margin unused) }
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const TAB_LAYOUTS = ['count', 'spacing'];
export const TAB_STYLES = ['tab', 'finger'];
export const isFinger = (f) => f.style === 'finger';
export const MAX_TABS = 100;
/** The least material left between two slots, mm. */
export const MIN_BETWEEN = 0.2;

export const TABSLOT_LABELS = { get tabslot() { return t('model.feature.tabslot'); } };
export const TABSLOT_BASE = { tabslot: 'TabSlot' };
export const TABSLOT_ICONS = { tabslot: 'layout-split' };
export const TABSLOT_DEFAULTS = {
  tabslot: () => ({ faces: [], layout: 'count', count: 3, spacing: 30, length: 0, margin: 5, gap: 0.1, relief: 0 }),
};

const label = (key) => ({ get label() { return t('tabslot.field.' + key); } });
registerParamField('tabslot', 'count', { ...label('count'), kind: 'count', min: 1, max: MAX_TABS });
registerParamField('tabslot', 'spacing', { ...label('spacing'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('tabslot', 'length', { ...label('length'), kind: 'length', min: 0, max: 1e5 });
registerParamField('tabslot', 'margin', { ...label('margin'), kind: 'length', min: 0, max: 1e5 });
registerParamField('tabslot', 'gap', { ...label('gap'), kind: 'length', min: 0, max: 100 });
registerParamField('tabslot', 'relief', { ...label('relief'), kind: 'length', min: 0, max: 1000 });

const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const R = (v) => +Number(v).toFixed(3);

/** [message key, values] for the one thing wrong with the numbers and choices, or null. The joint itself is checked when it is built. */
export function tabSlotProblem(f) {
  if (f.style !== undefined && !TAB_STYLES.includes(f.style)) return ['tabslot.err.style'];
  if (!TAB_LAYOUTS.includes(f.layout)) return ['tabslot.err.layout'];
  if (isFinger(f) && f.layout === 'count' && !(Number.isInteger(f.count) && f.count >= 2 && f.count <= MAX_TABS)) return ['tabslot.err.fingers', { max: MAX_TABS }];
  if (f.layout === 'count' && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= MAX_TABS)) return ['tabslot.err.count', { max: MAX_TABS }];
  if (f.layout === 'spacing' && !fin(f.spacing, 1e-6, 1e5)) return ['tabslot.err.spacing'];
  if (!fin(f.length, 0, 1e5)) return ['tabslot.err.length'];
  if (!fin(f.margin, 0, 1e5)) return ['tabslot.err.margin'];
  if (!fin(f.gap, 0, 100)) return ['tabslot.err.gap'];
  if (!fin(f.relief, 0, 1000)) return ['tabslot.err.relief'];
  return null;
}

/**
 * Where the tabs go along a joint L long: { len, centers } (mm from the joint's start) or { err: [key, values] }.
 * count: the first tab starts at the margin and the last ends at it (one tab sits in the middle); length 0 = tabs as long as the spaces.
 * spacing: as many as fit at that pitch, centred on the joint; length 0 = half the pitch.
 */
export function tabLayout(f, L) {
  const room = L - 2 * f.margin, gap = f.gap;
  if (!(room > 0)) return { err: ['tabslot.err.no_room', { length: R(L), margin: R(f.margin) }] };
  let len, centers;
  if (f.layout === 'count') {
    const n = f.count;
    len = f.length > 0 ? f.length : room / (2 * n - 1);
    const between = n > 1 ? (room - n * len) / (n - 1) - 2 * gap : Infinity;
    if (len > room + 1e-9 || between < MIN_BETWEEN - 1e-9) return { err: ['tabslot.err.too_many', { n, len: R(len), length: R(L) }] };
    centers = n === 1 ? [L / 2] : Array.from({ length: n }, (_, i) => f.margin + len / 2 + i * (room - len) / (n - 1));
  } else {
    const p = f.spacing;
    len = f.length > 0 ? f.length : p / 2;
    if (p - len - 2 * gap < MIN_BETWEEN - 1e-9) return { err: ['tabslot.err.tight', { len: R(len), spacing: R(p) }] };
    if (len > room + 1e-9) return { err: ['tabslot.err.no_room', { length: R(L), margin: R(f.margin) }] };
    const n = Math.floor((room - len) / p + 1e-9) + 1;
    if (n > MAX_TABS) return { err: ['tabslot.err.count', { max: MAX_TABS }] };
    centers = Array.from({ length: n }, (_, i) => L / 2 + (i - (n - 1) / 2) * p);
  }
  return { len, centers };
}

/**
 * The fingers of a finger joint L long between plates, the thinner `thin` mm: { n, len } (equal widths, no end margin) or
 * { err: [key, values] }. By width: the whole number of fingers nearest to L over the typed width, at least 2.
 * A finger, the gap taken off it, stays at least half as wide as the thinner plate is thick.
 */
export function fingerLayout(f, L, thin) {
  const n = f.layout === 'count' ? f.count : Math.max(2, Math.round(L / f.spacing));
  if (n > MAX_TABS) return { err: ['tabslot.err.fingers', { max: MAX_TABS }] };
  const len = L / n, least = Math.max(thin / 2, MIN_BETWEEN);
  if (len - f.gap < least - 1e-6) return { err: ['tabslot.err.finger_thin', { n, len: R(len), length: R(L), t: R(thin), min: R(least + f.gap) }] };
  return { n, len };
}

/** Read one Tab and slot from a file (untrusted). `c` is part.js's reader context. Throws Error with a plain message. */
export function readTabSlot(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length === 2, 'tabslot.file.bad.faces');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => fin(x, -1e9, 1e9))), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  Object.assign(g, { layout: f.layout, count: f.count, spacing: f.spacing, length: f.length, margin: f.margin, gap: f.gap, relief: f.relief });
  if (f.style !== undefined && f.style !== 'tab') g.style = f.style;
  need(tabSlotProblem({ ...g, count: g.count, layout: g.layout }) === null, 'tabslot.file.bad.size');
}

export const usesTabSlot = (part) => part.features.some((f) => f.type === 'tabslot');
export const usesFingerJoint = (part) => part.features.some((f) => f.type === 'tabslot' && isFinger(f));
