#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-tangent-edges.mjs — MW.1545: the edges the view leaves out when Tangent edges are hidden (tangent-edges.js), on the mesh kernel:
 *   a block with one upright edge filleted, and a cylinder standing on a block with a fillet at its foot.
 *   node tools/partcraft-test/test-tangent-edges.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const TE = await import(DEV + 'tangent-edges.js'), SC = await import(DEV + 'script.js'), K = await import(DEV + 'kernel.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (text) => { const { part } = SC.scriptToPart(text); return K.regenerate(part, M); };
const facesOf = (r, i) => r.edges[i].faces.map((n) => r.faces.find((f) => f.name === n).type).sort().join('+');

for (const res of [64, 16]) {
  const block = build(`pcscript 1\npart "B"\nsketch S1\n  on top\n  point p1 0, 0\n  point p2 40, 0\n  point p3 40, 30\n  point p4 0, 30\n  line l1 p1 p2\n  line l2 p2 p3\n  line l3 p3 p4\n  line l4 p4 p1\nextrude E1\n  sketch S1\n  depth 20\nfillet F1\n  edges where vertical and x > 39 and y > 0\n  r 5\n`.replace('edges where vertical and x > 39 and y > 0', 'edges where vertical'));
  ok(TE.facesKnown(block.mesh) === false, 'before the build is noted the faces are not known');
  TE.noteBuild(block);
  const s = TE.smoothEdges(block.mesh);
  ok(s && s.size === 8 && [...s].every((i) => facesOf(block, i) === 'cylinder+plane'), `res ${res}: the four rounded uprights give 8 smooth edges, each a round against a side`, s && [...s].map((i) => facesOf(block, i)));
  ok(TE.smoothEdges(block.mesh) === s, 'the set is kept for the build');
}
// a cylinder on the block with a fillet at its foot: the two rings of the fillet are smooth, the top circle is not
{
  const { part } = SC.scriptToPart(`pcscript 1\npart "C"\nsketch S1\n  on top\n  point p1 0, 0\n  point p2 40, 0\n  point p3 40, 30\n  point p4 0, 30\n  line l1 p1 p2\n  line l2 p2 p3\n  line l3 p3 p4\n  line l4 p4 p1\nextrude E1\n  sketch S1\n  depth 20\nsketch S2\n  on face E1 end\n  point c 20, 15\n  circle c1 c 8\nextrude E2\n  sketch S2\n  depth 10\n`);
  const foot = K.regenerate(part, M).edges.find((e) => e.faces.includes('f4.side:c1') && e.faces.includes('f2.end'));
  part.features.push({ id: 'f5', type: 'fillet', name: 'F2', edges: [{ faces: foot.faces, at: foot.at }], r: 3 });
  const r = K.regenerate(part, M); TE.noteBuild(r);
  const s = [...TE.smoothEdges(r.mesh)], top = r.edges.findIndex((e) => e.faces.includes('f4.end'));
  ok(s.length === 2 && s.every((i) => r.edges[i].faces.includes('f5.blend:0') && r.edges[i].type === 'circle'), 'foot fillet: its two rings are smooth', s.map((i) => r.edges[i].faces));
  ok(top >= 0 && !s.includes(top), 'the top circle of the cylinder stays');
  // one upright edge of the block filleted
  const block = SC.scriptToPart(`pcscript 1\npart "D"\nsketch S1\n  on top\n  point p1 0, 0\n  point p2 40, 0\n  point p3 40, 30\n  point p4 0, 30\n  line l1 p1 p2\n  line l2 p2 p3\n  line l3 p3 p4\n  line l4 p4 p1\nextrude E1\n  sketch S1\n  depth 20\n`).part;
  const e0 = K.regenerate(block, M).edges.find((e) => Math.abs(e.a[1] - e.b[1]) > 10);
  block.features.push({ id: 'f3', type: 'fillet', name: 'F1', edges: [{ faces: e0.faces, at: e0.at }], r: 5 });
  const b = K.regenerate(block, M); TE.noteBuild(b);
  const one = [...TE.smoothEdges(b.mesh)];
  ok(one.length === 2 && one.every((i) => facesOf(b, i) === 'cylinder+plane'), 'one filleted edge: exactly the two edges where the round meets the sides', one);
}
ok(TE.smoothEdges({ positions: new Float32Array(0), indices: new Uint32Array(0) }) === null, 'a mesh without edge numbers: not known');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
