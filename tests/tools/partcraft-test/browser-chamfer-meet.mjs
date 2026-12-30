#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-chamfer-meet.mjs — MW.1623 on the lab page: where three or more chamfered edges meet, Corner: Mitred or Flat.
 * Two halves, run one at a time on a loaded server: --part std (standard kernel) and --part exact (Exact Solids on).
 *   node tools/partcraft-test/browser-chamfer-meet.mjs --part std|exact [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false, width: 1200, height: 700 });
const { page, ok, pc, built, tool, shot } = h;
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
const settle = () => page.waitForTimeout(150);
const stats = async () => { await built(); await settle(); return pc(() => window.partcraft.regen.stats); };
const proj = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const iso = async () => { await pc(() => window.partcraft.view.view('iso')); await pc(() => window.partcraft.view.fit?.()); await page.waitForTimeout(150); };
const last = () => pc(() => window.partcraft.part.features.findLast((f) => f.type === 'chamfer'));
const result = () => pc(() => window.partcraft.regen.results.get(window.partcraft.part.features.findLast((f) => f.type === 'chamfer').id));
const box = (key) => page.locator(`.pc-right [data-param-key$=".${key}"]`);
const type = async (key, v) => { await box(key).fill(String(v)); await box(key).press('Enter'); return stats(); };
const click = async (p) => { const [x, y] = await proj(p); await page.mouse.move(x, y); await page.mouse.click(x, y); await stats(); };
const tags0 = () => pc(() => [...document.querySelectorAll('.pc-handle-tag')].filter((e) => !e.hidden).map((e) => e.textContent).sort().join());

const STEP = process.argv[process.argv.indexOf('--step') + 1];   // a, b, c (standard kernel), d, e (Exact Solids): one per run
const HALF = ['d', 'e'].includes(STEP) ? 'exact' : 'std';

try {
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const openPart = async (part) => { await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), typeof part === 'string' ? part : JSON.stringify(part)); await stats(); };
  let s, f;
  console.log('\n== 6 (MW.1623): three chamfered edges at one corner, Corner: Mitred or Flat (standard kernel)');
  const SC = await import('../../public_html/assets/apps/partcraft/dev/script.js');
  const block30 = () => { const part = P.newPart('Block'), sk = S.newSketch(); const ids = [[0, 0], [30, 0], [30, 30], [0, 30]].map(([x, y]) => S.addPoint(sk, x, y)); ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % 4])); const sf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: sf.id, depth: 30 }); return part; };
  const sel = () => page.locator('.pc-right select:has(option[value="flat"]):has(option[value="miter"])');
  const cornerFace = () => pc(() => { const g = window.partcraft.regen, m = g.mesh, out = []; g.faces.forEach((x, i) => { if (!/\.corner:/.test(x.name || '')) return; const pts = new Map(); for (let t = 0; t < m.indices.length / 3; t++) if (m.triFace[t] === i) for (let q = 0; q < 3; q++) { const v = m.indices[t * 3 + q], p = [0, 1, 2].map((k) => +m.positions[v * 3 + k].toFixed(3)); pts.set(p.join(), p); } out.push({ name: x.name, type: x.type, area: x.area, pts: [...pts.keys()].sort() }); }); return out; });
  // the edges are read in Node (the standard kernel), so each case opens one part only
  const K = await import('../../public_html/assets/apps/partcraft/dev/kernel.js');
  const { default: Module } = await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js');
  const M = await Module(); M.setup();
  const made = async (edges, more, name) => {
    const plain = block30();
    const t = K.regenerate(plain, M).edges;
    const at30 = (e) => [e.a, e.b].some((p) => Math.abs(p[0] - 30) < 1e-6 && Math.abs(p[1] - 30) < 1e-6 && Math.abs(p[2]) < 1e-6);
    const list = t.filter(edges === 'all' ? () => true : at30).slice(0, edges === 'all' ? 12 : edges).map((e) => ({ faces: e.faces, at: e.at || [0, 1, 2].map((k) => (e.a[k] + e.b[k]) / 2) }));
    const part = plain; P.addFeature(part, 'chamfer', { edges: list, d: 3, ...more });
    part.name = name; await openPart(part); return part;
  };
  if (HALF === 'std') {
  await h.open();
  if (STEP === 'a') {
  await openPart(block30());
  await iso();
  await tool('chamfer');
  await page.waitForFunction(() => window.partcraft.mode === 'pick');
  for (const p of [[15, 30, 0], [30, 30, -15], [30, 15, 0]]) await click(p);
  f = await last();
  ok(f.edges.length === 3, 'three edges of one corner picked by clicks: ' + f.edges.length);
  await type('d', 3);
  await tool('pick-done');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await page.click(`.pc-tree [data-id="${f.id}"]`);
  s = await stats();
  ok(await sel().count() === 1 && await sel().first().inputValue() === 'miter' && !('cornerCut' in await last()) && near(s.volume, 26615.25), `Corner select shows Mitred, nothing written: ${s.volume.toFixed(2)}, ${await sel().count()} select`);
  await sel().first().selectOption('flat'); s = await stats();
  let cf = await cornerFace();
  ok((await result()).status === 'ok' && near(s.volume, 26613) && (await last()).cornerCut === 'flat', `Flat: ${s.volume.toFixed(2)} mm³ (26613)`);
  ok(cf.length === 1 && cf[0].type === 'plane' && near(cf[0].area, Math.sqrt(3) / 4 * 18) && JSON.stringify(cf[0].pts) === JSON.stringify(['27,27,0', '27,30,-3', '30,27,-3']), 'one triangle face, its points 3 from the edges: ' + JSON.stringify(cf));
  await iso(); await shot('cm-1-flat');
  await sel().first().selectOption('miter'); s = await stats();
  ok(near(s.volume, 26615.25) && (await cornerFace()).length === 0, `Mitred: ${s.volume.toFixed(2)}, 2.25 more, no corner face`);
  await shot('cm-2-mitred');
  }
  if (STEP === 'b') {
  await made(3, { mode: 'two', d: 2, d2: 4 }, 'Two'); f = await last(); await page.click(`.pc-tree [data-id="${f.id}"]`); s = await stats();
  const mit = s.volume;
  await sel().first().selectOption('flat'); s = await stats();
  let cf = await cornerFace();
  ok((await result()).status === 'ok' && cf.length === 1 && cf[0].pts.length === 3 && s.volume < mit - 0.5, `two distances 2 and 4, Flat: a face through ${JSON.stringify(cf[0]?.pts)}; ${s.volume.toFixed(3)} < ${mit.toFixed(3)}`);

  for (const n of [1, 2]) { await made(n, {}, 'Few'); f = await last(); await page.click(`.pc-tree [data-id="${f.id}"]`); await stats(); ok(await sel().count() === 0, `${n} edge(s): no Corner select`); }
  await made('all', { cornerCut: 'flat' }, 'Twelve'); s = await stats();
  ok((await result()).status === 'ok' && (await cornerFace()).length === 8 && near(s.volume, 25524), `twelve edges, Flat: ${(await cornerFace()).length} corner faces, ${s.volume.toFixed(2)}`);
  await iso(); await shot('cm-3-twelve');
  }
  if (STEP === 'c') {
  console.log('\n== 6b: save and open, script out and in, TypeScript');
  await made(3, { cornerCut: 'flat' }, 'Kept'); s = await stats();
  const [d6] = await Promise.all([page.waitForEvent('download'), page.click('.pc-tools [data-cmd="save"]')]);
  const kept = fs.readFileSync(await d6.path(), 'utf8');
  await h.open(); await openPart(kept); s = await stats();
  ok(JSON.parse(kept).version === 233 && (await last()).cornerCut === 'flat' && near(s.volume, 26613), `saved as version ${JSON.parse(kept).version}, opened: ${s.volume.toFixed(2)}`);
  const text = SC.partToScript(P.readPart(kept)).text;
  ok(/cornerCut\W+flat/.test(text), 'the part script says cornerCut flat');
  await openPart(block30());
  await page.click('#pc-tab-params'); await settle();
  await page.setInputFiles('input[data-script-file]', { name: 'kept.pcscript', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.waitForFunction(() => window.partcraft.part.features.some((x) => x.cornerCut === 'flat'), null, { timeout: 30000 }).catch(() => {});
  s = await stats();
  ok((await last())?.cornerCut === 'flat' && near(s.volume, 26613), `script read in: ${s.volume.toFixed(2)}`);
  await page.click('#pc-tab-props');
  await openPart(P.newPart('Ts'));
  await page.selectOption('[data-ws-select]', 'script').catch(async () => { await pc(() => window.partcraft.setWorkspace('script')); });
  await page.waitForSelector('[data-cs-panel]', { timeout: 30000 });
  await page.selectOption('[data-cs-lang]', 'ts'); await page.waitForTimeout(6000);
  await page.fill('[data-cs-editor]', "const s = part.sketch('top');\ns.rect(0, 0, 30, 30);\nconst b = part.extrude(s, 30, { name: 'Block' });\npart.chamfer({ where: 'sharp', distance: 3, corner: 'flat' });\n");
  await page.focus('[data-cs-editor]'); await page.keyboard.press('F5');
  await page.waitForFunction(() => window.partcraft.part.features.some((x) => x.type === 'chamfer'), null, { timeout: 60000 }).catch(() => {});
  s = await stats();
  ok((await last())?.cornerCut === 'flat' && near(s.volume, 25524), `TypeScript corner: 'flat' → ${s.volume.toFixed(2)} (25524); console "${(await pc(() => document.querySelector('[data-cs-console]').textContent)).slice(-120)}"`);
  await pc(() => window.partcraft.setWorkspace('design')); await settle();
  }
  } else {
  console.log('\n== 7: the same with Exact Solids on');
  const addon = (on) => pc((on) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; if (on) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); }, on);
  await addon(true); await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 60000 }); await built();
  const exactNow = async () => { s = await stats(); return pc(() => { const g = window.partcraft.regen; return { krn: g.krn ? { engine: g.krn.engine, fallback: g.krn.fallback || null } : null, vol: g.stats.volume, corner: g.faces.filter((x) => /\.corner:/.test(x.name || '')).map((x) => x.type), faces: g.faces.length }; }); };
  let x;
  if (STEP === 'd') {
  await made(3, {}, 'Exact'); x = await exactNow(); f = await last(); await page.click(`.pc-tree [data-id="${f.id}"]`); await stats();
  ok(x.krn && !x.krn.fallback && await sel().count() === 1 && await sel().first().inputValue() === 'flat' && near(x.vol, 26613) && !('cornerCut' in await last()), `no choice: Exact Solids makes it flat and the select says so: ${JSON.stringify(x)}`);
  await sel().first().selectOption('miter'); x = await exactNow();
  ok(x.krn && !x.krn.fallback && near(x.vol, 26615.25) && x.corner.length === 0, `Mitred: ${JSON.stringify(x)}`);
  await sel().first().selectOption('flat'); x = await exactNow();
  ok(x.krn && !x.krn.fallback && near(x.vol, 26613) && x.corner.join() === 'plane' && x.faces === 10, `Flat: ${JSON.stringify(x)}`);
  await shot('cm-4-exact');
  }
  if (STEP === 'e') {
  await made(3, { cornerCut: 'flat' }, 'ExactStep'); await exactNow();
  const [ds] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pc(() => document.querySelector('[data-cmd="export-step"]').click())]);
  const step6 = fs.readFileSync(await ds.path(), 'utf8');
  const count = (re) => (step6.match(re) || []).length;
  ok(count(/ADVANCED_FACE\(/g) === 10 && count(/=\s*PLANE\(/g) === 10 && !/B_SPLINE_SURFACE|CYLINDRICAL|CONICAL/.test(step6), `STEP: ${count(/ADVANCED_FACE\(/g)} faces, ${count(/=\s*PLANE\(/g)} planes; "${(await h.statusText()).trim()}"`);
  await made(3, { mode: 'two', d2: 4, d: 2, cornerCut: 'flat' }, 'ExactTwo'); x = await exactNow();
  ok(x.krn && !x.krn.fallback && x.corner.join() === 'plane', `two distances Flat: ${JSON.stringify(x)}`);
  await made('all', { cornerCut: 'flat' }, 'ExactTwelve'); x = await exactNow();
  ok(x.corner.length === 8 && near(x.vol, 25524), `twelve edges Flat: ${x.corner.length} corner faces, ${x.vol.toFixed(2)}, ${JSON.stringify(x.krn)}`);
  }
  await addon(false);

  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
