/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sim-report.js — the report of a solved Simulation study, and the comparison page of kept results (DOM-free; no plots are
 * drawn here: the page takes pictures as data URLs, sim-report-ui.js makes them).
 *
 *   snapshotOf(study, env)                 what a result was solved for (kept beside the result, never in the file)
 *   studyChanged(solved, study, env)       the study or environment is not what the result was solved for
 *   keyNumbers(result) → [{id, n?, v, unit}]
 *   reportData({study, env, result, solved, partName, date, warnings, stale, coarse, material}) → plain data
 *       study = the study as solved (solved.study), env likewise
 *   reportHtml(data, {pictures: [{src, caption}]}) → one self-contained HTML text (no script, no outside link)
 *   comparisonHtml({partName, date, tables, pictures}) → the same kind of page for the compared results
 */
import { describe, materialOf } from './sim.js';
import { HEAT_LABEL } from './sim-thermal.js';
import { describeOpening, openingName, fluidOf } from './flow-study.js';
import { itemName, meshWords, sig, fmt } from './sim-ui.js';
import './sim-thermal-ui.js';   // registers the heat item kind that itemName() words
import { t, locale, isRtl } from './i18n.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const copy = (x) => (x === null || x === undefined ? x : JSON.parse(JSON.stringify(x)));
const stable = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((n) => [n, v[n]])) : v));

/** The study without its counter for new ids: adding and deleting an item leaves it where it was. */
const bare = (study) => { if (!study) return null; const s = copy(study); delete s.seq; if (s.flow) delete s.flow.seq; return s; };
export const snapshotOf = (study, env) => ({ study: copy(study), env: copy(env) || null });
export function studyChanged(solved, study, env) {
  if (!solved) return true;
  return stable(bare(solved.study)) !== stable(bare(study)) || stable(solved.env || null) !== stable(env || null);
}

const mag = (v) => (Array.isArray(v) ? Math.hypot(...v) : null);

/** The numbers a person reads off a result, by kind: the report's table and what Keep stores. */
export function keyNumbers(r) {
  const out = [], s = r.summary || {};
  const add = (id, v, unit = '', n) => { if (isNum(v)) out.push({ id, ...(n ? { n } : {}), v, unit }); };
  if (r.kind === 'static') {
    add('maxVm', r.maxVm?.value, 'MPa'); add('maxDisp', r.maxDisp?.value, 'mm'); add('minSafety', r.minSafety);
    add('loadTotal', mag(r.loadTotal), 'N'); add('reaction', mag(r.reaction), 'N'); add('errorPct', r.errorPct, '%');
  } else if (r.kind === 'modal') (r.freqs || []).forEach((f, i) => add('freq', f, 'Hz', i + 1));
  else if (r.kind === 'buckling') { (r.factors || []).forEach((f, i) => add('factor', f, '×', i + 1)); add('loadTotal', mag(r.loadTotal), 'N'); }
  else if (r.kind === 'thermal') { add('minT', r.minT?.value, '°C'); add('maxT', r.maxT?.value, '°C'); add('maxFlux', r.maxFlux, 'W/m²'); add('heatIn', r.balance?.inflow, 'W'); add('heatOut', r.balance?.outflow, 'W'); }
  else if (r.kind === 'flow') {
    if (r.type === 'external') { add('drag', r.ext?.drag, 'N'); add('cd', r.ext?.cd); add('lift', r.ext?.lift, 'N'); add('cl', r.ext?.cl); }
    add('dp', r.dp, 'Pa'); add('re', r.Re); add('vmax', r.vmax, 'm/s'); add('pmin', r.pmin, 'Pa'); add('pmax', r.pmax, 'Pa'); add('cells', r.mesh?.fluid);
  }
  add('mass', isNum(s.mass) ? s.mass * 1000 : null, 'g'); add('elements', s.elements);
  return out;
}

/** The words of a key number ('freq' and 'factor' carry their mode). */
export const numberName = (x) => (x.n ? t('study.report.num.' + x.id, { n: x.n }) : t('study.report.num.' + x.id));
// a count stays exact; everything else has the panel's four figures
export const numberText = (v, unit) => (isNum(v) ? (!unit && Number.isInteger(v) && Math.abs(v) >= 1000 ? v.toLocaleString('en-US') : sig(v)) + (unit ? ' ' + unit : '') : '–');

export const kindName = (kind) => t('study.report.kind.' + (['static', 'modal', 'buckling', 'thermal', 'flow', 'nonlinear', 'contact'].includes(kind) ? kind : 'static'));

/** Supports, loads and heat or flow conditions of a study, in words → [{head, lines}] (empty groups left out). */
export function conditions(study) {
  const out = [], group = (key, lines) => { if (lines.length) out.push({ key, head: t('study.report.' + key), lines }); };
  if (study.kind === 'flow') {
    const fl = study.flow || {};
    if (fl.type === 'external') group('stream', [t('study.report.stream_words', { v: sig(fl.ext?.speed), dir: (fl.ext?.dir || []).map((c) => fmt(c)).join(', ') })]);
    else group('openings', (fl.openings || []).map((o) => `${openingName(o)}: ${describeOpening(o)}`));
    return out;
  }
  const thermalOnly = study.kind === 'thermal';
  const list = (kind, items) => (items || []).map((it) => `${itemName(kind, it)}: ${describe(it)}`);
  const tl = study.kind === 'static' || study.kind === 'buckling' ? study.thermalLoad : null;
  const temps = tl && tl.mode === 'uniform' ? [t('study.report.temp_uniform', { dT: sig(tl.dT) })] : tl && (tl.mode === 'field' || tl.mode === 'transient') ? [t(tl.mode === 'field' ? 'study.report.temp_field' : 'study.report.temp_transient', { T: tl.Tref === null ? t('study.report.temp_env') : sig(tl.Tref) + ' °C' })] : [];
  if (!thermalOnly) { group('supports', list('constraints', study.constraints)); group('loads', [...list('loads', study.loads), ...temps]); }
  if (thermalOnly || (tl && (tl.mode === 'field' || tl.mode === 'transient'))) group('heat', (study.heat || []).filter((h) => HEAT_LABEL[h.type]).map((h) => `${itemName('heat', h)}: ${describe(h)}`));
  if ((study.contacts || []).length) group('contacts', [t('study.report.contacts_words', { n: study.contacts.length })]);
  if ((study.bolts || []).length) group('bolts', (study.bolts || []).map((b) => describe(b)));
  return out;
}

function materialRows(r, study) {
  if (r.kind === 'flow') {
    const f = r.fluid || fluidOf(study.flow?.fluid);
    return f ? [[t('study.report.fluid'), f.name || ''], [t('study.report.density'), numberText(f.density, 'kg/m³')], [t('study.report.viscosity'), numberText(f.viscosity, 'Pa·s')]] : [];
  }
  const m = r.material && r.material.name ? r.material : materialOf(study.material);
  if (!m) return [];
  const rows = [[t('study.report.material'), m.name || '']];
  if (isNum(m.E)) rows.push([t('study.report.youngs'), numberText(m.E / 1000, 'GPa')]);
  if (isNum(m.nu)) rows.push([t('study.report.poisson'), String(m.nu)]);
  if (isNum(m.density)) rows.push([t('study.report.density'), numberText(m.density, 'kg/m³')]);
  if (isNum(m.yield)) rows.push([t('study.report.yield'), numberText(m.yield, 'MPa')]);
  if (r.kind === 'thermal' || study.thermalLoad) {
    if (isNum(m.k)) rows.push([t('study.report.conductivity'), numberText(m.k, 'W/(m·K)')]);
    if (isNum(m.cp)) rows.push([t('study.report.heat_capacity'), numberText(m.cp, 'J/(kg·K)')]);
  }
  return rows;
}

function meshRows(r) {
  const s = r.summary;
  if (r.kind === 'flow') return [[t('study.report.mesh'), t('study.report.mesh_flow', { n: (r.mesh?.fluid ?? 0).toLocaleString('en-US'), h: fmt(r.mesh?.h) })]];
  if (!s) return [];
  const rows = [[t('study.report.mesh'), meshWords(s)], [t('study.report.unknowns'), (s.dofs ?? 0).toLocaleString('en-US')]];
  if (s.hexQuality) rows.push([t('study.report.quality'), t('study.report.quality_hex', { sj: fmt(s.hexQuality.minScaledJacobian, 2), lo: fmt(s.hexQuality.minAngle, 1), hi: fmt(s.hexQuality.maxAngle, 1) })]);
  if (s.quality) rows.push([t('study.report.quality'), t('study.report.quality_tet', { lo: fmt(s.quality.minDihedral, 1), hi: fmt(s.quality.maxDihedral, 1), aspect: fmt(s.quality.maxAspect, 2) })]);
  if (isNum(s.mass)) rows.push([t('study.report.mass'), numberText(s.mass * 1000, 'g')]);
  return rows;
}

/** Reactions of each support group (and their sum) against the applied load, for a static result. */
function reactionTable(r, study) {
  if (r.kind !== 'static' || !r.reaction) return null;
  const size = mag(r.loadTotal) || mag(r.reaction) || 0;
  const vec = (v) => v.map((x) => sig(Math.abs(x) < 1e-6 * size ? 0 : x));   // below a millionth of the load: solver round-off
  const rows = (r.groupReactions || []).map((g, i) => { const c = (study.constraints || [])[i]; return { name: c ? itemName('constraints', c) : String(i + 1), v: vec(g) }; });
  return { rows, total: vec(r.reaction), load: vec(r.loadTotal || [0, 0, 0]), totalMag: mag(r.reaction), loadMag: mag(r.loadTotal) };
}

/** The key numbers of a result as the report words them (mesh size and mass are said with the mesh). */
const numberRows = (r) => keyNumbers(r).filter((x) => x.id !== 'mass' && x.id !== 'elements' && x.id !== 'cells').map((x) => ({ name: numberName(x), text: numberText(x.v, x.unit), id: x.id + (x.n || '') }));
/** MW.1799: one load case of the report: its loads, its peaks and its reactions (or that it is not solved). */
function caseData(c) {
  return { name: c.name, stale: !!c.stale, solved: !!c.result, lines: conditions(c.study).filter((g) => g.key === 'loads').flatMap((g) => g.lines),
    numbers: c.result ? numberRows(c.result) : [], reactions: c.result ? reactionTable(c.result, c.study) : null, errorPct: c.result && isNum(c.result.errorPct) ? c.result.errorPct : null };
}
/** MW.1799: the worst value any one load case gives, and which case. */
function worstRows(w) {
  if (!w) return null;
  return [['maxVm', w.maxVm.value, 'MPa', w.maxVm.case], ['maxDisp', w.maxDisp.value, 'mm', w.maxDisp.case], ['minSafety', w.minSafety, '', w.safetyCase]]
    .map(([id, v, unit, from]) => ({ id, name: numberName({ id }), text: numberText(v, unit), from }));
}

export function reportData({ study, env, result, partName, date, title, warnings = [], stale = false, coarse = false, cases = null, worst = null }) {
  const r = result;
  const w = [];
  if (coarse) w.push(t('study.report.warn_coarse'));
  w.push(...warnings.map(String));
  return {
    title: String(title || t('study.report.title', { kind: kindName(study.kind) })), part: String(partName || ''), date: String(date || ''),
    kind: r.kind, studyKind: study.kind, stale: !!stale, warnings: [...new Set(w)],
    environment: env ? t('study.report.env_words', { g: sig(env.g), p: sig(env.pressure), T: sig(env.temperature) }) : null,
    material: materialRows(r, study), mesh: meshRows(r),
    // with load cases the loads, numbers and reactions belong to a case each
    conditions: cases ? conditions(study).filter((g) => g.key !== 'loads') : conditions(study),
    numbers: cases ? [] : numberRows(r),
    reactions: cases ? null : reactionTable(r, study),
    errorPct: !cases && isNum(r.errorPct) ? r.errorPct : null,
    ...(cases ? { cases: cases.map(caseData), worst: worstRows(worst) } : {}),
  };
}

// ---------------------------------------------------------------- the pages

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const e = escapeHtml;
const PIC = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

const CSS = `
:root{color-scheme:light}
@page{margin:12mm}
*{box-sizing:border-box}
body{margin:0;padding:12px;background:#fff;color:#111;font:10pt/1.35 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.page{max-width:186mm;margin:0 auto}
h1{font-size:16pt;margin:0 0 1mm;overflow-wrap:anywhere}
h2{font-size:11pt;margin:4mm 0 1.5mm;border-bottom:1px solid #111;break-after:avoid}
p{margin:1mm 0}
.sub{color:#444}
.alert{border:2px solid #111;padding:1.5mm 2mm;margin:2mm 0;font-weight:600;break-inside:avoid}
.alert ul{margin:0;padding-inline-start:5mm}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.5mm 4mm;margin:1mm 0}
dt{font-weight:600}dd{margin:0;overflow-wrap:anywhere}
ul{margin:1mm 0;padding-inline-start:5mm}
table{width:100%;border-collapse:collapse;font-size:9pt;margin:1mm 0}
th,td{border:1px solid #999;padding:.8mm 1.2mm;text-align:start;vertical-align:top;overflow-wrap:anywhere}
th{background:#eee;font-weight:600}
thead{display:table-header-group}
tr{break-inside:avoid}
.r{text-align:end;font-variant-numeric:tabular-nums}
.pics{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin:2mm 0}
figure{margin:0;text-align:center;break-inside:avoid;page-break-inside:avoid;min-width:0}
figure img{max-width:100%;max-height:110mm;object-fit:contain;border:1px solid #bbb}
figcaption{font-size:8.5pt;color:#444}
.wide{overflow-x:auto}
.bar{display:flex;gap:4mm;align-items:center;justify-content:center;margin:0 0 4mm}
.bar button,.bar a{font:inherit;padding:1.5mm 4mm;border:1px solid #111;border-radius:2px;background:#fff;color:#111;text-decoration:none;cursor:pointer}
@media print{.bar{display:none}body{padding:0}.wide{overflow:visible}}
`;

const figures = (pictures) => {
  const ok = pictures.filter((p) => p && PIC.test(p.src));
  return ok.length ? '<div class="pics" data-r="pictures">' + ok.map((p) => `<figure><img alt="${e(p.caption)}" src="${p.src}"><figcaption>${e(p.caption)}</figcaption></figure>`).join('') + '</div>' : '';
};
const shell = (title, body) => {
  const lang = locale();
  return `<!doctype html>\n<html lang="${e(lang)}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><style>${CSS}</style></head><body><main class="page">${body}</main></body></html>\n`;
};
const dl = (rows, id) => (rows.length ? `<dl data-r="${id}">` + rows.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('') + '</dl>' : '');

export function reportHtml(data, { pictures = [] } = {}) {
  const o = [`<h1 data-r="part">${e(data.part)}</h1><p class="sub" data-r="head">${e(data.title)} · ${e(data.date)}</p>`];
  if (data.stale) o.push(`<div class="alert" data-r="stale">${e(t('study.report.stale'))}</div>`);
  if (data.warnings.length) o.push(`<div class="alert" data-r="warnings"><ul>${data.warnings.map((w) => `<li>${e(w)}</li>`).join('')}</ul></div>`);
  o.push(`<p class="sub" data-r="units">${e(t(data.kind === 'flow' ? 'study.report.units_flow' : 'study.report.units'))}</p>`);
  if (data.material.length) o.push(`<h2>${e(t(data.kind === 'flow' ? 'study.report.fluid' : 'study.report.material'))}</h2>` + dl(data.material, 'material'));
  if (data.mesh.length) o.push(`<h2>${e(t('study.report.mesh'))}</h2>` + dl(data.mesh, 'mesh'));
  for (const g of data.conditions) o.push(`<h2>${e(g.head)}</h2><ul data-r="${e(g.key)}">${g.lines.map((l) => `<li>${e(l)}</li>`).join('')}</ul>`);
  if (data.environment) o.push(`<p data-r="environment">${e(data.environment)}</p>`);
  const table = (numbers) => `<table data-r="numbers"><tbody>${numbers.map((n) => `<tr data-num="${e(n.id)}"><th scope="row">${e(n.name)}</th><td class="r">${e(n.text)}</td></tr>`).join('')}</tbody></table>`;
  const reactions = (rx, errorPct) => {
    if (rx) {
      const row = (name, v, id) => `<tr data-row="${id}"><th scope="row">${e(name)}</th>${v.map((x) => `<td class="r">${e(x)}</td>`).join('')}</tr>`;
      o.push(`<h2>${e(t('study.report.reactions'))}</h2><table data-r="reactions"><thead><tr><th></th><th class="r">X (N)</th><th class="r">Y (N)</th><th class="r">Z (N)</th></tr></thead><tbody>`
        + rx.rows.map((r) => row(r.name, r.v, 'group')).join('') + row(t('study.report.reaction_sum'), rx.total, 'total') + row(t('study.report.load_total'), rx.load, 'load') + '</tbody></table>');
    }
    if (errorPct !== null) o.push(`<p data-r="error">${e(t('study.report.error', { v: sig(errorPct) }))}</p>`);
  };
  if (data.cases) {
    o.push(`<h2>${e(t('study.report.cases'))}</h2>`);
    for (const c of data.cases) {
      o.push(`<section data-r="case" data-case="${e(c.name)}"><h2>${e(t('study.report.case_head', { name: c.name }))}</h2><ul data-r="loads">${c.lines.map((l) => `<li>${e(l)}</li>`).join('')}</ul>`);
      if (c.stale) o.push(`<div class="alert" data-r="case-stale">${e(t('study.report.case_old'))}</div>`);
      if (!c.solved) o.push(`<p>${e(t('study.report.case_unsolved'))}</p>`);
      else { o.push(table(c.numbers)); reactions(c.reactions, c.errorPct); }
      o.push('</section>');
    }
    if (data.worst) o.push(`<h2>${e(t('study.report.worst'))}</h2><table data-r="worst"><thead><tr><th></th><th></th><th>${e(t('study.report.worst_case'))}</th></tr></thead><tbody>${data.worst.map((n) => `<tr data-num="${e(n.id)}"><th scope="row">${e(n.name)}</th><td class="r">${e(n.text)}</td><td>${e(n.from)}</td></tr>`).join('')}</tbody></table><p class="sub">${e(t('study.report.worst_note'))}</p>`);
  } else {
    o.push(`<h2>${e(t('study.report.results'))}</h2>${table(data.numbers)}`);
    reactions(data.reactions, data.errorPct);
  }
  const pics = figures(pictures);
  if (pics) o.push(`<h2>${e(t('study.report.pictures'))}</h2>${pics}`);
  o.push(`<p class="sub">${e(t('study.report.foot'))}</p>`);
  return shell(`${data.part} – ${data.title}`, o.join(''));
}

/**
 * The comparison page. tables: sim-kept.js compareTables() (one per kind: {kind, columns, rows}), with the cells' words
 * made by the caller's own words here; pictures: [{src, caption}] in column order.
 */
export function comparisonHtml({ partName, date, tables, pictures = [] }) {
  const o = [`<h1 data-r="part">${e(partName)}</h1><p class="sub">${e(t('study.kept.compare_title'))} · ${e(date)}</p>`];
  for (const tb of tables) {
    o.push(`<h2>${e(kindName(tb.kind))}</h2><div class="wide"><table data-r="compare"><thead><tr><th></th>${tb.columns.map((c, i) => `<th>${e(c.name)}${i === tb.base ? ' · ' + e(t('study.kept.base')) : ''}</th>`).join('')}</tr></thead><tbody>`);
    o.push(`<tr><th scope="row">${e(t('study.kept.study'))}</th>${tb.columns.map((c) => `<td>${e(c.words)}</td>`).join('')}</tr>`);
    for (const row of tb.rows) o.push(`<tr><th scope="row">${e(row.name)}</th>${row.cells.map((c) => `<td class="r">${e(c.text)}${c.diff ? `<br><span class="sub">${e(c.diff)}</span>` : ''}</td>`).join('')}</tr>`);
    o.push('</tbody></table></div>');
  }
  const pics = figures(pictures);
  if (pics) o.push(`<h2>${e(t('study.report.pictures'))}</h2><p class="sub">${e(t('study.kept.scales'))}</p>${pics}`);
  return shell(`${partName} – ${t('study.kept.compare_title')}`, o.join(''));
}
