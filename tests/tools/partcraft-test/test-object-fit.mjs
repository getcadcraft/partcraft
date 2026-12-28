#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-object-fit.mjs: Fit against the object (object-fit.js): a cup in a holder, against hand values. Node, no browser.
 *   node tools/partcraft-test/test-object-fit.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
let failed = 0, passed = 0;
const ok = (c, m) => { if (c) { passed++; if (process.argv.includes('--verbose')) console.log('  ok ' + m); } else { failed++; console.log('  FAIL ' + m); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

await import('./fixtures.mjs');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const F = await import(DEV + 'object-fit.js');
const P = await import(DEV + 'part.js'), MI = await import(DEV + 'meshimport.js'), R = await import(DEV + 'print-report.js');

const N = 64, facet = (N * Math.sin(2 * Math.PI / N)) / (2 * Math.PI);   // the area of the 64-gon against the circle
const upright = (m) => m.rotate([-90, 0, 0]);
const cyl = (r, y0, h) => upright(M.Manifold.cylinder(h, r, r, N)).translate([0, y0, 0]);
const box = (x0, x1, y0, y1, z0, z1) => M.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
const mesh = (man) => { const g = man.getMesh(), np = g.numProp, p = []; for (let i = 0; i < g.vertProperties.length; i += np) p.push(g.vertProperties[i], g.vertProperties[i + 1], g.vertProperties[i + 2]); return { positions: Float64Array.from(p), indices: Uint32Array.from(g.triVerts) }; };
const holder = (r) => mesh(box(-35, 35, 0, 30, -35, 35).subtract(cyl(r, 3, 40)));
const cup = (y = 3.3, r = 30) => mesh(cyl(r, y, 60));
const run = (h, c, o) => { const t0 = Date.now(), res = F.objectFit(M, h, c, { play: 0.3, playMax: 1, ...o }); if (process.argv.includes('--verbose')) console.log(`    ${res.verdict} gap ${res.gap?.distance} vol ${res.overlap.volume} ${Date.now() - t0} ms`); return res; };

console.log('== 0.3 mm all round');
let r = run(holder(30.3), cup());
ok(r.verdict === 'fits' && !r.estimated && !r.rests, 'fits, not estimated, not resting: ' + r.verdict);
ok(near(r.gap.distance, 0.3, 0.003), 'smallest gap 0.3: ' + r.gap.distance);
ok(near(r.sides['+x'].play, 0.3, 0.01) && near(r.sides['-y'].play, 0.3, 0.001) && r.sides['+y'] === null, 'sides 0.3, floor 0.3, nothing above: ' + JSON.stringify([r.sides['+x']?.play, r.sides['-y']?.play, r.sides['+y']]));
ok(r.entry.name === '+y' && r.entry.free, 'free from above');
ok(r.entry.dirs.find((d) => d.name === '+x').free === false && r.entry.dirs.find((d) => d.name === '-y').distance !== null, 'blocked to the side and downwards');
ok(near(r.entry.dirs.find((d) => d.name === '-y').distance, 0.3, 0.001), 'down: after 0.3 mm');
console.log('== resting on the floor');
r = run(holder(30.3), cup(3));
ok(r.rests && r.verdict === 'fits' && near(r.gap.distance, 0.3, 0.003) && near(r.sides['-y'].play, 0, 0.001), 'resting: fits, gap 0.3 at the walls: ' + r.verdict + ' ' + r.gap.distance);
console.log('== pocket 0.2 mm too small');
r = run(holder(29.8), cup());
const want = Math.PI * (30 ** 2 - 29.8 ** 2) * (30 - 3.3) * facet;
ok(r.verdict === 'nofit' && near(r.overlap.volume, want, want * 0.01), 'does not fit, overlap ' + r.overlap.volume.toFixed(1) + ' mm³ (hand ' + want.toFixed(1) + ')');
ok(r.overlap.places.length >= 1 && near(r.overlap.places[0].depth, 0.2, 0.01) && r.gap.distance === 0, 'a place 0.2 deep');
ok(r.paint.overlap?.length > 0, 'the place is colored');
ok(r.entry.free === false, 'cannot go in');
console.log('== tight and loose');
r = run(holder(30.15), cup());
ok(r.verdict === 'tight' && near(r.gap.distance, 0.15, 0.003) && r.tight.length >= 1 && r.paint.tight?.length > 0, 'tight 0.15: ' + r.verdict + ' ' + r.gap.distance);
r = run(holder(32), cup(3));
ok(r.verdict === 'loose' && near(r.gap.distance, 2, 0.01), 'loose: ' + r.verdict + ' ' + r.gap.distance);
console.log('== a lip closes over the cup');
const slot = mesh(box(-25, 25, 0, 50, -25, 25).subtract(cyl(20.3, 3, 40.3)).subtract(box(0, 30, 3, 43.3, -20.3, 20.3)));
r = run(slot, mesh(cyl(20, 3, 40)));
const up = r.entry.dirs.find((d) => d.name === '+y'), side = r.entry.dirs.find((d) => d.name === '+x');
ok(up.free === false && near(up.distance, 0.3, 0.01) && near(up.at[1], 43.3, 0.02), 'from above blocked after 0.3 at y 43.3: ' + JSON.stringify(up));
ok(side.free === true && r.entry.name === '+x' && r.verdict === 'fits', 'free from the side: ' + r.entry.name + ' ' + r.verdict);
console.log('== a typed direction');
r = run(slot, mesh(cyl(20, 3, 40)), { dir: [1, 0, 0] });
ok(r.entry.dirs.length === 1 && r.entry.free, 'one direction, free');
console.log('== an open scan mesh');
const c = cup(), open = { positions: c.positions, indices: c.indices.filter((_, i) => { const t = Math.floor(i / 3) * 3; return ![0, 1, 2].every((k) => c.positions[3 * c.indices[t + k] + 1] > 63); }) };
ok(open.indices.length < c.indices.length && !F.isClosed(open), 'the mesh is open');
r = run(holder(29.8), open);
ok(r.estimated && r.verdict === 'nofit' && near(r.overlap.volume, want, want * 0.25), 'estimated overlap ' + r.overlap.volume.toFixed(1));
r = run(holder(30.3), open);
ok(r.estimated && r.verdict === 'fits', 'open mesh that fits');
console.log('== sizes and refusals');
let code = null;
try { F.objectFit(M, holder(30.3), { positions: new Float64Array(9), indices: new Uint32Array(3 * (F.MAX_TRIS + 1)) }, {}); } catch (e) { code = e.code; }
ok(code === 'too_big', 'a huge mesh is refused');
const fine = mesh(upright(M.Manifold.cylinder(60, 30, 30, 4000).refine(4)).translate([0, 3.3, 0]));
const t0 = Date.now(); r = run(holder(30.4), fine); const dt = Date.now() - t0;
ok(r.verdict === 'fits' && dt < 30000, `${fine.indices.length / 3} triangles: ${r.verdict} in ${dt} ms`);
console.log('    ' + fine.indices.length / 3 + ' triangles: ' + dt + ' ms');
console.log('== the references of a part');
const part = P.newPart('Ref only');
const scan = cup();
P.addFeature(part, 'import', { mesh: MI.encodeMesh(scan), units: 'mm', up: 'y', name: 'Cup scan', reference: true });
P.addFeature(part, 'import', { mesh: MI.encodeMesh(cup(8, 10)), units: 'mm', up: 'y', name: 'Pen', reference: true });
const refs = R.objectReferences(part, { mesh: null, bodies: [] });
ok(refs.length === 2 && refs[0].name && refs[1].mesh.indices.length > 0, 'two reference imports: ' + refs.map((x) => x.name).join(', '));
const h = holder(30.3);
const regen = { mesh: { ...h, triFace: null }, bodies: [] };
const list = R.objectFitReport(part, regen, M, {});
ok(list.length === 2 && list[0].verdict === 'fits' && list[1].verdict === 'loose' && !list[0].paint, 'one result per object: ' + list.map((x) => x.verdict).join(', '));
ok(R.objectFitReport(part, regen, M, { object: refs[1].id }).length === 1, 'picked by id');
ok(R.printReport(part, regen, { M }).fit?.length === 2, 'print_check carries it');
const nothing = R.objectFitReport(part, { mesh: null, bodies: [] }, M, {});
ok(nothing.every((x) => x.error === 'empty'), 'no solid of its own: said, not thrown');
console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
