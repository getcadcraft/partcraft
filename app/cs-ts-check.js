/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-ts-check.js — the type check of a TypeScript script (MW.932; DOM-free: script worker and Node). The TypeScript
 * compiler (vendor, about 9 MB, Apache-2.0) is imported the first time a TypeScript script is checked and never before;
 * it reads the script beside the type file of the part tools (cs-ts-types.js) and the language's own declarations. Nothing
 * of the script runs here.
 *
 *   await typeCheck(source, { builtins, functions, variables }) → [{ line, col, length, message }]
 */
import { vendorUrl } from './cs-lib-io.js';
import { dtsFor } from './cs-ts-types.js';
import { t } from './i18n.js';

const SCRIPT = '/script.ts', TOOLS = '/partcraft.d.ts', LIB = '/lib.d.ts';
const MAX_FOUND = 50;
/** Compiler messages that the run does not agree with: a return outside a function; an `import` of the tools' own types
 *  (there are no modules to find); the value a Script feature puts in front of a script, declared again by the script. */
const IGNORE = new Set([1108, 2305, 2306, 2307, 2403]);
let loading = null, libFile = null, toolsFile = null, old = null;

async function textOf(key) {
  const { url, path } = vendorUrl(key);
  if (typeof process !== 'undefined' && process.versions?.node && url.startsWith('file:')) { const fs = await import('node' + ':fs'); return fs.readFileSync(path, 'utf8'); }
  const r = await fetch(url);
  if (!r.ok) throw new Error(t('script.ts.check.unavailable'));
  return r.text();
}
/** MW.1613: a program that has the compiler hands it in (the part package checks only then): the module and its lib.d.ts text. */
export function useCompiler(ts, libText) { loading = Promise.resolve({ ts, lib: String(libText) }); libFile = null; old = null; }
function load() {
  if (!loading) loading = Promise.all([import(vendorUrl('typescript').url), textOf('typescriptLib')])
    .then(([m, lib]) => ({ ts: m.default, lib }))
    .catch(() => { loading = null; throw new Error(t('script.ts.check.unavailable')); });
  return loading;
}

const OPTIONS = (ts) => ({ target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleDetection: ts.ModuleDetectionKind.Force, strict: false, strictFunctionTypes: true, noEmit: true, types: [], skipLibCheck: true });

export async function typeCheck(source, { builtins = [], functions = [], variables = [] } = {}) {
  const { ts, lib } = await load();
  const taken = new Set(builtins.map((b) => b.name));
  const extra = 'declare const console: { log(...values: any[]): void; info(...values: any[]): void; warn(...values: any[]): void; error(...values: any[]): void };\n'
    + functions.filter((n) => !taken.has(n)).map((n) => `declare function ${n}(...args: any[]): any;\n`).join('')
    + variables.filter((n) => !taken.has(n) && !['ws', 'cs', 'console', 'part', 'print', 'display', 'draw', 'rect', 'circle', 'polygon'].includes(n)).map((n) => `declare var ${n}: any;\n`).join('');
  const dts = dtsFor(builtins) + extra;
  const make = (name, text, module = false) => ts.createSourceFile(name, text, { languageVersion: ts.ScriptTarget.ES2022, ...(module ? { setExternalModuleIndicator: (f) => { f.externalModuleIndicator = f; } } : {}) }, true);
  if (!libFile) libFile = make(LIB, lib);
  if (!toolsFile || toolsFile.text !== dts) toolsFile = make(TOOLS, dts);
  // `declare const width: number` names an input the run defines with `var` (script-feature.js sourceFor): read it as `var`
  const script = make(SCRIPT, String(source).replace(/^([ \t]*declare[ \t]+)const\b/gm, '$1var  '), true);   // a module: its own names hide the workspace's and the tools'
  const files = new Map([[SCRIPT, script], [TOOLS, toolsFile], [LIB, libFile]]);
  const host = {
    getSourceFile: (n) => files.get(n), getDefaultLibFileName: () => LIB, writeFile: () => {}, getCurrentDirectory: () => '/', getCanonicalFileName: (n) => n,
    useCaseSensitiveFileNames: () => true, getNewLine: () => '\n', fileExists: (n) => files.has(n), readFile: (n) => files.get(n)?.text, directoryExists: () => true, getDirectories: () => [],
  };
  const program = ts.createProgram([TOOLS, SCRIPT], OPTIONS(ts), host, old);
  old = program;
  const checker = program.getTypeChecker();
  const found = [];
  for (const d of program.getSemanticDiagnostics(script)) {
    if (IGNORE.has(d.code) || found.length >= MAX_FOUND) continue;
    const profile = profileFault(ts, checker, script, d.start ?? 0);
    const start = profile ? profile.start : d.start ?? 0, length = profile ? profile.length : d.length ?? 1;
    const p = script.getLineAndCharacterOfPosition(start);
    const item = { line: p.line + 1, col: p.character + 1, length: Math.max(1, length), message: profile ? t('script.ts.profile.' + profile.code) : t('script.ts.check.found', { why: deepest(d.messageText) }) };
    if (!found.some((x) => x.line === item.line && x.col === item.col && x.message === item.message)) found.push(item);
  }
  return found.sort((a, b) => a.line - b.line || a.col - b.col);
}

/** The most telling line of a chained compiler message (an unknown property name before "no overload matches"). */
function deepest(m) {
  if (typeof m === 'string') return m;
  const all = [];
  const walk = (x, depth) => { all.push({ text: x.messageText, depth }); for (const n of x.next || []) walk(n, depth + 1); };
  walk(m, 0);
  const named = all.find((x) => /does not exist in type|Did you mean/.test(x.text));
  return named ? named.text : all.reduce((a, b) => (b.depth > a.depth ? b : a)).text;
}

/** An error inside a call of extrude, revolve or cut whose profile argument is open or not flat: say that instead. */
function profileFault(ts, checker, script, pos) {
  let node = null;
  const find = (n) => { if (pos >= n.getStart(script) && pos < n.end) { if (ts.isCallExpression(n)) node = n; ts.forEachChild(n, find); } };
  ts.forEachChild(script, find);
  for (; node; node = node.parent) {
    if (!ts.isCallExpression(node)) continue;
    const name = node.expression.getText(script).replace(/^cs\s*\.\s*/, '');
    if (name !== 'extrude' && name !== 'revolve' && name !== 'cut') continue;
    const args = node.arguments.flatMap((a) => (ts.isObjectLiteralExpression(a) ? a.properties.map((p) => p.initializer || p.name).filter(Boolean) : [a]))
      .flatMap((a) => (ts.isArrayLiteralExpression(a) ? [...a.elements] : [a]));
    for (const a of args) {
      const type = checker.getTypeAtLocation(a);
      const value = (key) => { const s = type.getProperty(key); const v = s && checker.getTypeOfSymbolAtLocation(s, a); return v && v.isStringLiteral() ? v.value : null; };
      const code = value('state') === 'open' ? 'open' : value('shape') === 'free' ? 'not_flat' : null;
      if (code) return { code, start: a.getStart(script), length: a.getWidth(script) };
    }
  }
  return null;
}
