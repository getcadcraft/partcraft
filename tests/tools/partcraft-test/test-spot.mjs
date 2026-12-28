#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-spot.mjs — 0.16 MW.1597: spot_show's choice of side and cut (spot-tools.js) on a cube and on a block with a closed
 * hollow. Mesh kernel, no browser.
 *   node tools/partcraft-test/test-spot.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const K = await import(DEV + 'kernel.js');
const TR = await import(DEV + 'topo-refs.js');
const { rayScene } = await import(DEV + 'ray-pick.js');
const SP = await import(DEV + 'spot-tools.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const solid = () => {
  const part = P.newPart('A'), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 30 });
  return part;
};
const setup = (part, regen) => {
  const mesh = regen.mesh, scene = rayScene([{ positions: mesh.positions, indices: mesh.indices }]);
  return { part, regen, mesh, scene, o: { far: 250, tol: 0.02, off: 0.1 } };
};
const faceWith = (b, test) => TR.tables(b.regen).faces.find(test);

console.log('== a cube');
const cube = setup(solid(), K.regenerate(solid(), M));
const top = faceWith(cube, (f) => f.n?.[1] > 0.9);
const spot = SP.spotOf(cube.regen, cube.part, { face: top.name });
ok(Math.abs(spot.at[1] - 30) < 1e-6 && spot.normal[1] > 0.99 && spot.faces.length === 1, 'the top face: its middle, facing up ' + JSON.stringify(spot.at));
const below = SP.chooseView(cube.scene, spot, [0, -1, 0], cube.o);
ok(below.visible && below.dir[1] > 0.15 && SP.angleDeg([0, -1, 0], below.dir) > 90, 'looking from below, the view goes over the top, turned ' + SP.angleDeg([0, -1, 0], below.dir).toFixed(1));
const above = SP.chooseView(cube.scene, spot, [0, 1, 0], cube.o);
ok(above.visible && SP.angleDeg([0, 1, 0], above.dir) < 1e-6, 'looking from above it does not turn');
ok(SP.candidateDirs(spot.normal).length === 15, 'the face normal, six axes and eight corners');
const edge = TR.tables(cube.regen).edges[0], es = SP.spotOf(cube.regen, cube.part, { edge: 'E' + edge.index });
ok(es.kind === 'edge' && es.edges[0] === edge.index && SP.chooseView(cube.scene, es, [0, -1, 0], cube.o).visible, 'an edge is seen');
const vx = TR.tables(cube.regen).vertices[0], vs = SP.spotOf(cube.regen, cube.part, { point: vx.at });
ok(vs.kind === 'point' && SP.chooseView(cube.scene, vs, [0, -1, 0], cube.o).visible, 'a corner is seen');
const ns = SP.spotOf(cube.regen, cube.part, { near: [20, 40, -15] });
ok(ns.kind === 'face' && Math.abs(ns.at[1] - 30) < 1e-6, 'near snaps to the face');
let said = '';
try { SP.spotOf(cube.regen, cube.part, { face: 'F99' }); } catch (e) { said = e.message; }
ok(/no such face/.test(said), 'an unknown face is refused: ' + said);
try { said = ''; SP.spotOf(cube.regen, cube.part, { face: top.name, near: [0, 0, 0] }); } catch (e) { said = e.message; }
ok(/exactly one/.test(said), 'two spots at once are refused');

console.log('== a block with a closed hollow (the mesh joined to the inner box turned inside out)');
const inner = K.regenerate(solid(), M);
const hollow = (() => {
  const a = cube.mesh, nv = a.positions.length / 3, nt = a.indices.length / 3, nf = cube.regen.faces.length;
  const positions = new Float32Array(nv * 6), indices = new Uint32Array(nt * 6), triFace = new Int32Array(nt * 2);
  positions.set(a.positions);
  // the hollow: x 10…30, y 10…20, z inside
  const lo = [0, 1, 2].map((k) => Math.min(...Array.from({ length: nv }, (_, i) => a.positions[i * 3 + k])));
  const mid = [20, 15, lo[2] + 15], scale = [0.5, 1 / 3, 1 / 3];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[(nv + i) * 3 + k] = mid[k] + (inner.mesh.positions[i * 3 + k] - mid[k]) * scale[k];
  for (let t = 0; t < nt; t++) {
    for (let c = 0; c < 3; c++) indices[t * 3 + c] = a.indices[t * 3 + c];
    indices.set([a.indices[t * 3] + nv, a.indices[t * 3 + 2] + nv, a.indices[t * 3 + 1] + nv], (nt + t) * 3);
    triFace[t] = a.triFace[t]; triFace[nt + t] = a.triFace[t] + nf;
  }
  const faces = [...cube.regen.faces, ...cube.regen.faces.map((f) => ({ ...f, name: 'f2.in.' + f.name.replace(/\W/g, ''), at: f.at.map((v, k) => mid[k] + (v - mid[k]) * scale[k]), ...(f.n ? { n: f.n.map((x) => -x) } : {}) }))];
  return setup(cube.part, { ...cube.regen, faces, edges: cube.regen.edges, mesh: { ...a, positions, indices, triFace } });
})();
for (const [name, ny] of [['floor', 1], ['ceiling', -1]]) {
  const f = faceWith(hollow, (x) => x.name.startsWith('f2.in.') && x.n?.[1] * ny > 0.9);
  const s = SP.spotOf(hollow.regen, hollow.part, { face: f.name });
  ok(s.normal[1] * ny > 0.99 && Math.abs(s.at[1] - (ny > 0 ? 10 : 20)) < 1e-4, `${name} of the hollow, facing into it ` + JSON.stringify(s.at));
  for (const view of [[0, -1, 0], [0, 1, 0], [0.577, 0.577, 0.577]]) {
    ok(!SP.chooseView(hollow.scene, s, view, hollow.o).visible, `${name}: nothing sees into a closed hollow (from ${view})`);
    const cut = SP.chooseCut(hollow.scene, s, view, hollow.o);
    ok(cut && Math.abs(cut.at - s.at['xyz'.indexOf(cut.axis)]) <= 0.5 && SP.seen(hollow.scene, s.at, cut.dir, { ...hollow.o, section: cut }),
      `${name} from ${view}: cut ${cut && cut.axis} at ${cut && cut.at}, the spot seen on the cut model`);
    if (cut) ok(Math.abs(SP.angleDeg(cut.dir, cut.n) - 30) < 0.01, 'looked at 30 degrees off the cut');
  }
}

console.log('== the tools');
ok(SP.SPOT_TOOL_DEFS.map((d) => d.name + ':' + d.group).join() === 'spot_show:read,spot_clear:read', 'two read tools');
ok(SP.SPOT_TOOL_DEFS[0].inputSchema.properties.text.maxLength === 200 && SP.SPOT_TOOL_DEFS[0].inputSchema.properties.also.maxItems === 5, 'text up to 200, up to 5 more spots');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
