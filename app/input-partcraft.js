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
  C('file.open', 'file', 'bi-folder2-open', 'open', { defKeys: ['Ctrl+O'] }),
  C('file.save', 'file', 'bi-download', 'save', { defKeys: ['Ctrl+S'] }),
  C('file.close', 'file', 'bi-x-square', 'close'),   // 0.12 FX.666 (m-1711): close the open part
  C('file.save-older', 'file', 'bi-clock-history', 'save-older'),   // 0.11 DC.27
  C('file.link-save-back', 'file', 'bi-box-arrow-up-right', 'link-save-back', { optional: true }),   // 0.10 SU.1814: send the shape back to BimCraft
  C('file.std-part', 'file', 'bi-nut', 'std-part'),
  C('file.open-many-step', 'file', 'bi-files', 'open-many-step'),   // SU.615: open many STEP files into one project
  C('file.documents', 'file', 'bi-folder2-open', 'documents'),   // 0.8 SU.1058: the Documents panel (check out / in, revisions, release states)
  C('export.print', 'export', 'bi-printer', 'export-print'),
  C('export.scaled', 'export', 'bi-arrows-angle-expand', 'export-scaled'),   // 0.8 SU.934: scaled for printing (shrinkage)
  C('export.split', 'export', 'bi-scissors', 'export-split'),   // 0.8 SU.929 step 5: split for printing (a zip of pieces)
  C('export.stl', 'export', 'bi-box-arrow-up-right', 'export-stl'),
  C('export.3mf', 'export', 'bi-box-arrow-up-right', 'export-3mf'),
  C('export.step', 'export', 'bi-box-arrow-up-right', 'export-step'),
  C('export.step214', 'export', 'bi-box-arrow-up-right', 'export-step214'),
  C('export.step-faceted', 'export', 'bi-box-arrow-up-right', 'export-step-faceted'),
  C('export.step214-faceted', 'export', 'bi-box-arrow-up-right', 'export-step214-faceted'),
  C('export.ifc', 'export', 'bi-building', 'export-ifc'),
  C('export.usd', 'export', 'bi-box-arrow-up-right', 'export-usd'),   // 0.7 XF.8 (session usd)
  C('export.sw-step', 'export', 'bi-box-arrow-up-right', 'export-sw-step'),
  C('export.sw-macro', 'export', 'bi-file-earmark-code', 'export-sw-macro'),
  C('export.sw-back', 'export', 'bi-file-earmark-arrow-down', '[data-sw-back]'),
  C('export.dxf', 'export', 'bi-file-earmark', 'export-dxf'),
  C('export.dxf2000', 'export', 'bi-file-earmark', 'export-dxf2000'),   // DC.125: DXF R2000 of the sketch, the picked face
  C('file.import-dxf', 'file', 'bi-vector-pen', 'import-dxf'),   // DC.125: open a DXF as a sketch
  C('export.nest', 'export', 'bi-grid-3x3', 'export-nest'),
  C('export.sheets', 'export', 'bi-grid-3x3-gap', 'export-sheets'),   // 0.8 SU.1035 4b
  C('export.laser', 'export', 'bi-lightning-charge', 'export-laser'),   // 0.7 SU.772   // 0.6 LC.17 (closing: registry gap)
  C('export.ccx', 'export', 'bi-file-earmark-code', 'export-ccx'),   // 0.8 SU.891: a CalculiX deck of the simulation study
  C('export.frd', 'export', 'bi-file-earmark-arrow-down', 'import-frd'),   // 0.8 SU.891: CalculiX's results back
  C('export.drawing', 'export', 'bi-file-earmark-pdf', 'export-drawing'),
  C('export.bom', 'export', 'bi-list-ol', 'export-bom', { mode: 'assembly' }),
  C('export.robot', 'export', 'bi-robot', 'export-robot', { mode: 'assembly' }),   // ORS4.6

  C('sketch.new', 'sketch', 'bi-pencil-square', 'sketch', { ...D, defKeys: ['S'] }),
  C('sketch.photo', 'sketch', 'bi-image', 'sketch-photo'),   // 0.8 EG.38: Sketch › From a photo…
  C('sketch.magnet', 'sketch', 'bi-magnet', 'sketch-magnet'),   // 0.8 SG.7+: a magnet study of the sketches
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
  C('sketch.extend', 'sketch', 'bi-arrow-up-right', 'tool-extend', SK),
  C('sketch.offset', 'sketch', 'bi-distribute-vertical', 'tool-offset', SK),
  C('sketch.mirror', 'sketch', 'bi-symmetry-vertical', 'tool-mirror', SK),
  C('sketch.polygon', 'sketch', 'bi-hexagon', 'tool-polygon', SK),
  C('sketch.slot', 'sketch', 'bi-capsule', 'tool-slot', SK),
  C('sketch.lpattern', 'sketch', 'bi-grid-3x2-gap', 'tool-lpattern', SK),
  C('sketch.cpattern', 'sketch', 'bi-arrow-clockwise', 'tool-cpattern', SK),
  C('sketch.project', 'sketch', 'bi-box-arrow-in-down', 'tool-project', SK),
  C('sketch.ellipse', 'sketch', 'bi-egg', 'tool-ellipse', SK),   // ORS4.20
  C('sketch.ellipse-arc', 'sketch', 'bi-egg', 'tool-ellipse-arc', { ...SK, label: 'input.cmd.sketch.ellipse_arc' }),   // ids take no underscore; the label key keeps its name
  C('sketch.tangent-arc', 'sketch', 'bi-bezier2', 'tool-tangent-arc', { ...SK, label: 'input.cmd.sketch.tangent_arc' }),
  C('sketch.conic', 'sketch', 'bi-bezier', 'tool-conic', SK),
  C('sketch.ppattern', 'sketch', 'bi-signpost-split', 'tool-ppattern', SK),

  C('feature.extrude', 'features', 'bi-box-arrow-up', 'extrude', D),
  C('feature.cut', 'features', 'bi-box-arrow-in-down', 'cut-extrude', D),
  C('feature.revolve', 'features', 'bi-arrow-repeat', 'revolve', D),
  C('feature.hole', 'features', 'bi-record-circle', 'hole', D),
  C('feature.lpattern', 'features', 'bi-grid-3x2-gap', 'lpattern', D),
  C('feature.cpattern', 'features', 'bi-arrow-clockwise', 'cpattern', D),
  C('feature.mirror', 'features', 'bi-symmetry-vertical', 'mirror', D),
  C('feature.fillet', 'features', 'bi-app', 'fillet', D),
  C('feature.chamfer', 'features', 'bi-hexagon', 'chamfer', D),
  C('feature.shell', 'features', 'bi-box2', 'shell', D),
  C('feature.pick-done', 'features', 'bi-check2-square', 'pick-done', { ws: 'design', mode: 'pick' }),
  C('feature.revolve-cut', 'features', 'bi-arrow-clockwise', 'revolve-cut', D),
  C('feature.plane', 'features', 'bi-square-half', 'plane', D),
  C('feature.axis', 'features', 'bi-arrows-vertical', 'axis', D),
  C('feature.point', 'features', 'bi-crosshair', 'point', D),
  C('feature.sweep', 'features', 'bi-bezier2', 'sweep', D),
  C('feature.loft', 'features', 'bi-layers', 'loft', D),
  C('feature.draft', 'features', 'bi-triangle-half', 'draft', D),
  C('feature.combine', 'features', 'bi-union', 'combine', D),
  C('feature.movebody', 'features', 'bi-arrows-move', 'movebody', D),
  C('feature.scalebody', 'features', 'bi-aspect-ratio', 'scalebody', D),
  C('feature.pathpattern', 'features', 'bi-bezier', 'pathpattern', D),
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
  C('feature.sheetmiter', 'features', 'bi-bounding-box-circles', 'sheetmiter', D),   // ORS4.3
  C('feature.sheethem', 'features', 'bi-arrow-return-left', 'sheethem', D),   // ORS4.3
  C('feature.sheetjog', 'features', 'bi-bar-chart-steps', 'sheetjog', D),   // ORS4.3
  C('feature.sheetbend', 'features', 'bi-slash-lg', 'sheetbend', D),   // ORS4.3
  C('feature.sheetcorner', 'features', 'bi-border-outer', 'sheetcorner', D),   // ORS4.3
  C('feature.sheetconvert', 'features', 'bi-arrow-left-right', 'sheetconvert', D),   // ORS4.3

  C('drawing.open', 'drawing', 'bi-easel', 'drawing', D),
  C('drawing.datum', 'drawing', 'bi-triangle', 'dr-datum', { ws: 'design', mode: 'drawing' }),
  C('drawing.fcf', 'drawing', 'bi-border-outer', 'dr-fcf', { ws: 'design', mode: 'drawing' }),
  C('drawing.finish', 'drawing', 'bi-check2', 'dr-finish', { ws: 'design', mode: 'drawing' }),
  C('drawing.detail', 'drawing', 'bi-zoom-in', 'dr-detail', { ws: 'design', mode: 'drawing' }),
  // ORS4.12: sheets and views
  C('drawing.section', 'drawing', 'bi-layout-split', 'dr-section', { ws: 'design', mode: 'drawing' }),
  C('drawing.section-aligned', 'drawing', 'bi-chevron-compact-down', 'dr-asection', { ws: 'design', mode: 'drawing' }),
  C('drawing.auxiliary', 'drawing', 'bi-arrow-up-right-square', 'dr-aux', { ws: 'design', mode: 'drawing' }),
  C('drawing.breakout', 'drawing', 'bi-circle-half', 'dr-breakout', { ws: 'design', mode: 'drawing' }),
  C('drawing.break', 'drawing', 'bi-arrows-collapse-vertical', 'dr-break', { ws: 'design', mode: 'drawing' }),
  C('drawing.flat', 'drawing', 'bi-bounding-box-circles', 'dr-flat', { ws: 'design', mode: 'drawing' }),
  C('drawing.add-sheet', 'drawing', 'bi-file-earmark-plus', 'dr-addsheet', { ws: 'design', mode: 'drawing' }),
  // ORS4.11 dimensions and marks, ORS4.15 following the part
  ...[['dimension', 'rulers', 'dim'], ['dimension-level', 'arrows', 'dimh'], ['dimension-upright', 'arrows-vertical', 'dimv'], ['dimension-aligned', 'arrows-angle-expand', 'dimaligned'], ['dimension-angle', 'chevron-left', 'dimangle'],
    ['dimension-radius', 'record-circle', 'dimradius'], ['dimension-diameter', 'slash-circle', 'dimdiameter'], ['dimension-chain', 'link-45deg', 'dimchain'], ['dimension-baseline', 'bar-chart-steps', 'dimbaseline'],
    ['hole-callout', 'chat-left-text', 'callout'], ['center-mark', 'plus-circle', 'centremark'], ['center-line', 'distribute-horizontal', 'centreline'], ['part-dimensions', 'box-arrow-in-down', 'modeldims'],
    ['all-hole-callouts', 'chat-square-dots', 'autocallouts'], ['all-center-marks', 'plus-square-dotted', 'automarks'], ['tidy-dimensions', 'align-bottom', 'tidy'],
    ['check', 'clipboard-check', 'checkdrawing'], ['update', 'arrow-repeat', 'updatedrawing'], ['replace-model', 'arrow-left-right', 'replacemodel']].map(([id, icon, cmd]) => C('drawing.' + id, 'drawing', 'bi-' + icon, 'dr-' + cmd, { ws: 'design', mode: 'drawing' })),
  // ORS4.13 notes, tables, hatch, pictures, free lines, welding symbols, copy and align; ORS4.14 revision tags, balloons, parts list
  ...[['note', 'card-text', 'note'], ['leader-note', 'chat-left-text', 'leader'], ['weld', 'flag', 'weld'], ['table', 'table', 'table'], ['hatch', 'paint-bucket', 'hatch'], ['hatch-outline', 'pentagon', 'hatchpoly'], ['picture', 'image', 'picture'],
    ['line', 'slash-lg', 'line'], ['polyline', 'bezier2', 'polyline'], ['rectangle', 'square', 'rect'], ['circle', 'circle', 'circle'], ['revision-tag', 'triangle', 'revtag'], ['issue-revision', 'check2-square', 'issuerev'],
    ['balloon', '1-circle', 'balloon'], ['auto-balloon', 'diagram-3', 'autoballoon'], ['parts-list', 'list-ol', 'partslist'], ['parts-list-csv', 'filetype-csv', 'partscsv'],
    ['copy-symbols', 'copy', 'copy'], ['paste-symbols', 'clipboard', 'paste'], ['duplicate-symbols', 'files', 'duplicate'],
    ['align-left', 'align-start', 'align-left'], ['align-middle-upright', 'align-center', 'align-hcenter'], ['align-right', 'align-end', 'align-right'], ['align-top', 'align-top', 'align-top'], ['align-middle-level', 'align-middle', 'align-vcenter'], ['align-bottom', 'align-bottom', 'align-bottom'],
    ['space-across', 'distribute-horizontal', 'align-hspace'], ['space-up', 'distribute-vertical', 'align-vspace']].map(([id, icon, cmd]) => C('drawing.' + id, 'drawing', 'bi-' + icon, 'dr-' + cmd, { ws: 'design', mode: 'drawing' })),
  C('drawing.pdf', 'drawing', 'bi-file-earmark-pdf', 'dr-pdf', { ws: 'design', mode: 'drawing' }),
  C('drawing.back', 'drawing', 'bi-box-arrow-left', 'dr-back', { ws: 'design', mode: 'drawing' }),

  C('asm.new', 'assembly', 'bi-boxes', 'asm-new', D),
  C('asm.back', 'assembly', 'bi-box-arrow-in-left', 'asm-back', D),
  C('asm.insert-copy', 'assembly', 'bi-plus-square', 'asm-insert-copy', { ws: 'design', mode: 'assembly' }),
  C('asm.insert-file', 'assembly', 'bi-box-arrow-in-down', 'asm-insert-file', { ws: 'design', mode: 'assembly' }),
  C('asm.joint', 'assembly', 'bi-link-45deg', 'asm-joint', { ws: 'design', mode: 'assembly' }),
  C('asm.insert-sub', 'assembly', 'bi-diagram-3', 'asm-insert-sub', { ws: 'design', mode: 'assembly' }),   // ORS4.4
  C('asm.couple', 'assembly', 'bi-gear', 'asm-couple', { ws: 'design', mode: 'assembly' }),   // ORS4.4
  C('asm.fasten', 'assembly', 'bi-nut', 'asm-fasten', { ws: 'design', mode: 'assembly' }),   // ORS4.16
  C('asm.check', 'assembly', 'bi-exclamation-diamond', 'asm-check', { ws: 'design', mode: 'assembly' }),
  C('asm.stackup', 'assembly', 'bi-rulers', 'asm-stackup', { ws: 'design', mode: 'assembly' }),   // 0.6 LC.18
  C('asm.motion', 'assembly', 'bi-speedometer2', 'asm-motion', { ws: 'design', mode: 'assembly' }),   // 0.8 EG.7
  C('asm.contact', 'assembly', 'bi-layers-half', 'asm-contact', { ws: 'design', mode: 'assembly' }),   // 0.8 SU.891
  C('asm.edit', 'assembly', 'bi-pencil', 'asm-edit', { ws: 'design', mode: 'assembly' }),
  C('asm.close', 'assembly', 'bi-x-square', 'asm-close', { ws: 'design', mode: 'assembly' }),

  C('form.box', 'form', 'bi-box', 'form-box', { ws: 'form' }),
  C('form.sphere', 'form', 'bi-circle', 'form-sphere', { ws: 'form' }),
  C('form.plane', 'form', 'bi-square', 'form-plane', { ws: 'form' }),
  C('form.edit', 'form', 'bi-arrows-move', 'form-edit', { ws: 'form' }),
  C('form.extrude', 'form', 'bi-box-arrow-up', 'form-extrude', { ws: 'form' }),
  C('form.loop', 'form', 'bi-distribute-horizontal', 'form-loop', { ws: 'form' }),
  C('form.crease', 'form', 'bi-slash-lg', 'form-crease', { ws: 'form' }),
  C('form.display', 'form', 'bi-eye', 'form-display', { ws: 'form' }),
  C('form.finish', 'form', 'bi-check2-circle', 'form-finish', { ws: 'form' }),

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
  C('cam.chamfer', 'manufacture', 'bi-triangle', 'manufacture-chamfer', { ws: 'manufacture' }),
  C('cam.parallel', 'manufacture', 'bi-list-nested', 'manufacture-parallel', { ws: 'manufacture' }),
  C('cam.scallop', 'manufacture', 'bi-water', 'manufacture-scallop', { ws: 'manufacture' }),
  C('cam.more', 'manufacture', 'bi-three-dots', 'manufacture-more', { ws: 'manufacture' }),
  C('cam.simulate', 'manufacture', 'bi-play-circle', 'manufacture-simulate', { ws: 'manufacture' }),
  C('cam.post', 'manufacture', 'bi-file-earmark-code', 'manufacture-post', { ws: 'manufacture' }),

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
  C('illustrate.rendered', 'illustrate', 'bi-images', '[data-il-tool="rendered"]', { ws: 'illustrate' }),   // 0.12 ORS4.21: the Annotate panel's button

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

  C('view.fit', 'view', 'bi-arrows-fullscreen', 'view-fit', { defKeys: ['F'] }),
  C('view.normal', 'view', 'bi-bullseye', 'view-normal'),
  C('view.problems', 'view', 'bi-exclamation-triangle', '[data-problems-open]', { defKeys: ['Ctrl+Shift+M'], keyOnly: true, optional: true }),   // 0.8 CE.6: the shell's Problems panel (rebindable)
  C('view.measure', 'view', 'bi-rulers', 'view-measure', { defKeys: ['M'] }),
  C('view.mass', 'view', 'bi-speedometer2', 'view-mass'),
  C('view.frame-check', 'view', 'bi-bounding-box', 'view-frame-check'),   // 0.11 SU.1811: Check this frame
  C('view.section', 'view', 'bi-scissors', 'view-section', { defKeys: ['X'] }),
  C('view.draft', 'view', 'bi-triangle-half', 'view-draft'),
  C('view.light', 'view', 'bi-boxes', 'view-light', { optional: true }),   // the Views menu's Lightweight display toggle: assemblies only
  C('view.zebra', 'view', 'bi-distribute-horizontal', 'view-zebra'),
  C('view.curvature', 'view', 'bi-bezier', 'view-curvature'),
  C('view.planes', 'view', 'bi-layers', 'view-planes'),   // 0.6 PU (base planes on/off)
  C('view.iso', 'view', 'bi-box', 'view-iso'),
  C('view.front', 'view', 'bi-square', 'view-front'),
  C('view.back', 'view', 'bi-square', 'view-back'),
  C('view.top', 'view', 'bi-square', 'view-top'),
  C('view.bottom', 'view', 'bi-square', 'view-bottom'),
  C('view.right', 'view', 'bi-square', 'view-right'),
  C('view.left', 'view', 'bi-square', 'view-left'),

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

const FILE_MENU = ['file.new', 'file.open', 'file.open-many-step', 'file.import-dxf', 'file.save', 'file.save-older', 'file.close', 'file.std-part', 'file.documents', '-', ...ids('export.'), '-', 'app.settings', 'app.palette', 'app.help', 'app.about'];   // cmp-integration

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
        ['sketch', ['sketch.new', 'sketch.photo', 'sketch.magnet']],   // 0.7 WS.14: a part starts from a sketch, so the first tab starts one too (0.8 EG.38: or from a photo)
        ['boss', [LG('feature.extrude'), ...SM('feature.revolve', 'feature.sweep', 'feature.loft')], { more: ['feature.rib', 'feature.thread', 'feature.member', 'feature.generated'] }],   // generated: 0.8 CE.3 (round 3: reachable in the ribbon)
        ['cutting', [LG('feature.cut'), ...SM('feature.revolve-cut', 'feature.hole')]],
        ['dress', [LG('feature.fillet'), ...SM('feature.chamfer', 'feature.shell', 'feature.draft')], { more: ['feature.pick-done'] }],
        ['pattern', ['feature.lpattern', 'feature.cpattern', 'feature.mirror', 'feature.pathpattern']],
        ['reference', ['feature.plane', 'feature.axis', 'feature.point']],
        ['bodies', ['feature.combine', 'feature.movebody', 'feature.scalebody']],
      ]),
      rtab('sketch', [
        ['sketch', ['sketch.new', 'sketch.exit', 'sketch.dimension', 'sketch.construction']],
        ['entities', [LG('sketch.line'), ...SM('sketch.rect', 'sketch.circle'), { split: ['sketch.arc', 'sketch.arc-3p', 'sketch.arc-sce', 'sketch.arc-sca', 'sketch.arc-scl', 'sketch.arc-sea', 'sketch.arc-sed', 'sketch.arc-ser', 'sketch.arc-cse', 'sketch.arc-csa', 'sketch.arc-csl', 'sketch.arc-con'], size: 'sm' }], { more: ['sketch.centerline', 'sketch.polygon', 'sketch.slot', 'sketch.point', 'sketch.spline', 'sketch.cspline', 'sketch.ellipse', 'sketch.ellipse-arc', 'sketch.tangent-arc', 'sketch.conic'] }],
        ['sketchedit', ['sketch.trim', 'sketch.extend', 'sketch.offset', 'sketch.fillet', 'sketch.mirror', 'sketch.lpattern', 'sketch.cpattern', 'sketch.ppattern', 'sketch.project']],
      ]),
      rtab('surfaces', [['surfaces', ['feature.patch', 'feature.surfloft', 'feature.gordon', 'feature.stitch', 'feature.thicken', 'feature.offsetsurf', 'feature.extendsurf', 'feature.trimsurf']], ['sheetmetal', ['feature.sheetbase', 'feature.sheetflange', 'feature.sheetcontour', 'feature.sheetmiter', 'feature.sheethem', 'feature.sheetjog', 'feature.sheetbend', 'feature.sheetcorner', 'feature.sheetconvert']]]),
      rtab('evaluate', [['measure', ['view.measure', 'view.mass', 'view.frame-check']], ['inspect', ['view.section', 'view.draft', 'view.zebra', 'view.curvature', 'view.planes']]]),
      rtab('drawing', [['drawing', ['drawing.open', 'drawing.back', 'drawing.pdf']], ['annotation', ['drawing.datum', 'drawing.fcf', 'drawing.finish', 'drawing.detail']],
        ['dimensions', ['drawing.dimension', 'drawing.dimension-level', 'drawing.dimension-upright', 'drawing.dimension-aligned', 'drawing.dimension-angle', 'drawing.dimension-radius', 'drawing.dimension-diameter', 'drawing.dimension-chain', 'drawing.dimension-baseline', 'drawing.hole-callout', 'drawing.center-mark', 'drawing.center-line', 'drawing.part-dimensions', 'drawing.all-hole-callouts', 'drawing.all-center-marks', 'drawing.tidy-dimensions']], ['follow', ['drawing.check', 'drawing.update', 'drawing.replace-model']],
        ['views', ['drawing.section', 'drawing.section-aligned', 'drawing.auxiliary', 'drawing.breakout', 'drawing.break', 'drawing.flat', 'drawing.add-sheet']],   // ORS4.11, ORS4.15; views: ORS4.12's, which this style lacked
        ['sheetadd', ['drawing.note', 'drawing.leader-note', 'drawing.weld', 'drawing.table', 'drawing.hatch', 'drawing.hatch-outline', 'drawing.picture', 'drawing.line', 'drawing.polyline', 'drawing.rectangle', 'drawing.circle']],   // ORS4.13
        ['sheetrev', ['drawing.revision-tag', 'drawing.issue-revision', 'drawing.balloon', 'drawing.auto-balloon', 'drawing.parts-list', 'drawing.parts-list-csv']],   // ORS4.14
        ['sheetedit', ['drawing.copy-symbols', 'drawing.paste-symbols', 'drawing.duplicate-symbols', 'drawing.align-left', 'drawing.align-middle-upright', 'drawing.align-right', 'drawing.align-top', 'drawing.align-middle-level', 'drawing.align-bottom', 'drawing.space-across', 'drawing.space-up']]]),
      rtab('assembly', [['assembly', ['asm.new', 'asm.back', 'asm.close']], ['components', ['asm.insert-copy', 'asm.insert-file', 'asm.insert-sub', 'asm.edit']], ['mates', ['asm.joint', 'asm.couple', 'asm.fasten', 'asm.check', 'asm.stackup', 'asm.motion', 'asm.contact']]]),
      rtab('studies', [['workspaces', ids('ws.')], ['simulation', ids('sim.')], ['generative', ids('gen.')], ['manufacture', ids('cam.')], ['form', ids('form.')], ['script', ids('script.')]]),
      // 0.7 WS.14: the Illustrate workspace as a tab of its own (its tools switch to Illustrate first; the layouts open this tab there)
      rtab('illustrate', [['manual', ['illustrate.new', 'illustrate.open', 'illustrate.save']], ['ilviews', ['illustrate.view-add', 'illustrate.view-update']],
        ['ilshow', ['illustrate.hide', 'illustrate.ghost', 'illustrate.isolate', 'illustrate.show-all']], ['ilout', ['illustrate.export', 'illustrate.rendered']], ['workspaces', ['ws.design']]]),
      rtab('render', [['rendershot', ['render.picture', 'render.turntable', 'render.settings', 'render.stop']], ['workspaces', ['ws.design']]]),   // 0.12 ORS4.21
      rtab('view', [['orient', ['view.fit', 'view.normal', 'view.iso', 'view.front', 'view.back', 'view.top', 'view.bottom', 'view.right', 'view.left']], ['clipboard', [LG('edit.paste'), ...SM('edit.cut', 'edit.copy', 'edit.delete')], { more: ['edit.paste-in-place', 'edit.duplicate', 'edit.select-all', 'edit.select-none'] }]]),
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
      if (c.wsSwitch) {
        const o = sw && [...sw.options].find((x) => x.value === c.wsSwitch);
        if (!o) return t('shell.input.why.nothere');
        return o.disabled ? (o.title || t('shell.input.why.off')) : '';
      }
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
      return plain && !!p && (p.mode !== 'model' || p.workspace !== 'design');
    },
    mouse: (mm) => setMouse(mm),
  };
}
