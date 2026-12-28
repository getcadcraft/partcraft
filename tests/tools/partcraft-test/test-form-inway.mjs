#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: run by bin/test-partcraft.mjs
/**
 * test-form-inway.mjs — MW.1730: what is in the way of a form while it is edited (form-inway.js): the ray rule with plain
 * boxes. Which box lies between the eye and the points is known from their coordinates.
 *   node tools/partcraft-test/test-form-inway.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'public_html/assets/apps/partcraft/dev/');

export async function runFormInwayTests({ ok, section }) {
  const { inWay, cagePoints, SAMPLES } = await import(DEV + 'form-inway.js');
  const FM = await import(DEV + 'form.js');
  // boxes as one mesh: each box its own solid, its six faces numbered in turn and named b<k>.face:<i>
  const world = (boxes) => {
    const positions = [], indices = [], triFace = [], faces = [], solids = [];
    boxes.forEach(([lo, hi, prefix], k) => {
      const base = positions.length / 3, tris = [];
      for (let i = 0; i < 8; i++) positions.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
      for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) {
        const f = faces.length;
        faces.push({ name: (prefix || 'b' + k) + '.face:' + (f % 6) });
        for (const t of [[a, b, c], [a, c, d]]) { tris.push(indices.length / 3); indices.push(...t.map((v) => base + v)); triFace.push(f); }
      }
      solids.push({ tris });
    });
    return { regen: { mesh: { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), triFace }, faces, edges: [{ faces: [faces[0].name, faces[2].name] }] }, solids };
  };
  // the eye far up the z axis, looking down on points at z = 10
  const points = [];
  for (let x = -5; x <= 5; x += 2) for (let y = -4; y <= 4; y += 2) points.push([x, y, 10]);
  const down = points.map((p) => ({ o: [p[0], p[1], 100], d: [0, 0, -1], far: 100 - p[2] - 0.05 }));
  const ids = (r) => [...(r?.faces || [])].map((f) => Math.floor(f / 6)).filter((v, i, a) => a.indexOf(v) === i);

  section('MW.1730: in front, behind, beside');
  const w = world([[[-8, -8, 0], [8, 8, 10]], [[-2, -2, 30], [2, 2, 35]], [[-8, -8, -20], [8, 8, -10]], [[30, 30, 20], [40, 40, 25]]]);
  const r = inWay(w.regen, w.solids, down, {});
  ok(JSON.stringify(ids(r)) === '[1]' && r.faces.size === 6, `only the box in front is hidden (${JSON.stringify(ids(r))}); the one the points lie on, the one behind and the one beside stay`);
  const side = down.map((x, i) => ({ o: [-100, points[i][1], points[i][2]], d: [1, 0, 0], far: 100 + points[i][0] - 0.05 }));
  const r2 = inWay(w.regen, w.solids, side, {});
  ok(!ids(r2).includes(1), 'seen from the side the same box is not in the way');

  section('MW.1730: the body the form belongs to, and its own earlier result');
  const inside = down.map((x) => ({ ...x, far: 100 - 2 }));   // points inside the first box: it lies before them
  ok(ids(inWay(w.regen, w.solids, inside, {})).includes(0), 'a body round the points is in the way');
  const kept = inWay(w.regen, w.solids, inside, { keep: ['b0.face:1'] });
  ok(!ids(kept).includes(0) && ids(kept).includes(1), 'the body named as the form\'s own stays; the one in front is still hidden');
  const mine = world([[[-8, -8, 0], [8, 8, 10], 'f7'], [[-2, -2, 30], [2, 2, 35]]]);
  const r3 = inWay(mine.regen, mine.solids, down, { own: 'f7.face:' });
  ok(JSON.stringify(ids(r3).sort()) === '[0,1]' && r3.edges.size === 1, 'the form\'s own earlier faces are hidden, with their edges');
  ok(inWay(w.regen, w.solids, [], {}) === null, 'nothing in the way: nothing hidden');

  section('MW.1730: sample points');
  const pts = cagePoints(FM.box(4, 4, 4, 40, 40, 40));
  ok(pts.length === SAMPLES && pts.every((p) => Math.max(...p.map(Math.abs)) <= 20.001), `${pts.length} points on the cage's surface`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let passed = 0, failed = 0;
  const verbose = process.argv.includes('--verbose');
  await runFormInwayTests({ ok: (c, m) => { if (c) { passed++; if (verbose) console.log('  ok ' + m); } else { failed++; console.log('  FAIL ' + m); } }, section: (s) => console.log(s) });
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
