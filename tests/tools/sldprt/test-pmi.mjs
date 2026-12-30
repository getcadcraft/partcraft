#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-pmi.mjs — the stored callouts of a .sldprt (lib/sldprt/pmi.js, MW.952): a small stream of our own, then real parts when present. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const { readRecords, callouts } = await import(path.join(REPO, 'lib/sldprt/pmi.js'));

const str = (s) => (s.length < 32 ? Buffer.from([0xa0 | s.length, ...Buffer.from(s)]) : Buffer.from([0xd9, s.length, ...Buffer.from(s)]));
const pack = (v) => {
  if (typeof v === 'string') return str(v);
  if (typeof v === 'boolean') return Buffer.from([v ? 0xc3 : 0xc2]);
  if (typeof v === 'number') { if (Number.isInteger(v) && v >= 0 && v < 128) return Buffer.from([v]); const b = Buffer.alloc(9); b[0] = 0xcb; b.writeDoubleBE(v, 1); return b; }
  if (Array.isArray(v)) return Buffer.concat([Buffer.from([0x90 | v.length]), ...v.map(pack)]);
  return Buffer.concat([Buffer.from([0x80 | Object.keys(v).length]), ...Object.entries(v).flatMap(([k, x]) => [str(k), pack(x)])]);
};
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
function store(values) {
  const page = 4096, file = Buffer.alloc(page * 2);
  file.write('unqlite'); file.writeUInt32BE(page, 19);
  let at = page + 12;
  values.forEach((v, i) => {
    const data = pack(v);
    file.writeUInt32BE(36, at + 4); file.writeBigUInt64BE(BigInt(data.length), at + 8);
    file.write(id(i + 1), at + 26); data.copy(file, at + 62); at += 62 + data.length;
  });
  return new Uint8Array(file);
}
const dim = (over, x) => ({ annoType: 1, cadText: 'D1@A', ...over, dimItems: [{ class: 'DimSemData', dimSubType: 'Diameter', value: 0.012, ...x }] });
const bytes = store([dim({}, { tolType: 4, maxVariation: 0.0001, minVariation: 0.0001 }), dim({}, {}), { annoType: 8, sfSymType: 1, roughnessValue1: 'Ra 3.2' }]);
const r = readRecords(bytes), c = callouts(r.records);
ok(r.records.length === 3 && r.unread === 0, 'three records');
ok(c.dims.length === 1 && c.dims[0].type === 'diameter' && c.dims[0].value === 12 && c.dims[0].tol.hi === 0.1, 'the toleranced diameter, in mm');
ok(c.plain === 1, 'a size without a tolerance is counted, not listed');
ok(c.symbols.length === 1 && c.symbols[0].kind === 'finish' && c.symbols[0].text === 'Ra 3.2', 'the surface finish');
ok(readRecords(new Uint8Array(10)).records.length === 0 && readRecords(new TextEncoder().encode('x'.repeat(9000))).records.length === 0, 'not such a stream: nothing');
let threw = 0;
for (let cut = 64; cut < bytes.length; cut += 211) try { callouts(readRecords(bytes.subarray(0, cut)).records); } catch { threw++; }
for (let i = 4096; i < 4500; i += 3) { const b = bytes.slice(); b[i] ^= 0xff; try { callouts(readRecords(b).records); } catch { threw++; } }
ok(threw === 0, 'cut off or damaged: no error');

const sample = path.resolve(REPO, '../testfiles/sldprt-mit/datum-19000.sldprt');
if (!fs.existsSync(sample)) console.log('  (skipped: no real sample here)');
else {
  const { openSw } = await import(path.join(REPO, 'lib/sldprt/read.js'));
  const got = await (await openSw(fs.readFileSync(sample))).pmi();
  ok(got.dims.length === 1 && got.dims[0].value === 5 && got.symbols[0]?.text === 'Ra 1.6' && got.unread === 0, 'a real part: ⌀5 with its tolerance and Ra 1.6');
}
console.log(`test-pmi: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
