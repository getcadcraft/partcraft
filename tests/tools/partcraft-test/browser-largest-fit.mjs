#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-largest-fit.mjs — MW.1712 on the lab page: an oversized chamfer or fillet is refused, "Use the largest that fits" sets the
 * largest size as one undo step, a parameter is only set on the offer, a chamfer saved before the rule builds as before.
 *   node tools/partcraft-test/browser-largest-fit.mjs --part std|exact [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const EXACT = process.argv[process.argv.indexOf('--part') + 1] === 'exact';
const addon = (ctx) => ctx.addInitScript((on) => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; if (on) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } }, EXACT);
const h = await startHarness({ state, out, exact: false, init: addon });
const { page, ok, pc, built, shot } = h;
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const fs = await import('node:fs');
const I18 = await import(DEV + 'i18n.js'); I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json', import.meta.url), 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js'), B = await import(DEV + 'brep.js'), V = await import(DEV + 'vec.js');
const { default: Module } = await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js');
const M = await Module(); M.setup();
const regen = (p) => K.regenerate(p, M, { checkpoints: false });
const block = () => { const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [60, 40]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 }); return part; };
const topLong = (r) => r.edges.find((e) => e.type === 'line' && Math.abs(V.len(V.sub(e.b, e.a)) - 60) < 1e-6 && Math.abs(e.a[1] - 20) < 1e-6 && Math.abs(e.b[1] - 20) < 1e-6);
const settle = async () => { await built(); await page.waitForTimeout(400); await built(); };
const openPart = async (part, name) => { part.name = name; await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), JSON.stringify(part)); await settle(); };
const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await settle(); };
const feat = (id) => pc((id) => ({ f: window.partcraft.part.features.find((x) => x.id === id), r: window.partcraft.regen.results.get(id), fb: window.partcraft.regen.krn?.fallback?.why || null, krn: !!window.partcraft.regen.krn }), id);
const errLine = () => pc(() => [...document.querySelectorAll('.pc-right .is-error')].map((e) => e.textContent).join(' | '));
const go = () => page.locator('.pc-right [data-largest-fit-go]');
const fix = async (id) => { const t0 = Date.now(); await go().first().click(); await page.waitForFunction((id) => window.partcraft.regen.results.get(id)?.status === 'ok', id, { timeout: 90000 }); await settle(); return Date.now() - t0; };
const bevels = (id) => pc((id) => window.partcraft.regen.faces.filter((x) => (x.name || '').startsWith(id + '.bevel:') || (x.name || '').startsWith(id + '.blend:')).length, id);
const undo = async () => { await page.keyboard.press('Control+z'); await settle(); };
const prefix = EXACT ? 'exact' : 'std';
const add = (part, type, edges, more) => P.addFeature(part, type, { edges: edges.map(B.edgeRef), ...more });

try {
  await h.open();
  console.log(`\n== MW.1712 (${prefix})`);
  const r0 = regen(block());
  let part = block(), f = add(part, 'chamfer', [topLong(r0)], { d: 61 });
  await openPart(part, 'A'); await select(f.id);
  let s = await feat(f.id);
  ok(s.r.status === 'error' && /only 20 mm wide/.test(await errLine()) && (await go().count()) === 1 && (!EXACT || (s.krn && !s.fb)), `(a) chamfer 61 refused with the room and a button: ${s.r.message} (engine ${s.krn ? 'exact' : 'mesh'}, fallback ${s.fb})`);
  await shot(`lf-${prefix}-1-refused`);
  let ms = await fix(f.id); s = await feat(f.id);
  const want = EXACT ? [19.99, 20] : [20];
  ok(s.r.status === 'ok' && want.includes(s.f.d) && (await bevels(f.id)) === 1 && (!EXACT || !s.fb), `(a) the button set d = ${s.f.d} in ${ms} ms, bevel face there, status line: ${await h.statusText()}`);
  await shot(`lf-${prefix}-2-fixed`);
  await undo(); s = await feat(f.id);
  ok(s.f.d === 61 && s.r.status === 'error', `(g) one Undo returns the typed 61: ${s.f.d}`);
  part = block(); f = add(part, 'fillet', [topLong(r0)], { r: 25 });
  await openPart(part, 'B'); await select(f.id); s = await feat(f.id);
  ok(s.r.status === 'error' && (await go().count()) === 1, `(b) fillet 25 refused: ${s.r.message}`);
  ms = await fix(f.id); s = await feat(f.id);
  ok([20, 19.99].includes(s.f.r) && (await bevels(f.id)) === 1 && (!EXACT || !s.fb), `(b) button: r = ${s.f.r} in ${ms} ms`);
  part = block(); f = add(part, 'chamfer', [topLong(r0)], { d: 61, mode: 'two', d2: 30 });
  await openPart(part, 'D'); await select(f.id);
  ms = await fix(f.id); s = await feat(f.id);
  ok(s.f.d === 40 && Math.abs(s.f.d / s.f.d2 - 61 / 30) < 1e-3, `(d) two distances scaled together: ${s.f.d} and ${s.f.d2} in ${ms} ms`);
  // (h) a parameter drives the size
  part = block(); f = add(part, 'chamfer', [topLong(r0)], { d: 61 });
  part.params = { vars: [{ name: 'd3', expr: '61mm' }], links: [{ target: f.id + '.d', expr: 'd3' }] };
  await openPart(part, 'H'); await select(f.id);
  await go().first().click(); await page.waitForSelector('.pc-right [data-largest-fit-param]', { timeout: 90000 });
  s = await feat(f.id);
  const offer = await page.locator('.pc-right [data-largest-fit-param]').first().textContent();
  ok(s.f.d === 61 && /Set parameter d3 to (20|19\.99) mm/.test(offer), `(h) nothing overwritten; offered: ${offer}`);
  await shot(`lf-${prefix}-3-param`);
  await page.locator('.pc-right [data-largest-fit-param]').first().click(); await settle(); s = await feat(f.id);
  const expr = await pc(() => window.partcraft.part.params.vars[0].expr);
  ok(s.r.status === 'ok' && expr !== '61mm' && s.f.d <= 20, `(h) accepted: d3 = ${expr}, d = ${s.f.d}`);
  await undo(); ok((await pc(() => window.partcraft.part.params.vars[0].expr)) === '61mm', '(h) one Undo returns the parameter');
  // (f) saved before the rule
  part = block(); f = add(part, 'chamfer', [topLong(r0)], { d: 41 });
  delete part.features.at(-1).room; part.version = 3;
  await openPart(part, 'F'); await select(f.id); s = await feat(f.id);
  const warn = await pc(() => document.querySelector('.pc-right')?.textContent || '');
  ok(s.r.status === 'ok' && /built as before/.test(s.r.warning || '') && /built as before/.test(warn), `(f) a saved 41 mm chamfer on a 40 mm face opens and says: ${s.r.warning || s.r.message}`);
  await shot(`lf-${prefix}-4-saved`);
  const box = page.locator(`.pc-right [data-param-key="${f.id}.d"]`).first();
  await box.fill('42'); await box.press('Enter'); await settle(); s = await feat(f.id);
  ok(s.r.status === 'error', `(f) edited to 42: refused: ${s.r.message}`);
  await box.fill('41'); await box.press('Enter'); await settle(); s = await feat(f.id);
  ok(s.r.status === 'error', `(f) edited back to 41: still refused (the rule applies once edited)`);
  if (!EXACT) {
    part = P.newPart('Boss'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 100]);
    const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: a.id, depth: 10 });
    const sk2 = S.newSketch(); S.addCircle(sk2, [50, 50], 25);
    const b = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 }); P.addFeature(part, 'extrude', { sketch: b.id, depth: 30, op: 'add' });
    const rims = regen(part).edges.filter((e) => e.type === 'circle' && (Math.abs(e.at[1] - 10) < 1e-3 || Math.abs(e.at[1] - 30) < 1e-3));
    f = add(part, 'fillet', rims, { r: 12 });
    await openPart(part, 'C'); await select(f.id); s = await feat(f.id);
    ok(s.r.status === 'error' && s.r.info?.code === 'rim_shared', `(c) two rims sharing a wall: ${s.r.message}`);
    ms = await fix(f.id); s = await feat(f.id);
    ok(s.r.status === 'ok' && s.f.r > 9 && s.f.r <= 10, `(c) found by search: r = ${s.f.r} in ${ms} ms`);
    await shot('lf-std-5-rim');
  }
  if (!EXACT) {   // the assistant tool: the value without setting it, and the code and max on the row
    part = block(); f = add(part, 'chamfer', [topLong(r0)], { d: 61 });
    await openPart(part, 'T');
    await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
    const call = (name, args = {}) => pc(async ({ name, args }) => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1712', { name: 'Helper', version: '1' }); return r.result?.structuredContent ?? r.result?.content?.[0]?.text ?? JSON.stringify(r); }, { name, args });
    const d = JSON.stringify(await call('part_describe'));
    ok(/chamfer_no_fit/.test(d) && /max\\?":20/.test(d), 'part_describe carries the code and max');
    const got = JSON.stringify(await call('feature_largest_fit', { feature: f.id }));
    s = await feat(f.id);
    ok(/value\\?":20/.test(got) && s.f.d === 61, `feature_largest_fit answers without setting: ${got.slice(0, 200)}; d is still ${s.f.d}`);
  }
} catch (e) { ok(false, 'stopped: ' + (e.stack || e.message)); }
const real = h.problems.filter((p) => !/status of 404/.test(p));   // every /lab page asks for /lab/host.json, which is not there
ok(!real.length, 'no page errors: ' + real.slice(0, 4).join(' | '));
await h.finish();
