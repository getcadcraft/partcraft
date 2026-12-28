#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * partcraft — PartCraft from the command line (Node 24). It runs the same DOM-free modules as the app
 * (public_html/assets/apps/partcraft/dev) and builds with the same exact kernel (OpenCascade from the vendor folder);
 * when OpenCascade cannot load it builds with manifold-3d (faceted) and says so.
 *
 *   partcraft info      <part>                         features, parameters, rollback bar, and the built solid
 *   partcraft measure   <part> [--config <name> | --each-config] [--upto <step> | --each-step]   volume, area, mass, center of mass and
 *                       size as one table (0.16 MW.1808): a line per configuration, per step, or both; [--unit mm|m|in] [--csv | --json]
 *                       [--kernel exact|mesh]. With none of the first four: the part as saved. The file is only read. Exit 1 when a state
 *                       does not build (its line says which step), 2 for an unknown configuration or step
 *   partcraft names     <part|assembly> [--json]       parts, bodies, faces and edges by name (Extrude1.end, Extrude1.side:L1)
 *   partcraft generate  <script> [--set k=v …] -o <f.partcraft-asm.json>   an assembly from a sub-assembly script (.craft .lua .py .ts, or
 *                       wardrobe, shelf-unit, hinged-lid-frame)
 *   partcraft params    <part> [--json]                variables and equations with their values
 *   partcraft set       <part> name=value …            forward: set variables, link (=expr) or set numbers
 *   partcraft drive     <part> <target|var>=<value>    backward: solve the variable behind a driven number [--prefer v]
 *   partcraft build     <part> --out <file>            .step .stl .3mf .glb .usdz .usda .usdc .3dm .json .pcscript .swb
 *                       [--unit mm|m|in] [--facets coarse|normal|fine|<mm>]   mesh outputs (.stl .3mf .obj .glb .gltf), MW.1714
 *                       [--objects setup|each|one]   a .3mf: bodies as set up in the part, each its own object, or all one object (MW.1761)
 *                       [--up y|z]                     USD and mesh outputs: the file's up axis (USD default y for .usdz, for viewers on phones; z for
 *                                                      .usda and .usdc). Also convert and run.
 *                       [--face-names [--face-list]]   STEP: each face written with its name; --face-list adds <file>-faces.csv (also convert, run, variants)
 *                       [--bodies-as-products]         STEP of a part with two or more bodies: each body as its own product
 *                       [--set k=v …] [--upto <feature>] [--table t.csv --out-dir <dir> [--format step]]
 *                       with --table, each row is checked against the part's rules and breaches are printed; set and off
 *                       rules are applied; --strict-rules makes a row that breaks a rule fail instead of being built
 *                       A .step or .stp is written in the part's unit (mm, cm, m, ft or in); --step-mm keeps millimeters
 *   partcraft variants  <part> --out-dir <dir> | --zip <f.zip>   the variant pack: every configuration (or --only "A,B") as
 *                       STEP, IFC, DWG and a preview, a variants table (CSV + JSON) and a LibraryCraft item with the variants
 *                       [--formats step,ifc,dwg,preview] [--no-item]
 *   partcraft script    <in.pcscript> -o <part.json>   script → part
 *   partcraft to-script <part> -o <x.pcscript>         part → script (STEP of imports written beside it) [--exact]
 *                       [--chain] the one-line form, for a part that is a start shape and a few operations
 *   partcraft grammar   [--out-dir <dir>]              pcscript.gbnf and pcscript.schema.json: the script language for a
 *                       text generator that holds its output to a grammar or a JSON Schema (0.14 MW.135)
 *   partcraft schema    [--out-dir <dir>]              the part file and assembly file formats as JSON Schema (partcraft-part.schema.json,
 *                       partcraft-assembly.schema.json); without --out-dir prints the part file's
 *   partcraft schema    --check <file> [--json]        does the file follow the format? Up to 20 places; exit 0 or 1 (0.16 MW.1809)
 *   partcraft guides    [<name>] [--json]              the script technique guides: the list, or one guide's advice and example
 *                                                      (the advice as % comments, so the output saved as a .craft file runs)
 *   partcraft rollback  <part> [<feature> | --steps n] move the rollback bar back (default one feature)
 *   partcraft forward   <part> [--steps n | --end]     move it forward
 *   partcraft save-step <part> --step <name|n> --out <new.json>   a past step as a part of its own (0.14 MW.324); the source file is not touched
 *   partcraft diff      <a> <b> [--ids] [--json]       what differs between the designs of two files, step by step (0.16 MW.1806): steps are
 *                       matched by kind, name and place, not by internal id (--ids matches by id, for two states of one part). Reads what has
 *                       steps: a part file, a .pcscript, a file that opens as a part with its history. Exit 0 same, 1 differs or unreadable
 *   partcraft history   <part|assembly|file> [--json]  the steps in order (kind, state, what each is built on; a sketch with its curves, dimensions,
 *                       relations and how defined it is); an assembly: its parts, joints and sub-assemblies (0.16 MW.1807). --no-build skips the
 *                       build. A file read as names only lists the names. Exit 1 when a step fails
 *   partcraft deps      <file> <step or parameter> [--step|--param] [--json]   what it is built on, what uses it directly, everything
 *                       downstream; a parameter: its equations, the steps it drives and theirs; an assembly part: its joints and links
 *   partcraft check     <part> [--strict]              the operator-discipline lint; a failed `expect` line of the part is an error (exit 1)
 *                       [--report <dir> [--size 800] [--no-step] [--no-pictures]]  also writes report.json (expect lines, soundness of the
 *                       triangles, volume, size, parameters), front/top/right/iso.png and part.step; a solid that is not closed or cuts itself is an error
 *   partcraft drawing   <part> --out <file.dxf|.svg|.dwg> [--view front|top|right|left|back|bottom|iso|<view id>] [--no-hidden]
 *                       [--tangent on|thin|off] [--overwrite]   one view of the part's drawing alone, at the part's true size, with no border,
 *                       title block or dimensions (the default view is front; a part with no drawing gets the standard views); --no-hidden leaves
 *                       the dashed edges out and --tangent sets the tangent edges, for this file only; built with the mesh kernel; exit 1 when the
 *                       part has no solid, the view is unknown or the file exists (without --overwrite)
 *   partcraft report    <file> [--json]                the Open report of any file PartCraft opens (see `formats`): the format and its support level, what was
 *                       read, what was left out, what is wrong with the result; or the one kept in a part file; exit 1 when there are errors
 *   partcraft convert   <in> <out> [--up y|z]          any readable part file to .step .stp .stl .3mf .glb .usdz .usda .usdc .3dm or .partcraft.json (the ending
 *                       of <out> names the format); a .partcraft-asm.json to .usdz .usda .usdc, its parts placed; exit 1 when the file
 *                       cannot be read or has no body to write
 *   partcraft formats   [--json]                       every format with its support level, for reading and writing
 *   partcraft mesh-to-solid <file.stl|.obj|.ply|.3mf> [--step out.step] [--script out.pcscript] [--report]
 *                       fit exact faces to a mesh, stitch them, and read them as a box with holes, bosses and rounds;
 *                       [--tol mm] [--up z|y] (which way is up in the file; z). Without features the script is one import line
 *   partcraft run       <script.craft|.lua|.ts> […] [--lang craft|lua|ts]   run CraftScript, Lua or TypeScript scripts in Node, one after another (docs/apps/craftscript.md)
 *                       A TypeScript script is type-checked first (MW.932); --no-check skips the check
 *                       [--part file] [--load name=file …] [--save-ws out.h5|.json] [--budget steps] [--lib dir]
 *   partcraft run       <part.ts> [more.ts …] [--part in.partcraft.json | --new] [--out f.partcraft.json|.step|.stl|…]…
 *                       the script's `part` calls become steps of the part (a new, empty one with --new or no --part) and are
 *                       saved to --out (without --out nothing is saved); a refused step names its line and writes nothing
 *   partcraft run       <part.py> [more.py …]          run a Python part script (`import cadcraft`, cadcraft.part) and write the part
 *                       [--out f.step|.stl|.3mf|.glb|.usdz|.usda|.usdc|.json|.pcscript]… [--out-dir <dir> [--format step,stl]] [--part file]
 *                       [--budget steps]; a script error names its line and writes nothing
 *   partcraft run --fresh <script…>  [--time s] [--memory MB] [--allow-read dir]… [--allow-write dir]…
 *                       each script in a process of its own (default 60 s, 512 MB), reading its folder and the named files, writing --out,
 *                       --out-dir and --allow-write only, no network; a part made by TypeScript scripts is handed on. check --fresh likewise.
 *                       A limit set by this program on one computer, not a container. Exit 3: a limit stopped a script.
 *   partcraft pack      <script|file…> [--load name=file …] [--name n] [--version v] [--time s] [--memory MB] -o <file.pcpack>
 *   partcraft run       <file.pcpack> [name=value …] [--out f]… [--out-dir d [--format step,stl]] [--trust]   always --fresh, the pack's limits
 *   partcraft check | info <file.pcpack>
 *
 * build, run, check and variants take --kernel exact|mesh: `exact` is Exact Solids, `mesh` the default kernel. Without it a
 * script's `kernel` line holds; without that too, OpenCascade (else manifold-3d). An unknown name lists the registered ones.
 *
 * <part> is a .partcraft.json or a .pcscript. Commands that change a part write it back in place (a .json) or to
 * -o/--out (required for a .pcscript, whose comments a rewrite would lose). Every command takes --json.
 * Exit codes: 0 ok · 1 problems (a check finding, a failing feature, an equation error, an ambiguous drive) · 2 bad usage
 *             · 3 a script stopped by a limit (--fresh, packs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { openKernels } from './kernels.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VENDOR = path.join(REPO, 'public_html/assets/vendor');

// messages come from the app's English language file (0.4 G)
let I18N;
{
  I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL('lang/en.json', DEV), 'utf8')) });
}
const P = await import(DEV + 'part.js');
const PR = await import(DEV + 'params.js');
const CR = await import(DEV + 'config-rules.js');   // 0.14 MW.145
const PP = await import(DEV + 'params-part.js');
const SC = await import(DEV + 'script.js');
const STC = await import(DEV + 'step-copy.js');   // 0.14 MW.324
const EX = await import(DEV + 'expect.js');   // 0.13 MW.52
const S = await import(DEV + 'sketch.js');
const { solveSketch } = await import(DEV + 'solver.js');
const { literal, formatNumber } = await import(DEV + 'expr.js');
const SU = await import(DEV + 'step-unit.js');   // MW.1740: STEP files in the part's unit
// the workspaces' study readers (part.js refuses a file whose study data nobody reads): a part with scripts, a simulation, a
// CAM setup … opens here as in the app (0.5 WL.30 found `run --part` refusing a part with scripts)
await Promise.all(['ws-script.js', 'ws-simulation.js', 'ws-manufacture.js', 'ws-generative.js', 'ws-form.js'].map((m) => import(DEV + m)));

// MW.1611: in the child of `run --fresh` the network is taken away and script files are held to an allow list, before anything runs
if (process.env.PARTCRAFT_FRESH) await (await import('./confine.mjs')).confine(JSON.parse(process.env.PARTCRAFT_FRESH), DEV);
class Usage extends Error {}
// Python runs need JavaScript Promise Integration, which Node 24 has behind a flag: start again with it
if (process.argv.some((a) => /\.py$/i.test(a)) && process.argv.includes('run') && typeof WebAssembly.Suspending !== 'function' && !process.execArgv.includes('--experimental-wasm-jspi')) {
  process.exit(spawnSync(process.execPath, ['--experimental-wasm-jspi', ...process.execArgv, fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
}
const fmt = (v) => (typeof v === 'number' ? formatNumber(v) : String(v));

// ---------------------------------------------------------------- arguments
const VALUE_OPTS = new Set(['check', 'step', 'report', 'size', 'only', 'formats', 'zip', 'out', 'o', 'out-dir', 'set', 'script', 'tol', 'up', 'unit', 'facets', 'upto', 'table', 'prefer', 'steps', 'kernel', 'format', 'part', 'load', 'save-ws', 'budget', 'lib', 'lang', 'view', 'tangent', 'time', 'memory', 'allow-read', 'allow-write', 'name', 'version', 'objects', 'config']);
function parseArgs(argv) {
  const pos = [], opt = { set: [], load: [], outs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    const m = /^--?([a-z][a-z-]*)(?:=(.*))?$/.exec(a);
    if (!m || /^-\d/.test(a)) { pos.push(a); continue; }
    const k = m[1];
    if (k === 'report' && pos[0] === 'mesh-to-solid') { opt.report = true; continue; }   // there a switch: print the report
    if ((k === 'step' || k === 'param') && pos[0] === 'deps') { opt[k === 'step' ? 'stepOnly' : 'param'] = true; continue; }   // MW.1807: there switches
    if (VALUE_OPTS.has(k)) {
      const v = m[2] ?? argv[++i];
      if (v === undefined) throw new Usage(`--${k} needs a value.`);
      if (k === 'set' || k === 'load' || k === 'allow-read' || k === 'allow-write') (opt[k] ||= []).push(v); else opt[k === 'o' ? 'out' : k] = v;
      if (k === 'out' || k === 'o') opt.outs.push(v);
    } else if (['json', 'strict', 'end', 'exact', 'chain', 'no-build', 'no-item', 'help', 'h', 'quiet', 'strict-rules', 'no-step', 'no-pictures', 'no-check', 'no-hidden', 'overwrite', 'face-names', 'face-list', 'new', 'bodies-as-products', 'fresh', 'trust', 'step-mm', 'ids', 'each-config', 'each-step', 'csv'].includes(k)) opt[k === 'h' ? 'help' : k] = true;
    else throw new Usage(`Unknown option --${k}. Try partcraft --help.`);
  }
  return { pos, opt };
}

// ---------------------------------------------------------------- loading and saving parts
function readInput(file) {
  if (!file) throw new Usage('Name a part file (.partcraft.json or .pcscript).');
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new Usage(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`); }
  if (/\.pcscript$/i.test(file) || SC.looksLikeScript(text)) {
    const dir = path.dirname(path.resolve(file));
    try {
      const r = SC.scriptToPart(text, { readFile: (p) => fs.readFileSync(path.resolve(dir, p), 'utf8') });
      return { part: r.part, warnings: r.warnings.map((w) => `${file}:${w.line ?? ''} ${w.message}`), script: true };
    } catch (e) {
      if (e instanceof SC.ScriptError) { const err = new Error(e.errors.map((x) => `${file}:${x.line ?? ''}: ${x.message}`).join('\n')); err.problem = true; throw err; }
      throw e;
    }
  }
  // MW.1611: the part a --fresh run hands from one script to the next was written by this program a moment ago and is taken as it
  // is (reading it as a stranger's file would reorder it); scripts cannot touch it
  if (process.env.PARTCRAFT_FRESH && path.resolve(file) === JSON.parse(process.env.PARTCRAFT_FRESH).handoff) return { part: JSON.parse(text), warnings: [], script: false };
  try { return { part: P.readPart(text), warnings: [], script: false }; } catch (e) { const err = new Error(`${file}: ${e.message}`); err.problem = true; throw err; }
}
function writePart(part, file) {
  if (/\.pcscript$/i.test(file)) {
    const s = SC.partToScript(part);
    fs.writeFileSync(file, s.text);
    for (const f of s.files) fs.writeFileSync(path.join(path.dirname(file), f.name), f.text);
    return [file, ...s.files.map((f) => path.join(path.dirname(file), f.name))];
  }
  fs.writeFileSync(file, P.toJSON(part));
  return [file];
}
function outFor(input, opt, loaded) {
  if (opt.out) return opt.out;
  if (loaded.script) throw new Usage('This part came from a script: give -o <file> (.partcraft.json or .pcscript), so the script and its comments stay as they are.');
  return input;
}

// ---------------------------------------------------------------- kernels
// A kernel that is named (--kernel, else the part's own `kernel` line) comes from the registry (kernels.mjs): 'mesh' or 'exact'
// (Exact Solids). With none named: OpenCascade, else manifold-3d, as before.
let registryP = null, fallbackP = null;
const namedP = new Map();
const registry = () => (registryP ||= openKernels(DEV, VENDOR));
function unnamedKernel() {
  return (fallbackP ||= (async () => {
    let why;
    try {
      const { default: init } = await import(pathToFileURL(path.join(VENDOR, 'replicad-opencascadejs/current/replicad_single.js')).href);
      const oc = await init({ print: () => {}, printErr: () => {} });
      const B = await import(DEV + 'brep.js');
      return { kind: 'exact', note: null, build: async (p, upTo = null) => B.regenerateBrep(p, oc, { upTo }), step: async (p, schema) => B.exportStep(p, oc, { schema }).text };
    } catch (e) { why = e.message; }
    const k = await (await registry()).open('mesh');
    return { ...k, note: `OpenCascade did not load (${why}); built with the mesh kernel (manifold-3d): curves are faceted and fillets, chamfers, shells and imports are not built.` };
  })());
}
function kernel(name) {
  if (!name) return unnamedKernel();
  if (!namedP.has(name)) namedP.set(name, registry().then((r) => r.open(name)));
  return namedP.get(name);
}
async function regen(part, opt, upTo = null) {
  // 0.16 MW.935: OpenCascade builds no ready shape (box, cylinder, …), so with no kernel named such a part goes to Exact Solids, which falls back to the mesh kernel
  const k = await kernel(opt.kernel || part.kernel || (part.features.some((f) => f.type === 'shape') ? 'exact' : undefined));
  const r = await k.build(part, upTo);
  return { k, r };
}
const failing = (part, r) => part.features.filter((f) => r.results.get(f.id)?.status === 'error' || r.results.get(f.id)?.status === 'skipped')
  .map((f) => ({ feature: f.name, message: r.results.get(f.id).message || 'not built' }));
const statsOf = (r) => (r.stats ? { volume: r.stats.volume, area: r.stats.area, bbox: r.stats.bbox ? { min: [...r.stats.bbox.min], max: [...r.stats.bbox.max] } : null, bodies: r.stats.bodies, exact: !!r.exact } : null);

// ---------------------------------------------------------------- output
let JSON_OUT = false;
const lines = [];
const say = (s = '') => { if (!JSON_OUT) lines.push(s); };
function finish(code, data) {
  if (JSON_OUT) process.stdout.write(JSON.stringify({ ok: code === 0, ...data }, null, 1) + '\n');
  else if (lines.length) process.stdout.write(lines.join('\n') + '\n');
  process.exitCode = code;
}

// ---------------------------------------------------------------- assignments (set / build --set)
function splitAssign(a) {
  const i = a.indexOf('=');
  if (i <= 0) throw new Usage(`"${a}" is not name=value.`);
  return [a.slice(0, i).trim(), a.slice(i + 1).trim()];
}
/** Forward assignments → { changes: [text], errors: [text] } (part mutated). */
function assign(part, list) {
  const changes = [], errors = [];
  for (const a of list) {
    const [k, v] = splitAssign(a);
    if (!v) throw new Usage(`${k}= needs a value.`);
    const p = PP.paramsOf(part);
    const key = PR.varByName(p, k) ? null : PP.resolveTarget(part, k);
    if (key) {
      const t = PP.partAdapter.targets(part).get(key);
      const link = PP.linkOf(part, key);
      const linkIt = v.startsWith('=') || literal(v) === null;
      if (linkIt) {
        const expr = v.replace(/^=\s*/, '');
        const r = PR.setLink(p, PP.partAdapter, part, key, expr);
        if (!r.ok) errors.push(`${t.label}: ${r.error}`); else changes.push(`${t.label} = ${expr}${link ? ` (was = ${link.expr})` : ''}`);
      } else {
        const n = literal(v);
        if (link) { errors.push(`${t.label} is driven by = ${link.expr}. Use "partcraft drive" to solve what drives it, or set ${k}==${v} to replace the equation with a fixed one.`); continue; }
        const vp = PR.valueProblem(t, n);
        if (vp) { errors.push(vp); continue; }
        const from = t.get(); t.set(n);
        changes.push(`${t.label}: ${fmt(from)} → ${fmt(n)}`);
      }
      continue;
    }
    if (!PR.varByName(p, k) && PR.nameProblem(k)) throw new Usage(`"${k}" is neither a parameter nor a number of this part (${PR.nameProblem(k)}). See partcraft params.`);
    const before = PR.varByName(p, k)?.expr;
    const r = PR.setVar(p, k, v.replace(/^=\s*/, ''));
    if (!r.ok) errors.push(`${k}: ${r.error}`); else changes.push(before === undefined ? `new parameter ${k} = ${v}` : `${k}: ${before} → ${v.replace(/^=\s*/, '')}`);
  }
  PP.tidyParams(part);
  return { changes, errors };
}
function applyAndReport(part) {
  const before = new Map([...PP.partAdapter.targets(part)].map(([k, t]) => [k, t.get()]));
  const r = PP.applyPartParams(part);
  const targets = PP.partAdapter.targets(part);
  const moved = r.changed.map((k) => `${targets.get(k)?.label || k}: ${fmt(before.get(k))} → ${fmt(targets.get(k)?.get())}`);
  const errors = r.errors.map((e) => `${targets.get(e.where)?.label || e.where}: ${e.message}`);
  return { moved, errors };
}

// ---------------------------------------------------------------- commands
async function openFile(file) {
  const { openAny } = await import('./open-any.mjs');
  try { return await openAny(file, { DEV, VENDOR, t: (k, v) => I18N.t(k, v) }); } catch (e) { if (e.usage) throw new Usage(e.message); throw e; }
}
const supportLine = (OR, support) => `${support.format}. ` + OR.levelText(support, (k, v) => I18N.t(k, v));

/** The triangles (and, for STEP and .3dm, the exact surfaces) of a file from another program, written as `out`. */
async function writeMeshOutput({ mesh, stepBytes, report }, out, name, opt = {}) {   // report: the Open report, kept with a part file
  let mf = {};
  if (opt.facets !== undefined) throw new Usage('--facets goes with a part (.partcraft.json or .pcscript), not a file of triangles.');
  if (opt.unit !== undefined || MESH_OUT.test(out)) try { mf = (await import(DEV + 'mesh-flags.js')).meshFlags({ unit: opt.unit, up: opt.up }, path.extname(out).slice(1).toLowerCase()); } catch (e) { throw new Usage(e.message); }
  const ext = path.extname(out).toLowerCase(), stem = name.replace(/\.[A-Za-z0-9_]+(\.\d+)?$/, '') || 'part';
  const { read, fixed } = mesh, notes = [];
  const MI = await import(DEV + 'meshimport.js'), X = await import(DEV + 'export.js');
  const k = MI.UNITS[read.unit || 'mm'] || 1, P0 = fixed.positions, up = new Float64Array(P0.length);
  for (let i = 0; i < P0.length; i += 3) up.set([P0[i] * k, P0[i + 2] * k, -P0[i + 1] * k], i);   // the file's Z up, millimeters → the part's Y up, as Open does it
  const m = { positions: up, indices: fixed.indices };
  const asFile = () => Float64Array.from(P0, (v) => v * k);   // millimeters, the file's own axes: what a STEP or .3dm keeps
  if (!m.indices.length) throw Object.assign(new Error(`${name}: there is no body to write.`), { problem: true });
  if (ext === '.step' || ext === '.stp') {
    if (stepBytes) fs.writeFileSync(out, stepBytes);
    else { fs.writeFileSync(out, X.stepFaceted({ positions: asFile(), indices: fixed.indices }, stem).text); notes.push('The STEP is faceted (flat triangles), not exact surfaces.'); }
  } else if (ext === '.stl') fs.writeFileSync(out, X.stlBinary(m, stem, { unit: mf.unit, up: mf.up }));
  else if (ext === '.3mf') fs.writeFileSync(out, X.threeMf(m, stem, { unit: mf.unit }));
  else if (ext === '.glb' || ext === '.gltf' || ext === '.obj') fs.writeFileSync(out, (await (await import(DEV + 'agents.js')).exportBytes({ mesh: m }, ext.slice(1), stem, P.newPart(stem), { unit: mf.unit, up: mf.up })).bytes);
  else if (ext === '.3dm') {
    const O = await import(DEV + '3dm-out.js');
    let done = null;
    if (stepBytes) try { done = O.step3dm({ text: new TextDecoder().decode(stepBytes), name: stem }); } catch (e) { notes.push(`Exact surfaces could not be written (${e.message}).`); }
    if (!done) {
      done = O.mesh3dm({ positions: asFile(), indices: fixed.indices, name: stem });
      notes.push('The .3dm holds a mesh (flat triangles), not exact surfaces.');
    }
    fs.writeFileSync(out, done.bytes);
  } else {
    const part = P.newPart(stem);
    P.addFeature(part, 'import', { file: name, mesh: MI.encodeMesh(fixed), units: read.unit || 'mm', up: 'z', op: 'add', report: fixed.report });
    part.openReport = report;
    fs.writeFileSync(out, P.toJSON(part));
  }
  if (!report.check.closed) notes.push('The body is not closed: check it before it is used as a solid.');
  return notes;
}

// MW.1807: what history.mjs takes from here
async function historyEnv() {
  const { paramUses } = await import(DEV + 'params-uses.js');
  return { DEV, Usage, say, finish, P, PR, PP, S, SC, solveSketch, paramUses, regen, readInput, openFile, t: (k, v) => I18N.t(k, v), jointWord: (type) => I18N.t('asm.joint.type.' + type) };
}

const commands = {
  async history(pos, opt) { await (await import('./history.mjs')).historyCommand(await historyEnv(), pos, opt); },   // 0.16 MW.1807
  async measure(pos, opt) { await (await import('./measurecmd.mjs')).measureCommand({ DEV, I18N, Usage, say, finish, readInput, regen, PP }, pos, opt); },   // 0.16 MW.1808
  async deps(pos, opt) { await (await import('./history.mjs')).depsCommand(await historyEnv(), pos, opt); },
  // MW.1669: a sub-assembly script and values → an assembly file (asm-gen.js; the script runs in the sealed script runtime)
  async generate(pos, opt) {
    const src = pos[0];
    if (!src || !opt.out) throw new Usage('partcraft generate <wardrobe|shelf-unit|hinged-lid-frame|script.craft|.lua|.py|.ts> [--set name=value …] -o <file.partcraft-asm.json>');
    if (!/\.partcraft-asm\.json$/i.test(opt.out)) throw new Usage('-o ends in .partcraft-asm.json.');
    if (/\.py$/i.test(src) && typeof WebAssembly.Suspending !== 'function' && !process.execArgv.includes('--experimental-wasm-jspi')) {
      process.exitCode = spawnSync(process.execPath, ['--experimental-wasm-jspi', ...process.execArgv, fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1;
      return;
    }
    const G = await import(DEV + 'asm-gen.js'), A = await import(DEV + 'assembly.js'), { makeRuntime } = await import(DEV + 'cs-all.js');
    const shipped = /^[a-z][a-z-]*$/.test(src) ? new URL(DEV + 'subassemblies/' + src + '.craft') : null;
    const file = shipped && fs.existsSync(shipped) ? shipped : src;
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { throw new Usage(`Cannot read ${src}: give a script file, or wardrobe, shelf-unit or hinged-lid-frame.`); }
    const lang = /\.lua$/i.test(src) ? 'lua' : /\.py$/i.test(src) ? 'python' : /\.ts$/i.test(src) ? 'ts' : 'craft';
    const given = Object.fromEntries((opt.set || []).map(splitAssign));
    const { values, unknown } = G.valuesFromText(lang, text, given);
    if (unknown.length) throw new Usage(`The script has no value "${unknown[0]}"; it has: ${G.parseDeclared(lang, text).inputs?.map((d) => d.key).join(', ')}.`);
    const rt = makeRuntime({});
    let kern = null;
    if (lang === 'ts') { const { default: Module } = await import(pathToFileURL(path.join(VENDOR, 'manifold-3d/current/manifold.js')).href); kern = await Module(); kern.setup(); }
    const r = await G.runScript({ run: (source, o) => rt.run(source, o) }, { lang, text, values, kernel: kern });
    if (!r.ok) throw Object.assign(new Error(`${src}${r.error.line ? ':' + r.error.line : ''}: ${r.error.message}`), { problem: true });
    const asm = A.newAssembly(path.basename(opt.out).replace(/\.partcraft-asm\.json$/i, ''));
    const title = path.basename(String(src)).replace(/\.[^.]+$/, '');
    let made;
    try { made = G.applyRecord(asm, r.record, { lang, text, title, values: r.values }); } catch (e) { throw Object.assign(new Error(e.message), { problem: true }); }
    fs.writeFileSync(opt.out, A.toJSON(asm));
    say(`${opt.out}: ${made.group.name}, ${asm.instances.length} parts, ${asm.joints.length} joints (${Object.entries(r.values).map(([k, v]) => k + '=' + v).join(' ')})`);
    finish(0, { file: opt.out, parts: asm.instances.length, joints: asm.joints.length, values: r.values });
  },

  // MW.941: a mesh file → an exact solid, a STEP file and a part script (mesh-solid.js, the same as Surfaces › Mesh to solid)
  async 'mesh-to-solid'(pos, opt) {
    const file = pos[0];
    if (!file) throw new Usage('partcraft mesh-to-solid <file.stl|.obj|.ply|.3mf> [--step out.step] [--script out.pcscript] [--report]');
    const MI = await import(DEV + 'meshimport.js'), MS = await import(DEV + 'mesh-solid.js'), X = await import(DEV + 'export.js'), N = await import(DEV + 'nurbs/index.js'), K = await import(DEV + 'kernel.js');
    const { t } = I18N;
    const up = String(opt.up ?? 'z').toLowerCase();
    if (up !== 'z' && up !== 'y') throw new Usage('--up is z or y.');
    const tol = opt.tol === undefined ? 0 : Number(opt.tol);
    if (opt.tol !== undefined && !(tol >= 0.001 && tol <= 10)) throw new Usage('--tol is a length in mm from 0.001 to 10.');
    let read;
    try { read = await MI.readMeshFile(fs.readFileSync(file), path.basename(file)); } catch (e) { throw e.code === 'ENOENT' ? new Usage(`Cannot read ${file}: no such file`) : Object.assign(new Error(`${file}: ${e.code ? t(e.code, e.vars) : e.message}`), { problem: true }); }
    const k = MI.UNITS[read.unit] ?? 1, P0 = read.positions, positions = new Float64Array(P0.length);
    for (let i = 0; i < P0.length; i += 3) { const x = P0[i] * k, y = P0[i + 1] * k, z = P0[i + 2] * k; positions.set(up === 'z' ? [x, z, -y] : [x, y, z], i); }
    const name = path.basename(file).replace(/\.[A-Za-z0-9]+$/, '') || 'part';
    const stepFile = opt.step ?? (opt.script ? opt.script.replace(/\.[A-Za-z0-9]+$/, '') + '.step' : null);
    const { default: Module } = await import(pathToFileURL(path.join(VENDOR, 'manifold-3d/current/manifold.js')).href);
    const M = await Module(); M.setup();
    const ex = await (await registry()).open('exact');
    const res = await MS.meshToSolid({ positions, indices: read.indices }, {
      N, P, K, M, partToScript: SC.partToScript, t, tol, name, stepName: stepFile ? path.basename(stepFile) : undefined,
      step: async (part) => { const text = await ex.step(part, 'AP242'); return { ok: !!text, text }; },
      faceted: (m, nm) => X.stepFaceted(m, nm).text,
      meshPart: (nm, m) => { const p = P.newPart(nm), fixed = MI.repairMesh(m); P.addFeature(p, 'import', { file: path.basename(file), mesh: MI.encodeMesh(fixed), units: 'mm', up: 'y', op: 'add', report: fixed.report }); return p; },
    });
    const written = [];
    // one import line names the STEP file, so the script brings the STEP file with it
    const needStep = res.step && stepFile && (opt.step || res.kind === 'import');
    if (needStep) { fs.writeFileSync(stepFile, res.step); written.push(stepFile); }
    if (opt.script) { fs.writeFileSync(opt.script, res.script); written.push(opt.script); }
    const lines = MS.reportText(res, t), faces = MS.faceText(res, t);
    if (JSON_OUT) process.stdout.write(JSON.stringify({ ok: res.ok, kind: res.kind, why: res.why, stepKind: res.stepKind, fit: res.fit, features: res.features, rebuilt: res.rebuilt, stitched: res.stitched, files: written, report: lines, faces }) + '\n');
    else process.stdout.write([...(opt.report || (!opt.step && !opt.script) ? [...lines, ...faces] : [res.kind === 'features' ? lines.at(-1) : lines.at(-2)]), ...written.map((f) => `wrote ${f}`)].join('\n') + '\n');
    process.exitCode = res.ok ? 0 : 1;
  },

  // MW.922: the names a script reaches faces, edges, bodies and parts by (topo-names.js: the same ones the app shows on hover)
  async names(pos, opt) {
    const FE = await import(DEV + 'feature-edit.js');
    const file = pos[0];
    let asm = null;
    if (file && !/\.pcscript$/i.test(file)) {
      let text = null;
      try { text = fs.readFileSync(file, 'utf8'); } catch { /* readInput says why */ }
      if (text && /"format"\s*:\s*"partcraft-assembly"/.test(text)) asm = (await import(DEV + 'assembly.js')).readAssembly(text);
    }
    const of = async (part) => { const { k, r } = await regen(part, opt); return { ...FE.namesOf(part, r), kernel: k.kind, failing: failing(part, r) }; };
    const list = (title, items) => {
      say(`  ${title} (${items.length})`);
      const seen = new Map();
      for (const x of items) seen.set(x.name, (seen.get(x.name) || 0) + 1);
      for (const [name, n] of seen) say('    ' + name + (n > 1 ? `   (${n} of these)` : ''));
    };
    const tell = (d) => { list('bodies', d.bodies); list('faces', d.faces); list('edges', d.edges); for (const x of d.failing) say(`  failing: ${x.feature}: ${x.message}`); };
    if (asm) {
      const parts = asm.instances.map((i) => ({ name: i.name, definition: asm.parts[i.part].name }));
      const definitions = [];
      for (const [pid, p] of Object.entries(asm.parts)) definitions.push({ name: p.name, id: pid, ...(await of(p.part)) });
      say(`${asm.name}  (assembly)`);
      list('parts', parts);
      for (const d of definitions) { say(d.name); tell(d); }
      return finish(definitions.some((d) => d.failing.length) ? 1 : 0, { name: asm.name, parts, definitions });
    }
    const L = readInput(file);
    const d = await of(L.part);
    say(`${L.part.name}  (part)`);
    list('parts', d.parts);
    tell(d);
    for (const w of L.warnings) say('warning: ' + w);
    finish(d.failing.length ? 1 : 0, d);
  },

  async info(pos, opt) {
    const L = readInput(pos[0]);
    const part = L.part;
    const rep = PP.paramsReport(part);
    let built = null, fails = [], note = null;
    const data = { name: part.name, fileVersion: P.fileVersion(part), features: [], parameters: rep.vars.length, equations: rep.links.length, rollback: PP.rollbackWords(part), warnings: L.warnings };
    if (!opt['no-build']) { const { k, r } = await regen(part, opt); built = r; fails = failing(part, r); note = k.note; data.kernel = k.kind; data.solid = statsOf(r); data.failing = fails; if (note) data.note = note; }
    say(`${part.name}  (PartCraft file version ${data.fileVersion})`);
    const n = part.features.length, b = part.rollback === null ? n : part.rollback;
    part.features.forEach((f, i) => {
      if (i === b && b < n) say('  ── rollback bar ──');
      const st = built?.results.get(f.id);
      const flag = f.suppressed ? 'suppressed' : st?.status === 'error' ? 'ERROR ' + st.message : st?.status === 'skipped' ? 'not built: ' + st.message : st?.status === 'rolled' ? 'rolled back' : f.type === 'sketch' && st?.solve ? st.solve.status + (st.solve.status === 'under' ? ` (${st.solve.dof} DOF)` : '') : '';
      data.features.push({ id: f.id, name: f.name, type: f.type, status: f.suppressed ? 'suppressed' : st?.status || null, message: st?.message || null });
      say(`  ${String(i + 1).padStart(3)}  ${f.name.padEnd(18)} ${P.FEATURE_LABELS[f.type].padEnd(16)} ${flag}`);
    });
    say(`Parameters: ${rep.vars.length}, equations: ${rep.links.length}. ${data.rollback}`);
    if (data.solid) { const s = data.solid; const size = s.bbox ? s.bbox.max.map((v, i) => fmt(+(v - s.bbox.min[i]).toFixed(6))).join(' × ') : '—'; say(`Solid (${data.kernel} kernel): volume ${s.volume.toFixed(6)} mm³, area ${s.area.toFixed(4)} mm², size ${size} mm, ${s.bodies} bod${s.bodies === 1 ? 'y' : 'ies'}.`); }
    if (part.expects && part.expects.length) {   // 0.13 MW.52
      const res = built ? EX.evaluateExpects(part, built) : [];
      data.expects = part.expects.map((e, i) => ({ id: e.id, what: EX.describe(e, PR.evaluateVars(part.params || PR.emptyParams()).values), ok: res[i] ? res[i].ok : null, value: res[i] ? res[i].value : null, text: res[i] ? res[i].text : null }));
      say(`Expectations: ${data.expects.length}${built ? '' : ' (not built: --no-build)'}`);
      for (const x of data.expects) say(`  ${x.ok === true ? 'met       ' : x.ok === false ? 'NOT MET   ' : 'not measured'.padEnd(10)} ${x.text || x.what}`);
    }
    if (note) say(note);
    for (const w of L.warnings) say('warning: ' + w);
    finish(fails.length ? 1 : 0, data);
  },

  async params(pos) {
    const L = readInput(pos[0]);
    const rep = PP.paramsReport(L.part);
    say(rep.vars.length ? 'Parameters' : 'No parameters.');
    for (const v of rep.vars) say(`  ${v.name.padEnd(16)} = ${v.expr.padEnd(24)} ${v.error ? 'ERROR ' + v.error : '→ ' + fmt(v.value)}${v.note ? '   # ' + v.note : ''}`);
    if (rep.links.length) say('Equations');
    for (const l of rep.links) say(`  ${l.name.padEnd(22)} = ${l.expr.padEnd(24)} ${l.error ? 'ERROR ' + l.error : '→ ' + fmt(l.result)}${l.error ? '' : `   (${l.label})`}`);
    const bad = rep.vars.some((v) => v.error) || rep.links.some((l) => l.error);
    finish(bad ? 1 : 0, { vars: rep.vars, links: rep.links.map((l) => ({ target: l.target, name: l.name, label: l.label, expr: l.expr, value: l.value, result: l.result, error: l.error })) });
  },

  async set(pos, opt) {
    const [file, ...list] = pos;
    if (!list.length) throw new Usage('partcraft set <part> name=value … (a parameter, or a number like Extrude1.depth).');
    const L = readInput(file);
    const out = outFor(file, opt, L);
    const a = assign(L.part, list);
    const ap = a.errors.length ? { moved: [], errors: [] } : applyAndReport(L.part);
    const errors = [...a.errors, ...ap.errors];
    for (const c of a.changes) say(c);
    for (const m of ap.moved) say('  driven: ' + m);
    for (const e of errors) say('error: ' + e);
    let written = [];
    if (!errors.length) { written = writePart(L.part, out); say(`Wrote ${written.join(', ')}.`); } else say('Nothing written.');
    finish(errors.length ? 1 : 0, { changes: a.changes, driven: ap.moved, errors, written });
  },

  async drive(pos, opt) {
    const [file, a] = pos;
    if (!a || pos.length > 2) throw new Usage('partcraft drive <part> <target|parameter>=<value> [--prefer <parameter>].');
    const [k, v] = splitAssign(a);
    const value = literal(v);
    if (value === null) throw new Usage(`drive takes a number ("${v}" is not one). To link a value to an expression use partcraft set ${k}==<expr>.`);
    const L = readInput(file);
    const out = outFor(file, opt, L);
    const part = L.part, p = PP.paramsOf(part);
    let r, label;
    if (PR.varByName(p, k)) { r = PR.driveVar(p, k, value, { prefer: opt.prefer || null }); label = k; }
    else {
      const key = PP.resolveTarget(part, k);
      if (!key) throw new Usage(`"${k}" is neither a parameter nor a number of this part. See partcraft params.`);
      const t = PP.partAdapter.targets(part).get(key);
      label = t.label;
      r = PR.driveBack(p, PP.partAdapter, part, key, value, { prefer: opt.prefer || null });
      if (r.ok && r.direct) { const vp = PR.valueProblem(t, value); if (vp) r = { ok: false, error: vp }; else { const from = t.get(); t.set(value); r = { ok: true, direct: true, from, to: value }; } }
    }
    PP.tidyParams(part);
    if (!r.ok) {
      say('error: ' + r.error);
      if (r.choices?.length) say(`Pick one with --prefer: ${r.choices.join(', ')}.`);
      finish(1, { error: r.error, choices: r.choices || [] });
      return;
    }
    const ap = applyAndReport(part);
    if (r.direct) say(`${label}: ${fmt(r.from)} → ${fmt(r.to)} (no equation drives it, so it was set directly).`);
    else if (r.link) say(`${label}: its equation was the constant ${r.from}; now = ${r.to}.`);
    else say(`${r.var}: ${fmt(r.from)} → ${fmt(r.to)}, so that ${label} = ${fmt(value)}.`);
    for (const m of ap.moved) say('  driven: ' + m);
    for (const e of ap.errors) say('error: ' + e);
    let written = [];
    if (!ap.errors.length) { written = writePart(part, out); say(`Wrote ${written.join(', ')}.`); } else say('Nothing written.');
    finish(ap.errors.length ? 1 : 0, { result: r, driven: ap.moved, errors: ap.errors, written });
  },

  async build(pos, opt) {
    const L = readInput(pos[0]);
    if (!opt.out && !opt['out-dir']) throw new Usage('build needs --out <file> (.step .stl .3mf .glb .usdz .usda .usdc .3dm .json .pcscript .swb), or --table t.csv --out-dir <dir>.');
    const part = L.part;
    const a = assign(part, opt.set);
    if (a.errors.length) { for (const e of a.errors) say('error: ' + e); finish(1, { errors: a.errors }); return; }
    let upTo = null;
    if (opt.upto) {
      const i = part.features.findIndex((f) => f.name === opt.upto || f.id === opt.upto);
      if (i < 0) throw new Usage(`There is no feature called "${opt.upto}".`);
      upTo = i + 1;
    }
    const jobs = [];
    if (opt.table) {
      if (!opt['out-dir']) throw new Usage('--table writes one file per row: give --out-dir <dir> (and --format step|stl|3mf|glb|json|pcscript|swb).');
      let csv;
      try { csv = fs.readFileSync(opt.table, 'utf8'); } catch (e) { throw new Usage(`Cannot read ${opt.table}: ${e.message}`); }
      let t;
      try { t = PR.readDesignTable(csv, PP.paramsOf(part)); } catch (e) { t = { ok: false, error: e.message }; }
      if (!t.ok) { say('error: ' + t.error); finish(1, { errors: [t.error] }); return; }
      const ext = (opt.format || (opt.out ? path.extname(opt.out).slice(1) : 'step')).toLowerCase();
      fs.mkdirSync(opt['out-dir'], { recursive: true });
      const used = new Set();
      for (const row of t.rows) {
        let base = row.name.replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'row';
        let name = base, i = 2; while (used.has(name)) name = `${base} (${i++})`;
        used.add(name);
        jobs.push({ row, file: path.join(opt['out-dir'], `${name}.${ext}`) });
      }
    } else jobs.push({ row: null, file: opt.out });
    usdUp(opt, jobs.map((j) => j.file));
    const results = [];
    let bad = false;
    for (const job of jobs) {
      const pt = structuredClone(part);
      let ap = job.row ? PP.applyPartParams(pt, { overrides: job.row.overrides }) : PP.applyPartParams(pt);
      if (job.row) PR.applyOverrides(pt.params, job.row.overrides);
      // 0.14 MW.145: the part's rules, per design-table row
      const ruleLines = [], breaches = [];
      if (job.row && pt.rules) {
        const r = CR.checkParams(pt.rules, pt.params, pt.features);
        for (const x of r.breaches) breaches.push(x.message);
        for (const x of r.setBy) ruleLines.push(`rule: ${x.target} set to ${x.value}: ${CR.messageOf(x.rule)}`);
        for (const x of r.offBy) ruleLines.push(`rule: ${pt.features.find((f) => f.id === x.target)?.name || x.target} turned off: ${CR.messageOf(x.rule)}`);
        for (const c of r.conflicts) ruleLines.push(`rule: the rules that set ${c.target} conflict; nothing was set`);
        const was = CR.checkParams(part.rules, part.params, part.features).off;
        for (const f of pt.features) { if (r.off.includes(f.id)) f.suppressed = true; else if (was.includes(f.id)) delete f.suppressed; }
        if (Object.keys(r.sets).length) PR.applyOverrides(pt.params, new Map(Object.entries(r.sets)));
        if (Object.keys(r.sets).length || r.off.length || was.length) ap = PP.applyPartParams(pt);
      }
      const res = { row: job.row?.name ?? null, file: job.file, errors: ap.errors.map((e) => `${e.where}: ${e.message}`), ...(breaches.length ? { breaches } : {}) };
      for (const x of breaches) say(`${job.row.name}: breaks a rule: ${x}`);
      for (const x of ruleLines) say(`${job.row.name}: ${x}`);
      if (breaches.length && opt['strict-rules']) { bad = true; res.errors.push(...breaches); results.push(res); say(`${job.row.name}: error: not built (--strict-rules)`); continue; }
      if (ap.errors.length) { bad = true; results.push(res); say(`${job.row ? job.row.name + ': ' : ''}error: ${res.errors.join('; ')}`); continue; }
      try {
        const w = await writeOutput(pt, job.file, opt, upTo);
        Object.assign(res, w);
        if (w.failing.length) bad = true;
        say(`${job.row ? job.row.name + ': ' : ''}wrote ${w.written.join(', ')}${w.solid ? ` — volume ${w.solid.volume.toFixed(6)} mm³ (${w.kernel} kernel)` : ''}`);
        for (const f of w.failing) say(`  failing: ${f.feature}: ${f.message}`);
        for (const n of w.notes) say('  note: ' + n);
      } catch (e) { bad = true; res.errors.push(e.message); say(`${job.row ? job.row.name + ': ' : ''}error: ${e.message}`); }
      results.push(res);
    }
    for (const w of L.warnings) say('warning: ' + w);
    finish(bad ? 1 : 0, { results, warnings: L.warnings });
  },

  async variants(pos, opt) {
    if (!opt['out-dir'] && !opt.zip) throw new Usage('variants needs --out-dir <dir> (one file each) or --zip <file.zip>.');
    const L = readInput(pos[0]);
    const V = await import(DEV + 'variants.js');
    const formats = opt.formats ? String(opt.formats).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) : V.PACK_FORMATS;
    const bad = formats.filter((f) => !V.PACK_FORMATS.includes(f));
    if (bad.length) throw new Usage(`--formats takes ${V.PACK_FORMATS.join(', ')} (not ${bad.join(', ')}).`);
    const names = opt.only ? String(opt.only).split(',').map((x) => x.trim()).filter(Boolean) : null;
    const k = await kernel(opt.kernel || L.part.kernel);
    if (opt['face-names']) (await import(DEV + 'step-face-names.js')).facePref.set({ names: true });   // MW.1378
    const res = await V.buildPack(L.part, {
      names, formats, item: !opt['no-item'],
      build: async (p) => k.build(p),
      step: k.step ? async (p) => { const s = await k.step(p, opt.format === 'ap214' ? 'AP214' : 'AP242'); if (s === null) throw new Error('Exact Solids cannot write this variant as STEP; build it with --kernel mesh.'); return s; } : null,
    });
    if (k.note) res.notes.unshift(k.note);
    for (const w of L.warnings) say('warning: ' + w);
    for (const p of res.problems) say(`${p.name ? p.name + ': ' : ''}error: ${p.error}`);
    if (res.files.length) {
      if (opt['out-dir']) {
        fs.mkdirSync(opt['out-dir'], { recursive: true });
        for (const f of res.files) fs.writeFileSync(path.join(opt['out-dir'], f.name), f.data);
        say(`Wrote ${res.files.length} files for ${res.variants.length} variants to ${opt['out-dir']}.`);
      }
      if (opt.zip) { fs.writeFileSync(opt.zip, V.packZip(res)); say(`Wrote ${opt.zip}: ${res.files.length} files for ${res.variants.length} variants.`); }
    }
    for (const n of res.notes) say('note: ' + n);
    finish(res.problems.length || !res.variants.length ? 1 : 0, { variants: res.variants, problems: res.problems, notes: res.notes, files: res.files.map((f) => f.name) });
  },

  async script(pos, opt) {
    const [file] = pos;
    if (!file || !opt.out) throw new Usage('partcraft script <in.pcscript> -o <part.partcraft.json>.');
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new Usage(`Cannot read ${file}: ${e.message}`); }
    const dir = path.dirname(path.resolve(file));
    let r;
    try { r = SC.scriptToPart(text, { readFile: (p) => fs.readFileSync(path.resolve(dir, p), 'utf8') }); } catch (e) {
      if (!(e instanceof SC.ScriptError)) throw e;
      for (const x of e.errors) say(`${file}:${x.line ?? ''}: ${x.message}`);
      finish(1, { errors: e.errors });
      return;
    }
    const written = writePart(r.part, opt.out);
    for (const w of r.warnings) say(`${file}:${w.line ?? ''}: warning: ${w.message}`);
    say(`Wrote ${written.join(', ')}: ${r.part.features.length} features, ${r.part.params?.vars.length || 0} parameters, ${r.part.params?.links.length || 0} equations.`);
    finish(0, { written, warnings: r.warnings, features: r.part.features.length });
  },

  async grammar(pos, opt) {
    if (pos.length) throw new Usage('partcraft grammar [--out-dir <dir>].');
    const dir = opt['out-dir'] || '.';
    fs.mkdirSync(dir, { recursive: true });
    const written = [];
    for (const f of (await import(DEV + 'script-grammar.js')).grammarFiles()) { const p = path.join(dir, f.name); fs.writeFileSync(p, f.text); written.push(p); }
    say(`Wrote ${written.join(', ')}.`);
    finish(0, { written });
  },
  async schema(pos, opt) { await (await import('./schemacmd.mjs')).schemaCommand({ DEV, I18N, Usage, say, finish }, pos, opt); },   // 0.16 MW.1809
  async guides(pos) {
    if (pos.length > 1) throw new Usage('partcraft guides [<name>].');
    const { SCRIPT_GUIDES } = await import(DEV + 'script-ref-tools.js');   // one source: the text an assistant reads in the app
    const names = SCRIPT_GUIDES.map((g) => g.name);
    if (!pos.length) {
      const wide = Math.max(...names.map((n) => n.length));
      for (const g of SCRIPT_GUIDES) say(`${g.name.padEnd(wide)}  ${g.title}`);
      finish(0, { guides: SCRIPT_GUIDES.map(({ name, title }) => ({ name, title })) });
      return;
    }
    const g = SCRIPT_GUIDES.find((x) => x.name === pos[0]);
    if (!g) throw new Usage(`No guide "${pos[0]}". Guides: ${names.join(', ')}.`);
    const rem = { ts: '//', lua: '--' }[g.language] || '%';   // the comment mark of the example's own language, so the saved output runs
    say(`${rem} ${g.title}`);
    say(`${rem} ${g.text}`);
    say();
    say(g.script.replace(/\n$/, ''));
    finish(0, { guide: g });
  },
  async 'to-script'(pos, opt) {
    const [file] = pos;
    if (!file || !opt.out) throw new Usage('partcraft to-script <part> -o <x.pcscript> [--exact] [--chain].');
    const L = readInput(file);
    let s;
    try { s = SC.partToScript(L.part, { exact: !!opt.exact, chain: !!opt.chain }); } catch (e) { throw e instanceof SC.ScriptError ? Object.assign(e, { problem: true }) : e; }
    fs.writeFileSync(opt.out, s.text);
    const written = [opt.out];
    for (const f of s.files) { const p = path.join(path.dirname(opt.out), f.name); fs.writeFileSync(p, f.text); written.push(p); }
    say(`Wrote ${written.join(', ')} (${s.text.split('\n').length - 1} lines).`);
    finish(0, { written });
  },

  async rollback(pos, opt) { return roll(pos, opt, -1); },
  /** 0.16 MW.1131: one view of the part's drawing alone at true size, as DXF, SVG or DWG (the app's own drawing code, no second hidden-line routine). */
  async drawing(pos, opt) {
    const [file] = pos;
    if (!file || pos.length > 1) throw new Usage('partcraft drawing <part> --out <file.dxf|.svg|.dwg> [--view front] [--no-hidden] [--tangent on|thin|off] [--overwrite].');
    if (!opt.out) throw new Usage('drawing needs --out <file.dxf|.svg|.dwg>.');
    const format = path.extname(opt.out).slice(1).toLowerCase();
    if (!['dxf', 'svg', 'dwg'].includes(format)) throw new Usage('--out ends in .dxf, .svg or .dwg.');
    if (opt.tangent !== undefined && !['on', 'thin', 'off'].includes(opt.tangent)) throw new Usage('--tangent is on, thin or off.');
    const problem = (m) => Object.assign(new Error(m), { problem: true });
    const L = readInput(file), part = L.part;
    if (fs.existsSync(opt.out) && !opt.overwrite) throw problem(`${opt.out} already exists: add --overwrite to replace it.`);
    const DM = await import(DEV + 'drawing-model.js'), D = await import(DEV + 'drawing.js'), VA = await import(DEV + 'drawing-view-alone.js'), B = await import(DEV + 'bodies.js'), K = await import(DEV + 'kernel.js');
    const d = JSON.parse(JSON.stringify(part.drawing || { section: null, detail: null, notes: [], rings: true }));
    const name = opt.view === undefined ? 'front' : String(opt.view);
    if (name === 'current') throw problem('--view current is the 3D view on the screen, and the command line has no screen: name a view (front, top, right, left, back, bottom, iso or one of the drawing\'s own), or use Export > Current view as flat lines in the app.');
    const std = ['front', 'top', 'right', 'iso'], more = ['left', 'back', 'bottom'];
    let id = null;
    if (std.includes(name) || DM.addedView(d, name)) id = name;
    else id = (d.views || []).find((v) => v.type === 'standard' && v.std === name)?.id || null;
    if (!id && !more.includes(name)) throw problem(`there is no view "${name}": front, top, right, left, back, bottom, iso${(d.views || []).length ? ' or one of the drawing\'s own (' + d.views.map((v) => v.id).join(', ') + ')' : ''}.`);
    const { default: Module } = await import(pathToFileURL(path.join(VENDOR, 'manifold-3d/current/manifold.js')).href);
    const M = await Module(); M.setup();
    let regenOut = null, mesh = null;
    try { regenOut = K.regenerate(part, M); mesh = B.exportBodies(part, regenOut, { hidden: false }).mesh; } catch (e) { throw problem(`the part does not build: ${e.message}`); }
    if (!mesh || !mesh.positions?.length || !mesh.indices?.length) throw problem('the part has no solid to draw.');
    if (!id) id = DM.addView(d, { type: 'standard', std: name });
    DM.setLayout(d, id, { hidden: null });   // a view the drawing took off the sheet is the one asked for
    if (!part.drawing) for (const k of std) if (k !== id) DM.setLayout(d, k, { hidden: true });   // the default drawing: this view alone to lay out
    const set = await VA.withViewOverrides(d, id, { hiddenLines: opt['no-hidden'] ? false : undefined, tangent: opt.tangent });
    let data, sheets;
    try {
      data = D.meshViews(mesh, { M, section: set.section || null, drawing: set, faces: regenOut.faces });
      sheets = D.composeSheets(data, { name: part.name || 'Part', date: new Date(), drawing: set });
    } catch (e) { throw problem(`the drawing could not be made: ${e.message}`); }
    const q = sheets.find((x) => x.viewLines?.[id]);
    if (!q) throw problem(`the view "${name}" has no room on the sheet.`);
    let f;
    try { f = await VA.viewFile(q, id, format, { title: part.name || '' }); } catch (e) { throw problem(e.message); }
    fs.writeFileSync(opt.out, f.bytes);
    const w = Math.round(f.w * 1e4) / 1e4, h = Math.round(f.h * 1e4) / 1e4;
    say(`Wrote ${opt.out}: the ${name} view alone, ${w} x ${h} mm${opt['no-hidden'] ? ', hidden lines left out' : ''}.`);
    finish(0, { written: [opt.out], view: id, width: w, height: h, format });
  },

  /** 0.14 MW.391, 0.16 MW.950: the Open report of any file PartCraft opens, or the one kept in a part file; exit 1 on errors, 0 otherwise. */
  async diff(pos, opt) {   // 0.16 MW.1806: the designs of two files, step by step
    if (pos.length !== 2) throw new Usage('partcraft diff <a> <b> [--ids] [--json]');
    const D = await import(DEV + 'restore-diff.js');
    const t = (k, v) => I18N.t(k, v);
    const read = async (file) => {
      const problem = (m) => Object.assign(new Error(m), { problem: true });
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw problem(`Cannot read ${file}: no such file`);
      let part;
      if (/\.(json|pcscript)$/i.test(file) || SC.looksLikeScript(fs.readFileSync(file, 'utf8'))) part = readInput(file).part;
      else {
        let got;
        try { got = await openFile(file); } catch (e) { throw problem(e.message); }
        // a body brought in is one step, not the history of how it was made
        if (!got.part || got.part.features.every((f) => f.type === 'import')) throw problem(t('restore.diff.cli.no_history', { file }));
        part = got.part;
      }
      return D.normalize(P.toJSON(part));
    };
    const [a, b] = [await read(pos[0]), await read(pos[1])];
    const d = D.diffParts(a, b, { ids: !!opt.ids });
    const same = D.isSame(d);
    if (JSON_OUT) return finish(same ? 0 : 1, { a: pos[0], b: pos[1], same, ...d });
    if (same) { say(t('restore.diff.cli.same')); return finish(0, {}); }
    const names = opt.ids ? [a, b] : [b, { features: d.lost || [] }];
    const name = (s) => D.pretty(s, ...names);
    const show = (v, unit) => D.showValue(v, unit, { name });
    const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const line = (v, lead) => {
      if (v.then === undefined && v.now === undefined) return say(lead + v.label);
      if (obj(v.then) && obj(v.now)) {   // only what differs inside
        for (const k of new Set([...Object.keys(v.then), ...Object.keys(v.now)])) {
          if (JSON.stringify(v.then[k]) !== JSON.stringify(v.now[k])) say(`${lead}${v.label} ${k}: ${show(v.then[k], v.unit)} → ${show(v.now[k], v.unit)}`);
        }
        return;
      }
      say(`${lead}${v.label}: ${show(v.then, v.unit)} → ${show(v.now, v.unit)}`);
    };
    for (const s of d.steps) {
      if (s.state === 'same') continue;
      say(`${t('restore.diff.state.' + s.state)}  ${s.kind}  ${s.name}${s.moved && s.state === 'changed' ? ' (' + t('restore.diff.also_moved') + ')' : ''}`);
      for (const v of s.values) line(v, '    ');
      if (s.more) say('    ' + t('restore.diff.more_relations', { n: s.more }));
    }
    for (const g of ['named', 'materials', 'configs', 'other']) {
      if (!d[g].length) continue;
      say(t('restore.diff.group.' + g));
      for (const v of d[g]) line(v, '    ');
    }
    say(t('restore.diff.counts', d.counts));
    finish(1, {});
  },
  async report(pos, opt) {
    if (!pos[0] || pos.length > 1) throw new Usage('report <file> [--json]');
    const OR = await import(DEV + 'open-report.js'), F = await import(DEV + 'open-formats.js');
    let rep, row;
    if (/\.json$/i.test(pos[0])) {
      let bytes;
      try { bytes = fs.readFileSync(pos[0]); } catch (e) { throw new Usage(`Cannot read ${pos[0]}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`); }
      try { rep = P.readPart(bytes.toString('utf8')).openReport; } catch (e) { throw Object.assign(new Error(`${pos[0]}: ${e.message}`), { problem: true }); }
      if (!rep) throw Object.assign(new Error('this part file keeps no Open report'), { problem: true });
      row = F.formatById('partcraft');
    } else ({ report: rep, row } = await openFile(pos[0]));
    const support = { id: row.id, format: row.label, level: row.level, tested: row.tested };
    const pr = OR.hasProblems(rep);
    if (JSON_OUT) return finish(pr.errors ? 1 : 0, { report: rep, support });
    const text = OR.reportText(rep).trimEnd();
    say(rep.level ? text : text + '\n' + supportLine(OR, support));
    finish(pr.errors ? 1 : 0, { report: rep, support });
  },
  /** 0.16 MW.950: every format the command line reads or writes, with its support level (dev/open-formats.js). */
  async formats(pos) {
    if (pos.length) throw new Usage('formats [--json]');
    const F = await import(DEV + 'open-formats.js');
    const list = F.formatList();
    if (JSON_OUT) return finish(0, { formats: list });
    const cells = [['Format', 'Extensions', 'Read: support level', 'Testing', 'Write'], ...list.map((f) => [f.format, f.extensions.join(' '),
      f.read ? I18N.t('open.level.' + f.read.level) : '-', f.read ? I18N.t('open.tested.' + f.read.tested) : '-', f.write ? I18N.t('open.write.' + f.write) : '-'])];
    const wide = cells[0].map((_, k) => Math.max(...cells.map((c) => c[k].length)));
    for (const c of cells) say(c.map((x, k) => x.padEnd(wide[k])).join('  ').trimEnd());
    finish(0, {});
  },
  /** 0.16 MW.950: a readable part file written in another format. */
  async convert(pos, opt) {
    if (pos.length !== 2) throw new Usage('convert <in> <out>   (.step .stp .stl .3mf .glb .usdz .usda .usdc .3dm .partcraft.json)');
    const [input, out] = pos;
    usdUp(opt, [out]);
    let asmText = null;   // MW.1695: an assembly goes to USD with its parts placed
    if (/\.json$/i.test(input)) { try { asmText = fs.readFileSync(input, 'utf8'); } catch { /* readInput says why */ } }
    if (asmText && /"format"\s*:\s*"partcraft-assembly"/.test(asmText)) return convertAssembly(input, asmText, out, opt);
    const F = await import(DEV + 'open-formats.js');
    const writer = F.writerByName(out);
    if (!/\.(obj|gltf)$/i.test(out) && (!writer || (writer.id === 'usd' && !USD_OUT.test(out)))) throw new Usage(`${out}: convert writes .step .stp .stl .3mf .obj .glb .gltf .usdz .usda .usdc .3dm or .partcraft.json.`);
    if (path.resolve(input) === path.resolve(out)) throw new Usage('convert: the output is the input file.');
    let got, part = null;
    if (/\.(json|pcscript)$/i.test(input)) part = readInput(input).part;
    else {
      got = await openFile(input);
      if (got.noBody) throw Object.assign(new Error(`${input}: nothing to convert: ${got.noBody}.`), { problem: true });
      part = got.part || null;
    }
    const notes = [];
    let written = [out], errors = 0;
    if (part) {
      // a body kept as triangles (a mesh, or a file read into one) is built by the mesh kernel, as the app builds it
      const mesh = !opt.kernel && part.features.some((f) => f.type === 'import' && f.mesh);
      if (mesh) opt.kernel = 'mesh';
      const r = await writeOutput(part, out, opt, null);
      written = r.written; notes.push(...r.notes.map((n) => (mesh ? n.replace(', as asked', '') : n)), ...r.failing.map((f) => `${f.feature}: ${f.message}`)); errors += r.failing.length;
    } else notes.push(...await writeMeshOutput(got, out, path.basename(input), opt));
    if (got) {
      const OR = await import(DEV + 'open-report.js');
      errors += OR.hasProblems(got.report).errors;
      for (const i of got.report.items) if (i.level !== 'note') notes.push(i.text);
      if (got.stepBytes && /\.(step|stp)$/i.test(out) && got.report.items.some((i) => i.code === 'reader.missing')) notes.push('The STEP keeps every body of the file, the open surfaces too.');
    }
    const support = got ? { id: got.row.id, format: got.row.label, level: got.row.level, tested: got.row.tested } : null;
    if (JSON_OUT) return finish(errors ? 1 : 0, { written, notes, support, size: got?.report.check.box ? got.report.check.box : null });
    say(`Wrote ${written.join(', ')}.`);
    if (support) say(supportLine(await import(DEV + 'open-report.js'), support));
    for (const n of notes) say(n);
    finish(errors ? 1 : 0, {});
  },
  async forward(pos, opt) { return roll(pos, opt, +1); },

  async check(pos, opt) {
    if (opt.report !== undefined) {
      if (opt['no-build']) throw new Usage('--report needs the part built: leave out --no-build.');
      if (opt.size !== undefined && !(Number.isInteger(Number(opt.size)) && Number(opt.size) >= 64 && Number(opt.size) <= 4096)) throw new Usage('--size is a whole number of pixels from 64 to 4096.');
      try { if (/assembly/.test(JSON.parse(fs.readFileSync(pos[0], 'utf8')).format)) throw new Usage('check --report takes one part; an assembly is not reported this way.'); } catch (e) { if (e instanceof Usage) throw e; }
    } else if (opt.size !== undefined || opt['no-step'] || opt['no-pictures']) throw new Usage('--size, --no-step and --no-pictures go with --report <dir>.');
    const L = readInput(pos[0]);
    const r = await lint(L.part, opt);
    let rep = null;
    if (opt.report !== undefined) rep = await makeReport(L, r, opt, pos[0]);
    if (rep) r.findings.push(...rep.findings);
    for (const w of L.warnings) r.findings.unshift({ level: 'warning', kind: 'script', where: pos[0], message: w });
    if (opt.strict) for (const f of r.findings) f.level = 'error';
    const errors = r.findings.filter((f) => f.level === 'error'), warnings = r.findings.filter((f) => f.level === 'warning');
    for (const f of r.findings) say(`${f.level.padEnd(7)} ${f.where}: ${f.message}`);
    if (r.note) say('note: ' + r.note);
    say(`${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}${opt.strict ? ' (--strict: every finding counts)' : ''}.`);
    if (rep) { say(`Report: ${rep.files.join(', ')}`); }
    finish(errors.length ? 1 : 0, { errors: errors.length, warnings: warnings.length, findings: r.findings, kernel: r.kernel || null, note: r.note || null, ...(rep ? { report: rep.json } : {}) });
  },

  async 'save-step'(pos, opt) {   // 0.14 MW.324: the part as it stood at a step, as a part of its own
    const [file] = pos;
    if (opt.step === undefined || !opt.out) throw new Usage('partcraft save-step <part> --step <name|n> --out <new.json>.');
    const L = readInput(file);
    if (/\.pcscript$/i.test(opt.out)) throw new Usage('save-step writes a .partcraft.json.');
    const at = STC.stepIndex(L.part, opt.step);
    if (at < 0) throw new Usage(`There is no step "${opt.step}" (the part has ${L.part.features.length}).`);
    let built = null;
    if (!opt['no-build']) { const pt = { ...L.part, rollback: at + 1 >= L.part.features.length ? null : at + 1 }; built = (await regen(pt, opt)).r; }
    const r = STC.stepCopy(L.part, at, { refuse: (f) => !!built && ['error', 'skipped'].includes(built.results.get(f.id)?.status) });
    if (!r.ok) { const m = I18N.t(r.reason, r.vars || {}); say(m); finish(1, { message: m }); return; }
    const written = writePart(r.part, opt.out);
    say(`Saved step ${r.at} of ${r.of} as "${r.name}". Wrote ${written.join(', ')}.`);
    finish(0, { step: r.at, of: r.of, name: r.name, written });
  },

  async run(pos, opt) {
    const lang = opt.lang === undefined ? null : ({ craft: 'craft', craftscript: 'craft', lua: 'lua', python: 'python', py: 'python', ts: 'ts', typescript: 'ts' })[String(opt.lang).toLowerCase()];
    if (lang === undefined) throw new Usage('--lang is craft, lua, python or ts.');
    const py = lang === 'python' || (!lang && /\.py$/i.test(pos[0] || ''));
    if (py && opt.new) throw new Usage('--new goes with TypeScript scripts (a Python script starts a new part when --part is left out).');
    return py ? runPython(pos, opt, lang) : runScript(pos, opt, lang);
  },
};

// ---------------------------------------------------------------- run: Python part scripts (pyrun.mjs)
const PY_OUT = ['.step', '.stp', '.stl', '.3mf', '.glb', '.usdz', '.usda', '.usdc', '.json', '.pcscript'];
const USD_OUT = /\.usd[zac]$/i;   // MW.1695
const MESH_OUT = /\.(stl|3mf|obj|glb|gltf)$/i;   // MW.1714
/** --up of a command whose outputs are USD: y or z (undefined = the format's default); refused when nothing USD is written. */
function usdUp(opt, outs) {
  if (opt.up === undefined) return undefined;
  const up = String(opt.up).toLowerCase();
  if (up !== 'y' && up !== 'z') throw new Usage('--up is y or z.');
  if (!outs.some((f) => USD_OUT.test(f) || MESH_OUT.test(f))) throw new Usage('--up goes with a .stl, .3mf, .obj, .glb, .gltf, .usdz, .usda or .usdc output.');
  return up;
}
async function runPython(pos, opt, lang = null) {
  if (opt.load.length || opt['save-ws'] || opt.lib) throw new Usage('--load, --save-ws and --lib go with CraftScript and Lua scripts, not with Python.');
  if (!lang && pos.some((f) => !/\.py$/i.test(f))) throw new Usage('Give Python scripts only, or CraftScript, Lua and TypeScript scripts only.');
  const formats = opt.format ? String(opt.format).split(',').map((x) => '.' + x.trim().toLowerCase().replace(/^\./, '')) : ['.step'];
  if (opt['out-dir'] && opt.outs.length) throw new Usage('Give --out or --out-dir, not both.');
  if (pos.length > 1 && opt.outs.length) throw new Usage('--out names the files of one script: with several scripts give --out-dir <dir> [--format step,stl].');
  if (!opt['out-dir'] && opt.format) throw new Usage('--format goes with --out-dir.');
  for (const e of [...opt.outs.map((f) => path.extname(f).toLowerCase()), ...(opt['out-dir'] ? formats : [])]) if (!PY_OUT.includes(e)) throw new Usage(`run writes ${PY_OUT.filter((x) => x !== '.stp').join(' ')} (not "${e || 'no ending'}").`);
  const budget = opt.budget === undefined ? 0 : Number(opt.budget);
  if (opt.budget !== undefined && !(budget > 0)) throw new Usage('--budget is a number of steps, e.g. 1e9.');
  usdUp(opt, [...opt.outs, ...(opt['out-dir'] ? formats : [])]);
  const names = pos.map((f) => path.basename(f).replace(/\.py$/i, ''));
  if (opt['out-dir'] && new Set(names).size !== names.length) throw new Usage('Two scripts have the same name: their files would overwrite each other.');
  const sources = pos.map((file) => { try { return fs.readFileSync(file, 'utf8'); } catch (e) { throw new Usage(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`); } });
  const { runPartScript } = await import('./pyrun.mjs');
  const results = [];
  let bad = false;
  for (let i = 0; i < pos.length; i++) {
    const file = pos[i];
    let printed = '';
    const r = await runPartScript({ source: sources[i], file, part: opt.part ? readInput(opt.part).part : null, budget,
      out: (stream, text) => { if (stream === 'out') { if (JSON_OUT) printed += text; else process.stdout.write(text); } else process.stderr.write(text); } });
    const res = { script: file, ok: r.ok, features: r.part.features.length, printed: JSON_OUT ? printed : undefined, files: [] };
    results.push(res);
    if (!r.ok) {
      bad = true; res.error = r.error;
      if (!JSON_OUT) process.stderr.write(`${path.basename(file)}${r.error.line ? ':' + r.error.line : ''}: error: ${r.error.message}\n`);
      continue;
    }
    const files = opt['out-dir'] ? formats.map((e) => path.join(opt['out-dir'], names[i] + e)) : opt.outs;
    if (opt['out-dir']) fs.mkdirSync(opt['out-dir'], { recursive: true });
    for (const f of files) {
      try {
        const w = await writeOutput(r.part, f, opt, null);
        if (w.failing.length) bad = true;
        res.files.push(...w.written);
        say(`wrote ${w.written.join(', ')}${w.solid ? ` — volume ${w.solid.volume.toFixed(6)} mm³ (${w.kernel} kernel)` : ''}`);
        for (const x of w.failing) say(`  failing: ${x.feature}: ${x.message}`);
        for (const n of w.notes) say('  note: ' + n);
      } catch (e) { bad = true; res.ok = false; res.error = { message: e.message }; process.stderr.write(`${f}: error: ${e.message}\n`); }
    }
    say(`${path.basename(file)}: ${r.part.features.length} features.`);
  }
  finish(bad ? 1 : 0, { results });
}

// ---------------------------------------------------------------- run: CraftScript / Lua in Node (same runtime as the Script workspace)
async function runScript(pos, opt, lang = null) {
  const [file] = pos;
  if (!lang && pos.some((f) => /\.py$/i.test(f))) throw new Usage('Give Python scripts only, or CraftScript, Lua and TypeScript scripts only.');
  if (!file) throw new Usage('partcraft run <script.craft|.lua|.ts> […more] [--lang craft|lua|ts] [--part file] [--load name=file …] [--save-ws out.h5] [--budget steps] [--lib dir] [--no-check].');
  const sources = pos.map((f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { throw new Usage(`Cannot read ${f}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`); } });
  const CS = await import(DEV + 'cs-all.js');
  const dir = path.dirname(path.resolve(file));
  const libDirs = [dir, ...(opt.lib ? [path.resolve(opt.lib)] : []), path.join(REPO, 'public_html/assets/apps/partcraft/dev/craftlib')];
  const library = (name) => {
    for (const d of libDirs) for (const ext of ['.craft', '.m', '.lua']) {
      const p = path.join(d, name + ext);
      if (fs.existsSync(p) && path.resolve(p) !== path.resolve(file)) return { source: fs.readFileSync(p, 'utf8'), file: path.relative(process.cwd(), p), lang: ext === '.lua' ? 'lua' : 'craft' };
    }
    return null;
  };
  // MW.1422: a TypeScript script's `part` calls add steps to a part (--part, else a new one) that --out saves
  const isTs = (f) => (lang || CS.languageForFile(f)) === 'ts';
  const anyTs = pos.some(isTs);
  if (opt.new && !anyTs) throw new Usage('--new goes with TypeScript scripts that use `part`.');
  if (opt.new && opt.part) throw new Usage('Give --new or --part, not both.');
  const outs = anyTs ? opt.outs : [];
  for (const f of outs) if (!PY_OUT.includes(path.extname(f).toLowerCase())) throw new Usage(`run writes ${PY_OUT.filter((x) => x !== '.stp').join(' ')} (not "${path.extname(f) || 'no ending'}").`);
  usdUp(opt, outs);
  let doc = null;   // the part the steps go on
  if (opt.part) doc = readInput(opt.part).part;
  // what part() / param() read: the solid and parameters of the part as it is now
  const handPart = async (d, required) => {
    let part = null, built = null;
    const params = {};   // the part's parameters for param() / params() (0.5 WL.30)
    if (d) {
      const r = d.features.length || required ? (await regen(d, opt)).r : null;
      built = r?.mesh?.indices?.length ? r : null;
      if (built) part = CS.IO.modelFromMesh(r.mesh, { source: 'part', ref: d.name });
      else if (required) throw new Error(`${opt.part}: the part has no solid to hand to the script.`);
      if (d.params) for (const [k, v] of PR.evaluateVars(d.params).values) if (Number.isFinite(v)) params[k] = v;
    }
    const { partStep, modelStep } = await import(DEV + 'step-script.js');   // MW.1549: save('x.step')
    const step = { part: (o) => { if (!d || !built) throw new Error('There is no part to save: give --part.'); return partStep(d, built, o); }, model: (mesh, name, o) => modelStep(mesh, name, o) };
    CS.IO.setIoHost(CS.IO.nodeFs(null, { part, params, step }));
  };
  await handPart(doc, !!opt.part && !anyTs);   // an empty or solid-less part is a fine start for a script that adds steps
  const shown = new Map();
  let lastShown = null;
  const budget = opt.budget === undefined ? 2e9 : Number(opt.budget);
  if (!(budget > 0)) throw new Usage('--budget is a number of steps, e.g. 1e9.');
  const rt = CS.makeRuntime({
    budget,
    library,
    onPrint: (t) => { if (JSON_OUT) lines.push(t); else process.stdout.write(t); },
    onDisplay: (cmd) => {
      const kind = cmd.show ? 'show ' + cmd.show : Object.keys(cmd).find((k) => k !== 'opts') || 'display';
      shown.set(kind, (shown.get(kind) || 0) + 1);
      const v = cmd.image ?? cmd.table ?? cmd.value ?? (cmd.plot ? cmd.plot.y : null);
      lastShown = { kind, size: v && typeof v === 'object' && v.shape ? v.shape.join('×') : null };
    },
  });
  for (const a of opt.load) {
    const i = a.indexOf('=');
    if (i <= 0) throw new Usage(`--load takes name=file (got "${a}").`);
    const name = a.slice(0, i), f = a.slice(i + 1);
    await CS.IO.prepareIo(f);
    try { rt.ws.set(name, CS.IO.loadFile(f, {}, 1)); } catch (e) { const err = new Error(`--load ${a}: ${e.message}`); err.problem = true; throw err; }
  }
  // several scripts run one after another in one workspace; the first that fails ends the batch
  let r = null, at = file, steps = 0, ms = 0;
  let session = null, refused = null, stepCount = 0, changedCount = 0;
  // MW.1613: what a script's `part` reads: the part as it is now (the given one, the one made so far, or a new empty one)
  let picture = null;
  if (anyTs) { const { partPicture } = await import(DEV + 'cs-ts-picture.js'); picture = () => partPicture(doc || P.newPart('part')); }
  const added = [];
  for (let i = 0; i < pos.length; i++) {
    at = pos[i];
    r = await rt.run(sources[i], { file: path.basename(at), lang: lang || CS.languageForFile(at) || 'craft', typeCheck: !opt['no-check'], partApplies: isTs(at), ...(isTs(at) ? { partPicture: picture() } : {}) });
    steps += r.steps; ms += r.ms;
    if (!r.ok) break;
    if (r.partSteps) {   // applied before the next script starts
      session ||= await stepSession(doc || P.newPart(path.basename(at).replace(/\.[^.]+$/, '')), opt, outs);
      const a = await session.apply(r.partSteps, r.partStamp ?? null);
      if (!a.ok) { refused = { file: path.basename(at), line: a.line, message: a.message.replace(/ Pass allow_failure to keep a failing feature\./, '') }; break; }
      doc = session.part(); stepCount += a.count; changedCount += a.changed; added.push(...a.added);
      if (i + 1 < pos.length) await handPart(doc, false);
    }
  }
  r = { ...r, steps, ms };
  const summary = [...shown].map(([k, n]) => `${n} × ${k}`).join(', ');
  if (summary && !JSON_OUT) process.stdout.write(`[display: ${summary}${lastShown && lastShown.size ? `; last ${lastShown.kind} ${lastShown.size}` : ''}]\n`);
  let saved = null;
  if (opt['save-ws'] && !refused) {
    const fields = {};
    for (const [k, v] of rt.ws.map) if (v && v.t !== 'func') fields[k] = v;
    await CS.IO.prepareIo(opt['save-ws']);
    if (/\.h5$|\.hdf5$/i.test(opt['save-ws'])) await CS.IO.loadH5();
    CS.IO.saveFile(opt['save-ws'], { t: 'struct', fields }, {});
    saved = opt['save-ws'];
    if (!JSON_OUT) process.stdout.write(`Saved ${Object.keys(fields).length} variable${Object.keys(fields).length === 1 ? '' : 's'} to ${saved}.\n`);
  }
  if (!r.ok) {
    const e = r.error;
    const where = `${e.file || path.basename(at)}${e.line ? ':' + e.line + (e.col ? ':' + e.col : '') : ''}`;
    if (!JSON_OUT) {
      process.stderr.write(`${where}: ${e.stopped ? '' : 'error: '}${e.message}\n`);
      for (const f of e.stack || []) process.stderr.write(`  in ${f.name} at line ${f.line}${f.file ? ' (' + f.file + ')' : ''}\n`);
    }
  } else if (!JSON_OUT && !refused) process.stdout.write(`Done in ${(r.ms / 1000).toFixed(2)} s (${r.steps.toLocaleString('en-US')} steps). Workspace: ${rt.ws.names().join(', ') || 'empty'}.\n`);
  delete r.partSteps;   // reported as `steps` below, not as raw records
  // MW.1422: say what was added and save it; a refused step or a failed script writes no file
  const report = [], written = [];
  let bad = !r.ok || !!refused, kernelKind = null;
  if (refused) {
    if (!JSON_OUT) process.stderr.write(`${refused.file}${refused.line ? ':' + refused.line : ''}: error: ${refused.message}\n`);
  } else if (r.ok && (session || (anyTs && (outs.length || opt.new)))) {
    doc ||= P.newPart(path.basename(file).replace(/\.[^.]+$/, ''));
    if (changedCount) report.push(`Made ${changedCount} change${changedCount === 1 ? '' : 's'} to ${opt.part ? opt.part : 'a new part'}.`);
    if (added.length) report.push(`Added ${added.length} step${added.length === 1 ? '' : 's'} to ${opt.part ? opt.part : 'a new part'}:`);
    else if (!changedCount) report.push('The script added no steps.');
    for (const f of added) report.push(`  ${f.name} (${f.type})`);
    if (session) { kernelKind = session.checkedOn(); report.push(`Steps checked on the ${kernelKind === 'exact' ? 'exact' : 'mesh'} kernel.`); }
    if (!outs.length) report.push('Nothing was saved: give --out <file> to save the part.');
    // every output is built before any is written, so a step the output's kernel cannot build leaves no file
    for (const f of outs) {
      if (['.json', '.pcscript'].includes(path.extname(f).toLowerCase())) continue;
      const before = opt.part ? failing(readInput(opt.part).part, (await regen(readInput(opt.part).part, opt)).r).map((x) => x.feature) : [];
      const fresh = failing(doc, (await regen(doc, opt)).r).filter((x) => !before.includes(x.feature));
      if (fresh.length) {
        bad = true;
        if (!JSON_OUT) process.stderr.write(`${f}: error: ${fresh.map((x) => x.feature + ': ' + x.message).join(' ')} Nothing was saved.\n`);
        refused = { message: fresh.map((x) => x.feature + ': ' + x.message).join(' ') };
        break;
      }
    }
    if (!refused) for (const f of outs) {
      try {
        const w = await writeOutput(doc, f, opt, null);
        written.push(...w.written);
        report.push(`wrote ${w.written.join(', ')}${w.solid ? ` — volume ${w.solid.volume.toFixed(6)} mm³ (${w.kernel} kernel)` : ''}`);
        for (const n of w.notes) report.push('  note: ' + n);
      } catch (e) { bad = true; refused = { message: e.message }; if (!JSON_OUT) process.stderr.write(`${f}: error: ${e.message}\n`); }
    }
    if (!JSON_OUT && report.length) process.stdout.write(report.join('\n') + '\n');
  }
  finish(bad ? 1 : 0, { result: r, output: JSON_OUT ? lines.splice(0).join('') : undefined, displays: Object.fromEntries(shown), workspace: rt.ws.list(), saved,
    ...(anyTs && (session || outs.length || refused) ? { added: refused ? [] : added, ...(changedCount ? { changed: refused ? 0 : changedCount } : {}), files: written, ...(refused ? { refused } : {}) } : {}) });
}

/** MW.1422: the tools' part, history and kernel. A named exact kernel (or the part's own `kernel` line) checks the steps itself;
 * otherwise the default kernel does, as the app does, and every output is then built on its own kernel. */
async function stepSession(doc, opt, outs) {
  const { createStepSession } = await import('./tsrun.mjs');
  const asked = opt.kernel || doc.kernel;
  const name = asked === 'exact' ? 'exact' : 'mesh';
  const s = await createStepSession({ P, doc, build: async (p) => regen(p, { ...opt, kernel: name }) });
  return { ...s, checkedOn: () => name };
}

async function roll(pos, opt, dir) {
  const [file, target] = pos;
  const L = readInput(file);
  const out = outFor(file, opt, L);
  const part = L.part;
  let r;
  if (opt.end && dir > 0) r = PP.rollTo(part, null);
  else if (target && dir < 0) {
    const f = part.features.find((g) => g.name === target || g.id === target);
    if (!f) throw new Usage(`There is no feature called "${target}".`);
    r = PP.rollTo(part, f.id);
  } else {
    if (target) throw new Usage(dir > 0 ? 'forward takes --steps n or --end.' : 'rollback takes a feature name or --steps n.');
    const n = opt.steps === undefined ? 1 : Number(opt.steps);
    if (!Number.isInteger(n) || n < 1) throw new Usage('--steps is a whole number from 1.');
    r = PP.stepRollback(part, dir * n);
  }
  if (!r.ok) { say(r.message); finish(1, { message: r.message }); return; }
  const written = writePart(part, out);
  say(`${r.message} Wrote ${written.join(', ')}.`);
  finish(0, { built: r.to, of: part.features.length, message: r.message, written });
}

/** MW.1695: a .partcraft-asm.json as USD: each part built once, placed (and cut) where the assembly puts it, as File › Export writes it. */
async function convertAssembly(input, text, out, opt) {
  if (!USD_OUT.test(out)) throw new Usage(`${out}: an assembly is converted to .usdz, .usda or .usdc.`);
  if (path.resolve(input) === path.resolve(out)) throw new Usage('convert: the output is the input file.');
  const A = await import(DEV + 'assembly.js'), AO = await import(DEV + 'asm-out.js'), B = await import(DEV + 'bodies.js');
  let asm;
  try { asm = A.readAssembly(text); } catch (e) { throw Object.assign(new Error(`${input}: ${e.message}`), { problem: true }); }
  const notes = [], builds = new Map();
  let errors = 0;
  for (const [pid, p] of Object.entries(asm.parts)) {
    const part = p.part && typeof p.part === 'object' ? p.part : p;
    const mesh = !opt.kernel && part.features?.some((f) => f.type === 'import' && f.mesh);   // a body kept as triangles is built by the mesh kernel
    const { k, r } = await regen(part, mesh ? { ...opt, kernel: 'mesh' } : opt);
    if (k.note && !notes.includes(k.note)) notes.push(k.note);
    for (const f of failing(part, r)) { errors++; notes.push(`${p.name || pid}: ${f.feature}: ${f.message}`); }
    if (r.mesh) builds.set(pid, r.faceBody ? B.exportRegen(part, r, { hidden: false }) : r);
  }
  const view = AO.exportCopies(asm), gone = AO.outSet(view);
  let a = { ...view, instances: view.instances.filter((i) => !gone.has(i.id) && builds.get(i.part)?.mesh?.indices.length) }, made = builds;
  if (!a.instances.length) throw Object.assign(new Error(`${input}: nothing to convert: no placed part has a solid.`), { problem: true });
  const world = A.placeAll(asm, builds).world;
  if (asm.cuts?.length) {
    const { default: Module } = await import(pathToFileURL(path.join(VENDOR, 'manifold-3d/current/manifold.js')).href);
    const M = await Module(); M.setup();
    const run = (await import(DEV + 'asm-cuts.js')).createCutter(M);
    const parts = {}, instances = [];
    made = new Map(builds);
    for (const i of a.instances) {
      const base = builds.get(i.part), cut = run.meshFor(i, base.mesh, a, builds, world);
      if (cut === base.mesh) { parts[i.part] = a.parts[i.part]; instances.push(i); continue; }
      const pid = i.part + '-cut-' + i.id;
      parts[pid] = { ...a.parts[i.part], name: `${a.parts[i.part].name} (${i.name})` };
      made.set(pid, { ...base, mesh: cut, faceBody: undefined });
      instances.push({ ...i, part: pid });
    }
    a = { ...a, parts, instances };
  }
  const { assemblyUsd } = await import(DEV + 'usd-partcraft.js');
  const r = assemblyUsd(a, made, world, { format: path.extname(out).slice(1).toLowerCase(), name: path.basename(out), up: usdUp(opt, [out]) });
  fs.writeFileSync(out, r.data);
  if (JSON_OUT) return finish(errors ? 1 : 0, { written: [out], notes, parts: r.report.parts, instances: r.report.instances, up: r.report.up });
  say(`Wrote ${out}: ${r.report.instances} placed parts (${r.report.parts} different), ${r.report.up.toUpperCase()} up.`);
  for (const n of notes) say('  note: ' + n);
  finish(errors ? 1 : 0, {});
}

/** Write one output file for a part (values already applied). */
async function writeOutput(part, file, opt, upTo) {
  const up = opt.up === undefined ? undefined : String(opt.up).toLowerCase();
  if (up !== undefined && up !== 'y' && up !== 'z') throw new Usage('--up is y or z.');
  const ext = path.extname(file).toLowerCase();
  const notes = [];
  const out = { written: [file], notes, failing: [], solid: null, kernel: null };
  if (opt.objects !== undefined && (ext !== '.3mf' || !['setup', 'each', 'one'].includes(opt.objects))) throw new Usage('--objects is setup, each or one, and goes with a .3mf file.');   // MW.1761
  if (ext === '.json') { fs.writeFileSync(file, P.toJSON(part)); return out; }
  if (ext === '.pcscript') { out.written = writePart(part, file); return out; }
  if (!['.step', '.stp', '.stl', '.3mf', '.glb', '.gltf', '.obj', '.usdz', '.usda', '.usdc', '.swb', '.3dm'].includes(ext)) throw new Usage(`${file}: build writes .step .stl .3mf .obj .glb .gltf .usdz .usda .usdc .3dm .json .pcscript or .swb.`);
  const MF = await import(DEV + 'mesh-flags.js');   // MW.1714: --unit, --up and --facets of a mesh output
  let mf = {};
  if (MESH_OUT.test(file) || opt.unit !== undefined || opt.facets !== undefined) try { mf = MF.meshFlags({ unit: opt.unit, up: opt.up, facets: opt.facets }, ext.slice(1)); } catch (e) { throw new Usage(e.message); }
  const pt = upTo === null ? part : { ...part, rollback: upTo >= part.features.length ? null : upTo };
  let { k, r } = await regen(pt, opt);
  out.kernel = k.kind; out.solid = statsOf(r); out.failing = failing(pt, r);
  if (k.note) notes.push(k.note);
  if (mf.tol) r = (await MF.facetShape(pt, r, mf.tol, { mesh: async (copy) => (await regen(copy, opt)).r })).regen;
  const X = await import(DEV + 'export.js');
  if (ext === '.step' || ext === '.stp') {
    const exactText = k.step ? await k.step(pt, opt.format === 'ap214' ? 'AP214' : 'AP242') : null;
    const F = opt['face-names'] || opt['face-list'] ? await import(DEV + 'step-face-names.js') : null;   // MW.1378: --face-names, --face-list
    const names = F && r.mesh ? F.faceNames(pt, r) : null;
    const { finishStep } = await import(DEV + 'step-body-products.js');   // MW.1549: part number, revision, see-through, --bodies-as-products
    const done = (text) => SU.inStepUnit(finishStep(text, { part: pt, regen: r, bodiesAsProducts: !!opt['bodies-as-products'], material: pt.material || null }).text, pt);   // MW.1740: the last thing done to it
    if (exactText !== null) {
      const named = (await import(DEV + 'step-names.js')).nameStepSolids(exactText, pt, r);   // MW.922
      fs.writeFileSync(file, done(names ? F.nameByPlace(named, r, names.labels).text : named));
    } else { if (!r.mesh) throw new Error('There is no solid to export.'); fs.writeFileSync(file, done(X.stepFaceted(r.mesh, part.name, { faceNames: names?.labels || null }).text)); notes.push('The STEP is faceted (flat triangles), not exact surfaces.'); }
    if (names && opt['face-list']) {
      const csv = file.replace(/\.(step|stp)$/i, '') + '-faces.csv';
      fs.writeFileSync(csv, F.nameList(pt, r, names, { used: F.facesIn(r.mesh), map: exactText !== null ? (p) => [p[0], -p[2], p[1]] : (p) => p }));
      out.written.push(csv);
    }
  } else if (ext === '.3dm') {
    // MW.948: exact surfaces where the kernel knows them (the model the STEP and BREP writers use), else one mesh
    if (!r.mesh) throw new Error('There is no solid to export.');
    const O = await import(DEV + '3dm-out.js');
    let done = null;
    try {
      if (k.kind === 'mesh') done = O.part3dm({ model: (await import(DEV + 'step-exact.js')).stepExact(r, part.name, { model: true, segments: pt.resolution || 64 }).model, name: part.name });
      else { const text = k.step ? await k.step(pt, 'AP242') : null; if (text !== null) done = O.step3dm({ text, name: part.name }); }
    } catch (e) { notes.push(`Exact surfaces could not be written (${e.message}).`); }
    if (!done) {
      const P3 = r.mesh.positions, pos = new Float64Array(P3.length);   // the app's Y up turned Z up, as the STL and 3MF exports are
      for (let i = 0; i < pos.length; i += 3) { pos[i] = P3[i]; pos[i + 1] = -P3[i + 2]; pos[i + 2] = P3[i + 1]; }
      done = O.mesh3dm({ positions: pos, indices: r.mesh.indices, name: part.name });
      notes.push('The .3dm holds a mesh (flat triangles), not exact surfaces.');
    }
    fs.writeFileSync(file, done.bytes);
  } else if (ext === '.stl') { if (!r.mesh) throw new Error('There is no solid to export.'); fs.writeFileSync(file, X.stlBinary(r.mesh, part.name, { unit: mf.unit, up: mf.up })); }
  else if (ext === '.3mf') {
    if (!r.mesh) throw new Error('There is no solid to export.');
    // MW.1761: --objects, else the part's kept choice; see-through bodies need objects of their own. Neither: the file as it always was
    const PO = await import(DEV + 'print-objects.js'), EM = await import(DEV + 'export-mesh.js');
    const mode = opt.objects ?? PO.objectsMode(pt.printObjects), shown = mode === 'setup' ? PO.withObjectsMode(pt, 'setup') : PO.withObjectsMode(pt, mode);
    const objects = mode === 'setup' && !EM.seeThroughOf(pt) ? null : PO.autoEntries(EM.threeMfBodies(shown, r, r.mesh, part.name), shown.printObjects, part.name);
    fs.writeFileSync(file, X.threeMf(r.mesh, part.name, { unit: mf.unit, objects }));
  }
  else if (ext === '.glb' || ext === '.gltf' || ext === '.obj') fs.writeFileSync(file, (await (await import(DEV + 'agents.js')).exportBytes(r, ext.slice(1), part.name, pt, { unit: mf.unit, up: mf.up })).bytes);
  else if (USD_OUT.test(ext)) fs.writeFileSync(file, (await (await import(DEV + 'agents.js')).exportBytes(r, ext.slice(1), part.name, pt, { up })).bytes);   // MW.1695
  else if (ext === '.swb') {
    let SW;
    try { SW = await import(DEV + 'swmacro.js'); } catch { throw new Error('The macro writer (swmacro.js) is not in this build yet, so a .swb cannot be written. Write a .step instead.'); }
    if (typeof SW.partToSwb !== 'function') throw new Error('swmacro.js has no partToSwb() yet, so a .swb cannot be written.');
    const m = SW.partToSwb(pt, { regen: r, name: part.name });
    fs.writeFileSync(file, cp1252(String(m.text).replace(/\r?\n/g, '\r\n')));
    for (const n of m.notes || []) notes.push(String(n));
    notes.push('The macro has not been run in SolidWorks here (it is not available on this server).');
  }
  return out;
}

const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };
function cp1252(s) { const b = Buffer.alloc(s.length); let n = 0; for (const ch of s) { const c = ch.codePointAt(0); b[n++] = c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : CP1252[c] ?? 0x3f; } return b.subarray(0, n); }

// ---------------------------------------------------------------- check: the operator-discipline lint
async function lint(part, opt) {
  const findings = [];
  const add = (level, kind, where, message) => findings.push({ level, kind, where, message });
  const p = part.params || PR.emptyParams();
  const ev = PR.evaluateVars(p);
  // parameter errors and cycles
  for (const [name, msg] of ev.errors) add('error', /each other|itself/.test(msg) ? 'cycle' : 'parameter', name, msg);
  for (const l of PR.describeLinks(part, p, PP.partAdapter)) {
    if (l.error) add('error', 'equation', PP.targetName(part, l.target), `= ${l.expr}: ${l.error}`);
    else if (l.result !== null && l.value !== null && Math.abs(l.result - l.value) > 1e-9 * Math.max(1, Math.abs(l.result)) && !(Number.isInteger(l.value) && Math.round(l.result) === l.value)) add('warning', 'stale', PP.targetName(part, l.target), `holds ${fmt(l.value)} but its equation gives ${fmt(l.result)} (run partcraft set or open it in PartCraft to bring it up to date).`);
  }
  // unused parameters: not reached from any equation
  const used = new Set();
  const walk = (n) => { if (used.has(n)) return; used.add(n); for (const d of ev.uses.get(n) || []) walk(d); };
  for (const l of p.links) { const r = (await import(DEV + 'expr.js')).parse(l.expr); if (r.ok) r.uses.forEach(walk); }
  for (const v of p.vars) if (!used.has(v.name)) add('warning', 'unused', v.name, 'is not used by any equation.');
  // numbers typed straight in
  const targets = PP.partAdapter.targets(part);
  const byFeature = new Map();
  for (const [key, t] of targets) {
    if (PP.linkOf(part, key)) continue;
    const f = part.features.find((g) => g.id === t.feature);
    if (t.field && !PP.fieldInUse(f, t.field)) continue;
    if (t.field && t.kind === 'angle' && t.get() === 360 && t.max === 360) continue;   // a full turn is not a size
    if (!byFeature.has(f)) byFeature.set(f, []);
    byFeature.get(f).push(`${t.field ? PP.PARAM_FIELDS[f.type][t.field].label : t.dim + ' ' + S.CONSTRAINTS[f.sketch.constraints.find((c) => c.id === t.constraint).type].label.toLowerCase()} ${fmt(t.get())}`);
  }
  for (const [f, list] of byFeature) add('warning', 'typed', f.name, `typed numbers no parameter drives: ${list.join(', ')}.`);
  // sketches: under / over defined
  for (const f of part.features) {
    if (f.type !== 'sketch') continue;
    const r = solveSketch(f.sketch);
    const desc = (ids) => [...new Set(ids)].map((id) => { const c = f.sketch.constraints.find((k) => k.id === id); return c ? `${S.describe(c, fmt)} (${c.refs.join(' ')})` : id; }).join(', ');
    if (!r.ok || r.conflicts.length) add('error', 'over', f.name, `over defined: ${desc([...r.conflicts, ...r.redundant])} cannot all be met.`);
    else if (r.redundant.length) add('error', 'over', f.name, `over defined: ${desc(r.redundant)} ${r.redundant.length === 1 ? 'is' : 'are'} already implied.`);
    else if (r.status === 'under') add('warning', 'under', f.name, `under defined: ${r.dof} degree${r.dof === 1 ? '' : 's'} of freedom left.`);
  }
  // suppressed, rollback
  for (const f of part.features) if (f.suppressed) add('warning', 'suppressed', f.name, 'is suppressed (not built).');
  if (part.rollback !== null && part.rollback < part.features.length) add('warning', 'rollback', 'rollback bar', `${PP.rollbackWords(part)} Features below it are not built or checked by the kernel.`);
  // features that fail to build
  let kernelKind = null, note = null, lastBuilt = null;
  if (!opt['no-build'] && part.features.length) {
    const pt = { ...part, rollback: null };
    const { k, r } = await regen(pt, opt);
    kernelKind = k.kind; note = k.note; lastBuilt = r;
    for (const x of failing(pt, r)) add('error', 'build', x.feature, `does not build: ${x.message}`);
    if (pt.expects && pt.expects.length && r.stats) for (const x of EX.failed(EX.evaluateExpects(pt, r))) add('error', 'expect', 'expect ' + x.expect.id, x.text);   // 0.13 MW.52
  } else if (opt['no-build']) note = 'Not built (--no-build): features that fail to build are not reported.';
  return { findings, kernel: kernelKind, note, ...(lastBuilt ? { built: lastBuilt } : {}) };
}

// ---------------------------------------------------------------- check --report (0.14 MW.527)
async function makeReport(L, r, opt, file) {
  const RP = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'report.mjs')).href);
  const dir = opt.report;
  if (!dir) throw new Usage('--report needs a folder.');
  fs.mkdirSync(dir, { recursive: true });
  const part = L.part, pt = { ...part, rollback: null }, built = r.built, findings = [], files = [];
  const size = opt.size === undefined ? 800 : Number(opt.size);
  const rep = { part: part.name, file: path.basename(file), kernel: r.kernel, note: r.note || null };
  const add = (kind, where, message) => findings.push({ level: 'error', kind, where, message });
  rep.features = part.features.map((f) => { const st = built?.results.get(f.id); return { name: f.name, type: f.type, status: f.suppressed ? 'suppressed' : st?.status || null, message: st?.message || null }; });
  const fails = failing(pt, built);
  rep.failing = fails;
  rep.findings = r.findings.map((f) => ({ ...f }));
  rep.expects = (pt.expects || []).map((e, i) => { const x = EX.evaluateExpects(pt, built)[i]; return { id: e.id, what: EX.describe(e, PR.evaluateVars(pt.params || PR.emptyParams()).values), ok: x ? x.ok : null, value: x ? x.value : null, text: x ? x.text : null }; });
  const mesh = built.mesh;
  const st = built.stats ? statsOf(built) : null;
  if (st) {
    rep.measures = { volume: st.volume, area: st.area, bodies: st.bodies, size: st.bbox ? st.bbox.max.map((v, i) => v - st.bbox.min[i]) : null, bbox: st.bbox };
  }
  if (mesh) {
    const m = RP.measures(mesh);
    if (rep.measures) rep.measures.centerOfMass = m.centerOfMass; else rep.measures = { centerOfMass: m.centerOfMass };
    rep.solid = RP.soundness(mesh);
    const s = rep.solid;
    if (!s.closed) add('solid', 'solid', `the solid is not closed: ${s.openEdges} open edge${s.openEdges === 1 ? '' : 's'}, ${s.nonManifoldEdges} shared by more than two triangles, ${s.inconsistentEdges} wound the wrong way.`);
    else if (!s.outwardNormals) add('solid', 'solid', 'the triangles face inward (negative volume).');
    if (s.selfCuts > 0) add('solid', 'solid', `${s.selfCuts} triangle pair${s.selfCuts === 1 ? '' : 's'} cut through each other.`);
  } else add('solid', 'solid', 'there is no solid to test.');
  const ev = PR.evaluateVars(pt.params || PR.emptyParams());
  rep.parameters = [...ev.values].map(([name, value]) => ({ name, value }));
  rep.dimensions = [...PP.partAdapter.targets(pt)].map(([key, t]) => ({ target: key, label: t.label, value: t.get() }));
  rep.pictures = { size, views: ['front', 'top', 'right', 'iso'], note: 'Shaded, edges drawn at silhouettes and creases over 25°; drawn from the triangles by a small software renderer, so the same on every machine. Y is up; front is seen from +Z, top from +Y, right from +X.' };
  rep.tested = 'Sound means: every triangle edge is shared by two triangles wound in opposite directions (closed), the volume is positive (normals outward), and no triangle edge passes through a triangle that does not touch it. The exact kernel\'s surfaces are tessellated first, so this tests the triangles, not the exact solid; it says nothing about thin walls, tolerances or what the part is for. Exact solids from the Exact Solids add-on are not checked this way.';
  if (mesh && !opt['no-pictures']) {
    for (const v of rep.pictures.views) {
      const img = RP.render(mesh, v, size), p = path.join(dir, v + '.png');
      fs.writeFileSync(p, RP.encodePng(img)); files.push(p);
    }
  }
  if (!opt['no-step']) {
    const p = path.join(dir, 'part.step');
    try { const w = await writeOutput(pt, p, opt, null); files.push(...w.written); rep.stepNotes = w.notes; } catch (e) { rep.stepError = e.message; say('note: no STEP written: ' + e.message); }
  }
  rep.kernelNote = r.note || null;
  rep.files = [...files, path.join(dir, 'report.json')];
  rep.ok = !r.findings.some((f) => f.level === 'error' || opt.strict) && !findings.length;
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(rep, null, 1) + '\n');
  return { findings, files: rep.files, json: rep };
}

const HELP = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, '').trim();

// ---------------------------------------------------------------- run --fresh, packs (MW.1611: freshcmd.mjs, fresh.mjs, pack.mjs, confine.mjs)
const FRESH_ONLY = ['time', 'memory', 'allow-read', 'allow-write', 'trust', 'name', 'version'];
/** → true when the command was one of these. */
async function freshCommand(cmd, pos, opt) {
  const onPack = ['run', 'check', 'info'].includes(cmd) && /\.pcpack$/i.test(pos[0] || '');
  const fresh = !!opt.fresh && (cmd === 'run' || cmd === 'check');
  if (opt.fresh && !fresh) throw new Usage('--fresh goes with run and check.');
  if (cmd !== 'pack' && !onPack && !fresh) {
    const given = FRESH_ONLY.find((k) => opt[k] !== undefined);
    if (given) throw new Usage(`--${given} goes with run --fresh, check --fresh${['name', 'version'].includes(given) ? ' and pack' : ', pack and a .pcpack'}.`);
    return false;
  }
  const F = await import('./freshcmd.mjs');
  const env = { DEV, Usage, say, finish, SC, PR, PP, literal, assign, applyAndReport };
  if (cmd === 'pack') await F.pack(env, pos, opt);
  else if (onPack && cmd === 'info') await F.packInfo(env, pos[0]);
  else if (onPack) await F.packRun(env, pos, opt, cmd === 'check');
  else await F.fresh(env, pos, opt, cmd === 'check');
  return true;
}

// ---------------------------------------------------------------- main
try {
  const { pos, opt } = parseArgs(process.argv.slice(2));
  SU.stepUnitPref.keepMm = () => !!opt['step-mm'];   // MW.1740
  JSON_OUT = !!opt.json;
  const cmd = pos.shift();
  if (!cmd || opt.help || cmd === 'help') { process.stdout.write(HELP + '\n'); process.exitCode = cmd || opt.help ? 0 : 2; }
  else if (cmd !== 'pack' && !Object.hasOwn(commands, cmd)) throw new Usage(`Unknown command "${cmd}". Commands: ${Object.keys(commands).join(', ')}, pack.`);
  else {
    if (opt.kernel !== undefined) {   // refused before anything is read or written
      const { names } = await registry();
      if (!names.includes(opt.kernel)) throw new Usage(`Unknown kernel "${opt.kernel}". The registered kernels are: ${names.join(', ')}.`);
    }
    // MW.1611: a --fresh child loads the script runtime, then says so; the parent's time limit counts from here
    if (process.env.PARTCRAFT_FRESH) {
      if (cmd === 'run') await (/\.py$/i.test(pos[0] || '') || opt.lang === 'python' ? import('./pyrun.mjs') : import(DEV + 'cs-all.js'));
      try { fs.writeSync(3, 'go'); } catch { /* run by hand */ }
    }
    if (!(await freshCommand(cmd, pos, opt))) await commands[cmd](pos, opt);
  }
} catch (e) {
  const code = e instanceof Usage ? 2 : e.problem ? 1 : 1;
  if (JSON_OUT) process.stdout.write(JSON.stringify({ ok: false, error: e.message, usage: e instanceof Usage }) + '\n');
  else process.stderr.write((e instanceof Usage ? 'usage: ' : 'error: ') + e.message + '\n');
  process.exitCode = code;
}
