/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-files.js — the files of an assembly with no window (0.17 MW.1511; the `cadcraft queue` command). DOM-free.
 * Each writer is the one the app's Export menu uses (asm-ui.js): the copies of the saved view the file names (Parts in the
 * Export menu), without reference bodies, where the joints put them, with the assembly cuts made in them.
 *
 *   openAssembly({ raw, M }) → { kind, doc, cfg, name, status, notes, produce(format) → [{bytes, ext, sheet, perSheet?}] }
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import { inStepUnit } from './step-unit.js';   // MW.1740: STEP files in the assembly's unit
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as V from './vec.js';
import { regenerate } from './kernel.js';
import { asmExportView, exportCopies } from './asm-out.js';
import { createCutter } from './asm-cuts.js';
import { exportBodies, exportRegen } from './bodies.js';
import { assemblyMesh, assembly3mf } from './asm-drawing.js';
import { stlBinary } from './export.js';
import { toPdf } from './drawing.js';
import * as G from './gdt.js';
import { asmMass } from './drawing-mass.js';
import { asmScene, asmSheets } from './asm-sheet.js';
import { loadWords } from './drawing-lang.js';
import { sheetDwgFiles, sheetDxfFiles } from './drawing-files.js';
import { cleanExportOnSave, statusSnapshot } from './export-on-save.js';
import { usesAddonFeature } from './addon-features.js';

const enc = (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b));

export async function openAssembly({ raw, M }) {
  const doc = A.readAssembly(raw);
  const name = (doc.name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly';
  const notes = [];
  let made = null;
  /** Every part built once, the copies placed, the assembly cuts made. */
  function scene() {
    if (made) return made;
    const builds = new Map();
    for (const [pid, p] of Object.entries(doc.parts)) {
      if (usesAddonFeature(p.part)) throw new Error(t('queue.err.addon'));
      const r = regenerate(p.part, M, { checkpoints: false });
      const bad = [...(r.results?.values() || [])].filter((x) => x.status === 'error').length;
      if (bad) notes.push(t('queue.note.steps_failed', { n: bad }) + ' (' + p.name + ')');
      builds.set(pid, r);
    }
    const place = A.placeAll(doc, builds);
    if (place.problems?.length) notes.push(t('queue.note.joints', { n: place.problems.length }));
    return (made = { builds, world: place.world });
  }
  /** The copies an export holds, as asm-ui.js leaving() gives them to the writers. */
  function leaving() {
    const { builds: from, world } = scene();
    const view = asmExportView(doc);
    const a = view ? exportCopies(doc, view.id) : doc;
    if (a.instances.some((i) => !from.get(i.part)?.mesh)) throw new Error(t('app.export.no_solid'));
    let builds = new Map(from);
    for (const [pid, p] of Object.entries(a.parts)) {
      const b = from.get(pid);
      if (b?.mesh && b.faceBody) builds.set(pid, exportRegen(p.part, b, { includeReference: false, hidden: false }));
    }
    const kept = { ...a, instances: a.instances.filter((i) => builds.get(i.part)?.mesh?.indices.length !== 0) };
    let out = kept;
    if (kept.cuts?.length) {
      const run = createCutter(M), parts = {}, instances = [], cutBuilds = new Map(builds);
      for (const i of kept.instances) {
        const base = builds.get(i.part), mesh = run.meshFor(i, base.mesh, kept, from, world);
        if (mesh === base.mesh) { parts[i.part] = kept.parts[i.part]; instances.push(i); continue; }
        const pid = i.part + '-cut-' + i.id;
        parts[pid] = { ...kept.parts[i.part], name: t('mw782.cut_copy', { part: kept.parts[i.part].name, name: i.name }) };
        cutBuilds.set(pid, { ...base, mesh, cut: true, faceBody: undefined });
        instances.push({ ...i, part: pid });
      }
      out = { ...kept, parts, instances }; builds = cutBuilds;
    }
    if (!out.instances.length) throw new Error(t('app.export.no_solid'));
    return { a: out, builds, world };
  }

  async function produce(format) {
    if (format === 'stl') {
      const X = leaving();
      const m = assemblyMesh(X.a.instances.map((i) => ({ mesh: X.builds.get(i.part).mesh, matrix: X.world.get(i.id) })));
      return [{ bytes: enc(stlBinary(m, name, { unit: meshUnitPref.get() })), ext: 'stl' }];
    }
    if (format === '3mf') {
      const X = leaving(), { chosenColor, seeThroughMesh } = await import('./export-mesh.js'), { asmAsOne } = await import('./print-colors-choice.js');
      const parts = new Map(Object.entries(X.a.parts).filter(([pid]) => X.builds.get(pid)?.mesh?.indices.length).map(([pid, p]) => [pid, { name: p.name, mesh: X.builds.get(pid).mesh, color: chosenColor(p.part), see: seeThroughMesh(p.part, X.builds.get(pid), X.builds.get(pid).mesh) }]));
      const items = X.a.instances.map((i) => ({ pid: i.part, name: i.name, matrix: X.world.get(i.id), color: i.color }));
      return [{ bytes: enc(assembly3mf(doc.name, parts, items, null, null, meshUnitPref.get(), { one: asmAsOne() })), ext: '3mf' }];
    }
    if (format === 'step') {
      const X = leaving(), { assemblyStep } = await import('./step-asm-write.js');
      const instances = X.a.instances.map((i) => ({ part: i.part, name: i.name, sub: i.sub, color: i.color, matrix: X.world.get(i.id) }));
      const parts = Object.fromEntries(Object.entries(X.a.parts).filter(([pid]) => instances.some((i) => i.part === pid)).map(([pid, p]) => [pid, { name: p.name, number: p.number, part: p.part, material: p.part?.material || p.material || null, regen: X.builds.get(pid) }]));
      return [{ bytes: enc(inStepUnit(assemblyStep({ name, schema: 'AP242', parts, instances, subs: X.a.subs || [] }).text, doc)), ext: 'step' }];
    }
    // PDF, DXF, DWG: the assembly drawing
    const drawing = doc.drawing;
    if (!drawing) throw new Error(t('eos.asm_no_drawing'));
    const { builds, world } = scene();
    await loadWords(drawing.language);
    const sc = asmScene(doc, builds, world);
    const first = asmSheets(sc, doc, builds, drawing, M);
    const { sheetsOf } = await import('./drawing-model.js');
    const s = asmSheets(sc, doc, builds, drawing, M, { annotate: G.annotateWith(doc), material: '', holes: null, model: null, mass: asmMass(first.info.bom) });
    const sheets = sheetsOf(drawing).map((x) => s.compose(x.id));
    if (format === 'pdf') { const pdf = await toPdf(sheets); return [{ bytes: pdf.bytes, ext: 'pdf', sheet: 'Sheet1' }]; }
    const write = format === 'dxf' ? sheetDxfFiles : sheetDwgFiles;
    return (await write(sheets, { title: doc.name || '', stem: name + ' - assembly drawing', drawing })).map((f) => ({ bytes: f.bytes, ext: format, sheet: f.sheet, perSheet: true }));
  }
  return { kind: 'assembly', doc, cfg: cleanExportOnSave(doc.exportOnSave), name, status: statusSnapshot(doc), notes, produce };
}

