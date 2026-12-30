#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-support.mjs — the print check's support angle and marked faces (print3d.js), the report a script or assistant
 * reads (print-report.js; Blocking only cannot reach it) and the bed edges a chamfer takes (print-bed-chamfer.js), on parts
 * built by the mesh kernel.
 *   node tools/partcraft-test/test-print-support.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js');
const PR = await import(DEV + 'print3d.js'), REP = await import(DEV + 'print-report.js'), BC = await import(DEV + 'print-bed-chamfer.js');
const UI = await import(DEV + 'print-support-ui.js'), B = await import(DEV + 'brep.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

/** A polygon on a base plane (front: across, up), pulled 10 mm; holes: circles [x, y, r]. */
const prism = (pts, plane = 'front', depth = 10, holes = []) => {
  const part = P.newPart('T'), sk = S.newSketch(), ids = pts.map(([x, y]) => S.addPoint(sk, x, y));
  ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length]));
  for (const [x, y, r] of holes) S.addCircle(sk, [x, y], r);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: plane }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth });
  return part;
};
// a T on its stem: the right arm's underside is flat (90° from upright), the left one slopes at 52°
const T = () => prism([[15, 0], [25, 0], [25, 30], [40, 30], [40, 40], [0, 40], [0, 35], [15, 23.28]]);
const zUp = (mesh) => { const S0 = mesh.positions, pos = new Float64Array(S0.length); for (let i = 0; i < S0.length; i += 3) { pos[i] = S0[i]; pos[i + 1] = -S0[i + 2]; pos[i + 2] = S0[i + 1]; } return { positions: pos, indices: mesh.indices, colors: null }; };

// ---- the angle and the marked faces
const t = T(), rt = K.regenerate(t, M), m = zUp(rt.mesh);
const plain = PR.printCheck(m), at45 = PR.printCheck(m, { faces: true });
const strip = ({ mesh, overhangFaces, zTol, ...r }) => JSON.stringify(r);
ok(plain.overhangFaces === undefined && strip(plain) === strip(at45), 'without faces the report is the one of before; faces adds only the list');
const tri = (i) => [0, 1, 2].map((k) => m.indices[i * 3 + k]).map((v) => [m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]]);
const areaOf = (i) => { const [a, b, c] = tri(i), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
const sum = (l) => l.reduce((a, i) => a + areaOf(i), 0);
const facesOf = (l) => new Set(l.map((i) => rt.mesh.triFace[i])).size;
ok(Math.abs(sum(at45.overhangFaces) - at45.overhangArea) < 1e-6 && facesOf(at45.overhangFaces) === 2, 'at 45° the two undersides are marked, and their area is the one reported: ' + facesOf(at45.overhangFaces));
ok(at45.overhangFaces.every((i) => tri(i).every((p) => p[2] > 20)), 'nothing else is marked (not the bed face)');
const at60 = PR.supportOf(at45, 60), w45 = at45.warnings.find((w) => w.kind === 'overhang'), w60 = at60.warnings.find((w) => w.kind === 'overhang');
ok(facesOf(at60.overhangFaces) === 1 && w60.angle === 60 && w60.share < w45.share, 'at 60° only the flat one, and the share is smaller: ' + w45.share + ' → ' + w60?.share);
ok(strip(at60) === strip(PR.printCheck(m, { faces: true, overhang: 60 })), 'supportOf is the check run at that angle');
ok(at45.warnings.find((w) => w.kind === 'overhang').angle === 45, 'supportOf leaves the report it was given alone');
ok(PR.supportAngle('52.5') === 52.5 && PR.supportAngle(20) === 20 && PR.supportAngle(80) === 80 && [19.9, 80.1, 45.25, '', 'x', null].every((v) => PR.supportAngle(v) === null), 'angles 20 to 80, one decimal');

// ---- the angle in the part file
const kept = T(); kept.print = { supportAngle: 60 };
ok(P.readPart(P.toJSON(kept)).print?.supportAngle === 60, 'the angle is kept with the part');
ok(P.readPart(P.toJSON(T())).print === undefined && P.readPart({ ...JSON.parse(P.toJSON(kept)), print: { supportAngle: 500 } }).print === undefined, 'none at 45, a bad one is left out');

// ---- Blocking only cannot reach the report
const wide = prism([[0, 0], [300, 0], [300, 5], [0, 5]]), rw = K.regenerate(wide, M);
const reports = [false, true].map((printBlockOnly) => { const settings = { printBlockOnly, bed: [100, 100, 100] }; return REP.printReport(wide, rw, settings); });
ok(JSON.stringify(reports[0]) === JSON.stringify(reports[1]) && reports[0].warnings.some((w) => w.kind === 'bed'), 'the report is the same with Blocking only on and off: ' + reports[0].warnings.map((w) => w.kind));
ok(REP.printReport(kept, K.regenerate(kept, M)).supportAngle === 60, 'the report judges at the part\'s angle');
const fake = () => ({ kids: [], replaceChildren(...k) { this.kids = k; } });
const el = (tag, attrs, ...kids) => ({ tag, attrs, kids });
const list = [{ kind: 'bed', li: 'bed' }, { kind: 'overhang', li: 'over' }, { kind: 'nobase', li: 'base' }], copy = JSON.stringify(list);
const shown = fake(), only = fake();
UI.drawWarnings({ el, t: (k, v) => k + ':' + v.n, box: shown, blockOnly: false, list });
UI.drawWarnings({ el, t: (k, v) => k + ':' + v.n, box: only, blockOnly: true, list });
ok(shown.kids.length === 1 && shown.kids[0].kids.length === 3, 'all three warnings listed');
ok(only.kids[0].kids.join() === 'bed' && only.kids[1].kids[0] === 'app.print3d.held:2' && JSON.stringify(list) === copy, 'Blocking only: larger than the bed stays, "2 not shown", the list untouched');

// ---- the bed edges
const body = (r) => ({ faces: r.faces, edges: r.edges, mesh: r.mesh });
const chamfered = (part, d = 0.4) => {
  const r = K.regenerate(part, M), found = BC.bedEdges(body(r), part.features);
  if (found.why) return { found };
  const f = P.addFeature(part, 'chamfer', { edges: found.edges.map((i) => B.edgeRef(r.edges[i])), d, run: true, name: 'Bed edge chamfer' });
  const after = K.regenerate(part, M);
  return { found, f, before: r, after, result: after.results.get(f.id) };
};
for (const [what, part, n] of [
  ['a box', prism([[0, 0], [30, 0], [30, 20], [0, 20]], 'top'), 4],
  ['a T on its stem', T(), 4],
  ['a plate with a hole through the bed face', prism([[0, 0], [30, 0], [30, 20], [0, 20]], 'top', 8, [[15, 10, 4]]), 5],
]) {
  const c = chamfered(part);
  ok(c.found.why === null && c.found.edges.length === n && c.found.left === 0, what + ': ' + n + ' edges, got ' + c.found.edges.length + ' ' + c.found.why);
  ok(c.result?.status === 'ok' && c.after.stats.volume < c.before.stats.volume, what + ': the chamfer builds and takes material: ' + (c.result?.message || c.result?.status));
  ok(BC.bedEdges(body(c.after), part.features).why === 'eased', what + ': afterwards the edges are already eased: ' + BC.bedEdges(body(c.after), part.features).why);
}
const onEdge = prism([[0, 0], [10, 10], [-10, 10]]);
ok(BC.bedEdges(body(K.regenerate(onEdge, M)), onEdge.features).why === 'nobed', 'nothing flat on the bed');
const box = prism([[0, 0], [30, 0], [30, 20], [0, 20]], 'top'), rb = K.regenerate(box, M);
ok(BC.bedEdges(body(rb), [{ id: box.features[1].id, type: 'import', mesh: {} }]).why === 'mesh', 'a mesh body: no edges to chamfer');
ok(BC.bedChamferSize('0.4') === 0.4 && BC.bedChamferSize(2) === 2 && [0.05, 2.1, '', 'a'].every((v) => BC.bedChamferSize(v) === null), 'sizes 0.1 to 2');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
