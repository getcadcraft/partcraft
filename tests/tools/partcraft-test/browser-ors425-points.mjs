#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-ors425-points.mjs — ORS4.25 on /lab/partcraft (exact kernel, which edge references need): a reference point part-way along an edge of a block (by share
 * and by length) and one where two edges meet; the panel changes them.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-25 --lab --timeout 600 -- tools/partcraft-test/browser-ors425-points.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors425/shots'), exact: true });
const { page, ok, pc } = h;
const settle = async () => { await h.built(); await page.waitForTimeout(250); };
const near = (p, q) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6;
try {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
    await window.partcraft.openText(P.toJSON(part), 'Block.partcraft.json');
  });
  await settle();
  const info = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), B = await import('/assets/apps/partcraft/dev/brep.js');
    const edges = window.partcraft.regen.edges.filter((e) => e.type === 'line');
    const len = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]);
    const long = edges.find((e) => Math.abs(len(e) - 100) < 1e-6);
    const touching = edges.find((e) => Math.abs(len(e) - 100) > 1e-6 && [e.a, e.b].some((p) => [long.a, long.b].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6)));
    let id1, id2;
    window.partcraft.commit('Test', () => {
      id1 = P.addFeature(window.partcraft.part, 'point', { mode: 'share', edge: B.edgeRef(long), along: 0.25 }).id;
      id2 = P.addFeature(window.partcraft.part, 'point', { mode: 'edges', edge: B.edgeRef(long), edge2: B.edgeRef(touching) }).id;
    });
    const corner = [touching.a, touching.b].find((p) => [long.a, long.b].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6));
    return { id1, id2, a: long.a, b: long.b, corner };
  });
  await settle();
  const geom = (id) => pc((i) => window.partcraft.regen.refGeom.get(i)?.p || null, id);
  const msg = (id) => pc((i) => window.partcraft.regen.results.get(i)?.message || '', id);
  const q = info.a.map((v, i) => v + (info.b[i] - v) * 0.25);
  ok(near(await geom(info.id1), q), 'a quarter along the 100 mm edge: ' + JSON.stringify(await geom(info.id1)) + ' ' + await msg(info.id1));
  ok(near(await geom(info.id2), info.corner), 'two edges meet at their shared corner: ' + await msg(info.id2));
  await page.click(`.pc-tree [data-id="${info.id1}"]`); await settle();
  ok(/Share of the length/.test(await page.textContent('[data-props]')), 'the panel says how it is measured');
  await page.selectOption('[data-props] select:has(option[value="length"])', 'length'); await settle();
  const ten = info.a.map((v, i) => v + (info.b[i] - v) * 0.1);
  ok(near(await geom(info.id1), ten), '10 mm along after choosing a length: ' + JSON.stringify(await geom(info.id1)));
  await h.shot('ors425-point-length');
  await page.click(`.pc-tree [data-id="${info.id2}"]`); await settle();
  ok(/Second edge/.test(await page.textContent('[data-props]')), 'the meeting point lists its two edges');
  await h.shot('ors425-point-edges');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
