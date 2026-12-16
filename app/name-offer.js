/* SPDX-License-Identifier: Apache-2.0 */
/**
 * name-offer.js — a name typed in a size box that is no parameter yet offers to create it (0.15 MW.830). DOM-free parts first
 * (tested in Node), then the small box that asks.
 *
 *   planOffer(params, expr, readValue) → null | { expr, names, given }
 *       null: not a case for an offer, the usual error stands (a syntax error, nothing unknown, or an unknown name the
 *       Parameters panel would refuse: a function, a constant, a unit, a reserved word).
 *       names: the unknown names in the order they are written; expr: what the size is linked to;
 *       given: Map(name → value) when the text was `name = value` (readValue(text) → { ok, value } reads the value).
 *   canCreate(params, name) → true when `name` is unknown and the Parameters panel would take it
 *   literalFor(value, kind) → the new parameter's expression: "10mm" (length), "30deg" (angle), "4" (count, number)
 *   withValues(configs, values) → the configurations with each new parameter's value in every row
 *
 *   showNameOffer({ anchor, host, text, detail, yes, no, onYes, onNo }) → { close() }
 *       One at a time. anchor() → the element or rectangle it hangs under. onNo: Cancel, Esc or a click elsewhere;
 *       typing in a box only takes it away.
 */
import { parse } from './expr.js';
import { nameProblem, allVars } from './params.js';

const ASSIGN = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*(\S.*)$/;

const known = (params) => new Set(params?.vars ? allVars(params).map((v) => v.name) : []);

export function canCreate(params, name) {
  return !known(params).has(name) && !nameProblem(name, params);
}

export function planOffer(params, expr, readValue = null) {
  const s = String(expr ?? '').trim();
  const set = ASSIGN.exec(s);
  if (set) {
    const [, name, text] = set;
    const read = readValue && canCreate(params, name) ? readValue(text.trim()) : null;
    return read?.ok ? { expr: name, names: [name], given: new Map([[name, read.value]]) } : null;
  }
  const p = parse(s);
  if (!p.ok) return null;
  const have = known(params);
  const names = p.uses.filter((n) => !have.has(n));
  if (!names.length || names.some((n) => nameProblem(n, params))) return null;
  return { expr: s, names, given: new Map() };
}

export function literalFor(value, kind) {
  const n = Number(value.toPrecision(15));
  const text = String(Object.is(n, -0) ? 0 : n);
  return text + (kind === 'length' ? 'mm' : kind === 'angle' ? 'deg' : '');
}

export function withValues(configs, values) {
  if (!configs?.rows?.length) return null;
  return { ...configs, rows: configs.rows.map((r) => ({ ...r, values: { ...r.values, ...Object.fromEntries(values) } })) };
}

// ---------------------------------------------------------------- the box that asks
let open = null;
let uid = 0;

export function showNameOffer({ anchor, host, text, detail = '', yes, no, onYes, onNo }) {
  open?.close();
  const doc = host.ownerDocument, win = doc.defaultView;
  const id = 'pc-nameoffer-' + (++uid);
  const make = (tag, className, content = '') => { const n = doc.createElement(tag); n.className = className; n.textContent = content; return n; };
  const box = make('div', 'pc-nameoffer');
  box.id = id;
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', id + '-t');
  box.dataset.nameOffer = '';
  const line = make('p', 'pc-nameoffer-text', text);
  line.id = id + '-t';
  const create = make('button', 'pc-btn btn-plot btn-xs-cc is-primary', yes);
  const cancel = make('button', 'pc-btn btn-line btn-xs-cc', no);
  create.type = cancel.type = 'button';
  create.dataset.nameCreate = '';
  cancel.dataset.nameCancel = '';
  const acts = make('div', 'pc-nameoffer-acts');
  acts.append(create, cancel);
  box.append(line);
  if (detail) box.append(make('p', 'pc-nameoffer-detail', detail));
  box.append(acts);
  host.append(box);

  let last = null;
  function place() {
    const a = anchor();
    const r = a?.getBoundingClientRect ? (a.isConnected && a.getClientRects().length ? a.getBoundingClientRect() : null) : a;
    if (r) last = r;
    const at = last || { left: 16, top: 16, bottom: 48 };
    const w = box.offsetWidth, h = box.offsetHeight;
    const top = at.bottom + 3 + h > win.innerHeight ? at.top - h - 3 : at.bottom + 3;
    box.style.left = Math.max(4, Math.min(at.left, win.innerWidth - w - 4)) + 'px';
    box.style.top = Math.max(4, top) + 'px';
  }
  const done = (then) => { if (!self.live) return; self.close(); then?.(); };
  const outside = (e) => { if (!box.contains(e.target)) done(onNo); };
  const typing = (e) => { if (!box.contains(e.target)) done(null); };
  const escape = (e) => { if (e.key === 'Escape' && !e.target.closest?.('.pc-ac, [role="combobox"][aria-expanded="true"]')) { e.preventDefault(); e.stopPropagation(); done(onNo); } };
  const self = {
    live: true,
    close() {
      if (!self.live) return;
      self.live = false;
      if (open === self) open = null;
      box.remove();
      doc.removeEventListener('pointerdown', outside, true);
      doc.removeEventListener('input', typing, true);
      win.removeEventListener('keydown', escape, true);
      doc.removeEventListener('scroll', place, true);
      win.removeEventListener('resize', place);
    },
  };
  create.addEventListener('click', () => done(onYes));
  cancel.addEventListener('click', () => done(onNo));
  // keys on the box stay here (the app's Delete, Enter and view keys), Undo and the other Ctrl keys go on
  box.addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();   // the Enter that typed the name must not also create it
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  });
  doc.addEventListener('pointerdown', outside, true);
  doc.addEventListener('input', typing, true);
  win.addEventListener('keydown', escape, true);
  doc.addEventListener('scroll', place, true);
  win.addEventListener('resize', place);
  place();
  // after the box that was typed in has given up the focus: Enter then creates
  win.setTimeout(() => {
    if (!self.live) return;
    place();
    const a = doc.activeElement;   // a box of the property grid keeps the focus on Enter; another box the person went to keeps it
    if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a === anchor()) create.focus({ preventScroll: true });
  }, 0);
  open = self;
  return self;
}
