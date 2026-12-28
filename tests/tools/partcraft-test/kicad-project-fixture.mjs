/* SPDX-License-Identifier: Apache-2.0 */
/** kicad-project-fixture.mjs — a board project of our own (MW.1423): two parts that name two different conn.step files by project path, one part
 *  named through a library variable, one whose file is nowhere. Used by test-kicad-project.mjs and browser-kicad-project.mjs. */
import { boxStep } from './kicad-step-fixture.mjs';

const fp = (ref, x, y, model) => `  (footprint "Demo:${ref}" (layer "F.Cu") (at ${x} ${y})
    (property "Reference" "${ref}" (at 0 0)) (fp_rect (start -2 -1) (end 2 1) (layer "F.CrtYd"))
    (model "${model}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`;

export const BOARD = `(kicad_pcb (version 20221018) (general (thickness 1.6))
  (gr_rect (start 0 0) (end 60 40) (layer "Edge.Cuts"))
${fp('J1', 10, 10, '\\${KIPRJMOD}/models/a/conn.step'.slice(1))}
${fp('J2', 30, 10, '\\${KIPRJMOD}\\\\models\\\\b\\\\Conn.STEP'.slice(1))}
${fp('U1', 10, 30, '\\${MYPARTS}/pkg.3dshapes/chip.wrl'.slice(1))}
${fp('X1', 30, 30, '\\${MYPARTS}/pkg.3dshapes/nowhere.step'.slice(1))})`;

export const SIZE_A = 2 * 2 * 3, SIZE_B = 4 * 2 * 5, SIZE_CHIP = 3 * 2 * 1;   // model volumes, mm³
export const PROJECT = () => [
  ['demo.kicad_pro', '{}'],
  ['demo.kicad_pcb', BOARD],
  ['models/a/conn.step', boxStep('conn-a', [-1, -1, 0], [1, 1, 3])],
  ['models/b/conn.step', boxStep('conn-b', [-2, -1, 0], [2, 1, 5])],
  ['libs/pkg.3dshapes/chip.step', boxStep('chip', [-1.5, -1, 0], [1.5, 1, 1])],
];
