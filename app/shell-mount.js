/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shell-mount.js — PartCraft attaches the shell's seven modules (0.8 round 3, part_PART_3; docs/apps/shell-modules.md § Mounting): calc
 * sheets (EG.18), design reasons (EG.34), running totals (EG.30), lessons (EG.23), Suggest (AC.12), the activity log (AC.13) and the Ask
 * box (AC.8). The block in mountShellModules is the doc's, unchanged; partHost() is what PartCraft hands over as `host`.
 *
 *   mountPartShell(pc) — pc = { part(), regen(), control, commit(label, fn), undo(), undoDepth(), sel(), selectFeature(id), labelOf(feature),
 *                               name(), path(), markDirty(), statusBar, pick(), multi(), mode(), bodyName(pick) }
 *     → { host, load(part), opened(), selChanged(), changed(), tool(name) }   (selChanged is called after every pick too)
 * Calc sheets and reasons are kept in the part file as two studies, `part.studies.calcs` and `part.studies.reasons` (registered readers,
 * untrusted: the modules clean what they load; a part without them is written as before). They sit outside the part's undo, like
 * ModelCraft's: a sheet or a reason is never taken back by Ctrl+Z on the geometry, while the parameter a sheet drives changes in one undo
 * step (commit, which rebuilds). PartCraft hands over its parameters (variables and every driveable number, agents.js paramRows /
 * setParameter) and one running total it can stand behind: the part's weight from its material's density and the built volume.
 */
import { load as loadWorkshop, instruction as workshopSentence } from './workshop.js';   // 0.16 MW.1776
import { weighPart } from './body-material.js';   // 0.15 MW.798
import * as UNITS from './unit-table.js';
import { assistantPrefs, ASSIST_KEY, getHost } from './host.js';
import { registerStudyReader } from './part.js';
import { paramRows, setParameter } from './agents.js';
import { t as tr, locale } from './i18n.js';
import { selectionOf, selectionLine, pinnedOf, pinSet } from './ask-selection.js';   // 0.14 MW.214: faces, edges and points go with a question
import { mountShellModules as mountCore } from './shell-mount-core.js';   // the doc's block, shared (0.11 PERF.74)
import { partLessons, LESSON_POINTS } from './lessons-data.js';   // 0.14 MW.223: the lessons and the questions their steps ask
import { partShowMe } from './lessons-show.js';   // MW.780: "Show me" on the running step
import { screenTour } from './screen-tour-stops.js';   // MW.874: the stops of the Tour of the screen
import './print-fit.js';   // 0.13 MW.68: registers the Fit note's study reader (part.studies.fit)

/** The doc's block, now the shared shell-mount-core.js (0.11 PERF.74), with this app's words for "a file was opened". */
export function mountShellModules(host) { return mountCore(host, { opened: () => tr('shellmount.file.opened') }); }

// the two keys live in part.studies; a file's copy is untrusted — kept as an object of bounded size here, cleaned by the module on load
const MAX_KEPT = 2_000_000;
const keepObject = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not an object');   // i18n-ignore: a reader's refusal, the part reader words it
  if (JSON.stringify(raw).length > MAX_KEPT) throw new Error('too large');   // i18n-ignore: as above
  return JSON.parse(JSON.stringify(raw));
};
// registered when this module loads (part.js refuses a study key without a reader), like every workspace's studies
registerStudyReader('calcs', keepObject);
registerStudyReader('reasons', keepObject);
registerStudyReader('docinfo', keepObject);   // 0.9 DI.1: the drawing details

// a value a calc sheet hands over in its unit → PartCraft's (mm, degrees)
const TO_MM = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 }, TO_DEG = { deg: 1, '°': 1, rad: 180 / Math.PI };

/** What PartCraft hands over (the doc's table, § 3). */
export function partHost(pc, keep) {
  const ASSIST = () => assistantPrefs(getHost({ app: 'partcraft' }));
  let packText = '';   // PartCraft's skill pack (AC.5): the Ask box sends it with each question
  import('../../../js/skill-packs.js').then((m) => { packText = (m.PACKS || []).filter((x) => x.app === 'partcraft').map((x) => x.skill).join('\n\n'); }, () => {});
  const listeners = new Set();
  let sentMeasure = null;
  const selected = () => {
    const s = pc.sel();
    if (!s || s.kind !== 'feature') return null;
    const f = pc.part().features.find((x) => x.id === s.id);
    return f ? { kind: 'feature', id: f.id, label: String(pc.labelOf(f) || f.name || f.id).slice(0, 80) } : null;
  };
  // 0.14 MW.214: everything selected, for the Ask box and selection_get. `selected` above stays the feature alone (design reasons use it).
  const askList = () => selectionOf({ part: pc.part(), regen: pc.regen(), mode: pc.mode?.(), sel: pc.sel(), pick: pc.pick?.(), multi: pc.multi?.(), labelOf: pc.labelOf, bodyName: pc.bodyName });
  const askListeners = new Set();
  const rows = () => paramRows(pc.part());
  // 0.15 MW.604: the pinned faces and edges outlined in their own color; read again after every rebuild (the indices move)
  let pinsDrawn = '';
  const drawPins = () => {
    const v = pc.view?.(); if (!v?.setPinMarks) return;
    if (!pc.part()?.askPins?.length && !pinsDrawn) return;
    const it = pinnedOf({ pins: pc.part()?.askPins, part: pc.part(), regen: pc.regen() }).items.filter((x) => !x.lost && x.handle);
    const idx = (c) => it.filter((x) => x.handle[0] === c).map((x) => +x.handle.slice(1));
    const m = it.length ? { faces: idx('F'), edges: idx('E') } : null, key = JSON.stringify(m) + (v.data ? v.data.positions?.length : 0);
    if ((key === pinsDrawn && v.pinMarks?.length) || (!m && !pinsDrawn)) return;
    pinsDrawn = m ? key : ''; v.setPinMarks(m);
  };
  const host = {
    control: pc.control,
    units: UNITS,
    step: (label, fn) => pc.commit(label, fn),
    file: { set: (key, json) => keep(key, json) },
    docinfo: {   // DI.1: the built solid's real numbers; nothing while there is no solid (a part is in mm)
      read: () => {
        const r = pc.regen(), st = r && r.stats, mesh = r && r.mesh;
        const counts = { elements: pc.part().features.length };
        if (mesh && mesh.indices && mesh.positions) { counts.triangles = Math.floor(mesh.indices.length / 3); counts.vertices = Math.floor(mesh.positions.length / 3); }
        return { units: 'mm', path: pc.path() || pc.name(), extents: st && st.bbox ? { min: st.bbox.min, max: st.bbox.max } : null, counts };
      },
    },
    params: {
      list: () => { const r = rows(); return [...r.variables.map((v) => v.name), ...r.numbers.map((n) => n.key)]; },
      get: (name) => {
        const r = rows(), v = r.variables.find((x) => x.name === name);
        if (v) return Number.isFinite(v.value) ? v.value : null;
        const n = r.numbers.find((x) => x.key === name || x.label === name);
        if (!n || !Number.isFinite(n.value)) return null;
        return { value: n.value, unit: n.kind === 'angle' ? 'deg' : n.kind === 'count' || n.kind === 'integer' ? '' : 'mm' };
      },
      set: (name, value, unit) => {
        let v = Number(value);
        if (!Number.isFinite(v)) return false;
        if (unit && TO_MM[unit]) v *= TO_MM[unit]; else if (unit && TO_DEG[unit]) v *= TO_DEG[unit];
        let r = null;
        pc.commit(tr('pc.shell.drive', { name }), () => { r = setParameter(pc.part(), name, v); });
        return !!(r && r.ok);
      },
    },
    selection: selected,
    onSelection: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    selectedIds: () => { const s = pc.sel(); return s ? [s.id ?? s.name] : askList().items.map((x) => x.id); },   // 0.14 MW.589
    select: (el) => { if (el && el.kind === 'feature' && pc.part().features.some((f) => f.id === el.id)) pc.selectFeature(el.id); },
    totals: [{
      id: 'partcraft.weight', measure: 'weight', label: tr('pc.shell.total_weight'),
      read: () => {
        const p = pc.part(), r = pc.regen();
        if (!r?.stats || !(r.stats.volume > 0)) return null;
        const w = weighPart(p, r);   // MW.248: reference bodies weigh nothing; MW.798: a body with its own material weighs with that
        if (!(w.grams > 0)) return null;
        return { value: w.grams / 1000, note: w.own ? tr('bodymat.measure', { n: w.own }) : tr('pc.shell.total_weight_note', { material: p.material.name || '' }) };   // g → kg
      },
    }],
    statusBar: pc.statusBar || null,
    ...partLessons(tr, pc),
    rev: () => pc.undoDepth(),
    document: () => ({ docId: pc.name(), path: pc.path() || '', name: pc.name(), fresh: !!pc.untitled?.() }),   // fresh: never saved, nothing is kept for it (MW.1006)
    dirty: () => !!pc.dirty,   // 2026-11-09: the tab title's unsaved mark (assets/js/app-doc-title.js)
    perms: {
      get: () => ASSIST(),
      set: (rec) => { try { localStorage.setItem(ASSIST_KEY + 'partcraft', JSON.stringify(rec)); } catch { /* private mode */ } },
    },
    undoTo: (i) => { let n = 0; while (pc.undoDepth() > i && n++ < 200) pc.undo(); },
    version: () => String(pc.undoDepth()),
    askContext: () => { const s = askList(), pn = pinnedOf({ pins: pc.part()?.askPins, part: pc.part(), regen: pc.regen() }); return { file: pc.name(), selection: s.items.length ? s.items : null, ...(s.more ? { selectionMore: s.more } : {}), ...(pn.items.length ? { pinned: pn.items } : {}), ...(sentMeasure ? { measurement: sentMeasure } : {}) }; },
    askSelection: askList,
    // 0.15 MW.604: the pinned set (part.askPins, kept with the file); the Ask context sends it apart from what is selected now
    askPinned: () => pinnedOf({ pins: pc.part()?.askPins, part: pc.part(), regen: pc.regen() }),
    pinSelection: (add = false) => {
      const next = pinSet(add ? pc.part().askPins : [], askList().items, add);
      if (!next.length) return 0;
      pc.change?.(tr(add ? 'pc.pin.undo.add' : 'pc.pin.undo.pin'), () => { pc.part().askPins = next; });
      host._pinsChanged(); return next.length;
    },
    unpin: () => { if (!pc.part()?.askPins) return; pc.change?.(tr('pc.pin.undo.unpin'), () => { delete pc.part().askPins; }); host._pinsChanged(); },
    // 0.15 MW.604: what the Ask box shows beside the line: the count chip and the buttons Pin / Add to pinned / Unpin (labels are PartCraft's words)
    askTools: () => {
      const n = (pc.part()?.askPins || []).length, sel = askList().items.filter((x) => (x.kind === 'face' || x.kind === 'edge') && x.ref || x.kind === 'point').length;
      return { chip: n ? tr('pc.pin.chip', { n }) : '', actions: [
        { key: 'pin', label: tr('pc.pin.pin'), title: tr('pc.pin.pin.title'), disabled: !sel, run: () => host.pinSelection(false) },
        ...(n ? [{ key: 'pin-add', label: tr('pc.pin.add'), title: tr('pc.pin.add.title'), disabled: !sel, run: () => host.pinSelection(true) },
                 { key: 'unpin', label: tr('pc.pin.unpin'), title: tr('pc.pin.unpin.title'), danger: true, run: () => host.unpin() }] : []),
      ] };
    },
    _pinsChanged: () => { drawPins(); host._askSelChanged(); },
    // 0.15 MW.604: a measurement the person sent from the Measure card ({ rows: [[label, value]], at }); kept for the session, not in the file
    sendMeasure: (m) => { sentMeasure = m && m.rows?.length ? { rows: m.rows.slice(0, 40).map(([k, v]) => [String(k).slice(0, 80), String(v).slice(0, 120)]), file: pc.name(), at: new Date().toISOString() } : null; host._askSelChanged(); return !!sentMeasure; },
    sentMeasure: () => sentMeasure,
    drawPins,
    askLine: () => selectionLine(askList(), locale(), tr),
    onAskSelection: (fn) => { askListeners.add(fn); return () => askListeners.delete(fn); },
    _askSelChanged: () => { for (const fn of askListeners) try { fn(); } catch { /* a listener's own trouble */ } },
    // MW.1776: when a workshop is ticked, one sentence in front of the pack (the Ask box cuts a long system text at its end)
    skillPack: () => [workshopSentence(loadWorkshop()), packText].filter(Boolean).join('\n\n'),
    _selChanged: () => { for (const fn of listeners) try { fn(); } catch { /* a listener's own trouble */ } },
  };
  return host;
}

/**
 * MW.223: "the next button pointed out". The shell's Hint button (mentor mode) shows the words; here the button for the current step
 * pulses for three seconds (the .cc-lesson-point look in the app's css). A step done by clicking in the view has no button; a button that
 * is not on screen in this layout (a folded group) is not pointed at, the words still say where it is. Returns the element or null.
 */
export function pointAtStep(doc = document) {
  const cur = window.ccLessons && ccLessons.state().current;
  const sels = cur && LESSON_POINTS[cur.lesson + '/' + cur.step];
  if (!sels) return null;
  for (const s of sels) {
    let el = doc.querySelector(s);
    const dt = el && el.closest('details:not([open])');
    if (dt) el = dt.querySelector(':scope > summary');   // inside a closed menu: point at the menu
    if (!el || el.disabled || !(el.offsetWidth || el.offsetHeight)) continue;
    doc.querySelectorAll('.cc-lesson-point').forEach((x) => x.classList.remove('cc-lesson-point'));
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    el.classList.add('cc-lesson-point');
    setTimeout(() => el.classList.remove('cc-lesson-point'), 3000);
    return el;
  }
  return null;
}
let pointerOn = false;
/** Once per page: pressing the shell's Hint button points at the step's button (the engine runs its own handler first; this listens after it). */
function lessonPointer() {
  if (pointerOn) return;
  pointerOn = true;
  const show = () => window.ccLessons?.setShowMe?.(partShowMe(tr));   // MW.780
  if (window.ccLessons) show(); else document.addEventListener('cc-lessons-ready', show, { once: true });
  const tour = () => window.ccScreenTour?.set(screenTour(tr));   // MW.874: Help and the start card get "Tour of the screen"
  if (window.ccScreenTour) tour(); else document.addEventListener('cc-lessons-ready', tour, { once: true });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-k="hint"]')) pointAtStep(); });
}

/** Mounts everything; the page calls load(part) / opened() after a file opens or New, selChanged() when the selection moves, changed()
 *  after a rebuild, tool(name) where it runs a command. */
export function mountPartShell(pc) {
  const keep = (key, json) => {
    const p = pc.part();
    if (json) (p.studies ||= {})[key] = json;
    else if (p.studies) { delete p.studies[key]; if (!Object.keys(p.studies).length) delete p.studies; }
    pc.markDirty();
  };
  const host = partHost(pc, keep);
  mountShellModules(host);
  const reload = () => {
    const st = pc.part().studies || {};
    if (window.ccCalc) ccCalc.load(st.calcs || null);
    if (window.ccReasons) ccReasons.load(st.reasons || null);
    if (window.ccDocInfo) ccDocInfo.load(st.docinfo || null);
  };
  document.addEventListener('cc-calc-ready', reload, { once: true });
  document.addEventListener('cc-reasons-ready', reload, { once: true });
  document.addEventListener('cc-docinfo-ready', reload, { once: true });
  // MW.223: a lesson step is looked at one at a time; look again until none ticks, so what is already there shows ticked at once
  const look = () => { if (window.ccLessons) for (let i = 0; i < 8 && ccLessons.emit('model', {}); i++); };
  let lastSel = null;
  lessonPointer();
  return {
    host,
    /** A part was read or made: its sheets and reasons come in, Suggest drops what it had pending, lessons look again. */
    opened() { reload(); host.sendMeasure(null); host.drawPins(); if (host.fileOpened) host.fileOpened(tr('pc.shell.opened')); look(); },
    selChanged() { host.drawPins(); const s = pc.sel(), k = s ? s.kind + ':' + s.id : ''; if (k !== lastSel) { lastSel = k; host._selChanged(); } host._askSelChanged(); look(); },
    changed() { look(); if (window.ccTotals) ccTotals.invalidate?.(); host.drawPins(); host._askSelChanged(); },   // 0.15 MW.604: the pin outline is found again after a rebuild
    tool(name) { host.emit?.('tool', { name }); },
    /** DI.1: call just before the part is written. A part whose details were never written stays as it was; otherwise the save time goes in (outside undo). */
    stampSave() { if (window.ccDocInfo && ccDocInfo.state().written) { const di = ccDocInfo.save(); if (di) (pc.part().studies ||= {}).docinfo = di; } },
  };
}
