/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — TypeScript declarations; the only words are the tools' own help lines, which arrive already worded */
/**
 * cs-ts-types.js — partcraft.d.ts, written from the list of script tools (MW.582; DOM-free). Nothing is kept by hand but the
 * sharper types of a few tools below: every name and argument comes from the table the run uses, so the file cannot drift.
 */
const RESERVED = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in',
  'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'let', 'static', 'yield', 'await', 'interface', 'package', 'private', 'protected', 'public', 'implements', 'arguments', 'eval']);
/** Names the script language already has (cs-lang-ts.js), declared once in the header. */
const OWN = new Set(['print', 'display', 'ws', 'ws_names', 'cs', 'console', 'Math', 'JSON', 'Object', 'Array', 'Number', 'String', 'Boolean', 'Error', 'Infinity', 'NaN', 'undefined', 'parseFloat', 'parseInt', 'isNaN', 'isFinite']);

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
` + PROFILES;
  const globals = list.filter((b) => !OWN.has(b.name) && !RESERVED.has(b.name) && !PROFILE_NAMES.includes(b.name)).map((b) => note(b, '') + forms(b).map(([p, r]) => `declare function ${b.name}(${p}): ${r};\n`).join('')).join('');
  const cs = list.map((b) => forms(b).map(([p, r]) => `  ${b.name}(${p}): ${r};\n`).join('')).join('');
  return head + '\n' + globals + '\ndeclare const cs: {\n  call(name: string, results: number, ...args: any[]): any[];\n  tensor(list: any): any;\n  struct(object: object): any;\n  cell(list?: any[]): any;\n' + cs + '};\n';
}
