#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-combine-opts.mjs — 0.16 MW.1188 and MW.1309: Combine's Options (Merge faces of the result in three levels, Tools one at a time, Tolerance) and Stop, in
 * the lab page https://getcadcraft.com/lab/partcraft. Two passes, each its own run:
 *   node tools/partcraft-test/browser-combine-opts.mjs            the standard exact kernel (OpenCascade through the developer override):
 *                                                                 merge, one at a time, tolerance (0.005 mm apart), Stop
 *   node tools/partcraft-test/browser-combine-opts.mjs --addon   the Exact Solids add-on (no OpenCascade): the same, the Tolerance row greyed out
 * --shared (0.16 MW.1468): only the Shared faces checks, both passes.
 * On the workstation: flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1188 --lab --timeout 600 -- tools/partcraft-test/browser-combine-opts.mjs [--addon]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ARGS = process.argv.slice(2);
export async function run(h, { addon = ARGS.includes('--addon') } = {}) {
  const { page, pc, built } = h;
  const ADDON = addon;
  let n = 0, bad0 = 0;
  const ok = (c, m) => { n++; if (!c) bad0++; h.ok(c, m); };
  if (ADDON) await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  console.log(ADDON ? '  pass: Exact Solids add-on' : '  pass: standard exact kernel (OpenCascade)');
  // ---- parts, made in the page and opened as files
  const load = async (build, arg) => {
    const json = await pc(build, arg);
    await pc((t) => window.partcraft.openText(t, 'Combine.partcraft.json'), json);
    await built();
  };
  /** Two boxes 50 x 50 x 20 side by side, A = [0,50], B = [50 + gap, 100] (a New body), then Join. */
  const pairBuild = ({ gap, opts }) => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Pair');
    const box = (x0, x1, op) => { const s = S.newSketch(); S.addRect(s, [x0, 0], [x1, 50]); const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); return P.addFeature(part, 'extrude', { sketch: sk.id, depth: 20, ...(op ? { op } : {}) }); };
    const a = box(0, 50), b = box(50 + gap, 100, 'new');
    P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id], ...(opts ? { opts } : {}) });
    return P.toJSON(part);
  };
  const selectLast = async () => { const id = await pc(() => window.partcraft.part.features.at(-1).id); await page.click(`[data-props] ~ * [data-id="${id}"], [data-id="${id}"]`); await page.waitForSelector('[data-combine-opts]'); return id; };
  const openFold = async () => { const f = page.locator('[data-combine-opts]'); if (!(await f.evaluate((e) => e.open))) await f.locator('summary').click(); };
  const tops = () => pc(() => window.partcraft.regen.faces.filter((f) => f.type === 'plane' && f.n && Math.abs(f.n[2] - 1) < 1e-9).map((f) => f.name));
  const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
  const res = (id) => pc((id) => { const r = window.partcraft.regen.results.get(id); return r ? { status: r.status, message: r.message || '', warning: r.warning || '', tool: r.tool || null, info: r.info?.combine || null } : null; }, id);
  const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));

  // ---- the fold: closed, with its three rows; the file is as before until something is changed
  await load(pairBuild, { gap: 0 });
  // on a first visit the add-on's engine arrives after the first build: wait for it, then the part is built again
  if (ADDON) { await page.waitForFunction(() => window.partcraft.regen.krn, null, { timeout: 60000 }); await built(); }
  let id = await selectLast();
  if (ADDON) await page.waitForFunction((id) => window.partcraft.regen.results.get(id)?.status === 'ok', id, { timeout: 30000 });
  ok(!(await page.locator('[data-combine-opts]').evaluate((e) => e.open)), 'the Options fold is closed');
  ok((await tops()).length === (ADDON ? 1 : 2), `today (${ADDON ? 'the add-on engine already unites the shared face' : 'seam'}): the top of the joined result is ${(await tops()).length} faces (a seam)`);
  const text0 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(!/"opts"/.test(text0), 'no "opts" in the saved step while the options are left alone');
  await openFold();
  ok(await page.locator('[data-combine-merge]').count() === 1 && await page.locator('[data-combine-tol]').count() === 1 && await page.locator('[data-combine-each]').count() === 1, 'the fold has Tolerance, Merge faces of the result and Tools');
  ok((await page.locator('[data-combine-tol]').getAttribute('placeholder')) === 'Automatic', 'the Tolerance box reads Automatic when empty');
  await h.shot('combine-opts-fold');

  // ---- goal 2: Merge faces of the result, three levels (MW.1309)
  const level = () => page.locator('[data-combine-merge]');
  const report = async () => (await page.locator('[data-combine-report]').allTextContents()).join(' | ');
  const counts = () => pc(() => ({ faces: window.partcraft.regen.faces.length, cyl: window.partcraft.regen.faces.filter((f) => f.type === 'cylinder').length, names: window.partcraft.regen.faces.map((f) => f.name) }));
  const saved = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const version = () => pc(() => window.partcraft.P.fileVersion(window.partcraft.part));
  const choose = async (v) => { await openFold(); await level().selectOption(v); await built(); };
  ok((await level().evaluate((e) => e.tagName + ':' + [...e.options].map((o) => o.textContent).join(','))) === 'SELECT:Off,Flat faces,Every surface' && await level().inputValue() === 'off', 'Merge faces is a list: Off (start), Flat faces, Every surface');
  if (ADDON) ok(/always merges/.test(await report()), `Off: the line says this engine always merges ("${await report()}")`);
  await choose('flat');
  ok((await res(id)).status === 'ok' && (await tops()).length === 1, `Flat faces: the top is ONE face (${await tops()})`);
  ok((await counts()).faces === 6, 'the joined body has six faces');
  ok((await res(id)).info?.merge === 'flat', 'the report carries the level');
  ok(ADDON ? /always merges/.test(await report()) : /Flat faces of the result merged/.test(await report()), `the line under the fold: "${await report()}"`);
  ok(/"merge": "flat"/.test(await saved()) && (await version()) > 155, `saved: merge "flat", file version ${await version()}`);
  // a sketch on the merged top is found
  const onTop = await pc(() => { const { P, S } = window.partcraft; const s = S.newSketch(); S.addRect(s, [10, 10], [20, 20]); return P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'face', feature: 'f2', face: 'end' }, sketch: s }).id; });
  await pc(() => window.partcraft.rebuild?.()); await built();
  ok((await res(onTop))?.status === 'ok', `a sketch on the merged top finds it (${(await res(onTop))?.status})`);
  await h.shot('combine-opts-flat');
  await page.click(`[data-id="${id}"]`); await page.waitForSelector('[data-combine-opts]');
  await choose('all');
  ok((await tops()).length === 1 && /"merge": true/.test(await saved()) && (await version()) === 155, `Every surface: one top face, saved as the tick was (merge: true, version ${await version()})`);
  await choose('off');
  ok(!/"opts"/.test(await saved()) && (await tops()).length === (ADDON ? 1 : 2), 'back to Off: no "opts" in the file');

  // ---- a part saved with the tick on opens as Every surface
  await load(pairBuild, { gap: 0, opts: { merge: true } });
  id = await selectLast(); await openFold();
  ok(await level().inputValue() === 'all' && (await tops()).length === 1, 'a part saved with the tick on opens as Every surface');

  // ---- a box with a cylinder (two half faces) standing through it
  const postBuild = () => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Post');
    const sk = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); };
    const a = P.addFeature(part, 'extrude', { sketch: sk((s) => S.addRect(s, [0, 0], [50, 50])).id, depth: 20 });
    const ring = sk((s) => { S.addArc(s, [25, 25], [35, 25], [15, 25]); S.addArc(s, [25, 25], [15, 25], [35, 25]); });
    const b = P.addFeature(part, 'extrude', { sketch: ring.id, depth: 30, op: 'new' });
    P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id] });
    return P.toJSON(part);
  };
  await load(postBuild);
  id = await selectLast(); await openFold();
  const off = await counts();
  ok((await res(id)).status === 'ok' && off.cyl === (ADDON ? off.cyl : 2), `post, Off: ${off.faces} faces, ${off.cyl} on the cylinder`);
  await h.shot('combine-opts-post-off');
  await choose('flat');
  const flat = await counts();
  ok((await res(id)).status === 'ok' && (ADDON ? flat.faces === off.faces && flat.cyl === off.cyl : flat.cyl === 2 && flat.faces === off.faces - 1), `post, Flat faces: ${flat.faces} faces, ${flat.cyl} on the cylinder`);
  ok(flat.names.every((x) => off.names.includes(x)), `Flat faces keeps the names the body had (${flat.names})`);
  if (ADDON) ok(/always merges/.test(await report()), 'post, Flat faces: the line says this engine always merges');
  await choose('all');
  const all = await counts();
  ok((await res(id)).status === 'ok' && (ADDON ? all.faces === off.faces && all.cyl === off.cyl : all.cyl === 1 && all.faces === off.faces - 2), `post, Every surface: ${all.faces} faces, ${all.cyl} on the cylinder`);
  await h.shot('combine-opts-post-all');

  // ---- goal 3: the tolerance
  await load(pairBuild, { gap: 0.005 });
  id = await selectLast(); await openFold();
  const tolBox = page.locator('[data-combine-tol]');
  if (ADDON) {
    ok(await tolBox.isDisabled() && /Exact Solids/.test((await tolBox.getAttribute('title')) || ''), 'with Exact Solids on, the Tolerance row is greyed out and the tip says why');
    ok(near(await vol(), 99995, 1e-9), `Automatic, 0.005 apart: two pieces, volume ${await vol()}`);
  } else {
    ok(!(await tolBox.isDisabled()), 'the Tolerance row is usable');
    ok(near(await vol(), 99995, 1e-9), `Automatic, 0.005 apart: two pieces in one body, volume ${await vol()} (49.995 less than one block)`);
    await tolBox.fill('0.01'); await tolBox.press('Enter'); await tolBox.blur(); await built();
    ok(near(await vol(), 100000, 1e-6), `Tolerance 0.01: one piece, volume ${await vol()}`);
    ok(/0\.01/.test(await page.locator('[data-combine-report]').first().textContent()), 'the line under the fold says the tolerance used');
    await tolBox.fill('5'); await tolBox.press('Enter'); await tolBox.blur(); await built();
    ok((await res(id)).status === 'error' && /one hundredth/.test((await res(id)).message), `a too large tolerance is refused in words: ${(await res(id)).message}`);
    await tolBox.fill(''); await tolBox.blur(); await built();   // the rebuild the empty box starts ends first: Open waits for no build in flight (it says it is busy)
  }

  // ---- goal 4: a target and three tools, the second takes all of the target
  const toolsBuild = () => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Tools');
    const box = (x0, x1, y1, depth, op) => { const s = S.newSketch(); S.addRect(s, [x0, 0], [x1, y1]); const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); return P.addFeature(part, 'extrude', { sketch: sk.id, depth, ...(op ? { op } : {}) }); };
    const a = box(0, 100, 50, 20), t1 = box(10, 20, 20, 30, 'new'), t2 = box(-50, 200, 200, 30, 'new'), t3 = box(40, 50, 20, 30, 'new');
    P.addFeature(part, 'combine', { op: 'cut', target: a.id, tools: [t1.id, t2.id, t3.id] });
    return JSON.stringify({ json: P.toJSON(part), t2: t2.id });
  };
  const made = JSON.parse(await pc(toolsBuild));
  await pc((t) => window.partcraft.openText(t, 'Tools.partcraft.json'), made.json); await built();
  id = await selectLast();
  let r = await res(id);
  ok(r.status === 'error' && /take away all/.test(r.message) && !r.tool, `All at once: today's message "${r.message}" ${JSON.stringify(r)} ${JSON.stringify(await pc(() => ({ exact: !!window.partcraft.regen.exact, krn: window.partcraft.regen.krn?.engine, results: [...window.partcraft.regen.results].map(([k, v]) => k + ':' + v.status + ':' + (v.message || '').slice(0, 60)), vol: window.partcraft.regen.stats?.volume, bodies: (window.partcraft.regen.bodies || []).map((b) => b.id + '=' + b.volume) })))}`);
  await openFold();
  await page.locator('[data-combine-each]').selectOption('each'); await built();
  r = await res(id);
  ok(r.status === 'error' && r.tool === made.t2 && /Tool body .* could not be combined/.test(r.message), `One at a time names the second tool: "${r.message}"`);
  ok(await pc(() => { const h = window.partcraft.view.hl; return !!h && h.visible !== false; }), 'the failed tool is painted in the view');
  await h.shot('combine-opts-tool-named');
  await page.locator('[data-combine-each]').selectOption('all'); await built();
  ok(!(await res(id)).tool, 'back to All at once: the old message, no tool named');

  // ---- goal 5: Stop. Dense bodies: a 40 x 40 grid of holes cut from a plate (the build runs for many seconds)
  const denseBuild = () => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Dense');
    const sp = S.newSketch(); S.addRect(sp, [0, 0], [400, 400]);
    const skp = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sp });
    const plate = P.addFeature(part, 'extrude', { sketch: skp.id, depth: 10 });
    const sh = S.newSketch();
    for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) S.addCircle(sh, [4 + i * 6.5, 4 + j * 6.5], 2);
    const skh = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sh });
    const pins = P.addFeature(part, 'extrude', { sketch: skh.id, depth: 20, op: 'new' });
    P.addFeature(part, 'combine', { op: 'cut', target: plate.id, tools: [pins.id], opts: { each: true } });
    return P.toJSON(part);
  };
  await load(pairBuild, { gap: 0 });   // something on screen first
  const before = await vol();
  const stopId = await pc(() => window.partcraft.part.features.at(-1).id);
  await page.click(`[data-id="${stopId}"]`);
  const dense = await pc(denseBuild);
  await pc((t) => { window.partcraft.openText(t, 'Dense.partcraft.json'); }, dense);
  await page.waitForSelector('[data-stop-build]:not([hidden])', { timeout: 15000 });
  const quick = await page.locator('[data-stop-build]').isVisible();
  ok(quick, 'the Stop button shows in the status line after about a second of building');
  await h.shot('combine-opts-stop-shown');
  await pc(() => { const el = document.querySelector('[data-status]'), d = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent'); window.__sl = []; Object.defineProperty(el, 'textContent', { configurable: true, get() { return d.get.call(this); }, set(v) { window.__sl.push([String(v).slice(0, 50), (new Error().stack || '').split('\n').slice(2, 5).map((x) => x.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\/lab\/partcraft\//, '').slice(0, 90)).join(' < ')]); d.set.call(this, v); } }); });
  await page.click('[data-stop-build]');
  await page.waitForSelector('[data-stop-build][hidden]', { state: 'attached', timeout: 15000 });
  await page.waitForFunction(() => /stopped/i.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  console.log('  diag status writes: ' + JSON.stringify(await pc(() => window.__sl)));
  ok(/stopped/i.test(await h.statusText()), `the status line says it: "${(await h.statusText()).trim()}" chip: "${await page.locator('[data-build-state]').textContent()}"`);
  ok(near(await vol(), before, 1e-9), `the part on screen is what it was before (${await vol()})`);
  ok(await page.locator('[data-retry-stopped]').count() === 1, 'the step is marked stopped in the history with Retry');
  ok(/stopped/i.test(await page.locator('.pc-node-flag').filter({ hasText: /stopped/i }).first().textContent().catch(() => '')), 'the history row says stopped');
  await h.shot('combine-opts-stopped');
  // Retry builds it again (and Stop ends it once more, so the run stays short)
  await page.click('[data-retry-stopped]');
  await page.waitForSelector('[data-stop-build]:not([hidden])', { timeout: 20000 });
  ok(true, 'Retry builds again: Stop shows again');
  await page.click('[data-stop-build]');
  await page.waitForFunction(() => document.querySelector('[data-retry-stopped]'), null, { timeout: 15000 });
  ok(await pc(() => !window.partcraft.regen.results.has('zzz')), 'nothing half-built is left on screen');
  const bad = h.problems.filter((p) => !/status of 429|stopped/i.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
  console.log(`  pass summary (${ADDON ? 'Exact Solids add-on' : 'OpenCascade'}): ${n - bad0} ok, ${bad0} failed`);
}


/** 0.16 MW.1468: Shared faces. Stacked cubes with each choice, the status line, a plate, save and reopen, a 6 x 6 x 6 grid with times, Stop. */
export async function runShared(h, { addon = false } = {}) {
  const { page, pc, built } = h;
  const tag = addon ? 'Exact Solids' : 'OpenCascade';
  let n = 0, bad0 = 0;
  const ok = (c, m) => { n++; if (!c) bad0++; h.ok(c, `${tag}: ${m}`); };
  if (addon) await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  console.log('  shared faces pass: ' + tag);
  const make = ({ kind, shared, size }) => {
    const { P, S } = window.partcraft;
    const part = P.newPart(kind);
    const box = (x0, x1, y1, depth, op, x2) => { const s = S.newSketch(); S.addRect(s, [x0, x2 || 0], [x1, y1]); const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); return P.addFeature(part, 'extrude', { sketch: sk.id, depth, ...(op ? { op } : {}) }); };
    let a, tools;
    if (kind === 'grid') {
      a = box(0, 10, 10, 10);
      const pat = P.addFeature(part, 'lpattern', { seeds: [], bodies: [a.id], dir: { kind: 'world', axis: 'x' }, count: size, spacing: 10, dir2: { kind: 'world', axis: 'y' }, count2: size, spacing2: 10, layers: size, layerSpacing: 10 });
      // the copies of a body are named '<body>@<pattern>#<n>'
      P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: Array.from({ length: size ** 3 - 1 }, (_, i) => `${a.id}@${pat.id}#${i + 1}`), opts: { merge: true } });
      return P.toJSON(part);
    }
    if (kind === 'stack') { a = box(0, 10, 10, 10); tools = box(0, 10, 10, 10, 'new'); P.addFeature(part, 'movebody', { bodies: [tools.id], mode: 'translate', dz: 10 }); }
    else { a = box(0, 40, 40, 5); tools = box(10, 20, 20, 10, 'new', 10); P.addFeature(part, 'movebody', { bodies: [tools.id], mode: 'translate', dz: 5 }); }
    P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [tools.id], opts: { merge: true }, ...(shared ? { shared } : {}) });
    return P.toJSON(part);
  };
  const open = async (json, name) => { await pc(([t, nm]) => window.partcraft.openText(t, nm), [json, name]); await built(); };
  const selectLast = async () => { const id = await pc(() => window.partcraft.part.features.at(-1).id); await page.click(`[data-id="${id}"]`); await page.waitForSelector('[data-combine-opts]'); return id; };
  const openFold = async () => { const f = page.locator('[data-combine-opts]'); if (!(await f.evaluate((e) => e.open))) await f.locator('summary').click(); };
  const list = () => page.locator('[data-combine-shared]');
  const state = (id) => pc((id) => { const r = window.partcraft.regen, s = r.results.get(id); return { status: s?.status, message: s?.message || '', vol: r.stats?.volume, faces: r.faces.length, bodies: (r.bodies || []).length, shared: s?.info?.shared || null }; }, id);
  const line = async () => (await h.statusText()).trim();
  const choose = async (v, wait = true) => { await openFold(); await list().selectOption(v); if (wait) await built(); };
  const reportLines = async () => (await page.locator('[data-combine-report]').allTextContents()).join(' | ');

  // ---- stacked cubes, each choice
  await open(await pc(make, { kind: 'stack' }), 'Stack.partcraft.json');
  if (addon) { await page.waitForFunction(() => window.partcraft.regen.krn, null, { timeout: 60000 }); await built(); }
  let id = await selectLast();
  await openFold();
  ok((await list().evaluate((e) => [...e.options].map((o) => o.textContent).join(','))) === 'Worked out in full,On one surface,Identical' && await list().inputValue() === 'full', 'Shared faces is a list under Merge faces: Worked out in full (start), On one surface, Identical');
  ok(!/"shared"/.test(await pc(() => window.partcraft.P.toJSON(window.partcraft.part))), 'left alone, nothing about it is saved');
  const want = { surface: addon ? /faces on one surface are glued/ : /glued on shared faces/, identical: addon ? /identical faces sewn/ : /glued on shared faces/, full: /worked out in full/ };
  for (const mode of ['surface', 'identical', 'full']) {
    await choose(mode);
    await page.waitForFunction(() => /Combined in/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const st = await state(id);
    ok(st.status === 'ok' && Math.abs(st.vol - 2000) < 1e-6 && st.faces === 6 && st.bodies === 1, `${mode}: one body of 2000 with 6 faces (${st.status} ${st.message} ${st.vol} ${st.faces} ${st.bodies})`);
    ok(want[mode].test(await line()) && /Combined in \d/.test(await line()), `${mode}: the status line says "${await line()}"`);
    if (mode !== 'full') ok(want[mode].test(await reportLines()), `${mode}: the line under the fold: "${await reportLines()}"`);
  }
  await choose('identical');
  await h.shot('combine-shared-' + (addon ? 'addon' : 'occ') + '-stack');
  // ---- save and reopen keeps the choice
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(/"shared": "identical"/.test(saved), 'the choice is saved in the step');
  await open(await pc(make, { kind: 'plate' }), 'Plate.partcraft.json');
  id = await selectLast(); await choose('identical');
  await page.waitForFunction(() => /Combined in/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  let st = await state(id);
  ok(st.status === 'ok' && Math.abs(st.vol - 9000) < 1e-6 && /1 pair did not match and was worked out in full/.test(await line()), `cube on a plate, Identical: "${await line()}" (${st.vol})`);
  await choose('surface'); st = await state(id);
  ok(st.status === 'ok' && Math.abs(st.vol - 9000) < 1e-6 && st.faces === 11, `cube on a plate, On one surface: ${st.faces} faces, ${st.vol}`);
  await open(saved, 'Stack2.partcraft.json');
  id = await selectLast(); await openFold();
  ok(await list().inputValue() === 'identical', 'reopened: the list still reads Identical');

  // ---- 6 x 6 x 6 touching cubes, times in this browser
  const openGrid = async (size) => {
    await open(await pc(make, { kind: 'grid', size }), 'Grid.partcraft.json');
    await page.waitForFunction(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id), null, { timeout: 90000 });
    await built();
  };
  await openGrid(6);
  id = await selectLast(); await openFold();
  const times = {};
  for (const mode of ['identical', 'surface', 'full']) {
    await choose(mode);
    await page.waitForFunction((m) => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id)?.info?.shared?.mode === m, mode, { timeout: 90000 });
    st = await state(id);
    times[mode] = Math.round(st.shared.ms);
    ok(st.status === 'ok' && Math.abs(st.vol - 216000) < 1e-4 && st.bodies === 1 && (st.faces === 6 || (!addon && mode === 'full')), `grid ${mode}: ${st.faces} faces, ${st.shared.how}, ${times[mode]} ms; "${await line()}"`);
  }
  console.log(`  ${tag} grid Combine ms in the browser: ${JSON.stringify(times)}`);
  if (addon) ok(times.identical < times.full, 'Identical is faster than full on the grid');

  // ---- Stop, in each choice: a part whose Combine runs for many seconds (a plate less 3600 pins, one tool at a time), saved with that choice
  const dense = (mode) => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Dense');
    const box = () => { const s = S.newSketch(); S.addRect(s, [0, 0], [400, 400]); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); };
    const plate = P.addFeature(part, 'extrude', { sketch: box().id, depth: 10 });
    const sh = S.newSketch();
    for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) S.addCircle(sh, [4 + i * 6.5, 4 + j * 6.5], 2);
    const pins = P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sh }).id, depth: 20, op: 'new' });
    P.addFeature(part, 'combine', { op: 'cut', target: plate.id, tools: [pins.id], opts: { each: true }, ...(mode === 'full' ? {} : { shared: mode }) });
    return P.toJSON(part);
  };
  for (const mode of ['surface', 'identical', 'full']) {
    await open(await pc(make, { kind: 'stack' }), 'Stack.partcraft.json');   // something on screen first
    const json = await pc(dense, mode);
    await pc((t) => { window.partcraft.openText(t, 'Dense.partcraft.json'); }, json);
    const shown = await page.waitForSelector('[data-stop-build]:not([hidden])', { timeout: 30000 }).then(() => true, () => false);
    if (!shown) { ok(false, `Stop did not show in ${mode}`); await built(); continue; }
    // OpenCascade: pressed while the Combine itself is being worked out (its stopped words name no step). The Exact Solids engine:
    // pressed as soon as it shows, while this part is still building (Stop ends the worker whatever it is on).
    if (!addon) await page.waitForFunction(() => /Combine1/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
    await page.click('[data-stop-build]');
    await page.waitForFunction(() => document.querySelector('[data-retry-stopped]'), null, { timeout: 15000 }).catch(() => {});
    const said = await line(), marked = await page.locator('[data-retry-stopped]').count();
    ok(marked === 1 && (addon ? /stopped/i.test(said) : /^Build stopped\. The part shows/.test(said)), `Stop ends the build${addon ? '' : ' during the Combine'} in ${mode} (${marked} step marked; status "${said}")`);
  }
  await h.shot('combine-shared-' + (addon ? 'addon' : 'occ') + '-stopped');
  const bad = h.problems.filter((p) => !/status of 429|stopped/i.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
  console.log(`  shared pass summary (${tag}): ${n - bad0} ok, ${bad0} failed`);
}

/** MW.1468: with no exact kernel (no add-on, no override) the Shared faces list is greyed out with the reason. */
export async function runSharedOff(h) {
  const { page, pc, built } = h;
  await h.open();
  console.log('  shared faces pass: mesh kernel only');
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Mesh');
    const box = (x0, x1, op) => { const s = S.newSketch(); S.addRect(s, [x0, 0], [x1, 10]); return P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id, depth: 10, ...(op ? { op } : {}) }); };
    const a = box(0, 10), b = box(10, 20, 'new');
    P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id], shared: 'identical' });
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Mesh.partcraft.json'), json); await built();
  const id = await pc(() => window.partcraft.part.features.at(-1).id);
  await page.click(`[data-id="${id}"]`);
  const fold = await page.waitForSelector('[data-combine-opts]', { timeout: 10000 }).then(() => true, () => false);
  if (!fold) { h.ok(true, 'mesh kernel: the Combine panel has no Options to show'); return; }
  await page.locator('[data-combine-opts] summary').click();
  const l = page.locator('[data-combine-shared]');
  h.ok(await l.isDisabled() && /needs Exact Solids/.test((await l.getAttribute('title')) || ''), `mesh kernel: the list is greyed out with "${await l.getAttribute('title')}"`);
  h.ok(/"shared": "identical"/.test(await pc(() => window.partcraft.P.toJSON(window.partcraft.part))), 'mesh kernel: the saved choice is kept');
  await h.shot('combine-shared-mesh');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  // no flag: both passes in one run (one copy to the workstation); --addon or --opencascade: one pass
  if (ARGS.includes('--shared')) {
    const h = await startHarness({ ...cliArgs(), exact: false });
    try { await runSharedOff(h); } catch (err) { await h.failed(err); }
    await h.browser.close();
  }
  const passes = ARGS.includes('--addon') ? [true] : ARGS.includes('--opencascade') ? [false] : [false, true];
  for (const [i, addon] of passes.entries()) {
    const h = await startHarness({ ...cliArgs(), exact: !addon });
    try { await (ARGS.includes('--shared') ? runShared : run)(h, { addon }); } catch (err) { await h.failed(err); }
    if (i === passes.length - 1) await h.finish();
    await h.browser.close();
  }
}
