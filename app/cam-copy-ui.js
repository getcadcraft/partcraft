/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-copy-ui.js — 0.16 MW.900: the Copy, Paste, New operation after, Copy settings from and Copy setup controls of the
 * Manufacture workspace, the clipboard behind them and the keys of the operation list. The data work is in cam-copy.js.
 * `api` = { S, study, edit, opOf, addOp, shapes (host) → built sketches, toolSuits (type, tool), kinds (host) → [[group, [type]]], opName (type), pickFile (host, accept, onFile) }.
 */
import { copyOps, copySetup, packetText, readPacket, pasteOps, copySettings, PACKET_KIND } from './cam-copy.js';
import { savedTemplates, saveTemplate, renameTemplate, deleteTemplate, exportTemplate, importTemplate, templateName, TEMPLATE_MAX } from './cam-templates.js';   // 0.16 MW.1757
import { t } from './i18n.js';

export const CLIP_KEY = 'partcraft.cam.clip';

export function createCamCopy(api) {
  const { S, study, edit, opOf } = api;
  let memory = null;   // this window's own copy, where the browser keeps nothing

  // ------------------------------------------------------------ the clipboard
  function stored() {
    try { const j = JSON.parse(globalThis.localStorage.getItem(CLIP_KEY) || 'null'); if (j && typeof j.text === 'string') return j; } catch { /* nothing kept */ }
    return memory;
  }
  function keep(rec) { memory = rec; try { globalThis.localStorage.setItem(CLIP_KEY, JSON.stringify(rec)); } catch { /* full or refused: this window still has it */ } }
  async function writeClip(text) {
    keep({ text, sys: false });
    try { await navigator.clipboard.writeText(text); keep({ text, sys: true }); } catch { /* refused: the kept copy serves */ }
  }
  /** The system clipboard when it may be read, else the copy kept in this browser. */
  async function readClip() {
    const mine = stored();
    let sys = null;
    try {
      let state = '';
      try { state = (await navigator.permissions.query({ name: 'clipboard-read' })).state; } catch { /* not every browser names it */ }
      if (state !== 'denied' && navigator.clipboard?.readText) sys = await Promise.race([navigator.clipboard.readText(), new Promise((r) => setTimeout(() => r(null), 4000))]);
    } catch { sys = null; }
    if (sys && sys.includes(PACKET_KIND)) return sys;
    // other text on the system clipboard was copied after ours, unless our own copy never reached it
    if (sys && sys.trim() && (!mine || mine.sys)) return sys;
    return mine ? mine.text : sys;
  }

  // ------------------------------------------------------------ which part is this
  const boxOf = (host) => {
    const b = host.regen?.stats?.bbox;
    if (!b) return null;
    const flat = Array.isArray(b) ? b.flat() : [...(b.min || []), ...(b.max || [])];
    return flat.length === 6 ? flat : null;
  };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3;
  /** Whether the picked geometry in a packet means something here: the operations it came from, or a part of the same name and size on which every pick is found. */
  function samePart(host, p) {
    const st = study(host);
    if (st && p.ops.some((o) => st.ops.some((x) => x.id === o.id))) return true;
    const box = boxOf(host), rg = host.regen;
    if (p.from !== String(host.part.name || '').slice(0, 80) || !box || !p.box || !box.every((v, i) => Math.abs(v - p.box[i]) < 1e-6)) return false;
    const sketches = new Set(api.shapes(host).map((x) => x.id));
    return p.ops.every((o) => (o.geo.faces || []).every((f) => rg.faces?.some((x) => x.name === f.name && near(x.at, f.at)))
      && (o.geo.edges || []).every((e) => rg.edges?.some((x) => x.key === [...e.faces].sort().join('|') && near(x.at, e.at)))
      && (!o.geo.sketch || sketches.has(o.geo.sketch.id)));
  }

  // ------------------------------------------------------------ copy and paste
  async function put(host, make, said) {
    let text;
    try { text = packetText(make()); } catch (e) { host.status(e.message, true); return; }
    await writeClip(text);
    host.status(said);
  }
  function copyOne(host) {
    const st = study(host), op = st && opOf(st, S.op);
    if (!op) { host.status(t('mfg.copy.choose')); return; }
    put(host, () => copyOps(st, [op.id], host.part.name, boxOf(host)), t('mfg.copy.copied', { name: op.name }));
  }
  function copyAll(host) {
    const st = study(host);
    if (!st) return;
    put(host, () => copySetup(st, host.part.name, boxOf(host)), t('mfg.copy.copied_setup', { n: st.ops.length }));
  }
  function apply(host, packet, withSetup, template = null) {
    const same = template === null && samePart(host, packet);   // MW.1757: a template holds nothing picked
    let info = null;
    try {
      edit(host, t(template !== null ? 'mfg.tpl.undo' : withSetup ? 'mfg.undo.paste_setup' : 'mfg.undo.paste_ops'), (s) => { info = pasteOps(s, packet, S.op, { samePart: same, withSetup }); });
    } catch (e) { host.status(e.message, true); return; }
    if (info.ids.length) { S.op = info.ids[info.ids.length - 1]; S.listFocus = true; }
    S.picking = false; S.pickOrient = false; S.pickStart = null;
    const st = study(host);
    const words = [info.ids.length ? t('mfg.copy.pasted', { names: info.names.join(', ') }) : t('mfg.copy.pasted_none')];
    if (info.setup) words.push(t('mfg.copy.setup_taken'));
    if (info.added.length) words.push(t('mfg.copy.tools_added', { names: info.added.join(', ') }));
    if (info.needs.length) words.push(t('mfg.copy.needs', { names: info.needs.map((id) => opOf(st, id)?.name).join(', ') }));
    if (template !== null) {
      words.unshift(t('mfg.tpl.applied', { name: template }));
      const s = info.setup ? packet.setup : null;
      const kept = s ? [[s.fixtures?.length, 'mfg.tpl.kept.fixtures'], [s.pattern, 'mfg.tpl.kept.pattern'], [s.machine.at, 'mfg.tpl.kept.origin']].filter(([v]) => v).map(([, k]) => t(k)) : [];
      if (kept.length) words.push(t('mfg.tpl.kept', { list: kept.join(', ') }));
      words.push(t('mfg.tpl.heights'));
    }
    S.said = words.join(' ');   // kept over the "toolpaths ready" line that follows
    host.status(S.said);
    host.renderPanel();
  }
  /** A packet that carries a setup: ask whether to take the setup too (off unless ticked). */
  function ask(host, packet) {
    const { el } = host;
    const box = el('input', { type: 'checkbox', dataset: { mpastesetup: '1' } });
    const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': 'pc-paste-h', dataset: { mpastebox: '1' } });
    const cancel = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => dlg.close(), dataset: { mpastecancel: '1' } }, t('mfg.copy.cancel'));
    const ok = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', onclick: () => { dlg.close(); apply(host, packet, box.checked); }, dataset: { mpasteok: '1' } }, t('mfg.copy.paste'));
    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-paste-h' }, t('mfg.copy.title'))),
      el('div', { className: 'pc-dialog-text' },
        el('p', {}, t('mfg.copy.holds', { n: packet.ops.length, name: packet.from })),
        el('label', { className: 'pc-check' }, box, t('mfg.copy.use_setup')),
        el('p', { className: 'pc-note' }, t('mfg.copy.use_setup_note'))),
      el('div', { className: 'pc-dialog-foot' }, cancel, ok));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    ok.focus();
  }
  async function paste(host) {
    const text = await readClip();
    let packet;
    if (!text) { host.status(t('mfg.copy.empty'), true); return; }
    try { packet = readPacket(text); } catch (e) { host.status(e.message, true); return; }
    if (packet.setup) ask(host, packet);
    else apply(host, packet, false);
  }

  // ------------------------------------------------------------ 0.16 MW.1757: templates
  /** A modal box: `body` and `foot` are nodes; it takes itself out of the page when closed. */
  function box(host, id, title, body, foot) {
    const { el } = host;
    const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': id, dataset: { mtplbox: '1' } });
    dlg.append(el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id }, title)),
      el('div', { className: 'pc-dialog-text', style: 'max-height:60vh;overflow:auto' }, ...body),
      el('div', { className: 'pc-dialog-foot' }, ...foot(() => dlg.close())));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }
  const button = (host, label, onclick, key, cls = 'pc-btn btn-line btn-xs-cc', extra = {}) => host.el('button', { type: 'button', className: cls, onclick, dataset: { [key]: '1' }, ...extra }, label);
  const why = (r) => t('mfg.tpl.err.' + r.why, { name: r.name, n: TEMPLATE_MAX });

  function saveAs(host) {
    const { el } = host, st = study(host);
    if (!st || !st.ops.length) { host.status(t('mfg.tpl.err.empty')); return; }
    const op = opOf(st, S.op);
    const radio = (v, label, on, off) => { const i = el('input', { type: 'radio', name: 'pc-mtpl-what', value: v, checked: on, disabled: off, dataset: { mtplwhat: v } }); return [i, el('label', { className: 'pc-check' }, i, label)]; };
    const [rOp, lOp] = radio('op', op ? t('mfg.tpl.one', { name: op.name }) : t('mfg.tpl.one_none'), !!op, !op);
    const [rSome, lSome] = radio('some', t('mfg.tpl.some'), false, false);
    const [rAll, lAll] = radio('all', t('mfg.tpl.all'), !op, false);
    const ticks = st.ops.map((o) => el('input', { type: 'checkbox', value: o.id, checked: o.id === op?.id, dataset: { mtpltick: o.id } }));
    const list = el('div', { style: 'margin-inline-start:1.6em' }, ...st.ops.map((o, i) => el('label', { className: 'pc-check' }, ticks[i], o.name)));
    ticks.forEach((c) => c.addEventListener('change', () => { rSome.checked = true; }));
    const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-mtpl-name', maxLength: 80, value: '', dataset: { mtplname: '1' } });
    const said = el('p', { className: 'pc-note is-warn', role: 'alert', dataset: { mtplsaid: '1' } });
    const save = async () => {
      const current = study(host);
      const ids = rOp.checked ? [op.id] : ticks.filter((c) => c.checked).map((c) => c.value);
      let r;
      try {
        if (!rAll.checked && !ids.length) { said.textContent = t('mfg.tpl.err.empty'); return; }
        const packet = rAll.checked ? copySetup(current, host.part.name, boxOf(host)) : copyOps(current, ids, host.part.name, boxOf(host));
        r = saveTemplate(name.value, packet);
        if (r.why === 'exists') {
          if (!(await host.confirm(t('mfg.tpl.replace_title'), t('mfg.tpl.replace_text', { name: r.name }), t('mfg.tpl.replace')))) return;
          r = saveTemplate(name.value, packet, undefined, { replace: true });
        }
      } catch (e) { said.textContent = e.message; return; }
      if (!r.ok) { said.textContent = why(r); return; }
      dlg.close();
      host.status(t('mfg.tpl.saved', { name: r.name }));
    };
    name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); save(); } });
    const dlg = box(host, 'pc-mtpl-save-h', t('mfg.tpl.save_title'),
      [lOp, lSome, list, lAll, el('p', {}, el('label', { htmlFor: 'pc-mtpl-name' }, t('mfg.tpl.name')), name), el('p', { className: 'pc-note' }, t('mfg.tpl.save_note')), said],
      (close) => [button(host, t('mfg.copy.cancel'), close, 'mtplcancel'), button(host, t('mfg.tpl.save'), save, 'mtplsave', 'pc-btn btn-plot btn-xs-cc is-primary')]);
    name.focus();
  }

  function templates(host) {
    const { el } = host;
    let chosen = '';
    const list = el('select', { className: 'pc-select', size: 8, style: 'width:100%', 'aria-label': t('mfg.tpl.list'), dataset: { mtpllist: '1' } });
    const about = el('p', { className: 'pc-note', dataset: { mtplabout: '1' } });
    const said = el('p', { className: 'pc-note', role: 'status', dataset: { mtplsaid: '1' } });
    const damaged = el('p', { className: 'pc-note is-warn', dataset: { mtpldamaged: '1' } });
    const rename = el('input', { type: 'text', className: 'pc-input', maxLength: 80, 'aria-label': t('mfg.tpl.name'), dataset: { mtplrenamename: '1' } });
    const renameRow = el('div', { className: 'pc-actions', hidden: true }, rename);
    const current = () => savedTemplates().list.find((e) => e.name === chosen);
    const fill = () => {
      const saved = savedTemplates();
      if (!saved.list.some((e) => e.name === chosen)) chosen = saved.list[0]?.name || '';
      list.replaceChildren(...saved.list.map((e) => el('option', { value: e.name, selected: e.name === chosen }, e.name)));
      damaged.textContent = saved.damaged ? t('mfg.tpl.damaged') : '';
      const e = current();
      about.textContent = e ? t(e.packet.setup ? 'mfg.tpl.holds_setup' : 'mfg.tpl.holds_ops', { n: e.packet.ops.length, list: e.packet.ops.map((o) => o.name).join(', ') }) : t('mfg.tpl.none');
      for (const b of needOne) b.disabled = !e;
      renameRow.hidden = true;
    };
    const applyIt = () => {
      const e = current();
      if (!e) return;
      dlg.close();
      apply(host, e.packet, !!e.packet.setup, e.name);
    };
    const doRename = () => {
      const r = renameTemplate(chosen, rename.value);
      if (!r.ok) { said.textContent = why(r); return; }
      chosen = r.name; fill(); said.textContent = t('mfg.tpl.renamed', { name: r.name });
    };
    const askRename = () => { renameRow.hidden = false; rename.value = chosen; rename.focus(); rename.select(); };
    const remove = async () => {
      const name = chosen;
      if (!(await host.confirm(t('mfg.tpl.delete_title'), t('mfg.tpl.delete_text', { name }), t('app.btn.delete')))) return;
      const ok = deleteTemplate(name);
      chosen = ''; fill(); said.textContent = ok ? t('mfg.tpl.deleted', { name }) : t('mfg.tpl.err.storage');
    };
    const exportIt = () => {
      const e = current();
      if (!e) return;
      const file = e.name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-') + '-template.json';   // i18n-ignore: file name
      host.downloadBlob(file, new Blob([exportTemplate(e)], { type: 'application/json' }), 'application/json');
    };
    const importIt = () => api.pickFile(host, '.json,application/json', async (f) => {
      try {
        const r = importTemplate(await f.text(), templateName(f.name.replace(/\.json$/i, '')));
        if (!r.ok) { said.textContent = why(r); return; }
        chosen = r.name; fill(); said.textContent = t('mfg.tpl.imported', { name: r.name });
      } catch (e) { said.textContent = e.message; }
    });
    rename.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); doRename(); } });
    renameRow.append(button(host, t('mfg.tpl.rename_ok'), doRename, 'mtplrenameok'));
    const bApply = button(host, t('mfg.tpl.apply'), applyIt, 'mtplapply', 'pc-btn btn-plot btn-xs-cc is-primary');
    const bRename = button(host, t('mfg.tpl.rename'), askRename, 'mtplrename');
    const bDelete = button(host, t('mfg.tpl.delete'), remove, 'mtpldelete', 'pc-btn btn-line btn-danger btn-xs-cc');
    const bExport = button(host, t('mfg.tpl.export'), exportIt, 'mtplexport');
    const needOne = [bApply, bRename, bDelete, bExport];
    list.addEventListener('change', () => { chosen = list.value; said.textContent = ''; fill(); });
    list.addEventListener('dblclick', applyIt);
    const dlg = box(host, 'pc-mtpl-h', t('mfg.tpl.title'),
      [list, about, renameRow, el('div', { className: 'pc-actions' }, bRename, bDelete, bExport, button(host, t('mfg.tpl.import'), importIt, 'mtplimport')), damaged, said, el('p', { className: 'pc-note' }, t('mfg.tpl.note'))],
      (close) => [button(host, t('mfg.tpl.close'), close, 'mtplclose'), bApply]);
    fill();
    list.focus();
  }
  /** The Templates button by itself (a part with no setup yet). */
  const templatesButton = (host, K) => K.btn(t('mfg.tpl.open'), () => templates(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.tpl.open.title'), dataset: { mtemplates: '1' } });
  const templateButtons = (host, K) => [
    K.btn(t('mfg.tpl.save_as'), () => saveAs(host), 'pc-btn btn-line btn-xs-cc', { disabled: !study(host)?.ops.length, title: t('mfg.tpl.save_as.title'), dataset: { mtplsaveas: '1' } }),
    templatesButton(host, K)];

  // ------------------------------------------------------------ the controls
  /** The row under the operation list. */
  function row(host, st, K) {
    const { el } = host;
    const op = opOf(st, S.op);
    const after = el('select', { className: 'pc-select', disabled: !op, 'aria-label': t('mfg.copy.after'), dataset: { mafter: '1' } },
      el('option', { value: '' }, t('mfg.copy.after')),
      ...(op ? api.kinds(host).map(([group, types]) => el('optgroup', { label: group }, ...types.map((type) => el('option', { value: type }, api.opName(type))))) : []));
    after.addEventListener('change', () => { if (after.value) api.addOp(host, after.value, S.op); });
    const others = op && op.type !== 'manual' ? st.ops.filter((o) => o.id !== op.id && o.type !== 'manual') : [];
    const from = el('select', { className: 'pc-select', disabled: !others.length, 'aria-label': t('mfg.copy.from'), dataset: { mfrom: '1' } },
      el('option', { value: '' }, t('mfg.copy.from')), ...others.map((o) => el('option', { value: o.id }, o.name)));
    from.addEventListener('change', () => { if (from.value) takeSettings(host, from.value, op.id); });
    return el('div', { className: 'pc-actions', dataset: { mcopyrow: '1' } },
      K.btn(t('mfg.copy.copy'), () => copyOne(host), 'pc-btn btn-line btn-xs-cc', { disabled: !op, title: t('mfg.copy.copy.title'), dataset: { mcopy: '1' } }),
      K.btn(t('mfg.copy.paste'), () => paste(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.copy.paste.title'), dataset: { mpaste: '1' } }),
      after, from, ...templateButtons(host, K));
  }
  /** Beside the setup: copy it with every operation, or paste. */
  function setupRow(host, K) {
    const { el } = host;
    return el('div', { className: 'pc-actions' },
      K.btn(t('mfg.copy.setup'), () => copyAll(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.copy.setup.title'), dataset: { mcopysetup: '1' } }),
      K.btn(t('mfg.copy.paste'), () => paste(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.copy.paste.title'), dataset: { mpaste: '1' } }),
      ...templateButtons(host, K));
  }
  function takeSettings(host, fromId, toId) {
    let n = 0, names = null;
    edit(host, t('mfg.undo.copy_settings'), (s) => {
      const from = opOf(s, fromId), to = opOf(s, toId);
      n = copySettings(from, to, { tools: s.tools, suits: (tool) => api.toolSuits(to.type, tool) }).length;
      names = { from: from.name, to: to.name };
      return n > 0 ? undefined : false;
    });
    S.said = n ? t('mfg.copy.took', { n, ...names }) : null;
    host.status(n ? S.said : t('mfg.copy.took_none'));
    host.renderPanel();
  }
  /** Ctrl+C / Ctrl+V on the operation list itself; anywhere else they keep their usual meaning. */
  function listKeys(host, list) {
    list.addEventListener('keydown', (ev) => {
      if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey) return;
      const k = ev.key.toLowerCase();
      if (k !== 'c' && k !== 'v') return;
      ev.preventDefault(); ev.stopPropagation();
      S.listFocus = true;
      if (k === 'c') copyOne(host); else paste(host);
    });
  }
  return { row, setupRow, listKeys, paste, templatesButton };
}
