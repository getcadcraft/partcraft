/* SPDX-License-Identifier: Apache-2.0 */
/**
 * freshcmd.mjs — what partcraft.mjs does for `run --fresh`, `check --fresh`, `pack`, and run/check/info of a .pcpack.
 * env comes from partcraft.mjs: { DEV, Usage, say, finish, SC, PR, PP, literal, assign, applyAndReport }
 */
import fs from 'node:fs';
import path from 'node:path';
import { runChain, tempDir, DEFAULTS } from './fresh.mjs';
import { makePack, readPack, declared, refuseValue, langOf, safeName } from './pack.mjs';

export const isPack = (f) => /\.pcpack$/i.test(f || '');

function number(env, opt, k, min) {
  if (opt[k] === undefined) return undefined;
  const n = Number(opt[k]);
  if (!(n >= min && n <= 1e9)) throw new env.Usage(k === 'time' ? '--time is a number of seconds, e.g. 60.' : `--memory is a number of MB, ${min} or more.`);
  return n;
}
const limitsOf = (env, opt) => ({ time: number(env, opt, 'time', 0.1), memory: number(env, opt, 'memory', 16) });
const dirs = (list) => (list || []).map((d) => path.resolve(d));
const fileDirs = (opt) => [...(opt.load || []).map((a) => path.resolve(a.slice(a.indexOf('=') + 1))), ...(opt.part ? [path.resolve(opt.part)] : [])];

function mustRead(env, f) {
  try { fs.accessSync(f, fs.constants.R_OK); } catch { throw new env.Usage(`Cannot read ${f}: no such file or no permission.`); }
}

/** `run --fresh a b …` and `check --fresh a b …` */
export async function fresh(env, pos, opt, check) {
  if (!pos.length) throw new env.Usage(check ? 'partcraft check --fresh <part|script> …' : 'partcraft run --fresh <script.craft|.lua|.ts|.py> …');
  const given = opt.lang === undefined ? null : ({ craft: 'craft', craftscript: 'craft', lua: 'lua', python: 'python', py: 'python', ts: 'ts', typescript: 'ts' })[String(opt.lang).toLowerCase()];
  if (given === undefined) throw new env.Usage('--lang is craft, lua, python or ts.');
  const scripts = pos.map((file) => {
    mustRead(env, file);
    const lang = given || langOf(file) || (check ? 'part' : 'craft');
    return { file, lang: lang === 'pcscript' ? 'part' : lang };
  });
  if (!check) {
    if (scripts.some((s) => s.lang === 'part')) throw new env.Usage('run takes scripts (.craft .lua .ts .py); a part is checked with check, built with build.');
    const py = scripts.filter((s) => s.lang === 'python').length;
    if (py && py !== scripts.length) throw new env.Usage('Give Python scripts only, or CraftScript, Lua and TypeScript scripts only.');
    if (opt.new && !scripts.some((s) => s.lang === 'ts')) throw new env.Usage('--new goes with TypeScript scripts that use `part`.');
    if (opt.new && opt.part) throw new env.Usage('Give --new or --part, not both.');
    if (py && scripts.length > 1 && opt.outs.length) throw new env.Usage('--out names the files of one script: with several scripts give --out-dir <dir> [--format step,stl].');
    if (opt['out-dir'] && opt.outs.length) throw new env.Usage('Give --out or --out-dir, not both.');
  }
  const l = limitsOf(env, opt);
  const limits = { time: l.time ?? DEFAULTS.time, memory: l.memory ?? DEFAULTS.memory };
  const read = [...pos.map((f) => path.dirname(path.resolve(f))), ...fileDirs(opt), ...(opt.lib ? [path.resolve(opt.lib)] : []), ...dirs(opt['allow-read'])];
  const write = [...dirs(opt['allow-write']), ...(opt['out-dir'] ? [path.resolve(opt['out-dir'])] : [])];
  for (const d of write) fs.mkdirSync(d, { recursive: true });   // the permission switch needs a folder to be there to allow what is in it
  if (opt.report !== undefined && check) fs.mkdirSync(opt.report, { recursive: true });
  // the files a command was told to write; a script may write them too
  const o = { scripts, opt: { ...opt, outs: opt.outs }, limits, check, read, write: [...write, ...opt.outs.map((f) => path.resolve(f)), ...(opt['save-ws'] ? [path.resolve(opt['save-ws'])] : [])] };
  process.exitCode = await runChain(o);
}

async function open(env, file) {
  const { readZip } = await import(env.DEV + 'meshimport.js');
  return readPack(file, readZip);
}

export async function pack(env, pos, opt) {
  if (!pos.length || !opt.out) throw new env.Usage('partcraft pack <script…> [--load name=file …] [--name n] [--version v] [--time s] [--memory MB] -o <file.pcpack>.');
  if (!isPack(opt.out)) throw new env.Usage('-o names a .pcpack file.');
  const l = limitsOf(env, opt);
  const name = opt.name ?? path.basename(opt.out).replace(/\.pcpack$/i, '');
  if (!safeName(name)) throw new env.Usage('--name is a plain name, without folders.');
  const version = String(opt.version ?? '1').slice(0, 40);
  const { zipStored } = await import(env.DEV + 'export.js');
  let made;
  try {
    made = makePack(env, { files: pos, load: opt.load, name, version, limits: { time: l.time ?? DEFAULTS.time, memory: l.memory ?? DEFAULTS.memory }, zipStored });
  } catch (e) { throw new env.Usage(e.message); }
  fs.writeFileSync(opt.out, made.bytes);
  if (!opt.json) for (const w of made.warnings) process.stderr.write('warning: ' + w + '\n');
  env.say(`Wrote ${opt.out}: ${made.manifest.scripts.length} script${made.manifest.scripts.length === 1 ? '' : 's'}, ${made.manifest.files.length} file${made.manifest.files.length === 1 ? '' : 's'}, limits ${made.manifest.limits.time} s and ${made.manifest.limits.memory} MB.`);
  env.finish(0, { written: [opt.out], pack: made.manifest, warnings: made.warnings });
}

export async function packInfo(env, file) {
  const { manifest: m } = await open(env, file);
  env.say(`${m.name}  version ${m.version}  (pack format ${m.format})`);
  env.say(`Limits: ${m.limits?.time ?? DEFAULTS.time} s and ${m.limits?.memory ?? DEFAULTS.memory} MB for each script.`);
  for (const k of ['allowRead', 'allowWrite']) if (m.limits?.[k]?.length) env.say(`Asks to ${k === 'allowRead' ? 'read' : 'write'} (only with --trust): ${m.limits[k].join(', ')}`);
  env.say('Scripts, in run order:');
  for (const s of m.scripts) {
    env.say(`  ${s.file}  (${s.lang})`);
    for (const p of s.params || []) env.say(`      ${p.name} = ${p.default}${p.unit ? `  [${p.unit}]` : ''}${p.min !== undefined ? `  ${p.min} to ${p.max}` : ''}`);
  }
  for (const l of m.load) env.say(`Loaded: ${l.name} = ${l.file}`);
  env.say('Files:');
  for (const f of m.files) env.say(`  ${f.name}  ${f.size} bytes  ${f.sha256.slice(0, 16)}`);
  env.finish(0, { pack: m });
}

/** `run <x.pcpack> [name=value …]` and `check <x.pcpack>` */
export async function packRun(env, pos, opt, check) {
  const [file, ...values] = pos;
  if (check && values.length) throw new env.Usage('check takes the pack alone.');
  for (const v of values) if (!/^[A-Za-z_][A-Za-z0-9_]*=./.test(v)) throw new env.Usage(`After the pack give name=value (got "${v}").`);
  if (opt.load?.length || opt.part || opt.new || opt.lib || opt['save-ws']) throw new env.Usage('A pack brings its own files: --load, --part, --new, --lib and --save-ws do not go with it.');
  if (opt['out-dir'] && opt.outs.length) throw new env.Usage('Give --out or --out-dir, not both.');
  if (opt.format && !opt['out-dir']) throw new env.Usage('--format goes with --out-dir.');
  const { manifest: m, files } = await open(env, file);
  const num = (x, d) => (Number.isFinite(x) && x > 0 ? x : d);
  const own = { time: num(m.limits?.time, DEFAULTS.time), memory: num(m.limits?.memory, DEFAULTS.memory) };
  const l = limitsOf(env, opt);
  for (const k of ['time', 'memory']) if (l[k] !== undefined && l[k] > own[k] && !opt.trust) throw new env.Usage(`--${k} ${l[k]} is above the pack's limit of ${own[k]}: raising a pack's limit needs --trust.`);
  if ((opt['allow-read']?.length || opt['allow-write']?.length) && !opt.trust) throw new env.Usage('A pack reads only its own files and writes only to --out and --out-dir: --allow-read and --allow-write need --trust.');
  const tmp = tempDir();
  const dir = path.join(tmp.dir, 'pack');
  fs.mkdirSync(dir);
  for (const [n, data] of files) fs.writeFileSync(path.join(dir, n), data);
  // the typed parameters given: refused before anything runs, as `set` refuses them
  const sets = new Map(), errors = [];
  const readIn = (p) => fs.readFileSync(path.resolve(dir, p), 'utf8');
  const parts = new Map();
  for (const s of m.scripts) {
    if (s.lang !== 'pcscript') continue;
    try { parts.set(s.file, declared(env, readIn(s.file), readIn)); } catch (e) { throw Object.assign(new Error(`${s.file}: ${e.errors ? e.errors.map((x) => `${x.line ?? ''}: ${x.message}`).join(' ') : e.message}`), { problem: true }); }
  }
  for (const v of values) {
    const i = v.indexOf('='), name = v.slice(0, i), value = v.slice(i + 1);
    const holders = [...parts].filter(([, p]) => p.params.some((q) => q.name === name));
    if (!holders.length) { errors.push(`There is no parameter "${name}" in this pack (partcraft info ${path.basename(file)} lists them).`); continue; }
    for (const [script, p] of holders) {
      const d = p.params.find((q) => q.name === name);
      const why = refuseValue(d, value, env.literal(value));
      if (why) { errors.push(why); continue; }
      const trial = structuredClone(p.part);
      let bad;
      try { const a = env.assign(trial, [v]); bad = a.errors.length ? a.errors : env.applyAndReport(trial).errors; } catch (e) { bad = [e.message]; }
      if (bad.length) { errors.push(...bad); continue; }
      p.part = trial;
      sets.set(script, [...(sets.get(script) || []), v]);
    }
  }
  if (errors.length) {
    for (const e of errors) env.say('error: ' + e);
    env.say('Nothing was run.');
    tmp.remove();
    env.finish(1, { errors });
    return;
  }
  const extra = opt.trust ? { read: dirs([...(opt['allow-read'] || []), ...(m.limits?.allowRead || [])]), write: dirs([...(opt['allow-write'] || []), ...(m.limits?.allowWrite || [])]) } : { read: [], write: [] };
  const limits = { time: l.time ?? own.time, memory: l.memory ?? own.memory };
  for (const d of [...extra.write, ...(opt['out-dir'] && !check ? [path.resolve(opt['out-dir'])] : [])]) fs.mkdirSync(d, { recursive: true });
  const scripts = m.scripts.map((s) => ({ file: path.join(dir, s.file), lang: s.lang, set: sets.get(s.file) }));
  const outs = check ? [] : opt.outs;
  const write = [...extra.write, ...outs.map((f) => path.resolve(f)), ...(opt['out-dir'] && !check ? [path.resolve(opt['out-dir'])] : [])];
  process.exitCode = await runChain({
    scripts, check, limits, pack: { dir, name: m.name }, read: [dir, ...extra.read], write,
    opt: { json: opt.json, kernel: opt.kernel, budget: opt.budget, strict: opt.strict, format: opt.format, outs, 'out-dir': check ? undefined : opt['out-dir'], load: m.load.map((x) => `${x.name}=${path.join(dir, x.file)}`) },
  });
  tmp.remove();
}
