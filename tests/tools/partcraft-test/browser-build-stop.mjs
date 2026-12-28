#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-build-stop.mjs — 0.16 MW.1349: Stop or Esc ends any long build, names the step it was on and leaves the part as it was, in the lab
 * page https://getcadcraft.com/lab/partcraft. Two passes in one run: the default (mesh) engine, then the Exact Solids add-on
 * (--mesh / --addon for one). Cases: Shell (Esc; also Esc kept by a text box and by a dialog), Fillet (Stop), Offset face (Esc), Pattern (Stop),
 * an edit of step 2 of a history (Esc); Retry builds; Undo after Stop takes the step back.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1349 --lab --with public_html/assets/apps/partcraft/dev --timeout 600 -- tools/partcraft-test/browser-build-stop.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ARGS = process.argv.slice(2);
export async function run(h, { addon = false } = {}) {
  const { page, pc, built } = h;
  let n = 0, bad0 = 0;
  const ok = (c, m) => { n++; if (!c) bad0++; h.ok(c, m); };
  if (addon) await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  console.log(addon ? '  pass: Exact Solids add-on' : '  pass: default (mesh) engine');
  /** Parts made in the page: a box with a hole (its Shell was slow on the mesh kernel before s-3329), plates with a grid of holes, a post for a long pattern. */
  const make = (kind) => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Stop');
    const sk = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); };
    const plate = (k) => P.addFeature(part, 'extrude', { sketch: sk((s) => { S.addRect(s, [0, 0], [k * 7, k * 7]); for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) S.addCircle(s, [4 + i * 7, 4 + j * 7], 2); }).id, depth: 12 });
    if (kind.box) P.addFeature(part, 'extrude', { sketch: sk((s) => { S.addRect(s, [0, 0], [60, 40]); S.addCircle(s, [30, 20], 8); }).id, depth: 20 });
    else if (kind.post) P.addFeature(part, 'extrude', { sketch: sk((s) => S.addCircle(s, [0, 0], 3)).id, depth: 8 });
    else plate(kind.holes);
    if (kind.pattern) P.addFeature(part, 'lpattern', { seeds: [part.features[1].id], count: kind.pattern, spacing: 8, dir: { kind: 'world', axis: 'x' } });
    return P.toJSON(part);
  };
  const vol = () => pc(() => window.partcraft.regen.stats.volume);
  const marks = () => page.locator('[data-retry-stopped]').count();
  const status = async () => (await h.statusText()).trim();
  const stopShown = () => page.waitForSelector('[data-stop-build]:not([hidden])', { timeout: 90000 });
  const stopGone = () => page.waitForSelector('[data-stop-build][hidden]', { state: 'attached', timeout: 90000 });
  const load = async (kind) => {
    if (addon) await page.waitForFunction(() => window.ccExactSolids?.on);   // else a part opened right after the page is built by the mesh kernel
    await built();   // a tab cannot be changed while the part on screen is building
    const json = await pc(make, kind);
    await pc((t) => window.partcraft.openText(t, 'Stop.partcraft.json'), json);
    await built();
    await page.waitForFunction(() => window.partcraft.part.name === 'Stop' && window.partcraft.regen?.stats?.volume > 0, null, { timeout: 90000 });
  };
  /** The page again (a fresh engine), with the offer to recover the earlier cases' parts put away. */
  const reopen = async () => {
    await h.open();
    await page.getByRole('button', { name: 'Not now' }).click({ timeout: 3000 }).catch(() => {});
  };
  const CASES = [
    { name: 'Shell', how: 'esc', kind: { box: true }, keys: true, add: () => { const p = window.partcraft, P = p.P; p.commit('Shell', () => P.addFeature(p.part, 'shell', { faces: [{ name: p.part.features[1].id + '.end' }], t: 3 })); } },
    { name: 'Fillet', how: 'click', kind: { holes: 5 }, add: () => { const p = window.partcraft, P = p.P, id = p.part.features[1].id; const es = p.regen.edges.filter((e) => e.faces.includes(id + '.end') && e.faces.some((f) => /:c\d/.test(f))).map((e) => ({ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) })); p.commit('Fillet', () => P.addFeature(p.part, 'fillet', { edges: es, r: 0.5 })); } },
    { name: 'Offset face', how: 'esc', fresh: true, kind: { holes: 15 }, add: () => { const p = window.partcraft, P = p.P; p.commit('Offset face', () => P.addFeature(p.part, 'offsetface', { faces: [{ name: p.part.features[1].id + '.end' }], distance: 3 })); } },
    { name: 'Pattern', how: 'click', kind: { post: true }, add: () => { const p = window.partcraft, P = p.P; p.commit('Pattern', () => P.addFeature(p.part, 'lpattern', { seeds: [p.part.features[1].id], count: 900, spacing: 8, dir: { kind: 'world', axis: 'x' } })); } },
    { name: 'Edit of step 2', how: 'esc', fresh: true, kind: { post: true, pattern: 900 }, edit: true, add: () => { const p = window.partcraft; p.commit('Depth', () => { p.part.features[1].depth = 14; }); } },
  ];
  for (const c of CASES) {
    if (ARGS.includes('--only') && !c.name.startsWith(ARGS[ARGS.indexOf('--only') + 1])) continue;
    try {
      if (c.fresh) await reopen();   // the engine's worker is still starting when the step is added: a long build whatever the computer
      await load(c.kind);
      const before = await vol(), nBefore = await pc(() => window.partcraft.part.features.length);
      const t0 = Date.now();
      await pc(c.add);
      // the add-on's warm engine builds a small Shell in under a second: then there is no Stop to press. So does the mesh kernel since
      // s-3329 (its Shell of this box took seconds before): the Stop and Esc checks then run on the other cases and in the add-on's pass.
      if (c.name === 'Shell' && !(await Promise.race([stopShown().then(() => true), built().then(() => false)]))) {
        ok(Math.abs(await vol() - before) > 1e-6 && !await page.locator('[data-stop-build]').isVisible(), `${c.name}: built in under a second, no Stop shown (volume ${(await vol()).toFixed(1)})`);
        continue;
      }
      await stopShown();
      await page.waitForFunction(() => /^Building .+ \(step \d+ of \d+\)…$/.test((document.querySelector('[data-status]')?.textContent || '').trim()), null, { timeout: 30000 });
      const line = await status();
      ok(true, `${c.name}: after ${((Date.now() - t0) / 1000).toFixed(1)} s "${line}" beside Stop`);
      if (c.keys) {
        const cv = page.locator('canvas:visible').first(), a = await cv.screenshot(), bb = await cv.boundingBox();
        await page.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5); await page.mouse.down({ button: 'middle' });
        await page.mouse.move(bb.x + bb.width * 0.7, bb.y + bb.height * 0.6, { steps: 8 }); await page.mouse.up({ button: 'middle' });
        ok(!a.equals(await cv.screenshot()), `${c.name}: the view still turns or moves while it builds`);
        await h.shot(`build-stop-${addon ? 'addon' : 'mesh'}-running`);
        await pc(() => { const i = document.createElement('input'); i.id = 'mw1349-in'; document.body.append(i); i.focus(); });
        await page.keyboard.press('Escape');
        ok(await page.locator('[data-stop-build]').isVisible(), 'Esc in a text box does not stop the build');
        await pc(() => { document.querySelector('#mw1349-in').remove(); const d = document.createElement('dialog'); d.id = 'mw1349-dlg'; d.textContent = 'x'; document.body.append(d); d.showModal(); });
        await page.keyboard.press('Escape');
        ok(await page.locator('[data-stop-build]').isVisible(), 'Esc on a dialog does not stop the build');
        await pc(() => document.querySelector('#mw1349-dlg')?.remove());
      }
      const name = await pc(() => (/^Building (.+) \(step/.exec(document.querySelector('[data-status]').textContent.trim()) || [])[1] || null);
      if (c.how === 'esc') await page.keyboard.press('Escape'); else await page.click('[data-stop-build]');
      await stopGone();
      await page.waitForTimeout(400);
      const said = await status();
      const marked = await pc(() => { const id = document.querySelector('[data-retry-stopped]')?.dataset.retryStopped; return window.partcraft.part.features.find((f) => f.id === id)?.name || null; });
      ok(said === `Build stopped at ${marked}. The part is as it was. Retry builds it again; Undo takes the step back.`, `${c.name}: ${c.how === 'esc' ? 'Esc' : 'Stop'} → "${said}"`);
      ok(await marks() === 1 && !!marked, `${c.name}: one step marked with Retry: ${marked} (the engine was on ${name})`);
      ok(await page.locator('.pc-node-flag').filter({ hasText: /stopped/i }).count() === 1, `${c.name}: its history row says stopped`);
      ok(Math.abs(await vol() - before) < 1e-6, `${c.name}: the part on screen is the one from before (${(await vol()).toFixed(1)})`);
      await h.shot(`build-stop-${addon ? 'addon' : 'mesh'}-${c.name.toLowerCase().replace(/\W+/g, '-')}`);
      // Retry builds it (a build too long for a test run is stopped again, which is noted)
      await page.click('[data-retry-stopped]');
      const t1 = Date.now();
      const done = await pc(() => Promise.race([window.partcraft.built().then(() => true), new Promise((r) => setTimeout(() => r(false), 45000))]));
      if (done) {
        await built();
        const r = await pc(() => [...window.partcraft.regen.results.values()].map((x) => x.status).join());
        // the add-on leaves out, and asks about, a step that would turn an exact part into triangles (Offset face): that is its answer
        const held = addon && await pc(() => !!window.partcraft.regen.krn?.held?.length);
        ok(await marks() === 0 && (held || Math.abs(await vol() - before) > 1e-6) && !/error/.test(r), `${c.name}: Retry builds it (${((Date.now() - t1) / 1000).toFixed(1)} s, volume ${(await vol()).toFixed(1)}, ${r})`);
      } else {
        ok(await page.locator('[data-stop-build]').isVisible(), `${c.name}: Retry builds again (still building after 45 s: stopped again)`);
        await page.click('[data-stop-build]'); await stopGone();
      }
      // Undo takes the step back and builds clean
      await pc(() => document.activeElement?.blur?.());
      await page.keyboard.press('Control+z');
      await built();
      ok(await marks() === 0 && Math.abs(await vol() - before) < 1e-6 && await pc(() => window.partcraft.part.features.length) === nBefore, `${c.name}: Undo builds clean, as before the step (${(await vol()).toFixed(1)})`);
      // Undo right after a Stop (no Retry in between)
      if (c.keys) {
        await reopen(); await load(c.kind);   // a fresh page: the engine is starting again, so the build is long on any engine
        await pc(c.add); await stopShown(); await page.keyboard.press('Escape'); await stopGone();
        await pc(() => document.activeElement?.blur?.());
        await page.keyboard.press('Control+z'); await built();
        ok(await marks() === 0 && Math.abs(await vol() - before) < 1e-6 && await pc(() => window.partcraft.part.features.length) === nBefore, `${c.name}: Undo right after Stop takes the step back and builds clean`);
      }
    } catch (err) {
      ok(false, `${c.name}: ${String(err.message || err).split('\n')[0]} [status "${await status()}"]`);
      await h.shot(`build-stop-fail-${c.name.replace(/\W+/g, '-')}`);
      await reopen();
    }
  }
  const bad = h.problems.filter((p) => !/status of 429|stopped/i.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
  console.log(`  pass summary (${addon ? 'Exact Solids add-on' : 'mesh'}): ${n - bad0} ok, ${bad0} failed`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const passes = ARGS.includes('--addon') ? [true] : ARGS.includes('--mesh') ? [false] : [false, true];
  for (const [i, addon] of passes.entries()) {
    const h = await startHarness({ ...cliArgs(), exact: false });
    try { await run(h, { addon }); } catch (err) { await h.failed(err); }
    if (i === passes.length - 1) await h.finish();
    await h.browser.close();
  }
}
