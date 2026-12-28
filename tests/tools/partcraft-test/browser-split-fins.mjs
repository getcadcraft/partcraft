#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-split-fins.mjs — MW.1228: Split for printing's Snap fins connector on the pages as they ship, /lab/modelcraft and
 * /lab/partcraft. A 60 mm cube with one flat cut: the fields and the strain line, two closed pieces, the limit warning, a
 * small face, a slanted cut refused, the assembly sheet; the same choice in PartCraft's split window.
 *   tools/gpu-remote/run.sh --session mw1228 --lab -- tools/partcraft-test/browser-split-fins.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/shots/mw1228');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

/** The files of a stored zip. */
function unzip(file) {
  const b = fs.readFileSync(file), out = {};
  for (let o = 0; o + 30 <= b.length && b.readUInt32LE(o) === 0x04034b50;) {
    const size = b.readUInt32LE(o + 18), n = b.readUInt16LE(o + 26), x = b.readUInt16LE(o + 28);
    out[b.toString('utf8', o + 30, o + 30 + n)] = b.subarray(o + 30 + n + x, o + 30 + n + x + size);
    o += 30 + n + x + size;
  }
  return out;
}
async function saved(page, click) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click()]);
  const file = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(file);
  return unzip(file);
}

let files;
const browser = await launch({ webgl: true });
const problems = [], limited = [];
async function newPage(url) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push(url + ' console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() === 429) limited.push(r.url().replace(BASE, '')); });
  page.on('pageerror', (e) => problems.push(url + ' pageerror: ' + e.message));
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  return page;
}

try {
  console.log('\n== ModelCraft');
  let page = await newPage('/lab/modelcraft');
  console.log('  ' + await machine(page));
  const cube = (x, y, z) => page.evaluate(async ([x, y, z]) => {
    const map = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
    const B = await import(Object.entries(map).find(([k]) => /\/modelcraft\/dev\/beginner\.js/.test(k))?.[1]);
    const mc = window.modelcraft, m = mc.model;
    for (const id of [...m.root.insts.keys()]) m.change('clear', () => m.root.insts.delete(id));
    const id = m.change('test cube', (mm) => { const d = B.buildShape(mm, 'box', 'Cube'); return mm.place(mm.root, d.id, [x / 20, 0, 0, 0, 0, y / 20, 0, 0, 0, 0, z / 20, 0, 0, 0, 0, 1]); });
    mc.host.changed?.();
    mc.host.setSel([{ t: 'i', id }]);
    const hint = document.querySelector('[data-hint]');
    if (hint) hint.hidden = true;
    return id;
  }, [x, y, z]);
  const open = async () => {
    await page.click('[data-export-menu] > summary');
    await page.click('[data-export="print3d"]');
    await page.waitForSelector('dialog.mc-dialog [data-print-ok]', { timeout: 120000 });
    await page.click('dialog.mc-dialog [data-prep-tools] button[data-key="tool:split"]');
    await page.waitForSelector('[data-ptool="split"]:not([hidden]) input[name="mcPtool-split-conn"]', { timeout: 120000, state: 'attached' });   // a reopened card keeps "At places", which has no grid line
  };
  const C = '[data-ptool="split"] ';
  const card = () => page.textContent('[data-ptool="split"]');
  const num = async (name, v) => { await page.fill(C + `input[name="mcPtool-split-${name}"]`, String(v)); await page.dispatchEvent(C + `input[name="mcPtool-split-${name}"]`, 'change'); await page.waitForTimeout(300); };
  const val = (name) => page.inputValue(C + `input[name="mcPtool-split-${name}"]`);
  const preview = async () => { await page.click(C + '[data-ptool-act="split-preview"]'); await page.waitForSelector(C + '[data-ptool-result="ok"]', { timeout: 120000 }); await page.waitForTimeout(200); };
  const state = () => page.evaluate(() => { const r = window.modelcraft.splitState().result; return r && { n: r.pieces.length, notes: r.notes, joints: r.joints.map((j) => ({ c: j.connectors.map((c) => ({ kind: c.kind, dir: c.dir })), notes: j.notes })), sizes: r.pieces.map((p) => p.size.map((v) => +v.toFixed(2))) }; });
  const planes = async (at) => {
    await page.check(C + 'input[name="mcPtool-split-mode"][value="planes"]'); await page.waitForTimeout(250);
    await page.fill(C + 'input[name="mcPtool-split-at"]', String(at)); await page.dispatchEvent(C + 'input[name="mcPtool-split-at"]', 'change'); await page.waitForTimeout(300);
  };
  await cube(60, 60, 60);
  await open();
  ok(/What prints is 60 × 60 × 60 mm/.test(await card()), 'the cube is 60 mm');
  await planes(30);
  await page.check(C + 'input[name="mcPtool-split-conn"][value="fins"]'); await page.waitForTimeout(300);
  let text = await card();
  ok(['Snap fins', 'Fin length', 'Fin thickness', 'Fin width', 'Hold', 'Gap between the fins', 'Clearance', 'Strain limit'].every((w) => text.includes(w)) && !/sx\.split/.test(text), 'the Snap fins choice shows its fields');
  ok(text.includes('Pairs per joint') && !text.includes('Tabs per joint'), 'the number per joint is labeled Pairs per joint');
  ok(await val('finL') === '8' && await val('finT') === '1.2' && await val('finW') === '5' && await val('finHold') === '0.4' && await val('finStrainMax') === '2', 'defaults 8, 1.2, 5, 0.4, limit 2');
  const line = async () => ((await card()).match(/Each fin bends [\d.]+ mm: strain [\d.]+ %/) || [''])[0];
  ok(await line() === 'Each fin bends 0.4 mm: strain 1.5 %', 'the strain line: ' + await line());
  ok(!/Fins bend more than the limit/.test(text), 'no warning at the defaults');
  await num('finHold', 0.6);
  ok(/strain 2\.5 %/.test(await line()) && /Fins bend more than the limit/.test(await card()), 'Hold 0.6: the line updates (' + await line() + ') and the warning shows');
  await preview();
  let st = await state();
  ok(st.n === 2 && st.notes.includes('finstrain') && /Fins bend more than the limit/.test(await card()) && /Every piece is closed and passes the 3D-print check/.test(await card()), 'the split still runs with the warning in the result notes');
  await num('finHold', 0.4);
  await preview();
  st = await state(); text = await card();
  ok(st.n === 2 && st.joints[0].c.length === 2 && st.joints[0].c[0].kind === 'fins' && !st.notes.includes('finstrain') && /Every piece is closed and passes the 3D-print check/.test(text), '2 pieces, 2 pairs of fins, both closed: sizes ' + JSON.stringify(st.sizes));
  await page.screenshot({ path: path.join(OUT, '01-modelcraft-fins-preview.png') });
  let files = await saved(page, () => page.click(C + '[data-ptool-act="split-download"]'));
  const txt = String(files['assembly.txt'] || '');
  ok(/2 pairs of snap fins, push straight together/.test(txt) && /until they click/.test(txt) && !/sx\.split/.test(txt) && Object.keys(files).filter((n) => n.endsWith('.stl')).length === 2, 'the zip: 2 STLs and the sheet: ' + txt.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 220));
  await num('finGap', 0.6);
  ok(/The fins would touch/.test(await card()), 'a 0.6 mm gap: the card says the fins would touch');
  await page.click(C + '[data-ptool-act="split-preview"]'); await page.waitForTimeout(2000);
  ok(await page.locator(C + '[data-ptool-result="stale"]').count() === 1 && /The fins would touch/.test(await page.evaluate(() => document.body.innerText)), 'and the split is refused');
  await num('finGap', 1.6);
  await num('tilt', 10);
  await page.click(C + '[data-ptool-act="split-preview"]'); await page.waitForTimeout(2000);
  ok(/Snap fins need a straight cut/.test(await card()), 'a slanted cut is refused in words');
  await num('tilt', 0);
  await preview();
  await page.click(C + '[data-ptool-act="split-apply"]');
  await page.waitForFunction(() => window.modelcraft.model.root.insts.size === 2, null, { timeout: 120000 }).catch(() => {});
  ok(await page.evaluate(() => window.modelcraft.model.root.insts.size === 2), 'Split the model: two pieces in place of the cube');
  await page.click('[data-ptool] [data-ptool-close]');
  await page.evaluate(() => {
    const m = window.modelcraft.model, ids = [...m.root.insts.keys()];
    m.change('pull apart', () => { const i = m.root.insts.get(ids[1]); i.m = i.m.slice(); i.m[12] += 0.05; });
    window.modelcraft.host.changed?.(); window.modelcraft.host.setSel([]);
  }).catch((e) => console.log('  note: could not pull the pieces apart: ' + e.message));
  await page.click('[data-act="extents"]'); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '02-modelcraft-pieces.png') });
  await cube(60, 7, 7);
  await open();
  await planes(30);
  await page.check(C + 'input[name="mcPtool-split-conn"][value="fins"]'); await page.waitForTimeout(300);
  await preview();
  st = await state();
  ok(st.joints[0].c.length === 0 && st.joints[0].notes.includes('small') && /no room for a connector/.test(await card()), 'a 7 × 7 face: the small note and no connector');
  await page.context().close();

  console.log('\n== PartCraft');
  page = await newPage('/lab/partcraft');
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await page.evaluate(() => window.partcraft.built());
  const block = async (w, h, d) => {
    await page.evaluate(async ([w, h, d]) => {
      const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
      const part = P.newPart('Bar'), sk = S.newSketch();
      S.addRect(sk, [0, 0], [w, h]);
      const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(part, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: d });
      window.partcraft.openText(P.toJSON(part), 'Bar.partcraft.json');
    }, [w, h, d]);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.partcraft.built());
  };
  const D = 'dialog.pc-dialog [data-pexp-split] ';
  await block(120, 60, 60);
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-split"]');
  await page.waitForSelector(D);
  for (const a of ['X', 'Y', 'Z']) await page.locator(D + 'label.pc-field', { hasText: 'Bed ' + a }).locator('input').fill('80');   // a longer side would only be turned to fit
  const conn = page.locator(D + 'label.pc-field', { hasText: 'Connectors' }).locator('select');
  const fin = (k) => page.locator(D + `input[data-split-fin="${k}"]`);
  ok(await page.locator(D + '[data-split-fins]').isHidden(), 'pegs: the fin fields are not shown');
  await conn.selectOption('fins');
  ok(await page.locator(D + '[data-split-fins]').isVisible() && await fin('finL').inputValue() === '8' && await fin('finHold').inputValue() === '0.4', 'Snap fins shows its fields with the defaults');
  const fl = () => page.textContent(D + '[data-split-fins-strain]');
  ok(await fl() === 'Each fin bends 0.4 mm: strain 1.5 %', 'the strain line: ' + await fl());
  await fin('finHold').fill('0.6');
  ok(/2\.5 %/.test(await fl()) && await page.locator(D + '[data-split-fins-over]').isVisible(), 'Hold 0.6: ' + await fl() + ' and the warning');
  await page.screenshot({ path: path.join(OUT, '03-partcraft-dialog.png') });
  files = await saved(page, () => page.click('dialog.pc-dialog button:has-text("Split and save")'));
  const t2 = String(files['assembly.txt'] || '');
  ok(Object.keys(files).filter((n) => n.endsWith('.stl')).length === 2 && /2 pairs of snap fins, push straight together/.test(t2) && !/sx\.split|pexp\./.test(t2), 'the zip: 2 pieces and the sheet: ' + t2.split('\n').filter(Boolean).join(' | ').slice(0, 220));
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => /Fins bend more than the limit/.test(document.body.innerText)), 'the result line carries the warning');
  const closed = Object.entries(files).filter(([n]) => n.endsWith('.stl')).every(([, b]) => {
    const n = b.readUInt32LE(80), e = new Map();
    for (let i = 0; i < n; i++) {
      const v = [0, 1, 2].map((j) => { const o = 84 + 50 * i + 12 + 12 * j; return [0, 4, 8].map((k) => b.readFloatLE(o + k).toFixed(3)).join(); });
      for (let j = 0; j < 3; j++) { const a = v[j], c = v[(j + 1) % 3]; if (a !== c) e.set(a + '>' + c, (e.get(a + '>' + c) || 0) + 1); }
    }
    return [...e].every(([k, c]) => e.get(k.split('>').reverse().join('>')) === c);
  });
  ok(closed, 'both STL pieces are closed');
  await page.context().close();
  if (limited.length) console.log('  note: ' + limited.length + ' request(s) rate limited (429): ' + limited.slice(0, 8).join(' '));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) {
  fail++;
  console.log('  FAIL ' + (e.stack || e) + (problems.length ? '\n    ' + problems.join('\n    ') : ''));
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
