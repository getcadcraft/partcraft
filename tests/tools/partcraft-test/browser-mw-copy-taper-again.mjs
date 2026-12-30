#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-mw-copy-taper-again.mjs — 0.16 MW.1263 on https://getcadcraft.com/lab/partcraft (headless Chromium): move a single copy of a
 * Linear and a Circular pattern, a taper angle on a Sweep, Shift+Enter / Shift+Done to start a tool again. Exact Solids on.
 *   node tools/partcraft-test/browser-mw-copy-taper-again.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, built, shot } = h;
const near = (a, b, r = 1e-3) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));

// the middle of the box of every face of the built mesh, by face name
const facts = () => pc(() => {
  const w = window.partcraft, r = w.regen, m = r.mesh || {}, box = {};
  const P = m.positions || m.pos || m.vertices, I = m.indices || m.index, F = m.triFace;
  if (P && I && F) for (let t = 0; t < F.length; t++) {
    const name = r.faces?.[F[t]]?.name; if (!name) continue;
    const b = box[name] ||= [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
    for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; for (let c = 0; c < 3; c++) { const x = P[v * 3 + c]; b[0][c] = Math.min(b[0][c], x); b[1][c] = Math.max(b[1][c], x); } }
  }
  return {
    keys: Object.keys(m), vol: r.stats?.volume ?? null, min: r.stats?.bbox.min, max: r.stats?.bbox.max,
    mid: Object.fromEntries(Object.entries(box).map(([n, [a, b]]) => [n, a.map((v, c) => (v + b[c]) / 2)])),
    bad: [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message),
    features: w.part.features.map((f) => JSON.parse(JSON.stringify(f))),
    status: document.querySelector('[data-status]')?.textContent || '',
    panel: document.querySelector('[data-moved-list]')?.textContent || '',
    hint: document.querySelector('[data-again-hint]')?.textContent || '',
    note: document.querySelector('[data-sweep-taper-note]')?.textContent || '',
    mode: document.querySelector('[data-cmd="pick-done"]') ? true : false,
  };
});
const copyMid = (r, id, n) => {
  const list = Object.entries(r.mid).filter(([name]) => new RegExp('@' + id + '#' + n + '(?![0-9])').test(name)).map(([, v]) => v);
  return list.length ? [0, 1, 2].map((c) => list.reduce((a, v) => a + v[c], 0) / list.length) : null;
};
const at = (v) => (v ? v.map((x) => +x.toFixed(3)).join(', ') : 'gone');

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await pc(() => window.partcraft.exactReady && window.partcraft.exactReady());
  await page.waitForFunction(() => window.partcraft.useExact, null, { timeout: 60000 }).catch(() => console.log('  (Exact Solids not ready after 60 s)'));   // the add-on can arrive after the page is ready
  await built();
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
  const load = async (part) => { await pc(([t]) => window.partcraft.openText(t, 'MW1263.partcraft.json'), [P.toJSON(part)]); await built(); };
  const sketch = (part, plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
  const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(150); };
  const box = async (sel, v) => { const b = page.locator(sel).first(); await b.fill(String(v)); await b.dispatchEvent('change'); await built(); };
  const move = async (n, a, b, c) => { for (const [k, v] of [['n', n], ['along', a], ['across', b], ['up', c]]) await page.fill(`[data-move-field="${k}"]`, String(v)); await page.click('[data-move-apply]'); await built(); await page.waitForTimeout(150); };

  console.log('== linear pattern: a plate with a hole, 5 holes');
  const plate = P.newPart('Plate');
  const s1 = sketch(plate, front, (sk) => S.addRect(sk, [-10, -15], [110, 15]));
  P.addFeature(plate, 'extrude', { sketch: s1, op: 'add', depth: 5 });
  const s2 = sketch(plate, front, (sk) => S.addCircle(sk, [0, 0], 3));
  const cut = P.addFeature(plate, 'extrude', { sketch: s2, op: 'cut', end: 'through', depth: 5, reverse: true });
  const pat = P.addFeature(plate, 'lpattern', { seeds: [cut.id], count: 5, spacing: 20, dir: { kind: 'world', axis: 'x' } });
  await load(plate);
  let r = await facts();
  const vol0 = r.vol;
  ok(r.bad.length === 0 && copyMid(r, pat.id, 3) && near(copyMid(r, pat.id, 3)[0], 60), `plate built (mesh keys ${r.keys}); copy 3 at x ${at(copyMid(r, pat.id, 3))}; ${r.bad}`);
  const ms = () => pc(() => (document.body.textContent.match(/Rebuilt in ([0-9]+) ms/) || [])[1]);
  console.log('  time before the move: ' + await ms() + ' ms');
  await select(pat.id);
  await move(3, 4, 0, 0);
  console.log('  time after the move: ' + await ms() + ' ms');
  r = await facts();
  ok(near(copyMid(r, pat.id, 3)[0], 64) && near(copyMid(r, pat.id, 2)[0], 40) && near(copyMid(r, pat.id, 4)[0], 80) && near(r.vol, vol0), `copy 3 moved 4 along: x ${at(copyMid(r, pat.id, 3))}; copy 2 ${at(copyMid(r, pat.id, 2))}; copy 4 ${at(copyMid(r, pat.id, 4))}`);
  ok(/3: 4, 0, 0/.test(r.panel) && await page.locator('[data-moved-reset="3"]').count() === 1, `the list says "${r.panel}"`);
  await shot('mw1263-1-moved');
  await box('[data-skip-text]', '2');
  r = await facts();
  ok(!copyMid(r, pat.id, 2) && near(copyMid(r, pat.id, 3)[0], 64), `copy 2 skipped, numbers unchanged: copy 3 at ${at(copyMid(r, pat.id, 3))}`);
  await select(pat.id);
  const sp = page.getByLabel('Spacing (mm)'); await sp.fill('22'); await sp.dispatchEvent('change'); await built();
  r = await facts();
  ok(near(copyMid(r, pat.id, 3)[0], 70), `spacing 22: copy 3 keeps its offset, at ${at(copyMid(r, pat.id, 3))} (66 + 4)`);
  const text = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc(() => window.partcraft.openText('{"format":"partcraft","version":2,"name":"x","units":"mm","resolution":64,"seq":1,"rollback":null,"features":[]}', 'empty.partcraft.json')); await built();
  await pc((t) => window.partcraft.openText(t, 'moved.partcraft.json'), text); await built();
  r = await facts();
  ok(JSON.parse(text).version === 176 && near(copyMid(r, pat.id, 3)[0], 70) && !copyMid(r, pat.id, 2), `saved (version ${JSON.parse(text).version}) and opened again: copy 3 at ${at(copyMid(r, pat.id, 3))}`);
  await select(pat.id);
  await page.click('[data-moved-reset="3"]'); await built();
  r = await facts();
  ok(near(copyMid(r, pat.id, 3)[0], 66) && !r.features.find((f) => f.id === pat.id).moved, `Reset: copy 3 back at ${at(copyMid(r, pat.id, 3))}`);
  await select(pat.id);
  await move(9, 1, 0, 0);
  r = await facts();
  ok(/1 to 4/.test(r.status), `copy 9 refused: "${r.status}"`);

  console.log('== circular pattern');
  const disc = P.newPart('Disc');
  const c1 = sketch(disc, front, (sk) => S.addCircle(sk, [0, 0], 40));
  P.addFeature(disc, 'extrude', { sketch: c1, op: 'add', depth: 5 });
  const c2 = sketch(disc, front, (sk) => S.addCircle(sk, [25, 0], 3));
  const hole = P.addFeature(disc, 'extrude', { sketch: c2, op: 'cut', end: 'through', depth: 5, reverse: true });
  const ring = P.addFeature(disc, 'cpattern', { seeds: [hole.id], count: 4, angle: 360, axis: { kind: 'world', axis: 'z' } });
  await load(disc);
  r = await facts();
  const q0 = copyMid(r, ring.id, 1);
  ok(r.bad.length === 0 && q0 && near(q0[0], 0) && near(q0[1], 25), `copy 1 at ${at(q0)}; ${r.bad}`);
  await select(ring.id);
  await move(1, 2, 3, 0);
  r = await facts();
  const q1 = copyMid(r, ring.id, 1);
  ok(q1 && near(q1[0], -2) && near(q1[1], 28), `moved 2 along (tangent), 3 across (outward): ${at(q1)} (want -2, 28)`);
  await shot('mw1263-2-circular');

  console.log('== sweep taper');
  const sweep = (path) => {
    const part = P.newPart('Taper');
    const pf = sketch(part, right, (sk) => S.addRect(sk, [-10, -10], [10, 10]));
    const pa = sketch(part, front, path);
    const f = P.addFeature(part, 'sweep', { sketch: pf, path: [{ sketch: pa }] });
    return { part, f };
  };
  const t3 = Math.tan(3 * Math.PI / 180), vol = (a, t, L) => a * a * L + 2 * a * t * L * L + 4 * t * t * L ** 3 / 3;
  const straight = sweep((sk) => S.addLine(sk, [0, 0], [50, 0]));
  await load(straight.part);
  await select(straight.f.id);
  r = await facts();
  ok(r.bad.length === 0 && near(r.vol, 20000), `plain sweep: ${r.vol}; ${r.bad}`);
  await box('[data-sweep-taper]', 3);
  r = await facts();
  ok(r.bad.length === 0 && near(r.vol, vol(20, t3, 50)) && near(r.max[1] - r.min[1], 20 + 100 * t3), `+3: volume ${r.vol} (want ${vol(20, t3, 50)}), end width ${r.max[1] - r.min[1]} (want ${20 + 100 * t3}); ${r.bad}`);
  await select(straight.f.id);
  r = await facts();
  ok(/one or the other/.test(r.note) && await page.evaluate((id) => document.querySelector(`[data-param-key="${id}.scale"]`)?.disabled, straight.f.id), `end scale greyed, note "${r.note}"`);
  await shot('mw1263-3-taper');
  await box('[data-sweep-taper]', -3);
  r = await facts();
  ok(near(r.vol, vol(20, -t3, 50)), `-3 narrows: ${r.vol}`);
  await select(straight.f.id);
  await box('[data-sweep-taper]', -15);
  r = await facts();
  ok(r.bad.some((b) => /at 37\.32 mm of 50/.test(b)), `-15 refused: ${r.bad}`);
  await select(straight.f.id);
  await box('[data-sweep-taper]', 0);
  r = await facts();
  ok(r.bad.length === 0 && near(r.vol, 20000) && !('taper' in r.features.at(-1)), `taper 0: today's body ${r.vol}`);
  for (const [label, path, L] of [['L path', (sk) => { S.addLine(sk, [0, 0], [40, 0]); S.addLine(sk, [40, 0], [40, 40]); }, 80], ['arc path', (sk) => S.addArc(sk, [0, 50], [0, 0], [50, 50]), 25 * Math.PI]]) {
    const m = sweep(path); m.f.taper = 3;
    await load(m.part);
    r = await facts();
    ok(r.bad.length === 0 && near(r.vol, vol(20, t3, L), 2e-2), `${label} +3: volume ${r.vol} (about ${vol(20, t3, L)}); box ${at(r.min)} .. ${at(r.max)}; ${r.bad}`);
    await shot(`mw1263-4-${label.replace(' ', '-')}`);
  }

  const tw = sweep((sk) => S.addLine(sk, [0, 0], [50, 0])); tw.f.taper = 3; tw.f.twist = 90;
  await load(tw.part);
  r = await facts();
  ok(r.bad.length === 0 && near(r.vol, vol(20, t3, 50), 3e-2), `taper with twist 90: volume ${r.vol} (about ${vol(20, t3, 50)}); ${r.bad}`);
  await shot('mw1263-4b-twist');

  console.log('== apply and start again');
  const blk = P.newPart('Again');
  const b1 = sketch(blk, front, (sk) => S.addRect(sk, [0, 0], [40, 30]));
  const e1 = P.addFeature(blk, 'extrude', { sketch: b1, op: 'add', depth: 12 });
  const b2 = sketch(blk, front, (sk) => S.addRect(sk, [60, 0], [70, 10]));
  await load(blk);
  await select(e1.id);
  r = await facts();
  ok(/Shift\+Enter/.test(r.hint), `hint in the panel: "${r.hint}"`);
  const depth = page.locator(`[data-param-key="${e1.id}.depth"]`).first();
  await depth.fill('17'); await depth.press('Shift+Enter'); await page.waitForTimeout(800); await built();
  r = await facts();
  let ex = r.features.filter((f) => f.type === 'extrude');
  ok(ex.length === 2 && ex[0].depth === 17 && ex[1].depth === 17 && ex[1].sketch === b2, `Shift+Enter in the Depth box: the number was set (${ex[0]?.depth}) and Extrude opened again with ${ex[1]?.depth} on the next free sketch`);
  await shot('mw1263-5-again');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const n0 = r.features.length;
  // a fillet: start it empty, then Shift+click Done
  await pc(() => document.querySelector('[data-cmd="fillet"]').click()); await page.waitForTimeout(800); await built();
  r = await facts();
  const f1 = r.features.at(-1);
  ok(r.features.length === n0 + 1 && f1.type === 'fillet' && !f1.edges.length, `Fillet started with nothing picked: ${f1.name}`);
  const radius = page.locator(`[data-param-key="${f1.id}.r"]`).first();
  if (await radius.count()) { await radius.fill('1.5'); await radius.dispatchEvent('change'); await built(); }
  const done = page.locator('[data-cmd="pick-done"]').first();
  if (await done.isVisible()) await done.click({ modifiers: ['Shift'] });
  else await pc(() => document.querySelector('[data-cmd="pick-done"]').dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(800); await built();
  r = await facts();
  const fl = r.features.filter((f) => f.type === 'fillet');
  ok(fl.length === 2 && fl[1].r === fl[0].r && !fl[1].edges.length, `Shift+click Done: a second Fillet with radius ${fl[1]?.r} (first ${fl[0]?.r}) and nothing picked`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); await built();
  r = await facts();
  ok(r.features.filter((f) => f.type === 'fillet').length === 1, `Escape: the empty restarted Fillet is gone (${r.features.filter((f) => f.type === 'fillet').length} left), status "${r.status}"`);
  await pc(() => window.partcraft.openText('{"format":"partcraft","version":2,"name":"x","units":"mm","resolution":64,"seq":1,"rollback":null,"features":[]}', 'empty.partcraft.json')); await built();
  await load(blk);
  await select(e1.id);
  const d2 = page.locator(`[data-param-key="${e1.id}.depth"]`).first();
  await d2.fill('9'); await d2.press('Enter'); await built();
  r = await facts();
  ok(r.features.filter((f) => f.type === 'extrude').length === 1, 'plain Enter is as before: no second feature');

  console.log('== the OK button');
  await select(e1.id);
  const okb = page.locator('[data-feature-ok]');
  ok(await okb.count() === 1 && await okb.isVisible(), 'an OK button at the foot of the Extrude panel');
  await okb.scrollIntoViewIfNeeded(); await shot('mw1263-6-ok');
  await okb.click(); await page.waitForTimeout(400);
  r = await facts();
  ok(r.features.filter((f) => f.type === 'extrude').length === 1 && await okb.count() === 0, 'plain OK closes the panel, no second feature');
  await select(e1.id);
  await okb.click({ modifiers: ['Shift'] }); await page.waitForTimeout(800); await built();
  r = await facts();
  ex = r.features.filter((f) => f.type === 'extrude');
  ok(ex.length === 2 && ex[1].depth === ex[0].depth && ex[1].sketch === b2, `Shift+click OK: a second Extrude, depth ${ex[1]?.depth}, on the free sketch`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  for (const [type, key, value] of [['fillet', 'r', 1.5], ['chamfer', 'd', 1.25], ['shell', 't', 1.75], ['draft', 'angle', 4]]) {
    await load(blk);
    await pc((c) => document.querySelector(`[data-cmd="${c}"]`).click(), type); await page.waitForTimeout(900); await built();
    r = await facts();
    const a = r.features.at(-1);
    if (a.type !== type) { ok(false, `${type} did not start: ${r.status}`); continue; }
    const k = Object.keys(a).includes(key) ? key : null;
    const inp = page.locator(`[data-param-key="${a.id}.${k || key}"]`).first();
    if (await inp.count()) { await inp.fill(String(value)); await inp.dispatchEvent('change'); await built(); }
    await okb.click({ modifiers: ['Shift'] }); await page.waitForTimeout(900); await built();
    r = await facts();
    const list = r.features.filter((f) => f.type === type);
    const same = list.length === 2 && JSON.stringify(list[0][key] ?? null) === JSON.stringify(list[1][key] ?? null);
    ok(same && !(list[1].edges?.length || list[1].faces?.length), `${type}: Shift+click OK opens it again, ${key} ${list[1]?.[key]} (first ${list[0]?.[key]}, typed ${await inp.count() ? value : 'none: ' + Object.keys(a)}), nothing picked`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500); await built();
    r = await facts();
    ok(r.features.filter((f) => f.type === type).length === 1, `${type}: Escape removes the empty one`);
  }

  // the page keeps at most 12 files open: start again with a fresh one
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await h.open();
  await page.waitForFunction(() => window.partcraft.useExact, null, { timeout: 30000 }).catch(() => {});
  await built();
  const noRecover = () => pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((e) => e.remove()));   // the reload offers the files back

  for (const type of ['hole', 'revolve']) {
    const part = P.newPart('Again ' + type);
    const k1 = sketch(part, front, (sk) => S.addRect(sk, [0, 0], [40, 30]));
    P.addFeature(part, 'extrude', { sketch: k1, op: 'add', depth: 12 });
    let first;
    if (type === 'hole') {
      const h1 = sketch(part, front, (sk) => S.addCircle(sk, [10, 10], 3));
      sketch(part, front, (sk) => S.addCircle(sk, [30, 10], 3));
      first = P.addFeature(part, 'hole', { sketch: h1, dia: 4.5 });
    } else {
      const ring = () => sketch(part, front, (sk) => { S.addRect(sk, [50, 0], [55, 5]); S.addLine(sk, [45, -5], [45, 10]).construction = true; });
      const v1 = ring(); ring();
      first = P.addFeature(part, 'revolve', { sketch: v1, op: 'add', angle: 123 });
    }
    await load(part);
    await noRecover();
    await select(first.id);
    await noRecover();
    await okb.click({ modifiers: ['Shift'] }); await page.waitForTimeout(900); await built();
    r = await facts();
    const list = r.features.filter((f) => f.type === type);
    const key = type === 'hole' ? 'dia' : 'angle';
    ok(list.length === 2 && list[0][key] === list[1][key], `${type}: Shift+click OK opens it again, ${key} ${list[1]?.[key]} (first ${list[0]?.[key]}); status "${r.status}"; ${r.bad}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
