/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sim-cases.js — several load cases in one Simulation study (MW.1799; DOM-free).
 *
 *   study.cases     [{ id 'lc3', name, loads: [...] }] (1–12), absent on a study with one set of loads
 *   study.caseShown the id of the case shown
 *   study.loads     ALWAYS the shown case's loads: anything that only knows `loads` solves one real case, never a sum.
 *                   readSimStudy folds `loads` into the shown case, so a writer that only edits `loads` edits that case.
 *
 * Supports, material and mesh settings are shared by all cases. Cases are solved one by one and their results are never added
 * together; "worst of all" takes, point by point, the largest stress, the smallest safety factor and the largest movement of any case.
 */
import { t } from './i18n.js';

export const CASE_LIMITS = Object.freeze({ cases: 12, name: 60 });
const clone = (x) => JSON.parse(JSON.stringify(x));

export const hasCases = (st) => !!(st && Array.isArray(st.cases) && st.cases.length);
export const usesLoadCases = (part) => hasCases(part && part.studies && part.studies.simulation);
export const defaultCaseName = (n) => t('study.cases.default_name', { n });
export const cleanCaseName = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, CASE_LIMITS.name) : '');

/** The cases of a study, a plain study being one unnamed set ({ id: '', name: 'Case 1' }). Loads of the shown case are study.loads. */
export function caseList(st) {
  if (!hasCases(st)) return [{ id: '', name: defaultCaseName(1), loads: st.loads || [] }];
  return st.cases.map((c) => (c.id === st.caseShown ? { ...c, loads: st.loads } : c));
}
export const shownCaseId = (st) => (hasCases(st) ? st.caseShown : '');
export const caseById = (st, id) => caseList(st).find((c) => c.id === id) || null;
export const caseName = (st, id) => caseById(st, id)?.name || '';
/** The case an id or a name points at (a name must be the only one of its kind), or null. */
export function findCase(st, key) {
  if (!hasCases(st) || typeof key !== 'string') return null;
  const list = caseList(st), byId = list.find((c) => c.id === key);
  if (byId) return byId;
  const same = list.filter((c) => c.name.toLowerCase() === key.trim().toLowerCase());
  return same.length === 1 ? same[0] : null;
}

/** A plain one-case study of case `id` (a study without cases comes back as it is). */
export function studyForCase(st, id = shownCaseId(st)) {
  if (!hasCases(st)) return st;
  const c = caseById(st, id);
  if (!c) throw new Error(t('study.cases.err.no_case'));
  const { cases, caseShown, ...rest } = st;
  return { ...rest, loads: clone(c.loads) };
}

// ---------------------------------------------------------------- editing (each mutates the study given)

/** Write study.loads back into the shown case. */
export function syncCases(st) {
  if (hasCases(st)) { const c = st.cases.find((x) => x.id === st.caseShown); if (c) c.loads = clone(st.loads); }
  return st;
}
export function showCase(st, id) {
  if (!hasCases(st)) return false;
  syncCases(st);
  const c = st.cases.find((x) => x.id === id);
  if (!c) return false;
  st.caseShown = id; st.loads = clone(c.loads);
  return true;
}
const newId = (st, prefix) => { st.seq = (st.seq || 0) + 1; return prefix + st.seq; };
/** The first time, the study's own loads become case 1. */
function ensureCases(st) {
  if (hasCases(st)) return;
  const id = newId(st, 'lc');
  st.cases = [{ id, name: defaultCaseName(1), loads: clone(st.loads || []) }];
  st.caseShown = id;
}
function freeName(st) {
  const taken = new Set(st.cases.map((c) => c.name));
  let n = st.cases.length + 1;
  while (taken.has(defaultCaseName(n)) && n < 100) n++;
  return defaultCaseName(n);
}
/** A new case, shown: empty, or a copy of case `from` (its loads get ids of their own). Returns its id, or null at the limit. */
export function addCase(st, { name = '', from = null } = {}) {
  if (hasCases(st) && st.cases.length >= CASE_LIMITS.cases) return null;
  ensureCases(st);
  syncCases(st);
  const src = from === null ? null : st.cases.find((c) => c.id === (from || st.caseShown));
  const loads = src ? clone(src.loads).map((l) => ({ ...l, id: newId(st, 'l') })) : [];
  const id = newId(st, 'lc');
  const c = { id, name: cleanCaseName(name) || (src ? cleanCaseName(t('study.cases.copy_name', { name: src.name })) : freeName(st)), loads };
  const at = src ? st.cases.indexOf(src) + 1 : st.cases.length;
  st.cases.splice(at, 0, c);
  st.caseShown = id; st.loads = clone(loads);
  return id;
}
export function renameCase(st, id, name) {
  const n = cleanCaseName(name);
  if (!n) return false;
  ensureCases(st);
  const c = st.cases.find((x) => x.id === (id || st.caseShown));
  if (!c) return false;
  c.name = n;
  return true;
}
/** Delete a case (never the last one); the neighbor is shown if the shown one goes. */
export function removeCase(st, id) {
  if (!hasCases(st) || st.cases.length < 2) return false;
  syncCases(st);
  const at = st.cases.findIndex((c) => c.id === id);
  if (at < 0) return false;
  st.cases.splice(at, 1);
  if (st.caseShown === id) { const c = st.cases[Math.min(at, st.cases.length - 1)]; st.caseShown = c.id; st.loads = clone(c.loads); }
  return true;
}

/** The cases of a study from a file (untrusted). `loads` = the study's loads already read; they are the shown case's. */
export function readCases(raw, loads, { id, items, load, bad }) {
  if (raw.cases === undefined) return {};
  if (!Array.isArray(raw.cases) || !raw.cases.length || raw.cases.length > CASE_LIMITS.cases) bad(t('study.cases.err.bad_cases'));
  const seen = new Set();
  const cases = raw.cases.map((c) => {
    if (!c || typeof c !== 'object') bad(t('study.cases.err.bad_cases'));
    const cid = id(c.id), name = cleanCaseName(c.name);
    if (seen.has(cid) || !name) bad(t('study.cases.err.bad_cases'));
    seen.add(cid);
    return { id: cid, name, loads: items(c.loads, load) };
  });
  const shown = cases.find((c) => c.id === raw.caseShown) || bad(t('study.cases.err.bad_cases'));
  shown.loads = clone(loads);
  return { cases, caseShown: shown.id };
}

// ---------------------------------------------------------------- worst of all

/**
 * The worst of several static results on the same plot mesh: [{ id, name, result }] → a result-like object, or null when the
 * meshes differ. Per plot vertex: vm = largest, disp = largest (u = that case's displacement), safety = yield / largest vm;
 * vmCase / dispCase = index into `list` of the case that gave each. Nothing is added across cases.
 */
export function worstOfAll(list) {
  if (!list.length || list.some((x) => !x.result || x.result.kind !== 'static' || !x.result.vertex)) return null;
  const first = list[0].result, n = first.vertex.vm.length;
  if (list.some((x) => x.result.vertex.vm.length !== n || x.result.plotMesh.positions.length !== first.plotMesh.positions.length)) return null;
  const vm = Float32Array.from(first.vertex.vm), disp = Float32Array.from(first.vertex.disp), u = Float32Array.from(first.vertex.u);
  const vmCase = new Int32Array(n), dispCase = new Int32Array(n);
  for (let k = 1; k < list.length; k++) {
    const v = list[k].result.vertex;
    for (let i = 0; i < n; i++) {
      if (v.vm[i] > vm[i]) { vm[i] = v.vm[i]; vmCase[i] = k; }
      if (v.disp[i] > disp[i]) { disp[i] = v.disp[i]; dispCase[i] = k; u[3 * i] = v.u[3 * i]; u[3 * i + 1] = v.u[3 * i + 1]; u[3 * i + 2] = v.u[3 * i + 2]; }
    }
  }
  const best = (get, better) => list.reduce((b, x, k) => (better(get(x.result), get(b.result)) ? { result: x.result, k } : b), { result: first, k: 0 });
  const mv = best((r) => r.maxVm.value, (a, b) => a > b), md = best((r) => r.maxDisp.value, (a, b) => a > b), sf = best((r) => r.minSafety, (a, b) => a < b);
  const me = best((r) => r.maxVmElem.value, (a, b) => a > b);
  return {
    kind: 'static', worst: true, summary: first.summary, material: first.material, plotMesh: first.plotMesh,
    maxVm: { ...mv.result.maxVm, case: list[mv.k].name }, maxDisp: { ...md.result.maxDisp, case: list[md.k].name }, maxVmElem: me.result.maxVmElem,
    minSafety: sf.result.minSafety, safetyCase: list[sf.k].name,
    names: list.map((x) => x.name), ms: list.reduce((s, x) => s + (x.result.ms || 0), 0),
    vertex: { vm, disp, u, vmCase, dispCase },
  };
}
