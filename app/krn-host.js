/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-host.js — the page's side of the Exact Solids add-on in PartCraft (0.12 KRN.1 phase 3). The add-on (addons/exact-solids/) is a
 * switch: while it is on it sets `window.ccExactSolids` and this module hands the app the exact kernel's worker (krn-worker.js behind
 * exact-client.js's ExactKernel seam). While it is off nothing here creates a worker or fetches a file.
 *
 *   krnAddon() → the add-on's { on, t, why } | null          onKrnSwitch(fn) → fn() when it is switched on or off
 *   krnUse(fn) → fn() is the kernel the open part names ('exact' | 'mesh' | undefined): a part that names 'mesh' is not the add-on's
 *   krnKernel() → the ExactKernel of krn-worker.js (made on first call)      krnDrop() (stop the worker)
 *   krnWords(regen, X) → the fallback written on its feature; returns the status-line text or ''
 *   krnChip(regen, X) → { text, title, cls } for the kernel chip      krnNote(regen, X) → the Part panel's note
 *   krnStep(part, name) → Promise<{ ok, text, … } | { ok: false, why, vars }>
 *   krnBrep(part) → Promise<{ ok, topo, engine } | { ok: false, why, vars }>   (0.13 MW.3: the solid as plain topology, for brep-file/from-topo.js)
 * Every string comes from the add-on's own language files (X.t), so the app's catalogue is unchanged.
 */
import { ExactKernel } from './exact-client.js';

const S = { kernel: null };
export const SMLIB_URL = '/assets/vendor/smlib/1.0.2-heal/smlib.mjs';   // lab build with the kernel's repair call; `current` (1.0.2) stays what releases fetch
/** FX.426 / FX.505: relative to this file (<app>/<build>/ -> assets/) so a packed edition or Studio loads its own copy; the literal stays for
 *  the packers. A copy run from a blob: URL (new URL(.., import.meta.url) throws there) keeps the site's address, as before. */
const SMLIB_AT = (() => { try { return new URL('../../../' + SMLIB_URL.slice('/assets/'.length), import.meta.url).href; } catch { return new URL(SMLIB_URL, globalThis.location.href).href; } })();

let named = () => undefined;
export function krnUse(fn) { named = fn; }
export function krnAddon() { try { const X = globalThis.ccExactSolids; return X && X.on && named() !== 'mesh' ? X : null; } catch { return null; } }
export function onKrnSwitch(fn) { if (typeof window !== 'undefined') window.addEventListener('cc-exact-solids', () => fn()); }

export function krnKernel() {
  if (!S.kernel) {
    // (0.12 phase 3c: linked from blobs like the app's other workers. Phase 3b imported nurbs/, kernel/ and kernel-smlib/ by their
    // real addresses because cc-nurbs' modules imported each other in a circle; the circle is gone: tools/nurbs/test-cycles.mjs)
    S.kernel = new ExactKernel({ root: 'krn-worker.js', name: 'PartCraft Exact Solids',   // i18n-ignore: the worker's name, shown only in developer tools
      init: { smlibUrl: SMLIB_AT, manifoldUrl: import.meta.resolve('manifold-3d') } });
  }
  return S.kernel;
}
export function krnDrop() { if (S.kernel) { S.kernel.restart(); S.kernel = null; } }

const nameOf = (part, id) => { const f = part && part.features.find((x) => x.id === id); return f ? f.name : (id || ''); };

/** The fallback said on the feature that caused it → the status-line sentence ('' when the part was built on the exact kernel). */
export function krnWords(regen, X, part) {
  const fb = regen && regen.krn && regen.krn.fallback;
  if (!fb) return '';
  const why = X.why(fb.why, fb.vars), r = regen.results && regen.results.get(fb.feature);
  if (r) r.warning = (r.warning ? r.warning + ' ' : '') + X.t('feature.fallback', { why });
  if (r && r.status === 'skipped' && /^(combine|movebody|scalebody|split|separate|removebody|pathpattern|weld|offsetbody)$/.test((part && part.features.find((x) => x.id === fb.feature) || {}).type || '')) r.message = X.t('feature.fallback.left_out', { why });   // 0.13: the mesh kernel's own words ("needs Exact Solids") would contradict the add-on being on
  // a sweep or a loft the mesh kernel left out must not say "switch Exact Solids on" while it is on
  for (const f of (part && part.features) || []) { const s = (f.type === 'sweep' || f.type === 'pipe' || f.type === 'loft') && regen.results && regen.results.get(f.id); if (s && s.status === 'skipped') s.message = X.t('feature.fallback.left_out_swept', { why }); }
  return X.t('status.fallback', { name: nameOf(part, fb.feature), why });
}
const kind = (regen) => {
  const k = regen && regen.krn;
  if (!k) return 'waiting';
  if (k.fallback) return 'fallback';
  if (k.method !== 'exact') return 'approx';
  return k.engine === 'smlib' ? 'smlib' : 'nurbs';
};
export function krnChip(regen, X) {
  const k = kind(regen), fb = regen && regen.krn && regen.krn.fallback;
  return { text: X.t(k === 'fallback' ? 'chip.mesh' : 'chip'), title: X.t('chip.title.' + k, fb ? { why: X.why(fb.why, fb.vars) } : {}), cls: k === 'fallback' ? 'is-busy' : 'is-ok', kind: k };
}
export function krnNote(regen, X) { const k = kind(regen); return X.t('part.note.' + (k === 'waiting' ? 'nurbs' : k)); }

export async function krnStep(part, name, body = null, skip = null) { return krnKernel().call('step', { part, name, ...(body ? { body } : {}), ...(skip && skip.length ? { skip } : {}) }); }   // body: one body alone (0.13 ORS4.45)
/** 0.13 MW.3: Export › BREP from the exact solid: its plain topology (Z up) → { ok, topo } | { ok: false, why, vars }. */
export async function krnBrep(part, skip = null) { return krnKernel().call('brep', { part, ...(skip && skip.length ? { skip } : {}) }); }
