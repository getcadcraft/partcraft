/* SPDX-License-Identifier: Apache-2.0 */
/**
 * assembly.js — parts put together with joints (DOM-free). Saved as `<name>.partcraft-asm.json`
 * (format 'partcraft-assembly', version 2) with every part embedded, so one file carries it all.
 * Version 2 (2026-10-11) added part properties, joint limits and exploded views; version 1 files open unchanged.
 * Version 3 (0.4 P19) added the cylindrical, planar, ball and pin-slot joints and limits on each of a joint's values; a file
 * that uses none of them is still written as version 2.
 *
 *   asm = { format, version, name, seq, parts: { [pid]: { name, part, number?, description?, material? } } (bom.js),
 *           instances: [{ id, part: pid, name, place: [16 numbers] }],   the first instance is grounded
 *           joints: [{ id, name, type (JOINT_TYPES), a: End, b: End, angle, offset, dx?, dy?, tiltX?, tiltY?, slide?, slotDir?,
 *                      limits?: { min, max } (revolute / slider: on their one value) | { <value>: { min, max }, … } (any
 *                      type: per value of JOINT_DOF[type]; degrees for angles, mm for lengths; each value is held inside),
 *                      rest?: { <value>: number } (0.14 MW.483: the value it goes back to), restReturn?: true (back to rest after a drag) }],
 *           views: [exploded views] (explode.js),
 *           states?: [named states] (asm-states.js, 0.13 MW.8; a file with states is version 10),
 *           patterns?: [component patterns] (asm-pattern.js, 0.13 MW.9; the copies are instances marked `pat`; a file with patterns is version 10),
 *           mirrors?: [mirrored components] (asm-mirror.js; the copy is marked `mir`), holeSets?: [fasteners on matching holes]
 *           (asm-holeset-read.js; marked `hs`); with either, or a pattern along a path, the file is version 12 (0.14 MW.232) }
 *   asm.cuts?: [assembly cuts] (asm-cuts-read.js, MW.782: made in chosen copies only; a file with one is version 29)
 *   End  = { inst, plane: PlaneRef (part.js readPlane, named faces too), plane2?: PlaneRef (0.14 MW.395: a second parallel face; the frame sits midway, a file with one is version 15), axis?: { feature, index? }, at?: [x,y,z] }   a mate on a flat face (`at`: its centre, ORS4.16)
 *
 * A mate frame sits on a flat face of a part: z = the face's outward normal; origin = where the
 * chosen axis (a revolve's axis, or one hole's axis) crosses the face, else the face frame's
 * origin (the part origin projected onto the face). A joint puts B's frame on A's, facing it
 * (B's z = −A's z), then moves B in A's frame by the joint's values (jointMotion):
 *   rigid      held at `angle` about z and `offset` along z            (no free values)
 *   revolute   turns about z by `angle` (offset held)                  slider       slides along z by `offset` (angle held)
 *   cylindrical turns by `angle` and slides by `offset`                 planar       slides by `dx`, `dy` in the face, turns by `angle`
 *   ball       spins by `angle` about z, then tilts by `tiltY` about y and `tiltX` about x (the frame's origin is the ball's centre)
 *   tangent    (MW.82, asm-tangent.js) a cylinder or sphere (end a, a face by name) stays touching a flat face, cylinder or sphere:
 *              values by pair (dofOf); never on a loop (refused, and left out of placing where a group or a file makes one)
 *   pinslot    slides by `slide` along the slot (the direction `slotDir`° from A's x, in the face) and turns by `angle` Placement walks from the grounded instance through the joints
 * (a tree); an instance no joint reaches stays at its `place`. Joints on a loop are solved first so every loop closes (0.7
 * D7.40, solveLoops: their free values move as little as possible; a loop that cannot close is a conflict, reported with how far
 * off it is).
 *
 *   placeAll(asm, builds, { solve, hold, start })  builds: Map(pid → kernel regenerate() result) → { world: Map(inst → mat4),
 *              problems: [...], loops (solveLoops' answer: status, mobility, joints' states, values) }
 *   applySolved(asm, loops)  writes the solved values into the joints;  loopJoints(asm) → { onLoop, group }
 *   interference(asm, builds, world, M, { touch }) → [{ a, b, volume, kind }]   per pair (manifold-3d), kind (0.5 WL.33):
 *              'overlap' (a real clash) · 'thread' (all of it inside both parts' cosmetic thread zones: a bolt in a tapped hole)
 *              · 'thread-depth' (inside one part's thread zone only: one thread runs deeper than the other) · 'touch'
 *              (no volume, faces in contact within touchTol; only with touch: true)
 *   filterClashes(asm, list) → { shown, hidden }   asm.clashFilter = { hide: [kinds], pairs: [[inst a, inst b] sorted] }
 *              (written only when it holds something; such a file is version 4)
 *   asm.motion = { joint, key, from, to, duration, steps, law, clearance, limit, tracks: [{ inst, at | null, name }] } (0.8 EG.7, part_PART_3: the
 *     Motion study's settings, not its results; optional, no version change — an older reader leaves it out)
 *   asm.notes = [note] (part-notes.js, 0.14 MW.65 lane 2: each `on` also holds `inst`, `at` is in the part's own axes; optional, no version change)
 *   asm.talk = { keep, turns } (part-talk.js, 0.16 MW.1502: the assembly's own conversation; asm.subs[i].talk is its file's; optional)
 *   asm.traces = [kept path] (motion-trace-read.js, 0.14 MW.262; written only when there is one; such a file is version 14)
 *   asm.contactStudy = { steps, Et, tol, pairs: [{ id, type, a: { inst, faces }, b: { inst, faces }, factor }] } (0.8 SU.891, asm-contact.js; optional, no version change)
 *   asm.clearance = { gap, pairs: [{ a, b, gap }] } (asm-clearance-read.js, 0.14 MW.174; written only when the gap is not 0.3 or there is a
 *     chosen pair; a file with chosen pairs is version 11)
 *   asm.stackups = [stack-up] (stackup.js, 0.6 LC.18; written only when there is one; such a file is version 5, or 6 when a stack-up has several directions, 0.8 STACK-DIR)
 *   jointTree(asm, builds, world) → [{ joint, parent, child, normal }]   the joints placement walked, parents first
 *   asm.subs / instance.sub / joint.sub  sub-assemblies (asm-sub.js, 0.12 ORS4.4; the parts stay in asm.instances) and
 *   asm.couplings                        one joint value driving another (asm-couple.js); a file with either is version 7
 *   freeIds(asm) → Set of instances no joint path ties to the grounded part (only these move by hand)
 *   movePlace(place, { move?: [dx,dy,dz], rotate?: { axis: [x,y,z], angle (deg), about: [x,y,z] } }) → new place
 *   moveInstance(asm, id, place)   refuses the grounded part and parts set by joints
 */
import { usesDrawingEnds } from './drawing-ends.js';   // MW.1755
import { usesDimExtras, usesPlacedDims } from './drawing-dim-store.js';   // MW.1755, MW.1433
import { usesDrawingLines as usesDrawingLines1765 } from './drawing-lines.js';   // MW.1765
import { readGrids } from './asm-place.js';   // 0.14 MW.281
import { readUnits, readOwnUnit, drawingUsesMetric } from './drawing-units.js';   // 0.14 MW.256
import * as V from './vec.js';
import * as TAN from './asm-tangent.js';   // MW.82: the Tangent joint
import { readPart, readPlane, toJSON as partJSON, readDrawing } from './part.js';
import { readWeldStandard, usesWeldFields } from './gdt.js';
import { readDrawingSet } from './drawing-set.js';
import { usesDetailShapes, usesFreeViews, usesSheetCopyGrid, usesTypedScale } from './drawing-model.js';   // MW.661
import { cleanDeckChoices } from './pptx-choices.js';   // MW.1661
import { cleanExportOnSave } from './export-on-save.js';   // MW.1511
import { readHome, readViews as readSavedViews, cleanViews as cleanSavedViews } from './named-views.js';   // 0.14 MW.160
import { readSets as readSelSets } from './named-selections.js';   // 0.14 MW.379: selections kept by name
import { planeFrame } from './kernel.js';
import { readPartProps, cleanExtra } from './bom.js';
import { readAddonData } from './addons/addon-data.js';   // 0.14 MW.520: what an add-on keeps in the assembly file
import { readNumbering } from './part-numbering.js';
import { readTemplates } from './code-template.js';   // 0.14 MW.170
import { readViews } from './explode.js';
import { readOrder } from './asm-order-read.js';   // 0.16 MW.1588: the person's own build order
import { readPrint } from './asm-print-plate.js';
import { readInfo } from './file-info.js';   // 0.16 MW.1490
import { readPack } from './asm-pack3d.js';   // 0.14 MW.442
import { readStates, dropInstanceFromStates } from './asm-states.js';   // 0.13 MW.8: named assembly states
import { cleanStock } from './nest/nest-stock.js';
import { cleanJob } from './laser/laser-model.js';
import { readStackups, isVector, hasTurns } from './stackup.js';
import { readContact } from './asm-contact-read.js';
import { readTraces } from './motion-trace-read.js';   // 0.14 MW.262: kept paths
import { cleanStudyName, MAX_STUDIES } from './motion-studies.js';   // 0.17 ORS4.43
import { readClearance, dropInstance as dropClearance } from './asm-clearance-read.js';   // 0.14 MW.174
import { dropFromSets, readContactSets } from './asm-contactset.js';   // 0.14 MW.448: contact sets
import { heldTies, heldJointIds, dropFromGroups, readGroups, freeSet } from './asm-groups.js';   // 0.14 MW.366: rigid groups
import { cleanSteps } from './assist-record.js';   // 0.16 MW.1512
import { cleanTalk } from './part-talk.js';   // 0.16 MW.1502
import { subById, topSub, subMembers, subTies, dropFromSubs, readSubs, readEmptySubs } from './asm-sub-read.js';   // ORS4.4: sub-assemblies (asm-sub.js)
import { coupledValues, applyCouplings, couplingDriving, couplingLimitBreaks, pruneCouplings, readCouplings, isDriven } from './asm-couple.js';   // ORS4.4: gear, rack, screw, cam
import { patternDrop, placePatterns, readPatterns } from './asm-pattern.js';   // 0.13 MW.9: component patterns
import { mirrorDrop, placeMirrors, readMirrors } from './asm-mirror.js';   // 0.14 MW.232
import { holeSetDrop, placeHoleSets, readHoleSets } from './asm-holeset-read.js';   // 0.14 MW.232
import { readLink } from './asm-links-read.js';   // 0.14 MW.359: a part linked to its file
import { readEntryCfg, labelOf, restoreSaved, hasName } from './asm-config-read.js';   // 0.14 MW.245: placed configurations
import { clean as cleanAttachments } from './attachments.js';   // 0.15 MW.691
import { readEnvelope } from './asm-envelope.js';   // 0.15 MW.632: the envelope body
import { readAsmCodeNotes } from './asm-text-notes.js';   // 0.16 MW.1425
import { readCuts, dropFromCuts } from './asm-cuts-read.js';   // MW.782: assembly cuts
import { readMounts, dropFromMounts } from './asm-mount-read.js';   // MW.1082: mounts (no version of their own)
import { cleanAsmNotes } from './part-notes.js';   // 0.14 MW.65 lane 2: notes on placed parts
import { jointWaits, readBox } from './asm-unload.js';   // 0.14 MW.575
import { connectorMate, usesConnectorJoints } from './asm-connectors.js';   // 0.14 MW.370: a joint end on a part's connector
import { setGlue, usesGlue } from './asm-glue.js';   // MW.1766
import { originPoint, readOrigin, ringAt, usesOrigins, usesRingOrigins } from './asm-origin.js';   // MW.1274: a joint on a corner, an edge middle, a circle's center
import { updateFrom, readFrom } from './asm-from.js';   // MW.1483: offsets measured from a face or an edge
import { JOINT_KEYS, PATTERN_KEYS, cleanExpr, readAsmLink, usesAsmParams, formulaHold } from './asm-params-read.js';   // 0.14 MW.556: the assembly's own parameter link and formulas
import { outSet, jointOut, readTable } from './asm-out.js';   // 0.14 MW.493: parts a configurations row leaves out
import { usesFramePlaces, placementOf, placedIds, dropFromPlacements, placeFrames, readFramePlaces } from './asm-frames.js';   // MW.781: Frame to frame between parts
import { faceMiddle } from './asm-face-middle.js';   // MW.1592: Center the faces
import { t } from './i18n.js';

export const FORMAT = 'partcraft-assembly';
export const DRAG_MOVES = ['follow', 'only', 'none'];   // MW.1387: what dragging a part moves (asm-drag-ui.js)
export const VERSION = 49;   // 49 a dimension on an assembly drawing (0.16 MW.1433: an older PartCraft would drop which placed part it holds on saving, so it refuses the file); 48 a stack-up with a turn link (0.16 MW.1798: an older PartCraft would drop the turn on saving, so it refuses the file); 47 a glued joint (0.16 MW.1766: an older PartCraft would drop the mark on saving, so it refuses the file); 46 a drawing view with single lines hidden or colored (MW.1765); 45 a joint on the center of a ring face (0.16 MW.1756: an older PartCraft does not know the origin, so it refuses the file); 44 a drawing that chooses how lines end (MW.1725), leaves an extension line off or hangs a tolerance frame on a dimension (MW.1755: an older PartCraft would lose it without a word, so it refuses the file); 43 a sub-assembly built by a script (0.16 MW.1669: an older PartCraft would drop the script on saving, so it refuses the file); 42 a build order with a chosen way for a step to go together (0.16 MW.1635: an older PartCraft would drop it on saving, so it refuses the file); 41 its own welding symbol standard, or a welding symbol with the fields it uses (0.16 MW.1605); 40 a joint with Faces level or Center the faces (0.16 MW.1592: an older PartCraft would turn the faces to oppose or drop the centering, so it refuses the file); 39 a build order changed by hand (0.16 MW.1588: an older PartCraft would drop it on saving, so it refuses the file); 38 the assembly's own Export on save rules (0.17 MW.1511: an older PartCraft would drop them on saving, so it refuses the file); 37 a joint offset measured from a face or an edge (0.16 MW.1483: an older PartCraft would drop the link on saving, so it refuses the file); 36 a joint on a corner, an edge middle or a circle center (0.16 MW.1274: an older PartCraft would put it back on the face's middle, so it refuses the file); 35 several assembly drawings (ORS4.42); 34 several named motion studies (0.17 ORS4.43: an older PartCraft would drop all but one on saving, so it refuses the file); 33 a drawing whose revision table has its own columns (0.16 MW.1016: an older PartCraft would drop them on saving, so it refuses the file); 32 a drawing with a typed scale (0.16 MW.1011: an older PartCraft would refuse the drawing as damaged, so it refuses the file as newer); 31 a joint on a part's connector (0.14 MW.370: an older PartCraft would hold the joint on a fixed plane and drop the connector on saving, so it refuses the file); 30 a Tangent joint (MW.82: an older PartCraft does not know the joint, so it refuses the file); 29 an assembly cut (MW.782: an older PartCraft would show and export the copies uncut, so it refuses the file); 28 a part held on another frame to frame (MW.781: an older PartCraft would drop it on saving, so it refuses the file); 27 a joint with an X or Y offset (0.15 MW.743: an older PartCraft would drop it and put the part back on the axis, so it refuses the file); 26 a drawing with a snap grid (0.15 MW.737: an older PartCraft would drop it on saving, so it refuses the file); 25 a parameter file linked to the assembly itself, or a formula in a joint or a pattern (0.15 MW.556: an older PartCraft would drop it on saving, so it refuses the file); 24 an envelope body of the assembly (0.15 MW.632: an older PartCraft would drop it on saving, so it refuses the file); 23 a drawing in centimeters or meters (0.15 MW.620); 22 files attached to the assembly or to a part in it (0.15 MW.691); 21 a turned or projected drawing view (0.15 MW.674: an older PartCraft would draw it from the front or not know it, so it refuses the file); 20 a drawing with the person's own border and title block (0.15 MW.663: an older PartCraft would draw the built-in one and drop it, so it refuses the file); 19: a detail view of the assembly drawing with a rectangle or outline region or another border (0.15 MW.661); 18: a configurations table of the assembly, parts left out (0.14 MW.493); 17: assembly states that keep each copy's color (0.14 MW.538); 16: a pattern with a second direction or copies left out, a joined part repeated on matching holes, or a mirrored sub-assembly (0.14 MW.557); (rigid groups, 0.14 MW.366, add no version: an older reader ignores the key) 15: a joint end with a second face, the Center joint (0.14 MW.395); 14: kept motion paths (0.14 MW.262); 13: a part placed in a named configuration (0.14 MW.245); 12: a pattern along a path, a mirrored component or a hole set (0.14 MW.232); 11: chosen pairs of the Clearance check (0.14 MW.174); 10: named assembly states (0.13 MW.8) and component patterns (0.13 MW.9); 9: an assembly drawing (0.12 ORS4.14); 8:a joint at a picked point of a face, or a part that remembers how it mates (0.12 ORS4.16); 7: sub-assemblies and joint couplings (0.12 ORS4.4); 6: stack-ups in several directions (0.8 STACK-DIR); 5: tolerance stack-ups (0.6 LC.18); 4: interference filters (0.5 WL.33); 3: 0.4's joints
export const JOINT_TYPES = { rigid: 'Rigid', revolute: 'Revolute', slider: 'Slider', cylindrical: 'Cylindrical', planar: 'Planar', ball: 'Ball', pinslot: 'PinSlot', tangent: 'Tangent' };
/** The values a joint lets move (its degrees of freedom), first = the one a motion check sweeps by default. */
export const JOINT_DOF = { rigid: [], revolute: ['angle'], slider: ['offset'], cylindrical: ['angle', 'offset'], planar: ['dx', 'dy', 'angle'], ball: ['angle', 'tiltX', 'tiltY'], pinslot: ['slide', 'angle'], tangent: TAN.TANGENT_ALL };
/** The values this joint lets move: by its type; a tangent joint's by the two surfaces it holds (MW.82). Use this for a joint, JOINT_DOF only for a type. */
export const dofOf = (j) => (j.type === 'tangent' ? TAN.TANGENT_DOF[j.pair] || [] : centeredFaces(j) ? CENTERED_DOF : JOINT_DOF[j.type] || []);
/** MW.1592: a planar joint with Center the faces: the two face middles coincide, only the turn is left. */
export const centeredFaces = (j) => j.type === 'planar' && !!(j.a?.center || j.b?.center);
const CENTERED_DOF = ['angle'];
export const setupOf = (j) => (j.type === 'tangent' ? TAN.TANGENT_SETUP[j.pair] || [] : JOINT_SETUP[j.type] || []);
/** Values set once that do not move: rigid's angle and offset, revolute's offset, slider's angle, the slot's direction. */
export const JOINT_SETUP = { rigid: ['angle', 'offset'], revolute: ['offset'], slider: ['angle'], cylindrical: [], planar: [], ball: [], pinslot: ['slotDir'], tangent: ['swing'] };
/** 'deg' or 'mm' per value. */
export const VALUE_UNIT = { angle: 'deg', offset: 'mm', dx: 'mm', dy: 'mm', tiltX: 'deg', tiltY: 'deg', slide: 'mm', slotDir: 'deg', roll: 'deg', swing: 'deg', around: 'deg', along: 'mm', rise: 'deg' };
const NEW_TYPES = new Set(['cylindrical', 'planar', 'ball', 'pinslot']);
const EXTRA_VALUES = ['dx', 'dy', 'tiltX', 'tiltY', 'slide', 'slotDir', ...TAN.TANGENT_KEYS];
/** 0.15 MW.743: fixed offsets across the joint's axis, set once (mm along the first face's x and y). Absent = 0. Only these types have them. */
export const XY_KEYS = ['ox', 'oy'];
export const XY_TYPES = new Set(['rigid', 'revolute', 'slider', 'cylindrical']);
/** Does the assembly hold an X or Y joint offset (a value, a formula or a state's kept value)? */
export const usesJointXY = (asm) => !!(asm.joints?.some((j) => j.ox || j.oy || j.expr?.ox !== undefined || j.expr?.oy !== undefined) || asm.states?.some((s) => Object.values(s.joints || {}).some((v) => v.ox || v.oy)));

export function newAssembly(name = 'Assembly1') {
  return { format: FORMAT, version: VERSION, name, seq: 1, parts: {}, instances: [], joints: [], views: [] };
}

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Add a part (a copy of its JSON) and one instance of it; returns the instance. */
export function insertPart(asm, part, { place = null, pid = null } = {}) {
  if (!pid) {
    pid = 'p' + asm.seq++;
    asm.parts[pid] = { name: part.name, part: JSON.parse(partJSON(part)) };
  }
  const n = asm.instances.filter((i) => i.part === pid).length + 1;
  const inst = { id: 'i' + asm.seq++, part: pid, name: labelOf(asm.parts[pid]) + '<' + n + '>', place: place ? [...place] : [...IDENT] };
  asm.instances.push(inst);
  return inst;
}

export function addJoint(asm, type, a, b, { angle = 0, offset = 0, ...more } = {}) {
  if (!JOINT_TYPES[type]) throw new Error(t('model.assembly.unknown_joint'));
  if (a.inst === b.inst) throw new Error(t('model.assembly.joint_two_parts'));
  for (const e of [a, b]) { const x = asm.instances.find((i) => i.id === e.inst); if (x?.pat) throw new Error(t('mw9.err_joint_copy', { name: x.name })); if (x?.mir || x?.hs) throw new Error(t('mw232.err_joint_placed', { name: x.name })); }   // 0.13 MW.9
  for (const e of [a, b]) if (placementOf(asm, e.inst)) throw new Error(t('mw781.err.joint_placed', { name: asm.instances.find((i) => i.id === e.inst).name }));   // MW.781
  const n = asm.joints.filter((j) => j.type === type).length + 1;
  const j = { id: 'j' + asm.seq++, name: JOINT_TYPES[type] + n, type, a: { ...a }, b: { ...b }, angle, offset };
  for (const k of EXTRA_VALUES) if (typeof more[k] === 'number' && Number.isFinite(more[k])) j[k] = more[k];
  if (XY_TYPES.has(type)) for (const k of XY_KEYS) if (Number.isFinite(more[k]) && more[k]) j[k] = more[k];   // 0.15 MW.743
  if (type === 'planar' && more.level) j.level = true;   // MW.1592: Faces level
  if (type === 'tangent') {   // MW.82 (tangentStart works these out)
    if (!TAN.PAIRS.includes(more.pair) || a.plane?.kind !== 'round') throw new Error(t('asm.tangent.err.round_first'));
    j.pair = more.pair;
    if (more.inside && TAN.INSIDE_PAIRS.has(j.pair)) j.inside = true;
    if (more.flip && j.pair === 'cc') j.flip = true;
  }
  asm.joints.push(j);
  if (tangentOnLoop(asm)) { asm.joints.pop(); throw new Error(t('asm.tangent.err.loop')); }   // MW.82: no tangent joint closes a loop
  return j;
}

export function removeInstance(asm, id) {
  for (const c of patternDrop(asm, id)) removeInstance(asm, c);   // 0.13 MW.9: a source takes its copies with it
  for (const c of [...mirrorDrop(asm, id), ...holeSetDrop(asm, id)]) removeInstance(asm, c);   // 0.14 MW.232
  asm.instances = asm.instances.filter((i) => i.id !== id);
  asm.joints = asm.joints.filter((j) => j.a.inst !== id && j.b.inst !== id);
  pruneCouplings(asm); dropFromSubs(asm); dropFromGroups(asm); dropFromSets(asm);   // ORS4.4; 0.14 MW.366; 0.14 MW.448
  dropInstanceFromStates(asm, id);   // 0.13 MW.8
  dropFromPlacements(asm, id);   // MW.781
  dropClearance(asm, id);   // 0.14 MW.174
  dropFromMounts(asm, id);   // MW.1082: before the cuts, which it removes with it
  dropFromCuts(asm, id);   // MW.782
  if (asm.table) { const gone = asm.table.cols.filter((c) => c.inst === id).map((c) => c.id); if (gone.length) { asm.table.cols = asm.table.cols.filter((c) => !gone.includes(c.id)); for (const r of asm.table.rows) for (const g of gone) delete r.cells[g]; } }   // 0.14 MW.493
  for (const v of asm.views || []) v.steps = v.steps.map((s) => ({ ...s, insts: s.insts.filter((i) => i !== id) })).filter((s) => s.insts.length);
  if (asm.clashFilter) { asm.clashFilter.pairs = asm.clashFilter.pairs.filter((pr) => !pr.includes(id)); tidyFilter(asm); }
  for (const s of asm.stackups || []) for (const l of s.links) if (l.inst === id) l.inst = null;   // its links keep their numbers
  const used = new Set(asm.instances.map((i) => i.part));
  for (const pid of Object.keys(asm.parts)) if (!used.has(pid)) delete asm.parts[pid];
}

/** 0.15 MW.720: every part swaps shown and hidden. → { shown, hidden } counts, or null with nothing to swap (one part, shown). */
export function invertHidden(asm) {
  const all = asm.instances;
  if (!all.length || (all.length === 1 && !all[0].hidden)) return null;
  for (const i of all) { if (i.hidden) delete i.hidden; else i.hidden = true; }
  const hidden = all.filter((i) => i.hidden).length;
  return { shown: all.length - hidden, hidden };
}

// ---------------------------------------------------------------- frames and placement

/** Inverse of a rigid (rotation + translation) column-major matrix. */
export function rigidInverse(m) {
  const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0];
  const t = [m[12], m[13], m[14]];
  return [r[0], r[1], r[2], 0, r[4], r[5], r[6], 0, r[8], r[9], r[10], 0,
    -(r[0] * t[0] + r[4] * t[1] + r[8] * t[2]), -(r[1] * t[0] + r[5] * t[1] + r[9] * t[2]), -(r[2] * t[0] + r[6] * t[1] + r[10] * t[2]), 1];
}

/** Axes a mate can turn about in a built part: revolve axes and hole axes. → [{ key, feature, index, o, d, label }] */
export function axesOf(build, part) {
  const out = [];
  if (!build) return out;   // the part is still building (an assembly just opened)
  for (const [fid, a] of build.axes || []) out.push({ key: fid, feature: fid, o: a.o, d: a.d, label: t('model.assembly.axis_of', { name: part.features.find((f) => f.id === fid)?.name || fid }) });
  for (const [fid, list] of build.holeAxes || []) list.forEach((a, i) => out.push({ key: fid + ':' + i, feature: fid, index: i, o: a.o, d: a.d, label: t('model.assembly.hole_axis', { name: part.features.find((f) => f.id === fid)?.name || fid, n: i + 1 }) }));
  return out;
}

/** The mate frame (part coordinates) of a joint end, or throws Error. */
export function mateFrame(end, build, part) {
  if (end.con) return connectorMate(end, build, part);   // MW.370
  if (end.origin?.at === 'torus') {   // MW.1756: a ring face: its center, z along its axis
    const ring = ringAt(build, end.origin);
    if (!ring) throw new Error(t('model.assembly.point_gone', { part: part.name }));
    const g = V.frameFor(ring.d, ring.c);
    return V.basisMatrix(g.x, g.y, g.n, ring.c);
  }
  const f = planeFrame(end.plane, build, part);
  if (!f) throw new Error(t('model.assembly.face_gone', { part: part.name }));
  let o = f.o;
  if (end.center) {   // MW.1592: the middle of the face as it is now
    const c = faceMiddle(build, end, f);
    if (!c) throw new Error(t('model.assembly.face_gone', { part: part.name }));
    return V.basisMatrix(f.x, f.y, f.n, V.sub(c, V.mul(f.n, V.dot(V.sub(c, f.o), f.n))));
  }
  if (end.origin) { o = originPoint(build, end.origin); if (!o) throw new Error(t('model.assembly.point_gone', { part: part.name })); }   // MW.1274
  else if (end.at && !end.axis) o = V.sub(end.at, V.mul(f.n, V.dot(V.sub(end.at, f.o), f.n)));   // ORS4.16: a chosen point of the face (no feature axis runs there)
  if (end.axis) {
    const ax = axesOf(build, part).find((a) => a.feature === end.axis.feature && (a.index ?? null) === (end.axis.index ?? null));
    if (!ax) throw new Error(t('model.assembly.axis_gone', { part: part.name }));
    const den = V.dot(ax.d, f.n);
    if (Math.abs(den) < 1e-9) throw new Error(t('model.assembly.axis_along_face'));
    o = V.add(ax.o, V.mul(ax.d, V.dot(V.sub(f.o, ax.o), f.n) / den));
  }
  if (end.plane2) o = V.add(o, V.mul(f.n, middleShift(end, f, build, part)));   // MW.395: the middle plane between two parallel faces
  return V.basisMatrix(f.x, f.y, f.n, o);
}
/** Faces count as parallel within this angle (degrees); the Center joint refuses two faces that are further apart in direction. */
export const PARALLEL_TOL_DEG = 0.5;
/** MW.395: half the distance from the first face to the second along the first's normal (throws when a face is gone or they are not parallel). */
function middleShift(end, f, build, part) {
  const g = planeFrame(end.plane2, build, part);
  if (!g) throw new Error(t('model.assembly.face2_gone', { part: part.name }));
  if (Math.abs(V.dot(f.n, g.n)) < Math.cos(PARALLEL_TOL_DEG * Math.PI / 180)) throw new Error(t('model.assembly.faces_not_parallel'));
  return V.dot(V.sub(g.o, f.o), f.n) / 2;
}

const FLIP = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];   // 180° about X: B faces A
/** MW.1592: the turn between the two mate frames: B faces A, or (Faces level) both faces point the same way. */
export const flipOf = (j) => (j.level ? IDENT : FLIP);
/** The limits on one of the joint's values ({min, max}) or null; the one-value shape { min, max } applies to the first. */
export function limitOf(j, key = dofOf(j)[0]) {
  const L = j.limits;
  if (!L || !dofOf(j).includes(key)) return null;
  if (typeof L.min === 'number') return key === dofOf(j)[0] ? L : null;
  return L[key] && typeof L[key].min === 'number' ? L[key] : null;
}
/** A joint's value, held inside its limits when it is one the joint lets move (default: the first). */
export function jointValue(j, key = dofOf(j)[0] || 'angle') {
  const v = j[key] || 0;
  const L = limitOf(j, key);
  return L ? Math.max(L.min, Math.min(L.max, v)) : v;
}
/** The motion of B's frame in A's (after the flip), from the joint's values. */
export function jointMotion(j) {
  const val = (k) => (dofOf(j).includes(k) ? jointValue(j, k) : (j[k] || 0));
  const Rz = (deg) => V.rotationAbout([0, 0, 0], [0, 0, 1], deg);
  switch (j.type) {
    case 'planar': return V.matMul(V.translation(centeredFaces(j) ? [0, 0, 0] : [val('dx'), val('dy'), 0]), Rz(val('angle')));
    case 'ball': return V.matMul(V.rotationAbout([0, 0, 0], [1, 0, 0], val('tiltX')), V.matMul(V.rotationAbout([0, 0, 0], [0, 1, 0], val('tiltY')), Rz(val('angle'))));
    case 'pinslot': { const d = (j.slotDir || 0) * Math.PI / 180, s = val('slide'); return V.matMul(V.translation([s * Math.cos(d), s * Math.sin(d), 0]), Rz(val('angle'))); }
    default: return V.matMul(V.translation([j.ox || 0, j.oy || 0, val('offset')]), Rz(val('angle')));   // rigid, revolute, slider, cylindrical (0.15 MW.743: across the axis by ox, oy)
  }
}

/**
 * World transforms for every instance. → { world: Map, problems: [{ joint?, inst?, message }], loops }
 * Placement walks from the grounded instance through the joints (a tree). With `solve` (the default, 0.7 D7.40) the free values
 * of every joint on a loop are first solved so each loop closes (solveLoops); `hold` (Set of '<joint id>.<value>') keeps values
 * the person is setting, `start` (Map joint id → { value: number }) is where the solve starts (a drag's last answer). The joints
 * themselves are not changed: applySolved(asm, loops) writes the answer into them. `solve: false` = the old walk (a joint that
 * closes a loop only checked).
 */
export function placeAll(asm, builds, opts = {}) {
  // MW.1483: the offsets measured from a face are worked out first; what was lost is said with the joint, which keeps its place
  const lost = updateFrom(asm, builds, mateFrame);
  const out = placeJoints(asm, builds, opts);
  if (lost.length || out.problems.some((p) => p.lostFrom)) out.problems = [...out.problems.filter((p) => !p.lostFrom), ...lost.map((l) => ({ joint: l.joint, lostFrom: l.key, message: t(l.why === 'gone' ? 'mw1483.lost' : 'mw1483.not_square_now', { joint: l.jointName, value: t('asm.joint.value.' + l.key.toLowerCase()), name: l.name }) }))];
  return out;
}

function placeJoints(asm, builds, { solve = true, hold = null, start = null, prev = null } = {}) {
  const world = new Map();
  const problems = [];
  if (!asm.instances.length) return { world, problems, loops: null };
  // 0.9 SU.749: only what moved. With the last answer (`prev`) and no loops, a joint whose values changed re-places just the
  // parts behind it; anything else that differs (a part rebuilt, a joint added, a face changed) places everything again.
  const derived = !!(asm.patterns?.length || asm.mirrors?.length || asm.holeSets?.length || asm.framePlaces?.length);   // placed after the walk: everything is placed again
  if (solve && prev?.inc && !derived) { const r = placeIncremental(asm, builds, prev); if (r) return r; }
  const frames = new Map();   // joint id → [FA, FB] (part coordinates); a joint whose faces are gone is left out
  let waiting = 0, heldOff = 0;   // 0.14 MW.575: a joint to an unloaded copy waits (stays in the file, not solved); said once below
  const outNow = outSet(asm);   // 0.14 MW.493: a joint with an end that is out is held off (kept, not solved)
  for (const j of asm.joints) {
    if (outNow.size && jointOut(outNow, j)) { heldOff++; continue; }
    if (jointWaits(asm, j)) { waiting++; continue; }
    if (j.type === 'tangent') {   // MW.82: the surfaces themselves, not two mate frames
      try { frames.set(j.id, [tangentGeometry(asm, builds, j), null, null]); }
      catch (e) { problems.push({ joint: j.id, message: t('model.assembly.joint_problem', { name: j.name, message: e.message }) }); }
      continue;
    }
    try { const FA = endFrame(asm, builds, j.a), FB = endFrame(asm, builds, j.b); frames.set(j.id, [FA, FB, V.matMul(flipOf(j), rigidInverse(FB))]); }
    catch (e) { problems.push({ joint: j.id, message: t('model.assembly.joint_problem', { name: j.name, message: e.message }) }); }
  }
  const held = heldJointIds(asm);   // MW.366: a joint between two parts of one group is held by the group
  let live = asm.joints.filter((j) => frames.has(j.id) && !held.has(j.id));
  // MW.82: a tangent joint on a loop (groups, sub-assemblies or a file can make one) is left out of the placing, and said
  if (live.some((j) => j.type === 'tangent')) {
    const { onLoop } = loopJoints(asm, live);
    live = live.filter((j) => {
      if (j.type !== 'tangent' || !onLoop.has(j.id)) return true;
      problems.push({ joint: j.id, message: t('model.assembly.joint_problem', { name: j.name, message: t('asm.tangent.err.loop') }) });
      return false;
    });
  }
  const loops = solve ? solveLoops(asm, builds, live, frames, { hold: formulaHold(asm, hold), start }) : null;   // 0.14 MW.556: a formula's value is not the solver's to move
  const w = walk(asm, live, frames, loops?.values || null, true);
  for (const [k, v] of w.world) world.set(k, v);
  // ORS4.4: a coupled value past its joint's limit is held at the limit, and said
  const coupled = coupledValues(asm, loops?.values || null);
  for (const b of couplingLimitBreaks(asm, coupled)) problems.push({ joint: b.coupling.driven.joint, coupling: b.coupling.id, message: t('asm.couple.past_limit', { name: b.coupling.name, value: Math.round(b.value * 1000) / 1000, min: b.limit.min, max: b.limit.max }) });
  problems.push(...restProblems(asm));   // 0.14 MW.483
  if (waiting) problems.push({ waiting, free: true, message: t('mw575.joints_wait', { n: waiting }) });
  if (heldOff) problems.push({ heldOff, free: true, message: t('mw493.joints_held', { n: heldOff }) });   // 0.14 MW.493
  for (const c of w.closing) {
    if (c.off > 1e-6) problems.push({ joint: c.joint.id, message: t('model.assembly.loop_off', { name: c.joint.name, off: c.off.toFixed(3) }) });
  }
  const ground = asm.instances[0];
  const placed = placedIds(asm);   // MW.781
  for (const i of asm.instances) {
    if (i.pat || i.mir || i.hs) continue;   // 0.13 MW.9: a pattern copy is placed by its pattern, below (0.14 MW.232: mirrors and hole sets too)
    if (!world.has(i.id)) world.set(i.id, i.place); else if (!w.adrift.has(i.id)) continue;   // ORS4.4: a free sub-assembly is placed from its own first part
    if (i !== ground && !placed.has(i.id)) problems.push({ inst: i.id, message: t('model.assembly.not_joined', { name: i.name }), free: true });
  }
  placeFrames(asm, world, builds, problems, { byJoint: new Set(w.up.keys()), waits: new Set(asm.instances.filter((i) => i.unloaded || outNow.has(i.id)).map((i) => i.id)) });   // MW.781
  placePatterns(asm, world, builds);   // 0.13 MW.9
  placeMirrors(asm, world, builds, problems);   // 0.14 MW.232
  placeHoleSets(asm, world);
  const out = { world, problems, loops, ...(coupled.size ? { coupled } : {}) };
  if (solve && !derived && (!loops || loops.status === 'none') && !asm.couplings?.length && !w.closing.length && live.length === asm.joints.length) out.inc = incState(asm, builds, live, frames, w.up, world);
  return out;
}

/** What placeIncremental needs from a full placement (a tree, no loops): the builds it used, each joint's frames and a signature of
 *  its ends and of its values, the tree (child → joint and parent), and where the parts not in it sit. */
function incState(asm, builds, joints, frames, up, world) {
  const ends = new Map(), vals = new Map(), jobj = new Map();
  for (const j of joints) { ends.set(j.id, endsSig(j)); vals.set(j.id, valuesSig(j)); jobj.set(j.id, j); }
  const kids = new Map(), childOfJoint = new Map();
  for (const [child, u] of up) { if (!kids.has(u.parent)) kids.set(u.parent, []); kids.get(u.parent).push(child); childOfJoint.set(u.joint, child); }
  const depth = new Map([[asm.instances[0].id, 0]]);
  for (const queue = [asm.instances[0].id]; queue.length;) { const p = queue.pop(); for (const c of kids.get(p) || []) { depth.set(c, depth.get(p) + 1); queue.push(c); } }
  return { depth, ties: tieSig(asm), builds: new Map([...builds]), frames, ends, vals, up, kids, childOfJoint, unl: unloadSig(asm), ids: asm.instances.map((i) => i.id), parts: asm.instances.map((i) => i.part), ground: asm.instances[0].place, places: new Map(asm.instances.filter((i) => !up.has(i.id)).map((i) => [i.id, i.place.join(',')])), world, jointIds: joints.map((j) => j.id) };
}
// what a joint's frames are worked out from: its ends, and for a tangent joint Inside (MW.82: the surfaces are read with it)
const endsSig = (j) => JSON.stringify(j.type === 'tangent' ? [j.a, j.b, !!j.inside, j.pair] : [j.a, j.b, !!j.level]);
const unloadSig = (asm) => asm.instances.map((i) => (i.unloaded ? 1 : 0) + (i.out ? 2 : 0)).join('');   // 0.14 MW.493: and which are out
const tieSig = (asm) => heldTies(asm).map((x) => x.id + '=' + x.rel.join(',')).join(';');   // MW.366: group ties too
const valuesSig = (j) => [j.type, j.angle, j.offset, j.dx, j.dy, j.tiltX, j.tiltY, j.slide, j.slotDir, j.ox, j.oy, j.pair, j.inside, j.flip, j.roll, j.swing, j.around, j.along, j.rise, j.limits ? JSON.stringify(j.limits) : '', j.rest ? JSON.stringify(j.rest) : ''].join('|');

/** Re-place only the parts behind the joints whose values changed since `prev`; null when anything else changed (the caller places everything). */
function placeIncremental(asm, builds, prev) {
  const inc = prev.inc;
  if (asm.instances.length !== inc.ids.length || asm.joints.length !== inc.jointIds.length) return null;
  if (asm.couplings?.length || tieSig(asm) !== inc.ties) return null;   // ORS4.4
  if (unloadSig(asm) !== inc.unl) return null;   // 0.14 MW.575
  for (let k = 0; k < inc.ids.length; k++) if (asm.instances[k].id !== inc.ids[k] || asm.instances[k].part !== inc.parts[k]) return null;   // 0.14 MW.181: a replaced part is placed again
  for (const [pid, b] of builds) if (inc.builds.get(pid) !== b) return null;
  if (builds.size !== inc.builds.size) return null;
  if (asm.instances[0].place.join(',') !== inc.ground.join(',')) return null;
  for (const i of asm.instances) { const was = inc.places.get(i.id); if (was !== undefined && was !== i.place.join(',')) return null; }
  const changed = [];
  for (let k = 0; k < asm.joints.length; k++) {
    const j = asm.joints[k];
    if (j.id !== inc.jointIds[k] || endsSig(j) !== inc.ends.get(j.id)) return null;
    if (valuesSig(j) !== inc.vals.get(j.id)) changed.push(j);
  }
  const world = new Map(inc.world);
  const vals = new Map(inc.vals);
  const todo = [];
  for (const j of changed) {
    vals.set(j.id, valuesSig(j));
    const child = inc.childOfJoint.get(j.id);
    if (child === undefined) return null;
    todo.push(child);
  }
  const jointOf = new Map(asm.joints.map((j) => [j.id, j]));
  const seen = new Set();
  for (const c of todo) {   // the changed joints' children and everything behind them
    if (seen.has(c)) continue;
    for (const stack = [c]; stack.length;) { const x = stack.pop(); if (seen.has(x)) continue; seen.add(x); for (const k of inc.kids.get(x) || []) stack.push(k); }
  }
  const order = [...seen].sort((p, q) => inc.depth.get(p) - inc.depth.get(q));   // parents before children
  for (const child of order) {
    const u = inc.up.get(child);
    if (u.rel) { world.set(child, V.matMul(world.get(u.parent), u.rel)); continue; }   // ORS4.4: a sub-assembly's rigid tie
    const j = jointOf.get(u.joint), [FA, , K] = inc.frames.get(j.id);
    const chain = chainOf(j, FA, K, null);
    world.set(child, j.a.inst === u.parent ? V.matMul(world.get(u.parent), chain) : V.matMul(world.get(u.parent), rigidInverse(chain)));
  }
  return { world, problems: [...prev.problems.filter((x) => !x.rest), ...restProblems(asm)], loops: prev.loops, inc: { ...inc, vals, world }, moved: seen.size };
}

const instIndex = new WeakMap();   // asm.instances → Map id → instance (rebuilt when the list's length changes)
function instanceOf(asm, id) {
  let m = instIndex.get(asm.instances);
  if (!m || m.n !== asm.instances.length || m.get(id)?.id !== id) { m = new Map(asm.instances.map((i) => [i.id, i])); m.n = asm.instances.length; instIndex.set(asm.instances, m); }
  return m.get(id);
}
function endFrame(asm, builds, end) {
  const inst = instanceOf(asm, end.inst);
  const p = inst && asm.parts[inst.part];
  if (!p) throw new Error(t('model.assembly.joint_part_gone'));
  return mateFrame(end, builds.get(inst.part), p.part);
}

/** MW.854: B's place in A's coordinates through one joint, as a function of its values → (over) => matrix. Throws when a face is gone. */
export function jointChain(asm, builds, j) {
  const [FA, K] = j.type === 'tangent' ? [tangentGeometry(asm, builds, j), null] : [endFrame(asm, builds, j.a), V.matMul(flipOf(j), rigidInverse(endFrame(asm, builds, j.b)))];
  return (over) => chainOf(j, FA, K, over);
}

/** B's world transform from A's through a joint (values from `over` when given); K = FLIP · FB⁻¹ (the same every time). */
const chainOf = (j, FA, K, over) => {
  if (FA.tangent) return rigidInverse(tangentPose(FA, over ? { ...j, ...over } : j));   // MW.82
  return V.matMul(FA, V.matMul(jointMotion(over ? { ...j, ...over } : j), K));
};
/** MW.82: A's place in B's coordinates for a tangent joint (the values held inside their limits). */
const tangentPose = (g, j) => TAN.pose(g, j, (k) => (dofOf(j).includes(k) ? jointValue(j, k) : (j[k] || 0)));
/** MW.82: the two surfaces of a tangent joint, read from the built parts now (so a changed diameter is followed). */
export function tangentGeometry(asm, builds, j) {
  const ends = [j.a, j.b].map((end) => {
    const inst = instanceOf(asm, end.inst), p = inst && asm.parts[inst.part];
    if (!p) throw new Error(t('model.assembly.joint_part_gone'));
    const build = builds.get(inst.part);
    if (!build) throw new Error(t('asm.tangent.err.face_gone'));
    return { build, part: p.part };
  });
  const plane = j.b.plane?.kind === 'round' ? null : mateFrame(j.b, ends[1].build, ends[1].part);
  return TAN.geometry(j, ends[0].build, ends[1].build, plane);
}
/** MW.82: what a new tangent joint of end a (round) on end b starts with: the values nearest to where the parts stand now.
 *  `world` = Map(instance → matrix) of the placed assembly. → the options for addJoint (pair, inside, flip, values); throws in words. */
export function tangentStart(asm, builds, world, a, b, { inside = false } = {}) {
  if (a.plane?.kind !== 'round') throw new Error(t('asm.tangent.err.round_first'));
  if (a.inst === b.inst) throw new Error(t('model.assembly.joint_two_parts'));
  const g = tangentGeometry(asm, builds, { a, b, inside });
  const at = (id) => world.get(id) || instanceOf(asm, id).place;
  const near = TAN.nearest(g, V.matMul(rigidInverse(at(b.inst)), at(a.inst)));
  return { ...near, pair: g.pair, inside: g.inside };
}
/** MW.82: does any tangent joint lie on a loop of joints and group ties? */
export function tangentOnLoop(asm, joints = asm.joints) {
  if (!joints.some((j) => j.type === 'tangent')) return false;
  const { onLoop } = loopJoints(asm, joints);
  return joints.some((j) => j.type === 'tangent' && onLoop.has(j.id));
}

/** The tree walk: every joint in order places the end not yet placed from the one that is; a joint whose ends are both placed
 *  closes a loop (measured when `measure`). A sub-assembly's rigid ties place like joints without values, and coupled values follow
 *  their drivers (0.12 ORS4.4). A sub-assembly nothing joins to the grounded part is then walked from its own first part, through
 *  its own joints only. → { world, closing: [{ joint, want, have, off? }], up, adrift: Set(instances placed that second way) } */
function walk(asm, joints, frames, vals, measure = false) {
  const world = new Map(), up = new Map();   // up: instance → { joint, parent } (the tree the walk made)
  const ground = asm.instances[0];
  world.set(ground.id, ground.place);
  const done = new Set(), closing = [], adrift = new Set();
  const ties = heldTies(asm);   // sub-assembly ties and (MW.366) group ties
  if (asm.couplings?.length) {
    const cv = coupledValues(asm, vals);
    if (cv.size) { vals = new Map(vals || []); for (const [id, o] of cv) vals.set(id, { ...vals.get(id), ...o }); }
  }
  const measureOff = (want, have) => { if (!measure) return undefined; let off = 0; for (let k = 0; k < 15; k++) if (k % 4 !== 3) off = Math.max(off, Math.abs(want[k] - have[k]) * (k >= 12 ? 1 : 100)); return off; };
  let seeded = false;
  const spread = () => {
    let grew = true;
    while (grew) {
      grew = false;
      for (const j of joints) {
        if (done.has(j.id) || (seeded && !j.sub)) continue;
        const ha = world.has(j.a.inst), hb = world.has(j.b.inst);
        if (!ha && !hb) continue;
        done.add(j.id);
        const [FA, , K] = frames.get(j.id);
        const chain = chainOf(j, FA, K, vals?.get(j.id));
        if (ha && !hb) { world.set(j.b.inst, V.matMul(world.get(j.a.inst), chain)); up.set(j.b.inst, { joint: j.id, parent: j.a.inst }); if (seeded) adrift.add(j.b.inst); grew = true; }
        else if (hb && !ha) { world.set(j.a.inst, V.matMul(world.get(j.b.inst), rigidInverse(chain))); up.set(j.a.inst, { joint: j.id, parent: j.b.inst }); if (seeded) adrift.add(j.a.inst); grew = true; }
        else {
          const want = V.matMul(world.get(j.a.inst), chain), have = world.get(j.b.inst);
          closing.push({ joint: j, want, have, off: measureOff(want, have) });
        }
      }
      for (const x of ties) {
        if (done.has(x.id)) continue;
        const ha = world.has(x.a), hb = world.has(x.b);
        if (!ha && !hb) continue;
        done.add(x.id);
        if (ha && hb) { const want = V.matMul(world.get(x.a), x.rel), have = world.get(x.b); closing.push({ joint: { id: x.id, name: x.name ?? subById(asm, x.sub).name, a: { inst: x.a }, b: { inst: x.b } }, want, have, off: measureOff(want, have) }); continue; }
        const [parent, child, rel] = ha ? [x.a, x.b, x.rel] : [x.b, x.a, rigidInverse(x.rel)];
        world.set(child, V.matMul(world.get(parent), rel)); up.set(child, { joint: x.id, parent, rel });
        if (seeded) adrift.add(child);
        grew = true;
      }
    }
  };
  spread();
  for (const g of asm.subs || []) {
    if (g.parent || world.has(g.root)) continue;
    const root = instanceOf(asm, g.root);
    if (!root) continue;
    seeded = true; world.set(g.root, root.place); adrift.add(g.root);
    spread();
  }
  return { world, closing, up, adrift };
}

/** The joints of the loop a closing joint closes: the tree path between its two parts, and itself. */
function loopPath(c, up) {
  const anc = new Map();
  for (let i = c.joint.a.inst, guard = 0; i !== undefined && guard < 100000; guard++) { anc.set(i, true); i = up.get(i)?.parent; }
  const path = new Set([c.joint.id]);
  let meet = c.joint.b.inst;
  for (let guard = 0; meet !== undefined && !anc.has(meet) && guard < 100000; guard++) { path.add(up.get(meet).joint); meet = up.get(meet).parent; }
  for (let i = c.joint.a.inst, guard = 0; i !== undefined && i !== meet && guard < 100000; guard++) { path.add(up.get(i).joint); i = up.get(i).parent; }
  return path;
}

// ---------------------------------------------------------------- closed loops (0.7 D7.40)

/** Joints that lie on a loop of the instance graph (the joints that are not bridges), and the loop groups (2-edge-connected
 *  pieces) each belongs to. → { onLoop: Set(joint id), group: Map(joint id → group number) } */
export function loopJoints(asm, joints = asm.joints) {
  const adj = new Map();
  for (const i of asm.instances) adj.set(i.id, []);
  const edges = asm.subs || asm.groups ? [...joints, ...heldTies(asm).map((x) => ({ id: x.id, tie: true, a: { inst: x.a }, b: { inst: x.b } }))] : joints;   // ORS4.4: ties close loops too
  for (const j of edges) { if (!adj.has(j.a.inst) || !adj.has(j.b.inst)) continue; adj.get(j.a.inst).push([j.b.inst, j.id]); adj.get(j.b.inst).push([j.a.inst, j.id]); }
  const disc = new Map(), low = new Map(), bridges = new Set();
  let time = 0;
  for (const root of adj.keys()) {
    if (disc.has(root)) continue;
    // iterative DFS (the parent's edge by id, so two joints between the same two parts are a loop)
    const stack = [[root, null, 0]];
    disc.set(root, time); low.set(root, time); time++;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [u, pe] = top;
      const nb = adj.get(u);
      if (top[2] < nb.length) {
        const [v, e] = nb[top[2]++];
        if (e === pe) continue;
        if (!disc.has(v)) { disc.set(v, time); low.set(v, time); time++; stack.push([v, e, 0]); }
        else low.set(u, Math.min(low.get(u), disc.get(v)));
      } else {
        stack.pop();
        if (stack.length) {
          const p = stack[stack.length - 1][0];
          low.set(p, Math.min(low.get(p), low.get(u)));
          if (low.get(u) > disc.get(p)) bridges.add(pe);
        }
      }
    }
  }
  const looped = edges.filter((j) => adj.has(j.a.inst) && adj.has(j.b.inst) && j.a.inst !== j.b.inst && !bridges.has(j.id));
  const onLoop = new Set(looped.filter((j) => !j.tie).map((j) => j.id));
  // groups: instances joined by loop joints
  const parent = new Map([...adj.keys()].map((k) => [k, k]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const j of looped) parent.set(find(j.a.inst), find(j.b.inst));
  const roots = new Map(), group = new Map();
  for (const j of looped) { const r = find(j.a.inst); if (!roots.has(r)) roots.set(r, roots.size); group.set(j.id, roots.get(r)); }
  return { onLoop, group };
}

/** The rotation of a 3 × 3 (in a column-major 4 × 4) as a rotation vector (axis × angle in radians). */
export function rotVec(m) {
  const c = Math.max(-1, Math.min(1, (m[0] + m[5] + m[10] - 1) / 2)), th = Math.acos(c);
  const w = [m[6] - m[9], m[8] - m[2], m[1] - m[4]];   // 2 sin θ · axis
  if (th < 1e-6) return w.map((x) => x / 2);
  if (Math.PI - th < 1e-6) {   // half a turn: the axis from the symmetric part
    const d = [m[0], m[5], m[10]].map((x) => Math.sqrt(Math.max(0, (x + 1) / 2)));
    const k = d.indexOf(Math.max(...d));
    const ax = [0, 0, 0]; ax[k] = d[k];
    const off = [[0, m[4], m[8]], [m[1], 0, m[9]], [m[2], m[6], 0]];
    for (let q = 0; q < 3; q++) if (q !== k) ax[q] = off[k][q] / (2 * d[k]);
    return ax.map((x) => x * th);
  }
  return w.map((x) => (x * th) / (2 * Math.sin(th)));
}

export const LOOP_MAX_ITER = 60;
export const LOOP_FIRST_TRY = 12;

/**
 * Close every loop: the free values (JOINT_DOF) of the joints on loops are the unknowns (less those in `hold`), each loop-closing
 * joint gives six equations (where its B end is against where the loop puts it: three of position in mm, three of rotation as a
 * rotation vector × a length the size of the assembly, so turning and moving weigh alike). Damped Newton with the least-norm
 * step, as the sketch solver (solver.js): the assembly moves as little as possible from where it was. Values stay inside their
 * limits. Analysis at the answer (Gram–Schmidt over the equations' rows): rank, mobility (unknowns − rank: how many more values
 * could be held), each unknown determined or free; a loop that does not close is a conflict. Conditions met twice over (a flat
 * linkage's out-of-plane equations) are counted, not flagged: they are normal for parallel hinges.
 * → { status 'none'|'under'|'full'|'over', closed, mobility, redundant, conflicts: [joint id], joints: Map(id → 'under'|'full'|
 *     'over'), values: Map(id → { value: number }), unknowns, equations, iterations, ms }
 */
export function solveLoops(asm, builds, joints, frames, { hold = null, start = null } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { onLoop, group } = loopJoints(asm, joints);
  const empty = { status: 'none', closed: true, mobility: 0, redundant: 0, conflicts: [], joints: new Map(), values: new Map(), unknowns: 0, equations: 0, iterations: 0, ms: 0 };
  if (!onLoop.size) return empty;
  // a length the size of the assembly: radians × L weigh like millimetres
  let size = 10;
  for (const i of asm.instances) { const b = builds.get(i.part)?.stats?.bbox; if (b) size = Math.max(size, ...b.max.map((v, k) => v - b.min[k])); }
  const L = size / 2;
  const vars = [];   // { j, k, sc (internal = value × sc), lo, hi }
  const fixed = new Map();   // joint id → { value } for held values (and the loop joints' other values)
  for (const j of joints) {
    if (!onLoop.has(j.id)) continue;
    const base = {};
    // a held value is the joint's own (the person is setting it); the others start where the last answer left them
    for (const k of dofOf(j)) base[k] = hold?.has(j.id + '.' + k) ? jointValue(j, k) : start?.get(j.id)?.[k] ?? jointValue(j, k);
    fixed.set(j.id, base);
    for (const k of dofOf(j)) {
      if (hold && hold.has(j.id + '.' + k)) continue;
      if (isDriven(asm, j.id, k)) continue;   // ORS4.4: a coupled value follows its driver, it is not an unknown
      const lim = limitOf(j, k);
      const sc = VALUE_UNIT[k] === 'deg' ? (Math.PI / 180) * L : 1;
      vars.push({ j, k, sc, lo: lim ? lim.min : -Infinity, hi: lim ? lim.max : Infinity });
    }
  }
  const x = vars.map((v) => fixed.get(v.j.id)[v.k] * v.sc);
  const valsOf = (xx) => {
    const m = new Map([...fixed].map(([id, o]) => [id, { ...o }]));
    vars.forEach((v, i) => { m.get(v.j.id)[v.k] = xx[i] / v.sc; });
    return m;
  };
  // the residuals of the first `k` loop-closing joints (all of them by default)
  const resid = (xx, k = Infinity) => {
    const { closing } = walk(asm, joints, frames, valsOf(xx));
    const r = [];
    for (const c of closing.slice(0, k)) {
      const D = V.matMul(rigidInverse(c.have), c.want);
      const w = rotVec(D);
      r.push(D[12], D[13], D[14], w[0] * L, w[1] * L, w[2] * L);
    }
    return { r, closing };
  };
  const clamp = (xx) => { vars.forEach((v, i) => { xx[i] = Math.max(v.lo * v.sc, Math.min(v.hi * v.sc, xx[i])); }); return xx; };
  const norm2 = (r) => r.reduce((s, v) => s + v * v, 0);
  const worst = (r) => r.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
  const tol = 1e-9 * Math.max(1, L);
  const n = vars.length;
  const ALL = vars.map((_, i) => i);
  /** Central differences over the unknowns `cols` (J has one column per entry of cols). */
  const jac = (xx, r0, k = Infinity, cols = ALL) => {
    const h = 1e-6 * Math.max(1, L);
    const J = r0.map(() => new Float64Array(cols.length));
    cols.forEach((i, c) => {
      const xp = xx.slice(), xm = xx.slice();
      xp[i] += h; xm[i] -= h;
      const rp = resid(xp, k).r, rm = resid(xm, k).r;
      for (let q = 0; q < r0.length; q++) J[q][c] = (rp[q] - rm[q]) / (2 * h);
    });
    return J;
  };
  /** Damped Newton from x0 on the first k loops, moving only the unknowns `cols`, at most `cap` steps → { x, cur, it }. */
  const newton = (x0, k = Infinity, cap = LOOP_MAX_ITER, cols = ALL) => {
    const xs = x0.slice();
    let cur = resid(xs, k), it = 0, mu = 1e-9;
    const n = cols.length;
    while (it < cap && n && worst(cur.r) > tol) {
      it++;
      const J = jac(xs, cur.r, k, cols), m = cur.r.length;
      // the least-norm step dx = Jᵀ (J Jᵀ + μI)⁻¹ (−r) = (JᵀJ + μI)⁻¹ Jᵀ (−r): through whichever square is smaller (many loops
      // give more equations than unknowns, most of them met twice over)
      const wide = m > n, sz = wide ? n : m;
      const A = Array.from({ length: sz }, () => new Float64Array(sz));
      for (let a = 0; a < sz; a++) for (let b = 0; b <= a; b++) {
        let s2 = 0;
        if (wide) for (let q = 0; q < m; q++) s2 += J[q][a] * J[q][b];
        else for (let c = 0; c < n; c++) s2 += J[a][c] * J[b][c];
        A[a][b] = s2; A[b][a] = s2;
      }
      const g = wide ? Array.from({ length: n }, (_, c) => { let s2 = 0; for (let q = 0; q < m; q++) s2 -= J[q][c] * cur.r[q]; return s2; }) : cur.r.map((v) => -v);
      let peak = 0;
      for (let a = 0; a < sz; a++) peak = Math.max(peak, A[a][a]);
      let improved = false;
      for (let tries = 0; tries < 12 && !improved; tries++) {
        const Am = Array.from({ length: sz }, (_, a) => Array.from(A[a], (v, b) => v + (a === b ? mu * (A[a][a] + 1e-9 * peak) + 1e-15 : 0)));
        const y = V.solveDense(Am, g);
        if (!y || !y.every(Number.isFinite)) { mu = Math.max(mu * 100, 1e-9); continue; }
        let dx = y;
        if (!wide) { dx = new Array(n).fill(0); for (let c = 0; c < n; c++) { let s2 = 0; for (let a = 0; a < m; a++) s2 += J[a][c] * y[a]; dx[c] = s2; } }
        for (let alpha = 1, ls = 0; ls < 16; ls++, alpha /= 2) {
          const xn = xs.slice();
          cols.forEach((i, c) => { xn[i] += alpha * dx[c]; });
          clamp(xn);
          const rn = resid(xn, k);
          if (norm2(rn.r) < norm2(cur.r)) { for (const i of cols) xs[i] = xn[i]; cur = rn; improved = true; break; }
        }
        if (improved) mu = Math.max(mu / 10, 1e-12); else mu = Math.max(mu * 100, 1e-9);
      }
      if (!improved) break;
    }
    return { x: xs, cur, it };
  };
  // a good start (an edit, a drag) closes in a few steps; one that has not closed in LOOP_FIRST_TRY is likely in a dip
  let best = newton(x, Infinity, LOOP_FIRST_TRY);
  // far from the answer the equations of every loop at once can hold the solve in a dip that is not a closed position: close
  // the loops one at a time (each starting from the last answer), then all together, and keep whichever is closer
  if (worst(best.cur.r) > tol && best.cur.closing.length > 1) {
    // each loop in turn closed with only the unknowns no earlier loop uses (the earlier loops stay closed), then all together
    const { closing, up } = walk(asm, joints, frames, valsOf(x));
    const seen = new Set();
    let xi = x, its = best.it;
    closing.forEach((c, q) => {
      const path = loopPath(c, up);
      const cols = ALL.filter((i) => path.has(vars[i].j.id) && !seen.has(vars[i].j.id));
      for (const id of path) seen.add(id);
      if (!cols.length) return;
      const s1 = newton(xi, q + 1, LOOP_MAX_ITER, cols);
      xi = s1.x; its += s1.it;
    });
    const again = newton(xi);
    again.it += its;
    if (norm2(again.cur.r) < norm2(best.cur.r)) best = again;
  }
  // an angle comes back on the turn nearest where it started (the equations do not tell 50° from 410°), inside its limits
  vars.forEach((v, c) => {
    let a = best.x[c];
    if (VALUE_UNIT[v.k] === 'deg') {
      const s0 = x[c] / v.sc, val = a / v.sc;
      let w = s0 + ((((val - s0 + 180) % 360) + 360) % 360) - 180;
      if (w < v.lo || w > v.hi) { const up = w + 360, dn = w - 360; w = up >= v.lo && up <= v.hi ? up : dn >= v.lo && dn <= v.hi ? dn : val; }
      a = w * v.sc;
    }
    x[c] = a;
  });
  const cur = best.cur, it = best.it;
  // analysis at the answer
  const r = cur.r, m = r.length;
  const J = n ? jac(x, r) : [];
  const Q = [];
  let redundant = 0;
  for (let a = 0; a < m; a++) {
    const v = Float64Array.from(J[a] || []);
    const vn = Math.hypot(...v);
    if (!(vn > 1e-9)) { redundant++; continue; }
    for (let k = 0; k < n; k++) v[k] /= vn;
    for (let pass = 0; pass < 2; pass++) for (const b of Q) { let d = 0; for (let k = 0; k < n; k++) d += b[k] * v[k]; if (d) for (let k = 0; k < n; k++) v[k] -= d * b[k]; }
    const wn = Math.hypot(...v);
    if (wn < 1e-6) { redundant++; continue; }
    for (let k = 0; k < n; k++) v[k] /= wn;
    Q.push(v);
  }
  const det = new Float64Array(n);
  for (const b of Q) for (let k = 0; k < n; k++) det[k] += b[k] * b[k];
  const conflicts = [];
  cur.closing.forEach((c, i) => { if (Math.max(...r.slice(i * 6, i * 6 + 6).map(Math.abs)) > Math.max(tol * 1e3, 1e-6)) conflicts.push(c.joint.id); });
  const badGroups = new Set(conflicts.map((id) => group.get(id)));
  const states = new Map();
  for (const j of joints) {
    if (!onLoop.has(j.id)) continue;
    if (badGroups.has(group.get(j.id))) { states.set(j.id, 'over'); continue; }
    const free = vars.some((v, i) => v.j === j && det[i] < 1 - 1e-6);
    states.set(j.id, free ? 'under' : 'full');
  }
  const mobility = n - Q.length;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    status: conflicts.length ? 'over' : mobility > 0 ? 'under' : 'full', closed: !conflicts.length, mobility, redundant,
    conflicts, joints: states, values: withCoupled(asm, valsOf(x)), unknowns: n, equations: m, iterations: it, ms: t1 - t0,
  };
}

/** A solve's values with the coupled ones worked out from them (0.12 ORS4.4). */
function withCoupled(asm, values) {
  if (asm.couplings?.length) for (const [id, o] of coupledValues(asm, values)) if (values.has(id)) Object.assign(values.get(id), o);
  return values;
}

/** Write a solve's values into the joints (the loop closed as shown). Values are rounded to 1e-9. */
export function applySolved(asm, loops) {
  if (!loops || !loops.values) return;
  for (const [id, o] of loops.values) {
    const j = asm.joints.find((x) => x.id === id);
    if (!j) continue;
    for (const [k, v] of Object.entries(o)) j[k] = Math.round(v * 1e9) / 1e9;
  }
  applyCouplings(asm);   // ORS4.4
}

/** The joints placement walks from the grounded part (parents first), with the parent's mate normal in world axes. */
export function jointTree(asm, builds, world) {
  const out = [];
  if (!asm.instances.length) return out;
  const reached = new Set([asm.instances[0].id]);
  const done = new Set();
  let grew = true;
  // MW.1669: a script's sub-assembly that nothing joins to the grounded part is walked from its own first part
  const free = (asm.subs || []).filter((g) => g.gen);
  while (grew || free.length) {
    if (!grew) { const g = free.shift(); if (!reached.has(g.root)) reached.add(g.root); }
    grew = false;
    for (const j of asm.joints) {
      if (done.has(j.id)) continue;
      const ha = reached.has(j.a.inst), hb = reached.has(j.b.inst);
      if (ha === hb) { if (ha) done.add(j.id); continue; }
      done.add(j.id);
      const [pe, ce] = ha ? [j.a, j.b] : [j.b, j.a];
      reached.add(ce.inst); grew = true;
      let normal = [0, 1, 0];
      try {
        const inst = asm.instances.find((i) => i.id === pe.inst);
        const F = mateFrame(pe, builds.get(inst.part), asm.parts[inst.part].part);
        normal = V.norm(V.applyDir(world.get(pe.inst), [F[8], F[9], F[10]]));
      } catch { /* a broken joint explodes along +Y */ }
      out.push({ joint: j.id, parent: pe.inst, child: ce.inst, normal });
    }
  }
  return out;
}

/** Instances no joint path ties to the grounded part. */
export function freeIds(asm) {
  const reached = new Set(asm.instances.length ? [asm.instances[0].id] : []);
  const links = asm.subs || asm.groups ? [...asm.joints, ...heldTies(asm).map((x) => ({ a: { inst: x.a }, b: { inst: x.b } }))] : asm.joints;   // ORS4.4
  let grew = true;
  while (grew) {
    grew = false;
    for (const j of links) {
      const ha = reached.has(j.a.inst), hb = reached.has(j.b.inst);
      if (ha !== hb) { reached.add(ha ? j.b.inst : j.a.inst); grew = true; }
    }
  }
  const placed = placedIds(asm);   // MW.781: held by its placement
  return new Set(asm.instances.filter((i) => !reached.has(i.id) && !placed.has(i.id) && !i.pat && !i.mir && !i.hs).map((i) => i.id));
}

export function movePlace(place, { move = null, rotate = null } = {}) {
  let m = place;
  if (rotate) {
    if (!rotate.axis.every(Number.isFinite) || V.len(rotate.axis) < 1e-12 || !Number.isFinite(rotate.angle) || !rotate.about.every(Number.isFinite)) throw new Error(t('model.assembly.rotation_needs'));
    m = V.matMul(V.rotationAbout(rotate.about, V.norm(rotate.axis), rotate.angle), m);
  }
  if (move) {
    if (!move.every(Number.isFinite)) throw new Error(t('model.assembly.move_needs'));
    m = V.matMul(V.translation(move), m);
  }
  return m.map((v) => (Math.abs(v) < 1e-15 ? 0 : v));
}

export function moveInstance(asm, id, place) {
  const i = asm.instances.find((x) => x.id === id);
  if (!i) throw new Error(t('model.assembly.no_part'));
  if (i === asm.instances[0]) throw new Error(t('model.assembly.grounded_fixed'));
  if (i.pat) throw new Error(t('mw9.err_move_copy', { name: i.name }));   // 0.13 MW.9
  if (i.mir || i.hs) throw new Error(t('mw232.err_move_placed', { name: i.name }));
  if (placementOf(asm, id)) throw new Error(t('mw781.err.move_placed', { name: i.name }));   // MW.781
  if (!freeIds(asm).has(id)) throw new Error(t('model.assembly.placed_by_joints', { name: i.name }));
  if (!Array.isArray(place) || place.length !== 16 || !place.every((v) => Number.isFinite(v) && Math.abs(v) < 1e9)) throw new Error(t('model.assembly.bad_position'));
  if (i.sub || asm.groups?.length || asm.joints.length) {   // ORS4.4: a sub-assembly moves as one; 0.14 MW.366: so does a joined set, a rigid group included (nothing in it is fixed)
    const move = V.matMul(place, rigidInverse(i.place));
    for (const id of freeSet(asm, i.id)) if (id !== i.id) { const m = instanceOf(asm, id); m.place = V.matMul(move, m.place); }
  }
  i.place = [...place];
}

/**
 * Pairwise interference of the placed instances (manifold-3d intersection), each result with its kind (0.5 WL.33). A part's
 * cosmetic threads (tapped holes, Thread features not modelled: regen.threads) are modelled as plain cylinders at the major or
 * tap-drill size, so a bolt in a tapped hole overlaps; such an overlap is classified by the thread zones (tubes from the minor
 * to the major radius along each thread, in world space): inside both parts' zones = 'thread' (a threaded fit), inside one
 * part's only = 'thread-depth', else 'overlap'. touch: also pairs with no common volume whose faces are within touchTol.
 */
export function interference(asm, builds, world, M, { tol = 1e-6, touch = false, touchTol = 1e-3, cache = null, cut = null, keep = null, pairs = null } = {}) {   // cut: Map(copy id → build) of the copies an assembly cut changes (MW.782)   // cache: Map(part id → Manifold) the caller owns and deletes (0.14 MW.448: many looks at one assembly)
  const live = [];
  const T = (m) => { live.push(m); return m; };
  const solids = [];
  try {
    for (const i of asm.instances) {
      const own = cut?.get(i.id), b = own || builds.get(i.part);
      if (!b?.mesh) continue;
      let m = own ? null : cache?.get(i.part);
      if (!m) {
        const mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(b.mesh.positions), triVerts: new Uint32Array(b.mesh.indices) });
        mesh.merge();
        m = new M.Manifold(mesh);
        if (cache && !own) cache.set(i.part, m); else T(m);
      }
      solids.push({ id: i.id, m: T(m.transform(world.get(i.id))), zones: undefined, b, W: world.get(i.id), base: m });
    }
    // an instance's cosmetic thread zones, made once and only when an overlap needs them
    const zonesOf = (sd) => {
      if (sd.zones !== undefined) return sd.zones;
      const tubes = [];
      for (const th of sd.b.threads?.values?.() || []) {
        if (th.modelled) continue;
        for (const z of th.list || []) {
          if (!(z.r1 > 0) || !(z.depth > 0)) continue;
          const r0 = Math.max(0, (z.r0 ?? z.r1 * 0.8) * 0.97), r1 = z.r1 * 1.03 + 1e-3, m = Math.max(0.05 * z.r1, 1e-3), d = V.norm(z.d);
          const x = V.norm(Math.abs(d[0]) < 0.9 ? V.cross(d, [1, 0, 0]) : V.cross(d, [0, 1, 0])), y = V.cross(d, x);
          const ring = T(T(M.CrossSection.circle(r1, 48)).subtract(T(M.CrossSection.circle(r0, 48))));
          const tube = T(T(ring.extrude(z.depth + 2 * m)).translate([0, 0, -m]));
          tubes.push(T(T(tube.transform(V.basisMatrix(x, y, d, z.o))).transform(sd.W)));
        }
      }
      sd.zones = tubes.length ? (tubes.length === 1 ? tubes[0] : T(M.Manifold.union(tubes))) : null;
      return sd.zones;
    };
    const out = [];
    const tangents = tangentContacts(asm, builds, world);   // MW.82: pair → how far its two meshes may sink inside the true surfaces
    for (let x = 0; x < solids.length; x++) for (let y = x + 1; y < solids.length; y++) {
      const A = solids[x], B = solids[y], tc = tangents.get(pairKey(A.id, B.id));
      if (pairs && !pairs.has(pairKey(A.id, B.id))) continue;
      const a = A.m.boundingBox(), b = B.m.boundingBox(), pad = tc ? tc.eps : touch ? touchTol : 0;
      if ([0, 1, 2].some((k) => a.max[k] < b.min[k] - tol - pad || b.max[k] < a.min[k] - tol - pad)) continue;
      const common = T(A.m.intersect(B.m)), v = common.volume();
      if (tc) {   // MW.82: tangent surfaces touch; what is left after the round part is drawn in by the mesh's own error is a real clash
        const s = A.id === tc.a ? A : B, o = s === A ? B : A;
        const near = v > tol ? T(T(s.base.transform(tc.shrink)).transform(s.W)).intersect(o.m) : null;
        const clean = near ? T(near).volume() <= tol : A.m.minGap(B.m, 2 * tc.eps) <= tc.eps;
        if (clean) { if (touch) out.push({ a: A.id, b: B.id, volume: 0, kind: 'touch' }); continue; }
        if (!(v > tol)) continue;
      }
      if (v > tol) {
        const za = zonesOf(A), zb = zonesOf(B), small = Math.max(tol, 1e-4 * v);
        let kind = 'overlap';
        if (za || zb) {
          const any = za && zb ? T(za.add(zb)) : za || zb;
          if (T(common.subtract(any)).volume() <= small) kind = za && zb && T(common.subtract(T(za.intersect(zb)))).volume() <= small ? 'thread' : 'thread-depth';
        }
        const row = { a: A.id, b: B.id, volume: v, kind };
        if (keep?.(row)) row.mesh = meshData(common.getMesh());   // MW.1266: the shared volume, to draw it
        out.push(row);
      // ORS4.4: minGap answers its search length when nothing is nearer, so it must look further than the tolerance it is held to
      } else if (touch && A.m.minGap(B.m, 2 * touchTol) <= touchTol) out.push({ a: A.id, b: B.id, volume: 0, kind: 'touch' });
    }
    return out;
  } finally {
    for (const m of live) { try { m.delete(); } catch { /* gone */ } }
  }
}

/** A manifold mesh as plain positions and triangle numbers. */
function meshData(m) {
  const n = m.numProp, src = m.vertProperties, positions = new Float32Array(src.length / n * 3);
  for (let v = 0, o = 0; v < src.length; v += n, o += 3) { positions[o] = src[v]; positions[o + 1] = src[v + 1]; positions[o + 2] = src[v + 2]; }
  return { positions, indices: Uint32Array.from(m.triVerts) };
}

/** MW.82: for each pair of copies held by a tangent joint that stands as it says: which one is the round end, the mesh's
 *  sinking `eps` and the matrix (that part's coordinates) that draws it in by eps. A joint that does not hold is not listed. */
function tangentContacts(asm, builds, world) {
  const out = new Map();
  for (const j of asm.joints) {
    if (j.type !== 'tangent') continue;
    let g;
    try { g = tangentGeometry(asm, builds, j); } catch { continue; }
    const WA = world.get(j.a.inst), WB = world.get(j.b.inst);
    if (!WA || !WB) continue;
    const have = V.matMul(rigidInverse(WB), WA), want = tangentPose(g, j);
    if (have.some((v, k) => Math.abs(v - want[k]) > 1e-6)) continue;
    const build = (id) => builds.get(instanceOf(asm, id).part);
    const eps = TAN.sagitta(build(j.a.inst), g.A) + (g.B.plane ? 0 : TAN.sagitta(build(j.b.inst), g.B)) + 1e-3;
    out.set(pairKey(j.a.inst, j.b.inst), { a: j.a.inst, eps, shrink: TAN.shrink(g.A, eps) });
  }
  return out;
}

/** The kinds of interference results, in the order they are listed. */
export const CLASH_KINDS = ['overlap', 'thread-depth', 'thread', 'touch'];
const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
/** The results the assembly's filters leave shown, and the ones they hide. */
export function filterClashes(asm, list) {
  const f = asm.clashFilter, hide = new Set(f?.hide || []), pairs = new Set((f?.pairs || []).map(([a, b]) => pairKey(a, b)));
  const shown = [], hidden = [];
  for (const c of list || []) (hide.has(c.kind) || pairs.has(pairKey(c.a, c.b)) ? hidden : shown).push(c);
  return { shown, hidden };
}
/** Show or hide a kind (one edit; the caller makes it an undo step). */
export function setKindHidden(asm, kind, hidden) {
  if (!CLASH_KINDS.includes(kind)) return;
  const f = asm.clashFilter || (asm.clashFilter = { hide: [], pairs: [] });
  f.hide = f.hide.filter((k) => k !== kind);
  if (hidden) f.hide.push(kind);
  f.hide.sort((x, y) => CLASH_KINDS.indexOf(x) - CLASH_KINDS.indexOf(y));
  tidyFilter(asm);
}
/** Hide (or show again) one pair of instances. */
export function setPairHidden(asm, a, b, hidden) {
  const f = asm.clashFilter || (asm.clashFilter = { hide: [], pairs: [] });
  const k = pairKey(a, b);
  f.pairs = f.pairs.filter(([x, y]) => pairKey(x, y) !== k);
  if (hidden) f.pairs.push(a < b ? [a, b] : [b, a]);
  tidyFilter(asm);
}
function tidyFilter(asm) { if (asm.clashFilter && !asm.clashFilter.hide.length && !asm.clashFilter.pairs.length) delete asm.clashFilter; }
/** Untrusted filters from a file, against the assembly's instances (pairs of instances it no longer has are dropped). */
export function readClashFilter(raw, insts) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw) || !Array.isArray(raw.hide ?? []) || !Array.isArray(raw.pairs ?? []) || (raw.pairs || []).length > 5000) throw new Error(t('asm.clash.err_filter'));
  const hide = [...new Set(raw.hide || [])];
  if (!hide.every((k) => CLASH_KINDS.includes(k))) throw new Error(t('asm.clash.err_filter'));
  const pairs = [], seen = new Set();
  for (const pr of raw.pairs || []) {
    if (!Array.isArray(pr) || pr.length !== 2 || !pr.every((x) => typeof x === 'string' && /^i\d{1,9}$/.test(x)) || pr[0] === pr[1]) throw new Error(t('asm.clash.err_filter'));
    const k = pairKey(pr[0], pr[1]);
    if (!insts.has(pr[0]) || !insts.has(pr[1]) || seen.has(k)) continue;
    seen.add(k); pairs.push(pr[0] < pr[1] ? [pr[0], pr[1]] : [pr[1], pr[0]]);
  }
  hide.sort((x, y) => CLASH_KINDS.indexOf(x) - CLASH_KINDS.indexOf(y));
  return hide.length || pairs.length ? { hide, pairs } : null;
}

/** Step a joint through its range and report interference at each step. → [{ value, pairs }] */
export function motionCheck(asm, builds, M, jointId, from, to, steps = 12, key = null) {
  const j = asm.joints.find((x) => x.id === jointId);
  if (!j) throw new Error(t('model.assembly.no_joint'));
  key = key || dofOf(j)[0] || 'angle';
  const by = couplingDriving(asm, j.id, key);   // ORS4.4
  if (by) throw new Error(t('asm.couple.err.driven_sweep', { name: by.name }));
  const keep = j[key];
  const L = limitOf(j, key);
  if (L) { from = Math.max(L.min, Math.min(L.max, from)); to = Math.max(L.min, Math.min(L.max, to)); }
  const out = [];
  const hold = new Set([j.id + '.' + key]);
  let start = null;
  try {
    for (let s = 0; s <= steps; s++) {
      j[key] = from + (to - from) * s / steps;
      // the swept value is held and a loop follows it, each step starting from the last (0.7 D7.40)
      const { world, loops } = placeAll(asm, builds, { hold, start });
      start = loops?.values?.size ? loops.values : null;
      out.push({ value: j[key], pairs: interference(asm, builds, world, M), closed: loops ? loops.closed : true });
    }
  } finally { j[key] = keep; }
  return out;
}

// ---------------------------------------------------------------- files

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const text = (s, max = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);

/** What one assembly file may hold (readAssembly): placing is linear since the id map (PERF.40); the browser's memory is the limit. */
export const MAX_INSTANCES = 50000, MAX_JOINTS = 100000;
/** 0.14 MW.160: whether the last readAssembly left a broken list of saved views out (the opener says it in words). */
let savedViewsDropped = false;
export const lastSavedViewsDropped = () => savedViewsDropped;
let homeViewDropped = false;
export const lastHomeViewDropped = () => homeViewDropped;
/** 0.14 MW.232: how many patterns, mirrors or hole sets the last readAssembly could not read and left out. */
let attachDropped = 0;
export const lastAttachDropped = () => attachDropped;
let layoutsDropped = 0;
export const lastLayoutsDropped = () => layoutsDropped;
/** Check an opened assembly file; returns a clean assembly or throws Error. */
export function readAssembly(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { throw new Error(t('model.assembly.file.not_json')); } }
  if (j?.format === 'partcraft-drawing') throw new Error(t('mw1433.err.is_drawing'));   // MW.1433
  if (!j || j.format !== FORMAT) throw new Error(t('model.assembly.file.not_asm'));
  if (!Number.isInteger(j.version) || j.version < 1) throw new Error(t('model.assembly.file.no_version'));
  if (j.version > VERSION) throw new Error(t('model.assembly.file.newer', { version: j.version, max: VERSION }));
  const asm = newAssembly(text(j.name) || 'Assembly1');
  readInfo(j, asm);   // 0.16 MW.1490: created and description (an older PartCraft drops them)
  if (j.designKind === 'both') asm.designKind = 'both';   // 0.15 MW.392 (design-kind.js)
  { const dc = cleanDeckChoices(j.pptx); if (dc) asm.pptx = dc; }   // MW.1661: the Presentation window's choices (no file version)
  const eos = cleanExportOnSave(j.exportOnSave); if (eos?.on) asm.exportOnSave = eos;   // 0.17 MW.1511
  const ids = new Set();
  let maxN = 0;
  const take = (id, re) => { if (typeof id !== 'string' || !re.test(id) || ids.has(id)) throw new Error(t('model.assembly.file.bad_id')); ids.add(id); maxN = Math.max(maxN, +id.slice(1)); return id; };
  if (!j.parts || typeof j.parts !== 'object' || Object.keys(j.parts).length > 2000) throw new Error(t('model.assembly.file.no_parts'));
  for (const [pid, p] of Object.entries(j.parts)) {
    take(pid, /^p\d{1,9}$/);
    let part, props;
    try { part = readPart(p.part); props = readPartProps(p); } catch (e) { throw new Error(t('model.assembly.file.part_problem', { name: text(p.name) || pid, message: e.message })); }
    const cfg = readEntryCfg(p.cfg);   // 0.14 MW.245
    if (cfg && !hasName({ part, cfg })) part = restoreSaved(part, cfg.saved);   // a name the part no longer has: built as saved, and said (missingConfigs)
    asm.parts[pid] = { name: text(p.name) || part.name, part, ...props, ...(readBox(p.box) ? { box: readBox(p.box) } : {}), ...(cfg ? { cfg } : {}), ...(readLink(p.link) ? { link: readLink(p.link) } : {}), ...(part.mirrored && typeof p.handedOf === 'string' && /^p\d{1,9}$/.test(p.handedOf) ? { handedOf: p.handedOf } : {}) };
  }
  if (!Array.isArray(j.instances)) throw new Error(t('model.assembly.file.no_instances'));
  // FX (0.10 PERF.40): a file over the cap said "no instance list"; it says how many it has and how many PartCraft opens
  if (j.instances.length > MAX_INSTANCES) throw new Error(t('model.assembly.file.too_many_instances', { n: j.instances.length.toLocaleString('en-US'), max: MAX_INSTANCES.toLocaleString('en-US') }));
  for (const i of j.instances) {
    if (!asm.parts[i.part]) throw new Error(t('model.assembly.file.inst_missing_part'));
    if (!Array.isArray(i.place) || i.place.length !== 16 || !i.place.every(num)) throw new Error(t('model.assembly.file.inst_bad_place'));
    asm.instances.push({ id: take(i.id, /^i\d{1,9}$/), part: i.part, name: text(i.name, 80) || i.id, place: [...i.place], ...(i.sub !== undefined ? { sub: i.sub } : {}),
      ...(typeof i.color === 'string' && /^#[0-9a-f]{6}$/i.test(i.color) ? { color: i.color } : {}), ...(i.hidden === true ? { hidden: true } : {}), ...(i.nopick === true ? { nopick: true } : {}), ...(i.unloaded === true ? { unloaded: true } : {}), ...(i.out === true ? { out: true } : {}) });   // 0.14 MW.575: left unloaded (no version change)   // 0.14 MW.551: Not pickable   // ORS4.46: a copy's own color, and hidden (no version bump: an older PartCraft opens it without them)
  }
  if (!Array.isArray(j.joints)) throw new Error(t('model.assembly.file.no_joints'));
  if (j.joints.length > MAX_JOINTS) throw new Error(t('model.assembly.file.too_many_joints', { n: j.joints.length.toLocaleString('en-US'), max: MAX_JOINTS.toLocaleString('en-US') }));
  const insts = new Set(asm.instances.map((i) => i.id));
  const end = (e, round = false) => {
    if (!e || !insts.has(e.inst)) throw new Error(t('model.assembly.file.joint_missing_part'));
    const out = { inst: e.inst, plane: null };
    if (!e.plane || typeof e.plane !== 'object') throw new Error(t('model.assembly.file.joint_no_face'));
    if (round && e.plane.kind === 'round') {   // MW.82: a cylinder or sphere face by its name
      const { name, at } = e.plane;
      if (typeof name !== 'string' || !/^f\d{1,16}[A-Za-z0-9_.:\-]{0,200}$/.test(name) || !Array.isArray(at) || at.length !== 3 || !at.every(num)) throw new Error(t('model.assembly.file.joint_bad_face'));
      out.plane = { kind: 'round', name, at: [...at] };
      return out;
    }
    if (e.con !== undefined) {   // MW.370: a part's connector (the plane is only where it stood)
      if (typeof e.con !== 'string' || !/^c\d{1,9}$/.test(e.con)) throw new Error(t('model.assembly.file.joint_bad_face'));
      out.con = e.con; out.conName = text(e.conName, 80) || e.con;
    }
    // part.js's plane check (named faces too); any feature id is let through, so a joint to a deleted feature opens and says so
    try { out.plane = readPlane(e.plane, { has: (id) => typeof id === 'string' && /^f\d{1,16}$/.test(id) }); } catch { throw new Error(t('model.assembly.file.joint_bad_face')); }
    if (e.plane2 !== undefined) {   // MW.395: the second face of a Center joint
      if (!e.plane2 || typeof e.plane2 !== 'object') throw new Error(t('model.assembly.file.joint_bad_face'));
      try { out.plane2 = readPlane(e.plane2, { has: (id) => typeof id === 'string' && /^f\d{1,16}$/.test(id) }); } catch { throw new Error(t('model.assembly.file.joint_bad_face')); }
    }
    if (e.origin !== undefined) {   // MW.1274
      const o = readOrigin(e.origin);
      if (!o) throw new Error(t('model.assembly.file.joint_bad_face'));
      out.origin = o;
    }
    if (e.axis) {
      if (!/^f\d{1,16}$/.test(e.axis.feature) || !(e.axis.index === undefined || (Number.isInteger(e.axis.index) && e.axis.index >= 0 && e.axis.index < 10000))) throw new Error(t('model.assembly.file.joint_bad_axis'));
      out.axis = { feature: e.axis.feature, ...(e.axis.index !== undefined ? { index: e.axis.index } : {}) };
    }
    if (e.center === true && e.con === undefined) out.center = true;   // MW.1592
    if (e.at !== undefined && !out.axis) {   // ORS4.16
      if (!Array.isArray(e.at) || e.at.length !== 3 || !e.at.every(num)) throw new Error(t('model.assembly.file.joint_bad_axis'));
      out.at = [...e.at];
    }
    return out;
  };
  for (const jt of j.joints) {
    if (!JOINT_TYPES[jt.type]) throw new Error(t('model.assembly.file.joint_unknown'));
    if (!num(jt.angle ?? 0) || !num(jt.offset ?? 0) || [...EXTRA_VALUES, ...XY_KEYS].some((k) => jt[k] !== undefined && !num(jt[k]))) throw new Error(t('model.assembly.file.joint_bad_value'));
    const tan = jt.type === 'tangent';
    const a = end(jt.a, tan), b = end(jt.b, tan);
    if (tan && (a.plane.kind !== 'round' || !TAN.PAIRS.includes(jt.pair))) throw new Error(t('model.assembly.file.joint_bad_face'));
    if (a.inst === b.inst) throw new Error(t('model.assembly.file.joint_self'));
    const jj = { id: take(jt.id, /^j\d{1,9}$/), name: text(jt.name, 60) || jt.id, type: jt.type, a, b, angle: jt.angle ?? 0, offset: jt.offset ?? 0 };
    for (const k of EXTRA_VALUES) if (jt[k] !== undefined) jj[k] = jt[k];
    if (XY_TYPES.has(jt.type)) for (const k of XY_KEYS) if (jt[k]) jj[k] = jt[k];   // 0.15 MW.743
    if (jt.from !== undefined && jt.from !== null) { const f = readFrom(jt.from); if (!f) throw new Error(t('model.assembly.file.joint_bad_value')); jj.from = f; }   // MW.1483
    if (jt.level === true && jt.type === 'planar') jj.level = true;   // MW.1592
    if (jt.glued === true) setGlue(jj, { glued: true, glue: jt.glue, glueNote: jt.glueNote });   // MW.1766
    if (tan) { jj.pair = jt.pair; if (jt.inside === true) jj.inside = true; if (jt.flip === true) jj.flip = true; }   // MW.82
    if (jt.limits !== undefined && jt.limits !== null) {
      const L = readLimits(jt.limits, jt.type);
      if (L) jj.limits = L;
    }
    if (jt.rest !== undefined && jt.rest !== null) { const R = readRestSafe(jt.rest, jt.type)  /* shape only: a limit moved past a rest is kept and shown */; if (R) { jj.rest = R; if (jt.restReturn === true) jj.restReturn = true; } }   // 0.14 MW.483: the value a joint goes back to (no file version: an older reader drops it)
    if (jt.sub !== undefined) jj.sub = jt.sub;   // ORS4.4
    { const x = cleanExpr(jt.expr, JOINT_KEYS); if (x) jj.expr = x; }   // 0.14 MW.556
    asm.joints.push(jj);
  }
  const subs = readSubs(j.subs, asm, take);   // ORS4.4: sub-assemblies, then the couplings between joint values
  if (subs.length) asm.subs = subs;
  const empties = readEmptySubs(j.emptySubs, asm, take);   // 0.15 MW.765
  if (empties.length) asm.emptySubs = empties;
  const grps = readGroups(j.groups, asm, take);   // 0.14 MW.366: rigid groups (an older reader ignores the key)
  if (grps.length) asm.groups = grps;
  const csets = readContactSets(j.contactSets, insts);   // 0.14 MW.448: contact sets (an older reader ignores the key)
  if (csets.length) asm.contactSets = csets;
  const grids = readGrids(j.grids, insts, readPlane, take);   // 0.14 MW.281: grids of positions (no version change: an older reader ignores the key)
  if (grids.length) asm.grids = grids;
  const cps = readCouplings(j.couplings, asm, take);
  if (cps.length) { asm.couplings = cps; applyCouplings(asm); }
  asm.views = readViews(j.views, insts, take);
  const ord = readOrder(j.order, insts);   // 0.16 MW.1588
  if (ord) asm.order = ord;
  const mu = readUnits(j.measureUnits, true);   // 0.14 MW.256: the unit Measure answers in (no file version: an older reader ignores the key)
  if (mu) asm.measureUnits = mu;
  { const ws = readWeldStandard(j.weldStandard); if (ws) asm.weldStandard = ws; }   // 0.16 MW.1605: the assembly's welding symbol standard
  // 0.15 MW.745: the unit the assembly's boxes and readouts show (as a part's sizeUnits; no file version: an older reader shows millimeters)
  const shown = readUnits(j.sizeUnits, true);
  if (shown && (shown.unit !== 'mm' || shown.places !== undefined)) asm.sizeUnits = shown;
  const named = readOwnUnit(j.ownUnit);
  if (named) asm.ownUnit = named;
  const sv = readSavedViews(j.savedViews);   // 0.14 MW.160: views saved by name (`views` above are the exploded views)
  savedViewsDropped = sv.bad;
  if (sv.views.length) { asm.savedViews = sv.views; cleanSavedViews(asm, { body: (id) => insts.has(id) }); }
  if (typeof j.exportSavedView === 'string' && /^v[1-9]\d{0,8}$/.test(j.exportSavedView)) asm.exportSavedView = j.exportSavedView;   // MW.1479: exports hold what this saved view shows (an older build ignores it and writes every part)
  const home = readHome(j.homeView, asm);   // MW.664: the home view (after the saved views: it may name one)
  homeViewDropped = home.bad;
  if (home.home) asm.homeView = home.home;
  { const ss = readSelSets(j.selSets); if (ss.sets.length) asm.selSets = ss.sets; }   // 0.14 MW.379: named selections (an older reader ignores the key)
  const notes = { dropped: 0 };
  const pts = readPatterns(j.patterns, asm, take, notes);   // 0.13 MW.9: marks the copies
  if (pts.length) asm.patterns = pts;
  for (const x of pts) { const e = cleanExpr(j.patterns.find((r) => r?.id === x.id)?.expr, PATTERN_KEYS); if (e) x.expr = e; }   // 0.14 MW.556
  readAsmLink(j, asm);
  const mrs = readMirrors(j.mirrors, asm, take, notes);   // 0.14 MW.232
  if (mrs.length) asm.mirrors = mrs;
  const hss = readHoleSets(j.holeSets, asm, take, notes);
  if (hss.length) asm.holeSets = hss;
  layoutsDropped = notes.dropped;
  for (const jt of asm.joints) for (const e of [jt.a, jt.b]) if (insts.has(e.inst) && asm.instances.find((x) => x.id === e.inst).pat) throw new Error(t('model.assembly.file.joint_missing_part'));
  const fps = readFramePlaces(j.framePlaces, insts, take);   // MW.781 (after the pattern copies are known)
  if (fps.length) asm.framePlaces = fps;
  const sts = readStates(j.states, insts, new Set(asm.joints.map((x) => x.id)), take);   // 0.13 MW.8
  if (sts.length) asm.states = sts;
  const prt = readPrint(j.print, new Set(Object.keys(asm.parts)));   // 0.13 MW.62: how the parts lie for printing; no version change (older readers skip the key)
  if (prt) asm.print = prt;
  if (DRAG_MOVES.includes(j.dragMoves)) asm.dragMoves = j.dragMoves;   // MW.1387: what a drag moves, kept with the assembly (no version change: an older reader drops the key)
  const pck = readPack(j.pack, new Set(Object.keys(asm.parts)));   // 0.14 MW.442: the arrangement in a box (no version change: an older reader drops the key)
  if (pck) asm.pack = pck;
  const nm = readNumbering(j.numbering);   // 0.14 MW.170: the part numbering scheme (no version change: an older reader drops the key)
  if (nm) asm.numbering = nm;
  { const ex = cleanExtra(j.bomExtra); if (ex.length) asm.bomExtra = ex; }   // MW.1012: rows of your own in the parts list (no version change: an older reader drops the key)
  if (Array.isArray(j.codeTemplates)) { const ct = readTemplates(j.codeTemplates); if (ct.length) asm.codeTemplates = ct; }   // 0.14 MW.454: the code templates saved in the assembly file
  const cf = readClashFilter(j.clashFilter, insts);
  if (cf) asm.clashFilter = cf;
  const su = readStackups(j.stackups, asm.instances.map((i) => i.id));
  if (su.length) asm.stackups = su;
  if (j.stock !== undefined && j.stock !== null) { const st = cleanStock(j.stock); if (st.items.length) asm.stock = st; }
  if (j.laser !== undefined && j.laser !== null) { const lj = cleanJob(j.laser); if (lj.layers.length) asm.laser = lj; }   // 0.7 SU.772: the Laser program's settings   // 0.7 SU.755: offcut stock
  const mo = readMotionSpec(j.motion, asm.instances.map((i) => i.id), asm.joints.map((x) => x.id));   // 0.8 EG.7: the Motion study's settings
  if (mo) asm.motion = mo;
  const many = readMotionStudies(j.motions, j.motionAt, asm.instances.map((i) => i.id));   // 0.17 ORS4.43: several named studies
  if (many.list.length) { asm.motions = many.list; asm.motionAt = many.at; asm.motion = { ...many.list[many.at] }; maxN = Math.max(maxN, many.maxRef); }
  const cs = readContact(j.contactStudy, asm.instances.map((i) => i.id));   // 0.8 SU.891: the contact study's pairs and settings (no version change)
  if (cs) asm.contactStudy = cs;
  const cg = readClearance(j.clearance, asm.instances.map((i) => i.id));   // 0.14 MW.174: the Clearance check's gap and chosen pairs
  if (cg) asm.clearance = cg;
  if (j.drawing !== undefined && j.drawing !== null) asm.drawing = readDrawing(j.drawing);   // ORS4.14: the assembly drawing
  if (j.drawingSet !== undefined && j.drawingSet !== null) asm.drawingSet = readDrawingSet(j.drawingSet, readDrawing, t('file.drawing.set_bad'));   // ORS4.42
  { const ad = readAddonData(j.addonData); if (ad) asm.addonData = ad; }   // 0.14 MW.520: kept as written, with or without the add-on (no version change: an older PartCraft drops it)
  if (j.harnessRows === false) asm.harnessRows = false;   // MW.520: the parts list's Harness rows box, off
  const tc = readTraces(j.traces, take);   // 0.14 MW.262: kept paths; one whose part is gone stays, marked
  if (tc.traces.length) asm.traces = tc.traces;
  if (Array.isArray(j.pins)) { const jid = new Set(asm.joints.map((x) => x.id)); const pins = [...new Set(j.pins.filter((x) => typeof x === 'string' && jid.has(x)))]; if (pins.length) asm.pins = pins; }   // 0.14 MW.455: joints left out of a drag's solve (view state; no version change)
  { const cn = readAsmCodeNotes(j.codeNotes); if (cn) asm.codeNotes = cn; }   // 0.16 MW.1425: comments of the Code view (no version change: an older reader drops the key)
  const at = cleanAttachments(j.attachments);   // 0.15 MW.691: the assembly's own list (each part keeps its own)
  if (at.list.length) asm.attachments = at.list;
  attachDropped = at.dropped;
  const env = readEnvelope(j.envelope);   // 0.15 MW.632
  if (env) asm.envelope = env;
  const cuts = readCuts(j.cuts, insts, readPlane, take);   // MW.782
  if (cuts.length) asm.cuts = cuts;
  { const ms = readMounts(j.mounts, asm, take); if (ms.length) asm.mounts = ms; }   // MW.1082: after the cuts and the hole sets
  const nts = cleanAsmNotes(j.notes);   // 0.14 MW.65 lane 2: numbered notes on faces of placed parts (no version change: an older reader drops the key)
  if (nts.length) asm.notes = nts;
  { const st = cleanSteps(j.assistSteps); if (st) asm.assistSteps = st; }   // 0.16 MW.1512
  { const tk = j.talk ? cleanTalk(j.talk) : null; if (tk) asm.talk = tk; }   // 0.16 MW.1502: the assembly's own conversation (no version change)
  const tbl = readTable(j.table, new Set(asm.instances.map((i) => i.id)), new Set(asm.joints.map((x) => x.id)));   // 0.14 MW.493: configurations of the assembly (a file with one is version 18)
  if (tbl) { asm.table = tbl; for (const id of [...tbl.cols.map((c) => +c.id.slice(1)), ...tbl.rows.map((r) => +r.id.slice(1))]) maxN = Math.max(maxN, id); }
  asm.seq = Math.max(maxN + 1, tc.maxRef + 1, Number.isInteger(j.seq) && j.seq > 0 && j.seq < 5e8 ? j.seq : 1);   // MW.1433: the file's own counter: the id of a part deleted before the save is not given to a new one (a dimension that lost its part would take hold of that)
  asm.version = fileVersion(asm);   // what its contents need (and what it is written as)
  return asm;
}

/** Joint limits from a file or the panel: { min, max } (the first value) or { <value>: { min, max }, … } with min < max
 *  (degrees within ±3600, mm within ±1e6), or throws. → the same shape, or null for a joint with nothing to limit. */
export function readLimits(L, type) {
  const dof = JOINT_DOF[type] || [];
  if (!dof.length) return null;
  const one = (x, key) => {
    if (!x || typeof x !== 'object' || !num(x.min) || !num(x.max) || !(x.min < x.max)) throw new Error(t('asm.limits.err_bad'));
    const cap = VALUE_UNIT[key] === 'deg' ? 3600 : 1e6;
    if (Math.abs(x.min) > cap || Math.abs(x.max) > cap) throw new Error(t('asm.limits.err_range'));
    return { min: x.min, max: x.max };
  };
  if (!L || typeof L !== 'object') throw new Error(t('asm.limits.err_bad'));
  if (typeof L.min === 'number' || typeof L.max === 'number') return one(L, dof[0]);
  const out = {};
  for (const [k, x] of Object.entries(L)) {
    if (!dof.includes(k)) throw new Error(t('asm.limits.err_name'));
    out[k] = one(x, k);
  }
  return Object.keys(out).length ? out : null;
}

/** readLimits that answers null instead of throwing (limits that no longer fit a joint's new type). */
export function readLimitsSafe(L, type) { try { return readLimits(L, type); } catch { return null; } }

/** 0.14 MW.483: a joint's rest value for one of its values (a number) or null; `rest` is { <value>: number }. */
export function restOf(j, key = dofOf(j)[0]) { const v = j.rest?.[key]; return typeof v === 'number' && dofOf(j).includes(key) ? v : null; }
/** The problem with a rest value against the joint's limits, or '' (a rest outside the limits is refused when set; a limit moved past it is shown under Joints). */
export function restProblem(j, key, v = restOf(j, key), L = limitOf(j, key)) {
  if (v === null || !L || (v >= L.min - 1e-9 && v <= L.max + 1e-9)) return '';
  return t('asm.rest.err_outside', { value: Math.round(v * 1e6) / 1e6, min: L.min, max: L.max });
}
/** Rest values from a file or the panel: { <value>: number } for values the joint lets move, each inside the limits, or throws. → the same shape, or null. */
export function readRest(R, type, limits) {
  const dof = JOINT_DOF[type] || [];
  if (!R || typeof R !== 'object' || Array.isArray(R)) throw new Error(t('asm.rest.err_bad'));
  const out = {};
  for (const [k, v] of Object.entries(R)) {
    if (!dof.includes(k)) throw new Error(t('asm.rest.err_name'));
    const cap = VALUE_UNIT[k] === 'deg' ? 3600 : 1e6;
    if (!num(v) || Math.abs(v) > cap) throw new Error(t('asm.rest.err_bad'));
    const pr = restProblem({ type, limits }, k, v);
    if (pr) throw new Error(pr);
    out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}
/** readRest that answers null instead of throwing. */
export function readRestSafe(R, type, limits) { try { return readRest(R, type, limits); } catch { return null; } }
/** A rest a limit has been moved past: nothing moves, the problem shows under Joints. */
export function restProblems(asm) {
  const out = [];
  for (const j of asm.joints) for (const k of dofOf(j)) { const m = restProblem(j, k); if (m) out.push({ joint: j.id, rest: true, message: t('model.assembly.joint_problem', { name: j.name, message: m }) }); }
  return out;
}
/** The values of a joint that are away from its rest (a value with no rest is never away). → [{ key, rest, value }] */
export function awayFromRest(j) {
  const out = [];
  for (const k of dofOf(j)) { const r = restOf(j, k); if (r === null) continue; const v = jointValue(j, k); if (Math.abs(v - r) > 1e-6) out.push({ key: k, rest: r, value: v }); }
  return out;
}

/** 5 with tolerance stack-ups (0.6 LC.18); 4 with interference filters (0.5 WL.33); 3 when a joint is of a 0.4 type or limits a
 *  value per name; else 2 (readers of version 2 open it). */
export const usesFlushFaces = (asm) => asm.joints.some((j) => j.level || j.a.center || j.b.center);   // MW.1592
export const usesWeldStandard = (asm) => !!asm.weldStandard || usesWeldFields(asm.drawing) || !!asm.drawingSet?.list.some((e) => usesWeldFields(e.drawing));   // MW.1605
export const usesDrawingLines = (asm) => [asm.drawing, ...(asm.drawingSet?.list || []).map((e) => e.drawing)].some((d) => usesDrawingEnds(d) || usesDimExtras(d));   // MW.1725, MW.1755
const usesLineChoices = (asm) => [asm.drawing, ...(asm.drawingSet?.list || []).map((e) => e.drawing)].some((d) => usesDrawingLines1765(d));
export const usesStackTurns = (asm) => !!asm.stackups?.some(hasTurns);   // MW.1798
const usesDims = (asm) => [asm.drawing, ...(asm.drawingSet?.list || []).map((e) => e.drawing)].some(usesPlacedDims);   // MW.1433
export const fileVersion = (asm) => (usesDims(asm) ? 49 : usesStackTurns(asm) ? 48 : usesGlue(asm) ? 47 : usesLineChoices(asm) ? 46 : usesRingOrigins(asm) ? 45 : usesDrawingLines(asm) ? 44 : asm.subs?.some((g) => g.gen) ? 43 : asm.order?.edited && asm.order.steps.some((s) => s.how) ? 42 : usesWeldStandard(asm) ? 41 : usesFlushFaces(asm) ? 40 : asm.order?.edited ? 39 : asm.exportOnSave?.on ? 38 : asm.joints.some((j) => j.from) ? 37 : usesOrigins(asm) ? 36 : asm.drawingSet?.list.length > 1 ? 35 : asm.motions?.length ? 34 : asm.drawing?.revTable ? 33 : usesTypedScale(asm.drawing) ? 32 : usesConnectorJoints(asm) ? 31 : asm.joints.some((j) => j.type === 'tangent') ? 30 : asm.cuts?.length ? 29 : usesFramePlaces(asm) ? 28 : usesJointXY(asm) ? 27 : usesSheetCopyGrid(asm.drawing) ? 26 : usesAsmParams(asm) ? 25 : asm.envelope ? 24 : drawingUsesMetric(asm.drawing) ? 23 : asm.attachments?.length || Object.values(asm.parts).some((p) => p.part?.attachments?.length) ? 22 : usesFreeViews(asm.drawing) ? 21 : asm.drawing?.border ? 20 : usesDetailShapes(asm.drawing) ? 19 : asm.table?.rows?.length || asm.instances.some((i) => i.out) ? 18 : asm.states?.some((s) => s.colors === true) ? 17 : asm.patterns?.some((p) => p.count2 > 1 || p.skip?.length) || asm.holeSets?.some((s) => s.repeat) || asm.mirrors?.some((m) => m.set) ? 16 : asm.joints.some((j) => j.a.plane2 || j.b.plane2) ? 15 : asm.traces?.length ? 14 : Object.values(asm.parts).some((p) => p.cfg?.name) ? 13 : asm.mirrors?.length || asm.holeSets?.length || asm.patterns?.some((p) => p.kind === 'path') || Object.values(asm.parts).some((p) => p.part?.mirrored) ? 12 : asm.clearance?.pairs?.length ? 11 : asm.states?.length || asm.patterns?.length ? 10 : asm.drawing ? 9 : asm.joints.some((j) => j.a.at || j.b.at) || Object.values(asm.parts).some((p) => p.part?.mate || p.part?.stdPart) ? 8 : asm.subs?.length || asm.couplings?.length ? 7 : asm.stackups?.some(isVector) ? 6 : asm.stackups?.length ? 5 : asm.clashFilter ? 4 : asm.joints.some((j) => NEW_TYPES.has(j.type) || (j.limits && typeof j.limits.min !== 'number') || EXTRA_VALUES.some((k) => j[k] !== undefined && j[k] !== 0)) ? 3 : 2);
export const toJSON = (asm) => JSON.stringify({ ...asm, version: fileVersion(asm) }, null, 1);

/** 0.17 ORS4.43: the named studies of a file. One whose joint is gone is KEPT (the card says so); maxRef keeps its id from being taken. */
export function readMotionStudies(raw, at, instIds) {
  const list = [];
  let maxRef = 0;
  for (const r of Array.isArray(raw) ? raw.slice(0, MAX_STUDIES) : []) {
    if (!r || typeof r.joint !== 'string' || !/^j\d{1,9}$/.test(r.joint)) continue;
    const spec = readMotionSpec(r, instIds, [r.joint]);
    if (!spec) continue;
    maxRef = Math.max(maxRef, +r.joint.slice(1));
    list.push({ ...spec, name: cleanStudyName(r.name) || String(list.length + 1) });
  }
  return { list, at: Number.isInteger(at) && at >= 0 && at < list.length ? at : 0, maxRef };
}

/** The Motion study's settings from a file (untrusted) → a clean copy, or null when absent or not usable (0.8 EG.7). */
export function readMotionSpec(raw, instIds, jointIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !jointIds.includes(raw.joint)) return null;
  const n = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  const key = typeof raw.key === 'string' && /^[a-z]{1,12}$/i.test(raw.key) ? raw.key : null;
  const tracks = (Array.isArray(raw.tracks) ? raw.tracks : []).slice(0, 12).filter((q) => q && instIds.includes(q.inst)).map((q) => ({
    inst: q.inst, at: Array.isArray(q.at) && q.at.length === 3 && q.at.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7) ? q.at.slice() : null,
    name: typeof q.name === 'string' ? q.name.slice(0, 80) : '' }));
  return { joint: raw.joint, key, from: n(raw.from, -1e6, 1e6, 0), to: n(raw.to, -1e6, 1e6, 90), duration: n(raw.duration, 1e-3, 3600, 2), steps: Math.round(n(raw.steps, 1, 400, 24)),
    law: typeof raw.law === 'string' && /^[a-z]{1,16}$/.test(raw.law) ? raw.law : 'linear', clearance: raw.clearance !== false,
    limit: typeof raw.limit === 'number' && Number.isFinite(raw.limit) && raw.limit >= 0 ? raw.limit : null, tracks,
    // 0.14 MW.342: the Save video dialog's last choices (written only when set)
    ...(raw.video && typeof raw.video === 'object' ? { video: { format: ['webm', 'mp4', 'gif', 'png'].includes(raw.video.format) ? raw.video.format : 'webm', width: raw.video.width === 'view' ? 'view' : [1280, 1920].includes(raw.video.width) ? raw.video.width : 1280, fps: [12, 24, 30].includes(raw.video.fps) ? raw.video.fps : 0, text: raw.video.text === true } } : {}),
    // ORS4.4: stop where two parts touch (written only when on)
    ...(raw.stop === true ? { stop: true, ...(raw.stopSets === true ? { stopSets: true } : {}), stopIgnore: (Array.isArray(raw.stopIgnore) ? raw.stopIgnore : []).filter((p) => Array.isArray(p) && p.length === 2 && p.every((q) => instIds.includes(q))).slice(0, 200).map((p) => [p[0], p[1]]) } : {}) };
}
