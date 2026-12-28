/* SPDX-License-Identifier: Apache-2.0 */
/**
 * package.js — Save a package (0.14 MW.224): one zip that holds the open part or assembly, each part of an assembly as a file
 * of its own, the drawings as PDF, neutral copies and a list of what is inside. DOM-free; the window is package-ui.js.
 *
 *   safeName(text, fallback) → an ASCII file name with no path parts
 *   linkedFiles(asm) → [{ file, name, hash }]   the files linked sub-assemblies remember (one row per file)
 *   packageList(doc) → { entries: [{ key, kind, path, label, make(env) → bytes | text }], missing: [{ what, why }] }
 *       doc = { type: 'part' | 'assembly', base, part? | asm?, main (the text Save writes), links?: [{ file, name, text | null,
 *               path?, changed?, why? }] (package-ui.js looks them up) }
 *       env = { M, regen(pid) (pid null = the open part), world (assembly), step(pid) (pid null = the open part),
 *               asmStep? (only with the exact kernel), exactViews?(part, drawing, regen), flat?(part) }
 *   buildPackage(doc, choices, env, { cache, onProgress, signal }) → { name, zip, files: [{ path, kind, size }], missing }
 *       choices = { keys: Set of entry keys, name: the zip's file name, date: Date, version }
 *   contentsText({ name, date, version, author, files, missing }) → CONTENTS.txt
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import * as P from './part.js';
import * as G from './gdt.js';
import { zipStored, stlBinary, threeMf } from './export.js';
import { assemblyMesh, assembly3mf } from './asm-drawing.js';
import { exportCopies } from './asm-out.js';   // MW.1479: As saved view (the neutral copies; the design files stay whole)
import { mountAsmDrawing } from './asm-drawing-ui.js';
import { meshViews, composeSheets, partHoles, toPdf, addReferenceLines } from './drawing.js';
import { withFaces } from './drawing-views.js';
import { dimModel } from './drawing-dims.js';
import { threadNotes } from './threads.js';
import { flatFromRegen } from './sheet-unfold.js';
import { exportMesh as shownMesh, referenceMesh } from './bodies.js';
import { t } from './i18n.js';

export const PART_EXT = '.partcraft.json';
export const ASM_EXT = '.partcraft-asm.json';

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
/** ASCII only, no slashes, no "..", no leading dot, not a name Windows keeps for itself. */
export function safeName(text, fallback = 'part') {
  let s = String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 _.-]+/g, '_').replace(/\.{2,}/g, '_').slice(0, 80).replace(/^[ .]+|[ .]+$/g, '');
  if (!/[A-Za-z0-9]/.test(s)) s = fallback;
  return RESERVED.test(s.split('.')[0]) ? '_' + s : s;
}

/** dir + stem + ext not used yet (upper and lower case are the same name on many disks). */
function unique(used, dir, stem, ext) {
  let path = dir + stem + ext;
  for (let n = 2; used.has(path.toLowerCase()); n++) path = dir + stem + '-' + n + ext;
  used.add(path.toLowerCase());
  return path;
}

export function linkedFiles(asm) {
  const out = new Map();
  for (const g of asm.subs || []) {
    if (!g.source?.linked) continue;
    const file = g.source.file || g.source.name || g.name;
    if (!out.has(file + '|' + g.source.hash)) out.set(file + '|' + g.source.hash, { file, name: g.name, hash: g.source.hash });
  }
  return [...out.values()];
}

/** A part kept inside an assembly, written as Save writes a part. */
function partText(raw) {
  try { return P.toJSON(P.readPart(raw)); } catch { return JSON.stringify(raw); }   // a part this build cannot read is passed on as it is
}

const solid = (regen) => { if (!regen?.mesh?.indices?.length) throw new Error(t('app.export.no_solid')); return regen; };

export async function partPdf(part, pid, env) {   // MW.1788: the quote package prints the same drawing
  const regen = solid(await env.regen(pid)), d = part.drawing;
  let data;
  if (env.exactViews) data = await env.exactViews(part, { section: d.section, views: withFaces(d, regen.faces).views, breakouts: d.breakouts }, regen);
  else data = { ...addReferenceLines(meshViews(shownMesh(part, regen, { hidden: false }), { M: env.M, section: d.section, drawing: d, faces: regen.faces, faceBody: regen.faceBody }), referenceMesh(part, regen), d, regen.faceBody), threads: threadNotes(regen.threads) };   // MW.248
  if ((d.views || []).some((v) => v.type === 'flat')) {
    try { data.flat = await (env.flat ? env.flat(part, regen) : flatFromRegen(part, regen)); } catch (e) { data.flat = null; data.flatError = e?.message || String(e); }
  }
  const holes = partHoles(part, regen);
  const sheets = composeSheets(data, { name: part.name, drawing: d, annotate: G.annotateWith(part), material: part.material?.name, holes, model: dimModel(part, regen, holes) });
  return (await toPdf(sheets)).bytes;
}

async function asmPdf(asm, env) {
  const builds = new Map();
  for (const pid of Object.keys(asm.parts)) builds.set(pid, await env.regen(pid));
  const session = mountAsmDrawing({ asm, asmBuilds: builds, asmPlace: { world: env.world }, M: env.M }, {});
  if (!session.ready()) throw new Error(t('app.export.no_solid'));
  const d = asm.drawing, data = session.views(d);
  const sheets = composeSheets(data, { name: asm.name, drawing: d, annotate: G.annotateWith(asm), material: '', holes: null, model: null, asm: session.info(d) });
  return (await toPdf(sheets)).bytes;
}

export function packageList(doc) {
  const entries = [], missing = [], used = new Set(['contents.txt']);
  const add = (key, kind, dir, stem, ext, label, make) => { entries.push({ key, kind, path: unique(used, dir, stem, ext), label, make }); };
  const base = safeName(doc.base, doc.type === 'assembly' ? 'assembly' : 'part');
  const asm = doc.type === 'assembly' ? doc.asm : null;
  add('main', asm ? 'assembly' : 'part', '', base, asm ? ASM_EXT : PART_EXT, (asm ? asm.name : doc.part.name) || base, () => doc.main);

  const list = asm ? Object.entries(asm.parts).map(([pid, p]) => ({ pid, name: p.name || pid, stem: safeName(p.name, 'part'), raw: p.part })) : [];
  for (const q of list) {
    add('part:' + q.pid, 'part', 'parts/', q.stem, PART_EXT, q.name, () => partText(q.raw));
    q.stem = entries[entries.length - 1].path.slice('parts/'.length, -PART_EXT.length);   // the same stem names its drawing and copies
  }
  for (const [n, l] of (doc.links || []).entries()) {
    if (l.text === null || l.text === undefined) { missing.push({ what: l.file + ' (' + l.name + ')', why: l.why || t('mw224.why.not_found') }); continue; }
    add('link:' + n, l.changed ? 'link_changed' : 'link', 'linked/', safeName(String(l.file).replace(/(\.partcraft-asm)?\.json$/i, ''), 'assembly'), ASM_EXT, l.file, () => l.text);
  }

  if (asm) {
    if (asm.drawing) add('drawing:asm', 'asm_drawing', 'drawings/', base + ' - assembly drawing', '.pdf', asm.name || base, (env) => asmPdf(asm, env));   // i18n-ignore: a file name
    for (const q of list) {
      if (!q.raw?.drawing) continue;
      add('drawing:' + q.pid, 'drawing', 'drawings/', q.stem, '.pdf', q.name, async (env) => partPdf(P.readPart(q.raw), q.pid, env));
    }
  } else if (doc.part.drawing) add('drawing:part', 'drawing', 'drawings/', base, '.pdf', doc.part.name || base, (env) => partPdf(doc.part, null, env));

  // neutral copies: the whole thing as Export writes it, and for an assembly each part too
  const meshOf = async (pid, env) => { const r = solid(await env.regen(pid)); return pid === null ? shownMesh(doc.part, r) : shownMesh(asm.parts[pid].part, r, { hidden: false }); };   // MW.248: reference bodies stay out
  const held = asm ? exportCopies(asm) : null;
  const whole = async (env) => {
    const builds = new Map();
    for (const pid of Object.keys(asm.parts)) { const r = solid(await env.regen(pid)); builds.set(pid, { ...r, mesh: shownMesh(asm.parts[pid].part, r, { hidden: false }) }); }
    const s = env.split?.(held, builds) || { a: held, builds };   // MW.782: a copy an assembly cut changes is a part of its own
    return { builds: s.builds, parts: s.a.parts, items: s.a.instances.map((i) => ({ pid: i.part, name: i.name, matrix: env.world.get(i.id), mesh: s.builds.get(i.part).mesh })) };
  };
  if (asm) {
    add('stl:whole', 'stl', 'neutral/', base, '.stl', asm.name || base, async (env) => stlBinary(assemblyMesh((await whole(env)).items), base, { unit: meshUnitPref.get() }));
    add('3mf:whole', '3mf', 'neutral/', base, '.3mf', asm.name || base, async (env) => {
      const w = await whole(env);
      const { seeThroughMesh } = await import('./export-mesh.js'), { asmAsOne } = await import('./print-colors-choice.js');   // MW.1761
      return assembly3mf(asm.name, new Map(Object.entries(w.parts).map(([pid, p]) => [pid, { name: p.name, mesh: w.builds.get(pid).mesh, see: seeThroughMesh(p.part, w.builds.get(pid), w.builds.get(pid).mesh) }])), w.items, null, null, meshUnitPref.get(), { one: asmAsOne() });
    });
    add('step:whole', 'step', 'neutral/', base, '.step', asm.name || base, async (env) => {
      if (!env.asmStep) throw new Error(t('mw224.why.asm_step'));
      return env.asmStep();
    });
  }
  for (const q of asm ? list.filter((x) => held.parts[x.pid]) : [{ pid: null, name: doc.part.name || base, stem: base }]) {
    const dir = asm ? 'neutral/parts/' : 'neutral/', k = q.pid ?? 'part';
    add('stl:' + k, 'stl', dir, q.stem, '.stl', q.name, async (env) => stlBinary(await meshOf(q.pid, env), q.stem, { unit: meshUnitPref.get() }));
    add('3mf:' + k, '3mf', dir, q.stem, '.3mf', q.name, async (env) => {   // MW.1359: with the part's support marks and kept slicer settings
      const mesh = await meshOf(q.pid, env), own = (await import('./threemf-part.js')).part3mf(q.pid === null ? doc.part : asm.parts[q.pid].part, await env.regen(q.pid), mesh);
      const { threeMfBodies } = await import('./export-mesh.js'), { modeEntries } = await import('./print-objects.js'), regen = await env.regen(q.pid), part = q.pid === null ? doc.part : asm.parts[q.pid].part;   // 0.16 MW.1714: an object per body
      return threeMf(own.mesh, q.stem, { ...own.options(), objects: modeEntries(threeMfBodies(part, regen, own.mesh, q.stem), part.printObjects, q.stem), unit: meshUnitPref.get() });
    });
    add('step:' + k, 'step', dir, q.stem, '.step', q.name, (env) => env.step(q.pid));
  }
  return { entries, missing };
}

const KB = 1024;
export function sizeText(n) {
  const f = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
  return n < KB ? t('mw224.size.bytes', { n }) : n < KB * KB ? t('mw224.size.kb', { n: f(n / KB) }) : t('mw224.size.mb', { n: f(n / KB / KB) });
}

const day = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const oneLine = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();

export function contentsText({ name, date, version = '', author = '', files, missing }) {
  const out = [t('mw224.contents.title', { name: oneLine(name) }), t('mw224.contents.date', { date: day(date) }), t('mw224.contents.app', { version: oneLine(version) }).trim(), t('mw224.contents.units')];
  if (files.some((f) => f.kind === 'step')) out[out.length - 1] = t('mw224.contents.units_step');   // MW.1740: a STEP copy names its own unit, the other files do not change
  if (oneLine(author)) out.push(t('mw224.contents.author', { name: oneLine(author) }));
  out.push('', t('mw224.contents.files'));
  for (const f of files) out.push(t('mw224.contents.line', { path: f.path, kind: t('mw224.kind.' + f.kind), size: sizeText(f.size) }));
  if (missing.length) {
    out.push('', t('mw224.contents.missing'));
    for (const m of missing) out.push(t('mw224.contents.missing_line', { what: oneLine(m.what), why: oneLine(m.why) }));
  }
  return out.join('\r\n') + '\r\n';
}

const enc = new TextEncoder();
/** One entry's bytes, made once (the window shows sizes before Save). */
export async function entryBytes(entry, env, cache) {
  if (!cache.has(entry.key)) {
    let data = await entry.make(env);
    if (typeof data === 'string') data = enc.encode(data);
    if (!data?.length) throw new Error(t('mw224.why.empty'));
    cache.set(entry.key, data);
  }
  return cache.get(entry.key);
}

const aborted = (signal) => { if (signal?.aborted) throw Object.assign(new Error('cancelled'), { name: 'AbortError' }); };   // i18n-ignore: caught, never shown

export async function buildPackage(doc, choices, env, { list = packageList(doc), cache = new Map(), onProgress = null, signal = null } = {}) {
  const chosen = list.entries.filter((e) => choices.keys.has(e.key)), files = [], data = [], missing = [...list.missing];
  for (const [n, e] of chosen.entries()) {
    aborted(signal);
    await onProgress?.(n + 1, chosen.length, e.path);
    aborted(signal);
    try {
      const bytes = await entryBytes(e, env, cache);
      files.push({ path: e.path, kind: e.kind, size: bytes.length });
      data.push({ name: e.path, data: bytes });
    } catch (err) { missing.push({ what: e.path, why: err?.message || String(err) }); }
  }
  aborted(signal);
  // what was there to take and was not ticked
  for (const e of list.entries) if (!choices.keys.has(e.key) && ['drawing', 'asm_drawing', 'part', 'link', 'link_changed'].includes(e.kind)) missing.push({ what: e.path, why: t('mw224.why.unticked') });
  if (doc.type === 'assembly' && !env.asmStep && [...choices.keys].some((k) => k.startsWith('step:'))) missing.push({ what: list.entries.find((e) => e.key === 'step:whole').path, why: t('mw224.why.asm_step') });
  const name = safeName(String(choices.name || '').replace(/\.zip$/i, ''), safeName(doc.base) + '-package');
  const author = doc.type === 'part' ? doc.part.studies?.docinfo?.author : '';
  const contents = contentsText({ name, date: choices.date || new Date(), version: choices.version, author, files, missing });
  return { name: name + '.zip', zip: zipStored([{ name: 'CONTENTS.txt', data: contents }, ...data]), files, missing, contents };
}
