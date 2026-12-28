#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-pack-cli.mjs — MW.1611: `partcraft pack`, and run / check / info of a .pcpack (spawned).
 *   timeout 600 node tools/partcraft-test/test-pack-cli.mjs [--verbose]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(REPO, 'tools/partcraft-cli/partcraft.mjs');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const EX = path.join(REPO, 'tools/partcraft-cli/examples');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pc-pack-')));
const SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'elsewhere');
fs.mkdirSync(SRC); fs.mkdirSync(OUT);
const cli = (cwd, ...a) => { const r = spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', cwd, timeout: 240000, maxBuffer: 1e8 }); return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr }; };
const write = (f, s) => fs.writeFileSync(path.join(SRC, f), s);
const { zipStored } = await import(DEV + 'export.js');
const { readZip } = await import(DEV + 'meshimport.js');

fs.copyFileSync(path.join(EX, 'plate.ts'), path.join(SRC, 'plate.ts'));
fs.copyFileSync(path.join(EX, 'bracket.pcscript'), path.join(SRC, 'bracket.pcscript'));
write('table.csv', '1,2\n3,4\n');
write('sum.craft', 'disp(sum(t(:)))\n');

// (a) the same output and part file as running the scripts directly; (f) the same bytes twice
let r = cli(SRC, 'pack', 'sum.craft', 'plate.ts', '--load', 't=table.csv', '-o', '../job.pcpack');
ok(r.code === 0 && fs.existsSync(path.join(ROOT, 'job.pcpack')), 'pack: ' + r.all);
const first = fs.readFileSync(path.join(ROOT, 'job.pcpack'));
cli(SRC, 'pack', 'sum.craft', 'plate.ts', '--load', 't=table.csv', '-o', '../job.pcpack');
ok(first.equals(fs.readFileSync(path.join(ROOT, 'job.pcpack'))), 'the same files make the same bytes');
const direct = cli(SRC, 'run', 'sum.craft', 'plate.ts', '--load', 't=table.csv', '--new', '--out', 'direct.partcraft.json');
r = cli(OUT, 'run', '../job.pcpack', '--out', 'p.partcraft.json');
ok(direct.code === 0 && r.code === 0 && r.out.startsWith('10\n'), 'the pack runs in another folder with the same output: ' + r.all);
ok(r.code === 0 && fs.readFileSync(path.join(OUT, 'p.partcraft.json'), 'utf8') === fs.readFileSync(path.join(SRC, 'direct.partcraft.json'), 'utf8'), 'and the same part file');
r = cli(OUT, 'info', '../job.pcpack');
ok(r.code === 0 && /sum\.craft/.test(r.out) && /t = table\.csv/.test(r.out), 'info lists it: ' + r.all);

// (b) a changed byte
const changed = Buffer.from(first); changed[changed.indexOf('disp(sum(t(:)))') + 5] ^= 1;
fs.writeFileSync(path.join(ROOT, 'changed.pcpack'), changed);
r = cli(OUT, 'run', '../changed.pcpack');
ok(r.code === 1 && /sum\.craft was changed/.test(r.all), 'a changed script is refused by name: ' + r.all);

// (c) typed parameters
r = cli(SRC, 'pack', 'bracket.pcscript', '-o', '../br.pcpack');
ok(r.code === 0, 'pack of a part script: ' + r.all);
r = cli(OUT, 'info', '../br.pcpack');
ok(/width = 120 {2}\[length\]/.test(r.out), 'info shows the parameter with its unit: ' + r.all);
r = cli(OUT, 'run', '../br.pcpack', 'width=2in', '--out', 'w.partcraft.json');
ok(r.code === 0 && /2in/.test(fs.readFileSync(path.join(OUT, 'w.partcraft.json'), 'utf8')), 'width=2in is taken: ' + r.all);
for (const bad of ['width=-1', 'width=3kg', 'width=30deg', 'nothing=1']) {
  r = cli(OUT, 'run', '../br.pcpack', bad, '--out', 'bad.step');
  ok(r.code === 1 && !fs.existsSync(path.join(OUT, 'bad.step')), `${bad} is refused: ${r.code} ${r.all}`);
}
r = cli(OUT, 'run', '../br.pcpack', '--out-dir', 'made');
ok(r.code === 0 && fs.existsSync(path.join(OUT, 'made/br.step')), '--out-dir writes <name>.step: ' + r.all);

// (d) limits
write('loop.craft', 'while true\nend\n');
cli(SRC, 'pack', 'loop.craft', '--time', '2', '-o', '../loop.pcpack');
r = cli(OUT, 'run', '../loop.pcpack');
ok(r.code === 3 && /loop\.craft: stopped: over 2 s/.test(r.all), 'the pack\'s time limit stops the loop: ' + r.all);
r = cli(OUT, 'run', '../loop.pcpack', '--time', '100');
ok(r.code === 2 && /--trust/.test(r.all), 'a higher --time needs --trust: ' + r.all);
r = cli(OUT, 'run', '../loop.pcpack', '--time', '1');
ok(r.code === 3 && /over 1 s/.test(r.all), 'a lower one is taken');
r = cli(OUT, 'run', '../loop.pcpack', '--allow-write', '.');
ok(r.code === 2, '--allow-write needs --trust');
write('spy.craft', "a = load('/etc/hostname')\n");
cli(SRC, 'pack', 'spy.craft', '-o', '../spy.pcpack');
r = cli(OUT, 'run', '../spy.pcpack');
ok(r.code === 1 && /reading \/etc\/hostname is not allowed/.test(r.all), 'a pack reads only its own files: ' + r.all);
write('reader.craft', "a = loadtxt('other.csv')\n");
write('reader2.craft', "a = load('other.csv')\n");
r = cli(SRC, 'pack', 'reader2.craft', '-o', '../rd.pcpack');
ok(r.code === 0 && /reads "other\.csv"/.test(r.err), 'pack warns of a file that is not named: ' + r.all);

// (e) check
r = cli(OUT, 'check', '../br.pcpack');
ok(r.code === 0, 'check of a good pack: ' + r.all);
write('fail.pcscript', fs.readFileSync(path.join(EX, 'bracket.pcscript'), 'utf8') + '\nexpect size x <= 100\n');
cli(SRC, 'pack', 'bracket.pcscript', 'fail.pcscript', '-o', '../f.pcpack');
r = cli(OUT, 'check', '../f.pcpack');
ok(r.code === 1 && /fail\.pcscript: failed the check/.test(r.all) && !/bracket\.pcscript: failed/.test(r.all), 'check names the failing script: ' + r.all);

// the parameter reaches the later scripts through the part; a script that saves passes check
write('ask.craft', "w = param('width'); disp(w); save('w.csv', w)\n");
cli(SRC, 'pack', 'bracket.pcscript', 'ask.craft', '-o', '../ask.pcpack');
r = cli(OUT, 'run', '../ask.pcpack', 'width=5in', '--out-dir', 'asked');
ok(r.code === 0 && /^127$/m.test(r.out) && fs.existsSync(path.join(OUT, 'asked/w.csv')), 'the later script reads the set width, its file goes to --out-dir: ' + r.all);
r = cli(OUT, 'check', '../ask.pcpack');
ok(r.code === 0 && !fs.existsSync(path.join(OUT, 'w.csv')), 'check runs it and keeps nothing: ' + r.all);

// (g) a path that leaves the folder
const zip = readZip(new Uint8Array(first));
const entries = [];
for (const [name, get] of zip) entries.push({ name: name === 'table.csv' ? '../x' : name, data: await get() });
fs.writeFileSync(path.join(ROOT, 'escape.pcpack'), zipStored(entries));
r = cli(OUT, 'run', '../escape.pcpack');
ok(r.code === 1 && /\.\.\/x/.test(r.all) && !fs.existsSync(path.join(ROOT, 'x')), 'a zip with ../x is refused: ' + r.all);

fs.rmSync(ROOT, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
