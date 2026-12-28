#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-face-names.mjs — MW.1378 in the real /lab/partcraft page: the two ticks among the export settings (kept after a reload), a block
 * with a hole and a fillet exported as STEP (exact AP242 and AP203, faceted) with the names and the CSV list, the tick off, and the files opened
 * again with their names shown (hover and the face panel).
 *   tools/gpu-remote/run.sh --session mw1378 --lab -- tools/partcraft-test/browser-step-face-names.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, remote } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, remote ? 'tmp/shots' : 'tmp/mw1378/shots');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + d : '')); } };

const browser = await launch({});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const cookie = await labCookie();
if (cookie) await ctx.addCookies(Array.isArray(cookie) ? cookie : [cookie]);
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const wait = (ms) => page.waitForTimeout(ms);
const built = () => page.waitForFunction(() => window.partcraft && !window.partcraft.inflight && !!window.partcraft.regen?.mesh, null, { timeout: 90000 }).catch(() => {});
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const load = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' }); await page.waitForFunction(() => !!window.partcraft, null, { timeout: 90000 }); await wait(3000); };

const files = [];
page.on('download', async (d) => { const to = path.join(SHOTS, files.length + '-' + d.suggestedFilename()); files.push({ name: d.suggestedFilename(), path: to, ready: d.saveAs(to) }); });
/** Click an export command; → { step, csv, said } */
async function exportAs(cmd) {
  const from = files.length;
  await page.evaluate((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd);
  for (let i = 0; i < 90 && !files.slice(from).some((f) => f.name.endsWith('.step')); i++) await wait(1000);
  await wait(2000);
  const got = {};
  for (const f of files.slice(from)) { await f.ready; got[f.name.endsWith('.csv') ? 'csv' : 'step'] = fs.readFileSync(f.path, 'utf8'); got[(f.name.endsWith('.csv') ? 'csv' : 'step') + 'Path'] = f.path; }
  got.said = await status();
  return got;
}
const namesIn = (text = '') => [...text.matchAll(/(?:ADVANCED_FACE|FACE_SURFACE)\('((?:[^']|'')*)'/g)].map((m) => m[1]);
const uniq = (a) => [...new Set(a)].sort();

async function openBlock() {
  const json = await page.evaluate(async () => {
    const { P, S } = window.partcraft, part = P.newPart('Block'), sk = S.newSketch();
    S.addRect(sk, [0, 0], [60, 40]); S.addCircle(sk, [25, 20], 5);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    await window.partcraft.openText(P.toJSON(part), 'Block.partcraft.json');
    return null;
  });
  await built(); await wait(2000);
  await page.evaluate(async () => {
    const w = window.partcraft, { P } = w;
    const e = w.regen.edges.find((x) => x.type === 'line' && Math.abs(x.a[1] - x.b[1]) > 19);
    const part = P.readPart(P.toJSON(w.part));
    P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 3 });
    await w.openText(P.toJSON(part), 'Block.partcraft.json');
  });
  await built(); await wait(2500);
  await page.evaluate(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await wait(800);
}

/** A screen point over a face that passes `want` (a source string tested in the page against the face record). */
async function pointOnFace(want) {
  return page.evaluate((src) => {
    const w = window.partcraft, c = w.view.canvas || document.querySelector('canvas'), r = c.getBoundingClientRect(), test = new Function('f', 'return ' + src);
    for (let y = r.top + 30; y < r.bottom - 30; y += 12) for (let x = r.left + 30; x < r.right - 30; x += 12) {
      if (document.elementFromPoint(x, y) !== c) continue;
      const h = w.view.pickAt(x, y), f = h && h.kind === 'face' && h.face !== undefined ? w.regen.faces[h.face] : null;
      if (f && test(f)) return [x, y];
    }
    return null;
  }, want);
}

try {
  await load();
  await openBlock();
  const facesNow = await page.evaluate(() => window.partcraft.regen.faces.map((f) => f.name));
  console.log('    faces: ' + facesNow.join(' ') + ' · ' + await page.evaluate(() => JSON.stringify(window.partcraft.regen.krn?.method || window.partcraft.regen.krn?.fallback || 'mesh kernel')));

  // tick off first: the file as it is today
  const off = await exportAs('export-step');
  ok(!!off.step && uniq(namesIn(off.step)).filter(Boolean).length <= facesNow.length && !off.csv, 'tick off: one STEP file, no list', off.said);

  // the two ticks among the export settings
  const ticks = page.locator('[data-step-face-ticks]');
  await ticks.scrollIntoViewIfNeeded({ timeout: 15000 });
  ok(await page.isDisabled('[data-step-face-ticks] [data-step-face-list]'), 'the list tick is greyed while the names tick is off');
  await page.check('[data-step-face-ticks] [data-step-face-names]');
  await page.check('[data-step-face-ticks] [data-step-face-list]');
  await shot('ticks');
  await load(); await openBlock();
  ok(await page.isChecked('[data-step-face-ticks] [data-step-face-names]') && await page.isChecked('[data-step-face-ticks] [data-step-face-list]'), 'both ticks are kept after a reload');

  const on = await exportAs('export-step');
  const names = uniq(namesIn(on.step));
  console.log('    said: ' + on.said);
  ok(!!on.step && JSON.stringify(names) === JSON.stringify(uniq(facesNow)), 'AP242: one name per face, each the face\'s own', names.join(' '));
  ok(!!on.csv && JSON.stringify(uniq(on.csv.trim().split('\r\n').slice(1).map((l) => l.split(',')[0]))) === JSON.stringify(names), 'the CSV lists the same names', on.csv || 'no csv');
  ok(/Face names written: /.test(on.said) && /List of names saved as /.test(on.said), 'the status line says so', on.said);
  const p203 = await exportAs('export-step203');
  ok(!!p203.step && JSON.stringify(uniq(namesIn(p203.step))) === JSON.stringify(names) && /CONFIG|AP203|203/i.test(p203.step.slice(0, 600)), 'AP203 carries the names', p203.said);
  const faceted = await exportAs('export-step-faceted');
  ok(!!faceted.step && JSON.stringify(uniq(namesIn(faceted.step))) === JSON.stringify(names), 'faceted: the same names', faceted.said);
  const dataOf = (t) => t.slice(t.indexOf('DATA;'));

  // tick off again: byte-equal to the first apart from the header
  await page.uncheck('[data-step-face-ticks] [data-step-face-names]');
  const off2 = await exportAs('export-step');
  ok(dataOf(off2.step) === dataOf(off.step), 'tick off again: the same data section as before');
  await page.check('[data-step-face-ticks] [data-step-face-names]');

  // open the files again
  for (const [label, file] of [['exact', on.stepPath], ['faceted', faceted.stepPath]]) {
    await load();
    await page.setInputFiles('[data-file]', file);
    // whichever box asks
    for (let i = 0; i < 60; i++) {
      await wait(1000);
      const key = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); const b = d && (d.querySelector('button[data-key="new"]') || d.querySelector('button[data-key="faces"]') || d.querySelector('.is-primary')); if (b) b.click(); return !!b; });
      if (!key && await page.evaluate(() => window.partcraft.part.features.some((f) => f.type === 'import') && !window.partcraft.inflight && !!window.partcraft.regen?.mesh)) break;
    }
    await built(); await wait(2500);
    await page.evaluate(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
    await wait(800);
    const info = await page.evaluate(() => { const f = window.partcraft.part.features.find((g) => g.type === 'import'); return { kept: f?.faceNames?.length || 0, step: !!f?.step, faces: window.partcraft.regen.faces?.length }; });
    console.log('    ' + label + ' reopened: ' + JSON.stringify(info));
    ok(info.step || info.kept > 0, label + ': the part holds the names');
    const at = await pointOnFace("f.type === 'cylinder' || f.type === 'other'") || await pointOnFace('true');
    ok(!!at, label + ': a face is under the pointer');
    if (at) {
      await page.mouse.move(at[0], at[1], { steps: 4 }); await wait(400);
      const tag = await page.evaluate(() => { const n = document.querySelector('.pc-hovername'); return n && !n.hidden ? n.textContent : ''; });
      ok(names.includes(tag), label + ': the hover shows the file\'s name', tag);
      await page.mouse.click(at[0], at[1]); await wait(800);
      const panel = await page.evaluate(() => { const dt = [...document.querySelectorAll('dt')].find((d) => d.textContent === 'Name in the file'); return dt ? dt.nextElementSibling?.textContent : ''; });
      ok(names.includes(panel), label + ': the face panel shows Name in the file', panel);
      await shot(label + '-reopened');
    }
  }
  // the other exact kernel (developer switch): it keeps no record of the written faces, so each is found by where it lies
  await page.evaluate(() => localStorage.setItem('partcraft.exactKernel', '/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  await load();
  await page.evaluate(() => window.partcraft.exactReady());
  await openBlock();
  const occ = await page.evaluate(() => ({ exact: !!window.partcraft.useExact, faces: window.partcraft.regen.faces.map((f) => f.name) }));
  const ex = await exportAs('export-step');
  const exNames = namesIn(ex.step);
  console.log('    exact kernel: ' + occ.exact + ' · part faces ' + occ.faces.join(' ') + ' · file ' + exNames.join(' ') + ' · ' + ex.said);
  ok(occ.exact, 'the exact kernel is on');
  ok(exNames.length === occ.faces.length && exNames.every(Boolean) && new Set(exNames).size === exNames.length, 'exact kernel: every face named, all different', exNames.join(' '));
  ok(exNames.every((n) => occ.faces.includes(n.replace(/~\d+$/, ''))), 'exact kernel: each name is a face of the part', exNames.join(' '));
  await page.evaluate(() => localStorage.removeItem('partcraft.exactKernel'));
  ok(problems.length === 0, 'no console errors', problems.slice(0, 5).join(' | '));
} catch (e) { fail++; console.log('  FAIL ' + e.stack); await shot('crash').catch(() => {}); }
await browser.close();
console.log(`browser step face names: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
