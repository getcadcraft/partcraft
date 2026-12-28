#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-pattern-layers.mjs — MW.1020 on the page as it ships (/lab/partcraft, headless Chromium): layers in linear and circular
 * patterns (panel, negative spacing, a skipped place, undo, parameter, file version, reopen, refused files) on the default kernel
 * and on Exact Solids (also Copy bodies), then Straight-line distance on a path pattern.
 *   PC_EXACT=0 node tools/partcraft-test/browser-pattern-layers.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const PART = (process.argv.find((a) => a.startsWith('--part='))?.slice(7)) || 'abc';   // a = default kernel, b = Exact Solids, c = path pattern, d = the one-direction, parameter and refused-file checks alone (each under the run's time limit)
// e / f = MW.1319 (a layer direction with two directions, arrows, copy and paste) on the default kernel / Exact Solids
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, built, shot } = h;
const near = (a, b, r = 1e-4) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const PLATE = 100 * 80 * 5, ALL = 6 * 6 * 12, OUT = 6 * 6 * 7;

const read = () => pc(() => {
  const w = window.partcraft, r = w.regen, f = [...w.part.features].reverse().find((x) => /pattern/.test(x.type));
  return {
    vol: r.stats?.volume ?? null, max: r.stats?.bbox.max, min: r.stats?.bbox.min,
    bad: [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message),
    f: f ? JSON.parse(JSON.stringify(f)) : null, engine: r.krn ? r.krn.engine : 'mesh',
    bodies: (r.bodies || []).length,
    status: document.querySelector('[data-status]')?.textContent || '',
    note: document.querySelector('[data-layer-note]')?.textContent ?? null,
    ticks: document.querySelectorAll('[data-skip-copy]').length,
  };
});
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'MW1020.partcraft.json'), t); await built(); await page.waitForTimeout(150); };
const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(100); };
const control = (label) => page.locator('[data-props] label').getByText(label, { exact: true }).first().locator('xpath=ancestor-or-self::label[1]/following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const type = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.dispatchEvent('change'); await built(); await page.waitForTimeout(80); };
const skipText = async (txt) => { const b = page.locator('[data-skip-text]'); await b.fill(txt); await b.dispatchEvent('change'); await built(); };
const save = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
const EMPTY = '{"format":"partcraft","version":2,"name":"x","units":"mm","resolution":64,"seq":1,"rollback":null,"features":[]}';

let P, S;
const front = { kind: 'base', name: 'front' };
function mk(kind, props, { plate = true, at = [2, 2] } = {}) {
  const part = P.newPart('Layers');
  if (plate) { const a = S.newSketch(); S.addRect(a, [0, 0], [100, 80]); const s = P.addFeature(part, 'sketch', { plane: front, sketch: a }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 5 }); }
  const b = S.newSketch(); S.addRect(b, at, [at[0] + 6, at[1] + 6]);
  const s2 = P.addFeature(part, 'sketch', { plane: front, sketch: b });
  const e = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 12 });
  const p = P.addFeature(part, kind, { seeds: [e.id], ...props });
  return { part, p };
}
const TWO = { dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 20, dir2: { kind: 'world', axis: 'y' }, count2: 2, spacing2: 30 };

async function suite(label) {
  console.log(`\n== ${label}: linear 3 x 2, layers from the panel`);
  const { part, p } = mk('lpattern', TWO);
  await openText(P.toJSON(part));
  let r = await read();
  const v0 = JSON.parse(await save()).version;
  ok(!r.bad.length && near(r.vol, PLATE + 6 * OUT) && near(r.max[2], 12), `[${label}] no layers: ${r.vol}, top z ${r.max[2]}, version ${v0}, engine ${r.engine}`);
  await select(p.id);
  await type('Layers', 3);
  await select(p.id);
  await type('Layer spacing (mm)', 15);
  await select(p.id);
  r = await read();
  const want = PLATE + 6 * OUT + 12 * ALL;
  ok(!r.bad.length && near(r.vol, want) && near(r.max[2], 42) && near(r.min[2], 0, 1e-3) && r.f.layers === 3 && r.f.layerSpacing === 15, `[${label}] Layers 3, spacing 15: volume ${r.vol} (want ${want}), z ${r.min[2]} to ${r.max[2]}; note "${r.note}"; bad ${r.bad}`);
  ok(r.ticks === 17 && /18 places/.test(r.note || ''), `[${label}] the skip list shows copies 1 to 17 (${r.ticks})`);
  await shot(`layers-${label}-1-three`);
  await type('Layer spacing (mm)', -15);
  r = await read();
  ok(near(r.min[2], -30) && near(r.max[2], 12), `[${label}] spacing -15: z ${r.min[2]} to ${r.max[2]}`);
  await select(p.id);
  await type('Layer spacing (mm)', 15);
  await select(p.id);
  await page.locator('[data-skip-copy="8"] input').check(); await built();
  r = await read();
  ok(near(r.vol, want - ALL) && JSON.stringify(r.f.skip) === '[8]', `[${label}] skip copy 8: volume ${r.vol} (want ${want - ALL})`);
  await shot(`layers-${label}-2-skip8`);
  await pc(() => window.partcraft.undoRedo(true)); await built();
  r = await read();
  ok(near(r.vol, want) && !r.f.skip, `[${label}] undo: ${r.vol}`);
  await pc(() => window.partcraft.undoRedo(false)); await built();
  r = await read();
  ok(near(r.vol, want - ALL), `[${label}] redo: ${r.vol}`);
  const three = await save();
  ok(JSON.parse(three).version === 140, `[${label}] saved as version ${JSON.parse(three).version}`);
  await openText(EMPTY); await openText(three);
  r = await read();
  ok(!r.bad.length && near(r.vol, want - ALL) && r.f.layers === 3, `[${label}] reopened: the same part, ${r.vol}`);
  await select(p.id);
  await type('Layers', 1);
  r = await read();
  const one = JSON.parse(await save());
  ok(one.version === v0 && !/"layer/.test(JSON.stringify(one.features)) && near(r.vol, PLATE + 6 * OUT), `[${label}] Layers 1: no layer keys, version ${one.version}, ${r.vol}`);

  console.log(`\n== ${label}: circular 6 about Y, 4 layers`);
  const c = mk('cpattern', { axis: { kind: 'world', axis: 'y' }, count: 6, angle: 360 }, { plate: false, at: [30, 2] });
  await openText(P.toJSON(c.part));
  await select(c.p.id);
  await type('Layers', 4);
  await select(c.p.id);
  await type('Layer spacing (mm)', 10);
  r = await read();
  ok(!r.bad.length && near(r.vol, 24 * ALL) && near(r.max[1], 38) && near(r.min[1], 2) && r.f.layers === 4 && r.f.layerSpacing === 10, `[${label}] 24 places, rings up Y: volume ${r.vol} (want ${24 * ALL}), y ${r.min[1]} to ${r.max[1]}; bad ${r.bad}`);
  await page.evaluate(() => { window.partcraft.view3d?.view('iso'); window.partcraft.view3d?.fit(); });
  await shot(`layers-${label}-3-rings`);
}

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  if (PART.includes('a')) await suite('mesh');

  if (PART.includes('a') || PART.includes('d')) {
  console.log('\n== one direction, parameter, refused files');
  {
    const { part, p } = mk('lpattern', { dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 20 });
    await openText(P.toJSON(part));
    await select(p.id);
    await type('Layers', 2);
    let r = await read();
    const shown = await control('Layer direction').inputValue();
    ok(shown === 'world:z' && near(r.max[2], 12 + r.f.layerSpacing), `one direction: the direction choice reads ${shown}, spacing starts at ${r.f.layerSpacing}, top z ${r.max[2]}`);
    await select(p.id);
    await control('Layer direction').selectOption('world:y'); await built();
    r = await read();
    ok(r.f.layerDir.axis === 'y' && near(r.max[1], 80, 1e-3) && near(r.max[2], 12), `direction Y: top z ${r.max[2]}`);
    await select(p.id);
    await type('Layer spacing (mm)', 0);
    r = await read();
    ok(r.f.layerSpacing === 20 && /other than 0/.test(r.status), `typing 0 is refused: "${r.status}"`);
    const good = JSON.parse(await save());
    good.params = { vars: [{ name: 'n', expr: '3' }], links: [{ target: p.id + '.layers', expr: 'n' }] };
    delete good.features.at(-1).layerDir;
    good.features.at(-1).layerSpacing = 15;
    await openText(JSON.stringify(good));
    const setN = async (v) => { await pc(async (v) => { const w = window.partcraft, u = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /params-part\.js/.test(n)); const PPm = await import(u); w.commit('n', () => { w.part.params.vars[0].expr = v; PPm.applyPartParams(w.part); }); }, v); await built(); };
    await setN('3');
    r = await read();
    ok(!r.bad.length && r.f.layers === 3 && near(r.max[2], 42), `n = 3: three layers (top ${r.max[2]})`);
    await setN('2');
    r = await read();
    ok(r.f.layers === 2 && near(r.max[2], 27), `n = 2: two layers (layers ${r.f.layers}, top ${r.max[2]})`);
    for (const [k, v, re] of [['layers', 0, /number of layers/], ['layerSpacing', 0, /other than 0/]]) {
      const bad = JSON.parse(JSON.stringify(good)); delete bad.params; bad.features.at(-1)[k] = v;
      const msg = await pc((t) => { try { window.partcraft.P.readPart(t); return ''; } catch (e) { return e.message; } }, JSON.stringify(bad));
      ok(re.test(msg), `a file with ${k}: ${v} is refused in words: "${msg}"`);
    }
  }
  ok(h.problems.length === 0, 'no console errors on the default kernel' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  }

  if (PART.includes('e') || PART.includes('f')) {
    const exactOn = PART.includes('f'), label = exactOn ? 'exact' : 'mesh';
    console.log(`\n== MW.1319 (${label}): a layer direction of its own with two directions`);
    if (exactOn) { await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); }); await h.open(); await pc(() => window.partcraft.exactReady()); }
    const part = P.newPart('Tilt');
    const a = S.newSketch(); S.addRect(a, [0, 0], [100, 100]);
    const s1 = P.addFeature(part, 'sketch', { plane: front, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 });
    const b = S.newSketch(); S.addRect(b, [2, 2], [7, 7]);
    const s2 = P.addFeature(part, 'sketch', { plane: front, sketch: b });
    const e = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 10 });
    const l = S.newSketch(); S.addLine(l, [0, 0], [5, -5 * Math.sqrt(3)]);
    const s3 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: l });
    const p = P.addFeature(part, 'lpattern', { seeds: [e.id], dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 20, dir2: { kind: 'world', axis: 'y' }, count2: 2, spacing2: 20 });
    const line = l.entities.find((x) => x.type === 'line');
    await openText(P.toJSON(part));
    if (exactOn) { await page.waitForFunction(() => window.partcraft.regen?.krn, null, { timeout: 120000 }); await built(); }
    await select(p.id);
    await type('Layers', 2); await select(p.id);
    await type('Layer spacing (mm)', 10); await select(p.id);
    const geo = () => pc((id) => {
      const w = window.partcraft, r = w.regen;
      const top = (n) => r.faces.filter((q) => q.name.endsWith(`@${id}#${n}`)).reduce((a, q) => (!a || q.at[2] > a.at[2] ? q : a), null)?.at || null;
      return { c1: top(1), c7: top(7), c8: top(8), n: (r.mesh?.indices?.length ?? r.stats?.triangles ?? 0), box: JSON.stringify(r.stats.bbox), keys: w.handles.items.map((q) => q.h.key), engine: r.krn ? r.krn.engine : 'mesh' };
    }, p.id);
    const opt = () => pc(() => { const el = [...document.querySelectorAll('[data-props] select')].find((s) => [...s.options].some((o) => o.value === 'auto')); return el ? { v: el.value, text: el.selectedOptions[0].textContent } : null; });
    let r = await read(), g = await geo(), o = await opt();
    const g0 = g, t0 = await save();
    ok(!r.bad.length && o?.v === 'auto' && o.text === 'Square to both directions' && near(r.max[2], 20) && near(g.c7[2], 20), `step 1: Layer direction shows "${o?.text}", layers go straight up (top z ${r.max[2]}), engine ${g.engine}`);
    await control('Layer direction').selectOption(`line:${s3.id}:${line.id}`); await built(); await select(p.id);
    r = await read(); g = await geo();
    const d = g.c7.map((v, c) => v - g0.c7[c] + (c === 2 ? 10 : 0));   // against the same copy straight up (both clear of the plate)
    ok(!r.bad.length && near(Math.hypot(...d), 10) && near(Math.abs(d[2]), 5 * Math.sqrt(3), 1e-3) && near(Math.abs(d[0]), 5, 1e-3) && r.f.layerDirOwn === true, `step 2: layer 1 moved along the line by ${Math.hypot(...d).toFixed(4)} mm (${d.map((x) => x.toFixed(3))}); bad ${r.bad}`);
    ok(g.keys.includes('spacing') && g.keys.includes('spacing2') && g.keys.includes('layerSpacing'), 'arrows: ' + g.keys);
    await pc(() => { window.partcraft.view3d.view('iso'); window.partcraft.view3d.fit(); });
    await page.waitForTimeout(500);
    await shot(`mw1319-${label}-1-tilted`);
    for (const key of ['layerSpacing', 'spacing2']) {
      const grip = () => pc((key) => {
        const hd = window.partcraft.handles, it = hd.items.find((q) => q.h.key === key), k = hd.size(), r = hd.view.canvas.getBoundingClientRect();
        const scr = (v) => { const q = v.clone().project(hd.view.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; };
        const dir = new it.anchor.constructor(...it.h.dir), at = it.anchor.clone().addScaledVector(dir, -k * 0.35), A = scr(at), B = scr(at.clone().addScaledVector(dir, 10));
        const u = [B[0] - A[0], B[1] - A[1]], m = Math.hypot(...u);
        const pts = [0.35, 0.7, 0.15, 0.5].map((f) => scr(it.anchor.clone().addScaledVector(dir, -k * f)));
        return { pts, u: [u[0] / m, u[1] / m] };
      }, key);
      const was = (await read()).f[key], undo0 = await pc(() => window.partcraft.undoDepth);
      const gr = await grip();
      let moved = false;
      for (const [x, y] of gr.pts) {
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + gr.u[0] * 60, y + gr.u[1] * 60, { steps: 8 }); await page.mouse.up(); await built(); await page.waitForTimeout(100);
        if ((await read()).f[key] !== was) { moved = true; break; }
      }
      r = await read();
      ok(moved && !r.bad.length && (await pc(() => window.partcraft.undoDepth)) === undo0 + 1, `dragging the ${key} arrow: ${was} -> ${r.f[key]}, one undo step; "${r.status}"`);
      await pc(() => window.partcraft.undoRedo(true)); await built(); await select(p.id);
      ok((await read()).f[key] === was, `undo: ${key} ${was} again`);
    }
    await type('Layer spacing (mm)', -30); await select(p.id);
    r = await read(); g = await geo();
    const back = g.c7.map((v, c) => v - g0.c7[c] + (c === 2 ? 10 : 0));
    ok(!r.bad.length && back.every((v, c) => near(v, -3 * d[c], 1e-3)), 'a minus spacing (-30) goes the other way along the line: ' + back.map((x) => x.toFixed(3)));
    await type('Layer spacing (mm)', 10); await select(p.id);
    await control('Layer direction').selectOption('auto'); await built(); await select(p.id);
    r = await read(); g = await geo();
    ok(!exactOn || g.engine !== 'mesh', 'built by ' + g.engine);
    ok(!r.bad.length && r.f.layerDir === undefined && r.f.layerDirOwn === undefined && g.n === g0.n && g.box === g0.box && (await save()) === t0, `step 3: worked out again: ${g.n} indices (was ${g0.n}), same box and same file text`);
    await control('Layer direction').selectOption('world:y'); await built(); await select(p.id);
    r = await read(); g = await geo();
    ok(!r.bad.length && near(g.c7[1] - g.c1[1], 10, 1e-3) && near(g.c7[2], g.c1[2], 1e-3), 'step 4: a direction in the plane of the two is allowed');
    await control('Layer direction').selectOption(`line:${s3.id}:${line.id}`); await built(); await select(p.id);
    await page.locator('[data-skip-copy="8"] input').check(); await built();
    g = await geo();
    ok(!g.c8 && g.c7 && (await read()).f.skip[0] === 8, 'step 5: copy 8 skipped with the direction');
    await select(p.id);
    await control('Layer direction').selectOption('auto'); await built(); g = await geo();
    ok(!g.c8 && g.c7, 'and still copy 8 without it');
    await select(p.id);
    await control('Layer direction').selectOption(`line:${s3.id}:${line.id}`); await built();
    const saved = await save();
    ok(JSON.parse(saved).version === 196, 'step 6: saved as version ' + JSON.parse(saved).version);
    await openText(EMPTY); await openText(saved); await select(p.id);
    r = await read(); o = await opt();
    ok(!r.bad.length && r.f.layerDir?.entity === line.id && o?.v === `line:${s3.id}:${line.id}`, 'reloaded: the direction is kept, the panel shows ' + o?.text);
    const gone = JSON.parse(saved); gone.features.find((f) => f.type === 'lpattern').layerDir.entity = 'nope';
    await openText(JSON.stringify(gone));
    r = await read();
    ok(r.bad.length === 1, 'a reference that is gone fails the step: ' + r.bad);
    await shot(`mw1319-${label}-2-gone`);
    await openText(saved);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft?.regen); if (exactOn) await pc(() => window.partcraft.exactReady());
    await openText(saved);
    // copy and paste in the same part, then into another part
    const clickTree = async (id, mods) => page.click(`.pc-tree [data-id="${id}"]`, mods ? { modifiers: mods } : {});
    await clickTree(e.id); await clickTree(p.id, ['Control']);   // a pattern is copied with what it repeats
    await page.waitForTimeout(300); await page.keyboard.press('Control+c'); await page.waitForTimeout(300);
    const said = await pc(() => document.querySelector('[data-status]')?.textContent);
    await page.keyboard.press('Control+v'); await page.waitForTimeout(800); await built();
    console.log('  copy: "' + said + '"; paste: "' + (await read()).status + '"');
    let fs = await pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features.filter((f) => f.type === 'lpattern'))));
    ok(fs.length === 2 && fs[1].layers === 2 && fs[1].layerDir?.sketch === s3.id && fs[1].layerDirOwn === true, 'pasted in the same part: the direction is kept ' + JSON.stringify(fs.map((f) => [f.layerDir, f.layerDirOwn])));
    await clickTree(s2.id); await clickTree(e.id, ['Shift']); await clickTree(p.id, ['Control']);
    await page.keyboard.press('Control+c');
    const other = P.newPart('Other'); const oa = S.newSketch(); S.addRect(oa, [0, 0], [100, 100]); const os = P.addFeature(other, 'sketch', { plane: front, sketch: oa }); P.addFeature(other, 'extrude', { sketch: os.id, depth: 5 });
    await openText(P.toJSON(other));
    await page.keyboard.press('Control+v'); await built(); await page.waitForTimeout(300);
    r = await read();
    ok(r.f?.type === 'lpattern' && r.f.layers === 2 && r.f.layerDir === undefined && !r.bad.length, `pasted into another part: the direction is worked out again (${JSON.stringify(r.f?.layerDir ?? null)}); bad ${r.bad}; "${r.status}"`);
    await shot(`mw1319-${label}-2-end`);
  }

  if (PART.includes('b') || PART.includes('c')) console.log('\n== Exact Solids on');
  if (PART.includes('b') || PART.includes('c')) await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  if (PART.includes('b') || PART.includes('c')) { await h.open(); await pc(() => window.partcraft.exactReady && window.partcraft.exactReady()); }
  if (PART.includes('b')) {
  await suite('exact');
  ok((await read()).engine !== 'mesh', 'built by ' + (await read()).engine);
  }
  if (PART.includes('b')) {
    const c = mk('cpattern', { axis: { kind: 'world', axis: 'y' }, count: 6, angle: 360, layers: 4, layerSpacing: 10 }, { plate: false, at: [30, 2] });
    await openText(P.toJSON(c.part));
    await select(c.p.id);
    await page.getByLabel('Copy bodies (each copy a new body)').check(); await built();
    const r = await read();
    ok(!r.bad.length && r.bodies === 24 && near(r.vol, 24 * ALL) && near(r.max[1], 38), `Copy bodies: ${r.bodies} bodies, volume ${r.vol}, top y ${r.max[1]}; bad ${r.bad}`);
    await shot('layers-exact-4-bodies');
  }

  if (PART.includes('c')) {
  console.log('\n== path pattern, Straight-line distance');
    const part = P.newPart('Chord');
    const b = S.newSketch(); S.addRect(b, [48, -2], [52, 2]);
    const s2 = P.addFeature(part, 'sketch', { plane: front, sketch: b });
    const e = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 4 });
    const a = S.newSketch(); S.addArc(a, [0, 0], [50, 0], [-50, 0]);
    const s1 = P.addFeature(part, 'sketch', { plane: front, sketch: a });
    const p = P.addFeature(part, 'pathpattern', { seeds: [e.id], path: [{ sketch: s1.id }], count: 5, spacing: 'distance', d: 20 });
    await openText(P.toJSON(part));
    const gaps = () => pc((id) => {
      const mid = [];
      for (let k = 0; k < 5; k++) {
        const fs = window.partcraft.regen.faces.filter((f) => (k ? new RegExp('@' + id + '#' + k + '(?!\\d)').test(f.name) : !f.name.includes('@')));
        if (fs.length !== 6) return { bad: k + ':' + fs.length };
        mid.push([0, 1, 2].map((c) => fs.reduce((s, f) => s + f.at[c], 0) / 6));
      }
      return mid.slice(1).map((q, i) => Math.hypot(...q.map((v, c) => v - mid[i][c])));
    }, p.id);
    let r, g;
    await select(p.id);
    await control('Spacing').selectOption('chord'); await built();
    r = await read(); g = await gaps();
    ok(!r.bad.length && r.f.spacing === 'chord' && Array.isArray(g) && g.every((x) => Math.abs(x - 20) < 0.001), `Straight-line distance 20: middles ${Array.isArray(g) ? g.map((x) => x.toFixed(4)) : JSON.stringify(g)} apart; ${r.bad}`);
    await page.evaluate(() => { window.partcraft.view3d?.view('top'); window.partcraft.view3d?.fit(); });
    await shot('layers-5-chord');
    await select(p.id);
    await control('Spacing').selectOption('distance'); await built();
    r = await read(); g = await gaps();
    ok(!r.bad.length && Array.isArray(g) && g.every((x) => Math.abs(x - 19.867) < 0.001), `Set distance 20 on the same path: middles ${Array.isArray(g) ? g.map((x) => x.toFixed(4)) : JSON.stringify(g)} apart; ${r.bad}`);
    await select(p.id);
    await control('Spacing').selectOption('chord'); await built();
    const text = await save();
    ok(JSON.parse(text).version === 141, 'saved as version ' + JSON.parse(text).version);
    await openText(EMPTY); await openText(text);
    r = await read(); g = await gaps();
    ok(!r.bad.length && r.f.spacing === 'chord' && Array.isArray(g) && g.every((x) => Math.abs(x - 20) < 0.001), 'reopened: the same, 20 apart');
    const v1 = (await read()).vol;
    await select(p.id);
    await type('Distance (mm)', 60);
    r = await read();
    ok(r.bad.length === 1 && /need 240 mm of path/.test(r.bad[0]) && near(r.vol, 4 * 4 * 4), `60: refused "${r.bad[0]}", volume ${r.vol} (was ${v1})`);
    await shot('layers-6-refused');
    await pc(() => window.partcraft.undoRedo(true)); await built();
    ok((await read()).f.d === 20, 'undo: 20 again');
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
