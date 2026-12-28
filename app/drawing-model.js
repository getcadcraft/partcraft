/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-model.js (0.12 ORS4.12): what a part's drawing is made of, as saved in the part file (part.drawing). DOM-free.
 * drawing-map.js turns a placed view into a sheet <-> model mapping, drawing-views.js makes the geometry of the added views,
 * drawing.js composeSheet lays a sheet out. Dimensions, notes and tables are built on this (see docs/apps/partcraft.md,
 * "The drawing model").
 *
 * The fields of 0.1 to 0.11 keep their meaning (they are "sheet 1" and its own views), so an older part opens and composes
 * unchanged: section, detail, notes, sheet (paper of sheet 1), title, revisions, holeTable, holeDims. Every field below is
 * optional and written only when used:
 *
 *   projection: 'first'          the whole drawing (absent = third angle)
 *   tangent: 'thin'|'on'         tangent edges in every view (MW.161, drawing-tangent.js; absent = not drawn);
 *                                one view says otherwise in layout[id].tangent ('off'|'thin'|'on')
 *   hiddenEdges: 'off'           hidden (dashed) edges left out of every view (MW.1131; absent = drawn);
 *                                one view says otherwise in layout[id].hiddenEdges ('on'|'off'). (layout[id].hidden is another thing: the view is off the sheet)
 *   layout[id].states: [id…]    assembly drawings (MW.396): saved states of the assembly drawn over that view in phantom lines
 *   standard: 'asme'             ASME's view names, level dimension text, inch figures (absent = ISO) (MW.385)
 *   dimText: 'aligned'|'level', viewNames: 'iso'|'asme'   (absent = as the standard); decimal: 'comma'|'lang' (absent = point);
 *   zeros: 'trim'                no zeros at the end after the decimal mark (absent = kept to the precision) (MW.385)
 *   font: 'serif'|'mono'          the face of every word (absent = sans, Helvetica widths) (MW.385)
 *   language: 'de'                 the language of the words the drawing writes itself (absent = the app's) (MW.385)
 *   lineGroup: 0.25|0.35|0.5|0.7  thick pen mm, thin = half (absent = the fixed pens of before) (MW.385)
 *   portrait: true               sheet 1 stands upright
 *   scale: n                     sheet 1's scale, fixed (absent = picked to fit)
 *   units: { unit, style?, step?, dual? }   inches or both units on every sheet (drawing-units.js, MW.256; absent = mm)
 *   sheets: [{ id:'s2', size?, portrait?, scale?, name? }]     more sheets; sheet 1 is always 's1' and has no entry
 *   views: [view]                added views, ids 'v<n>'
 *     { id, type:'standard', std:'front'|'back'|'left'|'right'|'top'|'bottom'|'iso' }
 *     { id, type:'section', of, line:[[u,v],[u,v]] or three points (aligned: bent at the middle one), flip?, letter }
 *     { id, type:'section', of, line: 4, 6 … points, flip?, letter }          stepped: legs and square steps (MW.193)
 *     { id, type:'section', look:'front'|'top'|'right', at, letter }          (a copy of sheet 1's section)
 *     … a section with a line also: cross:'removed'|'revolved', keepLines?     only the cut shape (MW.752, MW.803, drawing-cross.js): removed
 *       is placed anywhere; revolved lies on its parent at the cut and breaks the lines under it (keepLines: not). An older
 *       PartCraft ignores both fields and draws the whole section.
 *     { id, type:'detail', of, at:[u,v], r, scale: 2|4|5|10, letter, shape?: 'rect'|'outline', pts?, border?: 'circle'|'none' }   (MW.661;
 *       at and r stay round the window; sheet 1's `detail` takes the same three fields)
 *     { id, type:'aux', of, edge:[[u,v],[u,v]], flip?, letter }               looks square to that edge of the parent
 *     { id, type:'aux', face: { name, at }, letter }                           looks square to a face of the part (MW.193)
 *     { id, type:'flat' }                                                      the sheet metal flat pattern
 *     { id, type:'standard', std:'free', frame:{right,up,dir} }                a turned view: any orientation (MW.674)
 *     { id, type:'proj', of, side:'right'|'left'|'top'|'bottom' }              the parent seen from that side (MW.674)
 *   breaks: [{ id:'b<n>', of: viewId, axis:'u'|'v', from, to }]               a long view shortened (from < to, view mm)
 *   breakouts: [{ id:'k<n>', of: viewId, at:[u,v], r, depth? }]               broken-out section inside a circle
 *     … or shape:'rect', pts: two corners; shape:'outline', pts: the corners, smooth? (MW.193; at and r then lie round it)
 *   layout: { viewId: { sheet?, at?:[x,y], scale?, hidden?, free?, labelOffset?:[dx,dy] sheet mm, name? (MW.829), align?:{ to, axis:'h'|'v' } } }
 *   grid: { step }               MW.737: snap grid, mm (absent = off); drawn on screen only, never printed or exported
 *   views[].main: 'front'|'top'|'right'   MW.737: a standard view copied from that view of sheet 1 (it keeps its overall sizes)
 *   nextId: n                    the next number for a new id (ids are never used twice)
 *   cut                          assembly drawings: a hatch per part and parts left uncut (drawing-cut.js, MW.178)
 *   status, statusStamp          the drawing's status and its stamp (MW.131, drawing-status.js)
 *
 * View ids: the built-in 'front', 'top', 'right', 'iso' (sheet 1's, in layout[id] when moved, scaled or hidden), 'section'
 * and 'detail' (sheet 1's single section and detail), and the added 'v<n>'. layout[id].at is the sheet millimetre of the
 * middle of the view's outline on its sheet. Notes (gdt.js) name a view id.
 */
import { t } from './i18n.js';
import { readLines } from './drawing-lines.js';   // MW.1765
import { isPaperKey, customDims, LONG_KEYS } from './drawing-papers.js';   // MW.654
import { readUnits } from './drawing-units.js';   // MW.256
import { isEnd, sheetEnds, S1_KEYS, usesDrawingEnds } from './drawing-ends.js';   // MW.1725: how dimension lines and leaders end
import { pruneFrames, readDims } from './drawing-dim-store.js';   // ORS4.11 dimensions and marks, ORS4.15 the remembered look
import { readBlock as readFavBlock } from './drawing-favorites.js';   // 0.14 MW.330
import { readBorder } from './drawing-border.js';   // MW.663
import { readItems, pruneAttach } from './drawing-items.js';   // ORS4.13 notes, tables, hatch, pictures, free lines, tags, balloons
import { readPartsList } from './asm-parts-list.js';   // ORS4.14
import { readStatus, readStatusStamp } from './drawing-status.js';   // MW.131
import { TANGENT_MODES, asksPerBody } from './drawing-tangent.js';   // MW.161, MW.1272
import { readCut, cutKey } from './drawing-cut.js';   // MW.178
import { isStepped, steppedOk, outlinePoly, selfCrossing, windowRound, MAX_STEP_POINTS, MAX_OUTLINE_POINTS } from './drawing-shapes2d.js';   // 0.14 MW.193
import { cleanRef } from './topo-refs.js';
import { readColors, readLineColors } from './drawing-color.js';

/** MW.385: the drawing standard (view names today) and the line groups (thick pen, mm; thin = half). */
export const STANDARDS = ['iso', 'asme'];
export const LINE_GROUPS = [0.25, 0.35, 0.5, 0.7];
export const FONT_KEYS = ['sans', 'serif', 'mono'];
/** MW.385: the settings a standard fills, each changeable by itself (absent = as the standard; decimal absent = point). */
export const DIM_KEYS = Object.freeze({ dimText: ['aligned', 'level'], decimal: ['comma', 'lang'], zeros: ['trim'], viewNames: ['iso', 'asme'] });
export const BUILTIN_VIEWS = ['front', 'top', 'right', 'iso', 'section', 'detail'];
export const STANDARD_VIEWS = ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'];
export const VIEW_TYPES = ['standard', 'section', 'detail', 'aux', 'flat', 'proj'];
/** MW.674: the sides a 'proj' view is seen from, as a direction in its parent view. */
export const PROJ_SIDES = { right: [1, 0], left: [-1, 0], top: [0, 1], bottom: [0, -1] };
/** MW.674: true for three unit vectors, square to each other, with right x up = dir (a turned view's frame). */
export function validFrame(f) {
  if (!f || ![f.right, f.up, f.dir].every((a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))) return false;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], [r, u, d] = [f.right, f.up, f.dir];
  if ([r, u, d].some((a) => Math.abs(Math.hypot(...a) - 1) > 1e-6) || Math.abs(dot(r, u)) > 1e-6) return false;
  return Math.hypot(r[1] * u[2] - r[2] * u[1] - d[0], r[2] * u[0] - r[0] * u[2] - d[1], r[0] * u[1] - r[1] * u[0] - d[2]) <= 1e-6;
}
/** MW.674: true when a drawing has a turned view or a projected view (the file then says the newest version). */
export const usesFreeViews = (d) => !!d?.views?.some((v) => v.type === 'proj' || (v.type === 'standard' && v.std === 'free'));
export const LOOKS = ['front', 'top', 'right'];
export const MAX_VIEWS = 60, MAX_SHEETS = 20, MAX_BREAKS = 40;
export const VIEW_SCALES = [10, 5, 2, 1, 1 / 2, 1 / 2.5, 1 / 5, 1 / 10, 1 / 20, 1 / 25, 1 / 50, 1 / 75, 1 / 100, 1 / 200, 1 / 500, 1 / 1000];   // ISO 5455 plus 1:2.5, 1:25, 1:75 (drawing.js SCALES)
const DETAIL_TIMES = [2, 4, 5, 10];   // part.js DETAIL_SCALES
const VIEW_ID = /^v[1-9]\d{0,4}$/, SHEET_ID = /^s([2-9]|[1-9]\d{1,4})$/, BREAK_ID = /^b[1-9]\d{0,4}$/, OUT_ID = /^k[1-9]\d{0,4}$/;

const num = (v, lo = -1e7, hi = 1e7) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const pt = (p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
const apart = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6;
const isViewRef = (s) => typeof s === 'string' && (BUILTIN_VIEWS.includes(s) || VIEW_ID.test(s));
export const sameScale = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(a, b);
export const standardScale = (s) => num(s) && VIEW_SCALES.some((q) => sameScale(q, s));
// MW.1011: a typed scale. The file reader keeps any number inside these limits.
export const SCALE_MIN = 0.001, SCALE_MAX = 100;
export const validScale = (s) => num(s, SCALE_MIN * (1 - 1e-9), SCALE_MAX * (1 + 1e-9));
/** What a person types as a scale: 1:3, 3:1, 1/3, 0.3 or 3 (a comma or a point as the decimal mark) → the number, or null. */
export function parseScale(text) {
  const n = '(\\d+(?:[.,]\\d+)?|[.,]\\d+)';
  const m = new RegExp('^\\s*' + n + '\\s*(?:[:/]\\s*' + n + '\\s*)?$').exec(String(text ?? ''));
  if (!m) return null;
  const v = (q) => Number(q.replace(',', '.'));
  const s = m[2] === undefined ? v(m[1]) : v(m[1]) / v(m[2]);
  return validScale(s) ? s : null;
}
/** MW.1051: how a view is shown: 'lines' (shaded with its lines), 'only' (shaded, no lines), or null (lines). Built-in front, top,
 *  right and the pictorial view, and added standard and projected views; any other kind of view ignores the setting. */
export const SHADE_MODES = ['lines', 'only'];
export const canShade = (d, id) => { const v = addedView(d, id); return v ? (v.type === 'standard' || v.type === 'proj') : ['front', 'top', 'right', 'iso'].includes(id); };
export const shadeOf = (d, id) => { const m = d?.layout?.[id]?.shade; return SHADE_MODES.includes(m) && canShade(d, id) ? m : null; };
/** MW.1051: true when a view is shown shaded (part.js: an older PartCraft would drop the setting, so it refuses the file). */
export const usesShadedViews = (d) => !!d && Object.keys(d.layout || {}).some((id) => shadeOf(d, id));

/** MW.1011: true when a sheet or a view has a scale outside the standard list, or an angle takes a drawn line (an older PartCraft refuses it: the file says a newer version). */
export const usesTypedScale = (d) => !!d && (d.dims || []).some((m) => m.refs?.some((a) => a.k === 'il' || a.k === 'sk'))   /* MW.1057: a point of a drawn shape needs the same file version as a drawn line */ || !!d && [d.scale, ...(d.sheets || []).map((s) => s.scale), ...Object.values(d.layout || {}).map((l) => l?.scale)].some((s) => s !== undefined && s !== null && !standardScale(s));

/** MW.1109: true when a dimension is on the axis of a round face (an angle) or on a circle, arc or bend line of a flat pattern view (part.js: an older PartCraft would refuse the anchor as damaged). */
export const usesFlatDims = (d) => !!d && (d.dims || []).some((m) => m.refs?.some((a) => a.k === 'fc' || a.k === 'fb' || (a.k === 'axis' && m.type === 'angle')));

/** MW.654: a long or custom sheet, a dimension text height (the drawing's or one dimension's) or model line colors; MW.724: a view label height. */
/** MW.726: an edge symbol on the sheet (part.js: an older PartCraft would refuse the note as unknown). */
export const usesEdgeSymbol = (d) => !!d?.notes?.some((n) => n.kind === 'edge');

export const usesSheetControls = (d) => !!(d && (d.textHeight || d.labelHeight || d.lineColors || [d.sheet, ...(d.sheets || []).map((s) => s.size)].some((k) => LONG_KEYS.includes(k) || !!customDims(k))
  || d.dims?.some((m) => m.th) || d.ordinates?.some((m) => m.th)));

/** MW.737: the snap grid's spacing limits (mm). */
export const GRID_MIN = 0.5, GRID_MAX = 200, GRID_DEFAULT = 10;
/** The grid spacing in mm, 0 = no grid. */
export const gridStep = (d) => d?.grid?.step || 0;
/** `v` on the nearest grid line (the origin is the sheet's lower left corner); unchanged with no grid. */
export const snapTo = (v, step) => (step > 0 ? Math.round(Math.round(v / step) * step * 1e6) / 1e6 : v);
/** The move (dx, dy) changed so that the point `p` it moves ends on the grid. */
export const snapMove = (p, dx, dy, step) => (step > 0 ? [snapTo(p[0] + dx, step) - p[0], snapTo(p[1] + dy, step) - p[1]] : [dx, dy]);
/** MW.737: a snap grid, a near or far side dimension or a copied main view (part.js: an older PartCraft would drop it). */
export const usesSheetCopyGrid = (d) => !!(d && (d.grid || d.dims?.some((m) => m.tan) || d.views?.some((v) => v.main)));

/** True when a drawing uses anything of this model (part.js: the file then says version 3). */
export const usesViewSet = (d) => !!(d && (usesDrawingEnds(d) || usesSheetControls(d) || usesMargins(d) || usesSheetCopyGrid(d) || d.border || d.cut || d.colors || d.notes?.some((n) => n.color) || d.units || d.tangent || d.hiddenEdges || d.status || d.statusStamp || d.projection || d.standard || d.dimText || d.decimal || d.zeros || d.viewNames || d.lineGroup || d.font || d.language || d.portrait || d.scale || d.sheets?.length || d.views?.length || d.breaks?.length || d.breakouts?.length || (d.layout && Object.keys(d.layout).length)
  || d.dims?.length || d.marks?.length || d.ordinates?.length || d.noOverall || d.stamp || d.notes?.some((n) => n.ref)   // ORS4.11 / ORS4.15
  || d.favorites?.length || d.items?.length || d.partsList || d.revisions?.some((r) => r.rid || r.issued) || d.notes?.some((n) => n.kind === 'weld' || n.kind === 'edge' || n.param || n.lay || n.allowance)));   // ORS4.13 / ORS4.14

/** The letters of sheet 1's section and detail are A and B; added views take the next free one (no I, O, Q: they read as digits). */
export const LETTERS = 'CDEFGHJKLMNPRSTUVWXYZ'.split('');
export function nextLetter(d) {
  const used = new Set((d.views || []).map((v) => v.letter).filter(Boolean));
  for (let n = 0; n < 40; n++) for (const L of LETTERS) { const s = n ? L + n : L; if (!used.has(s)) return s; }
  return 'Z99';
}

// ---------------------------------------------------------------- ids, sheets, views
export function newId(d, prefix) {
  const all = [...(d.views || []), ...(d.sheets || []), ...(d.breaks || []), ...(d.breakouts || []), ...(d.dims || []), ...(d.marks || []), ...(d.items || []), ...(d.ordinates || [])];   // ORS4.11: one counter for every id
  const n = Math.max(d.nextId || 1, prefix === 's' ? 2 : 1, ...all.map((x) => Number(x.id.slice(1)) + 1));
  d.nextId = n + 1;
  return prefix + n;
}

// MW.1253: the built-in border stands this far in from each edge of the paper (mm); a sheet may set its own four
export const BUILT_MARGIN = 10;
export const MARGIN_KEYS = Object.freeze(['l', 'r', 't', 'b']);
const builtIn = () => ({ l: BUILT_MARGIN, r: BUILT_MARGIN, t: BUILT_MARGIN, b: BUILT_MARGIN });
/** Margins as typed or from a file → { l, r, t, b } (mm), null when they are the built-in ones, or false when they are not margins. */
export function readMargins(m) {
  if (!m || typeof m !== 'object' || !MARGIN_KEYS.every((k) => typeof m[k] === 'number' && Number.isFinite(m[k]) && m[k] >= 0 && m[k] <= 10000)) return false;
  return MARGIN_KEYS.every((k) => m[k] === BUILT_MARGIN) ? null : { l: m.l, r: m.r, t: m.t, b: m.b };
}
/** Do these margins leave at least half of a W × H sheet inside the border, each way? */
export const marginsFit = (m, W, H) => W - m.l - m.r >= W / 2 - 1e-9 && H - m.t - m.b >= H / 2 - 1e-9;
/**
 * The border's frame on a W × H sheet → { l, r, t, b (margins), x0, y0, x1, y1, w, h, own }. `sheet` is an entry of sheetsOf;
 * margins that no longer fit the paper (it was made smaller) give the built-in frame.
 */
export function frameBox(sheet, W, H) {
  const own = !!sheet?.margins && marginsFit(sheet.margins, W, H);
  const m = own ? { ...sheet.margins } : builtIn();
  return { ...m, x0: m.l, y0: m.b, x1: W - m.r, y1: H - m.t, w: W - m.l - m.r, h: H - m.t - m.b, own };
}
/** MW.1253: does the drawing set a border margin (an older PartCraft would drop it)? */
export const usesMargins = (d) => !!(d && (d.margins || d.sheets?.some((s) => s.margins)));

/** Every sheet in order, sheet 1 first: [{ id, size, portrait, scale, name, margins? }]. */
export const sheetsOf = (d) => [{ id: 's1', size: d?.sheet || 'a3', portrait: !!d?.portrait, scale: d?.scale || null, name: '', ...(d?.margins ? { margins: d.margins } : {}), ...sheetEnds(d, 's1') },
  ...(d?.sheets || []).map((s) => ({ id: s.id, size: s.size || d.sheet || 'a3', portrait: !!s.portrait, scale: s.scale || null, name: s.name || '', ...(s.margins ? { margins: s.margins } : {}), ...sheetEnds(d, s.id) }))];

export const addedView = (d, id) => (d?.views || []).find((v) => v.id === id) || null;
export const layoutOf = (d, id) => d?.layout?.[id] || {};
/** The sheet a view is on. */
export function viewSheet(d, id) {
  const v = addedView(d, id);
  if (v?.cross === 'revolved') return viewSheet(d, v.of);   // MW.752: it lies on its parent
  const s = layoutOf(d, id).sheet;
  return s && (d.sheets || []).some((x) => x.id === s) ? s : 's1';
}
/** The ids of the views this drawing asks for (built-ins that are there and not hidden, then the added ones). */
export function viewIds(d) {
  const out = ['front', 'top', 'right', 'iso', ...(d?.section ? ['section'] : []), ...(d?.detail ? ['detail'] : [])].filter((id) => !layoutOf(d, id).hidden);
  return out.concat((d?.views || []).map((v) => v.id));
}
/** The parent a view is drawn from (null for standard, flat and built-in main views). */
export function parentOf(d, id) {
  if (id === 'detail') return d?.detail?.of || null;
  const v = addedView(d, id);
  return v && v.of ? v.of : null;
}
/** The view `id` and every view made from it, directly or through another. */
export function descendants(d, id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const k of ['detail', ...(d.views || []).map((v) => v.id)]) if (parentOf(d, k) === out[i] && !out.includes(k)) out.push(k);
  return out;
}

/**
 * What a view lines up with when the person has not said otherwise: { to, axis:'fold' } (along the projection direction)
 * or null. Top and right line up with front; a section drawn from a line, and an auxiliary view, with their parent.
 */
export function defaultAlign(d, id) {
  if (id === 'top' || id === 'right') return { to: 'front', axis: 'fold' };
  const v = addedView(d, id);
  if (v?.cross) return null;   // MW.752: a removed section is placed freely, a revolved one by its cut
  if (v && ((v.type === 'aux' && !v.face) || v.type === 'proj' || (v.type === 'section' && v.line))) return { to: v.of, axis: 'fold' };   // MW.193: a view on a face is not lined up
  return null;
}
/** The alignment in force: the person's own, else the default unless it was broken (layout.free). */
export function alignOf(d, id) {
  const l = layoutOf(d, id);
  if (l.align) return l.align;
  return l.free ? null : defaultAlign(d, id);
}

export function setLayout(d, id, patch) {
  const next = { ...layoutOf(d, id), ...patch };
  for (const [k, v] of Object.entries(next)) if (v === undefined || v === null || v === false || (k === 'sheet' && v === 's1')) delete next[k];
  const all = { ...(d.layout || {}) };
  if (Object.keys(next).length) all[id] = next; else delete all[id];
  if (Object.keys(all).length) d.layout = all; else delete d.layout;
}

/** Add a view (def without id) to a sheet → its id. Sections, details and auxiliary views get a letter. */
export function addView(d, def, sheetId = 's1') {
  if ((d.views || []).length >= MAX_VIEWS) throw new Error(t('draw.err.too_many_views', { n: MAX_VIEWS }));
  const v = { id: newId(d, 'v'), ...def };
  if (['section', 'detail', 'aux'].includes(v.type) && !v.letter) v.letter = nextLetter(d);
  d.views = [...(d.views || []), v];
  if (sheetId !== 's1') setLayout(d, v.id, { sheet: sheetId });
  inheritHidden(d, v.id, v.of || (v.type === 'section' ? v.look : null));
  return v.id;
}

/** MW.1580: the bodies view `id` itself leaves out (layout[id].hideBodies). */
export const ownHidden = (d, id) => d?.layout?.[id]?.hideBodies || [];
export function setHideBodies(d, id, list) {
  const all = cleanHidden(list);
  setLayout(d, id, { hideBodies: all.length ? all : null });
}
/** MW.1580: a view made from another starts with a copy of what that one leaves out, and is its own afterwards. */
export function inheritHidden(d, id, from) {
  if (from && ownHidden(d, from).length) setHideBodies(d, id, ownHidden(d, from));
}
/** MW.1272: the bodies view `id` leaves out: the ones its saved view (or its parent view's) hides; MW.1580: and its own. */
export function viewHide(d, id) {
  const out = new Set(ownHidden(d, id));
  for (let k = id, n = 0; k && n < 50; k = parentOf(d, k), n++) {
    const s = d?.layout?.[k]?.saved;
    if (s) { for (const b of s.hide?.bodies || []) out.add(b); break; }
  }
  return out;
}
const cleanHidden = (raw) => (Array.isArray(raw) ? [...new Set(raw.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 400))].slice(0, MAX_BODY_KEYS) : []);
/** MW.1580: true when a view leaves bodies out by itself (part.js: an older PartCraft would draw them). */
export const usesHiddenBodies = (d) => !!(d?.layout && Object.values(d.layout).some((l) => l?.hideBodies?.length));

const dropFrom = (d, key, keep) => { if (!d[key]) return; d[key] = d[key].filter(keep); if (!d[key].length) delete d[key]; };

/** Take a view away, with the views made from it, their breaks, notes and placements. A built-in main view is hidden. */
export function removeView(d, id) {
  const gone = descendants(d, id);
  const isGone = (k) => gone.includes(k);
  for (const k of gone) {
    if (k === 'section') d.section = null;
    else if (k === 'detail') d.detail = null;
    dropFrom(d, 'breaks', (b) => b.of !== k);
    dropFrom(d, 'breakouts', (b) => b.of !== k);
    if (['front', 'top', 'right', 'iso'].includes(k)) { setLayout(d, k, { hidden: true, at: null, align: null }); continue; }
    if (d.layout) { delete d.layout[k]; if (!Object.keys(d.layout).length) delete d.layout; }
  }
  dropFrom(d, 'views', (v) => !isGone(v.id));
  d.notes = (d.notes || []).filter((n) => !isGone(n.view));
  dropFrom(d, 'dims', (q) => !isGone(q.view));   // ORS4.11
  dropFrom(d, 'marks', (q) => !isGone(q.view));
  dropFrom(d, 'ordinates', (q) => !isGone(q.view));   // MW.188
  dropFrom(d, 'items', (q) => !q.view || !isGone(q.view));   // ORS4.13: leaders, balloons and hatches go with their view
  if (d.holeTable && isGone(d.holeTable.view)) delete d.holeTable;
  for (const [k, l] of Object.entries(d.layout || {})) if (l.align && isGone(l.align.to)) setLayout(d, k, { align: null });
  return gone;
}

/** Bring a hidden built-in main view back. */
export const showView = (d, id) => setLayout(d, id, { hidden: null });

/**
 * MW.661: the region of a detail view. shape 'rect' (pts = two opposite corners) or 'outline' (pts = the corners); none = the
 * circle of before. at and r always stay round the region. border: none = as the region, 'circle', or 'none' (hidden).
 */
export function reshapeDetail(def, { shape, pts, at, r }) {
  if (shape === 'rect' || shape === 'outline') {
    const q = { shape, pts: pts.map((p) => [...p]) };
    setWindow(q);   // refuses a crossing or empty one before the view is touched
    Object.assign(def, q);
  } else {
    delete def.shape; delete def.pts;
    if (at) def.at = [...at];
    if (r) def.r = r;
  }
}

/** MW.661: the region and border of a detail read from an untrusted file, onto `out`. */
export function readDetailRegion(src, out, need) {
  if (src.shape !== undefined && src.shape !== 'circle') {
    need((src.shape === 'rect' || src.shape === 'outline') && Array.isArray(src.pts) && src.pts.every(pt) && (src.shape === 'rect' ? src.pts.length === 2 : src.pts.length >= 3 && src.pts.length <= MAX_OUTLINE_POINTS));
    try { reshapeDetail(out, src); } catch { need(false); }
  }
  if (src.border !== undefined && src.border !== 'shape') { need(src.border === 'circle' || src.border === 'none'); out.border = src.border; }
}

/** MW.661: true when a detail view has a region that is not a circle, or another border. */
export const usesDetailShapes = (d) => !!(d && [d.detail, ...(d.views || []).filter((v) => v.type === 'detail')].some((q) => q && (q.shape || q.border)));

/** MW.829: a view's name of the person's own, layout[view].name; '' = the automatic name. */
export const VIEW_NAME_MAX = 80;
/** Typed or read text → { name, cut, lines }: line breaks become spaces, other control characters go, and it is cut at VIEW_NAME_MAX. */
export function cleanViewName(text) {
  const raw = String(text ?? ''), lines = /[\r\n\u0085\u2028\u2029]/.test(raw.trim());
  const all = [...raw.replace(/[\t\r\n\u0085\u2028\u2029]+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()];
  return { name: all.slice(0, VIEW_NAME_MAX).join('').trim(), cut: all.length > VIEW_NAME_MAX, lines };
}
export const viewNameOf = (d, id) => (d ? layoutOf(d, id).name || '' : '');
export const setViewName = (d, id, text) => setLayout(d, id, { name: cleanViewName(text).name || null });
/** True when a view has a name of its own (part.js: an older PartCraft would drop it). */
export const usesViewNames = (d) => !!(d?.layout && Object.values(d.layout).some((l) => l?.name));

export function moveToSheet(d, id, sheetId) { setLayout(d, id, { sheet: sheetId, at: null, align: null }); }

/** A second copy of a view on a sheet → the new view's id (its breaks and broken-out sections come along; notes do not). */
export function copyView(d, id, sheetId = 's1') {
  let def;
  const v = addedView(d, id);
  // a copy is the same view shown again, so it keeps the letter (and its cutting line is drawn once)
  if (v) { const { id: _id, ...rest } = v; def = JSON.parse(JSON.stringify(rest)); }
  else if (['front', 'top', 'right', 'iso'].includes(id)) def = { type: 'standard', std: id };
  else if (id === 'section' && d.section) def = { type: 'section', look: d.section.of, letter: 'A', ...(d.section.at !== undefined ? { at: d.section.at } : {}) };
  else if (id === 'detail' && d.detail) def = { type: 'detail', of: d.detail.of, at: [...d.detail.at], r: d.detail.r, scale: d.detail.scale, letter: 'B', ...(d.detail.shape ? { shape: d.detail.shape, pts: d.detail.pts.map((p) => [...p]) } : {}), ...(d.detail.border ? { border: d.detail.border } : {}) };
  else throw new Error(t('draw.err.no_view'));
  const made = addView(d, def, sheetId);
  const l = layoutOf(d, id);
  if (l.scale) setLayout(d, made, { scale: l.scale });
  if (l.tangent) setLayout(d, made, { tangent: l.tangent });   // MW.161
  if (l.hiddenEdges) setLayout(d, made, { hiddenEdges: l.hiddenEdges });   // MW.1131
  if (l.lines) setLayout(d, made, { lines: JSON.parse(JSON.stringify(l.lines)) });   // MW.1765
  if (l.name) setLayout(d, made, { name: l.name });   // MW.829
  if (l.perBody) setLayout(d, made, { perBody: JSON.parse(JSON.stringify(l.perBody)) });   // MW.1272
  if (l.saved) setLayout(d, made, { saved: JSON.parse(JSON.stringify(l.saved)) });
  if (l.hideBodies) setHideBodies(d, made, l.hideBodies);   // MW.1580
  for (const b of (d.breaks || []).filter((q) => q.of === id)) addBreak(d, { of: made, axis: b.axis, from: b.from, to: b.to });
  for (const b of (d.breakouts || []).filter((q) => q.of === id)) addBreakout(d, { ...JSON.parse(JSON.stringify(b)), of: made });
  return made;
}

export function addSheet(d, props = {}) {
  if ((d.sheets || []).length + 1 >= MAX_SHEETS) throw new Error(t('draw.err.too_many_sheets', { n: MAX_SHEETS }));
  const s = { id: newId(d, 's'), ...props };
  d.sheets = [...(d.sheets || []), s];
  return s.id;
}
export function setSheet(d, id, patch) {
  const set = (o, k, v) => { if (v === undefined || v === null || v === false || v === '') delete o[k]; else o[k] = v; };
  if (id === 's1') {
    for (const [k, v] of Object.entries(patch)) set(d, k === 'size' ? 'sheet' : S1_KEYS[k] || k, k === 'size' && v === 'a3' ? null : v);
    return;
  }
  const s = (d.sheets || []).find((x) => x.id === id);
  if (s) for (const [k, v] of Object.entries(patch)) set(s, k, v);
}
/** Delete an added sheet; the views on it go back to sheet 1 (nothing drawn is lost). → how many views moved. */
export function removeSheet(d, id) {
  if (id === 's1') return 0;
  const moved = viewIds(d).filter((k) => viewSheet(d, k) === id);
  for (const [k, l] of Object.entries(d.layout || {})) if (l.sheet === id) setLayout(d, k, { sheet: null, at: null });
  for (const q of d.items || []) if (q.sheet === id) q.sheet = 's1';   // ORS4.13: nothing drawn is lost
  if (d.partsList?.sheet === id) { delete d.partsList.sheet; delete d.partsList.at; }
  dropFrom(d, 'sheets', (s) => s.id !== id);
  return moved.length;
}

const overlaps = (list, b) => list.some((q) => q.of === b.of && q.axis === b.axis && b.from < q.to - 1e-9 && b.to > q.from + 1e-9);
export function addBreak(d, b) {
  const [from, to] = [Math.min(b.from, b.to), Math.max(b.from, b.to)];
  const next = { of: b.of, axis: b.axis, from, to };
  if (!(to - from > 1e-6)) throw new Error(t('draw.err.break_empty'));
  if (overlaps(d.breaks || [], next)) throw new Error(t('draw.err.break_overlap'));
  if ((d.breaks || []).length >= MAX_BREAKS) throw new Error(t('draw.err.too_many_views', { n: MAX_BREAKS }));
  const q = { id: newId(d, 'b'), ...next };
  d.breaks = [...(d.breaks || []), q];
  return q.id;
}
export const removeBreak = (d, id) => dropFrom(d, 'breaks', (b) => b.id !== id);
export function addBreakout(d, b) {
  if ((d.breakouts || []).length >= MAX_BREAKS) throw new Error(t('draw.err.too_many_views', { n: MAX_BREAKS }));
  const q = { id: newId(d, 'k'), of: b.of, at: b.at, r: b.r, ...(b.depth !== undefined && b.depth !== null ? { depth: b.depth } : {}) };
  if (b.shape && b.shape !== 'circle') {   // MW.193
    Object.assign(q, { shape: b.shape, pts: b.pts.map((p) => [...p]), ...(b.shape === 'outline' && b.smooth ? { smooth: true } : {}) });
    setWindow(q);
  }
  d.breakouts = [...(d.breakouts || []), q];
  return q.id;
}
export const removeBreakout = (d, id) => dropFrom(d, 'breakouts', (b) => b.id !== id);

/** MW.193: refuse a window that crosses itself or opens nothing, and keep at and r round it. */
export function setWindow(q) {
  if (q.shape === 'rect') {
    const [a, c] = q.pts;
    if (!(Math.abs(a[0] - c[0]) > 1e-3 && Math.abs(a[1] - c[1]) > 1e-3)) throw new Error(t('draw.err.window_empty'));
  } else if (selfCrossing(outlinePoly(q))) throw new Error(t('draw.err.outline_crosses'));
  const w = windowRound(q);
  q.at = w.at; q.r = w.r;
}

/** MW.193: true when the drawing holds a stepped section, a view on a face or a window that is not round. */
export const usesStepsFacesWindows = (d) => !!(d?.views?.some((v) => v.face || (v.type === 'section' && isStepped(v.line))) || d?.breakouts?.some((b) => b.shape));

/**
 * The breaks a view is drawn with: its own, and (so the views stay lined up) front's across breaks on the top view and its
 * up breaks on the right view, and the same the other way round, while those two are lined up with front.
 */
export function breaksFor(d, id) {
  const all = d?.breaks || [];
  const own = all.filter((b) => b.of === id);
  const add = (of, axis) => { for (const b of all) if (b.of === of && b.axis === axis && !overlaps(own, { ...b, of: id })) own.push({ ...b, of: id }); };
  const lined = (k) => alignOf(d, k)?.axis === 'fold' && viewSheet(d, k) === viewSheet(d, 'front') && !layoutOf(d, k).scale && !layoutOf(d, 'front').scale;
  if (id === 'top' && lined('top')) add('front', 'u');
  if (id === 'right' && lined('right')) add('front', 'v');
  if (id === 'front') { if (lined('top')) add('top', 'u'); if (lined('right')) add('right', 'v'); }
  return own.sort((a, b) => a.axis.localeCompare(b.axis) || a.from - b.from);
}

/** What the geometry of the added views depends on (the views must be made again when this changes). */
export const geometryKey = (d) => JSON.stringify([d?.section || null, d?.views || [], d?.breakouts || [], ...(d?.cut ? [cutKey(d.cut)] : []), ...saidByBody(d)]);
/** MW.1272: what of per body choices and saved views changes the geometry that is made. */
const saidByBody = (d) => {
  const rows = Object.entries(d?.layout || {}).filter(([, l]) => l.saved).map(([k, l]) => [k, l.saved.hide?.bodies || []]);
  const own = Object.entries(d?.layout || {}).filter(([, l]) => l.hideBodies?.length).map(([k, l]) => [k, l.hideBodies]);   // MW.1580
  return asksPerBody(d) || rows.length || own.length ? [['by-body', asksPerBody(d), rows, ...(own.length ? [own] : [])]] : [];
};

// ---------------------------------------------------------------- MW.1272: hidden and tangent edges body by body
const BODY_KEY = /^[A-Za-z0-9_:@#-]{1,120}$/, MAX_BODY_KEYS = 2000;
/** Say how view `id` draws body `body` ({ hiddenEdges?, tangent? }; null takes a say back). Empty entries are dropped. */
export function setPerBody(d, id, body, patch) {
  const all = { ...(layoutOf(d, id).perBody || {}) };
  const next = { ...(all[body] || {}), ...patch };
  for (const [k, v] of Object.entries(next)) if (!v) delete next[k];
  if (Object.keys(next).length) all[body] = next; else delete all[body];
  setLayout(d, id, { perBody: Object.keys(all).length ? all : null });
}
function readPerBody(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  for (const [k, e] of Object.entries(raw).slice(0, MAX_BODY_KEYS)) {
    if (!BODY_KEY.test(k) || !e || typeof e !== 'object') continue;
    const o = {};
    if (e.hiddenEdges === 'on' || e.hiddenEdges === 'off') o.hiddenEdges = e.hiddenEdges;
    if (TANGENT_MODES.includes(e.tangent)) o.tangent = e.tangent;
    if (Object.keys(o).length) out[k] = o;
  }
  return Object.keys(out).length ? out : null;
}
/** layout[view].saved of a file: { id of a saved view, follow, hide: { bodies } as last taken from it } or null. */
function readSaved(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !/^v[1-9]\d{0,8}$/.test(raw.id)) return null;
  const bodies = Array.isArray(raw.hide?.bodies) ? raw.hide.bodies.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 400).slice(0, 50000) : [];
  return { id: raw.id, follow: raw.follow === true && raw.gone !== true, ...(raw.gone === true ? { gone: true } : {}), hide: { bodies } };
}

// ---------------------------------------------------------------- reading an untrusted file
/** Check the fields of this model in a file's drawing `d` and write the clean ones into `out`, or throw Error. */
export function readViewSet(d, out) {
  readDims(d, out);   // ORS4.11 / ORS4.15
  readItems(d, out);   // ORS4.13
  pruneFrames(out);   // MW.1755: a frame whose dimension is not there is let go
  pruneAttach(out);   // MW.79: a symbol or item whose alignment line is not there is let go
  if (d.favorites !== undefined) { const fv = readFavBlock(d.favorites); if (fv.length) out.favorites = fv; }   // 0.14 MW.330: the favorites its symbols were made from; a bad one is dropped
  if (d.hideGuides === true) out.hideGuides = true;
  for (const k of ['dimEnd', 'leaderEnd', ...Object.values(S1_KEYS)]) if (d[k] !== undefined && d[k] !== null) { if (!isEnd(d[k])) throw new Error(t('draw.err.file_bad')); out[k] = d[k]; }   // MW.1725
  if (d.border !== undefined && d.border !== null) { const b = readBorder(d.border); if (!b) throw new Error(t('draw.err.file_bad')); out.border = b; }   // MW.663: the person's own border and title block
  if (d.units !== undefined && d.units !== null) { const u = readUnits(d.units); if (!u) throw new Error(t('draw.err.file_bad')); if (u.unit !== 'mm' || u.dual) out.units = u; }   // MW.256
  const status = readStatus(d.status), statusStamp = readStatusStamp(d.statusStamp);   // MW.131: cleaned, never a reason to refuse the file
  if (status) out.status = status;
  const cut = readCut(d.cut);   // MW.178
  if (cut) out.cut = cut;
  const colors = readColors(d.colors);
  if (colors) out.colors = colors;
  const lineColors = readLineColors(d.lineColors);   // MW.654
  if (lineColors) out.lineColors = lineColors;
  if (statusStamp) out.statusStamp = statusStamp;
  if (d.partsList !== undefined && d.partsList !== null) { const pl = readPartsList(d.partsList); if (!pl) throw new Error(t('draw.err.file_bad')); out.partsList = pl; }   // ORS4.14
  const need = (c) => { if (!c) throw new Error(t('draw.err.file_bad')); };
  const list = (v, max) => { need(Array.isArray(v) && v.length <= max && v.every((x) => x && typeof x === 'object')); return v; };
  const ids = new Set();
  const id = (v, re) => { need(typeof v === 'string' && re.test(v) && !ids.has(v)); ids.add(v); return v; };
  if (d.projection !== undefined && d.projection !== null) { need(d.projection === 'first' || d.projection === 'third'); if (d.projection === 'first') out.projection = 'first'; }
  if (d.standard !== undefined && d.standard !== null) { need(STANDARDS.includes(d.standard)); if (d.standard !== 'iso') out.standard = d.standard; }   // MW.385
  if (d.font !== undefined && d.font !== null) { need(FONT_KEYS.includes(d.font)); if (d.font !== 'sans') out.font = d.font; }   // MW.385: the face of every word on the sheet (absent = the plain sans)
  if (d.language !== undefined && d.language !== null) { need(typeof d.language === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(d.language)); out.language = d.language; }   // MW.385: the language of the words the drawing writes (absent = as the app)
  if (d.lineGroup !== undefined && d.lineGroup !== null) { need(LINE_GROUPS.includes(d.lineGroup)); out.lineGroup = d.lineGroup; }   // MW.385: the thick pen in mm; the thin pen is half of it
  for (const [k, allowed] of Object.entries(DIM_KEYS)) if (d[k] !== undefined && d[k] !== null) { need(allowed.includes(d[k])); out[k] = d[k]; }   // MW.385
  if (d.grid !== undefined && d.grid !== null) { need(typeof d.grid === 'object' && num(d.grid.step, GRID_MIN, GRID_MAX)); out.grid = { step: d.grid.step }; }   // MW.737
  if (d.portrait) out.portrait = true;
  if (d.margins !== undefined && d.margins !== null) { const m = readMargins(d.margins); need(m !== false); if (m) out.margins = m; }   // MW.1253
  if (d.tangent !== undefined && d.tangent !== null) { need(TANGENT_MODES.includes(d.tangent)); if (d.tangent !== 'off') out.tangent = d.tangent; }   // MW.161
  if (d.autoTable !== undefined && d.autoTable !== null && d.autoTable !== false) {   // MW.1136: new drawings start with the configuration table (absent = off)
    if (d.autoTable === true) out.autoTable = true;
    else {
      need(typeof d.autoTable === 'object' && !Array.isArray(d.autoTable));
      const names = (v) => (Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === 'string' && /^[A-Za-z_]\w{0,63}$/.test(c)))].slice(0, 14) : []);
      const cols = names(d.autoTable.cols), props = (Array.isArray(d.autoTable.props) ? d.autoTable.props.filter((c) => typeof c === 'string' && c.length >= 1 && c.length <= 40 && !/[\u0000-\u001f\u007f-\u009f]/.test(c)) : []).slice(0, 14);
      out.autoTable = { ...(Array.isArray(d.autoTable.cols) ? { cols } : {}), ...(props.length ? { props } : {}) };
    }
  }
  if (d.hiddenEdges !== undefined && d.hiddenEdges !== null) { need(d.hiddenEdges === 'off' || d.hiddenEdges === 'on'); if (d.hiddenEdges === 'off') out.hiddenEdges = 'off'; }   // MW.1131: absent = hidden edges drawn
  if (d.scale !== undefined && d.scale !== null) { need(validScale(d.scale)); out.scale = d.scale; }
  if (d.sheets !== undefined && d.sheets !== null) {
    const ss = list(d.sheets, MAX_SHEETS - 1).map((s) => {
      const o = { id: id(s.id, SHEET_ID) };
      if (s.size !== undefined) { need(s.size === 'auto' || isPaperKey(s.size)); o.size = s.size; }
      if (s.portrait) o.portrait = true;
      for (const k of ['dimEnd', 'leaderEnd']) if (s[k] !== undefined && s[k] !== null) { need(isEnd(s[k])); o[k] = s[k]; }   // MW.1725
      if (s.margins !== undefined && s.margins !== null) { const m = readMargins(s.margins); need(m !== false); if (m) o.margins = m; }   // MW.1253
      if (s.scale !== undefined && s.scale !== null) { need(validScale(s.scale)); o.scale = s.scale; }
      if (s.name !== undefined) { need(typeof s.name === 'string'); const n = s.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40).trim(); if (n) o.name = n; }
      return o;
    });
    if (ss.length) out.sheets = ss;
  }
  const refs = [];
  const ref = (v) => { need(isViewRef(v)); refs.push(v); return v; };
  if (d.views !== undefined && d.views !== null) {
    const vs = list(d.views, MAX_VIEWS).map((v) => {
      need(VIEW_TYPES.includes(v.type));
      const o = { id: id(v.id, VIEW_ID), type: v.type };
      const letter = () => { need(typeof v.letter === 'string' && /^[A-Z]\d{0,2}$/.test(v.letter)); o.letter = v.letter; };
      if (v.type === 'standard' && v.std === 'free') { need(validFrame(v.frame)); o.std = 'free'; o.frame = { right: [...v.frame.right], up: [...v.frame.up], dir: [...v.frame.dir] }; }   // MW.674
      else if (v.type === 'standard') { need(STANDARD_VIEWS.includes(v.std)); o.std = v.std; if (v.main !== undefined) { need(['front', 'top', 'right'].includes(v.main) && v.main === v.std); o.main = v.main; } }   // MW.737
      if (v.type === 'proj') { need(Object.hasOwn(PROJ_SIDES, v.side)); o.of = ref(v.of); o.side = v.side; }   // MW.674
      if (v.type === 'section') {
        if (v.look !== undefined) { need(LOOKS.includes(v.look) && (v.at === undefined || num(v.at))); o.look = v.look; if (v.at !== undefined) o.at = v.at; }
        else {
          need(Array.isArray(v.line) && v.line.length >= 2 && v.line.length <= MAX_STEP_POINTS && v.line.every(pt) && v.line.every((p, i) => !i || apart(v.line[i - 1], p)));
          need(v.line.length <= 3 || steppedOk(v.line));   // MW.193
          o.of = ref(v.of); o.line = v.line.map((p) => [...p]); if (v.flip) o.flip = true;
          if (v.cross !== undefined) { need(v.cross === 'removed' || v.cross === 'revolved'); o.cross = v.cross; if (v.keepLines === true) o.keepLines = true; }   // MW.752
        }
        letter();
      }
      if (v.type === 'detail') { need(pt(v.at) && num(v.r, 1e-3, 1e6) && DETAIL_TIMES.includes(v.scale)); Object.assign(o, { of: ref(v.of), at: [...v.at], r: v.r, scale: v.scale }); readDetailRegion(v, o, need); letter(); }
      if (v.type === 'aux' && v.face !== undefined) { const face = cleanRef('face', v.face); need(face); o.face = face; letter(); }   // MW.193
      else if (v.type === 'aux') { need(Array.isArray(v.edge) && v.edge.length === 2 && v.edge.every(pt) && apart(v.edge[0], v.edge[1])); o.of = ref(v.of); o.edge = v.edge.map((p) => [...p]); if (v.flip) o.flip = true; letter(); }
      return o;
    });
    if (vs.length) out.views = vs;
  }
  // every parent is there, and no view is made from itself
  const has = (k) => BUILTIN_VIEWS.includes(k) || !!addedView(out, k);
  for (const r of refs) need(has(r) && r !== 'iso' && (r !== 'section' || out.section) && (r !== 'detail'));
  for (const v of out.views || []) {
    const seen = new Set([v.id]);
    for (let k = v.of; k; k = parentOf(out, k)) { need(!seen.has(k)); seen.add(k); }
    if (v.of) { const p = addedView(out, v.of); need(!p || (p.type !== 'flat' && p.type !== 'detail' && !(p.type === 'standard' && p.std === 'iso'))); }
  }
  if (d.breaks !== undefined && d.breaks !== null) {
    const bs = list(d.breaks, MAX_BREAKS).map((b) => { need(has(b.of) && (b.axis === 'u' || b.axis === 'v') && num(b.from) && num(b.to) && b.to - b.from > 1e-6); return { id: id(b.id, BREAK_ID), of: b.of, axis: b.axis, from: b.from, to: b.to }; });
    bs.forEach((b, i) => need(!overlaps(bs.slice(0, i), b)));
    if (bs.length) out.breaks = bs;
  }
  if (d.breakouts !== undefined && d.breakouts !== null) {
    const ks = list(d.breakouts, MAX_BREAKS).map((b) => { need(has(b.of) && pt(b.at) && num(b.r, 1e-3, 1e6) && (b.depth === undefined || num(b.depth))); const o = { id: id(b.id, OUT_ID), of: b.of, at: [...b.at], r: b.r, ...(b.depth !== undefined ? { depth: b.depth } : {}) };
      if (b.shape !== undefined && b.shape !== 'circle') {   // MW.193
        need((b.shape === 'rect' || b.shape === 'outline') && Array.isArray(b.pts) && b.pts.every(pt) && (b.shape === 'rect' ? b.pts.length === 2 : b.pts.length >= 3 && b.pts.length <= MAX_OUTLINE_POINTS));
        Object.assign(o, { shape: b.shape, pts: b.pts.map((p) => [...p]), ...(b.shape === 'outline' && b.smooth ? { smooth: true } : {}) });
        try { setWindow(o); } catch { need(false); }
      }
      return o; });
    if (ks.length) out.breakouts = ks;
  }
  if (d.layout !== undefined && d.layout !== null) {
    need(typeof d.layout === 'object' && !Array.isArray(d.layout) && Object.keys(d.layout).length <= MAX_VIEWS + BUILTIN_VIEWS.length);
    const all = {};
    for (const [k, l] of Object.entries(d.layout)) {
      need(l && typeof l === 'object' && isViewRef(k) && has(k));
      const o = {};
      if (l.sheet !== undefined) { need(l.sheet === 's1' || (out.sheets || []).some((s) => s.id === l.sheet)); if (l.sheet !== 's1') o.sheet = l.sheet; }
      if (l.at !== undefined) { need(pt(l.at)); o.at = [...l.at]; }
      if (l.scale !== undefined) { need(validScale(l.scale)); o.scale = l.scale; }
      if (l.hidden) o.hidden = true;
      if (l.tangent !== undefined) { need(TANGENT_MODES.includes(l.tangent)); o.tangent = l.tangent; }   // MW.161
      if (l.hiddenEdges !== undefined) { need(l.hiddenEdges === 'on' || l.hiddenEdges === 'off'); o.hiddenEdges = l.hiddenEdges; }   // MW.1131
      if (l.shade !== undefined) { need(SHADE_MODES.includes(l.shade)); if (canShade(out, k)) o.shade = l.shade; }   // MW.1051: ignored on a view that cannot be shaded, never written
      if (l.reference) o.reference = true;   // MW.248
      if (l.perBody !== undefined) { const p = readPerBody(l.perBody); if (p) o.perBody = p; }   // MW.1272
      if (l.saved !== undefined) { const s = readSaved(l.saved); if (s) o.saved = s; }   // MW.1272
      if (l.hideBodies !== undefined) { const h = cleanHidden(l.hideBodies); if (h.length) o.hideBodies = h; }   // MW.1580: ids no body has now are kept
      if (l.states !== undefined) { need(Array.isArray(l.states) && l.states.length <= 200 && l.states.every((q) => typeof q === 'string' && /^q\d{1,9}$/.test(q))); if (l.states.length) o.states = [...new Set(l.states)]; }   // MW.396: assembly states drawn in phantom lines
      if (l.labelOffset !== undefined) { need(pt(l.labelOffset) && Math.abs(l.labelOffset[0]) <= 5000 && Math.abs(l.labelOffset[1]) <= 5000); if (l.labelOffset[0] || l.labelOffset[1]) o.labelOffset = [...l.labelOffset]; }   // MW.439: the view's label moved from its place, sheet mm
      if (l.name !== undefined) { need(typeof l.name === 'string'); const n = cleanViewName(l.name).name; if (n) o.name = n; }   // MW.829
      if (l.lines !== undefined) { const c = readLines(l.lines); if (c) o.lines = c; }   // MW.1765: lines hidden or colored one by one
      if (l.free) o.free = true;
      if (l.align !== undefined) { need(l.align && has(l.align.to) && l.align.to !== k && (l.align.axis === 'h' || l.align.axis === 'v')); o.align = { to: l.align.to, axis: l.align.axis }; }
      if (Object.keys(o).length) all[k] = o;
    }
    if (Object.keys(all).length) out.layout = all;
  }
  if (d.explode !== undefined && d.explode !== null) { need(typeof d.explode === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(d.explode)); out.explode = d.explode; }   // ORS4.14: an assembly drawing's exploded view
  if (d.nextId !== undefined && d.nextId !== null) { need(Number.isInteger(d.nextId) && d.nextId >= 1 && d.nextId <= 100000); out.nextId = d.nextId; }
}
