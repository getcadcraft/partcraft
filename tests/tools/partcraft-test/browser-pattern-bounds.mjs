#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-pattern-bounds.mjs — MW.1242 on the page as it ships (/lab/partcraft, headless Chromium): a pattern kept inside a
 * sketched outline (Keep inside, Margin, the counted line, editing the outline, Skip copies, rings), then a spacing step and a
 * size step, on the default kernel and on Exact Solids, saved and reopened. 0.16 MW.1306: the angle step of a circular pattern
 * and the size step on patterns of bodies.
 *   node tools/partcraft-test/browser-pattern-bounds.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const ONLY_NEW = process.argv.includes('--angle-bodies');   // only the MW.1306 lanes
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, built, shot } = h;

let P, S;
const front = { kind: 'base', name: 'front' };
const read = () => pc(() => {
  const w = window.partcraft, r = w.regen, f = [...w.part.features].reverse().find((x) => /pattern/.test(x.type));
  return {
    vol: r.stats?.volume ?? null, engine: r.krn ? r.krn.engine : 'mesh',
    bad: [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message),
    f: f ? JSON.parse(JSON.stringify(f)) : null,
    holes: (r.faces || []).filter((x) => x.type === 'cylinder').map((x) => ({ n: +(new RegExp('@' + f.id + '#(\\d+)').exec(x.name)?.[1] || 0), d: +(2 * x.r).toFixed(4), x: +x.axis.o[0].toFixed(4), y: +x.axis.o[1].toFixed(4) })),
    bounds: document.querySelector('[data-bounds-note]')?.textContent ?? null,
    sizes: document.querySelector('[data-size-note]')?.textContent ?? null,
  };
});
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'MW1242.partcraft.json'), t); await built(); await page.waitForTimeout(200); };
const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(120); };
const control = (label) => page.locator('[data-props] label').getByText(label, { exact: true }).first().locator('xpath=ancestor-or-self::label[1]/following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const type = async (id, label, v) => { await select(id); const c = control(label); await c.fill(String(v)); await c.dispatchEvent('change'); await built(); await page.waitForTimeout(150); await select(id); };
const pick = async (id, label, v) => { await select(id); await control(label).selectOption(v); await built(); await page.waitForTimeout(150); await select(id); };
const save = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
const nums = (r) => [...new Set(r.holes.map((x) => x.n))].sort((a, b) => a - b);
const EMPTY = '{"format":"partcraft","version":2,"name":"x","units":"mm","resolution":64,"seq":1,"rollback":null,"features":[]}';

const ELL = [[0, 0], [130, 0], [130, 45], [55, 45], [55, 110], [0, 110]];
function mk({ type = 'lpattern', props, d = 6, at = [10, 10], outline = false }) {
  const part = P.newPart('Bounds');
  const a = S.newSketch(); S.addRect(a, [0, 0], [200, 120]);
  const s1 = P.addFeature(part, 'sketch', { plane: front, sketch: a });
  const body = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 });
  const top = { kind: 'face', feature: body.id, face: 'end' };
  const b = S.newSketch(); S.addPoint(b, at[0], at[1]);
  const s2 = P.addFeature(part, 'sketch', { plane: top, sketch: b });
  const hole = P.addFeature(part, 'hole', { sketch: s2.id, d, through: true });
  let s3 = null;
  if (outline) {
    const c = S.newSketch();
    outline.forEach((q, i) => S.addLine(c, q, outline[(i + 1) % outline.length]));
    s3 = P.addFeature(part, 'sketch', { plane: top, sketch: c });
  }
  const p = P.addFeature(part, type, { seeds: [hole.id], ...props });
  return { part, p, s3 };
}
const inOutline = (x, y, loop, m = 0) => {
  let inside = false, d = Infinity;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[j], b = loop[i];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy));
  }
  return d < 1e-9 ? m <= 0 : inside && d >= m - 1e-9;
};
const expectIn = (loop, m = 0) => Array.from({ length: 96 }, (_, k) => k).filter((k) => !k || inOutline(10 + 15 * (k % 12), 10 + 15 * Math.floor(k / 12), loop, m));

async function lane1(label) {
  console.log(`\n== ${label}: Keep inside`);
  const { part, p, s3 } = mk({ outline: ELL, props: { dir: { kind: 'world', axis: 'x' }, count: 12, spacing: 15, dir2: { kind: 'world', axis: 'y' }, count2: 8, spacing2: 15 } });
  await openText(P.toJSON(part));
  let r = await read();
  const v0 = JSON.parse(await save()).version;
  ok(!r.bad.length && nums(r).length === 96, `[${label}] 96 holes before (engine ${r.engine}), version ${v0}; ${r.bad}`);
  await pick(p.id, 'Keep inside', s3.id);
  r = await read();
  const want = expectIn(ELL);
  ok(!r.bad.length && nums(r).join() === want.join() && r.bounds === `Inside the boundary: ${want.length - 1} of 95 copies.`, `[${label}] L outline: ${nums(r).length} holes (want ${want.length}); "${r.bounds}"; ${r.bad}`);
  await page.evaluate(() => { window.partcraft.view3d?.view('front'); window.partcraft.view3d?.fit(); });
  await shot(`bounds-${label}-1-inside`);
  await type(p.id, 'Margin (mm)', 5);
  r = await read();
  const m5 = expectIn(ELL, 5);
  ok(m5.length < want.length && nums(r).join() === m5.join(), `[${label}] margin 5: ${nums(r).length} holes (want ${m5.length}); "${r.bounds}"`);
  await type(p.id, 'Margin (mm)', 0);
  // edit the outline: the pattern follows
  const wide = [[0, 0], [175, 0], [175, 45], [55, 45], [55, 110], [0, 110]];
  await pc((id) => { const w = window.partcraft; w.commit('edit outline', () => { const f = w.part.features.find((x) => x.id === id); for (const q of f.sketch.entities) if (q.type === 'point' && q.x === 130) q.x = 175; }); }, s3.id);
  await built(); await page.waitForTimeout(200); await select(p.id);
  r = await read();
  const w2 = expectIn(wide);
  ok(w2.length > want.length && nums(r).join() === w2.join(), `[${label}] outline edited: ${nums(r).length} holes (want ${w2.length}); "${r.bounds}"`);
  const box = page.locator('[data-skip-text]'); await box.fill('2'); await box.dispatchEvent('change'); await built(); await page.waitForTimeout(150); await select(p.id);
  r = await read();
  ok(nums(r).join() === w2.filter((k) => k !== 2).join(), `[${label}] skip copy 2: it goes, the others keep their numbers (${nums(r).slice(0, 5)}...)`);
  const text = await save();
  ok(JSON.parse(text).version === 162 && JSON.parse(text).features.at(-1).bounds.sketch === s3.id && JSON.stringify(JSON.parse(text).features.at(-1).skip) === '[2]', `[${label}] saved as version ${JSON.parse(text).version}, the boundary is not stored as skips`);
  await openText(EMPTY); await openText(text); await select(p.id);
  r = await read();
  ok(!r.bad.length && nums(r).join() === w2.filter((k) => k !== 2).join(), `[${label}] reopened: the same`);
  await pick(p.id, 'Keep inside', '');
  r = await read();
  ok(!r.f.bounds && nums(r).length === 95 && r.bounds === null, `[${label}] Keep inside None: ${nums(r).length} holes (95 with copy 2 skipped)`);

  console.log(`\n== ${label}: circular pattern with rings`);
  const c = mk({ type: 'cpattern', at: [100, 80], outline: [[40, 30], [160, 30], [160, 120], [40, 120]], props: { axis: { kind: 'fixed', o: [100, 60, 0], d: [0, 0, 1] }, count: 8, angle: 360, rings: 3, ringSpacing: 15 } });
  await openText(P.toJSON(c.part));
  r = await read();
  const all = r.holes.length;
  const places = r.holes.map((x) => ({ ...x }));
  await pick(c.p.id, 'Keep inside', c.s3.id);
  r = await read();
  const keep = places.filter((x) => !x.n || inOutline(x.x, x.y, [[40, 30], [160, 30], [160, 120], [40, 120]])).map((x) => x.n).sort((a, b) => a - b);
  ok(!r.bad.length && all === 24 && keep.length < 24 && nums(r).join() === keep.join(), `[${label}] rings: ${nums(r).length} of ${all} kept (want ${keep.length}); "${r.bounds}"`);
  await shot(`bounds-${label}-2-rings`);
}

async function lane2(label) {
  console.log(`\n== ${label}: spacing step and size step`);
  const { part, p } = mk({ d: 4, props: { dir: { kind: 'world', axis: 'x' }, count: 8, spacing: 12 } });
  await openText(P.toJSON(part));
  const plain = await save();
  const gaps = (r) => { const xs = [...r.holes].sort((a, b) => a.n - b.n).map((x) => x.x); return xs.slice(1).map((v, i) => +(v - xs[i]).toFixed(4)); };
  await type(p.id, 'Spacing step (%)', 20);
  let r = await read();
  ok(!r.bad.length && gaps(r).slice(0, 3).join() === '12,14.4,17.28', `[${label}] step 20: gaps ${gaps(r)} (engine ${r.engine}); ${r.bad}`);
  await type(p.id, 'Spacing step (%)', -10);
  r = await read();
  ok(gaps(r).slice(0, 3).join() === '12,10.8,9.72', `[${label}] step -10: gaps ${gaps(r)}`);
  await type(p.id, 'Spacing step (%)', 0);
  await type(p.id, 'Size step (%)', 15);
  r = await read();
  const ds = [...r.holes].sort((a, b) => a.n - b.n).map((x) => x.d);
  ok(!r.bad.length && ds.slice(0, 3).join() === '4,4.6,5.29' && gaps(r).every((g) => g === 12) && ds.length === 8, `[${label}] size 15: diameters ${ds}; "${r.sizes}"; ${r.bad}`);
  ok(/the original, diameter 4 mm/.test(r.sizes || '') && /copy 7, diameter 10\.6401 mm/.test(r.sizes || ''), `[${label}] the panel names the smallest and largest copy`);
  await page.evaluate(() => { window.partcraft.view3d?.view('front'); window.partcraft.view3d?.fit(); });
  await shot(`bounds-${label}-3-sizes`);
  await pc(() => { const w = window.partcraft; w.commit('second', () => { const f = w.part.features.at(-1); f.count2 = 3; f.dir2 = { kind: 'world', axis: 'y' }; f.spacing2 = 20; }); });
  await built(); await page.waitForTimeout(150); await select(p.id);
  await type(p.id, 'Second direction: spacing step (%)', 50);
  await type(p.id, 'Second direction: size step (%)', 10);
  r = await read();
  const by = Object.fromEntries(r.holes.map((x) => [x.n, x]));
  const c = r.f.spacing2;
  ok(!r.bad.length && Math.abs(by[16]?.y - by[0]?.y - c * 2.5) < 1e-6 && Math.abs(by[8]?.d - 4.4) < 1e-6 && Math.abs(by[9]?.d - 5.06) < 1e-6, `[${label}] second direction: rows at +${by[8]?.y - by[0]?.y}, +${by[16]?.y - by[0]?.y} (spacing ${c}); copy 8 ${by[8]?.d}, copy 9 ${by[9]?.d} (factors multiply)`);
  const text = await save();
  ok(JSON.parse(text).version === 162, `[${label}] saved as version ${JSON.parse(text).version}`);
  await openText(EMPTY); await openText(text);
  r = await read();
  ok(!r.bad.length && r.f.sizeStep === 15 && r.f.spacingStep2 === 50 && r.holes.length === 24, `[${label}] reopened: ${r.holes.length} holes`);
  await openText(plain);
  await type(p.id, 'Size step (%)', 15); await type(p.id, 'Size step (%)', 0);
  await type(p.id, 'Spacing step (%)', 20); await type(p.id, 'Spacing step (%)', 0);
  ok((await save()) === plain, `[${label}] both back to 0: the file is byte for byte as before`);

  console.log(`\n== ${label}: circular, size step`);
  const k = mk({ type: 'cpattern', d: 4, at: [130, 60], props: { axis: { kind: 'fixed', o: [100, 60, 0], d: [0, 0, 1] }, count: 6, angle: 360 } });
  await openText(P.toJSON(k.part));
  await select(k.p.id);
  ok(await control('Size step (%)').count() === 1 && await page.locator('[data-props] label').getByText('Spacing step (%)', { exact: true }).count() === 0, `[${label}] a circular pattern has the size step only`);
  await type(k.p.id, 'Size step (%)', 15);
  r = await read();
  const cd = [...r.holes].sort((a, b) => a.n - b.n).map((x) => x.d);
  ok(!r.bad.length && cd.slice(0, 3).join() === '4,4.6,5.29' && cd.length === 6, `[${label}] diameters ${cd}; "${r.sizes}"; ${r.bad}`);
}

/** 0.16 MW.1306: the angle step of a circular pattern. */
async function lane3(label) {
  console.log(`\n== ${label}: angle step`);
  const { part, p } = mk({ type: 'cpattern', d: 4, at: [130, 60], props: { axis: { kind: 'fixed', o: [100, 60, 0], d: [0, 0, 1] }, count: 6, angle: 100 } });
  await openText(P.toJSON(part));
  const plain = await save();
  const angles = (r) => { const a = [...r.holes].sort((x, y) => x.n - y.n).map((h) => Math.atan2(h.y - 60, h.x - 100) * 180 / Math.PI); return a.slice(1).map((v, i) => +(((v - a[i]) % 360 + 360) % 360).toFixed(2)); };
  const note = () => pc(() => document.querySelector('[data-angle-note]')?.textContent ?? null);
  await select(p.id);
  ok(await control('Angle step (%)').count() === 1 && await control('Angle step (%)').inputValue() === '0', `[${label}] a circular pattern has Angle step (%), 0 at the start`);
  await type(p.id, 'Angle step (%)', 20);
  let r = await read();
  ok(!r.bad.length && angles(r).join() === '20,24,28.8,34.56,41.47', `[${label}] step 20: angles ${angles(r)} (engine ${r.engine}); ${r.bad}`);
  ok((await note()) === 'Angles between copies, from the original: 20, 24, 28.8, 34.56, 41.47°.', `[${label}] the panel names them: "${await note()}"`);
  await page.evaluate(() => { window.partcraft.view3d?.view('front'); window.partcraft.view3d?.fit(); });
  await shot(`bounds-${label}-4-angles`);
  // the arrows of the pattern still set the angle and the count: type in the box beside each
  const typeBeside = async (now, v) => {
    const boxes = page.locator('[data-handle-box]:not([hidden])');
    for (let i = 0; i < await boxes.count(); i++) {
      const b = boxes.nth(i);
      if (parseFloat(await b.inputValue()) === now) { await b.fill(String(v)); await b.press('Enter'); await built(); await page.waitForTimeout(150); return true; }
    }
    return false;
  };
  await page.waitForSelector('[data-handle-box]:not([hidden])', { timeout: 8000 });
  const hitA = await typeBeside(100, 80);
  r = await read();
  ok(hitA && r.f.angle === 80 && angles(r)[0] === 16, `[${label}] the angle arrow's box sets Angle ${r.f.angle} (first gap ${angles(r)[0]})`);
  const hitC = await typeBeside(6, 5);
  r = await read();
  ok(hitC && r.f.count === 5 && nums(r).length === 5, `[${label}] the count arrow's box sets Count ${r.f.count}`);
  await type(p.id, 'Count', 6); await type(p.id, 'Angle (°)', 100);
  await type(p.id, 'Angle (°)', 360);
  r = await read();
  const g = angles(r), closing = +(360 - g.reduce((a, b) => a + b, 0)).toFixed(2), all = [...g, closing];
  ok(!r.bad.length && g.length === 5 && all.every((v, i) => !i || Math.abs(v / all[i - 1] - 1.2) < 2e-3), `[${label}] full circle: ${all} fill 360`);
  await type(p.id, 'Size step (%)', 10);
  const box = page.locator('[data-skip-text]'); await box.fill('2'); await box.dispatchEvent('change'); await built(); await page.waitForTimeout(150); await select(p.id);
  r = await read();
  ok(!r.bad.length && nums(r).join() === '0,1,3,4,5' && Math.abs(Math.max(...r.holes.map((x) => x.d)) - 4 * 1.1 ** 5) < 1e-3, `[${label}] with a size step and copy 2 skipped: copies ${nums(r)}, largest ${Math.max(...r.holes.map((x) => x.d))}`);
  const text = await save();
  ok(JSON.parse(text).version === 192, `[${label}] saved as version ${JSON.parse(text).version}`);
  await openText(EMPTY); await openText(text);
  r = await read();
  ok(!r.bad.length && r.f.angleStep === 20 && nums(r).length === 5, `[${label}] reopened`);
  await openText(plain);
  await type(p.id, 'Angle step (%)', 20);
  await type(p.id, 'Angle (°)', 300);
  r = await read();
  ok(r.bad.some((x) => /full turn/.test(x)), `[${label}] past a full turn the step says so: ${r.bad}`);
  await type(p.id, 'Angle (°)', 100); await type(p.id, 'Angle step (%)', 0);
  ok((await save()) === plain && (await note()) === null, `[${label}] back to 0: the file is byte for byte as before`);
}

/** 0.16 MW.1306: the size step on a pattern of bodies. */
async function lane4(label) {
  console.log(`\n== ${label}: size step on bodies`);
  const V0 = 4 * 4 * 5;
  if (label === 'mesh') return console.log('  (patterns of bodies need an exact kernel: the mesh kernel keeps one solid)');
  for (const [kind, props] of [['lpattern', { dir: { kind: 'world', axis: 'x' }, count: 5, spacing: 20 }], ['cpattern', { axis: { kind: 'world', axis: 'z' }, count: 5, angle: 360 }]]) {
    const part = P.newPart('b');
    const sk = (draw) => { const q = S.newSketch(); draw(q); return P.addFeature(part, 'sketch', { plane: front, sketch: q }); };
    P.addFeature(part, 'extrude', { sketch: sk((q) => S.addRect(q, [-10, -10], [10, 10])).id, depth: 3 });
    const small = P.addFeature(part, 'extrude', { sketch: sk((q) => S.addRect(q, [30, -2], [34, 2])).id, depth: 5, op: 'new' });
    const p = P.addFeature(part, kind, { seeds: [], bodies: [small.id], ...props });
    await openText(P.toJSON(part));
    const plain = await save();
    const bodies = () => pc(() => (window.partcraft.regen.bodies || []).map((b) => ({ id: b.id, v: b.volume, c: [0, 1, 2].map((k) => (b.bbox.min[k] + b.bbox.max[k]) / 2) })));
    const a = await bodies();
    await type(p.id, 'Size step (%)', 10);
    let r = await read();
    const b = await bodies(), copies = b.filter((x) => x.id.startsWith(small.id + '@'));
    ok(!r.bad.length && copies.length === 4 && copies.every((x) => Math.abs(x.v - V0 * 1.331 ** +x.id.split('#')[1]) < 1e-3), `[${label}] ${kind}: copy volumes ${copies.map((x) => x.v.toFixed(2))} (engine ${r.engine}) ${r.bad}; "${r.sizes}"`);
    ok(copies.every((x) => { const o = a.find((y) => y.id === x.id); return o && o.c.every((v, k) => Math.abs(v - x.c[k]) < 1e-2); }), `[${label}] ${kind}: each copy keeps its own box middle`);
    await page.evaluate(() => { window.partcraft.view3d?.view('front'); window.partcraft.view3d?.fit(); });
    await shot(`bounds-${label}-5-bodies-${kind}`);
    const box = page.locator('[data-skip-text]'); await box.fill('2'); await box.dispatchEvent('change'); await built(); await page.waitForTimeout(150); await select(p.id);
    const c = (await bodies()).filter((x) => x.id.startsWith(small.id + '@'));
    ok(c.length === 3 && !c.some((x) => x.id.endsWith('#2')), `[${label}] ${kind}: skip copy 2 leaves ${c.map((x) => x.id)}`);
    await pc(([t, u]) => { const w = window.partcraft; w.commit('join', () => { w.P.addFeature(w.part, 'combine', { op: 'join', target: t, tools: [u] }); }); }, [`${small.id}@${p.id}#1`, `${small.id}@${p.id}#3`]);
    await built(); await page.waitForTimeout(200);
    r = await read();
    const j = (await bodies()).find((x) => x.id === `${small.id}@${p.id}#1`);
    ok(j && Math.abs(j.v - V0 * (1.331 + 1.331 ** 3)) < 1e-3, `[${label}] ${kind}: Combine joins two copies into one body of ${j?.v.toFixed(2)}`);
    await openText(plain);
    await type(p.id, 'Size step (%)', -50); await type(p.id, 'Count', 9);
    r = await read();
    ok(r.bad.some((x) => /hundredth/.test(x)), `[${label}] ${kind}: too small is said on the step: ${r.bad}`);
    await type(p.id, 'Count', 5); await type(p.id, 'Size step (%)', 0);
    await built(); await page.waitForTimeout(300);
    const end = await save();
    const at = end === plain ? -1 : [...end].findIndex((c, i) => c !== plain[i]);
    ok(end === plain, `[${label}] ${kind}: at 0 the file is byte for byte as before${at < 0 ? '' : ' (differs: ' + end.slice(at - 60, at + 60) + ' | was: ' + plain.slice(at - 60, at + 60) + ')'}`);
  }
}

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  if (!ONLY_NEW) { await lane1('mesh'); await lane2('mesh'); }
  await lane3('mesh');
  await lane4('mesh');
  console.log('\n== Exact Solids on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open(); await pc(() => window.partcraft.exactReady && window.partcraft.exactReady());
  if (!ONLY_NEW) { await lane1('exact'); await lane2('exact'); }
  await lane3('exact');
  await lane4('exact');
  ok((await read()).engine !== 'mesh', 'built by ' + (await read()).engine);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
