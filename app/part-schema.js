/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-schema.js — the part file and the assembly file described as JSON Schema (draft 2020-12), and a small checker (DOM-free).
 *
 * The file version, the step kinds, the relation kinds and the number fields come from the code's own tables (part.js,
 * sketch.js, params-part.js, assembly.js), so a new one is in the schema without a line here; the rest is written by hand
 * after what readPart and readAssembly read. Neither reader refuses a key it does not know, so no object forbids one.
 * A step's fields are typed from the defaults the app gives a new step of its kind.
 *
 * check() knows exactly the keywords the schema uses: type, properties, required, additionalProperties, items, enum, const,
 * oneOf, minimum, maximum, pattern. Its messages name the place; the words are in lang/en.json (schema.err.*).
 */
import { FORMAT, VERSION, FEATURE_LABELS, addFeature, newPart } from './part.js';
import { CONSTRAINTS } from './sketch.js';
import { PARAM_FIELDS } from './params-part.js';
import { FORMAT as ASM_FORMAT, VERSION as ASM_VERSION, JOINT_TYPES } from './assembly.js';
import { t } from './i18n.js';

export const DRAFT = 'https://json-schema.org/draft/2020-12/schema';
export const PART_SCHEMA_FILE = 'partcraft-part.schema.json';
export const ASSEMBLY_SCHEMA_FILE = 'partcraft-assembly.schema.json';
export const ENTITY_KINDS = ['point', 'line', 'circle', 'arc', 'spline', 'ellipse', 'conic'];
/** The step kinds readPart accepts. */
export const stepKinds = () => Object.keys(FEATURE_LABELS);

const num = { type: 'number' };
const int = { type: 'integer' };
const str = { type: 'string' };
const bool = { type: 'boolean' };
const obj = { type: 'object' };
const arr = { type: 'array' };
const len = { type: 'number', minimum: 1e-6, maximum: 1e6 };
const vec3 = { type: 'array', items: num };
const oneOfStr = (...v) => ({ type: 'string', enum: v });
const record = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const list = (items) => ({ type: 'array', items });
const map = (values) => ({ type: 'object', additionalProperties: values });

const featureId = { type: 'string', pattern: '^f[0-9]{1,16}$' };
const plane = record({ kind: oneOfStr('base', 'ref', 'face', 'fixed', 'round'), name: str, feature: featureId, face: {}, entity: str, o: vec3, n: vec3, x: vec3, angle: num, shift: num, flip: bool }, ['kind']);

// ---------------------------------------------------------------- sketches
const pid = str;
const entity = (type, properties, required) => record({ id: str, type: { const: type }, construction: bool, ...properties }, ['id', 'type', ...required]);
const sketch = () => record({
  seq: int,
  entities: list({ oneOf: [
    entity('point', { x: num, y: num, spot: str }, ['x', 'y']),
    entity('line', { p1: pid, p2: pid, endless: bool }, ['p1', 'p2']),
    entity('circle', { c: pid, r: num }, ['c', 'r']),
    entity('arc', { c: pid, s: pid, e: pid }, ['c', 's', 'e']),
    entity('spline', { kind: oneOfStr('fit', 'control'), pts: list(pid), closed: bool, a0: num, a1: num, deg: int, w: list(num), knots: arr, blend: obj }, ['kind', 'pts']),
    entity('ellipse', { c: pid, m: pid, r: num, s: pid, e: pid }, ['c', 'm', 'r']),
    entity('conic', { p0: pid, a: pid, p1: pid, rho: num }, ['p0', 'a', 'p1', 'rho']),
  ] }),
  constraints: list(record({ id: str, type: { type: 'string', enum: Object.keys(CONSTRAINTS) }, refs: list(str), value: {}, driven: bool, sign: { enum: [1, -1] }, side: list(str), at: list(num), off: list(num), of: str }, ['id', 'type', 'refs'])),
  texts: arr, patterns: arr, blocks: arr, comb: obj, names: map(str),
}, ['entities', 'constraints']);

// ---------------------------------------------------------------- steps
/** The schema type of a default value. A null default says nothing about what a set value looks like. */
const typeOf = (v) => (v === null || v === undefined ? {} : Array.isArray(v) ? arr : typeof v === 'number' ? num : typeof v === 'boolean' ? bool : typeof v === 'string' ? str : obj);

/** The defaults a new step of this kind gets (part.js addFeature), without id, type and name. */
export function stepDefaults(kind) {
  const { id, type, name, ...rest } = addFeature(newPart(), kind, {});
  return rest;
}

// what readPart insists on, or what one kind holds beyond its defaults
const MORE = {
  sketch: { props: () => ({ plane, sketch: sketch(), place: obj, color: str, nopick: bool, hidden: bool }), required: ['plane', 'sketch'] },
  sketch3d: { props: () => ({ sketch3d: record({ points: arr, lines: arr, constraints: arr }, ['points', 'lines', 'constraints']) }), required: ['sketch3d'] },
  extrude: { props: () => ({ sketch: featureId, op: oneOfStr('add', 'cut', 'intersect', 'new'), end: oneOfStr('blind', 'mid', 'through', 'upto', 'next', 'vertex', 'offset'), depth: len }), required: ['sketch', 'op', 'end', 'depth'] },
  revolve: { props: () => ({ sketch: featureId, op: oneOfStr('add', 'cut', 'intersect', 'new'), angle: { type: 'number', minimum: 0.001, maximum: 360 }, axis: { type: ['object', 'string', 'null'] } }), required: ['sketch', 'op', 'angle'] },
  hole: { props: () => ({ sketch: featureId, kind: oneOfStr('simple', 'cbore', 'csink'), d: len, depth: len, cboreD: len, cboreDepth: len }), required: ['sketch', 'kind', 'd', 'depth', 'cboreD', 'cboreDepth'] },
  lpattern: { props: () => ({ seeds: list(featureId), count: { type: 'integer', minimum: 1, maximum: 1000 }, spacing: num, dir: obj }), required: ['seeds', 'dir', 'count', 'spacing'] },
  cpattern: { props: () => ({ seeds: list(featureId), count: { type: 'integer', minimum: 1, maximum: 1000 }, angle: { type: 'number', minimum: 0.001, maximum: 360 }, axis: obj }), required: ['seeds', 'axis', 'count', 'angle'] },
  pointpattern: { props: () => ({ seeds: list(featureId), sketch: { type: ['string', 'null'] } }), required: ['seeds'] },
  mirror: { props: () => ({ seeds: { type: ['array', 'string'] }, plane }), required: ['seeds', 'plane'] },
  fillet: { props: () => ({ edges: list(record({ faces: list(str), at: vec3 }, ['faces'])), r: { type: 'number', minimum: 1e-6, maximum: 1e5 } }), required: ['edges', 'r'] },
  chamfer: { props: () => ({ edges: list(record({ faces: list(str), at: vec3 }, ['faces'])), d: { type: 'number', minimum: 1e-6, maximum: 1e5 } }), required: ['edges', 'd'] },
  shell: { props: () => ({ faces: list(record({ name: str, at: vec3 }, ['name'])), t: { type: 'number', minimum: 1e-6, maximum: 1e5 } }), required: ['faces', 't'] },
  import: { props: () => ({ file: str, step: str, up: oneOfStr('y', 'z'), mesh: obj }) },
};

// every other key the reader takes, by family of kinds (one `case` group of readPart; a key may apply to some kinds or modes of
// its family only). test-MW.1809-schema.mjs compares this with the reader's source, so a new field has to be added here
const READ_ALSO = [
  ['sketch', 'color hidden nopick place plane sketch'],
  ['sketch3d', 'sketch3d'],
  ['extrude', 'all along angle angle2 axis bend binormal body by byLength capped centerline chain clearFrom closed cornerCut cornerU cornerV corners csinkAngle csinkD d d2 d3 depth depth2 depthSq dir edge edge2 edges end endCond face faces fit flip frame full gap grip guide helix holes keepRemoved kind match mode moves neutral nutAF nutDepth nutSink nutSlot nutThin o offset op orient p path planes points printShape profileAt profileTurn pull r2 railTol rails regions reverse roofTip roundUpTo ruled scale screw sections shank sides size sketch spot start startCond startFace startOffset taper taper2 taperEdges thin threadDepth three tool toward turn twist two typed upto vertex w wall'],
  ['revolve', 'angle axis end keepRemoved op reverse start startFace startOffset thin upto vertex'],
  ['hole', 'all along angle angle2 axis bend binormal body by byLength capped cboreD cboreDepth centerline chain clearFrom clearance closed cornerCut cornerU cornerV corners csinkAngle csinkD d d2 d3 depth depth2 depthSq dir edge edge2 edges endCond face faces far farAngle farD farDepth fit flip followClearance followHole frame full gap grip guide helix holeGap holes kind match mode modelled moves neutral nutAF nutDepth nutSink nutSlot nutThin o offset op orient p path planes points printShape profileAt profileTurn pull r2 railTol rails regions reverse roofTip roundUpTo ruled scale screw sections shank sides size sketch spot start startCond startFace startOffset taper taper2 taperEdges thin threadDepth three through tool toward turn twist two typed upto vertex w wall'],
  ['lpattern', 'align along alongD alongShape alongTurn angle axis back bodies body bounds byPoints clearance connD connL connector copy count count2 d depth dir dir2 draft draftAt dx dy dz edge face faces fixed flare flareFill flip from fromFrame gap height join keep keepInside keepRemoved keepTarget layerDir layerDirOwn layerSpacing layers leg lines margin match mode moved off offset op opts order orient passes path perFace picked picks pieces pitch planes plug plugDepth point process projShape projSketch projections reverse s seam seamInset seamInto seamShow seamWidth seeds shape shared side sides sketch skip slide spacing spacing2 spacingIs spotBy spotCount spotDiameter spotInset spotPitch spots steps stitch stitchLength stitchPitch stitchSides studDiameter studLength studSketch surface surfaces sx sy sz t tackLength tacks target targets to toFrame tool tools uniform wall whole width'],
  ['cpattern', 'align along alongD alongShape alongTurn angle axis back bodies body bounds byPoints clearance connD connL connector copy count d depth dir draft draftAt dx dy dz edge face faces fixed flare flareFill flip from fromFrame gap height join keep keepInside keepRemoved keepTarget layerDir layerDirOwn layerSpacing layers leg lines margin match mode moved off offset op opts order orient passes path perFace picked picks pieces pitch planes plug plugDepth point process projShape projSketch projections reverse ringCount ringSpacing rings s seam seamInset seamInto seamShow seamWidth seeds shape shared side sides sketch skip slide spacing spotBy spotCount spotDiameter spotInset spotPitch spots steps stitch stitchLength stitchPitch stitchSides studDiameter studLength studSketch surface surfaces sx sy sz t tackLength tacks target targets to toFrame tool tools uniform wall whole width'],
  ['pointpattern', 'centers moved seeds sketch skip values'],
  ['mirror', 'faces plane seeds whole'],
  ['fillet chamfer', 'all along angle angle2 asSaved axis bend binormal body by byLength capped centerline chain clearFrom closed cornerCut cornerU cornerV corners csinkAngle csinkD d d2 d3 depth depth2 depthSq dir edge edge2 edgeRule edges endCond face faces fit flip frame full gap grip guide helix holes keep kind match mode moves neutral nutAF nutDepth nutSink nutSlot nutThin o offset op orient p path planes points printShape profileAt profileTurn pull r2 railTol rails regions rho roofTip room roundUpTo ruled run scale screw section sections shank sides size sketch spot start startCond startFace startOffset swap taper taper2 taperEdges thin threadDepth three tool toward turn twist two typed upto vertex w wall weight'],
  ['form formfill patch surfloft stitch thicken offsetsurf extendsurf trimsurf gordon', 'at cage cont d edges fids follow hold inner keep level mode on op rim sheet sheets side sides sig sketches solid start t tangent tol tool want'],
  ['plane axis point sweep pipe loft draft toolgroove', 'all along angle angle2 axis bend binormal body by byLength capped centerline chain clearFrom closed cornerCut cornerU cornerV corners csinkAngle csinkD d d2 d3 depth depth2 depthSq dir edge edge2 edges endCond face faces fit flip frame full gap grip guide helix holes kind match mode moves neutral nutAF nutDepth nutSink nutSlot nutThin o offset op orient p path planes points printShape profileAt profileTurn pull r2 railTol rails regions roofTip roundUpTo ruled scale screw sections shank sides size sketch spot start startCond startFace startOffset taper taper2 taperEdges thin threadDepth three tool toward turn twist two typed upto vertex w wall'],
  ['combine movebody scalebody pathpattern split separate offsetbody removebody envelope cells web panels slidepocket boundaryfill weld', 'align along alongD alongShape alongTurn angle axis back bodies body byPoints clearance connD connL connector copy count d depth dir draft draftAt dx dy dz edge face fixed flare flareFill flip from fromFrame gap height join keep keepInside keepRemoved keepTarget leg lines margin match mode moved off offset op opts order orient passes path perFace picked picks pieces pitch planes plug plugDepth point process projShape projSketch projections reverse s seam seamInset seamInto seamShow seamWidth seeds shape shared side sides sketch skip slide spacing spotBy spotCount spotDiameter spotInset spotPitch spots steps stitch stitchLength stitchPitch stitchSides studDiameter studLength studSketch surface surfaces sx sy sz t tackLength tacks target targets to toFrame tool tools uniform wall width'],
  ['sheetbase sheetflange sheetloft sheetcontour sheetroll sheetmiter sheethem sheetjog sheetbend sheetcorner sheetconvert sheetflatcut sheetprojcut sheetrip sheetseam sheetjoin sheetform sheetgusset', 'a across angle axis b bend bendOrder bendR bends bump corner count depth diameter edge edges face flanges flip flipB form from gap height hem k lean length loops offset offsets open outline output ownBa ownK piece place profile punch r radius reach relief reliefWidth reverse rip round rule seam segments shape size sketch spacing startA startB style swap t tabWidth table tabs through tol top unfold unroll unrollL unrollR upOffset upTo width'],
  ['member', 'anchor caps clear conn corner corners gap gussets jointPlates op own panels plates rotate runs section segs solid'],
  ['addonfeature', 'addon addonName by fail inputs kind label out refs script sketch stamp v'],
  ['rib', 'draft draftAt flip join side sketch t'],
  ['thread', 'chamfer clearance cls cone depth faces flip flipFlank followClearance form groove hand length modelled pitch relief size starts toClass'],
  ['helix coil', 'angle axis blendTurns by closedTurns endEnd hand height helix op pitch profile radius sketch start startEnd taper turns wire'],
  ['cornerrelief', 'clearance dia faces from side style'],
  ['cellgrid', 'angle at depth edge end faces layout margin onWall perRow pitch rowCount rowPitch shape sheet side size sketch slotLength wall'],
  ['kerfbend', 'across bendAngle edge faces flip gap kerf kind length radius rowSpacing sizeBy skin slotKerf slotLength start'],
  ['tabslot', 'count faces gap layout length margin relief spacing style'],
  ['lipgroove', 'chamfer faces gap height mode side taper width'],
  ['cutter', 'bridges edge edgeHeight height rim rimThick side wall'],
  ['boxlid', 'angle at clearance depth faces floor gap height latch length lidHole mode mountD mountDepth mountH mountHole mountHoleD mounts plane postD postDepth postHole postHoleD postScrew posts radius seal sealKind stack style tether thick wall width'],
  ['gear', 'angle at backlash below bore bore2 boreClear boreShape boreTurn depth flat form hand helix kind mate mating member module offset op outer pair plane pressure rake reverse rim roll rootR shaft spiral splineRoot splines starts teeth throat tipLand width wormDia'],
  ['hardware', 'adA adASides adB adBSides adSizes adTurn air allow angle arm armAt at ball balls bar base baseStyle baseT bed bedD bedW beltForm beltTeeth bend bevel boardHoles boardT bore boreDepth boreTurn bossD bottom boxShape bumper cable catch cbore cboreD cboreDepth cell cellTurn cellWall centre chamfer clampStyle clearance collar columns corner cornerU cornerV corners count cover coverLayers coverT curveR dbShow depth drStop draft drive driveFit earLen edge edgeS endCover endLen endScrew ends entry faceAxis facePlane facing fanPitch fillet first fitting flange flangeT flankR flat flatSide fluteD flutes fold followClearance foot footScrew frame front frontStyle gap grille grip gripLen gripOn groove guard gusset gussetSize gussetT headroom height hole holeD holeEdge holeMode holeShape holes holesA holesB hook hookShape hubLen hubOd joinFor joinStyle kind knuckle knuckles labelOn layer lead legA legB legs length lid links lip lobes lock lower magnetD magnetH margin mateTeeth metalGap mode mount mouth notch nozzle od op openD opening openings overhang path pathLid pegStyle pegTilt piece pieceLen pieces pin pipe pipe2 pitch places plane plateH play pocketShape pocketTurn pointH pointW printedPad profile proud pull race radius rails reach relief ret reverse rib ribAngle ribDraft ribH ribL ribT ribs ridge rim root rows run screw screwHoles screwSpacing screws seam setD setH setScrew shaft shape side sink size skin skirt skirtH slot slotH slotW slots snap spArms spBends spBore spCamber spCurve spEnd spEye spForm spGap spHole spHub spLength spMinGap spOuter spPitch spRing spSpan spStrip spTab spTabW spTurns spacing spacingUp splines squares standoff standoffT strip stripW stud studH tagD tagShape tagSize tagT teeth thick tip tipH tipR tongue toothForm toothH toothW trFor trNotch trRim trRimAt trShow wall wallAt wallDir wellD wellH width wireD zipStyle'],
  ['knurl', 'chamfer depth faces helix pitch style'],
  ['edgeprofile', 'bit depth edges flip outward'],
  ['outlines', 'op sketches'],
  ['dome', 'crown faces height shape'],
  ['plainthread', 'core d k len o r reach side'],
  ['reblend', 'faces kind size'],
  ['resizehole', 'diameter faces moveU moveV'],
  ['splitface', 'faces sketch tool'],
  ['moveface', 'angle axis copy curved dir distance faces turn x y z'],
  ['offsetface mergefaces', 'all distance faces to'],
  ['scaleface', 'about dir end faces factor factor2 inner mode'],
  ['deform', 'amount bodies by curve dir fineness fit hi kind lo radius symmetric turn'],
  ['braille', 'angle at cells grade page plane plate text'],
  ['qrcode', 'angle at depth ecc lines nozzle op plane quiet size text'],
  ['emboss', 'angle centre chain depth faces fillColor method mirrored mode shift spot trim way'],
  ['shape', 'angle at base centred form frame kind op plane reverse roundEnds'],
  ['heal', 'body close flip join loose report sliver'],
  ['defeature', 'bosses chamfers faces fillets find holes limit'],
  ['shell', 'faceRule faces outward t walls'],
  ['import', 'docText faceNames fcol file fixed healExact layer layerBoard layerColor layerCu layerHidden layerMask link lk lref mesh op partLink place refSolids reference report solids step topo topoKey units up userParts userText'],
];
const COMMON_ALSO = 'buildWhen codeNote followWall linkGone linked picture plateCheck sketch suppressed';
/** The keys of READ_ALSO and the common ones for a kind. */
export const readAlso = (kind) => [...COMMON_ALSO.split(' '), ...(READ_ALSO.find(([k]) => k.split(' ').includes(kind))?.[1].split(' ') || [])];

/** One branch of `features`: the step of this kind. */
export function stepSchema(kind) {
  const props = {};
  for (const [k, v] of Object.entries(stepDefaults(kind))) props[k] = typeOf(v);
  // a number field may be saved as null while it is not used (a thread's length)
  for (const [k, f] of Object.entries(PARAM_FIELDS[kind] || {})) if (!k.includes('.')) props[k] = { type: [f.integer ? 'integer' : 'number', 'null', ...(props[k]?.type === 'string' ? ['string'] : [])] };   // (a gusset's spacing is "even" or mm)
  Object.assign(props, MORE[kind]?.props?.() || {});
  const own = new Set(['id', 'type', 'name', 'suppressed', 'buildWhen', 'followWall', 'picture', 'codeNote', 'linked', 'linkGone']);
  for (const k of readAlso(kind)) if (!own.has(k) && !Object.hasOwn(props, k)) props[k] = {};   // any value: the reader checks it
  return record({
    id: featureId, type: { const: kind }, name: str, suppressed: bool, buildWhen: {}, followWall: bool, picture: str, codeNote: {}, linked: str, linkGone: bool,
    ...props,
  }, ['id', 'type', ...(MORE[kind]?.required || [])]);
}

// ---------------------------------------------------------------- the part file
/** The keys at the top of a part file, in the order the help topic lists them. */
function partProperties() {
  const o = obj, a = arr;
  return {
    format: { const: FORMAT }, version: { type: 'integer', minimum: 1, maximum: VERSION }, formatVersion: int,
    name: str, created: str, description: str, units: str, resolution: num, seq: int, rollback: { type: ['integer', 'null'] },
    features: list({ oneOf: stepKinds().map(stepSchema) }),
    params: record({
      vars: list(record({ name: str, expr: str, kind: str, text: str, choices: a, note: str }, ['name'])),
      links: list(record({ target: str, expr: str }, ['target', 'expr'])),
    }),
    configs: record({ rows: list(record({ name: str, values: map(num), texts: map(str), off: list(featureId) }, ['name', 'values'])), active: { type: ['string', 'null'] } }, ['rows']),
    rules: a, paramGroups: a, paramGroupPrefix: bool, paramForm: o, paramSweep: o, picParams: a,
    material: record({ name: str, density: num }), bodyInfo: map(o), props: o, filaments: o, faceColors: a, featureColors: o, fileColours: bool,
    mate: o, stdPart: o, connectors: a, mirrored: bool, designKind: str, kernel: oneOfStr('exact', 'mesh'), meshOk: bool,
    sketchBlocks: a, codeNotes: o, codePart: o, codeTemplates: a, components: a, folders: a, layoutLinks: a, expects: a,
    studies: o, drawing: o, drawingSet: o, annotations: a, notes: a, pmi: o, weldStandard: {}, measureUnits: {}, sizeUnits: {}, ownUnit: {}, sketchGrid: {},
    wallRule: o, symmetryCheck: o, sheetCheck: o, makeRules: a, checks: a, checksAuto: bool, simKept: a,
    print: o, printChoice: o, printClearance: {}, printFindings: o, printObjects: o, print3mfKept: {}, nozzle: num, supportMarks: a, supportOnlyMarked: bool, stock: o, laser: o,
    addonData: o, addonBodies: {}, attachments: a, fontFiles: a, decals: {}, refpics: {}, refpicData: {}, imported: {}, openReport: o, bimLink: o,
    savedViews: a, homeView: {}, selSets: a, combView: o, viewCubeBody: str, webPage: o, pptx: o,
    exportOnSave: o, exportRecord: a, exportDesigns: o, keepExportDesigns: bool, exportSavedView: str, exportVisibleOnly: bool,
    deleted: a, askPins: a, assistSteps: {}, pointBlobs: {}, talk: {}, threadSizes: a, ownForms: a,
  };
}

export function partSchema() {
  return {
    $schema: DRAFT,
    $id: `https://getcadcraft.com/schema/partcraft-part/${VERSION}`,
    title: `PartCraft part file, up to file version ${VERSION}`,
    ...record(partProperties(), ['format', 'version', 'features']),
  };
}

export function assemblySchema() {
  const joint = record({ id: { type: 'string', pattern: '^j[0-9]{1,9}$' }, name: str, type: { type: 'string', enum: Object.keys(JOINT_TYPES) }, a: record({ inst: str, plane: obj }, ['inst']), b: record({ inst: str, plane: obj }, ['inst']), angle: num, offset: num, limits: {}, rest: {} }, ['id', 'type', 'a', 'b']);
  const part = partProperties();
  // the part inside an assembly is a part file; its version and keys are the part schema's
  const embedded = record(part, ['format', 'version', 'features']);
  return {
    $schema: DRAFT,
    $id: `https://getcadcraft.com/schema/partcraft-assembly/${ASM_VERSION}`,
    title: `PartCraft assembly file, up to file version ${ASM_VERSION}`,
    ...record({
      format: { const: ASM_FORMAT }, version: { type: 'integer', minimum: 1, maximum: ASM_VERSION }, name: str, created: str, description: str, seq: int,
      parts: map(record({ name: str, part: embedded, number: str, description: str, material: {}, box: {}, cfg: obj, link: obj }, ['part'])),
      instances: list(record({ id: { type: 'string', pattern: '^i[0-9]{1,9}$' }, part: { type: 'string', pattern: '^p[0-9]{1,9}$' }, name: str, place: list(num), color: str, hidden: bool }, ['id', 'part', 'place'])),
      joints: list(joint),
      views: arr, subs: arr, emptySubs: arr, groups: arr, couplings: arr, patterns: arr, mirrors: arr, holeSets: arr, states: arr, table: obj,
      cuts: arr, mounts: arr, grids: arr, framePlaces: arr, contactSets: arr, traces: arr, pins: arr, order: obj, envelope: {},
      motion: obj, motions: arr, motionAt: int, contactStudy: obj, clearance: obj, clashFilter: obj, stackups: arr, numbering: {}, bomExtra: arr,
      harnessRows: bool, drawing: obj, drawingSet: obj, notes: arr, codeNotes: {}, codeTemplates: arr, attachments: arr, addonData: obj,
      designKind: str, savedViews: arr, homeView: {}, selSets: arr, measureUnits: {}, sizeUnits: {}, ownUnit: {}, weldStandard: {}, dragMoves: str,
      pack: obj, print: obj, pptx: obj, stock: obj, laser: obj, exportOnSave: obj, exportSavedView: str, assistSteps: {}, talk: {},
    }, ['format', 'version', 'parts', 'instances', 'joints']),
  };
}

export const schemaText = (schema) => JSON.stringify(schema, null, 1) + '\n';
export const schemaFiles = () => [
  { name: PART_SCHEMA_FILE, text: schemaText(partSchema()) },
  { name: ASSEMBLY_SCHEMA_FILE, text: schemaText(assemblySchema()) },
];

// ---------------------------------------------------------------- the checker
const kindOfValue = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const isType = (v, want) => (want === 'integer' ? Number.isInteger(v) : want === 'number' ? typeof v === 'number' && Number.isFinite(v) : kindOfValue(v) === want);
const show = (v) => { const s = JSON.stringify(v) ?? String(v); return s.length > 40 ? s.slice(0, 37) + '…' : s; };
const step = (path, k) => `${path}/${String(k).replace(/~/g, '~0').replace(/\//g, '~1')}`;

/**
 * Check `data` against a schema of this module. → [{ path, message }], empty when it follows it. `path` is a JSON Pointer
 * ("/features/3/d"; "" the whole file). At most `max` places.
 */
export function check(schema, data, max = 1000) {
  const out = [];
  const walk = (s, v, path) => {
    if (out.length >= max) return;
    const fail = (key, vars) => out.push({ path, message: t(key, vars) });
    if (s.type !== undefined) {
      const types = [].concat(s.type);
      if (!types.some((w) => isType(v, w))) { fail('schema.err.type', { want: types.join(', '), got: show(v) }); return; }
    }
    if (s.const !== undefined && v !== s.const) fail('schema.err.const', { want: show(s.const), got: show(v) });
    if (s.enum && !s.enum.includes(v)) fail('schema.err.enum', { want: s.enum.join(', '), got: show(v) });
    if (s.minimum !== undefined && typeof v === 'number' && v < s.minimum) fail('schema.err.minimum', { want: s.minimum, got: show(v) });
    if (s.maximum !== undefined && typeof v === 'number' && v > s.maximum) fail('schema.err.maximum', { want: s.maximum, got: show(v) });
    if (s.pattern !== undefined && typeof v === 'string' && !new RegExp(s.pattern, 'u').test(v)) fail('schema.err.pattern', { want: s.pattern, got: show(v) });
    if (s.oneOf) {
      // branches told apart by `type` (steps, sketch items): check against the one the value names
      const named = s.oneOf.every((b) => b.properties?.type?.const !== undefined);
      if (named) {
        const branch = v && typeof v === 'object' ? s.oneOf.find((b) => b.properties.type.const === v.type) : null;
        if (branch) walk(branch, v, path);
        else if (v && typeof v === 'object' && !Array.isArray(v)) out.push({ path: step(path, 'type'), message: t('schema.err.kind', { got: show(v.type) }) });
        else fail('schema.err.type', { want: 'object', got: show(v) });
      } else if (s.oneOf.filter((b) => !check(b, v, 1).length).length !== 1) fail('schema.err.one_of', { got: show(v) });
    }
    if (Array.isArray(v) && s.items) for (let i = 0; i < v.length && out.length < max; i++) walk(s.items, v[i], step(path, i));
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const k of s.required || []) if (!Object.hasOwn(v, k)) out.push({ path: step(path, k), message: t('schema.err.required') });
      for (const [k, x] of Object.entries(v)) {
        const p = s.properties && Object.hasOwn(s.properties, k) ? s.properties[k] : undefined;
        if (p) walk(p, x, step(path, k));
        else if (s.additionalProperties === false) out.push({ path: step(path, k), message: t('schema.err.extra') });
        else if (s.additionalProperties) walk(s.additionalProperties, x, step(path, k));
      }
    }
  };
  walk(schema, data, '');
  return out;
}

/**
 * A part or assembly file's text or parsed JSON, checked. → { kind: 'part'|'assembly', version, errors }. Throws when it is
 * not JSON or names neither format.
 */
export function checkFile(input, max = 1000) {
  let data = input;
  if (typeof input === 'string') { try { data = JSON.parse(input); } catch { throw new Error(t('model.part.file.not_json')); } }
  const kind = data?.format === ASM_FORMAT ? 'assembly' : data?.format === FORMAT ? 'part' : null;
  if (!kind) throw new Error(t('schema.err.not_ours'));
  return { kind, version: data.version, errors: check(kind === 'part' ? partSchema() : assemblySchema(), data, max) };
}
