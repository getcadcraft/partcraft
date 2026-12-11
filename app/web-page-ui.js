/* SPDX-License-Identifier: Apache-2.0 */
/**
 * web-page-ui.js — the "Save as a web page" dialog of the Configurations block (0.14 MW.157): pick the sliders (or the
 * configurations), see how many parts and about how big a file, build them one at a time, download one HTML file. DOM through
 * ui-util el(); the work is web-page.js.
 *
 *   openWebPage({ ask, status, download, commit, part(), mesh(), built(), buildPart(part) → regen, fileBase() })
 */
import { el } from './ui-util.js';
import * as WP from './web-page.js';
import { cleanWebPage } from './web-page-keep.js';
import { literal, formatNumber } from './expr.js';
import { t } from './i18n.js';

const sizeText = (bytes) => t('webpage.ui.mb', { mb: (bytes / 1048576).toFixed(1) });

/** A module's text, from the build this page is running (the way the Illustrate viewer file is packed). */
async function load(b) {
  const text = async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); return r.text(); };
  const three = import.meta.resolve('three');
  if (b.licence) return text(new URL('./LICENSE', three).href).catch(() => '');
  if (b.own) return text(new URL('./' + b.own, import.meta.url).href);
  return text(b.file ? new URL('./' + b.file, three).href : import.meta.resolve(b.spec));
}

/** A first range for a parameter: half to one and a half times its value. */
function suggest(v) {
  const own = literal(v.expr);
  if (!own) return { min: 0, max: 10, steps: 5 };
  const a = own * 0.5, b = own * 1.5;
  return { min: Number(Math.min(a, b).toFixed(4)), max: Number(Math.max(a, b).toFixed(4)), steps: 5 };
}

export async function openWebPage(h) {
  const part = h.part();
  const params = WP.drivingParams(part);
  if (!params.length) { h.status(t('webpage.ui.need'), true); return; }
  const kept = part.webPage || null;
  const rows = part.configs?.rows || [];

  const radio = (value, label, disabled) => {
    const i = el('input', { type: 'radio', name: 'pc-webpage-mode', value, disabled, dataset: { webMode: value } });
    return { i, label: el('label', { className: 'pc-check' }, i, ' ' + label) };
  };
  const asSliders = radio('sliders', t('webpage.ui.mode_sliders'), false), asConfigs = radio('configs', t('webpage.ui.mode_configs'), !rows.length);
  (kept?.mode === 'configs' && rows.length ? asConfigs : asSliders).i.checked = true;

  const keptPicks = (kept?.picks || []).filter((p) => params.some((v) => v.name === p.name));
  const lines = Array.from({ length: Math.min(WP.WEB_AXES, params.length) }, (_, n) => {
    const had = keptPicks[n] || null;
    const sel = el('select', { className: 'pc-select', dataset: { webParam: String(n) } },
      el('option', { value: '' }, t('webpage.ui.param_none')), ...params.map((v) => el('option', { value: v.name }, `${v.name} (${v.expr})`)));
    sel.value = had ? had.name : (n === 0 && !keptPicks.length ? params[0].name : '');
    const num = (key, label) => el('input', { type: 'number', className: 'pc-input', step: 'any', 'aria-label': label, dataset: { ['web' + key]: String(n) } });
    const min = num('Min', t('webpage.ui.min')), max = num('Max', t('webpage.ui.max')), steps = num('Steps', t('webpage.ui.steps'));
    steps.min = String(WP.WEB_STEPS[0]); steps.max = String(WP.WEB_STEPS[1]); steps.step = '1';
    const fill = (r) => { min.value = r ? formatNumber(r.min) : ''; max.value = r ? formatNumber(r.max) : ''; steps.value = r ? String(r.steps) : ''; for (const i of [min, max, steps]) i.disabled = !r; };
    fill(had || (sel.value ? suggest(params.find((v) => v.name === sel.value)) : null));
    sel.addEventListener('change', () => { fill(sel.value ? (keptPicks.find((p) => p.name === sel.value) || suggest(params.find((v) => v.name === sel.value))) : null); });
    const field = (label, input) => el('label', { className: 'pc-field' }, el('span', { className: 'pc-muted' }, label), input);
    return {
      sel, min, max, steps,
      row: el('div', { className: 'pc-web-row' },
        field(t('webpage.ui.param', { n: n + 1 }), sel), field(t('webpage.ui.min'), min), field(t('webpage.ui.max'), max), field(t('webpage.ui.steps'), steps)),
    };
  });
  const checks = rows.map((r) => {
    const i = el('input', { type: 'checkbox', checked: !kept?.configs || kept.configs.includes(r.name), dataset: { webConfig: r.name } });
    return { i, name: r.name, label: el('label', { className: 'pc-check' }, i, ' ' + r.name) };
  });
  const sliderBox = el('div', { dataset: { webSliders: '' } }, ...lines.map((l) => l.row));
  const configBox = el('div', { className: 'pc-checks', dataset: { webConfigs: '' } }, ...checks.map((c) => c.label));
  const info = el('p', { 'aria-live': 'polite', dataset: { webInfo: '' } });
  const warn = el('p', { className: 'pc-perr', dataset: { webWarn: '' } });
  const body = el('div', { className: 'pc-form', dataset: { webPage: '' } },
    el('p', { className: 'pc-muted' }, t('webpage.ui.intro')),
    el('p', { className: 'pc-props-sub' }, t('webpage.ui.mode')), el('div', { className: 'pc-checks' }, asSliders.label, asConfigs.label),
    sliderBox, configBox, info, warn);

  const mesh = h.mesh();
  const picks = () => lines.filter((l) => l.sel.value).map((l) => ({ name: l.sel.value, min: l.min.value === '' ? NaN : Number(l.min.value), max: l.max.value === '' ? NaN : Number(l.max.value), steps: Number(l.steps.value) }));
  const names = () => checks.filter((c) => c.i.checked).map((c) => c.name);
  const planNow = () => (asConfigs.i.checked ? WP.planConfigs(h.part(), names()) : WP.planGrid(h.part(), picks()));

  const answer = h.ask({ title: t('webpage.ui.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['make', t('webpage.ui.make'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  const make = body.closest('dialog').querySelector('button[data-key="make"]');
  let plan = null;
  const update = () => {
    sliderBox.hidden = asConfigs.i.checked; configBox.hidden = !asConfigs.i.checked;
    plan = planNow();
    make.disabled = plan.errors.length > 0;
    const bytes = plan.errors.length ? 0 : WP.estimate(plan, mesh);
    info.textContent = plan.errors.length ? '' : t('webpage.ui.count', { n: plan.combos.length, size: sizeText(bytes) });
    warn.textContent = plan.errors.length ? plan.errors.join(' ') : bytes > WP.WEB_WARN_BYTES ? t('webpage.ui.big') : '';
  };
  body.addEventListener('input', update);
  body.addEventListener('change', update);
  body.addEventListener('keydown', (e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
  update();
  if (await answer !== 'make') return;
  plan = planNow();
  if (plan.errors.length) { h.status(plan.errors.join(' '), true); return; }

  // the choices are kept with the part (one undo step), only when they changed
  const choice = cleanWebPage({ mode: plan.mode, picks: picks(), configs: rows.length ? names() : [] });
  if (choice && JSON.stringify(choice) !== JSON.stringify(h.part().webPage || null)) {
    h.commit(t('webpage.undo'), () => { h.part().webPage = choice; });
    await h.built();
  }

  const line = el('p', { 'aria-live': 'polite', dataset: { webProgress: '' } });
  let finished = false, cancelled = false;
  h.ask({ title: t('webpage.ui.making_title'), body: line, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] }).then(() => { if (!finished) cancelled = true; });
  const close = () => { finished = true; line.closest('dialog')?.close(); };
  let res;
  try {
    res = await WP.buildPage(h.part(), plan, {
      build: (p) => h.buildPart(p), load, now: new Date(), lang: document.documentElement.lang || 'en', cancelled: () => cancelled,
      progress: (done, total, name) => {
        const s = t('webpage.ui.building_one', { done: done + 1, total, name });
        line.textContent = s; h.status(s, true);
        return new Promise((r) => setTimeout(r, 0));
      },
    });
  } catch (e) { close(); h.status(t('webpage.ui.failed', { error: e.message }), true); return; }
  close();
  if (res.cancelled) { h.status(t('webpage.ui.cancelled'), true); return; }
  if (!res.html) { h.status(t('webpage.ui.none', { error: [...new Set(res.failed.map((f) => f.why))].slice(0, 3).join(' ') }), true); return; }
  const file = `${h.fileBase()}.html`;   // i18n-ignore: a file name
  h.download(res.html, file, 'text/html');
  h.status(t('webpage.ui.done', { file, n: res.built, size: sizeText(res.bytes) }) + (res.failed.length ? t('webpage.ui.not_built', { n: res.failed.length }) : ''), true);
}
