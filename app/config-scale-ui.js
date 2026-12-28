/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-scale-ui.js — the "Add scaled size" dialog of the Configurations block (0.14 MW.378): choose the configuration to start from,
 * then a factor (several add several sizes) or one parameter and its target value, a rounding step and a name pattern; a preview
 * table shows each new size (changed values bold, a refused size struck with the reason) before anything is added. DOM through
 * ui-util el(); the work is config-scale.js.
 *
 *   openScaledSize({ part(), marks(), ask, status, fmt, readValue(name, text) → number | null, add(sizes, base) })
 *     add(sizes, base)  puts the accepted sizes into the part as one undo step
 */
import { el } from './ui-util.js';
import * as CS from './config-scale.js';
import { rowFromCurrent } from './configs.js';
import { paramSources, sourceText, sourceTitle } from './params-uses.js';   // 0.16 MW.1568
import { t } from './i18n.js';
import { listParts, says } from './decimal-comma.js';   // MW.1746
import { orderedVars } from './params-groups.js';

const STEPS = ['0', '0.1', '0.5', '1'];

export async function openScaledSize(h) {
  const part = h.part(), marks = h.marks();
  const rows = part.configs?.rows || [];
  // the configurations, and the values the part has now unless one of them is the shown one (named after the part)
  const bases = [...rows, ...(rows.some((r) => r.name === part.configs?.active) ? [] : [rowFromCurrent(part.params, part.name || t('configs.current'), part.features)])];
  const driving = orderedVars(part).filter((v) => marks.get(v.name)?.mark !== 'formula');
  const scalable = [...marks].filter(([, m]) => m.mark === 'scales').map(([n]) => n);
  if (!bases.length || !driving.length) { h.status(t('configs.need_params'), true); return; }
  if (!scalable.length) { h.status(t('mw378.err.nothing_scales'), true); return; }

  const baseSel = el('select', { className: 'pc-select', 'aria-label': t('mw378.base'), dataset: { scaledBase: '' } }, ...bases.map((r, i) => el('option', { value: String(i) }, r.name)));
  const active = bases.findIndex((r) => r.name === part.configs?.active);
  baseSel.value = String(active >= 0 ? active : bases.length - 1);
  const modeSel = el('select', { className: 'pc-select', 'aria-label': t('mw378.mode'), dataset: { scaledMode: '' } },
    el('option', { value: 'factor' }, t('mw378.mode.factor')), el('option', { value: 'target' }, t('mw378.mode.target')));
  const input = (key, ph, label, value = '') => el('input', { type: 'text', className: 'pc-input', value, placeholder: ph, 'aria-label': label, spellcheck: false, dataset: { [key]: '' } });
  const factorsLabel = says(t('mw378.factors'));
  const factors = input('scaledFactors', '0.5 0.75 1.5 2', factorsLabel, '0.5 1.5 2');
  const paramSel = el('select', { className: 'pc-select', 'aria-label': t('mw378.param'), dataset: { scaledParam: '' } }, ...scalable.map((n) => el('option', { value: n }, n)));
  const target = input('scaledTarget', '', t('mw378.target'));
  target.dataset.comma = '';
  const stepSel = el('select', { className: 'pc-select', 'aria-label': t('mw378.round'), dataset: { scaledStep: '' } },
    ...STEPS.map((s) => el('option', { value: s }, s === '0' ? t('mw378.round.none') : s)), el('option', { value: 'typed' }, t('mw378.round.typed')));
  const stepTyped = input('scaledStepTyped', '', t('mw378.round_typed'));
  stepTyped.dataset.comma = '';
  const pattern = input('scaledPattern', CS.DEFAULT_PATTERN, t('mw378.pattern'), CS.DEFAULT_PATTERN);
  const out = el('div', { className: 'pc-scaled-preview', role: 'status', 'aria-live': 'polite', dataset: { scaledPreview: '' } });
  const factorRow = el('label', { className: 'pc-field' }, factorsLabel, ' ', factors);
  const targetRow = el('span', { className: 'pc-field', hidden: true }, paramSel, ' = ', target);

  let plan = null;
  const problem = (key, arg) => t(key, { n: arg, value: arg });
  function refresh() {
    const base = bases[Number(baseSel.value)] || bases[0];
    const byTarget = modeSel.value === 'target';
    factorRow.hidden = byTarget; targetRow.hidden = !byTarget; stepTyped.hidden = stepSel.value !== 'typed';
    out.replaceChildren(); plan = null;
    const say = (text) => out.append(el('p', { className: 'pc-muted', dataset: { scaledNote: '' } }, text));
    let list;
    if (byTarget) {
      const text = target.value.trim();
      if (!text) { say(t('mw378.need_target')); return; }
      const n = h.readValue(paramSel.value, text);
      if (n === null) { say(t('ui.params.need_number')); return; }
      const f = CS.factorForTarget(CS.baseValues(part.params, base), paramSel.value, n);
      if (!f.ok) { say(problem(f.error, f.arg)); return; }
      list = [f.factor];
    } else {
      const f = CS.parseFactors(listParts(factors.value).join(' '));
      if (!f.ok) { say(problem(f.error, f.arg)); return; }
      list = f.factors;
    }
    const stepText = stepSel.value === 'typed' ? stepTyped.value.trim() : stepSel.value;
    const step = stepText === '' ? 0 : Number(stepText.replace(',', '.'));
    if (!Number.isFinite(step) || step < 0) { say(t('mw378.err.step')); return; }
    plan = CS.planScaled({ params: part.params, features: part.features, rules: part.rules || null, cfg: part.configs || null, base, factors: list, step, pattern: pattern.value, marks });
    plan.base = base;
    const start = CS.baseValues(part.params, base);
    const names = Object.keys(start);
    const sources = paramSources(part);
    const head = el('tr', {}, el('th', {}, t('ui.params.col.name')), el('th', {}, base.name), ...plan.sizes.map((s) => el('th', { className: s.refused ? 'is-refused' : '', dataset: { scaledSize: s.name, scaledFactor: String(s.factor), scaledRefused: s.refused ? '1' : '' } }, s.refused ? el('s', {}, s.name) : s.name)));
    const body = names.map((n) => el('tr', {}, el('th', { scope: 'row', title: sourceTitle(sources.get(n)), dataset: { scaledParamName: n } }, n, el('small', { className: 'pc-cfgsrc' }, sourceText(sources.get(n)))), el('td', {}, h.fmt(start[n])), ...plan.sizes.map((s) => {
      const changed = s.changed.includes(n), c = el('td', { dataset: { scaledCell: n, scaledChanged: changed ? '1' : '' } }, changed ? el('strong', {}, h.fmt(s.values[n])) : h.fmt(s.values[n]));
      if (s.refused) c.classList.add('is-refused');
      return c;
    })));
    const why = plan.sizes.filter((s) => s.refused).map((s) => el('li', { dataset: { scaledWhy: s.name } }, t('mw378.refused', { name: s.name, why: s.refused })));
    out.append(el('table', { className: 'pc-ptable', dataset: { scaledTable: '' } }, el('thead', {}, head), el('tbody', {}, ...body)), ...(why.length ? [el('ul', { className: 'pc-perr' }, ...why)] : []),
      el('p', { className: 'pc-muted' }, t('mw378.note')));
  }
  for (const c of [baseSel, modeSel, factors, paramSel, target, stepSel, stepTyped, pattern]) { c.addEventListener('input', refresh); c.addEventListener('change', refresh); }
  const body = el('div', { className: 'pc-form', dataset: { scaledForm: '' } },
    el('p', { className: 'pc-muted' }, t('mw378.intro')),
    el('label', { className: 'pc-field' }, t('mw378.base'), ' ', baseSel), el('label', { className: 'pc-field' }, t('mw378.mode'), ' ', modeSel),
    factorRow, targetRow,
    el('label', { className: 'pc-field' }, t('mw378.round'), ' ', stepSel, ' ', stepTyped), el('label', { className: 'pc-field' }, t('mw378.pattern'), ' ', pattern), out);
  stepTyped.hidden = true;
  refresh();
  const key = await h.ask({ title: t('mw378.title'), body, buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['add', t('mw378.add'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'add') return;
  if (!plan) { h.status(t('mw378.err.nothing'), true); return; }
  h.add(plan.sizes, plan.base);
}
