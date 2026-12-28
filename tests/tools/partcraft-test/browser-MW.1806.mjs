#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1806.mjs — two parts built and saved in /lab/partcraft, then compared with `partcraft diff` (the command line),
 * and the Restore points compare window against `diff --ids`.
 *   node tools/partcraft-test/browser-MW.1806.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { ok, page, pc } = h;
const cli = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../partcraft-cli/partcraft.mjs');
const diff = (...a) => { const r = spawnSync(process.execPath, [cli, 'diff', ...a], { encoding: 'utf8', timeout: 60000 }); console.log((r.stdout + r.stderr).trimEnd().replace(/^/gm, '      ')); return { code: r.status, out: r.stdout }; };

/** A block with a hole and a fillet, made in the app; `shift` starts its ids somewhere else. */
const make = (o) => pc(async ({ d, fillet, shift }) => {
  const { P, S } = window.partcraft;
  const part = P.newPart('Block'); part.seq = (part.seq || 1) + shift;
  const sk = S.newSketch(); sk.seq += shift * 2; const rect = S.addRect(sk, [0, 0], [60, 40]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 20 });
  const hk = S.newSketch(); hk.seq += shift; S.addPoint(hk, 30, 20);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: hk });
  P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d, depth: 20, through: true });
  if (fillet) P.addFeature(part, 'fillet', { edges: [{ faces: [ex.id + '.end', ex.id + '.side:' + rect.lines[0]], at: [30, 20, 0] }], r: 2 });
  await window.partcraft.openText(P.toJSON(part), 'Block.partcraft.json'); await window.partcraft.built();
}, o);
const save = async (file) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), pc(() => document.querySelector('[data-cmd="save"]').click())]);
  await dl.saveAs(file);
  return fs.readFileSync(file, 'utf8');
};

try {
  await h.open('/lab/partcraft');
  const [a, b, c] = ['a', 'b', 'copy'].map((n) => path.join(out, n + '.partcraft.json'));
  await make({ d: 6, fillet: true, shift: 0 }); const ta = await save(a);
  await make({ d: 6.5, fillet: false, shift: 7 }); await save(b);
  fs.writeFileSync(c, ta);
  let r = diff(a, b);
  ok(r.code === 1 && /diameter: 6 mm → 6\.5 mm/.test(r.out) && /Removed {2}fillet/.test(r.out) && /1 changed · 0 added · 1 removed · 0 moved · 3 same/.test(r.out) && r.out.trim().split('\n').length === 4, 'two saved files: exactly the hole value and the missing fillet');
  for (const f of [[], ['--ids']]) { r = diff(a, c, ...f); ok(r.code === 0 && r.out.trim() === 'the designs are the same', 'a file against its copy ' + f.join('')); }
} catch (e) { ok(false, 'stopped: ' + e.message); }
ok(!h.problems.length, 'no console errors ' + h.problems.slice(0, 3).join(' | '));
await h.finish();
