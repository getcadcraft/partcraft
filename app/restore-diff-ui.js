/* SPDX-License-Identifier: Apache-2.0 */
/**
 * restore-diff-ui.js — 0.16 MW.1375: Restore points › Compare with now / Compare these two. The differences step by step on the
 * Compare card (compare-ui.js paints the two shapes and gives the numbers), a search box, Bring back beside each value, and the
 * report as CSV or a page for print. The rules are restore-diff.js. Comparing only reads the part.
 *
 *   mountRestoreDiff({ ST, hist, el, status, rebuild, renderAll, buildPart, selectFeature, download, fileBase, stamp })
 *     → { compareNow(id) → done, compareTwo(idA, idB) → done, bring(ref) → done }
 */
import { t } from './i18n.js';
import * as P from './part.js';
import * as RP from './restore-pc.js';
import * as D from './restore-diff.js';
import * as PU from './part-units.js';
import { prepare as prepareAddonFeatures } from './addon-features.js';

const STATES = ['changed', 'added', 'removed', 'moved', 'same'];

export function mountRestoreDiff({ ST, hist, el, status, rebuild, renderAll, buildPart, selectFeature, download, fileBase, stamp, built }) {
  const part = () => ST.part;
  let view = null;   // { a: point (then), b: point | null (now), then, now, diff, query, names, box, list, part }
  let working = false;

  const unit = () => (PU.current() || PU.places() !== null ? { mark: PU.current()?.style === 'fraction' ? '' : PU.markOf(), show: (v) => PU.show(v, 'length') } : null);
  function show(v, u) {
    const own = unit();
    return D.showValue(v, u, { name: (s) => D.pretty(s, view?.then, view?.now), len: (x) => (own ? (own.mark ? t('tree.val.len', { v: own.show(x), u: own.mark }) : own.show(x)) : t('tree.val.mm', { v: String(+x.toFixed(6)) })) });
  }
  const line = (v) => show(v.then, v.unit) + ' → ' + show(v.now, v.unit);
  const counts = (d) => t('restore.diff.counts', d.counts);
  const groups = (d) => [['named', d.named], ['materials', d.materials], ['configs', d.configs], ['other', d.other]].filter(([, v]) => v.length);

  async function build(p) { prepareAddonFeatures(p); return buildPart(p); }
  async function side(point) {
    const text = await RP.textOf(point);
    const own = P.readPart(text);
    return { data: D.normalize(text), part: own, regen: await build(own) };
  }

  // ---------------------------------------------------------------- the list
  const button = (label, data, fn, cls = 'btn-line', title = null) => el('button', { type: 'button', className: 'pc-btn btn-xs-cc ' + cls, dataset: data, onclick: fn, ...(title ? { 'aria-label': title } : {}) }, label);
  function valueRow(v, step) {
    const canBring = !view.b && v.back;
    return el('div', { className: 'pc-rdiff-value', dataset: { rdiffValue: v.path } },
      el('span', {}, v.label + ': ' + line(v) + (v.driven ? ' (' + t('restore.diff.driven') + ')' : '')),
      canBring ? button(t('restore.diff.bring'), { rdiffBring: v.ref }, () => bring(v.ref), 'btn-line', t('restore.diff.bring_title', { what: step ? v.label + ', ' + step : v.label })) : null);
  }
  function stepRow(s) {
    const here = s.id && P.featureById(part(), s.id);
    const name = here ? button(s.name, { rdiffSelect: s.id }, () => selectFeature(s.id)) : el('span', {}, s.name);
    name.className = 'pc-rdiff-name';
    const actions = [];
    if (!view.b && s.state === 'changed' && s.values.some((v) => v.back)) actions.push(button(t('restore.diff.bring_step'), { rdiffStepBring: s.id }, () => bring('step:' + s.id)));
    if (!view.b && s.state === 'removed') actions.push(button(t('restore.diff.put'), { rdiffPut: s.thenId }, () => bring('put:' + s.thenId)));
    return el('div', { className: 'pc-rdiff-step', dataset: { rdiffStep: s.name, rdiffState: s.state } },
      el('div', {}, name, s.moved && s.state === 'changed' ? el('span', { className: 'pc-note' }, ' · ' + t('restore.diff.also_moved')) : null),
      ...s.values.map((v) => valueRow(v, s.name)),
      s.more ? el('div', { className: 'pc-note' }, t('restore.diff.more_relations', { n: s.more })) : null,
      ...actions);
  }
  function fill() {
    const d = view.diff, q = view.query.trim().toLocaleLowerCase();
    const hit = (words) => !q || words.join(' ').toLocaleLowerCase().includes(q);
    const out = [];
    for (const state of STATES) {
      const steps = d.steps.filter((s) => s.state === state && hit([s.name, ...s.values.map((v) => v.label + ' ' + line(v))]));
      if (steps.length) out.push(el('h4', { className: 'pc-rdiff-group', dataset: { rdiffGroup: state } }, t('restore.diff.state.' + state) + ' (' + steps.length + ')'), ...steps.map(stepRow));
    }
    for (const [key, values] of groups(d)) {
      const vs = values.filter((v) => hit([v.label, line(v)]));
      if (vs.length) out.push(el('h4', { className: 'pc-rdiff-group', dataset: { rdiffGroup: key } }, t('restore.diff.group.' + key) + ' (' + vs.length + ')'), ...vs.map((v) => valueRow(v, null)));
    }
    view.list.replaceChildren(...out);
  }
  function node() {
    if (!view.box) {
      const search = el('input', { type: 'search', className: 'pc-input', 'aria-label': t('restore.diff.search'), placeholder: t('restore.diff.search'), dataset: { rdiffSearch: '' } });
      search.addEventListener('input', () => { view.query = search.value; fill(); });
      search.addEventListener('keydown', (e) => e.stopPropagation());
      view.list = el('div', { dataset: { rdiffList: '' } });
      view.head = el('p', { className: 'pc-note', dataset: { rdiffCounts: '' } });
      view.box = el('div', { dataset: { restoreDiff: '' } }, el('p', { className: 'pc-note', dataset: { rdiffWhen: '' } }, view.names.map((n, i) => n + (view.times[i] ? ' (' + view.times[i] + ')' : '')).join(' · ')), view.head, search, view.list,
        el('div', { className: 'pc-actions' }, button(t('restore.diff.csv'), { rdiffCsv: '' }, saveCsv), button(t('restore.diff.print'), { rdiffPrint: '' }, print)));
      view.head.textContent = D.isSame(view.diff) ? t('restore.diff.none') : counts(view.diff);
      fill();
    }
    return view.box;
  }

  // ---------------------------------------------------------------- the report
  function table() {
    const d = view.diff;
    const head = [t('restore.diff.col.state'), t('restore.diff.col.step'), t('restore.diff.col.what'), t('restore.diff.then'), t('restore.diff.now')];
    const two = view.b ? [view.names[0], view.names[1]] : null;
    if (two) { head[3] = two[0]; head[4] = two[1]; }
    const body = [];
    for (const s of d.steps) {
      if (s.state === 'same') continue;
      const st = t('restore.diff.state.' + s.state);
      if (!s.values.length) body.push([st, s.name, '', '', '']);
      for (const v of s.values) body.push([st, s.name, v.label, show(v.then, v.unit), show(v.now, v.unit)]);
      if (s.more) body.push([st, s.name, t('restore.diff.more_relations', { n: s.more }), '', '']);
    }
    for (const [key, values] of groups(d)) for (const v of values) body.push([t('restore.diff.group.' + key), '', v.label, show(v.then, v.unit), show(v.now, v.unit)]);
    return {
      title: t('restore.diff.report_h', { part: part().name || fileBase() }),
      points: view.names.map((n, i) => [n, view.times[i] || '']),
      counts: D.isSame(d) ? t('restore.diff.none') : counts(d),
      head, body, shape: ST.compare.shapeRows(),
    };
  }
  function saveCsv() {
    const r = table();
    const q = (v) => { const s = String(v), f = /^[=+\-@\t\r]/.test(s) && !/^-?(\d+([.,]\d+)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? "'" + s : s; return f !== s || /[",\r\n]/.test(s) ? '"' + f.replace(/"/g, '""') + '"' : s; };
    const rows = [[r.title], ...r.points, [r.counts], [], r.head, ...r.body, [], ...r.shape];
    download('﻿' + rows.map((row) => row.map(q).join(',')).join('\r\n') + '\r\n', fileBase() + '-differences.csv', 'text/csv');
  }
  function print() {
    const r = table();
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const tbl = (head, body) => '<table><thead><tr>' + head.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + body.map((row) => '<tr>' + row.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    const html = '<!doctype html><meta charset="utf-8"><title>' + esc(r.title) + '</title><style>body{font:12px/1.4 sans-serif;color:#000;background:#fff}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #888;padding:3px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}</style>'
      + '<h1>' + esc(r.title) + '</h1><p>' + r.points.map(([n, w]) => esc(n + (w ? ' — ' + w : ''))).join('<br>') + '</p><p>' + esc(r.counts) + '</p>' + tbl(r.head, r.body) + (r.shape.length ? tbl(r.shape[0], r.shape.slice(1)) : '');
    document.querySelector('iframe[data-rdiff-page]')?.remove();
    const frame = el('iframe', { 'aria-hidden': 'true', tabIndex: -1, style: 'position:fixed;width:0;height:0;border:0', dataset: { rdiffPage: '' } });
    frame.addEventListener('load', () => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { console.warn(e); } });
    frame.srcdoc = html;
    document.body.append(frame);
  }

  // ---------------------------------------------------------------- compare
  async function run(a, b, query = '') {
    let then, other, base = null, now;
    try {
      then = await side(a);
      if (b) { base = await side(b); now = base.data; } else now = D.dataOf(part());
    } catch (e) { status(t('restore.pc.err.failed', { error: String(e?.message || e) }), true); return false; }
    const v = { a, b, then: then.data, now, diff: D.diffParts(then.data, now), query, box: null,
      names: [a.name, b ? b.name : t('restore.diff.now')], times: [stamp(a.at), b ? stamp(b.at) : stamp(Date.now())] };
    view = v;
    return ST.compare.compareWith({
      title: b ? t('restore.diff.title_two', { a: a.name, b: b.name }) : t('restore.diff.title_now', { name: a.name }),
      cols: [b ? b.name : t('restore.diff.now'), a.name], densities: [(b ? base.part : part()).material?.density, then.part.material?.density],
      other: then, base, node: () => node(), onClose: () => { if (view === v) view = null; },
      stale: () => setTimeout(() => { if (view === v && !working) run(v.a, v.b, v.query); }, 0),
    });
  }
  const pointOf = (id) => RP.readData(part()).list.find((p) => p.id === id);
  async function compareNow(id) { const p = pointOf(id); return p ? run(p, null) : false; }
  async function compareTwo(x, y) {
    const two = [pointOf(x), pointOf(y)];
    if (two.some((p) => !p)) return false;
    two.sort((p, q) => p.at - q.at);
    return run(two[0], two[1]);
  }

  // ---------------------------------------------------------------- bring back
  async function bring(ref) {
    if (!view || view.b || working) return false;
    working = true;
    const { a, then, query } = view;
    try {
      await built?.();
      const was = RP.snapshotText(part());
      const planned = await D.tryPlan(part(), then, ref, { build, before: ST.regen });
      if (RP.snapshotText(part()) !== was) throw new D.Refusal('restore.diff.err.gone');
      const label = D.undoName(planned, ref);
      hist.push(part(), label);
      RP.putBack(part(), P.toJSON(planned.part));
      ST.dirty = true; ST.sel = null; ST.pick = null; ST.multi = [];
      ST.view.setHighlight(null);
      rebuild(); renderAll();
      await built?.();
      await run(a, null, query);
      status(t('restore.diff.done', { what: label }), true);
      return true;
    } catch (e) {
      status(e instanceof D.Refusal ? e.message : t('restore.pc.err.failed', { error: String(e?.message || e) }), true);
      return false;
    } finally { working = false; }
  }

  return { compareNow, compareTwo, bring };
}
