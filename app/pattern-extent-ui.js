/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-extent-ui.js — the "How far" and "Both sides" rows of a linear pattern's panel, 0.14 MW.171 (pattern-extent.js has
 * the model). The face and point pickers are the ones Extrude's up-to ends use (design-ui.js planeSlot / pointSlot).
 */
import { t } from './i18n.js';
import { gt } from './pattern-gap-words.js';
import { el } from './ui-util.js';
import * as V from './vec.js';
import { extentOf, EXTENTS, BACK_MAX, layersOf, places, basePlaces, squareAxis, LAYER_PLACES_MAX, ringsOf, RINGS_MAX } from './pattern-extent.js';
import { removeLink } from './params.js';
import { tidyParams } from './params-part.js';

/** Take fields off feature g, with any equation that drove them (a file may not keep an equation for a number it lacks). */
export function dropFields(part, g, names) {
  for (const k of names) { delete g[k]; if (part.params) removeLink(part.params, g.id + '.' + k); }
  tidyParams(part);
}
const ENDS = ['length', 'upto', 'vertex', 'gap'];
export const SECOND_FIELDS = ['both2', 'countBack2', 'extent2', 'spacingStep2', 'sizeStep2', ...ENDS.map((k) => k + '2')];

/** A Count change keeps "Copies the other way" with it while the two match (symmetric stays symmetric). */
export function followCount(g, s, n) {
  const old = s ? g.count2 : g.count;
  if (g['both' + s] && g['countBack' + s] === old - 1) g['countBack' + s] = Math.min(BACK_MAX, Math.max(0, n - 1));
}

/** The How far rows of direction s ('' or '2'): the choice, the spacing (grayed when worked out), the end and its gap. */
export function extentRows(f, s, grid, { field, selectInput, numInput, check, set, part, regen, pick, DUI }) {
  const ext = extentOf(f, s), label = (k) => t('pattern.' + k + (s ? '2' : ''));
  const gapped = f.spacingIs === 'gap';   // 0.16 MW.1575: one switch for both directions and the layers, shown once
  if (!s) grid.push(check(gt('pattern.gapform.box'), gapped, (v) => set(gt('pattern.gapform.box'), (g) => { if (v) g.spacingIs = 'gap'; else delete g.spacingIs; })));
  grid.push(...field(label('how_far'), selectInput(EXTENTS.map((x) => [x, t('pattern.how.' + x)]), ext, (v) => set(label('how_far'), (g) => {
    const keep = v === 'length' ? ['length'] : v === 'face' ? ['upto', 'gap'] : v === 'point' ? ['vertex', 'gap'] : [];
    dropFields(part, g, ENDS.filter((k) => !keep.includes(k)).map((k) => k + s));
    if (v === 'spacing') { delete g['extent' + s]; return; }
    g['extent' + s] = v;
    const n = s ? g.count2 : g.count;
    if (v === 'length') g['length' + s] ??= +(Math.abs(g['spacing' + s]) * Math.max(1, n - 1)).toFixed(6) || 100;
    else g['gap' + s] ??= 0;
    if (v === 'face' && !g['upto' + s] && pick?.kind === 'face' && pick.flat) g['upto' + s] = pick.ref;
  }))));
  const sp = numInput(f['spacing' + s], (v) => set(t('app.undo.spacing'), (g) => { g['spacing' + s] = v; }), { key: f.id + '.spacing' + s });
  if (ext !== 'spacing') { sp.disabled = true; sp.style.opacity = '.5'; }
  grid.push(...field(gapped ? gt(s ? 'pattern.gapform.spacing2' : 'pattern.gapform.spacing') : t(s ? 'app.pattern.spacing2_mm' : 'app.pattern.spacing_mm'), sp));
  if (gapped) gapReadout(grid, regen?.results.get(f.id)?.pattern?.between?.[s || '1'], s || '1', ext !== 'spacing');
  if (ext === 'spacing') return;
  const w = regen?.results.get(f.id)?.pattern?.['spacing' + s];
  if (!gapped) grid.push(el('span', { className: 'span pc-muted', dataset: { patternWorked: s || '1' } }, Number.isFinite(w) ? t('pattern.worked', { v: V.fmt(Math.abs(w), 6) }) : t('pattern.worked_none')));
  if (ext === 'length') {
    grid.push(...field(label('length'), numInput(f['length' + s], (v) => set(label('length'), (g) => { g['length' + s] = v; }), { min: 0.000001, key: f.id + '.length' + s })));
    return;
  }
  if (ext === 'face') grid.push(...DUI.planeSlot(f, 'upto' + s, undefined, label('upto')));
  else grid.push(...DUI.pointSlot(f, 'vertex' + s, undefined, label('vertex')));
  grid.push(...field(label('gap'), numInput(f['gap' + s] ?? 0, (v) => set(label('gap'), (g) => { g['gap' + s] = v; }), { min: 0, key: f.id + '.gap' + s })));
}

/** 0.16 MW.1575: the line under a gap box: the piece's size and the step that results (and the gap itself when it is worked out). */
function gapReadout(grid, b, key, worked) {
  if (!b) return;
  const n = (v) => V.fmt(+v.toFixed(6), 6);
  grid.push(el('span', { className: 'span pc-muted', dataset: { patternGap: key } }, gt(worked ? 'pattern.gapform.readout_worked' : 'pattern.gapform.readout', { gap: n(b.gap), piece: n(b.piece), step: n(b.step) })));
}

/** The Both sides rows of direction s, and for the second direction (which has no Reverse of its own) the turn-round box. */
export function bothRows(f, s, grid, { field, numInput, check, set, part }) {
  const label = (k) => t('pattern.' + k + (s ? '2' : ''));
  if (s && extentOf(f, s) !== 'spacing') grid.push(check(t('pattern.reverse2'), f.spacing2 < 0, (v) => set(t('app.undo.reverse'), (g) => { const a = Math.abs(g.spacing2) || 1; g.spacing2 = v ? -a : a; })));
  grid.push(check(label('both'), f['both' + s] === true, (v) => set(label('both'), (g) => {
    if (v) { g['both' + s] = true; g['countBack' + s] = Math.min(BACK_MAX, Math.max(0, (s ? g.count2 : g.count) - 1)); }
    else dropFields(part, g, ['both' + s, 'countBack' + s]);
  })));
  if (!f['both' + s]) return;
  const n = f['countBack' + s] ?? Math.max(0, (s ? f.count2 : f.count) - 1);
  grid.push(...field(label('count_back'), numInput(n, (v) => set(label('count_back'), (g) => { g['countBack' + s] = Math.max(0, Math.min(BACK_MAX, Math.round(v))); }), { min: 0, max: BACK_MAX, step: 1, key: f.id + '.countBack' + s })));
}

/** 0.16 MW.1020: the Layers rows of a linear or circular pattern: how many, the spacing, and for a linear pattern the layer direction. */
export function layerRows(f, grid, { field, numInput, set, part, regen, status, renderAll, dirSelect }) {
  const refuse = (text) => { renderAll(); status(text, true); };
  grid.push(...field(t('pattern.layers'), numInput(f.layers ?? 1, (v) => {
    const n = Math.max(1, Math.min(LAYER_PLACES_MAX, Math.round(v)));
    if (n > 1 && basePlaces(f) * n > LAYER_PLACES_MAX) { refuse(t('pattern.err.layer_many', { n: basePlaces(f) * n, max: LAYER_PLACES_MAX })); return; }
    set(t('pattern.layers'), (g) => {
      if (n === 1) { dropFields(part, g, ['layers', 'layerSpacing']); delete g.layerDir; delete g.layerDirOwn; return; }
      g.layers = n;
      g.layerSpacing ??= (g.type === 'lpattern' && Math.abs(g.spacing)) || 10;
      const d = g.type === 'lpattern' && !(g.count2 > 1) && !g.layerDir ? regen?.results.get(g.id)?.pattern?.dir : null;
      if (d) g.layerDir = { kind: 'world', axis: squareAxis(d) };
    });
  }, { min: 1, max: LAYER_PLACES_MAX, step: 1, key: f.id + '.layers' })));
  if (layersOf(f) === 1 && f.layerSpacing === undefined) return;
  const gapped = f.spacingIs === 'gap' && f.type === 'lpattern';
  grid.push(...field(gapped ? gt('pattern.gapform.layer') : t('pattern.layer_spacing'), numInput(f.layerSpacing, (v) => {
    if (!v) { refuse(t('pattern.err.layer_spacing')); return; }
    set(t('pattern.layer_spacing'), (g) => { g.layerSpacing = v; });
  }, { key: f.id + '.layerSpacing' })));
  if (gapped) gapReadout(grid, regen?.results.get(f.id)?.pattern?.between?.layer, 'layer', false);
  if (f.type === 'lpattern') grid.push(...field(t('pattern.layer_dir'), dirSelect(f, 'layerDir')));
  grid.push(el('span', { className: 'span pc-muted', dataset: { layerNote: f.id } }, t('pattern.layer_note', { n: places(f), layers: layersOf(f), per: basePlaces(f) })));
}

/** 0.16 MW.1107: the Rings rows of a circular pattern (under Layers): how many, the spacing, same or more copies on longer rings. */
export function ringRows(f, grid, { field, numInput, selectInput, set, part, status, renderAll }) {
  if (f.type !== 'cpattern') return;
  const refuse = (text) => { renderAll(); status(text, true); };
  grid.push(...field(t('pattern.rings'), numInput(f.rings ?? 1, (v) => {
    const n = Math.max(1, Math.min(RINGS_MAX, Math.round(v)));
    if (n > 1 && f.count * n * layersOf(f) > LAYER_PLACES_MAX) { refuse(t('pattern.err.ring_many', { n: f.count * n * layersOf(f), max: LAYER_PLACES_MAX })); return; }
    set(t('pattern.rings'), (g) => {
      if (n === 1) { dropFields(part, g, ['rings', 'ringSpacing']); delete g.ringCount; return; }
      g.rings = n;
      g.ringSpacing ??= 10;
    });
  }, { min: 1, max: RINGS_MAX, step: 1, key: f.id + '.rings' })));
  if (ringsOf(f) === 1 && f.ringSpacing === undefined) return;
  grid.push(...field(t('pattern.ring_spacing'), numInput(f.ringSpacing, (v) => {
    if (!(v > 0)) { refuse(t('pattern.err.ring_spacing')); return; }
    set(t('pattern.ring_spacing'), (g) => { g.ringSpacing = v; });
  }, { min: 0.000001, key: f.id + '.ringSpacing' })));
  grid.push(...field(t('pattern.ring_count'), selectInput([['same', t('pattern.ring_same')], ['more', t('pattern.ring_more')]], f.ringCount === 'more' ? 'more' : 'same', (v) => set(t('pattern.ring_count'), (g) => { if (v === 'more') g.ringCount = 'more'; else delete g.ringCount; }))));
  grid.push(el('span', { className: 'span pc-muted', dataset: { ringNote: f.id } }, t('pattern.ring_note', { n: places(f), rings: ringsOf(f) })));
}
