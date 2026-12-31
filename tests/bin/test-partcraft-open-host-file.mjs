#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-open-host-file.mjs — File > Open hands the readers the host adapter's file (host.js: name, size, bytes(), text()),
 * not the browser's File: it has no arrayBuffer(). The files here come out of host.openFile() itself (the browser's picker and the
 * desktop's dialog), and go to the readers behind Open that take the file as it is: the STEP "Open as" rows (every STEP file, and every
 * file the conversion engine reads, pass through them) and a board project in one zip.
 *   node bin/test-partcraft-open-host-file.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const H = await import(DEV + 'host.js');
const S = await import(DEV + 'step-open-as-ui.js');
const KP = await import(DEV + 'kicad-project-ui.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
/** A check that may throw: what the app does with a throw here is nothing at all (no box, no message). */
const attempt = async (m, fn) => { try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + m + ': ' + e.name + ': ' + e.message); } };
const fixture = (n) => new Uint8Array(fs.readFileSync(path.join(REPO, 'fixtures/step', n)));

/** The file as File > Open gets it: from the browser's file picker, or from the desktop app's dialog and file read. */
const opened = {
  browser: async (name, bytes) => (await H.createHost({ app: 'partcraft', desktop: null, document: null, indexedDB: null,
    window: { showOpenFilePicker: async () => [{ kind: 'file', name, getFile: async () => new File([bytes], name) }] } }).openFile({ multiple: true }))[0],
  desktop: async (name, bytes) => (await H.createHost({ app: 'partcraft', window: null, document: null, indexedDB: null,
    desktop: { version: 1, openDialog: async () => ['/models/' + name], readFile: async () => bytes, stat: async () => ({ size: bytes.length, mtime: 1 }) } }).openFile({ multiple: true }))[0],
};

// just enough of a page for the "Open as" rows to be built (no box is shown: closest() finds none)
const node = (tagName) => ({ tagName, dataset: {}, children: [], setAttribute() {}, addEventListener() {}, closest: () => null, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; } });
globalThis.document = { createElement: (tag) => node(String(tag).toUpperCase()) };
globalThis.window = {};   // no add-ons
const texts = (n, tag, out = []) => { if (typeof n !== 'object') return out; if (n.tagName === tag) out.push(n.children.join('')); else for (const c of n.children) texts(c, tag, out); return out; };

let project = null;
S.setStepOpenHost({ openProject: async (out) => { project = out; }, settings: {}, persist: () => {} });

/** A zip with its files stored as they are. */
function zip(files) {
  const enc = new TextEncoder(), locals = [], central = [];
  let at = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name), local = new Uint8Array(30 + n.length + data.length), dir = new Uint8Array(46 + n.length);
    const l = new DataView(local.buffer), d = new DataView(dir.buffer);
    l.setUint32(0, 0x04034b50, true); l.setUint32(18, data.length, true); l.setUint32(22, data.length, true); l.setUint16(26, n.length, true);
    local.set(n, 30); local.set(data, 30 + n.length);
    d.setUint32(0, 0x02014b50, true); d.setUint32(20, data.length, true); d.setUint32(24, data.length, true); d.setUint16(28, n.length, true); d.setUint32(42, at, true);
    dir.set(n, 46);
    locals.push(local); central.push(dir); at += local.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Uint8Array(Buffer.concat([...locals, ...central, end]));
}

/** What openProjectFile does with the file, told by the calls it makes. */
async function boardZip(f) {
  const did = { asked: [], batch: null, board: null };
  const mc = {
    status: () => {}, ask: async (o) => { did.asked.push(o.title + ' | ' + o.text); return 'cancel'; }, confirmDiscard: async () => true,
    ST: { addons: null, stepBatch: { dropped: (list) => { did.batch = list; } } }, fileHost: { recent: { refused: async () => {} } },
    importKicadBoard: async (file) => { did.board = file.name; },
  };
  did.handled = await KP.openProjectFile(mc, f);
  return did;
}

for (const [where, open] of Object.entries(opened)) {
  const one = await open('plate.step', fixture('plate.step'));
  ok(typeof one.bytes === 'function' && one.arrayBuffer === undefined, where + ': the host\'s file has bytes() and no arrayBuffer()');

  await attempt(where + ': a STEP file of one part', async () => {
    ok((await S.openAsSection(one, { hasPart: false })) === null, where + ': a STEP file of one part is not asked about');
    let asked = 0;
    const choice = await S.askStepOpenAs({ ask: async () => { asked++; return 'cancel'; }, ctx: { part: { features: [] } } }, one);
    ok(choice === null && !asked, where + ': a STEP file of one part goes on as before (exact kernel path)');
  });

  // the conversion engine's formats are asked the same question by the import box, with the file as picked
  await attempt(where + ': a file that is not STEP', async () => {
    const iges = await open('bracket.igs', new TextEncoder().encode('not a STEP file\n'));
    ok((await S.openAsSection(iges, { hasPart: false })) === null, where + ': a file that is not STEP is not asked about');
  });

  await attempt(where + ': a STEP assembly', async () => {
    project = null;
    const s = await S.openAsSection(await open('assembly.step', fixture('assembly.step')), { hasPart: false });
    ok(!!s, where + ': a STEP assembly is asked "Open as"');
    if (!s) return;
    const lines = texts(s.node, 'LI');
    ok(lines.length === 3, where + ': the tree of the file has three lines: ' + lines.join(' | '));
    await s.open();
    ok(project?.asm?.instances.length === 3 && Object.keys(project.asm.parts).length === 2, where + ': An assembly: 2 parts, 3 placed');
  });

  await attempt(where + ': a zip of STEP files', async () => {
    const f = await open('steps.zip', zip([['plate.step', fixture('plate.step')]]));
    const did = await boardZip(f);
    ok(did.handled && did.batch?.[0] === f && !did.asked.length, where + ': a zip of STEP files goes to Open many STEP files: ' + (did.asked.join('; ') || 'no window'));
  });

  await attempt(where + ': a zip of a board project', async () => {
    const t = (s) => new TextEncoder().encode(s);
    const did = await boardZip(await open('proj.zip', zip([['proj/proj.kicad_pro', t('{}')], ['proj/proj.kicad_pcb', t('(kicad_pcb)')]])));
    ok(did.board === 'proj.kicad_pcb' && !did.asked.length, where + ': the board in the zip is opened: ' + (did.asked.join('; ') || did.board));
  });
}

// The toleranced dimensions of an Inventor or Creo part are read after its body is built, deep in importMesh (it needs the page and
// the engine's modules), so this one is checked in the text: no read of the picked file there may count on arrayBuffer().
{
  const bare = fs.readFileSync(path.join(REPO, 'public_html/assets/apps/partcraft/dev/drawing-export-ui.js'), 'utf8').split('\n')
    .map((line, i) => ({ line, at: i + 1 })).filter((x) => /\bf\.arrayBuffer\(\)/.test(x.line) && !/\bf\.(bytes|text) \?/.test(x.line));
  ok(!bare.length, 'drawing-export-ui.js: arrayBuffer() on the picked file without bytes() first, line ' + bare.map((x) => x.at).join(', '));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
