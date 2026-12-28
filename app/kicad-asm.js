/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-asm.js — a circuit board opened as an assembly (MW.1644). DOM-free; tools/partcraft-test/test-kicad-asm.mjs drives it in Node.
 * The assembly holds a Board part (the board alone, its outline and drills as true sketch curves), one part per distinct model file and
 * scale placed once per reference, and a box part for each reference without a model.
 *
 *   fillBoardAssembly(asm, board, got, { words }) → { models, boxes, drills, faceted }   replaces everything in `asm`
 *     got = loadModels(board, files, { unplaced: true }) of kicad-models.js, or null for boxes only
 */
import * as A from './assembly.js';
import * as P from './part.js';
import * as K from './kicad.js';

/** The most drills (round holes and slots) a board part is built with on the Exact Solids kernel. Above it the board is built as
 *  triangles: the exact face with its holes takes time that grows with the square of their number (about 45 s at 1,000). */
export const EXACT_DRILL_LIMIT = 1000;

const BOARD_NAME = 'Board';   // i18n-ignore: a part name saved in the file (data)

/** A model of `got.defs` as a part: one import step, its exact solids kept when the file gave them. */
function modelPart(def, name) {
  const part = P.newPart(name);
  const f = P.addFeature(part, 'import', { file: def.file, mesh: def.mesh, units: 'mm', up: 'z', op: 'add', ...(def.topo ? { topo: def.topo, topoKey: P.meshKey(def.mesh) } : {}), ...(def.solids ? { solids: def.solids } : {}), ...(def.fcol ? { fcol: def.fcol } : {}) });
  f.name = name;
  return part;
}

export function fillBoardAssembly(asm, board, got = null) {
  asm.parts = {}; asm.instances = []; asm.joints = [];
  const thickness = board.layers ? board.tBoard + 2 * board.tCopper : board.thickness;
  const drills = board.holes.length;
  const bp = K.boardPart(board, { name: BOARD_NAME, components: false });
  if (drills > EXACT_DRILL_LIMIT) bp.kernel = 'mesh';
  A.insertPart(asm, bp).name = BOARD_NAME;
  const used = new Set([BOARD_NAME.toLowerCase()]);
  const unique = (n) => { let name = n, k = 2; while (used.has(name.toLowerCase())) name = n + ' (' + k++ + ')'; used.add(name.toLowerCase()); return name; };
  const pids = new Map();   // the model's key → the part it is stored as
  let models = 0, boxes = 0;
  for (const p of board.parts) {
    const m = got && got.models.get(p.ref);
    let inst;
    if (m) {
      const pid = pids.get(m.key);
      if (pid) inst = A.insertPart(asm, null, { pid, place: m.place });
      else {
        const def = got.defs.get(m.key);
        inst = A.insertPart(asm, modelPart(def, unique(def.file.replace(/\.(step|stp|wrl|x3d)$/i, '') || p.ref)), { place: m.place });
        pids.set(m.key, inst.part);
      }
      models++;
    } else {
      inst = A.insertPart(asm, K.boxPart(p, thickness, unique(p.ref)));
      boxes++;
    }
    inst.name = p.ref;
  }
  return { models, boxes, drills, faceted: drills > EXACT_DRILL_LIMIT };
}
