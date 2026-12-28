#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 250
/**
 * browser-MW.1808.mjs — on /lab/partcraft: a 100 × 50 × 10 plate with a 10 mm hole, the configurations "short" (length 60) and
 * "long" (length 200) saved in the Parameters tab, and the part kept as the app saves it, for `partcraft measure` to read
 * (tmp/mw1808/plate.partcraft.json). The app's own volumes for both are printed beside it. The help topic is read from the page.
 *   tools/gpu-remote/run.sh --session mw1808 --lab --timeout 250 -- tools/partcraft-test/browser-MW.1808.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1808');
fs.mkdirSync(OUT, { recursive: true });
const h = await startHarness({ ...cliArgs(), out: OUT });
const { page, ok, pc, built, shot } = h;
const wait = (ms = 300) => page.waitForTimeout(ms);
try {
  await page.context().addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  await pc(() => window.partcraft.exactReady());
  const json = await pc(async () => {
    const { P, S } = window.partcraft, PR = await import('/assets/apps/partcraft/dev/params.js');
    const part = P.newPart('Plate'), sk = S.newSketch();
    S.addRect(sk, [0, 0], [100, 50]);
    const bottom = sk.entities.find((e) => e.type === 'line' && S.pointXY(sk, e.p1)[1] === 0 && S.pointXY(sk, e.p2)[1] === 0);
    const len = S.addConstraint(sk, 'distance', [bottom.id], 100);
    S.addConstraint(sk, 'fix', [bottom.p1]);
    const base = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: base.id, depth: 10 });
    const hs = S.newSketch(); S.addCircle(hs, [30, 25], 5);
    const hole = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: hs });
    P.addFeature(part, 'extrude', { sketch: hole.id, depth: 10, op: 'cut', reverse: true });
    part.params = PR.emptyParams();
    PR.setVar(part.params, 'L', '100');
    part.params.links = [{ target: `${base.id}.${len.id}`, expr: 'L' }];
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), json); await built();
  await pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((d) => { d.close(); d.remove(); }));
  await page.click('#pc-tab-params');
  const volume = () => pc(() => window.partcraft.regen.stats.volume);
  const setL = async (v) => { const i = page.locator('[data-var="L"] td:nth-child(2) input'); await i.fill(v); await i.press('Enter'); await wait(); await built(); };
  const save = async (n) => { await page.fill('[data-config-new]', n); await page.click('[data-config-save]'); await wait(700); };
  const app = {};
  await setL('60'); app.short = await volume(); await save('short');
  await setL('200'); app.long = await volume(); await save('long');
  await setL('100'); app.saved = await volume();
  const names = await pc(() => (window.partcraft.part.configs?.rows || []).map((r) => r.name).join());
  ok(names === 'short,long', 'the two configurations are in the part: ' + names);
  const hole = Math.PI * 25 * 10;
  for (const [k, L] of [['short', 60], ['long', 200], ['saved', 100]]) ok(Math.abs(app[k] - (L * 500 - hole)) < 5, `the app's volume for ${k}: ${app[k]} (hand sum ${L * 500 - hole})`);
  const text = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  fs.writeFileSync(path.join(OUT, 'plate.partcraft.json'), text);
  fs.writeFileSync(path.join(OUT, 'app-volumes.json'), JSON.stringify(app));
  await shot('mw1808-configs');
  const help = await pc(async () => { const m = await import('/assets/apps/partcraft/dev/help/help.js'); return JSON.stringify(m.default).includes('measure-every-configuration-and-step'); });
  ok(help, 'the help the page serves has the section');
} catch (e) { ok(false, 'test stopped: ' + (e.stack || e)); await shot('mw1808-error').catch(() => {}); }
await h.finish();
