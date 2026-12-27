#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-features.mjs — PY.2 (0.13): PartCraft's feature-history tools (partcraft/dev/feature-edit.js) against real parts built
 * by the mesh kernel (manifold-3d): every kind added, volumes / bounding boxes checked against hand-worked values, edit, rename,
 * suppress, reorder (and a refused one), delete with and without cascade, rollback, parameters, equations, configurations, a failing
 * feature that leaves the part unchanged, and schema refusals. The tools run through the same exec the window and the CLI run.
 *   node bin/test-partcraft-features.mjs
 * Tolerances: a flat-faced part is exact (1e-6 relative); a round one is a triangle mesh with 64 facets a turn, so its volume is
 * under the true curved volume by about 0.2% (we allow 0.6%).
 */
import { partModules, PartSession } from '../tools/cli/headless/part.mjs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const m = await partModules();
const FE = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/feature-edit.js')).href);
// The argument checker is the Python add-on's (lib/pyhost): a public clone does not carry it, so there the schema refusals are not checked.
const SCHEMA = path.join(ROOT, 'lib/pyhost/schema.js'), HAS_SCHEMA = fs.existsSync(SCHEMA);
const checkSchema = HAS_SCHEMA ? (await import(pathToFileURL(SCHEMA).href)).checkSchema : () => [];
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const near = (a, b, rel, msg) => ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), msg + ' (' + a + ' vs ' + b + ')');
const section = (s) => console.log('\n== ' + s);

const fresh = () => {
  const s = new PartSession(m.P.newPart('T'), m);
  const ctx = { prefix: 'Assistant: ', part: () => s.part, regen: () => s.regen(), built: async () => {},
    commit: (label, fn) => { s.hist.push(s.part, label); return fn(); }, revert: async () => { s.undo(1, { any: true }); s.hist.redoStack.length = 0; } };
  const call = async (name, a = {}) => {
    if (name === 'params_list') return m.A.paramRows(s.part);   // agents.js's own readers and param_set's code, as the window runs them
    if (name === 'param_set') { const t = JSON.parse(JSON.stringify(s.part)); const x = m.A.setParameter(t, a.name, a.value); if (!x.ok) throw new Error(x.error); s.hist.push(s.part, 'Assistant: set'); return m.A.setParameter(s.part, a.name, a.value); }
    const d = FE.TOOL_DEFS.find((x) => x.name === name); if (!d) throw new Error('no tool ' + name); const p = checkSchema(d.inputSchema, a); if (p.length) throw new Error('schema: ' + p.join(' ')); return d.exec(ctx, a); };
  const fails = async (name, a, re, msg) => { const norm = () => JSON.stringify(m.P.readPart(JSON.parse(JSON.stringify(s.part)))); const before = norm(); const steps = s.hist.undoStack.length; let e = null; try { await call(name, a); } catch (x) { e = x; } ok(e && re.test(e.message), msg + ' refused (' + (e ? e.message : 'no error') + ')'); ok(norm() === before && s.hist.undoStack.length === steps, msg + ': the part is unchanged'); };
  return { s, ctx, call, fails };
};
const vol = (T) => T.s.regen().stats.volume;
const bb = (T) => T.s.regen().stats.bbox;
const rect = (name = 'r', w = 40, h = 20) => [{ type: 'rect', corner: [0, 0], opposite: [w, h], name }];

section('reading an empty part, the kinds');
{
  const T = fresh();
  const r = await T.call('features_list');
  ok(r.features.length === 0 && r.built === 0, 'features_list on an empty part');
  const k = (await T.call('feature_kinds')).kinds;
  ok(['extrude', 'revolve', 'hole', 'fillet', 'chamfer', 'shell', 'lpattern', 'cpattern', 'mirror', 'plane', 'axis', 'point'].every((t) => k.some((x) => x.type === t)), 'feature_kinds lists the kinds');
  ok(k.find((x) => x.type === 'fillet').exactOnly === true, 'fillet is marked exact-kernel');
  ok((await T.call('bodies_list')).bodies.length === 0, 'no bodies yet');
  ok((await T.call('configs_list')).rows.length === 0, 'no configurations');
}

section('sketch + extrude: volume and bounding box by hand');
{
  const T = fresh();
  const sk = await T.call('sketch_add', { plane: 'front', entities: rect('r'), dimensions: [{ type: 'hdistance', refs: ['r.p1', 'r.p2'], value: 40 }] });
  ok(sk.feature.id === 'f1' && sk.feature.name === 'Sketch1', 'sketch added', sk.feature);
  const ex = await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  ok(ex.feature.state === 'ok', 'extrude builds', ex.feature);
  near(vol(T), 40 * 20 * 10, 1e-9, '40 x 20 x 10 = 8000');
  const b = bb(T);
  ok(b.min.map((v) => Math.round(v)).join() === '0,0,0' && b.max.map((v) => Math.round(v)).join() === '40,20,10', 'bounding box 0..40, 0..20, 0..10', b);
  ok(T.s.hist.undoStack.length === 2, 'two tools, two undo steps', T.s.hist.undoStack.length);
  const bodies = (await T.call('bodies_list')).bodies;
  ok(bodies.length === 1 && Math.abs(bodies[0].volume - 8000) < 1e-6 && Math.abs(bodies[0].centre[0] - 20) < 1e-6, 'bodies_list: one body, volume 8000, centre x 20', bodies[0]);
  const g = await T.call('feature_get', { feature: 'Extrude1' });
  ok(g.inputs.depth === 10 && g.needs[0].id === 'f1' && g.numbers.some((n) => n.key === 'f2.depth'), 'feature_get: inputs, needs, numbers', g);
  const sg = await T.call('sketch_get', { sketch: 'Sketch1' });
  ok(sg.entities.filter((e) => e.type === 'line').length === 4 && sg.dimensions.length === 1 && sg.dimensions[0].value === 40, 'sketch_get: 4 lines, the dimension', sg.dimensions);
  ok((await T.call('sketches_list')).sketches[0].usedBy[0] === 'f2', 'sketches_list: used by the extrude');
  const li = await T.call('features_list', { inputs: true });
  ok(li.features[1].inputs.end === 'blind' && li.features[1].state === 'ok', 'features_list with inputs');
  // both ways (mid) and cut
  await T.call('feature_edit', { feature: 'Extrude1', inputs: { end: 'mid' } });
  near(vol(T), 8000, 1e-9, 'mid-plane extrude keeps the volume');
  ok(Math.abs(bb(T).min[2] + 5) < 1e-6 && Math.abs(bb(T).max[2] - 5) < 1e-6, 'mid-plane: z from -5 to 5', bb(T));
}

section('0.14 MW.549: Extrude and Cut along a line (volume and bounding box by hand, refusals, the file version)');
{
  // a 20 x 20 outline on the top plane; a line of a front-plane sketch leans 30 degrees from the up direction
  const T = fresh(), a30 = 30 * Math.PI / 180;
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'line', from: [0, 0], to: [50 * Math.sin(a30), 50 * Math.cos(a30)], name: 'lean', construction: true }] });
  await T.call('sketch_add', { plane: 'top', entities: [{ type: 'rect', corner: [0, 0], opposite: [20, 20] }] });
  const lineId = T.s.part.features.find((f) => f.name === 'Sketch1').sketch.entities.find((e) => e.type === 'line').id;
  const ex = await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch2', depth: 40, dir: { sketch: 'Sketch1', line: lineId } } });
  ok(ex.feature.state === 'ok', 'an extrude along a line builds', ex.feature);
  near(vol(T), 400 * 40 * Math.cos(a30), 1e-9, 'volume = area x length x cos 30');
  const b1 = bb(T);
  // the mesh holds 32-bit numbers: 1e-5 mm
  ok(Math.abs(b1.max[1] - 40 * Math.cos(a30)) < 1e-4 && Math.abs(b1.max[0] - (20 + 40 * Math.sin(a30))) < 1e-4, 'bounding box: height 40 cos 30, leaning 40 sin 30 across', b1);
  await T.call('feature_edit', { feature: 'Extrude1', inputs: { depthSq: true } });
  near(vol(T), 400 * 40, 1e-9, 'Depth square to the sketch: area x 40');
  ok(Math.abs(bb(T).max[1] - 40) < 1e-4, 'its top is 40 above the sketch', bb(T));
  await T.fails('feature_edit', { feature: 'Extrude1', inputs: { dir: 'x' } }, /sketch plane/, 'a direction in the sketch plane is refused in words');
  await T.fails('feature_edit', { feature: 'Extrude1', inputs: { twist: 20 } }, /twist/, 'with a twist');
  ok(JSON.parse(m.P.toJSON(T.s.part)).version === 46 && m.P.VERSION >= 46, 'the part file says the current version');
}

section('faces and edges: pick by geometry, add a hole, a fillet, a chamfer');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: rect() });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  const faces = (await T.call('faces_list', { facing: [0, 0, 1] })).faces;
  ok(faces.length === 1 && faces[0].type === 'plane' && Math.abs(faces[0].centroid[2] - 10) < 1e-9 && /^F\d+$/.test(faces[0].handle), 'faces_list facing +z: the top face', faces);
  await T.call('sketch_add', { plane: faces[0].handle, entities: [{ type: 'point', at: [20, 10], name: 'c' }] });
  const sk2 = await T.call('sketch_get', { sketch: 'Sketch2' });
  ok(sk2.plane.kind === 'face' && sk2.plane.face === 'end', 'a sketch on the top face holds a stable face reference', sk2.plane);
  const h = await T.call('feature_add', { kind: 'hole', inputs: { sketch: 'Sketch2', d: 6, through: true } });
  ok(h.feature.state === 'ok', 'hole builds');
  near(vol(T), 8000 - Math.PI * 9 * 10, 0.006, 'plate minus a 6 mm through hole');
  const edges = (await T.call('edges_list', { type: 'line', face: 'f2.side:l3' })).edges;   // bottom side face, its straight edges
  ok(edges.length === 4, 'edges_list: four straight edges round the front face', edges.length);
  const vert = (await T.call('edges_list', { type: 'line' })).edges.filter((e) => e.direction && Math.abs(Math.abs(e.direction[2]) - 1) < 1e-9 && e.midpoint[0] < 1 && e.midpoint[1] < 1);
  ok(vert.length === 1 && Math.abs(vert[0].length - 10) < 1e-9, 'edges_list: the vertical edge at the origin corner, length 10', vert.length);
  const v0 = vol(T);
  const f = await T.call('feature_add', { kind: 'fillet', inputs: { edges: [vert[0].handle], r: 2 } });
  ok(f.feature.state === 'ok', 'fillet builds (mesh kernel, approximate)', f.feature);
  near(vol(T), v0 - (1 - Math.PI / 4) * 4 * 10, 0.003, 'a 2 mm round on a 10 mm edge removes (1 - pi/4) r^2 L');
  const e2 = (await T.call('edges_list', { type: 'line' })).edges.filter((e) => e.direction && Math.abs(Math.abs(e.direction[2]) - 1) < 1e-9 && e.midpoint[0] > 39 && e.midpoint[1] > 19);
  const v1 = vol(T);
  const c = await T.call('feature_add', { kind: 'chamfer', inputs: { edges: [e2[0].ref], d: 3 } });
  ok(c.feature.state === 'ok', 'chamfer builds', c.feature);
  near(vol(T), v1 - 0.5 * 9 * 10, 1e-6, 'a 3 mm chamfer on a 10 mm edge removes d^2 L / 2');
  // survives a rebuild: change the depth, the stored refs still find their faces and edges
  await T.call('feature_edit', { feature: 'Extrude1', inputs: { depth: 15 } });
  ok(T.s.regen().results.get(T.s.part.features.find((x) => x.type === 'fillet').id).status === 'ok' && T.s.regen().results.get(T.s.part.features.find((x) => x.type === 'chamfer').id).status === 'ok', 'fillet and chamfer follow a change of the depth (the refs are re-found)');
  ok((await T.call('features_list')).features.every((x) => x.state === 'ok'), 'every feature is still ok after the depth change');
}

section('MW.1032: faces and edges found by a rule, one pick');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: rect('r', 60, 40) });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 20 } });   // 60 wide, 40 up (y), 20 deep
  const top0 = await T.call('faces_list', { where: 'top' });
  ok(top0.faces.length === 1 && top0.count === 1, 'where top: one face, count 1', top0);
  await T.call('sketch_add', { plane: top0.faces[0].ref, entities: [{ type: 'point', at: [30, -10], name: 'c' }] });
  await T.call('feature_add', { kind: 'hole', inputs: { sketch: 'Sketch2', d: 10, through: true } });
  const holeName = T.s.part.features.find((x) => x.type === 'hole').name;
  const holeId = T.s.part.features.find((x) => x.type === 'hole').id;
  const rim = await T.call('edges_list', { where: 'round and of top' });
  ok(rim.edges.length === 1 && rim.edges[0].type === 'circle' && rim.count === 1, 'round and of top: the hole rim only', rim.edges.map((e) => e.type));
  const sideOne = async (w) => { const st = T.s.hist.undoStack.length; let e = null; try { await T.call('faces_list', { where: w, one: true }); } catch (x) { e = x; } return { e, same: T.s.hist.undoStack.length === st }; };
  let r = await sideOne('flat and sides');
  ok(r.e && /^4 faces match; give a narrower rule: /.test(r.e.message) && (r.e.message.match(/F\d+ /g) || []).length === 4 && r.same, 'flat and sides, one: refused with four candidates', r.e && r.e.message);
  r = await sideOne('flat and sides and largest');
  ok(r.e && /^2 faces match/.test(r.e.message), 'and largest: the two long sides, still refused', r.e && r.e.message);
  const px = await T.call('faces_list', { where: 'facing +x', one: true });
  ok(px.face && px.face.handle === px.faces[0].handle && px.faces.length === 1, 'facing +x, one: returned as face');
  r = await sideOne('facing +q'); ok(r.e && r.e.message.length > 0, 'a bad rule is refused', r.e && r.e.message);
  let e0 = null; try { await T.call('faces_list', { where: 'top and not top', one: true }); } catch (x) { e0 = x; }
  ok(e0 && /^Nothing matches \(where "top and not top"\)/.test(e0.message), 'none: nothing matches names the filter', e0 && e0.message);
  const fh = await T.call('faces_list', { feature: holeName });
  ok(fh.faces.length === 1 && fh.faces[0].type === 'cylinder' && fh.count === 1, 'feature: the hole wall only', fh.faces.map((f) => f.name));
  const fid = await T.call('faces_list', { feature: holeId });
  ok(fid.faces.length === 1, 'feature by id');
  const eh = await T.call('edges_list', { feature: holeName });
  ok(eh.edges.length === 2 && eh.edges.every((e) => e.type === 'circle'), 'edges of the hole: its two rims', eh.edges.length);
  // a fillet on one top edge, then beside top
  const te = (await T.call('edges_list', { where: 'straight and of top and parallel x' })).edges;
  ok(te.length === 2, 'two straight top edges parallel to x', te.length);
  await T.call('feature_add', { kind: 'fillet', inputs: { edges: [te[0].handle], r: 3 } });
  const bs = await T.call('faces_list', { where: 'beside top and round' });
  ok(bs.faces.length === 2 && bs.faces.every((f) => f.type === 'cylinder'), 'beside top and round: the fillet face and the hole wall', bs.faces.map((f) => f.type));
  const bt = await T.call('faces_list', { where: 'beside top' });
  const topH = (await T.call('faces_list', { where: 'top' })).faces[0].handle;
  ok(bt.faces.length >= 2 && !bt.faces.some((f) => f.handle === topH), 'beside top leaves the top face out');
  await T.fails('faces_list', { where: 'tpo' }, /tpo/i, 'unknown rule word');
  await T.fails('faces_list', { feature: 'Nope' }, /Nope/, 'unknown feature');
  await T.fails('faces_list', { where: 'x'.repeat(400) }, /schema|at most 300 characters/, 'a rule over 300 characters');
  ok((await T.call('faces_list', { type: 'plane', facing: [0, 1, 0] })).count === undefined, 'the old call has no count');
  ok((await T.call('edges_list', { face: 'f2.end' })).edges !== undefined, 'the old edges call answers');
}

section('shell, patterns, mirror');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: rect() });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  const top = (await T.call('faces_list', { facing: [0, 0, 1] })).faces[0];
  const sh = await T.call('feature_add', { kind: 'shell', inputs: { faces: [top.handle], t: 2 } });
  ok(sh.feature.state === 'ok', 'shell builds', sh.feature);
  near(vol(T), 8000 - 36 * 16 * 8, 1e-6, 'open box 40 x 20 x 10, 2 mm walls: 8000 - 36*16*8 = 3392');
}
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'circle', center: [5, 5], radius: 3, name: 'c' }] });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  const v1 = vol(T);
  near(v1, Math.PI * 9 * 10, 0.006, 'a pin: pi r^2 h');
  await T.call('feature_add', { kind: 'lpattern', inputs: { seeds: ['Extrude1'], dir: 'x', count: 3, spacing: 20 } });
  near(vol(T), 3 * v1, 1e-6, 'linear pattern of 3 separate pins');
  ok((await T.call('bodies_list')).bodies.length === 3, 'three bodies');
  await T.call('feature_add', { kind: 'mirror', inputs: { seeds: 'body', plane: 'right' } });
  near(vol(T), 6 * v1, 1e-6, 'mirror across the x = 0 plane doubles it (pins at x 5, 25, 45)');
  ok(bb(T).min[0] < -4.9, 'mirrored bodies on the other side', bb(T));
}
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'circle', center: [20, 0], radius: 2, name: 'c' }] });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 5 } });
  const v1 = vol(T);
  const cp = await T.call('feature_add', { kind: 'cpattern', inputs: { seeds: ['Extrude1'], axis: 'z', count: 4, angle: 360 } });
  ok(cp.feature.state === 'ok', 'circular pattern builds', cp.feature);
  near(vol(T), 4 * v1, 1e-6, 'four pins round the z axis');
}

section('revolve, reference geometry, other kinds');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'rect', corner: [0, 0], opposite: [10, 5] }, { type: 'line', from: [0, 0], to: [0, 5], construction: true, name: 'ax' }] });
  const sk = await T.call('sketch_get', { sketch: 'Sketch1' });
  const axis = sk.entities.find((e) => e.type === 'line' && e.construction).id;
  const rv = await T.call('feature_add', { kind: 'revolve', inputs: { sketch: 'Sketch1', angle: 360, axis } });
  ok(rv.feature.state === 'ok', 'revolve builds', rv.feature);
  near(vol(T), Math.PI * 100 * 5, 0.006, 'revolve a 10 x 5 rectangle about its edge: pi r^2 h = 1570.8');
  ok(Math.abs(bb(T).max[0] - 10) < 0.05 || Math.abs(bb(T).max[1] - 10) < 0.05, 'radius 10 in the revolved bounding box', bb(T));
  const v0 = vol(T);
  const pl = await T.call('feature_add', { kind: 'plane', inputs: { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 25 }, name: 'Mid' });
  ok(pl.feature.state === 'ok' && pl.feature.name === 'Mid', 'a reference plane', pl.feature);
  const ax = await T.call('feature_add', { kind: 'axis', inputs: {} });
  const pt = await T.call('feature_add', { kind: 'point', inputs: { mode: 'xyz', p: [1, 2, 3] } });
  ok(ax.feature.state === 'ok' && pt.feature.state === 'ok', 'a reference axis and point build');
  near(vol(T), v0, 1e-12, 'reference geometry does not change the solid');
  const sk2 = await T.call('sketch_add', { plane: 'Mid', entities: [{ type: 'circle', center: [0, 0], radius: 1 }] });
  ok(sk2.feature.id && T.s.part.features.find((f) => f.id === sk2.feature.id).plane.kind === 'ref', 'a sketch on a plane feature');
}
{
  // the kinds only the exact kernel builds, and the rest: accepted into the history, reported failing by the mesh kernel
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: rect() });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  const top = (await T.call('faces_list', { facing: [0, 0, 1] })).faces[0];
  const d = await T.call('feature_add', { kind: 'draft', inputs: { faces: [top.handle], angle: 3 } });
  ok(d.feature.state === 'ok' || d.failing.length > 0, 'a draft is added; the mesh kernel builds it approximately or says why not', d.feature);
  const kinds = (await T.call('feature_kinds')).kinds.map((k) => k.type);
  for (const t of ['sweep', 'loft', 'combine', 'movebody', 'scalebody', 'pathpattern', 'sheetbase', 'rib', 'thread', 'member', 'generated', 'import', 'addonfeature']) ok(kinds.includes(t), 'kind listed: ' + t);
  // every kind's starting inputs are refused or accepted by the reader, never silently
  let accepted = [], refused = [];
  for (const t of kinds.filter((k) => k !== 'sketch')) {
    const U = fresh();
    try { await U.call('feature_add', { kind: t, inputs: {}, allow_failure: true }); accepted.push(t); } catch (e) { refused.push(t); }
  }
  ok(accepted.includes('plane') && accepted.includes('axis') && accepted.includes('point'), 'reference kinds need no other feature', accepted);
  console.log('  kinds added with no inputs: ' + accepted.join(', ') + '\n  kinds that need inputs first (the reader said so): ' + refused.join(', '));
}

section('kinds the mesh kernel cannot build: accepted into the history, the failure said in words');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'circle', center: [0, 0], radius: 5 }] });
  await T.call('sketch_add', { plane: 'top', entities: [{ type: 'line', from: [0, 0], to: [0, 50] }] });
  await T.call('sketch_add', { plane: 'top', entities: [{ type: 'rect', corner: [-5, -5], opposite: [5, 5] }] });
  const sw = await T.call('feature_add', { kind: 'sweep', inputs: { sketch: 'Sketch1', path: [{ sketch: 'Sketch2' }] }, allow_failure: true });
  ok(sw.feature.state === 'skipped' && /Exact Solids/.test(sw.feature.message), 'sweep: kept in the history, "needs Exact Solids" on the mesh kernel', sw.feature);
  const lf = await T.call('feature_add', { kind: 'loft', inputs: { sections: [{ sketch: 'Sketch1' }, { sketch: 'Sketch3' }] }, allow_failure: true });
  ok(lf.feature.state === 'skipped' && /Exact Solids/.test(lf.feature.message), 'loft: the same', lf.feature);
  await T.fails('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 5, op: 'new' } }, /exact kernel/, 'a new-body extrude without allow_failure');
  const cb = await T.call('feature_add', { kind: 'combine', inputs: {}, allow_failure: true });
  ok(cb.feature.state === 'skipped', 'combine: kept, not built here', cb.feature);
  const sb = await T.call('feature_add', { kind: 'sheetbase', inputs: { sketch: 'Sketch3' }, allow_failure: true });
  ok(sb.feature.state === 'ok', 'a sheet metal base flange builds on the mesh kernel', sb.feature);
}

section('edit, rename, suppress, reorder, delete, rollback');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: rect() });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  await T.call('sketch_add', { plane: 'f2.end', entities: [{ type: 'point', at: [10, 10] }] });
  await T.call('feature_add', { kind: 'hole', inputs: { sketch: 'Sketch2', d: 6, through: true }, name: 'Bolt hole' });
  const withHole = vol(T);
  await T.call('feature_edit', { feature: 'Extrude1', inputs: { depth: 20 } });
  ok(Math.abs(vol(T) - (16000 - Math.PI * 9 * 20)) / 16000 < 0.006, 'edit: depth 20 doubles the plate', vol(T));
  await T.call('feature_edit', { feature: 'Extrude1', inputs: { depth: 10 } });
  near(vol(T), withHole, 1e-9, 'edit back');
  await T.fails('feature_edit', { feature: 'Extrude1', inputs: { depth: -3 } }, /depth/i, 'a negative depth');
  await T.fails('feature_edit', { feature: 'Extrude1', inputs: { colour: 'red' } }, /not an input/i, 'an unknown input');
  const rn = await T.call('feature_rename', { feature: 'f2', name: 'Plate' });
  ok(rn.feature.name === 'Plate' && rn.feature.was === 'Extrude1', 'rename');
  await T.fails('feature_rename', { feature: 'Plate', name: 'Bolt hole' }, /already named/, 'a name in use');
  await T.call('feature_suppress', { feature: 'Bolt hole' });
  near(vol(T), 8000, 1e-9, 'suppress the hole: mass of the full plate (volume 8000)');
  const st = (await T.call('features_list')).features.find((f) => f.name === 'Bolt hole');
  ok(st.suppressed && st.state === 'suppressed', 'state says suppressed', st);
  await T.call('feature_suppress', { feature: 'Bolt hole', suppressed: false });
  near(vol(T), withHole, 1e-9, 'unsuppress');
  await T.fails('feature_suppress', { feature: 'Sketch1' }, /Nothing was changed/, 'suppressing a sketch the extrude needs');
  const ok2 = await T.call('feature_suppress', { feature: 'Sketch1', allow_failure: true });
  ok(ok2.failing.length >= 1, 'allow_failure keeps it and lists the failing features', ok2.failing);
  await T.call('feature_suppress', { feature: 'Sketch1', suppressed: false });
  // reorder
  await T.fails('feature_move', { feature: 'Plate', to: 0 }, /uses|Sketch1/i, 'moving the extrude before its sketch');
  await T.fails('feature_move', { feature: 'Plate', to: 99 }, /./, 'moving past the end');
  await T.fails('feature_move', { feature: 'Sketch2', after: 'Plate' }, /already there/, 'moving a feature to where it is');
  await T.call('sketch_add', { plane: 'top', entities: [{ type: 'circle', center: [0, 0], radius: 2 }] });
  const mv = await T.call('feature_move', { feature: 'Sketch3', to: 0 });
  ok(mv.feature.index === 0 && T.s.part.features[0].name === 'Sketch3', 'reorder: an independent sketch moved to the front', mv.feature);
  // delete
  await T.fails('feature_delete', { feature: 'Sketch1' }, /needed by/, 'delete without cascade');
  const before = T.s.part.features.length;
  const del = await T.call('feature_delete', { feature: 'Bolt hole' });
  ok(del.deleted.length === 1 && T.s.part.features.length === before - 1, 'delete a feature nothing needs');
  const dc = await T.call('feature_delete', { feature: 'Sketch1', cascade: true });
  ok(dc.deleted.length === 3 && T.s.part.features.length === 1 && T.s.part.features[0].name === 'Sketch3', 'cascade removes the sketch, the extrude and what hangs on it', dc.deleted);
  // rollback
  const U = fresh();
  await U.call('sketch_add', { plane: 'front', entities: rect() });
  await U.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 }, name: 'Base' });
  await U.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 30, op: 'add' }, name: 'Tall' });
  near(vol(U), 40 * 20 * 30, 1e-9, 'two extrudes: the taller wins');
  const rb = await U.call('history_rollback', { to: 'Base' });
  ok(rb.built === 2 && rb.of === 3, 'rolled back to Base', rb);
  near(vol(U), 8000, 1e-9, 'rolled back: only the base is built');
  ok((await U.call('features_list')).features[2].state === 'rolled back', 'the later feature says rolled back');
  await U.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 2, end: 'blind', op: 'cut' }, name: 'Cut' });
  ok(U.s.part.features[2].name === 'Cut', 'a feature added while rolled back goes at the bar', U.s.part.features.map((f) => f.name));
  await U.call('history_rollback', { to: null });
  ok((await U.call('features_list')).built === 4, 'rolled forward: all four built');
}

section('parameters, equations, configurations');
{
  const T = fresh();
  await T.call('param_add', { name: 'width', value: 40 });
  await T.call('param_add', { name: 'depth', value: 20 });
  await T.call('param_add', { name: 'thick', value: '5' });
  await T.fails('param_add', { name: 'width', value: 1 }, /already/, 'a parameter that exists');
  await T.fails('param_add', { name: '2bad name', value: 1 }, /./, 'a bad parameter name');
  await T.call('sketch_add', { plane: 'front', entities: rect('r', 10, 10), dimensions: [{ type: 'hdistance', refs: ['r.p1', 'r.p2'], equation: 'width' }, { type: 'vdistance', refs: ['r.p1', 'r.p4'], equation: 'depth' }] });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1' }, equations: { depth: 'thick' } });
  near(vol(T), 40 * 20 * 5, 1e-9, 'a plate from three parameters: 40 x 20 x 5 = 4000');
  const pl = await T.call('params_list');
  ok(pl.numbers.some((n) => n.key === 'f2.depth' && n.driven === 'thick'), 'params_list shows the driven depth', pl.numbers);
  const v = await T.call('param_set', { name: 'width', value: 60 });
  near(vol(T), 60 * 20 * 5, 1e-9, 'param_set width 60: the sketch follows, 6000');
  await T.call('param_set', { name: 'thick', value: 'width / 10' });
  near(vol(T), 60 * 20 * 6, 1e-9, 'an expression: thick = width / 10 = 6, volume 7200');
  await T.fails('param_delete', { name: 'width' }, /used|uses/i, 'deleting a parameter in use');
  await T.call('param_rename', { name: 'width', new_name: 'w' });
  ok(T.s.part.params.vars.some((x) => x.name === 'w') && T.s.part.params.links.some((l) => l.expr === 'w'), 'rename carries the equations');
  await T.call('param_link', { name: 'Extrude1.depth', expr: null });
  ok(!T.s.part.params.links.some((l) => l.target === 'f2.depth'), 'equation removed');
  await T.call('param_link', { name: 'Extrude1.depth', expr: 'thick * 2' });
  near(vol(T), 60 * 20 * 12, 1e-9, 'depth = thick * 2');
  await T.call('param_delete', { name: 'depth' }).catch(() => {});
  // configurations
  await T.call('param_set', { name: 'thick', value: 4 });
  const c1 = await T.call('config_save', { name: 'thin' });
  await T.call('param_set', { name: 'thick', value: 8 });
  await T.call('config_save', { name: 'thick', values: { thick: 8 } });
  const cl = await T.call('configs_list');
  ok(cl.rows.length === 2 && cl.active === 'thick' && cl.rows.find((r) => r.name === 'thin').values.thick === 4, 'two configurations', cl);
  await T.call('config_switch', { name: 'thin' });
  near(vol(T), 60 * 20 * 8, 1e-9, 'switch to thin: thick 4, depth 8, volume 9600');
  await T.fails('config_switch', { name: 'nope' }, /no configuration/, 'an unknown configuration');
  await T.call('config_save', { name: 'noplate', off: ['Extrude1'] });
  await T.call('config_switch', { name: 'noplate' });
  ok(T.s.part.features.find((f) => f.name === 'Extrude1').suppressed === true, 'a configuration can turn a feature off');
  await T.call('config_switch', { name: 'thin' });
  ok(!T.s.part.features.find((f) => f.name === 'Extrude1').suppressed, 'and the next one turns it on again');
  await T.call('config_delete', { name: 'noplate' });
  ok((await T.call('configs_list')).rows.length === 2, 'configuration deleted');
}

section('a failing feature leaves the part unchanged; schema refusals; one implementation for the headless');
{
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'line', from: [0, 0], to: [10, 0] }] });
  await T.fails('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } }, /Nothing was changed/, 'an extrude of an open profile');
  ok(T.s.hist.undoStack.length === 1, 'no stray undo step is left (the failed add was taken back)');
  ok(T.s.hist.redoStack.length === 0, 'and nothing to redo');
  await T.fails('sketch_add', { plane: 'front', entities: [{ type: 'line', from: [0, 0], to: [10, 0], name: 'a' }, { type: 'line', from: [0, 0], to: [0, 10], name: 'b' }], constraints: [{ type: 'parallel', refs: ['a', 'b'] }, { type: 'perpendicular', refs: ['a', 'b'] }] }, /solved|conflict/i, 'a sketch with conflicting relations');
  await T.fails('sketch_add', { plane: 'front', entities: [{ type: 'line', from: [0, 0], to: [10, 0], name: 'a' }], dimensions: [{ type: 'distance', refs: ['zzz'], value: 5 }] }, /not an entity/, 'a dimension on an unknown name');
  await T.fails('feature_add', { kind: 'extrude', inputs: { sketch: 'Nope', depth: 3 } }, /no feature/i, 'an unknown sketch');
  await T.fails('feature_add', { kind: 'hole', inputs: { sketch: 'Sketch1', d: 6 } }, /./, 'a hole in a sketch without points still builds or says why');
  const bad = [['feature_add', { kind: 'cube' }], ['feature_add', {}], ['feature_move', { feature: 'x', to: -1 }], ['feature_suppress', { feature: 'x', suppressed: 'yes' }], ['param_add', { name: 'a' }], ['sketch_add', { plane: 'front', entities: [{ type: 'blob' }] }], ['feature_delete', { feature: 'x', extra: 1 }]];
  for (const [n, a] of HAS_SCHEMA ? bad : []) { const d = FE.TOOL_DEFS.find((x) => x.name === n); ok(checkSchema(d.inputSchema, a).length > 0, 'schema refuses ' + n + ' ' + JSON.stringify(a)); }
  // headless tools: the same defs are registered, with the same names
  const { createRequire } = await import('node:module');
  void createRequire;
  const names = FE.TOOL_DEFS.map((d) => d.name);
  ok(new Set(names).size === names.length && names.length >= 25, 'unique tool names, ' + names.length + ' tools');
  const groups = FE.TOOL_DEFS.reduce((o, d) => ((o[d.group] = (o[d.group] || 0) + 1), o), {});
  console.log('  tools: ' + JSON.stringify(groups));
  // an assistant-style call and a script call go through the same exec: same result for the same call
  const A = fresh(), B = fresh();
  const r1 = await A.call('sketch_add', { plane: 'front', entities: rect() }), r2 = await B.call('sketch_add', { plane: 'front', entities: rect() });
  ok(JSON.stringify(r1) === JSON.stringify(r2), 'the same call gives the same result');
}

section('0.14 MW.251: the notes on the part as tools (note-tools.js)');
{
  const NT = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/note-tools.js')).href);
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: rect() });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
  const ctx = { ...T.ctx, change: (label, fn) => { T.s.hist.push(T.s.part, label); return fn(); } };
  const note = async (name, a = {}, client = 'helper') => { const d = NT.NOTE_TOOL_DEFS.find((x) => x.name === name); const p = checkSchema(d.inputSchema, a); if (p.length) throw new Error('schema: ' + p.join(' ')); return d.exec(ctx, a, client); };
  ok(NT.NOTE_TOOL_DEFS.map((d) => d.name + ':' + d.group).join() === 'notes_list:read,note_add:edit,note_reply:edit,note_done:edit,note_update:edit,note_remove:edit' && NT.NOTE_TOOL_DEFS.every((d) => d.untrusted), 'six tools, each marked as carrying text from the file');
  ok((await note('notes_list')).notes.length === 0, 'no notes yet');
  const top = (await T.call('faces_list', { facing: [0, 0, 1] })).faces[0];
  const steps = T.s.hist.undoStack.length, vol0 = vol(T);
  const added = await note('note_add', { text: 'make this an M6 thread', face: top.handle, for_assistant: true });
  ok(added.note.number === 1 && added.note.by === 'helper' && added.note.on.name === top.name && added.note.for_assistant && added.undo === 'Assistant: add note', 'note_add by handle: numbered, signed, on the face by name', added.note);
  ok(T.s.hist.undoStack.length === steps + 1 && vol(T) === vol0, 'one undo step, the solid unchanged');
  ok((await note('note_add', { text: 'by name', face: top.name })).note.on.name === top.name, 'note_add by face name');
  ok((await note('note_add', { text: 'by ref', face: top.ref })).note.number === 3, 'note_add by the ref of faces_list');
  const edge = (await T.call('edges_list')).edges[0];
  ok((await note('note_add', { text: 'e', edge: edge.handle })).note.on.kind === 'edge' && (await note('note_add', { text: 'e2', edge: edge.ref })).note.on.kind === 'edge', 'note_add on an edge, by handle and by { faces, at }');
  const pt = await note('note_add', { text: 'corner', point: edge.from });
  ok(pt.note.on.kind === 'point' && pt.note.at.every((v, i) => Math.abs(v - edge.from[i]) < 1e-6), 'note_add on a corner', pt.note);
  const refused = async (name, a, re, msg) => { const before = JSON.stringify(T.s.part), n = T.s.hist.undoStack.length; let e = null; try { await note(name, a); } catch (x) { e = x; } ok(e && re.test(e.message) && JSON.stringify(T.s.part) === before && T.s.hist.undoStack.length === n, msg + ' (' + (e && e.message) + ')'); };
  await refused('note_add', { text: 'x' }, /exactly one/, 'nothing to pin to: refused, no step');
  await refused('note_add', { text: 'x', face: 'f9.end' }, /no such face/, 'a face that is not there: refused');
  await refused('note_add', { text: '   ', face: top.handle }, /needs some text/, 'blank text: refused');
  await refused('note_reply', { id: 99, text: 'x' }, /no note/, 'a note that is not there');
  const rep = await note('note_reply', { id: '1', text: 'Threaded it M6.' });
  ok(rep.note.replies.length === 1 && rep.note.replies[0].by === 'helper' && !rep.note.done, 'note_reply: signed answer under note 1, still open', rep.note);
  ok((await note('note_done', { id: 'n1' })).note.done === true, 'note_done');
  const open = await note('notes_list', { filter: 'open', for_assistant: true });
  const all = await note('notes_list', { for_assistant: true });
  ok(open.notes.length === 0 && all.notes.length === 1 && all.notes[0].done && all.notes[0].replies.length === 1 && all.counts.all === 6, 'filters: open and for the assistant', all);
  const page = await note('notes_list', { limit: 4 });
  ok(page.notes.length === 4 && page.next_offset === 4 && page.matching === 6, 'limit and next_offset');
  ok((await note('note_done', { id: 1, done: false })).note.done === false, 'opened again');
  T.s.undo(1);
  ok(T.s.part.notes[0].done === true, 'undo: done again');
  T.s.undo(1);
  ok(!T.s.part.notes[0].done && T.s.part.notes[0].replies.length === 1, 'undo: open, answer kept');
  T.s.undo(1);
  ok(!T.s.part.notes[0].replies, 'undo: answer gone');
  // 0.14 MW.65 lane 2: note_update, note_remove, near
  const near = await note('note_add', { text: 'near the top', near: [3, 4, 25] });
  ok(near.note.number === 7 && near.note.on.kind === 'face' && near.note.on.name === top.name && near.note.at[2] === 10, 'note_add near [x,y,z]: snapped to the nearest face (the top)', near.note);
  const upd = await note('note_update', { id: 7, text: 'rewritten' });
  ok(upd.note.text === 'rewritten' && upd.note.number === 7 && upd.undo === 'Assistant: edit note 7', 'note_update: text changed, number kept');
  await refused('note_update', { id: 7, text: '  ' }, /needs some text/, 'note_update with blank text: refused');
  const gone = await note('note_remove', { id: 'n7' });
  ok(gone.removed.number === 7 && (await note('notes_list')).notes.length === 6, 'note_remove: gone, the others keep their numbers');
  T.s.undo(1);
  ok(T.s.part.notes.length === 7 && T.s.part.notes[6].text === 'rewritten', 'undo brings the note back');
  T.s.undo(1); T.s.undo(1);
  ok(T.s.part.notes.length === 6, 'undo: update, add gone');
  await T.call('feature_suppress', { feature: 'Extrude1', allow_failure: true });
  const stored = JSON.stringify(T.s.part.notes);
  const lost = await note('notes_list', { filter: 'lost' });
  ok(JSON.stringify(T.s.part.notes) === stored, 'notes_list changes nothing');
  ok(lost.notes.length === 0 || lost.notes.every((n) => n.lost), 'lost notes are listed as lost', lost.counts);
  ok((await note('notes_list')).notes.length === 6, 'a part with no solid still lists its notes');
}

section('0.14 MW.538: assembly states keep colors (asm-states.js)');
{
  const dev = (f) => import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/' + f)).href);
  const ST = await dev('asm-states.js'), AS = await dev('assembly.js');
  const I = (id, color) => ({ id, part: 'p1', name: id, place: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1], ...(color ? { color } : {}) });
  const asm = { seq: 1, instances: [I('i1', '#ff0000'), I('i2'), I('i3')], joints: [], parts: {} };
  const A = ST.captureState(asm, 'A');
  ok(A.colors === true && A.parts.i1.color === '#ff0000' && !('color' in A.parts.i2), 'capture: color kept, absence kept');
  asm.instances[0].color = '#0000ff'; asm.instances[1].color = '#00ff00';
  const B = ST.captureState(asm, 'B');
  ok(!ST.stateMatches(asm, A.id) && ST.stateMatches(asm, B.id), 'match follows colors');
  const a1 = ST.applyState(asm, A.id);
  ok(asm.instances[0].color === '#ff0000' && asm.instances[1].color === undefined && a1.colored === 2 && ST.stateMatches(asm, A.id), 'apply A: colors back, colored=2', a1);
  ST.applyState(asm, B.id);
  ok(asm.instances[0].color === '#0000ff' && asm.instances[1].color === '#00ff00', 'apply B');
  ST.setKeepColors(asm, B.id, false);
  ok(B.colors === undefined && !('color' in B.parts.i1), 'untick: nothing stored');
  asm.instances[0].color = '#123456';
  const b2 = ST.applyState(asm, B.id);
  ok(asm.instances[0].color === '#123456' && b2.colored === 0 && ST.stateMatches(asm, B.id), 'unticked: colors untouched, still matches', b2);
  asm.instances.push(I('i4', '#abcdef'));
  ST.applyState(asm, A.id);
  ok(asm.instances[3].color === '#abcdef', 'a part added later keeps its color');
  const raw = JSON.parse(JSON.stringify([A, { ...B, parts: { i1: { ...B.parts.i1, color: '#00ff00' } } }, { ...A, id: 'q9', name: 'bad', parts: { i1: { ...A.parts.i1, color: 'red' } } }]));
  const rd = ST.readStates(raw, new Set(['i1','i2','i3']), new Set(), (id) => id);
  ok(rd[0].colors === true && rd[0].parts.i1.color === '#ff0000' && !('color' in rd[1].parts.i1) && rd[2].parts.i1.color === undefined, 'read: kept only with the tick and a #rrggbb', rd);
  asm.states = rd;
  ok(AS.fileVersion({ ...asm, joints: [], parts: {} }) === 17 && AS.VERSION >= 17, 'a state with colors is file version 17');
  const old = { seq: 1, instances: [I('i1', '#ff0000')], joints: [], parts: {}, states: [{ id: 'q1', name: 'old', parts: { i1: { place: I('i1').place } }, joints: {} }] };
  old.instances[0].color = '#00ff00';
  ST.applyState(old, 'q1');
  ok(old.instances[0].color === '#00ff00' && ST.stateMatches(old, 'q1') && AS.fileVersion(old) === 10, 'a state without color data changes no color, version 10');
}

section('0.14 MW.253: measure, assembly_describe, assembly_clashes (look-tools.js)');
{
  const dev = (f) => import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/' + f)).href);
  const LK = await dev('look-tools.js'), AS = await dev('assembly.js'), ST = await dev('asm-states.js');
  const { modelOnly } = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/scripts/ai-model-only.js')).href);
  const T = fresh();
  await T.call('sketch_add', { plane: 'front', entities: [{ type: 'rect', corner: [-20, -20], opposite: [20, 20] }] });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 40 } });
  const def = LK.LOOK_TOOL_DEFS[0];
  ok(def.name === 'measure' && def.group === 'read' && def.untrusted === true && m.A.LOOK_TOOLS[0] === def, 'measure: a read tool, one definition for the window and the headless core');
  const measure = async (a) => { const p = checkSchema(def.inputSchema, a); if (p.length) throw new Error('schema: ' + p.join(' ')); return def.exec(T.ctx, a); };
  const steps = T.s.hist.undoStack.length, was = JSON.stringify(T.s.part);
  const face = async (facing) => (await T.call('faces_list', { facing })).faces[0];
  const [px, nx, py] = [await face([1, 0, 0]), await face([-1, 0, 0]), await face([0, 1, 0])];
  const across = await measure({ a: px.handle, b: nx.handle });
  ok(across.between.distance === 40 && across.between.planeGap === 40 && across.between.angle === 180, 'opposite faces of the 40 mm block: 40 apart', across.between);
  ok((await measure({ a: px.name, b: py.ref })).between.angle === 90, 'faces at a right angle: 90 degrees (by name and by ref)');
  const one = await measure({ a: px.handle });
  ok(one.a.area === 1600 && one.a.box.size.join() === '0,40,40' && !one.between, 'one face: area and box', one.a);
  const edges = (await T.call('edges_list')).edges;
  const find = (axis, at) => edges.find((e) => e.direction && Math.abs(e.direction[axis]) === 1 && at.every((v, k) => v === null || Math.abs(e.midpoint[k] - v) < 1e-9));
  const ex = find(0, [null, -20, 0]), ey = find(1, [-20, null, 40]);
  const skew = await measure({ a: ex.handle, b: ey.ref });
  ok(skew.between.distance === 40 && skew.between.angle === 90, 'two skew edges: 40 apart at 90 degrees', skew.between);
  ok((await measure({ a: ex.handle })).a.length === 40, 'one edge: its length');
  ok((await measure({ a: [0, 0, 0], b: [3, 4, 0] })).between.distance === 5, 'two points');
  ok((await measure({ a: [0, 0, 100], b: px.handle })).between.distance === Number(Math.hypot(20, 60).toFixed(4)), 'a point to a face: the nearest point');
  ok(JSON.stringify(T.s.part) === was && T.s.hist.undoStack.length === steps, 'measure makes no undo step and changes nothing');
  const fails = async (a, re, what) => { let e = null; try { await measure(a); } catch (x) { e = x; } ok(e && re.test(e.message), what + ' refused (' + (e ? e.message : 'no error') + ')'); };
  await fails({ a: 'F99' }, /no such face or edge/, 'a handle that is not there');
  await fails({ a: 'nonsense' }, /no such face or edge/, 'a wrong name');
  await fails({ a: [1, 2] }, /point is \[x, y, z\]/, 'a two-number point');
  await fails({ a: { size: 1 } }, /A face: a handle/, 'an object that is no ref');
  await T.call('sketch_add', { plane: (await face([0, 0, 1])).handle, entities: [{ type: 'circle', center: [0, 0], radius: 6 }] });
  await T.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch2', op: 'cut', end: 'through' } });
  const holes = (await T.call('faces_list', { type: 'cylinder' })).faces;
  ok(holes.length > 0, 'the block has a hole face', holes);
  if (holes.length) { const h = (await measure({ a: holes[0].handle })).a; ok(h.radius === 6 && h.diameter === 12, 'one hole face: its radius', h); }

  const regen = () => m.K.regenerate(part, m.man);
  const part = m.P.newPart('Block');
  { const s = new PartSession(part, m), c = { ...T.ctx, part: () => s.part, regen: () => s.regen(), commit: (l, fn) => { s.hist.push(s.part, l); return fn(); } };
    for (const [name, a] of [['sketch_add', { plane: 'front', entities: [{ type: 'rect', corner: [-20, -20], opposite: [20, 20] }] }], ['feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 40 } }]]) await FE.TOOL_DEFS.find((d) => d.name === name).exec(c, a); }
  const asm = AS.newAssembly('Pair');
  const a = AS.insertPart(asm, part), b = AS.insertPart(asm, part, { pid: a.part });
  const front = { kind: 'base', name: 'front' };
  const j = AS.addJoint(asm, 'revolute', { inst: a.id, plane: front }, { inst: b.id, plane: front });
  const builds = new Map([[a.part, regen()]]);
  const at = (offset) => { j.offset = offset; return AS.placeAll(asm, builds); };
  let place = at(0);
  ST.captureState(asm, 'Closed');
  const stored = AS.toJSON(asm);
  const d = LK.describeAssembly(asm, place);
  ok(d.counts.parts === 2 && d.parts.length === 2 && d.definitions[0].count === 2 && d.definitions[0].from === 'embedded in this assembly', 'assembly_describe: both parts, one definition twice', d.definitions);
  ok(/grounded/.test(d.parts[0].held) && d.parts[1].held === 'placed by joints' && d.parts[1].turn.angle === 180, 'fixed, placed by joints, and the turn', d.parts);
  ok(d.joints.length === 1 && d.joints[0].type === 'revolute' && d.joints[0].a.name === a.name && d.joints[0].b.name === b.name && d.joints[0].values.angle === 0, 'the joint, its two parts and values', d.joints);
  ok(d.states[0].name === 'Closed' && d.states[0].current === true, 'the states, with the current one');
  ok(LK.describeAssembly(asm, place, { limit: 1 }).next_offset === 1, 'paged');
  ok(JSON.stringify(modelOnly(d).value) === JSON.stringify(d), 'the outgoing filter passes the description whole');
  const clash = () => LK.assemblyClashes(asm, builds, place.world, m.man);
  let c = clash();
  ok(c.clashes.length === 0 && c.touching.length === 1, 'face to face: touching, no clash', c);
  let worked = null;
  for (const off of [-10, 10]) { place = at(off); if (clash().clashes.length) worked = off; }
  ok(worked !== null, 'the joint offset can push one part into the other');
  place = at(worked); c = clash();
  ok(c.clashes.length === 1 && Math.abs(c.clashes[0].volume - 16000) < 0.01 && c.clashes[0].a.name === a.name, 'pushed in 10 mm: the pair with 16000 mm³', c);
  place = at(-worked); c = clash();
  ok(c.clashes.length === 0 && c.touching.length === 0 && c.checked === 2, 'pulled out: empty lists', c);
  place = at(worked); AS.setPairHidden(asm, a.id, b.id, true); c = clash();
  ok(c.clashes.length === 0 && c.hiddenByFilters === 1, 'a pair the person hid is counted, not listed', c);
  AS.setPairHidden(asm, a.id, b.id, false); j.offset = 0;
  ok(AS.toJSON(asm) === stored, 'reading changed nothing in the assembly');
  ok(LK.turnOf([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1]).angle === 0 && LK.turnOf([0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).axis.join() === '0,0,1', 'turnOf: none, and 90 about Z');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail ? 1 : 0);
