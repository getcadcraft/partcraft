/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shop-docs-ui.js (0.17 FX.1325): the Shop documents window: every sheet shown, saved as one PDF or one DXF, and in SuperCad
 * Studio opened in the 2D drawing (window.ccShopHost, set by Studio: { open(bytes, name) → Promise<bool> }).
 * mountShopDocs({ status, download }) → { show(docs, { name }) , close() }
 */
import { toPdf } from './drawing.js';
import { sheetSvg } from './drawing-svg.js';
import { shopDxf } from './shop-docs.js';
import { t } from './i18n.js';

export function mountShopDocs({ status, download }) {
  let dlg = null, urls = [];
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const close = () => { dlg?.close(); dlg?.remove(); dlg = null; urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

  async function show(docs, { name }) {
    close();
    const sheets = docs.sheets.map((s) => s.sheet);
    const file = (ext) => name + ' ' + t('shop.file') + '.' + ext;
    const button = (label, cls, fn) => el('button', { type: 'button', className: 'pc-btn btn-xs-cc ' + cls, textContent: label, onclick: () => Promise.resolve(fn()).catch((e) => status(String(e?.message || e))) });
    const list = el('div', { className: 'pc-shop-sheets' });
    for (const s of docs.sheets) {
      const url = URL.createObjectURL(new Blob([sheetSvg(s.sheet, { title: s.title })], { type: 'image/svg+xml' }));
      urls.push(url);
      list.append(el('figure', { className: 'pc-shop-sheet' }, el('img', { src: url, alt: s.title }), el('figcaption', { textContent: s.title })));
    }
    const host = window.ccShopHost;
    const foot = el('div', { className: 'dlg-foot-cc' },
      button(t('shop.close'), 'btn-line', close),
      button(t('shop.pdf'), 'btn-line', async () => { const made = await toPdf(sheets); download(made.bytes, file('pdf'), 'application/pdf'); status(t('shop.saved', { name: file('pdf') })); }),
      button(t('shop.dxf'), host ? 'btn-line' : 'btn-plot is-primary', () => { download(new TextEncoder().encode(shopDxf(docs.sheets, { title: name })), file('dxf'), 'image/vnd.dxf'); status(t('shop.saved', { name: file('dxf') })); }),
      ...(host ? [button(t('shop.open2d'), 'btn-plot is-primary', async () => { const bytes = new TextEncoder().encode(shopDxf(docs.sheets, { title: name })); close(); await host.open(bytes, file('dxf')); })] : []));
    dlg = el('dialog', { className: 'pc-dialog pc-shop' }, el('div', { className: 'dlg-head-cc' }, el('h2', { textContent: t('shop.title', { n: docs.sheets.length }) })), el('div', { className: 'dlg-body-cc' }, list), foot);
    dlg.setAttribute('data-shop-docs', '');
    dlg.addEventListener('close', () => close());
    (document.querySelector('[data-partcraft]') || document.body).append(dlg);
    dlg.showModal();
  }
  return { show, close };
}
