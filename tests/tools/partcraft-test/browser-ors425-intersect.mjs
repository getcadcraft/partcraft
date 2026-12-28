#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors425-intersect.mjs — ORS4.25 on /lab/partcraft: Surfaces > the curve where two surfaces meet.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4b-25 --lab --timeout 600 -- tools/partcraft-test/browser-ors425-intersect.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors425x/shots'), exact: false, width: 1600, height: 1000 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, shot } = h;
try {
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  await h.open();
  await page.selectOption('[data-workspace]', 'surfaces');
  await page.waitForSelector('[data-nurbs-panel]', { timeout: 60000 });
  await page.evaluate(async () => { const u = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/surfaces-pc\.js/.test(n)); window.__pcS = (await import(u))._state; });
  const S = (expr) => page.evaluate('(() => { const s = window.__pcS.session; return ' + expr + '; })()');
  const note = () => page.evaluate(() => [...document.querySelectorAll('[data-nurbs-panel] .nui-note[aria-live]')].map((e) => e.textContent).join(' '));
  const curve = async (pts) => { await page.click('[data-nurbs-start="curve.points"]'); await page.fill('[data-nurbs-points]', pts); await page.dispatchEvent('[data-nurbs-points]', 'change'); await page.click('[data-nurbs-run]'); await page.waitForTimeout(250); };
  await S('(s.load(null), true)');
  await curve('0, 0, 0\n100, 0, 0'); await curve('0, 100, 0\n100, 100, 0'); await curve('50, -10, -20\n50, 110, -20'); await curve('50, -10, 20\n50, 110, 20');
  const loft = async (a, b) => { await page.click('[data-nurbs-start="surface.loft"]'); await page.click(`[data-nurbs-pick="${a}"]`); await page.click(`[data-nurbs-pick="${b}"]`); await page.click('[data-nurbs-run]'); await page.waitForTimeout(300); };
  const cs = await S('s.doc.items.filter((i) => i.kind === "curve").map((i) => i.id)');
  await loft(cs[0], cs[1]); await loft(cs[2], cs[3]);
  const ss = await S('s.doc.items.filter((i) => i.kind === "surface").map((i) => i.id)');
  ok(ss.length === 2, 'two sheets made: ' + ss.join(' '));
  const label = (await page.textContent('[data-nurbs-start="curve.intersect"]')).trim();
  ok(label === 'Curve where surfaces meet', `the command reads "${label}"`);
  const n0 = await S('s.doc.items.length');
  await page.click('[data-nurbs-start="curve.intersect"]');
  await page.click(`[data-nurbs-pick="${ss[0]}"]`); await page.click(`[data-nurbs-pick="${ss[1]}"]`);
  await page.click('[data-nurbs-run]'); await page.waitForTimeout(500);
  ok((await S('s.doc.items.length')) === n0 + 1 && /1 curve\(s\) made where the surfaces meet/.test(await note()), 'one curve; the panel says: ' + await note());
  const off = await S(`(() => { const c = s.doc.items.at(-1).curve, [a, b] = s.N.curve.domain(c); let worst = 0; const ys = []; for (let k = 0; k <= 20; k++) { const p = s.N.curve.point(c, a + (b - a) * k / 20); worst = Math.max(worst, Math.abs(p[0] - 50), Math.abs(p[2])); ys.push(p[1]); } return [worst, Math.min(...ys), Math.max(...ys)]; })()`);
  ok(off[0] < 1e-6 && Math.abs(off[1]) < 1e-6 && Math.abs(off[2] - 100) < 1e-6, `the curve is the line x 50, z 0, y 0 to 100 (off ${off[0]}, y ${off[1]} to ${off[2]})`);
  await shot('intersect');
  await page.click('[data-nurbs-undo]'); await page.waitForTimeout(300);
  ok((await S('s.doc.items.length')) === n0, 'undo removes it');
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
