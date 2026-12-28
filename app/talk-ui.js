/* SPDX-License-Identifier: Apache-2.0 */
/**
 * talk-ui.js — 0.16 MW.1447: "Keep the conversation with this part" (a tick in Settings › Assistants) and the Conversation panel.
 * The record and its rules are part-talk.js, the assistant's tools talk-tools.js.
 *
 *   mountTalk({ ST, hist, el, ask, status, download, fileBase, fileHost, steps, root }) → { togglePanel, panelOpen, refresh, step(s),
 *     handIn(data) → Promise<turn|null>, flush(), hold }
 *
 * A change of the record is no undo step of the model (hist.adopt) and starts no rebuild; it marks the part as changed. All words
 * from the record are set as text, never as markup.
 *
 * While an assembly is open (MW.1502) the record is the assembly's own (asm.talk), written to as a part's is in a part. Below it the
 * panel lists the sub-assemblies' and the placed parts' conversations (MW.1448), read only: they are changed in their own file.
 */
import { t, locale } from './i18n.js';
import * as TK from './part-talk.js';
import * as P from './part.js';
import * as A from './assembly.js';   // MW.1502
import * as RP from './restore-pc.js';
import { subPath } from './asm-sub-read.js';   // MW.1448

const PART_TYPES = [{ description: 'PartCraft', extensions: ['.json'] }];   // i18n-ignore: a file type label the OS shows
const stepKey = (s) => s.at + '|' + s.tool + '|' + s.label;

export function mountTalk({ ST, hist, asmHist = null, el, ask, status, download, fileBase, fileHost, steps = null, root = document.body }) {
  let card = null, open = false, query = '', tick = null, last = '';
  const session = new Map();   // step of a turn → the id of the assistant's step of this session (assist-steps.js)
  let looks = [];              // restore points being matched to new steps
  const loc = () => (locale() === 'en-XA' ? 'en' : locale());
  const when = (at) => { try { return new Date(at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' }); } catch { return at; } };

  const inAsm = () => ST.mode === 'assembly' && !!ST.asm;
  /** What keeps the conversation that is open: the assembly while one is shown, else the part. */
  const doc = () => (inAsm() ? ST.asm : ST.part);
  const isAsm = (d) => Array.isArray(d?.instances);
  /** The one place the record changes: kept out of the undo history; a file that is not the open one (another tab) is written as is. */
  function write(part, fn) {
    const asm = isAsm(part);
    if (part === (asm ? ST.asm : ST.part)) { (asm ? asmHist : hist).adopt(part, fn); if (asm) ST.asmDirty = true; else ST.dirty = true; window.ccWorkspaceEngine?.refresh?.(); } else fn();
  }
  const hold = TK.createHold({ write: (part, fn) => { write(part, fn); queueMicrotask(refresh); } });

  /** A step the assistant made (assist-steps.js onKept): it waits for its turn; a restore point that holds the part before it is noted. */
  function step(told) {
    const { at, who, did, tool, id, asm = null } = told;
    const part = asm || ST.part;   // MW.1502: an assembly step has no saved state to show
    if (!TK.isKeeping(part)) return;
    const s = { label: String(did).slice(0, TK.LIMITS.label), tool, at: new Date(at).toISOString() };
    if (id) session.set(stepKey(s), id);
    const points = asm ? [] : RP.readData(part).list;
    const text = points.length ? told.text : '';   // 0.16 MW.1512: made only when a restore point may hold it
    if (text) {
      looks.push((async () => {
        for (const p of [...points].reverse()) {
          try { if (await RP.textOf(p) === text) { s.point = p.id; return; } } catch { /* a point that does not read is no match */ }
        }
      })());
    }
    hold.step(part, who, s);
  }
  const settled = async () => { const w = looks; looks = []; await Promise.all(w); };
  async function handIn(data) {
    const part = doc();
    await settled();
    const turn = hold.handIn(part, data);
    refresh();
    return turn;
  }
  /** Before the part is written or put away: the steps that still wait are put in as a turn, so they are not lost. */
  function flush() {
    const part = doc();
    if (hold.pending(part)) { hold.flush(part); refresh(); }
  }

  // ---- the tick, under Activity in the Assistants card
  function placeTick() {
    if (tick?.box.isConnected) return true;
    const at = document.querySelector('[data-assistants-settings] [data-assist-activity]');
    if (!at) return false;
    const box = el('input', { type: 'checkbox', dataset: { talkKeep: '' } });
    const label = el('span', {}), note = el('p', { className: 'shell-hint-text', dataset: { talkKeepNote: '' } });
    const wrap = el('div', { dataset: { talkKeepBlock: '' } }, el('label', { className: 'shell-check' }, box, ' ', label), note);
    at.after(wrap);
    box.addEventListener('change', () => setKeep(box.checked));
    tick = { box, label, note };
    const dlg = at.closest('dialog');
    if (dlg) new MutationObserver(showTick).observe(dlg, { attributes: true, attributeFilter: ['open'] });
    showTick();
    return true;
  }
  function showTick() {
    if (!tick) return;
    const asm = inAsm();
    tick.label.textContent = t(asm ? 'talk.keep.asm' : 'talk.keep');
    tick.note.textContent = t(asm ? 'talk.keep.asm_note' : 'talk.keep.note');
    tick.box.checked = TK.isKeeping(doc());
    tick.box.disabled = false;
  }
  function setKeep(on) {
    const d = doc();
    if (!on) hold.drop(d);
    write(d, () => TK.setKeep(d, on));
    status(t(on ? (isAsm(d) ? 'talk.on.asm' : 'talk.on') : isAsm(d) ? 'talk.off.asm' : 'talk.off'));
    refresh();
  }
  if (!placeTick()) {
    const watch = new MutationObserver(() => { if (placeTick()) watch.disconnect(); });
    watch.observe(document.body, { childList: true, subtree: true });
  }

  // ---- the panel
  /** What can be shown for a step: this session's step, else a restore point the part still has. */
  function lookOf(s) {
    const sid = session.get(stepKey(s));
    if (sid && steps?.get(sid)) return () => ST.restore.lookStep(sid);
    if (s.point && RP.readData(ST.part).list.some((p) => p.id === s.point)) return () => ST.restore.look(s.point);
    return null;
  }
  async function remove(id) { const d = doc(); write(d, () => TK.removeTurn(d, id)); refresh(true); status(t(isAsm(d) ? 'talk.deleted.asm' : 'talk.deleted')); }
  async function clear() {
    const d = doc(), n = TK.turnsOf(d).length;
    const ch = await ask({ title: t('talk.clear.title'), text: t(isAsm(d) ? 'talk.clear.ask_asm' : 'talk.clear.ask', { n }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['clear', t('talk.clear.go'), 'pc-btn btn-line btn-danger btn-xs-cc']] });
    if (ch !== 'clear' || d !== doc()) return;
    hold.drop(d);
    write(d, () => TK.clearTalk(d));
    refresh(true);
    status(t('talk.cleared'));
  }
  const asmBase = () => (ST.asm.name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly';   // i18n-ignore: a file name
  function saveText() {
    flush();
    const d = doc();
    const text = TK.talkText(d, { title: t('talk.text.title', { name: d.name }), asked: t('talk.asked'), answered: t('talk.answered'), steps: t('talk.steps'), when });
    download(text, (isAsm(d) ? asmBase() : fileBase()) + ' conversation.txt', 'text/plain', false);   // i18n-ignore: a file name
    status(t('talk.text.saved'));
  }
  async function saveWithout() {
    const asm = inAsm();
    let data, name;
    if (asm) {
      // no conversation at all goes with this copy: the assembly's, its sub-assemblies' and its parts'
      const copy = JSON.parse(A.toJSON(ST.asm));
      delete copy.talk;
      for (const g of copy.subs || []) delete g.talk;
      for (const p of Object.values(copy.parts || {})) delete p.part?.talk;
      data = JSON.stringify(copy, null, 1); name = asmBase() + ' (copy).partcraft-asm.json';   // i18n-ignore: a file name
    } else {
      const copy = { ...ST.part };
      delete copy.talk;
      data = P.toJSON(copy); name = fileBase() + ' (copy).partcraft.json';   // i18n-ignore: a file name
    }
    const r = await fileHost.save({ target: null, data, name, types: PART_TYPES });
    if (!r.ok) { if (!r.cancelled) status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') })); return; }
    status(t(asm ? 'talk.copy.saved_asm' : 'talk.copy.saved', { file: r.path || r.name || name }));
  }

  const btn = (data, label, onclick, extra = '') => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + extra, dataset: data, onclick }, label);
  function turnRow(turn, ro = false) {
    const head = [when(turn.at), turn.who || t('talk.unnamed')].join(' · ');
    const said = (key, words) => (words ? el('div', {}, el('small', {}, t(key)), el('div', { className: 'pc-talk-words', dataset: { talkWords: key } }, words)) : null);
    const stepList = turn.steps.length ? el('ul', { className: 'pc-talk-steps' }, ...turn.steps.map((s) => {
      const look = ro ? null : lookOf(s);
      return el('li', { dataset: { talkStep: '' } }, el('span', {}, s.label), look ? btn({ talkLook: '' }, t('talk.look'), () => look()) : null);
    })) : null;
    return el('li', { className: 'pc-talk-turn', dataset: { talkTurn: turn.id } },
      el('div', { className: 'pc-talk-head' }, el('small', { dataset: { talkWho: '' } }, head),
        ro ? null : el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { talkDelete: turn.id }, title: t('talk.delete.title'), onclick: () => remove(turn.id) }, t('talk.delete'))),
      said('talk.asked', turn.asked), said('talk.answered', turn.answered), stepList);
  }
  // ---- MW.1448 / MW.1502: below the assembly's own conversation, its sub-assemblies' and parts', one group each, read only
  const pathOf = (asm, gid) => TK.placeName(subPath(asm, gid).map((g) => g.name));
  /** One row per placed copy of the open assembly (a copy left out by a configuration is not placed; an unloaded one is not read). */
  function asmItems() {
    const asm = ST.asm;
    if (!asm) return null;
    return (asm.instances || []).filter((i) => !i.out && asm.parts[i.part]).map((i) => ({
      name: asm.parts[i.part].name || asm.parts[i.part].part?.name || i.name,
      path: i.sub ? pathOf(asm, i.sub) : '',
      part: asm.parts[i.part].part, unread: !!i.unloaded,
    }));
  }
  /** The open assembly for the search: itself and the sub-assemblies that carry a conversation. */
  function asmInfo() {
    if (!inAsm()) return null;
    const asm = ST.asm;
    return { name: asm.name, own: asm, subs: (asm.subs || []).filter((g) => g.talk).map((g) => ({ name: g.name, path: pathOf(asm, g.id), holder: g })) };
  }
  const places = (paths) => paths.filter(Boolean).join(', ');
  function group(name, head, turns) {
    return el('li', { className: 'pc-talk-group', dataset: { talkGroup: name } },
      el('h4', { dataset: { talkGroupHead: '' } }, ...head),
      el('ol', { className: 'pc-talk-list' }, ...turns.map((x) => turnRow(x, true))));
  }
  const placedNote = (n) => (n > 1 ? el('small', {}, ' ' + t('talk.asm.placed', { n })) : null);
  function drawGroups() {
    const subs = TK.assemblyRows(asmInfo()).subs.map((r) => ({ ...r, turns: TK.findTurns(r.holder, query) })).filter((r) => r.turns.length)
      .map((r) => group(r.name, [r.name, placedNote(r.placed), r.paths.some((p) => p !== r.name) ? el('small', {}, ' · ' + places(r.paths)) : null].filter(Boolean), r.turns));
    const r = TK.findAcross(asmItems(), query, { limit: 100 });
    const groups = new Map();   // newest turn first decides the order of the parts
    for (const h of r.hits) (groups.get(h.paths) || groups.set(h.paths, []).get(h.paths)).push(h);   // `paths` is one list per part
    const parts = [...groups.values()].map((hits) => {
      const h = hits[0], at = places(h.paths);
      return group(h.partName, [h.partName, placedNote(h.placed), at ? el('small', {}, ' · ' + at) : null].filter(Boolean), hits.slice().reverse().map((x) => x.turn));
    });
    card.querySelector('[data-talk-below]').replaceChildren(...subs, ...parts);
    card.querySelector('[data-talk-more]').textContent = r.found > r.hits.length ? t('talk.asm.more', { shown: r.hits.length, n: r.found }) : '';
    const own = TK.findTurns(ST.asm, query);
    card.querySelector('[data-talk-list]').replaceChildren(...own.map((x) => turnRow(x)));
    const any = TK.turnsOf(ST.asm).length || TK.assemblyRows(asmInfo()).subs.length || r.turns;
    card.querySelector('[data-talk-none]').textContent = query && any && !own.length && !subs.length && !parts.length ? t('talk.none_found') : '';
  }

  /** The list alone, so that typing in the search box keeps its place. */
  function drawList() {
    const all = TK.turnsOf(ST.part), rows = TK.findTurns(ST.part, query);
    card.querySelector('[data-talk-list]').replaceChildren(...rows.map((x) => turnRow(x)));
    card.querySelector('[data-talk-none]').textContent = all.length && !rows.length ? t('talk.none_found') : '';
  }
  function render() {
    if (!open) { card?.remove(); card = null; return; }
    if (!card) {
      card = el('div', { className: 'pc-measure pc-notes pc-talk', role: 'region', 'aria-label': t('talk.title'), dataset: { talk: '' } });
      ST.view.canvas.parentElement.append(card);
    }
    const asm = inAsm(), d = doc();
    const all = TK.turnsOf(d), keep = TK.isKeeping(d), dropped = TK.droppedOf(d);
    const hadFocus = card.contains(document.activeElement) && document.activeElement.matches('[data-talk-search]');
    const search = el('input', { type: 'search', className: 'pc-input', value: query, 'aria-label': t('talk.search'), placeholder: t('talk.search'), dataset: { talkSearch: '' } });
    search.addEventListener('input', () => { query = search.value; (inAsm() ? drawGroups : drawList)(); });
    const counts = asm ? TK.partsAcross(asmItems()) : null;
    const below = asm ? counts.turns + TK.assemblyRows(asmInfo()).subs.length : 0;
    const note = (data, text) => el('p', { className: 'pc-note', dataset: data }, text);
    card.replaceChildren(...[
      el('div', { className: 'pc-measure-head' }, el('strong', {}, t('talk.title')), btn({ talkClose: '' }, t('app.btn.close'), () => togglePanel())),
      keep ? null : note({ talkIsOff: '' }, all.length ? t('talk.off_kept') : t(asm ? 'talk.how_asm' : 'talk.how')),
      keep && !all.length ? note({ talkEmpty: '' }, t('talk.empty')) : null,
      all.length || dropped ? el('p', { className: 'pc-note', role: 'status', dataset: { talkCount: '' } }, t('talk.count', { n: all.length }) + (dropped ? ' ' + t('talk.dropped', { n: dropped }) : '')) : null,
      all.length || below ? el('div', { className: 'pc-notes-bar' }, search) : null,
      note({ talkNone: '' }, ''),
      el('ol', { className: 'pc-talk-list', dataset: { talkList: '' } }),
      all.length ? el('div', { className: 'pc-actions' }, btn({ talkText: '' }, t('talk.save_text'), saveText), btn({ talkWithout: '' }, t('talk.save_without'), saveWithout),
        btn({ talkClear: '' }, t('talk.clear.title'), clear, ' btn-danger')) : null,
      asm ? el('p', { className: 'pc-note', role: 'status', dataset: { talkAsmCount: '' } }, t('talk.asm.count', { n: counts.withTalk, m: counts.parts }) + (counts.notRead ? ' ' + t('talk.asm.not_read', { n: counts.notRead }) : '')) : null,
      asm ? note({ talkBelowNote: '' }, t('talk.asm.below')) : null,
      asm ? note({ talkMore: '' }, '') : null,
      asm ? el('ol', { className: 'pc-talk-list', dataset: { talkBelow: '' } }) : null,
    ].filter(Boolean));
    (asm ? drawGroups : drawList)();
    if (hadFocus) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
  }
  /** Draw again when what is shown has changed (called after every rebuild, undo and file change). */
  function refresh(force = false) {
    showTick();
    if (!open) return;
    if (ST.mode === 'drawing') { card?.remove(); card = null; last = ''; return; }
    // in an assembly a sign of what is shown, not every word of every part: this runs after each redraw
    const key = inAsm()
      ? JSON.stringify([ST.asmDoc || 0, ST.asm.talk || null, (ST.asm.subs || []).map((g) => [g.name, g.parent, g.talk?.turns.length, g.talk?.turns.at(-1)?.id]), asmItems().map((i) => [i.name, i.path, i.unread, TK.isKeeping(i.part), TK.turnsOf(i.part).length, TK.turnsOf(i.part).at(-1)?.id]), locale()])
      : JSON.stringify([ST.part?.talk || null, RP.readData(ST.part).list.map((p) => p.id), locale()]);
    if (!force && card && key === last) return;
    last = key;
    render();
  }
  function togglePanel() {
    open = !open;
    if (open) { last = ''; refresh(true); } else render();
  }

  return { togglePanel, get panelOpen() { return open; }, refresh, step, handIn, flush, hold, doc, asmInfo, asmItems: () => (inAsm() ? asmItems() : null) };
}
