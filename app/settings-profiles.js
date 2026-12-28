/* SPDX-License-Identifier: Apache-2.0 */
/**
 * settings-profiles.js — 0.14 MW.479: Settings › PartCraft › Profiles. A profile is a named copy of this browser's PartCraft
 * settings, kept under its own localStorage key (`partcraft.settings.profiles`) and carried in a file. DOM-free; the module
 * holds no words: a refusal is a code the app words. Nothing here touches the network or an account.
 *
 *   state    { version: 1, profiles: [{ id, name, saved, values }], before: values | null }   (before: what Apply replaced)
 *   profileKeys(defaults)                       the settings a profile carries: the keys of the page's defaults
 *   readState(raw, defaults)                    stored text (or object) → a clean state (never throws)
 *   save(state, name, settings, defaults, o)    → { ok, state, profile } | { ok: false, code, id? }   o: { now, id }
 *   update(state, id, settings, defaults, o)    rename(state, id, name)    remove(state, id)
 *   diff(profile, settings, defaults)           → [{ key, from, to }] what Apply would change
 *   apply(state, id, settings, defaults)        → { ok, state, settings: next, changed } (state.before = the values replaced)
 *   undo(state, settings, defaults)             → { ok, state, settings: next } while before is set
 *   exportFile(state, ids?)                     → { format, version, app, profiles }   (ids omitted: all)
 *   importFile(state, file, defaults, o)        → { ok, state, added, skipped, unknown, wrongType } | { ok: false, code }
 * Codes: name_empty, name_long, name_used, limit, missing, nothing_before, format, app, version, empty.
 */
import { clean as cleanNewDesign } from './new-design-defaults.js';   // 0.15 MW.675
import { CHOICES } from './gfx-card.js';   // 0.16 MW.995
import { FLUSH_MODES } from './flush-faces.js';
import { LOOKS } from './view-style-set.js';   // MW.1679
import { cleanAllLights } from './view-lights.js';   // MW.1729
import { PEN_TURN, PEN_SHAKE, HOLD_MIN, HOLD_MAX } from './pen-pc.js';   // 0.16 MW.1664

export const STORE_KEY = 'partcraft.settings.profiles';
export const FORMAT = 'partcraft-settings';
export const FILE_VERSION = 1;
export const MAX_PROFILES = 30;
export const MAX_NAME = 60;
const MARK_CTX = ['view', 'face', 'edge', 'sketch'];
const SPEED = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0.25 && v <= 4;
const BOOL = (v) => typeof v === 'boolean';
const BTN = ['orbit', 'pan', 'zoom', 'none'];
const okBed = (v) => v === null || (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && n >= 10 && n <= 5000));
const okRings = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every((k) => MARK_CTX.includes(k) && Array.isArray(v[k]) && v[k].length <= 8 && v[k].every((x) => x === null || (typeof x === 'string' && x.length < 80)));
const okSizes = (v) => v === null || (!!v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length < 2000 && (function leaves(o) { return Object.values(o).every((x) => (x && typeof x === 'object' ? !Array.isArray(x) && leaves(x) : typeof x === 'number' && Number.isFinite(x))); })(v));
const okOwn = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 3 && ['left', 'middle', 'right'].every((k) => BTN.includes(v[k]));

// what each key may hold; a key of the defaults that is not here must at least match its default's type
const RULES = {
  orbit: (v) => v === 'left' || v === 'middle',
  menuStyle: (v) => typeof v === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(v),   // MW.1685: kept outside the settings, carried when known
  layout: (v) => typeof v === 'string' && /^(standard|[a-z][a-z0-9:.-]{1,79})$/.test(v),
  scroll: (v) => ['auto', 'mouse', 'trackpad'].includes(v),
  corner: (v) => ['cube', 'axes', 'none'].includes(v),
  threads: (v) => v === 'auto' || (Number.isInteger(v) && v >= 1 && v <= 256),
  graphicsCard: (v) => CHOICES.includes(v),   // 0.16 MW.995
  look3d: (v) => LOOKS.includes(v),   // MW.1679
  lights3d: (v) => !!v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(cleanAllLights(v)) === JSON.stringify(v),   // MW.1729
  bed: okBed,
  wallMin: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0.2 && v <= 10,
  markOpen: (v) => v === 'right' || v === 'key',
  markRings: okRings,
  socketReach: okSizes,
  turnStyle: (v) => v === 'upright' || v === 'free',
  flushFaces: (v) => FLUSH_MODES.includes(v),   // 0.16 MW.1304
  turnSpeed: SPEED, panSpeed: SPEED, zoomSpeed: SPEED,
  mouseSet: (v) => ['partcraft', 'right', 'middle', 'both', 'click', 'own', 'touchpad'].includes(v),
  autoPad: BOOL,   // MW.1778
  ownButtons: okOwn,
  newDesignDefaults: (v) => v === null || (!!cleanNewDesign(v) && JSON.stringify(v).length < 6000),   // 0.15 MW.675
  touchTwo: (v) => v === 'turn' || v === 'pan',
  turnStep: (v) => [0, 5, 10, 15, 30, 45, 90].includes(v),
  fineStep: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0.1 && v <= 5,   // MW.1692
  wheelLength: (v) => v === null || (typeof v === 'number' && v >= 0.001 && v <= 1000),   // MW.1229
  wheelAngle: (v) => typeof v === 'number' && v >= 0.01 && v <= 90,
  penTurn: (v) => PEN_TURN.includes(v),   // MW.1664
  penHold: BOOL,
  penHoldMs: (v) => Number.isInteger(v) && v >= HOLD_MIN && v <= HOLD_MAX,
  penShake: (v) => PEN_SHAKE.includes(v),
};
// never carried, whatever the defaults grow: anything that names or looks like a credential, an account or a service key
const SECRET_NAME = /token|secret|passw|credential|api.?key|apikey|private.?key|account|auth|session|cookie|licen[cs]e|e-?mail|login|user/i;
const SECRET_VALUE = /^(sk|pk|ghp|gho|xox[a-z])[-_][A-Za-z0-9]{8,}|^bearer\s|^eyJ[\w-]{10,}\.|-----BEGIN /i;
export const looksSecret = (k, v) => SECRET_NAME.test(k) || (typeof v === 'string' && SECRET_VALUE.test(v));

/** MW.1685: the menu style and the layout: not among the page's settings, so only carried when the caller hands them in. */
export const MENU_KEYS = ['menuStyle', 'layout'];
export function profileKeys(defaults) {
  return Object.keys(defaults || {}).filter((k) => !looksSecret(k, defaults[k]));
}
/** Every name a profile may hold: the settings, then the two kept outside them. */
const allKeys = (defaults) => [...profileKeys(defaults), ...MENU_KEYS];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
function valid(k, v, defaults) {
  if (v === undefined) return false;
  if (RULES[k]) return RULES[k](v);
  const d = defaults[k];
  if (typeof d === 'boolean') return BOOL(v);
  if (typeof d === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (typeof d === 'string') return typeof v === 'string' && v.length < 200;
  return false;
}
/** A settings-like object → { values (known keys of the right type only), unknown, wrongType }. */
export function cleanValues(raw, defaults) {
  const keys = new Set(allKeys(defaults));
  const values = {}; let unknown = 0, wrongType = 0;
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const k of Object.keys(o)) {
    if (!keys.has(k)) { unknown++; continue; }
    if (!valid(k, o[k], defaults) || looksSecret(k, o[k])) { wrongType++; continue; }
    values[k] = copy(o[k]);
  }
  return { values, unknown, wrongType };
}
const pick = (settings, defaults) => {
  const out = {};
  for (const k of allKeys(defaults)) if (settings && valid(k, settings[k], defaults)) out[k] = copy(settings[k]);
  return out;
};

export const emptyState = () => ({ version: 1, profiles: [], before: null });
const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const lower = (s) => s.toLocaleLowerCase();
const newId = (state, o) => {
  if (o?.id && !state.profiles.some((p) => p.id === o.id)) return o.id;
  let id; do id = 'p' + Math.random().toString(36).slice(2, 8); while (state.profiles.some((p) => p.id === id));
  return id;
};
const stamp = (o) => (typeof o?.now === 'number' ? o.now : Date.now());

export function readState(raw, defaults) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { j = null; } }
  const out = emptyState();
  if (!j || typeof j !== 'object' || !Array.isArray(j.profiles)) return out;
  const seen = new Set();
  for (const p of j.profiles) {
    if (out.profiles.length >= MAX_PROFILES || !p || typeof p !== 'object') continue;
    const name = cleanName(p.name).slice(0, MAX_NAME);
    if (!name || typeof p.id !== 'string' || !p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    out.profiles.push({ id: p.id, name, saved: Number.isFinite(p.saved) ? p.saved : 0, values: cleanValues(p.values, defaults).values });
  }
  if (j.before && typeof j.before === 'object') out.before = cleanValues(j.before, defaults).values;
  return out;
}
export const serialize = (state) => JSON.stringify({ version: 1, profiles: state.profiles, before: state.before });
export const list = (state) => state.profiles.slice().sort((a, b) => lower(a.name).localeCompare(lower(b.name)) || a.saved - b.saved);
export const find = (state, id) => state.profiles.find((p) => p.id === id) || null;
export const byName = (state, name) => state.profiles.find((p) => lower(p.name) === lower(cleanName(name))) || null;

export function save(state, name, settings, defaults, o = {}) {
  const n = cleanName(name);
  if (!n) return { ok: false, code: 'name_empty' };
  if (n.length > MAX_NAME) return { ok: false, code: 'name_long' };
  const hit = byName(state, n);
  if (hit) return { ok: false, code: 'name_used', id: hit.id };
  if (state.profiles.length >= MAX_PROFILES) return { ok: false, code: 'limit' };
  const profile = { id: newId(state, o), name: n, saved: stamp(o), values: pick(settings, defaults) };
  return { ok: true, profile, state: { ...state, profiles: [...state.profiles, profile] } };
}
export function update(state, id, settings, defaults, o = {}) {
  const p = find(state, id);
  if (!p) return { ok: false, code: 'missing' };
  const profile = { ...p, saved: stamp(o), values: pick(settings, defaults) };
  return { ok: true, profile, state: { ...state, profiles: state.profiles.map((x) => (x.id === id ? profile : x)) } };
}
export function rename(state, id, name) {
  const p = find(state, id);
  if (!p) return { ok: false, code: 'missing' };
  const n = cleanName(name);
  if (!n) return { ok: false, code: 'name_empty' };
  if (n.length > MAX_NAME) return { ok: false, code: 'name_long' };
  const hit = byName(state, n);
  if (hit && hit.id !== id) return { ok: false, code: 'name_used', id: hit.id };
  const profile = { ...p, name: n };
  return { ok: true, profile, state: { ...state, profiles: state.profiles.map((x) => (x.id === id ? profile : x)) } };
}
export function remove(state, id) {
  if (!find(state, id)) return { ok: false, code: 'missing' };
  return { ok: true, state: { ...state, profiles: state.profiles.filter((p) => p.id !== id) } };
}

export function diff(profile, settings, defaults) {
  const out = [];
  for (const k of allKeys(defaults)) {
    if (!profile?.values || !(k in profile.values)) continue;
    const from = settings?.[k] === undefined ? copy(defaults[k]) : settings[k];
    if (!same(from, profile.values[k])) out.push({ key: k, from: copy(from), to: copy(profile.values[k]) });
  }
  return out;
}
export function apply(state, id, settings, defaults) {
  const p = find(state, id);
  if (!p) return { ok: false, code: 'missing' };
  const lines = diff(p, settings, defaults);
  const before = pick(settings, defaults);
  const next = { ...settings };
  for (const l of lines) next[l.key] = copy(l.to);
  return { ok: true, settings: next, changed: lines, state: lines.length ? { ...state, before } : state };
}
export function undo(state, settings, defaults) {
  if (!state.before) return { ok: false, code: 'nothing_before' };
  const next = { ...settings };
  for (const k of allKeys(defaults)) if (k in state.before) next[k] = copy(state.before[k]);
  return { ok: true, settings: next, state: { ...state, before: null } };
}

export function exportFile(state, ids = null) {
  const ps = state.profiles.filter((p) => !ids || ids.includes(p.id));
  return { format: FORMAT, version: FILE_VERSION, app: 'partcraft', profiles: ps.map((p) => ({ name: p.name, saved: p.saved, values: copy(p.values) })) };
}
export const fileName = (name) => (cleanName(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '') || 'profiles') + '.partcraft-settings.json';

export function importFile(state, file, defaults, o = {}) {
  let j = file;
  if (typeof file === 'string') { try { j = JSON.parse(file); } catch { return { ok: false, code: 'format' }; } }
  if (!j || typeof j !== 'object' || j.format !== FORMAT) return { ok: false, code: 'format' };
  if (j.app !== 'partcraft') return { ok: false, code: 'app' };
  if (!Number.isInteger(j.version) || j.version < 1 || j.version > FILE_VERSION) return { ok: false, code: 'version' };
  if (!Array.isArray(j.profiles) || !j.profiles.length) return { ok: false, code: 'empty' };
  let cur = state, added = 0, unknown = 0, wrongType = 0, dropped = 0;
  for (const p of j.profiles) {
    if (!p || typeof p !== 'object') { dropped++; continue; }
    const base = cleanName(p.name).slice(0, MAX_NAME);
    if (!base) { dropped++; continue; }
    if (cur.profiles.length >= MAX_PROFILES) { dropped++; continue; }
    const c = cleanValues(p.values, defaults);
    unknown += c.unknown; wrongType += c.wrongType;
    let name = base, n = 2;
    while (byName(cur, name)) { const tail = ` (${n++})`; name = base.slice(0, MAX_NAME - tail.length) + tail; }
    const profile = { id: newId(cur, {}), name, saved: Number.isFinite(p.saved) ? p.saved : stamp(o), values: c.values };
    cur = { ...cur, profiles: [...cur.profiles, profile] };
    added++;
  }
  return { ok: true, state: cur, added, unknown, wrongType, skipped: unknown + wrongType, dropped };
}
