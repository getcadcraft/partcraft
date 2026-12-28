#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-joint-plate.mjs — joint plates of a Structural member (MW.1743; joint-plate.js, weldment.js, part.js version 272; the public source wrote it as 159).
 * HSS2X2X1/4 members on the front plane, reach 120, margin 10 (a strip 70.8 wide, h = 35.4 each side of the line):
 *   - a T (a post landing on a chord): area 4Rh + 2h(R − h), smallest rectangle 240 × 155.4; a plate against the + face adds
 *     exactly area × thickness to the part, one against the − face the same, one on the middle plane overlaps the members;
 *   - three members from one point at 0°, 45° and 90°: the two edges are carried back into a square corner,
 *     area 4Rh + 2h(R − √2h) − h²;
 *   - a corner radius rounds the inside and outside corners; one too large is refused with the largest that fits every plate,
 *     and that largest one keeps the plates whole;
 *   - equal joints, mirrored ones too, are one line of the cut list; joints picked one by one, a joint's own thickness;
 *     members not in one plane, all in one line, or whose strips do not meet are skipped with the reason; overlaps are told;
 *   - the file (version 272, read back, tampering refused, a sketch placed on a plate face), the CSV and the parameters.
 *   node bin/test-partcraft-joint-plate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const load = (p) => import(pathToFileURL(p).href);   // a bare path is not an import on Windows
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + n + (d ? ' - ' + d : '')); } };
const I18N = await load(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await load(DEV + 'kernel.js'), P = await load(DEV + 'part.js'), S = await load(DEV + 'sketch.js'), W = await load(DEV + 'weldment.js'), PP = await load(DEV + 'params-part.js');
const { default: Module } = await load(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const JP = (more = {}) => ({ t: 8, reach: 120, margin: 10, radius: 0, side: 'plus', all: true, over: {}, ...more });
/** A part with one sketch per plane, their lines [x0, y0, x1, y1], and one member feature along all of them. */
function frame(planes, jointPlates, props = {}) {
  const part = P.newPart('Joint');
  const segs = [];
  for (const [name, lines] of planes) {
    const sk = S.newSketch();
    const ids = lines.map(([a, b, c, d]) => S.addLine(sk, [a, b], [c, d]).id);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name }, sketch: sk });
    segs.push(...ids.map((line) => ({ sketch: s.id, line })));
  }
  const m = P.addFeature(part, 'member', { segs, section: 'HSS2X2X1/4', ...(jointPlates ? { jointPlates } : {}), ...props });
  return { part, m };
}
const build = (f) => { const g = K.regenerate(f.part, M); return { g, r: g.results.get(f.m.id), info: g.results.get(f.m.id).info }; };
const plates = (info) => info?.jointPlates?.items || [];
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const R = 120, h = 50.8 / 2 + 10;
const T_LINES = [['front', [[-300, 0, 300, 0], [0, 0, 0, 250]]]];   // a chord and a post landing on its middle
const areaT = 4 * R * h + 2 * h * (R - h);

// a T: the outline, its rectangle, and where the plate lies
const plain = build(frame(T_LINES, null));
const t = build(frame(T_LINES, JP()));
ok(t.r.status === 'ok', 'a T with a joint plate builds', t.r.status + ' ' + (t.r.why || ''));
const it = plates(t.info)[0];
ok(plates(t.info).length === 1 && it.members.join() === '0,1', 'one joint plate, of members 1 and 2', JSON.stringify(t.info?.jointPlates));
ok(!!it && near(it.area, areaT, 1e-6 * areaT), `its area is 4Rh + 2h(R − h) = ${areaT.toFixed(2)} mm²`, it && it.area.toFixed(3));
ok(!!it && near(it.w, 2 * R, 1e-6) && near(it.h, R + h, 1e-6), `its smallest rectangle is ${2 * R} × ${(R + h).toFixed(1)}`, it && `${it.w} × ${it.h}`);
ok(near(t.g.stats.volume - plain.g.stats.volume, areaT * 8, 1e-4 * areaT), 'against the + face it adds area × thickness', (t.g.stats.volume - plain.g.stats.volume).toFixed(2));
ok(near(t.g.stats.bbox.max[2], 25.4 + 8, 1e-6) && near(t.g.stats.bbox.min[2], -25.4, 1e-6), 'and stands on the members (z to 33.4)', String(t.g.stats.bbox.max[2]));
ok(t.g.faces.some((x) => x.name === 'f2.joint:1:0:1') && t.g.faces.some((x) => x.name === 'f2.joint:1:0:0'), 'its two faces have names', t.g.faces.map((x) => x.name).filter((n) => n?.includes('joint')).join());
{
  const on = frame(T_LINES, JP());
  const sk = S.newSketch(); S.addLine(sk, [0, 0], [10, 0]);
  P.addFeature(on.part, 'sketch', { plane: { kind: 'face', feature: on.m.id, face: 'named', name: 'f2.joint:1:0:1' }, sketch: sk });
  let read = false;   // the mesh kernel cannot build a sketch on a member's face; the file must still open
  try { read = !!P.readPart(P.toJSON(on.part)); } catch (e) { read = e.message; }
  ok(read === true, 'a file with a sketch on a plate face opens again (the face names are ones a plane may use)', String(read));
}
const minus = build(frame(T_LINES, JP({ side: 'minus' })));
ok(near(minus.g.stats.bbox.min[2], -33.4, 1e-6) && near(minus.g.stats.volume - plain.g.stats.volume, areaT * 8, 1e-4 * areaT), 'against the − face it lies on the other side');
const mid = build(frame(T_LINES, JP({ side: 'mid' })));
const grew = mid.g.stats.volume - plain.g.stats.volume;
ok(near(mid.g.stats.bbox.max[2], 25.4, 1e-6) && grew > 0 && grew < areaT * 8 - 1000, 'on the middle plane it passes through the members', grew.toFixed(1));

// three members from one point: the corner behind it is filled
const corner = build(frame([['front', [[0, 0, 300, 0], [0, 0, 0, 300], [0, 0, 200, 200]]]], JP()));
const areaC = 4 * R * h + 2 * h * (R - Math.SQRT2 * h) - h * h;
ok(plates(corner.info).length === 1 && near(plates(corner.info)[0].area, areaC, 1e-6 * areaC), `three from a point: a square corner behind it, area ${areaC.toFixed(2)}`, plates(corner.info)[0]?.area.toFixed(3));

// rounded corners: the T has two inside and six outside corners
const round = build(frame(T_LINES, JP({ radius: 10 })));
const areaR = areaT + (2 - 6) * (1 - Math.PI / 4) * 100;
ok(round.r.status === 'ok' && near(plates(round.info)[0]?.area, areaR, 1.5), 'radius 10 rounds them', plates(round.info)[0]?.area.toFixed(2) + ' want ' + areaR.toFixed(2));
const big = build(frame(T_LINES, JP({ radius: 40 })));
ok(big.r.status !== 'ok' && /35\.4/.test(JSON.stringify(big.r)), 'a radius that does not fit is refused, naming the largest that does', JSON.stringify(big.r).slice(0, 200));
const full = build(frame(T_LINES, JP({ radius: 35.4 })));
const areaF = areaT + (2 - 6) * (1 - Math.PI / 4) * 35.4 * 35.4;
ok(full.r.status === 'ok' && near(plates(full.info)[0]?.area, areaF, 15), 'that largest radius keeps the whole plate', (plates(full.info)[0]?.area ?? 0).toFixed(1) + ' want ' + areaF.toFixed(1));

// two equal joints, picked joints and a joint's own thickness
const TWO = [['front', [[-600, 0, 600, 0], [-300, 0, -300, 250], [300, 0, 300, 250]]]];
const two = build(frame(TWO, JP()));
const jointRows = (info) => W.cutList(info).filter((x) => x.kind === 'joint');
ok(plates(two.info).length === 2 && jointRows(two.info).length === 1 && jointRows(two.info)[0].qty === 2 && jointRows(two.info)[0].items.join(' ') === '1+2 1+3', 'two equal joints are one cut list line, quantity 2', JSON.stringify(jointRows(two.info)));
const keys = (two.info.jointPlates?.joints || []).map((j) => j.key);
ok(keys.join(' ') === '-300,0,0 300,0,0', 'each joint is known by where it is', keys.join(' '));
const off = build(frame(TWO, JP({ over: { [keys[0]]: { on: false } } })));
ok(plates(off.info).length === 1 && plates(off.info)[0].key === keys[1] && off.info.jointPlates.joints[0].on === false, 'every joint but one unticked');
const picked = build(frame(TWO, JP({ all: false, over: { [keys[1]]: { on: true } } })));
ok(plates(picked.info).length === 1 && plates(picked.info)[0].key === keys[1], 'only the ticked joint');
const own = build(frame(TWO, JP({ over: { [keys[1]]: { t: 12, reach: 80, margin: 5 } } })));
ok(jointRows(own.info).map((x) => x.t).sort((a, b) => a - b).join() === '8,12' && near(plates(own.info)[1].w, 160, 1e-6), "a joint's own thickness and reach", JSON.stringify(plates(own.info)));
ok(two.info.jointPlates.overlaps.length === 0, 'plates apart from each other: nothing told');

// one radius for every plate: the message names what fits the narrowest of them
const narrow = { [keys[1]]: { margin: 2 } };
const tight = build(frame(TWO, JP({ radius: 30, over: narrow })));
ok(tight.r.status !== 'ok' && /27\.4/.test(JSON.stringify(tight.r)), 'the largest radius is the one every plate takes', JSON.stringify(tight.r).slice(0, 200));
ok(build(frame(TWO, JP({ radius: 27.4, over: narrow }))).r.status === 'ok', 'and it builds');

// mirrored joints, their members drawn in another order, rounded: still one line
const mirrored = build(frame([['front', [[-600, 0, 600, 0], [-300, 0, -300, 250], [-300, 0, -520, 260], [300, 0, 520, 260], [300, 0, 300, 250]]]], JP({ radius: 10 })));
ok(plates(mirrored.info).length === 2 && jointRows(mirrored.info).length === 1 && jointRows(mirrored.info)[0].qty === 2, 'mirrored rounded plates are one line, quantity 2', JSON.stringify(jointRows(mirrored.info).map((x) => [x.qty, x.area, x.w, x.h])));

// a joint and a turned copy of it, their points rounded to 0.001 mm: still one line
const turned = build(frame([['front', [[-3000, 0, -2930.552, 120.045], [2896.79, 92.635, 3000, 0], [-3000, 0, -2807.091, 392.32], [3000, 0, 2655.698, 269.416], [2980.426, -218.833, 3000, 0], [-3218.185, -25.816, -3000, 0]]]], JP({ margin: 5, reach: 290.428 }), { section: 'PIPE2STD' }));
ok(plates(turned.info).length === 2 && jointRows(turned.info).length === 1 && jointRows(turned.info)[0].qty === 2, 'a turned copy with rounded points is the same plate', JSON.stringify(jointRows(turned.info).map((x) => [x.qty, x.area])));

// members shorter than the plate is wide: the radius named still builds
const stubs = (radius) => build(frame([['front', [[-30, 0, 30, 0], [0, 0, 0, 30]]]], JP({ radius }), { section: 'HSS4X4X1/4' }));
const tooRound = stubs(100);
ok(tooRound.r.status !== 'ok' && /most 15\./.test(tooRound.r.message || ''), 'very short members: a smaller largest radius', tooRound.r.message);
ok(stubs(15).r.status === 'ok', 'and it builds');

// joints close together: their plates overlap, and that is told
const close = build(frame([['front', [[-600, 0, 600, 0], [-320, 250, -20, 0], [320, 250, 20, 0]]]], JP()));
ok(plates(close.info).length === 2 && close.info.jointPlates.overlaps.length === 1 && close.info.jointPlates.overlaps[0].join(' | ') === '0,1 | 0,2', 'two overlapping plates are told', JSON.stringify(close.info?.jointPlates?.overlaps));

// a section held off its line: the strips do not meet, so no plate rather than one in pieces
const off45 = build(frame(T_LINES, JP({ margin: 0 }), { section: 'L3X3X1/4', anchor: 'tc', rotate: 45 }));
ok(off45.r.status === 'ok' && plates(off45.info).length === 0 && off45.info.jointPlates.skipped[0]?.why === 'apart', 'strips that do not meet: skipped', JSON.stringify(off45.info?.jointPlates ?? off45.r));

// no plate where the members are not in one plane, or are all in one line; no joint at a plain corner
const space = build(frame([['front', [[0, 0, 300, 0], [0, 0, 0, 300]]], ['right', [[0, 0, 300, 0]]]], JP()));
ok(space.r.status === 'ok' && plates(space.info).length === 0 && space.info.jointPlates.skipped[0]?.why === 'flat', 'members along X, Y and Z: skipped, not in one plane', JSON.stringify(space.info?.jointPlates));
const inLine = build(frame([['front', [[-300, 0, 300, 0]]], ['top', [[0, 0, 200, 0]]]], JP()));   // a stub lying along a chord
ok(plates(inLine.info).length === 0 && inLine.info?.jointPlates?.skipped[0]?.why === 'line', 'members all in one line: skipped', JSON.stringify(inLine.info?.jointPlates ?? inLine.r));
const corners = build(frame([['front', [[0, 0, 300, 0], [300, 0, 300, 200]]]], JP()));
ok(corners.r.status === 'ok' && corners.info.jointPlates.joints.length === 0, 'two members at a corner are no joint');
const truss = build(frame([['front', [[-600, 0, 600, 0], [-300, 300, 0, 0], [0, 0, 300, 300]]]], JP()));
ok(plates(truss.info).length === 1 && plates(truss.info)[0].members.join() === '0,1,2', 'two diagonals landing on one point of a chord', JSON.stringify(truss.info?.jointPlates));

// the file, the CSV, the parameters
const f = frame(T_LINES, JP({ over: { '0,0,0': { margin: 12 } } }));
const text = P.toJSON(f.part), saved = JSON.parse(text);
ok(saved.version === 272 && P.VERSION >= 272, 'a part with joint plates saves as version 272, so an older PartCraft refuses it', String(saved.version));
{ const pub = JSON.parse(text); pub.version = 159; const back = P.readPart(JSON.stringify(pub)); ok(!!back.features.find((f) => f.type === 'member')?.jointPlates, 'a file the public source saved as version 159 opens with its joint plates'); }
const back = P.readPart(text).features.find((x) => x.type === 'member');
ok(JSON.stringify(back.jointPlates) === JSON.stringify(f.m.jointPlates), 'read back the same', JSON.stringify(back.jointPlates));
const bad = (fn) => { const q = JSON.parse(text); fn(q.features.find((x) => x.type === 'member').jointPlates); try { P.readPart(JSON.stringify(q)); return false; } catch (e) { return /bad/.test(e.message); } };
ok(bad((x) => { x.t = -1; }) && bad((x) => { x.reach = 'far'; }) && bad((x) => { x.side = 'left'; }) && bad((x) => { x.radius = -2; }) && bad((x) => { x.over = { '0,0,0': { t: 0 } }; }) && bad((x) => { x.over = { '0,0,0': { on: 'yes' } }; }), 'tampered joint plates refused');
ok(JSON.parse(P.toJSON(frame(T_LINES, null).part)).version === 5, 'a member without them keeps version 5');
const csv = W.cutListCsv(W.cutList(t.info), { head: ['Item', 'Qty', 'Piece', 'Section', 'Size', 'Ends', 'Members'], member: 'Member', cap: 'End cap', gusset: 'Gusset', joint: 'Joint plate', area: 'area', square: 'square', fit: 'cut to fit' });
ok(csv.split('\n').some((l) => l.includes(',Joint plate,,"240.0 x 155.4 x 8, area 22982 mm2",,1+2')), 'the CSV line: size, area and the members', csv);
const g = frame(T_LINES, JP());
build(g);
const targets = PP.paramTargetKeys(g.part);
ok(['jointT', 'jointReach', 'jointMargin', 'jointRadius'].every((k) => targets.has(g.m.id + '.' + k)), 'thickness, reach, margin and radius are parameter targets');
PP.partAdapter.targets(g.part).get(g.m.id + '.jointReach').set(200);
ok(near(plates(build(g).info)[0]?.w, 400, 1e-6), 'and a reach set through one rebuilds the plate');

K.clearCheckpoints();
// the panel: unticking Joint plates takes an equation on their thickness with it, so the file still opens
const WUI = await load(DEV + 'weld-ui.js');
const f0 = frame([['front', [[-300, 0, 300, 0], [0, 0, 0, 250]]]], JP());
const raw = JSON.parse(P.toJSON(f0.part));
raw.params = { vars: [{ name: 'thk', expr: '8' }], links: [{ target: f0.m.id + '.jointT', expr: 'thk' }] };
const linked = P.readPart(JSON.stringify(raw)), member = linked.features.find((x) => x.type === 'member');
const ticks = [], stub = () => ({});
WUI.installWeldUI({ el: stub, check: (label, value, onchange) => { ticks.push({ label, onchange }); return {}; }, field: () => [], numInput: stub, selectInput: stub, btn: stub, status: () => {},
  setFeature: (id, label, fn) => fn(member), fmt: String, download: () => {}, part: linked, regen: null, sel: null, pick: null }).panel(member, [], []);
ticks.find((c) => c.label === I18N.t('weld.ui.joint_plates')).onchange(false);
let reopens = '';
try { P.readPart(P.toJSON(linked)); } catch (e) { reopens = e.message; }
ok(!member.jointPlates && !reopens, 'unticked in the panel: the equation goes too and the file opens', reopens);

console.log(`\ntest-partcraft-joint-plate: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
