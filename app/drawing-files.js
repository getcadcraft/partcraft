/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-files.js — the drawing sheets of a part, composed and written with no window (0.17 MW.1511). DOM-free.
 *
 * The app's exports (drawing-export-ui.js) and the `cadcraft queue` command (tools/cli/queue-make.mjs) both come through here,
 * so a sheet written on another machine is the sheet the app writes.
 *
 *   meshDrawingData({part, regen, M, drawing}) → the views of a part drawing on the mesh kernel (before flat pattern and shading)
 *   partComposeOpts({part, regen, drawing, holes, model, hatchFor}) → what composeSheets needs for a part
 *   drawingFacts / stampSheets(sheets, {name, drawing, data, format, stampLine}) → the sheets with the export stamp set
 *   sheetNameList(sheets, drawing) → each sheet's name ("Sheet1" when it has none)
 *   sheetDwgFiles / sheetDxfFiles(sheets, {title, stem, drawing}) → [{bytes, sheet, name}]
 *   partSheets({part, regen, M, drawing}) → {sheets, data, drawing, notes} exactly as Export on every save composes them
 */
import { t } from './i18n.js';
import { partHoles, meshViews, composeSheets, addReferenceLines } from './drawing.js';
import * as DM from './drawing-model.js';
import * as DD from './drawing-dims.js';
import * as G from './gdt.js';
import * as SS from './drawing-stamp.js';
import { stampOf } from './drawing-follow.js';
import { hatchOf, uncutFor, compactMesh, bodyPlace } from './drawing-cut.js';
import { bodyMesh, exportBodies, referenceMesh } from './bodies.js';
import { threadNotes } from './threads.js';
import { partMass } from './drawing-mass.js';
import { flatFromRegen } from './sheet-unfold.js';
import { orderBends, startsSheet } from './sheetmetal.js';
import { loadWords } from './drawing-lang.js';

/** The part's holes for the drawing's hole table and dimensions. */
export const sheetHoles = (part, regen) => partHoles(part, regen);

export function meshDrawingData({ part, regen, M, drawing: d }) {
  // MW.248: the views are of the part without its reference bodies; their edges ride along for the views that ask
  const shown = exportBodies(part, regen, { hidden: false });
  // 0.14 MW.554: a part of several bodies whose drawing says how each is cut: each body is a piece of its own (the part's body ids are the keys)
  const pieces = d.cut && shown.kept.length >= 2 ? shown.kept.map((b) => { const bm = bodyMesh(regen, b.id); return bm && { ...compactMesh(bm), part: b.id }; }).filter(Boolean) : [];
  const bodyWise = pieces.length >= 2;
  const mesh = bodyWise ? { ...shown.mesh, pieces, cut: (viewId) => uncutFor(d.cut, viewId) } : shown.mesh;
  const data = meshViews(mesh, { M, section: d.section, drawing: d, faces: regen.faces, faceBody: regen.faceBody });
  // the mesh kernel's own section view (0.4 K.3); thread callouts (0.5 WL.29); added views (ORS4.12)
  return { ...addReferenceLines(data, referenceMesh(part, regen), d, regen.faceBody), ...(bodyWise ? { bodies: pieces.map((p) => ({ id: p.part, place: bodyPlace(p.part) })) } : {}), threads: threadNotes(regen.threads) };
}

/** The bends of a flat pattern carry their numbers in the order the person set (MW.399). */
export const numberedFlat = (part, fl) => (fl?.bends ? { ...fl, bends: orderBends(fl.bends, part.features.find((f) => startsSheet(f) && !f.suppressed)?.bendOrder) } : fl);

export const partComposeOpts = ({ part, regen, drawing, holes, model, hatchFor }) => ({ name: part.name, drawing, annotate: G.annotateWith(part), material: part.material?.name, holes, model, mass: partMass(part, regen, exportBodies), hatchFor });

const revOf = (d) => { const tt = d.title || {}, revs = d.revisions || []; return tt.rev || (revs.length ? String(revs[revs.length - 1].rev || '') : ''); };

export function drawingFacts({ name, drawing, data, sheets }) {
  const fs = stampOf(drawing, data);
  return { name: name || '', rev: revOf(drawing), kernel: fs.kernel, part: fs.part, views: fs.views, sheets: sheets.map((q, i) => ({ id: q.sheetId || 's' + (i + 1), name: String(i + 1), fp: SS.sheetFingerprint(q) })) };
}

/** The sheets with the stamp set for the writer of `format` ('pdf' = every sheet in one stamp, else one stamp per sheet). */
export function stampSheets(sheets, { name, drawing, data, format, stampLine = false, at = new Date().toISOString() }) {
  const f = drawingFacts({ name, drawing, data, sheets });
  const labels = { rev: t('draw.stamp.line_rev'), sheet: t('draw.stamp.line_sheet'), part: t('draw.stamp.line_part'), sheetfp: t('draw.stamp.line_sheetfp') };
  return sheets.map((q, i) => {
    const stamp = SS.makeStamp({ ...f, at, file: format === 'pdf' ? undefined : i });
    const out = { ...q };
    if (format !== 'pdf' || i === 0) out.stampText = SS.encode(stamp);
    if (stampLine) {
      const one = SS.makeStamp({ ...f, at, file: i });
      out.texts = [...(q.texts || []), { x: 5, y: 1.6, size: 2, anchor: 'start', text: SS.line(one, { sheet: sheets.length > 1 ? (i + 1) + ' / ' + sheets.length : '', labels }) }];
    }
    return out;
  });
}

/** The name of each sheet, as the drawing's sheet list has it. */
export function sheetNameList(sheets, drawing) {
  const named = DM.sheetsOf(drawing);
  return sheets.map((q) => {
    const at = Math.max(0, named.findIndex((x) => x.id === q.sheetId));
    return named[at]?.name || 'Sheet' + (at + 1);   // i18n-ignore: a file name part
  });
}

async function sheetFiles(ext, write, sheets, { stem, drawing }) {
  const names = sheetNameList(sheets, drawing);
  return sheets.map((q, i) => ({ bytes: write(q), sheet: names[i], name: stem + (sheets.length > 1 ? ' - sheet ' + (i + 1) : '') + '.' + ext }));   // i18n-ignore: a file name
}
export async function sheetDwgFiles(sheets, o) {
  const M = await import('./drawing-dwg.js');
  return sheetFiles('dwg', (q) => M.sheetDwg(q, { title: o.title }), sheets, o);
}
export async function sheetDxfFiles(sheets, o) {
  const M = await import('./drawing-dxf.js');
  return sheetFiles('dxf', (q) => { const x = M.sheetDxf(q, { title: o.title }); return typeof x === 'string' ? new TextEncoder().encode(x) : x; }, sheets, o);
}

/** The drawing a part's exports use: its own, or the views a part with none gets. */
export const drawingOfPart = (part) => part.drawing || { section: null, detail: null, notes: [], rings: true };

/**
 * The views and sheets of a part's drawing with no window. `regen` is the mesh kernel's build. What needs a window is left out
 * and said in `notes`: shaded pictures are drawn as lines; views are made on the mesh kernel whatever the part was designed on.
 */
export async function partSheets({ part, regen, M, drawing = drawingOfPart(part) }) {
  if (!regen?.mesh) throw new Error(t('app.drawing.no_solid'));
  await loadWords(drawing.language);
  const data = meshDrawingData({ part, regen, M, drawing });
  const notes = [];
  if ((drawing.views || []).some((v) => v.type === 'flat')) {
    try { data.flat = numberedFlat(part, flatFromRegen(part, regen)); } catch (e) { data.flat = null; data.flatError = e && e.message ? e.message : String(e); }
  }
  const holes = sheetHoles(part, regen);
  const hatchFor = data.bodies && drawing.cut ? (id) => hatchOf(drawing.cut, id, bodyPlace(id)) : null;
  const sheets = composeSheets(data, partComposeOpts({ part, regen, drawing, holes, model: DD.dimModel(part, regen, holes), hatchFor }));
  if (sheets.some((q) => (q.images || []).some((i) => i.shade)) || (drawing.views || []).some((v) => v.shaded || v.style === 'shaded')) notes.push(t('queue.note.shaded'));
  return { sheets, data, drawing, notes };
}

