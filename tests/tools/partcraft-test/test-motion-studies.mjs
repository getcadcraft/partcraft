#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-motion-studies.mjs — ORS4.43: several named motion studies (motion-studies.js, assembly.js reader and version), the number of
 * samples a kept path was made from, and a kept path as a Surfaces curve of a part (motion-trace.js partWithCurve).
 *   node tools/partcraft-test/test-motion-studies.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const [A, S, K, V, TR, P, N, F, I18N] = await Promise.all(['assembly.js', 'motion-studies.js', 'kernel.js', 'vec.js', 'motion-trace.js', 'part.js', 'nurbs/doc.js'].map((f) => import(DEV + f)).concat([import(path.join(HERE, 'fixtures.mjs')), import(DEV + 'i18n.js')]));
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const M = (await (await import(path.join(REPO, 'tools/cli/headless/part.mjs'))).partModules()).man;
P.registerStudyReader('nurbs', (raw) => JSON.parse(N.toJSON(N.fromJSON(JSON.stringify(raw)))));   // as surfaces-pc.js (which needs a page)

const fl = F.flange();
const asm = A.newAssembly('Studies');
const i1 = A.insertPart(asm, fl.part);
const i2 = A.insertPart(asm, fl.part, { pid: i1.part, place: V.translation([300, 0, 0]) });
const builds = new Map([[i1.part, K.regenerate(asm.parts[i1.part].part, M)]]);
const bottom = { kind: 'face', feature: fl.ids.revolve, face: 'side', entity: fl.lines[0] };
const j = A.addJoint(asm, 'revolute', { inst: i1.id, plane: bottom }, { inst: i2.id, plane: bottom });
const spec = { joint: j.id, key: 'angle', from: 0, to: 90, duration: 2, steps: 24, law: 'linear', clearance: true, limit: null, tracks: [] };

S.saveStudy(asm, spec);
ok(asm.motion.to === 90 && !asm.motions && A.fileVersion(asm) < 34, 'one unnamed study is asm.motion alone, as before');
ok(S.addStudy(asm, spec, 'Study 2', 'Study 1') === 1 && asm.motions.length === 2 && asm.motions[0].name === 'Study 1' && asm.motion.name === 'Study 2', 'a second study names the first and is chosen');
S.saveStudy(asm, { ...spec, to: 180 });
ok(asm.motions[1].to === 180 && asm.motions[0].to === 90 && asm.motion.name === 'Study 2', 'saving goes into the chosen study and keeps its name');
ok(S.renameStudy(asm, 'Half turn') && !S.renameStudy(asm, 'Study 1') && !S.renameStudy(asm, '  '), 'rename; a name in use or empty is refused');
ok(S.chooseStudy(asm, 0) && asm.motion.to === 90 && !S.chooseStudy(asm, 0) && !S.chooseStudy(asm, 7), 'choose a study');
ok(A.fileVersion(asm) === 34, 'a file with several studies is version 34');
let back = A.readAssembly(A.toJSON(asm));
ok(back.motions.length === 2 && back.motions[1].name === 'Half turn' && back.motions[1].to === 180 && back.motionAt === 0 && back.motion.to === 90, 'both studies and the chosen one come back from the file');
const gone = JSON.parse(A.toJSON(asm)); gone.motions[1].joint = 'j999';
back = A.readAssembly(JSON.stringify(gone));
ok(back.motions.length === 2 && back.motions[1].joint === 'j999' && back.seq > 999, 'a study whose joint is gone is kept, and its id is not reused');
ok(S.removeStudy(asm) && asm.motions.length === 1 && asm.motion.name === 'Half turn', 'delete leaves the other, still named');
ok(S.removeStudy(asm) && !asm.motion && !asm.motions, 'delete the last leaves none');
asm.motion = { ...spec };
ok(!A.readAssembly(A.toJSON(asm)).motions, 'an old file with one study opens as before');

const trace = TR.makeTrace(asm, builds, M, { track: { inst: i2.id, at: [90, 0, 0], name: 'Tip' }, study: spec, name: 'Tip path' });
ok(trace.samples === 25 && trace.pts.length <= 25, 'the trace says it was made from 25 samples (' + trace.samples + ')');
asm.traces = [trace];
ok(A.readAssembly(A.toJSON(asm)).traces[0].samples === 25, 'the sample count is kept in the file');
const world = A.placeAll(asm, builds).world;
const made = TR.partWithCurve(asm.parts[i1.part].part, trace, world, world.get(i2.id), 'Tip path (25 samples)');
const item = made.part.studies.nurbs.items.find((i) => i.id === made.id);
ok(item && item.kind === 'curve' && item.name === 'Tip path (25 samples)' && item.curve.cvs.length === trace.pts.length, 'the path is a Surfaces curve of the part');
const w2 = V.applyMat(world.get(i2.id), item.curve.cvs[0]);
ok(Math.hypot(...[0, 1, 2].map((k) => w2[k] - trace.pts[0][k])) < 1e-9, 'it lies where the path was, in the part\'s own axes');
ok(!asm.parts[i1.part].part.studies, 'the part given in is not changed');
const reread = P.readPart(JSON.parse(P.toJSON(made.part)));
ok(reread.studies?.nurbs?.items?.length === 1, 'the part file keeps the curve');
console.log(`motion studies: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
