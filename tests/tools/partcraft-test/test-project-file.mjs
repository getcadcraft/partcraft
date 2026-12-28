#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-project-file.mjs — 0.16 MW.1435: partcraft-project.json (project-file.js) on a memory folder and a real one. */
import * as fsp from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';

const D = '../../public_html/assets/apps/partcraft/dev/';
const PF = await import(D + 'project-file.js');
const { memoryFs, nodeFs } = await import(D + 'vault/vault-fs.js');
const P = await import(D + 'part.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const te = (s) => new TextEncoder().encode(s), td = (b) => new TextDecoder().decode(b);
const NOW = '2026-12-22T10:00:00.000Z';
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'mw1435-'));
for (const [label, fsx] of [['memory', memoryFs()], ['node', nodeFs(tmp, { fsp, path })]]) {
  const part = (n) => te(P.toJSON(P.newPart(n)));
  await fsx.write('Bracket.partcraft.json', part('Bracket'));
  await fsx.write('sub/Pin.partcraft.json', part('Pin'));
  await fsx.write('Plate.step', te('ISO-10303-21; one'));
  await fsx.write('partcraft-policy.json', te('{}'));
  await fsx.write('settings.json', te('{"a":1}'));
  await fsx.write('broken.partcraft.json', te('{ not json'));
  await fsx.write('.ccvault/state.partcraft.json', part('x'));
  await fsx.write('~$Plate.step', te('lock'));
  await fsx.write('readme.txt', te('hi'));

  const s = await PF.scan(fsx);
  ok(s.ok && eq(s.files.map((f) => f.path), ['Bracket.partcraft.json', 'Plate.step', 'sub/Pin.partcraft.json']), label + ': scan names designs and STEP only ' + JSON.stringify(s.files?.map((f) => f.path)));
  ok(eq(s.other, ['broken.partcraft.json', 'settings.json']), label + ': other .json files are told apart ' + JSON.stringify(s.other));
  ok(/^[0-9a-f]{64}$/.test(s.files[1].sha256) && s.files[1].bytes === 17 && s.files[1].kind === 'step', label + ': size and fingerprint');
  ok((await PF.hashOf(te('abc'))) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', label + ': SHA-256');

  const made = await PF.update(PF.newProject('Job', NOW), fsx, { now: NOW });
  await PF.writeProject(fsx, made.rec);
  const text = td(await fsx.read(PF.FILE));
  const rec = PF.readProject(text);
  ok(rec && rec.name === 'Job' && rec.files.length === 3 && text.endsWith('}\n') && text.includes('\n  "app": "PartCraft"'), label + ': round trip');
  ok(PF.projectText(rec) === text && PF.projectText({ ...rec, files: [...rec.files].reverse() }) === text, label + ': the text is stable and sorted');
  let c = await PF.check(rec, fsx);
  ok(c.ok && !c.gone.length && !c.changed.length && !c.unnamed.length, label + ': a fresh file checks clean ' + JSON.stringify(c));

  // unknown keys stay, bad paths and damaged lists are refused, a newer version is not written over
  const j = JSON.parse(text); j.colour = 'red'; j.files[0].tag = 7;
  const kept = PF.projectText(PF.readProject(JSON.stringify(j)));
  ok(JSON.parse(kept).colour === 'red' && JSON.parse(kept).files[0].tag === 7, label + ': unknown keys kept');
  for (const bad of ['../x.step', '/x.step', 'C:/x.step', 'a//b.step', 'a/./b']) ok(PF.readProject(JSON.stringify({ ...j, files: [{ path: bad, bytes: 1 }] })) === null, label + ': refuses path ' + bad);
  ok(PF.readProject('{') === null && PF.readProject(JSON.stringify({ ...j, files: {} })) === null && PF.readProject(JSON.stringify({ ...j, app: 'X' })) === null && PF.readProject(JSON.stringify({ ...j, kind: 'design-policy' })) === null, label + ': wrong or damaged → null');

  // add twice: never over a file
  const before = await fsx.read('Plate.step');
  let r = await PF.addFiles(fsx, rec, [{ name: 'plate.step', bytes: te('ISO two') }, { name: 'New.stp', bytes: async () => te('ISO new') }], { now: NOW });
  ok(eq(r.added.map((a) => [a.path, a.renamed]), [['plate (2).step', true], ['New.stp', false]]), label + ': a taken name (also in other capitals) gets (2) ' + JSON.stringify(r.added));
  r = await PF.addFiles(fsx, r.rec, [{ name: 'Plate.step', bytes: te('ISO three') }, { name: 'Bracket.partcraft.json', bytes: part('B2') }, { name: '~$x.step', bytes: te('l') }], { now: NOW });
  ok(eq(r.added.map((a) => a.path), ['Plate (3).step', 'Bracket (2).partcraft.json']) && r.skipped.length === 1, label + ': (3), the compound ending stays, lock names skipped ' + JSON.stringify(r.added));
  ok(td(await fsx.read('Plate.step')) === td(before) && td(await fsx.read('plate (2).step')) === 'ISO two', label + ': the first files are untouched');
  ok(PF.readProject(td(await fsx.read(PF.FILE))).files.length === 7, label + ': all are named');
  r = await PF.addFiles(fsx, r.rec, [{ name: 'a.step', bytes: te('1') }], { sub: 'SUB' });
  ok(r.added[0].path === 'sub/a.step', label + ': the subfolder as it is on disk ' + r.added[0].path);
  r = await PF.addFiles(fsx, r.rec, [{ name: PF.FILE, bytes: te('{}') }, { name: 'note.pdf', bytes: te('%PDF') }]);
  ok(r.added[0].path === 'partcraft-project (2).json' && r.added[1].path === 'note.pdf', label + ': the project file itself is not replaced');
  for (const sub of ['..', '/abs', 'a/../b', '.ccvault']) {
    let threw = false;
    try { await PF.addFiles(fsx, r.rec, [{ name: 'z.step', bytes: te('z') }], { sub }); } catch { threw = true; }
    ok(threw, label + ': refuses subfolder ' + sub);
  }
  const cur = PF.readProject(td(await fsx.read(PF.FILE)));

  // a write that fails: what arrived is named, the old project file stays
  const flaky = { ...fsx, kind: 'other', stat: undefined, write: async (rel, b) => { if (rel === 'second.step') throw new Error('disk full'); return fsx.write(rel, b); } };
  const old = td(await fsx.read(PF.FILE));
  let err = null;
  try { await PF.addFiles(flaky, cur, [{ name: 'first.step', bytes: te('1') }, { name: 'second.step', bytes: te('2') }]); } catch (e) { err = e; }
  ok(err && eq(err.added.map((a) => a.path), ['first.step']) && td(await fsx.read(PF.FILE)) === old, label + ': a failed write names what arrived and leaves the file');
  await fsx.remove('first.step');

  // check: gone, changed, not named; bring up to date; clean
  await fsx.remove('New.stp'); await fsx.write('Plate.step', te('ISO-10303-21; two')); await fsx.write('Dropped.step', te('d'));
  c = await PF.check(cur, fsx);
  ok(eq(c.gone, ['New.stp']) && eq(c.changed, ['Plate.step']) && eq(c.unnamed, ['Dropped.step']), label + ': check finds them ' + JSON.stringify(c));
  const u = await PF.update({ ...cur, note: 'n', colour: 'blue' }, fsx, { now: '2027-01-01T00:00:00.000Z' });
  await PF.writeProject(fsx, u.rec);
  c = await PF.check(u.rec, fsx);
  ok(!c.gone.length && !c.changed.length && !c.unnamed.length && u.rec.note === 'n' && u.rec.colour === 'blue' && u.rec.name === 'Job', label + ': brought up to date ' + JSON.stringify(c));
  ok(u.rec.files.find((f) => f.path === 'Plate.step').added === NOW && u.rec.files.find((f) => f.path === 'Dropped.step').added.startsWith('2027') && u.rec.files.some((f) => f.path === 'note.pdf'), label + ': added dates kept, a named other file stays');

  const nothing = await PF.scan(fsx, { cancelled: () => true });
  ok(!nothing.ok && nothing.code === 'cancelled', label + ': Stop');
  const big = await PF.scan(fsx, { limits: { files: 1, bytes: 1e9 } });
  ok(big.files.filter((f) => f.sha256).length === 1, label + ': only so many are fingerprinted');

  const newer = JSON.stringify({ ...JSON.parse(PF.projectText(u.rec)), version: 99 });
  await fsx.write(PF.FILE, te(newer));
  ok(PF.readProject(newer) === null && PF.newerProject(newer).name === 'Job' && PF.newerProject(newer).count === u.rec.files.length, label + ': a newer version is read only');
  for (const [w, fn] of [['write', () => PF.writeProject(fsx, u.rec)], ['add', () => PF.addFiles(fsx, u.rec, [{ name: 'q.step', bytes: te('q') }])]]) {
    let code = '';
    try { await fn(); } catch (e) { code = e.code; }
    ok(code === 'newer' && td(await fsx.read(PF.FILE)) === newer && !(await fsx.read('q.step')), label + ': ' + w + ' does not touch a newer file');
  }
}
await fsp.rm(tmp, { recursive: true, force: true });
console.log(`project-file: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
