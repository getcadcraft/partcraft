#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-drawerbox.mjs — MW.1596 (Drawer box) on https://getcadcraft.com/lab/partcraft: the acceptance steps.
 *   node tools/partcraft-test/browser-hardware-drawerbox.mjs [--step]     (--step: the STEP export and reopen part)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1596/shots'); fs.mkdirSync(OUT, { recursive: true });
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

const select = async (i) => { await pc((i) => window.partcraft.selectFeature(i), i); await settle(); };
const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? 0);
/** Shells, open edges, unnamed triangles, face types and the triangles steeper than 45 degrees above the plane (+y up). */
const look = () => pc(() => {
  const r = window.partcraft.regen, m = r.mesh, I = m.indices, P = m.positions;
  const par = Array.from({ length: P.length / 3 }, (_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const e = new Map(); let over = 0;
  for (let t = 0; t < I.length; t += 3) {
    par[find(I[t])] = find(I[t + 1]); par[find(I[t + 1])] = find(I[t + 2]);
    for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a; e.set(key, (e.get(key) || 0) + (a < b ? 1 : 1000)); }
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((q) => P[I[t + k] * 3 + q])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...n);
    if (L > 1e-4 && n[1] / L < -0.7075 && Math.min(a[1], b[1], c[1]) > 0.01) over++;
  }
  const faces = r.faces || [];
  return { shells: new Set(Array.from(I, (v) => find(v))).size, open: [...e.values()].filter((v) => v !== 1001).length, unnamed: m.triFace ? [...m.triFace].filter((t) => t < 0).length : -1,
    types: [...new Set(faces.map((f) => f.type))].sort().join(), faces: faces.length, over };
});
const face = (name) => pc((n) => { const f = (window.partcraft.regen.faces || []).find((x) => x.name && x.name.endsWith(n)); return f ? { n: f.n, o: f.o } : null; }, name);
const count = (re) => pc((s) => (window.partcraft.regen.faces || []).filter((x) => new RegExp(s).test(x.name)).length, re);
const solid = async (why, shells = 2, printed = true) => {
  const l = await look(), b = await bad();
  ok(b.length === 0 && l.shells === shells && l.open === 0 && l.types === 'cylinder,plane' && (!printed || l.over === 0), `${why}: ${l.shells} closed solids, ${l.faces} faces (${l.types})${printed ? ', nothing over 45 degrees' : ''} ${b[0] || ''}`);
};

const part = process.argv.includes('--step') ? 'step' : 'main';
try {
  await goto();
  console.log('machine: ' + (await machine(browser).catch(() => '?')));
  console.log('\n== 1: Printed hardware > Drawer box, defaults');
  await empty(); await cmd('hardware-drawerbox');
  let f = await last(); const id = f.id;
  ok(f.kind === 'drawerbox' && f.rails === 'under' && f.railW === 4 && f.pull === 'knob' && f.dbShow === 'both', 'the menu entry adds a Drawer box with its defaults');
  await solid('defaults, side by side'); await view('i'); await shot('1-both');
  const text = await panel();
  ok(/Drawer box/.test(text) && /Rails/.test(text) && /Rail width, 2 to 10/.test(text) && /Knob diameter/.test(text) && !/Cup width/.test(text) && !/hardware\.|drawerbox\./.test(text), 'Properties: words, only the chosen pull\'s rows, no bare keys');
  console.log('  facts: ' + (await note('drawer-width'))?.text);
  console.log('  print: ' + (await note('drawer-print'))?.text);
  console.log('  stop: ' + (await note('drawer-travel'))?.text);
  console.log('  front: ' + (await note('drawer-overlap'))?.text);
  if (part === 'main') {
    console.log('\n== 2: in place, rails under and on the sides, widths');
    await selectBy('inplace', 'inplace'); await solid('in place', 2, false);
    for (const rails of ['under', 'sides']) {
      await selectBy('sides', rails); await setField(id, 'railW', 4);
      for (const i of [0, 1]) {
        const a = await face(`box:rail:${i}:0`), b = await face(`drawer:groove:${i}:0`);
        const gap = a && b ? Math.abs(a.n.reduce((s, v, k) => s + v * (b.o[k] - a.o[k]), 0)) : -1;
        ok(near(gap, 0.2, 1e-4), `${rails}: rail ${i} to its groove ${gap.toFixed(4)} mm (clearance 0.2)`);
      }
      ok((await count('box:stop:')) >= 8 && (await count('drawer:notch:\\d:closed:')) >= 4 && (await count('drawer:notch:\\d:out:')) >= 4, `${rails}: the bumps and both notches are there`);
      await view('f'); await shot('2-inplace-' + rails);
    }
    await selectBy('sides', 'under');
    for (const w of [1.5, 11]) { await setField(id, 'railW', w); const b = (await bad())[0] || ''; ok(/A rail must be 2 to 10 mm wide/.test(b), `width ${w} refused: ${b}`); }
    await setField(id, 'railW', 4);
    await page.locator('[data-props] label', { hasText: 'Stop (the drawer' }).locator('input[type=checkbox]').setChecked(false); await settle();
    ok((await last()).drStop === false && (await count('stop:|notch:')) === 0, 'stop off: no bump, no notch');
    await page.locator('[data-props] label', { hasText: 'Stop (the drawer' }).locator('input[type=checkbox]').setChecked(true); await settle();
    await selectBy('inplace', 'both');
    console.log('\n== 3: fronts and pulls');
    for (const fr of ['bevel', 'frame', 'flat']) { await selectBy('bevel', fr); await solid('front ' + fr); await shot('3-front-' + fr); }
    await selectBy('bevel', 'frame');
    const d = await face('drawer:field'), o = await face('drawer:face');
    const sunk = d && o ? Math.abs(d.n.reduce((s, v, k) => s + v * (d.o[k] - o.o[k]), 0)) : -1;
    ok(near(sunk, 1, 1e-4), `the framed field is sunk ${sunk.toFixed(4)} mm (typed 1)`);
    await selectBy('bevel', 'flat');
    const xs = await pc(() => (window.partcraft.regen.faces || []).filter((x) => /drawer:edge(left|right)/.test(x.name)).map((x) => x.o[0]));
    ok(near(Math.abs(xs[0] - xs[1]), 80, 1e-3), `the front is ${Math.abs(xs[0] - xs[1]).toFixed(3)} wide on a box 80 wide: it covers both 2 mm walls (overlap 2)`);
    for (const p of ['none', 'knob', 'bar', 'bow', 'notch']) { await selectBy('notch', p); await solid('pull ' + p); await view('i'); await shot('4-pull-' + p); }
    await selectBy('notch', 'cup');
    let b = (await bad())[0] || ''; ok(/needs a front at least 5\.2 mm thick; it is 3 mm/.test(b), 'cup on the 3 mm front refused: ' + b);
    await setField(id, 'frontT', 6); await solid('pull cup, front 6 mm'); await shot('4-pull-cup');
    await selectBy('notch', 'knob'); await setField(id, 'frontT', 3);
    console.log('\n== 4: save, reload, script text');
    await selectBy('sides', 'sides'); await selectBy('bevel', 'bevel'); await selectBy('notch', 'bow');
    const v1 = await vol(), saved = await save();
    await goto(); await empty(); await open(saved, 'drawer.partcraft.json');
    f = await last();
    ok(f.kind === 'drawerbox' && f.rails === 'sides' && f.frontStyle === 'bevel' && f.pull === 'bow' && (await bad()).length === 0 && near(await vol(), v1, 0.01), `reopened after a reload, same volume, file version ${JSON.parse(saved).version}`);
    const trip = await pc(async () => { const S = await import('/assets/apps/partcraft/dev/script.js'), q = S.scriptToPart(S.partToScript(window.partcraft.part).text), z = (q.part || q).features.at(-1); return [z.kind, z.rails, z.frontStyle, z.pull].join(); });
    ok(trip === 'drawerbox,sides,bevel,bow', 'Code view text round trip: ' + trip);
  } else {
    console.log('\n== STEP out and back');
    for (const [show, shells] of (process.argv.includes('--drawer') ? [['drawer', 1]] : [['box', 1], ['drawer', 1]])) {
      await goto(); await empty(); await cmd('hardware-drawerbox'); await selectBy('inplace', show);
      await solid(show + ' only', shells);
      const l = await look();
      await pc(() => window.partcraft.exactReady?.());
      await page.click('[data-export-menu] > summary');
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-export-menu] [data-cmd="export-step"]')]);
      const step = path.join(OUT, show + '.step'); await dl.saveAs(step);
      const t = fs.readFileSync(step, 'utf8'), n = (re) => (t.match(re) || []).length;
      const faces = n(/ADVANCED_FACE\(/g), planes = n(/=\s*PLANE\(/g), cyls = n(/CYLINDRICAL_SURFACE\(/g), splines = n(/B_SPLINE_SURFACE/g);
      ok(faces > 20 && faces <= l.faces + 4 && planes > 20 && cyls >= 2 && splines === 0, `STEP ${show}: ${faces} faces (${l.faces} declared), ${planes} planes, ${cyls} cylinders, no facets`);
      await empty();
      await page.setInputFiles('input[data-file]', step);
      await page.waitForSelector('dialog.pc-dialog[open] button[data-key="exact"]', { timeout: 60000 });
      const said = (await page.locator('dialog.pc-dialog[open]').last().innerText()).replace(/\s+/g, ' ');
      ok(new RegExp('1 solid, ' + faces + ' faces').test(said), 'the Open dialog reads it: ' + said.slice(0, 90));
      await page.click('dialog.pc-dialog[open] button[data-key="exact"]');
      await page.waitForFunction(() => /exact surface/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
      const status = await pc(() => document.querySelector('[data-status]')?.textContent || '');
      ok(/each on its exact surface/.test(status) && /Left out: nothing/.test(status), 'reopened: ' + status);
      await view('i'); await shot('5-step-' + show);
    }
  }
  console.log('  console errors: ' + problems.length + (problems.length ? ' (' + problems.join(' | ').slice(0, 400) + ')' : ''));
  ok(!problems.filter((m) => !/status of 429/.test(m)).length, 'no console errors but the rate limit\'s');
} catch (e) { fail++; console.log('  FAIL threw: ' + e.stack); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
