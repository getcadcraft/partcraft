#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-quote-pack.mjs — 0.16 MW.1788, the machining quote choice of Save a package (quote-pack.js), on real parts built by the
 * mesh kernel: the summary's fields, the checks before saving, the refusal when the STEP cannot be made, the zip layout and the
 * one-page summary.
 *   node tools/partcraft-test/test-quote-pack.mjs [--verbose]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as F from './fixtures.mjs';   // loads the English words too

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok  ', m); } else { fail++; console.log('FAIL', m); } };

const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), Q = await import(DEV + 'quote-pack.js');
const MC = await import(DEV + 'make-check.js'), PA = await import(DEV + 'part-annotations.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-quote-'));
const stepText = async (regen) => (await import(DEV + 'step-exact.js')).stepExact(regen, 'part').text;
const env = (regen) => ({ M, world: null, regen: async () => regen, step: async () => stepText(regen) });
const unzip = (zip) => {
  const file = path.join(tmp, 'q.zip');
  fs.writeFileSync(file, zip);
  execFileSync('unzip', ['-tq', file], { stdio: 'pipe' });
  return { names: execFileSync('unzip', ['-Z1', file], { encoding: 'utf8' }).trim().split('\n'), read: (n) => execFileSync('unzip', ['-p', file, n], { maxBuffer: 1 << 28 }) };
};
const pdfText = (bytes) => {
  const f = path.join(tmp, 's.pdf'); fs.writeFileSync(f, bytes);
  const r = spawnSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout : null;
};

// a bracket: a block with two threaded holes, a material, a drawing with a title block
const bracket = () => {
  const part = P.newPart('Bracket');
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(60, 40).sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  const h = S.newSketch(); S.addPoint(h, 15, 20); S.addPoint(h, 45, 20);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: h });
  P.addFeature(part, 'hole', { sketch: s2.id, kind: 'tapped', size: 'M8', d: 6.8, depth: 10, through: true, reverse: true, csinkD: 12, csinkAngle: 90 });
  part.material = { name: 'Aluminum 6061', density: 2.7 };
  part.drawing = { section: null, detail: null, notes: [], rings: true, title: { tolerance: 'ISO 2768-m', finish: 'Ra 3.2', number: 'BR-7' } };
  return part;
};
const part = bracket(), regen = K.regenerate(part, M);

// ---------------------------------------------------------------- the summary
const s = Q.quoteSummary(part, regen, { qty: '25', date: new Date(2026, 11, 26) });
ok(s.name === 'Bracket' && s.number === 'BR-7' && s.date === '2026-12-26' && s.quantity === 25, 'name, number, date, quantity: ' + [s.name, s.number, s.date, s.quantity].join(' '));
ok(s.materials.length === 1 && s.materials[0].name === 'Aluminum 6061' && s.finish === 'Ra 3.2' && s.tolerance === 'ISO 2768-m', 'material, finish, tolerance');
ok(s.size.map((v) => +v.toFixed(3)).sort((a, b) => a - b).join() === '10,40,60' && /mm \[.* in\]/.test(s.sizeText[0]), 'size with both units: ' + s.sizeText.join(' | '));
ok(s.mass && s.mass.grams > 40 && s.mass.grams < 65, 'mass: ' + s.mass?.grams);
ok(s.threads.reduce((n, x) => n + x.count, 0) === 2 && /M8/.test(s.threads[0].callout), 'two threads: ' + JSON.stringify(s.threads));
const own = MC.machiningCheck({ positions: regen.mesh.positions, indices: regen.mesh.indices }, MC.DEFAULT_SETS[0].limits);
ok(s.check.failed === own.failed && s.check.set === 'Machining, general', 'the count Check for machining gives: ' + s.check.failed + ' / ' + own.failed);
ok(s.dims.length === 0 && s.frames.length === 0, 'no tolerances yet');
ok(Q.readQty('') === null && Q.readQty('0') === null && Q.readQty('2.5') === null && Q.readQty(' 12 ') === 12, 'readQty');
ok(Q.costQty(part) === null && Q.costQty({ studies: { cost: { process: 'cnc' } } }) === null && Q.costQty({ studies: { cost: { qty: 40 } } }) === 40, 'the cost study\'s quantity is only offered when typed there');

// tolerances: a sketch dimension, a drawing figure, a size note and a frame
{
  const t2 = bracket();
  const c = t2.features[0].sketch.constraints.find((x) => x.type === 'distance');
  c.tol = { plus: 0.1, minus: 0.1 };
  const rg = K.regenerate(t2, M);
  t2.annotations = [{ id: 'an1', kind: 'size', on: { kind: 'face', ref: {} }, at: [0, 0, 0], off: [1, 1], text: '6', plus: 0.01, minus: 0 },
    { id: 'an2', kind: 'fcf', on: { kind: 'face', ref: {} }, at: [0, 0, 0], off: [1, 1], char: 'flatness', tol: 0.05, datums: [] }];
  const g = Q.gatherTolerances(t2, []);
  ok(g.dims.length === 2 && /0\.01/.test(g.dims[0].text) && g.dims[1].band === 0.2, 'tightest first: ' + g.dims.map((x) => x.text).join(' | '));
  ok(g.frames.length === 1 && /flat/i.test(g.frames[0]), 'the frame: ' + g.frames[0]);
  void rg; void PA;
}

// ---------------------------------------------------------------- the checks before saving
ok(Q.quotePreflight(part, regen, { summary: s }).length === 0, 'nothing to say: ' + JSON.stringify(Q.quotePreflight(part, regen, { summary: s })));
{
  const bare = bracket(); delete bare.material; delete bare.drawing;
  const rg = K.regenerate(bare, M);
  const pre = Q.quotePreflight(bare, rg, { summary: Q.quoteSummary(bare, rg, { qty: 3 }) });
  ok(pre.map((x) => x.id).join() === 'material,drawing' && pre.every((x) => x.level === 'warn'), 'no material, no drawing: two warnings: ' + pre.map((x) => x.id));
  const item = { pid: null, part: bare, name: 'Bracket', qty: 3, main: P.toJSON(bare) };
  const out = await Q.buildQuotePackage([item], env(rg), { parts: new Set(['step', 'drawing', 'flat', 'summary']), date: new Date(2026, 11, 26) });
  const z = unzip(out.zip);
  ok(z.names.join('|') === 'Bracket-quote/part.step|Bracket-quote/summary.pdf|Bracket-quote/CONTENTS.txt', 'still saves: ' + z.names.join(', '));
  ok(/drawing\.pdf: The part has no drawing/.test(z.read('Bracket-quote/CONTENTS.txt').toString()), 'and says why there is no drawing');
}
ok(Q.quotePreflight(part, regen, { summary: s, stepError: 'x' }).some((x) => x.level === 'stop' && x.id === 'step'), 'a STEP that cannot be made stops');
ok(Q.quotePreflight(part, { mesh: null }).map((x) => x.id).join() === 'no_solid', 'no solid body stops');

// ---------------------------------------------------------------- the zip
{
  const item = { pid: null, part, name: 'Bracket', qty: 25, main: P.toJSON(part) };
  const out = await Q.buildQuotePackage([item], env(regen), { parts: new Set(['step', 'drawing', 'flat', 'summary']), date: new Date(2026, 11, 26), version: '0.16' });
  const z = unzip(out.zip);
  ok(out.name === 'BR-7-quote.zip' && z.names.join('|') === 'BR-7-quote/part.step|BR-7-quote/drawing.pdf|BR-7-quote/summary.pdf|BR-7-quote/CONTENTS.txt', 'the four files: ' + out.name + ' ' + z.names.join(', '));
  ok(z.read('BR-7-quote/part.step').subarray(0, 13).toString() === 'ISO-10303-21;', 'STEP');
  const txt = pdfText(z.read('BR-7-quote/summary.pdf'));
  if (txt === null) console.log('  skip pdftotext');
  else {
    for (const w of ['Machining quote summary', 'Aluminum 6061', 'ISO 2768-m', 'Ra 3.2', 'M8', '25', 'Problems found: ' + own.failed, 'Advice from the part', 'none on the model']) ok(txt.includes(w), 'the page says ' + w);
  }
  const native = await Q.buildQuotePackage([item], env(regen), { parts: new Set(['step', 'native']) });
  ok(unzip(native.zip).names.includes('BR-7-quote/BR-7.partcraft.json'), 'the part file when ticked');
  let why = null;
  try { await Q.buildQuotePackage([item], { M, regen: async () => regen, step: async () => { throw new Error('boom'); } }, { parts: new Set(['step', 'summary']) }); } catch (e) { why = e.message; }
  ok(why && /STEP/.test(why) && /boom/.test(why), 'refused when the STEP cannot be made: ' + why);
  const two = await Q.buildQuotePackage([item, item], env(regen), { parts: new Set(['step']) });
  ok(unzip(two.zip).names.includes('BR-7-2-quote/part.step'), 'two parts of one name get two folders');
}

// ---------------------------------------------------------------- a long list stays on one page
{
  const long = { ...s, frames: Array.from({ length: 90 }, (_, i) => 'Frame number ' + i), check: { ...s.check, failed: 200, byRule: { wall: 200 }, findings: Array.from({ length: 200 }, (_, i) => ({ rule: 'wall', text: 'Finding number ' + i + ' with a long sentence about what to change on the part so it wraps.' })) } };
  const made = await Q.summaryPdf(long, { paper: 'letter' });
  ok(made.pages === 1 && made.shown.findings < 200, 'one page: ' + made.pages + ', ' + made.shown.findings + ' findings shown');
  const txt = pdfText(made.bytes);
  if (txt !== null) ok(txt.includes('and ' + (200 - made.shown.findings) + ' more') && txt.includes('and ' + (90 - made.shown.frames) + ' more'), 'the rest is counted');
}

// ---------------------------------------------------------------- the assistant tool: saves nothing
{
  const tool = (await import(DEV + 'make-tools.js')).MAKE_TOOL_DEFS.find((d) => d.name === 'quote_package_check');
  const r = await tool.exec({ part: () => part, regen: () => regen, built: async () => {}, manifold: () => M }, { quantity: 5 });
  ok(r.summary.quantity === 5 && r.summary.check.failed === own.failed && r.preflight.length === 0, 'the tool: ' + JSON.stringify(r.preflight));
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`quote pack: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
