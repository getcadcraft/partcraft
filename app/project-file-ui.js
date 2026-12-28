/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-file-ui.js — 0.16 MW.1435: the project file of a Documents project folder (project-file.js) in PartCraft.
 *   mountProjectFile({ ST, el, t, status }) → { block(), refresh(), state }
 * The block sits under the design policy block (it wraps ST.policy.block) and shows only while a project folder is chosen.
 * Files are fingerprinted only on Make, Check, Bring up to date and Add, with a progress line and Stop.
 */
import * as PF from './project-file.js';

export function mountProjectFile({ ST, el, t, status }) {
  const cur = { sig: '', kind: 'none', rec: null, newer: null, fsx: null, folder: '' };   // kind: nofolder | cloud | none | ok | newer | bad
  const draft = { name: '', sub: '' };
  let busy = null;      // { key, done, total, stop }
  let result = null;    // { type: 'added', ... } | { type: 'check', ... }
  const fsxOf = () => ST.vaultUi?.state?.fsx || null;
  const folderName = () => ST.vaultUi?.state?.folder || '';
  const redraw = () => ST.redrawProps?.();

  async function refresh() {
    const fsx = fsxOf();
    let kind = 'nofolder', rec = null, newer = null, text = '';
    if (fsx) {
      if (fsx.kind === 'cloud') kind = 'cloud';
      else {
        try {
          const bytes = await fsx.read(PF.FILE);
          if (!bytes) kind = 'none';
          else {
            text = new TextDecoder().decode(bytes);
            rec = PF.readProject(text); newer = rec ? null : PF.newerProject(text);
            kind = rec ? 'ok' : newer ? 'newer' : 'bad';
          }
        } catch { kind = 'bad'; }
      }
    }
    const folder = folderName();
    const sig = kind + '|' + folder + '|' + text;
    const changed = sig !== cur.sig;
    if (fsx !== cur.fsx || folder !== cur.folder) { result = null; draft.name = ''; draft.sub = ''; }
    Object.assign(cur, { sig, kind, rec, newer, fsx, folder });
    if (changed) redraw();
    return cur;
  }

  // ---- long work: one at a time, with a progress line and Stop
  async function work(key, fn) {
    if (busy) return;
    busy = { key, done: 0, total: 0, stop: false };
    redraw();
    const opts = {
      cancelled: () => busy.stop,
      onProgress: (done, total) => {
        busy.done = done; busy.total = total;
        const n = document.querySelector('[data-projfile-progress]');
        if (n) n.textContent = progressWords();
      },
    };
    try { await fn(opts); } catch (e) {
      status(e?.code === 'newer' ? t('ndd.proj.status.newer') : t('ndd.proj.status.failed', { why: String(e?.message || e) }), true);
    }
    busy = null;
    await refresh();
    redraw();
  }
  const progressWords = () => t('ndd.proj.working_' + busy.key, { done: Math.min(busy.done + 1, busy.total || 1), total: busy.total || 1 });
  const refused = (r) => { status(t(r.code === 'cancelled' ? 'ndd.proj.status.stopped' : 'ndd.proj.status.too_many'), r.code !== 'cancelled'); };
  /** The record as the file has it now: an edit made outside since the block was drawn is not lost. */
  async function freshRec() {
    const bytes = await cur.fsx.read(PF.FILE);
    return bytes ? PF.readProject(bytes) : null;
  }

  const make = () => work('read', async (opts) => {
    const fsx = cur.fsx;
    result = null;
    const r = await PF.update(PF.newProject(draft.name.trim() || cur.folder), fsx, opts);
    if (!r.ok) { refused(r); return; }
    if (await fsx.read(PF.FILE)) return;   // one appeared meanwhile: show it, write nothing
    await PF.writeProject(fsx, r.rec);
    status(t('ndd.proj.status.made', { n: r.rec.files.length }));
  });

  async function edit(key, value) {
    try {
      const rec = await freshRec();
      if (!rec || rec[key] === value) return;
      await PF.writeProject(cur.fsx, { ...rec, [key]: value, at: new Date().toISOString() });
      status(t('ndd.proj.status.saved'));
    } catch (e) { status(t('ndd.proj.status.failed', { why: String(e?.message || e) }), true); }
    await refresh();
  }

  const add = (files) => work('add', async (opts) => {
    const rec = await freshRec();
    if (!rec) return;
    result = null;
    const items = files.map((f) => ({ name: f.name, bytes: async () => new Uint8Array(await f.arrayBuffer()) }));
    try {
      const r = await PF.addFiles(cur.fsx, rec, items, { ...opts, sub: draft.sub });
      result = { type: 'added', added: r.added, skipped: r.skipped, stopped: r.stopped };
      status(t('ndd.proj.status.added', { n: r.added.length }));
    } catch (e) {
      if (e?.code === 'outside') { status(t('ndd.proj.status.sub_bad'), true); return; }
      if (e?.code === 'newer') throw e;
      const list = e?.added || [];
      result = { type: 'added', added: list, skipped: [], stopped: true };
      status(t('ndd.proj.status.add_failed', { why: String(e?.message || e), list: list.map((a) => a.path).join(', ') || t('ndd.proj.list_none') }), true);
    }
  });

  const runCheck = () => work('check', async (opts) => {
    const rec = await freshRec();
    if (!rec) return;
    result = null;
    const r = await PF.check(rec, cur.fsx, opts);
    if (!r.ok) { refused(r); return; }
    result = { type: 'check', ...r };
  });

  const bringUp = () => work('read', async (opts) => {
    const rec = await freshRec();
    if (!rec) return;
    const r = await PF.update(rec, cur.fsx, opts);
    if (!r.ok) { refused(r); return; }
    await PF.writeProject(cur.fsx, r.rec);
    status(t('ndd.proj.status.updated'));
    const c = await PF.check(r.rec, cur.fsx, opts);
    result = c.ok ? { type: 'check', ...c } : null;
  });

  const openSteps = () => work('open', async (opts) => {
    const rec = await freshRec();
    if (!rec) return;
    const files = [], list = rec.files.filter((f) => f.kind === 'step');
    for (let i = 0; i < list.length; i++) {
      if (opts.cancelled()) return;
      opts.onProgress(i, list.length);
      const bytes = await cur.fsx.read(list[i].path);
      if (bytes) files.push(new File([bytes], list[i].path.split('/').pop()));
    }
    if (!files.length) { status(t('ndd.proj.status.no_step'), true); return; }
    ST.stepBatch.dropped(files);   // the Open many STEP files window, with these (not awaited: it stays open)
  });

  // one file chooser for the life of the page: a redraw of the block must not take it away while it is open
  const chooser = el('input', { type: 'file', multiple: true, accept: '.step,.stp,.json', hidden: true, dataset: { projfileChooser: '' } });
  chooser.addEventListener('change', () => { const files = [...chooser.files]; chooser.value = ''; if (files.length && cur.kind === 'ok') add(files); });
  document.body.append(chooser);

  // ---- the block
  const btn = (words, fn, data) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', disabled: !!busy, dataset: data }, words); b.addEventListener('click', fn); return b; };
  const field = (label, value, data, on, area = false) => {
    const input = el(area ? 'textarea' : 'input', { className: 'form-control form-control-sm', maxLength: area ? 4000 : 200, disabled: !!busy, dataset: data, ...(area ? { rows: 2 } : { type: 'text' }) });
    input.value = value;
    on(input);
    return el('label', { className: 'pc-note', style: 'display:block' }, el('span', {}, label), input);
  };
  const para = (words, data) => el('p', { className: 'pc-note', ...(data ? { dataset: data } : {}) }, words);
  const listOf = (title, items, data) => el('div', { dataset: data },
    el('p', { className: 'pc-note', style: 'margin-bottom:0' }, el('strong', {}, title)),
    items.length ? el('ul', { className: 'pc-note list-unstyled', style: 'overflow-wrap:anywhere' }, ...items.slice(0, 200).map((x) => el('li', {}, x)),
      ...(items.length > 200 ? [el('li', {}, t('ndd.proj.more', { n: items.length - 200 }))] : []))
      : para(t('ndd.proj.list_none')));

  function results() {
    if (!result) return [];
    if (result.type === 'added') {
      const rows = result.added.map((a) => (a.renamed ? t('ndd.proj.added_renamed', { from: a.from, path: a.path }) : a.path));
      return [el('div', { dataset: { projfileAdded: '' }, role: 'status' },
        listOf(t('ndd.proj.added_h'), rows, { projfileAddedList: '' }),
        ...(result.skipped.length ? [para(t('ndd.proj.skipped', { list: result.skipped.join(', ') }))] : []),
        ...(result.stopped ? [para(t('ndd.proj.stopped'))] : []))];
    }
    const clean = !result.gone.length && !result.changed.length && !result.unnamed.length;
    return [el('div', { dataset: { projfileCheck: clean ? 'clean' : 'differs' }, role: 'status' },
      ...(clean ? [para(t('ndd.proj.clean'))] : [
        listOf(t('ndd.proj.gone_h'), result.gone, { projfileGone: '' }),
        listOf(t('ndd.proj.changed_h'), result.changed, { projfileChanged: '' }),
        listOf(t('ndd.proj.unnamed_h'), result.unnamed, { projfileUnnamed: '' }),
        el('div', { className: 'pc-actions' }, btn(t('ndd.proj.update'), bringUp, { projfileUpdate: '' })),
      ]),
      ...(result.other.length ? [para(t('ndd.proj.other', { n: result.other.length }), { projfileOther: '' })] : []))];
  }

  function body() {
    const k = cur.kind;
    if (k === 'cloud') return [para(t('ndd.proj.cloud', { folder: cur.folder }), { projfileLine: '' })];
    if (k === 'bad') return [para(t('ndd.proj.bad', { folder: cur.folder }), { projfileLine: '' })];
    if (k === 'newer') return [para(t('ndd.proj.newer', { name: cur.newer.name || cur.folder, n: cur.newer.count }), { projfileLine: '' })];
    const work_ = busy ? [para(progressWords(), { projfileProgress: '' }),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', dataset: { projfileStop: '' }, onclick: () => { if (busy) busy.stop = true; } }, t('ndd.proj.stop')))] : [];
    if (k === 'none') {
      return [para(t('ndd.proj.none_in', { folder: cur.folder }), { projfileLine: '' }),
        field(t('ndd.proj.name_label'), draft.name || cur.folder, { projfileNewname: '' }, (i) => i.addEventListener('input', () => { draft.name = i.value; })),
        el('div', { className: 'pc-actions' }, btn(t('ndd.proj.make'), make, { projfileMake: '' })), ...work_];
    }
    const rec = cur.rec;
    const count = (fn) => rec.files.filter(fn).length;
    const designs = count((f) => f.kind === 'part' || f.kind === 'assembly'), steps = count((f) => f.kind === 'step'), rest = rec.files.length - designs - steps;
    return [
      field(t('ndd.proj.name_label'), rec.name, { projfileName: '' }, (i) => i.addEventListener('change', () => edit('name', i.value.trim()))),
      field(t('ndd.proj.note_label'), rec.note, { projfileNote: '' }, (i) => i.addEventListener('change', () => edit('note', i.value)), true),
      para(t('ndd.proj.holds', { designs: t('ndd.proj.n_designs', { n: designs }), steps: t('ndd.proj.n_steps', { n: steps }) }) + (rest ? ' ' + t('ndd.proj.n_more', { n: rest }) : ''), { projfileLine: '' }),
      field(t('ndd.proj.sub_label'), draft.sub, { projfileSub: '' }, (i) => i.addEventListener('input', () => { draft.sub = i.value; })),
      el('div', { className: 'pc-actions' },
        btn(t('ndd.proj.add'), () => chooser.click(), { projfileAdd: '' }),
        btn(t('ndd.proj.check'), runCheck, { projfileRun: '' }),
        ...(steps && ST.stepBatch ? [btn(t('ndd.proj.open_step'), openSteps, { projfileOpenStep: '' })] : [])),
      ...work_, ...results(), para(t('ndd.proj.note'))];
  }

  function block() {
    if (!cur.fsx) return null;
    return el('div', { className: 'pc-block', dataset: { projfileBlock: '', projfileState: cur.kind } },
      el('p', { className: 'pc-props-sub' }, t('ndd.proj.title')), ...body());
  }

  // under the design policy block: the same place in Properties, nothing moved
  const policyBlock = ST.policy.block;
  ST.policy.block = () => { const a = policyBlock(), b = block(); return a && b ? el('div', {}, a, b) : a || b; };
  setInterval(() => { if (ST.vaultUi && !busy) refresh().catch(() => {}); }, 1500);
  return { block, refresh, state: cur };
}
