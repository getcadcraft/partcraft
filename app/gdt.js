/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gdt.js — GD&T and surface-finish annotations on PartCraft drawings (DOM-free).
 * Every symbol is our own vector geometry (polylines and filled polygons); only plain letters and
 * numbers are text (Helvetica, WinAnsi), so the PDF needs no symbol font.
 *
 * Annotation (stored in the part file under part.drawing.notes):
 *   common  { id:'g<n>', kind:'datum'|'fcf'|'finish', view, at:[u,v] (model mm in the view's 2D
 *             coordinates — the caller turns it into sheet mm), off:[dx,dy] (sheet mm from the
 *             attachment point to the symbol) }
 *   datum   { letter }                                  datum feature symbol (ASME Y14.5)
 *   fcf     { dim?: the id of the dimension the frame hangs on (MW.1755; `at` and `off` are then its place once let go),
 *             char, dia, tol, mod, datums:[{letter, mod, pre?, post?}], pre?, post?, above?, below? }   feature control frame (ASME Y14.5)
 *           pre / post: text in the tolerance cell (12), above / below: one line each (40), per datum pre / post (6);
 *           text may hold symbol codes {dia} {sdia} {square} {proj} {free} {tangent} {unequal} {stat} {cont} {between}  (MW.78)
 *   finish  { ra, process:'any'|'removal'|'noRemoval', note }  surface texture (ASME Y14.36 / ISO 1302)
 *   edge    { state:'burr'|'removed'|'either', size, sizeMin?, dir:''|'v'|'h', general, note }   state of an edge (MW.726, the idea
 *           of ISO 13715). Sizes are millimeters, 0.01 to 10; sizeMin is the second limit and is smaller than size. general:
 *           the one that covers every other edge: no leader, and `off` is its place on the SHEET (not from the attachment point)
 *
 * Proportions: ASME Y14.5-2018 Fig. 3-1 / 3-2 give symbol sizes as multiples of the lettering
 * height h: frame height 2h, characteristic symbols about 1.5h, datum frame 2h square, datum
 * triangle base about h (we use 3 mm for h = 3.5). The surface texture symbol follows ISO 1302
 * (short leg H1 = 1.4h, long leg H2 = 3h, legs at 60° to the surface). Exact standard figures we
 * are not sure of are not claimed: the shapes are drawn to these ratios, not traced.
 * Display list units: sheet millimetres, origin lower-left, y up (as drawing.js makeDrawing).
 */
import { readColor } from './drawing-color.js';
import { charAdvance, CP1252 } from './font.js';
import { t as tr } from './i18n.js';
import { readAnchor } from './drawing-anchors.js';   // ORS4.15
import { END_KINDS, putEnd, resolveLeader } from './drawing-ends.js';   // MW.1725

export const DRAW = {
  h: 3.5,          // lettering height (mm)
  frame: 0.35,     // feature control frame, datum frame, symbol lines
  leader: 0.25,    // leaders
  arrowL: 3, arrowW: 0.9,   // leader arrowhead (as drawing.js dimensions)
  pad: 1.2,        // space each side of compartment contents
};

export const CHARACTERISTICS = {
  straightness: { get label() { return tr('model.gdt.char.straightness'); }, group: 'form', datums: 'none', dia: true, mod: true },
  flatness: { get label() { return tr('model.gdt.char.flatness'); }, group: 'form', datums: 'none', dia: false, mod: false },
  circularity: { get label() { return tr('model.gdt.char.circularity'); }, group: 'form', datums: 'none', dia: false, mod: false },
  cylindricity: { get label() { return tr('model.gdt.char.cylindricity'); }, group: 'form', datums: 'none', dia: false, mod: false },
  profileLine: { get label() { return tr('model.gdt.char.profile_line'); }, group: 'profile', datums: 'optional', dia: false, mod: false },
  profileSurface: { get label() { return tr('model.gdt.char.profile_surface'); }, group: 'profile', datums: 'optional', dia: false, mod: false },
  perpendicularity: { get label() { return tr('model.gdt.char.perpendicularity'); }, group: 'orientation', datums: 'required', dia: true, mod: true },
  angularity: { get label() { return tr('model.gdt.char.angularity'); }, group: 'orientation', datums: 'required', dia: true, mod: true },
  parallelism: { get label() { return tr('model.gdt.char.parallelism'); }, group: 'orientation', datums: 'required', dia: true, mod: true },
  position: { get label() { return tr('model.gdt.char.position'); }, group: 'location', datums: 'required', dia: true, mod: true },
  concentricity: { get label() { return tr('model.gdt.char.concentricity'); }, group: 'location', datums: 'required', dia: true, mod: false, legacy: true },
  symmetry: { get label() { return tr('model.gdt.char.symmetry'); }, group: 'location', datums: 'required', dia: false, mod: false, legacy: true },
  circularRunout: { get label() { return tr('model.gdt.char.circular_runout'); }, group: 'runout', datums: 'required', dia: false, mod: false },
  totalRunout: { get label() { return tr('model.gdt.char.total_runout'); }, group: 'runout', datums: 'required', dia: false, mod: false },
};

/** Y14.5 does not use I, O or Q as datum letters (they read as 1, 0 and O). */
export const DATUM_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'.split('');
export const VIEW_NAMES = ['front', 'top', 'right', 'iso', 'section', 'detail'];
export const PROCESSES = {
  get any() { return tr('model.gdt.process.any'); },
  get removal() { return tr('model.gdt.process.removal'); },
  get noRemoval() { return tr('model.gdt.process.no_removal'); },
};
const MODS = ['', 'M', 'L'];

/** MW.78: the optional text keys that are set (an older record has none of them). */
const extra = (o, keys) => { const r = {}; for (const k of keys) if (typeof o[k] === 'string' && o[k] !== '') r[k] = o[k]; return r; };

export function newAnnotation(kind, props = {}) {
  const base = { id: props.id || 'g1', kind, view: props.view || 'front', at: props.at ? [...props.at] : [0, 0], off: props.off ? [...props.off] : [12, 10] };
  if (kind === 'datum') return { ...base, letter: props.letter || 'A' };
  if (kind === 'fcf') {
    const char = props.char || 'position';
    const c = CHARACTERISTICS[char];
    return {
      ...base, char, dia: props.dia ?? (char === 'position'), tol: props.tol ?? 0.1, mod: props.mod || '',
      datums: props.datums ? props.datums.map((d) => ({ letter: d.letter, mod: d.mod || '', ...extra(d, ['pre', 'post']) })) : c && c.datums === 'required' ? [{ letter: 'A', mod: '' }] : [],
      ...extra(props, ['pre', 'post', 'above', 'below']),
    };
  }
  if (kind === 'finish') return { ...base, ra: props.ra ?? 1.6, process: props.process || 'removal', note: props.note || '' };
  if (kind === 'weld') return { ...base, arrow: props.arrow === undefined ? { type: 'fillet', size: '', length: '' } : props.arrow, other: props.other || null, around: !!props.around, field: !!props.field, tail: props.tail || '', ...(props.dash === 'above' ? { dash: 'above' } : {}) };   // ORS4.13
  if (kind === 'edge') return { ...base, state: props.state || 'removed', size: props.size ?? 0.3, ...(props.sizeMin ? { sizeMin: props.sizeMin } : {}), dir: props.dir || '', general: !!props.general, note: props.note || '' };   // MW.726
  throw new Error(tr('model.gdt.unknown_kind'));
}

// MW.726: the edge symbol
export const EDGE_STATES = ['burr', 'removed', 'either'];
export const EDGE_DIRS = ['', 'v', 'h'];
export const EDGE_MIN = 0.01, EDGE_MAX = 10;
/** The texts of an edge symbol, upper limit first: "+0.5","+0.2" / "-0.2","-0.5" / "±0.5" (Either writes one value). */
export function edgeValues(a) {
  if (a.state === 'either') return ['±' + num(a.size)];
  const sign = a.state === 'burr' ? '+' : '-';
  const list = a.sizeMin === undefined ? [a.size] : a.state === 'burr' ? [a.size, a.sizeMin] : [a.sizeMin, a.size];
  return list.map((v) => sign + num(v));
}

// ORS4.13: welding symbols and the fuller surface texture symbol
export const WELD_TYPES = ['fillet', 'square', 'v', 'bevel', 'plug', 'spot'];
export const ROUGHNESS = ['Ra', 'Rz'];
export const LAYS = ['', 'parallel', 'square', 'cross', 'multi', 'circular', 'radial'];
// MW.1605: the welding symbol standard of a design (part.weldStandard; absent = drawn as before) and the fields it uses
export const WELD_STANDARDS = ['iso', 'aws'];
export const readWeldStandard = (v) => (WELD_STANDARDS.includes(v) ? v : null);
export const WELD_SIZE_KINDS = ['a', 'z'];   // ISO: throat or leg
export const WELD_DASHES = ['below', 'above'];   // ISO: where the dashed line lies; below = absent
const weldSide = (v) => v === null || v === undefined || (typeof v === 'object' && WELD_TYPES.includes(v.type) && ['size', 'length'].every((k) => typeof v[k] === 'string' && v[k].length <= 12)
  && (v.sizeKind === undefined || WELD_SIZE_KINDS.includes(v.sizeKind))
  && (v.count === undefined || (typeof v.count === 'string' && /^\d{0,4}$/.test(v.count)))
  && (v.pitch === undefined || (typeof v.pitch === 'string' && v.pitch.length <= 12)));
/** A side as kept in a record: the new fields only when they hold something. */
export const weldSideRecord = (v) => (v && typeof v === 'object' ? { type: v.type, size: clean(v.size, 12), length: clean(v.length, 12),
  ...(v.sizeKind !== undefined && v.sizeKind !== '' ? { sizeKind: v.sizeKind } : {}), ...(v.count !== undefined && v.count !== '' ? { count: clean(v.count, 12) } : {}), ...(v.pitch !== undefined && v.pitch !== '' ? { pitch: clean(v.pitch, 12) } : {}) } : null);
/** True when a drawing holds a welding symbol with a field an older PartCraft does not know. */
export const usesWeldFields = (d) => !!(d?.notes || []).some((n) => n.kind === 'weld' && (n.dash !== undefined || [n.arrow, n.other].some((v) => v && (v.sizeKind !== undefined || v.count !== undefined || v.pitch !== undefined))));
/** The words written before and after a symbol of one side, under a standard (undefined: as before). */
export function weldWords(v, std) {
  if (!v) return ['', ''];
  if (std === 'iso') {
    const pre = v.size && v.type === 'fillet' && /^[\d.,]/.test(v.size) ? (v.sizeKind || 'a') + v.size : v.size;
    const len = v.count && v.length ? v.count + ' x ' + v.length : v.length;
    return [pre, [len, v.pitch ? '(' + v.pitch + ')' : ''].filter(Boolean).join(' ')];
  }
  if (std === 'aws') return [v.size, v.length && v.pitch ? v.length + '-' + v.pitch : v.length];
  return [v.size, v.length];
}
const sameWeld = (a, b) => !!a && !!b && ['type', 'size', 'length', 'sizeKind', 'count', 'pitch'].every((k) => (a[k] ?? (k === 'sizeKind' ? 'a' : '')) === (b[k] ?? (k === 'sizeKind' ? 'a' : '')));

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

// ---------------------------------------------------------------- MW.78: text and symbols in a frame

/** Symbol codes a frame's text may hold, written {name}; the drawing of each is ours (see richSymbol). */
export const RICH_SYMBOLS = ['dia', 'sdia', 'square', 'proj', 'free', 'tangent', 'unequal', 'stat', 'cont', 'between'];
/** Characters the font draws: ASCII, Latin-1 and the Windows-1252 extras. */
const drawable = (ch) => { const c = ch.codePointAt(0); return (c >= 32 && c < 127) || (c >= 160 && c <= 255) || CP1252[ch] !== undefined; };

/** Split text into runs: [{ text }, { sym }]; { error: [key, params] } when it cannot be drawn. */
export function richTokens(s) {
  const out = [];
  let buf = '';
  const str = String(s ?? '');
  for (let i = 0; i < str.length;) {
    const ch = String.fromCodePoint(str.codePointAt(i));
    if (ch === '{') {
      const j = str.indexOf('}', i);
      if (j < 0) return { error: ['model.gdt.err.brace', {}] };
      const name = str.slice(i + 1, j);
      if (!RICH_SYMBOLS.includes(name)) return { error: ['model.gdt.err.symbol', { name: name.slice(0, 20) }] };
      if (buf) out.push({ text: buf });
      buf = '';
      out.push({ sym: name });
      i = j + 1;
      continue;
    }
    if (ch === '}' || !drawable(ch)) return { error: ['model.gdt.err.char', { ch }] };
    buf += ch;
    i += ch.length;
  }
  if (buf) out.push({ text: buf });
  return out;
}
/** Characters counted as the reader sees them: a symbol is one. */
const richLen = (toks) => toks.reduce((n, t) => n + (t.sym ? 1 : [...t.text].length), 0);
/** null when the cell text is right (or absent), else a plain-English reason. */
function richCheck(v, max) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') return tr('model.gdt.err.text_type');
  const toks = richTokens(v);
  if (toks.error) return tr(toks.error[0], toks.error[1]);
  if (richLen(toks) > max) return tr(max > 12 ? 'model.gdt.err.line_long' : 'model.gdt.err.cell_long', { max });
  return null;
}

/** null when the annotation is right, else a plain-English reason. */
export function validate(a) {
  if (!a || typeof a !== 'object') return tr('model.gdt.missing');
  if (!VIEW_NAMES.includes(a.view) && !/^v[1-9]\d{0,4}$/.test(a.view)) return tr('model.gdt.unknown_view');   // ORS4.12: or an added view
  if (a.kind === 'datum') return DATUM_LETTERS.includes(a.letter) ? null : tr('model.gdt.datum_letter');
  if (a.kind === 'finish') {
    if (!fin(a.ra) || a.ra <= 0 || a.ra > 1000) return tr('model.gdt.ra_range');
    if (!PROCESSES[a.process]) return tr('model.gdt.process_unknown');
    if (typeof a.note !== 'string' || a.note.length > 40) return tr('model.gdt.note_long');
    if (a.param !== undefined && !ROUGHNESS.includes(a.param)) return tr('draw.weld.err.param');   // ORS4.13
    if (a.lay !== undefined && !LAYS.includes(a.lay)) return tr('draw.weld.err.lay');
    if (a.allowance !== undefined && !(fin(a.allowance) && a.allowance > 0 && a.allowance <= 1000)) return tr('draw.weld.err.allowance');
    return null;
  }
  if (a.kind === 'edge') {   // MW.726
    const inRange = (v) => fin(v) && v >= EDGE_MIN && v <= EDGE_MAX;
    if (!EDGE_STATES.includes(a.state)) return tr('draw.edge.err.state');
    if (!inRange(a.size) || (a.sizeMin !== undefined && !inRange(a.sizeMin))) return tr('draw.edge.err.size');
    if (a.sizeMin !== undefined && a.sizeMin >= a.size) return tr('draw.edge.err.order');
    if (!EDGE_DIRS.includes(a.dir)) return tr('draw.edge.err.dir');
    if (typeof a.general !== 'boolean') return tr('draw.edge.err.general');
    if (typeof a.note !== 'string' || a.note.length > 40) return tr('model.gdt.note_long');
    return null;
  }
  if (a.kind === 'weld') {   // ORS4.13
    if (!weldSide(a.arrow) || !weldSide(a.other)) return tr('draw.weld.err.side');
    if (!a.arrow && !a.other) return tr('draw.weld.err.none');
    if (typeof a.tail !== 'string' || a.tail.length > 40) return tr('model.gdt.note_long');
    if (a.dash !== undefined && !WELD_DASHES.includes(a.dash)) return tr('draw.weld.err.side');
    return null;
  }
  if (a.kind !== 'fcf') return tr('model.gdt.unknown_kind');
  const c = CHARACTERISTICS[a.char];
  if (!c) return tr('model.gdt.unknown_char');
  if (!fin(a.tol) || a.tol <= 0 || a.tol > 1000) return tr('model.gdt.tol_range');
  if (a.dia && !c.dia) return tr('model.gdt.no_dia', { label: c.label });
  if (!MODS.includes(a.mod)) return tr('model.gdt.mod_values');
  if (a.mod && !c.mod) return tr('model.gdt.no_mod', { label: c.label });
  if (!Array.isArray(a.datums) || a.datums.length > 3) return tr('model.gdt.max_datums');
  if (c.datums === 'none' && a.datums.length) return tr('model.gdt.form_no_datums', { label: c.label });
  if (c.datums === 'required' && !a.datums.length) return tr('model.gdt.needs_datum', { label: c.label });
  for (const [k, max] of [['pre', 12], ['post', 12], ['above', 40], ['below', 40]]) { const w = richCheck(a[k], max); if (w) return w; }   // MW.78
  const seen = new Set();
  for (const d of a.datums) {
    for (const k of ['pre', 'post']) { const w = richCheck(d && d[k], 6); if (w) return w; }
    if (!d || !DATUM_LETTERS.includes(d.letter)) return tr('model.gdt.datum_ref_letter');
    if (seen.has(d.letter)) return tr('model.gdt.datum_twice', { letter: d.letter });
    seen.add(d.letter);
    if (!MODS.includes(d.mod)) return tr('model.gdt.datum_mod_values');
    // kept simple: datum modifiers only where the characteristic itself takes modifiers
    if (d.mod && !c.mod) return tr('model.gdt.no_datum_mod', { label: c.label });
  }
  return null;
}

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, max);

/** Check untrusted notes from a file; returns clean copies or throws Error. */
export function readNotes(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error(tr('model.gdt.notes_not_list'));
  if (raw.length > 500) throw new Error(tr('model.gdt.notes_too_many'));
  const ids = new Set();
  const pair = (v, lim) => Array.isArray(v) && v.length === 2 && v.every((x) => fin(x) && Math.abs(x) <= lim);
  return raw.map((n, i) => {
    const bad = (key) => new Error(tr(key, { n: i + 1 }));
    if (!n || typeof n !== 'object') throw bad('model.gdt.note.not_note');
    if (typeof n.id !== 'string' || !/^g\d{1,9}$/.test(n.id) || ids.has(n.id)) throw bad('model.gdt.note.bad_id');
    ids.add(n.id);
    if (!['datum', 'fcf', 'finish', 'weld', 'edge'].includes(n.kind)) throw bad('model.gdt.note.unknown_kind');   // ORS4.13: weld; MW.726: edge
    if (!VIEW_NAMES.includes(n.view) && !/^v[1-9]\d{0,4}$/.test(n.view)) throw bad('model.gdt.note.unknown_view');   // ORS4.12: or an added view
    if (!pair(n.at, 1e6)) throw bad('model.gdt.note.bad_at');
    if (!pair(n.off, 2000)) throw bad('model.gdt.note.bad_off');
    const a = { id: n.id, kind: n.kind, view: n.view, at: [...n.at], off: [...n.off] };
    if (n.ref !== undefined && n.ref !== null) { const r = readAnchor(n.ref); if (!r || r.k === 'uv') throw bad('model.gdt.note.bad_at'); a.ref = r; }   // ORS4.15: the edge the symbol holds
    if (n.on !== undefined) { if (typeof n.on !== 'string' || !/^a[1-9]\d{0,5}$/.test(n.on) || !fin(n.t) || n.t < 0 || n.t > 1) throw bad('model.gdt.note.bad_at'); a.on = n.on; a.t = n.t; }   // MW.79: on an alignment line
    if (n.dim !== undefined && n.dim !== null) { if (n.kind !== 'fcf' || typeof n.dim !== 'string' || !/^m[1-9]\d{0,5}$/.test(n.dim)) throw bad('model.gdt.note.bad_at'); a.dim = n.dim; }   // MW.1755: the frame hangs on a dimension
    if (n.kind === 'datum') a.letter = clean(n.letter, 2);
    else if (n.kind === 'finish') { Object.assign(a, { ra: n.ra, process: n.process, note: clean(n.note, 40) }); for (const k of ['param', 'lay', 'allowance']) if (n[k] !== undefined && n[k] !== '' && !(k === 'param' && n[k] === 'Ra')) a[k] = n[k]; }   // ORS4.13
    else if (n.kind === 'edge') {   // MW.726: values are not repaired; validate refuses them in words
      Object.assign(a, { state: n.state, size: n.size, ...(n.sizeMin !== undefined && n.sizeMin !== null ? { sizeMin: n.sizeMin } : {}), dir: n.dir ?? '', general: n.general ?? false, note: clean(n.note, 40) });
    }
    else if (n.kind === 'weld') {   // ORS4.13
      Object.assign(a, { arrow: weldSideRecord(n.arrow), other: weldSideRecord(n.other), around: n.around === true, field: n.field === true, tail: clean(n.tail, 40) });
      if (n.dash !== undefined && n.dash !== 'below') a.dash = n.dash;   // MW.1605
    } else {
      if (!Array.isArray(n.datums) || n.datums.length > 3) throw bad('model.gdt.note.bad_datums');
      const txt = (o, keys) => { const r = {}; for (const k of keys) if (o && typeof o[k] === 'string' && o[k] !== '') r[k] = clean(o[k], 400); return r; };   // MW.78: cut by validate, not here
      Object.assign(a, { char: n.char, dia: n.dia === true, tol: n.tol, mod: n.mod ?? '', datums: n.datums.map((d) => ({ letter: clean(d && d.letter, 2), mod: (d && d.mod) ?? '', ...txt(d, ['pre', 'post']) })), ...txt(n, ['pre', 'post', 'above', 'below']) });
    }
    if (typeof n.src === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(n.src)) a.src = n.src;   // 0.14 MW.405: the annotation on the part this symbol was made from
    if (readColor(n.color)) a.color = readColor(n.color);   // MW.178
    if (END_KINDS.includes(n.head)) a.head = n.head;   // MW.1725: this symbol's own leader end
    const why = validate(a);
    if (why) throw new Error(tr('model.gdt.note.invalid', { n: i + 1, why: why.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase()) }));
    return a;
  });
}

const num = (v) => String(Number(v.toFixed(4)));

/** Short ASCII description for lists. */
export function describe(a) {
  if (a.kind === 'datum') return tr('model.gdt.describe.datum', { letter: a.letter });
  if (a.kind === 'finish') { const s = a.note ? tr('model.gdt.describe.finish_note', { ra: num(a.ra), process: PROCESSES[a.process], note: a.note }) : tr('model.gdt.describe.finish', { ra: num(a.ra), process: PROCESSES[a.process] }); return a.param === 'Rz' ? s.replace('Ra', 'Rz') : s; }
  if (a.kind === 'edge') {   // MW.726
    return [tr('draw.edge.describe.' + a.state, { values: edgeValues(a).join(' / ') }), a.dir ? tr('draw.edge.describe.dir_' + a.dir) : '', a.general ? tr('draw.edge.describe.general') : '', a.note].filter(Boolean).join(' | ');
  }
  if (a.kind === 'weld') {   // ORS4.13
    const side = (v, key) => (v ? tr(key, { type: tr('draw.weld.type.' + v.type), size: [(v.sizeKind && v.size ? v.sizeKind : '') + v.size, v.count && v.length ? v.count + ' x ' + v.length : v.length, v.pitch ? '(' + v.pitch + ')' : ''].filter(Boolean).join(' / ') }) : '');
    return [side(a.arrow, 'draw.weld.describe.arrow'), side(a.other, 'draw.weld.describe.other'), a.around ? tr('draw.weld.around') : '', a.field ? tr('draw.weld.field') : '', a.tail].filter(Boolean).join(' | ');
  }
  const c = CHARACTERISTICS[a.char];
  const m = (x) => (x ? ' (' + x + ')' : '');
  const label = c.label.replace(/ \(.*\)$/, ''), tol = num(a.tol);
  const say = (v) => (richTokens(v) || []).map((t) => (t.sym ? ' ' + tr('model.gdt.sym.' + t.sym) + ' ' : t.text)).join('').replace(/ {2,}/g, ' ').trim();   // MW.78: symbols in words
  const around = (o, s) => [o.pre ? tr('model.gdt.describe.before', { text: say(o.pre) }) : '', s, o.post ? tr('model.gdt.describe.after', { text: say(o.post) }) : ''].filter(Boolean).join(' ');
  return [a.above ? tr('model.gdt.describe.above', { text: say(a.above) }) : '',
    around(a, (a.dia ? tr('model.gdt.describe.tol_dia', { label, tol }) : tr('model.gdt.describe.tol', { label, tol })) + m(a.mod)),
    ...a.datums.map((d) => around(d, d.letter + m(d.mod))),
    a.below ? tr('model.gdt.describe.below', { text: say(a.below) }) : ''].filter(Boolean).join(' | ');
}

// ---------------------------------------------------------------- geometry

export function circlePts(c, r, n = 32, a0 = 0, sweep = 2 * Math.PI) {
  const pts = [];
  const closed = Math.abs(sweep - 2 * Math.PI) < 1e-12;
  const m = closed ? n : n;
  for (let i = 0; i <= m; i++) { const t = a0 + sweep * i / n; pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  return pts;
}
const poly = (pts, segs) => { for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); };
const textW = (s, size) => { let w = 0; for (const ch of s) w += charAdvance(ch); return w / 1000 * size; };

/** The end of a leader at `tip` (MW.1725: any kind of drawing-ends.js; strokes go to `segs`, the leader's own pen). */
function leaderHead(fills, segs, tip, from, kind) {
  const dx = tip[0] - from[0], dy = tip[1] - from[1], l = Math.hypot(dx, dy) || 1;
  putEnd(fills, segs, kind, tip, [dx / l, dy / l], { L: DRAW.arrowL, w: DRAW.arrowW });
}

/** Characteristic symbol centred at c, about 1.5h tall (Y14.5 Fig. 3-1 proportions). */
function charSymbol(key, c, segs, fills) {
  const r = 0.75 * DRAW.h;       // half of 1.5h
  const [cx, cy] = c;
  const L = (x1, y1, x2, y2) => segs.push([cx + x1 * r, cy + y1 * r, cx + x2 * r, cy + y2 * r]);
  const C = (x, y, rr, a0 = 0, sw = 2 * Math.PI, n = 32) => poly(circlePts([cx + x * r, cy + y * r], rr * r, n, a0, sw), segs);
  const s60 = Math.sin(Math.PI / 3), c60 = Math.cos(Math.PI / 3);
  switch (key) {
    case 'straightness': L(-1, 0, 1, 0); break;
    case 'flatness': L(-1, -0.4, 0.55, -0.4); L(0.55, -0.4, 1, 0.4); L(1, 0.4, -0.55, 0.4); L(-0.55, 0.4, -1, -0.4); break;
    case 'circularity': C(0, 0, 0.85); break;
    case 'cylindricity': {
      C(0, 0, 0.55);
      // two lines at 60° tangent to the circle
      const nx = -s60, ny = c60;
      for (const s of [1, -1]) L(nx * 0.55 * s - c60 * 1.1, ny * 0.55 * s - s60 * 1.1, nx * 0.55 * s + c60 * 1.1, ny * 0.55 * s + s60 * 1.1);
      break;
    }
    case 'profileLine': C(0, -0.45, 0.95, 0, Math.PI, 24); break;
    case 'profileSurface': C(0, -0.45, 0.95, 0, Math.PI, 24); L(-0.95, -0.45, 0.95, -0.45); break;
    case 'perpendicularity': L(-0.9, -0.85, 0.9, -0.85); L(0, -0.85, 0, 0.95); break;
    case 'angularity': {
      const len = 2.1, a = Math.PI / 6;
      L(-0.95, -0.75, 0.95, -0.75); L(-0.95, -0.75, -0.95 + len * Math.cos(a), -0.75 + len * Math.sin(a));
      break;
    }
    case 'parallelism': for (const dx of [-0.35, 0.35]) L(dx - c60 * 1.05, -s60 * 1.05, dx + c60 * 1.05, s60 * 1.05); break;
    case 'position': C(0, 0, 0.6); L(-1, 0, 1, 0); L(0, -1, 0, 1); break;
    case 'concentricity': C(0, 0, 0.4); C(0, 0, 0.9); break;
    case 'symmetry': L(-0.6, 0.5, 0.6, 0.5); L(-1, 0, 1, 0); L(-0.6, -0.5, 0.6, -0.5); break;
    case 'circularRunout': case 'totalRunout': {
      // 45° arrow(s) with filled heads (the arrow of runout); total runout: two, joined at the foot
      const xs = key === 'totalRunout' ? [-0.75, 0.15] : [-0.4];
      for (const x0 of xs) {
        const a = [cx + x0 * r, cy - 0.9 * r], b = [cx + (x0 + 1.1) * r, cy + 0.6 * r];
        segs.push([a[0], a[1], b[0], b[1]]);
        const ux = (b[0] - a[0]), uy = (b[1] - a[1]), l = Math.hypot(ux, uy);
        const tip = [b[0] + ux / l * 0.45 * r, b[1] + uy / l * 0.45 * r];
        const k = 0.5 * r, w = 0.22 * r;
        fills.push({ pts: [tip, [tip[0] - ux / l * k - uy / l * w, tip[1] - uy / l * k + ux / l * w], [tip[0] - ux / l * k + uy / l * w, tip[1] - uy / l * k - ux / l * w]] });
      }
      if (key === 'totalRunout') L(-0.75, -0.9, 0.15, -0.9);
      break;
    }
    default: throw new Error('Unknown characteristic ' + key);   // i18n-ignore: developer error (validate() refuses unknown characteristics first)
  }
}

/** Diameter symbol (circle with a 60° slash), centred at c, about cap height. */
function diaSymbol(c, segs) {
  const r = 0.36 * DRAW.h;
  poly(circlePts(c, r, 32), segs);
  const l = r * 1.35, a = Math.PI / 3;
  segs.push([c[0] - l * Math.cos(a), c[1] - l * Math.sin(a), c[0] + l * Math.cos(a), c[1] + l * Math.sin(a)]);
}
const DIA_W = 0.9 * DRAW.h;

/** Material modifier: circled M or L, the letter drawn as strokes. */
function modSymbol(letter, c, segs) {
  const r = 0.48 * DRAW.h;
  poly(circlePts(c, r, 32), segs);
  const u = r * 0.5, [x, y] = c;
  if (letter === 'M') poly([[x - u, y - u], [x - u, y + u], [x, y - 0.1 * u], [x + u, y + u], [x + u, y - u]], segs);
  else poly([[x - 0.6 * u, y + u], [x - 0.6 * u, y - u], [x + 0.75 * u, y - u]], segs);
}
const MOD_W = 1.05 * DRAW.h;

// ---- MW.78: symbols written in a frame's text. Each is drawn from lines to these ratios of the lettering height h; not traced
// from a standard figure. A letter in a symbol is drawn as strokes (GLYPH, on a -1..1 square), never as font text.
const GLYPH = {
  P: [[[-0.6, -1], [-0.6, 1], [0.4, 1], [0.7, 0.7], [0.7, 0.3], [0.4, 0], [-0.6, 0]]],
  F: [[[-0.6, -1], [-0.6, 1], [0.7, 1]], [[-0.6, 0], [0.4, 0]]],
  T: [[[-0.7, 1], [0.7, 1]], [[0, 1], [0, -1]]],
  U: [[[-0.6, 1], [-0.6, -0.5], [-0.3, -1], [0.3, -1], [0.6, -0.5], [0.6, 1]]],
  C: [[[0.7, 0.6], [0.4, 1], [-0.4, 1], [-0.7, 0.6], [-0.7, -0.6], [-0.4, -1], [0.4, -1], [0.7, -0.6]]],
  S: [[[0.6, 0.6], [0.3, 1], [-0.3, 1], [-0.6, 0.6], [-0.6, 0.3], [-0.3, 0], [0.3, 0], [0.6, -0.3], [0.6, -0.6], [0.3, -1], [-0.3, -1], [-0.6, -0.6]]],
};
function glyph(ch, cx, cy, u, segs) { for (const pl of GLYPH[ch]) poly(pl.map(([x, y]) => [cx + x * u, cy + y * u]), segs); }
const SYMBOL_W = { dia: DIA_W, sdia: 1.5 * DRAW.h, square: 1.0 * DRAW.h, proj: MOD_W, free: MOD_W, tangent: MOD_W, unequal: MOD_W, stat: 1.9 * DRAW.h, cont: 1.9 * DRAW.h, between: 1.6 * DRAW.h };
/** One symbol centred at c, in a cell SYMBOL_W[name] wide. */
function richSymbol(name, c, segs, fills) {
  const h = DRAW.h, [x, y] = c;
  const circled = (ch) => { const r = 0.48 * h; poly(circlePts(c, r, 32), segs); glyph(ch, x, y, r * 0.5, segs); };
  const L2 = (a, b) => segs.push([a[0], a[1], b[0], b[1]]);
  switch (name) {
    case 'dia': diaSymbol(c, segs); break;
    case 'sdia': {   // an S drawn as strokes, then the diameter symbol
      glyph('S', x - 0.5 * h, y, 0.3 * h, segs);
      diaSymbol([x + 0.35 * h, y], segs);
      break;
    }
    case 'square': { const r = 0.34 * h; poly([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]], segs); break; }
    case 'proj': circled('P'); break;
    case 'free': circled('F'); break;
    case 'tangent': circled('T'); break;
    case 'unequal': circled('U'); break;
    case 'stat': case 'cont': {   // two letters in a box with the ends rounded off by cut corners
      const hw = 0.85 * h, hh = 0.5 * h, k = 0.25 * h;
      poly([[x - hw + k, y - hh], [x + hw - k, y - hh], [x + hw, y - hh + k], [x + hw, y + hh - k], [x + hw - k, y + hh], [x - hw + k, y + hh], [x - hw, y + hh - k], [x - hw, y - hh + k], [x - hw + k, y - hh]], segs);
      const [p, q] = name === 'stat' ? ['S', 'T'] : ['C', 'F'];
      glyph(p, x - 0.33 * h, y, 0.26 * h, segs); glyph(q, x + 0.33 * h, y, 0.26 * h, segs);
      break;
    }
    case 'between': {   // a line with an arrowhead at each end
      const hw = 0.7 * h, k = 0.45 * h, w = 0.16 * h;
      L2([x - hw, y], [x + hw, y]);
      fills.push({ pts: [[x - hw, y], [x - hw + k, y + w], [x - hw + k, y - w]] }, { pts: [[x + hw, y], [x + hw - k, y + w], [x + hw - k, y - w]] });
      break;
    }
    default: throw new Error('Unknown symbol ' + name);   // i18n-ignore: developer error (validate() refuses unknown symbols first)
  }
}
/** Width of text that may hold symbol codes, at lettering height `size`. */
function richW(s, size = DRAW.h) {
  const toks = richTokens(s);
  if (toks.error) return textW(String(s ?? ''), size);
  return toks.reduce((w, t) => w + (t.sym ? SYMBOL_W[t.sym] * size / DRAW.h : textW(t.text, size)), 0);
}
/** Lay the runs of `s` from x along the row centred at yc: text runs go to `texts`, symbols to `segs` and `fills`. Returns the end x. */
function richPut(s, x, yc, segs, fills, texts) {
  const h = DRAW.h, toks = richTokens(s);
  if (toks.error) return x;
  for (const t of toks) {
    if (t.sym) { richSymbol(t.sym, [x + SYMBOL_W[t.sym] / 2, yc], segs, fills); x += SYMBOL_W[t.sym]; }
    else { texts.push({ x, y: yc - 0.35 * h, size: h, text: t.text, anchor: 'start' }); x += textW(t.text, h); }
  }
  return x;
}

function boxOf(strokes, fills, texts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (const s of strokes) for (const g of s.segs) { add(g[0], g[1]); add(g[2], g[3]); }
  for (const f of fills) for (const p of f.pts) add(p[0], p[1]);
  for (const t of texts) {
    const w = textW(t.text, t.size), dx = t.anchor === 'middle' ? -w / 2 : t.anchor === 'end' ? -w : 0;
    add(t.x + dx, t.y - 0.25 * t.size); add(t.x + dx + w, t.y + 0.75 * t.size);
  }
  return [x0, y0, x1, y1];
}

/** Nearest point of a rectangle [x0,y0,x1,y1] to p (p itself when inside). */
function nearestOnBox(b, p) { return [Math.min(b[2], Math.max(b[0], p[0])), Math.min(b[3], Math.max(b[1], p[1]))]; }
const inside = (b, p) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3];

/** MW.1605: the annotate function composeSheet takes, drawing welding symbols by the standard of the design `doc` (part or assembly). */
export const annotateWith = (doc) => (n, anchor, ends = null) => annotationGeometry(n, anchor, { weld: doc?.weldStandard, ...ends });

/**
 * Geometry of one annotation with its attachment point at `anchor` (sheet mm).
 * `opts.weld`: the design's welding symbol standard, 'iso' or 'aws' (MW.1605); absent draws welding symbols as before.
 * `opts.sheet` and `opts.drawing` (MW.1725): the two levels a leader's end is chosen at, under the symbol's own `head`.
 * → { strokes:[{width, segs}], fills:[{pts}], texts, box:[x0,y0,x1,y1], parts? }
 * `parts` (fcf) lists the compartment rectangles, for tests and hit tests.
 */
export function annotationGeometry(a, anchor, opts = {}) {
  const h = DRAW.h;
  const frame = { width: DRAW.frame, segs: [] }, leader = { width: DRAW.leader, segs: [] };
  const fills = [], texts = [];
  const P = [anchor[0] + a.off[0], anchor[1] + a.off[1]];
  const out = { strokes: [frame, leader], fills, texts };
  const rect = (x0, y0, x1, y1, segs) => segs.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
  const leaderTo = (from) => { if (Math.hypot(anchor[0] - from[0], anchor[1] - from[1]) > DRAW.arrowL * 1.2) { leader.segs.push([from[0], from[1], anchor[0], anchor[1]]); leaderHead(fills, leader.segs, anchor, from, resolveLeader(a.head, opts.sheet, opts.drawing)); } };

  if (a.kind === 'fcf') {
    const H = 2 * h, pad = DRAW.pad, y0 = P[1] - H / 2, y1 = P[1] + H / 2, ty = P[1] - 0.35 * h;
    const parts = [];
    let x = P[0];
    // [symbol]
    parts.push({ kind: 'char', box: [x, y0, x + H, y1] });
    charSymbol(a.char, [x + H / 2, P[1]], frame.segs, fills);
    x += H;
    // [dia tol mod]
    const tolText = num(a.tol);
    const preW = a.pre ? richW(a.pre) + 0.6 : 0, postW = a.post ? richW(a.post) : 0;   // MW.78: the cell widens to its text
    let w = pad + preW + (a.dia ? DIA_W : 0) + textW(tolText, h) + (a.mod ? 0.6 + MOD_W : 0) + (a.post ? 0.6 + postW : 0) + pad;
    w = Math.max(w, H);
    let cx = x + pad;
    if (a.pre) cx = richPut(a.pre, cx, P[1], frame.segs, fills, texts) + 0.6;
    if (a.dia) { diaSymbol([cx + DIA_W / 2, P[1]], frame.segs); cx += DIA_W; }
    texts.push({ x: cx, y: ty, size: h, text: tolText, anchor: 'start' });
    cx += textW(tolText, h);
    if (a.mod) { modSymbol(a.mod, [cx + 0.6 + MOD_W / 2, P[1]], frame.segs); cx += 0.6 + MOD_W; }
    if (a.post) richPut(a.post, cx + 0.6, P[1], frame.segs, fills, texts);
    parts.push({ kind: 'tol', box: [x, y0, x + w, y1] });
    x += w;
    // [datum mod] …
    for (const d of a.datums) {
      const dpre = d.pre ? richW(d.pre) + 0.6 : 0, dpost = d.post ? richW(d.post) : 0;   // MW.78
      const inner = dpre + textW(d.letter, h) + (d.mod ? 0.6 + MOD_W : 0) + (d.post ? 0.6 + dpost : 0);
      const dw = Math.max(H, pad + inner + pad);
      let sx = x + (dw - inner) / 2;
      if (d.pre) sx = richPut(d.pre, sx, P[1], frame.segs, fills, texts) + 0.6;
      texts.push({ x: sx, y: ty, size: h, text: d.letter, anchor: 'start' });
      sx += textW(d.letter, h);
      if (d.mod) { modSymbol(d.mod, [sx + 0.6 + MOD_W / 2, P[1]], frame.segs); sx += 0.6 + MOD_W; }
      if (d.post) richPut(d.post, sx + 0.6, P[1], frame.segs, fills, texts);
      parts.push({ kind: 'datum', letter: d.letter, box: [x, y0, x + dw, y1] });
      x += dw;
    }
    rect(P[0], y0, x, y1, frame.segs);
    for (const p of parts.slice(1)) frame.segs.push([p.box[0], y0, p.box[0], y1]);
    const fb = [P[0], y0, x, y1];
    // MW.78: a line above and one below, left-aligned to the frame at the same lettering height; both are inside out.box
    if (a.above) richPut(a.above, P[0], y1 + 1.2 + 0.25 * h + 0.35 * h, frame.segs, fills, texts);
    if (a.below) richPut(a.below, P[0], y0 - 1.5 - 0.75 * h + 0.35 * h, frame.segs, fills, texts);
    if (!inside(fb, anchor)) leaderTo(nearestOnBox(fb, anchor));
    out.parts = parts;
    out.frameBox = fb;
  } else if (a.kind === 'datum') {
    // square frame 2h centred at P, letter centred; leader to an equilateral filled triangle whose base sits on the feature at the anchor
    const S = 2 * h;
    const fb = [P[0] - S / 2, P[1] - S / 2, P[0] + S / 2, P[1] + S / 2];
    rect(fb[0], fb[1], fb[2], fb[3], frame.segs);
    texts.push({ x: P[0], y: P[1] - 0.35 * h, size: h, text: a.letter, anchor: 'middle' });
    // the triangle sits on the feature (drawn square to the nearer sheet axis, as a surface seen
    // edge-on in an orthographic view); the leader may run at any angle from the frame to its apex
    const dx = P[0] - anchor[0], dy = P[1] - anchor[1];
    const vertical = Math.abs(dx) <= 2 * Math.abs(dy);   // apex up or down unless the leader runs mostly sideways
    const ux = vertical ? 0 : Math.sign(dx), uy = vertical ? (dy < 0 ? -1 : 1) : 0;   // from the feature toward the frame
    const side = 3, th = side * Math.sqrt(3) / 2;
    const apex = [anchor[0] + ux * th, anchor[1] + uy * th];
    fills.push({ pts: [[anchor[0] - uy * side / 2, anchor[1] + ux * side / 2], [anchor[0] + uy * side / 2, anchor[1] - ux * side / 2], apex] });
    const start = nearestOnBox(fb, apex);
    if (!inside(fb, apex) && Math.hypot(start[0] - apex[0], start[1] - apex[1]) > 1e-9) leader.segs.push([start[0], start[1], apex[0], apex[1]]);
    out.frameBox = fb;
    out.triangle = fills[0].pts;
  } else if (a.kind === 'finish') {
    // ISO 1302: legs at 60° to the surface, short leg H1 = 1.4h, long leg H2 = 3h. The requirement
    // (here Ra) is written under the long leg's horizontal extension (ISO 1302 position "a").
    const H1 = 1.4 * h, H2 = 3 * h, k = 1 / Math.tan(Math.PI / 3);
    const tip = P;
    const sTop = [tip[0] - H1 * k, tip[1] + H1], lTop = [tip[0] + H2 * k, tip[1] + H2];
    frame.segs.push([tip[0], tip[1], sTop[0], sTop[1]], [tip[0], tip[1], lTop[0], lTop[1]]);
    if (a.process === 'removal') frame.segs.push([sTop[0], sTop[1], tip[0] + H1 * k, tip[1] + H1]);
    if (a.process === 'noRemoval') { const rc = H1 / 3; poly(circlePts([tip[0], tip[1] + 2 * rc], rc, 32), frame.segs); out.circle = { c: [tip[0], tip[1] + 2 * rc], r: rc }; }
    const raText = (a.param || 'Ra') + ' ' + num(a.ra);   // ORS4.13: Rz, lay, machining allowance
    const ext = Math.max(textW(raText, h), a.note ? textW(a.note, 2.5) : 0) + 2;
    if (a.allowance) texts.push({ x: sTop[0] - 1, y: tip[1] + 0.2, size: 2.5, text: num(a.allowance), anchor: 'end' });
    if (a.lay) {
      const x = tip[0] + H1 * k + 3, y = tip[1] + 0.4, g = frame.segs;
      if (a.lay === 'parallel') g.push([x, y + 0.8, x + 3, y + 0.8], [x, y + 2.2, x + 3, y + 2.2]);
      else if (a.lay === 'square') g.push([x, y, x + 3, y], [x + 1.5, y, x + 1.5, y + 3]);
      else if (a.lay === 'cross') g.push([x, y, x + 3, y + 3], [x, y + 3, x + 3, y]);
      else texts.push({ x, y, size: h, text: { multi: 'M', circular: 'C', radial: 'R' }[a.lay], anchor: 'start' });
    }
    frame.segs.push([lTop[0], lTop[1], lTop[0] + ext, lTop[1]]);
    texts.push({ x: lTop[0] + 1, y: lTop[1] - 1 - 0.75 * h, size: h, text: raText, anchor: 'start' });
    if (a.note) texts.push({ x: lTop[0] + 1, y: lTop[1] + 1, size: 2.5, text: a.note, anchor: 'start' });
    if (Math.hypot(a.off[0], a.off[1]) > 1e-9) leaderTo(tip);
  } else if (a.kind === 'weld') weldGeometry(a, anchor, P, frame, fills, texts, leaderTo, readWeldStandard(opts.weld));   // ORS4.13
  else if (a.kind === 'edge') edgeGeometry(a, anchor, P, frame, texts, leaderTo);   // MW.726
  else throw new Error(tr('model.gdt.unknown_kind'));
  out.box = boxOf(out.strokes, fills, texts);
  return out;
}

/**
 * MW.726: an edge symbol in its plain form: a corner mark of two strokes at a right angle (one upright, one level, meeting at
 * the lower left, point P) with the values beside it: inside the corner; with direction 'v' left of the upright stroke; with 'h'
 * under the level stroke. Two limits are stacked, upper over lower. A leader runs to the edge, none on the general one.
 * Our own drawing of the common form; not checked against the text of ISO 13715.
 */
function edgeGeometry(a, anchor, P, frame, texts, leaderTo) {
  const h = DRAW.h, g = frame.segs, [x, y] = P;
  const values = edgeValues(a), step = 1.25 * h;
  const wide = Math.max(...values.map((s) => textW(s, h)));
  const up = Math.max(2.4 * h, values.length * step + 0.8), along = Math.max(2.4 * h, a.dir === 'v' ? 0 : wide + 2);
  g.push([x, y, x, y + up], [x, y, x + along, y]);
  values.forEach((text, i) => {
    const k = values.length - 1 - i;   // the upper limit is the upper line
    if (a.dir === 'v') texts.push({ x: x - 1, y: y + 0.9 + k * step, size: h, text, anchor: 'end' });
    else if (a.dir === 'h') texts.push({ x: x + 1, y: y - 0.9 - 0.75 * h - i * step, size: h, text, anchor: 'start' });
    else texts.push({ x: x + 1, y: y + 0.9 + k * step, size: h, text, anchor: 'start' });
  });
  if (a.note) texts.push({ x: x + along + 1.5, y: y + 0.4, size: 2.5, text: a.note, anchor: 'start' });
  if (a.general) return;
  // the leader ends at the corner; from above and right of it, at the nearest point of the mark, so it does not run through the values
  const to = anchor[0] > x && anchor[1] > y ? nearestOnBox([x, y, x + along, y + up], anchor) : P;
  leaderTo(to);
}

const WELD_DASH_GAP = 1.4;   // sheet mm between the reference line and the dashed one

/**
 * ORS4.13: a welding symbol: the arrow to the joint, the reference line, and one symbol on each side that is used, the all-around
 * circle, the field-weld flag and the tail with a note. MW.1605: `std` is the design's welding symbol standard.
 *   absent: the arrow side below the line, the other side above it, size to the left and length to the right, as typed
 *   'aws':  the same places; an intermittent weld is written length-pitch
 *   'iso':  a dashed line beside the reference line (below it, or above with a.dash 'above'); the arrow side symbol stands on the
 *           reference line, the other side symbol on the dashed line; two equal sides have no dashed line. Fillet size with its
 *           letter (a or z); intermittent welds as number x length (spacing)
 * Our own drawing from what is generally published about the two systems; not checked against the text of ISO 2553 or AWS A2.4.
 */
function weldGeometry(a, anchor, P, frame, fills, texts, leaderTo, std) {
  const g = frame.segs, dir = a.off[0] < 0 ? -1 : 1, h = 3;
  const arrowW = weldWords(a.arrow, std), otherW = weldWords(a.other, std);
  const widthOf = (v, w) => (v ? textW(w[0], h) + textW(w[1], h) + 10 : 0);
  const L = Math.max(24, widthOf(a.arrow, arrowW), widthOf(a.other, otherW)) + (a.field ? 4 : 0);
  const end = P[0] + dir * L, left = Math.min(P[0], end), y = P[1];
  g.push([P[0], y, end, y]);
  const lead = Math.max(textW(arrowW[0] || '', h), textW(otherW[0] || '', h));
  const sx = left + 4 + (a.field ? 2 : 0) + lead + (L - 8 - lead - Math.max(textW(arrowW[1] || '', h), textW(otherW[1] || '', h)) - 4) / 2;
  const sym = (v, words, s, base) => {   // s: -1 the symbol hangs below the line `base`, 1 it stands on it
    if (!v) return;
    const at = (x, d) => [sx + x, base + s * d];
    const line = (...pts) => { for (let i = 0; i + 1 < pts.length; i++) g.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); };
    if (v.type === 'fillet') line(at(0, 0), at(0, 4), at(4, 0));
    else if (v.type === 'square') { line(at(0.8, 0), at(0.8, 4)); line(at(3, 0), at(3, 4)); }
    else if (v.type === 'v') line(at(0, 4), at(2, 0), at(4, 4));
    else if (v.type === 'bevel') { line(at(0.8, 0), at(0.8, 4)); line(at(0.8, 0), at(4, 4)); }
    else if (v.type === 'plug') line(at(0, 0), at(0, 3), at(4, 3), at(4, 0));
    else poly(circlePts(at(2, 2.1), 2.1, 24), g);
    const ty = s < 0 ? base - 3.6 : base + 0.9;
    if (words[0]) texts.push({ x: sx - 1, y: ty, size: h, text: words[0], anchor: 'end' });
    if (words[1]) texts.push({ x: sx + 5.2, y: ty, size: h, text: words[1], anchor: 'start' });
  };
  if (std !== 'iso') { sym(a.arrow, arrowW, -1, y); sym(a.other, otherW, 1, y); }
  else if (sameWeld(a.arrow, a.other)) { sym(a.arrow, arrowW, 1, y); sym(a.other, otherW, -1, y); }
  else {
    const ds = a.dash === 'above' ? 1 : -1, yd = y + ds * WELD_DASH_GAP;
    for (let x = 0; x < L - 1e-9; x += 3) g.push([left + x, yd, left + Math.min(L, x + 2), yd]);
    sym(a.arrow, arrowW, -ds, y); sym(a.other, otherW, ds, yd);
  }
  if (a.around) poly(circlePts(P, 1.5, 24), g);
  if (a.field) { g.push([P[0], y, P[0], y + 8]); fills.push({ pts: [[P[0], y + 8], [P[0] + dir * 4, y + 6.7], [P[0], y + 5.4]] }); }
  if (a.tail) {
    g.push([end, y, end + dir * 3, y + 3], [end, y, end + dir * 3, y - 3]);
    texts.push({ x: end + dir * 4, y: y - 1.1, size: h, text: a.tail, anchor: dir > 0 ? 'start' : 'end' });
  }
  if (Math.hypot(a.off[0], a.off[1]) > 1e-9) leaderTo(P);
}
