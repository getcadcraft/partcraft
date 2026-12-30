#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-tray.mjs — MW.1728: the Insert tray (tray.js, tray-mesh.js) on the mesh kernel, in Node with manifold-3d: its sizes for each kind of box
 * and for a picked rim face, compartments and finger notches, following the box, refusals in words, file version, round trip and parameters.
 *   node tools/partcraft-test/test-tray.mjs [--verbose]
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
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js'), B = await import(DEV + 'brep.js');
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), PP = await import(DEV + 'params-part.js'), TR = await import(DEV + 'tray.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (part) => K.regenerate(part, M, { checkpoints: false });
/** Connected shells of the built mesh (view axes: y is up). */
const shells = (mesh) => {
  const I = mesh.indices, Pp = mesh.positions, ids = new Map(), of = [];
  for (let v = 0; v < Pp.length / 3; v++) { const k = [0, 1, 2].map((c) => Math.round(Pp[v * 3 + c] * 1e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); of.push(ids.get(k)); }
  const up = Array.from({ length: ids.size }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < I.length; i += 3) for (let k = 1; k < 3; k++) up[find(of[I[i]])] = find(of[I[i + k]]);
  const out = new Map();
  for (let i = 0; i < I.length; i++) {
    const r = find(of[I[i]]); if (!out.has(r)) out.set(r, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    const b = out.get(r); for (let c = 0; c < 3; c++) { const v = Pp[I[i] * 3 + c]; b.lo[c] = Math.min(b.lo[c], v); b.hi[c] = Math.max(b.hi[c], v); }
  }
  return [...out.values()].filter((b) => [0, 1, 2].every((c) => b.hi[c] - b.lo[c] > 0.05));   // a shell can leave flat slivers
};
const size = (info) => info.size.map((v) => +v.toFixed(3)).join(' x ');
const newTray = (part, props) => P.addFeature(part, 'hardware', { kind: 'tray', ...props });
const openbox = (props = {}) => { const part = P.newPart('T'); const b = P.addFeature(part, 'hardware', { kind: 'openbox', length: 100, width: 60, height: 40, wall: 2, ...props }); return { part, b }; };
const run = (part, f) => { const r = build(part); return { r, x: r.results.get(f.id), t: r.results.get(f.id).info?.tray }; };
const good = (q, why) => ok(q.x.status === 'ok', `${why} builds${q.x.status === 'ok' ? '' : ': ' + q.x.message}`);
const refused = (part, f, re, why) => { const q = run(part, f); ok(q.x.status === 'error' && re.test(q.x.message || ''), `${why}: ${q.x.status} ${q.x.message || ''}`); };

section('Open box 100 x 60 x 40, wall 2: defaults');
{
  const { part, b } = openbox(); const f = newTray(part, { trFor: b.id });
  ok(f.clearance === 0.2 && f.trFloor === 0.8 && f.wall === 1.2 && f.trHigh === 0, 'defaults');
  const q = run(part, f); good(q, 'tray');
  ok(q.t && size(q.t) === '95.6 x 55.6 x 38', 'tray 95.6 x 55.6 x 38: ' + (q.t && size(q.t)));
  const s = shells(q.r.mesh).sort((a, c) => a.lo[0] - c.lo[0]);
  ok(s.length === 2, 'two separate pieces: ' + s.length);
  ok(near(s[1].lo[0] - s[0].hi[0], 10, 0.01) && near(s[1].lo[1], 0) && near(s[1].hi[1], 38), 'laid 10 past the box, floor down: ' + JSON.stringify(s[1]));
  // Box wall: floor 0.8 -> volume of an open tray with rounded corners (inner radius 1 less 0.2)
  const r = 1 - 0.2, ar = (l, w, rr) => l * w - (4 - Math.PI) * rr * rr;
  ok(near(q.t.volume, ar(95.6, 55.6, r) * 38 - (95.6 - 2.4) * (55.6 - 2.4) * 37.2, 3), 'volume ' + q.t.volume);
  b.length = 120; const q2 = run(part, f); ok(q2.t && size(q2.t) === '115.6 x 55.6 x 38', 'box 120 long: tray follows: ' + (q2.t && size(q2.t)));
  b.length = 100;
  f.trL = 3; f.trW = 2; f.trNotch = 'two'; const q3 = run(part, f); good(q3, '3 x 2 and two notches');
  ok(q3.t.cells === 6 && near(q3.t.cell[0], (95.6 - 2.4 - 2.4) / 3) && near(q3.t.cell[1], (55.6 - 2.4 - 1.2) / 2), '6 compartments ' + JSON.stringify(q3.t.cell));
  ok(near(q3.t.notch, 10) && q3.t.volume > q.t.volume && shells(q3.r.mesh).length === 2, 'notches 10 deep, still two pieces: ' + q3.t.notch);
  f.trShow = true; const q4 = run(part, f); good(q4, 'show in place');
  const s4 = shells(q4.r.mesh); ok(s4.length === 2 && s4.every((c) => c.hi[0] - c.lo[0] <= 100.001), 'inside the box, two pieces');
  f.clearance = 0; refused(part, f, /clearance above 0/, 'show in place with no clearance');
  f.clearance = 30; f.trShow = false; refused(part, f, /No room is left/, 'clearance 30');
  f.clearance = 0.2; f.trHigh = 39; refused(part, f, /at most 38 mm/, 'higher than the rim');
  f.trHigh = 20; ok(size(run(part, f).t).endsWith(' x 20'), 'typed height');
  f.trHigh = 0; f.trRest = 10; refused(part, f, /no ledge 10 mm above the floor.*stack trays/s, 'rest in a typed box'); f.trRest = 0;
  f.wall = 30; refused(part, f, /leave no room/, 'walls too thick'); f.wall = 1.2;
  f.trNotchW = 80; refused(part, f, /finger notch 80 mm wide does not fit/, 'notch too wide'); f.trNotchW = 20;
  f.trL = 40; refused(part, f, /whole numbers from 1 to 12/, 'count'); f.trL = 1; f.trW = 1;
  f.trNotch = 'none'; b.boxShape = 'round'; b.boxD = 70; b.boxFlat = 0; const q5 = run(part, f); good(q5, 'round cup'); ok(q5.t && size(q5.t) === '65.6 x 65.6 x 38', 'round ' + (q5.t && size(q5.t)));
  delete b.boxShape;
  b.bottom = 0; refused(part, f, /no floor/, 'box without a floor'); b.bottom = 2;
  part.features.splice(part.features.indexOf(b), 1); refused(part, f, /box this tray was made for is gone/, 'box deleted');
}

section('Box and lid, plug lid; other lids');
{
  const part = P.newPart('L'); const b = P.addFeature(part, 'boxlid', { mode: 'sizes' }); const f = newTray(part, { trFor: b.id });
  const q = run(part, f); good(q, 'box and lid');
  const inner = [b.length - 2 * b.wall - 0.4, b.width - 2 * b.wall - 0.4], h = b.height - b.floor - b.depth - 0.2;
  ok(q.t && near(q.t.size[0], inner[0]) && near(q.t.size[1], inner[1]) && near(q.t.size[2], h), `under the plug ${q.t && size(q.t)} want ${inner} ${h}`);
  ok(shells(q.r.mesh).length === 3, 'box, lid, tray: ' + shells(q.r.mesh).length);
  f.trHigh = h + 1; refused(part, f, /lid reaches 4 mm into the box/, 'into the plug'); f.trHigh = 0;
  b.style = 'flat'; ok(near(run(part, f).t.size[2], b.height - b.floor), 'flat lid: up to the rim');
  b.style = 'plug'; b.cellsL = 2; refused(part, f, /something inside/, 'dividers in the box'); delete b.cellsL;
  b.posts = 4; refused(part, f, /something inside/, 'screw posts in the box');
}

section('Drawer box');
{
  const part = P.newPart('D'); const b = P.addFeature(part, 'hardware', { kind: 'drawerbox', op: 'new' }); const f = newTray(part, { trFor: b.id });
  const q = run(part, f); good(q, 'drawer');
  // drawer inside: (80 - 4 - 0.4) - 8 = 67.6 wide
  ok(q.t && near(q.t.cavity[0], 67.6) && near(q.t.size[0], 67.2), 'fits the drawer interior, not the shell: ' + (q.t && JSON.stringify([q.t.size, q.t.cavity])));
  ok(near(q.t.size[2], q.t.cavity[2]), 'up to the drawer rim');
  for (const show of ['both', 'drawer', 'inplace']) { b.dbShow = show; f.trShow = true; good(run(part, f), 'in place, ' + show); }
  b.dbShow = 'box'; refused(part, f, /drawer shown/, 'in place with the drawer hidden'); f.trShow = false; good(run(part, f), 'laid out with the drawer hidden');
}

/** A sketched outline extruded up by h, shelled with wall 2, top open. */
const shelled = (pts, h, wall = 2, extra) => {
  const part = P.newPart('R'), s = S.newSketch();
  const ids = pts.map(([x, y]) => S.addPoint(s, x, y));
  ids.forEach((a, i) => S.addLine(s, a, ids[(i + 1) % ids.length]));
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s });
  P.addFeature(part, 'extrude', { sketch: sk.id, depth: h, op: 'add' });
  extra?.(part);
  const r = build(part);
  if (!r.faces) throw new Error(JSON.stringify([...r.results.values()]));
  const top = r.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.99).sort((a, c) => c.at[1] - a.at[1])[0];
  const sh = P.addFeature(part, 'shell', { t: wall, faces: [B.faceRef(top)] });
  const r2 = build(part);
  const rim = r2.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.99).sort((a, c) => c.at[1] - a.at[1])[0];
  return { part, sh, rim: rim && B.faceRef(rim), r: r2 };
};

section('A shelled L-shaped block, its rim picked');
{
  const c = shelled([[0, 0], [80, 0], [80, 30], [30, 30], [30, 70], [0, 70]], 25);
  const f = newTray(c.part, { trFor: 'rim', trRim: c.rim, trRimAt: c.rim.at });
  const q = run(c.part, f); good(q, 'L tray');
  ok(q.t && size(q.t) === '75.6 x 65.6 x 23' && near(q.t.cavity[2], 23), 'L: 75.6 x 65.6 x 23: ' + (q.t && size(q.t)));
  const s = shells(q.r.mesh); ok(s.length === 2, 'two pieces: ' + s.length);
  const body = build({ ...c.part, features: c.part.features.filter((g) => g.id !== f.id) }).stats.volume;
  f.trShow = true; const q2 = run(c.part, f); good(q2, 'L in place');
  // (the shell step leaves flat slivers in its hollow that join whatever stands in it to the part, so volumes are compared, not shells)
  ok(near(q2.r.stats.volume, body + q2.t.volume, 0.5), `stands clear of the walls: ${q2.r.stats.volume} = ${body} + ${q2.t.volume}`);
  f.trShow = false; f.trNotch = 'two'; f.trL = 2; good(run(c.part, f), 'L with notches and dividers');
  f.trNotch = 'none'; f.trL = 1; c.sh.t = 3; const q3 = run(c.part, f); ok(q3.t && size(q3.t) === '73.6 x 63.6 x 22', 'shell 3: tray follows: ' + (q3.t ? size(q3.t) : q3.x.message));
  f.trRest = 5; refused(c.part, f, /no ledge 5 mm/, 'no ledge in a straight cavity');
}

section('A vase narrower at the rim, a ledge, an island, a dip');
{
  // revolved profile (x = radius, y = height): outside 30 at the floor to 20 at the rim
  const part = P.newPart('V'), s = S.newSketch();
  const loft = (pts) => { const ids = pts.map(([x, y]) => S.addPoint(s, x, y)); ids.forEach((a, i) => S.addLine(s, a, ids[(i + 1) % ids.length])); };
  // the hollow section itself: floor 2 thick, wide below (radius 28), narrowing to radius 18 at the rim
  loft([[0, 0], [30, 0], [30, 15], [20, 30], [20, 40], [18, 40], [18, 30], [28, 15], [28, 2], [0, 2]]);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
  const axis = P.addFeature(part, 'revolve', { sketch: sk.id, axis: { kind: 'world', axis: 'y' }, angle: 360, op: 'add' });
  let r = build(part);
  if (r.results.get(axis.id).status !== 'ok') ok(false, 'vase: ' + r.results.get(axis.id).message);
  const rim = r.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.99).sort((a, c) => c.at[1] - a.at[1])[0];
  const f = newTray(part, { trFor: 'rim', trRim: B.faceRef(rim) });
  const q = run(part, f); good(q, 'vase tray');
  ok(q.t && near(q.t.size[0], 35.6, 0.02) && near(q.t.size[2], 38, 0.01), 'sized by the rim (35.6), 38 high: ' + (q.t && size(q.t)));
  f.trShow = true; const q2 = run(part, f); good(q2, 'vase in place'); ok(shells(q2.r.mesh).length === 2, 'clear of the walls');
}
{
  // a ledge: wide above 12, narrow below
  const part = P.newPart('G'); const box = (props) => P.addFeature(part, 'shape', { shape: 'box', length: 60, width: 40, height: 30, ...props });
  const s = S.newSketch();
  const loft = (pts) => { const ids = pts.map(([x, y]) => S.addPoint(s, x, y)); ids.forEach((a, i) => S.addLine(s, a, ids[(i + 1) % ids.length])); };
  loft([[0, 0], [30, 0], [30, 30], [25, 30], [25, 12], [20, 12], [20, 2], [0, 2]]);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
  P.addFeature(part, 'revolve', { sketch: sk.id, axis: { kind: 'world', axis: 'y' }, angle: 360, op: 'add' });
  let r = build(part);
  const rim = r.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.99).sort((a, c) => c.at[1] - a.at[1])[0];
  const f = newTray(part, { trFor: 'rim', trRim: B.faceRef(rim), trRest: 10 });
  const q = run(part, f); good(q, 'on the ledge'); ok(q.t && near(q.t.size[0], 49.6, 0.02) && near(q.t.size[2], 18, 0.01), 'ledge tray 49.6 wide 18 high: ' + (q.t && size(q.t)));
  f.trShow = true; good(run(part, f), 'ledge in place'); f.trShow = false;
  f.trRest = 0; const q0 = run(part, f); ok(q0.t && near(q0.t.size[0], 39.6, 0.02), 'on the floor it takes the narrow size: ' + (q0.t ? size(q0.t) : q0.x.message));
  f.trRest = 14; refused(part, f, /no ledge 14 mm/, 'nothing at that height');
}
{
  const c = shelled([[0, 0], [80, 0], [80, 50], [0, 50]], 25);
  const post = P.addFeature(c.part, 'shape', { shape: 'cylinder', size: 8, length: 8, width: 8, height: 20, at: [40, 25], op: 'add' });
  const f = newTray(c.part, { trFor: 'rim', trRim: c.rim });
  refused(c.part, f, /island|stands inside/, 'a post from the floor');
  const solid = P.newPart('S'), sk = P.addFeature(solid, 'shape', { shape: 'box', length: 40, width: 30, height: 20, op: 'add' });
  const r = build(solid), top = r.faces.filter((x) => x.type === 'plane' && x.n[1] > 0.99)[0];
  const f2 = newTray(solid, { trFor: 'rim', trRim: B.faceRef(top) });
  refused(solid, f2, /not hollow/, 'a solid block');
  refused(solid, newTray(solid, {}), /Choose what the tray is for/, 'nothing chosen');
}

section('File, parameters');
{
  const { part, b } = openbox(); const f = newTray(part, { trFor: b.id, trL: 2 });
  ok(P.fileVersion(part) === 253 && P.VERSION >= 253 && TR.usesTray(part), 'a part with a tray takes version 253: ' + P.fileVersion(part));
  const plain = openbox().part; ok(P.fileVersion(plain) < 253, 'a box alone does not');
  const text = P.toJSON(part), back = P.readPart(text);
  const g = back.features.find((x) => x.id === f.id);
  ok(g.kind === 'tray' && g.trFor === b.id && g.trL === 2 && g.trFloor === 0.8 && size(run(back, g).t) === '95.6 x 55.6 x 38', 'round trip');
  let threw = false; try { P.readPart(text.replace('"trFloor": 0.8', '"trFloor": "x"').replace('"trFloor":0.8', '"trFloor":"x"')); } catch { threw = true; }
  ok(threw, 'a tampered file is refused');
  const fields = PP.PARAM_FIELDS.hardware;
  for (const k of ['clearance', 'trFloor', 'wall', 'trHigh', 'trRest', 'trL', 'trW', 'trDiv', 'trNotchW', 'gap']) ok(!!fields?.[k] && fields[k].when({ ...f, trL: 2, trNotch: 'two' }), 'parameter field ' + k);
}
console.log(`\ntest-tray: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
