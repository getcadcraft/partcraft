/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-print-ui.js: Print the drawing (the Print button, Ctrl+P). The PDF is the one Save as PDF writes, every sheet.
 * In a browser it goes into a hidden frame and the browser's own print window opens on it. In the desktop Studio the
 * system printers are asked through the shell's bridge (`window.cadcraftDesktop.printers`).
 * mountDrawingPrint(ctx) → { print }. `pdfNow()` gives { bytes, name, sheets } or null when it has said why not.
 */
import { t } from './i18n.js';
import { paperName } from './drawing-papers.js';

const FRAME = 'iframe[data-drawing-print]';

export function mountDrawingPrint({ ctx, status, ask, download, pdfNow, openAsmDrawing }) {
  let busy = false, frameUrl = '';

  const dropFrame = () => {
    for (const fr of document.querySelectorAll(FRAME)) fr.remove();
    if (frameUrl) URL.revokeObjectURL(frameUrl);
    frameUrl = '';
  };

  /** The browser way: a frame of 1 × 1 px holding the PDF, then print() on it. No popup is needed. */
  function printInFrame({ bytes, name, sheets }) {
    dropFrame();
    const url = frameUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const fr = document.createElement('iframe');
    fr.dataset.drawingPrint = '';
    fr.setAttribute('aria-hidden', 'true');
    fr.tabIndex = -1;
    fr.style.cssText = 'position:fixed;width:1px;height:1px;border:0;opacity:0;right:0;bottom:0';
    const back = document.activeElement;
    let fired = false;
    fr.addEventListener('load', () => setTimeout(() => {
      if (fired || frameUrl !== url) return;
      fired = true;
      try {
        fr.contentWindow.focus();
        fr.contentWindow.print();
        status(t('draw.print.opened', { pages: sheets.length }));
      } catch {
        if (window.open(url, '_blank')) status(t('draw.print.tab'), true);
        else status(t('draw.print.blocked', { name }), true);
      }
      back?.focus?.({ preventScroll: true });
      setTimeout(() => { if (frameUrl === url) dropFrame(); }, 120000);
    }, 400));
    fr.src = url;
    document.body.append(fr);
  }

  /** The Studio way: the default printer, after asking. Where the system takes only pictures (Windows), the PDF is saved. */
  async function printInStudio(bridge, { bytes, name, sheets }) {
    const saved = () => { download(bytes, name, 'application/pdf'); status(t('draw.print.saved', { name }), true); };
    try {
      const list = await bridge.list();
      const printer = list?.printers?.find((p) => p.default) || list?.printers?.[0];
      if (!printer || list.accepts === 'png') { saved(); return; }
      const first = sheets[0];
      const go = await ask({ title: t('draw.print.title'), text: t('draw.print.ask', { pages: sheets.length, printer: printer.name }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t('draw.print.go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (go !== 'go') return;
      const want = String(paperName(first.w, first.h) || '').toLowerCase();
      const paper = (printer.papers || []).find((p) => String(p).toLowerCase() === want) || '';
      await bridge.print(bytes, { printer: printer.name, copies: 1, paper, landscape: first.w > first.h, title: name.replace(/\.pdf$/i, '') });
      status(t('draw.print.sent', { pages: sheets.length, printer: printer.name }));
    } catch (err) {
      status(t('draw.print.failed', { why: String(err?.message || err).replace(/^[a-z_]+: /, '') }), true);
    }
  }

  async function print() {
    if (busy) return;
    busy = true;
    try {
      if (ctx.mode !== 'drawing') {
        const asm = ctx.mode === 'assembly';
        if (!(asm ? ctx.asmSession?.part.drawing : ctx.part.drawing)) { status(t('draw.print.none'), true); return; }
        if (asm) { await openAsmDrawing(); if (!ctx.asm) return; }
      }
      const made = await pdfNow();
      if (!made) return;
      const shell = window.cadcraftDesktop;
      const bridge = shell && Number(shell.version) >= 1 ? shell.printers : null;
      if (bridge) await printInStudio(bridge, made);
      else printInFrame(made);
    } finally { busy = false; }
  }

  return { print };
}
