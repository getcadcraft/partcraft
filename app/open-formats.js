/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: data only; format names are not translated, and levels are worded through the language file (open.level.*, open.tested.*). */
/**
 * open-formats.js — every file format PartCraft reads or writes from the command line, with how fully it is read (MW.950).
 * `partcraft formats`, the support line of `partcraft report` and the table in the help topic "Scripts and the command line" follow it
 * (tools/partcraft-test/test-open-report.mjs holds them together). The CAD formats read through the conversion engine that the Open
 * report rates take their level from open-levels.js, so the two never disagree.
 *
 *   level   what comes in: 'history' | 'colors' | 'names' | 'bodies' | 'sketch'
 *   tested  'good' | 'partial' | 'early'   (the words of open.tested.*)
 *   write   what `convert` writes: 'exact' (true surfaces when the source has them) | 'triangles' | 'part' | '' (not written)
 * `module` = the conversion engine's reader (convert/formats.js). A level goes up only when real files show it.
 */
import { LEVELS_TABLE } from './open-levels.js';

const row = (id, label, ext, level, tested, write = '', module = '') => ({ id, label, ext, level, tested, write, module });
const engine = (module, label) => { const r = LEVELS_TABLE.find((x) => x.module === module); return row(module, label, r.ext, r.level, r.tested, '', module); };

export const FORMATS = [
  row('partcraft', 'PartCraft part', ['.partcraft.json'], 'history', 'good', 'part'),
  row('pcscript', 'PartCraft script', ['.pcscript'], 'history', 'good'),
  row('step', 'STEP (AP203, AP214, AP242)', ['.step', '.stp', '.p21', '.stpz'], 'colors', 'good', 'exact', 'step'),
  row('stl', 'STL', ['.stl'], 'bodies', 'good', 'triangles'),
  row('3mf', '3MF', ['.3mf'], 'bodies', 'good', 'triangles'),
  row('glb', 'GLB (binary glTF)', ['.glb'], null, null, 'triangles'),
  row('3dm', '3DM (Rhino)', ['.3dm'], 'bodies', 'partial', 'exact', 'rhino'),
  row('obj', 'OBJ', ['.obj'], 'bodies', 'good'),
  row('ply', 'PLY', ['.ply'], 'bodies', 'early'),
  row('brep', 'BREP (OpenCASCADE)', ['.brep', '.brp'], 'bodies', 'early'),
  row('nas', 'NASTRAN bulk data', ['.nas', '.bdf', '.dat'], 'bodies', 'early'),
  row('dxf', 'DXF', ['.dxf'], 'sketch', 'partial'),
  row('dwg', 'DWG (3D content)', ['.dwg'], 'bodies', 'partial'),
  row('sc', '.sc design', ['.sc', '.solidcraft'], 'colors', 'early'),
  row('kicad', 'KiCad board', ['.kicad_pcb'], 'bodies', 'partial'),
  row('fcstd', 'FreeCAD', ['.fcstd'], 'bodies', 'good', '', 'fcstd'),
  row('sldprt', 'SolidWorks part and assembly', ['.sldprt', '.sldasm'], 'bodies', 'partial', '', 'sldprt'),
  engine('f3d', 'Fusion design'),
  engine('solidedge', 'Solid Edge'),
  engine('inventor', 'Inventor'),
  engine('catia', 'CATIA V5 part'),
  engine('creo', 'Creo part'),
  engine('nx', 'NX part'),
  engine('alibre', 'Alibre part'),
  row('iges', 'IGES', ['.igs', '.iges'], 'bodies', 'partial', '', 'iges'),
  row('usd', 'OpenUSD', ['.usd', '.usda', '.usdc', '.usdz'], 'bodies', 'partial', 'triangles', 'usd'),   // MW.1695: written as .usda, .usdc, .usdz
  row('sat', 'ACIS / ShapeManager', ['.sat', '.sab', '.smt', '.smb'], 'bodies', 'early', '', 'sat'),
  row('parasolid', 'Parasolid transmit', ['.x_t', '.x_b', '.xmt_txt', '.xmt_bin'], 'bodies', 'early', '', 'parasolid'),
  row('ironcad', 'IronCAD', ['.ics'], 'bodies', 'early', '', 'ironcad'),
  row('threedxml', '3D XML', ['.3dxml'], 'bodies', 'early', '', 'threedxml'),
  row('pvz', 'Creo View', ['.pvz'], 'bodies', 'early', '', 'pvz'),
  row('edrawings', 'eDrawings', ['.eprt', '.easm'], 'bodies', 'partial', '', 'edrawings'),
];

export const formatById = (id) => FORMATS.find((f) => f.id === id) || null;
export const formatByModule = (module) => FORMATS.find((f) => f.module === module) || null;
/** The first row whose extension ends the file name ("part.prt.5" counts as .prt); several formats share .prt and .asm. */
export function formatByName(name) {
  const n = String(name || '').toLowerCase().replace(/\.(prt|asm)\.\d+$/, '.$1');
  return FORMATS.find((f) => f.ext.some((e) => n.endsWith(e.toLowerCase()))) || (/\.json$/.test(n) ? FORMATS[0] : null);
}
/** The row `convert` writes a file of this name as, or null. */
export const writerByName = (name) => FORMATS.find((f) => f.write && f.ext.some((e) => String(name).toLowerCase().endsWith(e))) || (/\.json$/i.test(name) ? FORMATS[0] : null);

/** The extensions `formats` and the help list: engine formats that share an extension keep their own rows. */
export function formatList() {
  return FORMATS.map((f) => ({ id: f.id, format: f.label, extensions: f.ext, read: f.level ? { level: f.level, tested: f.tested } : null, write: f.write || null }));
}
