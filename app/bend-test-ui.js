/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bend-test-ui.js — MW.1636: the Bend test window over bend-test.js. A strip's sizes and load, a drawing of the set-up, the checks with
 * pass or the reason, the bend to expect, the bend measured, the stiffness worked out and "Save to my material". Sizes are typed and shown
 * in the part's units; the module works in mm, N, MPa.
 *
 *   openBendTest({ root, ask, onSaved, status, material?, save?, partMaterial? }) → resolves when the window is closed
 *     material  { name, lib: library title or null, card }: the card it was opened from (My materials); it is then fixed
 *     save      async (cardChanged) → true when written: My materials saves through its own Save
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { MATERIALS } from './materials.js';
import * as OM from './own-materials.js';
import * as PU from './part-units.js';
import { checkBendTest, LIMIT_DEFAULTS, readLimits } from './bend-test.js';
import { bendWords as w } from './bend-test-words.js';

const LIMIT_STORE = 'partcraft.bendtest.limits';
const sig = (v, n = 4) => String(Number(v.toPrecision(n)));
const typed = (s) => { const x = String(s).trim().replace(/^(\d*)[,.](\d*)$/, '$1.$2'); return x === '' ? undefined : Number(x); };

function keptLimits() {
  try { return readLimits(JSON.parse(localStorage.getItem(LIMIT_STORE) || 'null')); } catch { return { ...LIMIT_DEFAULTS }; }
}
function keepLimits(l) {
  try {
    const own = Object.fromEntries(Object.entries(l).filter(([k, v]) => v !== LIMIT_DEFAULTS[k]));
    if (Object.keys(own).length) localStorage.setItem(LIMIT_STORE, JSON.stringify(own)); else localStorage.removeItem(LIMIT_STORE);
  } catch { /* private window: not kept */ }
}

/** The card with the measured stiffness written to the value the studies use, and the test noted as its source. */
export function withStiffness(card, E, source) {
  const key = card.E2 !== undefined && card.use === 'across' ? 'E2' : 'E';
  return OM.readCard({ ...card, [key]: Number(E.toPrecision(5)), src: { ...(card.src || {}), [key]: source } });
}

/** Write a card that was chosen in this window (not opened from My materials). → true when written. */
async function writeCard(target, card, ask) {
  if (target.lib) {
    const lib = OM.shelfLib(target.lib.key);
    if (!lib) return false;
    const askFile = async (kind) => !!ask && (await ask({ title: w('bendtest.title'), text: t('mat.lib.' + kind + '_q', { file: OM.fileTitle(lib) }),
      buttons: [['cancel', t('mat.lib.leave'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mat.lib.write'), 'pc-btn btn-plot btn-xs-cc is-primary']] })) === 'ok';
    const r = await OM.writeLibrary(OM.shelfDir(lib.dir).folder, lib.file, { card, was: target.name, seen: lib.text, ask: askFile });
    return r.ok;
  }
  return OM.saveCards(OM.putCard(OM.loadCards(), card, target.name));
}

export function openBendTest({ root = document.body, ask = null, onSaved = () => {}, status = () => {}, material = null, save = null, partMaterial = null } = {}) {
  return new Promise((done) => {
    const inches = PU.isImperial();
    const unitMark = PU.current()?.unit === 'ftin' ? 'in' : PU.markOf() || 'mm';
    const per = PU.current()?.unit === 'ftin' ? 25.4 : PU.perUnit();
    const len = (mm) => sig(mm / per) + ' ' + unitMark;
    /** A typed size → mm; NaN when it is no length, undefined when the box is empty. */
    const readLen = (text) => { if (!String(text).trim()) return undefined; const r = PU.read(String(text).replace(/(\d),(\d)/g, '$1.$2')); return r.ok ? r.value : NaN; };
    let limits = keptLimits();
    let result = null;

    const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-bend-h', dataset: { bendTest: '1' } });
    const say = el('p', { className: 'pc-note', role: 'status', 'aria-live': 'polite', dataset: { bendMsg: '1' } });
    const F = {};
    const input = (name, value = '') => (F[name] = el('input', { type: 'text', className: 'pc-input', inputMode: 'decimal', value, autocomplete: 'off', dataset: { bend: name } }));
    const row = (label, ...kids) => el('div', { className: 'pc-mym-row' }, el('label', { className: 'k' }, label), ...kids);
    const sizeRow = (name, value) => { const i = input(name, value); const label = w('bendtest.field.' + name, { unit: unitMark }); i.setAttribute('aria-label', label); return row(label, i); };

    /* ---- the material: fixed when opened from a card, else a pick of own cards, library cards and built-in ones ---- */
    const picks = new Map([['', null]]);
    const matSel = el('select', { className: 'pc-select', dataset: { bend: 'material' }, 'aria-label': w('bendtest.field.material') }, el('option', { value: '' }, w('bendtest.material.none')));
    const addPick = (key, label, entry) => { picks.set(key, entry); matSel.append(el('option', { value: key }, label)); };
    if (material) addPick('given', material.name, { own: true, name: material.card.name, lib: material.lib, card: material.card });
    else {
      OM.loadCards().forEach((c, i) => addPick('c' + i, c.name, { own: true, name: c.name, lib: null, card: c }));
      OM.shelf.libs.forEach((l, li) => l.cards.forEach((c, i) => addPick('l' + li + ':' + i, c.name + ' · ' + OM.libTitle(l), { own: true, name: c.name, lib: l, card: c })));
      for (const m of MATERIALS) addPick('b:' + m.id, m.name, { own: false, name: m.name, card: m });
    }
    if (material) { matSel.value = 'given'; matSel.disabled = true; }
    else if (partMaterial) {
      const own = partMaterial.card;
      const hit = [...picks].find(([, p]) => p && (own ? p.own && OM.sameName(p.name, own.name) : p.name === partMaterial.name));
      if (hit) matSel.value = hit[0];
    }
    const chosen = () => picks.get(matSel.value) || null;
    const matValues = () => { const p = chosen(); if (!p) return undefined; const c = p.card; return { E: p.own ? OM.studiedE(c) : c.E, yield: c.yield, density: c.density }; };

    /* ---- load ---- */
    const loadIn = input('load', inches ? '0.1' : '50');
    loadIn.setAttribute('aria-label', w('bendtest.field.load'));
    const loadUnit = el('select', { className: 'pc-select', dataset: { bend: 'loadUnit' }, 'aria-label': w('bendtest.field.load_unit') },
      ...['g', 'kg', 'lb', 'N', 'lbf'].map((u) => el('option', { value: u }, u)));
    loadUnit.value = inches ? 'lb' : 'g';
    const load = () => { const v = typed(loadIn.value); return ['g', 'kg', 'lb'].includes(loadUnit.value) ? { mass: v, unit: loadUnit.value } : { force: v, unit: loadUnit.value }; };

    /* ---- the drawing (not to scale): the clamp, the strip, the load ---- */
    const NS = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; return n; };
    const drawing = svg('svg', { viewBox: '0 0 420 132', width: '100%', role: 'img', 'aria-label': w('bendtest.draw.label'), style: 'max-width:420px;color:inherit', 'data-bend-draw': '1' });
    function draw(mm) {
      const v = (k) => (Number.isFinite(mm[k]) && mm[k] > 0 ? len(mm[k]) : '…');
      const line = { stroke: 'currentColor', 'stroke-width': '1', fill: 'none' };
      const words = (x, y, s, anchor = 'middle') => svg('text', { x, y, 'text-anchor': anchor, 'font-size': '12', fill: 'currentColor' }, s);
      const f = loadIn.value.trim() ? loadIn.value.trim() + ' ' + loadUnit.value : '…';
      drawing.replaceChildren(
        svg('rect', { x: 20, y: 30, width: 80, height: 20, fill: 'currentColor', 'fill-opacity': '0.18', ...line }),
        svg('rect', { x: 20, y: 58, width: 80, height: 20, fill: 'currentColor', 'fill-opacity': '0.18', ...line }),
        svg('rect', { x: 20, y: 50, width: 330, height: 8, fill: '#2a6fdb', 'fill-opacity': '0.55', stroke: '#2a6fdb' }),
        svg('path', { d: 'M350 58 v22 m-5 -7 l5 7 l5 -7', ...line, 'stroke-width': '2' }),
        svg('path', { d: 'M20 100 h80 M100 100 h250 M20 94 v12 M100 94 v12 M350 94 v12', ...line }),
        words(60, 22, w('bendtest.draw.clamp')),
        words(60, 118, w('bendtest.draw.clamped', { v: v('clamped') })),
        words(225, 118, w('bendtest.draw.free', { v: v('free') })),
        words(225, 40, w('bendtest.draw.section', { w: v('width'), t: v('thickness') })),
        words(345, 92, w('bendtest.draw.load', { v: f }), 'end'));
    }

    /* ---- results ---- */
    const expected = el('p', { dataset: { bendExpected: '1' }, style: 'font-weight:600;margin:6px 0 0' });
    const facts = el('p', { className: 'pc-note', dataset: { bendFacts: '1' } });
    const summary = el('p', { className: 'pc-note', role: 'status', dataset: { bendSummary: '1' } });
    const checks = el('ul', { style: 'list-style:none;padding-left:0;margin:0', dataset: { bendChecks: '1' } });
    const stiff = el('div', { dataset: { bendStiffness: '1' } });
    const saveBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { bendSave: '1' }, disabled: true, onclick: () => doSave() }, w('bendtest.save'));
    const saveNote = el('p', { className: 'pc-note', dataset: { bendSaveNote: '1' } });

    const valueText = (c) => {
      if (c.value === null) return '';
      if (c.id === 'length' || c.id === 'clamp') return w('bendtest.value.ratio', { v: sig(c.value, 3), limit: sig(c.limit) });
      if (c.id === 'width') return w('bendtest.value.ratio_max', { v: sig(c.value, 3), limit: sig(c.limit) });
      if (c.id === 'readable') return w('bendtest.value.length_min', { v: len(c.value), limit: len(c.limit) });
      return w('bendtest.value.percent_max', { v: sig(c.value * 100, 3), limit: sig(c.limit * 100) });
    };
    const STATE = { true: ['pass', '#1b7f3b', 'bi-check-circle'], false: ['fail', '#b00020', 'bi-x-circle'], null: ['skip', '#8a6d00', 'bi-dash-circle'] };
    function showChecks(list) {
      checks.replaceChildren(...list.map((c) => {
        const [state, color, icon] = STATE[String(c.ok)];
        return el('li', { dataset: { bendCheck: c.id, bendState: state }, style: 'margin:0 0 6px' },
          el('span', { style: 'color:' + color + ';font-weight:600' }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }), ' ' + w('bendtest.state.' + state) + ': '),
          el('span', {}, w('bendtest.check.' + c.id)),
          ...(c.value === null ? [] : [el('span', { className: 'pc-note' }, ' — ' + valueText(c))]),
          ...(c.why ? [el('div', { className: 'pc-note', dataset: { bendWhy: c.id } }, c.why)] : []));
      }));
    }

    function update() {
      const mm = { width: readLen(F.width.value), thickness: readLen(F.thickness.value), free: readLen(F.free.value), clamped: readLen(F.clamped.value) };
      const measured = readLen(F.measured.value);
      draw(mm);
      result = null; stiff.replaceChildren(); saveBtn.disabled = true; saveNote.textContent = '';
      say.textContent = ''; say.style.color = '';
      const clear = (text, bad) => { expected.textContent = ''; facts.textContent = ''; summary.textContent = ''; checks.replaceChildren(); say.textContent = text; say.style.color = bad ? '#b00020' : ''; };
      if (Object.values(mm).some((v) => v === undefined) || !loadIn.value.trim()) return clear(w('bendtest.need_input'), false);
      const input_ = { ...mm, unit: 'mm', load: load(), material: matValues(), limits };
      try {
        result = checkBendTest(input_);
        if (measured !== undefined) result = checkBendTest({ ...input_, measured });
      } catch (e) {
        if (!result) return clear(e.message, true);
        say.textContent = e.message; say.style.color = '#b00020';   // the set-up is fine, the measured bend is not
      }
      expected.textContent = result.expected_bend_mm === null ? w('bendtest.expected.none') : w('bendtest.expected', { v: len(result.expected_bend_mm) });
      const dash = '—';
      facts.textContent = w('bendtest.facts', { stress: sig(result.stress_MPa, 3) + ' MPa', strain: result.strain === null ? dash : sig(result.strain * 100, 3) + ' %', self: result.self_bend_mm === null ? dash : len(result.self_bend_mm) });
      showChecks(result.checks);
      const failed = result.checks.filter((c) => c.ok === false).length, skipped = result.checks.filter((c) => c.ok === null).length;
      summary.textContent = !failed && !skipped ? w('bendtest.all_pass') : [failed ? w('bendtest.some_fail', { n: failed, total: result.checks.length }) : '', skipped ? w('bendtest.some_skip', { n: skipped }) : ''].filter(Boolean).join(' ');
      if (result.stiffness_MPa === undefined) return;
      const p = chosen(), E = result.stiffness_MPa;
      const diff = result.difference_percent;
      stiff.append(el('p', { style: 'font-weight:600;margin:6px 0 0', dataset: { bendE: String(E) } }, w('bendtest.result.E', { v: sig(E) })));
      if (result.listed_MPa !== undefined) stiff.append(el('p', { className: 'pc-note', dataset: { bendListed: '1' } },
        Math.abs(diff) < 0.05 ? w('bendtest.result.same', { v: sig(result.listed_MPa, 6) }) : w('bendtest.result.listed', { v: sig(result.listed_MPa, 6), d: sig(Math.abs(diff), 3), way: w(diff > 0 ? 'bendtest.way.higher' : 'bendtest.way.lower') })));
      if (failed) stiff.append(el('p', { className: 'pc-note', style: 'color:#b00020', dataset: { bendDoubt: '1' } }, w('bendtest.result.doubt')));
      if (!p?.own) { saveNote.textContent = w('bendtest.save.builtin'); return; }
      if (p.card.E2 !== undefined) stiff.append(el('p', { className: 'pc-note' }, w('bendtest.result.direction', { dir: t('mat.own.dir.' + (p.card.use === 'across' ? 'across' : 'along')) })));
      saveBtn.disabled = false;
    }

    let saving = false;
    async function doSave() {
      const p = chosen();
      if (saving || !p?.own || !result?.stiffness_MPa) return;
      const s = result.size_mm, failed = result.checks.filter((c) => c.ok === false).length;
      const source = w('bendtest.source', { date: new Date().toISOString().slice(0, 10), w: sig(s.width), t: sig(s.thickness), free: sig(s.free), clamped: sig(s.clamped), load: sig(result.load_N), bend: sig(result.measured_bend_mm), doubt: failed ? w('bendtest.source.doubt', { n: failed }) : '' }).slice(0, 300);
      let card;
      try { card = withStiffness(p.card, result.stiffness_MPa, source); } catch { say.textContent = w('bendtest.save.range'); say.style.color = '#b00020'; return; }
      saving = true; saveBtn.disabled = true;
      try {
        const ok = save ? await save(card) : await writeCard(p, card, ask);
        if (!ok) { say.textContent = w('bendtest.save.failed'); say.style.color = '#b00020'; return; }
        const before = p.card;
        p.card = card;
        const words = w('bendtest.save.saved', { name: card.name, v: sig(OM.studiedE(card), 5) });
        if (!save) await onSaved(card, p.name, before);
        update(); say.textContent = words; status(words);
      } catch (e) { say.textContent = e.message; say.style.color = '#b00020'; } finally { saving = false; if (result?.stiffness_MPa) saveBtn.disabled = false; }
    }

    /* ---- limits, behind a header whose caret is on the right ---- */
    const limitBox = el('div', { hidden: true, dataset: { bendLimitBox: '1' } });
    const limitCaret = el('i', { className: 'bi bi-chevron-up', 'aria-hidden': 'true' });
    const limitHead = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', style: 'display:flex;width:100%;justify-content:space-between', 'aria-expanded': 'false', dataset: { bendLimits: '1' } },
      el('span', {}, w('bendtest.limits')), limitCaret);
    limitHead.addEventListener('click', () => {
      limitBox.hidden = !limitBox.hidden;
      limitHead.setAttribute('aria-expanded', String(!limitBox.hidden));
      limitCaret.className = 'bi ' + (limitBox.hidden ? 'bi-chevron-up' : 'bi-chevron-down');
    });
    function paintLimits() {
      limitBox.replaceChildren(el('p', { className: 'pc-note' }, w('bendtest.limits.note')),
        ...Object.keys(LIMIT_DEFAULTS).map((k) => {
          const i = el('input', { type: 'text', className: 'pc-input', inputMode: 'decimal', value: String(limits[k]), style: 'width:6rem', 'aria-label': w('bendtest.limit.' + k), dataset: { bendLimit: k } });
          i.addEventListener('change', () => {
            const v = typed(i.value);
            if (Number.isFinite(v) && v > 0) { limits = { ...limits, [k]: v }; keepLimits(limits); update(); }
            else { i.value = String(limits[k]); say.textContent = w('bendtest.err.limit'); say.style.color = '#b00020'; }
          });
          return el('div', {}, row(w('bendtest.limit.' + k), i), el('p', { className: 'pc-note' }, w('bendtest.limit.why.' + k)));
        }),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { bendReset: '1' }, onclick: () => { limits = { ...LIMIT_DEFAULTS }; keepLimits(limits); paintLimits(); update(); } }, w('bendtest.limits.reset')));
    }

    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-bend-h' }, w('bendtest.title'))),
      el('div', { className: 'pc-dialog-text' },
        el('p', { className: 'pc-note' }, w('bendtest.intro')),
        el('div', { className: 'pc-props' },
          row(w('bendtest.field.material'), matSel),
          sizeRow('width'), sizeRow('thickness'), sizeRow('free'), sizeRow('clamped', sig(30 / per, 3)),
          row(w('bendtest.field.load'), loadIn, loadUnit),
          el('p', { className: 'pc-note' }, w('bendtest.field.load_note'))),
        drawing, expected, facts,
        el('p', { className: 'pc-props-sub' }, w('bendtest.checks.title')), summary, checks,
        el('div', { className: 'pc-props' }, sizeRow('measured'), el('p', { className: 'pc-note' }, w('bendtest.field.measured_note'))),
        stiff, saveNote, limitHead, limitBox, say),
      el('div', { className: 'pc-dialog-foot' }, saveBtn, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { bendClose: '1' }, onclick: () => dlg.close() }, t('app.btn.done'))));
    for (const n of Object.values(F)) n.addEventListener('input', update);
    matSel.addEventListener('change', update);
    loadUnit.addEventListener('change', update);
    dlg.addEventListener('close', () => { dlg.remove(); done(); });
    paintLimits();
    root.append(dlg); dlg.showModal(); update();
  });
}

/** The command search entry (also found by the typed word BENDTEST). */
export function offerBendTest(open) {
  const reg = () => window.ccPalette?.register?.([{ id: 'partcraft-bend-test', label: w('bendtest.title'), group: w('bendtest.group'), keywords: w('bendtest.keywords'), run: open }]);
  if (window.ccPalette) reg(); else window.addEventListener('load', reg);
}
