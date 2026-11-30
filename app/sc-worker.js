/* SPDX-License-Identifier: Apache-2.0 */
/** sc-worker.js — one of the workers that make a .sc design's stored bodies ready to show (sc/build.js; 0.12 ORS4.46). */
import { buildBody, transferables } from './sc/build.js';

self.onmessage = (e) => {
  const { id, bytes, quality, matrix } = e.data;
  const t0 = performance.now();
  const result = buildBody(new Uint8Array(bytes), { quality, matrix });
  result.ms = performance.now() - t0;
  self.postMessage({ id, result }, result.error ? [] : transferables(result));
};
self.postMessage({ ready: true });
