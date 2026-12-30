#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-fillet-rim-corners.mjs — MW.1668 on https://getcadcraft.com/lab/partcraft by real clicks: a shelled box, Fillet, Alt+click on
 * the rim face, 1 mm; Corners: Swept inside; 2 mm refused; radius changed; undo; saved and reopened; a round tube; a tray with rounded
 * plan corners; Exact Solids on.
 *   node tools/partcraft-test/browser-fillet-rim-corners.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out: out.replace(/partcraft$/, 'mw1668'), exact: false });
const { page, ok, pc, built, tool, shot } = h;
const P = await import('../../public_html/assets/apps/partcraft/dev/part.js'), S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const openText = async (text) => {
  await pc((t) => window.partcraft.openText(t, 'Rim.partcraft.json'), text);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle();
  await pc(() => { document.querySelector('dialog[data-autosave-dialog]')?.close(); window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.waitForTimeout(600);
};
const tray = (draw, t = 3, height = 20) => {
  const part = P.newPart('Rim'), sk = S.newSketch();
  draw(sk);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, depth: height });
  P.addFeature(part, 'shell', { faces: [{ name: ex.id + '.end' }], t });
  return part;
};
const box = () => tray((sk) => S.addRect(sk, [0, 0], [40, 30]));
const proj = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const volume = () => pc(() => window.partcraft.regen.stats.volume);
const last = () => pc(() => { const w = window.partcraft, f = w.part.features.at(-1), r = w.regen.results.get(f.id); return { id: f.id, type: f.type, n: f.edges?.length, corners: f.corners || null, status: r.status, note: [r.warning, r.message].filter(Boolean).join(' '), faces: [...new Set(w.regen.faces.filter((x) => x.name?.startsWith(f.id + '.corner:')).map((x) => x.name))].length, krn: w.regen.krn ? w.regen.krn.engine + (w.regen.krn.fallback ? ' handed over' : '') : null }; });
const setSize = async (key, v) => { const i = page.locator(`.pc-right [data-param-key$=".${key}"]`); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const altClick = async (at) => { const [x, y] = await proj(at); await page.keyboard.down('Alt'); await page.mouse.click(x, y); await page.keyboard.up('Alt'); await settle(); };
/** Fillet, Alt+click the rim face (a point on it), Done. */
async function filletRim(at) {
  await tool('fillet'); await page.waitForFunction(() => window.partcraft.mode === 'pick');
  await altClick(at);
  await tool('pick-done'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await settle();
}
const near = (a, b, rel = 3e-4) => Math.abs(a - b) <= rel * Math.abs(b);
// the section of a faceted 1 mm round: area and distance of its centre from the wall
const sec = (() => { const n = 16, pts = [[0, 0], [1, 0]]; for (let i = 1; i < n; i++) { const a = Math.PI / 2 * i / n; pts.push([1 - Math.sin(a), 1 - Math.cos(a)]); } pts.push([0, 1]); let A = 0, mx = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], c = p[0] * q[1] - q[0] * p[1]; A += c / 2; mx += (p[0] + q[0]) * c / 6; }); return { A: Math.abs(A), w: mx / A, n }; })();
const mitred = sec.A * 256, swept = mitred - 4 * sec.A * sec.w * (2 - sec.n * Math.sin(Math.PI / 2 / sec.n));

const opt = (k, d) => (process.argv.includes(k) ? Number(process.argv[process.argv.indexOf(k) + 1]) : d);
const from = opt('--from', 1), to = opt('--to', 6);   // sections can be run on their own

try {
  let v0 = 0;
  if (from <= 3) {
  console.log('\n== 1. a shelled box, Fillet, Alt+click the rim face');
  await openText(P.toJSON(box()));
  v0 = await volume();
  await filletRim([1.5, 20, -15]);
  let f = await last();
  ok(f.type === 'fillet' && f.n === 8, `the click picked ${f.n} edges (outside and inside loops)`);
  await setSize('r', 1);
  f = await last();
  let removed = v0 - await volume();
  ok(f.status === 'ok' && near(removed, mitred), `1 mm mitred: removed ${removed.toFixed(4)} mm3 (worked out ${mitred.toFixed(4)})`);
  ok(/corners mitred\. Outside: 4\. Inside: 4\./.test(f.note), 'notice: ' + f.note);
  const sel = `.pc-right select[data-rim-corners]`;
  ok(await page.isVisible(sel) && await page.inputValue(sel) === 'auto', 'the panel shows Corners: Mitred');
  const zoom = async (name) => {
    await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); });
    await page.waitForTimeout(300);
    const [x, y] = await proj([3, 20, -27]);
    await page.mouse.move(x, y);
    for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(60); }
    await page.mouse.move(5, 5); await page.waitForTimeout(400);
    await shot(name);
    await pc(() => window.partcraft.view.fit()); await page.waitForTimeout(300);
  };
  await shot('1-mitred');
  await zoom('1-mitred-corner');

  console.log('\n== 2. Corners: Swept inside');
  await page.selectOption(sel, 'swept'); await settle();
  f = await last(); removed = v0 - await volume();
  ok(f.status === 'ok' && f.corners === 'swept' && near(removed, swept), `swept: removed ${removed.toFixed(4)} mm3 (worked out ${swept.toFixed(4)})`);
  ok(/outside corners mitred: 4\. Inside corners swept: 4\./.test(f.note) && f.faces === 4, `notice: ${f.note}; ${f.faces} named corner faces`);
  await shot('2-swept');
  await zoom('2-swept-corner');

  console.log('\n== 3. save, reopen, change the radius; then undo');
  const saved = await pc(async () => { const M = window.partcraft; return JSON.stringify(M.part); });
  const text = P.toJSON(P.readPart({ ...JSON.parse(saved), version: P.VERSION, format: 'partcraft' }));
  await openText(text);
  f = await last();
  ok(f.status === 'ok' && f.corners === 'swept' && near(v0 - await volume(), swept), `reopened (file version ${JSON.parse(text).version}): swept, the same volume`);
  await page.click(`.pc-tree [data-id="${f.id}"]`); await settle();
  await setSize('r', 0.5);
  const small = v0 - await volume();
  ok((await last()).status === 'ok' && small > 0 && small < swept / 3, `0.5 mm rebuilds: removed ${small.toFixed(4)}`);
  await setSize('r', 2);
  f = await last();
  ok(f.status === 'error' && /Edges \d+ and \d+.*only 3 mm wide/.test(f.note), '2 mm is refused in words: ' + f.note);
  await shot('3-refused');
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  f = await last();
  ok(f.status === 'ok' && near(v0 - await volume(), swept), 'undo twice: back to 1 mm swept');

  }

  console.log('\n== 4. one Undo takes a whole Fillet away');
  let f, t0, v0b;
  const sel = `.pc-right select[data-rim-corners]`;
  if (from <= 5) {
  await openText(P.toJSON(box()));
  v0 = await volume();
  await page.keyboard.down('Shift');   // two inside edges of the rim picked first: then Fillet is one step
  for (const at of [[20, 20, -3], [3, 20, -15]]) { const [x, y] = await proj(at); await page.mouse.click(x, y); await page.waitForTimeout(250); }
  await page.keyboard.up('Shift');
  const before = await pc(() => window.partcraft.part.features.length);
  await tool('fillet'); await settle();
  const made = await last();
  ok(made.type === 'fillet' && made.n === 2 && made.status === 'ok' && /Inside: 1\./.test(made.note), `edges picked first, then Fillet: ${made.n} edges; ${made.note}`);
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  ok(await pc(() => window.partcraft.part.features.length) === before && near(await volume(), v0, 1e-9), 'one Undo: the fillet is gone, the box is whole');

  if (to >= 5) {
  console.log('\n== 5. a round tube rim, and a tray with rounded plan corners');
  await openText(P.toJSON(tray((sk) => { const c = S.addPoint(sk, 0, 0); S.addCircle(sk, c, 15); })));
  t0 = await volume();
  await filletRim([13.5, 20, 0]);
  await setSize('r', 1);
  f = await last();
  ok(f.status === 'ok' && f.n === 2 && t0 > await volume(), `tube: ${f.n} rim edges rounded, removed ${(t0 - await volume()).toFixed(3)} ${f.note}`);
  ok(!(await page.$(sel)), 'no Corners field where no two edges meet');
  await shot('5-tube');
  await openText(P.toJSON(tray((sk) => {
    const pt = (x, y) => S.addPoint(sk, x, y);
    const a = pt(8, 0), b = pt(32, 0), c = pt(40, 8), d = pt(40, 22), e = pt(32, 30), g = pt(8, 30), i = pt(0, 22), j = pt(0, 8);
    S.addLine(sk, a, b); S.addArc(sk, pt(32, 8), b, c); S.addLine(sk, c, d); S.addArc(sk, pt(32, 22), d, e); S.addLine(sk, e, g); S.addArc(sk, pt(8, 22), g, i); S.addLine(sk, i, j); S.addArc(sk, pt(8, 8), j, a);
  })));
  t0 = await volume();
  await filletRim([1.5, 20, -15]);
  await setSize('r', 1);
  f = await last();
  ok(f.status === 'ok' && t0 > await volume(), `rounded tray: ${f.n} edges picked, removed ${(t0 - await volume()).toFixed(3)} ${f.note}`);
  await shot('5-rounded-tray');

  }
  }
  if (to >= 6) {
  console.log('\n== 6. Exact Solids on: the same part, the same volume');
  if (process.argv.includes('--stub-moveface')) {   // only while another row's half-made import cycle stops Exact Solids from starting
    await h.ctx.route(/moveface-whole\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const wholeMove = () => null;' }));
  }
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 });
  await built(); await page.waitForTimeout(3000);
  const boxText = P.toJSON(Object.assign(box(), { kernel: 'exact' }));
  const loaded = () => page.waitForFunction(() => { const w = window.partcraft; return w.part.features.length === 3 && w.regen?.stats?.volume > 9000; }, null, { timeout: 100000 }).then(() => true, () => false);
  await openText(boxText);
  if (!await loaded()) await openText(boxText);
  if (!await loaded()) console.log('    state: ' + await pc(() => { const w = window.partcraft, g = w.regen; return JSON.stringify({ n: w.part.features.length, stats: g?.stats?.volume, krn: g?.krn?.engine, status: document.querySelector('[data-status]').textContent }); }));
  await built();
  const e0 = await volume();
  await filletRim([1.5, 20, -15]);
  await setSize('r', 1);
  f = await last();
  ok(f.status === 'ok' && f.n === 8 && near(e0 - await volume(), mitred), `Exact Solids, whole rim: removed ${(e0 - await volume()).toFixed(4)} (${f.krn})`);
  ok(/handed over/.test(f.krn || ''), 'the part says it was handed to the standard kernel: ' + await h.statusText());
  await shot('6-exact');
  }
} catch (e) { await h.failed(e); }
ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.slice(0, 3).join(' | ') : ''));
await h.finish();
