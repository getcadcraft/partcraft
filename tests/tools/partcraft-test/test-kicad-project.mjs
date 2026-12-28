#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-kicad-project.mjs — MW.1423: a whole board project (kicad-project.js): the project and board found, two boards, the path rules (project
 * variable, slashes, "..", case), two files of one name kept apart, a library variable by the trailing path, a zip and a folder give the same set,
 * a zip64 or encrypted zip refused.
 *   node tools/partcraft-test/test-kicad-project.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT, BOARD } from './kicad-project-fixture.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const PR = await import(DEV + 'kicad-project.js');
const K = await import(DEV + 'kicad.js');
const KM = await import(DEV + 'kicad-models.js');
const { zipStored } = await import(DEV + 'export.js');
const enc = (s) => new TextEncoder().encode(s);
const file = (p, body = 'x') => ({ path: p, size: body.length, bytes: async () => enc(body) });

// ---- finding
const folder = PROJECT().map(([p, b]) => file('demo/' + p, b));
let f = PR.findProject(folder);
ok(f.project.path === 'demo/demo.kicad_pro' && f.boards.length === 1 && f.boards[0].preferred && f.boards[0].root === 'demo/', 'project and board found, root is its folder');
f = PR.findProject([file('p/aaa.kicad_pcb'), file('p/main.kicad_pcb'), file('p/main.kicad_pro'), file('p/main-backups/main.kicad_pcb'), file('p/_autosave-main.kicad_pcb')]);
ok(f.boards.map((b) => b.name).join() === 'main.kicad_pcb,aaa.kicad_pcb', 'two boards: the project’s own first, backups and autosaves left out', f.boards.map((b) => b.name).join());
f = PR.findProject([file('solo/b.kicad_pcb')]);
ok(!f.project && f.boards[0].root === 'solo/' && !f.boards[0].preferred, 'no project file: the root is the board’s folder');
f = PR.findProject([file('r/x.kicad_pro'), file('r/hw/board.kicad_pcb')]);
ok(f.boards[0].root === 'r/', 'a board below the project folder keeps the project root');
f = PR.findProject([file('one/one.kicad_pro'), file('two/two.kicad_pro'), file('two/two.kicad_pcb')], { prefer: 'two.kicad_pro' });
ok(f.project.path === 'two/two.kicad_pro' && f.boards[0].preferred, 'the opened project file is preferred');

// ---- paths
const set = ['r/models/a/conn.step', 'r/models/b/conn.step', 'r/models/a/conn.wrl', 'r/shared/Lib.3dshapes/Chip.wrl', 'r/shared/Other.3dshapes/chip.step', 'out/side.step', 'r/only.x3d', 'r/only.wrl'].map((p) => file(p));
const res = PR.makeResolver(set, 'r/');
const is = (m, name, how, label) => { const g = res(m); ok((g?.name ?? null) === name && (g?.how ?? null) === how, label, JSON.stringify(g)); };
is('${KIPRJMOD}/models/a/conn.step', 'r/models/a/conn.step', 'path', 'project variable');
is('${KIPRJMOD}\\models\\b\\conn.step', 'r/models/b/conn.step', 'path', 'back slashes, the other file of one name');
is('$(KIPRJMOD)/MODELS/B/CONN.STEP', 'r/models/b/conn.step', 'path', 'any case when the given case finds nothing');
is('models/b/conn.wrl', 'r/models/b/conn.step', 'path', 'relative path; a .wrl entry takes the STEP file at that place');
is('${KIPRJMOD}/models/a/../b/conn.step', 'r/models/b/conn.step', 'path', '".." inside the project');
is('${KIPRJMOD}/../out/side.step', 'out/side.step', 'path', '".." to a file beside the project that was picked');
is('${LIBDIR}/Lib.3dshapes/Chip.step', 'r/shared/Lib.3dshapes/Chip.wrl', 'path', 'library variable: the trailing path, not the STEP of another folder');
is('C:\\libs\\Lib.3dshapes\\chip.wrl', 'r/shared/Lib.3dshapes/Chip.wrl', 'path', 'absolute path: trailing match, any case');
is('${LIBDIR}/Nothing.3dshapes/chip.wrl', 'r/shared/Other.3dshapes/chip.step', 'name', 'by name: the STEP file first');
is('${LIBDIR}/x/only.step', 'r/only.wrl', 'name', '.wrl before .x3d');
is('${KIPRJMOD}/gone.step', null, null, 'nowhere');
is('../../../etc/passwd.step', null, null, 'climbing above the set finds nothing');

// ---- zip = folder
const zip = new Uint8Array(zipStored([...PROJECT().map(([p, b]) => ({ name: 'demo/' + p, data: enc(b) })), { name: '__MACOSX/demo/._demo.kicad_pcb', data: enc('junk') }, { name: 'demo/readme.txt', data: enc('x') }]));
const zipped = await PR.filesFromZip(zip);
ok(zipped.map((z) => z.path).sort().join() === folder.map((z) => z.path).sort().join(), 'a zip and a folder give the same set', zipped.map((z) => z.path).join());

async function run(files) {
  const found = PR.findProject(files), made = K.importKicad(BOARD, 'demo');
  const models = files.filter((x) => PR.isModel(x.path)).map((x) => ({ name: x.path, size: x.size, bytes: x.bytes }));
  return KM.loadModels(made.board, models, { resolve: PR.makeResolver(files, found.boards[0].root), missingKey: 'kicad.project.why.missing' });
}
for (const [label, files] of [['folder', folder], ['zip', zipped]]) {
  const got = await run(files);
  ok(got.placed.join() === 'J1,J2,U1' && [...got.how.values()].join() === 'path,path,path', label + ': three parts placed by path', got.placed.join() + ' ' + [...got.how.values()].join());
  ok(got.models.get('J1').mesh !== got.models.get('J2').mesh && got.files === 3, label + ': two conn.step files, each part its own');
  ok(got.boxes.length === 1 && got.boxes[0].ref === 'X1' && got.boxes[0].why.key === 'kicad.project.why.missing' && got.boxes[0].why.vars.name === 'nowhere.step', label + ': the missing one stays a box, with the reason');
}

// ---- refusals
const code = async (b) => { try { await PR.filesFromZip(b); return ''; } catch (e) { return e.code || e.message; } };
const eocd = zip.length - 22;
const z64 = zip.slice(); z64[eocd + 10] = 0xff; z64[eocd + 11] = 0xff;
ok((await code(z64)) === 'mesh.err.zip64', 'zip64 refused', await code(z64));
const encZip = zip.slice(); const cd = new DataView(encZip.buffer).getUint32(eocd + 16, true); encZip[cd + 8] |= 1;
ok((await code(encZip)) === 'mesh.err.zip_encrypted', 'encrypted refused');
const words = JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8'));
ok(['zip64', 'encrypted', 'method', 'cut', 'big', 'damaged'].every((k) => words['app.kicad.project.zip.' + k]), 'each refusal has words');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
