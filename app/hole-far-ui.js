/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hole-far-ui.js — the Hole panel's Far side rows (0.14 MW.189). Shown only where the hole goes through: Through all, or a
 * depth that leaves the part (no floor face is left of it). The model is hole-far.js.
 */
import { t } from './i18n.js';
import { farApplies, setFar, FAR_KINDS } from './hole-far.js';

/** r = this feature's build result, regen = the part as built. */
export function goesThrough(f, r, regen) {
  if (f.kind === 'tapped' || f.kind === 'rivetnut') return false;   // a rivet nut hole takes no far side (0.15 MW.734)
  if (f.through) return true;
  if (r.far) return r.far.length > 0;
  if (r.status === 'error') return farApplies(f);   // a refused far side stays changeable
  return r.status === 'ok' && Array.isArray(regen?.faces) && !regen.faces.some((x) => x?.name?.startsWith(f.id + '.floor:'));
}

export function farRows(f, grid, r, regen, { field, selectInput, numInput, set }) {
  if (!goesThrough(f, r, regen)) return;
  const pick = selectInput(FAR_KINDS.map((k) => [k, t('app.hole.far.' + k)]), f.far || 'none', (v) => set(t('app.hole.far_side'), (g) => setFar(g, v)));
  pick.dataset.holeFar = '';
  grid.push(...field(t('app.hole.far_side'), pick));
  const num = (key, label) => grid.push(...field(label, numInput(f[key], (v) => set(label, (g) => { g[key] = v; }), { min: 0.000001, key: f.id + '.' + key })));
  if (f.far === 'cbore') { num('farD', t('app.hole.far_d')); num('farDepth', t('app.hole.far_depth')); }
  if (f.far === 'csink') {
    num('farD', t('app.hole.far_d'));
    const angle = selectInput([['90', t('ui.design.csink_90')], ['82', t('ui.design.csink_82')]], String(f.farAngle ?? 90), (v) => set(t('app.hole.far_angle'), (g) => { g.farAngle = Number(v); }));
    angle.dataset.holeFarAngle = '';
    grid.push(...field(t('app.hole.far_angle'), angle));
  }
}
