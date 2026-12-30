#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-keep-words.mjs — writes the words of "keep the middle" (a pocket that leaves a solid offcut instead of chips) into
 * PartCraft's lang/en.json (with their @context lines) and lang/es-MX.json (the draft). `--check`: exit 1 when out of step.
 *   node tools/partcraft-test/cam-keep-words.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** key → [English, es-MX draft, context for translators] */
const W = {
  'mfg.param.middle': ['Middle of the pocket', 'Centro de la cajera', 'Pocket parameter: what happens to the material in the middle.'],
  'mfg.choice.middle.chips': ['Cut to chips', 'Convertir en viruta', 'Choice of "Middle of the pocket": clear all of it.'],
  'mfg.choice.middle.keep': ['Keep as an offcut', 'Conservar como recorte', 'Choice of "Middle of the pocket": cut only round it, so it comes out in one piece.'],
  'mfg.keep.note': ['Only for openings cut right through. The tool cuts one groove along the walls and the middle stays in one piece, held by tabs. Break it out after the program ends.', 'Solo para aberturas pasantes. La herramienta corta una ranura junto a las paredes y el centro queda en una pieza, sujeto por puentes. Sepáralo al terminar el programa.', 'Note under "Middle of the pocket". Tabs are small bridges of material left uncut.'],
  'mfg.keep.warn.part_way': ['The cut in {what} stops part way, so there is no offcut to keep: it is cleared as usual.', 'El corte en {what} no atraviesa, así que no hay recorte que conservar: se vacía como siempre.', 'Warning; {what} names the pocket.'],
  'mfg.keep.warn.none': ['{what} is too narrow for this tool to leave a middle: it is cleared as usual.', '{what} es demasiado angosta para que esta herramienta deje un centro: se vacía como siempre.', 'Warning; {what} names the pocket.'],
  'mfg.keep.warn.short': ['The groove in {what} is too short for these tabs: it is cleared as usual. Use fewer or narrower tabs to keep the middle.', 'La ranura en {what} es demasiado corta para estos puentes: se vacía como siempre. Usa menos puentes o más angostos para conservar el centro.', 'Warning; {what} names the pocket.'],
  'mfg.keep.warn.small_tabs': ['{what} is small, so its middle is held by smaller tabs than set (tabs: {n}, width {width} mm). Check they will hold.', '{what} es pequeña, así que su centro queda sujeto por puentes menores que los indicados (puentes: {n}, ancho {width} mm). Comprueba que aguanten.', 'Safety warning; {what} names the pocket, {n} a count, {width} millimetres.'],
  'mfg.keep.warn.zero': ['The work zero is on the middle of {what}, which comes out. You cannot set the zero there again afterwards: choose an origin on the material that stays.', 'El cero de pieza está en el centro de {what}, que se desprende. Después no podrás volver a fijar el cero ahí: elige un origen en el material que queda.', 'Warning; {what} names the pocket. Work zero = the origin of the machine program.'],
  'mfg.param.min_middle': ['Smallest middle to keep (0 = by material)', 'Centro mínimo a conservar (0 = según el material)', 'Pocket parameter: a narrower middle is cut to chips. mm.'],
  'mfg.keep.min_note': ['By material ({material}): {width}. A starting figure: type your own if a smaller or larger piece is worth having.', 'Según el material ({material}): {width}. Es una cifra inicial: escribe la tuya si te sirve una pieza menor o mayor.', 'Note under "Smallest middle to keep"; {material} a material name, {width} e.g. 2 mm.'],
  'mfg.keep.warn.narrow': ['The middle of {what} would be narrower than {width} mm, the smallest to keep: it is cleared as usual.', 'El centro de {what} sería más angosto que {width} mm, el mínimo a conservar: se vacía como siempre.', 'Warning; {what} names the pocket, {width} millimetres.'],
  'mfg.keep.warn.loose': ['No tabs: the middle of {what} comes loose while the tool is still cutting and can be thrown.', 'Sin puentes: el centro de {what} se suelta mientras la herramienta sigue cortando y puede salir lanzado.', 'Safety warning; {what} names the pocket.'],
  'mfg.op.kept': ['Kept as offcut', 'Conservado como recorte', 'Row of an operation\'s figures: volume of material left in one piece.'],
  'mfg.param.groove_width': ['Groove width (× tool)', 'Ancho de ranura (× herramienta)', 'Pocket parameter when the middle is kept: width of the groove as a multiple of the tool diameter.'],
  'mfg.param.groove_step': ['Groove step-down (0 = as above)', 'Bajada en la ranura (0 = como arriba)', 'Pocket parameter when the middle is kept: depth per pass in the groove; 0 uses the normal step-down.'],
  'mfg.param.keep_beyond': ['Clear only this far from the part (0 = all)', 'Desbastar solo hasta esta distancia de la pieza (0 = todo)', '3D roughing parameter: width of the band cleared around the part; the rest of the stock stays whole.'],
  'mfg.keep.beyond_note': ['Stock farther out stays in one piece as an offcut. Needs at least 1 mm of stock below the lowest cut to hold it to the part.', 'El material más alejado queda en una pieza como recorte. Necesita al menos 1 mm de material bajo el corte más bajo para que siga unido a la pieza.', 'Note under the 3D roughing distance.'],
  'mfg.keep.warn.no_base': ['Less than 1 mm of stock below the lowest cut: the offcut could break away, so all the stock is cleared. Add stock at the bottom to keep it.', 'Hay menos de 1 mm de material bajo el corte más bajo: el recorte podría soltarse, así que se desbasta todo. Agrega material abajo para conservarlo.', 'Safety warning in 3D roughing.'],
  'mfg.keep.warn.widened': ['The cleared band was widened to {width} mm so the tool fits in it.', 'La franja desbastada se amplió a {width} mm para que quepa la herramienta.', 'Warning; {width} is in millimetres.'],
  'mfg.blocks.label': ['Blocks you have, in mm, one a line: X x Y x Z', 'Bloques que tienes, en mm, uno por línea: X x Y x Z', 'Label of the list of stock blocks in Setup. x stands for "by".'],
  'mfg.blocks.use': ['Use the smallest that fits', 'Usar el menor en que quepa', 'Button: set the stock to the smallest listed block that holds the part.'],
  'mfg.blocks.none_read': ['No block could be read. Type one a line, like 100 x 80 x 20.', 'No se pudo leer ningún bloque. Escribe uno por línea, como 100 x 80 x 20.', 'Status line.'],
  'mfg.blocks.none_fits': ['None of the listed blocks holds the part with the margins set.', 'En ninguno de los bloques cabe la pieza con los márgenes indicados.', 'Status line.'],
  'mfg.blocks.used': ['Stock set to {size}.', 'Material ajustado a {size}.', 'Status line; {size} is the block, e.g. 100 × 80 × 20 mm.'],
};

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/lang');
const check = process.argv.includes('--check');
let stale = 0;
for (const [file, i] of [['en.json', 0], ['es-MX.json', 1]]) {
  const p = path.join(DIR, file), text = fs.readFileSync(p, 'utf8'), j = JSON.parse(text);
  for (const [k, v] of Object.entries(W)) { j[k] = v[i]; if (i === 0) j['@context'][k] = v[2]; }
  // the files are two-space JSON with a few plural entries on one line: those stay on one line, the others stay open
  const inline = new Set([...text.matchAll(/^  ("(?:[^"\\]|\\.)*"): \{ ".*$/gm)].map((m) => m[1]));
  const next = JSON.stringify(j, null, 2).replace(/^  ("(?:[^"\\]|\\.)*"): \{\n([\s\S]*?)\n  \}/gm,
    (all, key, body) => (inline.has(key) ? `  ${key}: { ${body.trim().split(/\n\s+/).join(' ')} }` : all)) + '\n';
  if (next === text) continue;
  stale++;
  if (!check) fs.writeFileSync(p, next);
}
console.log(stale ? `${stale} file(s) ${check ? 'out of step' : 'written'}` : 'in step');
process.exit(check && stale ? 1 : 0);
