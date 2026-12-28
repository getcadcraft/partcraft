#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-edit.mjs — the direct edits ('deleteFaces', 'moveFaces', 'offsetFaces'), 'sew', 'scale' and models far from 1 mm in size,
 * through the ENGINE, against closed-form volumes. Beside test.mjs (which stays the K.1 gate).
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-edit.mjs
 */
import { create } from './engine-node.mjs';

const PI = Math.PI;
const E = create();
await E.ready();
const made = [];
const keep = (r) => { made.push(r.solid); return r.solid; };
const box = (c, size, name) => keep(E.primitive('box', { corner: c, size, name }, { measure: false }));
const cyl = (base, radius, height, name) => keep(E.primitive('cylinder', { base, axis: [0, 0, 1], radius, height, name }, { measure: false }));
const bool = (a, b, op) => keep(E.boolean(a, b, op, { measure: false }));
const feat = (name, s, args) => keep(E.feature(name, s, args, { measure: false }));
const faceNames = (s) => E.faces(s).faces.map((f) => f.name);
const volume = (s) => E.measure(s).volume;
const near = (got, want, rel = 1e-7) => { if (!(Math.abs(got - want) <= rel * Math.abs(want))) throw new Error(`got ${got}, want ${want}`); };
const solid = (s) => { const t = E.tessellate(s, { tol: 0 }); if (!t.closed) throw new Error('mesh open'); };
const refused = (fn) => { try { fn(); } catch (e) { if (/^krn\.err\./.test(e.code)) return e; throw e; } throw new Error('was not refused'); };

const BLOCK = 40 * 30 * 10;
const holed = (x = 10) => bool(box([0, 0, 0], [40, 30, 10], 'b'), cyl([x, 15, -2], 4, 14, 'h'), 'subtract');
const circle = (z, r) => ({ kind: 'circle', c: [0, 0, z], x: [1, 0, 0], y: [0, 1, 0], r });

const cases = {
  'delete a hole': () => { const r = feat('deleteFaces', holed(), { faces: ['h.side'] }); solid(r); near(volume(r), BLOCK); },
  'delete a chamfer': () => {
    const b = box([0, 0, 0], [40, 30, 10], 'b');
    const c = feat('chamfer', b, { edges: [{ faces: ['b.xmax', 'b.zmax'] }], distance: 2 });
    const r = feat('deleteFaces', c, { faces: faceNames(c).filter((n) => n.includes('chamfer')) });
    solid(r); near(volume(r), BLOCK);
  },
  'delete what cannot be closed is refused and the source stays': () => {
    const b = box([0, 0, 0], [40, 30, 10], 'b');
    refused(() => feat('deleteFaces', b, { faces: ['b.zmax'] }));
    near(volume(b), BLOCK);
  },
  'bad selectors and sizes are refused': () => {
    const b = holed();
    refused(() => feat('deleteFaces', b, { faces: [] }));
    refused(() => feat('moveFaces', b, { faces: ['h.side'], vector: [0, 0, 0] }));
    refused(() => feat('offsetFaces', b, { faces: ['h.side'], distance: 0 }));
    refused(() => feat('scale', b, { factors: [1, -1, 1] }));
  },
  'move a hole': () => {
    const r = feat('moveFaces', holed(), { faces: ['h.side'], vector: [12, 3, 0] });
    solid(r); near(volume(r), BLOCK - PI * 16 * 10);
    const h = E.faces(r).faces.find((f) => f.name === 'h.side');
    if (!h) throw new Error('name lost');
  },
  'move an end of a block': () => { const r = feat('moveFaces', box([0, 0, 0], [40, 30, 10], 'b'), { faces: ['b.xmax'], vector: [5, 0, 0] }); solid(r); near(volume(r), 45 * 30 * 10); },
  'offset a hole wall into the hole': () => { const r = feat('offsetFaces', holed(), { faces: ['h.side'], distance: 1 }); solid(r); near(volume(r), BLOCK - PI * 9 * 10); },
  'offset a hole wall into the material': () => { const r = feat('offsetFaces', holed(), { faces: ['h.side'], distance: -2 }); solid(r); near(volume(r), BLOCK - PI * 36 * 10); },
  // ---- gaps closed by cells (bind_edit.cpp keepCells): the neighbours' sheets cut each other, the cells they make are kept or not
  'delete a round in an inner corner: its material comes off': () => {
    const l = bool(box([0, 0, 0], [30, 8, 10], 'a'), box([0, 0, 0], [8, 24, 10], 'b'), 'union');
    const f = feat('fillet', l, { edges: [{ faces: ['a.ymax', 'b.xmax'] }], radius: 3 });
    near(volume(f), (30 * 8 + 8 * 16 + (9 - PI * 9 / 4)) * 10, 1e-6);
    const r = feat('deleteFaces', f, { faces: faceNames(f).filter((n) => n.includes('fillet')) });
    solid(r); near(volume(r), (30 * 8 + 8 * 16) * 10);
    if (E.faces(r).faces.some((x) => x.type !== 'plane')) throw new Error('a round is left');
  },
  'delete a bevel between a cone and its top: the cone runs on': () => {
    const cone = (base, radius, radius2, height, name) => keep(E.primitive('cone', { base, axis: [0, 0, 1], radius, radius2, height, name }, { measure: false }));
    const r = feat('deleteFaces', bool(cone([0, 0, 0], 8, 5, 6, 'lo'), cone([0, 0, 6], 5, 3, 2, 'hi'), 'union'), { faces: ['hi.side'] });
    solid(r); near(volume(r), PI * 8 / 3 * (64 + 32 + 16), 1e-7);
    if (E.faces(r).faces.length !== 3) throw new Error('faces ' + E.faces(r).faces.length);
  },
  'delete a bevel at the root of a ball on a plate: plate and ball meet sharp': () => {
    const ball = keep(E.primitive('sphere', { center: [0, 0, 1.5], radius: 4, name: 'ball' }, { measure: false }));
    const bevel = keep(E.primitive('cone', { base: [0, 0, 0], axis: [0, 0, 1], radius: 5, radius2: 3, height: 1.2, name: 'bevel' }, { measure: false }));
    const s = bool(bool(cyl([0, 0, -3], 10, 3, 'plate'), ball, 'union'), bevel, 'union');
    const r = feat('deleteFaces', s, { faces: ['bevel.side'] });
    solid(r); near(volume(r), PI * 100 * 3 + 4 / 3 * PI * 64 - PI * 2.5 * 2.5 * (12 - 2.5) / 3, 1e-7);
  },
  'delete the rounds round the top of a box with rounded corners (neighbours that touch)': () => {
    const b = box([0, 0, 0], [24, 16, 10], 'b');
    const up = (e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-9 && Math.abs(e.a[1] - e.b[1]) < 1e-9;
    const c = feat('fillet', b, { edges: E.edges(b).edges.filter(up).map((e) => e.index), radius: 4 });
    const before = new Set(faceNames(c));
    const top = (e) => Math.abs(e.a[2] - 10) < 1e-9 && Math.abs(e.b[2] - 10) < 1e-9;
    const f = feat('fillet', c, { edges: E.edges(c).edges.filter(top).map((e) => e.index), radius: 1.5 });
    const r = feat('deleteFaces', f, { faces: faceNames(f).filter((n) => !before.has(n)) });
    solid(r); near(volume(r), (24 * 16 - (4 - PI) * 16) * 10, 1e-7);
    if (E.faces(r).faces.length !== 10) throw new Error('faces ' + E.faces(r).faces.length);
  },
  'move the flat of a half torus down: the torus runs on round its seam': () => {
    const t = keep(E.primitive('torus', { center: [0, 0, 0], axis: [0, 0, 1], major: 12, minor: 3, name: 't' }, { measure: false }));
    const h = bool(t, box([-20, -20, -6], [40, 40, 6], 'cut'), 'subtract');
    const flat = E.faces(h).faces.filter((x) => x.type === 'plane').map((x) => x.name);
    const d = 1.5, r = feat('moveFaces', h, { faces: flat, vector: [0, 0, -d] });
    solid(r); near(volume(r), 2 * PI * 12 * (PI * 9 / 2 + d * Math.sqrt(9 - d * d) + 9 * Math.asin(d / 3)), 1e-7);
    if (E.faces(r).faces.length !== 2) throw new Error('faces ' + E.faces(r).faces.length);
  },
  'move the flat of a half torus up: the torus is cut back': () => {
    const t = keep(E.primitive('torus', { center: [0, 0, 0], axis: [0, 0, 1], major: 12, minor: 3, name: 't' }, { measure: false }));
    const h = bool(t, box([-20, -20, -6], [40, 40, 6], 'cut'), 'subtract');
    const flat = E.faces(h).faces.filter((x) => x.type === 'plane').map((x) => x.name);
    const d = 1, r = feat('moveFaces', h, { faces: flat, vector: [0, 0, d] });
    solid(r); near(volume(r), 2 * PI * 12 * (PI * 9 / 2 - d * Math.sqrt(9 - d * d) - 9 * Math.asin(d / 3)), 1e-7);
  },
  'sew a cylinder from a turned line and two discs': () => {
    const r = feat('sew', null, { faces: [
      { revolve: { curve: { kind: 'line', a: [3, 0, 0], b: [3, 0, 8] }, base: [0, 0, 0], axis: [0, 0, 1], angle: 360 * PI / 180 } },
      { planar: [circle(0, 3)] }, { planar: [circle(8, 3)] }] });
    solid(r); near(volume(r), PI * 9 * 8);
  },
  'sew with a face missing is refused': () => {
    refused(() => feat('sew', null, { faces: [{ planar: [circle(0, 3)] }, { planar: [circle(8, 3)] }] }));
  },
  'scale a ball into an ellipsoid': () => {
    const r = feat('scale', keep(E.primitive('sphere', { center: [0, 0, 0], radius: 1 }, { measure: false })), { factors: [6, 4, 3] });
    near(volume(r), 4 / 3 * PI * 72, 1e-6);
  },
  'two crossed cylinders a few microns across': () => {
    const c = () => cyl([0, 0, -0.01], 0.003, 0.02);
    const turn = (s, m) => keep(E.transform(s, m, { measure: false }));
    const a = turn(c(), [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]);
    const b = turn(c(), [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1]);
    near(volume(bool(a, b, 'intersect')), 16 / 3 * 0.003 ** 3, 1e-5);
  },
  'two balls tens of metres across': () => {
    const ball = (c, r) => keep(E.primitive('sphere', { center: c, radius: r }, { measure: false }));
    const r = bool(ball([0, 0, 0], 50000), ball([20000, 30000, 60000], 40000), 'union');
    solid(r);
    const R = 50000, s = 40000, d = 70000, cap = (rad, h) => PI * h * h * (3 * rad - h) / 3, x = (d * d + R * R - s * s) / (2 * d);
    near(volume(r), 4 / 3 * PI * (R ** 3 + s ** 3) - cap(R, R - x) - cap(s, s - (d - x)), 1e-6);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(cases)) {
  const t = Date.now();
  try { run(); console.log('ok  ', name, `${Date.now() - t} ms`); } catch (e) { failed++; console.log('FAIL', name, e.code || '', e.message, JSON.stringify(e.vars || {}).slice(0, 300)); }
  for (const s of made.splice(0)) { try { E.dispose(s); } catch (_) { /* consumed or gone */ } }
}
console.log(failed ? `${failed} of ${Object.keys(cases).length} failed` : `all ${Object.keys(cases).length} passed`);
process.exit(failed ? 1 : 0);
