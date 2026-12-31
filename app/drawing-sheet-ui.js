/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-sheet-ui.js: partcraft.js's 24 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountDrawingSheet(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { mountDrawingExport } from './drawing-export-ui.js';
import { mountAsmDrawing } from './asm-drawing-ui.js';   // ORS4.14

export function mountDrawingSheet(ctx) {
  const { ST, ui, hist, editor, settings, looksLikePad, status, exact, exactOff, named, exactWhy, editingFeature, built, keepFocus, commit, endPick, exitSketch, field, numInput, textInput, selectInput, check, btn, msg, renderProps, renderAll, updateTools, download, fileBase, openText, confirmDiscard, ask, focusStage, notInDesign, f3 } = ctx;

  // ---------------------------------------------------------------- drawing sheet
  // The views come from OpenCascade's hidden-line removal (exact kernel) or from the mesh (fallback);
  // the sheet is composed here (drawing.js) with the part's notes (gdt.js) and shown as SVG (sheetview.js).
  ST.sheetView = null;
  // 0.8 Track ID: hand the view to the input-device layer (assets/js/app-devices-ui.js)
  // three views, each moved the way its own wheel and drags move it: the sketch canvas (SketchEditor.zoomAt / setView / fit), the drawing sheet
  // (SheetView.zoomAt / panBy / fit; its host is in the page from the start, hidden until a drawing opens; nothing moves before the sheet is made) and the 3D view (OrbitControls' own steps, so zoom-to-cursor and the
  // 'change' → render path are the wheel's and the drag's). The sketch canvas and the sheet lie over the 3D canvas, so a move that lands on the
  // 3D view while one of them is open goes to it (the 3D camera is locked to the sketch then anyway).
  const skDev = {
    el: ui.sk, kind: '2d',
    pan(dx, dy) { if (!editor.active) return; const v = editor.view; editor.setView({ s: v.s, cx: v.cx - dx / v.s, cy: v.cy + dy / v.s }); },
    zoom(f, x, y) { if (!editor.active || !(f > 0)) return; const r = ui.sk.getBoundingClientRect(); editor.zoomAt(x ?? r.width / 2, y ?? r.height / 2, f); },
    fit() { if (editor.active) editor.fit(); },
  };
  const sheetDev = {
    el: ui.sheet, kind: '2d',
    pan(dx, dy) { ST.sheetView?.panBy(dx, dy); },
    zoom(f, x, y) { if (!ST.sheetView || !(f > 0)) return; const r = ui.sheet.getBoundingClientRect(); ST.sheetView.zoomAt(f, r.left + (x ?? r.width / 2), r.top + (y ?? r.height / 2)); },
    fit() { ST.sheetView?.fit(); },
  };
  const over3d = () => (ST.mode === 'sketch' && editor.active ? skDev : ST.mode === 'drawing' && ST.sheetView && !ui.sheet.hidden ? sheetDev : null);
  (window.ccViews ||= []).push(skDev, sheetDev, {
    el: ui.gl, kind: '3d',
    pan(dx, dy) { const o = over3d(); if (o) { o.pan(dx, dy); return; } const c = ST.view.controls; if (!c.enabled || ST.view.sketchFrame) return; c._pan(dx, dy); c.update(); },
    orbit(dx, dy) {
      if (over3d() || ST.view.sketchFrame) return;
      const c = ST.view.controls, h = Math.max(ui.gl.clientHeight, 1);
      if (!c.enabled || ST.view.turnRefused()) return;   // 0.16 MW.1249: held
      ST.view.holdBegin();   // 0.14 MW.467: turn about the selection when that setting is on
      if (ST.view.prefs.turnStyle === 'free') { ST.view.orbitBy(-dx * 360 * c.rotateSpeed / h, dy * 360 * c.rotateSpeed / h); return; }   // 0.14 MW.185
      c._rotateLeft(2 * Math.PI * dx * c.rotateSpeed / h); c._rotateUp(2 * Math.PI * dy * c.rotateSpeed / h);   // as _handleMouseMoveRotate
      c.update();
    },
    zoom(f, x, y) {
      const o = over3d(); if (o) { o.zoom(f, x, y); return; }
      const c = ST.view.controls; if (!c.enabled || ST.view.sketchFrame || !(f > 0)) return;
      const r = ui.gl.getBoundingClientRect();
      c._updateZoomParameters(r.left + (x ?? r.width / 2), r.top + (y ?? r.height / 2));   // zoomToCursor, as the wheel
      c._dollyIn(1 / f); c.update();
    },
    fit() { const o = over3d(); if (o) o.fit(); else ST.view.fit(); },
  });
  // ORS4.14: while an assembly drawing is open the drawing tools see the assembly where they would see a part, and their
  // undo steps are the assembly's (asm-drawing-ui.js); the app itself stays in the assembly
  ST.asmDraw = mountAsmDrawing(ST, { commitAsm: ctx.commitAsm });
  const sheetHist = {
    push: (doc, label) => (ST.asmDraw.active ? ctx.asmHist.push(ST.asm, label) : hist.push(doc, label)),
    clear: () => hist.clear(),
  };
  const { enterDrawing, leaveDrawing, drawingRefresh, composeShow, commitDrawing, drawingTool, drawingClick, renderDrawingProps, deleteNote, exportMesh, checkPrint, exportIfc, exportUsd, exportDrawing, drawingSheetDwgs, checkExport, exportForSw, exportStep, exportIges, exportCad, exportBrep, exportDxf, exportTemplate, exportOutline, exportViewLines, exportSet, importStep, importKicadBoard, importMesh, viewKey, drawingEdit, drawingNudge, openAsmDrawing, oneStepDrawing, drawingFiles, drawingCompose, printDrawing, drawingPdfNow, openShopDocs, makeShopDocs } = mountDrawingExport({
    ui, hist: sheetHist, buildPart: (p) => ctx.buildPart(p), selectFeature: (id) => ctx.selectFeature(id), settings, looksLikePad, status, exact, exactOff, named, exactWhy, editingFeature, built, keepFocus, commit, endPick, exitSketch, field, numInput, textInput, selectInput, check, btn, msg, renderProps, renderAll, updateTools, download, openText, confirmDiscard, ask, focusStage, notInDesign,
    get asm() { return ST.asmDraw.active ? ST.asmDraw : null; }, get asmSession() { return ST.asmDraw; },   // ORS4.14
    drawingFileOpen: () => !!ST.dfile,   // MW.1433
    get tabs() { return ST.tabs; },   // "New part" of an opened file goes to a tab of its own
    boardHost: () => ({ ST, ui, ask, status, openText, built, commitAsm: (...a) => ctx.commitAsm(...a), asmBuilt: () => ctx.asmBuilt() }),   // MW.1644: a board opened as an assembly
    get threadExport() { return ST.threadExport; },   // cosmetic threads cut in the exported file only
    get threadFind() { return ST.threadFind; },   // MW.1427: the 'threads found' line after an import
    exportOnly: () => ctx.exportOnly?.() ?? null,   // MW.1281: Export › Bodies: Picked only
    scanOffer: (id) => ctx.scanOffer?.(id),   // 0.16 MW.1648
    get part() { return ST.asmDraw.active ? ST.asmDraw.part : ST.part; }, set part(v) { ST.part = v; },
    get regen() { return ST.asmDraw.active ? ST.asmDraw.regen : ST.regen; },
    get mode() { return ST.asmDraw.active ? 'drawing' : ST.mode; }, set mode(v) { ST.mode = v; },
    get section() { return ST.section; }, get isolate() { return ST.isolate; },
    get drawingState() { return ST.drawingState; }, set drawingState(v) { ST.drawingState = v; },
    get pick() { return ST.pick; }, set pick(v) { ST.pick = v; },
    get multi() { return ST.multi; }, set multi(v) { ST.multi = v; },
    get view() { return ST.view; },
    get sheetView() { return ST.sheetView; }, set sheetView(v) { ST.sheetView = v; },
    get useExact() { return !ST.asmDraw.active && ST.useExact; },
    get M() { return ST.M; },
    get dirty() { return ST.asmDraw.active ? ST.asmDirty : ST.dirty; }, set dirty(v) { if (ST.asmDraw.active) ST.asmDirty = v; else ST.dirty = v; },
    get fileBase() { return fileBase; },
    get asmTools() { return ST.asmTools; },
    get sel() { return ST.sel; }, set sel(v) { ST.sel = v; },
    get f3() { return f3; },
    get engineOpen() { return ST.engineOpen; },   // 0.13 CVT.1: files-ui sets it (engine-import.js)
    setNozzle: ctx.setNozzle,   // 0.14 MW.177
    measuredObject: ctx.measuredObject,
  });

  /** ORS4.14: the assembly changed (or was undone) under its open drawing. */
  const asmDrawingSync = () => { if (!ST.asmDraw.active) return; if (!ST.asm?.drawing) { leaveDrawing(); return; } if (ST.asmDraw.ready()) drawingRefresh(); };
  return { drawingRefresh, leaveDrawing, exportDxf, exportTemplate, exportOutline, exportViewLines, renderDrawingProps, checkPrint, exportMesh, exportIfc, exportUsd, exportStep, exportIges, exportCad, exportBrep, exportForSw, enterDrawing, drawingTool, exportDrawing, drawingSheetDwgs, checkExport, deleteNote, composeShow, importStep, importMesh, importKicadBoard, commitDrawing, exportSet, drawingClick, viewKey, drawingEdit, drawingNudge, openAsmDrawing, asmDrawingSync, oneStepDrawing, drawingFiles, drawingCompose, printDrawing, drawingPdfNow, openShopDocs, makeShopDocs };
}
