/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-asm-ui.js — MW.1644: open a circuit board as an assembly: the question "Open as", the assembly made from the board and its models
 * (kicad-asm.js), and placing models picked afterwards. File > Open's board importer (drawing-export-ui.js importKicadBoard) calls it.
 *
 *   askOpenAs({ ask }, name)  → 'asm' | 'part' | null (cancelled)
 *   boardAssembly(host, board, name, source) → { open(), place(label), load(board) , got() } ; host = { ST, ui, ask, status, openText, commitAsm,
 *     asmBuilt }; source = { files, resolve, missingKey } for the models, or null until some are picked
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as A from './assembly.js';
import { tp } from './kicad-asm-words.js';
import { fillBoardAssembly, EXACT_DRILL_LIMIT } from './kicad-asm.js';

/** The one new choice on the way in: as an assembly (the start value) or as one part. */
export async function askOpenAs({ ask }, name) {
  let as = 'asm';
  const radio = (value, key) => {
    const i = el('input', { type: 'radio', name: 'pc-board-open-as', value, checked: value === as, dataset: { boardAs: value } });
    i.addEventListener('change', () => { as = value; });
    return el('label', { className: 'pc-check d-block' }, i, ' ' + tp(key));
  };
  const body = el('div', { dataset: { boardOpenAs: '' } }, el('p', {}, tp('kicad.asm.open_as')), radio('asm', 'kicad.asm.as_assembly'), radio('part', 'kicad.asm.as_part'));
  const a = await ask({ title: tp('kicad.asm.ask_title', { name }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['open', tp('kicad.asm.open'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return a === 'open' ? as : null;
}

export function boardAssembly(host, board, name, source = null) {
  const { ST, ui, openText, commitAsm, asmBuilt } = host;
  let src = source, got = null, unit = 2.54;
  const thickness = () => (board.layers ? board.tBoard + 2 * board.tCopper : board.thickness);
  const load = async () => {
    if (!src) { got = null; return null; }
    const KM = await import('./kicad-models.js');
    ui.busy.hidden = false; ui.busyText.textContent = t('app.kicad.models.reading');
    try { got = await KM.loadModels(board, src.files, { vrmlUnit: unit, thickness: thickness(), resolve: src.resolve || null, missingKey: src.missingKey, unplaced: true }); } finally { ui.busy.hidden = true; }
    return got;
  };
  /** The board and its components into the open assembly, as one undo step. */
  const place = async (label) => {
    const made = commitAsm(label, () => fillBoardAssembly(ST.asm, board, got));
    await asmBuilt();
    ST.view.view('iso');
    return made;
  };
  return {
    get got() { return got; },
    get unit() { return unit; },
    limits() {
      const lines = [tp('kicad.asm.limits', { placed: 300, tris: 500000 })];
      if (board.holes.length > EXACT_DRILL_LIMIT) lines.push(tp('kicad.asm.many_drills', { n: board.holes.length, limit: EXACT_DRILL_LIMIT }));
      return lines;
    },
    /** New models (picked, or another VRML unit): read, then the assembly is filled again. */
    async models(source2, vrmlUnit = unit) { if (source2) src = source2; unit = vrmlUnit; await load(); await place(tp('kicad.asm.undo_models')); return got; },
    /** Copper layers moved the back face: everything is placed again. */
    async layers(label) { await load(); await place(label); },
    /** Into an empty assembly of its own, so one Undo leaves it empty. → false when the open was refused. */
    async open() {
      await load();
      await host.built();   // the part in front may still be building (Exact Solids loading): it cannot be put in a tab until then
      const empty = A.newAssembly(name);
      await openText(A.toJSON(empty), name + '.partcraft-asm.json');
      if (ST.mode !== 'assembly' || !ST.asm || ST.asm.name !== empty.name || ST.asm.instances.length) return false;
      const made = await place(tp('kicad.asm.undo'));
      host.status(tp('kicad.asm.opened', { name, models: made.models, boxes: made.boxes }));
      return true;
    },
  };
}
