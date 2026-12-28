/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bodies.js — the data side of the body tools (DOM-free, 2026-10-11): Combine (join / cut / intersect bodies after the
 * fact), Move/Copy body, Scale body, the path pattern, and body copies in linear / circular patterns. part.js keeps the
 * document; this module holds their defaults, references for dependsOn, untrusted-file readers, body ids and the
 * kernel-free arithmetic the exact kernel (brep-bodies.js) and the tests share.
 *
 *   combine     { op join|cut|intersect, target: BodyId|null, tools:[BodyId], keep }
 *   movebody    { bodies:[BodyId], mode translate|points|rotate|align, dx, dy, dz, from: PointRef|null, to: PointRef|null,
 *                 axis: DirRef|null, edge: EdgeRef|null (straight edge, or a circle's axis), face: FaceRef|null (a cylinder's
 *                 axis), angle (°), planes:[PlaneRef from, PlaneRef to] (align), flip, copy }
 *                0.14 MW.183 (every field below is written only when used, so an older part reads and saves the same):
 *                 mode frames: fromFrame, toFrame (FrameRef), ox, oy, oz (mm along the target frame's axes), rx, ry, rz (degrees about
 *                 the target frame's axes, x then y then z); the move is target · offset · turn · inverse(source), worked out at rebuild.
 *                 FrameRef = { kind: 'corner', x: EdgeRef, y: EdgeRef } (origin = the end the two straight edges share)
 *                          | { kind: 'face', face: FaceRef, edge: EdgeRef, end: 0|1 } (origin at that end of the edge, x along it, z = the face's normal)
 *                          | { kind: 'points', origin: PointRef, x: PointRef, xy: PointRef }
 *                 mode align: gap (mm between the two faces, along the target's normal; flip false = touching, true = flush);
 *                 align 'line' with lines: [LineRef from, LineRef onto] lines up two axes instead of two faces.
 *                 LineRef = { kind: 'edge', edge } (straight, or a circle's axis) | { kind: 'round', face } (cylinder or cone) | a DirRef.
 *                 mode rotate with byPoints: true turns about the line through from and to (the axis fields are then not used; 0.14 MW.328).
 *                 mode space: three or more bodies spread along axis / edge with equal gaps between their extents; the outer two stay.
 *   scalebody   { bodies:[BodyId], uniform, s, sx, sy, sz (world axes), point: PointRef|null (null = the bodies' box centre) }
 *                0.14 MW.555 (written only when used, file version 21): match: { a: SizeRef (on the scaled bodies), b: SizeRef (on another body), along: bool } makes the size a
 *                equal the size b: the factor is worked out at every rebuild (so it follows either body) and replaces s / sx / sy / sz; fixed: FaceRef (a flat face that stays where it is).
 *                SizeRef = { edge: EdgeRef } (a straight edge's length) | { face: FaceRef } (a cylinder's diameter; Even only) | { faces: [FaceRef, FaceRef] } (the distance between two parallel flat faces).
 *                along false = all three directions; true = only along the size's direction, which must lie along X, Y or Z.
 *   split       { body: BodyId|null (null = every body the tool crosses), tool: PlaneRef (a base plane, a reference plane, a flat face,
 *                 or a fixed plane) | { kind: 'sketch', sketch } (the sketch's lines, arcs, circles and splines carried through the part
 *                 along the sketch normal; one straight line = the plane through it), keep both|positive|negative (a chain: the pieces left or
 *                 right of it), depth (mm, 0.15 MW.715, written only when used: how far a sketch cuts from its plane)} (0.13 MW.16, Exact
 *                 Solids only: the mesh kernel has one solid). A chain can make more than two pieces:
 *                 '<body>@<split>#1', '#2', '#3' … in order of the piece's box centre in the sketch (x, then y).
 *   extrude / revolve op cut, combine op cut: keepRemoved (0.15 MW.680, written only when ticked): what the cut takes out stays as one more body, id = the cutting
 *                feature's own ('f5'; a cut through several bodies keeps one piece per body: 'f5', 'f5:2'), its faces suffixed '@f5#0'; rebuilt and deleted with the feature. Exact kernels only: the mesh kernel cuts and says so.
 *   slidepocket { target: BodyId|null, tools:[BodyId] (the bodies that slide in), dir: DirRef | { kind: 'face', face: FaceRef } |
 *                 { kind: 'edge', edge: EdgeRef } (the way OUT: the body comes in against it), flip, gap (mm), back 'flat'|'fitted' }
 *                 0.15 MW.735 (slide-pocket.js): cuts the pocket round each tool and the slot it slides in through; the tools stay.
 *   offsetbody { bodies:[BodyId] ([] = every body but weld beads), d (mm, -10 to 10, not 0: + grows, − shrinks) } (0.15: each whole solid offset with
 *                sharp corners, kernel-smlib feature 'offset'; Exact Solids only; the body keeps its id and face names; refused in words when the kernel
 *                cannot keep the shape or the result would cut through itself)
 *   combine op cut, gap (mm, 0.15, written only when above 0): each tool is offset by the gap first and THAT is cut; the tool bodies stay, unchanged.
 *   removebody { bodies:[BodyId] } (0.13 ORS4.28: a history step that leaves these bodies out of everything after it and out of the exports; what made them stays in the history)
 *   cells       { body: BodyId|null (null = every body), planes: [PlaneRef] (2 to 10: a base plane, a reference plane, a flat face, a fixed plane) } (0.13 ORS4.28: every cell the planes cut out of
 *                the body becomes its own body '<body>@<cells>#<n>'; n = 1 + sum over the planes k (1, 2, ...) of 2^(k-1) when the cell lies on the NEGATIVE side of plane k,
 *                so a cell keeps its id when another cell is empty or the planes move; a cell that does not exist leaves its number unused)
 *   boundaryfill { bodies:[BodyId] ([] = the whole part), planes:[PlaneRef] (0 to 10), surfaces:[{ surface, key?, name? }] (0 to 30 surfaces of the Surfaces set, fill-surfaces.js), keep:[{ n, at:[x,y,z] }] } (0.15, boundaryfill.js: the spaces the bodies and
 *                planes close off; each kept cell, found again by its point `at`, is a body '<boundaryfill>' (n = 1) or '<boundaryfill>:<n>'; without Exact Solids it is joined to the solid)
 *   web         { sketch, t (mm), side mid|left|right|both, join } (0.13 ORS4.28: every open chain of lines and arcs in the sketch becomes a thin wall: a strip t wide in the sketch plane
 *                (centered, to the left or right of the chain, or t on both sides), carried on past both ends and across the body's whole extent along the sketch normal; the
 *                walls are the pieces of that strip the body closes in. join: added to the body; else each wall is a new body)
 *   panels      { body: BodyId, t (mm, every board's thickness), keepInside (the block left at the end stays as a body '<body>@<panels>#0'), steps: [{ n (1-9999, unique), dir [x,y,z] (the outward direction of a flat face of the block
 *                left so far), d (the face's position along dir, or null = the outermost face that way: a step finds its face by direction, then the nearest position), t (own thickness or null), setback (mm, >= 0), skip, name }] }
 *                (0.14 MW.427, Exact Solids only: each step cuts a board of thickness t, after the set-back, off the block that is left; board = '<body>@<panels>#<n>'; a step whose
 *                face is gone is broken (said in words) and the others still build)
 *   envelope { bodies:[BodyId] ([] = the whole part), shape box|cylinder, axis x|y|z (cylinder), margin (mm, even), sides: null | [-X, +X, -Y, +Y, -Z, +Z] margins (box; a cylinder takes its two axial sides from it and the radius from `margin`) }
 *                (0.13 ORS4.28: a NEW body around the bodies' box in the part's axes, for stock and packaging; it is rebuilt with the part)
 *   pathpattern { seeds:[featureId], bodies:[BodyId], path:[PathItem], count, spacing equal|distance|length (0.14 MW.544: d = the length to the last copy), d, orient path|fixed, reverse }
 *   lpattern / cpattern gain bodies:[BodyId] (written only when used): the copies are new bodies.
 *   extrude / revolve op gains intersect and new (as sweep and loft have).
 *
 * Body ids (brep-bodies.js trackBodies): a body is named after the feature whose solid started it — 'f5'; a feature that
 * starts several at once numbers the rest 'f5:2', 'f5:3'; a copy made by a move, a pattern or a path pattern is
 * '<source body>@<feature>#<i>'. A boolean that merges bodies keeps the earliest one's id, Combine keeps its target's,
 * a cut that splits a body leaves every piece under its id. Split names its pieces '<body>@<split>#1' (the side the plane's
 * normal points to) and '<body>@<split>#2' (the other side), so a piece keeps its id over a rebuild. So references survive upstream edits; a body that is gone
 * (merged away, or its feature deleted) fails the feature that names it, saying so.
 */
import { channelWords } from './cable-path-words.js';   // 0.16 MW.1629
import { RIB_DRAFT_AT, RIB_DRAFT_MAX } from './rib.js';
import { wa } from './weld-path-words.js';   // 0.16 MW.1690
import { WELD_PROCESSES } from './weld-process.js';   // 0.16: the welding process on a Weld step
import { t } from './i18n.js';
import { registerParamField, linkOf } from './params-part.js';
import { referenceImports, usesReferenceImport, addReferenceMeshes, carvedIds, importReferenceIds } from './refimport.js';   // 0.14 MW.248: a mesh file imported as a reference body
import { FILL_MAX_PLANES, FILL_MAX_KEEP } from './boundaryfill.js';
import { FILL_MAX_SURFACES, readSurfaceRef } from './fill-surfaces.js';   // 0.15: surfaces as boundaries
import { readCurveItem } from './path-joined.js';   // 0.15: a Surfaces curve as a Path pattern's path
import { add3 as add, cross3 as cross, dot3 as dot, len3 as len, scale3 as mul, sub3 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

// the types' names for people, read when shown (getters: never translated at import; part.js keeps them getters)
export const BODY_LABELS = {
  get combine() { return t('model.feature.combine'); }, get movebody() { return t('model.feature.movebody'); },
  get scalebody() { return t('model.feature.scalebody'); }, get pathpattern() { return t('model.feature.pathpattern'); },
  get split() { return t('model.feature.split'); },
  get separate() { return t('model.feature.separate'); },   // 0.16 MW.1207
  get removebody() { return t('model.feature.removebody'); },
  get offsetbody() { return t('model.feature.offsetbody'); },   // 0.15
  get envelope() { return t('model.feature.envelope'); },   // 0.13 ORS4.28
  get cells() { return t('model.feature.cells'); },
  get web() { return t('model.feature.web'); },   // 0.13 ORS4.28
  get panels() { return t('model.feature.panels'); },   // 0.14 MW.427
  get weld() { return t('model.feature.weld'); },   // 0.15: weld beads as bodies
  get slidepocket() { return t('model.feature.slidepocket'); },   // 0.15 MW.735
  get boundaryfill() { return t('model.feature.boundaryfill'); },   // 0.15
};
export const BODY_BASE = { combine: 'Combine', movebody: 'Move', scalebody: 'Scale', pathpattern: 'PathPattern', split: 'Split', separate: 'Separate', removebody: 'RemoveBody', offsetbody: 'OffsetBody', envelope: 'Envelope', cells: 'Cells', web: 'Web', panels: 'Panels', slidepocket: 'SlidePocket', boundaryfill: 'BoundaryFill', weld: 'Weld' };
/** Only OpenCascade builds these (kernel.js skips them with the reason): the mesh kernel has one solid, no bodies. */
export const BODY_EXACT_ONLY = ['combine', 'movebody', 'scalebody', 'pathpattern', 'split', 'separate', 'removebody', 'envelope', 'cells', 'web', 'panels', 'slidepocket', 'weld', 'offsetbody'];
/** 0.16 MW.1207: Separate bodies: the most pieces one body is cut into (the same limit as Split's equal pieces). */
export const SEPARATE_MAX_PIECES = 200;
export const SPLIT_KEEP = ['both', 'positive', 'negative'];
/** 0.15 MW.640: Split into equal pieces: how many, and what joins them (the sizes are print-split.js's SPLIT_DEFAULTS: pegD 5, pegL 6, dowelD 5, dowelL 20, clearance 0.2, wall 2, perFace 2). */
export const SPLIT_MAX_PIECES = 10;
export const SPLIT_JOINS = ['none', 'peg', 'dowel'];
export const SPLIT_JOIN_DEFAULTS = Object.freeze({ peg: { d: 5, l: 6 }, dowel: { d: 5, l: 20 }, clearance: 0.2, wall: 2, perFace: 2 });
export const POCKET_BACKS = ['flat', 'fitted'];   // 0.15 MW.735
export const COMBINE_OPS = ['join', 'cut', 'intersect'];
export const MOVE_MODES = ['translate', 'points', 'rotate', 'align', 'frames', 'space'];
export const FRAME_KINDS = ['corner', 'face', 'points'];
export const FRAME_NUMBERS = ['ox', 'oy', 'oz', 'rx', 'ry', 'rz'];
export const PATH_SPACING = ['equal', 'distance', 'length', 'chord'];   // 'chord' (MW.1020): d is the straight distance between neighboring copies
//   // 'length' (0.14 MW.544): d is how far along the path the last copy sits
export const PATH_ORIENT = ['path', 'fixed'];

export const BODY_DEFAULTS = {
  combine: () => ({ op: 'join', target: null, tools: [], keep: false }),
  movebody: () => ({ bodies: [], mode: 'translate', dx: 0, dy: 0, dz: 0, from: null, to: null, axis: { kind: 'world', axis: 'y' }, edge: null, face: null, angle: 90, planes: [], flip: false, copy: false }),
  scalebody: () => ({ bodies: [], uniform: true, s: 2, sx: 1, sy: 1, sz: 1, point: null }),
  pathpattern: () => ({ seeds: [], bodies: [], path: [], count: 4, spacing: 'equal', d: 20, orient: 'path', reverse: false }),
  split: () => ({ body: null, tool: { kind: 'base', name: 'front' }, keep: 'both', offset: 0 }),   // 0.13 MW.16 (0.15 MW.640: pieces, connector and their sizes are written only when used; 0.15 MW.703: offset = mm the cutting plane is moved along its normal, 0 = on the picked plane)
  removebody: () => ({ bodies: [] }),   // 0.13 ORS4.28
  separate: () => ({ bodies: [] }),   // 0.16 MW.1207: [] = every body that is in several pieces
  offsetbody: () => ({ bodies: [], d: 0.5 }),   // 0.15
  slidepocket: () => ({ target: null, tools: [], dir: { kind: 'world', axis: 'z' }, flip: false, gap: 0.2, back: 'flat' }),   // 0.15 MW.735
  cells: () => ({ body: null, planes: [] }),   // 0.13 ORS4.28
  web: () => ({ sketch: null, t: 3, side: 'mid', join: true }),
  panels: () => ({ body: null, t: 18, keepInside: false, steps: [] }),   // 0.14 MW.427
  boundaryfill: () => ({ bodies: [], planes: [], surfaces: [], keep: [] }),   // 0.15
  envelope: () => ({ bodies: [], shape: 'box', axis: 'z', margin: 2, sides: null }),   // 0.13 ORS4.28
  weld: () => ({ bodies: [], off: [], leg: 4, width: 6, height: 2, tacks: false, tackLength: 10, pitch: 40, gap: 0.5 }),   // 0.15
};

/** The Weld feature's numbers: [field, language key, smallest, largest]. */
export const WELD_NUMBERS = [['leg', 'ui.bodies.weld.leg', 0.1, 1000], ['width', 'ui.bodies.weld.width', 0.1, 1000], ['height', 'ui.bodies.weld.height', 0.1, 500], ['tackLength', 'ui.bodies.weld.tack_length', 0.1, 1e5], ['pitch', 'ui.bodies.weld.pitch', 0.1, 1e5], ['gap', 'ui.bodies.weld.gap', 0, 100]];
/** 0.16: Intermittent welds (written only when `stitch` is true): [field, language key, smallest, largest]. */
export const WELD_STITCH_NUMBERS = [['stitchLength', 'ui.bodies.weld.stitch_length', 0.1, 1e5], ['stitchPitch', 'ui.bodies.weld.stitch_pitch', 0.1, 1e5]];
export const WELD_STITCH_DEFAULTS = { stitch: true, stitchLength: 50, stitchPitch: 150, stitchSides: 'chain' };
export const WELD_MAX_OFF = 1000;
export const WELD_MAX_PICKS = 200;
export const WELD_MAX_PASSES = 10;   // 0.16: passes of one fillet weld, each a body of its own (written only when above 1)
/** 0.16: Spot welds in a row on lapped sheets (written only when `spots` is true): [field, language key, smallest, largest]. */
export const WELD_SPOT_NUMBERS = [['spotDiameter', 'ui.bodies.weld.spot_diameter', 0.5, 100], ['spotInset', 'ui.bodies.weld.spot_inset', 0, 1000], ['spotPitch', 'ui.bodies.weld.spot_pitch', 0.5, 1e5], ['spotCount', 'ui.bodies.weld.spot_count', 1, 500]];
export const WELD_SPOT_DEFAULTS = { spots: true, spotDiameter: 6, spotInset: 10, spotBy: 'pitch', spotPitch: 40, spotCount: 5 };
/** 0.16: a seam weld on lapped sheets (written only when `seam` is true): [field, language key, smallest, largest]. */
export const WELD_SEAM_NUMBERS = [['seamWidth', 'ui.bodies.weld.seam_width', 0.5, 50], ['seamInset', 'ui.bodies.weld.seam_inset', 0, 1000], ['seamInto', 'ui.bodies.weld.seam_into', 5, 95]];
export const WELD_SEAM_DEFAULTS = { seam: true, seamWidth: 5, seamInset: 10, seamShow: 'nugget', seamInto: 40 };
/** 0.16 MW.1313: flare groove welds beside round faces (written only when `flare` is true): [field, language key, smallest, largest]. */
export const WELD_FLARE_NUMBERS = [['flareFill', 'ui.bodies.weld.flare_fill', 0.5, 500]];
export const WELD_FLARE_DEFAULTS = { flare: true, flareFill: 6 };
/** 0.16: projection welds at the points of a sketch (written only when `projections` is true): [field, language key, smallest, largest]. */
export const WELD_PROJ_NUMBERS = [['projDiameter', 'ui.bodies.weld.proj_diameter', 0.5, 50], ['projRing', 'ui.bodies.weld.proj_ring', 0.2, 25], ['projLength', 'ui.bodies.weld.proj_length', 0.5, 100], ['projWidth', 'ui.bodies.weld.proj_width', 0.5, 50], ['projTurn', 'ui.bodies.weld.proj_turn', -360, 360], ['projInto', 'ui.bodies.weld.proj_into', 5, 95]];
export const WELD_PROJ_DEFAULTS = { projections: true, projSketch: '', projShape: 'round', projDiameter: 5, projRing: 1.5, projLength: 8, projWidth: 4, projTurn: 0, projInto: 40 };
export const WELD_PROJ_SHAPES = ['round', 'ring', 'oval'];
/** 0.16: plug and slot welds (written only when `plug` is true), with studs at the points of a sketch: [field, language key, smallest, largest]. */
export const WELD_STUD_NUMBERS = [['studDiameter', 'ui.bodies.weld.stud_diameter', 1, 50], ['studLength', 'ui.bodies.weld.stud_length', 1, 500]];
export const WELD_PLUG_DEFAULTS = { plug: true, studSketch: '', studDiameter: 6, studLength: 20 };
/** `plugDepth` (mm) is written only while typed: without it the opening is filled to the full thickness of the upper sheet. */
export const WELD_PLUG_KEYS = [...Object.keys(WELD_PLUG_DEFAULTS), 'plugDepth'];
/** 0.16: beads along picked edges and sketch lines (written only when `picked` is true). */
export const WELD_PICK_DEFAULTS = { picked: true, picks: [] };
/** 0.16 MW.1690: a bead along sketch curves (written only when `along` is there): [field, language key, smallest, largest]. */
export const WELD_ALONG_NUMBERS = [['alongD', 'mw1690.d', 0.1, 1000], ['alongTurn', 'mw1690.turn', -360, 360]];
/** `along`: path items { sketch, entities? } as a Sweep's path has them. A Triangular section uses `leg`. */
export const WELD_ALONG_DEFAULTS = { along: [], alongShape: 'round', alongD: 6, alongTurn: 0 };
/** Which of the numbers a shape uses. */
export const projUses = (shape, k) => k === 'projInto' || (k === 'projDiameter' ? shape !== 'oval' : k === 'projRing' ? shape === 'ring' : shape === 'oval');
const readPick = (p) => {
  if (!p || typeof p !== 'object') return null;
  if (typeof p.sketch === 'string') return p.sketch.length <= 64 && typeof p.line === 'string' && p.line.length <= 64 ? { sketch: p.sketch, line: p.line } : null;
  const e = p.edge, ok = typeof p.body === 'string' && p.body.length <= 200 && e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every((x) => typeof x === 'string' && x.length <= 300)
    && Array.isArray(e.at) && e.at.length === 3 && e.at.every((x) => Number.isFinite(x));
  return ok ? { body: p.body, edge: { faces: [...e.faces], at: [...e.at], ...(Array.isArray(e.lines) && e.lines.length <= 8 && JSON.stringify(e.lines).length <= 2000 ? { lines: JSON.parse(JSON.stringify(e.lines)) } : {}) } } : null;
};
/** Does a Weld step make plug, slot or stud welds, or beads along picked edges? (An older PartCraft would weld found joints instead.) */
export const usesWeldPlugPicked = (part) => part.features.some((f) => f.type === 'weld' && (f.plug === true || f.picked === true));

/** Is this body a weld bead (made by a Weld feature, or a copy of one)? Beads are never parties of a joint. */
export const isWeldBody = (part, id) => part.features.find((f) => f.id === bodyFeatures(id)[0])?.type === 'weld';
/** Does a Weld step run a bead along a path? (An older PartCraft would weld found joints instead.) */
export const usesWeldAlong = (part) => part.features.some((f) => f.type === 'weld' && f.along !== undefined);
export const usesWeld = (part) => part.features.some((f) => f.type === 'weld');
/** Is a welding process said on a Weld step? (An older PartCraft would drop it on the next save, so the file version says so.) */
export const usesWeldProcess = (part) => part.features.some((f) => f.type === 'weld' && !!f.process);
/** Does a Weld step make intermittent welds? (An older PartCraft would weld those continuous, so the file version says so.) */
export const usesWeldStitch = (part) => part.features.some((f) => f.type === 'weld' && f.stitch === true);
/** Is a fillet laid in several passes? (An older PartCraft would weld one body instead, so the file version says so.) */
export const usesWeldPasses = (part) => part.features.some((f) => f.type === 'weld' && f.passes > 1);
/** Does a Weld step make spot welds? (An older PartCraft would weld beads instead, so the file version says so.) */
export const usesWeldSpots = (part) => part.features.some((f) => f.type === 'weld' && f.spots === true);
/** Does a Weld step make seam welds? (An older PartCraft would weld beads instead, so the file version says so.) */
export const usesWeldSeam = (part) => part.features.some((f) => f.type === 'weld' && f.seam === true);
/** Does a Weld step make projection welds? (An older PartCraft would weld beads instead, so the file version says so.) */
export const usesWeldProjections = (part) => part.features.some((f) => f.type === 'weld' && f.projections === true);
/** Does a Weld step make flare groove welds? (An older PartCraft would weld fillets instead, so the file version says so.) */
export const usesWeldFlare = (part) => part.features.some((f) => f.type === 'weld' && f.flare === true);

// equations may drive these numbers (params-part.js)
for (const [k, key, min, max] of [...WELD_NUMBERS, ...WELD_STITCH_NUMBERS]) registerParamField('weld', k, { get label() { return t(key); }, kind: 'length', min, max, ...(WELD_STITCH_NUMBERS.some((x) => x[0] === k) ? { when: (f) => f.stitch === true } : {}) });
for (const [k, key, min, max] of WELD_SPOT_NUMBERS) registerParamField('weld', k, { get label() { return t(key); }, kind: k === 'spotCount' ? 'count' : 'length', min, max, when: (f) => f.spots === true && (k !== 'spotPitch' || f.spotBy !== 'count') && (k !== 'spotCount' || f.spotBy === 'count') });
for (const [k, key, min, max] of WELD_ALONG_NUMBERS) registerParamField('weld', k, { get label() { return wa(key); }, kind: k === 'alongTurn' ? 'number' : 'length', min, max, when: (f) => f.along !== undefined && (k === 'alongD' ? f.alongShape !== 'triangle' : f.alongShape === 'triangle') });
for (const [k, key, min, max] of WELD_FLARE_NUMBERS) registerParamField('weld', k, { get label() { return t(key); }, kind: 'length', min, max, when: (f) => f.flare === true });
for (const [k, key, min, max] of WELD_SEAM_NUMBERS) registerParamField('weld', k, { get label() { return t(key); }, kind: k === 'seamInto' ? 'number' : 'length', min, max, when: (f) => f.seam === true && (k !== 'seamInto' || f.seamShow !== 'through') });
registerParamField('weld', 'plugDepth', { get label() { return t('ui.bodies.weld.plug_depth'); }, kind: 'length', min: 0.1, max: 1000, when: (f) => f.plug === true && f.plugDepth !== undefined });
for (const [k, key, min, max] of WELD_STUD_NUMBERS) registerParamField('weld', k, { get label() { return t(key); }, kind: 'length', min, max, when: (f) => f.plug === true && !!f.studSketch });
for (const [k, key, min, max] of WELD_PROJ_NUMBERS) registerParamField('weld', k, { get label() { return t(key); }, kind: k === 'projTurn' || k === 'projInto' ? 'number' : 'length', min, max, when: (f) => f.projections === true && projUses(f.projShape, k) });
// 0.15: Offset body's distance and Combine's cut gap
export const OFFSET_MAX = 10;
registerParamField('offsetbody', 'd', { get label() { return t('ui.bodies.offset.d'); }, kind: 'length', min: -OFFSET_MAX, max: OFFSET_MAX });
registerParamField('combine', 'gap', { get label() { return t('ui.bodies.combine.gap'); }, kind: 'length', min: 0, max: OFFSET_MAX, when: (f) => f.op === 'cut' });
/** The clearance a Combine cuts with (mm), 0 = none. */
export const cutGap = (f) => (f?.type === 'combine' && f.op === 'cut' && f.gap > 0 ? f.gap : 0);
/** MW.1443: Offset body, and a Combine's cut gap, may go sideways only: `sides: { axis: 'x'|'y'|'z' }` or `{ ref }` (a flat face,
 *  a round face, an edge or a reference axis or plane) says which way is height, which is kept. Absent = all faces, as before. */
export const sidesOf = (f) => (f?.sides && (f.type === 'offsetbody' || cutGap(f) > 0) ? f.sides : null);
/** An older PartCraft would offset every face instead, so the file version says "newer" (part.js). */
export const usesOffsetSides = (part) => part.features.some((f) => !!f.sides && (f.type === 'offsetbody' || f.type === 'combine'));
/** 0.15: an older PartCraft does not know Offset body, and would cut without the gap. */
export const usesOffsetBody = (part) => part.features.some((f) => f.type === 'offsetbody' || cutGap(f) > 0 || (f.type === 'combine' && !!linkOf(part, f.id + '.gap')));
/**
 * 0.16 MW.1188: Combine options, `opts = { tol?: mm, merge?: true | 'flat', each?: true }`, each written only when it is not the default
 * (Automatic tolerance, faces not merged, all the tools at once). A file without `opts` builds exactly as before; an older PartCraft
 * would ignore them and build something else, so the file version says "newer" (part.js).
 * MW.1309: Merge faces has three levels: '' (off), 'flat' (flat faces only) and 'all' (every surface). The file keeps `true` for
 * 'all', so a part saved by MW.1188 reads as Every surface and is written the same; only 'flat' is a new value.
 */
export const COMBINE_TOL_MAX = 1000;
export const COMBINE_OPT_KEYS = ['tol', 'merge', 'each'];
/** The level of Merge faces a stored or typed value means: '' | 'flat' | 'all'. */
export const combineMergeLevel = (v) => (v === true || v === 'all' ? 'all' : v === 'flat' ? 'flat' : '');
export const combineOpts = (f) => {
  const o = f && f.type === 'combine' && f.opts && typeof f.opts === 'object' ? f.opts : {};
  return { tol: o.tol > 0 ? o.tol : 0, merge: combineMergeLevel(o.merge), each: o.each === true };
};
/**
 * 0.16 MW.1468: Shared faces, kept beside the step (not in `opts`): `shared: 'surface' | 'identical'`, absent = worked out in full.
 * An older PartCraft reads a combine step by the keys it knows and builds the same body in full, so the file version stays.
 */
export const sharedFaces = (f) => (f?.type === 'combine' && (f.shared === 'surface' || f.shared === 'identical') ? f.shared : '');
export const usesCombineOpts = (part) => part.features.some((f) => { const o = combineOpts(f); return o.tol > 0 || o.merge || o.each; });
/** MW.1309: MW.1188's PartCraft reads `merge` as yes or no only, so Flat faces needs a newer file version. */
export const usesFlatMerge = (part) => part.features.some((f) => combineOpts(f).merge === 'flat');
/** The largest tolerance a Combine may take for bodies this big: one hundredth of the largest size (mm). */
export const combineTolMax = (size) => Math.max(1e-9, 0.01 * size);
/** The options as the file writes them: only what is set. Returns null when nothing is set. */
export function cleanCombineOpts(o) {
  const out = {};
  if (o && o.tol > 0) out.tol = o.tol;
  const level = combineMergeLevel(o && o.merge);
  if (level) out.merge = level === 'all' ? true : level;
  if (o && o.each === true) out.each = true;
  return Object.keys(out).length ? out : null;
}
registerParamField('slidepocket', 'gap', { get label() { return t('ui.bodies.pocket.gap'); }, kind: 'length', min: 0, max: 100 });
registerParamField('movebody', 'dx', { label: 'ΔX', kind: 'length', min: -1e6, max: 1e6, when: (f) => f.mode === 'translate' });
registerParamField('movebody', 'dy', { label: 'ΔY', kind: 'length', min: -1e6, max: 1e6, when: (f) => f.mode === 'translate' });
registerParamField('movebody', 'dz', { label: 'ΔZ', kind: 'length', min: -1e6, max: 1e6, when: (f) => f.mode === 'translate' });
registerParamField('movebody', 'angle', { get label() { return t('model.params_part.field.angle'); }, kind: 'angle', min: -3600, max: 3600, when: (f) => f.mode === 'rotate' });
for (const k of ['ox', 'oy', 'oz']) registerParamField('movebody', k, { get label() { return t('model.bodies.field.offset', { axis: k[1].toUpperCase() }); }, kind: 'length', min: -1e6, max: 1e6, when: (f) => f.mode === 'frames' });
for (const k of ['rx', 'ry', 'rz']) registerParamField('movebody', k, { get label() { return t('model.bodies.field.turn', { axis: k[1].toUpperCase() }); }, kind: 'angle', min: -3600, max: 3600, when: (f) => f.mode === 'frames' });
registerParamField('movebody', 'gap', { get label() { return t('model.bodies.field.gap'); }, kind: 'length', min: -1e6, max: 1e6, when: (f) => f.mode === 'align' && f.align !== 'line' });
registerParamField('scalebody', 's', { get label() { return t('model.bodies.field.scale'); }, kind: 'number', min: 1e-6, max: 1e6, when: (f) => f.uniform });
for (const k of ['sx', 'sy', 'sz']) registerParamField('scalebody', k, { get label() { return t('model.bodies.field.scale_axis', { axis: k.slice(1).toUpperCase() }); }, kind: 'number', min: 1e-6, max: 1e6, when: (f) => !f.uniform });
// 0.15 MW.703: how far a single cut is moved from the picked plane or face, signed, along its normal
registerParamField('split', 'offset', { get label() { return t('ui.bodies.split.offset'); }, kind: 'length', min: -1e6, max: 1e6, when: (f) => (f.pieces ?? 1) <= 1 });
// 0.15 MW.715: how deep a Split along a sketch goes from the sketch plane (0 = through everything)
registerParamField('split', 'depth', { get label() { return t('ui.bodies.split.depth'); }, kind: 'length', min: 0, max: 1e6, when: (f) => f.tool?.kind === 'sketch' && (f.pieces ?? 1) <= 1 });
// 0.15 MW.640: Split into equal pieces: how many, and the connector's sizes (an equation may drive them)
registerParamField('split', 'pieces', { get label() { return t('ui.bodies.split.pieces'); }, kind: 'count', min: 1, max: SPLIT_MAX_PIECES });
registerParamField('split', 'connD', { get label() { return t('ui.bodies.split.conn_d'); }, kind: 'length', min: 1e-3, max: 1e3, when: (f) => (f.pieces ?? 1) > 1 && (f.connector ?? 'none') !== 'none' });
registerParamField('split', 'connL', { get label() { return t('ui.bodies.split.conn_l'); }, kind: 'length', min: 1e-3, max: 1e4, when: (f) => (f.pieces ?? 1) > 1 && (f.connector ?? 'none') !== 'none' });
registerParamField('split', 'clearance', { get label() { return t('ui.bodies.split.conn_clearance'); }, kind: 'length', min: 0, max: 10, when: (f) => (f.pieces ?? 1) > 1 && (f.connector ?? 'none') !== 'none' });
registerParamField('split', 'wall', { get label() { return t('ui.bodies.split.conn_wall'); }, kind: 'length', min: 0, max: 1e3, when: (f) => (f.pieces ?? 1) > 1 && (f.connector ?? 'none') !== 'none' });
registerParamField('split', 'perFace', { get label() { return t('ui.bodies.split.conn_per_face'); }, kind: 'count', min: 1, max: 4, when: (f) => (f.pieces ?? 1) > 1 && (f.connector ?? 'none') !== 'none' });
registerParamField('web', 't', { get label() { return t('ui.bodies.web.t'); }, kind: 'length', min: 1e-4, max: 1e5 });
registerParamField('panels', 't', { get label() { return t('ui.bodies.panels.t'); }, kind: 'length', min: 1e-6, max: 1e6 });   // 0.14 MW.427
registerParamField('envelope', 'margin', { get label() { return t('ui.bodies.envelope.margin'); }, kind: 'length', min: 0, max: 1e5 });
registerParamField('pathpattern', 'count', { get label() { return t('model.params_part.field.count'); }, kind: 'count', min: 1, max: 1000, integer: true });
registerParamField('pathpattern', 'd', { get label() { return t('model.params_part.field.spacing'); }, kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.spacing === 'distance' || f.spacing === 'length' || f.spacing === 'chord' });

// ---------------------------------------------------------------- 0.15 MW.680: a cut that keeps the removed material
export const canKeepRemoved = (f) => (f?.type === 'extrude' || f?.type === 'revolve' || f?.type === 'combine') && f.op === 'cut';
export const keepsRemoved = (f) => f?.keepRemoved === true && canKeepRemoved(f);
export const usesKeepRemoved = (part) => part.features.some(keepsRemoved);
/** A kept piece's own colour, by the order of the cuts that keep one. */
export const REMOVED_COLOURS = ['#e8871e', '#8a4fbe', '#1f9d8b', '#c2456b', '#5c8a1e', '#2f6fd0'];
/** Colour the kept pieces (and copies of them) of an exact rebuild: bodies[i].colour, mesh.styles and mesh.triStyle. */
export function paintRemoved(part, out) {
  const made = part.features.filter(keepsRemoved).map((f) => f.id), m = out?.mesh;
  if (!made.length || !m?.triFace || !out.faceBody) return out;
  const colourOf = (id) => { const k = made.indexOf(String(id || '').split(/[:@]/)[0]); return k < 0 ? null : REMOVED_COLOURS[k % REMOVED_COLOURS.length]; };
  const bodies = (out.bodies || []).map((b) => { const colour = colourOf(b.id); return colour ? { ...b, colour } : b; });
  if (!bodies.some((b) => colourOf(b.id))) return out;
  const styles = [...(m.styles || [])], at = new Map(), triStyle = m.triStyle ? Int32Array.from(m.triStyle) : new Int32Array(m.indices.length / 3).fill(-1);
  for (let t = 0; t < triStyle.length; t++) {
    const id = out.faceBody[m.triFace[t]], colour = colourOf(id);
    if (!colour) continue;
    if (!at.has(id)) { at.set(id, styles.length); styles.push({ feature: String(id).split(/[:@]/)[0], body: id, colour }); }
    triStyle[t] = at.get(id);
  }
  out.bodies = bodies;
  out.mesh = { ...m, styles, triStyle };
  return out;
}

/** MW.1478: a drafted web (an older PartCraft would drop the draft and build it at one thickness). */
export const usesWebDraft = (part) => part.features.some((f) => f.type === 'web' && f.draft > 0);

// ---------------------------------------------------------------- body ids
export const BODY_RE = /^f\d{1,16}(:\d{1,4})?(@f\d{1,16}#\d{1,4}){0,24}$/;
export const goodBody = (id) => typeof id === 'string' && id.length <= 300 && BODY_RE.test(id);
/** Feature ids a body id depends on (its maker and every copying feature). */
export const bodyFeatures = (id) => [...new Set(String(id || '').match(/f\d+/g) || [])];
/** A body id in words: its own name when renamed (part.bodyInfo), else "Extrude2", "Extrude2 (2)", "Extrude2, copy 1 of Move1". */
export function bodyLabel(part, id) {
  const own = part.bodyInfo?.[id]?.name;
  if (own) return own;
  return autoBodyLabel(part, id);
}
/** 0.14 MW.427: the name of a board of Panels from a body ('#n' = the step with that number, '#0' = what was left inside). */
export function panelWords(f, n, block) {
  const k = (f.steps || []).findIndex((s) => String(s.n) === String(n));
  if (+n === 0) return t('model.bodies.panel_inside', { name: block });
  if (k < 0) return t('model.bodies.panel_n', { i: n });
  return f.steps[k].name || t('model.bodies.panel_n', { i: k + 1 });
}
/** The body's name from the features that made it (what a renamed body goes back to when its name is cleared). */
export function autoBodyLabel(part, id) {
  const nm = (fid) => part.features.find((f) => f.id === fid)?.name || t('model.bodies.deleted_feature');
  const m = /^(f\d+)(?::(\d+))?((?:@f\d+#\d+)*)$/.exec(id || '');
  if (!m) return String(id);
  if (!m[3]) {   // 0.12: a solid of an import (an add-on's STEP reader named it): the name the file gives
    const fe = part.features.find((f) => f.id === m[1]);
    const sd = fe && fe.type === 'import' && Array.isArray(fe.solids) ? fe.solids[m[2] ? +m[2] - 1 : 0] : null;
    if (sd && sd.name) return sd.name;
  }
  if (!m[3]) {   // 0.16 MW.904: a wall strap and its stand-off plate
    const hw = part.features.find((f) => f.id === m[1]);
    if (hw && hw.type === 'hardware' && hw.kind === 'clamp' && hw.standoff === true) return t(m[2] ? 'hardware.body.standoff_plate' : 'hardware.body.strap', { name: hw.name });
    if (hw && hw.type === 'hardware' && hw.kind === 'cablechannel' && hw.fitting === 'path') {   // 0.16 MW.1629: channel and lid, piece by piece
      const k = m[2] ? +m[2] : 1, per = hw.lid !== false ? 2 : 1, piece = Math.ceil(k / per);
      const s = channelWords(per === 2 && k % 2 === 0 ? 'hardware.body.channel_lid' : 'hardware.body.channel', { name: hw.name });
      return piece > 1 ? `${s} (${piece})` : s;
    }
  }
  if (!m[3] && m[2]) { const dw = part.features.find((f) => f.id === m[1]); if (dw && dw.type === 'split') return t('model.bodies.dowel_n', { i: m[2] }); }   // 0.15 MW.640: a dowel of a Split ('<split>:<n>')
  const kept = keepsRemoved(part.features.find((f) => f.id === m[1]));   // 0.15 MW.680
  let s = (kept ? t('model.bodies.removed', { name: nm(m[1]) }) : nm(m[1])) + (m[2] ? ` (${m[2]})` : '');
  for (const k of m[3].matchAll(/@(f\d+)#(\d+)/g)) {
    const mk = part.features.find((f) => f.id === k[1]);
    if (mk && mk.type === 'combine' && mk.keepTarget === true && k[2] === '1') { s = t('model.bodies.original_of', { name: bodyLabel(part, id.slice(0, id.length - m[3].length + k.index)) }); continue; }   // MW.1779
    if (mk && mk.type === 'panels') { s = panelWords(mk, k[2], s); continue; }   // 0.14 MW.427: a board is called by its step
    if (mk && mk.type === 'separate') { s += t('model.bodies.separate_n', { i: k[2], name: nm(k[1]) }); continue; }   // 0.16 MW.1207
    s += mk && mk.type === 'cells' ? t('model.bodies.cell_n', { i: k[2], name: nm(k[1]) }) : mk && mk.type === 'split' ? ((mk.tool && mk.tool.kind === 'sketch') || mk.pieces > 1 ? t('model.bodies.piece_n', { i: k[2], name: nm(k[1]) }) : t(k[2] === '1' ? 'model.bodies.piece_positive' : 'model.bodies.piece_negative', { name: nm(k[1]) })) : t('model.bodies.copy_of', { i: k[2], name: nm(k[1]) });   // 0.13 MW.16
  }
  return s;
}

/** Feature ids the body fields of a feature depend on (part.js dependsOn adds the rest). */
export function bodiesDeps(f) {
  const d = new Set();
  if (f.type === 'weld' && Array.isArray(f.along)) for (const x of f.along) d.add(x.sketch);
  if (f.type === 'weld' && f.projections === true && f.projSketch) d.add(f.projSketch);
  if (f.type === 'weld' && f.plug === true && f.studSketch) d.add(f.studSketch);
  if (f.type === 'weld' && f.picked === true) for (const p of f.picks || []) { if (p.sketch) d.add(p.sketch); else if (goodBody(p.body)) bodyFeatures(p.body).forEach((x) => d.add(x)); }
  const ids = [...(Array.isArray(f.bodies) ? f.bodies : []), ...(Array.isArray(f.tools) ? f.tools : []), ...(typeof f.target === 'string' ? [f.target] : []), ...(f.type === 'combine' && Array.isArray(f.targets) ? f.targets : []), ...((f.type === 'split' || f.type === 'cells' || f.type === 'panels') && typeof f.body === 'string' ? [f.body] : [])];
  if (BODY_LABELS[f.type] || f.type === 'lpattern' || f.type === 'cpattern') for (const b of ids) if (goodBody(b)) bodyFeatures(b).forEach((x) => d.add(x));
  for (const tool of f.type === 'split' ? [f.tool] : f.type === 'cells' || f.type === 'boundaryfill' ? (Array.isArray(f.planes) ? f.planes : []) : []) {   // the cutting plane(s): a reference plane, or the feature a face belongs to
    if (!tool || typeof tool !== 'object') continue;
    if (tool.kind === 'ref') d.add(tool.feature);
    if (tool.kind === 'sketch') d.add(tool.sketch);
    if (tool.kind === 'face') { d.add(tool.feature); for (const k of String(tool.name || '').match(/f\d+/g) || []) d.add(k); }
  }
  if (f.type === 'slidepocket') for (const x of moveRefDeps([f.dir?.kind === 'face' ? f.dir.face : f.dir?.kind === 'edge' ? f.dir.edge : f.dir])) d.add(x);   // 0.15 MW.735
  if (f.sides?.ref) for (const x of moveRefDeps(f.sides.ref)) d.add(x);   // MW.1443: the height direction's face, edge or axis
  if (f.type === 'movebody') for (const x of moveRefDeps([f.fromFrame, f.toFrame, f.lines, f.mode === 'space' ? f.edge : null])) d.add(x);
  if (f.type === 'scalebody') for (const x of moveRefDeps([f.match, f.fixed])) d.add(x);   // 0.14 MW.555
  if (f.type === 'movebody' || f.type === 'scalebody') {
    for (const r of [f.axis, f.from, f.to, f.point]) {
      if (!r || typeof r !== 'object') continue;
      if (r.kind === 'ref' || r.kind === 'axis') d.add(r.feature);
      if (r.kind === 'line' || r.kind === 'sketch') d.add(r.sketch);
      if (r.kind === 'mark') { for (const x of moveRefDeps([r.edge, r.face])) d.add(x); for (const b of r.bodies || []) bodyFeatures(b).forEach((x) => d.add(x)); }   // 0.16 MW.1327
      if (r.kind === 'vertex' && r.edge && Array.isArray(r.edge.faces)) for (const n of r.edge.faces) for (const k of String(n).match(/f\d+/g) || []) d.add(k);
    }
  }
  return [...d];
}

/** 0.14 MW.183: the features the frames and lines of a Move body name (face names, sketches, reference features). */
function moveRefDeps(v, out = new Set()) {
  if (typeof v !== 'object' || !v) return out;
  if (Array.isArray(v)) { for (const x of v) moveRefDeps(x, out); return out; }
  if ((v.kind === 'ref' || v.kind === 'axis') && v.feature) out.add(v.feature);
  if (v.sketch) out.add(v.sketch);
  for (const n of [...(Array.isArray(v.faces) ? v.faces : []), ...(typeof v.name === 'string' ? [v.name] : [])]) for (const k of String(n).match(/f\d+/g) || []) out.add(k);
  for (const x of Object.values(v)) if (x && typeof x === 'object') moveRefDeps(x, out);
  return out;
}

// MW.1779: Combine keeps the original target (`keepTarget: true`) and takes several target bodies (`targets: [ids]` beside `target`).
// Both are written only when set, so an older file and script read the same.
/** Every target of a Combine, the main one first (no repeats); [] when none is picked. */
export const combineTargets = (f) => (f?.type === 'combine' && f.target ? [...new Set([f.target, ...(Array.isArray(f.targets) ? f.targets : [])])] : []);
/** The body id of the untouched copy of a target a Combine with "Keep the original target" leaves. */
export const keptOriginalId = (f, target) => `${target}@${f.id}#1`;
export const usesCombineTargets = (part) => part.features.some((f) => f.type === 'combine' && (f.keepTarget === true || (Array.isArray(f.targets) && f.targets.length > 0)));
/**
 * The kept originals take the target's material, lock, see-through state and face colors when they are first made (part.bodyInfo and
 * part.faceColors are keyed by body and face names). `ids` = the originals that are new with this edit; `regen` = the build before it
 * (for the face colors; may be absent). The name is not copied: the label follows the target's (autoBodyLabel).
 */
export function copyTargetLook(part, f, ids, regen = null) {
  for (const target of ids) {
    const to = keptOriginalId(f, target), from = part.bodyInfo?.[target];
    if (from && !part.bodyInfo[to]) {
      const e = {};
      for (const k of ['material', 'shapeLocked', 'opacity', 'ref']) if (from[k] !== undefined) e[k] = structuredClone(from[k]);
      if (Object.keys(e).length) part.bodyInfo[to] = e;
    }
    if (part.faceColors?.length && regen?.faces && regen.faceBody) {
      const names = new Set(regen.faces.filter((x, i) => regen.faceBody[i] === target).map((x) => x.name));
      const more = part.faceColors.filter((c) => names.has(c.name)).map((c) => ({ ...c, name: `${c.name}@${f.id}#1` })).filter((c) => !part.faceColors.some((x) => x.name === c.name));
      if (more.length) part.faceColors = [...part.faceColors, ...more];
    }
  }
}
/** The originals `after` leaves that `before` (the same feature before the edit, or null) did not. */
export const newOriginals = (before, after) => (after?.keepTarget === true ? combineTargets(after).filter((id) => !(before?.keepTarget === true && combineTargets(before).includes(id))) : []);

// ---------------------------------------------------------------- reading untrusted files
/** A sketch as the cutting tool: { kind: 'sketch', sketch: <id of a sketch of the file> }. */
function readSketchTool(r, c) {
  if (!c.ids.has(r.sketch) || c.types.get(r.sketch) !== 'sketch') throw new Error(t('model.bodies.sketch_tool_bad'));
  return { kind: 'sketch', sketch: r.sketch };
}
/** 0.14 MW.427: the steps of Panels from a body: { n (1-9999, unique, names the board's body), dir (the block face's outward direction, unit), d (the face's position along dir), t (own thickness or null), setback, skip, name }. */
function readPanelSteps(v) {
  const seen = new Set();
  return v.map((s) => {
    const ok = s && typeof s === 'object' && Number.isInteger(s.n) && s.n >= 1 && s.n <= 9999 && !seen.has(s.n) && Array.isArray(s.dir) && s.dir.length === 3 && s.dir.every((x) => typeof x === 'number' && Number.isFinite(x)) && (s.d === null || (typeof s.d === 'number' && Number.isFinite(s.d))) && Math.abs(len(s.dir) - 1) < 1e-6 && (s.t === null || s.t === undefined || num(s.t, 1e-6, 1e6)) && num(s.setback ?? 0, 0, 1e6);
    if (!ok) throw new Error(t('model.bodies.bad_step'));
    seen.add(s.n);
    return { n: s.n, dir: s.dir.slice(), d: s.d === undefined ? null : s.d, t: s.t === undefined ? null : s.t, setback: s.setback ?? 0, skip: s.skip === true, ...(typeof s.name === 'string' && s.name ? { name: s.name.slice(0, 80) } : {}) };
  });
}
const badRef = () => { throw new Error(t('model.bodies.bad_ref')); };
export function readFrame(r, R) {   // also reads the frames of a placement between two parts of an assembly (asm-frames.js)
  if (!r || typeof r !== 'object' || !FRAME_KINDS.includes(r.kind)) badRef();
  if (r.kind === 'corner') return { kind: 'corner', x: R.edgeRef(r.x), y: R.edgeRef(r.y) };
  if (r.kind === 'face') return { kind: 'face', face: R.faceRef(r.face), edge: R.edgeRef(r.edge), end: r.end === 1 ? 1 : 0 };
  return { kind: 'points', origin: R.pointRef(r.origin), x: R.pointRef(r.x), xy: R.pointRef(r.xy) };
}
function readLine(r, c, R) {
  if (!r || typeof r !== 'object') badRef();
  if (r.kind === 'edge') return { kind: 'edge', edge: R.edgeRef(r.edge) };
  if (r.kind === 'round') return { kind: 'round', face: R.faceRef(r.face) };
  return c.readDir(r, c.ids, c.types);
}
const num = (v, lo = -1e9, hi = 1e9) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x));

/**
 * Fill `g` (the clean feature) from `f` (untrusted) for the body types and the bodies of linear / circular patterns.
 * `c` = part.js's reader context { ids, types, readPlane, readDir } plus `R` = design-features.js makeReaders(c).
 * Returns true when it handled the type.
 */
export function readBodies(f, g, c, R) {
  // keys: model.file.bad.* = "{name}: … is bad.", model.file.in.* = "{name}: {problem} (…)."
  const need = (cond, key, fills) => { if (!cond) throw new Error(t(key, { name: g.name, ...fills })); };
  const wrap = (fn, key) => { try { return fn(); } catch (e) { throw new Error(t(key, { name: g.name, problem: e.message.replace(/\.$/, '') })); } };
  const body = (b) => { if (!goodBody(b) || !bodyFeatures(b).every((x) => c.ids.has(x))) throw new Error(t('model.bodies.bad_ref')); return b; };
  const bodies = (v, max = 500) => { need(Array.isArray(v) && v.length <= max, 'model.file.bad.its_body_list'); return wrap(() => v.map(body), 'model.file.in.its_bodies'); };
  const opt = (v, fn, what) => (v === null || v === undefined ? null : wrap(() => fn(v), what));
  const readSides = () => {   // MW.1443
    if (f.sides === undefined || f.sides === null) return;
    need(typeof f.sides === 'object' && !Array.isArray(f.sides) && Object.keys(f.sides).length === 1 && (['x', 'y', 'z'].includes(f.sides.axis) || (f.sides.ref && typeof f.sides.ref === 'object')), 'model.file.bad.field', { field: 'sides' });
    const r = f.sides.ref;
    g.sides = f.sides.axis ? { axis: f.sides.axis } : { ref: wrap(() => (r.kind === 'face' ? { kind: 'face', face: R.faceRef(r.face) } : r.kind === 'edge' ? { kind: 'edge', edge: R.edgeRef(r.edge) } : c.readDir(r, c.ids, c.types)), 'model.file.in.its_axis') };
  };
  switch (f.type) {
    case 'combine':
      need(COMBINE_OPS.includes(f.op), 'model.file.bad.the_operation');
      Object.assign(g, { op: f.op, target: f.target === null || f.target === undefined ? null : wrap(() => body(f.target), 'model.file.in.its_target'), tools: bodies(f.tools), keep: f.keep === true });
      if (f.keepTarget === true) g.keepTarget = true;   // MW.1779
      if (f.targets !== undefined && f.targets !== null) {   // a script may list every target under `targets` with no `target` line
        const more = [...new Set(bodies(f.targets))].filter((id) => id !== g.target);
        if (!g.target && more.length) g.target = more.shift();
        if (more.length) g.targets = more;
      }
      if (f.keepRemoved === true && f.op === 'cut') g.keepRemoved = true;
      if (f.gap !== undefined && f.gap !== 0) { need(num(f.gap, 0, OFFSET_MAX), 'model.file.bad.field', { field: 'gap' }); if (f.op === 'cut') g.gap = f.gap; }   // 0.15
      if (g.gap > 0) readSides();   // MW.1443
      if (f.shared === 'surface' || f.shared === 'identical') g.shared = f.shared;   // 0.16 MW.1468: any other value is read as 'in full'
      if (f.opts !== undefined && f.opts !== null) {   // 0.16 MW.1188: tolerance, merge faces, one tool at a time
        need(typeof f.opts === 'object' && !Array.isArray(f.opts) && Object.keys(f.opts).every((k) => COMBINE_OPT_KEYS.includes(k)), 'model.file.bad.field', { field: 'opts' });
        if (f.opts.tol !== undefined) need(num(f.opts.tol, 1e-9, COMBINE_TOL_MAX) && f.opts.tol > 0, 'model.file.bad.field', { field: 'opts.tol' });
        if (f.opts.merge !== undefined) need(typeof f.opts.merge === 'boolean' || f.opts.merge === 'flat' || f.opts.merge === 'all', 'model.file.bad.field', { field: 'opts.merge' });
        if (f.opts.each !== undefined) need(typeof f.opts.each === 'boolean', 'model.file.bad.field', { field: 'opts.each' });
        const o = cleanCombineOpts(f.opts);
        if (o) g.opts = o;
      }
      return true;
    case 'slidepocket': {   // 0.15 MW.735
      need(POCKET_BACKS.includes(f.back), 'model.file.bad.field', { field: 'back' });
      need(num(f.gap, 0, 100), 'model.file.bad.field', { field: 'gap' });
      need(f.dir && typeof f.dir === 'object', 'model.file.bad.field', { field: 'dir' });
      const dir = wrap(() => (f.dir.kind === 'face' ? { kind: 'face', face: R.faceRef(f.dir.face) } : f.dir.kind === 'edge' ? { kind: 'edge', edge: R.edgeRef(f.dir.edge) } : c.readDir(f.dir, c.ids, c.types)), 'model.file.in.its_axis');
      Object.assign(g, { target: f.target === null || f.target === undefined ? null : wrap(() => body(f.target), 'model.file.in.its_target'), tools: bodies(f.tools), dir, flip: f.flip === true, gap: f.gap, back: f.back });
      return true;
    }
    case 'movebody':
      need(MOVE_MODES.includes(f.mode), 'model.file.bad.the_move_type');
      for (const k of ['dx', 'dy', 'dz']) need(num(f[k] ?? 0, -1e6, 1e6), 'model.file.bad.field', { field: k });
      need(num(f.angle ?? 0, -3600, 3600), 'model.file.bad.the_angle');
      need(f.planes === undefined || (Array.isArray(f.planes) && f.planes.length <= 2), 'model.file.bad.its_align_planes');
      Object.assign(g, {
        bodies: bodies(f.bodies), mode: f.mode, dx: f.dx ?? 0, dy: f.dy ?? 0, dz: f.dz ?? 0,
        from: opt(f.from, R.pointRef, 'model.file.in.its_from_point'), to: opt(f.to, R.pointRef, 'model.file.in.its_to_point'),
        axis: opt(f.axis, (a) => c.readDir(a, c.ids, c.types), 'model.file.in.its_axis'), edge: opt(f.edge, R.edgeRef, 'model.file.in.its_axis_edge'), face: opt(f.face, R.faceRef, 'model.file.in.its_axis_face'),
        angle: f.angle ?? 0, planes: wrap(() => (f.planes || []).map((p) => c.readPlane(p, c.ids, c.types)), 'model.file.in.its_align_planes'), flip: f.flip === true, copy: f.copy === true,
      });
      // 0.14 MW.183: frame to frame, a gap, aligning by lines (kept only when the file has them)
      for (const k of ['fromFrame', 'toFrame']) if (f[k] !== undefined && f[k] !== null) g[k] = wrap(() => readFrame(f[k], R), 'model.file.in.its_frame');
      for (const k of FRAME_NUMBERS) {
        const v = f[k] ?? (f.mode === 'frames' ? 0 : undefined);
        if (v === undefined) continue;
        const lim = k[0] === 'r' ? 3600 : 1e6;
        need(num(v, -lim, lim), 'model.file.bad.field', { field: k });
        g[k] = v;
      }
      if (f.offset !== undefined && f.offset !== null) {   // 0.16 MW.1498
        need(Array.isArray(f.offset) && f.offset.length === 3 && f.offset.every((v) => num(v, -1e6, 1e6)), 'model.file.bad.field', { field: 'offset' });
        g.offset = [...f.offset];
      }
      if (f.slide === true) g.slide = true;   // 0.16 MW.1327: after the faces or lines are matched, From slides to To (written only when used)
      if (f.byPoints === true) g.byPoints = true;   // 0.14 MW.328: Turn about the line through the From and To points (written only when used)
      if (f.gap !== undefined) { need(num(f.gap, -1e6, 1e6), 'model.file.bad.field', { field: 'gap' }); g.gap = f.gap; }
      if (f.align !== undefined) { need(f.align === 'line' || f.align === 'edgeface', 'model.file.bad.field', { field: 'align' }); g.align = f.align; }
      if (f.lines !== undefined) {
        need(Array.isArray(f.lines) && f.lines.length <= 2, 'model.file.bad.field', { field: 'lines' });
        g.lines = wrap(() => f.lines.map((l) => (l === null ? null : readLine(l, c, R))), 'model.file.in.its_axis');
      }
      return true;
    case 'scalebody':
      for (const k of ['s', 'sx', 'sy', 'sz']) need(num(f[k] ?? 1, 1e-6, 1e6), 'model.file.bad.the_scale', { k });
      Object.assign(g, { bodies: bodies(f.bodies), uniform: f.uniform !== false, s: f.s ?? 1, sx: f.sx ?? 1, sy: f.sy ?? 1, sz: f.sz ?? 1, point: opt(f.point, R.pointRef, 'model.file.in.its_point') });
      if (f.match !== undefined && f.match !== null) {   // 0.14 MW.555: Match size
        need(typeof f.match === 'object' && !Array.isArray(f.match), 'model.file.bad.field', { field: 'match' });
        const one = (v) => {
          if (v === null || v === undefined) return null;   // not picked yet
          need(v && typeof v === 'object', 'model.file.bad.field', { field: 'match' });
          if (v.edge !== undefined) return { edge: wrap(() => R.edgeRef(v.edge), 'model.file.in.its_match') };
          if (v.face !== undefined) return { face: wrap(() => R.faceRef(v.face), 'model.file.in.its_match') };
          need(Array.isArray(v.faces) && v.faces.length === 2, 'model.file.bad.field', { field: 'match' });
          return { faces: wrap(() => v.faces.map((x) => R.faceRef(x)), 'model.file.in.its_match') };
        };
        g.match = { a: one(f.match.a), b: one(f.match.b), along: f.match.along === true };
      }
      if (f.fixed !== undefined && f.fixed !== null) g.fixed = wrap(() => R.faceRef(f.fixed), 'model.file.in.its_match');
      return true;
    case 'split':   // 0.13 MW.16
      need(SPLIT_KEEP.includes(f.keep), 'model.file.bad.the_split_keep');
      if (f.pieces !== undefined && f.pieces !== 1) { need(Number.isInteger(f.pieces) && f.pieces >= 2 && f.pieces <= SPLIT_MAX_PIECES, 'model.file.bad.the_split_pieces'); g.pieces = f.pieces; }   // 0.15 MW.640
      if (f.connector !== undefined && f.connector !== 'none') {
        need(SPLIT_JOINS.includes(f.connector), 'model.file.bad.the_split_connector');
        for (const [k, lo, hi] of [['connD', 1e-3, 1e3], ['connL', 1e-3, 1e4], ['clearance', 0, 10], ['wall', 0, 1e3]]) need(num(f[k], lo, hi), 'model.file.bad.field', { field: k });
        need(Number.isInteger(f.perFace) && f.perFace >= 1 && f.perFace <= 4, 'model.file.bad.field', { field: 'perFace' });
        Object.assign(g, { connector: f.connector, connD: f.connD, connL: f.connL, clearance: f.clearance, perFace: f.perFace, wall: f.wall });
      }
      Object.assign(g, { body: f.body === null || f.body === undefined ? null : wrap(() => body(f.body), 'model.file.in.its_body'), tool: wrap(() => (f.tool && f.tool.kind === 'sketch' ? readSketchTool(f.tool, c) : c.readPlane(f.tool, c.ids, c.types)), 'model.file.in.its_cutting_plane'), keep: f.keep });
      if (f.offset !== undefined) need(num(f.offset, -1e6, 1e6), 'model.file.bad.field', { field: 'offset' });
      g.offset = f.offset ?? 0;   // 0.15 MW.703: a file from before has none = 0
      if (f.depth !== undefined && f.depth !== 0) { need(num(f.depth, 0, 1e6), 'model.file.bad.field', { field: 'depth' }); g.depth = f.depth; }   // 0.15 MW.715
      return true;
    case 'offsetbody':   // 0.15
      need(num(f.d, -OFFSET_MAX, OFFSET_MAX), 'model.file.bad.field', { field: 'd' });
      Object.assign(g, { bodies: bodies(f.bodies ?? []), d: f.d });
      readSides();   // MW.1443
      return true;
    case 'removebody':   // 0.13 ORS4.28
      Object.assign(g, { bodies: bodies(f.bodies) });
      return true;
    case 'separate':   // 0.16 MW.1207: [] = every body in several pieces
      Object.assign(g, { bodies: bodies(f.bodies ?? []) });
      return true;
    case 'web':   // 0.13 ORS4.28
      need(c.ids.has(f.sketch) && c.types.get(f.sketch) === 'sketch', 'model.file.bad.its_sketch'); need(num(f.t, 1e-4, 1e5), 'model.file.bad.its_thickness'); need(['mid', 'left', 'right', 'both'].includes(f.side), 'model.file.bad.its_side');
      Object.assign(g, { sketch: f.sketch, t: f.t, side: f.side, join: f.join !== false });
      if (f.draft !== undefined) {   // MW.1478: written only when set (rib.js: the same two fields)
        need(num(f.draft, 0, RIB_DRAFT_MAX) && f.draft > 0 && (f.draftAt === undefined || RIB_DRAFT_AT.includes(f.draftAt)), 'model.file.bad.its_draft');
        g.draft = f.draft;
        if (f.draftAt !== undefined) g.draftAt = f.draftAt;
      }
      return true;
    case 'cells':   // 0.13 ORS4.28
      need(Array.isArray(f.planes) && f.planes.length <= 10, 'model.file.bad.the_planes');
      Object.assign(g, { body: f.body === null || f.body === undefined ? null : wrap(() => body(f.body), 'model.file.in.its_body'), planes: wrap(() => f.planes.map((p) => c.readPlane(p, c.ids, c.types)), 'model.file.in.its_cutting_plane') });
      return true;
    case 'boundaryfill':   // 0.15
      need(Array.isArray(f.planes) && f.planes.length <= FILL_MAX_PLANES, 'model.file.bad.the_planes');
      need(Array.isArray(f.keep) && f.keep.length <= FILL_MAX_KEEP && f.keep.every((k) => k && Number.isInteger(k.n) && k.n >= 1 && k.n <= 9999 && Array.isArray(k.at) && k.at.length === 3 && k.at.every((x) => num(x, -1e7, 1e7))) && new Set(f.keep.map((k) => k.n)).size === f.keep.length, 'model.file.bad.field', { field: 'keep' });
      Object.assign(g, { bodies: bodies(f.bodies), planes: wrap(() => f.planes.map((p) => c.readPlane(p, c.ids, c.types)), 'model.file.in.its_cutting_plane'), keep: f.keep.map((k) => ({ n: k.n, at: [...k.at] })) });
      {
        const list = f.surfaces ?? [], refs = Array.isArray(list) && list.length <= FILL_MAX_SURFACES ? list.map(readSurfaceRef) : [null];
        need(refs.every(Boolean) && new Set(refs.map((r) => r.surface)).size === refs.length, 'model.file.bad.field', { field: 'surfaces' });
        g.surfaces = refs;
      }
      return true;
    case 'panels':   // 0.14 MW.427
      need(num(f.t, 1e-6, 1e6), 'model.file.bad.its_thickness');
      need(Array.isArray(f.steps) && f.steps.length <= 200, 'model.file.bad.the_steps');
      Object.assign(g, { body: f.body === null || f.body === undefined ? null : wrap(() => body(f.body), 'model.file.in.its_body'), t: f.t, keepInside: f.keepInside === true, steps: wrap(() => readPanelSteps(f.steps), 'model.file.in.its_steps') });
      return true;
    case 'weld':   // 0.15
      for (const [k, , min, max] of WELD_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
      need(Array.isArray(f.off) && f.off.length <= WELD_MAX_OFF && f.off.every((k) => typeof k === 'string' && k.length <= 700), 'model.file.bad.field', { field: 'off' });
      Object.assign(g, { bodies: bodies(f.bodies ?? []), off: [...f.off], leg: f.leg, width: f.width, height: f.height, tacks: f.tacks === true, tackLength: f.tackLength, pitch: f.pitch, gap: f.gap });
      if (f.order !== undefined) {   // 0.16: the welding order (weld-order.js), written only once a person has moved a joint
        need(Array.isArray(f.order) && f.order.length <= WELD_MAX_OFF && f.order.every((k) => typeof k === 'string' && k.length <= 700), 'model.file.bad.field', { field: 'order' });
        g.order = [...f.order];
      }
      if (f.process !== undefined && f.process !== '') {   // 0.16: the welding process; the surface tick is kept only when off
        need(WELD_PROCESSES.includes(f.process), 'model.file.bad.field', { field: 'process' });
        g.process = f.process;
        if (f.surface === false) g.surface = false;
      }
      if (f.passes !== undefined) {   // 0.16: a fillet laid in several passes
        need(Number.isInteger(f.passes) && f.passes >= 1 && f.passes <= WELD_MAX_PASSES, 'model.file.bad.field', { field: 'passes' });
        if (f.passes > 1 && f.spots !== true && f.seam !== true && f.flare !== true && f.projections !== true) g.passes = f.passes;
      }
      if (f.stitch === true) {   // 0.16: intermittent welds
        for (const [k, , min, max] of WELD_STITCH_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
        need(f.stitchPitch >= f.stitchLength && ['chain', 'staggered'].includes(f.stitchSides) && f.tacks !== true, 'model.file.bad.field', { field: 'stitch' });
        Object.assign(g, { stitch: true, stitchLength: f.stitchLength, stitchPitch: f.stitchPitch, stitchSides: f.stitchSides });
      }
      if (f.spots === true) {   // 0.16: spot welds in a row
        for (const [k, , min, max] of WELD_SPOT_NUMBERS) need(num(f[k], min, max) && (k !== 'spotCount' || Number.isInteger(f[k])), 'model.file.bad.field', { field: k });
        need(['pitch', 'count'].includes(f.spotBy) && f.tacks !== true && f.stitch !== true, 'model.file.bad.field', { field: 'spots' });
        Object.assign(g, { spots: true, spotDiameter: f.spotDiameter, spotInset: f.spotInset, spotBy: f.spotBy, spotPitch: f.spotPitch, spotCount: f.spotCount });
      }
      if (f.seam === true) {   // 0.16: seam welds
        for (const [k, , min, max] of WELD_SEAM_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
        need(['nugget', 'through'].includes(f.seamShow) && f.spots !== true && f.tacks !== true && f.stitch !== true, 'model.file.bad.field', { field: 'seam' });
        Object.assign(g, { seam: true, seamWidth: f.seamWidth, seamInset: f.seamInset, seamShow: f.seamShow, seamInto: f.seamInto });
      }
      if (f.flare === true) {   // 0.16 MW.1313: flare groove welds
        for (const [k, , min, max] of WELD_FLARE_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
        need(f.spots !== true && f.seam !== true, 'model.file.bad.field', { field: 'flare' });
        Object.assign(g, { flare: true, flareFill: f.flareFill });
      }
      if (f.projections === true) {   // 0.16: projection welds at sketch points
        for (const [k, , min, max] of WELD_PROJ_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
        need(typeof f.projSketch === 'string' && f.projSketch.length <= 64 && WELD_PROJ_SHAPES.includes(f.projShape) && f.spots !== true && f.seam !== true && f.flare !== true && f.tacks !== true && f.stitch !== true, 'model.file.bad.field', { field: 'projections' });
        Object.assign(g, { projections: true, projSketch: f.projSketch, projShape: f.projShape, ...Object.fromEntries(WELD_PROJ_NUMBERS.map(([k]) => [k, f[k]])) });
      }
      if (f.plug === true) {   // 0.16: plug and slot welds, studs
        for (const [k, , min, max] of WELD_STUD_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
        need(typeof f.studSketch === 'string' && f.studSketch.length <= 64 && (f.plugDepth === undefined || num(f.plugDepth, 0.1, 1000)) && ![f.spots, f.seam, f.flare, f.projections, f.tacks, f.stitch, f.picked].includes(true), 'model.file.bad.field', { field: 'plug' });
        Object.assign(g, { plug: true, studSketch: f.studSketch, studDiameter: f.studDiameter, studLength: f.studLength, ...(f.plugDepth === undefined ? {} : { plugDepth: f.plugDepth }) });
      }
      if (f.along !== undefined) {   // 0.16 MW.1690: a free bead along sketch curves
        for (const [k, , min, max] of WELD_ALONG_NUMBERS) need(num(f[k], min, max), 'model.file.bad.field', { field: k });
        const id = (x) => typeof x === 'string' && x.length <= 64;
        need(Array.isArray(f.along) && f.along.length <= WELD_MAX_PICKS && f.along.every((x) => x && id(x.sketch) && (x.entities === undefined || (Array.isArray(x.entities) && x.entities.length <= 2000 && x.entities.every(id))))
          && ['round', 'triangle'].includes(f.alongShape) && ![f.spots, f.seam, f.flare, f.projections, f.plug, f.picked].includes(true), 'model.file.bad.field', { field: 'along' });
        Object.assign(g, { along: f.along.map((x) => ({ sketch: x.sketch, ...(x.entities ? { entities: [...x.entities] } : {}) })), alongShape: f.alongShape, alongD: f.alongD, alongTurn: f.alongTurn });
      }
      if (f.picked === true) {   // 0.16: beads along picked edges
        need(Array.isArray(f.picks) && f.picks.length <= WELD_MAX_PICKS && ![f.spots, f.seam, f.flare, f.projections].includes(true), 'model.file.bad.field', { field: 'picks' });
        const picks = f.picks.map(readPick);
        need(picks.every(Boolean), 'model.file.bad.field', { field: 'picks' });
        Object.assign(g, { picked: true, picks });
      }
      return true;
    case 'envelope':   // 0.13 ORS4.28
      need(['box', 'cylinder'].includes(f.shape), 'model.file.bad.the_shape'); need(['x', 'y', 'z'].includes(f.axis), 'model.file.bad.the_axis'); need(num(f.margin, 0, 1e5), 'model.file.bad.the_margin');
      need(f.sides === null || f.sides === undefined || (Array.isArray(f.sides) && f.sides.length === 6 && f.sides.every((x) => num(x, 0, 1e5))), 'model.file.bad.the_margin');
      Object.assign(g, { bodies: bodies(f.bodies ?? []), shape: f.shape, axis: f.axis, margin: f.margin, sides: f.sides ? [...f.sides] : null });
      return true;
    case 'pathpattern':
      need(Array.isArray(f.seeds) && f.seeds.length <= 500 && f.seeds.every((s) => c.ids.has(s)), 'model.file.bad.the_features_to_pattern');
      need(Number.isInteger(f.count) && f.count >= 1 && f.count <= 1000, 'model.file.bad.the_count');
      need(PATH_SPACING.includes(f.spacing), 'model.file.bad.the_spacing_type'); need(num(f.d, 1e-6, 1e6), 'model.file.bad.the_spacing'); need(PATH_ORIENT.includes(f.orient), 'model.file.bad.the_orientation');
      Object.assign(g, { seeds: [...f.seeds], bodies: bodies(f.bodies ?? []), path: wrap(() => R.list(f.path, (it) => (it && it.curve !== undefined ? readCurveItem(it) : R.pathItem(it)), 200, 'model.file.list.the_path'), 'model.file.in.its_path'), count: f.count, spacing: f.spacing, d: f.d, orient: f.orient, reverse: f.reverse === true });
      return true;
    case 'lpattern': case 'cpattern':
      if (f.bodies !== undefined && f.bodies !== null) { const b = bodies(f.bodies); if (b.length) g.bodies = b; }
      return false;
  }
  return false;
}

// ---------------------------------------------------------------- body names and hiding (0.4 P3)
/**
 * part.bodyInfo (optional, version 3): { <body id>: { name?: string ≤ 1000, hidden?: true, opacity?: 0.1…1 (absent = 1),
 * nopick?: true, wire?: true, ref?: true, shapeLocked?: true, material? } } — a body's own material (0.15 MW.798, file version
 * 110: body-material.js; NOT display only, it sets the body's mass), a body's own name (shown wherever the body is named) and how the view shows it:
 * hidden, see-through, passed over by clicks, with its triangle edges. Those are display only: such bodies are still built,
 * measured and exported. `ref` (0.14 MW.248, file version 35) marks a REFERENCE BODY: something the part is designed around. It
 * is built and picked like any body, drawn see-through in a fixed tint, and left out of what leaves the app (exportBodies below).
 * An entry whose body no longer exists is harmless (it applies again if the body comes back, e.g. on undo).
 * WHOLE_PART is the fixed key for the whole part's see-through / not pickable / triangles when the part has no list of
 * bodies (no feature is ever 'f0', so a reader that does not know these fields drops the entry).
 */
export const BODY_NAME_MAX = 1000;   // MW.922: a long name is kept whole
export const cleanBodyName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, BODY_NAME_MAX);
export const WHOLE_PART = 'f0';
export const OPACITY_MIN = 0.1;
const goodOpacity = (v) => typeof v === 'number' && Number.isFinite(v) && v >= OPACITY_MIN && v < 1;
const keeps = (e) => !!(e.name || e.hidden || e.opacity !== undefined || e.nopick || e.wire || e.ref || e.shapeLocked || e.material);
/** Untrusted bodyInfo → a clean copy, or null when empty. `ids` = the file's feature ids (a body must name only those);
 *  `readMat` = bom.js readMaterial (handed in: bom.js already imports this module). */
export function readBodyInfo(raw, ids, readMat = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(t('file.bodies.bad'));
  const keys = Object.keys(raw);
  if (keys.length > 500) throw new Error(t('file.bodies.too_many'));
  const out = {};
  for (const id of keys) {
    const v = raw[id];
    if (!goodBody(id) || !v || typeof v !== 'object' || Array.isArray(v)) throw new Error(t('file.bodies.entry_bad'));
    if (v.name !== undefined && typeof v.name !== 'string') throw new Error(t('file.bodies.name_bad'));
    const whole = id === WHOLE_PART;
    if (!whole && !bodyFeatures(id).every((x) => ids.has(x))) continue;   // its feature was deleted before the save: dropped
    const e = {};
    const name = whole ? '' : cleanBodyName(v.name);
    if (name) e.name = name;
    if (!whole && v.hidden === true) e.hidden = true;
    if (goodOpacity(v.opacity)) e.opacity = v.opacity;   // out of range or not a number: dropped
    if (v.nopick === true) e.nopick = true;
    if (v.wire === true) e.wire = true;
    if (!whole && v.ref === true) e.ref = true;
    if (!whole && v.shapeLocked === true) e.shapeLocked = true;   // 0.15 MW.678
    if (!whole && v.material && readMat) { try { const m = readMat(v.material); if (m) e.material = m; } catch { /* a bad one is dropped: the body has the part's */ } }   // 0.15 MW.798
    if (keeps(e)) out[id] = e;
  }
  return Object.keys(out).length ? out : null;
}
/** Set (or clear, with '' / null) a body's name in place; drops empty entries. */
export function setBodyName(part, id, name) {
  const n = cleanBodyName(name);
  const info = part.bodyInfo || (part.bodyInfo = {});
  const e = { ...(info[id] || {}) };
  if (n && n !== autoBodyLabel(part, id)) e.name = n; else delete e.name;
  if (keeps(e)) info[id] = e; else delete info[id];
  if (!Object.keys(info).length) delete part.bodyInfo;
}
/** 0.15 MW.798: give a body a material of its own ({ name, density, card? }), or take it away (null). */
export function setBodyMaterial(part, id, material) {
  const info = part.bodyInfo || (part.bodyInfo = {});
  const e = { ...(info[id] || {}) };
  if (material) e.material = material; else delete e.material;
  if (keeps(e)) info[id] = e; else delete info[id];
  if (!Object.keys(info).length) delete part.bodyInfo;
}
/** Does a body of this part keep its own material (file version 110)? */
export const usesBodyMaterial = (part) => Object.values(part.bodyInfo || {}).some((e) => !!e.material);
/** Hide or show bodies in place. */
export function setBodiesHidden(part, ids, hidden) {
  const info = part.bodyInfo || (part.bodyInfo = {});
  for (const id of ids) {
    const e = { ...(info[id] || {}) };
    if (hidden) e.hidden = true; else delete e.hidden;
    if (keeps(e)) info[id] = e; else delete info[id];
  }
  if (!Object.keys(info).length) delete part.bodyInfo;
}
export const isBodyHidden = (part, id) => part.bodyInfo?.[id]?.hidden === true;
/**
 * 0.15 MW.720: what "Invert hidden" does to a part. → { show, hide, left, nothing }. A body can be hidden when the build has a
 * face-to-body table; the others stay shown (left = how many). nothing = none is hidden and there is at most one to hide.
 */
export function invertHiddenPlan(part, regen, extraIds = []) {
  const all = [...(regen?.bodies || []).map((b) => b.id), ...extraIds];
  const ids = regen?.faceBody ? all : [];
  const show = ids.filter((id) => isBodyHidden(part, id));
  const hide = ids.filter((id) => !isBodyHidden(part, id));
  const nothing = !show.length && hide.length < 2;
  return { show, hide: nothing ? [] : hide, left: all.length - ids.length, nothing };
}
/** Apply a plan of invertHiddenPlan in place. */
export function invertBodiesHidden(part, plan) {
  setBodiesHidden(part, plan.hide, true);
  setBodiesHidden(part, plan.show, false);
}
/** Set one display field of a body (or WHOLE_PART) in place: opacity (≥ 1 or null = solid), nopick, wire; drops empty entries. */
export function setBodyDisplay(part, id, key, value) {
  const info = part.bodyInfo || (part.bodyInfo = {});
  const e = { ...(info[id] || {}) };
  if (key === 'opacity') { if (typeof value === 'number' && value < 1) e.opacity = Math.max(OPACITY_MIN, Math.round(value * 100) / 100); else delete e.opacity; }
  else if (key === 'nopick' || key === 'wire') { if (value) e[key] = true; else delete e[key]; }
  if (keeps(e)) info[id] = e; else delete info[id];
  if (!Object.keys(info).length) delete part.bodyInfo;
}
/** Does the part panel list the bodies one by one? (Else the three display switches are the whole part's.) */
export const bodiesListed = (regen) => { const bs = regen?.bodies || []; return bs.length >= 2 || bs.some((b) => b.colour || b.name); };
/** The bodies (ids) the list's switches apply to now, or [WHOLE_PART]; [] when the list cannot offer them (no face-to-body table). */
export const displayIds = (regen) => (!bodiesListed(regen) ? [WHOLE_PART] : regen.faceBody || regen.importFaceBody ? regen.bodies.map((b) => b.id) : []);
export const hasDisplay = (e) => !!e && (e.opacity !== undefined || e.nopick === true || e.wire === true);
/** Take every see-through / not pickable / triangles setting off these entries. */
export function resetBodyDisplay(part, ids) {
  for (const id of ids) for (const k of ['opacity', 'nopick', 'wire']) if (part.bodyInfo?.[id]) setBodyDisplay(part, id, k, null);
}

/** Opacity of the bodies that are not in focus while stepping. */
export const STEP_FADE = 0.12;
/** The ids stepping goes over, in the list's order: hidden bodies only when asked. */
export const stepIds = (part, regen, hiddenToo = false) => (regen?.faceBody ? (regen.bodies || []).map((b) => b.id).filter((id) => hiddenToo || !isBodyHidden(part, id)) : []);
/** The id after (dir 1) or before (dir -1) `cur` among `ids`; with no current one, the first (or last). `order` (every body) places a `cur` that is no longer among them. */
export function stepNext(ids, cur, dir, order = ids) {
  const n = ids.length;
  if (!n) return null;
  const i = ids.indexOf(cur);
  if (i >= 0) return ids[(i + dir + n) % n];
  const at = order.indexOf(cur);
  if (at < 0) return ids[dir > 0 ? 0 : n - 1];
  for (let k = 1; k <= order.length; k++) { const id = order[(at + dir * k + order.length * k) % order.length]; if (ids.includes(id)) return id; }
  return null;
}

/**
 * How the view shows the bodies now (display fields, or the body in focus while stepping: `focus` = its id).
 * → { clear: [{ opacity, faces: Set | null }], nopick: Set | null | 'all', noEdges: Set | null, wire: Set | 'all' | null }
 * (faces = exact face indices; null in `clear` = every face), or null when nothing is set.
 */
export function bodyLook(part, regen, focus = null) {
  if (!focus && !part.bodyInfo) return null;
  const refIds = new Set(regen?.faceBody ? referenceIds(part, regen) : []), refs = refIds.size > 0;   // MW.248: tinted whether or not the bodies are listed
  if (!bodiesListed(regen) && !refs) {   // the whole part, under its fixed key
    const e = part.bodyInfo?.[WHOLE_PART];
    return hasDisplay(e) ? { clear: e.opacity !== undefined ? [{ opacity: e.opacity, faces: null }] : [], nopick: e.nopick ? 'all' : null, noEdges: null, wire: e.wire ? 'all' : null } : null;
  }
  const fb = regen?.faceBody || regen?.importFaceBody;   // MW.1549: imported solids on the mesh kernel
  if (!fb || !regen.faces) return null;
  const of = (id) => {
    const e = part.bodyInfo?.[id] || {};
    if (!focus && refIds.has(id)) return { opacity: Math.min(e.opacity ?? 1, REF_OPACITY), tint: true, nopick: e.nopick === true, wire: e.wire === true && e.hidden !== true };
    if (!focus) return { opacity: e.opacity ?? 1, nopick: e.nopick === true, wire: e.wire === true && e.hidden !== true };
    return id === focus ? { opacity: 1, nopick: false, wire: e.wire === true } : { opacity: STEP_FADE, nopick: true, wire: e.wire === true && e.hidden !== true };
  };
  const looks = new Map((regen.bodies || []).map((b) => [b.id, of(b.id)]));
  const clear = new Map(), tinted = new Map(), nopick = new Set(), names = new Set(), wire = new Set();
  fb.forEach((id, i) => {
    const l = looks.get(id);
    if (!l) return;
    if (l.opacity < 1) { const into = l.tint ? tinted : clear; if (!into.has(l.opacity)) into.set(l.opacity, new Set()); into.get(l.opacity).add(i); }
    if (l.nopick) { nopick.add(i); if (regen.faces[i]) names.add(regen.faces[i].name); }
    if (l.wire) wire.add(i);
  });
  if (!clear.size && !tinted.size && !nopick.size && !wire.size) return null;
  const noEdges = new Set();
  (regen.edges || []).forEach((e, i) => { if (e.faces?.length && e.faces.every((n) => names.has(n))) noEdges.add(i); });
  return { clear: [...[...clear].map(([opacity, faces]) => ({ opacity, faces })), ...[...tinted].map(([opacity, faces]) => ({ opacity, faces, tint: true }))], nopick: nopick.size ? nopick : null, noEdges: noEdges.size ? noEdges : null, wire: wire.size ? wire : null };
}

/**
 * What the view hides for these bodies: exact face indices (regen.faceBody) and exact edges whose every face is hidden.
 * → { faces: Set, edges: Set } or null when nothing is hidden among the built bodies.
 */
export function hiddenGeometry(part, regen, shown = null, ids = null) {   // shown: a hidden body drawn all the same (the one in focus while stepping); ids (MW.1272): these bodies, in place of the ones hidden on screen
  if (!(part.bodyInfo || ids) || !regen?.faceBody || !regen.faces) return null;
  const hid = new Set((regen.bodies || []).map((b) => b.id).filter((id) => id !== shown && (ids ? ids.includes(id) : isBodyHidden(part, id))));
  if (!hid.size) return null;
  // a split face keeps its name on both pieces, but no name is in two bodies (brep-bodies.js), so edges go by name
  const faces = new Set(), names = new Set();
  regen.faceBody.forEach((b, i) => { if (hid.has(b)) { faces.add(i); if (regen.faces[i]) names.add(regen.faces[i].name); } });
  const edges = new Set();
  (regen.edges || []).forEach((e, i) => { if (e.faces?.length && e.faces.every((n) => names.has(n))) edges.add(i); });
  return { faces, edges, bodies: hid };
}

/**
 * 0.16 MW.898: the exact edges of the body the pointer is over, from a face of it (or, on an edge alone, from that edge).
 * → { key, edges: Set of edge numbers }, or null when the build does not tell two or more bodies apart (the whole part then).
 */
const bodyEdgeCache = new WeakMap();
export function bodyEdgeSet(regen, under) {
  const fb = regen?.faceBody;
  if (!fb || !regen.faces || !regen.edges || !under) return null;
  let c = bodyEdgeCache.get(regen);
  if (!c) {
    const names = new Map(), edges = new Map();   // face name → body; body → its edges (no name is in two bodies)
    fb.forEach((b, i) => { if (b && regen.faces[i]) names.set(regen.faces[i].name, b); });
    regen.edges.forEach((e, i) => {
      for (const n of e.faces || []) {
        const b = names.get(n);
        if (!b) continue;
        if (!edges.has(b)) edges.set(b, new Set());
        edges.get(b).add(i);
      }
    });
    bodyEdgeCache.set(regen, c = { names, edges });
  }
  if (c.edges.size < 2) return null;
  let body = under.face !== undefined ? fb[under.face] : null;
  if (!body && under.edge !== undefined) body = (regen.edges[under.edge]?.faces || []).map((n) => c.names.get(n)).find(Boolean);
  return body && c.edges.has(body) ? { key: body, edges: c.edges.get(body) } : null;
}

// ---------------------------------------------------------------- shape lock (0.15 MW.678)
/**
 * bodyInfo[id].shapeLocked: no tool may change this body's shape. Showing, hiding, coloring, renaming, measuring, moving it as
 * a whole and using it as a Combine tool still work. The tools are greyed out for it (partcraft.js) and, because a cut, a
 * pattern, an equation or an edit of an earlier feature can reach a body no tool was pointed at, the rebuilt part is compared
 * with the one before (lockPrints / lockBroken) and a change that reshaped a locked body is taken back.
 */
export const isShapeLocked = (part, id) => part?.bodyInfo?.[id]?.shapeLocked === true;
export const lockedIds = (part) => Object.keys(part?.bodyInfo || {}).filter((id) => part.bodyInfo[id].shapeLocked === true);
export const usesShapeLock = (part) => lockedIds(part).length > 0;
/** May a tool change this body? null = yes, else the string key of the reason. */
export const bodyEditable = (part, id) => (isShapeLocked(part, id) ? 'bodies.locked.why' : null);
/** Lock or unlock bodies in place. */
export function setShapeLock(part, ids, on) {
  const info = part.bodyInfo || (part.bodyInfo = {});
  for (const id of ids) {
    const e = { ...(info[id] || {}) };
    if (on) e.shapeLocked = true; else delete e.shapeLocked;
    if (keeps(e)) info[id] = e; else delete info[id];
  }
  if (!Object.keys(info).length) delete part.bodyInfo;
}
/**
 * A body's shape in numbers that a move as a whole does not change: volume, face count, and for every edge its length, its
 * radius and the distance of its middle from the average of the edge middles (so a hole that slides inside a face shows).
 */
export function shapePrint(regen, id) {
  const b = (regen?.bodies || []).find((x) => x.id === id);
  if (!b || !regen.faceBody || !regen.faces) return null;
  const names = new Set();
  let faces = 0;
  regen.faceBody.forEach((x, i) => { if (x === id) { faces++; if (regen.faces[i]) names.add(regen.faces[i].name); } });
  const es = (regen.edges || []).filter((e) => e.at && e.faces?.length && e.faces.every((n) => names.has(n)));
  const mid = [0, 1, 2].map((k) => es.reduce((a, e) => a + e.at[k], 0) / (es.length || 1));
  const edges = es.map((e) => [e.len ?? 0, e.circ?.r ?? 0, Math.hypot(e.at[0] - mid[0], e.at[1] - mid[1], e.at[2] - mid[2])])
    .sort((p, q) => p[0] - q[0] || p[2] - q[2] || p[1] - q[1]);
  const size = Math.hypot(...[0, 1, 2].map((k) => (b.bbox?.max[k] ?? 0) - (b.bbox?.min[k] ?? 0)));
  return { volume: b.volume, faces, edges, size };
}
/** Are two prints the same shape? (Lengths to a millionth of the body's size, volume to a millionth of itself.) */
export function samePrint(a, b) {
  if (!a || !b) return a === b;
  if (a.faces !== b.faces || a.edges.length !== b.edges.length) return false;
  if (Math.abs(a.volume - b.volume) > 1e-6 * Math.max(Math.abs(a.volume), 1e-9)) return false;
  const tol = 1e-6 * Math.max(a.size, b.size, 1);
  // edges of equal length can come out in another order after a move: each one is matched with a free one
  const used = new Array(b.edges.length).fill(false);
  let from = 0;
  for (const e of a.edges) {
    while (from < b.edges.length && b.edges[from][0] < e[0] - tol) from++;
    let hit = -1;
    for (let j = from; j < b.edges.length && b.edges[j][0] <= e[0] + tol; j++) if (!used[j] && Math.abs(b.edges[j][1] - e[1]) <= tol && Math.abs(b.edges[j][2] - e[2]) <= tol) { hit = j; break; }
    if (hit < 0) return false;
    used[hit] = true;
  }
  return true;
}
/** The prints of every locked body the rebuild has: Map(id → print). */
export const lockPrints = (part, regen) => new Map(lockedIds(part).map((id) => [id, shapePrint(regen, id)]).filter(([, p]) => p));
/** The first body that was locked before (in `prints`), still is, and is now gone or another shape; else null. */
export function lockBroken(part, regen, prints) {
  for (const [id, was] of prints) if (isShapeLocked(part, id) && !samePrint(was, shapePrint(regen, id))) return id;
  return null;
}

/** 0.13 MW.16: a Split feature in the history (the released reader, version 7, would drop it quietly: so the file says version 8). */
/** 0.15 MW.640: a Split into several pieces or with a connector (an older build would make one cut and say nothing: version 56 makes it refuse the file). */
/** 0.16 MW.1207: a Separate bodies step (an older PartCraft does not know the feature: version 158 makes it refuse the file in words). */
export const usesSeparate = (part) => part.features.some((f) => f.type === 'separate');
export const usesBoundaryFill = (part) => part.features.some((f) => f.type === 'boundaryfill');   // 0.15: an older PartCraft does not know the step
export const usesSlidePocket = (part) => part.features.some((f) => f.type === 'slidepocket');   // 0.15 MW.735
export const usesSplitPieces = (part) => part.features.some((f) => f.type === 'split' && ((f.pieces ?? 1) > 1 || (f.connector ?? 'none') !== 'none'));
/** 0.15 MW.703: a single cut moved off its plane (an older build would cut on the plane and say nothing: version 78 makes it refuse the file). An offset an equation drives counts, whatever it gives now. */
export const usesSplitOffset = (part) => part.features.some((f) => f.type === 'split' && (!!f.offset || !!linkOf(part, f.id + '.offset')));
/** 0.15 MW.715: a Split along a sketch to a depth (an older build would cut right through). */
export const usesSplitDepth = (part) => part.features.some((f) => f.type === 'split' && (f.depth > 0 || !!linkOf(part, f.id + '.depth')));
export const usesSplit = (part) => part.exportVisibleOnly === true || part.features.some((f) => f.type === 'split' || f.type === 'separate' || f.type === 'removebody' || f.type === 'envelope' || f.type === 'cells' || f.type === 'web' || f.type === 'panels');   // 0.13 ORS4.28: Remove body is the same kind of new data (version 8)

/**
 * 0.13 ORS4.45: part.exportVisibleOnly (optional, version 8): true = STL, 3MF and STEP leave out the bodies that are hidden. Off (the
 * default, and what every older file means): every body is exported, hidden or not. Nothing else reads it: the screen, the volume, the
 * list of bodies and the other exports are the same either way.
 */
export const hiddenIds = (part, regen) => (part.exportVisibleOnly === true ? (regen?.bodies || []).map((b) => b.id).filter((id) => isBodyHidden(part, id)) : []);
/**
 * MW.1272: the saved view whose bodies an export holds: `id` (an export asked for that view), else part.exportSavedView, the
 * choice beside "Leave hidden bodies out"; null when there is none or the view is gone.
 */
export const exportView = (part, id = undefined) => (part.savedViews || []).find((v) => v.id === (id === undefined ? part.exportSavedView : id)) || null;
// ---------------------------------------------------------------- reference bodies (0.14 MW.248)
export const REF_OPACITY = 0.35;
export const isReferenceBody = (part, id) => part?.bodyInfo?.[id]?.ref === true || importReferenceIds(part).has(id);   // (an imported one is kept apart from the solid: refimport.js)
/** Does the part mark any body? (Its file then says version 35: an older PartCraft would drop the mark and export the body.) */
export const usesReferenceBodies = (part) => Object.values(part?.bodyInfo || {}).some((e) => e.ref === true) || usesReferenceImport(part);   // (an import ticked "as a reference body" is the same mark, kept on its feature)
/** Features after which a body that is gone was not joined into another one (it was used up, taken out or renamed). */
const NOT_A_JOIN = new Set(['boundaryfill', 'slidepocket', 'offsetbody', 'removebody', 'split', 'separate', 'cells', 'movebody', 'scalebody', 'envelope', 'web', 'panels', 'weld']);
/**
 * Where the rebuild made one body out of several: [{ feature (id), into (the body that is left, or null), from: [ids joined, `into`
 * included] }]. A Combine join names its bodies; another feature that fused bodies is read from the finished faces: the faces the
 * gone body's feature made now belong to the one that took it.
 */
export function bodyJoins(part, regen) {
  const out = [];
  let before = [];
  for (const f of part?.features || []) {
    const r = regen?.results?.get(f.id);
    if (!r || r.status !== 'ok' || !Array.isArray(r.bodies)) continue;
    if (f.type === 'combine') { if (f.op === 'join' && f.target) out.push({ feature: f.id, into: f.target, from: [...combineTargets(f), ...f.tools] }); }
    else if (!NOT_A_JOIN.has(f.type)) {
      const gone = before.filter((id) => !r.bodies.includes(id));
      const taken = new Map();
      for (const id of gone) {
        const maker = bodyFeatures(id)[0] + '.';
        const i = (regen.faces || []).findIndex((x, k) => x.name.startsWith(maker) && regen.faceBody?.[k] !== id);
        const into = i < 0 ? null : regen.faceBody[i];
        if (!taken.has(into)) taken.set(into, []);
        taken.get(into).push(id);
      }
      for (const [into, from] of taken) out.push({ feature: f.id, into, from: into ? [into, ...from] : from });
    }
    before = r.bodies;
  }
  return out;
}
/** A reference body joined with a normal one gives a normal body: the joins where that happened (the app says so). */
export const mixedJoins = (part, regen) => (!usesReferenceBodies(part) ? [] : bodyJoins(part, regen).filter((j) => j.from.some((id) => isReferenceBody(part, id)) && !j.from.every((id) => isReferenceBody(part, id))));
/** The built bodies that count as reference bodies: marked, and not joined with a normal body. */
export function referenceIds(part, regen) {
  if (!usesReferenceBodies(part)) return [];
  const normal = new Set(mixedJoins(part, regen).map((j) => j.into));
  return (regen?.bodies || []).map((b) => b.id).filter((id) => isReferenceBody(part, id) && !normal.has(id));
}
/** A body and every body that was joined into it: marking or unmarking it takes them all (so the mark means the body as it is now). */
export function joinedWith(part, regen, id) {
  const out = new Set([id]);
  const joins = bodyJoins(part, regen);
  for (let grew = true; grew;) { grew = false; for (const j of joins) if (j.into && out.has(j.into)) for (const x of j.from) if (!out.has(x)) { out.add(x); grew = true; } }
  return [...out];
}
/** Mark or unmark bodies in place. */
export function setBodyReference(part, ids, on) {
  const info = part.bodyInfo || (part.bodyInfo = {});
  for (const id of ids) {
    const e = { ...(info[id] || {}) };
    if (on) e.ref = true; else delete e.ref;
    if (keeps(e)) info[id] = e; else delete info[id];
  }
  if (!Object.keys(info).length) delete part.bodyInfo;
}
/** The triangles of `m` whose body (fb[triFace]) passes keep(id), as a mesh of the same shape (corners shared, edge lines dropped). */
function meshWhere(m, fb, keep) {
  const tris = [];
  for (let t = 0; t < m.triFace.length; t++) if (keep(fb[m.triFace[t]])) tris.push(t);
  const indices = new Uint32Array(tris.length * 3);
  tris.forEach((t, i) => { indices[i * 3] = m.indices[t * 3]; indices[i * 3 + 1] = m.indices[t * 3 + 1]; indices[i * 3 + 2] = m.indices[t * 3 + 2]; });
  // only the corners still used: a writer or a bounding box that reads every position must not see a body that was left out
  const at = new Int32Array(m.positions.length / 3).fill(-1), pos = [];
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (at[v] < 0) { at[v] = pos.length / 3; pos.push(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]); }
    indices[i] = at[v];
  }
  return { ...m, positions: new m.positions.constructor(pos), indices, triFace: Int32Array.from(tris, (t) => m.triFace[t]), triFeature: m.triFeature ? Int32Array.from(tris, (t) => m.triFeature[t]) : m.triFeature, ...(m.triStyle ? { triStyle: Int32Array.from(tris, (t) => m.triStyle[t]) } : {}), edgeSegs: undefined, segEdge: undefined };
}
/** The reference bodies' own triangles (drawing views draw them as phantom lines), or null. */
export function referenceMesh(part, regen) {
  const ref = new Set(referenceIds(part, regen)), m = regen?.mesh, fb = regen?.faceBody, imps = referenceImports(part);
  let out = null;
  if (ref.size && m?.triFace && fb) { out = meshWhere(m, fb, (id) => ref.has(id)); if (!out.indices.length) out = null; }
  for (let i = imps.length - 1; i >= 0; i--) if (imps[i].layer) imps.splice(i, 1);   // MW.1345: a board's copper and mask are the board, not phantom lines
  return imps.length ? addReferenceMeshes(out, imps) : out;   // imported reference bodies (refimport.js) are drawn too
}
/**
 * THE one answer to "which bodies of this part leave the app": reference bodies are out (unless includeReference), and hidden ones
 * when the part says so (exportVisibleOnly). Every export, the print check and print exports, mass, the parts list and the drawing
 * views ask here.
 * → { mesh (what to write), skip: [body ids left out], reference (how many reference bodies left out), hidden, volume (mm³ of what is
 *     kept, or null), bbox (or null), kept: [bodies], none (nothing is left to write),
 *     unsplit (a reference body was built, but this kernel keeps one solid, so nothing could be left out) }
 */
export function exportBodies(part, regen, { includeReference = false, hidden = true, savedView = undefined, only = null } = {}) {   // only (MW.1281): the picked body ids; they win over the hidden rule and nothing else is written   // savedView (MW.1272): a saved view's hidden bodies stay out, in place of the screen's   // hidden: false = reference bodies only (mass, the print check, the parts list, drawings and the files that always held hidden bodies)
  const all = regen?.bodies || [], m = regen?.mesh, fb = regen?.faceBody;
  const split = !!(m?.triFace && fb && fb.length);
  const picked = only?.length && split ? new Set(only) : null;
  const view = hidden && !picked ? exportView(part, savedView) : null;
  const hid = new Set(picked ? all.map((b) => b.id).filter((id) => !picked.has(id)) : view ? all.map((b) => b.id).filter((id) => view.hide.bodies.includes(id)) : hidden ? hiddenIds(part, regen) : []);
  const ref = new Set(includeReference || !split ? [] : referenceIds(part, regen));
  const skip = new Set(split ? [...hid, ...ref] : []);
  const carved = carvedIds(part);   // solids of an import kept apart as reference bodies: never in regen.mesh, so never listed as kept
  const kept = all.filter((b) => !skip.has(b.id) && !carved.has(b.id));
  const apart = referenceImports(part);   // MW.248: a file imported as a reference body is never in regen.mesh: it comes back only with includeReference
  const imps = apart.filter((b) => !b.layer && (!picked || picked.has(b.id))), layers = apart.filter((b) => b.layer && (!picked || picked.has(b.id)));   // MW.1345: a board's shown copper and mask layers always leave with it
  let mesh = !skip.size || !m ? m : meshWhere(m, fb, (id) => !skip.has(id));
  const unsplit = !split && !includeReference && !!m && usesReferenceBodies(part) && Object.keys(part.bodyInfo || {}).some((id) => part.bodyInfo[id].ref === true && !carved.has(id) && regen.results?.get(bodyFeatures(id)[0])?.status === 'ok');
  let volume = regen?.stats?.volume ?? null, bbox = regen?.stats?.bbox ?? null;
  if (skip.size) {
    volume = kept.every((b) => Number.isFinite(b.volume)) ? kept.reduce((a, b) => a + b.volume, 0) : null;
    bbox = kept.length && kept.every((b) => b.bbox) ? { min: [0, 1, 2].map((k) => Math.min(...kept.map((b) => b.bbox.min[k]))), max: [0, 1, 2].map((k) => Math.max(...kept.map((b) => b.bbox.max[k]))) } : null;
  }
  const leftImps = includeReference ? 0 : imps.length;
  if (includeReference && imps.length) {
    mesh = addReferenceMeshes(mesh, imps);
    if (volume !== null) volume += imps.reduce((a, b) => a + b.volume, 0);
    const boxes = [...(bbox ? [bbox] : []), ...imps.map((b) => b.bbox)];
    bbox = { min: [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k]))) };
  }
  if (layers.length) {   // last in the mesh (export-mesh.js threeMfObjects makes each an object of its own)
    mesh = addReferenceMeshes(mesh, layers);
    if (volume !== null) volume += layers.reduce((a, b) => a + b.volume, 0);
    const boxes = [...(bbox ? [bbox] : []), ...layers.map((b) => b.bbox)];
    bbox = { min: [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k]))) };
  }
  return { mesh, skip: [...skip], reference: ref.size + leftImps, hidden: picked ? 0 : hid.size, volume, bbox, kept, none: (skip.size > 0 || leftImps > 0) && (!mesh || !mesh.indices.length), unsplit, extra: (includeReference ? imps.length : 0) + layers.length };
}
/** The rebuild as the writers that take a whole rebuild (STEP, FBX, USD, IFC) should see it: the same object when nothing is left out. */
export function exportRegen(part, regen, opts) {
  const out = exportBodies(part, regen, opts);
  if (!out.skip.length && !out.extra) return regen;
  const P = out.mesh.positions, I = out.mesh.indices;
  let area = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  const stats = regen.stats && { ...regen.stats, volume: out.volume ?? regen.stats.volume, bbox: out.bbox ?? regen.stats.bbox, area, bodies: out.kept.length, tris: I.length / 3 };
  return { ...regen, mesh: out.mesh, stats, bodies: out.kept };
}
/** The mesh an export writes: regen.mesh, or without the bodies exportBodies leaves out. */
export const exportMesh = (part, regen, opts) => exportBodies(part, regen, opts).mesh;

/** The triangles of one body (regen.mesh with regen.faceBody) as { positions, indices } for the STL, 3MF and faceted STEP writers; null when there are none. */
export function bodyMesh(regen, id) {
  const m = regen?.mesh, fb = regen?.faceBody;
  if (!m || !m.triFace || !fb) return null;
  const keep = [];
  for (let t = 0; t < m.triFace.length; t++) if (fb[m.triFace[t]] === id) keep.push(t);
  if (!keep.length) return null;
  const indices = new Uint32Array(keep.length * 3);
  keep.forEach((t, i) => { indices[i * 3] = m.indices[t * 3]; indices[i * 3 + 1] = m.indices[t * 3 + 1]; indices[i * 3 + 2] = m.indices[t * 3 + 2]; });
  return { positions: m.positions, indices };
}

/** Does this part use anything a version-2 reader would refuse? (Its file then says version 3.) */
export const usesBodies = (part) => !!(part.bodyInfo && Object.keys(part.bodyInfo).length) || part.features.some((f) => keepsRemoved(f) || BODY_LABELS[f.type] || ((f.type === 'extrude' || f.type === 'revolve') && (f.op === 'new' || f.op === 'intersect')) || (Array.isArray(f.bodies) && f.bodies.length));

// ---------------------------------------------------------------- arithmetic shared with the tests (kernel-free)

/** Column-major 4×4 of p ↦ c + diag(sx, sy, sz)(p − c). */
export const scaleAbout = (c, sx, sy, sz) => [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, c[0] * (1 - sx), c[1] * (1 - sy), c[2] * (1 - sz), 1];
/** 3×3 rotation (rows) taking unit a to unit b by the smallest turn (Rodrigues); a ≈ −b turns π about `perp`. */
export function minimalRotation(a, b, perp = null) {
  const v = cross(a, b), c = dot(a, b), s = len(v);
  let k, ang;
  if (s < 1e-12) {
    if (c > 0) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    k = perp || (Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
    k = mul(k, 1 / len(k)); ang = Math.PI;
  } else { k = mul(v, 1 / s); ang = Math.atan2(s, c); }
  return axisRotation(k, ang);
}
/** 3×3 rotation (rows) about unit axis k by `ang` radians. */
export function axisRotation(k, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c, [x, y, z] = k;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
}
export const mat3Mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
export const mat3Apply = (A, v) => [dot(A[0], v), dot(A[1], v), dot(A[2], v)];
/** Column-major 4×4 of p ↦ R(p − c) + c + t. */
export function rigid(R, c = [0, 0, 0], t = [0, 0, 0]) {
  const o = add(sub(c, mat3Apply(R, c)), t);
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, o[0], o[1], o[2], 1];
}

// ---------------------------------------------------------------- frames, lines, equal gaps (0.14 MW.183)
/*
 * `R` is what a kernel (or the page, for the preview) answers with:
 *   point(PointRef) → [x, y, z]     edge(EdgeRef) → { type, a, b, axis?: { o, d } }
 *   face(FaceRef) → { type, n, at?, axis?: { o, d } }     dir(DirRef) → { o, d }     fail(words)
 */
const IN_LINE = 1e-6;   // sine of the smallest angle two picks may make and still fix a frame
/** A right-handed frame from an origin, a direction for x and a direction on the xy side; null when they are in line or of no length. */
export function frameFromVectors(o, xv, yv) {
  const lx = len(xv), ly = len(yv);
  if (!(lx > 1e-9) || !(ly > 1e-9)) return null;
  const x = mul(xv, 1 / lx), v = mul(yv, 1 / ly), z0 = cross(x, v), s = len(z0);
  if (!(s > IN_LINE)) return null;
  const z = mul(z0, 1 / s);
  return { o: [...o], x, y: cross(z, x), z };
}
/** The frame a FrameRef means now. */
export function frameOf(ref, R) {
  const bad = (key) => R.fail(t(key));
  const straight = (r) => { const e = R.edge(r); if (e.type !== 'line') bad('model.bodies.frame.straight'); return e; };
  if (ref.kind === 'corner') {
    const a = straight(ref.x), b = straight(ref.y);
    const tol = 1e-6 * Math.max(1, len(sub(a.b, a.a)), len(sub(b.b, b.a)));
    for (const [o, far] of [[a.a, a.b], [a.b, a.a]]) for (const [q, far2] of [[b.a, b.b], [b.b, b.a]]) {
      if (len(sub(o, q)) > tol) continue;
      return frameFromVectors(o, sub(far, o), sub(far2, o)) || bad('model.bodies.frame.in_line');
    }
    return bad('model.bodies.frame.no_corner');
  }
  if (ref.kind === 'face') {
    const fc = R.face(ref.face), e = straight(ref.edge);
    if (fc.type !== 'plane' || !fc.n) bad('model.bodies.frame.flat');
    const o = ref.end === 1 ? e.b : e.a, far = ref.end === 1 ? e.a : e.b, n = mul(fc.n, 1 / len(fc.n));
    const along = sub(far, o), x = sub(along, mul(n, dot(along, n)));   // the edge laid flat in the face
    if (!(len(x) > IN_LINE * Math.max(1e-9, len(along)))) bad('model.bodies.frame.in_line');
    return frameFromVectors(o, x, cross(n, x)) || bad('model.bodies.frame.in_line');
  }
  const o = R.point(ref.origin), px = R.point(ref.x), pxy = R.point(ref.xy);
  return frameFromVectors(o, sub(px, o), sub(pxy, o)) || bad('model.bodies.frame.in_line');
}
/** The columns of a frame as a 3×3 rotation (rows): frame coordinates → world. */
const frameRotation = (F) => [[F.x[0], F.y[0], F.z[0]], [F.x[1], F.y[1], F.z[1]], [F.x[2], F.y[2], F.z[2]]];
const transpose = (M) => [0, 1, 2].map((i) => [M[0][i], M[1][i], M[2][i]]);
const DEG = Math.PI / 180;
/** target · offset · turn · inverse(source), column-major 4×4; turn = degrees about the target's x, then y, then z. */
export function frameMatrix(from, to, offset = [0, 0, 0], turn = [0, 0, 0]) {
  // whole quarter turns come out exact (no 6e-17 in a box that was square to the axes)
  const rot = (k, deg) => axisRotation(k, deg * DEG).map((r) => r.map((v) => (Math.abs(v - Math.round(v)) < 1e-15 ? Math.round(v) : v)));
  const T = mat3Mul(rot([0, 0, 1], turn[2]), mat3Mul(rot([0, 1, 0], turn[1]), rot([1, 0, 0], turn[0])));
  const To = frameRotation(to);
  const M = mat3Mul(To, mat3Mul(T, transpose(frameRotation(from))));
  return rigid(M, from.o, add(sub(to.o, from.o), mat3Apply(To, offset)));
}
/** A frames move: both frames and its matrix. */
export function frameMove(f, R) {
  if (!f.fromFrame || !f.toFrame) R.fail(t('model.bodies.frame.pick_both'));
  const from = frameOf(f.fromFrame, R), to = frameOf(f.toFrame, R);
  return { from, to, M: frameMatrix(from, to, [f.ox || 0, f.oy || 0, f.oz || 0], [f.rx || 0, f.ry || 0, f.rz || 0]) };
}
/** The line a LineRef means now: { o (a point on it), d (unit) }. */
export function lineOf(ref, R) {
  const unit = (v) => { const l = len(v); if (!(l > 1e-9)) R.fail(t('model.bodies.line.no_length')); return mul(v, 1 / l); };
  if (ref.kind === 'edge') {
    const e = R.edge(ref.edge);
    if (e.type === 'line') return { o: mul(add(e.a, e.b), 0.5), d: unit(sub(e.b, e.a)) };
    if (e.type === 'circle' && e.axis) return { o: [...e.axis.o], d: unit(e.axis.d) };
    return R.fail(t('model.bodies.line.curve'));
  }
  if (ref.kind === 'round') {
    const fc = R.face(ref.face);
    if ((fc.type !== 'cylinder' && fc.type !== 'cone') || !fc.axis) R.fail(t('model.bodies.line.face'));
    return { o: [...fc.axis.o], d: unit(fc.axis.d) };
  }
  const a = R.dir(ref);
  return { o: [...a.o], d: unit(a.d) };
}
/**
 * Line a onto line b: the smallest turn that makes them parallel (the other way round with flip), then across until they are one.
 * `about` (the middle of the moved bodies) put on line a is where it turns, so the bodies keep their place along the line.
 */
export function lineMatrix(a, b, flip = false, about = null) {
  const o = about ? add(a.o, mul(a.d, dot(sub(about, a.o), a.d))) : a.o;
  const want = (dot(a.d, b.d) < 0) !== !!flip ? mul(b.d, -1) : b.d;
  const Rm = minimalRotation(a.d, want);
  const w = sub(b.o, o);
  return rigid(Rm, o, sub(w, mul(b.d, dot(w, b.d))));
}
/** Face onto face: a, b = { o, n, center }. flip false = touching (normals opposite), true = flush (the same way); gap along b's normal. */
export function faceMatrix(a, b, flip, gap = 0) {
  const n = mul(b.n, 1 / len(b.n)), an = mul(a.n, 1 / len(a.n));
  const Rm = minimalRotation(an, flip ? n : mul(n, -1), (() => { const p = cross(an, Math.abs(an[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]); return mul(p, 1 / len(p)); })());
  const c = a.center || a.o;
  return rigid(Rm, c, mul(n, dot(sub(b.o, c), n) + gap));
}
/**
 * 0.14 MW.555: a straight edge laid onto a flat face or plane. e = { a, b } (the edge now), p = { o, n } (the plane).
 * The body turns about the edge's middle by the smallest angle that makes the edge parallel to the plane (none when it already is),
 * then moves along the normal only, so the edge lies in the plane, `gap` mm off it on the side it was on (the normal's side when it was in it).
 * → column-major 4×4; fails in words for an edge with no length or one square to the plane (it has no smallest turn).
 */
export function edgeOntoPlane(e, p, gap, R) {
  const v = sub(e.b, e.a), lv = len(v), ln = len(p.n);
  if (!(lv > 1e-9)) R.fail(t('model.bodies.line.no_length'));
  if (!(ln > 1e-12)) R.fail(t('model.bodies.edgeface.no_plane'));
  const d = mul(v, 1 / lv), n = mul(p.n, 1 / ln), s = dot(d, n);
  if (Math.abs(s) > 1 - 1e-9) R.fail(t('model.bodies.edgeface.square'));
  const m = mul(add(e.a, e.b), 0.5);
  const Rm = Math.abs(s) < 1e-12 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : minimalRotation(d, mul(sub(d, mul(n, s)), 1 / len(sub(d, mul(n, s)))));
  const h = dot(sub(m, p.o), n), side = h < -1e-9 ? -1 : 1;
  return rigid(Rm, m, mul(n, side * (gap || 0) - h));
}
/**
 * 0.14 MW.555: the size a SizeRef means now → { kind: 'edge'|'diam'|'dist', v (mm), d (unit direction, or null for a diameter), names (the face names it is made of) }.
 * R answers like the other refs: R.edge(ref) { type, a, b }, R.face(ref) { type, n, at, o, r }, R.fail(words).
 */
export function sizeOf(sp, R) {
  if (!sp) R.fail(t('model.bodies.match.pick_both'));
  if (sp.edge) {
    const e = R.edge(sp.edge);
    if (e.type !== 'line') R.fail(t('model.bodies.match.straight'));
    const v = sub(e.b, e.a), l = len(v);
    if (!(l > 1e-9)) R.fail(t('model.bodies.line.no_length'));
    return { kind: 'edge', v: l, d: mul(v, 1 / l), names: [...sp.edge.faces] };
  }
  if (sp.face) {
    const fc = R.face(sp.face);
    if (fc.type !== 'cylinder' || !(fc.r > 0)) R.fail(t('model.bodies.match.round'));
    return { kind: 'diam', v: 2 * fc.r, d: null, names: [sp.face.name] };
  }
  if (Array.isArray(sp.faces) && sp.faces.length === 2) {
    const [p, q] = sp.faces.map((x) => R.face(x));
    if (p.type !== 'plane' || q.type !== 'plane' || !p.n || !q.n) R.fail(t('model.bodies.match.flat'));
    const n = mul(p.n, 1 / len(p.n)), m = mul(q.n, 1 / len(q.n));
    if (len(cross(n, m)) > 1e-6) R.fail(t('model.bodies.match.parallel'));
    const o = (x) => x.at || x.o;
    const v = Math.abs(dot(sub(o(q), o(p)), n));
    if (!(v > 1e-9)) R.fail(t('model.bodies.match.no_gap'));
    return { kind: 'dist', v, d: n, names: sp.faces.map((x) => x.name) };
  }
  return R.fail(t('model.bodies.match.pick_both'));
}
/**
 * 0.14 MW.555: Match size → { s: [sx, sy, sz], from, to, fixed: { n, o } | null }. `own` = the ids of the scaled bodies; R.bodyOf(faceName) = the body a face
 * belongs to (or null). The size picked on the scaled bodies is made equal to the size picked on another body; refused in words when the other size
 * is on the scaled body itself (the two would depend on each other), the two are not the same kind, a diameter is asked Along one direction (an ellipse),
 * the direction is not along X, Y or Z, or the factor is not above zero.
 */
export function matchScale(f, R, own) {
  const m = f.match;
  if (!m || !m.a || !m.b) R.fail(t('model.bodies.match.pick_both'));
  const a = sizeOf(m.a, R), b = sizeOf(m.b, R);
  if (a.kind !== b.kind) R.fail(t('model.bodies.match.kinds'));
  for (const n of a.names) { const id = R.bodyOf(n); if (!id || !own.includes(id)) R.fail(t('model.bodies.match.own')); }
  for (const n of b.names) { const id = R.bodyOf(n); if (id && own.includes(id)) R.fail(t('model.bodies.match.loop')); }
  if (m.along && a.kind === 'diam') R.fail(t('model.bodies.match.diam_even'));
  const k = b.v / a.v;
  if (!(k > 0) || !Number.isFinite(k)) R.fail(t('model.brep_bodies.scale.factor_positive'));
  let s = [k, k, k];
  if (m.along) {
    const i = [0, 1, 2].find((j) => Math.abs(a.d[j]) > 1 - 1e-9);
    if (i === undefined) R.fail(t('model.bodies.match.axis'));
    s = [1, 1, 1]; s[i] = k;
  }
  let fixed = null;
  if (f.fixed) {
    const fc = R.face(f.fixed);
    if (fc.type !== 'plane' || !fc.n) R.fail(t('model.bodies.match.fixed_flat'));
    fixed = { n: mul(fc.n, 1 / len(fc.n)), o: fc.at || fc.o };
  }
  return { s, from: a.v, to: b.v, fixed };
}
/** 0.14 MW.555: the centre a scale turns about: c itself, or c laid onto the fixed face's plane (that plane stays where it is). */
export const scaleCentre = (c, fixed) => (fixed ? sub(c, mul(fixed.n, dot(sub(c, fixed.o), fixed.n))) : c);
/**
 * Equal gaps: items [{ id, lo, hi }] are the bodies' extents along the direction. The first and last (by their middles) stay;
 * → { gap (negative = they overlap by that much), shifts: { id: distance along the direction } }.
 */
export function spaceShifts(items) {
  const s = [...items].sort((a, b) => (a.lo + a.hi) - (b.lo + b.hi) || a.lo - b.lo);
  const first = s[0], last = s[s.length - 1], mid = s.slice(1, -1);
  const gap = (last.lo - first.hi - mid.reduce((n, x) => n + (x.hi - x.lo), 0)) / (s.length - 1);
  const shifts = { [first.id]: 0, [last.id]: 0 };
  let at = first.hi;
  for (const x of mid) { shifts[x.id] = at + gap - x.lo; at += gap + (x.hi - x.lo); }
  return { gap, shifts };
}
/** The turn that carries direction d onto +X (a box measured after it gives the extent along d), column-major 4×4. */
export const alongX = (d) => rigid(minimalRotation(mul(d, 1 / len(d)), [1, 0, 0]));
/** The inverse of a rigid column-major 4×4 applied to a point (the page maps a click on a moved body back to where it started). */
export const unmove = (M, p) => { const q = [p[0] - M[12], p[1] - M[13], p[2] - M[14]]; return [M[0] * q[0] + M[1] * q[1] + M[2] * q[2], M[4] * q[0] + M[5] * q[1] + M[6] * q[2], M[8] * q[0] + M[9] * q[1] + M[10] * q[2]]; };

/** 0.14 MW.183: a Move body an older reader would refuse or, worse, build without its gap or its lines (the file then says so). */
/** 0.16 MW.1327: an older PartCraft refuses a snap mark, and would not slide an Align to its To point. */
/** 0.16 MW.1498: a Move body dragged by the body keeps its free move apart from what its mode says: `offset`, added after it (translate writes
 *  dx, dy, dz instead; Space evenly has none). → the column-major 4 x 4 with it. */
export function withOffset(f, M4) {
  if (!f.offset || f.mode === 'translate' || f.mode === 'space') return M4;
  const out = [...M4];
  for (let k = 0; k < 3; k++) out[12 + k] += f.offset[k];
  return out;
}
export const usesMoveOffset = (part) => part.features.some((f) => f.type === 'movebody' && !!f.offset);   // an older PartCraft would drop it and leave the body where it was
export const usesSnapMarks = (part) => part.features.some((f) => (f.type === 'movebody' && f.slide === true) || [f.from, f.to].some((r) => r?.kind === 'mark'));
export const usesPathLength = (part) => part.features.some((f) => f.type === 'pathpattern' && f.spacing === 'length');   // 0.14 MW.544: an older PartCraft would spread the copies to the end of the path
export const usesPathChord = (part) => part.features.some((f) => f.type === 'pathpattern' && f.spacing === 'chord');   // MW.1020: an older PartCraft refuses the word
export const usesMoveFrames = (part) => part.features.some((f) => (f.type === 'scalebody' && !!f.match) || f.type === 'movebody' && (f.mode === 'frames' || f.mode === 'space' || f.align !== undefined || !!f.gap || !!f.fromFrame || !!f.toFrame || !!f.lines));

/**
 * MW.1020: stations spaced by the STRAIGHT distance d between neighboring copies' points (`pointAt(s)` → [x, y, z] at arc length
 * s). Each next station is the first arc length past the last one where the straight distance to the last point reaches d:
 * march in steps of L / 2000 (so a tight loop is not jumped over), then bisect to 1e-9 of L. `walked` counts arc length from
 * the seed, so a closed path refuses a copy that would pass the first.
 */
function chordStations({ L, s0, closed, count, d, dir, room, pointAt }) {
  if (!(d > 0) || !Number.isFinite(d)) return { error: t('model.bodies.path.chord_zero') };
  const at = (w) => { let s = s0 + dir * w; if (closed) s = ((s % L) + L) % L; else s = Math.max(0, Math.min(L, s)); return s; };
  const dist = (p, w) => { const q = pointAt(at(w)); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); };
  const step = L / 2000, tol = 1e-9 * Math.max(1, L), reach = d - 1e-9 * Math.max(1, d), out = [s0];
  let walked = 0;
  while (out.length < count) {
    const p = pointAt(at(walked));
    let lo = walked, hi = null;
    while (lo < room - tol) {
      const w = Math.min(room, lo + step);
      if (dist(p, w) >= reach) { hi = w; break; }
      lo = w;
    }
    if (hi !== null) for (let k = 0; k < 60 && hi - lo > tol; k++) { const m = (lo + hi) / 2; if (dist(p, m) >= d) hi = m; else lo = m; }
    // on a closed path a copy that comes all the way round would sit on the first one, or pass it
    if (hi === null && !closed && d * (count - 1) > room * (1 + 1e-9)) return { error: t('model.bodies.path.too_short', { count, d: +d.toFixed(6), need: +(d * (count - 1)).toFixed(6), left: +room.toFixed(6) }) };
    if (hi === null || (closed && hi >= L - tol)) {
      return { error: closed ? t('model.bodies.path.chord_round', { count, d: +d.toFixed(6), fit: out.length }) : t('model.bodies.path.chord_short', { count, d: +d.toFixed(6), left: +room.toFixed(6), fit: out.length }) };
    }
    walked = hi;
    out.push(at(walked));
  }
  return out;
}

/**
 * Where the instances of a path pattern sit, along a path of total length L, the seed's own spot at arc length s0.
 * → [arc lengths] (instance 0 = the seed), or { error } in words. Closed paths wrap; equal spacing on an open path
 * spreads the count from the seed to the end it points at, on a closed one round the whole loop.
 */
export function pathStations({ L, s0, closed, count, spacing, d, reverse, pointAt }) {
  const dir = reverse ? -1 : 1;
  const room = closed ? L : dir > 0 ? L - s0 : s0;
  if (count < 2) return spacing === 'length' ? { error: t('model.bodies.path.length_count') } : [s0];
  if (spacing === 'chord') return chordStations({ L, s0, closed, count, d, dir, room, pointAt });
  let step;
  if (spacing === 'equal') {
    if (!closed && room <= 1e-9 * Math.max(1, L)) return { error: dir > 0 ? t('model.bodies.path.seed_at_end') : t('model.bodies.path.seed_at_start') };
    step = closed ? L / count : room / (count - 1);
  } else if (spacing === 'length') {
    // 0.14 MW.544: the last copy sits d along the path from the seed; the copies between are spread evenly (step = d / (count - 1))
    if (!(d > 0) || !Number.isFinite(d)) return { error: t('model.bodies.path.length_zero') };
    const tol = 1e-9 * Math.max(1, L);
    if (closed) { if (d > L + tol) return { error: t('model.bodies.path.length_long', { d: +d.toFixed(6), L: +L.toFixed(6) }) }; if (d >= L - tol) return { error: t('model.bodies.path.length_round', { L: +L.toFixed(6) }) }; }
    else if (d > room + tol) return { error: room < L - tol ? t('model.bodies.path.length_long_left', { d: +d.toFixed(6), L: +L.toFixed(6), left: +room.toFixed(6) }) : t('model.bodies.path.length_long', { d: +d.toFixed(6), L: +L.toFixed(6) }) };
    step = d / (count - 1);
  } else {
    step = d;
    if (!closed && step * (count - 1) > room * (1 + 1e-9) + 1e-9) return { error: t('model.bodies.path.too_short', { count, d: +d.toFixed(6), need: +(step * (count - 1)).toFixed(6), left: +room.toFixed(6) }) };
  }
  const out = [];
  for (let i = 0; i < count; i++) { let s = s0 + dir * step * i; if (closed) s = ((s % L) + L) % L; out.push(s); }
  return out;
}
