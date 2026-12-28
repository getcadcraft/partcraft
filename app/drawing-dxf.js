/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: DXF file content (entity, layer and style names). */
/**
 * drawing-dxf.js — a drawing sheet (drawing.js composeSheet) as a DXF R2000 file (MW.167). DOM-free.
 * It writes the very model the DWG is made from (drawing-dwg.js sheetDwgModel), so the two files hold the same layers,
 * linetypes, lineweights and objects at 1 unit = 1 mm on the paper; only the encoding differs. The file's frame (tables,
 * handles, blocks, layouts) is dxf2000-export.js's.
 *
 *   sheetDxf(sheet, { title }) → the file's text
 */
import { sheetDwgModel } from './drawing-dwg.js';
import { aciFromRgb } from './dwg/write.js';
import { writeDxfScene } from './dxf2000-export.js';

const f = (n) => (Number.isFinite(n) ? (Math.abs(n) < 1e-12 ? '0.0' : Number(n.toPrecision(15)).toString()) : '0.0');
/** ASCII as it is; everything else as \U+XXXX; a caret is written "^ " (in DXF a bare caret starts a control character). */
const enc = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/\^/g, '^ ').replace(/[^\x20-\x7e]/g, (ch) => '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
/** The lineweights a DXF may state, 1/100 mm. */
const WEIGHTS = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];
export const dxfWeight = (w) => WEIGHTS.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));

/** One entity of the sheet's model as DXF groups (also shop-docs.js, which puts several sheets in one file). */
export const dxfEntity = (e) => (w, put) => {
  // the common groups an entity may add to its head: colour, linetype, lineweight (ByLayer when it says nothing)
  const head = (type, sub) => {
    put(type, e.layer, null);
    if (e.color && e.color.index !== 256) w(62, e.color.rgb !== undefined ? aciFromRgb(e.color.rgb) : e.color.index);   // MW.178
    if (e.linetype && e.linetype !== 'ByLayer') w(6, e.linetype);
    if (e.lineweight >= 0) w(370, dxfWeight(e.lineweight));
    w(100, sub);
  };
  const pt = (code, p) => { w(code, f(p.x)); w(code + 10, f(p.y)); w(code + 20, f(p.z || 0)); };
  if (e.type === 'LINE') { head('LINE', 'AcDbLine'); pt(10, e.start); pt(11, e.end); }
  else if (e.type === 'LWPOLYLINE') {
    head('LWPOLYLINE', 'AcDbPolyline'); w(90, e.vertices.length); w(70, (e.closed ? 1 : 0) | (e.plinegen ? 128 : 0)); w(43, '0.0');
    for (const v of e.vertices) { w(10, f(v.x)); w(20, f(v.y)); }
  } else if (e.type === 'HATCH') {   // a solid fill bounded by one closed polyline
    head('HATCH', 'AcDbHatch'); pt(10, { x: 0, y: 0 }); w(210, '0.0'); w(220, '0.0'); w(230, '1.0'); w(2, 'SOLID'); w(70, 1); w(71, 0); w(91, e.loops.length);
    for (const l of e.loops) {
      w(92, 3); w(72, 0); w(73, 1); w(93, l.polyline.vertices.length);
      for (const v of l.polyline.vertices) { w(10, f(v.x)); w(20, f(v.y)); }
      w(97, 0);
    }
    w(75, 0); w(76, 1); w(98, 0);
  } else if (e.type === 'TEXT') {
    head('TEXT', 'AcDbText'); pt(10, e.insert); w(40, f(e.height)); w(1, enc(e.value)); w(50, f((e.rotation || 0) * 180 / Math.PI)); w(7, e.style);
    if (e.hAlign) { w(72, e.hAlign); pt(11, e.align || e.insert); }
    w(100, 'AcDbText');
  } else if (e.type === 'MTEXT') {   // MW.1282: a bold or italic word of a note
    head('MTEXT', 'AcDbMText'); pt(10, e.insert); w(40, f(e.height)); w(41, f(e.width)); w(71, e.attach); w(72, 1);
    const parts = enc(e.value).match(/[\s\S]{1,250}/g) || [''];   // group 1 holds 250; what comes before goes in groups 3
    parts.forEach((s, i) => w(i < parts.length - 1 ? 3 : 1, s));
    w(7, e.style); w(50, f((e.rotation || 0) * 180 / Math.PI));
  } else throw new Error('drawing-dxf: ' + e.type);
};

export function sheetDxf(sheet, { title = '' } = {}) {
  const m = sheetDwgModel(sheet, { title });
  return writeDxfScene({
    layers: [['0', 7], ...m.tables.layers.map((l) => [l.name, l.color.index, l.linetype, dxfWeight(l.lineweight)])],
    linetypes: m.tables.linetypes,
    styles: m.tables.styles.map((s) => ({ name: s.name, font: s.font })),
    dashed: false,
    ext: { x0: 0, y0: 0, x1: sheet.w, y1: sheet.h },
    entities: m.blocks[0].entities.map(dxfEntity),
  });
}
