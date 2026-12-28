#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1353: writes reblend-fixtures.json for browser-reblend.mjs (the STEP block, the built part, the expected volumes). Run here: node tools/partcraft-test/reblend-fixtures.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), SE = await import(DEV + 'step-exact.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const CORNERS = [[0, 0], [60, 0], [60, 40], [0, 40]];
const block = () => {
  const part = P.newPart('Block'), s = S.newSketch(); S.addRect(s, [0, 0], [60, 40]);
  const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
  P.addFeature(part, 'extrude', { sketch: a.id, depth: 20 });
  return part;
};
const upright = (part, [x, y]) => { const e = K.regenerate(part, M).edges.find((q) => q.type === 'line' && Math.abs(q.a[0] - x) < 1e-6 && Math.abs(q.b[0] - x) < 1e-6 && Math.abs(q.a[1] - y) < 1e-6 && Math.abs(q.b[1] - y) < 1e-6); return { faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }; };
const want = (spec) => {
  const part = block(), refs = CORNERS.map((c) => upright(part, c));
  spec.forEach(([k, v], i) => P.addFeature(part, k, k === 'fillet' ? { edges: [refs[i]], r: v } : { edges: [refs[i]], d: v }));
  return K.regenerate(part, M).stats.volume;
};
const builtPart = block();
P.addFeature(builtPart, 'fillet', { edges: CORNERS.map((c) => upright(builtPart, c)), r: 3 });
const NATIVE = P.toJSON(builtPart);
const R = [['fillet', 3], ['fillet', 3], ['fillet', 3], ['fillet', 3]];
const SPECS = {
  w1: [['fillet', 6], R[1], R[2], R[3]], w2: [['fillet', 6], ['chamfer', 2], R[2], R[3]], w3: [['fillet', 6], ['chamfer', 2], ['fillet', 1.5], ['fillet', 1.5]],
  w4: [['fillet', 5], ['chamfer', 2], ['fillet', 1.5], ['fillet', 1.5]], w5: [['fillet', 1], R[1], R[2], R[3]],
};
fs.writeFileSync(path.join(HERE, 'reblend-fixtures.json'), JSON.stringify({ step: SE.stepExact(K.regenerate(builtPart, M), 'rounded-block', { segments: 64 }).text, native: NATIVE, want: Object.fromEntries(Object.entries(SPECS).map(([k, v]) => [k, want(v)])) }));
console.log('written');
