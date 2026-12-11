/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * version-tools.js — 0.14 MW.398: an assistant offers two to four versions of the open part and the person picks one (DOM-free).
 * The window (agents.js) and the headless CLI (tools/cli/headless/tools.mjs) call the same `exec`. Every version is built on a
 * copy by param-sweep.js (runSweep, the equations and rules applied as for a configuration), one after another; the open part is
 * not changed and no undo step is made. Only the person's click on "Use this one" applies a version (applyVersion).
 *
 *   VERSION_TOOL_DEFS: [{ name, group: 'read'|'edit', untrusted, title, description, inputSchema, exec(ctx, args, client) }]
 *   ctx = { part(), built(): Promise, build(part): Promise<regen>, massProps?(part), store?, check?() }
 *       store: the offer store of a window with a card (createOfferStore); without it (headless) there is nobody to pick.
 *   createOfferStore() → { current(), open(offer), close(why), subscribe(fn), pick(i, ctx) … } — the one offer, replaced by the next.
 *
 * Version names are words from the assistant: cleaned, cut to a length, shown as text and never acted on.
 */
import { runSweep, sweepable, sweepVariant } from './param-sweep.js';
import { compute, formatNumber } from './expr.js';
import { evaluateVars } from './params.js';

export const VERSIONS_MIN = 2, VERSIONS_MAX = 4, NAME_MAX = 40;
const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const tidy = (x) => Number(x.toPrecision(12));

/** A name from the assistant: no control characters, one space between words, at most NAME_MAX characters. */
export function cleanName(raw, fallback) {
  const s = String(raw ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return s || fallback;
}

/** The numbers a version asks for, checked against the part: → [{ name, values: { <parameter>: number } }] or throws a plain sentence. */
export function checkVersions(part, versions) {
  if (!Array.isArray(versions) || versions.length < VERSIONS_MIN) bad('Offer at least two versions: one version is not a choice.');
  if (versions.length > VERSIONS_MAX) bad('Offer at most four versions: ' + versions.length + ' do not fit side by side.');
  const may = new Set(sweepable(part.params).map((v) => v.name));
  const all = new Map((part.params?.vars || []).map((v) => [v.name, v]));
  const now = part.params ? evaluateVars(part.params).values : new Map();
  const scope = Object.fromEntries(now);
  const used = new Set();
  return versions.map((v, i) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) bad('Version ' + (i + 1) + ' needs a name and values.');
    const entries = Object.entries(v.values && typeof v.values === 'object' && !Array.isArray(v.values) ? v.values : {});
    if (!entries.length) bad('Version ' + (i + 1) + ' sets no parameter: give it at least one value that differs from the part.');
    if (entries.length > 20) bad('Version ' + (i + 1) + ' sets more than 20 parameters.');
    const values = {};
    for (const [k, raw] of entries) {
      if (!all.has(k)) bad('There is no parameter "' + k.slice(0, 60) + '". params_list shows the parameters.');
      if (!may.has(k)) bad('The parameter "' + k + '" follows other parameters (it is a formula), so a version cannot set it. Set the ones it uses.');
      let n;
      if (typeof raw === 'number') n = raw;
      else if (typeof raw === 'string' && raw.trim() && raw.length <= 200) { const r = compute(raw.trim(), scope); if (!r.ok) bad('The value "' + raw.slice(0, 60) + '" for ' + k + ' is not a number or an expression: ' + r.error); n = r.value; }
      else bad('The value for ' + k + ' must be a number or an expression.');
      if (!Number.isFinite(n) || Math.abs(n) > 1e9) bad('The value for ' + k + ' is not a usable number.');
      values[k] = tidy(n);
    }
    let name = cleanName(v.name, 'Version ' + (i + 1));
    for (let k = 2; used.has(name.toLowerCase()); k++) name = cleanName(name, '').slice(0, NAME_MAX - 4) + ' (' + k + ')';
    used.add(name.toLowerCase());
    return { name, values };
  });
}

/** What a built row says to the assistant: the numbers, in mm, mm³ and g. */
const rowOut = (v, r, id) => ({ id, name: v.name, values: r.values, ok: r.ok, ...(r.ok ? {} : { failing_feature: r.feature || null, message: r.message }),
  ...(r.ok ? { size_mm: { x: r.sizeX, y: r.sizeY, z: r.sizeZ }, volume_mm3: r.volume, mass_g: r.mass } : {}), ...(r.adjusted ? { adjusted: r.adjusted } : {}) });

/**
 * The one open offer of a window. offer = { id, by, state: 'building'|'waiting'|'picked'|'closed', why, picked, versions: [{ name, values, asked,
 * result }], total, sig, signal }. `why` of a closed offer: 'closed' (the person closed it), 'edited', 'replaced'.
 */
export function createOfferStore() {
  let cur = null, serial = 0;
  const subs = new Set();
  const tell = () => { for (const f of [...subs]) { try { f(cur); } catch { /* a listener's fault is its own */ } } };
  const store = {
    current: () => cur,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    open(o) {
      if (cur && (cur.state === 'building' || cur.state === 'waiting')) { cur.state = 'closed'; cur.why = 'replaced'; cur.signal.aborted = true; }
      cur = { id: 'o' + (++serial), state: 'building', why: '', picked: null, signal: { aborted: false }, ...o };
      tell();
      return cur;
    },
    update() { tell(); },
    /** The person closed the card, or the part changed under it. */
    close(why = 'closed') {
      if (!cur || (cur.state !== 'building' && cur.state !== 'waiting')) return;
      cur.state = 'closed'; cur.why = why; cur.signal.aborted = true; tell();
    },
    finished() { if (cur && cur.state === 'building') { cur.state = 'waiting'; tell(); } },
    /** The part changed since the offer was built → close it. `sig` is the window's signature of the part now. */
    stale(sig) { if (cur && (cur.state === 'building' || cur.state === 'waiting') && sig !== cur.sig) store.close('edited'); },
    picked(i) { if (cur && cur.state === 'waiting') { cur.state = 'picked'; cur.picked = cur.versions[i].name; cur.pickedIndex = i; tell(); } },
  };
  return store;
}

/**
 * Put a version's values into `part` as the tile was built (rules and equations applied; the configuration is kept as it is).
 * Mutates `part`: call it inside the window's one commit. → { ok: true } | { ok: false, error }. Try it on a copy first.
 */
export function applyVersion(part, values) {
  const ap = sweepVariant(part, values);
  if (ap.refused.length) return { ok: false, error: ap.refused.join(' ') };
  if (ap.errors.length) return { ok: false, error: ap.errors.join('; ') };
  const keep = part.configs;
  Object.assign(part, ap.part);
  if (keep) part.configs = keep; else delete part.configs;
  return { ok: true };
}

const stateOf = (o) => (!o ? { state: 'none', message: 'No versions have been offered yet. versions_propose offers two to four.' }
  : o.state === 'closed' ? { state: 'closed', picked: null, offer: o.id, message: o.why === 'edited' ? 'The part was changed while the versions were offered, so the offer was closed; nothing was picked.'
    : o.why === 'replaced' ? 'A newer offer replaced this one; nothing was picked.' : 'The person closed the offer without picking one; the part is as it was.' }
    : o.state === 'picked' ? { state: 'picked', picked: o.picked, offer: o.id, message: 'The person picked "' + o.picked + '" and its values are in the part.' }
      : { state: o.state === 'building' ? 'building' : 'waiting', picked: null, offer: o.id, message: 'The person has not picked yet.' });

export const VERSION_TOOL_DEFS = [
  { name: 'versions_propose', group: 'edit', untrusted: false, title: 'Offer two to four versions of the part',
    description: 'Offer two to four versions of the part, each with other values of its parameters. They are built on copies one after another and shown to the person side by side as tiles (picture, the values that differ, size, volume, mass); the person picks one or none. The part is NOT changed and no undo step is made: only the person\'s click on "Use this one" applies a version. Returns, per version, its name, the values it ended with, whether it built (or the failing feature and message), size in mm, volume in mm³ and mass in g (null without a material). A new offer replaces the one before. Only parameters that hold a plain number can be set (not formulas). versions_picked tells what the person did. This tool returns when the versions are built, not when the person has picked.',
    inputSchema: obj({ versions: { type: 'array', description: 'Two to four versions (fewer or more is refused in words).',
      items: obj({ name: { type: 'string', maxLength: 200, description: 'A short name shown on the tile.' },
        values: { type: 'object', minProperties: 1, maxProperties: 20, additionalProperties: { type: ['number', 'string'] }, description: 'Parameter name → a number or an expression ("width * 2") in the part\'s own units.' } }, ['name', 'values']) } }, ['versions']),
    exec: async (ctx, a, client) => {
      ctx.check?.();
      await ctx.built();
      const part = ctx.part();
      const list = checkVersions(part, a.versions);
      const by = String(client || '').trim().slice(0, 60) || 'Assistant';
      const store = ctx.store || null;
      const offer = store ? store.open({ by, total: list.length, sig: ctx.sig ? ctx.sig() : null, versions: list.map((v) => ({ name: v.name, values: {}, asked: v.values, result: null })) }) : { signal: { aborted: false }, versions: [] };
      const { results } = await runSweep(part, list.map((v) => v.values), { build: ctx.build, massProps: ctx.massProps, signal: offer.signal,
        onRow: async (res, i) => { if (store) { offer.versions[i].result = res; offer.versions[i].values = res.values; store.update(); } } });
      if (store && offer.state === 'building') store.finished();
      const out = results.map((r, i) => rowOut(list[i], r, 'v' + (i + 1)));
      return { offer: store ? offer.id : null, offered_by: by, undo_step_made: false, part_changed: false,
        built: out.length, versions: out, ...(store ? { state: stateOf(offer).state } : { note: 'This session has no window with tiles: the table is the whole answer and nobody can pick.' }),
        next: 'versions_picked says what the person did; the part changes only when they pick.' };
    } },
  { name: 'versions_picked', group: 'read', untrusted: false, title: 'What the person did with the offered versions',
    description: 'The state of the open offer from versions_propose: waiting (the person has not picked), picked (and which name; its values are then in the part), or closed with none picked (the person closed it, the part was edited meanwhile, or a newer offer replaced it). Changes nothing.',
    inputSchema: obj({}),
    exec: async (ctx) => {
      if (!ctx.store) return { state: 'no_window', picked: null, message: 'There is nobody to pick here: this session has no window with tiles.' };
      if (ctx.sig) ctx.store.stale(ctx.sig());
      return stateOf(ctx.store.current());
    } },
];

export const fmtValues = (values) => Object.entries(values).map(([k, v]) => k + ' ' + formatNumber(v)).join(', ');
