/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shop-docs.js (0.17 FX.1325): Shop documents, what a local shop needs to make the piece. DOM-free.
 *
 *   shopDocs(part, regen, { annotate, M }) → { sheets: [{ title, sheet }], cut: [rows], pieces } | null when the part holds no bodies
 *     sheet 1        the assembly: front, top, right and isometric views, the overall sizes, a balloon for each piece and the parts list
 *     one sheet      for each different board (identical ones are one, with their count): laid flat with its length across, its
 *                    thickness up, front, top, right and isometric views with its sizes
 *     last sheet     the cut list: piece, count, length, width, thickness, material
 *   shopDxf(sheets) → one DXF text with the sheets side by side (the 2D drawing opens it as a normal drawing)
 *
 * The sheets are composed the way every PartCraft drawing is (drawing.js composeSheet), so they go to the same PDF, SVG, DXF and DWG
 * writers. Sizes are written in the part's own unit (millimeters, or inches and fractions when the part is set so).
 */
import { composeSheet, meshViews, partHoles, textWidth } from './drawing.js';
import { sheetChoices } from './drawing-onestep.js';
import * as DM from './drawing-model.js';
import { addItem } from './drawing-items.js';
import { bodyGroups, bodyPointFor } from './drawing-body-list.js';
import { exportBodies } from './bodies.js';
import { bodyRows } from './body-material.js';
import { dimModel } from './drawing-dims.js';
import { fmtShop } from './display-units.js';
import { readUnits } from './drawing-units.js';
import { tableFromRows } from './draftkit/tables.js';
import { sheetDwgModel } from './drawing-dwg.js';
import { dxfEntity, dxfWeight } from './drawing-dxf.js';
import { writeDxfScene } from './dxf2000-export.js';
import { t } from './i18n.js';

const VIEWS = ['front', 'top', 'right', 'iso'];
const measure = (s, h) => textWidth(s, h);
const tableOf = (rows, title) => tableFromRows(rows, { h: 2.5, header: true, title, measure });
const rowsHigh = (n) => 6 * (n + 2) + 6;   // mm a table of n rows takes, with its title and header

const unitsOf = (part) => readUnits(part.drawing?.units || part.sizeUnits || part.measureUnits) || null;
const writer = (u) => (mm) => (u && u.unit !== 'mm' ? fmtShop(mm, u) : String(Math.round(mm * 10) / 10));

/** The drawing of one sheet: the four views placed by the standard scales, with room kept at the top for a table or a note. */
function drawingFor(data, { revH = 0, size = null, units = null }) {
  const boxes = Object.fromEntries(VIEWS.map((k) => [k, data.views[k].box]));
  const choice = sheetChoices(boxes, { revH, size })[0];
  const d = { section: null, detail: null, notes: [], rings: true, ...(units ? { units } : {}) };
  DM.setSheet(d, 's1', { size: choice.size, scale: choice.scale });
  for (const std of VIEWS) {
    if (std === 'iso' && !choice.at.iso) { DM.setLayout(d, std, { hidden: true }); continue; }
    DM.setLayout(d, std, { at: choice.at[std] || null, ...(std === 'iso' && choice.isoScale !== choice.scale ? { scale: choice.isoScale } : {}) });
  }
  return d;
}

/** The balloons of the assembly sheet, spread round the isometric view so no two lie on each other. */
function balloons(drawing, model, groups, sheet, part, regen) {
  const map = sheet.maps.iso || sheet.maps.front, view = sheet.maps.iso ? 'iso' : 'front';
  if (!map) return;
  const cx = map.x + map.w / 2, cy = map.y + map.h / 2, rx = map.w / 2 + 11, ry = map.h / 2 + 11;
  const picks = groups.map((g) => {
    // the body of the group that the view sees best: nearest the viewer of the isometric view (+x, +y, +z)
    const best = g.ids.map((id) => ({ id, p: bodyPointFor(part, regen, id) })).filter((q) => q.p).sort((a, b) => (b.p[0] + b.p[1] + b.p[2]) - (a.p[0] + a.p[1] + a.p[2]))[0];
    if (!best) return null;
    const a = model.bodies.pointOn(best, map);
    return a ? { ...best, a, ang: Math.atan2(a[1] - cy, a[0] - cx) } : null;
  }).filter(Boolean).sort((a, b) => a.ang - b.ang);
  const gap = Math.min((2 * Math.PI) / Math.max(picks.length, 1), 12 / Math.max(Math.min(rx, ry), 1));
  for (let pass = 0; pass < 6; pass++) for (let i = 1; i < picks.length; i++) if (picks[i].ang - picks[i - 1].ang < gap) picks[i].ang = picks[i - 1].ang + gap;
  for (const q of picks) {
    const under = Math.abs(q.ang - Math.PI / 2) < 0.6 ? 9 : 0;   // the view's name is written under it: a balloon there goes below the name
    const to = [cx + rx * Math.cos(q.ang), cy + (ry + under) * Math.sin(q.ang)];
    addItem(drawing, { kind: 'balloon', view, body: q.id, p: q.p, at: [0, 0], off: [Math.round((to[0] - q.a[0]) * 100) / 100, Math.round((to[1] - q.a[1]) * 100) / 100] });
  }
}

/** A body laid flat: its longest side across (x), its shortest up (y). → a mesh from 0 */
function flat(mesh) {
  // only the corners this body uses: a body of the mesh shares the whole part's list of points
  const at = new Map(), points = [];
  const indices = Uint32Array.from(mesh.indices, (v) => { let k = at.get(v); if (k === undefined) { k = at.size; at.set(v, k); points.push(mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]); } return k; });
  const P = points, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; min[k] = Math.min(min[k], P[i]); max[k] = Math.max(max[k], P[i]); }
  const by = [0, 1, 2].sort((a, b) => (max[b] - min[b]) - (max[a] - min[a]) || a - b);
  const [long, mid, short] = by;
  // x ← long, y ← short, z ← mid; when that is a mirror, z is turned back so the piece is not mirrored
  const odd = [[0, 1, 2], [1, 2, 0], [2, 0, 1]].every((c) => c.join() !== [long, short, mid].join());
  const out = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    out[i] = P[i + long] - min[long];
    out[i + 1] = P[i + short] - min[short];
    out[i + 2] = odd ? max[mid] - P[i + mid] : P[i + mid] - min[mid];
  }
  return { positions: out, indices };
}

export function shopDocs(part, regen, { annotate, M = null } = {}) {
  if (!regen?.mesh) return null;
  const groups = bodyGroups(part, regen);
  if (!groups.length) return null;
  const units = unitsOf(part), num = writer(units), unitWord = units && units.unit !== 'mm' ? t('shop.unit.in') : t('shop.unit.mm');
  const name = part.name || t('shop.piece');
  const size = (g) => g.size.map(num).join(' x ');   // length x width x thickness: bodyGroups gives the sizes largest first
  const model = dimModel(part, regen, partHoles(part, regen));
  const sheets = [];
  const compose = (data, drawing, title, extra = {}) => composeSheet(data, { name: title, drawing, annotate, model, mass: '', ...extra });

  /* the assembly */
  const whole = meshViews(exportBodies(part, regen, { hidden: false }).mesh, { M });
  const list = [[t('shop.h.item'), t('shop.h.count'), t('shop.h.piece'), t('shop.h.size', { unit: unitWord }), t('shop.h.material')], ...groups.map((g) => [String(g.item), String(g.qty), g.name, size(g), g.material])];
  const d1 = drawingFor(whole, { revH: rowsHigh(groups.length), size: groups.length > 12 ? 'a2' : 'a3', units });
  let s1 = compose(whole, d1, name);
  balloons(d1, model, groups, s1, part, regen);
  addItem(d1, { kind: 'table', sheet: 's1', at: [20, s1.h - 14], table: tableOf(list, t('shop.parts')) });
  s1 = compose(whole, d1, name);
  sheets.push({ title: t('shop.sheet.assembly'), sheet: s1 });

  /* one sheet for each different board */
  for (const g of groups) {
    const body = bodyRows(part, regen).find((r) => (r.shell || r.id) === g.ids[0])?.mesh();   // either kernel
    if (!body) continue;
    const data = meshViews(flat(body), { M });
    const d = drawingFor(data, { revH: 14, units });
    const title = t('shop.board.title', { item: g.item, name: g.name });
    const note = t('shop.board.note', { item: g.item, n: g.qty, size: size(g), unit: unitWord, material: g.material || t('shop.nomaterial') });
    const probe = compose(data, d, title, { material: g.material, model: null });
    addItem(d, { kind: 'note', sheet: 's1', at: [20, probe.h - 14], s: note, h: 4, bold: true });
    sheets.push({ title, sheet: compose(data, d, title, { material: g.material, model: null }) });
  }

  /* the cut list */
  const cut = [[t('shop.h.piece'), t('shop.h.count'), t('shop.h.length', { unit: unitWord }), t('shop.h.width', { unit: unitWord }), t('shop.h.thickness', { unit: unitWord }), t('shop.h.material')],
    ...groups.map((g) => [t('shop.board.title', { item: g.item, name: g.name }), String(g.qty), num(g.size[0]), num(g.size[1]), num(g.size[2]), g.material])];
  const d3 = { section: null, detail: null, notes: [], rings: true, noOverall: true, sheet: groups.length > 30 ? 'a2' : 'a4', ...(units ? { units } : {}) };
  for (const std of VIEWS) DM.setLayout(d3, std, { hidden: true });
  const probe = compose(whole, d3, t('shop.cut'), { model: null });
  addItem(d3, { kind: 'table', sheet: 's1', at: [20, probe.h - 20], table: tableOf(cut, t('shop.cut.title', { name, n: groups.reduce((n, g) => n + g.qty, 0) })) });
  sheets.push({ title: t('shop.cut'), sheet: compose(whole, d3, t('shop.cut'), { model: null }) });

  return { sheets, cut, pieces: groups.map((g) => ({ item: g.item, count: g.qty, name: g.name, size: g.size, material: g.material })) };
}

/** The sheets side by side in one DXF, 20 mm between them, each at 1 unit = 1 mm on the paper. */
export function shopDxf(sheets, { title = '' } = {}) {
  const layers = new Map(), linetypes = new Map(), styles = new Map(), entities = [];
  let x = 0, top = 0;
  const move = (p, dx) => (p ? { ...p, x: p.x + dx } : p);
  for (const { sheet } of sheets) {
    const m = sheetDwgModel(sheet, { title });
    for (const l of m.tables.layers) layers.set(l.name, l);
    for (const l of m.tables.linetypes) linetypes.set(l.name, l);
    for (const s of m.tables.styles) styles.set(s.name, s);
    for (const e of m.blocks[0].entities) {
      const dx = x;
      entities.push(dxfEntity({ ...e, ...(e.start ? { start: move(e.start, dx), end: move(e.end, dx) } : {}), ...(e.insert ? { insert: move(e.insert, dx), align: move(e.align, dx) } : {}),
        ...(e.vertices ? { vertices: e.vertices.map((v) => move(v, dx)) } : {}), ...(e.loops ? { loops: e.loops.map((l) => ({ ...l, polyline: { ...l.polyline, vertices: l.polyline.vertices.map((v) => move(v, dx)) } })) } : {}) }));
    }
    x += sheet.w + 20; top = Math.max(top, sheet.h);
  }
  return writeDxfScene({
    layers: [['0', 7], ...[...layers.values()].map((l) => [l.name, l.color.index, l.linetype, dxfWeight(l.lineweight)])],
    linetypes: [...linetypes.values()],
    styles: [...styles.values()].map((s) => ({ name: s.name, font: s.font })),
    dashed: false,
    ext: { x0: 0, y0: 0, x1: Math.max(x - 20, 1), y1: Math.max(top, 1) },
    entities,
  });
}
