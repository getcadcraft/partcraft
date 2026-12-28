#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d public_html/assets/vendor/smlib/1.0.2-heal8
// time-limit: 420
/**
 * browser-krn-safety.mjs — the result checks, crash recovery and refusals of Exact Solids on the page
 * (https://getcadcraft.com/lab/partcraft?workspace=pro-cad1, the add-on ON, no OpenCascade oracle):
 *   1  a part whose volume is SMLib's own integral (four rounds meeting at corners) is shown at once with "(checking…)" after
 *      Volume and Surface area; the verified measure arrives behind it and the mark goes
 *   2  a Shell with every face open is refused at once, in words
 *   3  a cut that removes the whole part says that nothing is left
 *   4  a build that runs past its time budget (localStorage partcraft.stepBudget) is ended with a line that names the step; the
 *      part stays as it was; Retry builds it with no limit
 *   5  the SMLib engine traps at every try in one step (the module is served wrapped): the status line says the engine stopped and
 *      was started again, the part is built by the mesh kernel, and the next exact step works
 *   6  the SMLib file does not download: a round is built by the mesh kernel and the line says the engine could not be loaded; a
 *      sweep added to a part keeps the part as it was, with Retry; when the file is back, Retry builds it
 * 5 and 6 need the engine's module served another way from the first fetch on (a page keeps the module it has), so each runs
 * in a browser of its own: the plain run does 1 to 4 and then starts itself with only=5 and only=6, and adds their counts.
 *   node tools/partcraft-test/browser-krn-safety.mjs [--state <file>] [--out <dir>] [only=1,2,…]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const { PARTS, P } = await import('./krn-parts.mjs');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const S = await import(DEV + 'sketch.js'), V = await import(DEV + 'vec.js');
const only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = (n) => (only.length ? only.includes(String(n)) : n <= 4);

const base = (name) => ({ kind: 'base', name });
const sketchOn = (part, plane, draw) => { const sk = S.newSketch(); const r = draw(sk); const f = P.addFeature(part, 'sketch', { plane, sketch: sk }); return { id: f.id, sk, r }; };
function box(part, w, d, hgt) {
  const s = sketchOn(part, base('top'), (sk) => S.addRect(sk, [0, 0], [w, d]));
  const lines = s.r.lines.map((l) => (typeof l === 'string' ? l : l.id));
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: hgt });
  return { ex, side: (i) => `${ex.id}.side:${lines[i]}`, top: `${ex.id}.end`, bottom: `${ex.id}.start` };
}
const shellAll = () => { const part = P.newPart('ShellAll'), b = box(part, 50, 50, 30); P.addFeature(part, 'shell', { faces: [b.top, b.bottom, b.side(0), b.side(1), b.side(2), b.side(3)].map((name) => ({ name })), t: 2, outward: false }); return part; };
const cutAll = () => { const part = P.newPart('CutAll'), b = box(part, 50, 50, 30); const s = sketchOn(part, { kind: 'face', feature: b.ex.id, face: 'end' }, (sk) => S.addRect(sk, [-10, -10], [60, 60])); P.addFeature(part, 'extrude', { sketch: s.id, op: 'cut', end: 'through' }); return part; };
const holes = (n) => {
  const part = P.newPart('Holes'), w = 10 + n * 10, b = box(part, w, w, 5);
  const s = sketchOn(part, { kind: 'face', feature: b.ex.id, face: 'end' }, (sk) => S.addPoint(sk, 10, 10));
  const hole = P.addFeature(part, 'hole', { sketch: s.id, kind: 'simple', d: 4, through: true });
  const lx = P.addFeature(part, 'lpattern', { seeds: [hole.id], dir: { kind: 'world', axis: 'x' }, count: n, spacing: 10 });
  P.addFeature(part, 'lpattern', { seeds: [hole.id, lx.id], dir: { kind: 'world', axis: 'z' }, count: n, spacing: 10, reverse: V.BASE_PLANES.top.y[2] < 0 });
  return part;
};
const filletBox = (r = 3) => { const part = P.newPart('Round'), b = box(part, 50, 50, 30); P.addFeature(part, 'fillet', { edges: [{ faces: [b.top, b.side(0)].sort() }], r }); return part; };
const SWEEP = { profile: (sk) => S.addCircle(sk, [0, 0], 3), path: (sk) => { S.addLine(sk, [0, 0], [0, 20]); S.addArc(sk, [10, 20], [10, 30], [0, 20]); S.addLine(sk, [10, 30], [30, 30]); } };

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built } = h;
const setAddon = () => pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
const openPart = async (part, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [P.toJSON(part), name + '.partcraft.json']); await built(); };
const state = () => pc(() => { const r = window.partcraft.regen || {}; return { krn: r.krn || null, vol: r.stats ? r.stats.volume : null, measured: r.stats ? r.stats.measured : null, tris: r.mesh && r.mesh.indices ? r.mesh.indices.length / 3 : 0,
  results: [...(r.results || new Map()).entries()].map(([id, x]) => ({ id, status: x.status, message: x.message || '', warning: x.warning || '' })) }; });
const facts = () => page.evaluate(() => [...document.querySelectorAll('dl')].map((d) => d.innerText).filter((x) => /Volume/.test(x)).join(' | ').replace(/\n+/g, ' '));
const status = async () => (await h.statusText() || '').trim();
const settle = (ms = 400) => page.waitForTimeout(ms);
/** Serve the engine's module wrapped: a call named in the worker's `self.ccTrap` set traps while `fillet` is asked for the radius 7.77. */
const WRAP = `import real from './smlib.mjs?real=1';
export default (...a) => real(...a).then((M) => new Proxy(M, { get(t, k) {
  const v = t[k];
  if (typeof v !== 'function') return v;
  return (...args) => { if (k === 'fillet' && args.some((x) => x === 7.77 || (typeof x === 'string' && x.includes('7.77')))) throw new WebAssembly.RuntimeError('unreachable'); return v.apply(t, args); };
} }));`;

try {
  await h.open('/lab/partcraft?workspace=pro-cad1');
  await setAddon();
  await page.addInitScript(() => { window.__facts = []; new MutationObserver(() => { for (const d of document.querySelectorAll('dl')) { const x = d.innerText || ''; if (/checking/.test(x)) window.__facts.push('checking'); if (/not verified/.test(x)) window.__facts.push('unverified'); } }).observe(document, { childList: true, subtree: true, characterData: true }); });
  let trapping = want(5), loadFails = want(6) && !want(5); const routed = [];
  await page.context().route(/\/assets\/vendor\/smlib\/[^/]+\/smlib\.mjs(\?.*)?$/, (route) => {
    const u = route.request().url(); routed.push((loadFails ? 'abort ' : trapping && !/real=1/.test(u) ? 'wrap ' : 'pass ') + u.replace(/^https:\/\/[^/]+/, ''));
    if (loadFails) return route.abort('failed');
    if (trapping && !/real=1/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: WRAP });
    return route.continue();
  });
  await h.open('/lab/partcraft?workspace=pro-cad1');
  await page.waitForFunction(() => !!window.ccExactSolids, null, { timeout: 20000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids), 'the Exact Solids add-on is on');
  await built(); await page.getByText('Skip the tour').click({ timeout: 1500 }).catch(() => {}); await built();

  if (want(1)) {
    console.log('== 1 the measure is marked until it is verified');
    const K = PARTS.find((x) => x.key === 'fillet-top4');
    await pc(() => { window.__facts.length = 0; });
    await openPart(K.make().part, 'Top4');
    const s0 = await state();
    console.log('  info at once: ' + JSON.stringify({ krn: s0.krn && { engine: s0.krn.engine, method: s0.krn.method, measure: s0.krn.measure, fallback: s0.krn.fallback }, measured: s0.measured, vol: s0.vol }));
    ok(s0.krn && !s0.krn.fallback && s0.krn.engine === 'smlib', 'built by the exact kernel (SMLib engine), no fallback');
    await page.waitForFunction(() => { const m = window.partcraft.regen?.stats?.measured; return m && !m.pending; }, null, { timeout: 30000 }).catch(() => {});
    await settle();
    const s1 = await state(), seen = await pc(() => [...new Set(window.__facts)]);
    console.log('  info after: ' + JSON.stringify({ measured: s1.measured, vol: s1.vol, seen }) + ' | facts: ' + (await facts()).slice(0, 200));
    ok((s0.measured && s0.measured.pending === true) || seen.includes('checking'), 'shown at once, with the measure marked as being checked');
    ok(seen.includes('checking'), 'the Part facts said "(checking…)" after the volume');
    ok(s1.measured && s1.measured.verified === true && !s1.measured.pending, 'the verified measure arrived');
    ok(Math.abs(s1.vol - K.volume) / K.volume < 1e-6, 'the volume is the part’s (' + s1.vol + ', expected ' + K.volume + ')');
    ok(!/checking|not verified/.test(await facts()), 'the mark is gone from the Part facts');
    await h.shot('krn-safety-verified');
  }
  if (want(2)) {
    console.log('== 2 a Shell with every face open');
    const t0 = Date.now();
    await openPart(shellAll(), 'ShellAll');
    const s = await state(), ms = Date.now() - t0, sh = s.results.at(-1);
    console.log('  info ' + ms + ' ms: ' + JSON.stringify(sh) + ' | status: ' + await status());
    ok(ms < 8000, 'answered at once (' + ms + ' ms)');
    ok(sh.status === 'error' && /Every face is open/.test(sh.message), 'the step is refused in words: ' + sh.message);
    ok(Math.abs(s.vol - 75000) < 1e-3, 'the block is still there (' + s.vol + ')');
  }
  if (want(3)) {
    console.log('== 3 a cut that removes the whole part');
    await openPart(cutAll(), 'CutAll'); await settle(600);
    const s = await state(), st = await status(), cut = s.results.at(-1);
    console.log('  info ' + JSON.stringify(cut) + ' | status: ' + st);
    ok(/[Nn]othing is left/.test(cut.warning + ' ' + cut.message), 'the step says nothing is left');
    ok(/[Nn]othing/.test(st), 'the status line says so: ' + st);
    // the same on a body the SMLib engine holds (a round first): its Boolean says the part is gone, not a kernel fault
    const rp = filletBox(3), rex = rp.features.find((f) => f.type === 'extrude');
    const rs = sketchOn(rp, { kind: 'face', feature: rex.id, face: 'end' }, (sk) => S.addRect(sk, [-200, -200], [200, 200]));
    P.addFeature(rp, 'extrude', { sketch: rs.id, op: 'cut', end: 'through' });
    await openPart(rp, 'RoundCutAll'); await settle(600);
    const s2 = await state(), st2 = await status(), cut2 = s2.results.at(-1);
    console.log('  info rounded: ' + JSON.stringify(cut2) + ' | fallback ' + JSON.stringify(s2.krn && s2.krn.fallback || null) + ' | status: ' + st2);
    ok(/[Nn]othing is left/.test(cut2.warning + ' ' + cut2.message) && !(s2.krn && s2.krn.fallback), 'a rounded part cut away whole: the step says nothing is left, with no fallback');
    ok(/[Nn]othing/.test(st2), 'and the status line says so: ' + st2);
  }
  if (want(4)) {
    console.log('== 4 the time budget of a build');
    await openPart(filletBox(), 'Before'); await settle();
    const before = (await state()).vol;
    await pc(() => localStorage.setItem('partcraft.stepBudget', '0.4'));
    const t0 = Date.now();
    await pc(([t, n]) => { window.partcraft.openText(t, n); }, [P.toJSON(holes(16)), 'Holes.partcraft.json']);
    await page.waitForFunction(() => /did not finish/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
    const st = await status(), ms = Date.now() - t0;
    console.log('  info ' + ms + ' ms | status: ' + st);
    ok(/did not finish in 0\.4 s/.test(st), 'the build was ended with a line that says it ran out of time');
    ok(/Retry/.test(st), 'and the line says what to do next');
    const retry = await page.$('[data-retry-stopped]');
    ok(!!retry || /The part did not finish/.test(st), 'the step that ran out carries Retry (or the whole part is named)');
    await pc(() => localStorage.removeItem('partcraft.stepBudget'));
    if (retry) {
      await retry.click();
      await page.waitForFunction(() => { const r = window.partcraft.regen; return r && r.stats && r.stats.holes >= 200; }, null, { timeout: 120000 }).catch(() => {});
      const s = await state();
      console.log('  info after Retry: vol ' + s.vol + ' status: ' + await status());
      ok(Math.abs(s.vol - (170 * 170 * 5 - 256 * Math.PI * 4 * 5)) < 1, 'Retry built it with no time limit (volume ' + s.vol + ')');
    }
    void before;
  }
  if (want(5)) {
    console.log('== 5 the engine traps in one step');
    await openPart(filletBox(3), 'Round'); await settle();
    const s0 = await state();
    ok(s0.krn && !s0.krn.fallback && s0.krn.engine === 'smlib', 'a round is built exactly through the wrapped module');
    // the radius that traps, at every try
    await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'fillet'); f.r = 7.77; window.partcraft.part.meshOk = true; window.partcraft.rebuild(); }); await built(); await settle(800);
    const s1 = await state(), st1 = await status();
    console.log('  info trapped: ' + JSON.stringify(s1.krn && s1.krn.fallback) + ' | status: ' + st1 + ' | vol ' + s1.vol);
    ok(s1.krn && s1.krn.fallback && s1.krn.fallback.why === 'engine_crash', 'the build was refused as an engine crash');
    ok(/stopped in the middle of this step and was started again/.test(st1), 'the status line says so in words');
    ok(s1.tris > 0 && Math.abs(s1.vol - (75000 - (7.77 * 7.77) * (1 - Math.PI / 4) * 50)) < 20, 'the mesh kernel built the part (volume ' + s1.vol + ')');
    // the next change: the engine works, on a fresh instance
    await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'fillet'); f.r = 4; delete window.partcraft.part.meshOk; window.partcraft.rebuild(); }); await built(); await settle();
    const s2 = await state();
    console.log('  info next: ' + JSON.stringify(s2.krn && { engine: s2.krn.engine, fallback: s2.krn.fallback }) + ' vol ' + s2.vol);
    ok(s2.krn && !s2.krn.fallback && s2.krn.engine === 'smlib' && Math.abs(s2.vol - (75000 - 16 * (1 - Math.PI / 4) * 50)) < 1e-6, 'the next step is built exactly again');
    console.log('  info routed: ' + routed.join(' | ')); routed.length = 0;
    trapping = false;
  }
  if (want(6)) {
    console.log('== 6 the engine file does not download');
    await openPart(filletBox(3), 'Round'); await settle(800);
    const s0 = await state(), st0 = await status();
    console.log('  info round: ' + JSON.stringify(s0.krn && s0.krn.fallback) + ' | status: ' + st0 + ' | vol ' + s0.vol);
    ok(s0.krn && s0.krn.fallback && s0.krn.fallback.why === 'load', 'a round with no engine: the reason is load');
    ok(/could not be loaded/.test(st0), 'the status line says the engine could not be loaded');
    ok(s0.tris > 0 && Math.abs(s0.vol - (75000 - 9 * (1 - Math.PI / 4) * 50)) < 5, 'the mesh kernel built the round (volume ' + s0.vol + ')');
    // a sweep added to that part: the mesh kernel would leave it out
    await pc(([prof, pa]) => {
      const A = window.partcraft, Pm = A.P, Sm = A.S || A.sketch;
      const add = (plane, lines) => { const sk = Sm.newSketch(); for (const l of lines) Sm[l[0]](sk, ...l.slice(1)); return Pm.addFeature(A.part, 'sketch', { plane: { kind: 'base', name: plane }, sketch: sk }); };
      const pr = add('top', prof), path = add('front', pa);
      Pm.addFeature(A.part, 'sweep', { sketch: pr.id, path: [{ sketch: path.id }], op: 'add', orient: 'corrected', binormal: null, guide: null, twist: 0, twistUnit: 'deg', scale: 1, merge: true });
      A.rebuild();
    }, [[['addCircle', [100, 0], 3]], [['addLine', [100, 0], [100, 20]], ['addArc', [110, 20], [110, 30], [100, 20]], ['addLine', [110, 30], [130, 30]]]]).catch((e) => console.log('  info could not add the sweep on the page: ' + e.message.split('\n')[0]));
    await built().catch(() => {}); await settle(1200);
    const s1 = await state(), st1 = await status();
    console.log('  info sweep: status: ' + st1 + ' | vol ' + s1.vol + ' tris ' + s1.tris);
    ok(/could not be loaded/.test(st1), 'the line says the engine could not be loaded');
    ok(s1.tris > 0 && Math.abs(s1.vol - s0.vol) < 1e-6, 'the part is shown as it was, never emptier (volume ' + s1.vol + ')');
    const retry = await page.$('[data-retry-stopped]');
    ok(!!retry, 'the sweep carries Retry');
    loadFails = false;
    if (retry) {
      await retry.click(); await built().catch(() => {});
      await page.waitForFunction(() => { const k = window.partcraft.regen?.krn; return k && !k.fallback && k.engine === 'smlib'; }, null, { timeout: 30000 }).catch(() => {});
      const s2 = await state();
      console.log('  info after Retry: ' + JSON.stringify(s2.krn && { engine: s2.krn.engine, fallback: s2.krn.fallback }) + ' vol ' + s2.vol);
      ok(s2.krn && !s2.krn.fallback && s2.vol > s0.vol + 100, 'with the file back, Retry builds the sweep exactly (volume ' + s2.vol + ')');
    }
  }
  if (!only.length) {   // 5 and 6, each in a browser of its own
    const { spawnSync } = await import('node:child_process');
    for (const n of [5, 6]) {
      const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), 'only=' + n], { encoding: 'utf8', env: process.env, timeout: 200000 });
      const out = (r.stdout || '') + (r.stderr || '');
      console.log(out.split('\n').filter((l) => l.trim() && !/^\d+ passed, \d+ failed$/.test(l.trim())).join('\n'));
      const m = /(\d+) passed, (\d+) failed/.exec(out);
      ok(!!m && m[2] === '0', 'part ' + n + ' in its own browser: ' + (m ? m[0] : 'no count (exit ' + r.status + ')'));
    }
  }
  const real = h.problems.filter((x) => !/ERR_FAILED|Failed to load resource|Failed to fetch dynamically imported module/.test(x));
  ok(real.length === 0, 'no console errors (' + real.slice(0, 3).join(' | ') + ')');
} catch (err) { await h.failed(err); }
await h.finish();
