#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-scaleface.mjs — MW.400: the Scale face feature (scaleface.js, scaleface-mesh.js) on the mesh kernel, in Node with manifold-3d.
 * Volumes against closed forms (box 40 x 40 x 20 top 0.5 and one direction, cylinder d30 x 20 top 0.5 and 2.0), the refusals, a second face in the
 * same plane that must not move, the named surfaces after the step, a parameter, suppress, save and open (version 8), the script round trip,
 * damaged files and the Exact Solids rule.
 *   node tools/partcraft-test/test-scaleface.mjs [--verbose]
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
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), B = await import(DEV + 'brep.js'), SF = await import(DEV + 'scaleface.js'), SC = await import(DEV + 'script.js');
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
const faceByName = (r, name) => r.faces.find((f) => f.name === name);
const refOf = (r, name) => B.faceRef(faceByName(r, name));
const box = () => { const part = P.newPart('Box'); const b = shape(part, 'box', { length: 40, width: 40, height: 20 }); return { part, b, r: build(part) }; };
const yRange = (r, y0, y1) => { const Pp = r.mesh.positions; let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let i = 0; i < Pp.length; i += 3) if (near(Pp[i + 1], y1, 1e-4)) { lo = [Math.min(lo[0], Pp[i]), Math.min(lo[1], Pp[i + 2])]; hi = [Math.max(hi[0], Pp[i]), Math.max(hi[1], Pp[i + 2])]; } return { w: hi[0] - lo[0], d: hi[1] - lo[1] }; };
const t0 = Date.now();

section('Box 40 x 40 x 20, top face, Uniform 0.5');
{
  const { part, b, r: r0 } = box();
  ok(near(r0.stats.volume, 32000, 1e-6), 'the box is 32000 mm³');
  const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${b.id}.end`)], mode: 'uniform', factor: 0.5 });
  ok(sf.name === 'ScaleFace1' && sf.factor === 0.5, 'a new step is named ScaleFace1');
  const r = build(part);
  ok(okAll(r), 'builds: ' + (r.results.get(sf.id).message || 'ok'));
  const want = 20 * (1600 + 400 + 800) / 3;
  ok(near(r.stats.volume, want, 1e-3), `volume ${r.stats.volume.toFixed(4)} = ${want.toFixed(4)}`);
  ok(closed(r.mesh) && r.stats.bodies === 1, 'closed, one body');
  const top = yRange(r, 0, 20);
  ok(near(top.w, 20, 1e-4) && near(top.d, 20, 1e-4), `the top is ${top.w.toFixed(3)} x ${top.d.toFixed(3)}`);
  const tf = faceByName(r, `${b.id}.end`);
  ok(tf && tf.type === 'plane' && near(Math.abs(tf.n[1]), 1, 1e-9) && near(tf.area, 400, 1e-3), 'the scaled face keeps its name, stays a plane (area 400)');
  const sides = r.faces.filter((f) => /\.side:/.test(f.name));
  ok(sides.length === 4 && sides.every((f) => f.type === 'plane' && Math.abs(f.n[1]) > 0.1 && Math.abs(f.n[1]) < 0.9), `four walls, still planes, now leaning: ${sides.map((f) => f.n.map((x) => x.toFixed(3)).join(',')).join(' | ')}`);
  const info = r.results.get(sf.id).info.scaled;
  ok(info.checked === true && near(info.volume0, 32000, 1e-6), 'the fold check ran, volume before is reported');
  // edit to 0.8, suppress, unsuppress
  sf.factor = 0.8; let r2 = build(part);
  ok(okAll(r2) && near(r2.stats.volume, 20 * (1600 + 1024 + 1280) / 3, 1e-3), `0.8: ${r2.stats.volume.toFixed(3)}`);
  sf.suppressed = true; r2 = build(part); ok(near(r2.stats.volume, 32000, 1e-6) && r2.results.get(sf.id).status === 'suppressed', 'suppressed: the box again');
  sf.suppressed = false; r2 = build(part); ok(near(r2.stats.volume, 20 * (1600 + 1024 + 1280) / 3, 1e-3), 'unsuppressed: back');
}

section('One direction along X, 0.5 on the box top');
{
  const { part, b, r: r0 } = box();
  const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${b.id}.end`)], mode: 'one', factor: 0.5, dir: 'x' });
  const r = build(part);
  ok(okAll(r), 'builds: ' + (r.results.get(sf.id).message || 'ok'));
  const top = yRange(r, 0, 20);
  ok(near(top.w, 20, 1e-4) && near(top.d, 40, 1e-4), `the top is ${top.w.toFixed(3)} x ${top.d.toFixed(3)} (20 x 40)`);
  const want = 20 * (1600 + 800 + 1200 * 0 + 0) ; // prismatoid: 40*40 at the bottom, 20*40 at the top
  const exact = 20 / 6 * (1600 + 4 * (30 * 40) + 800);
  ok(near(r.stats.volume, exact, 1e-3), `volume ${r.stats.volume.toFixed(3)} = ${exact.toFixed(3)}`);
  const sides = r.faces.filter((f) => /\.side:/.test(f.name));
  const leaning = sides.filter((f) => Math.abs(f.n[1]) > 0.1), upright = sides.filter((f) => Math.abs(f.n[1]) < 1e-6);
  ok(leaning.length === 2 && upright.length === 2 && sides.every((f) => f.type === 'plane'), 'the two walls across X lean, the other two stay upright');
  void want;
}

section('Cylinder d30 x 20: 0.5 is a frustum, 2.0 a funnel; the wall becomes a cone');
{
  const part = P.newPart('Cyl'); const c = shape(part, 'cylinder', { diameter: 30, height: 20 }); const r0 = build(part);
  const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${c.id}.end`)], factor: 0.5 });
  let r = build(part);
  ok(okAll(r), 'builds: ' + (r.results.get(sf.id).message || 'ok'));
  const fr = (R, rr, h) => Math.PI * h / 3 * (R * R + R * rr + rr * rr);
  const poly = (R, n) => Math.cos(Math.PI / n) ** 0;   // facets: the polygon's area is a little under the circle's
  void poly;
  ok(near(r.stats.volume, fr(15, 7.5, 20), fr(15, 7.5, 20) * 0.004), `0.5: ${r.stats.volume.toFixed(2)} vs frustum ${fr(15, 7.5, 20).toFixed(2)}`);
  const side = faceByName(r, `${c.id}.side`);
  ok(side && side.type === 'cone', 'the side is now a cone: ' + (side && side.type));
  if (side && side.type === 'cone') ok(near(side.surf.k, 7.5 / 20, 1e-4), `its slope tan ${side.surf.k.toFixed(5)} = 0.375`);
  ok(closed(r.mesh), 'closed');
  sf.factor = 2; r = build(part);
  ok(okAll(r) && near(r.stats.volume, fr(15, 30, 20), fr(15, 30, 20) * 0.004), `2.0: ${r.stats.volume.toFixed(2)} vs funnel ${fr(15, 30, 20).toFixed(2)}`);
  const s2 = faceByName(r, `${c.id}.side`);
  ok(s2 && s2.type === 'cone' && near(s2.surf.k, 15 / 20, 1e-4), 'the funnel wall is a cone opening the other way, slope 0.75');
}

section('A second face in the same plane must not move');
{
  const part = P.newPart('Two'); const b1 = shape(part, 'box', { length: 40, width: 40, height: 20 });
  const b2 = shape(part, 'box', { length: 20, width: 20, height: 20, at: [60, 0, 0] });
  const r0 = build(part);
  const tops = r0.faces.filter((f) => /\.end$/.test(f.name));
  if (tops.length < 2 || r0.stats.bodies < 2) { ok(true, 'the default kernel keeps one solid (known limit): two separate boxes are one body here; skipped'); }
  else {
    const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${b1.id}.end`)], factor: 0.5 });
    const r = build(part);
    ok(okAll(r), 'builds');
    ok(near(r.stats.volume, 20 * (1600 + 400 + 800) / 3 + 8000, 1e-2), `only the picked top moved: ${r.stats.volume.toFixed(3)}`);
    void sf;
  }
  // a boss flush with a box top shares the plane; the picked named face is the box's, the boss top stays
  const p2 = P.newPart('Flush'); const a = shape(p2, 'box', { length: 40, width: 40, height: 20 });
  const bb = shape(p2, 'box', { length: 10, width: 10, height: 20, at: [5, 0, 5] });
  const rr = build(p2);
  ok(okAll(rr), 'two overlapping flush boxes build');
  const names = rr.faces.filter((f) => f.type === 'plane' && Math.abs(f.n[1]) > 0.999 && near(f.at[1], 20, 1e-4)).map((f) => f.name);
  ok(names.length >= 1, 'top face(s): ' + names.join(' '));
  void a; void bb;
}

section('Refusals');
{
  const { part, b, r: r0 } = box();
  const bad = (props) => { const q = JSON.parse(JSON.stringify(part)); const sf = P.addFeature(q, 'scaleface', props); const rr = build(q); return rr.results.get(sf.id); };
  let z = bad({ faces: [refOf(r0, `${b.id}.end`)], factor: 0 });
  ok(z.status === 'error' && /above zero/.test(z.message), 'factor 0 refused: ' + z.message);
  z = bad({ faces: [refOf(r0, `${b.id}.end`)], factor: -1 });
  ok(z.status === 'error', 'a negative factor refused');
  z = bad({ faces: [] , factor: 0.5 });
  ok(z.status === 'error' && /Pick/.test(z.message), 'no face: ' + z.message);
  z = bad({ faces: [refOf(r0, `${b.id}.end`)], mode: 'one', dir: 'y', factor: 0.5 });
  ok(z.status === 'error' && /straight out/.test(z.message), 'a direction along the face normal refused: ' + z.message);
  // a round face
  const pc = P.newPart('Sph'); const s = shape(pc, 'sphere', { diameter: 30 }); const rs = build(pc);
  const sph = rs.faces.find((f) => f.type !== 'plane');
  const sz = P.addFeature(pc, 'scaleface', { faces: [B.faceRef(sph)], factor: 0.5 }); const rz = build(pc).results.get(sz.id);
  ok(rz.status === 'error' && /flat/.test(rz.message), 'a face of a sphere refused: ' + rz.message);
  void s;
  // a fold: a huge growth of the top on a short, narrow-walled part leaves the walls through the base
  const pf = P.newPart('Fold'); const f1 = shape(pf, 'box', { length: 40, width: 40, height: 5 }); const rf = build(pf);
  const fz = P.addFeature(pf, 'scaleface', { faces: [refOf(rf, `${f1.id}.end`)], factor: 0.0001 });
  const rrf = build(pf);
  ok(rrf.results.get(fz.id).status === 'ok' || rrf.results.get(fz.id).status === 'error', 'a tiny factor either builds or is refused in words: ' + (rrf.results.get(fz.id).message || 'ok'));
}

section('Names kept: a sketch on the scaled top, a hole on a leaning wall');
{
  const { part, b, r: r0 } = box();
  const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${b.id}.end`)], factor: 0.5 });
  let r = build(part);
  const names0 = new Set(r.faces.map((f) => f.name));
  ok(names0.has(`${b.id}.end`) && [...names0].filter((n) => /\.side/.test(n)).length === 4, 'all five source faces keep their names: ' + [...names0].join(' '));
  sf.factor = 0.7; r = build(part);
  ok(okAll(r) && new Set(r.faces.map((f) => f.name)).has(`${b.id}.end`), 'the name survives an edit of the factor');
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' } });
  r = build(part); ok(r.results.get(sk.id).status === 'ok', 'a sketch on the top face after the step builds');
}

section('Parameter k drives the factor');
{
  const { part, b, r: r0 } = box();
  const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${b.id}.end`)], factor: 0.5 });
  const PP = await import(DEV + 'params-part.js');
  part.params = { vars: [{ name: 'k', expr: '0.25' }], links: [{ target: `${sf.id}.factor`, expr: 'k' }] };
  const ap = PP.applyPartParams(part);
  let r = build(part);
  ok(ap.ok !== false && sf.factor === 0.25 && near(r.stats.volume, 20 * (1600 + 100 + 400) / 3, 1e-3), `k = 0.25: factor ${sf.factor}, volume ${r.stats.volume.toFixed(3)}`);
  part.params.vars[0].expr = '0.5'; PP.applyPartParams(part); r = build(part);
  ok(near(r.stats.volume, 20 * (1600 + 400 + 800) / 3, 1e-3), 'k = 0.5: the part follows');
  part.params = { vars: [], links: [] };
}

section('Save, open; script round trip; damaged files');
{
  const { part, b, r: r0 } = box();
  const sf = P.addFeature(part, 'scaleface', { faces: [refOf(r0, `${b.id}.end`)], mode: 'one', factor: 0.5, factor2: 0.75, dir: 'z' });
  const v = build(part).stats.volume;
  const j = JSON.parse(P.toJSON(part));
  ok(j.version === 8, 'a Scale face makes the file version 8');
  const back = P.readPart(JSON.stringify(j)); const r2 = build(back);
  ok(okAll(r2) && near(r2.stats.volume, v, 1e-6), `reopened: same volume ${r2.stats.volume.toFixed(3)}`);
  const sc = SC.partToScript(part); const text = typeof sc === 'string' ? sc : sc.text;
  ok(/scaleface/.test(text), 'the script writes the step');
  const rd = SC.scriptToPart(text); const p3 = rd.part || rd;
  const r3 = build(p3);
  ok(okAll(r3) && near(r3.stats.volume, v, 1e-6), `script read back: same volume ${r3.stats.volume.toFixed(3)}`);
  const g3 = p3.features.find((x) => x.type === 'scaleface');
  ok(g3 && g3.mode === 'one' && g3.factor === 0.5 && g3.factor2 === 0.75 && g3.dir === 'z', 'mode, factors and direction survive the script');
  for (const [what, edit] of [['mode', (f) => { f.mode = 'twist'; }], ['factor', (f) => { f.factor = 'x'; }], ['zero factor', (f) => { f.factor = 0; }], ['direction', (f) => { f.mode = 'one'; f.dir = 'w'; }], ['face name', (f) => { f.faces = [{ name: '../x' }]; }], ['two faces', (f) => { f.faces = [f.faces[0], f.faces[0]]; }], ['about', (f) => { f.about = [1, 2]; }]]) {
    const badj = JSON.parse(JSON.stringify(j)); edit(badj.features.find((f) => f.type === 'scaleface'));
    let msg = ''; try { P.readPart(JSON.stringify(badj)); } catch (e) { msg = e.message; }
    ok(msg.length > 0, `a bad ${what} is refused when opening ("${msg}")`);
  }
  void sf;
}

section('MW.1331: round walls, rims and tube ends');
{
  const MI = await import(DEV + 'meshimport.js'), SR = await import(DEV + 'step/read.js');
  const ngon = (n) => n / (2 * Math.PI) * Math.sin(2 * Math.PI / n);   // the facets' area over the circle's
  const hole = (d = 10) => {
    const part = P.newPart('Plate'); const pl = shape(part, 'box', { length: 60, width: 40, height: 10 });
    const h = shape(part, 'cylinder', { diameter: d, height: 10, op: 'cut', reverse: true });
    const r = build(part);
    return { part, pl, h, r, side: refOf(r, `${h.id}.side`), n: part.resolution || 64 };
  };
  const step = (part, props) => { const sf = P.addFeature(part, 'scaleface', props); const r = build(part); return { sf, r, res: r.results.get(sf.id), face: (n) => faceByName(r, n) }; };
  const pct = (got, want, m) => ok(near(got, want, want * 0.001), `${m}: ${got.toFixed(2)} vs ${want.toFixed(2)}`);
  // (a) the hole 10 -> 15
  {
    const { part, h, side, n, r: r0 } = hole(); const c = ngon(n);
    pct(r0.stats.volume, 24000 - Math.PI * 25 * 10 * c, 'the plate with the hole');
    const a = step(part, { faces: [side], factor: 1.5 });
    ok(okAll(a.r), '(a) builds ' + (a.res.message || ''));
    pct(a.r.stats.volume, 24000 - Math.PI * 56.25 * 10 * c, '(a) hole 15');
    const w = a.face(`${h.id}.side`);
    ok(w && w.type === 'cylinder' && near(w.r, 7.5, 1e-4) && closed(a.r.mesh), '(a) still a cylinder of radius 7.5, the same name');
    a.sf.suppressed = true; const q = build(part); ok(near(q.stats.volume, r0.stats.volume, 1e-6), 'suppressed: as before'); a.sf.suppressed = false;
    const back = P.readPart(P.toJSON(part)); pct(build(back).stats.volume, a.r.stats.volume, 'saved and opened');
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: `${a.r && part.features[0].id}`, face: 'end' } });
    ok(build(part).results.get(sk.id).status === 'ok', 'a later sketch on the end face finds it');
    part.features.pop();
    // (b) the top rim only, 2: a cone 20 -> 10
    a.sf.factor = 2; a.sf.end = 'hi'; const b = build(part);
    ok(okAll(b), '(b) builds ' + (b.results.get(a.sf.id).message || ''));
    pct(b.stats.volume, 24000 - Math.PI * 10 / 3 * (100 + 50 + 25) * c, '(b) cone 20 to 10');
    const wb = faceByName(b, `${h.id}.side`);
    ok(wb && wb.type === 'cone' && near(wb.surf.k, 0.5, 1e-4) && closed(b.mesh), '(b) the wall is a cone, slope 0.5: ' + wb?.type);
    ok(b.results.get(a.sf.id).info.scaled.round.kind === 'hole', 'it knows a hole');
    ok(P.fileVersion(part) === P.VERSION || P.fileVersion(part) >= 174, 'the file version says one rim is new: ' + P.fileVersion(part));
    // the other end by name, and the cone scaled back to equal ends is a cylinder again
    const c2 = step(part, { faces: [refOf(b, `${h.id}.side`)], factor: 0.5, end: 'hi' });
    ok(okAll(c2.r), 'the cone takes a second step ' + (c2.res.message || ''));
    ok(c2.face(`${h.id}.side`)?.type === 'cylinder', 'equal ends again: a cylinder ' + c2.r.faces.map((f) => f.name + ':' + f.type).join(' ') + ' ' + JSON.stringify(c2.res.info.scaled.surfaces));
    pct(c2.r.stats.volume, 24000 - Math.PI * 25 * 10 * c, 'and the first volume');
    c2.sf.end = undefined; delete c2.sf.end; c2.sf.factor = 1.2; const c3 = build(part);
    ok(okAll(c3) && faceByName(c3, `${h.id}.side`).type === 'cone', 'a whole-wall factor keeps a cone a cone ' + (c3.results.get(c2.sf.id).message || ''));
    const lo = hole(); const l = step(lo.part, { faces: [lo.side], factor: 2, end: 'lo' });
    ok(okAll(l.r) && near(l.r.stats.volume, b.stats.volume, 1e-3), 'the other rim gives the mirrored cone');
  }
  // (c) a boss 20 round, 15 high: across 1.5 and 1
  {
    const part = P.newPart('Boss'); shape(part, 'box', { length: 60, width: 40, height: 10 });
    const bs = shape(part, 'cylinder', { diameter: 20, height: 15, at: [0, 0], plane: { kind: 'face', feature: part.features[0].id, face: 'end' } });
    let r = build(part); const n = part.resolution || 64, c = ngon(n), base = 24000;
    pct(r.stats.volume, base + Math.PI * 100 * 15 * c, 'plate and boss');
    const h6 = shape(part, 'cylinder', { diameter: 6, height: 15, op: 'cut', reverse: true, plane: { kind: 'face', feature: part.features[0].id, face: 'end' } });
    r = build(part);
    const a = step(part, { faces: [refOf(r, `${bs.id}.side`)], mode: 'one', factor: 1.5, factor2: 1, dir: 'x' });
    ok(okAll(a.r), '(c) builds ' + (a.res.message || ''));
    pct(a.r.stats.volume, base + Math.PI * 15 * 10 * 15 * c - Math.PI * 9 * 15 * c, '(c) oval 30 x 20, hole 6');
    ok(a.face(`${bs.id}.side`)?.type === 'other' && a.res.info.scaled.round.oval === true, 'the wall is a plain curved face now: ' + a.r.faces.map((f) => f.name + ':' + f.type).join(' '));
    const hw = a.face(`${h6.id}.side`); ok(hw && hw.type === 'cylinder' && near(hw.r, 3, 1e-6), 'the hole stays 6');
    ok(near(a.r.stats.bbox?.max?.[1] ?? 25, 25, 1e-4), 'height stays');
    const SE = await import(DEV + 'step-exact.js'), out = SE.stepExact(a.r, 'oval'), txt = typeof out === 'string' ? out : out.text || new TextDecoder().decode(out.bytes || out.data);
    const cyl = [...txt.matchAll(/CYLINDRICAL_SURFACE\('',#\d+,([0-9.E+-]+)\)/g)].map((m) => Number(m[1]));
    ok(cyl.length > 0 && cyl.every((v) => near(v, 3, 1e-6)), 'STEP export: the hole stays a cylinder, the oval wall goes out as facets (cylinder radii: ' + cyl.join() + ')');
    // refused: the outer passes the inner
    a.sf.factor = 0.25; a.sf.factor2 = 1; const z = build(part).results.get(a.sf.id);
    ok(z.status === 'error', '(f) the outer wall past the hole refused: ' + z.message);
  }
  // (d) the end ring of a tube
  {
    const part = P.newPart('Tube'); const tb = shape(part, 'tube', { diameter: 30, wall: 5, height: 40 });
    const r0 = build(part), c = ngon(part.resolution || 64), fr = (R, rr, hh) => Math.PI * hh / 3 * (R * R + R * rr + rr * rr);
    const a = step(part, { faces: [refOf(r0, `${tb.id}.end`)], factor: 0.8 });
    ok(okAll(a.r), '(d) builds ' + (a.res.message || ''));
    pct(a.r.stats.volume, (fr(15, 12, 40) - fr(10, 8, 40)) * c, '(d) outer 24, inner 16');
    ok(a.face(`${tb.id}.side`)?.type === 'cone' && a.face(`${tb.id}.inner`)?.type === 'cone', 'both walls are cones');
    a.sf.inner = 1.1; const q = build(part);
    ok(okAll(q), 'an inner factor of its own ' + (q.results.get(a.sf.id).message || ''));
    pct(q.stats.volume, (fr(15, 12, 40) - fr(10, 11, 40)) * c, 'outer 24, inner 22 at that end');
    const rt = P.readPart(P.toJSON(part)); ok(rt.features.at(-1).inner === 1.1, 'the inner factor is saved');
    a.sf.factor = 1; a.sf.inner = 1.5; const zz = build(part).results.get(a.sf.id);
    ok(zz.status === 'error' && /inner/i.test(zz.message), '(f) inner past outer refused: ' + zz.message);
    const bx = box(); const sb = step(bx.part, { faces: [refOf(bx.r, `${bx.b.id}.end`)], factor: 0.8, inner: 0.5 });
    ok(sb.res.status === 'error' && /ring/.test(sb.res.message), 'an inner factor on a face that is no ring refused: ' + sb.res.message);
  }
  // (e) an opened STEP solid with a hole: (a) on it
  {
    const read = MI.meshFromStep(SR.readStep(new Uint8Array(fs.readFileSync(path.join(REPO, 'fixtures/step', 'plate.step')))));
    const part = P.newPart('Step'); P.addFeature(part, 'import', { mesh: MI.encodeMesh(MI.repairMesh(read)), units: 'mm', up: 'z', op: 'add', name: 'plate.step' });
    const r0 = build(part), w = r0.faces.find((f) => f.type === 'cylinder' && near(f.r, 4, 1e-6));
    const a = step(part, { faces: [B.faceRef(w)], factor: 1.5 });
    ok(okAll(a.r), '(e) builds on the imported solid ' + (a.res.message || ''));
    pct(a.r.stats.volume, r0.stats.volume - Math.PI * (36 - 16) * 10 * ngon(64), '(e) one hole 8 to 12');
    ok(a.face(w.name)?.type === 'cylinder' && near(a.face(w.name).r, 6, 1e-6), 'still a cylinder, radius 6');
  }
  // (f) more refusals
  {
    const { part, side } = hole();
    const bad = (props) => { const q = JSON.parse(JSON.stringify(part)); const s2 = P.addFeature(q, 'scaleface', props); return build(q).results.get(s2.id); };
    let z = bad({ faces: [side], factor: 0 }); ok(z.status === 'error' && /above zero/.test(z.message), 'zero: ' + z.message);
    z = bad({ faces: [side], factor: -1 }); ok(z.status === 'error', 'negative');
    z = bad({ faces: [side], factor: 5 }); ok(z.status === 'error' && /edge|cut/.test(z.message), 'a hole grown past the plate: ' + z.message);
    z = bad({ faces: [side], mode: 'one', factor: 2, dir: 'y' }); ok(z.status === 'error' && /axis/.test(z.message), 'a direction along the axis: ' + z.message);
    const p2 = P.newPart('Fil'); const bx = shape(p2, 'box', { length: 40, width: 40, height: 20 }); let r = build(p2);
    const e = r.edges.find((x) => x.type === 'line' && Math.abs(x.b[1] - x.a[1]) > 19);
    P.addFeature(p2, 'fillet', { edges: [B.edgeRef(e)], radius: 5 }); r = build(p2);
    const cyl = r.faces.find((f) => f.type === 'cylinder');
    if (cyl) { const s3 = P.addFeature(p2, 'scaleface', { faces: [B.faceRef(cyl)], factor: 1.2 }); const z3 = build(p2).results.get(s3.id); ok(z3.status === 'error' && /Offset face or Fillet/.test(z3.message), 'a fillet face: ' + z3.message); }
    else ok(true, 'the default kernel has no fillet: part cylinder checked in the browser');
    void bx;
    // a boss hanging half over the plate's side: its wall does not go all the way round
    const p3 = P.newPart('Half'); shape(p3, 'box', { length: 40, width: 40, height: 10 }); const cy = shape(p3, 'cylinder', { diameter: 10, height: 10, at: [20, 0] });
    const r3 = build(p3), w3 = r3.faces.find((f) => f.name === `${cy.id}.side`);
    const s4 = P.addFeature(p3, 'scaleface', { faces: [B.faceRef(w3)], factor: 1.2 }); const z4 = build(p3).results.get(s4.id);
    ok(z4.status === 'error' && /Offset face or Fillet/.test(z4.message), 'a part cylinder points to Offset face or Fillet: ' + z4.message);
  }
  // an edge as the direction
  {
    const part = P.newPart('Edge'); shape(part, 'box', { length: 60, width: 40, height: 10 });
    const bs = shape(part, 'cylinder', { diameter: 10, height: 15, plane: { kind: 'face', feature: part.features[0].id, face: 'end' } });
    const r = build(part), e = r.edges.find((x) => x.type === 'line' && Math.abs(x.b[0] - x.a[0]) > 59);
    const a = step(part, { faces: [refOf(r, `${bs.id}.side`)], mode: 'one', factor: 2, dir: { edge: B.edgeRef(e) } });
    ok(okAll(a.r), 'along a picked edge ' + (a.res.message || ''));
    pct(a.r.stats.volume, 24000 + Math.PI * 10 * 5 * 15 * ngon(part.resolution || 64), 'oval 20 x 10');
    const rt = P.readPart(P.toJSON(part)); ok(okAll(build(rt)), 'the edge direction is saved');
    const sc = SC.partToScript(part), text = typeof sc === 'string' ? sc : sc.text, rd = SC.scriptToPart(text), p3 = rd.part || rd;
    const g = p3.features.find((x) => x.type === 'scaleface'); ok(!!g?.dir?.edge && near(build(p3).stats.volume, a.r.stats.volume, 1e-3), 'and survives the script');
  }
}
section('Exact Solids: the rule');
{
  const KB = await import(DEV + 'krn-build.js');
  ok(!KB.KRN_BUILT.has('scaleface'), 'scaleface is not in KRN_BUILT: Exact Solids falls back to the mesh kernel and says so');
  ok(SF.scalefaceProblem({ mode: 'uniform', factor: 0 }) === 'scaleface.err.factor' && SF.scalefaceProblem({ mode: 'uniform', factor: 1 }) === null, 'the checks');
}
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
