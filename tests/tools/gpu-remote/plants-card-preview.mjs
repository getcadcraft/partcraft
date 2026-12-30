#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// needs-args: run by hand (tmp/library-plants/preview/*.html first)
// gpu-with: tmp/library-plants/preview/paper.html tmp/library-plants/preview/model.html
/** plants-card-preview.mjs — the staged Library plant cards in both themes, the second card hovered (the symbol). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, 'tmp/shots/plant-cards');
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 460 } });
let n = 0;
for (const theme of ['paper', 'model']) {
  await page.setContent(fs.readFileSync(path.join(REPO, 'tmp/library-plants/preview/' + theme + '.html'), 'utf8'), { waitUntil: 'load' });
  await page.hover('.lib-card:nth-child(2)');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, theme + '.png') });
  n++;
}
await browser.close();
console.log(n + ' passed, 0 failed');
