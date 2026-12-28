#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
/**
 * browser-mesh-import-big.mjs — MW.1534 on the /lab page: a bumpy ball of 250,000, 1,000,000 or 2,000,000 triangles opened and used
 * to Cut from, Add onto and Intersect a 200 mm block, a slot and a boss after it, Stop, a changed value, save and reopen, five Undo
 * and Redo, the longest time the page stopped answering, memory, frame times. One size per run; HEAVY (one and two million).
 *   node tools/partcraft-test/browser-mesh-import-big.mjs [250000|1000000|2000000|2400000] [--state <file>] [--out <dir>]
 * --extras (with 250000): a ready shape's preview from lighter copies ("Preview simplified"), and, with the measured size set
 * low for the check, the large-file words and "Open with fewer triangles". --short: the acceptance walk only (open, cut, slot and
 * boss, Stop, save and reopen, a pick), with the drawing of large meshes skipped (no graphics card: software drawing takes minutes).
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { bigBallStl } from './make-big-mesh.mjs';

const NT = Number(process.argv[2]) || 250000;
const EXTRAS = process.argv.includes('--extras'), LARGE = process.argv.includes('--large'), SHORT = process.argv.includes('--short');
const { state, out } = cliArgs();
const TMP = path.join(out, 'mesh-big-' + process.pid);   // runs side by side keep their own files
fs.mkdirSync(TMP, { recursive: true });
const stl = path.join(TMP, `ball-${NT}.stl`);
fs.writeFileSync(stl, bigBallStl(NT));
// the volumes of the block (8e6 mm³) cut, intersected and built on, from the engine on plain solids (test-mesh-import-big.mjs)
const WANT = { 250000: [5854048.2, 2145951.8, 5980739.2], 1000000: [5853929.1, 2146070.9, 5980625.4], 2000000: [5853908.8, 2146091.2, 5980606.0] }[NT];
const h = await startHarness({ state, out, exact: false });
if (SHORT) await h.page.evaluate(() => { for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawArrays', 'drawElements']) { const was = C.prototype[k]; C.prototype[k] = function (mode, a, b, ...rest) { if ((k === 'drawArrays' ? b : a) > 60000) return; return was.call(this, mode, a, b, ...rest); }; } });
const { page, ok, pc, built } = h;
const rel = (a, b, r) => Math.abs(a - b) <= r * Math.max(1e-12, Math.abs(b));
const row = { nt: NT };
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const mem = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Performance.getMetrics'); return Math.round(m.metrics.find((x) => x.name === 'JSHeapUsedSize').value / 1e6); };
const gapStart = () => pc(() => { let last = performance.now(); window.__gap = 0; window.__gapIn = 0; window.__task = 0; window.__gl = 0; window.__po?.disconnect(); window.__po = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__task = Math.max(window.__task, e.duration); }); window.__po.observe({ entryTypes: ['longtask'] }); for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (C.prototype.__timed) continue; const was = C.prototype.bufferData; C.prototype.__timed = true; C.prototype.bufferData = function (...a) { const t0 = performance.now(); was.apply(this, a); window.__gl += performance.now() - t0; }; } clearInterval(window.__gapT); window.__gapT = setInterval(() => { const n = performance.now(), late = n - last - 50; window.__gap = Math.max(window.__gap, late); if (document.querySelector('.pc-chip.is-busy')) window.__gapIn = Math.max(window.__gapIn, late); last = n; }, 50); });   // __gapIn: while the build chip still says it is building
const gap = () => pc(() => +(window.__gap / 1000).toFixed(2));
// --profile: the page's own main-thread time by function, for each timed part (a developer's aid)
const PROFILE = process.argv.includes('--profile');
if (PROFILE) await cdp.send('Profiler.enable');
const hot = (p) => { const self = new Map(), byId = new Map(p.nodes.map((n) => [n.id, n])); for (let i = 0; i < p.samples.length; i++) { const c = byId.get(p.samples[i]).callFrame; if (c.functionName === '(idle)' || c.functionName === '(program)') continue; const k = c.functionName + ' ' + c.url.split('/').pop().split('?')[0] + ':' + c.lineNumber; self.set(k, (self.get(k) || 0) + (p.timeDeltas[i] || 0)); } return [...self].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => (v / 1e6).toFixed(2) + ' ' + k).join(' | '); };
// the three longest stretches without a pause, each with the functions on the stack through them
const stretches = (p) => {
  const byId = new Map(p.nodes.map((n) => [n.id, n])), parent = new Map(); for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const runs = []; let cur = null, idle = 0;
  for (let i = 0; i < p.samples.length; i++) {
    const dt = p.timeDeltas[i] || 0, f = byId.get(p.samples[i]).callFrame.functionName;
    if (f === '(idle)') { idle += dt; if (idle > 20000) cur = null; continue; }
    idle = 0; if (!cur) runs.push(cur = { us: 0, fn: new Map() });
    cur.us += dt;
    const seen = new Set(); for (let id = p.samples[i]; id; id = parent.get(id)) { const c = byId.get(id).callFrame; if (c.functionName === '(root)') continue; const k = c.functionName + ' ' + c.url.split('/').pop().split('?')[0] + ':' + c.lineNumber; if (!seen.has(k)) { seen.add(k); cur.fn.set(k, (cur.fn.get(k) || 0) + dt); } }
  }
  return runs.sort((a, b) => b.us - a.us).slice(0, 3).map((r) => '    stretch ' + (r.us / 1e6).toFixed(2) + ' s: ' + [...r.fn].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => (v / 1e6).toFixed(2) + ' ' + k).join(' | ')).join('\n');
};
const timed = async (key, fn) => {
  if (PROFILE) await cdp.send('Profiler.start');
  await gapStart(); const t0 = Date.now(); const r = await fn(); row[key] = +((Date.now() - t0) / 1000).toFixed(1); await page.waitForTimeout(120); row[key + '_gap'] = await gap(); [row[key + '_task'], row[key + '_gl']] = await pc(() => [+(window.__task / 1000).toFixed(2), +(window.__gl / 1000).toFixed(2)]); row[key + '_gap_in'] = await pc(() => +(window.__gapIn / 1000).toFixed(2));
  if (PROFILE) { const pr = (await cdp.send('Profiler.stop')).profile; console.log('  profile ' + key + ': ' + hot(pr) + '\n' + stretches(pr)); }
  return r;
};
const run = () => built();
const vol = () => pc(() => window.partcraft.regen.stats.volume);
const status = () => pc(() => [...window.partcraft.regen.results.values()].map((x) => x.status).join());

try {
  console.log(`\n== a large opened mesh, ${NT} triangles (MW.1534)`);
  await pc(async () => {
    const p = window.partcraft, s = p.S.newSketch();
    p.S.addRect(s, [-100, -100], [100, 100]);
    p.commit('block', () => { const bs = p.P.addFeature(p.part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); p.P.addFeature(p.part, 'extrude', { sketch: bs.id, depth: 200, end: 'mid' }); });
    await p.built();
    window.__words = new Set();
    // (the words of the card, the dialog and the status line, looked at five times a second: reading all of the page costs it seconds)
    setInterval(() => { const said = [...document.querySelectorAll('[data-status], .pc-chip, [class*="busy"], [class*="card"]')].map((e) => e.textContent).join(' '); for (const s2 of ['Reading', 'Repairing', 'Rebuilding', 'Building', 'Reducing']) if (said.includes(s2)) window.__words.add(s2); }, 200);
  });
  row.mem0 = await mem();
  await timed('open_s', async () => { await page.setInputFiles('[data-file]', stl); await page.waitForSelector('[data-mesh-import]', { timeout: 200000 }); });
  const facts = await page.textContent('[data-mesh-import]');
  const large = await page.$('[data-mesh-large]');
  ok((await pc(() => window.__words.has('Repairing') || window.__words.has('Reading'))), 'the wait is shown while the file opens (' + row.open_s + ' s, page gap ' + row.open_s_gap + ' s)');
  if (LARGE) {   // the words above the measured size, with that size set low for this check
    await page.click('.pc-dialog button[data-key="cancel"]');
    const set = await pc(async () => { const L = await import('/assets/apps/partcraft/dev/mesh-large.js'); L.MEASURED.tris = 200000; return 'mesh-large.js'; });
    await page.setInputFiles('[data-file]', stl);
    await page.waitForSelector('[data-mesh-large]', { timeout: 100000 }).catch(() => null);
    const large = await page.$('[data-mesh-large]');
    const words = large ? await large.textContent() : '';
    ok(/250,000 triangles is more than the largest size measured, 200,000/.test(words) && /confirming values/.test(words), 'above the measured size the box says so (' + set.split('/').pop() + '): ' + words);
    await page.check('[data-mesh-reduce]');
    await page.selectOption('[data-mesh-pick="op"]', 'add');
    await timed('reduce_add_s', async () => { await page.click('.pc-dialog button[data-key="add"]'); await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 200000 }); await run(); });
    const r = await pc(() => { const p = window.partcraft, f = p.part.features.at(-1); return { nt: f.mesh.nt, st: p.regen.results.get(f.id).status, status: document.querySelector('[data-status]').textContent }; });
    ok(r.nt <= 200000 && r.nt > 50000 && r.st === 'ok', `Open with fewer triangles keeps ${r.nt}; status: ${r.status.trim()}`);
  } else if (EXTRAS) {
    await page.selectOption('[data-mesh-pick="op"]', 'cut');
    await page.click('.pc-dialog button[data-key="add"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 200000 }); await run();
    await timed('shape_s', async () => {
      await pc(() => { const p = window.partcraft; p.commit('shape', () => p.P.addFeature(p.part, 'shape', { kind: 'cylinder', op: 'cut', diameter: 60, height: 80, at: [70, 70], angle: 0, reverse: false, plane: { kind: 'base', name: 'front' } })); });
      await run();
      await pc(() => { const p = window.partcraft, f = p.part.features.at(-1); document.querySelector(`[data-id="${f.id}"]`)?.click(); });
      await page.waitForSelector('[data-preview-simplified]', { timeout: 120000 }).catch(() => null);
    });
    const said = await page.$('[data-preview-simplified]');
    await h.shot('mesh-big-preview');
    ok(!!said, `a ready shape's Cut preview on the large part says "${said ? (await said.textContent()).trim() : '(nothing)'}" (${row.shape_s} s, page gap ${row.shape_s_gap} s)`);
  } else if (!WANT) {   // above the measured size
    ok(!!large && /more than the largest size measured/.test(facts) && /confirming values/.test(facts), 'the box says the size, what was measured and offers fewer triangles: ' + (large ? (await large.textContent()).slice(0, 400) : 'no words'));
    await page.check('[data-mesh-reduce]');
    await page.selectOption('[data-mesh-pick="op"]', 'cut');
    await timed('reduce_cut_s', async () => { await page.click('.pc-dialog button[data-key="add"]'); await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 200000 }); await run(); });
    const r = await pc(() => { const p = window.partcraft, f = p.part.features[2]; return { nt: f.mesh.nt, vol: p.regen.stats.volume, st: [...p.regen.results.values()].map((x) => x.status).join(), status: document.querySelector('[data-status]').textContent }; });
    ok(r.nt <= 2000000 && r.nt > 100000 && r.st === 'ok,ok,ok' && rel(r.vol, 5853900, 1e-3), `opened with ${r.nt} triangles, cut ${r.vol.toFixed(1)} mm³; status: ${r.status}`);
    row.kept = r.nt;
  } else {
    ok(!large, 'no large-file words at or below the measured size');
    await page.selectOption('[data-mesh-pick="op"]', 'cut');
    await timed('cut_s', async () => { await page.click('.pc-dialog button[data-key="add"]'); await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 200000 }); await run(); });
    ok((await status()) === 'ok,ok,ok' && rel(await vol(), WANT[0], 1e-4), `Cut from the block: ${(await vol()).toFixed(1)} mm³ (${WANT[0]}), ${row.cut_s} s, page gap ${row.cut_s_gap} s`);
    ok((await pc(() => window.__words.has('Rebuilding') || window.__words.has('Building'))), 'the status line says it is building');
    await pc(() => window.partcraft.view.view?.('iso'));
    await h.shot('mesh-big-cut-' + NT);
    const setOp = (op) => pc((o) => window.partcraft.commit('op', () => { window.partcraft.part.features[2].op = o; }), op);
    if (!SHORT) {
    await timed('add_s', async () => { await setOp('add'); await run(); });
    ok(rel(await vol(), 8e6, 1e-4), `Add onto the block: ${(await vol()).toFixed(1)} mm³, ${row.add_s} s, page gap ${row.add_s_gap} s`);
    await timed('intersect_s', async () => { await setOp('intersect'); await run(); });
    ok(rel(await vol(), WANT[1], 1e-4), `Intersect: ${(await vol()).toFixed(1)} mm³ (${WANT[1]}), ${row.intersect_s} s, page gap ${row.intersect_s_gap} s`);
    }
    if (!SHORT) await setOp('cut'); await run();
    if (PROFILE && process.argv.includes('--profile-change')) {   // where a changed value's page time goes, callers included
      await cdp.send('Profiler.start');
      await gapStart();
      await pc(async () => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); window.partcraft.commit('depth', () => { window.partcraft.part.features[1].depth = 205; }); await window.partcraft.built(); });
      console.log('  gap ' + await gap() + ' s, long tasks (ms) ' + (await pc(() => window.__lt.join(' '))));
      const p = (await cdp.send('Profiler.stop')).profile, byId = new Map(p.nodes.map((n) => [n.id, n])), parent = new Map(), total = new Map();
      for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
      for (let i = 0; i < p.samples.length; i++) { const seen = new Set(); for (let id = p.samples[i]; id; id = parent.get(id)) { const c = byId.get(id).callFrame; if (!/\/dev\//.test(c.url) && !/blob:/.test(c.url)) continue; const k = c.functionName + ' ' + c.url.split('/').pop().split('?')[0] + ':' + c.lineNumber; if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) || 0) + p.timeDeltas[i]); } } }
      console.log([...total].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => (v / 1e6).toFixed(2) + ' ' + k).join('\n'));
    }
    await timed('later_s', async () => {
      await pc(() => {
        const p = window.partcraft;
        p.commit('slot and boss', () => {
          const a = p.S.newSketch(); p.S.addRect(a, [-10, -10], [10, 10]);
          const as = p.P.addFeature(p.part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
          p.P.addFeature(p.part, 'extrude', { sketch: as.id, op: 'cut', depth: 400, end: 'mid' });
          const b = p.S.newSketch(); p.S.addRect(b, [30, -20], [70, 20]);
          const bs = p.P.addFeature(p.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
          p.P.addFeature(p.part, 'extrude', { sketch: bs.id, depth: 130 });
        });
      });
      await run();
    });
    ok((await status()) === 'ok,ok,ok,ok,ok,ok,ok' && rel(await vol(), WANT[2], 1e-4), `a slot through and a boss after it: ${(await vol()).toFixed(1)} mm³ (${WANT[2]}), ${row.later_s} s, page gap ${row.later_s_gap} s`);
    if (PROFILE && !process.argv.includes('--profile-all')) throw new Error('profile run ends here');
    const good = await vol();
    // Stop during a rebuild leaves the earlier part
    await pc(() => window.partcraft.commit('depth', () => { window.partcraft.part.features[1].depth = 210; }));
    const line = await page.waitForFunction(() => { const b = document.querySelector('[data-stop-build]:not([hidden])'); if (!b) return false; const said = document.querySelector('[data-status]').textContent; b.click(); return said; }, null, { timeout: 30000, polling: 100 }).then((x) => x.jsonValue(), () => null);
    await page.waitForTimeout(300);
    ok(line !== null && rel(await vol(), good, 1e-9) && /stopped/i.test(await h.statusText()), `Stop leaves the earlier part (the line before: "${String(line).trim()}", then "${(await h.statusText()).trim()}")`);
    await timed('change_s', async () => { await pc(() => { window.partcraft.retryStopped?.(); window.partcraft.commit('depth', () => { window.partcraft.part.features[1].depth = 220; }); }); await run(); });
    const changed = await vol();
    ok(changed > good, `an earlier value changed rebuilds all of it (${changed.toFixed(1)} mm³, ${row.change_s} s, page gap ${row.change_s_gap} s)`);
    // save, size, reopen
    const text = await timed('save_s', () => pc(() => window.partcraft.P.toJSON(window.partcraft.part)));
    row.file_mb = +(text.length / 1e6).toFixed(1);
    const file = path.join(TMP, `big-${NT}.partcraft.json`);
    fs.writeFileSync(file, text);
    await timed('reopen_s', async () => {
      await pc(() => { window.partcraft.part.name = 'before'; });
      await page.setInputFiles('[data-file]', file);
      const yes = await page.waitForSelector('.pc-dialog button[data-key]', { timeout: 3000 }).catch(() => null);
      if (yes) await page.click('.pc-dialog button.is-primary').catch(() => {});
      await page.waitForFunction(() => window.partcraft.part.name !== 'before', null, { timeout: 200000 });
      await run();
    });
    ok(rel(await vol(), changed, 1e-6), `saved (${row.file_mb} MB) and reopened: the same volume, ${row.reopen_s} s`);
    // a pick in the middle of the view (the box tree's first build included), then another
    row.pick = await pc(() => { const p = window.partcraft, c = document.querySelector('canvas').getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2; const out = []; for (let i = 0; i < 2; i++) { const t0 = performance.now(); const hit = p.view.pickAt(x + i * 7, y); out.push([Math.round(performance.now() - t0), !!hit]); } return out; });
    ok(row.pick.every((q) => q[1]), `a pick on the body: first ${row.pick[0][0]} ms, then ${row.pick[1][0]} ms`);
    if (!SHORT) {
    // five Undo and Redo
    await pc(async () => { for (let i = 0; i < 5; i++) { window.partcraft.commit('d' + i, () => { window.partcraft.part.features[6].depth = 131 + i; }); } await window.partcraft.built(); });
    row.mem_before_undo = await mem();
    await timed('undo5_s', () => pc(async () => { for (let i = 0; i < 5; i++) { window.partcraft.undoRedo(true); await window.partcraft.built(); } for (let i = 0; i < 5; i++) { window.partcraft.undoRedo(false); await window.partcraft.built(); } }));
    row.mem_after_undo = await mem();
    row.mesh_mb = await pc(() => { const m = window.partcraft.part.features[2].mesh; return +((m.v.length + m.i.length) / 1e6).toFixed(1); });
    ok((await pc(() => window.partcraft.part.features[6].depth)) === 135 && row.mem_after_undo - row.mem_before_undo < 0.2 * row.mesh_mb + 8, `five Undo and Redo: heap ${row.mem_before_undo} → ${row.mem_after_undo} MB (mesh ${row.mesh_mb} MB), ${row.undo5_s} s`);
    // turning the view and moving over the body
    const box = await page.locator('canvas').first().boundingBox();
    const frames = async (drag) => {
      await pc(() => { window.__f = []; let last = performance.now(); const tick = () => { const n = performance.now(); window.__f.push(n - last); last = n; if (window.__f.length < 1e5 && !window.__stopF) requestAnimationFrame(tick); }; window.__stopF = false; requestAnimationFrame(tick); });
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      await page.mouse.move(cx - 100, cy);
      if (drag) await page.mouse.down({ button: 'right' });
      for (let i = 0; i < 12; i++) await page.mouse.move(cx - 100 + i * 15, cy + i * 5);
      if (drag) await page.mouse.up({ button: 'right' });
      return pc(() => { window.__stopF = true; const a = window.__f.slice(1).sort((x, y) => x - y); return a.length ? { median: Math.round(a[a.length >> 1]), worst: Math.round(a[a.length - 1]), n: a.length } : null; });
    };
    row.turn = await frames(true);
    row.hover = await frames(false);
    ok(!!row.turn, `frames while turning: ${JSON.stringify(row.turn)} ms; while moving over it: ${JSON.stringify(row.hover)} ms`);
    }
    row.mem_end = await mem();
    // while the chip says it is building, the page timer is never more than 0.5 s late; putting the finished body on screen is one more
    // task, measured and reported beside it (software drawing on a loaded server is several times slower than a graphics card)
    // (only with --short: without it every frame of the large body is drawn in software here, about half a second each, and counts against the timer)
    for (const k of SHORT ? ['cut_s', 'later_s', 'change_s'] : []) ok(row[k + '_gap_in'] <= 0.5 && row[k + '_gap'] <= 1, `${k}: the page was ${row[k + '_gap_in']} s late at most while building, ${row[k + '_gap']} s with the result put on screen (longest task ${row[k + '_task']} s)`);
  }
  ok(!h.problems.length, 'no console errors: ' + h.problems.join(' | '));
} catch (err) { await h.failed(err); }
console.log('  row ' + JSON.stringify(row));
fs.rmSync(TMP, { recursive: true, force: true });
await h.finish();
