#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-view-figure.mjs — a body as the view cube (partcraft/dev/viewcube-figure.js, part.js key viewCubeBody). */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev');
const mod = (f) => import(pathToFileURL(path.join(DEV, f)).href);
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };

const P = await mod('part.js');
const F = await mod('viewcube-figure.js');
const { figureBuild, FIGURE_MAX } = await mod('viewcube.js');

// a finely faceted sphere: over the cap, brought under it, still a shape
const sphere = (nu, nv) => {
  const positions = [], indices = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const a = (i / nu) * 2 * Math.PI, b = (j / nv) * Math.PI - Math.PI / 2; positions.push(10 * Math.cos(b) * Math.cos(a), 10 * Math.sin(b), 10 * Math.cos(b) * Math.sin(a)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * nu + i, q = j * nu + (i + 1) % nu; indices.push(p, p + nu, q + nu, p, q + nu, q); }
  return { positions, indices };
};
for (const [nu, nv] of [[20, 10], [64, 48], [256, 180]]) {
  const m = sphere(nu, nv), s = F.simplifyMesh(m);
  const n = s.indices.length / 3;
  ok(n <= FIGURE_MAX && n > 100 && figureBuild(s), `a sphere of ${m.indices.length / 3} triangles comes to ${n}`);
  const ys = s.indices.map((i) => s.positions[i * 3 + 1]);
  ok(Math.max(...ys) > 8.5 && Math.min(...ys) < -8.5, 'and keeps its size');
}
ok(F.simplifyMesh(sphere(8, 4)).indices.length === 8 * 4 * 6, 'a small mesh is taken as it is');

// Y up → Z up, and which body
const mesh = { positions: [0, 0, 0, 2, 0, 0, 0, 3, 0, 5, 0, 0, 6, 0, 0, 5, 0, 1], indices: new Uint32Array([0, 1, 2, 3, 4, 5]), triFace: new Int32Array([0, 1]) };
const part = { features: [], viewCubeBody: 'f2' };
const two = { mesh, faceBody: ['f2', 'f5'], bodies: [{ id: 'f2' }, { id: 'f5' }], results: new Map() };
const a = F.figureMesh(part, two, 'f2');
ok(a && a.indices.length === 3 && a.positions[7] === -0 && a.positions[8] === 3, 'one body, turned to Z up (app up → cube up)', JSON.stringify(a));
ok(F.figureMesh(part, two, 'f9') === null, 'a body that is not there');
ok(F.figureMesh(part, two, 'f0').indices.length === 6, 'the whole part');
ok(F.figureMesh(part, { mesh: { positions: [], indices: [] } }, 'f0') === null, 'an empty part has none');
const one = { mesh, results: new Map([['f2', { status: 'ok' }]]) };
ok(F.figureMesh(part, one, 'f2') && F.figureMesh(part, one, 'f7') === null && F.figureMesh({ features: [{ type: 'removebody', bodies: ['f2'] }] }, one, 'f2') === null, 'without a face table: the body while its step builds and nothing removed it');

// the file key round trip
const made = P.newPart('Bracket');
made.viewCubeBody = 'f12:2';
const text = P.toJSON(made);
ok(JSON.parse(text).viewCubeBody === 'f12:2', 'saved in the part file');
ok(P.readPart(text).viewCubeBody === 'f12:2', 'read back');
delete made.viewCubeBody;
ok(!('viewCubeBody' in JSON.parse(P.toJSON(made))), 'no key when not used');
ok(P.readPart(JSON.stringify({ ...JSON.parse(text), viewCubeBody: '<script>' })).viewCubeBody === undefined, 'a value that is no body id is left out');

// the controller: restore, delete → cube and one line, back
{
  const calls = [], lines = [];
  const ST = { part: { features: [], viewCubeBody: 'f2' }, regen: two, mode: 'model' };
  const C = F.mountViewFigure({ ST, cube: { setFigure: (m) => { calls.push(m ? 'fig' : 'cube'); return true; } }, status: (s) => lines.push(s), commitView: (l, fn) => fn(), t: (k) => k });
  C.sync(); C.sync();
  ok(calls.join() === 'fig', 'made once for a rebuild, not on every frame', calls.join());
  ST.regen = { ...two }; C.sync();
  ok(calls.join() === 'fig,fig', 'made again after a rebuild');
  ST.regen = { ...two, faceBody: ['f5', 'f5'], bodies: [{ id: 'f5' }] }; C.sync(); ST.regen = { ...ST.regen }; C.sync();
  await new Promise((r) => setTimeout(r, 5));
  ok(calls.slice(2).every((c) => c === 'cube') && lines.join() === 'viewfigure.gone', 'deleted: the cube and one status line', lines.join());
  C.use('f5'); C.back();
  ok(ST.part.viewCubeBody === undefined && calls.at(-1) === 'cube', 'Back to the cube takes the key away');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
