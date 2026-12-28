#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-moveface.mjs — MW.790: the Move face feature (moveface.js, moveface-mesh.js) on the mesh kernel, in Node with manifold-3d.
 * Box 40 x 30 x 20 top 10 along its own direction and along X, a pocket floor 3 deeper (with a later step), a picked straight edge, a face cut
 * in two, a boss that rides on the face, the refusals, a parameter, suppress, save and open, the script round trip and damaged files.
 *   node tools/partcraft-test/test-moveface.mjs [--verbose]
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
const move = (part, r, name, props) => P.addFeature(part, 'moveface', { faces: [refOf(r, name)], ...props });
const t0 = Date.now();

section('1. Top of a 40 x 30 x 20 box, 10 along its own direction');
{
  const { part, b, r: r0 } = box();
  ok(near(r0.stats.volume, 24000), 'the box is 24000 mm³');
  const mf = move(part, r0, `${b.id}.end`, { distance: 10 });
  ok(mf.name === 'MoveFace1' && mf.dir === 'normal', 'a new step is MoveFace1, straight out');
  let r = build(part);
  ok(okAll(r), why(r));
  ok(near(r.stats.volume, 36000) && near(height(r), 30) && closed(r.mesh), `30 high, volume ${r.stats.volume}`);
  const top = face(r, `${b.id}.end`);
  ok(top && top.type === 'plane' && near(top.n[1], 1, 1e-9) && near(top.o[1], 30, 1e-6) && near(top.area, 1200), 'the moved face keeps its name, a plane at 30');
  ok(r.faces.filter((f) => /\.side:/.test(f.name) && f.type === 'plane' && near(f.n[1], 0, 1e-9)).length === 4, 'four walls, upright planes');
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' } });
  r = build(part); ok(r.results.get(sk.id).status === 'ok', 'a sketch on the moved face builds');
  ok(near(r.frames.get(sk.id).o[1], 30, 1e-6), 'and sits at the new height: ' + JSON.stringify(r.frames.get(sk.id).o));
  mf.distance = -5; r = build(part); ok(near(r.stats.volume, 18000) && near(height(r), 15), 'edit to -5: 15 high');
  mf.suppressed = true; r = build(part); ok(near(r.stats.volume, 24000), 'suppressed: the box');
  mf.suppressed = false; part.features.splice(part.features.indexOf(mf), 1); r = build(part); ok(near(r.stats.volume, 24000), 'deleted: the box');
}

section('2. The same face along X: the top slides');
{
  const { part, b, r: r0 } = box();
  move(part, r0, `${b.id}.end`, { dir: 'x', distance: 10 });
  const r = build(part);
  ok(okAll(r) && near(r.stats.volume, 24000) && near(height(r), 20) && closed(r.mesh), 'volume stays 24000: ' + r.stats.volume + ' ' + why(r));
  const sides = r.faces.filter((f) => /\.side:/.test(f.name));
  ok(sides.length === 4 && sides.every((f) => f.type === 'plane') && sides.filter((f) => Math.abs(f.n[1]) > 0.1).length === 2, 'the two walls across X lean, the two along it stay upright: ' + sides.map((f) => f.n.map((x) => x.toFixed(2)).join(',')).join(' | '));
  const top = face(r, `${b.id}.end`); ok(top && top.type === 'plane' && near(top.at[0], 10, 1e-6), 'the top slid 10');
}

section('A picked straight edge is the direction');
{
  const { part, b, r: r0 } = box();
  const up = r0.edges.find((e) => e.type === 'line' && near(Math.abs(e.b[1] - e.a[1]), 20));
  const mf = move(part, r0, `${b.id}.end`, { dir: { edge: B.edgeRef(up) }, distance: 4 });
  const r = build(part);
  ok(okAll(r) && near(r.stats.volume, 28800), 'along an upright edge: 4 higher, ' + r.stats.volume + ' ' + why(r));
  ok([...P.dependsOn(mf)].includes(b.id), 'the step depends on the edge\'s feature');
  const back = P.readPart(P.toJSON(part)); ok(near(build(back).stats.volume, 28800), 'reopened with the edge');
  const sc = SC.partToScript(part), rd = SC.scriptToPart(typeof sc === 'string' ? sc : sc.text), r3 = build(rd.part || rd);
  ok(near(r3.stats.volume, 28800), 'script round trip with the edge: ' + why(r3));
  mf.dir = { edge: { faces: [`${b.id}.end`, 'f99.side:1'] } }; const rz = build(part).results.get(mf.id);
  ok(rz.status !== 'ok', 'a missing edge is refused: ' + rz.message);
}

section('3. A pocket floor 3 deeper, a later step still builds');
{
  const part = P.newPart('Pocket'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
  const c = shape(part, 'box', { length: 10, width: 10, height: 8, op: 'cut', plane: { kind: 'face', feature: b.id, face: 'end' } });
  const r0 = build(part);
  ok(okAll(r0) && near(r0.stats.volume, 24000 - 800), 'block with a pocket 8 deep: ' + r0.stats.volume + ' ' + why(r0));
  const floor = r0.faces.find((f) => f.type === 'plane' && near(f.at[1], 12, 1e-6) && f.name.startsWith(c.id + '.'));
  ok(!!floor, 'the floor: ' + (floor && floor.name) + ' normal ' + (floor && floor.n));
  const mf = move(part, r0, floor.name, { distance: -3 });
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: c.id, face: floor.name.split('.')[1] } });
  let r = build(part);
  ok(okAll(r) && near(r.stats.volume, 24000 - 1100) && closed(r.mesh), 'pocket 11 deep: ' + r.stats.volume + ' ' + why(r));
  ok(face(r, floor.name) && near(face(r, floor.name).at[1], 9, 1e-6) && r.frames.get(sk.id) && near(r.frames.get(sk.id).o[1], 9, 1e-6), 'the floor keeps its name and the later sketch follows it to 9');
  mf.distance = -25; r = build(part);
  ok(r.results.get(mf.id).status === 'error' && /cut through/.test(r.results.get(mf.id).message) && near(r.stats.volume, 23200), 'floor pushed out of the bottom is refused: ' + r.results.get(mf.id).message);
  mf.distance = -12; r = build(part);
  ok(r.results.get(mf.id).status === 'error', 'floor exactly on the bottom is refused: ' + r.results.get(mf.id).message);
}

section('A sketch before the step stays; a leaning wall takes its sketch with it');
{
  const { part, b, r: r0 } = box();
  const early = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' } });
  move(part, r0, `${b.id}.end`, { dir: 'x', distance: 10 });
  const late = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' } });
  const r = build(part);
  ok(okAll(r) && near(r.frames.get(early.id).o[0], r0 && 0, 1e-6) && near(r.frames.get(late.id).o[0], 10, 1e-6), 'before: at 0, after: slid 10: ' + r.frames.get(early.id).o + ' / ' + r.frames.get(late.id).o);
  ok(near(build(part).frames.get(late.id).o[0], 10, 1e-6), 'the same on a second build');
}

section('A round hole in the face: along the axis it stays a cylinder');
{
  const part = P.newPart('Hole'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
  const c = shape(part, 'cylinder', { diameter: 10, height: 8, op: 'cut', plane: { kind: 'face', feature: b.id, face: 'end' } });
  const r0 = build(part);
  move(part, r0, `${b.id}.end`, { distance: 5 });
  const r = build(part);
  ok(okAll(r), why(r));
  ok(face(r, `${c.id}.side`)?.type === 'cylinder', 'the hole wall is still a cylinder: ' + face(r, `${c.id}.side`)?.type);
  ok(near(height(r), 25) && near(r.stats.volume - r0.stats.volume, (1200 - face(r, `${b.id}.end`).area) * 0 + face(r, `${b.id}.end`).area * 5, 0.05), `25 high, ${r.stats.volume.toFixed(2)} from ${r0.stats.volume.toFixed(2)}`);
}

section('A second face in the same plane stays (a top cut in two)');
{
  const part = P.newPart('Slot'); const b = shape(part, 'box', { length: 40, width: 30, height: 20 });
  shape(part, 'box', { length: 6, width: 40, height: 5, op: 'cut', plane: { kind: 'face', feature: b.id, face: 'end' } });
  const r0 = build(part);
  const tops = r0.faces.filter((f) => f.name === `${b.id}.end`);
  ok(tops.length === 2, 'the slot leaves two tops of one name: ' + tops.length);
  const mf = P.addFeature(part, 'moveface', { faces: [B.faceRef(tops[0])], distance: 3 });
  let r = build(part);
  ok(okAll(r) && near(r.stats.volume, r0.stats.volume + tops[0].area * 3), `only one half rose: ${r.stats.volume} ${why(r)}`);
  const after = r.faces.filter((f) => f.name === `${b.id}.end`);
  ok(after.length === 2 && after.every((f) => f.type === 'plane') && near(Math.max(...after.map((f) => f.o[1])), 23, 1e-6) && near(Math.min(...after.map((f) => f.o[1])), 20, 1e-6), 'both halves keep the name, at 23 and 20: ' + after.map((f) => f.o[1]));
  ok(mf.faces.length === 1, 'one face');
}

section('Refusals');
{
  const { part, b, r: r0 } = box();
  const bad = (props) => { const q = JSON.parse(JSON.stringify(part)); const f = P.addFeature(q, 'moveface', props); const rr = build(q); return { ...rr.results.get(f.id), vol: rr.stats.volume }; };
  const top = refOf(r0, `${b.id}.end`);
  let z = bad({ faces: [top], distance: 0 }); ok(z.status === 'error' && /zero/.test(z.message), 'zero: ' + z.message);
  z = bad({ faces: [top], distance: -25 }); ok(z.status === 'error' && near(z.vol, 24000), 'top through the bottom, nothing changes: ' + z.message);
  z = bad({ faces: [top], distance: -20 }); ok(z.status === 'error', 'top onto the bottom: ' + z.message);
  z = bad({ faces: [], distance: 5 }); ok(z.status === 'error' && /Pick/.test(z.message), 'no face: ' + z.message);
  z = bad({ faces: [top], dir: 'w', distance: 5 }); ok(z.status === 'error', 'a bad direction');
  const pc = P.newPart('Cyl'); const c = shape(pc, 'cylinder', { diameter: 20, height: 10 }); const rc = build(pc);
  const cz = move(pc, rc, `${c.id}.side`, { distance: 2 }); const rz = build(pc).results.get(cz.id);
  ok(rz.status === 'error' && /not flat/.test(rz.message), 'a cylinder wall: ' + rz.message);
}

section('Parameter, save and open, script, damaged files');
{
  const { part, b, r: r0 } = box();
  const sf = move(part, r0, `${b.id}.end`, { distance: 10 });
  const PP = await import(DEV + 'params-part.js');
  part.params = { vars: [{ name: 'k', expr: '2' }], links: [{ target: `${sf.id}.distance`, expr: 'k*3' }] };
  PP.applyPartParams(part);
  let r = build(part); ok(sf.distance === 6 && near(r.stats.volume, 31200), `equation k*3: ${sf.distance}, ${r.stats.volume}`);
  part.params = { vars: [], links: [] }; sf.distance = 10; sf.dir = 'z'; r = build(part);
  const v = r.stats.volume;
  const j = JSON.parse(P.toJSON(part));
  ok(j.version === 106 && P.VERSION >= 106, `file version ${j.version}`);
  ok(near(build(P.readPart(JSON.stringify(j))).stats.volume, v, 1e-6), 'reopened');
  const sc = SC.partToScript(part), text = typeof sc === 'string' ? sc : sc.text;
  ok(/moveface/.test(text), 'the script writes the step');
  const rd = SC.scriptToPart(text), p3 = rd.part || rd, g = p3.features.find((x) => x.type === 'moveface');
  ok(near(build(p3).stats.volume, v, 1e-6) && g.dir === 'z' && g.distance === 10, 'script read back');
  for (const [what, edit] of [['direction', (f) => { f.dir = 'w'; }], ['distance', (f) => { f.distance = 'x'; }], ['face name', (f) => { f.faces = [{ name: '../x' }]; }], ['two faces', (f) => { f.faces = [f.faces[0], f.faces[0]]; }], ['edge', (f) => { f.dir = { edge: { faces: ['f1.end'] } }; }]]) {
    const badj = JSON.parse(JSON.stringify(j)); edit(badj.features.find((f) => f.type === 'moveface'));
    let msg = ''; try { P.readPart(JSON.stringify(badj)); } catch (e) { msg = e.message; }
    ok(msg.length > 0, `a bad ${what} is refused when opening ("${msg}")`);
  }
  ok(P.fileVersion(box().part) === 8, 'a part without the step is written as before');
}
section('Exact Solids: the rule');
{
  const KB = await import(DEV + 'krn-build.js');
  ok(!KB.KRN_BUILT.has('moveface'), 'moveface is not in KRN_BUILT: Exact Solids builds the part with the default kernel and says so');
}
section('MW.1494: faces on three bodies in one step');
const SK = await import(DEV + 'sketch.js'), BS = await import(DEV + 'body-shells.js');
const three = () => {
  const part = P.newPart('Three');
  const ex = [[0, 40, 30, 20], [60, 90, 20, 10], [110, 130, 20, 15]].map(([x0, x1, y1, d]) => {
    const s = SK.newSketch(); SK.addRect(s, [x0, 0], [x1, y1]);
    return P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }).id, depth: d });
  });
  return { part, ex, r: build(part) };
};
const vols = (part, r) => BS.listBodies(part, r).map((x) => x.volume);
const is = (got, want) => got.length === want.length && want.every((v, i) => Math.abs(got[i] - v) <= 1e-5 * Math.abs(v));
const sideOf = (r, id, k, sign) => r.faces.find((f) => P.nameFeatures(f.name)[0] === id && f.type === 'plane' && sign * f.n[k] > 0.9);
const xmin = (r) => { let lo = 1e9; for (let i = 0; i < r.mesh.positions.length; i += 3) lo = Math.min(lo, r.mesh.positions[i]); return lo; };
const msg = (r, f) => r.results.get(f.id).status + ': ' + (r.results.get(f.id).message || r.results.get(f.id).warning || '');
const V0 = [24000, 6000, 6000];
{
  const { part, ex, r: r0 } = three();
  ok(okAll(r0) && is(vols(part, r0), V0), 'three bodies: ' + vols(part, r0));
  const tops = ex.map((e) => refOf(r0, `${e.id}.end`));
  const mf = P.addFeature(part, 'moveface', { faces: tops, dir: 'y', distance: 5 });
  let r = build(part);
  ok(okAll(r) && is(vols(part, r), [30000, 9000, 8000]) && closed(r.mesh) && near(xmin(r), 0), 'each grows by its top x 5: ' + vols(part, r) + ' ' + why(r));
  const info = r.results.get(mf.id).info.movedFace;
  ok(info.faces.length === 3 && info.bodies?.length === 3 && info.face === tops[2].name && near(info.area, 2200), 'the step says three faces and three bodies');
  mf.distance = 8; r = build(part); ok(is(vols(part, r), [33600, 10800, 9200]), 'edited to 8: ' + vols(part, r));
  mf.dir = 'normal'; mf.distance = 5; r = build(part); ok(is(vols(part, r), [30000, 9000, 8000]), 'straight out of each face: ' + why(r));
  const j = JSON.parse(P.toJSON(part));
  ok(j.version === 207 && P.VERSION >= 207, 'a many-face step saves as 207: ' + j.version);
  ok(is(vols(part, build(P.readPart(JSON.stringify(j)))), [30000, 9000, 8000]), 'reopened');
  const sc = SC.partToScript(part), rd = SC.scriptToPart(typeof sc === 'string' ? sc : sc.text), p3 = rd.part || rd;
  ok(p3.features.find((x) => x.type === 'moveface')?.faces.length === 3 && near(build(p3).stats.volume, 47000, 1), 'script round trip');
  // a move through the opposite face of the second body names it and changes nothing
  mf.dir = 'y'; mf.distance = -12; r = build(part);
  ok(r.results.get(mf.id).status === 'error' && /Refused at Extrude2 end face, on the body /.test(msg(r, mf)) && is(vols(part, r), V0), 'through the bottom of body 2: ' + msg(r, mf));
  mf.faces = [tops[0], tops[0]]; mf.distance = 5;
  let bad = ''; try { P.readPart(P.toJSON(part)); } catch (e) { bad = e.message; }
  ok(bad.length > 0, 'the same face twice is refused when opening');
}
{
  const { part, ex, r: r0 } = three();
  const sides = ex.map((e) => sideOf(r0, e.id, 0, 1));
  P.addFeature(part, 'moveface', { faces: sides.map((f) => B.faceRef(f)), dir: 'x', distance: 5 });
  const r = build(part);
  ok(okAll(r) && is(vols(part, r), [27000, 7000, 7500]), 'the three +X faces along X: ' + vols(part, r) + ' ' + why(r));
}
{
  const { part, ex, r: r0 } = three();
  P.addFeature(part, 'moveface', { faces: [refOf(r0, `${ex[0].id}.end`), B.faceRef(sideOf(r0, ex[0].id, 0, 1))], distance: 5 });
  const r = build(part);
  ok(okAll(r) && closed(r.mesh) && is(vols(part, r), [45 * 25 * 30, 6000, 6000]), 'two faces sharing an edge, straight out: ' + vols(part, r) + ' ' + why(r));
}

section('MW.1494: Turn');
{
  const { part, ex, r: r0 } = three();
  const tops = ex.map((e) => refOf(r0, `${e.id}.end`));
  const mf = P.addFeature(part, 'moveface', { faces: tops, turn: { axis: 'x', angle: 10 } });
  let r = build(part);
  // the axis runs along X through the middle of the first top (height 20, z = the first face's middle): each top tilts about that one line
  ok(okAll(r) && closed(r.mesh), 'turned: ' + why(r));
  const t10 = Math.tan(10 * Math.PI / 180);
  ok(tops.every((x) => { const f = face(r, x.name); return f && f.type === 'plane' && near(Math.acos(f.n[1]) * 180 / Math.PI, 10, 1e-3); }), 'each top tilts 10 degrees');
  ok(near(vols(part, r)[0], 24000, 1), 'turning about its own middle keeps body 1: ' + vols(part, r)[0]);
  const j = JSON.parse(P.toJSON(part)), g = j.features.find((x) => x.type === 'moveface');
  const back = P.readPart(JSON.stringify(j)).features.find((x) => x.type === 'moveface');
  ok(j.version === 207 && g.turn.angle === 10 && back.turn.axis === 'x' && back.dir === undefined && back.distance === undefined, 'saved as a turn, 207; reading drops the move values: ' + JSON.stringify(back));
  ok(near(build(P.readPart(JSON.stringify(j))).stats.volume, r.stats.volume, 1e-4), 'reopened');
  const sc = SC.partToScript(part), rd = SC.scriptToPart(typeof sc === 'string' ? sc : sc.text), p3 = rd.part || rd;
  ok(near(build(p3).stats.volume, r.stats.volume, 1e-4), 'script round trip of a turn: ' + why(build(p3)));
  mf.turn = { axis: 'z', angle: 10 }; r = build(part); ok(okAll(r) && closed(r.mesh), 'about Z: ' + why(r));
  mf.turn = { axis: 'y', angle: 10 }; r = build(part);
  ok(/faces along the turn axis/.test(msg(r, mf)) && is(vols(part, r), V0), 'about the face normal is refused: ' + msg(r, mf));
  const up = r0.edges.find((e) => e.type === 'line' && near(Math.abs(e.b[0] - e.a[0]), 40));
  mf.turn = { axis: { edge: B.edgeRef(up) }, angle: -8 }; r = build(part);
  ok(okAll(r) && closed(r.mesh), 'about a picked edge: ' + why(r));
  ok([...P.dependsOn(mf)].includes(ex[0].id), 'depends on the edge\'s feature');
  const pt = P.addFeature(part, 'point', { mode: 'xyz', x: 0, y: 20, z: 0 });
  part.features.splice(part.features.indexOf(pt), 1); part.features.splice(part.features.indexOf(mf), 0, pt);
  mf.turn = { axis: 'x', angle: 10, through: { kind: 'ref', feature: pt.id } }; r = build(part);
  ok(okAll(r) && closed(r.mesh) && [...P.dependsOn(mf)].includes(pt.id), 'through a reference point: ' + why(r) + ' ' + r.stats.volume);
  mf.turn = { axis: 'x', angle: 60 }; r = build(part);
  ok(r.results.get(mf.id).status === 'error' && /on the body/.test(msg(r, mf)) && is(vols(part, r), V0), 'a tilt that folds a wall names face and body, all kept: ' + msg(r, mf));
  mf.turn = { axis: 'x', angle: 0 }; r = build(part); ok(/zero degrees/.test(msg(r, mf)), 'zero angle');
  mf.turn = { axis: 'x', angle: 61 }; let bad = ''; try { P.readPart(P.toJSON(part)); } catch (e) { bad = e.message; }
  ok(bad.length > 0, '61 degrees is refused when opening: ' + bad);
}
{
  const { part, b, r: r0 } = box();
  move(part, r0, `${b.id}.end`, { distance: 1 });
  ok(P.fileVersion(part) === 106, 'one face, no turn: still 106');
}
section('MW.1583: Copy a hole or a pocket to a new place (an opened STEP plate and a modelled one)');
{
  const S = await import(DEV + 'sketch.js'), SE = await import(DEV + 'step-exact.js'), MI = await import(DEV + 'meshimport.js'), RD = await import(DEV + 'step/read.js');
  const front = { kind: 'base', name: 'front' };
  const sketchOn = (part, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: front, sketch: s }); };
  const plate = () => { const part = P.newPart('Plate'); const a = sketchOn(part, (s) => S.addRect(s, [0, 0], [100, 60])); P.addFeature(part, 'extrude', { sketch: a.id, depth: 8 }); return part; };
  const hole = (part, pt, props) => { const k = sketchOn(part, (s) => S.addPoint(s, pt[0], pt[1])); return P.addFeature(part, 'hole', { sketch: k.id, reverse: true, ...props }); };
  const pocket = (part, a, b, depth) => { const k = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: part.features.find((f) => f.type === 'extrude').id, face: 'end' }, sketch: (() => { const s = S.newSketch(); S.addRect(s, a, b); return s; })() }); return P.addFeature(part, 'extrude', { sketch: k.id, depth, op: 'cut' }); };
  const asImport = (part) => {
    const r = build(part);
    if (!okAll(r)) throw new Error('setup: ' + why(r));
    const fixed = MI.repairMesh(MI.meshFromStep(RD.readStep(new TextEncoder().encode(SE.stepExact(r, 'x', { segments: 64 }).text))));
    const imp = P.newPart('Imported');
    P.addFeature(imp, 'import', { file: 'x.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
    return imp;
  };
  const ref = (f) => ({ name: f.name, at: f.at.map((v) => +v.toFixed(6)) });
  const walls = (r) => r.faces.filter((f) => f.type === 'cylinder');
  const radii = (r) => walls(r).map((f) => +f.r.toFixed(3)).sort((a, b) => a - b);
  const copy = (part, faces, props) => P.addFeature(part, 'moveface', { faces, copy: true, x: 0, y: 0, z: 0, angle: 0, axis: 'face', ...props });
  const msg = (r, f) => r.results.get(f.id).message || r.results.get(f.id).warning || '';
  // counterbored through hole (d 6, counterbore 11 deep 3) and a blind 10 x 10 pocket 4 deep
  const made = plate(); hole(made, [20, 15], { kind: 'cbore', d: 6, cboreD: 11, cboreDepth: 3, through: true }); pocket(made, [60, 30], [70, 40], 4);
  const holeV = Math.PI * (9 * 8 + (30.25 - 9) * 3), pocketV = 400, plateV = 48000;
  const imp = asImport(made), r0 = build(imp);
  const wall = ref(walls(r0).find((f) => near(f.r, 3, 1e-3)));
  const shoulder = ref(r0.faces.find((f) => f.type === 'plane' && near(f.o[2], 3, 1e-6)));
  const picks = [wall, ref(walls(r0).find((f) => near(f.r, 5.5, 1e-3))), shoulder];
  const h = copy(imp, picks, { x: 30, y: 12 });
  let r = build(imp);
  ok(r.results.get(h.id).status === 'ok' && !r.results.get(h.id).warning && closed(r.mesh), 'the wall, counterbore and floor build: ' + msg(r, h));
  ok(JSON.stringify(radii(r)) === '[3,3,5.5,5.5]', 'two holes of the same diameters: ' + JSON.stringify(radii(r)));
  ok(near(r.stats.volume, plateV - 2 * holeV - pocketV, plateV * 1e-3) && r.stats.genus === 2, `volume ${r.stats.volume.toFixed(2)} against ${(plateV - 2 * holeV - pocketV).toFixed(2)}, genus ${r.stats.genus}`);
  const axes = walls(r).filter((f) => near(f.r, 3, 1e-3)).map((f) => f.axis.o.slice(0, 2).map((v) => +v.toFixed(2)).join(' ')).sort();
  ok(JSON.stringify(axes) === JSON.stringify(['20 15', '50 27']), 'the copy is 30 along X and 12 along Y: ' + JSON.stringify(axes));
  const info = r.results.get(h.id).info.copiedFaces;
  ok(info.faces === 3 && info.ghost.length === 1 && info.ghost[0].op === 'cut' && near(info.center[0], 20, 1e-6) && near(info.sit[2], 1, 1e-9), 'the step says what it copies: ' + info.faces + ' ' + JSON.stringify(info.center) + ' ' + JSON.stringify(info.sit));
  // the pocket: pick its floor
  const floor = ref(build(imp).faces.find((f) => f.type === 'plane' && near(f.o[2], 4, 1e-6) && near(f.n[2], 1, 1e-9)));
  const pk = copy(imp, [floor], { x: -25, y: 8 }); r = build(imp);
  ok(r.results.get(pk.id).status === 'ok' && near(r.stats.volume, plateV - 2 * holeV - 2 * pocketV, plateV * 1e-3), 'a blind pocket from its floor: ' + msg(r, pk) + ' ' + r.stats.volume.toFixed(2));
  ok(r.faces.filter((f) => f.type === 'plane' && near(f.o[2], 4, 1e-6) && f.n[2] > 0.9).length === 2, 'two pocket floors at the same depth');
  pk.suppressed = true;
  // refusals: nothing changes
  const keep = build(imp).stats.volume;
  for (const [props, re, what] of [[{ x: 500, y: 0 }, /off the body/, 'far off the plate'], [{ x: 79, y: 0 }, /partly/, 'over the edge'], [{ x: 4, y: 0 }, /merge/, 'over the original'],
    [{ x: 30, y: 12, z: 3 }, /off the body|partly/, 'lifted off the face'], [{ x: 45, y: 20 }, /partly|off/, 'into the pocket']]) {
    Object.assign(h, { x: 0, y: 0, z: 0 }, props); r = build(imp);
    ok(r.results.get(h.id).status === 'error' && re.test(msg(r, h)) && near(r.stats.volume, plateV - holeV - pocketV, plateV * 1e-3), what + ' is refused, nothing changed: ' + msg(r, h));
    ok(!!r.results.get(h.id).info?.copiedFaces, what + ': the refused step still carries the shape to draw');
  }
  Object.assign(h, { x: 0, y: 0, z: 0 }); r = build(imp);
  ok(r.results.get(h.id).status === 'ok' && /still on the original/.test(r.results.get(h.id).warning) && near(r.stats.volume, plateV - holeV - pocketV, plateV * 1e-3), 'no move yet: said, nothing changed');
  Object.assign(h, { x: 30, y: 12 }); pk.suppressed = false;
  // file, parameters, script, suppress
  const j = JSON.parse(P.toJSON(imp)), g = j.features.find((f) => f.id === h.id);
  const back = P.readPart(JSON.stringify(j)), bg = back.features.find((f) => f.id === h.id);
  ok(j.version === 225 && j.version <= P.VERSION && g.copy === true && g.x === 30 && g.y === 12 && g.axis === 'face' && bg.copy === true && bg.x === 30 && bg.dir === undefined && bg.distance === undefined, 'the file takes the new number and the new fields: ' + j.version + ' ' + JSON.stringify(bg));
  ok(near(build(back).stats.volume, build(imp).stats.volume, 1e-6) && JSON.stringify(P.readPart(P.toJSON(back)).features.find((f) => f.id === h.id)) === JSON.stringify(back.features.find((f) => f.id === h.id)), 'reopened, builds the same');
  for (const edit of [(f) => { f.x = 'a'; }, (f) => { f.axis = 'q'; }, (f) => { f.copy = 'yes'; }, (f) => { delete f.angle; }]) {
    const badj = JSON.parse(JSON.stringify(j)); edit(badj.features.find((f) => f.id === h.id));
    let m = ''; try { P.readPart(JSON.stringify(badj)); } catch (e) { m = e.message; }
    ok(!!m, 'a damaged copy step is refused when opening: ' + m);
  }
  h.suppressed = true; ok(walls(build(imp)).length === 2, 'suppressed: one hole again'); h.suppressed = false;
  // a modelled part goes to a script and back with the copy step
  const mp = plate(); hole(mp, [20, 15], { kind: 'simple', d: 6, through: true });
  const mc = copy(mp, [ref(walls(build(mp))[0])], { x: 30, y: 12, angle: 45, axis: 'z' }), mr = build(mp);
  const sc = SC.partToScript(mp), rd = SC.scriptToPart(typeof sc === 'string' ? sc : sc.text), sp = rd.part || rd, sg = sp.features.find((f) => f.type === 'moveface');
  ok(mr.results.get(mc.id).status === 'ok' && sg?.copy === true && sg.x === 30 && sg.y === 12 && sg.angle === 45 && near(build(sp).stats.volume, mr.stats.volume, 1e-4), 'script round trip of a copy: ' + why(build(sp)) + ' ' + JSON.stringify(sg));
  // a slot turned 90 degrees lies across
  const sm = plate(); pocket(sm, [10, 10], [30, 16], 4);
  const slot = asImport(sm), rs = build(slot);
  const sf = ref(rs.faces.find((f) => f.type === 'plane' && near(f.o[2], 4, 1e-6) && f.n[2] > 0.9));
  const t = copy(slot, [sf], { x: 40, y: 15, angle: 90 }); r = build(slot);
  const fl = r.faces.filter((f) => f.type === 'plane' && near(f.o[2], 4, 1e-6) && f.n[2] > 0.9);
  const spans = fl.map((f) => { let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let i = 0; i < r.mesh.triFace.length; i++) if (r.faces[r.mesh.triFace[i]] === f) for (let k = 0; k < 3; k++) for (let a = 0; a < 2; a++) { const v = r.mesh.positions[r.mesh.indices[i * 3 + k] * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return (hi[0] - lo[0]).toFixed(1) + 'x' + (hi[1] - lo[1]).toFixed(1); }).sort();
  ok(r.results.get(t.id).status === 'ok' && JSON.stringify(spans) === '["20.0x6.0","6.0x20.0"]' && near(r.stats.volume, plateV - 2 * 480, plateV * 1e-3), 'turned 90 the copy lies across: ' + JSON.stringify(spans) + ' ' + msg(r, t));
  // a boss is added, not cut
  const bm = plate(); const top = { kind: 'face', feature: bm.features[1].id, face: 'end' };
  const bs = P.addFeature(bm, 'sketch', { plane: top, sketch: (() => { const s = S.newSketch(); S.addCircle(s, [20, 20], 5); return s; })() });
  P.addFeature(bm, 'extrude', { sketch: bs.id, depth: 6 });
  const rb = build(bm), bwall = ref(walls(rb)[0]);
  const bc = copy(bm, [bwall], { x: 40 }); r = build(bm);
  ok(r.results.get(bc.id).status === 'ok' && r.results.get(bc.id).info.copiedFaces.ghost[0].op === 'add' && near(r.stats.volume, plateV + 2 * Math.PI * 25 * 6, plateV * 1e-3), 'a boss is copied as material added: ' + msg(r, bc) + ' ' + r.stats.volume.toFixed(2));
  // the old Move face is as it was, and still refuses a round wall
  const old = P.addFeature(bm, 'moveface', { faces: [bwall], dir: 'normal', distance: 2 }); bc.suppressed = true; r = build(bm);
  ok(r.results.get(old.id).status === 'error' && /Offset face/.test(msg(r, old)), 'without Copy a round wall is refused: ' + msg(r, old));
}
section('MW.1672: curved faces, a free direction, and a whole hole or boss');
{
  const S = await import(DEV + 'sketch.js');
  const front = { kind: 'base', name: 'front' };
  const sk = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
  // 60 x 40 x 10 plate (thickness along Z), a through hole of 8 near a corner
  const plate = () => { const part = P.newPart('Plate'); const a = sk(part, front, (s) => S.addRect(s, [0, 0], [60, 40])); P.addFeature(part, 'extrude', { sketch: a.id, depth: 10 }); return part; };
  const holed = () => { const part = plate(); const k = sk(part, front, (s) => S.addPoint(s, 10, 10)); P.addFeature(part, 'hole', { sketch: k.id, reverse: true, kind: 'simple', d: 8, through: true }); return part; };
  const walls = (r) => r.faces.filter((f) => f.type === 'cylinder');
  const ref = (f) => B.faceRef(f);
  const msg = (r, f) => r.results.get(f.id).message || r.results.get(f.id).warning || '';
  const mv = (part, faces, props) => P.addFeature(part, 'moveface', { faces, ...props });
  const axisAt = (r) => walls(r).map((f) => f.axis.o.slice(0, 2).map((v) => +v.toFixed(3)).join(' ')).join(';');
  const part = holed(), r0 = build(part), V0 = r0.stats.volume;
  const wall = ref(walls(r0)[0]);
  const h = mv(part, [wall], { dir: 'x', distance: 12 });
  let r = build(part);
  ok(r.results.get(h.id).status === 'ok' && near(r.stats.volume, V0, 0.01) && closed(r.mesh), 'the hole 12 along X, volume as before: ' + r.stats.volume.toFixed(2) + ' ' + msg(r, h));
  ok(walls(r).length === 1 && walls(r)[0].name === wall.name && axisAt(r) === '22 10', 'still one round hole of the same name, axis at 22 10: ' + axisAt(r) + ' ' + walls(r).map((f) => f.name));
  ok(r.results.get(h.id).info.movedFace.whole >= 1, 'moved as a whole shape');
  const flat = r.faces.filter((f) => f.type === 'plane');
  ok(flat.length === 6 && flat.every((f) => f.name), 'the old place is flat again: six named planes, ' + flat.length);
  h.distance = 30; r = build(part); ok(r.results.get(h.id).status === 'ok' && axisAt(r) === '40 10' && near(r.stats.volume, V0, 0.01), '30: rebuilt: ' + axisAt(r) + ' ' + msg(r, h));
  h.distance = 200; r = build(part); ok(r.results.get(h.id).status === 'error' && /off the body/.test(msg(r, h)) && near(r.stats.volume, V0, 0.01) && axisAt(r) === '10 10', '200 is off the body, nothing changed: ' + msg(r, h));
  h.distance = 47; r = build(part); ok(r.results.get(h.id).status === 'error' && /partly/.test(msg(r, h)) && near(r.stats.volume, V0, 0.01), 'out through the side is refused: ' + msg(r, h));
  ok(!!r.results.get(h.id).info?.movedFace?.at, 'a refused step still says where the faces are');
  h.distance = 3; r = build(part); ok(r.results.get(h.id).status === 'ok' && axisAt(r) === '13 10', 'a short move over its old place: ' + axisAt(r) + ' ' + msg(r, h));
  // a later step on the moved hole's rim still finds it
  h.distance = 12; r = build(part);
  const rim = r.edges.find((e) => e.type === 'circle' && e.faces.includes(wall.name));
  const fil = P.addFeature(part, 'chamfer', { edges: [B.edgeRef(rim)], d: 1 });
  h.distance = 30; r = build(part);
  ok(r.results.get(fil.id).status === 'ok' && r.stats.volume < V0 - 1, 'a chamfer on the rim follows the hole: ' + msg(r, fil));
  fil.suppressed = true; part.features.splice(part.features.indexOf(fil), 1);
  // along its own axis: the warp
  Object.assign(h, { dir: 'z', distance: 3 }); r = build(part);
  ok(r.results.get(h.id).status !== 'ok' || closed(r.mesh), 'along its axis: ' + r.results.get(h.id).status + ' ' + msg(r, h));
  // By X, Y, Z
  delete h.distance; h.dir = { v: [12, 5, 0] }; r = build(part);
  ok(r.results.get(h.id).status === 'ok' && axisAt(r) === '22 15' && near(r.stats.volume, V0, 0.01), 'by 12, 5, 0: ' + axisAt(r) + ' ' + msg(r, h));
  h.dir = { v: [0, 0, 0] }; r = build(part); ok(r.results.get(h.id).status === 'ok' && /step waits/.test(msg(r, h)) && near(r.stats.volume, V0, 0.01), 'no move yet: waits: ' + msg(r, h));
  h.dir = { v: [12, 0, 0] };
  const j = JSON.parse(P.toJSON(part)), g = j.features.find((f) => f.id === h.id), back = P.readPart(JSON.stringify(j));
  ok(j.version === P.VERSION && j.version > 241 && g.dir.v.join() === '12,0,0' && g.distance === undefined && back.features.find((f) => f.id === h.id).distance === undefined && near(build(back).stats.volume, build(part).stats.volume, 1e-6), 'saved and reopened: version ' + j.version + ' ' + JSON.stringify(g.dir));
  for (const edit of [(f) => { f.dir = { v: [1, 2] }; }, (f) => { f.dir = { v: [1, 2, 'a'] }; }, (f) => { f.dir = { v: [2e5, 0, 0] }; }]) {
    const bad = JSON.parse(JSON.stringify(j)); edit(bad.features.find((f) => f.id === h.id));
    let m = ''; try { P.readPart(JSON.stringify(bad)); } catch (e) { m = e.message; }
    ok(!!m, 'a damaged vector is refused: ' + m);
  }
  const sc = SC.partToScript(part), rd = SC.scriptToPart(typeof sc === 'string' ? sc : sc.text), sp = rd.part || rd, sg = sp.features.find((f) => f.type === 'moveface');
  ok(sg?.dir?.v?.[0] === 12 && near(build(sp).stats.volume, V0, 0.01), 'script round trip: ' + JSON.stringify(sg?.dir));
  // parameter driven
  const PP = await import(DEV + 'params-part.js');
  ok(!!PP.resolveTarget(part, h.id + '.vx') && !PP.resolveTarget(part, h.id + '.distance'), 'By X is a parameter field, distance is not');
  // an equation drives By X
  { const PR = await import(DEV + 'params.js'), q = holed(), q0 = build(q), m = mv(q, [ref(walls(q0)[0])], { dir: { v: [1, 0, 0] } }), pp = PR.emptyParams();
    const set = PR.setLink(pp, PP.partAdapter, q, m.id + '.vx', '10 + 8'); q.params = pp; PP.applyPartParams(q);
    const q1 = build(q);
    ok(set.ok && m.dir.v[0] === 18 && axisAt(q1) === '28 10', 'an equation drives By X: ' + JSON.stringify(m.dir.v) + ' ' + axisAt(q1) + ' ' + (set.error || '')); }
  // a fillet face by X, Y, Z
  const pf = plate(), rf0 = build(pf);
  const upright = rf0.edges.find((e) => e.type === 'line' && near(e.a[0], 60) && near(e.b[0], 60) && near(e.a[1], 40) && near(e.b[1], 40));
  P.addFeature(pf, 'fillet', { edges: [B.edgeRef(upright)], r: 6 });
  const rf = build(pf), round = walls(rf)[0];
  const fm = mv(pf, [ref(round)], { dir: { v: [3, 2, 0] } });
  r = build(pf);
  const fi = r.results.get(fm.id).info?.movedFace;
  ok(r.results.get(fm.id).status === 'ok' && closed(r.mesh) && !fi.whole, 'the round face moves by 3, 2: ' + msg(r, fm));
  ok(fi.beside.length >= 2 && fi.beside.some((x) => x.did === 'leaned' || x.did === 'bent'), 'the walls beside it are named: ' + JSON.stringify(fi.beside));
  ok(walls(r).length === 1 && near(walls(r)[0].r, 6, 1e-6) && near(walls(r)[0].axis.o[0], round.axis.o[0] + 3, 1e-6) && near(walls(r)[0].axis.o[1], round.axis.o[1] + 2, 1e-6), 'the same cylinder, shifted: ' + JSON.stringify(walls(r).map((f) => [f.r, f.axis.o])));
  Object.assign(fm, { dir: 'normal', distance: 2 }); r = build(pf);
  ok(r.results.get(fm.id).status === 'error' && /Offset face/.test(msg(r, fm)), 'a round wall straight out still goes to Offset face: ' + msg(r, fm));
  Object.assign(fm, { dir: { v: [-70, 0, 0] } }); delete fm.distance; r = build(pf);
  ok(r.results.get(fm.id).status === 'error' && near(r.stats.volume, rf.stats.volume, 1e-6), 'a move that flips triangles is refused: ' + msg(r, fm));
  // the top face by 5, 0, 4 equals X 5 then Z 4
  const a = plate(), ra = build(a), topRef = ref(ra.faces.find((f) => f.type === 'plane' && near(f.o[2], 10) && f.n[2] > 0.9));
  const one = JSON.parse(JSON.stringify(a)); mv(one, [topRef], { dir: { v: [5, 0, 4] } });
  const two = JSON.parse(JSON.stringify(a)); mv(two, [topRef], { dir: 'x', distance: 5 });
  const t1 = build(two); mv(two, [ref(t1.faces.find((f) => f.type === 'plane' && near(f.o[2], 10) && f.n[2] > 0.9))], { dir: 'z', distance: 4 });
  const o1 = build(one), o2 = build(two);
  ok(okAll(o1) && okAll(o2) && near(o1.stats.volume, o2.stats.volume, 1e-3) && near(o1.stats.volume, 33600, 0.01) && JSON.stringify(o1.stats.bbox) === JSON.stringify(o2.stats.bbox), 'one step = two steps: ' + o1.stats.volume + ' ' + o2.stats.volume + ' ' + why(o1));
  ok(o1.results.get(one.features.at(-1).id).info.movedFace.beside.filter((x) => x.did === 'leaned').length === 2, 'two walls leaned: ' + JSON.stringify(o1.results.get(one.features.at(-1).id).info.movedFace.beside));
  // a boss: its wall up, and along the plate (whole)
  const bm = plate(); const bs = sk(bm, { kind: 'face', feature: bm.features[1].id, face: 'end' }, (s) => S.addCircle(s, [20, 20], 5));
  P.addFeature(bm, 'extrude', { sketch: bs.id, depth: 6 });
  const rb = build(bm), bwall = ref(walls(rb)[0]);
  const up = mv(bm, [bwall], { dir: 'z', distance: 6 }); r = build(bm);
  const area = (rb.stats.volume - 24000) / 6;
  ok(r.results.get(up.id).status === 'ok' && near(r.stats.volume, rb.stats.volume + area * 6, 0.1) && near(r.stats.bbox.max[2], 22, 1e-6) && closed(r.mesh), 'the post is 6 taller: ' + r.stats.volume.toFixed(2) + ' ' + JSON.stringify(r.stats.bbox.max) + ' ' + msg(r, up));
  Object.assign(up, { dir: 'x', distance: 25 }); r = build(bm);
  ok(r.results.get(up.id).status === 'ok' && near(r.stats.volume, rb.stats.volume, 0.1) && axisAt(r) === '45 20', 'the post moved 25 along X as a whole: ' + axisAt(r) + ' ' + msg(r, up));
  // a sphere end and a cone
  for (const [kind, props] of [['sphere', { diameter: 20 }], ['cone', { diameter: 20, diameter2: 8, height: 10 }]]) {
    const p = P.newPart(kind); shape(p, kind, props); const q = build(p), curved = q.faces.find((f) => f.type === kind);
    if (!curved) { ok(false, kind + ': no such face ' + q.faces.map((f) => f.type)); continue; }
    const m = mv(p, [ref(curved)], { dir: { v: [1, 1, 0] } }); const q2 = build(p);
    ok(q2.results.get(m.id).status === 'ok' && q2.faces.some((f) => f.type === kind), kind + ' face moved, still a ' + kind + ': ' + msg(q2, m) + ' ' + q2.faces.map((f) => f.type));
    const n = mv(p, [ref(curved)], { dir: 'normal', distance: 1 }); m.suppressed = true; const q3 = build(p);
    ok(q3.results.get(n.id).status === 'error' && /straight out/.test(msg(q3, n)), kind + ' straight out is refused: ' + msg(q3, n));
  }
  // two bodies in one step
  const two2 = P.newPart('Two');
  for (const x0 of [0, 30]) { const k = sk(two2, front, (s) => S.addRect(s, [x0, 0], [x0 + 10, 10])); P.addFeature(two2, 'extrude', { sketch: k.id, depth: 10 }); }
  let q = build(two2);
  const tops = q.faces.filter((f) => /\.end$/.test(f.name));
  if (tops.length === 2) {
    const m = mv(two2, tops.map(ref), { dir: { v: [1, 2, 0] } }); const q2 = build(two2);
    ok(q2.results.get(m.id).status === 'ok', 'two faces on two shapes in one step: ' + msg(q2, m));
  } else ok(false, 'two-body setup gave ' + tops.length + ' tops');
}
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
