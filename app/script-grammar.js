/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-grammar.js — the PartCraft script language (.pcscript) written down for text generators (0.14 MW.135; DOM-free).
 *
 *   scriptGrammar()  → { gbnf, schema, version }
 *       gbnf     the line shapes of a script in the plain grammar notation model runners read (`rule ::= …`)
 *       schema   the same statements as JSON Schema (draft 2020-12): { statements: [{ kind, name, settings }] }
 *   grammarFiles()   → the two downloads, [{ name, text, type }] (the app and the command line write these same bytes)
 *   scriptFromJson(obj) → script text from an answer held to the schema
 *
 * PartCraft holds no model and calls none: these are text files made from our own language.
 *
 * The kinds below are written out on purpose. script.js `statementKinds()` says what the reader takes, and
 * tools/partcraft-test/test-script-grammar.mjs fails when the reader has a kind that is not listed here: add it here
 * (and to that test) when a feature type, a sketch entity or a relation is added. The number settings an equation may
 * drive come from params-part.js PARAM_FIELDS, so they cannot drift.
 *
 * The grammar is written to be unambiguous at the line level (a typed form never overlaps the plain "key value"
 * setting), so a runner holding output to it does not carry a growing set of readings.
 */
import { SCRIPT_VERSION } from './script.js';
import { PARAM_FIELDS } from './params-part.js';
import { EXPECT_KINDS } from './expect.js';
import { t } from './i18n.js';
import { CHAIN_SHAPES } from './script-chain.js';

/** Feature types, each a statement `<type> <name>`.
 *  A loft's `sections json [...]` entry may hold `"through": true` (the loft crosses that inner section square to it) and
 *  `"throughStrength"` (0.1 to 3). */
export const GRAMMAR_FEATURES = Object.freeze([
  'sketch', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'mirror', 'fillet', 'chamfer', 'shell', 'import', 'addonfeature',
  'plane', 'axis', 'point', 'sweep', 'pipe', 'loft', 'draft', 'form', 'formfill', 'patch', 'surfloft', 'stitch', 'thicken', 'offsetsurf', 'extendsurf',
  'trimsurf', 'gordon', 'combine', 'offsetbody', 'slidepocket', 'movebody', 'scalebody', 'pathpattern', 'split', 'separate', 'removebody', 'envelope', 'cells', 'boundaryfill', 'web', 'panels', 'weld',
  'sheetbase', 'sheetloft', 'sheetflange', 'sheetcontour', 'sheetroll', 'sheetmiter', 'sheethem', 'sheetjog', 'sheetbend', 'sheetcorner', 'sheetseam', 'sheetjoin', 'sheetrip', 'sheetform', 'sheetgusset', 'sheetconvert', 'sheetflatcut', 'sheetprojcut',
  'rib', 'thread', 'helix', 'coil', 'defeature', 'reblend', 'cornerrelief', 'shape', 'dome', 'scaleface', 'moveface', 'splitface', 'offsetface', 'mergefaces', 'resizehole', 'plainthread', 'deform', 'boxlid', 'cutter', 'hardware', 'cellgrid', 'kerfbend', 'lipgroove', 'tabslot',
  'gear', 'knurl', 'edgeprofile', 'emboss', 'qrcode', 'braille', 'member', 'generated',
]);
/** Statements that are not features. */
export const GRAMMAR_TOP = Object.freeze(['pcscript', 'kernel', 'part', 'param', 'expect', 'rollback', 'drawing', 'study', 'material', 'configs', 'rules', 'props', 'component', 'use', 'end']);
export const GRAMMAR_ENTITIES = Object.freeze(['point', 'line', 'circle', 'arc', 'spline', 'ellipse', 'conic']);
export const GRAMMAR_SKETCH_WORDS = Object.freeze(['on', 'seq', 'text', 'pattern']);
/** Relations that join geometry (no value) and dimensions (an optional value). */
export const GRAMMAR_RELATIONS = Object.freeze(['coincident', 'collinear', 'horizontal', 'vertical', 'parallel', 'perpendicular', 'tangent', 'curvature', 'equal', 'concentric', 'midpoint', 'fix', 'symmetric', 'offsetlink', 'eminor']);
export const GRAMMAR_DIMENSIONS = Object.freeze(['distance', 'hdistance', 'vdistance', 'radius', 'diameter', 'arclength', 'angle', 'offset', 'major', 'minor']);

/** Features that cannot be opened without a sketch: they name it first. */
const NEEDS_SKETCH = new Set(['extrude', 'revolve', 'hole']);
const SEEDED = new Set(['lpattern', 'cpattern', 'mirror']);
const BRACKET_DEPTH = 4;

const numberFields = (type) => Object.keys(PARAM_FIELDS[type] || {}).sort();

// ================================================================= the grammar text
// i18n-ignore-start: the grammar and schema are file text in the script language, the same bytes in every language

function gbnfText() {
  const out = [];
  const rule = (name, body) => out.push(`${name} ::= ${body}`);
  const q = (s) => JSON.stringify(s);
  const alt = (list) => list.map(q).join(' | ');

  out.push(
    `# PartCraft script (pcscript ${SCRIPT_VERSION}): a grammar for a model runner that holds its output to a grammar.`,
    '# It holds the shape of each line: statement words, names, settings indented two spaces, and expressions',
    `# with their brackets matched (nested ${BRACKET_DEPTH} deep at most). An extrude, revolve or hole names its sketch first.`,
    '# It does NOT check meaning: whether a named sketch, feature, point or parameter exists; whether a relation',
    '# fits its geometry; the setting names and values a feature takes; a setting that is missing, given twice or',
    '# left without its number; number ranges; function names and arguments; repeated names. PartCraft reports',
    '# those when it opens the script.',
    '',
  );

  const statements = ['st-part', 'st-param', 'st-expect', 'st-rollback', 'st-drawing', 'st-study', 'st-material', 'st-configs', 'st-rules', 'st-props', 'st-component', 'st-use', 'st-library', 'st-chain', ...GRAMMAR_FEATURES.map((k) => 'ft-' + k)];
  rule('root', 'filler st-pcscript? st-kernel? statement+');
  rule('statement', statements.join(' | '));
  out.push('');

  // ---- statements that are not features
  rule('st-pcscript', `"pcscript" sp "${SCRIPT_VERSION}" eol`);
  rule('st-kernel', '"kernel" sp ("exact" | "mesh") eol');
  rule('st-part', '"part" (sp name)? eol (ind part-set eol)*');
  rule('part-set', '"resolution" sp [0-9]+ | "units" sp "mm" | "print-clearance" sp number');
  rule('st-param', '"param" sp pname ws "=" ws expr eol (ind "note" sp note eol)*');
  rule('st-expect', '"expect" sp expect-kind ws expect-test eol (ind expect-set eol)*');
  rule('expect-kind', EXPECT_KINDS.map((k) => (k.includes(' ') ? k.split(' ').map(q).join(' sp ') : q(k))).join(' | '));
  rule('expect-test', '("<=" | ">=" | "<" | ">") ws expr | "=" ws expr (sp "within" sp number)? | "between" sp expr ws "," ws expr');
  rule('expect-set', '"note" sp note | "id" sp [A-Za-z0-9_-]+');
  rule('st-rollback', '"rollback" sp name eol');
  for (const k of ['drawing', 'material', 'configs', 'rules', 'props']) rule('st-' + k, `"${k}" sp "json" sp jvalue eol`);
  rule('st-study', '"study" sp [a-z] [a-z0-9-]* sp "json" sp jvalue eol');
  // ---- components (0.16 MW.933): a definition holds features and uses; `end` closes it
  rule('st-component', '"component" sp cname (ws "(" ws (cinput (ws "," ws cinput)*)? ws ")")? eol (st-use | cfeature)+ st-end');
  rule('st-end', '"end" eol');
  rule('cinput', 'pname ws "=" ws ("yes" | "no" | number (sp "in" sp number ws ".." ws number)? | cword sp "in" sp cword (ws "|" ws cword)+)');
  rule('cword', '[A-Za-z0-9_]+');
  rule('cfeature', GRAMMAR_FEATURES.map((k) => 'ft-' + k).join(' | '));
  rule('st-use', '"use" sp cname (ws "(" ws (carg (ws "," ws carg)*)? ws ")")? (ws "at" ws "(" ws vec3 ws ")")? (ws "turned" ws "(" ws vec3 ws ")")? (sp "as" sp cname)? eol (ind set-id eol)?');
  rule('carg', 'pname ws "=" ws ("yes" | "no" | expr)');
  rule('cname', '[A-Za-z] [A-Za-z0-9_-]*');
  rule('st-library', '"import" sp "\\"" [^"\\x00-\\x1F]+ ".pcscript\\"" eol');
  out.push('');

  // ---- the one-line chain (0.16 MW.935)
  rule('st-chain', 'chain-shape (ws "|" ws chain-step)* eol');
  rule('chain-shape', `(${alt([...CHAIN_SHAPES])}) (chain-sep chain-size)+ (sp qstring)?`);
  rule('chain-sep', 'sp | ws "," ws');
  rule('chain-step', `chain-place | "hole" sp chain-size (sp number sp number)? (sp qstring)? | ("round" | "fillet" | "bevel" | "chamfer") sp chain-size (sp chain-pick)* (sp qstring)? | "shell" sp chain-size (sp "open" (sp chain-pick)+)? (sp "out")? (sp qstring)? | ("cut" | "add" | "common") ws "(" ws chain-shape (ws "|" ws (chain-place | chain-repeat))* ws ")" (sp qstring)? | "mirror" sp [xyz] (sp qstring)? | chain-repeat (sp qstring)?`);
  rule('chain-place', '"move" sp number sp number sp number | ("turn" | "scale") sp number');
  rule('chain-repeat', '"row" sp chain-size sp chain-size (sp [xyz])? | "ring" sp chain-size (sp chain-size)?');
  rule('chain-size', '[^ \\t|()"#,\\x00-\\x1F]+ | "(" ws expr ws ")"');
  rule('chain-pick', '[^ \\t|"#\\x00-\\x1F]+');
  out.push('');

  // ---- features: one rule per type
  for (const type of GRAMMAR_FEATURES) {
    if (type === 'sketch') {
      rule('ft-sketch', '"sketch" sp name eol (ind (set-id | set-suppressed | sk-item) eol)*');
      continue;
    }
    const sets = ['set-plain', 'set-edge', 'set-face'];
    if (['fillet', 'chamfer', 'shell'].includes(type)) sets.push('set-where');   // edges / faces picked by rule
    const nums = numberFields(type);
    if (nums.length) { sets.unshift('num-' + type); }
    if (SEEDED.has(type)) sets.push('set-seeds');
    if (type === 'lpattern') sets.push('set-dir');
    if (type === 'cpattern' || type === 'revolve') sets.push('set-axis');
    if (type === 'mirror') sets.push('set-mirror-plane');
    const body = `(ind fs-${type} eol)*`;
    const first = NEEDS_SKETCH.has(type) ? `(ind (set-id | set-suppressed) eol)* ind "sketch" sp name eol ` : '';
    rule('ft-' + type, `"${type}" sp name eol ${first}${body}`);
    rule('fs-' + type, sets.join(' | '));
    if (nums.length) rule('num-' + type, `(${alt(nums)}) sp "=" ws expr`);
  }
  out.push('');

  // ---- feature settings
  rule('set-plain', 'key (sp value)?');
  rule('key', '[A-Za-z] [A-Za-z0-9-]*');
  rule('value', 'qstring | word | number | "json" sp jvalue');
  rule('set-id', '"id" sp "f" [0-9]+');
  rule('set-suppressed', '"suppressed" (sp ("yes" | "no" | "true" | "false"))?');
  rule('set-edge', '"edge" sp facename sp facename (ws at-mod)?');
  rule('set-where', '("edges" | "faces") sp "where" (sp [^ \\t#\\x00-\\x1F]+)+');
  rule('set-face', '"face" sp facename ws at-mod');
  rule('at-mod', '"[" ws "at" sp vec3 ws "]"');
  rule('set-seeds', '"seeds" sp name (list-sep name)+');
  rule('list-sep', 'ws "," ws | sp');
  rule('set-dir', '"dir" sp dir-form');
  rule('set-axis', '"axis" sp dir-form');
  rule('dir-form', '"line" sp name sp ident | "axis-of" sp name | "ref" sp name | "fixed" sp vec3 sp "dir" sp vec3');
  rule('set-mirror-plane', '"plane" sp plane-form');
  rule('plane-form', '"face" sp "named" sp facename | "face" sp name sp ("start" | "end" | "side" sp ident) | "plane" sp name | "fixed" sp vec3 sp "normal" sp vec3');
  out.push('');

  // ---- sketch lines: one rule per entity, relation and dimension
  rule('sk-item', ['sk-on', 'sk-seq', 'sk-text', 'sk-pattern', ...GRAMMAR_ENTITIES.map((k) => 'ent-' + k), 'sk-relation'].join(' | '));
  rule('sk-on', '"on" sp ("front" | "top" | "right" | plane-form | "json" sp jvalue)');
  rule('sk-seq', '"seq" sp [0-9]+');
  rule('sk-text', '"text" sp ident sp qstring sp ident sp expr sp vec2 text-mods?');   // 0.16 MW.1098: settings in [ ] as the reader takes them
  rule('text-mods', 'ws "[" [^\\n\\]]* "]"');
  rule('sk-pattern', '"pattern" sp ident sp ("linear" | "circular" | "curve") sp expr sp [^\\n\\[]+ text-mods?');
  rule('ent-point', '"point" sp ident sp vec2 plain-mods?');
  rule('ent-line', '"line" sp ident sp ident sp ident plain-mods?');
  rule('ent-circle', '"circle" sp ident sp ident sp expr plain-mods?');
  rule('ent-arc', '"arc" sp ident sp ident sp ident sp ident plain-mods?');
  rule('ent-spline', '"spline" sp ident sp ("fit" | "control") (sp ident)+ spline-mods?');
  rule('ent-ellipse', '"ellipse" sp ident sp ident sp ident sp expr ellipse-mods?');
  rule('ent-conic', '"conic" sp ident sp ident sp ident sp ident sp expr plain-mods?');
  rule('plain-mods', 'ws "[" ws "construction" ws "]"');
  rule('spline-mods', 'ws "[" ws spline-mod (ws ";" ws spline-mod)* ws "]"');
  rule('spline-mod', '"construction" | "closed" | "degree" sp expr | "weights" sp exprlist | ("a0" | "a1") sp expr | "knots" sp exprlist');
  rule('ellipse-mods', 'ws "[" ws ellipse-mod (ws ";" ws ellipse-mod)* ws "]"');
  rule('ellipse-mod', '"construction" | "arc" sp ident sp ident');
  rule('sk-relation', `(label sp)? (${[...GRAMMAR_RELATIONS, ...GRAMMAR_DIMENSIONS].map((k) => 'rel-' + k).join(' | ')})`);
  rule('label', 'ident ":"');
  for (const k of GRAMMAR_RELATIONS) {
    if (k === 'offsetlink') rule('rel-' + k, `"${k}" refs ws "[" ws (rel-mod ws ";" ws)* "of" sp ident (ws ";" ws rel-mod)* ws "]"`);
    else if (k === 'fix') rule('rel-' + k, `"${k}" refs (ws "[" ws fix-mod (ws ";" ws fix-mod)* ws "]")?`);
    else if (k === 'coincident') rule('rel-' + k, `"${k}" refs (ws "[" ws along-mod (ws ";" ws along-mod)* ws "]")?`);
    else rule('rel-' + k, `"${k}" refs rel-mods?`);
  }
  for (const k of GRAMMAR_DIMENSIONS) rule('rel-' + k, `"${k}" refs (sp number | sp "=" ws expr)? dim-mods?`);
  rule('refs', '(sp ident)+');
  rule('rel-mods', 'ws "[" ws rel-mod (ws ";" ws rel-mod)* ws "]"');
  rule('rel-mod', '"side" sp ("1" | "+1" | "-1" | "none") | "ext" | "int" | "kind" sp "none" | "label" sp vec2 | "at" sp vec2');
  rule('fix-mod', 'rel-mod | "value" sp exprlist');
  rule('along-mod', 'rel-mod | "along" sp expr');
  rule('dim-mods', 'ws "[" ws dim-mod (ws ";" ws dim-mod)* ws "]"');
  rule('dim-mod', 'rel-mod | "driven" | ("plus" | "minus" | "upper" | "lower" | "decimals") sp expr');
  out.push('');

  // ---- lines, names, numbers, expressions, JSON
  rule('ind', '"  "');
  rule('sp', '[ \\t]+');
  rule('ws', '[ \\t]*');
  rule('eol', '([ \\t]+ comment?)? nl filler');
  rule('filler', '([ \\t]* comment? nl)*');
  rule('comment', '"#" [^\\x00-\\x08\\x0A-\\x1F\\x7F]*');
  rule('nl', '"\\r"? "\\n"');
  rule('name', 'qstring | [A-Za-z_] [A-Za-z0-9_-]*');
  rule('pname', '[A-Za-z_] [A-Za-z0-9_]*');
  rule('ident', '[A-Za-z] [A-Za-z0-9_:-]*');
  rule('word', '[A-Za-z0-9_.:@~+-] [A-Za-z0-9_.:@~#+-]*');
  rule('facename', '[^ \\t"#=,\\[\\]\\x00-\\x1F\\x7F] [^ \\t"=,\\[\\]\\x00-\\x1F\\x7F]*');
  rule('note', 'qstring | note-first (sp note-word)*');
  rule('note-first', '[^ \\t"#\\x00-\\x1F\\x7F] [^ \\t\\x00-\\x1F\\x7F]*');
  rule('note-word', '[^ \\t#\\x00-\\x1F\\x7F] [^ \\t\\x00-\\x1F\\x7F]*');
  rule('qstring', '"\\"" schar* "\\""');
  rule('schar', '[^"\\\\\\x00-\\x1F\\x7F] | "\\\\" (["\\\\/bfnrt] | "u" hex hex hex hex)');
  rule('hex', '[0-9a-fA-F]');
  rule('number', '[+-]? unsigned');
  rule('unsigned', '([0-9]+ ("." [0-9]*)? | "." [0-9]+) ([eE] [+-]? [0-9]+)? unit?');
  rule('unit', '"mm" | "cm" | "m" | "in" | "ft" | "deg" | "rad" | " "? ("°" | "\'" | "\\"")');
  rule('vec2', 'expr ws "," ws expr');
  rule('vec3', 'expr ws "," ws expr ws "," ws expr');
  rule('exprlist', 'expr (ws "," ws expr)*');
  rule('expr', 'e' + BRACKET_DEPTH);
  for (let d = BRACKET_DEPTH; d >= 0; d--) {
    rule('e' + d, `t${d} (ws op ws t${d})*`);
    rule('t' + d, `(sign ws)* p${d}`);
    rule('p' + d, d ? `unsigned | pname (ws "(" ws e${d - 1} (ws "," ws e${d - 1})* ws ")")? | "(" ws e${d - 1} ws ")"` : 'unsigned | pname');
  }
  rule('sign', '"+" | "-" | "−" | "–"');
  rule('op', alt(['+', '-', '*', '/', '%', '^', '<=', '>=', '==', '!=', '<', '>', '−', '–', '×', '·', '÷', '≤', '≥', '≠']));
  rule('jvalue', 'jobject | jarray | qstring | jnumber | "true" | "false" | "null"');
  rule('jobject', '"{" ws (qstring ws ":" ws jvalue ws ("," ws qstring ws ":" ws jvalue ws)*)? "}"');
  rule('jarray', '"[" ws (jvalue ws ("," ws jvalue ws)*)? "]"');
  rule('jnumber', '"-"? ("0" | [1-9] [0-9]*) ("." [0-9]+)? ([eE] [+-]? [0-9]+)?');

  return out.join('\n') + '\n';
}

// ================================================================= the JSON Schema

// the characters an expression is made of (a schema cannot match brackets)
const EXPR_PATTERN = '^[A-Za-z0-9_.+*/%^<>=!(), \'"°−–×·÷≤≥≠-]+$';
const IDENT_PATTERN = '^[A-Za-z][A-Za-z0-9_:-]{0,40}$';
const NAME_PATTERN = '^[^\\u0000-\\u001f\\u007f]{1,60}$';
const KEY_PATTERN = '^[A-Za-z][A-Za-z0-9-]{0,40}$';

function schemaObject() {
  const str = (pattern) => ({ type: 'string', pattern });
  const obj = (properties, required = [], extra = {}) => ({ type: 'object', properties, required, additionalProperties: false, ...extra });
  const ref = (name) => ({ $ref: '#/$defs/' + name });
  const statement = (kind, name, settings, required = ['kind']) => obj({ kind: { const: kind }, ...(name ? { name } : {}), ...(settings ? { settings } : {}) }, required);

  const defs = {
    name: str(NAME_PATTERN),
    ident: str(IDENT_PATTERN),
    expr: str(EXPR_PATTERN),
    number_or_expr: { anyOf: [{ type: 'number' }, ref('expr')] },
    linked: obj({ expr: ref('expr') }, ['expr']),
    vec3: { type: 'array', items: ref('number_or_expr'), minItems: 3, maxItems: 3 },
    edge: obj({ faces: { type: 'array', items: str('^[^\\s"=,\\[\\]]+$'), minItems: 2, maxItems: 2 }, at: ref('vec3') }, ['faces']),
    face: obj({ name: str('^[^\\s"=,\\[\\]]+$'), at: ref('vec3') }, ['name']),
    plain_value: { type: ['number', 'boolean', 'null', 'string', 'object', 'array'] },

    kernel: statement('kernel', { enum: ['exact', 'mesh'] }, null, ['kind', 'name']),
    part: statement('part', ref('name'), obj({ resolution: { type: 'integer', minimum: 8, maximum: 512 }, units: { const: 'mm' }, printClearance: { type: 'number', minimum: 0, maximum: 2 } })),
    param: statement('param', str('^[A-Za-z_][A-Za-z0-9_]{0,39}$'), obj({ value: ref('number_or_expr'), note: { type: 'string' } }, ['value']), ['kind', 'name', 'settings']),
    expect: statement('expect', { enum: [...EXPECT_KINDS] }, obj({ op: { enum: ['<', '<=', '>', '>=', '=', 'between'] }, value: ref('number_or_expr'), value2: ref('number_or_expr'), tol: { type: 'number', minimum: 0 }, note: { type: 'string' }, id: str('^[A-Za-z0-9_-]{1,24}$') }, ['op', 'value']), ['kind', 'name', 'settings']),
    rollback: statement('rollback', ref('name'), null, ['kind', 'name']),
    drawing: statement('drawing', null, { type: 'object' }, ['kind', 'settings']),
    material: statement('material', null, { type: 'object' }, ['kind', 'settings']),
    configs: statement('configs', null, { type: 'object' }, ['kind', 'settings']),
    rules: statement('rules', null, { type: 'array' }, ['kind', 'settings']),
    props: statement('props', null, { type: 'object' }, ['kind', 'settings']),
    study: statement('study', str('^[a-z][a-z0-9-]{0,30}$'), { type: 'object' }, ['kind', 'name', 'settings']),
  };

  const at = (type, props, required) => obj({ type: { const: type }, id: ref('ident'), construction: { type: 'boolean' }, ...props }, ['type', 'id', ...required]);
  const ids = (n) => ({ type: 'array', items: ref('ident'), minItems: n });
  defs.geometry_point = at('point', { x: ref('number_or_expr'), y: ref('number_or_expr') }, ['x', 'y']);
  defs.geometry_line = at('line', { p1: ref('ident'), p2: ref('ident') }, ['p1', 'p2']);
  defs.geometry_circle = at('circle', { center: ref('ident'), radius: ref('number_or_expr') }, ['center', 'radius']);
  defs.geometry_arc = at('arc', { center: ref('ident'), start: ref('ident'), end: ref('ident') }, ['center', 'start', 'end']);
  defs.geometry_spline = at('spline', { mode: { enum: ['fit', 'control'] }, points: ids(2), closed: { type: 'boolean' } }, ['mode', 'points']);
  defs.geometry_ellipse = at('ellipse', { center: ref('ident'), major: ref('ident'), radius: ref('number_or_expr') }, ['center', 'major', 'radius']);
  defs.geometry_conic = at('conic', { start: ref('ident'), apex: ref('ident'), end: ref('ident'), rho: ref('number_or_expr') }, ['start', 'apex', 'end', 'rho']);
  const common = { refs: ids(1), label: ref('ident'), side: { enum: [1, -1] } };
  defs.relation = obj({ type: { enum: GRAMMAR_RELATIONS.filter((k) => k !== 'offsetlink') }, ...common }, ['type', 'refs']);
  defs.relation_offsetlink = obj({ type: { const: 'offsetlink' }, ...common, of: ref('ident') }, ['type', 'refs', 'of']);
  defs.dimension = obj({ type: { enum: [...GRAMMAR_DIMENSIONS] }, ...common, value: { type: 'number', minimum: 0 }, expr: ref('expr'), driven: { type: 'boolean' }, plus: { type: 'number' }, minus: { type: 'number' }, upper: { type: 'number' }, lower: { type: 'number' }, decimals: { type: 'integer', minimum: 0, maximum: 4 } }, ['type', 'refs']);

  const base = { id: str('^f[0-9]{1,16}$'), suppressed: { type: 'boolean' } };
  defs.feature_sketch = statement('sketch', ref('name'), obj({
    ...base,
    on: { type: 'string', pattern: '^(front|top|right|(face|plane|fixed) .+)$' },
    geometry: { type: 'array', items: { anyOf: GRAMMAR_ENTITIES.map((k) => ref('geometry_' + k)) } },
    relations: { type: 'array', items: { anyOf: [ref('relation'), ref('relation_offsetlink'), ref('dimension')] } },
  }), ['kind', 'name']);

  for (const type of GRAMMAR_FEATURES) {
    if (type === 'sketch') continue;
    const props = { ...base, edge: { type: 'array', items: ref('edge') }, face: { type: 'array', items: ref('face') } };
    for (const k of numberFields(type)) props[k] = { anyOf: [{ type: 'number' }, { type: 'null' }, ref('linked')] };
    if (NEEDS_SKETCH.has(type)) props.sketch = ref('name');
    if (SEEDED.has(type)) props.seeds = { anyOf: [{ const: 'body' }, { type: 'array', items: ref('name'), minItems: 1 }] };
    const settings = { type: 'object', properties: props, required: NEEDS_SKETCH.has(type) ? ['sketch'] : [], propertyNames: { pattern: KEY_PATTERN }, additionalProperties: ref('plain_value') };
    defs['feature_' + type] = statement(type, ref('name'), settings, NEEDS_SKETCH.has(type) ? ['kind', 'name', 'settings'] : ['kind', 'name']);
  }

  const kinds = ['kernel', 'part', 'param', 'expect', 'rollback', 'drawing', 'material', 'configs', 'rules', 'props', 'study', ...GRAMMAR_FEATURES.map((k) => 'feature_' + k)];
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `PartCraft script (pcscript ${SCRIPT_VERSION})`,
    description: 'The statements of a part script as objects, in order. It checks the shape only: it does not check that named sketches, features, points or parameters exist, that a relation fits its geometry, or that brackets in an expression match. PartCraft turns an answer held to this schema into a script and reports those when it opens it.',
    type: 'object',
    properties: { pcscript: { const: SCRIPT_VERSION }, statements: { type: 'array', minItems: 1, items: { anyOf: kinds.map(ref) } } },
    required: ['statements'],
    additionalProperties: false,
    $defs: defs,
  };
}
// i18n-ignore-end

export function scriptGrammar() {
  return { gbnf: gbnfText(), schema: schemaObject(), version: SCRIPT_VERSION };
}

export function grammarFiles() {
  const g = scriptGrammar();
  return [
    { name: 'pcscript.gbnf', text: g.gbnf, type: 'text/plain' },
    { name: 'pcscript.schema.json', text: JSON.stringify(g.schema, null, 2) + '\n', type: 'application/schema+json' },   // i18n-ignore: file name and media type
  ];
}

// ================================================================= an answer held to the schema → a script
// The object is untrusted (a model wrote it): every word that reaches the script is checked or quoted, so a value can
// never start a new line, a comment or a [ ] part of its own.

const IDENT = new RegExp(IDENT_PATTERN);
const EXPR = new RegExp(EXPR_PATTERN);
const BARE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const WORD = /^[A-Za-z0-9_.:@~+-][A-Za-z0-9_.:@~#+-]*$/;
const KEY = new RegExp(KEY_PATTERN);
const MAX_STATEMENTS = 20000;

export function scriptFromJson(obj) {
  const data = typeof obj === 'string' ? JSON.parse(obj) : obj;
  const list = Array.isArray(data) ? data : data?.statements;
  if (!Array.isArray(list) || !list.length || list.length > MAX_STATEMENTS) throw new Error(t('xch.grammar.no_statements'));
  const out = [`pcscript ${SCRIPT_VERSION}`];   // i18n-ignore: script file text
  let at = 0;
  const bad = (what) => new Error(t('xch.grammar.bad', { n: at + 1, what: String(what).slice(0, 40) }));
  const plain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
  const json = (v) => JSON.stringify(v).replace(/\u007f/g, '\\u007f');
  const quoted = (s) => json(String(s).replace(/\u007f/g, ''));
  const name = (s) => { if (typeof s !== 'string' || !s) throw bad('name'); return BARE.test(s) && !['yes', 'no', 'true', 'false', 'none', 'null', 'json'].includes(s) ? s : quoted(s); };
  const ident = (s) => { if (typeof s !== 'string' || !IDENT.test(s)) throw bad(s); return s; };
  const expr = (v) => {
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    if (typeof v !== 'string' || !v.trim() || !EXPR.test(v)) throw bad(v);
    return v.trim();
  };
  const note = (s) => quoted(String(s).slice(0, 200));
  const vec = (a) => { if (!Array.isArray(a)) throw bad('at'); return a.map(expr).join(', '); };
  const faceName = (s) => { if (typeof s !== 'string' || !/^[^\s"=,[\]#][^\s"=,[\]]*$/.test(s)) throw bad(s); return s; };
  const plainValue = (v) => {
    if (v === true) return 'yes';
    if (v === false) return 'no';
    if (v === null) return 'none';
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    if (typeof v === 'string') return WORD.test(v) && !['yes', 'no', 'true', 'false', 'none', 'null', 'json'].includes(v) && !Number.isFinite(Number(v)) && !v.startsWith('-') ? v : quoted(v);
    if (typeof v === 'object') return 'json ' + json(v);
    throw bad(v);
  };
  // a plane or direction written in the script's own words ("face Base end"), else a quoted value the reader refuses
  const FORM = /^(front|top|right|x|y|z|first|(face|plane|line|axis-of|ref|fixed) [^\u0000-\u001f\u007f#[\]]+)$/;
  const formValue = (v) => (typeof v === 'string' && FORM.test(v) ? v : typeof v === 'string' && IDENT.test(v) ? v : plainValue(v));

  const sketchLines = (s) => {
    if (s.on !== undefined) { if (typeof s.on !== 'string' || !FORM.test(s.on)) throw bad(s.on); out.push(`  on ${s.on}`); }   // i18n-ignore: script file text
    const geo = Array.isArray(s.geometry) ? s.geometry : [];
    // points first: a line, circle or arc may only name a point already written
    for (const e of [...geo.filter((g) => g?.type === 'point'), ...geo.filter((g) => g?.type !== 'point')]) {
      if (!plain(e) || !GRAMMAR_ENTITIES.includes(e.type)) throw bad(e?.type);
      const mods = e.construction ? ['construction'] : [];
      const parts = [e.type, ident(e.id)];
      if (e.type === 'point') parts.push(`${expr(e.x)}, ${expr(e.y)}`);
      else if (e.type === 'line') parts.push(ident(e.p1), ident(e.p2));
      else if (e.type === 'circle') parts.push(ident(e.center), expr(e.radius));
      else if (e.type === 'arc') parts.push(ident(e.center), ident(e.start), ident(e.end));
      else if (e.type === 'spline') { if (!['fit', 'control'].includes(e.mode) || !Array.isArray(e.points)) throw bad('spline'); parts.push(e.mode, ...e.points.map(ident)); if (e.closed) mods.push('closed'); }
      else if (e.type === 'ellipse') parts.push(ident(e.center), ident(e.major), expr(e.radius));
      else parts.push(ident(e.start), ident(e.apex), ident(e.end), expr(e.rho));
      out.push(`  ${parts.join(' ')}${mods.length ? ` [${mods.join('; ')}]` : ''}`);
    }
    for (const c of Array.isArray(s.relations) ? s.relations : []) {
      const dim = GRAMMAR_DIMENSIONS.includes(c?.type);
      if (!plain(c) || (!dim && !GRAMMAR_RELATIONS.includes(c.type)) || !Array.isArray(c.refs) || !c.refs.length) throw bad(c?.type);
      let line = `${c.label !== undefined ? ident(c.label) + ': ' : ''}${c.type} ${c.refs.map(ident).join(' ')}`;
      if (dim && c.expr !== undefined) line += ` = ${expr(String(c.expr))}`;
      else if (dim && c.value !== undefined) { if (typeof c.value !== 'number' || !Number.isFinite(c.value)) throw bad(c.value); line += ` ${c.value}`; }
      const mods = [];
      if (c.side === 1 || c.side === -1) mods.push(`side ${c.side}`);   // i18n-ignore: script file text
      if (c.type === 'offsetlink') mods.push(`of ${ident(c.of)}`);   // i18n-ignore: script file text
      if (dim && c.driven) mods.push('driven');
      if (dim) for (const k of ['plus', 'minus', 'upper', 'lower', 'decimals']) if (c[k] !== undefined) { if (typeof c[k] !== 'number' || !Number.isFinite(c[k])) throw bad(c[k]); mods.push(`${k} ${c[k]}`); }   // i18n-ignore: script file text (MW.1169)
      out.push(`  ${line}${mods.length ? ` [${mods.join('; ')}]` : ''}`);
    }
  };

  const featureLines = (type, s) => {
    if (s.id !== undefined) { if (!/^f\d{1,16}$/.test(s.id)) throw bad(s.id); out.push(`  id ${s.id}`); }   // i18n-ignore: script file text
    if (s.suppressed === true) out.push('  suppressed');
    if (type === 'sketch') { sketchLines(s); return; }
    if (NEEDS_SKETCH.has(type)) out.push(`  sketch ${name(s.sketch)}`);   // i18n-ignore: script file text
    const nums = new Set(numberFields(type));
    for (const [k, v] of Object.entries(s)) {
      if (k === 'id' || k === 'suppressed' || (k === 'sketch' && NEEDS_SKETCH.has(type))) continue;
      if (!KEY.test(k)) throw bad(k);
      if ((k === 'edge' || k === 'face') && Array.isArray(v)) {
        for (const r of v) {
          const head = k === 'edge' ? (Array.isArray(r?.faces) && r.faces.length === 2 ? r.faces.map(faceName).join(' ') : null) : plain(r) ? faceName(r.name) : null;
          if (head === null) throw bad(k);
          out.push(`  ${k} ${head}${r.at !== undefined ? ` [at ${vec(r.at)}]` : ''}`);
        }
        continue;
      }
      if (nums.has(k) && plain(v) && typeof v.expr === 'string') { out.push(`  ${k} = ${expr(v.expr)}`); continue; }
      if (k === 'seeds' && SEEDED.has(type) && Array.isArray(v)) { out.push(`  seeds ${v.map(name).join(', ')}`); continue; }   // i18n-ignore: script file text
      if ((k === 'dir' && type === 'lpattern') || (k === 'axis' && (type === 'cpattern' || type === 'revolve')) || (k === 'plane' && type === 'mirror')) { out.push(`  ${k} ${v === null && k === 'axis' ? 'first' : formValue(v)}`); continue; }
      out.push(`  ${k} ${plainValue(v)}`);
    }
  };

  for (at = 0; at < list.length; at++) {
    const st = list[at];
    if (!plain(st)) throw bad('statement');
    const kind = st.kind, s = plain(st.settings) ? st.settings : {};
    out.push('');
    if (kind === 'kernel') {
      if (st.name !== 'exact' && st.name !== 'mesh') throw bad(st.name);
      out.push(`kernel ${st.name}`);   // i18n-ignore: script file text
    } else if (kind === 'part') {
      out.push(`part${st.name !== undefined ? ' ' + quoted(st.name) : ''}`);   // i18n-ignore: script file text
      if (s.resolution !== undefined) { if (!Number.isInteger(s.resolution)) throw bad('resolution'); out.push(`  resolution ${s.resolution}`); }   // i18n-ignore: script file text
      if (s.printClearance !== undefined) { if (!(typeof s.printClearance === 'number' && s.printClearance >= 0 && s.printClearance <= 2)) throw bad('printClearance'); out.push(`  print-clearance ${s.printClearance}`); }   // i18n-ignore: script file text
    } else if (kind === 'param') {
      if (typeof st.name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(st.name)) throw bad(st.name);
      out.push(`param ${st.name} = ${expr(s.value)}`);
      if (s.note !== undefined) out.push(`  note ${note(s.note)}`);   // i18n-ignore: script file text
    } else if (kind === 'expect') {
      if (!EXPECT_KINDS.includes(st.name) || !['<', '<=', '>', '>=', '=', 'between'].includes(s.op)) throw bad('expect');
      const right = s.op === 'between' ? `${expr(s.value)}, ${expr(s.value2)}` : expr(s.value) + (s.op === '=' && Number.isFinite(s.tol) ? ` within ${s.tol}` : '');   // i18n-ignore: script file text
      out.push(`expect ${st.name} ${s.op} ${right}`);   // i18n-ignore: script file text
      if (s.id !== undefined) { if (!/^[A-Za-z0-9_-]{1,24}$/.test(s.id)) throw bad(s.id); out.push(`  id ${s.id}`); }   // i18n-ignore: script file text
      if (s.note !== undefined) out.push(`  note ${note(s.note)}`);   // i18n-ignore: script file text
    } else if (kind === 'rollback') out.push(`rollback ${name(st.name)}`);   // i18n-ignore: script file text
    else if (kind === 'drawing' || kind === 'material' || kind === 'configs' || kind === 'rules' || kind === 'props') out.push(`${kind} json ${json(s)}`);   // i18n-ignore: script file text
    else if (kind === 'study') { if (typeof st.name !== 'string' || !/^[a-z][a-z0-9-]{0,30}$/.test(st.name)) throw bad(st.name); out.push(`study ${st.name} json ${json(s)}`); }   // i18n-ignore: script file text
    else if (GRAMMAR_FEATURES.includes(kind)) { out.push(`${kind} ${name(st.name)}`); featureLines(kind, s); }
    else throw bad(kind);
  }
  return out.join('\n') + '\n';
}
