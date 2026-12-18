/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nas-ui.js — Simulation: "Save mesh (.bdf)", the study's solid mesh as NASTRAN bulk data (nas-worker.js).
 *   meshBlock(host, K, el, st, study) → the panel's block · exportStudyMesh(host, study)
 */
import { simJob } from './sim.js';
import { baseName } from './sim-ui.js';
import { t } from './i18n.js';

export function meshBlock(host, K, el, st, study) {
  if (!st || st.kind === 'flow') return el('div', { hidden: true });
  return el('div', { className: 'pc-block', dataset: { nasBlock: '1' } },
    el('div', { className: 'pc-actions' }, K.btn(t('nas.study.save'), () => exportStudyMesh(host, study), 'pc-btn btn-line btn-xs-cc', { dataset: { nasSave: '1' } })),
    el('p', { className: 'pc-note' }, t('nas.study.note')));
}

export async function exportStudyMesh(host, study) {
  const st = study();
  // loads and supports are not needed to mesh a part: only an exact part and a mesh of a size the mesher takes
  const { job, problems } = st ? simJob(st, host.regen, { env: host.study('environment') || null }) : { job: null, problems: [] };
  if (!job) { host.status(problems[0] || t('study.ws.nothing'), true); return; }
  job.title = String(host.part.name || 'Part');
  host.status(t('nas.study.writing'), true);
  const w = host.computeWorker(['nas-worker.js'], { name: 'PartCraft mesh file' });   // i18n-ignore: a worker's name
  try {
    const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer);
    const r = await w.call('nasStudy', job, { transfer: tr });
    const file = baseName(host) + '.bdf';
    host.downloadBlob(file, new Blob([r.text], { type: 'text/plain' }), 'text/plain');
    host.status(t('nas.saved.solid', { file, nodes: r.nodes, elements: r.elements }));
  } catch (e) { host.status(t('study.ws.failed', { msg: e && e.message ? e.message : String(e) }), true); }
  finally { w.terminate(); }
}
