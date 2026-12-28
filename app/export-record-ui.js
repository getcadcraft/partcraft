/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-record-ui.js — the part remembers the files it exported (MW.1434): noting each export, saying on the Compare with a file card
 * whether a chosen file is one of them, and the fold Exports of this part. The data and the fingerprints are export-record.js.
 *
 *   mountExportRecord({ el, t, ask, part(), isAssembly(), changed(), download, fileBase() })
 *     → { note(bytes, name), ready(), match(sha256) → { state: 'same' | 'changed' | 'none' | 'none_big', line } | null,
 *         lineNode(match) → node, foldNode(open, onToggle) → node | null, onChange(fn), clear() }
 */
import * as R from './export-record.js';
import { toJSON } from './part.js';
import { locale } from './i18n.js';

export function mountExportRecord({ el, t, ask, part, isAssembly, changed, adopt, download, fileBase, openCopy }) {
  let queue = Promise.resolve(), listener = null;
  const tell = () => { try { listener?.(); } catch (e) { console.error(e); } };

  /** A file has just left: the hash runs after it, never before, so no export waits for it. */
  function note(bytes, name) {
    const kind = R.kindOfName(name);
    if (!kind || isAssembly()) return;
    const doc = part();
    if (!doc) return;
    let design;
    const held = doc.exportDesigns;
    try { delete doc.exportDesigns; design = toJSON(doc); } catch (e) { console.error(e); return; }   // the part as it was when the file was made (without the designs kept before: they are not part of it)
    finally { if (held) doc.exportDesigns = held; }
    const at = new Date().toISOString();
    queue = queue.then(() => new Promise((r) => setTimeout(r, 0))).then(async () => {
      let data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
      const size = data.size ?? data.byteLength ?? 0;
      let sha256 = '';
      if (size <= R.MAX_HASH_BYTES) {
        if (typeof Blob !== 'undefined' && data instanceof Blob) data = new Uint8Array(await data.arrayBuffer());
        sha256 = await R.sha256Hex(data);
      }
      const text = R.designText(design), print = await R.sha256Hex(text);
      let line = null;
      // MW.1439: the line and its design are written at the same moment, and neither is an undo step
      const write = () => { line = R.addExport(doc, { name, kind, bytes: size, sha256, partPrint: print, at }); if (line) R.keepDesign(doc, print, text, at); };
      if (doc === part()) adopt(write); else write();
      if (line && doc === part()) changed();   // saved with the part; not an undo step
      tell();
    }).catch((e) => console.error(e));
  }

  const lines = () => (isAssembly() ? [] : R.cleanRecord(part()?.exportRecord));

  async function match(sha256) {
    await queue;
    const list = lines();
    if (!list.length) return null;
    const line = R.findBySha(part(), sha256);
    if (!line) return { state: list.some((l) => !l.sha256) ? 'none_big' : 'none', line: null };
    return { state: line.partPrint === await R.partPrint(part()) ? 'same' : 'changed', line };
  }

  const when = (iso) => {
    const d = new Date(iso);
    try { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(d); } catch { return d.toLocaleString(); }
  };
  const size = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n >= 1e3 ? (n / 1e3).toFixed(1) + ' kB' : n + ' B');

  // i18n-keys: compare.rec.same compare.rec.changed compare.rec.none compare.rec.none_big
  const lineNode = (m) => (m ? el('p', { className: 'pc-note pc-cmp-rec is-' + m.state, role: 'status', 'data-compare-record': m.state },
    t('compare.rec.' + m.state, m.line ? { date: when(m.line.at) } : {})) : null);

  async function clear() {
    const key = await ask({ title: t('compare.rec.clear.title'), body: el('p', { className: 'pc-note' }, t('compare.rec.clear.ask')),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['clear', t('compare.rec.clear'), 'pc-btn btn-line btn-danger btn-xs-cc is-danger']] });
    if (key !== 'clear' || !part()?.exportRecord) return;
    adopt(() => { delete part().exportRecord; delete part().exportDesigns; });
    changed();
    tell();
  }

  const saveCsv = () => download(R.recordCsv(lines(), [t('compare.rec.col.name'), t('compare.rec.col.kind'), t('compare.rec.col.date'), t('compare.rec.col.size'), t('compare.rec.col.print')]),
    fileBase() + '-exports.csv', 'text/csv');

  function foldNode(open, onToggle) {
    const list = lines();
    if (!list.length) return null;
    const btn = (label, attr, onclick) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', [attr]: '', onclick }, label);
    const box = el('details', { className: 'pc-cmp-exports', 'data-compare-exports': '', open },
      el('summary', {}, t('compare.rec.fold', { n: list.length })),
      el('ul', { className: 'pc-cmp-explist' }, ...[...list].reverse().map((l) => {
        const state = R.designState(part(), l);
        return el('li', { 'data-export-line': l.kind },
          el('span', { className: 'pc-cmp-expname' }, l.name),
          el('span', { className: 'pc-muted' }, [l.kind.toUpperCase(), when(l.at), size(l.bytes), l.sha256 ? l.sha256.slice(0, 12) : t('compare.rec.no_print'),
            // i18n-keys: compare.kept.large compare.kept.dropped
            ...(state === 'large' || state === 'dropped' ? [t('compare.kept.' + state)] : [])].join(' · ')),
          state === 'kept' ? btn(t('compare.kept.open'), 'data-export-open', () => openCopy(l.partPrint)) : null);
      })),
      el('div', { className: 'pc-actions' }, btn(t('compare.csv'), 'data-exports-csv', saveCsv), btn(t('compare.rec.clear'), 'data-exports-clear', clear)));
    box.addEventListener('toggle', () => onToggle(box.open));
    return box;
  }

  /** MW.1439: the designs that can be compared with: newest first, the files of one design in one entry. */
  const designs = () => (isAssembly() ? [] : R.keptDesigns(part()).map((d) => ({ ...d, date: day(d.at), label: day(d.at) + ', ' + d.names.join(', ') })));
  const day = (iso) => {
    const d = new Date(iso);
    try { return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' }).format(d); } catch { return d.toLocaleString(); }
  };

  return { note, ready: () => queue, match, lineNode, foldNode, designs, onChange: (fn) => { listener = fn; }, clear };
}
