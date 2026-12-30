/* SPDX-License-Identifier: Apache-2.0 */
/**
 * links-card.js — the card "Needs and used by" (0.16 MW.1318): what a step of the history (or a parameter) needs, what uses it,
 * the reason for each link and how many steps a change would reach. The links are feature-links.js's; this is the card only.
 *
 *   const C = mountLinksCard({ ST, ui, el, t, selectFeature })   // partcraft.js, once → ST.links
 *   C.open(stepId) / C.openParam(name)
 *   C.refresh()   the history list was drawn: follow a changed selection, redraw, put the marks back
 *   C.close()
 *
 * 0.16 MW.1573: under each step line, the names of the faces and edges the link follows. A name is looked up in the part as built
 * BEFORE the step that follows it (a fillet's edge is gone from the finished part), so pointing at it lights exactly that edge; a
 * name that is not there any more is marked lost.
 *
 * The card follows a selection made outside it. A click on one of its own lines selects that step and leaves the card where it
 * is; Follow moves the card to that step.
 */
import * as P from './part.js';
import * as L from './feature-links.js';
import * as HF from './history-folders.js';

const SHOWN = 12;   // names listed under a link before "and n more"

export function mountLinksCard({ ST, ui, el, t, selectFeature, buildPart, status, selectTopo }) {
  let box = null, subject = null, marking = false, seen = null;   // subject: { id } or { param }; seen: the selection last looked at
  let builds = new Map(), buildsOf = null;   // step index → the part built up to that step: false while building, null when it failed
  let pinned = null, lit = null, open = new Set(), allNames = [];   // pinned: the clicked name; lit: the step whose faces are shaded

  const selected = () => (ST.sel?.kind === 'feature' ? ST.sel.id : null);
  const names = () => new Set((ST.part.params?.vars || []).map((v) => v.name));

  /** The history's own words for a step that is off, failed, not built or below the rollback bar. */
  function stateOf(f) {
    const r = ST.regen?.results.get(f.id);
    if (f.suppressed) return { cls: 'is-off', word: t('app.tree.flag_off') };
    if (r?.status === 'error') return { cls: 'is-error', word: t('app.tree.flag_error') };
    if (r?.status === 'skipped') return { cls: 'is-error', word: t('app.tree.flag_not_built') };
    if (r?.status === 'rolled') return { cls: 'is-rolled', word: t('mw1318.rolled') };
    return { cls: '', word: '' };
  }

  /** The words for a link. `user` is the step that needs; `side` says from which side it is read. */
  function whyWords(side, why, user, holder) {
    if (side === 'needs') return t('mw1318.needs.' + why);
    if (why === 'pick' && ['fillet', 'chamfer', 'shell'].includes(user.type)) return t('mw1318.used.pick_' + user.type);
    if (why === 'target' && user.op === 'cut') return t('mw1318.used.target_cut');
    if (why === 'plane' && ['plane', 'axis', 'point'].includes(holder?.type)) return t('mw1318.used.plane_ref');
    return t('mw1318.used.' + why);
  }

  /** The faces the step made, shaded in the view (a sketch or a reference has none). */
  function light(id) {
    const m = ST.view.data, faces = ST.regen?.faces, tris = [];
    if (m?.triFace && faces) for (let k = 0; k < m.triFace.length; k++) if (String(faces[m.triFace[k]]?.name || '').startsWith(id + '.')) tris.push(k);
    ST.view.setHighlight(tris.length ? { tris } : null);
  }
  function pick(id) {
    seen = id; pinned = null; lit = id;
    ST.pick = null; ST.multi = [];
    selectFeature(id);
    light(id);
  }
  function follow(id) {
    subject = { id };
    pick(id);
    draw();
    box?.querySelector('[data-links-close]')?.focus();
  }

  // ---------------------------------------------------------------- the names (MW.1573)

  /** The part built up to step `ownerId` (without it), or nothing yet: the card is drawn again when the build lands. */
  function builtBefore(ownerId) {
    if (buildsOf !== ST.regen) { builds = new Map(); buildsOf = ST.regen; }
    const at = P.indexOf(ST.part, ownerId);
    if (at < 0 || !ST.regen) return null;
    if (builds.has(at)) return builds.get(at) || null;
    builds.set(at, false);
    const mine = builds, copy = structuredClone(ST.part);
    copy.rollback = at;
    Promise.resolve().then(() => buildPart(copy)).then((r) => { mine.set(at, r || null); }, () => { mine.set(at, null); }).then(() => { if (mine === builds && box) draw(); });
    return null;
  }

  const show = (regen, items) => {
    const found = items.map((r) => ({ r, at: L.resolveRef(ST.part, regen, r) }));
    const m = regen?.mesh, tris = [], edges = [];
    for (const { r, at } of found) {
      if (r.kind === 'face' && at >= 0 && m?.triFace) for (let k = 0; k < m.triFace.length; k++) { if (m.triFace[k] === at) tris.push(k); }
      if (r.kind === 'edge' && at >= 0) edges.push(at);
    }
    if (tris.length) ST.view.setHighlight({ tris, data: m });
    else if (edges.length && m?.edgeSegs && m.segEdge) ST.view.setHighlight({ kind: 'edges', edges, data: m });
    else if (edges.length) ST.view.setHighlight({ kind: 'edge', a: regen.edges[edges[0]].a, b: regen.edges[edges[0]].b });
    else ST.view.setHighlight(null);
  };
  function unshow() {
    if (pinned) show(pinned.regen, pinned.items);
    else if (lit && P.featureById(ST.part, lit)) light(lit);
    else ST.view.setHighlight(null);
  }
  /** A click: the name stays lit; a face or edge still in the finished part is also selected. */
  function choose(key, regen, items) {
    if (pinned?.key === key) { pinned = null; draw(); unshow(); return; }
    pinned = { key, regen, items };
    const r = items[0], at = r.kind === 'face' || r.kind === 'edge' ? L.resolveRef(ST.part, ST.regen, r) : -1;
    if (at >= 0) selectTopo?.(r.kind, at);
    draw();
    show(regen, items);
  }

  /** The list of names under one step line: the refs of step `ownerId` that point into the other step. */
  function nameList(ownerId, targetId, refs) {
    if (!refs.length) return null;
    const regen = builtBefore(ownerId), named = L.nameRefs(ST.part, regen || ST.regen, refs);
    const groups = new Map();
    for (const r of named) { if (!groups.has(r.label)) groups.set(r.label, []); groups.get(r.label).push(r); }
    const key = ownerId + '>' + targetId, all = open.has(key), list = [...groups];
    const items = list.slice(0, all ? list.length : SHOWN).map(([label, rs]) => {
      allNames.push(label);
      const lost = !!regen && rs.every((r) => { const at = L.resolveRef(ST.part, regen, r); return at === -1 || at === null || at === false; });
      const id = key + '|' + label;
      const words = (rs.length > 1 ? t('mw1573.times', { name: label, n: rs.length }) : label);
      const b = el('button', { type: 'button', className: 'pc-links-name' + (lost ? ' is-lost' : ''), 'aria-pressed': String(pinned?.key === id), dataset: { linkName: id, ...(lost ? { lost: '' } : {}) },
        onclick: () => { if (!lost && regen) choose(id, regen, rs); } }, lost ? t('mw1573.lost', { name: words }) : words);
      if (!lost && regen) {
        for (const ev of ['mouseenter', 'focus']) b.addEventListener(ev, () => show(regen, rs));
        for (const ev of ['mouseleave', 'blur']) b.addEventListener(ev, () => unshow());
      }
      return el('li', {}, b);
    });
    for (const [label] of list.slice(items.length)) allNames.push(label);
    if (list.length > SHOWN && !all) items.push(el('li', {}, el('button', { type: 'button', className: 'pc-links-name pc-links-more', dataset: { linkMore: key }, onclick: () => { open.add(key); draw(); } }, t('mw1573.more', { n: list.length - SHOWN }))));
    return el('ul', { className: 'pc-links-names', dataset: { linkNames: key } }, ...items);
  }

  async function copyNames() {
    const text = allNames.join('\n');
    try { await navigator.clipboard.writeText(text); status?.(t('mw1573.copied', { n: allNames.length })); } catch { status?.(t('mw1573.copy_failed')); }
  }

  function stepLine(id, words, names = null) {
    const f = P.featureById(ST.part, id), s = stateOf(f);
    return el('li', { className: 'pc-links-item' }, el('div', { className: 'pc-links-li' },
      el('button', { type: 'button', className: ('pc-links-line ' + s.cls).trim(), title: t('mw1318.select', { name: f.name }), dataset: { linkStep: id }, onclick: () => pick(id) },
        t('mw1318.line', { name: f.name, why: words }), s.word ? el('span', { className: 'pc-links-state' }, ' ' + s.word) : null),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('mw1318.follow_title', { name: f.name }), 'aria-label': t('mw1318.follow_title', { name: f.name }), dataset: { linkFollow: id }, onclick: () => follow(id) }, t('mw1318.follow'))), names);
  }
  function paramLine(name, words) {
    return el('li', { className: 'pc-links-li' },
      el('span', { className: 'pc-links-line', dataset: { linkParam: name } }, t('mw1318.line', { name: t('mw1318.param', { name }), why: words })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('mw1318.follow_title', { name }), 'aria-label': t('mw1318.follow_title', { name }), dataset: { linkFollowParam: name }, onclick: () => { subject = { param: name }; draw(); box?.querySelector('[data-links-close]')?.focus(); } }, t('mw1318.follow')));
  }
  const list = (key, heading, lines, none) => [
    el('h4', { className: 'pc-links-h' }, heading),
    lines.length ? el('ul', { className: 'pc-links-list', dataset: { linksList: key } }, ...lines) : el('p', { className: 'pc-muted pc-links-none', dataset: { linksList: key } }, none),
  ];

  /** → { title, needs: [li], used: [li], noNeeds, noUsed, reached: [ids] } */
  function content() {
    if (subject.param !== undefined) {
      const n = subject.param, readers = L.paramReaders(ST.part, n), ids = readers.map((r) => r.id);
      return {
        title: t('mw1318.title_param', { name: n }),
        needs: L.paramSources(ST.part, n).map((s) => paramLine(s, t('mw1318.read.formula'))),
        used: readers.map((r) => stepLine(r.id, t('mw1318.read.' + r.why))),
        noNeeds: t('mw1318.none_needs_param'), noUsed: t('mw1318.none_used_param'),
        reached: [...ids, ...L.reach(ST.part, ids)],
      };
    }
    const f = P.featureById(ST.part, subject.id);
    return {
      title: t('mw1318.title', { name: f.name }),
      needs: [
        ...L.linksOf(ST.part, f).filter((l) => P.featureById(ST.part, l.id)).map((l) => stepLine(l.id, whyWords('needs', l.why, f, P.featureById(ST.part, l.id)), nameList(f.id, l.id, l.refs))),
        ...L.paramsOf(ST.part, f.id).map((p) => paramLine(p.name, t('mw1318.read.' + p.why))),
      ],
      used: L.usedBy(ST.part, f.id).map((l) => stepLine(l.id, whyWords('used', l.why, P.featureById(ST.part, l.id), f), nameList(l.id, f.id, l.refs))),
      noNeeds: t('mw1318.none_needs'), noUsed: t('mw1318.none_used'),
      reached: L.reach(ST.part, f.id),
    };
  }

  /** A click on a row of the history moves the card there, also when that step is already the selected one. */
  function onTree(e) {
    const id = e.target.closest?.('.pc-node[data-id]')?.dataset.id;
    if (!box || !id || !P.featureById(ST.part, id)) return;
    subject = { id }; seen = selected();
    draw();
  }

  function clearMarks() {
    for (const b of ui.tree.querySelectorAll('.is-reached')) b.classList.remove('is-reached');
  }
  /** Tint the reached steps; a step inside a closed folder tints the folder. */
  function mark(ids) {
    clearMarks();
    if (!marking) return;
    for (const id of ids) {
      let row = ui.tree.querySelector(`.pc-node[data-id="${id}"]`);
      if (!row) for (const fo of HF.foldersOf(ST.part, id)) ui.tree.querySelector(`.pc-node[data-folder="${fo.id}"]`)?.classList.add('is-reached');   // 0.16 MW.1604: every folder around it that is listed
      row?.classList.add('is-reached');
    }
  }

  /** Beside the history, so the rows it marks stay in sight, and under the toolbars (at the top of the 3D view). */
  function place() {
    const r = ui.tree.getBoundingClientRect(), v = ui.gl.getBoundingClientRect(), wide = window.innerWidth > 760 && r.width > 0;
    const top = wide && v.height > 0 ? Math.max(8, v.top + 8) : 0;
    box.style.top = top ? top + 'px' : '';
    box.style.maxHeight = top ? 'calc(100vh - ' + (top + 16) + 'px)' : '';
    box.style.left = wide ? Math.min(r.right + 12, window.innerWidth - box.offsetWidth - 8) + 'px' : '';
  }

  function draw() {
    if (!box) return;
    const had = document.activeElement && box.contains(document.activeElement) ? [...document.activeElement.attributes].find((a) => a.name.startsWith('data-')) : null;
    allNames = [];
    const c = content();
    box.setAttribute('aria-label', c.title);
    box.replaceChildren(
      el('div', { className: 'pc-links-head' }, el('strong', { dataset: { linksTitle: '' } }, c.title),
        el('button', { type: 'button', className: 'pc-links-x', title: t('mw1318.close'), 'aria-label': t('mw1318.close'), dataset: { linksClose: '' }, onclick: () => close() }, '×')),
      ...list('needs', t('mw1318.needs_head'), c.needs, c.noNeeds),
      ...list('used', t('mw1318.used_head'), c.used, c.noUsed),
      el('div', { className: 'pc-links-foot' }, el('span', { role: 'status', dataset: { linksReach: String(c.reached.length) } }, t('mw1318.reach', { n: c.reached.length })),
        allNames.length ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('mw1573.copy_title'), dataset: { linksCopy: '' }, onclick: () => copyNames() }, t('mw1573.copy')) : null,
        c.reached.length ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('mw1318.mark_title'), 'aria-pressed': String(marking), dataset: { linksMark: '' }, onclick: () => { marking = !marking; draw(); } }, t('mw1318.mark')) : null));
    if (had) box.querySelector(`[${had.name}="${CSS.escape(had.value)}"]`)?.focus();
    mark(c.reached);
    place();
  }

  function onKey(e) {
    if (e.key !== 'Escape' || !box || e.defaultPrevented) return;
    if (document.querySelector('dialog[open], .modal.show, .cc-menu, [role="menu"]:not([hidden])') && !box.contains(e.target)) return;   // a menu or dialog takes its own Esc
    if (e.target?.matches?.('input, textarea, select')) return;   // i18n-ignore: a selector
    e.preventDefault(); e.stopPropagation();
    close();
  }

  function close() {
    if (!box) return;
    if (pinned) ST.view.setHighlight(null);
    pinned = null; lit = null; open = new Set(); builds = new Map(); buildsOf = null;
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    ui.tree.removeEventListener('click', onTree);
    box.remove(); box = null; subject = null; marking = false;
    clearMarks();
  }

  function openCard(what) {
    if (ST.mode !== 'model') return;
    subject = what;
    seen = selected();
    marking = false;
    if (!box) {
      box = el('section', { className: 'pc-links', role: 'dialog', dataset: { linksCard: '' } });
      document.body.append(box);
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', place);   // a narrow window puts the card at the foot (partcraft.css)
      ui.tree.addEventListener('click', onTree);
    }
    draw();
    box.querySelector('[data-links-close]').focus();
  }

  function refresh() {
    if (!box) return;
    if (ST.mode !== 'model') { close(); return; }
    const now = selected();
    if (now && now !== seen) subject = { id: now };
    seen = now;
    if (subject.param !== undefined ? !names().has(subject.param) : !P.featureById(ST.part, subject.id)) { close(); return; }
    draw();
  }

  return { open: (id) => { if (P.featureById(ST.part, id)) openCard({ id }); }, openParam: (name) => { if (names().has(name)) openCard({ param: name }); }, refresh, close };
}
