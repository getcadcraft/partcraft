/* SPDX-License-Identifier: Apache-2.0 */
/**
 * @getcadcraft/partcraft — PartCraft's part history from your own program (MW.1613). No DOM, no file system and no network of its
 * own: files are the caller's; the kernels' files are read from the package (Node) or from `baseUrl` (a browser or a worker).
 * The modules under ../assets/ are PartCraft's own, copied by pack.mjs; nothing here knows a part's rules.
 */
import * as P from '../assets/apps/partcraft/dev/part.js';
import * as K from '../assets/apps/partcraft/dev/kernel.js';
import { createPartGather, cleanRecords } from '../assets/apps/partcraft/dev/cs-ts-part.js';
import { partPicture, partStamp } from '../assets/apps/partcraft/dev/cs-ts-picture.js';
import { applyPartSteps } from '../assets/apps/partcraft/dev/ws-script-part.js';
import { bodiesOf, troubles } from '../assets/apps/partcraft/dev/feature-edit.js';
import { runExpects, expectWords } from '../assets/apps/partcraft/dev/part-expect.js';
import { init as initWords, t } from '../assets/apps/partcraft/dev/i18n.js';
import { pt, PART_EDIT_EN } from '../assets/apps/partcraft/dev/part-edit-words.js';
import { gt } from '../assets/apps/partcraft/dev/pattern-gap-words.js';
import { openKernels } from './kernels.js';

const isNode = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined' && typeof self === 'undefined';
let base = new URL('../', import.meta.url), setup = null, kernels = null;

/** Where the package's files are served from (a browser or a worker whose modules were moved). Call before anything else. */
export function configure({ baseUrl } = {}) {
  if (baseUrl) { base = new URL(String(baseUrl).replace(/\/?$/, '/'), isNode ? import.meta.url : globalThis.location?.href ?? import.meta.url); setup = null; kernels = null; }
}

async function readText(rel) {
  const url = new URL(rel, base);
  if (url.protocol === 'file:') { const fs = await import('node' + ':fs/promises'); return fs.readFile(url, 'utf8'); }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} could not be read (${r.status}).`);
  return r.text();
}
function ready() {
  return (setup ||= (async () => {
    const strings = JSON.parse(await readText('assets/apps/partcraft/dev/lang/en.json'));
    initWords({ locale: 'en', strings: strings.strings || strings });
    kernels = await openKernels(base);
  })().catch((e) => { setup = null; throw e; }));
}

const say = (code, params) => (PART_EDIT_EN['script.ts.err.' + code] ? pt('script.ts.err.' + code, params)
  : code === 'part_gap' ? gt('pattern.gapform.err.script', params) : code === 'part_gap_negative' ? gt('pattern.gapform.err.negative', params) : t('script.ts.err.' + code, params));

/** A refused change: `step` is the reason in words; nothing of the changes that were waiting was applied. */
export class PartError extends Error {
  constructor(message) { super(message); this.name = 'PartError'; }
}

const kernelFor = (doc, asked) => kernels.open(asked || (doc.kernel === 'mesh' ? 'mesh' : 'exact'));

function session(start) {
  let doc = start, gather = null, cache = null;
  const hist = new P.History();
  const fresh = () => {
    gather = createPartGather({ fn: (name, impl) => (...args) => impl(...args), dict: () => Object.create(null), loose: true, invoke: (f, args) => f(...args),
      fail: (code, params) => { throw new PartError(say(code, params)); }, line: () => 0, picture: partPicture(doc) });
  };
  fresh();
  /** The tools check each change on the default kernel of the app (mesh), or on Exact Solids for a part that asks for it. */
  const built = async () => {
    const key = JSON.stringify(doc);
    if (!cache || cache.key !== key) cache = { key, r: (await (await kernels.open(doc.kernel === 'exact' ? 'exact' : 'mesh')).build(doc)).r };
  };
  const env = {
    prefix: 'Program: ', part: () => doc, regen: () => cache.r, built,
    commit: (label, fn) => { hist.push(doc, label); return fn(); },
    undoDepth: () => hist.undoStack.length,
    squash: (n, label) => hist.squash(doc, n, label),
    relabelUndo: (label) => { const e = hist.undoStack[hist.undoStack.length - 1]; if (e) e.label = label; },
    undo: () => { const r = hist.undo(doc); if (r) doc = P.readPart(r.part); },
    dropRedo: () => { hist.redoStack.length = 0; },
    label: (n) => `Program: ${n} steps`,
    stamp: () => partStamp(doc),
  };
  const part = {};
  part.expect = {};   // MW.1686: checks stated by the program, measured by the next apply(): a failed one takes its changes back
  for (const name of Object.keys(gather.table.expect)) part.expect[name] = (...args) => gather.table.expect[name](...args);
  for (const name of Object.keys(gather.table)) if (name !== 'params' && name !== 'expect') part[name] = (...args) => gather.table[name](...args);
  part.params = (...args) => gather.table.params(...args);
  for (const name of Object.keys(gather.table.params.members)) part.params[name] = (...args) => gather.table.params.members[name](...args);

  /** Apply the changes made since the last apply, all or nothing. */
  part.apply = async () => {
    const records = cleanRecords(gather.records), expects = gather.expects.slice();
    if (!records.length && !expects.length) return { count: 0 };
    await built();
    if (!records.length) { const bad = failedCheck(expects); gather.expects.length = 0; if (bad) throw new PartError(bad); return { count: 0 }; }
    const r = await applyPartSteps(records, { ...env, after: checking(expects) }, gather.stamp());
    if (!r.ok) { fresh(); throw new PartError(r.message); }
    gather.settle(r.ids, partStamp(doc));
    return { count: r.count };
  };
  const failedCheck = (expects) => { const row = runExpects(expects, doc, cache.r).find((x) => !x.ok); return row ? expectWords(row) : null; };
  const checking = (expects) => (expects.length ? async () => { const m = failedCheck(expects); return m ? { message: m, line: 0 } : null; } : null);
  const pending = () => gather.records.length > 0;
  Object.defineProperty(part, '__applyRecords', { value: async (records, expects = []) => {   // runScript's records and checks, applied like apply()
    await built();
    if (!records.length) { const bad = failedCheck(expects); return bad ? { ok: false, message: bad, line: 0 } : { ok: true, count: 0 }; }
    const r = await applyPartSteps(records, { ...env, after: checking(expects) }, partStamp(doc));
    fresh();
    return r;
  } });

  /** Apply what is waiting, then build. → { kernel, note, bodies, volume, area, bbox, errors: [{ step, message }] } */
  part.build = async ({ kernel } = {}) => {
    await part.apply();
    const k = await kernelFor(doc, kernel);
    const { r, kind, note } = await k.build(doc);
    const errors = [...troubles(doc, r)].map(([id, m]) => ({ step: doc.features.find((f) => f.id === id)?.name || id, message: m.message || m.status }));
    const s = r.stats;
    return { kernel: kind, note, volume: s?.volume ?? 0, area: s?.area ?? 0, bbox: s?.bbox ? { min: [...s.bbox.min], max: [...s.bbox.max] } : null,
      bodies: bodiesOf(doc, r).map((b) => ({ index: b.index, volume: b.volume, area: b.area, bbox: b.bbox, mass: b.mass })), errors };
  };
  /** The part file's text (what PartCraft saves as .partcraft.json). Apply first when changes are waiting. */
  part.toJSON = () => {
    if (pending()) throw new PartError('Changes are waiting: call await part.apply() (or build() or export()) before toJSON().');
    return P.toJSON(doc);
  };
  /** → Uint8Array of the file. 'step' is exact where the exact kernel can write it, else faceted. */
  part.export = async (format, { kernel, up } = {}) => {
    const f = String(format).toLowerCase();
    if (!['step', 'stl', '3mf', 'glb', 'usdz', 'usda', 'usdc'].includes(f)) throw new PartError('export writes step, stl, 3mf, glb, usdz, usda or usdc.');
    const usd = f.startsWith('usd');
    if (up !== undefined && !(usd && (up === 'y' || up === 'z'))) throw new PartError("up is 'y' or 'z', for usdz, usda and usdc.");
    await part.apply();
    const k = await kernelFor(doc, kernel);
    const { r } = await k.build(doc);
    const X = await import('../assets/apps/partcraft/dev/export.js');
    const bytes = (v) => (typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v.buffer ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v));
    if (f === 'step') {
      const { finishStep } = await import('../assets/apps/partcraft/dev/step-body-products.js');
      let text = k.step ? await k.step(doc) : null;
      if (text !== null) text = (await import('../assets/apps/partcraft/dev/step-names.js')).nameStepSolids(text, doc, r);
      else { if (!r.mesh) throw new PartError('There is no solid to export.'); text = X.stepFaceted(r.mesh, doc.name, {}).text; }
      return bytes(finishStep(text, { part: doc, regen: r, material: doc.material || null }).text);
    }
    if (!r.mesh) throw new PartError('There is no solid to export.');
    if (usd) {   // MW.1695: up axis default 'y' for usdz (viewers on phones), 'z' for usda and usdc
      const { partUsd } = await import('../assets/apps/partcraft/dev/usd-partcraft.js');
      const { exportRegen } = await import('../assets/apps/partcraft/dev/bodies.js');
      return bytes(partUsd(doc, r.faceBody ? exportRegen(doc, r, { hidden: false }) : r, { format: f, name: doc.name + '.' + f, up }).data);
    }
    if (f === 'stl') return bytes(X.stlBinary(r.mesh, doc.name));
    if (f === '3mf') return bytes(X.threeMf(r.mesh, doc.name));
    const { partScene, writeMesh } = await import('../assets/apps/partcraft/dev/export-mesh.js');
    return bytes(writeMesh('glb', partScene(doc, r.mesh, doc.name), doc.name).data);
  };
  Object.defineProperty(part, 'name', { get: () => doc.name, enumerable: true });
  return part;
}

/** A part from the bytes, text or object of a .partcraft.json file. */
export async function openPart(source) {
  await ready();
  let raw = source;
  if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) raw = new TextDecoder().decode(source);
  if (typeof raw === 'string') raw = JSON.parse(raw);
  else raw = JSON.parse(JSON.stringify(raw));
  return session(P.readPart(raw));
}

/** A new, empty part. */
export async function newPart(name = 'Part') {
  await ready();
  return session(P.newPart(String(name)));
}

/**
 * Run a PartCraft TypeScript script text against a part; its `part` calls are applied all or nothing when it ends well.
 * compiler: the TypeScript compiler { ts, lib } (its lib.d.ts text) to type-check first; without it the script is not checked.
 * → { ok, output, error?: { message, line }, count }
 */
export async function runScript(source, { part, compiler = null, budget = 2e9 } = {}) {
  await ready();
  if (!part) throw new PartError('runScript needs { part } from openPart() or newPart().');
  await part.apply();
  const [CS, check, picture] = await Promise.all([
    import('../assets/apps/partcraft/dev/cs-all.js'), import('../assets/apps/partcraft/dev/cs-ts-check.js'),
    import('../assets/apps/partcraft/dev/cs-ts-picture.js'),
  ]);
  if (compiler) check.useCompiler(compiler.ts, compiler.lib);
  const doc = P.readPart(JSON.parse(part.toJSON()));
  let output = '';
  const rt = CS.makeRuntime({ budget, library: () => null, onPrint: (text) => { output += text; }, onDisplay: () => {} });
  CS.IO.setIoHost({ params: () => ({}) });
  const r = await rt.run(String(source), { file: 'script.ts', lang: 'ts', typeCheck: !!compiler, partApplies: true, partPicture: picture.partPicture(doc) });
  if (!r.ok) return { ok: false, output, error: { message: r.error.message, line: r.error.line || 0 }, count: 0 };
  if (!r.partSteps && !r.partExpects) return { ok: true, output, count: 0 };
  const a = await part.__applyRecords(r.partSteps || [], r.partExpects || []);
  return a.ok ? { ok: true, output, count: a.count } : { ok: false, output, error: { message: a.message, line: a.line }, count: 0 };
}
