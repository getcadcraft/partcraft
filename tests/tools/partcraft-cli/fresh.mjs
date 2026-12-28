/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fresh.mjs — the parent side of `partcraft run --fresh` and `check --fresh`: every script gets a process of its own (partcraft.mjs
 * again, told what it may touch in PARTCRAFT_FRESH), started with Node's permission switch, watched for time and memory.
 * A limit set by this program on one computer, not a container.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { realish } from './confine.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const CLI = path.join(HERE, 'partcraft.mjs');
/** What the program itself needs to read: the command line, the app's modules, lib, the vendor folders. */
const PROGRAM = [HERE, path.join(REPO, 'tools/cli'), path.join(REPO, 'public_html/assets/apps/partcraft/dev'),
  path.join(REPO, 'public_html/assets/vendor'), path.join(REPO, 'lib'), path.join(REPO, 'package.json')];

export const DEFAULTS = Object.freeze({ time: 60, memory: 512 });
export const EXIT_STOPPED = 3;
export const WATCH_MS = 200;
const STARTUP_MS = 180000;

/** Resident memory of a process in MB, or 0 when it cannot be read. */
function residentMB(pid) {
  try {
    if (process.platform === 'linux') {
      const m = /^VmRSS:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'));
      return m ? Number(m[1]) / 1024 : 0;
    }
    if (process.platform === 'win32') {
      const r = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
      const m = /"([\d.,  ]+) K"\s*$/m.exec(r.stdout || '');
      return m ? Number(m[1].replace(/\D/g, '')) / 1024 : 0;
    }
    return Number(spawnSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim()) / 1024 || 0;
  } catch { return 0; }
}

function killTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)]);
  else { try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } } }
}

/** Both the path as written and where its links lead, so the permission switch accepts either. */
const both = (list) => [...new Set(list.flatMap((p) => [path.resolve(p), realish(p)]))];

/**
 * Run `partcraft <args>` in a child. o: { name, args, read, write, outBase?, outFiles?, time, memory, cwd?, python, capture }
 * → { name, exit, seconds, peakMB, limit: null | 'time' | 'memory', stdout }
 */
export function runChild(o) {
  const read = both(o.read), write = both(o.write);
  const own = both(o.programWrite || []);   // the parent's temp folders: the command itself may use them, a script may not
  // the permission switch is the outer wall (whole folders); the guard in the child holds a script to the exact places
  const nodeWrite = both([...o.write, ...own, ...(o.outFiles || []).map((f) => path.dirname(path.resolve(f)))]);
  const spec = { read, write: both([...o.write, ...(o.outFiles || [])]), outBase: o.outBase ? path.resolve(o.outBase) : null, handoff: o.handoff || null };
  const flags = ['--permission', ...[...both(PROGRAM), ...read, ...nodeWrite].map((p) => `--allow-fs-read=${p}`), ...nodeWrite.map((p) => `--allow-fs-write=${p}`),
    `--max-old-space-size=${Math.max(16, Math.round(o.memory))}`, '--no-warnings', ...(o.python ? ['--experimental-wasm-jspi'] : [])];
  let t0 = process.hrtime.bigint();
  const child = spawn(process.execPath, [...flags, CLI, ...o.args], {
    cwd: o.cwd || process.cwd(), detached: process.platform !== 'win32',
    // nothing of the caller's environment (keys, tokens) goes to a script's process but what the system needs
    env: { ...Object.fromEntries(['PATH', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR'].filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]])), LANG: process.env.LANG || 'C.UTF-8', PARTCRAFT_FRESH: JSON.stringify(spec) },
    stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
  });
  let limit = null, peak = 0, stdout = '', tail = '';
  const stop = (why) => { if (!limit) { limit = why; killTree(child); } };
  let held = '';
  const emit = (line) => { const l = o.filter ? o.filter(line) : line; if (l !== null) process.stdout.write(l); };
  child.stdout.on('data', (d) => {
    if (o.capture) { if (stdout.length < 16e6) stdout += d; return; }
    if (!o.filter) { process.stdout.write(d); return; }
    held += d;
    for (let i; (i = held.indexOf('\n')) >= 0; held = held.slice(i + 1)) emit(held.slice(0, i + 1));
  });
  child.stderr.on('data', (d) => { tail = (tail + d).slice(-4000); if (!/heap limit|Reached heap|FATAL ERROR|<--- |\[\d+:0x/.test(d)) process.stderr.write(d); });
  // the time is the script's: it counts from the moment the child says the program is loaded (loading has a generous limit of its own)
  let timer = setTimeout(() => stop('time'), STARTUP_MS + o.time * 1000), started = false;
  child.stdio[3].on('data', () => {
    if (started) return;
    started = true; t0 = process.hrtime.bigint(); clearTimeout(timer);
    timer = setTimeout(() => stop('time'), Math.min(2 ** 31 - 1, o.time * 1000));
  });
  child.stdio[3].on('error', () => {});
  const watch = () => { const mb = residentMB(child.pid); if (mb > peak) peak = mb; if (mb > o.memory) stop('memory'); };
  const watcher = setInterval(watch, WATCH_MS);
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const onSignal = () => { killTree(child); process.exit(130); };
  for (const s of signals) process.on(s, onSignal);
  return new Promise((resolve) => {
    const done = (code, signal) => {
      clearTimeout(timer); clearInterval(watcher);
      if (held) emit(held);
      for (const s of signals) process.off(s, onSignal);
      // V8 ending the child at its heap limit is the memory limit too
      if (!limit && code !== 0 && /heap out of memory|Reached heap limit/i.test(tail)) limit = 'memory';
      const exit = limit ? EXIT_STOPPED : code === 0 || code === 1 || code === 2 ? code : 1;
      if (!limit && code !== 0 && code !== 1 && code !== 2) process.stderr.write(`${o.name}: error: the script's process ended unexpectedly (${signal || 'code ' + code}).\n`);
      resolve({ name: o.name, pid: child.pid, exit, seconds: Math.round(Number(process.hrtime.bigint() - t0) / 1e6) / 1000, peakMB: Math.round(Math.max(peak, limit === 'memory' ? o.memory : 0)), limit, stdout });
    };
    child.on('error', (e) => { process.stderr.write(`${o.name}: error: ${e.message}\n`); done(1, null); });
    child.on('close', done);
  });
}

export const stoppedLine = (r, limits) => `${r.name}: stopped: over ${r.limit === 'time' ? `${limits.time} s` : `${limits.memory} MB`}`;
/** 0 all passed · 1 a script failed · 2 wrong usage · 3 a script was stopped by a limit (3 wins over 1). */
export const exitOf = (codes) => (codes.includes(EXIT_STOPPED) ? EXIT_STOPPED : codes.includes(2) ? 2 : codes.some((c) => c) ? 1 : 0);

export function tempDir() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'partcraft-fresh-')));
  const remove = () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* nothing to remove */ } };
  process.on('exit', remove);
  return { dir, remove };
}

/**
 * The scripts of one call (or one pack), each in its own process, in order. A TypeScript script's part, and in a pack every
 * part-making script's part, is handed to the next as a file; the files asked for are made in a temp folder and put in place
 * only when every script has passed.
 *   o: { scripts: [{ file, lang, set? }], opt, limits, check, pack?: { dir, name }, read: [], write: [] }
 */
export async function runChain(o) {
  const { opt, limits, pack } = o;
  const JSONMODE = !!opt.json;
  const tmp = tempDir();
  const work = path.join(tmp.dir, 'work'), stage = path.join(tmp.dir, 'stage');
  fs.mkdirSync(work); fs.mkdirSync(stage);
  const part = path.join(work, 'part.partcraft.json');
  let have = null;   // the part the next script starts from
  if (opt.part) have = path.resolve(opt.part);
  const makes = (s) => s.lang === 'ts' || (!!pack && (s.lang === 'pcscript' || s.lang === 'python'));
  const lastMaker = o.scripts.reduce((n, s, i) => (makes(s) ? i : n), -1);
  // the files asked for, each in a folder of its own so two may share a name
  let outs = opt.outs.map((f) => path.resolve(f));
  if (pack && !outs.length && opt['out-dir'] && lastMaker >= 0) {
    const formats = String(opt.format || 'step').split(',').map((x) => x.trim().toLowerCase().replace(/^\./, '')).filter(Boolean);
    outs = formats.map((e) => path.resolve(opt['out-dir'], `${pack.name}.${e === 'json' ? 'partcraft.json' : e}`));
  }
  const staged = !o.check && lastMaker >= 0 ? outs.map((f, i) => { const d = path.join(stage, String(i)); fs.mkdirSync(d); return { to: f, from: path.join(d, path.basename(f)), dir: d }; }) : [];
  if (!pack && opt['out-dir'] && !o.check) fs.mkdirSync(opt['out-dir'], { recursive: true });
  if (pack && opt['out-dir'] && !o.check) fs.mkdirSync(opt['out-dir'], { recursive: true });
  const results = [];
  const unstage = (text) => {
    let t = text;
    for (const s of staged) t = t.split(s.dir + path.sep).join(path.relative(process.cwd(), path.dirname(s.to)) ? path.relative(process.cwd(), path.dirname(s.to)) + path.sep : '');
    return t;
  };
  const filter = (line) => {
    if (line.includes(work + path.sep)) {
      if (/^wrote /.test(line)) { const rest = line.slice(6).split(', ').filter((x) => !x.startsWith(work + path.sep)); return rest.length ? unstage('wrote ' + rest.join(', ')) : null; }
      return unstage(line.split(part).join('the part'));
    }
    return unstage(line);
  };

  for (let i = 0; i < o.scripts.length; i++) {
    const s = o.scripts[i], name = path.basename(s.file);
    const common = [...(opt.kernel ? ['--kernel', opt.kernel] : []), ...(JSONMODE ? ['--json'] : [])];
    const runArgs = () => ['run', s.file, '--lang', s.lang === 'python' ? 'python' : s.lang,
      ...(opt['no-check'] && !o.check ? ['--no-check'] : []), ...(opt.budget !== undefined ? ['--budget', opt.budget] : []), ...common];
    const final = i === lastMaker ? staged : [];
    const calls = [];
    const scriptWrite = o.write.slice(), scriptOut = [];
    if (o.check && pack) scriptWrite.push(stage);   // a script being checked may save: to a folder thrown away afterwards
    if (s.lang === 'pcscript' || s.lang === 'part') {
      if (o.check) calls.push(['check', s.file, ...(opt.strict ? ['--strict'] : []), ...(opt.report ? ['--report', opt.report] : []), ...(opt['no-build'] ? ['--no-build'] : []), ...(opt.size !== undefined ? ['--size', opt.size] : []), ...(opt['no-step'] ? ['--no-step'] : []), ...(opt['no-pictures'] ? ['--no-pictures'] : []), ...common]);
      if (!o.check || (pack && i < o.scripts.length - 1)) {
        const set = (s.set || []).flatMap((a) => ['--set', a]);
        for (const f of [part, ...final.map((x) => x.from)]) calls.push(['build', s.file, ...set, '--out', f, ...common]);
      }
    } else {
      const a = runArgs();
      for (const l of opt.load || []) a.push('--load', l);
      if (opt.lib && s.lang !== 'python') a.push('--lib', opt.lib);
      if (s.lang === 'python') {
        if (have) a.push('--part', have);
        if (o.check) { /* nothing is written */ }
        else if (pack) { for (const f of [part, ...final.map((x) => x.from)]) a.push('--out', f); }
        else if (opt['out-dir']) { a.push('--out-dir', opt['out-dir']); scriptOut.push(); if (opt.format) a.push('--format', opt.format); scriptWrite.push(opt['out-dir']); }
        else { for (const f of opt.outs) { a.push('--out', f); scriptOut.push(f); } }
      } else {
        if (have) a.push('--part', have);
        else if (s.lang === 'ts' && opt.new) a.push('--new');
        if (s.lang === 'ts' && !o.check) { a.push('--out', part); for (const f of final) a.push('--out', f.from); }
        if (opt['save-ws'] && i === o.scripts.length - 1) { a.push('--save-ws', opt['save-ws']); scriptOut.push(opt['save-ws']); }
      }
      calls.push(a);
    }
    const rec = { name, pid: 0, exit: 0, seconds: 0, peakMB: 0, limit: null, outputs: [] };
    for (const args of calls) {
      const r = await runChild({
        name, args, python: s.lang === 'python', time: Math.max(0.05, limits.time - rec.seconds), memory: limits.memory,
        read: o.read, write: scriptWrite, outFiles: scriptOut, outBase: pack && opt['out-dir'] && !o.check ? opt['out-dir'] : o.check && pack ? stage : null,
        handoff: part, programWrite: [work, stage, ...(o.check && opt.report ? [opt.report] : [])], cwd: pack ? pack.dir : process.cwd(),
        capture: JSONMODE, filter: JSONMODE ? null : filter,
      });
      rec.pid = r.pid; rec.seconds = Math.round((rec.seconds + r.seconds) * 1000) / 1000; rec.peakMB = Math.max(rec.peakMB, r.peakMB);
      rec.exit = r.exit; rec.limit = r.limit;
      if (JSONMODE && r.stdout.trim()) { const text = unstage(r.stdout.trim()); try { rec.outputs.push(JSON.parse(text)); } catch { rec.outputs.push({ text }); } }
      if (r.exit) break;
    }
    results.push(rec);
    if (rec.limit) process.stderr.write(stoppedLine(rec, limits) + '\n');
    if (pack && rec.exit && !JSONMODE) process.stderr.write(`${name}: ${o.check ? 'failed the check' : 'failed'} (code ${rec.exit}).\n`);
    if (makes(s) && !rec.exit && fs.existsSync(part)) have = part;
    if (pack && rec.exit && !o.check) break;   // the next script of a pack builds on this one
    if (!pack && !o.check && rec.exit && s.lang === 'ts') break;   // later steps would build on a part that was not made
  }
  const code = exitOf(results.map((r) => r.exit));
  const written = [];
  if (!code && staged.length) {
    for (const s of staged) {
      if (!fs.existsSync(s.dir)) continue;
      for (const f of fs.readdirSync(s.dir)) { const to = path.join(path.dirname(s.to), f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(s.dir, f), to); written.push(to); }
    }
  } else if (code && staged.length && !JSONMODE) process.stderr.write('Nothing was saved to --out: a script did not pass.\n');
  if (pack && !o.check && !JSONMODE && lastMaker < 0 && outs.length) process.stderr.write('note: no script of this pack makes a part, so nothing was written to --out.\n');
  if (!o.check && !JSONMODE && lastMaker >= 0 && !outs.length && !code) process.stdout.write('Nothing was saved: give --out <file> to save the part.\n');
  tmp.remove();
  if (JSONMODE) process.stdout.write(JSON.stringify({ ok: code === 0, exit: code, limits, results: results.map((r) => ({ script: r.name, pid: r.pid, exit: r.exit, seconds: r.seconds, peakMB: r.peakMB, limit: r.limit, output: r.outputs.length > 1 ? r.outputs : r.outputs[0] ?? null })), written }) + '\n');
  return code;
}
