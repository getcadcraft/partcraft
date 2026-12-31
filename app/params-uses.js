/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-uses.js — where each parameter is used (0.5 WL.30; DOM-free, no part.js import).
 *
 *   paramUses(part) → Map(name → {
 *     direct:  [{ target, label, feature, kind: 'feature' | 'dimension' }]   equations that name it
 *     via:     [{ target, label, feature, kind, through: [parameter names] }] equations that use it through other parameters
 *     vars:    [names]               parameters whose value is a formula of it
 *     configs: [row names]           configurations that set it (a number, a word or a choice)
 *     scripts: [{ name, all }]       the part's scripts and script steps that read it (all: it calls params(), so it reads every one)
 *     when:    [{ feature, label }]  features whose Build when condition names it (0.14 MW.227, build-when.js)
 *     texts:   [targets]             sketch texts that follow it (a word or choice; 0.16 MW.1149)
 *     written: [{ feature, label }]  QR code and braille features whose text writes it ({name}, qrcode.js)
 *     expects: [{ id }]              expectations whose right side names it (expect.js)
 *     components: [names]            placed components with an input, position or turn that names it (script-components.js)
 *     calcs:   [true] or []          a calc sheet reads it (@name) or drives it
 *     rules:   [{ id }]              configuration rules that read or set it                                        (0.16 MW.1245)
 *     drawing: [true] or []          a drawing (shown or not) writes it ({param:name}) or gives it a column of a configuration table
 *     props:   [property names]      worked-out properties that name it
 *     pictures: [names]              picture parameters whose Follows formula names it
 *     studies: ['design' | 'sweep']  the saved design study or the last parameter sweep steps it
 *     kept:    ['form' | 'webpage' | 'code']  the parameter form, the web page's sliders or the part's ordering code keeps its name
 *   })
 *   A new place in the part file that names a parameter belongs here: what is in none of these lists is deleted as unused.
 *   scriptParams(text) → { names: [parameter names the script reads with param('name')], all: reads them all (params()) }
 *   usesCount(u) → how many places use it (0 = unused)
 *   paramSources(part, uses?) → Map(name → { text, more, via: [names], list: [labels], other })      (0.16 MW.1568)
 *   paramSource(part, name) → the same for one name, or null. `text` is the first input the parameter drives, in history
 *       order ("Extrude1 depth"; null when it drives none), `more` how many further inputs, `via` the parameters (and picture
 *       parameters) its value feeds when it drives no input itself, `other` true when only something else names it.
 *       Worked out from the part each time: nothing is saved, and a renamed feature shows its new name.
 *   sourceText(src) → "Extrude1 depth" | "Extrude1 depth +2 more" | "feeds w, d" | "used elsewhere" | "not used"
 *   sourceTitle(src) → the same with every input written out (hover text)
 *   codeUses(u) → the uses that fix what kind of value it holds (all but the rules, drawings, properties, pictures, studies, kept)
 *
 * Scripts are read as text, never run: `param('width')` (any quotes, any language: CraftScript, Lua's cs.param, Python) names
 * one parameter; `params()` reads every one. A name built at run time (param(name)) is not found.
 */
import { parse, renameIn } from './expr.js';
import { partAdapter } from './params-part.js';
import { allVars } from './params.js';
import { namesInValues } from './pattern-values.js';   // 0.15 MW.783
import { isScriptStep } from './script-feature.js';
import { textNames } from './qrcode.js';
import { t } from './i18n.js';

const PARAM_CALL = /\bparam\s*\(\s*(['"])([A-Za-z_][A-Za-z0-9_]{0,39})\1\s*\)/g;
const PARAMS_CALL = /\bparams\s*\(\s*\)/;
const CALC_PARAM = /@(?:"([^"]*)"|([\p{L}_][\p{L}\p{N}_.]*))/gu;   // how a calc sheet reads a parameter (assets/js/calc.js)

export function scriptParams(text) {
  const s = String(text ?? ''), names = [];
  for (const m of s.matchAll(PARAM_CALL)) if (!names.includes(m[2])) names.push(m[2]);
  return { names, all: PARAMS_CALL.test(s) };
}

export function paramUses(part) {
  const p = part.params || { vars: [], links: [] };
  const list = allVars(p);   // 0.14 MW.227: the shared file's names too
  const out = new Map(list.map((v) => [v.name, { direct: [], via: [], vars: [], configs: [], scripts: [], when: [], values: [], texts: [], written: [], expects: [], components: [], calcs: [], rules: [], drawing: [], props: [], pictures: [], studies: [], kept: [] }]));
  if (!out.size) return out;
  const names = [...out.keys()];
  const usesOfExpr = (src) => { const r = parse(src, null); return r.ok ? r.uses.filter((n) => out.has(n)) : []; };
  // parameter → the parameters its formula uses (direct)
  const deps = new Map(list.map((v) => [v.name, usesOfExpr(v.expr)]));
  for (const [n, ds] of deps) for (const d of ds) if (d !== n && !out.get(d).vars.includes(n)) out.get(d).vars.push(n);
  // everything a parameter reaches upward: the parameters built on it, through any chain (cycles are stopped)
  const above = (name) => {
    const seen = new Map(), stack = [[name, []]];
    while (stack.length) {
      const [n, path] = stack.pop();
      for (const up of out.get(n).vars) if (up !== name && !seen.has(up)) { seen.set(up, [...path, up]); stack.push([up, [...path, up]]); }
    }
    return seen;   // name → the chain from `name` up to it
  };
  const tg = partAdapter.targets(part);
  const describe = (target) => {
    const t = tg.get(target);
    return { target, label: t?.label ?? target, feature: t?.feature ?? null, kind: t?.constraint ? 'dimension' : 'feature' };
  };
  const linkUses = p.links.map((l) => ({ l, uses: usesOfExpr(l.expr) }));
  for (const name of names) {
    const u = out.get(name);
    for (const { l, uses } of linkUses) if (uses.includes(name)) u.direct.push(describe(l.target));
    const up = above(name);
    for (const { l, uses } of linkUses) {
      if (uses.includes(name)) continue;
      const via = uses.find((n) => up.has(n));
      if (via) u.via.push({ ...describe(l.target), through: up.get(via) });
    }
  }
  for (const f of part.features || []) if (f.buildWhen) for (const n of usesOfExpr(f.buildWhen)) out.get(n).when.push({ feature: f.id, label: f.name });
  for (const f of part.features || []) if (f.values) for (const n of namesInValues(f)) if (out.has(n)) out.get(n).values.push({ feature: f.id, label: f.name });   // 0.15 MW.783: a cell of Sizes per copy
  for (const f of part.features || []) if (f.type === 'qrcode' || (f.type === 'braille' && f.grade !== 'brf')) for (const n of new Set(textNames(f.text))) out.get(n)?.written.push({ feature: f.id, label: f.name });   // a .brf file's braces are braille
  for (const row of part.configs?.rows || []) for (const n of Object.keys({ ...row.values, ...row.texts })) if (out.has(n)) out.get(n).configs.push(row.name);
  const steps = (part.features || []).filter(isScriptStep).map((f) => ({ name: f.name, text: f.script.text }));
  for (const s of [...(part.studies?.script?.scripts || []), ...steps]) {
    const r = scriptParams(s.text);
    for (const n of names) if (r.all || r.names.includes(n)) out.get(n).scripts.push({ name: s.name, all: r.all && !r.names.includes(n) });
  }
  (part.expects || []).forEach((e) => {
    const named = new Set([e.expr, e.expr2].flatMap((x) => (typeof x === 'string' ? usesOfExpr(x) : [])));
    for (const n of named) out.get(n).expects.push({ id: e.id });
  });
  for (const f of part.folders || []) if (f.use) {
    const named = new Set([...Object.values(f.use.args || {}), ...(f.use.at || []), ...(f.use.turned || [])].flatMap((x) => usesOfExpr(x)));
    for (const n of named) out.get(n).components.push(f.name);
  }
  for (const n of namesInCalcs(part.studies?.calcs)) out.get(n)?.calcs.push(true);
  const keep = (n, where) => { const u = out.get(n); if (u && !u.kept.includes(where)) u.kept.push(where); };
  for (const r of part.paramForm?.rows || []) if (r.kind === 'var') keep(r.name, 'form');
  if (part.webPage?.mode !== 'configs') for (const q of part.webPage?.picks || []) keep(q.name, 'webpage');   // a page of configurations has no sliders
  if (part.codePart?.template?.target?.kind === 'partfile') for (const n of Object.keys(part.codePart.values || {})) keep(n, 'code');   // other targets' values are sizes, not parameters
  // 0.16 MW.1245: the other places a part names a parameter
  for (const l of p.wlinks || []) out.get(l.name)?.texts.push(l.target);
  (part.rules || []).forEach((r) => {
    const named = new Set([...usesOfExpr(r.when), ...(r.value ? usesOfExpr(r.value) : []), ...(out.has(r.target) ? [r.target] : [])]);
    for (const n of named) out.get(n).rules.push({ id: r.id });
  });
  for (const n of namesOnDrawings([part.drawing, part.drawingSet])) if (out.has(n) && !out.get(n).drawing.length) out.get(n).drawing.push(true);
  for (const f of part.props?.fields || []) if (f.kind === 'formula') {
    const named = new Set([...String(f.value).matchAll(/\{([^{}]*)\}/g)].flatMap((m) => { const s = m[1].trim(); return out.has(s) ? [s] : usesOfExpr(s); }));
    for (const n of named) out.get(n).props.push(f.name);
  }
  for (const pp of part.picParams || []) if (pp.follow) for (const n of usesOfExpr(pp.follow)) out.get(n).pictures.push(pp.name);
  const study = (n, kind) => { const u = out.get(n); if (u && !u.studies.includes(kind)) u.studies.push(kind); };
  const design = part.studies?.design?.source;
  for (const q of design?.params || []) study(q.name, 'design');
  for (const v of design?.variants || []) for (const n of Object.keys(v.set || {})) study(n, 'design');   // a list of variants sets its own
  for (const q of part.paramSweep?.specs || []) study(q.name, 'sweep');
  return out;
}

/**
 * 0.16 MW.1404: a renamed parameter in the places the panel's other rename followers do not reach: the conditions the part must
 * meet, {param:name} in the drawings' words and the worked-out properties' formulas. Scripts are text the person wrote: not changed.
 */
export function renameElsewhere(part, from, to) {
  for (const e of part.expects || []) for (const k of ['expr', 'expr2']) if (typeof e[k] === 'string') e[k] = renameIn(e[k], from, to);
  const stack = [part.drawing, part.drawingSet], seen = new Set();
  while (stack.length) {
    const x = stack.pop();
    if (!x || typeof x !== 'object' || seen.has(x) || ArrayBuffer.isView(x)) continue;
    seen.add(x);
    for (const [k, v] of Object.entries(x)) {
      if (typeof v === 'string') { if (v.includes('{param:')) x[k] = v.replace(/\{param:([^{}]*)\}/g, (m, n) => (n.trim() === from ? '{param:' + to + '}' : m)); }
      else stack.push(v);
    }
  }
  for (const f of part.props?.fields || []) if (f.kind === 'formula') f.value = String(f.value).replace(/\{([^{}]*)\}/g, (m, inner) => '{' + (inner.trim() === from ? to : renameIn(inner, from, to)) + '}');
}

/** The parameter names the calc sheets read or drive. The part keeps the sheets as the file had them, so any shape may come. */
function namesInCalcs(calcs) {
  const names = new Set(), list = (x) => (Array.isArray(x) ? x : []);
  for (const s of list(calcs?.sheets)) for (const r of list(s?.rows)) if (typeof r?.expr === 'string') for (const m of r.expr.matchAll(CALC_PARAM)) names.add(m[1] ?? m[2]);
  for (const d of list(calcs?.drives)) if (typeof d?.param === 'string') names.add(d.param.trim());
  return names;
}

/** The parameter names the drawings write: {param:name} in any of their words, and the columns of a configuration table. */
function namesOnDrawings(drawing) {
  const names = new Set(), stack = [drawing], seen = new Set();
  while (stack.length) {
    const x = stack.pop();
    if (typeof x === 'string') { if (x.includes('{param:')) for (const m of x.matchAll(/\{param:([^{}]*)\}/g)) names.add(m[1].trim()); continue; }
    if (!x || typeof x !== 'object' || seen.has(x) || ArrayBuffer.isView(x)) continue;
    seen.add(x);
    if (Array.isArray(x.cfg?.cols)) for (const n of x.cfg.cols) names.add(n);
    for (const v of Object.values(x)) stack.push(v);
  }
  return names;
}

export const codeUses = (u) => (u ? u.direct.length + u.via.length + u.vars.length + u.configs.length + u.scripts.length + u.when.length + u.values.length + u.texts.length + u.written.length + u.expects.length + u.components.length + u.calcs.length : 0);
export const usesCount = (u) => (u ? codeUses(u) + u.rules.length + u.drawing.length + u.props.length + u.pictures.length + u.studies.length + u.kept.length : 0);

export function paramSources(part, uses = paramUses(part)) {
  const order = new Map((part.features || []).map((f, i) => [f.id, i]));
  const nameOfFeature = (id) => part.features.find((f) => f.id === id)?.name ?? id;
  const out = new Map();
  const build = (name, inputs, feeds, other) => {
    // history order; within one feature an input set to the bare name (its own) comes before one that only uses it in a formula
    const sorted = inputs.map((x, i) => [x, i]).sort((a, b) => (order.get(a[0].feature) ?? 1e9) - (order.get(b[0].feature) ?? 1e9) || (b[0].own ? 1 : 0) - (a[0].own ? 1 : 0) || a[1] - b[1]);
    const list = [...new Set(sorted.map(([x]) => x.label))];
    out.set(name, { text: list[0] ?? null, more: Math.max(0, list.length - 1), via: list.length ? [] : feeds, list, other: !list.length && !feeds.length && other });
  };
  for (const [name, u] of uses) {
    const inputs = [...u.direct.map((x) => ({ label: x.label, feature: x.feature, own: (part.params?.links || []).some((l) => l.target === x.target && String(l.expr).trim() === name) })),
      ...u.when.map((x) => ({ label: t('when.use', { name: x.label }), feature: x.feature })),
      ...u.values.map((x) => ({ label: t('patternvals.use', { name: x.label }), feature: x.feature })),
      ...u.texts.map((target) => { const id = String(target).split('.')[0]; return { label: t('cfgsrc.text', { name: nameOfFeature(id) }), feature: id }; }),
      ...u.written.map((x) => ({ label: t('ui.params.uses.written', { name: x.label }), feature: x.feature }))];
    build(name, inputs, [...u.vars, ...u.pictures], !!(u.scripts.length || u.rules.length || u.drawing.length || u.props.length || u.expects.length || u.components.length || u.calcs.length));
  }
  // picture parameters (MW.690) are not in the numbers' list: they drive the features whose sketch shows them
  for (const pp of part.picParams || []) if (!out.has(pp.name)) {
    build(pp.name, (part.features || []).filter((f) => f.picture === pp.name || f.sketch?.pictures?.some((q) => q.param === pp.name)).map((f) => ({ label: t('cfgsrc.picture', { name: f.name }), feature: f.id })), [], false);
  }
  return out;
}

export const paramSource = (part, name) => paramSources(part).get(name) ?? null;

export function sourceText(src) {
  if (!src) return '';
  if (src.text) return src.more ? t('cfgsrc.more', { text: src.text, n: src.more }) : src.text;
  if (src.via.length) return t('cfgsrc.feeds', { names: src.via.join(', ') });
  return t(src.other ? 'cfgsrc.other' : 'cfgsrc.unused');
}

export const sourceTitle = (src) => (src?.list.length ? src.list.join(', ') : sourceText(src));
