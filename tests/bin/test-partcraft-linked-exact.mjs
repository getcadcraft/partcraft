#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-linked-exact.mjs — MW.1508: with Exact Solids on, a part that links bodies, faces or curves of another part file is
 * built exactly, with what it links shown beside it. Before, such a part was built by the default kernel as a whole. Volumes are hand
 * arithmetic; what a linked face is and where it lies is compared with the default kernel. A step that the exact kernel cannot build on
 * a linked face still takes the part to the default kernel, and a file never leaves out a linked body it was asked to hold.
 *   node bin/test-partcraft-linked-exact.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), T = await import(DEV + 'sketch-tools.js'), B = await import(DEV + 'bodies.js');
const L = await import(DEV + 'part-links.js'), R = await import(DEV + 'part-refs.js'), FB = await import(DEV + 'fixedbody.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact, Fallback } = await import(DEV + 'krn-build.js');
const { stepOfBuild } = await import(DEV + 'krn-step.js');
const K = await import(DEV + 'kernel.js');
const H = await import(DEV + 'history-folders.js');
const { exactEdges, boundaryOf } = await import(DEV + 'measure.js');
const { faceGeom } = await import(DEV + 'ask-selection.js');
const { stepExact } = await import(DEV + 'step-exact.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();
const F = await (await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/part-links-fixtures.mjs')).href)).sources(DEV);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const KK = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };

const plain = (part) => K.regenerate(part, M, { checkpoints: false });
const mesher = async () => plain;
/** The exact build; a part handed to the default kernel says why in `fell`. */
const build = async (part, opts = {}) => { try { return await buildExact(part, KK, { checkpoints: false, mesher, ...opts }); } catch (e) { if (e instanceof Fallback) return { fell: `${e.feature} ${e.why} ${e.vars?.label || ''}`, results: new Map(), frames: new Map(), refGeom: new Map(), faces: [], edges: [], bodies: [], faceBody: [], solids: [], stats: {}, mesh: { triFace: [], segEdge: [], edgeSegs: [], indices: [] } }; throw e; } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const exactly = (r, volume, what) => ok(!r.fell && r.krn?.method === 'exact' && !r.krn.fallback && near(r.stats.volume, volume) && [...r.results.values()].every((s) => s.status === 'ok'), `${what}: exact, ${volume.toFixed(3)} mm3 (${r.fell || r.stats.volume} ${[...r.results.values()].map((s) => s.message || '').join(' ').trim()})`);
const srcOf = (part, file = 'block.partcraft.json') => ({ file, hash: L.fileHash(part), size: 1, at: '2026-12-31T10:00:00Z' });
const listOf = (part) => L.bodiesOf(part, plain(part));
const top = { kind: 'base', name: 'top' };
const sketch = (part, draw, plane = top) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
const extrude = (part, draw, depth, plane = top, more = {}) => P.addFeature(part, 'extrude', { sketch: sketch(part, draw, plane).id, depth, ...more });
const rect = (a, b) => (sk) => S.addRect(sk, a, b), circle = (c, r) => (sk) => S.addCircle(sk, c, r);
/** A new part with the block (60 x 40 x 20, a 10 mm hole) and the rod (15 mm, 30 high, at x 50) of another file linked. */
const source = F.block(), bodies = listOf(source);
const linkedPart = () => { const part = P.newPart('host'); return { part, link: L.linkStep(part, srcOf(source), bodies, new Set(bodies.map((x) => x.key))) }; };
const own = (r, id) => r.bodies.find((b) => b.id === id);
/** The faces of a step as both kernels give them: name, kind and place. */
const facesOf = (r, id) => r.faces.filter((f) => f.name.startsWith(id + '.')).map((f) => `${f.name} ${f.type} ${f.at.map((v) => v.toFixed(3))} ${f.r ?? ''}`).sort().join('; ');
const edgesOf = (r, id) => r.edges.filter((e) => e.faces.some((n) => n.startsWith(id + '.'))).map((e) => `${e.key} ${e.type} ${e.at.map((v) => v.toFixed(3))}`).sort().join('; ');

console.log('\nLinked bodies beside a body of the part');
{
  const { part, link } = linkedPart();
  let r = await build(part);
  ok(!r.fell && r.krn?.method === 'exact' && r.bodies.length === 2 && near(r.stats.volume, 0) && r.stats.bodies === 2, `only linked bodies: both are shown and the part has no volume (${r.fell || r.bodies.map((b) => b.id)})`);
  const box = extrude(part, rect([0, 0], [40, 30]), 50);   // runs through the linked block
  r = await build(part);
  const m = plain(part);
  exactly(r, 60000, 'a box that runs through the linked block');
  ok(r.bodies.map((b) => b.id).join() === m.bodies.map((b) => b.id).join() && r.bodies.length === 3, `three bodies, the linked ones apart (${r.bodies.map((b) => b.id)})`);
  ok(facesOf(r, link.id) === facesOf(m, link.id) && edgesOf(r, link.id) === edgesOf(m, link.id) && r.faces.length === 16, 'the linked faces and edges are named and placed as on the default kernel');
  ok(r.faceBody.length === 16 && r.faceBody.every((id, i) => id === (r.faces[i].name.startsWith(box.id) ? box.id : m.faceBody[m.faces.findIndex((f) => f.name === r.faces[i].name)])), 'every face belongs to its body');
  ok(r.mesh.triFace.length > 0 && r.mesh.triFace.every((k) => k >= 0 && k < 16) && Math.max(...r.mesh.segEdge) < r.edges.length && r.mesh.edgeSegs.length === r.mesh.segEdge.length * 6, 'the picture: every triangle has its face, every drawn edge its edge');
  const steps = H.bodyLists(part, r.results, r.bodies.map((b) => b.id), P.dependsOn);
  ok(steps.of(link.id).join() === link.id && !steps.of(box.id).includes(link.id) && steps.rest().length === 0, `the Bodies list puts the link under its bodies, not under the box (${steps.of(link.id)}; ${steps.of(box.id)})`);
  const ref = B.referenceIds(part, r), out = B.exportBodies(part, r);
  ok(ref.length === 2 && out.skip.join() === ref.join() && near(out.volume, 60000), 'exports and mass leave the linked bodies out');
  const file = await stepOfBuild(KK, r, { skip: out.skip });
  ok(file.ok && file.method === 'exact' && (file.text.match(/MANIFOLD_SOLID_BREP\(/g) || []).length === 1, `STEP holds the exact box alone (${file.why || 'one solid'})`);
  const all = await stepOfBuild(KK, r, { skip: [] });
  ok(!all.ok && all.why === 'feature_type', 'asked for the linked bodies too, the exact writer leaves the file to the writer that has them');
  const round = r.faces.find((f) => f.name.startsWith(link.id) && f.type === 'cylinder');
  ok(faceGeom(round, true).fromFacets === true && !faceGeom(r.faces.find((f) => f.name.startsWith(box.id)), true).fromFacets, 'the area of a linked round face is called one from facets');
  ok(exactEdges(r) && typeof boundaryOf === 'function', 'the part itself is measured exactly');
}

console.log('\nSteps that stand on a linked face');
{
  const { part, link } = linkedPart(), face = K.faceRefAt(plain(part), link.id, [0, 1, 0], [25, 20, 0]);
  // the hole's edge projected onto the top face, and a circle of 28 mm round it, 5 high
  const r0 = plain(part), hole = r0.edges.find((e) => e.type === 'circle' && Math.abs(e.at[1] - 20) < 0.01 && Math.hypot(e.at[0], e.at[2]) < 6);
  const sk = S.newSketch(); T.projectEdge(sk, K.planeFrame(face, r0, part), hole, { follow: true });
  const c = sk.entities.find((e) => e.type === 'circle'), mid = sk.entities.find((e) => e.id === c.c);
  S.addCircle(sk, [mid.x, mid.y], 14);
  const s = P.addFeature(part, 'sketch', { plane: face, sketch: sk }), ring = P.addFeature(part, 'extrude', { sketch: s.id, depth: 5 });
  exactly(await build(part), Math.PI * (196 - 25) * 5, 'a ring on the linked top face round the projected hole');
  const next = F.block({ d: 16, dx: 5 });
  L.applyUpdate(part, link.id, L.planUpdate(part, link.id, listOf(next)), srcOf(next));
  const r = await build(part);
  exactly(r, Math.PI * (196 - 64) * 5, 'after Update to a hole of 16 mm the ring follows');
  ok(r.results.get(ring.id)?.status === 'ok' && near(r.frames.get(s.id).o[1], 20), 'the sketch stands on the linked face');
  const back = P.readPart(P.toJSON(part));
  exactly(await build(back), Math.PI * (196 - 64) * 5, 'the saved part opened again');
}
{
  const { part, link } = linkedPart(), rod = K.faceRefAt(plain(part), link.id, [0, 1, 0], [50, 30, 0]);
  const up = extrude(part, circle([100, 0], 3), 1, top, { end: 'upto', upto: rod });
  exactly(await build(part), Math.PI * 9 * 30, 'Extrude up to the top of the linked rod');
  up.end = 'offset'; up.offset = 4;
  exactly(await build(part), Math.PI * 9 * 26, 'and to 4 mm before it');
}
{
  const { part, link } = linkedPart();
  extrude(part, rect([100, 0], [110, 10]), 10);
  const r0 = plain(part), of = (x) => ({ faces: x.faces, at: x.at }), mine = (x) => x.faces.every((n) => n.startsWith(link.id)), rod = K.faceRefAt(r0, link.id, [0, 1, 0], [50, 30, 0]), wall = r0.faces.find((f) => f.type === 'cylinder' && near(f.r, 7.5, 1e-3));
  const corner = r0.edges.find((e) => e.type === 'line' && mine(e)), rim = r0.edges.find((e) => e.type === 'circle' && mine(e) && near(e.at[1], 30, 1e-3)), ends = [corner.a, corner.b].map((p) => ({ kind: 'vertex', edge: of(corner), p }));
  const steps = [['plane', { mode: 'offset', planes: [rod], d: 5 }], ['axis', { mode: 'cyl', face: { name: wall.name, at: wall.at } }], ['axis', { mode: '2pt', points: ends }], ['point', { mode: 'centre', edge: of(rim) }], ['point', { mode: 'at', points: [ends[1]] }]].map(([type, x]) => P.addFeature(part, type, x));
  const r = await build(part), m = plain(part), geom = (x) => JSON.stringify(steps.map((f) => [x.results.get(f.id)?.status, x.refGeom?.get(f.id)]), (k, v) => (typeof v === 'number' ? +v.toFixed(5) || 0 : v));
  ok(!r.fell && geom(r) === geom(m) && steps.every((f) => r.results.get(f.id).status === 'ok'), `a plane, two axes and two points on linked things lie where the default kernel puts them (${r.fell || steps.map((f) => r.results.get(f.id)?.message || 'ok')})`);
  if (!r.fell && geom(r) !== geom(m)) console.log('       ' + geom(r) + '\n       default: ' + geom(m));
}
{
  const part = P.newPart('placed'), base = extrude(part, rect([0, 0], [100, 50]), 10);
  const one = [bodies[0]], link = L.linkStep(part, srcOf(source), one, new Set([one[0].key]));
  link.partLink.place = { r: [0, 0, 0], t: [0, 0, 0], onto: { plane: { kind: 'face', feature: base.id, face: 'end' } } };
  const r = await build(part), m = plain(part);
  exactly(r, 50000, 'a linked body placed on a face of the part');
  ok(facesOf(r, link.id) === facesOf(m, link.id) && JSON.stringify(r.placed) === JSON.stringify(m.placed), 'it stands where the default kernel puts it, and the page is told the place');
}
{
  const { part, link } = linkedPart(), face = K.faceRefAt(plain(part), link.id, [0, 1, 0], [25, 20, 0]), box = extrude(part, rect([100, 0], [110, 10]), 5);
  P.addFeature(part, 'mirror', { plane: face, seeds: [box.id] });
  const r = await build(part);
  exactly(r, 1000, 'Mirror about the linked top face');
  ok(near(Math.max(...r.bodies.filter((b) => !b.id.startsWith(link.id)).map((b) => b.bbox.max[1])), 40), 'the copy stands from 35 to 40 mm');
}
{
  const { part, link } = linkedPart();
  extrude(part, rect([100, 0], [110, 10]), 5);
  L.breakLink(part, link.id); B.setBodyReference(part, B.referenceIds(part, plain(part)), false);
  const r = await build(part), out = B.exportBodies(part, r), file = await stepOfBuild(KK, r, { skip: out.skip });
  const text = r.fell ? '' : stepExact({ ...r, mesh: out.mesh }, 'all', { segments: 64 }).text;
  ok(!r.fell && !out.skip.length && !file.ok && (text.match(/MANIFOLD_SOLID_BREP\(/g) || []).length === 3, 'a broken link whose bodies are no longer reference bodies: the STEP file the page then writes has all three');
}

console.log('\nPicked faces, edges and curves');
{
  const b = F.bracket(), rb = plain(b), items = R.itemsOf(b, rb), face = items.faces.find((f) => f.type === 'plane' && near(f.at[1], 8, 1e-3)) || items.faces[0];
  const slot = items.edges.filter((e) => near(e.at[1], 8, 1e-3) && Math.hypot(e.at[0], e.at[2]) < 16), part = P.newPart('picks');
  const link = R.refStep(part, srcOf(b, 'bracket.partcraft.json'), items, [face.key, ...slot.map((e) => e.key)]);
  const box = extrude(part, rect([-10, -10], [10, 10]), 30);
  const r = await build(part), m = plain(part);
  exactly(r, 12000, 'a part with picked faces and edges');
  ok(facesOf(r, link.id) === facesOf(m, link.id) && edgesOf(r, link.id) === edgesOf(m, link.id) && r.edges.length === m.edges.length && own(r, link.id)?.volume === 0, `the picks are shown as on the default kernel (${r.faces.length} faces, ${r.edges.length} edges)`);
  ok(near(B.exportBodies(part, r).volume, 12000) && B.referenceIds(part, r).join() === link.id, 'they are a reference body');
  const at = { kind: 'face', feature: link.id, face: 'flat', entity: String(link.lref.faces[0].n) };
  extrude(part, circle([30, 0], 2), 3, at);
  exactly(await build(part), 12000 + Math.PI * 4 * 3, 'a pin on the picked face');
  ok(box.id && slot.length > 0 && link.lref.curves.length >= slot.length, 'the slot edges were picked');
}
{
  const b = F.bracket(), items = R.itemsOf(b, plain(b)), line = items.curves.find((c) => c.group === 'Marks' && c.kind === 'line'), part = P.newPart('path');
  const link = R.refStep(part, srcOf(b, 'bracket.partcraft.json'), items, [line.key]), r0 = plain(part), e = r0.edges.find((x) => x.faces.some((n) => n.startsWith(link.id)));
  const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: -30 });
  const sw = P.addFeature(part, 'sweep', { sketch: sketch(part, circle([0, 8], 2), { kind: 'ref', feature: pl.id }).id, path: [{ edge: { faces: e.faces, at: e.at } }], op: 'add' });
  ok((await build(part)).fell === `${sw.id} feature_type Sweep`, `a Sweep along a linked curve is the default kernel's, with the whole part (${(await build(part)).fell})`);
}

console.log('\nWhat the exact kernel does not build on a linked face');
{
  const v = F.vase(), list = listOf(v), part = P.newPart('vase'), link = L.linkStep(part, srcOf(v, 'vase.partcraft.json'), list, new Set(list.map((x) => x.key)));
  const wall = plain(part).faces.find((f) => f.name.startsWith(link.id) && f.type === 'other');
  extrude(part, rect([100, 0], [110, 10]), 10);
  exactly(await build(part), 1000, 'a part beside a linked body with a free-form side');
  const side = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 40 });
  const arm = extrude(part, rect([-4, 10], [4, 20]), 1, { kind: 'ref', feature: side.id }, { end: 'upto', reverse: true, upto: { kind: 'face', feature: link.id, face: 'named', name: wall.name } });
  ok(plain(part).results.get(arm.id).status === 'ok', 'the default kernel builds an arm up to its curved side');
  ok((await build(part)).fell === `${arm.id} feature_type Extrude`, `Extrude up to its curved side is the default kernel's, with the whole part (${(await build(part)).fell})`);
  part.meshOk = false;
  const r = await build(part);
  ok(!r.fell && near(r.stats.volume, 1000) && r.results.get(arm.id)?.status === 'skipped' && r.krn.held?.[0]?.feature === arm.id && r.bodies.some((b) => b.id === link.id), 'with "keep it exact" on, that step alone is left out');
}
{
  const { part, link } = linkedPart(), box = extrude(part, rect([0, 0], [40, 30]), 50);
  const mv = P.addFeature(part, 'movebody', { bodies: [link.id], dx: 5 });
  let r = await build(part);
  ok(!r.fell && near(r.stats.volume, 60000) && r.results.get(mv.id).status === 'error' && /another part file/.test(r.results.get(mv.id).message), `Move body on a linked body is refused in words, the part stays exact (${r.fell || r.results.get(mv.id)?.message})`);
  mv.bodies = [box.id];
  r = await build(part);
  ok(!r.fell && r.results.get(mv.id).status === 'ok' && near(own(r, box.id).bbox.min[0], 5), `Move body on the part's own body works beside them (${r.fell || r.results.get(mv.id)?.message || ''})`);
}
{
  const { part, link } = linkedPart(), rod = K.faceRefAt(plain(part), link.id, [0, 1, 0], [50, 30, 0]);
  extrude(part, rect([100, 0], [110, 10]), 10);
  const bad = extrude(part, circle([100, 0], 3), 1, top, { end: 'upto', reverse: true, upto: rod });   // the face is behind the sketch
  const r = await build(part);
  ok(!r.fell && near(r.stats.volume, 1000) && r.results.get(bad.id).status === 'error' && r.results.get(bad.id).message === plain(part).results.get(bad.id).message, `a mistake in a step is said in the words of the default kernel and the part stays exact (${r.fell || r.results.get(bad.id)?.message})`);
}
{
  const part = F.block({ rod: false, name: 'dropped' }); FB.applyDrop(part, FB.planDrop(part, plain(part)));
  const r = await build(part);
  ok(!!r.fell, `a part whose history was dropped is the default kernel's, as before (${r.fell})`);
}

console.log('\nA rebuild that starts from a kept state');
{
  const { part, link } = linkedPart(), face = K.faceRefAt(plain(part), link.id, [0, 1, 0], [25, 20, 0]);
  const pin = extrude(part, circle([20, 10], 4), 6, face), keep = { checkpoints: true };
  const first = await build(part, keep), again = await build(part, keep), same = (a, b) => facesOf(a, link.id) === facesOf(b, link.id) && a.faces.length === b.faces.length && a.bodies.map((x) => x.id).join() === b.bodies.map((x) => x.id).join();
  ok(!first.fell && again.krn.resumed === part.features.length && same(first, again) && near(again.stats.volume, Math.PI * 16 * 6), `an unchanged part: nothing is built again and the linked bodies are there (${first.fell || again.krn.resumed})`);
  pin.depth = 9;
  const more = await build(part, keep);
  ok(!more.fell && more.krn.resumed > 0 && same(first, more) && near(more.stats.volume, Math.PI * 16 * 9), `a changed last step: the linked bodies stay (${more.fell || more.krn.resumed})`);
  const step = await build(part, { ...keep, mesh: false, mesher: null, linker: mesher });
  ok(!step.fell && step.solids.length === 1 && step.linked?.length === 2, 'a build for a file knows which bodies are linked');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
