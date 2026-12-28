#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bent-part.mjs — MW.1467: bent-part.js on STEP files made by this app's own exact export (mesh kernel in Node), read back by
 * step/read.js, unfolded and checked by laser-check.js's bendCheck and the starter bend sets. Light: seconds.
 *   node tools/partcraft-test/test-bent-part.mjs [--verbose] [--write <dir>]   --write keeps the STEP files (for the browser check)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
const W = process.argv.indexOf('--write'), OUT = W > 0 ? process.argv[W + 1] : null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const SE = await import(DEV + 'step-exact.js'), RD = await import(DEV + 'step/read.js');
const { plateOf } = await import(DEV + 'plate-outline.js');
const { bentPartOf } = await import(DEV + 'bent-part.js');
const ST = await import(REPO + '/lib/laser/laser-rule-starters.js');
const { DEFAULT_ROWS } = await import(DEV + 'sheet-limits.js');
const C = await import(REPO + '/lib/laser/laser-check.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };

const sketchOn = (part, draw, plane = front) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
function solid(name, draw, depth, after) {
  const part = P.newPart(name);
  const sk = sketchOn(part, draw);
  P.addFeature(part, 'extrude', { sketch: sk.id, depth });
  after?.(part);
  const r = K.regenerate(part, M);
  const bad = [...r.results.values()].find((x) => x.status !== 'ok');
  if (bad) throw new Error(name + ': ' + bad.message);
  const text = SE.stepExact(r, name, { segments: 64 }).text;
  if (OUT) fs.writeFileSync(path.join(OUT, name + '.step'), text);
  const solids = RD.readStep(new TextEncoder().encode(text)).solids;
  solids.mesh = r.mesh;                      // the same body as facets only, with no surfaces
  return solids;
}
const bracket = (s) => {
  S.addArc(s, [5, 5], [0, 5], [5, 0]); S.addLine(s, [5, 0], [30, 0]); S.addLine(s, [30, 0], [30, 2]); S.addLine(s, [30, 2], [5, 2]);
  S.addArc(s, [5, 5], [2, 5], [5, 2]); S.addLine(s, [2, 5], [2, 20]); S.addLine(s, [2, 20], [0, 20]); S.addLine(s, [0, 20], [0, 5]);
};

function exported(part, name) {
  const r = K.regenerate(part, M, { checkpoints: false });
  const bad = [...r.results.values()].find((x) => x.status !== 'ok');
  if (bad) throw new Error(name + ': ' + bad.message);
  const text = SE.stepExact(r, name, { segments: 64 }).text;
  if (OUT) fs.writeFileSync(path.join(OUT, name + '.step'), text);
  return RD.readStep(new TextEncoder().encode(text)).solids;
}
/** A 40 × 30 plate, 2 thick, inside radius 1, flanges on the edges given, a round hole (or a slot) `gap` mm from the far edge. */
function sheet(name, flanges, { gap = 3, slotCut = false } = {}) {
  const part = P.newPart(name);
  let ids;
  const sk = sketchOn(part, (s) => {
    S.addRect(s, [0, 0], [40, 30]);
    ids = s.entities.filter((e) => e.type === 'line').map((e) => e.id);
    if (slotCut) S.addRect(s, [10, 30 - gap - 3], [30, 30 - gap]); else S.addCircle(s, [20, 30 - gap - 2], 2);
  });
  const base = P.addFeature(part, 'sheetbase', { sketch: sk.id, t: 2, r: 1, k: 0.44 });
  const mids = [[20, 0, 2], [40, 15, 2], [20, 30, 2], [0, 15, 2]];
  for (const [edge, length] of flanges) P.addFeature(part, 'sheetflange', { edge: { faces: [base.id + '.end', base.id + '.side:' + ids[edge]], at: mids[edge] }, angle: 90, length });
  return exported(part, name);
}
const steel = { name: 's', ...ST.starterRules('bend/mild-steel', 2) };
const BA = Math.PI / 2 * (1 + 0.44 * 2);
const found = (flat, rules, th = 2) => C.bendCheck(flat, rules, { thickness: th }).findings;
const short = (f) => f.map((q) => q.code + ' ' + Math.round(q.value * 100) / 100 + '/' + Math.round(q.limit * 100) / 100).join(', ');

const L = sheet('l-bracket', [[2, 15]]);
ok(L.length === 1 && plateOf(L[0]).why === 'bent', 'the L bracket is not a flat plate');
const l = bentPartOf(L[0]);
ok(l.ok && near(l.thickness, 2, 1e-4) && l.bends.length === 1 && near(l.bends[0].angle, 90, 1e-3) && near(l.bends[0].r, 1, 1e-6) && near(l.bends[0].length, 40, 1e-4), 'L: 2 thick, one 90 degree bend, radius 1: ' + JSON.stringify([l.thickness, l.bends, l.why]));
if (l.ok) {
  const f = l.flat(0.44);
  const w = f.box.x1 - f.box.x0, h = f.box.y1 - f.box.y0;
  ok(near(Math.max(w, h), 30 + BA + 15, 1e-3) && near(Math.min(w, h), 40, 1e-3), 'L: flat 40 x 47.953: ' + w + ' ' + h);
  ok(f.loops.length === 2 && f.flanges.length === 2 && near(Math.min(...f.flanges.map((q) => q.length)), 15, 1e-3), 'L: one hole, flange 15: ' + JSON.stringify(f.flanges.map((q) => q.length)));
  const r = found(f, steel);
  ok(short(r) === 'radius-small 1/2, hole-near-bend ' + Math.round((3 + BA / 2) * 100) / 100 + '/5', 'L with the mild steel bend starter: radius and hole, the flange passes: ' + short(r));
  ok(!found(f, { ...steel, minBendR: 1, holeBend: 4 }).length, 'with the rules changed the findings go');
  ok(short(found(f, { name: 'x', minFlange: { xT: 8, plusR: true } })) === 'flange-short 15/17', 'a longer flange rule lists it: ' + short(found(f, { name: 'x', minFlange: { xT: 8, plusR: true } })));
  ok(short(found(f, { name: 'x', maxBendLen: 30, maxFlatW: 45, maxFlatH: 45, bendEdge: 20 })) === 'bend-near-edge ' + Math.round((15 + BA / 2) * 100) / 100 + '/20, bend-long 40/30, flat-too-big 47.95/45', 'edge, length and flat size: ' + short(found(f, { name: 'x', maxBendLen: 30, maxFlatW: 45, maxFlatH: 45, bendEdge: 20 })));
  const k0 = l.flat(0.3);
  ok(near(Math.max(k0.box.x1 - k0.box.x0, k0.box.y1 - k0.box.y0), 45 + Math.PI / 2 * 1.6, 1e-3), 'the K-factor changes the flat size');
  ok(near(Math.hypot(...[0, 1, 2].map((i) => f.at3(r[1].at[0], r[1].at[1])[i])), Math.hypot(...f.at3(r[1].at[0], r[1].at[1]))), 'a finding has a place on the folded part');
  const plain = C.cutCheck({ shapes: [{ layer: 'CUT', loops: f.loops, closed: true }] }, { name: 'h', minHole: 4.5 });
  ok(plain.findings.length === 1 && plain.findings[0].code === 'hole-small' && near(plain.findings[0].value, 4, 1e-6), 'the flat rules run on the flat pattern, the hole read as round: ' + short(plain.findings));
}
const slotted = bentPartOf(sheet('l-slot', [[2, 15]], { slotCut: true })[0]);
ok(slotted.ok && short(found(slotted.flat(), steel)).includes('cutout-near-bend'), 'a slot near the bend is a cutout: ' + (slotted.ok ? short(found(slotted.flat(), steel)) : slotted.why));

const u = bentPartOf(sheet('u-channel', [[0, 6], [2, 15]], { gap: 12 })[0]);
ok(u.ok && u.bends.length === 2 && near(u.thickness, 2, 1e-4), 'U: two bends: ' + JSON.stringify(u.ok ? u.bends : u));
if (u.ok) {
  const f = u.flat();
  ok(near(Math.max(f.box.x1 - f.box.x0, f.box.y1 - f.box.y0), 30 + 2 * BA + 21, 1e-3) && f.flanges.length === 2 && near(Math.min(...f.flanges.map((q) => q.length)), 6, 1e-3), 'U: flat size and two flanges, the web is not one: ' + JSON.stringify([f.box, f.flanges.map((q) => q.length)]));
  ok(short(found(f, steel)) === 'radius-small 1/2, radius-small 1/2, flange-short 6/9', 'U: the 6 flange is short: ' + short(found(f, steel)));
  ok(short(found(f, { name: 'x', bendBend: 40 })) === 'bend-near-bend ' + Math.round((30 + BA) * 100) / 100 + '/40', 'U: bend to bend: ' + short(found(f, { name: 'x', bendBend: 40 })));
}

// a Z profile drawn and pulled 30 deep: 2 thick, inside radius 2
const zed = (s) => {
  S.addLine(s, [0, 0], [20, 0]); S.addArc(s, [20, 4], [20, 0], [24, 4]); S.addLine(s, [24, 4], [24, 16]); S.addArc(s, [26, 16], [26, 18], [24, 16]);
  S.addLine(s, [26, 18], [45, 18]); S.addLine(s, [45, 18], [45, 20]); S.addLine(s, [45, 20], [26, 20]); S.addArc(s, [26, 16], [26, 20], [22, 16]);
  S.addLine(s, [22, 16], [22, 4]); S.addArc(s, [20, 4], [20, 2], [22, 4]); S.addLine(s, [20, 2], [0, 2]); S.addLine(s, [0, 2], [0, 0]);
};
const z = bentPartOf(solid('z-bracket', zed, 30)[0]);
ok(z.ok && near(z.thickness, 2, 1e-4) && z.bends.length === 2 && z.bends.every((b) => near(b.r, 2, 1e-6) && near(b.angle, 90, 1e-3)), 'Z: two bends of radius 2: ' + JSON.stringify(z.ok ? z.bends : z));
if (z.ok) {
  const f = z.flat(), ba = Math.PI / 2 * (2 + 0.88);
  ok(near(Math.max(f.box.x1 - f.box.x0, f.box.y1 - f.box.y0), 20 + 12 + 19 + 2 * ba, 1e-3), 'Z: developed length: ' + JSON.stringify(f.box));
}
// a hole that runs into the bend of an L
const onBend = solid('hole-on-bend', bracket, 40, (part) => {
  const k = sketchOn(part, (s) => S.addPoint(s, 6, -20), { kind: 'base', name: 'top' });
  P.addFeature(part, 'hole', { sketch: k.id, kind: 'simple', d: 6, through: true, reverse: true });
});
ok(onBend[0].surfs.length > 9, 'the hole cut the bracket');
const hb = bentPartOf(onBend[0]);
ok(hb.ok && found(hb.flat(), steel).some((q) => /near-bend/.test(q.code) && q.value < Math.PI / 4 * 3.88), 'a hole on the bend is read and listed as nearer the bend line than half the bend: ' + (hb.ok ? short(found(hb.flat(), steel)) : hb.why));
const taper = bentPartOf(solid('taper', (s) => { S.addLine(s, [0, 0], [40, 0]); S.addLine(s, [40, 0], [40, 4]); S.addLine(s, [40, 4], [0, 10]); S.addLine(s, [0, 10], [0, 0]); }, 20)[0]);
ok(!taper.ok && taper.why === 'uneven', 'a tapered block: not one sheet of even thickness: ' + JSON.stringify(taper.why));
const stepped = bentPartOf(solid('stepped', (s) => { S.addLine(s, [0, 0], [40, 0]); S.addLine(s, [40, 0], [40, 5]); S.addLine(s, [40, 5], [20, 5]); S.addLine(s, [20, 5], [20, 12]); S.addLine(s, [20, 12], [0, 12]); S.addLine(s, [0, 12], [0, 0]); }, 30)[0]);
ok(!stepped.ok && stepped.why === 'uneven', 'a stepped block: not one sheet of even thickness: ' + JSON.stringify(stepped.why || stepped.bends));
ok(bentPartOf(null).why === 'empty', 'nothing is empty');
const flatPlate = bentPartOf(solid('plate3', (s) => S.addRect(s, [0, 0], [100, 60]), 3)[0]);
ok(flatPlate.ok && !flatPlate.bends.length, 'a flat plate has no bends');

// the starter sets: every one is a rule set the check reads whole, and bending uses Check sheet metal's own factors
for (const s of ST.STARTERS) for (const th of s.thicknesses) {
  const rules = ST.starterRules(s.id, th), clean = C.cleanRules({ ...rules, name: 'n' });
  if (Object.keys(rules).some((k) => JSON.stringify(rules[k]) !== JSON.stringify(clean[k]))) ok(false, s.id + ' ' + th + ': ' + JSON.stringify([rules, clean]));
}
['Mild steel', 'Stainless steel', 'Aluminium'].forEach((n, i) => {
  const a = DEFAULT_ROWS.find((r) => r.name === n), b = ST.BEND_FACTORS[['mild-steel', 'stainless', 'aluminum'][i]];
  ok(a && a.r === b.r && a.f === b.f && a.h === b.h, n + ': the factors are those of Check sheet metal');
});
const file = C.rulesFromFile(C.rulesToFile([{ ...steel, source: 'typical' }]));
ok(file.ok && JSON.stringify(file.sets[0]) === JSON.stringify(C.cleanRules({ ...steel, source: 'typical' })) && file.sets[0].holeBend.plusR === true, 'bend rules survive a rule file');
console.log(`bent-part: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
