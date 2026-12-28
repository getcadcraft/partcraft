#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw1422-cli.mjs — 0.16 MW.1422: `partcraft run x.ts [--part in | --new] --out out` (spawned): the script's `part` calls become
 * steps of a new or a saved part; a refused step, a type finding or a failed script writes no file.
 *   timeout 120 node tools/partcraft-test/test-mw1422-cli.mjs [--verbose]
 *   With MW1422_KEEP=<dir> the made files are copied there (for browser-cli-tsrun.mjs).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(REPO, 'tools/partcraft-cli/partcraft.mjs');
const PLATE = path.join(REPO, 'tools/partcraft-cli/examples/plate.ts');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-mw1422-'));
const cli = (...a) => { const r = spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', cwd: TMP, timeout: 90000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const at = (f) => path.join(TMP, f);
const has = (f) => fs.existsSync(at(f));
const read = (f) => JSON.parse(fs.readFileSync(at(f), 'utf8'));
const write = (f, s) => fs.writeFileSync(at(f), s);
const P = await import(DEV + 'part.js');

let r = cli('run', PLATE, '--new', '--out', 'plate.partcraft.json');
ok(r.code === 0 && has('plate.partcraft.json'), 'new part: exit 0 ' + r.err);
ok(/Added 6 steps to a new part/.test(r.out) && /Plate \(extrude\)/.test(r.out) && /Fillet1 \(fillet\)/.test(r.out), 'the steps are listed: ' + r.out);
const types = (f) => read(f).features.map((x) => x.type).join();
ok(types('plate.partcraft.json') === 'sketch,extrude,sketch,hole,lpattern,fillet', 'ordinary steps: ' + types('plate.partcraft.json'));
r = cli('info', 'plate.partcraft.json');
ok(r.code === 0, 'the saved part builds ' + r.out + r.err);

// no --part and no --new is a new part; no --out saves nothing and says so
const before = fs.readdirSync(TMP).sort().join();
r = cli('run', PLATE);
ok(r.code === 0 && /Nothing was saved: give --out/.test(r.out) && fs.readdirSync(TMP).sort().join() === before, 'no --out: nothing written ' + r.out);

// a saved part: the new steps come after the old ones; the input file is not touched
write('boss.ts', "const s = part.sketch('Plate.end', { name: 'BossSketch' });\ns.circle(30, 20, 6);\npart.extrude(s, 4, { name: 'Boss' });\n");
const was = fs.readFileSync(at('plate.partcraft.json'), 'utf8');
r = cli('run', 'boss.ts', '--part', 'plate.partcraft.json', '--out', 'boss.partcraft.json');
ok(r.code === 0, 'existing part: exit 0 ' + r.err);
ok(types('boss.partcraft.json') === 'sketch,extrude,sketch,hole,lpattern,fillet,sketch,extrude', 'new steps after the old: ' + types('boss.partcraft.json'));
ok(fs.readFileSync(at('plate.partcraft.json'), 'utf8') === was, 'the input is not overwritten');

// an empty part as the start; two scripts, the second sees the first one's steps (part() and face names)
write('empty.partcraft.json', P.toJSON(P.newPart('Empty')));
write('base.ts', "const s = part.sketch('top');\ns.rect(0, 0, 20, 20);\npart.extrude(s, 5, { name: 'Base' });\n");
write('top.ts', "const s = part.sketch('Base.end');\ns.circle(10, 10, 3);\npart.extrude(s, 2, { name: 'Pin' });\n");
r = cli('run', 'base.ts', 'top.ts', '--part', 'empty.partcraft.json', '--out', 'two.partcraft.json');
ok(r.code === 0 && types('two.partcraft.json') === 'sketch,extrude,sketch,extrude', 'empty part, two scripts ' + r.err + r.out);

// STEP out, with a named exact kernel too
r = cli('run', PLATE, '--new', '--out', 'plate.step');
ok(r.code === 0 && /ISO-10303-21/.test(fs.readFileSync(at('plate.step'), 'latin1')), 'STEP written ' + r.err);
r = cli('run', PLATE, '--new', '--kernel', 'exact', '--out', 'x.partcraft.json');
ok(r.code === 0 && /checked on the exact kernel/.test(r.out), '--kernel exact checks the steps itself ' + r.out + r.err);

// a refused step: exit 1, the line, no file
write('big.ts', "const s = part.sketch('top');\ns.rect(0, 0, 20, 20);\npart.extrude(s, 5);\npart.fillet({ where: 'vertical', radius: 40 });\n");
r = cli('run', 'big.ts', '--new', '--out', 'big.partcraft.json', '--out', 'big.step');
ok(r.code === 1 && /big\.ts:4: error: /.test(r.err) && !has('big.partcraft.json') && !has('big.step'), 'fillet too large: exit 1, line 4, no file: ' + r.err);
ok(!/allow_failure/.test(r.err), 'no word of a switch the command line lacks');
r = cli('run', 'big.ts', '--part', 'plate.partcraft.json', '--out', 'big2.partcraft.json', '--json');
ok(r.code === 1 && JSON.parse(r.out).refused.line === 4 && !has('big2.partcraft.json'), '--json names the line ' + r.out);

// a type finding does not run; a script error writes nothing
write('type.ts', "const s = part.sketch('top');\ns.rect(0, 0, 20, 'x');\npart.extrude(s, 5);\n");
r = cli('run', 'type.ts', '--new', '--out', 'type.partcraft.json');
ok(r.code === 1 && /type\.ts:2/.test(r.err) && !has('type.partcraft.json'), 'type finding: exit 1, no file ' + r.err);
write('throw.ts', "part.sketch('top').rect(0, 0, 1, 1);\nthrow new Error('stop');\n");
r = cli('run', 'throw.ts', '--new', '--out', 'throw.partcraft.json');
ok(r.code === 1 && !has('throw.partcraft.json'), 'a failed script writes nothing');

// bad use
r = cli('run', PLATE, '--new', '--part', 'plate.partcraft.json'); ok(r.code === 2, '--new with --part is refused');
r = cli('run', PLATE, '--new', '--out', 'a.txt'); ok(r.code === 2 && !has('a.txt'), 'an unknown ending is refused');
write('c.craft', 'x = 1\n');
r = cli('run', 'c.craft', '--new'); ok(r.code === 2, '--new with CraftScript is refused');
write('plain.ts', 'print(1 + 2);\n');
r = cli('run', 'plain.ts'); ok(r.code === 0 && !/Added|Nothing was saved/.test(r.out), 'a script without part runs as before ' + r.out);

if (process.env.MW1422_KEEP) { fs.mkdirSync(process.env.MW1422_KEEP, { recursive: true }); for (const f of ['plate.partcraft.json', 'boss.partcraft.json', 'plate.step']) fs.copyFileSync(at(f), path.join(process.env.MW1422_KEEP, f)); }
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
