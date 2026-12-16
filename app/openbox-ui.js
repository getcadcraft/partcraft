/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * openbox-ui.js — 0.15: the Properties rows and notes of the open box's outline, label holder and grip notch (see openbox.js).
 */
import { t } from './i18n.js';
import { BOX_OUTLINES, BOX_WALLS, BOX_DEFAULTS, labelGeometry, notchGeometry } from './openbox.js';

const R = (v) => String(+Number(v).toFixed(4));

export function openboxRows(f, grid, { field, selectInput, check, set }) {
  const choice = (label, list, cur, apply) => grid.push(...field(t(label), selectInput(list, cur, (v) => set(t('hardware.undo.choice'), (g) => apply(g, v)))));
  const walls = () => BOX_WALLS.map((x) => [x, t('hardware.ui.boxwall.' + x)]);
  // a detail is written only when used: ticking adds its starting values, unticking takes them away again
  const toggle = (label, key, group) => grid.push(check(t(label), f[key] === true, (on) => set(t('hardware.undo.choice'), (g) => {
    if (on) Object.assign(g, { [key]: true }, BOX_DEFAULTS[group]);
    else for (const k of [key, ...Object.keys(BOX_DEFAULTS[group])]) delete g[k];
  })));
  choice('hardware.ui.outline', BOX_OUTLINES.map((x) => [x, t('hardware.ui.outline.' + x)]), f.boxShape === 'round' ? 'round' : 'rect', (g, v) => {
    if (v === 'round') Object.assign(g, { boxShape: 'round' }, BOX_DEFAULTS.round);
    else for (const k of ['boxShape', ...Object.keys(BOX_DEFAULTS.round)]) delete g[k];
  });
  toggle('hardware.ui.labelholder', 'labelOn', 'label');
  if (f.labelOn === true) choice('hardware.ui.labelwall', walls(), f.labelWall, (g, v) => { g.labelWall = v; });
  toggle('hardware.ui.gripnotch', 'gripOn', 'grip');
  if (f.gripOn === true) choice('hardware.ui.gripwall', walls(), f.gripWall, (g, v) => { g.gripWall = v; });
}

export function openboxNotes(f, el) {
  const out = [];
  const note = (key, vals, dataset) => out.push(el('p', { className: 'pc-note', ...(dataset ? { dataset } : {}) }, t(key, vals)));
  if (f.labelOn === true) {
    const g = labelGeometry(f);
    if (Number.isFinite(g.z0)) note('hardware.ui.facts.label', { w: R(f.labelW), h: R(f.labelH), t: R(f.labelT), fw: R(g.w), fh: R(g.h), proud: R(g.d), z: R(g.z0) },
      { labelZ: String(g.z0), labelDepth: String(g.cd), labelAt: String(g.at) });
  }
  if (f.gripOn === true) {
    const g = notchGeometry(f);
    if (g.r > 0) note('hardware.ui.facts.notch', { w: R(f.gripW), d: R(f.gripD), r: R(g.r) }, { gripRadius: String(g.r) });
  }
  return out;
}
