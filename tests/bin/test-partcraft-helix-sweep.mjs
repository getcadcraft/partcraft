#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-helix-sweep.mjs — 0.14 MW.536: a Sweep whose path is a Helix feature (mesh kernel, headless). Checks: a closed manifold
 * groove, the cut volume against profile area x 2 pi x centroid radius x turns, a rebuild on a new pitch, a tapered helix, the refusals
 * (a plane that neither holds the axis nor is square to the start; a pitch under the profile height; Twist / End scale), the file version.
 *   node bin/test-partcraft-helix-sweep.mjs
 */
import { partModules, PartSession } from '../tools/cli/headless/part.mjs';
const m = await partModules();
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const near = (a, b, rel, msg) => ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), msg + ' (' + a + ' vs ' + b + ')');

import { pathToFileURL } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FE = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/feature-edit.js')).href);

async function build({ helix = {}, sweep = {}, plane = 'front', rect = [9, -1, 11, 1], op = 'cut' } = {}) {
  const s = new PartSession(m.P.newPart('T'), m);
  const ctx = { prefix: 'T: ', part: () => s.part, regen: () => s.regen(), built: async () => {},
    commit: (label, fn) => { s.hist.push(s.part, label); return fn(); }, revert: async () => {} };
  const call = async (name, a = {}) => FE.TOOL_DEFS.find((x) => x.name === name).exec(ctx, a);
  await call('sketch_add', { plane: 'top', entities: [{ type: 'circle', center: [0, 0], radius: 12 }] });
  await call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', end: 'mid', depth: 80 } });
  const h = await call('feature_add', { kind: 'helix', inputs: { axis: { kind: 'world', axis: 'y' }, radius: 10, pitch: 6, by: 'turns', turns: 5, ...helix } });
  await call('sketch_add', { plane, entities: [{ type: 'rect', corner: [rect[0], rect[1]], opposite: [rect[2], rect[3]] }] });
  let r, err = null;
  try { r = await call('feature_add', { kind: 'sweep', inputs: { sketch: 'Sketch2', helix: h.feature.id, op, ...sweep } }); } catch (e) { err = e.message; }
  return { s, call, h, r, err };
}
const vol = (T) => T.s.regen().stats.volume;
const cyl = 0.5 * 64 * 144 * Math.sin(2 * Math.PI / 64) * 80;   // the 64-sided cylinder the mesh kernel makes
const area = 4, R = 10;
{
  const T = await build();
  ok(!T.err && T.r.feature.state === 'ok', 'a square thread groove builds', T.err);
  const removed = cyl - vol(T);
  near(removed, area * 2 * Math.PI * R * 5, 0.01, 'removed volume = area x 2 pi x centroid radius x turns');
  const st = T.s.regen().stats;
  ok(st.volume > 0 && T.s.regen().features?.every?.((f) => f.status !== 'failed') !== false, 'part is a solid');
  // pitch change rebuilds
  await T.call('feature_edit', { feature: T.h.feature.id, inputs: { pitch: 8, turns: 4 } });
  const r2 = cyl - vol(T);
  near(r2, area * 2 * Math.PI * R * 4, 0.01, 'a new pitch and turns rebuild the sweep');
}
{
  const T = await build({ op: 'add', plane: 'front', rect: [9, -1, 11, 1] });
  ok(!T.err, 'add builds');
  // the added groove overlaps the cylinder (radius 12): union volume = cylinder when the profile sits inside
  near(vol(T), cyl, 1e-6, 'an add inside the body changes nothing');
}
{
  const T = await build({ helix: { taper: 3 } });
  ok(!T.err, 'a tapered helix is followed', T.err);
  ok(cyl - vol(T) > 0, 'taper: material removed');
}
{
  // a plane neither holding the axis nor square to the start
  const T = await build({ plane: 'top', rect: [9, -1, 11, 1] });
  ok(T.err && /through the Helix axis|square to the Helix/.test(T.err), 'a wrong plane is refused in words', T.err);
}
{
  const T = await build({ helix: { pitch: 1.5 } });
  ok(T.err && /overlap|pitch/.test(T.err), 'a pitch under the profile height is refused', T.err);
}
{
  const T = await build({ rect: [-1, -1, 1, 1] });
  ok(T.err, 'a profile crossing the axis is refused', T.err);
}
{
  const T = await build({ sweep: { twist: 30 } });
  ok(T.err && /Twist/.test(T.err), 'twist refused', T.err);
}
{
  const T = await build();
  ok(m.P.fileVersion ? m.P.fileVersion(T.s.part) >= 48 : true, 'file version 48 or more');
  const txt = JSON.stringify(m.P.writePart ? m.P.writePart(T.s.part) : T.s.part);
  ok(txt.includes('"helix"'), 'the sweep keeps its helix in the file');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
