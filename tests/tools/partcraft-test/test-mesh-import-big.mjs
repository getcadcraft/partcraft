#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy wsl
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d/current
/**
 * test-mesh-import-big.mjs — MW.1534: a large opened mesh cut, added, intersected and built on by later steps. HEAVY for one and
 * two million triangles: run on the workstation only (tools/gpu-remote/run.sh --wsl), never on the server. The 250,000 case is
 * part of test-mesh-import.mjs (runBigCase).
 *   node --expose-gc --max-old-space-size=16000 tools/partcraft-test/test-mesh-import-big.mjs [250000 1000000 2000000]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bigBallStl } from './make-big-mesh.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

/** One size through open → the three operations → later Extrudes → a changed value → save → reopen → five Undo / Redo. */
export async function runBigCase(nt, { ok, M, log = () => {} }) {
  const MI = await import(DEV + 'meshimport.js');
  const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
  const row = { nt };
  const time = async (key, fn) => { const t0 = performance.now(); const r = await fn(); row[key] = +((performance.now() - t0) / 1000).toFixed(2); return r; };
  const mem = () => { globalThis.gc?.(); const u = process.memoryUsage(); return Math.round((u.heapUsed + u.arrayBuffers) / 1e6); };
  const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
  const bytes = bigBallStl(nt);
  const read = await time('read_s', () => MI.readMeshFile(bytes, 'ball.stl'));
  const fixed = await time('repair_s', () => MI.repairMesh(read));
  ok(fixed.report.closed && fixed.indices.length / 3 === nt, `${nt}: opens closed with every triangle`);
  const mesh = await time('encode_s', () => MI.encodeMesh(fixed));
  // the expected volumes, from the engine on plain solids (not through our feature build)
  const g3 = new Float32Array(fixed.positions.length);
  for (let i = 0; i < g3.length; i += 3) { g3[i] = fixed.positions[i]; g3[i + 1] = fixed.positions[i + 2]; g3[i + 2] = -fixed.positions[i + 1]; }
  let ballVol, expect;
  {
    const own = [], T = (x) => (own.push(x), x);
    const ball = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: g3, triVerts: Uint32Array.from(fixed.indices) })));
    ballVol = ball.volume();
    const block = T(M.Manifold.cube([200, 200, 200], true));
    const tunnel = T(M.Manifold.cube([20, 20, 400], true)), boss = T(T(M.Manifold.cube([40, 130, 40])).translate([30, 0, -20]));
    const cut = T(block.subtract(ball)), slot = T(cut.subtract(tunnel)), bossed = T(slot.add(boss));
    expect = { cut: cut.volume(), slot: slot.volume(), boss: bossed.volume() };
    for (const x of own) x.delete();
  }
  const build = (op, later = false) => {
    const part = P.newPart('Big'), s = S.newSketch();
    S.addRect(s, [-100, -100], [100, 100]);
    const bs = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
    const block = P.addFeature(part, 'extrude', { sketch: bs.id, depth: 200, end: 'mid' });
    const imp = P.addFeature(part, 'import', { file: 'ball.stl', mesh, units: 'mm', up: 'z', op, report: fixed.report });
    const made = { part, block, imp };
    if (later) {
      const a = S.newSketch(); S.addRect(a, [-10, -10], [10, 10]);
      const as = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
      made.cut = P.addFeature(part, 'extrude', { sketch: as.id, op: 'cut', depth: 400, end: 'mid' });
      const b = S.newSketch(); S.addRect(b, [30, -20], [70, 20]);
      const bs2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
      made.boss = P.addFeature(part, 'extrude', { sketch: bs2.id, depth: 130 });
    }
    return made;
  };
  const regen = (part, upTo = null) => K.regenerate(part, M, { upTo, checkpoints: false });
  const good = (r) => [...r.results.values()].every((x) => x.status === 'ok') && !!r.mesh;
  for (const op of ['add', 'cut', 'intersect']) {
    const r = await time(op + '_s', () => regen(build(op).part));
    const want = op === 'add' ? 8e6 : op === 'cut' ? 8e6 - ballVol : ballVol;
    ok(good(r) && rel(r.stats.volume, want) < 1e-4, `${nt}: ${op} with a 200 mm block, ${r.stats?.volume.toFixed(1)} mm³ (${want.toFixed(1)}), ${row[op + '_s']} s`);
  }
  const full = build('cut', true);
  const r = await time('later_s', () => regen(full.part));
  ok(good(r) && rel(r.stats.volume, expect.boss) < 1e-4 && r.stats.bodies !== 0, `${nt}: Extrude slot through and boss on it, ${r.stats?.volume.toFixed(1)} (${expect.boss.toFixed(1)}), ${row.later_s} s`);
  full.block.depth = 210;
  const rc = await time('change_s', () => regen(full.part));
  ok(good(rc) && rc.stats.volume > r.stats.volume, `${nt}: an earlier value changed rebuilds all of it, ${row.change_s} s`);
  const text = await time('save_s', () => P.toJSON(full.part));
  row.file_mb = +(text.length / 1e6).toFixed(1);
  row.mesh_mb = +((mesh.v.length + mesh.i.length) / 1e6).toFixed(1);
  ok(text.length < (mesh.v.length + mesh.i.length) * 1.05 + 2e5, `${nt}: the file holds the mesh once (${row.file_mb} MB, mesh ${row.mesh_mb} MB)`);
  const back = await time('reopen_s', () => P.readPart(text));
  const rb = await time('reopen_build_s', () => regen(back));
  ok(good(rb) && rel(rb.stats.volume, rc.stats.volume) < 1e-6, `${nt}: saved and reopened, the same volume (${rel(rb.stats.volume, rc.stats.volume).toExponential(1)})`);
  // Undo keeps the opened mesh once: five steps, the memory after them against before
  const hist = new P.History();
  let doc = full.part;
  hist.push(doc, 'first'); doc.features[1].depth = 199;
  hist.settle(doc);
  const m0 = mem(), t0 = performance.now();
  for (let i = 0; i < 5; i++) { hist.push(doc, 'step ' + i); doc.features[1].depth = 200 + i; }
  hist.settle(doc);
  for (let i = 0; i < 5; i++) doc = hist.undo(doc).part;
  for (let i = 0; i < 5; i++) doc = hist.redo(doc).part;
  row.undo5_s = +((performance.now() - t0) / 1000).toFixed(2);
  row.undo_growth_mb = mem() - m0; row.hist_bytes = hist.bytes;
  ok(doc.features[1].depth === 204 && (!globalThis.gc || row.undo_growth_mb < 0.2 * row.mesh_mb), `${nt}: five Undo and Redo, memory +${row.undo_growth_mb} MB (mesh ${row.mesh_mb} MB), ${row.undo5_s} s`);
  row.mem_mb = mem(); row.rss_mb = Math.round(process.memoryUsage().rss / 1e6);
  row.tris_out = rb.mesh.indices.length / 3;
  log(JSON.stringify(row));
  return row;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  let fail = 0;
  const ok = (c, m) => { if (!c) fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
  const sizes = process.argv.slice(2).map(Number);
  for (const n of sizes.length ? sizes : [1000000, 2000000]) await runBigCase(n, { ok, M, log: (s) => console.log('  row ' + s) });
  console.log(fail ? `${fail} failed` : 'all passed');
  process.exit(fail ? 1 : 0);
}
