/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-export-ui.js: partcraft.js's 31 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountDrawingExport(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { END_KINDS } from './drawing-ends.js';   // MW.1725
import { ew } from './drawing-ends-words.js';
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import { uw } from './mesh-unit-words.js';
import { tp } from './import-place-words.js';   // 0.16 MW.1648
import { bornNow } from './file-info.js';   // 0.16 MW.1490
import { busy } from './app-busy.js';
import { orStopped, throwIfStopped } from './open-stop.js';
import { nameStepSolids, applyStepNames, ownNamed } from './step-names.js';   // MW.922
import { orderBends, startsSheet } from './sheetmetal.js';   // MW.399
import { loadWords, wordsFor, readDefaults } from './drawing-lang.js';   // MW.385
import { meshDrawingData, partComposeOpts, numberedFlat, sheetDwgFiles, sheetDxfFiles } from './drawing-files.js';   // MW.1511
import { mountDrawingLines } from './drawing-lines-ui.js';   // MW.1765
import { meshWithout, viewsByBody, meshViews, partHoles, composeSheet, nextRevision, toPdf as drawingPdf, scaleLabel, SHEET_MARGIN } from './drawing.js';
import { REV_KEYS, REV_HEAD_MAX, REV_W_MIN, REV_W_MAX, revColumns } from './drawing-revtable.js';   // 0.16 MW.1016
import { mountDrawingPrint } from './drawing-print-ui.js';
import { shopDocs } from './shop-docs.js';   // 0.17 FX.1325
import { mountShopDocs } from './shop-docs-ui.js';
import { mountDrawingViews, VIEW_TOOLS } from './drawing-views-ui.js';   // ORS4.12: sheets and views
import { wrongSideViews } from './drawing-view-side.js';   // MW.897
import { mountDrawingDims, DIM_TOOLS, ASM_DIM_TOOLS, DIM_ACTIONS } from './drawing-dims-ui.js';   // ORS4.11 dimensions, ORS4.15 following the part
import { mountDrawingItems, ITEM_TOOLS, ITEM_ACTIONS } from './drawing-items-ui.js';   // ORS4.13 sheet things and symbols, ORS4.14 balloons and parts list
import * as DM from './drawing-model.js';
import * as SET from './drawing-set.js';   // ORS4.42: several drawings
import { viewShape } from './drawing-file.js';   // MW.1433
import { autoTableItem } from './drawing-config-table.js';   // MW.1136
import { addItem as addSheetItem } from './drawing-items.js';
import { textWidth as tableTextWidth } from './drawing-items-draw.js';
import * as FAVMOD from './drawing-favorites.js';
import { mountFavorites } from './drawing-favorites-ui.js';   // 0.14 MW.330
import { mountTemplates } from './drawing-template-ui.js';   // MW.663
import * as DU from './drawing-units.js';   // 0.14 MW.464
import { frameFromCamera } from './drawing-views.js';   // MW.1765
import { withFaces } from './drawing-views.js';   // 0.14 MW.193
import { mountDrawingColors } from './drawing-color-ui.js';   // MW.178
import { mountDrawingCut } from './drawing-cut-ui.js';   // MW.178
import { hatchOf, uncutFor, compactMesh, bodyPlace } from './drawing-cut.js';   // MW.554
import { bodyLabel, setBodyDisplay } from './bodies.js';
import { shadeProvider } from './drawing-shade-ui.js';   // 0.16 MW.1051
import { triangleColors } from './face-colors.js';
import { idsNow, startColors, blackSheet } from './drawing-color.js';
import { paperName } from './drawing-papers.js';   // MW.654
import { askSheets } from './drawing-sheets-export-ui.js';   // MW.654
import { setPrintClearance } from './threads.js';   // 0.14 MW.176
import { nfcPauseWords, nfcMetalWords } from './nfc-pocket.js';   // 0.15 MW.671
import * as PLM from './print-lists.js';   // 0.14 MW.369: printers and print materials
import { t, locale } from './i18n.js';
import { stepWord } from './print-step-words.js';   // MW.1603
import { ww } from './weld-std-words.js';   // MW.1605
import { readBitmap, FILE_ACCEPT } from './picture-kind.js';   // ORS4.42: a title block logo
import { SheetView } from './sheetview.js';
import { statusPanel } from './drawing-status-ui.js';   // MW.131
import { partMass, asmMass, massText } from './drawing-mass.js';   // 0.14 MW.464
import * as ONE from './drawing-onestep.js';   // MW.252
import { stampOf } from './drawing-follow.js';   // MW.252
import { mountStamp } from './drawing-stamp-ui.js';   // 0.14 MW.304: the stamp of the part an export was made from, Check an export
import { threadNotes } from './threads.js';
import * as G from './gdt.js';
import { el, fillDl, swapChildren } from './ui-util.js';
import * as P from './part.js';
import * as V from './vec.js';
import * as X from './export.js';
import { inlaysOf } from './emboss.js';   // 0.14 MW.414
import { resolveAppearance } from './render-finishes.js';
import * as D2 from './dxf2000-export.js';   // DC.125: DXF R2000 beside R12
import { partIfc } from './ifc-export.js';
import { pickIfcSchema, finishIfc } from './ifc-pick.js';
import { evaluateVars, NOZZLE, nozzleOf } from './params.js';
import { faceLoops2D, loopCircles } from './faces.js';
import * as MI from './meshimport.js';
import { carded, isStopped } from './open-read.js';   // 0.16
import { addStepMaterial } from './step-material.js';   // MW.722
import { asAp203, stepSchemaOf } from './step-ap203.js';
import { finishStep, setProductIds, partIds, applyStepOpacity, fillPartIds } from './step-body-products.js';   // MW.1549
import { colorPlan } from './step-part-colors.js';   // MW.1517
import { facePref, faceNames, nameList, facesIn, nameByPlace, fileFaces, colorByPlace } from './step-face-names.js';   // MW.1378
import { inStepUnit, inUnit, stepUnitOf, unitWords } from './step-unit.js';   // MW.1740
import { MATERIALS as PRESET_MATERIALS, readMaterial } from './bom.js';
import { loadCards, shelf } from './own-materials.js';
import * as OR from './open-report.js';   // 0.14 MW.391: the Open report
import { showOpenReport, needsWindow } from './open-report-ui.js';
import { flatFromRegen } from './sheet-unfold.js';   // ORS4.3
import { getHost } from './host.js';
import { krnAddon, krnStep, krnBrep } from './krn-host.js';
import { upWords, upSay } from './mesh-up.js';   // 0.16 MW.1142
import { askUsdUp } from './usd-up-words.js';   // MW.1695
import { chordPref, chordShape, chordWords, cleanChord, firstRolled } from './export-chord.js';   // 0.15 MW.856
import { bodyMesh, exportMesh as bodiesMesh, exportBodies, exportRegen, referenceMesh, referenceIds } from './bodies.js';
import { askReference, referenceNote } from './refbody-ui.js';   // 0.14 MW.248: reference bodies are left out   // 0.13 ORS4.45: exports may leave hidden bodies out   // 0.12 KRN.1 phase 3: Export › STEP from the exact solid (the Exact Solids add-on)

export function mountDrawingExport(ctx) {
  const { ui, hist, settings, looksLikePad, status, exact, exactOff, named, exactWhy, editingFeature, built, keepFocus, commit, endPick, exitSketch, field, numInput, textInput, selectInput, check, btn, msg, renderProps, renderAll, updateTools, download, openText, confirmDiscard, ask, focusStage, notInDesign } = ctx;

  // 0.14 MW.304: made when first needed (it reads helpers defined further down)
  let STAMP = null;
  const stamp = () => (STAMP ||= mountStamp({ ctx, el, status, root: document.querySelector('[data-partcraft]'), settings, drawingOf: (p) => drawingOf(p), drawingViewsNow: (d) => drawingViewsNow(d), built, composeOpts: (d) => composeOpts(d), DV, viewWord: (k) => viewWord(k) }));
  const drawingOf =(p = ctx.part) => p.drawing || { section: null, detail: null, notes: [], rings: true, ...readDefaults() };   // MW.385: a new drawing starts with the person's defaults   // MW.165: a new drawing makes bolt circles

  const LUI = mountDrawingLines({ ctx, ui, btn: (...q) => btn(...q), status: (...q) => status(...q), commitDrawing: (...q) => commitDrawing(...q), drawingOf: () => drawingOf(), composeShow: () => composeShow(), renderProps: () => renderProps(), updateTools: () => updateTools(), viewWord: (k) => DV.viewName(k) });   // MW.1765
  /** The part's holes for the drawing's hole table (drawing.js partHoles; 0.4 P23); null with the mesh kernel. */
  const drawingHoles = () => (ctx.asm ? null : partHoles(ctx.part, ctx.regen));   // ORS4.14: an assembly drawing has no hole table
  /** A sheet view's name in words (front, top, right, section, iso, detail, an added view). */
  const viewWord = (k) => (!ctx.asm && DM.viewNameOf(drawingOf(), k)) || (['front', 'top', 'right'].includes(k) ? t('drawing.view.' + k) : ['section', 'iso', 'detail'].includes(k) ? t('app.drawing.view_' + k) : DV.viewName(k));
  // ORS4.12: several views and sheets (drawing-views-ui.js); it works through these bindings
  const DV = mountDrawingViews({
    ctx, drawingOf: () => drawingOf(), commitDrawing: (...a) => commitDrawing(...a), composeShow: () => composeShow(), status, keepFocus, renderProps, updateTools, field, numInput, textInput, selectInput, check, btn, msg,
    drawingRefresh: () => drawingRefresh(),   // MW.737
    viewsOf: (d) => drawingViewsNow(d),   // MW.803: asked before a change that may not be possible
    flatPattern: () => (ctx.useExact ? exact.call('sheetFlat', { part: ctx.part }) : built().then(() => flatFromRegen(ctx.part, ctx.regen))).then((fl) => numberedFlat(ctx.part, fl)),   // MW.399: the bends carry their numbers, in the order the person set;   // ORS4.3: the same shape from the mesh kernel (sheet-unfold.js)
  });

  // ORS4.11 / ORS4.15: dimensions, Update drawing, Check drawing, Replace model (drawing-dims-ui.js)
  const DDU = mountDrawingDims({
    viewAt: (x, y) => viewAt(x, y), sheetClick: (x, y) => drawingClick(x, y),   // MW.1579
    ctx, drawingOf: () => drawingOf(), commitDrawing: (...a) => commitDrawing(...a), composeShow: () => composeShow(), status, renderProps, updateTools, field, numInput, textInput, selectInput, check, btn, msg,
    composeOpts: (d) => composeOpts(d), composeOne: (d, sheetId) => composeSheet(ctx.drawingState.data, { ...composeOpts(d), sheetId }),
    viewName: (k) => DV.viewName(k), showSheet: (id) => DV.showSheet(id), selectView: (id) => DV.selectView(id), ask, commit, built, drawingRefresh: () => drawingRefresh(),
  });

  // ORS4.13 / ORS4.14: notes, tables, hatch, pictures, free lines, revision tags, copy and paste, align; balloons and the parts list
  const DIU = mountDrawingItems({
    composeFor: (d, sid) => composeFor(d, sid),
    ctx, drawingOf: () => drawingOf(), commitDrawing: (...a) => commitDrawing(...a), composeShow: () => composeShow(), status, renderProps, updateTools, field, numInput, textInput, selectInput, check, btn, msg, ask, download,
    model: () => (ctx.asm ? null : DDU.model()),   // MW.737
    favUsed: (d, fav) => FAV.used(d, fav),
    attach: (id) => DDU.attach(id),   // MW.1056
    viewAt: (x, y) => viewAt(x, y), noteRef: (view, at) => (ctx.asm ? null : DDU.noteRef(view, at)), viewName: (k) => viewWord(k), tool: (name) => drawingTool(name), exportPdf: (rev) => exportDrawing(null, rev),
  });

  // 0.14 MW.330: Favorites: a symbol or note kept with its settings under a name
  const FAV = mountFavorites({
    ctx, el, btn, status, ask, download, drawingOf: () => drawingOf(), commitDrawing: (...a) => commitDrawing(...a), drawingTool: (k) => drawingTool(k), renderProps, composeShow: () => composeShow(),
    selectedItem: () => { const id = ctx.drawingState?.sel, d = drawingOf(); return id && d ? (d.notes || []).find((q) => q.id === id) || (d.items || []).find((q) => q.id === id) || null : null; },
  });

  const TPL = mountTemplates({ ctx, el, btn, status, ask, download, drawingOf: () => drawingOf(), commitDrawing: (...a) => commitDrawing(...a), renderProps });   // MW.663

  // MW.178: colors of what is on the sheet; hatches and uncut parts of an assembly's sections
  const DCO = mountDrawingColors({ ctx, commitDrawing: (...a) => commitDrawing(...a), check, btn });
  const DCU = mountDrawingCut({ ctx, bodies: () => (ctx.drawingState?.data?.bodies || ctx.regen?.bodies || []).filter((b) => b.id).map((b) => ({ id: b.id, place: bodyPlace(b.id), name: bodyLabel(ctx.part, b.id) })), commitDrawing: (...a) => commitDrawing(...a), renderProps, field, numInput, selectInput, check, btn });

  async function enterDrawing() {
    if (notInDesign()) return;
    if (ctx.mode === 'assembly') return openAsmDrawing();   // ORS4.14
    if (ctx.asm) return;
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    await built();
    if (!ctx.regen?.mesh) { status(t('app.drawing.build_first')); return; }
    ctx.section?.stop();
    return openSheet();
  }

  /**
   * MW.252: Drawing in one step. A part with no drawing gets sheet 1; one that has a drawing gets a new sheet, after asking
   * (the assistant does not ask: it adds the sheet and says so). One undo step. → the report, with the PDF bytes when asked.
   */
  async function oneStepDrawing({ label = null, assistant = false, size = null, scale = null, views = null, pdf = false } = {}) {
    const stop = (words) => { status(words); if (assistant) throw new Error(words); return null; };
    if (ctx.mode === 'assembly' || ctx.asm) return stop(t('draw.onestep.part_only'));
    if (notInDesign()) { if (assistant) throw new Error(t('draw.onestep.part_only')); return null; }
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    await built();
    if (!ctx.regen?.mesh) return stop(t('app.drawing.build_first'));
    if (ctx.part.drawing && !assistant) {
      const go = await ask({ title: t('draw.onestep.title'), text: t('draw.onestep.ask'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t('draw.onestep.ask_go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (go !== 'go') return null;
    }
    status(t('draw.onestep.working'), true);
    const part = ctx.part;
    let out, data;
    try {
      const plan = ONE.prepare(part.drawing || null);
      data = await drawingViewsNow(plan.drawing);
      if (ctx.part !== part) return null;   // another part was opened meanwhile
      const compose = (d, sheetId) => composeSheet(data, { ...composeOpts(d), sheetId });
      out = ONE.fill(plan, data, DDU.model(), { compose, size, scale, views });
    } catch (err) { return stop(t('draw.onestep.failed', { error: err.message })); }
    out.drawing.stamp ||= stampOf(out.drawing, data);   // ORS4.15: later changes of the part are named
    hist.push(part, label || t('draw.onestep.undo'));
    part.drawing = out.drawing;
    ctx.dirty = true;
    if (ctx.mode !== 'drawing') { ctx.section?.stop(); await openSheet(); } else { ctx.drawingState.key = null; await drawingRefresh(); }
    if (ctx.mode === 'drawing' && ctx.drawingState?.sheet) { DV.showSheet(out.report.sheet); updateTools(); }
    const r = out.report;
    const names = [...new Set(r.unplaced.map((q) => q.feature))].join(', ');
    status(t(r.added ? 'draw.onestep.done_added' : 'draw.onestep.done', { size: r.size.toUpperCase(), scale: scaleLabel(r.scale), dims: r.dimensions, callouts: r.callouts, marks: r.marks })
      + (r.unplaced.length ? ' ' + t('draw.onestep.unplaced', { n: r.unplaced.length, list: names }) : '')
      + (r.omitted.length ? ' ' + t('app.drawing.no_room', { list: r.omitted.map((k) => viewWord(k)).join(', ') }) : '')
      + (r.clashes ? ' ' + t('draw.onestep.crowded') : ''), true);
    if (!pdf) return { ...r };
    const made = await drawingPdf(stamp().apply(DV.sheetsForPdf(data, composeOpts(part.drawing)), data, 'pdf'));
    return { ...r, pdfBytes: made.bytes, pages: (part.drawing.sheets?.length || 0) + 1 };
  }

  /** 0.17 FX.1325: the sheets a shop needs (shop-docs.js). → the sheets, or null when it has said why not. */
  async function makeShopDocs() {
    if (ctx.asm || ctx.mode === 'assembly') { status(t('shop.part_only')); return null; }
    if (notInDesign()) return null;
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    await built();
    if (!ctx.regen?.mesh) { status(t('app.drawing.build_first')); return null; }
    try {
      const docs = shopDocs(ctx.part, ctx.regen, { annotate: G.annotateWith(ctx.part), M: ctx.M });
      if (!docs) status(t('shop.none'), true);
      return docs;
    } catch (err) { console.error(err); status(t('shop.failed', { error: err.message }), true); return null; }
  }
  let shopUi = null;
  async function openShopDocs() {
    status(t('shop.working'), true);
    const docs = await makeShopDocs();
    if (!docs) return null;
    shopUi ||= mountShopDocs({ status, download });
    await shopUi.show(docs, { name: ctx.part.name || t('shop.piece') });
    status(t('shop.done', { n: docs.sheets.length }), true);
    return docs;
  }

  /** ORS4.14: the open assembly's drawing in the sheet editor (made the first time: one assembly undo step). */
  async function openAsmDrawing() {
    const session = ctx.asmSession;
    if (!session || session.active) return;
    if (!session.ready()) { status(t('draw.asm.not_ready')); return; }
    ctx.section?.stop();
    session.ensure(t('draw.asm.undo.new'));
    session.refreshScene();
    session.active = true;
    await openSheet();
    if (ctx.asm) status(t('draw.asm.status'), true);
  }

  async function openSheet() {
    ctx.isolate?.off(true);   // MW.1274: a drawing starts from the file's own visibility
    if (!ctx.asm) ctx.mode = 'drawing';   // ORS4.14: an assembly drawing leaves the app in the assembly
    ctx.drawingState = { data: null, key: null, sheet: null, tool: null, sel: null, drag: null, sheetId: 's1', view: null, pts: null, viewDrag: null };
    // 0.14 MW.193: a face selected on the part is kept for Add view › Auxiliary view
    const face = !ctx.asm && ctx.pick?.kind === 'face' ? ctx.pick : null;
    ctx.drawingState.face = face ? { flat: !!face.flat, ref: face.info?.name && face.info.type === 'plane' ? { name: face.info.name, at: face.info.at.map((v) => +v.toFixed(6)) } : null } : null;
    ctx.pick = null; ctx.multi = []; ctx.view.setHighlight(null); ctx.view.setMarks(null);
    if (!ctx.sheetView) ctx.sheetView = new SheetView(ui.sheet, {
      isPad: (e) => looksLikePad(e),   // 0.8 D7.56: a trackpad swipe pans the sheet
      onClick: (x, y, e) => drawingClick(x, y, e),
      onMove: (x, y) => { if (LUI.on()) { LUI.move(x, y); return; } if (ctx.drawingState?.tool) { DDU.ord.move(x, y); DDU.move(x, y); } },   // MW.188
      boxTool: () => LUI.on(),   // MW.1765
      toolOn: () => !!ctx.drawingState?.tool,   // ORS4.11
      onNoteMenu: (id, e) => { if (id.startsWith('dg:')) return; if (DIU.labelMenu(id, e)) { ctx.drawingState.view = null; ctx.drawingState.tool = null; composeShow(); renderAll(); return; } favMenu(id, e); },   // MW.439: right-click a view's label
      boxDrag: () => ctx.drawingState?.tool === 'detail' && DV.detailShape() === 'rect' && !ctx.drawingState.pts,   // MW.661: a detail rectangle may be dragged out
      onNoteDown: (id, e) => { if (id.startsWith('dg:')) return; DDU.ord.pressed(id); DIU.press(id, !!e?.shiftKey); ctx.drawingState.view = null; ctx.drawingState.tool = null; composeShow(); renderAll(); },   // ORS4.13: Shift selects several
      // ORS4.12: a view is taken hold of when no tool is waiting for clicks (a finger drags only the view already selected, so it can still pan)
      viewAt: (x, y, e) => { const st = ctx.drawingState; if (!st || st.tool) return null; const id = DV.viewUnder(x, y); return e?.pointerType === 'touch' && id !== st.view ? null : id; },
      onViewDown: (id) => { DV.selectView(id); },
      onViewDragStart: (id) => DV.viewDragStart(id),
      onViewDrag: (id, dx, dy) => DV.viewDragMove(id, dx, dy),
      onViewDrop: (id, dx, dy) => DV.viewDrop(id, dx, dy),
      onNoteDrag: (id, dx, dy) => { if (id.startsWith('dg:')) { DV.gripDrag(id, dx, dy); return; } ctx.drawingState.drag = { id, dx, dy }; composeShow(); },
      onNoteDrop: (id, dx, dy) => { if (id.startsWith('dg:')) { DV.gripDrop(id, dx, dy); return; } ctx.drawingState.drag = null; if (!dx && !dy) { composeShow(); return; } DIU.drop(id, dx, dy); },   // ORS4.11: a dimension's figure drags too; ORS4.13: every added thing, and several at once
      onBoxSelect: (a, b, add) => (LUI.on() ? LUI.box(a, b, add) : DIU.selectBox(a, b, add)),   // MW.737: a box dragged on empty paper
      onHover: (id) => { if (ctx.drawingState && ctx.drawingState.hover !== id) { ctx.drawingState.hover = id; composeShow(); } },
    });
    ctx.sheetView.setLook({ thin: settings.thinLines, readable: settings.readableNotes, hold: settings.holdWidths });   // 0.14 MW.311
    ui.sheet.hidden = false;
    renderAll();
    status(t('app.drawing.making_views'), true);
    await drawingRefresh();
    if (ctx.mode !== 'drawing' || ctx.asm) return;
    status(ctx.useExact ? t('app.drawing.status_exact') : exactOff() ? t('kernel.drawing.status') : t('app.drawing.status_mesh'), true);
    ctx.sheetView.svg.focus({ preventScroll: true });
  }

  function leaveDrawing() {
    if (ctx.mode !== 'drawing') return;
    if (ctx.asm && ctx.drawingFileOpen?.()) { status(t('mw1433.only_sheets'), true); return; }   // MW.1433
    if (ctx.asm) ctx.asmSession.active = false; else ctx.mode = 'model';   // ORS4.14: an assembly drawing closes back to the assembly
    ctx.drawingState = null;
    ui.sheet.hidden = true;
    renderAll(); status('');
    focusStage();
  }

  /** MW.1051: the pictures of shaded views for the views just made: composeSheet asks data.shadePic; made when asked, kept until what they show changes. */
  const withShade = async (made) => {   // DV.withFlat answers late
    const data = await made;
    const part = ctx.part, regen = ctx.regen;
    let shown = null;
    const whole = () => (shown ||= exportBodies(part, regen, { hidden: false }).mesh);
    const without = new Map();   // MW.1580: one mesh for each set of bodies a view leaves out
    const meshNow = (hide = null) => {
      if (!hide?.size) return whole();
      const key = [...hide].sort().join('\n');
      if (!without.has(key)) without.set(key, meshWithout(whole(), hide, regen?.faceBody));
      return without.get(key);
    };
    const hex = () => { try { return '#' + ctx.view.bodyColor.getHexString(); } catch { return '#c8ced6'; } };
    data.shadePic = shadeProvider({ mesh: meshNow, faceColors: (hide) => triangleColors(part.faceColors, regen?.faces, meshNow(hide), part.featureColors), faceKey: () => JSON.stringify([part.faceColors || [], part.featureColors || {}]), bodyHex: hex });
    return data;
  };
  async function drawingViewsNow(d) {
    if (ctx.asm) return ctx.asm.views(d);   // ORS4.14: the placed parts, on the mesh kernel
    if (ctx.useExact) {
      const data = await exact.call('drawing', { part: ctx.part, drawing: { section: d.section, views: withFaces(d, ctx.regen?.faces).views, breakouts: d.breakouts, ...(d.cut ? { cut: d.cut } : {}) } });
      // MW.1272: the exact kernel's lines do not say whose they are: a view that asks body by body is made on the mesh kernel
      const mine = viewsByBody(d);
      if (mine.length) {
        await built();
        const own = meshViews(exportBodies(ctx.part, ctx.regen, { hidden: false }).mesh, { M: ctx.M, section: d.section, drawing: d, faces: ctx.regen.faces, faceBody: ctx.regen.faceBody });
        for (const id of mine) if (own.views[id]) data.views[id] = own.views[id];
        if (own.detailViews) data.detailViews = own.detailViews;   // MW.1580
        for (const b of d.breakouts || []) if (mine.includes(b.of) && own.breakouts?.[b.id]) (data.breakouts ||= {})[b.id] = own.breakouts[b.id];
        if (own.tangents) data.tangents = true;
      }
      return withShade(DV.withFlat(d, data));
    }
    await built();
    return withShade(DV.withFlat(d, meshDrawingData({ part: ctx.part, regen: ctx.regen, M: ctx.M, drawing: d })));   // drawing-files.js (MW.1511)
  }

  async function drawingRefresh() {
    if (ctx.mode !== 'drawing' || !ctx.drawingState) return;
    const d = drawingOf();
    const key = ctx.asm ? 'a' + ctx.asm.key(d) + '|' + DM.geometryKey(d) : (ctx.useExact ? 'x' : 'm') + JSON.stringify(ctx.part.features) + '|' + DM.geometryKey(d) + '|' + ctx.part.resolution + '|' + referenceIds(ctx.part, ctx.regen).join();
    if (ctx.drawingState.key !== key) {
      ctx.drawingState.key = key;
      const work = ctx.drawingState.pending = drawingViewsNow(d);
      try { ctx.drawingState.data = await work; } catch (err) { status(t('app.drawing.views_failed', { error: err.message }), true); ctx.drawingState.data = null; }
      if (ctx.mode !== 'drawing' || ctx.drawingState.key !== key) return;
      ctx.drawingState.pending = null;
    } else if (ctx.drawingState.pending) {   // ORS4.15: a second asker waits for the views being made, it does not compose the old ones
      await ctx.drawingState.pending.catch(() => {});
      await 0;
      if (ctx.mode !== 'drawing' || ctx.drawingState.key !== key) return;
    }
    composeShow();
    renderProps();
  }

  /** 0.14 MW.554: the hatch of a body of a part drawing (null when its section is not cut body by body) */
  const bodyHatch = (d) => { const bs = ctx.drawingState?.data?.bodies; if (!bs || !d.cut) return null; return (id) => hatchOf(d.cut, id, bodyPlace(id)); };
  const massOfAsm = (d) => asmMass(ctx.asm.info(d).bom);   // MW.464: the parts list's totals (reference bodies are out of them); a part with no material sets '>='
  const composeOpts = (d) => (ctx.asm ? { name: ctx.part.name, drawing: d, annotate: G.annotateWith(ctx.part), material: '', holes: null, model: null, asm: ctx.asm.info(d), mass: massOfAsm(d) }   // ORS4.14
    : partComposeOpts({ part: ctx.part, regen: ctx.regen, drawing: d, holes: drawingHoles(), model: DDU.model(), hatchFor: bodyHatch(d) }));   // model: ORS4.11
  /** The sheet `sheetId` composed from the drawing `d` as it is now (for the alignment lines). */
  const composeFor = (d, sheetId) => composeSheet(ctx.drawingState.data, { ...composeOpts(d), sheetId });
  function composeShow() {
    if (!ctx.drawingState?.data || ctx.drawingState.look) return;   // 0.16 MW.1512: looking at the sheet before a step
    const d = DV.withDrag(drawingOf());
    if (d.language && !wordsFor(d.language)) loadWords(d.language).then((got) => { if (got) composeShow(); });   // MW.385: the words of the drawing's language, then once more
    const dr = ctx.drawingState.drag;
    ctx.drawingState.sheetId = DV.sheetNow(d);
    ctx.drawingState.sheet = composeSheet(ctx.drawingState.data, { ...composeOpts(dr ? DIU.preview(d, dr) : d), sheetId: ctx.drawingState.sheetId, ...LUI.composeOpts() });   // ORS4.13: what is being dragged, whatever it is
    ctx.asm?.mark(ctx.drawingState.sheet);   // MW.1433: "out of date" on a drawing file drawn from its snapshot
    if (!dr) ctx.drawingState.baseSheet = ctx.drawingState.sheet;
    ctx.sheetView.show(ctx.drawingState.sheet, { grid: DM.gridStep(d), selected: ctx.drawingState.sel, hover: ctx.drawingState.hover, view: ctx.drawingState.view, multi: DIU.selected(), grips: DV.grips(ctx.drawingState.sheet, d), points: DIU.picked() || DDU.picked() || pickedPoints(), sideWarns: wrongSideViews(d, ctx.drawingState.sheet).map((f) => f.view), stale: ctx.asm ? [] : DDU.stale()?.views || [], ...(ctx.asm ? {} : { axis: DDU.ord.axisLine() || DDU.dirLine(), picked: DDU.ord.picked() }) });   // stale: ORS4.15; MW.188
    LUI.after();   // MW.1765: the marks of Edit lines
  }

  /** The points already clicked for a section line or a break, in sheet millimetres. */
  const pickedPoints = () => { const st = ctx.drawingState, m = st.pts && st.sheet?.maps?.[st.pts.view]; return m ? st.pts.list.map((p) => m.toSheet(p[0], p[1])) : []; };

  /** MW.1136: a drawing made with "New drawings start with the configuration table" on gets the table at once. */
  function startTable(d) {
    if (!d.autoTable) return;
    try {
      const bom = ctx.asm ? ctx.asm.info(d).bom : null;
      const def = autoTableItem(ctx.asm ? null : ctx.part, d, { bom, measure: (s, hh) => tableTextWidth(s, hh) });
      if (def) addSheetItem(d, def);
    } catch { /* the drawing is made without it */ }
  }

  function commitDrawing(label, fn, { refetch = false, asIs = false, noTable = false } = {}) {
    if (ctx.asm?.isFrozen && ctx.part.drawing) {   // MW.1433: without the assembly notes and the title block can be edited, views cannot
      const trial = JSON.parse(JSON.stringify(ctx.part.drawing));
      const after = JSON.parse(JSON.stringify(trial)); fn(after);
      if (viewShape(after) !== viewShape(trial)) { status(t('mw1433.views_off'), true); composeShow(); return; }
    }
    hist.push(ctx.part, label);
    const hadDrawing = !!ctx.part.drawing;
    if (!ctx.part.drawing) ctx.part.drawing = { section: null, detail: null, notes: [], rings: true, ...readDefaults() };
    const had = idsNow(ctx.part.drawing);
    const fresh = !hadDrawing;
    fn(ctx.part.drawing);
    if (fresh && !noTable) startTable(ctx.part.drawing);   // MW.1136: only at creation, in the same undo step
    if (!asIs) startColors(ctx.part.drawing, had);   // MW.178: what was just placed takes the sheet's color for its kind (a paste keeps its own)
    DIU.settle();   // MW.79: what sits on an alignment line goes back on it (a view was moved, a line dragged, one more balloon)
    ctx.dirty = true;
    updateTools();
    if (refetch) drawingRefresh(); else { composeShow(); keepFocus(() => renderProps()); }
  }

  function drawingTool(tool) {
    if (ctx.mode !== 'drawing' || !ctx.drawingState?.sheet) return;
    if (tool === 'flat') { DV.addFlat(); return; }
    if (tool === 'from3d') { DV.addFrom3d(); return; }   // MW.674
    if (tool === 'addsheet') { DV.addSheet(); return; }
    if (ctx.asm?.isFrozen && (ITEM_ACTIONS.includes(tool) || VIEW_TOOLS.includes(tool) || tool === 'balloon' || tool === 'addsheet' || ASM_DIM_TOOLS.includes(tool))) { status(t('mw1433.views_off'), true); return; }   // MW.1433
    if (ITEM_ACTIONS.includes(tool)) { DIU.action(tool); return; }   // ORS4.13 / ORS4.14
    if (ctx.asm && ((DIM_TOOLS.includes(tool) && !ASM_DIM_TOOLS.includes(tool)) || DIM_ACTIONS.includes(tool) || tool === 'flat')) { status(t('draw.asm.not_on_asm')); return; }
    if (tool === 'aux' && ctx.drawingState.face) { DV.addFaceView(); return; }   // MW.193
    if (DIM_ACTIONS.includes(tool)) { DDU.action(tool); return; }   // ORS4.11 / ORS4.15: act at once (a selected view limits them to it)
    ctx.drawingState.redraw = null;   // MW.661
    ctx.drawingState.fav = null;   // MW.330: a plain click on a tool places the plain item
    ctx.drawingState.tool = ctx.drawingState.tool === tool ? null : tool;
    ctx.drawingState.sel = null; ctx.drawingState.view = null; ctx.drawingState.pts = null; ctx.drawingState.attach = null; ctx.drawingState.also = []; ctx.drawingState.pend = null;
    composeShow(); updateTools(); renderProps();
    const words = { datum: () => t('app.drawing.click_datum'), fcf: () => t('app.drawing.click_fcf'), finish: () => t('app.drawing.click_finish'), edge: () => t('draw.edge.click'), weld: () => t('draw.weld.click'), detail: () => DV.detailWords() }[tool];
    if (!ctx.drawingState.tool) status('', true); else if (words) status(words(), true); else if (ITEM_TOOLS.includes(tool)) DIU.startTool(tool); else if (DIM_TOOLS.includes(tool)) DDU.startTool(tool); else DV.startTool(tool);
    ctx.sheetView.svg.focus({ preventScroll: true });
  }

  /** Which view a sheet point is on (the smallest outline under it), its view coordinates (`raw`) and the same snapped to the
   *  nearest drawn line within 2.5 mm (`at`). */
  function viewAt(x, y) {
    const sh = ctx.drawingState.sheet;
    // MW.752: a revolved section lies on its parent and no view is made from it, so a view tool's click goes through to the parent
    const through = VIEW_TOOLS.includes(ctx.drawingState.tool);
    const under = Object.values(sh.maps).filter((m) => !(through && DM.addedView(drawingOf(), m.id)?.cross === 'revolved') && x >= m.x - 3 && x <= m.x + m.w + 3 && y >= m.y - 3 && y <= m.y + m.h + 3).sort((a, b) => a.w * a.h - b.w * b.h);
    const m = under[0];
    if (!m) return null;
    let [u, v] = m.fromSheet(x, y);
    const raw = [+u.toFixed(4), +v.toFixed(4)];
    const src = m.kind === 'detail' || m.kind === 'flat' ? null : ctx.drawingState.data.views[m.id];
    if (src) {
      let best = 2.5 / m.s, at = null;
      for (const g of [...src.visible, ...(src.cut || [])]) {
        const dx = g[2] - g[0], dy = g[3] - g[1], L = dx * dx + dy * dy;
        const t = L > 0 ? Math.max(0, Math.min(1, ((u - g[0]) * dx + (v - g[1]) * dy) / L)) : 0;
        const qx = g[0] + dx * t, qy = g[1] + dy * t, dd = Math.hypot(u - qx, v - qy);
        if (dd < best) { best = dd; at = [qx, qy]; }
      }
      if (at) [u, v] = at;
    }
    return { view: m.id, kind: m.kind, at: [+u.toFixed(4), +v.toFixed(4)], raw };
  }

  /** 0.14 MW.330: a right-click on a symbol or note picks it and offers Add to favorites. */
  function favMenu(id, e) {
    DIU.press(id, false); ctx.drawingState.view = null; ctx.drawingState.tool = null; composeShow(); renderAll();
    const q = FAV.selectedItemNow();
    if (!q || !FAVMOD.FAV_KINDS.includes(q.kind)) return;
    document.querySelector('[data-fav-menu]')?.remove();
    const menu = el('div', { className: 'pc-ctxmenu', role: 'menu', dataset: { favMenu: '1' }, style: `position:fixed;z-index:2000;left:${e.clientX}px;top:${e.clientY}px;background:var(--sheet-2,#fff);border:1px solid var(--line,#888);border-radius:4px;padding:.2rem;box-shadow:0 2px 8px #0004` },   // i18n-ignore: CSS text
      el('button', { type: 'button', role: 'menuitem', className: 'pc-btn btn-line btn-xs-cc', dataset: { favMenuAdd: '1' }, onclick: () => { menu.remove(); FAV.add(q); } }, t('drawing.fav.add')));
    const gone = (ev) => { if (ev.type === 'keydown' && ev.key !== 'Escape') return; if (ev.type === 'pointerdown' && menu.contains(ev.target)) return; menu.remove(); document.removeEventListener('pointerdown', gone, true); document.removeEventListener('keydown', gone, true); };
    document.addEventListener('pointerdown', gone, true); document.addEventListener('keydown', gone, true);
    document.body.append(menu);
  }

  function drawingClick(x, y, e = null) {
    const tool = ctx.drawingState.tool;
    if (!tool) { if (ctx.drawingState.sel || ctx.drawingState.view) { ctx.drawingState.sel = null; ctx.drawingState.also = []; ctx.drawingState.view = null; composeShow(); renderProps(); } return; }
    if (tool === 'editlines') { LUI.click(x, y, e); return; }   // MW.1765
    if (DDU.holding()) return;   // MW.1579: a held click opened the list; its release places nothing
    if (ITEM_TOOLS.includes(tool)) { DIU.click(tool, x, y, e); return; }   // ORS4.13: on a view or on empty paper
    if (DIM_TOOLS.includes(tool) || tool === 'attach') { DDU.click(tool, x, y); return; }   // ORS4.11: the last click is off the view
    const hit = DV.hitOn(x, y) || viewAt(x, y);   // MW.193: a line or outline being drawn stays on its view, also outside it
    if (!hit) { status(t('app.drawing.click_on_view'), true); return; }
    // ORS4.12: sections, auxiliary and broken-out views, breaks, and every detail after sheet 1's own
    if (VIEW_TOOLS.includes(tool) && DV.click(tool, hit)) return;
    if (tool === 'detail') {
      if (hit.kind === 'detail' || hit.kind === 'iso' || hit.kind === 'flat') { status(t('draw.err.not_from', { view: viewWord(hit.view) }), true); return; }
      const b = ctx.drawingState.sheet.place[hit.view].box;
      const r = +(Math.max(b.u1 - b.u0, b.v1 - b.v0) / 8).toFixed(2);
      commitDrawing(t('app.undo.detail_view'), (d) => { d.detail = { of: hit.view, at: hit.at, r, scale: 2 }; DM.setHideBodies(d, 'detail', DM.ownHidden(d, hit.view)); });
      ctx.drawingState.tool = null; updateTools();
      status(t('app.drawing.detail_taken', { view: viewWord(hit.view) }));
      return;
    }
    const used = new Set(drawingOf().notes.map((n) => n.id));
    let k = 1; while (used.has('g' + k)) k++;
    const letters = drawingOf().notes.filter((n) => n.kind === 'datum').map((n) => n.letter);
    const props = { id: 'g' + k, view: hit.view, at: hit.at };
    const fav = FAV.pending(tool);   // MW.330: placed from a favorite
    if (tool === 'datum' && !fav) props.letter = G.DATUM_LETTERS.find((L) => !letters.includes(L)) || 'A';
    let note = G.newAnnotation(tool, props);
    const placeOnGrid = () => {   // MW.737: the symbol's own place goes on the grid; its leader still points at the view
      const step = DM.gridStep(drawingOf()), m = ctx.drawingState.sheet.maps[hit.view];
      if (!step || !m || !note.off) return;
      const a = m.toSheet(hit.at[0], hit.at[1]), [dx, dy] = DM.snapMove([a[0] + note.off[0], a[1] + note.off[1]], 0, 0, step);
      note.off = [+(note.off[0] + dx).toFixed(4), +(note.off[1] + dy).toFixed(4)];
    };
    if (fav) { note = FAVMOD.toItem(fav, props); if (tool === 'datum') { const free = G.DATUM_LETTERS.find((L) => !letters.includes(L)); if (letters.includes(note.letter) && free) note.letter = free; } }
    placeOnGrid();
    const held = ctx.asm ? null : DDU.noteRef(hit.view, hit.at);   // ORS4.15: the symbol holds the edge or corner it was put on
    if (held) note.ref = held;
    DDU.commit({ datum: () => t('app.undo.add_datum'), fcf: () => t('app.undo.add_fcf'), finish: () => t('app.undo.add_finish'), edge: () => t('draw.edge.undo.add'), weld: () => t('draw.weld.undo.add') }[tool](), (d) => { d.notes.push(note); if (fav) FAV.used(d, fav); });
    ctx.drawingState.sel = note.id; ctx.drawingState.also = []; ctx.drawingState.tool = null;
    composeShow(); updateTools(); renderProps();
    status({ datum: () => t('app.drawing.placed_datum'), fcf: () => t('app.drawing.placed_fcf'), finish: () => t('app.drawing.placed_finish'), edge: () => t('draw.edge.placed'), weld: () => t('draw.weld.placed') }[tool]());
  }

  function renderDrawingProps() {
    const out = [];
    let viewOut = null, dimOut = null;
    let head = t('app.drawing.head');
    const d = drawingOf();
    if (LUI.on() && ctx.drawingState.sheet) { const p = LUI.panel(); ui.propsH.textContent = p.head; swapChildren(ui.props, p.out); return; }   // MW.1765
    const several = ctx.drawingState ? DIU.selected().length > 1 : false;
    const n = ctx.drawingState?.sel && !several ? d.notes.find((q) => q.id === ctx.drawingState.sel) : null;
    const setN = (label, fn) => commitDrawing(label, (dd) => { const q = dd.notes.find((x) => x.id === n.id); if (q) fn(q); });
    const itemOut = ctx.drawingState?.sheet && !n ? DIU.itemPanel(d) : null;   // ORS4.13 / ORS4.14: an added thing, the parts list, or several things
    if (itemOut) {
      head = itemOut.head;
      out.push(...itemOut.out, DIU.symbolsPanel());
      { const sq = FAV.selectedItemNow(); if (sq && (sq.kind === 'note' || sq.kind === 'leader')) out.push(FAV.selectedBlock(sq), FAV.panel()); }   // MW.330
    } else if (n) {
      head = n.kind === 'datum' ? t('app.gdt.datum_head', { letter: n.letter }) : n.kind === 'fcf' ? t('app.gdt.fcf_head') : n.kind === 'weld' ? t('draw.weld.head') : n.kind === 'edge' ? t('draw.edge.head') : t('app.gdt.finish_head');
      const bad = G.validate(n);
      if (bad) out.push(msg(bad, 'is-error'));
      const grid = [];
      if (n.kind === 'datum') grid.push(...field(t('app.gdt.letter'), selectInput(G.DATUM_LETTERS.map((L) => [L, L]), n.letter, (v) => setN(t('app.undo.datum_letter'), (q) => { q.letter = v; }))));
      if (n.kind === 'fcf') {
        const C = G.CHARACTERISTICS[n.char];
        grid.push(...field(t('app.gdt.tolerance'), selectInput(Object.entries(G.CHARACTERISTICS).map(([k2, c]) => [k2, c.label]), n.char, (v) => setN(t('app.undo.characteristic'), (q) => {
          q.char = v; const c = G.CHARACTERISTICS[v];
          if (!c.dia) q.dia = false; if (!c.mod) { q.mod = ''; q.datums = q.datums.map((x) => ({ ...x, mod: '' })); }
          if (c.datums === 'none') q.datums = []; else if (c.datums === 'required' && !q.datums.length) q.datums = [{ letter: 'A', mod: '' }];
        }))));
        grid.push(...field(t('app.gdt.zone_mm'), numInput(n.tol, (v) => setN(t('app.undo.tolerance_value'), (q) => { q.tol = v; }), { min: 0.000001 })));
        if (C.dia) grid.push(check(t('app.gdt.dia_zone'), n.dia, (v) => setN(t('app.undo.dia_zone'), (q) => { q.dia = v; })));
        if (C.mod) grid.push(...field(t('app.gdt.material'), selectInput([['', t('app.gdt.rfs')], ['M', 'MMC (Ⓜ)'], ['L', 'LMC (Ⓛ)']], n.mod, (v) => setN(t('app.undo.material_condition'), (q) => { q.mod = v; }))));
        // MW.78: text and symbols round the tolerance, a line above and below, small fields per datum. A refused text leaves the frame unchanged.
        const setText = (key, di, v) => {
          const trial = JSON.parse(JSON.stringify(n));
          const tgt = di === null ? trial : trial.datums[di];
          if (v) tgt[key] = v; else delete tgt[key];
          const why = G.validate(trial);
          if (why) { status(why); renderProps(); return; }
          setN(t('app.undo.frame_text'), (q) => { const o = di === null ? q : q.datums[di]; if (v) o[key] = v; else delete o[key]; });
        };
        const tf = (label, key, di, max) => {
          const i = textInput((di === null ? n : n.datums[di])[key] || '', (v) => setText(key, di, v), { max: 120, attrs: { 'data-fcf-text': di === null ? key : key + di } });
          i.addEventListener('focus', () => { ctx.fcfTextField = i; });
          grid.push(...field(label, i));
        };
        tf(t('app.gdt.before'), 'pre', null); tf(t('app.gdt.after'), 'post', null);
        tf(t('app.gdt.above'), 'above', null); tf(t('app.gdt.below'), 'below', null);
        const pick = selectInput([['', t('app.gdt.symbol_none')], ...G.RICH_SYMBOLS.map((k) => [k, '{' + k + '} ' + t('model.gdt.sym.' + k)])], '', (v) => {
          const f = ctx.fcfTextField;
          if (!v || !f || !f.isConnected) { if (v) status(t('app.gdt.text_hint')); pick.value = ''; return; }
          const at = f.selectionStart ?? f.value.length, end = f.selectionEnd ?? at;
          f.value = f.value.slice(0, at) + '{' + v + '}' + f.value.slice(end);
          pick.value = '';
          f.dispatchEvent(new Event('change'));
        });
        pick.dataset.fcfSymbol = '1';
        grid.push(...field(t('app.gdt.symbol_pick'), pick));
        out.push(el('p', { className: 'pc-note' }, t('app.gdt.text_hint')));
        if (C.datums !== 'none') {
          for (let i = 0; i < 3; i++) {
            const dt = n.datums[i];
            grid.push(...field([t('app.gdt.primary'), t('app.gdt.secondary'), t('app.gdt.tertiary')][i], selectInput([['', '—'], ...G.DATUM_LETTERS.map((L) => [L, L])], dt ? dt.letter : '', (v) => setN(t('app.undo.datum_reference'), (q) => {
              const list = q.datums.slice(0, 3);
              if (!v) list.splice(i); else if (list[i]) list[i] = { ...list[i], letter: v }; else if (i === list.length) list.push({ letter: v, mod: '' });
              q.datums = list;
            }))));
            if (dt) { tf(t('app.gdt.datum_before', { letter: dt.letter }), 'pre', i); tf(t('app.gdt.datum_after', { letter: dt.letter }), 'post', i); }
            if (dt && C.mod) grid.push(...field(t('app.gdt.modifier'), selectInput([['', t('app.gdt.mod_none')], ['M', 'MMB (Ⓜ)'], ['L', 'LMB (Ⓛ)']], dt.mod, (v) => setN(t('app.undo.datum_modifier'), (q) => { q.datums[i].mod = v; }))));
          }
        }
        if (C.legacy) out.push(el('p', { className: 'pc-note' }, t('app.gdt.legacy')));
      }
      if (n.kind === 'finish') {
        grid.push(...field(t('app.gdt.ra'), numInput(n.ra, (v) => setN(t('app.undo.roughness'), (q) => { q.ra = v; }), { min: 0.000001, kind: 'number' })));
        grid.push(...field(t('app.gdt.process'), selectInput(Object.entries(G.PROCESSES), n.process, (v) => setN(t('app.undo.finish_process'), (q) => { q.process = v; }))));
        const note = el('input', { type: 'text', className: 'pc-input', id: 'pc-finish-note', value: n.note || '', maxLength: 40 });
        note.addEventListener('change', () => setN(t('app.undo.finish_note'), (q) => { q.note = note.value.replace(/[\u0000-\u001f]/g, '').slice(0, 40); }));
        grid.push(...field(t('app.gdt.note'), note));
        // ORS4.13: Ra or Rz, the lay of the surface pattern, a machining allowance
        grid.push(...field(t('draw.finish.param'), selectInput(G.ROUGHNESS.map((k) => [k, k]), n.param || 'Ra', (v) => setN(t('app.undo.roughness'), (q) => { if (v === 'Ra') delete q.param; else q.param = v; }))));
        grid.push(...field(t('draw.finish.lay'), selectInput(G.LAYS.map((k) => [k, t('draw.finish.lays.' + (k || 'none'))]), n.lay || '', (v) => setN(t('draw.finish.undo'), (q) => { if (v) q.lay = v; else delete q.lay; }))));
        grid.push(...field(t('draw.finish.allowance'), numInput(n.allowance || 0, (v) => setN(t('draw.finish.undo'), (q) => { if (v > 0) q.allowance = v; else delete q.allowance; }), { min: 0, max: 1000 })));
      }
      if (n.kind === 'edge') {   // MW.726: a change the symbol cannot hold is refused in words and leaves it as it was
        const setE = (fn) => {
          const trial = JSON.parse(JSON.stringify(n)); fn(trial);
          const why = G.validate(trial);
          if (why) { status(why, true); renderProps(); return; }
          setN(t('draw.edge.undo.change'), fn);
        };
        const tag = (i, name) => { i.dataset.edgeField = name; return i; };
        grid.push(...field(t('draw.edge.state'), tag(selectInput(G.EDGE_STATES.map((k) => [k, t('draw.edge.state_' + k)]), n.state, (v) => setE((q) => { q.state = v; })), 'state')));
        grid.push(...field(t('draw.edge.size'), tag(numInput(n.size, (v) => setE((q) => { q.size = v; })), 'size')));
        if (n.state !== 'either') grid.push(...field(t('draw.edge.size_min'), tag(numInput(n.sizeMin || 0, (v) => setE((q) => { if (v === 0) delete q.sizeMin; else q.sizeMin = v; })), 'size-min')));
        grid.push(...field(t('draw.edge.dir'), tag(selectInput(G.EDGE_DIRS.map((k) => [k, t('draw.edge.dir_' + (k || 'none'))]), n.dir, (v) => setE((q) => { q.dir = v; })), 'dir')));
        grid.push(check(t('draw.edge.general'), n.general, (v) => {
          // the general one holds its place on the sheet; turning it on or off leaves it standing where it is
          const sh = ctx.drawingState.sheet, m = sh?.maps?.[n.view], at = sh?.notes?.find((x) => x.id === n.id);
          const anchor = !n.general && at?.anchor ? at.anchor : m ? m.toSheet(n.at[0], n.at[1]) : [0, 0];
          const place = n.general ? [...n.off] : at?.place || [anchor[0] + n.off[0], anchor[1] + n.off[1]];
          setE((q) => {
            q.general = v;
            q.off = (v ? place : [place[0] - anchor[0], place[1] - anchor[1]]).map((x) => +Math.max(-2000, Math.min(2000, x)).toFixed(4));
            if (v) { delete q.ref; delete q.on; delete q.t; }
          });
        }));
        grid.push(...field(t('draw.edge.note'), tag(textInput(n.note, (v) => setE((q) => { q.note = v.slice(0, 40); }), { max: 40 }), 'note')));
        out.push(el('p', { className: 'pc-note' }, t(n.state === 'either' ? 'draw.edge.one_value' : 'draw.edge.units')), el('p', { className: 'pc-note' }, t('draw.edge.not_checked')));
      }
      if (n.kind === 'weld') {   // ORS4.13
        for (const side of ['arrow', 'other']) {
          const w = n[side];
          const type = selectInput([['', t('draw.weld.type.none')], ...G.WELD_TYPES.map((k) => [k, t('draw.weld.type.' + k)])], w?.type || '', (v) => {
            if (!v && !n[side === 'arrow' ? 'other' : 'arrow']) { status(t('draw.weld.err.none')); renderProps(); return; }
            setN(t('draw.weld.undo.change'), (q) => { q[side] = v ? { size: '', length: '', ...(q[side] || {}), type: v } : null; });
          });
          type.dataset.weld = side;
          grid.push(...field(t('draw.weld.' + side), type));
          if (w) {
            const std = ctx.part.weldStandard || '';   // MW.1605: the fields the design's standard uses
            const weldText = (k, label, keep) => grid.push(...field(label, textInput(w[k] || '', (v) => setN(t('draw.weld.undo.change'), (q) => { let s = v.slice(0, 12); if (k === 'count') s = s.replace(/\D/g, '').slice(0, 4); if (s || keep) q[side][k] = s; else delete q[side][k]; }), { max: 12, attrs: { 'data-weld-field': side + '-' + k } })));
            if (std === 'iso' && w.type === 'fillet') {
              const kind = selectInput([['a', ww('mw1605.size_a')], ['z', ww('mw1605.size_z')]], w.sizeKind || 'a', (v) => setN(t('draw.weld.undo.change'), (q) => { if (v === 'a') delete q[side].sizeKind; else q[side].sizeKind = v; }));
              kind.dataset.weldField = side + '-sizeKind';
              grid.push(...field(ww('mw1605.' + side + '_size_kind'), kind));
            }
            weldText('size', t('draw.weld.' + side + '_size'), true);
            if (std === 'iso') weldText('count', ww('mw1605.' + side + '_count'));
            weldText('length', t('draw.weld.' + side + '_length'), true);
            if (std) weldText('pitch', ww('mw1605.' + side + (std === 'iso' ? '_gap' : '_pitch')));
          }
        }
        for (const k of ['around', 'field']) grid.push(check(t('draw.weld.' + k), !!n[k], (v) => setN(t('draw.weld.undo.change'), (q) => { q[k] = v; })));
        grid.push(...field(t('draw.weld.tail'), textInput(n.tail, (v) => setN(t('draw.weld.undo.change'), (q) => { q.tail = v.slice(0, 40); }), { max: 40, attrs: { 'data-weld-field': 'tail' } })));
        if (ctx.part.weldStandard === 'iso') {   // MW.1605
          const dash = selectInput([['below', ww('mw1605.dash_below')], ['above', ww('mw1605.dash_above')]], n.dash || 'below', (v) => setN(t('draw.weld.undo.change'), (q) => { if (v === 'above') q.dash = v; else delete q.dash; }));
          dash.dataset.weldField = 'dash';
          grid.push(...field(ww('mw1605.dash'), dash));
        }
        out.push(el('p', { className: 'pc-note', dataset: { weldStandardLine: ctx.part.weldStandard || 'none' } }, ww('mw1605.uses_' + (ctx.part.weldStandard || 'none'))));
        out.push(el('p', { className: 'pc-note' }, t('draw.weld.not_checked')));
      }
      if (n.kind !== 'datum' && n.dim === undefined && !(n.kind === 'edge' && n.general)) {   // MW.1755: a frame on a dimension has no leader; MW.1725: how this symbol's leader ends (a datum keeps its triangle)
        const lead = selectInput([['', ew('mw1725.as_sheet')], ...END_KINDS.map((k) => [k, ew('mw1725.end.' + k)])], n.head || '', (v) => setN(ew('mw1725.undo_leader'), (q) => { if (v) q.head = v; else delete q.head; }));
        lead.dataset.end = 'symbol-leader';
        grid.push(...field(ew('mw1725.leader_ends'), lead));
      }
      out.push(el('div', { className: 'pc-props' }, ...grid));
      const dl = el('dl', { className: 'pc-dl' });
      fillDl(dl, [[t('app.gdt.reads'), G.describe(n)], [t('app.gdt.on'), n.kind === 'edge' && n.general ? t('draw.edge.on_sheet') : t('app.gdt.on_view', { view: viewWord(n.view) })]]);
      out.push(el('div', { className: 'pc-block' }, dl));
      out.push(el('p', { className: 'pc-note' }, t(n.dim !== undefined ? 'mw1755.frame_drag' : n.kind === 'edge' && n.general ? 'draw.edge.drag_general' : 'app.gdt.drag_note')));
      if (n.kind === 'fcf' && ctx.drawingState.sheet) {   // MW.1755: the frame may hang on a dimension of its view
        const dims = DDU.frameDims(n.view);
        if (n.dim !== undefined) {
          const on = dims.find(([k]) => k === n.dim);
          out.push(el('div', { className: 'pc-block pc-actions', dataset: { frameOn: n.dim } }, el('span', { className: 'grow' }, t('mw1755.frame_on', { dim: on ? on[1] : n.dim })),
            btn(t('mw1755.detach'), () => DDU.detachFrame(n.id), 'pc-btn btn-line btn-xs-cc', { dataset: { frameDetach: '1' } })));
        } else if (dims.length) {
          const pick = selectInput([['', '—'], ...dims], '', (v) => { if (v) DDU.attachFrame(n.id, v); });
          pick.dataset.frameAttach = '1';
          out.push(el('div', { className: 'pc-props' }, ...field(t('mw1755.attach_dim'), pick)));
        }
      }
      out.push(FAV.selectedBlock(n), FAV.panel());   // MW.330
      const canHold = !ctx.asm && n.dim === undefined && !(n.kind === 'edge' && n.general), nowN = (ctx.drawingState.sheet?.notes || []).find((q) => q.id === n.id);   // MW.1056
      if (nowN?.lost) out.push(el('p', { className: 'pc-msg is-error', dataset: { noteLost: '1' } }, t('draw.note.lost')));
      out.push(el('div', { className: 'pc-block pc-actions' }, ...(canHold ? [btn(t('draw.dim.panel.attach'), () => DDU.attach(n.id), nowN?.lost ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { attach: '1' } })] : []), btn(t('draw.item.copy'), () => DIU.action('copy'), 'pc-btn btn-line btn-xs-cc', { dataset: { itemCopy: '1' } }), btn(t('draw.item.duplicate'), () => DIU.action('duplicate'), 'pc-btn btn-line btn-xs-cc', { dataset: { itemDuplicate: '1' } }), btn(t('app.btn.delete'), () => deleteNote(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger'), btn(t('app.btn.done'), () => { ctx.drawingState.sel = null; composeShow(); renderProps(); })));
    } else if (ctx.drawingState?.sheet && (dimOut = DDU.itemPanel(d))) {   // ORS4.11: the selected dimension or center mark
      head = dimOut.head;
      out.push(...dimOut.out);
    } else if (ctx.drawingState?.view && ctx.drawingState.sheet && (viewOut = DV.viewPanel(d))) {   // ORS4.12: the selected view
      head = t('draw.panel.view_head');
      const cutView = (ctx.asm || ctx.drawingState?.data?.bodies) ? DCU.viewBlock(d, ctx.drawingState.view) : null;   // MW.178
      out.push(...viewOut, ...(cutView ? [cutView] : []), LUI.viewBlock(ctx.drawingState.view), viewAloneBlock(), ...DV.sheetMessages(d, ctx.drawingState.sheet, ctx.drawingState.view));
    } else {
      const drawingNow = ctx.drawingState?.sheet ? DV.toolPanel() : null;   // MW.193
      if (drawingNow) out.push(drawingNow);
      if (ctx.drawingState?.sheet) out.push(DV.sheetPanel(d), DV.viewsPanel(d), ...(ctx.asm ? [...DIU.mainPanel(d), DCU.sheetBlock(d)] : [...DDU.mainPanel(d), DCU.sheetBlock(d)]), DIU.guidePanel(d), DCO.linesBlock(d), DCO.defaultsBlock(d));   // ORS4.11 / ORS4.15; ORS4.14: balloons and the parts list
      const grid = [];
      grid.push(...field(t('app.drawing.section_aa'), selectInput([['', t('app.drawing.none')], ['front', t('app.drawing.of_front')], ['top', t('app.drawing.of_top')], ['right', t('app.drawing.of_right')]], d.section ? d.section.of : '', (v) => {
        commitDrawing(t('app.undo.section_view'), (dd) => {
          dd.section = v ? { of: v } : null; if (v) DM.setHideBodies(dd, 'section', DM.ownHidden(dd, v));   /* MW.1580 */ if (!v && dd.detail?.of === 'section') { dd.detail = null; DM.setViewName(dd, 'detail', ''); }
          if (!v) DM.setViewName(dd, 'section', '');   // MW.829: a section made later starts with its automatic name
          if (!v) for (const q of (dd.views || []).filter((x) => x.of === 'section')) DM.removeView(dd, q.id);   // ORS4.12: views taken from it go with it
        }, { refetch: true });
      })));
      if (d.section) grid.push(...field(t('app.drawing.cut_at'), numInput(d.section.at ?? sectionCentre(d.section.of), (v) => commitDrawing(t('app.undo.section_position'), (dd) => { dd.section.at = v; }, { refetch: true }))));
      grid.push(...field(t('app.drawing.detail_b'), selectInput([['', t('app.drawing.none')], ['front', t('app.drawing.from_front')], ['top', t('app.drawing.from_top')], ['right', t('app.drawing.from_right')], ...(d.section ? [['section', t('app.drawing.from_section')]] : [])], d.detail ? d.detail.of : '', (v) => {
        if (!v) { commitDrawing(t('app.undo.detail_view'), (dd) => { dd.detail = null; DM.setViewName(dd, 'detail', ''); }); return; }
        drawingTool('detail'); if (DV.detailShape() === 'circle') status(t('app.drawing.click_detail_centre', { view: viewWord(v) }), true);
      })));
      if (d.detail) grid.push(...DV.detailRows('detail', d.detail).flat());   // MW.661: region, border, size and scale
      if (!ctx.asm) { const cb = check(t('drawing.holedims.panel'), !!d.holeDims, (v) => commitDrawing(t('drawing.holedims.undo'), (dd) => { if (v) dd.holeDims = true; else delete dd.holeDims; })); cb.dataset.holeDims = '1'; grid.push(cb); }   // 0.8 EG.20
      if (d.holeDims && ctx.drawingState?.sheet?.holeDims) { const hd = ctx.drawingState.sheet.holeDims; grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v pc-muted', dataset: { holeDimsCount: String(hd.holes) } }, t('drawing.holedims.count', { n: hd.holes, sizes: hd.sizes, view: t('drawing.view.' + hd.view) }))); }
      if (!ctx.asm) grid.push(...field(t('drawing.holes.panel'), selectInput([['', t('drawing.holes.none')], ...['front', 'top', 'right'].map((k) => [k, t('drawing.holes.of', { view: viewWord(k) })])], d.holeTable ? d.holeTable.view : '', (v) => commitDrawing(t('drawing.holes.undo'), (dd) => { if (v) dd.holeTable = { view: v }; else delete dd.holeTable; }))));
      if (d.holeTable && ctx.drawingState?.sheet?.holeTable) { const ht = ctx.drawingState.sheet.holeTable; grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v pc-muted', dataset: { holeCount: String(ht.rows.length) } }, t('drawing.holes.count', { n: ht.rows.length }) + (ht.skipped ? ' ' + t('drawing.holes.skipped', { n: ht.skipped }) : ''))); }
      else if (d.holeTable && !named()) grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v pc-muted' }, t('drawing.holes.exact')));
      out.push(el('div', { className: 'pc-props' }, ...grid));
      out.push(drawingSetPanel(), DIU.symbolsPanel(), titleBlockPanel(d), revisionsPanel(d), TPL.panel(d));
      const sh = ctx.drawingState?.sheet;
      out.push(...DV.sheetMessages(d, sh));
      if (sh && ctx.asm) out.push(el('p', { className: 'pc-note' }, t('draw.asm.mesh_note')));
      else if (sh && !sh.exact) out.push(el('p', { className: 'pc-note' }, exactOff() ? t('kernel.drawing.note') : exact.state === 'loading' ? t('app.drawing.mesh_note_loading') : t('app.drawing.mesh_note_failed')));
      if (d.notes.length) out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.drawing.notes_on_sheet')),
        el('ul', { className: 'pc-list' }, ...d.notes.map((q) => el('li', {}, el('span', { className: 'grow' + (G.validate(q) ? ' is-bad' : '') }, G.describe(q)), btn(t('app.btn.select'), () => { ctx.drawingState.sel = q.id; composeShow(); renderProps(); }, 'pc-linkbtn'))))));
      out.push(FAV.panel());   // MW.330
      out.push(el('p', { className: 'pc-note' }, t('app.drawing.notes_help')));
      out.push(DCO.blackSwitch());
      if (!ctx.asm) {   // 0.14 MW.304: the stamp is always written inside the file; this prints the same facts as a small line on the sheet
        const c = check(t('draw.stamp.line_option'), !!settings.stampLine, (v) => { settings.stampLine = v; try { localStorage.setItem('partcraft.settings', JSON.stringify(settings)); } catch { /* this visit keeps it */ } });
        c.dataset.stampLine = '1';
        out.push(el('div', { className: 'pc-block' }, c, el('p', { className: 'pc-note' }, t('draw.stamp.line_note'))));
      }
      out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('app.drawing.export_pdf'), () => exportDrawing(), 'pc-btn btn-plot btn-xs-cc is-primary'), btn(t('app.drawing.back'), () => leaveDrawing())));
      if (ctx.drawingState?.sheet) out.push(otherFormats());   // MW.167
    }
    const colorRow = ctx.drawingState?.sheet ? DCO.selectionBlock(d, DIU.selected()) : null;   // MW.178: one color for everything selected
    if (colorRow) out.unshift(colorRow);
    ui.propsH.textContent = head;
    swapChildren(ui.props, out);
  }

  /** The title block's fields (part.drawing.title; empty = left out, Title falls back to the part's name, Date to today). */
  function titleBlockPanel(d) {
    const tt = d.title || {};
    const setT = (k, v) => commitDrawing(t('drawing.undo.title'), (dd) => { const n = { ...(dd.title || {}) }; if (v) n[k] = v; else delete n[k]; if (Object.keys(n).length) dd.title = n; else delete dd.title; });
    const ownMass = massText(ctx.asm ? massOfAsm(d) : partMass(ctx.part, ctx.regen, exportBodies), { inch: DU.isInch(DU.plain(d.units)) });   // MW.464: what the cell shows with nothing typed
    const rows = [['title', { placeholder: ctx.part.name }], ['material', { placeholder: ctx.part.material?.name || '—', reset: true }], ['mass', { placeholder: ownMass, reset: true }], ['number', {}], ['rev', { placeholder: d.revisions?.length ? d.revisions[d.revisions.length - 1].rev : '' }], ['company', {}], ['drawnBy', {}], ['checkedBy', {}], ['approvedBy', {}],
      ['date', { placeholder: new Date().toISOString().slice(0, 10) }], ['tolerance', { placeholder: t('drawing.panel.tolerance_ph') }], ['finish', {}]];
    const grid = [];
    for (const [k, o] of rows) {
      const inp = textInput(tt[k], (v) => {
        if (k === 'date' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { status(t('drawing.panel.date_bad')); renderProps(); return; }
        setT(k, v);
      }, { max: P.TITLE_FIELDS[k], placeholder: o.placeholder || '', attrs: { 'data-title-field': k } });
      if (o.reset) {   // MW.464: a typed value is marked, and Reset gives the part's own back
        inp.dataset.typed = tt[k] ? '1' : '0';
        const rb = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { titleReset: k }, disabled: !tt[k], title: t('drawing.panel.reset_typed'), onclick: () => setT(k, '') }, t('drawing.panel.reset'));
        grid.push(...field(t('drawing.panel.' + k) + (tt[k] ? ' ' + t('drawing.panel.typed_mark') : ''), el('span', { className: 'pc-row-inline' }, inp, rb)));
        continue;
      }
      grid.push(...field(t('drawing.panel.' + k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())), inp));
    }
    // ORS4.42: a logo in the company cell of the built-in title block
    const logoBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { titleLogo: '1' }, onclick: chooseLogo }, t(tt.logo ? 'drawing.logo.replace' : 'drawing.logo.choose'));
    const logoOff = tt.logo ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { titleLogoOff: '1' }, onclick: () => commitDrawing(t('drawing.logo.undo_remove'), (dd) => { if (dd.title) delete dd.title.logo; }) }, t('drawing.logo.remove')) : null;
    grid.push(...field(t('drawing.logo.label'), el('span', { className: 'pc-row-inline' }, logoBtn, logoOff)));
    const state = ctx.asm ? null : statusPanel(d, { el, field, selectInput, textInput, check, commitDrawing, status, renderProps });   // MW.131 (part drawings)
    if (state) grid.push(...state.rows);
    const mat = el('p', { className: 'pc-note' }, ctx.part.material ? t('drawing.panel.material_is', { name: ctx.part.material.name }) : t('drawing.panel.material_none'));
    return el('div', { className: 'pc-block', dataset: { titleBlock: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('drawing.panel.title_block')), el('div', { className: 'pc-props' }, ...grid), mat, ...(state ? [state.note] : []));
  }
  /** ORS4.42: the drawings of this part or assembly: choose, add, rename, delete. Each change is one undo step. */
  function drawingSetPanel() {
    const first = t('drawing.set.default'), list = SET.drawingList(ctx.part, first), at = list.findIndex((e) => e.current);
    const change = (label, fn) => {
      let ok = true;
      ctx.drawingState.sel = null; ctx.drawingState.view = null; ctx.drawingState.sheetId = 's1';
      commitDrawing(label, () => { ok = fn(); }, { asIs: true, refetch: true });
      if (ok === false) status(t('drawing.set.full', { n: SET.MAX_DRAWINGS }), true);
    };
    const pick = selectInput(list.map((e, i) => [String(i), e.name]), String(at), (v) => change(t('drawing.set.undo_open'), () => SET.openDrawing(ctx.part, +v)));
    pick.dataset.drawingSet = '1';
    const name = textInput(list[at].name, (v) => { if (SET.cleanName(v) && SET.cleanName(v) !== list[at].name) change(t('drawing.set.undo_rename'), () => SET.renameDrawing(ctx.part, first, v)); });
    name.dataset.drawingName = '1';
    const add = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { drawingNew: '1' }, onclick: () => change(t('drawing.set.undo_new'), () => SET.addDrawing(ctx.part, first, SET.freeName(ctx.part, first), ctx.asm ? ctx.asmSession.fresh() : { section: null, detail: null, notes: [], rings: true, ...readDefaults() })) }, t('drawing.set.new'));
    const del = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', dataset: { drawingDelete: '1' }, disabled: list.length < 2, onclick: () => change(t('drawing.set.undo_delete'), () => SET.removeDrawing(ctx.part)) }, t('drawing.set.delete'));
    return el('div', { className: 'pc-block', dataset: { drawingSetBlock: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('drawing.set.heading')),
      el('div', { className: 'pc-props' }, ...field(t('drawing.set.showing'), pick), ...field(t('drawing.set.name'), name)), el('div', { className: 'pc-row-inline' }, add, del));
  }
  /** A picture file → a small JPEG on white for the title block. */
  function chooseLogo() {
    const input = el('input', { type: 'file', accept: FILE_ACCEPT, hidden: true, dataset: { logoFile: '1' } });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return;
      try {
        const { bitmap } = await readBitmap(f);
        const k = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bitmap.width * k)); c.height = Math.max(1, Math.round(bitmap.height * k));
        const g = c.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height);
        const logo = { data: c.toDataURL('image/jpeg', 0.9), px: c.width, py: c.height };
        commitDrawing(t('drawing.logo.undo_add'), (dd) => { dd.title = { ...(dd.title || {}), logo }; });
      } catch (e) { status(t('draw.item.err.picture', { error: e.code ? t(e.code, e.vars || {}) : e.message }), true); }
    });
    for (const old of document.querySelectorAll('input[data-logo-file]')) old.remove();
    document.body.append(input);
    input.click();
  }
  /** The revision list (part.drawing.revisions, oldest first): add one with the next letter and today's date, edit, delete. */
  function revisionsPanel(d) {
    const revs = d.revisions || [];
    const setR = (i, k, v) => commitDrawing(t('drawing.undo.revision'), (dd) => { if (dd.revisions?.[i]) dd.revisions[i] = { ...dd.revisions[i], [k]: v }; });
    const items = revs.map((r, i) => el('li', { dataset: { revRow: String(i), ...(r.issued ? { revIssued: '1' } : {}) }, title: r.issued ? t('draw.rev.is_issued') : '' },
      r.issued ? el('i', { className: 'bi bi-lock-fill', 'aria-label': t('draw.rev.is_issued') }) : '',
      textInput(r.rev, (v) => setR(i, 'rev', v), { max: 8, attrs: { 'aria-label': t('drawing.panel.rev_rev'), 'data-rev-field': 'rev', style: 'width:3.5rem;flex:0 0 auto' } }),
      textInput(r.desc, (v) => setR(i, 'desc', v), { max: 120, attrs: { 'aria-label': t('drawing.panel.rev_desc'), 'data-rev-field': 'desc', className: 'pc-input grow' } }),
      textInput(r.date, (v) => { if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { status(t('drawing.panel.date_bad')); renderProps(); return; } setR(i, 'date', v); }, { max: 10, attrs: { 'aria-label': t('drawing.panel.rev_date'), 'data-rev-field': 'date', style: 'width:6.5rem;flex:0 0 auto' } }),
      textInput(r.by, (v) => setR(i, 'by', v), { max: 40, attrs: { 'aria-label': t('drawing.panel.rev_by'), 'data-rev-field': 'by', style: 'width:4rem;flex:0 0 auto' } }),
      btn(t('drawing.panel.rev_delete'), () => commitDrawing(t('drawing.undo.revision_delete'), (dd) => { dd.revisions.splice(i, 1); if (!dd.revisions.length) delete dd.revisions; }), 'pc-linkbtn', { dataset: { revDelete: String(i) } })));
    const full = revs.length >= P.MAX_REVISIONS;
    return el('div', { className: 'pc-block', dataset: { revisions: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('drawing.panel.revisions')),
      revs.length ? el('ul', { className: 'pc-list pc-revs' }, ...items) : el('p', { className: 'pc-note' }, t('drawing.panel.no_revisions')),
      el('div', { className: 'pc-actions' }, DIU.issueButton(), btn(t('drawing.panel.rev_add'),() => commitDrawing(t('drawing.undo.revision_add'), (dd) => { dd.revisions = [...(dd.revisions || []), { rev: nextRevision(dd.revisions), desc: '', date: new Date().toISOString().slice(0, 10), by: '' }]; }), 'pc-btn btn-line btn-xs-cc', { disabled: full, title: full ? t('drawing.panel.rev_full', { n: P.MAX_REVISIONS }) : '', dataset: { revAdd: '1' } })), revColumnsPanel(d));
  }

  /** MW.1016: the revision table's columns, folded: which are shown, their headings, widths and order (part.drawing.revTable). */
  let revColsOpen = false;
  function revColumnsPanel(d) {
    const own = d.revTable?.cols || REV_KEYS.map((k) => ({ k }));
    const all = [...own.map((c) => ({ ...c, on: true })), ...REV_KEYS.filter((k) => !own.some((c) => c.k === k)).map((k) => ({ k, on: false }))];
    const sheetW = ctx.drawingState?.sheet?.w || 420;
    const fm = ctx.drawingState?.sheet?.frame;   // MW.1253: the sheet's own margins
    const now = revColumns(d.revTable, sheetW, fm ? (fm.l + fm.r) / 2 : SHEET_MARGIN);
    const mm = (v) => String(+v.toFixed(1));
    // the list as it is to be written; a list that says nothing of its own takes the key out, so the table is today's again
    const write = (list, focus) => {
      const cols = list.filter((c) => c.on).map((c) => ({ k: c.k, ...(c.head ? { head: c.head } : {}), ...(c.w !== undefined ? { w: c.w } : {}) }));
      const plain = cols.length === REV_KEYS.length && cols.every((c, i) => c.k === REV_KEYS[i] && c.head === undefined && c.w === undefined);
      commitDrawing(t('drawing.undo.revcols'), (dd) => { if (plain) delete dd.revTable; else dd.revTable = { cols }; });
      if (focus) { const el2 = focus.map((q) => ui.props.querySelector(q)).find((x) => x && !x.disabled); el2?.focus({ preventScroll: true }); }
    };
    const set = (k, fn, focus) => { const list = all.map((c) => ({ ...c })); fn(list.find((c) => c.k === k), list); write(list, focus); };
    const rows = all.map((c, i) => {
      const word = t('drawing.rev.' + c.k), name = c.head || word;
      const tick = el('input', { type: 'checkbox', checked: c.on, disabled: c.k === 'rev', 'aria-label': t('drawing.panel.revcol_show', { name: word }), dataset: { revcolShow: c.k } });
      tick.addEventListener('change', () => set(c.k, (q) => { q.on = tick.checked; }));
      const head = textInput(c.head || '', (v) => set(c.k, (q) => { if (v) q.head = v; else delete q.head; }), { max: REV_HEAD_MAX, placeholder: word, attrs: { 'aria-label': t('drawing.panel.revcol_head', { name: word }), 'data-revcol-head': c.k, disabled: !c.on } });
      const used = now.cols.find((q) => q.k === c.k);
      const width = textInput(c.w !== undefined ? mm(c.w) : '', (v) => {
        const n = Number(v.replace(',', '.'));
        if (v && !(n >= REV_W_MIN && n <= REV_W_MAX)) { status(t('drawing.panel.revcol_bad_width', { min: REV_W_MIN, max: REV_W_MAX }), true); renderProps(); return; }
        set(c.k, (q) => { if (v) q.w = n; else delete q.w; });
      }, { max: 8, placeholder: used ? mm(used.w) : '', attrs: { 'aria-label': t('drawing.panel.revcol_width', { name }), 'data-revcol-width': c.k, inputMode: 'decimal', disabled: !c.on } });
      const move = (step, icon, key) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', disabled: !c.on || i + step < 0 || i + step >= own.length, 'aria-label': t('drawing.panel.revcol_' + key, { name }), dataset: { ['revcol' + (step < 0 ? 'Up' : 'Down')]: c.k },
        onclick: () => set(c.k, (q, list) => { list.splice(i, 1); list.splice(i + step, 0, q); }, [`[data-revcol-${step < 0 ? 'up' : 'down'}="${c.k}"]`, `[data-revcol-${step < 0 ? 'down' : 'up'}="${c.k}"]`]) }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
      return el('li', { dataset: { revcolRow: c.k } }, tick, head, width, move(-1, 'bi-arrow-up', 'up'), move(1, 'bi-arrow-down', 'down'));
    });
    const fold = el('details', { className: 'pc-revcols', open: revColsOpen, dataset: { revColumns: '1' } },
      el('summary', {}, el('span', {}, t('drawing.panel.revcol_title')), el('i', { className: 'bi bi-chevron-down', 'aria-hidden': 'true' })),
      el('p', { className: 'pc-note' }, t('drawing.panel.revcol_note')),
      el('ul', { className: 'pc-list pc-revcol-list' }, ...rows),
      now.cramped ? el('p', { className: 'pc-msg is-error', dataset: { revcolCramped: '1' } }, t('drawing.panel.revcol_cramped', { w: mm(now.width) })) : '',
      el('div', { className: 'pc-actions' }, btn(t('drawing.panel.revcol_reset'), () => commitDrawing(t('drawing.undo.revcols'), (dd) => { delete dd.revTable; }), 'pc-btn btn-line btn-xs-cc', { disabled: !d.revTable, dataset: { revcolReset: '1' } })));
    fold.addEventListener('toggle', () => { revColsOpen = fold.open; });
    return fold;
  }

  function sectionCentre(of) {
    const b = ctx.regen?.stats?.bbox; if (!b) return 0;
    const dir = { front: [0, 0, 1], top: [0, 1, 0], right: [1, 0, 0] }[of];
    return +V.dot(dir, b.min.map((v, i) => (v + b.max[i]) / 2)).toFixed(4);
  }

  function deleteNote() {
    const id = ctx.drawingState?.sel;
    if (!id) return;
    if (DIU.selected().length > 1 || !/^[gmco]/.test(id)) { DIU.removeSelected(); return; }   // ORS4.13
    if (/^o/.test(id)) { DDU.ord.remove(id); return; }   // MW.188
    if (/^[mc]/.test(id)) { DDU.remove(id); return; }   // ORS4.11
    commitDrawing(t('app.undo.delete_note'), (d) => { d.notes = d.notes.filter((q) => q.id !== id); });
    ctx.drawingState.sel = null; composeShow(); renderProps();
    status(t('app.drawing.note_deleted'));
  }

  /** MW.248: what an export does about reference bodies: the question when there are some (unless the caller has the answer). → null = stop. */
  const refChoice = (given = null) => given || askReference({ ask, el }, ctx.regen ? exportBodies(ctx.part, ctx.regen).reference : 0);
  async function exportMesh(kind, given = null) {
    if (ctx.mode === 'sketch') exitSketch();
    if (!ctx.regen?.mesh) { status(t('app.export.no_solid')); return; }
    let choice = await refChoice(given);
    if (!choice) return;
    if (!given) { const only = ctx.exportOnly?.(); if (only === false) return; if (only) choice = { ...choice, only }; }   // MW.1281: Picked only
    // cosmetic threads cut in the file only: the file is written from a threaded copy, the open part stays as it is (export-threads-ui.js)
    let src = await ctx.threadExport.source();
    if (!src) return;
    const tol = cleanChord(chordPref.get());
    if (tol) {   // 0.15 MW.856: the file is written from a build of its own, as fine as the chord tolerance asks (export-chord.js)
      status(t('mw856.working'), true);
      try {
        const r = await chordShape(src.part, src.regen, tol, { upTo: firstRolled(src.part, src.regen) });
        src = { ...src, part: r.part, regen: r.regen, note: src.note + ' ' + chordWords(tol, r) };
      } catch (e) { status(t('app.export.failed', { error: e && e.message ? e.message : String(e) }), true); return; }
    }
    // from Check for 3D printing with a kept way to lie: the file is written turned, as it was checked
    // bodies with ways of their own (MW.1437): a file with an object per body turns each its own way; the whole-part turn is not used then
    const PB = ['3mf', 'amf', 'wrl'].includes(kind) ? await import('./print-bodies.js') : null;
    const ways = PB?.bodyWays(ctx.part) || null, eachWay = !!ways && !!src.regen?.mesh?.triFace && Object.keys(ways).some((id) => src.regen.bodies?.some((b) => b.id === id));
    const OR = given?.down && !eachWay ? await import('./print-orient.js') : null;
    // MW.1603: the print is set down on the lowest point of what the file holds, not of a reference body it leaves out
    const held = OR ? exportBodies(src.part, src.regen, choice).mesh : null;
    if (OR) src = { ...src, regen: { ...src.regen, mesh: OR.turnedForFile(src.regen.mesh, given.down, held) }, note: src.note + ' ' + t('app.print3d.lay.file') };
    const out = exportBodies(src.part, src.regen, kind === 'fbx' ? { ...choice, hidden: false } : choice);
    if (out.none) { status(t('refbody.nothing'), true); return; }
    const name = ctx.fileBase(), outMesh = out.mesh, left = out.hidden, refSaid = referenceNote(out) ? ' ' + referenceNote(out) : '';
    const note = (left ? ' ' + t('app.export.hidden_left_out', { n: left }) : '') + (choice.only ? ' ' + t('mw1281.export.done_picked', { n: choice.only.length }) : '') + refSaid + src.note;
    let inlays = choice.only ? [] : inlaysOf(src.part, src.regen);   // MW.1281: an inlay is not known by its body
    if (OR && inlays.length) {   // turned by the same turn and set down on the same point as the body
      const body = ctx.regen.mesh.positions, all = [body, ...inlays.map((q) => q.positions)], joined = new Float32Array(all.reduce((s, a) => s + a.length, 0));
      all.reduce((o, a) => { joined.set(a, o); return o + a.length; }, 0);
      const turned = OR.turnedForFile({ positions: joined }, given.down, held).positions;
      let o = body.length;
      inlays = inlays.map((q) => ({ ...q, positions: turned.slice(o, o += q.positions.length) }));
    }
    const inlayNote = inlays.length ? ' ' + t(kind === '3mf' || kind === 'obj' || kind === 'glb' || kind === 'gltf' || kind === 'wrl' || kind === 'amf' || kind === 'scad' ? 'emboss.export.two_pieces' : 'emboss.export.stl_no_inlay') : '';   // 0.14 MW.414: a Flush Emboss's fill
    let note2 = kind === 'fbx' || kind === 'ply' ? note : note + inlayNote;
    const eachBody = (m) => {
      if (!eachWay) return null;
      const bed = PLM.effectiveBed(ctx.part.printChoice || null) || (Array.isArray(settings.bed) ? settings.bed : null);
      const r = PB.arrangeBodies(m, src.regen.faceBody, { ways, partDown: ctx.part.print?.down || null, bed: bed ? [bed[0], bed[1]] : undefined, extra: inlays });
      if (r) { inlays = r.extra; note2 += ' ' + t('mw1437.file.each'); }
      return r;
    };
    if (kind === 'stl') { const unit = meshUnitPref.get(); download(X.stlBinary(outMesh, name, { unit }), name + '.stl', 'model/stl'); status((unit === 'mm' ? t('app.export.stl', { file: name + '.stl', n: outMesh.indices.length / 3 }) : uw('mw1714.done.stl', { file: name + '.stl', n: outMesh.indices.length / 3, unit: t('mw1087.unit.' + unit) })) + ' ' + upWords('stl') + note2); window.ccLessons?.emit('print.export'); }
    else if (kind === 'bdf') {   // NASTRAN bulk data: the body's triangles as shell elements (nas-part.js)
      const r = (await import('./nas-part.js')).surfaceBdf(outMesh, name);
      download(r.text, name + '.bdf', 'text/plain'); status(t('nas.saved', { file: name + '.bdf', nodes: r.nodes, elements: r.elements }) + note2);
    }
    else if (kind === '3mf') {
      const { threeMfBodies: threeMfObjects } = await import('./export-mesh.js');   // 0.14 MW.319: the one gathering (inlays, a body each, the finish color)
      const { partColors3mf } = await import('./print-colors-choice.js');   // 0.14 MW.319: colors kept (names, merged) or one color
      const own = (await import('./threemf-part.js')).part3mf(src.part, src.regen, outMesh);   // MW.1359: support marks, kept slicer settings
      const laidEach = eachBody(own.mesh), mesh3 = laidEach ? laidEach.mesh : own.mesh;
      const picked = await partColors3mf({ ask, el, t, mesh: mesh3, name, objects: threeMfObjects({ ...src.part, printObjects: undefined }, src.regen, mesh3, name, inlays, !!laidEach), bodies: () => threeMfObjects(src.part, src.regen, mesh3, name, inlays, true), rows: own.rows(el, t), quiet: !!ctx.ST?.capture,
        together: laidEach ? null : { get: () => ctx.part.printObjects, set: (c) => { hist.push(ctx.part, t('mw1302.undo')); if (c) ctx.part.printObjects = c; else delete ctx.part.printObjects; ctx.dirty = true; updateTools(); } },   // MW.1302: bodies laid each its own way are never one object
        design: { get: () => ctx.part.filaments, set: (map) => { hist.push(ctx.part, t('app.export.3mf.colors.undo')); if (Object.keys(map).length) ctx.part.filaments = map; else delete ctx.part.filaments; ctx.dirty = true; updateTools(); } } });   // 0.15 MW.796
      if (!picked) return;
      const opts = own.options();
      if (laidEach && opts.marks) opts.marks = { ...opts.marks, mesh: mesh3 };   // the support marks ride on the turned triangles
      const unit = meshUnitPref.get();   // 0.16 MW.1714
      download(X.threeMf(mesh3, name, { ...picked, ...opts, unit }), name + '.3mf', 'model/3mf'); status((unit === 'mm' ? t('app.export.3mf', { file: name + '.3mf' }) : uw('mw1714.done.3mf', { file: name + '.3mf', unit: t('mw1087.unit.' + unit) })) + ' ' + upWords('3mf') + note2); window.ccLessons?.emit('print.export');
    }
    else if (kind === 'fbx') {   // 0.13 ORS5.2: names, normals and a material, in millimeters, Y up (fbx-partcraft.js over lib/fbx)
      import('./fbx-partcraft.js').then(({ partFbx }) => { const r = partFbx(src.part, exportRegen(src.part, src.regen, { ...choice, hidden: false }), { name }); download(r.bytes, name + '.fbx', 'application/octet-stream'); status(t('app.export.fbx', { file: name + '.fbx', n: r.report.triangles }) + refSaid + src.note); })
        .catch((e) => status(t('app.export.failed', { error: e && e.message ? e.message : String(e) })));
    }
    else if (kind === 'obj' || kind === 'glb' || kind === 'gltf' || kind === 'ply' || kind === 'wrl' || kind === 'amf' || kind === 'scad') {   // 0.14 MW.169: the part's name and color (export-mesh.js); 0.16 MW.1087: VRML and AMF, one object per body
      import('./export-mesh.js').then(({ partScene, bodyScene, splitScene, writeMesh }) => { const solo = kind === 'wrl' || kind === 'amf' || kind === 'scad', laidEach = eachBody(outMesh), r = writeMesh(kind, solo ? bodyScene(src.part, src.regen, laidEach?.mesh || outMesh, name, inlays) : kind === 'ply' ? partScene(src.part, outMesh, name, []) : splitScene(src.part, src.regen, laidEach?.mesh || outMesh, name, inlays), name), file = name + '.' + r.ext; download(r.data, file, r.mime); status((solo ? t(kind === 'wrl' && r.up === 'z' ? 'mw1142.done.wrl' : 'mw1087.done.' + kind, { file, n: r.triangles, objects: r.objects, unit: t('mw1087.unit.' + r.unit) }) : kind === 'gltf' || (r.unit && r.unit !== (kind === 'glb' ? 'm' : 'mm')) ? uw('mw1714.done.mesh', { file, n: r.triangles, unit: t('mw1087.unit.' + r.unit) }) : t(kind === 'glb' ? 'mw169.done.glb' : 'mw169.done.mm', { file, n: r.triangles })) + upSay(kind) + note2); })
        .catch((e) => status(t('app.export.failed', { error: e && e.message ? e.message : String(e) })));
    }
    else {
      const names = facePref.get().names && !OR ? faceNames(src.part, src.regen) : null;   // MW.1378
      const schema = stepSchemaOf(kind), plan = colorPlan(src.part, { ...src.regen, mesh: outMesh }), paint = schema === 'AP203' ? null : plan;   // MW.1517: AP203 carries no colors
      const s = X.stepFaceted(paint ? paint.regen.mesh : outMesh, name, { schema, faceNames: names ? (paint ? paint.names(names.labels) : names.labels) : null, faceGroups: paint?.groups || null });
      let asProducts = false;   // MW.1549: the same question and the same text pass as the exact export
      if (exportBodiesCount(src.part, src.regen, choice) > 1) { asProducts = await askProducts(schema, given); if (asProducts === null) return; }
      const done = finishStep(paint ? paint.apply(s.text, s.groupIds) : s.text, { part: src.part, regen: exportRegen(src.part, src.regen, choice), bodiesAsProducts: asProducts, material: ctx.part.material || null });
      download(inStepUnit(schema === 'AP203' ? asAp203(done.text) : done.text, ctx.part), name + '.step', 'model/step');   // MW.1740: in the part's unit
      if (done.bodies) note2 += ' ' + t('mw1549.done.products', { n: done.bodies });
      if (done.clear && schema === 'AP203') note2 += ' ' + t('mw1549.done.clear_grey');
      const namesLine = names ? saveFaceList({ names, regen: src.regen, held: facesIn(outMesh) }, src.part, name + '.step', (p) => p) : '';
      status((plan && !paint ? t('mw1484.ask.no_colors') + ' ' : '') + t('app.export.step_faceted', { file: name + '.step', n: s.counts.faces }) + note2 + namesLine, !!namesLine || !!(plan && !paint));
    }
  }

  /**
   * Check for 3D printing (0.5 SG.4, #531): the part (or the whole assembly) as a printer mesh — Z up, mm, as the STL and
   * 3MF exports write it — through print3d.js: closed, faces the right way, not passing through itself; size against
   * the bed in Settings, volume, base, overhangs. Then the usual STL or 3MF export.
   */
  async function checkPrint(kept = null) {
    const picked = kept?.kind === 'face' ? kept : ctx.pick || null;   // Measured object goes on the face that was picked when the check was opened
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    const asmMode = ctx.mode === 'assembly';
    if (!asmMode) await built();
    // 0.14 MW.369: the printer the part (or assembly) is meant for: its bed, else the one in Settings
    const keptNow = () => (asmMode ? ctx.asm?.print?.choice : ctx.part?.printChoice) || null;
    const bedNow = () => { const b = PLM.effectiveBed(keptNow()); return b ? (keptNow().printer.shape === 'round' ? [b[0], b[0], b[2]] : b) : (Array.isArray(settings.bed) ? settings.bed : null); };
    const FU = asmMode ? null : await import('./print-fit-ui.js');   // 0.13 MW.68: the fit test piece
    const fitCtx = FU && {
      ask, el, status, download, part: () => ctx.part, build: () => ctx.regen, name: () => ctx.fileBase(), manifold: ctx.M, bed: () => bedNow(),
      setFit: (note, label) => { hist.push(ctx.part, label); (ctx.part.studies ||= {}).fit = note; ctx.dirty = true; },
      pickedFace: () => (ctx.pick?.kind === 'face' && ctx.pick.flat && ctx.pick.point && ctx.pick.normal ? { point: [...ctx.pick.point], normal: [...ctx.pick.normal], half: 6 } : null),
    };
    if (fitCtx && ctx.regen?.mesh) await FU.askDidItFit(fitCtx);   // never blocks: Not tried yet closes it
    // 0.14 MW.248: the check looks at what is printed: reference bodies are not (in an assembly asm-ui.js leaves them out)
    const refOut = !asmMode && ctx.regen?.mesh ? exportBodies(ctx.part, ctx.regen, { hidden: false }) : null;
    if (refOut?.none) { status(t('refbody.nothing'), true); return; }
    const src = asmMode ? ctx.asmTools.printMesh() : refOut?.mesh;
    // the view still draws every body: colours for the checked triangles are spread back over the whole mesh's
    const keptTris = (() => { if (!refOut?.skip.length) return null; const out = new Set(refOut.skip), m = ctx.regen.mesh, fb = ctx.regen.faceBody, list = []; for (let k = 0; k < m.triFace.length; k++) if (!out.has(fb[m.triFace[k]])) list.push(k); return list; })();
    const paintFaces = (col) => {
      if (!col || !keptTris) { ctx.view.setFaceColors(col); return; }
      const c = ctx.view.bodyColor, all = new Float32Array(ctx.regen.mesh.indices.length / 3 * 9);
      for (let i = 0; i < all.length; i += 3) all.set([c.r, c.g, c.b], i);
      keptTris.forEach((tri, i) => all.set(col.subarray(i * 9, i * 9 + 9), tri * 9));
      ctx.view.setFaceColors(all);
    };
    const paintView = !keptTris ? ctx.view : Object.assign(Object.create(ctx.view), { data: { indices: src.indices }, setFaceColors: paintFaces });
    if (!src) { status(asmMode ? t('ui.asm.export.building') : t('app.export.no_solid')); return; }
    const PR = await import('./print3d.js');
    status(t('app.print3d.checking'), true);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const OR = await import('./print-orient.js');   // 0.16: the part's kept way to lie on the bed (Lay it down)
    const laid = !asmMode ? ctx.part?.print?.down || null : null;
    const { pos, toView, dirView } = OR.placeForCheck(src.positions, laid);   // Y up → Z up, as the exports
    const SU = await import('./print-support-ui.js');   // the support angle, the colored faces, Blocking only and the bed-edge chamfer
    let rep = PR.printCheck({ positions: pos, indices: src.indices, colors: null }, { bed: keptNow()?.printer ? null : settings.bed, overhang: SU.angleOf(asmMode ? null : ctx.part), faces: true });   // 0.14 MW.369: with a kept printer its own line names it
    const mm = (v) => (Math.round(v * 10) / 10).toLocaleString(locale() === 'en-XA' ? 'en' : locale());
    const line = (k, x) => el('li', {}, t(k, x));
    const problems = rep.problems.map((p) => line('app.print3d.p.' + p.kind, { n: p.n }));
    const warningLine = (w) => line('app.print3d.w.' + w.kind, { n: w.n || 0, share: Math.max(1, Math.round((w.share || 0) * 100)), angle: mm(w.angle || 45), x: mm(w.bed?.[0] || 0), y: mm(w.bed?.[1] || 0), z: mm(w.bed?.[2] || 0) });
    const warnings = [];   // the lines beside the check's own (tipping, NFC metal); the check's are drawn afresh at another support angle
    // 0.14 MW.204: standing as it prints (Z up), a part that tips under 10° gets one line of advice (stability.js)
    if (rep.triangles && !rep.problems.some((p) => ['empty', 'open', 'nonmanifold', 'flipped', 'inverted'].includes(p.kind))) {
      const [ME, ST] = await Promise.all([import('./measure.js'), import('./stability.js')]);
      const stand = ST.stability({ points: [{ positions: pos, indices: src.indices }], com: ME.meshMass({ positions: pos, indices: src.indices }).centre, normal: [0, 0, 1] });
      if (stand && !stand.unstable && stand.tipAngle < 10) warnings.push(el('li', { dataset: { printTip: '' } }, t('stab.print_tip', { angle: mm(stand.tipAngle) })));
    }
    // 0.15 MW.671: NFC tag pockets: where to pause for the tag (a note), and metal near it (a warning)
    const nfc = asmMode ? [] : (ctx.part?.features || []).map((f) => ({ f, i: ctx.regen?.results.get(f.id)?.info?.nfc })).filter((x) => x.i?.pause);
    for (const { f, i } of nfc) { const words = nfcMetalWords(i); if (words.length) warnings.push(el('li', { dataset: { printNfcMetal: f.id } }, f.name + ': ' + words.join(' '))); }
    const F_state = () => { const n = ctx.part?.studies?.fit; return n ? (n.pending || !n.state ? 'untested' : n.state) : 'none'; };
    const warnBox = el('div', { className: 'pc-print-warnbox' });
    const drawWarnings = () => SU.drawWarnings({ el, t, box: warnBox, blockOnly: !!settings.printBlockOnly, list: [...rep.warnings.map((w) => ({ kind: w.kind, li: warningLine(w) })), ...warnings.map((li) => ({ kind: 'more', li }))] });
    drawWarnings();
    const body = el('div', { className: 'pc-print' },
      el('p', { className: 'pc-print-verdict', dataset: { printOk: rep.ok ? '1' : '0' } }, t(rep.ok ? 'app.print3d.ready' : 'app.print3d.notready')),
      problems.length ? el('ul', { className: 'pc-print-problems', dataset: { printProblems: '' } }, ...problems) : null,
      warnBox,
      el('ul', { className: 'pc-print-facts' },
        el('li', {}, t(asmMode ? 'app.print3d.what.asm' : 'app.print3d.what.part')),
        ...nfc.map(({ f, i }) => el('li', { dataset: { printNfc: f.id } }, f.name + ': ' + nfcPauseWords(i.pause))),
        refOut && referenceNote(refOut) ? el('li', { dataset: { printReference: String(refOut.reference) } }, referenceNote(refOut)) : null,
        rep.size ? el('li', {}, t('app.print3d.size', { w: mm(rep.size[0]), d: mm(rep.size[1]), h: mm(rep.size[2]) })) : null,
        rep.volume != null ? el('li', {}, t('app.print3d.volume', { v: mm(rep.volume / 1000) })) : null,
        el('li', {}, t('app.print3d.tris', { n: rep.triangles })),
        bedNow() ? null : el('li', {}, t('app.print3d.nobed'))),
      fitCtx ? el('p', { className: 'pc-print-fit', dataset: { printFit: F_state() } }, FU.fitLine(fitCtx)) : null);
    // 0.14 MW.176: the part's Print clearance (print-gap-ui.js); the gap ladder is a button of the window
    const GU = await import('./print-gap-ui.js');
    const gapCtx = { ask, el, status, download, manifold: ctx.M, bed: () => bedNow(), choice: () => keptNow() /* 0.14 MW.369: the gap ladder starts from the part's printer and material */ };
    if (!asmMode) body.append(GU.clearanceBox({ el, part: () => ctx.part, set: (v) => {
      if ((ctx.part.printClearance ?? null) === v) return;
      commit(t('pgap.undo'), () => setPrintClearance(ctx.part, v));
    } }));
    // Fit against the object (print-object-fit-ui.js): only a part with a reference body has the line; Measured object makes one
    let objFit = null, objNext = null;
    if (!asmMode) try {
      const [PRR, OF, MW] = await Promise.all([import('./print-report.js'), import('./print-object-fit-ui.js'), import('./object-fit-words.js')]);
      const refs = PRR.objectReferences(ctx.part, ctx.regen);
      const measured = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: MW.fitWords('measured.button.tip'), dataset: { measuredOpen: '' } }, MW.fitWords('measured.button'));
      const closeFor = (next) => { objNext = next; body.closest('dialog')?.querySelector('button[data-key="cancel"]')?.click(); };
      measured.addEventListener('click', () => closeFor('measured'));
      if (refs.length) {
        objFit = OF.objectFitSection({ el, settings, refs, own: src, manifold: ctx.M, clearance: () => ctx.part.printClearance, loc: () => (locale() === 'en-XA' ? 'en' : locale()) });
        objFit.box.addEventListener('objfit-show', () => closeFor('show'));
        objFit.box.append(el('p', {}, measured));
        body.append(objFit.box);
        objFit.run();
      } else body.append(el('p', {}, measured));
      objFit = { ...(objFit || {}), next: () => objNext };
    } catch (e) { body.append(el('p', { className: 'pc-muted', dataset: { fitState: 'error' } }, String(e && e.message || e))); }
    // 0.14 MW.369: the printer, nozzle and material this is meant for; the bed line names the printer (a part only: an assembly's choice is made in Parts for printing)
    const CU = await import('./print-choice-ui.js');
    const choice = CU.choiceBox({ el, lists: () => PLM.loadLists(), kept: () => keptNow(), size: rep.size || null, volume: rep.volume ?? null,
      bodies: () => (!asmMode && refOut ? refOut.kept.map((b) => ({ id: b.id, name: (ctx.part.bodyInfo?.[b.id]?.name) || b.name || b.id, volume: b.volume })) : []),
      partNozzle: () => nozzleOf(ctx.part), setNozzle: (mm) => ctx.setNozzle(mm),
      set: (next, label) => {
        if (asmMode) return;
        if (JSON.stringify(ctx.part.printChoice || null) === JSON.stringify(next)) return;
        hist.push(ctx.part, label); if (next) ctx.part.printChoice = next; else delete ctx.part.printChoice; ctx.dirty = true;
      } });
    body.append(choice.box);
    // 0.13 MW.36: wall thickness beside the check (print-walls.js, shared with ModelCraft): thin faces red and near-thin
    // orange on the part while the window is open, the places thinnest first with Show, the feature that made each
    const wallsBox = el('div', { className: 'pc-print-walls', dataset: { printWalls: '' } });
    const wallsOut = el('div', {});   // the part that is rebuilt; the limit field stays put (replacing a focused field raises blur errors)
    const ruleWall = !asmMode && ctx.part?.wallRule?.wall >= 0.2 && ctx.part.wallRule.wall <= 10 ? ctx.part.wallRule.wall : null;   // ORS4.29: a part with a Wall rule starts the thinnest wall from it; typing here still wins
    let wallNow = ruleWall ?? settings.wallMin;
    const limit = el('input', { type: 'number', className: 'field-cc', min: '0.2', max: '10', step: '0.1', value: String(wallNow), dataset: { wallsMin: '', ...(ruleWall !== null ? { fromWallRule: '1' } : {}) } });
    limit.addEventListener('change', () => {
      const v = Number(limit.value);
      if (!Number.isFinite(v) || v < 0.2 || v > 10) { limit.value = String(wallNow); return; }
      settings.wallMin = v; wallNow = v;
      try { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s.wallMin = v; localStorage.setItem('partcraft.settings', JSON.stringify(s)); } catch { /* this visit keeps it */ }
      runWalls();
    });
    const closedOk = rep.triangles > 0 && !rep.problems.some((p) => ['empty', 'open', 'nonmanifold', 'flipped', 'inverted'].includes(p.kind));
    let wallsSeq = 0, WM = null, welded = null;
    const paintOff = () => { if (!asmMode) ctx.view.setFaceColors(null); };
    // one painter for the faces that need support and the walls' thin ones: a tick, the angle or the wall limit paints both again
    const paint = SU.painter({ ctx, settings, asmMode, paintFaces, paintOff, keptTris, faces: () => rep.overhangFaces || [] });
    const showAt = (g) => {   // printer mm (Z up) → the view's coordinates, then centre the camera there
      const V = ctx.view, c = V.controls, cam = V.camera;
      const [px, py, pz] = toView(g.at), p = { x: px, y: py, z: pz };
      const ext = Math.max(g.hi[0] - g.lo[0], g.hi[1] - g.lo[1], g.hi[2] - g.lo[2], 1) * 1.5;
      const off = cam.position.clone().sub(c.target);
      c.target.set(p.x, p.y, p.z); cam.position.set(p.x, p.y, p.z).add(off);
      cam.zoom = Math.max(0.01, Math.min((V.viewHalf || ext) / ext, 1000)); cam.updateProjectionMatrix(); c.update(); V.render();
    };
    const runWalls = async () => {
      const my = ++wallsSeq, min = wallNow;
      if (!closedOk) { wallsOut.replaceChildren(el('p', { className: 'pc-muted', dataset: { wallsState: 'open' } }, t('app.print3d.walls.open'))); return; }
      if (!WM) {
        WM = await import('./print-walls.js');
        welded = PR.weld({ positions: pos, indices: src.indices, colors: null });
      }
      if (my !== wallsSeq) return;
      const r = WM.wallThickness(welded, { min });
      const mapped = !asmMode && src.triFeature && welded.indices.length === src.indices.length;   // weld kept every triangle: same order
      const near = [];
      for (let i = 0; i < r.values.length; i++) if (r.values[i] >= min && r.values[i] < min * 1.5) near.push(i);
      if (mapped) {
        const kind = new Uint8Array(r.values.length);
        for (const i of r.thin) kind[i] = 1;
        for (const i of near) kind[i] = 2;
        paint.walls(kind);
      } else paint.walls(null);
      const nameOf = (g) => {
        if (!mapped) return null;
        const cnt = new Map();
        for (const i of g.tris) { const k = src.triFeature[i]; if (k >= 0) cnt.set(k, (cnt.get(k) || 0) + 1); }
        let best = -1, bn = 0; for (const [k, n] of cnt) if (n > bn) { best = k; bn = n; }
        const id = best >= 0 ? src.featIds[best] : null, f = id && ctx.part?.features?.find((q) => q.id === id);
        return f ? f.name || f.type : null;
      };
      const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString(locale() === 'en-XA' ? 'en' : locale());
      const n2 = (v) => (Math.round(v * 100) / 100).toLocaleString(locale() === 'en-XA' ? 'en' : locale());
      const said = r.regions.length ? t('app.print3d.walls.thin', { n: r.regions.length, w: n2(r.thinnest), area: n1(r.thinArea / 100) })
        : Number.isFinite(r.thinnest) ? t('app.print3d.walls.fine', { min: n2(min), w: n2(r.thinnest) }) : t('app.print3d.walls.none');
      const list = r.regions.slice(0, 8).map((g) => {
        const nm = nameOf(g), b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { wallsShow: '' } }, t('app.print3d.walls.show'));
        b.addEventListener('click', () => showAt(g));
        return el('li', {}, t('app.print3d.walls.region', { w: n2(g.thinnest), area: n1(g.area) }), nm ? ' · ' + t('app.print3d.walls.feature', { name: nm }) : '', ' ', b);
      });
      wallsOut.replaceChildren(...[
        el('p', { dataset: { wallsResult: String(r.regions.length), wallsThinnest: Number.isFinite(r.thinnest) ? String(r.thinnest) : '' } }, said),
        list.length ? el('ul', { dataset: { wallsList: '' } }, ...list) : null,
        r.regions.length > 8 ? el('p', { className: 'pc-muted' }, t('app.print3d.walls.more', { n: r.regions.length - 8 })) : null,
        near.length ? el('p', { className: 'pc-muted' }, t('app.print3d.walls.near', { max: n2(min * 1.5) })) : null,
        r.decimated ? el('p', { className: 'pc-muted' }, t('app.print3d.walls.decimated', { n: r.rays, all: r.values.length })) : null,
        el('p', { className: 'pc-muted' }, t('app.print3d.walls.how'))].filter(Boolean));   // a null child would be written as the word
    };
    // 0.14 MW.177: the part's nozzle width (the same one the Parameters tab's nozzle stops use), and "2 × nozzle" to fill the limit
    let nozzleRow = null;
    if (!asmMode) {
      const nz = el('input', { type: 'number', className: 'field-cc', min: String(NOZZLE.min), max: String(NOZZLE.max), step: '0.1', value: String(nozzleOf(ctx.part)), dataset: { wallsNozzle: '' } });
      const two = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { wallsTwo: '' } });
      const saidNz = el('p', { className: 'pc-muted', role: 'status', hidden: true, dataset: { wallsNozzleSaid: '' } });
      const words = () => { two.textContent = t('slider.walls.two', { mm: Number((2 * nozzleOf(ctx.part)).toFixed(3)) }); };
      two.addEventListener('click', () => { limit.value = String(Number((2 * nozzleOf(ctx.part)).toFixed(3))); limit.dispatchEvent(new Event('change')); });
      nz.addEventListener('change', () => {
        const r = ctx.setNozzle(Number(nz.value));
        nz.value = String(nozzleOf(ctx.part)); words();
        saidNz.textContent = r.ok === false ? r.error : r.moved.length ? r.said + ' ' + t('slider.walls.again') : '';
        saidNz.hidden = !saidNz.textContent;
      });
      words();
      nozzleRow = el('div', {}, el('label', {}, t('slider.nozzle') + ' ', nz), ' ', two, saidNz);
    }
    try { if (rep.triangles) { wallsBox.append(el('h3', { className: 'pc-h' }, t('app.print3d.walls.h')), ...(nozzleRow ? [nozzleRow] : []), el('label', {}, t('app.print3d.walls.min') + ' ', limit), wallsOut); body.append(wallsBox); await runWalls(); } } catch (e) { wallsOut.replaceChildren(el('p', { className: 'pc-muted' }, String(e && e.message || e))); }
    // 0.16: gaps too narrow to print, under the wall check (print-narrow-ui.js); its number goes into the status line
    let gaps = null;
    if (rep.triangles) try {
      const NU = await import('./print-narrow-ui.js');
      gaps = NU.narrowSection({ el, t, settings, part: asmMode ? null : ctx.part, closed: closedOk, showAt, loc: () => (locale() === 'en-XA' ? 'en' : locale()),
        mesh: () => (welded ||= PR.weld({ positions: pos, indices: src.indices, colors: null })),
        paint: (tris) => paint.gaps(!asmMode && src.triFeature && welded?.indices.length === src.indices.length ? tris : null),
        counted: () => said() });
      body.append(gaps.box);
      gaps.run();
    } catch (e) { body.append(el('p', { className: 'pc-muted', dataset: { gapsState: 'error' } }, String(e && e.message || e))); }
    // 0.14 MW.239: the same check layer by layer, under the wall check (print-layers-ui.js)
    if (rep.triangles) try {
      const LU = await import('./print-layers-ui.js');
      const layers = LU.layersSection({ el, mesh: welded || PR.weld({ positions: pos, indices: src.indices, colors: null }), paintMesh: { positions: pos, indices: src.indices }, bodies: rep.shells, closed: closedOk, view: paintView, paintable: !asmMode, toView, dirView,
        keep: asmMode ? null : { read: () => ctx.part.printFindings || null, write: (rec) => {
          if (JSON.stringify(ctx.part.printFindings || null) === JSON.stringify(rec)) return;
          hist.push(ctx.part, t('mw239.undo')); if (rec) ctx.part.printFindings = rec; else delete ctx.part.printFindings; ctx.dirty = true;
        } } });
      body.append(layers.box);
      layers.run();
    } catch (e) { body.append(el('p', { className: 'pc-muted', dataset: { layersState: 'error' } }, String(e && e.message || e))); }
    // MW.1641: Warp estimate, under the layer check (print-warp-ui.js)
    let warp = null;
    if (rep.triangles) try {
      const [{ warpSection }, { warpWords }] = await Promise.all([import('./print-warp-ui.js'), import('./print-warp-words.js')]);
      warp = warpSection({ el, ask, key: asmMode ? 'assembly' : ctx.part.name || 'part', closed: closedOk, laid: laid ? laid.join(',') : null,
        mesh: () => ({ positions: pos, indices: src.indices }),
        material: () => (asmMode ? null : keptNow()?.material || null),
        keepOwn: (figures) => {   // a person's own figures stay with their print material: in the list and in the part's copy
          const name = keptNow()?.material?.name;
          if (asmMode || !name) return;
          const lists = PLM.loadLists(), at = lists.materials.find((m) => m.name === name);
          if (at) PLM.saveLists({ ...lists, materials: PLM.changeEntry(lists.materials, { ...at, warp: figures }, 'materials') || lists.materials });
          hist.push(ctx.part, warpWords('mw1641.undo'));
          ctx.part.printChoice.material = { ...ctx.part.printChoice.material, warp: figures }; ctx.dirty = true;
        },
        loc: () => (locale() === 'en-XA' ? 'en' : locale()) });
      body.append(warp.box);
    } catch (e) { body.append(el('p', { className: 'pc-muted', dataset: { warpState: 'error' } }, String(e && e.message || e))); }
    // the support angle, the two ticks and the bed-edge chamfer, under the warnings they are about
    const said = () => status([t(rep.ok ? 'app.print3d.ready' : 'app.print3d.notready'), gaps?.count() ? t('app.print3d.gap.status', { n: gaps.count() }) : '', paint.on() ? paint.words(t) : ''].filter(Boolean).join(' '));
    // 0.16: Lay it down (print-orient-ui.js): the ways to lie on the bed, a preview, Use this
    let lay = null, again = false;
    if (rep.triangles && !asmMode) try {
      const OU = await import('./print-orient-ui.js');
      // MW.1437: a part with several bodies can lay each on its own
      let bodies = null;
      if (refOut?.mesh && ctx.regen.faceBody) {
        const [B, { compactMesh }] = await Promise.all([import('./bodies.js'), import('./export.js')]);
        const list = (refOut.kept || []).map((b) => ({ id: b.id, name: B.bodyLabel(ctx.part, b.id), mesh: B.bodyMesh(ctx.regen, b.id) }))
          .filter((b) => b.mesh).map((b) => ({ ...b, mesh: compactMesh(b.mesh) }));
        if (list.length > 1) bodies = { list, partDown: laid, read: () => ctx.part.print?.bodies || null, write: (map) => {
          hist.push(ctx.part, t('mw1437.undo'));
          SU.keepPrint(ctx.part, 'bodies', map);
          ctx.dirty = true; updateTools();
        } };
      }
      lay = OU.laySection({ bodies, el, t, view: ctx.view, mesh: { positions: src.positions, indices: src.indices }, angle: SU.angleOf(ctx.part), current: laid, bed: bedNow(),
        loc: () => (locale() === 'en-XA' ? 'en' : locale()),
        aside: (on) => body.closest('dialog')?.classList.toggle('pc-dialog-aside', on || paint.on()),
        use: (down) => {
          hist.push(ctx.part, t('app.print3d.lay.undo'));
          SU.keepPrint(ctx.part, 'down', down);
          ctx.dirty = true; updateTools();
          again = true;
          body.closest('dialog')?.querySelector('button[data-key="cancel"]')?.click();
        } });
      body.append(lay.box);
    } catch (e) { body.append(el('p', { className: 'pc-muted', dataset: { layState: 'error' } }, String(e && e.message || e))); }
    if (rep.triangles) warnBox.after(SU.controls({ el, t, ctx, settings, asmMode, hist, commit, status, built, paint,
      skip: refOut?.skip || null,
      angle: (a) => { rep = PR.supportOf(rep, a); drawWarnings(); paint.all(); said(); lay?.angle(a); },
      blockOnly: () => drawWarnings(), colors: () => { paint.all(); said(); },
      close: () => body.closest('dialog')?.querySelector('button[data-key="cancel"]')?.click() }));
    paint.all();
    said();
    window.ccLessons?.emit('print.check');   // MW.223: the "Get ready to print" lesson
    if (!rep.triangles) { await ask({ title: t('app.print3d.title'), body, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    const key = await ask({ title: t('app.print3d.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ...(fitCtx ? [['fit', t('pfit.button'), 'pc-btn btn-line btn-xs-cc']] : []), ['gap', t('pgap.button'), 'pc-btn btn-line btn-xs-cc'], ...(asmMode ? [] : [['step', stepWord('mw1603.btn'), 'pc-btn btn-line btn-xs-cc', stepWord(laid || ctx.part.print?.bodies ? 'mw1603.hint.turned' : 'mw1603.hint.drawn')]]), ['stl', t('app.print3d.stl'), 'pc-btn btn-line btn-xs-cc'], ['3mf', t('app.print3d.3mf'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    wallsSeq++; paintOff(); lay?.end();   // the colours and the preview go with the window
    warp?.end();   // MW.1641: a calculation still running stops with the window
    if (again) return checkPrint();   // Use this: the check runs again, the part laid the new way
    if (objFit?.next?.() === 'measured') { await built(); if (await ctx.measuredObject(picked)) { await built(); return checkPrint(); } return; }
    if (objFit?.next?.() === 'show' && objFit.last()) {
      const OF = await import('./print-object-fit-ui.js'), found = objFit.last();
      const then = await OF.openObjectFitWindow({ el, ask, view: ctx.view, loc: () => (locale() === 'en-XA' ? 'en' : locale()) }, found, { testPiece: !!fitCtx });
      if (then !== 'testpiece') return;
      const place = found.result.overlap.places[0] || found.result.tight[0];
      await built();
      return FU.openFitDialog({ ...fitCtx, pickedFace: () => ({ point: [...place.on], normal: [...place.normal], half: 6 }), onlyPicked: true });
    }
    window.ccLessons?.emit('print.read');
    if (key === 'gap') return GU.openGapLadder(gapCtx);
    if (!asmMode) await built();   // a Print clearance changed in the window rebuilds the part first
    if (key === 'fit' && fitCtx) return FU.openFitDialog(fitCtx);
    if (key === 'step') return exportStep('AP242', { choice: { includeReference: false }, lay: { down: laid } });   // MW.1603
    if (key === 'stl' || key === '3mf') return asmMode ? ctx.asmTools.exportCmd('export-' + key) : exportMesh(key, { includeReference: false, down: laid });   // MW.248: the files hold what was checked
  }

  /** IFC4 with every property: geometry, part properties, parameters, title block, quantities (ifc-export.js; 0.5 WL.32). */
  async function exportIfc(o = {}) {
    if (ctx.mode === 'sketch') exitSketch();
    if (!ctx.regen?.mesh) { status(t('app.export.no_solid')); return; }
    const schema = await pickIfcSchema(ask, o);   // 0.11 IFC43.2: IFC 4.3 or IFC4
    if (!schema) return;
    const choice = await refChoice(o.ifcSchema ? { includeReference: false } : null);
    if (!choice) return;
    const refs = exportBodies(ctx.part, ctx.regen, { ...choice, hidden: false });
    if (refs.none) { status(t('refbody.nothing'), true); return; }
    const name = ctx.fileBase(), r = partIfc(ctx.part, exportRegen(ctx.part, ctx.regen, { ...choice, hidden: false }), { evaluate: evaluateVars, fileName: name + '.ifc' });
    const f = await finishIfc(r.text, schema, name + '.ifc');
    if (f.text === null) { status(f.said); return; }
    download(f.text, name + '.ifc', 'application/x-step');
    status(t('app.export.ifc', { file: name + '.ifc', psets: r.counts.psets, n: r.counts.properties }) + (f.said ? ' ' + f.said : '') + (referenceNote(refs) ? ' ' + referenceNote(refs) : ''));
  }

  /** USD package (.usdz) of the part (usd-partcraft.js on cc-usd, ./usd/; 0.7 XF.8). */
  async function exportUsd() {
    if (ctx.mode === 'sketch') exitSketch();
    if (!ctx.regen?.mesh) { status(t('app.export.no_solid')); return; }
    const choice = await refChoice();
    if (!choice) return;
    const refs = exportBodies(ctx.part, ctx.regen, { ...choice, hidden: false });
    if (refs.none) { status(t('refbody.nothing'), true); return; }
    const up = await askUsdUp({ ask, el });   // MW.1695: the axis the file gets, changeable for this save
    if (!up) return;
    const name = ctx.fileBase();
    const { partUsd } = await import('./usd-partcraft.js');
    const r = partUsd(ctx.part, exportRegen(ctx.part, ctx.regen, { ...choice, hidden: false }), { format: 'usdz', name: name + '.usdz', up });
    download(new Blob([r.data], { type: 'model/vnd.usdz+zip' }), name + '.usdz', 'model/vnd.usdz+zip');
    status(t('usd.done', { name: name + '.usdz', n: 1 }) + ' ' + t('mw1142.up.said', { axis: up.toUpperCase() }) + (referenceNote(refs) ? ' ' + referenceNote(refs) : ''));
  }

  /** The drawing with the project's title block laid over its own (SC.7; `tb` = { use, project, client, drawnBy, revision, date, labels }): with `use` the project's values take the
   *  place of what was typed in the title block; without it they only fill the cells left empty. The part itself is not changed. */
  const drawingWith = (d, tb) => { if (!tb) return d; const tt = d.title || {}, pick = (own, theirs) => (tb.use ? theirs || own : own || theirs) || '';
    return { ...d, title: { ...tt, rev: pick(tt.rev, tb.revision), drawnBy: pick(tt.drawnBy, tb.drawnBy), date: pick(tt.date, tb.date),
      projectLine: [tb.project && `${tb.labels?.project || ''}: ${tb.project}`, tb.client && `${tb.labels?.client || ''}: ${tb.client}`].filter(Boolean).join('   ') } }; };
  async function exportDrawing(tb = null, revName = '', format = 'pdf', pick = null) {   // pick { ids, dpi }: MW.654, the ticked sheets;   // revName: an Issue revision's letter goes into the file's name (ORS4.14); format 'svg' | 'dxf' | 'dwg': MW.167
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    await built();
    await loadWords(drawingOf().language);   // MW.385: the drawing's language, before the sheet is composed
    if (!ctx.regen?.mesh) { status(t('app.drawing.no_solid')); return; }
    status(t('app.drawing.making'), true);
    const data = await dataForFile();
    if (!data) return;
    let sheets = composedSheets(data, tb, format, pick);
    const whole = sheets;
    if (pick) sheets = sheets.filter((q) => pick.ids.includes(q.sheetId));
    if (!sheets.length) return;
    const sheet = sheets[0];   // 0.14 MW.304: the stamp, and the small line when asked for   // ORS4.12: one PDF page for each sheet; MW.178: Print in black
    const stem = fileStem(revName);
    if (format !== 'pdf') { await saveSheets(format, sheets, stem, pick ? { whole, dpi: pick.dpi } : null); return; }
    const pdf = await drawingPdf(sheets);
    download(pdf.bytes, stem + '.pdf', 'application/pdf');
    if (ctx.asm) {
      const balloons = sheets.flatMap((q) => q.items.filter((x) => x.kind === 'balloon')), lostB = balloons.filter((x) => x.lost).length;
      status(t('draw.asm.exported', { pages: sheets.length, balloons: balloons.length, n: composeOpts(drawingOf()).asm.rows.length }) + (lostB ? ' ' + t('draw.balloon.lost_n', { n: lostB }) : ''), true);
      return;
    }
    const lostN = sheets.flatMap((q) => [...(q.dims || []), ...(q.marks || []), ...(q.ordinates || []), ...q.notes]).filter((q) => q.lost).length;   // ORS4.15
    const lostSaid = lostN ? ' ' + t('draw.follow.exported_lost', { n: lostN }) : '';
    if (sheets.length > 1 || drawingOf().views?.length || drawingOf().dims?.length || drawingOf().ordinates?.length) {
      const shown = sheets.flatMap((q) => Object.keys(q.views)), left = sheets.flatMap((q) => q.omitted);
      status(t('draw.status.exported', { pages: sheets.length, views: shown.length }) + (left.length ? ' ' + t('app.drawing.no_room', { list: left.map((k) => viewWord(k)).join(', ') }) : '') + lostSaid);
      return;
    }
    const own = (k, auto) => DM.viewNameOf(drawingOf(), k) || auto;   // MW.829
    const extras = Object.keys(sheet.views).filter((k) => ['section', 'detail', 'iso'].includes(k)).map((k) => own(k, { section: () => t('app.drawing.v_section'), detail: () => t('app.drawing.v_detail'), iso: () => t('app.drawing.v_iso') }[k]()));
    const nn = sheet.notes.filter((q) => q.box).length;
    status(t('app.drawing.exported', { scale: scaleLabel(sheet.scale), views: [own('front', t('app.drawing.v_front')), own('top', t('app.drawing.v_top')), own('right', t('app.drawing.v_right')), ...extras].join(', '), notes: nn ? t('app.drawing.gdt_notes', { n: nn }) : '', exact: sheet.exact ? t('app.drawing.exact_views') : '' }));
  }

  /** The views the files and the printout are made from: the sheet's own when it is open and at rest. null: it said why. */
  async function dataForFile() {
    if (ctx.mode === 'drawing' && ctx.drawingState?.sheet && !ctx.drawingState.drag && !ctx.drawingState.viewDrag) return ctx.drawingState.data;
    try { return await drawingViewsNow(drawingOf()); } catch (err) { status(t('app.drawing.failed', { error: err.message })); return null; }
  }
  /** Every sheet composed and stamped, in black when Print in black is on. */
  function composedSheets(data, tb = null, format = 'pdf', pick = null) {
    const made = DV.sheetsForPdf(data, composeOpts(drawingWith(drawingOf(), tb)));
    // MW.654: the stamp and the sheet numbers are made from every sheet, then the ticked ones are taken. A PDF of some of them carries the stamp of its first page
    const some = !!pick && pick.ids.length < made.length;
    ctx.asm?.mark(made);   // MW.1433
    return stamp().apply(ctx.drawingState?.black ? made.map(blackSheet) : made, data, some && format === 'pdf' ? 'svg' : format);
  }
  const fileStem = (revName = '') => {
    const base = ctx.asm ? (ctx.part.name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) : ctx.fileBase();
    const tail = revName ? ' rev ' + String(revName).replace(/[^A-Za-z0-9_.-]+/g, '_') : '';
    return base + (ctx.asm ? ' - assembly drawing' : ' - drawing') + tail;   // i18n-ignore: a file name
  };
  /** The PDF of every sheet, as Save as PDF writes it, without saving it and without leaving a sketch. → { bytes, name, sheets } | null */
  async function drawingPdfNow() {
    await built();
    await loadWords(drawingOf().language);
    if (!ctx.regen?.mesh) { status(t('app.drawing.no_solid')); return null; }
    status(t('app.drawing.making'), true);
    const data = await dataForFile();
    if (!data) return null;
    const sheets = composedSheets(data);
    if (!sheets.length) return null;
    const pdf = await drawingPdf(sheets);
    return { bytes: pdf.bytes, name: fileStem() + '.pdf', sheets };
  }
  /** MW.1175: every sheet as the DWG (or, MW.1511, the DXF) that Save as DWG writes, without saving it, asking anything or leaving a sketch. → [{ bytes, name, sheet }] */
  async function drawingSheetDwgs(format = 'dwg') {
    await built();
    await loadWords(drawingOf().language);
    if (!ctx.regen?.mesh) throw new Error(t('app.drawing.no_solid'));
    const data = await dataForFile();
    const sheets = data ? composedSheets(data, null, format) : [];
    const write = format === 'dxf' ? sheetDxfFiles : sheetDwgFiles;
    return write(sheets, { title: ctx.part.name || '', stem: fileStem(), drawing: drawingOf() });
  }
  const printDrawing = () => (printUi ||= mountDrawingPrint({ ctx, status, ask, download, pdfNow: drawingPdfNow, openAsmDrawing })).print();

  /**
   * 0.15 FX.1027: the files of the part's drawing as the assistant's drawing_export asks for them, without the sheet being open and without a download.
   * format 'pdf' (every sheet, one file) | 'svg' | 'dxf' | 'dwg' (one file for the sheet `sheetId`). → [{ name, bytes, mime }]
   */
  async function drawingFiles(format = 'pdf', sheetId = 's1', one = null) {   // one (MW.1131) { view, hiddenLines, tangent }: that view alone, at true size
    if (one?.view === 'current') return [await currentViewFile(format, one)];   // MW.1765
    await built();
    await loadWords(drawingOf().language);
    if (!ctx.regen?.mesh) throw new Error(t('app.drawing.no_solid'));
    const d0 = drawingOf();
    const data = ctx.mode === 'drawing' && ctx.drawingState?.sheet && !ctx.drawingState.drag && !ctx.drawingState.viewDrag ? ctx.drawingState.data : await drawingViewsNow(d0);
    if (one?.view) {   // MW.1131: one view alone; the two overrides are for this file only
      if (format === 'pdf') throw new Error(t('draw.alone.format'));
      const A = await import('./drawing-view-alone.js');
      const d1 = await A.withViewOverrides(d0, one.view, one);
      const all = DV.sheetsForPdf(data, composeOpts(d1));
      const q1 = all.find((x) => x.viewLines?.[one.view]);
      if (!q1) throw new Error(t('draw.alone.no_view'));
      const f = await A.viewFile(q1, one.view, format, { title: ctx.part.name || '' });
      return [{ name: ctx.fileBase() + ' - ' + viewWord(one.view) + '.' + f.ext, bytes: f.bytes, mime: f.mime, w: f.w, h: f.h }];   // i18n-ignore: a file name
    }
    const d = d0;
    const composed = DV.sheetsForPdf(data, composeOpts(d));
    ctx.asm?.mark(composed);   // MW.1433
    const sheets = stamp().apply(composed, data, format);
    const stem = ctx.fileBase() + ' - drawing';   // i18n-ignore: a file name
    if (format === 'pdf') { const pdf = await drawingPdf(sheets); return [{ name: stem + '.pdf', bytes: pdf.bytes, mime: 'application/pdf' }]; }
    const q = sheets.find((x) => x.sheetId === sheetId);
    if (!q) throw new Error('There is no sheet "' + sheetId + '".');
    const title = ctx.part.name || '';
    const suffix = sheets.length > 1 ? ' - sheet ' + (sheets.indexOf(q) + 1) : '';
    if (format === 'svg') { const M = await import('./drawing-svg.js'); return [{ name: stem + suffix + '.svg', bytes: new TextEncoder().encode(M.sheetSvg(q, { title })), mime: 'image/svg+xml' }]; }
    if (format === 'dxf') { const M = await import('./drawing-dxf.js'); return [{ name: stem + suffix + '.dxf', bytes: new TextEncoder().encode(M.sheetDxf(q, { title })), mime: 'image/vnd.dxf' }]; }
    const M = await import('./drawing-dwg.js');
    return [{ name: stem + suffix + '.dwg', bytes: M.sheetDwg(q, { title }), mime: 'application/acad' }];
  }
  /** 0.15 FX.1027: composes one sheet of drawing `d` for the assistant (what the alignment lines need to put things on them). → (d, sheetId) => composed sheet */
  async function drawingCompose(d) {
    await built();
    await loadWords(d.language);
    const data = await drawingViewsNow(d);
    return (dd, sid) => composeSheet(data, { ...composeOpts(dd), sheetId: sid });
  }

  /**
   * MW.167: the sheet as SVG, DXF or DWG, written from the same composed sheet as the PDF. With several sheets: the one
   * shown, or every sheet in a zip (the panel's "Sheets to save"). A DXF or DWG holds no pictures, and the status says so.
   */
  async function saveSheets(format, sheets, stem, picked = null) {   // picked { whole, dpi }: MW.654, every one of `sheets` is wanted
    const every = picked ? picked.whole : sheets;
    const several = every.length > 1, all = picked ? sheets.length > 1 : several && !!ctx.drawingState?.allSheets;
    const shown = picked ? 0 : Math.max(0, sheets.findIndex((q) => q.sheetId === ctx.drawingState?.sheetId));
    const list = all ? sheets : [sheets[shown]];
    const title = ctx.part.name || '';
    let write;
    const fileOf = (q) => stem + (several ? ' - sheet ' + (every.findIndex((x) => x.sheetId === q.sheetId) + 1) : '') + '.' + format;   // i18n-ignore: a file name
    try {
      if (format === 'png') write = null;
      else if (format === 'svg') { const M = await import('./drawing-svg.js'); write = (q) => M.sheetSvg(q, { title }); }
      else if (format === 'dxf') { const M = await import('./drawing-dxf.js'); write = (q) => M.sheetDxf(q, { title }); }
      else { const M = await import('./drawing-dwg.js'); write = (q) => M.sheetDwg(q, { title }); }
      const type = { svg: 'image/svg+xml', dxf: 'image/vnd.dxf', dwg: 'application/acad' }[format];
      const lost = list.flatMap((q) => [...(q.dims || []), ...(q.marks || []), ...(q.ordinates || []), ...q.notes, ...(q.items || [])]).filter((q) => q.lost).length;
      const pictures = format === 'svg' || format === 'png' ? 0 : list.reduce((n, q) => n + (q.images?.filter((i) => !i.shade).length || 0), 0);
      const shaded = format === 'svg' || format === 'png' ? 0 : list.reduce((n, q) => n + (q.images?.filter((i) => i.shade).length || 0), 0);   // MW.1051: their lines are in the file
      const more = (pictures ? ' ' + t('draw.save.no_pictures', { n: pictures }) : '') + (shaded ? ' ' + t('draw.shade.left_out', { n: shaded }) : '') + (lost ? ' ' + t('draw.follow.exported_lost', { n: lost }) : '');
      if (format === 'png') { await savePng(list, fileOf, stem, title, picked?.dpi || 150, more); return; }
      if (all) {
        const { zipStored } = await import('./print3d.js');
        const file = stem + '.zip';
        download(zipStored(list.map((q) => ({ name: fileOf(q), data: write(q) }))), file, 'application/zip');
        status(t('draw.save.all', { file, n: list.length, format: format.toUpperCase() }) + more, true);
        return;
      }
      const q = list[0], file = fileOf(q);
      download(write(q), file, type);
      const lines = q.strokes.reduce((n, k) => n + k.segs.length, 0), words = q.texts.filter((x) => String(x.text ?? '').trim()).length;
      status(t('draw.save.one', { file, size: paperName(q.paper), w: q.w, h: q.h, lines, words }) + (several && !picked ? ' ' + t('draw.save.of', { k: shown + 1, n: sheets.length }) : '') + more, true);
    } catch (err) { status(t('app.export.failed', { error: err.message })); }
  }

  /** MW.654: PNG pictures of the sheets, one file or a zip of them; one sheet at a time, so only one canvas is held. */
  async function savePng(list, fileOf, stem, title, dpi, lost = '') {
    const { sheetPng } = await import('./drawing-png.js');
    const made = [];
    for (const [i, q] of list.entries()) {
      status(t('draw.export.drawing_png', { n: i + 1, of: list.length }), true);
      made.push({ name: fileOf(q), ...(await sheetPng(q, { title, dpi })) });
    }
    const low = made.filter((q) => q.capped);
    const more = (low.length ? ' ' + t('draw.export.lowered', { n: low.length, dpi: Math.min(...low.map((q) => q.dpi)) }) : '') + lost;
    if (made.length === 1) {
      const q = made[0];
      download(q.bytes, q.name, 'image/png');
      status(t('draw.export.done_one', { file: q.name, w: q.w, h: q.h, dpi: q.dpi }) + more, true);
      return;
    }
    const { zipStored } = await import('./print3d.js');
    download(zipStored(made.map((q) => ({ name: q.name, data: q.bytes }))), stem + '.zip', 'application/zip');
    status(t('draw.save.all', { file: stem + '.zip', n: made.length, format: 'PNG' }) + more, true);
  }

  /** MW.654: ask which sheets and what, then export them. */
  async function exportSheets() {
    await built();
    await loadWords(drawingOf().language);
    if (!ctx.drawingState?.sheet || !ctx.regen?.mesh) { status(t('app.drawing.no_solid')); return; }
    const sheets = DV.sheetsForPdf(ctx.drawingState.data, composeOpts(drawingOf()));
    const pick = await askSheets({ ask, sheets });
    if (pick) await exportDrawing(null, '', pick.format, pick);
  }

  /** MW.1765: the 3D view as it is turned now, as flat lines at true size. Nothing is added to the part. → { name, bytes, mime, w, h } */
  async function currentViewFile(format, { hiddenLines = false, tangent = 'off' } = {}) {
    await built();
    if (!ctx.regen?.mesh) throw new Error(t('app.drawing.no_solid'));
    const A = await import('./drawing-view-alone.js');
    if (!A.VIEW_FORMATS.includes(format)) throw new Error(t('draw.alone.format'));
    const d = A.currentViewDrawing(frameFromCamera(ctx.view.camState()), { tangent, hidden: hiddenLines === true });
    const sheet = composeSheet(await drawingViewsNow(d), composeOpts(d));
    const f = await A.viewFile(sheet, A.CURRENT_VIEW, format, { title: ctx.part.name || '' });
    return { name: ctx.fileBase() + ' - ' + t('mw1765.current.file') + '.' + f.ext, bytes: f.bytes, mime: f.mime, w: f.w, h: f.h };
  }
  /** MW.1765: Export › Current view as flat lines. */
  async function exportViewLines() {
    const pick = (opts, name) => { const s = el('select', { className: 'pc-select', dataset: { viewLines: name } }, ...opts.map(([v, l]) => el('option', { value: v }, l))); return s; };
    const row = (label, input) => el('label', { className: 'pc-field' }, el('span', {}, label), input);
    const format = pick([['dxf', 'DXF'], ['svg', 'SVG'], ['dwg', 'DWG']], 'format');   // i18n-ignore: format names
    const tangent = pick([['off', t('mw1765.current.tan_off')], ['thin', t('mw1765.current.tan_thin')], ['on', t('mw1765.current.tan_full')]], 'tangent');
    const hidden = el('input', { type: 'checkbox', dataset: { viewLines: 'hidden' } });
    const body = el('div', { className: 'pc-form', dataset: { viewLinesForm: '1' } },
      el('p', { className: 'pc-note' }, t('mw1765.current.note')),
      row(t('outline.format'), format), row(t('mw1765.current.tangent'), tangent),
      el('label', { className: 'pc-check' }, hidden, t('mw1765.current.hidden')));
    const key = await ask({ title: t('mw1765.current.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('outline.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'save') return;
    try {
      const f = await currentViewFile(format.value, { tangent: tangent.value, hiddenLines: hidden.checked });
      download(f.bytes, f.name, f.mime);
      status(t('draw.alone.saved', { file: f.name, w: Math.round(f.w * 1000) / 1000, h: Math.round(f.h * 1000) / 1000 }), true);
    } catch (err) { status(t('app.export.failed', { error: err.message })); }
  }

  /** MW.1131: Save this view, in the panel of the selected view. */
  const viewAloneBlock = () => el('div', { className: 'pc-block', dataset: { viewAloneBlock: '1' } },
    el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.alone.save')),
    el('div', { className: 'pc-actions' }, ...['svg', 'dxf', 'dwg'].map((f) => btn(f.toUpperCase(), () => saveViewAlone(f), 'pc-btn btn-line btn-xs-cc', { dataset: { viewAlone: f } }))));
  /** MW.1131: the selected view alone, at true size, as SVG, DXF or DWG. */
  async function saveViewAlone(format) {
    const view = ctx.drawingState?.view;
    if (!view) { status(t('draw.alone.pick')); return; }
    try {
      const [f] = await drawingFiles(format, 's1', { view });
      download(f.bytes, f.name, f.mime);
      status(t('draw.alone.saved', { file: f.name, w: Math.round(f.w * 1000) / 1000, h: Math.round(f.h * 1000) / 1000 }), true);
    } catch (err) { status(t('app.export.failed', { error: err.message })); }
  }

  /** MW.167: the other formats beside Export PDF; with several sheets, which of them to save. */
  function otherFormats() {
    const several = DM.sheetsOf(drawingOf()).length > 1;
    const which = several ? selectInput([['', t('draw.save.shown')], ['all', t('draw.save.all_zip')]], ctx.drawingState?.allSheets ? 'all' : '', (v) => { ctx.drawingState.allSheets = v === 'all'; }) : null;
    if (which) which.dataset.sheetsToSave = '1';
    return el('div', { className: 'pc-block', dataset: { sheetFormats: '1' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.save.head')),
      which ? el('div', { className: 'pc-props' }, ...field(t('draw.save.which'), which)) : '',
      el('div', { className: 'pc-actions' }, ...['svg', 'dxf', 'dwg'].map((f) => btn(f.toUpperCase(), () => exportDrawing(null, '', f), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetFormat: f } }))),
      el('div', { className: 'pc-actions' }, btn(t('draw.export.open'), () => exportSheets(), 'pc-btn btn-line btn-xs-cc', { dataset: { exportSheetsOpen: '1' } })));
  }

  /**
   * SolidWorks exchange (swmacro.js, brep-xcaf.js): the named, coloured STEP, or the macro that builds the part natively
   * (+ that STEP on a second click). Built in the exact kernel's worker; without it the macro covers what needs no
   * face/edge picks and says what it left out. Not yet tested in SolidWorks — every message says so.
   */
  async function exportForSw(macro) {
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    await built();
    const name = ctx.fileBase();
    const SWM = await import('./swmacro.js');
    let res = null;
    if (ctx.useExact) {
      status(macro ? t('app.sw.writing_macro') : t('app.export.writing_step'), true);
      try { res = await exact.call('swExport', { part: ctx.part, name: ctx.part.name || name }); } catch (err) { status(t('app.export.failed', { error: err.message })); return; }
    } else if (!macro) { status(exactWhy(t('kernel.what.sw_step'), exact.state === 'loading' ? t('app.sw.step_needs_exact_loading') : t('app.sw.step_needs_exact_off'))); return; }
    const getStep = () => { if (!res?.step) return null; const r = inUnit(res.step.text, stepUnitOf(ctx.part)); download(r.text, name + '.step', 'model/step'); return r; };   // MW.1740: in the part's unit
    if (!macro) {
      const got = getStep();
      if (!got) { status(t('app.sw.step_failed', { reason: res?.stepError || t('app.sw.no_solid') })); return; }
      status(t(got.unit && got.unit !== 'mm' ? 'app.sw.step_done_unit' : 'app.sw.step_done', { file: name + '.step', name: ctx.part.name, unit: got.unit }) + (got.why ? ' ' + t('app.export.step_mm_kept', { why: got.why }) : ''));
      return;
    }
    const swb = res ? res.swb : SWM.partToSwb(ctx.part, { name: ctx.part.name || name });
    download(SWM.toCp1252(swb.text), name + '.swb', 'application/octet-stream');
    const left = swb.notes.length;
    status(t('app.sw.macro_done', { file: name + '.swb', carried: swb.stats.carried, features: swb.stats.features, noexact: res ? '' : t('app.sw.without_exact'), notes: left ? t('app.sw.notes', { n: left }) : '' }));
    const text = [t('app.sw.macro_text', { carried: swb.stats.carried, features: swb.stats.features, vars: t('app.sw.vars', { n: swb.stats.vars }), equations: t('app.sw.equations', { n: swb.stats.equations }) }), ...swb.notes].join(' ');
    const buttons = [['close', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']];
    if (res?.step) buttons.push(['step', t('app.sw.download_step'), 'pc-btn btn-plot btn-xs-cc is-primary']);
    const pickd = await ask({ title: t('app.sw.macro_title'), text: text + ' ' + (res?.step ? t('app.sw.step_beside') : res?.stepError ? t('app.sw.no_step', { error: res.stepError }) : t('app.sw.step_needs_exact')), buttons });
    if (pickd === 'step') getStep();
  }

  /** MW.1378: what was named, and the list of names beside the file when its tick is on → the words added to the export's line. */
  function saveFaceList({ names, regen, held }, part, file, map) {
    const n = names.faces.filter((g) => g.ids.some((i) => held.has(i))).length;
    let line = ' ' + t('mw1378.done', { n });
    if (names.numbered) line += ' ' + t('mw1378.numbered', { n: names.numbered });
    if (facePref.get().list) {
      const csv = file.replace(/\.step$/i, '') + '-faces.csv';
      download(nameList(part, regen, names, { used: held, map }), csv, 'text/csv', false);
      line += ' ' + t('mw1378.list_saved', { file: csv });
    }
    return line;
  }

  /** MW.1549: One product (as before) or A product for each body; `given` = choices made by a caller. → true / false, null = cancelled. */
  async function askProducts(schema, given) {
    if (given) return given.bodiesAsProducts === true;
    const how = await ask({ title: t('mw1549.ask.title', { schema }), text: t('mw1549.ask.text'), buttons: [['one', t('mw1549.ask.one'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['each', t('mw1549.ask.each'), 'pc-btn btn-line btn-xs-cc'], ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
    return how === 'one' ? false : how === 'each' ? true : null;
  }
  /** MW.1549: how many bodies the file will hold. */
  const exportBodiesCount = (part, regen, choice) => (exportRegen(part, regen, choice).bodies || []).length;

  async function exportStep(schema, { sink = null, choice: given = null, lay = null } = {}) {   // lay (MW.1603): { down }, from the print check: the file is turned as its STL is   // sink: 0.14 CVT.1, the STEP text goes to the IGES export instead of a download
    let painted = false, noColors = '';   // MW.1517: the writer put the colors in itself; said when AP203 leaves colors out
    let data = false, dataLine = '', ids = null;   // MW.1365: tolerances and dimensions as data; ids = { faceIds, edgeIds, regen } when the app's writer made the file
    let PO = null, POU = null;
    const wantNames = !sink && facePref.get().names;   // MW.1378: Name the faces (a STEP file a person gets; not the text a converter reads)
    let faceNamed = null;   // { names, regen, held } once the faces of this file have their names
    let turn = null;   // MW.1603: print-step.js: the move into the file, and the rebuild's mesh where the file has it
    let unitWrote = 'mm', kept = '';   // MW.1740: the unit the saved file is in, and what kept it in millimeters
    const save = (text, file) => { const r = inUnit(text, stepUnitOf(ctx.part)); unitWrote = r.unit || 'mm'; kept = r.unit === 'mm' ? r.why || '' : ''; return download(r.text, file, 'model/step'); };   // the last thing done to it
    const put = (text, file) => {
      let named = src ? nameStepSolids(text, src.part, turn?.placed || src.regen) : text;   // MW.922: a renamed body's name on its solid
      if (wantNames && !faceNamed) {   // the Exact Solids and OpenCascade writers: each face of the written file is found by where it lies
        const names = faceNames(src.part, src.regen);
        named = nameByPlace(named, turn?.placed || src.regen, names.labels).text;
        faceNamed = { names, regen: src.regen, held: facesIn(exportRegen(src.part, src.regen, choice).mesh) };
      }
      if (!sink && src && !painted) {   // 0.17 ORS4.33 face and step colors, MW.1517 the colors read from the file
        const built = turn?.placed || exportRegen(src.part, src.regen, choice), plan = colorPlan(src.part, built);
        if (plan && schema === 'AP203') noColors = t('mw1484.ask.no_colors') + ' ';   // first: the end of a long line is cut off
        else if (plan?.fromFile) named = plan.place(named);
        else if (plan) { const per = triangleColors(src.part.faceColors, built.faces, built.mesh, src.part.featureColors), labels = []; per?.forEach((c, t) => { if (c) labels[built.mesh.triFace[t]] = c; }); named = colorByPlace(named, built, Array.from(labels, (c) => c || null)).text; }
      }
      if (data) {
        try {
          const got = PO.writePmi(named, { part: src.part, regen: ids?.regen || src.regen, faceIds: ids?.faceIds, edgeIds: ids?.edgeIds, at: turn?.placed || null });
          if (got.text) named = got.text;
          dataLine = POU.dataSaid(src.part, got);
        } catch (err) { dataLine = ' ' + t('mw1365.why.failed') + ' ' + (err && err.message ? err.message : ''); }
      }
      if (sink) return sink(named);
      if (src) {   // MW.1549: part number, revision, see-through bodies, a product for each body
        const built = turn?.placed || exportRegen(src.part, src.regen, choice), done = finishStep(named, { part: src.part, regen: built, bodiesAsProducts: asProducts, material: ctx.part.material || null });
        named = schema === 'AP203' ? asAp203(done.text) : done.text;
        if (done.bodies) bodiesLine += ' ' + t('mw1549.done.products', { n: done.bodies });
        if (done.clear && schema === 'AP203') bodiesLine += ' ' + t('mw1549.done.clear_grey');
      }
      save(named, file);
      if (faceNamed && turn) dataLine += saveFaceList({ ...faceNamed, names: { ...faceNamed.names, faces: faceNamed.names.faces.map((g) => ({ ...g, at: turn.map(g.ids[0])(g.at) })) } }, src.part, file, (p) => p);
      else if (faceNamed) dataLine += saveFaceList(faceNamed, src.part, file, (p) => [p[0], -p[2], p[1]]);
      return undefined;
    };
    let asProducts = false, bodiesLine = '';   // MW.1549
    const said = (msg, ...a) => { if (!sink) status(noColors + unitWords(msg, unitWrote) + (kept ? ' ' + t('app.export.step_mm_kept', { why: kept }) : '') + bodiesLine + dataLine, ...(dataLine || noColors || bodiesLine ? [true] : a)); };
    if (ctx.mode === 'sketch') exitSketch();
    await built();
    if (!sink && !lay) {   // 0.16 MW.1189: Solid as: Faces (as today) / Shapes and combines, for a part with Shape or Combine steps
      const U = await import('./step-tree-ui.js'), how = await U.askSolidAs({ ask, el }, ctx.part);
      if (how === null) return;
      if (how === 'shapes') {
        const out = (await import('./step-tree.js')).stepTree(ctx.part, ctx.part.name || ctx.fileBase(), { schema });
        if (!out.text) { status(t('step.out.shapes_off', { why: t(out.why, out.vars || {}) }), true); return; }
        const name = ctx.fileBase();
        save(setProductIds(out.text, partIds(ctx.part)), name + '.step');
        status(unitWords(t('step.out.shapes_done', { file: name + '.step', shapes: out.counts.shapes, combines: out.counts.combines }), unitWrote) + (kept ? ' ' + t('app.export.step_mm_kept', { why: kept }) : '') + (ctx.part.annotations?.length ? ' ' + t('mw1365.ask.tree') : ''), true);
        return;
      }
    }
    if (!ctx.regen?.mesh) { status(t('app.export.no_solid')); return; }
    let src = null;
    let choice = await refChoice(given);   // MW.248
    if (!choice) return;
    if (!given && !sink) { const only = ctx.exportOnly?.(); if (only === false) return; if (only) choice = { ...choice, only }; }   // MW.1281: Picked only
    src = sink ? { part: ctx.part, regen: ctx.regen, cut: 0, note: '' } : await ctx.threadExport.source();   // cosmetic threads cut in the file only (STEP files; not the converters)
    if (!src) return;
    const refs = exportBodies(src.part, src.regen, choice);
    if (refs.none) { status(t('refbody.nothing'), true); return; }
    let refSaid = (choice.only ? ' ' + t('mw1281.export.done_picked', { n: choice.only.length }) : '') + (referenceNote(refs) ? ' ' + referenceNote(refs) : '') + src.note;
    if (lay) {   // MW.1603: turned as the print check's STL and 3MF are (each body its own way where it has one)
      const PS = await import('./print-step.js');
      const bed = PLM.effectiveBed(ctx.part.printChoice || null) || (Array.isArray(settings.bed) ? settings.bed : null);
      turn = PS.printStepMotions(src.part, exportRegen(src.part, src.regen, choice), { down: lay.down, bed: bed ? [bed[0], bed[1]] : undefined });
      if (turn) refSaid += ' ' + t(turn.motions ? 'mw1437.file.each' : 'app.print3d.lay.file');
    }
    if (!sink && exportBodiesCount(src.part, src.regen, choice) > 1) {   // MW.1549: One product (as before) / A product for each body
      asProducts = await askProducts(schema, given);
      if (asProducts === null) return;
    }
    if (!sink && src.part.annotations?.length && asProducts) bodiesLine += ' ' + t('mw1549.done.no_data');
    else if (!sink && src.part.annotations?.length) {   // MW.1365: Export STEP asks whether the tolerances and dimensions go with it
      [PO, POU] = await Promise.all([import('./part-pmi-out.js'), import('./pmi-out-ui.js')]);
      const want = given ? schema === 'AP242' : await POU.askData({ ask, el }, schema);
      if (want === null) return;
      data = want;
    }
    status(t('app.export.writing_step'), true);
    const material = sink ? null : ctx.part.material || null;   // MW.722: written into the file a person gets (not into the STEP a converter reads)
    const materialSaid = (m) => (m ? ' ' + t('app.export.step_material', { name: m.name }) : '');
    // 0.12 KRN.1 phase 3: with the Exact Solids add-on on and the part built on the exact kernel, the file is written from the kernel's
    // own solid through the contract's toStep (true surfaces, true edge curves). When that solid cannot be written (a fitted edge),
    // the line says so and the mesh kernel's writer below makes the file.
    let krnSaid = '';
    const X = !src.cut && !ctx.useExact && (schema === 'AP242' || schema === 'AP203') && ctx.regen.krn && !ctx.regen.krn.fallback ? krnAddon() : null;
    if (X) {
      try {
        const r = await krnStep(ctx.part, ctx.part.name || ctx.fileBase(), null, refs.skip, turn);
        if (r.ok) {
          const name = ctx.fileBase(), c = (re) => (r.text.match(re) || []).length;
          const withMat = addStepMaterial(r.text, material);
          put(schema === 'AP203' ? asAp203(withMat.text) : withMat.text, name + '.step');   // the add-on's file, under AP203's names
          const line = X.t(r.fitted ? 'step.fitted' : 'step.exact', { n: r.fittedEdges || 0, dev: Number(r.edgeDev || 0).toExponential(1), file: name + '.step', faces: c(/ADVANCED_FACE\(/g), cyl: c(/CYLINDRICAL_SURFACE\(/g), cone: c(/CONICAL_SURFACE\(/g), sphere: c(/SPHERICAL_SURFACE\(/g), torus: c(/TOROIDAL_SURFACE\(/g) });
          said((schema === 'AP203' ? line.replace('AP242', schema) : line) + materialSaid(withMat.material) + refSaid, true);   // the add-on's words name AP242 in every language
          return;
        }
        krnSaid = X.t('step.fallback', { why: X.why(r.why, r.vars) });
      } catch (err) { krnSaid = X.t('step.fallback', { why: X.why('error', { error: err && err.message ? err.message : String(err) }) }); }
    }
    if (!ctx.useExact || src.cut) {   // a threaded copy is the mesh kernel's build, whatever the open part is built on
      // 0.9.1 FIX-091-EXACT-STEP: the mesh kernel knows each face's exact surface, so step-exact.js writes a true B-rep from it
      try {
        const SE = await import('./step-exact.js');
        const name = ctx.fileBase();
        const built = exportRegen(src.part, src.regen, choice);
        const names = wantNames ? faceNames(src.part, built) : null;   // MW.1378
        const plan = sink ? null : colorPlan(src.part, built), paint = plan?.fromFile && schema !== 'AP203' ? plan : null;   // MW.1517: colors read from the file
        const out = SE.stepExact(paint ? paint.regen : built, ctx.part.name || name, { schema, segments: ctx.part.resolution || 64, material, faceNames: names ? (paint ? paint.names(names.labels) : names.labels) : null, faceGroups: paint?.groups || null, ...(turn?.motions ? { mapOf: (f) => turn.map(paint ? paint.orig[f] : f) } : turn ? { map: turn.map(0) } : {}) });
        if (names) faceNamed = { names, regen: built, held: facesIn(built.mesh) };
        ids = { regen: built, ...(paint ? paint.unsplit(out) : { faceIds: out.faceIds, edgeIds: out.edgeIds }) };
        painted = !!paint;
        put(paint ? paint.apply(out.text, out.groupIds) : out.text, name + '.step');
        const c = out.counts;
        said((krnSaid ? krnSaid + ' ' : '') + t(c.faceted ? 'app.export.step_exact_part' : 'app.export.step_exact_mesh', { file: name + '.step', schema, faces: c.faces, exact: c.exact, faceted: c.faceted, cyl: c.cylinder, cone: c.cone, sphere: c.sphere, torus: c.torus, curves: c.spline }) + (out.check && out.check.demoted ? ' ' + t('app.export.step_checked', { n: out.check.demoted }) : '') + materialSaid(out.material) + refSaid, !!krnSaid);   // 2026-12-02: said only when the writer's check of its own output had to write a body as facets
      } catch (err) { status(t('app.export.step_failed', { error: err.code === 'open' ? t('app.export.step_open') : err.code === 'no_solid' ? t('app.export.no_solid') : err.code === 'too_big' ? t('app.export.step_too_big', { n: Number(err.detail).toLocaleString('en') }) : err.message })); }
      return;
    }
    // MW.1281: the exact kernel writes one body or all of them: the picked ones are written one exact file each
    if (choice.only) {
      try {
        const base = ctx.fileBase(), files = [];
        for (const id of choice.only.filter((x) => !refs.skip.includes(x))) {
          const file = (base + ' - ' + bodyLabel(src.part, id)).replace(/[^A-Za-z0-9 _.,-]+/g, '_').slice(0, 120) + '.step';
          put(addStepMaterial((await exact.call('step', { part: ctx.part, schema, body: id })).text, material).text, file);
          files.push(file);
        }
        said(t('mw1281.export.step_each', { n: files.length, files: files.join(', ') }) + src.note, true);
      } catch (err) { status(t('app.export.step_failed', { error: err.message })); }
      return;
    }
    try {
      // MW.1603: from the print check, reference bodies stay out and each body moves as the STL or 3MF has it (the developer kernel builds body by body then)
      const oneByOne = lay && (turn?.motions || refs.skip.length);
      const move = oneByOne ? { bodies: (exportRegen(src.part, src.regen, choice).bodies || []).map((b) => b.id).filter(Boolean), motion: turn?.motion || null, motions: turn?.motions || null } : turn ? { motion: turn.motion } : null;
      const { text, material: wrote } = addStepMaterial((await exact.call('step', { part: ctx.part, schema, ...(move ? { lay: move } : {}) })).text, material);
      const name = ctx.fileBase();
      put(schema === 'AP203' ? asAp203(text) : text, name + '.step');
      const c = (re) => (text.match(re) || []).length;
      said(t('app.export.step_exact', { file: name + '.step', schema, faces: c(/ADVANCED_FACE\(/g), cyl: c(/CYLINDRICAL_SURFACE\(/g), cone: c(/CONICAL_SURFACE\(/g), torus: c(/TOROIDAL_SURFACE\(/g), spline: c(/B_SPLINE_SURFACE/g) }) + materialSaid(wrote) + (lay ? refSaid : ''));
    } catch (err) { status(t('app.export.step_failed', { error: err.message })); }
  }

  /** Export > IGES (0.14 CVT.1): the STEP this part exports, written as IGES by the conversion engine and read back (engine-export.js). */
  async function exportIges() {
    let step = null;
    const choice = await refChoice();
    if (!choice) return;
    await exportStep('AP242', { sink: (text) => { step = text; }, choice });
    if (step) await (await import('./engine-export.js')).writeIges({ status, download }, step, ctx.fileBase());
  }

  /** Export > FreeCAD, SolidWorks, Fusion, Rhino, USD (0.14 CVT.1): a new file from this part as it is now, as for IGES (engine-export.js). */
  async function exportCad(kind) {
    if (kind === 'rhino') return export3dm();   // MW.948: our own .3dm writer, from the part's exact surfaces
    let step = null, brep = null;
    const choice = await refChoice();
    if (!choice) return;
    await exportStep('AP242', { sink: (text) => { step = text; }, choice });
    if (!step) return;
    if (kind === 'fcstd') { await exportBrep({ sink: (text) => { brep = text; }, choice }); if (!brep) return; }
    const mesh = () => bodiesMesh(ctx.part, ctx.regen, choice);
    const name = ctx.fileBase();
    await (await import('./engine-export.js')).writeCadFile(kind, { status, download, base: name, step, brep, mesh, imported: ctx.part.features.every((f) => f.type === 'import') });
  }

  /** Export > .3dm (MW.948): the part's exact surfaces and trimmed faces, written by 3dm-out.js from the same model the BREP export uses (the Exact Solids
   *  kernel's own solid, the mesh kernel's exact faces, or the other exact kernel's STEP). Where none of them can be written, one mesh, and the line says so. */
  async function export3dm() {
    if (ctx.mode === 'sketch') exitSketch();
    await built();
    if (!ctx.regen?.mesh) { status(t('app.export.no_solid')); return; }
    const choice = await refChoice();   // MW.248
    if (!choice) return;
    const refs = exportBodies(ctx.part, ctx.regen, choice);
    if (refs.none) { status(t('refbody.nothing'), true); return; }
    const refSaid = referenceNote(refs) ? ' ' + referenceNote(refs) : '';
    const name = ctx.fileBase(), file = name + '.3dm', title = ctx.part.name || name;
    status(t('app.export.writing_3dm'), true);
    try {
      const O = await import('./3dm-out.js');
      // the part's material or chosen finish is its object color
      const color = ctx.part.material || ctx.part.studies?.render ? (await import('./render-finishes.js')).resolveAppearance(ctx.part).color : '';
      // 0.16 MW.1340: the user text that came with the part's .3dm file(s) goes back out
      const U = await import('./3dm-text.js');
      const said = U.partText(ctx.part);
      const apart = refs.skip && refs.skip.size ? null : U.apartObjects(ctx.part, MI, title);
      if (apart) {   // the body is still just the opened file(s): each object is written by itself, with its name, layer and text
        download(O.parts3dm({ parts: apart.parts, layers: apart.layers, color, docText: said.doc }).bytes, file, 'application/octet-stream');
        status(t('ccdm.part.saved_apart', { file, n: apart.parts.length }) + refSaid, true);
        return;
      }
      const text = { userText: said.all, docText: said.doc };
      const textSaid = said.objects > 1 ? ' ' + t('ccdm.part.saved_merged', { n: said.objects }) : '';
      let done = null, why = '';
      try {
        if (ctx.useExact) done = O.step3dm({ text: (await exact.call('step', { part: ctx.part, schema: 'AP242' })).text, name: title, color, ...text });
        else {
          const X = ctx.regen.krn && !ctx.regen.krn.fallback ? krnAddon() : null;
          if (X) {
            try {
              const r = await krnBrep(ctx.part, refs.skip);
              if (r.ok) done = O.part3dm({ model: (await import('./brep-file/from-topo.js')).modelFromTopo(r.topo), name: title, color, ...text });
            } catch { /* the mesh kernel's exact faces write the file, as without the add-on */ }
          }
          if (!done) {
            const out = (await import('./step-exact.js')).stepExact(exportRegen(ctx.part, ctx.regen, choice), title, { model: true, segments: ctx.part.resolution || 64 });
            if (out.counts.faceted <= 1000) done = O.part3dm({ model: out.model, name: title, color, ...text });   // beyond that it is a triangle mesh, and is written as one
          }
        }
      } catch (err) { why = err && err.message ? err.message : String(err); }
      if (!done) {
        const m = bodiesMesh(ctx.part, ctx.regen, choice);
        const pos = new Float64Array(m.positions.length);   // the app's Y up turned Z up
        for (let i = 0; i < pos.length; i += 3) { pos[i] = m.positions[i]; pos[i + 1] = -m.positions[i + 2]; pos[i + 2] = m.positions[i + 1]; }
        download(O.mesh3dm({ positions: pos, indices: m.indices, name: title, color, ...text }).bytes, file, 'application/octet-stream');
        status(t('app.export.3dm_mesh', { file }) + (why ? ' ' + t('app.export.3dm_why', { why }) : '') + textSaid + refSaid, true);
        return;
      }
      download(done.bytes, file, 'application/octet-stream');
      const c = done.counts;
      status(t('app.export.3dm_done', { file, solids: c.solids, faces: c.faces }) + (c.unsealed ? ' ' + t('app.export.3dm_open', { n: c.unsealed }) : '') + textSaid + refSaid, true);
    } catch (err) { status(t('app.export.3dm_failed', { error: err && err.message ? err.message : String(err) })); }
  }

  /** Export > BREP (0.13 MW.3): the exact model the mesh kernel's STEP writer builds (step-exact.js, `model: true`), written as OpenCASCADE's text B-rep by
   *  brep-file/write.js: true surfaces and edge curves, a pcurve on every face an edge bounds, and the seams a round face closed on itself needs. */
  async function exportBrep({ sink = null, choice: given = null } = {}) {   // sink: 0.14 CVT.1, the text goes into the FreeCAD document instead of a download
    const put = (text, file) => (sink ? sink(text) : download(text, file, 'application/octet-stream'));
    if (ctx.mode === 'sketch') exitSketch();
    await built();
    if (!ctx.regen?.mesh) { status(t('app.export.no_solid')); return; }
    const choice = await refChoice(given);   // MW.248
    if (!choice) return;
    const refs = exportBodies(ctx.part, ctx.regen, choice);
    if (refs.none) { status(t('refbody.nothing'), true); return; }
    const refSaid = referenceNote(refs) ? ' ' + referenceNote(refs) : '';
    status(t('app.export.writing_brep'), true);
    try {
      const [SE, BW] = await Promise.all([import('./step-exact.js'), import('./brep-file/write.js')]);
      const name = ctx.fileBase();
      // with the Exact Solids add-on on and the part built on the exact kernel: that kernel's own solid (as for its STEP); a solid it cannot hand over as plain
      // topology (fitted edges, other surfaces) says why, and the mesh kernel's exact faces write the file as they do without the add-on
      let said = '';
      const X = !ctx.useExact && ctx.regen.krn && !ctx.regen.krn.fallback ? krnAddon() : null;
      if (X) {
        try {
          const r = await krnBrep(ctx.part, refs.skip);
          if (r.ok) {
            const w = BW.writeBrep((await import('./brep-file/from-topo.js')).modelFromTopo(r.topo), { name });
            put(w.text, name + '.brep');
            const c = w.counts;
            if (!sink) status(t('app.export.brep_exact', { file: name + '.brep', faces: c.faces, edges: c.edges, vertices: c.vertices, seams: c.seams, splits: c.splits }) + (c.unsealed ? ' ' + t('app.export.brep_unsealed', { n: c.unsealed }) : '') + refSaid);
            return;
          }
          said = t('app.export.brep_fallback', { why: X.why(r.why, r.vars) });
        } catch (err) { said = t('app.export.brep_fallback', { why: X.why('error', { error: err && err.message ? err.message : String(err) }) }); }
      }
      const out = SE.stepExact(exportRegen(ctx.part, ctx.regen, choice), ctx.part.name || name, { model: true, segments: ctx.part.resolution || 64 });
      const w = BW.writeBrep(out.model, { name });
      put(w.text, name + '.brep');
      const c = w.counts, pleats = out.check && out.check.pleats ? out.check.pleats : 0;
      if (!sink) status((said ? said + ' ' : '') + t('app.export.brep_done', { file: name + '.brep', faces: c.faces, edges: c.edges, vertices: c.vertices, seams: c.seams, splits: c.splits })
        + (c.unsealed ? ' ' + t('app.export.brep_unsealed', { n: c.unsealed }) : '') + (pleats ? ' ' + t('app.export.brep_pleats', { n: pleats }) : '') + refSaid, !!said);
    } catch (err) { status(t('app.export.brep_failed', { error: err.code === 'open' ? t('app.export.step_open') : err.code === 'no_solid' ? t('app.export.no_solid') : err.code === 'too_big' ? t('app.export.step_too_big', { n: Number(err.detail).toLocaleString('en') }) : err.message })); }
  }

  function exportDxf(sf, v2000 = false) {   // DC.125: v2000 = DXF R2000 (dxf2000-export.js), else R12
    const W = v2000 ? { sketch: D2.dxf2000Sketch, loops: D2.dxf2000Loops } : { sketch: X.dxfSketch, loops: X.dxfLoops };
    const said = v2000 ? ' ' + t('dxf.x.r2000_said') : '';
    let f = sf || editingFeature() || (ctx.sel?.kind === 'feature' && P.featureById(ctx.part, ctx.sel.id)?.type === 'sketch' ? P.featureById(ctx.part, ctx.sel.id) : null);
    if (f && f.type === 'sketch') {
      const d = W.sketch(f.sketch);
      const name = ctx.fileBase() + ' - ' + f.name.replace(/[^A-Za-z0-9 _.-]+/g, '_');
      download(d.text, name + '.dxf', 'image/vnd.dxf');
      status(t('app.export.dxf_sketch', { file: name + '.dxf', lines: d.counts.line, arcs: d.counts.arc, circles: d.counts.circle, points: d.counts.point }) + said);
      return;
    }
    if (ctx.pick?.kind === 'face' && ctx.pick.flat && ctx.regen?.mesh) {
      const grp = ctx.view.planarGroups();
      const fl = faceLoops2D(ctx.regen.mesh, grp.groups[ctx.pick.group]);
      const d = W.loops(fl.loops, loopCircles(fl.frame, fl.loops, ctx.regen.faces));   // 0.9.1: round holes as true circles
      download(d.text, ctx.fileBase() + ' - face.dxf', 'image/vnd.dxf');   // i18n-ignore: a file name
      status(t(d.counts.circle ? 'app.export.dxf_face_circles' : 'app.export.dxf_face', { n: fl.loops.length, area: ctx.f3(Math.abs(fl.area)), circles: d.counts.circle }) + said);
      return;
    }
    status(t('app.export.dxf_nothing'));
  }

  /** MW.231: the sketch, the picked flat face or the top view as SVG or DXF for a laser cutter, with stencil bridges (outline-ui.js). */
  async function exportOutline() {
    const sources = [];
    const f = editingFeature() || (ctx.sel?.kind === 'feature' ? P.featureById(ctx.part, ctx.sel.id) : null);
    const [OU, O, V] = await Promise.all([import('./outline-ui.js'), import('./outline-svg.js'), import('./vec.js')]);
    const mesh = ctx.regen?.mesh, faces = ctx.regen?.faces;
    if (f?.type === 'sketch') sources.push({ id: 'sketch', tag: f.name, label: t('outline.src.sketch', { name: f.name }), note: t('outline.note.sketch'), outline: () => O.fromSketch(f.sketch) });
    if (ctx.pick?.kind === 'face' && ctx.pick.flat && mesh) {
      const groups = ctx.view.planarGroups().groups, i = ctx.pick.group;
      sources.push({ id: 'face', tag: 'face', label: t('outline.src.face'), note: t('outline.note.face'), outline: () => { const fl = O.faceWithMiddles(mesh, groups, i); return O.fromLoops(fl.frame, fl.loops, faces); } });   // i18n-ignore: tag is part of a file name
    }
    if (mesh?.indices?.length && ctx.M) sources.push({ id: 'top', tag: 'top view', label: t('outline.src.top'), note: t('outline.note.top'), outline: () => O.fromLoops(V.BASE_PLANES.top, O.topLoops(ctx.M, exportBodies(ctx.part, ctx.regen, { hidden: false }).mesh), faces) });   // i18n-ignore: tag is part of a file name
    await OU.openOutlineDialog({ ask, el, status, download, name: () => ctx.part.name || ctx.fileBase(), file: ctx.fileBase, sources });
  }

  /** MW.61: the outlines the DXF export takes, as a template at full size over several pages (template-pdf.js). */
  async function exportTemplate() {
    const sources = [];
    const f = editingFeature() || (ctx.sel?.kind === 'feature' ? P.featureById(ctx.part, ctx.sel.id) : null);
    const TP = await import('./template-pdf.js');
    if (f?.type === 'sketch') sources.push({ id: 'sketch', label: t('tpl.src.sketch', { name: f.name }), outline: () => TP.outlineOfSketch(f.sketch) });
    if (ctx.pick?.kind === 'face' && ctx.pick.flat && ctx.regen?.mesh) {
      const group = ctx.view.planarGroups().groups[ctx.pick.group], mesh = ctx.regen.mesh, faces = ctx.regen.faces;
      sources.push({ id: 'face', label: t('tpl.src.face'), outline: () => { const fl = faceLoops2D(mesh, group); return TP.outlineOfLoops(fl.loops, loopCircles(fl.frame, fl.loops, faces)); } });
    }
    if (ctx.part.features.some((x) => startsSheet(x) && !x.suppressed)) sources.push({ id: 'flat', label: t('tpl.src.flat'), outline: async () => TP.outlineOfFlat(ctx.useExact ? await exact.call('sheetFlat', { part: ctx.part }) : await built().then(() => flatFromRegen(ctx.part, ctx.regen))) });
    await TP.openTemplateDialog({ ask, el, status, download, name: () => ctx.part.name || ctx.fileBase(), file: ctx.fileBase, sources });
  }
  /**
   * The export set's entry (SuperCad Studio's Finalize and export, SC.7): the Export menu's own writers, run with no question; the files leave through the same
   * download. The DXF is the sketch being edited or picked, the picked flat face, and when nothing is picked the part's first sketch (the menu's button asks the
   * person to pick). sheets() → the part's drawing; can(kind) → null | 'empty' | 'unknown'; run(kind) → [{ sheets }] for the drawing PDF, else nothing.
   */
  const drawingRow = () => { const d = ctx.part.drawing || {}, tt = d.title || {}; return { id: 'drawing', number: tt.number || '', title: tt.title || ctx.part.name || ctx.fileBase(), scale: '', revision: tt.rev || (d.revisions || []).at(-1)?.rev || '', paper: d.sheet && d.sheet !== 'auto' ? d.sheet : '' }; };
  const exportSet = {
    kinds: ['pdf', 'step', 'dxf', 'ifc'],
    sheets: () => (ctx.mode !== 'assembly' && ctx.regen?.mesh ? [drawingRow()] : []),
    can: (kind) => (!exportSet.kinds.includes(kind) ? 'unknown' : ctx.mode === 'assembly' || !ctx.regen?.mesh || (kind === 'dxf' && !ctx.part.features.some((f) => f.type === 'sketch') && !(ctx.pick?.kind === 'face' && ctx.pick.flat)) ? 'empty' : null),
    async run(kind, o = {}) {
      if (kind === 'pdf') { await exportDrawing(o.titleBlock || null); return [{ sheets: [{ ...drawingRow(), block: !!o.titleBlock }] }]; }
      if (kind === 'step') await exportStep('AP242', { choice: { includeReference: false } });
      else if (kind === 'ifc') await exportIfc({ ifcSchema: o.ifcSchema || 'IFC4' });   // 0.11 IFC43.2: the Export set's answer; none = IFC4, no dialog
      else if (kind === 'dxf') exportDxf(editingFeature() || (ctx.sel?.kind === 'feature' && P.featureById(ctx.part, ctx.sel.id)?.type === 'sketch') || (ctx.pick?.kind === 'face' && ctx.pick.flat) ? undefined : ctx.part.features.find((f) => f.type === 'sketch'));
      return [];
    },
  };

  /** MW.722: what a STEP file's material means here. `found` = readStep's `material` ({ name, density? }) → { set, line } or null. The file's own density is
   *  kept, also when a card of the same name is in the built-in list or the person's own: nothing is swapped in unsaid. */
  function fileMaterial(found, adding) {
    if (!found) return null;
    const name = String(found.name || '').slice(0, 60) || t('study.mat.custom');
    if (found.density === undefined) return { set: null, line: t('app.step.material_no_density', { name }) };
    const density = String(Number(found.density.toPrecision(6)));
    let set = null;
    try { set = readMaterial({ name, density: found.density }); } catch { return { set: null, line: t('app.step.material_range', { name, density }) }; }
    const same = (m) => String(m.name).trim().toLowerCase() === name.trim().toLowerCase();
    let listed = PRESET_MATERIALS.some(same);
    try { listed = listed || loadCards().some(same) || shelf.libs.some((l) => l.cards.some(same)); } catch { /* no list in this browser */ }
    const has = adding && ctx.part.material;
    return { set, line: t('app.step.material_line', { name, density }) + (listed ? ' ' + t('app.step.material_in_list') : '') + (has ? ' ' + t('app.step.material_part_has', { name: ctx.part.material.name }) : '') };
  }

  /** Before "New part" of a STEP or mesh file takes the screen: with tabs, the file in front goes to wait in its own, with its changes
   *  (confirmDiscard() lets this through without a question). The part being built is waited for: it cannot be put in a tab until then.
   *  false = no tab for the new part (said in the status line): leave everything as it is. */
  async function ownTab() {
    await built();
    if (ctx.tabs && !(await ctx.tabs.newPartForFile())) return false;
    await built();
    return true;
  }

  /** Whether an opened file can be added to the part on screen: it has work in it, and no assembly is in front of it. */
  const canAdd = () => ctx.mode !== 'assembly' && ctx.part.features.length > 0;

  /** A STEP file becomes an imported solid: the first feature of a new part, or added to this one. */
  async function importStep(f) {
    const refuse = () => getHost({ app: 'partcraft' }).recent.refused(f);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    if (f.size > 60 * 1024 * 1024) { status(t('app.step.too_big')); await refuse(); return; }
    { const imp = window.ccAddons?.importerFor?.(f.name); if (imp) { await importMesh(f, { step: true, addon: imp }); return; } }   // 0.12: an add-on that reads STEP files (api.files.importer, e.g. Steel shop files) is asked before this app's own readers; none → everything below is unchanged
    const text = await f.text();
    if (!/^\s*ISO-10303-21;/.test(text)) { status(t('app.step.not_step', { name: f.name })); await refuse(); return; }
    if (exactOff()) { await importMesh(f, { step: true, shapes: true }); return; }   // no exact kernel in this build: read as triangles (D7.26); 0.16: MW.1189's shapes are looked for by the same read
    if (await openStepShapes(f, new TextEncoder().encode(text))) return;   // 0.16 MW.1189: a solid the file gives as shapes and combines opens as steps
    if (exact.state !== 'ready') {
      ui.busy.hidden = false; ui.busyText.textContent = t('app.step.loading_exact');
      try { await exact.start(); } catch { ui.busy.hidden = true; await importMesh(f, { step: true }); return; } finally { ui.busy.hidden = true; }
    }
    // MW.1170: a file that holds an assembly asks "Open as" here (read as triangles, importMesh's box asks it); null = not one
    const asked = await (await import('./step-open-as-ui.js')).askStepOpenAs({ ask, ctx }, f);
    if (asked === 'done') return;
    let info;
    try {
      info = await busy({ title: t('app.open.h', { name: f.name }), delayMs: (f.size || 0) < 1048576 ? 1500 : 300 }, async (job) => {
        job.stage(t('app.open.reading'));
        job.signal.addEventListener('abort', () => exact.stop(), { once: true });
        const got = await exact.call('stepInfo', { text });
        throwIfStopped(job);
        return got;
      });
    } catch (err) {
      if (isStopped(err)) { status(t('app.open.stopped', { name: f.name }), true); return; } await refuse(); await ask({ title: t('app.step.cannot_import', { name: f.name }), text: err.message, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    let into = asked || 'new';   // MW.1170: the Open as box already asked where one part goes
    const stepMat = (await import('./step/read.js')).readStepMaterial(new TextEncoder().encode(text)).material;   // MW.722
    if (asked === 'new' && canAdd() && !(await confirmDiscard())) return;
    if (!asked && canAdd()) {
      into = await ask({ title: t('app.step.import_title', { name: f.name }), text: t('app.step.import_text', { n: info.solids, faces: info.faces, part: ctx.part.name }) + (stepMat ? ' ' + fileMaterial(stepMat, true).line : ''), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['add', t('app.step.add_to_part'), 'pc-btn btn-line btn-xs-cc'], ['new', t('app.step.new_part'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (into === 'cancel') return;
      if (into === 'new' && !(await confirmDiscard())) return;
    }
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    if (ctx.mode === 'drawing') leaveDrawing();
    if (into === 'new') {
      if (!(await ownTab())) return;
      ctx.part = bornNow(P.newPart(f.name.replace(/\.(step|stp)$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || 'Imported'));   // i18n-ignore: a default part name saved in the file (data)
      hist.clear(); ctx.dirty = false; ctx.sel = null; ctx.pick = null;
    }
    const fromFile = fileMaterial(stepMat, into === 'add');
    const g = commit(t('app.undo.import_step'), () => { if (fromFile?.set && !ctx.part.material) ctx.part.material = fromFile.set; return P.addFeature(ctx.part, 'import', { file: f.name.slice(0, 200), step: text, up: 'z' }); });
    {   // 0.14 MW.391: what the exact kernel read (the file's solids and faces; the schema line is the file's own), kept with the part
      const rp = OR.newReport({ format: 'STEP', version: (/FILE_SCHEMA\s*\(\s*\(\s*'([^']{1,60})'/i.exec(text.slice(0, 4000)) || [])[1] || '', name: f.name, size: f.size || text.length, unit: 'mm' });
      OR.setCount(rp, 'bodies', info.solids); OR.setCount(rp, 'faces', info.faces);
      rp.check.closed = info.solids > 0 ? info.solids : 0;
      if (!(info.solids > 0)) OR.addItem(rp, 'error', 'step.no_solid', t('openreport.nosolid'));
      ctx.part.openReport = rp; ctx.view.setOverlay?.('openreport', null);
    }
    ctx.sel = { kind: 'feature', id: g.id };
    ctx.view.setPlanesVisible(false);
    ctx.threadFind?.offer();   // 0.16 MW.1427: a line in the status area when the file holds modelled threads
    await built();
    applyStepNames(ctx.part, ctx.regen, text);   // MW.922: a solid's own name names its body
    {   // MW.1549: see-through solids, and a new part's number and revision
      const bytes = new TextEncoder().encode(text);
      try {
        const STB = await import('./step-batch.js'), RD = await import('./step/read.js');
        applyStepOpacity(ctx.part, ctx.regen, RD.readStep(bytes).solids, setBodyDisplay);
        if (into === 'new') fillPartIds(ctx.part, STB.productIds(STB.scanProducts(bytes).top, bytes));
      } catch { /* a file this app's own reader cannot read keeps what the kernel gave */ }
    }
    renderAll(); ctx.view.view('iso');
    const r = ctx.regen.results.get(g.id);
    status(r?.status === 'ok' ? t('app.step.imported', { name: f.name, n: info.solids, faces: info.faces, vol: ctx.f3(info.volume) }) + (fromFile ? ' ' + fromFile.line : '') : t('app.feature.error', { name: g.name, error: r?.message || t('app.step.not_built') }), true);
    if (needsWindow(ctx.part.openReport)) await showOpenReport({ ask, el, download, view: ctx.view, status }, ctx.part.openReport);
  }

  /** An STL / OBJ / 3MF mesh becomes a solid body (D7.49): read, repaired (meshimport.js), shown with what was repaired and what
   *  stays open, then the first feature of a new part or a body added to (cut from, intersected with) this one. `step`: a STEP
   *  file read as triangles by cc-step (step/read.js, D7.26) when there is no exact kernel; its solids become one mesh in mm. */
  /** File › Open a .kicad_pcb (0.8 SU.897): the board and its parts as boxes with a height each (Parameters › h_<reference>). */
  async function importKicadBoard(f, { project = null } = {}) {   // project: MW.1423, a whole board project (kicad-project-ui.js)
    let made;
    try {
      made = (await carded(t, f, 'kicad')).out.made;   // 0.16: read off the page under the card, with Stop
    } catch (err) {
      if (isStopped(err)) { status(t('app.open.stopped', { name: f.name }), true); return; }
      await getHost({ app: 'partcraft' }).recent.refused(f);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
      await ask({ log: 'error', title: t('app.kicad.cannot_open', { name: f.name }), text: String(err && err.message ? err.message : err), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    }
    // MW.1644: as an assembly (the start value) or as one part
    const BA = await import('./kicad-asm-ui.js');
    const as = await BA.askOpenAs({ ask }, f.name);
    if (!as) return;
    if (as === 'asm') { await openBoardAsAssembly(BA, f, made, project); return; }
    if (project) { if (!(await project.build(made))) return; }   // the board with its models, as one Undo step
    else { await built(); await openText(P.toJSON(made.part), made.part.name); }
    ctx.dirty = true;   // a new part made from the board, not a file on disk yet
    status(t('app.kicad.opened', { name: f.name, parts: made.board.parts.length }));
    const boardText = f.text ? await f.text() : await f.arrayBuffer().then((b) => new TextDecoder().decode(b));
    await offerKicadLayers(f, boardText, made, project && project.models);
    {   // 0.15 MW.391: the same facts as one Open report, kept with the part
      const n = made.board.parts.length;
      await (await import('./open-report-ui.js')).keepOpenReport({ ST: { part: ctx.part, mode: ctx.mode, view: ctx.view, regen: ctx.regen }, ask, download, status },
        OR.reportFromLists({ format: 'KiCad', name: f.name, size: f.size || 0, unit: 'mm' }, { counts: { parts: n }, notes: made.report, noCheck: true }));
    }
    if (project) await project.report(made);   // the project's files are the model set: no second question
    else if (made.board.parts.some((p) => (p.models || []).some((m) => !m.hidden))) await offerKicadModels(f, made.board);
  }

  /** MW.1644: models picked for a board already open as an assembly: placed (one Undo step), then the same report and VRML unit choice. */
  async function assemblyModels(f, board, asm, picked) {
    const KM = await import('./kicad-models.js');
    const why = (b) => b.ref + ' (' + t(b.why.key, b.why.vars || {}) + ')';
    const unitKeys = { 2.54: 'app.kicad.models.unit_254', 1: 'app.kicad.models.unit_1', 25.4: 'app.kicad.models.unit_254b' };
    let got;
    try { got = await asm.models({ files: picked }); } catch (err) { ui.busy.hidden = true; status(String(err && err.message ? err.message : err), true); return; }
    for (;;) {
      status(t('app.kicad.models.done_kinds', { name: f.name, step: got.byKind.step, vrml: got.byKind.vrml, boxes: got.boxes.length }), true);
      const hasV = got.byKind.vrml > 0 || got.notes.some((n) => /vrml|too_/.test(n.key));
      const text = [t('app.kicad.models.report_kinds', { step: got.byKind.step, vrml: got.byKind.vrml, boxes: got.boxes.length, files: got.files, list: got.boxes.map(why).join('; ') || '-' }), ...got.notes.map((n) => t(n.key, n.vars || {})), ...(hasV ? [t('app.kicad.models.unit_text', { mm: asm.unit })] : [])].join(' ');
      const unitBtns = hasV ? KM.VRML_UNITS.filter((u) => u !== asm.unit).map((u) => ['unit' + u, t(unitKeys[u]), 'pc-btn btn-line btn-xs-cc']) : [];
      const a = await ask({ title: t('app.kicad.models.report_title', { name: f.name }), text, buttons: [...unitBtns, ['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      const u = typeof a === 'string' && /^unit/.test(a) ? Number(a.slice(4)) : 0;
      if (!u) break;
      try { got = await asm.models(null, u); } catch (err) { ui.busy.hidden = true; status(String(err && err.message ? err.message : err), true); break; }
    }
  }

  /** MW.1644: the board as an assembly: a Board part, one part per model file, boxes for the rest; then the same layers choice and model report. */
  async function openBoardAsAssembly(BA, f, made, project) {
    const name = made.part.name;
    made.report = made.report.filter((l) => l !== t('kicad.note.no_models'));
    const host = ctx.boardHost();
    const asm = BA.boardAssembly(host, made.board, name, project ? { files: project.files, resolve: project.resolve, missingKey: 'kicad.project.why.missing' } : null);
    made.report.push(...asm.limits());
    if (!(await asm.open())) return;
    status(t('app.kicad.opened', { name: f.name, parts: made.board.parts.length }));
    const boardText = f.text ? await f.text() : await f.arrayBuffer().then((b) => new TextDecoder().decode(b));
    await offerKicadLayers(f, boardText, made, null, () => asm.layers(t('kicad.layers.undo_add')));
    if (project) await project.reportAssembly(asm, made);
    else if (made.board.parts.some((p) => (p.models || []).some((m) => !m.hidden))) await offerKicadModels(f, made.board, asm);
  }

  /** MW.1345: the board's report, with the choice to add the outer copper and the solder mask as thin layers (off). Adding them is one Undo step. */
  async function offerKicadLayers(f, text, made, modelsFor = null, rebuildBoard = null) {   // modelsFor: MW.1423, the project's part models at the new thickness; rebuildBoard: MW.1644, the assembly's
    const K = await import('./kicad.js');
    const tick = (key, on, id) => { const i = el('input', { type: 'checkbox', checked: on, dataset: { [id]: '1' } }); return { i, row: el('label', { className: 'pc-check d-block' }, i, ' ' + t(key)) }; };
    const all = tick('kicad.layers.both', false, 'kicadLayers'), cu = tick('kicad.layers.copper', true, 'kicadLayersCopper'), mk = tick('kicad.layers.mask', true, 'kicadLayersMask');
    const note = el('p', { className: 'pc-note', dataset: { kicadLayersNote: '1' } });
    const sub = el('div', { className: 'ps-3' }, cu.row, mk.row, note);
    let flat = null;   // the joined shapes are worked out on the first tick (big boards take a moment)
    const show = async () => {
      sub.hidden = !all.i.checked; cu.i.disabled = mk.i.disabled = !all.i.checked;
      if (!all.i.checked || flat) return;
      note.textContent = t('kicad.layers.counting');
      await new Promise((r) => setTimeout(r, 0));
      try {
        const M = ctx.M || (await (await import('./cs-lib-io.js')).loadSolids());
        flat = { M, board: K.readBoard(text, { M }) };
        note.textContent = t('kicad.layers.count', { top: flat.board.outlines.F, bottom: flat.board.outlines.B });
      } catch (err) { note.textContent = t('kicad.layers.failed', { error: String(err && err.message ? err.message : err).slice(0, 120) }); }
    };
    all.i.addEventListener('change', show);
    sub.hidden = true; cu.i.disabled = mk.i.disabled = true;
    const body = el('div', { dataset: { kicadReport: '' } }, el('p', {}, made.report.join(' ')), all.row, sub);
    await ask({ title: t('app.kicad.report', { name: f.name }), body, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (!all.i.checked || !(cu.i.checked || mk.i.checked)) return;
    const t0 = performance.now();
    ui.busy.hidden = false; ui.busyText.textContent = t('kicad.layers.making');
    await new Promise((r) => setTimeout(r, 30));
    let lines;
    try {
      if (!flat) { const M = ctx.M || (await (await import('./cs-lib-io.js')).loadSolids()); flat = { M, board: K.readBoard(text, { M }) }; }
      lines = K.addLayers(flat.M, flat.board, { copper: cu.i.checked, mask: mk.i.checked });
      made.board.layers = flat.board.layers;
      for (const k of ['tCopper', 'tMask', 'tBoard', 'maskColor', 'vias']) made.board[k] = flat.board[k];
      if (rebuildBoard) await rebuildBoard();
      else {
      const np = K.boardPart(made.board, { name: ctx.part.name, ...(modelsFor ? { models: await modelsFor(made.board) } : {}) });
      commit(t('kicad.layers.undo_add'), () => { ctx.part.features = np.features; ctx.part.params = np.params; ctx.part.seq = np.seq; ctx.part.rollback = null; ctx.sel = null; ctx.pick = null; });
      await built();
      }
    } catch (err) { ui.busy.hidden = true; made.board.layers = null; status(t('kicad.layers.failed', { error: String(err && err.message ? err.message : err).slice(0, 120) }), true); return; } finally { ui.busy.hidden = true; }
    renderAll(); ctx.view.view('iso');
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    console.info('[kicad] layers made in ' + secs + ' s');   // i18n-ignore: developer log line
    made.report.push(...lines);
    status(t('kicad.layers.done', { name: f.name, seconds: secs }), true);
    await ask({ title: t('app.kicad.report', { name: f.name }), text: lines.join(' '), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  }

  /** 0.15: after a board opens, the person may pick the folder (or files) of the parts' STEP models. Skip (the default) keeps the boxes. One Undo puts the boxes back. */
  async function offerKicadModels(f, board, asm = null) {   // asm: MW.1644, the board is an assembly
    const { filePicker } = await import('./file-pick.js');
    let picked = null;
    const pick = filePicker({ accept: '.step,.stp,.wrl,.x3d', keep: (n) => /\.(step|stp|wrl|x3d)$/i.test(n), folderId: 'kicad-models', recurse: () => true,
      buttons: { files: t('app.kicad.models.files'), folder: t('app.kicad.models.folder') },
      dataset: { files: 'kicadFiles', folder: 'kicadFolder', filesInput: 'kicadFilesInput', folderInput: 'kicadFolderInput' },
      host: () => getHost({ app: 'partcraft' }),
      onList: async (list) => { picked = list; document.querySelector('[data-kicad-models]')?.closest('dialog')?.querySelector('button[data-key="cancel"]')?.click(); },
      onEmptyFolder: () => {} });
    const body = el('div', { dataset: { kicadModels: '' } }, el('p', {}, t('app.kicad.models.text_vrml')),
      el('div', { className: 'd-flex gap-2 flex-wrap' }, pick.bFolder, pick.bFiles, pick.folderIn, pick.filesIn));
    await ask({ title: t('app.kicad.models.title', { name: f.name }), body, buttons: [['cancel', t('app.kicad.models.skip'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (!picked) return;
    if (!picked.length) { status(t('app.kicad.models.no_files')); return; }
    if (asm) { await assemblyModels(f, board, asm, picked); return; }
    const KM = await import('./kicad-models.js');
    ui.busy.hidden = false; ui.busyText.textContent = t('app.kicad.models.reading');
    let got;
    let unit = KM.VRML_UNITS[0];
    const thick = board.layers ? board.tBoard + 2 * board.tCopper : board.thickness;   // MW.1345: the back face with layers
    try { got = await KM.loadModels(board, picked, { vrmlUnit: unit, thickness: thick }); } catch (err) { ui.busy.hidden = true; status(String(err && err.message ? err.message : err), true); return; } finally { ui.busy.hidden = true; }
    const why = (b) => b.ref + ' (' + t(b.why.key, b.why.vars || {}) + ')';
    const lines = [...got.notes.map((n) => t(n.key, n.vars || {}))];
    if (!got.placed.length) { await ask({ title: t('app.kicad.models.report_title', { name: f.name }), text: [t('app.kicad.models.none_placed', { list: got.boxes.map(why).join('; ') }), ...lines].join(' '), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    const K = await import('./kicad.js');
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    const place = (name, models) => commit(name, () => { const np = K.boardPart(board, { name: ctx.part.name, models }); ctx.part.features = np.features; ctx.part.params = np.params; ctx.part.seq = np.seq; ctx.part.rollback = null; ctx.sel = null; ctx.pick = null; });
    place(t('app.undo.kicad_models'), got.models);
    await built();
    renderAll(); ctx.view.view('iso');
    const unitKeys = { 2.54: 'app.kicad.models.unit_254', 1: 'app.kicad.models.unit_1', 25.4: 'app.kicad.models.unit_254b' };
    for (;;) {
      status(t('app.kicad.models.done_kinds', { name: f.name, step: got.byKind.step, vrml: got.byKind.vrml, boxes: got.boxes.length }), true);
      const lines2 = got.notes.map((n) => t(n.key, n.vars || {}));
      const hasV = got.byKind.vrml > 0 || got.notes.some((n) => /vrml|too_/.test(n.key));
      const text = [t('app.kicad.models.report_kinds', { step: got.byKind.step, vrml: got.byKind.vrml, boxes: got.boxes.length, files: got.files, list: got.boxes.map(why).join('; ') || '-' }), ...lines2, ...(hasV ? [t('app.kicad.models.unit_text', { mm: unit })] : [])].join(' ');
      const unitBtns = hasV ? KM.VRML_UNITS.filter((u) => u !== unit).map((u) => ['unit' + u, t(unitKeys[u]), 'pc-btn btn-line btn-xs-cc']) : [];
      const a = await ask({ title: t('app.kicad.models.report_title', { name: f.name }), text, buttons: [...unitBtns, ['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      const u = typeof a === 'string' && /^unit/.test(a) ? Number(a.slice(4)) : 0;
      if (!u) break;
      ui.busy.hidden = false; ui.busyText.textContent = t('app.kicad.models.reading');
      try { got = await KM.loadModels(board, picked, { vrmlUnit: u, thickness: thick }); } catch (err) { ui.busy.hidden = true; status(String(err && err.message ? err.message : err), true); break; } finally { ui.busy.hidden = true; }
      unit = u;
      place(t('app.undo.kicad_models_unit'), got.models);
      await built();
      renderAll(); ctx.view.view('iso');
    }
  }

  /**
   * 0.16 MW.1189: a STEP file whose solid is a tree of shapes and combines opens as Shape and Combine steps (one undo step for the lot); when the
   * file also has its solid by faces, the Open as choice offers both. Returns true when it handled the file (opened, stopped, or cancelled).
   */
  async function openStepShapes(f, bytes) {
    const U = await import('./step-tree-ui.js'), TR = await import('./step-tree.js');
    const plan = await U.planStepTrees(bytes, f.name);
    if (plan.kind === 'none') return false;
    ui.busy.hidden = true;
    if (plan.kind === 'stopped') {
      await ask({ log: 'error', title: t('app.mesh.cannot_open', { name: f.name }), text: plan.text, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      await getHost({ app: 'partcraft' }).recent.refused(f);
      return true;
    }
    if (plan.faces) {
      const how = await U.askOpenAs({ ask, el }, f.name, plan.counts);
      if (how === null) return true;
      if (how === 'faces') return false;
    }
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    if (ctx.mode === 'drawing') leaveDrawing();
    if (ctx.mode === 'assembly' && !(await ownTab())) return true;   // the part behind an assembly is not on screen
    const adding = ctx.part.features.length > 0;
    let added = [];
    commit(t('step.tree.undo'), () => {
      if (!adding) ctx.part.name = f.name.replace(/\.(step|stp)$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || ctx.part.name;   // i18n-ignore: a default part name saved in the file (data)
      for (const steps of plan.lists) added.push(...TR.addTreeSteps(ctx.part, steps, P.addFeature));
      ctx.part.kernel = 'exact';   // Combine is the exact kernel's
      return added[added.length - 1];
    });
    ctx.sel = { kind: 'feature', id: added[added.length - 1].id };
    ctx.view.setPlanesVisible(false);
    await built();
    renderAll(); ctx.view.view('iso');
    const bad = added.find((x) => ctx.regen.results.get(x.id)?.status === 'error');
    status(bad ? t('app.feature.error', { name: bad.name, error: ctx.regen.results.get(bad.id).message }) : t('step.tree.done', { name: f.name, ...plan.counts }) + ' ' + t('step.tree.exact_kernel'), true);
    return true;
  }

  /** 0.16 MW.1187: a STEP file that holds curves and no faces: Heal on the click joins curves that miss each other within a distance into closed outlines
   *  (heal-exact.js healStepCurves); the result goes to the Surfaces workspace as curves, the way the reader keeps curves (a sketch profile is made from it there). → true when it was handled. */
  async function openCurves(f, bytes) {
    const HE = await import('./heal-exact.js');
    const can = await HE.healable(new TextDecoder().decode(bytes));
    if (!can || can.faces || !can.curves) return false;
    ui.busy.hidden = true;
    const jin = el('input', { type: 'text', inputMode: 'decimal', className: 'field-cc', placeholder: t('app.geom.heal.join_auto'), maxLength: 20, dataset: { healExactJoin: '' } });
    const body = el('div', { className: 'pc-mesh', dataset: { healCurves: String(can.curves) } }, el('p', {}, t('app.heal.exact.curves_found', { n: can.curves })),
      el('div', { className: 'pc-geom-heal', dataset: { healExact: '' } }, el('p', { className: 'pc-muted' }, t('app.heal.exact.curves_intro')), el('label', {}, t('app.geom.heal.join') + ' ', jin), el('p', { className: 'pc-muted' }, t('app.geom.heal.join_note'))));
    const what = await ask({ title: t('app.heal.exact.title'), body, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['heal', t('app.heal.exact.go'), 'pc-btn btn-line btn-xs-cc']] });
    if (what !== 'heal') return true;
    const jt = jin.value.trim().replace(',', '.'), jn = jt === '' ? null : Number(jt);
    if (jn !== null && !(Number.isFinite(jn) && jn > 0 && jn <= 1e5)) { await ask({ title: t('app.heal.exact.title'), text: t('app.geom.heal.join_bad'), buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return true; }
    const r = await HE.healStepCurves(new TextDecoder().decode(bytes), { join: jn });
    if (!r.ok) { await ask({ title: t('app.heal.exact.title'), body: el('div', { dataset: { healResult: 'refused' } }, el('p', { className: 'pc-note is-bad' }, t('app.heal.exact.refused', { why: t('app.heal.exact.err.' + r.code, { limit: Number((r.limit || 0).toPrecision(4)) }) }))), buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return true; }
    const res = el('div', { dataset: { healResult: r.loops ? 'closed' : 'open' } }, el('ul', {}, ...r.lines.map((l) => el('li', {}, t(l.key, l.vars)))));
    const go = await ask({ title: t('app.heal.exact.title'), body: res, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc'], ['keep', t('app.heal.exact.curves_keep'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (go === 'keep') {
      if (ctx.mode === 'sketch') exitSketch();
      if (ctx.mode === 'pick') endPick();
      if (ctx.mode === 'drawing') leaveDrawing();
      const got = window.partcraft.surfaces.receive(r.doc, t('nurbs.ui.import'));   // shows the Surfaces workspace, one undo step there
      status(got.ok ? t('app.heal.exact.curves_done', { n: r.doc.items.length }) : t(got.error.key, got.error.vars), true);
    }
    return true;
  }
  async function importMesh(f, { step = false, threedm = false, addon = null, brep = false, nas = false, healed = null, shapes = false } = {}) {   // brep: 0.13 MW.3, OpenCASCADE's text B-rep (brep-file/read.js, the STEP reader's tessellator and answer)
    if (!step && !brep && f.size > MI.MAX_BYTES) { status(t('mesh.err.too_big', { mb: Math.round(MI.MAX_BYTES / 1048576) }), true); await getHost({ app: 'partcraft' }).recent.refused(f); return; }   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    // 0.16: STL, OBJ, PLY and 3MF are read and repaired in a worker under the shared card (with Stop), not under the plain cover
    const meshRead = !step && !brep && !threedm && !nas && !addon && /\.(stl|obj|ply|3mf)$/i.test(f.name);
    // 0.16: STEP, BREP, .3dm and NASTRAN too (open-read.js); Heal on the box's click still works on the page
    const solidRead = !meshRead && !addon && !healed && (step || brep || threedm || nas);
    ui.busy.hidden = !!(addon && addon.cue) || meshRead || solidRead; ui.busyText.textContent = t(step ? 'app.step.reading' : brep ? 'app.brep.reading' : threedm ? 'ccdm.part.reading' : 'app.mesh.reading', { name: f.name });
    let read, fixed, noteTexts = [], styles = null, stepMat = null, seeBodies = null;   // stepMat: MW.722, the material a STEP file names
    let raw3dm = null;   // MW.947: kept for "With exact surfaces"
    let stepBytes = null;   // MW.952: read again for the tolerances it stores
    let native = '';   // MW.953: 'inventor' | 'creo' when the conversion engine read such a part
    let healInfo = null, HE = null;   // 0.16 MW.1187: Heal on the exact faces of an opened file (heal-exact.js): its report, kept with the import step
    // MW.947: the .3dm's curves, surfaces and solids as they are, into the Surfaces workspace (no triangles in between)
    const openExact = async () => {
      ui.busy.hidden = false; ui.busyText.textContent = t('ccdm.part.reading', { name: f.name });
      let said, bad = false;
      try {
        await new Promise((done) => setTimeout(done, 30));
        const N = await import('./nurbs/index.js');
        const r = await (await import('./exact-3dm.js')).exactFrom3dm(N, raw3dm);
        said = (await import('./nurbs-ui/panel.js')).report3dm(t, r.report, f.name);
        if (r.doc.items.length) {
          if (ctx.mode === 'sketch') exitSketch();
          if (ctx.mode === 'pick') endPick();
          if (ctx.mode === 'drawing') leaveDrawing();
          const got = window.partcraft.surfaces.receive(r.doc, t('nurbs.ui.import'));   // shows the Surfaces workspace, one undo step there
          if (!got.ok) { said = t(got.error.key, got.error.vars); bad = true; }
        }
      } catch (err) { said = err && err.code ? t(err.code, err.vars) : String(err && err.message ? err.message : err); bad = true; } finally { ui.busy.hidden = true; }
      if (bad) await ask({ log: 'error', title: t('app.mesh.cannot_open', { name: f.name }), text: said, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      else status(said, true);
    };
    const exactButton = (primary = false) => ['exact', t('ccdm.part.exact'), primary ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc'];
    // MW.1210: an IGES or STEP file with exact surfaces: the conversion engine (and our STEP reader) give the faces on their true surfaces, the Surfaces workspace takes them in one undo step
    const engineExact = !threedm && !brep && !nas && /\.(igs|iges|step|stp)$/i.test(f.name) && !!window.partcraft?.surfaces;
    const openEngineExact = async () => {   // -> true when the file was handled (opened or stopped), false when it could not be read (the message was shown, the triangle body is offered)
      ui.busy.hidden = true;
      let bad = '';
      try {
        const [X, C, PN] = await Promise.all([import('./convert/exact.js'), import('./convert/cue.js'), import('./nurbs-ui/panel.js')]);
        const r = await X.exactFromEngine(f, { t, cue: () => C.openCue({ t, module: X.exactKind(f.name) === 'step' ? 'step' : 'iges' }) });
        if (ctx.mode === 'sketch') exitSketch();
        if (ctx.mode === 'pick') endPick();
        if (ctx.mode === 'drawing') leaveDrawing();
        const got = window.partcraft.surfaces.receive(r.doc, t('nurbs.ui.import'));   // shows the Surfaces workspace, one undo step there
        if (!got.ok) bad = t(got.error.key, got.error.vars);
        else {
          const said = PN.exactLine(t, r, f.name);
          const lines = PN.exactLeft(t, r);
          const rp = OR.reportFromExact({ name: f.name, size: f.size || 0, format: X.exactKind(f.name) === 'step' ? 'STEP' : 'IGES', r, lines, t });
          if (!ctx.part.features.length) ctx.part.openReport = rp;   // a part that is still empty keeps it (File > Open report); one that holds a body keeps its own
          status(said, true);
          if (needsWindow(rp)) await showOpenReport({ ask, el, download, view: ctx.view, status }, rp);
        }
      } catch (err) {
        if (err && err.cancelled) { status(t('convert.cue.stopped'), true); return true; }
        bad = err && err.code ? t(err.code, err.vars) : String(err && err.message ? err.message : err);
      }
      if (!bad) return true;
      const pick = await ask({ log: 'error', title: t('app.mesh.cannot_open', { name: f.name }), text: bad, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-line btn-xs-cc'], ...(fixedCloses ? [['tri', t('app.mesh.open'), 'pc-btn btn-plot btn-xs-cc is-primary']] : [])] });
      return pick === 'tri' ? 'tri' : true;
    };
    let fixedCloses = false;   // set when the triangle body of this file closes, so the failure message can still offer it
    try {
      await new Promise((r) => setTimeout(r, 30));   // let the busy note paint
      if (addon) {
        // 0.12: an add-on read the file. { partcraft } = closed meshes in readStep's shape (Steel shop files): checked, never repaired (no welding, no hole filling);
        // anything else it returns ({ part } / { features }) is the add-on API's own import
        const uncover = () => { ui.busy.hidden = true; };   // MW.867: the person hid the add-on's card: this app's own "Reading…" cover goes too
        document.addEventListener('cc-busy-hidden', uncover);
        let got;
        try { got = await addon.read(f); } finally { document.removeEventListener('cc-busy-hidden', uncover); }
        native = got?.native || '';   // MW.953
        if (!got || !got.partcraft) { ui.busy.hidden = true; if (!(await window.ccAddons.openFromAddon(f, got))) throw new Error(t('app.file.unknown_kind', { name: f.name })); return; }
        noteTexts = got.noteTexts || [];
        read = MI.meshFromStep({ ...got.partcraft, notes: [] });
        if (got.source) read.source = got.source;   // MW.949: format, version and support level for the Open report
        if (got.format) read.format = got.format;   // 0.13 CVT.1: the conversion engine's reader (IGES, Inventor, ...) names itself in "from {fmt}"
        fixed = got.repair ? MI.repairMesh(read) : MI.sealedMesh(read);   // 0.13 CVT.1: the conversion engine's solids come as readStep tessellates a STEP (a point per face): joined and checked like a STEP file; an add-on's watertight shells are only checked
        addon.cue?.close();   // 0.14 CVT.1: read and built; the import box comes next
        if (step) stepMat = (await import('./step/read.js')).readStepMaterial(f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer())).material;   // MW.722: from the file itself
        styles = MI.stepStyles(read.step);   // 0.12: the names and colours the add-on's reader gave each solid (kept with the import feature)
        if (styles && styles.solids.reduce((n, x) => n + x.tris, 0) !== fixed.indices.length / 3) styles = null;
      } else if (meshRead) {
        ({ read, fixed } = await busy({ title: t('app.open.h', { name: f.name }), detail: f.size ? (f.size / 1048576).toFixed(1) + ' MB' : '', delayMs: f.size < 1048576 ? 1500 : 300 }, async (job) => {
          job.stage(t('app.open.reading'));
          const bytes = await orStopped(job, f.bytes ? f.bytes() : f.arrayBuffer().then((b) => new Uint8Array(b)));
          return (await import('./mesh-read-async.js')).readMeshAsync(bytes, f.name, { signal: job.signal,
            onStage: () => job.stage(t('app.open.repairing')),
            onPage: () => { job.canStop(false); job.stage(t('app.open.on_page')); } });
        }));
      } else if (solidRead) {
        const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer());
        if (threedm) raw3dm = bytes;
        if (step) stepBytes = bytes;
        const fmt3 = brep ? 'brep' : step ? 'step' : threedm ? '3dm' : 'nas';
        let { out } = await carded(t, f, 'solid', { fmt: fmt3, skipTrees: !shapes }, { bytes });
        if (out.trees) {   // a tree of shapes: the page's own dialog (Open as); "faces" or nothing to do reads on
          if (await openStepShapes(f, bytes)) return;
          ({ out } = await carded(t, f, 'solid', { fmt: fmt3, skipTrees: true }, { bytes }));
        }
        ({ read, fixed, styles, stepMat } = out);
      } else {
      const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer());   // a host file (host.js) or a File
      if (threedm) raw3dm = bytes;
      if (step) stepBytes = bytes;
      // (a .brep file names no unit, so `unit: null`: the box then does not say "the file says so")
      read = brep ? { ...MI.meshFromStep((await import('./brep-file/read.js')).readBrep(bytes)), format: 'brep', unit: null } : step ? MI.meshFromStep((await import('./step/read.js')).readStep(bytes)) : threedm ? (await import('./mesh3dm.js')).meshFrom3dm(bytes) : nas ? (await import('./nas-part.js')).readNas(bytes) : await MI.readMeshFile(bytes, f.name);
      if (healed && step) {   // 0.16 MW.1187: the person's click on Heal (the import box): the file's exact faces healed by our own routine; the healed solid replaces the open mesh
        HE = await import('./heal-exact.js');
        const hr = await HE.healStepFaces(new TextDecoder().decode(bytes), { join: healed.join, engine: healed.engine || 'own' });
        if (hr.ok && hr.closed) { const k = 1 / (MI.UNITS[read.unit || 'mm'] || 1); fixed = MI.sealedMesh({ positions: Float64Array.from(hr.positions, (x) => x * k), indices: hr.indices }); healInfo = hr.report; }
      }
      if (!fixed) fixed = read.nas?.solids ? MI.sealedMesh(read) : MI.repairMesh(read);   // NASTRAN solids are closed shells each: checked, never welded
      if (read.nas?.solids && !fixed.report.closed && !healInfo) fixed = MI.repairMesh(read, { gap: 1e-7 });   // a mesh with turned-over slivers: oriented again, nothing but coincident points joined
      if (step) stepMat = read.step?.material || null;
      if (step && read.step) { styles = MI.stepColourRuns(read.step); if (styles && styles.solids[0].tris !== fixed.indices.length / 3) styles = null; }   // 0.14 MW.418: the file's colours, per triangle on the one body (a repair that changed the triangle count drops them)
      if (step && read.step) {   // MW.922: solids with names of their own stay apart, each under its name
        const own = ownNamed(read.step, new TextDecoder().decode(bytes)), kept = own && MI.stepStyles(own);
        if (kept && kept.solids.reduce((n, x) => n + x.tris, 0) === fixed.indices.length / 3) styles = kept;
      }
      }
      if (read.see) {   // MW.1761: a 3MF's see-through: objects that differ become bodies of their own
        const see = MI.meshSeeThrough(read.see, fixed);
        if (see) { fixed = see.fixed; seeBodies = see; }
        else read.notes.push({ key: 'mesh.note.3mf_see_many', vars: { max: MI.SEE_BODIES_MAX } });
      }
      if (read.colours) styles = MI.meshColourRuns(read.colours, fixed);   // 0.16 MW.1540: a 3MF's standard colors, carried as a STEP file's are
      if (seeBodies?.sizes) styles = { solids: seeBodies.sizes.map((tris) => ({ name: '', tris })), ...(styles?.fcol ? { fcol: styles.fcol } : {}) };
    } catch (err) {
      ui.busy.hidden = true;
      addon?.cue?.close();
      if (err && err.cancelled) { status(t('convert.cue.stopped'), true); return; }   // 0.14 CVT.1: Cancel on the conversion cue
      if (isStopped(err) && (meshRead || solidRead)) { status(t('app.open.stopped', { name: f.name }), true); return; }   // 0.16: Stop on the card: nothing was touched
      // 0.13 CVT.1: a STEP or .3dm this app's own reader refused is tried by the conversion engine before the refusal is shown
      if (step && !addon && !(err && err.code === 'step.err.not_step') && stepBytes && await openCurves(f, stepBytes)) return;   // 0.16 MW.1187: a file of curves only: Heal joins them into closed outlines
      if (!addon && (step || threedm) && !(err && err.code === 'step.err.not_step') && ctx.engineOpen && await ctx.engineOpen(f, { fallback: true })) return;
      if (threedm && raw3dm && err && err.code === 'ccdm.part.none') {   // MW.947: curves only, or surfaces with no mesh: nothing for a body, still exact geometry
        if (await ask({ title: t('app.mesh.title', { name: f.name }), text: t(err.code) + ' ' + t('ccdm.part.exact_note'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], exactButton()] }) === 'exact') await openExact();
        return;
      }
      await getHost({ app: 'partcraft' }).recent.refused(f);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
      const why = (err && err.code ? t(err.code, err.vars) : String(err && err.message ? err.message : err)) + (err?.also ? ' ' + err.also : '');   // MW.953: also = a refused Creo part's tolerances
      await ask({ log: 'error', title: t('app.mesh.cannot_open', { name: f.name }), text: why, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    } finally { ui.busy.hidden = true; }
    const rep = fixed.report, fmt = read.format.toUpperCase();
    const NP = read.nas ? await import('./nas-part.js') : null;
    if (NP) noteTexts = [t('nas.read', { nodes: read.nas.counts.nodes, list: NP.elementList(read.nas.counts) }), ...(Object.keys(read.nas.skipped).length ? [t('nas.skipped', { list: NP.skippedList(read.nas.skipped) })] : [])];
    const makeReport = () => {   // 0.14 MW.391: one report for the file: what was read, what was left out, what is wrong with the result (open-report.js)
      const s = MI.UNITS[choice.units] || 1, o = rep.openAt, zup = choice.up !== 'y';
      const where = o ? (zup ? { x: o[0] * s, y: o[2] * s, z: -o[1] * s } : { x: o[0] * s, y: o[1] * s, z: o[2] * s }) : null;
      const made = OR.reportFromImport({ name: f.name, size: f.size || 0, read, rep, lines: MI.reportLines(rep, read.notes).filter((l) => !((step || brep) && l.key === 'mesh.rep.welded')), extraTexts: NP ? [] : noteTexts, box: [0, 1, 2].map((k) => hi[k] - lo[k]), mmPerUnit: read.unit || step || brep ? s : null, where, t });
      return NP ? NP.addNasReport(made, read.nas, t) : made;
    };
    const named = styles ? styles.solids.filter((x) => x.name).length : 0, tinted = styles && read.step ? read.step.counts.coloured || 0 : 0;
    const lines = [...(healInfo ? HE.healLines(healInfo).map((l) => t(l.key, l.vars)) : []), ...MI.reportLines(rep, read.notes).filter((l) => !((step || brep) && l.key === 'mesh.rep.welded')).map((l) => t(l.key, l.vars)), ...noteTexts, ...(named ? [t('app.step.names_kept', { n: named })] : []), ...(tinted ? [t('app.step.colours_kept', { n: tinted })] : [])];   // a STEP's faces always share their edge points: joining them is no repair
    // the size here, with the units and up axis picked below
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < fixed.positions.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], fixed.positions[i + k]); hi[k] = Math.max(hi[k], fixed.positions[i + k]); }
    const choice = { units: read.unit || 'mm', up: 'z', op: 'add', reference: false };   // reference: 0.14 MW.248, "Import as a reference body"
    const sizeLine = el('li', { dataset: { meshSize: '' } });
    const showSize = () => {
      const s = MI.UNITS[choice.units], d = [0, 1, 2].map((k) => (hi[k] - lo[k]) * s);
      const [x, y, z] = choice.up === 'z' ? [d[0], d[2], d[1]] : d;
      sizeLine.textContent = t('app.mesh.size', { x: ctx.f3(x), y: ctx.f3(y), z: ctx.f3(z) });
    };
    showSize();
    let syncRef = null;   // MW.248: the reference tick follows the operation
    const pickRow = (label, options, key, extra) => {
      const sel = el('select', { className: 'pc-input', 'aria-label': label, dataset: { meshPick: key } }, ...options.map(([v, l]) => el('option', { value: v, selected: v === choice[key] }, l)));
      sel.addEventListener('change', () => { choice[key] = sel.value; showSize(); syncRef?.(); });
      return el('label', { className: 'pc-mesh-row' }, el('span', {}, label), sel, extra || null);
    };
    const adding = canAdd();
    const fromFile = fileMaterial(stepMat, adding);
    const st = read.step;
    // 0.14 MW.248: a tick: the body is shown see-through to design around, and left out of exports, prints, mass and the parts list.
    // It is shown, not modelled (no kernel builds it), so it only makes sense as an added body, not as a cut or an intersect.
    const refBox = el('input', { type: 'checkbox', dataset: { refImport: '1' } });
    refBox.addEventListener('change', () => { choice.reference = refBox.checked; });
    const refNote = el('small', { dataset: { refImportNote: '' } }, t('refbody.import.hint'));
    syncRef = () => {
      const off = choice.op !== 'add';
      refBox.disabled = off; if (off) { refBox.checked = false; choice.reference = false; }
      refNote.textContent = t(off ? 'refbody.import.add_only' : 'refbody.import.hint');
    };
    const refRow = el('label', { className: 'pc-check pc-mesh-row', title: t('refbody.import.hint') }, refBox, t('refbody.import.tick'), refNote);
    const openings = !rep.closed ? (await import('./geom-check-ui.js')).openingsBox(fixed, { el }) : null;   // 0.14 MW.228: a file that does not close lists its openings and draws their rims
    const exactHere = !!read.threedm && read.threedm.cached + read.threedm.ours + read.threedm.curves > 0;   // MW.947
    // 0.16 MW.1187: a STEP file whose faces do not close offers Heal on its exact faces: one joining distance, and only on the person's click
    let healJoin = null;
    if (step && stepBytes && !addon && !healed) {
      HE = await import('./heal-exact.js');
      const can = await HE.healable(new TextDecoder().decode(stepBytes));
      if (can && can.faces > 0 && !can.solids) {
        const jin = el('input', { type: 'text', inputMode: 'decimal', className: 'field-cc', placeholder: t('app.geom.heal.join_auto'), maxLength: 20, dataset: { healExactJoin: '' } });
        healJoin = el('div', { className: 'pc-geom-heal', dataset: { healExact: '' } }, el('h3', { className: 'pc-h' }, t('app.heal.exact.title')), el('p', { className: 'pc-muted' }, t('app.heal.exact.intro')),
          el('label', {}, t('app.geom.heal.join') + ' ', jin), el('p', { className: 'pc-muted' }, t('app.geom.heal.join_note')));
        healJoin.input = jin;
        const HEN = await import('./heal-engines.js'), use = HEN.usable();
        if (use.length > 1) {   // the Engine choice shows only when a second repair engine is there (none today)
          const sel = el('select', { className: 'pc-input', dataset: { healEngine: '' } }, ...use.map((h) => el('option', { value: h.id }, h.label.includes('.') ? t(h.label) : h.label)));
          healJoin.append(el('label', {}, t('app.heal.exact.engine') + ' ', sel)); healJoin.engine = sel;
        }
      }
    }
    const healClick = async () => {   // 0.16 MW.1187: the person pressed Heal in the import box
      const jt = healJoin.input.value.trim().replace(',', '.'), jn = jt === '' ? null : Number(jt);
      if (jn !== null && !(Number.isFinite(jn) && jn > 0 && jn <= 1e5)) { await ask({ title: t('app.heal.exact.title'), text: t('app.geom.heal.join_bad'), buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
      ui.busy.hidden = false; ui.busyText.textContent = t('app.heal.exact.busy', { name: f.name });
      await new Promise((r) => setTimeout(r, 30));
      let hr; try { hr = await HE.healStepFaces(new TextDecoder().decode(stepBytes), { join: jn, engine: healJoin.engine ? healJoin.engine.value : 'own' }); } finally { ui.busy.hidden = true; }
      if (hr.ok && hr.closed) { await importMesh(f, { step: true, healed: { join: jn, engine: healJoin.engine ? healJoin.engine.value : 'own' } }); return; }   // the healed solid goes through the same box as any opened solid
      const msg = hr.ok ? el('div', { dataset: { healResult: 'open' } }, el('p', {}, t('app.heal.exact.stays_open')), el('ul', {}, ...hr.lines.map((l) => el('li', {}, t(l.key, l.vars)))), HE.freeEdgesBox(hr.freeEdges, { el, t }))
        : el('div', { dataset: { healResult: 'refused' } }, el('p', { className: 'pc-note is-bad' }, t('app.heal.exact.refused', { why: t('app.heal.exact.err.' + hr.code, { limit: Number((hr.report?.limit || 0).toPrecision(4)) }) })));
      await ask({ title: t('app.heal.exact.title'), body: msg, wide: true, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    };
    // MW.1534: a file above the measured size says so, with the times measured, and offers a lighter copy (a plain mesh only:
    // a file whose faces keep names, colors or exact surfaces is opened as it is)
    let large = null;
    if (rep.closed && rep.triangles > 100000 && !styles && !fixed.round) { const L = await import('./mesh-large.js'); if (rep.triangles > L.MEASURED.tris) large = { L, ...L.largeRows({ t, el, triangles: rep.triangles }) }; }
    const body = el('div', { className: 'pc-mesh', dataset: { meshImport: '' } },
      st ? el('p', { dataset: { stepFacts: '' } }, t(engineExact ? 'app.step.read_facts_exact' : 'app.step.read_facts', { n: st.counts.solids, solids: st.counts.solids, faces: st.counts.faces, schema: st.schema === 'other' ? 'STEP' : st.schema })) : null,
      fromFile ? el('p', { dataset: { stepMaterial: '' } }, fromFile.line) : null,
      read.threedm ? el('p', { dataset: { threedmFacts: '' } }, t('ccdm.part.facts', { n: read.threedm.objects, cached: read.threedm.cached, ours: read.threedm.ours })) : null,
      exactHere ? el('p', { dataset: { threedmExact: '' } }, t('ccdm.part.exact_note')) : null,
      st && st.counts.instances > st.counts.solids ? el('p', {}, t('app.step.read_placed', { n: st.counts.instances })) : null,
      engineExact ? el('p', { dataset: { engineExactNote: '' } }, t('app.exact.engine_note')) : null,
      el('p', {}, t('app.mesh.facts', { n: rep.triangles, pts: rep.vertices, fmt })),
      el('ul', { className: 'pc-mesh-report', dataset: { meshReport: '' } }, ...(lines.length ? lines : [t('app.mesh.nothing_fixed')]).map((s) => el('li', {}, s))),
      el('p', { className: 'pc-mesh-verdict', dataset: { meshClosed: rep.closed ? '1' : '0' } }, t(rep.closed ? 'app.mesh.closed' : 'app.mesh.not_closed')),
      openings,
      healJoin,
      large ? large.node : null,
      ctx.mode === 'assembly' && (rep.closed || !step) ? el('p', { dataset: { notInAsm: '' } }, t('app.mesh.not_in_asm')) : null,
      rep.closed ? el('div', { className: 'pc-mesh-picks' },
        pickRow(t('app.mesh.units'), Object.keys(MI.UNITS).map((u) => [u, t('app.mesh.unit.' + u)]), 'units', read.unit ? el('small', {}, t('app.mesh.units_from_file')) : null),
        pickRow(t('app.import.up_in_file'), [['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], 'up'),
        adding ? pickRow(t('app.mesh.op'), ['add', 'cut', 'intersect'].map((o) => [o, t('app.mesh.op.' + o)]), 'op') : null,
        refRow,
        el('ul', { className: 'pc-mesh-size' }, sizeLine)) : null);
    // MW.1170: a STEP file that holds an assembly has "Open as" in this box
    const openAs = step && !healed ? await (await import('./step-open-as-ui.js')).openAsSection(f, { hasPart: adding }) : null;
    if (openAs) body.prepend(openAs.node);
    const askBox = async (opts) => {
      const answered = ask(opts);
      openAs?.mount();
      const what = await answered;
      if (!openAs || what === 'cancel') return what;
      openAs.keep();
      if (!openAs.isAssembly()) return what;
      await openAs.open();
      return 'assembly';
    };
    // 2026-12-22 (s-3233): with Exact Solids on, a STEP file's main button is With exact surfaces; the triangle body stays beside it
    const exactFirst = engineExact && step && !!krnAddon();
    const mainOr = exactFirst ? 'pc-btn btn-line btn-xs-cc' : 'pc-btn btn-plot btn-xs-cc is-primary';
    let asScan = false, scanAdd = false;   // MW.1648: an open scan added to the part that is open
    let plateLike = false;   // offered only for a mesh that reads as a flat plate, or nearly (an incomplete or rough scan of one)
    if (!rep.closed && rep.triangles > 8 && rep.triangles < 600000 && !step) {
      const seen = (await import('./plate-read.js')).readPlate({ positions: read.positions, indices: read.indices });
      plateLike = seen.ok || ['half', 'hole_odd', 'outline', 'apart'].includes(seen.why);
    }
    // MW.1648: any mesh that does not close can be kept as a reference to model from, with its units and up axis asked
    const keepOpen = !rep.closed && !step && rep.triangles > 0 && !plateLike;
    if (!rep.closed && !step && rep.triangles > 0) body.append(el('div', { className: 'pc-mesh-picks', dataset: { scanPicks: '' } },
      el('p', { dataset: { scanKeepNote: '' } }, tp('mw1648.keep_note')),
      pickRow(t('app.mesh.units'), Object.keys(MI.UNITS).map((u) => [u, t('app.mesh.unit.' + u)]), 'units', read.unit ? el('small', {}, t('app.mesh.units_from_file')) : null),
      pickRow(t('app.import.up_in_file'), [['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], 'up'),
      el('ul', { className: 'pc-mesh-size' }, sizeLine)));
    if (!rep.closed) {
      const what = await askBox({ title: t('app.mesh.title', { name: f.name }), body, buttons: [['cancel', t('app.btn.close'), mainOr], ...(healJoin ? [['heal', t('app.heal.exact.go'), 'pc-btn btn-line btn-xs-cc']] : []), ...(exactHere || engineExact ? [exactButton(exactFirst)] : []), ...(adding && !step && rep.triangles > 0 ? [['scanadd', tp('mw1648.keep_scan_add'), 'pc-btn btn-line btn-xs-cc']] : []), ...(plateLike ? [['scan', t('plate.open_scan'), 'pc-btn btn-line btn-xs-cc']] : keepOpen ? [['scan', tp('mw1648.keep_scan'), 'pc-btn btn-line btn-xs-cc']] : [])] });   // MW.1524: an open scan of a plate comes in as a reference body to read
      if (what === 'assembly') return;
      if (what === 'heal') { await healClick(); return; }
      if (what === 'exact') { if (engineExact) await openEngineExact(); else await openExact(); return; }
      if (what === 'scan' || what === 'scanadd') { choice.reference = true; asScan = true; scanAdd = what === 'scanadd'; } else { const r0 = makeReport(); if (needsWindow(r0) || NP) await showOpenReport({ ask, el, download, view: ctx.view, status }, r0); return; } }
    const healBtn = healJoin ? [['heal', t('app.heal.exact.go'), 'pc-btn btn-line btn-xs-cc']] : [];
    fixedCloses = true;
    let into = !rep.closed ? (scanAdd ? 'add' : 'new') : await askBox({ title: t('app.mesh.title', { name: f.name }), body, buttons: adding
      ? [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ...healBtn, ...(exactHere || engineExact ? [exactButton(exactFirst)] : []), ['new', t('app.step.new_part'), 'pc-btn btn-line btn-xs-cc'], ['add', t('app.step.add_to_part'), mainOr]]
      : [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ...healBtn, ...(exactHere || engineExact ? [exactButton(exactFirst)] : []), ['new', t('app.mesh.open'), mainOr]] });
    if (into === 'cancel' || into === 'assembly') return;
    if (into === 'heal') { await healClick(); return; }   // 0.16 MW.1187
    if (into === 'exact') {
      if (!engineExact) { await openExact(); return; }
      if ((await openEngineExact()) !== 'tri') return;   // could not be read: the message offered the triangle body, and it was taken
      into = adding ? 'add' : 'new';
    }
    // the lighter copy comes first, while nothing is touched: stopped or failed, it leaves no empty tab and replaces no part
    let kept = asScan ? read : fixed, reducedSaid = '';
    if (large?.reduce() && !asScan) {   // MW.1534: the person ticked "Open with fewer triangles"
      try {
        const r = await large.L.reduceMesh({ t, positions: fixed.positions, indices: fixed.indices });
        reducedSaid = t('app.mesh.reduced', { n: (r.indices.length / 3).toLocaleString(), all: rep.triangles.toLocaleString(), d: ctx.f3(r.moved * (MI.UNITS[choice.units] || 1)) });
        kept = { ...fixed, positions: r.positions, indices: r.indices };
        rep.triangles = r.indices.length / 3; rep.vertices = r.positions.length / 3;
      } catch (err) { status(isStopped(err) ? t('app.open.stopped', { name: f.name }) : String(err?.message || err), true); return; }
    }
    if (into === 'new' && ctx.part.features.length > 0 && !(await confirmDiscard())) return;
    if (ctx.mode === 'sketch') exitSketch();
    if (ctx.mode === 'pick') endPick();
    if (ctx.mode === 'drawing') leaveDrawing();
    if (into === 'new') {
      if (!(await ownTab())) return;
      ctx.part = bornNow(P.newPart(f.name.replace(/\.(stl|obj|3mf|step|stp|brep|3dm|nas|bdf|dat)$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || 'Imported'));   // i18n-ignore: a default part name saved in the file (data)
      hist.clear(); ctx.dirty = false; ctx.sel = null; ctx.pick = null;
      choice.op = 'add';
    }
    const asRef = choice.reference === true && choice.op === 'add';
    const faceNamesRead = step && read.step && choice.units === 'mm' ? fileFaces(read.step.solids) : null;   // MW.1378: kept with a body read as facets
    // FX.1391: a STEP file's solids of analytic faces also come as exact topology, for the exact kernel
    // 0.17: kept only when the exact reading passes its own check and agrees with these triangles (place and volume); the status
    // line says which it was, and why not
    let exactRead = null;
    if (step && read.step && !healInfo && !asRef && rep.closed) {
      // read in slices with the count of faces shown: a file of thousands of faces takes seconds
      const base = t('app.step.reading', { name: f.name });
      ui.busy.hidden = false; ui.busyText.textContent = base;
      try { exactRead = await (await import('./import-topo.js')).stepExactAsync(await f.text(), fixed.positions, fixed.indices, { onProgress: (done, total, phase) => { if (phase === 'faces' && total > 200) ui.busyText.textContent = base + ' ' + done.toLocaleString() + ' / ' + total.toLocaleString(); } }); } finally { ui.busy.hidden = true; }
    }
    const topo = exactRead ? exactRead.topos : null;
    const exactSaid = !exactRead ? '' : topo ? t('app.step.exact_kept', { n: topo.length, pct: Number((100 * (exactRead.rel || 0)).toPrecision(2)) }) : t('app.step.exact_not.' + exactRead.why, exactRead.why === 'volume' ? { exact: ctx.f3(exactRead.exact.volume), tri: ctx.f3(exactRead.triangles.volume) } : {});
    // MW.1549: the file's see-through solids stay see-through; opened as a new part, its number and revision are filled in
    const STB = step && read.step ? await import('./step-batch.js') : null;
    const seeThrough = seeBodies ? await import('./step-batch.js') : null;
    let fileIds = null;
    if (STB && into === 'new' && stepBytes) { try { fileIds = STB.productIds(STB.scanProducts(stepBytes).top, stepBytes); } catch { fileIds = null; } }
    const breathe = () => (kept.indices.length > 900000 ? new Promise((done) => setTimeout(done)) : null);   // MW.1534: a large mesh: the page draws and answers between writing it and building it
    await breathe();
    const meshData = MI.encodeMesh(kept);   // MW.1524: a scan opened to read a plate keeps its own points (repair would close its holes by moving them)
    await breathe();
    const g = commit(t('app.undo.import_mesh'), () => { if (fromFile?.set && !ctx.part.material && choice.op === 'add' && !asRef) ctx.part.material = fromFile.set; if (read.kept && !asRef) ctx.part.print3mfKept = { from: f.name.slice(0, 200), files: read.kept };   /* MW.1359: the slicer's settings stay with the part */ const made = P.addFeature(ctx.part, 'import', { file: f.name.slice(0, 200), mesh: meshData, ...(topo ? { topo, topoKey: P.meshKey(meshData) } : {}), units: choice.units, up: choice.up, op: choice.op, ...(asRef ? { reference: true } : {}), report: rep, ...(faceNamesRead && faceNamesRead.length ? { faceNames: faceNamesRead } : {}), ...(healInfo ? { healExact: healInfo } : {}), ...(read.threedm && read.threedm.userText.length ? { userText: read.threedm.userText } : {}), ...(read.threedm && read.threedm.docText.length ? { docText: read.threedm.docText } : {}), ...(read.threedm && !fixed.report.degenerate && !fixed.report.duplicates && !fixed.report.holesFilled && read.threedm.parts.reduce((n, x) => n + x.tris, 0) === fixed.indices.length / 3 ? { userParts: read.threedm.parts } : {}), ...(styles ? { solids: styles.solids, ...(styles.fcol ? { fcol: styles.fcol } : {}) } : {}) });
      if (STB && choice.units === 'mm' && !asRef) STB.keepOpacity(ctx.part, made, read.step.solids, kept.indices.length / 3, { whole: into === 'new' });   // MW.1549: before the build the commit starts
      if (seeThrough && seeBodies && choice.op === 'add' && !asRef) {   // MW.1761: a triangle count that changed since (fewer triangles, a scan) loses which is which
        const nt = kept.indices.length / 3, sizes = seeBodies.sizes || [nt];
        seeThrough.keepOpacity(ctx.part, made, sizes.map((n, k) => ({ alpha: seeBodies.alphas[k], indices: { length: n * 3 } })), nt, { whole: into === 'new' });
      }
      if (fileIds) fillPartIds(ctx.part, fileIds);
      return made; });
    const openReport = makeReport(); ctx.part.openReport = openReport; ctx.view.setOverlay?.('openreport', null);   // 0.14 MW.391: kept with the part, saved in the file
    ctx.sel = { kind: 'feature', id: g.id };
    ctx.view.setPlanesVisible(false);
    await built();
    renderAll(); ctx.view.view('iso');
    const r = ctx.regen.results.get(g.id);
    let pmiSaid = '';   // MW.952: datums, tolerance frames and dimensions a STEP file stores, put on the faces
    if (stepBytes && !asRef && r?.status === 'ok') {
      try {
        pmiSaid = await (await import('./pmi-ui.js')).importStepPmi({ part: ctx.part, regen: ctx.regen, bytes: stepBytes, solids: read.step.solids, up: choice.up, scale: MI.UNITS[choice.units], report: openReport, t });
      } catch (e) { console.warn('the file\'s tolerances were not read:', e); pmiSaid = t('pmi.err'); }   // i18n-ignore: a developer message
      if (pmiSaid) { ctx.ST?.annot?.refresh(); renderAll(); }
    }
    if (native && !asRef && r?.status === 'ok') {   // MW.953: toleranced dimensions an Inventor or Creo part stores
      try {
        pmiSaid = await (await import('./pmi-ui.js')).importNativePmi({ part: ctx.part, regen: ctx.regen, bytes: f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer()), module: native, report: openReport, t });
      } catch (e) { console.warn('the file\'s tolerances were not read:', e); pmiSaid = t('pmi.err'); }   // i18n-ignore: a developer message
      if (pmiSaid) { ctx.ST?.annot?.refresh(); renderAll(); }
    }
    const flats = ctx.regen.faces ? new Set(ctx.regen.faces.filter((x) => (x.name || '').startsWith(g.id + '.flat:')).map((x) => x.name)).size : 0;
    if (asRef) ctx.scanOffer?.(g.id);   // 0.16 MW.1648: Place a scan, offered once
    if (needsWindow(openReport) || NP) { status(asRef && r?.status === 'ok' ? t('refbody.import.done', { name: f.name }) : t(r?.status === 'ok' ? 'app.mesh.done' : 'app.feature.error', r?.status === 'ok' ? { name: f.name, vol: ctx.f3(ctx.regen.stats?.volume || 0), n: flats } : { name: g.name, error: r?.message || t('app.step.not_built') }), true); ctx.threadFind?.offer(); await showOpenReport({ ask, el, download, view: ctx.view, status }, openReport); return; }   // MW.1427: the threads line first; MW.391: a warning opens the report by itself
    if (asRef && r?.status === 'ok') { status(t('refbody.import.done', { name: f.name }), true); return; }   // shown, not in the solid: no volume to report
    status(r?.status === 'ok' ? t('app.mesh.done', { name: f.name, vol: ctx.f3(ctx.regen.stats?.volume || 0), n: flats }) + (pmiSaid ? ' ' + pmiSaid : '') + (reducedSaid ? ' ' + reducedSaid : '') + (exactSaid ? ' ' + exactSaid : '') : t('app.feature.error', { name: g.name, error: r?.message || t('app.step.not_built') }), true);
    ctx.threadFind?.offer();   // 0.16 MW.1427: a line in the status area when the file holds modelled threads
  }

  return { printDrawing, drawingPdfNow, drawingSheetDwgs, drawingFiles, drawingCompose, oneStepDrawing, openShopDocs, makeShopDocs, enterDrawing, leaveDrawing, drawingRefresh, composeShow, commitDrawing, drawingTool, drawingClick, renderDrawingProps, deleteNote, exportMesh, checkPrint, exportIfc, exportUsd, exportDrawing, checkExport: () => stamp().openCheck(), exportForSw, exportStep, exportIges, exportCad, exportBrep, exportDxf, exportTemplate, exportOutline, exportViewLines, exportSet, importStep, importKicadBoard, importMesh, viewKey: (e) => LUI.key(e) || DDU.stackKey(e) || DDU.ord.key(e) || DIU.key(e) || DV.key(e), drawingEdit: (cmd) => (cmd === 'delete' && /^o\d+$/.test(ctx.drawingState?.sel || '') && DIU.selected().length === 1 ? deleteNote() : DIU.edit(cmd)), drawingNudge: (dx, dy) => DIU.nudge(dx, dy), openAsmDrawing };   // ORS4.13 / ORS4.14
}
