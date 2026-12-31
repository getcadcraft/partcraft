/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-project-ui.js — open a whole board project (MW.1423): a dropped folder or several files, one zip, or the project file (which asks for its
 * folder). The reading and the path rules are in kicad-project.js; the board itself is built by File > Open's own board importer
 * (importKicadBoard), which calls back here to place the part models: the project's files are the model set, so no second question is asked.
 *
 *   openProjectFile(mc, f)              a .zip or a .kicad_pro given to File > Open or dropped → true when it was handled here
 *   openDropped(mc, entries, files)     a dropped folder or several files → true when it was handled here
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as P from './part.js';
import * as PR from './kicad-project.js';
import * as MI from './meshimport.js';
import { getHost } from './host.js';
import { filePicker } from './file-pick.js';

const OK = () => [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']];
const baseName = (p) => String(p).slice(String(p).lastIndexOf('/') + 1);
const ZIP_WHY = { 'mesh.err.zip64': 'zip64', 'mesh.err.zip_encrypted': 'encrypted', 'mesh.err.zip_method': 'method', 'mesh.err.zip_cut': 'cut', 'mesh.err.too_big': 'big' };
const zipWhy = (err) => t('app.kicad.project.zip.' + (ZIP_WHY[err && err.code] || 'damaged'));
const cannot = (mc, name, text) => mc.ask({ log: 'error', title: t('app.kicad.cannot_open', { name }), text, buttons: OK() });
const fromPicked = (f) => ({ path: (PR.segments(f.name) || []).join('/'), size: f.size || 0, bytes: f.bytes });

export async function openProjectFile(mc, f) {
  if (/\.kicad_pro$/i.test(f.name)) { await askFolder(mc, f.name); return true; }
  if (f.size > MI.MAX_BYTES) { mc.status(t('app.kicad.project.zip.big'), true); return true; }
  let files, stepInside = false;
  try {
    const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer());   // a host file (host.js) or a File
    stepInside = [...MI.readZip(bytes).keys()].some((n) => /\.(step|stp)$/i.test(n));
    files = await PR.filesFromZip(bytes);
  } catch (err) {
    if (await mc.ST.addons?.openFromAddon(f)) return true;
    await cannot(mc, f.name, zipWhy(err)); return true;
  }
  if (PR.findProject(files).boards.length) { await openFiles(mc, files); return true; }
  if (await mc.ST.addons?.openFromAddon(f)) return true;   // an add-on that takes this zip comes before the STEP window
  if (stepInside && mc.ST.stepBatch) { mc.ST.stepBatch.dropped([f]); return true; }   // a zip of STEP files: Open many STEP files (not awaited: it stays open)
  mc.status(t('app.file.unknown_kind', { name: f.name }));
  await mc.fileHost.recent.refused(f);
  return true;
}

/** The dropped entries, folders walked with their sub-folders; only the files a project is made of are kept. */
async function walk(entries) {
  const out = [];
  const one = async (entry, depth) => {
    if (out.length >= PR.MAX_ENTRIES || depth > PR.MAX_DEPTH) return;
    const path = entry.fullPath.replace(/^\/+/, '');
    if (entry.isFile) {
      if (!PR.isWanted(path) || PR.isJunk(path)) return;
      const file = await new Promise((res, rej) => entry.file(res, rej));
      out.push({ path, size: file.size, bytes: async () => new Uint8Array(await file.arrayBuffer()) });
      return;
    }
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) return;
      for (const e of batch) await one(e, depth + 1);
    }
  };
  for (const e of entries) await one(e, 0);
  return out;
}

export async function openDropped(mc, entries, dropped) {
  const folder = entries.some((e) => e.isDirectory);
  let files;
  try {
    files = entries.length ? await walk(entries) : dropped.filter((f) => PR.isWanted(f.name)).map((f) => ({ path: f.name, size: f.size, bytes: async () => new Uint8Array(await f.arrayBuffer()) }));
  } catch (err) { mc.status(t('app.kicad.project.unreadable', { error: String(err && (err.message || err.name) || err).slice(0, 120) }), true); return true; }
  const found = PR.findProject(files);
  if (!found.boards.length) {
    if (found.project) { await askFolder(mc, baseName(found.project.path)); return true; }
    if (!folder) return false;
    mc.status(t('app.kicad.project.no_board'), true);
    return true;
  }
  if (!(await mc.confirmDiscard())) return true;
  await openFiles(mc, files);
  return true;
}

/** The project file alone: the board is next to it, so ask for the folder at once. */
async function askFolder(mc, proName) {
  let picked = null;
  const close = () => document.querySelector('[data-kicad-project]')?.closest('dialog')?.querySelector('button[data-key="cancel"]')?.click();
  const pick = filePicker({ accept: '.kicad_pro,.kicad_pcb,.step,.stp,.wrl,.x3d', keep: (n) => PR.isWanted(n) && !PR.isJunk(n), folderId: 'kicad-project', recurse: () => true,
    buttons: { files: t('app.kicad.models.files'), folder: t('app.kicad.project.choose') },
    dataset: { files: 'kicadProjectFiles', folder: 'kicadProjectFolder', filesInput: 'kicadProjectFilesInput', folderInput: 'kicadProjectFolderInput' },
    host: () => getHost({ app: 'partcraft' }),
    onList: async (list) => { picked = list; close(); } });
  const body = el('div', { dataset: { kicadProject: '' } }, el('p', {}, t('app.kicad.project.ask_folder', { name: proName })),
    el('div', { className: 'd-flex gap-2 flex-wrap' }, pick.bFolder, pick.folderIn));
  await mc.ask({ title: t('app.kicad.project.title', { name: proName }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
  if (!picked) return;
  const files = picked.map(fromPicked);
  if (!PR.findProject(files).boards.length) { await cannot(mc, proName, t('app.kicad.project.no_board')); return; }
  await openFiles(mc, files, { prefer: proName });
}

async function chooseBoard(mc, boards) {
  if (boards.length === 1) return boards[0];
  let at = 0;
  const list = el('div', { dataset: { kicadBoards: '' } }, el('p', {}, t('app.kicad.project.which_text', { n: boards.length })),
    ...boards.slice(0, 50).map((b, i) => {
      const radio = el('input', { type: 'radio', name: 'pc-kicad-board', checked: i === 0, value: String(i) });
      radio.addEventListener('change', () => { at = i; });
      return el('label', { className: 'pc-check d-block' }, radio, ' ' + b.file.path);
    }));
  const a = await mc.ask({ title: t('app.kicad.project.which'), body: list, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['open', t('app.kicad.project.open'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return a === 'open' ? boards[at] : null;
}

async function openFiles(mc, files, { prefer = '' } = {}) {
  const board = await chooseBoard(mc, PR.findProject(files, { prefer }).boards);
  if (!board) return;
  let file;
  try {
    const bytes = await board.file.bytes();
    if (bytes.length > MI.MAX_BYTES) { await cannot(mc, board.name, t('app.kicad.project.zip.big')); return; }
    file = new File([bytes], board.name);
  } catch (err) { await cannot(mc, board.name, err && ZIP_WHY[err.code] ? zipWhy(err) : String(err && err.message || err)); return; }
  const models = files.filter((f) => PR.isModel(f.path) && !PR.isJunk(f.path)).map((f) => ({ name: f.path, size: f.size, bytes: f.bytes }));
  await mc.importKicadBoard(file, { project: project(mc, file, models, PR.makeResolver(files, board.root)) });
}

/** What the board importer calls back: build() the part, models() again after copper layers, report() at the end. */
function project(mc, file, files, resolve) {
  const { ST, ui, ask, status, commit, built, renderAll, openText, exitSketch, endPick } = mc;
  let KM, K, board, got = null, unit = 2.54, thick = 0;
  const load = async (b, u) => {
    KM ||= await import('./kicad-models.js');
    ui.busy.hidden = false; ui.busyText.textContent = t('app.kicad.models.reading');
    thick = b.layers ? b.tBoard + 2 * b.tCopper : b.thickness;
    try { return await KM.loadModels(b, files, { vrmlUnit: u, thickness: thick, resolve, missingKey: 'kicad.project.why.missing' }); } finally { ui.busy.hidden = true; }
  };
  const place = (label) => commit(label, () => {
    const np = K.boardPart(board, { name: ST.part.name, models: got.models });
    ST.part.features = np.features; ST.part.params = np.params; ST.part.seq = np.seq; ST.part.rollback = null; ST.sel = null; ST.pick = null;
  });
  const settle = async () => { await built(); renderAll(); ST.view.view('iso'); };
  return {
    files, resolve,   // MW.1644: the assembly route reads the models itself
    async reportAssembly(asm, made) { await report(made, asm); },
    async build(made) {
      K = await import('./kicad.js');
      board = made.board;
      made.report = made.report.filter((l) => l !== t('kicad.note.no_models'));
      got = await load(board, unit);
      await built();   // the part in front may still be building: it cannot be put in a tab until then
      const empty = P.newPart(made.part.name);
      await openText(P.toJSON(empty), made.part.name);
      if (ST.mode === 'assembly' || ST.part.features.length || ST.part.name !== empty.name) return false;   // the open was refused
      if (ST.mode === 'sketch') exitSketch();
      if (ST.mode === 'pick') endPick();
      place(t('app.undo.kicad_project'));
      await settle();
      return true;
    },
    /** Copper layers move the back face: the models are placed again at that thickness. */
    async models(b) { got = await load(b, unit); return got.models; },
    report: (made) => report(made),
  };
  async function report(made, asm = null) {
    if (asm) { got = asm.got; unit = asm.unit; KM ||= await import('./kicad-models.js'); }
    const why = (b) => b.ref + ' (' + t(b.why.key, b.why.vars || {}) + ')';
    const unitKeys = { 2.54: 'app.kicad.models.unit_254', 1: 'app.kicad.models.unit_1', 25.4: 'app.kicad.models.unit_254b' };
    for (;;) {
      if (!got.placed.length && !got.boxes.length) break;   // a board with no parts: nothing to report
      const by = (how) => got.placed.filter((r) => got.how.get(r) === how);
      const path = by('path'), name = by('name');
      status(t('app.kicad.project.done', { name: file.name, path: path.length, byname: name.length, boxes: got.boxes.length }), true);
      const lines = [
        ...(path.length ? [t('app.kicad.project.from_path', { n: path.length, list: path.join(', ') })] : []),
        ...(name.length ? [t('app.kicad.project.from_name', { n: name.length, list: name.join(', ') })] : []),
        ...(got.boxes.length ? [t('app.kicad.project.boxes', { n: got.boxes.length, list: got.boxes.map(why).join('; ') })] : []),
        ...got.notes.map((n) => t(n.key, n.vars || {})),
      ];
      const hasV = got.byKind.vrml > 0 || got.notes.some((n) => /vrml|too_/.test(n.key));
      if (hasV) lines.push(t('app.kicad.models.unit_text', { mm: unit }));
      const body = el('div', { dataset: { kicadProjectReport: '' } }, ...lines.map((l) => el('p', {}, l)));
      const unitBtns = hasV ? KM.VRML_UNITS.filter((u) => u !== unit).map((u) => ['unit' + u, t(unitKeys[u]), 'pc-btn btn-line btn-xs-cc']) : [];
      const a = await ask({ title: t('app.kicad.models.report_title', { name: file.name }), body, buttons: [...unitBtns, ...OK()] });
      const u = typeof a === 'string' && /^unit/.test(a) ? Number(a.slice(4)) : 0;
      if (!u) break;
      try { got = asm ? await asm.models(null, u) : await load(made.board, u); } catch (err) { status(String(err && err.message ? err.message : err), true); break; }
      unit = u;
      if (!asm) { place(t('app.undo.kicad_models_unit')); await settle(); }
    }
  }
}
