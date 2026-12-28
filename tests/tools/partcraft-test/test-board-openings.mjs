#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-board-openings.mjs — MW.1271 lane 2: openings cut through a Perforated board (boardopenings.js, boardpanel.js, wallmount-mesh.js) in Node with
 * manifold-3d: the solid ring kept round holes, slots, bosses, edge and bed cuts, ribs, 2 mm least, the seed, caps and refusals, None unchanged, volumes.
 *   node tools/partcraft-test/test-board-openings.mjs [--verbose]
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

const B = await import(DEV + 'boardpanel.js'), O = await import(DEV + 'boardopenings.js');
const closed = (mesh) => { const I = mesh.indices, E = new Map(); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3]; E.set(a + ',' + b, (E.get(a + ',' + b) || 0) + 1); } return [...E].every(([k, n]) => n === 1 && E.get(k.split(',').reverse().join(',')) === 1); };
const volume = (mesh) => comps(mesh).reduce((s, c) => s + c.vol, 0);
const inside = (p, q) => p.every((u, i) => { const v = p[(i + 1) % p.length]; return (v[0] - u[0]) * (q[1] - u[1]) - (v[1] - u[1]) * (q[0] - u[0]) >= -1e-9; });
const convex = (p) => p.every((a, i) => { const b = p[(i + 1) % p.length], c = p[(i + 2) % p.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= -1e-7; });
const rings = (f, label) => {
  const p = B.boardPlan(f, { holeOf: (await_.holeOf), screws: H.SCREWS }, 32);
  ok(!p.err, label + ' plan ' + JSON.stringify(p.err));
  const o = f.openings, hx = p.slot ? (p.slot.w - Math.min(p.slot.w, p.slot.h)) / 2 : 0, hy = p.slot ? (p.slot.h - Math.min(p.slot.w, p.slot.h)) / 2 : 0, rs = p.slot ? Math.min(p.slot.w, p.slot.h) / 2 : f.holeD / 2;
  let hole = Infinity, boss = Infinity, edge = Infinity, cut = Infinity, width = Infinity, cvx = true;
  for (const q of p.openings) {
    for (const [x, y] of p.holes) hole = Math.min(hole, O.polySegDist(q, [x - hx, y - hy], [x + hx, y + hy]) - rs);
    for (const s of p.screws) boss = Math.min(boss, O.polySegDist(q, [s.x, s.y], [s.x, s.y]) - Math.max(p.bossR, p.hole.dk / 2));
    for (const [x, y] of q) edge = Math.min(edge, B.insideOutline(x, y, f.width, f.height, p.radius));
    for (const c of p.cutsX) cut = Math.min(cut, q.every((v) => v[0] < c) ? c - Math.max(...q.map((v) => v[0])) : q.every((v) => v[0] > c) ? Math.min(...q.map((v) => v[0])) - c : -1);
    for (const c of p.cutsY) cut = Math.min(cut, q.every((v) => v[1] < c) ? c - Math.max(...q.map((v) => v[1])) : q.every((v) => v[1] > c) ? Math.min(...q.map((v) => v[1])) - c : -1);
    width = Math.min(width, O.polyWidth(q)); cvx = cvx && convex(q);
  }
  ok(p.openings.length > 0, label + ' has openings: ' + p.openings.length);
  ok(hole >= o.ring - 1e-6, `${label} ring round the holes ${hole.toFixed(4)} >= ${o.ring}`);
  if (p.screws.length) ok(boss >= o.ring - 1e-6, `${label} ring round the bosses ${boss.toFixed(4)}`);
  ok(edge >= o.ring - 1e-6, `${label} ring at the edge ${edge.toFixed(4)}`);
  if (p.cutsX.length + p.cutsY.length) ok(cut >= o.ring - 1e-6, `${label} ring along each bed cut ${cut.toFixed(4)}`);
  ok(width >= 2 - 1e-6 && cvx, `${label} none under 2 mm across (${width.toFixed(3)}), all convex`);
  // ribs: two openings never nearer than the rib
  let rib = Infinity;
  const C = p.openings.map((q) => [q.reduce((s, v) => s + v[0], 0) / q.length, q.reduce((s, v) => s + v[1], 0) / q.length, Math.max(...q.map((v) => Math.hypot(v[0] - q[0][0], v[1] - q[0][1])))]);
  for (let i = 0; i < p.openings.length; i++) for (let j = i + 1; j < p.openings.length; j++) {
    if (Math.hypot(C[i][0] - C[j][0], C[i][1] - C[j][1]) > C[i][2] + C[j][2] + o.rib + 1) continue;
    const a = p.openings[i], b = p.openings[j];
    if (inside(a, b[0]) || inside(b, a[0])) { rib = 0; continue; }
    for (let k = 0; k < b.length; k++) rib = Math.min(rib, O.polySegDist(a, b[k], b[(k + 1) % b.length]));
  }
  ok(rib >= Math.min(o.rib, p.cutsX.length + p.cutsY.length ? 2 * o.ring : o.rib) - 1e-6, `${label} ribs at least ${o.rib}: ${rib.toFixed(4)}`);
  return p;
};
const P3 = await import(DEV + 'print3d.js');
const clean = (mesh, label) => { const r = P3.printCheck(mesh, {}); ok(!r.problems.some((p) => ['open', 'selfintersect', 'nonmanifold'].includes(p.kind)), label + ' print check clean ' + r.problems.map((p) => p.kind).join()); };
const await_ = { holeOf: (await import(DEV + 'hardware.js')).bracketHole };
const board = (props) => mk('boardpanel', props);
const built = (props, label) => { const b = board(props), r = build(b.part); ok(okAll(r), label + ' builds ' + [...r.results.values()].map((x) => x.message || '').join(' ')); return { ...b, mesh: r.mesh }; };
const open = (kind, more = {}) => ({ kind, rib: 2, size: 12, ring: 3, seed: 1, ...more });

section('Rings, ribs and least width');
const plain = built({}, 'plain board');
for (const kind of O.OPENING_KINDS) {
  const { f, mesh } = built({ openings: open(kind) }, kind);
  const p = rings(f, kind);
  const area = p.openings.reduce((s, q) => s + O.polyArea(q), 0);
  ok(Math.abs(volume(plain.mesh) - volume(mesh) - area * f.boardT) < 0.02, `${kind} volume saved is the openings' area x thickness`);
  ok(near(p.saved, 100 * area / (200 * 150 - (4 - Math.PI) * 9), 1e-3), `${kind} saved ${p.saved.toFixed(1)} % of the board`);
  ok(closed(mesh) && comps(mesh).length === 1, kind + ' one closed shell');
  clean(mesh, kind);
  { const b = built({ openings: open(kind), screwHoles: true }, kind + ' with bosses'); rings(b.f, kind + ' with bosses'); clean(b.mesh, kind + ' with bosses'); }
  { const b = built({ openings: open(kind), boardHoles: 'slot', slotW: 5, slotH: 15, spacing: 40, spacingUp: 40 }, kind + ' slots'); rings(b.f, kind + ' slots'); clean(b.mesh, kind + ' slots'); }
  const s = built({ openings: open(kind), bedW: 120, bedD: 100 }, kind + ' split');
  const sp = rings(s.f, kind + ' split');
  clean(s.mesh, kind + ' split');
  ok(sp.pieces.length === 4 && comps(s.mesh).length === 4 && closed(s.mesh), kind + ' split: four closed pieces');
  rings(built({ openings: open(kind, { rib: 0.8, size: 25, ring: 1 }), radius: 30, margin: 12 }, kind + ' round corners').f, kind + ' round corners');
}

section('Seed');
{
  const at = (seed) => JSON.stringify(B.boardPlan(board({ openings: open('random', { seed }) }).f, {}, 32).openings);
  ok(at(1) === at(1) && at(7) === at(7), 'the same seed, the same cells');
  ok(at(1) !== at(2), 'another seed, other cells');
}

section('None is today\'s board');
{
  const { f, part, mesh } = built({}, 'no openings');
  ok(!('openings' in f) && !P.toJSON(part).includes('openings') && P.fileVersion(part) < 179, 'nothing written, the version as before');
  const p = B.boardPlan(f, {}, 32);
  ok(p.openings.length === 0 && p.saved === 0 && p.triangles === 4 * 32 * p.holes.length, 'no openings in the plan');
  const hole = 16 * Math.sin(Math.PI / 16) * (f.holeD / 2) ** 2;
  ok(Math.abs(volume(mesh) - (200 * 150 - p.holes.length * hole) * 5) < 40, 'volume of the solid board ' + volume(mesh).toFixed(1));
  const back = P.readPart(P.toJSON(part)).features.find((x) => x.type === 'hardware');
  ok(!('openings' in back), 'read back without the key');
}

section('Refusals and caps');
refused('boardpanel', { width: 600, height: 600, openings: open('diamond', { size: 8, rib: 0.8 }) }, /more than 2000 openings|more than 500000|holes/i, 'too many diamonds');
refused('boardpanel', { openings: open('diamond', { rib: 0.1 }) }, /rib width must be at least 0\.8/, 'thin rib');
refused('boardpanel', { openings: open('octagon', { size: 1 }) }, /opening size must be at least 3/, 'tiny opening');
refused('boardpanel', { openings: open('octagon', { ring: 0 }) }, /solid ring must be at least 0\.4/, 'no ring');
ok(B.boardPlan(board({ width: 900, height: 900, spacing: 100, openings: open('random', { size: 6 }) }).f, {}, 32).err?.[0] === 'hardware.err.open_many', 'the random cap');
ok(B.boardPlan(board({ width: 500, height: 500, spacing: 100, openings: open('octagon', { size: 8 }) }).f, {}, 32).err?.[0] === 'hardware.err.open_many', 'the octagon cap');

section('File');
{
  const { part, f } = board({ openings: open('random', { seed: 9, rib: 1.5 }) });
  ok(P.fileVersion(part) >= 179, 'version ' + P.fileVersion(part));
  const back = P.readPart(P.toJSON(part)).features.find((x) => x.type === 'hardware');
  ok(JSON.stringify(back.openings) === JSON.stringify(f.openings), 'round trip');
  const o = JSON.parse(P.toJSON(part)); const find = (v) => { if (v && typeof v === 'object') { if (v.openings) return v; for (const k of Object.values(v)) { const x = find(k); if (x) return x; } } return null; };
  find(o).openings.kind = 'star';
  let msg = ''; try { P.readPart(JSON.stringify(o)); } catch (e) { msg = e.message; }
  ok(msg.length > 0, 'a tampered kind is refused: ' + msg);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
