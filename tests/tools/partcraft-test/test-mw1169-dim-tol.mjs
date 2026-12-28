#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw1169-dim-tol.mjs — a tolerance on a sketch dimension: cleaned, kept in the file only when set, never read by the solver,
 * written the way a dimension on the part writes it, carried to the drawing and to the Code view and back.
 *   node tools/partcraft-test/test-mw1169-dim-tol.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let failed = 0, passed = 0;
const ok = (c, what) => { if (c) passed++; else { failed++; console.log('FAIL ' + what); } };

const I18N = await import(DEV + 'i18n.js');
I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const T = I18N.t;
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), D = await import(DEV + 'drawing.js');
const F = await import(DEV + 'dim-figures.js'), DD = await import(DEV + 'drawing-dims.js'), AU = await import(DEV + 'drawing-dim-auto.js'), G = await import(DEV + 'gdt.js');
const V = await import(DEV + 'sketchview.js'), SC = await import(DEV + 'script.js'), TOL = await import(DEV + 'sketch-tol-ui.js');
const { solveSketch } = await import(DEV + 'solver.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); const M = await Module(); M.setup();
const clone = (x) => JSON.parse(JSON.stringify(x)), sha = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');

// a 40 x 20 rectangle with both sizes, a circle of 8, and an angle between two construction lines
const sk = S.newSketch();
const rect = S.addRect(sk, [0, 0], [40, 20]);
S.addConstraint(sk, 'coincident', [sk.entities.find((e) => e.id === rect.lines[0]).p1, 'O']);
const kW = S.addConstraint(sk, 'distance', [rect.lines[0]]), kH = S.addConstraint(sk, 'distance', [rect.lines[1]]);
const circ = S.addCircle(sk, [20, 10], 4);
const kD = S.addConstraint(sk, 'diameter', [circ.id]);
const l1 = S.addLine(sk, [50, 0], [60, 0], { construction: true }), l2 = S.addLine(sk, [50, 0], [58, 8], { construction: true });
const kA = S.addConstraint(sk, 'angle', [l1.id, l2.id]);
solveSketch(sk);
const part = P.newPart('Tol');
const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
const plain = P.readPart(clone(part)), plainHash = sha(plain);

// cleaning
ok(JSON.stringify(F.sketchTol({ tol: { plus: 0.1, minus: -0.05, x: 1 }, dec: 2 })) === '{"tol":{"plus":0.1,"minus":-0.05},"dec":2}', 'clean keeps what is known');
ok(JSON.stringify(F.sketchTol({ tol: { upper: 1, lower: 2 } })) === '{}' && JSON.stringify(F.sketchTol({ tol: { plus: 'a' }, dec: 9 })) === '{}', 'bad fields are dropped');
ok(F.tolFields({ upper: 39.9, lower: 40.1 }).error === 'annot.err.size_limits' && T('annot.err.size_limits') === 'The upper limit is below the lower limit.', 'upper below lower is refused in the 3D words');

// write, read, solve, None
const at = (p) => p.features.find((f) => f.id === s1.id).sketch;
const with1 = clone(plain);
const w = at(with1).constraints.find((c) => c.id === kW.id);
TOL.setTol(w, { tol: { plus: 0.1, minus: -0.05 }, dec: undefined });
at(with1).constraints.find((c) => c.id === kD.id).tol = { upper: 8.1, lower: 7.9 };
at(with1).constraints.find((c) => c.id === kA.id).tol = { plus: 0.5, minus: 0.5 };
const back = P.readPart(clone(with1));
const tols = (p) => at(p).constraints.map((c) => JSON.stringify([c.id, c.tol ?? null, c.dec ?? null])).join();
ok(tols(back) === tols(with1) && sha(P.readPart(clone(back))) === sha(back), 'a saved part reads back with the tolerances');
ok(back.version === plain.version, 'the file version is not raised');
const stripped = clone(back); for (const c of at(stripped).constraints) { delete c.tol; delete c.dec; }
ok(sha(P.readPart(stripped)) === plainHash, 'without the tolerances the file is byte for byte the plain one');
TOL.setTol(w, { tol: undefined, dec: undefined });
ok(!('tol' in w) && !('dec' in w), 'None removes the fields');
w.tol = { plus: 0.1, minus: -0.05 };
const a = clone(at(plain)), b = clone(at(with1)); solveSketch(a); const sb = solveSketch(b);
ok(sha(a.entities) === sha(b.entities) && !sb.conflicts.length, 'the solver gives the same geometry');

// the figure in the sketch and in the relations list
const gW = V.dimGeometry(b, b.constraints.find((c) => c.id === kW.id));
ok(gW.text === '40 +0.1 −0.05', 'sketch figure: ' + gW.text);
const gD = V.dimGeometry(b, b.constraints.find((c) => c.id === kD.id));
ok(gD.text === '⌀8 max 8.1 min 7.9', 'diameter figure: ' + gD.text);
ok(V.dimGeometry(b, b.constraints.find((c) => c.id === kA.id)).text.endsWith('° +0.5 −0.5'), 'angle figure');
ok(S.describe(b.constraints.find((c) => c.id === kW.id)).endsWith('40 +0.1 −0.05'), 'relations list: ' + S.describe(b.constraints.find((c) => c.id === kW.id)));
ok(V.dimGeometry(b, { ...b.constraints.find((c) => c.id === kH.id), dec: 2, driven: true, tol: { plus: 1 } }).text === '(20.00) +1', 'decimals on a reference dimension');

// copies keep it: a copied sketch is read with the same reader
ok(S.readSketch(clone(b)).constraints.find((c) => c.id === kW.id).tol.minus === -0.05, 'a pasted sketch keeps it');

// the Code view's text there and back
const text = SC.partToScript(back);
const src = typeof text === 'string' ? text : text.text;
ok(/plus 0\.1; minus -0\.05/.test(src) && /upper 8\.1; lower 7\.9/.test(src), 'the script writes the tolerance');
const re = SC.scriptToPart(src);
const rp = re.part || re;
const rcons = rp.features.find((f) => f.type === 'sketch').sketch.constraints;
ok(rcons.filter((c) => c.tol).length === 3 && rcons.find((c) => c.tol?.plus === 0.1 && c.tol.minus === -0.05), 'and reads it back ' + JSON.stringify(re.errors || ''));

// the drawing
const fresh = () => ({ section: null, detail: null, notes: [], sheet: 'a3', scale: 1 });
const build = (p, drawing) => {
  const regen = K.regenerate(p, M);
  const data = D.meshViews(regen.mesh, { M, section: null, drawing }), model = DD.dimModel(p, regen, D.partHoles(p, regen));
  const sheets = D.composeSheets(data, { name: 'Test', date: new Date('2026-12-23T00:00:00Z'), drawing, annotate: G.annotationGeometry, model });
  return { model, sheets, sheet: sheets[0], maps: Object.assign({}, ...sheets.map((s) => s.maps)) };
};
const drawing = fresh();
let bd = build(back, drawing);
AU.bringModelDims(drawing, bd.maps, bd.model);
bd = build(back, drawing);
const idOfK = (k) => drawing.dims.find((m) => m.src.k === k)?.id;
const item = (k) => bd.sheets.flatMap((s) => s.dims || []).find((q) => q.id === idOfK(k));
ok(item(kW.id)?.text === '40 +0.1 / -0.05', 'the 40 comes in with its tolerance: ' + item(kW.id)?.text);
ok(item(kD.id)?.text === 'Ø8.1 / Ø7.9', 'limits on the diameter: ' + item(kD.id)?.text);
ok(item(kH.id)?.text === '20', 'a dimension without one is as before');
ok(drawing.dims.every((m) => !m.tol && !/\+0\.1/.test(m.last?.text || '')), 'nothing is copied into the drawing: it follows');
const changed = clone(back); at(changed).constraints.find((c) => c.id === kW.id).tol = { plus: 0.2, minus: -0.2 };
bd = build(changed, drawing);
ok(item(kW.id)?.text === '40 ±0.2', 'a later change of the sketch tolerance follows: ' + item(kW.id)?.text);
at(changed).constraints.find((c) => c.id === kW.id).value = 50; solveSketch(at(changed));
bd = build(changed, drawing);
ok(item(kW.id)?.text === '50 ±0.2', 'a new nominal keeps it: ' + item(kW.id)?.text);
drawing.dims.find((m) => m.src.k === kW.id).tol = { kind: 'sym', v: 0.5 };
bd = build(changed, drawing);
ok(item(kW.id)?.text === '50 ±0.5', 'one given on the drawing wins');
const hand = drawing.dims.find((m) => m.src.k === kW.id); delete hand.tol; hand.noTol = true;
bd = build(changed, drawing);
ok(item(kW.id)?.text === '50', 'None chosen on the drawing stays None: ' + item(kW.id)?.text);
const saved = P.readPart(clone({ ...changed, drawing }));
ok(saved.drawing?.dims.find((m) => m.src.k === kW.id)?.noTol === true, 'None on the drawing is saved');

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
