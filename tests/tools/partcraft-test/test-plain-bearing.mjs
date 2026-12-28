#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-plain-bearing.mjs — MW.1271 lane 1: Printed hardware › Plain bearing (plainbearing.js, hardware-mesh.js) in Node with manifold-3d: two closed
 * shells, the gap everywhere at least the typed one within the facet error, 45° flanks, volumes, refusals in words, the sizes, the file round trip.
 *   node tools/partcraft-test/test-plain-bearing.mjs [--verbose]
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
const say = (m) => console.log('  ' + m);
const section = (t) => console.log('\n== ' + t);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js');
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), H = await import(DEV + 'hardware.js'), PP = await import(DEV + 'params-part.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const build = (part) => K.regenerate(part, M);
const okAll = (r) => [...r.results.values()].every((x) => x.status === 'ok');
const comps = (mesh) => {   // connected pieces by shared vertex: volume, box, vertex set
  const I = mesh.indices, Pp = mesh.positions, nv = Pp.length / 3, par = Array.from({ length: nv }, (_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
  const m = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const r = find(I[i]); if (!m.has(r)) m.set(r, { vol: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], v: new Set() });
    const c = m.get(r), a = [...Pp.slice(I[i] * 3, I[i] * 3 + 3)], b = [...Pp.slice(I[i + 1] * 3, I[i + 1] * 3 + 3)], d = [...Pp.slice(I[i + 2] * 3, I[i + 2] * 3 + 3)];
    c.vol += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    for (const p of [a, b, d]) for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], p[k]); c.hi[k] = Math.max(c.hi[k], p[k]); }
    c.v.add(I[i]); c.v.add(I[i + 1]); c.v.add(I[i + 2]);
  }
  return [...m.values()].filter((q) => Math.abs(q.vol) > 1e-3).sort((x, y) => x.lo[0] - y.lo[0] || x.lo[2] - y.lo[2]);
};
const vpos = (mesh, v) => [mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]];
// the part is built on the top plane: the build plane is y (up), local x is world x, local y is world -z or +z (the pieces are symmetric about it)
const beamTop = (mesh, c) => Math.max(...[...c.v].map((v) => vpos(mesh, v)).filter((p) => p[0] > 0.001).map((p) => p[1]));   // the root block (x < 0) is taller
const mk = (kind, props = {}) => { const part = P.newPart('H'); const f = P.addFeature(part, 'hardware', { kind, ...props }); return { part, f }; };
const refused = (kind, props, re, why) => {
  const { part, f } = mk(kind, props); const r = build(part); const x = r.results.get(f.id);
  ok(x.status === 'error' && re.test(x.message), `${why}: ${x.message}`);
};
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };

const PB = await import(DEV + 'plainbearing.js');
const mm3 = (v) => v.toFixed(3);
const closed = (mesh) => {   // every directed edge once, and its reverse once
  const I = mesh.indices, E = new Map();
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3]; E.set(a + ',' + b, (E.get(a + ',' + b) || 0) + 1); }
  return [...E].every(([k, n]) => n === 1 && E.get(k.split(',').reverse().join(',')) === 1);
};
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const sectionGap = (f) => {   // least distance between the two sections, sampled along the inner one
  const [a, b] = PB.plainSections(f); let best = Infinity;
  for (let i = 0; i < a.length; i++) for (let k = 0; k <= 400; k++) {
    const p = a[i], q = a[(i + 1) % a.length], x = [p[0] + (q[0] - p[0]) * k / 400, p[1] + (q[1] - p[1]) * k / 400];
    for (let j = 0; j < b.length; j++) best = Math.min(best, segDist(x, b[j], b[(j + 1) % b.length]));
  }
  return best;
};
const check = (props, label) => {
  const { part, f } = mk('plainbearing', props), r = build(part);
  ok(okAll(r), label + ' builds: ' + [...r.results.values()].map((x) => x.message || '').join(' '));
  const mesh = r.mesh, cs = comps(mesh);
  ok(cs.length === 2, label + ' is two shells: ' + cs.length);
  ok(closed(mesh), label + ' closed');
  const F = PB.plainFacts(f), rad = (p) => Math.hypot(p[0], p[2]);   // built on the top plane: y up
  const [inner, outer] = cs.slice().sort((x, y) => x.hi[0] - y.hi[0]);
  for (const [c, want, name] of [[inner, F.inner, 'inner'], [outer, F.outer, 'outer']]) ok(Math.abs(c.vol / want - 1) < 0.001, `${label} ${name} volume ${mm3(c.vol)} against ${mm3(want)}`);
  ok(near(outer.hi[0], f.od / 2, 1e-5) && near(outer.lo[1], 0, 1e-6) && near(outer.hi[1], f.width, 1e-5) && near(inner.hi[1], f.width, 1e-5), label + ' outside diameter, width, lying on the plane');
  const ip = [...inner.v].map((v) => vpos(mesh, v));
  ok(near(Math.min(...ip.map(rad)), f.bore / 2, 1e-5), label + ' bore');
  ok(near(Math.max(...ip.map(rad)), F.tip, 1e-5) && near(F.tip - F.ri, f.ridge, 1e-12), label + ' ridge depth ' + f.ridge);
  // the gap between the two meshes: the sections say g square to every face; the facets take cos(180°/n) of it
  const got = sectionGap(f);
  ok(near(got, f.clearance, 1e-6), `${label} gap between the sections ${got.toFixed(6)} mm (typed ${f.clearance})`);
  // each mesh vertex, turned into (radius, height), lies on its own section
  const [sa, sb] = PB.plainSections(f);
  for (const [c, sec] of [[inner, sa], [outer, sb]]) {
    let worst = 0;
    for (const v of c.v) { const p = vpos(mesh, v), q = [rad(p), p[1]]; let d = Infinity; for (let j = 0; j < sec.length; j++) d = Math.min(d, segDist(q, sec[j], sec[(j + 1) % sec.length])); worst = Math.max(worst, d); }
    ok(worst < 1e-4, label + ' vertices on the section, worst ' + worst);
  }
  // flanks of the V are at 45° to the bed: no face in the ring walls is flatter but not level (nothing overhangs more)
  const I = mesh.indices; let steep = 0;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => vpos(mesh, I[i + k]));
    const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...n);
    if (L < 1e-9) continue;
    const down = -n[1] / L, onBed = Math.max(a[1], b[1], c[1]) < 1e-6;
    if (!onBed && down > Math.SQRT1_2 + 2e-3) steep++;
  }
  ok(steep === 0, label + ' no face overhangs more than 45°: ' + steep);
  return { f, F, inner, outer, mesh };
};

section('Defaults and the sizes');
{
  const { f } = mk('plainbearing');
  ok(f.bore === 8 && f.od === 22 && f.width === 7 && f.clearance === 0.3 && f.ridge === 1.2 && f.wall === 1.2, 'defaults 8 x 22 x 7, gap 0.3, ridge 1.2');
  ok(PB.PLAIN_SIZES.map(PB.plainSizeId).join() === '8x22x7,10x26x8,12x28x8,15x32x9,20x42x12', 'the sizes');
  ok(PB.plainSizeOf(f) === '8x22x7' && PB.plainSizeOf({ ...f, od: 23 }) === 'own', 'the list entry is read from the numbers');
  for (const [bore, od, width] of PB.PLAIN_SIZES) check({ bore, od, width }, `${bore}x${od}x${width}`);
  check({ clearance: 0.1 }, 'gap 0.1');
  check({ clearance: 0.6, ridge: 1.8, chamfer: 0 }, 'gap 0.6 ridge 1.8 no chamfer');
  ok(near(PB.plainGeometry(f).outerWall, 3.35, 1e-12) && near(PB.plainGeometry(f).half, 1.2 + 0.3 * (Math.SQRT2 - 1), 1e-12), 'walls and groove of the default, 64-bit');
}

section('Refusals in words');
refused('plainbearing', { clearance: 0.05 }, /at least 0\.1 mm/, 'gap under 0.1');
refused('plainbearing', { od: 13 }, /no room for two rings.*13\.4 mm/, 'walls of 1.2 mm');
refused('plainbearing', { ridge: 2.9 }, /too deep.*2\.55 mm/, 'ridge over the outer wall less 0.8');
refused('plainbearing', { bore: 8, od: 40, ridge: 2.9 }, /too deep.*2\.8 mm/, 'ridge over 0.4 x width');
refused('plainbearing', { ridge: 0.3 }, /more than the gap/, 'a ridge that holds nothing');
refused('plainbearing', { chamfer: 3 }, /chamfer is too large/, 'chamfer');

section('File: version 179 and round trip');
{
  const { part, f } = mk('plainbearing', { bore: 10, od: 26, width: 8, clearance: 0.4 });
  ok(P.fileVersion(part) === P.VERSION && P.VERSION >= 179, 'version ' + P.fileVersion(part));
  const back = P.readPart(P.toJSON(part)), g = back.features.find((x) => x.type === 'hardware');
  ok(g.kind === 'plainbearing' && g.ridge === 1.2 && g.clearance === 0.4 && g.bore === 10, 'round trip');
  const bad = P.toJSON(part).replace('"ridge":1.2', '"ridge":"x"').replace('"ridge": 1.2', '"ridge": "x"');
  let msg = ''; try { P.readPart(bad); } catch (e) { msg = e.message; }
  ok(msg.length > 0, 'a tampered ridge is refused: ' + msg);
  ok(P.fileVersion(mk('standoff').part) < 179, 'other parts keep their version');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
