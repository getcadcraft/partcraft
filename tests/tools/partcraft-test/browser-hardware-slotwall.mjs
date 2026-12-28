#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-slotwall.mjs — MW.1389 (slot back and wall peg) on https://getcadcraft.com/lab/partcraft: the acceptance steps.
 *   tools/gpu-remote/run.sh --session mw1389 --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-hardware-slotwall.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1389/shots'); fs.mkdirSync(OUT, { recursive: true });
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
/** A block w x h x d drawn on the front plane (x, y), extruded toward +z; `pocket`: a pocket 2 mm in from each side, leaving that floor. */
const block = async (w, h, d, floor = 0) => {
  const text = await pc(async ({ w, h, d, floor }) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Block');
    const sk = (plane, a, b) => { const s = S.newSketch(); S.addRect(s, a, b); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
    const ex = P.addFeature(part, 'extrude', { sketch: sk({ kind: 'base', name: 'front' }, [0, 0], [w, h]).id, depth: d });
    if (floor) P.addFeature(part, 'extrude', { sketch: sk({ kind: 'face', feature: ex.id, face: 'end' }, [2, 2], [w - 2, h - 2]).id, depth: d - floor, op: 'cut' });
    return P.toJSON(part);
  }, { w, h, d, floor });
  await empty(); await open(text, 'Block.partcraft.json');
};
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
/** Connected pieces of a triangle soup (binary STL bytes). */
const stlShells = () => pc(async () => {
  const E = await import('/assets/apps/partcraft/dev/export.js'), buf = E.stlBinary(window.partcraft.regen.mesh, 'x');
  const dv = new DataView(buf.buffer ?? buf, buf.byteOffset ?? 0), n = dv.getUint32(80, true), par = new Map();
  const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
  for (let t = 0; t < n; t++) {
    const ks = [0, 1, 2].map((v) => [0, 1, 2].map((c) => dv.getFloat32(84 + t * 50 + 12 + v * 12 + c * 4, true).toFixed(4)).join());
    for (const k of ks) if (!par.has(k)) par.set(k, k);
    par.set(find(ks[0]), find(ks[1])); par.set(find(ks[1]), find(ks[2]));
  }
  return { triangles: n, shells: new Set([...par.keys()].map(find)).size };
});
const save = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.keyboard.press('Control+s')]); return fs.readFileSync(await dl.path(), 'utf8'); };


const hwOf = async (kind) => (await feats()).find((x) => x.kind === kind);
/** The closed loops where the slots open on the face z = 6 (mesh boundary rings of the face at that height, inside the plate). */
const slotLoops = (z) => pc((z) => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, key = (i) => [0, 1, 2].map((k) => P[i * 3 + k].toFixed(3)).join();
  const onZ = (i) => Math.abs(P[i * 3 + 2] - z) < 1e-3, edges = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]]; if (!v.every(onZ)) continue;
    for (let e = 0; e < 3; e++) { const a = key(v[e]), b = key(v[(e + 1) % 3]); if (edges.has(b + '|' + a)) edges.delete(b + '|' + a); else edges.set(a + '|' + b, [a, b]); }
  }
  const next = new Map([...edges.values()].map(([a, b]) => [a, b])), seen = new Set(), loops = [];
  for (const s of next.keys()) { if (seen.has(s)) continue; const pts = []; let c = s; while (c && !seen.has(c)) { seen.add(c); pts.push(c.split(',').map(Number)); c = next.get(c); }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 > 90) continue;   // the plate's own outline
    const width = (y) => { const q = pts.filter((p) => Math.abs(p[1] - y) < 0.6); return Math.max(...q.map((p) => p[0])) - Math.min(...q.map((p) => p[0])); };
    const at = (lo) => { const q = pts.filter((p) => (lo ? p[1] < y0 + (x1 - x0) / 2 + 0.01 : p[1] > y1 - 4)); return Math.max(...q.map((p) => p[0])) - Math.min(...q.map((p) => p[0])); };
    loops.push({ cx: (x0 + x1) / 2, y0, y1, lower: at(true), upper: at(false) });
  }
  return loops.sort((a, b) => a.y0 - b.y0 || a.cx - b.cx);
}, z);
const say = (l) => l.map((q) => `(${q.cx.toFixed(2)}, ${q.y0.toFixed(2)}..${q.y1.toFixed(2)}) below ${q.lower.toFixed(2)} above ${q.upper.toFixed(2)}`).join(' | ');
/** Views > Measure on the bar of three pegs (alone, on the front plane: the pegs stand toward +z): two snapped vertices across the head (seen from the front) and across the neck (seen from the top). */
const measureSteps = async () => {
  const card = () => pc(() => document.querySelector('[data-measure]')?.textContent.replace(/\s+/g, ' ') || '');
  const figure = () => pc(() => [...document.querySelectorAll('[data-measure] dt')].map((t) => t.textContent + ' = ' + t.nextElementSibling?.textContent).join('; ') + ' | ' + (document.querySelector('[data-measure-figure]')?.textContent || ''));
  // one click on a rim: the Measure card reads the circle's diameter
  const rim = async (what, v, w, want) => {
    await view(v); await click(w); await page.waitForTimeout(900);
    const text = await figure();
    console.log(`  measure ${what}: ${text}`);
    ok(new RegExp(`Diameter = ${want}(\\.0+)? mm`).test(text), `Measure reads the ${what} diameter ${want} mm`);
    await shot('2-measure-' + what);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  };
  await page.click('[data-views-menu] summary'); await page.click('[data-views-menu] [data-cmd="view-measure"]'); await page.waitForTimeout(500);
  await rim('head', 'f', [0, 5, 7.6], 10);
  await rim('neck', 't', [1.8, 2.4, 3], 6);
  await pc(() => document.querySelector('[data-measure-close]')?.click());
};

try {
  await goto();
  if (process.argv.includes('--measure')) {
    const text = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const part = P.newPart('Pegs'); P.addFeature(part, 'hardware', { kind: 'wallpeg', count: 3, strip: true, plane: { kind: 'base', name: 'front' } }); return P.toJSON(part); });
    await empty(); await open(text, 'pegs.partcraft.json');
    await measureSteps();
  } else {
  console.log('\n== 1: six slots in a 100 x 80 x 6 plate');
  await block(100, 80, 6);
  const V0 = await volume();
  await view('f');
  const pick = await click([50, 40, 6]);
  ok(pick?.kind === 'face', 'clicked the plate face at ' + JSON.stringify(pick?.point?.map((v) => +v.toFixed(2))));
  await page.click('.pc-tools [data-features-menu] summary');
  const items = await page.$$eval('.pc-tools [data-features-menu] [data-cmd^="hardware-"]', (b) => b.map((x) => x.textContent.trim()));
  ok(items.includes('Slot back') && items.includes('Wall peg'), 'the menu lists Slot back and Wall peg');
  await pc(() => { document.querySelector('.pc-tools [data-features-menu]').open = false; });
  await cmd('hardware-slotback');
  let f = await last();
  ok(f.kind === 'slotback' && f.op === 'cut', 'Slot back added (cut)');
  const sid = f.id;
  await setField(sid, 'columns', 3); await setField(sid, 'rows', 2);
  ok((await bad()).length === 0, '3 columns, 2 rows build: ' + (await bad()).join(' '));
  let L = await slotLoops(6);
  console.log('  slots: ' + say(L));
  ok(L.length === 6 && near(L[1].cx - L[0].cx, 25, 0.01) && near(L[2].cx - L[1].cx, 25, 0.01) && near(L[3].y0 - L[0].y0, 25, 0.01), 'six slots, 25 mm apart both ways');
  ok(L.every((q) => near(q.lower, 10.4, 0.05) && near(q.upper, 6.4, 0.05)), 'entry 10.4 wide below, slot 6.4 wide above');
  const V1 = await volume();
  ok(V1 < V0 - 4000, `cut: ${V0.toFixed(0)} -> ${V1.toFixed(0)} mm3`);
  const note1 = await note('peg-pair'), note2 = await note('slot-entry');
  console.log('  panel: ' + note2?.text + '\n  panel: ' + note1?.text);
  console.log('  labels: ' + (await pc(() => [...document.querySelectorAll('[data-props] .k')].map((e) => e.textContent).filter(Boolean).join(' / '))));
  await shot('1-slots');

  console.log('\n== 3: too wide for the face');
  await setField(sid, 'columns', 5);
  let msg = (await bad()).join(' ');
  ok(/runs off the face/.test(msg) && near(await volume(), V0, 0.5), `5 columns refused, nothing cut (${(await volume()).toFixed(0)}): ${msg}`);
  await shot('3-refused');
  await setField(sid, 'columns', 3);

  console.log('\n== 2: three wall pegs on a bar, a new body');
  await pc(() => { window.partcraft.pick = null; });
  await page.keyboard.press('Escape');
  await cmd('hardware-wallpeg');
  f = await last();
  ok(f.kind === 'wallpeg', 'Wall peg added: op ' + f.op + ' on ' + JSON.stringify(f.plane));
  const pid = f.id;
  if (f.op !== 'new') { await selectBy('new', 'new'); }
  await setField(pid, 'count', 3);
  await page.locator('[data-props] label', { hasText: 'on one bar' }).locator('input[type=checkbox]').setChecked(true); await settle();
  ok((await bad()).length === 0, 'builds: ' + (await bad()).join(' '));
  const pn = await note('peg-head'), pp = await note('peg-pair');
  console.log('  panel: ' + pn?.text + '\n  panel: ' + pp?.text);
  ok(pp && note1 && pp.text === note1.text, 'the same pair note on both cards');
  console.log('  labels: ' + (await pc(() => [...document.querySelectorAll('[data-props] .k')].map((e) => e.textContent).filter(Boolean).join(' / '))));
  await shot('2-peg-panel');

  console.log('\n== 2b: Measure the head and neck of a peg (the bar alone)');
  const bar = JSON.parse(await save());
  const alone = { ...bar, features: bar.features.filter((x) => x.id === pid).map((x) => ({ ...x, plane: { kind: 'base', name: 'front' }, op: 'new', at: [0, 0] })) };
  await empty(); await open(JSON.stringify(alone), 'pegs.partcraft.json');
  ok((await bad()).length === 0 && (await stlShells()).shells === 1, 'three pegs on a bar, one piece');
  await view('i'); await shot('2-pegs-iso');
  await measureSteps();
  const dia = await pc(() => { const P = window.partcraft.regen.mesh.positions; const d = {}; for (let i = 0; i < P.length; i += 3) { if (Math.abs(P[i]) > 12) continue; const z = P[i + 2].toFixed(2); d[z] = Math.max(d[z] || 0, 2 * Math.hypot(P[i], P[i + 1])); } return d; });
  console.log('  widest across the middle peg by height: ' + JSON.stringify(dia));
  ok(near(dia['7.60'], 10, 0.01) && near(dia['7.60'], 10.4 - 0.4, 0.01), 'head 10.00 = entry 10.4 less 0.4');

  console.log('\n== 4: save, reload, spacing 30');
  await empty(); await open(JSON.stringify(bar), 'both.partcraft.json');
  const before = await volume(), text = await save();
  await goto(); await open(text, 'saved.partcraft.json');
  const s2 = await hwOf('slotback'), p2 = await hwOf('wallpeg');
  ok(s2?.columns === 3 && s2?.rows === 2 && p2?.count === 3 && p2?.strip === true && (await bad()).length === 0 && near(await volume(), before, 0.5), `reloaded: version ${JSON.parse(text).version}, both as saved`);
  for (const id of [sid, pid]) { await pc(({ id }) => window.partcraft.commit('spacing', () => { window.partcraft.part.features.find((x) => x.id === id).spacing = 30; }), { id }); await settle(); }
  L = await slotLoops(6);
  console.log('  slots: ' + say(L));
  ok((await bad()).length === 0 && L.length === 6 && near(L[1].cx - L[0].cx, 30, 0.01) && near(L[3].y0 - L[0].y0, 30, 0.01), 'slot back rebuilt at 30');
  await view('i'); await shot('4-30');
  const w = await pc((id) => { const g = window.partcraft.part.features.find((x) => x.id === id); return g.spacing; }, pid);
  ok(w === 30, 'peg bar spacing 30');
  // the Code view, when the page has one, still writes the part
  }
  console.log('  console errors: ' + problems.length + (problems.length ? ' (' + problems.join(' | ').slice(0, 400) + ')' : ''));
  ok(!problems.filter((m) => !/status of 429/.test(m)).length, 'no console errors but the rate limit\'s');
} catch (e) { fail++; console.log('  FAIL threw: ' + e.stack); }
console.log('machine: ' + await machine(await browser.newPage()));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
