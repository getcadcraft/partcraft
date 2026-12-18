/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-kernels.js — the kernels a PartCraft part can name (a .pcscript's `kernel exact|mesh` line, part.kernel) and the registry
 * that serves them (kernel/, lib/kernel: one contract for every solid engine). `mesh` is the default kernel, registered here with
 * kernel.js's rebuild; `exact` is the Exact Solids add-on, whose engines are registered where it runs (krn-worker.js).
 */
import { createRegistry } from './kernel/index.js';
import { createMeshEngine } from './kernel/engine-mesh.js';
import { regenerate } from './kernel.js';

/** The kernel a part is built on: what it names, else what the add-on switch says; 'mesh' whenever the add-on cannot serve. */
export const kernelInUse = (addonServes) => (addonServes ? 'exact' : 'mesh');

/** The page's registry: named('mesh').build(part, { upTo }) is the default kernel's rebuild. M: the loaded manifold module. */
export function pageKernels(M) {
  const reg = createRegistry();
  reg.register(createMeshEngine(M, { regenerate }));
  return reg;
}
