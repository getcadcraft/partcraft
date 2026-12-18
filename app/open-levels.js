/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: data only; engine-import.js and open-report.js word it through the language file. */
/**
 * open-levels.js — how fully PartCraft reads each of the CAD formats it opens through the conversion engine (MW.949).
 * The one table: the import box, the Open report and the help topic's table all follow it (tools/partcraft-test/test-open-report.mjs).
 *   level   what comes in, as seen on real files: 'bodies' | 'names' (bodies with their names) | 'colors' (bodies with their colors).
 *           A level for assembly structure or a feature list is not given to any format: no real file has shown it.
 *   tested  'good'     opened as solids on many real files
 *           'partial'  opens, with parts of the format known to be left out on some files
 *           'early'    tried on only a few files
 * `module` = the engine reader (convert/formats.js). A level goes up only when real files show it, never to fill the table.
 */
export const LEVELS_TABLE = [
  { module: 'f3d', ext: ['.f3d', '.f3z'], level: 'colors', tested: 'good' },
  { module: 'solidedge', ext: ['.par', '.psm', '.asm'], level: 'bodies', tested: 'partial' },
  { module: 'inventor', ext: ['.ipt', '.iam'], level: 'names', tested: 'early' },
  { module: 'catia', ext: ['.CATPart'], level: 'bodies', tested: 'early' },
  { module: 'creo', ext: ['.prt', '.asm'], level: 'bodies', tested: 'early' },
  { module: 'nx', ext: ['.prt'], level: 'bodies', tested: 'early' },
  { module: 'alibre', ext: ['.ad_prt'], level: 'bodies', tested: 'early' },
];

export const rowOf = (module) => LEVELS_TABLE.find((r) => r.module === module) || null;

/** A part larger than this (mm) from one of these readers is said to need a size check: a unit read wrong shows up as 1000 times too large. */
export const BIG_MM = 5000;
