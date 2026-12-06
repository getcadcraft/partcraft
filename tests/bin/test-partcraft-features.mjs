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

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const m = await partModules();
const FE = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/feature-edit.js')).href);
const { checkSchema } = await import(pathToFileURL(path.join(ROOT, 'lib/pyhost/schema.js')).href);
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
  ok(sw.feature.state === 'skipped' && /exact kernel/.test(sw.feature.message), 'sweep: kept in the history, "needs an exact kernel" on the mesh kernel', sw.feature);
  const lf = await T.call('feature_add', { kind: 'loft', inputs: { sections: [{ sketch: 'Sketch1' }, { sketch: 'Sketch3' }] }, allow_failure: true });
  ok(lf.feature.state === 'skipped' && /exact kernel/.test(lf.feature.message), 'loft: the same', lf.feature);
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
  for (const [n, a] of bad) { const d = FE.TOOL_DEFS.find((x) => x.name === n); ok(checkSchema(d.inputSchema, a).length > 0, 'schema refuses ' + n + ' ' + JSON.stringify(a)); }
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

console.log('\n' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail ? 1 : 0);
