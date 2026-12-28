#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-boxlid-clicks.mjs — 0.16 MW.1696 on /lab/partcraft: Click at each divider on the sliding lid, through the Features menu and
 * Properties: greyed until a divider lies across the slide, the dimples and ridges on the built mesh, a picture of the lid at each
 * station, the refusals, Undo, unticking, save and open again, and the assistant tool.
 *   node tools/partcraft-test/browser-boxlid-clicks.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ out: path.join(REPO, 'tmp/mw1696/shots'), state: path.join(REPO, 'tmp/mw1696/state.json'), exact: false });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status).join('; '));
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i))), id);
const newPart = () => pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const cell = async (k, v) => { const i = page.locator(`[data-props] input[data-boxlid-cells="${k}"]`); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const box = () => page.locator('[data-props] input[data-boxlid-click-each]');
const text = () => pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); };
/** The two pieces of the built mesh and the x of the dimple / ridge apex lines at height y, each side. */
const read = (yBox, yLid, len) => pc(([yBox, yLid, len]) => {
  const m = window.partcraft.regen.mesh, I = m.indices, P = m.positions, key = (v) => [0, 1, 2].map((k) => P[v * 3 + k].toFixed(4)).join();
  const id = new Map(), par = [], of = (v) => { const k = key(v); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } return id.get(k); };
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { const a = of(I[i]); par[find(a)] = find(of(I[i + 1])); par[find(of(I[i + 1]))] = find(of(I[i + 2])); }
  const g = new Map();
  for (let i = 0; i < I.length; i++) { const r = find(of(I[i])); if (!g.has(r)) g.set(r, new Set()); g.get(r).add(I[i]); }
  const pieces = [...g.values()].map((s) => ({ v: [...s], lo: Math.min(...[...s].map((v) => P[v * 3])) })).sort((a, b) => a.lo - b.lo);
  const apex = (p, y, x0) => [-1, 1].map((side) => [...new Set(p.v.filter((v) => Math.abs(P[v * 3 + 1] - y) < 1e-3 && Math.sign(P[v * 3 + 2]) === side).map((v) => +(P[v * 3] - x0).toFixed(2)))].sort((a, b) => a - b));
  return { n: pieces.length, box: apex(pieces[0], yBox, 0), lid: pieces[1] ? apex(pieces[1], yLid, pieces[1].lo + len / 2) : null };
}, [yBox, yLid, len]);
/** Draw the lid piece seated and slid open by `s` over the box, in its own colour, and take a picture from above at an angle. */
const picture = async (s, sill, len, name) => {
  await pc(([s, sill, len]) => {
    const view = window.partcraft.view, m = window.partcraft.regen.mesh, I = m.indices, P = m.positions;
    let mesh = null; view.root.traverse((o) => { if (!mesh && o.isMesh && o.geometry?.attributes?.position) mesh = o; });
    let lidLo = 1e9; for (let v = 0; v < P.length / 3; v++) if (P[v * 3] > len / 2 + 1) lidLo = Math.min(lidLo, P[v * 3]);
    const pos = [];
    for (let i = 0; i < I.length; i += 3) if (P[I[i] * 3] > len / 2 + 1) for (let k = 0; k < 3; k++) { const v = I[i + k]; pos.push(P[v * 3] - lidLo - len / 2 - s, P[v * 3 + 1] + sill, P[v * 3 + 2]); }
    const G = mesh.geometry.constructor, A = mesh.geometry.attributes.position.constructor, geo = new G();
    geo.setAttribute('position', new A(new Float32Array(pos), 3)); geo.computeVertexNormals();
    const base = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material, mat = base.clone();
    mat.vertexColors = false; mat.color?.set(0xe8912d);
    view.setOverlay('mw1696', new mesh.constructor(geo, mat));
    view.view('iso'); view.fit();
  }, [s, sill, len]);
  await page.waitForTimeout(400); await shot(name);
  await pc(() => window.partcraft.view.setOverlay('mw1696', null));
};

const limited = [];
page.on('console', (m) => { if (m.type() === 'error') console.log('  console', m.text(), m.location().url); });
page.on('response', (r) => { if (r.status() === 429) limited.push(new URL(r.url()).pathname); if (r.status() === 404) console.log('  404 ' + new URL(r.url()).pathname); });
try {
  console.log('\n== 1. a sliding lid, no divider: greyed');
  await newPart(); await settle();
  await pc(() => window.ccShellWorkspace?.set('standard')); await page.waitForTimeout(1200);
  await page.click('.pc-tools [data-features-menu] summary'); await page.click('.pc-tools [data-cmd="boxlid-sizes"]'); await settle();
  const B = await pc(() => window.partcraft.part.features[0].id);
  await setField(B + '.length', 120); await setField(B + '.width', 40); await setField(B + '.height', 20);
  await page.locator('[data-props] select', { has: page.locator('option[value="slide"]') }).first().selectOption('slide'); await settle();
  ok(await box().count() === 1 && await box().isDisabled(), 'the box is there and greyed with one compartment');
  ok(/across the lid's travel/.test(await box().locator('xpath=..').getAttribute('title') || ''), 'its tooltip says why');

  console.log('\n== 2. four compartments, ticked');
  await page.click('[data-props] details[data-boxlid-fold] summary');
  await cell('l', 4);
  ok(!(await box().isDisabled()) && !(await box().isChecked()), 'enabled with four compartments');
  const plainText = await text(), plainVersion = JSON.parse(plainText).version;
  await box().check(); await settle();
  let f = await feat(B);
  ok(f.clickEach === true && !(await bad()), 'clickEach true, builds ' + await bad());
  const C = await pc(async (id) => { const L = await import('/assets/apps/partcraft/dev/boxlid-closures.js'), g = window.partcraft.part.features.find((q) => q.id === id); return { F: L.slideFacts(g), S: L.clickStations(g), T: g.thick, c: g.clearance }; }, B);
  const yBox = C.F.sill + C.T + C.F.bump + C.c, yLid = C.T + C.F.bump;
  let m = await read(yBox, yLid, 120);
  const want = [C.S.shut, ...C.S.stations.map((q) => q.x)].sort((a, b) => a - b);
  ok(m.n === 2 && m.box.every((side) => side.length === 4 && side.every((x, i) => Math.abs(x - want[i]) <= 0.05)), `box: two dimples at the shut place and at 3 dividers ${JSON.stringify(m.box)}`);
  ok(m.lid.every((side) => side.length === 1 && Math.abs(side[0] - C.S.ridge) <= 0.05), 'lid: ridges near the inner end ' + JSON.stringify(m.lid));
  const end = 60 - 2 - C.c;
  for (const q of C.S.stations) await picture(end - q.divider, C.F.sill, 120, `mw1696-2-open-${q.k}`);
  await picture(0, C.F.sill, 120, 'mw1696-2-shut');
  await shot('mw1696-2-props');

  console.log('\n== 3. closing click too');
  await page.locator('[data-props] label', { hasText: 'Click bumps' }).locator('input').check(); await settle();
  m = await read(yBox, yLid, 120);
  ok(m.box.every((side) => side.length === 5) && m.lid.every((side) => side.length === 2) && !(await bad()), `five dimples and two ridges a side ${JSON.stringify(m.lid)}`);
  await undo();

  console.log('\n== 4. refusals');
  await cell('l', 1); await cell('w', 3);
  ok(/run along the lid's travel: there is nothing for the lid to stop at/.test(await bad()), 'dividers only along: ' + await bad());
  ok(/run along the lid's travel/.test(await page.textContent('body')), 'shown on the page');
  ok(await box().isChecked() && !(await box().isDisabled()), 'the box can still be unticked');
  await shot('mw1696-4-along');
  await cell('w', 1); await cell('l', 4); await setField(B + '.length', 34);
  const msg = await bad();
  ok(/too short for a click at each divider: make each at least [0-9.]+ mm long/.test(msg), '6 mm compartments: ' + msg);
  await shot('mw1696-4-short');
  await setField(B + '.length', 120);
  ok(!(await bad()), 'long again: builds');

  console.log('\n== 5. untick, undo, save and open');
  await box().uncheck(); await settle();
  f = await feat(B);
  const offText = await text();
  ok(f.clickEach === undefined && !/clickEach/.test(offText) && JSON.parse(offText).version === plainVersion, `unticked: no key, version ${JSON.parse(offText).version} as before`);
  await undo();
  ok((await feat(B)).clickEach === true, 'one Undo: ticked again');
  const before = await read(yBox, yLid, 120), saved = await text(), version = JSON.parse(saved).version;
  ok(version >= 247, 'saved with file version ' + version);
  await newPart(); await settle();
  await pc((s) => window.partcraft.openText(s, 'clicks.partcraft.json'), saved); await settle();
  ok(JSON.stringify(await read(yBox, yLid, 120)) === JSON.stringify(before) && !(await bad()), 'opened again: the same dimples and ridges');

  console.log('\n== 6. assistant tool');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const call = (name, args = {}) => pc(async ([name, args]) => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'fx', { name: 'Helper', version: '1' }); return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((x) => x.text).join('\n') }; }, [name, args]);
  await newPart(); await settle();
  const r = await call('feature_add', { kind: 'boxlid', inputs: { mode: 'sizes', length: 120, width: 40, height: 20, style: 'slide', cellsL: 4, clickEach: true } });
  await settle();
  const g = await pc(() => window.partcraft.part.features[0]);
  ok(!r.isError && g?.clickEach === true && !(await bad()) && (await read(yBox, yLid, 120)).box[0].length === 4, 'feature_add with clickEach builds: ' + r.text.slice(0, 120));
  if (limited.length) console.log('  note: the server rate limit answered 429 on ' + limited.join(' '));
} catch (e) { ok(false, 'threw: ' + e.message); await shot('mw1696-threw'); }
ok(!h.problems.length, 'no console errors: ' + h.problems.join(' | '));
await h.finish();
