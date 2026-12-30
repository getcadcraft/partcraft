#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-part-links.mjs: MW.1451 bodies of another part file linked into a part (part-links.js), mesh kernel. node tools/partcraft-test/test-part-links.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sources } from './part-links-fixtures.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), L = await import(DEV + 'part-links.js'), S = await import(DEV + 'sketch.js'), B = await import(DEV + 'bodies.js'), T = await import(DEV + 'sketch-tools.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const F = await sources(DEV);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const build = (part) => K.regenerate(part, M);
const reread = (part) => P.readPart(JSON.parse(P.toJSON(part)));
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const listOf = (part) => L.bodiesOf(part, build(part));
const srcOf = (part, file = 'block.partcraft.json') => ({ file, hash: L.fileHash(part), size: 1, at: '2026-12-23T10:00:00Z' });

// ---- link
const v1 = F.block(), list = listOf(v1);
ok(list.length === 2 && list.every((x) => x.cap), 'two bodies, both can be taken: ' + JSON.stringify(list.map((x) => [x.name, x.why])));
const part = P.newPart('new');
const step = L.linkStep(part, srcOf(v1), list, new Set(list.map((x) => x.key)));
let r = build(part);
ok(r.results.get(step.id).status === 'ok', 'the step builds: ' + r.results.get(step.id).message);
ok(step.name === 'block' && step.fixed === true && step.partLink.file === 'block.partcraft.json', 'one step named after the file');
ok(r.bodies.length === 2 && B.referenceIds(part, r).length === 2, 'two bodies, both reference bodies: ' + JSON.stringify(r.bodies));
const out = B.exportBodies(part, r);
ok(out.none && out.reference === 2 && !out.mesh.indices.length, 'export, mass and the parts list leave both out');
ok(near(r.stats.volume, 0), 'the part itself has no volume');
ok(near(r.bodies[0].volume + r.bodies[1].volume, 60 * 40 * 20 - Math.PI * 25 * 20 + Math.PI * 56.25 * 30, 30), 'they stand as in the file');
ok(P.fileVersion(part) === 189 && P.fileVersion(P.newPart('x')) === 2, 'a linked part is version 189, a part without a link keeps its own');
ok(JSON.stringify(reread(part).features[0].lk) === JSON.stringify(step.lk) && reread(part).features[0].partLink.hash === step.partLink.hash, 'saved and read back');

// ---- sketch on the block's top face, project the hole's edge, a ring 5 high
const cand = r.candidates.get(step.id);
const topRef = K.faceRefAt(r, step.id, [0, 1, 0], [25, 20, 0]);
ok(topRef.kind === 'face' && topRef.face === 'flat', 'the top face is named: ' + JSON.stringify(topRef) + ' ' + cand.length);
const frame = K.planeFrame(topRef, r, part);
const hole = r.edges.filter((e) => e.curve?.type === 'circle' || e.type === 'circle').filter((e) => Math.abs((e.at || e.a)[1] - 20) < 0.01 && Math.hypot((e.at || e.a)[0], (e.at || e.a)[2]) < 6);
ok(hole.length >= 1, 'the hole edge is there to project: ' + JSON.stringify(r.edges.slice(0, 3)).slice(0, 300));
const sk = S.newSketch();
if (hole.length) T.projectEdge(sk, frame, hole[0], { follow: true });
const circle = sk.entities.find((e) => e.type === 'circle');
ok(circle && near(circle.r, 5), 'projected circle radius 5');
const cen = sk.entities.find((e) => e.id === circle.c);
S.addCircle(sk, [cen.x, cen.y], 14);
const s = P.addFeature(part, 'sketch', { plane: topRef, sketch: sk });
const ring = P.addFeature(part, 'extrude', { sketch: s.id, depth: 5 });
const inner = (rg, pt) => { const c = rg.faces.filter((x) => x.name.startsWith(ring.id + '.') && x.type === 'cylinder').map((x) => (x.r ?? x.axis?.r ?? x.surf?.r)); return Math.min(...c) * 2; };
r = build(part);
ok(r.results.get(ring.id).status === 'ok', 'the ring builds: ' + r.results.get(ring.id).message);
ok(r.bodies.length === 3 && B.referenceIds(part, r).length === 2, 'the ring is a body of the part, the linked ones stay apart: ' + JSON.stringify(r.bodies));
ok(near(inner(r), 10, 0.05), 'ring inside diameter 10: ' + inner(r));
ok(near(B.exportBodies(part, r).volume, Math.PI * (196 - 25) * 5, 15), 'only the ring leaves the part: ' + B.exportBodies(part, r).volume);

// ---- states and Update
const v2 = F.block({ d: 16, dx: 5 });
ok(L.listLinks(part, new Map())[0].state === 'unchecked' && L.listLinks(part, new Map([['block.partcraft.json', { hash: L.fileHash(v2) }]]))[0].state === 'changed', 'states');
const before = P.toJSON(part);
const plan = L.planUpdate(part, step.id, listOf(v2));
ok(P.toJSON(part) === before, 'planning changes nothing');
ok(plan.replaced.length === 2 && !plan.added.length && !plan.gone.length, 'plan: two replaced ' + JSON.stringify([plan.replaced, plan.added, plan.gone]));
L.applyUpdate(part, step.id, plan, srcOf(v2));
r = build(part);
ok(r.results.get(s.id).status === 'ok' && r.results.get(ring.id).status === 'ok', 'the sketch and ring stay: ' + r.results.get(s.id).message);
ok(!r.results.get(s.id).lost?.length, 'no lost reference');
const c2 = part.features.find((f) => f.id === s.id).sketch;
const proj = c2.entities.find((e) => e.proj && e.type === 'circle');
ok(proj && near(proj.r, 8), 'the projected circle followed the hole: ' + proj?.r);
ok(near(Math.min(...r.faces.filter((x) => x.name.startsWith(ring.id + '.') && x.type === 'cylinder').map((x) => x.r ?? x.axis?.r)) * 2, 16, 0.05), 'ring inside diameter 16');
ok(B.referenceIds(part, r).length === 2, 'still reference bodies');

// ---- a face that stood on the cylinder; the cylinder is deleted in the file
const rodTop = K.faceRefAt(r, step.id, [0, 1, 0], [50, 30, 0]);
const sk2 = S.newSketch(); S.addCircle(sk2, [50, 0], 3);
const s2 = P.addFeature(part, 'sketch', { plane: rodTop, sketch: sk2 });
ok(rodTop.kind === 'face' && build(part).results.get(s2.id).status === 'ok', 'a sketch on the cylinder top');
const v3 = F.block({ d: 16, dx: 5, rod: false });
const plan3 = L.planUpdate(part, step.id, listOf(v3));
ok(plan3.gone.length === 1 && plan3.replaced.length === 1, 'plan: one gone');
L.applyUpdate(part, step.id, plan3, srcOf(v3));
r = build(part);
ok(r.bodies.filter((b) => b.id.startsWith(step.id)).length === 1, 'the cylinder is gone');
ok(r.results.get(s2.id).status === 'error' && !!r.results.get(s2.id).message, 'the step on it says its face is missing: ' + JSON.stringify(r.results.get(s2.id)));
ok(r.results.get(ring.id).status === 'ok', 'the ring stays');
// back again: the cylinder is a new body, its faces new numbers (never those of the old one)
const plan4 = L.planUpdate(part, step.id, listOf(v2));
ok(plan4.added.length === 1 && plan4.lk.keys.every((k, i, a) => a.indexOf(k) === i), 'added again');
part.features = part.features.filter((f) => f.id !== s2.id);

// ---- relink, loop, break
const other = F.block({ d: 6, name: 'plate' });
const rl = L.planUpdate(part, step.id, listOf(other), { pick: new Set([listOf(other)[0].key]) });
L.applyUpdate(part, step.id, rl, srcOf(other, 'other.partcraft.json'));
ok(part.features[0].partLink.file === 'other.partcraft.json' && part.features[0].solids.length === 1 && part.features[0].partLink.skip.length === 1, 'relink takes the ticked bodies from the new file');
ok(build(part).results.get(ring.id).status === 'ok', 'the ring stands after a relink');
ok(L.refusal(other, { file: 'a.json', currentFile: 'a.json' }) === 'self', 'the open part itself is refused');
ok(L.refusal(part, { file: 'b.json', currentFile: 'x/other.partcraft.json' }) === 'loop', 'a loop is refused');
ok(L.refusal(v1, { file: 'b.json', currentFile: 'a.json', current: part }) === null, 'another file is taken');
ok(L.breakLink(part, step.id) && !part.features[0].partLink && !L.listLinks(part).length, 'break: no link left');
r = build(part);
ok(r.results.get(ring.id).status === 'ok' && B.referenceIds(part, r).length === 1 && P.fileVersion(part) === 189, 'the bodies stay, still reference bodies, names kept');
B.setBodyReference(part, B.referenceIds(part, r), false);
ok(B.exportBodies(part, build(part)).reference === 0, 'the tick cleared: it counts again');
// a part with a body of its own that touches a linked one is not joined with it
const own = F.block({ rod: false, name: 'own' });
L.linkStep(own, srcOf(v1), list, new Set([list[0].key]));
const ro = build(own);
ok(ro.bodies.length === 2 && near(ro.stats.volume, 60 * 40 * 20 - Math.PI * 25 * 20, 20), 'a touching linked body stays apart: ' + JSON.stringify(ro.bodies));
// the same file linked twice: two steps, one row
const twice = P.newPart('twice');
L.linkStep(twice, srcOf(v1), list, new Set([list[0].key])); L.linkStep(twice, srcOf(v1), list, new Set([list[1].key]));
const tr = L.listLinks(twice);
ok(tr.length === 1 && tr[0].steps.length === 2 && tr[0].bodies === 2 && build(twice).bodies.length === 2, 'twice linked: two steps, one row: ' + JSON.stringify(tr));
// Drop history keeps linked bodies as they are: still reference bodies, still linked, not joined
const FB = await import(DEV + 'fixedbody.js');
const dh = F.block({ rod: false, name: 'dh' });
const ls = L.linkStep(dh, srcOf(v1), list, new Set([list[1].key]));
const dplan = FB.planDrop(dh, build(dh));
ok(dplan.ok && dplan.bodies.length === 1, 'drop history takes the own body only: ' + JSON.stringify([dplan.ok, dplan.why, dplan.bodies?.length]));
FB.applyDrop(dh, dplan);
ok(dh.features.some((f) => f.id === ls.id && f.lk && f.partLink) && B.referenceIds(dh, build(dh)).join() === ls.id, 'the linked step stays, its body still a reference body');
// what cannot be taken
ok(L.bodiesOf(P.newPart('e'), build(P.newPart('e'))).length === 0, 'no solid: nothing listed');

// ---- 0.16: sketches and planes of a layout with no solid
{
  const l1 = F.layout(), b1 = build(l1), sk = L.sketchesOf(l1, b1), pl = L.planesOf(l1, b1);
  ok(!b1.mesh?.indices.length && L.bodiesOf(l1, b1).length === 0, 'the layout has no solid');
  ok(sk.map((x) => x.name).join() === 'Outline,Post' && sk.every((x) => !x.why) && pl.map((x) => x.name).join() === 'Shelf' && !pl[0].why, 'two sketches and a plane are offered: ' + JSON.stringify([sk.map((x) => x.why), pl]));
  const all = { s: new Set(sk.map((x) => x.key)), p: new Set(pl.map((x) => x.key)) };
  const use = P.newPart('use'), link = L.linkLayout(use, srcOf(l1, 'layout.partcraft.json'), sk, pl, all, 'Linked: layout');
  const [shelf, outline, post] = use.features;
  ok(use.features.length === 3 && shelf.type === 'plane' && outline.name === 'Outline' && post.name === 'Post' && use.features.every((f) => f.linked === link.id), 'one link of three: ' + use.features.map((f) => f.name));
  ok(post.plane.kind === 'ref' && post.plane.feature === shelf.id && outline.plane.kind === 'fixed' && !outline.plane.x, 'Post stands on the linked plane, Outline on a fixed one');
  let r = build(use);
  ok(use.features.every((f) => r.results.get(f.id).status === 'ok'), 'all build: ' + JSON.stringify([...r.results]));
  ok(near(r.frames.get(post.id).o[1], 40) && r.frames.get(outline.id).n[1] === 1, 'frames as in the layout');
  ok(P.fileVersion(use) === 190, 'version 190');
  const back = reread(use);
  ok(back.layoutLinks?.[0].map.s && back.features.every((f) => f.linked === link.id) && back.layoutLinks[0].partLink.hash === link.partLink.hash, 'saved and read back');
  ok(L.listLinks(use)[0].sketches === 2 && L.listLinks(use)[0].planes === 1, 'one row in Links');

  // build on it: the plate, and a post from the projected circle
  const plate = P.addFeature(use, 'extrude', { sketch: outline.id, depth: 10 });
  r = build(use);
  ok(r.results.get(plate.id).status === 'ok' && near(r.stats.bbox.max[0] - r.stats.bbox.min[0], 120), 'plate 120 long: ' + r.results.get(plate.id).message);
  const vol = r.stats.volume;
  ok(near(vol, (120 * 80 - Math.PI * 225) * 10, 40), 'with the hole: ' + vol);

  // read-only
  const held = L.snapshotLinked(use);
  outline.hidden = true;
  ok(!L.brokenReadOnly(held, use), 'hiding is allowed');
  delete outline.hidden;
  const was = structuredClone(outline.sketch);
  outline.sketch.entities.find((e) => e.type === 'circle').r = 3;
  ok(L.brokenReadOnly(held, use)?.id === outline.id, 'a changed linked sketch is found');
  outline.sketch = was;
  const targets = (await import(DEV + 'params-part.js')).partAdapter.targets(use);
  ok(![...targets.keys()].some((k) => k.startsWith(outline.id + '.') || k.startsWith(shelf.id + '.')), 'its sizes are not this part’s numbers');

  // update: one curve changed, one added; another file version with one gone
  const l2 = F.layout({ w: 150, post: 40, extra: true }), b2 = build(l2);
  const p2 = L.planLayout(use, link.id, L.sketchesOf(l2, b2), L.planesOf(l2, b2));
  ok(p2.replaced.join() === 'Shelf,Outline,Post' && !p2.added.length && !p2.gone.length, 'all three replaced: ' + JSON.stringify(p2.replaced));
  const lines = (sketch) => sketch.entities.filter((e) => e.type !== 'point').map((e) => e.id);
  const ids1 = lines(outline.sketch);
  L.applyLayout(use, link.id, p2, srcOf(l2, 'layout.partcraft.json'));
  const o2 = use.features.find((f) => f.id === outline.id);
  ok(ids1.every((id) => lines(o2.sketch).includes(id)) && lines(o2.sketch).length === ids1.length + 1, 'surviving curves keep their ids, one added');
  r = build(use);
  ok(r.results.get(plate.id).status === 'ok' && near(r.stats.bbox.max[0] - r.stats.bbox.min[0], 150), 'plate 150 long');
  ok(near(o2.sketch.constraints.find((c) => c.type === 'hdistance').value, 150), 'the size came along');

  const l3 = F.layout({ w: 150, post: 40, hole: false }), b3 = build(l3);
  const circle = o2.sketch.entities.find((e) => e.type === 'circle' && near(e.r, 15));
  const p3 = L.planLayout(use, link.id, L.sketchesOf(l3, b3), L.planesOf(l3, b3));
  L.applyLayout(use, link.id, p3, srcOf(l3, 'layout.partcraft.json'));
  ok(!use.features.find((f) => f.id === outline.id).sketch.entities.some((e) => e.id === circle.id), 'the circle is gone');
  ok(build(use).results.get(plate.id).status === 'ok', 'the plate stands');

  // gone sketch and plane: kept when something stands on it, removed otherwise
  const only = build(F.layout()), l4 = F.layout();
  l4.features = l4.features.filter((f) => f.name === 'Outline');
  const gone = structuredClone(use);
  const p4 = L.planLayout(gone, link.id, L.sketchesOf(l4, build(l4)), []);
  ok(p4.gone.map((g) => g.name).sort().join() === 'Post,Shelf', 'gone are named: ' + JSON.stringify(p4.gone));
  L.applyLayout(gone, link.id, p4, srcOf(l4, 'layout.partcraft.json'));
  ok(gone.features.length === 2 && !!only, 'unused ones leave: ' + gone.features.map((f) => f.name));
  const stood = structuredClone(use);
  P.addFeature(stood, 'extrude', { sketch: post.id, depth: 5 });
  L.applyLayout(stood, link.id, L.planLayout(stood, link.id, L.sketchesOf(l4, build(l4)), []), srcOf(l4, 'layout.partcraft.json'));
  const kept = stood.features.find((f) => f.id === post.id);
  ok(kept?.linkGone === true && !kept.sketch.entities.length && stood.features.some((f) => f.id === shelf.id), 'a used one stays, without its curves');
  ok(reread(stood).features.find((f) => f.id === post.id)?.linkGone === true, 'and reads back');

  // a sketch whose plane is not ticked, or that stood on a face, gets a fixed plane at its place
  const np = P.newPart('np');
  L.linkLayout(np, srcOf(l1, 'layout.partcraft.json'), sk, pl, { s: new Set(['Post']), p: new Set() });
  ok(np.features.length === 1 && np.features[0].plane.kind === 'fixed' && near(build(np).frames.get(np.features[0].id).o[1], 40), 'Post without Shelf stands at 40');

  // break, delete
  ok(L.layoutUsers(use, link.id).map((f) => f.id).join() === plate.id, 'the plate stands on the link');
  const del = structuredClone(use);
  L.deleteLayout(del, link.id);
  ok(!del.features.length && !del.layoutLinks, 'delete takes the link and what stands on it');
  L.breakLayout(use, link.id);
  ok(!use.layoutLinks && use.features.every((f) => !f.linked) && build(use).results.get(plate.id).status === 'ok' && P.fileVersion(use) !== 190, 'break: ordinary sketches and plane');
}

// ---- 0.16 MW.1489: axes, points, sketch blocks and a font file of a layout
{
  const TF = await import(DEV + 'text-font.js'), FF = await import(DEV + 'text-font-file.js');
  TF.setOutlineMerge(M);
  const bytes = new Uint8Array(fs.readFileSync(path.join(REPO, 'public_html', TF.BUNDLED.humanist.base, TF.fontFile('humanist', false, false))));
  const entry = FF.fontFileEntry('My Face.otf', bytes);
  const got = await TF.resolveText({ font: 'sans', file: entry.id, fileName: entry.name });
  const font = { entry, font: got.font, fields: got.fields, TF };
  const items = (p) => { const b = build(p); return { sk: L.sketchesOf(p, b), pl: L.planesOf(p, b), ax: L.axesOf(p, b), pt: L.pointsOf(p, b) }; };
  const l1 = await F.datum({ font }), i1 = items(l1);
  ok(i1.sk.map((x) => x.name).join() === 'Profile,Words' && i1.sk.every((x) => !x.why) && i1.ax[0]?.name === 'Turn' && !i1.ax[0].why && i1.pt[0]?.name === 'Spot' && !i1.pt[0].why, 'five offered: ' + JSON.stringify([i1.sk.map((x) => [x.name, x.why]), i1.pl, i1.ax, i1.pt]));
  const everything = (i) => ({ s: new Set(i.sk.map((x) => x.key)), p: new Set(i.pl.map((x) => x.key)), a: new Set(i.ax.map((x) => x.key)), t: new Set(i.pt.map((x) => x.key)) });
  const use = P.newPart('use');
  // a block of the same name and id is already here: the copy gets its own
  use.sketchBlocks = [{ id: l1.sketchBlocks[0].id, name: 'Pin', base: [0, 0], seq: 3, entities: [{ id: 'p1', type: 'point', x: 0, y: 0 }, { id: 'c2', type: 'circle', c: 'p1', r: 1 }], constraints: [] }];
  const link = L.linkLayout(use, srcOf(l1, 'datum.partcraft.json'), i1.sk, i1.pl, everything(i1), 'Linked: datum', { axes: i1.ax, points: i1.pt });
  const by = (p, n) => p.features.find((f) => f.name === n);
  ok(use.features.length === 5 && use.features.every((f) => f.linked === link.id), 'five members: ' + use.features.map((f) => f.name));
  const axis = by(use, 'Turn'), spot = by(use, 'Spot'), prof = by(use, 'Profile'), shelf = by(use, 'Shelf');
  ok(axis.type === 'axis' && axis.mode === 'fixed' && near(axis.o[0], 0) && near(Math.abs(axis.d[2]), 1), 'axis fixed: ' + JSON.stringify([axis.o, axis.d]));
  ok(spot.type === 'point' && spot.mode === 'xyz' && spot.p.join() === '40,5,25', 'point fixed');
  const here = link.map.b[l1.sketchBlocks[0].id];
  ok(here && here !== l1.sketchBlocks[0].id && use.sketchBlocks.length === 2 && use.sketchBlocks[1].name === 'Pin 2' && prof.sketch.blocks.every((i) => i.block === here) && prof.sketch.blockDefs[0].id === here, 'block copied under its own id and name');
  ok(use.fontFiles?.[0]?.id === entry.id, 'the font file came along');
  ok(P.fileVersion(use) === 205, 'version stepped: ' + P.fileVersion(use));
  const rev = P.addFeature(use, 'revolve', { sketch: prof.id, angle: 360, axis: { kind: 'ref', feature: axis.id } });
  const through = P.addFeature(use, 'plane', { mode: 'edgept', axis: { kind: 'ref', feature: axis.id }, points: [{ kind: 'ref', feature: spot.id }] });
  let r = build(use);
  const vol = (ax, rad) => 2 * Math.PI * ((20 - ax) * 400 - Math.PI * rad * rad * ((15 - ax) + (25 - ax)));
  ok(r.results.get(rev.id).status === 'ok' && near(r.stats.volume, vol(0, 3), vol(0, 3) * 0.01), `revolve about the linked axis ${r.stats.volume} vs ${vol(0, 3)} ${r.results.get(rev.id).message}`);
  ok(r.results.get(through.id).status === 'ok', 'plane through the linked point: ' + r.results.get(through.id).message);
  const n1 = [...r.refGeom.get(through.id).frame.n];
  const back = reread(use);
  ok(back.features.every((f) => f.linked === link.id || f.type === 'revolve' || (f.type === 'plane' && f.mode === 'edgept')), 'axis and point stay linked after reopening: ' + back.features.map((f) => f.linked));
  ok(Object.keys(back.layoutLinks[0].map).sort().join() === 'a,b,p,s,t' && back.sketchBlocks.length === 2 && back.fontFiles.length === 1 && back.features.every((f) => f.type !== 'axis' || f.mode === 'fixed') && near(build(back).stats.volume, r.stats.volume, 1), 'saved, reopened and built without the layout');
  const held = L.snapshotLinked(use);
  axis.o = [1, 0, 0];
  ok(L.brokenReadOnly(held, use)?.id === axis.id, 'a changed linked axis is found');
  axis.o = held.length ? JSON.parse(held.find((h) => h.id === axis.id).was).o : axis.o;
  // Update: the axis 10 mm over, the point 5 mm, the block larger
  const l2 = await F.datum({ font, ax: -10, px: 45, r: 4 }), i2 = items(l2);
  const p2 = L.planLayout(use, link.id, i2.sk, i2.pl, { axes: i2.ax, points: i2.pt });
  ok(p2.replaced.length === 5 && !p2.gone.length && !p2.added.length, 'five replaced: ' + JSON.stringify([p2.replaced, p2.gone]));
  L.applyLayout(use, link.id, p2, srcOf(l2, 'datum.partcraft.json'));
  r = build(use);
  ok(near(r.stats.volume, vol(-10, 4), vol(-10, 4) * 0.01), `volume follows ${r.stats.volume} vs ${vol(-10, 4)}`);
  ok(use.sketchBlocks.length === 2 && link.map.b[l1.sketchBlocks[0].id] === here && use.sketchBlocks[1].entities.some((e) => e.type === 'circle' && near(e.r, 4)), 'the copied block took the new shape');
  ok(by(use, 'Spot').p[0] === 45 && r.refGeom.get(through.id).frame.n.some((v, i) => !near(v, n1[i], 1e-4)), 'the plane followed the point');
  // the point goes: marked, the plane stays; the unused axis of another copy goes
  const l3 = await F.datum({ font, ax: -10, r: 4, spot: false }), i3 = items(l3);
  L.applyLayout(use, link.id, L.planLayout(use, link.id, i3.sk, i3.pl, { axes: i3.ax, points: i3.pt }), srcOf(l3, 'datum.partcraft.json'));
  ok(by(use, 'Spot')?.linkGone === true && build(use).results.get(through.id).status === 'ok' && reread(use).features.find((f) => f.id === spot.id).linkGone === true, 'a used point stays, marked');
  const lone = P.newPart('lone'), lk = L.linkLayout(lone, srcOf(l1, 'd.json'), [], [], everything(i1), null, { axes: i1.ax, points: i1.pt });
  const i4 = items(await F.datum({ axisOn: false }));
  L.applyLayout(lone, lk.id, L.planLayout(lone, lk.id, [], [], { axes: i4.ax, points: i4.pt }), srcOf(l1, 'd.json'));
  ok(lone.features.map((f) => f.name).join() === 'Spot', 'an unused gone axis leaves');
  // a new one in the other file is not added by Update, only by the pick list
  ok(!L.planLayout(lone, lk.id, [], [], { axes: i1.ax, points: i1.pt }).added.length, 'Update does not add a new axis');
  ok(L.planLayout(lone, lk.id, [], [], { axes: i1.ax, points: i1.pt, pick: everything(i1) }).added.join() === 'Turn', 'the pick list offers it');
  // every source mode comes over fixed
  const src = await F.datum({ font });
  P.addFeature(src, 'axis', { name: 'Par', mode: 'par', axis: { kind: 'world', axis: 'x' }, points: [{ kind: 'ref', feature: by(src, 'Spot').id }] });
  P.addFeature(src, 'axis', { name: 'Cross', mode: 'planes', planes: [{ kind: 'base', name: 'front' }, { kind: 'base', name: 'right' }] });
  P.addFeature(src, 'axis', { name: 'Square', mode: 'normal', planes: [{ kind: 'base', name: 'top' }], points: [{ kind: 'ref', feature: by(src, 'Spot').id }] });
  P.addFeature(src, 'point', { name: 'Half', mode: 'mid', points: [{ kind: 'ref', feature: by(src, 'Spot').id }, { kind: 'fixed', p: [0, 5, 25] }] });
  P.addFeature(src, 'point', { name: 'Three', mode: 'planes3', planes: [{ kind: 'base', name: 'top' }, { kind: 'base', name: 'front' }, { kind: 'base', name: 'right' }] });
  P.addFeature(src, 'point', { name: 'At', mode: 'at', points: [{ kind: 'ref', feature: by(src, 'Spot').id }] });
  const is = items(src);
  ok(is.ax.every((x) => !x.why) && is.pt.every((x) => !x.why) && is.ax.length === 4 && is.pt.length === 4, 'all modes offered: ' + JSON.stringify([is.ax, is.pt]));
  const all = P.newPart('all');
  L.linkLayout(all, srcOf(src, 's.json'), [], [], everything(is), null, { axes: is.ax, points: is.pt });
  ok(all.features.length === 8 && all.features.every((f) => (f.type === 'axis' ? f.mode === 'fixed' : f.mode === 'xyz')) && build(all).results.size === 8 && [...build(all).results.values()].every((x) => x.status === 'ok') && by(all, 'Half').p[0] === 20, 'all fixed and built');
  // Circular pattern, point pattern and a hole at a point take a linked one
  const gone = structuredClone(use);
  ok(L.layoutUsers(gone, link.id).map((f) => f.id).sort().join() === [rev.id, through.id].sort().join(), 'the revolve and the plane stand on the link');
  L.deleteLayout(gone, link.id);
  ok(!gone.layoutLinks && !gone.features.length && gone.sketchBlocks.length === 1 && gone.sketchBlocks[0].name === 'Pin', 'delete takes the copied block and leaves this part’s own');
  L.breakLayout(use, link.id);
  ok(!use.layoutLinks && use.features.every((f) => !f.linked && !f.linkGone) && use.sketchBlocks.length === 2 && build(use).results.get(rev.id).status === 'ok' && P.fileVersion(use) === 205, 'break: blocks stay, fixed axis keeps the version');
  // what takes an axis or a point takes a linked one: Circular pattern, a hole and an extrude up to a point, a 3D sketch
  {
    const S3 = await import(DEV + 'sketch3d.js');
    const u = P.newPart('takes'), ik = items(await F.datum({ font }));
    L.linkLayout(u, srcOf(l1, 'd.json'), [], [], everything(ik), null, { axes: ik.ax, points: ik.pt });
    const ax = by(u, 'Turn'), pn = by(u, 'Spot');
    const bs = S.newSketch(); S.addRect(bs, [50, -5], [60, 5]);
    const s0 = P.addFeature(u, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: bs });
    const boss = P.addFeature(u, 'extrude', { sketch: s0.id, depth: 4 });
    const cp = P.addFeature(u, 'cpattern', { seeds: [boss.id], axis: { kind: 'ref', feature: ax.id }, count: 2, angle: 360 });
    const sk3 = S3.newSketch3d(), a3 = S3.addPoint(sk3, [0, 0, 0], { kind: 'ref', feature: pn.id }), b3 = S3.addPoint(sk3, [0, 0, 0]);
    S3.addLine(sk3, a3, b3);
    const three = P.addFeature(u, 'sketch3d', { sketch3d: sk3 });
    const rb = build(u);
    ok(rb.results.get(cp.id).status === 'ok' && near(rb.stats.volume, 800, 1), 'circular pattern about the linked axis: ' + rb.stats.volume + ' ' + rb.results.get(cp.id).message);
    ok(rb.results.get(three.id).status === 'ok', '3D sketch: ' + rb.results.get(three.id).message);
    const solved = S3.rebuild3d(sk3, { point: () => rb.refGeom.get(pn.id).p, edge: () => null, plane: () => null }).sketch;
    ok(solved.points[0].x === 40 && solved.points[0].z === 25, 'a 3D sketch point sits on the linked point');
    const up = S.newSketch(); S.addCircle(up, [20, -25], 3);
    const s1 = P.addFeature(u, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: up });
    const toPoint = P.addFeature(u, 'extrude', { sketch: s1.id, op: 'add', end: 'vertex', vertex: { kind: 'ref', feature: pn.id } });
    const rc = build(u);
    ok(rc.results.get(toPoint.id).status === 'ok' && near(rc.stats.bbox.max[1], 5, 1e-3), 'extrude up to the linked point: ' + rc.results.get(toPoint.id).message + ' ' + rc.stats.bbox.max[1]);
    ok([cp, three, toPoint].every((f) => L.layoutUsers(u, u.layoutLinks[0].id).some((g) => g.id === f.id)), 'all three are known to stand on the link');
    ok(reread(u).features.length === u.features.length, 'and reread');
  }

  // a link made before this row reads as having no axes
  const old = P.newPart('old');
  const ol = L.linkLayout(old, srcOf(F.layout(), 'layout.partcraft.json'), L.sketchesOf(F.layout(), build(F.layout())), [], { s: new Set(['Outline']), p: new Set() });
  ok(!ol.map.a && !ol.map.t && !ol.map.b && P.fileVersion(old) === 190, 'a plain link keeps version 190');
}

// ---------------------------------------------------------------- MW.1508: free-form faces, picks, a reference body of faces and curves
{
  const R = await import(DEV + 'part-refs.js'), FB = await import(DEV + 'fixedbody.js'), PF = await import(DEV + 'part-free.js'), SF = await import(DEV + 'surfaces.js');
  const BR = await import(DEV + 'brep.js');
  const top = { kind: 'base', name: 'top' };

  // a spline-turned vase
  const v1 = F.vase(), rv = build(v1), vl = L.bodiesOf(v1, rv);
  ok(vl.length === 1 && vl[0].cap && vl[0].cap.mesh.s.some((q) => q.type === 'revolution'), 'the vase is taken with its record: ' + vl.map((x) => x.why));
  ok(FB.captureBody(v1, rv, FB.listBodies(v1, rv)[0]).why === 'curved', 'Copy body still refuses it (only a link carries the record)');
  const h = P.newPart('h'), st = L.linkStep(h, srcOf(v1, 'vase.partcraft.json'), vl, new Set([vl[0].key]));
  let r = build(h);
  const wall = r.faces.find((x) => x.surf?.type === 'revolution');
  ok(r.results.get(st.id).status === 'ok' && wall && wall.name === `${st.id}.surf:0`, 'it builds, the wall keeps its exact form');
  // the spline passes through radius 10 at height 15
  const radiusAt = (rec, y) => {   // the record's radius at height y
    const [a, b2] = [rec.range[2], rec.range[3]];
    for (let i = 1, was = SF.curveD2(rec.curve, a)[0]; i <= 4000; i++) {
      const p = SF.curveD2(rec.curve, a + (b2 - a) * i / 4000)[0];
      if ((was[1] - y) * (p[1] - y) <= 0 && p[1] !== was[1]) { const u = (y - was[1]) / (p[1] - was[1]); return Math.hypot(was[0] + u * (p[0] - was[0]), was[2] + u * (p[2] - was[2])); }
      was = p;
    }
    return NaN;
  };
  ok(near(radiusAt(wall.surf, 15), 10, 0.01), 'radius at the neck within 0.01: ' + radiusAt(wall.surf, 15));
  ok(P.fileVersion(h) === 209, 'version 209: ' + P.fileVersion(h));
  const back = reread(h);
  ok(build(back).faces.some((x) => x.surf?.type === 'revolution'), 'saved and read back');
  const bad = JSON.parse(P.toJSON(h)); bad.features[0].mesh.s[0].curve.k = [0, 1];
  let refused = false; try { P.readPart(bad); } catch { refused = true; }
  ok(refused, 'a damaged record is refused');
  ok(PF.readRecord({ type: 'bspline', ud: 1, vd: 1, nu: 2, nv: 2, uk: [0, 0, 1, 1], vk: [0, 0, 1, 1], P: [0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0], W: null, range: [0, 1, 0, 1] }) && !PF.readRecord({ type: 'bspline', ud: 1, vd: 1, nu: 1e6, nv: 1e6, uk: [], vk: [], P: [], range: [0, 1, 0, 1] }), 'record sizes are checked');
  // Update follows a changed wall and keeps the face's name
  const v2 = F.vase({ neck: 14 }), pl = L.planUpdate(h, st.id, listOf(v2));
  ok(pl.replaced.length === 1 && !pl.gone.length && pl.lk.keys[0] === st.lk.keys[0], 'Update: the free-form face keeps its number');
  L.applyUpdate(h, st.id, pl, srcOf(v2, 'vase.partcraft.json'));
  const s2 = build(h).faces.find((x) => x.surf?.type === 'revolution').surf;
  ok(near(radiusAt(s2, 15), 14, 0.01), 'the neck is 14 now: ' + radiusAt(s2, 15));
  // an extrude cut up to the curved face: from a plane 40 to the side, towards the vase
  const host = P.newPart('host'), hs = L.linkStep(host, srcOf(v1, 'vase.partcraft.json'), vl, new Set([vl[0].key]));
  const slab = S.newSketch(); S.addRect(slab, [-4, 10], [4, 20]);
  const pn = P.addFeature(host, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 40 });
  const ss = P.addFeature(host, 'sketch', { plane: { kind: 'ref', feature: pn.id }, sketch: slab });
  const up = P.addFeature(host, 'extrude', { sketch: ss.id, op: 'add', end: 'upto', reverse: true, upto: { kind: 'face', feature: hs.id, face: 'named', name: `${hs.id}.surf:0` } });
  r = build(host);
  ok(r.results.get(up.id).status === 'ok', 'extrude up to the curved face: ' + r.results.get(up.id).message);
  ok(r.stats.volume > 8 * 10 * 20 && r.stats.volume < 8 * 10 * 32, 'it stops at the wall: ' + r.stats.volume);
  ok(build(reread(host)).results.get(up.id).status === 'ok', 'and after reread');
  {
    const hc = reread(host), before = build(hc).stats.volume;
    const c = S.newSketch(); S.addCircle(c, [0, 15], 2);
    const cs = P.addFeature(hc, 'sketch', { plane: { kind: 'ref', feature: pn.id }, sketch: c });
    const cut = P.addFeature(hc, 'extrude', { sketch: cs.id, op: 'cut', end: 'upto', reverse: false, upto: { kind: 'face', feature: hs.id, face: 'named', name: `${hs.id}.surf:0` } });
    const rc = build(hc), gone = before - rc.stats.volume;
    ok(rc.results.get(cut.id).status === 'ok', 'a hole cut up to the curved face: ' + rc.results.get(cut.id).message);
    ok(gone > Math.PI * 4 * 25 && gone < Math.PI * 4 * 32, 'it cuts through the slab to the wall: ' + gone);
  }
  const wide = S.newSketch(); S.addRect(wide, [-60, 10], [60, 20]);
  P.featureById(host, ss.id).sketch = wide;
  ok(/outline runs past/.test(build(host).results.get(up.id).message || ''), 'an outline past the face is refused in words');

  // picks of a bracket, as one reference body
  const b = F.bracket(), rb = build(b), items = R.itemsOf(b, rb);
  const topFace = items.faces.find((f) => f.body === 'Extrude1' && f.rec?.type === 'plane' && Math.abs(f.at[1] - 8) < 0.01);
  const slot = items.edges.filter((e) => Math.abs(e.at[1] - 8) < 0.01 && Math.abs(e.at[2]) <= 5.001 && Math.abs(e.at[0]) < 25);
  const arc = items.curves.find((c) => c.group === 'Marks' && c.kind === 'arc');
  ok(topFace && slot.length === 4 && arc, 'the flange top, the slot and the arc are offered: ' + slot.length);
  const hp = P.newPart('host'), src = srcOf(b, 'bracket.partcraft.json');
  const rs = R.refStep(hp, src, items, [topFace.key, ...slot.map((e) => e.key), arc.key]);
  let h2 = build(hp);
  ok(h2.results.get(rs.id).status === 'ok' && h2.faces.length === 1 && h2.edges.length === 9 && h2.bodies.length === 1, 'one reference body: 1 face, 9 curves: ' + h2.faces?.length + ' ' + h2.edges?.length);
  ok(B.referenceIds(hp, h2).length === 1 && near(h2.stats.volume, 0) && B.exportBodies(hp, h2).none, 'no volume, left out of exports');
  ok(rs.partLink.picks.every((p) => ['face', 'edge', 'sketch'].includes(p.k) && p.index === undefined), 'picks saved by name, not by index');
  const again = reread(hp);
  const canon = (o) => JSON.stringify(o, (k2, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  ok(canon(again.features[0].lref) === canon(rs.lref) && canon(again.features[0].partLink.picks) === canon(rs.partLink.picks) && P.fileVersion(again) === 209, 'saved and read back');
  const dmg = JSON.parse(P.toJSON(hp)); dmg.features[0].lref.curves[0].pts = [[0, 0, 'x'], [1, 1, 1]];
  let threw = false; try { P.readPart(dmg); } catch { threw = true; }
  ok(threw, 'damaged data is refused');
  // sketch on the linked face, convert the slot, a tongue
  const ref = BR.refForName(h2.faces[0].name), frame = K.planeFrame(ref, h2, hp), sk = S.newSketch();
  for (const e of h2.edges.filter((x) => Math.abs(x.at[2]) <= 5.001 && Math.abs(x.at[0]) < 25)) T.projectEdge(sk, frame, e, { follow: true });
  const ssk = P.addFeature(hp, 'sketch', { plane: ref, sketch: sk }), tongue = P.addFeature(hp, 'extrude', { sketch: ssk.id, depth: 4 });
  const area = (len) => ((len - 10) * 10 + Math.PI * 25) * 4;
  h2 = build(hp);
  ok(h2.results.get(tongue.id).status === 'ok' && near(h2.stats.volume, area(30), 3), 'the tongue: ' + h2.stats.volume);
  const up2 = (o) => { const p = F.bracket(o), it = R.itemsOf(p, build(p)), plan = R.planRefs(hp, rs.id, it); R.applyRefs(hp, rs.id, plan, srcOf(p, 'bracket.partcraft.json')); h2 = build(hp); return plan; };
  let plan = up2({ len: 40 });
  ok(!plan.gone.length && near(h2.stats.volume, area(40), 3), 'the slot grows, the tongue follows: ' + h2.stats.volume);
  plan = up2({ len: 40, arc: false });
  ok(plan.gone.length === 1 && /Marks arc/.test(plan.gone[0]) && h2.edges.filter((e) => e.faces[0] === e.faces[1]).length === 0, 'the deleted arc is named and dropped: ' + plan.gone);
  ok(/Marks arc/.test(h2.results.get(rs.id).warning || '') && h2.results.get(tongue.id).status === 'ok', 'the step warns, the rest stays');
  // nothing left: the last shape stays
  const none = P.newPart('nothing'), ni = R.itemsOf(none, build(none)), pe = R.planRefs(hp, rs.id, ni);
  const before = JSON.stringify(P.featureById(hp, rs.id).lref.faces);
  R.applyRefs(hp, rs.id, pe, srcOf(none));
  ok(pe.empty && JSON.stringify(P.featureById(hp, rs.id).lref.faces) === before && build(hp).results.get(tongue.id).status === 'ok', 'all picks gone: the last shape stays');
  ok(L.breakLink(hp, rs.id) && !P.featureById(hp, rs.id).partLink && build(hp).faces.some((x) => x.name === h2.faces[0].name), 'Break link: the body stays');
  ok(P.fileVersion(hp) === 209 && build(reread(hp)).results.get(tongue.id).status === 'ok', 'and is saved and read back');

  // a linked curve as a sweep path, and a plane square to it at its end
  const sw = P.newPart('sw'), si = R.itemsOf(b, rb), line = si.curves.find((c) => c.group === 'Marks' && c.kind === 'line');
  const ls = R.refStep(sw, src, si, [line.key]);
  let rw = build(sw);
  ok(rw.results.get(ls.id).status === 'ok' && rw.edges.length === 1, 'curves alone make a body: ' + rw.results.get(ls.id).message);
  const eref = BR.edgeRef(rw.edges[0]);
  const prof = S.newSketch(); S.addCircle(prof, [0, 0], 2);
  const np = P.addFeature(sw, 'plane', { mode: 'normal', edge: eref, points: [{ kind: 'vertex', edge: eref, p: [...rw.edges[0].a] }], planes: [] });
  const ps = P.addFeature(sw, 'sketch', { plane: { kind: 'ref', feature: np.id }, sketch: prof });
  const sweep = P.addFeature(sw, 'sweep', { sketch: ps.id, path: [{ edge: eref }], op: 'add' });
  rw = build(sw);
  ok(rw.results.get(np.id).status === 'ok', 'a plane square to the linked curve: ' + rw.results.get(np.id).message);
  ok(rw.results.get(sweep.id).status === 'ok' && near(rw.stats.volume, Math.PI * 4 * 20, 3), 'a sweep along the linked curve: ' + rw.results.get(sweep.id).message + ' ' + rw.stats.volume);

  // the handle's spline wall alone comes in with its exact form
  const hw = P.newPart('hw'), wallF = items.faces.find((f) => f.rec?.type === 'extrusion');
  const ws = R.refStep(hw, src, items, [wallF.key]);
  const hr = build(hw);
  ok(hr.results.get(ws.id).status === 'ok' && hr.faces[0].surf?.type === 'extrusion' && P.fileVersion(reread(hw)) === 209, 'one free-form face alone, exact');
  const L1 = L.listLinks(hw)[0];
  ok(L1.faces === 1 && L1.curves === hr.edges.length, 'the Links list counts it');
}

// ---- MW.1810: a place of its own
{
  const PL = await import(DEV + 'part-place.js');
  const bk = F.block(), all = listOf(bk), keys = new Set(all.map((x) => x.key)), src = srcOf(bk, 'bk.partcraft.json');
  const boxOfBody = (rg, i) => { const id = rg.bodies[i].id, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], m = rg.mesh;
    for (let t = 0; t < m.triFace.length; t++) if (rg.faceBody[m.triFace[t]] === id) for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { const v = m.positions[m.indices[t * 3 + k] * 3 + c]; lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }
    return [...lo, ...hi]; };
  const same = (a, b, tol = 0.02) => a.length === b.length && a.every((v, i) => near(v, b[i], tol));
  const M4 = PL.placeMatrix({ move: [40, 0, 0], turn: [0, 0, 90] }, {});
  const V = await import(DEV + 'vec.js');
  ok(same(V.applyMat(M4, [10, 0, 0]), [40, 10, 0]) && same(V.applyMat(M4, [0, 10, 0]), [30, 0, 0]), 'matrix: turn Z 90 then move X 40');
  const on = PL.placeFrom({ move: [0, 0, 0], turn: [0, 0, 0], onto: { point: {}, plane: {} } }, { point: [5, 7, 9], plane: { o: [0, 10, 0], n: [0, 1, 0] } });
  ok(same(on.t, [5, 10, 9]) && same(on.r, [1, 0, 0, 0, 1, 0, 0, 0, 1]), 'onto a level face: not turned, origin at the point: ' + JSON.stringify(on));
  const flipped = PL.placeFrom({ move: [0, 0, 0], turn: [0, 0, 0], onto: { plane: {}, flip: true } }, { plane: { o: [0, 10, 0], n: [0, 1, 0] } });
  ok(same(PL.moveItem('p', { o: [0, 0, 0], n: [0, 1, 0] }, flipped).n, [0, -1, 0]) && near(V.len(V.cross(flipped.r.slice(0, 3), flipped.r.slice(3, 6))), 1), 'flip turns it over (a turn, not a mirror)');

  const plain = P.newPart('plain'), s0 = L.linkStep(plain, src, all, keys), r0 = build(plain);
  const a = P.newPart('placed'), s1 = L.linkStep(a, { ...src, place: { move: [40, 0, 0], turn: [0, 0, 0] } }, all, keys);
  let ra = build(a);
  const b0 = boxOfBody(r0, 0);
  ok(same(boxOfBody(ra, 0), b0.map((v, i) => (i % 3 === 0 ? v + 40 : v))), 'moved 40 along X');
  const names = (rg) => rg.faces.map((x) => x.name).sort().join();
  ok(names(ra) === names(r0) && JSON.stringify(s1.lk) === JSON.stringify(s0.lk), 'keys and face names as without a place');
  ok(ra.faces.some((x) => x.type === 'cylinder') && near(ra.bodies[0].volume, r0.bodies[0].volume, 0.5), 'the round faces stay exact, the volume the same');
  ok(P.fileVersion(a) === 277 && P.fileVersion(plain) === 189 && P.fileVersion(reread(a)) === 277 && JSON.stringify(reread(a).features[0].partLink.place) === JSON.stringify(s1.partLink.place), 'version only with a place; kept by save and open');
  s1.partLink.place = { move: [0, 0, 0], turn: [0, 90, 0] };
  const v2 = F.block({ d: 16 });
  L.applyUpdate(a, s1.id, L.planUpdate(a, s1.id, listOf(v2)), srcOf(v2, 'bk.partcraft.json'));
  ok(JSON.stringify(s1.partLink.place.turn) === '[0,90,0]', 'Update keeps the place');
  const other = F.block({ name: 'other' });
  L.applyUpdate(a, s1.id, L.planUpdate(a, s1.id, listOf(other), { pick: keys }), srcOf(other, 'other.partcraft.json'));
  ra = build(a);
  ok(s1.partLink.file === 'other.partcraft.json' && same(boxOfBody(ra, 0), [b0[2], b0[1], -b0[3], b0[5], b0[4], -b0[0]]), 'Relink keeps the place: ' + boxOfBody(ra, 0));
  const where = boxOfBody(ra, 0);
  ok(L.breakLink(a, s1.id) && !s1.partLink && same(boxOfBody(build(a), 0), where) && P.fileVersion(a) === 189, 'Break link: the body stays where it is');

  // a body that was triangles already (no surfaces kept) is moved too, with the same face names
  {
    const tri = P.newPart('tri'), st = L.linkStep(tri, src, all, keys);
    delete st.mesh.s; delete st.mesh.f;
    const g0 = build(tri), was = boxOfBody(g0, 0);
    st.partLink.place = { move: [0, 25, 0], turn: [0, 0, 0] };
    const g1 = build(tri);
    ok(g1.results.get(st.id).status === 'ok' && same(boxOfBody(g1, 0), was.map((v, i) => (i % 3 === 1 ? v + 25 : v))) && names(g1) === names(g0), 'a triangle body moves, face names unchanged');
  }

  // two places of one file, one Links row
  const two = P.newPart('two'); L.linkStep(two, src, all, keys); L.linkStep(two, { ...src, place: { move: [0, 0, 100], turn: [0, 0, 0] } }, all, keys);
  const rt = build(two);
  ok(rt.bodies.length === 4 && L.listLinks(two)[0].steps.length === 2 && near(boxOfBody(rt, 2)[2] - boxOfBody(rt, 0)[2], 100), 'linked twice, two places');

  // onto a corner point and the top face of a plate that then grows
  const plate = P.newPart('plate'), sk = S.newSketch(); S.addRect(sk, [0, 0], [200, 100]);
  const ps = P.addFeature(plate, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(plate, 'extrude', { sketch: ps.id, depth: 8 });
  let rp = build(plate);
  const corner = rp.edges.find((e) => e.type === 'line' && Math.abs(e.a[1] - 8) < 1e-6 && Math.abs(e.b[1] - 8) < 1e-6 && near(e.a[2], -100) && near(e.b[2], -100));
  const end = corner.a[0] > corner.b[0] ? corner.a : corner.b;
  const pt = P.addFeature(plate, 'point', { mode: 'at', points: [{ kind: 'vertex', edge: { faces: [...corner.faces], at: [...corner.at] }, p: [...end] }] });
  const top = K.faceRefAt(rp, ex.id, [0, 1, 0], [100, 8, -50]);
  const lk = L.linkStep(plate, { ...src, place: { move: [0, 0, 0], turn: [0, 0, 0], onto: { point: { kind: 'ref', feature: pt.id }, plane: top } } }, all, keys);
  ok(P.dependsOn(lk).includes(pt.id) && P.dependsOn(lk).includes(ex.id) && !P.buildDeps(lk).includes(pt.id), 'it stands after the point and the face');
  const stands = () => { rp = build(plate); const bx = boxOfBody(rp, rp.bodies.findIndex((b) => b.id === lk.id)); return [bx[0] + 30, bx[1], bx[2] + 20]; };
  let at = stands();
  ok(rp.results.get(lk.id).status === 'ok' && same(at, end), 'on the corner, standing on the top face: ' + at + ' ' + rp.results.get(lk.id).message);
  PL.takePlaced(plate, rp.placed);
  ok(same(lk.partLink.place.last.t, end), 'the last place is kept beside it');
  const rect = P.featureById(plate, ps.id).sketch, far = rect.entities.filter((e) => e.type === 'point' && near(e.x, 200));
  for (const q of far) q.x = 260;
  at = stands();
  ok(near(at[0], end[0] + (end[0] > 100 ? 60 : 0)) && near(at[1], 8), 'the plate grows: it follows: ' + at + ' from ' + end);
  PL.takePlaced(plate, rp.placed);
  const kept = [...lk.partLink.place.last.t];
  P.featureById(plate, pt.id).suppressed = true;
  at = stands();
  ok(rp.results.get(lk.id).status === 'ok' && /point or plane/.test(rp.results.get(lk.id).warning || '') && same(at, kept), 'lost point: it stays and says so: ' + rp.results.get(lk.id).warning);
  P.featureById(plate, pt.id).suppressed = false;

  // a sketch and a hole on a linked face hold when the place changes
  const face = K.faceRefAt(rp, lk.id, [0, 1, 0], [end[0], 28, end[2]]);
  const hs = S.newSketch(); S.addCircle(hs, [K.planeFrame(face, rp, plate).o[0], 0], 2);
  const built = P.addFeature(plate, 'sketch', { plane: face, sketch: hs });
  lk.partLink.place.move = [-10, 0, 0];
  const rb = build(plate);
  ok(face.kind === 'face' && rb.results.get(built.id).status === 'ok' && !rb.results.get(built.id).lost?.length, 'a sketch on a linked face holds: ' + rb.results.get(built.id).message);

  // a layout link with a place: a sketch and a plane arrive moved; a feature on the sketch survives a change of place
  const lay = F.layout(), rl = build(lay), sks = L.sketchesOf(lay, rl), pls = L.planesOf(lay, rl);
  const use = P.newPart('use');
  const link = L.linkLayout(use, { ...srcOf(lay, 'lay.partcraft.json'), place: { move: [50, 0, 0], turn: [0, 0, 0] } }, sks, pls, { s: new Set(sks.map((x) => x.key)), p: new Set(pls.map((x) => x.key)) });
  const by = (n) => use.features.find((f) => f.name === n);
  const outline = by('Outline'), post = by('Post'), shelf = by('Shelf');
  const ext = P.addFeature(use, 'extrude', { sketch: post.id, depth: 5 });
  const mid = () => { const g = build(use); ok(g.results.get(ext.id).status === 'ok', 'built on the linked sketch: ' + g.results.get(ext.id).message); const bb = g.stats.bbox; return [0, 1, 2].map((i) => (bb.min[i] + bb.max[i]) / 2); };
  ok(same(mid(), [75, 42.5, 0]) && near(build(use).frames.get(outline.id).o[0], 50), 'moved 50: ' + mid());
  const curves = JSON.stringify(post.sketch.entities);
  const was = link.partLink.place.last;
  link.partLink.place = { move: [0, 10, 30], turn: [0, 90, 0] };
  const now = PL.basicPlace(link.partLink.place);
  PL.moveLayout(use, link, PL.between(was, now)); link.partLink.place.last = now;
  ok(same(mid(), [0, 52.5, 5], 0.05) && JSON.stringify(post.sketch.entities) === curves && same(shelf.planes[0].o, [0, 50, 30]), 'turned and moved on: ' + mid());
  L.applyLayout(use, link.id, L.planLayout(use, link.id, sks, pls), srcOf(lay, 'lay.partcraft.json'));
  ok(same(mid(), [0, 52.5, 5], 0.05) && link.partLink.place.turn[1] === 90, 'Update keeps the layout place: ' + mid());
  const back = PL.basicPlace({});
  PL.moveLayout(use, link, PL.between(link.partLink.place.last, back)); link.partLink.place = null; delete link.partLink.place;
  ok(by('Post').plane.kind === 'ref' && same(mid(), [25, 42.5, 0]), 'Reset: back where the file has it, on its linked plane: ' + JSON.stringify(by('Post').plane) + mid());
  ok(P.fileVersion(use) === 190, 'no place: the version it had before');
}

// ---- MW.1810: a layout link on a point and a face follows them; the assistant tools
{
  const PL = await import(DEV + 'part-place.js'), { placeToolDefs } = await import(DEV + 'part-place-tool.js');
  const lay = F.layout(), rl = build(lay), sks = L.sketchesOf(lay, rl), pls = L.planesOf(lay, rl);
  const host = P.newPart('host'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const s = P.addFeature(host, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(host, 'extrude', { sketch: s.id, depth: 8 });
  const pt = P.addFeature(host, 'point', { mode: 'xyz', p: [30, 8, -20] });
  const later = () => P.addFeature(host, 'point', { mode: 'xyz', p: [1, 2, 3] });
  const link = L.linkLayout(host, srcOf(lay, 'lay.partcraft.json'), sks, pls, { s: new Set(sks.map((x) => x.key)), p: new Set(pls.map((x) => x.key)) });
  const late = later();
  let rg = build(host);
  const app = { part: () => host, regen: () => rg, built: async () => { rg = build(host); PL.takePlaced(host, rg.placed); }, commit: (l, fn) => fn(), mode: () => 'model', linkOp: () => {} };
  const [list, set] = placeToolDefs(app);
  ok((await list.run({})).links[0].place === null, 'tool: lists the link with no place');
  const face = rg.faces.find((x) => x.name.startsWith(ex.id + '.') && x.type === 'plane' && Math.abs(x.at[1] - 8) < 1e-6);
  const got = await set.run({ id: link.id, point: pt.id, plane: face.name, move: [0, 0, 5] });
  const outline = host.features.find((f) => f.name === 'Outline'), shelf = host.features.find((f) => f.name === 'Shelf');
  const at = () => rg.frames.get(outline.id).o.map((v) => Math.round(v * 100) / 100);
  ok(got.links[0].place.onto.plane.kind === 'face' && at().join() === '30,8,-15' && Math.abs(shelf.planes[0].o[1] - 48) < 1e-6, 'layout on a point and a face: ' + at() + ' ' + shelf.planes[0].o);
  pt.p = [40, 8, -10]; rg = build(host); PL.takePlaced(host, rg.placed);
  ok(at().join() === '40,8,-5', 'the point moves: the layout follows: ' + at());
  pt.suppressed = true; rg = build(host); PL.takePlaced(host, rg.placed);
  ok(at().join() === '40,8,-5' && [...rg.results.values()].some((x) => /point or plane/.test(x.warning || '')), 'lost point: the layout stays and a step says so');
  pt.suppressed = false;
  const said = async (a) => { try { await set.run(a); return ''; } catch (e) { return e.message; } };
  ok(/comes after the link step/.test(await said({ id: link.id, point: late.id })), 'tool refuses a later point');
  const rod = P.addFeature(host, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: (() => { const c = S.newSketch(); S.addCircle(c, [80, 40], 5); return c; })() });
  P.addFeature(host, 'extrude', { sketch: rod.id, depth: 20 }); rg = build(host);
  ok(/not flat/.test(await said({ id: link.id, plane: rg.faces.find((x) => x.type === 'cylinder').name })), 'tool refuses a face that is not flat');
  await set.run({ id: link.id });
  ok(!link.partLink.place && at().join() === '0,0,0' && P.fileVersion(host) === 190, 'tool with only the id: back where the file has it: ' + at());
}

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
