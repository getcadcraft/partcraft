#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-asm-write.mjs — MW.1484 on the page: an assembly exported as STEP keeps names, sub-assembly, copies, places and colors.
 * The assembly is step-asm-write-fixture.mjs's.
 *   tools/gpu-remote/run.sh --session mw1484 --lab --with fixtures/step -- tools/partcraft-test/browser-step-asm-write.mjs
 * gpu-with: fixtures/step
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { pegThrice, withFaceColor } from './step-asm-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RIG = path.resolve(HERE, '../../fixtures/step/mw1484-rig.partcraft-asm.json');
const { state, out } = cliArgs();
const TMP = path.join(out, 'step-asm-write');
fs.mkdirSync(TMP, { recursive: true });
const COLORED = path.join(TMP, 'pegs-colored.step');
fs.writeFileSync(COLORED, withFaceColor(pegThrice()));

const h = await startHarness({ state, out, exact: false });
const { page, pc, ok } = h;
const dlg = 'dialog.pc-dialog';
const click = (cmd) => pc((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd);
const ready = (n) => page.waitForFunction((k) => { const p = window.partcraft; return p.asm && p.asmPlace?.world.size === k && Object.keys(p.asm.parts).every((id) => p.asmBuilds.get(id)?.mesh?.indices?.length > 0); }, n, { timeout: 90000 });
const facts = () => pc(() => {
  const p = window.partcraft, a = p.asm, W = p.asmPlace.world;
  return { parts: Object.values(a.parts).map((x) => x.name).sort(), inst: a.instances.map((i) => i.name).sort(), subs: (a.subs || []).map((g) => g.name),
    colors: Object.fromEntries(a.instances.map((i) => [i.name, i.color || ''])),
    at: Object.fromEntries(a.instances.map((i) => [i.name, Array.from(W.get(i.id))])),
    paint: (p.view.batches || []).filter((b) => b.paint).map((b) => { const c = b.paint.geometry.attributes.color.array, s = new Set(); for (let k = 0; k < c.length; k += 3) s.add([c[k], c[k + 1], c[k + 2]].map((v) => v.toFixed(2)).join()); return [...s].join(' '); }) };
});
/** The Measure tool clicked on two points of the top view → the distance it shows. */
const measure = async (names) => {
  await pc(() => window.partcraft.view.view('top'));
  await page.waitForTimeout(600);
  await click('view-measure');
  await page.waitForTimeout(500);
  for (const name of names) {
    const xy = await pc((nm) => {
      const p = window.partcraft, i = p.asm.instances.find((x) => x.name === nm), m = p.asmPlace.world.get(i.id), cam = p.view.camera;
      const w = [m[12] + 0, m[13] + 24, m[14]];
      const mv = (M, v) => [0, 1, 2, 3].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r] * v[3]);
      cam.updateMatrixWorld();
      const q = mv(cam.projectionMatrix.elements, mv(cam.matrixWorldInverse.elements, [...w, 1]));
      const r = p.view.renderer.domElement.getBoundingClientRect();
      return [r.left + (q[0] / q[3] + 1) / 2 * r.width, r.top + (1 - q[1] / q[3]) / 2 * r.height];
    }, name);
    await page.mouse.click(xy[0], xy[1]);
    await page.waitForTimeout(400);
  }
  const panel = await pc(() => document.querySelector('[data-measure-units], .pc-measure-dl')?.closest('[class*=measure]:not(dl)')?.parentElement?.textContent || document.body.textContent);
  const text = /Minimum distance\s*([\d.]+ mm)/.exec(panel)?.[1] || null;
  await page.screenshot({ path: path.join(out, 'mw1484-measure.png') });
  await click('view-measure');
  return text;
};
const download = async (fn, name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); const f = path.join(TMP, name); await d.saveAs(f); return { f, text: fs.readFileSync(f, 'latin1'), suggested: d.suggestedFilename() }; };
const exportStep = async (cmd, choice, name) => {
  await click(cmd);
  await page.waitForSelector(dlg);
  const said = await page.textContent(dlg);
  if (name === 'ap242') await page.screenshot({ path: path.join(out, 'mw1484-ask.png') });
  if (name === 'ap203') await page.screenshot({ path: path.join(out, 'mw1484-ask-ap203.png') });
  const d = await download(() => page.click(`${dlg} button[data-key="${choice}"]`), name + '.step');
  return { ...d, said };
};

try {
  console.log('\n== MW.1484 export');
  await page.setInputFiles('[data-file]', RIG);
  await ready(7);
  const before = await facts();
  await page.waitForTimeout(800);
  await h.shot('mw1484-rig');
  const pins = before.inst.filter((n) => n.startsWith('Pin'));
  const d0 = await measure([pins[1], pins[3]]);
  ok(!!d0, 'Measure between Pin<2> and Pin<4>: ' + d0);
  ok(await pc(() => !document.querySelector('[data-cmd="export-step"]').disabled), 'Export STEP is on for an assembly without the exact kernel');
  const f242 = await exportStep('export-step', 'assembly', 'ap242');
  ok(/As an assembly/.test(f242.said) && /As one part/.test(f242.said), 'the box asks: As an assembly / As one part');
  ok(f242.suggested === 'Rig.step' && /NEXT_ASSEMBLY_USAGE_OCCURRENCE/.test(f242.text) && /ADVANCED_BREP_SHAPE_REPRESENTATION/.test(f242.text), 'AP242 written: ' + f242.suggested + ', ' + f242.text.length + ' bytes; ' + (await h.statusText()).trim());
  const f214 = await exportStep('export-step214', 'assembly', 'ap214');
  ok(/AUTOMOTIVE_DESIGN/.test(f214.text) && /OVER_RIDING_STYLED_ITEM/.test(f214.text), 'AP214 written with colors');
  const f203 = await exportStep('export-step203', 'assembly', 'ap203');
  ok(/AP203 files carry no colors/.test(f203.said) && !/COLOUR_RGB/.test(f203.text), 'AP203: the box says no colors, the file has none');
  const one = await exportStep('export-step', 'one', 'one');
  ok(!/NEXT_ASSEMBLY_USAGE_OCCURRENCE/.test(one.text) && (one.text.match(/=PRODUCT\(/g) || []).length === 1 && (one.text.match(/FACETED_BREP\(/g) || []).length === 7, 'As one part: one product, 7 solids');
  // Cancel writes nothing
  await click('export-step'); await page.waitForSelector(dlg); await page.click(dlg + ' button[data-key="cancel"]'); await page.waitForSelector(dlg, { state: 'detached' });

  for (const [file, label, colored] of [[f242.f, 'AP242', true], [f214.f, 'AP214', true], [f203.f, 'AP203', false]]) {
    console.log('\n== MW.1484 open ' + label);
    await h.open();
    await page.setInputFiles('[data-file]', file);
    await page.waitForSelector('[data-step-open-as]', { timeout: 60000 });
    await page.click('[data-step-as="assembly"]');
    await page.waitForFunction(() => { const b = document.querySelector('dialog.pc-dialog button[data-key="new"]'); return b && !b.disabled; }, null, { timeout: 90000 });
    const tree = await page.$$eval('[data-step-as-tree] li', (l) => l.map((x) => x.textContent));
    ok(tree.join('|') === 'Rig|Plate|Pin × 4|Brackets|Bracket × 2', 'the tree of the file: ' + tree.join(' | '));
    const warn = await page.$$eval('[data-step-as-warn] li', (l) => l.map((x) => x.textContent));
    ok(!warn.length, 'no warning' + (warn.length ? ': ' + warn.join(' ') : ''));
    await page.click(dlg + ' button[data-key="new"]');
    await ready(7);
    await page.waitForTimeout(1200);
    const after = await facts();
    ok(after.parts.join() === 'Bracket,Pin,Plate', 'parts: ' + after.parts.join(', '));
    ok(after.inst.join('|') === before.inst.join('|'), 'copy names: ' + after.inst.join(', '));
    ok(after.subs.join() === 'Brackets<1>', 'sub-assembly: ' + after.subs.join(', '));
    const off = Math.max(...before.inst.map((n) => Math.max(...before.at[n].map((v, k) => Math.abs(v - (after.at[n]?.[k] ?? 1e9))))));
    ok(off < 1e-6, 'every copy stands where it did (largest difference ' + off + ')');
    if (colored) {
      ok(after.colors['Plate<1>'] === '#c62828' && after.colors['Pin<3>'] === '#2e7d32' && !after.colors['Pin<1>'], 'plate red, one pin green: ' + JSON.stringify(after.colors));
      ok(after.paint.length === 1, 'the plate shows a painted face: ' + after.paint.join(' / '));
    } else ok(Object.values(after.colors).every((c) => !c) && !after.paint.length, 'no colors');
    const d1 = await measure([pins[1], pins[3]]);
    ok(!!d1 && d1 === d0, 'Measure between the same two pins: ' + d1);
    await pc(() => window.partcraft.view.view('iso'));
    await page.waitForTimeout(800);
    await h.shot('mw1484-opened-' + label.toLowerCase());
  }

  console.log('\n== MW.1484 a fixture with a face color');
  await h.open();
  await page.setInputFiles('[data-file]', COLORED);
  await page.waitForSelector('[data-step-open-as]', { timeout: 60000 });
  await page.click('[data-step-as="assembly"]');
  await page.waitForFunction(() => { const b = document.querySelector('dialog.pc-dialog button[data-key="new"]'); return b && !b.disabled; }, null, { timeout: 90000 });
  await page.click(dlg + ' button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.asm && window.partcraft.view.batches?.some((b) => b.paint), null, { timeout: 60000 }).catch(() => {});
  const red = await facts();
  ok(red.paint.length === 1 && /^1\.00,0\.00,0\.00$/.test(red.paint[0]), 'the red face shows on the copies: ' + red.paint.join(' / '));
  await h.shot('mw1484-fixture-face');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
