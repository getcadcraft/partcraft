/* SPDX-License-Identifier: Apache-2.0 */
/**
 * my-objects-pc.js: PartCraft's side of "My objects" (0.13 PO.3; the shared panel is myobjects/my-objects.js, synced from lib/myobjects).
 *   "Use as a part"  the object's 3D body (a box, or a triangle mesh, millimetres) becomes a body of the open part, the same Import feature a STL or STEP file
 *                    makes (units mm, z up), one undo step. A part with nothing in it takes the object's name. A mesh that is not closed is not added (it would
 *                    not be a solid) and PartCraft says so; an object with no 3D body (a flat symbol) says so too.
 *   "Save the file"  the object back out as <name>.item.json.
 * bodyMesh(body) is DOM-free (tools/partcraft-test/test-myobjects-pc.mjs): {positions (mm), indices} or null.
 */
import { mountMyObjects } from './myobjects/my-objects.js';
import * as MI from './meshimport.js';
import * as P from './part.js';
import { t } from './i18n.js';

const MAX_TRIS = 200000;

export function bodyMesh(body) {
  if (!body || typeof body !== 'object') return null;
  if (body.type === 'box') {
    const w = Number(body.w), d = Number(body.d), h = Number(body.h), x = Number(body.x) || 0, y = Number(body.y) || 0, z = Number(body.z) || 0;
    if (!(w > 0 && d > 0 && h > 0)) return null;
    const positions = Float64Array.from([x, y, z, x + w, y, z, x + w, y + d, z, x, y + d, z, x, y, z + h, x + w, y, z + h, x + w, y + d, z + h, x, y + d, z + h]);
    // outward, counter-clockwise from outside: bottom, top, front (low y), right, back, left
    const q = (a, b, c, e) => [a, b, c, a, c, e];
    const indices = Uint32Array.from([...q(0, 3, 2, 1), ...q(4, 5, 6, 7), ...q(0, 1, 5, 4), ...q(1, 2, 6, 5), ...q(2, 3, 7, 6), ...q(3, 0, 4, 7)]);
    return { positions, indices };
  }
  if (body.type === 'mesh' && Array.isArray(body.positions) && Array.isArray(body.indices)) {
    const n = Math.floor(body.positions.length / 3);
    if (!n || body.indices.length < 3 || body.indices.length / 3 > MAX_TRIS) return null;
    const idx = [];
    for (let i = 0; i + 2 < body.indices.length; i += 3) {
      const a = body.indices[i], b = body.indices[i + 1], c = body.indices[i + 2];
      if ([a, b, c].every((k) => Number.isInteger(k) && k >= 0 && k < n)) idx.push(a, b, c);
    }
    if (!idx.length || body.positions.some((v) => !Number.isFinite(v))) return null;
    return { positions: Float64Array.from(body.positions.slice(0, n * 3)), indices: Uint32Array.from(idx) };
  }
  return null;
}

/** ctx: the toolbar's ctx (ST, commit, built, renderAll, status, download). Returns a function that gives the panel, mounted when first opened. */
export function mountMyObjectsPc(ctx) {
  const { ST, status, commit, built, renderAll, download } = ctx;
  let panel = null;
  const fileName = (card) => (card.name || 'object').replace(/[^\w .-]+/g, '').trim().slice(0, 60);
  const part = { id: 'part', label: t('myobj.use.part'), title: t('myobj.use.part.title'), run: async (card, io) => {
    const item = await io.item();
    const mesh = bodyMesh(item.body);
    if (!mesh) return t('myobj.use.part.none', { name: card.name });
    if (ST.mode !== 'model') return t('myobj.use.part.mode');
    const fixed = MI.repairMesh(mesh);
    if (!fixed.report.closed) return t('myobj.use.part.open', { name: card.name });
    const name = String(item.name || card.name || 'Object').replace(/[\u0000-\u001f]/g, '').slice(0, 120);
    const empty = !ST.part.features.length;
    const g = commit(t('myobj.use.part.undo', { name: card.name }), () => {
      if (empty) ST.part.name = name;
      return P.addFeature(ST.part, 'import', { file: name + '.item.json', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
    });
    ST.sel = { kind: 'feature', id: g.id };
    ST.view.setPlanesVisible?.(false);
    await built();
    renderAll();
    ST.view.view('iso');
    io.close();
    return t('myobj.use.part.done', { name: card.name });
  } };
  const file = { id: 'file', label: t('myobj.use.file'), title: t('myobj.use.file.title'), run: async (card, io) => {
    const item = await io.item();
    download(new Blob([JSON.stringify(item, null, 1)], { type: 'application/json' }), fileName(card) + '.item.json');
    return t('myobj.use.file.done', { name: card.name });
  } };
  return () => panel || (panel = mountMyObjects({ app: 'partcraft', t, status, uses: [part, file] }));
}
