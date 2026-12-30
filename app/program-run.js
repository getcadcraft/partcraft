/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — the tool's description, refusals and report are read by the assistant program, not shown to the person (AGENTS-SPEC §5); the checks' words are part-expect.js's. */
/**
 * program-run.js — MW.1686: an assistant builds or changes the part with one TypeScript program in one call (program_run), and gets
 * a report of what was made (DOM-free: the window, the headless tools and Node tests).
 *
 *   PROGRAM_TOOL                          name, group, title, description, inputSchema
 *   await programRun(env, args)           → the report
 *   await runInProcess(source, opts)      the runner for a program with no window (no worker to stop: a deadline inside the run)
 *   await runInWorker(engine, source, o)  the runner for the window: the type check first, then the run under the time limit
 *
 * env = { prefix, part(), regen(), built(): Promise, commit(label, fn), undoDepth(), squash(n, label), relabelUndo(label), undo(),
 *         dropRedo(), holdRedo?() → restore(), mode?(), run(source, { timeLimitMs, partPicture }) }
 * run → { ok, error?, diagnostics?, printed: [chunk], value?, partSteps?, partStamp?, partExpects?, timedOut?, ms }
 *
 * Nothing here gives a program anything a script_run or the Script workspace does not have: the same sealed language, the same
 * `part` calls applied through the same tools (ws-script-part.js), one undo step, all or nothing.
 */
import { applyPartSteps } from './ws-script-part.js';
import { partPicture, partStamp } from './cs-ts-picture.js';
import { troubles } from './feature-edit.js';
import { bodyRows, runExpects, ew } from './part-expect.js';
import { MAX_STEPS } from './cs-ts-part.js';
import { untilStopped } from './ask-stop.js';   // MW.1803

export const DEFAULT_LIMIT_S = 60, MAX_LIMIT_S = 300;
const MAX_SOURCE = 200_000, MAX_LINES = 200, MAX_LINE_CHARS = 500, MAX_PRINT_CHARS = 20_000, MAX_VALUE_CHARS = 20_000, MAX_LISTED = 250;
const RESERVED = new Set(['part', 'cs', 'ws', 'print', 'display', 'console', 'Math', 'JSON', 'Object', 'Array', 'Number', 'String', 'Boolean', 'Error', 'var', 'let', 'const', 'function', 'return', 'new', 'class', 'this', 'true', 'false', 'null', 'undefined', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'throw', 'try', 'catch', 'in', 'of', 'typeof', 'delete', 'void', 'default', 'import', 'export', 'preview']);

export const PROGRAM_TOOL = {
  name: 'program_run', group: 'edit', title: 'Build or change the part with one program',
  description: 'Send one TypeScript program that builds or changes the part (with its own loops, maths and checks through `part` and `part.expect.*`) instead of many single calls: it runs sealed, its steps are applied all or nothing as one undo step, and you get a report of the steps, bodies, printed lines, returned value, errors and checks. A type error, a run-time error, a failed step, a failed check or the time limit keeps nothing; preview: true runs it all and keeps nothing (the person\'s Redo is kept). The limits are ' + MAX_STEPS + ' steps and time_limit_s (the run and its rebuilds; the first load of the type checker is not counted). script_guide "one-program" has an example.',
  inputSchema: { type: 'object', additionalProperties: false, required: ['source'], properties: {
    source: { type: 'string', minLength: 1, maxLength: MAX_SOURCE, description: 'The TypeScript program. `part` adds and changes history steps (script_reference match "part." lists the calls). `return` gives a value back.' },
    values: { type: 'object', maxProperties: 30, additionalProperties: { type: ['number', 'string', 'boolean'], maxLength: 200 }, description: 'Values the program reads as variables of these names.' },
    preview: { type: 'boolean', default: false, description: 'true = the same run and report, then everything is taken back.' },
    time_limit_s: { type: 'number', minimum: 1, maximum: MAX_LIMIT_S, default: DEFAULT_LIMIT_S, description: 'Stop the program after this many seconds (default ' + DEFAULT_LIMIT_S + ').' },
  } },
};

/** `values` as `var` lines in front of the program, on its first line so later lines keep their numbers. */
function prefixOf(values) {
  let out = '';
  for (const [k, v] of Object.entries(values || {})) {
    if (!/^[A-Za-z_]\w{0,63}$/.test(k) || RESERVED.has(k)) throw new Error('values: "' + k + '" cannot be a variable name.');
    if (!(typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) throw new Error('values: "' + k + '" must be a number, a text or true/false.');
    out += 'var ' + k + ' = ' + JSON.stringify(v) + '; ';
  }
  return out;
}

function printedOf(chunks) {
  const all = (chunks || []).join('').split('\n');
  if (all.length && all[all.length - 1] === '') all.pop();
  const out = [];
  let chars = 0;
  for (const line of all) {
    if (out.length >= MAX_LINES || chars >= MAX_PRINT_CHARS) break;
    const l = line.length > MAX_LINE_CHARS ? line.slice(0, MAX_LINE_CHARS) + ' […' + (line.length - MAX_LINE_CHARS) + ' more characters]' : line;
    out.push(l); chars += l.length;
  }
  return { printed: out, ...(all.length > out.length ? { printed_cut: all.length - out.length + ' more lines were cut (the report keeps ' + MAX_LINES + ' lines or ' + MAX_PRINT_CHARS + ' characters)' } : {}) };
}

const valueOf = (v) => {
  if (v === undefined) return {};
  const s = JSON.stringify(v);
  return { value: s === undefined || s.length > MAX_VALUE_CHARS ? '[cut: the value is ' + (s ? s.length : 0) + ' characters of JSON; return less]' : v };
};

const snapshot = (part) => new Map(part.features.map((f) => [f.id, { type: f.type, name: f.name, text: JSON.stringify(f, (k, v) => (k === 'out' || k === 'fail' ? undefined : v)) }]));

function stepsSince(before, part) {
  const out = [], now = snapshot(part);
  for (const [id, f] of now) {
    const was = before.get(id);
    if (!was) out.push({ id, type: f.type, name: f.name, change: 'added' });
    else if (was.text !== f.text) out.push({ id, type: f.type, name: f.name, change: 'changed' });
  }
  for (const [id, f] of before) if (!now.has(id)) out.push({ id, type: f.type, name: f.name, change: 'removed' });
  return out;
}

/** The parameters a program changed move numbers of steps: those steps count as changed, also when only the equations hold them. */
function drivenBy(before, after, regenBefore, regenAfter, part, steps) {
  if (before === after) return steps;
  for (const f of part.features) {
    if (steps.some((s) => s.id === f.id)) continue;
    const a = regenBefore.get(f.id), b = regenAfter.get(f.id);
    if (a !== undefined && b !== undefined && a !== b) steps.push({ id: f.id, type: f.type, name: f.name, change: 'changed' });
  }
  return steps;
}

export async function programRun(env, args) {
  const a = args || {};
  if (env.mode?.() === 'assembly') throw new Error('An assembly is open; program_run works on a part.');
  if (env.mode?.() === 'sketch') throw new Error('A sketch is open in the window: finish it (or ask the person to) before running a program.');
  if (!env.part()) throw new Error('No part is open.');
  if (typeof a.source !== 'string' || !a.source.trim()) throw new Error('source: the program text is empty.');
  if (a.source.length > MAX_SOURCE) throw new Error('source: the program is longer than ' + MAX_SOURCE + ' characters.');
  const limit = a.time_limit_s === undefined ? DEFAULT_LIMIT_S : a.time_limit_s;
  if (!(limit > 0) || limit > MAX_LIMIT_S) throw new Error('time_limit_s is from 1 to ' + MAX_LIMIT_S + ' seconds.');
  const lead = prefixOf(a.values);
  await env.built();

  const picture = partPicture(env.part());
  const before = snapshot(env.part());
  const paramsBefore = JSON.stringify(env.part().params || null);
  const volumesBefore = stepShapes(env.part());
  const failingBefore = new Set(troubles(env.part(), env.regen()).keys());

  // a `declare const x: number;` for a given value would name it twice: the line stays, the declaration goes
  let source = a.source;
  for (const k of Object.keys(a.values || {})) source = source.replace(new RegExp('^([ \\t]*)declare[ \\t]+(?:const|let|var)[ \\t]+' + k + '\\b[^;\\n]*;?', 'm'), '$1');
  const r = await env.run(lead + source, { timeLimitMs: limit * 1000, partPicture: picture });
  const col = (d) => (d.line === 1 && d.col > lead.length ? d.col - lead.length : d.col);
  const base = () => ({ ...printedOf(r.printed), ...valueOf(r.value) });
  const seconds = (ms) => Math.round(ms / 10) / 100;
  const nothing = (extra) => ({ ok: false, undone: true, ...(a.preview ? { preview: true } : {}), seconds: seconds(r.ms || 0), ...base(), errors: [], checks: [], steps: [], bodies: [], step_errors: [], ...extra });

  if (r.timedOut) return nothing({ errors: [{ line: r.error?.line || 0, column: 0, message: 'The program was stopped at the time limit of ' + limit + ' s. Nothing was kept.' }], timed_out: true });
  if (!r.ok) {
    const list = r.diagnostics?.length ? r.diagnostics : [r.error || { message: 'The program did not run.' }];
    return nothing({ errors: list.slice(0, 50).map((d) => ({ line: d.line || 0, column: col(d) || 0, message: String(d.message || '').slice(0, 1000) })) });
  }

  const records = r.partSteps || [], expects = r.partExpects || [];
  const t0 = Date.now(), deadline = t0 + Math.max(1000, limit * 1000 - (r.ms || 0));
  let late = false, report = { checks: [], steps: [], bodies: [], step_errors: [] };
  const measure = async () => {
    const part = env.part(), regen = env.regen();
    const checks = runExpects(expects, part, regen).map((c) => ({ check: c.check, expected: c.expected, found: c.found, ok: c.ok, line: c.line }));
    const newly = [...troubles(part, regen)].filter(([id]) => !failingBefore.has(id)).map(([id, m]) => ({ step: part.features.find((f) => f.id === id)?.name || id, message: String(m.message || m.status) }));
    const steps = drivenBy(paramsBefore, JSON.stringify(part.params || null), volumesBefore, stepShapes(part), part, stepsSince(before, part));
    report = { checks, steps: steps.slice(0, MAX_LISTED), ...(steps.length > MAX_LISTED ? { steps_cut: steps.length - MAX_LISTED } : {}), bodies: bodyRows(part, regen).slice(0, MAX_LISTED), step_errors: newly };
    if (newly.length) return { message: 'A step failed to build: ' + newly[0].step + ': ' + newly[0].message, line: 0 };
    const bad = checks.find((c) => !c.ok);
    return bad ? { message: ew('script.expect.undone'), line: bad.line } : null;
  };

  let undo = null, refused = null, count = 0;
  const restore = env.holdRedo ? env.holdRedo() : null;
  if (records.length) {
    const builtInTime = async () => {
      await env.built();
      if (!late && Date.now() > deadline) { late = true; throw new Error('The time limit of ' + limit + ' s was reached while the steps were being built.'); }
    };
    // the steps made are counted here: a history that is full drops its oldest step, so its length would not grow
    let made = 0;
    const counted = { commit: (l, fn) => { const out = env.commit(l, fn); made++; return out; }, undo: () => { env.undo(); made--; }, undoDepth: () => made };
    const res = await applyPartSteps(records, { ...env, ...counted, built: builtInTime, after: measure, stamp: () => partStamp(env.part()),
      label: (n) => env.prefix + 'program (' + n + (n === 1 ? ' step)' : ' steps)') }, r.partStamp ?? null);
    if (!res.ok) refused = res; else { undo = res.undo; count = res.count; }
  } else {
    const m = await measure();
    if (m) refused = m;
  }
  const took = seconds((r.ms || 0) + Date.now() - t0);
  if (refused) {
    restore?.();
    if (records.length) await env.built();
    const failedCheck = report.checks.some((c) => !c.ok), failedStep = report.step_errors.length > 0;
    return { ok: false, undone: true, ...(a.preview ? { preview: true } : {}), seconds: took, ...base(), errors: [],
      ...report, ...(failedCheck || failedStep ? {} : { step_errors: [{ line: refused.line || 0, ...stepNameOf(records, refused.line), message: refused.message }] }), ...(late ? { timed_out: true } : {}) };
  }
  if (a.preview && undo) { env.undo(); env.dropRedo(); restore?.(); await env.built(); }
  return { ok: true, undone: !!(a.preview && undo), ...(a.preview ? { preview: true, note: 'A trial run: everything above was built, measured and then taken back. Nothing was kept.' } : {}), seconds: took, ...base(), errors: [], ...report, ...(undo && !a.preview ? { undo, calls: count } : {}) };
}

const stepNameOf = (records, line) => { const rec = records.find((x) => x.line === line); return rec ? { call: rec.tool, ...(rec.args?.name ? { step: rec.args.name } : {}) } : {}; };
/** What each step's own numbers are, to see which ones an equation moved. */
const stepShapes = (part) => new Map(part.features.map((f) => [f.id, JSON.stringify(f, (k, v) => (k === 'out' || k === 'fail' ? undefined : v))]));

/** The window's runner: `engine` = cs-client.js createEngine on a worker of its own. The check (and the first load of the
 *  TypeScript checker) is not timed; the run is, and a worker that does not answer in time is ended. */
export async function runInWorker(engine, source, { signal, ...o }) {
  // 0.16 MW.1803: Stop ends the worker, in the type check or in the run
  return untilStopped(signal, () => engine.stop(), () => runChecked(engine, source, o));
}

async function runChecked(engine, source, { timeLimitMs, partPicture: picture, part, params, libBase, prints }) {
  const c = await engine.check(source, { lang: 'ts', file: 'program.ts', libBase });
  if (!c.ok) return { ok: false, error: c.error, diagnostics: c.diagnostics, printed: [], ms: 0 };
  const t0 = Date.now();
  let timer = null;
  const late = new Promise((done) => { timer = setTimeout(() => done(null), timeLimitMs); });
  const run = engine.run(source, { lang: 'ts', file: 'program.ts', typeCheck: false, partApplies: true, partPicture: picture, part, params, libBase, wantValue: true });
  run.catch(() => {});   // a stopped worker's promise may still refuse
  try {
    const r = await Promise.race([run, late]);
    if (!r) { engine.stop(); return { ok: false, timedOut: true, printed: prints, ms: Date.now() - t0 }; }
    return { ...r, printed: prints, ms: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

/** The runner with no window: cs-all.js in this process. A deadline checked between the program's steps ends an endless loop. */
export async function runInProcess(source, { timeLimitMs, partPicture: picture, part, params }) {
  const CS = await import('./cs-all.js');
  const prints = [];
  CS.IO.setIoHost(CS.IO.memoryFs({ part, params }));   // sealed: an in-memory store, never the disk
  const rt = CS.makeRuntime({ library: () => null, onPrint: (s) => { if (prints.length < 4000) prints.push(String(s)); }, onDisplay: () => {} });
  const { check } = await import('./cs-lang-ts.js');
  const c = await check(source, 'program.ts');
  if (!c.ok) return { ok: false, error: c.error, diagnostics: c.diagnostics, printed: prints, ms: 0 };
  const t0 = Date.now();
  const r = await rt.run(source, { lang: 'ts', file: 'program.ts', typeCheck: false, partApplies: true, partPicture: picture, wantValue: true, deadline: t0 + timeLimitMs });
  return { ...r, ...(r.error?.stopped && Date.now() >= t0 + timeLimitMs ? { timedOut: true } : {}), printed: prints, ms: Date.now() - t0 };
}
