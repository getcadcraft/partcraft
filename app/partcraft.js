/* SPDX-License-Identifier: Apache-2.0 */
/**
 * partcraft.js — the PartCraft part modeler in the browser. Wires the page (ui.inc) to the part
 * history (part.js), the solid kernel (kernel.js on manifold-3d), the 3D view (view3d.js) and the
 * sketch editor (sketchview.js).
 *
 * Model: click a plane or a flat face, Sketch; draw and constrain; Exit; Extrude / Revolve / Hole /
 * patterns / Mirror from the toolbar. The history on the left edits, suppresses, rolls back,
 * reorders (Alt+↑/↓ where the history allows) and deletes features; the right panel edits the
 * selected feature's numbers and its sketch's driving dimensions — every change rebuilds the part.
 * A failing feature is marked in the history with its message; the rest still builds.
 * Files: Save/Open the part as JSON (`.partcraft.json`, versioned); Export STL, 3MF, faceted STEP,
 * and DXF of a sketch or a flat face. Everything stays on this computer.
 * Keys: Ctrl+Z/Y/S/O, Delete, F fit, Esc; in a sketch L R C A P N F D Q S (see sketchview.js).
 * Edit (toolbar Edit + its More menu; clipboard.js): Ctrl+C / X / V, Ctrl+Shift+V (paste in place), Ctrl+D (duplicate),
 * Delete, Ctrl+A (select all, in a sketch), Esc (select none). What they act on follows the context: sketch geometry
 * in an open sketch (paste follows the pointer; relations inside the copy come along, ties to other geometry are
 * dropped and counted), a sketch or a sketch-based feature (with its sketch) in the history, a part in an assembly
 * (same part, new placement beside the others). Each is one undo step. The clipboard is kept in memory and in
 * localStorage "partcraft.clipboard" (another tab can paste) and is checked like a file when read back.
 * Settings › PartCraft (settings.inc; localStorage "partcraft.settings"): orbit button, scrolling, relations while sketching, dimension as you draw (0.6 PU.1), corner indicator,
 *   solver threads ('auto' = hardwareConcurrency − 1 capped, or a count; pool.js — only on a cross-origin isolated page)
 *   (view cube | axis icon | none; viewcube.js + viewcube-three.js, byte-identical copies of ModelCraft's).
 * Workspaces (workspaces.js; the switcher starts the toolbar): Design is this file; Form, Simulation, Generative and
 * Manufacture are ws-<id>.js, imported below, working on the same part through `host` (docs/apps/partcraft-workspaces.md).
 * `window.partcraft` exposes the state for tests and the console.
 */
import { mountFaceSketch } from './face-sketch-ui.js';   // 0.16 MW.1017
import { places } from './pattern-extent.js';   // 0.14 MW.171
import { cleanSizes } from './socket-reach.js';   // 0.14 MW.121
import { MERGE_TYPES } from './directface.js';   // 0.16 MW.921
import Module from 'manifold-3d';
import { View3D, THREE } from './view3d.js';
import { inlaysOf } from './emboss.js';   // 0.14 MW.414
import { referenceImports } from './refimport.js';   // 0.14 MW.248: a file imported as a reference body
import { SketchEditor } from './sketchview.js';
import { mountSketchDefine } from './sketch-define-ui.js';   // 0.14 MW.233
import * as CB from './sketch-comb.js';   // 0.14 MW.535
import * as BLK from './sketch-block.js';   // 0.14 MW.334
import { numericEntry as typedEntry, toggleDriven } from './sketch-entry-ui.js';
import * as SX from './sketch-coords.js';   // ORS4.20
import { readSize } from './typed-size.js';   // 0.14 MW.164
import { mountSizeLabels } from './sizes-on-click-ui.js';   // 0.16 MW.1069
import { makerOfFace, makerOfEdge, sketchHitMaker } from './sizes-on-click.js';
import * as PU from './part-units.js';   // 0.14 MW.358: the unit of the part
import { mount as mountDecimalComma, useSetting as useDecimalComma, enabled as decimalCommaOn } from './decimal-comma.js';   // MW.1746
import * as SG from './sketch-grid.js';   // 0.15 MW.620
import { askOwnUnit, askGrid } from './unit-own-ui.js';   // 0.15 MW.620
import { CMD_METHOD as ARC_CMDS } from './sketch-arcs.js';   // 0.9 FX.137: tool-arc-3p … the Arc tool's methods
import * as S from './sketch.js';
import { solveSketch } from './solver.js';
import * as P from './part.js';
import { partFontFamilies } from './sketch-text.js';   // 0.15 MW.655
import { setFontFilePart, keepFontFile, overTotal } from './text-font-file.js';   // 0.15 MW.708
import { localFontsQuietly, fontRule, setOutlineMerge, BUNDLED } from './text-font.js';
import { createPlayer as createHistoryPlayer } from './history-play.js';   // 0.16 ORS4.35: Play the history
import { mountDeletedItems } from './deleted-items-ui.js';   // 0.14 MW.295: Deleted items
import { mountUndoHook } from './undo-hook.js';   // 0.8 EG.77
import { regenerate, faceRefAt, planeFrame, MESH_BUILT } from './kernel.js';
import { hideBent, bentShown } from './kerfbend-view.js';   // 0.14 MW.184
import * as X from './export.js';
import './ifc-export.js';
import './params.js';
import './faces.js';
import './drawing.js';
import './bom.js';
import { ExactKernel, exactKernelUrl } from './exact-client.js';
import { kernelInUse, pageKernels } from './part-kernels.js';
import { krnUse, krnAddon, onKrnSwitch, krnKernel, krnDrop, krnWords, krnChip, krnStep } from './krn-host.js';   // 0.12 KRN.1 phase 3: the Exact Solids add-on (off unless added)
import { triangleColors, matchFaces, withFaceColor } from './face-colors.js';   // 0.15 MW.746: a color on single faces
import { refForName, findEdge } from './brep.js';
import * as G from './gdt.js';
import './sheetview.js';
import * as A from './assembly.js';
import * as V from './vec.js';
import * as C from './clipboard.js';
import { el, fillDl, swapChildren } from './ui-util.js';
import { mountRefPics } from './refpic-pc.js';   // 0.14 MW.206: reference pictures on a plane or flat face
import { mountParams } from './params-panel.js';
import { mountCodeView } from './code-view-ui.js';   // 0.16 MW.936
import { refreshComponents } from './script.js';   // 0.16 MW.933
import { componentReuse, setComponentReuse, clearComponentCache } from './script-components-cache.js';   // 0.16 MW.934
import { setComponentCacheHooks } from './script-components-ui.js';
import { clearCheckpoints as clearMeshCheckpoints } from './kernel.js';
import { mountShapePreview } from './shape-preview.js';   // 0.16 MW.1152
import { installAgents } from './agents.js';   // 0.7 AS.4: tools for the person's own AI assistant (off until Settings › Assistants)
import { installDesignUI, DESIGN_ICONS } from './design-ui.js';
import { createSpots } from './named-spots-ui.js';   // 0.14 MW.270
import { mountPointsTable } from './points-table-ui.js';   // 0.15 MW.738
import { createConnectors } from './connectors-ui.js';   // 0.14 MW.370
import { installSurfaceUI, SURFACE_MENU, SURFACE_ICONS } from './surface-ui.js';
import { installBodiesUI, BODY_MENU, BODY_ICONS } from './bodies-ui.js';
import { mountFixedBody } from './fixedbody-ui.js';   // 0.15 MW.743: Copy / Paste body, Save body as a part, Drop history
import { installSheetUI, SHEET_TYPES, SHEET_MENU, SHEET_ICONS } from './sheet-ui.js';
import { createSheetCheck } from './sheet-check-ui.js';   // 0.14 MW.294
import { flatFromRegen } from './sheet-unfold.js';   // ORS4.3
import { sheetOf } from './sheetmetal.js';   // 0.14 MW.144
import { installRibUI, RIB_MENU, RIB_ICONS } from './rib-ui.js';
import './frame-ui.js';   // 0.11 SU.1811: Check this frame
import { installWeldUI, WELD_ICONS } from './weld-ui.js';   // 0.7 D7.50: structural members
import { simEnvProblems } from './sim.js';
import './fem-solid-study.js';   // 0.9 SU.908c: the settings of the Solid FEM add-on in the file (part.studies['fem-solid'])
import './injection-molding-study.js';   // the settings of the Injection Molding Simulation add-on in the file (part.studies['injection-molding'])
import './open-solvers-study.js';   // 0.9.1 (suggestion 1309): the settings of the Open solver cases add-on in the file (part.studies['open-solvers'])
import { studyProblemsNow } from './study-ui.js';
import { pcProblems, measuredProblems, guessProblems, SRC_ID as PROBLEMS_SRC, PARAMS_SRC_ID } from './problems-partcraft.js';   // 0.8 CE.6: the shell's Problems
import { installGenUI, GEN_ICONS } from './gen-ui.js';   // 0.8 CE.3: a script that adds a body (Generated)
import './shapes/sections.js';
import './threads.js';
import { CHOICES as GFX_CHOICES, PAGE_CHOICE as GFX_AT_LOAD, readChoice as readGfx, declined as gfxDeclined, cardName } from './gfx-card.js';   // 0.16 MW.995: Settings › Graphics card
import { linkOf as paramLinkOf, partAdapter } from './params-part.js';
import { unsourced as unsourcedNames } from './params.js';   // 0.14 MW.541
import './tree-value.js';   // 0.6 PU.5: the main value in a history row
import './face-actions.js';   // 0.6 PU.3: Extrude from it, Cut into it, Hole here
import './handle-math.js';   // 0.6 PU.2: drag handles on features
import { mountBimLink } from './part-link-pc.js';   // 0.10 BK.179 / SU.1814: Send to PartCraft from BimCraft, Save back to BimCraft
import * as MI from './meshimport.js';   // 0.7 D7.49: STL / OBJ / 3MF opened as solid bodies
import { FeatureHandles } from './handles.js';
import { CutterHandles } from './cutter-handles.js';   // 0.13 MW.56
import { RimHandles } from './resizehole-handles.js';   // 0.15 MW.811
import { DeformHandles } from './deform-handles.js';   // 0.14 MW.288
import { startAddons } from './addons/partcraft-api.js';
import { mountAddonToolGrants } from './addons/tools-ui.js';   // MW.599: Settings › Add-ons › Assistant tools from add-ons
import { prepare as prepareAddonFeatures, decorate as decorateAddonFeatures, onRegistry as onAddonFeatureTypes, usesAddonFeature } from './addon-features.js';   // 0.12 ORS4.18
import { namer, edgeLabel } from './topo-names.js';   // MW.922
import * as AB from './addons/addon-bodies.js';   // 0.8 DC.117: display bodies an add-on placed (add-on API 1.1)
import { installThreadUI, THREAD_ICONS } from './thread-ui.js';
import { loadList as loadThreadSizes, allSizes as allThreadSizes } from './thread-sizes.js';   // 0.14 MW.508
import { loadList as loadSheetForms } from './sheet-forms-own.js';   // 0.16: your forms for sheet metal shapes
import { seeThroughLook, splitCutIds, splitCutFaces } from './split-seethrough.js';   // 0.15 MW.858
import { hiddenGeometry, bodyEdgeSet, bodyLook, bodyLabel, bodyMesh, mixedJoins, exportMesh as keptMesh, lockedIds, isShapeLocked, lockPrints, lockBroken } from './bodies.js';
import { threeMfObjects, propsOf } from './export-mesh.js';   // 0.14 MW.319
import { mountMarkMenuPC, CONTEXTS as MM_CONTEXTS, DEFAULT_RINGS as MM_DEFAULTS } from './markmenu-pc.js';   // 0.13 MW.22: the marking menu (ring of commands at the pointer)
import { mountClarifyPC } from './clarify-pc.js';   // 0.13 MW.12: clarify selection (list under the pointer, see through to pick)
import { createSelFilter, mountSelFilter } from './selection-filter.js';   // 0.13 MW.10: the selection filter (shared with ModelCraft)
import * as WS from './workspaces.js';
import { computeWorker } from './compute-worker.js';
import { makeRunner, makePreviewControl, WORKER_MODULES as SCRIPT_MODULES } from './script-feature-run.js';   // 0.14 MW.434
import { decorateScripts, isScriptStep } from './script-feature.js';
import { addScriptStep, addFromFileText, setScriptFeatureHooks, renderSavedButtons, savedFeaturesBlock, makeScriptHandleDrag } from './script-feature-ui.js';
import { evaluateVars as evalPartVars } from './params.js';
import { AUTO_THREADS, MAX_THREADS, isolated as threadsIsolated } from './pool.js';
import './measure-ui.js';
import { createMeasured } from './params-measure-ui.js';   // 0.16 MW.899
import './stackup-ui.js';
import { contactProblemsNow } from './asm-contact-ui.js';   // 0.8 SU.891: Assembly › Contact
import './motion-ui.js';   // 0.8 EG.7: Assembly › Motion
import './section-ui.js';
import './draft-ui.js';
import './section.js';
import { t, has } from './i18n.js';
import './asm-ui.js';
// Workspaces (docs/apps/partcraft-workspaces.md): one import line per ws-<id>.js; each registers itself.
import './ws-form.js';
import { simProblemsNow } from './ws-simulation.js';
import { magnetProblemsNow } from './magnet-study-ui.js';   // 0.8 SG.7+: the Magnet study's findings in the shared Problems
import { estaticProblemsNow } from './estatic-study-ui.js';   // 0.14 MW.429: the Electrostatic study's findings in the shared Problems (and its file reader)
import { breakProblemsNow } from './break-part.js';   // 0.8 EG.31 (physics_PART_3): Break it's findings in the shared Problems
import { mountPartShell } from './shell-mount.js';
import { mountPartAccess } from './access-mount.js';   // 0.8 round 3 (access_PART_3): EG.52, the feature tree without sight
import { partChanged as nodesChanged } from './nodes-pc.js';   // 0.8 DC.54 (nodes_PART_3): the Nodes workspace (cc-nodes)
import { partChanged as surfacesChanged, receive as surfacesReceive, snapshot as surfacesSnapshot, fromEdges as surfacesFromEdges } from './surfaces-pc.js';   // 0.8 SU.747b (part_PART_3): the Surfaces workspace (cc-nurbs + cc-nurbs-ui)   // 0.8 round 3 (part_PART_3): the shell's calc sheets, reasons, totals, lessons, Suggest, activity, Ask box
import { surfacesOf } from './sketch-iso.js';   // 0.15 MW.642
import './nlstudy-ui.js';   // 0.8 SU.891: File › Export CalculiX (.inp) / its results (.frd)
import './ws-generative.js';
import './ws-manufacture.js';
import { scriptDesk as illustrateDesk } from './ws-illustrate.js';   // 0.7 Track TP (session illustrate); 0.15 MW.861: what a script does to the manual
import './ws-render.js';   // 0.12 ORS4.21: the Render workspace (the shared renderer in render/)
import './ws-engineer.js';   // 0.8 Track CE (session engineer): generators, inputs, data sheet, checks
import { openFeatureText as scriptOpenText, openScriptLink } from './ws-script.js';
import { parseScriptLink } from './script-gallery.js';
import { mountViewCube, mountAxisIcon } from './viewcube.js';
import { threeCubeOptions } from './viewcube-three.js';
import "./app-autosave.js";
import "./history/index.js";   // 0.10 PERF.24: autosave that writes what changed
import "./host.js";
import './drawing-export-ui.js';
import { mountProps } from './props-ui.js';
import { mountKeepPlace } from './keep-place-ui.js';   // 0.15 MW.468
import { KEEP_ID } from './keep-place.js';
import { mountInput } from './input-ui.js';
import { VIEW_DEFAULTS, cleanView } from './view-turn.js';   // 0.14 MW.185: how the view turns
import { mountViewSettings } from './view-turn-ui.js';
import { chordPref, cleanChord, cleanFacets, effectiveChord } from './export-chord.js';   // 0.15 MW.856
import { upPref, cleanUp } from './mesh-up.js';   // 0.16 MW.1142: the up axis of mesh files
import { meshUnitPref, cleanMeshUnit } from './export-mesh.js';   // 0.16 MW.1087: the unit of a VRML or AMF file
import { inStepUnit, stepUnitPref } from './step-unit.js';   // MW.1740: STEP files in the part's unit
import { cleanHoverExtra } from './view3d.js';
import { mountPrintLists } from './print-lists-ui.js';   // 0.14 MW.369: Settings › Printers and print materials
import { mountProfiles } from './settings-profiles-ui.js';   // 0.14 MW.479: Settings › Profiles
import { mountAttachments } from './attachments-ui.js';   // 0.15 MW.691
import { mountDesignKind } from './design-kind-ui.js';   // 0.15 MW.392: New asks part, assembly or both
import { mountNewDesign } from './new-design-ui.js';   // 0.15 MW.675: the open design's settings as the default for new designs
import { clean as cleanNewDesign } from './new-design-defaults.js';
import { mountWorkspaceUi } from './workspaces-ui.js';
import { mountFiles } from './files-ui.js';
import { mountPartTabsCtl } from './part-tabs-ctl.js';   // MW.1209: several files open, one tab each
import { mountStepBatch } from './step-batch-ui.js';   // SU.615: Open many STEP files
import { mountDxfSketch } from './dxf-sketch-ui.js';   // DC.125: Open a DXF as a sketch
import { mountDrawingSheet } from './drawing-sheet-ui.js';
import { mountExportOnSave } from './export-on-save-ui.js';
import { mountThreadExport } from './export-threads-ui.js';   // cosmetic threads cut in the exported file only
import { mountAssembly } from './assembly-ui.js';
import { mountEdit } from './edit-ui.js';
import { mountToolbar } from './toolbar-ui.js';
import { mountNamedViews } from './named-views-ui.js';   // 0.14 MW.160
import { mountHomeView } from './home-view-ui.js';   // MW.664
import { mountNamedSelections } from './named-selections-ui.js';   // 0.14 MW.379
import { mountHandles } from './handles-ui.js';
import { mountTree } from './tree-ui.js';
import { mountImported } from './history-imported-ui.js';
import { mountRepick } from './refs-repick-ui.js';   // MW.946: References to re-pick
import { mountSketchColor } from './sketch-color-ui.js';   // 0.14 MW.162
import { mountStepPreview } from './step-preview.js';   // 0.14 MW.257
import { mountStepLook } from './step-look.js';   // 0.14 MW.324
import { mountFeatures } from './features-ui.js';
import { mountSketch } from './sketch-ui.js';
import { mountPick } from './pick-ui.js';
import { faceClick } from './face-edges.js';   // MW.653
import { mountShapePlace } from './shape-place-ui.js';   // 0.14 MW.268
import { createOfferStore } from './version-tools.js';   // 0.14 MW.398
import { mountVersions } from './versions-ui.js';   // 0.14 MW.398
import { mountRestorePc } from './restore-pc-ui.js';   // 0.14 MW.357: restore points, revert to saved

const root = document.querySelector('[data-partcraft]');
if (root) init(root);

const ICONS = { splitface: 'layout-split', offsetface: 'box-arrow-up', mergefaces: 'union', sketch: 'pencil-square', extrude: 'box-arrow-up', revolve: 'arrow-repeat', hole: 'record-circle', lpattern: 'grid-3x2-gap', cpattern: 'arrow-clockwise', pointpattern: 'grid-3x3-gap', mirror: 'symmetry-vertical', fillet: 'app', chamfer: 'hexagon', shell: 'box2', import: 'box-arrow-in-down', addonfeature: 'puzzle', defeature: 'eraser', cornerrelief: 'record-circle', edgeprofile: 'bezier2', shape: 'box', gear: 'gear', boxlid: 'box-seam', cutter: 'scissors', hardware: 'tools', cellgrid: 'grid-3x3', kerfbend: 'distribute-horizontal', knurl: 'border-all', emboss: 'fonts', dome: 'brightness-alt-high', outlines: 'bounding-box-circles', scaleface: 'arrows-angle-contract', moveface: 'arrows-move', resizehole: 'circle', deform: 'hourglass-split', lipgroove: 'front', tabslot: 'layout-split', ...DESIGN_ICONS, ...SURFACE_ICONS, ...BODY_ICONS, ...SHEET_ICONS, ...RIB_ICONS, ...THREAD_ICONS, ...WELD_ICONS, ...GEN_ICONS };
const SOLID = new Set(['qrcode', 'outlines', 'shape', 'boxlid', 'cutter', 'hardware', 'gear', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'mirror', 'import', 'sweep', 'pipe', 'loft', 'coil', 'member', 'generated', 'addonfeature']);
const PICKERS = new Set(['fillet', 'chamfer', 'edgeprofile', 'shell', 'draft', 'thread', 'defeature', 'cornerrelief', 'knurl', 'emboss', 'dome', 'scaleface', 'moveface', 'splitface', 'offsetface', 'mergefaces', 'resizehole']);
/** Each feature's main number, typed straight after selecting it (0.5 usability pass). */
const MAIN_NUMBER = { extrude: 'depth', revolve: 'angle', hole: 'd', lpattern: 'count', cpattern: 'count', fillet: 'r', chamfer: 'd', shell: 't', draft: 'angle', rib: 't', plane: 'd', thread: 'length' };
const FACE_PICKERS = new Set(['shell', 'draft', 'thread', 'defeature', 'cornerrelief', 'knurl', 'emboss', 'dome', 'scaleface', 'moveface', 'splitface', 'offsetface', 'mergefaces', 'resizehole']);
/** Pickers whose faces or edges the mesh kernel names (K.2b) and builds (K.4, K.5; the thread, 0.5 WL.29). */
const PICK_ON_MESH = new Set([...MESH_BUILT, 'edgeprofile', 'thread', 'defeature', 'cornerrelief', 'knurl', 'emboss', 'dome', 'scaleface', 'moveface', 'splitface', 'offsetface', 'mergefaces', 'resizehole']);   // pickers whose references are faces (the others take edges)   // features whose references are picked in the view
const DESIGN_GROUPS = ['sketch', 'features', 'drawing', 'assembly'];   // toolbar groups only the Design workspace shows
function f3(v) { return V.fmt(v, 3); }
const ASM_EXPORTS = ['export-print', 'export-stl', 'export-3mf', 'export-fbx', 'export-obj', 'export-glb', 'export-ply', 'export-wrl', 'export-amf', 'export-scad', 'export-asm-print', 'export-print-overview', 'export-asm-pack', 'export-flat-dxf', 'export-step', 'export-step214', 'export-step203', 'export-drawing', 'export-bom', 'export-ifc', 'export-nest', 'export-laser', 'export-usd', 'export-robot'];   // ORS4.6 robot; what an assembly exports as a whole (asm-ui.js)

function init(root) {
  // PERF.71 round two (perf-finish-11 code): the closure's mutable state in one object (tools/perf/main-state.mjs); was one `let` each
  const ST = { M: undefined, part: undefined, regen: undefined, shellKit: undefined, problemsSync: undefined, dirty: undefined, bimLink: undefined, sel: undefined, pick: undefined, mode: undefined, multi: undefined, drawingState: undefined, editing: undefined, lastSolve: undefined, pendingSketch: undefined, addons: undefined, asm: undefined, asmBuilds: undefined, asmPlace: undefined, asmSel: undefined, jointPick: undefined, asmDirty: undefined, clashes: undefined, asmSweep: undefined, editPartOf: undefined, measure: undefined, asmTools: undefined, section: undefined, draft: undefined, stackup: undefined, motion: undefined, contactStudy: undefined, clip: undefined, ws: undefined, view: undefined, handles: undefined, dragRaf: undefined, padUntil: undefined, cornerShown: undefined, statusTimer: undefined, useExact: undefined, kernels: undefined, kernelSeen: undefined, inflight: undefined, again: undefined, meshMs: undefined, meshMsPart: undefined, meshWorker: undefined, meshWorkerOk: undefined, meshSent: undefined, uid: undefined, numKind: undefined, asmSeq: undefined, asmFit: undefined, asmTreeLimit: undefined, sheetView: undefined, saveTarget: undefined, vaultUi: undefined, vaultRef: undefined, dragDepth: undefined, leaving: undefined, copyPending: undefined };
  const $ = (s) => root.querySelector(s);
  const ui = {
    tools: $('.pc-tools'), tree: $('[data-tree]'), facts: $('[data-facts]'), partName: $('[data-part-name]'),
    props: $('[data-props]'), propsH: $('[data-props-h]'), gl: $('[data-gl]'), sk: $('[data-sketch-canvas]'), dimInput: $('[data-dim-input]'),
    hint: $('[data-hint]'), drop: $('[data-drop]'), busy: $('[data-busy]'), busyText: $('[data-busy-text]'),
    skBar: $('[data-sketch-bar]'), skState: $('[data-sketch-state]'), skName: $('[data-sketch-name]'), skGrid: $('[data-sketch-grid]'), skGridSpacing: $('[data-sketch-grid-spacing]'),
    coords: $('[data-coords]'), status: $('[data-status]'), build: $('[data-build-state]'), file: $('[data-file]'), insertFile: $('[data-insert-file]'), exportMenu: $('[data-export-menu]'),
    sheet: $('[data-sheet]'), kernel: $('[data-kernel]'), unitSwitch: $('[data-unit-switch]'), unitPlaces: $('[data-unit-places]'), ws: $('[data-workspace]'),
  };

  ST.M = null;
  ST.part = PU.startIn(P.newPart());   // 0.14 MW.358: the unit picked last
  ST.regen = null;
  ST.shellKit = null;   // shell-mount.js: the shell's seven modules, once mounted (after the assistants' control channel)
  ST.problemsSync = null;   // the shell's Problems (manifest "problems"): what a Generated feature's checks found, handed over after every rebuild
  const hist = new P.History();
  setFontFilePart(() => ST.part);   // 0.15 MW.708
  mountUndoHook({ hist, undoOne: () => undoRedo(true) });   // 0.8 EG.77: tells Studio each finished step
  ST.dirty = false;
  ST.bimLink = null;   // 0.10 SU.1814: part-link-pc.js, mounted at the end
  ST.sel = null;             // { kind:'feature', id } | { kind:'plane', name }
  ST.pick = null;            // picked geometry in the 3D view (face / edge)
  ST.mode = 'model';         // 'model' | 'sketch' | 'pick' (references of a fillet/chamfer/shell) | 'drawing' | 'assembly'
  ST.multi = [];             // picks added with Shift (edges or faces), for Fillet / Chamfer / Shell
  ST.drawingState = null;    // { views, key, sheet, tool, sel } in drawing mode
  ST.editing = null;         // sketch feature id while a sketch is open
  ST.lastSolve = null;
  ST.pendingSketch = false;  // Sketch pressed with nothing picked: the next plane/face pick starts it
  // assembly (mode 'assembly'): its own document, history and selection
  ST.addons = null;   // PartCraft's own add-on API 1.0 (addons/partcraft-api.js; 0.5 AO.7, wired by `part`)
  ST.asm = null; ST.asmBuilds = new Map(); ST.asmPlace = null; ST.asmSel = null; ST.jointPick = null; ST.asmDirty = false; ST.clashes = null;
  ST.asmSweep = null;   // which joint value the clash check sweeps (0.4 P19)
  const asmHist = new P.History();
  ST.editPartOf = null;      // { pid, stash: { part, dirty, undo, redo }, before } while a part of the assembly is open
  // measure-ui.js (Measure, every workspace), asm-ui.js (assembly tools), section-ui.js (Section view, every workspace) and
  // draft-ui.js (Draft analysis, Design; 0.4 P21), made next to `host`
  ST.measure = null; ST.notes = null; ST.annot = null; ST.checks = null; ST.holes = null; ST.makeCheck = null; ST.spots = null; ST.asmTools = null; ST.section = null; ST.draft = null; ST.hairs = null; ST.continuity = null; ST.stackup = null; ST.conn = null; ST.motion = null; ST.contactStudy = null;
  ST.placing = null;   // 0.14 MW.268: a ready shape waiting to be placed (shape-place-ui.js)
  ST.clip = readStoredClip(); // the clipboard (clipboard.js): this tab's copy, or the one another tab stored
  ST.bodyFocus = null;        // 0.14 MW.175: the body in focus while stepping through bodies
  ST.ws = WS.DESIGN;          // the active workspace (workspaces.js); Design = everything else in this file

  // ---------------------------------------------------------------- views
  ST.view = null;
  ST.handles = null; ST.dragRaf = 0;   // drag handles on the selected feature (0.6 PU.2)
  try {
    ST.view = new View3D(ui.gl, { onPick, onHover });
    ST.view.refPickOn = () => ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.pendingSketch && !ST.measure?.active && !BUI.slot;   // 0.14 MW.248: imported reference bodies take a plain click
    makeHandles();
    makeSizeLabels();   // 0.16 MW.1069
  } catch (err) {
    ui.busy.hidden = false;
    ui.busyText.textContent = t('app.boot.no_webgl');
    return;
  }
  // touch (0.4 S.8): set by the first finger, cleared by a mouse; touch.add = the on-screen Add (a sticky Shift for selections)
  const touch = { on: false, add: false };
  const editor = new SketchEditor(ui.sk, ui.dimInput, {
    addMode: () => touch.add,
    sketch: () => ST.blockEdit?.sk || editingFeature()?.sketch || S.newSketch(),
    commit: sketchCommit,
    keepFontFile: (entry) => keepFontFile(ST.part, entry), fontRoom: (entry) => !overTotal(ST.part, entry),   // 0.15 MW.708: a picked font file travels with the part
    dragStart: (label) => { if (!ST.blockEdit) hist.push(ST.part, label); ST.dirty = true; },
    dragSolve: (pin, pinRadius) => { ST.lastSolve = solveSketch(ST.blockEdit?.sk || editingFeature().sketch, { pin, pinRadius }); showSketchState(); },
    // 0.14 MW.334: sketch blocks (sketch-block-ui.js)
    blocks: () => (ST.part ? ST.part.sketchBlocks || (ST.part.sketchBlocks = []) : []),
    sketches: () => (ST.part ? ST.part.features : []).filter((f) => f.type === 'sketch' && f.sketch).map((f) => f.sketch),
    blockEdit: (id) => {
      if (id === undefined) return ST.blockEdit ? { id: ST.blockEdit.id, name: ST.blockEdit.name } : null;
      const def = (ST.part.sketchBlocks || []).find((b) => b.id === id);
      if (!def) return null;
      ST.blockEdit = { id, name: def.name, sk: BLK.definitionSketch(def) };
      ST.lastSolve = solveSketch(ST.blockEdit.sk); showSketchState(); renderProps(); updateTools(); return null;
    },
    finishBlock: (write) => {
      const be = ST.blockEdit;
      if (!be) return null;
      let said = null;
      if (write) {   // one undo step: every sketch that holds an instance is refreshed, then the features after them rebuild
        hist.push(ST.part, t('ui.sketch.block.op.edit'));
        const held = ST.part.features.filter((f) => f.type === 'sketch' && f.sketch);
        const { dropped = [] } = BLK.writeBack(ST.part.sketchBlocks, be.id, be.sk, held.map((f) => f.sketch));
        for (const f of held) if (BLK.hasBlocks(f.sketch)) solveSketch(f.sketch);   // 0.15 MW.713: dimensions on a copy's parts move it to suit
        said = dropped.length ? t('ui.sketch.block.lost', { list: dropped.map((d) => `${S.describe(d.c, f3)} (${held[d.at].name || P.FEATURE_LABELS.sketch})`).join(', ') }) : t('ui.sketch.block.edited');
        ST.dirty = true;
      }
      ST.blockEdit = null;
      const f = editingFeature(); if (f) ST.lastSolve = solveSketch(f.sketch);
      rebuild(); renderProps(); updateTools();
      return said;
    },
    dragEnd: () => { rebuild(); renderProps(); },
    info: () => ST.lastSolve,
    combView: () => editor.combOverride || CB.cleanView(ST.part.combView),   // 0.14 MW.535
    status: (m) => status(m),
    changed: () => { renderProps(); updateTools(); },
    coords: (p) => { ui.coords.textContent = `${f3(p[0])}, ${f3(p[1])}`; },
    viewChanged: (v) => { if (ST.mode === 'sketch') ST.view.setSketch(currentFrame(), v); syncGridButton(); },
    tokens,
    toolChanged: () => { updateTools(); if (ST.mode === 'sketch') show3DSketches(); },   // 0.14 MW.360: Project draws the references
    refocus: focusStage,
    isPad: looksLikePad,
    // sketch Project: the exact edge under the pointer (null without the exact kernel) and the sketch plane
    underlay: (g, toScreen) => ST.refpics?.underlay(g, toScreen),   // 0.14 MW.206: reference pictures in the sketch's plane, under its lines
    pickEdge: (cx, cy) => { const h = named() ? ST.view.pickAt(cx, cy, { planes: false }) : null; return h && h.kind === 'edge' && h.edge !== undefined ? ST.regen.edges[h.edge] : null; },
    // 0.14 MW.360: Project takes an edge, a corner, a face or a reference plane / axis / point; Intersect and Outline read the facets
    pickProject: (cx, cy) => {
      const rid = ST.view.refAt?.(cx, cy), h = ST.view.pickAt(cx, cy, { planes: false });
      if (h && h.kind === 'edge' && h.edge !== undefined && named()) return { kind: 'edge', rec: ST.regen.edges[h.edge] };
      const v = named() ? ST.view.vertexAt?.(cx, cy) : null;
      if (v) return { kind: 'vertex', p: v.p };
      const g = rid ? ST.regen?.refGeom?.get(rid) : null;
      if (g) return { kind: 'ref', feature: rid, geom: g };
      if (h && h.kind === 'face' && h.face !== undefined && named() && ST.regen.faces?.[h.face]) return { kind: 'face', name: ST.regen.faces[h.face].name };
      return null;
    },
    edgesNow: () => ST.regen?.edges || null,
    meshNow: () => (ST.regen?.mesh && ST.regen.mesh.indices?.length ? ST.regen.mesh : null),
    surfaces: () => surfacesOf(ST.part),   // 0.15 MW.642: Surface line
    hoverModel: (cx, cy, onSketch) => {
      const h = named() && !onSketch ? ST.view.pickAt(cx, cy, { planes: false }) : null;
      ST.view.setHover(h && h.kind === 'edge' && h.edge !== undefined ? edgeHover(h) : null);
    },
    frame: currentFrame,
    dimTyped: (cid, raw, rect) => paramsUI.dimTyped(ST.editing, cid, raw, rect),   // "=expr" in the dimension box (params-panel.js)
    dimMenu: (cid, x, y) => ST.define?.dimMenu(cid, x, y),   // 0.14 MW.233: right-click on an Offset dimension
    equationOn: (cid) => !!paramLinkOf(ST.part, ST.editing + '.' + cid),
    pasted: (label, clip, made) => status(t(label === t('app.undo.duplicate') ? 'app.clip.sketch_duplicated' : 'app.clip.sketch_pasted', { what: C.describeClip(clip), relations: made.constraints.length ? t('app.clip.sketch_with_relations', { n: made.constraints.length }) : '', dropped: clip.dropped ? t('app.clip.sketch_dropped', { n: clip.dropped }) : '' })),
  });
  ST.view.onResize = () => { if (ST.mode === 'sketch') { ST.view.setSketch(currentFrame(), editor.view); editor.draw(); } };

  // ---------------------------------------------------------------- settings (Settings › PartCraft; per viewer conveniences)
  const SET_DEFAULTS = { ...VIEW_DEFAULTS, newDesignDefaults: null, orbit: 'left', scroll: 'auto', autoRel: true, offerDefine: true, sketchMarks: true, corner: 'cube', threads: 'auto', graphicsCard: 'auto', bed: null, wallMin: 0.8, planes: true, stampLine: false, stepMm: false, thinLines: false, readableNotes: false, chordTol: null, facets: '', meshUp: 'auto', meshUnit: 'mm', hoverEdge: 0, hiddenHover: false, sizesOnClick: false, dimDraw: true, decimalComma: true, lightDisplay: false, markMenu: false, markOpen: 'right', markRings: {}, socketReach: null, stepHidden: false, combinePreview: true, stepPartNames: 'auto', checkAfterRebuild: true, splitSeeThrough: false, codePause: 1000, codeDock: 'bottom', stepPreview: !window.matchMedia?.('(pointer: coarse)').matches };   // socketReach (0.14 MW.121): the tool sizes typed for Socket reach
  // decimalComma (MW.1746): where the app's language writes 2,5, a size box reads it as 2.5 (decimal-comma.js)
  // markMenu (0.13 MW.22): the marking menu, off until switched on; markOpen 'right' | 'key'; markRings: the person's slot edits per context   // planes: View › Base planes (0.6 PU.4); dimDraw: Dimension as you draw (0.6 PU.1)
  // the printer's bed for the 3D-printing check (0.5 SG.4): [x, y, z] mm, each 10–5000, or null = not checked
  const okBed = (v) => v === null || (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && n >= 10 && n <= 5000));
  const okThreads = (v) => v === 'auto' || (Number.isInteger(v) && v >= 1 && v <= MAX_THREADS);
  const cleanRings = (r) => { const o = {}; for (const k of ['view', 'face', 'edge', 'sketch']) if (Array.isArray(r[k])) o[k] = r[k].slice(0, 8).map((x) => (x === null || (typeof x === 'string' && x.length < 80) ? x : undefined)); return o; };
  let stepPreview = null, stepLook = null;   // 0.14 MW.257: mounted with the tree; MW.324: the history slider
  let viewSettings = null;  // 0.14 MW.185
  const settings = (() => {
    const out = { ...SET_DEFAULTS, markRings: {} };
    try {
      const v = JSON.parse(localStorage.getItem('partcraft.settings') || '{}');
      if (v && (v.orbit === 'left' || v.orbit === 'middle')) out.orbit = v.orbit;
      if (v && ['auto', 'mouse', 'trackpad'].includes(v.scroll)) out.scroll = v.scroll;
      if (v && typeof v.autoRel === 'boolean') out.autoRel = v.autoRel;
      if (v && typeof v.offerDefine === 'boolean') out.offerDefine = v.offerDefine;   // 0.14 MW.233
      if (v && typeof v.sketchMarks === 'boolean') out.sketchMarks = v.sketchMarks;   // MW.653: (−) / (+) before a sketch's name
      if (v && ['cube', 'axes', 'none'].includes(v.corner)) out.corner = v.corner;
      if (v && okThreads(v.threads)) out.threads = v.threads;
      if (v) out.graphicsCard = readGfx(v.graphicsCard);   // 0.16 MW.995
      if (v && v.bed !== undefined && okBed(v.bed)) out.bed = v.bed;
      if (v && Number.isFinite(v.wallMin) && v.wallMin >= 0.2 && v.wallMin <= 10) out.wallMin = v.wallMin;   // 0.13 MW.36: the print check's thinnest wall
      if (v && typeof v.planes === 'boolean') out.planes = v.planes;
      if (v && [0, 300, 600, 1000, 2000].includes(v.codePause)) out.codePause = v.codePause;   // 0.16 MW.936: the Code view's pause and side
      if (v && ['bottom', 'right', 'left'].includes(v.codeDock)) out.codeDock = v.codeDock;
      if (v && typeof v.keepPlaceHardware === 'boolean') out.keepPlaceHardware = v.keepPlaceHardware;   // 0.15 MW.468: the Keep placing ticks
      if (v && typeof v.keepPlaceHole === 'boolean') out.keepPlaceHole = v.keepPlaceHole;
      if (v && typeof v.checkAfterRebuild === 'boolean') out.checkAfterRebuild = v.checkAfterRebuild;   // 0.14 MW.228: Check geometry › after each rebuild
      if (v && typeof v.stampLine === 'boolean') out.stampLine = v.stampLine;   // 0.14 MW.304: Drawing › print the stamp's facts as a small line on exported sheets
      if (v && typeof v.thinLines === 'boolean') out.thinLines = v.thinLines;   // 0.14 MW.311: Drawing › Thin lines / Readable annotations: this browser's, never in the drawing
      if (v && typeof v.readableNotes === 'boolean') out.readableNotes = v.readableNotes;
      if (v && typeof v.dimDraw === 'boolean') out.dimDraw = v.dimDraw;
      if (v && typeof v.decimalComma === 'boolean') out.decimalComma = v.decimalComma;   // MW.1746
      if (v && typeof v.lightDisplay === 'boolean') out.lightDisplay = v.lightDisplay;
      if (v && typeof v.markMenu === 'boolean') out.markMenu = v.markMenu;
      if (v && typeof v.combinePreview === 'boolean') out.combinePreview = v.combinePreview;   // 0.16 MW.1152
      if (v && typeof v.stepPreview === 'boolean') out.stepPreview = v.stepPreview;   // 0.14 MW.257
      if (v && typeof v.measureBoth === 'boolean') out.measureBoth = v.measureBoth;   // 0.15 MW.736: Measure writes both unit systems
      if (v && typeof v.stepHidden === 'boolean') out.stepHidden = v.stepHidden;   // 0.14 MW.175
      if (v && typeof v.stepMm === 'boolean') out.stepMm = v.stepMm;   // MW.1740: STEP files in millimeters
      if (v && typeof v.splitSeeThrough === 'boolean') out.splitSeeThrough = v.splitSeeThrough;   // 0.15 MW.858
      if (v && typeof v.hiddenHover === 'boolean') out.hiddenHover = v.hiddenHover;   // 0.16 MW.898
      if (v && typeof v.sizesOnClick === 'boolean') out.sizesOnClick = v.sizesOnClick;   // 0.16 MW.1069
      if (v && ['auto', 'solid', 'file'].includes(v.stepPartNames)) out.stepPartNames = v.stepPartNames;   // 0.15 MW.792: Open many STEP › Part names
      if (v && (v.markOpen === 'right' || v.markOpen === 'key')) out.markOpen = v.markOpen;
      if (v && v.markRings && typeof v.markRings === 'object' && !Array.isArray(v.markRings)) out.markRings = cleanRings(v.markRings);
      if (v && v.socketReach) out.socketReach = cleanSizes(v.socketReach);   // 0.14 MW.121
      if (v && v.newDesignDefaults) out.newDesignDefaults = cleanNewDesign(v.newDesignDefaults);   // 0.15 MW.675
      Object.assign(out, cleanView(v));   // 0.14 MW.185
      if (v) { out.chordTol = cleanChord(v.chordTol); out.facets = cleanFacets(v.facets); out.meshUp = cleanUp(v.meshUp); out.meshUnit = cleanMeshUnit(v.meshUnit); out.hoverEdge = cleanHoverExtra(v.hoverEdge); }   // 0.15 MW.856
    } catch { /* private window or bad data: defaults */ }
    return out;
  })();
  ST.view.lodMode = settings.lightDisplay ? 'light' : 'auto';   // 0.9 SU.749: the lightweight display (Views menu)
  const persistSettings = () => { try { localStorage.setItem('partcraft.settings', JSON.stringify(settings)); } catch { /* fine: this visit keeps them */ } };
  useDecimalComma(() => settings.decimalComma);
  mountDecimalComma(document);   // MW.1746: every box that takes a number reads a decimal comma where the language writes one
  document.querySelectorAll('aside.pc-panel').forEach((a) => mountDecimalComma(a));   // and in a side panel moved to its own window
  const settingsDlg = document.querySelector('[data-app-settings]');
  // 0.15 MW.675: New and Close start from the saved design settings; the page's first design takes the part's own ones
  ST.newDesign = mountNewDesign({ part: () => ST.part, change: (label, fn) => commit(label, fn), policyRec: () => ST.policy?.rec() || null, policyBlock: () => ST.policy?.block() || null, settings, persist: persistSettings, applySettings: () => applySettings(), getGrid: () => !!editor.grid, status: (m) => status(m), redraw: () => renderProps(),
    // 0.15 MW.745: only the Grid button stores "off" (which also hides an empty part's grid); a saved or reset default does not
    setGrid: (on) => { editor.setGrid(on); try { if (on) localStorage.setItem(GRID_KEY, '1'); else if (localStorage.getItem(GRID_KEY) !== '0') localStorage.removeItem(GRID_KEY); } catch { /* not kept */ } syncGridButton(); syncFloorGrid(); } });
  ST.newDesign.start(ST.part);
  ST.redrawProps = () => renderProps();   // 0.16 MW.1080: the project policy block redraws when the folder's policy changes
  // 0.15 MW.691: files attached to the design (attachments-ui.js). The list is the open part's, or the assembly's own; a change is
  // one undo step and nothing is rebuilt.
  const attachDoc = () => (ST.mode === 'assembly' && ST.asm ? ST.asm : ST.part);
  ST.attach = mountAttachments({ t, say: (m, bad) => status(m, bad), owner: attachDoc, list: () => attachDoc().attachments || [], redraw: () => renderProps(),
    change: (label, next) => {
      const doc = attachDoc(), asm = doc === ST.asm;
      (asm ? asmHist : hist).push(doc, label);
      if (next.length) doc.attachments = next; else delete doc.attachments;
      if (asm) ST.asmDirty = true; else ST.dirty = true;
      renderAll();
    },
    download: (bytes, name, type) => ST.fileHost.download(bytes, name, type), get desktop() { return !!ST.fileHost?.desktop; },
    size: () => (attachDoc() === ST.part ? P.toJSON(ST.part).length : 0), maxDoc: 48 * 1024 * 1024,   // a part file over 50 MB is not opened (files-ui.js)
    classes: { head: 'pc-props-sub', note: 'pc-note', input: 'pc-input', button: 'pc-btn btn-line btn-xs-cc', remove: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger' } });
  // Trackpads: in trackpad mode a two-finger swipe turns the part (pans a sketch); in "auto" when the scrolling looks
  // like a trackpad's (sideways, or fine-grained). A pinch arrives as a wheel event with ctrlKey and always zooms.
  ST.padUntil = 0;
  function looksLikePad(e) {
    if (settings.scroll === 'trackpad') return true;
    if (settings.scroll === 'mouse' || e.deltaMode !== 0) return false;
    if (e.deltaX !== 0 || (e.deltaY % 1 !== 0 && Math.abs(e.deltaY) < 50)) ST.padUntil = e.timeStamp + 400;
    return e.timeStamp < ST.padUntil;
  }
  ST.view.isPad = looksLikePad;
  // corner indicator (Settings › PartCraft): the view cube (viewcube.js through viewcube-three.js; PartCraft is Y up, the
  // cube Z up — the adapter maps them) | the X/Y/Z axis icon | none. Neither shows while sketching or on the drawing sheet.
  const cubeOpts = threeCubeOptions({ camera: () => ST.view.camera, controls: () => ST.view.controls, render: () => ST.view.render(), home: () => (ST.homeView ? ST.homeView.go() : ST.view.view('iso')), yUp: true });   // MW.664: the design's home view
  cubeOpts.i18n = { t, has };   // the cube's words: viewcube.* keys
  const viewCube = mountViewCube(ui.gl.parentElement, cubeOpts);
  const axisIcon = mountAxisIcon(ui.gl.parentElement, { getView: cubeOpts.getView, i18n: { t, has } });
  ST.cornerShown = '';
  function syncCorner() {
    const free = !ST.view.sketchFrame && ST.mode !== 'drawing' && ST.mode !== 'sketch';
    const want = free ? settings.corner : 'none';
    if (want !== ST.cornerShown) { ST.cornerShown = want; viewCube.setVisible(want === 'cube'); axisIcon.setVisible(want === 'axes'); }
  }
  ST.view.onRender = () => { syncCorner(); viewCube.update(); axisIcon.update(); ST.handles?.update(); ST.sizeLabels?.update(); ST.notes?.update(); ST.annot?.update(); ST.spots?.update(); ST.measure?.plate(); };

  // ---------------------------------------------------------------- selection filter (0.13 MW.10)
  // Faces, edges, points, bodies, sketch items: what the pointer may pick in the part (hover and click ask the same filter).
  // It stands aside while something waits for a click of its own (a feature's pick slot, Measure, Section, a sketch plane to choose …).
  const selFilter = createSelFilter(['faces', 'edges', 'points', 'bodies', 'sketch']);
  const sfFree = () => ST.ws === WS.DESIGN && (ST.mode === 'model' || ST.mode === 'sketch') && !ST.pendingSketch && !ST.measure?.active
    && !ST.section?.picking && !ST.draft?.picking && !ST.draft?.reading && !ST.stackup?.picking && !ST.motion?.picking && !ST.contactStudy?.picking
    && !(DUI.slot || BUI.slot || SH.picking || SUI.picking || patternSkip.isArmed()) && !ST.addons?.hover(null);
  ST.view.selFilter = { isOn: () => selFilter.isOn() && sfFree(), allows: selFilter.allows, has: selFilter.has };
  editor.selFilter = { isOn: () => selFilter.isOn() && ST.ws === WS.DESIGN, has: selFilter.has };
  const SF_DEFS = [['faces', 'square'], ['edges', 'slash-lg'], ['points', 'record-circle'], ['bodies', 'box'], ['sketch', 'pencil']]
    .map(([id, icon]) => ({ id, icon, label: () => t('selfilter.kind.' + id) }));
  const SF_NAMES = () => selFilter.active.map((k) => t('selfilter.kind.' + k)).join(', ');
  const bodyCache = new WeakMap();
  /** The separate solids of a mesh: pieces that share no corner (the mesh kernel keeps one "solid" however many pieces there are). → { of: Int32Array (triangle → piece), tris: [[triangle]], count } */
  function meshPieces(m) {
    let c = bodyCache.get(m);
    if (c) return c;
    const n = m.indices.length / 3, P = m.positions, I = m.indices;
    const q = Math.max(1e-9, (ST.view.size || 100) * 1e-6), id = new Map(), parent = [];
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const at = (v) => { const k = Math.round(P[v * 3] / q) + ',' + Math.round(P[v * 3 + 1] / q) + ',' + Math.round(P[v * 3 + 2] / q); let i = id.get(k); if (i === undefined) { i = parent.length; parent.push(i); id.set(k, i); } return i; };
    const first = new Int32Array(n);
    for (let t = 0; t < n; t++) { const a = at(I[t * 3]), b = at(I[t * 3 + 1]), c2 = at(I[t * 3 + 2]); first[t] = a; parent[find(b)] = find(a); parent[find(c2)] = find(a); }
    const root = new Map(), of = new Int32Array(n), tris = [];
    for (let t = 0; t < n; t++) { const r = find(first[t]); let k = root.get(r); if (k === undefined) { k = tris.length; root.set(r, k); tris.push([]); } of[t] = k; tris[k].push(t); }
    bodyCache.set(m, c = { of, tris, count: tris.length });
    return c;
  }
  /** The enclosed volume of some triangles of a closed mesh (the divergence sum), mm³. */
  function trisVolume(m, tris) {
    const P = m.positions, I = m.indices; let v = 0;
    for (const t of tris) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
    return Math.abs(v) / 6;
  }
  /** The body under a picked face: { id (the exact kernel's body id or null), n, of, tris }. Without the exact kernel's body table a body is a separate solid of the mesh. */
  function bodyOfHit(h) {
    const r = ST.regen, m = ST.view.data;
    if (r?.faceBody && h.face !== undefined && r.faceBody[h.face]) {
      const id = r.faceBody[h.face], key = 'b:' + id;
      let c = bodyCache.get(r); if (!c) bodyCache.set(r, c = new Map());
      if (!c.has(key)) { const tf = m.triFace, n = m.indices.length / 3, tris = []; for (let k = 0; k < n; k++) if (tf && r.faceBody[tf[k]] === id) tris.push(k); c.set(key, tris); }
      return { id, comp: null, count: r.bodies?.length || 1, tris: c.get(key) };
    }
    const mp = meshPieces(m), comp = mp.of[h.tri];
    return { id: null, comp, count: mp.count, tris: mp.tris[comp] };
  }
  const bodyName = (b) => (b.id ? bodyLabel(ST.part, b.id) : b.count > 1 ? t('selfilter.body_n', { n: b.comp + 1, total: b.count }) : t('selfilter.whole_part'));
  /** Hover while the filter changes what a face means (a body) or finds a point: true = shown here. */
  function filterHover(h) {
    if (h?.kind === 'point') { ST.view.setHover({ kind: 'point', p: h.p }); return true; }
    if (h?.kind === 'face' && !h.inst && !selFilter.allows('faces')) { ST.view.setHover({ tris: bodyOfHit(h).tris }); return true; }
    return false;
  }
  /** A click on a point or a body (the filter's own kinds): becomes the picked thing, shown in the right panel. */
  /** 0.14 MW.214: Ctrl+click (⌘ on a Mac) adds one pick of ANY kind (face, edge, point) to ST.multi, or drops it when it is already in.
   *  Tools that take one kind read only the picks of their kind from ST.multi (see the filters at each caller). */
  /** 0.16 MW.1046: the bodies the Ctrl+clicked faces belong to, in the order they were picked → [ids], or [] while fewer than two bodies are picked. */
  function pickedBodyIds() {
    const fb = ST.regen?.faceBody;
    if (!fb || ST.mode !== 'model') return [];
    const ids = [...new Set(ST.multi.filter((m) => m.kind === 'face' && m.face !== undefined).map((m) => fb[m.face]).filter(Boolean))];
    return ids.length > 1 ? ids : [];
  }
  function ctrlPick(h) {
    const same = (a, b) => a.kind === b.kind && (a.kind === 'edge' ? a.edge === b.edge : a.kind === 'face' ? a.face === b.face : !!a.p && !!b.p && a.p.every((v, i) => v === b.p[i]));
    const mk = (x) => (x.kind === 'edge' && x.edge !== undefined ? edgePick(x.edge) : x.kind === 'face' && x.face !== undefined ? facePickAt(x.face) : x.kind === 'point' && x.p ? { kind: 'point', p: x.p } : null);
    const add = mk(h);
    if (!add) return false;
    if (!ST.multi.length && ST.pick) { const was = mk(ST.pick); if (was) ST.multi.push(was); }
    const at = ST.multi.findIndex((m) => same(m, add));
    if (at >= 0) ST.multi.splice(at, 1); else ST.multi.push(add);
    ST.pick = null; ST.view.setHighlight(null);
    if (!refFeature()) { ST.sel = null; ST.view.setPlaneState(null, null); renderTree(); }
    showMarks(); renderProps();
    status(t('app.pick.multi_mixed', { n: ST.multi.length }));
    return true;
  }
  function filterPick(h) {
    ST.multi = []; showMarks();
    if (h.kind === 'point') { ST.pick = { kind: 'point', p: h.p }; ST.view.setHighlight({ kind: 'point', p: h.p }); status(t('selfilter.picked_point')); }
    else { const b = bodyOfHit(h); ST.pick = { kind: 'body', id: b.id, comp: b.comp, count: b.count, tris: b.tris }; ST.view.setHighlight({ tris: b.tris }); status(t('selfilter.picked_body', { name: bodyName(b) })); }
    if (!refFeature()) { ST.sel = null; ST.view.setPlaneState(null, null); renderTree(); }
    renderProps();
  }
  mountSelFilter({
    f: selFilter, root: ui.gl.parentElement, defs: SF_DEFS, t,
    canUseKey: () => ST.ws === WS.DESIGN && ST.mode !== 'drawing',
    onChange: (f) => {
      ST.view.setHover(null);
      status(f.isOn() ? t('selfilter.status_on', { kinds: SF_NAMES() }) : t('selfilter.status_off'), true);
      if (ST.mode === 'sketch') editor.draw();
    },
  });
  // 0.13 MW.12: clarify selection: Shift+L or a held click lists everything under the pointer, front to back; the nearer faces turn see-through
  ST.clarify = mountClarifyPC({
    ST, root: ui.gl.parentElement, t, selFilter, bodyOfHit, bodyName, edgeHover: (h) => edgeHover(h),
    onPick: (h, e) => onPick(h, e), filterPick: (h) => filterPick(h),
    canUse: () => ST.ws === WS.DESIGN && ST.mode === 'model' && sfFree() && !ST.view.sketchFrame && !ST.view.instances?.length,
  });
  ST.view.clarifyHolding = () => ST.clarify.holding();
  ST.markMenu = mountMarkMenuPC({
    ST, root: ui.gl.parentElement, t, getSettings: () => settings, sketchTool: () => editor.tool, sketchView: () => editor,
    canUse: () => ST.ws === WS.DESIGN && (ST.mode === 'model' || ST.mode === 'sketch') && !ST.pendingSketch && !ST.view.instances?.length,
  });
  ST.markMenu.sync();
  ST.view.controls.addEventListener('start', () => cubeOpts.stop());
  function applySettings() {
    ST.view.setOrbitButton(settings.orbit);
    ST.view.setHoverExtra(settings.hoverEdge);   // 0.15 MW.856
    ST.view.peekBody = (data, under) => (ST.regen?.mesh === data ? bodyEdgeSet(ST.regen, under) : null);   // 0.16 MW.898
    ST.view.setHoverHidden(settings.hiddenHover);
    syncHoverSlider();
    ST.view.setViewPrefs(settings);
    editor.autoRelations = settings.autoRel;
    editor.dimDraw = settings.dimDraw;
    ST.markMenu?.sync();
    syncCorner();
    syncSettingsUI();
  }
  function syncSettingsUI() {
    if (!settingsDlg) return;
    viewSettings?.sync();
    settingsDlg.querySelectorAll('input[name="pcOrbit"]').forEach((r) => { r.checked = r.value === settings.orbit; });
    settingsDlg.querySelectorAll('input[name="pcScroll"]').forEach((r) => { r.checked = r.value === settings.scroll; });
    const ar = settingsDlg.querySelector('input[name="pcAutoRel"]');
    if (ar) ar.checked = settings.autoRel;
    const hh = settingsDlg.querySelector('input[name="pcHiddenHover"]');
    if (hh) hh.checked = settings.hiddenHover;
    const soc = settingsDlg.querySelector('input[name="pcSizesOnClick"]');   // 0.16 MW.1069
    if (soc) soc.checked = settings.sizesOnClick;
    const od = settingsDlg.querySelector('input[name="pcOfferDefine"]');
    if (od) od.checked = settings.offerDefine;
    const skm = settingsDlg.querySelector('input[name="pcSketchMarks"]');
    if (skm) skm.checked = settings.sketchMarks;
    const sp = settingsDlg.querySelector('input[name="pcStepPreview"]');
    if (sp) sp.checked = settings.stepPreview;
    const cpv = settingsDlg.querySelector('input[name="pcCombinePreview"]');
    if (cpv) cpv.checked = settings.combinePreview !== false;
    const smm = settingsDlg.querySelector('input[name="pcStepMm"]');
    if (smm) smm.checked = settings.stepMm;
    const dd = settingsDlg.querySelector('input[name="pcDimDraw"]');
    if (dd) dd.checked = settings.dimDraw;
    const dc = settingsDlg.querySelector('input[name="pcDecimalComma"]');   // MW.1746
    if (dc) dc.checked = settings.decimalComma !== false;
    settingsDlg.querySelectorAll('input[name="pcCorner"]').forEach((r) => { r.checked = r.value === settings.corner; });
    const mm = settingsDlg.querySelector('input[name="pcMarkMenu"]');
    if (mm) mm.checked = settings.markMenu;
    settingsDlg.querySelectorAll('input[name="pcMarkOpen"]').forEach((r) => { r.checked = r.value === settings.markOpen; });
    syncMarkEditor();
    ['x', 'y', 'z'].forEach((k, i) => { const f = settingsDlg.querySelector(`input[name="pcBed${k.toUpperCase()}"]`); if (f) f.value = settings.bed ? String(settings.bed[i]) : ''; });
    const th = settingsDlg.querySelector('select[name="pcThreads"]');
    if (th) {
      if (th.options.length && th.options[0].value === 'auto') th.options[0].textContent = t('app.settings.threads_auto', { n: AUTO_THREADS() });
      th.value = String(settings.threads);
      const why = settingsDlg.querySelector('[data-pc-threads-state]');
      if (why) why.textContent = threadsIsolated() ? t('app.settings.threads_on', { n: (navigator.hardwareConcurrency || 1) }) : t('app.settings.threads_off');
    }
    syncGfx();
  }
  // 0.16 MW.995: the choice, then what the page is really drawing with (read from the live context; a change waits for a reload)
  function syncGfx() {
    const sel = settingsDlg?.querySelector('select[name="pcGfx"]');
    if (!sel) return;
    sel.value = settings.graphicsCard;
    const name = cardName(ST.view?.renderer.getContext());
    settingsDlg.querySelector('[data-pc-gfx-state]').textContent = name ? t('app.settings.gfx_in_use', { name }) : t('app.settings.gfx_unnamed');
    settingsDlg.querySelector('[data-pc-gfx-reload]').hidden = settings.graphicsCard === GFX_AT_LOAD;
    settingsDlg.querySelector('[data-pc-gfx-declined]').hidden = !gfxDeclined();
  }
  // ---- 0.13 MW.22: the marking menu's slot editor (Settings › PartCraft › Marking menu): per context, eight direction slots
  let mmBuilt = false, mmOpts = null;
  function syncMarkEditor() {
    const box = settingsDlg.querySelector('[data-pc-mm-editor]');
    if (!box || !window.ccInput?.commands) return;
    const sel = box.querySelector('select[name="pcMarkCtx"]'), grid = box.querySelector('[data-pc-mm-grid]');
    if (!mmBuilt) {
      mmBuilt = true;
      const groups = new Map();
      for (const c of window.ccInput.commands) {
        if (c.keyOnly || c.id.startsWith('ws.')) continue;
        const g = groups.get(c.group) || groups.set(c.group, []).get(c.group);
        g.push(c);
      }
      mmOpts = document.createDocumentFragment();
      const none = document.createElement('option'); none.value = ''; none.textContent = t('markmenu.slot.empty'); mmOpts.appendChild(none);
      const def = document.createElement('option'); def.value = '*'; def.textContent = t('markmenu.slot.default'); mmOpts.appendChild(def);
      for (const [g, list] of groups) {
        const og = document.createElement('optgroup'); og.label = window.ccInput.labelOf ? (t('input.grp.' + g) || g) : g;
        for (const c of list) { const o = document.createElement('option'); o.value = c.id; o.textContent = window.ccInput.labelOf(c.id) || c.id; og.appendChild(o); }
        mmOpts.appendChild(og);
      }
      for (let i = 0; i < 8; i++) {
        const s = document.createElement('select'); s.name = 'pcMarkSlot'; s.dataset.slot = String(i); s.className = 'pc-mm-slot';
        s.setAttribute('aria-label', t('markmenu.dir.' + i)); s.appendChild(mmOpts.cloneNode(true)); grid.appendChild(s);
      }
      // the compass: slots 0..7 round the middle cell
      const pos = [[1, 2], [1, 3], [2, 3], [3, 3], [3, 2], [3, 1], [2, 1], [1, 1]];
      grid.querySelectorAll('select').forEach((s, i) => { s.style.gridColumn = pos[i][1]; s.style.gridRow = pos[i][0]; });
    }
    const ctx = sel.value || 'view', mine = settings.markRings[ctx];
    grid.querySelectorAll('select').forEach((s, i) => {
      const u = Array.isArray(mine) ? mine[i] : undefined;
      s.value = u === null ? '' : (typeof u === 'string' && window.ccInput.commands.some((c) => c.id === u)) ? u : (MM_DEFAULTS[ctx][i] || '');
    });
  }
  function setMarkSlot(ctx, i, v) {
    const cur = Array.isArray(settings.markRings[ctx]) ? settings.markRings[ctx].slice() : [];
    while (cur.length < 8) cur.push(undefined);
    cur[i] = v === '*' ? undefined : v === '' ? null : v;
    settings.markRings = { ...settings.markRings, [ctx]: cur };
    persistSettings(); applySettings();
  }
  function setSetting(k, v) { settings[k] = v; persistSettings(); applySettings(); }
  // 0.15 MW.856: the chord tolerance of mesh exports (export-chord.js) and the width of the edge highlighted under the pointer
  Object.assign(meshUnitPref, { get: () => cleanMeshUnit(settings.meshUnit), set: (v) => setSetting('meshUnit', cleanMeshUnit(v)) });   // 0.16 MW.1087
  stepUnitPref.keepMm = () => settings.stepMm;   // MW.1740
  Object.assign(upPref, { get: () => cleanUp(settings.meshUp), set: (v) => setSetting('meshUp', cleanUp(v)) });   // 0.16 MW.1142
  Object.assign(chordPref, { get: () => effectiveChord(settings.chordTol, settings.facets), own: () => settings.chordTol, facets: () => cleanFacets(settings.facets), setFacets: (v) => setSetting('facets', cleanFacets(v)), set: (v) => setSetting('chordTol', v), env: () => ({ useExact: ST.useExact, exact, M: ST.M, krn: !ST.useExact && !ST.krnBroken && krnAddon() ? krnKernel() : null }) });
  function syncHoverSlider() {
    const inp = settingsDlg?.querySelector('input[name="pcHoverEdge"]');
    if (!inp) return;
    inp.value = String(settings.hoverEdge);
    settingsDlg.querySelector('[data-pc-hover-out]').textContent = settings.hoverEdge ? t('mw856.hover.px', { n: settings.hoverEdge }) : t('mw856.hover.std');
  }
  settingsDlg?.addEventListener('input', (e) => { if (e.target.name === 'pcHoverEdge') setSetting('hoverEdge', cleanHoverExtra(Number(e.target.value))); });
  // 0.14 MW.185: the Moving the view group (made before the first applySettings below)
  viewSettings = mountViewSettings({ dlg: settingsDlg, t, settings, view: ST.view, status, save: (patch) => { Object.assign(settings, patch); persistSettings(); applySettings(); } });
  // 0.14 MW.479: Settings › Profiles: apply sets the values through adoptSettings (what a change from another tab uses), then keeps and shows them
  ST.printLists = mountPrintLists({ dlg: settingsDlg, t, storage: localStorage, status, download, getBed: () => settings.bed || null, setBed: (b) => { setSetting('bed', b); syncSettingsUI(); } });
  ST.profiles = mountProfiles({ dlg: settingsDlg, t, defaults: SET_DEFAULTS, getSettings: () => settings, storage: localStorage, status, adopt: (next) => { adoptSettings(next); persistSettings(); applySettings(); } });
  if (settingsDlg) {
    settingsDlg.addEventListener('change', (e) => {
      const tg = e.target;
      if (tg.name === 'pcOrbit') { setSetting('orbit', tg.value); status(tg.value === 'middle' ? t('app.settings.orbit_middle') : t('app.settings.orbit_left')); }
      else if (tg.name === 'pcScroll') setSetting('scroll', tg.value);
      else if (tg.name === 'pcCorner') setSetting('corner', tg.value);
      else if (tg.name === 'pcThreads') { const v = tg.value === 'auto' ? 'auto' : Number(tg.value); if (okThreads(v)) setSetting('threads', v); }
      else if (tg.name === 'pcGfx') { setSetting('graphicsCard', readGfx(tg.value)); syncGfx(); if (settings.graphicsCard !== GFX_AT_LOAD) status(t('app.settings.gfx_reload')); }
      else if (/^pcBed[XYZ]$/.test(tg.name)) {
        const vals = ['X', 'Y', 'Z'].map((k) => settingsDlg.querySelector(`input[name="pcBed${k}"]`)?.value.trim() || '');
        if (vals.every((v) => v === '')) setSetting('bed', null);
        else { const b = vals.map(Number); if (okBed(b)) { setSetting('bed', b); ST.printLists?.bedChanged(b); status(t('app.settings.bed_set', { x: b[0], y: b[1], z: b[2] })); } else status(t('app.settings.bed_bad')); }
      }
      else if (tg.name === 'pcAutoRel') { setSetting('autoRel', tg.checked); status(tg.checked ? t('app.settings.autorel_on') : t('app.settings.autorel_off')); }
      else if (tg.name === 'pcSizesOnClick') { setSetting('sizesOnClick', tg.checked); if (!tg.checked) ST.sizesFor = null; syncHandles(); status(t(tg.checked ? 'mw1069.on' : 'mw1069.off')); }   // 0.16 MW.1069
      else if (tg.name === 'pcHiddenHover') { setSetting('hiddenHover', tg.checked); status(tg.checked ? t('mw898.on') : t('mw898.off')); }
      else if (tg.name === 'pcSketchMarks') { setSetting('sketchMarks', tg.checked); renderTree(); status(tg.checked ? t('app.tree.sk_marks_on') : t('app.tree.sk_marks_off')); }
      else if (tg.name === 'pcOfferDefine') { setSetting('offerDefine', tg.checked); if (!tg.checked) ST.define?.hide(); status(tg.checked ? t('define.setting_on') : t('define.setting_off')); }
      else if (tg.name === 'pcMarkMenu') { setSetting('markMenu', tg.checked); status(tg.checked ? t('markmenu.status_on', { how: t(settings.markOpen === 'key' ? 'markmenu.how_key' : 'markmenu.how_right') }) : t('markmenu.status_off')); }
      else if (tg.name === 'pcMarkOpen') { setSetting('markOpen', tg.value); }
      else if (tg.name === 'pcMarkCtx') syncMarkEditor();
      else if (tg.name === 'pcMarkSlot') { setMarkSlot(settingsDlg.querySelector('select[name="pcMarkCtx"]').value, Number(tg.dataset.slot), tg.value); }
      else if (tg.name === 'pcStepPreview') { setSetting('stepPreview', tg.checked); stepPreview?.hide(); status(tg.checked ? t('app.settings.steppreview_on') : t('app.settings.steppreview_off')); }
      else if (tg.name === 'pcCombinePreview') { setSetting('combinePreview', tg.checked); if (!tg.checked) BUI.cancel?.(); status(tg.checked ? t('app.settings.combinepreview_on') : t('app.settings.combinepreview_off')); }
      else if (tg.name === 'pcStepMm') { setSetting('stepMm', tg.checked); status(t(tg.checked ? 'app.settings.stepmm_on' : 'app.settings.stepmm_off')); }   // MW.1740
      else if (tg.name === 'pcDimDraw') { setSetting('dimDraw', tg.checked); status(tg.checked ? t('app.settings.dimdraw_on') : t('app.settings.dimdraw_off')); }
      else if (tg.name === 'pcDecimalComma') { setSetting('decimalComma', tg.checked); if (ST.regen) renderProps(); status(tg.checked ? t('app.settings.decimal_comma_on') : t('app.settings.decimal_comma_off')); }   // MW.1746
    });
    settingsDlg.addEventListener('click', (e) => { if (e.target.closest?.('[data-pc-mm-reset]')) { settings.markRings = {}; persistSettings(); applySettings(); status(t('markmenu.reset_done')); } });
    settingsDlg.addEventListener('cc-settings-reset', () => { Object.assign(settings, SET_DEFAULTS); persistSettings(); applySettings(); });
    // another tab may have changed them: read them again whenever the dialog opens
    new MutationObserver(() => { if (settingsDlg.open) { syncSettingsUI(); ST.printLists?.sync(); ST.profiles?.sync(); } }).observe(settingsDlg, { attributes: true, attributeFilter: ['open'] });
  }
  // 0.16 MW.995: the graphics card belongs to this computer, so account sync leaves it out (app-account-sync.js omit)
  const keepCardHere = () => window.ccAccountSync?.registerSettings?.('partcraft', { omit: { 'partcraft.settings': ['graphicsCard'] } });
  if (window.ccAccountSync) keepCardHere(); else window.addEventListener('cc-account-sync-ready', keepCardHere, { once: true });
  // one path for a change that comes from elsewhere: another tab's write, or a profile applied here (0.14 MW.479)
  function adoptSettings(v) {
    if (!v || typeof v !== 'object') return;
    if (v.newDesignDefaults !== undefined) { settings.newDesignDefaults = cleanNewDesign(v.newDesignDefaults); if (ST.regen) renderProps(); }   // 0.15 MW.675
    if (typeof v.stepMm === 'boolean') settings.stepMm = v.stepMm;   // MW.1740
    if (v.orbit === 'left' || v.orbit === 'middle') settings.orbit = v.orbit; if (['auto', 'mouse', 'trackpad'].includes(v.scroll)) settings.scroll = v.scroll; if (typeof v.autoRel === 'boolean') settings.autoRel = v.autoRel; if (typeof v.decimalComma === 'boolean') settings.decimalComma = v.decimalComma; if (typeof v.offerDefine === 'boolean') settings.offerDefine = v.offerDefine; if (typeof v.sketchMarks === 'boolean') { settings.sketchMarks = v.sketchMarks; renderTree(); } if (['cube', 'axes', 'none'].includes(v.corner)) settings.corner = v.corner; if (okThreads(v.threads)) settings.threads = v.threads; if (GFX_CHOICES.includes(v.graphicsCard)) settings.graphicsCard = v.graphicsCard; if (v.bed !== undefined && okBed(v.bed)) settings.bed = v.bed; if (Number.isFinite(v.wallMin) && v.wallMin >= 0.2 && v.wallMin <= 10) settings.wallMin = v.wallMin; if (typeof v.planes === 'boolean') { settings.planes = v.planes; syncPlanes(); } if (typeof v.dimDraw === 'boolean') settings.dimDraw = v.dimDraw; if (typeof v.stepPreview === 'boolean') settings.stepPreview = v.stepPreview; if (typeof v.combinePreview === 'boolean') settings.combinePreview = v.combinePreview; if (typeof v.markMenu === 'boolean') settings.markMenu = v.markMenu; if (v.markOpen === 'right' || v.markOpen === 'key') settings.markOpen = v.markOpen; if (v.markRings && typeof v.markRings === 'object') settings.markRings = cleanRings(v.markRings); Object.assign(settings, cleanView(v, settings)); if (v.chordTol !== undefined) settings.chordTol = cleanChord(v.chordTol); if (v.facets !== undefined) settings.facets = cleanFacets(v.facets); if (v.meshUp !== undefined) settings.meshUp = cleanUp(v.meshUp); if (v.hoverEdge !== undefined) settings.hoverEdge = cleanHoverExtra(v.hoverEdge); if (typeof v.hiddenHover === 'boolean') settings.hiddenHover = v.hiddenHover; if (typeof v.sizesOnClick === 'boolean') settings.sizesOnClick = v.sizesOnClick; if (typeof v.lightDisplay === 'boolean') { settings.lightDisplay = v.lightDisplay; ST.view.lodMode = v.lightDisplay ? 'light' : 'auto'; } if (typeof v.stampLine === 'boolean') settings.stampLine = v.stampLine; if (typeof v.thinLines === 'boolean') settings.thinLines = v.thinLines; if (typeof v.readableNotes === 'boolean') settings.readableNotes = v.readableNotes; if (typeof v.stepHidden === 'boolean') settings.stepHidden = v.stepHidden; if (v.socketReach !== undefined) settings.socketReach = v.socketReach ? cleanSizes(v.socketReach) : null;
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== 'partcraft.settings') return;
    try { adoptSettings(JSON.parse(e.newValue || '{}')); } catch { /* ignore */ }
    applySettings();
  });
  applySettings();

  function tokens() {
    const cs = getComputedStyle(document.documentElement);
    const cssVar = (n, d) => cs.getPropertyValue(n).trim() || d;
    return {
      full: cssVar('--ink', '#1d232b'), under: cssVar('--layer-blue', '#2f6fd6'), over: cssVar('--layer-red', '#c0392b'), cons: cssVar('--ink-2', '#5b6570'),
      sel: cssVar('--layer-orange', '#d9822b'), hover: cssVar('--layer-cyan', '#1a9fb5'), dim: cssVar('--ink', '#1d232b'), glyph: cssVar('--layer-green', '#2e9e5b'),
      comb: cssVar('--comb', '#c2185b'), warn: cssVar('--warn', '#f08c00'), paper: cssVar('--sheet-2', '#ffffff'), axis: cssVar('--grid-major', '#b8c2cc'), originC: cssVar('--layer-red', '#c0392b'), font: cssVar('--font', 'system-ui, sans-serif'),
    };
  }

  // ---------------------------------------------------------------- status
  ST.statusTimer = 0;
  function status(msg, keep = false) {
    ui.status.textContent = msg || '';
    clearTimeout(ST.statusTimer);
    if (msg && !keep) ST.statusTimer = setTimeout(() => { if (ui.status.textContent === msg) ui.status.textContent = ''; }, 9000);
  }

  // ---------------------------------------------------------------- kernels
  // manifold-3d (small, loads at once) builds the part. 0.4 has no exact kernel (K.2: OpenCascade left the manifest), so
  // exact.state is 'off' and the exact-only features say "Not built yet". When a build or a developer supplies OpenCascade
  // (exact-client.js exactKernelUrl), it loads in its worker and builds everything once ready, as up to 0.3.
  ui.busy.hidden = false;
  ST.useExact = false;
  const exact = new ExactKernel({ occtUrl: exactKernelUrl() });
  const exactOff = () => exact.state === 'off';
  /** 0.13 ORS4.45: bodies can be built now: with OpenCascade (a developer's override), or with the Exact Solids add-on switched on and working (krn-build.js). */
  const bodiesOk = () => ST.useExact || (exactOff() && !!krnAddon() && !ST.krnBroken);
  /** The part on screen has named faces and edges: the exact kernel's, or the mesh kernel's own (0.4 K.2b). */
  const named = () => !!(ST.regen?.exact || ST.regen?.named);
  /** The words for something only an exact kernel does: "not built yet" in 0.4, else the loading / not loaded wording. */
  const exactWhy = (what, otherwise) => (exactOff() ? t('kernel.not_built', { what }) : otherwise);
  exact.onstate = (st, err) => {
    showKernel();
    if (st === 'ready') { ST.useExact = true; ui.busy.hidden = true; if (ST.stopped) return;   /* MW.1188: the engine restarted after Stop: keep the stopped words, rebuild only on Retry */ status(t('app.kernel.ready', { secs: (exact.loadMs / 1000).toFixed(1) })); if (ST.mode === 'assembly') { ST.asmBuilds = new Map(); } rebuild(); }
    if (st === 'failed') { ST.useExact = false; ui.busy.hidden = !!ST.M; status(t('app.kernel.load_failed', { error: err && err.message ? err.message : err }), true); rebuild(); }
  };
  function showKernel() {
    const st = exact.state;
    markKernelPick();
    // 0.12 KRN.1 phase 3: with the Exact Solids add-on on, the chip says what the last rebuild was built on (the add-on's own words)
    const X = st === 'off' && ST.M && !ST.krnBroken ? krnAddon() : null;
    if (X) { const c = krnChip(ST.regen, X); ui.kernel.textContent = c.text; ui.kernel.className = 'pc-chip ' + c.cls; ui.kernel.title = c.title; ui.kernel.dataset.krn = c.kind; return; }
    delete ui.kernel.dataset.krn;
    if (st === 'off') { ui.kernel.textContent = ST.M ? t('kernel.chip.mesh') : ''; ui.kernel.className = 'pc-chip is-ok'; ui.kernel.title = t('kernel.chip.mesh.title'); return; }
    ui.kernel.textContent = st === 'ready' ? t('app.kernel.chip_exact') : st === 'loading' ? t('app.kernel.chip_loading') : st === 'failed' ? t('app.kernel.chip_mesh_only') : ST.M ? t('kernel.chip.mesh') : '';
    ui.kernel.className = 'pc-chip ' + (st === 'ready' ? 'is-ok' : st === 'failed' ? 'is-error' : 'is-busy');
    ui.kernel.title = st === 'ready' ? (exact.loadMs ? t('app.kernel.title_ready_loaded', { secs: (exact.loadMs / 1000).toFixed(1) }) : t('app.kernel.title_ready')) : st === 'loading' ? t('app.kernel.title_loading') : t('app.kernel.title_mesh');
  }
  // The chip is also the engine switch: a menu of the mesh kernel and Exact Solids. The choice IS the add-on's own on / off (kept as
  // Settings › Add-ons keeps it), so the rebuild, the Surfaces panel and Export › STEP all follow it. A build without the add-on, or
  // one running OpenCascade, has nothing to choose: the chip stays plain text.
  const exactSolids = () => (exactOff() ? ST.addons?.list().find((a) => a.id === 'exact-solids' && a.state !== 'refused') || null : null);
  let kernelMenu = null;
  function markKernelPick() {
    const can = !!(ST.M && exactSolids()), c = ui.kernel;
    c.toggleAttribute('data-pick', can);
    if (can) { c.setAttribute('role', 'button'); c.tabIndex = 0; c.setAttribute('aria-haspopup', 'menu'); if (!c.hasAttribute('aria-expanded')) c.setAttribute('aria-expanded', 'false'); }
    else for (const n of ['role', 'tabindex', 'aria-haspopup', 'aria-expanded']) c.removeAttribute(n);
  }
  async function pickKernel(exactOn) {
    const a = exactSolids();
    if (!a) return;
    if (exactOn && ST.krnBroken && krnAddon()) { ST.krnBroken = false; showKernel(); rebuild(); return; }   // its worker failed earlier: try again
    // a part that names its kernel: the menu changes that line (one undo step), and the add-on is switched on when it is wanted
    const want = exactOn ? 'exact' : 'mesh';
    if (ST.part.kernel && ST.mode !== 'assembly') {
      if (ST.part.kernel !== want) { ST.kernelSeen = want; commit(t('pc.kernel.undo'), () => { ST.part.kernel = want; }); }
      if (!exactOn) { showKernel(); return; }
    }
    if (exactOn === !!krnAddon()) return;
    await ST.addons.loader.setEnabled(a.id, exactOn);   // the add-on's event rebuilds the part (onKrnSwitch)
    showKernel();
  }
  async function openKernelMenu() {
    if (!ui.kernel.hasAttribute('data-pick')) return;
    if (kernelMenu?.ul.isConnected) { kernelMenu.close(); kernelMenu = null; return; }
    const { openMenu } = await import('/assets/js/app-workspace-popout.js');
    const a = exactSolids();
    if (!a) return;
    const on = !!krnAddon() && !ST.krnBroken, mark = (sel) => (sel ? 'bi-check-lg' : undefined);
    // the left icon says WHICH kernel (# = mesh, solid dot = exact solids); the check at the right edge says which is chosen
    kernelMenu = openMenu(ui.kernel, t('ui.status.kernel.title'), [[t('kernel.chip.mesh'), 'bi-hash', () => pickKernel(false), mark(!on)], [a.name, 'bi-circle-fill', () => pickKernel(true), mark(on)]]);
  }
  ui.kernel.addEventListener('click', openKernelMenu);
  ui.kernel.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && ui.kernel.hasAttribute('data-pick')) { e.preventDefault(); e.stopPropagation(); openKernelMenu(); } });
  krnUse(() => (ST.mode === 'assembly' ? undefined : ST.part?.kernel));
  /** A part that newly names the exact kernel switches the Exact Solids add-on on, and says so. Once per choice: switched off again
   *  by hand, it stays off. */
  function askExact() {
    const k = ST.mode === 'assembly' ? undefined : ST.part.kernel;
    if (k === ST.kernelSeen) return;
    if (k === 'exact' && !globalThis.ccExactSolids?.on) {
      const a = exactSolids();
      if (!a) { if (ST.addons?.list().length) { ST.kernelSeen = k; status(t('pc.kernel.unavailable'), true); } return; }   // not loaded yet: asked again
      ST.kernelSeen = k;
      ST.addons.loader.setEnabled(a.id, true).then((ok) => { showKernel(); status(t(ok ? 'pc.kernel.switched_on' : 'pc.kernel.unavailable', { name: a.name }), true); });
      return;
    }
    ST.kernelSeen = k;
  }
  const ready = Module().then((m) => { m.setup(); ST.M = m; ST.kernels = pageKernels(m); setOutlineMerge(m); if (!ST.useExact) { ui.busy.hidden = true; rebuild(); renderAll(); } showKernel(); return true; })
    .catch((err) => { if (!ST.useExact) ui.busyText.textContent = t('app.kernel.solid_failed', { error: err && err.message ? err.message : err }); return false; });
  // OpenCascade is fetched once the page is up (it is big); nothing waits for it
  if (!exactOff()) setTimeout(() => { exact.start().catch(() => {}); }, 0);

  const editingFeature = () => (ST.editing ? P.featureById(ST.part, ST.editing) : null);
  function currentFrame() { return ST.editing && ST.regen ? ST.regen.frames.get(ST.editing) || planeFrame(editingFeature().plane, ST.regen, ST.part) : null; }

  // Rebuilds: synchronous with manifold for a quick part; with the exact kernel, or a mesh-kernel part whose last build took
  // MESH_WORKER_MS or more (0.10 PERF.39), a request goes to a worker and the newest one wins (a rebuild asked for while one
  // runs is sent when it returns; one that has run STALE_MS already is stopped and the newest sent at once). built() resolves
  // once the part on screen matches the part in memory.
  ST.inflight = false; ST.again = false;
  const MESH_WORKER_MS = 80, MESH_WORKER_TOOLS = 150, STALE_MS = 1500;
  ST.meshMs = 0; ST.meshMsPart = null; ST.meshWorker = null; ST.meshWorkerOk = true; ST.meshSent = 0;
  /** About how many solids a build applies: one per feature, a pattern's copies of its seeds (count × count2), a mirror two. */
  const toolsEstimate = (p) => {
    const n = new Map();
    let all = 0;
    for (const f of p.features) {
      const seeds = Array.isArray(f.seeds) ? f.seeds.reduce((a, id) => a + (n.get(id) || 1), 0) : 0;
      const k = seeds ? seeds * (f.type === 'mirror' ? 2 : f.type === 'lpattern' || f.type === 'cpattern' ? Math.max(1, Math.min(1e5, places(f) | 0)) : Math.max(1, Math.min(1e5, f.count | 0))) : 1;
      n.set(f.id, k); all += k;
    }
    return all;
  };
  /** The mesh kernel's rebuild goes to its worker: this part's last build was slow, or (not built yet: a file just opened) it looks big. */
  const meshInWorker = () => ST.meshWorkerOk && typeof Worker === 'function'
    && (ST.meshMsPart === ST.part ? ST.meshMs >= MESH_WORKER_MS : toolsEstimate(ST.part) >= MESH_WORKER_TOOLS);
  const waiters = [];
  const upToNow = () => (ST.mode === 'sketch' && ST.editing ? P.indexOf(ST.part, ST.editing) + 1 : ST.mode === 'pick' && ST.editing ? P.indexOf(ST.part, ST.editing) : null);
  ST.scriptFeature = { useIn: (o) => { setWorkspace('design'); addScriptStep({ ST, commit, renderAll, status, built }, o); },
    // 0.16 MW.1096: the steps a TypeScript script gathered with `part`, applied as one undo step (ws-script-part.js)
    applyPart: async (records) => (await import('./ws-script-part.js')).applyPartSteps(records, { prefix: 'Script: ' /* i18n-ignore: the undo label is replaced below */, part: () => ST.part, regen: () => ST.regen, built, commit,
      check: () => { if (ST.mode === 'assembly') throw new Error(t('script.ws.part.assembly')); if (ST.mode === 'sketch') throw new Error(t('script.ws.part.sketch_open')); },
      undoDepth: () => hist.undoStack.length, squash: (n, l) => hist.squash(ST.part, n, l), relabelUndo: (l) => { const e = hist.undoStack[hist.undoStack.length - 1]; if (e) e.label = l; },
      undo: () => undoRedo(true), dropRedo: () => { hist.redoStack.length = 0; }, label: (n) => t('script.ws.part.undo', { n }) }) };   // 0.14 MW.434: the Script workspace's Use as a feature
  setScriptFeatureHooks({ download: (b, n, ty) => download(b, n, ty), openScript: (f) => { if (!ST.ws || ST.ws.id !== 'script') setWorkspace('script'); scriptOpenText(host, f.name, f.script.lang, f.script.text); } });
  const scriptRunner = makeRunner({ makeWorker: () => computeWorker(SCRIPT_MODULES, { name: 'PartCraft script feature' }) /* i18n-ignore: a worker's name */, onNote: (line) => status(line, true) /* 0.16 MW.1096: part calls in a Script step add nothing: the one line says why */, paramsOf: () => { const o = {}; if (ST.part && ST.part.params) for (const [k, v] of evalPartVars(ST.part.params).values) if (Number.isFinite(v)) o[k] = v; return o; } });
  // 0.15 MW.605: the live preview (the body follows a dragged value, no history written) and the saved features' toolbar buttons
  const scriptPreview = makePreviewControl({ runner: scriptRunner, live: (id) => ST.part.features.find((x) => x.id === id && isScriptStep(x)) || null, rebuild: () => rebuild(), hold: (on) => { ST.holdProps = on; } });
  const scriptCtx = () => ({ ST, commit, renderAll, status, built });
  const syncScriptButtons = () => {
    const feats = ui.tools.querySelector('[data-group="features"]');
    if (!feats) return;
    let g = ui.tools.querySelector('[data-group="scriptfeatures"]');
    if (!g) {
      g = el('div', { className: 'pc-tool-group', role: 'group', 'aria-label': 'Script features', dataset: { group: 'scriptfeatures' } },   // i18n-ignore: a group's aria-label is its key in the toolbar arrangement
        el('span', { className: 'pc-tool-label', 'aria-hidden': 'true' }, t('scriptfeat.group')), el('div', { className: 'pc-tool-row' }));
      feats.after(g);
    }
    const n = renderSavedButtons(g, scriptCtx());
    g.hidden = !n || ST.mode !== 'model' || ST.ws !== WS.DESIGN;
  };
  ST.scriptSavedSync = syncScriptButtons;
  setScriptFeatureHooks({
    preview: (id, values) => scriptPreview.show(id, values), previewEnd: (id, o) => scriptPreview.end(o),
    builtins: async () => (await scriptRunner.info()).builtins || [],
    selectedStep: () => { const f = ST.sel && ST.sel.kind === 'feature' ? ST.part.features.find((x) => x.id === ST.sel.id) : null; return f && isScriptStep(f) ? f : null; },
    savedChanged: () => { syncScriptButtons(); renderAll(); },
  });
  /** 0.16 MW.934: forget the built components (here and in the kernel worker) and build the part again. */
  const rebuildComponents = () => { clearComponentCache(); clearMeshCheckpoints(); ST.compClears = (ST.compClears || 0) + 1; rebuild(); renderAll(); };
  /** 0.16 ORS4.35: Rebuild everything: forget every built component and checkpoint and build the part again from the first step. */
  const rebuildEverything = () => { rebuildComponents(); status(t('history.rebuild_all.done', { n: ST.part.features.length }), true); };
  /** 0.16 ORS4.35: Play the history, one step at a time, by moving the rollback bar (one undo step brings the bar back to where it was). */
  const historyPlayer = createHistoryPlayer({
    part: () => ST.part,
    setBar: (n) => { ST.part.rollback = n >= ST.part.features.length ? null : n; ST.dirty = true; rebuild(); renderAll(); },
    onState: (s) => {
      if (s.empty) { status(t('history.play.empty'), true); return; }
      if (s.done) status(t('history.play.done', { n: s.total }), true);
      else if (s.stopped) status(t('history.play.stopped', { at: s.at, n: s.total }), true);
      else status(t('history.play.step', { at: s.at, n: s.total }), true);
    },
  });
  setComponentCacheHooks({
    report: () => ST.regen?.components || null,
    on: componentReuse,
    set: (on) => { setComponentReuse(on); rebuildComponents(); status(t(on ? 'comp.cache.turned_on' : 'comp.cache.turned_off'), true); },
    clear: () => { rebuildComponents(); status(t('comp.cache.cleared'), true); },
  });
  function rebuild() {
    if (!ST.M && !ST.useExact) return;
    hideBent();   // 0.14 MW.184: an edit takes the bent picture away
    if (ST.mode === 'assembly') { return rebuildAsm(); }
    // the open sketch's state is the page's own solve: shown at once, whatever the kernel is doing
    if (ST.mode === 'sketch' && ST.editing && editingFeature()) { ST.lastSolve = solveSketch(editingFeature().sketch); showSketchState(); }
    prepareAddonFeatures(ST.part, { upTo: upToNow() });   // 0.12 ORS4.18: add-on features build here, on the page; kernels read the plain solids
    // 0.14 MW.434: a script step runs in its own sealed worker, only when its stamp changed; the part is built again when it is done
    if (ST.mode !== 'assembly' && ST.part.features.some(isScriptStep)) {
      const upTo = upToNow() ?? (ST.part.rollback ?? null);
      if (scriptRunner.needed(ST.part, upTo)) { scriptRunner.ensure(ST.part, { upTo, onDone: () => { rebuild(); renderAll(); } }); return; }
      if (!ST.scriptNoted || ST.scriptNoted !== ST.part) { ST.scriptNoted = ST.part; console.info(t('scriptfeat.console.stored')); }
    }
    if (ST.mode === 'drawing') { drawingRefresh(); }
    if (ST.useExact) { requestExact(); return; }
    askExact();
    // the one place that chooses the engine, by the kernel's name: the part's own line, else the add-on switch
    const kernel = kernelInUse(!ST.krnBroken && !!krnAddon());
    if (kernel === 'exact') { requestKrn(); return; }   // 0.12 KRN.1 phase 3: the Exact Solids add-on builds the part through the kernel contract
    showKernel();   // an undo can take the part back to the mesh kernel: the chip follows
    if (meshInWorker()) { requestMesh(); return; }
    if (ST.inflight) { ST.again = true; return; }   // a worker build is still out: its answer is old, the next build comes after it
    const t0 = performance.now();
    const r = ST.kernels.named(kernel).build(ST.part, { upTo: upToNow() });
    ST.meshMs = performance.now() - t0; ST.meshMsPart = ST.part;
    applyRegen(r, ST.meshMs);
  }
  /** 0.10 PERF.39: the mesh kernel in mesh-kernel-worker.js; the page shows the part it has until the new one lands. */
  function requestMesh() {
    if (ST.inflight) {
      ST.again = true;
      // a long build of a part that has changed since: its answer would be thrown away, so stop it and send the newest now
      if (performance.now() - ST.meshSent > STALE_MS && ST.meshWorker) { ST.meshWorker.terminate(); ST.meshWorker = null; }
      return;
    }
    ST.inflight = true;
    for (const f of ST.part.features) if (f.type === 'sketch') solveSketch(f.sketch);   // the worker builds the part as the page has it solved
    const t0 = ST.meshSent = performance.now(), sentPart = ST.part;
    ui.build.textContent = t('app.build.rebuilding'); ui.build.className = 'pc-chip is-busy';
    if (!ST.meshWorker) ST.meshWorker = computeWorker(['mesh-kernel-worker.js'], { name: 'PartCraft mesh kernel' });   // i18n-ignore: a worker's name for developer tools
    const w = ST.meshWorker;
    w.call('meshRegen', { part: ST.part, upTo: upToNow(), manifoldUrl: import.meta.resolve('manifold-3d'), threadSizes: allThreadSizes(), components: { on: componentReuse(), clears: ST.compClears || 0 } }, {
      onProgress: (f) => { if (ST.inflight && !ST.again) ui.build.textContent = t('app.build.rebuilding_pct', { pct: Math.round(f * 100) }); },
    }).then((r) => {
      ST.inflight = false;
      ST.meshMs = performance.now() - t0; ST.meshMsPart = sentPart;
      if (ST.again) { ST.again = false; rebuild(); return; }
      applyRegen(r, ST.meshMs);
    }, (err) => {
      ST.inflight = false;
      if (ST.again) { ST.again = false; rebuild(); return; }   // stopped for a newer part (terminate)
      // the worker could not start or failed: build here from now on, as before 0.10
      console.warn('mesh kernel worker failed; building on the page', err);
      ST.meshWorkerOk = false; ST.meshWorker = null;
      rebuild();
    });
  }
  /** 0.16 MW.1188: a build that runs longer than a second shows Stop in the status line, next to the build chip (added in place, nothing moves).
   *  Stop ends the kernel's worker; the part on screen stays what it was, the step is marked "stopped" in the history with Retry. */
  ui.stop = el('button', { type: 'button', className: 'pc-chip pc-stop', hidden: true, title: t('ui.combine.stop_tip'), dataset: { stopBuild: '' }, onclick: () => stopBuild() }, t('ui.combine.stop'));
  ui.build.insertAdjacentElement('afterend', ui.stop);
  ST.stopped = null;
  function watchLong(kind) { clearTimeout(ST.stopTimer); ST.running = kind; ST.stopTimer = setTimeout(() => { if (ST.inflight && ST.running === kind && ui.stop) ui.stop.hidden = false; }, 1000); }
  function doneLong() { clearTimeout(ST.stopTimer); ST.running = null; if (ui.stop) ui.stop.hidden = true; }
  /** The step to mark: the Combine picked in the tree, else the last Combine of the part. */
  function stoppedStep() {
    const sel = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
    return sel?.type === 'combine' ? sel : [...ST.part.features].reverse().find((f) => f.type === 'combine') || null;
  }
  function stopBuild() {
    if (!ST.inflight) return;
    const k = ST.running === 'krn' ? krnKernel() : ST.running === 'exact' ? exact : null;
    const step = stoppedStep();
    if (k && k.stop()) ST.stopped = { id: step ? step.id : null };
  }
  /** What the request's failure handler does when the failure is Stop: true = handled. */
  function wasStopped(err) {
    if (!err || !err.stopped) return false;
    doneLong();
    ST.inflight = false; ST.again = false;
    ui.build.textContent = t('ui.combine.stopped_mark'); ui.build.className = 'pc-chip is-error';
    status(t('ui.combine.stopped'), true);
    renderTree();
    for (const w of waiters.splice(0)) w();
    status(t('ui.combine.stopped'), true);   // a waiting caller may have written its own line
    setTimeout(() => { if (ST.stopped && !ST.inflight) status(t('ui.combine.stopped'), true); }, 0);   // ... and one that answers later (Open's "Opened …", which fades by itself) must not take the words away
    return true;
  }
  ST.retryStopped = () => { ST.stopped = null; rebuild(); renderAll(); };
  function requestExact() {
    if (ST.inflight) { ST.again = true; return; }
    ST.inflight = true;
    // sketches are solved here too, so the page's part is the solved part the worker builds
    for (const f of ST.part.features) if (f.type === 'sketch') solveSketch(f.sketch);
    const t0 = performance.now();
    ui.build.textContent = t('app.build.rebuilding'); ui.build.className = 'pc-chip is-busy';
    watchLong('exact');
    exact.call('regen', { part: ST.part, upTo: upToNow() }).then((r) => {
      doneLong(); ST.stopped = null;
      ST.inflight = false;
      if (ST.again) { ST.again = false; requestExact(); return; }
      applyRegen(r, performance.now() - t0);
    }, (err) => {
      if (wasStopped(err)) return;
      doneLong();
      ST.inflight = false; ST.again = false;
      if (exact.state !== 'ready') return;   // a failed load is reported by onstate
      status(t('app.kernel.failed_on_part', { error: err.message }));
      ui.build.textContent = t('app.build.kernel_error'); ui.build.className = 'pc-chip is-error';
      for (const w of waiters.splice(0)) w();
    });
  }
  /** 0.12 KRN.1 phase 3 (the Exact Solids add-on): the part built through the kernel contract in krn-worker.js, behind the same seam
   *  as the exact kernel above (exact-client.js), with no OpenCascade. The answer has the mesh kernel's shape, so applyRegen() and every
   *  workspace read it as they read any rebuild. A part the contract cannot build comes back built whole by the mesh kernel, with the
   *  feature and the reason: said on the feature and in the status line, never passed off as exact. */
  ST.krnBroken = false;
  function requestKrn() {
    if (ST.inflight) { ST.again = true; return; }
    ST.inflight = true;
    for (const f of ST.part.features) if (f.type === 'sketch') solveSketch(f.sketch);
    const t0 = performance.now(), sentPart = ST.part;
    ui.build.textContent = t('app.build.rebuilding'); ui.build.className = 'pc-chip is-busy';
    watchLong('krn');
    krnKernel().call('regen', { part: ST.part, upTo: upToNow() }, {
      onProgress: (f) => { if (ST.inflight && !ST.again) ui.build.textContent = t('app.build.rebuilding_pct', { pct: Math.round(f * 100) }); },
    }).then((r) => {
      doneLong(); ST.stopped = null;
      ST.inflight = false;
      const X = krnAddon();
      if (ST.again || !X) { ST.again = false; rebuild(); return; }   // a newer part, or the add-on was switched off meanwhile
      const said = krnWords(r, X, sentPart);
      applyRegen(r, performance.now() - t0);
      showKernel();
      // after whatever line the action that asked for the rebuild writes ("Opened …"): a fallback is always said
      if (said) setTimeout(() => status(said, true), 0);
    }, (err) => {
      if (wasStopped(err)) return;
      doneLong();
      ST.inflight = false; ST.again = false;
      // the worker could not start or stopped: the mesh kernel builds the part from now on, and the status line says why
      console.warn('Exact Solids: the kernel worker failed; the mesh kernel builds the part', err);   // i18n-ignore: a developer's console line
      ST.krnBroken = true; krnDrop();
      const X = krnAddon();
      rebuild(); showKernel();
      if (X) status(X.t('status.worker_failed', { error: err && err.message ? err.message : String(err) }), true);
    });
  }
  onKrnSwitch(() => { ST.krnBroken = false; if (!krnAddon()) krnDrop(); showKernel(); if (ST.M && ST.mode !== 'assembly') rebuild(); });
  // FX.239: a file can be opened before the solid kernel has loaded (SuperCad Studio hands the Parts view its project file at once). rebuild() does
  // nothing until then, so "built" first waits for the kernel, whose arrival rebuilds the part that is open by then.
  function built() { return ready.then(() => new Promise((res) => { if (!ST.inflight && !ST.again && !ST.measured?.busy) res(); else waiters.push(res); })); }

  /** 0.8 DC.117: the display bodies add-ons placed (part.addonBodies) drawn as scene overlays; called after every rebuild, undo, open and workspace change. */
  const bodyOverlays = new Set();
  function syncAddonBodies() {
    const want = new Map();
    for (const [a, groups] of Object.entries(ST.part.addonBodies || {})) for (const [g, def] of Object.entries(groups)) want.set('addon-bodies:' + a + ':' + g, def);
    for (const key of [...bodyOverlays]) if (!want.has(key)) { ST.view.setOverlay(key, null); bodyOverlays.delete(key); }
    for (const [key, def] of want) {
      const old = ST.view.overlays.get(key);
      if (old && old.userData.def === def) continue;   // the same data: already drawn
      const obj = AB.groupObject(THREE, def);
      obj.userData.def = def;
      ST.view.setOverlay(key, obj); bodyOverlays.add(key);
    }
    ST.view.setExtraBounds(AB.boundsOf(ST.part));
  }
  /** 0.14 MW.248: files imported as reference bodies, drawn see-through in the reference tint (a view piece: no kernel builds them). */
  const refImportOverlays = new Set();
  function showReferenceImports() {
    const list = referenceImports(ST.part);
    for (const key of [...refImportOverlays]) { ST.view.setOverlay(key, null); refImportOverlays.delete(key); }
    for (const q of list) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(q.positions, 3));
      g.setIndex(new THREE.BufferAttribute(q.indices, 1));
      g.computeVertexNormals();
      const picked = ST.refSel === q.id;   // the one picked in the view or chosen in the Bodies list: a little stronger
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: ST.view.token('--layer-ochre', '#b7791f'), roughness: 0.75, metalness: 0.05, transparent: true, opacity: picked ? 0.6 : 0.35, side: THREE.DoubleSide, depthWrite: false, ...(picked ? { emissive: ST.view.token('--layer-ochre', '#b7791f'), emissiveIntensity: 0.35 } : {}) }));
      mesh.renderOrder = 4;   // pickable (view3d.js pickHits, kind 'refbody'), not part of the solid
      mesh.userData.refImport = q.id; mesh.userData.refFeature = q.feature;
      const key = 'refimport:' + q.id; ST.view.setOverlay(key, mesh); refImportOverlays.add(key);
    }
    if (list.length) {   // Fit and the views frame them too
      const old = ST.view.extraBox, b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
      for (const q of list) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], q.bbox.min[k]); b.max[k] = Math.max(b.max[k], q.bbox.max[k]); }
      if (old) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], old.min.getComponent(k)); b.max[k] = Math.max(b.max[k], old.max.getComponent(k)); }
      ST.view.setExtraBounds(b);
    }
  }
  /** 0.14 MW.248: pick a reference body (a click on it, or its row in the Bodies list): it is selected and drawn a little stronger. */
  function selectReferenceBody(id) {
    const q = referenceImports(ST.part).find((x) => x.id === id);
    if (!q) return;
    ST.refSel = id; ST.pick = null; ST.multi = []; ST.view.setHighlight(null);
    showReferenceImports();
    ST.sel = null;   // the part panel stays: its Bodies row is lit, with Reference body, Select and Delete
    renderAll();
    status(t('refbody.selected', { name: bodyLabel(ST.part, id) }), true);
  }
  /** 0.15: the cells of the selected Boundary fill, see-through through the part (kept ones stronger). A view piece, not the solid. */
  const fillOverlays = new Set();
  function showFillCells() {
    if (!ST.view) return;
    for (const key of fillOverlays) ST.view.setOverlay(key, null);
    fillOverlays.clear();
    if (ST.ws !== WS.DESIGN || (ST.mode !== 'model' && ST.mode !== 'pick') || ST.sel?.kind !== 'feature') return;
    const cells = ST.regen?.results.get(ST.sel.id)?.info?.boundary?.cells;
    cells?.forEach((c, k) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(c.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(c.indices), 1));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c.n !== null ? '#e8710a' : '#1a73e8', transparent: true, opacity: c.n !== null ? 0.45 : 0.25, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      mesh.renderOrder = 5;
      mesh.userData.fillCell = k;
      const key = 'fill:' + k; ST.view.setOverlay(key, mesh); fillOverlays.add(key);
    });
  }
  /** MW.920: a red ring where a loft section (or a pair of sections) crosses. While its sketch is being edited the ring stays, so the
   *  place can be fixed; the rebuild after the fix takes it away. */
  const crossMarks = new Map();   // feature id → { p, x, y, r, sketch }
  function showCrossMarks() {
    if (!ST.view) return;
    const editing = ST.mode === 'sketch' ? ST.editing : null;
    for (const [id, at] of [...crossMarks]) if (!(editing && at.sketch === editing && ST.part.features.some((f) => f.id === id))) crossMarks.delete(id);
    for (const [id, r] of ST.regen?.results || []) if (r.status === 'error' && r.at) crossMarks.set(id, r.at);
    for (const key of [...ST.view.overlays.keys()]) if (key.startsWith('cross:') && !crossMarks.has(key.slice(6))) ST.view.setOverlay(key, null);
    if (ST.ws !== WS.DESIGN) return;
    for (const [id, at] of crossMarks) ST.view.setRing('cross:' + id, { o: at.p, x: at.x, y: at.y, r: at.r, color: '#d93025' });
  }
  /** 0.14 MW.414: the Flush Emboss fills, drawn in their color beside the part (a view piece, not part of the solid). */
  const inlayOverlays = new Set();
  function showInlays() {
    const list = inlaysOf(ST.part, ST.regen);
    for (const key of [...inlayOverlays]) { ST.view.setOverlay(key, null); inlayOverlays.delete(key); }
    for (const q of list) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(q.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(q.indices), 1));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: q.color, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      mesh.userData.inlay = q.color;
      const key = 'inlay:' + q.id; ST.view.setOverlay(key, mesh); inlayOverlays.add(key);
    }
    for (const f of ST.part.features) {   // 0.15 MW.648: the squares of a QR code drawn dark, so the code reads on screen (a view piece too)
      const tint = f.type === 'qrcode' && ST.regen?.results.get(f.id)?.status === 'ok' ? ST.regen.results.get(f.id).info?.qr?.tint : null;
      if (!tint) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(tint.positions, 3));
      g.setIndex(new THREE.BufferAttribute(tint.indices, 1));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#111111', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      mesh.userData.qrTint = f.id;
      const key = 'qrcode:' + f.id; ST.view.setOverlay(key, mesh); inlayOverlays.add(key);
    }
  }
  // ---------------------------------------------------------------- shape lock (0.15 MW.678)
  // The tools that reshape are greyed out for a locked body; a cut, a pattern, an equation or an edit of an earlier step can still
  // reach one, so the rebuilt part is compared with the one before and a change that reshaped a locked body is taken back.
  let lockRef = null;   // { h (the history it is of), top (its last undo step then), prints }
  ST.lockRefusals = 0; ST.lockSaid = '';
  const fullBuild = () => upToNow() === null || upToNow() === undefined ? (ST.part.rollback ?? null) === null : false;
  const takeLockRef = () => { lockRef = { h: hist.h, top: hist.undoStack.at(-1) ?? null, prints: lockPrints(ST.part, ST.regen) }; };
  /** After a rebuild `r`: true when it broke a lock, the change was undone and the part is being built again. */
  function guardLocks(r) {
    const ref = lockRef;
    if (!ref || ref.h !== hist.h || !ref.prints.size || !r.faceBody || !fullBuild()) return false;
    if ((hist.undoStack.at(-1) ?? null) === ref.top || (ref.top && !hist.undoStack.includes(ref.top))) return false;   // no newer step (or an undo)
    const id = lockBroken(ST.part, r, ref.prints);
    if (!id) return false;
    const said = t('bodies.locked.refused', { name: bodyLabel(ST.part, id) });
    let undone = false;
    while (hist.undoStack.length && (hist.undoStack.at(-1) ?? null) !== ref.top) { const u = hist.undo(ST.part); if (!u) break; ST.part = u.part; undone = true; }
    if (!undone) return false;
    hist.redoStack.length = 0;
    ST.lockRefusals++; ST.lockSaid = said;
    if (ST.editing && !P.featureById(ST.part, ST.editing)) { ST.editing = null; ST.mode = 'model'; }
    else if (ST.mode === 'pick') endPick();
    if (ST.sel?.kind === 'feature' && !P.featureById(ST.part, ST.sel.id)) ST.sel = null;
    ST.pick = null; ST.multi = []; ST.view.setHighlight(null);
    rebuild(); renderAll();
    status(said, true);
    setTimeout(() => status(said, true), 60);   // after whatever the refused action says when its rebuild is in
    return true;
  }
  /** 0.15 MW.746: the colors given to single faces, on the view; a face that is gone shows none, said once. */
  function showFaceColors() {
    const r = ST.regen, list = ST.part.faceColors;
    ST.view.setOwnColors(triangleColors(list, r?.faces, r?.mesh));
    if (!list?.length || !r || !fullBuild() || (r.mesh && !(r.faces && named()))) return;
    const n = matchFaces(list, r.mesh ? r.faces : []).missing;   // no solid at all: every colored face is gone
    if (n && n !== ST.faceColorsGone) setTimeout(() => status(t('facecolor.gone', { n }), true), 150);
    ST.faceColorsGone = n;
  }
  /** Color faces of the part (indexes into regen.faces), or take their color away (null): one undo step, no rebuild. */
  function colorFaces(indexes, color) {
    if (!ST.regen?.faces) return;
    const next = withFaceColor(ST.part.faceColors, ST.regen.faces, indexes, color);
    if (JSON.stringify(next) === JSON.stringify(ST.part.faceColors || [])) return;
    commitView(t(color ? 'facecolor.undo' : 'facecolor.undo_clear'), () => { if (next.length) ST.part.faceColors = next; else delete ST.part.faceColors; });
    showFaceColors();
    renderProps();
    status(t(color ? 'facecolor.done' : 'facecolor.cleared', { n: indexes.length }));
  }
  /** 0.16 MW.1188: a Combine set to One at a time that failed on a tool: that tool body is painted as the picked thing. */
  function paintFailedTool(r) {
    const bad = [...(r.results || new Map()).values()].find((x) => x.status === 'error' && x.tool);
    const m = ST.view.data;
    if (!bad || !r.faceBody || !m || !m.triFace) return;
    const tris = [];
    for (let k = 0; k < m.triFace.length; k++) if (r.faceBody[m.triFace[k]] === bad.tool) tris.push(k);
    if (tris.length) { ST.pick = null; ST.view.setHighlight({ tris }); ST.failedTool = bad.tool; } else ST.failedTool = null;
  }
  function applyRegen(r, ms) {
    if (guardLocks(r)) return;
    // ORS4.20: sketches whose projected edges moved with the part (a worker's build changed its own copy)
    for (const [id, sk] of r.followed || []) { const f = P.featureById(ST.part, id); if (f && f.sketch && f.sketch !== sk) f.sketch = sk; }
    ST.regen = r;
    // 0.16 MW.934: what the rebuild did with component instances, after whatever line the action that asked for it writes
    const made = r.components;
    if (made && made.built + made.stepwise > 0) setTimeout(() => status(t(made.on ? 'comp.cache.report' : 'comp.cache.report_off', { built: made.built + made.stepwise, reused: made.reused }), true), 0);
    // a value being dragged or previewed has no undo step yet: a lock it would break is still held against the step that follows
    // without separate bodies (Exact Solids off) a lock cannot be checked: said once per part, and nothing is held against later steps
    if (r.mesh && !r.faceBody?.length && lockedIds(ST.part).length) {
      lockRef = null;
      if (ST.lockUnchecked !== ST.part) { ST.lockUnchecked = ST.part; setTimeout(() => status(t('bodies.locked.unchecked'), true), 120); }
    }
    if (r.faceBody?.length && fullBuild() && !(ST.holdProps && lockRef?.h === hist.h && lockBroken(ST.part, r, lockRef.prints))) takeLockRef();
    stepPreview?.hide(true);   // 0.14 MW.257 (MW.324: also ends a look the slider holds): the shape under the pointer was of the part before this rebuild
    decorateScripts(ST.part, r);   // 0.14 MW.434
    if (ST.addonsReady) decorateAddonFeatures(ST.part, r);   // 0.12 ORS4.18: "add-on missing" on the features nobody is building
    ST.problemsSync?.();
    if (ST.part.expects && ST.part.expects.length && ST.mode !== 'assembly') paramsUI.render();   // 0.13 MW.52: the ticks follow the rebuild
    ST.shellKit?.changed();
    hideBent();   // 0.14 MW.184
    ST.view.setMesh(ST.regen.mesh);
    showFaceColors();   // 0.15 MW.746
    showInlays();   // 0.14 MW.414
    showCrossMarks();   // MW.920
    if (ST.bodyFocus) { ST.bodyFocus = null; status(''); }   // 0.14 MW.175: a change to the part ends stepping through bodies
    showBodies();
    ST.shapePv?.sync();   // 0.16 MW.1152: a ready shape's Cut or Intersect colors follow the rebuild
    syncAddonBodies();
    showReferenceImports();   // 0.14 MW.248
    sayJoinedReferences();
    syncPlanes();   // the first solid makes the base planes step back (0.6 PU.4), also when the exact kernel answers later
    syncHandles();  // the handle follows the rebuilt feature (0.6 PU.2)
    SUI.showSheets(ST.regen);
    ST.measure?.refresh(); ST.section?.refresh(); ST.draft?.refresh(); ST.hairs?.refresh(); ST.continuity?.refresh(); ST.compare?.refresh(); ST.notes?.refresh(); ST.annot?.refresh(); ST.checks?.refresh(); ST.holes?.refresh(); ST.sheetCheck?.refresh(); ST.makeCheck?.refresh(); ST.spots?.refresh(); ST.conn?.follow();   // 0.14 MW.270: before the tree, so a spot off its surface is marked
      // 0.13 MW.65: notes follow their faces, edges and corners
    if (ST.pick && (ST.pick.kind === 'face' || ST.pick.kind === 'body' || ST.pick.kind === 'point')) { ST.pick = null; ST.view.setHighlight(null); }
    if (ST.pick && ST.pick.kind === 'edge' && named() && ST.pick.ref) { const i = findEdge(ST.regen.edges, ST.pick.ref); ST.pick = i >= 0 ? edgePick(i) : null; }
    ST.multi = ST.multi.map((m) => (m.kind === 'edge' && named() ? (findEdge(ST.regen.edges, m.ref) >= 0 ? edgePick(findEdge(ST.regen.edges, m.ref)) : null) : null)).filter(Boolean);
    showMarks();
    paintFailedTool(ST.regen);
    const errs = [...ST.regen.results.values()].filter((x) => x.status === 'error').length;
    ui.build.textContent = errs ? t('app.build.failing', { n: errs }) : ST.mode === 'sketch' ? '' : t('app.build.rebuilt', { ms: Math.round(ms) });
    ui.build.className = 'pc-chip ' + (errs ? 'is-error' : 'is-ok');
    if (ST.editing && ST.mode === 'sketch') ST.lastSolve = solveSketch(editingFeature().sketch);
    show3DSketches();
    renderTree();
    renderFacts();
    if (ST.mode === 'sketch') { showSketchState(); editor.draw(); }
    else if (!ST.holdProps) keepFocus(() => renderProps());   // 0.15 MW.605: not while a value is dragged (a new panel would drop the slider from under the pointer)
    updateTools();
    if (ST.ws !== WS.DESIGN) wsCall('rebuilt', host);
    ST.addons?.changed('rebuild');   // add-ons' part.onChange (an undo and an open rebuild too)
    ST.repick?.render();   // MW.946: new picks learn their piece; lost ones are listed
    ST.measured?.after();   // 0.16 MW.899: the parameters measured on the part; may build once more
    if (!ST.measured?.busy) for (const w of waiters.splice(0)) w();
  }

  /** 0.14 MW.248: a join that made a normal body out of a reference body is said once, when it appears. */
  let joinedSaid = '';
  function sayJoinedReferences() {
    const words = mixedJoins(ST.part, ST.regen).map((j) => t('refbody.joined', { feature: P.featureById(ST.part, j.feature)?.name || '' })).join(' ');
    if (words === joinedSaid) return;
    joinedSaid = words;
    if (words) status(words, true);
  }

  /** Re-render a panel without losing the keyboard's place in it. */
  function keepFocus(fn) {
    const a = ui.props.ownerDocument.activeElement;   // the panel may be in the panels window
    const inProps = a && ui.props.contains(a);
    const all = inProps ? [...ui.props.querySelectorAll('input, select, button')] : [];
    const i = all.indexOf(a);
    fn();
    if (inProps && i >= 0) { const b = [...ui.props.querySelectorAll('input, select, button')][i]; if (b) b.focus({ preventScroll: true }); }
  }

  function commit(label, fn) {
    hist.push(ST.part, label);
    const r = fn();
    const stale = refreshComponents(ST.part);   // 0.16 MW.933: instances whose inputs now come to other numbers are built again
    ST.dirty = true;
    rebuild();
    renderAll();
    if (stale.length) status(t('comp.ui.not_updated', { list: stale.map((x) => `${x.name} (${x.error})`).join('; ') }), true);
    return r;
  }

  /** A change that only touches how bodies are named or shown (part.bodyInfo): one undo step, no rebuild. */
  function commitView(label, fn) {
    hist.push(ST.part, label);
    const r = fn();
    ST.dirty = true;
    if (!ST.inflight && ST.regen?.faceBody && fullBuild()) takeLockRef();   // MW.678: a lock or unlock counts from here
    refreshHidden();
    ST.checks?.redraw(); ST.problemsSync?.();   // 0.14 MW.397: a check's state changed: its card and the broken count follow
    return r;
  }
  /** 0.14 MW.175: hidden, see-through, not pickable, triangles and the body in focus while stepping, drawn. */
  function showBodies() {
    const h = hiddenGeometry(ST.part, ST.regen, ST.bodyFocus), look = bodyLook(ST.part, ST.regen, ST.bodyFocus);
    // 0.15 MW.858: See-through in Split changes only the look handed to the view; the part keeps what the person set
    const see = splitSeeState();
    splitSeeShown = see?.key || '';
    const cpvLook = ST.cpvSee && ST.regen?.faceBody ? seeThroughLook(look, ST.regen, ST.cpvSee) : null;   // 0.16 MW.1152: the bodies of a Combine preview are see-through (display only)
    ST.view.setHidden(h, see ? seeThroughLook(look, ST.regen, see.f ? splitCutIds(see.f.id, see.f.body, ST.regen?.bodies) : null) : cpvLook || look);
    ST.view.setCutMarks?.(!see ? null : see.f ? { faces: splitCutFaces(see.f.id, ST.regen?.faces).filter((i) => !h?.faces.has(i)) } : { lines: see.lines });
    return { h, look };
  }
  // ---------------------------------------------------------------- Split › See-through (0.15 MW.858): display only, never in the file
  let splitSeeDialog = null, splitSeeShown = '';   // { lines } while the Split for printing window is open with the tick on
  /** What is being cut and shown see-through now: the Split step whose panel is open, or the whole part for the window; null = nothing. */
  function splitSeeState() {
    if (splitSeeDialog) return { key: 'window:' + splitSeeDialog.lines.join(','), lines: splitSeeDialog.lines };
    if (!settings.splitSeeThrough || ST.ws !== WS.DESIGN || (ST.mode !== 'model' && ST.mode !== 'pick')) return null;
    const id = ST.mode === 'pick' ? ST.editing : ST.sel?.kind === 'feature' ? ST.sel.id : null;
    const f = id ? P.featureById(ST.part, id) : null;
    return f?.type === 'split' && !f.suppressed ? { key: 'step:' + f.id, f } : null;
  }
  function syncSplitSee() { if ((splitSeeState()?.key || '') !== splitSeeShown) showBodies(); }
  ST.splitSee = {
    get on() { return !!settings.splitSeeThrough; },
    set(on) { settings.splitSeeThrough = !!on; persistSettings(); syncSplitSee(); },
    dialog(spec) { splitSeeDialog = spec; syncSplitSee(); },
  };
  /** The view and the picks follow which bodies are hidden now (commitView; going to a saved view, which is no undo step). */
  function refreshHidden() {
    const { h, look } = showBodies();
    // 0.14 MW.175: a pick on a body that is now not pickable goes too
    const no = look?.nopick;
    if (no && ST.pick && (ST.pick.kind === 'body' || ST.pick.kind === 'point' || (ST.pick.kind === 'face' && (no === 'all' || no.has(ST.pick.face))) || (ST.pick.kind === 'edge' && (no === 'all' || look.noEdges?.has(ST.pick.edge))))) { ST.pick = null; ST.view.setHighlight(null); }
    if (no) ST.multi = ST.multi.filter((m) => no !== 'all' && !(m.kind === 'face' ? no.has(m.face) : look.noEdges?.has(m.edge)));
    // a pick on a body that is now hidden goes
    if (h && ST.pick && ST.pick.kind === 'body') { ST.pick = null; ST.view.setHighlight(null); }
    if (h && ST.pick && ST.pick.kind === 'face' && h.faces.has(ST.pick.face)) { ST.pick = null; ST.view.setHighlight(null); }
    if (h && ST.pick && ST.pick.kind === 'edge' && h.edges.has(ST.pick.edge)) { ST.pick = null; ST.view.setHighlight(null); }
    if (h) ST.multi = ST.multi.filter((m) => !(m.kind === 'face' ? h.faces.has(m.face) : h.edges.has(m.edge)));
    showMarks();
    renderAll();
  }

  function sketchCommit(label, fn, { squash = false } = {}) {
    if (ST.blockEdit) {   // 0.14 MW.334: editing a block's definition alone: its edits are written back at Finish (one undo step)
      const b = ST.blockEdit.sk, before = JSON.stringify(b);
      try { fn(b); } catch (err) { ST.blockEdit.sk = JSON.parse(before); throw err; }
      ST.lastSolve = solveSketch(b); showSketchState(); renderProps(); updateTools();
      return;
    }
    const f = editingFeature();
    if (!f) return;
    const before = JSON.stringify(f.sketch);
    if (!squash) hist.push(ST.part, label);
    try { fn(f.sketch); } catch (err) { f.sketch = JSON.parse(before); if (!squash) hist.undoStack.pop(); throw err; }
    ST.dirty = true;
    ST.lastSolve = solveSketch(f.sketch);
    if (ST.lastSolve.conflicts.length) status(t('app.sketch.over_conflict', { list: [...new Set([...ST.lastSolve.conflicts, ...ST.lastSolve.redundant])].map((id) => describeC(f.sketch, id)).join(', ') }), true);
    else if (ST.lastSolve.redundant.length) status(t('app.sketch.over_redundant', { n: ST.lastSolve.redundant.length, list: ST.lastSolve.redundant.map((id) => describeC(f.sketch, id)).join(', ') }), true);
    rebuild();
    renderProps();
    ST.codeView?.sync();   // 0.16 MW.936
    updateTools();
  }

  const describeC = (sk, id) => { const c = sk.constraints.find((k) => k.id === id); return c ? S.describe(c, f3) : id; };

  const { isFlatFace, edgeHover, edgePick, facePickAt, showMarks, refFeature, startPick, endPick, pickRef, pickFromSet, selectParallel, syncParallel, selectByRule, selectTangent, selectLoop, selectSharp, syncChain } = mountPick({
    ST, status, exact, named, exactWhy, rebuild, commit, renderAll, focusStage, notInDesign,
    ui, DESIGN: WS.DESIGN, get renderProps() { return renderProps; },   // 0.14 MW.120
    get exitSketch() { return exitSketch; },
    get PICKERS() { return PICKERS; },
    get PICK_ON_MESH() { return PICK_ON_MESH; },
    get FACE_PICKERS() { return FACE_PICKERS; },
  });

  /** MW.922: the name of the face or edge under the pointer, beside it (the names a script and `partcraft names` use). */
  let nameTag = null;
  function hoverName(h, e) {
    let text = '';
    if (h && e && ST.ws === WS.DESIGN && (ST.mode === 'model' || ST.mode === 'pick' || ST.mode === 'assembly')) {
      if (ST.mode === 'assembly') text = h.inst ? ST.asm?.instances.find((i) => i.id === h.inst)?.name || '' : '';
      else if (h.kind === 'face') { const f = ST.regen?.faces?.[h.face]; if (f?.name && f.name !== '?') text = namer(ST.part)(f.name); }
      else if (h.kind === 'edge') { const g = ST.regen?.edges?.[h.edge]; if (g?.faces && !g.faces.includes('?')) text = edgeLabel(namer(ST.part), g); }
    }
    if (!text) { if (nameTag) nameTag.hidden = true; return; }
    const stage = ui.gl.parentElement;
    if (!nameTag) { nameTag = el('div', { className: 'pc-hovername', 'aria-hidden': 'true' }); stage.append(nameTag); }
    nameTag.textContent = text;
    nameTag.hidden = false;
    const box = stage.getBoundingClientRect(), x = e.clientX - box.left + 14, y = e.clientY - box.top + 18;
    nameTag.style.left = Math.max(0, Math.min(x, box.width - nameTag.offsetWidth - 4)) + 'px';
    nameTag.style.top = Math.max(0, Math.min(y, box.height - nameTag.offsetHeight - 4)) + 'px';
  }

  function onHover(h, e) {
    hoverName(h, e);
    if (h?.kind === 'refbody') { ST.view.setHover(null); return; }   // 0.14 MW.248
    if (ST.placing?.active) { ST.placing.hover(h, e); return; }   // 0.14 MW.268
    if (ST.keep?.active) { ST.keep.hover(h, e); return; }   // 0.15 MW.468
    if (ST.clarify?.isOpen()) return;   // 0.13 MW.12: the clarify list is lighting its own row
    if (ST.addons?.hover(h)) return;   // an add-on is picking faces: the face under the pointer is lit
    if (ST.measure?.active) return;   // measure-ui.js shows its own snap preview
    if (ST.compare?.active) { ST.view.setHover(null); return; }   // 0.14 MW.147
    if (ST.annot?.picking && ST.mode === 'model') { ST.view.setHover(ST.annot.hover(h)); return; }   // 0.14 MW.405
    if ((ST.notes?.cmdActive && (ST.mode === 'model' || ST.mode === 'assembly')) || (ST.spots?.picking && ST.mode === 'model')) { const nh = ST.notes?.hover(h) ?? null; ST.view.setHover(nh); return; }
    if (ST.ws !== WS.DESIGN) { if (ST.ws.onHover) wsCall('onHover', h, host); else ST.view.setHover(null); return; }
    if (ST.mode === 'sketch' || ST.mode === 'drawing') return;
    if (ST.mode === 'pick') {
      const picked = P.featureById(ST.part, ST.editing), type = picked?.type;
      if (type === 'chamfer' && picked.mode === 'corner') { const v = e && named() ? ST.view.vertexAt(e.clientX, e.clientY) : null; ST.view.setHover(v ? { kind: 'point', p: v.p } : null); return; }   // MW.769: the corner a click takes
      const fullRound = type === 'fillet' && Array.isArray(picked.full);   // MW.891: faces, not edges
      if (!fullRound && (type === 'fillet' || type === 'chamfer' || type === 'edgeprofile') && h?.kind === 'face' && (e?.altKey || faceClick.on)) { ST.view.setHover({ tris: h.tris }); return; }   // MW.653: a click here takes the face's edges
      const want = FACE_PICKERS.has(type) || fullRound ? 'face' : 'edge';
      ST.view.setHover(h && h.kind === want ? (want === 'edge' ? edgeHover(h) : { tris: h.tris }) : null);
      return;
    }
    if (ST.mode === 'assembly') { ST.view.setHover(!ST.placer?.active && h && h.kind === 'face' && h.inst ? { tris: h.tris, data: h.data, matrix: h.matrix } : null); return; }
    if (ST.mode === 'model' && ST.draft?.reading && h?.kind === 'face' && !(DUI.slot || BUI.slot || SH.picking || SUI.picking)) { ST.view.setHover(null); return; }   // 0.14 MW.261: the hover tint would hide the curvature map
    if (selFilter.isOn() && sfFree() && filterHover(h)) return;   // 0.13 MW.10
    if (h && h.kind === 'ref') { ST.view.setHover(null); return; }
    if (h && h.kind === 'plane') { ST.view.setHover(null); ST.view.setPlaneState(ST.sel?.kind === 'plane' ? ST.sel.name : null, h.name); return; }
    ST.view.setPlaneState(ST.sel?.kind === 'plane' ? ST.sel.name : null, null);
    if (!h) { ST.view.setHover(null); return; }
    if (h.kind === 'edge') { ST.view.setHover(edgeHover(h)); return; }
    ST.view.setHover({ tris: h.tris });
  }

  function onPick(h, e) {
    if (h?.kind === 'refbody') { selectReferenceBody(h.id); return; }   // 0.14 MW.248: an imported reference body (the view offers it only while a plain pick is wanted)
    if (ST.refSel) { ST.refSel = null; showReferenceImports(); }
    if (bentShown()) return;   // 0.14 MW.184: the bent picture is only looked at; picks are of the flat part, which is hidden
    if (ST.placing?.active) { ST.placing.pick(h, e); return; }   // 0.14 MW.268
    if (ST.keep?.active) { if (ST.keep.valid()) { ST.keep.pick(h, e); return; } ST.keep.stop(); }   // 0.15 MW.468
    if (ST.printCopiesPick) {   // 0.16 MW.1113: a face of the part clicked to go down on the plate (the window is closed meanwhile)
      const w = ST.printCopiesPick;
      if (!h || h.kind !== 'face' || !h.normal) { status(t('mw62.pick_face')); return; }
      ST.printCopiesPick = null; w.done(h.normal); return;
    }
    if (ST.addons?.pick(h, e)) return;   // an add-on is picking faces (add-on API 1.3 api.view)
    if (ST.section?.picking && ST.section.pick(h)) return;
    if (ST.draft?.picking && ST.draft.pick(h)) return;
    if (ST.stackup?.picking) { ST.stackup.pick(h, e); return; }
    if (ST.motion?.picking) { ST.motion.pick(h, e); return; }
    if (ST.contactStudy?.picking) { ST.contactStudy.pick(h, e); return; }
    if (ST.measure?.active && ST.mode === 'assembly' && ST.unloadedHit?.(h, e)) return;   // 0.14 MW.575: a click on an unloaded box loads that part first
    if (ST.measure?.active) { ST.measure.pick(h, e); return; }
    if (ST.compare?.active) { ST.compare.pick(h, e); return; }   // 0.14 MW.147: the distance at that spot
    if (!ST.pendingSketch && ST.mode === 'model' && ST.conn?.onPick(e)) return;   // 0.14 MW.370: a click on a connector's mark
    if (ST.spots?.picking && ST.mode === 'model' && ST.spots.pick(h, e)) return;   // 0.14 MW.270: Named spot
    if (ST.annot?.picking && ST.mode === 'model' && ST.annot.pick(h, e)) return;   // 0.14 MW.405: Datum, Tolerance frame, Size note
    if (ST.notes?.cmdActive && (ST.mode === 'model' || ST.mode === 'assembly') && ST.notes.pick(h, e)) return;   // 0.13 MW.65: the Note command
    if (ST.mode === 'assembly' && ST.asmTools?.pick(h)) return;
    if (ST.ws !== WS.DESIGN) { wsCall('onPick', h, host, e); return; }
    if (ST.mode === 'sketch' || ST.mode === 'drawing') return;
    if (ST.mode === 'assembly') { asmPick(h, e); return; }
    if (ST.mode === 'pick') { pickRef(h, e); return; }
    if (patternSkip.onPick(h)) return;   // 0.13 MW.5: "Click copies in the view" is armed on the selected pattern
    if (DUI.onPick(h, e)) return;   // a reference slot of a Design feature panel was waiting for this click
    if (SUI.onPick(h, e)) return;   // a Gordon surface's "Pick edges" slot (surface-ui.js)
    if (SH.onPick(h, e)) return;   // a flange's edge slot (sheet-ui.js)
    if (BUI.onPick(h, e)) return;   // a body tool's slot: bodies, points, axes, planes, path edges (bodies-ui.js)
    if (settings.sizesOnClick && !ST.pendingSketch && ST.mode === 'model' && !ST.editing && e && !e.shiftKey && !e.ctrlKey && !e.metaKey && ST.view.sketchAt) {   // 0.16 MW.1154: a click on a drawn sketch line shows that sketch's sizes
      const sk = sketchHitMaker(ST.part, ST.regen, { kind: 'sketchline', sketch: ST.view.sketchAt(e.clientX, e.clientY) });
      if (sk) { ST.pick = null; ST.view.setHighlight(null); ST.sizesFor = sk; syncHandles(); return; }
    }
    if (!ST.pendingSketch && ST.draft?.reading && ST.draft.read(h, e)) return;   // 0.14 MW.261: curvature at the clicked point
    if ((e?.ctrlKey || e?.metaKey) && !e.shiftKey && named() && h && ctrlPick(h)) return;   // 0.14 MW.214: Ctrl+click adds a pick of any kind (a mixed selection)
    if (selFilter.isOn() && sfFree() && h && (h.kind === 'point' || (h.kind === 'face' && !h.inst && !selFilter.allows('faces')))) { filterPick(h); return; }   // 0.13 MW.10
    if (h && h.kind === 'ref') {
      const rf = P.featureById(ST.part, h.id);
      if (ST.pendingSketch && rf?.type === 'plane') { startSketchOn({ kind: 'ref', feature: rf.id }); return; }
      if (rf) { ST.pick = null; ST.view.setHighlight(null); selectFeature(rf.id); }
      return;
    }
    if (e?.shiftKey && named() && h && (h.kind === 'edge' ? h.edge !== undefined : h.kind === 'face' && h.face !== undefined)) {
      // Shift+click collects edges (for Fillet / Chamfer) or faces (for Shell)
      const add = h.kind === 'edge' ? edgePick(h.edge) : facePickAt(h.face);
      if (ST.multi.length && ST.multi[0].kind !== add.kind) ST.multi = [];
      if (ST.pick && ST.pick.kind === add.kind && !ST.multi.length && (ST.pick.kind === 'edge' ? ST.pick.edge !== undefined : ST.pick.face !== undefined)) ST.multi.push(ST.pick.kind === 'edge' ? edgePick(ST.pick.edge) : facePickAt(ST.pick.face));
      const at = ST.multi.findIndex((m) => (m.kind === 'edge' ? m.edge === add.edge : m.face === add.face));
      if (at >= 0) ST.multi.splice(at, 1); else ST.multi.push(add);
      ST.pick = null; ST.view.setHighlight(null);
      showMarks(); renderProps();
      status(t(add.kind === 'edge' ? 'app.pick.multi_edges' : 'app.pick.multi_faces', { n: ST.multi.length }));
      return;
    }
    if (ST.multi.length) { ST.multi = []; showMarks(); }
    if (!h) {
      ST.pick = null; ST.view.setHighlight(null);
      sizesPick(null); syncHandles();   // 0.16 MW.1069
      if (!refFeature()) { ST.sel = null; ST.view.setPlaneState(null, null); renderProps(); renderTree(); }
      if (ST.pendingSketch) status(t('app.sketch.pick_plane'), true);
      return;
    }
    if (h.kind === 'plane') {
      ST.pick = null; ST.view.setHighlight(null); sizesPick(null); syncHandles();
      ST.sel = { kind: 'plane', name: h.name };
      ST.view.setPlaneState(h.name, null);
      renderTree(); renderProps();
      if (ST.pendingSketch) startSketchOn({ kind: 'base', name: h.name });
      return;
    }
    if (h.kind === 'edge') {
      ST.pick = named() && h.edge !== undefined ? edgePick(h.edge) : { kind: 'edge', a: h.a, b: h.b };
      ST.view.setHighlight(edgeHover(h));
      renderProps();
      sizesPick(h); syncHandles();   // 0.16 MW.1069
      return;
    }
    const flat = isFlatFace(h);
    let ref;
    if (named() && h.face !== undefined) {
      const f = ST.regen.faces[h.face];
      ref = flat ? (f?.name ? refForName(f.name) : { kind: 'fixed', o: f.o.map((v) => +v.toFixed(9)), n: f.n.map((v) => +v.toFixed(12)) }) : null;
      if (flat && f) h = { ...h, normal: f.n };
    } else ref = flat && h.feature ? faceRefAt(ST.regen, h.feature, h.normal, h.point) : flat ? { kind: 'fixed', o: h.point, n: h.normal } : null;
    ST.pick = { kind: 'face', ...h, flat, ref, info: named() && h.face !== undefined ? ST.regen.faces[h.face] : null };
    ST.view.setHighlight({ tris: h.tris });
    if (!refFeature()) { ST.sel = null; ST.view.setPlaneState(null, null); renderTree(); }
    renderProps();
    sizesPick(h); syncHandles();   // 0.16 MW.1069
    if (ST.pendingSketch) {
      if (flat) startSketchOn(ref);
      else status(t('app.sketch.face_curved'), true);
    }
  }



  const imported = mountImported({   // the read-only history of an opened file (history-imported-ui.js)
    ST, status, commit, built, renderAll: () => renderAll(), renderTree: () => renderTree(), setClip: (c) => setClip(c),
    focusNode: (sel) => setTimeout(() => ui.tree.querySelector(sel)?.focus(), 0),
  });
  const { startSketch, startSketchOn, editSketch, exitSketch, showSketchState, planeLabel, show3DSketches } = mountSketch({
    imported,
    ST, ui, editor, tokens, status, currentFrame, rebuild, commit, endPick, renderAll, updateTools, focusStage, notInDesign,
    get syncPlanes() { return syncPlanes; },
    get DUI() { return DUI; },
    get SH() { return SH; },   // 0.14 MW.137: the crosses of a flange's point pick
    ask,   // 0.13 ORS4.23: Replace sketch asks which one
  });
  // 0.14 MW.233: Fully define, its offer when a sketch is finished, and the Offset dimension's menu
  ST.define = mountSketchDefine({ ST, root: ui.gl.parentElement, editor, settings, ask, status, sketchCommit, editingFeature, editSketch, f3, entityName: (sk, id) => entityName(sk, id) });








  ST.placing = mountShapePlace({ ST, ui, status, renderAll, showMarks, named, isFlatFace, focusStage, DESIGN: WS.DESIGN, get newFeature() { return newFeature; } });   // 0.14 MW.268
  ST.keep = mountKeepPlace({   // 0.15 MW.468: Keep placing (keep-place-ui.js)
    ST, ui, hist, settings, persistSettings, status, commit, built, rebuild, renderAll, renderProps, showMarks, named, isFlatFace, focusStage, DESIGN: WS.DESIGN,
    featureProps: (f) => featureProps(f), btn: (...a) => btn(...a),
  });
  const { newFeature, setFeature, deleteSelected, moveSelected, rollTo } = mountFeatures({
    shapeLockWhy: (type) => shapeLockWhy(type),   // MW.678
    ST, ui, editor, status, exact, named, exactWhy, built, commit, showMarks, startPick, exitSketch, renderAll, ask,
    get GU() { return GU; },
    get WU() { return WU; },
    get RB() { return RB; },
    get SH() { return SH; },
    get BUI() { return BUI; },
    get SUI() { return SUI; },
    get DUI() { return DUI; },
    get PICKERS() { return PICKERS; },
    get PICK_ON_MESH() { return PICK_ON_MESH; },
    get FACE_PICKERS() { return FACE_PICKERS; },
    get SOLID() { return SOLID; },
    get MAIN_NUMBER() { return MAIN_NUMBER; },
  });






  stepPreview = mountStepPreview({ ST, settings, inWorker: () => meshInWorker() && !ST.useExact });
  const { renderTree, sketchStateWord, selectFeature, announcePick, renderFacts, showBodySteps, canShowBodySteps, clearTreeSearch, deleteSteps } = mountTree({
    imported,
    ST, ui, status, commit, ask, built, startPick, endPick, startSketchOn, editSketch, exitSketch, moveSelected, rollTo, renderAll, f3,
    preview: stepPreview,   // 0.14 MW.257
    commitView, show3DSketches, get bodyIds() { return (ST.regen?.bodies || []).map((b) => b.id); },   // 0.16 MW.1132: hide a folder
    get sketchMarks() { return settings.sketchMarks; },   // MW.653
    get look() { return stepLook; },   // 0.14 MW.324
    get renderAsmTree() { return renderAsmTree; },
    complete: (inp, exclude) => paramsUI.complete(inp, exclude),   // MW.4: name completion (params-panel.js)
    get leaveDrawing() { return leaveDrawing; },
    get modelEdit() { return modelEdit; },
    get renderAsmFacts() { return renderAsmFacts; },
    get MAIN_NUMBER() { return MAIN_NUMBER; },
    get PICKERS() { return PICKERS; },
    get ICONS() { return ICONS; },
  });
  ST.repick = mountRepick({ ST, tree: ui.tree, commit, selectFeature });   // MW.946






  // ---------------------------------------------------------------- properties
  const field = (label, input) => [el('label', { htmlFor: input.id }, input.dataset?.pcNum ? PU.unitLabel(label) : label), input];   // FX.1206: a (mm) label follows the part's unit
  ST.uid = 0;
  // { key } = a params-part.js target ("f3.depth"): the field then takes =expressions and solves backward (params-panel.js)
  // 0.14 MW.164: a text box, so sums, fractions and units can be typed (typed-size.js); `kind` says what the number is
  const commaPoint = new Intl.NumberFormat().format(1.5).includes(',');   // where the old number box took 12,5
  const numInput = (value, onchange, { min = null, max = null, step = 'any', key = null, kind = step === 1 ? 'count' : 'length' } = {}) => {
    if (key && paramsUI && !String(key).startsWith(KEEP_ID + '.')) { const k = paramsUI.numInput(value, onchange, { min, max, step }, key); if (k?.dataset) k.dataset.pcNum = '1'; return k; }   // MW.468: the next piece is no part feature: no equations on it
    const i = el('input', { type: 'text', className: 'pc-input', id: 'pc-f' + (++ST.uid), value: PU.show(value, kind), inputMode: 'decimal', autocomplete: 'off', spellcheck: false });
    if (min !== null) i.min = String(min);
    if (max !== null) i.max = String(max);
    i.dataset.pcNum = '1';
    i.addEventListener('change', () => {
      const r = PU.read(commaPoint && decimalCommaOn() && /^\s*-?\d+,\d+\s*$/.test(i.value) ? i.value.replace(',', '.') : i.value, kind);   // 0.14 MW.358: a bare number is in the part's unit
      const v = r.value;
      if (!r.ok || (min !== null && v < min) || (max !== null && v > max)) { status(!r.ok && i.value.trim() ? r.why : min !== null && max !== null ? t('app.input.number_from_to', { min, max }) : min !== null ? t('app.input.number_from', { min }) : max !== null ? t('app.input.number_to', { max }) : t('app.input.number')); i.value = PU.show(value, kind); return; }
      i.value = PU.show(v, kind);
      onchange(v);
    });
    return i;
  };
  // Parameters tab, =expr fields, sketch-dimension equations, design tables, scripts, rollback steps (params-panel.js)
  // 0.16 MW.899: parameters measured on the part (params-measure-ui.js); measured after every build of the whole part
  ST.measured = createMeasured({
    THREE, get view() { return ST.view; }, part: () => ST.part, regen: () => ST.regen, commit, rebuild, status,
    key: () => [ST.part, hist.undoStack.length, hist.redoStack.length, hist.undoStack.at(-1) ?? null],
    on: () => ST.mode !== 'assembly' && ST.mode !== 'sketch' && !ST.holdProps && fullBuild(),
    changed: () => { ST.dirty = true; },
    settled: () => { if (!ST.inflight && !ST.again) for (const w of waiters.splice(0)) w(); if (paramsUI && ST.part.params) paramsUI.render(); },
    problemsSync: () => ST.problemsSync?.(), exact: () => (ST.useExact ? exact : null),
  });
  const paramsUI = mountParams({
    measured: ST.measured,
    root, part: () => ST.part, regen: () => ST.regen, commit, status, ask,
    change: commitView, adopt: (fn) => { hist.adopt(ST.part, fn); ST.dirty = true; },   // 0.15 MW.673: parameter groups (no rebuild; folding is no undo step)
    rebuild, built, buildMs: () => ST.meshMs, buildPart: (p) => buildPart(p),   // 0.16 MW.1123: rows are tried off to the side
       // 0.14 MW.177: a slider's preview while it is dragged
    download, openText, mode: () => ST.mode, fileBase,
    // 0.15 MW.556, Follow the file of a part opened on its own: not while a sketch, a pick, a block or a dialog is open
    alone: () => !ST.editPartOf,
    idle: () => ST.mode === 'model' && !ST.editing && !ST.blockEdit && !ST.pendingSketch && !(DUI.slot || BUI.slot || SH.picking || SUI.picking || patternSkip.isArmed()) && !document.querySelector('dialog[open], .modal.show'),
    fresh: () => !hist.undoStack.length && !hist.redoStack.length,
    // a parameter's "Used by" entry: select that feature and show its properties (0.5 WL.30)
    selectFeature: (id) => { if (!P.featureById(ST.part, id)) return; selectFeature(id); paramsUI.showTab('props'); },
    addNote: (name, e) => ST.notes?.addOn({ kind: 'param', ref: { name } }, e ? { x: e.clientX, y: e.clientY } : null),   // 0.16 MW.1148: Add note on a parameter's row
    variantPack: openVariantPackDialog,   // the Configurations block's Variant pack button (variants-ui.js; 0.7 W3.19)
    scriptFeatureSaved: { block: () => savedFeaturesBlock(scriptCtx()) },   // 0.15 MW.605
    scriptFeature: { useIn: (o) => { setWorkspace('design'); addScriptStep({ ST, commit, renderAll, status, built }, o); }, add: (o) => addScriptStep({ ST, commit, renderAll, status, built }, o), fromFile: (x) => addFromFileText({ ST, commit, renderAll, status, built }, x) },   // 0.14 MW.434
    webPage: openWebPageDialog,   // 0.14 MW.157: the Web page button beside it (web-page-ui.js)
    sweep: (acts) => openSweepDialog(acts),   // 0.14 MW.263 (param-sweep-ui.js)
  });
  paramsUI.complete(ui.dimInput, null, () => (editor.inputDim && ST.editing ? ST.editing + '.' + editor.inputDim : null));   // MW.4: names completed in the sketch dimension box (MW.830: and created)
  /** A one-line text box; onchange gets the cleaned text (control characters out, trimmed, cut at max). */
  const textInput = (value, onchange, { max = 60, placeholder = '', attrs = {} } = {}) => {
    const i = el('input', { type: 'text', className: 'pc-input', id: 'pc-f' + (++ST.uid), value: value || '', maxLength: max, placeholder, ...attrs });
    i.addEventListener('change', () => onchange(i.value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max)));
    return i;
  };
  const selectInput = (options, value, onchange) => {
    const s = el('select', { className: 'pc-select', id: 'pc-f' + (++ST.uid) }, ...options.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
    s.addEventListener('change', () => onchange(s.value));
    return s;
  };
  const check = (label, value, onchange) => {
    const i = el('input', { type: 'checkbox', checked: !!value });
    i.addEventListener('change', () => onchange(i.checked));
    return el('label', { className: 'pc-check span' }, i, label);
  };
  const { sketchDimsBlock, edgeBlock, addonSections, partProps, faceProps, faceColorBlock, featureProps, faceWords, refList, sketchProps, entityName, patternSkip } = mountProps({
    surfaceFromEdges: (o) => (ST.ws.id !== 'surfaces' && !setWorkspace('surfaces') ? { ok: false, error: { key: 'nurbs.ui.err.failed', vars: { error: 'workspace' } } } : surfacesFromEdges(host, o)),   // MW.1050: picked edges to a surface in Surfaces
    get keep() { return ST.keep; },   // 0.15 MW.468
    colorFaces: (indexes, color) => colorFaces(indexes, color),
    commitView: (label, fn) => commitView(label, fn),   // 0.14 MW.551: Not pickable on a sketch is a screen setting
    textInput,   // 0.12 ORS4.18
    complete: (inp, exclude) => paramsUI.complete(inp, exclude),   // MW.4: name completion in the property grid's number boxes (params-panel.js)
    chooseUnit: (c, step, places) => chooseUnit(c, step, places),   // 0.15 MW.620
    get bodiesOk() { return bodiesOk(); },   // 0.15 MW.680
    get combinePreviewOn() { return settings.combinePreview !== false; },   // 0.16 MW.1152
    newDesignBlock: () => ST.newDesign.block(),   // 0.15 MW.675
    attachBlock: () => ST.attach.block(),   // 0.15 MW.691
    hist, editor,tokens, status, exact, exactOff, named, exactWhy, editingFeature, built, commit, describeC, showMarks,
    textLink: (featureId, recId, field) => paramsUI.textLink(featureId, recId, field),   // 0.16 MW.1149: the link of a sketch text's words / font to a word or choice parameter
    startPick, endPick, startSketchOn, editSketch, exitSketch, planeLabel, newFeature, setFeature, deleteSelected, moveSelected, rollTo, sketchStateWord, field, numInput, selectInput, check, renderProps, numericEntry, constraintList, renderAll,
    get addons() { return ST.addons; },
    get sel() { return ST.sel; }, set sel(v) { ST.sel = v; },
    get part() { return ST.part; },
    get dirty() { return ST.dirty; }, set dirty(v) { ST.dirty = v; },
    get useExact() { return ST.useExact; },
    get BUI() { return BUI; },
    get pick() { return ST.pick; }, set pick(v) { ST.pick = v; },
    get btn() { return btn; },
    get ask() { return ask; }, get download() { return download; },   // 0.14 MW.146: the part's own properties
    get view() { return ST.view; },
    get exportDxf() { return exportDxf; },
    get exportOutline() { return exportOutline; },   // MW.231
    get mode() { return ST.mode; },
    get regen() { return ST.regen; },
    get multi() { return ST.multi; }, set multi(v) { ST.multi = v; },
    get msg() { return msg; },
    get editing() { return ST.editing; },
    get SH() { return SH; },
    get GU() { return GU; },
    get WU() { return WU; },
    get RB() { return RB; },
    get TU() { return TU; },
    get SUI() { return SUI; },
    get DUI() { return DUI; },
    get lastSolve() { return ST.lastSolve; },
    get f3() { return f3; },
    get FACE_PICKERS() { return FACE_PICKERS; },
    get PICK_ON_MESH() { return PICK_ON_MESH; },
    get SOLID() { return SOLID; },
  });
  const btn = (label, onclick, cls = 'pc-btn btn-line btn-xs-cc', extra = {}) => el('button', { type: 'button', className: cls, onclick, ...extra }, label);
  const msg = (text, kind = '') => el('div', { className: 'pc-msg ' + kind }, el('p', {}, text));
  /** MW.678: a panel button that starts a tool on the selection: off, saying why, on a locked body. */
  const shapeBtn = (type, label, cls) => { const b = btn(label, () => newFeature(type, {}), cls, { dataset: { shapeTool: type } }); if (lockedTarget(true)) { b.disabled = true; b.title = t('bodies.locked.tip'); } return b; };
  // the Design features' panels and reference picking (design-ui.js): it reads this page's state through getters
  const DUI = installDesignUI({
    el, field, numInput, selectInput, check, btn, msg, status, renderProps: () => { renderProps(); show3DSketches(); }, focusStage,
    setFeature, refList: (f, key) => refList(f, key), faceWords: (n) => faceWords(n), startSketchOn,
    spotPanel: (f, grid, out) => ST.spots.panel(f, grid, out),   // 0.14 MW.270
    get part() { return ST.part; }, get regen() { return ST.regen; }, get pick() { return ST.pick; }, get sel() { return ST.sel; }, get multi() { return ST.multi; },
    get measured() { return ST.measured; },   // 0.16 MW.1191: a depth taken from the part
    get useExact() { return ST.useExact; }, get bodiesOk() { return bodiesOk(); }, get exactSolidsListed() { return !!exactSolids(); }, get view() { return ST.view; },
  });
  // 0.15 MW.738: many reference points from a pasted table (points-table-ui.js)
  ST.pointsTable = mountPointsTable({ ST, root, status, commit, back: focusStage, exitSketch: () => exitSketch(), planeFrame: (ref) => planeFrame(ref, ST.regen, ST.part) });
  // 0.14 MW.270: named spots (named-spots-ui.js); the pick and the name box are the notes' own
  ST.spots = createSpots({
    view: ST.view, THREE, el, stage: ui.gl.parentElement, status, focusStage, commit, setFeature, field, numInput, btn,
    part: () => ST.part, regen: () => ST.regen, named: () => !!ST.regen?.mesh && !!(ST.regen.exact || ST.regen.named), inModel: () => ST.mode === 'model' && ST.ws === WS.DESIGN,
    selected: () => (ST.sel?.kind === 'feature' ? ST.sel.id : null), select: (id) => selectFeature(id),
    target: (h, e) => ST.notes?.target(h, e) ?? null, nameBox: (o) => ST.notes?.openBox(o),
  });
  // 0.14 MW.370: connectors (connectors-ui.js): the command, the tree's folder, the panel and the marks
  ST.conn = createConnectors({
    view: ST.view, THREE, el, stage: ui.gl.parentElement, status, commitView, renderAll, field, numInput, textInput, selectInput, check, btn,
    part: () => ST.part, regen: () => ST.regen, pick: () => ST.pick, sel: () => ST.sel, inModel: () => ST.mode === 'model' && ST.ws === WS.DESIGN,
    select: (id) => { ST.sel = id ? { kind: 'connector', id } : null; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); renderAll(); },
  });
  // surface features' panels (surface-ui.js); editForm opens a form feature's cage in the Form workspace (ws-form.js)
  const SUI = installSurfaceUI({
    el, field, numInput, selectInput, check, btn, msg, status, renderProps, setFeature,
    editForm: (id) => WS.getWorkspace('form')?.editFeature?.(id, host), faceWords: (n) => faceWords(n),
    get part() { return ST.part; }, get regen() { return ST.regen; }, get pick() { return ST.pick; }, get sel() { return ST.sel; }, get multi() { return ST.multi; },
    get useExact() { return ST.useExact; }, get view() { return ST.view; },
  });
  // the body tools' panels and slots (bodies-ui.js): Combine, Move/Copy body, Scale body, Path pattern, pattern bodies
  const BUI = installBodiesUI({
    get splitSee() { return ST.splitSee; },   // 0.15 MW.858
    get canShowSteps() { return canShowBodySteps(); }, showSteps: (id) => showBodySteps(id), get pickedBodies() { return pickedBodyIds(); },   // 0.16 MW.1046: the bodies of the faces Ctrl+clicked, when there are two or more
       // 0.15 MW.802: the steps of one body in the history
    commit,   // 0.14 MW.418: a change that rebuilds
    patternSkip,   // 0.14 MW.540: the skip rows of a Path pattern's panel
    exportBody: (id, kind) => exportBody(id, kind),   // 0.13 MW.16: one body alone as STL, 3MF or STEP
    referenceChanged: () => { ST.measure?.remass(); ST.shellKit?.changed(); },   // 0.14 MW.248
    selectReference: (id) => selectReferenceBody(id), get selectedReference() { return ST.refSel || null; },
    deleteImport: (fid) => { ST.sel = { kind: 'feature', id: fid }; return deleteSelected(); },
    // 0.14 MW.175: stepping through bodies (the body in focus is view state, never part of the file)
    addNote: (id, e) => ST.notes?.addOn({ kind: 'body', ref: { body: id } }, e ? { x: e.clientX, y: e.clientY } : null),   // 0.16 MW.1148
    get focus() { return ST.bodyFocus; }, setFocus: (id) => { ST.bodyFocus = id; refreshHidden(); },
    get canStep() { return ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.pendingSketch && !ST.measure?.active; },
    get combinePreview() { return settings.combinePreview !== false; }, manifold: () => ST.M,   // 0.16 MW.1152: the Combine preview
    setPreview: (parts, ids) => { ST.cpvSee = ids && ids.length ? ids : null; ST.view?.setCombinePreview?.(parts); if (ST.regen) refreshHidden(); },
    get stepHidden() { return settings.stepHidden; }, set stepHidden(v) { settings.stepHidden = !!v; persistSettings(); },
    el, field, numInput, selectInput, check, btn, msg, status, renderProps, focusStage,
    textInput, saveText: (name, text, type) => download(text, name, type), fileBase,   // 0.14 MW.427: step names, the cut list's CSV
    setFeature, faceWords: (n) => faceWords(n),
    commitView,
    get part() { return ST.part; }, get regen() { return ST.regen; }, get pick() { return ST.pick; }, get sel() { return ST.sel; }, get multi() { return ST.multi; },
    get useExact() { return ST.useExact; }, get bodiesOk() { return bodiesOk(); }, get exactSolidsListed() { return !!exactSolids(); }, get view() { return ST.view; },
  });
  ST.shapePv = mountShapePreview({ ST, P, K: { regenerate }, view: () => ST.view, on: () => settings.combinePreview !== false });   // 0.16 MW.1152
  mountBodyMenu();
  ST.fixedBody = mountFixedBody({ ST, el, status, ask, commit, built, btn, renderProps, exitSketch: () => exitSketch(), endPick: () => endPick(), leaveDrawing: () => leaveDrawing(), undo: () => undoRedo(true), volume: (v) => PU.measureWords(v, 3, f3) });   // 0.15 MW.743
  /** 0.15 ORS4.27: a face tool from the right-click menu: the picked faces when the clicked one is among them, else the clicked one alone. */
  function directFace(type, face) {
    if (!ST.multi.some((m) => m.kind === 'face' && m.face === face)) { ST.multi = []; ST.pick = facePickAt(face); }
    newFeature(type, {});
  }
  /** 0.14 MW.248: a right click (not a right drag) on a body of a part with several opens its menu: Reference body. The marking menu,
   *  when it opens on the right button, keeps that button. */
  function mountBodyMenu() {
    const cv = ST.view?.canvas;
    if (!cv) return;
    ST.faceSketch = mountFaceSketch({ ST, WS, t, status, named, editSketch, showMarks, renderProps, edgeHover: (h) => edgeHover(h), editForm: (id) => WS.getWorkspace('form')?.editFeature?.(id, host),   // 0.16 MW.1017, MW.1106
      busy: () => !!(ST.placing?.active || ST.keep?.active || ST.measure?.active || ST.compare?.active || ST.section?.picking || ST.draft?.picking || ST.stackup?.picking || ST.motion?.picking
        || ST.contactStudy?.picking || ST.spots?.picking || ST.annot?.picking || ST.notes?.cmdActive || DUI.slot || BUI.slot || SH.picking || SUI.picking || patternSkip.isArmed()) });
    let at = null, open = null;
    cv.addEventListener('pointerdown', (e) => { at = e.button === 2 ? { x: e.clientX, y: e.clientY } : null; });
    cv.addEventListener('pointerup', async (e) => {
      const from = at; at = null;
      if (!from || e.button !== 2 || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
      if (ST.mode !== 'model' || ST.ws !== WS.DESIGN || (settings.markMenu && settings.markOpen === 'right') || !ST.regen?.mesh) return;
      const h = ST.view.pickAt(e.clientX, e.clientY, { planes: false });
      if (h?.kind !== 'face') return;
      let id = ST.regen.faceBody ? ST.regen.faceBody[h.face] : null;
      const lockId = id;   // MW.678: any body can be locked, the only one too
      if (id && ST.regen.bodies.length < 2 && !BUI.isReference(id)) id = null;
      const spot = ST.regen.exact || ST.regen.named;   // 0.14 MW.270: Name this spot
      const steps = lockId && canShowBodySteps();   // 0.15 MW.802
      const picked = steps ? pickedBodyIds() : [], many = picked.length > 1 && picked.includes(lockId);   // 0.16 MW.1046: Show their steps
      const flat = named() && ST.regen.faces?.[h.face]?.type === 'plane', mergeable = named() && MERGE_TYPES.has(ST.regen.faces?.[h.face]?.type);   // 0.15 ORS4.27: Offset face and Merge faces on the face clicked
      const sketchItems = ST.faceSketch.menuItems(h.face);   // 0.16 MW.1017
      if (!id && !spot && !lockId && !mergeable && !sketchItems.length) return;
      const click = { clientX: e.clientX, clientY: e.clientY };
      const { openMenu } = await import('/assets/js/app-workspace-popout.js');
      open?.close();
      const anchor = el('span', { style: `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:0;height:0` });
      document.body.append(anchor);
      const on = id && BUI.isReference(id), name = lockId ? bodyLabel(ST.part, lockId) : t('spots.menu.title'), locked = lockId && isShapeLocked(ST.part, lockId);
      open = openMenu(anchor, name, [...sketchItems, ...(flat ? [[t('offsetface.menu'), 'bi-box-arrow-up', () => directFace('offsetface', h.face)]] : []), ...(mergeable ? [[t('mergefaces.menu'), 'bi-union', () => directFace('mergefaces', h.face)]] : []), ...(spot ? [[t('spots.menu'), 'bi-flag', () => ST.spots.nameAt(h, click)]] : []), ...(steps ? [[t(many ? 'bodies.steps.show_many' : 'bodies.steps.show'), 'bi-list-check', () => showBodySteps(many ? picked : lockId)]] : []), ...(id ? [[t('refbody.menu', { name }), on ? 'bi-check-square' : 'bi-square', () => BUI.setReference(id, !on)]] : []), ...(id ? [[t('fixedbody.copy'), 'bi-copy', () => ST.fixedBody.copy(id)]] : []), ...(lockId ? [[t(locked ? 'bodies.locked.unlock_shape' : 'bodies.locked.lock_shape'), locked ? 'bi-unlock' : 'bi-lock', () => BUI.setLock(lockId, !locked)]] : [])]);
      if (lockId) open.ul.dataset.bodyMenu = lockId; else open.ul.dataset.spotMenu = '';
      if (mergeable) open.ul.dataset.faceMenu = '';
      open.onClose = () => anchor.remove();
    });
  }
  // sheet metal panels and the flange's edge slot (sheet-ui.js, 0.4 P15/P16)
  // the rib's panel (rib-ui.js, 0.4 P20)
  const RB = installRibUI({
    el, field, numInput, selectInput, check, btn, msg, status, setFeature, built,
    get part() { return ST.part; }, get regen() { return ST.regen; }, get sel() { return ST.sel; }, get useExact() { return ST.useExact; }, get bodiesOk() { return bodiesOk(); }, get exactSolidsListed() { return !!exactSolids(); },
  });
  const WU = installWeldUI({
    el, field, numInput, selectInput, check, btn, status, setFeature, fmt: f3,
    download,
    get part() { return ST.part; }, get regen() { return ST.regen; }, get sel() { return ST.sel; }, get pick() { return ST.pick; },
  });
  const GU = installGenUI({
    el, field, numInput, selectInput, check, btn, textInput, status, setFeature, renderProps, built,
    computeWorker: (modules, opts) => host.computeWorker(modules, opts), download,
    get part() { return ST.part; }, get regen() { return ST.regen; },
  });
  // ---- Problems (0.8 CE.6; docs/0.8-PROBLEMS-SPEC.md): what a Generated feature's manufacturing checks found, in the shell's ⚠ panel.
  // Accepting a problem lasts for the session: the part file does not keep accepted problems yet.
  if (document.getElementById('cc-problems')) {
    const go = () => {
      const CP = window.ccProblems;
      if (!CP) return;
      const src = CP.source({ id: PROBLEMS_SRC, kind: 'check', label: t('problems.src.partcraft') });
      // 0.14 MW.127: the sizes still recorded as guesses
      const guessSrc = CP.source({ id: PARAMS_SRC_ID, kind: 'check', label: t('guess.src'), fix: (p, f) => (f.action === 'show-param' ? paramsUI.showParam(f.args?.name) : false) });
      // 0.14 MW.228: the quick geometry check after a rebuild (geom-check-ui.js), a line that opens Check geometry
      const geomSrc = CP.source({ id: 'partcraft.geom', kind: 'check', label: t('app.geom.src'), fix: (p, f) => (f.action === 'open-geom' ? (run('export-geom'), true) : false) });
      // 0.15 MW.641: the misses of Check continuity of the part (continuity-ui.js) while its card is open
      const contSrc = CP.source({ id: 'partcraft.continuity', kind: 'check', label: t('cont.src') });
      ST.contSync = () => contSrc.set(ST.continuity?.problems() || []);
      ST.problemsSync = () => { import('./geom-check-ui.js').then((GU) => geomSrc.set(GU.quickProblems(ST.part, ST.regen, settings))).catch(() => {}); guessSrc.set(guessProblems(ST.part)); src.set([...pcProblems(ST.part, ST.regen, { labelOf: (f) => f.name }), ...measuredProblems(ST.measured?.problems()), ...simEnvProblems(ST.part.studies), ...studyProblemsNow(), ...simProblemsNow(), ...breakProblemsNow(), ...magnetProblemsNow(), ...estaticProblemsNow(), ...contactProblemsNow()]); };
      CP.adapter({
        t, file: () => ST.part.name,
        select: (p) => {
          const g = p.about.find((x) => x.kind === 'parameter'); if (g) { paramsUI.showParam(g.id); return; }
          const ce = p.source?.name === 'partcraft.continuity' && p.about.find((x) => x.kind === 'edge'); if (ce) { ST.continuity?.show(Number(ce.id)); return; }   // 0.15 MW.641
          const a = p.about.find((x) => x.kind === 'feature' && P.featureById(ST.part, x.id)); if (a) selectFeature(a.id);
        },
        focus: () => {},
        saveAccepted: () => {},
      });
      ST.problemsSync();
    };
    if (window.ccProblems) go(); else document.addEventListener('cc-problems-ready', go, { once: true });
  }
  loadThreadSizes();   // 0.14 MW.508: your thread sizes, from this browser's store
  loadSheetForms();   // 0.16: your sheet metal forms, from this browser's store
  const TU = installThreadUI({
    el, field, numInput, selectInput, check, setFeature, part: () => ST.part, status: (m) => status(m),
    get regen() { return ST.regen; },
    ask: (o) => ask(o), download: (text, name, type) => download(text, name, type), fileName: () => 'thread-sizes',
    changed: () => { rebuild(); renderProps(); },   // 0.14 MW.508: the list changed: threads using a changed size build again
  });
  const SH = installSheetUI({
    // ORS4.3: the mesh kernel's build is laid flat on the page (sheet-unfold.js); a developer's OpenCascade build as before
    flatPattern: () => (ST.useExact ? exact.call('sheetFlat', { part: ST.part }) : built().then(() => flatFromRegen(ST.part, ST.regen))), saveText: (name, text, type) => download(text, name, type), fileBase,
    nest: openNest,
    el, field, numInput, selectInput, check, btn, msg, status, renderProps, focusStage, showRefs: () => show3DSketches(),
    setFeature, faceWords: (n) => faceWords(n),
    commit, editSketch: (id) => editSketch(id),   // an edge flange's outline sketch
    ask: (o) => ask(o), download: (text, name, type) => download(text, name, type), changed: () => renderProps(),   // 0.16: Your forms
    commitView,
    get part() { return ST.part; }, get regen() { return ST.regen; }, get pick() { return ST.pick; }, get sel() { return ST.sel; }, get multi() { return ST.multi; },
    get useExact() { return ST.useExact; }, get view() { return ST.view; },
  });

  ST.sheetCheck = createSheetCheck({   // 0.14 MW.294: Check sheet metal
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools,
    part: () => ST.part, regen: () => ST.regen, inModel: () => ST.mode === 'model' && ST.ws === WS.DESIGN,
    change: (label, fn) => { hist.push(ST.part, label); fn(); ST.dirty = true; },
    setFeature, select: (id) => selectFeature(id),
  });

  /** 0.14 MW.144: Perforate waits for a sheet and a picked flat face (or a selected sketch). */
  function syncPerforate() {
    const ready = ST.ws === WS.DESIGN && ST.mode === 'model' && !!sheetOf(ST.part, P.builtCount(ST.part))
      && ((ST.pick?.kind === 'face' && !!ST.pick.flat) || (ST.sel?.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'sketch'));
    for (const b of ui.tools.querySelectorAll('[data-cmd="perforate"]')) b.disabled = !ready;
  }

  function renderProps() {
    showFillCells();
    queueMicrotask(syncShapeLock);   // MW.678: the selection may have moved on or off a locked body
    queueMicrotask(() => ST.measure?.plate());   // 0.15: the height label follows the selection and the unit
    ST.shellKit?.selChanged();   // 0.14 MW.214: every pick redraws this panel: the Ask box's line follows
    syncParallel();   // 0.14 MW.120: Select parallel edges follows the pick
    syncChain();   // 0.15 ORS4.34
    syncPerforate();
    syncSplitSee();   // 0.15 MW.858: opening or leaving a Split's panel
    BUI.clearRing?.();   // 0.15 MW.875: the Move body's turn ring is drawn again when its panel is shown
    ST.view?.setTriads?.('movebody-frames', []);   // 0.14 MW.183: the Move body panel draws them again when it is shown
    if (ST.ws !== WS.DESIGN) { renderWsPanel(); return; }
    endStaleAsmSheet();
    if (ST.keep?.active && !ST.keep.valid()) { ST.keep.stop(); return; }   // 0.15 MW.468: stop() draws the panel again
    if (ST.asmDraw?.active) { renderDrawingProps(); return; }   // ORS4.14: the assembly drawing's panel
    if (ST.mode === 'assembly') { renderAsmProps(); return; }
    if (ST.mode === 'drawing') { renderDrawingProps(); return; }
    const out = [];
    let head = t('app.props.head');
    if (BUI.draftAlive()) { const k = BUI.draftPanel(); head = k.head; out.push(...k.nodes); }   // 0.16 MW.1152: a Combine waiting for Apply
    else if (ST.keep?.active) { const k = ST.keep.panel(); head = k.head; out.push(...k.nodes); }   // 0.15 MW.468: the next piece
    else if (ST.mode === 'sketch') { head = editingFeature()?.name || t('app.props.sketch'); out.push(...sketchProps()); }
    else if (ST.mode === 'pick' && P.featureById(ST.part, ST.editing)) { const f = P.featureById(ST.part, ST.editing); head = t('app.props.picking', { name: f.name }); out.push(...featureProps(f)); }
    else if (ST.sel?.kind === 'feature' && P.featureById(ST.part, ST.sel.id)) { const f = P.featureById(ST.part, ST.sel.id); head = f.name; out.push(...featureProps(f)); }
    else if (ST.sel?.kind === 'imported' && imported.panel()) { const c = imported.panel(); head = c.head; out.push(...c.nodes); }
    else if (ST.sel?.kind === 'plane') {
      head = V.PLANE_NAMES[ST.sel.name];
      out.push(el('p', { className: 'pc-note' }, t('app.props.base_plane')), el('div', { className: 'pc-actions' }, btn(t('app.props.sketch_on_it'), () => startSketchOn({ kind: 'base', name: ST.sel.name }), 'pc-btn btn-plot btn-xs-cc is-primary')));
    } else if (ST.sel?.kind === 'connector' && ST.conn.panel()) { const c = ST.conn.panel(); head = c.head; out.push(...c.nodes); }   // 0.14 MW.370
    else if (ST.pick?.kind === 'face') { head = t('app.props.face'); out.push(...faceProps()); }
    else if (ST.multi.length && (new Set(ST.multi.map((m) => m.kind)).size > 1 || ST.multi[0].kind === 'point')) {   // 0.14 MW.214: a Ctrl+click mixed selection; each tool takes only the picks of its own kind
      const nE = ST.multi.filter((m) => m.kind === 'edge').length, nF = ST.multi.filter((m) => m.kind === 'face').length;
      head = t('app.props.n_picks', { n: ST.multi.length });
      out.push(el('p', { className: 'pc-note' }, t('app.props.multi_mixed_note', { edges: nE, faces: nF })));
      out.push(el('div', { className: 'pc-actions' }, ...(nE ? [shapeBtn('fillet', t('app.btn.fillet'), 'pc-btn btn-plot btn-xs-cc is-primary'), shapeBtn('chamfer', t('app.btn.chamfer'))] : []), ...(nF ? [shapeBtn('shell', t('app.btn.shell'), nE ? 'pc-btn btn-plot btn-xs-cc' : 'pc-btn btn-plot btn-xs-cc is-primary')] : []), btn(t('app.btn.clear'), () => { ST.multi = []; showMarks(); renderProps(); })));
    }
    else if (ST.multi.length) {
      head = t(ST.multi[0].kind === 'edge' ? 'app.props.n_edges' : 'app.props.n_faces', { n: ST.multi.length });
      if (ST.multi[0].kind === 'face' && named()) out.push(faceColorBlock(ST.multi.map((m) => m.face)));   // 0.15 MW.746
      if (ST.multi[0].kind === 'face' && canShowBodySteps() && pickedBodyIds().length > 1) {   // 0.16 MW.1046: the picked faces are on two or more bodies
        const many = pickedBodyIds();
        out.push(el('div', { className: 'pc-actions' }, btn(t('bodies.steps.show_many'), () => showBodySteps(many), 'pc-btn btn-line btn-xs-cc', { title: t('bodies.steps.title_many', { n: many.length }), dataset: { bodiesSteps: many.join(' ') } })));
      }
      out.push(el('p', { className: 'pc-note' }, ST.multi[0].kind === 'edge' ? t('app.props.multi_edges_note') : t('app.props.multi_faces_note')));
      if (ST.multi[0].kind === 'edge') { const eb = edgeBlock(); if (eb) out.push(eb); }   // MW.1050
      out.push(el('div', { className: 'pc-actions' }, ...(ST.multi[0].kind === 'edge' ? [shapeBtn('fillet', t('app.btn.fillet'), 'pc-btn btn-plot btn-xs-cc is-primary'), shapeBtn('chamfer', t('app.btn.chamfer'))] : [shapeBtn('shell', t('app.btn.shell'), 'pc-btn btn-plot btn-xs-cc is-primary')]), btn(t('app.btn.clear'), () => { ST.multi = []; showMarks(); renderProps(); })));
    } else if (ST.pick?.kind === 'point') {   // 0.13 MW.10: a corner picked with the "points" filter
      head = t('selfilter.props.point');
      const p = el('dl', { className: 'pc-dl' });
      fillDl(p, [['X', f3(ST.pick.p[0]) + ' mm'], ['Y', f3(ST.pick.p[1]) + ' mm'], ['Z', f3(ST.pick.p[2]) + ' mm']]);
      out.push(p, el('p', { className: 'pc-note' }, t('selfilter.props.point_note')));
    } else if (ST.pick?.kind === 'body') {   // 0.13 MW.10: a body picked with the "bodies" filter
      head = t('selfilter.props.body');
      const p = el('dl', { className: 'pc-dl' }), b = ST.pick.id ? ST.regen?.bodies?.find((x) => x.id === ST.pick.id) : null;
      const vol = b ? b.volume : ST.view.data ? trisVolume(ST.view.data, ST.pick.tris) : null;   // the exact kernel's own figure, else summed over the triangles
      fillDl(p, [[t('selfilter.props.name'), bodyName(ST.pick)], ...(vol != null ? [[t('selfilter.props.volume'), PU.measureWords(vol, 3, f3)]] : []), [t('selfilter.props.triangles'), String(ST.pick.tris.length)]]);
      out.push(p, el('p', { className: 'pc-note' }, t('selfilter.props.body_note')));
    } else if (ST.pick?.kind === 'edge') {
      head = t('app.props.edge');
      const d = V.sub(ST.pick.b, ST.pick.a);
      const p = el('dl', { className: 'pc-dl' });
      if (ST.pick.info) {
        const e = ST.pick.info;
        fillDl(p, [[t('app.props.kind'), t('app.props.exact', { kind: { line: () => t('app.edge.straight'), circle: () => t('app.edge.circle'), curve: () => t('app.edge.curve') }[e.type]?.() })], [t('app.props.length'), f3(e.len) + ' mm'], [t('app.props.between'), e.faces.map(faceWords).join(t('app.edge.and_sep'))], [t('app.props.from'), e.type === 'line' ? e.a.map(f3).join(', ') : ''], [t('app.props.to'), e.type === 'line' ? e.b.map(f3).join(', ') : '']]);
        out.push(p, el('div', { className: 'pc-actions' }, shapeBtn('fillet', t('app.btn.fillet'), 'pc-btn btn-plot btn-xs-cc is-primary'), shapeBtn('chamfer', t('app.btn.chamfer'))));
        out.push(el('p', { className: 'pc-note' }, e.type === 'line' ? t('app.edge.note_line') : t('app.edge.note')));
        { const eb = edgeBlock(); if (eb) out.push(eb); }   // MW.1050
      } else {
        fillDl(p, [[t('app.props.length'), f3(V.len(d)) + ' mm'], [t('app.props.from'), ST.pick.a.map(f3).join(', ')], [t('app.props.to'), ST.pick.b.map(f3).join(', ')]]);
        out.push(p, el('p', { className: 'pc-note' }, t('app.edge.note_mesh')));
      }
    } else { head = t('app.props.part'); out.push(...partProps()); const fb = ST.fixedBody?.block(); if (fb) out.push(fb); }
    out.push(...addonSections());
    ui.propsH.textContent = head;
    swapChildren(ui.props, out);
    queueMicrotask(() => ST.shapePv?.sync());   // 0.16 MW.1152
  }













  /** Add geometry by typing coordinates (sketch units, mm): works without a pointer (ORS4.20: sketch-entry-ui.js; arcs,
   *  ellipses, conics, splines, relative @dx, dy and polar d<angle). */
  ST.numKind = 'line';
  /** ui_run / ui_type / ui_screenshot for assistants (host.js): Line opens a sketch on the top plane when none is open; then each typed point ("x,y", "@dx,dy", "d<angle") continues the line. */
  function uiHooks() {
    let from = null, inSketch = null;
    return {
      redraw: () => ST.view?.renderNow?.(),
      commands: () => [{ id: 'line', label: 'line (sketch Line)' }],   // i18n-ignore: read by the assistant
      run: async (name) => {
        if (name !== 'line' || !(ST.mode === 'model' || ST.mode === 'sketch') || ST.ws !== WS.DESIGN) return false;
        if (ST.mode === 'model') { await ready; startSketchOn({ kind: 'base', name: 'top' }); await built(); }
        if (ST.mode !== 'sketch') return false;
        editor.setTool('line');
        from = null; inSketch = ST.editing;
        return { command: 'line', waiting: 'first point as "x,y" (mm, sketch plane)' };   // i18n-ignore: read by the assistant
      },
      type: async (text) => {
        if (ST.mode !== 'sketch' || editor.tool !== 'line' || document.querySelector('dialog[open]')) return null;
        if (inSketch !== ST.editing) { from = null; inSketch = ST.editing; }
        const f = editingFeature();
        if (!f) return null;
        if (!text.trim()) { from = null; return { into: 'sketch', waiting: 'first point' }; }   // Enter ends the chain   // i18n-ignore: read by the assistant
        const r = SX.readValues('point', [text], from);
        if (r.bad !== undefined) throw new Error(t('app.num.bad_field', { field: text }));
        const p = r.values[0];
        if (!from) { from = p; return { into: 'sketch', point: p, waiting: 'next point' }; }   // i18n-ignore: read by the assistant
        sketchCommit(t('app.num.undo', { what: t('app.num.line') }), (sk) => { SX.addTyped(sk, 'line', [from, p], { join: editor.autoRelations }); });
        const start = from; from = p; editor.lastPt = [...p];
        await built();
        return { into: 'sketch', line: [start, p], waiting: 'next point' };   // i18n-ignore: read by the assistant
      },
    };
  }
  function numericEntry() { return typedEntry({ ST, selectInput, field, renderProps, sketchCommit, status, editingFeature, editor }); }


  const openRelGroups = new Set();   // relation kinds whose group the person opened (0.6 PU.6), kept across redraws
  function constraintList(sk, list, title) {
    const bad = new Set([...(ST.lastSolve?.conflicts || []), ...(ST.lastSolve?.redundant || [])]);
    const row = (c, inGroup = false) => {
      const isDim = S.CONSTRAINTS[c.type].dim, what = c.refs.map((r) => entityName(sk, r)).join(', ');
      return el('li', {},
        el('span', { className: 'grow' + (bad.has(c.id) ? ' is-bad' : ''), title: inGroup ? S.describe(c, f3) + ': ' + what : what }, inGroup ? what : c.type === 'perpendicular' && S.byId(sk, c.refs[1])?.type !== 'line' ? t('app.sketch.perp_curve', { line: entityName(sk, c.refs[0]), curve: entityName(sk, c.refs[1]) }) : S.describe(c, f3)),   // MW.233: in words
        isDim && !c.driven ? btn(t('app.btn.edit'), () => editor.editDimension(c.id), 'pc-linkbtn') : null,
        isDim && (!S.CONSTRAINTS[c.type].auto || c.type === 'offset') ? btn(t(c.driven ? 'app.btn.make_driving' : 'app.btn.make_reference'), () => { toggleDriven(editor, c.id); renderProps(); editor.draw(); }, 'pc-linkbtn') : null,   // ORS4.20
        btn(t('app.btn.select'), () => { editor.sel.clear(); editor.sel.add(c.id); renderProps(); editor.draw(); }, 'pc-linkbtn'),
        btn(t('app.btn.delete'), () => sketchCommit(t('app.undo.delete_relation'), (s2) => S.removeConstraints(s2, [c.id])), 'pc-linkbtn'));
    };
    // repeated relations of one kind are one row, "Coincident × 4", opened to see each (0.6 PU.6)
    const group = (g) => {
      const ids = g.items.map((c) => c.id), def = S.CONSTRAINTS[g.type], isBad = ids.some((id) => bad.has(id));
      const d = el('details', { className: 'grow pc-rel-group', dataset: { relGroup: g.type }, open: isBad || openRelGroups.has(g.type), ontoggle: () => { if (d.open) openRelGroups.add(g.type); else openRelGroups.delete(g.type); } },
        el('summary', { className: isBad ? 'is-bad' : '', title: t('app.sketch.rel_group.title', { n: ids.length, label: def.label }) }, t('app.sketch.rel_group', { label: def.label, n: ids.length })),
        el('ul', { className: 'pc-list' }, ...g.items.slice(0, 200).map((c) => row(c, true))));
      return el('li', { className: 'pc-rel-row' }, d, el('span', { className: 'pc-rel-acts' },
        btn(t('app.btn.select'), () => { editor.sel.clear(); for (const id of ids) editor.sel.add(id); renderProps(); editor.draw(); status(t('app.sketch.rel_group.selected', { n: ids.length, label: def.label })); }, 'pc-linkbtn'),
        btn(t('app.btn.delete_all'), () => { sketchCommit(t('app.undo.delete_relations', { n: ids.length, label: def.label }), (s2) => S.removeConstraints(s2, ids)); status(t('app.sketch.rel_group.deleted', { n: ids.length, label: def.label })); }, 'pc-linkbtn')));
    };
    const ul = el('ul', { className: 'pc-list' }, ...S.groupConstraints(list.slice(0, 400)).map((x) => (x.c ? row(x.c) : group(x))));
    return el('div', { className: 'pc-block' }, title ? el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, title) : null, ul);
  }

  // found once and kept: the panel may move to the panels window, out of root's reach
  function modeNotes() { return modeNotes.c || (modeNotes.c = { tree: $('[data-tree-note]'), asm: $('[data-asm-note]'), factsH: $('[data-facts-h]') }); }
  const { syncHandles, syncPlanes } = mountHandles({
    ST, settings,
  });
  function makeHandles() {
    ST.cutterHandles = new CutterHandles(ST.view, { ST, commit, rebuild, renderAll, built, status });   // 0.13 MW.56: bridge markers of a Cutter
    ST.rimHandles = new RimHandles(ST.view, { ST, commit, rebuild, renderAll, built, status });   // 0.15 MW.811: the rim of a resized hole or boss
    ST.deformHandles = new DeformHandles(ST.view, { ST, root: ui.props, commit, rebuild, renderAll, built, status });   // 0.14 MW.288: limits and amount of a Deform
    // MW.764: the handles a script step declares are previewed and written by script-feature-ui.js
    const scriptDrag = makeScriptHandleDrag({ ST, preview: (id, values) => scriptPreview.show(id, values), previewEnd: (id, o) => scriptPreview.end(o), commit, built, status, sync: () => syncHandles(), fmt: f3 });
    ST.handles = new FeatureHandles(ST.view, ui.gl.parentElement, {
      t, fmt: f3,
      onDragStart: (h) => h.kind === 'script' ? scriptDrag.start(h) : status(t(h.kind === 'offset' ? 'app.handle.dragging_offset' : h.kind === 'size' ? 'app.handle.dragging_size' : h.key === 'spacing' ? 'app.handle.dragging_spacing' : h.kind === 'extrude' ? 'app.handle.dragging_depth' : 'app.handle.dragging_angle'), true),
      onDrag: (h, v) => {
        if (h.kind === 'script') { scriptDrag.move(h, v); return; }
        const f = P.featureById(ST.part, h.id);
        if (!f) return;
        f[h.key] = v;   // live: the undo step is made when the drag ends
        if (!ST.dragRaf) ST.dragRaf = requestAnimationFrame(() => { ST.dragRaf = 0; rebuild(); });
      },
      onDragEnd: (h, v, v0) => {
        if (h.kind === 'script') { scriptDrag.end(h, v, v0); return; }
        const f = P.featureById(ST.part, h.id);
        if (!f) return;
        if (h.kind === 'size') { endSizeDrag(f, h, v, v0); return; }
        f[h.key] = v0;
        if (v !== v0) commit(t(h.kind === 'offset' ? 'app.handle.undo_offset' : h.key === 'spacing' ? 'app.handle.undo_spacing' : h.kind === 'extrude' ? 'app.handle.undo_depth' : 'app.handle.undo_angle', { name: f.name }), () => { f[h.key] = v; });
        else { rebuild(); renderAll(); }
        built().then(() => { const r = ST.regen.results.get(f.id); status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : h.kind === 'offset' && r?.warning ? r.warning : t(h.kind === 'offset' ? 'app.handle.done_offset' : h.key === 'spacing' ? 'app.handle.done_spacing' : h.kind === 'extrude' ? 'app.handle.done_depth' : 'app.handle.done_angle', { name: f.name, v: f3(f[h.key]) })); });
      },
      onCancel: (h, v0) => { if (h.kind === 'script') { scriptDrag.cancel(h, v0); return; } const f = P.featureById(ST.part, h.id); if (f) f[h.key] = v0; rebuild(); renderAll(); status(t('app.handle.cancelled', { v: f3(v0) })); },
      // the box beside the handle hands what was typed to the feature's own box (limits, =expressions, one undo step)
      onType: (h, text) => { const key = `[data-param-key="${h.id}.${h.key}"]`; let src = ui.props.querySelector(key); if (!src && ST.sizesFor === h.id) { const pf = P.featureById(ST.part, h.id); src = pf ? featureProps(pf).map((n) => n?.querySelector?.(key)).find(Boolean) || null : null; }   /* 0.16 MW.1069: sizes of a clicked face's feature: the panel's own box, made apart from the panel */
        if (src && !src.disabled) { src.value = text; src.dispatchEvent(new Event('change', { bubbles: true })); } },
    });
  }


  /** 0.16 MW.1069: the sketch dimension boxes of "Show sizes on click"; a typed value goes through the panel's own box for that dimension. */
  function makeSizeLabels() {
    ST.sizeLabels = mountSizeLabels({ ST, getSettings: () => settings, view: ST.view, stage: ui.gl.parentElement, t, status, built, depth: () => hist.undoStack.length, undo: () => undoRedo(true), dimInput: (sf, id) => sketchDimsBlock(sf)?.querySelector(`[data-param-key="${sf.id}.${id}"]`) });
  }
  /** 0.16 MW.1069: with the option on, a click on a face or an edge shows the sizes of the feature that made it; nothing is selected. */
  function sizesPick(h) {
    ST.sizesFor = null;
    if (!settings.sizesOnClick || !h || ST.mode !== 'model' || ST.ws !== WS.DESIGN || !ST.regen) return;
    ST.sizesFor = h.kind === 'edge' ? (h.edge !== undefined ? makerOfEdge(ST.part, ST.regen, h.edge) : null) : h.kind === 'face' ? makerOfFace(ST.part, ST.regen, h) : null;
  }

  /** 0.15 MW.692: the end of a drag of a size arrow. A value the feature cannot be built with is refused: the old one comes back and the
   *  status bar says why; a good one is one undo step. */
  async function endSizeDrag(f, h, v, v0) {
    cancelAnimationFrame(ST.dragRaf); ST.dragRaf = 0;
    const what = partAdapter.targets(ST.part).get(`${f.id}.${h.key}`)?.label || f.name, say = (x) => f3(x) + h.unit;
    if (v === v0) { f[h.key] = v0; rebuild(); renderAll(); return; }
    f[h.key] = v;
    rebuild();
    await built();
    const r = ST.regen.results.get(f.id);
    f[h.key] = v0;
    if (r?.status === 'error') {
      rebuild(); renderAll();
      await built();
      status(t('app.handle.refused', { what, v: say(v), reason: r.message, old: say(v0) }), true);
      return;
    }
    commit(t('app.handle.undo_size', { name: f.name }), () => { f[h.key] = v; });
    await built();
    status(t('app.handle.done_size', { what, v: say(v) }));
  }

  /** 0.14 MW.358 / 0.15 MW.620: the part's unit changes (one undo step, no rebuild, nothing stored moves); the Part panel and the status bar's switch both call this. */
  /** 0.15 MW.745: the document whose unit the boxes follow: the open assembly, else the part. */
  const unitDoc = () => (ST.mode === 'assembly' && ST.asm ? ST.asm : ST.part);
  function setPartUnits(u, own = null) {
    const doc = unitDoc(), isAsm = doc !== ST.part;
    (isAsm ? asmHist : hist).push(doc, t('pc.units.undo'));
    if (own) doc.ownUnit = own;
    if (u) doc.sizeUnits = u; else delete doc.sizeUnits;
    PU.rememberUnits(u); PU.use(doc); if (isAsm) ST.asmDirty = true; else ST.dirty = true;
    renderAll();
    if (ST.mode === 'sketch') editor.draw();
    ST.draft?.refresh(); ST.hairs?.refresh(); ST.compare?.relabel();
    status(t('pc.units.status', { unit: u?.unit === 'own' ? u.name : t('pc.units.' + PU.choiceOf(u)) }));
  }
  /** 0.15 MW.620: a choice of the unit lists; 'own-new' asks for a unit of one's own first. */
  const ownOf = (part) => part?.ownUnit || (part?.sizeUnits?.unit === 'own' ? { name: part.sizeUnits.name, mark: part.sizeUnits.mark, mm: part.sizeUnits.mm } : null);
  async function chooseUnit(choice, step, places) {
    if (choice !== 'own-new') { setPartUnits(PU.unitsFor(choice, step, places, ownOf(unitDoc()))); return; }
    const part = unitDoc();
    syncUnitSwitch();
    const got = await askOwnUnit(ask, { cur: ownOf(part), places });
    if (!got || unitDoc() !== part) { renderAll(); return; }
    setPartUnits(PU.unitsFor('own', step, got.places, got.own), got.own);
  }
  // 0.15 MW.620: the Grid button on the sketch bar: on or off, kept in this browser; its words say the spacing now, in the part's unit
  const GRID_KEY = 'partcraft.sketchGrid';
  function syncGridButton() {
    const b = ui.skGrid; if (!b) return;
    const on = !!editor.grid, step = SG.stepWords(editor.gridStep(), PU.current());
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('is-on', on);
    b.querySelector('[data-sketch-grid-text]').textContent = on ? t('ui.sketch.grid') + ' · ' + step : t('ui.sketch.grid');
    b.title = t('ui.sketch.grid.title', { step });
    b.dataset.gridStep = String(editor.gridStep());
    if (ui.skGridSpacing) ui.skGridSpacing.classList.toggle('is-on', !!PU.ownGrid());
  }
  // 0.15 MW.620: a spacing of one's own, kept with the part (one undo step); "Automatic" follows the zoom again
  ui.skGridSpacing?.addEventListener('click', async () => {
    const part = ST.part, got = await askGrid(ask, { cur: SG.readGrid(part.sketchGrid) });
    if (!got || ST.part !== part) return;
    hist.push(part, t('pc.grid.undo'));
    if (got.grid) part.sketchGrid = got.grid; else delete part.sketchGrid;
    ST.dirty = true; PU.use(part);
    if (got.grid) { editor.setGrid(true); try { globalThis.localStorage?.setItem(GRID_KEY, '1'); } catch { /* not kept */ } } else editor.draw();
    syncGridButton();
    status(got.grid ? t('pc.grid.set', { step: SG.stepWords(got.grid.step, PU.current()) }) : t('pc.grid.set_auto'));
  });
  if (ui.skGrid) {
    try { editor.grid = globalThis.localStorage?.getItem(GRID_KEY) === '1'; } catch { /* private window */ }
    ui.skGrid.addEventListener('click', () => {
      editor.setGrid(!editor.grid);
      try { globalThis.localStorage?.setItem(GRID_KEY, editor.grid ? '1' : '0'); } catch { /* not kept */ }
      syncGridButton(); syncFloorGrid();
      status(editor.grid ? t('ui.sketch.grid.on', { step: SG.stepWords(editor.gridStep(), PU.current()) }) : t('ui.sketch.grid.off'));
    });
  }
  // 0.15 MW.745: an empty part opens on a grid in its unit, with no sketch open (off when the person turned Grid off)
  function syncFloorGrid() {
    let off = false;
    try { off = globalThis.localStorage?.getItem(GRID_KEY) === '0'; } catch { /* private window: on */ }
    const empty = !off && ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.part.features.length;
    ST.view?.setFloorGrid?.(empty ? SG.floorFor(PU.current(), PU.ownGrid()) : null);
  }
  function syncUnitSwitch() {
    const sw = ui.unitSwitch; if (!sw) return;
    const own = ownOf(unitDoc()); let opt = sw.querySelector('option[value="own"]');   // 0.15 MW.620: the named unit, under its own name
    if (own && !opt) { opt = el('option', { value: 'own' }); sw.insertBefore(opt, sw.querySelector('option[value="own-new"]')); }
    if (own) opt.textContent = own.name; else opt?.remove();
    const c = PU.choiceOf(unitDoc()?.sizeUnits);
    if (sw.value !== c) sw.value = c;
    const pw = ui.unitPlaces; if (pw) { const p = unitDoc()?.sizeUnits?.places, pv = p === undefined ? '' : String(p); if (pw.value !== pv) pw.value = pv; }   // 0.15 MW.620
  }
  const placesNow = () => unitDoc()?.sizeUnits?.places;
  if (ui.unitSwitch) ui.unitSwitch.addEventListener('change', () => { const step = unitDoc()?.sizeUnits?.step || 16; chooseUnit(ui.unitSwitch.value, step, placesNow()); });
  if (ui.unitPlaces) ui.unitPlaces.addEventListener('change', () => { const v = ui.unitPlaces.value, u = unitDoc()?.sizeUnits, c = PU.choiceOf(u); chooseUnit(c, u?.step || 16, v === '' ? undefined : Number(v)); });

  function renderAll() {
    PU.use(unitDoc());   // 0.14 MW.358: size boxes follow the part's unit; 0.15 MW.745: an assembly its own
    syncUnitSwitch(); syncGridButton(); syncFloorGrid();
    modeNotes().tree.hidden = ST.mode === 'assembly';
    modeNotes().asm.hidden = ST.mode !== 'assembly';
    modeNotes().factsH.textContent = ST.mode === 'assembly' ? t('app.facts.h_assembly') : t('app.props.part');
    if (ST.mode === 'assembly') ST.codeView?.sync();
    ST.conn?.sync();   // 0.14 MW.370: draw the marks (following faces and edges happens after a rebuild)
    if (ST.mode === 'assembly') { syncHandles(); renderAsmTree(); renderProps(); renderAsmFacts(); updateTools(); ui.hint.hidden = true; return; }   // MW.781: syncHandles takes down the size arrows left from Edit part   // renderProps: the assembly's panel in Design, an assemblies:true workspace's own otherwise (illustrate)
    paramsUI.render();   // first: it drops equations whose numbers were deleted
    syncPlanes(); syncHandles();
    ST.shellKit?.selChanged();
    renderTree(); renderProps(); renderFacts(); updateTools(); show3DSketches(); ui.hint.hidden = ST.ws !== WS.DESIGN || ST.mode === 'sketch' || ST.mode === 'drawing' || ST.part.features.length > 0;
    ST.bimLink?.sync();
    ST.define?.sync();   // 0.14 MW.233
    ST.codeView?.sync();   // 0.16 MW.936
  }

  let deletedItemsUi = null;
  const { SKETCH_TOOLS, applyEditState, editState, run, undoRedo } = mountToolbar({
    ST, ui, hist, asmHist, editor, settings, persistSettings, status, exactOff, editingFeature, rebuild, built, commit, endPick, startSketch, exitSketch, newFeature, btn, syncPlanes, renderAll, updateTools, download, fileBase, confirmDiscard, openNest, ask, focusStage,
    imported,
    selectParallel,   // 0.14 MW.120
    selectByRule,   // 0.14 MW.309
    selectTangent, selectLoop, selectSharp,   // 0.15 ORS4.34
    stepBody: (dir) => BUI.step(dir), endBodyStep: () => BUI.endStep(),   // 0.14 MW.175
    invertHidden: () => {   // 0.15 MW.720: the parts of an assembly, or the bodies of the part being modelled
      if (ST.mode === 'assembly' && !ST.asmDraw?.active) invertAsmHidden();
      else if (ST.mode === 'model') BUI.invertHidden();
      else status(t('bodies.invert.not_here'));
    },
    get wsCall() { return wsCall; },
    get host() { return host; },
    get checkPrint() { return checkPrint; },
    get openSheets() { return openSheets; },
    get printExport() { return printExport; },
    get setWorkspace() { return setWorkspace; },
    get openLaser() { return openLaser; },
    get newPart() { return newPart; },
    get openStandardPart() { return openStandardPart; },
    get openPartFromCode() { return openPartFromCode; },   // 0.14 MW.454
    get checkExport() { return checkExport; },   // 0.14 MW.304
    rebuildEverything,   // 0.16 ORS4.35
    displayStyle: (style) => { const on = ST.view.setDisplayStyle(style); for (const b of ui.tools.querySelectorAll('[data-cmd^="view-style-"]')) b.setAttribute('aria-checked', String(b.dataset.cmd === 'view-style-' + on)); status(t('view.style.set', { name: t('input.cmd.view.style-' + on) }), true); },
    historyPlay: { toggle: () => { if (!historyPlayer.playing()) hist.push(ST.part, t('history.play.undo')); return historyPlayer.toggle(); }, stop: () => historyPlayer.stop(), playing: () => historyPlayer.playing() },
    get deletedItems() { return (deletedItemsUi ||= mountDeletedItems({ ST, P, hist, root, el, status, rebuild, renderAll })); },   // 0.14 MW.295
    get openVault() { return openVault; },
    get openManySteps() { return openManySteps; },   // SU.615
    openSeveralFiles: async () => (await import('./several-files-ui.js')).openSeveralFiles({ ST, status, download, exact, ready, root, settings, fileHost }),   // MW.382
    get importDxf() { return importDxf; },   // DC.125
    get fileHost() { return fileHost; },
    get openFromHost() { return openFromHost; },
    get openWithoutPoints() { return openWithoutPoints; },   // MW.731
    get savePart() { return savePart; },
    get saveOlder() { return saveOlder; },
    get exportMesh() { return exportMesh; },
    get exportIfc() { return exportIfc; },
    get exportUsd() { return exportUsd; },
    get exportStep() { return exportStep; },
    openPackage: async () => (await import('./package-ui.js')).openPackage({ ST, el, root, status, download, fileBase, built, asmBuilt: () => asmBuilt(), exact, exitSketch, endPick, exportStep }),   // 0.14 MW.224
    get exportBrep() { return exportBrep; },   // 0.13 MW.3
    get exportIges() { return exportIges; },   // 0.14 CVT.1
    get exportCad() { return exportCad; },   // 0.14 CVT.1
    get exportForSw() { return exportForSw; },
    get enterDrawing() { return enterDrawing; },
    get oneStepDrawing() { return oneStepDrawing; },   // MW.252
    get leaveDrawing() { return leaveDrawing; },
    get drawingTool() { return drawingTool; },
    get exportDrawing() { return exportDrawing; },
    get printDrawing() { return printDrawing; },
    get exportTemplate() { return exportTemplate; },   // MW.61
    get exportOutline() { return exportOutline; },   // MW.231
    get exportDxf() { return exportDxf; },
    get editAct() { return editAct; },
    get enterAssembly() { return enterAssembly; },
    get backToAssembly() { return backToAssembly; },
    get asmInsertCopy() { return asmInsertCopy; },
    get asmStartJoint() { return asmStartJoint; },
    get asmCheck() { return asmCheck; },
    get asmEditPart() { return asmEditPart; },
    get closeAssembly() { return closeAssembly; },
    get noteChange() { return noteChange; },
    get rebuildAsm() { return rebuildAsm; },
    get ASM_EXPORTS() { return ASM_EXPORTS; },
  });
  ST.codeView = mountCodeView({ ST, root, settings, persistSettings, status, commit, commitView, undoRedo: (isUndo) => undoRedo(isUndo), selectFeature: (id) => selectFeature(id), newDocument: () => !hist.undoStack.length && !hist.redoStack.length });   // 0.16 MW.936
  /** ORS4.14: the assembly drawing closes by itself when the assembly (or the Design workspace) is left some other way. */
  function endStaleAsmSheet() {
    if (!ST.asmDraw?.active || (ST.mode === 'assembly' && ST.asm && ST.ws === WS.DESIGN)) return;
    ST.asmDraw.active = false; ST.drawingState = null; ui.sheet.hidden = true;
  }
  /** MW.678: the locked body the tools would act on now: one that is selected, or (nothing selected) any when all are locked. */
  function lockedTarget(selectedOnly = false) {
    if (ST.mode === 'assembly' || !ST.part || !lockedIds(ST.part).length) return null;
    const r = ST.regen, fb = r?.faceBody;
    if (!fb || !r.faces) return null;
    const faces = [];
    for (const m of [...ST.multi, ...(ST.pick ? [ST.pick] : [])]) {
      if (m.kind === 'face' && m.face !== undefined) faces.push(m.face);
      else if (m.kind === 'edge' && m.edge !== undefined) for (const n of r.edges[m.edge]?.faces || []) faces.push(r.faces.findIndex((x) => x.name === n));
      else if (m.kind === 'body' && m.tris && r.mesh?.triFace) faces.push(r.mesh.triFace[m.tris[0]]);
    }
    const hit = faces.map((i) => fb[i]).find((id) => id && isShapeLocked(ST.part, id));
    if (hit) return hit;
    if (selectedOnly && faces.length) return null;
    const all = (r.bodies || []).map((b) => b.id);
    return !faces.length && all.length && all.every((id) => isShapeLocked(ST.part, id)) ? all[0] : null;
  }
  // tools that reshape the body whose face or edge is selected; tools that reshape whatever they reach are greyed only when every body is locked
  const LOCK_PICK_TOOLS = ['fillet', 'chamfer', 'edgeprofile', 'shell', 'draft', 'hole', 'defeature', 'thread', 'knurl', 'emboss', 'qrcode', 'dome', 'scaleface', 'moveface', 'splitface', 'offsetface', 'mergefaces', 'resizehole', 'cornerrelief', 'deform', 'lipgroove', 'tabslot', 'kerfbend', 'scalebody', 'split', 'cells', 'panels', 'removebody'];
  const LOCK_ALL_TOOLS = ['cut-extrude', 'revolve-cut', 'web'];
  function unsyncShapeLock() {
    for (const b of ui.tools.querySelectorAll('[data-cmd][data-lock-base]')) { b.disabled = b.dataset.lockWas === '1'; b.title = b.dataset.lockBase; delete b.dataset.lockBase; delete b.dataset.lockWas; }
  }
  function syncShapeLock() {
    unsyncShapeLock();
    const picked = lockedTarget(), whole = picked && (ST.regen.bodies || []).every((b) => isShapeLocked(ST.part, b.id));
    if (!picked) return;
    const tip = t('bodies.locked.tip');
    for (const c of [...LOCK_PICK_TOOLS, ...(whole ? LOCK_ALL_TOOLS : [])]) for (const b of ui.tools.querySelectorAll(`[data-cmd="${c}"]`)) {
      b.dataset.lockWas = b.disabled ? '1' : '0'; b.dataset.lockBase = b.title;
      b.disabled = true; b.title = t('bodies.locked.tool', { tool: b.title.replace(/ — .*$/, '') || b.textContent.trim(), tip });
    }
  }
  /** MW.678: why newFeature(type) may not run now, or null. */
  function shapeLockWhy(type) {
    const list = type === 'cut-extrude' || type === 'web' ? LOCK_ALL_TOOLS : LOCK_PICK_TOOLS;
    if (!list.includes(type) || ['scalebody', 'split', 'cells', 'panels', 'removebody'].includes(type)) return null;   // the body tools say it themselves (bodies-ui.js)
    const id = lockedTarget(true);
    return id ? t('bodies.locked.why', { name: bodyLabel(ST.part, id) }) : null;
  }
  function updateTools() {
    unsyncShapeLock();
    if (bentShown() && !(ST.mode === 'model' && ST.ws === WS.DESIGN)) hideBent();   // 0.14 MW.184
    if (ST.bodyFocus && !(ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.pendingSketch && !ST.measure?.active)) BUI.endStep();   // 0.14 MW.175: another tool ends stepping
    showTouchBar();
    endStaleAsmSheet();
    const asmSheet = !!ST.asmDraw?.active;   // ORS4.14: the toolbar of an assembly drawing is a drawing's
    if (ST.placer?.active && (ST.mode !== 'assembly' || ST.ws !== WS.DESIGN || asmSheet)) ST.placer.stop();   // 0.14 MW.281: the card and preview belong to the assembly's 3D view
    const inSk = ST.mode === 'sketch', inAsm = ST.mode === 'assembly' && !asmSheet, inDr = ST.mode === 'drawing' || asmSheet, inPick = ST.mode === 'pick';
    // contextual: sketch tools only while sketching, features only on the part, drawing tools on the sheet, assembly tools only in an assembly
    for (const g of ui.tools.querySelectorAll('[data-group]')) g.hidden = (inAsm && ['sketch', 'features'].includes(g.dataset.group)) || (inSk && ['features', 'drawing'].includes(g.dataset.group)) || (inDr && ['sketch', 'features', 'assembly'].includes(g.dataset.group)) || (inPick && ['sketch', 'drawing', 'assembly'].includes(g.dataset.group));
    syncScriptButtons();   // 0.15 MW.605
    // workspaces: Design's groups only in Design; each other workspace's groups only in it
    for (const g of ui.tools.querySelectorAll('[data-group]')) { const w = g.dataset.workspaceGroup; if (w) g.hidden = w !== ST.ws.id; else if (ST.ws !== WS.DESIGN && DESIGN_GROUPS.includes(g.dataset.group)) g.hidden = true; }
    for (const b of ui.tools.querySelectorAll('[data-group="drawing"] [data-cmd]')) b.hidden = b.dataset.cmd === 'drawing-onestep' ? inAsm || asmSheet : b.dataset.cmd === 'dr-checkexport' ? false : b.dataset.cmd === 'drawing' ? inDr : !inDr;   // 0.14 MW.304: Check an export is there with or without a sheet open
    for (const b of ui.tools.querySelectorAll('[data-group="features"] [data-cmd]')) b.hidden = b.dataset.cmd === 'pick-done' ? !inPick : inPick;
    const fm = ui.tools.querySelector('[data-features-menu]'); if (fm) fm.hidden = inPick;
    for (const dm of ui.tools.querySelectorAll('[data-drawing-menu], [data-dims-menu], [data-annot-menu]')) dm.hidden = !inDr || (asmSheet && dm.hasAttribute('data-dims-menu'));   // ORS4.12, ORS4.11, ORS4.13
    for (const b of ui.tools.querySelectorAll('[data-asm-sheet-only]')) b.hidden = !asmSheet;   // ORS4.14: balloons and the parts list
    for (const b of ui.tools.querySelectorAll('[data-group="drawing"] [data-cmd^="dr-"]')) b.setAttribute('aria-pressed', String(!!ST.drawingState && ST.drawingState.tool === b.dataset.cmd.slice(3)));
    for (const b of ui.tools.querySelectorAll('[data-group="sketch"] [data-cmd]')) b.hidden = b.dataset.cmd === 'sketch' ? inSk : !inSk;
    for (const d of ui.tools.querySelectorAll('[data-sketch-menu]')) d.hidden = !inSk;
    for (const b of ui.tools.querySelectorAll('[data-cmd^="asm-"]')) {
      const c = b.dataset.cmd;
      b.hidden = inAsm ? ['asm-new', 'asm-back'].includes(c) : !(c === 'asm-new' || (c === 'asm-back' && ST.editPartOf));
      if (c === 'asm-new') b.hidden = inAsm || !!ST.editPartOf;
    }
    for (const b of ui.tools.querySelectorAll('[data-cmd="export-bom"], [data-cmd="export-robot"]')) b.hidden = !inAsm;   // ORS4.6
    // File › Standard part opens a new part: not offered inside a sketch, which keeps the sketch toolbar to one row at 1440 px
    for (const b of ui.tools.querySelectorAll('[data-cmd="std-part"]')) b.hidden = inSk;
    for (const b of ui.tools.querySelectorAll('[data-cmd="face-sketch"]')) b.hidden = ST.mode !== 'model';   // 0.16 MW.1017
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-measure"]')) b.setAttribute('aria-checked', String(!!ST.measure?.active));
    ST.keep?.syncMenu();   // 0.15 MW.468
    if (ST.compare?.active && (ST.ws !== WS.DESIGN || ST.mode !== 'model' || ST.measure?.active || ST.section?.active || ST.draft?.active)) ST.compare.stop();   // 0.14 MW.147
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-compare"]')) b.setAttribute('aria-checked', String(!!ST.compare?.active));
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-note"]')) b.setAttribute('aria-checked', String(!!ST.notes?.cmdActive));
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-notes"]')) b.setAttribute('aria-checked', String(!!ST.notes?.panelOpen));
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-checks"]')) b.setAttribute('aria-checked', String(!!ST.checks?.panelOpen));   // 0.14 MW.397
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-holes"]')) b.setAttribute('aria-checked', String(!!ST.holes?.panelOpen));
    for (const b of ui.tools.querySelectorAll('[data-cmd="sheet-check"]')) b.setAttribute('aria-checked', String(!!ST.sheetCheck?.panelOpen));   // 0.14 MW.294
    ST.refpics?.sync();   // 0.14 MW.206: the pictures and their panel follow the part, the mode and the workspace
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-refpics"]')) b.setAttribute('aria-checked', String(!!ST.refpics?.open));
    for (const [c, k] of [['view-datum', 'datum'], ['view-tolframe', 'fcf'], ['view-sizenote', 'size'], ['view-dimension', 'dim'], ['view-ordinate', 'ord']]) for (const b of ui.tools.querySelectorAll(`[data-cmd="${c}"]`)) b.setAttribute('aria-checked', String(ST.annot?.tool === k));   // 0.14 MW.405
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-annots"]')) b.setAttribute('aria-checked', String(!!ST.annot?.showing));
    ST.annot?.redraw();
    ST.notes?.redraw();
    ST.checks?.redraw();   // 0.14 MW.397
    ST.holes?.redraw();
    ST.sheetCheck?.redraw();   // 0.14 MW.294
    ST.spots?.redraw();
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-section"]')) b.setAttribute('aria-checked', String(!!ST.section?.active));
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-light"]')) { b.setAttribute('aria-checked', String(settings.lightDisplay)); b.hidden = ST.mode !== 'assembly'; }
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-planes"]')) b.setAttribute('aria-checked', String(settings.planes));
    for (const [c, k] of [['dr-thinlines', 'thinLines'], ['dr-readable', 'readableNotes']]) for (const b of ui.tools.querySelectorAll(`[data-cmd="${c}"]`)) b.setAttribute('aria-checked', String(settings[k]));   // 0.14 MW.311
    ST.sheetView?.setLook({ thin: settings.thinLines, readable: settings.readableNotes });
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-hairs"]')) b.setAttribute('aria-checked', String(!!ST.hairs?.active));   // 0.14 MW.528
    for (const b of ui.tools.querySelectorAll('[data-cmd="view-continuity"]')) b.setAttribute('aria-checked', String(!!ST.continuity?.active));   // 0.15 MW.641
    for (const [c, m] of [['view-draft', 'draft'], ['view-zebra', 'zebra'], ['view-curvature', 'curvature'], ['view-symmetry', 'symmetry']]) for (const b of ui.tools.querySelectorAll(`[data-cmd="${c}"]`)) b.setAttribute('aria-checked', String(!!ST.draft?.active && ST.draft.menuMode === m));
    // a workspace with its own history (Illustrate's manual) says when Undo / Redo can act (0.7, asked by illustrate)
    const wsUndo = ST.ws !== WS.DESIGN && typeof ST.ws.undoState === 'function' ? wsCall('undoState', host) : null;
    ST.asmSlow?.offer(inAsm);   // 0.13 MW.119
    ST.asmSimplify?.offer(inAsm);   // 0.14 MW.154
    ST.asmEnvelope?.offer(inAsm);   // 0.15 MW.632
    ST.asmFasteners?.offer(inAsm);   // 0.14 MW.142
    ST.asmStacks?.offer(inAsm);   // 0.15 MW.747
    if (!inAsm) ST.socketReach?.close();   // 0.14 MW.121
    for (const b of ui.tools.querySelectorAll('[data-cmd]')) {
      const c = b.dataset.cmd;
      if (b.closest('[data-workspace-group]')) { wsToolState(b); continue; }
      if (wsUndo && (c === 'undo' || c === 'redo')) { b.disabled = !wsUndo[c]; continue; }
      let dis = !ST.M && !['new', 'open'].includes(c);
      if (inAsm) {
        if (c === 'asm-insert-copy') dis = dis || !ST.asm?.instances.length;
        if (c === 'asm-edit') dis = dis || ST.asmSel?.kind !== 'inst';
        if (c === 'asm-place') { dis = dis || !ST.asm?.instances.length; b.setAttribute('aria-pressed', String(!!ST.placer?.active)); }   // 0.14 MW.281
        if (c === 'asm-fasten') { dis = dis || !ST.asm?.instances.length; b.setAttribute('aria-pressed', String(ST.fasten?.mode?.kind === 'fasten')); }   // ORS4.16
        if (c === 'asm-couple') dis = dis || !ST.asm?.joints.some((j) => A.dofOf(j).length);   // ORS4.4
        if (c === 'asm-group') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.groupPick)); }   // 0.14 MW.366
        if (c === 'asm-center') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.jointPick?.center)); }   // 0.14 MW.395
        if (c === 'asm-joint') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.jointPick && !ST.jointPick.repick && !ST.jointPick.center && !ST.jointPick.frames && !ST.jointPick.tangent)); }
        if (c === 'asm-tangent') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.jointPick?.tangent)); }   // MW.82
        if (c === 'asm-frames') { dis = dis || !ST.asm?.instances.length; b.setAttribute('aria-pressed', String(!!ST.jointPick?.frames)); }   // MW.781
        if (c === 'asm-stackup') b.setAttribute('aria-pressed', String(!!ST.stackup?.active));
        if (c === 'asm-contact') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.contactStudy?.active)); }
        if (c === 'asm-near') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.asmNear?.active)); }   // 0.16 MW.1196
        if (c === 'asm-clearance') { dis = dis || (ST.asm?.instances.length || 0) < 2; b.setAttribute('aria-pressed', String(!!ST.asmClear?.active)); }   // 0.14 MW.174
        if (c === 'asm-socket-reach') { dis = dis || !ST.asm?.instances.length; b.setAttribute('aria-pressed', String(!!ST.socketReach?.active)); }   // 0.14 MW.121
        if (c === 'asm-slow') b.setAttribute('aria-pressed', String(!!ST.asmSlow?.active));   // 0.13 MW.119
        if (c === 'asm-simplify') b.setAttribute('aria-pressed', String(!!ST.asmSimplify?.active));   // 0.14 MW.154
        if (c === 'asm-mount') dis = dis || !ST.asm?.instances.length || ST.asmSel?.kind !== 'inst';   // MW.1082: one placed part selected
        if (c === 'asm-cut') { dis = dis || !ST.asm?.instances.length; b.setAttribute('aria-pressed', String(!!ST.cuts?.active)); }   // MW.782
        if (c === 'asm-envelope') { dis = dis || !ST.asm?.instances.length; b.setAttribute('aria-pressed', String(!!ST.asmEnvelope?.active)); }   // 0.15 MW.632
        if (c === 'asm-fasteners') b.setAttribute('aria-pressed', String(!!ST.asmFasteners?.active));   // 0.14 MW.142
        if (c === 'asm-stacks') b.setAttribute('aria-pressed', String(!!ST.asmStacks?.active));   // 0.15 MW.747
        if (c === 'asm-motion') { dis = dis || !ST.asm?.joints.some((j) => A.dofOf(j).length); b.setAttribute('aria-pressed', String(!!ST.motion?.active)); }
        if ((/^export-/.test(c) && !ASM_EXPORTS.includes(c)) || c === 'view-normal') dis = true;
        if (['export-step', 'export-step214', 'export-step203'].includes(c) && !ST.asm?.cuts?.length) { dis = dis || !ST.useExact; if (exactOff()) b.title = (b.title.replace(/ — .*$/, '') || b.textContent.trim()) + ' — ' + t('kernel.not_built.short'); }
        if (c === 'undo') dis = !asmHist.undoStack.length;
        if (c === 'redo') dis = !asmHist.redoStack.length;
        b.disabled = dis;
        continue;
      }
      if (c === 'asm-new') dis = dis || inSk || !(ST.regen?.mesh || ST.asm);
      if (SKETCH_TOOLS[c] || ARC_CMDS[c] || c === 'construction' || c === 'exit-sketch') dis = dis || !inSk;
      if (c === 'sketch') dis = dis || inSk;
      if (['extrude', 'cut-extrude', 'revolve', 'revolve-cut', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'cellgrid', 'kerfbend', 'lipgroove', 'tabslot', 'mirror', 'view-normal', 'view-save', 'view-load-file', 'view-copy-from'].includes(c) || /^view-(iso|front|back|top|bottom|right|left|saved-\d|home|roll|level)$/.test(c)) dis = dis || inSk || inDr;
      if (['plane', 'axis', 'point', 'points-table', 'named-spot', 'connector', 'helix', 'coil', 'shape-box', 'shape-cylinder', 'shape-cone', 'shape-sphere', 'shape-torus', 'shape-tube', 'shape-pyramid', 'shape-wedge', 'shape-ellipsoid', 'shape-dome', 'boxlid-sizes', 'boxlid-opening', 'cutter', 'hardware-standoff', 'hardware-clip', 'hardware-hinge', 'hardware-knob', 'hardware-bracket', 'hardware-hook', 'hardware-bearing', 'hardware-pulley', 'hardware-spline', 'hardware-spring', 'gear-spur', 'gear-helical', 'gear-herringbone', 'gear-ring', 'gear-rack', 'gear-ratchet', 'knurl', 'edgeprofile', 'emboss', 'qrcode', 'dome', 'scaleface', 'moveface', 'splitface', 'resizehole', 'deform'].includes(c)) dis = dis || inSk || inDr;
      // with no exact kernel at all (0.4) these stay clickable and answer "Not built yet" (run), so touch users get the words too
      if (MESH_BUILT.has(c) && exactOff()) { dis = dis || inSk || inDr; b.title = b.title.replace(/ — .*$/, '') || b.textContent.trim(); delete b.dataset.notBuilt; }   // the mesh kernel builds these (K.4)
      else if (SHEET_MENU.includes(c) || c === 'sheet-check') { dis = dis || inSk || inDr; delete b.dataset.notBuilt; }   // ORS4.3: sheet metal is built by the mesh kernel
      else if (BODY_MENU.includes(c) || RIB_MENU.includes(c) || c === 'sweep' || c === 'pipe' || c === 'loft') {   // 0.13 ORS4.45: bodies (and sweep, loft) are built by OpenCascade (a developer's override) or by the Exact Solids add-on; else the words say which is missing
        dis = dis || inSk || inDr;
        const base = b.dataset.exactBase ?? (b.dataset.exactBase = b.title.replace(/ — (needs|not built).*$/, ''));
        if (bodiesOk()) { b.title = base; delete b.dataset.notBuilt; }
        else { b.title = exactSolids() ? t('app.tools.needs_exact_solids', { title: base }) : exactOff() ? base + ' — ' + t('kernel.not_built.short') : t('app.tools.needs_exact_off', { title: base }); b.dataset.notBuilt = ''; }
      }
      else if (['fillet', 'chamfer', 'shell', 'sweep', 'pipe', 'loft', 'draft', ...SURFACE_MENU, ...BODY_MENU, ...RIB_MENU].includes(c) && exactOff()) { dis = dis || inSk || inDr; b.title = (b.title.replace(/ — .*$/, '') || b.textContent.trim()) + ' — ' + t('kernel.not_built.short'); b.dataset.notBuilt = ''; }
      else if (['fillet', 'chamfer', 'shell', 'sweep', 'pipe', 'loft', 'draft', ...SURFACE_MENU, ...BODY_MENU, ...RIB_MENU].includes(c)) { dis = dis || inSk || inDr || !ST.useExact; const base = b.dataset.exactBase ?? (b.dataset.exactBase = b.title.replace(/ — needs.*$/, '')); b.title = ST.useExact ? base : t(exact.state === 'loading' ? 'app.tools.needs_exact_loading' : 'app.tools.needs_exact_off', { title: base }); }
      if (c === 'drawing') dis = dis || inSk || !ST.regen?.mesh;
      if (c === 'drawing-onestep') dis = dis || inSk || inAsm || asmSheet || !ST.regen?.mesh;   // MW.252
      if (c === 'export-brep') { dis = dis || inSk || !ST.regen?.mesh; b.title = b.title.replace(/ — .*$/, '') || b.textContent.trim(); }   // 0.13 MW.3: BREP is written from the mesh kernel's exact faces (step-exact.js's model)
      if (/^export-(step(214|203)?|iges|fcstd|sldprt|f3d|3dm|usd-exact)$/.test(c)) { dis = dis || inSk || !ST.regen?.mesh; b.title = b.title.replace(/ — .*$/, '') || b.textContent.trim(); }   // 0.9.1: exact STEP is written from the mesh kernel too (step-exact.js)
      if (c === 'asm-new') dis = dis || inDr || inPick;
      if (c === 'undo') dis = !(asmSheet ? asmHist : hist).undoStack.length;   // ORS4.14
      if (c === 'redo') dis = !(asmSheet ? asmHist : hist).redoStack.length;
      b.disabled = dis;
      if (SKETCH_TOOLS[c]) b.setAttribute('aria-pressed', String(inSk && editor.tool === SKETCH_TOOLS[c]));
      if (ARC_CMDS[c]) b.setAttribute('aria-pressed', String(inSk && editor.tool === 'arc' && editor.arcM === ARC_CMDS[c]));
      if (c === 'sketch') b.setAttribute('aria-pressed', String(ST.pendingSketch));
    }
    applyEditState();
    ST.namedViews?.sync();   // 0.14 MW.160: the saved views in View › Views
    ST.homeView?.sync();   // MW.664
    ST.selSetsUi?.sync();   // 0.14 MW.379: the Selections list
    syncParallel();
    syncChain();
    syncPerforate();
    syncWsSwitcher();
    syncShapeLock();
  }





  // ---------------------------------------------------------------- edit: copy, cut, paste, duplicate, select
  function readStoredClip() {
    try { const raw = localStorage.getItem(C.STORAGE_KEY); return raw ? C.readClip(raw) : null; } catch { return null; }
  }
  const { editAct, modelEdit, setClip } = mountEdit({
    imported,
    ST, ui, editor, status, editingFeature, built, commit, sketchCommit, showMarks, deleteSelected, announcePick, renderProps, renderAll, updateTools, editState, readStoredClip, focusStage, deleteSteps,
    get buildPart() { return buildPart; },
    get placeBeside() { return placeBeside; },
    get wsCall() { return wsCall; },
    get host() { return host; },
    get deleteNote() { return deleteNote; },
    get composeShow() { return composeShow; },
    drawingEdit: (c) => drawingEdit(c),   // ORS4.13: copy, cut, paste and the rest on a drawing sheet
    get asmDelete() { return asmDelete; },
    get highlightAsm() { return highlightAsm; },
    get instById() { return instById; },
    get commitAsm() { return commitAsm; },
  });






  const { enterAssembly, startAssembly, buildPart, rebuildAsm, asmBuilt, showInstances, highlightAsm, commitAsm, instById, jointById, asmPick, asmStartJoint, placeBeside, asmInsertCopy, asmDelete, asmCheck, asmEditPart, backToAssembly, closeAssembly, saveAssembly, openAssemblyText, renderAsmTree, renderAsmFacts, renderAsmProps, invertHidden: invertAsmHidden } = mountAssembly({
    ST, ui, hist, asmHist, status, exact, rebuild, keepFocus, endPick, exitSketch, field, numInput, selectInput, check, btn, msg, renderProps, renderAll, updateTools, download, ask, notInDesign, f3,
    get wsCall() { return wsCall; },
    get host() { return host; },
    asmDrawingSync: () => asmDrawingSync(),   // ORS4.14: an open assembly drawing follows the assembly
  });

  /** Save as a web page (web-page.js; 0.14 MW.157): the part at the steps picked, built with the kernel in use, as one HTML file. */
  async function openWebPageDialog() {
    if (ST.mode === 'sketch') exitSketch();
    if (!ST.M && !ST.useExact) { status(t('app.export.no_solid')); return; }
    await built();
    const { openWebPage } = await import('./web-page-ui.js');
    await openWebPage({ ask, status, download, commit, built, buildPart, fileBase, part: () => ST.part, mesh: () => ST.regen?.mesh || null });
  }

  /** 0.14 MW.263: the parameter sweep: variants built beside the open part, as the variant pack builds them. */
  async function openSweepDialog(acts) {
    if (ST.mode === 'sketch') exitSketch();
    if (!ST.M && !ST.useExact) { status(t('app.export.no_solid')); return; }
    await built();
    const { openParamSweep } = await import('./param-sweep-ui.js');
    openParamSweep({
      root, status, download, fileBase, part: () => ST.part, buildPart,
      massProps: ST.useExact ? (p) => exact.call('measureMass', { part: p }) : null,
      saveSettings: (s) => { if (JSON.stringify(s) !== JSON.stringify(ST.part.paramSweep || null)) commitView(t('psweep.undo.settings'), () => { ST.part.paramSweep = s; }); },
      ...acts,
    });
  }

  /** Variant pack (variants.js): every chosen configuration built with the kernel in use, as one zip. */
  async function openVariantPackDialog() {
    if (ST.mode === 'sketch') exitSketch();
    if (!ST.M && !ST.useExact) { status(t('app.export.no_solid')); return; }
    await built();
    const { openVariantPack } = await import('./variants-ui.js');
    await openVariantPack({
      ask, status, download, part: () => ST.part, fileBase,
      buildPart,
      stepFor: ST.useExact ? (p) => exact.call('step', { part: p, schema: 'AP242' }).then((r) => r.text)
        : (p, r) => import('./step-exact.js').then((SE) => SE.stepExact(r, p.name || 'part', { segments: p.resolution || 64, material: p.material }).text),   // 0.9.1: exact STEP from the mesh kernel
    });
  }























  const { drawingRefresh, leaveDrawing, exportDxf, exportTemplate, exportOutline, renderDrawingProps, checkPrint, exportMesh, exportIfc, exportUsd, exportStep, exportIges, exportCad, exportBrep, exportForSw, enterDrawing, drawingTool, exportDrawing, checkExport, deleteNote, composeShow, importStep, importMesh, importKicadBoard, commitDrawing, exportSet, drawingClick, viewKey, drawingEdit, drawingNudge, openAsmDrawing, asmDrawingSync, oneStepDrawing, drawingFiles, drawingCompose, printDrawing, drawingPdfNow } = mountDrawingSheet({
    asmHist, commitAsm: (...a) => commitAsm(...a),   // ORS4.14: the assembly drawing's undo
    setNozzle: (mm) => paramsUI.setNozzle(mm),   // 0.14 MW.177: Check for 3D printing's nozzle width
    ST, ui, hist, editor, settings, looksLikePad, status, exact, exactOff, named, exactWhy, editingFeature, built, keepFocus, commit, endPick, exitSketch, field, numInput, textInput, selectInput, check, btn, msg, renderProps, renderAll, updateTools, download, fileBase, openText, confirmDiscard, ask, focusStage, notInDesign, f3,
  });















  // ---------------------------------------------------------------- files
  function download(bytes, name, type) {
    if (ST.capture) { ST.capture.push({ bytes, name, type }); return; }   // 0.14 MW.590: Export on every save catches the file the Export menu's writer would download
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = el('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    // 0.14 MW.541: Precise mode: the export goes on; a line says how many sizes have no source (parameters, and numbers typed into a feature)
    const pp = ST.part?.params;
    if (pp?.precise) {
      const typed = [...partAdapter.targets(ST.part).keys()].filter((k) => !paramLinkOf(ST.part, k)).length;
      const n = unsourcedNames(pp).length + typed;
      if (n) setTimeout(() => status(t('src.export_note', { n })), 120);
    }
  }
  /** Export one body alone (the body list's Export menu): STL and 3MF from that body's triangles, STEP exact from the exact kernel (that body's solids), else faceted. */
  async function exportBody(id, kind) {
    if (!bodyMesh(ST.regen, id)) { status(t('app.export.no_solid')); return; }
    const src = await ST.threadExport.source();   // cosmetic threads cut in the file only (export-threads-ui.js)
    if (!src) return;
    const mesh = bodyMesh(src.regen, id);
    if (!mesh) { status(t('app.export.no_solid')); return; }
    const label = bodyLabel(ST.part, id), file = (fileBase() + ' - ' + label).replace(/[^A-Za-z0-9 _.,-]+/g, '_').slice(0, 120);
    try {
      if (kind === 'stl') download(X.stlBinary(mesh, file), file + '.stl', 'model/stl');
      else if (kind === '3mf') {   // 0.14 MW.319
        const { threeMfObjects, propsOf } = await import('./export-mesh.js'), { partColors3mf } = await import('./print-colors-choice.js');
        const picked = await partColors3mf({ ask, el, t, mesh, name: file, objects: threeMfObjects({ ...src.part, name: label }, src.regen, mesh, file),
          design: { get: () => ST.part.filaments, set: (map) => commitView(t('app.export.3mf.colors.undo'), () => { if (Object.keys(map).length) ST.part.filaments = map; else delete ST.part.filaments; updateTools(); }) } });   // 0.15 MW.796
        if (picked) download(X.threeMf(mesh, file, { ...picked, props: propsOf(src.part) }), file + '.3mf', 'model/3mf');   // 0.16 ORS4.39: the part's own properties go in as metadata
      }
      else if (kind === 'obj' || kind === 'glb' || kind === 'ply' || kind === 'wrl' || kind === 'amf' || kind === 'scad') {   // 0.14 MW.169; 0.16 MW.1087
        const { partScene, writeMesh } = await import('./export-mesh.js');
        const r = writeMesh(kind, partScene({ ...src.part, name: label }, mesh, file), file);
        download(r.data, file + '.' + r.ext, r.mime);
      }
      else if (ST.useExact && !src.cut) { const { text } = await exact.call('step', { part: ST.part, schema: 'AP242', body: id }); download(inStepUnit(text, ST.part), file + '.step', 'model/step'); }
      else {
        // 0.13 ORS4.45: with the Exact Solids add-on and the part built on it, the body's own exact solid is written; else the body's triangles (faceted), and the line says so
        const KX = !src.cut && ST.regen?.krn && !ST.regen.krn.fallback ? krnAddon() : null;
        let r = null;
        if (KX) { try { r = await krnStep(ST.part, label, id); } catch { r = null; } }
        if (r && r.ok) { download(inStepUnit(r.text, ST.part), file + '.step', 'model/step'); status(t('bodies.export.done_exact', { file: file + '.step', name: label })); return; }
        download(inStepUnit(X.stepFaceted(mesh, file).text, ST.part), file + '.step', 'model/step');
        status(t('bodies.export.done_faceted', { file: file + '.step', name: label }) + src.note); return;
      }
      status(t('bodies.export.done', { file: file + '.' + kind, name: label }) + src.note);
    } catch (err) { status(t('app.export.step_failed', { error: err.message })); }
  }
  function fileBase() { return (ST.part.name || 'part').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'part'; }

  const { fileHost, openFromHost, openWithoutPoints, openVault, savePart, saveOlder, newPart, openStandardPart, openPartFromCode, openSwExport, noteChange, openSheets, printExport, openLaser } = mountFiles({
    ST, $, ui, hist, asmHist, status, exact, exactOff, ready, rebuild, built, endPick, exitSketch, btn, syncPlanes, renderAll, closeAssembly, saveAssembly, leaveDrawing, importStep, importMesh, importKicadBoard, download, fileBase, openText, confirmDiscard, ask,
    get host() { return host; },
    settings, getGrid: () => !!editor.grid,   // 0.16 MW.1080: the project policy reads the design against them
    get GU() { return GU; },   // 0.14 MW.454: a generated part made from a code is run at once
    buildPart: (p) => buildPart(p),   // 0.16 MW.1117: the standard parts' pictures are built off to the side
    get importDxf() { return importDxf; },   // DC.125 (files-ui.js openFile: a .dxf opens as a sketch)
  });
  mountPartTabsCtl({ ST, ui, root, hist, asmHist, t, status, ask, closeAssembly, backToAssembly, exitSketch, endPick, leaveDrawing, openText, newPart, fileBase, renderAll, noteChange, confirmDiscard, asmBuilt });   // MW.1209: several files open, one tab each
  ST.fileHost = fileHost;   // 0.14 MW.359: linked parts find their files through it
  ST.designKind = mountDesignKind({ ST, hist, asmHist, status, ask, ready, renderAll, exitSketch, leaveDrawing, endPick, closeAssembly, backToAssembly, enterAssembly, startAssembly });   // 0.15 MW.392
  const { openManySteps } = mountStepBatch({ ST, status, openText, confirmDiscard, closeAssembly, download, settings, persist: persistSettings, get fileHost() { return fileHost; } });   // SU.615
  const { importDxf } = mountDxfSketch({ ST, ui, status, ask, commit, built, renderAll, exitSketch, endPick, download,   // DC.125
    addCurves: (doc, label) => (ST.ws.id !== 'surfaces' && !setWorkspace('surfaces') ? { ok: false, error: { key: 'nurbs.ui.err.failed', vars: { error: 'workspace' } } } : surfacesReceive(host, doc, label)) });   // 0.15: DXF heights as curves
  ST.noteReveal = {   // 0.16 MW.1148: what a click on a note about a feature, a parameter or a body shows
    feature: (id) => { if (P.featureById(ST.part, id)) { selectFeature(id); paramsUI.showTab('props'); } },
    param: (name) => { paramsUI.showParam(name); },
    body: (id) => { ST.bodyFocus = id; refreshHidden(); renderProps?.(); },
  };
  stepLook = mountStepLook({ ST, ui, status, ask, t, X, exact, download, openText, confirmDiscard, fileBase, preview: stepPreview });   // 0.14 MW.324: the history slider; a past step as a part or a file
  stepLook.refresh();














  /** `tab` (part-tabs-ctl.js): the file of a tab coming back to the front, kept as it was: the object, its history, its own ids. */
  async function openText(text, name, tab = null) {
    ST.vaultRef = null;   // the vault sets its own mark after it opens a file (vault-app.js)
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') leaveDrawing();
    if (tab?.kind === 'assembly') { await openAssemblyText(text, name, tab); return; }
    if (!tab && /"format"\s*:\s*"partcraft-assembly"/.test(text.slice(0, 400))) { await openAssemblyText(text, name); return; }
    if (/"format"\s*:\s*"cadcraft-sw-export"/.test(text.slice(0, 400))) { await openSwExport(text, name); return; }
    let p;
    if (tab) p = tab.obj;
    // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    else try { p = P.readPart(text); } catch (err) { status(err.message); await ST.refuseOpen(ST.opening); await ask({ title: t('app.file.cannot_open', { name }), text: err.message, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    if (!tab && ST.tabs && !(await ST.tabs.parkForOpen())) return;   // several files open: the one in front waits in its own tab (or the question is refused in words)
    if (ST.mode === 'assembly' && !(await closeAssembly())) return;   // a part file leaves the open assembly (asking when it has changes)
    if (ST.mode === 'sketch') exitSketch();
    if (!tab) P.takeIdBlock(p);   // 0.11 DC.27: this session's new feature ids come from a block of its own (a tab coming back keeps the block it had)
    ST.part = p;
    clearTreeSearch();   // 0.15 MW.802: a search or filter of the part that was open (body ids repeat between parts)
    if (tab) hist.h = tab.history; else hist.clear();
    ST.dirty = false; ST.sel = null; ST.pick = null; ST.multi = []; ST.pendingSketch = false;
    ST.kernelSeen = undefined;
    ST.restore?.leave(); ST.restore?.noteSaved();   // 0.14 MW.357
    ST.makeCheck?.close();   // 0.14 MW.361: findings are of the part that was open
    ST.checks?.reset();   // 0.14 MW.397: the opened file's checks are of the part as it opens
    ST.holes?.reset();
    ST.sheetCheck?.reset();   // 0.14 MW.294
    ST.view.setHighlight(null);
    ST.stopped = null;   // 0.16 MW.1188: a new file starts clean; a Stop pressed while IT builds sets it again
    rebuild(); renderAll();
    await built();
    showKernel();
    syncPlanes();
    if (tab) { ST.shellKit?.opened(); surfacesChanged(host); nodesChanged(host); ST.tabs.back(tab); return; }   // the view it had, the unsaved mark and the file come back (part-tabs-ctl.js); no opening words
    if (ST.homeView) ST.homeView.show(); else ST.view.view('iso');   // MW.664: a design opens at its home view
    ST.shellKit?.opened(); surfacesChanged(host); nodesChanged(host);
    ST.tabs?.enter('part', name);
    const errs = ST.regen ? [...ST.regen.results.values()].filter((r) => r.status === 'error').length : 0;   // no kernel at all: the file is open, nothing is built
    if (!ST.stopped) status(errs ? t('app.file.opened_failing', { name, n: ST.part.features.length, errs }) : t('app.file.opened', { name, n: ST.part.features.length }));   // 0.16 MW.1188: a build the person just stopped keeps its words (Build stopped…) instead of "Opened …"
    ST.designKind?.note(ST.opening?.name || name, ST.designKind.current());   // 0.15 MW.392
    for (const n of P.lastFolderNotes()) status(t(n.key, n.vars || {}), true);   // 0.13 MW.20: a broken folder was left out
    if (ST.addonsReady) sayAddonMissing();   // 0.12 ORS4.18
    sayFontMissing(ST.part).catch(() => {});   // 0.15 MW.655
  }
  /** MW.655: a part whose texts name computer fonts: name the ones that are not here (or cannot be checked yet) and the bundled stand-in. */
  async function sayFontMissing(part) {
    const used = partFontFamilies(part);
    if (!used.length) return;
    const lc = await localFontsQuietly();
    if (ST.part !== part) return;
    const lost = used.filter((u) => fontRule(u.family, lc.state, lc.list) !== 'local');
    if (!lost.length) return;
    status(t(lc.state === 'ask' ? 'app.file.fonts_unchecked' : 'app.file.fonts_missing', { names: lost.map((u) => u.family).join(', '), fallback: [...new Set(lost.map((u) => BUNDLED[u.font].name))].join(', ') }), true);
  }
  function sayAddonMissing() {
    const lost = [...(ST.regen?.results.values() || [])].filter((r) => r.addonState).length;
    if (lost) status(t('addonfeat.opened_missing', { n: lost }), true);
  }









  async function confirmDiscard() {
    if (ST.tabs?.on() && !ST.tabs.closing) return true;   // a file opens in a tab of its own: the one in front keeps its changes
    if (!ST.dirty) return true;
    const ch = await ask({ title: t('app.file.unsaved_title'), text: t('app.file.unsaved_text', { name: ST.part.name }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['discard', t('app.file.discard'), 'pc-btn btn-line btn-danger btn-xs-cc'], ['save', t('app.btn.save_first'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch === 'save' && ST.leftOut) return (await savePart()) === true;   // MW.731: this Save asks first; wait for the answer
    if (ch === 'save') { savePart(); return true; }
    return ch === 'discard';
  }

  /** ORS4.3: any sheet metal part laid flat (an assembly's too): built on the mesh kernel here, then unfolded. */
  const flatOfSheetPart = async (pt) => {
    if (ST.useExact) return exact.call('sheetFlat', { part: pt });
    const own = structuredClone(pt);
    return flatFromRegen(own, regenerate(own, ST.M, { checkpoints: false }));
  };

  /** Nest flat parts on sheets (0.6 LC.17, nest-ui.js): the flat pattern just laid, else this part's or — in an assembly —
   *  every sheet metal part's (one per copy; the exact kernel unfolds them), plus outlines from DXF files in the dialog. */
  async function openNest(flat = null) {
    const NU = await import('./nest-ui.js');
    const parts = [], why = [];
    const isSheet = (pt) => (pt?.features || []).some((f) => SHEET_TYPES.has(f.type));
    const noteSlits = (fl, name) => { if (fl?.slits?.length) why.push(t('nest.from.slits', { name, n: fl.slits.length })); };   // a nest holds closed outlines only
    const unfold = async (pt, name, qty) => {
      try { const fl = await flatOfSheetPart(pt), p = NU.flatToPart(fl, name, qty); if (p) parts.push(p); else why.push(t('nest.from.no_outline', { name })); noteSlits(fl, name); } catch (e) { why.push(name + ': ' + e.message); }
    };
    if (flat) { const p = NU.flatToPart(flat, ST.part?.name || fileBase(), 1); if (p) parts.push(p); noteSlits(flat, ST.part?.name || fileBase()); }
    else if (ST.mode === 'assembly' && ST.asm) {
      status(t('nest.from.unfolding'), true);
      for (const [pid, entry] of Object.entries(ST.asm.parts)) {
        const qty = ST.asm.instances.filter((i) => i.part === pid).length;
        if (qty && isSheet(entry.part)) await unfold(entry.part, entry.name || entry.part?.name || pid, qty);
      }
      status('');
    } else if (isSheet(ST.part)) await unfold(ST.part, ST.part.name || fileBase(), 1);
    if (why.length) status(why.join(' '), true);
    // the offcut stock lives in the open assembly's or part's file (0.7 SU.755); changing it is a change to the file
    const holder = () => (ST.mode === 'assembly' && ST.asm ? ST.asm : ST.part);
    await NU.openNest({ ask, el, btn, status, download, fileBase,
      getStock: () => holder()?.stock || null,
      setStock: (stock) => { const h = holder(); if (!h) return; h.stock = stock; if (h === ST.asm) ST.asmDirty = true; else ST.dirty = true; } }, parts);
  }




  /** A small in-page dialog; resolves with the chosen button's key ('cancel' on Esc). */
  function ask({ title, text, body, buttons, wide }) {
    return new Promise((done) => {
      const dlg = el('dialog', { className: 'pc-dialog' + (wide ? ' pc-dialog-wide' : ''), 'aria-labelledby': 'pc-ask-h' },
        el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-ask-h' }, title)),
        body ? el('div', { className: 'pc-dialog-text' }, body) : el('p', { className: 'pc-dialog-text' }, text),
        el('div', { className: 'pc-dialog-foot' }, ...buttons.map(([key, label, cls]) => el('button', { type: 'button', className: cls, dataset: { key } }, label))));
      let result = 'cancel';
      const back = document.activeElement;
      dlg.addEventListener('click', (e) => { const b = e.target.closest('button[data-key]'); if (b) { result = b.dataset.key; dlg.close(); } });
      dlg.addEventListener('close', () => {
        dlg.remove();
        // blur + focus: Chromium leaves a mouse-closed modal's restored focus unable to take keys
        const t = back && back.isConnected && back !== document.body ? back : ui.gl;
        if (document.activeElement === t) t.blur();
        (t.focus ? t : ui.gl).focus({ preventScroll: true });
        done(result);
      });
      root.append(dlg);
      dlg.showModal();
      (dlg.querySelector('button[data-key="cancel"]') || dlg.querySelector('button'))?.focus();
    });
  }

  function focusStage() {
    const t = ST.mode === 'sketch' ? ui.sk : ui.gl;
    if (!t.hasAttribute('tabindex')) t.tabIndex = 0;
    if (document.activeElement === t) t.blur();
    t.focus({ preventScroll: true });
  }

  const { host, wsCall, syncWsSwitcher, wsToolState, renderWsPanel, setWorkspace } = mountWorkspaceUi({
    ST, $, ui, hist, settings, tokens, status, exact, rebuild, built, bodyOverlays, syncAddonBodies, keepFocus, commit, endPick, exitSketch, field, numInput, paramsUI, selectInput, check, btn, GU, renderProps, renderAll, updateTools, buildPart, showInstances, commitAsm, instById, jointById, leaveDrawing, download, fileBase, fileHost, ask, focusStage, root, highlightAsm, rebuildAsm, facePickAt, showMarks,   // 0.13 MW.119: the report selects a part and measures again
    asmCheck,   // 0.14 MW.174: the Clearance check's link runs Clash
    persistSettings,   // 0.14 MW.121: Socket reach keeps the typed tool sizes
    asmHist,   // 0.14 MW.256: Measure's unit is kept in the assembly without an undo step
    editor, currentFrame,   // 0.14 MW.65 lane 2: a note on a sketch item
    confirmDiscard, openText,   // 0.15 MW.883: Simplified copy's New part can be opened from its own question
   
    openAsmDrawing: () => openAsmDrawing(), exportDrawing: () => exportDrawing(),   // ORS4.14
  });
  // ?ws=script&example=<name>: straight into the Script workspace on that example (script-gallery.js)
  const scriptStart = parseScriptLink(location.search);
  if (scriptStart) ready.then(() => { if (setWorkspace('script') || ST.ws.id === 'script') return openScriptLink(host, scriptStart); return null; }).catch((err) => console.warn('script link:', err));   // i18n-ignore: a developer message
  function notInDesign() {
    if (ST.ws === WS.DESIGN) return false;
    status(t('app.ws.design_only', { ws: ST.ws.label }));
    return true;
  }

  const { showTouchBar } = mountInput({
    ST, $, ui, touch, editor, status, showMarks, endPick, startSketch, exitSketch, show3DSketches, deleteSelected, paramsUI, DUI, BUI, SH, renderProps, syncPlanes, renderAll, updateTools, run, undoRedo, editAct, highlightAsm, asmStartJoint, asmDelete, drawingTool, composeShow, leaveDrawing, deleteNote, commitDrawing, savePart, host, wsCall, viewKey, drawingNudge, printDrawing,   // ORS4.12: viewKey; ORS4.13: arrow keys move any sheet thing
   
    get MAIN_NUMBER() { return MAIN_NUMBER; },
  });



  // ---- views saved by name (0.14 MW.160): View › Views, Alt+1 … Alt+4
  ST.sketchColor = mountSketchColor({ ST, ui, status, commitView, canUse: () => ST.ws === WS.DESIGN && ST.mode === 'model', viewTaken: () => !!settings.markMenu && settings.markOpen !== 'key' });   // 0.14 MW.162
  ST.namedViews = mountNamedViews({ ST, show3DSketches, renderTree, ui, hist, asmHist, settings, persistSettings, syncPlanes, updateTools, renderAll, commitView, refreshHidden, showInstances, status, ask, notInDesign, designWs: () => ST.ws === WS.DESIGN });
  ST.homeView = mountHomeView({ ST, ui, asmHist, settings, renderAll, commitView, viewCube, status, notInDesign });   // MW.664: home view, roll, level
  ST.selSetsUi = mountNamedSelections({ ST, asmHist, commitView, renderAll, renderTree, renderProps, showMarks, edgePick, facePickAt, bodyOfHit, refFeature, refreshHidden, showInstances, highlightAsm, asmSelect: (k, id) => ST.asmLinks.select(k, id), pickFromSet, status, ask, notInDesign, named });   // 0.14 MW.379: named selections
  // ---- AI assistants and scripts (0.7 AS.4, session assistants; agents.js on host.js's control channel): tools only, off until Settings › Assistants ----
  // 0.14 MW.398: versions an assistant offers, as tiles on a card over the 3D view (version-tools.js, versions-ui.js)
  ST.restore = mountRestorePc({ ST, hist, root, el, ask, status, rebuild, renderAll });   // 0.14 MW.357
  // "Cut cosmetic threads in the file": mesh and STEP exports from a threaded copy of the part (export-threads-ui.js)
  ST.threadExport = mountThreadExport({ ST, el, t, ask, status, root, allThreadSizes, prepare: (p) => prepareAddonFeatures(p, { upTo: p.rollback ?? null }) });
  // 0.14 MW.590: Export on every save: the chosen exports are written again beside the part after each real Save (export-on-save-ui.js)
  ST.exportOnSave = mountExportOnSave({ ST, el, ask, status, t, hist, host: fileHost, fileBase, threads: ST.threadExport, makers: {
    step: () => exportStep('AP242', { choice: { includeReference: false } }),
    stl: () => exportMesh('stl', { includeReference: false }),
    '3mf': () => exportMesh('3mf', { includeReference: false }),
    pdf: () => exportDrawing(),
    dxf: () => { const sk = ST.part.features.find((f) => f.type === 'sketch'); if (!sk) throw new Error(t('eos.no_sketch')); return exportDxf(sk); },
  } });
  const versionStore = createOfferStore();
  const versionSig = (() => { const ids = new WeakMap(); let n = 0; return () => { if (!ids.has(ST.part)) ids.set(ST.part, ++n); return ids.get(ST.part) + ':' + hist.undoStack.length; }; })();
  mountVersions({ host: ui.gl.parentElement, store: versionStore, part: () => ST.part, commit, prefix: 'Assistant: ', status, sig: versionSig });
  installAgents({ uiHooks: uiHooks(), designKind: () => ST.designKind?.current() /* 0.15 MW.392 */, asmUndoDepth: () => asmHist.undoStack.length, asmSquashUndo: (n, l) => asmHist.squash(ST.asm, n, l) /* MW.67 */, motionShow: (s) => { setWorkspace('design'); return ST.motion.show(s); } /* MW.67 */, motionVideo: (s, v) => { setWorkspace('design'); return ST.motion.video(s, v); } /* MW.861 */, illustrate: illustrateDesk(() => host, () => { if (ST.motion?.active) ST.motion.stop(); setWorkspace('illustrate'); if (ST.ws.id !== 'illustrate') throw new Error('Illustrate cannot be opened now: finish what is open in the window first.'); /* i18n-ignore: read by the script */ }) /* MW.861 */, partLinks: () => ST.partLinks /* 0.14 MW.359 */, commitAsm: (...a) => commitAsm(...a) /* 0.14 MW.366 */, versions: { store: versionStore, sig: versionSig, massProps: (p) => (ST.useExact ? exact.call('measureMass', { part: p }) : null) /* 0.14 MW.398 */ }, view: () => ST.view, asm: () => ST.asm, asmBuilt: () => asmBuilt(), asmBuilds: () => ST.asmBuilds, asmPlace: () => ST.asmPlace, manifold: () => ST.M /* 0.14 MW.253 */, oneStepDrawing: (o) => oneStepDrawing(o) /* 0.14 MW.252 */, drawingFiles: (f, sid) => drawingFiles(f, sid) /* 0.15 FX.1027 */, drawingCompose: (d) => drawingCompose(d) /* 0.15 FX.1027 */, drawingRefresh: async () => { if (ST.mode === 'drawing' && ST.drawingState) { ST.drawingState.key = null; await drawingRefresh(); } } /* FX.1027 */, selection: () => ST.shellKit?.host.askSelection() /* 0.14 MW.214 */, pinned: () => ST.shellKit?.host.askPinned() /* 0.15 MW.604 */, measurement: () => ST.shellKit?.host.sentMeasure() /* 0.15 MW.604 */, part: () => ST.part, regen: () => ST.regen, mode: () => ST.mode, commit: (l, fn) => { ST.agentLockMark = ST.lockRefusals; return commit(l, fn); } /* MW.678 */, change: commitView /* 0.14 MW.251: a note change, no rebuild */, buildPart: (p) => buildPart(p) /* 0.14 MW.129 */, built: async () => { await ready; await built(); const m = ST.agentLockMark; ST.agentLockMark = null; if (m !== null && m !== undefined && ST.lockRefusals > m) throw new Error(ST.lockSaid); /* MW.678: the change was taken back */ }, dirty: () => { ST.dirty = true; }, scriptsDone: async () => { for (let i = 0; i < 700; i++) { await ready; await built(); const upTo = upToNow() ?? (ST.part.rollback ?? null); if (!scriptRunner.busy && !scriptRunner.needed(ST.part, upTo)) return; await new Promise((r) => setTimeout(r, 50)); } } /* 0.15 MW.635: the sealed runner has finished (35 s at most) */,
    savePart, download, computeWorker: (modules, opts) => host.computeWorker(modules, opts),
    fileBase, undo: () => undoRedo(true), lastUndo: () => (hist.undoStack.length ? hist.undoStack[hist.undoStack.length - 1].label : null),
    foldUndo: () => { hist.undoStack.pop(); }, undoDepth: () => hist.undoStack.length /* PY.1 */, relabelUndo: (l) => { const e = hist.undoStack[hist.undoStack.length - 1]; if (e) e.label = l; } /* PY.2 */, dropRedo: () => { hist.redoStack.length = 0; } /* PY.2 */, rebuild: async () => { await ready; rebuild(); await built(); } /* PY.2 */, say: (s) => status(s), picture: () => ST.restore?.picture() /* 0.14 MW.357 */ });   // 0.9 SU.810b: a live link's pushes share one undo step; its update in the status bar
  // ---- the shell's modules (0.8 round 3, docs/apps/shell-modules.md § Mounting): calc sheets drive parameters, reasons on features, the part's weight
  ST.shellKit = mountPartShell({ part: () => ST.part, regen: () => ST.regen, control: fileHost.control, commit, undo: () => undoRedo(true),
    undoDepth: () => hist.undoStack.length, sel: () => ST.sel, selectFeature, labelOf: (f) => f.name || P.FEATURE_LABELS[f.type] || f.type,
    name: () => (ST.mode === 'assembly' && ST.asm?.name) || ST.part.name || fileBase(), untitled: () => !ST.saveTarget && !ST.part.name && !ST.asm?.name, path: () => ST.saveTarget?.path || '', markDirty: () => { ST.dirty = true; }, get dirty() { return ST.dirty; } /* the tab's unsaved mark, as the title bar reads it (shell-mount.js) */, statusBar: document.querySelector('.pc-status'),
    pick: () => ST.pick, multi: () => ST.multi, mode: () => ST.mode, bodyName: (b) => bodyName(b),   // 0.14 MW.214
    change: (label, fn) => commitView(label, fn), view: () => ST.view });   // 0.15 MW.604: a pin is one undo step, no rebuild; the pin outline is drawn in the view

  mountPartAccess({ part: () => ST.part, regen: () => ST.regen, stage: ui.tree, status: ui.status, facts: () => [...(ui.facts?.querySelectorAll('dt') || [])].map((dt) => dt.textContent.trim() + ' ' + (dt.nextElementSibling?.textContent || '').trim()).filter((x) => /\S\s+\S/.test(x)).join('. ') + '.', sel: () => ST.sel,
    selectFeature, partName: () => ST.part.name || fileBase(), labelOf: (f) => f.name || P.FEATURE_LABELS[f.type] || f.type });   // EG.52
  window.partcraft = {
    scriptFeatureAdd: (o) => addScriptStep({ ST, commit, renderAll, status, built }, o),   // 0.14 MW.434 (tests)
    get undoDepth() { return hist.undoStack.length; },   // 0.15 MW.605 (tests): a drag must not add undo steps
    get placing() { return ST.placing; },   // 0.14 MW.268 (tests)
    get openLink() { return ST.openLink; }, get saveTarget() { return ST.saveTarget; },   // 0.14 MW.292 (tests)
    get exportSet() { return exportSet; },   // Finalize and export in SuperCad Studio (SC.7)
    get exportOnSave() { return ST.exportOnSave; }, savePart: () => savePart(),   // 0.14 MW.590 (tests)
    ready, built, asmBuilt, exact, get useExact() { return ST.useExact; }, get multi() { return ST.multi; }, get drawing() { return ST.drawingState; }, startPick, endPick, enterDrawing, leaveDrawing, drawingClick, G,
    exactReady: () => (exactOff() ? built() : exact.start().then(() => built())),   // no exact kernel (0.4): the mesh kernel's build
    viewCube, axisIcon, cubeView: cubeOpts.getView, get settings() { return settings; },
    get part() { return ST.part; }, get regen() { return ST.regen; }, get mode() { return ST.mode; }, get editing() { return ST.editing; },
    get lastSolve() { return ST.lastSolve; }, get sel() { return ST.sel; }, get pick() { return ST.pick; }, selFilter, get markMenu() { return ST.markMenu; },   // 0.13 MW.10 / MW.22 (tests)
    get placer() { return ST.placer; },   // 0.14 MW.281 (tests)
    get bodiesDraft() { return BUI.draft; },   // 0.16 MW.1152 (tests)
    get undoDepth() { return hist.undoStack.length; }, commit,   // 0.14 MW.398 (tests)
    get restore() { return ST.restore; },   // 0.14 MW.357 (tests)
    get asm() { return ST.asm; }, get contactStudy() { return ST.contactStudy; }, get asmBuilds() { return ST.asmBuilds; }, get asmPlace() { return ST.asmPlace; }, get clashes() { return ST.clashes; }, get asmSel() { return ST.asmSel; }, A,
    get fasten() { return ST.fasten; },   // ORS4.16 (tests)
    get asmNear() { return ST.asmNear; }, get asmPair() { return ST.asmPair; },   // 0.16 MW.1196 (tests)
    get view3d() { return ST.view; }, get asmCut() { return ST.asmCut; },   // MW.782 (tests)
    get workspace() { return ST.ws.id; }, setWorkspace, host, WS,
    surfaces: { receive: (doc, label) => { if (ST.ws.id !== 'surfaces' && !setWorkspace('surfaces')) return { ok: false, error: { key: 'nurbs.ui.err.failed', vars: { error: 'workspace' } } }; return surfacesReceive(host, doc, label); }, snapshot: () => surfacesSnapshot(host) },   // 0.9 DC.54: SuperCad Studio's Surfaces panel sends to / brings back from here (surfaces-pc.js)
    get compare() { return ST.compare; },   // 0.14 MW.147 (tests)
    control: fileHost.control, get shellKit() { return ST.shellKit; }, get notes() { return ST.notes; }, get annot() { return ST.annot; }, get checks() { return ST.checks; }, get makeCheck() { return ST.makeCheck; }, get spots() { return ST.spots; },   // the assistants' channel and the shell's modules (tests, 0.8 round 3)
    // 0.7 WS.14 (session ws-partcraft, workspace-partcraft.js): unsaved changes, the running tool, the part panel's list of bodies
    get dirty() { return ST.dirty; }, get asmDirty() { return ST.asmDirty; },   // 0.13 MW.119 (tests)
    get asmSheet() { return !!ST.asmDraw?.active; },   // ORS4.14
    printDrawing: () => printDrawing(), drawingPdf: () => drawingPdfNow(),   // MW.1011 (and tests)
    asmSelect: (kind, id) => ST.asmLinks.select(kind, id), asmText: () => (ST.asm ? A.toJSON(ST.asm) : null),   // 0.14 MW.359 (tests)
    get tool() { return ST.mode === 'sketch' ? 'sketch' : ST.mode === 'pick' ? 'pick' : ST.mode === 'drawing' && ST.drawingState?.tool ? 'drawing' : ST.pendingSketch ? 'sketch-plane' : ST.measure?.active ? 'measure' : ST.section?.active ? 'section' : ST.draft?.active ? 'draft' : 'select'; },
    bodiesBlock: () => BUI.bodiesBlock(), hasFileColours: () => BUI.hasFileColours(),
    referenceState: () => { const l = referenceImports(ST.part); return l.length || ST.refSel ? { n: l.length, ids: l.map((q) => q.id), sel: ST.refSel || null, marks: ST.part.features.filter((f) => f.reference || f.refSolids).map((f) => [f.id, f.reference || null, f.refSolids || null]) } : null; },   // 0.14 MW.248
    get bodyFocus() { return ST.bodyFocus; },   // 0.14 MW.175 (input-partcraft.js keeps H while stepping; tests)
    view: ST.view, editor, S, P, V, C, run, rebuild, editSketch, exitSketch, selectFeature, openText, commit, commitView: (l, fn) => commitView(l, fn) /* MW.788 */, commitAsm: (l, fn) => commitAsm(l, fn), undoRedo, hist, asmHist, settings, editState, editAct, paramsUI,
    clip: () => ST.clip, DUI, get section() { return ST.section; }, get handles() { return ST.handles; }, get cutterHandles() { return ST.cutterHandles; }, get rimHandles() { return ST.rimHandles; }, get deformHandles() { return ST.deformHandles; },   // 0.13 MW.56 (tests)
    exportBytes: (kind) => { const m = keptMesh(ST.part, ST.regen, { hidden: false }); return kind === 'stl' ? X.stlBinary(m) : kind === '3mf' ? X.threeMf(m, 'part', { objects: threeMfObjects(ST.part, ST.regen, m, ST.part.name), props: propsOf(ST.part) }) : kind === 'step' ? X.stepFaceted(m, ST.part.name).text : null; },
    stepText: (schema = 'AP242') => exact.call('step', { part: ST.part, schema }).then((r) => r.text),
    // Studio Live (0.5 LV.20, live.js): someone else's edits landed in `part`; a joiner's part arrived; the session's messages
    status: (m) => status(m),
    liveApplied: () => {
      if (ST.editing && !P.featureById(ST.part, ST.editing)) { if (ST.mode === 'sketch') { editor.active = false; ui.sk.hidden = true; ST.view.setSketch(null); ui.skBar.hidden = true; } ST.mode = 'model'; ST.editing = null; }
      if (ST.sel?.kind === 'feature' && !P.featureById(ST.part, ST.sel.id)) ST.sel = null;
      ST.dirty = true; rebuild(); renderAll();
    },
    liveReplace: (p) => { if (ST.mode === 'sketch') exitSketch(); ST.part = p; hist.clear(); ST.sel = null; ST.pick = null; ST.multi = []; ST.dirty = true; rebuild(); renderAll(); },
  };
  // the menu styles (0.5 IP.3, input-partcraft.js + the shell's app-input-ui.js): their messages go to the status bar
  window.ccInputHooks = { status: (text, bad) => status(text || '', bad) };
  // add-ons (0.5 AO.7): PartCraft's own loader and API; their exporters join the Export menu
  const syncAddonExports = () => {
    const list = $('[data-export-menu] .pc-menu-list');   // i18n-ignore: a selector
    if (!list || !ST.addons) return;
    for (const b of list.querySelectorAll('[data-addon-export]')) b.remove();
    for (const ex of ST.addons.exporters()) {
      list.append(el('button', { type: 'button', role: 'menuitem', dataset: { addonExport: ex.id }, onclick: async () => {
        list.closest('details')?.removeAttribute('open');
        try { const name = fileBase() + '.' + ex.extension; download(await ex.write(ST.addons.exportInput(ST.part.name)), name, ex.mime); status(t('app.export.addon', { file: name })); }
        catch (e) { status(t('app.export.addon_failed', { what: ex.label, error: e && e.message ? e.message : String(e) })); }
      } }, ex.label));
    }
  };
  // 0.8 EG.78 (studio_PART_2): drag the part to another app in Studio (drag-out.js, part-item.js; Studio's window.cadcraftStudio.drag)
  if (window.cadcraftStudio?.drag) import('./drag-out.js').then((m) => m.mountDragOut({ current: () => (ST.regen?.mesh ? { part: ST.part, mesh: keptMesh(ST.part, ST.regen, { hidden: false }) } : null), status, t })).catch((e) => console.warn('drag to another app did not start:', e));   // i18n-ignore: a developer message
  // 0.12 ORS4.18: an add-on's feature types came or went (switched on or off): the part's features of those types are built again
  let typesChanged = false;
  const addonTypesChanged = () => {
    if (typesChanged) return;
    typesChanged = true;
    queueMicrotask(() => { typesChanged = false; if (ST.mode !== 'assembly' && usesAddonFeature(ST.part)) { rebuild(); renderAll(); } });
  };
  onAddonFeatureTypes(addonTypesChanged);
  const addonsDone = () => { ST.addonsReady = true; if (usesAddonFeature(ST.part)) { addonTypesChanged(); built().then(sayAddonMissing); } };
  startAddons({ host, view: ST.view, faceView: { mark: (faces) => ST.view.setMarks(faces.length ? { faces } : null), hover: (tris) => ST.view.setHover(tris ? { tris } : null) }, bodies: { sync: syncAddonBodies, fit: () => { syncAddonBodies(); ST.view.view('iso'); } }, selection: () => ST.sel, select: selectFeature, currentSketch: () => { if (ST.mode !== 'sketch') return null; const id = ST.editing; exitSketch(); return id; }, find: (q) => root.querySelector(q), showTab: (k) => paramsUI.showTab(k || 'props') })
    .then((a) => { ST.addons = a; try { mountAddonToolGrants(a); } catch (e) { console.warn('add-on tool settings:', e); } a.onChange(() => { syncAddonExports(); renderProps(); showKernel(); }); syncAddonExports(); renderProps(); showKernel(); updateTools(); addonsDone(); })
    .catch((e) => { console.warn('add-ons did not start:', e); addonsDone(); });   // i18n-ignore: a developer message
  // the layouts of Settings › Global › Layout (0.7 WS.14): the shell's engine builds a layout file's blocks, workspace-partcraft.js
  // fills them; only builds whose manifest lists layouts carry the engine (#cc-workspace)
  if (document.getElementById('cc-workspace')) {
    import('./workspace-partcraft.js').then((m) => m.mountPartcraftWorkspace(root))
      .catch((e) => { document.documentElement.removeAttribute('data-cc-ws-boot'); console.warn('layouts did not start:', e); });   // i18n-ignore: a developer message
  }
  // 0.10 BK.179 / SU.1814 (bim-part-link-10): a part sent from BimCraft opens here with the building around it; Save back sends it home
  ST.bimLink = mountBimLink({ t, status, P, MI, THREE, view: ST.view, part: () => ST.part, openPartText: openText, regenMesh: () => ST.regen?.mesh || null, regen: () => ST.regen, markDirty: () => { ST.dirty = true; }, chip: $('[data-bim-link]') });   // regen: 0.11 SU.1814, the history as solids
  ready.then(() => ST.bimLink.receive()).catch((e) => console.warn('part link:', e));   // i18n-ignore: a developer message
  ST.refpics = mountRefPics({ ST, ui, THREE, hist, editor, status, ask, el, run: (c) => run(c), updateTools, renderProps: () => renderProps(), currentFrame, planeNames: V.PLANE_NAMES, frameFor: V.frameFor,   // 0.14 MW.206
    planeFrame: (ref) => planeFrame(ref, ST.regen, ST.part) || (ref.kind === 'base' ? V.BASE_PLANES[ref.name] : null) });
  Object.defineProperty(window.partcraft, 'refpics', { get: () => ST.refpics });   // tests
  renderAll();
}
