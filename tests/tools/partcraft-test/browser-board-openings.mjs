#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-board-openings.mjs — MW.1271 on https://getcadcraft.com/lab/partcraft: openings in a perforated board: each kind, rings, seed, bed split, slots, None, save and open.
 *   node tools/partcraft-test/browser-board-openings.mjs [--state <file>] [--out <dir>]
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

const setOpen = async (k, v) => { const i = page.locator(`[data-props] [data-board-open="${k}"]`); await i.fill(String(v)); await i.press('Enter'); await settle(); };
try {
console.log('\n== Perforated board, Openings');
await newPart(); await settle();
await cmd('hardware-boardpanel');
let id = await idAt(-1), f = await feat(id);
ok(f.kind === 'boardpanel' && !('openings' in f) && (await bad()).length === 0, 'a solid board first, nothing about openings in the file');
const solidVerts = JSON.stringify(await verts()), solidVol = (await pieces())[0].vol;
const openSel = () => page.locator('[data-props] select', { has: page.locator('option[value="diamond"]') }).first();
ok((await openSel().locator('option').allTextContents()).join('|') === 'None|Diamond|Octagon|Random cells', 'Openings choices');
const planOf = () => pc(async (id) => { const H = await import('/assets/apps/partcraft/dev/hardware.js'), B = await import('/assets/apps/partcraft/dev/boardpanel.js'), O = await import('/assets/apps/partcraft/dev/boardopenings.js'); const f = window.partcraft.part.features.find((x) => x.id === id);
  const p = B.boardPlan(f, { holeOf: H.bracketHole, screws: H.SCREWS }); const hx = p.slot ? 0 : 0, hy = p.slot ? (p.slot.h - p.slot.w) / 2 : 0, rs = p.slot ? p.slot.w / 2 : f.holeD / 2;
  let ring = Infinity, edge = Infinity, cut = Infinity;
  for (const q of p.openings) { for (const [x, y] of p.holes) ring = Math.min(ring, O.polySegDist(q, [x - hx, y - hy], [x + hx, y + hy]) - rs); for (const [x, y] of q) edge = Math.min(edge, B.insideOutline(x, y, f.width, f.height, p.radius)); for (const c of p.cutsX) cut = Math.min(cut, ...q.map((v) => Math.abs(v[0] - c))); }
  return { n: p.openings.length, saved: p.saved, ring, edge, cut, pieces: p.pieces.length, area: p.openings.reduce((s, q) => s + O.polyArea(q), 0), sig: JSON.stringify(p.openings) }; }, id);
for (const kind of ['diamond', 'octagon', 'random']) {
  await selectBy('diamond', kind); f = await feat(id);
  ok(f.openings?.kind === kind && f.openings.rib === 2 && f.openings.size === 12 && f.openings.ring === 3 && (await bad()).length === 0, kind + ' builds with rib 2, size 12, ring 3');
  const p = await planOf(), pi = await pieces();
  ok(p.n > 20 && p.ring >= 3 - 1e-6 && p.edge >= 3 - 1e-6, `${kind}: ${p.n} openings, ring to holes ${p.ring.toFixed(3)}, to edge ${p.edge.toFixed(3)}`);
  ok(pi.length === 1 && near(solidVol - pi[0].vol, p.area * f.boardT, 0.05), `${kind}: one body, ${(solidVol - pi[0].vol).toFixed(1)} mm3 less than the solid board`);
  const m = (await panelText()).match(/Plastic saved: (\d+) %/);
  ok(m && Number(m[1]) === Math.round(p.saved), `${kind}: panel reads ${m?.[0]}`);
  const c = await printCheck(); ok(c.shells === 1 && !c.problems.some((x) => x === 'open' || x === 'selfintersect'), kind + ' print check: one shell ' + JSON.stringify(c.problems));
  await shot('board-' + kind);
}

console.log('\n== Seed and the fields');
const s1 = (await planOf()).sig;
await setOpen('seed', 5); const s5 = (await planOf()).sig;
await setOpen('seed', 1);
ok(s5 !== s1 && (await planOf()).sig === s1, 'another seed changes the cells, the same seed gives them back');
await setOpen('rib', 0.2); ok(/rib width must be at least/.test((await bad()).join()), 'thin rib refused: ' + (await bad()).join());
await setOpen('rib', 2);
await setOpen('ring', 4); ok((await planOf()).ring >= 4 - 1e-6, 'a 4 mm ring is kept');
await setOpen('ring', 3);

console.log('\n== Split to the bed');
await selectBy('diamond', 'diamond');
  await setField(id, 'bedW', 120);
let p = await planOf();
ok(p.pieces === 2 && (await pieces()).length === 2 && p.cut >= 3 - 1e-6 && (await bad()).length === 0, `two pieces, solid ring ${p.cut.toFixed(3)} along the cut`);
await shot('board-split');
await setField(id, 'bedW', 0);

console.log('\n== Slots');
await selectBy('slot', 'slot');
p = await planOf();
ok(p.n > 5 && p.ring >= 3 - 1e-6 && (await bad()).length === 0, `slot board: ${p.n} openings, ring ${p.ring.toFixed(3)}`);
await shot('board-slots');
await selectBy('slot', 'round');

console.log('\n== Save, open again, None');
const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
await newPart(); await settle();
await pc((s) => window.partcraft.openText(s, 'Board.partcraft.json'), saved); await settle();
id = await idAt(-1);
await pc((i) => window.partcraft.select?.(i), id); 
ok((await feat(id)).openings?.kind === 'diamond' && (await bad()).length === 0 && JSON.parse(saved).version >= 179, 'opens again with the openings, version ' + JSON.parse(saved).version);
if (!(await openSel().count())) { await page.locator(`[data-feature="${id}"], [data-id="${id}"]`).first().click(); await settle(); }
await selectBy('diamond', 'none');
ok(!('openings' in await feat(id)) && JSON.stringify(await verts()) === solidVerts, 'None: nothing in the file and the mesh is the solid board again, number for number');
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ' (429 lines from the Library excused)'));
} catch (e) { await h.failed(e); }
await h.finish();
