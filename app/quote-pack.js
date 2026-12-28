/* SPDX-License-Identifier: Apache-2.0 */
/**
 * quote-pack.js — the machining quote choice of Save a package (0.16 MW.1788): what the one-page summary says, what is checked
 * before saving, and the zip. No page parts; the window is package-ui.js. Nothing is sent anywhere.
 *
 *   quoteSummary(part, regen, opts) → the fields of the summary   opts: { qty, date, M, set?, sheets?, check? }
 *   quotePreflight(part, regen, opts) → [{ id, level: 'stop' | 'warn', key, params }]   opts: { summary, stepError, flatError }
 *   summaryPdf(summary, { paper, fonts }) → { bytes, pages, missing, shown }   always one page; what does not fit is counted
 *   buildQuotePackage(items, env, opts) → { name, zip, files, missing }       items: [{ pid, part, name, qty, main }]
 */
import { standardText } from './part-props.js';
import { bodyRows, hasBodyMaterials } from './body-material.js';
import { partMass, massText } from './drawing-mass.js';
import { boundsOf } from './measure.js';
import { threadNotes } from './threads.js';
import { describeAnnotation, isDim } from './part-annotations.js';
import { sketchTol, tolWords } from './dim-figures.js';
import * as G from './gdt.js';
import { exportMesh, exportBodies } from './bodies.js';
import * as MC from './make-check.js';
import { flatFromRegen } from './sheet-unfold.js';
import { startsSheet } from './sheetmetal.js';
import { readCost } from './cost.js';
import { dxfFlat, zipStored } from './export.js';
import { docPdf, docPdfFonts } from './report/doc-pdf.js';
import * as PK from './package.js';
import { t } from './i18n.js';

export const TIGHTEST = 5;
export const MAX_QTY = 1e9;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
/** A typed quantity → a whole number from 1, or null. */
export function readQty(v) {
  const s = String(v ?? '').trim();
  const n = /^\d+$/.test(s) ? Number(s) : NaN;
  return n >= 1 && n <= MAX_QTY ? n : null;
}
/** The quantity of the part's cost study, when one is kept (offered as a link, never taken by itself). */
export function costQty(part) {
  const raw = part?.studies?.cost;
  return raw && Number.isFinite(raw.qty) ? readQty(readCost(raw).qty) : null;
}

export const isSheetPart = (part) => (part.features || []).some((f) => startsSheet(f) && !f.suppressed);
const isInch = (part) => part.sizeUnits?.unit === 'in' || part.sizeUnits?.unit === 'ftin';
export const paperFor = (part) => (String(part.drawing?.sheet || '').startsWith('ansi') || isInch(part) ? 'letter' : 'a4');
export const stemOf = (part, name) => PK.safeName(standardText(part, 'number') || part.drawing?.title?.number || part.name || name, 'part');
const day = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const trim = (v, d) => String(Number(v.toFixed(d)));
/** A length in the part's unit with the other unit in brackets. */
export const bothUnits = (mm, inch) => (inch ? `${trim(mm / 25.4, 4)} in [${trim(mm, 3)} mm]` : `${trim(mm, 3)} mm [${trim(mm / 25.4, 4)} in]`);

/** How wide a tolerance is (the smaller, the tighter); null when it is a class or one-sided words with no width. */
function bandOf(tol) {
  if (!tol) return null;
  if (tol.kind === 'sym') return 2 * Math.abs(tol.v);
  if (tol.kind === 'dev' || tol.kind === 'limits') return Math.abs(tol.plus - tol.minus);
  if (tol.upper !== undefined && tol.lower !== undefined) return Math.abs(tol.upper - tol.lower);
  if (tol.plus !== undefined || tol.minus !== undefined) return Math.abs(tol.plus || 0) + Math.abs(tol.minus || 0);
  return null;
}

/**
 * Every toleranced dimension and every geometric tolerance frame of the part: the annotations on the model, the sketch
 * dimensions that carry a tolerance, and the drawing's figures and frames (`sheets`: the composed drawing, for the figures' words).
 * → { dims: [{ text, band, angle }] (tightest first), frames: [text] }
 */
export function gatherTolerances(part, sheets = []) {
  const dims = [], frames = [], fromDrawing = new Set();
  for (const a of part.annotations || []) {
    if (a.lost) continue;
    if (a.kind === 'fcf') frames.push(describeAnnotation(a));
    else if (a.kind === 'size' || isDim(a)) {
      const band = bandOf(a);
      if (band !== null || a.fit) dims.push({ text: describeAnnotation(a), band });
    }
  }
  const d = part.drawing;
  const figures = new Map();
  for (const s of sheets || []) for (const it of s.dims || []) figures.set(it.id, it);
  for (const m of d?.dims || []) {
    const it = figures.get(m.id), tol = m.tol || (m.noTol ? null : it?.srcTol);
    if (!tol || m.basic || m.paren || it?.missing) continue;
    if (m.src?.k !== undefined) fromDrawing.add(m.src.f + ':' + m.src.k);
    const text = it?.text || m.last?.text;
    if (text) dims.push({ text, band: bandOf(tol), angle: it?.shape === 'angle' });
  }
  for (const f of part.features || []) {
    if (f.type !== 'sketch' || f.suppressed) continue;
    for (const c of f.sketch?.constraints || []) {
      const { tol } = sketchTol(c);
      if (!tol || fromDrawing.has(f.id + ':' + c.id)) continue;
      const angle = c.type === 'angle';
      dims.push({ text: `${f.name}: ${trim(c.value, 4)}${angle ? '°' : ''} ${tolWords(tol, t)}`.trim(), band: bandOf(tol), angle });
    }
  }
  for (const n of d?.notes || []) {
    if (n.kind !== 'fcf' || n.src) continue;   // src: copied from an annotation, listed already
    try { frames.push(G.describe(n)); } catch { /* a frame this build cannot word is left out */ }
  }
  // lengths first, tightest first; angles after them; classes with no width last
  dims.sort((a, b) => (a.angle ? 1 : 0) - (b.angle ? 1 : 0) || (a.band ?? Infinity) - (b.band ?? Infinity));
  return { dims, frames };
}

/** The limit set the Check for machining window starts with: the app's own default when one was kept, else the first starting set. */
export const startSet = (appDefault = null) => (appDefault ? MC.cleanSets([appDefault]).find((s) => s.kind === 'machining') : null) || MC.DEFAULT_SETS[0];

/** Check for machining on the part as the package holds it → { check } or { error }. */
export function runCheck(part, regen, set = null) {
  try {
    const use = set || startSet();
    const mesh = exportMesh(part, regen);
    if (!mesh?.indices?.length) return { error: t('app.export.no_solid') };
    const r = MC.machiningCheck({ positions: mesh.positions, indices: mesh.indices }, use.limits);
    const failed = r.findings.filter((f) => f.state === 'fail'), byRule = {};
    for (const f of failed) byRule[f.rule] = (byRule[f.rule] || 0) + 1;
    return { check: { set: use.name, limits: r.limits, failed: r.failed, byRule, findings: failed.map((f) => ({ rule: f.rule, place: f.place, estimate: f.estimate, text: t(f.advice.key, f.advice.params) })) } };
  } catch (e) { return { error: e?.message || String(e) }; }
}

export function quoteSummary(part, regen, opts = {}) {
  const inch = isInch(part), title = part.drawing?.title || {};
  const materials = [];
  if (hasBodyMaterials(part)) {
    for (const [n, r] of bodyRows(part, regen).entries()) materials.push({ body: part.bodyInfo?.[r.id]?.name || t('quote.sum.body_n', { n: n + 1 }), name: r.material?.name || '', density: r.material?.density ?? null });
  } else if (part.material) materials.push({ body: '', name: part.material.name, density: part.material.density });
  const mesh = regen?.mesh?.indices?.length ? exportMesh(part, regen) : null;
  const box = mesh ? boundsOf(mesh) : null;
  const size = box ? [0, 1, 2].map((k) => box.max[k] - box.min[k]) : null;
  const mass = regen ? partMass(part, regen, exportBodies) : null;
  const made = opts.check || (mesh ? runCheck(part, regen, opts.set) : { error: t('app.export.no_solid') });
  return {
    name: part.name || '', number: standardText(part, 'number') || title.number || '', revision: standardText(part, 'revision') || title.revision || '',
    date: day(opts.date || new Date()), inch,
    materials, finish: String(title.finish || '').trim(), tolerance: String(title.tolerance || '').trim(),
    quantity: readQty(opts.qty),
    size, sizeText: size ? size.map((v) => bothUnits(v, inch)) : null,
    mass: mass ? { grams: mass.g, text: massText(mass, { inch }) } : null,
    threads: threadNotes(regen?.threads),
    ...gatherTolerances(part, opts.sheets),
    check: made.check || null, checkError: made.error || null,
  };
}

/** What is wrong before saving. A 'stop' keeps the package from being saved; a 'warn' is said and saved anyway. */
export function quotePreflight(part, regen, { summary = null, stepError = null, flatError = null } = {}) {
  const out = [], add = (level, id, params = {}) => out.push({ id, level, key: 'quote.pre.' + id, params });
  if (!regen?.mesh?.indices?.length) { add('stop', 'no_solid'); return out; }
  if (stepError) add('stop', 'step', { why: stepError });
  const s = summary || quoteSummary(part, regen);
  if (!s.materials.length || s.materials.some((m) => !m.name)) add('warn', 'material');
  if (!part.drawing) add('warn', 'drawing');
  else {
    if (!s.tolerance) add('warn', 'tolerance');
    if (!s.finish) add('warn', 'finish');
  }
  if (s.quantity === null) add('warn', 'quantity');
  if (flatError) add('warn', 'flat', { why: flatError });
  if (!s.check) add('warn', 'check', { why: s.checkError || '' });
  return out;
}

// ------------------------------------------------------------------------------------------------ the summary page

const run = (s, more = {}) => ({ s: String(s), ...more });
const head = (s, level) => ({ t: 'h', level, runs: [run(s)] });
const para = (s, more) => ({ t: 'p', runs: [run(s, more)] });
const andMore = (items, n) => (items.length > n ? [...items.slice(0, n), t('quote.sum.more', { n: items.length - n })] : items);
const list = (items) => ({ t: 'ul', items: items.map((s) => [run(s)]) });
/** The rule's name in front of its advice, unless the advice already starts with it. */
const named = (rule, text) => (text.toLowerCase().startsWith(rule.toLowerCase()) ? text : rule + ': ' + text);
const DIR_WORD = (d) => (d === 'fewest' ? t('ui.mk.f.fewest') : d.join(' ').toUpperCase());

/** The page as doc-pdf blocks; `cap` = the most lines each list may take. */
export function summaryBlocks(s, cap) {
  const none = t('quote.sum.none'), gap = t('quote.sum.not_given');
  const facts = [
    [t('quote.sum.name'), s.name || gap], [t('quote.sum.number'), s.number || gap], [t('quote.sum.revision'), s.revision || gap], [t('quote.sum.date'), s.date],
    [t('quote.sum.material'), !s.materials.length ? gap : andMore(s.materials.map((m) => (m.body ? m.body + ': ' : '') + (m.name || gap)), cap.materials).join('; ')],
    [t('quote.sum.finish'), s.finish || gap], [t('quote.sum.quantity'), s.quantity === null ? gap : String(s.quantity)],
    [t('quote.sum.size'), s.sizeText ? `X ${s.sizeText[0]}; Y ${s.sizeText[1]}; Z ${s.sizeText[2]}` : gap],
    [t('quote.sum.mass'), s.mass ? s.mass.text : gap], [t('quote.sum.tolerance'), s.tolerance || gap],
  ];
  const out = [head(t('quote.sum.title'), 2), { t: 'table', head: [[run(t('quote.sum.item'))], [run(t('quote.sum.value'))]], align: ['l', 'l'], rows: facts.map(([k, v]) => [[run(k)], [run(v)]]) }];
  const section = (title, items) => { out.push(head(title, 4)); out.push(items.length ? list(items) : para(none)); };
  section(t('quote.sum.threads'), andMore(s.threads.map((x) => (x.count > 1 ? x.count + '× ' : '') + x.callout), cap.threads));
  const dims = s.dims.slice(0, TIGHTEST).map((x) => x.text);
  section(t('quote.sum.dims'), dims.length > cap.dims ? andMore(dims, cap.dims) : dims);
  section(t('quote.sum.frames'), andMore(s.frames, cap.frames));
  out.push(head(t('quote.sum.check'), 4));
  const c = s.check;
  if (!c) out.push(para(t('quote.sum.check_not_run', { why: s.checkError || '' })));
  else {
    const L = c.limits;
    out.push(para(t('quote.sum.limits', { set: c.set, cutter: L.cutter, reach: L.reach, wall: L.wall, ratio: L.depthRatio, dirs: DIR_WORD(L.dirs) })));
    const counts = Object.entries(c.byRule).map(([r, n]) => `${t('ui.mk.rule.' + r)}: ${n}`).join('; ');
    out.push(para(t('quote.sum.problems', { n: c.failed }) + (counts ? ' (' + counts + ')' : '')));
    if (c.findings.length) out.push(list(andMore(c.findings.map((f) => named(t('ui.mk.rule.' + f.rule), f.text)), cap.findings)));
    out.push(para(t('quote.sum.advice'), { i: true }));
  }
  return out;
}

/** One page: the longest list gives up a line at a time until it fits; every line left off is counted on the page. */
export async function summaryPdf(s, { paper = 'a4', fonts = [] } = {}) {
  const size = { findings: s.check?.findings.length || 0, frames: s.frames.length, threads: s.threads.length, materials: s.materials.length, dims: TIGHTEST };
  const cap = { ...size, findings: Math.min(size.findings, 40), frames: Math.min(size.frames, 30), threads: Math.min(size.threads, 30), materials: Math.min(size.materials, 30) };
  const opts = { title: s.name, paper, footer: s.name, producer: 'PartCraft' };
  for (;;) {
    const blocks = summaryBlocks(s, cap);
    const made = fonts.length ? await docPdfFonts(blocks, { ...opts, fonts }) : docPdf(blocks, opts);
    const k = ['findings', 'frames', 'threads', 'materials', 'dims'].find((x) => cap[x] > (x === 'findings' ? 3 : 1)) || ['findings', 'frames', 'threads', 'materials', 'dims'].find((x) => cap[x] > 0);
    if (made.pages <= 1 || !k) return { ...made, shown: { ...cap } };
    cap[k]--;
  }
}

// ------------------------------------------------------------------------------------------------ the zip

const enc = new TextEncoder();
const solid = (regen) => { if (!regen?.mesh?.indices?.length) throw new Error(t('app.export.no_solid')); return regen; };
const aborted = (signal) => { if (signal?.aborted) throw Object.assign(new Error('cancelled'), { name: 'AbortError' }); };   // i18n-ignore: caught, never shown

/** The composed drawing, when its figures are needed for the summary. */
export async function drawingSheets(part, regen, M) {
  if (!part.drawing?.dims?.length) return [];
  try { return (await (await import('./drawing-files.js')).partSheets({ part, regen, M })).sheets; } catch { return []; }
}

/** The flat pattern of a sheet metal part as DXF text. */
export async function flatText(part, regen, flat = null) {
  const fl = await (flat ? flat(part, regen) : flatFromRegen(part, regen));
  const n3 = (v) => String(+v.toFixed(3));
  return dxfFlat(fl, (b) => (b.roll ? t('sheet.roll.mark', { r: n3(b.r) }) : t((b.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down') + (b.no ? '_n' : ''), { no: b.no, angle: n3(b.angle), r: n3(b.r) }))).text;
}

export async function stepFor(env, pid) {
  const text = await env.step(pid);
  if (!text) throw new Error(t('mw224.why.step'));
  return text;
}

/**
 * items = [{ pid (null = the open part), part, name, qty, main (the part file as Save writes it) }], one folder each.
 * opts = { parts: Set of 'step' | 'drawing' | 'flat' | 'summary' | 'native', name, date, version, set, fonts(summary) → [font],
 *          onProgress, signal }. A STEP that cannot be made refuses the whole package.
 */
export async function buildQuotePackage(items, env, opts = {}) {
  const want = opts.parts, date = opts.date || new Date(), files = [], missing = [], data = [], folders = new Set();
  if (!items.length) throw new Error(t('quote.pre.no_solid'));
  for (const [n, it] of items.entries()) {
    aborted(opts.signal);
    const stem = stemOf(it.part, it.name);
    let folder = stem + '-quote';
    for (let k = 2; folders.has(folder.toLowerCase()); k++) folder = stem + '-' + k + '-quote';
    folders.add(folder.toLowerCase());
    await opts.onProgress?.(n + 1, items.length, folder);
    let regen, step;
    try { regen = solid(await env.regen(it.pid)); step = await stepFor(env, it.pid); }
    catch (e) { throw new Error(t('quote.pre.step', { why: (items.length > 1 ? it.name + ': ' : '') + (e?.message || String(e)) })); }
    const here = [], gone = [];
    const put = (file, kind, bytes) => {
      const b = typeof bytes === 'string' ? enc.encode(bytes) : bytes;
      if (!b?.length) throw new Error(t('mw224.why.empty'));
      here.push({ path: file, kind, size: b.length }); data.push({ name: folder + '/' + file, data: b });
    };
    const attempt = async (file, kind, make) => { try { put(file, kind, await make()); } catch (e) { gone.push({ what: file, why: e?.message || String(e) }); } };
    if (want.has('step')) put('part.step', 'step', step);
    else gone.push({ what: 'part.step', why: t('mw224.why.unticked') });
    if (it.part.drawing) {
      if (want.has('drawing')) await attempt('drawing.pdf', 'drawing', () => PK.partPdf(it.part, it.pid, env));
      else gone.push({ what: 'drawing.pdf', why: t('mw224.why.unticked') });
    } else gone.push({ what: 'drawing.pdf', why: t('quote.why.no_drawing') });
    if (isSheetPart(it.part)) {
      if (want.has('flat')) await attempt('flat.dxf', 'flat', () => flatText(it.part, regen, env.flat));
      else gone.push({ what: 'flat.dxf', why: t('mw224.why.unticked') });
    }
    if (want.has('summary')) await attempt('summary.pdf', 'summary', async () => {
      const s = quoteSummary(it.part, regen, { qty: it.qty, date, set: opts.set, sheets: await drawingSheets(it.part, regen, env.M) });
      return (await summaryPdf(s, { paper: paperFor(it.part), fonts: (await opts.fonts?.(s)) || [] })).bytes;
    });
    else gone.push({ what: 'summary.pdf', why: t('mw224.why.unticked') });
    if (want.has('native')) put(stem + PK.PART_EXT, 'part', it.main);
    else gone.push({ what: stem + PK.PART_EXT, why: t('mw224.why.unticked') });
    const contents = PK.contentsText({ name: folder, date, version: opts.version, author: it.part.studies?.docinfo?.author || '', files: here, missing: gone });
    data.push({ name: folder + '/CONTENTS.txt', data: contents });
    for (const f of here) files.push({ ...f, path: folder + '/' + f.path });
    for (const m of gone) missing.push({ ...m, what: folder + '/' + m.what, folder });
  }
  aborted(opts.signal);
  const name = PK.safeName(String(opts.name || '').replace(/\.zip$/i, ''), stemOf(items[0].part, items[0].name) + '-quote');
  return { name: name + '.zip', zip: zipStored(data), files, missing };
}
