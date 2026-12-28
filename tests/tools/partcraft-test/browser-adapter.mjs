#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-adapter.mjs — MW.1627 (Printed hardware > Adapter) on https://getcadcraft.com/lab/partcraft: the acceptance steps.
 *   node tools/partcraft-test/browser-adapter.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1627/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
// the shared lab test account may keep another language (another run sets it): this script reads English labels
await ctx.addCookies([{ name: 'cc_lang', value: 'en', url: BASE }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), print3d: 'user' }; if (p.on) delete p.on.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultNavigationTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const limited = [];   // requests the server's rate limit turned away (429), by address
page.on('response', (r) => { if (r.status() === 429) limited.push(new URL(r.url()).pathname); });
page.on('dialog', (d) => d.accept());
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const shot = async (n) => { await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const goto = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); await built(); await noRecover(); };
const noRecover = () => pc(() => { for (const b of document.querySelectorAll('button')) if (/^not now$/i.test(b.textContent.trim())) b.click(); });
const open = async (text, name) => { await pc((a) => window.partcraft.openText(a.text, a.name), { text, name }); await settle(); };
const empty = () => open(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json');
const feats = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features)));
const last = async () => (await feats()).at(-1);
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status));
const volume = () => pc(() => window.partcraft.regen.stats.volume);
const view = async (k) => { await pc((n) => window.partcraft.view.view(n), { f: 'front', t: 'top', r: 'right', b: 'back', i: 'iso' }[k]); await page.waitForTimeout(900); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const click = async (w) => { const [x, y] = await toPage(w); await page.mouse.click(x, y); await page.waitForTimeout(300); return pc(() => { const p = window.partcraft.pick; return p ? { kind: p.kind, point: p.point, normal: p.normal } : null; }); };
const cmd = async (c) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-cmd="${c}"]`); await settle(); };
const setField = async (id, k, v) => { const i = page.locator(`input[data-param-key="${id}.${k}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const selectBy = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
const note = (attr) => pc((a) => { const n = document.querySelector(`[data-props] [data-${a}]`); return n ? { ...n.dataset, text: n.textContent.trim() } : null; }, attr);
const panel = () => pc(() => document.querySelector('[data-props]').textContent.replace(/\s+/g, ' '));
const save = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.keyboard.press('Control+s')]); return fs.readFileSync(await dl.path(), 'utf8'); };

/** Shells, open edges and the Euler number (V - E + F) of the built mesh: one body open right through has 0. */
const look = () => pc(() => {
  const r = window.partcraft.regen, m = r.mesh, I = m.indices;
  const par = Array.from({ length: m.positions.length / 3 }, (_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const e = new Map(), v = new Set();
  for (let t = 0; t < I.length; t += 3) {
    par[find(I[t])] = find(I[t + 1]); par[find(I[t + 1])] = find(I[t + 2]);
    for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a; v.add(a); e.set(key, (e.get(key) || 0) + (a < b ? 1 : 1000)); }
  }
  const faces = r.faces || [];
  return { shells: new Set(Array.from(I, (x) => find(x))).size, open: [...e.values()].filter((x) => x !== 1001).length, euler: v.size - e.size + I.length / 3, faces: faces.length, types: [...new Set(faces.map((f) => f.type))].sort().join() };
});
const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? 0);
const facts = async () => { const n = await note('adapter-thin'); return n ? { a: JSON.parse(n.adapterA), b: JSON.parse(n.adapterB), thin: +n.adapterThin, vol: +n.adapterVolume, text: n.text } : null; };
const shape = async (end, v) => { await page.locator('[data-props] select', { has: page.locator('option[value="polygon"]') }).nth(end === 'A' ? 0 : 1).selectOption(v); await settle(); };
const oneBody = async (why, euler = 0) => { const l = await look(), b = await bad(); ok(b.length === 0 && l.shells === 1 && l.open === 0 && l.euler === euler, `${why}: ${l.shells} closed body, open edges ${l.open}, Euler ${l.euler}, ${l.faces} faces (${l.types}) ${b[0] || ''}`); return l; };
const gon = (d, n = 64) => n / 2 * (d / 2) ** 2 * Math.sin(2 * Math.PI / n);
const exportStep = async (name) => {
  await pc(() => window.partcraft.exactReady?.());
  await page.click('[data-export-menu] > summary');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-export-menu] [data-cmd="export-step"]')]);
  const step = path.join(OUT, name + '.step'); await dl.saveAs(step);
  const t = fs.readFileSync(step, 'utf8'), n = (re) => (t.match(re) || []).length;
  const c = { file: step, faces: n(/ADVANCED_FACE\(/g), planes: n(/=\s*PLANE\(/g), cyls: n(/CYLINDRICAL_SURFACE\(/g), cones: n(/CONICAL_SURFACE\(/g) };
  console.log(`  STEP ${name}: ${c.faces} faces, ${c.planes} planes, ${c.cyls} cylinders, ${c.cones} cones`);
  return c;
};
const reopenStep = async (c, why) => {
  await empty();
  await page.setInputFiles('input[data-file]', c.file);
  await page.waitForSelector('dialog.pc-dialog[open] button[data-key="exact"]', { timeout: 60000 });
  const said = (await page.locator('dialog.pc-dialog[open]').last().innerText()).replace(/\s+/g, ' ');
  ok(/1 solid/.test(said), why + ': the Open dialog reads it: ' + said.slice(0, 90));
  await page.click('dialog.pc-dialog[open] button[data-key="exact"]');
  await page.waitForFunction(() => /exact surface|Left out/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
  console.log('  ' + why + ' reopened: ' + await pc(() => document.querySelector('[data-status]')?.textContent || ''));
};

try {
  await goto();
  console.log('machine: ' + (await machine(browser).catch(() => '?')));
  // FROM=5 starts at section 5 (the whole run takes over ten minutes on a busy server)
  const FROM = Number(process.env.FROM || 1);
  let f, id;
  if (FROM < 5) {
  console.log('\n== 1: Printed hardware > Adapter, defaults (round 40 inside to 60 x 30 inside, height 50, wall 2, collars 10)');
  await empty(); await cmd('hardware-adapter');
  f = await last(); id = f.id;
  ok(f.kind === 'adapter' && f.adA === 'circle' && f.adADia === 40 && f.adB === 'rect' && f.adBLen === 60 && f.adBWid === 30 && f.height === 50 && f.wall === 2 && f.adACol === 10 && f.adSizes === 'inside', 'the menu entry adds an Adapter with those values');
  await oneBody('defaults, open through');
  let F = await facts();
  console.log('  facts: ' + F?.text);
  ok(F && near(F.a.dia, 40, 1e-9) && near(F.b.len, 60, 1e-9) && near(F.b.wid, 30, 1e-9) && F.thin >= 2 - 1e-6, `facts: A ${F?.a.dia}, B ${F?.b.len} x ${F?.b.wid}, thinnest ${F?.thin}`);
  ok(near(await vol(), F.vol, F.vol * 1e-4), `the card's volume ${F.vol.toFixed(2)} = the body's ${(await vol()).toFixed(2)}`);
  const text = await panel();
  ok(/Adapter/.test(text) && /A diameter/.test(text) && /B length/.test(text) && !/A length/.test(text) && !/B diameter/.test(text) && !/hardware\./.test(text), 'Properties: words, only the chosen shapes\' rows, no bare keys');
  await view('i'); await shot('1-default'); await view('t'); await shot('1-top-see-through');
  console.log('\n== 2: offset B by 15, turned 30');
  await setField(id, 'adOffX', 15); await setField(id, 'adTurn', 30);
  await oneBody('offset 15, turn 30');
  F = await facts(); ok(F && F.thin >= 2 - 1e-6, 'thinnest ' + F?.thin); await view('i'); await shot('2-offset-turn'); await view('t'); await shot('2-top');
  console.log('\n== 3: other shapes');
  for (const [a, b] of [['polygon', 'rounded'], ['rounded', 'polygon'], ['rect', 'circle']]) { await shape('A', a); await shape('B', b); await oneBody(`${a} to ${b}`); await view('i'); await shot(`3-${a}-${b}`); }
  console.log('\n== 4: two diameters 32 and 50');
  await setField(id, 'adOffX', 0); await setField(id, 'adTurn', 0); await shape('A', 'circle'); await shape('B', 'circle');
  await setField(id, 'adADia', 32); await setField(id, 'adBDia', 50);
  await oneBody('cone with collars');
  const c = Math.cos(Math.PI / 64), g = 2 / c, slope = Math.hypot(1, 9 * c / 50), k = 64 / 2 * Math.sin(2 * Math.PI / 64), fr = (r0, r1) => k * 50 / 3 * (r0 * r0 + r0 * r1 + r1 * r1);
  const hand = fr(16 + g * slope, 25 + g * slope) - fr(16, 25) + (gon(32 + 2 * g) - gon(32)) * 10 + (gon(50 + 2 * g) - gon(50)) * 10;
  const v = await vol(); ok(Math.abs(v - hand) / hand < 0.01, `volume ${v.toFixed(2)} against the hand sum ${hand.toFixed(2)} (${(100 * (v - hand) / hand).toFixed(3)} %)`);
  F = await facts(); console.log('  facts: ' + F?.text); await view('i'); await shot('4-cone');
  const st = await exportStep('cone'); ok(st.cones >= 2 && st.cyls >= 4 && st.faces < 20, 'STEP of the cone: true cones and cylinders, no facets'); await reopenStep(st, 'cone STEP');
  }
  console.log('\n== 5: STEP of the flat and the faceted case');
  for (const [name, a] of (FROM < 8 ? [['rect-rect', ['rect', 'rect']], ['round-rect', ['circle', 'rect']]] : []).filter(([n]) => n !== process.env.SKIP)) {
    await goto(); await empty(); await cmd('hardware-adapter'); await shape('A', a[0]); await shape('B', a[1]);
    await view('i'); await shot('5-' + name); const s = await exportStep(name); ok(name === 'rect-rect' ? s.planes === s.faces && s.faces <= 40 && s.cyls === 0 : s.faces > 50, `STEP ${name}: ${name === 'rect-rect' ? 'flat faces only' : 'facets'}`);
    await reopenStep(s, name + ' STEP');
  }
  if (FROM < 8) {
  console.log('\n== 6: refusals');
  await goto(); await empty(); await cmd('hardware-adapter'); f = await last();
  for (const [k, val, re] of [['adOffX', 500, /would lean 84° from upright; at most 70°/], ['wall', 21, /more than half of the smallest size/], ['height', 0, /With no height both ends must be the same shape/]]) {
    const old = (await last())[k]; await setField(f.id, k, val);
    const b = (await bad())[0] || ''; ok(re.test(b), `${k} ${val} refused: ${b}`); await shot('6-' + k); await setField(f.id, k, old);
  }
  await oneBody('back to the start');
  console.log('\n== 7: save, reload, reopen');
  await setField(f.id, 'adOffY', 6); await shape('B', 'polygon');
  const v1 = await vol(), saved = await save();
  await goto(); await empty(); await open(saved, 'adapter.partcraft.json');
  f = await last();
  ok(f.kind === 'adapter' && f.adB === 'polygon' && f.adOffY === 6 && (await bad()).length === 0 && near(await vol(), v1, 0.01), `reopened after a reload, volume ${(await vol()).toFixed(2)} = ${v1.toFixed(2)}, file version ${JSON.parse(saved).version}`);
  } else await goto();
  console.log('\n== 8: add to an existing part, then cut a hole with Extrude');
  const host = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Host');
    const sk = S.newSketch(); S.addRect(sk, [-45, -35], [45, 35]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 4 });
    return P.toJSON(part);
  });
  await open(host, 'host.partcraft.json'); const plate = await vol();
  await cmd('hardware-adapter'); f = await last();
  await selectBy('add', 'add'); f = await last();
  await oneBody('adapter added to a plate (the plate closes its lower end)', 2);
  const joined = await vol(); ok(f.op === 'add' && joined > plate + 1000, `one body, ${joined.toFixed(1)} mm3 (plate ${plate.toFixed(1)})`);
  const holed = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.readPart(P.toJSON(window.partcraft.part));
    const a = S.newSketch(); S.addCircle(a, [0, 0], 8);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20, op: 'cut', reverse: true });   // a cut runs down by itself; the plate is above
    const b = S.newSketch(); S.addCircle(b, [0, 7], 2);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 40, op: 'cut' });
    return P.toJSON(part);
  });
  await open(holed, 'holed.partcraft.json');
  const cut = await vol(), l = await look();
  ok((await bad()).length === 0 && l.shells === 1 && l.open === 0 && cut < joined - 500 && l.euler === -2, `holes cut with Extrude through the plate and one wall: ${cut.toFixed(1)} mm3, one closed body, Euler ${l.euler} ${(await bad())[0] || ''}`);
  await view('i'); await shot('8-holed');
  console.log('  console errors: ' + problems.length + (problems.length ? ' (' + problems.join(' | ').slice(0, 400) + ')' : ''));
  ok(!problems.filter((m) => !/status of 429/.test(m)).length, 'no console errors but the rate limit\'s');
} catch (e) { fail++; console.log('  FAIL threw: ' + e.stack); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
