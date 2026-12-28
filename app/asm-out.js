/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-out.js — 0.14 MW.493: which placed parts are out (a configurations-table row left them out) and the table as a file holds it.
 * A leaf (no import of assembly.js), so assembly.js can read and place with it. DOM-free.
 *   outSet(asm) → Set of instance ids that are out: the flag `out`, and the copies of a source that is out (patterns, mirrors, hole sets)
 *   jointOut(out, joint) → true when an end of the joint is out (held off: kept in the file, not solved, not drawn as a problem)
 *   readTable(raw, instIds, jointIds) → a clean table or null; asm.table = { cols, rows, use } (asm-table.js)
 */
export function outSet(asm) {
  const out = new Set(asm.instances.filter((i) => i.out).map((i) => i.id));
  if (!out.size) return out;
  for (const p of asm.patterns || []) if (p.source && out.has(p.source)) for (const c of p.copies || []) out.add(c);
  for (const m of asm.mirrors || []) if (out.has(m.source)) for (const c of [m.copy, ...(m.copies || [])]) if (c) out.add(c);
  for (const h of asm.holeSets || []) if (out.has(h.source)) for (const c of h.copies || []) out.add(c);
  return out;
}
export const jointOut = (out, j) => out.has(j.a.inst) || out.has(j.b.inst);

const ID = /^[cr]\d{1,9}$/;
const KEYS = /^[A-Za-z0-9]{1,12}$/;
const str = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
export function readTable(raw, instIds, jointIds, { maxRows = 500, maxCols = 400 } = {}) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cols) || !Array.isArray(raw.rows)) return null;
  const cols = [], seen = new Set();
  for (const c of raw.cols.slice(0, maxCols)) {
    if (!c || typeof c.id !== 'string' || !ID.test(c.id) || seen.has(c.id)) continue;
    if (c.kind === 'joint') { if (!jointIds.has(c.joint) || !KEYS.test(String(c.key))) continue; cols.push({ id: c.id, kind: 'joint', joint: c.joint, key: c.key }); }
    else if (c.kind === 'in' || c.kind === 'cfg') { if (!instIds.has(c.inst)) continue; cols.push({ id: c.id, kind: c.kind, inst: c.inst }); }
    else continue;
    seen.add(c.id);
  }
  const rows = [], names = new Set(), rid = new Set();
  for (const r of raw.rows.slice(0, maxRows)) {
    if (!r || typeof r.id !== 'string' || !ID.test(r.id) || rid.has(r.id)) continue;
    const name = str(r.name, 60);
    if (!name || names.has(name.toLowerCase())) continue;
    const cells = {};
    for (const c of cols) {
      const v = r.cells?.[c.id];
      if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9) || (typeof v === 'string' && v.length <= 80)) cells[c.id] = v;
    }
    rows.push({ id: r.id, name, cells }); rid.add(r.id); names.add(name.toLowerCase());
  }
  if (!rows.length && !cols.length) return null;
  return { cols, rows, use: typeof raw.use === 'string' && rid.has(raw.use) ? raw.use : null };
}

/**
 * MW.1479: the saved view an export of this assembly holds: `id` (an export asked for that view), else asm.exportSavedView
 * (the choice Parts in the Export menu); null = every part, and also when the chosen view is gone.
 */
export const asmExportView = (asm, id = undefined) => (asm.savedViews || []).find((v) => v.id === (id === undefined ? asm.exportSavedView : id)) || null;
/**
 * MW.1479: THE one answer to "which placed copies does this export hold": every writer of an assembly asks here. All (no view) =
 * the assembly itself, unchanged. A saved view = the copies that view does not hide (a hidden sub-assembly is its copies, all
 * hidden), whatever the screen shows now; the part definitions and joints are those of the copies that are left. The assembly is
 * never changed.
 */
export function exportCopies(asm, id = undefined) {
  const view = asmExportView(asm, id);
  if (!view) return asm;
  const gone = new Set(view.hide.bodies);
  const instances = asm.instances.filter((i) => !gone.has(i.id)).map((i) => { if (!i.hidden) return i; const { hidden, ...rest } = i; return rest; });
  const ids = new Set(instances.map((i) => i.id)), used = new Set(instances.map((i) => i.part));
  const out = { ...asm, instances, parts: Object.fromEntries(Object.entries(asm.parts).filter(([pid]) => used.has(pid))) };
  if (asm.joints) out.joints = asm.joints.filter((j) => ids.has(j.a.inst) && ids.has(j.b.inst));
  if (asm.couplings) { const js = new Set(out.joints.map((j) => j.id)); out.couplings = asm.couplings.filter((c) => Object.values(c).every((x) => !(typeof x === 'string' && /^j\d+$/.test(x)) || js.has(x))); }
  return out;
}
/** MW.1479: a saved view asked for by id or name (an assistant's export). Unknown: an error that names the views there are. */
export function findExportView(doc, ref) {
  const views = doc?.savedViews || [], want = String(ref).trim().toLowerCase();
  const hit = views.find((v) => v.id === ref) || views.find((v) => v.name.toLowerCase() === want);
  if (hit) return hit;
  throw new Error('There is no saved view "' + ref + '". ' + (views.length ? 'The saved views are: ' + views.map((v) => '"' + v.name + '" (' + v.id + ')').join(', ') + '.' : 'No view is saved.'));   // i18n-ignore: read by the assistant
}
