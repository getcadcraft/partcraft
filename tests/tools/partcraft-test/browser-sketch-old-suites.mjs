#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-old-suites.mjs — the earlier sketch browser checks, unchanged, one after another, also on the workstation (their
 * imports by plain path need a file URL on Windows: a resolve hook gives them one). MW.1429 ran them with the default setting.
 *   tools/gpu-remote/run.sh --session <s> --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-sketch-old-suites.mjs tools arcs …
 */
import { register } from 'node:module';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(/^[A-Za-z]:[\\\\/]/.test(s) ? 'file:///' + s.replace(/\\\\/g, '/') : s, c); }`));
process.on('uncaughtException', (e) => { console.log('  FAIL ' + (e.stack || e)); process.exit(1); });
const { startHarness, cliArgs } = await import('./browser-harness.mjs');
const h = await startHarness(cliArgs());
// the checks read English words: the shared lab account may be in another language
await h.ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);
for (const name of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  console.log(`\n#### suite ${name}`);
  try { await h.open(); await (await import(`./browser-sketch-${name}.mjs`)).run(h); } catch (err) { await h.failed(err); }
}
await h.finish();
