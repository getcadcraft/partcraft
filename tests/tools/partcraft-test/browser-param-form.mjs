#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-param-form.mjs — 0.16 MW.1419: the parameter form card on /lab/partcraft (mesh kernel): Set up, the slider that the part
 * follows, one undo step, refusals, sizes, a choice, Reset, rename and delete from the Parameters tab, Problems, save and reload,
 * fill from the web page picks, the command in Find a command. No console errors.
 *   node tools/partcraft-test/browser-param-form.mjs [--state <file>] [--out dir]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok } = h;
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
try {
  const P = await import(new URL('part.js', DEV).href);
  const S = await import(new URL('sketch.js', DEV).href);
  // a width × 20 box, `height` tall, with a round `hole` through it, and a choice variable
  const fresh = async () => {
    const part = P.newPart('Bracket');
    const sk = S.newSketch(), r = S.addRect(sk, [0, 0], [40, 20]);
    S.addConstraint(sk, 'coincident', [sk.entities.find((e) => e.id === r.lines[0]).p1, 'O']);
    const dw = S.addConstraint(sk, 'distance', [r.lines[0]], 40).id;
    S.addConstraint(sk, 'distance', [r.lines[1]], 20);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    const ex = P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
    const at = S.newSketch(); S.addPoint(at, 10, 10);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: at });
    const hole = P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d: 5, through: true });
    part.params = { vars: [{ name: 'width', expr: '40' }, { name: 'height', expr: '10' }, { name: 'hole', expr: '5' }, { name: 'finish', expr: '', kind: 'choice', text: 'matte', choices: ['matte', 'gloss'] }],
      links: [{ target: `${s.id}.${dw}`, expr: 'width' }, { target: `${ex.id}.depth`, expr: 'height' }, { target: `${hole.id}.d`, expr: 'hole' }] };
    return part;
  };
  const reload = async () => {
    await h.open();
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  };
  const openPart = (p) => page.evaluate(async (txt) => { await window.partcraft.openText(txt, 'bracket.partcraft.json'); await window.partcraft.built(); }, typeof p === 'string' ? p : P.toJSON(p));
  const expr = (n) => page.evaluate((n) => { const v = window.partcraft.part.params.vars.find((v) => v.name === n); return v ? (v.kind ? v.text : v.expr) : null; }, n);
  // the box's width in the built mesh
  const meshWidth = () => page.evaluate(async () => { await window.partcraft.built(); const p = window.partcraft.regen.mesh.positions; let lo = Infinity, hi = -Infinity; for (let i = 0; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return Math.round((hi - lo) * 100) / 100; });
  const cardRows = () => page.$$eval('[data-param-form] [data-pform-row]', (n) => n.map((x) => x.dataset.pformRow));
  const tab = async () => { await page.click('#pc-tab-params'); };
  const add = async (name) => { await page.selectOption('[data-pform-add]', name); };
  const field = (i, key, val) => page.fill(`[data-pform-edit="${i}"] [data-pform-field="${key}"]`, val);

  await reload();
  console.log('\n== 1. a part without a form');
  await openPart(await fresh());
  await tab();
  ok(await page.isVisible('[data-param-form-open]'), 'the Form button is under the Parameters heading');
  ok(!(await page.isVisible('[data-param-form]')), 'no card until it is asked for');
  await page.click('[data-param-form-open]');
  ok(/No form yet/.test(await page.textContent('[data-param-form]')), 'the card says there is no form');
  ok(await page.isVisible('[data-pform-setup]') && !(await page.$('[data-pform-reset]')), 'Set up is offered, no Reset');

  console.log('\n== 2. set up');
  await page.click('[data-pform-setup]');
  await add('width'); await field(0, 'label', 'Width'); await field(0, 'min', '20'); await field(0, 'max', '80'); await field(0, 'step', '5');
  await add('hole'); await field(1, 'sizes', '4, 5, 6, 8');
  await add('finish');
  await field(0, 'min', '90');
  await page.click('[data-pform-done]');
  ok(/From must be below To/.test(await page.textContent('[data-pform-error]')), 'From above To is refused in words');
  await field(0, 'min', '20');
  await h.shot('param-form-setup');
  await page.click('[data-pform-done]');
  ok((await cardRows()).join() === 'width,hole,finish', 'the card lists width, hole, finish: ' + (await cardRows()).join());
  const controls = await page.$$eval('[data-param-form] [data-pform-row]', (rows) => rows.map((r) => [...r.querySelectorAll('input, select')].map((e) => e.tagName + (e.type === 'range' ? ':range' : '')).sort().join('+')));
  ok(controls.join(' ') === 'INPUT+INPUT:range SELECT SELECT', 'a slider with a box, a list and a list: ' + controls.join(' '));
  ok(/Width \(mm\)/.test(await page.textContent('[data-pform-row="width"]')), 'label with its unit');
  ok(await page.evaluate(() => { const r = document.querySelector('[data-pform-row="width"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'the card is in view after Done');
  await h.shot('param-form-card');

  console.log('\n== 3. drag, release, undo');
  ok((await meshWidth()) === 40, 'the box is 40 wide');
  await page.locator('[data-pform-slider="width"]').scrollIntoViewIfNeeded();
  const b = await page.locator('[data-pform-slider="width"]').boundingBox();
  const at = (v) => [b.x + 8 + (b.width - 16) * ((v - 20) / 60), b.y + b.height / 2];
  await page.mouse.move(...at(40)); await page.mouse.down();
  await page.mouse.move(...at(60), { steps: 8 });
  await page.waitForTimeout(900);
  const mid = await meshWidth(), midBox = await page.inputValue('[data-pform="width"]');
  ok(mid > 40 && mid === Number(midBox), `while dragging the part follows: ${mid} wide, box says ${midBox}`);
  await page.mouse.move(...at(70), { steps: 6 });
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = Number(await expr('width'));
  ok(after >= 65 && after <= 75 && after % 5 === 0 && (await meshWidth()) === after, `released: width ${after}, mesh the same`);
  await page.click('[data-cmd="undo"]');
  await page.waitForTimeout(500);
  ok((await expr('width')) === '40' && (await meshWidth()) === 40, 'one Undo puts 40 back: ' + (await expr('width')));
  ok((await page.inputValue('[data-pform="width"]')) === '40', 'the card shows 40 again');

  console.log('\n== 4. typed values, sizes, reset');
  await page.fill('[data-pform="width"]', '95'); await page.press('[data-pform="width"]', 'Enter');
  await page.waitForTimeout(400);
  const said = await page.textContent('[data-pform-say="width"]');
  ok(/95 is outside 20 to 80 mm/.test(said) && (await expr('width')) === '40', '95 is refused: ' + said);
  await page.fill('[data-pform="width"]', '55'); await page.press('[data-pform="width"]', 'Enter');
  await page.waitForTimeout(500);
  ok((await expr('width')) === '55' && (await meshWidth()) === 55, '55 typed is set');
  await page.selectOption('[data-pform="hole"]', '6');
  await page.waitForTimeout(500);
  ok((await expr('hole')) === '6', 'hole 6 picked: ' + (await expr('hole')));
  await page.selectOption('[data-pform="finish"]', 'gloss');
  await page.waitForTimeout(500);
  ok((await expr('finish')) === 'gloss', 'finish gloss picked');
  await page.click('[data-pform-reset]');
  await page.waitForTimeout(600);
  ok((await expr('width')) === '40' && (await expr('hole')) === '5' && (await expr('finish')) === 'matte', `Reset: ${await expr('width')}, ${await expr('hole')}, ${await expr('finish')}`);
  await page.click('[data-cmd="undo"]');
  await page.waitForTimeout(500);
  ok((await expr('width')) === '55' && (await expr('hole')) === '6' && (await expr('finish')) === 'gloss', 'Reset was one undo step');
  await page.click('[data-pform-reset]');
  await page.waitForTimeout(500);

  console.log('\n== 5. rename and delete in the Parameters tab');
  await page.evaluate(() => { const i = [...document.querySelectorAll('[data-params] input[maxlength="40"]')].find((x) => x.value === 'width'); i.value = 'w'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(600);
  ok((await cardRows()).join() === 'w,hole,finish' && /Width/.test(await page.textContent('[data-pform-row="w"]')), 'renamed to w: the form still says Width');
  await page.fill('[data-pform="w"]', '50'); await page.press('[data-pform="w"]', 'Enter');
  await page.waitForTimeout(500);
  ok((await expr('w')) === '50' && (await meshWidth()) === 50, 'and still drives it');
  await page.click('[data-params] button.btn-danger[title*="hole"]');
  await page.click('dialog[open] button[data-key="inline"]');
  await page.waitForTimeout(800);
  ok((await cardRows()).join() === 'w,finish', 'hole deleted: its row is gone');
  const probs = () => page.evaluate(() => (window.ccProblems?.store?.list?.() || []).filter((p) => p.code === 'paramform.lost').map((p) => p.text || JSON.stringify(p.msg)));
  ok((await probs()).length === 1 && /hole/.test((await probs())[0]), 'one line in Problems: ' + JSON.stringify(await probs()));
  await page.click('[data-problems-open]');
  await page.waitForSelector('[data-problems-panel]:not([hidden])');
  const words = await page.locator('[data-problem]', { hasText: 'parameter form lost' }).allInnerTexts();
  ok(words.length === 1 && /hole/.test(words[0]), 'and in words on screen: ' + JSON.stringify(words));
  await h.shot('param-form-problems');
  await page.click('[data-problems-close]').catch(() => {});

  console.log('\n== 6. save, reload');
  const saved = await page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  ok(/"paramForm"/.test(saved), 'the file holds the form');
  await reload();
  await openPart(saved);
  await tab();
  await page.click('[data-param-form-open]');
  ok((await cardRows()).join() === 'w,finish' && /Width/.test(await page.textContent('[data-pform-row="w"]')), 'after a reload the form is there');

  console.log('\n== 7. an old part, then the web page picks');
  const plain = await fresh();
  plain.webPage = { mode: 'sliders', picks: [{ name: 'width', min: 20, max: 60, steps: 5 }] };
  await openPart(plain);
  await tab();
  ok(!(await page.isVisible('[data-param-form]')), 'another part opened: the card is closed');
  await page.click('[data-param-form-open]');
  ok(/No form yet/.test(await page.textContent('[data-param-form]')), 'no form, Set up offered');
  await page.click('[data-pform-setup]');
  await page.click('[data-pform-fill]');
  await page.click('[data-pform-done]');
  const r = await page.$eval('[data-pform-slider="width"]', (e) => [e.min, e.max, e.step]);
  ok(r.join() === '20,60,10', 'the rows come with their ranges: ' + r.join());
  await page.click('[data-pform-close]');

  console.log('\n== 8. the command');
  await page.click('#pc-tab-props');
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(500);
  await page.keyboard.type('Parameter form');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  ok(await page.isVisible('[data-param-form] [data-pform-setup]'), 'Find a command: Parameter form opens the card');
  await h.shot('param-form-command');
  ok(!h.problems.length, 'no console errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (e) { ok(false, 'stopped: ' + e.message); }
await h.finish();
