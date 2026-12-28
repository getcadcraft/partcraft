#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-pegplaces.mjs — MW.1576: the grid of places on Board pegs, on https://getcadcraft.com/lab/partcraft.
 *   node tools/partcraft-test/browser-hardware-pegplaces.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1576/shots'); fs.mkdirSync(OUT, { recursive: true });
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


const btn = (i) => page.locator(`[data-props] [data-peg-place="${i}"]`);
const step = async (i, n = 1) => { for (let k = 0; k < n; k++) { await btn(i).click(); await settle(); } };
const places = () => pc(() => { const n = document.querySelector('[data-props] [data-peg-places]'); return n ? n.dataset.pegPlaces : null; });
const rowsInput = () => page.locator('[data-props] input[data-peg-rows], [data-props] [data-peg-rows] input').first();
const setRows = async (v) => { const i = rowsInput(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
/** Vertex groups (in the x, y of the plate) beyond the face by `test`. */
const groups = (kind) => pc((kind) => {
  const m = window.partcraft.regen.mesh, f = window.partcraft.part.features.at(-1), pts = [], T = f.boardT;
  for (let i = 0; i < m.positions.length; i += 3) {
    const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2];
    // hooks: only a bent end gets further than the board; straight pegs: their end cap at 0.8 x the board
    if (kind === 'hook' ? z < -(T + 0.9) : Math.abs(z + 0.8 * T) < 1e-3) pts.push([x, y]);
  }
  const out = [];
  for (const p of pts) { let g = out.find((q) => Math.hypot(p[0] - q[0][0], p[1] - q[0][1]) < 9); if (!g) out.push(g = []); g.push(p); }
  return out.map((g) => { const x = g.map((p) => p[0]), y = g.map((p) => p[1]); return { x: +((Math.min(...x) + Math.max(...x)) / 2).toFixed(3), y: +((Math.min(...y) + Math.max(...y)) / 2).toFixed(2) }; }).sort((a, b) => b.y - a.y || a.x - b.x);
}, kind);
const show = (l) => l.map((q) => `(${q.x}, ${q.y})`).join(' ');

try {
  await goto();
  console.log('\n== 1: 4 columns, the grid');
  await block(200, 160, 4);
  await view('b');
  const p = await click([100, 120, 0]);
  ok(p?.kind === 'face' && near(p.point[2], 0, 1e-3), 'clicked the back face at ' + JSON.stringify(p?.point?.map((v) => +v.toFixed(2))));
  await cmd('hardware-boardpegs');
  const id = (await last()).id;
  const oldVolume2 = await volume();
  await setField(id, 'columns', 4);
  const oldVolume = await volume(), oldText = await save();
  ok(await places() === 'hhhhpppp' && (await page.locator('[data-props] [data-peg-place]').count()) === 8 && !('places' in (await last())), 'the grid shows 2 rows x 4, hooks over pegs, nothing written');
  const txt = await panel();
  ok(/Rows/.test(txt) && /Seen from the front/.test(txt) && /Click a place: hook, peg, nothing/.test(txt), 'Rows, the two lines of words');
  ok(await btn(1).getAttribute('aria-label') === 'row 1, column 2: hook', 'spoken name: ' + await btn(1).getAttribute('aria-label'));
  await shot('1-grid');

  console.log('\n== 2: the middle hooks to nothing');
  await step(1, 2); await step(2, 2);
  let f = await last();
  ok(f.places === 'h--hpppp' && f.rows === 2 && (await bad()).length === 0, 'stored ' + f.places + ' rows ' + f.rows);
  let h = await groups('hook'), s = await groups('peg');
  console.log('  hooks ' + show(h) + ' | pegs ' + show(s));
  ok(h.length === 2 && near(h[1].x - h[0].x, 3 * 25.4, 0.01), 'two hooks, 3 spacings apart');
  ok(s.length === 4 && s.every((q) => near(q.y, h[0].y > s[0].y ? s[0].y : -1, 0.01)), 'four pegs under');
  await view('i'); await shot('2-two-hooks');

  console.log('\n== 3: a lower peg twice: a hook; the rule');
  await step(4, 2); f = await last();
  ok(f.places === 'h--hhppp' && (await bad()).length === 0 && (await groups('hook')).length === 3, 'lower left is a hook and builds: ' + f.places);
  await setField(id, 'boardT', 10); await setField(id, 'tipH', 12); await setField(id, 'spacing', 16);
  let msg = (await bad()).join(' ');
  ok(/hooks in column 1, rows 1 and 2, would meet/.test(msg), 'refused in words: ' + msg);
  await shot('3-refused');
  await step(0, 2);
  ok((await places()) === '---hhppp' && (await bad()).length === 0, 'the place above empty: builds');
  await step(0, 1);
  await setField(id, 'boardT', 5); await setField(id, 'tipH', 4); await setField(id, 'spacing', 25.4);
  await step(4, 2);   // hook -> peg -> nothing
  await step(4, 0);
  ok((await places()) === 'h--h-ppp', 'now ' + await places());
  await step(4, 2);   // nothing -> hook -> peg
  ok((await places()) === 'h--hpppp' && (await bad()).length === 0, 'back to ' + await places());

  console.log('\n== 4: Rows 3; the Lower pegs box');
  await setRows(3);
  ok((await places()) === 'h--hpppppppp' && (await bad()).length === 0 && (await groups('peg')).length === 8, 'a third row, all pegs: ' + await places());
  await shot('4-rows3');
  const lower = page.locator('[data-props] label', { hasText: 'Lower peg' }).locator('input[type=checkbox]');
  ok(await lower.isChecked(), 'Lower peg reads on');
  await lower.setChecked(false); await settle();
  ok((await places()) === 'h--h----pppp' && !(await lower.isChecked()), 'off clears the pegs of row 2: ' + await places());
  await lower.setChecked(true); await settle();
  ok((await places()) === 'h--hpppppppp', 'on fills row 2: ' + await places());
  await setRows(2);

  console.log('\n== 5: no hook');
  await step(0, 2); await step(3, 2);
  msg = (await bad()).join(' ');
  ok((await places()) === '----pppp' && /At least one hook/.test(msg), 'refused: ' + msg);
  await shot('5-nohook');
  await step(0, 1); await step(3, 1);

  console.log('\n== 6: keyboard');
  await btn(0).focus(); await page.keyboard.press('ArrowRight');
  const foc = () => pc(() => document.activeElement?.dataset?.pegPlace);
  ok(await foc() === '1', 'arrow right moves to place 2');
  await page.keyboard.press('ArrowDown'); ok(await foc() === '5', 'arrow down moves to row 2');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Space'); await settle(); await page.waitForTimeout(300);
  ok((await places()) === 'hh-hpppp' && await foc() === '1', 'Space steps nothing to hook and the focus stays: ' + await places() + ' ' + await foc());
  await page.keyboard.press('Space'); await settle(); await page.waitForTimeout(300); await page.keyboard.press('Space'); await settle();
  ok((await places()) === 'h--hpppp', 'two more steps: ' + await places());

  console.log('\n== 7: columns 4 -> 6 -> 3');
  await setField(id, 'columns', 6);
  ok((await places()) === 'h--hhhpppppp', '6: ' + await places());
  await setField(id, 'columns', 3);
  ok((await places()) === 'h--ppp', '3: ' + await places());
  await setField(id, 'columns', 4);
  ok((await places()) === 'h--hpppp', 'back to 4: ' + await places());

  console.log('\n== 8: seen from the front / the back');
  await step(3, 2);   // only column 1 keeps its hook
  h = await groups('hook'); s = await groups('peg'); f = await last();
  await view('b');
  const zmid = 0, hs = await toPage([h[0].x, h[0].y, zmid]), mid = await toPage([(s[0].x + s.at(-1).x) / 2, h[0].y, zmid]), fr = [];
  ok(h.length === 1 && near(h[0].x, s[0].x, 0.01) || near(h[0].x, s.at(-1).x, 0.01), `one hook at x ${h[0].x}; pegs ${s.map((q) => q.x).join(' ')}`);
  ok(hs[0] > mid[0], `column 1 is on the RIGHT when looked at from the back (screen x ${hs[0].toFixed(0)} against the middle ${mid[0].toFixed(0)})`);
  await shot('8-back');
  await view('f');
  const hs2 = await toPage([h[0].x, h[0].y, 4]), mid2 = await toPage([(s[0].x + s.at(-1).x) / 2, h[0].y, 4]);
  ok(hs2[0] < mid2[0], 'and on the LEFT seen from the front');
  await step(3, 1);

  console.log('\n== 9: lock tongues');
  const lock = page.locator('[data-props] label', { hasText: 'Lock tongue' }).locator('input[type=checkbox]');
  await lock.setChecked(true); await settle();
  let n = await note('lock-count');
  ok((await bad()).length === 0 && n?.lockCount === '2', 'two hooks on top: ' + n?.text);
  await step(4, 2);
  n = await note('lock-count'); ok(n?.lockCount === '2', 'a lower hook under a hook takes none: ' + n?.text + ' (' + await places() + ')');
  await step(0, 2);
  n = await note('lock-count'); ok((await places()) === '---hhppp' && n?.lockCount === '2', 'under an empty place it takes one: ' + n?.text);
  await shot('9-lock');
  await step(0, 1); await step(4, 1);
  await lock.setChecked(false); await settle();

  console.log('\n== 10: slots');
  await selectBy('slots', 'slots');
  ok((await places()) === 'h--hpppp' && (await bad()).length === 0, 'the same grid with slots: ' + await places() + ' ' + (await bad()).join(' '));
  const tn = await note('peg-upper'), tl = await note('peg-lower');
  ok(tn && JSON.parse(tn.pegUpper).length === 2 && tl && JSON.parse(tl.pegLower).length === 4, 'two hooked and four straight tongues: ' + tn?.text);
  ok((await stlShells()).shells === 1, 'one solid');
  await view('i'); await shot('10-slots');
  await selectBy('wire', 'wire');
  ok((await places()) === null, 'wire: no grid');
  await selectBy('pegs', 'pegs');

  console.log('\n== 11: save, reload');
  const V = await volume(), text = await save(), j = JSON.parse(text);
  await goto(); await open(text, 'saved.partcraft.json');
  f = await last();
  ok(j.version === 222 && f.places === 'h--hpppp' && f.rows === 2 && (await bad()).length === 0 && near(await volume(), V, 1e-6), `version ${j.version}, ${f.places}, volume ${(await volume()).toFixed(3)} = ${V.toFixed(3)}`);
  await open(oldText, 'old.partcraft.json');
  ok(JSON.parse(oldText).version === 59 && !('places' in (await last())) && near(await volume(), oldVolume, 1e-6), `an untouched part: version ${JSON.parse(oldText).version}, volume ${(await volume()).toFixed(3)} = ${oldVolume.toFixed(3)}`);
  console.log('  console errors: ' + problems.length + (problems.length ? ' (' + problems.join(' | ').slice(0, 600) + ')' : ''));
  if (limited.length) console.log('  turned away by the rate limit (429): ' + limited.join(' '));
  ok(!problems.filter((m) => !/status of 429/.test(m)).length, 'no console errors but the rate limit\'s');
} catch (e) { ok(false, 'threw: ' + e.stack); } finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
