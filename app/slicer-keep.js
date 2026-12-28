/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — key names and values written into files for other programs; no words on screen. */
/**
 * slicer-keep.js — MW.1359: the settings a slicer left in a 3MF, kept with the part and written back. DOM-free; Node-tested.
 *
 *   isKeptName(name) · cleanKept(raw) → { from, files: [{ name, text }], touched?: [field] } | null   (untrusted)
 *   rowsOf(kept) → [{ file, key, value }]           the read-only list
 *   countOf(kept) → { files, values }
 *   mergeIni(theirs, ours, wins) / mergeJson(theirs, ours, wins) → text
 *       their text stays byte for byte; a key of ours replaces theirs only when wins(key); keys they do not have are added at the end
 *   setIni(text, pairs) / setJson(text, pairs) → text            these keys, always (our filaments, the person's own lines)
 *   mergeParts(ours, kept, { lines, force, only, objects }) → { parts: [{ name, data }], dropped: [name] }
 *       ours = the parts we write (name starts 'Metadata/'); lines = [[name, value]] own lines; force = { ini: {}, json: {} };
 *       only = true: supports only where marked; objects = [ids] of the model's objects
 *   cleanLines(raw) → [[name, value]]
 */
export const FILE_MAX = 2 * 1024 * 1024, ALL_MAX = 8 * 1024 * 1024;
const OWN = /^Metadata\/(cc-print\.ini|cc-process\.json)$/;
export const INI = 'Metadata/Slic3r_PE.config', JSONC = 'Metadata/project_settings.config', OBJ_ORCA = 'Metadata/model_settings.config', OBJ_PRUSA = 'Metadata/Slic3r_PE_model.config';

export const isKeptName = (n) => typeof n === 'string' && n.length <= 200 && /^Metadata\/[^\\:*?"<>|\u0000-\u001f]+$/.test(n) && !n.includes('..') && !OWN.test(n)
  && !/\.(png|jpe?g|gif|bmp|svgz?|gcode|md5|stl|3mf|model)$/i.test(n) && !/thumbnail/i.test(n);

export function cleanKept(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.files)) return null;
  const files = [];
  let total = 0;
  for (const f of raw.files.slice(0, 200)) {
    if (!f || !isKeptName(f.name) || typeof f.text !== 'string' || f.text.length > FILE_MAX || files.some((x) => x.name === f.name)) continue;
    if (total + f.text.length > ALL_MAX) break;
    total += f.text.length;
    files.push({ name: f.name, text: f.text });
  }
  if (!files.length) return null;
  const touched = Array.isArray(raw.touched) ? [...new Set(raw.touched.filter((k) => Object.prototype.hasOwnProperty.call(FIELD_KEYS, k)))] : [];
  return { from: String(raw.from ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 200), files, ...(touched.length ? { touched } : {}) };
}

export function cleanLines(raw) {
  const out = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, 200) : []) {
    if (!Array.isArray(x)) continue;
    const name = String(x[0] ?? '').trim().slice(0, 80), value = String(x[1] ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 500);
    if (/^[A-Za-z_][\w.-]*$/.test(name) && !out.some((o) => o[0] === name)) out.push([name, value]);
    if (out.length === 100) break;
  }
  return out;
}

/** The panel's setting → the file keys it decides. A key wins over the file's own only when the person changed that setting. */
const TEMP = ['temperature', 'first_layer_temperature', 'nozzle_temperature', 'nozzle_temperature_initial_layer'];
const BED = ['bed_temperature', 'first_layer_bed_temperature', 'hot_plate_temp', 'hot_plate_temp_initial_layer'];
const FAN = ['max_fan_speed', 'min_fan_speed', 'fan_max_speed', 'fan_min_speed'];
const SPEED = ['perimeter_speed', 'external_perimeter_speed', 'infill_speed', 'inner_wall_speed', 'outer_wall_speed', 'sparse_infill_speed'];
const LAYER = ['layer_height', 'first_layer_height', 'initial_layer_print_height'];
const WALLS = ['perimeters', 'wall_loops'], TOP = ['top_solid_layers', 'top_shell_layers'], BOT = ['bottom_solid_layers', 'bottom_shell_layers'];
export const FIELD_KEYS = {
  layer: LAYER, quality: [...LAYER, ...WALLS, ...TOP, ...BOT, ...SPEED, 'first_layer_speed', 'initial_layer_speed'], walls: WALLS, top: TOP, bottom: BOT,
  infill: ['fill_density', 'sparse_infill_density'], supports: ['support_material', 'support_material_auto', 'enable_support'], supportStyle: ['support_material_style', 'support_type', 'support_style'],
  skirt: ['skirts', 'skirt_loops'], brim: ['brim_width', 'brim_type', 'skirts', 'skirt_loops'], bridges: [], seam: ['seam_position'],
  nozzle_temp: TEMP, bed_temp: BED, fan: FAN, material: [...TEMP, ...BED, ...FAN, 'retract_length', 'retraction_length'], retract: ['retract_length', 'retraction_length'],
  speed: SPEED, outerSpeed: ['external_perimeter_speed', 'outer_wall_speed'], infillSpeed: ['infill_speed', 'sparse_infill_speed'], firstSpeed: ['first_layer_speed', 'initial_layer_speed'],
  travel: ['travel_speed'], retractSpeed: ['retract_speed', 'retraction_speed'], zhop: ['retract_lift', 'z_hop'], lineWidth: ['extrusion_width', 'line_width'], infillAngle: ['fill_angle'],
  printer: ['bed_shape', 'max_print_height', 'printable_area', 'printable_height', 'nozzle_diameter', 'start_gcode', 'end_gcode', 'machine_start_gcode', 'machine_end_gcode'],
  nozzle: ['nozzle_diameter'], start: ['start_gcode', 'machine_start_gcode'], end: ['end_gcode', 'machine_end_gcode'], pauses: [], pauseGcode: ['pause_print_gcode', 'machine_pause_gcode'], vase: ['spiral_vase', 'spiral_mode'],
};

// ---- the ini form: "; key = value" or "key = value" lines
const INI_LINE = /^(\s*;?\s*)([A-Za-z_][\w.-]*)(\s*=\s*)(.*?)(\r?)$/;
const iniPairs = (text) => { const out = new Map(); for (const l of String(text).split('\n')) { const m = INI_LINE.exec(l); if (m) out.set(m[2], m[4]); } return out; };
function iniPut(text, pairs, over) {
  const left = new Map(pairs);
  const lines = String(text).split('\n').map((l) => {
    const m = INI_LINE.exec(l);
    if (!m || !left.has(m[2])) return l;
    const v = left.get(m[2]);
    left.delete(m[2]);
    return over(m[2]) && m[4] !== v ? m[1] + m[2] + m[3] + v + m[5] : l;
  });
  if (left.size) {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    for (const [k, v] of left) lines.push('; ' + k + ' = ' + v);
    lines.push('');
  }
  return lines.join('\n');
}
export const mergeIni = (theirs, ours, wins) => iniPut(theirs, iniPairs(ours), wins);
export const setIni = (text, pairs) => iniPut(text, Object.entries(pairs), () => true);

// ---- the JSON form: one flat object; only the values that change are replaced, in place
function skipString(s, i) { for (i++; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === '"') return i + 1; } throw new Error('json'); }
/** The top-level members of a JSON object: [{ key, from, to }] (the value's span), and where the closing brace is. */
export function jsonSpans(s) {
  const ws = (i) => { while (/\s/.test(s[i] || '')) i++; return i; };
  let i = ws(s.charCodeAt(0) === 0xfeff ? 1 : 0);
  if (s[i] !== '{') throw new Error('json');
  const out = [];
  i = ws(i + 1);
  while (s[i] !== '}') {
    if (s[i] !== '"') throw new Error('json');
    const ke = skipString(s, i), key = JSON.parse(s.slice(i, ke));
    i = ws(ke);
    if (s[i] !== ':') throw new Error('json');
    const from = ws(i + 1);
    let j = from, depth = 0;
    for (; j < s.length; j++) {
      const c = s[j];
      if (c === '"') { j = skipString(s, j) - 1; continue; }
      if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') { if (!depth) break; depth--; } else if (c === ',' && !depth) break;
    }
    if (j >= s.length) throw new Error('json');
    let to = j;
    while (to > from && /\s/.test(s[to - 1])) to--;
    out.push({ key, from, to });
    i = s[j] === ',' ? ws(j + 1) : j;
  }
  return { members: out, end: i };
}
function jsonPut(text, obj, over) {
  const { members, end } = jsonSpans(text), have = new Set(members.map((m) => m.key));
  let out = '', at = 0;
  for (const m of members) {
    if (!Object.prototype.hasOwnProperty.call(obj, m.key) || !over(m.key)) continue;
    const now = JSON.parse(text.slice(m.from, m.to)), v = obj[m.key];
    if (JSON.stringify(now) === JSON.stringify(v)) continue;
    out += text.slice(at, m.from) + JSON.stringify(v); at = m.to;
  }
  const add = Object.entries(obj).filter(([k, v]) => !have.has(k) && v !== undefined).map(([k, v]) => ' ' + JSON.stringify(k) + ': ' + JSON.stringify(v));
  if (!add.length) return out + text.slice(at);
  let e = end;
  while (e > at && /\s/.test(text[e - 1])) e--;
  return out + text.slice(at, e) + (members.length ? ',\n' : '\n') + add.join(',\n') + '\n' + text.slice(end);
}
export const mergeJson = (theirs, ours, wins) => jsonPut(theirs, JSON.parse(ours), wins);
export const setJson = (text, pairs) => jsonPut(text, pairs, () => true);

export function rowsOf(kept) {
  const out = [];
  for (const f of kept?.files || []) {
    const before = out.length;
    try {
      if (/^\s*\{/.test(f.text)) for (const m of jsonSpans(f.text).members) { const v = JSON.parse(f.text.slice(m.from, m.to)); out.push({ file: f.name, key: m.key, value: typeof v === 'string' ? v : JSON.stringify(v) }); }
      else if (/^\s*</.test(f.text)) for (const m of f.text.matchAll(/<metadata\b[^>]*?\bkey="([^"]*)"[^>]*?\bvalue="([^"]*)"/g)) out.push({ file: f.name, key: m[1], value: m[2] });
      else for (const [k, v] of iniPairs(f.text)) out.push({ file: f.name, key: k, value: v });
    } catch { /* not the form it looks like: listed as a whole file below */ }
    if (out.length === before) out.push({ file: f.name, key: '', value: String(f.text.length) });
    if (out.length > 5000) break;
  }
  return out;
}
export const countOf = (kept) => ({ files: kept?.files?.length || 0, values: rowsOf(kept).filter((r) => r.key).length });

const objectIds = (xml) => [...String(xml).matchAll(/<object\b[^>]*?\bid="([^"]*)"/g)].map((m) => m[1]);
/** Their per-object settings, with our object ids, and our filament number on each object when we have one. null = not the same objects. */
export function mergeObjects(theirs, ours, ids) {
  const had = objectIds(theirs);
  if (had.length !== ids.length) return null;
  const ext = new Map();
  if (ours) for (const m of String(ours).matchAll(/<object\b[^>]*?\bid="([^"]*)"[^>]*>\s*(?:<metadata[^>]*\/>\s*)*?<metadata\b[^>]*?key="extruder"[^>]*?value="(\d+)"/g)) ext.set(m[1], m[2]);
  let n = -1;
  return String(theirs).replace(/(<object\b[^>]*?\bid=")([^"]*)("[^>]*>)([\s\S]*?)(<\/object>)/g, (all, a, _id, c, body, end) => {
    n++;
    const id = String(ids[n]), v = ext.get(id);
    let b = body;
    if (v) {
      const head = b.search(/<(part|volume)\b/), top = head < 0 ? b : b.slice(0, head), rest = head < 0 ? '' : b.slice(head);
      const re = /(<metadata\b[^>]*?key="extruder"[^>]*?value=")\d*(")/;
      b = (re.test(top) ? top.replace(re, `$1${v}$2`) : `\n  <metadata key="extruder" value="${v}"/>` + top) + rest;
    }
    return a + id + c + b + end;
  });
}

export function mergeParts(ours, kept, { lines = [], force = null, only = false, objects = null } = {}) {
  const map = new Map((ours || []).map((p) => [p.name, String(p.data)])), dropped = [];
  const touched = new Set((kept?.touched || []).flatMap((f) => FIELD_KEYS[f] || []));
  const wins = (k) => touched.has(k);
  for (const f of kept?.files || []) {
    const mine = map.get(f.name);
    try {
      if (f.name === OBJ_ORCA || f.name === OBJ_PRUSA) {
        const merged = objects ? mergeObjects(f.text, mine, objects) : null;
        if (merged === null) { dropped.push(f.name); continue; }
        map.set(f.name, merged);
      } else if (mine === undefined) map.set(f.name, f.text);
      else if (f.name === INI) map.set(f.name, mergeIni(f.text, mine, wins));
      else if (f.name === JSONC) map.set(f.name, mergeJson(f.text, mine, wins));
      // any other file we write too (the pause list) is ours: the panel decides it
    } catch { dropped.push(f.name); }
  }
  const put = (ini, json) => {
    if (Object.keys(ini).length) map.set(INI, setIni(map.get(INI) ?? '', ini));
    if (Object.keys(json).length) { try { map.set(JSONC, setJson(map.get(JSONC) ?? '{\n}\n', json)); } catch { map.set(JSONC, setJson('{\n}\n', json)); } }
  };
  // supports only where marked: supports on, nothing added by the slicer itself
  if (only) {
    const style = /"support_type": *"tree/.test(map.get(JSONC) || '') ? 'tree(manual)' : 'normal(manual)';
    put({ support_material: '1', support_material_auto: '0' }, { enable_support: '1', support_type: style });
  }
  if (force) put(force.ini || {}, force.json || {});
  const own = Object.fromEntries(cleanLines(lines));
  put(own, own);
  return { parts: [...map].map(([name, data]) => ({ name, data })), dropped };
}
