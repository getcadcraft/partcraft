/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — TypeScript declarations; the only words are the tools' own help lines, which arrive already worded */
/**
 * cs-ts-types.js — partcraft.d.ts, written from the list of script tools (MW.582; DOM-free). Nothing is kept by hand but the
 * sharper types of a few tools below: every name and argument comes from the table the run uses, so the file cannot drift.
 */
const RESERVED = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in',
  'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'let', 'static', 'yield', 'await', 'interface', 'package', 'private', 'protected', 'public', 'implements', 'arguments', 'eval']);
/** Names the script language already has (cs-lang-ts.js), declared once in the header. */
const OWN = new Set(['print', 'display', 'ws', 'ws_names', 'cs', 'console', 'Math', 'JSON', 'Object', 'Array', 'Number', 'String', 'Boolean', 'Error', 'part', 'Infinity', 'NaN', 'undefined', 'parseFloat', 'parseInt', 'isNaN', 'isFinite']);

/** Sharper types where they help most: [arguments, result]. */
export const TYPED = {
  meshBox: ['lx: number, ly: number, lz: number, origin?: Point3', 'Mesh'],
  meshCylinder: ['r: number, h: number, n?: number', 'Mesh'],
  meshSphere: ['r: number, n?: number', 'Mesh'],
  meshMove: ['m: Mesh, dx: number, dy: number, dz: number', 'Mesh'],
  param: ['name: string', 'number'],
};

/** MW.932: tools with more than one way to be called. `ClosedProfile` is what makes the check refuse an open or bent outline. */
export const OVERLOADS = {
  extrude: [['profile: ClosedOutline, height: number, holes?: ClosedOutline[]', 'Mesh'], ['profile: ClosedOutline, options: { height: number; holes?: ClosedOutline[] }', 'Mesh']],
  revolve: [['profile: ClosedOutline, angle?: number, segments?: number', 'Mesh'], ['profile: ClosedOutline, options: { angle?: number; segments?: number }', 'Mesh']],
  cut: [['solid: Mesh, profile: ClosedOutline, depth?: number', 'Mesh'], ['solid: Mesh, profile: ClosedOutline, options: { depth?: number }', 'Mesh']],
};

/** MW.932: the drawing calls of cs-ts-profile.js. A profile's state and shape are part of its type. */
const PROFILES = `
type Flatness = 'planar' | 'free';
/** An outline: open or closed, flat on the drawing plane ('planar') or with a third coordinate ('free'). */
interface Profile<State extends 'open' | 'closed' = 'open' | 'closed', Shape extends Flatness = Flatness> {
  readonly state: State; readonly shape: Shape; readonly points: number[][];
}
/** An outline still being drawn. close() makes it a closed profile. */
interface Pen<Shape extends Flatness = 'planar'> extends Profile<'open', Shape> {
  lineTo(point: [number, number, number]): Pen<'free'>;
  lineTo(point: Point2): Pen<Shape>;
  lineTo(x: number, y: number): Pen<Shape>;
  /** A circular arc through one point to an end point. */
  arcTo(through: Point2, end: Point2): Pen<Shape>;
  close(): Closed<Shape>;
  flatten(): Pen<'planar'>;
}
interface Closed<Shape extends Flatness = 'planar'> extends Profile<'closed', Shape> {
  flatten(): Closed<'planar'>;
}
/** What extrude, revolve and cut accept: a closed, flat profile, or a list of [x, y] corners (closed by itself). */
type ClosedOutline = Profile<'closed', 'planar'> | Point2[];
declare function draw(start: [number, number, number]): Pen<'free'>;
declare function draw(start: Point2): Pen;
declare function draw(x: number, y: number): Pen;
declare function rect(width: number, height: number, corner?: Point2): Closed;
declare function circle(radius: number, center?: Point2, sides?: number): Closed;
declare function polygon(points: [number, number, number][]): Closed<'free'>;
declare function polygon(points: Point2[]): Closed;
`;
export const PROFILE_NAMES = ['draw', 'rect', 'circle', 'polygon'];


/** MW.1096: `part`, the steps a script adds to the history. Written by hand: these calls are gathered by cs-ts-part.js, not tools of the table. */
const PART = `
/** A step of the history, one that was there or one this run added: pass it to the call that builds on it, or change it. */
interface PartStep<I = PartAnyInputs> {
  readonly step: number; readonly id?: string; readonly kind: string; readonly name?: string; readonly suppressed: boolean;
  /** Change inputs of the step (the ones not named stay). equations: { depth: 'height * 2' } drives a number; null removes it. */
  set(inputs: I, options?: { equations?: { [input: string]: string | null } }): this;
  /** Change a sketch step: add to it, remove(entity), dim(name, value) to change a dimension. */
  sketch(change: (s: PartSketchEdit) => void): this;
  rename(name: string): this;
  /** Turn the step off (default) or on again (false). */
  suppress(on?: boolean): this;
  moveBefore(step: PartStep<any>): this;
  moveAfter(step: PartStep<any>): this;
  /** Delete the step. Without cascade a step that others need is refused; with it they go too. */
  remove(options?: { cascade?: boolean }): void;
}
interface PartExtrudeInputs { op?: 'add' | 'cut'; end?: 'blind' | 'mid' | 'through' | 'upto' | 'next' | 'vertex' | 'offset'; depth?: number; depth2?: number; reverse?: boolean; two?: boolean; taper?: number; taper2?: number; twist?: number; thin?: { t: number; side?: 'in' | 'out' | 'mid' }; start?: 'offset' | 'face'; startOffset?: number; sketch?: PartStep | PartSketch | string; startFace?: any; upto?: any; dir?: any; vertex?: any }
interface PartRevolveInputs { op?: 'add' | 'cut'; axis?: any; angle?: number; sketch?: PartStep | PartSketch | string; thin?: { t: number; side?: 'in' | 'out' | 'mid' }; start?: 'offset' | 'face'; startOffset?: number; reverse?: boolean }
interface PartHoleInputs { sketch?: PartStep | PartSketch | string; kind?: string; d?: number; depth?: number; through?: boolean; cboreD?: number; cboreDepth?: number; screw?: string; fit?: 'close' | 'normal' | 'loose'; reverse?: boolean; nutSlot?: any; start?: 'offset' | 'face'; startOffset?: number; startFace?: any }
interface PartPatternInputs { seeds?: (PartStep | string)[] | 'body'; dir?: any; count?: number; spacing?: number; reverse?: boolean; count2?: number; dir2?: any; spacing2?: number; spacingIs?: 'gap' | 'step'; axis?: any; angle?: number }
interface PartMirrorInputs { seeds?: (PartStep | string)[] | 'body'; plane?: any }
interface PartFilletInputs { edges?: any[]; r?: number; run?: boolean; corners?: 'auto' | 'swept' }
interface PartChamferInputs { edges?: any[]; d?: number; run?: boolean; d2?: any; angle?: number; cornerCut?: string }
interface PartShellInputs { faces?: any[]; t?: number; outward?: boolean }
interface PartWallInputs { sketch?: PartStep | PartSketch | string; t?: number; side?: string; flip?: boolean; join?: boolean; draft?: number; draftAt?: 'edge' | 'root' }
/** The inputs of any kind of step (step() does not know the kind: give it as step(name, 'extrude') for a sharper check). */
interface PartAnyInputs { op?: 'add' | 'cut'; end?: 'blind' | 'mid' | 'through' | 'upto' | 'next' | 'vertex' | 'offset'; depth?: number; depth2?: number; taper?: number; taper2?: number; twist?: number; startOffset?: number; reverse?: boolean; two?: boolean; thin?: { t: number; side?: 'in' | 'out' | 'mid' }; start?: 'offset' | 'face'; angle?: number; d?: number; diameter?: number; through?: boolean; kind?: string; cboreD?: number; cboreDepth?: number; screw?: string; fit?: 'close' | 'normal' | 'loose'; count?: number; count2?: number; spacing?: number; spacing2?: number; r?: number; t?: number; outward?: boolean; side?: string; flip?: boolean; join?: boolean; draft?: number; draftAt?: 'edge' | 'root'; sketch?: PartStep | PartSketch | string; seeds?: (PartStep | string)[] | 'body'; run?: boolean; edges?: any[]; faces?: any[]; a?: any; across?: any; addon?: any; addonName?: any; all?: any; allow?: any; amount?: any; anchor?: any; arm?: any; armAt?: any; at?: any; axis?: any; b?: any; back?: any; backlash?: any; ball?: any; balls?: any; bar?: any; base?: any; baseStyle?: any; baseT?: any; bed?: any; bend?: any; bendAngle?: any; binormal?: any; bit?: any; bodies?: any; body?: any; bore?: any; boreClear?: any; boreDepth?: any; boreShape?: any; bosses?: any; bottom?: any; bridges?: any; by?: any; cable?: any; cage?: any; capped?: any; caps?: any; catch?: any; cell?: any; cellSpacing?: any; cellTurn?: any; cellWall?: any; centers?: any; centre?: any; centred?: any; chain?: any; chamfer?: any; chamfers?: any; clearance?: any; close?: any; cont?: any; copy?: any; core?: any; corner?: any; cover?: any; crest?: any; crown?: any; curve?: any; dia?: any; dir?: any; distance?: any; dotDia?: any; dotHeight?: any; dotSpacing?: any; dx?: any; dy?: any; dz?: any; ecc?: any; edge?: any; edgeHeight?: any; edgeS?: any; entry?: any; face?: any; faceAxis?: any; facePlane?: any; facing?: any; factor?: any; factor2?: any; file?: any; fillColor?: any; fillet?: any; fillets?: any; find?: any; fineness?: any; first?: any; fitting?: any; flange?: any; flangeT?: any; flanges?: any; flat?: any; flipB?: any; floor?: any; fluteD?: any; flutes?: any; fold?: any; followClearance?: any; foot?: any; footScrew?: any; form?: any; from?: any; fromAngle?: any; fromH?: any; gap?: any; gen?: any; grip?: any; gripLen?: any; guide?: any; guides?: any; gusset?: any; gussetSize?: any; gussetT?: any; gussets?: any; hand?: any; height?: any; helix?: any; hem?: any; hi?: any; hole?: any; holeMode?: any; holeShape?: any; holes?: any; holesA?: any; holesB?: any; hook?: any; hookShape?: any; hubLen?: any; hubOd?: any; inner?: any; k?: any; keep?: any; keepInside?: any; kerf?: any; knuckle?: any; knuckles?: any; label?: any; layer?: any; layout?: any; lead?: any; leg?: any; legA?: any; legB?: any; len?: any; length?: any; level?: any; lid?: any; lidHole?: any; limit?: any; lineSpacing?: any; lines?: any; links?: any; lip?: any; lo?: any; lobes?: any; loose?: any; magnetD?: any; magnetH?: any; margin?: any; mate?: any; mating?: any; mesh?: any; method?: any; mirrored?: any; mode?: any; modelled?: any; module?: any; mount?: any; mountD?: any; mountDepth?: any; mountH?: any; mountHole?: any; mountHoleD?: any; mounts?: any; mouth?: any; moveU?: any; moveV?: any; neutral?: any; notch?: any; nozzle?: any; o?: any; od?: any; off?: any; offset?: any; offsets?: any; opening?: any; orient?: any; outer?: any; output?: any; overhang?: any; p?: any; path?: any; piece?: any; pieceLen?: any; pieces?: any; pin?: any; pipe?: any; pitch?: any; plane?: any; planes?: any; plate?: any; plateH?: any; plateHeight?: any; play?: any; point?: any; pointH?: any; pointW?: any; pointed?: any; points?: any; postD?: any; postDepth?: any; postHole?: any; postHoleD?: any; postScrew?: any; posts?: any; pressure?: any; profile?: any; profiles?: any; pull?: any; quiet?: any; race?: any; radius?: any; ran?: any; reach?: any; relief?: any; reliefWidth?: any; ret?: any; ribAngle?: any; ribDraft?: any; ribH?: any; ribL?: any; ribT?: any; ribs?: any; rim?: any; rimThick?: any; root?: any; rootflat?: any; rotate?: any; round?: any; rowSpacing?: any; rows?: any; ruled?: any; s?: any; scale?: any; script?: any; seam?: any; section?: any; sections?: any; seed?: any; segs?: any; setD?: any; setH?: any; setScrew?: any; shaft?: any; shank?: any; shape?: any; sheet?: any; sheets?: any; shift?: any; sides?: any; sink?: any; size?: any; sizeBy?: any; sketch3d?: any; sketches?: any; skin?: any; skirt?: any; skirtH?: any; sliver?: any; slot?: any; slotKerf?: any; slotLength?: any; snap?: any; solid?: any; splineRoot?: any; splines?: any; step?: any; steps?: any; strip?: any; stripW?: any; stud?: any; studH?: any; style?: any; surfaces?: any; swap?: any; sx?: any; sy?: any; symmetric?: any; sz?: any; tackLength?: any; tacks?: any; target?: any; teeth?: any; text?: any; thick?: any; tip?: any; tipH?: any; to?: any; toAngle?: any; toH?: any; tol?: any; tongue?: any; tool?: any; tools?: any; tooth?: any; toothH?: any; toothW?: any; top?: any; trim?: any; turn?: any; turns?: any; uniform?: any; unroll?: any; unrollL?: any; unrollR?: any; up?: any; v?: any; wall?: any; wallAt?: any; wallDir?: any; way?: any; wellD?: any; wellH?: any; width?: any; wire?: any }
/** A plane: 'front', 'top', 'right', the name of a face ("Plate.end"), or a face of a step: { on: plate, face: 'end' }. */
type PartPlane = 'front' | 'top' | 'right' | string | PartStep | { on: PartStep | PartSketch; face: string };
interface PartEntityOptions { name?: string; construction?: boolean }
/** A sketch being drawn on a plane. Its calls fill the sketch; using it in extrude or revolve, or finish(), ends it. */
interface PartSketch {
  line(x1: number, y1: number, x2: number, y2: number, options?: PartEntityOptions): this;
  rect(x: number, y: number, width: number, height: number, options?: PartEntityOptions): this;
  circle(x: number, y: number, radius: number, options?: PartEntityOptions): this;
  arc(x: number, y: number, start: Point2, end: Point2, options?: PartEntityOptions): this;
  point(x: number, y: number, options?: PartEntityOptions): this;
  polyline(points: Point2[], options?: PartEntityOptions & { closed?: boolean }): this;
  /** A dimension: 'distance', 'hdistance', 'vdistance', 'radius', 'diameter', 'angle' … on named entities. */
  dim(type: string, refs: string[], value?: number): this;
  /** A relation: 'horizontal', 'vertical', 'parallel', 'coincident' … on named entities.
   *  'horizontal' and 'vertical' also take a list: three or more points (the first stays) or several lines. */
  constrain(type: string, refs: string[]): this;
  finish(): PartStep;
}
/** A sketch this run is drawing: it is a step already, so the step calls work on it too. */
interface PartSketchNew extends PartSketch {
  set(inputs: PartAnyInputs, options?: { equations?: { [input: string]: string | null } }): this;
  sketch(change: (s: PartSketchEdit) => void): this;
  rename(name: string): this;
  suppress(on?: boolean): this;
  moveBefore(step: PartStep<any>): this;
  moveAfter(step: PartStep<any>): this;
  remove(options?: { cascade?: boolean }): void;
}
/** A sketch that is there (or one this run added), being changed. */
interface PartSketchEdit extends PartSketch {
  dim(type: string, refs: string[], value?: number): this;
  /** Change a dimension by its label (D1, D2 …), its id, or the name of the one entity it measures. */
  dim(name: string, value: number): this;
  /** Remove an entity or a relation by the name it was given or its id. */
  remove(entity: string): this;
}
interface PartCommon { name?: string; equations?: { [input: string]: string } }
interface PartExtrudeOptions extends PartCommon { op?: 'add' | 'cut'; end?: 'blind' | 'mid' | 'through' | 'upto' | 'next' | 'vertex' | 'offset'; reverse?: boolean; two?: boolean; depth2?: number; taper?: number; taper2?: number; twist?: number; thin?: { t: number; side?: 'in' | 'out' | 'mid' }; start?: 'offset' | 'face'; startOffset?: number }
interface PartRevolveOptions extends PartCommon { op?: 'add' | 'cut'; angle?: number; axis?: string | null; thin?: { t: number; side?: 'in' | 'out' | 'mid' }; start?: 'offset'; startOffset?: number }
interface PartHoleOptions extends PartCommon {
  on?: PartStep; face?: string; plane?: PartPlane; at: Point2 | Point2[]; diameter?: number; depth?: number; through?: boolean;
  kind?: 'simple' | 'cbore' | 'csink' | 'tapped' | 'nut' | 'insert' | 'selftap' | 'rivetnut'; cboreD?: number; cboreDepth?: number; screw?: string; fit?: 'close' | 'normal' | 'loose'; start?: 'offset'; startOffset?: number; sketchName?: string;
}
interface PartPatternOptions extends PartCommon { kind?: 'linear' | 'circular'; count: number; step?: number[]; dir?: 'x' | 'y' | 'z'; spacing?: number; axis?: 'x' | 'y' | 'z'; angle?: number; reverse?: boolean; /** Free room between the copies, mm, instead of spacing (the step). */ gap?: number; /** A grid: copies, direction and spacing or gap of the second direction. */ count2?: number; dir2?: 'x' | 'y' | 'z'; spacing2?: number; gap2?: number }
interface PartFilletOptions extends PartCommon { where?: string; edges?: [string, string][]; radius: number; corners?: 'auto' | 'swept' }
interface PartChamferOptions extends PartCommon { where?: string; edges?: [string, string][]; distance: number; corner?: string }
interface PartShellOptions extends PartCommon { where?: string; faces?: string[]; thickness: number }
/** A rib or a web: 't' mm thick from the open curves of a sketch. join: false keeps each wall as a body of its own (default true). */
interface PartWallOptions extends PartCommon { sketch: PartSketch | PartStep; t: number; join?: boolean; draft?: number; draftAt?: 'edge' | 'root' }
interface PartRibOptions extends PartWallOptions { side?: 'mid' | 'front' | 'back'; flip?: boolean }
interface PartWebOptions extends PartWallOptions { side?: 'mid' | 'left' | 'right' | 'both' }
interface PartParam { readonly name: string; readonly value: number | null; readonly expr: string | null; set(value: number | string): this; rename(name: string): this; remove(options?: { inline?: boolean }): void }
interface PartParams {
  /** The parameters with their values (mm) and expressions. */
  (): { name: string; value: number | null; expr: string; unit: string }[];
  add(name: string, value: number | string, options?: { unit?: 'mm' | 'cm' | 'm' | 'in' | 'ft' | 'deg' | 'rad'; min?: number; max?: number; note?: string }): void;
  rename(name: string, newName: string): void;
  remove(name: string, options?: { inline?: boolean }): void;
  /** Drive a number ("Extrude1.depth", "Sketch1.D2") by an expression of parameters; null removes it. */
  link(number: string, expression: string | null): void;
}
/** Read and change the part's history, and add steps to it. A run is all or nothing: if one call is refused, nothing changes. */
/** Checks the program states itself, measured after its steps are built (mm, mm³). One failed check keeps nothing. */
interface PartExpect {
  /** The part has exactly this many separate bodies. */
  bodies(count: number): void;
  /** The volume in mm³ (of the whole part, or of the named body) is between min and max. */
  volume(min: number, max: number, bodyName?: string): void;
  /** The box size along an axis in mm (of the whole part, or of the named body) is between min and max. */
  size(axis: 'x' | 'y' | 'z', min: number, max: number, bodyName?: string): void;
  /** No step of the history fails to build. */
  noFailedStep(): void;
  /** A parameter's value is between min and max. */
  parameter(name: string, min: number, max: number): void;
}
interface PartApi {
  expect: PartExpect;
  (): any;
  /** The steps in history order. */
  steps(): PartStep[];
  /** One step by name or id; it fails when there is none. A kind ('extrude', 'fillet' …) checks it and types set(). */
  step(name: string): PartStep;
  step(name: string, kind: 'extrude'): PartStep<PartExtrudeInputs>;
  step(name: string, kind: 'revolve'): PartStep<PartRevolveInputs>;
  step(name: string, kind: 'hole'): PartStep<PartHoleInputs>;
  step(name: string, kind: 'lpattern' | 'cpattern'): PartStep<PartPatternInputs>;
  step(name: string, kind: 'mirror'): PartStep<PartMirrorInputs>;
  step(name: string, kind: 'fillet'): PartStep<PartFilletInputs>;
  step(name: string, kind: 'chamfer'): PartStep<PartChamferInputs>;
  step(name: string, kind: 'shell'): PartStep<PartShellInputs>;
  step(name: string, kind: 'rib' | 'web'): PartStep<PartWallInputs>;
  step(name: string, kind: string): PartStep;
  params: PartParams;
  param(name: string): PartParam;
  /** Move the rollback bar to a step (that step is the last one built), or to 'end'. */
  rollback(to: PartStep<any> | string | null): void;
  sketch(plane: PartPlane, options?: PartCommon): PartSketchNew;
  extrude(sketch: PartSketch | PartStep, depth: number, options?: PartExtrudeOptions): PartStep<PartExtrudeInputs>;
  revolve(sketch: PartSketch | PartStep, options?: PartRevolveOptions): PartStep<PartRevolveInputs>;
  hole(options: PartHoleOptions): PartStep<PartHoleInputs>;
  pattern(seed: PartStep, options: PartPatternOptions): PartStep<PartPatternInputs>;
  mirror(seeds: PartStep | PartStep[], options: PartCommon & { plane: PartPlane }): PartStep<PartMirrorInputs>;
  fillet(options: PartFilletOptions): PartStep<PartFilletInputs>;
  chamfer(options: PartChamferOptions): PartStep<PartChamferInputs>;
  shell(options: PartShellOptions): PartStep<PartShellInputs>;
  rib(options: PartRibOptions): PartStep<PartWallInputs>;
  web(options: PartWebOptions): PartStep<PartWallInputs>;
  /** Any feature kind of the history (feature_kinds lists them) with its inputs; a step can stand for a feature or sketch in the inputs. */
  add(kind: string, inputs?: { [input: string]: any }, options?: PartCommon): PartStep;
}
declare const part: PartApi;
`;
export const PART_DTS = PART;   // MW.1613: the part package writes its types from this
export const PART_NAMES = ['expect', 'steps', 'step', 'params', 'param', 'rollback', 'sketch', 'extrude', 'revolve', 'hole', 'pattern', 'mirror', 'fillet', 'chamfer', 'shell', 'rib', 'web', 'add'];

/** A tool's signature text ("m = extrude(profile, height, holes)") → its argument names. */
export function argNames(name, args) {
  const s = String(args || ''), at = s.indexOf(name + '(');
  const inner = at >= 0 ? s.slice(at + name.length + 1, s.lastIndexOf(')')) : s.includes('(') ? '...' : s;
  const out = [], seen = new Set();
  for (const raw of inner.split(',').map((x) => x.trim()).filter(Boolean)) {
    if (raw === '…' || raw === '...') { out.push('...more'); break; }
    let n = raw.split('=')[0].trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'a';
    if (/^\d/.test(n)) n = 'a' + n;
    if (RESERVED.has(n)) n += '_';
    let m = n;
    for (let k = 2; seen.has(m); k++) m = n + k;
    seen.add(m); out.push(m);
  }
  return out;
}

export function dtsFor(builtins) {
  const list = [...(builtins || [])].sort((a, b) => (a.name < b.name ? -1 : 1));
  // a tool with no sharper type takes its named arguments and any more, so the check never refuses what the tool takes
  const loose = (b) => { const names = argNames(b.name, b.args); const tail = names.length && names[names.length - 1].startsWith('...'); return [...names.map((n) => (n.startsWith('...') ? n + ': any[]' : n + '?: any')), ...(tail ? [] : ['...more_: any[]'])].join(', '); };
  const forms = (b) => OVERLOADS[b.name] ?? [TYPED[b.name] ?? [loose(b), 'any']];
  const note = (b, pad) => (b.doc ? pad + '/** ' + String(b.doc).replace(/\*\//g, '* /').replace(/\s+/g, ' ') + ' */\n' : '');
  const head = `// PartCraft script tools. Written by PartCraft from its own list of tools; put it beside your .ts files.
// PartCraft checks a TypeScript script against these types before it runs it.
type Point2 = [number, number] | number[];
type Point3 = [number, number, number] | number[];
/** A mesh: nodes are x, y, z one after another; elems are node numbers, three to a triangle. */
interface Mesh { readonly t: 'mesh'; readonly kind: string; readonly nodes: number[]; readonly elems: number[] }

declare function print(...values: any[]): void;
declare function display(command: object): void;
declare const ws: { [name: string]: any };
declare function ws_names(): string[];
` + PROFILES + PART;
  const globals = list.filter((b) => !OWN.has(b.name) && !RESERVED.has(b.name) && !PROFILE_NAMES.includes(b.name)).map((b) => note(b, '') + forms(b).map(([p, r]) => `declare function ${b.name}(${p}): ${r};\n`).join('')).join('');
  const cs = list.map((b) => forms(b).map(([p, r]) => `  ${b.name}(${p}): ${r};\n`).join('')).join('');
  return head + '\n' + globals + '\ndeclare const cs: {\n  call(name: string, results: number, ...args: any[]): any[];\n  tensor(list: any): any;\n  struct(object: object): any;\n  cell(list?: any[]): any;\n' + cs + '};\n';
}
