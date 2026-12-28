#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-worker-graph.mjs — 2026-12-22 (s-3214): no import cycle in any PartCraft worker. The workers are linked from blob URLs
 * (exact-client.js blobModules), which cannot link modules that import each other in a circle: one stray import and Exact Solids does not
 * start ("Import cycle at …"), with every part built by the mesh kernel. This runs the real blobModules over every worker root of the
 * lab build, then builds a plain extrude and the holes and pins on the exact kernel (tools/partcraft-test/test-krn-holes.mjs).
 *   node bin/test-partcraft-worker-graph.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };

let planted = null;   // file → text, for the check of the check
globalThis.fetch = async (u) => {
  const file = fileURLToPath(u), name = path.relative(DEV, file);
  if (planted) return { ok: name in planted, status: 404, text: async () => planted[name] };
  return { ok: fs.existsSync(file), status: 404, text: async () => fs.readFileSync(file, 'utf8') };
};
const { blobModules } = await import(pathToFileURL(path.join(DEV, 'exact-client.js')).href);

/** The modules the apps hand to computeWorker([...]) and the engines' MODULES lists, read from the sources. */
const compute = new Set();
for (const f of fs.readdirSync(DEV).filter((x) => x.endsWith('.js') && x !== 'compute-worker.js')) {
  const src = fs.readFileSync(path.join(DEV, f), 'utf8');
  for (const m of src.matchAll(/computeWorker\(([^;]*?)\)/g)) for (const s of m[1].matchAll(/'([a-z0-9-]+\.js)'/g)) compute.add(s[1]);
}
// open-read-worker.js is started at its real address (open-read.js), not linked from blobs, so a circle there is allowed
for (const f of fs.readdirSync(DEV)) if (/-worker\.js$/.test(f) && !['compute-worker.js', 'open-read-worker.js'].includes(f)) compute.add(f);
const roots = [...new Set(['krn-worker.js', 'brep-worker.js', 'worker-ops.js', 'pool.js', 'worker-i18n.js', ...compute])].sort();

for (const r of roots) {
  try { const urls = await blobModules([r]); ok(urls.has(r), `${r}: links from blobs (${urls.size} modules)`); }
  catch (e) { ok(false, `${r}: ${e.message}`); }
}
ok(roots.includes('krn-worker.js') && roots.length > 5, `${roots.length} worker roots read`);

planted = { 'a.js': "import { b } from './b.js';", 'b.js': "import { c } from './c.js';", 'c.js': "import { a } from './a.js';" };
let met = '';
try { await blobModules(['a.js']); } catch (e) { met = e.message; }
ok(/Import cycle at a\.js/.test(met), 'a planted circle is found');

const t = spawnSync(process.execPath, [path.join(ROOT, 'tools/partcraft-test/test-krn-holes.mjs')], { encoding: 'utf8' });
process.stdout.write((t.stdout || '') + (t.stderr || ''));
ok(t.status === 0, 'a plain extrude, the holes and the pins come out exact (test-krn-holes.mjs)');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
