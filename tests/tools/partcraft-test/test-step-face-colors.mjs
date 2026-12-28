#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-step-face-colors.mjs — ORS4.33: face colors written into a STEP file (step-face-names.js colorByPlace) and read back by the app's reader. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const I = await import(DEV + 'i18n.js'); I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), SE = await import(DEV + 'step-exact.js'), FN = await import(DEV + 'step-face-names.js'), { readStep } = await import(DEV + 'step/read.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const part = P.newPart('C'); const b = P.addFeature(part, 'shape', { kind: 'box', length: 40, width: 30, height: 20 });
P.addFeature(part, 'shape', { kind: 'cylinder', diameter: 10, height: 8, op: 'cut', plane: { kind: 'face', feature: b.id, face: 'end' } });
const r = K.regenerate(part, M);
const labels = r.faces.map((f) => (f.name === b.id + '.end' ? '#c62828' : f.name.endsWith('f2.side') ? '#1565c0' : null));
const out = SE.stepExact(r, 'C', { schema: 'AP242' });
const res = FN.colorByPlace(out.text, r, labels);
ok(res.colored === 2, 'two faces colored: ' + res.colored);
ok((res.text.match(/COLOUR_RGB/g) || []).length === 2 && (res.text.match(/STYLED_ITEM/g) || []).length === 2, 'two styles');
const got = readStep(new TextEncoder().encode(res.text)).solids[0].faceColours.filter(Boolean).map((c) => c.map((v) => Math.round(v * 255)).join()).sort();
ok(got.join(' ') === '198,40,40 21,101,192'.split(' ').sort().join(' '), 'read back: ' + got.join(' '));
ok(FN.colorByPlace(out.text, r, r.faces.map(() => null)).text === out.text, 'no colors: the file is as it was');

// ------------------------------------------------------------------------------------------------ MW.1517: colors read from a STEP file are written back
const MI = await import(DEV + 'meshimport.js'), PC = await import(DEV + 'step-part-colors.js'), EX = await import(DEV + 'export.js'), AG = await import(DEV + 'agents.js');
const WRITE = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const enc = (t) => new TextEncoder().encode(t);
const hexOf = (c) => (c ? '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('') : '');
/** Area (mm², rounded) per color of a STEP text, as the app's reader sees it: the face's color, else its solid's. */
function areas(text) {
  const out = {};
  for (const s of readStep(enc(text)).solids) {
    const P = s.positions, I = s.indices;
    for (let t = 0; t * 3 < I.length; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => I[t * 3 + k] * 3);
      const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
      const h = hexOf(s.faceColours?.[s.triFace[t]] || s.colour) || 'none';
      out[h] = (out[h] || 0) + Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    }
  }
  return JSON.stringify(Object.fromEntries(Object.entries(out).sort().map(([k, x]) => [k, Math.round(x)])));
}
// the source file: a 40 × 30 × 20 box, three faces red / blue / green, the body gray
const src = P.newPart('S'); P.addFeature(src, 'shape', { kind: 'box', length: 40, width: 30, height: 20 });
const sr = K.regenerate(src, M), so = SE.stepExact(sr, 'S', { schema: 'AP242' });
const paint = sr.faces.map((f, i) => (i === 0 ? '#c62828' : i === 1 ? '#1565c0' : i === 2 ? '#2e7d32' : null));
let file = FN.colorByPlace(so.text, sr, paint).text;
file = FN.styleItems(file, [[+/#(\d+)=MANIFOLD_SOLID_BREP/.exec(file)[1], '#8d8d8d']]).text;
const before = areas(file);
ok(Object.keys(JSON.parse(before)).join() === '#1565c0,#2e7d32,#8d8d8d,#c62828', 'the source file: three face colors and a body color ' + before);
if (WRITE) { fs.mkdirSync(WRITE, { recursive: true }); fs.writeFileSync(path.join(WRITE, 'step-three-faces.step'), file); }
/** The file opened as a part: as File › Open (one body, a color per triangle) or with the solids kept (stepStyles). */
function opened(text, styles) {
  const rd = readStep(enc(text)), s = rd.solids[0];
  const fixed = MI.repairMesh({ positions: Float64Array.from(s.positions), indices: Uint32Array.from(s.indices) });
  const st = MI[styles](rd);
  const part = P.newPart('R');
  P.addFeature(part, 'import', { file: 'S.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', solids: st.solids, ...(st.fcol ? { fcol: st.fcol } : {}) });
  return { part, regen: K.regenerate(part, M) };
}
/** What File › Export writes for a part read from a file (the mesh kernel's exact writer). */
function written({ part, regen }, schema = 'AP242') {
  const plan = PC.colorPlan(part, regen);
  const o = SE.stepExact(plan.regen, 'R', { schema, faceGroups: plan.groups });
  return plan.apply(o.text, o.groupIds);
}
for (const styles of ['stepColourRuns', 'stepStyles']) {
  const got = opened(file, styles);
  for (const schema of ['AP214', 'AP242']) {
    const text = written(got, schema), again = areas(text);
    ok(again === before, `${styles} ${schema}: the same area in each color ${again}`);
    ok(areas(written(opened(text, styles), schema)) === before, `${styles} ${schema}: and after a second round trip`);
  }
  const body = readStep(enc(written(got))).solids[0].colour;
  ok(hexOf(body) === '#8d8d8d', `${styles}: the body's color is on the solid ${hexOf(body)}`);
}
{ // a color given in PartCraft wins over the read one, the others stay
  const got = opened(file, 'stepStyles'), red = got.regen.mesh.styles.findIndex((s) => s.colour === '#c62828');
  const tri = got.regen.mesh.triStyle.indexOf(red), face = got.regen.mesh.triFace[tri], FC = await import(DEV + 'face-colors.js');
  got.part.faceColors = FC.withFaceColor([], got.regen.faces, [face], '#ffcc00');
  const a = JSON.parse(areas(written(got))), b = JSON.parse(before);
  ok(a['#ffcc00'] === b['#c62828'] && !a['#c62828'] && a['#1565c0'] === b['#1565c0'] && a['#2e7d32'] === b['#2e7d32'] && a['#8d8d8d'] === b['#8d8d8d'], 'the PartCraft color wins on its face: ' + JSON.stringify(a));
}
{ // one face of the part with two read colors (two coplanar triangles side by side) is written as two faces
  const got = opened(file, 'stepStyles'), m = got.regen.mesh, k = m.styles.findIndex((s) => s.colour === '#c62828'), tri = m.triStyle.indexOf(k);
  const triStyle = Int32Array.from(m.triStyle); triStyle[tri] = m.styles.findIndex((s) => s.colour === '#1565c0');
  const two = { part: got.part, regen: { ...got.regen, mesh: { ...m, triStyle } } };
  const plan = PC.colorPlan(two.part, two.regen), text = written(two);
  const a = JSON.parse(areas(text)), b = JSON.parse(before);
  ok(plan.regen.faces.length === got.regen.faces.length + 1 && a['#c62828'] === b['#c62828'] / 2 && a['#1565c0'] === b['#1565c0'] + b['#c62828'] / 2, 'two colored faces, not one: ' + JSON.stringify(a));
  // the same through the faceted writer and by place (the Exact Solids writers)
  const fz = EX.stepFaceted(plan.regen.mesh, 'R', { faceGroups: plan.groups });
  ok(areas(plan.apply(fz.text, fz.groupIds)) === areas(text), 'faceted: the same colors ' + areas(plan.apply(fz.text, fz.groupIds)));
  ok(areas(plan.place(SE.stepExact(plan.regen, 'R', { faceGroups: plan.groups }).text)) === areas(text), 'found by place: the same colors');
}
{ // the colors of kept cut pieces stay out; no colors, no change
  const got = opened(file, 'stepStyles'), m = got.regen.mesh;
  got.part.features.push({ id: 'cutx', type: 'extrude', op: 'cut', keepRemoved: true, suppressed: true });
  const marked = { ...m, styles: [...m.styles, { feature: 'cutx', body: 'cutx', colour: '#e8871e' }], triStyle: Int32Array.from(m.triStyle) };
  marked.triStyle[0] = marked.styles.length - 1;
  const plan = PC.colorPlan(got.part, { ...got.regen, mesh: marked });
  ok(plan && !plan.groups.some((g) => g.includes('e8871e')), 'a kept cut piece\'s color is not written');
  ok(PC.colorPlan(part, r) === null, 'a part with no colors: nothing to write');
  const x = SE.stepExact(r, 'C', { date: new Date(0) }), y = SE.stepExact(r, 'C', { date: new Date(0), faceGroups: null });
  ok(x.text === y.text && EX.stepFaceted(r.mesh, 'C', { date: new Date(0) }).text === EX.stepFaceted(r.mesh, 'C', { date: new Date(0), faceGroups: null }).text, 'the writers without colors: as before');
}
{ // the assistant's export tool
  const got = opened(file, 'stepColourRuns');
  const a242 = await AG.exportBytes(got.regen, 'step', 'R', got.part, {}), a203 = await AG.exportBytes(got.regen, 'step', 'R', got.part, { schema: 'AP203' });
  ok(areas(new TextDecoder().decode(a242.bytes)) === before, 'the assistant\'s export: the same colors');
  const t203 = new TextDecoder().decode(a203.bytes);
  ok(!/COLOUR_RGB|STYLED_ITEM/.test(t203) && /AP203 files carry no colors/.test(a203.note), 'AP203: no colors, and the note says so');
}
{ // time, a body of 50,000 triangles
  const n = 25000, positions = [], tri = [], triFace = [], styles = [{ feature: 'i', body: 0, colour: '#c62828' }, { feature: 'i', body: 0, colour: '#1565c0' }];
  for (let i = 0; i <= n; i++) positions.push(i, 0, 0, i, 1, 0);
  for (let i = 0; i < n; i++) { const a = 2 * i; tri.push(a, a + 2, a + 3, a, a + 3, a + 1); triFace.push(0, 0); }
  const big = { faces: [{ name: 'i.f1', type: 'plane' }], mesh: { positions: Float64Array.from(positions), indices: Uint32Array.from(tri), triFace: Int32Array.from(triFace), styles, triStyle: Int32Array.from(triFace, (_, t) => (t >> 8) & 1) } };
  const t0 = performance.now(), plan = PC.colorPlan({ features: [] }, big), fz = EX.stepFaceted(plan.regen.mesh, 'B', { faceGroups: plan.groups }), out = plan.apply(fz.text, fz.groupIds);
  const ms = performance.now() - t0;
  ok(/STYLED_ITEM/.test(out) && ms < 15000, `50,000 triangles colored in ${Math.round(ms)} ms`);
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
