#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-light.mjs — 0.16 MW.1640: Use less filament (print-light.js, print-light-ui.js). A block 80 × 60 × 20 with a press-fit
 * hole, a threaded boss and a snap clip: the places, the bed boxes laid flat and on its side, joining, more places than regions, a
 * job already lighter, clamped values, what the file keeps, and Apply / Put it back over a real print stage with a stand-in card.
 *   node tools/partcraft-test/test-print-light.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };

const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), L = await import(DEV + 'print-light.js'), U = await import(DEV + 'print-light-ui.js');
const PL = await import(DEV + 'print-lists.js'), B = await import(DEV + 'addons/print3d/bodies.js'), ST = await import(DEV + 'addons/print3d/printstage/ps-stage.js');
const EX = await import(DEV + 'addons/print3d/printstage/ps-extras.js'), PR = await import(DEV + 'addons/print3d/printstage/ps-profiles.js');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const part = P.newPart('Block');
const sk = S.newSketch(); S.addRect(sk, [0, 0], [80, 60]);
const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
P.addFeature(part, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: 20 });
const top = { kind: 'fixed', o: [0, 0, 20], n: [0, 0, 1] };
const hs = S.newSketch(); S.addPoint(hs, 12, 12);
P.addFeature(part, 'hole', { sketch: P.addFeature(part, 'sketch', { plane: top, sketch: hs }).id, kind: 'simple', d: 8, depth: 10, through: true });
const bs = S.newSketch(); S.addCircle(bs, [66, 46], 6);
P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: top, sketch: bs }).id, op: 'add', end: 'blind', depth: 8 });
const ts = S.newSketch(); S.addPoint(ts, 66, 46);
P.addFeature(part, 'hole', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 28], n: [0, 0, 1] }, sketch: ts }).id, kind: 'tapped', size: 'M5', d: 4.2, depth: 8, through: false });
P.addFeature(part, 'hardware', { kind: 'clip', plane: top, at: [60, 14], op: 'add' });
const build = K.regenerate(part, M);
ok(build.mesh && build.stats.volume > 0, 'the block builds: ' + build.stats?.volume.toFixed(0) + ' mm³, ' + [...build.results.values()].filter((r) => r.status === 'error').length + ' errors');

const places = L.lightPlaces(part, build);
ok(['hole', 'pin', 'thread', 'clip'].every((w) => places.some((p) => p.what === w)) && places.length === 4, 'places: ' + places.map((p) => p.what + ' ' + p.label).join(' | '));
const mm = build.mesh.positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (let i = 0; i < mm.length; i += 3) { const q = B.toPrinter([mm[i], mm[i + 1], mm[i + 2]]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
const flat = (p) => { const q = B.toPrinter(p); return [q[0] - lo[0], q[1] - lo[1], q[2] - lo[2]]; };
const within = { min: [0, 0, 0], max: [0, 1, 2].map((k) => hi[k] - lo[k]) };
const job = { walls: 3, infill: 40, nozzle: 0.4 };
const plan = L.lightPlan(places, { job, level: 'light', laid: flat, within });
ok(plan.job.walls === 2 && plan.job.infill === 10 && !plan.already, 'the lighter job: ' + JSON.stringify(plan.job));
ok(plan.regions.length === 3 && plan.regions.every((r) => r.walls === 3 && r.infill === 40 && r.light && r.kind === 'box'), 'three regions (boss and its thread touch) at the job\'s values: ' + plan.regions.length);
const holeR = plan.regions.find((r) => Math.abs(r.x - 12) < 1.5);
// part (x, y, z) is (x, −z, y) on the bed: the hole runs along the part's Z, so across the bed's Y; its sides are 4 + 3 = 7 from x = 12
ok(holeR && Math.abs(holeR.w - 14) < 0.1, 'the hole box on the bed, laid flat: ' + JSON.stringify(holeR));
ok(plan.regions.every((r) => r.x - r.w / 2 >= -0.011 && r.x + r.w / 2 <= within.max[0] + 0.011 && r.y - r.d / 2 >= -0.011 && r.y + r.d / 2 <= within.max[1] + 0.011 && r.z >= 0 && r.z + r.h <= within.max[2] + 0.011), 'every box is cut to the part\'s own box');
// turned on its side: the part's Z goes up the bed
const sideLaid = (p) => [p[0], p[1], p[2]];
const sp = L.lightPlan(places, { job, laid: sideLaid });
const hs2 = sp.regions.find((r) => Math.abs(r.x - 12) < 1.5);
ok(hs2 && Math.abs(hs2.d - 14) < 0.1 && Math.abs(hs2.y - 12) < 0.1 && hs2.h >= 20, 'turned on its side the hole box stands up: ' + JSON.stringify(hs2));
ok(L.lightPlan(places, { job: { walls: 2, infill: 5 }, level: 'light', laid: flat }).already && L.lightPlan(places, { job: { walls: 2, infill: 5 }, laid: flat }).regions.length === 0, 'a job already lighter is left alone');
const mixed = L.lightPlan(places, { job: { walls: 1, infill: 30 }, laid: flat });
ok(mixed.job.walls === 1 && mixed.job.infill === 10 && mixed.regions.every((r) => r.walls === 1), 'a level never raises walls: ' + JSON.stringify(mixed.job));
ok(JSON.stringify(L.levelOf({ walls: 99, infill: -5 })) === '{"walls":8,"infill":0}' && L.levelOf('lighter').infill === 5 && L.levelOf('nonsense').infill === 10, 'typed values clamped, unknown level is Light');
const apart = []; for (let i = 0; i < 50; i++) apart.push({ min: [i * 10, 0, 0], max: [i * 10 + 2, 2, 2] });
const j = L.joinBoxes(apart, 32);
ok(j.boxes.length === 32 && j.merged === 18, 'more places than regions: ' + j.boxes.length + ', joined ' + j.merged);
ok(L.joinBoxes([{ min: [0, 0, 0], max: [2, 2, 2] }, { min: [2, 0, 0], max: [4, 2, 2] }]).boxes.length === 1, 'boxes that touch are one');
const none = L.lightPlan(places, { job, laid: flat, max: 0 });
ok(none.regions.length === 0 && none.dropped.length === 4, 'no room for regions: the places are reported dropped');
const s = L.saving({ grams: 20, seconds: 3600 }, { grams: 15, seconds: 3000 }, { price: 25 });
ok(s.share === 0.25 && s.before.cost === 0.5 && s.after.cost === 0.38, 'saving: ' + JSON.stringify(s));

// the card's limit and what the file keeps
const many = Array.from({ length: 40 }, (_, i) => ({ kind: 'box', x: i, y: 0, z: 0, w: 5, d: 5, h: 5, walls: 3, infill: 40, light: i % 2 === 0 }));
ok(EX.cleanExtras({ regions: many }).regions.length === 32 && EX.cleanExtras({ regions: many }).regions[0].light === true && EX.cleanExtras({ regions: many }).regions[1].light === undefined, 'the card keeps 32 regions and the mark');
ok(PR.cleanJob({ regions: many.map((r) => ({ walls: 3, infill: 40, ...EX.regionBox(r) })) }).regions.length === 32, 'the job takes 32 regions');
const kept = PL.cleanChoice({ extras: { regions: [...many.slice(0, 2), { kind: 'body', src: 'b:x', walls: 4, infill: 50 }, { kind: 'box', x: 'no' }] }, light: { before: { walls: null, infill: 15 }, after: { walls: 2, infill: 10 }, sig: 'a', off: ['x', 5], picks: [{ src: 'b:part', point: [1, 2, 3], normal: [0, 0, 1] }, { src: 'b', point: [1] }] } });
ok(kept.extras.regions.length === 3 && kept.light.before.walls === null && kept.light.off.length === 1 && kept.light.picks.length === 1, 'the file keeps the regions and the record, and drops damage');
ok(PL.cleanChoice({ light: { before: { infill: 'x' }, after: {} } }) === null, 'a damaged record is left out');
part.printChoice = kept;
ok(P.readPart(JSON.parse(JSON.stringify(part))).printChoice.light.after.infill === 10, 'save and open keep it');
delete part.printChoice;

// the 3MF writer with 32 regions, both slicer families
{
  const PR3 = await import(DEV + 'print3d.js');
  const mesh = (tris) => PR3.weld(PR3.meshFromTriangles(tris.map((p) => ({ p }))), 1e-4);
  for (const family of ['prusa', 'orca']) {
    const data = PR3.threeMF(mesh(EX.boxTris({ x: 50, y: 50, z: 0, w: 100, d: 100, h: 10 })), { name: 'many', modifiers: { family, list: many.slice(0, 32).map((r) => ({ walls: 3, infill: 40, name: 'region', mesh: mesh(EX.boxTris(r)) })) } });
    const text = new TextDecoder().decode(data);
    ok((text.match(/ParameterModifier|subtype="modifier_part"/g) || []).length >= 32, '3MF with 32 regions (' + family + '): ' + (text.match(/ParameterModifier|subtype="modifier_part"/g) || []).length);
  }
}

// Apply and Put it back over a real stage, with a stand-in for the card
const stage = ST.createStage(), offsets = new Map();
const bodies = B.bodiesOf({ regen: build, part, mode: 'part' }).bodies;
for (const b of bodies) {
  const c = B.centred(b.tris), l = [1e9, 1e9, 1e9], h = [-1e9, -1e9, -1e9];
  for (const t of b.tris) for (const q of t) for (let k = 0; k < 3; k++) { l[k] = Math.min(l[k], q[k]); h[k] = Math.max(h[k], q[k]); }
  offsets.set(b.id, { c: [(l[0] + h[0]) / 2, (l[1] + h[1]) / 2, l[2]], lo: l, hi: h });
  stage.place(b.name, c.tris, { at: [110, 110], src: { kind: 'body', id: b.id } });
}
const mine = { kind: 'box', x: 5, y: 5, z: 0, w: 4, d: 4, h: 4, walls: 5, infill: 70 };
let choice = { extras: { regions: [mine] } }, own = null, infill = 40, vase = false;
const store = {};
const card = {
  resin: () => false, job: () => PR.cleanJob({ walls: own ?? undefined, infill }), ownWalls: () => own,
  setJob: (p) => { if ('walls' in p) own = p.walls ?? null; if ('infill' in p) infill = p.infill; },
  extras: () => EX.cleanExtras({ ...choice?.extras, vase }),
};
const ctl = U.mountPrintLight({ el: null, pc: { mode: 'part', part, regen: build }, view: null, stage, panel: { light: card }, offsets, choice: () => choice, setChoice: (n) => { choice = PL.cleanChoice(n); }, load: (k) => store[k], save: (k, v) => { store[k] = v; }, redraw: () => {}, say: () => {} });
ok(ctl.refusal() === null && ctl.places().length === 4, 'on the bed: the four places');
const r1 = ctl.apply();
const lightOnes = () => (choice.extras.regions || []).filter((r) => r.light);
ok(r1.ok && infill === 10 && own === 2 && lightOnes().length === 3 && choice.extras.regions.length === 4 && lightOnes().every((r) => r.walls === 2 && r.infill === 40), 'Apply: walls 2, infill 10, three regions at the old values beside the person\'s own (' + r1.why + ')');
const at = stage.objects()[0];
ok(lightOnes().every((r) => r.x >= at.min[0] - 0.02 && r.x <= at.max[0] + 0.02 && r.y >= at.min[1] - 0.02 && r.y <= at.max[1] + 0.02), 'the regions lie on the part where it is on the bed');
ok(ctl.status().applied && !ctl.status().stale, 'applied, not stale');
stage.rotate(at.id, 90);
ok(ctl.status().stale, 'turned on the bed: out of date');
const r2 = ctl.apply();
ok(r2.ok && !ctl.status().stale && lightOnes().length === 3 && choice.light.before.infill === 40, 'worked out again: in step, the first settings still remembered');
ctl.putBack();
ok(infill === 40 && own === null && !choice.light && choice.extras.regions.length === 1 && choice.extras.regions[0].walls === 5, 'Put it back: first settings, only its own regions removed');
ok(stage.undo() && choice.light && infill === 10 && lightOnes().length === 3, 'Undo layout brings the lighter print back');
ok(stage.redo() && !choice.light && infill === 40, 'Redo layout puts it back again');
// another part gets the person's own settings back
ctl.apply(); const held = choice; choice = null; ctl.follow();
ok(infill === 40 && own === null, 'another part: the card returns to the person\'s own settings');
choice = held; ctl.follow();
ok(infill === 10 && own === 2, 'back on the lighter part: its settings again');
ctl.putBack();
vase = true; ok(/Vase mode/.test(ctl.apply().why), 'vase mode refused'); vase = false;
stage.moveTo(stage.objects()[0].id, -500, -500);
ok(/Not on the bed/.test(ctl.apply().why), 'a body off the bed refused');
stage.moveTo(stage.objects()[0].id, 110, 110);
// a picked face: a point on the top of the block goes to the bed and back
const pick = { src: bodies[0].id, point: [40, 30, 20], normal: [0, 0, 1] };
const withPick = ctl.plan({ picks: [pick] });
ok(withPick.places.some((p) => p.what === 'own') && withPick.kept.some((k) => k.place.what === 'own'), 'a place of my own joins the list');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
