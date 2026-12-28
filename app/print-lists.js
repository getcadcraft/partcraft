/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-lists.js — 0.14 MW.369: named printers (bed, shape, origin, nozzles, kind) and named print materials (kind, density, price,
 * shrink, smallest wall), and the choice a part keeps (values copied, so the file works without the lists). DOM-free; Node-tested.
 * The names are the same strings the gap ladder (print-gap.js) keeps its gaps under: a gap saved under a typed name still shows.
 * A new list of its own (not materials.js: those carry solver fields; these carry print fields).
 *
 *   migrateBed(bed)                    the one bed of Settings → the first printer, "My printer"
 *   cleanPrinter / cleanMaterial       untrusted entry → entry | null
 *   addEntry / changeEntry / removeEntry (list, entry)   by name (case-insensitive), at most MAX
 *   keepChoice(lists, { printer, nozzle, material })   → { printer, nozzle, material } copies for the part
 *   choiceState(lists, kept)           → { printer: 'same'|'differs'|'missing'|'none', material: … } (a line says it; Update)
 *   effectiveBed(kept)                 the bed of the kept printer → [x, y, z] | null
 *   bodyMaterial(kept, body)           a body's own material, or the part's
 *   groupByMaterial(items, kept)       → [{ material, items }]  one plate set each
 *   massAndCost(volumeMm3, material)   → { grams, cost }  64-bit maths, density kg/m³, price per kg
 *   listsFileText / readListsFile      the `.printers.json` file of our own
 *   cleanChoice(raw)                   what a part file keeps (part.printChoice): printer, nozzle, material, bodies {id: material},
 *                                      settings { name, settings } (MW.788: named print settings; never G-code, bed or printer link), more [[name, value]] (MW.1359)
 *   fitsBed(size, printer)             does a part of size [x, y, z] mm go on the bed (rectangle: either way round; round: its footprint's diagonal)
 *   weights(bodies, choice, total)     → [{ material, volume, grams, cost }] one row per material (a body's own, else the part's)
 */
export const MAX = 200;
export const LISTS_KEY = 'partcraft.printlists';
export const KINDS = Object.freeze(['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'nylon', 'resin', 'other']);
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60);
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const same = (a, b) => a.name.toLowerCase() === b.name.toLowerCase();
const r6 = (v) => Math.round(v * 1e6) / 1e6;

export function cleanPrinter(e) {
  if (!e || typeof e !== 'object') return null;
  const name = clean(e.name);
  if (!name || !Array.isArray(e.bed) || e.bed.length !== 3 || !e.bed.every((n) => num(n, 10, 5000))) return null;
  const kind = e.kind === 'resin' ? 'resin' : 'filament';
  const nz = (Array.isArray(e.nozzles) ? e.nozzles : []).filter((n) => num(n, 0.1, 2)).slice(0, 8);
  const nozzles = [...new Set(nz)];
  const def = nozzles.includes(e.nozzle) ? e.nozzle : nozzles[0];
  const suffix = clean(e.suffix);   // MW.1359: the ending this printer's preset names have in the slicer, when the person gave one
  return { name, bed: e.bed.slice(), shape: e.shape === 'round' ? 'round' : 'rect', origin: e.origin === 'centre' ? 'centre' : 'frontleft', nozzles, ...(def !== undefined ? { nozzle: def } : {}), kind, ...(suffix ? { suffix } : {}) };
}
export function cleanMaterial(e) {
  if (!e || typeof e !== 'object') return null;
  const name = clean(e.name);
  if (!name || !num(e.density, 100, 30000)) return null;
  const preset = {};
  for (const f of FAMILIES) { const v = clean(e.preset?.[f]); if (v) preset[f] = v; }
  const warp = {};   // MW.1641: the person's own figures for the Warp estimate (print-warp.js FIGURE_LIMITS)
  for (const [k, lo, hi] of [['E', 1, 100000], ['nu', 0, 0.49], ['alpha', 0, 1e-3], ['tset', -60, 450], ['bed', 0, 200]]) if (num(e.warp?.[k], lo, hi)) warp[k] = e.warp[k];
  return { name, kind: KINDS.includes(e.kind) ? e.kind : 'other', density: e.density, price: num(e.price, 0, 100000) ? e.price : 0, shrink: num(e.shrink, 0, 20) ? e.shrink : 0, wall: num(e.wall, 0.1, 10) ? e.wall : 0.8, ...(Object.keys(preset).length ? { preset } : {}), ...(Object.keys(warp).length ? { warp } : {}) };
}
const cleanList = (list, f) => { const out = []; for (const x of (Array.isArray(list) ? list.slice(0, 1000) : [])) { const c = f(x); if (c && !out.some((o) => same(o, c))) out.push(c); if (out.length === MAX) break; } return out; };
/** MW.1359: the two slicer families keep their own filament preset names. */
export const FAMILIES = Object.freeze(['prusa', 'orca']);
export const filamentType = (material) => ({ PLA: 'PLA', PETG: 'PETG', ABS: 'ABS', ASA: 'ASA', TPU: 'TPU', nylon: 'PA' }[material?.kind] || null);
/** The name the slicer knows this material by: the person's, else "Generic PLA" with the printer's ending; a kind with no type keeps the material's name. */
export function presetName(material, printer, family) {
  if (!material) return 'Generic PLA';
  const own = material.preset?.[family];
  if (own) return own;
  const type = filamentType(material);
  return type ? 'Generic ' + type + (printer?.suffix ? ' ' + printer.suffix : '') : material.name;
}
export const cleanLists = (l) => ({ printers: cleanList(l?.printers, cleanPrinter), materials: cleanList(l?.materials, cleanMaterial) });

export const MY_PRINTER = 'My printer';
/** The one bed Settings kept before: null stays empty (nothing was checked). */
export const migrateBed = (bed) => { const p = bed ? cleanPrinter({ name: MY_PRINTER, bed, nozzles: [0.4] }) : null; return p ? [p] : []; };

function put(list, e, f, replace) {
  const c = f(e);
  if (!c) return null;
  const has = list.some((x) => same(x, c));
  if (has && !replace) return null;
  return has ? list.map((x) => (same(x, c) ? c : x)) : [...list, c].slice(0, MAX);
}
export const addEntry = (list, e, kind = 'printers') => put(list, e, kind === 'printers' ? cleanPrinter : cleanMaterial, false);
export const changeEntry = (list, e, kind = 'printers') => put(list, e, kind === 'printers' ? cleanPrinter : cleanMaterial, true);
export const removeEntry = (list, name) => list.filter((x) => x.name.toLowerCase() !== String(name).toLowerCase());

/** What the part keeps: values copied (a printer's bed and nozzles, a material's numbers). */
export function keepChoice(lists, { printer, nozzle, material } = {}) {
  const p = lists.printers.find((x) => x.name.toLowerCase() === String(printer ?? '').toLowerCase());
  const m = lists.materials.find((x) => x.name.toLowerCase() === String(material ?? '').toLowerCase());
  const out = {};
  if (p) { const { nozzles, nozzle: d, ...rest } = p; out.printer = { ...rest, nozzles: nozzles.slice() }; out.nozzle = nozzles.includes(nozzle) ? nozzle : d; }
  if (m) out.material = { ...m };
  return out;
}
const stable = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
const eq = (a, b) => stable(a) === stable(b);
export function choiceState(lists, kept) {
  const st = (stored, list) => {
    if (!stored) return 'none';
    const now = list.find((x) => x.name.toLowerCase() === stored.name.toLowerCase());
    if (!now) return 'missing';
    const { nozzle, ...a } = now;
    const { nozzle: _n, ...b } = stored;
    return eq(a, b) ? 'same' : 'differs';
  };
  return { printer: st(kept?.printer, lists.printers), material: st(kept?.material, lists.materials) };
}
/** Update: copy the list's values over the kept ones (the choice of nozzle stays). */
export const updateChoice = (lists, kept) => ({ ...keepChoice(lists, { printer: kept?.printer?.name, nozzle: kept?.nozzle, material: kept?.material?.name }), ...(kept?.settings ? { settings: kept.settings } : {}), ...(kept?.more ? { more: kept.more } : {}) });
export const effectiveBed = (kept) => (kept?.printer ? kept.printer.bed.slice() : null);
export const bodyMaterial = (kept, body) => cleanMaterial(body?.material) || kept?.material || null;

/** items: [{ id, material? }] → one group per material name, in the order first met; no material → name ''. */
export function groupByMaterial(items, kept) {
  const groups = new Map();
  for (const it of items) {
    const m = bodyMaterial(kept, it);
    const k = m ? m.name.toLowerCase() : '';
    if (!groups.has(k)) groups.set(k, { material: m, items: [] });
    groups.get(k).items.push(it);
  }
  return [...groups.values()];
}
/** volume in mm³; density kg/m³ → grams (1 mm³ at 1000 kg/m³ = 0.001 g); cost from the price per kg. */
export function massAndCost(volumeMm3, material) {
  if (!material || !Number.isFinite(volumeMm3) || volumeMm3 < 0) return null;
  const grams = volumeMm3 * material.density * 1e-6;
  return { grams: r6(grams), cost: r6(grams / 1000 * material.price) };
}

export const listsFileText = (l) => JSON.stringify({ format: 'partcraft-printers', version: 1, ...cleanLists(l) }, null, 1) + '\n';
/** → { lists, n } merged onto `lists` (same name: the file's wins), or throws Error('bad' | 'empty'). */
export function readListsFile(text, lists = { printers: [], materials: [] }) {
  let j = null;
  if (typeof text === 'string' && text.length <= 400000) { try { j = JSON.parse(text); } catch { /* below */ } }
  if (!j || j.format !== 'partcraft-printers') throw new Error('bad');
  const got = cleanLists(j);
  if (!got.printers.length && !got.materials.length) throw new Error('empty');
  const merge = (a, b) => cleanList([...b, ...a.filter((x) => !b.some((y) => same(x, y)))], (x) => x);
  return { lists: { printers: merge(lists.printers, got.printers), materials: merge(lists.materials, got.materials) }, n: got.printers.length + got.materials.length };
}
export function loadLists(storage = globalThis.localStorage) {
  try { return cleanLists(JSON.parse(storage.getItem(LISTS_KEY) || '{}')); } catch { return { printers: [], materials: [] }; }
}
export function saveLists(l, storage = globalThis.localStorage) { try { storage.setItem(LISTS_KEY, JSON.stringify(cleanLists(l))); return true; } catch { return false; } }

/** MW.788: the named print settings a file may carry: the same rules as the print stage's printstage/ps-sets.js, so no other key gets through. */
const oneOf = (...a) => (v) => a.includes(v);
const flag = (v) => typeof v === 'boolean';
const SETTING_RULES = { quality: oneOf('draft', 'normal', 'fine'), infill: (v) => num(v, 0, 100), supports: flag, supportStyle: oneOf('columns', 'tree'), skirt: flag, brim: (v) => num(v, 0, 20), bridges: flag, seam: oneOf('aligned', 'nearest'),
  layer: (v) => num(v, 0.05, 0.8), top: (v) => num(v, 0, 20), bottom: (v) => num(v, 0, 20), nozzle_temp: (v) => num(v, 150, 300), bed_temp: (v) => num(v, 0, 120), fan: (v) => num(v, 0, 100), retract: (v) => num(v, 0, 8), speed: (v) => num(v, 5, 300),
  firstSpeed: (v) => num(v, 5, 100), outerSpeed: (v) => num(v, 5, 300), infillSpeed: (v) => num(v, 5, 300), travel: (v) => num(v, 20, 500), retractSpeed: (v) => num(v, 5, 120), zhop: (v) => num(v, 0, 2), lineWidth: (v) => num(v, 0.06, 2.4), infillAngle: (v) => num(v, 0, 180) };
export function cleanNamedSettings(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.settings || typeof raw.settings !== 'object' || Array.isArray(raw.settings)) return null;
  const name = clean(raw.name), settings = {};
  for (const [k, good] of Object.entries(SETTING_RULES)) if (Object.prototype.hasOwnProperty.call(raw.settings, k) && good(raw.settings[k])) settings[k] = raw.settings[k];
  const more = cleanMore(raw.settings.more);
  if (more.length) settings.more = more;
  return name && Object.keys(settings).length ? { name, settings } : null;
}
/** MW.1359: the person's own lines for the slicer, [[name, value]] (the same rule as slicer-keep.js cleanLines). */
export function cleanMore(raw) {
  const out = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, 200) : []) {
    if (!Array.isArray(x)) continue;
    const name = String(x[0] ?? '').trim().slice(0, 80), value = String(x[1] ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 500);
    if (/^[A-Za-z_][\w.-]*$/.test(name) && !out.some((o) => o[0] === name)) out.push([name, value]);
    if (out.length === 100) break;
  }
  return out;
}
/** What a part or assembly file keeps. Everything is a copy, so the file works on a machine without the lists. */
export function cleanChoice(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {}, p = cleanPrinter(raw.printer), m = cleanMaterial(raw.material);
  if (p) { const { nozzle: _d, ...rest } = p; out.printer = rest; if (num(raw.nozzle, 0.1, 2)) out.nozzle = raw.nozzle; else if (p.nozzle !== undefined) out.nozzle = p.nozzle; }
  if (m) out.material = m;
  if (raw.bodies && typeof raw.bodies === 'object' && !Array.isArray(raw.bodies)) {
    const b = {};
    for (const [id, v] of Object.entries(raw.bodies).slice(0, 2000)) { const c = /^[\w.:-]{1,40}$/.test(id) ? cleanMaterial(v) : null; if (c) b[id] = c; }
    if (Object.keys(b).length) out.bodies = b;
  }
  const ns = cleanNamedSettings(raw.settings);
  if (ns) out.settings = ns;
  const more = cleanMore(raw.more);
  if (more.length) out.more = more;
  const extras = cleanKeptExtras(raw.extras), light = cleanKeptLight(raw.light);   // MW.1640
  const study = cleanKeptStudy(raw.study);   // MW.1800
  if (study) out.study = study;
  if (extras) out.extras = extras;
  if (light) out.light = light;
  return Object.keys(out).length ? out : null;
}
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** MW.1640: vase mode, pauses and stronger regions of the print stage, kept with the model. A body's region names the body ('b:…' | 'i:…'). */
export function cleanKeptExtras(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  if (raw.vase === true) out.vase = true;
  const pauses = (Array.isArray(raw.pauses) ? raw.pauses : []).filter((v) => fin(v, 1e-6, 2000)).slice(0, 20);
  if (pauses.length) out.pauses = pauses;
  const regions = [];
  for (const r of Array.isArray(raw.regions) ? raw.regions.slice(0, 32) : []) {
    if (!r || typeof r !== 'object' || !fin(r.walls, 1, 20) || !fin(r.infill, 0, 100)) continue;
    if (r.kind === 'body') { if (typeof r.src === 'string' && r.src.length <= 80) regions.push({ kind: 'body', src: r.src, walls: r.walls, infill: r.infill }); }
    else if (r.kind === 'box' && ['x', 'y', 'z'].every((k) => fin(r[k], -5000, 5000)) && ['w', 'd', 'h'].every((k) => fin(r[k], 0.1, 2000))) regions.push({ kind: 'box', x: r.x, y: r.y, z: r.z, w: r.w, d: r.d, h: r.h, walls: r.walls, infill: r.infill, ...(r.light === true ? { light: true } : {}), ...(r.study === true ? { study: true } : {}) });
  }
  if (regions.length) out.regions = regions;
  return Object.keys(out).length ? out : null;
}
/** MW.1640: what Use less filament did to this part's print settings, so it can be put back and worked out again. */
export function cleanKeptLight(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const side = (s, own) => (s && typeof s === 'object' && fin(s.infill, 0, 100) && (fin(s.walls, 1, 8) || (own && s.walls === null)) ? { walls: s.walls, infill: s.infill } : null);
  const before = side(raw.before, true), after = side(raw.after, false);
  if (!before || !after) return null;
  const out = { before, after };
  if (typeof raw.sig === 'string') out.sig = raw.sig.slice(0, 4000);
  out.margin = fin(raw.margin, 0, 30) ? raw.margin : 3;
  out.off = (Array.isArray(raw.off) ? raw.off : []).filter((v) => typeof v === 'string' && v.length <= 200).slice(0, 500);
  const vec = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => fin(x, -1e6, 1e6));
  out.picks = (Array.isArray(raw.picks) ? raw.picks : []).filter((p) => p && vec(p.point) && vec(p.normal) && typeof p.src === 'string' && p.src.length <= 80).slice(0, 32).map((p) => ({ src: p.src, point: p.point.slice(), normal: p.normal.slice() }));
  return out;
}
/** MW.1800: what Infill from study was worked out from, so a later change shows its regions as out of date. */
export function cleanKeptStudy(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.sig !== 'string' || typeof raw.from !== 'string') return null;
  const levels = (Array.isArray(raw.levels) ? raw.levels : []).filter((l) => l && fin(l.share, 1, 200) && fin(l.infill, 0, 100) && fin(l.walls, 1, 20)).slice(0, 3).map((l) => ({ share: l.share, infill: l.infill, walls: l.walls }));
  return { sig: raw.sig.slice(0, 4000), from: raw.from.slice(0, 80), levels, minSize: fin(raw.minSize, 0, 100) ? raw.minSize : 4, minShare: fin(raw.minShare, 0, 20) ? raw.minShare : 0.5 };
}
/** The nozzle the part is meant for: its own choice, else the printer's default. */
export const choiceNozzle = (kept) => (kept?.nozzle ?? kept?.printer?.nozzle ?? kept?.printer?.nozzles?.[0] ?? null);

/** size [x, y, z] mm (Z up, standing as printed). Rectangle bed: either way round; round bed: diameter = bed[0], the footprint's diagonal must fit. */
export function fitsBed(size, printer) {
  if (!printer || !Array.isArray(size) || size.length !== 3) return true;
  const [bx, by, bz] = printer.bed, [x, y, z] = size, e = 1e-6;
  if (z > bz + e) return false;
  if (printer.shape === 'round') return Math.hypot(x, y) <= bx + e;
  return (x <= bx + e && y <= by + e) || (y <= bx + e && x <= by + e);
}
export const bodyOwnMaterial = (kept, id) => kept?.bodies?.[id] || null;

/** bodies [{ id, volume mm³ }]; total = the whole part's volume when the bodies carry none. Rows in the order first met. */
export function weights(bodies, kept, total = null) {
  const rows = new Map();
  const add = (m, v) => { const k = m ? m.name.toLowerCase() : ''; const r = rows.get(k) || { material: m, volume: 0 }; r.volume += v; rows.set(k, r); };
  if (bodies?.length && bodies.every((b) => Number.isFinite(b.volume))) for (const b of bodies) add(bodyOwnMaterial(kept, b.id) || kept?.material || null, Math.abs(b.volume));
  else if (Number.isFinite(total)) add(kept?.material || null, Math.abs(total));
  return [...rows.values()].map((r) => ({ ...r, ...(r.material ? massAndCost(r.volume, r.material) : { grams: null, cost: null }) }));
}
