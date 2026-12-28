/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kernels.js — the two kernels of the package (MW.1613), as tools/partcraft-cli/kernels.mjs has them for the command line:
 * `mesh` (PartCraft's default, on manifold-3d) and `exact` (Exact Solids: the nurbs and smlib engines). Both are Apache-2.0 and
 * run in Node, a worker and a page. base = the package folder, where the .wasm files are.
 *
 *   openKernels(base) → { names, open(name) → { build(part) → { r, kind, note }, step(part) → text | null } }
 */
import * as K from '../assets/apps/partcraft/dev/kernel.js';
import * as KRN from '../assets/apps/partcraft/dev/kernel/index.js';
import { createMeshEngine } from '../assets/apps/partcraft/dev/kernel/engine-mesh.js';
import { createNurbsEngine } from '../assets/apps/partcraft/dev/kernel/engine-nurbs.js';
import { createSmlibEngine } from '../assets/apps/partcraft/dev/kernel-smlib/index.js';
import * as N from '../assets/apps/partcraft/dev/nurbs/index.js';
import { setVendorUrls } from '../assets/apps/partcraft/dev/cs-lib-io.js';

async function fileOf(url) {
  if (url.protocol !== 'file:') return url.href;
  return (await import('node' + ':url')).fileURLToPath(url);
}

export async function openKernels(base) {
  const vendor = (p) => import(new URL('assets/vendor/' + p, base).href);
  setVendorUrls({ manifold: new URL('assets/vendor/manifold-3d/current/manifold.js', base).href });
  const { default: Module } = await vendor('manifold-3d/current/manifold.js');
  const wasm = await fileOf(new URL('assets/vendor/manifold-3d/current/manifold.wasm', base));
  const M = await Module({ locateFile: () => wasm }); M.setup();
  const reg = KRN.createRegistry();
  reg.register(createMeshEngine(M, { regenerate: K.regenerate }));
  reg.register(createNurbsEngine(N));
  reg.register(createSmlibEngine({ nurbs: N, load: () => vendor('smlib/current/smlib.mjs').then((m) => m.default()) }));

  const mesh = { step: null, build: async (part) => ({ r: await reg.named('mesh').build(part, { upTo: null }), kind: 'mesh', note: 'Built with the mesh kernel: curves are faceted; STEP is faceted.' }) };

  let exactP = null;
  const exact = () => (exactP ||= (async () => {
    const B = await import('../assets/apps/partcraft/dev/krn-build.js');
    const { stepOfBuild } = await import('../assets/apps/partcraft/dev/krn-step.js');
    const { solveSketch } = await import('../assets/apps/partcraft/dev/solver.js');
    const ctx = { N, reg, manifold: async () => M, async smlib() { const e = reg.get('smlib'); if (!e.loaded) await e.ready(); return e; } };
    const prepare = (part) => { for (const f of part.features) if (f.type === 'sketch') solveSketch(f.sketch); };
    return {
      async build(part) {
        prepare(part);
        try { const r = await B.buildExact(part, ctx, { checkpoints: false }); B.freeBuild(ctx, r); return { r, kind: 'exact', note: null }; }
        catch (e) {
          if (!(e instanceof B.Fallback)) throw e;
          const f = part.features.find((x) => x.id === e.feature);
          return { r: await reg.named('mesh').build(part, { upTo: null }), kind: 'mesh', note: `The exact kernel cannot build ${f ? f.name : e.feature} (${e.why}); the whole part was built with the mesh kernel.` };
        }
      },
      async step(part) {
        prepare(part);
        let built = null;
        try { built = await B.buildExact(part, ctx, { mesh: false, checkpoints: false }); const s = await stepOfBuild(ctx, built, { name: part.name }); return s.ok ? s.text : null; }
        catch (e) { if (e instanceof B.Fallback || (e && (e.why || e.code))) return null; throw e; }
        finally { B.freeBuild(ctx, built); }
      },
    };
  })());

  return {
    names: ['exact', 'mesh'],
    async open(name) {
      if (name === 'mesh') return mesh;
      if (name === 'exact') return exact();
      throw new Error(`There is no kernel "${name}". The kernels are: exact, mesh.`);
    },
  };
}
