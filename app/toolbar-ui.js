/* SPDX-License-Identifier: Apache-2.0 */
/**
 * toolbar-ui.js: partcraft.js's 7 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountToolbar(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { slotPegStrings } from './slotpeg.js';   // 0.16 MW.1591
import { drawerStrings } from './drawerbox.js';   // 0.16 MW.1596
import { trayStrings } from './tray.js';   // 0.16 MW.1728
import { adapterStrings } from './adapter.js';   // 0.16 MW.1627
import { keepPlates } from './file-info.js';   // 0.16 MW.1490
import { t } from './i18n.js';
import * as C from './clipboard.js';
import * as WS from './workspaces.js';
import * as S from './sketch.js';
import * as P from './part.js';
import { openFrameCheck } from './frame-ui.js';
import { el } from './ui-util.js';
import { exportDeck as ccxExport, importResults as ccxImport } from './nlstudy-ui.js';
import { CMD_METHOD as ARC_CMDS } from './sketch-arcs.js';
import { mountToolClips } from './tool-clips-ui.js';   // MW.1651: a moving picture for every sketch tool
import { CMD_TOOLS as SHAPE_TOOLS, COMMANDS as SHAPE_CMDS, runCommand as runShapeCommand } from './sketch-draw-shapes.js';   // 0.13 ORS4.22, ORS4.23
import { MESH_BUILT } from './kernel.js';
import { BODY_TYPES } from './bodies-ui.js';   // 0.13 ORS4.45
import * as V from './vec.js';
import * as A from './assembly.js';
import { mountMyObjectsPc } from './my-objects-pc.js';   // 0.13 PO.3: My objects
import { faceAxisDir } from './deform-body.js';   // 0.14 MW.288
slotPegStrings();   // 0.16 MW.1591
drawerStrings();   // 0.16 MW.1596
trayStrings();   // 0.16 MW.1728
adapterStrings();   // 0.16 MW.1627

/** 0.15 MW.604: Pin / Add to pinned from a command (Edit menu, a key, the marking menu): says what it did. */
function askPinCmd(ST, status, add) {
  const h = ST.shellKit?.host;
  if (!h || ST.mode !== 'model') { status(t('pc.pin.model_only')); return; }
  const n = h.pinSelection(add);
  status(n ? t('pc.pin.done', { n }) : t('pc.pin.nothing'));
}
export function mountToolbar(ctx) {
  const { ST, ui, hist, asmHist, editor, settings, persistSettings, status, exactOff, editingFeature, rebuild, built, commit, endPick, startSketch, exitSketch, newFeature, bodiesForWrap, btn, syncPlanes, renderAll, updateTools, download, fileBase, confirmDiscard, openNest, ask, focusStage } = ctx;

  // ---------------------------------------------------------------- toolbar
  const SKETCH_TOOLS = { 'tool-line': 'line', 'tool-rect': 'rect', 'tool-circle': 'circle', 'tool-arc': 'arc', 'tool-point': 'point', 'tool-centerline': 'centerline', 'tool-fillet': 'fillet', 'tool-dimension': 'dimension',
    'tool-spline': 'spline', 'tool-cspline': 'cspline', 'tool-project': 'project', 'tool-intersect': 'intersect', 'tool-outline': 'outline', 'tool-swept': 'swept', 'tool-trim': 'trim', 'tool-extend': 'extend', 'tool-offset': 'offset', 'tool-mirror': 'mirror', 'tool-polygon': 'polygon', 'tool-slot': 'slot', 'tool-lpattern': 'lpattern', 'tool-cpattern': 'cpattern',
    'tool-ellipse': 'ellipse', 'tool-ellipse-box': 'ellipse2', 'tool-ellipse-arc': 'earc', 'tool-tangent-arc': 'tarc', 'tool-conic': 'conic', 'tool-ppattern': 'ppattern', 'tool-text': 'text', 'tool-freehand': 'freehand', 'tool-blend': 'blend', 'tool-surface-line': 'surfline',   // 0.13 MW.7: text   // ORS4.20
    ...SHAPE_TOOLS };   // 0.13 ORS4.22: centre / three-point / rounded rectangles, more circles, polygons, slots, chamfers, endless lines

  /** Edit commands: enabled by context; a disabled one says why in its title. */
  const EDIT_CMDS = ['copy', 'cut', 'paste', 'paste-in-place', 'duplicate', 'delete', 'select-all', 'select-none'];
  function applyEditState() {
    const st = editState();
    for (const b of ui.tools.querySelectorAll('[data-cmd]')) {
      const c = b.dataset.cmd;
      if (!EDIT_CMDS.includes(c)) continue;
      if (b.dataset.baseTitle === undefined) b.dataset.baseTitle = b.getAttribute('title') || '';
      const s0 = st[c];
      b.disabled = !s0.ok;
      const base = b.dataset.baseTitle;
      const ttl = s0.ok ? base : (base ? base + ' — ' : '') + s0.why;
      if (ttl) b.setAttribute('title', ttl); else b.removeAttribute('title');
    }
  }
  function editState() {
    const yes = { ok: true, why: '' }, no = (why) => ({ ok: false, why });
    const all = (v) => Object.fromEntries(EDIT_CMDS.map((c) => [c, v]));
    if (!ST.M && !ST.useExact) return all(no(t('app.edit.loading')));
    const clipWord = ST.clip ? C.describeClip(ST.clip) : '';
    if (ST.ws !== WS.DESIGN) return { ...all(no(t('app.edit.other_ws', { ws: ST.ws.label }))), ...(ctx.wsCall('editState', ctx.host) || {}) };
    if (ST.mode === 'pick') return all(no(t('app.edit.picking')));
    if (ST.mode === 'drawing' || ST.asmDraw?.active) {   // ORS4.13: sheet things copy, cut, paste and duplicate
      const s = ST.drawingState?.sel, can = s ? yes : no(t('app.edit.select_note'));
      return {
        copy: can, cut: can, duplicate: can, delete: can,
        paste: yes, 'paste-in-place': yes, 'select-all': yes,
        'select-none': s ? yes : no(t('app.edit.nothing_selected')),
      };
    }
    if (ST.mode === 'sketch') {
      const sk = editingFeature()?.sketch;
      const ents = sk ? [...editor.sel].filter((id) => id !== S.ORIGIN && sk.entities.some((e) => e.id === id)) : [];
      const any = [...editor.sel].some((id) => id !== S.ORIGIN);
      const can = ents.length ? yes : no(t('app.edit.select_geometry'));
      const paste = ST.clip?.kind === 'sketch' ? yes : ST.clip ? no(t(ST.clip.kind === 'instance' ? 'app.edit.clip_part_to_asm' : 'app.edit.clip_features_exit_sketch', { what: clipWord })) : no(t('app.edit.nothing_to_paste_sketch'));
      return {
        copy: sk?.texts?.some((x) => editor.sel.has(x.id)) ? yes : can, cut: can, duplicate: can, paste: yes, 'paste-in-place': paste,   // MW.1555: a text alone can be copied; MW.1322: Paste also looks for a drawing's copy
        delete: any ? yes : no(t('app.edit.select_geometry_any')),
        'select-all': sk?.entities.length ? yes : no(t('app.edit.sketch_empty')),
        'select-none': editor.sel.size || editor.tool !== 'select' ? yes : no(t('app.edit.nothing_selected')),
      };
    }
    if (ST.mode === 'assembly') {
      const inst = ST.asmSel?.kind === 'inst';
      const can = inst ? yes : no(ST.asmSel ? t('app.edit.joint_no_copy') : t('app.edit.select_part'));
      const paste = ST.clip?.kind === 'instance' ? yes : ST.clip ? no(t(ST.clip.kind === 'sketch' ? 'app.edit.clip_sketch_to_sketch' : 'app.edit.clip_features_to_part', { what: clipWord })) : no(t('app.edit.nothing_to_paste_part'));
      return {
        copy: can, duplicate: can, paste, 'paste-in-place': paste,
        cut: !inst ? can : ST.asm.instances.length > 1 ? yes : no(t('app.edit.asm_keeps_one')),
        delete: ST.asmSel ? yes : no(t('app.edit.select_part_or_joint')),
        'select-all': no(t('app.edit.parts_one_at_a_time')),
        'select-none': ST.asmSel || ST.jointPick ? yes : no(t('app.edit.nothing_selected')),
      };
    }
    if (ST.sel?.kind === 'imported' && ctx.imported.sketch()) {   // a sketch of an opened file's history: Copy only
      const pick = no(t('app.edit.select_step'));
      return { copy: yes, cut: pick, duplicate: pick, delete: pick, paste: pick, 'paste-in-place': pick, 'select-all': no(t('app.edit.history_one_at_a_time')), 'select-none': yes };
    }
    const f = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
    const many = f && ST.hsel?.length > 1 && ST.hsel.includes(f.id) ? ST.hsel.map((id) => P.featureById(ST.part, id)).filter(Boolean) : f ? [f] : [];   // ORS4.35: a group of steps
    const odd = many.find((g) => !C.COPYABLE.has(g.type));
    const can = !f ? no(t('app.edit.select_step')) : odd ? no(t('app.edit.not_copyable_step', { name: odd.name })) : yes;
    const paste = ST.clip?.kind === 'features' ? yes : ST.clip ? no(t(ST.clip.kind === 'sketch' ? 'app.edit.clip_sketch_open_first' : 'app.edit.clip_part_to_asm', { what: clipWord })) : no(t('app.edit.nothing_to_paste_feature'));
    return {
      copy: can, cut: can, duplicate: can, paste, 'paste-in-place': paste,
      delete: f ? yes : no(t('app.edit.select_feature')),
      'select-all': no(t('app.edit.history_one_at_a_time')),
      'select-none': ST.sel || ST.pick || ST.multi.length || ST.pendingSketch ? yes : no(t('app.edit.nothing_selected')),
    };
  }

  /** run(cmd)'s commands (the toolbar's data-cmd buttons, the menus, the keys, the shell's palette): command -> what it does, each entry the body
   *  of its old `if (cmd === …)` / `case` unchanged (PERF.78, perf-finish-11 r2; was a 100-line function, cyclomatic count 143).
   *  RUN_FIRST is looked up before the mode guards (as the if-chain was), RUN_CMDS after them (as the switch was). */
  const RUN_FIRST = {
    'export-pptx': () => ST.pptx?.open(),   // MW.1661: a part or an assembly (pptx-ui.js)
    'view-save': () => ST.namedViews?.save(),   // 0.14 MW.160
    'view-panel': () => ST.namedViews?.panel.toggle(),   // 0.16 MW.1132
    'view-save-file': () => ST.namedViews?.saveFile(),
    'view-load-file': () => ST.namedViews?.loadFile(),
    'view-copy-from': () => ST.namedViews?.copyFrom(),
    'view-look-persp': () => ctx.viewLook('persp'),   // 0.17 ORS4.33
    'view-look-floor': () => ctx.viewLook('floor'),
    'view-look-shadow': () => ctx.viewLook('shadow'),
    'view-look-axes': () => ctx.viewLook('axes'),
    'view-look-refs': () => ctx.viewLook('refs'),
    'view-spin': () => ctx.viewLook('turn'),
    'view-split': () => ctx.splitViews(),
    'view-tangent-edges': () => ctx.tangentEdges(),   // MW.1545
    'view-quick-measure': () => ctx.quickMeasure(),   // 0.16 MW.1574
    'view-sketch-preview': () => ST.skView.togglePreview(),   // 0.16 MW.1594
    'view-sketch-present': () => ST.skView.togglePresent(),
    'view-undo-sizes': () => ST.usage?.open(),   // 0.16 MW.1593: the undo steps with their sizes
    'view-style-shaded': () => ctx.displayStyle('shaded'),   // 0.16 ORS4.33
    'view-style-plain': () => ctx.displayStyle('plain'),
    'view-style-hidden': () => ctx.displayStyle('hidden'),
    'view-style-wire': () => ctx.displayStyle('wire'),
    'view-style-see': () => ctx.displayStyle('see'),
    'view-home': () => ST.homeView?.go(),   // MW.664
    'view-home-set': () => ST.homeView?.set(),
    'view-home-reset': () => ST.homeView?.reset(),
    'view-roll-left': () => ST.homeView?.roll(-1),
    'view-roll-right': () => ST.homeView?.roll(1),
    // MW.1692: one fine step (a click; the keys also hold, input-ui.js)
    'view-turn-left': () => ST.fineTurn?.start('left'),
    'view-turn-right': () => ST.fineTurn?.start('right'),
    'view-turn-up': () => ST.fineTurn?.start('up'),
    'view-turn-down': () => ST.fineTurn?.start('down'),
    'view-level': () => ST.homeView?.level(),
    'view-hold': () => ST.viewHold?.hold(),   // 0.16 MW.1249
    'view-release': () => ST.viewHold?.release(),
    ...Object.fromEntries([1, 2, 3, 4].map((n) => ['view-saved-' + n, () => ST.namedViews?.goIndex(n - 1)])),
    'view-sketch-steps': () => { settings.sketchSteps = !settings.sketchSteps; persistSettings(); updateTools(); status(t(settings.sketchSteps ? 'sksteps.on' : 'sksteps.off')); },   // MW.1449
    'view-planes': () => { settings.planes = !settings.planes; persistSettings(); syncPlanes(); updateTools(); status(t(settings.planes ? 'app.planes.shown' : 'app.planes.hidden')); },
    'view-section': () => { ST.section.toggle(); updateTools(); },
    'view-refpics': () => { if (ST.mode === 'drawing' || ST.mode === 'assembly') { status(t('refpic.err.design'), true); return; } ST.refpics?.toggle(); },   // 0.14 MW.206
    'export-robot': () => { if (ST.mode === 'assembly') ST.asmLinks.robotDialog(); },   // ORS4.6: asm-sub-ui.js
    'view-light': () => { settings.lightDisplay = !settings.lightDisplay; persistSettings(); ST.view.setLod(settings.lightDisplay ? 'light' : 'auto'); updateTools(); status(t(settings.lightDisplay ? 'asm.light.on' : 'asm.light.off')); },
    'view-draft': () => { ST.draft.toggle('draft'); updateTools(); },
    'view-zebra': () => { ST.draft.toggle('zebra'); updateTools(); },
    'view-curvature': () => { ST.draft.toggle('curvature'); updateTools(); },
    'view-symmetry': () => { ST.draft.toggle('symmetry'); updateTools(); },
    'view-facekinds': () => { ST.draft.toggle('kind'); updateTools(); },   // MW.1759
    'view-hairs': () => { ST.hairs.toggle(); updateTools(); },   // 0.14 MW.528
    'view-continuity': () => { ST.continuity.toggle(); updateTools(); },   // 0.15 MW.641
    'view-measure': () => { if (ST.mode === 'sketch' || ST.mode === 'drawing') { status(t('app.measure.model_only')); return; } ST.measure.toggle(); updateTools(); },
    'view-frame-check': () => { if (ST.mode === 'sketch' || ST.mode === 'drawing') { status(t('pcframe.model_only')); return; } return openFrameCheck({ part: ST.part, results: ST.regen?.results, ask, el, btn, status, download, fileBase }); },
    'view-note': () => { if (ST.mode !== 'model' && ST.mode !== 'assembly' && ST.mode !== 'sketch') { status(t('ui.notes.model_only')); return; } ST.notes.toggleCommand(); updateTools(); },   // 0.13 MW.65
    'view-datum': () => { ST.annot.startTool('datum'); updateTools(); },   // 0.14 MW.405
    'view-tolframe': () => { ST.annot.startTool('fcf'); updateTools(); },
    'view-sizenote': () => { ST.annot.startTool('size'); updateTools(); },
    'view-dimension': () => { ST.annot.startTool('dim'); updateTools(); },   // 0.14 MW.456
    'view-ordinate': () => { ST.annot.startTool('ord'); updateTools(); },
    'view-annots': () => { if (ST.mode !== 'model') { status(t('ui.annot.model_only')); return; } ST.annot.toggleShow(); updateTools(); },
    'view-holes': () => { if (ST.mode !== 'model') { status(t('holes.model_only')); return; } ST.holes.togglePanel(); updateTools(); },
    'view-threadfind': () => { if (ST.mode !== 'model') { status(t('threadfind.model_only')); return; } ST.threadFind.togglePanel(); updateTools(); },   // 0.16 MW.1427
    'view-checks': () => { if (ST.mode !== 'model') { status(t('ui.checks.model_only')); return; } ST.checks.togglePanel(); updateTools(); },   // 0.14 MW.397
    'view-notes': () => { if (ST.mode !== 'model' && ST.mode !== 'assembly' && ST.mode !== 'sketch') { status(t('ui.notes.model_only')); return; } ST.notes.togglePanel(); updateTools(); },
    'view-conversation': () => { if (ST.mode !== 'model' && ST.mode !== 'sketch' && ST.mode !== 'assembly' /* MW.1448 */) { status(t('talk.open_first')); return; } ST.talk.togglePanel(); },   // 0.16 MW.1447
    'view-sign-files': () => ST.signFile.open(),   // 0.16 MW.1445: Sign and check files
    'view-compare': () => {   // 0.14 MW.147: one view tool at a time
      if (!ST.compare.active && ST.ws === WS.DESIGN && ST.mode === 'model') { ST.measure?.stop(); ST.section?.stop(); ST.draft?.stop(); }
      ST.compare.toggle(); updateTools();
    },
    'view-mass': () => { if (ST.mode === 'sketch' || ST.mode === 'drawing') { status(t('app.measure.mass_model_only')); return; } ST.measure.mass(); updateTools(); },
    'export-print': () => ctx.checkPrint(),
    'export-geom': async () => { const GU = await import('./geom-check-ui.js'); return GU.openCheckGeometry({ ST, settings, persistSettings, status, built, ask, el, commit, exactOff, showSurfaces: () => { if (ST.ws.id !== 'surfaces') ctx.setWorkspace('surfaces'); },
      surfaceJoin: async (doc, label) => { if (ST.ws.id !== 'surfaces' && !ctx.setWorkspace('surfaces')) return false; (await import('./surfaces-pc.js')).replaceDoc(ctx.host, doc, label); return true; } }); },   // 0.14 MW.228: Check geometry
    'export-make-machining': () => ST.makeCheck.open('machining'),   // 0.14 MW.361
    'export-make-molding': () => ST.makeCheck.open('molding'),
    'export-nest': () => openNest(),
    'export-sheets': () => ctx.openSheets(),
    'export-ccx': () => ccxExport(ctx.host),
    'export-scaled': (cmd) => ctx.printExport(cmd),
    'export-split': (cmd) => ctx.printExport(cmd),
    'export-colorsplit': (cmd) => ctx.printExport(cmd),   // 0.16 MW.1426
    'export-cut-threads': () => ST.threadExport?.open(),   // cosmetic threads cut in the exported file only
    'export-on-save': () => ST.exportOnSave?.open(),   // 0.14 MW.590
    'sketch-magnet': async () => {   // 0.8 SG.7+: Sketch › Magnet study… (magnet-study-ui.js on physics_PART_3's magnetSolve)
      if (ST.mode === 'assembly') { status(t('study.mag.ui.no_sketch'), true); return; }
      if (ST.mode === 'sketch') exitSketch();
      const MU = await import('./magnet-study-ui.js');
      return MU.openMagnetDialog({ ask, el, status, part: () => ST.part, computeWorker: (mods, o) => ctx.host.computeWorker(mods, o), refreshProblems: () => ST.problemsSync?.(), download });
    },
    'sketch-estatic': async () => {   // 0.14 MW.429: Sketch › Electrostatic study… (estatic-study-ui.js on estatic2d.js through phys-worker.js estaticSolve)
      if (ST.mode === 'assembly') { status(t('study.mag.ui.no_sketch'), true); return; }
      if (ST.mode === 'sketch') exitSketch();
      const EU = await import('./estatic-study-ui.js');
      return EU.openEstaticDialog({ ask, el, status, part: () => ST.part, computeWorker: (mods, o) => ctx.host.computeWorker(mods, o), refreshProblems: () => ST.problemsSync?.(), download, setStudy: (v, label) => ctx.host.setStudy('estatic', v, label) });
    },
    'sketch-photo': async () => {   // 0.8 EG.38: Sketch › From a photo… (photo-sketch-ui.js on part_PART_2's photo-sketch.js)
      if (ST.mode === 'assembly') { status(t('pexp.part_only'), true); return; }
      if (ST.mode === 'sketch') exitSketch();
      const PU = await import('./photo-sketch-ui.js');
      return PU.openPhotoDialog({ ask, el, status, commit, part: () => ST.part, addFeature: (p, type, props) => P.addFeature(p, type, props), built });
    },
    'import-frd': () => { if (ST.ws.id !== 'simulation' && !ctx.setWorkspace('simulation')) return; return ccxImport(ctx.host); },
    'export-laser': () => ctx.openLaser(),
  };
  const myObjects = mountMyObjectsPc(ctx);   // mounted when first opened
  const RUN_CMDS = {
    'my-objects': () => myObjects().open(),   // 0.13 PO.3
    'deleted-items': () => ctx.deletedItems.open(),   // 0.14 MW.295
    'rebuild-all': () => ctx.rebuildEverything(),   // 0.16 ORS4.35
    'history-play': () => ctx.historyPlay.toggle(),
    'body-copy': () => ST.fixedBody.copy(),   // 0.15 MW.743
    'body-paste': () => ST.fixedBody.paste(),
    'body-link': () => ST.bodyLinks.link(),   // MW.1451
    'body-save-part': () => ST.fixedBody.savePart(),
    'drop-history': () => ST.fixedBody.dropHistory(),
    'restore-points': () => ST.restore?.open(),   // 0.14 MW.357
    'revert-saved': () => ST.restore?.revert(),   // 0.14 MW.357
    'link-save-back': () => ST.bimLink?.saveBack(),   // 0.10 SU.1814
    'new': () => (ST.designKind ? ST.designKind.onNew(ctx.newPart) : ctx.newPart()),   // 0.15 MW.392: then Part, Assembly or both
    'design-kind': () => ST.designKind?.openDialog(),
    'close': () => (ST.tabs?.on() ? ST.tabs.close() : ctx.newPart(true)),   // MW.1209: with several files open, Close closes the tab in front;   // 0.12 FX.666 (m-1711): close = back to an empty part (asks about unsaved changes)
    'std-part': () => ctx.openStandardPart(),
    'code-part': () => ctx.openPartFromCode(),   // 0.14 MW.454
    'documents': () => ctx.openVault(),   // 0.8 SU.1058 (vault-08)
    'open-link': () => ST.openLink?.openAddress(),   // 0.14 MW.292
    'open-report': async () => { const r = ST.part?.openReport; if (!r) { status(t('openreport.none'), true); return; } const { showOpenReport } = await import('./open-report-ui.js'); await showOpenReport({ ask, el, download, view: ST.view, status }, r); },   // 0.14 MW.391
    'open-many-step': () => ctx.openManySteps(),   // SU.615
    'several-files': () => ctx.openSeveralFiles(),   // MW.382
    'open': async () => { if (await confirmDiscard()) { const got = await ctx.fileHost.openFile({ multiple: true, types: [{ description: 'PartCraft, .sc and .solidcraft designs, STEP, BREP, STL, OBJ, 3MF, 3DM, FreeCAD, SolidWorks, IGES, USD, Fusion, Inventor, CATIA, NX, Creo, ACIS, Solid Edge, Creo View, eDrawings, DWG, DXF and more', extensions: ['.json', '.step', '.stp', '.brep', '.stl', '.obj', '.3mf', '.3dm', '.fcstd', '.sldprt', '.sldasm', '.sc', '.solidcraft', '.igs', '.iges', '.usd', '.usda', '.usdc', '.usdz', '.f3d', '.f3z', '.ipt', '.iam', '.catpart', '.prt', '.ics', '.sat', '.sab', '.smt', '.smb', '.ad_prt', '.par', '.psm', '.asm', '.pvz', '.eprt', '.easm', '.dwg', '.dxf'] }] }); if (got.length > 1) await ctx.openList(got); else await ctx.openFromHost(got[0]); } },   // MW.1556: several files, a tab each   // i18n-ignore: a file type label the OS shows; ORS4.5: .fcstd; ORS4.17: .sldprt, .sldasm
    'open-no-points': () => ctx.openWithoutPoints(),   // 0.15 MW.731
    'save': () => ctx.savePart(),
    'save-older': () => ctx.saveOlder(),   // 0.11 DC.27
    'save-package': () => ctx.openPackage(),   // 0.14 MW.224 (package-ui.js)
    'export-stl': () => ctx.exportMesh('stl'),
    'export-3mf': () => ctx.exportMesh('3mf'),
    'export-asm-print': async () => {   // 0.13 MW.62: in an assembly asm-ui.js answers first; 0.14 MW.215: a part with several bodies saves one file per body
      if (ST.mode === 'sketch') exitSketch();
      await built();
      const regen = ST.regen, B = await import('./bodies.js');
      // 0.14 MW.248: reference bodies are left out (asked, with Include this time); hidden bodies follow the part's own export setting
      const R = await import('./refbody-ui.js'), choice = await R.askReference({ ask, el }, regen ? B.exportBodies(ST.part, regen).reference : 0);
      if (!choice) return;
      const out = regen ? B.exportBodies(ST.part, regen, choice) : { skip: [], reference: 0 };
      const left = new Set(out.skip);
      const ways = (await import('./print-bodies.js')).bodyWays(ST.part), shared = ST.part.print?.down || [0, -1, 0];   // MW.1437: with a way of its own for any body, each is turned and set on the bed
      const bodies = (regen?.faceBody ? regen.bodies || [] : []).filter((b) => !left.has(b.id))
        .map((b) => ({ name: B.bodyLabel(ST.part, b.id), color: b.colour || null, mesh: B.bodyMesh(regen, b.id), down: ways ? ways[b.id] || shared : null })).filter((b) => b.mesh);
      if (bodies.length < (choice.includeReference || !out.reference ? 2 : 1)) { status(t('mw215.need_asm_or_bodies')); return; }
      const PUI = await import('./asm-print-ui.js');
      await PUI.openBodiesForPrinting({ el, ask, status, download }, { baseName: fileBase(), bodies, left: out.hidden || 0, reference: out.reference });
    },
    'export-print-copies': async () => {   // 0.16 MW.1113: the part (all shown bodies as one piece) on a plate, as many times as fit; an assembly does not take it
      if (ST.mode === 'sketch') exitSketch();
      await built();
      const regen = ST.regen, B = await import('./bodies.js');
      const R = await import('./refbody-ui.js'), choice = await R.askReference({ ask, el }, regen ? B.exportBodies(ST.part, regen).reference : 0);
      if (!choice) return;
      const out = regen ? B.exportBodies(ST.part, regen, choice) : { skip: [] }, left = new Set(out.skip);
      const parts = (regen?.faceBody ? regen.bodies || [] : []).filter((b) => !left.has(b.id)).map((b) => B.bodyMesh(regen, b.id)).filter((m) => m && m.indices?.length);
      let mesh = parts.length ? null : regen?.mesh;
      if (parts.length) { const pos = [], idx = []; let o = 0; for (const m of parts) { for (const v of m.positions) pos.push(v); for (const i of m.indices) idx.push(i + o); o += m.positions.length / 3; } mesh = { positions: new Float32Array(pos), indices: new Uint32Array(idx) }; }
      if (!mesh?.indices?.length) { status(t('mw1113.nothing')); return; }
      // MW.1437: bodies with ways of their own are laid side by side, each its way; that group is what is copied
      let pieces = null;
      const PB = await import('./print-bodies.js'), ways = PB.bodyWays(ST.part);
      if (ways && regen?.faceBody) {
        const all = out.skip.length ? B.exportBodies(ST.part, regen, choice).mesh : regen.mesh;
        const laid = PB.arrangeBodies(all, regen.faceBody, { ways, partDown: ST.part.print?.down || null });
        if (laid) { mesh = laid.mesh; pieces = laid.groups.map((g) => ({ name: B.bodyLabel(ST.part, g.id), tris: g.tris })); }
      }
      const [UI, LM] = await Promise.all([import('./print-copies-ui.js'), import('./print-lists.js')]), name = ST.part.name || fileBase();
      const own = LM.cleanPrinter(ST.part.printChoice?.printer);
      for (let go = true; go;) {
        go = false;
        const keep = (n) => { if (ST.part.print?.plates !== n) commit(t('mw1490.undo.plates'), () => keepPlates(ST.part, n)); };   // 0.16 MW.1490
        const r = await UI.openPrintCopies({ el, ask, status, download, keep }, { baseName: fileBase(), name, mesh, printer: own, key: name, down: pieces ? [0, -1, 0] : ST.part.print?.down || null, pieces });
        if (r?.pick) {   // the window is modal: it closes, one click on a face of the part, then it opens again
          status(t('mw1113.pick_prompt', { name }), true);
          const normal = await new Promise((done) => {
            const esc = (e) => { if (e.key === 'Escape' && ST.printCopiesPick) { e.preventDefault(); /* else the same key press closes the window that comes back */ ST.printCopiesPick = null; done(null); } };
            ST.printCopiesPick = { done: (n) => { document.removeEventListener('keydown', esc, true); done(n); } };
            document.addEventListener('keydown', esc, true);
          });
          if (normal) UI.setDown(normal);
          go = true;
        }
      }
    },
    'export-print-overview': async () => {   // 0.15 MW.758: the bodies of a part (an assembly answers in asm-ui.js)
      if (ST.mode === 'sketch') exitSketch();
      await built();
      const regen = ST.regen, B = await import('./bodies.js');
      const R = await import('./refbody-ui.js'), choice = await R.askReference({ ask, el }, regen ? B.exportBodies(ST.part, regen).reference : 0);
      if (!choice) return;
      const out = regen ? B.exportBodies(ST.part, regen, choice) : { skip: [] }, left = new Set(out.skip);
      let bodies = (regen?.faceBody ? regen.bodies || [] : []).filter((b) => !left.has(b.id))
        .map((b) => ({ id: b.id, name: B.bodyLabel(ST.part, b.id), color: b.colour || null, mesh: B.bodyMesh(regen, b.id) })).filter((b) => b.mesh);
      if (!bodies.length && !regen?.faceBody && regen?.mesh) bodies = [{ id: 'part', name: ST.part.name || fileBase(), color: null, mesh: regen.mesh }];
      const [UI, O] = await Promise.all([import('./print-overview-ui.js'), import('./print-overview.js')]);
      const kept = ST.part.printChoice || null;
      // 0.15 MW.798: a body whose own material is a plastic of the print materials prints in that one
      const [{ ownMaterial }, { loadLists }] = await Promise.all([import('./body-material.js'), import('./print-lists.js')]);
      for (const b of bodies) { const own = ownMaterial(ST.part, b.id), m = own && O.filamentNamed(own.name, loadLists().materials); if (m) b.material = m; }
      await UI.openPrintOverview({ el, ask, status, download }, { baseName: fileBase(), mode: 'part', choice: kept, entries: () => O.bodyEntries(bodies, kept).map((e) => ({ ...e, down: e.down || ST.part.print?.bodies?.[e.key]?.down || ST.part.print?.down || null })) });
    },
    'export-flat-dxf': async () => {   // 0.14 MW.343: the part itself (an assembly answers in asm-ui.js)
      if (ST.mode === 'sketch') exitSketch();
      await built();
      if (!ST.regen?.mesh) { status(t('mw343.nothing')); return; }
      const FU = await import('./flat-parts-ui.js');
      // 0.15 MW.753: a part with Tab and slot joints is one solid here, so its plates are taken apart again, one drawing each
      let entries = [{ name: ST.part.name || fileBase(), count: 1, build: ST.regen, material: ST.part.material?.name || '' }];
      if (ST.M && ST.part.features.some((f) => f.type === 'tabslot' && ST.regen.results.get(f.id)?.status === 'ok')) {
        const TS = await import('./tab-slot-export.js');
        const plates = TS.plateEntries(ST.M, ST.part, ST.regen);
        if (plates.length) entries = plates;
      }
      await FU.openFlatParts({ el, ask, status, download }, { baseName: fileBase(), entries });
    },
    'export-asm-pack': async () => {   // 0.14 MW.442: the bodies of a part arranged in a box (an assembly answers in asm-ui.js)
      if (ST.mode === 'sketch') exitSketch();
      await built();
      const regen = ST.regen, B = await import('./bodies.js'), out = regen ? B.exportBodies(ST.part, regen) : { skip: [] }, left = new Set(out.skip);
      const bodies = (regen?.faceBody ? regen.bodies || [] : []).filter((b) => !left.has(b.id)).map((b) => ({ name: B.bodyLabel(ST.part, b.id), color: b.colour || null, mesh: B.bodyMesh(regen, b.id) })).filter((b) => b.mesh);
      if (bodies.length < 2) { status(t('mw215.need_asm_or_bodies')); return; }
      const PK = await import('./asm-pack-ui.js');
      await PK.openPackInVolume({ el, ask, status, download, bed: () => settings.bed || null }, { baseName: fileBase(), entries: PK.bodyEntries(bodies) });
    },
    'export-fbx': () => ctx.exportMesh('fbx'),   // 0.13 ORS5.2 (fbx-partcraft.js over lib/fbx)
    'export-obj': () => ctx.exportMesh('obj'), 'export-glb': () => ctx.exportMesh('glb'), 'export-gltf': () => ctx.exportMesh('gltf'), 'export-ply': () => ctx.exportMesh('ply'), 'export-wrl': () => ctx.exportMesh('wrl'), 'export-amf': () => ctx.exportMesh('amf'), 'export-scad': () => ctx.exportMesh('scad'),   // 0.16 MW.1087
     'export-bdf': () => ctx.exportMesh('bdf'),   // 0.14 MW.169 (export-mesh.js)
    'export-ifc': () => ctx.exportIfc(),
    'export-usd': () => ctx.exportUsd(),   // 0.7 XF.8 (session usd)
    'export-brep': () => ctx.exportBrep(),   // 0.13 MW.3 (brep-file/write.js)
    'export-step': () => ctx.exportStep('AP242'),
    'export-iges': () => ctx.exportIges(),   // 0.14 CVT.1 (engine-export.js)
    'export-fcstd': () => ctx.exportCad('fcstd'), 'export-sldprt': () => ctx.exportCad('sldprt'), 'export-f3d': () => ctx.exportCad('f3d'),   // 0.14 CVT.1: new files from this part
    'export-3dm': () => ctx.exportCad('rhino'), 'export-usd-exact': () => ctx.exportCad('usd'),
    'export-original': async () => (await import('./convert/original.js')).saveOriginal({ t, app: 'PartCraft', download, say: (x) => status(x, true) }),   // 0.14 CVT.1: the opened file, byte for byte
    'export-ifc-engine': async () => (await import('./engine-export.js')).writeEngineIfc({ part: ST.part, status, ask, download }),   // 0.14 CVT.1
    'export-step214': () => ctx.exportStep('AP214'),
    'export-step203': () => ctx.exportStep('AP203'),
    'export-step-faceted': () => ctx.exportMesh('step'),
    'export-step214-faceted': () => ctx.exportMesh('step214'),
    'export-step203-faceted': () => ctx.exportMesh('step203'),
    'export-sw-step': () => ctx.exportForSw(false),
    'export-sw-macro': () => ctx.exportForSw(true),
    'fillet': () => newFeature('fillet', {}),
    'chamfer': () => newFeature('chamfer', {}),
    'shell': () => newFeature('shell', {}),
    'defeature': () => newFeature('defeature', {}),   // 0.13 MW.14
    'reblend': () => newFeature('reblend', {}),   // 0.16 MW.1353
    'cornerrelief': () => newFeature('cornerrelief', {}),   // 0.13 MW.19
    'boxlid-sizes': () => newFeature('boxlid', { mode: 'sizes' }),   // 0.13 MW.21
    'boxlid-opening': () => newFeature('boxlid', { mode: 'opening' }),
    'cutter': () => newFeature('cutter', {}),   // 0.13 MW.56
    'keep-place-hardware': () => ST.keep?.toggle('hardware'),   // 0.15 MW.468
    'hardware-standoff': () => newFeature('hardware', { kind: 'standoff' }),   // 0.13 MW.30
    'hardware-clip': () => newFeature('hardware', { kind: 'clip' }),
    'hardware-hinge': () => newFeature('hardware', { kind: 'hinge' }),
    'hardware-knob': () => newFeature('hardware', { kind: 'knob' }),   // 0.13 MW.91
    'hardware-bracket': () => newFeature('hardware', { kind: 'bracket' }),   // 0.13 MW.92
    'hardware-hook': () => newFeature('hardware', { kind: 'hook' }),   // 0.13 MW.93
    'hardware-bearing': () => newFeature('hardware', { kind: 'bearing' }),   // 0.14 MW.138
    'hardware-plainbearing': () => newFeature('hardware', { kind: 'plainbearing' }),   // 0.16 MW.1271
    'hardware-pulley': () => newFeature('hardware', { kind: 'pulley' }),   // 0.15 MW.774
    'hardware-spline': () => newFeature('hardware', { kind: 'spline' }),
    'hardware-cableclip': () => newFeature('hardware', { kind: 'cableclip' }),   // 0.14 MW.187
    'hardware-magnetpocket': () => newFeature('hardware', { kind: 'magnetpocket' }),
    'hardware-nfcpocket': () => newFeature('hardware', { kind: 'nfcpocket' }),   // 0.15 MW.671
    'hardware-spring': () => newFeature('hardware', { kind: 'spring' }),   // 0.15 MW.677
    'hardware-honeypanel': () => newFeature('hardware', { kind: 'honeypanel' }),
    'hardware-openbox': () => newFeature('hardware', { kind: 'openbox' }),
    'hardware-drawerbox': () => newFeature('hardware', { kind: 'drawerbox' }),   // 0.16 MW.1596
    'hardware-tray': () => newFeature('hardware', { kind: 'tray' }),   // 0.16 MW.1728
    'hardware-adapter': () => newFeature('hardware', { kind: 'adapter' }),   // 0.16 MW.1627
    'hardware-clamp': () => newFeature('hardware', { kind: 'clamp' }),   // 0.14 MW.459
    'hardware-handle': () => newFeature('hardware', { kind: 'handle' }),
    'hardware-seatpad': () => newFeature('hardware', { kind: 'seatpad' }),   // 0.14 MW.525
    'hardware-cablechannel': () => newFeature('hardware', { kind: 'cablechannel' }),   // 0.15 MW.650
    'hardware-cablechain': () => newFeature('hardware', { kind: 'cablechain' }),
    'hardware-fanmount': () => newFeature('hardware', { kind: 'fanmount' }),   // 0.15 MW.646
    'hardware-fanblank': () => newFeature('hardware', { kind: 'fanblank' }),   // 0.15 MW.646
    'hardware-monitorplate': () => newFeature('hardware', { kind: 'monitorplate' }),   // 0.15 MW.646
    'hardware-keyhole': () => newFeature('hardware', { kind: 'keyhole' }),   // 0.15 MW.645
    'hardware-cleat': () => newFeature('hardware', { kind: 'cleat' }),
    'hardware-adhesive': () => newFeature('hardware', { kind: 'adhesive' }),
    'hardware-zipslot': () => newFeature('hardware', { kind: 'zipslot' }),
    'hardware-zipanchor': () => newFeature('hardware', { kind: 'zipanchor' }),
    'hardware-boardpegs': () => newFeature('hardware', { kind: 'boardpegs' }),   // 0.15 MW.794
    'hardware-boardjoiner': () => newFeature('hardware', { kind: 'boardjoiner' }),   // 0.15 MW.805
    'hardware-boardpanel': () => newFeature('hardware', { kind: 'boardpanel' }),
    'hardware-slotback': () => newFeature('hardware', { kind: 'slotback' }),   // 0.16
    'hardware-wallpeg': () => newFeature('hardware', { kind: 'wallpeg' }),   // 0.16
    'hardware-slotpeg': () => newFeature('hardware', { kind: 'slotpeg' }),   // 0.16 MW.1591
    'gear-spur': () => newFeature('gear', { kind: 'spur' }),   // 0.13 MW.18
    'gear-helical': () => newFeature('gear', { kind: 'helical' }),
    'gear-herringbone': () => newFeature('gear', { kind: 'herringbone' }),
    'gear-ring': () => newFeature('gear', { kind: 'ring' }),
    'gear-rack': () => newFeature('gear', { kind: 'rack' }),
    'gear-ratchet': () => newFeature('gear', { kind: 'ratchet' }),   // MW.903
    'knurl': () => newFeature('knurl', {}),
    'edgeprofile': () => newFeature('edgeprofile', {}),   // 0.15 MW.335
    'dome': () => newFeature('dome', {}),   // 0.13 MW.43
    'outlines': () => newFeature('outlines', {}),   // 0.14 MW.387
    'scaleface': () => newFeature('scaleface', {}),   // 0.14 MW.400
    'moveface': () => newFeature('moveface', {}),   // 0.15 MW.790
    'splitface': () => newFeature('splitface', {}),   // 0.15 MW.820
    'offsetface': () => newFeature('offsetface', {}),   // 0.15 ORS4.27
    'midsurface': () => ST.midsurface?.open(),   // 0.16 MW.1328
    'mergefaces': () => newFeature('mergefaces', {}),
    'removeedge': () => ST.removeEdge.run(),   // 0.16 MW.1393
    'resizehole': () => newFeature('resizehole', {}),   // 0.15 MW.811
    'deform': () => {
      const ids = bodiesForWrap();   // 0.16 MW.1625: several bodies picked first: Wrap around an axis, those bodies wrapped together
      if (ids.length > 1) {   // along X over the picked bodies' whole length, curling up: a plate lying flat is rolled round a level axis
        const m = ST.regen?.mesh, fb = ST.regen?.faceBody;
        let a = Infinity, b = -Infinity;
        if (m && fb) for (let ti = 0; ti < m.triFace.length; ti++) if (ids.includes(fb[m.triFace[ti]])) for (let k = 0; k < 3; k++) { const x = m.positions[m.indices[ti * 3 + k] * 3]; a = Math.min(a, x); b = Math.max(b, x); }
        return newFeature('deform', { kind: 'bend', bodies: ids, dir: { kind: 'world', axis: 'x' }, turn: -90, ...(b > a ? { hi: +(b - a).toFixed(4) } : {}) });
      }
      return newFeature('deform', ST.pick?.kind === 'face' && ST.pick.flat && ST.pick.normal ? { dir: faceAxisDir(ST.pick, ST.regen?.mesh) } : {});   // 0.14 MW.288: a flat face picked first gives the axis (its normal through its middle)
    },
    'emboss': () => newFeature('emboss', {}),   // 0.13 ORS4.26
    'qrcode': () => newFeature('qrcode', {}),   // 0.15 MW.648
    'braille': () => newFeature('braille', {}),   // 0.16 MW.1234
    'shape-box': () => newFeature('shape', { kind: 'box' }),   // 0.13 MW.17
    'shape-cylinder': () => newFeature('shape', { kind: 'cylinder' }),
    'shape-cone': () => newFeature('shape', { kind: 'cone' }),
    'shape-sphere': () => newFeature('shape', { kind: 'sphere' }),
    'shape-torus': () => newFeature('shape', { kind: 'torus' }),
    'shape-tube': () => newFeature('shape', { kind: 'tube' }),   // 0.14 MW.166
    'shape-pyramid': () => newFeature('shape', { kind: 'pyramid' }),
    'shape-wedge': () => newFeature('shape', { kind: 'wedge' }),
    'shape-ellipsoid': () => newFeature('shape', { kind: 'ellipsoid' }),
    'shape-dome': () => newFeature('shape', { kind: 'dome' }),   // 0.16 MW.1138
    'plane': (cmd) => newFeature(cmd, {}),
    'axis': (cmd) => newFeature(cmd, {}),
    'point': (cmd) => newFeature(cmd, {}),
    'points-table': () => ST.pointsTable?.open(),   // 0.15 MW.738
    'named-spot': () => ST.spots?.start(),   // 0.14 MW.270
    'connector': () => ST.conn?.start(),   // 0.14 MW.370
    'helix': (cmd) => newFeature(cmd, {}),   // 0.13 MW.2
    'coil': (cmd) => newFeature(cmd, {}),
    'sweep': (cmd) => newFeature(cmd, {}),
    'toolgroove': (cmd) => newFeature(cmd, {}),   // MW.1530
    'pipe': (cmd) => newFeature(cmd, {}),   // 0.14 MW.243
    'loft': (cmd) => newFeature(cmd, {}),
    'draft': (cmd) => newFeature(cmd, {}),
    'patch': (cmd) => newFeature(cmd, {}),
    'surfloft': (cmd) => newFeature(cmd, {}),
    'stitch': (cmd) => newFeature(cmd, {}),
    'thicken': (cmd) => newFeature(cmd, {}),
    'offsetsurf': (cmd) => newFeature(cmd, {}),
    'extendsurf': (cmd) => newFeature(cmd, {}),
    'trimsurf': (cmd) => newFeature(cmd, {}),
    'gordon': (cmd) => newFeature(cmd, {}),
    'combine': (cmd) => newFeature(cmd, {}),
    'slidepocket': (cmd) => newFeature(cmd, {}),   // 0.15 MW.735
    'movebody': (cmd) => newFeature(cmd, {}),
    'scalebody': (cmd) => newFeature(cmd, {}),
    'pathpattern': (cmd) => newFeature(cmd, {}),
    'split': (cmd) => newFeature(cmd, {}),   // 0.13 MW.16
    'separate': (cmd) => newFeature(cmd, {}),   // 0.16 MW.1207
    'offsetbody': (cmd) => newFeature(cmd, {}),   // 0.15
    'removebody': (cmd) => newFeature(cmd, {}),   // 0.13 ORS4.28
    'envelope': (cmd) => newFeature(cmd, {}),   // 0.13 ORS4.28
    'cells': (cmd) => newFeature(cmd, {}),
    'boundaryfill': (cmd) => newFeature(cmd, {}),   // 0.15
    'panels': (cmd) => newFeature(cmd, {}),   // 0.14 MW.427
    'weld': (cmd) => newFeature(cmd, {}),   // 0.15
    'web': (cmd) => newFeature(cmd, {}),
    'sheetbase': (cmd) => newFeature(cmd, {}),
    'sheetflange': (cmd) => newFeature(cmd, {}),
    'sheetcontour': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheetloft': (cmd) => newFeature(cmd, {}),   // 0.16 MW.1431
    'sheetroll': (cmd) => newFeature(cmd, {}),   // 0.16 MW.1430
    'sheetmiter': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheethem': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheetjog': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheetbend': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheetcorner': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheetconvert': (cmd) => newFeature(cmd, {}),   // ORS4.3
    'sheetflatcut': (cmd) => newFeature(cmd, {}),   // 0.16 MW.1523
    'sheetprojcut': (cmd) => newFeature(cmd, {}),   // 0.16 MW.1801
    'sheetseam': (cmd) => newFeature(cmd, {}),   // 0.14 MW.277
    'sheetjoin': (cmd) => newFeature(cmd, {}),   // 0.15 MW.484
    'sheetrip': (cmd) => newFeature(cmd, {}),   // 0.14 MW.277
    'sheetform': (cmd) => newFeature(cmd, {}),   // 0.15
    'sheetgusset': (cmd) => newFeature(cmd, {}),   // 0.16
    'rib': (cmd) => newFeature(cmd, {}),
    'member': (cmd) => newFeature(cmd, {}),
    'generated': (cmd) => newFeature(cmd, {}),
    'thread': () => newFeature('thread', {}),
    'pick-done': () => endPick(),
    'drawing': () => ctx.enterDrawing(),
    'drawing-file-new': () => ST.drawfile.newFromAssembly(),   // MW.1433
    'drawing-file-out': () => ST.drawfile.moveOut(),
    'drawing-file-in': () => ST.drawfile.bringIn(),
    'new-drawing': () => ST.drawfile.newFromFile(),
    'drawing-onestep': () => ctx.oneStepDrawing(),   // 0.14 MW.252
    'drawing-shop': () => ctx.shopDocs(),   // 0.17 FX.1325
    'dr-back': () => ctx.leaveDrawing(),
    'dr-datum': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-fcf': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-finish': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-edge': (cmd) => ctx.drawingTool(cmd.slice(3)),   // MW.726
    'dr-detail': (cmd) => ctx.drawingTool(cmd.slice(3)),
    // ORS4.12: sheets and views (drawing-views-ui.js); flat and addsheet act at once, the others wait for clicks on a view
    'dr-section': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-asection': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-ssection': (cmd) => ctx.drawingTool(cmd.slice(3)),   // 0.14 MW.193
    'dr-rsection': (cmd) => ctx.drawingTool(cmd.slice(3)),   // MW.752
    'dr-vsection': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-breakrect': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-breakpoly': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-aux': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-breakout': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-break': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-flat': (cmd) => ctx.drawingTool(cmd.slice(3)),
    'dr-from3d': (cmd) => ctx.drawingTool(cmd.slice(3)),   // MW.674
    'dr-addsheet': (cmd) => ctx.drawingTool(cmd.slice(3)),
    // 0.14 MW.311: screen-only looks of the sheet, kept in this browser's settings (never in the drawing); they work with or without a sheet open
    'dr-checkexport': () => ctx.checkExport(),   // 0.14 MW.304: Check an export (works with or without a sheet open)
    'dr-thinlines': () => { settings.thinLines = !settings.thinLines; if (settings.thinLines) settings.holdWidths = false; persistSettings(); updateTools(); status(t(settings.thinLines ? 'draw.look.thin_on' : 'draw.look.thin_off')); },
    'dr-holdwidths': () => { settings.holdWidths = !(settings.holdWidths && !settings.thinLines); if (settings.holdWidths) settings.thinLines = false; persistSettings(); updateTools(); status(t(settings.holdWidths ? 'draw.look.hold_on' : 'draw.look.hold_off')); },   // 0.16 MW.1180
    'dr-readable': () => { settings.readableNotes = !settings.readableNotes; persistSettings(); updateTools(); status(t(settings.readableNotes ? 'draw.look.readable_on' : 'draw.look.readable_off')); },
    // ORS4.11 dimensions and marks, ORS4.15 following the part (drawing-dims-ui.js)
    ...Object.fromEntries(['dim', 'dimh', 'dimv', 'dimaligned', 'dimangle', 'dimradius', 'dimdiameter', 'dimchain', 'dimbaseline', 'dimordinate', 'callout', 'centremark', 'centreline', 'boltcircle', 'modeldims', 'autocallouts', 'automarks', 'tidy', 'checkdrawing', 'updatedrawing', 'replacemodel'].map((k) => ['dr-' + k, (cmd) => ctx.drawingTool(cmd.slice(3))])),
    'dr-pdf': () => ctx.exportDrawing(),
    'dr-print': () => ctx.printDrawing(),   // MW.1011
    'dr-svg': () => ctx.exportDrawing(null, '', 'svg'),   // MW.167: the sheet in the other formats
    'dr-dxf': () => ctx.exportDrawing(null, '', 'dxf'),
    'dr-dwg': () => ctx.exportDrawing(null, '', 'dwg'),
    // ORS4.13 sheet things and symbols; ORS4.14 balloons, parts list, revisions
    ...Object.fromEntries(['note', 'leader', 'weld', 'table', 'hatch', 'hatchpoly', 'picture', 'line', 'polyline', 'rect', 'circle', 'guide', 'revtag', 'issuerev', 'balloon', 'autoballoon', 'partslist', 'partscsv', 'copy', 'paste', 'duplicate',
      'align-left', 'align-hcenter', 'align-right', 'align-top', 'align-vcenter', 'align-bottom', 'align-hspace', 'align-vspace'].map((k) => ['dr-' + k, (cmd) => ctx.drawingTool(cmd.slice(3))])),
    'export-dxf': () => ctx.exportDxf(),
    'export-dxf2000': () => ctx.exportDxf(undefined, true),   // DC.125
    'export-template': () => ctx.exportTemplate(),   // MW.61: template at full size over several pages
    'export-outline': () => ctx.exportOutline(),   // MW.231: SVG or DXF outline for a laser, with stencil bridges
    'export-view-lines': () => ctx.exportViewLines(),   // MW.1765: the 3D view as flat lines
    'import-dxf': async () => { const [hf] = await ctx.fileHost.openFile({ types: [{ description: 'DXF, DWG', extensions: ['.dxf', '.dwg'] }] }); if (!hf) return; if (!/\.dwg$/i.test(hf.name)) await ctx.importDxf(hf); else if (await confirmDiscard()) await ctx.openFromHost(hf); },   // DC.125; MW.1075: a DWG goes the way Open takes it (flat curves: the sketch dialog; solids: a new part) // i18n-ignore: a file type label the OS shows
    'export-drawing': () => ctx.exportDrawing(),
    'sketch': () => startSketch(),
    'sketch3d': () => ST.sk3.open(),   // 0.16 MW.1469
    'sketch-replane': () => startSketch('replane'),   // 0.13 ORS4.23: put the sketch on another plane or face
    'sketch-replace': () => startSketch('replace'),   // 0.13 ORS4.23: its features use another sketch
    'exit-sketch': () => exitSketch({ offer: true }),
    'sk-fully-define': () => { if (ST.mode === 'sketch') ST.define.open(); },   // 0.14 MW.233
    'construction': () => { editor.toggleConstruction(); },
    ...Object.fromEntries(SHAPE_CMDS.map((k) => [k, (cmd) => { if (ST.mode === 'sketch') runShapeCommand(editor, cmd); }])),   // 0.13 ORS4.23: chain, relation symbols, profile check, tie ends, relations
    'extrude': () => newFeature('extrude', { op: 'add' }),
    'cut-extrude': () => newFeature('extrude', { op: 'cut', end: 'through' }),
    'revolve': () => newFeature('revolve', { op: 'add' }),
    'revolve-cut': () => newFeature('revolve', { op: 'cut' }),
    'hole': () => newFeature('hole', {}),
    'lpattern': () => newFeature('lpattern', {}),
    'cpattern': () => newFeature('cpattern', {}),
    'pointpattern': () => newFeature('pointpattern', {}),   // 0.14 MW.540
    'lipgroove': () => newFeature('lipgroove', {}),   // 0.14 MW.148
    'tabslot': () => newFeature('tabslot', {}),   // 0.15 MW.753
    'kerfbend': () => newFeature('kerfbend', {}),   // 0.14 MW.184
    'cellgrid': () => newFeature('cellgrid', {}),   // 0.13 MW.27
    'sheet-check': () => { if (ST.mode !== 'model') { status(t('sheet.check.model_only')); return; } ST.sheetCheck.togglePanel(); updateTools(); },   // 0.14 MW.294
    'perforate': () => newFeature('cellgrid', { sheet: true }),   // 0.14 MW.144: a Cell grid kept to the sheet
    'mirror': () => newFeature('mirror', {}),
    'undo': () => undoRedo(true),
    'redo': () => undoRedo(false),
    'delete': () => ctx.editAct('delete'),
    'copy': (cmd) => ctx.editAct(cmd),
    'cut': (cmd) => ctx.editAct(cmd),
    'paste': (cmd) => ctx.editAct(cmd),
    'paste-in-place': (cmd) => ctx.editAct(cmd),
    'duplicate': (cmd) => ctx.editAct(cmd),
    'select-all': (cmd) => ctx.editAct(cmd),
    'select-none': (cmd) => ctx.editAct(cmd),
    'ask-pin': () => askPinCmd(ST, status, false), 'ask-pin-add': () => askPinCmd(ST, status, true), 'ask-unpin': () => { const h = ST.shellKit?.host; if (!h?.askPinned().items.length) { status(t('pc.pin.none_pinned')); return; } h.unpin(); status(t('pc.pin.unpinned')); },   // 0.15 MW.604
    'select-parallel': () => ctx.selectParallel(),   // 0.14 MW.120
    'select-by-rule': () => ctx.selectByRule(),   // 0.14 MW.309
    'select-tangent': () => ctx.selectTangent(),   // 0.15 ORS4.34
    'select-loop': () => ctx.selectLoop(),
    'select-sharp': () => ctx.selectSharp(),
    'select-free': (cmd) => ctx.editAct(cmd),   // 0.14 MW.539
    'select-surplus': (cmd) => ctx.editAct(cmd),
    'face-sketch': () => ST.faceSketch?.command(),   // 0.16 MW.1017
    'sketch-place': () => ST.faceSketch?.moveCommand(),   // 0.16 MW.1584: Move sketch
    'asm-new': () => ctx.enterAssembly(),
    'asm-back': () => ctx.backToAssembly(true),
    'asm-insert-copy': () => ctx.asmInsertCopy(),
    'asm-insert-file': () => { if (ST.asmBatch) status(t('app.asm.many.busy'), true); else ui.insertFile.click(); },   // MW.1019
    'asm-insert-sub': () => ST.asmLinks.pickInsert(),   // ORS4.4
    'asm-insert-gen': () => ST.asmGen.insert(),   // 0.16 MW.1669
    'asm-place': () => ST.placer.toggle(),   // 0.14 MW.281
    'asm-couple': () => ST.asmLinks.couplingDialog(),   // ORS4.4
    'asm-fasten': () => { ST.placer?.stop(); ST.fasten.start(); },   // ORS4.16
    'asm-joint': () => ctx.asmStartJoint(),
    'asm-tangent': () => ST.tangent?.start(),   // MW.82
    'asm-center': () => ST.center?.start(),   // 0.14 MW.395
    'asm-frames': () => ST.asmFrames?.start(),   // MW.781
    'asm-group': () => ST.groupsUi?.start([]),   // 0.14 MW.366: Rigid group
    'asm-check': () => ctx.asmCheck(),
    'asm-clearance': () => { ST.asmClear.toggle(); updateTools(); },   // 0.14 MW.174
    'asm-near': () => { ST.asmNear.toggle(); updateTools(); },   // 0.16 MW.1196
    'asm-socket-reach': () => { ST.socketReach.toggle(); updateTools(); },   // 0.14 MW.121
    'asm-stackup': () => { ST.stackup.toggle(); updateTools(); },
    'asm-motion': () => { ST.motion.toggle(); updateTools(); },
    'asm-contact': () => { ST.contactStudy.toggle(); updateTools(); },
    'asm-slow': () => { ST.asmSlow.toggle(); updateTools(); },   // 0.13 MW.119
    'asm-simplify': () => { ST.asmSimplify.toggle(); updateTools(); },   // 0.14 MW.154
    'asm-envelope': () => { ST.asmEnvelope.toggle(); updateTools(); },   // 0.15 MW.632
    'asm-cut': () => { if (ST.mode === 'assembly') ST.cuts.start(); },   // MW.782
    'asm-mount': () => { if (ST.mode === 'assembly') ST.mountUi.open(); },   // MW.1082
    'asm-fasteners': () => { ST.asmFasteners.toggle(); updateTools(); },   // 0.14 MW.142
    'asm-stacks': () => { ST.asmStacks.toggle(); updateTools(); },   // 0.15 MW.747
    'asm-edit': () => ctx.asmEditPart(),
    'asm-close': () => ctx.closeAssembly(),
    'code-view': () => ST.codeView.toggle(),   // 0.16 MW.936
    'view-fit': () => { if (ST.mode === 'sketch') editor.fit(); else ST.view.fit(); },
    'view-actual': () => ST.actualSize?.go(),   // MW.1220: 1 mm of the part is 1 mm on the screen
    'view-body-next': () => ctx.stepBody(1),   // 0.14 MW.175: one body at a time
    'view-body-prev': () => ctx.stepBody(-1),
    'view-invert-hidden': () => ctx.invertHidden(),   // 0.15 MW.720
    'view-normal': normalTo,
  };
  async function run(cmd) {
    if (window.ccHost?.refusedAction('[data-cmd="' + CSS.escape(cmd) + '"]')) return;   // MW.1813: a tool the host refuses, whatever asks
    ST.shellKit?.tool(cmd);   // lessons: where a command runs
    if (ST.addons?.runCommand(cmd)) return;   // an add-on's command ('<add-on id>:<name>')
    for (const d of ui.tools.querySelectorAll('details[open]')) d.open = false;
    if (ST.bodyFocus && !/^view-/.test(cmd)) ctx.endBodyStep();   // 0.14 MW.175: any tool start ends stepping (looking round does not)
    // the active workspace sees every command first; its own (<id>-…) never reach Design
    if (ST.ws !== WS.DESIGN && ctx.wsCall('command', cmd, ctx.host) === true) return;
    if (WS.workspaceOfCmd(cmd)) return;
    if (ST.measure?.active && !/^(view-|export-|undo$|redo$|save$)/.test(cmd)) ST.measure.stop();
    if (ST.placing?.active && !/^view-(fit|actual|normal|iso|front|back|top|bottom|right|left|planes|light|saved|home|roll|level)/.test(cmd)) ST.placing.stop();   // 0.14 MW.268: any tool start ends a waiting shape (looking round does not)
    // PERF.78 (perf-finish-11 r2): the commands are two tables, looked up where the if-chain and the switch stood, so the order of the
    // checks between them (assembly exports, arc / sketch tools, the exact-kernel-only features) is the same as before
    if (ST.sk3?.active && !/^(view-|undo$|redo$|sketch3d$)/.test(cmd)) { status(t('s3d.busy'), true); return; }   // MW.1469
    const early = Object.hasOwn(RUN_FIRST, cmd) ? RUN_FIRST[cmd] : null;
    if (early) return early(cmd);
    if (ST.mode === 'assembly' && cmd !== 'export-on-save' && ctx.ASM_EXPORTS.includes(cmd)) return ST.asmTools.exportCmd(cmd);
    if (ARC_CMDS[cmd]) { if (ST.mode === 'sketch') { editor.setArcMethod(ARC_CMDS[cmd]); editor.setTool('arc'); updateTools(); } focusStage(); return; }   // 0.9 FX.137
    if (SKETCH_TOOLS[cmd]) { if (ST.mode === 'sketch') editor.setTool(editor.tool === SKETCH_TOOLS[cmd] ? 'select' : SKETCH_TOOLS[cmd]); focusStage(); return; }
    if (exactOff() && P.EXACT_ONLY.has(cmd) && !MESH_BUILT.has(cmd) && !BODY_TYPES.has(cmd) && cmd !== 'rib' && cmd !== 'sweep' && cmd !== 'pipe' && cmd !== 'loft' && cmd !== 'toolgroove') { status(t('kernel.not_built', { what: P.FEATURE_LABELS[cmd] }), true); return; }   // the body tools, sweep and loft say for themselves what they need (bodies-ui.js and design-ui.js create): OpenCascade or Exact Solids
    const fn = Object.hasOwn(RUN_CMDS, cmd) ? RUN_CMDS[cmd] : null;
    if (fn) return fn(cmd);
    if (cmd.startsWith('view-')) ST.view.view(cmd.slice(5));
  }
  ui.tools.addEventListener('click', (e) => { const b = e.target.closest('button[data-cmd]'); if (b && !b.disabled) run(b.dataset.cmd); });
  document.addEventListener('click', (e) => { for (const d of ui.tools.querySelectorAll('details[open]')) if (!d.contains(e.target)) d.open = false; });

  function normalTo() {
    if (ST.mode === 'sketch') return;
    if (ST.pick?.kind === 'face') { ST.view.normalTo(V.frameFor(ST.pick.normal, ST.pick.point)); return; }
    if (ST.sel?.kind === 'plane') { ST.view.normalTo(V.BASE_PLANES[ST.sel.name]); return; }
    if (ST.sel?.kind === 'feature') { const fr = ST.regen?.frames.get(ST.sel.id); if (fr) { ST.view.normalTo(fr); return; } }
    status(t('app.view.normal_needs_pick'));
  }

  /** MW.1481: undo and redo in Help > Activity log. */
  const logHistory = (isUndo, label) => { const L = window.ccAboutLog; L?.step?.(L.word('shell.actlog.step.' + (isUndo ? 'undo' : 'redo'), { what: label }), '', { since: 'input' })?.end(); };
  /** `times`: several steps at once (MW.1593: a step picked in the usage meter's list), one rebuild. */
  function stepBack(h, doc, isUndo, times) {
    let last = null;
    for (let i = 0; i < times; i++) { const r = isUndo ? h.undo(doc) : h.redo(doc); if (!r) break; last = r; }
    return last;
  }
  function undoRedo(isUndo, times = 1) {
    if (ST.skPlace?.active) { ST.skPlace.cancel(true); return; }   // MW.1584: Undo while a sketch is being moved puts it back
    if (ST.sk3?.active) { if (isUndo) ST.sk3.undo(); else ST.sk3.redo(); return; }   // MW.1469: its own steps
    // a workspace with its own history (Illustrate's manual) takes the keys as it takes the buttons (asked by illustrate, 0.7)
    if (ST.ws !== WS.DESIGN && ctx.wsCall('command', isUndo ? 'undo' : 'redo', ctx.host) === true) return;
    queueMicrotask(() => ctx.noteChange());   // autosave: an undo or redo is an edit too
    if (ST.mode === 'assembly') {
      const r = stepBack(asmHist, ST.asm, isUndo, times);
      if (!r) { status(isUndo ? t('app.undo.nothing_undo') : t('app.undo.nothing_redo')); return; }
      // an undone interference filter (0.5 WL.33) leaves the parts where they were: the check's results stay
      const bare = (a) => JSON.stringify({ ...a, clashFilter: undefined, version: undefined });
      const before = bare(ST.asm);
      const talked = ST.asm;
      ST.asm = A.readAssembly(r.part);
      ST.talk?.hold.move(talked, ST.asm);   // 0.16 MW.1502: assembly steps still waiting for their turn
      ST.work?.move(talked, ST.asm);   // MW.1760
      const sameParts = bare(ST.asm) === before;
      ST.asmDirty = true; ST.jointPick = null;
      if (!sameParts) ST.clashes = null;
      if (ST.asmSel && !({ inst: ST.asm.instances, joint: ST.asm.joints, sub: ST.asm.subs, coupling: ST.asm.couplings, pattern: ST.asm.patterns, rigid: ST.asm.groups }[ST.asmSel.kind] || []).some((x) => x.id === ST.asmSel.id)) ST.asmSel = null;   // ORS4.4
      ctx.rebuildAsm(); renderAll();
      logHistory(isUndo, r.label);
      status(t(isUndo ? 'app.undo.undid' : 'app.undo.redid', { what: r.label.toLowerCase() }));
      return;
    }
    const r = stepBack(hist, ST.part, isUndo, times);
    if (!r) { status(isUndo ? t('app.undo.nothing_undo') : t('app.undo.nothing_redo')); return; }
    logHistory(isUndo, r.label);
    ST.part = r.part;
    ST.dirty = true;
    if (ST.editing && !P.featureById(ST.part, ST.editing)) { if (ST.mode === 'sketch') { editor.active = false; ui.sk.hidden = true; ST.view.setSketch(null); ui.skBar.hidden = true; } ST.mode = 'model'; ST.editing = null; }
    if (ST.sel?.kind === 'feature' && !P.featureById(ST.part, ST.sel.id)) ST.sel = null;
    editor.sel.clear();
    if (isUndo && ST.mode === 'drawing' && !ST.part.drawing && r.label.endsWith(t('draw.onestep.undo'))) ctx.leaveDrawing();   // MW.252: its sheet is gone
    rebuild();
    renderAll();
    status(t(isUndo ? 'app.undo.undid' : 'app.undo.redid', { what: r.label.toLowerCase() }));
  }

  mountToolClips({ ST, editor, run, tools: SKETCH_TOOLS });   // MW.1651
  return { SKETCH_TOOLS, applyEditState, editState, run, undoRedo };
}
