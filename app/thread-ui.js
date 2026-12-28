/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thread-ui.js — the Design workspace's panels for threads (threads.js; 0.5 WL.29). A UI module (text through el());
 * partcraft.js hands in its state as `host` (as for rib-ui.js) and calls:
 *   panel(f, grid, out)   the Thread feature's right-panel rows (its faces are listed by partcraft.js refList)
 *   holeExtra(f, grid)    a tapped hole's "Modelled" switch and clearance
 */
import { THREAD_TABLES, THREAD_FORMS, INCH_FORMS, TAPER_FORMS, CUSTOM_FORMS, MAX_STARTS, THREAD_HANDS, THREAD_SOURCES, DEFAULT_CLEARANCE, threadDims, sizeLabel, startsOf, CHAMFER_ENDS, CHAMFER_ANGLES, chamferStart } from './threads.js';
// host.part(): the part, for its Print clearance (0.14 MW.176)
import { t } from './i18n.js';
import { readSize } from './typed-size.js';
import { parseClass, classFor, classLimits, classList } from './thread-class.js';   // 0.16 MW.1135
import { USER_SIZES } from './threads.js';   // 0.14 MW.508
import { openSizesWindow } from './thread-sizes-ui.js';

export const THREAD_TYPES = new Set(['thread']);
export const THREAD_ICONS = { thread: 'nut' };
export const THREAD_MENU = ['thread'];

const fmt3 = (v) => String(+Number(v).toFixed(3));
/** The sizes of a table form as the size list shows them: [[key, label]]. Also used by File › Standard part (0.16 MW.1171). */
export function sizeOptions(form) {
  return Object.keys(THREAD_TABLES[form]).map((k) => { const g = threadDims(form, k); const mine = USER_SIZES.get(k); if (mine && mine.form === form) return [k, t(mine.where === 'part' ? 'thread.ui.size_in_part' : 'thread.ui.size_yours', { size: k })]; return [k, form === 'photo' ? k : form === 'tr' ? sizeLabel(form, k) : form === 'bsw' || form === 'g' || form === 'r' || form === 'rc' || form === 'rp' ? t('thread.ui.size_option_tpi', { size: k, tpi: fmt3(25.4 / g.p) }) : INCH_FORMS.includes(form) ? k : t('thread.ui.size_option', { size: k, pitch: fmt3(g.p) })]; });
}

export function installThreadUI(host) {
  const { el } = host;
  const set = (f, label, fn) => host.setFeature(f.id, label, fn);
  const fmt = (v) => String(+Number(v).toFixed(3));
  const startOf = new Map();   // feature id → the last starting values seen (0.14 MW.412)
  const chamferOf = new Map();   // the same for end chamfers (0.16 MW.1455)

  /** The modelled switch and its clearance, with the line saying what it does. */
  function modelledRows(f, grid) {
    grid.push(host.check(t('thread.ui.modelled'), !!f.modelled, (v) => set(f, t('thread.ui.undo.modelled'), (g) => {
      if (v) {
        g.modelled = true;
        if (g.clearance === undefined) { g.followClearance = true; g.clearance = host.part().printClearance ?? DEFAULT_CLEARANCE; }   // 0.14 MW.176: a tapped hole's thread follows the part
      } else if (g.type === 'hole') { delete g.modelled; delete g.clearance; delete g.followClearance; } else g.modelled = false;
    })));
    if (f.modelled) {
      // a number typed here is this thread's own; "Follow the part" takes the part's Print clearance again (0.14 MW.176)
      grid.push(...host.field(t('thread.ui.clearance'), host.numInput(f.clearance ?? DEFAULT_CLEARANCE, (v) => set(f, t('thread.ui.undo.clearance'), (g) => { g.clearance = v; delete g.followClearance; }), { min: 0, max: 5, key: f.id + '.clearance' })));
      const part = host.part().printClearance;
      grid.push(host.check(t('pgap.thread.follow'), !!f.followClearance, (v) => set(f, t('thread.ui.undo.clearance'), (g) => {
        if (v) { g.followClearance = true; const p = host.part().printClearance; if (p !== undefined) g.clearance = p; } else delete g.followClearance;
      })));
      grid.push(el('span', { className: 'span pc-muted', dataset: { threadFollow: f.followClearance ? '1' : '0' } }, part === undefined ? t('pgap.thread.none') : t('pgap.thread.part', { gap: fmt(part) })));
    }
    grid.push(el('span', { className: 'span pc-muted' }, t(f.modelled ? 'thread.ui.modelled_note' : 'thread.ui.cosmetic_note')));
  }

  /** A length that may be left empty (0.14 MW.194): empty takes the shape's own proportion. */
  function optional(f, key, label, undo) {
    const i = el('input', { type: 'text', className: 'pc-input', id: `pc-thread-${key}`, value: f[key] === undefined ? '' : fmt(f[key]), placeholder: t('thread.ui.auto'), inputMode: 'decimal', autocomplete: 'off', spellcheck: false, dataset: { threadField: key } });
    i.addEventListener('change', () => {
      const typed = i.value.trim();
      if (!typed) return set(f, undo, (g) => { delete g[key]; });
      const r = readSize(/^-?\d+,\d+$/.test(typed) ? typed.replace(',', '.') : typed);
      if (!r.ok || !(r.value >= 0.01 && r.value <= 1000)) { host.status(r.ok ? t('app.input.number_from_to', { min: 0.01, max: 1000 }) : r.why); i.value = f[key] === undefined ? '' : fmt(f[key]); return undefined; }
      return set(f, undo, (g) => { g[key] = r.value; });
    });
    return host.field(label, i);
  }

  /**
   * 0.14 MW.412: the relief groove switch and, when on, its three sizes. A size left empty takes our starting value (shown as the
   * placeholder, from what was built or, before the first build, worked out from the size); typing one keeps it, clearing goes back.
   */
  function reliefRows(f, grid) {
    grid.push(host.check(t('thread.ui.relief'), !!f.relief, (v) => set(f, t('thread.ui.undo.relief'), (g) => { if (v) g.relief = {}; else delete g.relief; })));
    if (!f.relief) return;
    // the starting values come from the kernels' record (what reliefSpec made with nothing typed); the last ones are kept while a build fails
    const start = host.regen?.threads?.get?.(f.id)?.list?.[0]?.relief?.start;
    if (start) startOf.set(f.id, start);
    const shown = startOf.get(f.id);
    const fields = [['width', 'thread.ui.relief_width', 'thread.ui.undo.relief_width'], ['dia', 'thread.ui.relief_dia', 'thread.ui.undo.relief_dia'], ['radius', 'thread.ui.relief_radius', 'thread.ui.undo.relief_radius']];
    for (const [key, label, undo] of fields) {
      const typed = f.relief[key];
      const hint = shown ? fmt(shown[key]) : '';
      const i = el('input', { type: 'text', className: 'pc-input', id: `pc-thread-relief-${key}`, value: typed === undefined ? '' : fmt(typed), placeholder: hint, inputMode: 'decimal', autocomplete: 'off', spellcheck: false, dataset: { threadRelief: key } });
      i.addEventListener('change', () => {
        const text = i.value.trim();
        if (!text) return set(f, t(undo), (g) => { if (g.relief) delete g.relief[key]; });
        const r = readSize(/^-?\d+,\d+$/.test(text) ? text.replace(',', '.') : text);
        if (!r.ok || !(r.value >= 0.01 && r.value <= 1000)) { host.status(r.ok ? t('app.input.number_from_to', { min: 0.01, max: 1000 }) : r.why); i.value = typed === undefined ? '' : fmt(typed); return undefined; }
        return set(f, t(undo), (g) => { g.relief = { ...(g.relief || {}), [key]: r.value }; });
      });
      grid.push(...host.field(t(label), i));
    }
    grid.push(el('span', { className: 'span pc-muted', dataset: { threadReliefNote: '1' } }, t('thread.ui.relief_note')));
  }

  /**
   * 0.16 MW.1455: which ends of the thread are chamfered and, when any, the chamfer's size and angle. Left empty they take our
   * starting values (shown as the placeholders, worked out from the size as built).
   */
  function chamferRows(f, grid) {
    const ends = f.chamfer?.ends || '';
    grid.push(...host.field(t('thread.ui.chamfer'), host.selectInput([['', t('thread.ui.chamfer.none')], ...CHAMFER_ENDS.map((k) => [k, t('thread.ui.chamfer.' + k)])], ends, (v) => set(f, t('thread.ui.undo.chamfer'), (g) => { if (v) g.chamfer = { ...(g.chamfer || {}), ends: v }; else delete g.chamfer; }))));
    if (!f.chamfer) return;
    // from the thread as built, else from the typed size; the last one is kept while a build fails
    const x = host.regen?.threads?.get?.(f.id)?.list?.[0], typedSize = !CUSTOM_FORMS.includes(f.form) && f.size !== 'auto' ? threadDims(f.form, f.size) : null;
    if (x) chamferOf.set(f.id, chamferStart({ d: x.major, d1: x.minor, p: x.pitch }));
    const shown = chamferOf.get(f.id) || (typedSize ? chamferStart(typedSize) : null);
    for (const [key, label, undo, lo, hi] of [['size', 'thread.ui.chamfer_size', 'thread.ui.undo.chamfer_size', 0.01, 1000], ['angle', 'thread.ui.chamfer_angle', 'thread.ui.undo.chamfer_angle', ...CHAMFER_ANGLES]]) {
      const typed = f.chamfer[key];
      const i = el('input', { type: 'text', className: 'pc-input', id: `pc-thread-chamfer-${key}`, value: typed === undefined ? '' : fmt(typed), placeholder: key === 'angle' ? '45' : shown ? fmt(shown.size) : '', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, dataset: { threadChamfer: key } });
      i.addEventListener('change', () => {
        const text = i.value.trim();
        if (!text) return set(f, t(undo), (g) => { if (g.chamfer) delete g.chamfer[key]; });
        const plain = /^-?\d+,\d+$/.test(text) ? text.replace(',', '.') : text;
        const r = key === 'angle' ? { ok: Number.isFinite(Number(plain)), value: Number(plain), why: t('app.input.number_from_to', { min: lo, max: hi }) } : readSize(plain);   // an angle is in degrees, never a length unit
        if (!r.ok || !(r.value >= lo && r.value <= hi)) { host.status(r.ok ? t('app.input.number_from_to', { min: lo, max: hi }) : r.why); i.value = typed === undefined ? '' : fmt(typed); return undefined; }
        return set(f, t(undo), (g) => { if (g.chamfer) g.chamfer = { ...g.chamfer, [key]: r.value }; });
      });
      grid.push(...host.field(t(label), i));
    }
    grid.push(el('span', { className: 'span pc-muted', dataset: { threadChamferNote: '1' } }, t('thread.ui.chamfer_note')));
  }

  /** Starts, with the lead they make (from the thread as built, or the typed pitch). */
  function startRows(f, grid) {
    const n = startsOf(f);
    grid.push(...host.field(t('thread.ui.starts'), host.selectInput(Array.from({ length: MAX_STARTS }, (_, k) => [String(k + 1), String(k + 1)]), String(n), (v) => set(f, t('thread.ui.undo.starts'), (g) => { if (+v > 1) g.starts = +v; else delete g.starts; }))));
    const built = (host.regen?.threads?.get?.(f.id)?.list || []).map((x) => x.pitch).filter((p) => p > 0);
    const typed = CUSTOM_FORMS.includes(f.form) ? f.pitch : f.size !== 'auto' ? threadDims(f.form, f.size)?.p : undefined;
    const pitches = [...new Set((built.length ? built : typed ? [typed] : []).map((p) => fmt(p * n)))];
    if (pitches.length) grid.push(el('span', { className: 'span pc-muted', dataset: { threadLead: pitches.join(',') } }, t('thread.ui.lead', { lead: pitches.join(', ') })));
  }

  /** 0.16 MW.1135: the Print 90° shape's depth and flats (from what was built), our own shape, no standard. */
  function p90Rows(f, grid) {
    const built = host.regen?.threads?.get?.(f.id)?.list || [];
    const facts = [...new Set(built.map((x) => { const depth = (x.major - x.minor) / 2, p = x.pitch, groove = f.groove ?? (p + 2 * depth) / 2; return [fmt(depth), fmt(p - groove), fmt(groove - 2 * depth)].join('|'); }))];
    for (const q of facts) { const [depth, crest, root] = q.split('|'); grid.push(el('span', { className: 'span pc-muted', dataset: { threadP90Depth: depth, threadP90Crest: crest, threadP90Root: root } }, t('thread.ui.p90_facts', { depth, crest, root }))); }
    grid.push(el('span', { className: 'span pc-muted', dataset: { threadP90Note: '1' } }, t('thread.ui.p90_note')));
  }

  /** 0.16 MW.1135: Model to the class (an ISO metric thread only): the switch, the class, the limits used. */
  function classRows(f, grid) {
    grid.push(host.check(t('thread.ui.class_on'), f.toClass === true, (v) => set(f, t('thread.ui.undo.class_on'), (g) => { if (v) g.toClass = true; else { delete g.toClass; delete g.cls; } })));
    if (f.toClass !== true) return;
    const i = el('input', { type: 'text', className: 'pc-input', id: 'pc-thread-class', value: f.cls ?? '', placeholder: t('thread.ui.auto'), autocomplete: 'off', spellcheck: false, dataset: { threadField: 'cls' } });
    i.addEventListener('change', () => {
      const typed = i.value.trim();
      if (!typed) return set(f, t('thread.ui.undo.class'), (g) => { delete g.cls; });
      const c = parseClass(typed);
      if (!c) { host.status(t('thread.err.class', { cls: typed, list: classList() })); i.value = f.cls ?? ''; return undefined; }
      return set(f, t('thread.ui.undo.class'), (g) => { g.cls = c.text; });
    });
    grid.push(...host.field(t('thread.ui.class_field'), i));
    const built = host.regen?.threads?.get?.(f.id)?.list || [];
    const sides = built.length ? built.map((x) => ({ external: x.external, d: x.major, p: x.pitch, name: x.name })) : [{ external: true, d: f.size !== 'auto' ? threadDims(f.form, f.size)?.d : 0, p: f.size !== 'auto' ? threadDims(f.form, f.size)?.p : 0, name: f.size }];
    const seen = new Set();
    for (const x of sides) {
      const key = x.external + '|' + x.d + '|' + x.p; if (seen.has(key) || !(x.d > 0)) continue; seen.add(key);
      const user = USER_SIZES.get(f.size !== 'auto' ? f.size : x.name);
      const cls = classFor(f.cls ?? (user && user[x.external ? 'clsExt' : 'clsInt'] && user[x.external ? 'clsExt' : 'clsInt'] !== '-' ? user[x.external ? 'clsExt' : 'clsInt'] : x.external ? '6g' : '6H'), x.external);
      const L = cls && classLimits(x.d, x.p, cls, x.external);
      if (!L) continue;
      const r3 = (v) => String(Math.ceil(v * 1000 - 0.5 - 1e-7) / 1000), pair = (a) => a.map(r3).join('|');
      const ds = { threadClass: L.cls, threadClassKind: x.external ? 'shaft' : 'bore', threadClassPitch: pair(L.pitch), threadClassPitchMid: r3(L.mid.pitch) };
      if (x.external) Object.assign(ds, { threadClassMajor: pair(L.major), threadClassMajorMid: r3(L.mid.major) });
      else Object.assign(ds, { threadClassMinor: pair(L.minor), threadClassMinorMid: r3(L.mid.minor) });
      const vars = x.external ? { cls: L.cls, majMax: r3(L.major[0]), majMin: r3(L.major[1]), pMax: r3(L.pitch[0]), pMin: r3(L.pitch[1]), majMid: r3(L.mid.major), pMid: r3(L.mid.pitch) }
        : { cls: L.cls, minMax: r3(L.minor[0]), minMin: r3(L.minor[1]), pMax: r3(L.pitch[0]), pMin: r3(L.pitch[1]), minMid: r3(L.mid.minor), pMid: r3(L.mid.pitch) };
      grid.push(el('span', { className: 'span pc-muted', dataset: ds }, t(x.external ? 'thread.ui.class_facts_ext' : 'thread.ui.class_facts_int', vars)));
    }
    grid.push(el('span', { className: 'span pc-muted', dataset: { threadClassNote: '1' } }, t('thread.ui.class_note')));
    grid.push(el('span', { className: 'span pc-muted', dataset: { threadClassWorked: '1' } }, t('thread.ui.class_worked')));
  }

  function panel(f, grid, out) {
    grid.push(...host.field(t('thread.ui.form'), host.selectInput(THREAD_FORMS.map((k) => [k, t('thread.ui.form.' + k)]), f.form, (v) => set(f, t('thread.ui.undo.form'), (g) => {
      g.form = v; g.size = 'auto';
      delete g.depth; delete g.groove; delete g.flipFlank;
      if (v !== 'iso') { delete g.toClass; delete g.cls; }
      if (!CUSTOM_FORMS.includes(v)) delete g.pitch;
    }))));
    if (CUSTOM_FORMS.includes(f.form)) {
      grid.push(...optional(f, 'pitch', t('thread.ui.pitch'), t('thread.ui.undo.pitch')));
      grid.push(...optional(f, 'depth', t('thread.ui.depth'), t('thread.ui.undo.depth')));
      grid.push(...optional(f, 'groove', t('thread.ui.groove'), t('thread.ui.undo.groove')));
      grid.push(el('span', { className: 'span pc-muted' }, t('thread.ui.custom_note')));
      if (f.form === 'p90') p90Rows(f, grid);
      if (f.form === 'buttress') grid.push(host.check(t('thread.ui.flip_flank'), !!f.flipFlank, (v) => set(f, t('thread.ui.undo.flip_flank'), (g) => { if (v) g.flipFlank = true; else delete g.flipFlank; })));
    } else {
      const sizes = sizeOptions(f.form);
      if (f.size !== 'auto' && threadDims(f.form, f.size) && !sizes.some(([k]) => k === f.size)) sizes.push([f.size, f.size]);   // 0.16 MW.1171: a fine metric size from a standard part
      grid.push(...host.field(t('thread.ui.size'), host.selectInput([['auto', t('thread.ui.size_auto')], ...sizes], f.size, (v) => set(f, t('thread.ui.undo.size'), (g) => {
        g.size = v;
        const mine = USER_SIZES.get(v);   // 0.14 MW.508: a size of your own brings its starts
        if (mine && mine.form === g.form && mine.starts > 1) g.starts = mine.starts;
      }))));
      grid.push(el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc span', dataset: { threadYourSizes: '' }, onclick: () => openSizesWindow(host) }, t('thread.sizes.ui.button')));
      // Fit to the face: the size it picked is the one its callout starts with
      const builtCallout = host.regen?.threads?.get?.(f.id)?.callout || '';
      const mine = f.size === 'auto' ? [...USER_SIZES.values()].find((e) => e.form === f.form && builtCallout.startsWith(e.name + ' - ')) : USER_SIZES.get(f.size);
      if (mine && mine.form === f.form) grid.push(el('span', { className: 'span pc-muted', dataset: { threadSizeWhere: mine.where } }, t(mine.where === 'part' ? 'thread.sizes.ui.in_part_only' : 'thread.sizes.ui.in_part_and_list', { size: mine.name }) + (mine.note ? ' — ' + mine.note : '')));
    }
    if (TAPER_FORMS.includes(f.form)) {   // 0.15 MW.761: the diameters at the thread's start, and which way they go from there
      const built = (host.regen?.threads?.get?.(f.id)?.list || []).filter((x) => x.major > 0);
      const pairs = [...new Set(built.map((x) => fmt(x.major) + '|' + fmt(x.minor)))];
      for (const pair of pairs) { const [major, minor] = pair.split('|'); grid.push(el('span', { className: 'span pc-muted', dataset: { threadStart: major, threadStartMinor: minor } }, t('thread.ui.start_dia', { major, minor }))); }
      grid.push(el('span', { className: 'span pc-muted', dataset: { threadTaper: '1' } }, t('thread.ui.taper_note')));
    }
    if (f.form === 'g' || f.form === 'rp') {   // 0.15 MW.730 (rp MW.1754): the size's name is not a diameter, so the diameter to turn or bore to is shown
      const built = (host.regen?.threads?.get?.(f.id)?.list || []).map((x) => x.minor).filter((v) => v > 0);
      const minors = [...new Set((built.length ? built : f.size !== 'auto' ? [threadDims(f.form, f.size).d1] : []).map(fmt))];
      if (minors.length) grid.push(el('span', { className: 'span pc-muted', dataset: { threadMinor: minors.join(',') } }, t('thread.ui.minor', { d: minors.join(', ') })));
    }
    startRows(f, grid);
    grid.push(host.check(t('thread.ui.full'), f.length === null, (v) => set(f, t('thread.ui.undo.length'), (g) => { g.length = v ? null : 10; })));
    if (f.length !== null) grid.push(...host.field(t('thread.ui.length'), host.numInput(f.length, (v) => set(f, t('thread.ui.undo.length'), (g) => { g.length = v; }), { min: 1e-3, key: f.id + '.length' })));
    grid.push(host.check(t('thread.ui.flip'), f.flip, (v) => set(f, t('thread.ui.undo.flip'), (g) => { g.flip = v; })));
    grid.push(...host.field(t('thread.ui.hand'), host.selectInput(THREAD_HANDS.map((k) => [k, t('thread.ui.hand.' + k)]), f.hand, (v) => set(f, t('thread.ui.undo.hand'), (g) => { g.hand = v; }))));
    reliefRows(f, grid);
    chamferRows(f, grid);
    modelledRows(f, grid);
    if (f.form === 'iso') classRows(f, grid);
    if (f.modelled && (f.form === 'sq' || f.form === 'buttress')) grid.push(el('span', { className: 'span pc-muted' }, t('thread.ui.axial_note')));
    // what was built: each face's callout
    const th = host.regen?.threads?.get?.(f.id);
    if (th) for (const c of th.callouts || []) grid.push(el('span', { className: 'span' }, (c.count > 1 ? c.count + '× ' : '') + c.callout));
    grid.push(el('span', { className: 'span pc-muted' }, THREAD_SOURCES[f.form]));
    out.push(el('div', { className: 'pc-props' }, ...grid));
    grid.length = 0;
  }

  function holeExtra(f, grid) {
    if (f.type !== 'hole' || f.kind !== 'tapped') return;
    modelledRows(f, grid);
  }

  return { panel, holeExtra };
}
