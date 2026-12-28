/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-links-ui.js — Link from a part file, its card, and the Links list of a part (0.16 MW.1451). The rules are part-links.js; the
 * file side is asm-links-host.js and the list is drawn by asm-links-ui.js (both shared with the linked parts of an assembly).
 * Files are read when a part opens, when the window gets focus and on Check links: nothing runs on a timer.
 *
 *   mountPartBodyLinks(host) → { link(), list() → node | null, opened(), check({ ask, quiet }) }
 */
import * as P from './part.js';
import * as L from './part-links.js';
import * as R from './part-refs.js';   // 0.16 MW.1508: picked faces, edges and curves
import { mountPreview } from './part-links-preview.js';
import * as PL from './part-place.js';   // 0.16 MW.1810
import { placeSection } from './part-place-ui.js';
import { wordsOfFace } from './directface-mesh.js';
import { overTotal } from './text-font-file.js';
import { seenOf } from './asm-links.js';
import { createLinkHost, linkStore } from './asm-links-host.js';
import { drawLinks } from './asm-links-ui.js';
import { isAssemblyText } from './asm-sub-ui.js';
import { t } from './i18n.js';

export function mountPartBodyLinks(host) {
  const { ST, el, status, ask, commit, built, btn } = host;
  const seen = new Map();    // file → what the last look at it said
  const cache = new Map();   // file → { part, size, at }
  let files = null, busy = false;
  const linkHost = () => files ||= createLinkHost({ fileHost: ST.fileHost, store: linkStore(), desktop: ST.fileHost?.desktop || null });
  const nameOf = (file) => String(file).split(/[\\/]/).pop();
  const say = (key, vars) => status(t(key, vars), true);
  const rows = () => (ST.part ? L.listLinks(ST.part, seen) : []);
  const why = (w, name, face) => t('fixedbody.why.' + w, { name }) + (w === 'curved' && face ? ' ' + t('mw1508.curved_face', { face }) : '');

  async function ready() {
    if (ST.mode === 'assembly' || ST.editPartOf) { say('fixedbody.part_only'); return false; }
    if (ST.mode === 'sketch') host.exitSketch();
    if (ST.mode === 'pick') host.endPick();
    if (ST.mode === 'drawing') host.leaveDrawing();
    await built();
    return true;
  }
  async function tell(title, text) {
    status(text, true);
    await ask({ title, text, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  }

  async function look(file, asked = false) {
    const r = await linkHost().read(file, { ask: asked });
    if (r.text === undefined) { seen.set(file, r.denied || r.unavailable ? { denied: true } : { missing: true }); cache.delete(file); return; }
    const s = seenOf(r.text);
    seen.set(file, s.missing ? { missing: true } : { hash: s.hash });
    if (s.missing) cache.delete(file); else cache.set(file, { part: s.part, size: r.size, at: r.at });
  }
  async function check({ ask: asked = false, quiet = false } = {}) {
    if (busy || !ST.part) return;
    const list = rows();
    if (!list.length) return;
    busy = true;
    try { for (const r of list) await look(r.file, asked); } finally { busy = false; }
    if (ST.mode === 'model') host.renderProps();
    const n = rows().filter((r) => r.state === 'changed').length;
    if (!quiet) status([t('mw359.check_done', { n: list.length, c: n }), lostIds().size ? t('mw1810.lost_links', { n: lostIds().size }) : null].filter(Boolean).join(' '), true);
    else if (n) say(n === 1 ? 'mw359.notice_one' : 'mw359.notice_many', { n });
  }
  function opened() {
    seen.clear(); cache.clear();
    setTimeout(() => check({ quiet: true }), 0);   // after the open has finished
  }
  if (typeof window !== 'undefined') window.addEventListener('focus', () => { if (ST.mode === 'model') check({ quiet: true }); });

  /** The person picks a file → { file, part, size, at }, or null (said in words). */
  async function choose() {
    const c = await linkHost().choose();
    if (!c) return null;
    const s = isAssemblyText(c.text) ? { missing: true } : seenOf(c.text);
    if (s.missing) { await tell(t('mw1451.link'), t('mw1451.not_part', { file: nameOf(c.file) })); return null; }
    return { file: c.file, part: s.part, size: c.size, at: c.at, hash: s.hash };
  }
  /** What of the other part can be linked: { bodies, sketches, planes, axes, points }, or null (said in words). */
  async function itemsFrom(d) {
    const no = L.refusal(d.part, { file: d.file, currentFile: ST.saveTarget?.path || ST.saveTarget?.name || '', current: ST.part });
    if (no) { await tell(t('mw1451.link'), t('mw1451.refuse_' + no, { file: nameOf(d.file) })); return null; }
    const regen = await host.buildPart(structuredClone(d.part));
    // a step that does not build here would leave bodies short or missing without a word
    const bad = d.part.features.find((f) => !f.suppressed && ['error', 'skipped'].includes(regen?.results?.get(f.id)?.status));
    if (bad) { await tell(t('mw1451.link'), t('mw1451.failing', { file: nameOf(d.file), name: bad.name })); return null; }
    const list = regen?.mesh ? L.bodiesOf(d.part, regen) : [];
    const refs = R.itemsOf(d.part, regen);
    refs.words = (name) => wordsOfFace(d.part, name);
    const sketches = L.sketchesOf(d.part, regen), planes = L.planesOf(d.part, regen), axes = L.axesOf(d.part, regen), points = L.pointsOf(d.part, regen);
    // a font file that would take this part past its ceiling is said here, not dropped later
    for (const x of sketches) if (x.fonts?.some((e) => overTotal(ST.part, e))) x.why = 'font_room';
    if (!list.some((x) => x.cap) && !refs.byKey.size && ![...sketches, ...planes, ...axes, ...points].some((x) => !x.why)) {
      await tell(t('mw1451.link'), t('mw1452.nothing', { file: nameOf(d.file) }) + list.map((x) => ' ' + why(x.why, x.name, x.face)).join('') + [...sketches, ...planes, ...axes, ...points].map((x) => ' ' + notTaken(x)).join(''));
      return null;
    }
    return { bodies: list, sketches, planes, axes, points, refs };
  }
  const notTaken = (x) => t('mw1452.why.' + x.why, { name: x.name });
  /** The card: the file's bodies, sketches, planes, axes and points with ticks. `ticked(letter, key)`. → { b, s, p, a, t: Set of keys } or null. */
  async function card(title, file, items, ticked, { pickable = false, place = null } = {}) {
    const boxes = [];
    const group = (letter, data, list, ok) => el('ul', { className: 'pc-list' }, ...list.map((x) => {
      const box = el('input', { type: 'checkbox', dataset: { [data]: x.key } });
      box.checked = ok(x) && ticked(letter, x.key);
      box.disabled = !ok(x);
      if (ok(x)) boxes.push([letter, x.key, box]);
      return el('li', { className: ok(x) ? '' : 'is-disabled' }, el('label', { className: 'pc-check' }, box, ' ' + x.key),
        ok(x) ? null : el('p', { className: 'pc-note', dataset: { linkRefused: x.key } }, letter === 'b' ? why(x.why, x.name, x.face) : notTaken(x)));
    }));
    const head = (key) => el('h4', { className: 'pc-props-sub' }, t(key));
    const layout = items.sketches.length || items.planes.length || items.axes.length || items.points.length;
    const body = el('div', { dataset: { linkCard: nameOf(file) } },
      el('p', {}, t(layout ? 'mw1452.card_file' : 'mw1451.card_file', { file: nameOf(file) })),
      items.bodies.length ? null : el('p', { className: 'pc-note', dataset: { linkNoBodies: '' } }, t('mw1452.no_bodies')),
      ...(items.bodies.length ? [layout ? head('mw1452.bodies') : null, group('b', 'linkBody', items.bodies, (x) => !!x.cap)] : []),
      ...(items.sketches.length ? [head('mw1452.sketches'), group('s', 'linkSketch', items.sketches, (x) => !x.why)] : []),
      ...(items.planes.length ? [head('mw1452.planes'), group('p', 'linkPlane', items.planes, (x) => !x.why)] : []),
      ...(items.axes.length ? [head('mw1489.axes'), group('a', 'linkAxis', items.axes, (x) => !x.why)] : []),
      ...(items.points.length ? [head('mw1489.points'), group('t', 'linkPoint', items.points, (x) => !x.why)] : []));
    // 0.16 MW.1508: faces, edges and curves picked in a view of the other file, linked as one reference body
    const chosen = new Set();
    let preview = null;
    if (pickable && items.refs.byKey.size) {
      let touched = false;
      body.addEventListener('change', (e) => { if (e.target.dataset?.linkBody !== undefined) touched = true; });
      const note = el('p', { className: 'pc-note', dataset: { linkUnticked: '' } });
      const open = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { linkPickButton: '' } }, t('mw1508.pick_button'));
      open.onclick = () => {
        preview = mountPreview({
          el, items: items.refs, picked: chosen, words: items.refs.words,
          onChange: () => {
            // picking a piece means the piece, not every body with it: untick the bodies once, unless the person set them
            if (touched) return;
            touched = true;
            const boxesOfBodies = boxes.filter(([letter, , box]) => letter === 'b' && box.checked);
            for (const [, , box] of boxesOfBodies) box.checked = false;
            if (boxesOfBodies.length) note.textContent = t('mw1508.unticked');
          },
        });
        open.replaceWith(preview.node);
      };
      body.append(open, note);
    }
    const ticks = () => {
      const p = { b: new Set(), s: new Set(), p: new Set(), a: new Set(), t: new Set() };
      for (const [letter, k, box] of boxes) if (box.checked) p[letter].add(k);
      p.r = chosen;
      return p;
    };
    // 0.16 MW.1810: where to put it
    let where = null;
    if (place) {
      where = placeSection({ el, part: ST.part, at: ST.part.features.length, built: place.built, place: null, buildPart: host.buildPart, trial: (p) => { const c = structuredClone(ST.part); place.make(c, ticks(), p); return c; } });
      body.append(where.node);
      body.addEventListener('change', (e) => { if (e.target.type === 'checkbox' && e.target.dataset.linkPlaceFlip === undefined) where.node.querySelector('[data-link-place="move0"]').dispatchEvent(new Event('input')); });
    }
    const ch = await ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['link', t('mw1451.do_link'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    preview?.dispose();
    const at = where?.value() || null;
    where?.dispose();
    if (ch !== 'link') return null;
    const picked = ticks();
    picked.place = at;
    if (!Object.values(picked).some((set) => set.size)) { say('mw1452.none_ticked'); return null; }
    return picked;
  }

  /** The steps of one link, at `place`; more than one are one set, placed together (MW.1810). */
  function make(part, d, items, picked, place, name) {
    const src = { ...d, place, set: null };
    const f = picked.b.size ? L.linkStep(part, src, items.bodies, picked.b, name) : null;
    const g = picked.r.size ? R.refStep(part, src, items.refs, picked.r, f ? t('mw1508.name_refs', { name }) : name) : null;
    const k = picked.s.size || picked.p.size || picked.a.size || picked.t.size ? L.linkLayout(part, src, items.sketches, items.planes, picked, f ? t('mw1452.name_sketches', { name }) : name, items) : null;
    const made = [f, g, k].filter(Boolean);
    if (made.length > 1) for (const x of made) x.partLink.set = made[0].id;
    return { f, k, g };
  }

  const stemOf = (file) => nameOf(file).replace(/(\.partcraft)?\.json$/i, '');
  async function link() {
    if (!(await ready())) return;
    if (ST.part.mirrored) { await tell(t('mw1451.link'), t('fixedbody.why.mirrored')); return; }
    const d = await choose();
    if (!d) return;
    const items = await itemsFrom(d);
    if (!items) return;
    // a file with bodies is linked for its bodies unless more is ticked; a layout with no solid comes ticked
    const solid = items.bodies.some((x) => x.cap);
    const name = t('mw1451.step_name', { name: stemOf(d.file) });
    const picked = await card(t('mw1451.link'), d.file, items, (l) => l === 'b' || !solid, { pickable: true, place: { built: await host.buildPart(structuredClone(ST.part)), make: (part, p, place) => make(part, d, items, p, place, name) } });
    if (!picked) return;
    seen.set(d.file, { hash: d.hash }); cache.set(d.file, d);
    const made = commit(t('mw1451.undo_link'), () => make(ST.part, d, items, picked, picked.place, name));
    await built();
    const bad = [made.f, made.g, ...(made.k ? L.layoutMembers(ST.part, made.k.id) : [])].filter(Boolean).find((f) => ST.regen?.results.get(f.id)?.status !== 'ok');
    if (bad) { status(ST.regen?.results.get(bad.id)?.message || t('fixedbody.why.failing', { name: bad.name }), true); return; }
    if (made.k) status([t('mw1452.linked', { b: picked.b.size, s: picked.s.size, p: picked.p.size, file: nameOf(d.file) }),
      picked.a.size || picked.t.size ? t('mw1489.linked_more', { a: picked.a.size, t: picked.t.size }) : null].filter(Boolean).join(' '), true);
    else if (made.g) status([picked.b.size ? t(picked.b.size === 1 ? 'mw1451.linked_one' : 'mw1451.linked', { n: picked.b.size, file: nameOf(d.file) }) : null,
      t('mw1508.linked', { f: made.g.lref.faces.length, c: made.g.lref.curves.length, file: nameOf(d.file) })].filter(Boolean).join(' '), true);
    else say(picked.b.size === 1 ? 'mw1451.linked_one' : 'mw1451.linked', { n: picked.b.size, file: nameOf(d.file) });
  }

  const countWords = (bodies, layouts) => {
    const words = [];
    if (bodies.length) words.push(t('mw1451.updated', { replaced: bodies.flatMap((p) => p.replaced).length, added: bodies.flatMap((p) => p.added).length, gone: bodies.flatMap((p) => p.gone).length }));
    if (layouts.length) words.push(t('mw1452.updated', { replaced: layouts.flatMap((p) => p.replaced).length, added: layouts.flatMap((p) => p.added).length, gone: layouts.flatMap((p) => p.gone).length }));
    const gone = [...bodies.flatMap((p) => p.gone), ...layouts.flatMap((p) => p.gone.map((g) => g.name))], refused = [...bodies, ...layouts].flatMap((p) => p.refused);
    if (gone.length) words.push(t('mw1451.gone_names', { names: gone.join(', ') }));
    const lost = layouts.flatMap((p) => p.lost);
    if (lost.length) words.push(t('mw1452.lost', { names: lost.join(', ') }));
    if (refused.length) words.push(t('mw1451.refused_names', { names: refused.join(', ') }));
    return words.join(' ');
  };

  /** Take `d`'s bodies, sketches and planes into everything that came from `file`, as ONE undo step. */
  async function apply(file, d, label, pickFor = null) {
    const items = await itemsFrom(d);
    if (!items) return false;
    const steps = L.linkSteps(ST.part).filter((f) => f.partLink.file === file);
    const links = (ST.part.layoutLinks || []).filter((l) => l.partLink.file === file);
    const plans = [], layouts = [];
    for (const f of steps) {
      if (f.lref) { plans.push(R.planRefs(ST.part, f.id, items.refs)); continue; }   // MW.1508: its picks are found again by name
      const pick = pickFor ? await pickFor(f.partLink.picks.map((k) => ['b', k]), items) : null;
      if (pick === false) return false;
      plans.push(L.planUpdate(ST.part, f.id, items.bodies, { pick: pick && pick.b }));
    }
    for (const l of links) {
      const pick = pickFor ? await pickFor(l.partLink.picks.map((k) => [k[0], k.slice(2)]), items) : null;
      if (pick === false) return false;
      const p = L.planLayout(ST.part, l.id, items.sketches, items.planes, { pick, axes: items.axes, points: items.points });
      p.lost = lostCurves(l, p);
      layouts.push(p);
    }
    if (plans.some((p) => !p.data && !p.got)) { await tell(label, t('mw1451.nothing_left', { file: nameOf(d.file) })); return false; }
    ST.linkOp = true;
    try {
      commit(label, () => { for (const p of plans) (p.got ? R.applyRefs : L.applyUpdate)(ST.part, p.stepId, p, d); for (const p of layouts) L.applyLayout(ST.part, p.linkId, p, d); });
    } finally { ST.linkOp = false; }
    seen.set(d.file, { hash: d.hash }); cache.set(d.file, d);
    await built();
    const refPlans = plans.filter((p) => p.got), bodyPlans = plans.filter((p) => !p.got);
    status([countWords(bodyPlans, layouts), ...refPlans.map((p) => (p.empty ? t('mw1508.all_gone', { names: p.gone.join(', ') })
      : [t('mw1508.updated', { n: p.replaced.length }), p.gone.length ? t('mw1451.gone_names', { names: p.gone.join(', ') }) : null].filter(Boolean).join(' ')))].filter(Boolean).join(' '), true);
    host.renderProps();
    return true;
  }
  /** "Outline: circle" for every curve a surviving sketch no longer has. */
  function lostCurves(link, plan) {
    const out = [];
    for (const { x, local } of plan.sketches) {
      const f = local && P.featureById(ST.part, local);
      if (!f) continue;
      const still = new Set(x.sketch.entities.map((e) => e.id)), gone = f.sketch.entities.filter((e) => e.type !== 'point' && !still.has(e.id));
      if (gone.length) out.push(t('mw1452.lost_curves', { name: x.name, n: gone.length }));
    }
    return out;
  }

  async function update(file) {
    if (!(await ready())) return;
    await look(file, true);
    let d = cache.has(file) ? { file, ...cache.get(file) } : null;
    if (!d) d = await choose();
    if (!d) return;
    d.hash = d.hash || L.fileHash(d.part);
    d.file = file;
    await apply(file, d, t('mw1451.undo_update'));
  }
  async function relink(file) {
    if (!(await ready())) return;
    const d = await choose();
    if (!d) return;
    await apply(file, d, t('mw1451.undo_relink'), async (picks, items) => {   // (a reference body of picks is matched by name, with no card)
      const had = new Set(picks.map(([l, k]) => l + ':' + k));
      const all = [...items.bodies.map((x) => 'b:' + x.key), ...items.sketches.map((x) => 's:' + x.key), ...items.planes.map((x) => 'p:' + x.key),
        ...items.axes.map((x) => 'a:' + x.key), ...items.points.map((x) => 't:' + x.key)];
      const some = all.some((k) => had.has(k));
      return (await card(t('mw1451.relink_title'), d.file, items, (l, k) => !some || had.has(l + ':' + k))) || false;
    });
  }
  function breakAll(file) {
    const steps = L.linkSteps(ST.part).filter((f) => f.partLink.file === file);
    const links = (ST.part.layoutLinks || []).filter((l) => l.partLink.file === file);
    if (!steps.length && !links.length) return;
    commit(t('mw1451.undo_break'), () => { for (const f of steps) L.breakLink(ST.part, f.id); for (const l of links) L.breakLayout(ST.part, l.id); });
    seen.delete(file); cache.delete(file);
    say('mw1451.broken', { file: nameOf(file) });
  }

  // ---------------------------------------------------------------- 0.16 MW.1810: Edit place
  /** The groups of one file's row: [{ id, ids, name, place }]. */
  function placedSets(file) {
    const items = [...L.linkSteps(ST.part).filter((f) => f.partLink.file === file), ...(ST.part.layoutLinks || []).filter((l) => l.partLink.file === file)];
    const out = [], done = new Set();
    for (const x of items) {
      if (done.has(x.id)) continue;
      const ids = PL.setOf(ST.part, x.id);
      ids.forEach((i) => done.add(i));
      out.push({ id: x.id, ids, name: x.name, place: x.partLink.place || null });
    }
    return out;
  }
  const short = (v) => v.map((x) => +x.toFixed(3)).join(', ');
  function placeWords(place) {
    if (!place) return t('mw1810.as_file');
    const words = [];
    if (place.onto?.point) words.push(t('mw1810.said_point'));
    if (place.onto?.plane) words.push(t(place.onto.flip ? 'mw1810.said_plane_flip' : 'mw1810.said_plane'));
    if (place.move.some(Boolean)) words.push(t('mw1810.said_move', { v: short(place.move) }));
    if (place.turn.some(Boolean)) words.push(t('mw1810.said_turn', { v: short(place.turn) }));
    return words.join('; ');
  }
  const lostIds = () => new Set([...(ST.regen?.placed || [])].filter(([, g]) => g.lost).map(([id]) => id));
  function placeNote(file) {
    const lost = lostIds();
    return placedSets(file).map((s) => t('mw1810.row', { name: s.name, where: placeWords(s.place) }) + (s.ids.some((i) => lost.has(i)) ? ' ' + t('mw1810.lost') : '')).join(' · ');
  }
  async function editPlace(id) {
    if (!(await ready())) return;
    const item = PL.itemOf(ST.part, id);
    if (!item) return;
    const ids = PL.setOf(ST.part, id), at = PL.startOf(ST.part, ids);
    const before = structuredClone(ST.part);
    before.features = before.features.slice(0, at);
    before.rollback = null;
    const where = placeSection({
      el, part: ST.part, at, built: await host.buildPart(before), place: item.partLink.place || null, buildPart: host.buildPart,
      trial: (p) => { const c = structuredClone(ST.part); PL.applyPlace(c, ids, p); return c; },
    });
    const ch = await ask({ title: t('mw1810.title', { name: item.name }), body: where.node, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['apply', t('mw1810.apply'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    const value = where.value();
    where.dispose();
    if (ch !== 'apply') return;
    const later = PL.laterStep(ST.part, value, at);
    if (later) { await tell(t('mw1810.place'), t('mw1810.refuse_later', { name: later.name })); return; }
    ST.linkOp = true;
    try { commit(t('mw1810.undo'), () => PL.applyPlace(ST.part, ids, value)); } finally { ST.linkOp = false; }
    await built();
    status(t('mw1810.placed', { name: item.name }), true);
    host.renderProps();
  }

  const detailOf = (r) => [r.faces || r.curves ? t('mw1508.detail', { f: r.faces || 0, c: r.curves || 0 }) : null,
    r.bodies || !(r.sketches || r.planes || r.axes || r.points || r.faces || r.curves) ? t(r.bodies === 1 ? 'mw1451.bodies_one' : 'mw1451.bodies', { n: r.bodies }) : null,
    r.sketches || r.planes ? t('mw1452.detail', { s: r.sketches, p: r.planes }) : null,
    r.axes || r.points ? t('mw1489.detail', { a: r.axes, t: r.points }) : null].filter(Boolean).join(', ');

  // ---------------------------------------------------------------- a linked sketch, plane, axis or point (read-only)
  /** A block that came with a link is the other file's: the words saying so, or null. */
  const blockReadOnly = (id) => {
    const l = ST.part && L.linkedBlocks(ST.part).get(id);
    return l ? t('mw1452.read_only', { name: ST.part.sketchBlocks.find((d) => d.id === id)?.name || id, file: nameOf(l.partLink.file) }) : null;
  };
  const linkOf = (f) => ST.part.layoutLinks?.find((l) => l.id === f.linked);
  /** The words for why a linked sketch or plane cannot be changed here. */
  const readOnly = (f) => t(f.linkGone ? 'mw1452.gone_member' : 'mw1452.read_only', { name: f.name, file: nameOf(linkOf(f)?.partLink.file || '') });
  async function deleteLink(linkId) {
    const l = ST.part.layoutLinks?.find((x) => x.id === linkId);
    if (!l) return;
    const users = L.layoutUsers(ST.part, linkId);
    const ch = await ask({ title: t('app.feature.delete_title', { name: l.name }), text: users.length ? t('mw1452.delete_users', { name: l.name, names: users.map((f) => f.name).join(', ') }) : t('mw1452.delete_text', { name: l.name }),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['delete', t('app.btn.delete_all'), 'pc-btn btn-plot btn-danger btn-xs-cc is-primary']] });
    if (ch !== 'delete') return;
    commit(t('app.undo.delete'), () => L.deleteLayout(ST.part, linkId));
    ST.sel = null; ST.hsel = [];
    host.renderAll();
    say('mw1452.deleted', { name: l.name });
  }
  function breakOne(linkId) {
    const l = ST.part.layoutLinks?.find((x) => x.id === linkId);
    if (!l) return;
    commit(t('mw1451.undo_break'), () => L.breakLayout(ST.part, linkId));
    say('mw1451.broken', { file: nameOf(l.partLink.file) });
  }
  /** The part panel of a linked sketch or plane. */
  function memberProps(f) {
    const l = linkOf(f);
    return [el('div', { dataset: { linkMember: f.id } }, el('p', { className: 'pc-note' }, readOnly(f)),
      el('div', { className: 'pc-actions' },
        btn(t('mw359.break'), () => breakOne(l.id), 'pc-btn btn-line btn-xs-cc', { dataset: { memberBreak: '' } }),
        btn(t('mw1452.delete_link'), () => deleteLink(l.id), 'pc-btn btn-line btn-xs-cc', { dataset: { memberDelete: '' } })))];
  }

  /** The Links list of the part panel; null in a part that has never held a linked body. */
  function list() {
    if (ST.mode !== 'model' || !ST.part || !(P.usesLinkedBodies(ST.part) || ST.part.layoutLinks?.length || ST.part.features.some((f) => f.lref))) return null;
    const all = rows();
    const out = all.map((r) => ({
      file: r.file, state: r.state, detail: detailOf(r), note: placeNote(r.file) || null,
      buttons: [
        ...placedSets(r.file).map((s, i, all) => btn(all.length > 1 ? t('mw1810.edit_of', { name: s.name }) : t('mw1810.edit'), () => editPlace(s.id), 'pc-btn btn-line btn-xs-cc', { dataset: { linkPlaceEdit: s.id } })),
        btn(t('mw359.update'), () => update(r.file), 'pc-btn btn-plot btn-xs-cc' + (r.state === 'changed' ? ' is-primary' : ''), { dataset: { linkUpdate: r.file } }),
        btn(t('mw359.relink'), () => relink(r.file), 'pc-btn btn-line btn-xs-cc', { dataset: { linkRelink: r.file } }),
        btn(t('mw359.break'), () => breakAll(r.file), 'pc-btn btn-line btn-xs-cc', { dataset: { linkBreak: r.file } }),
      ],
    }));
    return drawLinks(el, { data: { bodyLinks: String(all.length) }, title: t('mw1451.links'), note: t(ST.part.layoutLinks?.length ? 'mw1452.links_note' : 'mw1451.links_note'),
      changed: 0, rows: out, none: t('mw1451.links_none'),
      actions: [all.length ? btn(t('mw359.check'), () => check({ ask: true }), 'pc-btn btn-line btn-xs-cc', { dataset: { linkCheck: '' } }) : null] });
  }

  return { link, list, opened, check, seen, readOnly, memberProps, deleteLink, blockReadOnly };
}
