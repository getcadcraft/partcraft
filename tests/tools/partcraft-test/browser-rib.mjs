#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-rib.mjs — the Rib (0.4 P20) in the Design workspace, headless Chromium: an L-bracket with a line on its middle
 * plane; More › Rib on the selected sketch fills the inside corner (+ 1250 × 3); Thickness 6 from the panel; Flip says the
 * other side never meets the body; Ctrl+Z; the thickness side. Volumes against hand geometry. No console errors.
 *   node tools/partcraft-test/browser-rib.mjs [--state /tmp/claude-0/pc-browser-state.json] [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function run(h) {
  const { page, ok, pc, built, shot, nearRel } = h;
  const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
  const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
  const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
  const setNum = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.press('Enter'); await built(); };
  console.log('\n== rib from an open sketch');
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }
  await pc(() => window.partcraft.exactReady());
  // an L-bracket (legs 100, walls 10, 40 deep = 76000) and a line from (10, 60) to (60, 10) on the plane 20 in front
  const json = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Bracket');
    const a = S.newSketch(); let prev = null, first = null;
    const pts = [[0, 0], [100, 0], [100, 10], [10, 10], [10, 100], [0, 100]];
    for (let i = 0; i + 1 < pts.length; i++) { prev = S.addLine(a, prev ? prev.p2 : pts[i], pts[i + 1]); if (!first) first = prev; }
    S.addLine(a, prev.p2, first.p1);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 40 });
    const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 20 });
    const b = S.newSketch(); S.addLine(b, [10, 60], [60, 10]);
    P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: b });
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Bracket.partcraft.json'), json);
  await built();
  ok(nearRel(await vol(), 76000, 1e-9), 'the bracket: 76000');
  await pc(() => window.partcraft.selectFeature('f4'));
  await menu('rib');
  await page.waitForTimeout(300); await built();
  const f = await pc(() => window.partcraft.part.features.at(-1));
  ok(f.type === 'rib' && f.sketch === 'f4' && !f.flip && nearRel(await vol(), 76000 + 1250 * 3, 1e-9), `More › Rib on the selected sketch fills the inside corner: + 1250 × 3 (${await vol()})`);
  await setNum('Thickness (mm)', 6);
  ok(nearRel(await vol(), 76000 + 1250 * 6, 1e-9), 'Thickness 6 in the panel: 83500');
  await shot('rib');
  await page.click('[data-props] label:has-text("Flip")'); await built();
  ok((await page.textContent('[data-props]')).includes('never meets the body') && nearRel(await vol(), 76000, 1e-9), 'Flip: the other side never meets the body, and the panel says so');
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built();
  ok(nearRel(await vol(), 83500, 1e-9), 'Ctrl+Z: back to the corner');
  await page.locator('[data-props] select').first().selectOption('front'); await built();
  ok((await pc(() => window.partcraft.part.features.at(-1).side)) === 'front' && nearRel(await vol(), 83500, 1e-9), 'the thickness all in front of the plane: the same volume');
  await runDraft(h);
  await runWebDraft(h);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

/** 0.16: a draft angle on a rib — a 60 x 60 L (10 thick), 40 deep, a line 28.28 from the inside corner, 4 thick. */
export async function runDraft(h) {
  const { page, ctx, ok, pc, built, shot } = h;
  const H = 20 * Math.SQRT2, tan = (a) => Math.tan(a * Math.PI / 180), want = (te, a) => 44000 + te * H * H + (2 / 3) * tan(a) * H ** 3;
  const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
  const near = (a, b, t) => Math.abs(a - b) <= t;
  const rel = (a, b) => near(a, b, 1e-6 * Math.abs(b));
  const problem = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message).join('; '));
  const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
  const settle = async () => { await page.waitForTimeout(400); await built(); };
  const type = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.press('Enter'); await settle(); };
  const choose = async (label, v) => { await control(label).selectOption(v); await settle(); };
  const rib = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'rib'));
  /** The rib's two side faces (planes leaning from the sketch plane z = 20) → thickness at (x, y), the lean of each, the middle. */
  const sides = () => pc(() => {
    const fc = (window.partcraft.regen.faces || []).filter((f) => /\.rib:/.test(f.name) && f.type === 'plane' && f.n && Math.abs(f.n[2]) > 0.5);
    return fc.map((f) => ({ n: f.n, at: f.o || f.at }));
  });
  const measure = async () => {
    const f = await sides();
    if (f.length !== 2) return { faces: f.length, at: () => NaN, mid: () => NaN, lean: [] };
    const z = (q, x, y) => q.at[2] - (q.n[0] * (x - q.at[0]) + q.n[1] * (y - q.at[1])) / q.n[2];
    return { faces: 2, at: (x, y) => Math.abs(z(f[0], x, y) - z(f[1], x, y)), mid: (x, y) => (z(f[0], x, y) + z(f[1], x, y)) / 2, lean: f.map((q) => Math.acos(Math.min(1, Math.abs(q.n[2]) / Math.hypot(...q.n))) * 180 / Math.PI) };
  };
  const bracket = () => pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('L');
    const a = S.newSketch(); let prev = null, first = null;
    const pts = [[0, 0], [60, 0], [60, 10], [10, 10], [10, 60], [0, 60]];
    for (let i = 0; i + 1 < pts.length; i++) { prev = S.addLine(a, prev ? prev.p2 : pts[i], pts[i + 1]); first ||= prev; }
    S.addLine(a, prev.p2, first.p1);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 40 });
    const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 20 });
    const b = S.newSketch(); S.addLine(b, [10, 50], [50, 10]);
    P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: b });
    return JSON.stringify(part);
  });
  const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'L.partcraft.json'), text); await settle(); };
  const addRib = async () => {
    await open(await bracket());
    await pc(() => window.partcraft.selectFeature('f4'));
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="rib"]'); await settle(); await settle();
    await type('Thickness (mm)', 4);
  };
  const saved = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const corner = 4 + 2 * H * tan(3);

  console.log('\n== draft, OpenCascade override');
  await addRib();
  await type('Draft angle', 3);
  let m = await measure();
  ok(rel(await vol(), want(4, 3)) && near(m.at(30, 30), 4, 0.01) && near(m.at(10, 10), corner, 0.01), `OpenCascade: 3°: ${m.at(30, 30).toFixed(3)} at the line, ${m.at(10, 10).toFixed(3)} at the corner (want ${corner.toFixed(3)}) ${await vol()} ${await problem()}`);

  console.log('\n== draft, Exact Solids');
  await ctx.addInitScript(() => { localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (!sessionStorage.getItem('mw1456-off')) { p.on = { ...(p.on || {}), 'exact-solids': true }; } else if (p.on) delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  const reload = async () => { await page.goto('https://getcadcraft.com/lab/partcraft', { waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); };
  await reload();
  await page.waitForFunction(() => window.ccExactSolids, null, { timeout: 90000 }); await page.waitForTimeout(1500);
  await pc(() => window.partcraft.exactReady()); await built();
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }
  await addRib();
  const v0 = await vol(), t0 = await saved();
  console.log('    state: ' + JSON.stringify(await pc(() => ({ krn: window.partcraft.regen.krn, faces: window.partcraft.regen.faces?.length ?? null, res: [...window.partcraft.regen.results].map(([k, r]) => k + ':' + r.status + ' ' + (r.message || '')), solids: !!window.ccExactSolids, on: localStorage.getItem('cc-addons:partcraft'), ov: localStorage.getItem('partcraft.exactKernel') }))));
  m = await measure();
  const k = await pc(() => window.partcraft.regen.krn);
  ok(rel(v0, 47200) && near(m.at(30, 30), 4, 0.001) && near(m.at(10, 10), 4, 0.001) && k && !k.fallback, `1: no draft: 4 thick everywhere, volume ${v0} (47200), ${k?.engine} ${await problem()}`);
  ok((await control('Draft angle').inputValue()) === '' && (await page.locator('[data-props] label', { hasText: 'Thickness at' }).count()) === 0, 'the Draft angle box is empty and Thickness at is not shown');
  await type('Draft angle', 3);
  m = await measure();
  ok(rel(await vol(), want(4, 3)) && near(m.at(30, 30), 4, 0.01) && near(m.at(10, 10), corner, 0.01), `2: 3°: ${m.at(30, 30).toFixed(3)} at the line, ${m.at(10, 10).toFixed(3)} at the corner (want ${corner.toFixed(3)}), volume ${(await vol())} ${await problem()}`);
  ok(m.lean.length === 2 && m.lean.every((a) => near(a, 3, 0.005)), `2: the side faces are flat and lean ${m.lean.map((a) => a.toFixed(3)).join(' / ')}°`);
  await shot('rib-draft');
  await choose('Thickness at', 'root');
  m = await measure();
  ok(near(m.at(10, 10), 4, 0.01) && near(m.at(30, 30), 4 - 2 * H * tan(3), 0.01) && (await rib()).draftAt === 'root', `3: at the root: ${m.at(10, 10).toFixed(3)} at the corner, ${m.at(30, 30).toFixed(3)} at the line ${await problem()}`);
  await type('Draft angle', 10);
  ok(/largest angle that works here is 4\.04°/.test(await problem()) && rel(await vol(), 44000) && (await page.textContent('[data-props]')).includes('4.04'), `4: 10° at the root is refused: "${await problem()}"`);
  await type('Draft angle', '');
  ok((await rib()).draft === undefined && (await rib()).draftAt === undefined && (await saved()) === t0 && rel(await vol(), v0), `5: emptied: the same volume (${await vol()}) and the same file text`);
  await type('Draft angle', 0);
  ok((await saved()) === t0, '5: 0 is no draft either');
  await choose(/^Thickness$/, 'front');
  const mid0 = (await measure()).mid(30, 30);
  await type('Draft angle', 3);
  m = await measure();
  ok(near(mid0, 22, 0.001) && near(m.mid(30, 30), 22, 0.01) && near(m.mid(10, 10), 22, 0.01) && m.lean.every((a) => near(a, 3, 0.005)), `6: in front: the middle stays at z ${m.mid(30, 30).toFixed(3)} (undrafted ${mid0.toFixed(3)}), lean ${m.lean.map((a) => a.toFixed(3)).join(' / ')}`);
  const t1 = await saved();
  ok(/"draft": 3/.test(t1) && /"version": 195/.test(t1), '7: the file holds the draft and says version 195');
  await reload(); await page.waitForFunction(() => window.ccExactSolids, null, { timeout: 90000 }); await page.waitForTimeout(1500);
  await pc(() => window.partcraft.exactReady());
  await open(t1);
  m = await measure();
  ok(rel(await vol(), want(4, 3)) && near(m.at(10, 10), corner, 0.01), `7: reopened: the same rib (${await vol()}) ${await problem()}`);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === 'rib').id));
  await type('Draft angle', 2);
  m = await measure();
  ok(near(m.at(10, 10), 4 + 2 * H * tan(2), 0.01), `7: the angle edited to 2: ${m.at(10, 10).toFixed(3)} at the corner`);
  const v2 = await vol();
  const picked = await pc(() => {
    const { P } = window.partcraft, R = window.partcraft.regen;
    const on = (p) => Math.abs(p[0] + p[1] - 60) < 1e-4;
    const e = (R.edges || []).find((x) => x.faces.every((f) => /\.rib:/.test(f)) && x.a && x.b && on(x.a) && on(x.b) && Math.abs(x.a[2] - x.b[2]) < 1);
    if (!e) return { none: (R.edges || []).filter((x) => x.faces.some((f) => /\.rib:/.test(f))).map((x) => ({ f: x.faces, a: x.a, b: x.b })) };
    const part = window.partcraft.part;
    P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 0.5 });
    return { text: P.toJSON(part) };
  });
  if (picked.text) await open(picked.text);
  ok(picked.text && (await problem()) === '' && (await vol()) < v2 && (await vol()) > v2 - 50, `7: a fillet on the rib's free edge builds (${v2} → ${await vol()}) ${picked.none ? JSON.stringify(picked.none).slice(0, 600) : await problem()}`);
  await shot('rib-draft-fillet');

  console.log('\n== draft, Exact Solids off');
  await pc(() => sessionStorage.setItem('mw1456-off', '1'));
  const before = h.problems.length;
  await reload(); await page.waitForTimeout(2000);
  await open(t1);
  ok(/^Rib: not built|Exact Solids/.test(await problem()) && rel(await vol(), 44000) && h.problems.length === before, `8: without Exact Solids the rib is left out: "${await problem()}"`);
  await pc(() => sessionStorage.removeItem('mw1456-off'));
}

/** MW.1478: a draft angle on a Web — an open box 60 x 40 x 20 (2 mm floor and walls), webs sketched on its rim. */
export async function runWebDraft(h) {
  const { page, ok, pc, built, shot } = h;
  const tan = (a) => Math.tan(a * Math.PI / 180), H = 18, B = 11712, near = (a, b, t) => Math.abs(a - b) <= t;
  const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
  const problem = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message).join('; '));
  const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
  const settle = async () => { await page.waitForTimeout(400); await built(); };
  const type = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.press('Enter'); await settle(); };
  const web = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'web'));
  const saved = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'Box.partcraft.json'), text); await settle(); };
  const reload = async () => { await page.goto('https://getcadcraft.com/lab/partcraft', { waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); await page.waitForFunction(() => window.ccExactSolids, null, { timeout: 90000 }); await page.waitForTimeout(1500); await pc(() => window.partcraft.exactReady()); };
  const box = (arc) => pc((arc) => {
    const { P, S } = window.partcraft, front = { kind: 'base', name: 'front' };
    const part = P.newPart('Box');
    const a = S.newSketch(); S.addRect(a, [0, 0], [60, 40]);
    const s1 = P.addFeature(part, 'sketch', { plane: front, sketch: a });
    const ex = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    P.addFeature(part, 'shell', { faces: [{ name: ex.id + '.end', at: [30, 20, 20] }], t: 2 });
    const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 20 });
    const b = S.newSketch(); S.addLine(b, [10, 20], [50, 20]); S.addLine(b, [30, 10], [30, 30]); if (arc) S.addArc(b, [30, 60], [15, 60 - Math.sqrt(28 * 28 - 225)], [45, 60 - Math.sqrt(28 * 28 - 225)]);
    const ws = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: b });
    return { text: JSON.stringify(part), sketch: ws.id };
  }, arc);
  const addWeb = async (arc) => {
    const b = await box(arc); await open(b.text);
    await pc((id) => window.partcraft.selectFeature(id), b.sketch);
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="web"]'); await settle(); await settle();
    await type('Thickness (mm)', 2);
  };
  /** The two side planes of the wall along y = 20 (at x = 15) or x = 30 (at y = 15): thickness at height z, the lean of each side. */
  const wall = (axis) => pc((axis) => {
    const k = axis === 'y' ? 1 : 0, mid = axis === 'y' ? 20 : 30;
    const fc = (window.partcraft.regen.faces || []).filter((f) => /\.web:/.test(f.name) && f.type === 'plane' && f.n && Math.abs(f.n[k]) > 0.9).map((f) => ({ n: f.n, p: f.o || f.at }));
    const other = 1 - k, u = 15;
    const at = (q, z) => q.p[k] - (q.n[other] * (u - q.p[other]) + q.n[2] * (z - q.p[2])) / q.n[k];
    const thick = (z) => { const v = fc.map((q) => at(q, z)).filter((x) => Math.abs(x - mid) < 8); return Math.max(...v) - Math.min(...v); };
    return { n: fc.length, top: thick(20), floor: thick(2), lean: fc.map((q) => Math.asin(Math.abs(q.n[2]) / Math.hypot(...q.n)) * 180 / Math.PI) };
  }, axis);
  const fmt = (w) => `top ${w.top.toFixed(3)}, floor ${w.floor.toFixed(3)}, lean ${[...new Set(w.lean.map((a) => a.toFixed(3)))].join('/')}`;
  const crossing = (a, root) => { const w = (s) => 2 + 2 * (s - (root ? H : 0)) * tan(a); let A = 0, A2 = 0; const n = 2000, d = H / n; for (let i = 0; i < n; i++) { const x = w((i + 0.5) * d); A += x * d; A2 += x * x * d; } return B + (56 + 36) * A - A2; };

  console.log('\n== draft on a web (MW.1478)');
  await reload();
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }
  await addWeb(false);
  const v0 = await vol(), t0 = await saved();
  ok((await web())?.type === 'web' && near(v0, B + 92 * H * 2 - 4 * H, 1e-3) && !/"draft/.test(t0), `More › Web on the selected sketch, two crossing lines, 2 thick: ${v0} ${await problem()}`);
  ok((await control('Draft angle').inputValue()) === '' && (await page.locator('[data-props] label', { hasText: 'Thickness at' }).count()) === 0, 'the Draft angle box is empty and Thickness at is not shown');
  await type('Draft angle', 2);
  let a = await wall('y'), b = await wall('x');
  const floor = 2 + 2 * H * tan(2);
  ok([a, b].every((w) => near(w.top, 2, 0.001) && near(w.floor, floor, 0.001) && w.lean.every((l) => near(l, 2, 0.001))), `2° at the free edge: wall 1 ${fmt(a)}; wall 2 ${fmt(b)} (want 2.000 and ${floor.toFixed(3)}) ${await problem()}`);
  const bodies = await pc(() => window.partcraft.regen.bodies?.length ?? 1);
  const v2 = await vol(), want = crossing(2);
  ok(bodies === 1 && Math.abs(v2 - want) <= 1e-3 * (want - B), `the crossing is one body, no sliver: ${v2.toFixed(3)} (worked ${want.toFixed(3)})`);
  await shot('web-draft');
  await page.click('[data-ws-tab="evaluate"], [data-tab="evaluate"]').catch(() => {});
  await pc(() => document.querySelector('[data-cmd="view-draft"]')?.click()); await page.waitForTimeout(1200);
  const pulls = await pc(() => [...document.querySelector('[data-draft-pull]').options].map((o) => [o.value, o.textContent]));
  await page.selectOption('[data-draft-pull]', (pulls.find(([, t]) => t.startsWith('+Z')) || pulls[0])[0]); await page.waitForTimeout(500);
  const share = async (min) => { const c = page.locator('[data-draft-min]'); await c.fill(String(min)); await c.press('Enter'); await page.waitForTimeout(700); return { pos: parseFloat(await page.textContent('[data-draft-pct="positive"]')), neg: parseFloat(await page.textContent('[data-draft-pct="negative"]')) }; };
  const lo = await share(1.99), hi = await share(2.01);
  ok(lo.pos > hi.pos + 5, `Draft analysis, pull +Z: the walls' side faces count as drafted at 1.99° (${lo.pos} % positive, ${lo.neg} % negative) and not at 2.01° (${hi.pos} %, ${hi.neg} %)`);
  await share(1.99);
  await shot('web-draft-analysis');
  await pc(() => document.querySelector('[data-cmd="view-draft"]')?.click()); await page.waitForTimeout(500);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === 'web').id)); await settle();
  await control('Thickness at').selectOption('root'); await settle();
  a = await wall('y');
  ok(near(a.floor, 2, 0.001) && near(a.top, 2 - 2 * H * tan(2), 0.001) && Math.abs((await vol()) - crossing(2, true)) < 0.01 && (await web()).draftAt === 'root', `Root: ${fmt(a)}, ${await vol()} ${await problem()}`);
  await type('Draft angle', 20);
  ok(/largest angle that works here is 3\.14°/.test(await problem()) && near(await vol(), B, 1e-3), `20° is refused: "${await problem()}"`);
  await type('Draft angle', 1);
  a = await wall('y');
  ok(near(a.floor, 2, 0.001) && near(a.top, 2 - 2 * H * tan(1), 0.001) && a.lean.every((l) => near(l, 1, 0.001)), `edited to 1°: ${fmt(a)} ${await problem()}`);
  const v1 = await vol();
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  ok((await web()).draft === 20, 'undo: back to 20°');
  await page.keyboard.press('Control+y'); await settle();
  ok((await web()).draft === 1 && near(await vol(), v1, 1e-6), `redo: 1° again (${await vol()})`);
  const t1 = await saved();
  ok(/"draft": 1/.test(t1) && /"version": 203/.test(t1), 'the file holds the draft and says version 203');
  await reload(); await open(t1);
  ok(near(await vol(), v1, 1e-3) && (await web()).draft === 1 && (await web()).draftAt === 'root', `saved and reopened: the same walls (${await vol()}) ${await problem()}`);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === 'web').id)); await settle();
  await control('Thickness at').selectOption('edge'); await settle(); await type('Draft angle', 2);
  const picked = await pc(() => {
    const { P } = window.partcraft, R = window.partcraft.regen;
    const top = (R.edges || []).find((x) => x.faces.some((f) => /\.web:/.test(f)) && x.a && x.b && Math.abs(x.a[2] - 20) < 1e-4 && Math.abs(x.b[2] - 20) < 1e-4 && Math.abs(x.a[1] - x.b[1]) < 1e-4 && Math.abs(x.a[1] - 20) < 3 && Math.abs(x.a[0] - x.b[0]) > 5);
    if (!top) return { none: (R.edges || []).filter((x) => x.faces.some((f) => /\.web:/.test(f))).map((x) => ({ f: x.faces, a: x.a, b: x.b })) };
    const part = window.partcraft.part;
    P.addFeature(part, 'fillet', { edges: [{ faces: [...top.faces], at: top.at.map((v) => +v.toFixed(6)) }], r: 0.5 });
    return { text: P.toJSON(part) };
  });
  const before = await vol();
  if (picked.text) await open(picked.text);
  ok(picked.text && (await problem()) === '' && (await vol()) < before && (await vol()) > before - 20, `a fillet on a wall's top edge builds (${before} → ${await vol()}) ${picked.none ? JSON.stringify(picked.none).slice(0, 600) : await problem()}`);
  await shot('web-draft-fillet');
  // emptied: as before this row
  await addWeb(false);
  const e0 = await vol(), et = await saved();
  await type('Draft angle', 2); await type('Draft angle', '');
  ok((await web()).draft === undefined && (await web()).draftAt === undefined && (await saved()) === et && near(await vol(), e0, 1e-6), `the draft emptied: the same volume (${await vol()}) and the same file text`);
  // with an arc
  await addWeb(true);
  const a0 = await vol();
  await type('Draft angle', 2);
  const cones = await pc(() => (window.partcraft.regen.faces || []).filter((f) => /\.web:/.test(f.name) && f.type !== 'plane').map((f) => f.type));
  ok((await problem()) === '' && (await vol()) > a0 + 1 && cones.length >= 2, `two lines and an arc drafted: ${a0.toFixed(2)} → ${(await vol()).toFixed(2)}, curved faces ${cones.join(',')} ${await problem()}`);
  await shot('web-draft-arc');
  const ta = await saved();
  console.log('\n== drafted web, Exact Solids off');
  await pc(() => sessionStorage.setItem('mw1456-off', '1'));
  const errs = h.problems.length;
  await page.goto('https://getcadcraft.com/lab/partcraft', { waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); await page.waitForTimeout(2000);
  await open(ta);
  ok(/^Web: not built yet\. It needs an exact kernel/.test(await problem()) && h.problems.length === errs, `without Exact Solids the web is left out: "${await problem()}"`);
  await pc(() => sessionStorage.removeItem('mw1456-off'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const args = cliArgs();
  if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-rib');
  const h = await startHarness(args);
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
