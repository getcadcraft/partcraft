/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-view-alone.js (0.16 MW.1131): one view of a composed sheet by itself, at the part's true size. DOM-free.
 *
 *   viewAlone(sheet, viewId, { title }) → a composed-sheet-shaped object: only that view's line work (its visible, hidden,
 *   cut-face and tangent lines, in the pens the sheet gave them), no border, title block, tables, notes, dimensions,
 *   balloons or pictures. It goes to the same sheetSvg, sheetDxf and sheetDwg as a whole sheet.
 *
 * Size: the lines are moved so their lower left is 0,0 and divided by the view's full scale (a detail view's scale already
 * holds its parent's), so 1 unit = 1 mm of the PART whatever the sheet's scale was. The file's width and height are the lines' own.
 * Pens: a line's width is a plotted weight and stays as it is. A dash is divided by the view's scale too, so the view
 * looks in the file as it does on the sheet, and a 1:2 sheet and a 2:1 sheet give the same file (the pen's dash is paper
 * millimeters; the lines are drawn in part millimeters). A broken view is not at true size along its break: refused.
 */
import { t } from './i18n.js';
import { chainSegments } from './drawing-tangent.js';

const r9 = (v) => Math.round(v * 1e9) / 1e9;

export function viewAlone(sheet, viewId, { title = '' } = {}) {
  const parts = sheet?.viewLines?.[viewId], map = sheet?.maps?.[viewId];
  if (!map) throw new Error(t('draw.alone.no_view', { view: viewId }));
  if (map.breaks?.length) throw new Error(t('draw.alone.broken'));
  const s = map.s;
  if (!(s > 0)) throw new Error(t('draw.alone.no_view', { view: viewId }));
  const tangentPen = (sheet.strokes || []).find((p) => p.tangent && !p.run && !p.choice);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const have = [];
  for (const q of parts || []) {
    const pen = q.pen === 'phantom' ? tangentPen : q.pen;
    if (!pen || !q.segs.length) continue;
    have.push({ pen, segs: q.segs, phantom: q.pen === 'phantom' || (pen.choice && pen.tangent) });
    for (const g of q.segs) for (const [x, y] of [[g[0], g[1]], [g[2], g[3]]]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (!have.length) throw new Error(t('draw.alone.no_lines'));
  const f = (v, o) => r9((v - o) / s);
  const size = Math.max(x1 - x0, y1 - y0) / s;
  const dashK = size > 400 ? 10 ** Math.ceil(Math.log10(size / 400)) : size < 20 ? 10 ** -Math.ceil(Math.log10(20 / Math.max(size, 1e-9))) : 1;
  const strokes = have.map(({ pen, segs, phantom }) => {
    const moved = segs.map((g) => [f(g[0], x0), f(g[1], y0), f(g[2], x0), f(g[3], y0)]);
    const { segs: _own, dash, ...rest } = pen;
    return { ...rest, ...(dash ? { dash: dash.map((v) => r9(v * dashK)) } : { dash: null }), segs: phantom ? chainSegments(moved) : moved };
  });
  return {
    w: r9((x1 - x0) / s), h: r9((y1 - y0) / s), name: title || sheet.name || '', font: sheet.font,
    ...(sheet.lineColors ? { lineColors: sheet.lineColors } : {}),
    strokes, fills: [], texts: [], images: [], alone: { view: viewId, scale: s },
  };
}

/**
 * The drawing `d` with this file's own settings for one view (they are for the one file; the drawing itself is not changed):
 * hiddenLines false = leave the dashed edges out, true = draw them; tangent 'on' | 'thin' | 'off'.
 */
export async function withViewOverrides(d, viewId, { hiddenLines, tangent } = {}) {
  const M = await import('./drawing-model.js');
  const c = JSON.parse(JSON.stringify(d || {}));
  const patch = {};
  if (hiddenLines === false) patch.hiddenEdges = 'off'; else if (hiddenLines === true) patch.hiddenEdges = 'on';
  if (tangent !== undefined && tangent !== null) patch.tangent = tangent;
  if (Object.keys(patch).length) M.setLayout(c, viewId, patch);
  return c;
}

export const VIEW_FORMATS = ['svg', 'dxf', 'dwg'];

/**
 * MW.1765: a drawing of one free view in the frame the 3D view looks in, for "Current view as flat lines". It is made for one
 * file and never kept. tangent 'off' (default) | 'thin' | 'on'; hidden = draw the hidden edges (default off).
 */
export function currentViewDrawing(frame, { tangent = 'off', hidden = false } = {}) {
  const off = { hidden: true };
  return { section: null, detail: null, notes: [], rings: true, noOverall: true,
    views: [{ id: CURRENT_VIEW, type: 'standard', std: 'free', frame: { right: [...frame.right], up: [...frame.up], dir: [...frame.dir] } }],
    layout: { front: off, top: off, right: off, iso: off, [CURRENT_VIEW]: { hiddenEdges: hidden ? 'on' : 'off', tangent } } };
}
export const CURRENT_VIEW = 'v1';

/** The one-view file: viewAlone handed to the same writers a whole sheet goes to. → { bytes: Uint8Array, mime, ext } */
export async function viewFile(sheet, viewId, format, { title = '' } = {}) {
  const alone = viewAlone(sheet, viewId, { title });
  if (format === 'svg') { const M = await import('./drawing-svg.js'); return { bytes: new TextEncoder().encode(M.sheetSvg(alone, { title })), mime: 'image/svg+xml', ext: 'svg', w: alone.w, h: alone.h }; }
  if (format === 'dxf') { const M = await import('./drawing-dxf.js'); return { bytes: new TextEncoder().encode(M.sheetDxf(alone, { title })), mime: 'image/vnd.dxf', ext: 'dxf', w: alone.w, h: alone.h }; }
  if (format === 'dwg') { const M = await import('./drawing-dwg.js'); return { bytes: M.sheetDwg(alone, { title }), mime: 'application/acad', ext: 'dwg', w: alone.w, h: alone.h }; }
  throw new Error(t('draw.alone.format'));
}
