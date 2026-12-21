/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-preview.js — 0.16 ORS4.38: look at a configuration without applying it (DOM-free).
 *
 *   previewRow(part, row, { build })   → Promise<{ ok, message, feature, refused[], adjusted[], off[], svg, size: [w, d, h] mm, volume mm3, mass: { g } | null }>
 *   readingOf(part, regen)             → { size, volume, mass } of the open part as it is built now (null with no solid)
 *   differences(now, then)             → [{ key: 'size' | 'volume' | 'mass', now, then, same }] what the configuration would change
 *
 * The row is put on a copy of the part (variants.js variantPart: the row's values, the features it turns off, the part's rules), the
 * copy is built off to the side with `build` (the host's own, as the build check and the parameter sweep use it) and read: its
 * picture (the variant pack's isometric line preview), its size, its volume and, with a material, its mass. The open part, its
 * history, its file and its undo stack are never touched: nothing here is a step.
 */
import { variantPart, failedFeatures, previewSvg, sizeOf } from './variants.js';
import { withRow } from './config-build-check.js';
import { partMass } from './drawing-mass.js';
import { exportBodies } from './bodies.js';
import { t } from './i18n.js';

const round = (v) => Number(Number(v).toPrecision(9));

/** Size, volume and mass of a built part; null when it has no solid. */
export function readingOf(part, regen) {
  if (!regen?.mesh || !regen.mesh.indices?.length) return null;
  const volume = Number.isFinite(regen.stats?.volume) ? round(regen.stats.volume) : null;
  let mass = null;
  try { mass = partMass(part, regen, exportBodies); } catch { mass = null; }   // a part with no material has none
  return { size: sizeOf(regen.mesh), volume, mass: mass && Number.isFinite(mass.g) ? { g: mass.g } : null };
}

export async function previewRow(part, row, { build } = {}) {
  if (typeof build !== 'function') throw new Error('previewRow needs opts.build');   // i18n-ignore: a programming error
  const res = { ok: false, message: '', feature: '', refused: [], adjusted: [], off: [], svg: '', size: null, volume: null, mass: null };
  const fail = (message, feature = '') => { res.message = message; res.feature = feature; return res; };
  const ap = variantPart(withRow(part, row), row);
  res.refused = ap.refused;
  res.adjusted = ap.adjusted;
  if (ap.refused.length) return fail(ap.refused.join(' '));
  if (ap.errors.length) return fail(ap.errors.join('; '));
  res.off = ap.part.features.filter((f) => f.suppressed && !part.features.find((q) => q.id === f.id)?.suppressed).map((f) => f.name);
  let regen;
  try { regen = await build(ap.part); } catch (e) { return fail(e?.message || String(e)); }
  const bad = failedFeatures(ap.part, regen);
  if (bad.length) return fail(bad[0].message, bad[0].name);
  const got = readingOf(ap.part, regen);
  if (!got) return fail(t('variants.err.no_solid'));
  res.svg = previewSvg(regen.mesh, { title: `${part.name}: ${row.name}` });
  res.size = got.size; res.volume = got.volume; res.mass = got.mass; res.ok = true;
  return res;
}

const sameNum = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/** What the configuration would change against the open part: size (each of the three), volume, mass. A value that is unknown on either side is left out. */
export function differences(now, then) {
  const out = [];
  if (!now || !then) return out;
  if (now.size && then.size) out.push({ key: 'size', now: now.size, then: then.size, same: now.size.every((x, i) => sameNum(x, then.size[i])) });
  if (Number.isFinite(now.volume) && Number.isFinite(then.volume)) out.push({ key: 'volume', now: now.volume, then: then.volume, same: sameNum(now.volume, then.volume) });
  if (now.mass && then.mass) out.push({ key: 'mass', now: now.mass.g, then: then.mass.g, same: sameNum(now.mass.g, then.mass.g) });
  return out;
}
