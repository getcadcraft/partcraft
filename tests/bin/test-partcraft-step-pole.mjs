#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-step-pole.mjs — FX.648: a STEP face that goes all the way round a pole (half a ball, a cone to its apex), read as
 * triangles (step/tess.js). Such a loop runs along its seam twice, and past the pole the second pass is a period away. The reader
 * moved the loop back by that period from where the seam is first used again, which is the pole only for some of the edges a loop
 * can be listed from: listed from the pole, or with the seam in two edges from the vertex between them, the face came in open and
 * about a quarter short. An edge loop is a closed path, so the edge it is listed from must not matter: each file is read with
 * that loop listed from each of its edges in turn, by the library (lib/step) and by the app's copy (step/), and every read has to
 * be a closed solid of the right volume with nothing noted.
 *   - fixtures/step/fx648-hemisphere-bspline.step: half a ball of radius 10 mm as one rational B-spline face and a flat base, its
 *     loop listed from the pole. Volume 2/3 pi r3.
 *   - fixtures/step/fx648-hemisphere-bspline-seam-in-two.step: the same half ball with a vertex half way up its seam (the seam
 *     is two edges, as it is when something crosses it), its loop listed from that vertex.
 *     Both are made up for this test by a short script; no CAD program wrote them.
 *   - fixtures/step/cone.step: OpenCascade's cone to its apex; its volume is in fixtures/step/facts.json.
 * Before FX.648 each half ball as it is written came in at 1,606 mm3 for 2,094 with 4 open edges (the second one listed from the
 * pole too), and the cone listed from its apex at 4,314 mm3 for 5,890 with 81 open edges; listed from their other edges all three
 * were right.
 *   node bin/test-partcraft-step-pole.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(REPO, 'fixtures/step');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const copies = [];
for (const [who, rel] of [['lib/step', 'lib/step/read.js'], ['partcraft', 'public_html/assets/apps/partcraft/dev/step/read.js']]) copies.push([who, (await import(pathToFileURL(path.join(REPO, rel)).href)).readStep]);

/** What a read's triangles enclose, their points welded: the volume, the edges used once (an open mesh) or more than twice, and
 *  the edges two triangles run the same way (a face inside out, or folded over itself). */
function measure(r) {
  let volume = 0, open = 0, over = 0, twice = 0;
  for (const s of r.solids) {
    const P = s.positions, I = s.indices, id = new Map(), w = [];
    for (let i = 0; i < P.length / 3; i++) { const k = [P[3 * i], P[3 * i + 1], P[3 * i + 2]].map((x) => Math.round(x * 1e6)).join(','); if (!id.has(k)) id.set(k, id.size); w.push(id.get(k)); }
    const used = new Map(), way = new Set(), n = id.size;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
      volume += (P[3 * a] * (P[3 * b + 1] * P[3 * c + 2] - P[3 * b + 2] * P[3 * c + 1]) - P[3 * a + 1] * (P[3 * b] * P[3 * c + 2] - P[3 * b + 2] * P[3 * c]) + P[3 * a + 2] * (P[3 * b] * P[3 * c + 1] - P[3 * b + 1] * P[3 * c])) / 6;
      if (w[a] === w[b] || w[b] === w[c] || w[c] === w[a]) continue;   // no area once welded (the fan at a pole)
      for (const [x, y] of [[w[a], w[b]], [w[b], w[c]], [w[c], w[a]]]) {
        const e = Math.min(x, y) * n + Math.max(x, y);
        used.set(e, (used.get(e) || 0) + 1);
        if (way.has(x * n + y)) twice++; else way.add(x * n + y);
      }
    }
    for (const c of used.values()) { if (c === 1) open++; else if (c > 2) over++; }
  }
  return { volume, open, over, twice };
}

/** The file with its one loop of more than one edge (the face round the pole) listed from the k-th of them: the same closed path. */
const LOOP = /EDGE_LOOP\('',\((#\d+(?:,#\d+)+)\)\)/;
function listedFrom(text, k) {
  const m = LOOP.exec(text), e = m[1].split(',');
  return text.replace(m[0], `EDGE_LOOP('',(${[...e.slice(k), ...e.slice(0, k)].join(',')}))`);
}

const facts = JSON.parse(fs.readFileSync(path.join(FIX, 'facts.json'), 'utf8'));
const HALF_BALL = 2 / 3 * Math.PI * 10 ** 3;
for (const [file, volume] of [['fx648-hemisphere-bspline.step', HALF_BALL], ['fx648-hemisphere-bspline-seam-in-two.step', HALF_BALL], ['cone.step', facts['cone.step'].volume]]) {
  const text = fs.readFileSync(path.join(FIX, file), 'utf8');
  const loops = (text.match(new RegExp(LOOP.source, 'g')) || []).length;
  ok(loops === 1, `${file}: one loop of more than one edge, the face round the pole (${loops} found)`);
  if (loops !== 1) continue;
  const edges = LOOP.exec(text)[1].split(',').length;
  for (const [who, readStep] of copies) {
    for (let k = 0; k < edges; k++) {
      let r = null, err = '';
      try { r = readStep(new TextEncoder().encode(listedFrom(text, k))); } catch (e) { err = e.code || e.message; }
      const m = r ? measure(r) : null, off = m ? Math.abs(m.volume - volume) / volume : 1;
      ok(m && m.open === 0 && m.over === 0 && m.twice === 0 && off < 5e-3 && !r.notes.length,
        `${file} in ${who}, the loop listed from its edge ${k + 1} of ${edges}: ` + (m ? `volume ${m.volume.toFixed(2)} (${volume.toFixed(2)}, ${(off * 100).toFixed(3)} %), ${m.open} open edges, ${m.over} used more than twice, `
          + `${m.twice} run the same way twice, ${r.counts.triangles} triangles, notes: ${r.notes.map((x) => x.key).join(' ') || 'none'}` : 'not read: ' + err));
    }
  }
}
console.log(`\ntest-partcraft-step-pole: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
