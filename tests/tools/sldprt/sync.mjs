#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sync.mjs — copies cc-sldprt (lib/sldprt/, 0.12 ORS4.17), the reader of .sldprt and .sldasm files, into the apps that open them.
 * Every byte is the library's. It imports cc-step's geom.js and tess.js from ../step/, which tools/step/sync.mjs copies.
 * `--check` fails (exit 1) when a copy differs.   node tools/sldprt/sync.mjs [--check] [app…]   apps: partcraft
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIB = path.join(ROOT, 'lib/sldprt');
export const TARGETS = { partcraft: path.join(ROOT, 'public_html/assets/apps/partcraft/dev/sldprt') };
export const FILES = ['container.js', 'pmi.js', 'read.js', 'shape.js', 'sketch.js', 'xml.js', 'xt.js'];

export const expected = () => new Map(FILES.map((f) => [f, fs.readFileSync(path.join(LIB, f), 'utf8')]));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), check = args.includes('--check');
  const names = args.filter((a) => !a.startsWith('--'));
  let bad = 0;
  for (const name of names.length ? names : Object.keys(TARGETS)) {
    const dir = TARGETS[name];
    if (!dir) { console.error(name + ': not a target (' + Object.keys(TARGETS).join(', ') + ')'); bad++; continue; }
    const changed = [];
    for (const [f, text] of expected()) {
      const dst = path.join(dir, f);
      if (fs.existsSync(dst) && fs.readFileSync(dst, 'utf8') === text) continue;
      changed.push(f);
      if (!check) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dst, text); }
    }
    if (changed.length && check) bad++;
    console.log(`${name}: ${changed.length ? (check ? 'DIFFERS' : 'updated') + ' — ' + changed.join(', ') : 'ok'} (${FILES.length} files)`);
  }
  if (bad) process.exit(1);
}
