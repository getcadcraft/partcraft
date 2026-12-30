/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dwg3d-read.js: what a DXF / DWG model holds, asked both by the Open dialog (dwg3d-ui.js) and by the reading worker (0.16). DOM-free.
 */
/** Is there any 3D content to read? (a DXF without is a sketch) */
export function has3d(model, extra) {
  if (extra && extra.solids.size) return true;
  for (const b of model.blocks || []) for (const e of b.entities || []) {
    if (e.type === '3DSOLID' || e.type === 'BODY' || e.type === 'REGION' || e.type === '3DFACE' || e.type === 'POLYLINE_PFACE' || e.type === 'POLYLINE_MESH' || e.type === 'MESH') return true;
  }
  return false;
}

/** MW.1075: does the drawing have flat curves a sketch can take (in its layers as they are chosen first)? */
export function hasFlatCurves(DS, model) {
  try {
    const names = DS.describeDxf(model).layers.map((l) => l.name);
    const m = DS.importSketch(model, { layers: names }).report.made;
    return m.line + m.arc + m.circle + m.spline + m.point > 0;
  } catch { return false; }
}
