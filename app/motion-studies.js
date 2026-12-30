/* SPDX-License-Identifier: Apache-2.0 */
/**
 * motion-studies.js — several named motion studies in one assembly (0.17 ORS4.43). DOM-free.
 *
 *   asm.motions = [{ name, joint, key, from, to, … }]   each the settings of one study (the shape of asm.motion)
 *   asm.motionAt = the index of the chosen one; asm.motion is a copy of it, so whatever reads asm.motion reads the chosen study.
 *   An assembly with one unnamed study has asm.motion only, as before.
 *
 *   studyList(asm) → [settings] · studyAt(asm) → index · saveStudy(asm, spec) (into the chosen one, keeping its name)
 *   addStudy(asm, spec, name) → index (chosen) · renameStudy(asm, name) → bool · removeStudy(asm) → bool · chooseStudy(asm, i) → bool
 */
export const MAX_STUDIES = 30;
export const STUDY_NAME_MAX = 60;

const clone = (x) => JSON.parse(JSON.stringify(x));
export const cleanStudyName = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, STUDY_NAME_MAX) : '');

export const studyList = (asm) => (asm.motions?.length ? asm.motions : asm.motion ? [asm.motion] : []);
export const studyAt = (asm) => (asm.motions?.length ? Math.max(0, Math.min(asm.motions.length - 1, asm.motionAt | 0)) : 0);

/** The name not yet used: `base`, `base (2)`, … */
export function freeName(asm, base) {
  const used = new Set(studyList(asm).map((s) => s.name));
  let name = cleanStudyName(base);
  for (let n = 2; used.has(name); n++) name = cleanStudyName(base) + ' (' + n + ')';
  return name;
}

/** Write the list back: the chosen one is also asm.motion. A lone study with no name is asm.motion alone. */
function put(asm, list, at) {
  if (!list.length) { delete asm.motion; delete asm.motions; delete asm.motionAt; return; }
  const i = Math.max(0, Math.min(list.length - 1, at));
  asm.motion = clone(list[i]);
  if (list.length === 1 && !list[0].name) { delete asm.motions; delete asm.motionAt; return; }
  asm.motions = list; asm.motionAt = i;
}

export function saveStudy(asm, spec) {
  const list = studyList(asm).map(clone), at = studyAt(asm);
  const name = list[at]?.name;
  list[list.length ? at : 0] = { ...clone(spec), ...(name ? { name } : {}) };
  put(asm, list, at);
}

/** A further study. The one there already takes `firstName` when it had none. */
export function addStudy(asm, spec, name, firstName = name) {
  const list = studyList(asm).map(clone);
  if (list.length >= MAX_STUDIES) return -1;
  if (list.length === 1 && !list[0].name) list[0].name = cleanStudyName(firstName);
  asm.motions = list;   // so freeName sees the first one's name
  const made = { ...clone(spec), name: freeName(asm, name) };
  list.push(made);
  put(asm, list, list.length - 1);
  return list.length - 1;
}

export function renameStudy(asm, name) {
  const list = studyList(asm).map(clone), at = studyAt(asm), v = cleanStudyName(name);
  if (!list.length || !v || list[at].name === v || list.some((s, i) => i !== at && s.name === v)) return false;
  list[at].name = v;
  put(asm, list, at);
  return true;
}

export function removeStudy(asm) {
  const list = studyList(asm).map(clone), at = studyAt(asm);
  if (!list.length) return false;
  list.splice(at, 1);
  put(asm, list, Math.min(at, list.length - 1));
  return true;
}

export function chooseStudy(asm, i) {
  const list = studyList(asm).map(clone);
  if (!(i >= 0 && i < list.length) || i === studyAt(asm)) return false;
  put(asm, list, i);
  return true;
}
