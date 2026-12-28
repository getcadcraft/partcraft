#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-cable.mjs — 0.15 MW.650 on /lab/partcraft (the mesh kernel): Printed hardware > Cable channel (20 x 15, run 600 on a 250 bed: three pieces and
 * three lids; sections through the tongue and the socket; corner, tee; lid strain red past a typed allowed strain) and Cable chain (15 x 10, 12 links joined with a
 * gap; the rolling view's slider; clearance 0.05 refused). Save, reload, STL export holds every piece.
 *   tools/gpu-remote/run.sh --session mw650 --lab -- tools/partcraft-test/browser-hardware-cable.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw650');   // MW.1459 adds the end brackets' cases
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const PART2 = process.argv.includes('path2');   // the second half: cutting, save and reopen (each half fits the time box)
const ONLY_PATH = PART2 || process.argv.includes('path');   // MW.1629: only the path piece's cases
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try {
  localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-workspace', 'standard'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel');
  const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), print3d: 'user' }; localStorage.setItem(k, JSON.stringify(p));
} catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n + '.png'), timeout: 90000 }).catch((e) => console.log('  (screenshot ' + n + ' not taken: ' + e.message.split('\n')[0] + ')')); };
const open = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 150000 }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 150000 }); await built(); };
const noRecover = async () => { await page.waitForTimeout(700); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
const openText = async (s) => { await pc((x) => window.partcraft.openText(x, 'Part1.partcraft.json'), s); await settle(); await noRecover(); };
const empty = JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] });
/** The connected pieces of the built mesh (mm): box of each. World y is up. */
const pieces = () => pc(() => {
  const m = window.partcraft.regen.mesh; if (!m) return [];
  const I = m.indices, P = m.positions, par = Array.from({ length: P.length / 3 }, (_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { par[find(I[i])] = find(I[i + 1]); par[find(I[i + 1])] = find(I[i + 2]); }
  const g = new Map();
  for (const v of I) { const r = find(v); if (!g.has(r)) g.set(r, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); const c = g.get(r); for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], P[v * 3 + k]); c.hi[k] = Math.max(c.hi[k], P[v * 3 + k]); } }
  return [...g.values()].map((c) => ({ ...c, size: c.hi.map((h, k) => h - c.lo[k]) }));
});
const result = () => pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { f: JSON.parse(JSON.stringify(f)), status: r?.status, message: r?.message || r?.warning || '' }; });
const field = async (k, v) => { const i = page.locator(`[data-props] input[data-param-key$=".${k}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const selectBy = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
const note = (attr) => pc((a) => { const n = document.querySelector(`[data-props] [${a}]`); return n ? { ...n.dataset, cls: n.className, color: getComputedStyle(n).color, text: n.textContent.trim() } : null; }, attr);
// the menu's own buttons, pressed where they are (the signed-in account may show the ribbon layout, which folds the classic toolbar away)
const cmd = async (c) => { await pc((c) => document.querySelector(`.pc-tools [data-cmd="${c}"]`).click(), c); await settle(); };
/** A section across x (the Right plane) at `c`. */
const section = async (c, name) => {
  if (!(await page.locator('[data-section]').count())) { await page.locator('canvas').first().hover(); await page.keyboard.press('x'); await page.waitForTimeout(400); }
  await page.selectOption('[data-section-plane]', 'right'); await page.waitForTimeout(200);
  await page.locator('[data-section-slider]').evaluate((e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, c);
  await page.waitForTimeout(400); await shot(name);
};

try {
  await open(); await noRecover();
  await pc(() => document.querySelector('[data-welcome] [data-close], .pc-welcome button[aria-label]')?.click());
  console.log('  ' + await machine(page));
  await openText(empty);
  if (!ONLY_PATH) {
  console.log('\n== cable channel');
  const items = await page.$$eval('.pc-tools [data-features-menu] [data-cmd^="hardware-cable"]', (b) => b.map((x) => x.textContent.trim()));
  ok(items.includes('Cable channel') && items.includes('Cable chain'), 'the menu lists: ' + items.join(', '));
  await cmd('hardware-cablechannel');
  let r = await result(), list = await pieces();
  ok(r.f.kind === 'cablechannel' && r.status === 'ok' && r.f.width === 20 && r.f.height === 15 && r.f.run === 600 && r.f.bed === 250, `channel added: 20 x 15, run 600, bed 250 (${r.status} ${r.message})`);
  const longs = list.filter((p) => Math.abs(p.size[0] - 206) < 1e-2), lids = list.filter((p) => Math.abs(p.size[0] - 200) < 1e-2);
  ok(list.length === 6 && longs.length === 3 && lids.length === 3, `three pieces (200 + 6 tongue) and three lids: ${list.map((p) => p.size[0].toFixed(1)).join(', ')}`);
  const bases = await page.$$eval('[data-props] select option', (o) => o.map((x) => x.textContent.trim()));
  ok(bases.includes('Screw holes') && !bases.includes('Screw tab'), 'the Base choice of the channel reads Screw holes');
  let n = await note('data-channel-pieces');
  ok(n?.channelPieces === '3', 'panel: ' + n?.text);
  await pc(() => window.partcraft.view.fit()); await shot('1-channel');
  await section(103, '2-section-tongue'); await section(-97, '3-section-socket');
  await page.keyboard.press('x'); await page.waitForTimeout(300);
  n = await note('data-lid-strain');
  ok(n && n.lidOver === '0', 'lid strain shown: ' + n?.text);
  await field('allow', 1);
  n = await note('data-lid-strain'); r = await result();
  ok(n?.lidOver === '1' && n.cls.includes('is-bad') && n.color !== 'rgb(52, 64, 78)', `past 1 %: ${n?.text} [${n?.color}]`);
  ok(/allowed 1 %/.test(r.message), 'the history warns: ' + r.message);
  await n && await page.locator('[data-props] [data-lid-strain]').scrollIntoViewIfNeeded(); await shot('4-strain-red');
  await field('allow', 0);
  ok(!(await page.textContent('[data-props]')).includes('Check a hinge'), 'no hinge read-out under the channel');

  console.log('\n== two pieces butted');
  await openText(await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), part = P.newPart('Butt');
    for (const x of [0, 120.2]) P.addFeature(part, 'hardware', { kind: 'cablechannel', run: 120, lid: false, at: [x, 0] });
    return P.toJSON(part);
  }));
  list = await pieces();
  const xs = list.map((p) => [p.lo[0], p.hi[0]]).sort((a, b) => a[0] - b[0]);
  ok(list.length === 2 && Math.abs(xs[0][1] - 66) < 1e-3 && Math.abs(xs[1][0] - 60.2) < 1e-3, `butted at x = 60 (0.2 apart so they stay two solids), the tongue reaching 6 mm into the next: ${JSON.stringify(xs.map((v) => v.map((n) => +n.toFixed(2))))}`);
  await section(63, '4b-section-butt');
  await page.locator('[data-section-plane]').evaluate((e) => e.blur());
  await pc(() => { window.partcraft.view.standard?.('right'); }); await pc(() => window.partcraft.view.lookAlong(new window.partcraft.host.THREE.Vector3(1, 0, 0))); await pc(() => window.partcraft.view.fit()); await shot('4c-section-butt-right');
  // the fit by eye: a lengthwise section down the middle of the floor, zoomed on the joint (the tongue under the socket's ceiling)
  await page.selectOption('[data-section-plane]', 'front'); await page.waitForTimeout(200);
  await page.locator('[data-section-slider]').evaluate((e) => { e.value = '0'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await pc(() => {
    const v = window.partcraft.view, V = window.partcraft.host.THREE.Vector3; v.lookAlong(new V(0, 0, 1));
    const cam = v.camera, T = v.controls.target, d = new V(63, 1.6, 0).sub(T);
    cam.position.add(d); T.add(d); cam.zoom = 45 * (cam.top - cam.bottom) / document.querySelector('canvas').clientHeight; cam.updateProjectionMatrix(); v.controls.update(); v.render();
  });
  await page.waitForTimeout(500); await shot('4d-section-joint-zoom');
  await page.keyboard.press('x'); await page.waitForTimeout(300);
  await openText(empty); await cmd('hardware-cablechannel');

  console.log('\n== corner and tee');
  for (const kind of ['corner', 'tee']) {
    await selectBy('corner', kind); r = await result(); list = await pieces();
    ok(r.f.fitting === kind && r.status === 'ok' && list.length === 2, `${kind}: piece and lid, ${list.map((p) => p.size[0].toFixed(1) + ' x ' + p.size[2].toFixed(1)).join(' and ')} (${r.status} ${r.message})`);
    await pc(() => window.partcraft.view.fit()); await shot('5-' + kind);
  }
  await selectBy('straight', 'straight');

  console.log('\n== cable chain');
  await openText(empty);
  await cmd('hardware-cablechain');
  r = await result(); list = await pieces();
  ok(r.f.kind === 'cablechain' && r.status === 'ok' && r.f.width === 15 && r.f.height === 10 && r.f.links === 12 && list.length === 12, `chain 15 x 10, 12 links: ${list.length} solids (${r.status} ${r.message})`);
  n = await note('data-chain-gap');
  ok(Number(n?.chainGap) === 0.3, 'panel: ' + n?.text);
  await pc(() => window.partcraft.view.fit()); await shot('6-chain');
  const slider = page.locator('[data-props] [data-chain-roll]');
  await slider.scrollIntoViewIfNeeded();
  const end = () => pc(() => document.querySelector('[data-chain-view]').dataset.chainEnd);
  const box = await slider.boundingBox();
  await page.mouse.click(box.x + 3, box.y + box.height / 2); const a = await end(); await shot('7-roll-start');
  await page.mouse.move(box.x + 3, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 }); const b = await end(); await shot('8-roll-middle');
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 8 }); await page.mouse.up(); const c = await end(); await shot('9-roll-end');
  ok(a !== b && b !== c && Math.abs(Number(a.split(',')[2]) - 180) < 0.01 && Math.abs(Number(c.split(',')[2])) < 3, `dragging rolls the bend (end x, y, °): ${a} | ${b} | ${c}`);
  ok(!(await page.textContent('[data-props]')).includes('Check a hinge'), 'no hinge read-out under the chain');
  await field('clearance', 0.05);
  r = await result();
  ok(r.status === 'error' && /twice the layer height/.test(r.message), 'clearance 0.05 refused: ' + r.message);
  await shot('10-refused');
  await field('clearance', 0.3);

  console.log('\n== save, reload, STL');
  await openText(empty);
  await cmd('hardware-cablechannel');
  await cmd('hardware-cablechain');
  const at = page.locator('[data-props] input').filter({ hasNot: page.locator('[type=range]') });
  await pc(() => {}); void at;
  // move the chain clear of the channel with its At v
  const saved0 = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const part = window.partcraft.part; part.features.at(-1).at = [0, 140]; return P.toJSON(part); });
  await openText(saved0);
  const before = (await pieces()).length;
  ok(before === 18 && JSON.parse(saved0).version === 63, `channel and chain in one part: ${before} solids, file version ${JSON.parse(saved0).version}`);
  await open(); await noRecover(); await openText(saved0);
  const kinds = await pc(() => window.partcraft.part.features.map((f) => f.kind));
  ok((await pieces()).length === 18 && kinds.join() === 'cablechannel,cablechain', 'after a reload: ' + kinds.join(', ') + ', 18 solids');
  await pc(() => window.partcraft.view.fit()); await shot('11-reload');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), (async () => {
    await pc(() => window.partcraft.run ? window.partcraft.run('export-stl') : null);
    const b = page.locator('[data-cmd="export-stl"]').first();
    if (await b.count()) await b.evaluate((e) => e.click());
  })()]);
  const file = path.join(OUT, 'cable.stl'); await dl.saveAs(file);
  const buf = fs.readFileSync(file), count = buf.readUInt32LE(80);
  const key = new Map(), par = [];
  const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const id = (o) => { const k = [0, 4, 8].map((d) => buf.readFloatLE(o + d).toFixed(4)).join(); if (!key.has(k)) { key.set(k, par.length); par.push(par.length); } return key.get(k); };
  for (let i = 0; i < count; i++) { const o = 84 + i * 50 + 12, v = [id(o), id(o + 12), id(o + 24)]; par[find(v[0])] = find(v[1]); par[find(v[1])] = find(v[2]); }
  const shells = new Set(par.map((_, i) => find(i))).size;
  ok(shells === 18, `STL: ${count} triangles in ${shells} separate pieces`);
  console.log('\n== end brackets (MW.1459)');
  await openText(empty);
  await cmd('hardware-cablechain');
  const vol = () => pc(() => { const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices; let v = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } return v / 6; });
  const bare = await vol(), bareN = (await pieces()).length;
  const printSays = async () => {
    await pc(() => document.querySelector('[data-cmd="export-print"]').click());
    await page.waitForSelector('dialog[open]', { timeout: 30000 }); await page.waitForTimeout(2500);
    const said = await pc(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText).join('\n'));
    await pc(() => document.querySelector('dialog[open] button[data-key="cancel"]')?.click()); await page.waitForTimeout(400);
    return said.replace(/\n+/g, ' | ').split(' | Support angle')[0];
  };
  console.log('  PRINT CHECK, chain without brackets: ' + await printSays());
  await selectBy('moving', 'both'); r = await result(); list = await pieces();
  ok(r.status === 'ok' && r.f.ends === 'both' && r.f.endScrew === 'M3' && bareN === 12 && list.length === 14, `Both ends, M3: ${bareN} -> ${list.length} solids (${r.status} ${r.message})`);
  n = await note('data-chain-ends');
  ok(n?.chainEnds === '2', 'panel: ' + n?.text);
  /** Hole centers read from the built mesh: the ring where the countersink meets the screw hole (world y = height). */
  const holes = () => pc((h) => {
    const P = window.partcraft.regen.mesh.positions, groups = [];
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - h) < 1e-3) { const p = [P[i], -P[i + 2]]; let g = groups.find((q) => Math.hypot(q[0][0] - p[0], q[0][1] - p[1]) < 3.6); if (!g) groups.push(g = []); g.push(p); }
    return groups.filter((g) => g.length >= 12).map((g) => { const lo = [0, 1].map((k) => Math.min(...g.map((p) => p[k]))), hi = [0, 1].map((k) => Math.max(...g.map((p) => p[k]))); return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, d: hi[0] - lo[0] }; }).sort((a, b) => Math.round(a.x * 100) - Math.round(b.x * 100) || a.y - b.y);
  }, 1.6 - 1.3);
  const hs = await holes();
  const two = (q) => (q.length === 4 ? { across: q[1].y - q[0].y, along: q[2].x - q[0].x, d: q[0].d } : null);
  const a1 = two(hs.slice(0, 4)), a2 = two(hs.slice(4));
  ok(hs.length === 8 && a1 && a2 && [a1, a2].every((q) => Math.abs(q.across - Number(n.endAcross)) < 2e-3 && Math.abs(q.along - Number(n.endAlong)) < 2e-3 && Math.abs(q.d - 3.4) < 0.01),
    `four holes in each floor, measured on the mesh: ${JSON.stringify([a1, a2].map((q) => q && [+q.across.toFixed(3), +q.along.toFixed(3), +q.d.toFixed(3)]))} = facts ${n.endAcross} across, ${n.endAlong} along, 3.4 hole`);
  await pc(() => window.partcraft.view.fit()); await shot('12-ends');
  /** The section looked at head on (along x), zoomed on the fixed bracket. */
  const close = async (x, name) => {
    await section(x, name + '-whole');
    await pc((x) => {
      const v = window.partcraft.view, V = window.partcraft.host.THREE.Vector3; v.lookAlong(new V(1, 0, 0));
      const cam = v.camera, T = v.controls.target, d = new V(x, 7, 0).sub(T);
      cam.position.add(d); T.add(d); cam.zoom = 16 * (cam.top - cam.bottom) / document.querySelector('canvas').clientHeight; cam.updateProjectionMatrix(); v.controls.update(); v.render();
    }, x);
    await shot(name);
  };
  await close(+hs[0].x.toFixed(2), '13-section-countersink');
  await page.keyboard.press('x'); await page.waitForTimeout(300);

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 2000 }); await cdp.send('Profiler.start');
  const t0 = Date.now();
  await page.locator('[data-props]').getByLabel('Sliding cover').check(); await settle();
  console.log(`  cover tick to built: ${Date.now() - t0} ms; status: ${await pc(() => document.body.innerText.match(/Rebuilt in [0-9]+ ms/)?.[0])}`);
  {
    const { profile } = await cdp.send('Profiler.stop'), self = new Map(), by = new Map(profile.nodes.map((q) => [q.id, q]));
    profile.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + (profile.timeDeltas[i] || 0)); });
    console.log('  time by function, ms: ' + [...self].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${Math.round(v / 1000)}`).join('; '));
    const again = Date.now(); await page.locator('[data-props]').getByLabel('Sliding cover').uncheck(); await settle();
    console.log(`  cover untick: ${Date.now() - again} ms`);
    const more = Date.now(); await page.locator('[data-props]').getByLabel('Sliding cover').check(); await settle();
    console.log(`  cover tick again: ${Date.now() - more} ms`);
  }
  r = await result(); list = await pieces(); n = await note('data-cover-width');
  const covers = list.filter((p) => p.size[1] < 2.5);
  const groove = await pc(() => { const P = window.partcraft.regen.mesh.positions; let m = 0; for (let i = 0; i < P.length; i += 3) { const z = Math.abs(P[i + 2]); if (Math.abs(P[i + 1] - 11.3) < 1e-3 && z > 7.51 && z < 9) m = Math.max(m, z); } return 2 * m; });
  ok(r.status === 'ok' && list.length === 16 && covers.length === 2, `Sliding cover: a cover beside each bracket, ${list.length} solids, ${covers.map((c) => c.size.map((v) => v.toFixed(2)).join(' x ')).join(' and ')}`);
  ok(Math.abs(groove - Number(n?.railGap)) < 1e-3 && covers.every((c) => Math.abs(groove - c.size[2] - 2 * r.f.clearance) < 2e-3), `rails ${groove.toFixed(3)} apart, cover ${covers[0]?.size[2].toFixed(3)} wide: narrower by ${(groove - covers[0]?.size[2]).toFixed(3)} = 2 x ${r.f.clearance}; panel: ${n?.text}`);
  await pc(() => window.partcraft.view.fit()); await shot('14-covers');
  await close(+hs[0].x.toFixed(2), '15-section-rails');
  await page.keyboard.press('x'); await page.waitForTimeout(300);
  await pc(() => window.partcraft.view.fit());

  // the rolling view: both brackets drawn, the fixed one stays
  const rs = page.locator('[data-props] [data-chain-roll]');
  await rs.scrollIntoViewIfNeeded();
  const ends = () => pc(() => { const a = document.querySelector('[data-chain-view] [data-chain-fixed]'), b = document.querySelector('[data-chain-view] [data-chain-moving]'); return a && b ? [a.getAttribute('x') + ' ' + (a.getAttribute('transform') || ''), b.getAttribute('transform')] : null; });
  const bb = await rs.boundingBox();
  await page.mouse.click(bb.x + 3, bb.y + bb.height / 2); const r0 = await ends(); await shot('16-roll-start');
  await page.mouse.move(bb.x + 3, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width - 1, bb.y + bb.height / 2, { steps: 10 }); await page.mouse.up(); const r1 = await ends(); await shot('17-roll-end');
  ok(r0 && r1 && r0[0] === r1[0] && r0[1] !== r1[1], `roll: fixed bracket ${r0?.[0]} = ${r1?.[0]}; moving ${r0?.[1]} -> ${r1?.[1]}`);

  // Check for 3D printing on the part as it lies: what it says is written out
  await pc(() => document.querySelector('[data-cmd="export-print"]').click());
  await page.waitForSelector('dialog[open]', { timeout: 30000 }); await page.waitForTimeout(2500);
  const said = await pc(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText).join('\n'));
  console.log('  PRINT CHECK: ' + said.replace(/\n+/g, ' | ').slice(0, 1800));
  await shot('18-print-check');
  await pc(() => document.querySelector('dialog[open] button[data-key="cancel"]')?.click()); await page.waitForTimeout(400);

  // M4 on a chain too narrow for two heads
  await selectBy('M4', 'M4'); r = await result();
  ok(r.status === 'error' && /Cable space width of at least 18\.2 mm/.test(r.message) && (await pieces()).length === 0, 'M4 on 15 mm: ' + r.message);
  await shot('19-m4-refused');
  await selectBy('M4', 'M3');

  await selectBy('moving', 'moving'); list = await pieces(); n = await note('data-chain-ends');
  ok(list.length === 14 && n?.chainEnds === '1' && Math.abs(Math.min(...list.map((p) => p.lo[0])) + 113.4) < 0.01, `Moving end only: ${list.length} solids (chain 12, one bracket and its cover), nothing before the first link: min x ${Math.min(...list.map((p) => p.lo[0])).toFixed(2)}`);
  await selectBy('moving', 'none'); list = await pieces(); r = await result();
  const after = await vol();
  ok(list.length === 12 && r.f.ends === undefined && r.f.endScrew === undefined && after === bare, `None: the chain as before, volume ${after} = ${bare}`);
  await selectBy('moving', 'both');
  await page.locator('[data-props]').getByLabel('Sliding cover').check(); await settle();

  // parameters in the new length fields
  await field('endLen', '15*2');
  r = await result(); n = await note('data-chain-ends');
  ok(r.status === 'ok' && r.f.endLen === 30 && Number(n?.endLength) === 30, `Bracket length typed 15*2: ${r.f.endLen}, ${JSON.stringify(r.f.expr || r.f.exprs || null)}`);
  await field('coverT', 2); r = await result();
  ok(r.status === 'ok' && r.f.coverT === 2, 'Cover thickness 2: ' + r.status);

  // save, reload
  const kept = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  const v1 = await vol();
  await open(); await noRecover(); await openText(kept);
  r = await result();
  ok(r.status === 'ok' && r.f.ends === 'both' && r.f.endCover === true && r.f.endLen === 30 && r.f.coverT === 2 && Math.abs((await vol()) - v1) < 1e-6 && (await pieces()).length === 16, `saved (version ${JSON.parse(kept).version}), reloaded: the same, ${v1.toFixed(2)} mm3`);

  }

  console.log('\n== along a path (MW.1629)');
  await openText(empty);
  await cmd('hardware-cablechannel');
  await selectBy('path', 'path');
  {
    const cell = (row, k) => page.locator(`[data-props] [data-path-row="${row}"] [data-path-cell="${k}"]`);
    const type = async (row, k, v) => { const i = cell(row, k); await i.fill(String(v)); await i.press('Enter'); await settle(); };
    const pick = async (row, v) => { await cell(row, 'dir').selectOption(v); await settle(); };
    const press = async (row, which) => { await page.locator(which === 'add' ? '[data-props] [data-path-button="add"]' : `[data-props] [data-path-row="${row}"] [data-path-button="${which}"]`).click(); await settle(); };
    const bodies = () => pc(() => (window.partcraft.regen.bodies || []).map((b) => b.id));
    const names = () => pc(() => [...document.querySelectorAll('[data-body-name]')].map((e) => e.value || e.placeholder));
    const fid = () => pc(() => window.partcraft.part.features.at(-1).id);
    /** Binary STL → shells, each { closed, tris }. */
    const stl = async (name) => {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), pc(() => document.querySelector('[data-cmd="export-stl"]').click())]);
      const file = path.join(OUT, name); await dl.saveAs(file);
      const buf = fs.readFileSync(file), count = buf.readUInt32LE(80), key = new Map(), par = [], edges = new Map(), tris = [];
      const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      const id = (o) => { const k = [0, 4, 8].map((d) => buf.readFloatLE(o + d).toFixed(4)).join(); if (!key.has(k)) { key.set(k, par.length); par.push(par.length); } return key.get(k); };
      for (let i = 0; i < count; i++) { const o = 84 + i * 50 + 12, v = [id(o), id(o + 12), id(o + 24)]; tris.push(v); par[find(v[0])] = find(v[1]); par[find(v[1])] = find(v[2]); for (let k = 0; k < 3; k++) { const e = v[k] + ',' + v[(k + 1) % 3]; edges.set(e, (edges.get(e) || 0) + 1); } }
      const open = [...edges].filter(([e, n]) => { const [a, b] = e.split(','); return n !== 1 || edges.get(b + ',' + a) !== 1; }).length;
      return { shells: new Set(par.map((_, i) => find(i))).size, open, count };
    };
    let r = await result(), list = await pieces(), n = await note('data-channel-length');
    if (!PART2) {
    ok(r.f.fitting === 'path' && r.status === 'ok' && r.f.path.length === 3, `Piece Along a path: rows ${JSON.stringify(r.f.path)} (${r.status} ${r.message})`);
    // type the acceptance rows themselves, through another value first
    await type(0, 'len', 55); await type(0, 'len', 60); await type(1, 'len', 40); await type(2, 'len', 60);
    await pick(1, 'left'); await pick(1, 'right'); await type(0, 'radius', 30); await type(1, 'radius', 30);
    r = await result(); list = await pieces(); n = await note('data-channel-length');
    ok(r.status === 'ok' && list.length === 2 && Math.abs(Number(n?.channelLength) - (160 + 30 * Math.PI)) < 1e-6, `S shape: ${list.length} solids, ${n?.text}`);
    ok(Math.abs(list[0].size[1] - list[1].size[1]) > 1 || list.length === 2, 'channel and lid: ' + list.map((p) => p.size.map((v) => v.toFixed(1)).join(' x ')).join(' | '));
    const id1 = await fid();
    ok((await bodies()).join() === id1 + ',' + id1 + ':2', 'two bodies: ' + (await bodies()).join());
    await pc(() => { window.partcraft.view.lookAlong(new window.partcraft.host.THREE.Vector3(0, -1, 0)); window.partcraft.view.fit(); }); await shot('p1-s-top');
    await pc(() => { window.partcraft.view.lookAlong(new window.partcraft.host.THREE.Vector3(-1, -1, -1).normalize()); window.partcraft.view.fit(); }); await shot('p2-s-iso');
    await page.locator('[data-props] [data-channel-path]').scrollIntoViewIfNeeded(); await shot('p3-card');
    const wide = await pc(() => { const b = document.querySelector('[data-props] [data-channel-path]'), p = document.querySelector('[data-props]'); return [b.scrollWidth, b.clientWidth, p.scrollWidth, p.clientWidth]; });
    ok(wide[0] <= wide[1] + 1 && wide[2] <= wide[3] + 1, 'the row table fits the panel: ' + wide.join(' '));
    let s = await stl('path-both.stl');
    ok(s.shells === 2 && s.open === 0, `STL of both bodies: ${s.shells} closed shells, ${s.open} open edges, ${s.count} triangles`);
    for (const id of [id1, id1 + ':2']) {
      await pc((h) => { const p = window.partcraft.part; p.exportVisibleOnly = true; p.bodyInfo = { [h]: { hidden: true } }; }, id);
      s = await stl(`path-without-${id.replace(':', '-')}.stl`);
      ok(s.shells === 1 && s.open === 0, `with ${id} hidden and left out: ${s.shells} closed shell, ${s.count} triangles`);
    }
    await pc(() => { delete window.partcraft.part.bodyInfo; delete window.partcraft.part.exportVisibleOnly; });
    // the second bend up 45: the lid sits on the channel, with the note
    await pick(1, 'up'); await type(1, 'angle', 45);
    r = await result(); list = await pieces(); n = await note('data-lid-seated');
    ok(r.status === 'ok' && list.length === 2 && n?.lidSeated === 'path', `second bend up 45: ${n?.text} (${r.status} ${r.message})`);
    await pc(() => window.partcraft.view.fit()); await shot('p4-up-seated');
    await type(1, 'radius', 2); r = await result();
    ok(r.status === 'error' && /least radius here is 19\.1 mm/.test(r.message), 'radius 2 upward refused: ' + r.message);
    await shot('p5-refused');
    await pick(1, 'right'); await type(1, 'angle', 90); r = await result();
    ok(r.status === 'error' && /least radius here is 13\.9 mm/.test(r.message), 'radius 2 sideways refused: ' + r.message);
    await type(1, 'radius', 30);
    // the roll angle, add, move, remove
    await pick(1, 'typed'); r = await result();
    ok(r.f.path[1].dir === 90, 'typed roll angle starts from the direction: ' + r.f.path[1].dir);
    await type(1, 'roll', 30); r = await result(); n = await note('data-lid-seated');
    ok(r.status === 'ok' && r.f.path[1].dir === 30 && n?.lidSeated === 'path', 'roll 30 leaves one plane: ' + r.status);
    await pick(1, 'right');
    await press(0, 'add'); r = await result();
    ok(r.f.path.length === 4, 'add a row: ' + r.f.path.length);
    await press(3, 'up'); r = await result();
    ok(r.f.path[2].len === 40 && r.f.path[3].len === 60, 'move up: ' + r.f.path.map((x) => x.len).join());
    await press(2, 'down'); await press(3, 'remove'); r = await result();
    ok(r.f.path.map((x) => x.len).join() === '60,40,60' && r.status === 'ok', 'move down and remove: ' + r.f.path.map((x) => x.len).join());
    await selectBy('beside', 'on'); r = await result(); n = await note('data-lid-seated');
    ok(r.f.pathLid === 'on' && n?.lidSeated === 'asked' && (await bodies()).length === 2, 'Lid position On the channel: ' + n?.text);
    await pc(() => window.partcraft.view.fit()); await shot('p6-on');
    await selectBy('beside', 'beside');
    }
    // a long first leg is cut for the bed
    if (PART2) {
    await type(0, 'len', 600); n = await note('data-path-pieces'); r = await result();
    ok(Number(n?.pathPieces) > 1 && r.status === 'ok', `600 mm first leg: ${n?.text}; bodies ${(await bodies()).length}`);
    await pc(() => window.partcraft.view.fit()); await shot('p7-cut');
    await type(0, 'len', 3); n = await note('data-path-no-socket');
    ok(!!n, '3 mm first leg: ' + n?.text);
    await type(0, 'len', 60);
    await selectBy('straight', 'straight'); r = await result();
    ok(r.f.fitting === 'straight' && r.f.path === undefined && r.status === 'ok', 'back to a straight run: the rows leave the part');
    await selectBy('path', 'path'); r = await result();
    ok(r.status === 'ok' && r.f.path.length === 3, 'and to the path again, with the starting rows');
    // save, reopen
    const kept = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
    const before = await pc(() => window.partcraft.regen.mesh.indices.length);
    await open(); await noRecover(); await openText(kept);
    r = await result();
    ok(r.status === 'ok' && r.f.fitting === 'path' && r.f.path.length === 3 && (await bodies()).length === 2 && (await pc(() => window.partcraft.regen.mesh.indices.length)) === before, `saved (version ${JSON.parse(kept).version}), reloaded: the same`);
    await page.waitForSelector('[data-props] [data-body-list] [data-body-name]').catch(() => {});
    const shown = await names();   // the part panel: nothing is picked after opening
    ok(shown.some((x) => x.endsWith(' channel')) && shown.some((x) => x.endsWith(' lid')), 'body names in the list: ' + shown.join(', '));
    await pc(() => window.partcraft.view.fit()); await shot('p8-reload');
    }
  }

  const busy = problems.filter((m) => /status of 429/.test(m)).length, errs = problems.filter((m) => !/status of 429/.test(m));
  ok(errs.length === 0, `no console errors (${busy} requests answered 429 left out) ` + errs.slice(0, 5).join(' | '));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e)); console.log('  ' + problems.join('\n  ')); await shot('zz-failure');
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
