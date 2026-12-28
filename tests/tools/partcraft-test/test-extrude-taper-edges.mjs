#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-extrude-taper-edges.mjs — a taper on only the picked edges of an Extrude's outline, on the default kernel. Volumes are
 * checked against arithmetic worked out beside each check; every mesh is checked closed with print3d.js printCheck.
 *   node tools/partcraft-test/test-extrude-taper-edges.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const rel = (a, b, r = 1e-9) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));

await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(REPO, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js');
const PR = await import(DEV + 'print3d.js'), TV = await import(DEV + 'tree-value.js');
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();

const front = { kind: 'base', name: 'front' };
const make = (draw, props = {}) => {
  const part = P.newPart(), sk = S.newSketch();
  draw(sk);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const f = P.addFeature(part, 'extrude', { sketch: s.id, depth: 20, ...props });
  return { part, s, f };
};
const run = (m) => K.regenerate(m.part, M);
const msg = (r, f) => r.results.get(f.id).message || '';
const closed = (r, label) => {
  const c = PR.printCheck({ positions: r.mesh.positions, indices: r.mesh.indices });
  ok(!c.open && !c.nonManifold && !c.flipped && !c.inverted && !c.selfIntersections, `${label}: closed mesh (open ${c.open}, non-manifold ${c.nonManifold}, flipped ${c.flipped}, inverted ${c.inverted}, crossing ${c.selfIntersections})`);
};
const good = (m, volume, tol, label) => {
  const r = run(m);
  ok(r.results.get(m.f.id).status === 'ok' && rel(r.stats.volume, volume, tol), `${label}: ${r.stats?.volume?.toFixed(6)} expected ${volume.toFixed(6)} ${msg(r, m.f)}`);
  if (r.mesh) closed(r, label);
  return r;
};
const refused = (m, re, label) => { const r = run(m); ok(r.results.get(m.f.id).status === 'error' && re.test(msg(r, m.f)), `${label}: ${msg(r, m.f)}`); };
/** The ids of the rectangle's sides (60 × 40): bottom, right, top, left. */
const sides = (sk) => sk.entities.filter((e) => e.type === 'line').map((e) => e.id);
const rect = (sk) => S.addRect(sk, [0, 0], [60, 40]);
const tn = Math.tan(10 * Math.PI / 180), d = 20 * tn;
const wedge1 = 60 * 20 * (40 + 40 - d) / 2;

console.log('== one side of a 60 × 40 rectangle');
const m = make(rect, { taper: 10 });
const [bottom, right, topE, left] = sides(m.s.sketch);
const all = run(m).stats.volume;
m.f.taperEdges = [bottom];
const r1 = good(m, wedge1, 1e-4, 'one long side leans 10°');
{
  const pos = r1.mesh.positions; let x = [Infinity, -Infinity], y = [Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 2] - 20) < 1e-4) { x = [Math.min(x[0], pos[i]), Math.max(x[1], pos[i])]; y = [Math.min(y[0], pos[i + 1]), Math.max(y[1], pos[i + 1])]; }
  ok(rel(x[1] - x[0], 60, 1e-6) && rel(y[1] - y[0], 40 - d, 1e-6), `top face ${x[1] - x[0]} × ${y[1] - y[0]} (60 × ${40 - d})`);
  const names = r1.faces.map((q) => q.name);
  for (const id of [bottom, right, topE, left]) ok(names.includes(`${m.f.id}.side:${id}`), `the wall of ${id} is named side:${id}`);
  ok(r1.faces.every((q) => q.type === 'plane') && r1.faces.length === 6, `six flat faces (${r1.faces.length})`);
}
ok(TV.treeValue(m.f) === '20 mm, taper 10° on 1 edge', 'history row: ' + TV.treeValue(m.f));
m.f.taperEdges = [bottom, topE]; good(m, 60 * 20 * (40 + 40 - 2 * d) / 2, 1e-9, 'two opposite sides: a wedge-topped block');
ok(TV.treeValue(m.f) === '20 mm, taper 10° on 2 edges', 'history row: ' + TV.treeValue(m.f));
m.f.taperEdges = [bottom, right, topE, left]; good(m, all, 1e-12, 'all four picked is the same body as All edges');
m.f.taperEdges = [right]; good(m, 40 * 20 * (60 + 60 - d) / 2, 1e-9, 'one short side');
m.f.taperEdges = [bottom]; m.f.taper = -10; good(m, 60 * 20 * (40 + 40 + d) / 2, 1e-9, 'taper −10 on one side draws it out');
m.f.taper = 10; m.f.reverse = true; good(m, wedge1, 1e-9, 'reversed'); m.f.reverse = false;
m.f.taper = 65; refused(m, /taper is too large/, 'the leaning wall passes the opposite side');
m.f.taper = 10;
m.f.end = 'mid'; good(m, 2 * 60 * 10 * (80 - 10 * tn) / 2, 1e-9, 'mid-plane: two halves of 10');
m.f.end = 'blind'; m.f.two = true; m.f.depth2 = 10; good(m, wedge1 + 60 * 10 * (80 - 10 * tn) / 2, 1e-9, 'second direction 10');
m.f.taper2 = 5; good(m, wedge1 + 60 * 10 * (80 - 10 * Math.tan(5 * Math.PI / 180)) / 2, 1e-9, 'second direction with Taper 2 of 5°');
delete m.f.two; delete m.f.depth2; delete m.f.taper2;
m.f.end = 'vertex'; m.f.vertex = { kind: 'fixed', p: [0, 0, 20] }; good(m, wedge1, 1e-9, 'up to a vertex');
m.f.end = 'upto'; m.f.upto = { kind: 'fixed', o: [0, 0, 20], n: [0, 0.2, 1] };
{ const r = run(m); ok(r.results.get(m.f.id).status === 'ok', 'up to a slanted face ' + msg(r, m.f)); if (r.mesh) closed(r, 'slanted end'); }
m.f.end = 'blind'; delete m.f.vertex; delete m.f.upto;
m.f.twist = 20; refused(m, /does not go with a twist/, 'twist refused'); delete m.f.twist;
m.f.taper = 0; good(m, 60 * 40 * 20, 1e-9, 'taper 0: the picks change nothing'); m.f.taper = 10;

console.log('== save, open, an old part');
{
  const json = P.toJSON(m.part), back = P.readPart(json), g = back.features.find((x) => x.id === m.f.id);
  ok(JSON.stringify(g.taperEdges) === JSON.stringify([bottom]) && JSON.parse(json).version === P.fileVersion(m.part), 'the picks survive a save and reload');
  good({ part: back, f: g }, wedge1, 1e-9, 'reopened');
  const old = make(rect, { taper: 10 }), og = P.readPart(P.toJSON(old.part)).features.find((x) => x.id === old.f.id);
  ok(!('taperEdges' in og) && P.fileVersion(old.part) < P.fileVersion(m.part), 'a part with no picks writes no list and keeps its old file version');
  let threw = false; try { const j = JSON.parse(json); j.features[1].taperEdges = [3]; P.readPart(JSON.stringify(j)); } catch { threw = true; }
  ok(threw, 'a damaged list is refused at open');
}
console.log('== the picked line is deleted');
{
  const x = make(rect, { taper: 10 }); x.f.taperEdges = [sides(x.s.sketch)[0]];
  const gone = x.f.taperEdges[0];
  x.s.sketch.entities = x.s.sketch.entities.filter((e) => e.id !== gone);
  refused(x, new RegExp(`\\(${gone}\\) is no longer`), 'the step names the gone edge');
}

console.log('== fillet on a corner between a leaning and a square wall');
{
  const x = make(rect, { taper: 10 }); const [b, r] = sides(x.s.sketch); x.f.taperEdges = [b];
  const before = run(x);
  const want = [`${x.f.id}.side:${b}`, `${x.f.id}.side:${r}`].sort();
  const e = before.edges.find((q) => [...q.faces].sort().join() === want.join());
  ok(!!e, 'the edge between the two walls is found by name');
  if (e) {
    const fl = P.addFeature(x.part, 'fillet', { edges: [{ faces: [...e.faces], at: [...e.at] }], r: 3 });
    const after = run(x);
    ok(after.results.get(fl.id).status === 'ok' && after.stats.volume < before.stats.volume, `fillet builds: ${after.results.get(fl.id).status} ${after.results.get(fl.id).message || ''}`);
    if (after.mesh) closed(after, 'filleted');
  }
}

console.log('== a pocket with a ramp on one short side');
{
  const part = P.newPart(), a = S.newSketch(); S.addRect(a, [-10, -10], [70, 50]);
  const s1 = P.addFeature(part, 'sketch', { plane: front, sketch: a });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  const b = S.newSketch(); rect(b);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
  const f = P.addFeature(part, 'extrude', { sketch: s2.id, op: 'cut', depth: 10, taper: -30, taperEdges: [sides(b)[1]] });
  const t30 = 10 * Math.tan(30 * Math.PI / 180);
  good({ part, f }, 80 * 60 * 20 - 40 * 10 * (60 + 60 + t30) / 2, 1e-9, 'taper −30 on one short side');
  f.taper = 30; good({ part, f }, 80 * 60 * 20 - 40 * 10 * (60 + 60 - t30) / 2, 1e-9, 'taper 30 on one short side');
  f.end = 'through'; good({ part, f }, 80 * 60 * 20 - 40 * 20 * (120 - 20 * Math.tan(30 * Math.PI / 180)) / 2, 1e-9, 'through all');
}

console.log('== a thin wall');
{
  const x = make(rect, { taper: 2, thin: { t: 2, side: 'in' } }); x.f.taperEdges = [sides(x.s.sketch)[0]];
  // at height z the outer side has come in by s = z·tan, and the inner outline's same side has moved in by s as well
  // both skins lean into the material, as with All edges: the wall on that side gets thinner from both faces
  const area = (s) => 60 * (40 - s) - 56 * (36 + s);
  good(x, 20 * (area(0) + area(20 * Math.tan(2 * Math.PI / 180))) / 2, 1e-9, 'one edge of a 2 mm wall leans on both skins');
  x.f.taper = 10; refused(x, /taper is too large/, '10° over 20 closes a 2 mm wall');
  const open = make((sk) => { S.addLine(sk, [0, 0], [30, 0]); S.addLine(sk, [30, 0], [30, 20]); }, { depth: 10, taper: 5, thin: { t: 3, side: 'mid' } });
  open.f.taperEdges = [sides(open.s.sketch)[0]];
  { const r = run(open); ok(r.results.get(open.f.id).status === 'ok', 'open L wall, one edge ' + msg(r, open.f)); if (r.mesh) closed(r, 'open thin'); }
}

console.log('== holes, arcs, circles');
{
  const x = make((sk) => { rect(sk); S.addRect(sk, [20, 15], [30, 25]); }, { taper: 10 });
  x.f.taperEdges = [sides(x.s.sketch)[4]];
  good(x, 60 * 40 * 20 - 10 * 20 * (10 + 10 + d) / 2, 1e-9, 'a side of a hole: the hole grows on that side');
  const slot = (sk) => { S.addLine(sk, [0, -5], [20, -5]); S.addArc(sk, [20, 0], [20, -5], [20, 5]); S.addLine(sk, [20, 5], [0, 5]); S.addArc(sk, [0, 0], [0, 5], [0, -5]); };
  const y = make(slot, { taper: 5, depth: 10 });
  y.f.taperEdges = [sides(y.s.sketch)[0]];
  { const r = run(y); ok(r.results.get(y.f.id).status === 'ok', 'a slot side drawn inward keeps meeting its arcs ' + msg(r, y.f)); if (r.mesh) closed(r, 'slot side'); }
  y.f.taper = -5; refused(y, /no longer meet/, 'a slot side drawn outward comes apart from its arcs');
  const c = make((sk) => { rect(sk); S.addCircle(sk, [30, 20], 5); }, { taper: 10 });
  c.f.taperEdges = [sides(c.s.sketch)[0]];
  const n = 32 * Math.sin(2 * Math.PI / 64);
  { const r = good(c, wedge1 - n * 25 * 20, 1e-9, 'a round hole that is not picked stays a cylinder'); ok(r.faces.some((q) => q.type === 'cylinder'), 'its wall is a cylinder'); }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
