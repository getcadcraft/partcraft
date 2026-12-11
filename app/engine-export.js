/* SPDX-License-Identifier: Apache-2.0 */
/**
 * engine-export.js — 0.14 CVT.1: Export > IGES. PartCraft has no IGES writer of its own: the STEP it exports goes to the conversion
 * engine, which writes IGES (its writer is the one checked against an outside referee). The file is then read back by the engine and its
 * faces and volume compared with what went in, and the status line says what the check found.
 *
 * Export > IFC from the opened file: for a CAD file opened through the engine, the engine's own model of it as IFC 4 (convert/ifc-out.js).
 * PartCraft's own IFC export (the part as it is now) is a different command.
 *
 * Export > FreeCAD, SolidWorks, Fusion, Rhino, USD (exact surfaces): writeCadFile, over convert/write-out.js. PartCraft's own USD package
 * (.usdz, triangles) is a different command and unchanged.
 */
import { t } from './i18n.js';
import { engineClient, sized, restampIges, cancelledError } from './convert/host.js';
import { openCue } from './convert/cue.js';
import { findSource, saveIfc } from './convert/ifc-out.js';
import { writeCad } from './convert/write-out.js';
import { fcstdArchive } from './convert/fcstd-out.js';
import { shellsOf, facetedStep, facetedBreps } from './convert/faceted.js';
import { el } from './ui-util.js';

const num = (v) => Number(v.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 3 });

export async function writeIges({ status, download }, stepText, base) {
  const cue = openCue({ t, kind: 'export', module: 'iges' });
  const stopped = () => { if (cue.signal.aborted) throw cancelledError(); };
  let checking = false;
  const onProgress = sized((p) => { if (!(checking && p.phase === 'open')) cue.progress(p); });   // the second "open" is the check
  const cv = engineClient();
  const name = base + '.igs';
  try {
    const src = await cv.open(new TextEncoder().encode(stepText), base + '.step', onProgress);
    let text, was;
    try {
      cue.progress({ phase: 'measure' });
      was = { faces: src.summary.counts.faces, volume: (await cv.measure(src.doc))?.volume };
      text = restampIges(new TextDecoder().decode(await cv.save(src.doc, 'iges', onProgress)), { app: 'PartCraft', file: name });
    } finally { cv.close(src.doc); }
    stopped();
    checking = true;
    cue.progress({ phase: 'readback' });
    const back = await cv.open(new TextEncoder().encode(text), name, onProgress);
    let faces, volume;
    try { faces = back.summary.counts.faces; volume = (await cv.measure(back.doc))?.volume; } finally { cv.close(back.doc); }
    stopped();
    cue.close();
    download(text, name, 'model/iges');
    const vol = Number.isFinite(volume) && Number.isFinite(was.volume);
    const bad = faces !== was.faces || (vol && Math.abs(volume - was.volume) > Math.abs(was.volume) * 1e-4);
    status(bad ? t('export.iges.differs', { file: name, faces, was: was.faces, volume: vol ? num(volume) : '?', wasvolume: vol ? num(was.volume) : '?' })
      : t(vol ? 'export.iges.done' : 'export.iges.done_novolume', { file: name, faces, volume: vol ? num(volume) : '' }), true);
  } catch (e) {
    status(e && e.cancelled ? t('convert.cue.stopped') : t('export.iges.failed', { error: String((e && e.message) || e) }), true);
  } finally { cue.close(); }
}

export async function writeEngineIfc({ part, status, ask, download }) {
  // the file is still in the part: its import feature carries the file's name
  const source = findSource((s) => (part?.features || []).some((f) => f.type === 'import' && f.file === s.key));
  if (!source) { status(t('convert.ifc.none'), true); return; }
  let done;
  try { done = await saveIfc(source, { t, download }); } catch (e) { status(String((e && e.message) || e), true); return; }
  if (!done) { status(t('convert.cue.stopped'), true); return; }
  status(t('convert.ifc.title', { file: done.file }), true);
  const body = el('div', { dataset: { engineIfcReport: source.module } }, el('ul', {}, ...done.lines.map((x) => el('li', {}, x))));
  await ask({ title: t('convert.ifc.title', { file: done.file }), body, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
}

/** The part's triangles, each a flat face: the last form tried when a writer cannot take the others. */
export function triangleShells(mesh, name) {
  const P = mesh.positions, I = mesh.indices, faces = [];
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let i = 0; i < I.length; i += 3) faces.push({ loops: [[at(I[i]), at(I[i + 1]), at(I[i + 2])]] });
  return shellsOf([{ name, faces }]);
}

/** The app holds the part Y up; its exact STEP is written Z up, so the flat forms are turned the same way. */
const zUp = (m) => {
  const positions = new Float64Array(m.positions.length);
  for (let i = 0; i < positions.length; i += 3) { positions[i] = m.positions[i]; positions[i + 1] = -m.positions[i + 2]; positions[i + 2] = m.positions[i + 1]; }
  return { ...m, positions };
};

/** Beyond this many triangles the flat form takes minutes in the browser: it is not tried, and the person is asked about the first result. */
const MAX_FLAT = 40000;

/** The flat form tried when the exact one loses geometry: every triangle of the part its own face. */
export function fallbackForms(kind, { mesh, base }) {
  if (mesh().indices.length / 3 > MAX_FLAT) return [];
  let shells = null;
  const tri = () => (shells ||= triangleShells(zUp(mesh()), base));
  return [{ step: () => facetedStep(tri(), { name: base }), fcstd: kind === 'fcstd' ? () => fcstdArchive(facetedBreps(tri()), { label: base }) : null }];
}

export async function writeCadFile(kind, { status, download, base, step, brep, mesh, imported = false }) {
  // a part that is only imported meshes: FreeCAD finds the merged faces of such a part unorientable, so each triangle is its own face
  if (kind === 'fcstd' && imported) {
    const shells = triangleShells(zUp(mesh()), base);
    await writeCad(kind, { stepText: facetedStep(shells, { name: base }), base, app: 'PartCraft', t, download, say: (x) => status(x, true), fcstd: () => fcstdArchive(facetedBreps(shells), { label: base }) });
    return;
  }
  await writeCad(kind, { stepText: step, base, app: 'PartCraft', t, download, say: (x) => status(x, true), fallbacks: fallbackForms(kind, { mesh, base }),
    fcstd: kind === 'fcstd' ? () => fcstdArchive([{ name: base, brep }], { label: base }) : null });
}
