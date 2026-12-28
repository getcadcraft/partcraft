/* SPDX-License-Identifier: Apache-2.0 */
/**
 * input-partcraft.js — PartCraft's command registry for the shell's input engine (0.5 track IP.3; engine
 * assets/js/app-input.js + app-input-ui.js, map docs/apps/app-input.md; manifest "input": "input-partcraft.js").
 * DOM-free data, plus hooks() which runs only on the page.
 *
 * COMMANDS: every toolbar command (ui.inc's groups File, Sketch, Features, Drawing, Assembly, Edit, View with their menus; the
 * other workspaces' groups that partcraft.js adds from ws-*.js), plus one command per workspace (the switcher is a <select>:
 * hooks() puts a hidden button per workspace beside it, so a menu style can switch workspaces too).
 *   id     stable id (people's own styles and .ccinput.json files name it — never rename one)
 *   sel    the app's own button the shell clicks (one code path for every style; partcraft.js runs `data-cmd` clicks)
 *   ws     the workspace whose toolbar shows it: hooks().prepare switches there first
 *   mode   the button only works in that mode (sketch, drawing, assembly, pick): hooks().why says what to do first
 *   defKeys  PartCraft's own keys in Design (partcraft.js keydown): the PartCraft style. The sketch editor's letter keys
 *          (L, R, C, A …) are the sketch's own and stay so in every style (hooks().keepKey).
 * Labels are text keys `input.cmd.<id>` in lang/en.json.
 *
 * STYLES: PartCraft (today's toolbar) and Feature tree (a ribbon of feature-based mechanical CAD programs: tabs per task,
 * an Illustrate tab since 0.7 WS.14,
 * the feature commands first, view keys as two-letter sequences, the middle button orbits and Shift + middle pans).
 * Named for a way of working, never for a product.
 */

import { setMouse } from './input-mouse.js';

const C = (id, group, icon, cmd, more = {}) => ({ id, group, icon, sel: cmd.startsWith('[') ? cmd : `[data-cmd="${cmd}"]`, label: 'input.cmd.' + id, defKeys: [], ...more });
const D = { ws: 'design' };
const SK = { ws: 'design', mode: 'sketch' };
const named = (key) => ({ label: key });   // the words are in lang/en.json

export const COMMANDS = [
  C('ws.design', 'workspace', 'bi-box', '[data-input-ws="design"]', { wsSwitch: 'design' }),
  C('ws.form', 'workspace', 'bi-diamond', '[data-input-ws="form"]', { wsSwitch: 'form' }),
  C('ws.simulation', 'workspace', 'bi-activity', '[data-input-ws="simulation"]', { wsSwitch: 'simulation' }),
  C('ws.generative', 'workspace', 'bi-tree', '[data-input-ws="generative"]', { wsSwitch: 'generative' }),
  C('ws.manufacture', 'workspace', 'bi-gear-wide-connected', '[data-input-ws="manufacture"]', { wsSwitch: 'manufacture' }),
  C('ws.script', 'workspace', 'bi-code-slash', '[data-input-ws="script"]', { wsSwitch: 'script' }),
  C('ws.illustrate', 'workspace', 'bi-easel', '[data-input-ws="illustrate"]', { wsSwitch: 'illustrate' }),   // 0.7 WS.14 (session ws-partcraft)
  C('ws.render', 'workspace', 'bi-image', '[data-input-ws="render"]', { wsSwitch: 'render' }),   // 0.12 ORS4.21

  C('file.new', 'file', 'bi-file-earmark-plus', 'new'),
  C('file.new-drawing', 'file', 'bi-file-earmark-richtext', 'new-drawing'),   // MW.1433
  C('file.open', 'file', 'bi-folder2-open', 'open', { defKeys: ['Ctrl+O'] }),
  C('file.open-no-points', 'file', 'bi-folder2', 'open-no-points'),   // 0.15 MW.731: open a part without its restore points
  C('file.open-link', 'file', 'bi-link-45deg', 'open-link'),   // 0.14 MW.292
  C('file.open-report', 'file', 'bi-clipboard-check', 'open-report'),   // 0.14 MW.391
  C('file.save', 'file', 'bi-download', 'save', { defKeys: ['Ctrl+S'] }),
  C('file.close', 'file', 'bi-x-square', 'close'),   // 0.12 FX.666 (m-1711): close the open part
  C('file.next-tab', 'file', 'bi-chevron-right', '[data-ptab-cmd="next"]', { defKeys: ['Ctrl+Tab'] }),   // MW.1209: the next open file (several files in tabs)
  C('file.prev-tab', 'file', 'bi-chevron-left', '[data-ptab-cmd="prev"]', { defKeys: ['Ctrl+Shift+Tab'] }),
  C('file.save-older', 'file', 'bi-clock-history', 'save-older'),   // 0.11 DC.27
  C('file.design-kind', 'file', 'bi-boxes', 'design-kind'),   // 0.15 MW.392
  C('file.restore-points', 'file', 'bi-bookmark-star', 'restore-points'),   // 0.14 MW.357: restore points
  C('file.revert-saved', 'file', 'bi-arrow-counterclockwise', 'revert-saved'),   // 0.14 MW.357
  C('file.package', 'file', 'bi-file-earmark-zip', 'save-package'),   // 0.14 MW.224: Export › Save a package
  C('file.link-save-back', 'file', 'bi-box-arrow-up-right', 'link-save-back', { optional: true }),   // 0.10 SU.1814: send the shape back to BimCraft
  C('file.std-part', 'file', 'bi-nut', 'std-part'),
  C('file.code-part', 'file', 'bi-upc-scan', 'code-part'),   // 0.14 MW.454
  C('file.body-save-part', 'file', 'bi-box-arrow-up-right', 'body-save-part'),   // 0.15 MW.743
  C('file.drop-history', 'file', 'bi-eraser', 'drop-history'),   // 0.15 MW.743
  C('file.open-many-step', 'file', 'bi-files', 'open-many-step'),   // SU.615: open many STEP files into one project
  C('file.several-files', 'file', 'bi-collection', 'several-files'),   // MW.382: one parts list and export run over several designs
  C('file.documents', 'file', 'bi-folder2-open', 'documents'),   // 0.8 SU.1058: the Documents panel (check out / in, revisions, release states)
  C('export.print', 'export', 'bi-printer', 'export-print'),
  C('export.geom', 'export', 'bi-bug', 'export-geom'),   // 0.14 MW.228: Check geometry
  C('export.heal', 'export', 'bi-bandaid', 'export-geom'),   // 0.16 MW.1086: Heal a body (opens Check geometry, where Heal is)
  C('export.make-machining', 'export', 'bi-gear-wide-connected', 'export-make-machining'),   // 0.14 MW.361
  C('export.make-molding', 'export', 'bi-box-seam', 'export-make-molding'),   // 0.14 MW.361
  C('export.scaled', 'export', 'bi-arrows-angle-expand', 'export-scaled'),   // 0.8 SU.934: scaled for printing (shrinkage)
  C('export.colorsplit', 'export', 'bi-palette', 'export-colorsplit'),   // 0.16 MW.1426: Split by color
  C('export.split', 'export', 'bi-scissors', 'export-split'),   // 0.8 SU.929 step 5: split for printing (a zip of pieces)
  C('export.on-save', 'export', 'bi-arrow-repeat', 'export-on-save'),   // 0.14 MW.590: also write the exports on every save
  C('export.cut-threads', 'export', 'bi-nut', 'export-cut-threads'),
  C('export.stl', 'export', 'bi-box-arrow-up-right', 'export-stl'),
  C('export.3mf', 'export', 'bi-box-arrow-up-right', 'export-3mf'),
  C('export.fbx', 'export', 'bi-box-arrow-up-right', 'export-fbx'),   // 0.13 ORS5.2
  C('export.obj', 'export', 'bi-box-arrow-up-right', 'export-obj'),   // 0.14 MW.169
  C('export.glb', 'export', 'bi-box-arrow-up-right', 'export-glb'),
  C('export.gltf', 'export', 'bi-box-arrow-up-right', 'export-gltf'),   // 0.16 MW.1714: glTF as text
  C('export.ply', 'export', 'bi-box-arrow-up-right', 'export-ply'),
  C('export.wrl', 'export', 'bi-box-arrow-up-right', 'export-wrl'),   // 0.16 MW.1087
  C('export.amf', 'export', 'bi-box-arrow-up-right', 'export-amf'),
  C('export.scad', 'export', 'bi-box-arrow-up-right', 'export-scad'),   // 0.16 MW.1195
  C('export.bdf', 'export', 'bi-box-arrow-up-right', 'export-bdf'),
  C('export.asmprint', 'export', 'bi-printer', 'export-asm-print'),   // 0.13 MW.62: the parts of an assembly on the bed
  C('export.printcopies', 'export', 'bi-grid-3x3-gap', 'export-print-copies'),   // 0.16 MW.1113: one part, as many copies as fit on a plate
  C('export.printoverview', 'export', 'bi-clock-history', 'export-print-overview'),   // 0.15 MW.758: print time and material of every part
  C('export.flatdxf', 'export', 'bi-file-earmark-zip', 'export-flat-dxf'),   // 0.14 MW.343: one DXF per flat part, in a zip
  C('export.pack3d', 'export', 'bi-box-seam', 'export-asm-pack'),   // 0.14 MW.442: parts arranged in a box
  C('export.brep', 'export', 'bi-box-arrow-up-right', 'export-brep'),   // 0.13 MW.3
  C('export.step', 'export', 'bi-box-arrow-up-right', 'export-step'),
  C('export.iges', 'export', 'bi-box-arrow-up-right', 'export-iges'),   // 0.14 CVT.1
  C('export.fcstd', 'export', 'bi-box-arrow-up-right', 'export-fcstd'),   // 0.14 CVT.1: new CAD files from this part
  C('export.sldprt', 'export', 'bi-box-arrow-up-right', 'export-sldprt'),
  C('export.f3d', 'export', 'bi-box-arrow-up-right', 'export-f3d'),
  C('export.3dm', 'export', 'bi-box-arrow-up-right', 'export-3dm'),
  C('export.usd-exact', 'export', 'bi-box-arrow-up-right', 'export-usd-exact'),
  C('export.original', 'export', 'bi-file-earmark-arrow-down', 'export-original'),
  C('export.step214', 'export', 'bi-box-arrow-up-right', 'export-step214'),
  C('export.step203', 'export', 'bi-box-arrow-up-right', 'export-step203'),
  C('export.step-faceted', 'export', 'bi-box-arrow-up-right', 'export-step-faceted'),
  C('export.step214-faceted', 'export', 'bi-box-arrow-up-right', 'export-step214-faceted'),
  C('export.step203-faceted', 'export', 'bi-box-arrow-up-right', 'export-step203-faceted'),
  C('export.ifc', 'export', 'bi-building', 'export-ifc'),
  C('export.ifc-engine', 'export', 'bi-building', 'export-ifc-engine', { optional: true }),   // 0.14 CVT.1: IFC from the conversion engine's model of an opened file
  C('export.usd', 'export', 'bi-box-arrow-up-right', 'export-usd'),   // 0.7 XF.8 (session usd)
  C('export.sw-step', 'export', 'bi-box-arrow-up-right', 'export-sw-step'),
  C('export.sw-macro', 'export', 'bi-file-earmark-code', 'export-sw-macro'),
  C('export.sw-back', 'export', 'bi-file-earmark-arrow-down', '[data-sw-back]'),
  C('export.dxf', 'export', 'bi-file-earmark', 'export-dxf'),
  C('export.dxf2000', 'export', 'bi-file-earmark', 'export-dxf2000'),   // DC.125: DXF R2000 of the sketch, the picked face
  C('export.outline', 'export', 'bi-bezier2', 'export-outline'),   // MW.231: SVG / DXF outline for a laser
  C('export.view-lines', 'export', 'bi-badge-3d', 'export-view-lines'),   // MW.1765: the 3D view as flat lines
  C('export.template', 'export', 'bi-printer', 'export-template'),   // MW.61: template at full size (tiled PDF)
  C('file.import-dxf', 'file', 'bi-vector-pen', 'import-dxf'),   // DC.125: open a DXF as a sketch
  C('export.nest', 'export', 'bi-grid-3x3', 'export-nest'),
  C('export.sheets', 'export', 'bi-grid-3x3-gap', 'export-sheets'),   // 0.8 SU.1035 4b
  C('export.laser', 'export', 'bi-lightning-charge', 'export-laser'),   // 0.7 SU.772   // 0.6 LC.17 (closing: registry gap)
  C('export.ccx', 'export', 'bi-file-earmark-code', 'export-ccx'),   // 0.8 SU.891: a CalculiX deck of the simulation study
  C('export.frd', 'export', 'bi-file-earmark-arrow-down', 'import-frd'),   // 0.8 SU.891: CalculiX's results back
  C('export.drawing', 'export', 'bi-file-earmark-pdf', 'export-drawing'),
  C('export.pptx', 'export', 'bi-easel', 'export-pptx', named('input.cmd.export.pptx', 'Presentation (.pptx)…')),   // MW.1661
  C('export.bom', 'export', 'bi-list-ol', 'export-bom', { mode: 'assembly' }),
  C('export.robot', 'export', 'bi-robot', 'export-robot', { mode: 'assembly' }),   // ORS4.6

  C('sketch.new', 'sketch', 'bi-pencil-square', 'sketch', { ...D, defKeys: ['S'] }),
  C('sketch.3d', 'sketch', 'bi-bounding-box-circles', 'sketch3d', D),   // 0.16 MW.1469
  C('sketch.photo', 'sketch', 'bi-image', 'sketch-photo'),   // 0.8 EG.38: Sketch › From a photo…
  C('sketch.magnet', 'sketch', 'bi-magnet', 'sketch-magnet'),   // 0.8 SG.7+: a magnet study of the sketches
  C('sketch.estatic', 'sketch', 'bi-lightning-charge', 'sketch-estatic'),   // 0.14 MW.429: an electrostatic study of the sketches
  C('sketch.face-edit', 'sketch', 'bi-pencil-square', 'face-sketch', D),   // 0.16 MW.1017
  C('sketch.place', 'sketch', 'bi-arrows-move', 'sketch-place', D),   // 0.16 MW.1584: Move sketch (M while a sketch is selected)
  C('sketch.exit', 'sketch', 'bi-box-arrow-right', 'exit-sketch', SK),
  C('sketch.line', 'sketch', 'bi-slash-lg', 'tool-line', SK),
  C('sketch.rect', 'sketch', 'bi-square', 'tool-rect', SK),
  C('sketch.circle', 'sketch', 'bi-circle', 'tool-circle', SK),
  C('sketch.arc', 'sketch', 'bi-bezier2', 'tool-arc', SK),
  C('sketch.arc-3p', 'sketch', 'bi-bezier2', 'tool-arc-3p', SK),
  C('sketch.arc-sce', 'sketch', 'bi-bezier2', 'tool-arc-sce', SK),
  C('sketch.arc-sca', 'sketch', 'bi-bezier2', 'tool-arc-sca', SK),
  C('sketch.arc-scl', 'sketch', 'bi-bezier2', 'tool-arc-scl', SK),
  C('sketch.arc-sea', 'sketch', 'bi-bezier2', 'tool-arc-sea', SK),
  C('sketch.arc-sed', 'sketch', 'bi-bezier2', 'tool-arc-sed', SK),
  C('sketch.arc-ser', 'sketch', 'bi-bezier2', 'tool-arc-ser', SK),
  C('sketch.arc-cse', 'sketch', 'bi-bezier2', 'tool-arc-cse', SK),
  C('sketch.arc-csa', 'sketch', 'bi-bezier2', 'tool-arc-csa', SK),
  C('sketch.arc-csl', 'sketch', 'bi-bezier2', 'tool-arc-csl', SK),
  C('sketch.arc-con', 'sketch', 'bi-bezier2', 'tool-arc-con', SK),
  C('sketch.point', 'sketch', 'bi-dot', 'tool-point', SK),
  C('sketch.centerline', 'sketch', 'bi-dash-lg', 'tool-centerline', SK),
  C('sketch.fillet', 'sketch', 'bi-bezier', 'tool-fillet', SK),
  C('sketch.spline', 'sketch', 'bi-activity', 'tool-spline', SK),
  C('sketch.trim', 'sketch', 'bi-scissors', 'tool-trim', SK),
  C('sketch.dimension', 'sketch', 'bi-rulers', 'tool-dimension', SK),
  C('sketch.construction', 'sketch', 'bi-distribute-horizontal', 'construction', SK),
  C('sketch.cspline', 'sketch', 'bi-activity', 'tool-cspline', SK),
  C('sketch.freehand', 'sketch', 'bi-pencil', 'tool-freehand', SK),   // 0.14 MW.273
  C('sketch.blend', 'sketch', 'bi-bezier', 'tool-blend', SK),   // 0.14 MW.421
  C('sketch.extend', 'sketch', 'bi-arrow-up-right', 'tool-extend', SK),
  C('sketch.offset', 'sketch', 'bi-distribute-vertical', 'tool-offset', SK),
  C('sketch.mirror', 'sketch', 'bi-symmetry-vertical', 'tool-mirror', SK),
  C('sketch.polygon', 'sketch', 'bi-hexagon', 'tool-polygon', SK),
  C('sketch.slot', 'sketch', 'bi-capsule', 'tool-slot', SK),
  C('sketch.lpattern', 'sketch', 'bi-grid-3x2-gap', 'tool-lpattern', SK),
  C('sketch.cpattern', 'sketch', 'bi-arrow-clockwise', 'tool-cpattern', SK),
  C('sketch.project', 'sketch', 'bi-box-arrow-in-down', 'tool-project', SK),
  C('sketch.surface-line', 'sketch', 'bi-bezier2', 'tool-surface-line', SK),   // 0.15 MW.642
  C('sketch.intersect', 'sketch', 'bi-intersect', 'tool-intersect', SK),   // 0.14 MW.360
  C('sketch.outline', 'sketch', 'bi-bounding-box', 'tool-outline', SK),   // 0.14 MW.360
  C('sketch.swept-outline', 'sketch', 'bi-arrow-repeat', 'tool-swept', SK),   // 0.15 ORS4.24: the outline the part sweeps about a line
  C('sketch.ellipse', 'sketch', 'bi-egg', 'tool-ellipse', SK),   // ORS4.20
  C('sketch.ellipse-arc', 'sketch', 'bi-egg', 'tool-ellipse-arc', { ...SK, label: 'input.cmd.sketch.ellipse_arc' }),   // ids take no underscore; the label key keeps its name
  C('sketch.ellipse-box', 'sketch', 'bi-egg', 'tool-ellipse-box', SK),   // 0.16 MW.1251
  C('sketch.tangent-arc', 'sketch', 'bi-bezier2', 'tool-tangent-arc', { ...SK, label: 'input.cmd.sketch.tangent_arc' }),
  C('sketch.conic', 'sketch', 'bi-bezier', 'tool-conic', SK),
  C('sketch.text', 'sketch', 'bi-fonts', 'tool-text', SK),   // 0.13 MW.7: text as closed outlines
  C('sketch.ppattern', 'sketch', 'bi-signpost-split', 'tool-ppattern', SK),
  // 0.13 ORS4.22: more ways to draw the plain shapes (sketch-draw-shapes.js)
  C('sketch.rect-center', 'sketch', 'bi-bounding-box', 'tool-rect-center', SK),
  C('sketch.rect-3p', 'sketch', 'bi-bounding-box-circles', 'tool-rect-3p', SK),
  C('sketch.rect-rounded', 'sketch', 'bi-app', 'tool-rect-rounded', SK),
  C('sketch.circle-2p', 'sketch', 'bi-circle', 'tool-circle-2p', SK),
  C('sketch.circle-3p', 'sketch', 'bi-circle', 'tool-circle-3p', SK),
  C('sketch.circle-tangent', 'sketch', 'bi-circle-half', 'tool-circle-tangent', SK),
  C('sketch.polygon-side', 'sketch', 'bi-hexagon', 'tool-polygon-side', SK),
  C('sketch.polygon-around', 'sketch', 'bi-hexagon-half', 'tool-polygon-around', SK),
  C('sketch.slot-overall', 'sketch', 'bi-capsule', 'tool-slot-overall', SK),
  C('sketch.slot-center', 'sketch', 'bi-capsule', 'tool-slot-center', SK),
  C('sketch.slot-arc', 'sketch', 'bi-capsule-pill', 'tool-slot-arc', SK),
  C('sketch.line-mid', 'sketch', 'bi-distribute-horizontal', 'tool-line-mid', SK),
  C('sketch.chamfer', 'sketch', 'bi-triangle', 'tool-chamfer', SK),
  C('sketch.chamfer-2d', 'sketch', 'bi-triangle', 'tool-chamfer-2d', SK),
  C('sketch.chamfer-angle', 'sketch', 'bi-triangle', 'tool-chamfer-angle', SK),
  C('sketch.xline', 'sketch', 'bi-arrows', 'tool-xline', SK),
  C('sketch.xline-h', 'sketch', 'bi-arrows', 'tool-xline-h', SK),
  C('sketch.xline-v', 'sketch', 'bi-arrows-vertical', 'tool-xline-v', SK),
  C('sketch.xline-angle', 'sketch', 'bi-arrows-angle-expand', 'tool-xline-angle', SK),
  C('sketch.xline-bisect', 'sketch', 'bi-arrows-angle-expand', 'tool-xline-bisect', SK),
  C('sketch.xline-parallel', 'sketch', 'bi-pause', 'tool-xline-parallel', SK),
  C('sketch.xline-perp', 'sketch', 'bi-plus-lg', 'tool-xline-perp', SK),
  C('sketch.xline-tangent', 'sketch', 'bi-circle-half', 'tool-xline-tangent', SK),
  // 0.13 ORS4.23: change what is there
  C('sketch.move', 'sketch', 'bi-arrows-move', 'tool-sk-move', SK),
  C('sketch.copy-move', 'sketch', 'bi-copy', 'tool-sk-copy', SK),
  C('sketch.rotate', 'sketch', 'bi-arrow-clockwise', 'tool-sk-rotate', SK),
  C('sketch.scale', 'sketch', 'bi-arrows-angle-expand', 'tool-sk-scale', SK),
  C('sketch.split', 'sketch', 'bi-scissors', 'tool-sk-split', SK),
  C('sketch.divide', 'sketch', 'bi-three-dots', 'tool-sk-divide', SK),
  C('sketch.select-chain', 'sketch', 'bi-link-45deg', 'sk-select-chain', SK),
  C('sketch.check-profile', 'sketch', 'bi-check2-circle', 'sk-check-profile', SK),
  C('sketch.replane', 'sketch', 'bi-layers', 'sketch-replane', SK),   // 0.13 ORS4.23: put the sketch on another plane or face
  C('sketch.replace', 'sketch', 'bi-arrow-left-right', 'sketch-replace', SK),   // 0.13 ORS4.23: its features use another sketch
  C('sketch.spline-point', 'sketch', 'bi-plus-circle', 'tool-spline-point', SK),   // 0.13 ORS4.23
  C('sketch.spline-end', 'sketch', 'bi-arrow-up-right', 'tool-spline-end', SK),
  C('sketch.spline-simplify', 'sketch', 'bi-bezier2', 'sk-simplify', SK),   // MW.1262
  C('sketch.tie-ends', 'sketch', 'bi-link', 'sk-tie-ends', SK),
  C('sketch.remove-doubles', 'sketch', 'bi-intersect', 'sk-remove-doubles', SK),   // MW.1317
  C('sketch.close-line', 'sketch', 'bi-slash-lg', 'sk-close-line', SK),
  C('sketch.merge-regions', 'sketch', 'bi-union', 'sk-merge-regions', SK),   // MW.1497
  C('sketch.fit-arcs', 'sketch', 'bi-bezier2', 'sk-fit-arcs', SK),
  C('sketch.add-relations', 'sketch', 'bi-magic', 'sk-add-relations', SK),
  C('sketch.fully-define', 'sketch', 'bi-lock', 'sk-fully-define', SK),   // 0.14 MW.233
  C('sketch.fit-relation', 'sketch', 'bi-lightning', 'sk-fit-relation', SK),
  C('sketch.hide-relations', 'sketch', 'bi-eye-slash', 'sk-hide-relations', SK),
  C('sketch.show-sizes', 'sketch', 'bi-rulers', 'sk-show-sizes', SK),   // 0.16 MW.1251
  C('sketch.square', 'sketch', 'bi-aspect-ratio', '[data-sketch-square]', SK),   // MW.1429
  C('sketch.preview', 'sketch', 'bi-eye', 'view-sketch-preview', { ...SK, defKeys: ['Shift+W'], ...named('input.cmd.sketch.preview', 'Sketch preview') }),   // 0.16 MW.1594
  C('sketch.presentation', 'sketch', 'bi-easel', 'view-sketch-present', { ...SK, defKeys: ['Shift+P'], ...named('input.cmd.sketch.presentation', 'Sketch presentation') }),
  C('sketch.comb', 'sketch', 'bi-activity', 'sk-comb', SK),   // 0.14 MW.535: the curvature comb
  // 0.13 ORS4.24: curves from numbers
  C('sketch.airfoil', 'sketch', 'bi-airplane', 'tool-airfoil', SK),
  C('sketch.airfoil-file', 'sketch', 'bi-file-earmark-text', 'tool-airfoil-file', SK),
  C('sketch.formula', 'sketch', 'bi-calculator', 'tool-formula', SK),
  C('sketch.svg', 'sketch', 'bi-filetype-svg', 'tool-svg', { ...SK, label: 'input.cmd.sketch.svg_step' }),   // ORS4.24: SVG insert

  C('feature.extrude', 'features', 'bi-box-arrow-up', 'extrude', D),
  C('feature.cut', 'features', 'bi-box-arrow-in-down', 'cut-extrude', D),
  C('feature.revolve', 'features', 'bi-arrow-repeat', 'revolve', D),
  C('feature.hole', 'features', 'bi-record-circle', 'hole', D),
  C('feature.lpattern', 'features', 'bi-grid-3x2-gap', 'lpattern', D),
  C('feature.cpattern', 'features', 'bi-arrow-clockwise', 'cpattern', D),
  C('feature.pointpattern', 'features', 'bi-grid-3x3-gap', 'pointpattern', D),   // 0.14 MW.540
  C('feature.mirror', 'features', 'bi-symmetry-vertical', 'mirror', D),
  C('feature.fillet', 'features', 'bi-app', 'fillet', D),
  C('feature.chamfer', 'features', 'bi-hexagon', 'chamfer', D),
  C('feature.edgeprofile', 'features', 'bi-bezier2', 'edgeprofile', D),   // 0.15 MW.335
  C('feature.shell', 'features', 'bi-box2', 'shell', D),
  C('feature.defeature', 'features', 'bi-eraser', 'defeature', D),   // 0.13 MW.14
  C('feature.reblend', 'features', 'bi-app', 'reblend', D),   // 0.16 MW.1353
  C('feature.cornerrelief', 'features', 'bi-record-circle', 'cornerrelief', D),   // 0.13 MW.19
  C('feature.kerfbend', 'features', 'bi-distribute-horizontal', 'kerfbend', D),   // 0.14 MW.184
  C('feature.cellgrid', 'features', 'bi-grid-3x3', 'cellgrid', D),   // 0.13 MW.27
  C('feature.lipgroove', 'features', 'bi-front', 'lipgroove', D),   // 0.14 MW.148
  C('feature.tabslot', 'features', 'bi-layout-split', 'tabslot', D),   // 0.15 MW.753
  C('feature.boxlid-sizes', 'features', 'bi-box-seam', 'boxlid-sizes', D),   // 0.13 MW.21
  C('feature.boxlid-opening', 'features', 'bi-box-arrow-in-down', 'boxlid-opening', D),
  C('feature.cutter', 'features', 'bi-scissors', 'cutter', D),   // 0.13 MW.56
  C('feature.hardware-standoff', 'features', 'bi-tools', 'hardware-standoff', D),   // 0.13 MW.30
  C('feature.hardware-clip', 'features', 'bi-paperclip', 'hardware-clip', D),
  C('feature.hardware-hinge', 'features', 'bi-door-open', 'hardware-hinge', D),
  C('feature.hardware-knob', 'features', 'bi-dice-1', 'hardware-knob', D),   // 0.13 MW.91
  C('feature.hardware-bracket', 'features', 'bi-bounding-box-circles', 'hardware-bracket', D),   // 0.13 MW.92
  C('feature.hardware-hook', 'features', 'bi-arrow-return-right', 'hardware-hook', D),   // 0.13 MW.93
  C('feature.hardware-bearing', 'features', 'bi-record-circle-fill', 'hardware-bearing', D),   // 0.14 MW.138
  C('feature.hardware-plainbearing', 'features', 'bi-record-circle', 'hardware-plainbearing', D),   // 0.16 MW.1271
  C('feature.hardware-spline', 'features', 'bi-asterisk', 'hardware-spline', D),
  C('feature.hardware-cableclip', 'features', 'bi-usb-plug', 'hardware-cableclip', D),   // 0.14 MW.187
  C('feature.keep-placing', 'features', 'bi-pin-angle', 'keep-place-hardware', D),   // 0.15 MW.468
  C('feature.hardware-magnetpocket', 'features', 'bi-magnet', 'hardware-magnetpocket', D),
  C('feature.hardware-nfcpocket', 'features', 'bi-broadcast', 'hardware-nfcpocket', D),   // 0.15 MW.671
  C('feature.hardware-spring', 'features', 'bi-bezier', 'hardware-spring', D),   // 0.15 MW.677
  C('feature.hardware-pulley', 'features', 'bi-disc', 'hardware-pulley', D),   // 0.15 MW.774
  C('feature.hardware-honeypanel', 'features', 'bi-hexagon', 'hardware-honeypanel', D),
  C('feature.hardware-openbox', 'features', 'bi-box', 'hardware-openbox', D),
  C('feature.hardware-drawerbox', 'features', 'bi-inbox', 'hardware-drawerbox', D),   // 0.16 MW.1596
  C('feature.hardware-tray', 'features', 'bi-grid-1x2', 'hardware-tray', D),   // 0.16 MW.1728
  C('feature.hardware-adapter', 'features', 'bi-funnel', 'hardware-adapter', D),   // 0.16 MW.1627
  C('feature.hardware-clamp', 'features', 'bi-circle', 'hardware-clamp', D),   // 0.14 MW.459
  C('feature.hardware-handle', 'features', 'bi-bag', 'hardware-handle', D),
  C('feature.hardware-seatpad', 'features', 'bi-bullseye', 'hardware-seatpad', D),   // 0.14 MW.525
  C('feature.hardware-cablechannel', 'features', 'bi-distribute-horizontal', 'hardware-cablechannel', D),   // 0.15 MW.650
  C('feature.hardware-cablechain', 'features', 'bi-link-45deg', 'hardware-cablechain', D),
  C('feature.hardware-fanmount', 'features', 'bi-fan', 'hardware-fanmount', D),   // 0.15 MW.646
  C('feature.hardware-fanblank', 'features', 'bi-square-fill', 'hardware-fanblank', D),
  C('feature.hardware-monitorplate', 'features', 'bi-display', 'hardware-monitorplate', D),
  C('feature.hardware-keyhole', 'features', 'bi-key', 'hardware-keyhole', D),   // 0.15 MW.645
  C('feature.hardware-cleat', 'features', 'bi-layers-half', 'hardware-cleat', D),
  C('feature.hardware-adhesive', 'features', 'bi-bandaid', 'hardware-adhesive', D),
  C('feature.hardware-zipslot', 'features', 'bi-link-45deg', 'hardware-zipslot', D),
  C('feature.hardware-zipanchor', 'features', 'bi-pin-angle', 'hardware-zipanchor', D),
  C('feature.hardware-boardpegs', 'features', 'bi-grid-3x3-gap', 'hardware-boardpegs', D),   // 0.15 MW.794
  C('feature.hardware-boardjoiner', 'features', 'bi-layout-split', 'hardware-boardjoiner', D),   // 0.15 MW.805
  C('feature.hardware-boardpanel', 'features', 'bi-grid-3x3', 'hardware-boardpanel', D),
  C('feature.hardware-slotback', 'features', 'bi-grid-3x2-gap', 'hardware-slotback', D),   // 0.16
  C('feature.hardware-wallpeg', 'features', 'bi-pin', 'hardware-wallpeg', D),   // 0.16
  C('feature.hardware-slotpeg', 'features', 'bi-plug', 'hardware-slotpeg', D),   // 0.16 MW.1591
  C('feature.gear-spur', 'features', 'bi-gear', 'gear-spur', D),   // 0.13 MW.18
  C('feature.gear-helical', 'features', 'bi-gear-wide', 'gear-helical', D),
  C('feature.gear-herringbone', 'features', 'bi-gear-wide-connected', 'gear-herringbone', D),
  C('feature.gear-ring', 'features', 'bi-record-circle', 'gear-ring', D),
  C('feature.gear-rack', 'features', 'bi-distribute-horizontal', 'gear-rack', D),
  C('feature.gear-ratchet', 'features', 'bi-gear-wide', 'gear-ratchet', D),   // MW.903
  C('feature.knurl', 'features', 'bi-border-all', 'knurl', D),
  C('feature.emboss', 'features', 'bi-fonts', 'emboss', D),   // 0.13 ORS4.26
  C('feature.qrcode', 'features', 'bi-qr-code', 'qrcode', D),   // 0.15 MW.648
  C('feature.braille', 'features', 'bi-grid-3x2-gap', 'braille', D),   // 0.16 MW.1234
  C('feature.dome', 'features', 'bi-brightness-alt-high', 'dome', D),   // 0.13 MW.43
  C('feature.outlines', 'features', 'bi-bounding-box-circles', 'outlines', D),   // 0.14 MW.387
  C('feature.scaleface', 'features', 'bi-arrows-angle-contract', 'scaleface', D),   // 0.14 MW.400
  C('feature.moveface', 'features', 'bi-arrows-move', 'moveface', D),   // 0.15 MW.790
  C('feature.splitface', 'features', 'bi-layout-split', 'splitface', D),   // 0.15 MW.820
  C('feature.offsetface', 'features', 'bi-box-arrow-up', 'offsetface', D),   // 0.15 ORS4.27
  C('feature.mergefaces', 'features', 'bi-union', 'mergefaces', D),
  C('feature.removeedge', 'features', 'bi-eraser', 'removeedge', D),   // 0.16 MW.1393
  C('feature.midsurface', 'features', 'bi-layers-half', 'midsurface', D),   // 0.16 MW.1328
  C('feature.resizehole', 'features', 'bi-circle', 'resizehole', D),   // 0.15 MW.811
  C('feature.deform', 'features', 'bi-hourglass-split', 'deform', D),   // 0.14 MW.288
  C('feature.pick-done', 'features', 'bi-check2-square', 'pick-done', { ws: 'design', mode: 'pick' }),
  C('feature.revolve-cut', 'features', 'bi-arrow-clockwise', 'revolve-cut', D),
  C('feature.plane', 'features', 'bi-square-half', 'plane', D),
  C('feature.axis', 'features', 'bi-arrows-vertical', 'axis', D),
  C('feature.point', 'features', 'bi-crosshair', 'point', D),
  C('feature.points-table', 'features', 'bi-table', 'points-table', D),   // 0.15 MW.738
  C('feature.named-spot', 'features', 'bi-flag', 'named-spot', D),   // 0.14 MW.270
  C('feature.connector', 'features', 'bi-plugin', 'connector', D),   // 0.14 MW.370
  C('feature.shape-box', 'features', 'bi-box', 'shape-box', D),   // 0.13 MW.17
  C('feature.shape-cylinder', 'features', 'bi-database', 'shape-cylinder', D),   // 0.13 MW.17
  C('feature.shape-cone', 'features', 'bi-triangle', 'shape-cone', D),   // 0.13 MW.17
  C('feature.shape-sphere', 'features', 'bi-globe', 'shape-sphere', D),   // 0.13 MW.17
  C('feature.shape-torus', 'features', 'bi-record-circle', 'shape-torus', D),   // 0.13 MW.17
  C('feature.shape-tube', 'features', 'bi-circle', 'shape-tube', D),   // 0.14 MW.166
  C('feature.shape-pyramid', 'features', 'bi-triangle', 'shape-pyramid', D),
  C('feature.shape-wedge', 'features', 'bi-triangle-half', 'shape-wedge', D),
  C('feature.shape-ellipsoid', 'features', 'bi-egg', 'shape-ellipsoid', D),
  C('feature.shape-dome', 'features', 'bi-globe', 'shape-dome', D),   // 0.16 MW.1138: a Dome shape on its own (the Dome feature, 'feature.dome', raises one on a face)
  C('feature.helix', 'features', 'bi-tornado', 'helix', D),   // 0.13 MW.2
  C('feature.coil', 'features', 'bi-paperclip', 'coil', D),   // 0.13 MW.2
  C('feature.sweep', 'features', 'bi-bezier2', 'sweep', D),
  C('feature.toolgroove', 'features', 'bi-tools', 'toolgroove', D),   // MW.1530
  C('feature.pipe', 'features', 'bi-sign-turn-right', 'pipe', D),   // 0.14 MW.243
  C('feature.loft', 'features', 'bi-layers', 'loft', D),
  C('feature.draft', 'features', 'bi-triangle-half', 'draft', D),
  C('feature.combine', 'features', 'bi-union', 'combine', D),
  C('feature.slidepocket', 'features', 'bi-box-arrow-in-right', 'slidepocket', D),
  C('feature.movebody', 'features', 'bi-arrows-move', 'movebody', D),
  C('feature.scalebody', 'features', 'bi-aspect-ratio', 'scalebody', D),
  C('feature.pathpattern', 'features', 'bi-bezier', 'pathpattern', D),
  C('feature.split', 'features', 'bi-layout-split', 'split', D),   // 0.13 MW.16
  C('feature.separate', 'features', 'bi-columns-gap', 'separate', D),   // 0.16 MW.1207
  C('feature.offsetbody', 'features', 'bi-arrows-angle-expand', 'offsetbody', D),   // 0.15
  C('feature.removebody', 'features', 'bi-eraser', 'removebody', D),   // 0.13 ORS4.28
  C('feature.envelope', 'features', 'bi-bounding-box', 'envelope', D),   // 0.13 ORS4.28
  C('feature.cells', 'features', 'bi-grid-1x2', 'cells', D),
  C('feature.boundaryfill', 'features', 'bi-bounding-box-circles', 'boundaryfill', D),   // 0.15
  C('feature.panels', 'features', 'bi-layers', 'panels', D),   // 0.14 MW.427
  C('feature.weld', 'features', 'bi-lightning', 'weld', D),   // 0.15: weld bodies together (Exact Solids)
  C('feature.web', 'features', 'bi-diagram-2', 'web', D),
  C('feature.patch', 'features', 'bi-bandaid', 'patch', D),
  C('feature.surfloft', 'features', 'bi-layers-half', 'surfloft', D),
  C('feature.gordon', 'features', 'bi-grid-3x3', 'gordon', D),
  C('feature.stitch', 'features', 'bi-link-45deg', 'stitch', D),
  C('feature.thicken', 'features', 'bi-layers-fill', 'thicken', D),
  C('feature.offsetsurf', 'features', 'bi-distribute-vertical', 'offsetsurf', D),
  C('feature.extendsurf', 'features', 'bi-arrows-angle-expand', 'extendsurf', D),
  C('feature.trimsurf', 'features', 'bi-scissors', 'trimsurf', D),
  C('feature.rib', 'features', 'bi-triangle', 'rib', D),
  C('feature.thread', 'features', 'bi-nut', 'thread', D),
  C('feature.member', 'features', 'bi-bounding-box', 'member', { ...D, label: 'weld.menu' }),   // 0.7 D7.50 (session part-08): Structural member
  C('feature.generated', 'features', 'bi-cpu', 'generated', { ...D, label: 'gb.menu' }),   // 0.8 CE.3 (session engineer): Generated body
  C('feature.sheetbase', 'features', 'bi-file-earmark', 'sheetbase', D),
  C('feature.sheetflange', 'features', 'bi-arrow-90deg-up', 'sheetflange', D),
  C('feature.sheetcontour', 'features', 'bi-bezier2', 'sheetcontour', D),   // ORS4.3
  C('feature.sheetloft', 'features', 'bi-funnel', 'sheetloft', D),   // 0.16 MW.1431
  C('feature.sheetroll', 'features', 'bi-arrow-clockwise', 'sheetroll', D),   // 0.16 MW.1430
  C('feature.sheetmiter', 'features', 'bi-bounding-box-circles', 'sheetmiter', D),   // ORS4.3
  C('feature.sheethem', 'features', 'bi-arrow-return-left', 'sheethem', D),   // ORS4.3
  C('feature.sheetjog', 'features', 'bi-bar-chart-steps', 'sheetjog', D),   // ORS4.3
  C('feature.sheetbend', 'features', 'bi-slash-lg', 'sheetbend', D),   // ORS4.3
  C('feature.sheetcorner', 'features', 'bi-border-outer', 'sheetcorner', D),   // ORS4.3
  C('feature.sheetconvert', 'features', 'bi-arrow-left-right', 'sheetconvert', D),   // ORS4.3
  C('feature.sheetflatcut', 'features', 'bi-slash-circle', 'sheetflatcut', D),   // 0.16 MW.1523
  C('feature.sheetprojcut', 'features', 'bi-box-arrow-in-down', 'sheetprojcut', D),   // 0.16 MW.1801
  C('feature.sheetseam', 'features', 'bi-bounding-box', 'sheetseam', D),   // 0.14 MW.277
  C('feature.sheetjoin', 'features', 'bi-sign-turn-right', 'sheetjoin', D),   // 0.15 MW.484
  C('feature.sheetrip', 'features', 'bi-scissors', 'sheetrip', D),   // 0.14 MW.277
  C('feature.sheetform', 'features', 'bi-record-circle', 'sheetform', D),   // 0.15
  C('feature.sheetgusset', 'features', 'bi-triangle', 'sheetgusset', D),   // 0.16
  C('feature.perforate', 'features', 'bi-grid-3x3-gap', 'perforate', D),   // 0.14 MW.144
  C('feature.sheetcheck', 'features', 'bi-clipboard-check', 'sheet-check', D),   // 0.14 MW.294

  C('drawing.open', 'drawing', 'bi-easel', 'drawing', D),
  C('drawing.onestep', 'drawing', 'bi-magic', 'drawing-onestep', D),   // 0.14 MW.252
  C('drawing.file-new', 'drawing', 'bi-file-earmark-richtext', 'drawing-file-new', D),   // MW.1433
  C('drawing.file-out', 'drawing', 'bi-box-arrow-up-right', 'drawing-file-out', D),
  C('drawing.file-in', 'drawing', 'bi-box-arrow-in-down-left', 'drawing-file-in', D),
  C('drawing.shop', 'drawing', 'bi-journal-text', 'drawing-shop', D),   // 0.17 FX.1325
  C('drawing.datum', 'drawing', 'bi-triangle', 'dr-datum', { ws: 'design', mode: 'drawing' }),
  C('drawing.fcf', 'drawing', 'bi-border-outer', 'dr-fcf', { ws: 'design', mode: 'drawing' }),
  C('drawing.finish', 'drawing', 'bi-check2', 'dr-finish', { ws: 'design', mode: 'drawing' }),
  C('drawing.edge', 'drawing', 'bi-arrow-return-right', 'dr-edge', { ws: 'design', mode: 'drawing' }),   // MW.726
  C('drawing.detail', 'drawing', 'bi-zoom-in', 'dr-detail', { ws: 'design', mode: 'drawing' }),
  // ORS4.12: sheets and views
  C('drawing.section', 'drawing', 'bi-layout-split', 'dr-section', { ws: 'design', mode: 'drawing' }),
  C('drawing.section-aligned', 'drawing', 'bi-chevron-compact-down', 'dr-asection', { ws: 'design', mode: 'drawing' }),
  C('drawing.section-stepped', 'drawing', 'bi-bar-chart-steps', 'dr-ssection', { ws: 'design', mode: 'drawing' }),   // MW.193
  C('drawing.section-removed', 'drawing', 'bi-plus-square', 'dr-rsection', { ws: 'design', mode: 'drawing' }),   // MW.752
  C('drawing.section-revolved', 'drawing', 'bi-arrow-clockwise', 'dr-vsection', { ws: 'design', mode: 'drawing' }),
  C('drawing.breakout-rect', 'drawing', 'bi-bounding-box', 'dr-breakrect', { ws: 'design', mode: 'drawing' }),
  C('drawing.breakout-outline', 'drawing', 'bi-bezier2', 'dr-breakpoly', { ws: 'design', mode: 'drawing' }),
  C('drawing.auxiliary', 'drawing', 'bi-arrow-up-right-square', 'dr-aux', { ws: 'design', mode: 'drawing' }),
  C('drawing.breakout', 'drawing', 'bi-circle-half', 'dr-breakout', { ws: 'design', mode: 'drawing' }),
  C('drawing.break', 'drawing', 'bi-arrows-collapse-vertical', 'dr-break', { ws: 'design', mode: 'drawing' }),
  C('drawing.flat', 'drawing', 'bi-bounding-box-circles', 'dr-flat', { ws: 'design', mode: 'drawing' }),
  C('drawing.from-3d', 'drawing', 'bi-box', 'dr-from3d', { ws: 'design', mode: 'drawing' }),   // MW.674
  C('drawing.add-sheet', 'drawing', 'bi-file-earmark-plus', 'dr-addsheet', { ws: 'design', mode: 'drawing' }),
  C('drawing.check-export', 'drawing', 'bi-patch-check', 'dr-checkexport', D),   // 0.14 MW.304: does an exported file still match the part
  C('drawing.thin-lines', 'drawing', 'bi-dash-lg', 'dr-thinlines', { ws: 'design', mode: 'drawing' }),   // 0.14 MW.311: lines stay one hair wide on screen
  C('drawing.hold-line-widths', 'drawing', 'bi-border-width', 'dr-holdwidths', { ws: 'design', mode: 'drawing' }),   // 0.16 MW.1180: lines keep their paper widths on screen
  C('drawing.readable-annotations', 'drawing', 'bi-fonts', 'dr-readable', { ws: 'design', mode: 'drawing' }),   // 0.14 MW.311: text and arrows keep a readable size on screen
  // ORS4.11 dimensions and marks, ORS4.15 following the part
  ...[['dimension', 'rulers', 'dim'], ['dimension-level', 'arrows', 'dimh'], ['dimension-upright', 'arrows-vertical', 'dimv'], ['dimension-aligned', 'arrows-angle-expand', 'dimaligned'], ['dimension-angle', 'chevron-left', 'dimangle'],
    ['dimension-radius', 'record-circle', 'dimradius'], ['dimension-diameter', 'slash-circle', 'dimdiameter'], ['dimension-chain', 'link-45deg', 'dimchain'], ['dimension-baseline', 'bar-chart-steps', 'dimbaseline'], ['dimension-ordinate', 'list-ol', 'dimordinate'],
    ['hole-callout', 'chat-left-text', 'callout'], ['center-mark', 'plus-circle', 'centremark'], ['center-line', 'distribute-horizontal', 'centreline'], ['bolt-circle', 'nut', 'boltcircle'], ['part-dimensions', 'box-arrow-in-down', 'modeldims'],
    ['all-hole-callouts', 'chat-square-dots', 'autocallouts'], ['all-center-marks', 'plus-square-dotted', 'automarks'], ['tidy-dimensions', 'align-bottom', 'tidy'],
    ['check', 'clipboard-check', 'checkdrawing'], ['update', 'arrow-repeat', 'updatedrawing'], ['replace-model', 'arrow-left-right', 'replacemodel']].map(([id, icon, cmd]) => C('drawing.' + id, 'drawing', 'bi-' + icon, 'dr-' + cmd, { ws: 'design', mode: 'drawing' })),
  // ORS4.13 notes, tables, hatch, pictures, free lines, welding symbols, copy and align; ORS4.14 revision tags, balloons, parts list
  ...[['note', 'card-text', 'note'], ['leader-note', 'chat-left-text', 'leader'], ['weld', 'flag', 'weld'], ['table', 'table', 'table'], ['hatch', 'paint-bucket', 'hatch'], ['hatch-outline', 'pentagon', 'hatchpoly'], ['picture', 'image', 'picture'],
    ['line', 'slash-lg', 'line'], ['polyline', 'bezier2', 'polyline'], ['rectangle', 'square', 'rect'], ['circle', 'circle', 'circle'], ['alignment-line', 'rulers', 'guide'], ['revision-tag', 'triangle', 'revtag'], ['issue-revision', 'check2-square', 'issuerev'],
    ['balloon', '1-circle', 'balloon'], ['auto-balloon', 'diagram-3', 'autoballoon'], ['parts-list', 'list-ol', 'partslist'], ['parts-list-csv', 'filetype-csv', 'partscsv'],
    ['copy-symbols', 'copy', 'copy'], ['paste-symbols', 'clipboard', 'paste'], ['duplicate-symbols', 'files', 'duplicate'],
    ['align-left', 'align-start', 'align-left'], ['align-middle-upright', 'align-center', 'align-hcenter'], ['align-right', 'align-end', 'align-right'], ['align-top', 'align-top', 'align-top'], ['align-middle-level', 'align-middle', 'align-vcenter'], ['align-bottom', 'align-bottom', 'align-bottom'],
    ['space-across', 'distribute-horizontal', 'align-hspace'], ['space-up', 'distribute-vertical', 'align-vspace']].map(([id, icon, cmd]) => C('drawing.' + id, 'drawing', 'bi-' + icon, 'dr-' + cmd, { ws: 'design', mode: 'drawing' })),
  C('drawing.print', 'drawing', 'bi-printer', 'dr-print', { defKeys: ['Ctrl+P'] }),   // MW.1011: no mode, so the key also works beside the sheet
  C('drawing.pdf', 'drawing', 'bi-file-earmark-pdf', 'dr-pdf', { ws: 'design', mode: 'drawing' }),
  C('drawing.svg', 'drawing', 'bi-filetype-svg', 'dr-svg', { ws: 'design', mode: 'drawing' }),   // MW.167
  C('drawing.dxf', 'drawing', 'bi-file-earmark-ruled', 'dr-dxf', { ws: 'design', mode: 'drawing' }),
  C('drawing.dwg', 'drawing', 'bi-file-earmark-binary', 'dr-dwg', { ws: 'design', mode: 'drawing' }),
  C('drawing.back', 'drawing', 'bi-box-arrow-left', 'dr-back', { ws: 'design', mode: 'drawing' }),

  C('asm.new', 'assembly', 'bi-boxes', 'asm-new', D),
  C('asm.back', 'assembly', 'bi-box-arrow-in-left', 'asm-back', D),
  C('asm.insert-copy', 'assembly', 'bi-plus-square', 'asm-insert-copy', { ws: 'design', mode: 'assembly' }),
  C('asm.insert-file', 'assembly', 'bi-box-arrow-in-down', 'asm-insert-file', { ws: 'design', mode: 'assembly' }),
  C('asm.joint', 'assembly', 'bi-link-45deg', 'asm-joint', { ws: 'design', mode: 'assembly' }),
  C('asm.tangent', 'assembly', 'bi-record-circle', 'asm-tangent', { ws: 'design', mode: 'assembly' }),   // MW.82
  C('asm.center', 'assembly', 'bi-distribute-horizontal', 'asm-center', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.395
  C('asm.frames', 'assembly', 'bi-bounding-box-circles', 'asm-frames', { ws: 'design', mode: 'assembly' }),   // MW.781
  C('asm.group', 'assembly', 'bi-lock', 'asm-group', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.366
  C('asm.place', 'assembly', 'bi-bullseye', 'asm-place', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.281
  C('asm.insert-sub', 'assembly', 'bi-diagram-3', 'asm-insert-sub', { ws: 'design', mode: 'assembly' }),   // ORS4.4
  C('asm.insert-gen', 'assembly', 'bi-braces', 'asm-insert-gen', { ws: 'design', mode: 'assembly', ...named('input.cmd.asm.insert-gen', 'Insert a generated sub-assembly') }),   // 0.16 MW.1669
  C('asm.couple', 'assembly', 'bi-gear', 'asm-couple', { ws: 'design', mode: 'assembly' }),   // ORS4.4
  C('asm.fasten', 'assembly', 'bi-nut', 'asm-fasten', { ws: 'design', mode: 'assembly' }),   // ORS4.16
  C('asm.check', 'assembly', 'bi-exclamation-diamond', 'asm-check', { ws: 'design', mode: 'assembly' }),
  C('asm.clearance', 'assembly', 'bi-arrows-collapse-vertical', 'asm-clearance', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.174
  C('asm.near', 'assembly', 'bi-bullseye', 'asm-near', { ws: 'design', mode: 'assembly' }),   // 0.16 MW.1196
  C('asm.socket-reach', 'assembly', 'bi-wrench', 'asm-socket-reach', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.121
  C('asm.stackup', 'assembly', 'bi-rulers', 'asm-stackup', { ws: 'design', mode: 'assembly' }),   // 0.6 LC.18
  C('asm.motion', 'assembly', 'bi-speedometer2', 'asm-motion', { ws: 'design', mode: 'assembly' }),   // 0.8 EG.7
  C('asm.contact', 'assembly', 'bi-layers-half', 'asm-contact', { ws: 'design', mode: 'assembly' }),   // 0.8 SU.891
  C('asm.slow', 'assembly', 'bi-hourglass-split', 'asm-slow', { ws: 'design', mode: 'assembly' }),   // 0.13 MW.119
  C('asm.simplify', 'assembly', 'bi-box-seam', 'asm-simplify', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.154
  C('asm.envelope', 'assembly', 'bi-bounding-box-circles', 'asm-envelope', { ws: 'design', mode: 'assembly' }),   // 0.15 MW.632
  C('asm.cut', 'assembly', 'bi-scissors', 'asm-cut', { ws: 'design', mode: 'assembly' }),   // MW.782
  C('asm.mount', 'assembly', 'bi-box-arrow-in-down', 'asm-mount', { ws: 'design', mode: 'assembly' }),   // MW.1082
  C('asm.fasteners', 'assembly', 'bi-nut-fill', 'asm-fasteners', { ws: 'design', mode: 'assembly' }),   // 0.14 MW.142
  C('asm.stacks', 'assembly', 'bi-layers', 'asm-stacks', { ws: 'design', mode: 'assembly' }),   // 0.15 MW.747
  C('asm.edit', 'assembly', 'bi-pencil', 'asm-edit', { ws: 'design', mode: 'assembly' }),
  C('asm.close', 'assembly', 'bi-x-square', 'asm-close', { ws: 'design', mode: 'assembly' }),

  C('form.box', 'form', 'bi-box', 'form-box', { ws: 'form' }),
  C('form.sphere', 'form', 'bi-circle', 'form-sphere', { ws: 'form' }),
  C('form.plane', 'form', 'bi-square', 'form-plane', { ws: 'form' }),
  C('form.edit', 'form', 'bi-arrows-move', 'form-edit', { ws: 'form' }),
  C('form.extrude', 'form', 'bi-box-arrow-up', 'form-extrude', { ws: 'form' }),
  C('form.loop', 'form', 'bi-distribute-horizontal', 'form-loop', { ws: 'form' }),
  C('form.crease', 'form', 'bi-slash-lg', 'form-crease', { ws: 'form' }),
  C('form.interpolate', 'form', 'bi-bezier2', 'form-interpolate', { ws: 'form', ...named('input.cmd.form.interpolate', 'Interpolate') }),   // MW.1791
  C('form.display', 'form', 'bi-eye', 'form-display', { ws: 'form' }),
  C('form.finish', 'form', 'bi-check2-circle', 'form-finish', { ws: 'form' }),
  C('form.cancel', 'form', 'bi-x-lg', 'form-cancel', { ws: 'form' }),

  C('sim.fixed', 'simulation', 'bi-pin-angle', 'simulation-fixed', { ws: 'simulation' }),
  C('sim.force', 'simulation', 'bi-arrow-down', 'simulation-force', { ws: 'simulation' }),
  C('sim.pressure', 'simulation', 'bi-arrows-collapse', 'simulation-pressure', { ws: 'simulation' }),
  C('sim.solve', 'simulation', 'bi-play-fill', 'simulation-solve', { ws: 'simulation' }),

  C('gen.fixed', 'generative', 'bi-pin-angle', 'generative-fixed', { ws: 'generative' }),
  C('gen.force', 'generative', 'bi-arrow-down', 'generative-force', { ws: 'generative' }),
  C('gen.preserve', 'generative', 'bi-shield-check', 'generative-preserve', { ws: 'generative' }),
  C('gen.obstacle', 'generative', 'bi-slash-circle', 'generative-obstacle', { ws: 'generative' }),
  C('gen.generate', 'generative', 'bi-play-fill', 'generative-generate', { ws: 'generative' }),

  C('cam.face', 'manufacture', 'bi-border-top', 'manufacture-face', { ws: 'manufacture' }),
  C('cam.pocket', 'manufacture', 'bi-bounding-box-circles', 'manufacture-pocket', { ws: 'manufacture' }),
  C('cam.adaptive', 'manufacture', 'bi-tornado', 'manufacture-adaptive', { ws: 'manufacture' }),
  C('cam.contour', 'manufacture', 'bi-bezier2', 'manufacture-contour', { ws: 'manufacture' }),
  C('cam.drill', 'manufacture', 'bi-record-circle', 'manufacture-drill', { ws: 'manufacture' }),
  C('cam.holes', 'manufacture', 'bi-bullseye', 'manufacture-holes', { ws: 'manufacture' }),   // 0.16 MW.1037
  C('cam.bore', 'manufacture', 'bi-bullseye', 'manufacture-bore', { ws: 'manufacture' }),   // 0.16 MW.1752
  C('cam.threadmill', 'manufacture', 'bi-nut', 'manufacture-threadmill', { ws: 'manufacture' }),
  C('cam.chamfer', 'manufacture', 'bi-triangle', 'manufacture-chamfer', { ws: 'manufacture' }),
  C('cam.deburr', 'manufacture', 'bi-slash-square', 'manufacture-deburr', { ws: 'manufacture' }),   // 0.16 MW.1783
  C('cam.parallel', 'manufacture', 'bi-list-nested', 'manufacture-parallel', { ws: 'manufacture' }),
  C('cam.scallop', 'manufacture', 'bi-water', 'manufacture-scallop', { ws: 'manufacture' }),
  C('cam.waterline', 'manufacture', 'bi-layers', 'manufacture-waterline', { ws: 'manufacture' }),
  C('cam.more', 'manufacture', 'bi-three-dots', 'manufacture-more', { ws: 'manufacture' }),
  C('cam.simulate', 'manufacture', 'bi-play-circle', 'manufacture-simulate', { ws: 'manufacture' }),
  C('cam.post', 'manufacture', 'bi-file-earmark-code', 'manufacture-post', { ws: 'manufacture' }),
  C('cam.sheet', 'manufacture', 'bi-printer', 'manufacture-sheet', { ws: 'manufacture' }),

  C('script.new', 'script', 'bi-file-earmark-plus', 'script-new', { ws: 'script' }),
  C('script.open', 'script', 'bi-folder2-open', 'script-open', { ws: 'script' }),
  C('script.save', 'script', 'bi-download', 'script-save', { ws: 'script' }),
  C('script.run', 'script', 'bi-play-fill', 'script-run', { ws: 'script' }),
  C('script.run-sel', 'script', 'bi-play', 'script-run-sel', { ws: 'script' }),
  C('script.stop', 'script', 'bi-stop-fill', 'script-stop', { ws: 'script' }),

  // 0.7 WS.14 (session ws-partcraft): the Illustrate workspace's own toolbar (ws-illustrate.js), so a ribbon tab can carry it
  C('illustrate.new', 'illustrate', 'bi-file-earmark-plus', 'illustrate-new', { ws: 'illustrate' }),
  C('illustrate.open', 'illustrate', 'bi-folder2-open', 'illustrate-open', { ws: 'illustrate' }),
  C('illustrate.save', 'illustrate', 'bi-save', 'illustrate-save', { ws: 'illustrate' }),
  C('illustrate.view-add', 'illustrate', 'bi-camera', 'illustrate-view-add', { ws: 'illustrate' }),
  C('illustrate.view-update', 'illustrate', 'bi-camera-reels', 'illustrate-view-update', { ws: 'illustrate' }),
  C('illustrate.hide', 'illustrate', 'bi-eye-slash', 'illustrate-hide', { ws: 'illustrate' }),
  C('illustrate.ghost', 'illustrate', 'bi-transparency', 'illustrate-ghost', { ws: 'illustrate' }),
  C('illustrate.isolate', 'illustrate', 'bi-bullseye', 'illustrate-isolate', { ws: 'illustrate' }),
  C('illustrate.show-all', 'illustrate', 'bi-eye', 'illustrate-show-all', { ws: 'illustrate' }),
  C('illustrate.export', 'illustrate', 'bi-box-arrow-up-right', 'illustrate-export', { ws: 'illustrate' }),
  C('illustrate.rendered', 'illustrate', 'bi-images', 'illustrate-rendered', { ws: 'illustrate' }),   // 0.12 ORS4.21: the Annotate panel's button; FX.750: also a toolbar button of the Illustrate group (it was only in the panel)

  // 0.12 ORS4.21: the Render workspace's own toolbar (ws-render.js)
  C('render.picture', 'render', 'bi-camera', 'render-picture', { ws: 'render' }),
  C('render.turntable', 'render', 'bi-arrow-repeat', 'render-turntable', { ws: 'render' }),
  C('render.settings', 'render', 'bi-sliders', 'render-settings', { ws: 'render' }),
  C('render.stop', 'render', 'bi-stop-fill', 'render-stop', { ws: 'render' }),

  C('edit.undo', 'edit', 'bi-arrow-counterclockwise', 'undo', { defKeys: ['Ctrl+Z'] }),
  C('edit.redo', 'edit', 'bi-arrow-clockwise', 'redo', { defKeys: ['Ctrl+Y', 'Ctrl+Shift+Z'] }),
  C('edit.copy', 'edit', 'bi-copy', 'copy', { defKeys: ['Ctrl+C'] }),
  C('edit.paste', 'edit', 'bi-clipboard-plus', 'paste', { defKeys: ['Ctrl+V'] }),
  C('edit.cut', 'edit', 'bi-scissors', 'cut', { defKeys: ['Ctrl+X'] }),
  C('edit.paste-in-place', 'edit', 'bi-clipboard-check', 'paste-in-place', { defKeys: ['Ctrl+Shift+V'] }),
  C('edit.duplicate', 'edit', 'bi-files', 'duplicate', { defKeys: ['Ctrl+D'] }),
  C('edit.delete', 'edit', 'bi-trash', 'delete', { defKeys: ['Delete'], fixed: true }),
  C('edit.select-all', 'edit', 'bi-check2-all', 'select-all', { defKeys: ['Ctrl+A'] }),
  C('edit.select-none', 'edit', 'bi-x-square', 'select-none', { defKeys: ['Escape'], fixed: true }),
  C('edit.rebuild-all', 'edit', 'bi-arrow-repeat', 'rebuild-all'),   // 0.16 ORS4.35: Rebuild everything
  C('edit.history-play', 'edit', 'bi-play-circle', 'history-play'),   // 0.16 ORS4.35: Play the history step by step
  C('edit.deleted-items', 'edit', 'bi-trash3', 'deleted-items'),   // 0.14 MW.295: Deleted items
  C('edit.body-copy', 'edit', 'bi-copy', 'body-copy'),   // 0.15 MW.743: a body without its history
  C('edit.body-paste', 'edit', 'bi-clipboard-plus', 'body-paste'),
  C('edit.body-link', 'edit', 'bi-link-45deg', 'body-link'),   // 0.16 MW.1451: bodies of another part file, linked
  C('edit.my-objects', 'edit', 'bi-box-seam', 'my-objects'),   // 0.13 PO.3: My objects
  C('edit.ask-pin', 'edit', 'bi-pin-angle', 'ask-pin', D),   // 0.15 MW.604: pin the selection for the assistant
  C('edit.ask-pin-add', 'edit', 'bi-pin-angle', 'ask-pin-add', D),
  C('edit.ask-unpin', 'edit', 'bi-pin-angle-fill', 'ask-unpin', D),
  C('select.parallel-edges', 'edit', 'bi-distribute-vertical', 'select-parallel', D),   // 0.14 MW.120
  C('select.by-rule', 'edit', 'bi-funnel', 'select-by-rule', D),   // 0.14 MW.309: Select by rule
  C('select.tangent-chain', 'edit', 'bi-bezier2', 'select-tangent', D),   // 0.15 ORS4.34: the edges that carry on from the picked edge, or the faces that run on smoothly from the picked face
  C('select.loop-edges', 'edit', 'bi-bounding-box-circles', 'select-loop', D),   // 0.15 ORS4.34: the loop the picked edge is on
  C('select.sharp-edges', 'edit', 'bi-triangle', 'select-sharp', D),   // 0.15 ORS4.34: every edge sharper than a typed angle
  C('select.free-points', 'edit', 'bi-record-circle', 'select-free', SK),   // 0.14 MW.539
  C('select.surplus-relations', 'edit', 'bi-layers-half', 'select-surplus', SK),   // 0.14 MW.539

  C('view.fit', 'view', 'bi-arrows-fullscreen', 'view-fit', { defKeys: ['F'] }),
  C('view.actual-size', 'view', 'bi-aspect-ratio', 'view-actual'),   // MW.1220
  C('view.normal', 'view', 'bi-bullseye', 'view-normal'),
  C('view.code', 'view', 'bi-code-slash', 'code-view'),   // 0.16 MW.936: the Code view
  C('view.problems', 'view', 'bi-exclamation-triangle', '[data-problems-open]', { defKeys: ['Ctrl+Shift+M'], keyOnly: true, optional: true }),   // 0.8 CE.6: the shell's Problems panel (rebindable)
  C('view.measure', 'view', 'bi-rulers', 'view-measure', { defKeys: ['M'] }),
  C('view.mass', 'view', 'bi-speedometer2', 'view-mass'),
  C('view.compare', 'view', 'bi-intersect', 'view-compare'),   // 0.14 MW.147: Compare with a file
  C('view.sign-files', 'view', 'bi-key', 'view-sign-files'),   // 0.16 MW.1445: Sign and check files
  C('view.note', 'view', 'bi-chat-square-text', 'view-note'),   // 0.13 MW.65: pin a note to the part
  C('view.notes', 'view', 'bi-card-checklist', 'view-notes'),
  C('view.conversation', 'view', 'bi-chat-left-text', 'view-conversation'),   // 0.16 MW.1447: the conversation kept with the part
  C('view.datum', 'view', 'bi-flag', 'view-datum'),   // 0.14 MW.405: datum flags, tolerance frames and size notes on the part
  C('view.tolframe', 'view', 'bi-border-outer', 'view-tolframe'),
  C('view.sizenote', 'view', 'bi-arrows-expand', 'view-sizenote'),
  C('view.dimension', 'view', 'bi-rulers', 'view-dimension'),   // 0.14 MW.456: dimensions and ordinate series on the part
  C('view.ordinate', 'view', 'bi-distribute-horizontal', 'view-ordinate'),
  C('view.annots', 'view', 'bi-eye', 'view-annots'),
  C('view.checks', 'view', 'bi-patch-check', 'view-checks'),   // 0.14 MW.397: the Checks card
  C('view.holes', 'view', 'bi-record-circle', 'view-holes'),   // the Inspect holes card
  C('view.threadfind', 'view', 'bi-nut', 'view-threadfind'),   // 0.16 MW.1427: the Find threads card
  C('view.frame-check', 'view', 'bi-bounding-box', 'view-frame-check'),   // 0.11 SU.1811: Check this frame
  C('view.refpics', 'view', 'bi-image', 'view-refpics'),   // 0.14 MW.206: reference pictures
  C('view.section', 'view', 'bi-scissors', 'view-section', { defKeys: ['X'] }),
  C('view.draft', 'view', 'bi-triangle-half', 'view-draft'),
  C('view.body-next', 'view', 'bi-skip-forward', 'view-body-next', { defKeys: ['N'] }),   // 0.14 MW.175: step through bodies
  C('view.body-prev', 'view', 'bi-skip-backward', 'view-body-prev', { defKeys: ['Shift+N'] }),
  C('view.invert-hidden', 'view', 'bi-arrow-left-right', 'view-invert-hidden', D),   // 0.15 MW.720: hidden and shown swap
  C('view.light', 'view', 'bi-boxes', 'view-light', { optional: true }),   // the Views menu's Lightweight display toggle: assemblies only
  C('view.zebra', 'view', 'bi-distribute-horizontal', 'view-zebra'),
  C('view.curvature', 'view', 'bi-bezier', 'view-curvature'),
  C('view.symmetry', 'view', 'bi-symmetry-vertical', 'view-symmetry'),   // 0.15 MW.729
  C('view.facekinds', 'view', 'bi-palette', 'view-facekinds'),   // MW.1759
  C('view.hairs', 'view', 'bi-arrows-expand', 'view-hairs'),   // 0.14 MW.528
  C('view.continuity', 'view', 'bi-link-45deg', 'view-continuity'),   // 0.15 MW.641
  C('view.planes', 'view', 'bi-layers', 'view-planes'),   // 0.6 PU (base planes on/off)
  C('view.sketch-steps', 'view', 'bi-list-ol', 'view-sketch-steps'),   // 0.16 MW.1449
  C('view.iso', 'view', 'bi-box', 'view-iso'),
  C('view.front', 'view', 'bi-square', 'view-front'),
  C('view.back', 'view', 'bi-square', 'view-back'),
  C('view.top', 'view', 'bi-square', 'view-top'),
  C('view.bottom', 'view', 'bi-square', 'view-bottom'),
  C('view.right', 'view', 'bi-square', 'view-right'),
  C('view.left', 'view', 'bi-square', 'view-left'),
  C('view.look-persp', 'view', 'bi-box', 'view-look-persp'),   // 0.17 ORS4.33
  C('view.look-floor', 'view', 'bi-grid-3x3', 'view-look-floor'),
  C('view.look-shadow', 'view', 'bi-circle-half', 'view-look-shadow'),
  C('view.look-axes', 'view', 'bi-arrows-move', 'view-look-axes'),
  C('view.look-refs', 'view', 'bi-layers', 'view-look-refs'),
  C('view.spin', 'view', 'bi-arrow-repeat', 'view-spin'),
  C('view.split', 'view', 'bi-window-split', 'view-split'),
  C('view.tangent-edges', 'view', 'bi-bezier2', 'view-tangent-edges'),   // MW.1545
  C('view.undo-sizes', 'view', 'bi-clock-history', 'view-undo-sizes'),   // 0.16 MW.1593
  C('view.quick-measure', 'view', 'bi-rulers', 'view-quick-measure'),   // 0.16 MW.1574: the length beside a selected edge
  C('view.style-shaded', 'view', 'bi-box', 'view-style-shaded'),   // 0.16 ORS4.33: how the part is drawn
  C('view.style-plain', 'view', 'bi-box', 'view-style-plain'),
  C('view.style-hidden', 'view', 'bi-box', 'view-style-hidden'),
  C('view.style-wire', 'view', 'bi-box', 'view-style-wire'),
  C('view.style-see', 'view', 'bi-box', 'view-style-see'),
  C('view.save', 'view', 'bi-bookmark-plus', 'view-save'),   // 0.14 MW.160: views saved by name
  C('view.panel', 'view', 'bi-layout-sidebar', 'view-panel'),   // 0.16 MW.1132: the Views panel, and views to and from a file
  C('view.save-file', 'view', 'bi-box-arrow-down', 'view-save-file'),
  C('view.load-file', 'view', 'bi-box-arrow-in-up', 'view-load-file'),
  C('view.copy-from', 'view', 'bi-files', 'view-copy-from'),
  ...[1, 2, 3, 4].map((n) => C('view.saved-' + n, 'view', 'bi-bookmark', 'view-saved-' + n, { defKeys: ['Alt+' + n] })),
  C('view.home', 'view', 'bi-house', 'view-home'),   // MW.664: home view, roll, level. Home itself is taken in input-ui.js (the shared key map reads "Home" as the letters H O M E)
  C('view.home-set', 'view', 'bi-house-add', 'view-home-set'),
  C('view.home-reset', 'view', 'bi-house-dash', 'view-home-reset'),
  C('view.roll-left', 'view', 'bi-arrow-counterclockwise', 'view-roll-left', { defKeys: ['Alt+ArrowLeft'] }),
  C('view.roll-right', 'view', 'bi-arrow-clockwise', 'view-roll-right', { defKeys: ['Alt+ArrowRight'] }),
  C('view.level', 'view', 'bi-align-middle', 'view-level'),
  // MW.1692: a degree at a time (the step is a setting); held, the view keeps turning (fine-turn.js). English until a translation run adds the keys
  ...['left', 'right', 'up', 'down'].map((d) => C('view.turn-' + d, 'view', 'bi-chevron-' + d, 'view-turn-' + d, {
    defKeys: ['Alt+Shift+Arrow' + d[0].toUpperCase() + d.slice(1)], keyOnly: true })),
  C('view.hold', 'view', 'bi-lock', 'view-hold'),   // 0.16 MW.1249
  C('view.release', 'view', 'bi-unlock', 'view-release'),

  C('view.param-form', 'view', 'bi-ui-checks', '[data-param-form-open]', { ws: 'design', keyOnly: true, optional: true }),   // 0.16 MW.1419: the parameter form in the Parameters tab (a shortcut slot)
  C('app.settings', 'app', 'bi-gear', '[data-settings-open]', { defKeys: ['Ctrl+,'], keyOnly: true }),
  C('app.palette', 'app', 'bi-search', '[data-palette-open]', { defKeys: ['Ctrl+K'], keyOnly: true }),
  C('app.help', 'app', 'bi-question-circle', '[data-help-open]', { defKeys: ['F1'], keyOnly: true }),
  C('app.about', 'app', 'bi-info-circle', '[data-about-open]', { keyOnly: true }),   // ABT.1: opens the shell's About dialog
];
export const GROUPS = ['workspace', 'file', 'export', 'sketch', 'features', 'drawing', 'assembly', 'form', 'simulation', 'generative', 'manufacture', 'script', 'illustrate', 'render', 'edit', 'view', 'app'];
export const WORKSPACES = ['design', 'form', 'simulation', 'generative', 'manufacture', 'script', 'illustrate', 'render'];

// PartCraft's own keys = the registry's (what the app does with no profile at all)
const DEFAULT_KEYS = Object.fromEntries(COMMANDS.filter((c) => c.defKeys.length && !c.fixed).map((c) => [c.id, c.defKeys.slice()]));

const m = (label, items) => ({ label: 'input.m.' + label, items });
// a panel is [label, items, extra?]: extra = the 0.7 RIBBON-COMPACT fields (mixed, more) of app-input.js
const rtab = (label, panels) => ({ label: 'input.m.' + label, panels: panels.map(([l, items, extra]) => ({ label: 'input.m.' + l, items, ...extra })) });
const LG = (id) => ({ id, size: 'lg' }), SM = (...ids) => ids.map((id) => ({ id, size: 'sm' }));   // 0.8 RIBBON-COMPACT (shell-08)
const ids = (pre) => COMMANDS.filter((c) => c.id.startsWith(pre)).map((c) => c.id);

const FILE_MENU = ['file.new', 'file.new-drawing', 'file.open', 'file.open-no-points', 'file.open-link', 'file.open-report', 'file.open-many-step', 'file.several-files', 'file.next-tab', 'file.prev-tab', 'file.import-dxf', 'file.save', 'file.save-older', 'file.design-kind', 'file.restore-points', 'file.revert-saved', 'file.close', 'file.std-part', 'file.code-part', 'file.body-save-part', 'file.drop-history', 'file.documents', 'file.package', '-', ...ids('export.'), '-', 'app.settings', 'app.palette', 'app.help', 'app.about'];   // cmp-integration

export const STYLES = {
  partcraft: {
    format: 'cadcraft-input', version: 1, id: 'partcraft', name: 'input.style.partcraft', builtin: true, layout: 'toolbar',
    keys: DEFAULT_KEYS,
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['middle', 'right'], orbit3d: null },   // null: the 3D view's own buttons (Settings › PartCraft › orbit)
  },
  feature: {
    format: 'cadcraft-input', version: 1, id: 'feature', name: 'input.style.feature', builtin: true, layout: 'ribbon',
    menus: [m('file', FILE_MENU)],
    quick: ['file.new', 'file.open', 'file.save', 'edit.undo', 'edit.redo'],
    tabs: [
      rtab('features', [
        ['sketch', ['sketch.new', 'sketch.photo', 'sketch.magnet', 'sketch.estatic'], { more: ['sketch.3d'] }],   // 0.7 WS.14: a part starts from a sketch, so the first tab starts one too (0.8 EG.38: or from a photo)
        ['boss', [LG('feature.extrude'), ...SM('feature.revolve', 'feature.sweep', 'feature.toolgroove', 'feature.pipe', 'feature.loft')], { more: ['feature.outlines', 'feature.coil', 'feature.rib', 'feature.thread', 'feature.member', 'feature.generated', 'feature.keep-placing'] }],   // generated: 0.8 CE.3 (round 3: reachable in the ribbon)
        ['shapes', ['feature.shape-box', 'feature.shape-cylinder', 'feature.shape-cone', 'feature.shape-sphere', 'feature.shape-torus', 'feature.shape-tube', 'feature.shape-pyramid', 'feature.shape-wedge', 'feature.shape-ellipsoid', 'feature.shape-dome']],   // 0.13 MW.17: ready shapes, no sketch
        ['boxlid', ['feature.boxlid-sizes', 'feature.boxlid-opening', 'feature.lipgroove', 'feature.tabslot']],   // 0.13 MW.21
        ['cutter', ['feature.cutter']],   // 0.13 MW.56
        ['hardware', ['feature.hardware-standoff', 'feature.hardware-clip', 'feature.hardware-hinge', 'feature.hardware-knob', 'feature.hardware-bracket', 'feature.hardware-hook', 'feature.hardware-bearing', 'feature.hardware-magnetpocket'], { more: ['feature.hardware-plainbearing', 'feature.hardware-pulley', 'feature.hardware-spline', 'feature.hardware-cableclip', 'feature.hardware-nfcpocket', 'feature.hardware-spring', 'feature.hardware-honeypanel', 'feature.hardware-openbox', 'feature.hardware-drawerbox', 'feature.hardware-tray', 'feature.hardware-adapter', 'feature.hardware-clamp', 'feature.hardware-handle', 'feature.hardware-seatpad', 'feature.hardware-cablechannel', 'feature.hardware-cablechain', 'feature.hardware-fanmount', 'feature.hardware-fanblank', 'feature.hardware-monitorplate', 'feature.hardware-keyhole', 'feature.hardware-cleat', 'feature.hardware-adhesive', 'feature.hardware-zipslot', 'feature.hardware-zipanchor', 'feature.hardware-boardpegs', 'feature.hardware-boardjoiner', 'feature.hardware-boardpanel', 'feature.hardware-slotback', 'feature.hardware-wallpeg', 'feature.hardware-slotpeg'] }],   // 0.13 MW.30; owner 2026-12-27: the most used shown, the rest under the group's arrow so the ribbon stays short
        ['gears', ['feature.gear-spur', 'feature.gear-helical', 'feature.gear-herringbone', 'feature.gear-ring', 'feature.gear-rack', 'feature.gear-ratchet', 'feature.knurl']],   // 0.13 MW.18: gears and knurl
        ['cutting', [LG('feature.cut'), ...SM('feature.revolve-cut', 'feature.hole')]],
        ['dress', [LG('feature.fillet'), ...SM('feature.chamfer', 'feature.shell', 'feature.draft')], { more: ['feature.edgeprofile', 'feature.defeature', 'feature.reblend', 'feature.cornerrelief', 'feature.emboss', 'feature.qrcode', 'feature.braille', 'feature.dome', 'feature.scaleface', 'feature.moveface', 'feature.splitface', 'feature.offsetface', 'feature.mergefaces', 'feature.removeedge', 'feature.midsurface', 'feature.resizehole', 'feature.deform', 'feature.kerfbend', 'feature.pick-done'] }],
        ['pattern', ['feature.lpattern', 'feature.cpattern', 'feature.pointpattern', 'feature.mirror', 'feature.pathpattern', 'feature.cellgrid']],
        ['reference', ['feature.plane', 'feature.axis', 'feature.point', 'feature.points-table', 'feature.named-spot', 'feature.connector', 'feature.helix']],
        ['bodies', ['feature.combine', 'feature.offsetbody', 'feature.slidepocket', 'feature.movebody', 'feature.scalebody', 'feature.split', 'feature.removebody', 'feature.envelope', 'feature.cells', 'feature.boundaryfill', 'feature.web', 'feature.panels', 'feature.weld', 'feature.separate']],
      ]),
      rtab('sketch', [
        ['sketch', ['sketch.new', 'sketch.exit', 'sketch.dimension', 'sketch.construction']],
        ['entities', [LG('sketch.line'), { split: ['sketch.rect', 'sketch.rect-center', 'sketch.rect-3p', 'sketch.rect-rounded'], size: 'sm' }, { split: ['sketch.circle', 'sketch.circle-2p', 'sketch.circle-3p', 'sketch.circle-tangent'], size: 'sm' }, { split: ['sketch.arc', 'sketch.arc-3p', 'sketch.arc-sce', 'sketch.arc-sca', 'sketch.arc-scl', 'sketch.arc-sea', 'sketch.arc-sed', 'sketch.arc-ser', 'sketch.arc-cse', 'sketch.arc-csa', 'sketch.arc-csl', 'sketch.arc-con'], size: 'sm' }], { more: ['sketch.freehand', 'sketch.centerline', 'sketch.polygon', 'sketch.slot', 'sketch.point', 'sketch.spline', 'sketch.cspline', 'sketch.ellipse', 'sketch.ellipse-arc', 'sketch.tangent-arc', 'sketch.conic', 'sketch.text',
          'sketch.polygon-side', 'sketch.polygon-around', 'sketch.slot-overall', 'sketch.slot-center', 'sketch.slot-arc', 'sketch.line-mid', 'sketch.airfoil', 'sketch.airfoil-file', 'sketch.formula', 'sketch.svg', 'sketch.ellipse-box'] }],   // 0.13 ORS4.22, ORS4.24
        ['sketchedit', ['sketch.trim', 'sketch.extend', 'sketch.offset', 'sketch.fillet', 'sketch.blend', 'sketch.mirror', 'sketch.lpattern', 'sketch.cpattern', 'sketch.ppattern', 'sketch.project'], { more: ['sketch.surface-line', 'sketch.intersect', 'sketch.outline', 'sketch.swept-outline', 'sketch.chamfer', 'sketch.chamfer-2d', 'sketch.chamfer-angle', 'sketch.move', 'sketch.copy-move', 'sketch.rotate', 'sketch.scale', 'sketch.split', 'sketch.divide', 'sketch.spline-point', 'sketch.spline-end', 'sketch.spline-simplify', 'sketch.replane', 'sketch.replace'] }],
        ['sketchcheck', ['sketch.check-profile', 'sketch.tie-ends', 'sketch.add-relations'], { more: ['sketch.remove-doubles', 'sketch.close-line', 'sketch.merge-regions', 'sketch.fit-arcs', 'sketch.fully-define', 'sketch.fit-relation', 'sketch.select-chain', 'sketch.hide-relations', 'sketch.comb', 'sketch.preview', 'sketch.presentation', 'sketch.show-sizes', 'sketch.square'] }],   // 0.13 ORS4.23
        ['construct', ['sketch.xline', 'sketch.xline-h', 'sketch.xline-v'], { more: ['sketch.xline-angle', 'sketch.xline-bisect', 'sketch.xline-parallel', 'sketch.xline-perp', 'sketch.xline-tangent'] }],   // 0.13 ORS4.22: endless construction lines
      ]),
      rtab('surfaces', [['surfaces', ['feature.patch', 'feature.surfloft', 'feature.gordon', 'feature.stitch', 'feature.thicken', 'feature.offsetsurf', 'feature.extendsurf', 'feature.trimsurf']], ['sheetmetal', ['feature.sheetbase', 'feature.sheetloft', 'feature.sheetflange', 'feature.sheetcontour', 'feature.sheetroll', 'feature.sheetmiter', 'feature.sheethem', 'feature.sheetjog', 'feature.sheetbend', 'feature.sheetcorner', 'feature.sheetseam', 'feature.sheetjoin', 'feature.sheetrip', 'feature.sheetform', 'feature.sheetgusset', 'feature.sheetconvert', 'feature.sheetflatcut', 'feature.sheetprojcut', 'feature.perforate', 'feature.sheetcheck']]]),
      rtab('evaluate', [['measure', ['view.measure', 'view.compare', 'view.sign-files', 'view.mass', 'view.holes', 'view.threadfind', 'view.frame-check', 'view.note', 'view.notes', 'view.conversation', 'view.datum', 'view.tolframe', 'view.sizenote', 'view.dimension', 'view.ordinate', 'view.annots', 'view.checks', 'view.refpics']], ['inspect', ['view.section', 'view.draft', 'view.zebra', 'view.curvature', 'view.symmetry', 'view.facekinds', 'view.hairs', 'view.continuity', 'view.planes', 'view.body-next', 'view.body-prev', 'view.invert-hidden']]]),
      rtab('drawing', [['drawing', ['drawing.open', 'drawing.onestep', 'drawing.shop', 'drawing.back', 'drawing.pdf', 'drawing.svg', 'drawing.dxf', 'drawing.dwg', 'drawing.print'], { more: ['drawing.file-new', 'drawing.file-out', 'drawing.file-in'] }], ['annotation', ['drawing.datum', 'drawing.fcf', 'drawing.finish', 'drawing.edge', 'drawing.detail']],
        ['dimensions', ['drawing.dimension', 'drawing.dimension-level', 'drawing.dimension-upright', 'drawing.dimension-aligned', 'drawing.dimension-angle', 'drawing.dimension-radius', 'drawing.dimension-diameter', 'drawing.dimension-chain', 'drawing.dimension-baseline', 'drawing.dimension-ordinate', 'drawing.hole-callout', 'drawing.center-mark', 'drawing.center-line', 'drawing.bolt-circle', 'drawing.part-dimensions', 'drawing.all-hole-callouts', 'drawing.all-center-marks', 'drawing.tidy-dimensions']], ['follow', ['drawing.check', 'drawing.update', 'drawing.replace-model']],
        ['views', ['drawing.section', 'drawing.section-aligned', 'drawing.section-stepped', 'drawing.section-removed', 'drawing.section-revolved', 'drawing.auxiliary', 'drawing.from-3d', 'drawing.breakout', 'drawing.breakout-rect', 'drawing.breakout-outline', 'drawing.break', 'drawing.flat', 'drawing.add-sheet', 'drawing.thin-lines', 'drawing.readable-annotations', 'drawing.check-export'], { more: ['drawing.hold-line-widths'] }],   // ORS4.11, ORS4.15; views: ORS4.12's, which this style lacked
        ['sheetadd', ['drawing.note', 'drawing.leader-note', 'drawing.weld', 'drawing.table', 'drawing.hatch', 'drawing.hatch-outline', 'drawing.picture', 'drawing.line', 'drawing.polyline', 'drawing.rectangle', 'drawing.circle']],   // ORS4.13
        ['sheetrev', ['drawing.alignment-line', 'drawing.revision-tag', 'drawing.issue-revision', 'drawing.balloon', 'drawing.auto-balloon', 'drawing.parts-list', 'drawing.parts-list-csv']],   // ORS4.14
        ['sheetedit', ['drawing.copy-symbols', 'drawing.paste-symbols', 'drawing.duplicate-symbols', 'drawing.align-left', 'drawing.align-middle-upright', 'drawing.align-right', 'drawing.align-top', 'drawing.align-middle-level', 'drawing.align-bottom', 'drawing.space-across', 'drawing.space-up']]]),
      rtab('assembly', [['assembly', ['asm.new', 'asm.back', 'asm.close']], ['components', ['asm.insert-copy', 'asm.insert-file', 'asm.insert-sub', 'asm.insert-gen', 'asm.place', 'asm.edit']], ['mates', ['asm.joint', 'asm.tangent', 'asm.couple', 'asm.fasten', 'asm.cut', 'asm.mount', 'asm.check', 'asm.clearance', 'asm.near', 'asm.socket-reach', 'asm.stackup', 'asm.stacks', 'asm.envelope', 'asm.motion', 'asm.contact', 'asm.slow', 'asm.simplify', 'asm.fasteners', 'asm.center', 'asm.frames', 'asm.group']]]),
      rtab('studies', [['workspaces', ids('ws.')], ['simulation', ids('sim.')], ['generative', ids('gen.')], ['manufacture', ids('cam.')], ['form', ids('form.')], ['script', ids('script.')]]),
      // 0.7 WS.14: the Illustrate workspace as a tab of its own (its tools switch to Illustrate first; the layouts open this tab there)
      rtab('illustrate', [['manual', ['illustrate.new', 'illustrate.open', 'illustrate.save']], ['ilviews', ['illustrate.view-add', 'illustrate.view-update']],
        ['ilshow', ['illustrate.hide', 'illustrate.ghost', 'illustrate.isolate', 'illustrate.show-all']], ['ilout', ['illustrate.export', 'illustrate.rendered']], ['workspaces', ['ws.design']]]),
      rtab('render', [['rendershot', ['render.picture', 'render.turntable', 'render.settings', 'render.stop']], ['workspaces', ['ws.design']]]),   // 0.12 ORS4.21
      rtab('view', [['orient', ['view.fit', 'view.actual-size', 'view.normal', 'view.iso', 'view.front', 'view.back', 'view.top', 'view.bottom', 'view.right', 'view.left', 'view.code'], { more: ['view.home', 'view.home-set', 'view.home-reset', 'view.roll-left', 'view.roll-right', 'view.level', 'view.hold', 'view.release', 'view.light', 'view.style-shaded', 'view.style-plain', 'view.style-hidden', 'view.style-wire', 'view.style-see', 'view.look-persp', 'view.look-floor', 'view.look-shadow', 'view.look-axes', 'view.look-refs', 'view.spin', 'view.split', 'view.save', 'view.saved-1', 'view.saved-2', 'view.saved-3', 'view.saved-4', 'view.panel', 'view.save-file', 'view.load-file', 'view.copy-from', 'view.sketch-steps', 'view.tangent-edges', 'view.quick-measure'] }], ['clipboard', [LG('edit.paste'), ...SM('edit.cut', 'edit.copy', 'edit.delete')], { more: ['edit.paste-in-place', 'edit.duplicate', 'edit.select-all', 'edit.select-none', 'select.parallel-edges', 'select.tangent-chain', 'select.loop-edges', 'select.sharp-edges', 'select.by-rule', 'select.free-points', 'select.surplus-relations', 'sketch.face-edit', 'sketch.place', 'edit.history-play', 'edit.rebuild-all', 'edit.deleted-items', 'view.undo-sizes', 'edit.my-objects', 'edit.body-copy', 'edit.body-paste', 'edit.body-link', 'edit.ask-pin', 'edit.ask-pin-add', 'edit.ask-unpin'] }],
        // FX.750: the File menu's Export items had no ribbon panel: every layout with the ribbon but not that menu lost all of them
        ['export', [LG('export.stl'), ...SM('export.step', 'export.3mf', 'export.print')], { more: ids('export.').filter((id) => !['export.stl', 'export.step', 'export.3mf', 'export.print'].includes(id)) }]]),
      // MW.1394: the Form workspace's own tab (at the end, so no other tab moves); the workspace layouts bring it forward there
      rtab('form', [['form', ids('form.')]]),
    ],
    keys: {
      ...DEFAULT_KEYS,
      'feature.extrude': ['E'], 'feature.hole': ['H'],
      'view.iso': ['V I'], 'view.front': ['V F'], 'view.back': ['V B'], 'view.top': ['V T'], 'view.bottom': ['V O'],
      'view.right': ['V R'], 'view.left': ['V L'], 'view.normal': ['V N'],
    },
    // feature-based mechanical CAD: the middle button orbits, Shift + middle pans, the left button picks
    mouse: { wheel: 1, zoomSpeed: 1, pan2d: ['middle', 'right'], orbit3d: { left: 'none', middle: 'orbit', right: 'pan' } },
  },
};
export const STYLE_ORDER = ['partcraft', 'feature'];
/** IP.4: each style's family ("use this style in every app"). */
export const FAMILY = { partcraft: 'own', feature: 'ribbon' };
export const STORE = 'partcraft.input';

/**
 * The page side the shell asks for (app-input-ui.js): a hidden button per workspace beside the switcher (so menus can
 * switch workspaces), why a command can't run yet (sketch, drawing, assembly or pick mode), the workspace switched first,
 * the keys the sketch editor and the other workspaces keep, and the mouse handed to the views (input-mouse.js).
 */
export function hooks({ root, t }) {
  // MW.363: the words other programs use for these commands (palette-words.json; command id → words) for Find a command
  fetch(new URL('./palette-words.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((m) => { if (m && window.ccPalette) window.ccPalette.setWords(m); }).catch(() => {});
  const pc = () => window.partcraft;
  const sw = root.querySelector('[data-workspace]');
  // in a hidden box of their own in the switcher's group, outside its tool row (the toolbar's layout and Arrange never see them)
  const grp = sw?.closest('[role="group"]');
  if (sw && grp && !grp.querySelector('[data-input-ws]')) {
    const box = document.createElement('span');
    box.hidden = true;
    for (const id of WORKSPACES) {   // the switcher may still be filling in: one button per workspace PartCraft has
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.inputWs = id; b.textContent = t('input.cmd.ws.' + id);
      b.addEventListener('click', () => pc()?.setWorkspace(id));
      box.append(b);
    }
    grp.append(box);
  }
  const until = async (f) => { for (let i = 0; i < 60 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); return f(); };
  const groupHidden = (b) => !!b?.closest('[role="group"][hidden]');
  return {
    why(c, b, generic) {
      if (c.id === 'app.about' && !b && document.querySelector('[data-about]')) return '';   // ABT.1: the shell's About button exists only inside the Help panel; the event opens the same dialog
      const p = pc();
      if (!p) return generic(c, b);
      if (c.id === 'drawing.print') return '';   // MW.1011: its button is hidden off the sheet; printDrawing() says itself when there is nothing to print
      if (c.wsSwitch) {
        const o = sw && [...sw.options].find((x) => x.value === c.wsSwitch);
        if (!o) return t('shell.input.why.nothere');
        return o.disabled ? (o.title || t('shell.input.why.off')) : '';
      }
      if (c.id === 'view.param-form') return '';   // MW.1419: the button sits in the Parameters tab; the card opens that tab
      if (c.mode && (p.asmSheet ? 'drawing' : p.mode) !== c.mode) return t('input.why.' + c.mode);   // ORS4.14: an assembly's open drawing takes the drawing commands
      if (c.ws && p.workspace !== c.ws && groupHidden(b)) return '';   // prepare() switches workspace first
      return generic(c, b);
    },
    async prepare(c) {
      if (c.id === 'app.about' && !document.querySelector('[data-about-open]')) { window.dispatchEvent(new CustomEvent('cc-about-open')); return ''; }   // ABT.1
      const p = pc();
      if (!p || !c.ws || p.workspace === c.ws) return '';
      if (!p.setWorkspace(c.ws)) return t('input.why.ws');
      return (await until(() => pc().workspace === c.ws)) ? '' : t('input.why.ws');
    },
    // the sketch editor, the drawing sheet, an assembly, picking, and the other workspaces have their own letter keys
    keepKey(combo, plain) {
      const p = pc();
      if (combo === 'H' && p?.bodyFocus) return true;   // 0.14 MW.175: while stepping through bodies H hides or shows the one in focus
      // MW.1594: a key set for Sketch preview or presentation in a style runs it, also a plain one
      if (p?.mode === 'sketch' && ['sketch.preview', 'sketch.presentation'].some((id) => window.ccInput?.keysOf?.(id)?.includes(combo))) return false;
      return plain && !!p && (p.mode !== 'model' || p.workspace !== 'design');
    },
    mouse: (mm) => setMouse(mm),
  };
}
