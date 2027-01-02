#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-directface.mjs — ORS4.27: Offset face and Merge faces (directface.js, directface-mesh.js) on the mesh kernel, in Node with manifold-3d.
 *   node tools/partcraft-test/test-directface.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);
const near = (a, b, tol = 1e-2) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), B = await import(DEV + 'brep.js'), SC = await import(DEV + 'script.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (part) => K.regenerate(part, M);
const closed = (mesh) => {
  const e = new Map(); const I = mesh.indices;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); }
  for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) return false; }
  return true;
};
const shape = (part, kind, props = {}) => P.addFeature(part, 'shape', { kind, ...props });
const okAll = (r) => [...r.results.values()].every((x) => x.status === 'ok');
const why = (r) => [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.status + ': ' + x.message).join(' | ') || 'ok';
const face = (r, name) => r.faces.find((f) => f.name === name);
const refOf = (r, name) => B.faceRef(face(r, name));
const height = (r) => { const Pp = r.mesh.positions; let lo = 1e9, hi = -1e9; for (let i = 1; i < Pp.length; i += 3) { lo = Math.min(lo, Pp[i]); hi = Math.max(hi, Pp[i]); } return hi - lo; };
const box = () => { const part = P.newPart('Box'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 }); return { part, b, r: build(part) }; };
const offset = (part, r, names, distance) => P.addFeature(part, 'offsetface', { faces: names.map((n) => refOf(r, n)), distance });
const merge = (part, props) => P.addFeature(part, 'mergefaces', props);
const msg = (r, f) => r.results.get(f.id).status + ': ' + (r.results.get(f.id).message || r.results.get(f.id).warning || '');
const t0 = Date.now();

section('Offset the top of a 40 x 30 x 20 box by 5 and by -3');
{
  const { part, b, r: r0 } = box();
  const o = offset(part, r0, [`${b.id}.end`], 5);
  ok(o.name === 'OffsetFace1', 'a new step is OffsetFace1');
  let r = build(part);
  ok(okAll(r) && near(r.stats.volume, 30000) && near(height(r), 25) && closed(r.mesh), `25 high, ${r.stats.volume} ${why(r)}`);
  const top = face(r, `${b.id}.end`);
  ok(top && top.type === 'plane' && near(top.o[1], 25, 1e-6) && near(top.area, 1200), 'the face keeps its name, a plane at 25');
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' } });
  r = build(part); ok(okAll(r) && near(r.frames.get(sk.id).o[1], 25, 1e-6), 'a later sketch sits on the moved face');
  o.distance = -3; r = build(part); ok(okAll(r) && near(r.stats.volume, 20400) && near(height(r), 17), 'edited to -3: 20400, ' + r.stats.volume);
  o.distance = -20; r = build(part); ok(r.results.get(o.id).status === 'error' && near(r.stats.volume, 24000), 'onto the bottom is refused: ' + msg(r, o));
  o.distance = -25; r = build(part); ok(r.results.get(o.id).status === 'error' && near(r.stats.volume, 24000), 'through the bottom is refused: ' + msg(r, o));
  o.distance = 0; r = build(part); ok(/zero/.test(msg(r, o)), msg(r, o));
  o.distance = 5; o.suppressed = true; ok(near(build(part).stats.volume, 24000), 'suppressed: the box');
}

section('A wedge: the slanted walls keep their slope');
{
  const part = P.newPart('Wedge'); const b = shape(part, 'wedge', { length: 40, width: 30, height: 20, topLength: 20, topWidth: 30 });
  const r0 = build(part); ok(okAll(r0) && near(r0.stats.volume, 18000), 'wedge 18000: ' + r0.stats.volume);
  const top = r0.faces.find((f) => f.type === 'plane' && near(f.n[1], 1, 1e-6));
  const slant = (r) => r.faces.filter((f) => f.type === 'plane' && Math.abs(f.n[1]) > 0.1 && Math.abs(f.n[1]) < 0.9);
  const before = slant(r0); ok(before.length === 2, 'two slanted walls');
  const o = offset(part, r0, [top.name], 5);
  let r = build(part);
  ok(okAll(r) && near(r.stats.volume, 20625) && near(height(r), 25) && closed(r.mesh), `top up 5: ${r.stats.volume} (20625) ${why(r)}`);
  ok(slant(r).length === 2 && slant(r).every((f, i) => near(Math.abs(f.n[1]), Math.abs(before[i].n[1]), 1e-9)), 'the slopes are the same: ' + slant(r).map((f) => f.n[1].toFixed(6)));
  ok(near(face(r, top.name).area, 15 * 30), 'the top is 15 x 30 now: ' + face(r, top.name).area);
  o.distance = -3; r = build(part); ok(okAll(r) && near(r.stats.volume, 16065), 'top down 3: ' + r.stats.volume);
  o.distance = 25; r = build(part); ok(r.results.get(o.id).status === 'error', 'past where the slopes meet: refused: ' + msg(r, o));
  // a slanted wall itself
  o.distance = 4; o.faces = [B.faceRef(before[0])]; r = build(part);
  const shifted = face(r, before[0].name);
  ok(okAll(r) && r.stats.volume > 18000 && near(Math.abs(shifted.n[1]), Math.abs(before[0].n[1]), 1e-9) && closed(r.mesh), 'offsetting the slanted wall: ' + r.stats.volume + ' ' + why(r));
  const thick = 4 / Math.hypot(before[0].n[0], before[0].n[2]);
  ok(near(r.stats.volume, 18000 + thick * 20 * 30, 0.01), `by ${thick.toFixed(4)} along the floor: ${r.stats.volume}`);
}

section('Two faces at once: corners stay sharp');
{
  const { part, b, r: r0 } = box();
  const side = r0.faces.find((f) => f.type === 'plane' && near(f.n[0], 1, 1e-9));
  offset(part, r0, [`${b.id}.end`, side.name], 5);
  const r = build(part);
  ok(okAll(r) && near(r.stats.volume, 45 * 25 * 30) && closed(r.mesh) && r.faces.length === 6 && r.edges.length === 12, `45 x 25 x 30: ${r.stats.volume}, ${r.faces.length} faces ${why(r)}`);
}

section('A hole square to the face is carried along; a rounded edge is refused');
{
  const part = P.newPart('Hole'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
  const c = shape(part, 'cylinder', { diameter: 10, height: 8, op: 'cut', plane: { kind: 'face', feature: b.id, face: 'end' } });
  const r0 = build(part); const area = face(r0, `${b.id}.end`).area;
  const o = offset(part, r0, [`${b.id}.end`], 5);
  let r = build(part);
  ok(okAll(r) && near(r.stats.volume, r0.stats.volume + area * 5, 0.05) && face(r, `${c.id}.side`)?.type === 'cylinder' && closed(r.mesh), `out: ${r.stats.volume} ${why(r)}`);
  o.distance = -5; r = build(part); ok(okAll(r) && near(r.stats.volume, r0.stats.volume - area * 5, 0.05), `in: ${r.stats.volume} ${why(r)}`);
  // 0.17 ORS4.27: the round wall of a hole goes along its own outward normal (away from the metal)
  o.faces = [refOf(r0, `${c.id}.side`)]; o.distance = 2; r = build(part);
  const v = r0.stats.volume, cyl = (d) => Math.PI * (d / 2) ** 2 * 8;
  ok(okAll(r) && face(r, `${c.id}.side`)?.type === 'cylinder' && near(face(r, `${c.id}.side`).r, 3, 1e-9) && closed(r.mesh) && near(r.stats.volume - v, cyl(10) - cyl(6), 1), `hole wall offset 2: radius 3, ${r.stats.volume} ${why(r)}`);
  o.distance = -2; r = build(part); ok(okAll(r) && near(face(r, `${c.id}.side`).r, 7, 1e-9) && near(v - r.stats.volume, cyl(14) - cyl(10), 1.5), `-2: radius 7 ${why(r)}`);
  o.distance = 5; r = build(part); ok(r.results.get(o.id).status === 'error' && /nothing of the round wall/.test(msg(r, o)) && near(r.stats.volume, v), msg(r, o));
  o.to = { kind: 'base', name: 'top' }; o.distance = 2; r = build(part); ok(/cannot be moved onto a plane/.test(msg(r, o)), msg(r, o)); delete o.to;
  // MW.1392: a flat face and a round wall in one step
  o.faces = [refOf(r0, `${c.id}.side`), refOf(r0, `${b.id}.end`)]; o.distance = 1; r = build(part);
  ok(okAll(r) && near(face(r, `${c.id}.side`).r, 4, 1e-9) && near(height(r), 21) && closed(r.mesh), `hole and top together: radius 4, 21 high ${why(r)} ${height(r)}`);
  o.distance = 5; r = build(part); ok(r.results.get(o.id).status === 'error' && near(r.stats.volume, v) && near(height(r), 20), 'a hole closed past its radius with the top picked: nothing changes: ' + msg(r, o));
  {
    const p3 = P.newPart('Boss'); const bx = shape(p3, 'box', { length: 40, width: 30, height: 20 });
    const bc = shape(p3, 'cylinder', { diameter: 10, height: 8, op: 'add', plane: { kind: 'face', feature: bx.id, face: 'end' } });
    const q0 = build(p3); const ob = offset(p3, q0, [`${bc.id}.side`], 1.5); const q = build(p3);
    ok(okAll(q) && near(face(q, `${bc.id}.side`).r, 6.5, 1e-9) && near(q.stats.volume - q0.stats.volume, Math.PI * (6.5 ** 2 - 25) * 8, 1.5), `boss wall offset 1.5: radius 6.5 ${why(q)}`);
  }
  const p2 = P.newPart('Round'); const b2 = shape(p2, 'box', { length: 40, width: 30, height: 20 }); const r2 = build(p2);
  const e = r2.edges.find((x) => x.faces.includes(`${b2.id}.end`));
  P.addFeature(p2, 'fillet', { edges: [B.edgeRef(e)], radius: 3 });
  const r3 = build(p2); ok(okAll(r3), 'a fillet on the top: ' + why(r3));
  const o3 = offset(p2, r3, [`${b2.id}.end`], 5); const r4 = build(p2);
  ok(r4.results.get(o3.id).status === 'error' && /cannot be extended/.test(msg(r4, o3)) && near(r4.stats.volume, r3.stats.volume), msg(r4, o3));
}

section('MW.1392: a 60 x 40 x 10 block with a 10 mm hole and a 20 mm boss 8 high');
{
  const part = P.newPart('Both'); const b = shape(part, 'box', { length: 60, width: 40, height: 10 });
  const top = { kind: 'face', feature: b.id, face: 'end' };
  const boss = shape(part, 'cylinder', { diameter: 20, height: 8, op: 'add', plane: top, at: [14, 0] });
  const hole = shape(part, 'cylinder', { diameter: 10, height: 10, op: 'cut', plane: top, at: [-15, 0] });
  const r0 = build(part), bw = `${boss.id}.side`, hw = `${hole.id}.side`; ok(okAll(r0) && face(r0, bw) && face(r0, hw), 'the block: ' + why(r0));
  const o1 = offset(part, r0, [bw], 2); let r = build(part);
  ok(okAll(r) && near(face(r, bw).r, 12, 1e-9) && closed(r.mesh), 'boss 2: 24 mm ' + why(r));
  const w = r.results.get(o1.id).info.offsetFace;
  ok(w.walls.length === 1 && near(w.d, 24, 1e-9) && near(w.d0, 20, 1e-9) && w.round === 'boss' && w.wallFirst, 'the card facts: ' + JSON.stringify(w.walls));
  const o2 = offset(part, r, [hw], 1); r = build(part);
  ok(okAll(r) && near(face(r, hw).r, 4, 1e-9) && near(face(r, bw).r, 12, 1e-9), 'hole 1: 8 mm ' + why(r));
  part.features.splice(part.features.indexOf(o1), 2);
  const both = offset(part, r0, [`${b.id}.end`, bw, hw], 1); r = build(part);
  ok(okAll(r) && near(face(r, bw).r, 11, 1e-9) && near(face(r, hw).r, 4, 1e-9) && near(face(r, `${b.id}.end`).o[1], 11, 1e-6) && closed(r.mesh) && r.results.get(both.id).info.offsetFace.walls.length === 2, 'top, boss and hole in one step ' + why(r));
  both.faces = [refOf(r0, bw), refOf(r0, bw)]; r = build(part); ok(okAll(r) && near(face(r, bw).r, 11, 1e-9), 'the same wall twice moves once ' + why(r));
  both.faces = [refOf(r0, bw), refOf(r0, hw)]; both.distance = 6; r = build(part);
  ok(r.results.get(both.id).status === 'error' && /nothing of the round wall/.test(msg(r, both)) && near(r.stats.volume, r0.stats.volume) && near(face(r, bw).r, 10, 1e-9), 'one wall refused: the other stays too: ' + msg(r, both));
  both.distance = -12; r = build(part); ok(r.results.get(both.id).status === 'error' && /nothing of the round wall/.test(msg(r, both)), msg(r, both));
  // a wall the resize step refuses: its own words, with the face; the wall done before it is put back
  {
    const q = P.newPart('Edge'); const bx = shape(q, 'box', { length: 60, width: 40, height: 10 }), tp = { kind: 'face', feature: bx.id, face: 'end' };
    const h1 = shape(q, 'cylinder', { diameter: 8, height: 10, op: 'cut', plane: tp, at: [-10, 0] }), h2 = shape(q, 'cylinder', { diameter: 6, height: 10, op: 'cut', plane: tp, at: [24, 0] });
    const q0 = build(q), oq = offset(q, q0, [`${h1.id}.side`, `${h2.id}.side`], -3.5), qr = build(q);
    ok(qr.results.get(oq.id).status === 'error' && /\(Face: /.test(msg(qr, oq)) && near(qr.stats.volume, q0.stats.volume) && near(face(qr, `${h1.id}.side`).r, 4, 1e-9), 'the second hole would reach the edge: ' + msg(qr, oq));
    const sk = P.addFeature(q, 'sketch', { plane: tp }); ok(build(q).results.get(sk.id).status === 'ok', 'later steps still build');
  }
  // a rounded edge, a cone: the words that say which round faces are taken
  const e = r0.edges.find((x) => x.faces.includes(`${b.id}.end`) && x.faces.every((n) => n.startsWith(b.id + '.')));
  const fil = P.addFeature(part, 'fillet', { edges: [B.edgeRef(e)], radius: 2 });
  r = build(part); const round = r.faces.find((f) => f.name?.startsWith(fil.id + '.'));
  const o3 = offset(part, r, [round.name], 1); const r3 = build(part);
  ok(r3.results.get(o3.id).status === 'error' && /goes all the way round/.test(msg(r3, o3)) && near(r3.stats.volume, r.stats.volume), msg(r3, o3));
  const RH = await import(DEV + 'resizehole-mesh.js');
  ok(RH.fullRound(r.faces, r.mesh, r.faces.indexOf(face(r, bw))) && RH.fullRound(r.faces, r.mesh, r.faces.indexOf(face(r, hw))) && !RH.fullRound(r.faces, r.mesh, r.faces.indexOf(round)), 'fullRound: the walls yes, the rounded edge no');
  const cp = P.newPart('Cone'); const cn = shape(cp, 'cone', { diameter: 20, topDiameter: 10, height: 10 }); const c0 = build(cp);
  const cf = c0.faces.find((f) => f.type === 'cone');
  if (cf) { const oc = offset(cp, c0, [cf.name], 1); const cr = build(cp); ok(cr.results.get(oc.id).status === 'ok' && cr.stats.volume > c0.stats.volume, 'a whole cone is taken too (ORS4.27, bin/test-partcraft-offset-round-faces.mjs)' + msg(cr, oc)); }
  else ok(false, 'no cone face: ' + why(c0));
  // the arrow: square to the axis at the picked point, out from a boss and in from a hole
  const HM = await import(DEV + 'handle-math.js');
  const f = { id: 'x', type: 'offsetface', faces: [], distance: 2 };
  const arm = (kind, p) => HM.offsetfaceHandle(f, { walls: [{ kind, d: 24, c: [14, 14, 0], axis: [0, 1, 0] }], wallFirst: true }, p);
  const h1 = arm('boss', [14, 17, 12]), h2 = arm('hole', [14, 17, 12]);
  ok(h1 && h2 && JSON.stringify(h1) !== JSON.stringify(h2), 'arrow on a round wall: ' + JSON.stringify(h1));
}

section('A side moved where a long triangle would turn over, and past a hole');
{
  const part = P.newPart('Side'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
  shape(part, 'cylinder', { diameter: 6, height: 25, op: 'cut', reverse: false, plane: { kind: 'face', feature: b.id, face: 'end' }, at: [8, 4] });
  const r0 = build(part); ok(okAll(r0) && r0.stats.genus === 1, 'a block with a through hole: ' + r0.stats.volume.toFixed(2) + ' ' + why(r0));
  for (const side of r0.faces.filter((f) => f.type === 'plane' && near(f.n[1], 0, 1e-9))) {
    for (const d of [15, 3, -3]) {
      const o = offset(part, r0, [side.name], d); const r = build(part);
      ok(okAll(r) && near(r.stats.volume, r0.stats.volume + side.area * d, 0.01) && r.stats.genus === 1 && closed(r.mesh) && r.faces.length === r0.faces.length, `${side.name} by ${d}: ${r.stats.volume.toFixed(2)} ${why(r)}`);
      part.features.splice(part.features.indexOf(o), 1);
    }
  }
  const right = r0.faces.find((f) => f.type === 'plane' && near(f.n[0], 1, 1e-9));
  const o = offset(part, r0, [right.name], -18); const r = build(part);
  ok(r.results.get(o.id).status === 'error' && near(r.stats.volume, r0.stats.volume), 'a side pushed past the hole is refused: ' + msg(r, o));
}

const seamPart = () => {
  const part = P.newPart('Seam');
  const a = shape(part, 'box', { length: 30, width: 30, height: 20, centred: false, at: [0, 0] });
  const b = shape(part, 'box', { length: 10, width: 30, height: 20, centred: false, at: [30, 0] });
  return { part, a, b, r: build(part) };
};
section('Merge faces: a seam on a flat side');
{
  const { part, a, b, r: r0 } = seamPart();
  const tops = r0.faces.filter((f) => f.type === 'plane' && near(f.n[1], 1, 1e-9));
  ok(okAll(r0) && tops.length === 2 && near(r0.stats.volume, 24000), `two tops with a seam: ${tops.map((f) => f.name)} ${r0.faces.length} faces, ${r0.stats.volume} ${why(r0)}`);
  const big = `${a.id}.end`, small = `${b.id}.end`;
  const later = offset(part, r0, [small], 5);
  let r = build(part); ok(r.results.get(later.id).status === 'error' && /same plane/.test(msg(r, later)), 'one half of a seamed face: ' + msg(r, later));
  part.features.splice(part.features.indexOf(later), 1);
  const m = merge(part, { faces: [refOf(r0, big), refOf(r0, small)], all: false });
  r = build(part);
  const t = r.faces.filter((f) => f.type === 'plane' && near(f.n[1], 1, 1e-9));
  ok(okAll(r) && t.length === 1 && t[0].name === big && near(t[0].area, 1200) && t[0].was?.includes(small) && near(r.stats.volume, 24000), `one top: ${t.map((f) => f.name + ' ' + f.area)} ${why(r)}`);
  ok(!r.edges.some((e) => near(e.at[1], 20, 1e-6) && near(e.at[0], 30, 1e-6) && e.faces.includes(big) && e.faces.includes(small)), 'no seam edge on top');
  ok(r.mesh.segEdge && r.results.get(m.id).info.mergedFaces.faces === 2, 'the view draws the named edges; 2 faces merged');
  // a later step that named the face that went follows the merged one
  const o = P.addFeature(part, 'offsetface', { faces: [refOf(r0, small)], distance: 5 });
  r = build(part); ok(okAll(r) && near(r.stats.volume, 30000) && near(height(r), 25), `a step naming the old face takes the merged one: ${r.stats.volume} ${why(r)}`);
  ok(B.findFace(r.faces, { name: small }) >= 0, 'the old name still finds it');
  const e0 = r0.edges.find((e) => e.faces.includes(small) && e.faces.some((n) => n.startsWith(b.id + '.side')) && near(e.at[1], 20, 1e-6));
  o.suppressed = true; r = build(part); ok(e0 && B.findEdge(r.edges, B.edgeRef(e0)) >= 0, 'an edge of the old face is found by its old names: ' + e0?.faces);
  part.features.splice(part.features.indexOf(o), 1);
  // all: true with nothing picked merges every seam (top, bottom, front, back)
  m.faces = []; m.all = true; r = build(part);
  ok(okAll(r) && r.faces.length === 6 && near(r.stats.volume, 24000), `every seam: ${r.faces.length} faces, info ${JSON.stringify(r.results.get(m.id).info.mergedFaces)}`);
  m.faces = [refOf(r0, small)]; r = build(part); ok(okAll(r) && r.faces.length === 6, 'every seam of the body picked: ' + r.faces.length);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: a.id, face: 'end' } });
  r = build(part); ok(r.results.get(sk.id).status === 'ok' && near(r.frames.get(sk.id).o[1], 20), 'a sketch on the merged face builds');
  const back = P.readPart(P.toJSON(part)), rb = build(back);
  ok(JSON.parse(P.toJSON(part)).version === 114 && rb.faces.length === 6 && near(rb.stats.volume, 24000), 'saved (version 114) and reopened');
  const sc = SC.partToScript(part), rd = SC.scriptToPart(typeof sc === 'string' ? sc : sc.text), rs = build(rd.part || rd);
  ok(rs.faces.length === 6 && okAll(rs), 'script round trip: ' + why(rs));
}

section('Merge, then offset every face of the result, with a hole in it');
{
  const { part, a, r: r1 } = seamPart();
  shape(part, 'cylinder', { diameter: 8, height: 25, op: 'cut', plane: { kind: 'face', feature: a.id, face: 'end' }, at: [12, 6] });
  merge(part, { faces: [], all: true });
  const r0 = build(part); ok(okAll(r0) && r0.stats.genus === 1 && r0.faces.length === 7, 'merged block with a hole: ' + r0.faces.length + ' faces ' + why(r0));
  for (const f of r0.faces.filter((x) => x.type === 'plane')) for (const d of [7, -2]) {
    const o = offset(part, r0, [f.name], d); const r = build(part);
    ok(okAll(r) && near(r.stats.volume, r0.stats.volume + f.area * d, 0.01) && r.faces.length === 7 && closed(r.mesh), `${f.name} by ${d}: ${r.stats.volume.toFixed(2)} of ${(r0.stats.volume + f.area * d).toFixed(2)}, ${r.faces.length} faces ${why(r)}`);
    part.features.splice(part.features.indexOf(o), 1);
  }
}

section('Merge faces: refusals');
{
  const { part, b, r: r0 } = box();
  const side = r0.faces.find((f) => f.type === 'plane' && near(f.n[0], 1, 1e-9));
  const m = merge(part, { faces: [refOf(r0, `${b.id}.end`), B.faceRef(side)], all: false });
  let r = build(part); ok(/not on one surface/.test(msg(r, m)) && near(r.stats.volume, 24000), msg(r, m));
  m.faces = [refOf(r0, `${b.id}.end`)]; r = build(part); ok(/two or more/.test(msg(r, m)), msg(r, m));
  m.faces = []; m.all = true; r = build(part); ok(/nothing to merge/.test(msg(r, m)), msg(r, m));
  const p2 = P.newPart('Apart'); const c = shape(p2, 'box', { length: 40, width: 30, height: 20 });
  shape(p2, 'box', { length: 6, width: 40, height: 5, op: 'cut', plane: { kind: 'face', feature: c.id, face: 'end' } });
  const r2 = build(p2), halves = r2.faces.filter((f) => f.name === `${c.id}.end`);
  const m2 = merge(p2, { faces: halves.map(B.faceRef), all: false }); const r3 = build(p2);
  ok(halves.length === 2 && /do not touch/.test(msg(r3, m2)), msg(r3, m2));
}

section('Parameter, offset file version and script, damaged files, Exact Solids');
{
  const { part, b, r: r0 } = box();
  const o = offset(part, r0, [`${b.id}.end`], 5);
  const PP = await import(DEV + 'params-part.js');
  part.params = { vars: [{ name: 'k', expr: '2' }], links: [{ target: `${o.id}.distance`, expr: 'k*3' }] };
  PP.applyPartParams(part);
  let r = build(part); ok(o.distance === 6 && near(r.stats.volume, 31200), `equation k*3: ${o.distance}, ${r.stats.volume}`);
  part.params = { vars: [], links: [] };
  const j = JSON.parse(P.toJSON(part));
  ok(j.version === 114 && P.VERSION >= 114, `file version ${j.version}`);
  const sc = SC.partToScript(part), text = typeof sc === 'string' ? sc : sc.text;
  const rd = SC.scriptToPart(text), p3 = rd.part || rd;
  ok(/offsetface/.test(text) && near(build(p3).stats.volume, 31200), 'script read back: ' + why(build(p3)));
  for (const [what, edit] of [['distance', (f) => { f.distance = 'x'; }], ['face name', (f) => { f.faces = [{ name: '../x' }]; }]]) {
    const bad = JSON.parse(JSON.stringify(j)); edit(bad.features.find((f) => f.type === 'offsetface'));
    let m = ''; try { P.readPart(JSON.stringify(bad)); } catch (e) { m = e.message; }
    ok(m.length > 0, `a bad ${what} is refused when opening ("${m}")`);
  }
  ok(P.fileVersion(box().part) === 8, 'a part without the steps is written as before');
  const KB = await import(DEV + 'krn-build.js');
  ok(KB.KRN_BUILT.has('offsetface') && !KB.KRN_BUILT.has('mergefaces'), 'Exact Solids builds Offset face (bin/test-partcraft-offset-face-exact.mjs) and hands Merge faces to the default kernel');
}
section('Merge faces on curved faces: a STEP file whose hole wall is two half cylinders (MW.921)');
{
  const MI = await import(DEV + 'meshimport.js'), SR = await import(DEV + 'step/read.js'), DM = await import(DEV + 'directface-mesh.js');
  const { splitHoleStep } = await import('./step-split-fixture.mjs');
  const open = (opts) => {
    const read = MI.repairMesh(MI.meshFromStep(SR.readStep(new TextEncoder().encode(splitHoleStep(opts)))));
    const part = P.newPart('Split');
    P.addFeature(part, 'import', { file: 'split-hole.step', mesh: MI.encodeMesh(read), units: 'mm', up: 'z', op: 'add' });
    return { part, r: build(part), read };
  };
  const walls = (r) => r.faces.filter((f) => f.type === 'cylinder');
  {
    const { part, r: r0, read } = open({});
    ok(read.tol === 1e-7 && walls(r0).length === 2 && r0.faces.filter((f) => f.type === 'plane').length === 6, `as opened: two half walls, one top (${r0.faces.length} faces), file tolerance ${read.tol}`);
    const half = walls(r0)[0];
    const m = merge(part, { all: true }); let r = build(part);
    ok(okAll(r) && walls(r).length === 1 && near(walls(r)[0].area, walls(r0)[0].area + walls(r0)[1].area, 0.1) && near(r.stats.volume, r0.stats.volume) && closed(r.mesh), `all faces: one wall ${why(r)}`);
    ok(r.results.get(m.id).info.mergedFaces.faces === 2 && r.results.get(m.id).info.mergedFaces.groups === 1, 'the step counts 2 faces into 1');
    ok(walls(r).length === 1 && [walls(r)[0].name, ...(walls(r)[0].was || [])].includes(half.name) && B.findFace(r.faces, B.faceRef(half)) >= 0 && B.findFace(r.faces, B.faceRef(walls(r0)[1])) >= 0, 'references to either half find the merged wall');
    const circles = r.edges.filter((e) => e.type === 'circle'); ok(circles.length === 2 && circles.every((e) => near(e.circ.r, 5, 1e-6)), 'two whole circles, no seam lines: ' + r.edges.length + ' edges');
    const back = P.readPart(P.toJSON(part)); ok(walls(build(back)).length === 1, 'saved and opened again: still one wall');
    m.suppressed = true; ok(walls(build(part)).length === 2, 'without the step: two halves again');
  }
  {
    const { part, r: r0 } = open({});
    const m = merge(part, { faces: walls(r0).map((f) => B.faceRef(f)) }); const r = build(part);
    ok(okAll(r) && walls(r).length === 1, 'the two picked halves merge: ' + msg(r, m));
    for (const names of [[0], [0, 1]]) {   // MW.1392: one half picked, or both: the whole wall moves once
      const p3 = open({}), w3 = walls(p3.r), o = offset(p3.part, p3.r, names.map((i) => w3[i].name), 1), r3 = build(p3.part);
      ok(okAll(r3) && walls(r3).every((f) => near(f.r, 4, 1e-6)) && walls(r3).length === 2 && closed(r3.mesh) && r3.results.get(o.id).info.offsetFace.walls.length === 1, `split hole, ${names.length} half picked: radius 4 ` + msg(r3, o));
    }
    const p2 = open({}); const top = p2.r.faces.find((f) => f.type === 'plane' && near(f.n[1], 1, 1e-9));
    const m2 = merge(p2.part, { faces: [B.faceRef(walls(p2.r)[0]), B.faceRef(top)] }); const r2 = build(p2.part);
    ok(/not on one surface/.test(msg(r2, m2)), 'a wall and the top are refused: ' + msg(r2, m2));
  }
  {
    const { part, r: r0 } = open({ placement: 'off', off: 0.002, uncertainty: 1e-7 });
    const m = merge(part, { all: true }); const r = build(part);
    ok(walls(r0).length === 2 && walls(r).length === 2 && /nothing to merge/.test(msg(r, m)), 'axes 0.002 mm apart, file good to 1e-7: two surfaces');
    const q = open({ placement: 'off', off: 0.002, uncertainty: 0.005 }); merge(q.part, { all: true });
    ok(walls(build(q.part)).length === 1, 'the same, file good to 0.005 mm: one surface');
  }
  const cyl = (o, d, r) => ({ type: 'cylinder', o, d, r }), same = (a, b) => DM.sameSurface(a, b, 1e-5, 100);
  ok(same(cyl([0, 0, 0], [0, 0, 1], 2), cyl([0, 0, 40], [0, 0, -1], 2)) && !same(cyl([0, 0, 0], [0, 0, 1], 2), cyl([0, 0, 0], [0, 0, 1], 2.001)) && !same(cyl([0, 0, 0], [0, 0, 1], 2), cyl([0, 0, 0], [0, 1e-3, 1], 2)), 'cylinder: axis line and radius');
  const cone = (o, d, k) => ({ type: 'cone', o, d, k });
  ok(same(cone([1, 2, 3], [0, 0, 1], 0.5), cone([1, 2, 3], [0, 0, 1], 0.5)) && !same(cone([1, 2, 3], [0, 0, 1], 0.5), cone([1, 2, 3], [0, 0, -1], 0.5)) && !same(cone([1, 2, 3], [0, 0, 1], 0.5), cone([1, 2, 4], [0, 0, 1], 0.5)), 'cone: apex, way it opens, angle');
  const sph = (c, r) => ({ type: 'sphere', c, r });
  ok(same(sph([0, 0, 0], 3), sph([0, 0, 0], 3)) && !same(sph([0, 0, 0], 3), sph([0, 0, 0.01], 3)) && !same(sph([0, 0, 0], 3), cyl([0, 0, 0], [0, 0, 1], 3)), 'sphere: centre and radius');
  const tor = (c, d, R, r) => ({ type: 'torus', c, d, R, r });
  ok(same(tor([0, 0, 0], [0, 1, 0], 8, 2), tor([0, 0, 0], [0, -1, 0], 8, 2)) && !same(tor([0, 0, 0], [0, 1, 0], 8, 2), tor([0, 0, 0], [0, 1, 0], 8, 2.1)), 'torus: centre, axis, both radii');
}
section('Merge faces on a sheet metal STEP whose bend is in two strips: it lays flat whole (MW.921)');
{
  const MI = await import(DEV + 'meshimport.js'), SR = await import(DEV + 'step/read.js'), U = await import(DEV + 'sheet-unfold.js');
  const { splitBendStep } = await import('./step-split-fixture.mjs');
  const mesh = MI.encodeMesh(MI.repairMesh(MI.meshFromStep(SR.readStep(new TextEncoder().encode(splitBendStep())))));
  const unfold = (merged) => {
    const part = P.newPart('Bracket');
    P.addFeature(part, 'import', { file: 'bracket.step', mesh, units: 'mm', up: 'z', op: 'add' });
    if (merged) merge(part, { all: true });
    const r = build(part), big = r.faces.filter((f) => f.type === 'plane').sort((a, b) => b.area - a.area)[0];
    const c = P.addFeature(part, 'sheetconvert', { face: B.faceRef(big), r: 3, k: 0.44 });
    const r2 = build(part);
    return { r: r2, ok: r2.results.get(c.id).status === 'ok', flat: U.flatFromRegen(part, r2) };
  };
  const want = (20 + 20 + Math.PI / 2 * (3 + 0.44 * 2)) * 30;   // two legs and the bend allowance, 30 wide
  const before = unfold(false), after = unfold(true);
  ok(before.r.faces.filter((f) => f.type === 'cylinder').length === 4 && after.r.faces.filter((f) => f.type === 'cylinder').length === 2 && after.r.faces.length === 10, `four bend strips become two faces (${before.r.faces.length} -> ${after.r.faces.length})`);
  ok(after.ok && near(after.flat.area, want, 0.01) && after.flat.bends.length === 1, `merged: the flat is whole, ${after.flat?.area.toFixed(2)} (${want.toFixed(2)})`);
  ok(before.ok && before.flat.area < want - 50, `as opened the flat lacks half the bend: ${before.flat?.area.toFixed(2)}`);
}
section('Replace face (0.17 ORS4.27): a face moves onto a plane, tilted or not, or onto another face');
{
  const { part, b, r: r0 } = box();
  const o = offset(part, r0, [`${b.id}.end`], 0);
  o.to = { kind: 'fixed', o: [0, 26, 0], n: [0, 1, 0] };
  let r = build(part);
  ok(okAll(r) && near(r.stats.volume, 31200) && near(height(r), 26) && closed(r.mesh), `onto y = 26: ${r.stats.volume} ${why(r)}`);
  o.to = { kind: 'fixed', o: [0, 14, 0], n: [0, -1, 0] }; r = build(part);
  ok(okAll(r) && near(r.stats.volume, 16800), 'onto y = 14, the plane facing the other way: ' + r.stats.volume + ' ' + why(r));
  const s = 0.2, n = [s, 1, 0].map((v) => v / Math.hypot(s, 1));
  o.to = { kind: 'fixed', o: [0, 24, 0], n }; r = build(part);
  const top = face(r, `${b.id}.end`);
  ok(okAll(r) && near(r.stats.volume, 40 * 30 * 24) && closed(r.mesh) && top.type === 'plane' && near(Math.abs(top.n[0]), Math.abs(n[0]), 1e-6), `tilted through y = 24 at the middle: ${r.stats.volume} n=${top?.n?.map((v) => v.toFixed(4))} ${why(r)}`);
  ok(part.features.some((f) => f.type === 'offsetface') && P.fileVersion(part) === 172, 'the file says it needs this version');
  const back = P.readPart(JSON.parse(P.toJSON(part)));
  ok(JSON.stringify(back.features.find((f) => f.type === 'offsetface').to) === JSON.stringify(o.to), 'the target is kept in the file');
  o.to = { kind: 'fixed', o: [0, 20, 0], n: [0, 1, 0] }; r = build(part); ok(r.results.get(o.id).status === 'error' && /already/.test(msg(r, o)), 'already on it: ' + msg(r, o));
  o.to = { kind: 'fixed', o: [20, 0, 0], n: [1, 0, 0] }; r = build(part); ok(r.results.get(o.id).status === 'error' && /80/.test(msg(r, o)), 'square to the face: ' + msg(r, o));
  o.to = { kind: 'fixed', o: [0, -5, 0], n: [0, 1, 0] }; r = build(part); ok(r.results.get(o.id).status === 'error' && near(r.stats.volume, 24000), 'through the bottom is refused: ' + msg(r, o));
}
{
  const part = P.newPart('Plate'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
  P.addFeature(part, 'hole', {});
  part.features.pop();
  const sk = (await import(DEV + 'sketch.js')), so = await import(DEV + 'solver.js');
  const c = sk.newSketch(); sk.addCircle(c, [0, 0], 5); so.solveSketch(c);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' }, sketch: c });
  P.addFeature(part, 'extrude', { sketch: s1.id, op: 'cut', end: 'through' });
  const r0 = build(part);
  const s = 0.15, n = [0, 1, s].map((v) => v / Math.hypot(1, s));
  const o = offset(part, r0, [`${b.id}.end`], 0); o.to = { kind: 'fixed', o: [0, 20, 0], n };
  const r = build(part);
  ok(okAll(r) && closed(r.mesh) && near(r.stats.volume, r0.stats.volume, 0.5), `a drilled face tilted about its middle keeps the volume and the hole: ${r0.stats.volume.toFixed(2)} → ${r.stats.volume.toFixed(2)} ${why(r)}`);
}
{
  const { part, b, r: r0 } = box();
  const step = shape(part, 'box', { length: 10, width: 30, height: 28, plane: { kind: 'base', name: 'top' }, at: [60, 0], op: 'add' });
  let r = build(part);
  const ends = r.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.999).sort((a, b) => a.at[1] - b.at[1]);
  const o = offset(part, r, [ends[0].name], 0); o.to = { kind: 'face', face: 'named', feature: ends[1].name.split('.')[0], name: ends[1].name };
  const before = r.stats.volume;
  r = build(part);
  ok(ends.length === 2 && okAll(r) && near(r.stats.volume, before + 8 * 40 * 30, 1) && closed(r.mesh), `the lower top onto the higher one: ${before} → ${r.stats.volume} ${why(r)}`);
}
section('MW.1352: faces on two bodies move in one step');
{
  const SK = await import(DEV + 'sketch.js'), BS = await import(DEV + 'body-shells.js'), FB = await import(DEV + 'fixedbody.js');
  const rel = (a, b) => Math.abs(a - b) <= 1e-6 * Math.abs(b);
  const two = (gap = 20) => {
    const part = P.newPart('Two');
    const sk = (x0, x1, y1) => { const s = SK.newSketch(); SK.addRect(s, [x0, 0], [x1, y1]); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }); };
    const a = P.addFeature(part, 'extrude', { sketch: sk(0, 40, 30).id, depth: 20 });
    const b = P.addFeature(part, 'extrude', { sketch: sk(40 + gap, 70 + gap, 20).id, depth: 10 });
    return { part, a, b };
  };
  const sideOf = (r, id) => r.faces.find((f) => P.nameFeatures(f.name)[0] === id && f.type === 'plane' && f.n[0] < -0.9);
  const bodies = (part, r) => BS.listBodies(part, r);
  const vols = (part, r) => bodies(part, r).map((x) => x.volume);
  const is = (got, want) => got.length === want.length && want.every((v, i) => rel(got[i], v));
  const { part, a, b } = two();
  part.bodyInfo = { [a.id]: { name: 'Lid' }, [b.id]: { name: 'Base' } };
  let r = build(part);
  ok(okAll(r) && is(vols(part, r), [24000, 6000]) && bodies(part, r).map((x) => x.id).join() === `${a.id},${b.id}`, 'two bodies, 24000 and 6000');
  const sideName = sideOf(r, b.id).name;
  const o = offset(part, r, [`${a.id}.end`, sideName], 5);
  const top = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' }, sketch: (() => { const c = SK.newSketch(); SK.addCircle(c, [70, 10], 3); return c; })() });
  const hole = P.addFeature(part, 'extrude', { sketch: top.id, op: 'cut', end: 'through' });
  hole.suppressed = true;
  r = build(part);
  ok(okAll(r) || [...r.results.values()].every((x) => x.status !== 'error'), 'builds: ' + why(r));
  ok(is(vols(part, r), [24000 + 1200 * 5, 6000 + 200 * 5]) && closed(r.mesh), 'each box grew by its face area times 5: ' + vols(part, r));
  ok(bodies(part, r).map((x) => x.id + '/' + x.name).join() === `${a.id}/Lid,${b.id}/Base`, 'both bodies keep their ids and names');
  ok(face(r, `${a.id}.end`) && face(r, sideName) && r.faces.length === 12, 'the face names stay');
  const info = r.results.get(o.id).info.offsetFace;
  ok(info.bodies?.length === 2 && info.bodies.map((x) => x.name).join() === 'Lid,Base' && is(info.bodies.map((x) => x.volume0), [24000, 6000]) && is(info.bodies.map((x) => x.volume), [30000, 7000]), 'the step says each body before and after');
  hole.suppressed = false; r = build(part);
  const drill = Math.abs(vols(part, r)[1]);
  ok(okAll(r) && drill < 7000 - 250 && face(r, `${b.id}.end`), 'a later hole on the second body still finds its face: ' + drill + ' ' + why(r));
  o.distance = -5; r = build(part);
  ok(okAll(r) && rel(vols(part, r)[0], 18000) && vols(part, r)[1] < 5000, 'edited to -5: both follow: ' + vols(part, r));
  hole.suppressed = true;
  o.distance = -20; r = build(part);
  ok(/Refused at Extrude1 end face, on the body Lid\./.test(msg(r, o)) && is(vols(part, r), [24000, 6000]), 'a fold names the face and the body: ' + msg(r, o));
  o.distance = 25; r = build(part);
  ok(/Refused at Extrude2 side, on the body Base\./.test(msg(r, o)) && is(vols(part, r), [24000, 6000]), 'a face pushed into the other body is refused: ' + msg(r, o));

  const near2 = two(1); let n = build(near2.part);
  const on = offset(near2.part, n, [`${near2.a.id}.end`, sideOf(n, near2.b.id).name], -3); n = build(near2.part);
  ok(okAll(n) && is(vols(near2.part, n), [24000 - 3600, 6000 - 600]), 'bodies 1 mm apart do not trip the self-cut check: ' + why(n));

  // bodies with a color of their own (fixed bodies, as Paste body makes them)
  const src = two(), rs = build(src.part), fixed = P.newPart('Fixed');
  for (const [i, body] of bodies(src.part, rs).entries()) {
    const cap = FB.captureBody(src.part, rs, { ...body, name: ['Lid', 'Base'][i] });
    cap.solids[0].colour = ['#c0392b', '#2471a3'][i];
    FB.addFixedBody(fixed, cap);
  }
  let x = build(fixed);
  const list = () => x.bodies.map((q) => [q.id, q.name, q.colour].join(' '));
  const before = list().join();
  const fo = offset(fixed, x, [x.faces.filter((f) => f.n[1] > 0.999).sort((p, q) => q.at[1] - p.at[1])[0].name, x.faces.filter((f) => f.n[0] < -0.999).sort((p, q) => q.at[0] - p.at[0])[0].name], 5);
  x = build(fixed);
  ok(okAll(x) && list().join() === before && x.bodies.length === 2 && is(vols(fixed, x), [30000, 7000]), `imported bodies keep id, name and color: ${list().join(' | ')} ${vols(fixed, x)} ${why(x)}`);
  ok(new Set(x.mesh.styles.map((s) => s.colour)).size === 2, 'their colors are still on the mesh');
  ok(x.results.get(fo.id).info.offsetFace.bodies.map((q) => q.name).join() === 'Lid,Base', 'and the step names them');
  const low = x.faces.filter((f) => f.n[1] > 0.999).sort((p, q) => p.area - q.area)[0];
  const circle = SK.newSketch(); SK.addCircle(circle, [70, 10], 3);
  const hs = P.addFeature(fixed, 'sketch', { plane: { kind: 'face', face: 'named', feature: low.name.split('.')[0], name: low.name }, sketch: circle });
  P.addFeature(fixed, 'extrude', { sketch: hs.id, op: 'cut', end: 'through' });
  fo.distance = 3; x = build(fixed);
  ok(okAll(x) && x.bodies.length === 2 && bodies(fixed, x)[1].volume < 6600 - 250, `a later hole on the second imported body still finds its face: ${vols(fixed, x)} ${why(x)}`);
}

section('MW.1494: round walls on two bodies, alone and with a flat face');
{
  const SK = await import(DEV + 'sketch.js'), BS = await import(DEV + 'body-shells.js');
  const part = P.newPart('Rounds');
  const sk = (x0, x1) => { const s = SK.newSketch(); SK.addRect(s, [x0, 0], [x1, 30]); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }); };
  const a = P.addFeature(part, 'extrude', { sketch: sk(0, 40).id, depth: 10 }), b = P.addFeature(part, 'extrude', { sketch: sk(60, 100).id, depth: 10 });
  const circ = (host, x, d, op, depth) => { const c = SK.newSketch(); SK.addCircle(c, [x, 15], d / 2); const s = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: host.id, face: 'end' }, sketch: c }); return P.addFeature(part, 'extrude', { sketch: s.id, op, ...(op === 'cut' ? { end: 'through' } : { depth }) }); };
  const hole = circ(a, 20, 10, 'cut'), boss = circ(b, 80, 10, 'add', 5);
  let r = build(part);
  ok(okAll(r), 'two blocks, a hole and a boss: ' + why(r));
  const vol = () => BS.listBodies(part, r).map((x) => x.volume), was = vol();
  const hw = r.faces.find((f) => f.type === 'cylinder' && P.nameFeatures(f.name)[0] === hole.id), bw = r.faces.find((f) => f.type === 'cylinder' && P.nameFeatures(f.name)[0] === boss.id);
  const o = P.addFeature(part, 'offsetface', { faces: [B.faceRef(hw), B.faceRef(bw)], distance: 1 });
  r = build(part);
  const info = r.results.get(o.id).info?.offsetFace;
  ok(okAll(r) && info.walls.length === 2 && near(info.walls[0].d, 8, 1e-6) && near(info.walls[1].d, 12, 1e-6), 'hole 8, boss 12: ' + why(r) + ' ' + info?.walls?.map((w) => w.d));
  ok(info.bodies?.length === 2 && near(info.bodies[0].volume, vol()[0], 1) && info.bodies[0].volume > was[0] && info.bodies[1].volume > was[1], 'each body before and after: ' + JSON.stringify(info.bodies));
  o.faces = [B.faceRef(hw), B.faceRef(bw), refOf(r, `${a.id}.start`)]; r = build(part);
  ok(okAll(r), 'mixed with a flat face: ' + why(r));
  o.faces = [o.faces[0], o.faces[1]]; o.distance = 5; r = build(part);
  ok(r.results.get(o.id).status === 'error' && /on the body /.test(msg(r, o)) && vol().every((v, i) => near(v, was[i], 1e-3)), 'a distance that closes the hole names face and body, both kept: ' + msg(r, o));
}

section('Remove edge (MW.1393): a seam goes through one Merge faces step, a corner stays');
{
  const RE = await import(DEV + 'remove-edge.js');
  const plan = (r, ids, tol) => RE.planRemoveEdge({ faces: r.faces, edges: r.edges, mesh: r.mesh }, ids, tol);
  const ids = (r, fn) => r.edges.map((e, i) => (fn(e) ? i : -1)).filter((i) => i >= 0);
  const block = () => {
    const part = P.newPart('Block'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
    const r = build(part);
    P.addFeature(part, 'splitface', { faces: [refOf(r, r.faces.find((f) => f.n[1] > 0.999).name)], tool: { kind: 'base', name: 'right' } });
    return { part, b, r: build(part) };
  };
  const { part, r } = block();
  const tops = r.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.999);
  const seam = ids(r, (e) => tops.every((f) => e.faces.includes(f.name)));
  ok(okAll(r) && tops.length === 2 && seam.length === 1, `Split face: two tops and one seam (${tops.length}, ${seam.length}) ${why(r)}`);
  const p1 = plan(r, seam);
  ok(p1.faces.length === 2 && p1.removed === 1 && p1.corners === 0, `the seam: ${JSON.stringify([p1.faces.length, p1.removed, p1.corners])}`);
  const corner = ids(r, (e) => e.faces.includes(tops[0].name) && !e.faces.includes(tops[1].name));
  const p2 = plan(r, [corner[0]]);
  ok(!p2.faces.length && p2.corners === 1 && p2.removed === 0, 'a corner edge is refused');
  const p3 = plan(r, [seam[0], corner[0]]);
  ok(p3.removed === 1 && p3.corners === 1 && p3.faces.length === 2, 'a seam and a corner: one goes, one refused');
  const m = merge(part, { faces: p1.faces }); const r2 = build(part);
  ok(okAll(r2) && r2.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.999).length === 1 && near(r2.stats.volume, r.stats.volume) && closed(r2.mesh), 'the step makes one top: ' + msg(r2, m));
  const MI = await import(DEV + 'meshimport.js'), SR = await import(DEV + 'step/read.js');
  const { splitHoleStep } = await import('./step-split-fixture.mjs');
  const read = MI.repairMesh(MI.meshFromStep(SR.readStep(new TextEncoder().encode(splitHoleStep({})))));
  const sp = P.newPart('Split');
  P.addFeature(sp, 'import', { file: 'split-hole.step', mesh: MI.encodeMesh(read), units: 'mm', up: 'z', op: 'add' });
  const h = build(sp), walls = h.faces.filter((f) => f.type === 'cylinder');
  const down = ids(h, (e) => walls.every((f) => e.faces.includes(f.name)));
  const p4 = plan(h, [down[0]], read.tol);
  ok(walls.length === 2 && down.length === 2 && p4.faces.length === 2 && p4.removed === 2, `a split wall: one seam picked, both go (${down.length}, ${p4.removed})`);
  merge(sp, { faces: p4.faces }); const h2 = build(sp);
  ok(okAll(h2) && h2.faces.filter((f) => f.type === 'cylinder').length === 1 && !h2.edges.some((e) => e.type === 'line' && e.faces[0] === e.faces[1]) && h2.edges.length === h.edges.length - 4, `one round wall, no seam lines (${h.edges.length} → ${h2.edges.length} edges) ${why(h2)}`);
}

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
