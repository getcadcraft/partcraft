#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-ors439-own.mjs — ORS4.39 on /lab/partcraft: a structural member takes a section of its own from a sketch (family "Your own"),
 * and a drawing's title block reads the Part number and Revision properties of the part.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-39 --lab --timeout 600 -- tools/partcraft-test/browser-ors439-own.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors439own/shots'), exact: false });
const { page, ok, pc } = h;
const settle = async () => { await h.built(); await page.waitForTimeout(250); };
try {
  await pc(() => window.localStorage.removeItem('partcraft.ownSections'));
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), PP = await import('/assets/apps/partcraft/dev/part-props.js');
    const part = P.newPart('Frame');
    const tube = S.newSketch(); S.addRect(tube, [0, 0], [40, 30]); S.addRect(tube, [3, 3], [37, 27]);
    P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: tube }).name = 'Cross';
    const line = S.newSketch(); S.addLine(line, [0, 0], [500, 0]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: line });
    const l = line.entities.find((e) => e.type === 'line').id;
    P.addFeature(part, 'member', { segs: [{ sketch: s.id, line: l }], section: 'HSS2X2X1/4', anchor: 'c', corner: 'miter' });
    const a = PP.addField(part, { name: 'Part number' }); PP.setValue(part, a.id, 'PN-77');
    const b = PP.addField(part, { name: 'Revision' }); PP.setValue(part, b.id, 'C');
    await window.partcraft.openText(P.toJSON(part), 'Frame.partcraft.json');
  });
  await settle();
  const member = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.type === 'member'))));
  const id = (await member()).id;
  await page.click(`.pc-tree [data-id="${id}"]`); await settle();
  await page.click('[data-own-block] > summary');
  await page.selectOption('[data-own-sketch]', { label: 'Cross' });
  await page.fill('[data-own-name]', 'Shop tube');
  await page.click('[data-own-make]'); await settle();
  const m = await member();
  ok(m.section === 'Shop tube' && m.own?.loops.length === 2, 'the member uses the section made from the sketch');
  const vol = await pc(() => window.partcraft.regen.stats.volume);
  ok(Math.abs(vol - (40 * 30 - 34 * 24) * 500) < 2, 'its volume is that cross-section along the line: ' + vol);
  ok(/Your own/.test(await page.textContent('[data-props]')), 'the family reads Your own');
  ok((await pc(() => JSON.parse(window.localStorage.getItem('partcraft.ownSections'))[0].name)) === 'Shop tube', 'and this browser remembers it');
  await h.shot('ors439-own-section');
  await pc(() => window.partcraft.enterDrawing());
  await page.waitForFunction(() => document.querySelectorAll('[data-sheet] svg text').length > 10, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const words = await page.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent));
  ok(words.includes('PN-77'), 'the title block shows the part number property');
  ok(words.includes('C'), 'and the revision property');
  await h.shot('ors439-titleblock');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
