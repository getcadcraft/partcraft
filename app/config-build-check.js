/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-build-check.js — 0.16 MW.1123: does the part still build with a configuration row's values? (DOM-free)
 *
 *   rowBuilds(part, row, { build })        → Promise<{ ok, feature, message, outside: [{ name, value, min, max }] }>
 *   rowsBuild(part, rows, { build, progress, shouldStop })  → Promise<[result]>   one build after the other, a result per row
 *   stampOf(part, row)                     → short text of the row's values, its off list and the part's features
 *
 * The row is put on a copy of the part (variants.js variantPart: rules, equations, the features the row turns off) and the copy is built
 * with `build` (the host's off-to-the-side build, as the parameter sweep uses it); the open part is never touched. A failed or skipped
 * feature, an error in the copy, a refusal by a rule or an empty mesh make the row "not building". `outside` is a note, never a failure:
 * driving parameters whose value is outside their slider's range.
 */
import { variantPart, failedFeatures } from './variants.js';
import { isDriving, cleanSlider } from './params.js';
import { t } from './i18n.js';

/** The driving parameters whose value in `row` lies outside the slider range set on the parameter. */
export function outsideRange(part, row) {
  const out = [];
  for (const v of part.params?.vars || []) {
    const x = row.values?.[v.name];
    const s = isDriving(v) ? cleanSlider(v.slider) : null;
    if (s && typeof x === 'number' && (x < s.min || x > s.max)) out.push({ name: v.name, value: x, min: s.min, max: s.max });
  }
  return out;
}

/** The part with `row` among its configurations, so that the row's own turned-off list is the one honored. */
export function withRow(part, row) {
  const rows = [...(part.configs?.rows || []).filter((r) => r.name !== row.name), { ...row, values: { ...row.values }, ...(row.off ? { off: [...row.off] } : {}) }];
  return { ...part, configs: { rows, active: part.configs?.active || null } };
}

export async function rowBuilds(part, row, { build } = {}) {
  if (typeof build !== 'function') throw new Error('rowBuilds needs opts.build');   // i18n-ignore: a programming error
  const res = { ok: false, feature: '', message: '', outside: outsideRange(part, row) };
  const fail = (message, feature = '') => { res.message = message; res.feature = feature; return res; };
  const ap = variantPart(withRow(part, row), row);
  if (ap.refused.length) return fail(ap.refused.join(' '));
  if (ap.errors.length) return fail(ap.errors.join('; '));
  let regen;
  try { regen = await build(ap.part); } catch (e) { return fail(e?.message || String(e)); }
  const bad = failedFeatures(ap.part, regen);
  if (bad.length) return fail(bad[0].message, bad[0].name);
  if (!regen?.mesh || !regen.mesh.indices.length) return fail(t('variants.err.no_solid'));
  res.ok = true;
  return res;
}

export async function rowsBuild(part, rows, { build, progress = null, shouldStop = null } = {}) {
  const base = structuredClone(part);   // the part as it was when the run began
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    if (shouldStop?.()) break;
    if (progress) progress(i, rows.length, rows[i].name);
    out.push({ name: rows[i].name, ...(await rowBuilds(base, rows[i], { build })) });
  }
  return out;
}

/** What a result depends on: the row's values and off list, and the part's features and parameters. */
export function stampOf(part, row) {
  const vals = Object.keys(row.values || {}).sort().map((k) => `${k}=${row.values[k]}`).join(',');
  const feats = (part.features || []).map((f) => JSON.stringify(f)).join('|');
  const pars = (part.params?.vars || []).map((v) => `${v.name}:${v.expr}`).join(',');
  const text = `${feats};${pars};${JSON.stringify(part.rules || [])}`;
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${vals};${(row.off || []).slice().sort().join(',')};${(part.features || []).length};${h.toString(36)}`;
}
