/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-copy-ui.js — 0.16 MW.900: the Copy, Paste, New operation after, Copy settings from and Copy setup controls of the
 * Manufacture workspace, the clipboard behind them and the keys of the operation list. The data work is in cam-copy.js.
 * `api` = { S, study, edit, opOf, addOp, shapes (host) → built sketches, toolSuits (type, tool), kinds (host) → [[group, [type]]], opName (type) }.
 */
import { copyOps, copySetup, packetText, readPacket, pasteOps, copySettings, PACKET_KIND } from './cam-copy.js';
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
  function apply(host, packet, withSetup) {
    const same = samePart(host, packet);
    let info = null;
    try {
      edit(host, t(withSetup ? 'mfg.undo.paste_setup' : 'mfg.undo.paste_ops'), (s) => { info = pasteOps(s, packet, S.op, { samePart: same, withSetup }); });
    } catch (e) { host.status(e.message, true); return; }
    if (info.ids.length) { S.op = info.ids[info.ids.length - 1]; S.listFocus = true; }
    S.picking = false; S.pickOrient = false; S.pickStart = null;
    const st = study(host);
    const words = [info.ids.length ? t('mfg.copy.pasted', { names: info.names.join(', ') }) : t('mfg.copy.pasted_none')];
    if (info.setup) words.push(t('mfg.copy.setup_taken'));
    if (info.added.length) words.push(t('mfg.copy.tools_added', { names: info.added.join(', ') }));
    if (info.needs.length) words.push(t('mfg.copy.needs', { names: info.needs.map((id) => opOf(st, id)?.name).join(', ') }));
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
      after, from);
  }
  /** Beside the setup: copy it with every operation, or paste. */
  function setupRow(host, K) {
    const { el } = host;
    return el('div', { className: 'pc-actions' },
      K.btn(t('mfg.copy.setup'), () => copyAll(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.copy.setup.title'), dataset: { mcopysetup: '1' } }),
      K.btn(t('mfg.copy.paste'), () => paste(host), 'pc-btn btn-line btn-xs-cc', { title: t('mfg.copy.paste.title'), dataset: { mpaste: '1' } }));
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
  return { row, setupRow, listKeys, paste };
}
