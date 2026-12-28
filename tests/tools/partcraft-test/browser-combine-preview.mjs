#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-combine-preview.mjs — 0.16 MW.1152: the Combine preview and the ready shapes' Cut/Intersect colors in the lab page
 * https://getcadcraft.com/lab/partcraft (Exact Solids). A block 40 x 40 x 20 and a cylinder of diameter 20 through it (a new body).
 * On the workstation: flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1152 --lab --timeout 600 -- tools/partcraft-test/browser-combine-preview.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, shot, nearRel } = h;
  const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await page.waitForTimeout(500); };
  const nFeat = () => pc(() => window.partcraft.part.features.length);
  const undoOff = () => page.evaluate(() => !!document.querySelector('[data-cmd="undo"]')?.disabled);
  const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
  const nBodies = () => pc(() => window.partcraft.regen.bodies.length);
  const prev = () => pc(() => { const i = window.partcraft.view.previewInfo; return i ? { tris: i.tris, kinds: { ...i.kinds } } : { tris: 0, kinds: {} }; });
  const waitPrev = async (kind) => { await page.waitForFunction((k) => (window.partcraft.view.previewInfo?.kinds?.[k] || 0) > 0, kind, { timeout: 5000 }).catch(() => {}); return prev(); };
  const choose = async (label, v) => { await page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::select[1]').selectOption(v); };
  const title = () => pc(() => document.title);
  await pc(() => window.partcraft.exactReady());
  const json = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Prev');
    const a = S.newSketch(); S.addRect(a, [-20, -20], [20, 20]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const c = S.newSketch(); S.addCircle(c, [0, 0], 10);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: c });
    P.addFeature(part, 'extrude', { sketch: s2.id, op: 'new', end: 'blind', depth: 30, two: true, depth2: 30 });
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Prev.partcraft.json'), json);
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  const bodies = await pc(() => window.partcraft.regen.bodies.map((b) => ({ id: b.id, v: b.volume })));
  ok(bodies.length === 2, 'two bodies: ' + JSON.stringify(bodies));
  const vBlock = 40 * 40 * 20, vCyl = Math.PI * 100 * 60, vIn = Math.PI * 100 * 20;

  console.log('\n== goal 1: the panel with Apply and Cancel, no step yet');
  const n0 = await nFeat(), u0 = await undoOff(), t0 = await title();
  await menu('combine');
  await page.waitForSelector('[data-combine-apply]');
  ok((await nFeat()) === n0, `no step in the history while the preview is open (${n0} features)`);
  ok((await undoOff()) === u0, 'the Undo button state did not change');
  ok(await page.locator('[data-combine-cancel]').count() === 1 && await page.locator('[data-props] label', { hasText: 'Operation' }).count() > 0, 'Apply and Cancel at the foot of the panel, Operation above');
  ok(/Keep the tool bodies/.test(await page.textContent('[data-props]')), 'Keep the tool bodies is in the panel');
  ok((await title()) === t0, 'the title does not show the part as changed');
  const target = await pc(() => window.partcraft.bodiesDraft?.f?.target ?? null);
  let p = await waitPrev('added');
  ok(p.kinds.added > 0 && !p.kinds.removed, `Join: green piece drawn (${p.kinds.added} triangles)`);
  await shot('combine-preview-join');

  console.log('\n== goal 2: Cut and Intersect');
  await choose('Operation', 'cut');
  p = await waitPrev('removed');
  ok(p.kinds.removed > 0 && !p.kinds.added, `Cut: red piece drawn (${p.kinds.removed} triangles)`);
  ok((await nFeat()) === n0, 'still no step');
  await shot('combine-preview-cut');
  await choose('Operation', 'intersect');
  p = await waitPrev('kept');
  ok(p.kinds.kept > 0 && p.kinds.removed > 0, `Intersect: blue kept ${p.kinds.kept}, faint rest ${p.kinds.removed}`);
  await shot('combine-preview-intersect');

  console.log('\n== goal 3: another target follows within a quarter second');
  await choose('Operation', 'cut');
  await waitPrev('removed');
  const before = (await prev()).kinds.removed;
  const other = await pc(() => { const d = window.partcraft.regen.bodies.map((b) => b.id); return d; });
  const cur = await pc(() => window.partcraft.bodiesDraft.f.target);
  const tick = (id) => page.locator(`[data-props] [data-bodies="targets"] [data-body="${id}"] input`).click();   // MW.1779: the targets are a tick list
  const next = other.find((id) => id !== cur);
  const t1 = Date.now();
  await tick(next); await tick(cur);
  await page.waitForFunction((b) => (window.partcraft.view.previewInfo?.kinds?.removed || 0) !== b, before, { timeout: 3000 }).catch(() => {});
  const ms = Date.now() - t1;
  console.log('  preview followed the target in ' + ms + ' ms');
  ok(ms < 1500, `the preview followed the new target (${ms} ms in the browser, the 250 ms goal is for the compute; see the log)`);
  ok((await nFeat()) === n0 && (await undoOff()) === u0, 'no undo step added by any of it');

  console.log('\n== goal 4: Cancel / Escape');
  await page.locator('[data-combine-cancel]').click();
  ok((await nFeat()) === n0 && (await prev()).tris === 0, 'Cancel: nothing changed, the overlay is gone');
  ok(await page.locator('[data-combine-apply]').count() === 0, 'the panel is closed');
  await menu('combine'); await page.waitForSelector('[data-combine-apply]');
  await page.keyboard.press('Escape');
  ok((await nFeat()) === n0 && (await prev()).tris === 0 && await page.locator('[data-combine-apply]').count() === 0, 'Escape: the same');
  const seeAfter = await pc(() => window.partcraft.view.clearParts?.length ?? 0);
  ok(seeAfter === 0, 'no body is left see-through (' + seeAfter + ')');

  console.log('\n== goal 4: Apply (Cut, keep the tool off): one step, same result as today');
  await menu('combine'); await page.waitForSelector('[data-combine-apply]');
  await choose('Operation', 'cut');
  const tools = await pc(() => window.partcraft.bodiesDraft?.f?.tools ?? []);
  await page.waitForTimeout(400);
  await page.locator('[data-combine-apply]').click();
  await built();
  const f = await pc(() => window.partcraft.part.features.at(-1));
  ok((await nFeat()) === n0 + 1 && f.type === 'combine' && f.op === 'cut', `Apply: one Combine step with Cut (${f.op})`);
  ok(await page.locator('[data-combine-apply]').count() === 0 && (await prev()).tris === 0, 'the preview is gone after Apply');
  const v1 = await vol(), nb1 = await nBodies();
  ok(nb1 === 1, `one body left (${nb1}), volume ${v1}`);
  await pc(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+z'); await built();
  ok((await nFeat()) === n0 && (await nBodies()) === 2, 'one Undo removes the step: two bodies again');

  console.log('\n== goal 6: a ready shape with Cut and Intersect shows red and blue');
  {
    const sj = await pc(() => {
      const { P } = window.partcraft;
      const part = P.newPart('Shp');
      const b = P.addFeature(part, 'shape', { kind: 'box' });
      const c = P.addFeature(part, 'shape', { op: 'cut', kind: 'cylinder', plane: { kind: 'face', feature: b.id, face: 'end' }, at: [5, 3], diameter: 8, height: 10 });
      return JSON.stringify({ part, id: c.id });
    }).then((x) => JSON.parse(x));
    await pc((t) => window.partcraft.openText(t, 'Shp.partcraft.json'), JSON.stringify(sj.part)); await built();
    await pc((id) => window.partcraft.selectFeature(id), sj.id);
    p = await waitPrev('removed');
    ok(p.kinds.removed > 0 && !p.kinds.kept, `Cut shape: red = what it takes away (${p.kinds.removed} triangles)`);
    ok(await page.locator('[data-shape-preview-note]').count() === 1, 'the panel says what the colors mean');
    await shot('combine-preview-shape-cut');
    await choose('Operation', 'intersect'); await built();
    p = await waitPrev('kept');
    ok(p.kinds.kept > 0, `Intersect shape: blue = what stays (${p.kinds.kept} triangles)`);
    await pc(() => { window.partcraft.selectFeature(window.partcraft.part.features[0].id); });
    await page.waitForTimeout(300);
    ok((await prev()).tris === 0, 'the colors go when the panel closes');
  }

  console.log('\n== goal 7: Options off → the step at once');
  await pc(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s.combinePreview = false; localStorage.setItem('partcraft.settings', JSON.stringify(s)); });
  await h.open(); await pc(() => window.partcraft.exactReady());
  await pc((t) => window.partcraft.openText(t, 'Prev.partcraft.json'), json); await built();
  await menu('combine'); await built();
  ok((await nFeat()) === n0 + 1 && await page.locator('[data-combine-apply]').count() === 0, 'option off: the step is made at once, no Apply and Cancel');
  const bad = h.problems.filter((q) => !/status of 429/i.test(q));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
}

/** MW.1779: several target bodies and Keep the original target, through the panel, in the lab page (Exact Solids). */
export async function runTargets(h) {
  const { page, ok, pc, built, shot } = h;
  const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await page.waitForTimeout(500); };
  const choose = async (label, v) => { await page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::select[1]').selectOption(v); };
  const box = (list, id) => page.locator(`[data-props] [data-bodies="${list}"] [data-body="${id}"] input`);
  const tick = async (list, id, on) => { const c = box(list, id); if ((await c.isChecked()) !== on) await c.click(); await page.waitForTimeout(150); };
  const bodies = () => pc(() => window.partcraft.regen.bodies.map((b) => ({ id: b.id, v: b.volume, name: (window.partcraft.part.bodyInfo?.[b.id]?.name) || null })));
  const names = () => pc(() => [...document.querySelectorAll('[data-props] [data-body], [data-body]')].map((e) => e.textContent.trim()).join(' | '));
  const nBodies = () => pc(() => window.partcraft.regen.bodies.length);
  const prev = () => pc(() => ({ ...(window.partcraft.view.previewInfo?.kinds || {}) }));
  const open = async (json) => {
    await pc((t) => window.partcraft.openText(t, 'Targets.partcraft.json'), json); await built();
    const want = JSON.parse(json).features.map((f) => f.id).join();
    await page.waitForFunction((w) => window.partcraft.part.features.map((f) => f.id).join() === w, want, { timeout: 30000 });
    // the add-on's engine arrives after the first build on a first visit: wait for an exact build
    await page.waitForFunction(() => { const { part, regen } = window.partcraft; return regen.krn && part.features.every((f) => f.suppressed || regen.results.get(f.id)); }, null, { timeout: 60000 }); await built();
  };
  const res = () => pc(() => { const f = window.partcraft.part.features.find((g) => g.type === 'combine'); const r = f && window.partcraft.regen.results.get(f.id); return r ? { status: r.status, message: r.message || '' } : null; });
  const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.abs(b);
  await h.open();
  console.log('\n== MW.1779: three boxes and a cylinder through all');
  // A [0,20], B [30,50], C [60,80] along x, each y and z [-10,10]; the tool: a cylinder r 5 along x through `len` mm
  const make = (len) => pc((len) => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Targets');
    for (const [i, x] of [0, 30, 60].entries()) { const s = S.newSketch(); S.addRect(s, [x, -10], [x + 20, 10]); const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); P.addFeature(part, 'extrude', { sketch: sk.id, end: 'mid', depth: 20, ...(i ? { op: 'new' } : {}) }); }
    const c = S.newSketch(); S.addCircle(c, [0, 0], 5);
    const sc = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: c });
    P.addFeature(part, 'extrude', { sketch: sc.id, end: 'mid', depth: 2 * len, op: 'new' });
    return P.toJSON(part);
  }, len);
  const json = await make(100);
  await open(json);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  let b = await bodies();
  ok(b.length === 4, 'four bodies: ' + b.map((x) => x.id + ' ' + x.v.toFixed(0)).join(', '));
  const [A, B, C, T] = b.map((x) => x.id), hole = Math.PI * 25 * 20;
  const version0 = await pc(() => window.partcraft.P.fileVersion(window.partcraft.part));
  // a face color on A, so that the kept original can be seen to take it
  await pc((A) => { const r = window.partcraft.regen; const i = r.faces.findIndex((f, k) => r.faceBody[k] === A && f.type === 'plane' && f.n && f.n[2] > 0.9); const f = r.faces[i]; window.partcraft.part.faceColors = [{ name: f.name, at: f.at || f.center || [10, 0, 10], color: '#cc3300' }]; }, A);
  await menu('combine'); await page.waitForSelector('[data-combine-apply]');
  ok(await page.locator('[data-props] [data-bodies="targets"] input').count() === 4 && await page.locator('[data-props] select[data-target]').count() === 0, 'the target line is a tick list of the four bodies');
  await choose('Operation', 'cut');
  for (const id of [A, B, C]) await tick('targets', id, true);
  await tick('targets', T, false);
  await tick('tools', T, true);
  let f = await pc(() => window.partcraft.bodiesDraft.f);
  ok(f.target === A && JSON.stringify(f.targets) === JSON.stringify([B, C]) && JSON.stringify(f.tools) === JSON.stringify([T]), `ticked: main ${f.target}, more ${f.targets}, tool ${f.tools}`);
  ok(/main target/.test(await page.textContent('[data-props] [data-bodies="targets"]')), 'the first ticked says it is the main target');
  await page.waitForTimeout(500);
  let p = await prev();
  ok(p.removed > 0 && p.tool > 0 && !p.original, 'preview: red where each target is cut, the tool outlined: ' + JSON.stringify(p));
  await page.locator('[data-props] [data-keep-target]').click(); await page.waitForTimeout(500);
  p = await prev();
  ok(p.original > 0, 'preview with Keep the original target: ghosts ' + JSON.stringify(p));
  ok(/untouched copy/.test(await page.textContent('[data-props] [data-keep-target-note]')), 'the note says what keeping does');
  await shot('combine-targets-preview');
  await page.locator('[data-props] [data-keep-target]').click(); await page.waitForTimeout(300);
  await page.locator('[data-combine-apply]').click(); await built();
  b = await bodies();
  ok((await res()).status === 'ok' && b.map((x) => x.id).join() === [A, B, C].join() && b.every((x) => near(x.v, 8000 - hole)), `Cut: three cut bodies with their ids, the tool gone (${b.map((x) => x.id + ' ' + x.v.toFixed(2))}; ${(await res()).message})`);
  await shot('combine-targets-cut');
  // Keep the original, through the step's own panel
  const cid = await pc(() => window.partcraft.part.features.at(-1).id);
  await pc((id) => window.partcraft.selectFeature(id), cid); await page.waitForSelector('[data-props] [data-keep-target]');
  await page.locator('[data-props] [data-keep-target]').click(); await built(); await page.waitForTimeout(400);
  b = await bodies();
  const orig = [A, B, C].map((x) => `${x}@${cid}#1`);
  ok(b.length === 6 && orig.every((id) => near(b.find((x) => x.id === id)?.v, 8000)), `six bodies with the originals (${b.map((x) => x.id)})`);
  const listed = await page.textContent('body');
  ok(/Extrude1 \(original\)/.test(listed) && /Extrude2 \(original\)/.test(listed) && !/copy 1 of Combine/.test(listed), 'the originals are named "(original)"');
  ok(await pc((id) => (window.partcraft.part.faceColors || []).some((c) => c.name.endsWith('@' + id + '#1') && c.color === '#cc3300'), cid), 'the original of A has the face color of A');
  await shot('combine-targets-originals');
  const full = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const v1 = (await bodies()).map((x) => x.id + ':' + x.v.toFixed(4)).join();
  ok((await pc(() => window.partcraft.P.fileVersion(window.partcraft.part))) > version0 && version0 < 270, `file version ${version0} before the step, ${await pc(() => window.partcraft.P.fileVersion(window.partcraft.part))} with it`);
  // a fillet added after the Combine lands on the cut A
  const filleted = await pc((A) => {
    const { P, part, regen } = window.partcraft;
    const mine = new Set(regen.faces.filter((x, i) => regen.faceBody[i] === A).map((x) => x.name));
    const e = regen.edges.find((x) => x.type === 'line' && x.faces?.length === 2 && x.faces.every((n) => mine.has(n)));
    const copy = P.readPart(JSON.parse(P.toJSON(part)));
    P.addFeature(copy, 'fillet', { edges: [{ faces: e.faces, ...(e.mid || e.at ? { at: e.mid || e.at } : {}) }], r: 2 });
    return P.toJSON(copy);
  }, A);
  await open(filleted);
  b = await bodies();
  ok(b.find((x) => x.id === A).v < 8000 - hole - 1 && near(b.find((x) => x.id === orig[0]).v, 8000) && near(b.find((x) => x.id === B).v, 8000 - hole), `a fillet after the Combine is on the cut A (${b.find((x) => x.id === A).v.toFixed(2)}), its original untouched`);
  // suppressed in a configuration: the originals go and a step on one says so
  const sup = await pc(([full, o]) => { const { P } = window.partcraft; const part = P.readPart(JSON.parse(full)); const c = part.features.find((g) => g.type === 'combine'); P.addFeature(part, 'movebody', { bodies: [o], mode: 'translate', dz: 40 }); c.suppressed = true; return P.toJSON(part); }, [full, orig[0]]);
  await open(sup);
  const mv = await pc(() => { const g = window.partcraft.part.features.at(-1); return window.partcraft.regen.results.get(g.id); });
  ok((await nBodies()) === 4 && mv.status !== 'ok', `Combine suppressed: the originals are gone (${await nBodies()} bodies) and the step on one fails: "${mv.message}"`);
  // save, reopen; the script rebuilds the same
  await open(full);
  ok((await bodies()).map((x) => x.id + ':' + x.v.toFixed(4)).join() === v1, 'saved and reopened: the same six bodies');
  const script = await pc(async () => { const SC = await import('/assets/apps/partcraft/dev/script.js'); const { P, part } = window.partcraft; const t = SC.partToScript(part).text; return { text: t, json: P.toJSON(SC.scriptToPart(t).part) }; }).catch((e) => ({ text: '', err: e.message }));
  ok(/keep-target yes/.test(script.text) && new RegExp(`targets ${B} ${C}`).test(script.text), 'the script has keep-target and targets' + (script.err ? ': ' + script.err : ''));
  if (script.json) { await open(script.json); ok((await bodies()).map((x) => x.id + ':' + x.v.toFixed(4)).join() === v1, 'the script builds the same bodies'); }
  // Intersect with two targets, Join with two targets, a tool that misses C
  /** make(len) with one Combine step added, opened once (each open takes a tab). */
  const openWith = async (len, props) => {
    const json = await pc(([text, props]) => { const { P } = window.partcraft; const copy = P.readPart(JSON.parse(text)); P.addFeature(copy, 'combine', props); return P.toJSON(copy); }, [await make(len), props]);
    await open(json);
  };
  const two = async (op, len, targets) => { await openWith(len, { op, target: A, targets, tools: [T] }); return bodies(); };
  b = await two('intersect', 100, [B]);
  ok((await res()).status === 'ok' && b.length === 3 && near(b.find((x) => x.id === A).v, hole) && near(b.find((x) => x.id === B).v, hole), `Intersect, two targets: ${b.map((x) => x.id + ' ' + x.v.toFixed(2))} (${(await res()).message})`);
  b = await two('join', 100, [B]);
  ok((await res()).status === 'ok' && b.length === 2 && b[0].id === A, `Join, two targets: one body under ${b[0].id} beside C (${b.map((x) => x.id)}; ${(await res()).message})`);
  b = await two('cut', 52, [B, C]);
  const miss = await res();
  await openWith(53, { op: 'cut', target: C, tools: [T] });
  const single = { r: await res(), v: (await bodies()).find((x) => x.id === C).v };
  ok(miss.status === single.r.status && near(b.find((x) => x.id === C).v, single.v), `a tool that misses C: the step is ${miss.status} "${miss.message}", as with C alone (${single.r.status}); C is ${b.find((x) => x.id === C).v.toFixed(2)}, A ${b.find((x) => x.id === A).v.toFixed(2)}`);
  const bad = h.problems.filter((q) => !/status of 429/i.test(q));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  if (!process.argv.includes('--targets-only')) {
    const h = await startHarness({ ...cliArgs(), exact: true });
    try { await run(h); } catch (err) { await h.failed(err); }
    await h.finish();
    await h.browser.close();
  }
  if (!process.argv.includes('--preview-only')) {   // MW.1779: with the Exact Solids add-on
    const h = await startHarness({ ...cliArgs(), exact: false, init: async (ctx) => ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } }) });
    try { await runTargets(h); } catch (err) { await h.failed(err); }
    await h.finish();
    await h.browser.close();
  }
}
