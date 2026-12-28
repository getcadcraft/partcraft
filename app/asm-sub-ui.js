/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-sub-ui.js — the page side of 0.12 ORS4.4 / ORS4.6: inserting an assembly as a sub-assembly (a copy or linked), its panel
 * (update from the file, unlink, another copy, save as its own file, dissolve, remove, move), joint couplings (the dialog, a coupling's
 * panel, the block in a joint's panel) and the robot export window. The logic is in asm-sub.js, asm-couple.js and asm-robot.js.
 *
 *   createAsmLinks(ctx) → { insertText(text, fileName), pickInsert(), subSections(group), remove(groupId), couplingDialog(preset),
 *     couplingSections(c), jointSections(joint), robotDialog(), select(kind, id) }
 *   ctx = { ST, root, el, btn, field, numInput, selectInput, check, msg, ask, status, download, commitAsm, renderAll, highlightAsm,
 *           buildPart, instById, jointById, placeBeside, stl, zip, fill(dl, rows) }
 * A web page cannot watch a file on disk: a linked sub-assembly changes only when the person presses "Update from the file" and picks it.
 */
import { asmExportView, exportCopies } from './asm-out.js';   // MW.1479
import * as A from './assembly.js';
import * as SUB from './asm-sub.js';
import * as CP from './asm-couple.js';
import * as V from './vec.js';
import { t } from './i18n.js';
import { commaRows, says } from './decimal-comma.js';   // MW.1746
import { runSlide } from './asm-slide-ui.js';   // 0.16 MW.1034
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import { readSize } from './typed-size.js';   // 0.14 MW.164

export const isAssemblyText = (text) => /"format"\s*:\s*"partcraft-assembly"/.test(String(text).slice(0, 400));

export function createAsmLinks(ctx) {
  const { ST, el, btn, field, numInput, selectInput, check, msg, ask, status, download } = ctx;
  const asm = () => ST.asm;
  const f3 = (v) => V.fmt(v, 3);
  const okCancel = (ok) => [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', ok, 'pc-btn btn-plot btn-xs-cc is-primary']];
  const select = (kind, id) => { ST.asmSel = id ? { kind, id } : null; ST.jointPick = null; ctx.renderAll(); ctx.highlightAsm(); };
  const safeName = (s) => (s || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly';

  function fileInput(attr, onText) {
    const input = el('input', { type: 'file', className: 'visually-hidden', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true', [attr]: '' });
    input.addEventListener('change', async () => {
      const f = input.files[0];
      input.value = '';
      if (f && asm()) onText(await f.text(), f.name);
    });
    ctx.root.append(input);
    return input;
  }
  const insertIn = fileInput('data-insert-sub', (text, name) => insertText(text, name));
  let updating = null;
  const updateIn = fileInput('data-update-sub', (text, name) => updateText(updating, text, name));

  const read = async (text, name) => {
    try { return A.readAssembly(text); } catch (err) { await ask({ log: 'error', title: t('app.file.cannot_open', { name }), text: err.message, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return null; }
  };

  /** The lowest X of a source assembly placed by itself (its parts are built to know). */
  async function minX(src) {
    const builds = new Map();
    for (const [pid, p] of Object.entries(src.parts)) builds.set(pid, await ctx.buildPart(p.part));
    const world = A.placeAll(src, builds).world;
    let lo = Infinity;
    for (const i of src.instances) {
      const b = builds.get(i.part)?.stats?.bbox;
      if (!b) continue;
      for (let c = 0; c < 8; c++) lo = Math.min(lo, V.applyMat(world.get(i.id), [c & 1 ? b.max[0] : b.min[0], c & 2 ? b.max[1] : b.min[1], c & 4 ? b.max[2] : b.min[2]])[0]);
    }
    return Number.isFinite(lo) ? lo : 0;
  }

  async function insertText(text, name, still = () => true) {   // → why nothing went in (MW.1019), else undefined
    const src = await read(text, name);
    if (!src) return;
    const how = await ask({ title: t('asm.sub.insert.title', { name: src.name }), text: t('asm.sub.insert.text', { file: name, parts: src.instances.length, joints: src.joints.length }),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['link', t('asm.sub.insert.linked'), 'pc-btn btn-line btn-xs-cc'], ['copy', t('asm.sub.insert.copy'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (how !== 'copy' && how !== 'link') return;
    if (!still()) return;
    status(t('asm.sub.insert.building'), true);
    const at = V.translation([ctx.placeBeside() + 20 - await minX(src), 0, 0]);
    if (!asm() || !still()) return;
    try { SUB.insertSub(JSON.parse(JSON.stringify(asm())), src, { at }); } catch (err) { status(err.message); return err.message; }   // tried on a copy first: a refusal changes nothing
    const g = ctx.commitAsm(t('asm.sub.undo.insert'), () => SUB.insertSub(asm(), src, { at, linked: how === 'link', file: name }));
    select('sub', g.id);
    status(t(how === 'link' ? 'asm.sub.insert.done_linked' : 'asm.sub.insert.done', { name: g.name, n: SUB.subMembers(asm(), g.id).length, file: name }) + (src.cuts?.length ? ' ' + t('mw782.sub_cuts', { n: src.cuts.length }) : ''), true);   // MW.782: a file's own cuts are not brought in
  }

  async function updateText(gid, text, name) {
    const g = gid && SUB.subById(asm(), gid);
    const src = g && await read(text, name);
    if (!src) return;
    if (g.source.name && src.name !== g.source.name) {
      const go = await ask({ title: t('asm.sub.update.other_title'), text: t('asm.sub.update.other_text', { was: g.source.name, now: src.name, file: name }), buttons: okCancel(t('asm.sub.update.go')) });
      if (go !== 'ok') return;
    }
    // every occurrence linked to the same version of the same file is updated together
    const same = (asm().subs || []).filter((o) => !o.parent && o.source.linked && o.source.file === g.source.file && o.source.hash === g.source.hash).map((o) => o.id);
    const ids = same.includes(gid) ? same : [gid];
    const edited = ids.some((id) => SUB.editedHere(asm(), id));
    if (SUB.sourceHash(src) === g.source.hash && !edited && ids.every((id) => SUB.sameTalk(asm(), id, src))) { status(t('asm.sub.update.same', { file: name })); return; }   // MW.1502: a new conversation is read in too
    if (edited) {
      const go = await ask({ title: t('asm.sub.update.edited_title'), text: t('asm.sub.update.edited_text'), buttons: okCancel(t('asm.sub.update.go')) });
      if (go !== 'ok') return;
    }
    const run = (target) => ids.map((id) => SUB.updateSub(target, id, JSON.parse(JSON.stringify(src))));
    try { run(JSON.parse(JSON.stringify(asm()))); } catch (err) { status(err.message); return; }
    const reps = ctx.commitAsm(t('asm.sub.undo.update'), () => { const r = run(asm()); for (const id of ids) SUB.subById(asm(), id).source.file = name.slice(0, 200); return r; });
    select('sub', gid);
    const lost = reps.flatMap((r) => r.lostJoints);
    status(t('asm.sub.update.done', { n: ids.length, added: reps[0].added, removed: reps[0].removed }) + (lost.length ? ' ' + t('asm.sub.update.lost', { names: lost.join(', ') }) : ''), true);
    if (lost.length) await ask({ title: t('asm.sub.update.lost_title'), text: t('asm.sub.update.lost', { names: lost.join(', ') }), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  }

  async function remove(gid) {
    const g = SUB.subById(asm(), gid);
    const members = new Set(SUB.subMembers(asm(), gid).map((i) => i.id));
    if (members.size === asm().instances.length) { status(t('app.asm.keep_one')); return; }
    const outside = asm().joints.filter((j) => members.has(j.a.inst) !== members.has(j.b.inst)).length;
    const go = await ask({ title: t('app.asm.remove_title', { name: g.name }), text: t('asm.sub.remove_text', { parts: members.size, joints: outside }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.remove'), 'pc-btn btn-plot btn-danger btn-xs-cc is-primary']] });
    if (go !== 'ok') return;
    ctx.commitAsm(t('asm.sub.undo.remove'), () => SUB.removeSub(asm(), gid));
    select(null, null);
    status(t('app.asm.removed', { name: g.name }));
  }

  function copyOf(gid) {
    const members = SUB.subMembers(asm(), gid);
    let lo = Infinity;
    for (const i of members) {
      const box = ST.asmBuilds.get(i.part)?.stats?.bbox;
      if (box) for (let c = 0; c < 8; c++) lo = Math.min(lo, V.applyMat(ST.asmPlace.world.get(i.id), [c & 1 ? box.max[0] : box.min[0], c & 2 ? box.max[1] : box.min[1], c & 4 ? box.max[2] : box.min[2]])[0]);
    }
    const dx = ctx.placeBeside() + 20 - (Number.isFinite(lo) ? lo : 0);
    const world = ST.asmPlace.world;
    const g = ctx.commitAsm(t('asm.sub.undo.copy'), () => {
      const from = SUB.subById(asm(), gid);
      const root = ctx.instById(from.root);
      root.place = [...world.get(root.id)];   // the copy goes beside where this one is now
      return SUB.copySub(asm(), gid, V.translation([dx, 0, 0]));
    });
    select('sub', g.id);
    status(t('app.asm.inserted', { name: g.name }));
  }

  /** The panel of a sub-assembly. → { head, nodes } */
  function subSections(g) {
    const members = SUB.subMembers(asm(), g.id);
    const free = A.freeIds(asm()).has(g.root);
    const dl = el('dl', { className: 'pc-dl', dataset: { subFacts: g.id } });
    ctx.fill(dl, [
      [t('asm.sub.f.source'), g.source.name || t('mw765.made_here')],   // 0.15 MW.765
      [t('asm.sub.f.kind'), g.source.linked ? t('asm.sub.f.linked', { file: g.source.file }) : t('asm.sub.f.copy')],
      [t('app.asm.facts_instances'), members.length],
      [t('app.inst.position'), members.some((i) => i === asm().instances[0]) ? t('app.inst.grounded') : free ? t('app.inst.not_joined') : t('app.inst.by_joints')]]);
    const nodes = [dl];
    const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-sub-name', value: g.name, maxLength: 80 });
    nameIn.addEventListener('change', () => rename(g.id, nameIn.value));
    nodes.push(el('div', { className: 'pc-block pc-props' }, ...field(t('app.props.name'), nameIn)));
    if (g.gen && ST.asmGen) nodes.push(ST.asmGen.section(g));   // 0.16 MW.1669: built by a script
    if (g.parent) nodes.push(el('p', { className: 'pc-note' }, t('asm.sub.inner_note', { name: SUB.subById(asm(), g.parent).name })));
    if (g.source.linked) nodes.push(el('p', { className: 'pc-note', dataset: { subLinkNote: '' } }, t('asm.sub.link_note')));
    if (SUB.editedHere(asm(), g.id)) nodes.push(msg(t('asm.sub.edited_note')));
    if (free && !g.parent) {
      const d = [0, 0, 0];
      const ins = ['X', 'Y', 'Z'].map((ax, k) => { const i = el('input', { type: 'number', className: 'pc-input', id: 'pc-sub-move-' + ax.toLowerCase(), value: '0', step: 'any', dataset: { subMove: ax.toLowerCase() } }); i.dataset.pcNum = '1'; PU.boxFor(i, 0); i.addEventListener('change', () => { d[k] = PU.boxMm(i.value) || 0; }); return i; });
      nodes.push(el('div', { className: 'pc-block pc-props' }, el('span', { className: 'pc-props-sub' }, t('ui.asm.move.title')),
        ...field(t('ui.asm.move.delta', { axis: 'X' }), ins[0]), ...field(t('ui.asm.move.delta', { axis: 'Y' }), ins[1]), ...field(t('ui.asm.move.delta', { axis: 'Z' }), ins[2]),
        el('span', { className: 'span pc-actions' }, btn(t('ui.asm.move.go'), () => {
          ins.forEach((i, k) => { d[k] = PU.boxMm(i.value) || 0; });
          try {
            const root = ctx.instById(g.root);
            const to = A.movePlace(root.place, { move: [...d] });
            ctx.commitAsm(t('ui.asm.move.go'), () => A.moveInstance(asm(), g.root, to));
            status(t('ui.asm.move.done', { name: g.name }));
          } catch (err) { status(err.message); }
        }, 'pc-btn btn-line btn-xs-cc', { dataset: { subMoveGo: '' } }),
        btn(t('ui.asm.slide.go'), () => {
          ins.forEach((i, k) => { d[k] = PU.boxMm(i.value) || 0; });
          const root = ctx.instById(g.root);
          runSlide({ asm: () => ST.asm, builds: () => ST.asmBuilds, M: () => ST.M, status }, { id: g.root, name: g.name, move: [...d], apply: (m) => {   // 0.16 MW.1034
            try { ctx.commitAsm(t('ui.asm.slide.go'), () => A.moveInstance(asm(), g.root, A.movePlace(root.place, { move: m }))); } catch (err) { status(err.message); }
          } });
        }, 'pc-btn btn-line btn-xs-cc', { dataset: { subSlideGo: '' } }))));
    }
    if (ST.mirrorUi?.subSection) nodes.push(ST.mirrorUi.subSection(g));   // 0.14 MW.557
    nodes.push(el('div', { className: 'pc-block pc-actions' },
      g.source.linked && !g.parent ? btn(t('asm.sub.update'), () => { updating = g.id; updateIn.click(); }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { subUpdate: '' } }) : null,
      g.source.linked && !g.parent ? btn(t('asm.sub.unlink'), () => { ctx.commitAsm(t('asm.sub.undo.unlink'), () => SUB.unlinkSub(asm(), g.id)); status(t('asm.sub.unlinked', { name: g.name })); }, 'pc-btn btn-line btn-xs-cc', { dataset: { subUnlink: '' } }) : null,
      !g.parent ? btn(t('app.inst.insert_copy'), () => copyOf(g.id), 'pc-btn btn-line btn-xs-cc', { dataset: { subCopy: '' } }) : null,
      btn(t('asm.sub.save_as'), () => {
        try {
          const out = SUB.extractSub(asm(), g.id);
          const file = safeName(g.source.name || g.name) + '.partcraft-asm.json';
          download(A.toJSON(out), file, 'application/json');
          status(t('app.asm.saved', { file }));
        } catch (err) { status(err.message); }
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { subSave: '' } }),
      btn(t('asm.sub.dissolve'), async () => {
        // 0.16 MW.1502: the file's conversation goes with the group, so that is said first
        const n = SUB.subById(asm(), g.id)?.talk?.turns.length || 0;
        if (n && await ask({ title: t('asm.sub.dissolve'), text: t('talk.asm.dissolve_drops', { name: g.name, n }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('asm.sub.dissolve'), 'pc-btn btn-plot btn-xs-cc is-primary']] }) !== 'ok') return;
        if (!SUB.subById(asm(), g.id)) return;
        const world = ST.asmPlace.world;
        ctx.commitAsm(t('asm.sub.undo.dissolve'), () => SUB.dissolveSub(asm(), g.id, world));
        select(null, null);
        status(t('asm.sub.dissolved', { name: g.name }));
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { subDissolve: '' }, title: t('asm.sub.dissolve.title') }),
      btn(t('app.btn.remove'), () => remove(g.id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { subRemove: '' } })));
    return { head: g.name, nodes };
  }

  // ---------------------------------------------------------------- couplings
  const valueWords = (k) => t('asm.joint.value.' + k.toLowerCase());
  const endWords = (e) => t('asm.couple.end', { joint: ctx.jointById(e.joint)?.name || e.joint, value: valueWords(e.key) });
  const values = () => asm().joints.flatMap((j) => A.dofOf(j).map((k) => [j.id + '|' + k, endWords({ joint: j.id, key: k })]));
  const parseEnd = (s) => { const [joint, key] = s.split('|'); return { joint, key }; };
  const camText = (pts) => pts.map((p) => p[0] + ' ' + p[1]).join('\n');
  const parseCam = (s) => commaRows(s).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[\s,;]+/).map(Number));

  /** The inputs for a kind's numbers, writing into `d`. */
  function numberFields(type, d, changed) {
    const out = [];
    const n = (label, key, attr) => { const kind = key === 'za' || key === 'zb' ? 'count' : 'length'; const i = numInput(d[key], (v) => { d[key] = v; changed?.(key, v); }, { kind }); i.dataset[attr] = ''; i.addEventListener('input', () => { const r = readSize(i.value, { kind }); if (r.ok) d[key] = r.value; }); out.push(...field(label, i)); };
    if (type === 'gear') { n(t('asm.couple.za'), 'za', 'coupleZa'); n(t('asm.couple.zb'), 'zb', 'coupleZb'); }
    else if (type === 'rack') n(t('asm.couple.diameter'), 'diameter', 'coupleDiameter');
    else if (type === 'screw') n(t('asm.couple.lead'), 'lead', 'coupleLead');
    else {
      const ta = el('textarea', { className: 'pc-input', rows: 6, id: 'pc-cam-points', spellcheck: false, dataset: { coupleCam: '' } });
      ta.value = d.cam;
      ta.addEventListener('input', () => { d.cam = ta.value; });
      ta.addEventListener('change', () => changed?.('cam', ta.value));
      out.push(...field(says(t('asm.couple.cam_table')), ta));
      const c = check(t('asm.couple.smooth'), d.smooth, (v) => { d.smooth = v; changed?.('smooth', v); });
      c.dataset.coupleSmooth = '';
      out.push(c);
    }
    if (type !== 'cam') {
      const c = check(t('asm.couple.reverse'), d.reverse, (v) => { d.reverse = v; changed?.('reverse', v); });
      c.dataset.coupleReverse = '';
      out.push(c);
    }
    out.push(el('p', { className: 'span pc-note', dataset: { coupleNote: type } }, t('asm.couple.note.' + type)));
    return out;
  }
  const numbersOf = (type, d) => (type === 'cam' ? { points: parseCam(d.cam), smooth: d.smooth } : { za: d.za, zb: d.zb, diameter: d.diameter, lead: d.lead, reverse: d.reverse });

  async function couplingDialog(preset = {}) {
    const all = values();
    if (all.length < 1 || !asm().joints.length) { status(t('asm.couple.need_joints')); return; }
    const selected = ST.asmSel?.kind === 'joint' ? ctx.jointById(ST.asmSel.id) : null;
    const first = preset.driver || (selected && A.dofOf(selected).length ? selected.id + '|' + A.dofOf(selected)[0] : all[0]?.[0]);
    const d = { type: 'gear', driver: first, driven: all.find((v) => v[0] !== first)?.[0] || first, za: 20, zb: 40, diameter: 20, lead: 2, cam: '0 0\n180 10\n360 0', smooth: true, reverse: false };
    let error = '';
    for (;;) {
      const body = el('div', { dataset: { coupleDialog: '' } });
      const draw = () => {
        const sel = (label, key, options, attr) => { const s = selectInput(options, d[key], (v) => { d[key] = v; if (key === 'type') draw(); }); s.dataset[attr] = ''; return field(label, s); };
        body.replaceChildren(el('div', { className: 'pc-props' },
          ...sel(t('asm.couple.type'), 'type', CP.COUPLING_TYPES.map((k) => [k, t('asm.couple.type.' + k)]), 'coupleType'),
          ...sel(t('asm.couple.driver'), 'driver', all, 'coupleDriver'),
          ...sel(t('asm.couple.driven'), 'driven', all, 'coupleDriven'),
          ...numberFields(d.type, d)),
        error ? el('p', { className: 'pc-msg is-error', role: 'alert', dataset: { coupleError: '' } }, error) : '');
      };
      draw();
      if (await ask({ title: t('asm.couple.new'), body, buttons: okCancel(t('asm.couple.add')) }) !== 'ok') return;
      const add = (target) => CP.addCoupling(target, d.type, parseEnd(d.driver), parseEnd(d.driven), numbersOf(d.type, d));
      try { add(JSON.parse(JSON.stringify(asm()))); } catch (err) { error = err.message; continue; }
      const c = ctx.commitAsm(t('asm.couple.undo.add'), () => add(asm()));
      select('coupling', c.id);
      status(t('asm.couple.added', { name: c.name, driver: endWords(c.driver), driven: endWords(c.driven) }), true);
      return;
    }
  }

  function couplingSections(c) {
    const d = { za: c.za, zb: c.zb, diameter: c.diameter, lead: c.lead, cam: c.points ? camText(c.points) : '', smooth: !!c.smooth, reverse: !!c.reverse };
    /** One change of the coupling's numbers: tried on a copy, then one undo step. */
    const apply = (change) => {
      const run = (target) => {
        const x = target.couplings.find((o) => o.id === c.id);
        change(x);
        CP.applyCouplings(target);
      };
      try { run(JSON.parse(JSON.stringify(asm()))); } catch (err) { status(err.message); ctx.renderAll(); return; }
      ctx.commitAsm(t('asm.couple.undo.change'), () => run(asm()));
    };
    const changed = () => apply((x) => {
      const nums = CP.readNumbers(x.type, numbersOf(x.type, d));
      delete x.reverse; delete x.smooth;
      Object.assign(x, nums);
    });
    const grid = [el('span', { className: 'k' }, t('asm.couple.type')), el('span', {}, t('asm.couple.type.' + c.type)),
      el('span', { className: 'k' }, t('asm.couple.driver')), el('span', {}, endWords(c.driver)),
      el('span', { className: 'k' }, t('asm.couple.driven')), el('span', {}, endWords(c.driven)),
      ...numberFields(c.type, d, changed)];
    const phase = numInput(c.phase, (v) => apply((x) => { x.phase = v; }), { kind: CP.unitOf(c.driven.key) === 'deg' ? 'angle' : 'length' });
    phase.dataset.couplePhase = '';
    grid.push(...field(t(c.type === 'cam' ? 'asm.couple.phase_cam' : 'asm.couple.phase'), phase));
    const nowV = ctx.jointById(c.driven.joint)?.[c.driven.key] ?? 0;
    grid.push(el('span', { className: 'k' }, t('asm.couple.now')), el('span', { dataset: { coupleNow: '' } }, (CP.unitOf(c.driven.key) === 'deg' ? f3(nowV) + '°' : PU.sentence(f3(nowV) + ' mm'))));
    const nodes = [el('div', { className: 'pc-props' }, ...grid)];
    for (const p of ST.asmPlace?.problems || []) if (p.coupling === c.id) nodes.push(msg(p.message, 'is-error'));
    nodes.push(el('div', { className: 'pc-block pc-actions' }, btn(t('asm.couple.remove'), () => { ctx.commitAsm(t('asm.couple.undo.remove'), () => CP.removeCoupling(asm(), c.id)); select(null, null); status(t('app.asm.removed', { name: c.name })); }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { coupleRemove: '' } })));
    return { head: c.name, nodes };
  }

  /** In a joint's panel: the couplings it is part of, and the button to make one. */
  function jointSections(j) {
    if (!A.dofOf(j).length) return [];
    const mine = (asm().couplings || []).filter((c) => c.driver.joint === j.id || c.driven.joint === j.id);
    return [el('div', { className: 'pc-block', dataset: { jointCouplings: '' } }, el('span', { className: 'pc-props-sub' }, t('asm.couple.title')),
      mine.length ? el('ul', { className: 'pc-list' }, ...mine.map((c) => el('li', {}, el('span', { className: 'grow' }, t('asm.couple.row', { name: c.name, driver: endWords(c.driver), driven: endWords(c.driven) })),
        btn(t('asm.couple.open'), () => select('coupling', c.id), 'pc-linkbtn')))) : '',
      el('div', { className: 'pc-actions' }, btn(t('asm.couple.button'), () => couplingDialog(), 'pc-btn btn-line btn-xs-cc', { dataset: { coupleAdd: '' } })))];
  }

  // ---------------------------------------------------------------- the robot export window
  async function robotDialog() {
    const world = ST.asmPlace?.world;
    if (!world || asm().instances.some((i) => !ST.asmBuilds.get(i.part)?.mesh)) { status(t('ui.asm.export.building')); return; }
    const mod = await import('./asm-robot.js');
    // MW.1479: the robot description holds the copies of the saved view chosen for exports
    const held = () => exportCopies(asm()), view = asmExportView(asm()), total = asm().instances.length;
    if (view) status(t('mw1479.written', { name: view.name, n: held().instances.length, total }));
    const bare = Object.values(held().parts).filter((p) => !p.material).map((p) => p.name);
    const d = { urdf: true, mjcf: true, sdf: true, density: '', effort: mod.DEFAULTS.effort, velocity: mod.DEFAULTS.velocity, packageName: '', srdf: false };
    // MW.919: the planning groups the SRDF would hold, so they can be renamed before the export
    let chains = [], chainsWhy = '';
    try { chains = mod.srdfGroups(mod.robotModel(held(), ST.asmBuilds)); } catch (err) { chainsWhy = err.message; }
    const groupNames = {};
    let error = '';
    for (;;) {
      const text = (key, label, attr, type = 'text') => {
        const i = el('input', { type, className: 'pc-input', id: 'pc-robot-' + key.toLowerCase(), value: String(d[key]), step: 'any', dataset: { [attr]: '' } });
        i.addEventListener('input', () => { d[key] = i.value; });
        return field(label, i);
      };
      const boxes = mod.FORMATS.map((f) => { const c = check(t('asm.robot.format.' + f), d[f], (v) => { d[f] = v; }); c.dataset.robotFormat = f; return c; });
      const groups = el('div', { dataset: { robotGroups: '' }, hidden: !d.srdf },
        el('p', { className: 'pc-note' }, t('asm.robot.srdf_note')),
        chains.length ? el('table', { className: 'table table-sm align-middle' },
          el('thead', {}, el('tr', {}, el('th', {}, t('asm.robot.group')), el('th', {}, t('asm.robot.chain')))),
          el('tbody', {}, ...chains.map((g) => {
            const i = el('input', { type: 'text', className: 'pc-input', value: groupNames[g.chain.tip] ?? g.name, maxLength: 64, dataset: { robotGroup: g.chain.tip } });
            i.setAttribute('aria-label', t('asm.robot.group'));
            i.addEventListener('input', () => { groupNames[g.chain.tip] = i.value; });
            return el('tr', {}, el('td', {}, i), el('td', {}, t('asm.robot.chain_ends', { base: g.chain.base, tip: g.chain.tip })));
          }))) : el('p', { className: 'pc-note' }, chainsWhy || t('asm.robot.note.srdf_no_groups')));
      const srdfBox = check(t('asm.robot.srdf'), d.srdf, (v) => { d.srdf = v; groups.hidden = !v; });
      srdfBox.dataset.robotSrdf = ''; srdfBox.classList.add('span');
      const body = el('div', { dataset: { robotDialog: '' } },
        el('p', { className: 'pc-note' }, t('asm.robot.intro')),
        el('div', { className: 'pc-props' }, ...boxes,
          ...(bare.length ? [...text('density', t('asm.robot.density'), 'robotDensity', 'number'), el('p', { className: 'span pc-note' }, t('asm.robot.density_note', { parts: bare.join(', ') }))] : []),
          ...text('effort', t('asm.robot.effort'), 'robotEffort', 'number'), ...text('velocity', t('asm.robot.velocity'), 'robotVelocity', 'number'),
          el('p', { className: 'span pc-note' }, t('asm.robot.effort_note')),
          ...text('packageName', t('asm.robot.package'), 'robotPackage'), srdfBox),
        groups,
        error ? el('p', { className: 'pc-msg is-error', role: 'alert', dataset: { robotError: '' } }, error) : '');
      if (await ask({ title: t('asm.robot.title'), body, buttons: okCancel(t('asm.robot.go')) }) !== 'ok') return;
      let out;
      if (d.srdf) { status(t('asm.robot.srdf_working'), true); await new Promise((r) => setTimeout(r, 30)); }   // the sampling holds the page for a moment
      try {
        out = mod.exportRobot(held(), ST.asmBuilds, { formats: mod.FORMATS.filter((f) => d[f]), density: d.density === '' ? null : Number(d.density), effort: Number(d.effort), velocity: Number(d.velocity), packageName: d.packageName.trim(), stl: ctx.stl, srdf: d.srdf ? { M: ST.M, names: groupNames } : null });
      } catch (err) { error = err.message; continue; }
      const file = safeName(asm().name) + ' - robot.zip';   // i18n-ignore: download file name
      download(new Blob([ctx.zip(out.files)], { type: 'application/zip' }), file, 'application/zip');
      status(t('asm.robot.done', { file, summary: out.summary }), true);
      await ask({ title: t('asm.robot.report'), body: el('div', { dataset: { robotReport: '' } }, el('p', {}, out.summary), el('ul', {}, ...out.notes.map((n) => el('li', {}, n)))), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    }
  }

  /** A sub-assembly's new name: the panel's name box and its row in the tree (MW.1542). */
  function rename(id, name) { if (String(name).trim()) ctx.commitAsm(t('app.undo.rename'), () => SUB.renameSub(asm(), id, name)); }

  return { insertText, pickInsert: () => insertIn.click(), subSections, remove, copyOf, couplingDialog, couplingSections, jointSections, robotDialog, select, rename };
}
