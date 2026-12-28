/* SPDX-License-Identifier: Apache-2.0 */
/** step-asm-fixture.mjs — hand-made assembly STEP files, made from the fixtures (MW.1170: Open a STEP file as an assembly). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../fixtures/step');
const text = (n) => fs.readFileSync(path.join(FIX, n), 'latin1');
const bytes = (s) => new TextEncoder().encode(s);
const append = (src, lines) => src.replace(/ENDSEC;\s*END-ISO-10303-21;\s*$/, () => lines.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n');
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('fixture changed: ' + a); return s.replace(a, () => b); };

/** A product with its own shape representation holding `items`; ids n … n+5 (PD = n+2, representation = n+4). */
const product = (n, name, items) => [
  `#${n} = PRODUCT('${name}','${name}','',(#8));`,
  `#${n + 1} = PRODUCT_DEFINITION_FORMATION('','',#${n});`,
  `#${n + 2} = PRODUCT_DEFINITION('design','',#${n + 1},#9);`,
  `#${n + 3} = PRODUCT_DEFINITION_SHAPE('','',#${n + 2});`,
  `#${n + 4} = SHAPE_REPRESENTATION('',(${items}),#27);`,
  `#${n + 5} = SHAPE_DEFINITION_REPRESENTATION(#${n + 3},#${n + 4});`];
/** child representation placed in the parent's at `to`, plus its usage record; ids n … n+2. */
const place = (n, childRep, parentRep, to, childPd, parentPd) => [
  `#${n} = ITEM_DEFINED_TRANSFORMATION('','',#11,#${to});`,
  `#${n + 1} = ( REPRESENTATION_RELATIONSHIP('','',#${childRep},#${parentRep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(#${n}) SHAPE_REPRESENTATION_RELATIONSHIP() );`,
  `#${n + 2} = NEXT_ASSEMBLY_USAGE_OCCURRENCE('${n}','','',#${parentPd},#${childPd},$);`];
const at = (n, x) => [`#${n + 1} = CARTESIAN_POINT('',(${x},0.,0.));`, `#${n} = AXIS2_PLACEMENT_3D('',#${n + 1},#13,#14);`];

/**
 * A sub-assembly two deep: Pegboard > Frame (placed twice, 300 mm apart in x) > Left > Plate once + Peg twice.
 * `names` renames Plate, Peg, Frame, Left as they are written in the file (already STEP-escaped).
 */
export function deepAssembly({ plate = 'Plate', peg = 'Peg', frame = 'Frame', left = 'Left' } = {}) {
  let s = text('assembly.step');
  for (const [rec, a] of [['#377', '#40,#10'], ['#494', '#389,#10'], ['#500', '#389,#10']]) {
    const i = s.indexOf(rec + ' = '); const j = s.indexOf(a + ')', i);
    if (i < 0 || j < 0) throw new Error('fixture changed: ' + rec);
    s = s.slice(0, j) + a.replace('#10', '#9004') + s.slice(j + a.length);
  }
  for (const [n, child] of [[380, 35], [497, 384], [503, 384]]) s = s.replace(new RegExp(`(#${n} = NEXT_ASSEMBLY_USAGE_OCCURRENCE\\('[^']*','[^']*','',)#5,#${child},`), `$1#9002,#${child},`);
  s = swap(s, "SHAPE_REPRESENTATION('',(#11,#15,#19,#23),#27)", "SHAPE_REPRESENTATION('',(#11,#15,#19,#23,#9040),#27)");
  s = s.replace("PRODUCT('Plate','Plate'", () => `PRODUCT('${plate}','${plate}'`).replace("PRODUCT('Peg','Peg'", () => `PRODUCT('${peg}','${peg}'`);
  return bytes(append(s, [
    ...product(9000, left, '#11,#15,#19,#23'),
    ...product(9010, frame, '#11'),
    ...at(9040, '300.'),
    ...place(9020, 9004, 9014, 11, 9002, 9012),
    ...place(9023, 9014, 10, 11, 9012, 5),
    ...place(9026, 9014, 10, 9040, 9012, 5)]));
}

/** One product placed three times: assembly.step with the Plate's solid gone and a third Peg. */
export function pegThrice() {
  let s = text('assembly.step');
  s = s.replace(/#41 = MANIFOLD_SOLID_BREP\('',#42\);/, "#41 = CARTESIAN_POINT('',(0.,0.,0.));");
  s = swap(s, "SHAPE_REPRESENTATION('',(#11,#15,#19,#23),#27)", "SHAPE_REPRESENTATION('',(#11,#15,#19,#23,#9040),#27)");
  return bytes(append(s, [...at(9040, '125.'), ...place(9020, 389, 10, 9040, 384, 5)]));
}

/** assembly.step with one face taken out of the Plate's shell: that solid does not close. */
export function openPlate() {
  const s = text('assembly.step');
  const out = s.replace(/(#42 = CLOSED_SHELL\('',\()#\d+,/, '$1');
  if (out === s) throw new Error('fixture changed: #42');
  return bytes(out);
}

/** MW.1484: `bytes` (a STEP file of this maker) with the color red on the first face of its last solid. */
export function withFaceColor(bytes) {
  const text = new TextDecoder('latin1').decode(bytes);
  const shell = [...text.matchAll(/CLOSED_SHELL\s*\(\s*'[^']*'\s*,\s*\(\s*(#\d+)/g)].at(-1)[1];
  let n = 0;
  for (const m of text.matchAll(/#(\d+)\s*=/g)) n = Math.max(n, +m[1]);
  const ids = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => '#' + (n + k));
  const [rgb, col, area, fill, side, use, styled, usage] = ids, face = shell;
  const lines = [`${rgb}=COLOUR_RGB('',1.,0.,0.);`, `${col}=FILL_AREA_STYLE_COLOUR('',${rgb});`, `${area}=FILL_AREA_STYLE('',(${col}));`, `${fill}=SURFACE_STYLE_FILL_AREA(${area});`,
    `${side}=SURFACE_SIDE_STYLE('',(${fill}));`, `${usage}=SURFACE_STYLE_USAGE(.BOTH.,${side});`, `${use}=PRESENTATION_STYLE_ASSIGNMENT((${usage}));`, `${styled}=STYLED_ITEM('',(${use}),${face});`];
  const end = text.lastIndexOf('ENDSEC;');
  return new TextEncoder().encode(text.slice(0, end) + lines.join('\n') + '\n' + text.slice(end));
}
