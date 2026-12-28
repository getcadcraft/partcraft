#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// shots-param-form.mjs — the step pictures of the help topic param-form (MW.1419), from /lab in the PRO-cad1 layout. Writes PNGs to tmp/shots/partcraft.
//   tools/gpu-remote/run.sh --session mw1419-shots --lab -- tools/partcraft-test/shots-param-form.mjs
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok } = h;
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
// orange ring and numbered disc, as tools/help-walkthrough-shots.mjs paints them
const ring = async (sel, n, anchor = 'tl', pad = 5) => {
  const b = await page.locator(sel).first().boundingBox();
  await page.evaluate(({ r, pad, n, anchor }) => {
    const mk = (css, text = '') => { const d = document.createElement('div'); d.setAttribute('data-hw-ring', ''); d.textContent = text; d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;' + css; document.body.appendChild(d); };
    mk(`border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:${r.x - pad}px;top:${r.y - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`);
    mk(`width:46px;height:46px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);font:700 26px/40px Arial,sans-serif;text-align:center;left:${anchor === 'ml' ? r.x - pad - 52 : (anchor[1] === 'r' ? r.x + r.width + pad : r.x - pad) - 23}px;top:${anchor === 'ml' ? r.y + r.height / 2 - 23 : (anchor[0] === 'b' ? r.y + r.height + pad : r.y - pad) - 23}px`, String(n));
  }, { r: b, pad, n, anchor });
};
const clear = () => page.evaluate(() => document.querySelectorAll('[data-hw-ring]').forEach((n) => n.remove()));
// scroll the panel only (scrollIntoView would move the whole app too)
const top = (sel) => page.evaluate((s) => {
  const e = document.querySelector(s);
  let p = e.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (p) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 64;
  window.scrollTo(0, 0);
}, sel);
const fit = () => page.getByRole('button', { name: 'Fit', exact: true }).last().click();
const settle = async () => { await page.evaluate(() => window.partcraft.built()); await page.mouse.move(700, 860); await page.waitForTimeout(900); };
const take = async (name) => { await h.shot(name); await clear(); };
try {
  const P = await import(new URL('part.js', DEV).href);
  const S = await import(new URL('sketch.js', DEV).href);
  const part = P.newPart('Block');
  const sk = S.newSketch(), r = S.addRect(sk, [0, 0], [40, 20]);
  S.addConstraint(sk, 'coincident', [sk.entities.find((e) => e.id === r.lines[0]).p1, 'O']);
  const dw = S.addConstraint(sk, 'distance', [r.lines[0]], 40).id;
  S.addConstraint(sk, 'distance', [r.lines[1]], 20);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  const at = S.newSketch(); S.addPoint(at, 10, 10);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: at });
  const hole = P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d: 5, through: true });
  part.params = { vars: [{ name: 'width', expr: '40' }, { name: 'hole', expr: '5' }], links: [{ target: `${s.id}.${dw}`, expr: 'width' }, { target: `${hole.id}.d`, expr: 'hole' }] };

  await h.open('/lab/partcraft?shot=1&workspace=pro-cad1');
  await page.waitForTimeout(2000);
  await page.evaluate(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  await page.evaluate(async (txt) => { await window.partcraft.openText(txt, 'block.partcraft.json'); await window.partcraft.built(); }, P.toJSON(part));
  await fit();
  await page.click('#pc-tab-params');
  await settle();
  await ring('[data-param-form-open]', 1, 'bl'); await take('param-form-1');

  await page.click('[data-param-form-open]');
  await page.click('[data-pform-setup]');
  const field = (i, key, val) => page.fill(`[data-pform-edit="${i}"] [data-pform-field="${key}"]`, val);
  await page.selectOption('[data-pform-add]', 'width'); await field(0, 'label', 'Width'); await field(0, 'min', '20'); await field(0, 'max', '80'); await field(0, 'step', '5');
  await page.selectOption('[data-pform-add]', 'hole'); await field(1, 'label', 'Hole size'); await field(1, 'sizes', '4, 5, 6, 8');
  await top('[data-param-form]'); await settle();
  await ring('[data-pform-done]', 2, 'bl'); await take('param-form-2');

  await page.click('[data-pform-done]');
  await top('[data-param-form]'); await settle();
  await ring('[data-param-form]', 3, 'ml', 3); await take('param-form-3');

  await page.fill('[data-pform="width"]', '70'); await page.press('[data-pform="width"]', 'Enter');
  await page.waitForTimeout(600);
  await page.selectOption('[data-pform="hole"]', '8');
  await page.waitForTimeout(600);
  await fit();
  await top('[data-param-form]'); await settle();
  await ring('[data-pform-row="width"]', 4, 'ml', 3); await take('param-form-4');
  const v = await page.evaluate(() => window.partcraft.part.params.vars.map((x) => x.expr).join());
  ok(v === '70,8', 'width 70 and hole 8 set: ' + v);
  ok(!h.problems.length, 'no console errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (e) { ok(false, 'stopped: ' + e.message); }
await h.finish();
