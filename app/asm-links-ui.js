/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-links-ui.js — the Links list and the buttons of linked parts, on the page (0.14 MW.359). The rules are asm-links.js (DOM-free),
 * the file side asm-links-host.js. Not link-pc.js / part-link-pc.js (those link a BimCraft element or a .3dm program).
 *
 *   createPartLinks(ctx) → { rootNodes() → nodes (the Links list), instNodes(inst) → nodes, check({ ask }), onOpen(), states }
 * Nothing runs in the background: files are read when the assembly opens (onOpen), when the window gets focus and on Check links.
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as P from './part.js';
import * as V from './vec.js';
import * as L from './asm-links.js';
import { sameSolid } from './asm-geo-key.js';   // 0.15 MW.881
import { createLinkHost, linkStore } from './asm-links-host.js';
import { isAssemblyText } from './asm-sub-ui.js';

/**
 * The Links list, for an assembly and for the linked bodies of a part (part-links-ui.js): rows = [{ file, state, detail, note, buttons }],
 * `changed` = how many of them changed, `actions` = the buttons under the list, `data` = the block's data attributes.
 */
export function drawLinks(el, { data, title, note, changed, rows, none, actions }) {
  const name = (file) => file.split(/[\\/]/).pop();
  return el('div', { className: 'pc-block', dataset: data },
    el('h4', {}, title),
    el('p', { className: 'pc-note' }, note),
    changed ? el('p', { dataset: { linksChanged: String(changed) } }, t(changed === 1 ? 'mw359.notice_one' : 'mw359.notice_many', { n: changed })) : null,
    rows.length ? el('ul', { className: 'pc-list' }, ...rows.map((r) => el('li', { dataset: { linkRow: r.file, linkState: r.state } },
      el('div', { className: 'pc-block' },
        el('p', {}, el('strong', {}, name(r.file)), ' — ', el('span', { className: r.state === 'changed' || r.state === 'missing' ? 'is-bad' : '', dataset: { linkStateText: '' } }, t('mw359.state_' + r.state)), ' · ', r.detail),
        r.note ? el('p', { className: 'pc-note' }, r.note) : null,
        el('div', { className: 'pc-actions' }, ...r.buttons))))) : el('p', { className: 'pc-note' }, none),
    el('div', { className: 'pc-actions' }, ...actions.filter(Boolean)));
}

export function createPartLinks(ctx) {
  const { ST, ask, status, btn, msg, commitAsm, instById, buildPart, asmBuilt, renderAll, highlightAsm, placeBeside, el } = ctx;
  const seen = new Map();    // file → what the last look at it said (L.stateOf)
  const cache = new Map();   // file → { part, size, at }: what was read, so Update need not read twice
  let host = null, busy = false;
  const linkHost = () => host ||= createLinkHost({ fileHost: ST.fileHost, store: linkStore(), desktop: ST.fileHost?.desktop || null });
  const files = () => [...new Set(Object.values(ST.asm?.parts || {}).map((e) => e.link?.file).filter(Boolean))];
  const changedCount = () => L.listLinks(ST.asm, seen).filter((r) => r.state === 'changed').length;

  async function look(file, ask = false) {
    const r = await linkHost().read(file, { ask });
    if (r.text === undefined) { seen.set(file, r.denied || r.unavailable ? { denied: true } : { missing: true }); cache.delete(file); return; }
    const s = L.seenOf(r.text);
    seen.set(file, s.missing ? { missing: true } : { hash: s.hash });
    if (!s.missing) cache.set(file, { part: s.part, size: r.size, at: r.at });
  }
  /** Look at every linked file (no prompt unless `ask`: a click). */
  async function check({ ask = false, quiet = false } = {}) {
    if (!ST.asm || busy) return;
    busy = true;
    try { for (const f of files()) await look(f, ask); } finally { busy = false; }
    if (!ST.asm) return;
    renderAll();
    if (!quiet) status(t('mw359.check_done', { n: files().length, c: changedCount() }), true);
  }
  async function onOpen() {
    seen.clear(); cache.clear();
    ctx.replace?.()?.forget();   // MW.854: another assembly's changed faces are not this one's
    if (!files().length) return;
    await check({ quiet: true });
    const n = changedCount();
    if (n) status(t(n === 1 ? 'mw359.notice_one' : 'mw359.notice_many', { n }), true);
  }
  if (typeof window !== 'undefined') window.addEventListener('focus', () => { if (ST.mode === 'assembly' && ST.asm && files().length) check({ quiet: true }); });

  const nameOf = (file) => file.split(/[\\/]/).pop();
  /** The part of a file: from the last look, else read it (Studio and kept handles), else the person picks it. */
  async function fileData(file, { pick = false } = {}) {
    if (!pick) {
      if (!cache.has(file)) await look(file, true);
      if (cache.has(file)) return { file, ...cache.get(file) };
    }
    const c = await linkHost().choose();
    if (!c) return null;
    if (isAssemblyText(c.text)) { status(t('mw359.not_part', { file: nameOf(c.file) }), true); return null; }
    const s = L.seenOf(c.text);
    if (s.missing) { status(t('mw359.not_part', { file: nameOf(c.file) }), true); return null; }
    seen.set(c.file, { hash: s.hash }); cache.set(c.file, { part: s.part, size: c.size, at: c.at });
    return { file: c.file, part: s.part, size: c.size, at: c.at };
  }

  async function insertLinked() {
    if (!ST.asm) return;
    const d = await fileData('', { pick: true });
    if (!d || !ST.asm) return;
    const r = await buildPart(d.part);
    if (!r.mesh) { status(t('app.asm.no_solid', { file: nameOf(d.file) }), true); return; }
    const dx = placeBeside() + 20 - r.stats.bbox.min[0];
    const inst = commitAsm(t('mw359.undo_insert'), () => L.insertLinkedPart(ST.asm, d.part, { file: d.file, size: d.size, at: d.at, place: V.translation([dx, 0, 0]) }));
    ST.asmSel = { kind: 'inst', id: inst.id };
    renderAll(); highlightAsm();
    status(t('mw359.inserted', { name: inst.name, file: nameOf(d.file) }), true);
  }

  /** Update one linked part (every copy of it) from `d` = the file's data; `label` the undo step. */
  async function applyFrom(pid, d, label) {
    await asmBuilt();
    const entry = ST.asm.parts[pid];
    if (!entry) return;
    // 0.15 MW.881: only looks or names differ from the part whose solid is in hand: taken in as it is, nothing is built
    const have = ST.asmBuilds.get(pid);
    if (!entry.cfg && have?.src === entry.part && sameSolid(have, d.part, ST.useExact) && L.fileHash(d.part) !== L.fileHash(entry.part)) {
      commitAsm(label, () => L.applyLooksUpdate(ST.asm, pid, d.part, { file: d.file, size: d.size, at: d.at }));
      seen.set(d.file, { hash: L.fileHash(d.part) });
      renderAll(); highlightAsm();
      status(t('mw881.updated', { file: nameOf(d.file) }), true);
      return true;
    }
    const nextBuild = await buildPart(d.part);
    if (!nextBuild.mesh) { status(t('app.asm.no_solid', { file: nameOf(d.file) }), true); return; }
    let plan;
    try { plan = L.planLinkUpdate(ST.asm, pid, d.part, { builds: ST.asmBuilds, nextBuild }); } catch (e) { status(e.message, true); return; }
    if (!plan) { commitAsm(label, () => L.touchLink(ST.asm, pid, d.part, { file: d.file, size: d.size, at: d.at })); status(t('mw359.uptodate', { file: nameOf(d.file) }), true); return; }
    const done = commitAsm(label, () => L.applyLinkUpdate(ST.asm, plan, d.part, { file: d.file, size: d.size, at: d.at, world: ST.asmPlace?.world || null }));
    ctx.replace?.()?.noteChanges(plan, done.pid);   // MW.854: joint faces that are not as they were
    seen.set(d.file, { hash: L.fileHash(d.part) });
    const lost = [...plan.lost.map((r) => r.name)];
    if (plan.changed.length || lost.length) { ST.asmSel = null; renderAll(); highlightAsm(); }   // MW.854: the list is in the assembly's own panel
    status(t(lost.length ? 'mw359.updated_lost' : 'mw359.updated', { file: nameOf(d.file), kept: plan.kept.length + plan.moved.length, names: lost.join(', ') }) + (plan.changed.length ? ' ' + t('mw854.changed.status', { n: plan.changed.length }) : ''), true);
  }

  async function update(file) {
    const rows = L.listLinks(ST.asm, seen).find((r) => r.file === file);
    if (!rows) return;
    for (const pid of rows.pids) {
      if (L.isEdited(ST.asm, pid)) {
        const go = await ask({ title: t('mw359.ask_title', { name: ST.asm.parts[pid].name }), text: t('mw359.ask_edited'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mw359.update'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
        if (go !== 'ok') return;
      }
      const d = await fileData(file);
      if (!d || !ST.asm?.parts[pid]) return;
      await applyFrom(pid, d, t('mw359.undo_update'));
    }
  }
  async function updateAll() {
    for (const r of L.listLinks(ST.asm, seen)) if (r.state === 'changed') await update(r.file);
  }
  async function relink(file) {
    const row = L.listLinks(ST.asm, seen).find((r) => r.file === file);
    const d = await fileData(file, { pick: true });
    if (!row || !d || !ST.asm) return;
    for (const pid of row.pids) await applyFrom(pid, d, t('mw359.undo_relink'));
    status(t('mw359.relinked', { file: nameOf(d.file) }), true);
  }
  function breakAll(file) {
    const row = L.listLinks(ST.asm, seen).find((r) => r.file === file);
    if (!row) return;
    commitAsm(t('mw359.undo_break'), () => { for (const pid of row.pids) L.breakLink(ST.asm, pid); });
    seen.delete(file);
    status(t('mw359.broken', { file: nameOf(file) }), true);
  }
  function show(file) {
    const row = L.listLinks(ST.asm, seen).find((r) => r.file === file);
    const inst = row && ST.asm.instances.find((i) => row.pids.includes(i.part));
    if (!inst) return;
    ST.asmSel = { kind: 'inst', id: inst.id }; renderAll(); highlightAsm();
  }
  async function replaceWithLink(instId) {
    await asmBuilt();
    const inst = instById(instId);
    if (!inst) return;
    const d = await fileData('', { pick: true });
    if (!d || !ST.asm) return;
    const nextBuild = await buildPart(d.part);
    if (!nextBuild.mesh) { status(t('app.asm.no_solid', { file: nameOf(d.file) }), true); return; }
    let plan;
    try { plan = L.planLinkInstance(ST.asm, instId, d.part, { builds: ST.asmBuilds, nextBuild }); } catch (e) { status(e.message, true); return; }
    if (!plan) commitAsm(t('mw359.undo_link'), () => L.linkAsIs(ST.asm, inst.part, d.part, { file: d.file, size: d.size, at: d.at }));
    else {
      const done = commitAsm(t('mw359.undo_link'), () => L.applyLinkInstance(ST.asm, plan, d.part, { file: d.file, size: d.size, at: d.at, world: ST.asmPlace?.world || null }));
      ctx.replace?.()?.noteChanges(plan, done.pid);
      if (plan.changed.length) { ST.asmSel = null; renderAll(); highlightAsm(); }
    }
    seen.set(d.file, { hash: L.fileHash(d.part) });
    status(t('mw359.linked', { file: nameOf(d.file), lost: plan ? plan.lost.length : 0 }), true);
  }

  const stateText = (s) => t('mw359.state_' + s);
  function row(r) {
    const buttons = [
      r.state === 'changed' || r.state === 'noaccess' || r.state === 'unchecked' ? btn(t('mw359.update'), () => update(r.file), 'pc-btn btn-plot btn-xs-cc' + (r.state === 'changed' ? ' is-primary' : ''), { dataset: { linkUpdate: r.file } }) : null,
      btn(t('mw359.relink'), () => relink(r.file), 'pc-btn btn-line btn-xs-cc', { dataset: { linkRelink: r.file } }),
      btn(t('mw359.break'), () => breakAll(r.file), 'pc-btn btn-line btn-xs-cc', { dataset: { linkBreak: r.file } }),
      btn(t('mw359.show'), () => show(r.file), 'pc-btn btn-line btn-xs-cc', { dataset: { linkShow: r.file } }),
    ].filter(Boolean);
    return { file: r.file, state: r.state, detail: t('mw359.copies', { n: r.copies }), note: r.edited ? t('mw359.edited_note') : null, buttons };
  }

  function rootNodes() {
    if (!ST.asm) return [];
    const rows = L.listLinks(ST.asm, seen);
    const changed = rows.filter((r) => r.state === 'changed').length;
    return [drawLinks(el, { data: { partLinks: String(rows.length) }, title: t('mw359.title'), note: t('mw359.note'),
      changed, rows: rows.map(row), none: t('mw359.none'), actions: [
        btn(t('mw359.insert'), () => insertLinked(), 'pc-btn btn-line btn-xs-cc', { dataset: { linkInsert: '' } }),
        rows.length ? btn(t('mw359.check'), () => check({ ask: true }), 'pc-btn btn-line btn-xs-cc', { dataset: { linkCheck: '' } }) : null,
        changed > 1 ? btn(t('mw359.update_all'), () => updateAll(), 'pc-btn btn-plot btn-xs-cc', { dataset: { linkUpdateAll: '' } }) : null] })];
  }
  /** On a placed part: its link, or the way to make one. */
  function instNodes(i) {
    if (i.mir || i.hs || i.sub) return [];
    const e = ST.asm.parts[i.part];
    if (e?.link) return [el('p', { className: 'pc-note', dataset: { instLink: e.link.file } }, t('mw359.inst_linked', { file: nameOf(e.link.file), state: stateText(L.stateOf(e, seen.get(e.link.file))) }))];
    return [el('div', { className: 'pc-block pc-actions' }, btn(t('mw359.replace'), () => replaceWithLink(i.id), 'pc-btn btn-line btn-xs-cc', { dataset: { linkReplace: i.id } }))];
  }
  return { rootNodes, instNodes, check, onOpen, seen, update, relink, breakAll, replaceWithLink, insertLinked };
}
