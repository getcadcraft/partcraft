/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the HTML and CSS of the saved page (its words come in through `words`; messages go through t()) */
/**
 * web-page.js — "Save as a web page": one HTML file with the part, a slider for each size picked (or a list of the
 * configurations) and STEP, 3MF and STL downloads (0.14 MW.157). DOM-free: the app and the test both run it, each handing in
 * its own way of building a part and of reading a module's text. Every part in the page is built here, beforehand; the page
 * only shows them. It asks for nothing (a Content-Security-Policy forbids every request).
 *
 *   planGrid(part, picks)    picks = up to 3 of { name, min, max, steps (2 to 12) } over driving parameters
 *       → { mode: 'sliders', axes: [{ name, unit, values[] }], combos: [{ index[], overrides }], errors[] }
 *       values: evenly spaced, rounded to 4 decimals (counts to whole numbers), the part's own value added when it lies
 *       inside the range. More than WEB_MAX combinations is an error in words (and no combos).
 *   planConfigs(part, names) → { mode: 'configs', axes: [{ name: '', unit: '', values: [names] }], combos: [{ index[], row }], errors[] }
 *   comboPart(part, combo)   → { part (a copy with the values applied), why: '' | the reason it cannot be built }
 *   estimate(plan, mesh)     → about how many bytes the file will be (the open part's mesh × the combinations)
 *   buildPage(part, plan, { build, load, progress?, cancelled?, now?, words, lang? })
 *       → { html, bytes, built, meshes, failed: [{ label, why }] }  |  { cancelled: true }; html is null when nothing built
 *       build(copy) → the regenerate() result; load({ spec?, file?, own? }) → a module's source text ({ licence: true } → three.js's)
 *   pageWords()              the page's words in the app's language
 */
import * as PR from './params.js';
import * as PP from './params-part.js';
import { chooseVariants, variantPart, applyRules } from './variants.js';
import { exportMesh } from './bodies.js';
import { literal } from './expr.js';
import { BUNDLE, rewriteImports } from './illustrate/viewer-data.js';
import { b64encode } from './illustrate/manual.js';
import { t } from './i18n.js';
import { orderedVars } from './params-groups.js';

export const WEB_MAX = 150;
export const WEB_AXES = 3;
export const WEB_STEPS = [2, 12];
export const WEB_WARN_BYTES = 25 * 1048576;
export const WEB_FORMAT = 'partcraft-web-page';

/** The parameters a slider can move: the driving ones, in the table's order. */
export const drivingParams = (part) => orderedVars(part).filter((v) => PR.isDriving(v));   // listing order (0.15 MW.673)

/** The unit of a parameter, from the values it drives: mm, °, or none (a count, or a plain number). */
export function paramUnit(part, name) {
  const kinds = new Set();
  const links = part.params?.links || [];
  if (links.length) {
    const targets = PP.partAdapter.targets(part);
    for (const l of links) {
      const tg = targets.get(l.target);
      if (tg && PR.drivingBehind(part.params, l.expr).includes(name)) kinds.add(l.expr.trim() === name ? '=' + tg.kind : tg.kind);
    }
  }
  // a value linked straight to the parameter says most; else whatever it reaches
  const direct = [...kinds].filter((k) => k.startsWith('=')).map((k) => k.slice(1));
  const from = direct.length ? direct : [...kinds];
  if (from.includes('length')) return { unit: 'mm', integer: false };
  if (from.includes('angle')) return { unit: '°', integer: false };
  return { unit: '', integer: from.includes('count') };
}

const round4 = (v) => Number(v.toFixed(4));

function axisValues({ min, max, steps }, own, integer) {
  let values = [];
  for (let i = 0; i < steps; i++) {
    const v = i === steps - 1 ? max : min + ((max - min) * i) / (steps - 1);
    values.push(integer ? Math.round(v) : round4(v));
  }
  if (own >= min && own <= max) {
    const at = values.findIndex((v) => Math.abs(v - own) < 5e-5);
    if (at >= 0) values[at] = own; else values.push(own);
  }
  return [...new Set(values)].sort((a, b) => a - b);
}

export function planGrid(part, picks) {
  const out = { mode: 'sliders', axes: [], combos: [], errors: [] };
  const list = (picks || []).filter((p) => p && p.name);
  if (!drivingParams(part).length) { out.errors.push(t('webpage.err.no_params')); return out; }
  if (!list.length) out.errors.push(t('webpage.err.none'));
  if (list.length > WEB_AXES) out.errors.push(t('webpage.err.axes', { n: WEB_AXES }));
  const seen = new Set();
  for (const p of list.slice(0, WEB_AXES)) {
    const v = drivingParams(part).find((x) => x.name === p.name);
    if (!v) { out.errors.push(t('webpage.err.not_driving', { name: String(p.name).slice(0, 60) })); continue; }
    if (seen.has(p.name)) { out.errors.push(t('webpage.err.twice', { name: p.name })); continue; }
    seen.add(p.name);
    if (!Number.isFinite(p.min) || !Number.isFinite(p.max) || !(p.min < p.max)) { out.errors.push(t('webpage.err.range', { name: p.name })); continue; }
    if (!Number.isInteger(p.steps) || p.steps < WEB_STEPS[0] || p.steps > WEB_STEPS[1]) { out.errors.push(t('webpage.err.steps', { name: p.name, min: WEB_STEPS[0], max: WEB_STEPS[1] })); continue; }
    const { unit, integer } = paramUnit(part, p.name);
    out.axes.push({ name: p.name, unit, values: axisValues(p, literal(v.expr), integer) });
  }
  if (out.errors.length) return out;
  const count = out.axes.reduce((n, a) => n * a.values.length, 1);
  out.count = count;
  if (count > WEB_MAX) { out.errors.push(t('webpage.err.many', { n: count, max: WEB_MAX })); return out; }
  // the first axis changes slowest: a combination's place is read back from its indices in the page
  let combos = [{ index: [], overrides: {} }];
  for (const a of out.axes) combos = combos.flatMap((c) => a.values.map((v, i) => ({ index: [...c.index, i], overrides: { ...c.overrides, [a.name]: v } })));
  out.combos = combos;
  return out;
}

export function planConfigs(part, names = null) {
  const out = { mode: 'configs', axes: [], combos: [], errors: [] };
  if (names && !names.length) { out.errors.push(t('variants.err.nothing')); return out; }
  const chosen = chooseVariants(part, names);
  out.errors.push(...chosen.errors);
  out.count = chosen.variants.length;
  if (chosen.variants.length > WEB_MAX) out.errors.push(t('webpage.err.many', { n: chosen.variants.length, max: WEB_MAX }));
  if (out.errors.length) return out;
  out.axes = [{ name: '', unit: '', values: chosen.variants.map((v) => v.name) }];
  out.combos = chosen.variants.map((v, i) => ({ index: [i], row: v.row }));
  return out;
}

export function comboPart(part, combo) {
  if (combo.row) {
    const ap = variantPart(part, combo.row);
    return { part: ap.part, why: (ap.refused.length ? ap.refused : ap.errors).join(' ') };
  }
  const p = structuredClone(part);
  try {
    PR.applyOverrides(p.params, new Map(Object.entries(combo.overrides)));
    const ruled = applyRules(p, part.params);
    if (ruled.refused.length) return { part: p, why: ruled.refused.join(' ') };
    const ap = PP.applyPartParams(p);
    return { part: p, why: (ap.errors || []).map((e) => `${e.where}: ${e.message}`).join('; ') };
  } catch (e) { return { part: p, why: e.message }; }
}

/** The mesh as the page keeps it: Float32 positions, the smallest index type that fits, only the points a triangle uses. */
function packMesh(mesh) {
  const used = new Map(), P = [], I = new Array(mesh.indices.length);
  for (let i = 0; i < mesh.indices.length; i++) {
    const v = mesh.indices[i];
    let w = used.get(v);
    if (w === undefined) { w = used.size; used.set(v, w); P.push(mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]); }
    I[i] = w;
  }
  // when every point is used, keep the kernel's own order, so the downloads are what an export of the part would write
  const whole = used.size === mesh.positions.length / 3;
  const positions = Float32Array.from(whole ? mesh.positions : P);
  const small = positions.length / 3 <= 65536;
  const indices = (small ? Uint16Array : Uint32Array).from(whole ? mesh.indices : I);
  const bytes = (a) => b64encode(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  const out = { P: bytes(positions), I: bytes(indices), w: small ? 16 : 32 };
  const colours = (mesh.styles || []).map((s) => (s && /^#[0-9a-f]{6}$/i.test(s.colour || '') ? s.colour : null));
  if (colours.some(Boolean) && mesh.triStyle) { out.c = colours; out.k = bytes(Int32Array.from(mesh.triStyle)); }
  return { packed: out, positions };
}

const sizeOf = (P) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < min[k]) min[k] = P[i + k]; if (P[i + k] > max[k]) max[k] = P[i + k]; }
  return [max[0] - min[0], max[2] - min[2], max[1] - min[1]].map(round4);   // width (x), depth (z), height (y) of the Y-up model
};

const SHELL_BYTES = 2.3 * 1048576;   // the page's own script, three.js and the writers
export function estimate(plan, mesh) {
  if (!mesh?.indices?.length) return SHELL_BYTES;
  const points = mesh.positions.length / 3;
  const one = ((points * 12 + mesh.indices.length * (points <= 65536 ? 2 : 4)) * 4) / 3;
  return Math.round(SHELL_BYTES + one * (plan.combos?.length || 0));
}

// ---------------------------------------------------------------------------------------------- the modules in the page

/** What export.js and its neighbours import but the three writers never call. */
const STUB = 'const none = () => { throw new Error("not in this page"); };\n'
  + 'export { none as byId, none as pointXY, none as arcAngles, none as loosePoints, none as curveBS, none as isBSCurve, none as tessellateTol, none as allTextLoops, none as allTextStrokes };\n'
  + 'export const t = (key) => key;\n';

export const WEB_BUNDLE = [
  ...BUNDLE.filter((b) => b.spec),   // three.js and its orbit control, exactly as the Illustrate viewer carries them
  { key: '@wp/none', source: STUB, names: {} },
  { key: '@wp/vec', own: 'vec.js', names: { './i18n.js': '@wp/none' } },
  { key: '@wp/util', own: 'util.js', names: {} },
  { key: '@wp/faces', own: 'faces.js', names: { './vec.js': '@wp/vec' } },
  { key: '@wp/print3d', own: 'print3d.js', names: {} },
  { key: '@wp/ap203', own: 'step-ap203.js', names: {} },
  { key: '@wp/up', own: 'mesh-up.js', names: { './i18n.js': '@wp/none' } },
  { key: '@wp/export', own: 'export.js', names: { './print3d.js': '@wp/print3d', './step-ap203.js': '@wp/ap203', './mesh-up.js': '@wp/up', './sketch.js': '@wp/none', './sketch-spline.js': '@wp/none', './sketch-text.js': '@wp/none', './faces.js': '@wp/faces', './util.js': '@wp/util' } },
  { key: '@il/app', own: 'web-page-app.js', names: { three: '@il/three', 'three/addons/controls/OrbitControls.js': '@il/orbit', './export.js': '@wp/export' } },
];

export async function pageModules(load) {
  const out = [];
  for (const b of WEB_BUNDLE) {
    const source = rewriteImports(b.source ?? await load(b), b.names);
    const left = b.own && source.match(/^(?:import|export)\b[^\n]*?\bfrom\s*['"](\.[^'"]*)['"]|^import\s*['"](\.[^'"]*)['"]/m);
    if (left) throw new Error(`web page: ${b.own} imports ${left[1] || left[2]}, which the page does not carry`);   // a programming error
    out.push({ key: b.key, source });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- the page

export function pageWords() {
  const w = (k) => t('webpage.page.' + k);
  return {
    model: w('model'), fit: w('fit'), configuration: w('configuration'), volume: w('volume'), size: w('size'), width: w('width'), depth: w('depth'), height: w('height'),
    cannot: w('cannot'), download: w('download'), faceted: w('faceted'), foot: w('foot'), held: w('held'), help: w('help'), noWebgl: w('no_webgl'),
  };
}

const jsonInScript = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const PAGE_CSP = "default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:";

export function pageHtml({ title = '', lang = 'en', modules = [], data, licence = '' }) {
  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<link rel="icon" href="data:,">
<title>${esc(title)}</title>
<style>
:root { color-scheme: light dark; --ink: #1b1f24; --muted: #5a6470; --line: #c9ced4; --accent: #1f5fa8; --bg: #ffffff; --side: #f4f6f8; --field: #ffffff; --warn: #9a3412; }
@media (prefers-color-scheme: dark) { :root { --ink: #e6e9ee; --muted: #a3adba; --line: #3d4550; --accent: #6ea8e8; --bg: #15181d; --side: #1d2127; --field: #262c34; --warn: #f2a272; } }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; font: 14px/1.4 Helvetica, Arial, sans-serif; color: var(--ink); background: var(--bg); }
#app { display: grid; grid-template-columns: minmax(0, 1fr) 20rem; height: 100%; }
#stage { position: relative; min-width: 0; min-height: 0; }
#stage canvas { display: block; position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
#fit { position: absolute; top: .75rem; right: .75rem; }
#msg { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; padding: 2rem; pointer-events: none; }
#side { overflow: auto; border-left: 1px solid var(--line); background: var(--side); padding: 1rem; display: flex; flex-direction: column; gap: .9rem; }
h1 { font-size: 1.15rem; margin: 0; overflow-wrap: anywhere; }
.axis { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .15rem .5rem; align-items: baseline; }
.axis label { font-weight: bold; overflow-wrap: anywhere; }
.axis output { font-variant-numeric: tabular-nums; }
.axis input { grid-column: 1 / -1; width: 100%; accent-color: var(--accent); }
select { width: 100%; font: inherit; padding: .3rem; background: var(--field); color: var(--ink); border: 1px solid var(--line); border-radius: 2px; }
button { font: inherit; padding: .35rem .75rem; background: var(--field); color: var(--ink); border: 1px solid var(--line); border-radius: 2px; cursor: pointer; }
button:hover:enabled { border-color: var(--accent); }
button:disabled { opacity: .45; cursor: default; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .1rem .75rem; margin: 0; }
dt { color: var(--muted); } dd { margin: 0; font-variant-numeric: tabular-nums; }
#cannot { color: var(--warn); margin: 0; overflow-wrap: anywhere; }
.downloads { display: flex; flex-wrap: wrap; gap: .5rem; }
.muted, footer { color: var(--muted); font-size: .85rem; margin: 0; }
footer { margin-top: auto; overflow-wrap: anywhere; }
@media (max-width: 44rem) { #app { grid-template-columns: 1fr; grid-template-rows: 55% 45%; } #side { border-left: 0; border-top: 1px solid var(--line); } }
</style>
</head>
<body>
<div id="app"><main id="stage"></main><aside id="side"></aside></div>
<!-- three.js: MIT License (its notice follows) — ${esc(licence.split('\n')[2] || 'Copyright © three.js authors')} -->
<script type="application/json" id="wp-modules">${jsonInScript(modules)}</script>
<script type="application/json" id="wp-data">${jsonInScript(data)}</script>
<script type="text/plain" id="wp-licence">${esc(licence)}</script>
<script>
(function () {
  var mods = JSON.parse(document.getElementById('wp-modules').textContent), map = { imports: {} };
  for (var i = 0; i < mods.length; i++) map.imports[mods[i].key] = URL.createObjectURL(new Blob([mods[i].source], { type: 'text/javascript' }));
  var im = document.createElement('script'); im.type = 'importmap'; im.textContent = JSON.stringify(map); document.head.appendChild(im);
  var app = document.createElement('script'); app.type = 'module';
  app.textContent = "import { start } from '@il/app'; start(JSON.parse(document.getElementById('wp-data').textContent));";
  document.body.appendChild(app);
})();
</script>
</body>
</html>
`;
}

/** Where the sliders start: the part's own values (the nearest step), or the active configuration. */
function startIndex(part, plan) {
  if (plan.mode === 'configs') return [Math.max(0, plan.axes[0].values.indexOf(part.configs?.active))];
  return plan.axes.map((a) => {
    const own = literal(drivingParams(part).find((v) => v.name === a.name).expr);
    return a.values.reduce((best, v, i) => (Math.abs(v - own) < Math.abs(a.values[best] - own) ? i : best), 0);
  });
}

export const comboLabel = (plan, c) => (c.row ? c.row.name : plan.axes.map((a, i) => `${a.name} ${a.values[c.index[i]]}`).join(', '));

export async function buildPage(part, plan, { build, load, progress = null, cancelled = null, now = new Date(), words = pageWords(), lang = 'en' } = {}) {
  if (typeof build !== 'function' || typeof load !== 'function') throw new Error('buildPage needs build and load');   // a programming error
  const meshes = [], seen = new Map(), parts = [], failed = [];
  let done = 0, built = 0;
  for (const c of plan.combos) {
    if (progress) await progress(done++, plan.combos.length, comboLabel(plan, c));
    if (cancelled?.()) return { cancelled: true };
    const cp = comboPart(part, c);
    let why = cp.why, regen = null;
    if (!why) { try { regen = await build(cp.part); } catch (e) { why = e.message; } }
    if (!why) {
      const res = (id) => (regen?.results ? (typeof regen.results.get === 'function' ? regen.results.get(id) : regen.results[id]) : null);
      why = (cp.part.features || []).filter((f) => !f.suppressed && (res(f.id)?.status === 'error' || res(f.id)?.status === 'skipped'))
        .map((f) => `${f.name}: ${res(f.id).message || t('variants.err.not_built')}`).join('; ');
    }
    const mesh = why ? null : exportMesh(cp.part, regen);
    if (!why && !mesh?.indices?.length) why = t('webpage.err.no_solid');
    if (why) { parts.push({ m: -1, why }); failed.push({ label: comboLabel(plan, c), why }); continue; }
    const { packed, positions } = packMesh(mesh);
    const key = packed.P + '|' + packed.I + '|' + (packed.k || '') + (packed.c || []).join();   // the same mesh is stored once
    let m = seen.get(key);
    if (m === undefined) { m = meshes.length; meshes.push(packed); seen.set(key, m); }
    // the volume is the kernel's; leaving hidden bodies out of the export makes it the whole part's, so it is not shown then
    parts.push({ m, size: sizeOf(positions), volume: mesh === regen.mesh && regen.stats ? Number(Number(regen.stats.volume).toPrecision(12)) : null });
    built++;
  }
  if (cancelled?.()) return { cancelled: true };
  if (!built) return { html: null, bytes: 0, built, meshes: 0, failed };
  const data = {
    format: WEB_FORMAT, version: 1, name: String(part.name || 'part'), date: now.toISOString(), mode: plan.mode,
    axes: plan.axes, start: startIndex(part, plan), parts, meshes, words,
  };
  const modules = await pageModules(load);
  const licence = await load({ licence: true });
  const html = pageHtml({ title: data.name, lang, modules, data, licence });
  return { html, bytes: new TextEncoder().encode(html).length, built, meshes: meshes.length, failed };
}
