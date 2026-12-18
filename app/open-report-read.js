/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-report-read.js — the Open report of a file's bytes, without the page (MW.391; DOM-free: the command line and the assistant tool use it).
 *   reportOfFile(bytes, name, { t }) → report   reads with the app's own readers (STL, OBJ, 3MF, STEP, B-rep, .3dm, DXF as a sketch), repairs as opening does and reports
 *   formatOf(name) → 'stl' | 'obj' | 'ply' | '3mf' | 'step' | 'brep' | '3dm' | 'dxf' | null
 * A format the readers here do not open throws an Error whose message says which ones do.
 */
import * as MI from './meshimport.js';
import { reportFromImport, reportFromDxf } from './open-report.js';

export const formatOf = (name) => { const m = /\.(stl|obj|ply|3mf|step|stp|brep|3dm|dxf|nas|bdf|dat)$/i.exec(name || ''); return m ? (m[1].toLowerCase() === 'stp' ? 'step' : /^(bdf|dat)$/i.test(m[1]) ? 'nas' : m[1].toLowerCase()) : null; };

/** A mesh-like file read and repaired as File > Open does it → { read, fixed } (MW.950: the command line converts from it). */
export async function meshOf(bytes, name) {
  const kind = formatOf(name);
  let read;
  if (kind === 'step') read = MI.meshFromStep((await import('./step/read.js')).readStep(bytes));
  else if (kind === 'brep') read = { ...MI.meshFromStep((await import('./brep-file/read.js')).readBrep(bytes)), format: 'brep', unit: null };
  else if (kind === '3dm') read = (await import('./mesh3dm.js')).meshFrom3dm(bytes);
  else if (kind === 'nas') {
    const NP = await import('./nas-part.js'), nas = NP.readNas(bytes), sealed = nas.nas.solids ? MI.sealedMesh(nas) : null;
    return { read: nas, fixed: sealed?.report.closed ? sealed : MI.repairMesh(nas, sealed ? { gap: 1e-7 } : {}) };
  } else if (kind && kind !== 'dxf') read = await MI.readMeshFile(bytes, name);
  else throw new Error('this command reads STL, OBJ, PLY, 3MF, STEP, B-rep, 3DM and DXF files');   // i18n-ignore: error for the command line and the assistant tool; the Open report window does not use this reader
  return { read, fixed: MI.repairMesh(read) };
}

export async function reportOfFile(bytes, name, { t = null } = {}) {
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  const kind = formatOf(name);
  if (kind === 'dxf') {   // as File > Open DXF does with its first choices: every shown layer, the file's unit
    const DS = await import('./dxf-sketch.js');
    const { model } = DS.dxfModelOf(bytes), info = DS.describeDxf(model);
    const layers = info.layers.filter((l) => !l.hidden).map((l) => l.name);
    const { report: rep } = DS.importSketch(model, { unit: 'auto', layers, join: 0.01, openToConstruction: false });
    return reportFromDxf({ name, size: bytes.length, info, rep, off: info.layers.filter((l) => l.hidden), t: t || ((k, v) => `${k} ${JSON.stringify(v || {})}`) });
  }
  if (kind === 'nas') {
    const NP = await import('./nas-part.js'), nas = NP.readNas(bytes), sealed = nas.nas.solids ? MI.sealedMesh(nas) : null, mended = sealed?.report.closed ? sealed : MI.repairMesh(nas, sealed ? { gap: 1e-7 } : {});
    const words = t || ((k, v) => `${k} ${JSON.stringify(v || {})}`);
    return NP.addNasReport(reportFromImport({ name, size: bytes.length, read: nas, rep: mended.report, t, lines: MI.reportLines(mended.report, []) }), nas.nas, words);
  }
  const { read, fixed } = await meshOf(bytes, name);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], P = fixed.positions;
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < lo[k]) lo[k] = P[i + k]; if (P[i + k] > hi[k]) hi[k] = P[i + k]; }
  const s = MI.UNITS[read.unit || 'mm'] || 1, o = fixed.report.openAt;
  return reportFromImport({ name, size: bytes.length, read, rep: fixed.report, t,
    lines: MI.reportLines(fixed.report, read.notes).filter((l) => !(kind === 'step' || kind === 'brep') || l.key !== 'mesh.rep.welded'),
    box: [0, 1, 2].map((k) => hi[k] - lo[k]), mmPerUnit: read.unit || kind === 'step' || kind === 'brep' ? s : null, where: o ? { x: o[0], y: o[1], z: o[2] } : null });
}
