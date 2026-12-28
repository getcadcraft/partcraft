#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-mw-again-hole.mjs — 0.16 MW.1263 on https://getcadcraft.com/lab/partcraft (headless Chromium): move a single copy of a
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

// every step says where it is and gives up after a while with what is on screen, so a stall names itself
const step = async (name, run, ms = 45000) => {
  console.log(`  > ${name}`);
  let timer;
  const late = new Promise((_, rej) => { timer = setTimeout(async () => {
    const seen = await Promise.race([pc(() => ({ status: document.querySelector('[data-status]')?.textContent, dialogs: [...document.querySelectorAll('dialog[open], .modal.show, [data-autosave-dialog]')].map((e) => e.textContent.replace(/\s+/g, ' ').slice(0, 200)) })), new Promise((r) => setTimeout(() => r('page does not answer'), 5000))]).catch((e) => e.message);
    rej(new Error(`stalled at "${name}": ${JSON.stringify(seen)}`));
  }, ms); });
  try { return await Promise.race([run(), late]); } finally { clearTimeout(timer); }
};

try {
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await step('open', () => h.open());
  await step('built', () => built());
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
  const load = async (part) => { await pc(([t]) => window.partcraft.openText(t, 'MW1263.partcraft.json'), [P.toJSON(part)]); await built(); };
  const sketch = (part, plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
  const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(150); };
  const box = async (sel, v) => { const b = page.locator(sel).first(); await b.fill(String(v)); await b.dispatchEvent('change'); await built(); };
  const move = async (n, a, b, c) => { for (const [k, v] of [['n', n], ['along', a], ['across', b], ['up', c]]) await page.fill(`[data-move-field="${k}"]`, String(v)); await page.click('[data-move-apply]'); await built(); await page.waitForTimeout(150); };

  const okb = page.locator('[data-feature-ok]');
  const noRecover = () => pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((e) => e.remove()));
  let r;
  for (const type of ['hole', 'revolve']) {
    console.log(`  .. ${type}`);
    const part = P.newPart('Again ' + type);
    const k1 = sketch(part, front, (sk) => S.addRect(sk, [0, 0], [40, 30]));
    P.addFeature(part, 'extrude', { sketch: k1, op: 'add', depth: 12 });
    let first;
    if (type === 'hole') {
      const h1 = sketch(part, front, (sk) => S.addPoint(sk, 10, 10));
      sketch(part, front, (sk) => S.addPoint(sk, 30, 10));
      first = P.addFeature(part, 'hole', { sketch: h1, d: 4.5, reverse: true });
    } else {
      const ring = () => sketch(part, front, (sk) => { S.addRect(sk, [50, 0], [55, 5]); S.addLine(sk, [45, -5], [45, 10], { construction: true }); });
      const v1 = ring(); ring();
      first = P.addFeature(part, 'revolve', { sketch: v1, op: 'add', angle: 123 });
    }
    await step('load', () => load(part));
    await noRecover();
    await step('select', () => select(first.id));
    await noRecover();
    await step('Shift+click OK', () => okb.click({ modifiers: ['Shift'] }));
    await page.waitForTimeout(900);
    await step('rebuild after OK', () => built());
    r = await step('facts', () => facts());
    const list = r.features.filter((f) => f.type === type);
    const key = type === 'hole' ? 'd' : 'angle';
    ok(list.length === 2 && list[0][key] === list[1][key] && list[1].sketch !== list[0].sketch && !r.bad.length, `${type}: Shift+click OK opens it again, ${key} ${list[1]?.[key]} (first ${list[0]?.[key]}); status "${r.status}"; ${r.bad}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
