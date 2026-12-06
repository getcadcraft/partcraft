/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-states.js — named assembly states (0.13 MW.8; DOM-free). A state is a snapshot of where every part is and which parts are
 * shown, kept in the assembly file:
 *   asm.states = [{ id: 'q<n>', name, parts: { [instance id]: { place: [16 numbers], hidden?: true } },
 *                   joints: { [joint id]: { angle, offset, dx?, dy?, tiltX?, tiltY?, slide?, slotDir? } } }]
 * A file with states is assembly file version 10 (assembly.js fileVersion): 0.12.1 reads up to 9 and refuses it by its version
 * instead of opening the assembly without them.
 *
 * States and mates (the rule the help states): MATES ALWAYS WIN. A state saves the position of every part AND the values of
 * every mate (a hinge's angle, a slider's offset, ...); switching writes them back, and the assembly is then placed the usual way,
 * so a part tied to the grounded part by mates sits where its mates put it. What a state really decides is: the position of
 * parts no mate holds, the values the mates let move, and which parts are shown. A mate added after a state was saved holds its
 * parts there too; a part added after it stays where it is, shown.
 *
 *   captureState(asm, name?) → state       a new state of the assembly as it is now (throws on a name in use or too many)
 *   updateState(asm, id) → state           the same state, saved again from the assembly as it is now
 *   renameState(asm, id, name) / deleteState(asm, id)
 *   applyState(asm, id) → { parts, joints, shown, hidden }   writes the state back (counts of what was written)
 *   stateMatches(asm, id) → bool           the assembly is exactly this state now
 *   readStates(raw, instIds, jointIds, take) → clean states (untrusted file data)
 *   dropInstanceFromStates(asm, id)
 */
import { t } from './i18n.js';

export const MAX_STATES = 200;
export const VALUE_KEYS = ['angle', 'offset', 'dx', 'dy', 'tiltX', 'tiltY', 'slide', 'slotDir'];

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const clean = (s, max = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 1e-9 * Math.max(1, Math.abs(v)));
const find = (asm, id) => (asm.states || []).find((s) => s.id === id) || null;
const lower = (s) => s.toLowerCase();

function snapshot(asm) {
  const parts = {}, joints = {};
  for (const i of asm.instances) parts[i.id] = { place: [...i.place], ...(i.hidden ? { hidden: true } : {}) };
  for (const j of asm.joints) {
    const o = {};
    for (const k of VALUE_KEYS) if (typeof j[k] === 'number') o[k] = j[k];
    joints[j.id] = o;
  }
  return { parts, joints };
}

function freeName(asm, name) {
  const n = clean(name);
  if (n) {
    if ((asm.states || []).some((s) => lower(s.name) === lower(n))) throw new Error(t('mw8.err_name_used', { name: n }));
    return n;
  }
  for (let k = (asm.states?.length || 0) + 1; ; k++) {
    const g = t('mw8.default_name', { n: k });
    if (!(asm.states || []).some((s) => lower(s.name) === lower(g))) return g;
  }
}

export function captureState(asm, name) {
  if ((asm.states?.length || 0) >= MAX_STATES) throw new Error(t('mw8.err_too_many', { max: MAX_STATES }));
  if (!asm.instances.length) throw new Error(t('mw8.err_empty'));
  const s = { id: 'q' + asm.seq++, name: freeName(asm, name), ...snapshot(asm) };
  (asm.states ||= []).push(s);
  return s;
}

export function updateState(asm, id) {
  const s = find(asm, id);
  if (!s) throw new Error(t('mw8.err_missing'));
  Object.assign(s, snapshot(asm));
  return s;
}

export function renameState(asm, id, name) {
  const s = find(asm, id), n = clean(name);
  if (!s) throw new Error(t('mw8.err_missing'));
  if (!n) throw new Error(t('mw8.err_name_empty'));
  if (asm.states.some((x) => x !== s && lower(x.name) === lower(n))) throw new Error(t('mw8.err_name_used', { name: n }));
  s.name = n;
  return s;
}

export function deleteState(asm, id) {
  if (!find(asm, id)) throw new Error(t('mw8.err_missing'));
  asm.states = asm.states.filter((s) => s.id !== id);
  if (!asm.states.length) delete asm.states;   // no states: the file goes back to the version its other contents need
}

export function applyState(asm, id) {
  const s = find(asm, id);
  if (!s) throw new Error(t('mw8.err_missing'));
  const out = { parts: 0, joints: 0, shown: 0, hidden: 0 };
  for (const i of asm.instances) {
    const p = s.parts[i.id];
    if (!p) continue;
    i.place = [...p.place];
    if (p.hidden) { i.hidden = true; out.hidden++; } else { delete i.hidden; out.shown++; }
    out.parts++;
  }
  for (const j of asm.joints) {
    const v = s.joints[j.id];
    if (!v) continue;
    for (const [k, x] of Object.entries(v)) j[k] = x;
    out.joints++;
  }
  return out;
}

export function stateMatches(asm, id) {
  const s = find(asm, id);
  if (!s) return false;
  for (const i of asm.instances) {
    const p = s.parts[i.id];
    if (p && (!same(p.place, i.place) || !!p.hidden !== !!i.hidden)) return false;
  }
  for (const j of asm.joints) {
    const v = s.joints[j.id];
    if (v && Object.entries(v).some(([k, x]) => typeof j[k] === 'number' ? Math.abs(j[k] - x) > 1e-9 * Math.max(1, Math.abs(x)) : true)) return false;
  }
  return true;
}

export function dropInstanceFromStates(asm, id) {
  for (const s of asm.states || []) delete s.parts[id];
}

export function readStates(raw, instIds, jointIds, take) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_STATES) throw new Error(t('mw8.err_file'));
  const names = new Set();
  return raw.map((s) => {
    if (!s || typeof s !== 'object' || !s.parts || typeof s.parts !== 'object' || Array.isArray(s.parts)) throw new Error(t('mw8.err_file'));
    const out = { id: take(s.id, /^q\d{1,9}$/), name: clean(s.name) || t('mw8.name_fallback'), parts: {}, joints: {} };
    if (names.has(lower(out.name))) out.name = out.name.slice(0, 50) + ' (' + out.id + ')';
    names.add(lower(out.name));
    for (const [id, p] of Object.entries(s.parts)) {
      if (!instIds.has(id)) continue;   // a part that is not in the file any more
      if (!p || !Array.isArray(p.place) || p.place.length !== 16 || !p.place.every(num)) throw new Error(t('mw8.err_file'));
      out.parts[id] = { place: [...p.place], ...(p.hidden === true ? { hidden: true } : {}) };
    }
    for (const [id, v] of Object.entries(s.joints && typeof s.joints === 'object' ? s.joints : {})) {
      if (!jointIds.has(id)) continue;
      if (!v || typeof v !== 'object') throw new Error(t('mw8.err_file'));
      const o = {};
      for (const k of VALUE_KEYS) if (v[k] !== undefined) { if (!num(v[k])) throw new Error(t('mw8.err_file')); o[k] = v[k]; }
      out.joints[id] = o;
    }
    return out;
  });
}
