/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part.js — the part document: an ordered feature history (DOM-free). Saved as JSON
 * (`<name>.partcraft.json`, format 'partcraft', version 1). Geometry is never stored: kernel.js
 * rebuilds the solid from the history every time.
 *
 *   part = { format, version, name, units:'mm', resolution, seq, rollback, features: [feature] }
 *   rollback: null (build everything) or the number of features built (0 … features.length)
 *
 * Features (each { id, type, name, suppressed? }):
 *   sketch   { plane: PlaneRef, sketch }                                     (sketch.js data)
 *   extrude  { sketch, op:'add'|'cut', end:'blind'|'mid'|'through', depth, reverse }
 *   revolve  { sketch, op, axis: lineId|null (null = first construction line), angle (degrees), end?: 'face'|'plane'|'point' (revolve-end.js),
 *              upto?: PlaneRef, vertex?: PointRef, reverse?: true }
 *   hole     { sketch, kind:'simple'|'cbore', d, depth, through, cboreD, cboreDepth, reverse }   at the sketch's points
 *   lpattern { seeds:[featureId], dir: DirRef, count, spacing, reverse }
 *   cpattern { seeds:[featureId], axis: DirRef, count, angle, reverse }  (360 = equal spacing all round)
 *   cpattern may carry rings, ringSpacing, ringCount (0.16 MW.1107, pattern-extent.js)
 *   lpattern and cpattern may carry layers, layerSpacing; lpattern also layerDir (0.16 MW.1020, pattern-extent.js)
 *   lpattern may carry both, countBack, extent, length, upto, vertex, gap (and the same with 2) (0.14 MW.171, pattern-extent.js)
 *   both may carry skip:[n] (0.13 MW.5, pattern-skip.js; written only when used, file version 3): the copy numbers left out
 *   mirror   { seeds:[featureId] | 'body', plane: PlaneRef }
 *   fillet   { edges: [EdgeRef], r }          (exact kernel only) constant-radius round; by:'width', w sizes it by width (version 9)
 *   chamfer  { edges: [EdgeRef], d }          (exact kernel only) equal-distance chamfer
 *   shell    { faces: [FaceRef], t, outward } (exact kernel only) hollow the body, the picked faces open
 *   import   { file, step, up:'z'|'y' }       (exact kernel only) a solid read from STEP text (kept in the file)
 *            { file, mesh, units, up, op, report }   (0.7 D7.49, version 5; the mesh kernel) a body from an STL / OBJ / 3MF mesh:
 *            mesh = meshimport.js encodeMesh (repaired, in the file's units and axes), units = UNITS key, op 'add'|'cut'|'intersect',
 *            (0.9.1: mesh.s / mesh.f = the exact round surfaces a STEP file gave and each triangle's, optional)
 *            report = what the import repaired and what stayed open (meshimport.js readReport)
 *            (0.12, optional: names and colours an add-on's STEP reader gave, in mesh order: solids = [{ name, colour?: '#rrggbb', tris }] (Σ tris = mesh.nt), body ids
 *            f<n>, f<n>:2 … as bodies.js names them; fcol = { p: ['#rrggbb'], r: [count, paletteIndex | -1, …] } a face colour per triangle, over the body's colour)
 *   generated { script: { lang, text }, inputs, op, up, gen, mesh, report, ran, sheet, log }   (0.8 CE.3, version 6; generated.js) a body a
 *            script made, kept like a body from a mesh; the file never needs the script to run to open, rebuild or print
 *   addonfeature { addon, kind, v, label, addonName, by, inputs, sketch?, stamp?, out?, fail? }   (0.12 ORS4.18, version 7; addon-features.js)
 *            a feature type an add-on registered; out = the plain solids it built, so the part builds without the add-on
 *   EdgeRef:  { faces: [faceName, faceName], at: [x,y,z] }   the edge between two named faces (brep.js), nearest `at`
 *   FaceRef:  { name: faceName, at: [x,y,z] }
 *
 *   drawing (optional): { section: null | { of:'front'|'top'|'right', at? }, detail: null | { of, at:[u,v], r, scale },
 *            notes: [gdt.js annotations], sheet?: SHEET_KEYS (absent = A3), title?: { TITLE_FIELDS }, revisions?: [{ rev, desc,
 *            date, by }] }   the drawing sheet's extra views, GD&T / surface-finish notes, size, title block, revisions (0.4)
 *   material (optional, 0.4): { name, density g/cm³ } (bom.js readMaterial) — the title block's material, mass properties
 *   props (optional, 0.14 MW.146; absent when empty; no version bump: an older reader ignores it): { fields: [{ id, name, kind, choices?, value, stale? }] } — a person's own properties (part-props.js)
 *   studies (optional, version 3): { form?, simulation?, generative?, manufacture?, … }   per-workspace data; each key is
 *            read by the reader its workspace registered (registerStudyReader); a key nobody reads is refused.
 *            A file says version 3 only when it carries studies (fileVersion), so other parts stay version 2.
 *   params (optional, version 3; absent when empty): { vars:[{name, expr, note?}], links:[{target, expr}] } — global
 *            variables and equations (params.js); link targets are params-part.js keys "<featureId>.<field>" (f3.depth)
 *            and "<sketchFeatureId>.<constraintId>" (f1.k7). readPart checks it after the features (an equation on a
 *            number the file lacks is refused). Driven numbers keep their last resolved value in the features, so a
 *            reader that ignores params builds the same part.
 *   expects (optional, 0.13 MW.52; no version bump: an older reader ignores it): [{ id, kind, op, value | expr, value2 | expr2, tol?, note? }] — conditions on the built solid (expect.js); written only when not empty
 *   bimLink (optional, 0.10 SU.1814; cc-partlink readRef): { link, globalId, name, ifcClass, file, hash, rev } — this part IS a BIM element sent from BimCraft;
 *            Save back to BimCraft sends its shape home as an update. The element's geometry and its surroundings are not in the file. A reader that
 *            ignores the key opens the part as any other.
 *   rules (optional, 0.14 MW.145; no version bump: it changes no geometry by itself, so an older reader ignores it): which
 *            values and combinations are allowed (config-rules.js); written only when not empty
 *   deleted (optional, 0.14 MW.295): [{ id, at, items: [{ f, after, index }] }] — the Deleted items list, the last 50 deletions (deleted-items.js); no file version
 *   printFindings (optional, 0.14 MW.239, version 33): { height, items: [{ kind, z, … }] } — what the layer-by-layer print check found, kept at the person's wish (print-layers.js)
 *   filaments (optional, 0.15 MW.796, version 109; absent when empty): { '#rrggbb': 1…32 } — the filament number of each color in a 3MF (filament-keep.js)
 *   printChoice (optional, 0.14 MW.369; no version bump): { printer, nozzle, material, bodies: {id: material} } — the printer, nozzle and print material the part is meant for, values copied (print-lists.js)
 *   wallRule (optional, ORS4.29; no version bump: an older reader ignores it): { wall?, draft?, clearance?, ribShare? } — typed starting values (wall-rule.js); shell, draft, lipgroove and hardware features may carry followWall: true
 *   symmetryCheck (optional, 0.15 MW.729; no version bump: it changes no geometry): { plane: 'yz' | 'xy' | 'zx' | { ref } | { face } | { o, n }, tol } — the last Symmetry check (analysis-symmetry.js)
 *   printClearance (optional, 0.14 MW.176; no version bump): mm per side, 0 to 2; threads with followClearance take it (threads.js)
 *            hole { followHole: true, holeGap } (0.14 MW.552, version 50 only when holeGap > 0): every diameter is built larger by 2 holeGap; d etc. stay the drawn sizes
 *   measureUnits (optional, 0.14 MW.256; no version bump: it changes nothing but Measure's words): { unit, style?, step? } (drawing-units.js)
 *   sizeUnits (optional, 0.14 MW.358; no version bump: it changes no geometry): { unit: 'in' | 'ftin', style?, step? } — the unit the size boxes, sketch dimensions and parameter list show and take; absent = millimeters (part-units.js)
 *   webPage (optional, 0.14 MW.157; no version bump: an older reader ignores it): the last choices of Save as a web page (web-page-keep.js)
 *   paramSweep (optional, 0.14 MW.263; no version bump): the last parameter sweep's settings (param-sweep-keep.js)
 *   configs (optional, version 3; 0.4 P18): { rows: [{ name, values: { <parameter>: number } }], active } — configurations
 *            (configs.js): named rows of driving-parameter values; the part as saved is built with its current parameters.
 *            0.6 LC.14: a row may carry `off: [feature id]` (features it turns off); a file with any such row is version 4,
 *            so a 0.5 PartCraft refuses it by its version instead of dropping the rows' features silently.
 *
 *   PlaneRef: { kind:'base', name:'front'|'top'|'right' }
 *           | { kind:'face', feature, face:'start'|'end'|'side', entity? }   follows the feature when it changes
 *           | { kind:'face', feature, face:'named', name }                   any named face of the exact kernel (brep.js)
 *           | { kind:'face', feature, face:'flat', entity }                  a flat face of an imported mesh (its plane's number, D7.49)
 *           | { kind:'fixed', o:[x,y,z], n:[x,y,z] }                          a plane that stays where it was picked
 *   DirRef:   { kind:'world', axis:'x'|'y'|'z' } | { kind:'line', sketch, entity } | { kind:'axis', feature } (a revolve's axis)
 *           | { kind:'fixed', o:[x,y,z], d:[x,y,z] }                          an edge picked on the model
 *   Design features (design-features.js, 2026-10-11): plane / axis / point (reference geometry), sweep, loft, draft, the new
 *   extrude / hole / chamfer / fillet options, PointRef, and PlaneRef / DirRef { kind:'ref', feature }. A file using any
 *   of them says version 3 (fileVersion), so a version-2 PartCraft refuses it by its version instead of by a feature.
 *   Freeform features (surface.js, 2026-10-11): form (a form.js cage), patch, surfloft, stitch, thicken, offsetsurf,
 *   extendsurf, trimsurf, gordon (curve network, gordon.js) — surface bodies live under the id of the feature that made
 *   them; also version 3.
 *   Structural members (weldment.js, 0.7 D7.50; version 5): member { segs: [{ sketch, line }], section, rotate, anchor, corner,
 *   caps, gussets, jointPlates } — steel sections along sketch lines, built by the mesh kernel (joint plates: joint-plate.js, version 159).
 *   Body tools (bodies.js, 2026-10-11): combine, movebody, scalebody, pathpattern, slidepocket, body copies in l/cpattern (`bodies`),
 *   extrude / revolve op intersect | new; body ids follow brep-bodies.js trackBodies. Also version 3.
 *   bodyInfo (optional, version 3; 0.4): { <body id>: { name?, hidden?, opacity?, nopick?, wire?, ref?, shapeLocked?, material? } } — bodies renamed, hidden or shown otherwise in the view, or shape-locked (bodies.js)
 *            (bodies.js readBodyInfo; display only, but for `material`, 0.15 MW.798: body-material.js weighs the body with it).
 *   addonBodies (optional, 0.8 DC.117; no version bump — an older PartCraft opens the part without them): { <add-on id>: { <group>: { name,
 *            bodies: [{ name, color, box | mesh, opacity?, at?, rotY? }] } } } — display bodies an add-on placed in the viewport
 *            (addons/addon-bodies.js readAddonBodies; never part of the solid).
 *   addonData (optional, 0.12 EC.22; no version bump): { <add-on id>: <one JSON object> } — an add-on's own data kept in the part file
 *            (addons/addon-data.js readAddonData: bounded, otherwise kept as written; api.file; never part of the solid).
 */
import { adoptPartSizes, usedSizes } from './thread-sizes.js';   // 0.14 MW.508
import { adoptPartForms, usedForms } from './sheet-forms-own.js';   // 0.16: forms of your own the part's sheet shapes use
import { cleanStock } from './nest/nest-stock.js';
import { cleanJob } from './laser/laser-model.js';
import { newSketch, readSketch, byId as sketchEntity } from './sketch.js';
import { readImported } from './history-imported.js';
import { cleanPmi } from './part-pmi.js';   // 0.16 MW.952
import { readReportObject } from './open-report.js';   // 0.14 MW.391
import { usesPlaneSym } from './form.js';   // 0.15 MW.666
import { cleanFontFiles, fontFilesToSave } from './text-font-file.js';   // 0.15 MW.708
import { usesTextSpacing, usesTextFonts, usesTextFiles } from './sketch-text.js';   // 0.14 MW.550
import { readColor } from './sketch-color.js';
import { readNotes } from './gdt.js';
import { readViewSet, usesViewSet, usesStepsFacesWindows, usesSheetControls, readDetailRegion, usesDetailShapes, usesFreeViews, usesEdgeSymbol, usesSheetCopyGrid, usesViewNames, usesTypedScale, usesShadedViews, usesFlatDims } from './drawing-model.js';
import { isPaperKey } from './drawing-papers.js';   // MW.654
import { readRevTable } from './drawing-revtable.js';   // 0.16 MW.1016
import { drawingUsesUnits, drawingUsesMetric, drawingUsesFeetOwn, readUnits, readOwnUnit } from './drawing-units.js';
import { readGrid } from './sketch-grid.js';   // 0.15 MW.620   // 0.14 MW.256: a drawing and Measure in inches
import { usesBoltCircle } from './drawing-dim-store.js';   // 0.14 MW.165
import { usesLineage, restoreLines } from './lineage.js';   // MW.946
import { DESIGN_LABELS, DESIGN_BASE, DESIGN_EXACT_ONLY, DESIGN_DEFAULTS, designDeps, readDesign, readStart, readRevolveEnd, usesDesign, usesFilletWidth, usesFullRound, usesCornerChamfer, usesScrewKinds, HOLE_KINDS, makeReaders, readThin, usesThin, usesTwist, usesPipe, usesExtrudeDir, usesExtrudeDirTaken, usesSweepHelix, usesSweepCurve } from './design-features.js';
import { revolveEndUsed } from './revolve-end.js';   // 0.15 MW.652
import { usesFillSurfaces } from './fill-surfaces.js';   // 0.15
import { BODY_LABELS, BODY_BASE, BODY_EXACT_ONLY, BODY_DEFAULTS, bodiesDeps, readBodies, usesBodies, usesBoundaryFill, usesSeparate, usesSplit, usesSplitPieces, usesSplitOffset, usesSplitDepth, usesMoveFrames, usesPathLength, usesPathChord, readBodyInfo, bodyFeatures, usesReferenceBodies, usesKeepRemoved, usesShapeLock, usesSlidePocket, usesBodyMaterial, usesWeld, usesWeldStitch, usesOffsetBody, usesCombineOpts } from './bodies.js';
import { SURFACE_LABELS, SURFACE_BASE, SURFACE_EXACT_ONLY, SURFACE_DEFAULTS, surfaceDeps, readSurface, usesSurface } from './surface.js';
import { usesRebend } from './sheetmetal.js';
import { SHEET_LABELS, SHEET_BASE, SHEET_EXACT_ONLY, SHEET_DEFAULTS, sheetDeps, readSheet, usesSheetMetal, usesSheetNewer, usesSheetJoin, usesSheetForm, usesSheetOwnBend, usesFlangeUpTo, usesSlitRelief, usesFlangeSegments, usesFlangeProfile } from './sheetmetal.js';
import { readPartParams, hasMoveLinks } from './params-part.js';
import { readGroups } from './params-groups.js';   // 0.15 MW.673
import { NOZZLE } from './params.js';
import { cleanChoice } from './print-lists.js';   // 0.14 MW.369
import { ChunkHistory, chunkJournal } from './history/index.js';   // 0.10 PERF.21 / PERF.24
import { openBlock, takeNumber, savedCounter, narrowIds, idNumber, maxOf, OLD_LIMIT_9, FILE_IDS } from './history/ids.js';   // 0.11 DC.27: each session's feature ids from its own random tag
import { readRef as readBimLink } from './partlink/index.js';   // 0.10 SU.1814: the link to a BIM element
import { readConfigs } from './configs.js';
import { readRules } from './config-rules.js';
import { RIB_LABELS, RIB_BASE, RIB_EXACT_ONLY, RIB_DEFAULTS, readRib, usesRib } from './rib.js';
import { THREAD_LABELS, THREAD_BASE, THREAD_DEFAULTS, readThread, readHoleThread, usesThread, usesInchThread, usesPipeThread, usesTaperThread, usesShapedThread, usesThreadRelief, usesPhotoThread, syncClearance, goodPrintClearance, readHoleGap, usesHoleGap } from './threads.js';
import { readFar, usesFarSide } from './hole-far.js';   // 0.14 MW.189
import { usesPointPattern } from './pattern-points.js';   // 0.14 MW.540
import { usesPatternValues, cleanValues } from './pattern-values.js';   // 0.15 MW.783
import { usesPatternSkip, usesPathSkip, usesPattern2, cleanSkip } from './pattern-skip.js';   // 0.13 MW.5: skip single copies of a pattern
import { usesPatternExtent, readPatternExtent, usesPatternLayers, readPatternLayers, usesPatternRings, readPatternRings } from './pattern-extent.js';   // 0.14 MW.171: both sides, up to a face or a point
import { cleanWhen } from './build-when.js';   // 0.14 MW.227
import { usesJoinedPath } from './path-joined.js';   // 0.15
import { usesGridPattern } from './sketch-link.js';   // 0.15
import { cleanExpects } from './expect.js';   // 0.13 MW.52: what the part must stay true to (no file version: an older reader ignores the key)
import { readCodePart, readTemplates } from './code-template.js';   // 0.14 MW.454
import { readBlocks, readInstances, usesBlockParts } from './sketch-block.js';   // 0.14 MW.334
import { readWallRule, startFromRule, FOLLOW_TYPES } from './wall-rule.js';   // ORS4.29: the part's Wall rule (no file version: an older reader ignores the key)
import { cleanSymmetry } from './analysis-symmetry.js';   // 0.15 MW.729
import { readProps } from './part-props.js';   // 0.14 MW.146: a person's own properties (no file version but for a worked-out one, MW.1021)
import { cleanConnectors } from './connectors.js';   // 0.14 MW.370: connectors on the part (no file version: an older reader ignores the key)
import { usesSpots, sketchSpotDeps } from './named-spots.js';   // 0.14 MW.270: named spots (file version 36)
import { cleanPins } from './ask-pins.js';   // 0.15 MW.604 (not ask-selection.js: that imports brep.js, which imports part.js)
import { cleanNotes } from './part-notes.js';   // 0.13 MW.65: numbered notes pinned to the part (no file version: an older reader ignores the key)
import { cleanFilaments } from './filament-keep.js';   // 0.15 MW.796
import { cleanFaceColors } from './face-colors.js';   // 0.15 MW.746: a color on single faces (no file version: an older reader ignores the key)
import { cleanDecals } from './decals-pc.js';   // 0.14 MW.333: logo and label pictures on faces (no file version: an older reader ignores the key)
import { cleanAnnotations } from './part-annotations.js';   // 0.14 MW.405: datum flags and tolerance frames on the part (no file version: an older reader ignores the key)
import { cleanSets as cleanMakeRules } from './make-rules.js';   // 0.14 MW.361: named rule sets of Check for machining / molding
import { cleanChecks, rebaseChecks } from './part-checks.js';   // 0.14 MW.397: checks an assistant records (no file version: an older reader ignores the keys)
import { usesInchOrTaper } from './screw-sizes.js';   // 0.14 MW.340
import { usesRivetNut } from './rivet-nut.js';   // 0.15 MW.734
import { clean as cleanAttachments } from './attachments.js';   // 0.15 MW.691
import { record as recordDeleted, clean as cleanDeleted } from './deleted-items.js';   // 0.14 MW.295: the Deleted items list
import { cleanKept } from './print-layers.js';   // 0.14 MW.239: print findings kept with the part
import { cleanWebPage } from './web-page-keep.js';   // 0.14 MW.157 (no file version: an older reader ignores the key)
import { cleanSweep } from './param-sweep-keep.js';   // 0.14 MW.263
import { readComponents, readUse } from './script-components.js';   // 0.16 MW.933
import * as HF from './history-folders.js';   // 0.13 MW.20: folders in the history (no file version: an older reader ignores the key)
import { usesHexMesh } from './hex-version.js';   // 0.13 MW.15: a simulation study on the curved hex mesh
import { HELIX_LABELS, HELIX_BASE, HELIX_DEFAULTS, readHelix, helixDeps, usesHelix, usesCoilEnds } from './helix.js';   // 0.13 MW.2: the Helix curve and the Coil
import { RELIEF_LABELS, RELIEF_BASE, RELIEF_DEFAULTS, readCornerRelief, reliefDeps, usesCornerRelief } from './corner-relief.js';   // 0.13 MW.19: Corner relief
import { CELLGRID_LABELS, CELLGRID_BASE, CELLGRID_DEFAULTS, readCellgrid, usesCellgrid, usesCellgridCounts, usesPerforate, usesCellgridMore } from './cellgrid.js';   // 0.13 MW.27: cell grid
import { LIPGROOVE_LABELS, LIPGROOVE_BASE, LIPGROOVE_DEFAULTS, readLipgroove, usesLipgroove } from './lipgroove.js';   // 0.14 MW.148: lip and groove
import { TABSLOT_LABELS, TABSLOT_BASE, TABSLOT_DEFAULTS, readTabSlot, usesTabSlot, usesFingerJoint } from './tab-slot.js';   // 0.15 MW.753: tab and slot
import { KERFBEND_LABELS, KERFBEND_BASE, KERFBEND_DEFAULTS, readKerfbend, usesKerfbend } from './kerfbend.js';   // 0.14 MW.184: kerf bend
import { CUTTER_LABELS, CUTTER_BASE, CUTTER_DEFAULTS, readCutter, usesCutter } from './cutter.js';   // 0.13 MW.56: cutter from an outline
import { BOXLID_LABELS, BOXLID_BASE, BOXLID_DEFAULTS, readBoxlid, boxlidDeps, usesBoxlid, usesBoxScrew, usesBoxClosure, usesBoxLatch, usesBoxCap, usesBoxCompartments, usesSlideOver, usesBoxLidExtras } from './boxlid.js';   // 0.13 MW.21: box and lid
import { usesHoleShape } from './hole-shape.js';   // 0.15 MW.649
import { usesBumper } from './seatpad.js';   // 0.15 MW.649
import { HARDWARE_LABELS, HARDWARE_BASE, HARDWARE_DEFAULTS, readHardware, hardwareDeps, usesHardware, usesCableParts, usesBearingSpline, usesHardware187, usesHardware459, usesClampPlateSlots, usesBandClip, usesHingeModes, usesSeatpad, usesWallmount, usesFanPlate, usesCornersNutPipes, usesWallStrap, usesSlotsBoxExtras } from './hardware.js';   // 0.13 MW.30: printed hardware
import { usesNfcPocket } from './nfc-pocket.js';   // 0.15 MW.671
import { usesSpring } from './spring.js';   // 0.15 MW.677
import { usesPulley, usesPulleyTeeth, usesBeltDrive } from './pulley.js';   // 0.15 MW.774
import { GEAR_LABELS, GEAR_BASE, GEAR_DEFAULTS, readGear, gearDeps, usesGear, usesGearBore, usesGearMore, usesGearRatchet } from './gear.js';   // 0.13 MW.18: gears
import { DOME_LABELS, DOME_BASE, DOME_DEFAULTS, readDome, usesDome } from './dome.js';   // 0.13 MW.43: dome
import { OUTLINES_LABELS, OUTLINES_BASE, OUTLINES_DEFAULTS, readOutlines, usesOutlines, outlinesDeps } from './outlines.js';   // 0.14 MW.387: Solid from outlines
import { SCALEFACE_LABELS, SCALEFACE_BASE, SCALEFACE_DEFAULTS, readScaleface, usesScaleface } from './scaleface.js';   // 0.14 MW.400: scale face
import { MOVEFACE_LABELS, MOVEFACE_BASE, MOVEFACE_DEFAULTS, readMoveface, usesMoveface } from './moveface.js';   // 0.15 MW.790: move face
import { SPLITFACE_LABELS, SPLITFACE_BASE, SPLITFACE_DEFAULTS, readSplitface, splitfaceDeps, usesSplitface } from './splitface.js';   // 0.15 MW.820: split face
import { DIRECTFACE_LABELS, DIRECTFACE_BASE, DIRECTFACE_DEFAULTS, readDirectface, usesDirectface } from './directface.js';   // 0.15 ORS4.27: offset face, merge faces
import { RESIZEHOLE_LABELS, RESIZEHOLE_BASE, RESIZEHOLE_DEFAULTS, readResizehole, usesResizehole } from './resizehole.js';   // 0.15 MW.811: resize hole or boss
import { DEFORM_LABELS, DEFORM_BASE, DEFORM_DEFAULTS, readDeform, usesDeform, deformDeps } from './deform-body.js';   // 0.14 MW.288: deform
import { QRCODE_LABELS, QRCODE_BASE, QRCODE_DEFAULTS, readQrcode, qrcodeDeps, usesQrcode } from './qrcode.js';   // 0.15 MW.648: a QR code on a face
import { EMBOSS_LABELS, EMBOSS_BASE, EMBOSS_DEFAULTS, readEmboss, usesEmboss } from './emboss.js';   // 0.13 ORS4.26: emboss and engrave
import { KNURL_LABELS, KNURL_BASE, KNURL_DEFAULTS, readKnurl, usesKnurl } from './knurl.js';   // 0.13 MW.18: knurl
import { EDGEPROFILE_LABELS, EDGEPROFILE_BASE, EDGEPROFILE_DEFAULTS, readEdgeprofile, usesEdgeprofile, usesOutwardEdge } from './edgeprofile.js';   // 0.15 MW.335: edge profile
import { SHAPE_LABELS, SHAPE_BASE, SHAPE_DEFAULTS, readShape, shapeDeps, usesShape, usesShape17, usesShape41, usesTubeProfile, usesTubePoly, usesShapeFlare, usesShapeDome } from './shape.js';   // 0.13 MW.17: ready shapes
import { DEFEATURE_LABELS, DEFEATURE_BASE, DEFEATURE_DEFAULTS, usesDefeature } from './defeature-model.js';   // 0.13 MW.14: Defeature
import { HEAL_LABELS, HEAL_BASE, HEAL_DEFAULTS, usesHeal, readHeal } from './heal-model.js';   // 0.16 MW.1086: Heal
import { readMaterial } from './bom.js';
import { readMate, readStdPart } from './mate-read.js';   // ORS4.16
import { decodeMesh, readReport, readImportStyles, UNITS } from './meshimport.js';
import { cleanExportOnSave } from './export-on-save.js';
import { WELD_LABELS, WELD_BASE, WELD_DEFAULTS, readMember, usesMember, usesMemberPlates, usesMemberJointPlates, memberDeps } from './weldment.js';
import { GEN_LABELS, GEN_BASE, GEN_DEFAULTS, readGenerated, usesGenerated } from './generated.js';   // 0.8 CE.3: a script that adds a body
import { readAddonBodies } from './addons/addon-bodies.js';   // 0.8 DC.117: display bodies an add-on placed (API 1.1)
import { readRefPics, usesRefPics } from './refpic-file.js';   // 0.14 MW.206: reference pictures (never part of the solid)
import { readAddonData } from './addons/addon-data.js';   // 0.12 EC.22: an add-on's own data in the part file (api.file)
import { readViews, readHome, cleanViews } from './named-views.js';   // 0.14 MW.160: views saved by name (no file version: an older reader ignores the key)
import { readSets as readSelSets } from './named-selections.js';   // 0.14 MW.379: selections kept by name (no file version: an older reader ignores the key)
import { readAddonFeature, usesAddonFeature, usesAddonRefs } from './addon-features.js';   // 0.12 ORS4.18: history features add-ons register
import { readScriptFeature } from './script-feature.js';   // 0.14 MW.434
import { cleanSheetCheck } from './sheet-limits.js';   // 0.14 MW.294
import { usesPictures, readPicParams, readSlots, PICTURE_FEATURES } from './picture-params.js';   // 0.15 MW.690
import { t } from './i18n.js';

export const FORMAT = 'partcraft';
export const VERSION = 161;   // 161 a Draft that fills under round sides (0.16 MW.1737: an older PartCraft would drop the type and refuse the round face, so it refuses the file); 160 an equation on a kept control point move of a surface (0.16 MW.1749: an older PartCraft does not know the target, so it says the file is newer); 159 a Structural member with joint plates (MW.1743: an older PartCraft would drop them, so it refuses the file); 158 a Separate bodies step (0.16 MW.1207: an older PartCraft does not know the feature, so it says the file is newer); 157 a Dome shape (0.16 MW.1138: an older PartCraft does not know the kind); 156 an Extrude or Cut with Direction: Normal to a face or Through two points (0.16 MW.1191: an older PartCraft would not find the line and fail the step, so it refuses the file); 155 Combine options: a tolerance, Merge faces of the result, or One at a time (0.16 MW.1188: an older PartCraft would build the plain combine, so it refuses the file); 154 Teeth as the connector of a Split for printing step (0.16 MW.1110: an older PartCraft would fall back to pegs, so it refuses the file); 153 an Edge profile with Outward, a foot or brim added (0.16 MW.1112: an older PartCraft would cut the edge instead, so it refuses the file); 152 Intermittent welds on a Weld step (0.16 MW.1115: an older PartCraft would weld those continuous, so it refuses the file); 151 Holes per row or Rows typed on a Cell grid (0.16 MW.1107: an older PartCraft would fill the whole outline with cells, so it refuses the file); 150 a drawing with an angle to the axis of a round face, or a dimension on a circle, arc or bend line of a flat pattern view (0.16 MW.1109: an older PartCraft would refuse the drawing as damaged, so it refuses the file as newer); 149 rings on a circular pattern (0.16 MW.1107: an older PartCraft would build one ring of copies and drop the rest, so it refuses the file); 148 a cap, latch, magnets, label or hinge on the separate lids of a Box and lid (0.16 MW.1102: an older PartCraft would drop them or refuse the cap lid, so it refuses the file); 147 a Heal step (0.16 MW.1086: an older PartCraft cannot build it, so it refuses the file); 146 146 a drawing view shown shaded (0.16 MW.1051: an older PartCraft would draw the view as lines only, so it refuses the file); 145 a foot or top flare on a ready shape (0.16 MW.1049: an older PartCraft would build the shape without it, so it refuses the file); 144 a Tube with a polygon profile or rounded ends (0.16 MW.1026: an older PartCraft cannot build either, so it refuses the file); 143 a worked-out property (0.16 MW.1021: an older PartCraft does not know the kind, so it says the file is newer); 142 an edge flange with its own K-factor or bend allowance; 141 Straight-line spacing on a path pattern (MW.1020); 140 layers on a linear or circular pattern (MW.1020); 139 a pipe clamp as a band with tabs, or a box lid that slides on over the box (0.16 MW.1018: an older PartCraft knows neither choice, so it says the file is newer); 138 a revision table with its own columns (0.16 MW.1016: an older PartCraft would drop them on saving, so it refuses the file); 137 a drawing with a typed scale or an angle to a drawn line (0.16 MW.1011: an older PartCraft would refuse the drawing as damaged, so it refuses the file as newer); 136 Midpoint between two lines or arcs, or of an arc (0.16 MW.1017: an older PartCraft cannot read such a relation, so it refuses the file by its version); 135 a Box and lid with compartments or a lid for each (0.16 MW.908: an older PartCraft would drop them and build one open box with one lid, so it refuses the file); 134 a reference to one piece of a split face (0.16 MW.946: an older PartCraft would drop which piece is meant, so it refuses the file); 133 a Sweep along a Surfaces curve (0.16 MW.943: an older PartCraft would refuse the path piece as damaged, so it refuses the file as newer); 132 a pipe clamp with a stand-off plate, a slotted bore, or a wall strap with two pipes or more screws (0.16 MW.904: an older PartCraft would drop them, so it refuses the file); 131 a ratchet wheel gear (0.16 MW.903: an older PartCraft does not know the kind, so it refuses the file); 130 a parameter measured on the part (0.16 MW.899: an older PartCraft would drop what it measures and let the number be typed over, so it refuses the file); 129 a new inside radius for the bends of a converted solid (0.15 MW.896: an older PartCraft would keep the solid's radii, so it refuses the file);  128 a Fillet with Keep the far edge (0.15 MW.895: an older PartCraft would refuse the radius, so it refuses the file);  127 a Shell with a wall thickness of its own for picked flat faces (0.15 MW.894: an older PartCraft would build one thickness, so it refuses the file);  126 a Full round fillet (0.15 MW.891: an older PartCraft would round the picked edges and have none, so it refuses the file);  125 formed shapes in sheet metal (0.15: an older PartCraft would refuse the feature, so it refuses the file); 124 a toothed pulley with a belt drive, its second pulley and belt (0.15 MW.889: an older PartCraft would build the one pulley only, so it refuses the file); 123 slots on a perforated board, tongues for slots, or an open box as a cup, with a label holder or a grip notch (0.15: an older PartCraft would build the part without them, so it refuses the file); 122 a Tab and slot set to Finger joint (0.15 MW.857: an older PartCraft would drop the style and build tabs and slots, so it refuses the file); 121 a pipe clamp as a wall strap, or a screw-on or bayonet cap on a box (0.15: an older PartCraft would build a ring or refuse the lid style, so it refuses the file); 120 a Join by bend of two walls (0.15 MW.484: an older PartCraft does not know the feature, so it refuses the file); 119 an Offset body step or a Combine cut with a gap (0.15: an older PartCraft does not know them, so it refuses the file); 118 a drawing view with a name of its own (0.15: an older PartCraft would drop it when it saves, so it refuses the file); 117 a Split face step (0.15: an older PartCraft does not know the feature, so it refuses the file); 116 an Edge profile step (0.15: an older PartCraft does not know the feature, so it refuses the file); 115 a Weld step (0.15: an older PartCraft does not know the feature, so it refuses the file); 114 an Offset face or Merge faces step (0.15 ORS4.27: an older PartCraft does not know the features, so it refuses the file); 113 a Boundary fill with surfaces as boundaries (0.15 MW.816: an older PartCraft would leave them out); 112 a Resize hole or boss step (0.15 MW.811: an older PartCraft does not know the feature, so it refuses the file); 111 an edge flange with its outline from a sketch (an older PartCraft would build a rectangle, so it refuses the file); 110 a body with a material of its own (0.15 MW.798: an older PartCraft would drop it when it saves and weigh the body with the part's material, so it refuses the file); 109 filament numbers per color kept in the part (0.15 MW.796: an older PartCraft would drop them when it saves, so it refuses the file); 108 a toothed pulley for a timing belt (0.15 MW.35: an older PartCraft would refuse the groove as damaged, so it refuses the file as newer); 107 a Path pattern along a Surfaces curve, or a sketch pattern with a second direction (0.15: an older PartCraft would drop the curve or the second direction, so it refuses the file); 106 a Move face step (0.15 MW.790: an older PartCraft does not know the feature, so it refuses the file); 105 sizes per copy in a Point pattern (0.15 MW.783: an older PartCraft would build equal copies, so it refuses the file); 104 a Printed hardware pulley (0.15 MW.774: an older PartCraft would not know the kind, so it refuses the file); 103 a Boundary fill (0.15: an older PartCraft does not know the step, so it refuses the file as newer); 102 a Corner chamfer (MW.769: an older PartCraft would refuse the type as damaged, so it refuses the file as newer); 101 a tapered pipe thread or a tapped hole of an Rc or NPT size (0.15 MW.761: an older PartCraft would refuse the form or size as bad, so it refuses the file as newer); 100 a Tab and slot (0.15 MW.753: an older PartCraft does not know the feature, so it refuses the file); 99 a drawing in decimal feet or in a named unit (0.15 MW.745: an older PartCraft would refuse the drawing as damaged, so it refuses the file as newer); 98 an edge flange in segments, or a Corner set to Trim to bend (0.15 MW.754: an older PartCraft would build one whole flange, or refuse the corner as damaged, so it refuses the file as newer); 97 a fixed body (0.15 MW.743: an older PartCraft would drop the mark that it has no history, so it refuses the file); 96 a Contour lead kind or picked start, or a Drill dwell, shrinking peck or diameter range in Manufacture (0.15 MW.742: an older PartCraft would drop them and cut with the two arcs, no wait and even pecks, so it refuses the file); 95 a Box and lid with latches or a stacking rim (0.15 MW.740: an older PartCraft would drop them and build a plain lid, so it refuses the file); 94 four corners, a thin or slotted nut pocket, a two-pipe clamp or screws side by side (0.15 MW.741: an older PartCraft would drop them and build one hole, a plain pocket or a one-pipe clamp, so it refuses the file); 93 a drawing with a snap grid, a dimension to the near or far side of a circle, or a duplicated sheet's main views (0.15 MW.737: an older PartCraft would drop them, so it refuses the file); 92 a Slide-in pocket (0.15 MW.735: an older PartCraft does not know the feature, so it refuses the file); 91 a Rivet nut hole (0.15 MW.734: an older PartCraft would refuse the kind as damaged, so it refuses the file as newer); 90 a G pipe thread or a tapped hole of a G size (0.15 MW.730: an older PartCraft would refuse the size as bad, so it refuses the file as newer); 89 a Slit bend relief on an edge flange (0.15 MW.728: an older PartCraft would refuse the flange as damaged, so it refuses the file as newer); 88 a Pattern of the setup in Manufacture (0.15 MW.727: an older PartCraft would drop it and cut one part only, so it refuses the file); 87 an Edge symbol on a drawing (0.15 MW.726: an older PartCraft would refuse the symbol as unknown, so it refuses the file as newer); 86 a Manual G-code step in Manufacture (0.15 MW.725: an older PartCraft would refuse the operation type as damaged, so it refuses the file as newer); 85 a Center of mass point (0.15 MW.723: an older PartCraft would refuse the point type as damaged, so it refuses the file as newer); 84 a sketch dimension to a circle or arc, its centre or an edge (0.15 MW.719: an older PartCraft would drop the dimension or read it as the centre distance, so it refuses the file); 83 an Arc length dimension in a sketch (0.15 MW.718: an older PartCraft would refuse the relation as unknown, so it refuses the file as newer); 82 a Split along a chain of sketch curves to a depth (0.15 MW.715: an older PartCraft would cut right through, so it refuses the file); 81 a sketch block that holds splines or text, or a relation or dimension on a part of a block copy (0.15 MW.713: an older PartCraft would refuse it as damaged); 80 a sketch text set in a font file kept in the part, or in one of the twelve newest bundled fonts (0.15 MW.708: an older PartCraft would drop the file or not know the font, so it refuses the file); 79 a drawing in centimeters or meters (0.15 MW.620: an older PartCraft would refuse the drawing as damaged, so it refuses the file as newer); 78 a Split with its cut moved by an offset (0.15 MW.703: an older PartCraft would drop it and cut on the plane, so it refuses the file); 77 files attached to the part (0.15 MW.691: an older PartCraft would drop them when it saves, so it refuses the file); 76 a picture parameter (0.15 MW.690: an older PartCraft would drop the drawings and build the sketch's own shapes, so it refuses the file); 75 a body with its shape locked (0.15 MW.678: an older PartCraft would drop the lock and let tools change the body, so it refuses the file); 74 a Printed hardware spring (0.15 MW.677: an older PartCraft would not know the kind, so it refuses the file); 73 a cut that keeps the removed material (0.15 MW.680: an older PartCraft would cut and drop the kept body, so it refuses the file); 72 a turned or projected drawing view (0.15 MW.674: an older PartCraft would draw it from the front or not know it, so it refuses the file); 71 a Printed hardware NFC tag pocket (0.15 MW.671: an older PartCraft would not know the kind, so it refuses the file); 70 a Tube with a square, hexagon or octagon profile or as a solid bar (0.15 MW.667: an older PartCraft would build a round tube, so it refuses the file); 69 a Form mirrored about a plane that is not an X, Y or Z plane (0.15 MW.666: an older PartCraft would refuse that form as damaged, so it refuses the file as newer); 68 a photographic filter thread (0.15 MW.665: an older PartCraft does not know the family and would refuse the thread as damaged, so it refuses the file as newer); 67 a drawing with the person's own border and title block (0.15 MW.663: an older PartCraft would draw the built-in one and drop it, so it refuses the file); 66 a detail view with a rectangle or outline region, or with its border as a circle or hidden (0.15 MW.661: an older PartCraft would show a round one, so it refuses the file); 65 a sketch text in a computer font or in one of the four newer bundled fonts (0.15 MW.655: an older PartCraft would not know the font, so it refuses the file); 64 a drawing on a long or custom sheet, with a dimension text height or with model line colors (0.15 MW.654: an older PartCraft would refuse the sheet or draw it without them, so it refuses the file); 63 a Printed hardware cable channel or cable chain (0.15 MW.650: an older PartCraft would not know the kind, so it refuses the file); 62 a Revolve that ends at a face, a plane or a point, or spins the other way (0.15 MW.652: an older PartCraft would drop the end and spin the typed angle, so it refuses the file); 61 a Printed hardware fan mount, fan blank or monitor plate (0.15 MW.646: an older PartCraft would not know the kind, so it refuses the file); 60 a Box and lid with a snap-on or sliding lid, or an O-ring seal groove (0.15 MW.644: an older PartCraft would refuse the style or drop the groove, so it refuses the file); 59 a keyhole, French cleat, adhesive seat or zip-tie piece (0.15 MW.645: an older PartCraft would refuse the kind as damaged, so it refuses the file as newer); 58 a QR code on a face (0.15 MW.648: an older PartCraft does not know the feature, so it refuses the file); 57 a Hole with a Print shape, or a Seating pad with a bumper size (0.15 MW.649: an older PartCraft would cut the hole round or keep the typed seat sizes and drop the printed foot, so it refuses the file); 56 a Split into equal pieces or with pegs or dowels (0.15 MW.640: an older PartCraft would make one cut and drop the count, so it refuses the file); 55 a Point pattern (0.14 MW.540: an older PartCraft would not know the feature, so it refuses the file); 54 Export on every save (0.14 MW.590: an older PartCraft would drop the setting and stop writing the shop's files, so it refuses the file); 53 a Structural member with end plates (0.14 MW.305: an older PartCraft would build the member with none, so it refuses the file);    // 52 a Gear that is a bevel, crown, worm or wheel gear, has cycloidal teeth or makes a Pair (0.14 MW.356: an older PartCraft would refuse the kind or build one involute body); 51 a Cell grid with teardrop cells, a random or Voronoi layout, pointed tops or a band on a round wall (0.14 MW.293: an older PartCraft would refuse or drop them, so it refuses the file); 50 a hole that follows the part's Print clearance (0.14 MW.552: an older PartCraft would make it at the drawn size, smaller than the pin needs, so it refuses the file); 49 a Seating pad (0.14 MW.525: an older PartCraft would refuse the kind as damaged); 48 a Sweep along a Helix (0.14 MW.536: an older PartCraft would not know the path and would build the sweep with none, so it refuses the file); 47 a Path pattern with copies skipped (0.14 MW.540: an older PartCraft would build every copy, so it refuses the file); 46 an Extrude or Cut along a line, Direction: Along a line (0.14 MW.549: an older PartCraft would build it square to the sketch, so it refuses the file); 45 a Path pattern spread over a typed length (0.14 MW.544: an older PartCraft would spread the copies to the end of the path); 44 sketch text with kerning, letter spacing or equal-width figures (0.14 MW.550: an older PartCraft would draw the letters but re-set them with plain spacing, so it refuses the file); 43 a Box and lid with a screw-in lid (0.14 MW.462: an older PartCraft would refuse the style as damaged); 42 a hinge that clicks on, or a living hinge (0.14 MW.460: an older PartCraft would refuse the mode as damaged); 41 a Box as a frame or with rounded uprights, a Cylinder, Cone, Tube or Torus cut to an angle, a hollow Torus (0.14 MW.458: an older PartCraft would build the whole solid shape); 40 a gear or face coupling with a D or double-D bore (0.14 MW.461: an older PartCraft would cut a round hole); 39 a hole for a Unified inch screw, or a simple hole with a taper (0.14 MW.340: an older PartCraft would refuse the size or cut it straight); 38 a thread with a relief groove (0.14 MW.412: an older PartCraft would drop it)
// 37 a Manufacture job that cuts the shapes of a sketch, pockets back and forth, cuts on the line or has a detail bit (0.14 MW.275: an older PartCraft would drop the shapes and the pattern and cut something else); 36 a named spot or a sketch point that follows one (0.14 MW.270: an older PartCraft would keep a plain point and drop the warning and the follow); 35 a reference body (0.14 MW.248: an older PartCraft would drop the mark and export the body); 34 a Pipe (0.14 MW.243: an older PartCraft does not know the feature); 33 print findings kept with the part (0.14 MW.239: an older PartCraft would drop them); 32 the opposite hand of a part, in an assembly (0.14 MW.232: an older PartCraft would build it unmirrored); 31 a Perpendicular between a line and a curve, or a reference Offset dimension (0.14 MW.233: an older PartCraft would refuse the relation, or let the offset pieces come apart); 30 a shared parameter file or a Build when condition (0.14 MW.227: an older PartCraft would lose the file's names and build what is switched off); 29 a twist on an extrude or a sweep (0.14 MW.226: an older PartCraft would build it straight); 28 closed or ground coil ends (0.14 MW.195: an older PartCraft would build the ends open); 27 a square, buttress or round thread, or a thread with several starts (0.14 MW.194: an older PartCraft does not know the shapes and would cut one start); 26 a stepped section, a view on a face or a broken-out window drawn as a rectangle or outline (0.14 MW.193: an older PartCraft would refuse the drawing or open a round window); 25 ordinate dimensions on a drawing (0.14 MW.188: an older PartCraft would open the drawing without them); 24 a far side on a hole (0.14 MW.189: an older PartCraft would leave it out); 23 a printed cable clip, magnet pocket, honeycomb panel or open box (0.14 MW.187: an older PartCraft does not know the kind); 22 a Kerf bend (0.14 MW.184: an older PartCraft does not know the feature); 21 a Move body frame to frame, spaced evenly, aligned by edges or round faces, or with a gap (0.14 MW.183: an older PartCraft would refuse the move or leave the gap out); 20 a linear pattern to both sides or spread up to a face, a point or over a length (0.14 MW.171: an older PartCraft would build the typed spacing to one side); 19 Thin wall on an extrude or revolve (0.14 MW.168: an older PartCraft would build the solid outline); 18 a bolt circle on a drawing (0.14 MW.165: an older PartCraft does not know the mark and refuses the file); 17 a Tube, Pyramid, Wedge or Ellipsoid ready shape (0.14 MW.166: an older PartCraft does not know the kind); 16 a drawing in inches or both units (0.14 MW.256: an older PartCraft would print millimeters); 15 a Unified, Whitworth or Acme thread or tapped hole (0.14 MW.254: an older PartCraft does not know the sizes); 14 a nut pocket, insert or screw-into-plastic hole (0.14 MW.159: an older PartCraft does not know the type); 13 a Lip and groove (0.14 MW.148: an older PartCraft does not know the feature); 12 a cell grid sized by pitch or made by Perforate (0.14 MW.144: an older PartCraft would drop both and could cut elsewhere); 11 a printed ball bearing or spline (0.14 MW.138: an older PartCraft does not know the kind); 10 a flange up to a point (0.14 MW.137: an older PartCraft would build the typed length kept beside it); 9 a fillet sized by width (0.14 MW.136: an older PartCraft would round it by the radius kept beside it); 8 Helix/Coil, pattern skips, start offsets, sketch text (0.13 MW.2-MW.7); 2 added fillet, chamfer, shell, import, named face references and drawing notes; 3 added studies; 4 configurations that turn features off (0.6 LC.14); 5 bodies from meshes (0.7 D7.49); 6 Generated features (0.8 CE.3); 7 features add-ons register (0.12 ORS4.18); 1–6 open unchanged

// Each type's name for people. Getters, read when shown: workers and Node import this before the language catalog. The
// other modules' tables are getters too and are copied as getters (a spread would read them now).
export const FEATURE_LABELS = Object.defineProperties({
  get sketch() { return t('model.feature.sketch'); },
  get extrude() { return t('model.feature.extrude'); },
  get revolve() { return t('model.feature.revolve'); },
  get hole() { return t('model.feature.hole'); },
  get lpattern() { return t('model.feature.lpattern'); },
  get cpattern() { return t('model.feature.cpattern'); },
  get pointpattern() { return t('model.feature.pointpattern'); },   // 0.14 MW.540
  get mirror() { return t('model.feature.mirror'); },
  get fillet() { return t('model.feature.fillet'); },
  get chamfer() { return t('model.feature.chamfer'); },
  get shell() { return t('model.feature.shell'); },
  get import() { return t('model.feature.import'); },
  get addonfeature() { return t('model.feature.addonfeature'); },   // 0.12 ORS4.18
},Object.assign({}, ...[OUTLINES_LABELS, DESIGN_LABELS, SURFACE_LABELS, BODY_LABELS, SHEET_LABELS, RIB_LABELS, THREAD_LABELS, HELIX_LABELS, DEFEATURE_LABELS, HEAL_LABELS, RELIEF_LABELS, SHAPE_LABELS, DOME_LABELS, SCALEFACE_LABELS, MOVEFACE_LABELS, SPLITFACE_LABELS, DIRECTFACE_LABELS, RESIZEHOLE_LABELS, DEFORM_LABELS, BOXLID_LABELS, LIPGROOVE_LABELS, TABSLOT_LABELS, CUTTER_LABELS, HARDWARE_LABELS, CELLGRID_LABELS, KERFBEND_LABELS, GEAR_LABELS, KNURL_LABELS, EDGEPROFILE_LABELS, EMBOSS_LABELS, QRCODE_LABELS, WELD_LABELS, GEN_LABELS].map((L) => Object.getOwnPropertyDescriptors(L))));
/** Features only the exact (OpenCascade) kernel builds. */
export const EXACT_ONLY = new Set(['fillet', 'chamfer', 'shell', 'import', ...DESIGN_EXACT_ONLY, ...SURFACE_EXACT_ONLY, ...BODY_EXACT_ONLY, ...SHEET_EXACT_ONLY, ...RIB_EXACT_ONLY]);

/** The kernels a part can name (part.kernel; a .pcscript's `kernel` line). Without one the person's own choice holds. */
export const KERNEL_CHOICES = Object.freeze(['exact', 'mesh']);

export function newPart(name = 'Part1') {
  return { format: FORMAT, version: 2, name, units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] };   // files: fileVersion()
}

export const featureById = (part, id) => part.features.find((f) => f.id === id) || null;
export const indexOf = (part, id) => part.features.findIndex((f) => f.id === id);
/** How many features are built (the rollback bar sits after this many). */
export const builtCount = (part) => (part.rollback === null ? part.features.length : Math.min(part.rollback, part.features.length));

function nextName(part, type, props = {}) {
  let base = { sketch: 'Sketch', extrude: 'Extrude', revolve: 'Revolve', hole: 'Hole', lpattern: 'LPattern', cpattern: 'CirPattern', pointpattern: 'PointPattern', mirror: 'Mirror', fillet: 'Fillet', chamfer: 'Chamfer', shell: 'Shell', import: 'Imported', addonfeature: 'AddonFeature', ...DESIGN_BASE, ...SURFACE_BASE, ...BODY_BASE, ...SHEET_BASE, ...RIB_BASE, ...THREAD_BASE, ...HELIX_BASE, ...WELD_BASE, ...GEN_BASE, ...DEFEATURE_BASE, ...HEAL_BASE, ...SHAPE_BASE, ...BOXLID_BASE, ...LIPGROOVE_BASE, ...TABSLOT_BASE, ...CUTTER_BASE, ...CELLGRID_BASE, ...KERFBEND_BASE, ...RELIEF_BASE, ...GEAR_BASE, ...HARDWARE_BASE, ...KNURL_BASE, ...EDGEPROFILE_BASE, ...EMBOSS_BASE, ...QRCODE_BASE, ...DOME_BASE, ...OUTLINES_BASE, ...SCALEFACE_BASE, ...MOVEFACE_BASE, ...SPLITFACE_BASE, ...DIRECTFACE_BASE, ...RESIZEHOLE_BASE, ...DEFORM_BASE }[type];
  let n = 1;
  if (type === 'shape' && typeof props.kind === 'string' && /^[a-z]{3,10}$/.test(props.kind)) base = props.kind[0].toUpperCase() + props.kind.slice(1);   // 0.13 MW.17: Box1, Cylinder1
  if (type === 'cellgrid' && props.sheet === true) base = 'Perforate';   // 0.14 MW.144
  const names = new Set(part.features.map((f) => f.name));
  while (names.has(base + n)) n++;
  return base + n;
}

const DEFAULTS = {
  sketch: () => ({ plane: { kind: 'base', name: 'front' }, sketch: newSketch() }),
  extrude: () => ({ sketch: null, op: 'add', end: 'blind', depth: 10, reverse: false }),
  revolve: () => ({ sketch: null, op: 'add', axis: null, angle: 360 }),
  hole: () => ({ sketch: null, kind: 'simple', d: 6, depth: 10, through: true, cboreD: 11, cboreDepth: 6, reverse: false }),
  lpattern: () => ({ seeds: [], dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 20, reverse: false }),
  cpattern: () => ({ seeds: [], axis: { kind: 'world', axis: 'y' }, count: 6, angle: 360, reverse: false }),
  pointpattern: () => ({ seeds: [], sketch: null, centers: false }),   // 0.14 MW.540
  mirror: () => ({ seeds: [], plane: { kind: 'base', name: 'right' } }),
  fillet: () => ({ edges: [], r: 2, run: true }),   // MW.817 `run`: carry on along the edge (off in files saved without it)
  chamfer: () => ({ edges: [], d: 1, run: true }),
  shell: () => ({ faces: [], t: 2, outward: false }),
  import: () => ({ file: '', step: '', up: 'z' }),
  addonfeature: () => ({ addon: '', kind: '', v: 1, label: '', addonName: '', by: '0', inputs: {} }),   // 0.12 ORS4.18
  ...DESIGN_DEFAULTS,
  ...SURFACE_DEFAULTS,
  ...BODY_DEFAULTS,
  ...SHEET_DEFAULTS,
  ...RIB_DEFAULTS,
  ...WELD_DEFAULTS,
  ...GEN_DEFAULTS,
  ...THREAD_DEFAULTS,
  ...HELIX_DEFAULTS,
  ...DEFEATURE_DEFAULTS,
  ...HEAL_DEFAULTS,   // 0.16 MW.1086
  ...SHAPE_DEFAULTS,
  ...RELIEF_DEFAULTS,
  ...GEAR_DEFAULTS,
  ...HARDWARE_DEFAULTS,
  ...BOXLID_DEFAULTS,
  ...LIPGROOVE_DEFAULTS,
  ...TABSLOT_DEFAULTS,
  ...CUTTER_DEFAULTS,
  ...CELLGRID_DEFAULTS,
  ...KERFBEND_DEFAULTS,
  ...KNURL_DEFAULTS,
  ...EDGEPROFILE_DEFAULTS,
  ...EMBOSS_DEFAULTS,
  ...QRCODE_DEFAULTS,
  ...DOME_DEFAULTS,
  ...OUTLINES_DEFAULTS,   // 0.14 MW.387
  ...SCALEFACE_DEFAULTS,
  ...MOVEFACE_DEFAULTS,
  ...SPLITFACE_DEFAULTS,
  ...DIRECTFACE_DEFAULTS,
  ...RESIZEHOLE_DEFAULTS,
  ...DEFORM_DEFAULTS,
};

/** Feature ids a face name depends on (same rule as brep.js nameFeatures). */
export function nameFeatures(name) {
  const out = new Set();
  const m = /^(f\d+)\./.exec(name || '');
  if (m) out.add(m[1]);
  for (const k of String(name || '').matchAll(/[@~](f\d+)/g)) out.add(k[1]);
  return [...out];
}

/** Insert a new feature at the rollback bar (or the end); the bar moves past it. Returns it. */
export function addFeature(part, type, props = {}) {
  const f = { id: 'f' + takeNumber(part), type, name: nextName(part, type, props), ...DEFAULTS[type](props.kind ?? props.mode), ...props };
  if (type === 'import' && f.mesh && !f.step) delete f.step;   // a body from a mesh carries no STEP text (D7.49)
  if (type === 'thread' && !('clearance' in props)) f.followClearance = true;   // 0.14 MW.176: no clearance of its own given: it follows the part's Print clearance
  if (type === 'hole' && !('followHole' in props) && f.kind !== 'tapped' && part.printClearance !== undefined) Object.assign(f, { followHole: true, holeGap: part.printClearance });   // 0.14 MW.552: a new hole starts following only when the part has a Print clearance
  if (type === 'hardware' && f.kind === 'cablechain' && !('clearance' in props) && part.printClearance !== undefined) f.followClearance = true;   // 0.15 MW.650: a chain's joints follow the part's Print clearance
  if (f.followClearance && part.printClearance !== undefined) f.clearance = part.printClearance;
  startFromRule(part, f, props);   // ORS4.29: a part with a Wall rule starts the new feature from it and marks it to follow
  const at = builtCount(part);
  part.features.splice(at, 0, f);
  if (part.rollback !== null) part.rollback = at + 1;
  if (part.rollback !== null && part.rollback >= part.features.length) part.rollback = null;
  return f;
}

/** Feature ids this feature needs (sketch, the face its plane sits on, seeds, reference lines/axes). */
export function dependsOn(f) {
  const d = new Set();
  if (typeof f.sketch === 'string') d.add(f.sketch);
  const plane = f.type === 'sketch' || f.type === 'mirror' ? f.plane : null;
  if (plane && plane.kind === 'face') { d.add(plane.feature); if (plane.name) nameFeatures(plane.name).forEach((x) => d.add(x)); }
  if (Array.isArray(f.edges)) for (const e of f.edges) for (const n of e.faces) nameFeatures(n).forEach((x) => d.add(x));
  if (Array.isArray(f.corners)) for (const c of f.corners) for (const n of c.faces) nameFeatures(n).forEach((x) => d.add(x));   // MW.769
  if (Array.isArray(f.faces)) for (const r of f.faces) nameFeatures(r.name).forEach((x) => d.add(x));
  if (f.type === 'fillet' && Array.isArray(f.full)) for (const r of f.full) nameFeatures(r.name).forEach((x) => d.add(x));   // MW.891
  if (f.type === 'moveface' && f.dir?.edge) for (const n of f.dir.edge.faces) nameFeatures(n).forEach((x) => d.add(x));   // MW.790: the edge it moves along
  if (Array.isArray(f.seeds)) f.seeds.forEach((s) => d.add(s));
  for (const r of [f.dir, f.axis && typeof f.axis === 'object' ? f.axis : null]) {
    if (!r) continue;
    if (r.kind === 'line') d.add(r.sketch);
    if (r.kind === 'axis') d.add(r.feature);
  }
  for (const x of designDeps(f, nameFeatures)) d.add(x);
  for (const x of helixDeps(f, nameFeatures)) d.add(x);
  for (const x of shapeDeps(f, nameFeatures)) d.add(x);
  for (const x of gearDeps(f, nameFeatures)) d.add(x);
  for (const x of hardwareDeps(f, nameFeatures)) d.add(x);
  for (const x of boxlidDeps(f, nameFeatures)) d.add(x);
  for (const x of qrcodeDeps(f, nameFeatures)) d.add(x);   // 0.15 MW.648
  for (const x of reliefDeps(f)) d.add(x);
  for (const x of splitfaceDeps(f, nameFeatures)) d.add(x);   // 0.15 MW.820: the cutter
  for (const x of surfaceDeps(f)) d.add(x);
  for (const x of bodiesDeps(f)) d.add(x);
  for (const x of sheetDeps(f, nameFeatures)) d.add(x);
  for (const x of memberDeps(f)) d.add(x);
  if (f.plane && f.plane.kind === 'ref') d.add(f.plane.feature);
  for (const x of sketchSpotDeps(f)) d.add(x);   // 0.14 MW.270
  for (const x of deformDeps(f)) d.add(x);   // 0.14 MW.288
  for (const x of outlinesDeps(f)) d.add(x);   // 0.14 MW.387
  return [...d];
}

/** What a feature cannot be built without: dependsOn, less the point a flange ends at (0.14 MW.137: with the point gone or not
 *  built, the flange keeps its last typed length and says so; the order rule, canMove, still counts it). */
export const buildDeps = (f) => {
  const d = dependsOn(f.type === 'sheetflange' && (f.upTo?.kind === 'sketch' || f.upTo?.kind === 'ref') ? { ...f, upTo: undefined } : f);
  // 0.14 MW.270: a sketch point that follows a named spot stays where it was when the spot is off or deleted (canMove still counts it)
  const spots = sketchSpotDeps(f);
  return spots.length ? d.filter((x) => !spots.includes(x)) : d;
};

/** Features that (directly) cannot be built without `id` (what Delete takes with it). */
export const dependents = (part, id) => part.features.filter((f) => buildDeps(f).includes(id));

/** Can feature `id` move to position `to` (index in the list after removal)? → { ok, reason } */
export function canMove(part, id, to) {
  const from = indexOf(part, id);
  if (from < 0 || to < 0 || to >= part.features.length) return { ok: false, reason: t('model.part.move.at_end') }; 
  if (to === from) return { ok: false, reason: t('model.part.move.there') };
  const f = part.features[from];
  const order = part.features.filter((g) => g !== f);
  order.splice(to, 0, f);
  const pos = new Map(order.map((g, i) => [g.id, i]));
  for (const g of order) {
    for (const d of dependsOn(g)) {
      if (pos.has(d) && pos.get(d) > pos.get(g.id)) {
        const dep = featureById(part, d);
        return { ok: false, reason: t('model.part.move.uses', { name: g.name, dep: dep.name }) };
      }
    }
  }
  return { ok: true };
}

export function moveFeature(part, id, to) {
  const ok = canMove(part, id, to);
  if (!ok.ok) return ok;
  const from = indexOf(part, id);
  const built = builtCount(part);
  const before = part.folders ? part.features.map((g) => g.id) : null;
  const [f] = part.features.splice(from, 1);
  part.features.splice(to, 0, f);
  if (before) HF.afterChange(part, before, id);
  if (part.rollback !== null) part.rollback = built;
  return { ok: true };
}

/** Delete features and everything that depends on them (returns the names removed). */
export function deleteFeatures(part, ids, keep = false) {
  const gone = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of part.features) if (!gone.has(f.id) && buildDeps(f).some((d) => gone.has(d))) { gone.add(f.id); grew = true; }
  }
  const built = builtCount(part);
  const before = part.features.slice(0, built).filter((f) => gone.has(f.id)).length;
  const names = part.features.filter((f) => gone.has(f.id)).map((f) => f.name);
  // 0.14 MW.295: with `keep` the Deleted items list remembers them (the one the person deleted first, then those that went along)
  if (keep) recordDeleted(part, part.features.map((f, index) => ({ f, index, after: index ? part.features[index - 1].id : null })).filter((r) => gone.has(r.f.id))
    .sort((a, b) => (ids.includes(b.f.id) ? 1 : 0) - (ids.includes(a.f.id) ? 1 : 0) || a.index - b.index));
  const order = part.folders ? part.features.map((f) => f.id) : null;
  part.features = part.features.filter((f) => !gone.has(f.id));
  if (order) HF.afterChange(part, order);
  if (part.rollback !== null) { part.rollback = built - before; if (part.rollback >= part.features.length) part.rollback = null; }
  return names;
}

/** The version a file of this part needs: 4 when a configuration turns features off, 3 with studies (a version-2 reader
 *  would drop them silently), else 2. */
/** 0.13 (MW.2, MW.5, MW.6, MW.7): a Helix or Coil, skipped pattern copies, a start offset or face, sketch text. 0.12.x reads up to version 7
 *  and would drop the last three silently (they are extra fields on features it knows), so these files say version 8 and it refuses them. */
export const uses013 = (part) => usesHelix(part) || usesDefeature(part) || usesShape(part) || usesGear(part) || usesHardware(part) || usesBoxlid(part) || usesCutter(part) || usesCellgrid(part) || usesKnurl(part) || usesEmboss(part) || usesDome(part) || usesOutlines(part) || usesScaleface(part) || usesMoveface(part) || usesSplitface(part) || usesResizehole(part) || usesDeform(part) || usesCornerRelief(part) || usesPatternSkip(part) || usesAddonRefs(part) || usesHexMesh(part) || usesSplit(part) || usesPattern2(part)   // MW.16: a Split body; 0.13 MW.13: an add-on feature keeping face/edge/vertex references; MW.15: a study on the hex mesh
  || part.features.some((f) => f.start === 'offset' || f.start === 'face' || (f.type === 'sketch' && !!f.sketch?.texts?.length))
  || part.features.some((f) => f.type === 'sketch' && !!f.sketch?.entities?.some((e) => e.endless || e.formula));   // 0.13 ORS4.22: endless construction lines; ORS4.24: a formula curve's formula
/** 0.14 MW.275: Manufacture data an older reader would silently drop: shapes of a sketch, a detail operation, back and forth, on the line. */
export const usesCam2d = (part) => (part.studies?.manufacture?.ops || []).some((o) => o && (o.restOf || o.geo?.sketch || (o.type === 'pocket' && o.params?.pattern === 'raster') || (o.type === 'contour' && o.params?.side === 'on')));
/** 0.15 MW.725: a Manual G-code step between operations. */
export const usesSetupPattern = (part) => !!part.studies?.manufacture?.setup?.pattern;
export const usesManualGcode = (part) => (part.studies?.manufacture?.ops || []).some((o) => o && o.type === 'manual');
/** 0.15 MW.742: the settings of a Contour or Drill an older PartCraft would drop, or a post of one's own with a wait in it. */
export const usesCamLead = (part) => (part.studies?.manufacture?.ops || []).some((o) => o && ((o.type === 'contour' && ['leadIn', 'leadOut', 'leadInLen', 'leadOutLen', 'startAt'].some((k) => o.params?.[k] !== undefined))
  || (o.type === 'drill' && ['dwell', 'peckReduce', 'peckMin', 'diaMin', 'diaMax'].some((k) => o.params?.[k] !== undefined))))
  || (part.studies?.manufacture?.posts || []).some((x) => /^\s*(dwell-cycles|on\s+dwell)\b/m.test(x?.text || ''));
export const usesDraftUnder = (part) => part.features.some((f) => f.type === 'draft' && f.kind === 'under');   // MW.1737
export const usesShellWalls = (part) => part.features.some((f) => f.type === 'shell' && Array.isArray(f.walls) && f.walls.length > 0);   // MW.894
export const usesMeasuredParam = (part) => !!part.params?.vars?.some((v) => v.measure);   // MW.899
export const fileVersion = (part) => (usesDraftUnder(part) ? 161 : hasMoveLinks(part) ? 160 : usesMemberJointPlates(part) ? 159 : usesSeparate(part) ? 158 : usesShapeDome(part) ? 157 : usesExtrudeDirTaken(part) ? 156 : usesCombineOpts(part) ? 155 : usesOutwardEdge(part) ? 153 : usesWeldStitch(part) ? 152 : usesCellgridCounts(part) ? 151 : usesFlatDims(part.drawing) ? 150 : usesPatternRings(part) ? 149 : usesBoxLidExtras(part) ? 148 : usesHeal(part) ? 147 : usesShadedViews(part.drawing) ? 146 : usesShapeFlare(part) ? 145 : usesTubePoly(part) ? 144 : part.props?.fields?.some((f) => f.kind === 'formula') ? 143 : usesSheetOwnBend(part) ? 142 : usesPathChord(part) ? 141 : usesPatternLayers(part) ? 140 : usesBandClip(part) || usesSlideOver(part) ? 139 : part.drawing?.revTable ? 138 : usesTypedScale(part.drawing) ? 137 : usesCurveMidpoint(part) ? 136 : usesBoxCompartments(part) ? 135 : usesLineage(part) ? 134 : usesSweepCurve(part) ? 133 : usesClampPlateSlots(part) ? 132 : usesGearRatchet(part) ? 131 : usesMeasuredParam(part) || part.studies?.manufacture?.setup?.note ? 130 : usesRebend(part) ? 129 : usesShellWalls(part) ? 127 : usesFullRound(part) ? 126 : usesSheetForm(part) ? 125 : usesBeltDrive(part) ? 124 : usesSlotsBoxExtras(part) ? 123 : usesFingerJoint(part) ? 122 : usesWallStrap(part) || usesBoxCap(part) ? 121 : usesSheetJoin(part) ? 120 : usesOffsetBody(part) ? 119 : usesViewNames(part.drawing) ? 118 : usesSplitface(part) ? 117 : usesEdgeprofile(part) ? 116 : usesWeld(part) ? 115 : usesDirectface(part) ? 114 : usesFillSurfaces(part) ? 113 : usesResizehole(part) ? 112 : usesFlangeProfile(part) ? 111 : usesBodyMaterial(part) ? 110 : part.filaments && Object.keys(part.filaments).length ? 109 : usesPulleyTeeth(part) ? 108 : usesJoinedPath(part) || usesGridPattern(part) ? 107 : usesMoveface(part) ? 106 : usesPatternValues(part) ? 105 : usesPulley(part) ? 104 : usesBoundaryFill(part) ? 103 : usesCornerChamfer(part) ? 102 : usesTaperThread(part) ? 101 : usesTabSlot(part) ? 100 : drawingUsesFeetOwn(part.drawing) ? 99 : usesFlangeSegments(part) ? 98 : usesFixedBody(part) || part.mate?.ox || part.mate?.oy ? 97 : usesCamLead(part) ? 96 : usesBoxLatch(part) ? 95 : usesCornersNutPipes(part) ? 94 : usesSheetCopyGrid(part.drawing) ? 93 : usesSlidePocket(part) ? 92 : usesRivetNut(part) ? 91 : usesPipeThread(part) ? 90 : usesSlitRelief(part) ? 89 : usesSetupPattern(part) ? 88 : usesEdgeSymbol(part.drawing) ? 87 : usesManualGcode(part) ? 86 : usesMassPoint(part) ? 85 : usesCircleEdge(part) ? 84 : usesArcLength(part) ? 83 : usesSplitDepth(part) ? 82 : usesBlockParts(part) ? 81 : usesTextFiles(part) ? 80 : drawingUsesMetric(part.drawing) ? 79 : usesSplitOffset(part) ? 78 : part.attachments?.length ? 77 : usesPictures(part) ? 76 : usesShapeLock(part) ? 75 : usesSpring(part) ? 74 : usesKeepRemoved(part) ? 73 : usesFreeViews(part.drawing) ? 72 : usesNfcPocket(part) ? 71 : usesTubeProfile(part) ? 70 : usesPlaneSym(part) ? 69 : usesPhotoThread(part) ? 68 : part.drawing?.border ? 67 : usesDetailShapes(part.drawing) ? 66 : usesTextFonts(part) ? 65 : usesSheetControls(part.drawing) ? 64 : usesCableParts(part) ? 63 : part.features.some(revolveEndUsed) ? 62 : usesFanPlate(part) ? 61 : usesBoxClosure(part) ? 60 : usesWallmount(part) ? 59 : usesQrcode(part) ? 58 : (usesHoleShape(part) || usesBumper(part)) ? 57 : usesSplitPieces(part) ? 56 : usesPointPattern(part) ? 55 : part.exportOnSave && part.exportOnSave.on === true ? 54 : usesMemberPlates(part) ? 53 : usesGearMore(part) ? 52 : usesCellgridMore(part) ? 51 : usesHoleGap(part) ? 50 : usesSeatpad(part) ? 49 : usesSweepHelix(part) ? 48 : usesPathSkip(part) ? 47 : usesExtrudeDir(part) ? 46 : usesPathLength(part) ? 45 : usesTextSpacing(part) ? 44 : usesBoxScrew(part) ? 43 : usesHingeModes(part) ? 42 : usesShape41(part) ? 41 : usesGearBore(part) ? 40 : usesInchOrTaper(part) ? 39 : usesThreadRelief(part) ? 38 : usesCam2d(part) ? 37 : usesSpots(part) ? 36 : usesReferenceBodies(part) ? 35 : usesPipe(part) ? 34 : part.printFindings ? 33 : part.mirrored ? 32 : usesSketch233(part) ? 31 : usesShareOrWhen(part) ? 30 : usesTwist(part) ? 29 : usesCoilEnds(part) ? 28 : usesShapedThread(part) ? 27 : usesStepsFacesWindows(part.drawing) ? 26 : part.drawing?.ordinates?.length ? 25 : usesFarSide(part) ? 24 : (usesHardware187(part) || usesHardware459(part)) ? 23 : usesKerfbend(part) ? 22 : usesMoveFrames(part) ? 21 : usesPatternExtent(part) ? 20 : usesThin(part) ? 19 : usesBoltCircle(part.drawing) ? 18 : usesShape17(part) ? 17 : drawingUsesUnits(part.drawing) ? 16 : usesInchThread(part) ? 15 : usesScrewKinds(part) ? 14 : usesLipgroove(part) ? 13 : usesPerforate(part) ? 12 : usesBearingSpline(part) ? 11 : usesFlangeUpTo(part) ? 10 : usesFilletWidth(part) || usesRefPics(part) ? 9 : uses013(part) ? 8 : usesAddonFeature(part) || usesSheetNewer(part) ? 7 : usesGenerated(part) ? 6 :usesMeshImport(part) || usesMember(part) ? 5 : configsOff(part) ? 4 : ((part.studies && Object.keys(part.studies).length) || usesDesign(part) || usesSurface(part) || usesBodies(part) || hasParamsKey(part) || usesSheet(part) || usesSheetMetal(part) || hasConfigs(part) || usesRib(part) || usesThread(part) || usesHelix(part) || usesPatternSkip(part) || usesSketchCurves(part) ? 3 : 2));
/** ORS4.20: sketch things an older reader would refuse or silently drop (ellipses, conics, linked patterns, reference
 *  dimensions, the new relations, a spline's degree and weights, projected edges that follow; 0.13 MW.7: text). */
export const usesSketchCurves = (part) => part.features.some((f) => f.type === 'sketch' && f.sketch && (!!f.sketch.patterns?.length || !!f.sketch.texts?.length
  || f.sketch.entities.some((e) => e.type === 'ellipse' || e.type === 'conic' || e.proj || e.deg !== undefined || e.w !== undefined)
  || f.sketch.constraints.some((c) => c.driven || c.u !== undefined || ['collinear', 'curvature', 'major', 'minor', 'eminor'].includes(c.type))));
/** 0.16 MW.1017: a Midpoint beyond a point and a line (two curves, or a point and an arc), in a sketch or a block definition. */
export const usesCurveMidpoint = (part) => [...part.features.map((f) => (f.type === 'sketch' ? f.sketch : null)), ...(part.sketchBlocks || [])].some((sk) => !!sk?.constraints?.some((c) => c.type === 'midpoint'
  && !(c.refs.filter((r) => sketchEntity(sk, r)?.type === 'line').length === 1 && !c.refs.some((r) => sketchEntity(sk, r)?.type === 'arc'))));
/** 0.15 MW.718: an Arc length dimension, in a sketch or in a sketch block's definition. */
export const usesArcLength = (part) => [...part.features.map((f) => (f.type === 'sketch' ? f.sketch : null)), ...(part.sketchBlocks || [])].some((sk) => !!sk?.constraints?.some((c) => c.type === 'arclength'));
/** 0.15 MW.719: a distance, horizontal or vertical dimension that runs to a circle or arc, in a sketch or a block definition. */
export const usesMassPoint = (part) => part.features.some((f) => f.type === 'point' && f.mode === 'mass');   // 0.15 MW.723
export const usesCircleEdge = (part) => [...part.features.map((f) => (f.type === 'sketch' ? f.sketch : null)), ...(part.sketchBlocks || [])].some((sk) => {
  const dims = sk?.constraints?.filter((c) => c.type === 'distance' || c.type === 'hdistance' || c.type === 'vdistance');
  if (!dims?.length) return false;
  return dims.some((c) => c.side || c.refs.some((r) => ['circle', 'arc'].includes(sketchEntity(sk, r)?.type)));   // parts of block copies too
});
/** 0.14 MW.233: Perpendicular from a line to a circle, arc, ellipse, spline or conic; a reference Offset dimension. */
export const usesSketch233 = (part) => part.features.some((f) => f.type === 'sketch' && !!f.sketch?.constraints?.some((c) => (c.type === 'offset' && c.driven)
  || (c.type === 'perpendicular' && c.refs.some((r) => f.sketch.entities.some((e) => e.id === r && e.type !== 'line')))));
/** 0.7 D7.49: a body from a mesh (a 0.6 reader would refuse its import feature with a misleading "STEP data is bad"). */
export const usesMeshImport = (part) => part.features.some((f) => f.type === 'import' && f.mesh);
/** 0.15 MW.743: a body kept without its history (fixedbody.js). */
export const usesFixedBody = (part) => part.features.some((f) => f.type === 'import' && f.fixed === true);
const configsOff = (part) => !!(part.configs && part.configs.rows && part.configs.rows.some((r) => r.off && r.off.length));
const hasConfigs = (part) => !!(part.configs && part.configs.rows && part.configs.rows.length);
/** 0.4 P14: a material, or a drawing's sheet size, title block or revisions — a version-2 reader would drop them silently. */
const usesSheet = (part) => !!(part.material || (part.drawing && ((part.drawing.sheet && part.drawing.sheet !== 'a3') || part.drawing.title || (part.drawing.revisions && part.drawing.revisions.length) || part.drawing.holeTable || part.drawing.holeDims || usesViewSet(part.drawing))));
/** 0.14 MW.227: a shared parameter file (params.shared) or a feature built only when a condition holds (build-when.js). */
const usesShareOrWhen = (part) => !!part.params?.shared || part.features.some((f) => !!f.buildWhen);
/** params (params-part.js) is written only when it holds a variable, an equation or a shared file. */
const hasParamsKey = (part) => !!(part.params && ((part.params.vars && part.params.vars.length) || (part.params.links && part.params.links.length) || part.params.shared));
export const toJSON = (part) => { const { params, configs, rules, deleted, sketchBlocks, fontFiles, ...rest } = part; const textFiles = fontFilesToSave(part); if (textFiles.length) rest.fontFiles = textFiles; if (part.features.some((f) => f.type === 'gear' && (f.boreShape !== 'spline' || !(f.bore > 0) || 'splines' in f || 'splineRoot' in f))) rest.features = part.features.map((f) => { if (f.type !== 'gear') return f; if (f.boreShape && f.boreShape !== 'round' && f.bore > 0) { if (f.boreShape === 'spline') return f; const { splines, splineRoot, ...h } = f; return h; } const { boreShape, flat, boreClear, splines, splineRoot, ...g } = f; return g; });   /* 0.16 MW.1116: splines and splineRoot only for a splined bore */ return JSON.stringify({ ...rest, seq: savedCounter(part, part.seq), ...(hasParamsKey(part) ? { params } : {}), ...(hasConfigs(part) ? { configs } : {}), ...(rules && rules.length ? { rules } : {}), ...(deleted && deleted.length ? { deleted } : {}), ...(sketchBlocks && sketchBlocks.length ? { sketchBlocks } : {}), ...(usedSizes(part).length ? { threadSizes: usedSizes(part) } : {}), ...(usedForms(part).length ? { ownForms: usedForms(part) } : {}), version: fileVersion(part), formatVersion: FILE_IDS }, null, 1); };   // formatVersion (0.11 DC.27): ids from session blocks; older builds ignore it
/** 0.11 DC.27: a part file was opened: this session hands out its new feature ids from a random tag of its own (history/ids.js), so
 *  two people adding features to the same part do not make the same id (up to f + 16 digits: ID below). */
export function takeIdBlock(part) { part.seq = openBlock(part, part.seq || 1, part.features.map((f) => idNumber(f.id))); return part.seq; }
/**
 * 0.11 DC.27: Save for an older version (0.10 and before read f + 9 digits): the part file (toJSON text) with every feature id above
 * 999,999,999 numbered again from the lowest free number and every reference rewritten (history/ids.js narrowIds: planes, sketches,
 * face and edge names like f12.face@f34#2, studies, parameters), seq after the highest, no formatVersion. Throws when they do not fit.
 */
export function olderCopy(text) {
  const file = JSON.parse(text);
  const { obj } = narrowIds(file, { ids: (file.features || []).map((f) => idNumber(f?.id)), limit: OLD_LIMIT_9 });
  delete obj.formatVersion;
  if (obj.filaments) { delete obj.filaments; obj.version = fileVersion(obj); }   // 0.15 MW.796: 0.10 and older read no filament numbers
  if (Object.values(obj.bodyInfo || {}).some((e) => e?.material)) { for (const [id, e] of Object.entries(obj.bodyInfo)) { delete e.material; if (!Object.keys(e).length) delete obj.bodyInfo[id]; } obj.version = fileVersion(obj); }   // 0.15 MW.798: 0.10 and older read no body materials
  obj.seq = maxOf((obj.features || []).map((f) => idNumber(f?.id))) + 1;
  return JSON.stringify(obj, null, 1);
}

// ---------------------------------------------------------------- studies (per-workspace data, version 3)
const STUDY_READERS = new Map();   // key → reader(raw, { ids, part }) → clean value, or throws Error with a plain message
export const STUDY_KEY = /^[a-z][a-z0-9-]{0,30}$/;
/** A workspace's reader for its key of part.studies (untrusted input: range-check everything, return a clean copy). */
export function registerStudyReader(key, fn) {
  if (!STUDY_KEY.test(key) || typeof fn !== 'function') throw new Error('registerStudyReader(key, fn): bad key or reader.');   // i18n-ignore: developer error
  if (STUDY_READERS.has(key)) throw new Error(`A study reader for "${key}" is already registered.`);   // i18n-ignore: developer error (two modules register one key)
  STUDY_READERS.set(key, fn);
}
export const studyKeys = () => [...STUDY_READERS.keys()];
/** part.studies[key] (undefined when absent). */
export const study = (part, key) => part.studies?.[key];
/** Set (value) or remove (undefined/null) part.studies[key]; an empty studies object is removed. Use inside commit(). */
export function setStudy(part, key, value) {
  if (!STUDY_READERS.has(key)) throw new Error(`No study reader is registered for "${key}".`);   // i18n-ignore: developer error
  if (value === undefined || value === null) { if (part.studies) delete part.studies[key]; }
  else (part.studies ||= {})[key] = value;
  if (part.studies && !Object.keys(part.studies).length) delete part.studies;
}

function readStudies(s, part, ids) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error(t('model.part.file.studies_bad'));
  const keys = Object.keys(s);
  if (!keys.length) return;
  if (keys.length > 32) throw new Error(t('model.part.file.too_many_studies'));
  const out = {};
  for (const k of keys) {
    const fn = STUDY_KEY.test(k) && STUDY_READERS.get(k);
    if (!fn) throw new Error(t('model.part.file.unknown_study', { key: text(k, 40) }));
    const v = fn(s[k], { ids, part });
    if (v !== undefined && v !== null) out[k] = v;
  }
  if (Object.keys(out).length) part.studies = out;
}

// ---------------------------------------------------------------- reading untrusted files

const num = (v, lo = -1e9, hi = 1e9) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x)) && Math.hypot(...v) <= 1e9;
const ID = /^f\d{1,16}$/;
const text = (s, max = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
const NAME_RE = /^f\d{1,16}\.[a-z]+(:[A-Za-z0-9_:-]{1,40})?([@~]f\d{1,16}(#(\d{1,4}|m))?){0,24}$/;
const goodName = (n) => typeof n === 'string' && n.length <= 400 && NAME_RE.test(n);

export function readPlane(p, ids, types = null) {
  if (!p || typeof p !== 'object') throw new Error(t('model.part.file.plane_missing'));
  if (p.kind === 'ref' && ids.has(p.feature) && (!types || types.get(p.feature) === 'plane')) return { kind: 'ref', feature: p.feature };
  if (p.kind === 'base' && ['front', 'top', 'right'].includes(p.name)) return { kind: 'base', name: p.name };
  if (p.kind === 'face' && ids.has(p.feature) && ['start', 'end', 'side'].includes(p.face)) {
    const r = { kind: 'face', feature: p.feature, face: p.face };
    if (p.face === 'side') { if (typeof p.entity !== 'string' || p.entity.length > 40) throw new Error(t('model.part.file.face_bad')); r.entity = p.entity; }
    return r;
  }
  if (p.kind === 'face' && p.face === 'flat' && ids.has(p.feature) && /^\d{1,5}$/.test(String(p.entity))) return { kind: 'face', feature: p.feature, face: 'flat', entity: String(p.entity) };
  if (p.kind === 'face' && p.face === 'named' && goodName(p.name) && ids.has(nameFeatures(p.name)[0])) return { kind: 'face', feature: nameFeatures(p.name)[0], face: 'named', name: p.name };
  if (p.kind === 'fixed' && vec3(p.o) && vec3(p.n) && Math.hypot(...p.n) > 1e-9) return { kind: 'fixed', o: [...p.o], n: [...p.n] };
  throw new Error(t('model.part.file.plane_bad'));
}

/** 0.13 MW.5: a pattern's skip list (whole copy numbers 1 .. 1000); a damaged list is refused, not dropped (the copies would come back). */
function readSkip(f, g) {
  if (f.skip === undefined) return;
  if (!Array.isArray(f.skip) || f.skip.length > 1000 || !f.skip.every((n) => Number.isInteger(n) && n >= 1 && n <= 1000)) throw new Error(t('skip.err.file', { name: g.name }));
  const l = cleanSkip(f.skip);
  if (l.length) g.skip = l;
}

function readDir(d, ids, types = null) {
  if (!d || typeof d !== 'object') throw new Error(t('model.part.file.dir_missing'));
  if (d.kind === 'ref' && ids.has(d.feature) && (!types || ['axis', 'plane'].includes(types.get(d.feature)))) return { kind: 'ref', feature: d.feature };
  if (d.kind === 'world' && ['x', 'y', 'z'].includes(d.axis)) return { kind: 'world', axis: d.axis };
  if (d.kind === 'line' && ids.has(d.sketch) && typeof d.entity === 'string' && d.entity.length <= 40) return { kind: 'line', sketch: d.sketch, entity: d.entity };
  if (d.kind === 'axis' && ids.has(d.feature)) return { kind: 'axis', feature: d.feature };
  if (d.kind === 'fixed' && vec3(d.o) && vec3(d.d) && Math.hypot(...d.d) > 1e-9) return { kind: 'fixed', o: [...d.o], d: [...d.d] };
  throw new Error(t('model.part.file.dir_bad'));
}

/** Check an opened file; returns a clean part or throws Error with a plain message. */
/** 0.13 MW.20: what the last readPart dropped from `folders`: [{ key, vars }] (the opener says it in words). */
let folderNotes = [];
export const lastFolderNotes = () => folderNotes;
/** A step's kept comments (the Code view, 0.16 MW.936): { lead: [line], in: [[key, [line]]], trail: [[key, comment]] }; only comment and blank lines. */
function readCodeNote(n) {
  if (!n || typeof n !== 'object') return null;
  const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000a-\u001f\u007f]/g, '').slice(0, 2000);
  const lines = (a) => (Array.isArray(a) ? a.slice(0, 500).map(clean).filter((l) => !l.trim() || l.trim().startsWith('#')) : []);
  const out = {};
  if (Array.isArray(n.lead)) out.lead = lines(n.lead);
  if (Array.isArray(n.in)) { const v = n.in.slice(0, 500).filter(Array.isArray).map(([k, a]) => [clean(k), lines(a)]); if (v.length) out.in = v; }
  if (Array.isArray(n.trail)) { const v = n.trail.slice(0, 500).filter((x) => Array.isArray(x) && clean(x[1]).startsWith('#')).map(([k, c]) => [clean(k), clean(c)]); if (v.length) out.trail = v; }
  return Object.keys(out).length ? out : null;
}

export function readPart(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { throw new Error(t('model.part.file.not_json')); } }
  if (!j || j.format !== FORMAT) throw new Error(t('model.part.file.not_partcraft'));
  if (!Number.isInteger(j.version) || j.version < 1) throw new Error(t('model.part.file.no_version'));
  if (j.version > VERSION) throw new Error(t('model.part.file.newer', { v: j.version, max: VERSION }));
  if (!Array.isArray(j.features) || j.features.length > 2000) throw new Error(t('model.part.file.no_features'));
  const part = newPart(text(j.name) || 'Part1');
  if (num(j.resolution, 8, 512)) part.resolution = Math.round(j.resolution);
  if (KERNEL_CHOICES.includes(j.kernel)) part.kernel = j.kernel;   // the kernel the part names (no file version: an older reader ignores the key)
  if (j.combView && typeof j.combView === 'object') { const lv = j.combView.len, dn = j.combView.dens; part.combView = { len: Number.isFinite(lv) ? Math.max(0.02, Math.min(0.5, lv)) : 0.1, dens: Number.isFinite(dn) ? Math.round(Math.max(8, Math.min(256, dn))) : 64 }; }   // 0.14 MW.535: tooth length and density of every comb (no file version: an older reader ignores the key)
  if (j.designKind === 'both') part.designKind = 'both';   // 0.15 MW.392: Part and assembly (design-kind.js; an older reader ignores the key)
  if (j.mirrored === true) part.mirrored = true;   // 0.14 MW.232: built, then mirrored (mirror-build.js)
  { const h = j.imported ? readImported(j.imported) : null; if (h) part.imported = h; }   // the history of an opened file, to read (no file version: an older reader ignores the key)
  { const rep = j.openReport ? readReportObject(j.openReport) : null; if (rep) part.openReport = rep; }   // 0.14 MW.391: the latest Open report travels with the part (no file version: an older reader ignores the key)
  { const p = j.pmi ? cleanPmi(j.pmi) : null; if (p) part.pmi = p; }   // 0.16 MW.952: the callouts an opened file draws (no file version: an older reader ignores the key)
  const ids = new Set();
  const types = new Map();
  const dc = { ids, types, goodName, nameFeatures, readPlane, readDir };
  adoptPartForms(j.ownForms);   // 0.16: forms of your own (an older reader ignores the key)
  adoptPartSizes(j.threadSizes);   // 0.14 MW.508: the sizes of your own the part's threads use, before its threads are read (no file version: an older reader ignores the key)
  let maxN = 0;
  for (const f of j.features) {
    if (!f || !ID.test(f.id) || ids.has(f.id) || !FEATURE_LABELS[f.type]) throw new Error(t('model.part.file.feature_bad'));
    const g = { id: f.id, type: f.type, name: text(f.name, 60) || f.id };
    if (f.suppressed === true) g.suppressed = true;
    { const when = cleanWhen(f.buildWhen); if (when) g.buildWhen = when; }   // 0.14 MW.227
    // keys: model.file.bad.* = "{name}: … is bad."
    const need = (cond, key, fills) => { if (!cond) throw new Error(t(key, { name: g.name, ...fills })); };
    const sketchRef = () => { need(ids.has(f.sketch) && part.features.find((x) => x.id === f.sketch)?.type === 'sketch', 'model.file.bad.its_sketch'); return f.sketch; };
    switch (f.type) {
      case 'sketch': g.plane = readPlane(f.plane, ids, types); g.sketch = readSketch(f.sketch, { copies: true }); { const c = readColor(f.color); if (c) g.color = c; } if (f.nopick === true) g.nopick = true; if (f.hidden === true) g.hidden = true; break;   // 0.16 MW.1132: a hidden sketch
   // 0.14 MW.162: a bad color is dropped; no file version (an older reader ignores the key)
      case 'extrude':
        g.sketch = sketchRef(); need(['add', 'cut', 'intersect', 'new'].includes(f.op), 'model.file.bad.the_operation'); need(['blind', 'mid', 'through', 'upto', 'next', 'vertex', 'offset'].includes(f.end), 'model.file.bad.the_end_condition'); need(num(f.depth, 1e-6, 1e6), 'model.file.bad.the_depth');
        Object.assign(g, { op: f.op, end: f.end, depth: f.depth, reverse: f.reverse === true }); if (f.keepRemoved === true && f.op === 'cut') g.keepRemoved = true; readDesign(f, g, dc); break;
      case 'revolve':
        g.sketch = sketchRef(); need(['add', 'cut', 'intersect', 'new'].includes(f.op), 'model.file.bad.the_operation'); need(num(f.angle, 1e-3, 360), 'model.file.bad.the_angle'); need(f.axis === null || f.axis === undefined || typeof f.axis === 'string' || typeof f.axis === 'object', 'model.file.bad.the_axis');
        Object.assign(g, { op: f.op, angle: f.angle, axis: f.axis && typeof f.axis === 'object' ? readDir(f.axis, ids, types) : f.axis ?? null }); if (f.keepRemoved === true && f.op === 'cut') g.keepRemoved = true; readStart(f, g, dc, true); readThin(f, g); readRevolveEnd(f, g, dc); break;
      case 'hole':
        g.sketch = sketchRef(); need(HOLE_KINDS.includes(f.kind), 'model.file.bad.the_hole_type');
        for (const k of ['d', 'depth', 'cboreD', 'cboreDepth']) need(num(f[k], 1e-6, 1e6), 'model.file.bad.field', { field: k });
        Object.assign(g, { kind: f.kind, d: f.d, depth: f.depth, through: f.through === true, cboreD: f.cboreD, cboreDepth: f.cboreDepth, reverse: f.reverse === true }); readDesign(f, g, dc); readHoleThread(f, g); readHoleGap(f, g); readFar(f, g, need); break;   // 0.14 MW.189: the far side
      case 'lpattern':
        need(Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s)), 'model.file.bad.the_features_to_pattern'); need(Number.isInteger(f.count) && f.count >= 1 && f.count <= 1000, 'model.file.bad.the_count'); need(num(f.spacing, -1e6, 1e6), 'model.file.bad.the_spacing');
        Object.assign(g, { seeds: [...f.seeds], dir: readDir(f.dir, ids), count: f.count, spacing: f.spacing, reverse: f.reverse === true });
        if (f.count2 !== undefined && f.count2 !== null && f.count2 !== 1) {   // 0.13 ORS4.28: a second direction (written only when used)
          need(Number.isInteger(f.count2) && f.count2 >= 2 && f.count2 <= 1000 && f.count * f.count2 <= 100000, 'model.file.bad.the_count'); need(num(f.spacing2, -1e6, 1e6), 'model.file.bad.the_spacing');
          Object.assign(g, { dir2: readDir(f.dir2, ids), count2: f.count2, spacing2: f.spacing2 });
        }
        readPatternExtent(f, g, { plane: (x) => readPlane(x, ids, types), point: makeReaders(dc).pointRef });   // 0.14 MW.171
        readPatternLayers(f, g, { dir: (x) => readDir(x, ids) });   // 0.16 MW.1020
        readSkip(f, g); readBodies(f, g, dc, makeReaders(dc)); break;
      case 'cpattern':
        need(Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s)), 'model.file.bad.the_features_to_pattern'); need(Number.isInteger(f.count) && f.count >= 1 && f.count <= 1000, 'model.file.bad.the_count'); need(num(f.angle, 1e-3, 360), 'model.file.bad.the_angle');
        Object.assign(g, { seeds: [...f.seeds], axis: readDir(f.axis, ids), count: f.count, angle: f.angle, reverse: f.reverse === true }); readPatternLayers(f, g, {}); readPatternRings(f, g); readSkip(f, g); readBodies(f, g, dc, makeReaders(dc)); break;
      case 'pointpattern':   // 0.14 MW.540
        need(Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s)), 'model.file.bad.the_features_to_pattern');
        need(f.sketch === null || f.sketch === undefined || (typeof f.sketch === 'string' && ids.has(f.sketch)), 'model.file.bad.its_sketch');
        Object.assign(g, { seeds: [...f.seeds], sketch: f.sketch ?? null, centers: f.centers === true }); readSkip(f, g);
        { const values = cleanValues(f.values); if (values) g.values = values; }   // 0.15 MW.783: sizes per copy
        break;
      case 'mirror':
        need(f.seeds === 'body' || (Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s))), 'model.file.bad.what_to_mirror');
        Object.assign(g, { seeds: f.seeds === 'body' ? 'body' : [...f.seeds], plane: readPlane(f.plane, ids) }); break;
      case 'fillet': case 'chamfer': {
        need(Array.isArray(f.edges) && f.edges.length <= 2000, 'model.file.bad.its_edge_list');
        g.edges = f.edges.map((e) => {
          need(e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every(goodName) && e.faces.every((n) => nameFeatures(n).every((x) => ids.has(x))), 'model.file.bad.an_edge_reference');
          need(e.at === undefined || vec3(e.at), 'model.file.bad.an_edge_position');
          return { faces: [...e.faces], ...(e.at ? { at: [...e.at] } : {}) };
        });
        if (f.edgeRule !== undefined) { need(typeof f.edgeRule === 'string' && f.edgeRule.length > 0 && f.edgeRule.length <= 500, 'model.file.bad.a_rule'); g.edgeRule = f.edgeRule; }   // 0.14 MW.309: edges found by rule at every rebuild
        if (f.type === 'chamfer' && f.mode === 'corner') {   // MW.769: corners, each kept by the three faces that meet there
          need(f.corners === undefined || (Array.isArray(f.corners) && f.corners.length <= 2000), 'model.file.bad.a_corner_reference');
          g.corners = (f.corners || []).map((c) => {
            need(c && Array.isArray(c.faces) && c.faces.length === 3 && c.faces.every(goodName) && c.faces.every((n) => nameFeatures(n).every((x) => ids.has(x))), 'model.file.bad.a_corner_reference');
            need(c.at === undefined || vec3(c.at), 'model.file.bad.a_corner_reference');
            return { faces: [...c.faces], ...(c.at ? { at: [...c.at] } : {}) };
          });
        }
        const key = f.type === 'fillet' ? 'r' : 'd';
        need(num(f[key], 1e-6, 1e5), f.type === 'fillet' ? 'model.file.bad.the_radius' : 'model.file.bad.the_distance');
        g[key] = f[key]; readDesign(f, g, dc);
        if (f.run === true) g.run = true;   // MW.817: carries on into the edge's other pieces
        if (f.keep === true && f.type === 'fillet' && g.by === undefined && g.r2 === undefined && g.full === undefined) g.keep = true;   // MW.895: a round past the narrow face beside its edge
        break;
      }
      case 'form': case 'patch': case 'surfloft': case 'stitch': case 'thicken': case 'offsetsurf': case 'extendsurf': case 'trimsurf': case 'gordon':
        readSurface(f, g, dc); break;
      case 'plane': case 'axis': case 'point': case 'sweep': case 'pipe': case 'loft': case 'draft':
        readDesign(f, g, dc); break;
      case 'combine': case 'movebody': case 'scalebody': case 'pathpattern': case 'split': case 'separate': case 'offsetbody': case 'removebody': case 'envelope': case 'cells': case 'web': case 'panels': case 'slidepocket': case 'boundaryfill': case 'weld':
        if (f.type === 'pathpattern') readSkip(f, g);   // 0.14 MW.540
        readBodies(f, g, dc, makeReaders(dc)); break;
      case 'sheetbase': case 'sheetflange': case 'sheetcontour': case 'sheetmiter': case 'sheethem': case 'sheetjog': case 'sheetbend': case 'sheetcorner': case 'sheetconvert': case 'sheetrip': case 'sheetseam': case 'sheetjoin': case 'sheetform':   // ORS4.3, MW.277, MW.484
        readSheet(f, g, dc, makeReaders(dc)); break;
      case 'member':
        readMember(f, g, dc); break;
      case 'generated':
        readGenerated(f, g, dc); break;
      case 'addonfeature':   // 0.12 ORS4.18: kept whether or not the add-on is here
        readAddonFeature(f, g, ids, types, need); readScriptFeature(f, g, need); break;   // 0.14 MW.434: a script step is the same form with its text
      case 'rib':
        readRib(f, g, dc); break;
      case 'thread':
        readThread(f, g, dc, makeReaders(dc)); break;
      case 'helix': case 'coil':   // 0.13 MW.2
        readHelix(f, g, dc, makeReaders(dc)); break;
      case 'cornerrelief':   // 0.13 MW.19
        readCornerRelief(f, g, dc); break;
      case 'cellgrid':   // 0.13 MW.27
        readCellgrid(f, g, dc); break;
      case 'kerfbend':   // 0.14 MW.184
        readKerfbend(f, g, dc, makeReaders(dc)); break;
      case 'tabslot':   // 0.15 MW.753
        readTabSlot(f, g, dc); break;
      case 'lipgroove':   // 0.14 MW.148
        readLipgroove(f, g, dc); break;
      case 'cutter':   // 0.13 MW.56
        g.sketch = sketchRef(); readCutter(f, g, dc); break;
      case 'boxlid':   // 0.13 MW.21
        readBoxlid(f, g, dc, goodName, nameFeatures); break;
      case 'gear':   // 0.13 MW.18
        readGear(f, g, dc); break;
      case 'hardware':   // 0.13 MW.30
        readHardware(f, g, dc); break;
      case 'knurl':   // 0.13 MW.18
        readKnurl(f, g, dc); break;
      case 'edgeprofile':   // 0.15 MW.335
        readEdgeprofile(f, g, dc); break;
      case 'outlines':   // 0.14 MW.387
        readOutlines(f, g, dc); break;
      case 'dome':   // 0.13 MW.43
        readDome(f, g, dc); break;
      case 'resizehole':   // 0.15 MW.811
        readResizehole(f, g, dc); break;
      case 'splitface':   // 0.15 MW.820
        readSplitface(f, g, dc); break;
      case 'moveface':   // 0.15 MW.790
        readMoveface(f, g, dc); break;
      case 'offsetface': case 'mergefaces':   // 0.15 ORS4.27
        readDirectface(f, g, dc); break;
      case 'scaleface':   // 0.14 MW.400
        readScaleface(f, g, dc); break;
      case 'deform':   // 0.14 MW.288
        readDeform(f, g, dc); break;
      case 'qrcode':   // 0.15 MW.648
        readQrcode(f, g, dc); break;
      case 'emboss':   // 0.13 ORS4.26
        g.sketch = sketchRef(); readEmboss(f, g, dc); break;
      case 'shape':   // 0.13 MW.17
        readShape(f, g, dc); break;
      case 'heal':   // 0.16 MW.1086
        readHeal(f, g, need, num); break;
      case 'defeature':   // 0.13 MW.14
        need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
        g.faces = f.faces.map((r) => {
          need(r && goodName(r.name) && nameFeatures(r.name).every((x) => ids.has(x)), 'model.file.bad.a_face_reference');
          need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
          return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
        });
        need(num(f.limit, 1e-6, 1e5), 'model.file.bad.the_size');
        Object.assign(g, { find: f.find === true, limit: f.limit, holes: f.holes !== false, bosses: f.bosses !== false, fillets: f.fillets !== false, chamfers: f.chamfers !== false }); break;
      case 'shell':
        need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
        g.faces = f.faces.map((r) => {
          need(r && goodName(r.name) && nameFeatures(r.name).every((x) => ids.has(x)), 'model.file.bad.a_face_reference');
          need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
          return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
        });
        if (f.faceRule !== undefined) { need(typeof f.faceRule === 'string' && f.faceRule.length > 0 && f.faceRule.length <= 500, 'model.file.bad.a_rule'); g.faceRule = f.faceRule; }   // 0.14 MW.309
        need(num(f.t, 1e-6, 1e5), 'model.file.bad.the_thickness');
        if (f.walls !== undefined) {   // 0.15 MW.894: a wall thickness of its own for picked flat faces
          need(Array.isArray(f.walls) && f.walls.length <= 500, 'model.file.bad.its_wall_list');
          const seen = new Set();
          g.walls = f.walls.map((r) => {
            need(r && goodName(r.name) && nameFeatures(r.name).every((x) => ids.has(x)), 'model.file.bad.a_face_reference');
            need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
            need(num(r.t, 1e-6, 1e5), 'model.file.bad.the_thickness');
            need(!seen.has(r.name) && !g.faces.some((o) => o.name === r.name), 'model.file.bad.a_wall_twice');
            seen.add(r.name);
            return { name: r.name, ...(r.at ? { at: [...r.at] } : {}), t: r.t };
          });
          if (!g.walls.length) delete g.walls;
        }
        Object.assign(g, { t: f.t, outward: f.outward === true }); break;
      case 'import':
        if (f.mesh !== undefined) {
          // a body from a mesh (D7.49): the mesh checked in full (counts, every index, every number), then the small fields
          need(!f.step, 'model.file.bad.its_mesh');   // (addFeature's defaults leave step '')
          let dm = null;
          try { dm = decodeMesh(f.mesh); } catch { need(false, 'model.file.bad.its_mesh'); }
          need(f.units === undefined || Object.hasOwn(UNITS, f.units), 'model.file.bad.its_units');
          need(f.op === undefined || ['add', 'cut', 'intersect'].includes(f.op), 'model.file.bad.the_operation');
          Object.assign(g, { file: text(f.file, 200), mesh: { nv: f.mesh.nv, nt: f.mesh.nt, v: f.mesh.v, i: f.mesh.i, ...(dm && dm.round ? { s: dm.round.surfs, f: f.mesh.f, ...(dm.tol ? { t: dm.tol } : {}) } : {}) }, units: f.units || 'mm', up: f.up === 'y' ? 'y' : 'z', op: f.op || 'add', ...(f.reference === true ? { reference: true } : {}), ...(f.fixed === true ? { fixed: true } : {}) });   // s, f (0.9.1)   // reference: 0.14 MW.248, imported as a reference body (file version 35): a STEP file's exact round surfaces, kept only when they check out
          if (typeof f.link === 'string' && /^[A-Za-z0-9_.:{}-]{1,200}$/.test(f.link)) g.link = f.link;   // 0.9 SU.810b: what a live link brought (link-pc.js)
          const rep = readReport(f.report);
          if (rep) g.report = rep;
          if (f.healExact && typeof f.healExact === 'object') {   // 0.16 MW.1187: what Heal did on the file's exact faces (heal-exact.js); numbers only, an older reader ignores the key
            const h = {};
            for (const k of ['loopsClosed', 'loopsTurned', 'facesTurned', 'shellsTurned', 'smallEdges', 'facesDropped', 'sewn', 'shellsClosed', 'freeBefore', 'freeAfter', 'volumeBefore', 'volumeAfter', 'joinDist']) if (Number.isFinite(f.healExact[k])) h[k] = f.healExact[k];
            if (f.healExact.method === 'exact' || f.healExact.method === 'surface') h.method = f.healExact.method;
            if (Object.keys(h).length) g.healExact = h;
          }
          if (Array.isArray(f.userText)) {   // 0.14 MW.415: user text read from a .3dm, read only here ([{ name, key, value }])
            const ut = f.userText.filter((x) => x && typeof x.key === 'string' && typeof x.value === 'string').slice(0, 500).map((x) => ({ name: text(typeof x.name === 'string' ? x.name : '', 120), key: text(x.key, 200), value: text(x.value, 4000) }));
            if (ut.length) g.userText = ut;
          }
          { const sty = readImportStyles(f, f.mesh.nt); if (sty.solids) g.solids = sty.solids; if (sty.fcol) g.fcol = sty.fcol; }
          if (Array.isArray(f.refSolids) && g.solids && g.op === 'add' && g.reference !== true) { const ks = [...new Set(f.refSolids.filter((k) => Number.isInteger(k) && k >= 0 && k < g.solids.length))].sort((x, y) => x - y); if (ks.length && ks.length < g.solids.length + 1) g.refSolids = ks; }   // 0.14 MW.248: solids kept apart as reference bodies (default kernel; file version 35)   // 0.12: the names and colours an add-on's STEP reader gave (older files have none)
          break;
        }
        need(typeof f.step === 'string' && f.step.length <= 60 * 1024 * 1024 && /^\s*ISO-10303-21;/.test(f.step), 'model.file.bad.its_step_data');
        Object.assign(g, { file: text(f.file, 200), step: f.step, up: f.up === 'y' ? 'y' : 'z' }); break;
    }
    if (f.followWall === true && FOLLOW_TYPES.includes(g.type)) g.followWall = true;   // ORS4.29
    if (typeof f.picture === 'string' && /^[A-Za-z_]\w{0,39}$/.test(f.picture) && PICTURE_FEATURES.includes(g.type)) g.picture = f.picture;   // 0.15 MW.690
    ids.add(g.id);
    types.set(g.id, g.type);
    maxN = Math.max(maxN, +g.id.slice(1));
    { const note = readCodeNote(f.codeNote); if (note) g.codeNote = note; }   // 0.16 MW.936
    part.features.push(g);
  }
  part.seq = maxN + 1;
  if (j.codeNotes && typeof j.codeNotes === 'object') {   // 0.16 MW.936: comments kept with lines that are not steps (no file version: an older reader ignores the key)
    const notes = Object.entries(j.codeNotes).slice(0, 2000).map(([k, v]) => [k === '\nend' ? k : text(k, 200), readCodeNote(v)]).filter(([k, v]) => k && v);
    if (notes.length) part.codeNotes = Object.fromEntries(notes);
  }
  { const sb = readBlocks(j.sketchBlocks); if (sb.length) part.sketchBlocks = sb; j.features.forEach((rf, i) => { const g = part.features[i]; if (g && g.type === 'sketch' && rf.sketch && Array.isArray(rf.sketch.blocks)) readInstances(g.sketch, rf.sketch.blocks, sb); }); }   // 0.14 MW.334: sketch blocks (no file version: see sketch-block.js)
  if (j.drawing !== undefined && j.drawing !== null) part.drawing = readDrawing(j.drawing);
  if (j.studies !== undefined && j.studies !== null) readStudies(j.studies, part, ids);
  if (j.material !== undefined && j.material !== null) part.material = readMaterial(j.material);   // 0.4 P14: { name, density g/cm³ } (bom.js)
  if (j.props !== undefined && j.props !== null) { const pr = readProps(j.props); if (pr) part.props = pr; }   // 0.14 MW.146: a field that is not right is refused in words
  if (j.mate !== undefined && j.mate !== null) { const mr = readMate(j.mate, readPlane, ids); if (mr) part.mate = mr; }   // ORS4.16: how it mates in an assembly (no version bump: an older PartCraft opens the part without it)
  if (j.stdPart !== undefined && j.stdPart !== null) { const sp = readStdPart(j.stdPart); if (sp) part.stdPart = sp; }   // ORS4.16
  if (j.codePart !== undefined && j.codePart !== null) { const cp = readCodePart(j.codePart); if (cp) part.codePart = cp; }   // 0.14 MW.454: the ordering code and its template (no version bump: an older PartCraft ignores the key)
  if (Array.isArray(j.codeTemplates)) { const ct = readTemplates(j.codeTemplates); if (ct.length) part.codeTemplates = ct; }   // 0.14 MW.454: the code templates saved in the file
  if (j.addonBodies !== undefined && j.addonBodies !== null) { const ab = readAddonBodies(j.addonBodies); if (ab) part.addonBodies = ab; }
  if (j.addonData !== undefined && j.addonData !== null) { const ad = readAddonData(j.addonData); if (ad) part.addonData = ad; }   // 0.12 EC.22 (no version bump: an older PartCraft opens the part without it)
  if (j.refpics !== undefined && j.refpics !== null) { const rp = readRefPics(j.refpics, j.refpicData); if (rp.refpics) { part.refpics = rp.refpics; part.refpicData = rp.refpicData; } }   // 0.14 MW.206: a damaged picture is left out
  if (j.bodyInfo !== undefined && j.bodyInfo !== null) { const bi = readBodyInfo(j.bodyInfo, ids, readMaterial); if (bi) part.bodyInfo = bi; }
  if (j.fileColours === false) part.fileColours = false;   // 0.14 MW.418: the file's colours of an imported STEP are not shown (no version bump: an older PartCraft shows them)
  if (j.exportVisibleOnly === true) part.exportVisibleOnly = true;   // 0.13 ORS4.45: exports leave hidden bodies out (bodies.js; file version 8)
  folderNotes = [];
  { const cs = readComponents(j.components); if (cs.length) part.components = cs; }   // 0.16 MW.933: component definitions (no file version: the steps are ordinary)
  if (j.folders !== undefined && j.folders !== null) { const fr = HF.read(j.folders, part, readUse); folderNotes = fr.notes; if (fr.folders.length) part.folders = fr.folders; }   // 0.13 MW.20: a broken folder is dropped, with a note
  if (j.expects !== undefined && j.expects !== null) { const ex = cleanExpects(j.expects); if (ex.list.length) part.expects = ex.list; }   // 0.13 MW.52: a broken one is dropped
  if (j.askPins !== undefined && j.askPins !== null) { const pl = cleanPins(j.askPins); if (pl.length) part.askPins = pl; }   // 0.15 MW.604: the pinned set for the assistant (no file version: an older reader ignores the key)
  { const ff = cleanFontFiles(j.fontFiles); if (ff.list.length) part.fontFiles = ff.list; if (ff.dropped) folderNotes = [...folderNotes, { key: 'model.sketch.text.file_dropped', vars: { n: ff.dropped } }]; }   // 0.15 MW.708
  { const at = cleanAttachments(j.attachments); if (at.list.length) part.attachments = at.list; if (at.dropped) folderNotes = [...folderNotes, { key: 'attach.open.dropped', vars: { n: at.dropped } }]; }   // 0.15 MW.691: a damaged or too large one is left out, with a line
  if (j.notes !== undefined && j.notes !== null) { const nl = cleanNotes(j.notes); if (nl.length) part.notes = nl; }   // 0.13 MW.65: a broken note is dropped
  { const fc = cleanFaceColors(j.faceColors); if (fc.length) part.faceColors = fc; }   // 0.15 MW.746
  { const fl = cleanFilaments(j.filaments); if (Object.keys(fl).length) part.filaments = fl; }   // 0.15 MW.796: filament numbers per color (file version 109)
  if (j.decals !== undefined && j.decals !== null) { const dc = cleanDecals(j.decals); if (dc) part.decals = dc; }   // 0.14 MW.333: a broken decal is dropped
  if (j.annotations !== undefined && j.annotations !== null) { const al = cleanAnnotations(j.annotations); if (al.length) part.annotations = al; }   // 0.14 MW.405: a broken one is dropped
  if (j.checks !== undefined && j.checks !== null) { const cl = cleanChecks(j.checks); if (cl.length) part.checks = cl; if (cl.length && j.checksAuto === true) part.checksAuto = true; }   // 0.14 MW.397: a broken check is dropped
  if (j.sheetCheck !== undefined && j.sheetCheck !== null) { const sc = cleanSheetCheck(j.sheetCheck); if (sc) part.sheetCheck = sc; }   // 0.14 MW.294: the Check sheet metal limits table and stock size (no file version: an older reader ignores the key)
  if (j.makeRules !== undefined && j.makeRules !== null) { const ml = cleanMakeRules(j.makeRules); if (ml.length) part.makeRules = ml; }   // 0.14 MW.361: the part's own rule sets (no file version: an older reader ignores the key)
  { const cs = cleanConnectors(j.connectors); if (cs.length) part.connectors = cs; }   // 0.14 MW.370
  if (j.measureUnits !== undefined && j.measureUnits !== null) { const u = readUnits(j.measureUnits, true); if (u) part.measureUnits = u; }   // 0.14 MW.256: the unit Measure answers in (no file version: an older reader ignores the key)
  if (j.sizeUnits !== undefined && j.sizeUnits !== null) { const u = readUnits(j.sizeUnits, true); if (u && (u.unit !== 'mm' || u.places !== undefined)) part.sizeUnits = u; }   // 0.14 MW.358: the unit the size boxes show and take (no file version: an older reader ignores the key and shows millimeters)
  if (j.ownUnit !== undefined && j.ownUnit !== null) { const u = readOwnUnit(j.ownUnit); if (u) part.ownUnit = u; }   // 0.15 MW.620: the named unit, kept while another unit shows (no file version)
  if (j.sketchGrid !== undefined && j.sketchGrid !== null) { const g = readGrid(j.sketchGrid); if (g) part.sketchGrid = g; }   // 0.15 MW.620: a sketch grid spacing of one's own (no file version)
  if (j.webPage !== undefined && j.webPage !== null) { const wp = cleanWebPage(j.webPage); if (wp) part.webPage = wp; }   // 0.14 MW.157: the last choices of Save as a web page
  if (j.paramSweep !== undefined && j.paramSweep !== null) { const ps = cleanSweep(j.paramSweep); if (ps) part.paramSweep = ps; }   // 0.14 MW.263: the last parameter sweep's settings (no file version: an older reader ignores the key)
  if (j.savedViews !== undefined && j.savedViews !== null) {   // 0.14 MW.160: a list that is not right is left out, with a line
    const sv = readViews(j.savedViews);
    if (sv.bad) folderNotes = [...folderNotes, { key: 'namedviews.open.dropped' }];
    else if (sv.views.length) { part.savedViews = sv.views; cleanViews(part, { body: (id) => bodyFeatures(id).every((x) => ids.has(x)), sketch: (id) => ids.has(id) }); }
  }
  { const h = readHome(j.homeView, part); if (h.home) part.homeView = h.home; else if (h.bad) folderNotes = [...folderNotes, { key: 'homeview.open.dropped' }]; }   // MW.664 (no file version: an older PartCraft opens the file without it)
  if (j.selSets !== undefined && j.selSets !== null) { const ss = readSelSets(j.selSets); if (ss.sets.length) part.selSets = ss.sets; }   // 0.14 MW.379: a damaged set or member is left out
  if (j.deleted !== undefined) { const dl = cleanDeleted(j.deleted); if (dl.length) part.deleted = dl; }   // 0.14 MW.295: the Deleted items list; optional, no file version (an older build ignores it), damaged entries are left out
  { const eos = cleanExportOnSave(j.exportOnSave); if (eos && eos.on) part.exportOnSave = eos; }   // 0.14 MW.590: Export on every save (export-on-save.js); an off or empty setting is left out
  if (j.printFindings !== undefined && j.printFindings !== null) { const pf = cleanKept(j.printFindings); if (pf) part.printFindings = pf; }   // 0.14 MW.239: a damaged record is left out
  if (typeof j.nozzle === 'number' && j.nozzle >= NOZZLE.min && j.nozzle <= NOZZLE.max) part.nozzle = j.nozzle;   // 0.14 MW.177: the nozzle width, mm (no file version: an older reader ignores the key)
  // params after the features: every equation must drive a number this file has (params-part.js targets)
  if (j.params !== undefined && j.params !== null) { const pp = readPartParams(j.params, part); if (pp) part.params = pp; }
  if (j.picParams !== undefined && j.picParams !== null) { const pl = readPicParams(j.picParams, part); if (pl.length) part.picParams = pl; }   // 0.15 MW.690
  if (part.picParams) j.features.forEach((rf, i) => { const g = part.features[i]; if (g?.type === 'sketch' && rf.sketch) readSlots(rf.sketch.pictures, g.sketch, part); });
  { const pg = readGroups(j.paramGroups, part.params?.vars || [], j.params?.vars); if (pg.length) part.paramGroups = pg; }   // 0.15 MW.673: parameter groups (no file version: nothing built changes; an older PartCraft lists the parameters ungrouped, and a part it saves again no longer has the groups)
  // configurations after the parameters: every value must name one of them (configs.js, 0.4 P18)
  if (j.configs !== undefined && j.configs !== null) { const cf = readConfigs(j.configs, part.params, part.features); if (cf) part.configs = cf; }
  if (j.rules !== undefined && j.rules !== null) { const rl = readRules(j.rules, part.params, part.features); if (rl) part.rules = rl; }   // 0.14 MW.145 (no version bump: an older reader ignores it)
  if (j.printChoice !== undefined && j.printChoice !== null) { const pc = cleanChoice(j.printChoice); if (pc) part.printChoice = pc; }   // 0.14 MW.369: the printer, nozzle and material kept with the part (a damaged record is left out; an older reader ignores the key)
  if (j.wallRule !== undefined && j.wallRule !== null) { const wr = readWallRule(j.wallRule); if (wr) part.wallRule = wr; }   // ORS4.29
  if (j.symmetryCheck !== undefined && j.symmetryCheck !== null) { const sy = cleanSymmetry(j.symmetryCheck); if (sy) part.symmetryCheck = sy; }   // 0.15 MW.729: the last Symmetry check's plane and tolerance (no file version: an older reader ignores the key)
  if (goodPrintClearance(j.printClearance)) { part.printClearance = j.printClearance; syncClearance(part); }   // 0.14 MW.176 (after params: an equation keeps its thread; no file version: an older reader ignores the key)
  if (j.bimLink !== undefined && j.bimLink !== null) { const bl = readBimLink(j.bimLink); if (bl) part.bimLink = bl; }
  if (j.stock !== undefined && j.stock !== null) { const st = cleanStock(j.stock); if (st.items.length) part.stock = st; }
  if (j.laser !== undefined && j.laser !== null) { const lj = cleanJob(j.laser); if (lj.layers.length) part.laser = lj; }   // 0.7 SU.772: the Laser program's settings   // 0.7 SU.755: offcut stock (nest/nest-stock.js)
  if (j.rollback === null || j.rollback === undefined) part.rollback = null;
  else if (Number.isInteger(j.rollback) && j.rollback >= 0 && j.rollback < part.features.length) part.rollback = j.rollback;
  rebaseChecks(part);   // 0.14 MW.397: the file's checks are of the part as it opens (reading puts a sketch's entities in order again)
  restoreLines(j.features, part.features);   // MW.946: which piece of a split face each reference means
  return part;
}

export const DRAWING_VIEWS = ['front', 'top', 'right'];
export const SHEET_KEYS = ['a4', 'a3', 'a2', 'a1', 'a0', 'ansi-a', 'ansi-b', 'ansi-c', 'ansi-d', 'ansi-e', 'a4x3', 'a4x4', 'a4x5', 'a3x3', 'a3x4'];   // drawing-papers.js PAPERS (a 'custom:…' key is a size of one's own)
export const SHEET_AUTO = 'auto';   // 0.8 EG.56: the sheet picks its own paper (drawing.js autoPaper)
/** Title block fields (part.drawing.title) and their longest text; date is Y-m-d. */
export const TITLE_FIELDS = { title: 60, number: 40, rev: 8, company: 60, material: 60, mass: 20, drawnBy: 40, checkedBy: 40, approvedBy: 40, date: 10, finish: 40, tolerance: 40 };
export const MAX_REVISIONS = 20;
export const DETAIL_SCALES = [2, 4, 5, 10];   // detail enlargement over the sheet scale (results stay ISO 5455 when the sheet's is)

/** The drawing settings of an untrusted file (section, detail, notes) or throws Error. */
export function readDrawing(d) {
  if (!d || typeof d !== 'object') throw new Error(t('model.part.file.drawing_bad'));
  const out = { section: null, detail: null, notes: [] };
  if (d.section) {
    if (!DRAWING_VIEWS.includes(d.section.of) || (d.section.at !== undefined && !num(d.section.at))) throw new Error(t('model.part.file.section_bad'));
    out.section = { of: d.section.of, ...(d.section.at !== undefined ? { at: d.section.at } : {}) };
  }
  if (d.detail) {
    const dt = d.detail;
    if (![...DRAWING_VIEWS, 'section'].includes(dt.of) || !Array.isArray(dt.at) || dt.at.length !== 2 || !dt.at.every((v) => num(v)) || !num(dt.r, 1e-3, 1e6) || !DETAIL_SCALES.includes(dt.scale)) throw new Error(t('model.part.file.detail_bad'));
    out.detail = { of: dt.of, at: [...dt.at], r: dt.r, scale: dt.scale };
    readDetailRegion(dt, out.detail, (c) => { if (!c) throw new Error(t('model.part.file.detail_bad')); });   // MW.661
  }
  if (d.notes !== undefined) out.notes = readNotes(d.notes);
  readViewSet(d, out);   // ORS4.12: added views, sheets, breaks, placements (drawing-model.js)
  // 0.4 P14: sheet size, title block, revisions (each written only when used)
  if (d.sheet !== undefined && d.sheet !== null) { if (!isPaperKey(d.sheet) && d.sheet !== SHEET_AUTO) throw new Error(t('file.drawing.sheet_bad')); if (d.sheet !== 'a3') out.sheet = d.sheet; }
  if (d.title !== undefined && d.title !== null) {
    if (typeof d.title !== 'object' || Array.isArray(d.title)) throw new Error(t('file.drawing.title_bad'));
    const tt = {};
    for (const [k, max] of Object.entries(TITLE_FIELDS)) {
      const v = d.title[k];
      if (v === undefined || v === null || v === '') continue;
      if (typeof v !== 'string') throw new Error(t('file.drawing.title_bad'));
      const c = text(v, max).trim();
      if (k === 'date' && c && !/^\d{4}-\d{2}-\d{2}$/.test(c)) throw new Error(t('file.drawing.date_bad'));
      if (c) tt[k] = c;
    }
    if (Object.keys(tt).length) out.title = tt;
  }
  // 0.4 P23: the hole table's view
  if (d.holeDims !== undefined && d.holeDims !== null) { if (typeof d.holeDims !== 'boolean') throw new Error(t('file.drawing.holes_bad')); if (d.holeDims) out.holeDims = true; }   // 0.8 EG.20: dimension the holes
  if (d.holeTable !== undefined && d.holeTable !== null) { if (typeof d.holeTable !== 'object' || !['front', 'top', 'right'].includes(d.holeTable.view)) throw new Error(t('file.drawing.holes_bad')); out.holeTable = { view: d.holeTable.view }; }
  if (d.revisions !== undefined && d.revisions !== null) {
    if (!Array.isArray(d.revisions) || d.revisions.length > MAX_REVISIONS) throw new Error(t('file.drawing.revisions_bad'));
    const rs = d.revisions.map((r) => {
      if (!r || typeof r !== 'object' || [r.rev, r.desc, r.date, r.by].some((v) => v !== undefined && typeof v !== 'string')) throw new Error(t('file.drawing.revisions_bad'));
      const date = text(r.date, 10).trim();
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(t('file.drawing.date_bad'));
      return { rev: text(r.rev, 8).trim(), desc: text(r.desc, 120).trim(), date, by: text(r.by, 40).trim(), ...(typeof r.rid === 'string' && /^r[1-9]\d{0,5}$/.test(r.rid) ? { rid: r.rid } : {}), ...(r.issued === true ? { issued: true } : {}) };   // ORS4.14: rid ties revision tags to the row
    });
    if (rs.length) out.revisions = rs;
  }
  // 0.16 MW.1016: the revision table's own columns (drawing-revtable.js)
  if (d.revTable !== undefined && d.revTable !== null) { const rv = readRevTable(d.revTable); if (!rv) throw new Error(t('file.drawing.revtable_bad')); out.revTable = rv; }
  return out;
}

/** How a part and an assembly are cut into chunks (lib/history): the lists of objects with an id are one chunk per object. */
export const HISTORY_SPEC = Object.freeze({ arrays: { features: 'id', instances: 'id', joints: 'id', refpics: 'id', refpicData: 'id', attachments: 'id', fontFiles: 'id', connectors: 'id' } });

/**
 * Undo history by change records (0.10 PERF.21; lib/history): a step holds the chunks one edit changed, not a copy of the part. The
 * app's way of working is kept: `push(doc, label)` BEFORE an edit; the changes are found when the next call comes (the next push, undo,
 * redo, or an autosave) and become that step. undo / redo put the chunks back into `doc` itself and return it as `{ part, label }`.
 * `limit` steps and at most `maxBytes` of changed chunks (the oldest go first, the newest MIN_STEPS always stay). `undoStack` and `redoStack`
 * may be kept and put back (Edit part inside an assembly) because the table that goes with them hangs on them.
 */
export class History {
  constructor(limit = 200, maxBytes = 96e6) {
    this.limit = limit; this.maxBytes = maxBytes;
    this.h = this._fresh();
  }
  _fresh() { return new ChunkHistory({ spec: HISTORY_SPEC, limit: this.limit, maxBytes: this.maxBytes, minSteps: History.MIN_STEPS }); }
  // The chunk table is taken from the document the first time it is needed (a stack that was just emptied has none yet).
  _ready(doc) { if (!this.h.cur.size) this.h.reset(doc); return this.h; }
  get undoStack() { return this.h.undoStack; }
  set undoStack(v) { if (v && v.history) this.h = v.history; else this.h = this._fresh(); }
  get redoStack() { return this.h.redoStack; }
  set redoStack(v) { if (v && v.history) this.h = v.history; else if (this.h.redoStack.length) this.h.redoStack.length = 0; }
  get bytes() { return this.h.bytes; }
  /** Call before an edit of `doc`. */
  push(doc, label) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    h.begin(label);
  }
  /** 0.14 MW.160: a change that is not an undo step (going to a saved view): the open step is closed first, so it does not take it. */
  adopt(doc, fn) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    const r = fn();
    h.sync(doc);
    return r;
  }
  /** What the last step has changed so far goes into the table (an autosave in the middle of an edit); the step stays open. */
  settle(doc) { this._ready(doc).sync(doc); }
  undo(doc) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    const label = h.undo(doc);
    return label === null ? null : { part: doc, label };
  }
  redo(doc) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    const label = h.redo(doc);
    return label === null ? null : { part: doc, label };
  }
  clear() { this.h = this._fresh(); }
  /** The newest `n` steps become one step labelled `label`: undo puts back the oldest values, redo the newest (0.15 MW.67: a script run). */
  squash(doc, n, label) {
    this.settle(doc);
    const st = this.undoStack;
    if (n < 1 || n > st.length) return;
    const run = st.splice(st.length - n, n), undo = new Map(), redo = new Map();
    for (const s of run) { for (const [k, v] of s.undo) if (!undo.has(k)) undo.set(k, v); for (const [k, v] of s.redo) redo.set(k, v); }
    st.push({ label, undo, redo, bytes: run.reduce((a, s) => a + s.bytes, 0) });
  }
  /** The autosave journal of `doc()` (the document the history is of: it can change when a file opens). */
  journal(doc, meta) { return chunkJournal(this._ready(doc()), { meta, prepare: () => this.settle(doc()) }); }
}
History.MIN_STEPS = 20;
