/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-host.js — the page's side of the Exact Solids add-on in PartCraft (0.12 KRN.1 phase 3). The add-on (addons/exact-solids/) is a
 * switch: while it is on it sets `window.ccExactSolids` and this module hands the app the exact kernel's worker (krn-worker.js behind
 * exact-client.js's ExactKernel seam). While it is off nothing here creates a worker or fetches a file.
 *
 *   krnAddon() → the add-on's { on, t, why } | null          onKrnSwitch(fn) → fn() when it is switched on or off
 *   krnUse(fn) → fn() is the kernel the open part names ('exact' | 'mesh' | undefined): a part that names 'mesh' is not the add-on's
 *   krnKernel() → the ExactKernel of krn-worker.js (made on first call)      krnDrop() (stop the worker)
 *   krnWords(regen, X) → the fallback (or the steps left out, krn.held) written on its feature; returns the status-line text or ''
 *   krnChip(regen, X) → { text, title, cls } for the kernel chip      krnNote(regen, X) → the Part panel's note
 *   krnStep(part, name) → Promise<{ ok, text, … } | { ok: false, why, vars }>
 *   krnBrep(part) → Promise<{ ok, topo, engine } | { ok: false, why, vars }>   (0.13 MW.3: the solid as plain topology, for brep-file/from-topo.js)
 *   krnVerify(part, upTo) → Promise<{ ok, bodies, ms }> (krn-worker.js verify)   krnVerified(regen, answer) → writes it into regen.stats
 *   krnMeasureMark(regen, X) → '' | the words written after Volume and Surface area while the measure is not (yet) verified
 *   krnLoadLost(regen) → { feature, why, vars } when the SMLib engine could not be loaded and the rebuild is short of steps, else null
 * Every string comes from the add-on's own language files (X.t), so the app's catalogue is unchanged.
 */
import { deformWords } from './deform-words.js';   // 0.16 MW.1625
import { ExactKernel } from './exact-client.js';
import { preferred } from './solid-engines.js';

const S = { kernel: null };
export const SMLIB_URL = '/assets/vendor/smlib/1.0.2-heal8/smlib.mjs';   // lab build: the kernel's repair call and the merged lab binding; `current` (1.0.2) stays what releases fetch
/** FX.426 / FX.505: relative to this file (<app>/<build>/ -> assets/) so a packed edition or Studio loads its own copy; the literal stays for
 *  the packers. A copy run from a blob: URL (new URL(.., import.meta.url) throws there) keeps the site's address, as before. */
const SMLIB_AT = (() => { try { return new URL('../../../' + SMLIB_URL.slice('/assets/'.length), import.meta.url).href; } catch { return new URL(SMLIB_URL, globalThis.location.href).href; } })();

let named = () => undefined;
export function krnUse(fn) { named = fn; }
export function krnAddon() { try { const X = globalThis.ccExactSolids; const k = named(); return X && X.on && k !== 'mesh' && (k === 'exact' || preferred() !== 'mesh') ? X : null; } catch { return null; } }   // Mesh picked in the status bar holds unless the part itself names the exact kernel
export function onKrnSwitch(fn) { if (typeof window !== 'undefined') window.addEventListener('cc-exact-solids', () => fn()); }

export function krnKernel() {
  if (!S.kernel) {
    // (0.12 phase 3c: linked from blobs like the app's other workers. Phase 3b imported nurbs/, kernel/ and kernel-smlib/ by their
    // real addresses because cc-nurbs' modules imported each other in a circle; the circle is gone: tools/nurbs/test-cycles.mjs)
    S.kernel = new ExactKernel({ root: 'krn-worker.js', name: 'PartCraft Exact Solids',   // i18n-ignore: the worker's name, shown only in developer tools
      init: { smlibUrl: SMLIB_AT, manifoldUrl: import.meta.resolve('manifold-3d'), prefer: preferred() } });
  }
  return S.kernel;
}
export function krnDrop() { if (S.kernel) { S.kernel.restart(); S.kernel = null; } }

const nameOf = (part, id) => { const f = part && part.features.find((x) => x.id === id); return f ? f.name : (id || ''); };

/** The fallback said on the feature that caused it → the status-line sentence ('' when the part was built on the exact kernel). */
export function krnWords(regen, X, part) {
  for (const h of regen?.krn?.held || []) { const s = regen.results?.get(h.feature); if (s) s.message = X.t('feature.held', { why: X.why(h.why, h.vars) }); }
  const fb = regen && regen.krn && regen.krn.fallback;
  if (!fb) return '';
  if (fb.wrap) return deformWords('deform.status.wrapped', { name: nameOf(part, fb.feature), n: fb.bodies.length });   // 0.16 MW.1625: no warning on a wrap that built
  const why = X.why(fb.why, fb.vars), r = regen.results && regen.results.get(fb.feature);
  if (r) r.warning = (r.warning ? r.warning + ' ' : '') + X.t(fb.partial ? 'feature.fallback.partial' : 'feature.fallback', { why });
  if (fb.partial) return X.t('status.fallback.partial', { name: nameOf(part, fb.feature), why, n: fb.exact });
  if (r && r.status === 'skipped' && /^(combine|movebody|scalebody|split|separate|removebody|pathpattern|weld|offsetbody)$/.test((part && part.features.find((x) => x.id === fb.feature) || {}).type || '')) r.message = X.t('feature.fallback.left_out', { why });   // 0.13: the mesh kernel's own words ("needs Exact Solids") would contradict the add-on being on
  // a sweep or a loft the mesh kernel left out must not say "switch Exact Solids on" while it is on
  for (const f of (part && part.features) || []) { const s = (f.type === 'sweep' || f.type === 'pipe' || f.type === 'loft') && regen.results && regen.results.get(f.id); if (s && s.status === 'skipped') s.message = X.t('feature.fallback.left_out_swept', { why }); }
  return X.t('status.fallback', { name: nameOf(part, fb.feature), why });
}
const kind = (regen) => {
  const k = regen && regen.krn;
  if (!k) return 'waiting';
  if (k.fallback) return k.fallback.partial ? 'partial' : 'fallback';
  if (k.method !== 'exact') return 'approx';
  return k.engine === 'smlib' ? 'smlib' : 'nurbs';
};
export function krnChip(regen, X) {
  const k = kind(regen), fb = regen && regen.krn && regen.krn.fallback;
  return { text: X.t(k === 'fallback' ? 'chip.mesh' : k === 'partial' ? 'chip.partial' : 'chip'), title: X.t('chip.title.' + k, fb ? { why: X.why(fb.why, fb.vars) } : {}), cls: k === 'fallback' || k === 'partial' ? 'is-busy' : 'is-ok', kind: k };
}
export function krnNote(regen, X) { const k = kind(regen); return X.t('part.note.' + (k === 'waiting' ? 'nurbs' : k)); }

export async function krnStep(part, name, body = null, skip = null, move = null) { return krnKernel().call('step', { part, name, ...(body ? { body } : {}), ...(skip && skip.length ? { skip } : {}), ...(move ? { motion: move.motion, motions: move.motions } : {}) }); }   // body: one body alone (0.13 ORS4.45)
/** 0.13 MW.3: Export › BREP from the exact solid: its plain topology (Z up) → { ok, topo } | { ok: false, why, vars }. */
export async function krnBrep(part, skip = null) { return krnKernel().call('brep', { part, ...(skip && skip.length ? { skip } : {}) }); }

// ---- the measure, verified after the rebuild (the benchmark runs' measure option; krn-worker.js verify)
/** Does this rebuild's measure still wait for its check? (an exact build whose volume is SMLib's own integral of fitted geometry) */
export const krnMeasurePending = (regen) => !!(regen && regen.krn && !regen.krn.fallback && regen.stats && regen.stats.measured && regen.stats.measured.pending);
export async function krnVerify(part, upTo = null, budget = 10000) { return krnKernel().call('verify', { part, upTo, budget }); }
/** The worker's answer written into the rebuild's own numbers: the verified volume, area and center (what the engine hands out
 *  once two integrals agree), or the mark that they could not be verified. → true when the measure is now verified. */
export function krnVerified(regen, v) {
  const st = regen && regen.stats, m = st && st.measured;
  if (!m) return false;
  delete m.pending;
  if (!v || !v.ok) { m.verified = false; m.failed = (v && (v.why || (v.bodies || []).find((b) => !b.ok)?.why)) || 'error'; return false; }
  let vol = 0, area = 0, cen = [0, 0, 0], centred = true;
  for (const b of v.bodies) {
    vol += b.volume; area += b.area;
    if (b.centroid) for (let k = 0; k < 3; k++) cen[k] += b.centroid[k] * b.volume; else centred = false;
    const row = (regen.bodies || []).find((x) => x.id === b.id);
    if (row) { row.volume = b.volume; delete row.unverified; }
  }
  st.volume = vol; st.area = area;
  if (centred && vol > 0) st.centroid = cen.map((x) => x / vol);
  m.verified = true; delete m.failed;
  if (regen.krn && regen.krn.measure) { regen.krn.measure.verified = true; delete regen.krn.measure.pending; }
  return true;
}
/** After Volume and Surface area in the Part facts: nothing when the number is verified (or the mesh kernel's own). */
export function krnMeasureMark(regen, X) {
  const m = regen && regen.krn && !regen.krn.fallback && regen.stats ? regen.stats.measured : null;
  if (!m || m.verified !== false || !X) return '';
  return ' ' + X.t(m.pending ? 'facts.checking' : 'facts.unverified');
}
/** The SMLib engine did not load (its file did not download) and the rebuild is therefore short of steps: the mesh kernel, which
 *  rebuilt the part instead, left steps out (a sweep, a loft) or built nothing, or the step was left out so the part stays exact.
 *  → { feature, why, vars } of that step, else null. The page then keeps the part as it was and says so, instead of showing an
 *  emptier part. (Rounds that the mesh kernel built instead are shown, with the reason in words.) */
export function krnLoadLost(regen) {
  const held = ((regen && regen.krn && regen.krn.held) || []).find((h) => h.why === 'load');
  if (held) return { feature: held.feature, why: held.why, vars: held.vars || {} };
  const fb = regen && regen.krn && regen.krn.fallback;
  if (!fb || fb.why !== 'load') return null;
  return !regen.mesh || [...(regen.results?.values() || [])].some((r) => r.status === 'skipped') ? { feature: fb.feature, why: fb.why, vars: fb.vars || {} } : null;
}
