#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-plain-bearing.mjs — MW.1271 on https://getcadcraft.com/lab/partcraft: the plain bearing by real clicks: two rings, the gap, the size list, refusals, save and open.
 *   node tools/partcraft-test/browser-hardware-plain-bearing.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw1271/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const pieces = () => page.evaluate(() => {
  const m = window.partcraft.regen.mesh; if (!m) return [];
  const I = m.indices, Pp = m.positions, par = Array.from({ length: Pp.length / 3 }, (_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
  const g = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const r = find(I[i]); if (!g.has(r)) g.set(r, { vol: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    const c = g.get(r), a = [...Pp.slice(I[i] * 3, I[i] * 3 + 3)], b = [...Pp.slice(I[i + 1] * 3, I[i + 1] * 3 + 3)], d = [...Pp.slice(I[i + 2] * 3, I[i + 2] * 3 + 3)];
    c.vol += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    for (const p of [a, b, d]) for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], p[k]); c.hi[k] = Math.max(c.hi[k], p[k]); }
  }
  return [...g.values()].filter((q) => Math.abs(q.vol) > 1e-3).sort((x, y) => x.lo[0] - y.lo[0]);
});
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')));
const idAt = (n) => pc((n) => window.partcraft.part.features[n < 0 ? window.partcraft.part.features.length + n : n]?.id, n);
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i))), id);
const cmd = async (c) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-cmd="${c}"]`); await settle(); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const newPart = () => pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));

const field = (id, k) => page.locator(`input[data-param-key="${id}.${k}"]`).first();
const setField = async (id, k, v) => { const i = field(id, k); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const selectBy = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
const panelText = () => page.textContent('[data-props]');
const notes = () => page.$$eval('[data-props] .pc-note', (n) => n.map((x) => x.textContent.trim()).slice(0, 4).join(' | '));
const hasField = async (id, k) => (await field(id, k).count()) > 0;
const verts = () => page.evaluate(() => { const m = window.partcraft.regen.mesh; return Array.from(m.positions); });
const shellsAndGap = () => page.evaluate(() => {   // the print check's shell count and the smallest vertex-to-vertex gap between two shells
  const m = window.partcraft.regen.mesh, I = m.indices, Pp = m.positions, nv = Pp.length / 3, par = Array.from({ length: nv }, (_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
  const g = new Map(); for (let i = 0; i < I.length; i++) { const r = find(I[i]); if (!g.has(r)) g.set(r, new Set()); g.get(r).add(I[i]); }
  const sh = [...g.values()].map((s) => [...s]); let best = Infinity;
  for (let a = 0; a < sh.length; a++) for (let b = a + 1; b < sh.length; b++) for (const u of sh[a]) for (const v of sh[b]) { const d = Math.hypot(Pp[u * 3] - Pp[v * 3], Pp[u * 3 + 1] - Pp[v * 3 + 1], Pp[u * 3 + 2] - Pp[v * 3 + 2]); if (d < best) best = d; }
  return { shells: sh.length, gap: best };
});
const printCheck = () => pc(async () => { const P3 = await import('/assets/apps/partcraft/dev/print3d.js'); const r = P3.printCheck(window.partcraft.regen.mesh, {}); return { ok: r.ok, shells: r.shells, problems: r.problems.map((p) => p.kind) }; });

try {
console.log('\n== Features, More: Plain bearing');
await newPart(); await settle();
await cmd('hardware-plainbearing');
let id = await idAt(-1), f = await feat(id);
ok(f.kind === 'plainbearing' && f.bore === 8 && f.od === 22 && f.width === 7 && f.clearance === 0.3 && f.ridge === 1.2, 'made with 8 x 22 x 7, gap 0.3, ridge 1.2');
ok((await bad()).length === 0, 'it builds: ' + (await bad()).join());
let p = await pieces();
const want = await pc(async (f) => (await import('/assets/apps/partcraft/dev/plainbearing.js')).plainFacts(f), f);
ok(p.length === 2, 'two bodies: ' + p.length);
const vols = p.map((q) => q.vol).sort((x, y) => x - y), wanted = [want.inner, want.outer].sort((x, y) => x - y);
ok(vols.every((v, i) => near(v / wanted[i], 1, 0.001)), `ring volumes ${vols.map((v) => v.toFixed(2))} against ${wanted.map((v) => v.toFixed(2))}`);
const txt = await panelText();
ok(/Gap \(mm\)/.test(txt) && /Ridge depth \(mm\)/.test(txt) && /The rings are 0\.3 mm apart everywhere/.test(txt), 'fields and read-out: ' + (await notes()));
let pc3 = await printCheck();
ok(pc3.shells === 2, 'print check: two shells ' + JSON.stringify(pc3));
ok(!pc3.problems.includes('overhang'), 'print check: no overhang');
let sg = await shellsAndGap();
ok(sg.shells === 2 && sg.gap >= 0.3 * Math.cos(Math.PI / 128) - 1e-4, 'the shells do not touch, nearest points ' + sg.gap.toFixed(4) + ' mm apart');
await shot('plain-bearing');

console.log('\n== Size list and Own sizes');
const sizeList = () => page.locator('[data-props] select', { has: page.locator('option[value="own"]') }).first();
ok(await sizeList().inputValue() === '8x22x7', 'Size shows 8 x 22 x 7');
ok((await sizeList().locator('option').allTextContents()).join('|') === '8 × 22 × 7|10 × 26 × 8|12 × 28 × 8|15 × 32 × 9|20 × 42 × 12|Own sizes', 'the six entries');
for (const [v, b, o, w] of [['10x26x8', 10, 26, 8], ['20x42x12', 20, 42, 12], ['15x32x9', 15, 32, 9]]) {
  await selectBy('own', v); f = await feat(id);
  ok(f.bore === b && f.od === o && f.width === w && (await bad()).length === 0 && (await pieces()).length === 2, v + ' fills the fields and builds two rings');
}
await setField(id, 'od', 33);
ok(await sizeList().inputValue() === 'own', 'a typed number makes it Own sizes');
await selectBy('own', '8x22x7');

console.log('\n== Refusals in words');
const msg = async () => (await bad()).join();
await setField(id, 'clearance', 0.05); ok(/at least 0\.1 mm/.test(await msg()), 'gap under 0.1: ' + await msg());
await setField(id, 'clearance', 0.3);
await setField(id, 'ridge', 3); ok(/too deep/.test(await msg()), 'ridge too deep: ' + await msg());
await setField(id, 'ridge', 1.2); ok(!(await msg()), 'back to good');

console.log('\n== Save and open again');
const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
ok(JSON.parse(saved).version === 179 || JSON.parse(saved).version > 179, 'file version ' + JSON.parse(saved).version);
await newPart(); await settle();
await pc((s) => window.partcraft.openText(s, 'Bearing.partcraft.json'), saved); await settle();
ok((await pieces()).length === 2 && (await bad()).length === 0, 'opens again with two rings');
console.log('\n== The ball bearing and the standoff read-out, unchanged');
await newPart(); await settle();
await cmd('hardware-bearing');
let g = await feat(await idAt(-1));
ok(g.kind === 'bearing' && g.bore === 8 && g.od === 40 && g.width === 12 && g.clearance === 0.3 && !('ridge' in g), `ball bearing defaults ${g.bore} x ${g.od} x ${g.width}`);
ok((await pieces()).length === 9 && (await bad()).length === 0, 'ball bearing: two rings and seven balls');
await newPart(); await settle();
await cmd('hardware-standoff');
ok((await bad()).length === 0, 'standoff builds; read-out: ' + await notes());
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ' (429 lines from the Library excused)'));
} catch (e) { await h.failed(e); }
await h.finish();
