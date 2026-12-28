#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sheet-flatcut.mjs — 0.16 MW.1523: a tube or a cone shell converted to a sheet, laid flat, cut on the flat and rolled back
 * with the cuts (sheet-flatcut.js). Mesh kernel; every size is checked against a closed form.
 *   node tools/partcraft-test/test-sheet-flatcut.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const PI = Math.PI;
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log('FAIL', name, extra); } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const U = await import(DEV + 'sheet-unfold.js');
const R = await import(DEV + 'sheet-roll.js');
const F = await import(DEV + 'sheet-flatcut.js');
const V = await import(DEV + 'vec.js');
const X = await import(DEV + 'export.js');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };
const build = (part) => K.regenerate(part, M, { checkpoints: false });
const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');
const sketch = (part, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: front, sketch: sk }); };
const faceOf = (r, type, pick) => { const l = r.faces.filter((f) => f.type === type); return B.faceRef(l.sort((a, b) => pick(b) - pick(a))[0]); };
const outer = (r, type = 'cylinder') => faceOf(r, type, (f) => (type === 'cylinder' ? f.r : -(f.axis.o[0] ** 2)));

function tube({ R1 = 50, th = 2, len = 150, holes = null, extra = {} } = {}) {
  const part = P.newPart('Tube');
  const s = sketch(part, (sk) => { S.addCircle(sk, [0, 0], R1); S.addCircle(sk, [0, 0], R1 - th); });
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: len });
  if (holes) holes(part);
  const r = build(part);
  const cv = P.addFeature(part, 'sheetconvert', { face: outer(r), r: 2, k: 0.44, ...extra });
  return { part, ex, cv };
}
const flat = (part) => { const r = build(part); if (why(r)) throw new Error(why(r)); return { r, fl: U.flatFromRegen(part, r), st: U.sheetState(part, r).state }; };
const cut = (part, draw, extra = {}) => { const s = sketch(part, draw); return { s, f: P.addFeature(part, 'sheetflatcut', { sketch: s.id, ...extra }) }; };
const vol = (r) => r.stats.volume;

const Rn = 48 + 0.44 * 2, W = 2 * PI * Rn;
try {
  // ---- a tube
  const { part, ex } = tube();
  let { r, fl, st } = flat(part);
  ok(near(fl.box.x1 - fl.box.x0, W, 0.01) && near(fl.box.y1 - fl.box.y0, 150, 0.01), 'tube flat is the neutral circumference by the length', JSON.stringify(fl.box));
  ok(st.pieces.filter((p) => p.k === 'roll').length === 1 && st.t === 2, 'one rolled piece, thickness read');
  ok(near(fl.area, W * 150, 1), 'tube flat area', `${fl.area} ${W * 150}`);
  const v0 = vol(r), piece = st.pieces[0];
  // the map both ways
  let worst = 0;
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 4; j++) { const p = R.rollFlat(piece, piece.phi * i / 20, 150 * j / 4), q = R.rollUnflat(piece, p), back = R.rollFlat(piece, ...q); worst = Math.max(worst, Math.hypot(back[0] - p[0], back[1] - p[1]), Math.abs(q[0] - piece.phi * i / 20), Math.abs(q[1] - 150 * j / 4)); }
  ok(worst < 1e-9, 'cylinder map round trip', worst);
  // ---- cuts: a circle of 20 and a 30 x 10 slot
  const cx = W / 2, cy = 75;
  const { s, f } = cut(part, (sk) => {
    S.addCircle(sk, [cx, cy], 10);
    S.addLine(sk, [cx + 30, cy - 5], [cx + 50, cy - 5]); S.addArc(sk, [cx + 50, cy], [cx + 50, cy - 5], [cx + 50, cy + 5]); S.addLine(sk, [cx + 50, cy + 5], [cx + 30, cy + 5]); S.addArc(sk, [cx + 30, cy], [cx + 30, cy + 5], [cx + 30, cy - 5]);
  });
  ({ r, fl, st } = flat(part));
  const area = PI * 100 + 20 * 10 + PI * 25;
  ok(near((v0 - vol(r)) / area, 2 * (49 / Rn), 0.02), 'the cut takes the wall (area x thickness at the mean radius)', (v0 - vol(r)) / area);
  const circles = fl.segs.filter((g) => g.type === 'circle'), arcs = fl.segs.filter((g) => g.type === 'arc');
  ok(circles.length === 1 && near(circles[0].r, 10, 1e-6) && near(circles[0].c[0], cx, 1e-6) && near(circles[0].c[1], cy, 1e-6), 'a true circle in the flat', JSON.stringify(circles));
  ok(arcs.length === 2 && arcs.every((a) => near(a.r, 5, 1e-6)), 'the slot ends are true arcs', JSON.stringify(arcs));
  ok(near(fl.area, W * 150 - area, 0.5), 'flat area less the cuts', `${fl.area} ${W * 150 - area}`);
  const dxf = X.dxfFlat(fl).text.replace(/\r/g, '');
  ok(/\nCIRCLE\n/.test(dxf) && /\nARC\n/.test(dxf), 'DXF has a circle and arcs');
  ok(r.mesh && M && r.stats.volume > 0, 'one solid');
  // the hole on the tube: its wall points are radial; the extent along the axis is 20
  const ys = [];
  const g = piece.g, P3 = r.mesh.positions;
  const a0 = cx / Rn;
  for (let i = 0; i < P3.length; i += 3) {
    const d = V.sub([P3[i], P3[i + 1], P3[i + 2]], g.o), y = V.dot(d, g.a), rad = V.sub(d, V.mul(g.a, y));
    const phi = (Math.atan2(V.dot(rad, g.et), V.dot(rad, g.er)) + 2 * PI) % (2 * PI);
    if (Math.abs(phi - a0) * Rn < 11 && Math.abs(y - cy) < 11) ys.push(y);
  }
  ok(near(Math.max(...ys) - Math.min(...ys), 20, 0.02), 'hole is 20 along the axis', Math.max(...ys) - Math.min(...ys));
  // ---- save, reopen: the same
  const text = JSON.stringify({ ...part, version: P.fileVersion(part) });
  ok(P.fileVersion(part) === 213, 'the file says the new version', P.fileVersion(part));
  const again = P.readPart(JSON.parse(text));
  const b2 = flat(again.part || again);
  ok(near(vol(b2.r), vol(r), 1e-3) && b2.fl.segs.length === fl.segs.length, 'reopened and rebuilt the same', `${vol(b2.r)} ${vol(r)}`);
  // ---- a longer tube: the cut stays at its flat coordinates
  ex.depth = 200;
  ({ r, fl } = flat(part));
  const c2 = fl.segs.filter((q) => q.type === 'circle')[0];
  ok(c2 && near(c2.c[1], cy, 1e-6) && near(fl.box.y1 - fl.box.y0, 200, 0.01), 'length 200: the cuts stay', JSON.stringify(c2));
  ex.depth = 150;
  // ---- across the seam: refused in words; a loop past the end is trimmed
  s.sketch = (() => { const sk = S.newSketch(); S.addCircle(sk, [2, 75], 10); return sk; })();
  r = build(part);
  ok(/seam/i.test(r.results.get(f.id).message || ''), 'a loop across the seam is refused', r.results.get(f.id).message);
  s.sketch = (() => { const sk = S.newSketch(); S.addCircle(sk, [cx, 150], 10); return sk; })();
  ({ r, fl } = flat(part));
  ok(near(fl.area, W * 150 - PI * 50, 0.5) && fl.segs.some((q) => q.type === 'arc' && near(q.r, 10, 1e-6)), 'a notch at the end', fl.area);
  // overlapping loops join
  s.sketch = (() => { const sk = S.newSketch(); S.addCircle(sk, [cx, 75], 10); S.addCircle(sk, [cx + 10, 75], 10); return sk; })();
  ({ fl } = flat(part));
  ok(near(fl.area, W * 150 - (2 * PI * 100 - (200 * PI / 3 - 50 * Math.sqrt(3))), 0.6) && fl.segs.filter((q) => q.type === 'arc').length >= 2, 'overlapping loops join', fl.area);
} catch (e) { ok(false, 'tube', e.stack); }

try {
  // ---- a hole already in the tube comes to the flat
  const { part } = tube({ holes: (p) => { const s = sketch(p, (sk) => S.addCircle(sk, [0, -40], 6)); s.plane = { kind: 'base', name: 'top' }; P.addFeature(p, 'extrude', { sketch: s.id, op: 'cut', end: 'through' }); } });
  const { fl } = flat(part);
  ok(fl.segs.length > 4 && fl.area < W * 150 - 100 && fl.area > W * 150 - 2.6 * PI * 36, 'an existing hole is in the flat', `${fl.area} ${W * 150}`);
} catch (e) { ok(false, 'holed tube', e.stack); }

try {
  // ---- rip point and gap
  const { part, cv } = tube({ extra: { rip: [0, 50, 30], gap: 3 } });
  const { r, fl, st } = flat(part);
  ok(near(fl.box.x1 - fl.box.x0, W - 3, 0.01), 'a gap of 3 comes off the flat width', fl.box.x1 - fl.box.x0);
  const whole = tube(); whole.part.features.pop(); const v1 = vol(build(whole.part));
  ok(near(v1 - vol(r), 3 * (49 / Rn) * 2 * 150, 5), 'the slot is cut', v1 - vol(r));
  const er = st.pieces[0].g.er, half = 3 / Rn / 2, want = Math.cos(half);
  ok(near(V.dot(er, [0, 1, 0]), want, 1e-3), 'ripped at the picked ruling', `${V.dot(er, [0, 1, 0])} ${want}`);
} catch (e) { ok(false, 'rip', e.stack); }

try {
  // ---- a cone shell, open along one ruling
  const part = P.newPart('Cone');
  const t = 1.5, kk = 30 / 80, off = t * Math.sqrt(1 + kk * kk);
  const s = sketch(part, (sk) => {
    const pts = [[60, 0], [30, 80], [30 - off, 80], [60 - off, 0]];
    pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % 4]));
    S.addLine(sk, [0, 0], [0, 80]); sk.entities[sk.entities.length - 1].construction = true;
  });
  const axis = s.sketch.entities.find((e) => e.construction).id;
  P.addFeature(part, 'revolve', { sketch: s.id, op: 'add', angle: 359, axis });
  let r = build(part);
  if (why(r)) throw new Error(why(r));
  const cones = r.faces.filter((f) => f.type === 'cone');
  const big = cones.sort((a, b) => Math.hypot(b.at[0], b.at[2]) - Math.hypot(a.at[0], a.at[2]))[0];
  P.addFeature(part, 'sheetconvert', { face: B.faceRef(big), r: 2, k: 0.44 });
  let { fl, st } = flat(part);
  const pc = st.pieces[0];
  // neutral radii: k·t from the inner face, measured square to the wall
  const cos = 1 / Math.sqrt(1 + kk * kk), sinA = kk * cos;
  const rn = (xo) => xo - (1 - 0.44) * t * cos;
  const s1 = Math.min(Math.abs(pc.un.s1), Math.abs(pc.un.s2)), s2 = Math.max(pc.un.s1, pc.un.s2);
  ok(near(s1, rn(30) / sinA, 0.01) && near(s2, rn(60) / sinA, 0.01), 'ring sector radii from the slant lengths', `${s1} ${s2} ${rn(30) / sinA} ${rn(60) / sinA}`);
  ok(near(pc.phi * sinA, 359 * PI / 180 * sinA, 1e-5), 'sector angle', pc.phi * sinA * 180 / PI);
  ok(near(fl.area, pc.phi * sinA * (s2 * s2 - s1 * s1) / 2, 1), 'sector area', fl.area);
  let worst = 0;
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 4; j++) { const p = R.rollFlat(pc, pc.phi * i / 20, pc.total * j / 4), q = R.rollUnflat(pc, p); worst = Math.max(worst, Math.abs(q[0] - pc.phi * i / 20), Math.abs(q[1] - pc.total * j / 4)); }
  ok(worst < 1e-9, 'cone map round trip', worst);
  const c = R.rollFlat(pc, pc.phi / 2, pc.total / 2), v0 = vol(r = build(part));
  cut(part, (sk) => S.addCircle(sk, c, 7.5));
  ({ r, fl } = flat(part));
  const circ = fl.segs.filter((q) => q.type === 'circle');
  ok(circ.length === 1 && near(circ[0].r, 7.5, 1e-6), 'a true circle on the cone flat', JSON.stringify(circ));
  ok(near((v0 - vol(r)) / (PI * 7.5 * 7.5 * t), 1, 0.03), 'cone cut volume', (v0 - vol(r)) / (PI * 7.5 * 7.5 * t));
  // its axis: the wall of the hole is normal to the cone
  const n = F.wallPoint(pc, t, pc.phi / 2, pc.total / 2, 0), m = F.wallPoint(pc, t, pc.phi / 2, pc.total / 2, t), d = V.norm(V.sub(n, m));
  const radial = V.norm(V.sub(V.sub(n, pc.g.o), V.mul(pc.g.a, V.dot(V.sub(n, pc.g.o), pc.g.a))));
  const normal = V.norm(V.add(V.mul(radial, cos), V.mul([0, 1, 0], kk * cos)));
  ok(Math.acos(Math.min(1, V.dot(d, normal))) < 0.5 * PI / 180, 'hole axis square to the cone', Math.acos(Math.min(1, V.dot(d, normal))) * 180 / PI);
} catch (e) { ok(false, 'cone', e.stack); }

try {
  // ---- a flat panel: Cut on the flat works there too
  const part = P.newPart('Plate');
  const s = sketch(part, (sk) => S.addRect(sk, [0, 0], [100, 60]));
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 });
  cut(part, (sk) => { S.addCircle(sk, [50, 30], 10); S.addCircle(sk, [100, 30], 5); });
  const { r, fl } = flat(part);
  ok(near(vol(r), (6000 - PI * 100 - PI * 12.5) * 2, 0.1), 'panel cut volume', vol(r));
  ok(fl.segs.filter((q) => q.type === 'circle' && near(q.r, 10, 1e-6)).length === 1, 'panel cut circle in flat');
} catch (e) { ok(false, 'panel', e.stack); }

try {
  // ---- the part script writes and reads both; an older build refuses the file by its version
  const Sc = await import(DEV + 'script.js');
  const { part } = tube({ extra: { rip: [0, 50, 30], gap: 3, round: true } });
  cut(part, (sk) => S.addCircle(sk, [150, 75], 10));
  const a = flat(part), text = Sc.partToScript(part).text;
  ok(/sheetconvert/.test(text) && /sheetflatcut/.test(text), 'the script names both', text);
  const back = Sc.scriptToPart(text), bp = back.part || back, b = flat(bp);
  ok(near(vol(b.r), vol(a.r), 1e-3) && b.fl.segs.length === a.fl.segs.length, 'script round trip builds the same', `${vol(b.r)} ${vol(a.r)}`);
  ok(P.fileVersion(part) === 213, 'versioned');
  let why2 = '';
  try { P.readPart({ ...JSON.parse(P.toJSON(part)), version: P.VERSION + 1 }); } catch (e) { why2 = e.message; }
  ok(why2.length > 10, 'a newer file is refused in words', why2);
} catch (e) { ok(false, 'script', e.stack); }

// ---- refusals
const says = (part, id, re, name) => { const r = build(part), m = r.results.get(id)?.message || ''; ok(re.test(m), name, m || 'built'); };
try {
  const part = P.newPart('Ball');
  const s = sketch(part, (sk) => { S.addArc(sk, [0, 0], [0, -30], [0, 30]); S.addLine(sk, [0, 30], [0, 28]); S.addArc(sk, [0, 0], [0, -28], [0, 28]); S.addLine(sk, [0, -28], [0, -30]); S.addLine(sk, [0, -40], [0, 40]); sk.entities[sk.entities.length - 1].construction = true; });
  P.addFeature(part, 'revolve', { sketch: s.id, op: 'add', angle: 360, axis: s.sketch.entities.find((e) => e.construction).id });
  const r = build(part), sph = r.faces.find((f) => f.type === 'sphere' || f.type === 'torus' || f.type === 'other');
  const cv = P.addFeature(part, 'sheetconvert', { face: B.faceRef(sph), r: 2, k: 0.44 });
  says(part, cv.id, /cylinder or (a )?cone/i, 'a sphere shell is refused');
} catch (e) { ok(false, 'sphere', e.stack); }
try {
  const part = P.newPart('Oval');
  const s = sketch(part, (sk) => { for (const [a, b] of [[50, 30], [48, 28]]) S.addEllipse(sk, [0, 0], [a, 0], b); });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 50 });
  const r = build(part), f = r.faces.find((q) => q.type !== 'plane');
  const cv = P.addFeature(part, 'sheetconvert', { face: B.faceRef(f), r: 2, k: 0.44 });
  says(part, cv.id, /cylinder or (a )?cone/i, 'an oval tube is refused');
} catch (e) { ok(false, 'oval', e.stack); }
try {
  const part = P.newPart('Eccentric');
  const s = sketch(part, (sk) => { S.addCircle(sk, [0, 0], 50); S.addCircle(sk, [1, 0], 47); });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 50 });
  const cv = P.addFeature(part, 'sheetconvert', { face: outer(build(part)), r: 2, k: 0.44 });
  says(part, cv.id, /thick/i, 'a wall of varying thickness is refused');
  const solid = P.newPart('Tip');
  const s2 = sketch(solid, (sk) => { const pts = [[30, 0], [0, 40], [0, 38], [28.5, 0]]; pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % 4])); S.addLine(sk, [0, -5], [0, 45]); sk.entities[sk.entities.length - 1].construction = true; });
  P.addFeature(solid, 'revolve', { sketch: s2.id, op: 'add', angle: 360, axis: s2.sketch.entities.find((e) => e.construction).id });
  const r = build(solid);
  if (!why(r)) {
    const c = P.addFeature(solid, 'sheetconvert', { face: faceOf(r, 'cone', (f) => Math.hypot(f.at[0], f.at[2])), r: 2, k: 0.44 });
    says(solid, c.id, /radius/i, 'a cone to its tip is refused');
  } else ok(false, 'tip solid', why(r));
} catch (e) { ok(false, 'eccentric/tip', e.stack); }

console.log(`sheet flat cut: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
