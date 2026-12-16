/* SPDX-License-Identifier: Apache-2.0 */
/**
 * file-pick.js — pick files, a folder (Studio's folder dialog, or the browser's) or drop files: the picker of Open many STEP
 * files (step-batch-ui.js) and of Several files (several-files-ui.js). Every file is handed on as { name, size, bytes() }.
 *
 *   filePicker({ accept, keep(name), host(), folderId, recurse(), buttons: { files, folder }, dataset: { files, folder, filesInput,
 *                folderInput }, onList(list), onEmptyFolder() }) → { bFiles, bFolder, filesIn, folderIn, fromDrop(fileList) }
 *     keep     which names a folder or a drop keeps (files picked one by one are all passed on)
 *     recurse  false = only the folder's own files, not its sub-folders
 */
import { el } from './ui-util.js';

/** A File (or a host file) as { name, size, bytes() }. */
export const fromFile = (f, name = f.name) => ({ name, size: f.size || 0, bytes: async () => (f.bytes ? f.bytes() : new Uint8Array(await f.arrayBuffer())) });

export function filePicker({ accept, keep, host = () => null, folderId, recurse = () => true, buttons, dataset, onList, onEmptyFolder = () => {} }) {
  const filesIn = el('input', { type: 'file', multiple: true, accept, className: 'visually-hidden', tabIndex: -1, 'aria-hidden': 'true', dataset: { [dataset.filesInput]: '' } });
  const folderIn = el('input', { type: 'file', multiple: true, className: 'visually-hidden', tabIndex: -1, 'aria-hidden': 'true', dataset: { [dataset.folderInput]: '' } });
  folderIn.setAttribute('webkitdirectory', '');
  const bFiles = el('button', { type: 'button', className: 'btn-line btn-xs-cc', dataset: { [dataset.files]: '' } }, el('i', { className: 'bi bi-files', 'aria-hidden': 'true' }), ' ', buttons.files);
  const bFolder = el('button', { type: 'button', className: 'btn-line btn-xs-cc', dataset: { [dataset.folder]: '' } }, el('i', { className: 'bi bi-folder2-open', 'aria-hidden': 'true' }), ' ', buttons.folder);
  const folderList = async (list) => { await onList(list); if (!list.length) onEmptyFolder(); };
  filesIn.addEventListener('change', async () => { const fs = [...filesIn.files].map((f) => fromFile(f)); filesIn.value = ''; await onList(fs); });
  folderIn.addEventListener('change', async () => {
    // webkitRelativePath starts with the folder's own name: two parts = a file of the folder itself
    const fs = [...folderIn.files].filter((f) => keep(f.name) && (recurse() || (f.webkitRelativePath || f.name).split('/').length <= 2)).map((f) => fromFile(f, f.webkitRelativePath || f.name));
    folderIn.value = '';
    await folderList(fs);
  });
  bFiles.addEventListener('click', () => filesIn.click());
  bFolder.addEventListener('click', async () => {
    const h = host();
    let folder = null;
    try { folder = h && h.pickFolder ? await h.pickFolder({ write: false, id: folderId }) : null; } catch { folder = null; }
    if (!folder) { folderIn.click(); return; }   // a browser without a folder picker: the plain folder input
    const rels = (await folder.list({ depth: recurse() ? 8 : 1 })).filter((n) => keep(n) && (recurse() || !n.includes('/'))).sort();
    await folderList(rels.map((rel) => ({ name: rel, size: 0, bytes: () => folder.read(rel) })));
  });
  const fromDrop = (files) => [...(files || [])].filter((f) => keep(f.name)).map((f) => fromFile(f));
  return { bFiles, bFolder, filesIn, folderIn, fromDrop };
}
