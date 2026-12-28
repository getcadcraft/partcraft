/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-bounds-ui.js — the Angle step (0.16 MW.1306), Spacing step, Size step, Keep inside and Margin rows of a linear / circular pattern's panel,
 * 0.16 MW.1242 (pattern-bounds.js and pattern-extent.js have the model).
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import * as V from './vec.js';
import { STEP_MIN, STEP_MAX, MARGIN_MAX, outlineOf, hasSizeStep } from './pattern-bounds.js';
import { angleStepOf, ringAngles } from './pattern-extent.js';

/** The step rows of direction s ('' or '2'). A circular pattern has the size step only. */
export function stepRows(f, s, grid, { field, numInput, set }) {
  const row = (name, key) => grid.push(...field(t(key + (s ? '2' : '')), numInput(f[name + s] ?? 0, (v) => set(t(key + (s ? '2' : '')), (g) => {
    const n = Math.max(STEP_MIN, Math.min(STEP_MAX, v));
    if (n) g[name + s] = n; else delete g[name + s];
  }), { min: STEP_MIN, max: STEP_MAX, kind: 'number' })));   // a plain number: not a length, no equation
  if (f.type === 'lpattern') row('spacingStep', 'pattern.step.spacing');
  else row('angleStep', 'pattern.step.angle');   // 0.16 MW.1306
  row('sizeStep', 'pattern.step.size');
}

/** The line that names the smallest and the largest copy (once the pattern has been built). */
export function sizeNote(f, grid, { part, regen }) {
  const sizes = hasSizeStep(f) ? regen?.results.get(f.id)?.pattern?.sizes : null;
  if (!sizes) return;
  const who = (k) => (k ? t('pattern.sizes.copy', { n: k }) : t('pattern.sizes.original'));
  const seed = f.seeds?.length === 1 ? part.features.find((x) => x.id === f.seeds[0]) : null;
  const d = seed?.type === 'hole' && seed.d > 0 && seed.kind !== 'tapped' ? seed.d : null;
  const text = d
    ? t('pattern.sizes.note_d', { a: who(sizes.min.k), x: V.fmt(d * sizes.min.s, 4), b: who(sizes.max.k), y: V.fmt(d * sizes.max.s, 4) })
    : t('pattern.sizes.note', { a: who(sizes.min.k), x: V.fmt(sizes.min.s, 4), b: who(sizes.max.k), y: V.fmt(sizes.max.s, 4) });
  grid.push(el('span', { className: 'span pc-muted', dataset: { sizeNote: f.id } }, text));
}

/** 0.16 MW.1306: the angles between the copies of a circular pattern with an angle step (of its first ring), named. */
export function angleNote(f, grid) {
  if (!angleStepOf(f) || !(f.count > 1)) return;
  const plan = ringAngles(f, f.count);
  if (plan.error) return;   // the step itself says why
  const list = plan.gaps.map((a) => V.fmt(a, 2));
  const gaps = (list.length > 12 ? [...list.slice(0, 6), '…', ...list.slice(-3)] : list).join(', ');
  grid.push(el('span', { className: 'span pc-muted', dataset: { angleNote: f.id } }, t(Math.abs(f.angle - 360) < 1e-9 ? 'pattern.angle_step.note_round' : 'pattern.angle_step.note', { gaps })));
}

/** Keep inside (None, then the earlier sketches with a closed outline), Margin and the counted line. */
export function boundsRows(f, grid, { field, numInput, selectInput, set, part, regen }) {
  const at = part.features.findIndex((x) => x.id === f.id);
  const sketches = part.features.slice(0, at).filter((g) => g.type === 'sketch' && (g.id === f.bounds?.sketch || !!outlineOf(g.sketch).loops));
  grid.push(...field(t('pattern.bounds.keep'), selectInput([['', t('pattern.bounds.none')], ...sketches.map((g) => [g.id, g.name])], f.bounds?.sketch || '', (v) => set(t('pattern.bounds.keep'), (g) => {
    if (v) g.bounds = { sketch: v, margin: g.bounds?.margin || 0 }; else delete g.bounds;
  }))));
  if (!f.bounds) return;
  grid.push(...field(t('pattern.bounds.margin'), numInput(f.bounds.margin || 0, (v) => set(t('pattern.bounds.margin'), (g) => {
    g.bounds = { ...g.bounds, margin: Math.max(0, Math.min(MARGIN_MAX, v)) };
  }), { min: 0, max: MARGIN_MAX })));
  const b = regen?.results.get(f.id)?.pattern?.bounds;
  if (b) grid.push(el('span', { className: 'span pc-muted', dataset: { boundsNote: f.id } }, t('pattern.bounds.count', { inside: b.inside, copies: b.copies })));
}
