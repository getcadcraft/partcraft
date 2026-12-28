#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-fresh-run.mjs — MW.1611: `partcraft run --fresh` / `check --fresh` (spawned): a process per script with limits on time,
 * memory, files and network, and the part handed from one TypeScript script to the next.
 *   timeout 600 node tools/partcraft-test/test-fresh-run.mjs [limits|files|net|state …] [--verbose]
 *   With no section named every one runs; on a loaded computer run them one at a time.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(REPO, 'tools/partcraft-cli/partcraft.mjs');
const PLATE = path.join(REPO, 'tools/partcraft-cli/examples/plate.ts');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pc-fresh-')));
const TMP = path.join(ROOT, 'run');
fs.mkdirSync(path.join(TMP, 'data'), { recursive: true });
const cli = (...a) => { const r = spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', cwd: TMP, timeout: 240000, maxBuffer: 1e8 }); return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr }; };
const at = (f) => path.join(TMP, f);
const write = (f, s) => fs.writeFileSync(at(f), s);
const want = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const section = (n) => !want.length || want.includes(n);
const json = (r) => { try { return JSON.parse(r.out); } catch { return null; } };

let r, j;
write('loop.craft', 'while true\nend\n');
write('after.craft', 'disp(41 + 1)\n');
write('grow.craft', 'a = {}; n = 0\nwhile true\n  n = n + 1;\n  a{n} = zeros(500,500);\nend\n');

if (section('limits')) {
// (a) time
r = cli('run', '--fresh', 'loop.craft', 'after.craft', '--time', '2', '--json');
j = json(r);
ok(r.code === 3 && j && j.results[0].limit === 'time' && j.results[0].exit === 3, `a loop is stopped by --time with code 3 (${r.code} ${r.err})`);
ok(j && j.results[0].seconds < 4, 'stopped within 4 s of its start: ' + j?.results[0].seconds);
ok(j && j.results[1].exit === 0 && j.results[1].output.output === '42\n', 'the script after it still runs');
ok(/loop\.craft: stopped: over 2 s/.test(r.err), 'the line names the script and the limit: ' + r.err);
// (b) memory
r = cli('run', '--fresh', 'grow.craft', '--memory', '128', '--json');
j = json(r);
ok(r.code === 3 && j?.results[0].limit === 'memory' && /grow\.craft: stopped: over 128 MB/.test(r.err), `a growing list is stopped by --memory (${r.code} ${r.err.slice(0, 200)})`);
// 128 MB is under what the program itself takes; with room for that, it is the growing list that is stopped and the next script passes
r = cli('run', '--fresh', 'grow.craft', 'after.craft', '--memory', '320', '--json');
j = json(r);
ok(j?.results[0].limit === 'memory' && j.results[0].peakMB >= 320 && j.results[1].exit === 0, 'over 320 MB stopped, a small script fits: ' + r.err.slice(0, 200));

}
if (section('files')) {
// (c) files
write('data/in.csv', '1,2\n');
fs.writeFileSync(path.join(ROOT, 'outside.csv'), '9,9\n');
fs.symlinkSync('/etc/hostname', at('link.csv'));
const refused = (src, name, what, re) => { write(name, src); const x = cli('run', '--fresh', name); ok(x.code === 1 && re.test(x.all), `${what}: ${x.code} ${x.all.slice(0, 300)}`); };
refused("a = load('/etc/hostname')\n", 'c1.craft', 'CraftScript /etc/hostname', /reading \/etc\/hostname is not allowed/);
refused("a = load('../outside.csv')\n", 'c2.craft', 'CraftScript ../', /reading \.\.\/outside\.csv .* is not allowed/);
refused("a = load('link.csv')\n", 'c3.craft', 'a link that leads outside', /reading link\.csv \(\/etc\/hostname\) is not allowed/);
refused("save('beside.csv', [1 2])\n", 'c4.craft', 'CraftScript write beside', /writing beside\.csv .* is not allowed/);
refused("local r = cc and cc.load\nlocal f = io and io.open('/etc/hostname')\nerror('io ' .. tostring(io) .. ' /etc/hostname')\n", 'l1.lua', 'Lua has no io library', /io nil \/etc\/hostname/);
refused("const a = load('/etc/hostname');\n", 't1.ts', 'TypeScript /etc/hostname', /reading \/etc\/hostname is not allowed/);
refused("save('beside.csv', [1, 2]);\n", 't2.ts', 'TypeScript write beside', /writing beside\.csv .* is not allowed/);
ok(!fs.existsSync(at('beside.csv')), 'nothing was written beside the scripts');
write('py.py', "for f in ['/etc/hostname', '../outside.csv']:\n    try:\n        print('READ', open(f).read())\n    except OSError as e:\n        print('refused', e)\nopen('beside.txt', 'w').write('x')\n");
r = cli('run', '--fresh', 'py.py');
ok(/refused .*'\/etc\/hostname'/.test(r.out) && /refused .*'\.\.\/outside\.csv'/.test(r.out) && !/READ/.test(r.out), 'Python cannot read them: ' + r.all);
ok(!fs.existsSync(at('beside.txt')), 'a Python write stays inside the interpreter');
write('rd.craft', "a = load('" + path.join(ROOT, 'outside.csv') + "'); disp(a)\n");
fs.mkdirSync(path.join(ROOT, 'shared'));
fs.writeFileSync(path.join(ROOT, 'shared/s.csv'), '5,6\n');
write('rd.craft', `a = load('${path.join(ROOT, 'shared/s.csv')}'); disp(a)\n`);
ok(cli('run', '--fresh', 'rd.craft').code === 1, 'a folder not allowed is refused');
r = cli('run', '--fresh', 'rd.craft', '--allow-read', path.join(ROOT, 'shared'));
ok(r.code === 0 && /5/.test(r.out), 'a file in an --allow-read folder is read: ' + r.all);
write('wr.craft', "save('out/made.csv', [1 2])\n");
r = cli('run', '--fresh', 'wr.craft', '--allow-write', 'out');
ok(r.code === 0 && fs.existsSync(at('out/made.csv')), 'a write into an --allow-write folder: ' + r.all);

}
if (section('net')) {
// (d) network: the scripts have no call for it, and the child takes node's away
write('n.craft', "x = fetch('http://127.0.0.1:1/')\n");
ok(cli('run', '--fresh', 'n.craft').code === 1, 'CraftScript has no fetch');
write('n.lua', "assert(fetch == nil and js == nil and io == nil and os.execute == nil, 'a way out')\n");
r = cli('run', '--fresh', 'n.lua');
ok(r.code === 0, 'Lua has no way out: ' + r.all);
write('n.ts', "fetch('http://127.0.0.1:1/');\n");
ok(cli('run', '--fresh', 'n.ts').code === 1, 'TypeScript: fetch is refused by the type check');
ok(cli('run', '--fresh', '--no-check', 'n.ts').code === 1, 'TypeScript: and without the type check');
write('n.py', "import importlib\ntry:\n    s = importlib.import_module('socket'); s.socket().connect(('127.0.0.1', 1)); print('CONNECTED')\nexcept Exception as e:\n    print('no socket', e)\ntry:\n    importlib.import_module('urllib.request').urlopen('http://127.0.0.1:1/'); print('CONNECTED')\nexcept Exception as e:\n    print('no url', e)\n");
r = cli('run', '--fresh', 'n.py');
ok(!/CONNECTED/.test(r.out) && /no socket/.test(r.out) && /no url/.test(r.out), 'Python has no network: ' + r.all);
const probe = `const { closeNetwork } = await import(${JSON.stringify(pathToFileURL(path.join(REPO, 'tools/partcraft-cli/confine.mjs')).href)}); closeNetwork();
const tried = { fetch: () => fetch('http://127.0.0.1:1/'), ws: () => new WebSocket('ws://127.0.0.1:1/'), builtin: () => process.getBuiltinModule('net') };
for (const m of ['net', 'tls', 'http', 'https', 'http2', 'dgram', 'dns']) tried[m] = () => import('node:' + m);
for (const [k, f] of Object.entries(tried)) { try { await f(); console.log('OPEN ' + k); } catch (e) { console.log('closed ' + k); } }`;
r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', timeout: 60000 });
ok(r.status === 0 && !/OPEN/.test(r.stdout) && (r.stdout.match(/closed/g) || []).length === 10, 'the node ways to the network are closed: ' + r.stdout + r.stderr);

}
if (section('state')) {
// (e) a process each, nothing carried over
write('v1.craft', 'secret = 7\n');
write('v2.craft', 'disp(secret)\n');
r = cli('run', '--fresh', 'v1.craft', 'v2.craft', '--json');
j = json(r);
ok(j && j.results[0].pid && j.results[0].pid !== j.results[1].pid, 'two processes');
ok(r.code === 1 && j?.results[1].exit === 1, 'the second does not see the first\'s variable');
ok(cli('run', 'v1.craft', 'v2.craft').code === 0, 'without --fresh it does, as before');
// (h) --json
ok(j && j.results.every((x) => 'script' in x && 'exit' in x && x.seconds >= 0 && x.peakMB > 0 && x.limit === null), 'records: name, exit, seconds, peak MB, limit');

// (f) the two-step TypeScript part
fs.copyFileSync(PLATE, at('plate.ts'));
write('boss.ts', "const s = part.sketch('Plate.end', { name: 'BossSketch' });\ns.circle(30, 20, 6);\npart.extrude(s, 4, { name: 'Boss' });\n");
r = cli('run', 'plate.ts', 'boss.ts', '--new', '--out', 'direct.partcraft.json');
const r2 = cli('run', '--fresh', 'plate.ts', 'boss.ts', '--new', '--out', 'fresh.partcraft.json');
ok(r.code === 0 && r2.code === 0 && fs.readFileSync(at('direct.partcraft.json'), 'utf8') === fs.readFileSync(at('fresh.partcraft.json'), 'utf8'), 'the handed-on part is the same file: ' + r2.all);
write('bad.ts', "part.extrude('Nope', 4);\n");
r = cli('run', '--fresh', 'plate.ts', 'bad.ts', '--out', 'no.partcraft.json');
ok(r.code === 1 && !fs.existsSync(at('no.partcraft.json')), 'a failed second script writes no file: ' + r.all);

// (g) Python part
write('box.py', "import cadcraft\npart = cadcraft.part\ns = part.sketch('top')\ns.rect([-30, -20], width=60, height=40)\ns.finish()\npart.add('extrude', sketch=s.name, depth=10)\n");
r = cli('run', '--fresh', 'box.py', '--out', 'box.step');
ok(r.code === 0 && fs.existsSync(at('box.step')), 'a Python part script writes its STEP: ' + r.all);

// check --fresh, usage
r = cli('check', '--fresh', 'after.craft', path.relative(TMP, at('direct.partcraft.json')));
ok(r.code === 0, 'check --fresh of a script and a part: ' + r.all);
ok(cli('run', '--time', '5', 'after.craft').code === 2, '--time without --fresh is refused');
ok(cli('info', '--fresh', 'direct.partcraft.json').code === 2, '--fresh goes with run and check only');
ok(cli('run', '--fresh', 'after.craft', '--time', '-1').code === 2, 'a bad --time is refused');

}
fs.rmSync(ROOT, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
