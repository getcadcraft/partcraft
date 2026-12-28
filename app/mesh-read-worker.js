/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: worker plumbing; errors go back as codes the page turns into words. */
/**
 * mesh-read-worker.js — an STL, OBJ, PLY or 3MF read and repaired off the page (0.16), with meshimport.js exactly as the page
 * runs it. Started by mesh-read-async.js; Stop on the card ends this worker. Arrays go back as transferred buffers.
 *   ← { ready: true }        → { bytes, name }        ← { stage: 'repair' } … { read, fixed } | { error: { code, vars, message, also } }
 */
import { readMeshFile, repairMesh } from './meshimport.js';

function buffersOf(v, out = new Set(), depth = 0) {
  if (!v || typeof v !== 'object' || depth > 4) return out;
  if (ArrayBuffer.isView(v)) { if (v.buffer instanceof ArrayBuffer) out.add(v.buffer); return out; }
  if (Array.isArray(v)) { if (typeof v[0] === 'object') for (const x of v) buffersOf(x, out, depth + 1); return out; }
  for (const x of Object.values(v)) buffersOf(x, out, depth + 1);
  return out;
}

self.onmessage = async (e) => {
  try {
    const read = await readMeshFile(e.data.bytes, e.data.name);
    self.postMessage({ stage: 'repair' });
    const fixed = repairMesh(read);
    const out = { read, fixed };
    self.postMessage(out, [...buffersOf(out)]);
  } catch (err) {
    self.postMessage({ error: { code: err?.code || null, vars: err?.vars || null, message: String(err?.message || err), also: err?.also || null } });
  }
};
self.postMessage({ ready: true });
