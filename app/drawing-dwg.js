/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dwg.js — a drawing sheet (drawing.js composeSheet) as a DWG file (0.7 W3.19, the variant pack). DOM-free.
 *
 * The sheet is written at full size in model space, 1 drawing unit = 1 mm on the paper, so it prints at 1:1 and every view
 * keeps the scale its title block says. Each pen of the sheet is a layer with its lineweight and linetype (PC-VISIBLE,
 * PC-HIDDEN, PC-THIN, PC-CHAIN, PC-BORDER; fills on PC-FILL; words on PC-TEXT), so the file plots like the PDF.
 * MW.131: the status stamp is on its own layer PC-STAMP, written first, in a colour index (light across the sheet; a DWG's
 * TEXT has no outline, so the letters are solid there).
 * Dimensions are the lines and figures the PDF shows, not DIMENSION objects. Same layout as DetailCraft's dwgout.js.
 *
 *   sheetDwgModel(sheet, { title }) → a cc-dwg model (docs/DWG-LIB-SPEC.md) for dwg/write.js writeDwg(model, { version })
 *   sheetDwg(sheet, { title, version }) → the DWG file's bytes (AC1015 = R2000 unless asked otherwise)
 */
import { writeDwg, aciFromRgb } from './dwg/write.js';
import { polylines } from './drawing-tangent.js';   // MW.161
import { chunks as stampLines, LAYER as STAMP_LAYER } from './drawing-stamp.js';   // 0.14 MW.304
import { FACES } from './font.js';   // MW.385: the font pick

const CAP = 0.718;                    // Helvetica / Arial capital height per unit of font size
const r6 = (v) => Math.round(v * 1e6) / 1e6;

// MW.654: the layer of each kind of model line. PC-SECTION holds the hatch (solid) and the cutting lines, which say their dashes themselves
const KIND_LAYER = {
  visible: { name: 'PC-VISIBLE', lt: 'CONTINUOUS' }, hidden: { name: 'PC-HIDDEN', lt: 'PC_HIDDEN' }, center: { name: 'PC-CHAIN', lt: 'PC_CHAIN' },
  section: { name: 'PC-SECTION', lt: 'CONTINUOUS' }, tangent: { name: 'PC-TANGENT', lt: 'CONTINUOUS' },
};
const LAYER_KIND = Object.fromEntries(Object.entries(KIND_LAYER).map(([kind, l]) => [l.name, kind]));
// MW.1282: each face's family and its bold, italic and bold italic font files
const STYLED = {
  sans: ['Arial', ['arialbd.ttf', 'ariali.ttf', 'arialbi.ttf']],
  serif: ['Times New Roman', ['timesbd.ttf', 'timesi.ttf', 'timesbi.ttf']],
  mono: ['Courier New', ['courbd.ttf', 'couri.ttf', 'courbi.ttf']],
};
/** The layer a stroke of the sheet goes on, by its pen: width and dash as composeSheet sets them. */
export function layerOf(s) {
  if (s.kind) return KIND_LAYER[s.kind];   // MW.654: a pen of a line kind (colored, or the cutting line beside colored center lines)
  if (s.dash && s.dash.length) return s.dash.length > 2 ? { name: 'PC-CHAIN', lt: 'PC_CHAIN' } : { name: 'PC-HIDDEN', lt: 'PC_HIDDEN' };
  if (s.width >= 0.6) return { name: 'PC-BORDER', lt: 'CONTINUOUS' };
  if (s.width >= 0.4) return { name: 'PC-VISIBLE', lt: 'CONTINUOUS' };
  return { name: 'PC-THIN', lt: 'CONTINUOUS' };
}

export function sheetDwgModel(sheet, { title = '' } = {}) {
  const layers = new Map();   // name → { name, w (1/100 mm), dash, lt }
  const use = (l, w, dash) => {
    const have = layers.get(l.name);
    if (have) have.w = Math.max(have.w, Math.round(w * 100));
    else layers.set(l.name, { ...l, w: Math.round(w * 100), dash: dash && dash.length ? dash : null });
  };
  const base = (name) => ({ layer: name, color: { index: 256 }, linetype: 'ByLayer', lineweight: -1 });
  // MW.178: a colored object says its own color; R2000 has no true color, so the writers take the nearest color number
  const ink = (q) => (q.color ? { color: { rgb: parseInt(q.color.slice(1), 16) } } : null);
  const ents = [];
  // MW.1282: a bold or italic word of a note is paragraph text that says so inline (every reader of those codes shows it), in a
  // text style of its own that names the face's font file; the styles are written only when used
  const faces = new Map();   // style name → font file
  const styledEnt = (t, plain) => {
    const b = t.bold ? 1 : 0, i = t.italic ? 1 : 0;
    const name = ['PartCraft', ...(b ? ['Bold'] : []), ...(i ? ['Italic'] : [])].join(' ');
    const [family, files] = STYLED[sheet.font] || STYLED.sans;
    faces.set(name, files[b + 2 * i - 1]);
    const h = t.size * CAP, a = plain.rotation;   // the anchor moves from the baseline to the top of the capitals
    const { type, align, hAlign, vAlign, widthFactor, oblique, insert, value, ...rest } = plain;
    return { ...rest, type: 'MTEXT', insert: { x: r6(t.x - Math.sin(a) * h), y: r6(t.y + Math.cos(a) * h), z: 0 }, xAxis: { x: r6(Math.cos(a)), y: r6(Math.sin(a)), z: 0 },
      width: 0, attach: hAlign + 1, style: name, value: '\\f' + family + '|b' + b + '|i' + i + ';' + value.replace(/[\\{}]/g, '\\$&') };
  };
  const textEnt = (t, ent) => {
    const ha = t.anchor === 'middle' ? 1 : t.anchor === 'end' ? 2 : 0;
    const at = { x: r6(t.x), y: r6(t.y), z: 0 };
    return { ...ent, type: 'TEXT', insert: at, align: ha ? at : undefined, hAlign: ha, vAlign: 0, height: r6(t.size * CAP), rotation: (t.rot || 0) * Math.PI / 180,   // MW.167: the sheet says degrees, the model radians
      widthFactor: 1, oblique: 0, style: 'PartCraft', value: String(t.text) };
  };
  const stamp = sheet.statusStamp;   // MW.131
  if (stamp) {
    use({ name: 'PC-STAMP', lt: 'CONTINUOUS' }, stamp.width, null);
    const ent = { ...base('PC-STAMP'), color: { index: stamp.color.aci } };
    for (const [x1, y1, x2, y2] of stamp.segs) ents.push({ ...ent, type: 'LINE', start: { x: r6(x1), y: r6(y1), z: 0 }, end: { x: r6(x2), y: r6(y2), z: 0 } });
    for (const t of stamp.texts) ents.push(textEnt(t, ent));
  }
  let phantom = null, center = null, cutting = null;
  for (const s of [...(sheet.strokes || []), ...(sheet.shadeLines || [])]) {   // MW.1051: a view shown as its picture only still has its lines here
    if (!s.segs || !s.segs.length) continue;
    if (s.tangent) {   // MW.161: tangent edges stay with the visible edges' layer, in their own thin phantom line
      const on = s.kind ? KIND_LAYER[s.kind] : KIND_LAYER.visible;   // MW.654: colored tangent edges have their own layer
      use(on, s.width, null);
      phantom = s.dash;
      const ent = { ...base(on.name), ...(s.kind ? null : ink(s)), linetype: 'PC_PHANTOM', lineweight: Math.round(s.width * 100) };
      for (const pts of polylines(s.segs)) ents.push({ ...ent, type: 'LWPOLYLINE', vertices: pts.map(([x, y]) => ({ x: r6(x), y: r6(y) })), closed: false, plinegen: true });
      continue;
    }
    const l = layerOf(s);
    const solidLayer = s.kind === 'section';
    use(l, s.width, solidLayer ? null : s.dash);
    // MW.165: center lines keep their layer; where the drawing's own dashes differ from that layer's they carry their own
    let linetype = null;
    if ((s.center || s.run) && String(layers.get(l.name).dash) !== String(s.dash)) { center = s.dash; linetype = { linetype: 'PC_CENTER' }; }
    if (solidLayer) {   // MW.654: two pens on one layer, so each entity says its own width (and the cutting line its dashes)
      linetype = { lineweight: Math.round(s.width * 100), ...(s.dash ? { linetype: 'PC_SECTION' } : {}) };
      if (s.dash) cutting = s.dash;
    }
    // a line kind's color is its layer's, so those entities stay ByLayer
    const own = s.kind ? null : ink(s);
    if (s.boxes) {   // MW.1244: a basic dimension's box, four segments each, as one closed polyline
      for (let i = 0; i + 4 <= s.segs.length; i += 4) ents.push({ ...base(l.name), ...own, type: 'LWPOLYLINE', vertices: s.segs.slice(i, i + 4).map(([x, y]) => ({ x: r6(x), y: r6(y) })), closed: true, plinegen: true });
      continue;
    }
    if (s.run) {
      for (const pts of polylines(s.segs)) ents.push({ ...base(l.name), ...linetype, ...own, type: 'LWPOLYLINE', vertices: pts.map(([x, y]) => ({ x: r6(x), y: r6(y) })), closed: false, plinegen: true });
      continue;
    }
    for (const g of s.segs) {
      const [x1, y1, x2, y2] = g;
      if (!(Math.hypot(x2 - x1, y2 - y1) > 1e-9)) continue;
      ents.push({ ...base(l.name), ...linetype, ...own, type: 'LINE', start: { x: r6(x1), y: r6(y1), z: 0 }, end: { x: r6(x2), y: r6(y2), z: 0 } });
    }
  }
  if ((sheet.fills || []).length) use({ name: 'PC-FILL', lt: 'CONTINUOUS' }, 0.18, null);
  for (const f of sheet.fills || []) {
    if (!f.pts || f.pts.length < 3) continue;
    ents.push({ ...base('PC-FILL'), ...ink(f), type: 'HATCH', solid: true, pattern: 'SOLID', style: 0, patternType: 1,
      loops: [{ flags: 1, polyline: { vertices: f.pts.map(([x, y]) => ({ x: r6(x), y: r6(y) })), closed: true } }] });
  }
  for (const t of sheet.texts || []) {
    if (!String(t.text ?? '').trim()) continue;
    if (!layers.has('PC-TEXT')) use({ name: 'PC-TEXT', lt: 'CONTINUOUS' }, 0.25, null);
    const plain = textEnt(t, { ...base('PC-TEXT'), ...ink(t) });
    ents.push(t.styled ? styledEnt(t, plain) : plain);
  }
  // 0.14 MW.304: the stamp of the part the sheet was made from: text lines on a layer that does not plot, below the paper (Check an export reads them back)
  const stampText = sheet.stampText ? stampLines(sheet.stampText) : [];
  stampText.forEach((value, i) => ents.push(textEnt({ x: 0, y: -4 - 2.5 * i, size: 1.2 / CAP, text: value }, base(STAMP_LAYER))));
  const list = [...layers.values()];
  const linetypes = [];
  const addType = (name, description, dash) => {
    if (linetypes.some((x) => x.name === name)) return;
    linetypes.push({ handle: 'A' + (linetypes.length + 1).toString(16).toUpperCase(), name, description,
      patternLength: dash.reduce((s, v) => s + v, 0), elements: dash.map((v, i) => ({ length: i % 2 ? -v : v })) });
  };
  for (const l of list) if (l.dash) addType(l.lt, l.name + ' ' + l.dash.join(' '), l.dash);
  if (phantom) addType('PC_PHANTOM', 'PC-TANGENT ' + phantom.join(' '), phantom);   // i18n-ignore: a linetype's description in the file
  if (center) addType('PC_CENTER', 'PC-CHAIN ' + center.join(' '), center);   // i18n-ignore: as above
  if (cutting) addType('PC_SECTION', 'PC-SECTION ' + cutting.join(' '), cutting);   // i18n-ignore: as above
  const layerColor = (name) => { const c = sheet.lineColors?.[LAYER_KIND[name]]; return { index: c ? aciFromRgb(parseInt(c.slice(1), 16)) : 7 }; };   // MW.654
  const W = sheet.w, H = sheet.h;
  return {
    version: 'AC1015', codepage: 'ANSI_1252',
    header: { INSUNITS: 4, MEASUREMENT: 1, LUNITS: 2, LUPREC: 2, LTSCALE: 1, LIMMIN: { x: 0, y: 0 }, LIMMAX: { x: W, y: H }, EXTMIN: { x: 0, y: 0, z: 0 }, EXTMAX: { x: W, y: H, z: 0 }, ...(title ? { PROJECTNAME: title } : {}) },
    tables: {
      linetypes,
      styles: [{ name: 'PartCraft', height: 0, widthFactor: 1, oblique: 0, font: FACES[sheet.font]?.dxf || 'arial.ttf', bigFont: '' },
        ...[...faces].map(([name, font]) => ({ name, height: 0, widthFactor: 1, oblique: 0, font, bigFont: '' }))],
      layers: [...list.map((l) => ({ name: l.name, color: layerColor(l.name), linetype: l.dash ? l.lt : 'Continuous', lineweight: l.w, plot: true })),
        ...(stampText.length ? [{ name: STAMP_LAYER, color: { index: 8 }, linetype: 'Continuous', lineweight: 13, plot: false }] : [])],
    },
    blocks: [{ name: '*Model_Space', entities: ents }, { name: '*Paper_Space', entities: [] }],
    layouts: [], objects: [],
  };
}

export function sheetDwg(sheet, { title = '', version = 'AC1015' } = {}) {
  const r = writeDwg(sheetDwgModel(sheet, { title }), { version });
  return r instanceof Uint8Array ? r : r.bytes || r.data || r;
}
