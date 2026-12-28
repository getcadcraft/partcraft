#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-MW.1809-schema.mjs — the part and assembly file format: its JSON Schema (part-schema.js), its help topic
 * (help/part-file-format.md) and `partcraft schema`. Fixtures, samples and scripts the repo holds pass the check; the
 * schema, the topic and the reader name the same step kinds; every file version has its line; a wrong field fails at its
 * path. The kind and version checks are what keeps the description from falling behind.
 *   node tools/partcraft-test/test-MW.1809-schema.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I = await import(DEV + 'i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js');
const A = await import(DEV + 'assembly.js');
const S = await import(DEV + 'part-schema.js');
const SC = await import(DEV + 'script.js');
const { CONSTRAINTS } = await import(DEV + 'sketch.js');
const { scanStepFields } = await import('./scan-step-fields.mjs');

let passed = 0, failed = 0;
const ok = (cond, name, more = '') => { if (cond) passed++; else { failed++; console.log(`FAIL ${name} ${more}`); } };
const say = (errors) => errors.slice(0, 3).map((e) => `${e.path}: ${e.message}`).join(' | ');
const partSchema = S.partSchema(), asmSchema = S.assemblySchema();
const topic = fs.readFileSync(DEV + 'help/part-file-format.md', 'utf8');
const section = (title) => { const from = topic.indexOf(`\n## ${title}\n`); const to = topic.indexOf('\n## ', from + 4); return from < 0 ? '' : topic.slice(from, to < 0 ? undefined : to); };
const firstCells = (title) => [...section(title).matchAll(/^\| `?([A-Za-z0-9]+)`? \|/gm)].map((m) => m[1]);

// ---------------------------------------------------------------- (a) what the repo holds passes
const parts = [], asms = [];
const readFile = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const dirs = [path.join(HERE, 'fixtures'), DEV + 'samples'];
for (const d of dirs) for (const n of fs.readdirSync(d)) {
  if (n.includes('.sync-conflict-') || !/\.partcraft(-asm)?\.json$/.test(n)) continue;
  const f = path.join(d, n);
  (n.endsWith('-asm.json') ? asms : parts).push([n, readFile(f)]);
}
// scripts → parts: the command line's example and the script blocks of the help topics
const scripts = [['bracket.pcscript', fs.readFileSync(path.join(REPO, 'tools/partcraft-cli/examples/bracket.pcscript'), 'utf8')]];
for (const n of fs.readdirSync(DEV + 'help')) {
  if (!n.endsWith('.md') || n.includes('.sync-conflict-')) continue;
  [...fs.readFileSync(DEV + 'help/' + n, 'utf8').matchAll(/```[a-z]*\n([\s\S]*?)```/g)].forEach((m, i) => { if (/^\s*(pcscript \d|part ")/m.test(m[1])) scripts.push([`${n}#${i}`, m[1]]); });
}
let fromScripts = 0;
for (const [n, text] of scripts) {
  let part;
  try { part = SC.scriptToPart(text).part; } catch { continue; }   // a fragment, or a script that loads another file
  fromScripts++; parts.push([n, JSON.parse(P.toJSON(part))]);
}
const F = await import('./fixtures.mjs');
parts.push(['flange', JSON.parse(P.toJSON(F.flange().part))], ['lBracket', JSON.parse(P.toJSON(F.lBracket()))]);
const F67 = await import('./fixtures-mw67.mjs');
for (const [n, made] of [['crankAssembly', F67.crankAssembly()], ['barChain', F67.barChain()]]) { const asm = made.asm || made; if (asm?.format === A.FORMAT) asms.push([n, JSON.parse(A.toJSON(asm))]); }

for (const [n, data] of parts) {
  // as saved when it says the newest version; an older one through the reader and the writer
  const now = data.version === P.VERSION ? data : JSON.parse(P.toJSON(P.readPart(data)));
  const e1 = S.check(partSchema, data), e2 = S.check(partSchema, now);
  ok(!e1.length, `part ${n} passes`, say(e1)); ok(!e2.length, `part ${n} passes after read and save`, say(e2));
}
for (const [n, data] of asms) {
  const now = JSON.parse(A.toJSON(A.readAssembly(data)));
  const e1 = S.check(asmSchema, data), e2 = S.check(asmSchema, now);
  ok(!e1.length, `assembly ${n} passes`, say(e1)); ok(!e2.length, `assembly ${n} passes after read and save`, say(e2));
}
ok(parts.length >= 8 && asms.length >= 2, 'enough files were found', `${parts.length} parts, ${asms.length} assemblies`);
// a step of every kind with the fields it starts with has the types the schema asks for
for (const kind of S.stepKinds()) {
  const branch = S.stepSchema(kind);
  const e = S.check({ ...branch, required: [] }, { id: 'f1', type: kind, name: 'x', ...Object.fromEntries(Object.entries(S.stepDefaults(kind)).filter(([, v]) => v !== null)) });
  ok(!e.length, `a new ${kind} passes`, say(e));
}

// ---------------------------------------------------------------- (b) kinds: reader = schema = topic
/** What is missing or extra in the schema's and the topic's lists against the reader's. */
function kindGaps(reader, schema, described) {
  const out = [];
  for (const [name, got] of [['schema', schema], ['topic', described]]) {
    for (const k of reader) if (!got.includes(k)) out.push(`${k} is not in the ${name}`);
    for (const k of got) if (!reader.includes(k)) out.push(`${k} is in the ${name} only`);
  }
  return out;
}
const reader = Object.keys(P.FEATURE_LABELS);
const schemaKinds = partSchema.properties.features.items.oneOf.map((b) => b.properties.type.const);
const stepRows = firstCells('Steps').filter((k) => k !== 'type');
ok(!kindGaps(reader, schemaKinds, stepRows).length, 'the reader, the schema and the topic name the same step kinds', kindGaps(reader, schemaKinds, stepRows).join(', '));
ok(new Set(stepRows).size === stepRows.length, 'no kind has two lines');
// the same check fails for a kind added to a copy of the table
const made = [...reader, 'madeup'];
ok(kindGaps(made, schemaKinds, stepRows).join() === 'madeup is not in the schema,madeup is not in the topic', 'a made-up kind is noticed');
ok(kindGaps(reader.slice(1), schemaKinds, stepRows).length === 2, 'a removed kind is noticed');
for (const k of reader) ok(S.check(partSchema, { format: 'partcraft', version: 2, features: [{ id: 'f1', type: k }] }).every((e) => e.path !== '/features/0/type'), `the schema knows ${k}`);
const relRows = firstCells('Sketches').filter((k) => k in CONSTRAINTS);
ok(relRows.length === Object.keys(CONSTRAINTS).length, 'every relation kind has a line', `${relRows.length}`);
const keyRows = [...section('Top-level keys').matchAll(/^\| (`.*?) \|/gm)].flatMap((m) => [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]));
for (const k of Object.keys(partSchema.properties)) ok(keyRows.includes(k), `top-level key ${k} is in the table`);

// every field the reader takes (scanned from its source) is in the schema and in the topic
const scan = scanStepFields(DEV);
const bullets = section('Steps').split('\n').filter((l) => l.startsWith('- '));
const lineOf = (start) => bullets.find((l) => l.startsWith(start)) || '';
/** Fields of a family that the schema of one of its kinds or the topic's line does not name. */
const fieldGaps = (kinds, fields, line) => [
  ...fields.filter((k) => !kinds.every((kind) => k === 'id' || Object.hasOwn(S.stepSchema(kind).properties, k))).map((k) => `${k} not in the schema of ${kinds}`),
  ...fields.filter((k) => !line.includes(`\`${k}\``)).map((k) => `${k} not in the topic for ${kinds}`),
];
ok(scan.families.length > 40 && reader.every((k) => scan.families.some((f) => f.kinds.includes(k))), 'the scan reads a family for every kind', `${scan.families.length} ${reader.filter((k) => !scan.families.some((f) => f.kinds.includes(k))).join(' ')}`);
ok(!fieldGaps(reader, scan.common, lineOf('- Any step:')).length, 'the fields any step may have', fieldGaps(reader, scan.common, lineOf('- Any step:')).slice(0, 4).join(', '));
for (const f of scan.families.filter((x) => x.fields.length)) {
  const gaps = fieldGaps(f.kinds, f.fields, lineOf(`- ${f.kinds.map((k) => `\`${k}\``).join(', ')}:`));
  ok(!gaps.length, `fields of ${f.kinds[0]}`, gaps.slice(0, 4).join(', '));
}
ok(fieldGaps(['shell'], ['faces', 'madeupField'], lineOf('- `shell`:')).length === 2, 'a new field without a line is noticed');

// ---------------------------------------------------------------- (c) every version has its line
const ladderOf = (fn) => [...new Set([...fn.toString().matchAll(/[?:]\s*(\d+)\b/g)].map((m) => +m[1]))];
const ladder = ladderOf(P.fileVersion);
const versionRows = firstCells('Versions').map(Number).filter(Number.isFinite);
const versionGaps = (want) => want.filter((v) => !versionRows.includes(v));
ok(ladder.length > 200 && Math.max(...ladder) === P.VERSION, 'the ladder was read, up to VERSION', `${ladder.length} ${Math.max(...ladder)} ${P.VERSION}`);
ok(!versionGaps([1, ...ladder]).length, 'every version of the ladder has a line', versionGaps([1, ...ladder]).join(', '));
ok(versionRows.every((v) => v === 1 || ladder.includes(v)), 'no line for a version the ladder does not have');
ok(versionRows.at(-1) === P.VERSION, 'the table ends at VERSION', `${versionRows.at(-1)} ${P.VERSION}`);
ok(versionGaps([...ladder, P.VERSION + 1]).length === 1, 'a new version without a line is noticed');
ok(partSchema.title.endsWith(` ${P.VERSION}`) && partSchema.$id.endsWith(`/${P.VERSION}`) && partSchema.properties.version.maximum === P.VERSION, 'the schema carries VERSION');
ok(asmSchema.properties.version.maximum === A.VERSION && topic.includes(`(up to ${A.VERSION})`), 'the assembly VERSION is in the schema and the topic', `${A.VERSION}`);

// ---------------------------------------------------------------- (d) a wrong field fails at its path; the example
const example = JSON.parse(/## Example[\s\S]*?```json\n([\s\S]*?)```/.exec(topic)[1]);
ok(!S.check(partSchema, example).length, 'the example of the topic passes', say(S.check(partSchema, example)));
const opened = P.readPart(example);
ok(opened.features.map((f) => f.type).join() === 'sketch,extrude,sketch,hole', 'the example opens');
const at = (change) => { const d = structuredClone(example); change(d); return S.check(partSchema, d).map((e) => e.path); };
for (const [want, change] of [
  ['/features/3/d', (d) => { d.features[3].d = 'ten'; }],
  ['/features/1/end', (d) => { d.features[1].end = 'sideways'; }],
  ['/features/0/sketch/entities/4/p1', (d) => { d.features[0].sketch.entities[4].p1 = 5; }],
  ['/features/0/sketch/constraints/1/type', (d) => { d.features[0].sketch.constraints[1].type = 'level'; }],
  ['/features/2/type', (d) => { d.features[2].type = 'madeup'; }],
  ['/features/1/depth', (d) => { delete d.features[1].depth; }],
  ['/version', (d) => { d.version = P.VERSION + 1; }],
  ['/features', (d) => { delete d.features; }],
]) ok(at(change).join() === want, `fails at ${want}`, at(change).join());
ok(!at((d) => { d.somethingNew = 1; d.features[1].somethingNew = 1; }).length, 'a key the reader ignores is allowed');
const strict = S.check({ type: 'object', properties: { a: { oneOf: [{ type: 'string' }, { type: 'number' }] } }, additionalProperties: false }, { a: true, b: 1 }).map((e) => e.path);
ok(strict.join() === '/a,/b', 'oneOf and additionalProperties: false', strict.join());

// ---------------------------------------------------------------- the command line
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1809-'));
const cli = (...args) => spawnSync(process.execPath, [path.join(REPO, 'tools/partcraft-cli/partcraft.mjs'), 'schema', ...args], { encoding: 'utf8', timeout: 90000 });
let r = cli('--out-dir', tmp);
ok(r.status === 0, 'schema --out-dir', r.stderr);
for (const f of S.schemaFiles()) ok(fs.existsSync(path.join(tmp, f.name)) && fs.readFileSync(path.join(tmp, f.name), 'utf8') === f.text, `${f.name} is the app's schema`);
const file = path.join(tmp, 'plate.partcraft.json');
fs.writeFileSync(file, JSON.stringify(example));
r = cli('--check', file);
ok(r.status === 0 && r.stdout.includes('follows the format, version 2'), 'check: follows', r.stdout + r.stderr);
const bad = structuredClone(example); bad.features[3].d = 'ten';
fs.writeFileSync(file, JSON.stringify(bad));
r = cli('--check', file);
ok(r.status === 1 && r.stdout.includes('/features/3/d'), 'check: names the path, exit 1', r.stdout + r.stderr);
r = cli('--check', file, '--json');
ok(r.status === 1 && JSON.parse(r.stdout).errors[0].path === '/features/3/d', 'check --json', r.stdout);
bad.features = Array.from({ length: 30 }, (_, i) => ({ id: `f${i + 1}`, type: 'madeup' }));
fs.writeFileSync(file, JSON.stringify(bad));
r = cli('--check', file);
ok(r.status === 1 && (r.stdout.match(/^ {2}\//gm) || []).length === 20 && r.stdout.includes('and 10 more'), 'check: at most 20 places', r.stdout);
fs.writeFileSync(file, 'not json');
ok(cli('--check', file).status === 1, 'check: not JSON is exit 1');
r = cli();
ok(r.status === 0 && JSON.parse(r.stdout).title === partSchema.title, 'schema prints the part schema');
fs.rmSync(tmp, { recursive: true, force: true });

console.log(`${parts.length} parts (${fromScripts} from scripts), ${asms.length} assemblies`);
console.log(`test-MW.1809-schema: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
