/* SPDX-License-Identifier: Apache-2.0 */
/** kicad-asm-fixture.mjs — a board of our own for MW.1644: a rounded 40 × 30 outline, a round drill, an oval drill, a round pin used four times
 *  (P1 … P4, one of them on the back), once at scale 2 (S1), a box model (J1) and a part with no model (X1). */
import { boxStep, cylinderStep } from './kicad-step-fixture.mjs';

const c = 5 * (1 - Math.SQRT1_2);
const arc = (a, m, b) => `  (gr_arc (start ${a}) (mid ${m}) (end ${b}) (layer "Edge.Cuts"))`;
const line = (a, b) => `  (gr_line (start ${a}) (end ${b}) (layer "Edge.Cuts"))`;
const fp = (ref, x, y, model, { rot = 0, back = false, scale = 1 } = {}) => `  (footprint "Demo:${ref}" (layer "${back ? 'B' : 'F'}.Cu") (at ${x} ${y} ${rot})
    (property "Reference" "${ref}" (at 0 0)) (fp_rect (start -1 -1) (end 1 1) (layer "${back ? 'B' : 'F'}.CrtYd"))${model ? `
    (model "${model}" (offset (xyz 0 0 0)) (scale (xyz ${scale} ${scale} ${scale})) (rotate (xyz 0 0 0)))` : ''})`;

export const asmBoard = `(kicad_pcb (version 20221018) (general (thickness 1.6))
${line('5 0', '35 0')}
${arc('35 0', `${40 - c} ${c}`, '40 5')}
${line('40 5', '40 25')}
${arc('35 30', `${40 - c} ${30 - c}`, '40 25')}
${line('35 30', '5 30')}
${arc('5 30', `${c} ${30 - c}`, '0 25')}
${line('0 25', '0 5')}
${arc('0 5', `${c} ${c}`, '5 0')}
  (footprint "Demo:H" (layer "F.Cu") (at 8 8) (pad "" np_thru_hole circle (at 0 0) (size 3 3) (drill 3)))
  (footprint "Demo:O" (layer "F.Cu") (at 30 22 30) (pad "" np_thru_hole oval (at 0 0 30) (size 4 2) (drill oval 4 2)))
${fp('P1', 15, 8, 'm/pin.step')}
${fp('P2', 20, 8, 'm/pin.step', { rot: 90 })}
${fp('P3', 25, 8, 'm/pin.step')}
${fp('P4', 15, 15, 'm/pin.step', { back: true, rot: 45 })}
${fp('S1', 20, 15, 'm/pin.step', { scale: 2 })}
${fp('J1', 10, 22, 'm/conn.step', { rot: 30 })}
${fp('X1', 30, 8)})`;

export const PIN = cylinderStep('pin', 0.5, 3), CONN = boxStep('conn', [-2, -1, 0], [2, 1, 5]);
export const asmFiles = () => [['pin.step', PIN], ['conn.step', CONN]].map(([name, text]) => { const b = new TextEncoder().encode(text); return { name, size: b.length, bytes: async () => b }; });
export const ASM_PROJECT = () => [['demo.kicad_pro', '{}'], ['demo.kicad_pcb', asmBoard], ['m/pin.step', PIN], ['m/conn.step', CONN]];
