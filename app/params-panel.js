/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-panel.js — the Parameters tab of PartCraft's right panel, the expression-aware number fields, the sketch
 * dimension box's equations, configurations (design-table rows saved in the part, configs.js; 0.4 P18), scripts and the
 * rollback steps (DOM through ui-util el(): text only).
 *
 *   const pp = mountParams(host)   host = { root, part(), commit(label, fn) (one undo step + rebuild + render),
 *                                          status(msg, keep?), ask({ title, text, buttons }), download(text, name, type),
 *                                          openText(text, name), mode(), fileBase(), variantPack()? (the Variant pack dialog; 0.7 W3.19),
 *                                          webPage()? (Save as a web page; 0.14 MW.157),
 *                                          sweep({ apply, saveConfigs })? (the Parameter sweep dialog; 0.14 MW.263),
 *                                          rebuild(), built(), buildMs()? (a slider's preview while it is dragged; 0.14 MW.177) }
 *   pp.render()                     the panel (call from renderAll); also drops equations whose numbers were deleted; under
 *                                   each parameter, where it is used (params-uses.js; 0.5 WL.30): a feature's use selects it
 *                                   through host.selectFeature(id) when the host has one
 *   pp.numInput(value, onchange, { min, max, step }, key)
 *                                   a number field for target `key` (params-part.js): a plain number in an unlinked field
 *                                   calls onchange(v) as before; "=expr" (or any expression) links it; a plain number in
 *                                   a linked field solves the variable behind it (driveBack, a dialog when several);
 *                                   the "ƒ" button after a driven field shows its equation and unlinks it
 *   pp.complete(input, exclude?, sizeKey?)  the name-completion list under a text box that takes an expression (expr-complete.js; MW.4)
 *
 *   A name a size box does not know (0.15 MW.830, name-offer.js): typed() asks under the box whether to create it, one name
 *   at a time; the new parameters and the size's equation are one undo step. The completion list's last entry does the same.
 *   pp.showParam(name) → true       the Parameters tab on that parameter's row, its Source box focused (Problems; 0.14 MW.127)
 *
 *   Groups (0.15 MW.673; params-groups.js): the main (ungrouped) parameters are listed first, then each named group under
 *   a folding head, favorites first inside each. A group change is one undo step with no rebuild (host.change); folding is
 *   saved with the part and is no undo step (host.adopt).
 *
 *   Where a size came from (0.14 MW.127; params.js `from`): a Source line under each row (kind + a short text, one undo step
 *   each; a line, not a column: the panel is too narrow for a sixth), a mark and a tinted row on a guess, the same mark on every field and equation that rests on a guess, "Guesses only", and, after
 *   the value of a measured / drawing / data-sheet parameter changes, a line asking whether the source still holds.
 *
 *   Rules (0.14 MW.145, config-rules.js): a block under Configurations; every change of a parameter value, a configuration
 *   apply / save / update and a design-table row is judged, a refused change is not made and an adjustment is said in a line.
 *
 *   Sliders (0.14 MW.177; params.js `slider`): a driving parameter may have one, in a row under it. Dragging previews on the
 *   part with no undo step (at most 4 builds a second; none after a build over half a second), letting go makes one step.
 *   pp.setNozzle(mm) → { ok, moved } | { ok: false, error }   the part's nozzle width; values on nozzle stops follow
 *
 *   pp.dimTyped(sketchId, constraintId, text) → true when it handled the text typed in the sketch's dimension box
 *   pp.key(e) → true for the rollback keys ([ back one feature, ] forward one, End to the end; model mode only)
 *   pp.roll(delta | 'end')
 */
import { el, swapChildren } from './ui-util.js';
import * as PR from './params.js';
import * as PG from './params-groups.js';   // 0.15 MW.673
import * as PF from './params-find.js';   // 0.16 MW.1033
import * as PT from './params-tabs.js';   // 0.16 MW.1386
import * as PP from './params-part.js';
import { literal, formatNumber, parse as parseExpr } from './expr.js';
import * as CR from './config-rules.js';   // 0.14 MW.145
import { partToScript, scriptToPart, ScriptError } from './script.js';
import { staleTexts, bakeStale } from './script-text.js';   // 0.16 MW.1098
import { FAMILIES } from './sketch-text.js';
import * as TF from './text-font.js';
import { startRecording, recorded, stepCount, recordedText, recordedFile } from './script-record.js';   // 0.14 MW.402
import { stepsToPython } from './script-python.js';   // MW.913: the same steps as Python
import { grammarFiles } from './script-grammar.js';   // 0.14 MW.135
import * as CF from './configs.js';
import * as CS from './config-scale.js';   // 0.14 MW.378
import * as RP from './config-row-print.js';   // MW.1760
import * as CB from './config-build-check.js';   // 0.16 MW.1123
import { previewCard } from './config-preview-ui.js';   // 0.16 ORS4.38
import { failedFeatures } from './variants.js';
import { openScaledSize } from './config-scale-ui.js';
import { sweepable, configRow, configName } from './param-sweep.js';   // 0.14 MW.263
import { followColumns } from './drawing-config-table.js';   // 0.14 MW.245
import * as EX from './expect.js';   // 0.13 MW.52
import { paramUses, usesCount, codeUses, renameElsewhere, paramSources, sourceText, sourceTitle } from './params-uses.js';
import * as UU from './params-unused.js';   // 0.16 MW.1245
import { rewriteWhen } from './build-when.js';   // 0.14 MW.227
import { renameParam as renameParamNotes } from './part-notes.js';   // 0.16 MW.1148: notes on a parameter follow its new name
import { renameInValues } from './pattern-values.js';   // 0.15 MW.783
import { mountShare } from './params-share-ui.js';   // 0.14 MW.227
import { t } from './i18n.js';
import { commaRows, says } from './decimal-comma.js';   // MW.1746
import { picList, picUseProblem, picUseInParams, followUses, renameInFollows, picByName } from './picture-params.js';   // 0.15 MW.690
import { pictureRows, pictureNew } from './picture-params-ui.js';   // 0.15 MW.690
import { isFormula } from './typed-size.js';   // 0.14 MW.164
import * as PU from './part-units.js';   // 0.14 MW.358: sizes in the part's unit
import { diameterText } from './diameter.js';   // MW.1697
import { attach as attachComplete, entriesFor } from './expr-complete.js';
import { planOffer, canCreate, literalFor, withValues, showNameOffer } from './name-offer.js';   // 0.15 MW.830
import { planPick, applyPick, usedNames } from './dim-name-pick.js';   // 0.16 MW.1772

const fmt = (v) => (v === null || v === undefined ? '' : formatNumber(v));
let uid = 0;

export function mountParams(host) {
  const panel = host.root.querySelector('[data-params]');
  // the tabs are read live: an add-on may add its own (ui.panelTab, 0.5 AO.7)
  // the tab strip kept at start: it travels with the right panel into the pop-out panels window (another document)
  const strip = host.root.querySelector('[data-right-tabs]');
  const allTabs = () => (strip ? [...strip.querySelectorAll('[role="tab"]')] : []);
  const tabs = allTabs();
  let lastLabels = new Map(); // key → label, for saying which equations went with deleted numbers
  let guessOnly = false;            // 0.14 MW.127: the table shows only guessed rows (this window, not saved)
  let favOnly = false;              // 0.14 MW.227: only favourites (this window, not saved)
  let unusedOnly = null;            // 0.16 MW.1245: the part whose unused parameters alone are shown (not saved; off when the tab is opened)
  let renaming = null;              // 0.15 MW.673: the group whose name box is open
  let findText = '';                // 0.16 MW.1033: the search box's text (this window, not saved, no undo step)
  const ptabs = PT.loadTabs();      // 0.16 MW.1386: the order of the panel's two tabs and the one open (this browser, not the part)
  const ptabNo = ++uid;
  const ptabIds = Object.fromEntries(PT.TABS.map((n) => [n, { tab: 'pc-pstab-' + n + '-' + ptabNo, panel: 'pc-pstabpanel-' + n + '-' + ptabNo }]));
  const previewOpen = new Set();    // 0.16 ORS4.38: the configurations whose Preview card is open (this window, not saved, no undo step)
  const previewCache = new Map();   // the readings kept for the visit (config-preview-ui.js previewKey)
  let findTimer = 0, findKept = null;
  const findBox = el('input', { type: 'search', className: 'pc-input pc-pfind-box', autocomplete: 'off', spellcheck: false, maxLength: 200, dataset: { find: '' } });   // one box for good: the table is rebuilt around it
  const share = mountShare({ host, edit, render });   // 0.14 MW.227: Export, Import, the shared file
  const asking = new Map();         // name → { value, from, part }: the value changed since its source was recorded
  const sliderForm = new Map();     // 0.14 MW.177: name → the open slider settings (this window, not saved)
  let drag = null;                  // the slider being dragged: { name, part, expr, features, value, last, busy, slow, timer }

  // ---------------------------------------------------------------- tabs (Properties | Parameters)
  function showTab(name, focus = false) {
    for (const tb of allTabs()) {
      const on = tb.dataset.tab === name;
      tb.setAttribute('aria-selected', String(on));
      tb.tabIndex = on ? 0 : -1;
      const sec = tb.ownerDocument.getElementById(tb.getAttribute('aria-controls')) || host.root.querySelector('#' + tb.getAttribute('aria-controls'));
      if (sec) { const was = sec.hidden; sec.hidden = !on; if (on && was && sec.dataset.addon !== undefined) sec.dispatchEvent(new CustomEvent('cc-tab-shown')); }
      if (on && focus) tb.focus();
    }
    if (name === 'params') { unusedOnly = null; render(); }
  }
  for (const tb of tabs) {
    tb.addEventListener('click', () => showTab(tb.dataset.tab));
    tb.addEventListener('keydown', (e) => {
      const vis = allTabs().filter((x) => !x.hidden), i = vis.indexOf(tb);   // a hidden tab (Script outside Design) is skipped
      const j = e.key === 'ArrowRight' ? (i + 1) % vis.length : e.key === 'ArrowLeft' ? (i + vis.length - 1) % vis.length : e.key === 'Home' ? 0 : e.key === 'End' ? vis.length - 1 : -1;
      if (j >= 0) { e.preventDefault(); e.stopPropagation(); showTab(vis[j].dataset.tab, true); }
    });
  }
  const visible = () => panel && !panel.closest('[role="tabpanel"]')?.hidden;

  // ---------------------------------------------------------------- edits: always one undo step, values re-resolved
  /** Try `op(params)` on a copy; when it works, commit it (params replaced, equations applied) as one step. */
  function edit(label, op) {
    const part = host.part();
    const trial = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
    let r;
    try { r = op(trial, part); } catch (e) { r = { ok: false, error: e.message }; }
    if (r && r.ok === false) return r;
    const before = part.params;
    { const bad = picUseInParams(part, trial) || followLost(part, before, trial, r); if (bad) return { ok: false, error: bad }; }   // 0.15 MW.690
    // 0.14 MW.145: the rules follow renamed and deleted parameters, then judge a change of values (and every apply / save)
    const rulesWas = part.rules || null;
    const rules = CR.followRules(rulesWas, before, trial);
    let ruled = null, features = part.features;
    if (r && r.off) features = features.map((f) => ({ ...f, suppressed: r.off.has(f.id) }));
    if (rules && (r?.strict || CR.valuesChanged(before, trial))) {
      ruled = CR.settle({ rules, rulesWas, was: before || PR.emptyParams(), params: trial, features, strict: !!r?.strict });
      if (!ruled.ok) {
        const error = t('rules.refused', { why: whys(ruled.refused) });
        say(error, true);
        queueMicrotask(render);
        return { ok: false, error, refused: true };
      }
    }
    const ruledOff = (list) => list.map((f) => (!ruled ? f : ruled.off.has(f.id) ? { ...f, suppressed: true } : ruled.release.has(f.id) ? { ...f, suppressed: false } : f));
    // what depends on the values the rules left (a configuration row saved from them)
    if (r && r.after) { try { r = { ...r, ...r.after(trial, ruledOff(features)) }; } catch (e) { return { ok: false, error: e.message }; } }
    const did = ruled ? ruledText(ruled, features) : '';
    if (did) say(did);
    noteChanged(before, trial);   // before the commit: its render shows the question
    const res = host.commit(label, () => {
      const p = host.part();
      // configurations (configs.js): the op's new list, else the old one, following renamed and deleted parameters
      const cfg = CF.followParams(r && r.configs !== undefined ? r.configs : p.configs, before, trial);
      if (cfg && cfg.rows.length) p.configs = cfg; else delete p.configs;
      // 0.6 LC.14: a configuration that controls features turns its own off and every other one on, in the same step
      if (r && r.off) for (const f of p.features) { if (r.off.has(f.id)) f.suppressed = true; else delete f.suppressed; }
      if (rules) p.rules = rules;
      if (r && r.pictures) r.pictures(p);   // 0.15 MW.690
      if (ruled) for (const f of p.features) { if (ruled.off.has(f.id)) f.suppressed = true; else if (ruled.release.has(f.id)) delete f.suppressed; }
      p.params = trial;
      if (r && r.regroup) r.regroup(p);   // 0.16 MW.1404: the group change (or the switch) that renamed them, in the same step
      if (r && r.also) r.also(p);   // 0.16 MW.1504: what else belongs to this step (the parameter form with its new tick variables)
      host.formFollow?.(p, before, trial);   // 0.16 MW.1419: the parameter form's rows follow renames and deletes
      if (p.drawing?.items) followColumns(p.drawing.items, before, trial);   // 0.14 MW.245: a renamed parameter keeps its column
      // 0.14 MW.227: conditions follow a renamed parameter, and take the value of one written out on delete
      if (r && r.inlined) { rewriteWhen(p.features, r.inlined.name, r.inlined.value); renameInValues(p.features, r.inlined.name, r.inlined.value); }
      const had = before?.vars || [];
      if (had.length === trial.vars.length) had.forEach((v, i) => { const now = trial.vars[i].name; if (v.name !== now && !trial.vars.some((x) => x.name === v.name)) { rewriteWhen(p.features, v.name, now); renameInValues(p.features, v.name, now); renameInFollows(p, v.name, now); renameParamNotes(p, v.name, now); renameElsewhere(p, v.name, now); } });
      if (r && r.inlined) renameInFollows(p, r.inlined.name, `(${formatNumber(r.inlined.value)})`);   // 0.15 MW.690
      if (r && r.nozzle !== undefined) { if (r.nozzle === PR.NOZZLE.std) delete p.nozzle; else p.nozzle = r.nozzle; }   // 0.14 MW.177
      PP.tidyParams(p);
      return PP.applyPartParams(p);
    });
    if (res && res.errors && res.errors.length) host.status(problemText(res.errors), true);
    return { ok: true, ...r, applied: res };
  }
  /** 0.15 MW.690: a picture parameter's Follows formula keeps its names: a deleted one refuses the edit (unless its value is written in). */
  function followLost(part, before, trial, r) {
    const now = new Set(PR.allVars(trial).map((v) => v.name)), had = before?.vars || [];
    const renamed = had.length === trial.vars.length ? new Set(had.filter((v, i) => v.name !== trial.vars[i].name).map((v) => v.name)) : new Set();
    for (const pp of picList(part)) for (const n of followUses(pp)) if (had.some((v) => v.name === n) && !now.has(n) && !renamed.has(n) && r?.inlined?.name !== n) return t('param.is_used_by', { name: n, v: pp.name });
    return null;
  }
  function problemText(errors) {
    const tg = PP.partAdapter.targets(host.part());
    return errors.map((e) => t('ui.params.target_error', { label: tg.get(e.where)?.label || e.where, error: e.message })).join(' ');
  }
  // ---------------------------------------------------------------- where a size came from (0.14 MW.127)
  const fromKey = (f) => (f ? f.kind + '|' + (f.how || '') : '');
  /** Which sourced (not guessed) parameters get a new value from this edit. A source set by the edit itself answers the question. */
  function noteChanged(before, after) {
    if (!before?.vars?.length) return;
    const was = PR.evaluateVars(before).values, now = PR.evaluateVars(after).values;
    for (const v of after.vars) {
      const old = PR.varByName(before, v.name);
      if (!old) continue;
      if (fromKey(old.from) !== fromKey(v.from)) { asking.delete(v.name); continue; }
      if (!v.from || v.from.kind === 'guess') continue;
      const a = was.get(v.name), b = now.get(v.name);
      if (a === undefined || b === undefined || Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a))) continue;
      asking.set(v.name, { value: b, from: fromKey(v.from), part: host.part().name });
    }
  }
  /** Is the question for `v` (a report row) still about what is on screen? Undo, a new part or a new source drops it. */
  function stillAsking(v) {
    const q = asking.get(v.name);
    if (!q) return false;
    if (q.value === v.value && q.from === fromKey(v.from) && q.part === host.part().name) return true;
    asking.delete(v.name);
    return false;
  }
  /** The mark a guessed size carries, with a tooltip naming the guesses behind it. */
  const guessMark = (names) => el('span', { className: 'pc-guess', tabIndex: 0, title: t('guess.tip', { n: names.length, names: names.join(', ') }), dataset: { guessMark: names.join(' ') } }, t('guess.mark'));
  /** Scroll the panel's own scroller (never the page, as scrollIntoView would) so `row` sits mid-way: the Problems card may lie over its top. */
  function middle(row) {
    for (let s = row.parentElement; s && s !== row.ownerDocument.body; s = s.parentElement) {
      if (s.scrollHeight <= s.clientHeight || !/auto|scroll/.test(row.ownerDocument.defaultView.getComputedStyle(s).overflowY)) continue;
      const r = row.getBoundingClientRect(), b = s.getBoundingClientRect();
      s.scrollTop += r.top - b.top - (b.height - r.height) / 2;
      return;
    }
  }
  function showParam(name) {
    const v = host.part().params && PR.varByName(host.part().params, name);
    if (!v) return false;
    if (v.from?.kind !== 'guess') guessOnly = false;
    if (!v.fav) favOnly = false;
    if (v.group) fold(v.group, false);   // 0.15 MW.673: a folded group opens for the row
    if (ptabs.open !== 'yours') { ptabs.open = 'yours'; PT.saveTabs(ptabs); }   // 0.16 MW.1386: the row is on the first of the panel's tabs
    showTab('params');
    const row = panel?.querySelector(`tr[data-var="${CSS.escape(name)}"]`);
    if (!row) return false;
    for (const r of panel.querySelectorAll('tr.is-shown')) r.classList.remove('is-shown');
    row.classList.add('is-shown');
    middle(row);
    panel.querySelector(`[data-source-kind="${CSS.escape(name)}"]`)?.focus({ preventScroll: true });
    return true;
  }

  /** driveBack / driveVar, asking which variable when several drive the value. */
  async function solveBack(label, run) {
    let r = run(null, true);
    if (!r.ok && r.choices && r.choices.length > 1) {
      const pick = await host.ask({
        title: t('ui.params.solve.title'),
        text: t('ui.params.solve.text', { error: r.error }),
        buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ...r.choices.map((c) => [c, c, 'pc-btn btn-plot btn-xs-cc is-primary'])],
      });
      if (pick === 'cancel' || !r.choices.includes(pick)) { host.status(t('ui.params.solve.nothing')); return false; }
      r = run(pick, true);
    }
    if (!r.ok) { host.status(r.error, true); return false; }
    const done = edit(label, (p) => run(r.var || null, false, p));
    if (done.ok === false) { host.status(done.error, true); return false; }
    host.status(r.direct ? '' : r.var ? t('ui.params.solve.done', { name: r.var, from: formatNumber(r.from), to: formatNumber(r.to) }) : t('ui.params.solve.gives', { value: r.to }));
    return true;
  }

  // ---------------------------------------------------------------- name completion (MW.4, expr-complete.js)
  /** A list of the names an expression may use under text box `inp` (parameters with their values, functions, pi). `exclude` = a name that may not be offered (the parameter being defined). */
  function complete(inp, exclude = null, sizeKey = null) {
    // 0.15 MW.830: a size box (a feature's number, a sketch dimension) may create the name being typed
    const keyOf = () => (sizeKey ? sizeKey() : inp.closest('[data-param-key]')?.dataset.paramKey || null);
    return attachComplete(inp, {
      create: (name) => { const key = keyOf(); return key && !picks.map.has(name) && PP.partAdapter.targets(host.part()).has(key) && canCreate(host.part().params, name) && !picByName(host.part(), name) ? name : null; },
      onCreate: (name) => {
        picked = { key: keyOf(), name };
        // the box hands its text on as Enter or leaving it would
        inp.dispatchEvent(sizeKey ? new inp.ownerDocument.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }) : new inp.ownerDocument.defaultView.Event('change', { bubbles: true }));
      },
      entries: () => {
        const p = PG.orderedParams(host.part());   // the listing order (0.15 MW.673)
        const ex = typeof exclude === 'function' ? exclude() : exclude;
        return entriesFor(p, p && p.vars.length ? PR.evaluateVars(p).values : null, { exclude: ex, groups: host.part().paramGroups });   // 0.16 MW.1119: name completion knows the groups
      },
    });
  }

  // ---------------------------------------------------------------- number fields (feature panels, sketch dimensions)
  /** The kind of a size the feature does not hold yet (a taper of 0, say): the number pad's unit keys follow it. */
  const unsetKind = (part, key) => { const [id, field] = String(key).split('.'); return PP.PARAM_FIELDS[part.features.find((f) => f.id === id)?.type]?.[field]?.kind || 'length'; };

  function numInput(value, onchange, { min = null, max = null } = {}, key) {
    const part = host.part();
    const link = PP.linkOf(part, key);
    const tg = PP.partAdapter.targets(part).get(key);
    const show = (v) => PU.show(v, tg?.kind || 'length');   // as partcraft.js numInput shows numbers (0.14 MW.358: lengths in the part's unit)
    const inp = el('input', { type: 'text', className: 'pc-input pc-pnum' + (link ? ' is-driven' : ''), id: 'pc-p' + (++uid), value: show(value), inputMode: 'decimal', autocomplete: 'off', spellcheck: false, dataset: { paramKey: key, numpad: '', numpadUnits: PU.padUnits(tg ? (tg.integer ? 'count' : tg.kind) : unsetKind(part, key)) } });
    inp.title = link ? t('ui.params.field.driven', { expr: link.expr }) : t('ui.params.field.plain');
    const guessed = link ? PR.guessesBehind(part.params, link.expr) : [];   // 0.14 MW.127
    // The input is returned bare, so panels keep <label> immediately followed by its <input> (tests and layouts rely on
    // it). The ƒ marker goes inside that label once the panel has placed both.
    if (link) {
      const fx = el('button', {
        type: 'button', className: 'pc-fx btn-icon-cc', title: t('ui.params.fx.title', { expr: link.expr }), 'aria-label': t('ui.params.fx.label', { label: tg?.label || key, expr: link.expr }),
        onclick: (e) => { e.preventDefault(); unlink(key); },
      }, 'ƒ');
      queueMicrotask(() => {
        if (!inp.isConnected) return;
        const prev = inp.previousElementSibling;
        const lab = prev?.tagName === 'LABEL' ? prev : document.querySelector(`label[for="${inp.id}"]`);
        if (lab) lab.append(' ', fx, ...(guessed.length ? [' ', guessMark(guessed)] : []));
      });
    }
    // Esc keeps the old number; Enter sets the typed one (leaving the box fires its change)
    // Applied once per new text, on Enter, change or leaving the box: a value set by script (the first digit typed with a
    // feature selected, partcraft.js) fires no change event when the box loses focus (0.6, found by PU.3's test)
    let last = show(value);
    // 0.14 MW.164: a sum or a unit that was read is shown as its result at once, even when it equals the old value
    const apply = () => { if (inp.value === last) return; last = inp.value; typed(key, inp.value, value, onchange, { min, max, anchor: () => boxFor(key, inp) }).then((ok) => { if (!ok) last = show(value); if (inp.isConnected && (!ok || ok.value !== undefined)) inp.value = last = show(ok ? ok.value : value); }); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') { inp.value = show(value); inp.blur(); } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); apply(); inp.blur(); } });
    inp.addEventListener('change', apply);
    inp.addEventListener('blur', apply);
    complete(inp);
    return inp;
  }

  /** 0.14 MW.358: the parameters that are lengths: a length unit in the equation, a length box it drives, or a length parameter it uses. */
  function lengthNames(part) {
    const out = new Set();
    if (!PU.current() || !part.params) return out;
    const tgs = PP.partAdapter.targets(part), vars = part.params.vars || [];
    const usesOf = (e) => { const p = parseExpr(String(e), null); return p.ok ? p.uses : []; };
    for (const v of vars) if (/\d\s*(?:mm|cm|m|in|ft)\b|\d\s*["']/.test(v.expr)) out.add(v.name);
    for (const l of part.params.links || []) if (tgs.get(l.target)?.kind === 'length') usesOf(l.expr).forEach((n) => out.add(n));
    for (let k = 0; k < 4; k++) for (const v of vars) if (out.has(v.name)) usesOf(v.expr).forEach((n) => out.add(n));
    return out;
  }

  const varNames = (part) => (part.params ? PR.allVars(part.params) : []).map((v) => v.name);

  /** A size the feature does not hold yet (a taper of 0, say) has no target for an equation; a typed number still sets it. */
  function unset(part, key, s, onchange, { min, max }) {
    const [id, field] = key.split('.');
    const f = part.features.find((x) => x.id === id), spec = f && PP.PARAM_FIELDS[f.type]?.[field];
    if (!spec || !onchange || s.startsWith('=')) return false;
    const r = PU.read(s, spec.integer ? 'count' : spec.kind);
    const why = r.ok ? PR.valueProblem({ ...spec, min: min ?? spec.min, max: max ?? spec.max }, r.value) : t('ui.params.target_error', { label: `${f.name} ${spec.label}`, error: r.why });
    if (why) { host.status(why + outwardHint(f.type, field, r.value), true); return false; }
    onchange(r.value);
    return { value: r.value };
  }

  /** Text typed into the field of target `key`. → true or { value } (the number read) when something changed. */
  async function typed(key, raw, old, onchange, { min = null, max = null, anchor = null } = {}) {
    const chosen = picked?.key === key ? picked.name : null;   // 0.15 MW.830: "Create name" was taken from the list
    picked = null;
    const waiting = picks.key === key ? picks.map : null;   // 0.16 MW.1772: sizes clicked into this box
    if (waiting) startPicks(null);
    const s = String(raw).trim();
    if (!s) return false;
    const part = host.part();
    const tg = PP.partAdapter.targets(part).get(key);
    if (!tg) return unset(part, key, s, onchange, { min, max });
    const clicked = waiting ? usedNames(s, waiting.keys()) : [];   // 0.16 MW.1772
    if (clicked.length) return linkClicked(key, tg, s.replace(/^=\s*/, ''), waiting, clicked);
    const link = PP.linkOf(part, key);
    const sz = PU.unmark(s, tg.integer ? 'count' : tg.kind);   // 0.15 MW.620: a unit of one's own may be typed with its mark
    let lit = s.startsWith('=') ? null : literal(sz);
    if (!s.startsWith('=') && !isFormula(sz, varNames(part))) {   // 0.14 MW.164: a size, a sum or a fraction (typed-size.js)
      const kind = tg.integer ? 'count' : tg.kind;
      const r = PU.read(sz, kind);
      if (r.ok) lit = r.value;
      else if (kind !== 'number' || lit === null) { host.status(t('ui.params.target_error', { label: tg.label, error: r.why }), true); return false; }
    }
    if (lit === null) {
      const expr = s.replace(/^=\s*/, '');
      if (!expr) { host.status(t('ui.params.need_expr')); return false; }
      { const bad = picUseProblem(part, expr); if (bad) { host.status(t('ui.params.target_error', { label: tg.label, error: bad }), true); return false; } }   // 0.15 MW.690
      { const kind = tg.integer ? 'count' : tg.kind, plan = planOffer(part.params, expr, (x) => PU.read(x, kind));   // 0.15 MW.830
        if (plan && !plan.names.some((n) => picByName(part, n))) { offerNames({ key, kind, plan, part, value: tg.get(), label: tg.label, anchor: anchor || (() => boxFor(key)) }, chosen ? [chosen] : []); return false; } }
      const r = edit(link ? t('ui.params.undo.change_equation') : t('ui.params.undo.link'), (p, pt) => PR.setLink(p, PP.partAdapter, pt, key, expr));
      if (r.ok === false) { host.status(t('ui.params.target_error', { label: tg.label, error: r.error }), true); return false; }
      host.status(t('ui.params.linked', { label: tg.label, expr }));
      return true;
    }
    if (link) return solveBack(t('ui.params.undo.change', { name: tg.label }), (prefer, dry, p) => {
      const pp = p || PR.cloneParams(host.part().params);
      return PR.driveBack(pp, PP.partAdapter, host.part(), key, lit, { prefer });
    });
    const vp = PR.valueProblem({ ...tg, min: min ?? tg.min, max: max ?? tg.max }, lit);
    if (vp) { host.status(vp + outwardHint(host.part().features.find((x) => x.id === tg.feature)?.type, tg.field, lit)); return false; }
    if (onchange) onchange(lit);
    return { value: lit };
  }

  // ---------------------------------------------------------------- a dimension clicked into a box (0.16 MW.1772, dim-name-pick.js)
  let picks = { key: null, map: new Map() };   // the box's target; new name → the clicked dimension. Nothing is made before the box is accepted
  function startPicks(key) { picks = { key, map: new Map() }; }
  const PICK_NO = {
    gone: () => t('dimpick.no.gone'), own: () => t('dimpick.no.own'), reference: () => t('dimpick.no.reference'), linked: () => t('dimpick.no.linked'),
    angle_in_length: () => t('dimpick.no.angle_in_length'), length_in_angle: () => t('dimpick.no.length_in_angle'),
    cycle: (v) => t('dimpick.no.cycle', v), name: () => t('dimpick.no.name'), failed: (v) => t('dimpick.no.failed', v),
  };
  /** The name to put in the box of target `key` for the clicked dimension `src` → { ok, name } | { ok:false, message }. */
  function pickDimName(key, src) {
    if (picks.key !== key) startPicks(key);
    for (const [name, k] of picks.map) if (k === src) return { ok: true, name };
    const r = planPick(host.part(), key, src, [...picks.map.keys()]);
    if (!r.ok) return { ok: false, message: PICK_NO[r.why](r.vars) };
    if (r.expr !== null) picks.map.set(r.name, src);
    return { ok: true, name: r.name };
  }
  /** The box was accepted with clicked names in it: the new parameters, their dimensions and the box's equation in one undo step. */
  function linkClicked(key, tg, expr, waiting, names) {
    const list = names.join(', ');
    const r = edit(t('dimpick.undo', { names: list }), (p, pt) => {
      const made = new Map();
      for (const name of names) {
        const src = waiting.get(name), plan = planPick(pt, key, src, names.filter((n) => n !== name));
        if (!plan.ok) return { ok: false, error: PICK_NO[plan.why](plan.vars) };
        if (plan.expr === null) continue;   // it got a name of its own meanwhile
        if (PR.allVars(p).some((v) => v.name === name)) return { ok: false, error: t('dimpick.no.gone') };
        const done = applyPick(p, pt, src, { ...plan, name });
        if (!done.ok) return done;
        if (plan.literal) made.set(name, PP.partAdapter.targets(pt).get(src).get());
      }
      const linked = PR.setLink(p, PP.partAdapter, pt, key, expr);
      if (!linked.ok) return linked;
      const configs = withValues(pt.configs, made);
      return { ok: true, ...(configs ? { configs } : {}) };
    });
    if (r.ok === false) { host.status(t('ui.params.target_error', { label: tg.label, error: r.error }), true); return false; }
    host.status(t('dimpick.done', { names: list, label: tg.label, expr }));
    return true;
  }

  /** 0.16 MW.1112: a negative Fillet radius or Chamfer distance: one more sentence says where the outward one is (Edge profile › Outward). */
  const outwardHint = (type, field, v) => (v < 0 && ((type === 'fillet' && field === 'r') || (type === 'chamfer' && field === 'd')) ? ' ' + t('model.fillet.outward_hint') : '');

  // ---------------------------------------------------------------- a name that is no parameter yet (0.15 MW.830, name-offer.js)
  let picked = null;    // { key, name } taken from the completion list, for the typed() that follows at once
  let asked = null;     // the question on screen: { sig, offer }

  /** The box of target `key` on screen: the one typed in, else the panel's or the grid's. */
  function boxFor(key, first = null) {
    const shown = (n) => !!n && n.isConnected && n.getClientRects().length > 0;
    if (shown(first)) return first;
    const docs = new Set([host.root.ownerDocument, panel?.ownerDocument].filter(Boolean));
    for (const d of docs) for (const n of d.querySelectorAll(`[data-param-key="${CSS.escape(key)}"]`)) {
      const box = n.tagName === 'INPUT' ? n : n.querySelector('input') || n;
      if (shown(box)) return box;
    }
    return null;
  }

  /** Ask for the next name of `q.plan` that is not in `taken`; with all taken, create them. Nothing changes before that. */
  function offerNames(q, taken) {
    const { plan, kind, value } = q;
    const next = plan.names.find((n) => !taken.includes(n));
    if (!next) { createNames(q); return; }
    // the box hands the same text on again when it loses the focus: the question on screen stands
    const sig = JSON.stringify([q.key, plan.expr, [...plan.given]]);
    if (asked?.offer.live && asked.sig === sig && !taken.length) return;
    const detail = [t('nameoffer.value', { name: next, value: literalFor(plan.given.get(next) ?? value, kind) })];
    if (taken.length) detail.push(t('nameoffer.waiting', { names: taken.join(', ') }));
    const at = q.anchor();
    const near = at?.ownerDocument || host.root.ownerDocument;
    asked = { sig, offer: showNameOffer({
      anchor: q.anchor, host: near === host.root.ownerDocument ? host.root : near.body,
      text: t('nameoffer.ask', { name: next }), detail: detail.join(' '), yes: t('nameoffer.create'), no: t('ui.params.cancel'),
      onYes: () => offerNames(q, [...taken, next]),
      onNo: () => host.status(t('nameoffer.cancelled', { names: plan.names.join(', '), label: q.label, value: PU.show(value, kind), n: plan.names.length })),
    }) };
  }

  /** The parameters and the size's equation in one undo step; each configuration takes the new values. */
  function createNames({ key, kind, plan, part, value, label }) {
    const tg = host.part() === part ? PP.partAdapter.targets(part).get(key) : null;
    if (!tg || tg.get() !== value) { host.status(t('nameoffer.stale'), true); return; }
    const made = new Map(plan.names.map((n) => [n, plan.given.get(n) ?? value]));
    const names = plan.names.join(', ');
    const r = edit(t('nameoffer.undo', { names }), (p, pt) => {
      for (const [name, v] of made) { const done = PR.setVar(p, name, literalFor(v, kind)); if (!done.ok) return done; }
      const linked = PR.setLink(p, PP.partAdapter, pt, key, plan.expr);
      if (!linked.ok) return linked;
      const configs = withValues(pt.configs, made);
      return { ok: true, ...(configs ? { configs } : {}) };
    });
    if (r.ok === false) { host.status(t('nameoffer.failed', { label, error: r.error }), true); return; }
    host.status(t('nameoffer.created', { list: [...made].map(([n, v]) => `${n} = ${literalFor(v, kind)}`).join(', '), label, expr: plan.expr }));
    render();
  }

  async function unlink(key) {
    const part = host.part();
    const tg = PP.partAdapter.targets(part).get(key);
    const link = PP.linkOf(part, key);
    if (!link) return;
    const ch = await host.ask({ title: t('ui.params.unlink.title', { label: tg?.label || key }), text: t('ui.params.unlink.text', { expr: link.expr, value: fmt(tg?.get()) }), buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['unlink', t('ui.params.unlink'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch !== 'unlink') return;
    edit(t('ui.params.unlink'), (p) => ({ ok: PR.removeLink(p, key) }));
    host.status(t('ui.params.unlink.done', { label: tg?.label || key }));
  }

  /** The sketch editor's dimension box: "=expr" links; a number on a driven dimension solves backward. */
  function dimTyped(sketchId, cid, raw, rect = null) {
    const key = sketchId + '.' + cid;
    const s = String(raw).trim();
    const linked = !!PP.linkOf(host.part(), key);
    if (picks.key === key && usedNames(s, picks.map.keys()).length) { /* 0.16 MW.1772: a clicked size's name is in the box */ }
    else if (!isFormula(PU.unmark(s), varNames(host.part()))) {   // 0.14 MW.164: a size or a sum: the editor sets it, or says why not
      const tg = PP.partAdapter.targets(host.part()).get(key);
      if (!linked || !PU.read(s, tg?.kind).ok) return false;
    } else if (!s.startsWith('=') && !linked && literal(s) !== null) return false;
    typed(key, s, null, null, { anchor: rect ? () => rect : null }).then(() => render());
    return true;
  }

  // ---------------------------------------------------------------- variables
  function setVarFrom(name, fields) {
    const part = host.part();
    const v = part.params && PR.varByName(part.params, name);
    if (!v) return;
    let typed = null;   // 0.16 MW.1404: a new name typed without its group's prefix gets it
    if (fields.rename !== undefined && fields.rename !== name && v.group) {
      const full = PG.prefixed(part, v.group, fields.rename);
      if (full === name) { render(); return; }
      if (full !== fields.rename) { typed = fields.rename; fields = { ...fields, rename: full }; }
    }
    const label = fields.slider !== undefined ? t('slider.undo.set', { name }) : fields.rename !== undefined ? t('ui.params.undo.rename') : fields.note !== undefined ? t('ui.params.undo.note') : fields.from !== undefined ? t('ui.params.undo.source') : fields.fav !== undefined ? t('share.undo.fav') : fields.scale !== undefined ? t('mw378.undo.mark') : t('ui.params.undo.change_param');
    const r = edit(label, (p) =>
      fields.rename !== undefined ? PR.setVar(p, fields.rename, v.expr, { rename: name })
        : PR.setVar(p, name, fields.expr ?? v.expr, { ...(fields.note !== undefined ? { note: fields.note } : {}), ...(fields.from !== undefined ? { from: fields.from } : {}), ...(fields.slider !== undefined ? { slider: fields.slider } : {}), ...(fields.fav !== undefined ? { fav: fields.fav } : {}), ...(fields.scale !== undefined ? { scale: fields.scale } : {}) }));
    if (r.ok === false) { host.status(r.error, true); render(); }
    else if (typed !== null) host.status(t('pgroup.prefix.named', { typed, name: fields.rename }));
    else if (fields.fav !== undefined) panel?.querySelector(`[data-fav="${CSS.escape(name)}"]`)?.focus({ preventScroll: true });   // the row moved (favorites first)
  }
  // ---------------------------------------------------------------- groups (0.15 MW.673, params-groups.js)
  /** One undo step, no rebuild: a group changes how the parameters are listed, never what is built. */
  function groupStep(label, op, focus) {
    host.change(label, () => op(host.part()));
    render();
    if (focus) panel?.querySelector(focus)?.focus({ preventScroll: true });
  }
  // ---------------------------------------------------------------- the group in the name (0.16 MW.1404)
  const renameLines = (list) => list.map(([a, b]) => `${a} → ${b}`).join(', ');
  function refusal(pl) {
    const q = pl.problems[0];
    return q.why === 'twice' ? t('pgroup.prefix.twice', { old: q.old, name: q.new }) : q.why === 'long' ? t('pgroup.prefix.long', { old: q.old, name: q.new, n: PG.NAME_MAX }) : t('pgroup.prefix.bad', { old: q.old, why: q.text });
  }
  /** The scripts that read one of `names`: their text is the person's own and is never rewritten. */
  function scriptsNaming(names) {
    const uses = paramUses(host.part());
    return [...new Set(names.flatMap((n) => (uses.get(n)?.scripts || []).filter((x) => !x.all).map((x) => x.name)))];
  }
  /** Every rename of `list` and then `regroup(part)`, as one undo step through the usual rename path. */
  function renameAll(label, list, regroup, focus) {
    const scripts = scriptsNaming(list.map(([a]) => a));
    const r = edit(label, (params) => {
      for (const [from, to] of list) {
        const x = PR.setVar(params, to, PR.varByName(params, from).expr, { rename: from });
        if (x.ok === false) return x;
      }
      return { ok: true, regroup };
    });
    if (r.ok === false) { host.status(r.error, true); render(); return false; }
    render();
    if (focus) panel?.querySelector(focus)?.focus({ preventScroll: true });
    host.status(t('pgroup.prefix.renamed', { n: list.length, list: renameLines(list) }) + (scripts.length ? ' ' + t('pgroup.prefix.scripts', { names: scripts.join(', ') }) : ''), !!scripts.length);
    return true;
  }
  /** A group change (params-groups.js applyChange). With the switch on, the names follow. → false when refused (nothing changed), 'renamed' when names changed (and said so), else true. */
  function groupChange(label, change, focus, before = null) {
    const part = host.part();
    const pl = part.paramGroupPrefix ? PG.plan(part, change) : null;
    if (pl?.problems.length) { host.status(refusal(pl), true); render(); return false; }
    before?.();
    const at = typeof focus === 'function' ? focus(new Map(pl?.list || [])) : focus;   // a focus target may depend on the new names
    if (!pl?.list.length) { groupStep(label, (p) => PG.applyChange(p, change), at); return true; }
    return renameAll(label, pl.list, (p) => PG.applyChange(p, change), at) ? 'renamed' : false;
  }
  async function setPrefix(on) {
    const part = host.part();
    if (!on) {
      groupStep(t('pgroup.prefix.undo_off'), (p) => { delete p.paramGroupPrefix; }, '[data-group-prefix]');
      host.status(t('pgroup.prefix.is_off'));
      return;
    }
    const pl = PG.plan(part, { on: true });
    if (pl.problems.length) { host.status(refusal(pl), true); render(); return; }
    const scripts = scriptsNaming(pl.list.map(([a]) => a));
    const body = el('div', { dataset: { prefixList: '' } },
      el('p', {}, pl.list.length ? t('pgroup.prefix.ask', { n: pl.list.length }) : t('pgroup.prefix.ask_none')),
      pl.list.length ? el('ul', {}, ...pl.list.map(([a, b]) => el('li', {}, `${a} → ${b}`))) : null,
      scripts.length ? el('p', {}, t('pgroup.prefix.scripts', { names: scripts.join(', ') })) : null);
    const pick = await host.ask({ title: t('pgroup.prefix.title'), body, buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['on', t('pgroup.prefix.turn_on'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    const turnOn = (p) => { p.paramGroupPrefix = true; };
    if (pick !== 'on' || host.part() !== part) { render(); return; }
    if (!pl.list.length) { groupStep(t('pgroup.prefix.undo_on'), turnOn, '[data-group-prefix]'); host.status(t('pgroup.prefix.is_on')); return; }
    renameAll(t('pgroup.prefix.undo_on'), pl.list, turnOn, '[data-group-prefix]');
  }
  /** Folding is kept with the part and is no undo step. */
  function fold(name, folded) {
    const g = PG.groupsOf(host.part()).find((x) => x.name === name);
    if (!g || !!g.folded === folded) return;
    host.adopt(() => PG.setFolded(host.part(), name, folded));
  }
  /** 0.16 MW.1119: put a group inside another (or with null / '' out to the top): one undo step. */
  function putInside(name, parent) {
    if (PG.parentError(host.part(), name, parent)) return;
    const done = groupChange(t(parent ? 'pgroup.undo.inside' : 'pgroup.undo.out'), { parent: name, into: parent }, headSel(name, 'inside') + ',' + headSel(name, 'out'), () => { if (parent) fold(parent, false); });   // the group stays in sight
    if (done === true) host.status(parent ? t('pgroup.put_inside', { name, parent }) : t('pgroup.took_out', { name }));
  }
  const pathText = (name) => PG.pathOf(host.part(), name).join(' \u203a ');
  const headSel = (name, part) => `[data-group-head="${CSS.escape(name)}"] [data-group-${part}]`;
  function addGroup(input) {
    const name = PG.cleanName(input.value), bad = PG.nameError(host.part(), name);
    if (bad) { host.status(t('pgroup.err.' + bad, { n: PG.MAX_GROUPS }), true); input.focus(); return; }
    input.value = '';
    groupStep(t('pgroup.undo.add'), (p) => PG.addGroup(p, name), '[data-new-group]');
    host.status(t('pgroup.added', { name }));
  }
  function renameDone(from, text) {
    if (renaming !== from) return;   // already closed: a re-render blurs the box once more
    renaming = null;
    const to = text === null ? from : PG.cleanName(text);
    const bad = to === from ? null : PG.nameError(host.part(), to, from);
    if (bad) host.status(t('pgroup.err.' + bad, { n: PG.MAX_GROUPS }), true);
    if (to === from || bad) { render(); return; }
    groupChange(t('pgroup.undo.rename'), { rename: from, to }, headSel(to, 'rename'));
  }
  function deleteGroup(name) {
    if (groupChange(t('pgroup.undo.delete'), { remove: name }, '[data-new-group]') === true) host.status(t('pgroup.deleted', { name }));
  }
  function moveToGroup(name, group) {
    const v = host.part().params && PR.varByName(host.part().params, name);
    if (!v || (v.group || '') === group) return;
    const done = groupChange(t('pgroup.undo.set'), { move: name, group }, (ren) => `[data-group-of="${CSS.escape(ren.get(name) || name)}"]`, () => { if (group) fold(group, false); });   // the row stays in sight
    if (done === true) host.status(group ? t('pgroup.moved_to', { name, group }) : t('pgroup.moved_main', { name }));
  }
  /** 0.16 MW.1033: a new parameter in group `name`: one undo step, its name box ready. */
  function addParamTo(name) {
    const taken = new Set((host.part().params ? PR.allVars(host.part().params) : []).map((v) => v.name));
    const base = PG.prefixed(host.part(), name, t('pgroup.new_param'));   // 0.16 MW.1404
    let n = 1;
    while (taken.has(base + n)) n++;
    const made = base + n;
    fold(name, false);
    if (findText) { findText = ''; findBox.value = ''; }
    const r = edit(t('ui.params.undo.add'), (p) => {
      const x = PR.setVar(p, made, '0');
      if (x.ok === false) return x;
      PR.varByName(p, made).group = name;
      return x;
    });
    if (r.ok === false) { host.status(r.error, true); return; }
    host.status(t('pgroup.added_param', { name: made, group: name }));
    setTimeout(() => { const box = panel.querySelector(`[data-var="${CSS.escape(made)}"] input`); box?.focus({ preventScroll: true }); box?.select(); }, 0);
  }

  // ---------------------------------------------------------------- search and Model sizes (0.16 MW.1033, params-find.js)
  /** The search box's row; the box itself is kept for good, so it keeps its focus and caret while the table is rebuilt around it. */
  function findRow() {
    findKept = findBox.ownerDocument.activeElement === findBox ? [findBox.selectionStart, findBox.selectionEnd] : null;
    findBox.setAttribute('aria-label', t('pfind.label'));
    findBox.placeholder = t('pfind.ph');
    if (findBox.value !== findText) findBox.value = findText;
    if (!findBox.pcWired) {
      findBox.pcWired = true;
      findBox.addEventListener('input', () => {
        findText = findBox.value;
        clearTimeout(findTimer);
        findTimer = setTimeout(render, 150);
      });
      findBox.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && (findBox.value || findText)) { e.preventDefault(); e.stopPropagation(); clearTimeout(findTimer); findBox.value = findText = ''; render(); }
      });
    }
    return el('label', { className: 'pc-guess-only pc-pfind' }, t('pfind.label'), ' ', findBox);
  }

  /** A size typed in the list: one undo step with a rebuild; a sketch that cannot solve gets its numbers back and says so (afterApply). */
  function setSize(key, v) {
    const tg = PP.partAdapter.targets(host.part()).get(key);
    if (!tg) return;
    let errors = [];
    host.commit(t('msz.undo', { label: tg.label }), () => {
      const part = host.part(), now = PP.partAdapter.targets(part).get(key);
      if (!now) return;
      now.set(v);
      errors = PP.partAdapter.afterApply(part, [key]).errors;
    });
    if (errors.length) host.status(errors.map((e) => e.message).join(' '), true);
  }

  // ---------------------------------------------------------------- the panel's two tabs (0.16 MW.1386, params-tabs.js)
  const focusTab = (name) => panel.querySelector(`[data-pstab="${name}"]`)?.focus();
  function pickTab(name) {
    ptabs.open = name; PT.saveTabs(ptabs);
    render();
    focusTab(name);
  }
  function moveTab(name, delta) {
    const order = PT.swapped(ptabs.order, name, delta);
    if (!order) return;
    ptabs.order = order; PT.saveTabs(ptabs);
    render();
    focusTab(name);
    host.status(t('parmtabs.first', { tab: order[0] === 'sizes' ? t('msz.title') : t('parmtabs.yours') }));
  }
  /** Every size of the part that holds the search words, in history order. */
  function sizeMatches(part, words) {
    const list = PF.modelSizes(part), flat = [];
    for (const m of list) for (const s of m.sizes) if (PF.matchSize({ ...s, feature: m.feature }, words)) flat.push({ m, s });
    return { list, flat };
  }

  /** The Model sizes tab's list: built only while that tab is open. */
  function sizesBlock({ list, flat }) {
    const { shown, more } = PF.cut(flat, PF.ROWS_MAX);
    const body = [];
    let last = null;
    for (const { m, s } of shown) {
      if (m !== last) {
        last = m;
        const off = m.suppressed || m.rolledBack;
        body.push(el('div', { className: 'pc-msize-feature' + (off ? ' is-off' : ''), dataset: { msizeFeature: m.feature.id } },
          host.selectFeature ? el('button', { type: 'button', className: 'pc-linkbtn', title: t('msz.select', { name: m.feature.name }), onclick: () => host.selectFeature(m.feature.id), dataset: { msizeSelect: m.feature.id } }, m.feature.name) : el('span', {}, m.feature.name),
          m.suppressed ? el('span', { className: 'pc-muted' }, ' ' + t('msz.suppressed')) : null, m.rolledBack ? el('span', { className: 'pc-muted' }, ' ' + t('msz.rolled_back')) : null));
      }
      const lab = el('label', { className: 'pc-msize-label' }, s.label);
      const box = numInput(s.value, (v) => setSize(s.key, v), { min: s.min, max: s.max }, s.key);
      lab.htmlFor = box.id;
      if (!s.link && s.guess) lab.append(' ', guessMark(s.guesses));
      body.push(el('div', { className: 'pc-msize' + (m.suppressed || m.rolledBack ? ' is-off' : ''), dataset: { msize: s.key } }, lab, box));
    }
    return el('div', { className: 'pc-block', dataset: { msizesFull: '' } },
      !list.length ? el('p', { className: 'pc-muted', dataset: { msizeEmpty: '' } }, t('msz.empty'))
        : !flat.length ? el('p', { className: 'pc-muted', dataset: { msizeEmpty: '' } }, t('msz.none'))
        : el('div', { className: 'pc-msizes', dataset: { msizeList: String(flat.length) } }, ...body),
      more ? el('p', { className: 'pc-muted', dataset: { msizeMore: String(more) } }, t('msz.more', { n: more })) : null);
  }

  function groupHead(g, i, count, last) {
    const open = !g.folded, name = g.name;
    const sibs = PG.groupsOf(host.part()).filter((x) => (x.parent || null) === (PG.parentOf(host.part(), name) || null)).map((x) => x.name), si = sibs.indexOf(name);   // 0.16 MW.1119: moves are among siblings
    const inside = PG.groupsOf(host.part()).filter((x) => x.name !== name && !PG.parentError(host.part(), name, x.name));
    const toggle = () => { fold(name, open); render(); panel.querySelector(headSel(name, 'toggle'))?.focus({ preventScroll: true }); };
    const btn = (key, icon, label, act, disabled = false, more = '') => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + more, title: label, 'aria-label': label, disabled, onclick: act, dataset: { [key]: '' } }, icon ? el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }) : '\u00d7');   // i18n-ignore: class names
    let title;
    if (renaming === name) {
      title = el('input', { type: 'text', className: 'pc-input', value: name, maxLength: PG.NAME_MAX, 'aria-label': t('pgroup.name_of', { name }), spellcheck: false, dataset: { groupNameBox: '' } });
      title.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); renameDone(name, title.value); } else if (e.key === 'Escape') { e.preventDefault(); renameDone(name, null); } });
      title.addEventListener('blur', () => { if (title.isConnected) renameDone(name, title.value); });
    } else title = el('button', { type: 'button', className: 'pc-linkbtn pc-pgroup-name', 'aria-expanded': String(open), onclick: toggle, dataset: { groupToggle: '' } }, name, el('span', { className: 'pc-muted' }, ` (${count})`));
    const insideSel = inside.length ? el('select', { className: 'pc-select pc-pgroup-inside', 'aria-label': t('pgroup.inside_of', { name }), title: t('pgroup.inside_of', { name }), dataset: { groupInside: '' } },
      el('option', { value: '', selected: true }, t('pgroup.inside')), ...PG.treeOrder(inside).map((x) => el('option', { value: x.name }, pathText(x.name)))) : null;
    insideSel?.addEventListener('change', () => { if (insideSel.value) putInside(name, insideSel.value); });
    const depth = g.depth || 1;
    // 0.16 MW.1149: the heading's own grip drags the group among its siblings (its own drag type: a parameter cannot be dropped as a group); the buttons stay the keyboard way
    const headGrip = el('span', { className: 'pc-pgrip pc-pgrip-group', draggable: true, title: t('pgroup.drag_group', { name }), dataset: { groupGrip: name } }, el('i', { className: 'bi bi-grip-vertical', 'aria-hidden': 'true' }));
    headGrip.addEventListener('dragstart', (e) => { e.stopPropagation(); dragGroup = name; e.dataTransfer.setData(DRAG_GROUP, name); e.dataTransfer.effectAllowed = 'move'; });
    headGrip.addEventListener('dragend', () => { dragGroup = ''; for (const r of document.querySelectorAll('tr.is-drop-up, tr.is-drop-down')) r.classList.remove('is-drop-up', 'is-drop-down'); });
    return el('tr', { className: 'pc-pgroup', dataset: { groupHead: name, dropGroup: name, open: open ? '1' : '0', ...(depth > 1 ? { depth: String(depth) } : {}) } }, el('td', { colSpan: 6 }, el('div', { className: 'pc-pgroup-box', style: depth > 1 ? `padding-inline-start:${(depth - 1) * 1.1}rem` : '', ...(depth > 1 ? { title: t('pgroup.level', { n: depth }) } : {}) }, headGrip, title,
      el('span', { className: 'pc-pgroup-acts' },
        btn('groupAddParam', 'bi-plus-lg', t('pgroup.add_param', { name }), () => addParamTo(name)),   // 0.16 MW.1033
        ...(insideSel ? [insideSel] : []),
        ...(PG.parentOf(host.part(), name) ? [btn('groupOut', 'bi-box-arrow-up-left', t('pgroup.out_of', { name }), () => putInside(name, null))] : []),
        btn('groupUp', 'bi-arrow-up', t('pgroup.up', { name }), () => groupStep(t('pgroup.undo.move'), (p) => PG.moveGroup(p, name, -1), headSel(name, 'up')), si <= 0),
        btn('groupDown', 'bi-arrow-down', t('pgroup.down', { name }), () => groupStep(t('pgroup.undo.move'), (p) => PG.moveGroup(p, name, 1), headSel(name, 'down')), si < 0 || si >= sibs.length - 1),
        btn('groupRename', 'bi-pencil', t('pgroup.rename', { name }), () => { renaming = name; render(); panel.querySelector('[data-group-name-box]')?.select(); }),
        btn('groupDelete', '', t('pgroup.delete', { name }), () => deleteGroup(name), false, ' btn-danger is-danger'),
        el('button', { type: 'button', className: 'pc-linkbtn pc-pgroup-caret', tabIndex: -1, 'aria-hidden': 'true', onclick: toggle, dataset: { groupCaret: '' } }, el('i', { className: 'bi ' + (open ? 'bi-chevron-down' : 'bi-chevron-right') }))))));
  }
  /** The drag grip and the "Group" list at the end of a parameter's "Used by" line. */
  function mover(name, group, grouped = true) {
    const sel = el('select', { className: 'pc-select', 'aria-label': t('pgroup.select', { name }), title: t('pgroup.select', { name }), dataset: { groupOf: name } },
      el('option', { value: '', selected: !group }, t('pgroup.none')), ...PG.treeOrder(PG.groupsOf(host.part())).map((g) => el('option', { value: g.name, selected: g.name === group }, pathText(g.name))));   // 0.16 MW.1119: by path
    sel.addEventListener('change', () => moveToGroup(name, sel.value));
    const grip = el('span', { className: 'pc-pgrip', draggable: true, tabIndex: 0, role: 'button', title: t('pgroup.order', { name }), 'aria-label': t('pgroup.order', { name }), dataset: { grip: name } }, el('i', { className: 'bi bi-grip-vertical', 'aria-hidden': 'true' }));
    grip.addEventListener('dragstart', (e) => { e.stopPropagation(); e.dataTransfer.setData(DRAG, name); e.dataTransfer.effectAllowed = 'move'; });
    // 0.17 ORS4.38: Alt with the up or down arrow moves the row among the rows shown with it (same group, favorite or not)
    grip.addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault(); e.stopPropagation();
      const vars = host.part().params.vars, me = vars.find((v) => v.name === name), up = e.key === 'ArrowUp';
      const peers = vars.filter((v) => (v.group || '') === (me.group || '') && !!v.fav === !!me.fav);
      const other = peers[peers.indexOf(me) + (up ? -1 : 1)];
      if (other) reorder(name, other.name);
    });
    return el('span', { className: 'pc-pmove' }, grip, grouped ? sel : null);
  }
  const DRAG = 'text/x-pc-param';   // i18n-ignore: the drag data's type
  const DRAG_GROUP = 'text/x-pc-group';   // i18n-ignore: the drag data's type of a group heading (0.16 MW.1149)
  /** Group headings: a heading may be dropped on another heading of the same level; the group lands where that one is (one undo step). */
  function takeGroupDrops(body) {
    const at = (e) => (e.dataTransfer?.types.includes(DRAG_GROUP) ? e.target.closest('tr[data-group-head]') : null);
    const clear = () => { for (const r of body.querySelectorAll('tr.is-drop-up, tr.is-drop-down')) r.classList.remove('is-drop-up', 'is-drop-down'); };
    const plan = (e, row) => {   // → delta among the siblings, or null
      const src = e.dataTransfer.getData(DRAG_GROUP) || dragGroup, part = host.part(), to = row.dataset.groupHead;
      if (!src || src === to) return null;
      const up = PG.parentOf(part, src) || null;
      const sibs = PG.groupsOf(part).filter((x) => (PG.parentOf(part, x.name) || null) === up).map((x) => x.name);
      const a = sibs.indexOf(src), b = sibs.indexOf(to);
      return a < 0 || b < 0 ? null : { src, delta: b - a };
    };
    body.addEventListener('dragend', () => { dragGroup = ''; clear(); });
    body.addEventListener('dragover', (e) => {
      const row = at(e);
      clear();
      if (!row) return;
      const pl = plan(e, row);
      if (!pl) return;
      e.preventDefault(); e.stopPropagation();
      row.classList.add(pl.delta < 0 ? 'is-drop-up' : 'is-drop-down');
    });
    body.addEventListener('dragleave', (e) => { if (!body.contains(e.relatedTarget)) clear(); });
    body.addEventListener('drop', (e) => {
      const row = at(e);
      clear();
      if (!row) return;
      const pl = plan(e, row);
      if (!pl) return;
      e.preventDefault(); e.stopPropagation();
      dragGroup = '';
      groupStep(t('pgroup.undo.move'), (p) => PG.moveGroup(p, pl.src, pl.delta), headSel(pl.src, 'up'));
    });
  }
  let dragGroup = '';
  function reorder(name, target) {
    groupStep(t('pgroup.undo.order'), (p) => PG.moveVar(p, name, target), `[data-grip="${CSS.escape(name)}"]`);
    host.status(t('pgroup.ordered', { name }));
  }
  /** A parameter may be dropped on a group head or on any row of a block; on a row of its own block it takes that place. */
  function takeDrops(body) {
    const at = (e) => (e.dataTransfer?.types.includes(DRAG) ? e.target.closest('tr[data-drop-group]') : null);
    const mark = (row) => { for (const r of body.querySelectorAll('tr.is-drop')) r.classList.remove('is-drop'); row?.classList.add('is-drop'); };
    body.addEventListener('dragover', (e) => { const row = at(e); mark(row); if (row) { e.preventDefault(); e.stopPropagation(); } });
    body.addEventListener('dragleave', (e) => { if (!body.contains(e.relatedTarget)) mark(null); });
    body.addEventListener('drop', (e) => { const row = at(e); mark(null); if (!row) return; e.preventDefault(); e.stopPropagation(); const from = e.dataTransfer.getData(DRAG), v = host.part().params && PR.varByName(host.part().params, from);
      if (v && row.dataset.paramRow && row.dataset.paramRow !== from && (v.group || '') === row.dataset.dropGroup) reorder(from, row.dataset.paramRow);
      else moveToGroup(from, row.dataset.dropGroup); });
  }
  // ---------------------------------------------------------------- a family of sizes by a factor (0.14 MW.378, config-scale.js)
  const scalePick = new Set();   // the parameters ticked in the mark column (this window, not saved)
  const marksNow = () => CS.markOf(host.part().params, PP.partAdapter.targets(host.part()));
  /** Scales (true) or Keeps (false) for several parameters in one undo step; a parameter that cannot be switched is left as it is. */
  function setMarks(names, scales) {
    const marks = marksNow(), list = names.filter((n) => marks.get(n) && !marks.get(n).locked);
    if (!list.length) { host.status(t('mw378.none_switchable'), true); return; }
    const r = edit(t('mw378.undo.mark'), (p) => { for (const n of list) PR.setVar(p, n, PR.varByName(p, n).expr, { scale: scales ? true : false }); return { ok: true }; });
    if (r.ok === false) { host.status(r.error, true); render(); return; }
    host.status(t(scales ? 'mw378.marked_scales' : 'mw378.marked_keeps', { n: list.length, names: list.join(', ') }));
  }
  // 0.16 MW.1123: rows that came in are built off to the side, one after the other, after the window has been drawn. Nothing is written to the file.
  // MW.1760: each row's last build of this visit is kept with a print of what it built (config-row-print.js). A row whose print has
  // changed since, or that was never built, is marked "not tried". Prints are made off the click, a few at a time, never for a row without a build.
  const printCache = new Map();   // row as text -> print, for the part print below
  let printsFor = null, printTimer = 0;
  function printsOf(part) {
    const sig = RP.partPrint(part);
    if (printsFor?.part !== part || printsFor.sig !== sig) { printsFor = { part, sig }; printCache.clear(); }
    return printCache;
  }
  const rowKey = (row) => JSON.stringify(row);
  function printNow(part, row) {
    const cache = printsOf(part), key = rowKey(row);
    let p = cache.get(key);
    if (p === undefined) { p = RP.rowPrint(part, row); cache.set(key, p); }
    return p;
  }
  /** 'untried' | 'fail' | 'ok' | 'pending' (the print is being made); the failure's result with 'fail'. */
  function triedState(part, row, cache, wanted) {
    const rec = RP.triedOf(part, row.name);
    if (!rec) return { state: 'untried' };
    const p = cache.get(rowKey(row));
    if (p === undefined) { wanted.push(row); return { state: 'pending' }; }
    if (p !== rec.print) return { state: 'untried' };
    return rec.res.ok ? { state: 'ok' } : { state: 'fail', res: rec.res };
  }
  function printLater(part, rows) {
    clearTimeout(printTimer);
    if (!rows.length) return;
    printTimer = setTimeout(() => {
      if (host.part() !== part) return;
      const end = performance.now() + 30;
      let i = 0;
      try { do { printNow(part, rows[i++]); } while (i < rows.length && performance.now() < end); } catch { return; }
      if (i < rows.length) printLater(part, rows.slice(i)); else render();
    }, 0);
  }
  /** Keep a build of `row` as it is in the part now (Save, Update, Apply read the open part's own build). */
  function noteOpenBuild(part, name, problem) {
    const row = (part.configs?.rows || []).find((r) => r.name === name);
    if (!row) return;
    RP.noteTried(part, row, problem ? { ok: false, ...problem } : { ok: true, feature: '', message: '' });
    render();
  }
  const BUILD_FIRST = 40;
  let buildRun = 0;
  const buildWhy = (r) => (r.feature ? t('cbuild.why', { feature: r.feature, why: r.message }) : r.message);
  function tryRows(names) {
    if (!host.buildPart) return;
    const part = host.part(), mine = ++buildRun;   // a newer request replaces this one
    const rows = names.map((n) => (cfgOf()?.rows || []).find((r) => r.name === n)).filter(Boolean);
    const some = rows.slice(0, BUILD_FIRST);
    if (!some.length) return;
    setTimeout(async () => {
      const found = [];
      try {
        for (const row of some) {
          if (mine !== buildRun || host.part() !== part) return;
          const cur = (cfgOf()?.rows || []).find((r) => r.name === row.name) || row;
          const print = printNow(part, cur), rec = RP.triedOf(part, cur.name);
          let res = rec?.print === print ? rec.res : null;
          if (!res) { res = await CB.rowBuilds(part, cur, { build: host.buildPart }); if (mine !== buildRun || host.part() !== part) return; RP.noteTried(part, cur, res, print); }
          if (!res.ok) found.push({ name: cur.name, why: buildWhy(res) });
        }
      } catch { return; }
      render();
      const lines = [];
      if (found.length) lines.push(t(found.length === 1 ? 'cbuild.status.one' : 'cbuild.status.many', { bad: found.length, n: some.length, list: found.map((x) => x.name + ': ' + x.why).join('; ') }));
      if (rows.length > some.length) lines.push(t('cbuild.status.limit', { n: some.length }));
      if (lines.length) host.status(lines.join(' '), found.length > 0);
    }, 0);
  }
  function addScaledSizes(sizes, base) {
    const good = sizes.filter((s) => !s.refused), bad = sizes.filter((s) => s.refused);
    const said = bad.length ? ' ' + t('mw378.not_added', { list: bad.map((s) => t('mw378.refused', { name: s.name, why: s.refused })).join(' ') }) : '';
    if (!good.length) { host.status(t('mw378.none_added') + said, true); return; }
    const r = edit(t('mw378.undo.add', { n: good.length }), () => { let cfg = cfgOf(); for (const s of good) cfg = CF.saveRow(cfg, base.off && base.off.length ? { name: s.name, values: s.values, off: base.off } : { name: s.name, values: s.values }); return { ok: true, configs: cfg }; });
    if (r.ok === false) { host.status(r.error, true); return; }
    host.status(t('mw378.added', { n: good.length, names: good.map((s) => s.name).join(', ') }) + said, bad.length > 0);
    tryRows(good.map((s) => s.name));
  }
  function scaledOpen() {
    openScaledSize({ part: () => host.part(), marks: marksNow, ask: (o) => host.ask(o), status: (m, bad) => host.status(m, bad), fmt,
      readValue: (name, text) => { const rd = PU.read(text, 'length'); return rd?.ok ? rd.value : literal(text); }, add: addScaledSizes });
  }

  async function deleteVar(name) {
    const part = host.part();
    const u = PR.usesOf(part.params, name);
    const conditions = (paramUses(part).get(name)?.when || []).map((x) => t('when.use', { name: x.label }));   // 0.14 MW.227
    conditions.push(...(paramUses(part).get(name)?.values || []).map((x) => t('patternvals.use', { name: x.label })));   // 0.15 MW.783
    if ((u.vars.length || u.links.length || conditions.length) && !part.params.shared?.vars.some((v) => v.name === name)) {
      const tg = PP.partAdapter.targets(part);
      const users = [...u.vars, ...u.links.map((k) => tg.get(k)?.label || k), ...conditions];
      const val = PR.evaluateVars(part.params).values.get(name);
      const ch = await host.ask({ title: t('ui.params.delete.title', { name }), text: t('ui.params.delete.text', { name, users: users.join(', '), value: fmt(val), n: users.length }), buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['inline', t('ui.params.delete.inline'), 'pc-btn btn-line btn-danger btn-xs-cc is-danger']] });
      if (ch !== 'inline') return;
      const r = edit(t('ui.params.undo.delete'), (p) => { const done = PR.removeVar(p, name, { inline: true }); return done.ok ? { ...done, inlined: { name, value: `(${formatNumber(val)})` } } : done; });
      if (r.ok === false) host.status(r.error, true); else host.status(t('ui.params.delete.done_inline', { name, users: users.join(', ') }));
      return;
    }
    const r = edit(t('ui.params.undo.delete'), (p) => PR.removeVar(p, name));
    if (r.ok === false) host.status(r.error, true); else host.status(t('ui.params.delete.done', { name }));
  }
  // ---------------------------------------------------------------- unused parameters (0.16 MW.1245, params-unused.js)
  async function deleteUnused() {
    const part = host.part();
    const uses = paramUses(part), sure = UU.unusedNames(part, uses), maybe = UU.optionalNames(part, uses);
    if (!sure.length) return;
    const picked = new Set();
    const chosen = () => [...sure, ...maybe.map((x) => x.name).filter((n) => picked.has(n))];
    const then = el('p', { dataset: { unusedThen: '' }, role: 'status' });
    const sayThen = () => { const names = UU.onlyUsedByUnused(part, chosen(), uses); then.hidden = !names.length; then.textContent = names.length ? t('punused.then', { names: names.join(', '), n: names.length }) : ''; };
    sayThen();
    const body = el('div', { dataset: { unusedAsk: '' } },
      el('p', {}, t('punused.ask', { n: sure.length })),
      el('ul', { dataset: { unusedNames: '' } }, ...sure.map((n) => el('li', {}, n))),
      then,
      ...(maybe.length ? [el('fieldset', { dataset: { unusedMaybe: '' } }, el('legend', {}, t('punused.maybe')),
        ...maybe.map((x) => el('label', { className: 'pc-guess-only' }, el('input', { type: 'checkbox', dataset: { unusedPick: x.name }, onchange: (e) => { if (e.target.checked) picked.add(x.name); else picked.delete(x.name); sayThen(); } }), ' ', t('punused.why.' + x.why, { name: x.name }))))] : []));
    const ch = await host.ask({ title: t('punused.title'), body, buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['yes', t('punused.yes'), 'pc-btn btn-line btn-danger btn-xs-cc is-danger']] });
    if (ch !== 'yes' || host.part() !== part) return;
    const names = chosen();
    // the same removal as ×, with nothing written into any expression (nothing uses them)
    const r = edit(t('punused.undo', { n: names.length }), (p) => {
      for (const n of names) { const done = PR.removeVar(p, n); if (!done.ok) return done; }
      return { ok: true };
    });
    if (r.ok === false) { host.status(r.error, true); return; }
    unusedOnly = null;
    render();
    host.status(t('punused.done', { n: names.length, names: names.join(', ') }));
    (panel.querySelector('[data-unused-line]') || panel.querySelector('[data-new-name]'))?.focus({ preventScroll: true });
  }
  function addVar(nameIn, exprIn, kindIn = null, choicesIn = null) {
    const name = nameIn.value.trim(), kind = kindIn?.value || 'number';
    const first = kind === 'choice' ? String(choicesIn?.value || '').split(/\r?\n/).map((x) => x.trim()).find(Boolean) ?? '' : '';
    const expr = kind === 'number' ? exprIn.value.trim() || '0' : kind === 'choice' ? first : exprIn.value;
    if (!name) { host.status(t('ui.params.need_name')); nameIn.focus(); return; }
    const r = edit(t('ui.params.undo.add'), (p) => (kind === 'number' ? PR.setVar(p, name, expr) : PR.setTextVar(p, name, { kind, text: expr, choices: kind === 'choice' ? String(choicesIn?.value || '').split(/\r?\n/) : undefined })));
    if (r.ok === false) { host.status(r.error, true); return; }
    if (kind === 'number') host.status(t('ui.params.added', { name, expr }));
    else {   // a word or a choice drives no number: say where it goes (the font only when every entry is a font of the app)
      const v = PR.varByName(host.part().params, name), fonts = !PR.textLinkProblem({ kind: 'font', allowed: FAMILIES, label: '' }, v);
      host.status(t(fonts ? 'param.added_fonts' : 'param.added_words', { name, value: v.text.slice(0, 60), words: t('param.link.words'), font: t('param.link.font') }));
    }
    setTimeout(() => panel.querySelector('[data-new-name]')?.focus(), 0);
  }

  // ---------------------------------------------------------------- words and choices (0.16 MW.1149)
  /** Fonts the new text needs are loaded first (a text is laid out at once inside one undo step). `change`: Map(name → new value). */
  async function warmTexts(change) {
    const part = host.part();
    if (!part.params?.wlinks?.length) return;
    const tt = PP.partAdapter.textTargets(part);
    for (const l of part.params.wlinks) {
      if (!change.has(l.name)) continue;
      const tg = tt.get(l.target), rec = tg?.rec;
      if (!rec) continue;
      const fields = tg.kind === 'font' ? { font: String(change.get(l.name)).toLowerCase(), bold: !!rec.bold, italic: !!rec.italic } : { font: rec.font, family: rec.family || '', file: rec.file || '', fileName: rec.fileName || '', bold: !!rec.bold, italic: !!rec.italic };
      try { await TF.resolveText(fields); } catch { /* the bake reports it as an error on that link */ }
    }
  }
  /** After a commit: letters that could not be made at once (a computer font) are made, then the part is built again. */
  async function settleText() {
    const part = host.part();
    if (!staleTexts(part).length) return;
    try { await bakeStale(part, TF); host.rebuild(); } catch (e) { host.status(e.message, true); }
  }
  async function setTextFrom(name, value) {
    await warmTexts(new Map([[name, value]]));
    const r = edit(t('param.undo.text', { name }), (p) => PR.setTextValue(p, name, value));
    if (r.ok === false) { host.status(r.error, true); render(); return false; }
    host.status(t('param.text_set', { name, value: String(value).slice(0, 60) }));
    await settleText();
    return true;
  }
  /** Kind of a parameter: number, word or choice (only while nothing depends on it). */
  function setKind(name, kind) {
    const part = host.part(), v = part.params && PR.varByName(part.params, name);
    if (!v || (v.kind || 'number') === kind) return;
    const shown = v.kind ? v.text : fmt(PR.evaluateVars(part.params).values.get(name));
    const r = edit(t('param.undo.kind', { name }), (p) => (kind === 'number' ? PR.setNumberKind(p, name, '0') : PR.setTextVar(p, name, { kind, text: shown ?? '', choices: kind === 'choice' ? [shown || name] : undefined })));
    if (r.ok === false) { host.status(r.error, true); render(); return; }
    host.status(t('param.kind_set', { name, kind: t('param.kind.' + kind) }));
  }
  function setChoices(name, raw) {
    const part = host.part(), v = part.params && PR.varByName(part.params, name);
    if (!v) return;
    const list = String(raw).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const keep = list.includes(v.text) ? v.text : list[0] ?? '';
    const r = edit(t('param.undo.choices', { name }), (p) => PR.setTextVar(p, name, { kind: 'choice', text: keep, choices: list }));
    if (r.ok === false) { host.status(r.error, true); render(); return; }
    host.status(t('param.choices_set', { name, n: list.length }));
    settleText();
  }
  /** The link control of a sketch text's words or font (sketch panel): a picker of the words and choices, or the mark of the link. */
  function textLink(featureId, recId, field) {
    const part = host.part(), key = `${featureId}.${recId}.${field}`;
    const tg = PP.partAdapter.textTargets(part).get(key);
    if (!tg) return null;
    const link = PR.textLinkFor(part.params || PR.emptyParams(), key);
    if (link) {
      const fx = el('button', { type: 'button', className: 'pc-fx btn-icon-cc', title: t('param.link.title', { name: link.name }), 'aria-label': t('param.link.unlink', { label: tg.label, name: link.name }), dataset: { textUnlink: key }, onclick: () => unlinkText(key) }, 'ƒ');
      return el('span', { className: 'pc-textlink', dataset: { textLinked: key, linked: '1', name: link.name } }, fx, ' ', el('span', { className: 'pc-muted' }, link.name));
    }
    const pool = (part.params ? PR.allVars(part.params) : []).filter((v) => PR.isText(v) && (field !== 'font' || v.kind === 'choice'));
    if (!pool.length) return null;
    const sel = el('select', { className: 'pc-select', 'aria-label': t('param.link.pick', { label: tg.label }), title: t('param.link.pick', { label: tg.label }), dataset: { textLinkPick: key } },
      el('option', { value: '', selected: true }, t('param.link.none')), ...pool.map((v) => el('option', { value: v.name }, v.name)));
    sel.addEventListener('change', () => { if (sel.value) linkText(key, sel.value).then(() => { if (sel.isConnected) sel.value = ''; }); });
    return el('span', { className: 'pc-textlink', dataset: { textLinkFor: key } }, sel);
  }
  async function linkText(key, name) {
    const part = host.part(), tg = PP.partAdapter.textTargets(part).get(key), v = part.params && PR.varByName(part.params, name);
    if (!tg || !v) return;
    const bad = PR.textLinkProblem(tg, v);
    if (bad) { host.status(bad, true); render(); return; }
    if (tg.kind === 'font' && (tg.rec.family || tg.rec.file)) {   // a font from the computer or a file gives way only on a yes
      const ch = await host.ask({ title: t('param.link.family_title'), text: t('param.link.family_text', { name: tg.rec.family || tg.rec.fileName || tg.rec.file }), buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['yes', t('param.link.family_yes'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'yes') { render(); return; }
    }
    await warmTexts(new Map([[name, v.text]]));
    const r = edit(t('param.undo.link_text'), (p, pt) => PR.setTextLink(p, PP.partAdapter, pt, key, name));
    if (r.ok === false) { host.status(r.error, true); render(); return; }
    host.status(t('param.linked_text', { label: tg.label, name }));
    await settleText();
  }
  function unlinkText(key) {
    const r = edit(t('param.undo.unlink_text'), (p) => ({ ok: PR.removeTextLink(p, key) }));
    if (r.ok === false) { render(); return; }
    host.status(t('param.unlinked_text'));
  }

  // ---------------------------------------------------------------- sliders (0.14 MW.177)
  const SLOW_MS = 500, EVERY_MS = 250;

  /** The part's nozzle width: one undo step; the values on nozzle stops move to their nearest one, and the status line says so. */
  function setNozzle(mm) {
    if (!(Number.isFinite(mm) && mm >= PR.NOZZLE.min && mm <= PR.NOZZLE.max)) return { ok: false, error: t('slider.nozzle.range', { min: PR.NOZZLE.min, max: PR.NOZZLE.max }) };
    if (mm === PR.nozzleOf(host.part())) return { ok: true, moved: [] };
    let moved = [];
    const r = edit(t('slider.undo.nozzle'), (p) => { moved = PR.snapToNozzle(p, { nozzle: mm }); return { ok: true, nozzle: mm }; });
    if (r.ok === false) return r;
    const said = moved.length ? t('slider.nozzle.moved', { mm: fmt(mm), n: moved.length, list: moved.map((m) => t('slider.nozzle.move', { name: m.name, from: fmt(m.from), to: fmt(m.to) })).join(', ') }) : t('slider.nozzle.set', { mm: fmt(mm) });
    host.status(said, moved.length > 0);
    return { ok: true, moved, said };
  }
  function nozzleBox() {
    const i = el('input', { type: 'number', className: 'pc-input pc-pnozzle', min: String(PR.NOZZLE.min), max: String(PR.NOZZLE.max), step: '0.1', value: String(PR.nozzleOf(host.part())), title: t('slider.nozzle.title'), dataset: { nozzle: '' } });
    i.addEventListener('change', () => { const r = setNozzle(Number(i.value)); if (r.ok === false) { host.status(r.error, true); i.value = String(PR.nozzleOf(host.part())); } });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } e.stopPropagation(); });
    return el('label', { className: 'pc-pnozzle-label' }, t('slider.nozzle'), ' ', i);
  }

  /** Put the live part back as it was when the drag began (the preview is not an undo step). */
  function restore(d) {
    const part = host.part();
    if (part !== d.part) return;
    const v = PR.varByName(part.params, d.name);
    if (v) v.expr = d.expr;
    PP.applyPartParams(part);
    part.features.forEach((f, i) => { const was = d.features.get(f.id); if (was && JSON.stringify(was) !== JSON.stringify(f)) part.features[i] = was; });
  }
  /** While the slider moves: the value is written into the part and built, no more than a few times a second. */
  function preview(name, x, slowNote) {
    const part = host.part();
    if (!drag) {
      const v = PR.varByName(part.params, name);
      drag = { name, part, expr: v.expr, features: new Map(part.features.filter((f) => f.type !== 'import').map((f) => [f.id, structuredClone(f)])), value: x, last: 0, busy: false, slow: (host.buildMs?.() || 0) > SLOW_MS, timer: 0 };
    }
    const d = drag;
    d.value = x;
    if (d.slow) { slowNote.hidden = false; return; }
    if (d.busy || host.mode() !== 'model' || !host.rebuild) return;
    d.busy = true;
    d.timer = setTimeout(async () => {
      if (drag !== d || host.part() !== d.part) return;
      const at = d.value, t0 = d.last = performance.now();
      PR.varByName(part.params, name).expr = formatNumber(at);
      PP.applyPartParams(part);
      host.rebuild();
      await host.built?.();
      if (drag !== d) return;
      d.busy = false;
      if (performance.now() - t0 > SLOW_MS) { d.slow = true; slowNote.hidden = false; } else if (d.value !== at) preview(name, d.value, slowNote);
    }, Math.max(0, EVERY_MS - (performance.now() - d.last)));
  }
  /** The slider was let go (or moved by a key): the preview is taken back and the value set as the value box sets it. */
  function release(name, x, { cancel = false } = {}) {
    const d = drag;
    drag = null;
    if (d) { clearTimeout(d.timer); restore(d); }
    const part = host.part();
    const v = part.params && PR.varByName(part.params, name);
    if (!v) return;
    let done = false;
    if (!cancel && literal(v.expr) !== x) {
      const r = edit(t('ui.params.undo.change', { name }), (p) => PR.driveVar(p, name, x));
      if (r.ok === false) host.status(r.error, true); else done = true;
    }
    if (!done) { host.rebuild?.(); render(); }
    panel.querySelector(`[data-slider="${CSS.escape(name)}"]`)?.focus({ preventScroll: true });
  }

  /** The row under a driving parameter that has a slider: the range, its marks, and what to know about them. */
  function sliderRow(v, valueBox) {
    const part = host.part();
    const s = PR.cleanSlider(PR.varByName(part.params, v.name).slider);
    const stops = PR.sliderStops(PR.varByName(part.params, v.name), part);
    const nozzle = s.stops === 'nozzle' ? PR.nozzleOf(part) : null;
    const box = el('div', { className: 'pc-pslider-box' });
    if (!stops.length) box.append(el('p', { className: 'pc-muted', dataset: { sliderNone: v.name } }, t('slider.none', { mm: fmt(nozzle) })));
    else {
      const at = PR.nearestStop(stops, v.value), off = !PR.onStop(stops, v.value);
      const lines = (x) => t('slider.lines', { n: Math.round(x / nozzle) });
      const words = (x) => (nozzle ? t('slider.value_lines', { value: fmt(x), n: Math.round(x / nozzle) }) : fmt(x));
      const range = el('input', { type: 'range', className: 'pc-prange' + (off ? ' is-off' : ''), min: '0', max: String(stops.length - 1), step: '1', value: String(at), 'aria-label': t('slider.of', { name: v.name }), 'aria-valuetext': off ? t('slider.between', { value: fmt(v.value) }) : words(v.value), dataset: { slider: v.name, sliderOff: off ? '1' : '' } });
      const slow = el('p', { className: 'pc-muted', hidden: true, dataset: { sliderSlow: v.name } }, t('slider.slow'));
      range.addEventListener('input', () => {
        const x = stops[Number(range.value)];
        range.classList.remove('is-off'); range.setAttribute('aria-valuetext', words(x)); valueBox.value = fmt(x);
        preview(v.name, x, slow);
      });
      range.addEventListener('change', () => release(v.name, stops[Number(range.value)]));
      // dragged away and back, or interrupted: no change event comes, so letting go ends the drag too
      const end = () => setTimeout(() => { if (drag?.name === v.name && range.isConnected) release(v.name, stops[Number(range.value)]); }, 0);
      for (const type of ['pointerup', 'pointercancel', 'blur']) range.addEventListener(type, end);
      range.addEventListener('keydown', (e) => {
        // no Undo or Save in the middle of a drag: the part holds the preview then
        if (drag && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
        e.stopPropagation();   // [ ] End and the view keys are not for a focused slider
        if (e.key === 'Escape') { e.preventDefault(); release(v.name, v.value, { cancel: true }); return; }
        const rtl = range.ownerDocument.defaultView.getComputedStyle(range).direction === 'rtl';
        const way = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
        if (!way) return;
        e.preventDefault();
        // one stop; from a typed value between stops, the next one that way
        const x = way > 0 ? stops.find((q) => q > v.value + 1e-9) : [...stops].reverse().find((q) => q < v.value - 1e-9);
        if (x !== undefined) release(v.name, x);
      });
      box.append(range);
      const every = Math.max(1, Math.ceil(stops.length / 9)), list = Array.isArray(s.stops);
      const marks = stops.length <= 101 ? stops.map((x, i) => {
        const named = nozzle || list ? i % every === 0 : i === 0 || i === stops.length - 1;
        return el('span', { className: 'pc-pmark' + (named ? ' is-named' : ''), style: `--at:${stops.length > 1 ? i / (stops.length - 1) : 0}`, dataset: { mark: String(x) } }, named ? (nozzle ? lines(x) : fmt(x)) : '');
      }) : [el('span', { className: 'pc-pmark is-named', style: '--at:0' }, fmt(stops[0])), el('span', { className: 'pc-pmark is-named', style: '--at:1' }, fmt(stops[stops.length - 1]))];
      box.append(el('div', { className: 'pc-pmarks', 'aria-hidden': 'true', dataset: { sliderMarks: v.name } }, ...marks));
      if (off) box.append(el('p', { className: 'pc-muted', dataset: { sliderBetween: v.name } }, t('slider.between', { value: fmt(v.value) })));
      box.append(slow);
    }
    if (nozzle) box.append(nozzleBox());
    return el('tr', { className: 'pc-pslider', dataset: { sliderRow: v.name } }, el('td', { colSpan: 6 }, box));
  }

  /** The settings the form opens with: the slider's own, else a range around the value. */
  function formFor(v) {
    const s = PR.cleanSlider(PR.varByName(host.part().params, v.name).slider);
    const x = Number.isFinite(v.value) ? v.value : 0;
    const [min, max] = s ? [s.min, s.max] : x > 0 ? [x / 2, x * 2] : [x - 10, x + 10];
    return { kind: s?.stops === 'nozzle' ? 'nozzle' : Array.isArray(s?.stops) ? 'list' : 'step', min: fmt(min), max: fmt(max), step: fmt(s?.step ?? PR.plainStep(min, max)), list: Array.isArray(s?.stops) ? s.stops.map(fmt).join(' ') : '' };
  }
  function saveSlider(name) {
    const f = sliderForm.get(name);
    const read = (text) => literal(String(text).trim());
    const raw = { min: read(f.min), max: read(f.max) };
    if (raw.min === null || raw.max === null || !(raw.min < raw.max)) { host.status(t('slider.err.range'), true); return; }
    if (f.kind === 'nozzle') raw.stops = 'nozzle';
    else if (f.kind === 'list') {
      raw.stops = commaRows(f.list).split(/[\s;,]+/).filter(Boolean).map(read);
      if (!raw.stops.length || raw.stops.length > PR.LIMITS.stops || raw.stops.some((x) => x === null || x < raw.min || x > raw.max)) { host.status(t('slider.err.list', { n: PR.LIMITS.stops }), true); return; }
    } else raw.step = read(f.step);
    const s = PR.cleanSlider(raw);
    if (!s) { host.status(t('slider.err.step', { n: PR.LIMITS.positions }), true); return; }
    sliderForm.delete(name);
    setVarFrom(name, { slider: s });
    render();   // an unchanged slider makes no edit: the form still closes
  }
  function sliderFormRow(v) {
    const f = sliderForm.get(v.name);
    const box = (key, label) => {
      const i = el('input', { type: 'text', className: 'pc-input', value: f[key], inputMode: key === 'list' ? 'text' : 'decimal', spellcheck: false, 'aria-label': t('slider.field', { what: label, name: v.name }), dataset: { sliderField: key } });
      i.addEventListener('input', () => { f[key] = i.value; });
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveSlider(v.name); } else if (e.key === 'Escape') { e.preventDefault(); sliderForm.delete(v.name); render(); } e.stopPropagation(); });
      return el('label', { className: 'pc-psform-field' + (key === 'list' ? ' is-wide' : '') }, el('span', { className: 'pc-muted' }, label), i);
    };
    const kind = el('select', { className: 'pc-select', 'aria-label': t('slider.field', { what: t('slider.kind'), name: v.name }), dataset: { sliderField: 'kind' } },
      ...['step', 'list', 'nozzle'].map((k) => el('option', { value: k, selected: k === f.kind }, t('slider.kind.' + k))));
    kind.addEventListener('change', () => { f.kind = kind.value; render(); });
    const has = !!PR.varByName(host.part().params, v.name).slider;
    return el('tr', { className: 'pc-pslider', dataset: { sliderForm: v.name } }, el('td', { colSpan: 6 }, el('div', { className: 'pc-psform' },
      box('min', t('slider.min')), box('max', t('slider.max')),
      el('label', { className: 'pc-psform-field' }, el('span', { className: 'pc-muted' }, t('slider.kind')), kind),
      f.kind === 'step' ? box('step', t('slider.step')) : f.kind === 'list' ? box('list', says(t('slider.list'))) : nozzleBox(),
      el('span', { className: 'pc-actions' },
        el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', onclick: () => saveSlider(v.name), dataset: { sliderSave: v.name } }, t('slider.save')),
        has ? el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', onclick: () => { sliderForm.delete(v.name); setVarFrom(v.name, { slider: null }); }, dataset: { sliderRemove: v.name } }, t('slider.remove')) : null,
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => { sliderForm.delete(v.name); render(); } }, t('ui.params.cancel'))))));
  }

  // ---------------------------------------------------------------- configurations (design-table rows saved in the part)
  const cfgOf = () => host.part().configs || null;
  const valuesText = (row) => [...Object.entries(PG.orderedRows({ rows: [row] }, host.part()).rows[0].values).map(([k, v]) => `${k} ${fmt(v)}`), ...Object.entries(row.texts || {}).map(([k, v]) => `${k} ${v}`)].join(', ');   // 0.16 MW.1149: words and choices too
  /** The names of the features a row turns off (0.6 LC.14), in the part's order. */
  const offNames = (row) => { const off = new Set(row.off || []); return host.part().features.filter((f) => off.has(f.id)).map((f) => f.name); };
  const rowText = (row) => { const off = offNames(row); return off.length ? t('configs.values_off', { values: valuesText(row), off: off.join(', ') }) : valuesText(row); };
  // 0.16 MW.1568: a configuration's values one by one, each with what it drives (hover text; written under it when ticked, kept on this computer)
  const SOURCES_KEY = 'partcraft.configSources';
  let showSources = false;
  try { showSources = localStorage.getItem(SOURCES_KEY) === '1'; } catch { /* no storage: off */ }
  const rowValues = (row, sources) => {
    const items = [...Object.entries(PG.orderedRows({ rows: [row] }, host.part()).rows[0].values).map(([k, v]) => [k, fmt(v)]), ...Object.entries(row.texts || {})];
    const nodes = items.map(([k, v]) => {
      const src = sources.get(k);
      return el('span', { className: 'pc-cfgval', title: src ? sourceTitle(src) : '', dataset: { cfgParam: k } }, `${k} ${v}`, showSources && src ? el('small', { className: 'pc-cfgsrc' }, sourceText(src)) : null);
    });
    const list = showSources ? nodes : nodes.flatMap((n, i) => (i ? [', ', n] : [n]));
    const off = offNames(row);
    if (!off.length) return list;
    const [before, after] = t('configs.values_off', { values: '\u0001', off: off.join(', ') }).split('\u0001');
    return [before, ...list, after];
  };
  function importTable(file) {
    const rd = new FileReader();
    rd.onload = () => {
      const part = host.part();
      if (!part.params || !part.params.vars.length) { host.status(t('configs.need_params'), true); return; }
      let rows, sources, scales;
      try {
        const csv = String(rd.result).slice(0, 4 * 1024 * 1024);
        rows = CF.rowsFromTable(csv, part.params);
        sources = CF.tableSources(csv, part.params);
        scales = CF.tableScales(csv, part.params);   // 0.14 MW.378
      } catch (e) { host.status(e.message, true); return; }
      addRows(rows, sources, t('configs.undo.import'), t('configs.imported', { n: rows.length, file: file.name.slice(0, 120) }), scales);
    };
    rd.readAsText(file);
  }
  /** Rows from a design table or a paste, added or updated in one undo step. */
  function addRows(given, sources, label, said, scales = null) {
    const part = host.part();
    // 0.14 MW.145: each row is judged on top of the current values: a `set` rule puts the row right, a refused row comes in marked
    const adjusted = [], breaking = [];
    let rows = given;
    if (part.rules) rows = rows.map((row) => {
      const res = CR.checkRow(part.rules, part.params, part.features, row);
      if (res.breaches.length) breaking.push(t('rules.row.item', { name: row.name, why: whys(res.breaches) }));
      if (res.setBy.length) adjusted.push(t('rules.row.item', { name: row.name, why: res.setBy.map((x) => t('rules.did.set', { name: x.target, value: fmt(x.value), why: CR.messageOf(x.rule) })).join(' ') }));
      return { ...row, values: { ...row.values, ...res.sets } };
    });
    // a design table carries values only: a row it replaces keeps the features it turns off (0.6 LC.14)
    const r = edit(label, (p) => { for (const [n, from] of sources) PR.setVar(p, n, PR.varByName(p, n).expr, { from });
      for (const [n, yes] of scales || []) { const v = PR.varByName(p, n); if (v && PR.isDriving(v)) PR.setVar(p, n, v.expr, { scale: yes }); }   // 0.14 MW.378: the marks come back with the table
      let cfg = cfgOf(); for (const row of rows) cfg = CF.saveRow(cfg, row, { keepOff: true }); return { ok: true, configs: cfg }; });
    if (r.ok === false) host.status(r.error, true);
    else {
      const lines = [said];
      if (adjusted.length) lines.push(t('rules.import.adjusted', { rows: adjusted.join(' ') }));
      if (breaking.length) lines.push(t('rules.import.breach', { rows: breaking.join(' ') }));
      if (adjusted.length || breaking.length) { ruleNote = { text: lines.slice(1).join(' '), bad: breaking.length > 0, sig: null }; render(); }
      host.status(lines.join(' '), adjusted.length + breaking.length > 0);
      tryRows(rows.map((x) => x.name));
    }
  }
  /** 0.14 MW.245: rows copied in a spreadsheet. Names already there are updated after a question; empty cells keep what the row had. */
  async function pasteRows(text) {
    const part = host.part();
    if (!part.params || !part.params.vars.length) { host.status(t('configs.need_params'), true); return; }
    let rows;
    try { rows = CF.rowsFromPaste(text, part.params); } catch (e) { host.status(e.message, true); return; }
    const old = new Map((cfgOf()?.rows || []).map((r) => [r.name.toLowerCase(), r]));
    const same = rows.filter((r) => old.has(r.name.toLowerCase()));
    if (same.length) {
      const ch = await host.ask({ title: t('mw245.paste.update_title'), text: t('mw245.paste.update_text', { n: same.length, names: same.map((r) => old.get(r.name.toLowerCase()).name).join(', ') }), buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['update', t('mw245.paste.update_ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'update' || host.part() !== part) return;
    }
    const merged = rows.map((r) => ({ name: r.name, values: { ...old.get(r.name.toLowerCase())?.values, ...r.values } }));
    addRows(merged, new Map(), t('mw245.paste.undo'), t('mw245.pasted', { added: rows.length - same.length, updated: same.length }));
  }
  /** The Paste button: the clipboard where the browser gives it, else a box to paste into. */
  async function pasteButton() {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { /* refused: ask below */ }
    if (!text.includes('\t')) {
      const area = el('textarea', { className: 'pc-input', rows: 8, 'aria-label': t('mw245.paste.box'), dataset: { pasteBox: '' } });
      const ch = await host.ask({ title: t('mw245.paste.title'), body: el('div', {}, el('p', { className: 'pc-note' }, t('mw245.paste.box')), area), buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['paste', t('mw245.paste'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'paste') return;
      text = area.value;
    }
    await pasteRows(text);
  }
  // 0.14 MW.263: a sweep row put into the part (one undo step, the rules judging it), or kept as configurations
  function applySwept(values, name) {
    const nums = Object.fromEntries(Object.entries(values).filter(([, v]) => typeof v === 'number')), pics = Object.entries(values).filter(([, v]) => typeof v === 'string');   // 0.15 MW.690: a picture parameter's value is a drawing's name
    const choose = (part) => { for (const [n, drawing] of pics) { const q = picByName(part, n), i = q ? q.items.findIndex((x) => x.name === drawing) : -1; if (i >= 0) { q.chosen = i; delete q.follow; } } };
    if (pics.length && !Object.keys(nums).length) {
      const res = host.commit(t('psweep.undo.apply'), () => { const part = host.part(); choose(part); return PP.applyPartParams(part); });
      return res?.errors?.length ? { ok: false, error: problemText(res.errors) } : { ok: true };
    }
    const r = edit(t('psweep.undo.apply'), (p, part) => { CF.applyRow(p, { name, values: nums }); return { ok: true, strict: true, pictures: choose }; });
    if (r.ok === false) return { ok: false, error: r.error };
    return r.applied?.errors?.length ? { ok: false, error: problemText(r.applied.errors) } : { ok: true };
  }
  function saveSwept(list) {
    const names = [];
    const r = edit(t('psweep.undo.save'), (p, part) => {
      let cfg = part.configs || null;
      for (const values of list) {
        const now = { ...part, params: p, configs: cfg };
        const name = configName(now, values);
        cfg = CF.saveRow(cfg, configRow(now, values, name));
        names.push(name);
      }
      return { ok: true, configs: cfg };
    });
    if (r.ok === false) { host.status(r.error, true); return null; }
    return names;
  }
  async function applyRow(row) {
    const off = CF.featuresOff(cfgOf(), row);
    if (row.texts) await warmTexts(new Map(Object.entries(row.texts)));   // 0.16 MW.1149: the fonts of the words it sets
    const r = edit(t('configs.undo.apply', { name: row.name }), (p) => { CF.applyRow(p, row); return { ok: true, configs: { ...cfgOf(), active: row.name }, off, strict: true }; });
    if (r.ok === false) host.status(r.error, true);
    else if (!r.applied?.errors?.length) host.status(t('configs.applied', { name: row.name, values: rowText(row) }));
    await settleText();
    if (r.ok !== false) await noteApplied(row.name);
  }
  /** MW.1760: after Apply, Save or Update the open part is the row: its build says whether the row builds. */
  async function noteApplied(name) {
    const part = host.part();
    if (!host.regen) return;   // without the open build the row stays as it was
    try {
      const problem = await currentBuildProblem(part, name);
      if (host.part() === part) noteOpenBuild(part, name, problem);
    } catch { /* the mark is a help */ }
  }
  // 0.16 MW.1123: does the part build at the sizes it has now? Read from the last build; else the sizes are built off to the side.
  async function currentBuildProblem(part, name) {
    try {
      if (host.regen) {
        await host.built?.();
        if (host.part() !== part) return null;
        const regen = host.regen(), bad = failedFeatures(part, regen);
        if (bad.length) return { feature: bad[0].name, message: bad[0].message };
        if (part.features.some((f) => !f.suppressed) && (!regen?.mesh || !regen.mesh.indices.length)) return { feature: '', message: t('variants.err.no_solid') };
        return null;
      }
      if (host.buildPart) {
        const res = await CB.rowBuilds(part, CF.rowFromCurrent(part.params, name, part.features), { build: host.buildPart });
        return res.ok ? null : { feature: res.feature, message: res.message };
      }
    } catch { /* the check is a help: a build that cannot run does not stop the save */ }
    return null;
  }
  async function saveCurrent(name, label) {
    const part = host.part();
    const clean = CF.cleanName(name);
    if (!clean) { host.status(t('configs.need_name'), true); return false; }
    if (!part.params || !part.params.vars.some((v) => PR.isDriving(v) || PR.isText(v))) { host.status(t('configs.need_params'), true); return false; }   // 0.16 MW.1149: a word or choice is kept by a configuration too
    const bad = await currentBuildProblem(part, clean);
    if (host.part() !== part) return false;
    if (bad) {
      const ch = await host.ask({ title: t('cbuild.ask.title'), text: bad.feature ? t('cbuild.ask.text', { feature: bad.feature, why: bad.message }) : t('cbuild.ask.text_plain', { why: bad.message }),
        buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc', { cbuildCancel: '' }], ['anyway', t('cbuild.ask.anyway'), 'pc-btn btn-plot btn-xs-cc is-primary', { cbuildAnyway: '' }]] });
      if (ch !== 'anyway' || host.part() !== part) return false;
    }
    let row = null;
    // 0.14 MW.145: values a rule refuses are not saved as a configuration
    const r = edit(label || t('configs.undo.save', { name: clean }), () => ({ ok: true, strict: true, after: (trial, features) => {
      row = CF.rowFromCurrent(trial, clean, features);
      return { configs: { ...CF.saveRow(cfgOf(), row), active: row.name } };
    } }));
    if (r.ok === false) { host.status(r.error, true); return false; }
    host.status(t('configs.saved', { name: clean, values: rowText(row) }));
    if (host.regen) await noteApplied(clean);
    else { const saved = (part.configs?.rows || []).find((x) => x.name === clean); if (saved) { RP.noteTried(part, saved, bad ? { ok: false, ...bad } : { ok: true, feature: '', message: '' }); render(); } }
    return true;
  }
  function renameRow(row, to) {
    const part = host.part();
    const r = edit(t('configs.undo.rename', { name: row.name }), () => ({ ok: true, configs: CF.renameRow(cfgOf(), row.name, to) }));
    if (r.ok === false) { host.status(r.error, true); render(); }
    else { RP.renameTried(part, row.name, CF.cleanName(to)); render(); }   // MW.1760: a rename builds the same
  }
  function deleteRow(row) {
    const r = edit(t('configs.undo.delete', { name: row.name }), () => ({ ok: true, configs: CF.deleteRow(cfgOf(), row.name) }));
    if (r.ok === false) host.status(r.error, true); else host.status(t('configs.deleted', { name: row.name }));
  }
  function exportTable() {
    const part = host.part();
    const p = part.params;
    if (!p || !p.vars.length) { host.status(t('configs.nothing')); return; }
    const cfg = cfgOf() || { rows: [CF.rowFromCurrent(p, t('configs.current'))] };
    host.download(CF.configsCsv(PG.orderedRows(cfg, part), PG.orderedParams(part)), host.fileBase() + ' design table.csv', 'text/csv');   // i18n-ignore: download file name
    host.status(cfgOf() ? t('configs.exported', { n: cfg.rows.length }) : t('configs.exported_current'));
  }

  // ---------------------------------------------------------------- configuration rules (0.14 MW.145, config-rules.js)
  let ruleNote = null;     // { text, bad, sig }: what the rules did at the last change, shown while the part stays so
  let ruleReport = null;   // { lines, sig }: Check all
  let draft = null;        // the add / edit form, kept over re-renders (this window, not saved)
  const rulesOf = () => host.part().rules || [];
  const featureName = (id) => host.part().features.find((f) => f.id === id)?.name || id;
  const partSig = () => { const p = host.part(); return JSON.stringify([p.name, p.params?.vars?.map((v) => [v.name, v.expr]), p.features.map((f) => !!f.suppressed), p.rules, p.configs?.rows]); };
  const whys = (list) => [...new Set(list.map((b) => b.message))].join(' ');
  const say = (text, bad = false) => { ruleNote = { text, bad, sig: null }; queueMicrotask(() => host.status(text, true)); };
  /** What a settled change adjusted, in words (config-rules.js settle). */
  function ruledText(s, features) {
    const out = [];
    for (const x of s.setBy) out.push(t('rules.did.set', { name: x.target, value: fmt(x.value), why: CR.messageOf(x.rule) }));
    for (const x of s.offBy) if (!features.find((f) => f.id === x.target)?.suppressed) out.push(t('rules.did.off', { feature: featureName(x.target), why: CR.messageOf(x.rule) }));
    for (const id of s.release) if (features.find((f) => f.id === id)?.suppressed) out.push(t('rules.did.on', { feature: featureName(id) }));
    for (const c of s.conflicts) out.push(t('rules.did.conflict', { name: c.target }));
    if (s.still.length) out.push(t('rules.did.still', { why: whys(s.still) }));
    return [...new Set(out)].join(' ');
  }
  /** One undo step on the rules themselves. A rule that turns a feature off or on does so at once; values wait for a pick. */
  function ruleEdit(label, fn) {
    host.commit(label, () => {
      const p = host.part();
      const was = (p.rules || []).map((x) => ({ ...x })), list = was.map((x) => ({ ...x }));
      fn(list);
      if (list.length) p.rules = list; else delete p.rules;
      const before = new Set(CR.checkParams(was, p.params, p.features).off), now = new Set(CR.checkParams(list, p.params, p.features).off);
      for (const f of p.features) { if (now.has(f.id)) f.suppressed = true; else if (before.has(f.id)) delete f.suppressed; }
    });
  }
  const emptyDraft = () => ({ part: host.part().name, editing: null, when: '', then: 'refuse', target: '', value: '', message: '', helper: null, name: '', a: '', b: '' });
  function saveRule() {
    const part = host.part(), d = draft;
    const rule = { id: d.editing || CR.nextRuleId(part.rules), when: d.when.trim(), then: d.then, message: CR.cleanMessage(d.message) };
    if (d.then === 'set') { rule.target = d.target; rule.value = d.value.trim(); }
    if (d.then === 'off') rule.target = d.target;
    if (!rule.when) { host.status(t('rules.need_when'), true); return; }
    for (const src of [rule.when, ...(d.then === 'set' ? [rule.value] : [])]) {
      const r = parseExpr(src, varNames(part));
      if (!r.ok) { host.status(r.error, true); return; }
    }
    if (d.then === 'refuse' && !rule.message) { host.status(t('rules.need_message'), true); return; }
    if (d.then !== 'refuse' && !rule.target) { host.status(t('rules.need_target'), true); return; }
    const old = rulesOf().find((x) => x.id === d.editing);
    if (old && old.on === false) rule.on = false;
    const bad = CR.ruleProblem(rule, part.params, part.features);
    if (bad) { host.status(bad, true); return; }
    if (!old && rulesOf().length >= CR.RULES_MAX) { host.status(t('rules.err.list', { n: CR.RULES_MAX }), true); return; }
    const editing = !!old;
    draft = null;
    const clean = CR.readRules([rule])[0];   // the keys in the order a file gives them back
    ruleEdit(t(editing ? 'rules.undo.edit' : 'rules.undo.add'), (list) => {
      const i = list.findIndex((x) => x.id === clean.id);
      if (i >= 0) list[i] = clean; else list.push(clean);
    });
    host.status(t(editing ? 'rules.changed' : 'rules.added'));
  }
  function checkAll() {
    const part = host.part(), lines = [];
    const judge = (who, res) => {
      for (const b of res.breaches) lines.push(t('rules.check.breach', { who, why: b.message }));
      for (const x of res.setBy) lines.push(t('rules.check.set', { who, name: x.target, value: fmt(x.value), why: CR.messageOf(x.rule) }));
      for (const c of res.conflicts) lines.push(t('rules.check.conflict', { who, name: c.target }));
      for (const e of res.errors) lines.push(t('rules.check.breach', { who, why: e.message }));
    };
    const now = CR.checkParams(part.rules, part.params, part.features);
    judge(t('rules.check.current'), now);
    for (const x of now.offBy) if (!part.features.find((f) => f.id === x.target)?.suppressed) lines.push(t('rules.check.off', { who: t('rules.check.current'), feature: featureName(x.target), why: CR.messageOf(x.rule) }));
    for (const row of part.configs?.rows || []) judge(row.name, CR.checkRow(part.rules, part.params, part.features, row));
    ruleReport = { lines: lines.length ? lines : [t('rules.check.none')], sig: partSig() };
    render();
    checkBuilds(part, ruleReport);
  }
  /** 0.16 MW.1123: after the rule lines, every row is built (progress shown, Stop ends it) and the ones that do not build are listed. */
  async function checkBuilds(part, report) {
    const rows = part.configs?.rows || [];
    if (!host.buildPart || !rows.length) return;
    const mine = ++buildRun;
    const base = report.lines.length === 1 && report.lines[0] === t('rules.check.none') ? [] : report.lines.slice();
    let stopped = false;
    const set = (extra, busy) => { if (host.part() !== part || ruleReport !== report) return; report.lines = [...base, ...extra]; report.busy = busy; render(); };
    report.stop = () => { stopped = true; };
    const found = [];
    let done = 0;
    for (const row of rows) {
      if (stopped || mine !== buildRun || host.part() !== part || ruleReport !== report) break;
      set([...found, t('cbuild.check.progress', { i: done + 1, n: rows.length, name: row.name })], true);
      const cur = (cfgOf()?.rows || []).find((r) => r.name === row.name) || row;
      let res;
      try {
        const print = printNow(part, cur), rec = RP.triedOf(part, cur.name);
        res = rec?.print === print ? rec.res : null;
        if (!res) { res = await CB.rowBuilds(part, cur, { build: host.buildPart }); RP.noteTried(part, cur, res, print); }
      } catch { break; }
      done++;
      if (!res.ok) found.push(res.feature ? t('cbuild.check.line', { row: row.name, feature: res.feature, why: res.message }) : t('cbuild.check.line_plain', { row: row.name, why: res.message }));
    }
    if (host.part() !== part || ruleReport !== report) return;
    const tail = stopped ? [t('cbuild.check.stopped', { done, n: rows.length })] : found.length ? [] : [t('cbuild.check.none', { n: rows.length })];
    report.stop = null;
    report.lines = [...base, ...found, ...tail];
    report.busy = false;
    render();
  }
  /** The Rules block under Configurations. */
  function rulesBlock() {
    const part = host.part();
    if (!draft || draft.part !== part.name) draft = emptyDraft();
    const d = draft;
    const states = CR.ruleStates(part.rules, part.params, part.features);
    const driving = (part.params?.vars || []).filter(PR.isDriving).map((v) => v.name);
    const names = (part.params?.vars || []).map((v) => v.name);
    const stop = (e, enter) => { if (e.key === 'Enter' && !e.isComposing && enter) { e.preventDefault(); enter(); } e.stopPropagation(); };
    const box = (key, label, data, { max = PR.LIMITS.expr, comp = false, enter = saveRule } = {}) => {
      const i = el('input', { type: 'text', className: 'pc-input', value: d[key], maxLength: max, placeholder: label, 'aria-label': label, spellcheck: false, dataset: data });
      if (key === 'value' || key === 'a' || key === 'b') i.dataset.comma = '';   // MW.1746: a number is typed here
      i.addEventListener('input', () => { d[key] = i.value; });
      i.addEventListener('keydown', (e) => stop(e, enter));
      if (comp) complete(i);
      return i;
    };
    const select = (key, opts, label, data, after) => {
      if (!opts.some(([v]) => v === d[key])) d[key] = opts[0]?.[0] || '';
      const s = el('select', { className: 'pc-select', 'aria-label': label, dataset: data }, ...opts.map(([v, text]) => el('option', { value: v, selected: v === d[key] }, text)));
      s.addEventListener('change', () => { d[key] = s.value; after?.(); });
      return s;
    };
    const items = rulesOf().map((r) => {
      const st = states.get(r.id) || { state: 'ok' };
      const what = r.then === 'set' ? t('rules.line.set', { when: r.when, name: r.target, value: r.value })
        : r.then === 'off' ? t('rules.line.off', { when: r.when, feature: part.features.some((f) => f.id === r.target) ? featureName(r.target) : r.target }) : t('rules.line.refuse', { when: r.when });
      const on = el('input', { type: 'checkbox', checked: r.on !== false, 'aria-label': t('rules.on'), dataset: { ruleOn: r.id } });
      on.addEventListener('change', () => ruleEdit(t('rules.undo.switch'), (list) => { const x = list.find((q) => q.id === r.id); if (x) { if (on.checked) delete x.on; else x.on = false; } }));
      return el('li', { className: 'pc-expect-row' + (st.state === 'broken' || st.state === 'conflict' || st.state === 'breached' ? ' is-error' : ''), dataset: { rule: r.id, ruleState: st.state } },
        el('label', { className: 'pc-check' }, on, t('rules.on')),
        el('span', { className: 'pc-rule-what' }, what),
        r.message ? el('div', { className: 'pc-muted pc-rule-line' }, r.message) : null,
        el('div', { className: 'pc-rule-line ' + (st.state === 'ok' || st.state === 'off' ? 'pc-muted' : 'pc-perr'), dataset: { ruleStateText: '' } }, st.why ? t('rules.state.why', { state: t('rules.state.' + st.state), why: st.why }) : t('rules.state.' + st.state)),
        el('span', { className: 'pc-actions' },
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => { draft = { ...emptyDraft(), editing: r.id, when: r.when, then: r.then, target: r.target || '', value: r.value || '', message: r.message || '' }; render(); panel.querySelector('[data-rule-when]')?.focus(); }, dataset: { ruleEdit: r.id } }, t('rules.edit')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', onclick: () => { if (draft?.editing === r.id) draft = null; ruleEdit(t('rules.undo.delete'), (list) => { const i = list.findIndex((q) => q.id === r.id); if (i >= 0) list.splice(i, 1); }); }, dataset: { ruleDelete: r.id } }, t('configs.delete'))));
    });
    const whenIn = box('when', t('rules.when'), { ruleWhen: '' }, { comp: true });
    const thenSel = select('then', CR.RULE_THEN.map((k) => [k, t('rules.then.' + k)]), t('rules.then'), { ruleThen: '' }, () => { d.target = ''; render(); });
    const target = d.then === 'set' ? select('target', driving.map((n) => [n, n]), t('rules.target_param'), { ruleTarget: '' })
      : d.then === 'off' ? select('target', part.features.map((f) => [f.id, f.name]), t('rules.target_feature'), { ruleTarget: '' }) : null;
    const valueIn = d.then === 'set' ? box('value', t('rules.value'), { ruleValue: '' }, { comp: true }) : null;
    const message = box('message', t('rules.message'), { ruleMessage: '' }, { max: CR.MESSAGE_MAX });
    const helperBtn = (k, label) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'aria-expanded': String(d.helper === k), disabled: !names.length, onclick: () => { d.helper = d.helper === k ? null : k; d.a = ''; d.b = ''; render(); }, dataset: { ruleHelper: k } }, label);
    let helper = null;
    if (d.helper && names.length) {
      const put = () => {
        const made = d.helper === 'range' ? CR.rangeExpr(d.name, d.a, d.b) : CR.oneOfExpr(d.name, commaRows(d.a));
        if (!made) { host.status(t(d.helper === 'range' ? 'rules.range.need' : 'rules.oneof.need'), true); return; }
        d.when = d.when.trim() ? `(${d.when.trim()}) and (${made})` : made;
        d.helper = null;
        render();
      };
      helper = el('div', { className: 'pc-expect-new', dataset: { ruleHelperForm: d.helper } },
        el('span', { className: 'pc-muted pc-rule-line' }, t(d.helper === 'range' ? 'rules.range.hint' : 'rules.oneof.hint')),
        select('name', names.map((n) => [n, n]), t('rules.target_param'), { ruleHelperName: '' }),
        box('a', d.helper === 'range' ? t('rules.range.from') : says(t('rules.oneof.list')), { ruleHelperA: '' }, { enter: put }),
        d.helper === 'range' ? box('b', t('rules.range.to'), { ruleHelperB: '' }, { enter: put }) : null,
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: put, dataset: { ruleHelperPut: '' } }, t('rules.helper.put')));
    }
    const report = ruleReport && ruleReport.sig === partSig() ? el('ul', { className: 'pc-rule-report', dataset: { ruleReport: '' } }, ...ruleReport.lines.map((l) => el('li', {}, l)), ruleReport.busy && ruleReport.stop ? el('li', {}, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => ruleReport.stop?.(), dataset: { cbuildStop: '' } }, t('cbuild.check.stop'))) : null) : null;
    return el('div', { className: 'pc-block', dataset: { rules: '' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('rules.title')),
      el('p', { className: 'pc-muted' }, t('rules.intro')),
      noteLine(),
      items.length ? el('ul', { className: 'pc-expect-list', dataset: { ruleList: '' } }, ...items) : el('p', { className: 'pc-muted' }, t('rules.empty')),
      el('div', { className: 'pc-expect-new', dataset: { ruleForm: d.editing || 'new' } }, whenIn, thenSel, target, valueIn, message,
        helperBtn('range', t('rules.range')), helperBtn('oneof', t('rules.oneof')),
        el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', onclick: saveRule, dataset: { ruleSave: '' } }, t(d.editing ? 'rules.save' : 'rules.add')),
        d.editing ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => { draft = null; render(); }, dataset: { ruleCancel: '' } }, t('ui.params.cancel')) : null),
      helper,
      el('p', { className: 'pc-muted' }, t('rules.side')),
      items.length || (host.buildPart && part.configs?.rows?.length) ? el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: checkAll, dataset: { ruleCheck: '' } }, t('rules.check'))) : null,
      report);
  }
  function noteLine() {
    if (!ruleNote) return null;
    if (ruleNote.sig === null) ruleNote.sig = partSig();
    if (ruleNote.sig !== partSig()) { ruleNote = null; return null; }
    return el('p', { className: ruleNote.bad ? 'pc-perr' : 'pc-rule-note', role: 'status', dataset: { ruleNote: ruleNote.bad ? 'refused' : 'adjusted' } }, ruleNote.text);
  }

  // ---------------------------------------------------------------- scripts
  function saveScript() {
    const s = partToScript(host.part(), { inlineStep: true });
    host.download(s.text, host.fileBase() + '.pcscript', 'text/plain');
    host.status(t('ui.params.script.saved', { file: host.fileBase() + '.pcscript' }));
  }
  // 0.16 MW.935: the one-line form; a part that keeps more than a chain can say is told why and nothing is saved
  function saveChain() {
    let s;
    try { s = partToScript(host.part(), { chain: true }); } catch (e) { if (!(e instanceof ScriptError)) throw e; host.status(e.message, true); return; }
    host.download(s.text, host.fileBase() + '.pcscript', 'text/plain');
    host.status(t('ui.params.script.saved_chain', { file: host.fileBase() + '.pcscript' }));
  }
  // 0.14 MW.402: Record steps. Nothing listens to edits: Stop (and every redraw) compares the part with what it was at Record.
  let rec = null;       // { state, part } while recording
  let recBox = null;    // after Stop: { part, text, file, py, none }
  let recLang = 'script';   // MW.913: 'script' or 'python', kept until the app is closed
  const recNow = () => { const part = host.part(); return { part, r: recorded(rec.state, part) }; };
  function startRec() { recBox = null; rec = { state: startRecording(host.part()), part: host.part() }; render(); }
  function stopRec() {
    const { part, r } = recNow();
    const { state } = rec;
    rec = null;
    const n = stepCount(r);
    recBox = { part, text: n ? recordedText(part, r) : '', file: n ? recordedFile(part, r) : '', py: n ? stepsToPython(part, r, state) : null, none: !n };
    render();
  }
  function discardRec() { recBox = null; render(); }
  async function copyRec() {
    let ok = true;
    try { await navigator.clipboard.writeText(recLang === 'python' ? recBox.py.text : recBox.text); } catch { ok = false; }
    host.status(t(ok ? 'ui.params.record.copied' : 'analysis.point.copy_refused'), !ok);
  }
  function saveRec() {
    const python = recLang === 'python';
    const name = host.fileBase() + (python ? '-steps.py' : '-steps.pcscript');
    host.download(python ? recBox.py.text : recBox.file, name, python ? 'text/x-python' : 'text/plain');
    host.status(t(python ? 'ui.params.record.saved_py' : 'ui.params.record.saved', { file: name }));
  }
  function recordBlock() {
    const kids = [];
    if (rec) {
      const n = stepCount(recNow().r);
      kids.push(el('span', { className: 'pc-rec-live', role: 'status', 'aria-live': 'polite', dataset: { recLive: String(n) } },
        el('span', { className: 'pc-rec-dot', style: 'display:inline-block;width:.7em;height:.7em;border-radius:50%;background:#d22;margin-right:.4em', role: 'img', 'aria-label': t('ui.params.record.mark') }), t('ui.params.record.live', { n })));
    }
    if (recBox) {
      kids.push(el('div', { className: 'pc-rec-box', dataset: { recBox: '' } },
        el('p', { className: 'pc-props-sub' }, t('ui.params.record.title')),
        recBox.none ? null : el('label', { className: 'pc-muted' }, t('ui.params.record.lang') + ' ',
          el('select', { className: 'pc-input', dataset: { recLang: '' }, onchange: (e) => { recLang = e.target.value; render(); } },
            el('option', { value: 'script', ...(recLang === 'script' ? { selected: '' } : {}) }, t('ui.params.record.lang_script')),
            el('option', { value: 'python', ...(recLang === 'python' ? { selected: '' } : {}) }, t('ui.params.record.lang_python')))),
        recBox.none ? el('p', { className: 'pc-muted', dataset: { recEmpty: '' } }, t('ui.params.record.empty'))
          : el('textarea', { className: 'pc-input', readonly: '', rows: 10, spellcheck: 'false', style: 'width:100%;font-family:monospace;font-size:12px', 'aria-label': t(recLang === 'python' ? 'ui.params.record.text_label_py' : 'ui.params.record.text_label'), dataset: { recText: '' } }, recLang === 'python' ? recBox.py.text : recBox.text),
        !recBox.none && recLang === 'python' && recBox.py.skipped ? el('p', { className: 'pc-muted', role: 'status', dataset: { recSkipped: String(recBox.py.skipped) } }, t('ui.params.record.not_recorded', { n: recBox.py.skipped })) : null,
        el('div', { className: 'pc-actions' },
          recBox.none ? null : el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: copyRec, dataset: { recCopy: '' } }, t('ui.params.record.copy')),
          recBox.none ? null : el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: saveRec, dataset: { recSave: '' } }, t(recLang === 'python' ? 'ui.params.record.save_py' : 'ui.params.record.save')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: discardRec, dataset: { recDiscard: '' } }, t('ui.params.record.discard')))));
    }
    return kids;
  }
  // 0.14 MW.135: the script language as a grammar and a JSON Schema (text made from the language; no model here)
  function saveGrammar() {
    const [gbnf, schema] = grammarFiles();
    for (const f of [gbnf, schema]) host.download(f.text, f.name, f.type);
    host.status(t('ui.params.grammar.saved', { gbnf: gbnf.name, schema: schema.name }));
  }
  async function openScript(picked) {
      // 0.16 MW.933: several files at once: the script and what it names (component libraries, STEP files)
      const texts = new Map();
      for (const x of picked) texts.set(x.name, await x.text());
      const scripts = picked.filter((x) => /\.pcscript$/i.test(x.name));
      const named = (x) => [...texts.values()].some((body) => body.split('\n').some((l) => /^import\s/.test(l) && l.includes(x.name)));
      const file = scripts.find((x) => !named(x)) || scripts[0] || picked[0];
      const readFile = (path) => { const hit = texts.get(path.split(/[\\/]/).pop()); if (hit === undefined) throw new Error(t('xch.script.comp.needs_file', { file: path })); return hit; };
      let r;
      try { r = scriptToPart(texts.get(file.name), { readFile }); } catch (e) {
        const msg = e instanceof ScriptError ? e.errors.slice(0, 3).map((x) => (x.line ? t('ui.params.script.line', { line: x.line, message: x.message }) : x.message)).join(' ') : e.message;
        host.status(t('ui.params.script.cannot', { file: file.name, error: msg }), true);
        await host.ask({ title: t('ui.params.script.cannot_title', { file: file.name }), text: msg, buttons: [['cancel', t('ui.params.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
        return;
      }
      if (staleTexts(r.part).length) {   // 0.16 MW.1098: a text typed by hand has no outlines yet: make them (the font may have to load)
        try { await bakeStale(r.part, TF); } catch (e) { host.status(t('ui.params.script.cannot', { file: file.name, error: e.message }), true); return; }
      }
      await host.openText(JSON.stringify(r.part), file.name);
      if (r.warnings.length) host.status(r.warnings.map((w) => (w.line ? t('ui.params.script.line', { line: w.line, message: w.message }) : w.message)).join(' '), true);
  }

  // ---------------------------------------------------------------- rollback both ways
  function roll(delta) {
    if (host.mode() !== 'model') { host.status(t('ui.params.roll.mode')); return false; }
    const part = host.part();
    const probe = { features: part.features, rollback: part.rollback };
    const r = delta === 'end' ? PP.rollTo(probe, null) : PP.stepRollback(probe, delta);
    if (!r.ok || (delta === 'end' && r.from === r.to)) { host.status(r.ok ? t('ui.params.roll.at_end') : r.message); return false; }
    host.commit(delta === 'end' ? t('ui.params.undo.roll_end') : delta < 0 ? t('ui.params.undo.roll_back') : t('ui.params.undo.roll_forward'), () => { host.part().rollback = probe.rollback; });
    host.status(r.message);
    return true;
  }
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || host.mode() !== 'model') return false;
    if (e.key === '[') { roll(-1); return true; }
    if (e.key === ']') { roll(1); return true; }
    if (e.key === 'End') { roll('end'); return true; }
    return false;
  }
  for (const b of host.root.querySelectorAll('[data-roll]')) b.addEventListener('click', () => roll(b.dataset.roll === 'end' ? 'end' : b.dataset.roll === 'back' ? -1 : 1));

  // ---------------------------------------------------------------- render
  function pruneGone() {
    const part = host.part();
    if (!part.params?.links?.length) { lastLabels = labelsOf(part); return; }
    const keys = PP.paramTargetKeys(part);
    const gone = part.params.links.filter((l) => !keys.has(l.target));
    if (gone.length) {
      part.params.links = part.params.links.filter((l) => keys.has(l.target));
      PP.tidyParams(part);
      host.status(t('ui.params.dropped', { n: gone.length, list: gone.map((l) => lastLabels.get(l.target) || l.target).join(', ') }), true);
    }
    lastLabels = labelsOf(part);
  }
  const labelsOf = (part) => new Map([...PP.partAdapter.targets(part)].map(([k, tg]) => [k, tg.label]));

  function render() {
    host.formRender?.();   // 0.16 MW.1419: the Form card above the panel (param-form-ui.js)
    pruneGone();
    updateRollButtons();
    if (drag && drag.part !== host.part()) { clearTimeout(drag.timer); drag = null; }
    if (rec && rec.part !== host.part()) { rec = null; host.status(t('ui.params.record.ended')); }   // another part was opened: recording ends, no box
    if (recBox && recBox.part !== host.part()) recBox = null;   // another part was opened under a drag
    if (!panel || !visible() || drag) return;   // a drag keeps its slider: nothing is redrawn until it is let go
    const part = host.part();
    const rep = PP.paramsReport(part);
    const out = [];
    out.push(el('p', { className: 'pc-note', style: 'margin-top:0' }, t('ui.params.intro')));

    // variables, each with where it is used
    const uses = paramUses(part);
    const groups = PG.groupsOf(part);
    const usedRow = (name, group) => {   // group: the parameter's group ('' = main); undefined for a shared file's name
      const u = uses.get(name), items = [];
      const featureBtn = (x, text) => (x.feature && host.selectFeature
        ? el('button', { type: 'button', className: 'pc-linkbtn', onclick: () => host.selectFeature(x.feature), dataset: { useTarget: x.target } }, text)
        : el('span', { dataset: { useTarget: x.target } }, text));
      for (const x of u?.direct || []) items.push(featureBtn(x, x.label));
      for (const x of u?.when || []) items.push(featureBtn({ feature: x.feature, target: x.feature + '.buildWhen' }, t('when.use', { name: x.label })));   // 0.14 MW.227
      for (const x of u?.values || []) items.push(featureBtn({ feature: x.feature, target: x.feature + '.values' }, t('patternvals.use', { name: x.label })));   // 0.15 MW.783
      for (const x of u?.via || []) items.push(featureBtn(x, t('ui.params.uses.via', { label: x.label, through: x.through.join(', ') })));
      for (const n of u?.vars || []) items.push(el('span', { dataset: { useVar: n } }, t('ui.params.uses.var', { name: n })));
      const tgs = PP.partAdapter.textTargets(part);
      for (const l of (part.params?.wlinks || []).filter((x) => x.name === name)) items.push(featureBtn({ feature: tgs.get(l.target)?.feature, target: l.target }, tgs.get(l.target)?.label || l.target));   // 0.16 MW.1149: the sketch texts that follow a word or choice
      for (const x of u?.written || []) items.push(featureBtn({ feature: x.feature, target: x.feature + '.text' }, t('ui.params.uses.written', { name: x.label })));   // {name} in a QR code's or braille text
      for (const c of u?.configs || []) items.push(el('span', { dataset: { useConfig: c } }, t('ui.params.uses.config', { name: c })));
      for (const sc of u?.scripts || []) items.push(el('span', { dataset: { useScript: sc.name } }, t(sc.all ? 'ui.params.uses.script_all' : 'ui.params.uses.script', { name: sc.name })));
      // 0.16 MW.1245
      if (u?.rules.length) items.push(el('span', { dataset: { useRule: '' } }, t('ui.params.uses.rule', { n: u.rules.length })));
      if (u?.drawing.length) items.push(el('span', { dataset: { useDrawing: '' } }, t('ui.params.uses.drawing')));
      for (const n of u?.props || []) items.push(el('span', { dataset: { useProp: n } }, t('ui.params.uses.prop', { name: n })));
      for (const n of u?.pictures || []) items.push(el('span', { dataset: { usePicture: n } }, t('ui.params.uses.picture', { name: n })));
      for (const k of u?.studies || []) items.push(el('span', { dataset: { useStudy: k } }, t('ui.params.uses.' + k)));
      if (u?.expects.length) items.push(el('span', { dataset: { useExpect: '' } }, t('ui.params.uses.expect', { n: u.expects.length })));
      for (const n of u?.components || []) items.push(el('span', { dataset: { useComponent: n } }, t('ui.params.uses.component', { name: n })));
      if (u?.calcs.length) items.push(el('span', { dataset: { useCalc: '' } }, t('ui.params.uses.calc')));
      for (const k of u?.kept || []) items.push(el('span', { dataset: { useKept: k } }, t('ui.params.uses.' + k)));
      const list = [];
      items.forEach((it, i) => { if (i) list.push('; '); list.push(it); });
      const nUses = usesCount(u);   // the same count the unused filter uses (params-unused.js)
      return el('tr', { className: 'pc-puses', dataset: { usesOf: name, uses: String(nUses) } },
        el('td', { colSpan: 6 }, el('span', { className: 'pc-muted' }, nUses ? t('ui.params.uses.by') + ' ' : t('ui.params.uses.none')), ...list,
          group !== undefined && (groups.length || (part.params?.vars.length || 0) > 1) ? mover(name, group, groups.length > 0) : null));
    };
    const words = PF.findWords(findText), searching = words.length > 0;   // 0.16 MW.1033
    const unused = UU.unusedNames(part, uses);   // 0.16 MW.1245
    if (unusedOnly !== part || !unused.length) unusedOnly = null;
    const idle = unusedOnly ? new Set(unused) : null;
    const shown = rep.vars.filter((v) => (!idle || idle.has(v.name)) && (!guessOnly || v.from?.kind === 'guess') && (!favOnly || v.fav) && (!searching || PF.matchVar(v, v.group || '', words)));
    // 0.14 MW.227: the shared file's names first, read-only
    const sharedShown = guessOnly || favOnly || idle ? [] : rep.shared.filter((v) => !searching || PF.matchVar(v, '', words));
    const sharedRows = sharedShown.flatMap((v) => [
      el('tr', { className: 'pc-pshared' + (v.error ? ' is-error' : ''), dataset: { sharedVar: v.name } },
        el('td', {}, el('i', { className: 'bi bi-link-45deg', role: 'img', 'aria-label': t('share.from', { file: part.params.shared.name }), title: t('share.from', { file: part.params.shared.name }) }), ' ', el('span', {}, v.name)),
        el('td', {}, v.expr), el('td', {}, el('span', { dataset: { sharedValue: v.name } }, fmt(v.value)), v.error ? el('div', { className: 'pc-perr' }, v.error) : null), el('td', {}, v.note), el('td', {}), el('td', {})),
      usedRow(v.name)]);
    const marks = marksNow();
    // 0.16 MW.1318: right-click on a parameter's name → Needs and used by
    const paramMenu = async (e, name) => {
      e.preventDefault();
      const anchor = el('span', { style: `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:0;height:0` });
      document.body.append(anchor);
      const { openMenu } = await import('/assets/js/app-workspace-popout.js');
      const m = openMenu(anchor, name, [[t('mw1318.menu'), 'bi-diagram-3', () => host.linksCard(name)]]);
      m.ul.dataset.paramMenu = name;
      m.onClose = () => setTimeout(() => anchor.remove(), 500);
    };
    const rowsFor = (v) => {
      const name = el('input', { type: 'text', className: 'pc-input', value: v.name, maxLength: 40, 'aria-label': t('ui.params.var.name_of', { name: v.name }), spellcheck: false });
      name.addEventListener('change', () => { const n = name.value.trim(); if (n && n !== v.name) setVarFrom(v.name, { rename: n }); else name.value = v.name; });
      name.addEventListener('contextmenu', (e) => { if (host.linksCard) paramMenu(e, v.name); });   // 0.16 MW.1318: the value and formula boxes keep the browser's own menu
      const expr = el('input', { type: 'text', className: 'pc-input', value: v.expr, 'aria-label': t('ui.params.var.expr_of', { name: v.name }), spellcheck: false });
      expr.dataset.comma = '';   // MW.1746
      complete(expr, v.name);
      expr.addEventListener('change', () => { const x = expr.value.trim(); if (x && x !== v.expr) setVarFrom(v.name, { expr: x }); else expr.value = v.expr; });
      const isLen = lengthNames(part).has(v.name), vshow = (x) => (isLen ? PU.show(x, 'length') : fmt(x));   // 0.14 MW.358
      const val = el('input', { type: 'text', className: 'pc-input pc-pval', value: vshow(v.value), inputMode: 'decimal', 'aria-label': t('ui.params.var.value_of', { name: v.name }), title: PR.isDriving(v) ? t('ui.params.var.value_title') : t('ui.params.var.driven_title') });
      val.addEventListener('change', () => {
        const rd = isLen ? PU.read(val.value.trim(), 'length') : null;
        const n = rd?.ok ? rd.value : literal(val.value.trim());
        if (n === null) { host.status(t('ui.params.need_number')); val.value = vshow(v.value); return; }
        solveBack(t('ui.params.undo.change', { name: v.name }), (prefer, dry, p) => PR.driveVar(p || PR.cloneParams(host.part().params), v.name, n, { prefer })).then((ok) => { if (!ok) val.value = vshow(v.value); });
      });
      const note = el('input', { type: 'text', className: 'pc-input', value: v.note, maxLength: 200, 'aria-label': t('ui.params.var.note_on', { name: v.name }), placeholder: t('ui.params.col.note') });
      note.addEventListener('change', () => setVarFrom(v.name, { note: note.value }));
      const isTxt = !!v.kind;   // 0.16 MW.1149: a word or choice: a text box or a picker, no formula, no slider
      let textBox = null, kindMark = null;
      if (isTxt) {
        kindMark = el('span', { className: 'pc-muted', dataset: { kindMark: v.name } }, t('param.kind.' + v.kind));
        if (v.kind === 'word') {
          textBox = el('input', { type: 'text', className: 'pc-input pc-pval pc-ptext', value: v.text, autocomplete: 'off', spellcheck: false, 'aria-label': t('param.text_of', { name: v.name }), title: t('param.text_title'), dataset: { textValue: v.name } });
          let last = v.text;
          const apply = () => { if (textBox.value === last) return; last = textBox.value; setTextFrom(v.name, textBox.value).then((ok) => { if (!ok) last = v.text; }); };
          textBox.addEventListener('keydown', (e) => { if (e.key === 'Escape') { textBox.value = v.text; last = v.text; textBox.blur(); } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); apply(); textBox.blur(); } });
          textBox.addEventListener('change', apply);
          textBox.addEventListener('blur', apply);
        } else {
          textBox = el('select', { className: 'pc-select pc-ptext', 'aria-label': t('param.choice_of', { name: v.name }), dataset: { textValue: v.name } }, ...v.choices.map((c) => el('option', { value: c, selected: c === v.text }, c)));
          textBox.addEventListener('change', () => setTextFrom(v.name, textBox.value).then((ok) => { if (!ok && textBox.isConnected) textBox.value = v.text; }));
        }
      }
      const guess = v.from?.kind === 'guess';
      const m = v.measure;   // 0.16 MW.899: measured on the part: no box to type in, its own line instead of the source line
      const shownValue = !m ? '' : m.kind === 'angle' ? vshow(v.value) + '°' : m.kind === 'diameter' ? diameterText(vshow(v.value)) : vshow(v.value);   // MW.1697: a measured diameter wears its sign
      const mark = m ? el('span', { className: 'pc-measured', tabIndex: 0, title: t('measured.tip', { what: host.measured.describe(m) }), dataset: { measuredMark: v.name } }, el('i', { className: 'bi bi-rulers', 'aria-hidden': 'true' }), ' ', t('measured.mark')) : null;
      const measuredRow = m ? el('tr', { className: 'pc-psource pc-pmeasured', dataset: { sourceOf: v.name } }, el('td', { colSpan: 6 },
        el('div', { className: 'pc-psource-box' }, el('span', { className: 'pc-muted' }, t('measured.line', { what: host.measured.describe(m) })),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('measured.show_title', { name: v.name }), dataset: { measuredShow: v.name }, onclick: () => { const r = host.measured.show(v.name); if (!r.ok) host.status(r.error, true); } }, t('measured.show')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('measured.stop_title', { name: v.name }), dataset: { measuredStop: v.name }, onclick: () => {
            host.measured.hide();
            const r = edit(t('measured.undo.stop', { name: v.name }), (p) => host.measured.stop(p, v.name));
            host.status(r.ok === false ? r.error : t('measured.stopped', { name: v.name }), r.ok === false);
          } }, t('measured.stop'))))) : null;
      const kind = el('select', { className: 'pc-select', 'aria-label': t('guess.source_of', { name: v.name }), dataset: { sourceKind: v.name } },
        ...['', ...PR.SOURCE_KINDS].map((k) => el('option', { value: k, selected: k === (v.from?.kind || '') }, t('guess.kind.' + (k || 'none')))));
      const how = el('input', { type: 'text', className: 'pc-input', value: v.from?.how || '', maxLength: PR.LIMITS.how, hidden: !v.from, 'aria-label': t('guess.how_of', { name: v.name }), placeholder: t('guess.how_ph'), dataset: { sourceHow: v.name } });
      kind.addEventListener('change', () => setVarFrom(v.name, { from: kind.value ? { ...(v.from || {}), kind: kind.value, how: how.value } : null }));
      how.addEventListener('change', () => { if (how.value.trim() !== (v.from?.how || '')) setVarFrom(v.name, { from: { ...(v.from || {}), kind: kind.value, how: how.value } }); });
      const rests = guess ? [] : PR.guessesBehind(part.params, v.expr);
      const ask = stillAsking(v) ? el('tr', { className: 'pc-psource-ask', dataset: { sourceAsk: v.name } }, el('td', { colSpan: 6 },
        el('span', {}, t('guess.ask')), ' ',
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => { asking.delete(v.name); render(); }, dataset: { sourceKeep: v.name } }, t('guess.keep')), ' ',
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => setVarFrom(v.name, { from: null }), dataset: { sourceClear: v.name } }, t('guess.clear')))) : null;
      // 0.14 MW.541: link, page and quote, once the kind is a real source (not a guess); the link is text, opened only when http(s)
      const refField = (key, max, wide) => {
        const inp = el('input', { type: 'text', className: 'pc-input', value: v.from?.[key] || '', maxLength: max, 'aria-label': t('src.' + key + '_of', { name: v.name }), placeholder: t('src.' + key), spellcheck: false, dataset: { ['source' + key[0].toUpperCase() + key.slice(1)]: v.name } });
        inp.addEventListener('change', () => { if (inp.value.trim() !== (v.from?.[key] || '')) setVarFrom(v.name, { from: { ...v.from, [key]: inp.value } }); });
        return inp;
      };
      const web = v.from?.link && /^https?:\/\//i.test(v.from.link) ? el('a', { href: v.from.link, target: '_blank', rel: 'noopener noreferrer', className: 'pc-psource-open', 'aria-label': t('src.open_of', { name: v.name }), dataset: { sourceOpen: v.name } }, t('src.open')) : null;   // i18n-ignore: rel attribute
      const refs = v.from && !guess && !m ? el('tr', { className: 'pc-psource-ref', dataset: { sourceRefOf: v.name } }, el('td', { colSpan: 6 },
        el('div', { className: 'pc-psource-box' }, refField('link', PR.LIMITS.link), web, refField('page', PR.LIMITS.page), refField('quote', PR.LIMITS.quote)))) : null;
      const source = el('tr', { className: 'pc-psource' + (guess ? ' is-guess' : ''), dataset: { sourceOf: v.name } }, el('td', { colSpan: 6 },
        el('div', { className: 'pc-psource-box' }, el('span', { className: 'pc-muted' }, t('ui.params.col.source')), kind, how,
          // 0.14 MW.177: only a plain value can be dragged; a formula keeps its slider for when it is a number again
          PR.isDriving(v) ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-pslider-open', 'aria-expanded': String(sliderForm.has(v.name)), 'aria-label': t('slider.button_of', { name: v.name }), title: t('slider.button_title'), onclick: () => { if (sliderForm.has(v.name)) sliderForm.delete(v.name); else sliderForm.set(v.name, formFor(v)); render(); }, dataset: { sliderOpen: v.name } }, t('slider.button')) : null)));
      // 0.16 MW.1149: Kind (number, word, choice) in the source line, offered while nothing depends on the parameter; a choice has its list below
      const dependsOn = codeUses(uses.get(v.name)) > 0;
      if (!m && !dependsOn) {
        const ksel = el('select', { className: 'pc-select pc-pkind', 'aria-label': t('param.kind_of', { name: v.name }), title: t('param.kind_title'), dataset: { kindOf: v.name } },
          ...['number', 'word', 'choice'].map((k) => el('option', { value: k, selected: k === (v.kind || 'number') }, t('param.kind.' + k))));
        ksel.addEventListener('change', () => setKind(v.name, ksel.value));
        source.querySelector('.pc-psource-box').append(' ', ksel);
      }
      const choicesRow = v.kind === 'choice' ? (() => {
        const ta = el('textarea', { className: 'pc-input', rows: Math.min(6, Math.max(3, v.choices.length)), 'aria-label': t('param.choices_of', { name: v.name }), spellcheck: false, dataset: { choicesBox: v.name } });
        ta.value = v.choices.join('\n');
        ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { ta.value = v.choices.join('\n'); ta.blur(); } });
        return el('tr', { className: 'pc-psource pc-pchoices', dataset: { choicesOf: v.name } }, el('td', { colSpan: 6 }, el('div', { className: 'pc-psource-box' }, el('span', { className: 'pc-muted' }, t('param.choices')), ta,
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { choicesSave: v.name }, onclick: () => setChoices(v.name, ta.value) }, t('param.choices_apply')))));
      })() : null;
      const driving = PR.isDriving(v);
      const slide = driving && PR.cleanSlider(PR.varByName(part.params, v.name).slider) ? sliderRow(v, val) : null;
      const settings = driving && sliderForm.has(v.name) ? sliderFormRow(v) : null;
      return [el('tr', { className: [v.error ? 'is-error' : '', guess ? 'is-guess' : ''].filter(Boolean).join(' '), dataset: { var: v.name } },
        el('td', {}, name, guess ? guessMark([v.name]) : null), el('td', {}, isTxt ? kindMark : m ? mark : expr, rests.length ? guessMark(rests) : null), el('td', {}, isTxt ? textBox : m ? el('span', { className: 'pc-pmval', dataset: { measuredValue: v.name } }, shownValue) : val, v.error ? el('div', { className: 'pc-perr' }, v.error) : null), el('td', {}, note),
        el('td', { className: 'pc-pscalecol' }, (() => {   // 0.14 MW.378: Scales or Keeps (a length only); the reason on hover when it cannot be switched
          if (isTxt) return el('span', {});   // 0.16 MW.1149: a word or choice has no size to scale
          const m = marks.get(v.name) || { mark: 'keeps', locked: true, why: 'nolength' }, on = m.mark === 'scales';
          const tip = m.locked ? t('mw378.why.' + m.why) : t(on ? 'mw378.tip_scales' : 'mw378.tip_keeps', { name: v.name });
          const pick = m.locked ? null : el('input', { type: 'checkbox', checked: scalePick.has(v.name), 'aria-label': t('mw378.pick', { name: v.name }), dataset: { scalePick: v.name }, onchange: (e) => { if (e.target.checked) scalePick.add(v.name); else scalePick.delete(v.name); } });
          const btn = el('button', { type: 'button', className: 'pc-linkbtn pc-pscale' + (on ? ' is-on' : ''), disabled: m.locked, title: tip, 'aria-label': tip + ' ' + t('mw378.state.' + m.mark), 'aria-pressed': String(on), dataset: { scaleMark: v.name, mark: m.mark, locked: m.locked ? '1' : '' },
            onclick: () => setMarks([v.name], !on) }, el('i', { className: 'bi ' + (m.mark === 'formula' ? 'bi-calculator' : on ? 'bi-arrows-angle-expand' : 'bi-lock'), 'aria-hidden': 'true' }), el('span', { className: 'visually-hidden' }, t('mw378.state.' + m.mark)));
          return el('span', {}, pick, ' ', btn);
        })()),
        el('td', {}, el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', title: t('ui.params.var.delete', { name: v.name }), 'aria-label': t('ui.params.var.delete', { name: v.name }), onclick: () => deleteVar(v.name) }, '×'),
          el('button', { type: 'button', className: 'pc-linkbtn pc-pfav' + (v.fav ? ' is-on' : ''), title: t('share.fav', { name: v.name }), 'aria-label': t('share.fav', { name: v.name }), 'aria-pressed': String(v.fav), onclick: () => setVarFrom(v.name, { fav: !v.fav }), dataset: { fav: v.name } }, el('i', { className: 'bi bi-star' + (v.fav ? '-fill' : ''), 'aria-hidden': 'true' })),
          host.addNote ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('ui.notes.add_param', { name: v.name }), 'aria-label': t('ui.notes.add_param', { name: v.name }), onclick: (e) => host.addNote(v.name, e), dataset: { addNote: v.name } }, el('i', { className: 'bi bi-chat-square-text', 'aria-hidden': 'true' })) : null,   // 0.16 MW.1148
          host.linksCard ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('mw1318.param_button', { name: v.name }), 'aria-label': t('mw1318.param_button', { name: v.name }), onclick: () => host.linksCard(v.name), dataset: { paramLinks: v.name } }, el('i', { className: 'bi bi-diagram-3', 'aria-hidden': 'true' })) : null)),   // 0.16 MW.1318
      ...(slide ? [slide] : []),
      ...(settings ? [settings] : []),
      measuredRow || source,
      ...(choicesRow ? [choicesRow] : []),
      ...(refs ? [refs] : []),
      ...(ask ? [ask] : []),
      usedRow(v.name, v.group)];
    };
    // 0.15 MW.673: main ones first, then each group under its head; while a filter is on, a block with no match is left out
    const listed = PG.arrange(shown, groups), filtered = guessOnly || favOnly || searching || !!idle;
    if (searching || idle) for (const g of listed.groups) g.folded = false;   // 0.16 MW.1033: a group with a match is shown open; its saved fold state is not touched
    const nested = groups.some((g) => g.parent);   // 0.16 MW.1119: indent only when a group is inside another
    const inBlock = (name, list, depth = 0) => list.flatMap((v) => rowsFor(v).map((tr) => { if (groups.length || listed.main.length > 1) { tr.dataset.dropGroup = name; tr.dataset.paramRow = v.name; } if (nested && depth) { tr.classList.add('pc-pg-indent'); tr.style.setProperty('--pg-depth', String(depth)); } return tr; }));
    // a folded group hides the groups inside it; its line counts every parameter within
    const shownGroups = [], countOf = new Map();
    for (const g of listed.groups) countOf.set(g.name, g.vars.length);
    for (const g of [...listed.groups].reverse()) if (g.parent && countOf.has(g.parent)) countOf.set(g.parent, countOf.get(g.parent) + countOf.get(g.name));   // children come after their parent: the deepest is added first
    for (let k = 0, hide = 0; k < listed.groups.length; k++) {
      const g = listed.groups[k];
      if (hide && g.depth > hide) continue;
      hide = g.folded ? g.depth : 0;
      shownGroups.push([g, k]);
    }
    const vrows = [
      ...(groups.length && (!filtered || listed.main.length) ? [el('tr', { className: 'pc-pgroup pc-pmain', dataset: { mainHead: '', dropGroup: '' } }, el('td', { colSpan: 6 }, el('div', { className: 'pc-pgroup-box' }, el('span', {}, t('pgroup.main'), el('span', { className: 'pc-muted' }, ` (${listed.main.length})`)))))] : []),
      ...inBlock('', listed.main),
      ...shownGroups.flatMap(([g, i]) => (filtered && !countOf.get(g.name) ? [] : [groupHead(g, i, countOf.get(g.name), listed.groups.length - 1), ...(g.folded ? [] : inBlock(g.name, g.vars, g.depth))])),
      ...(filtered ? [] : pictureRows({ host, render, complete })),   // 0.15 MW.690
    ];
    const newName = el('input', { type: 'text', className: 'pc-input', placeholder: t('ui.params.new.name_ph'), maxLength: 40, 'aria-label': t('ui.params.new.name'), spellcheck: false, dataset: { newName: '' } });
    const newExpr = el('input', { type: 'text', className: 'pc-input', placeholder: t('ui.params.new.value_ph'), 'aria-label': t('ui.params.new.value'), spellcheck: false, dataset: { newExpr: '', comma: '' } });
    complete(newExpr, () => newName.value.trim());
    // 0.16 MW.1149: the Kind of a new parameter; a choice takes its entries one per line
    const newKind = el('select', { className: 'pc-select pc-pkind', 'aria-label': t('param.new.kind'), title: t('param.kind_title'), dataset: { newKind: '' } }, ...['number', 'word', 'choice'].map((k) => el('option', { value: k }, t('param.kind.' + k))));
    const newChoices = el('textarea', { className: 'pc-input', rows: 3, hidden: true, placeholder: t('param.new.choices_ph'), 'aria-label': t('param.new.choices'), spellcheck: false, dataset: { newChoices: '' } });
    newKind.addEventListener('change', () => { newExpr.toggleAttribute('data-comma', newKind.value === 'number'); newChoices.hidden = newKind.value !== 'choice'; newExpr.disabled = newKind.value === 'choice'; newExpr.placeholder = newKind.value === 'word' ? t('param.new.word_ph') : t('ui.params.new.value_ph'); });
    const onEnter = (e) => { if (e.key === 'Enter') { e.preventDefault(); addVar(newName, newExpr, newKind, newChoices); } };
    newName.addEventListener('keydown', onEnter); newExpr.addEventListener('keydown', onEnter);
    const only = el('input', { type: 'checkbox', checked: guessOnly, dataset: { guessOnly: '' } });
    only.addEventListener('change', () => { guessOnly = only.checked; render(); });
    const favBox = el('input', { type: 'checkbox', checked: favOnly, dataset: { favOnly: '' } });
    favBox.addEventListener('change', () => { favOnly = favBox.checked; render(); });
    const tbody = el('tbody', {}, ...sharedRows, ...vrows, filtered && !shown.length && !sharedShown.length ? el('tr', {}, el('td', { colSpan: 6, className: 'pc-muted', dataset: { findNone: '' } }, t(searching ? 'pfind.none' : favOnly ? 'share.no_favs' : 'guess.none_left'))) : null);
    takeDrops(tbody);
    takeGroupDrops(tbody);
    const newGroup = el('input', { type: 'text', className: 'pc-input', placeholder: t('pgroup.new'), maxLength: PG.NAME_MAX, 'aria-label': t('pgroup.new'), spellcheck: false, dataset: { newGroup: '' } });
    newGroup.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addGroup(newGroup); } });
    // 0.16 MW.1404: the switch so a parameter's name carries its group (beside the group tools)
    const prefixBox = el('input', { type: 'checkbox', checked: !!part.paramGroupPrefix, dataset: { groupPrefix: '' } });
    prefixBox.addEventListener('change', () => setPrefix(prefixBox.checked));
    const prefixRow = groups.length || part.paramGroupPrefix ? el('label', { className: 'pc-guess-only', title: t('pgroup.prefix.tip') }, prefixBox, ' ', t('pgroup.prefix.label')) : null;
    const preciseBox = el('input', { type: 'checkbox', checked: !!part.params?.precise, dataset: { precise: '' } });
    preciseBox.addEventListener('change', () => {
      const on = preciseBox.checked;
      const r = edit(t('src.undo.precise'), (p) => PR.setPrecise(p, on));
      if (r.ok === false) { host.status(r.error, true); render(); return; }
      host.status(t(on ? 'src.precise_on' : 'src.precise_off'));
    });
    out.push(el('div', { className: 'pc-block' },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.params.vars')),
      noteLine(),
      el('label', { className: 'pc-guess-only', title: t('src.precise_title') }, preciseBox, ' ', t('src.precise')),
      share.banner(),
      unused.length ? el('div', { className: 'pc-actions', dataset: { unusedRow: '' } },
        el('span', { tabIndex: -1, dataset: { unusedLine: '' } }, t('punused.line', { n: unused.length })),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'aria-pressed': String(!!idle), dataset: { unusedOnly: '' }, onclick: () => { unusedOnly = unusedOnly ? null : part; render(); panel.querySelector('[data-unused-only]')?.focus({ preventScroll: true }); } }, t('punused.show')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', dataset: { unusedDelete: '' }, onclick: () => deleteUnused() }, t('punused.delete'))) : null,
      ptabs.open === 'yours' ? findRow() : null,
      searching && ptabs.open === 'yours' ? el('p', { className: 'pc-muted pc-pfind-count', role: 'status', dataset: { findCount: '' } }, sharedShown.length + shown.length ? t('pfind.count', { n: sharedShown.length + shown.length, m: rep.shared.length + rep.vars.length }) : t('pfind.none')) : null,
      rep.vars.length ? el('label', { className: 'pc-guess-only' }, only, ' ', t('guess.only')) : null,
      rep.vars.length ? el('label', { className: 'pc-guess-only' }, favBox, ' ', t('share.fav_only')) : null,
      el('table', { className: 'pc-ptable', dataset: { vars: '' } },
        el('thead', {}, el('tr', {}, el('th', {}, t('ui.params.col.name')), el('th', {}, t('ui.params.col.expr')), el('th', {}, t('ui.params.col.value')), el('th', {}, t('ui.params.col.note')), el('th', { title: t('mw378.col_title'), dataset: { scaleHead: '' } }, t('mw378.col')), el('th', {}, el('span', { className: 'visually-hidden' }, t('configs.delete'))))),
        tbody,
        el('tfoot', {}, el('tr', {}, el('td', {}, newName), el('td', { colSpan: 4 }, newKind, ' ', newExpr, newChoices), el('td', {}, el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', onclick: () => addVar(newName, newExpr, newKind, newChoices), dataset: { addVar: '' } }, t('touch.add')))), pictureNew({ host })),
      ),
      rep.vars.length || groups.length ? el('div', { className: 'pc-config-new', dataset: { groupAdd: '' } }, newGroup, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => addGroup(newGroup), dataset: { addGroup: '' } }, t('pgroup.add'))) : null,
      prefixRow,
      [...marks.values()].some((m) => !m.locked) ? el('div', { className: 'pc-actions', dataset: { scaleBulk: '' } }, el('span', { className: 'pc-muted' }, t('mw378.bulk')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => setMarks([...scalePick], true), dataset: { scaleSet: 'scales' } }, t('mw378.state.scales')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => setMarks([...scalePick], false), dataset: { scaleSet: 'keeps' } }, t('mw378.state.keeps'))) : null,
      // 0.14 MW.263: step one or two plain numbers over a range and compare the variants (param-sweep-ui.js)
      host.sweep && sweepable(part.params, part).length ? el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => host.sweep({ apply: applySwept, saveConfigs: saveSwept }), dataset: { sweepOpen: '' }, title: t('psweep.open_title') }, t('psweep.open'))) : null,
      share.actions(),
    ));

    // equations
    const lrows = rep.links.map((l) => {
      const expr = el('input', { type: 'text', className: 'pc-input', value: l.expr, 'aria-label': t('ui.params.eq.of', { label: l.label }), spellcheck: false });
      expr.dataset.comma = '';   // MW.1746
      complete(expr);
      expr.addEventListener('change', () => { const x = expr.value.trim(); if (!x || x === l.expr) { expr.value = l.expr; return; } typed(l.target, '=' + x.replace(/^=\s*/, ''), l.value, null); });
      return el('li', { className: 'pc-peq' + (l.error ? ' is-error' : ''), dataset: { target: l.target } },
        el('span', { className: 'pc-peq-label' }, l.label), el('span', { className: 'pc-peq-eq' }, '='), expr,
        el('span', { className: 'pc-peq-val' }, l.error ? '' : '→ ' + fmt(l.result)),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('ui.params.eq.unlink_title', { label: l.label }), onclick: () => unlink(l.target) }, t('ui.params.unlink')),
        PR.guessesBehind(part.params, l.expr).length ? guessMark(PR.guessesBehind(part.params, l.expr)) : null,
        l.error ? el('div', { className: 'pc-perr' }, l.error) : null);
    });
    out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.params.eqs')),
      lrows.length ? el('ul', { className: 'pc-peqs', dataset: { links: '' } }, ...lrows) : el('p', { className: 'pc-muted' }, t('ui.params.eqs.empty'))));

    // expectations (0.13 MW.52, expect.js): what the built part must meet, checked after every rebuild
    {
      const results = EX.evaluateExpects(part, host.regen ? host.regen() : null);
      const resOf = new Map(results.map((r) => [r.expect.id, r]));
      const names = [...rep.shared, ...rep.vars].map((v) => v.name);
      const kindLabel = (k) => t('expect.kind.' + k.replace(' ', '_'));
      const opLabel = (o) => (o === 'between' ? t('expect.op.between') : o);
      const edit1 = (label, fn) => host.commit(label, () => {
        const p = host.part(), list = (p.expects || []).map((x) => ({ ...x }));
        fn(list);
        if (list.length) p.expects = list; else delete p.expects;
      });
      const sel = (opts, value, label, cb) => {
        const s = el('select', { className: 'pc-select', 'aria-label': label });
        for (const [v, l] of opts) s.append(el('option', { value: v, selected: v === value }, l));
        s.addEventListener('change', () => cb(s.value));
        return s;
      };
      const kinds = EX.EXPECT_KINDS.map((k) => [k, kindLabel(k)]), ops = EX.EXPECT_OPS.map((o) => [o, opLabel(o)]);
      const textOf = (e, second) => (second ? (e.expr2 !== undefined ? e.expr2 : fmt(e.value2)) : (e.expr !== undefined ? e.expr : fmt(e.value)));
      const setSide = (e, second, side) => {
        const [v, x] = second ? ['value2', 'expr2'] : ['value', 'expr'];
        delete e[v]; delete e[x];
        if (side.expr !== undefined) e[x] = side.expr; else e[v] = side.value;
      };
      const valueBox = (text, label, cb) => {
        const i = el('input', { type: 'text', className: 'pc-input pc-pval', value: text, 'aria-label': label, spellcheck: false, dataset: { comma: '' } });
        complete(i);
        i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); i.blur(); } ev.stopPropagation(); });
        i.addEventListener('change', () => { const sd = EX.sideFromText(i.value, names); if (sd.error) { host.status(sd.error, true); i.value = text; return; } cb(sd); });
        return i;
      };
      const rows = (part.expects || []).map((e) => {
        const r = resOf.get(e.id);
        const state = r ? (r.ok === true ? 'ok' : r.ok === false ? 'fail' : 'nm') : 'nm';
        const stText = state === 'ok' ? '✓ ' + t('expect.ok') + (r.value !== null ? ' (' + fmt(EX.shown(+r.value)) + ')' : '') : state === 'fail' ? r.text : (r ? r.text : t('expect.nm'));
        const change = (fn) => edit1(t('expect.undo.edit'), (list) => { const x = list.find((q) => q.id === e.id); if (x) fn(x); });
        const kindSel = sel(kinds, e.kind, t('expect.kind_label'), (v) => change((x) => { x.kind = v; }));
        const opSel = sel(ops, e.op, t('expect.op_label'), (v) => change((x) => { const was = x.op; x.op = v; if (v !== '=') delete x.tol; if (v === 'between' && was !== 'between') { x.value2 = x.value !== undefined ? x.value : 0; if (x.expr !== undefined) x.expr2 = x.expr; if (x.expr2 !== undefined) delete x.value2; } if (v !== 'between') { delete x.value2; delete x.expr2; } }));
        const v1 = valueBox(textOf(e, false), t('expect.value_label'), (sd) => change((x) => setSide(x, false, sd)));
        const v2 = e.op === 'between' ? valueBox(textOf(e, true), t('expect.value2_label'), (sd) => change((x) => setSide(x, true, sd))) : null;
        const note = el('input', { type: 'text', className: 'pc-input', value: e.note || '', maxLength: EX.MAX_NOTE, placeholder: t('expect.note_label'), 'aria-label': t('expect.note_label') });
        note.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); note.blur(); } ev.stopPropagation(); });
        note.addEventListener('change', () => { if (note.value.trim() !== (e.note || '')) change((x) => { const n = note.value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, EX.MAX_NOTE); if (n) x.note = n; else delete x.note; }); });
        return el('li', { className: 'pc-expect-row' + (state === 'fail' ? ' is-error' : ''), dataset: { expect: e.id, expectState: state } },
          kindSel, opSel, v1, v2, note,
          el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', title: t('expect.delete', { what: r ? r.what : e.kind }), 'aria-label': t('expect.delete', { what: r ? r.what : e.kind }), onclick: () => edit1(t('expect.undo.delete'), (list) => { const i = list.findIndex((q) => q.id === e.id); if (i >= 0) list.splice(i, 1); }), dataset: { expectDelete: e.id } }, '×'),
          el('div', { className: state === 'fail' ? 'pc-perr' : 'pc-muted', dataset: { expectText: '' } }, stText));
      });
      const nKind = sel(kinds, 'size x', t('expect.kind_label'), () => {});
      const nOp = sel(ops, '<=', t('expect.op_label'), (v) => { nV2.hidden = v !== 'between'; });
      const nV = el('input', { type: 'text', className: 'pc-input pc-pval', 'aria-label': t('expect.value_label'), placeholder: t('expect.value_label'), spellcheck: false, dataset: { expectNewValue: '', comma: '' } });
      const nV2 = el('input', { type: 'text', className: 'pc-input pc-pval', 'aria-label': t('expect.value2_label'), placeholder: t('expect.value2_label'), spellcheck: false, hidden: true, dataset: { expectNewValue2: '', comma: '' } });
      complete(nV); complete(nV2);
      const addIt = () => {
        const a = EX.sideFromText(nV.value, names), b = nOp.value === 'between' ? EX.sideFromText(nV2.value, names) : null;
        const bad = a.error || (b && b.error);
        if (bad) { host.status(bad, true); return; }
        if ((part.expects || []).length >= EX.MAX_EXPECTS) { host.status(t('expect.max', { n: EX.MAX_EXPECTS }), true); return; }
        edit1(t('expect.undo.add'), (list) => {
          const used = new Set(list.map((q) => q.id)); let n = list.length + 1; while (used.has('e' + n)) n++;
          const e = { id: 'e' + n, kind: nKind.value, op: nOp.value };
          setSide(e, false, a); if (b) setSide(e, true, b);
          list.push(e);
        });
      };
      for (const i of [nV, nV2]) i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addIt(); } ev.stopPropagation(); });
      const atBar = part.rollback !== null && part.rollback !== undefined && part.rollback < part.features.length;
      out.push(el('div', { className: 'pc-block', dataset: { expects: '' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('expect.title')),
        el('p', { className: 'pc-muted' }, t('expect.intro')),
        rows.length ? el('ul', { className: 'pc-expect-list', dataset: { expectList: '' } }, ...rows) : el('p', { className: 'pc-muted' }, t('expect.empty')),
        atBar ? el('p', { className: 'pc-muted', dataset: { expectBar: '' } }, t('expect.bar')) : null,
        el('div', { className: 'pc-expect-new' }, nKind, nOp, nV, nV2, el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', onclick: addIt, dataset: { expectAdd: '' } }, t('expect.add'))),
        el('p', { className: 'pc-muted' }, t('expect.units'))));
    }

    // configurations
    const csvIn = el('input', { type: 'file', className: 'visually-hidden', accept: '.csv,text/csv', tabIndex: -1, 'aria-hidden': 'true', dataset: { tableFile: '' } });
    csvIn.addEventListener('change', () => { const f = csvIn.files[0]; csvIn.value = ''; if (f) importTable(f); });
    const cfg = cfgOf(), params = host.part().params, feats = host.part().features;
    const sources = cfg?.rows?.length ? paramSources(host.part()) : new Map();   // 0.16 MW.1568
    const marking = !!(host.buildPart && cfg?.rows?.length);   // MW.1760
    const prints = marking ? printsOf(host.part()) : null, wanted = [];
    let untried = 0;
    const crows = (cfg?.rows || []).map((r, i) => {
      // 0.14 MW.145: what the rules say about this row; features a rule turns off do not make it "changed"
      const res = part.rules && params ? CR.checkRow(part.rules, params, feats, r) : null;
      const broken = res ? [...res.breaches.map((b) => b.message), ...res.setBy.map((x) => t('rules.did.set', { name: x.target, value: fmt(x.value), why: CR.messageOf(x.rule) })), ...res.conflicts.map((c) => t('rules.did.conflict', { name: c.target }))] : [];
      const ruleOff = new Set(res?.off || []);
      const tried = marking ? triedState(part, r, prints, wanted) : null;   // MW.1760
      if (tried?.state === 'untried') untried++;
      const built = tried?.res;   // 0.16 MW.1123: a failed build of the row as it is now, kept for the visit
      const active = cfg.active === r.name, same = active && params && CF.rowMatches(params, r, feats.filter((f) => !ruleOff.has(f.id)), cfg);
      const nameIn = el('input', { type: 'text', className: 'pc-input pc-config-name', value: r.name, maxLength: CF.CONFIG_NAME_MAX, 'aria-label': t('configs.name_label'), dataset: { configName: r.name } });
      nameIn.addEventListener('change', () => { if (CF.cleanName(nameIn.value) !== r.name) renameRow(r, nameIn.value); });
      nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } e.stopPropagation(); });
      return el('li', { className: 'pc-prow' + (active ? ' is-active' : ''), dataset: { row: String(i), config: r.name } },
        nameIn,
        active ? el('span', { className: 'pc-config-state', dataset: { configState: same ? 'active' : 'changed' } }, t(same ? 'configs.active' : 'configs.active_changed')) : null,
        el('span', { className: 'pc-muted pc-prow-vals' + (showSources ? ' has-sources' : ''), dataset: { configOff: (r.off || []).length ? offNames(r).join(', ') : '' } }, ...rowValues(r, sources)),
        broken.length ? el('div', { className: 'pc-perr pc-rule-line', title: broken.join(' '), dataset: { configBreach: r.name } }, t('rules.row.mark', { why: [...new Set(broken)].join(' ') })) : null,
        tried?.state === 'untried' ? el('div', { className: 'pc-muted pc-rule-line', title: t('mw1760.row.untried_tip'), 'aria-label': t('mw1760.row.untried_tip'), dataset: { configUntried: r.name } }, t('mw1760.row.untried')) : null,
        built && !built.ok ? el('div', { className: 'pc-perr pc-rule-line', role: 'note', title: buildWhy(built), 'aria-label': t('cbuild.mark', { why: buildWhy(built) }), dataset: { configNoBuild: r.name } }, t('cbuild.mark', { why: buildWhy(built) })) : null,
        el('span', { className: 'pc-actions' },
          host.buildPart ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'aria-pressed': String(previewOpen.has(r.name)), onclick: () => { if (previewOpen.has(r.name)) previewOpen.delete(r.name); else previewOpen.add(r.name); render(); }, dataset: { configPreviewBtn: r.name }, title: t('cprev.title') }, t('cprev.button')) : null,
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => applyRow(r), dataset: { configApply: r.name }, title: t('configs.apply_title') }, t('configs.apply')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => saveCurrent(r.name, t('configs.undo.update', { name: r.name })), dataset: { configUpdate: r.name }, title: t('configs.update_title') }, t('configs.update')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', onclick: () => deleteRow(r), dataset: { configDelete: r.name }, title: t('configs.delete_title') }, t('configs.delete'))),
        host.buildPart && previewOpen.has(r.name) ? previewCard({ el, part, row: r, regen: host.regen?.(), build: host.buildPart, cache: previewCache, onTried: () => queueMicrotask(render) }) : null);   // 0.16 ORS4.38
    });
    if (marking) printLater(part, wanted);
    const untriedLine = untried ? el('div', { className: 'pc-actions', dataset: { configsUntried: String(untried) } },
      el('span', { className: 'pc-muted' }, t(untried === 1 ? 'mw1760.count.one' : 'mw1760.count.many', { n: untried })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: checkAll, dataset: { configsCheckAll: '' }, title: t('mw1760.check_tip') }, t('rules.check'))) : null;
    const cfgName = el('input', { type: 'text', className: 'pc-input', maxLength: CF.CONFIG_NAME_MAX, placeholder: t('configs.new_placeholder'), 'aria-label': t('configs.new_label'), dataset: { configNew: '' } });
    const saveNew = async () => { if (await saveCurrent(cfgName.value)) cfgName.value = ''; };
    cfgName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveNew(); } e.stopPropagation(); });
    // 0.14 MW.245: the table takes Ctrl+V while it has the focus (a name box keeps its own paste)
    const table = el('div', { tabIndex: 0, role: 'group', 'aria-label': t('mw245.paste.table'), dataset: { configTable: '' } }, crows.length ? el('ul', { className: 'pc-prows', dataset: { rows: '' } }, ...crows) : el('p', { className: 'pc-muted' }, t('configs.empty')));
    table.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') e.stopPropagation(); });
    table.addEventListener('paste', (e) => { if (e.target.closest('input, textarea')) return; const text = e.clipboardData?.getData('text/plain'); if (!text) return; e.preventDefault(); e.stopPropagation(); pasteRows(text); });
    // 0.16 MW.1386: the button stays where Model sizes was, and goes to its tab
    out.push(el('div', { className: 'pc-block', dataset: { msizes: '' } }, el('p', { className: 'pc-props-sub', style: 'margin:0' },
      el('button', { type: 'button', className: 'pc-linkbtn pc-msizes-head', dataset: { msizesToggle: '' }, onclick: () => { pickTab('sizes'); panel.querySelector('[data-pstabs]')?.scrollIntoView({ block: 'nearest' }); } },
        el('i', { className: 'bi bi-chevron-right', 'aria-hidden': 'true' }), ' ', t('msz.title')))));
    const sourcesTick = el('input', { type: 'checkbox', checked: showSources, dataset: { configSources: '' } });
    sourcesTick.addEventListener('change', () => {
      showSources = sourcesTick.checked;
      try { localStorage.setItem(SOURCES_KEY, showSources ? '1' : '0'); } catch { /* private window: kept until it closes */ }
      render();
    });
    out.push(el('div', { className: 'pc-block', dataset: { configs: '' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('configs.title')),
      crows.length ? el('label', { className: 'pc-cfgsrc-tick' }, sourcesTick, ' ', t('cfgsrc.show')) : null,
      untriedLine,
      table,
      el('p', { className: 'pc-muted', dataset: { configsHint: '' } }, t('configs.features_hint')),
      el('div', { className: 'pc-config-new' }, cfgName, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: saveNew, dataset: { configSave: '' } }, t('configs.save'))),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: scaledOpen, dataset: { scaledOpen: '' }, title: t('mw378.open_title') }, t('mw378.open')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: pasteButton, dataset: { configPaste: '' }, title: t('mw245.paste.tip') }, t('mw245.paste')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => csvIn.click(), dataset: { tableImport: '' }, title: t('configs.import_title') }, t('configs.import')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: exportTable, dataset: { tableExport: '' } }, t('configs.export')),
        // 0.7 W3.19: every configuration (or a chosen set) as STEP, IFC, DWG and a preview, a variants table and a library item
        host.variantPack && crows.length ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => host.variantPack(), dataset: { variantPackOpen: '' }, title: t('variants.ui.open_title') }, t('variants.ui.open')) : null,
        // 0.14 MW.157: one HTML file with a slider per size picked and STEP, 3MF and STL downloads
        host.webPage ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => host.webPage(), dataset: { webPageOpen: '' }, title: t('webpage.ui.open_title') }, t('webpage.ui.open')) : null),
      csvIn));
    out.push(rulesBlock());

    // script
    const scIn = el('input', { type: 'file', className: 'visually-hidden', accept: '.pcscript,.step,.stp,text/plain', multiple: true, tabIndex: -1, 'aria-hidden': 'true', dataset: { scriptFile: '' } });
    scIn.addEventListener('change', () => { const picked = [...scIn.files]; scIn.value = ''; if (picked.length) openScript(picked); });
    const sfIn = el('input', { type: 'file', className: 'visually-hidden', accept: '.json,application/json', tabIndex: -1, 'aria-hidden': 'true', dataset: { scriptFeatureInput: '' } });
    sfIn.addEventListener('change', () => { const f = sfIn.files[0]; sfIn.value = ''; if (f && host.scriptFeature) f.text().then((x) => host.scriptFeature.fromFile(x)); });
    out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.params.script')),
      el('p', { className: 'pc-muted' }, t('ui.params.script.note')),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: saveScript, dataset: { scriptSave: '' } }, t('ui.params.script.save')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: saveChain, dataset: { scriptChain: '' } }, t('ui.params.script.save_chain')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: saveGrammar, dataset: { grammarSave: '' } }, t('ui.params.grammar.save')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => scIn.click(), dataset: { scriptOpen: '' } }, t('ui.params.script.open')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: rec ? stopRec : startRec, dataset: { recToggle: rec ? 'stop' : 'start' } }, t(rec ? 'ui.params.record.stop' : 'ui.params.record')),
        ...(host.scriptFeature ? [   // 0.14 MW.434: a script as one step of the history
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: t('scriptfeat.add.title'), onclick: () => host.scriptFeature.add(), dataset: { scriptFeatureAdd: '' } }, t('scriptfeat.add')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => sfIn.click(), dataset: { scriptFeatureFile: '' } }, t('scriptfeat.add_file'))] : [])),
      ...recordBlock(),
      scIn, sfIn));
    if (host.scriptFeatureSaved) out.push(host.scriptFeatureSaved.block());   // 0.15 MW.605: the saved script features (buttons on the toolbar)

    // keep focus where it was (the panel re-renders after every edit); its own document: it may be in the panels window
    const a = panel.ownerDocument.activeElement;
    const all = a && panel.contains(a) ? [...panel.querySelectorAll('input, button, select')] : [];
    const i = all.indexOf(a);
    // 0.16 MW.1386: the two tabs. Your parameters is always built (the Problems list and the workspace reach into it); Model sizes only while it is open.
    const onSizes = ptabs.open === 'sizes';
    const sizes = onSizes || searching ? sizeMatches(part, words) : null;
    const strip2 = PT.tabStrip({ el, t, state: ptabs, ids: ptabIds, pick: pickTab, move: moveTab, counts: searching ? { yours: sharedShown.length + shown.length, sizes: sizes.flat.length } : null });
    const tabPanel = (name, nodes) => el('div', { role: 'tabpanel', id: ptabIds[name].panel, 'aria-labelledby': ptabIds[name].tab, hidden: ptabs.open !== name, dataset: { pstabPanel: name } }, ...nodes);
    const all2 = [strip2, tabPanel('yours', out), tabPanel('sizes', onSizes ? [
      findRow(),
      searching && sizes.flat.length ? el('p', { className: 'pc-muted pc-pfind-count', role: 'status', dataset: { findCount: '' } }, t('pfind.count', { n: sizes.flat.length, m: sizeMatches(part, []).flat.length })) : null,
      sizesBlock(sizes),
    ].filter(Boolean) : [])];
    const sel = findKept; findKept = null;   // 0.16 MW.1033: the caret stays where it was typed (taken in findRow, before the box moves into the new table)
    swapChildren(panel, all2);
    if (sel) { findBox.focus({ preventScroll: true }); try { findBox.setSelectionRange(sel[0], sel[1]); } catch { /* a search box always allows it */ } }
    else if (i >= 0) [...panel.querySelectorAll('input, button, select')][i]?.focus({ preventScroll: true });
  }

  function updateRollButtons() {
    const part = host.part();
    const n = part.features.length, b = part.rollback === null || part.rollback === undefined ? n : Math.min(part.rollback, n);
    const model = host.mode() === 'model';
    for (const btn of host.root.querySelectorAll('[data-roll]')) {
      const r = btn.dataset.roll;
      btn.disabled = !model || (r === 'back' ? b === 0 : b >= n);
    }
  }

  return { edit, setTextFrom, settleText,   // 0.16 MW.1419: the Form card sets values the way this panel does
    render, numInput, textLink, complete, dimTyped, pickDimName, startPicks, key, roll, showTab, showParam, setNozzle, get table() { return cfgOf(); } };
}
