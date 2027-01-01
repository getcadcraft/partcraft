/* SPDX-License-Identifier: Apache-2.0 */
/**
 * toolgroove-ui.js — the card of the Tool groove step (MW.1530): the tool (from the tool list of Manufacture, or typed), the
 * path, the depth, the shank and what is done with the solid. Also the props a new step starts with.
 *
 *   toolGroovePanel(f, grid, out, r, { host, el, set, opSelect, before, nameOf })
 *   toolGrooveProps(host, selF) → props, or null after saying why
 */
import * as P from './part.js';
import * as V from './vec.js';
import { t } from './i18n.js';
import { GROOVE_KINDS } from './toolgroove.js';

const hasLines = (g) => (g.type === 'sketch3d'
  ? ['lines', 'splines', 'arcs', 'circles', 'blends', 'meets'].some((k) => (g.sketch3d[k] || []).some((l) => !l.construction))
  : g.sketch.entities.some((e) => ['line', 'arc', 'circle', 'spline', 'ellipse', 'conic'].includes(e.type) && !e.construction));
const kindName = (k) => t('toolgroove.kind.' + k);
/** The tools of the Manufacture study that this step can use. */
const tableTools = (part) => (part.studies?.manufacture?.tools || []).filter((x) => ['flat', 'ball', 'bull'].includes(x.kind) && x.d > 0);

export function toolGroovePanel(f, grid, out, r, ctx) {
  const { host, el, set, opSelect, before, nameOf } = ctx;
  const change = (fn) => set(f, t('toolgroove.name'), fn);
  const table = tableTools(host.part);
  if (table.length) {
    const pick = host.selectInput([['', t('toolgroove.tool.typed')], ...table.map((x) => [x.id, `T${x.number} ${kindName(x.kind)} ${V.fmt(x.d, 3)}`])], '', (v) => {
      const x = table.find((q) => q.id === v);
      if (x) change((g) => { g.tool = { kind: x.kind, d: x.d, ...(x.kind === 'bull' ? { cornerR: x.cornerR } : {}), name: x.name || `T${x.number}` }; });
    });
    pick.dataset.grooveTable = '1';
    grid.push(...host.field(t('toolgroove.tool.table'), pick));
  }
  const kind = host.selectInput(GROOVE_KINDS.map((k) => [k, kindName(k)]), f.tool.kind, (v) => change((g) => {
    g.tool = { kind: v, d: g.tool.d, ...(v === 'bull' ? { cornerR: Math.min(g.tool.cornerR || g.tool.d / 5, g.tool.d / 2) } : {}) };
  }));
  kind.dataset.groove = 'kind';
  grid.push(...host.field(t('toolgroove.tool.kind'), kind));
  const number = (key, label, value, fn, opts) => {
    const box = host.numInput(value, fn, { key: f.id + '.' + key, ...opts });
    box.dataset.groove = key;
    grid.push(...host.field(label, box));
  };
  number('d', t('toolgroove.tool.d'), f.tool.d, (v) => change((g) => { g.tool = { ...g.tool, d: v, ...(g.tool.kind === 'bull' ? { cornerR: Math.min(g.tool.cornerR, v / 2) } : {}) }; delete g.tool.name; }), { min: 0.001, max: 1e5 });
  if (f.tool.kind === 'bull') number('cornerR', t('toolgroove.tool.corner'), f.tool.cornerR, (v) => change((g) => { g.tool = { ...g.tool, cornerR: Math.min(v, g.tool.d / 2) }; }), { min: 0.001, max: 1e5 });
  grid.push(...opSelect(f));
  number('depth', t('toolgroove.depth'), f.depth ?? 0, (v) => change((g) => { g.depth = v; }), { min: -1e6, max: 1e6 });
  if (f.tool.kind !== 'sphere') {
    const auto = host.check(t('toolgroove.shank.auto'), f.shank === null || f.shank === undefined, (v) => change((g) => { g.shank = v ? null : Math.max(20, 2 * g.tool.d); }));
    auto.classList.add('span');
    grid.push(auto);
    if (f.shank !== null && f.shank !== undefined) number('shank', t('toolgroove.shank'), f.shank, (v) => change((g) => { g.shank = v; }), { min: 0.001, max: 1e6 });
  }
  out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
  if (f.moves) {
    out.push(el('p', { className: 'pc-note', dataset: { grooveMoves: '1' } }, t('toolgroove.moves', { n: f.moves.length })));
  } else {
    const paths = before(f).filter((g) => (g.type === 'sketch' || g.type === 'sketch3d') && hasLines(g));
    const used = new Set(f.path.filter((x) => x.sketch).map((x) => x.sketch));
    const boxes = paths.map((g) => host.check(nameOf(g.id), used.has(g.id), (v) => change((h) => { h.path = v ? [...h.path, { sketch: g.id }] : h.path.filter((x) => x.sketch !== g.id); })));
    out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('toolgroove.path')), el('div', { className: 'pc-checks', dataset: { groovePath: '1' } }, ...boxes)));
  }
  out.push(el('p', { className: 'pc-note' }, t(f.tool.kind === 'sphere' ? 'toolgroove.note.sphere' : 'toolgroove.note')));
  const info = r?.info?.toolgroove;
  if (info?.fit) out.push(el('p', { className: 'pc-note', dataset: { grooveFit: '1' } }, t('toolgroove.fit', { tol: V.fmt(info.fit, 3) })));
  if (!host.bodiesOk) out.push(el('p', { className: 'pc-note', dataset: { grooveOff: '1' } }, t('toolgroove.off')));
}

export function toolGrooveProps(host, selF) {
  const part = host.part, built = part.features.slice(0, P.builtCount(part));
  const paths = built.filter((g) => (g.type === 'sketch' || g.type === 'sketch3d') && host.regen?.results.get(g.id)?.status === 'ok' && hasLines(g));
  const path = selF && paths.includes(selF) ? selF : paths.at(-1);
  if (!path) { host.status(t('toolgroove.err.path'), true); return null; }
  const table = tableTools(part), x = table[0];
  const hasBody = !!host.regen?.mesh;
  return {
    path: [{ sketch: path.id }], op: hasBody ? 'cut' : 'new',
    ...(x ? { tool: { kind: x.kind, d: x.d, ...(x.kind === 'bull' ? { cornerR: x.cornerR } : {}), name: x.name || `T${x.number}` } } : {}),
  };
}
