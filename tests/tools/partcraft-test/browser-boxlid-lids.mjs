#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-boxlid-lids.mjs — 0.16 MW.1102 on /lab/partcraft: cap lids over a lip, a latch, magnet pockets, a label recess and a click-on hinge on the
 * separate lids of Box and lid (MW.1552: six-sided magnet pockets), through the Features menu and Properties: the refusals in words, Undo, save and open, Exact Solids on.
 *   tools/gpu-remote/run.sh --session mw1102 --lab -- tools/partcraft-test/browser-boxlid-lids.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startHarness } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ out: path.join(REPO, 'tmp/mw1102/shots'), state: path.join(REPO, 'tmp/mw1102/state.json'), exact: false });
const { page, ok, pc, built, shot } = h;
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const pieces = () => page.evaluate(() => {
  const m = window.partcraft.regen.mesh; if (!m) return [];
  const I = m.indices, Pp = m.positions, par = Array.from({ length: Pp.length / 3 }, (_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
  const g = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const r = find(I[i]); if (!g.has(r)) g.set(r, { vol: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], low: [1e9, 1e9, -1e9, -1e9] });
    const c = g.get(r), a = [...Pp.slice(I[i] * 3, I[i] * 3 + 3)], b = [...Pp.slice(I[i + 1] * 3, I[i + 1] * 3 + 3)], d = [...Pp.slice(I[i + 2] * 3, I[i + 2] * 3 + 3)];
    c.vol += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    for (const p of [a, b, d]) {
      for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], p[k]); c.hi[k] = Math.max(c.hi[k], p[k]); }
      if (p[1] < 1e-4) { c.low[0] = Math.min(c.low[0], p[0]); c.low[1] = Math.min(c.low[1], p[2]); c.low[2] = Math.max(c.low[2], p[0]); c.low[3] = Math.max(c.low[3], p[2]); }
    }
  }
  return [...g.values()].filter((q) => Math.abs(q.vol) > 1e-3).sort((x, y) => x.lo[0] - y.lo[0]);
});
const size = (p, k) => p.hi[k] - p.lo[k];
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status).join('; '));
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i))), id);
const newPart = () => pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const tick = async (k) => { await page.click(`[data-props] [data-boxlid-tick="${k}"] input`); await settle(); };
const select = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
const props = () => page.textContent('[data-props]');
const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); };

const cell = async (k, v) => { const i = page.locator(`[data-props] input[data-boxlid-cells="${k}"]`); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const lids = async (v) => { await page.selectOption('[data-props] select[data-boxlid-cells="lids"]', v); await settle(); };
const facts = () => pc(() => { const p = document.querySelector('[data-props] [data-boxlid-inside]'); return p ? { inside: p.dataset.boxlidInside, n: p.dataset.boxlidCount, lids: p.dataset.boxlidLids, text: p.textContent } : null; });
const off = (value) => page.locator(`[data-props] select option[value="${value}"]`).first().evaluate((o) => o.disabled);
const tickOff = (k) => page.locator(`[data-props] [data-boxlid-tick="${k}"] input`).isDisabled();
const look = async (name) => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await shot(name); };
const text = () => pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
const vol = (p) => p.reduce((s, q) => s + q.vol, 0);

// (the site's tooltips move `title` to data-bs-original-title while one is up)
const titleOf = (k) => page.locator(`[data-props] [data-boxlid-tick="${k}"]`).evaluate((n) => n.getAttribute('title') || n.getAttribute('data-bs-original-title') || n.getAttribute('data-bs-title')).catch(() => '');
const lidFacts = () => pc(() => { const p = document.querySelector('[data-props] [data-boxlid-magnets]'); return p ? { magnets: p.dataset.boxlidMagnets, open: p.dataset.boxlidOpen, text: p.textContent } : null; });
/** x extent of the vertices of the mesh with a height in [y0, y1] and an x in [x0, x1]. */
const vx = (y0, y1, x0, x1) => pc(([a, b, c, d]) => { const P = window.partcraft.regen.mesh.positions; let lo = 1e9, hi = -1e9; for (let i = 0; i < P.length; i += 3) if (P[i + 1] >= a && P[i + 1] <= b && P[i] >= c && P[i] <= d) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return [lo, hi]; }, [y0, y1, x0, x1]);
/** 0.16 MW.1606: two doors. Run alone with DOORS_ONLY=1; on a slow machine in two halves, DOORS_PART=a then b. */
async function doors() {
  const card = () => pc(() => { const p = document.querySelector('[data-props] [data-boxlid-doors]'); return p ? { size: p.dataset.boxlidDoors, gap: p.dataset.boxlidGap, open: p.dataset.boxlidOpen, magnets: p.dataset.boxlidMagnets, text: p.textContent } : null; });
  const fold = async () => { if (!(await page.locator('[data-props] select[data-boxlid-cells="lids"]').isVisible())) await page.click('[data-props] details[data-boxlid-fold] summary'); };
  const reselect = async () => { await page.locator('.pc-tree').getByText('BoxLid1').first().click(); await settle(); await fold(); };
  /** The two doors of the lab's own mesh, turned back and seated on the box: overlaps, the gap, the skirt or step, the swing, the pocket centres. */
  const seated = (doSwing = true) => pc(async (doSwing) => {
    const DEV = '/assets/apps/partcraft/dev/';
    const LD = await import(DEV + 'boxlid-lids.js'), C = await import(DEV + 'boxlid-cells.js');
    const { default: Module } = await import('/assets/vendor/manifold-3d/current/manifold.js');
    const M = window.__m || (window.__m = await Module()); M.setup();
    const f = window.partcraft.part.features[0], mesh = window.partcraft.regen.mesh, I = mesh.indices, P = mesh.positions;
    const par = Array.from({ length: P.length / 3 }, (_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
    const g = new Map(); for (let i = 0; i < I.length; i += 3) { const r = find(I[i]); if (!g.has(r)) g.set(r, []); g.get(r).push(I[i], I[i + 1], I[i + 2]); }
    const solids = [...g.values()].map((t) => {
      const map = new Map(), verts = [], tris = [];
      for (const a of t) { if (!map.has(a)) { map.set(a, verts.length / 3); verts.push(P[a * 3], -P[a * 3 + 2], P[a * 3 + 1]); } tris.push(map.get(a)); }
      const m = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(tris) }); m.merge(); return new M.Manifold(m);
    }).filter((s) => s.volume() > 1e-3).sort((a, b) => a.boundingBox().min[0] - b.boundingBox().min[0]);
    const box = solids[0], top = LD.plateZ(f) + f.thick, pieces = C.lidPieces(f);
    const doors = [1, 2].map((k, i) => {
      const s = solids[k].rotate([180, 0, 0]).translate([0, 0, top]), face = s.slice(top - 0.001).bounds(), foot = pieces[i].foot;
      return s.translate([-(face.min[0] + face.max[0]) / 2, i ? foot[2] - face.min[1] : foot[3] - face.max[1], 0]);
    });
    const turn = (i, a) => { const sH = i ? 1 : -1, ya = sH * LD.hingeReach(f), za = LD.plateZ(f); return doors[i].translate([0, -ya, -za]).rotate([-a * sH, 0, 0]).translate([0, ya, za]); };
    let swing = 0;
    for (const a of doSwing ? [0, 2, 5, 10, 20, 45, 90, 175] : []) {
      for (const i of [0, 1]) swing = Math.max(swing, turn(i, a).intersect(box).volume(), turn(i, a).intersect(doors[1 - i]).volume());
      swing = Math.max(swing, turn(0, a).intersect(turn(1, a)).volume());
    }
    const plate = doors.map((d) => d.slice(LD.plateZ(f) + 1).bounds()), under = doors.map((d) => d.slice(LD.plateZ(f) - 2).bounds());
    const probe = M.Manifold.cube([60, 3, 2]).translate([-30, -3.2, LD.plateZ(f) - 3]);
    // pocket floors: vertices 2.1 below the rim (box) and 2.1 above the door's underside
    const centres = (s, z) => { const mm = s.getMesh(), V = mm.vertProperties, pts = []; for (let i = 0; i < V.length; i += mm.numProp) if (Math.abs(V[i + 2] - z) < 2e-3) pts.push([V[i], V[i + 1]]);
      const groups = []; for (const p of pts) { let q = groups.find((h) => Math.hypot(h[0][0] - p[0], h[0][1] - p[1]) < 6.5); if (!q) groups.push(q = []); q.push(p); }
      return groups.filter((q) => q.length > 8).map((q) => [0, 1].map((k) => +((Math.max(...q.map((p) => p[k])) + Math.min(...q.map((p) => p[k]))) / 2).toFixed(2))).sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
    // each door's width clear of the hinge tab (the hinge is 24 mm long in the middle)
    const widths = doors.map((d) => { const b = d.intersect(M.Manifold.cube([30, 400, 400]).translate([20, -200, 0])).boundingBox(); return b.max[1] - b.min[1]; });
    return { widths, n: solids.length, overlap: Math.max(...doors.map((d) => d.intersect(box).volume()), doors[0].intersect(doors[1]).volume()), swing,
      gap: plate[1].min[1] - plate[0].max[1], size: plate.map((b) => [b.max[0] - b.min[0], b.max[1] - b.min[1]]), under: under.map((b) => [b.min, b.max]), probe: doors[0].intersect(probe).volume(),
      boxPockets: centres(box, f.height - 2.1), doorPockets: f.lidMagnet ? [...centres(doors[0], LD.plateZ(f) + 2.1), ...centres(doors[1], LD.plateZ(f) + 2.1)].sort((a, b) => a[0] - b[0] || a[1] - b[1]) : [] };
  }, doSwing);
  /** Is every edge of the mesh used once each way? */
  const closed = () => pc(() => { const I = window.partcraft.regen.mesh.indices, net = new Map(); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const u = I[i + k], v = I[i + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u; const e = net.get(key) || [0, 0]; e[u < v ? 0 : 1]++; net.set(key, e); } return [...net.values()].every((e) => e[0] === 1 && e[1] === 1); });

  const part = process.env.DOORS_PART || '';
  console.log('\n== MW.1606 two doors: 120 x 80 x 60, no dividers');
  await newPart(); await settle();
  await pc(() => window.ccShellWorkspace?.set('standard')); await page.waitForTimeout(1200);
  await page.click('.pc-tools [data-features-menu] summary'); await page.click('.pc-tools [data-cmd="boxlid-sizes"]'); await settle();
  const B = await pc(() => window.partcraft.part.features[0].id);
  await setField(B + '.length', 120); await setField(B + '.width', 80); await setField(B + '.height', 60);
  await page.click('[data-props] details[data-boxlid-fold] summary');
  const opts = await page.locator('[data-props] select[data-boxlid-cells="lids"] option').allTextContents();
  ok(opts.includes('Two doors'), 'Lids offers Two doors with no dividers: ' + opts.join(', '));
  await lids('doors'); await fold();
  let f = await feat(B), p = await pieces(), c, s;
  if (part !== 'b') {
  ok(f.lids === 'doors' && f.lidHinge === true && f.cellsL === undefined && p.length === 3 && !(await bad()), 'plug: a box and two doors, the hinge switched on ' + await bad());
  ok(/hinge is switched on/.test(await props()) && await tickOff('lidHinge'), 'the panel says so and the hinge tick is held');
  c = await card();
  ok(c && c.size === '120,39.85' && c.open === '180' && c.gap === '0.3', 'the card: ' + (c && c.text));
  s = await seated();
  const faces = p.slice(1).map((q) => q.low[2] - q.low[0]);   // the face each door prints on
  ok(s.n === 3 && s.overlap < 1e-3 && near(s.gap, 0.3, 1e-3) && faces.every((q) => near(q, 120, 1e-3)) && s.widths.every((q) => near(q, 39.85, 1e-3)), `closed: no overlap (${s.overlap.toExponential(1)}), gap measured ${s.gap.toFixed(4)}, doors ${faces[0].toFixed(3)} long, ${s.widths.map((v) => v.toFixed(3)).join(' and ')} wide beside the hinge`);
  ok(s.swing < 1e-3, `swing to 175 degrees, one or both: no overlap (${s.swing.toExponential(1)} mm3)`);
  ok(s.probe < 1e-6 && near(s.under[0][0][1], -37.8, 1e-2) && s.under[0][1][1] < -0.149, 'no step along the free edge; step from the long wall to the gap ' + JSON.stringify(s.under[0]));
  ok(await closed(), 'closed solids');
  await look('mw1606-1-plug');
  await setField(B + '.doorGap', 1.5); s = await seated();
  ok(near(s.gap, 1.5, 1e-3) && (await feat(B)).doorGap === 1.5, 'gap typed 1.5, measured ' + s.gap.toFixed(4));
  await undo();
  ok((await feat(B)).doorGap === undefined, 'Undo takes the gap back');
  await setField(B + '.depth', 8);
  ok(/at least 0\.79 mm/.test(await bad()), 'a deep step is refused with the gap needed: ' + await bad());
  await undo();

  console.log('\n== magnets, latch');
  await fold(); await setField(B + '.wall', 8); await setField(B + '.thick', 3);
  await tick('lidMagnet'); await fold();
  c = await card(); s = await seated(); p = await pieces();
  ok((await feat(B)).lidMagnet === true && c.magnets === '8' && p.length === 3 && !(await bad()), 'magnets on: ' + c.text);
  const want = [[-56, -3.85], [-56, 3.85], [56, -3.85], [56, 3.85]];
  const same = (a) => a.length === 4 && a.every((q, i) => near(q[0], want[i][0], 0.02) && near(q[1], want[i][1], 0.02));
  ok(same(s.boxPockets) && same(s.doorPockets), `four pockets in the end walls ${JSON.stringify(s.boxPockets)} facing four in the doors ${JSON.stringify(s.doorPockets)}`);
  ok(s.overlap < 1e-3 && s.swing < 1e-3, 'still no overlap');
  await look('mw1606-2-magnets');
  ok(await tickOff('latch') && /cannot have a latch/.test(await titleOf('latch')), 'Latch is refused in words: ' + await titleOf('latch'));
  await tick('lidMagnet'); await fold();
  await setField(B + '.wall', 2); await setField(B + '.thick', 2);
  }
  if (part === 'a') return;

  console.log('\n== cap and flat');
  await select('cap', 'cap'); await fold();
  s = await seated(); p = await pieces();
  ok((await feat(B)).style === 'cap' && p.length === 3 && !(await bad()) && await closed(), 'cap: closed solids ' + await bad());
  ok(s.overlap < 1e-3 && s.swing < 1e-3 && s.under[0][1][1] < -0.149 && s.under[0][1][1] > -0.3 && s.under[1][0][1] > 0.149, `cap skirt ends at the gap: ${s.under[0][1][1].toFixed(4)} and ${s.under[1][0][1].toFixed(4)}`);
  await look('mw1606-3-cap');
  await select('flat', 'flat'); await fold();
  s = await seated(); p = await pieces();
  ok(p.length === 3 && !(await bad()) && await closed() && s.overlap < 1e-3 && s.swing < 1e-3, 'flat: closed solids, no overlap ' + await bad());
  await select('plug', 'plug'); await fold();

  console.log('\n== dividers, width over length');
  await cell('l', 2); await fold();
  p = await pieces(); s = await seated();
  ok(p.length === 3 && !(await bad()) && s.overlap < 1e-3 && s.swing < 1e-3 && (await feat(B)).lids === 'doors', 'one divider across: still two doors ' + await bad());
  await look('mw1606-4-divider');
  await cell('l', 1); await fold();
  ok((await feat(B)).lids === 'doors' && (await feat(B)).cellsL === undefined, 'back to no dividers: the doors stay');
  await setField(B + '.width', 130);
  ok(/at least as long as it is wide/.test(await bad()), 'wider than long, refused: ' + await bad());
  await undo();

  console.log('\n== save, open, 3MF, script and assistant, older parts');
  await fold(); await setField(B + '.doorGap', 0.6);
  const saved = await text(), before = await pieces(), version = JSON.parse(saved).version;
  await newPart(); await settle(); await pc((t) => window.partcraft.openText(t, 'doors.partcraft.json'), saved); await settle();
  const after = await pieces(); f = await feat(B);
  ok(f.lids === 'doors' && f.doorGap === 0.6 && after.length === 3 && after.every((q, i) => near(q.vol, before[i].vol, 1e-6)) && version >= 231, `saved (version ${version}) and opened: the same`);
  await page.click('[data-export-menu] summary').catch(() => {});
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-export-menu] [data-cmd="export-3mf"]')]);
  const zip = fs.readFileSync(await dl.path());
  let model = '';
  for (let i = zip.lastIndexOf(Buffer.from([80, 75, 5, 6])), o = zip.readUInt32LE(i + 16), n = zip.readUInt16LE(i + 10); n > 0; n--) {
    const method = zip.readUInt16LE(o + 10), size = zip.readUInt32LE(o + 20), nl = zip.readUInt16LE(o + 28), name = zip.toString('utf8', o + 46, o + 46 + nl), l = zip.readUInt32LE(o + 42);
    if (/3dmodel\.model$/.test(name)) { const from = l + 30 + zip.readUInt16LE(l + 26) + zip.readUInt16LE(l + 28), raw = zip.subarray(from, from + size); model = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8'); }
    o += 46 + nl + zip.readUInt16LE(o + 30) + zip.readUInt16LE(o + 32);
  }
  const objects = (model.match(/<object /g) || []).length, items = (model.match(/<item /g) || []).length;
  const shells = (xml) => { let total = 0; for (const mesh of xml.match(/<mesh>[\s\S]*?<\/mesh>/g) || []) { const par = []; const find = (a) => { if (par[a] === undefined) par[a] = a; while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }; const tris = [...mesh.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)]; for (const t of tris) { par[find(+t[1])] = find(+t[2]); par[find(+t[2])] = find(+t[3]); } total += new Set(tris.map((t) => find(+t[1]))).size; } return total; };
  ok(shells(model) === 3, `3MF: ${shells(model)} separate pieces in ${objects} object(s), ${items} build item(s)`);
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const call = (name, args = {}) => pc(async ([name, args]) => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'fx', { name: 'Helper', version: '1' }); return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((x) => x.text).join('\n') }; }, [name, args]);
  await newPart(); await settle();
  let r = await call('feature_add', { kind: 'boxlid', inputs: { mode: 'sizes', length: 120, width: 80, height: 60, lids: 'doors', lidHinge: true } });
  await settle();
  ok(!r.isError && (await pieces()).length === 3 && !(await bad()), 'assistant feature_add with lids doors builds: ' + r.text.slice(0, 160));
  r = await call('feature_add', { kind: 'boxlid', inputs: { mode: 'sizes', length: 120, width: 80, height: 60, lids: 'doors' } });
  ok(r.isError && /hinge/.test(r.text), 'without the hinge it is refused in words: ' + r.text.slice(0, 160));
  const script = await pc(async (t) => { const SC = await import('/assets/apps/partcraft/dev/script.js'), PT = await import('/assets/apps/partcraft/dev/part.js'); const w = SC.partToScript(PT.readPart(t)); const s = w.text ?? w; const b = SC.scriptToPart(s); const q = (b.part || b).features[0]; return { line: s.split('\n').filter((l) => /lids|doorGap/.test(l)).join('; '), lids: q.lids, gap: q.doorGap }; }, saved);
  ok(script.lids === 'doors' && script.gap === 0.6, 'script writes and reads it: ' + script.line);
  const old = JSON.parse(saved); old.version = 148; const of = old.features[0]; delete of.doorGap; Object.assign(of, { lids: 'each', cellsW: 2 });
  await newPart(); await settle(); await pc((t) => window.partcraft.openText(t, 'rows.partcraft.json'), JSON.stringify(old)); await settle();
  await reselect();
  const rows = await pieces(), now = JSON.parse(await text());
  ok(rows.length === 3 && !(await bad()) && now.version === 148 && now.features[0].lids === 'each' && now.features[0].doorGap === undefined && await card() === null, `two rows of lids saved before opens as it was (version ${now.version})`);
}
const limited = [];
page.on('response', (r) => { if (r.status() === 429) limited.push(new URL(r.url()).pathname); });
try {
  await doors();   // 0.16 MW.1606
  if (process.env.DOORS_ONLY) throw null;
  console.log('\n== 1. 4 compartments, one lid for each, Cap');
  await newPart(); await settle();
  await pc(() => window.ccShellWorkspace?.set('standard')); await page.waitForTimeout(1200);
  await page.click('.pc-tools [data-features-menu] summary'); await page.click('.pc-tools [data-cmd="boxlid-sizes"]'); await settle();
  const B = await pc(() => window.partcraft.part.features[0].id);
  await setField(B + '.length', 120); await setField(B + '.width', 40); await setField(B + '.height', 25);
  await page.click('[data-props] details[data-boxlid-fold] summary');
  await cell('l', 4); await cell('divider', 3); await lids('each');
  const flatBox = (await pieces());
  await select('cap', 'cap');
  let f = await feat(B), p = await pieces();
  ok(f.style === 'cap' && p.length === 5 && !(await bad()), 'cap: a box and four lids ' + await bad());
  ok(near(size(p[0], 1), 29, 1e-3) && p.slice(1).every((q) => near(size(q, 1), 6, 1e-3)), `box 25 + lip 4 = ${size(p[0], 1).toFixed(3)}; each lid plate 2 + skirt 4 = ${size(p[1], 1).toFixed(3)}`);
  const dm = -60 + 2 + 27.8 + 1.5 - 0;   // the first divider's middle: wall 2, inside 28.1 (box 120 less 2 x 2 less 3 x 3 over 4)
  const inside = (120 - 4 - 9) / 4, mid = -60 + 2 + inside + 1.5;
  const lip = await vx(28.9, 29.1, mid - 2, mid + 2);
  ok(near(lip[1] - lip[0], 0.8, 2e-3) && near((lip[0] + lip[1]) / 2, mid, 2e-3), `the lip on the first divider is ${(lip[1] - lip[0]).toFixed(3)} wide, centred at ${((lip[0] + lip[1]) / 2).toFixed(3)} (divider middle ${mid.toFixed(3)})`);
  await page.waitForTimeout(100);
  ok(await page.locator('[data-props] [data-boxlid-tick="lidMagnet"]').count() === 1 && await page.locator('[data-props] [data-boxlid-tick="lidLabel"]').count() === 1 && await page.locator('[data-props] [data-boxlid-tick="lidHinge"]').count() === 1, 'the Magnets, Label and Hinge ticks are under Lids');
  ok(await tickOff('lidMagnet') && /lip is too thin/.test(await titleOf('lidMagnet')), 'Magnets are greyed with cap lids: ' + await titleOf('lidMagnet'));
  await look('mw1102-1-cap');
  await setField(B + '.divider', 2.5);
  ok(/at least 2.8 mm/.test(await bad()), 'a divider of 2.5 is refused with the size: ' + await bad());
  await undo(); ok(!(await bad()) && (await feat(B)).divider === 3, 'Undo: builds again');

  console.log('\n== 2. latch');
  const noLatch = await pieces();
  await tick('latch');
  f = await feat(B); p = await pieces();
  ok(f.latch === true && p.length === 5 && !(await bad()), 'a latch on each lid ' + await bad());
  ok(p.slice(1).every((q, i) => q.vol > noLatch[i + 1].vol + 50) && p[0].vol > noLatch[0].vol + 20, 'each lid gained a hook, the box a catch for each');
  await look('mw1102-2-latch');
  await undo(); ok((await feat(B)).latch === undefined && !(await bad()), 'one Undo takes the latch away');
  await cell('l', 3); await cell('w', 3); await setField(B + '.width', 60);
  ok(await tickOff('latch') && /outside wall/.test(await titleOf('latch')), '3 x 3: the latch tick is greyed: ' + await titleOf('latch'));
  await cell('w', 1); await cell('l', 4); await setField(B + '.width', 40);

  console.log('\n== 3. magnets (flat lids, wall 8, lid 3)');
  await select('flat', 'flat'); await setField(B + '.wall', 8); await setField(B + '.thick', 3);
  const before = await pieces();
  await tick('lidMagnet');
  f = await feat(B); p = await pieces();
  const pocket = Math.PI / 4 * 6.2 * 6.2 * 2.1;
  ok(f.lidMagnet === true && f.magnetD === undefined && !(await bad()) && p.length === 5, 'magnets 6 x 2 at their start: only the tick is written ' + await bad());
  ok(p.slice(1).every((q, i) => near(before[i + 1].vol - q.vol, pocket, 1.5)) && near(before[0].vol - p[0].vol, 4 * pocket, 6), `a pocket 6.2 x 2.1 in each lid and in the rim: ${(before[1].vol - p[1].vol).toFixed(2)} vs ${pocket.toFixed(2)}`);
  const lf = await lidFacts();
  ok(lf && lf.magnets === '8', 'the line says 8 magnets: ' + (lf && lf.text));
  ok(/opposite faces up/.test(await props()), 'the panel says to glue the magnets in with opposite faces up');
  await look('mw1102-3-magnets');
  await undo(); ok((await feat(B)).lidMagnet === undefined, 'one Undo takes the magnets away');
  await setField(B + '.thick', 0.8);
  ok(await tickOff('lidMagnet') && /at least 2.7 mm thick/.test(await titleOf('lidMagnet')), 'a 0.8 mm lid: the magnet tick is refused with the thickness: ' + await titleOf('lidMagnet'));
  await setField(B + '.thick', 3);

  console.log('\n== 3b. MW.1552 six-sided lid magnets');
  await tick('lidMagnet');
  await page.selectOption('[data-props] select[data-boxlid-lid="magnetShape"]', 'hex'); await settle();
  ok(/at least 8\.359 mm for a six-sided pocket 7\.159 mm wide at the corners/.test(await bad()), 'wall 8 is too thin at the corners, in words: ' + await bad());
  await undo();
  await setField(B + '.wall', 9);
  const roundMag = await pieces();
  const roundText = await text();
  ok(!/magnetShape|magnetTurn/.test(roundText), 'round to start: no new key');
  await page.selectOption('[data-props] select[data-boxlid-lid="magnetShape"]', 'hex'); await settle();
  p = await pieces(); f = await feat(B);
  const one = Math.sqrt(3) / 2 * 6.2 * 6.2 * 2.1;
  ok(f.magnetShape === 'hex' && !(await bad()) && p.length === 5, 'Hexagon: five pieces ' + await bad());
  const round1 = Math.PI / 4 * 6.2 * 6.2 * 2.1;   // (the round pocket is a many-sided circle: a little less)
  ok(p.slice(1).every((q, i) => near(roundMag[i + 1].vol - q.vol, one - round1, 0.3)) && near(roundMag[0].vol - p[0].vol, 4 * (one - round1), 1.2), `6.2 across the flats x 2.1 in each lid and rim: each takes ${(roundMag[1].vol - p[1].vol).toFixed(3)} more than round (${(one - round1).toFixed(3)}); rim ${(roundMag[0].vol - p[0].vol).toFixed(3)}`);
  ok(/The magnet sits on the flats; the corners stay free for glue\./.test(await props()), 'the line under the choice');
  const corners = (i, y) => pc(([k, yy]) => {
    const m = window.partcraft.regen.mesh, V = m.positions, I = m.indices, par = Array.from({ length: V.length / 3 }, (_, n) => n);
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let t = 0; t < I.length; t += 3) { par[find(I[t])] = find(I[t + 1]); par[find(I[t + 1])] = find(I[t + 2]); }
    const g = new Map(); for (let n = 0; n < V.length / 3; n++) { const r = find(n); if (!g.has(r)) g.set(r, []); g.get(r).push(n); }
    const piece = [...g.values()].filter((l) => l.length > 8).sort((a, b) => Math.min(...a.map((n) => V[n * 3])) - Math.min(...b.map((n) => V[n * 3])))[k];
    return piece.filter((n) => Math.abs(V[n * 3 + 1] - yy) < 1e-3).map((n) => [V[n * 3], V[n * 3 + 2]]);
  }, [i, y]);
  const rel = (pts) => { const near6 = pts.filter((q) => Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 8), cx = near6.reduce((s, q) => s + q[0], 0) / near6.length, cz = near6.reduce((s, q) => s + q[1], 0) / near6.length; return { n: near6.length, r: near6.map((q) => Math.hypot(q[0] - cx, q[1] - cz)), a: near6.map((q) => `${Math.abs(q[0] - cx).toFixed(3)} ${Math.abs(q[1] - cz).toFixed(3)}`).sort().join('|') }; };
  const H0 = await pc((id) => window.partcraft.part.features.find((x) => x.id === id).height, B);
  const rim = await corners(0, H0 - 2.1), lid = await corners(1, 3 - 2.1), a = rel(rim), b = rel(lid);
  ok(rim.length === 24 && a.n === 6 && b.n === 6 && a.a === b.a && a.r.every((r) => near(r, 6.2 / Math.sqrt(3), 1e-3)), `rim and lid hexagons alike, turned alike: ${a.a}`);
  await look('mw1552-4-lid-hex');
  const turn = page.locator('[data-props] input[data-boxlid-lid="magnetTurn"]');
  await turn.fill('30'); await turn.press('Enter'); await settle();
  const a30 = rel(await corners(0, H0 - 2.1)), b30 = rel(await corners(1, 3 - 2.1));
  ok((await feat(B)).magnetTurn === 30 && a30.a !== a.a && a30.a === b30.a && !(await bad()), `turned 30, both: ${a30.a}`);
  const hexSaved = await text();
  ok(JSON.parse(hexSaved).version >= 218, 'saved at version ' + JSON.parse(hexSaved).version);
  await newPart(); await settle(); await pc((s) => window.partcraft.openText(s, 'hex.partcraft.json'), hexSaved); await settle();
  const again = await pieces();
  ok((await feat(B))?.magnetShape === 'hex' && again.length === 5 && !(await bad()), 'opened again: the same');
  await page.locator('.pc-tree').getByText('BoxLid1').first().click(); await settle();
  await setField(B + '.magnetD', 7);
  ok(/at least 9\.514 mm for a six-sided pocket/.test(await bad()), 'a wall too thin at the corners is refused in words: ' + await bad());
  await undo();
  await newPart(); await settle(); await pc((s) => window.partcraft.openText(s, 'round.partcraft.json'), roundText); await settle();
  const back = await pieces();
  ok(back.length === roundMag.length && back.every((q, i) => near(q.vol, roundMag[i].vol, 1e-9)), 'the round file opens with round pockets, the same volumes to 1e-9');
  await page.locator('.pc-tree').getByText('BoxLid1').first().click(); await settle();
  if (!(await page.locator('[data-props] [data-boxlid-tick="lidMagnet"]').isVisible())) await page.click('[data-props] details[data-boxlid-fold] summary');
  await tick('lidMagnet'); await setField(B + '.wall', 8);
  ok((await feat(B)).lidMagnet === undefined && (await feat(B)).magnetShape === undefined && !(await bad()), 'magnets off again: none of the new keys is left');
  console.log('\n== 4. label');
  const b4 = await pieces();
  await tick('lidLabel');
  p = await pieces(); f = await feat(B);
  ok(f.lidLabel === true && !(await bad()) && p.length === 5, 'label ticked ' + await bad());
  const L = 0.7 * (27.8 + 0.15 * 0 + 1.5 + 0.85) ;
  ok(p.slice(1).every((q, i) => b4[i + 1].vol - q.vol > 100), `each lid lost the recess: ${(b4[1].vol - p[1].vol).toFixed(1)} mm3`);
  await look('mw1102-4-label');

  console.log('\n== 5. hinge');
  const b5 = await pieces();
  await tick('lidHinge');
  p = await pieces(); f = await feat(B);
  ok(f.lidHinge === true && !(await bad()) && p.length === 5, 'hinge ticked ' + await bad());
  ok(p.slice(1).every((q, i) => size(q, 2) > size(b5[i + 1], 2) + 4) && p.every((q, i) => i === 0 || q.lo[0] > p[i - 1].hi[0]), 'each lid grew a tab and a pin beyond its edge, and the pieces stay apart');
  const lf2 = await lidFacts();
  ok(lf2 && lf2.open === '180', 'the line gives the opening angle: ' + (lf2 && lf2.text));
  await look('mw1102-5-hinge');
  await undo(); ok((await feat(B)).lidHinge === undefined, 'one Undo takes the hinge away');
  await setField(B + '.wall', 2); await setField(B + '.length', 50);
  ok(await tickOff('lidHinge') && /16.6 mm/.test(await titleOf('lidHinge')), 'lids of about 10 mm: the hinge tick is refused with the least length: ' + await titleOf('lidHinge'));
  await setField(B + '.length', 120); await setField(B + '.wall', 8);

  console.log('\n== 6. all four on one for every 2');
  await select('flat', 'flat');
  await lids('group');
  for (const k of ['latch', 'lidMagnet', 'lidHinge']) if (!(await feat(B))[k]) await tick(k);
  f = await feat(B); p = await pieces();
  ok(f.latch && f.lidMagnet && f.lidLabel && f.lidHinge && p.length === 3 && !(await bad()), 'two lids with a latch, magnets, label and hinge ' + await bad());
  const lf3 = await lidFacts();
  ok(lf3 && lf3.magnets === '4' && lf3.open === '180', 'four magnets, opens 180: ' + (lf3 && lf3.text));
  await look('mw1102-6-all-four');

  console.log('\n== 7. save and open; old files');
  const saved = await text(), version = JSON.parse(saved).version, b7 = await pieces();
  await newPart(); await settle();
  await pc((s) => window.partcraft.openText(s, 'lids.partcraft.json'), saved); await settle();
  const after = await pieces();
  ok(after.length === b7.length && after.every((q, i) => near(q.vol, b7[i].vol, 1e-3) && near(q.lo[0], b7[i].lo[0], 1e-4)), `saved (version ${version}) and opened: the same ${after.length} pieces`);
  ok(version === 148, 'version 148');
  await page.locator('.pc-tree').getByText('BoxLid1').first().click(); await settle();
  for (const k of ['lidHinge', 'lidMagnet', 'lidLabel']) await tick(k);
  await tick('latch');
  f = await feat(B);
  const plainSaved = await text();
  ok(['lidMagnet', 'lidLabel', 'lidHinge', 'latch', 'magnetD', 'labelL', 'labelW', 'labelDepth'].every((k) => f[k] === undefined), 'all four off: none of their keys is left');
  ok(JSON.parse(plainSaved).version === 135 || JSON.parse(plainSaved).version < 148, `a plain divided box is saved at version ${JSON.parse(plainSaved).version}`);

  console.log('\n== Exact Solids on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open(); await pc(() => window.ccShellWorkspace?.set('standard')); await page.waitForTimeout(1500);
  const later = page.getByRole('button', { name: 'Not now' });   // the autosave's offer after the reload: opening is refused while its build runs
  if (await later.isVisible().catch(() => false)) await later.click();
  await settle(); await page.waitForTimeout(3000); await settle();
  await pc((s) => window.partcraft.openText(s, 'lids.partcraft.json'), saved); await settle(); await page.waitForTimeout(3000); await settle();
  const krn = await pc(() => { const r = window.partcraft.regen.krn; return r ? { fallback: r.fallback ? r.fallback.why : null } : null; });
  ok((await pieces()).length === 3 && !(await bad()), `Exact Solids on (${JSON.stringify(krn)}): three pieces, no error ` + await bad());
  ok(krn && krn.fallback, 'the part falls back to the standard kernel');
  await look('mw1102-7-exact');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  if (limited.length) console.log('  note: the server rate limit answered 429 on ' + limited.join(' '));
} catch (e) { if (e) { ok(false, 'threw: ' + e.message); await shot('mw1102-threw'); } }
ok(!h.problems.length, 'no console errors: ' + h.problems.join(' | '));
await h.finish();
