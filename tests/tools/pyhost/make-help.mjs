#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * make-help.mjs — the Python add-on's help topic for each app (PY.1): lib/pyhost/addon/help/body.md + examples/<app>.md (else generic.md), and notebook.md, with the
 * app's name and what it does about undo, written to <app>/dev/addons/python/help/python-scripting.md, then compiled by bin/build-help.php.
 *   node tools/pyhost/make-help.mjs [--no-build] [app …]
 * The examples of CadCraft, BimCraft and PartCraft are run in the real pages by tools/pyhost/browser-py-console.mjs (--row help).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { TARGETS } from './sync.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'lib/pyhost/addon/help');
export const APP_NAMES = { cadcraft: 'CadCraft', bimcraft: 'BimCraft', modelcraft: 'ModelCraft', markupcraft: 'MarkupCraft', takeoffcraft: 'TakeoffCraft', civilcraft: 'CivilCraft', detailcraft: 'DetailCraft', partcraft: 'PartCraft' };
const GROUPED = new Set(['cadcraft', 'bimcraft', 'partcraft']);
export function helpFor(app) {
  const body = fs.readFileSync(path.join(SRC, 'body.md'), 'utf8');
  const exf = path.join(SRC, 'examples', app + '.md');
  const examples = fs.readFileSync(fs.existsSync(exf) ? exf : path.join(SRC, 'examples/generic.md'), 'utf8').trim();
  const name = APP_NAMES[app];
  const undo = GROUPED.has(app) ? '- **One run is one undo step.** Press Undo once and everything the script changed comes back.' : '- Each edit the script makes is its own undo step in ' + name + ', so undo as many times as the script made changes.';
  const keep = 'The script is not kept inside the file yet. Save it as a `.py` file to keep it with your work.';
  return body.replaceAll('{{app}}', name).replace('{{undo}}', undo).replace('{{examples}}', examples).replace('{{keep}}', keep).replace('{{record}}\n\n', () => { const f = path.join(SRC, 'record-' + app + '.md'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() + '\n\n' : ''; });
}
/** MW.583: the second topic, the Notebook tab (help/notebook.md). */
export function notebookHelpFor(app) {
  return fs.readFileSync(path.join(SRC, 'notebook.md'), 'utf8').replaceAll('{{app}}', APP_NAMES[app]).replace('{{nbundo}}', GROUPED.has(app) ? ' Press Undo once and all of them go back, even after **Run all**.' : ' In ' + APP_NAMES[app] + ' each change is its own undo step.');
}
/** The code blocks of a topic, in order (the browser test runs the examples). */
export const blocks = (md) => [...md.slice(md.indexOf('## Examples')).matchAll(/```python\n([\s\S]*?)```/g)].map((m) => m[1]);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), build = !args.includes('--no-build'), names = args.filter((a) => !a.startsWith('--'));
  for (const app of names.length ? names : TARGETS) {
    const dir = path.join(ROOT, 'public_html/assets/apps', app, 'dev/addons/python');
    fs.mkdirSync(path.join(dir, 'help'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'help/python-scripting.md'), helpFor(app));
    fs.writeFileSync(path.join(dir, 'help/notebook.md'), notebookHelpFor(app));
    if (build) console.log(execFileSync('php', [path.join(ROOT, 'bin/build-help.php'), '--addon', dir, '--id', 'python', '--name', 'Python scripting', '--app', app], { encoding: 'utf8' }).trim().split('\n').pop());
  }
}
