/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1661: the .pptx writer and the slide plan. node tools/partcraft-test/test-pptx.mjs [file to keep] */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { pptx, layoutSlides, fitBox, xmlText } from '../../public_html/assets/apps/partcraft/dev/pptx-write.js';
import { planDeck } from '../../public_html/assets/apps/partcraft/dev/pptx-plan.js';
import { readDeck } from './pptx-read.mjs';
import { deflateSync, crc32 } from 'node:zlib';

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };
function png(w, h, rgb) {
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  return { data: new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))])), width: w, height: h };
}
const pictures = { front: png(400, 200, [200, 30, 30]), top: png(200, 400, [30, 200, 30]), iso: png(300, 300, [30, 30, 200]), section: png(300, 200, [99, 99, 99]) };
const parts = Array.from({ length: 60 }, (_, i) => ({ item: i + 1, number: i % 2 ? 'PN-' + i : '', name: 'Bracket ' + (i + 1), qty: i + 1, material: 'Steel', mass: 10 + i }));
const special = 'A & B <c> "d" \'e\' 🔩 مرحبا';
const facts = { kind: 'part', name: special, size: [40, 25, 10], volume: 8000, area: 3000, mass: 22.4, material: 'Aluminium', bodies: 1, parameters: [{ name: 'width', formula: '40', value: 40 }, { name: 'half', formula: 'width/2', value: 20 }], pictures };
const date = new Date('2026-12-25T08:00:00Z');
const make = (choices, f = facts) => { const slides = planDeck(f, choices); return { slides, bytes: pptx({ title: special, slides, size: choices.size, date }) }; };

test('plan order and a deck that holds together', () => {
  const { slides, bytes } = make({ subtitle: 'Sub', views: ['iso', 'front', 'top'], section: 'top', include: { facts: true, parameters: true, parts: true }, notes: 'say hello' });
  assert.deepEqual(slides.map((s) => s.kind), ['title', 'picture', 'picture', 'picture', 'picture', 'facts', 'table']);   // a part: no parts list
  assert.deepEqual(slides.slice(1, 5).map((s) => s.title), ['Front', 'Top', 'Angled view', 'Section']);
  const d = readDeck(bytes);
  assert.equal(d.slides.length, slides.length);
  assert.deepEqual(d.slides.map((s) => s.title), slides.map((s) => s.title));
  assert.deepEqual(d.size, [12192000, 6858000]);
  assert.equal(d.slides[0].texts[0], special);
  assert.equal(d.slides[0].notes, 'say hello');
  assert.ok(d.slides.slice(1).every((s) => !s.notes));
  const want = [pictures.iso, pictures.front, pictures.top, pictures.iso, pictures.section], got = d.slides.flatMap((s) => s.pictures);
  assert.equal(got.length, 5);
  got.forEach((p, i) => { assert.deepEqual([...p.data], [...want[i].data], 'bytes ' + i); assert.ok(Math.abs(p.cx / p.cy - want[i].width / want[i].height) < 1e-3, 'aspect ' + i); assert.ok(p.x >= 0 && p.x + p.cx <= d.size[0] && p.y + p.cy <= d.size[1]); });
  assert.equal([...d.files.keys()].filter((k) => k.startsWith('ppt/media/')).length, 4);
  assert.deepEqual(d.slides[5].rows.map((r) => r[0]), ['Size (X × Y × Z)', 'Volume', 'Surface area', 'Mass', 'Material', 'Bodies']);
  assert.deepEqual(d.slides[5].rows.map((r) => r[1]), ['40 × 25 × 10 mm', '8000 mm³', '3000 mm²', '22 g', 'Aluminium', '1']);
  assert.deepEqual(d.slides[6].rows, [['Name', 'Value', 'Formula'], ['width', '40', '40'], ['half', '20', 'width/2']]);
  if (process.argv[2]) writeFileSync(process.argv[2], bytes);
});

test('empty things make no slide; same input, same bytes; no notes, no notes master', () => {
  const bare = { kind: 'part', name: 'x', pictures: {} };
  const a = make({ views: ['front'], include: { facts: true, parameters: true, parts: true } }, bare);
  assert.deepEqual(a.slides.map((s) => s.kind), ['title']);
  assert.deepEqual([...a.bytes], [...make({ views: ['front'], include: { facts: true, parameters: true, parts: true } }, bare).bytes]);
  const d = readDeck(a.bytes);
  assert.ok(![...d.files.keys()].some((k) => k.includes('notes')));
});

test('a 60-row parts list spreads over slides with no row lost, 4:3 too', () => {
  for (const size of ['16:9', '4:3']) {
    const { bytes } = make({ size, include: { parts: true } }, { kind: 'assembly', name: 'a', parts, pictures: {} });
    const d = readDeck(bytes), tables = d.slides.filter((s) => s.rows.length);
    assert.ok(tables.length >= 4, 'slides ' + tables.length);
    assert.equal(tables[0].title, 'Parts list');
    assert.ok(tables.slice(1).every((s) => s.title === 'Parts list (continued)'));
    const rows = tables.flatMap((s) => s.rows.slice(1));
    assert.deepEqual(rows.map((r) => r[2]), parts.map((p) => p.name));
    assert.deepEqual(rows.map((r) => r[3]), parts.map((p) => String(p.qty)));
    assert.ok(tables.every((s) => s.rows[0][0] === 'Item'));
  }
});

test('the assistant\'s text slides, after the title or at the end; long text goes on', () => {
  const extra = [{ title: 'How it is made', paragraphs: ['Cut', 'Drill'], bullets: true, notes: 'n1' }, { title: 'Long', paragraphs: ['word '.repeat(900).trim()] }];
  const start = make({ extra, place: 'start', include: { facts: true } }).slides, end = make({ extra, place: 'end', include: { facts: true } });
  assert.deepEqual(start.map((s) => s.kind), ['title', 'text', 'text', 'facts']);
  assert.deepEqual(end.slides.map((s) => s.kind), ['title', 'facts', 'text', 'text']);
  const d = readDeck(end.bytes);
  assert.deepEqual(d.slides[2].texts, ['How it is made', 'Cut', 'Drill']);
  assert.equal(d.slides[2].notes, 'n1');
  const long = d.slides.slice(3);
  assert.ok(long.length > 1);
  assert.equal(long.flatMap((s) => s.texts.slice(1)).join(' '), extra[1].paragraphs[0]);
});

test('text is cleaned and escaped', () => {
  assert.equal(xmlText('a\u0000\u0007b\ud800c<&>"'), 'abc&lt;&amp;&gt;&quot;');
  assert.equal(xmlText('🔩'), '🔩');
  const d = readDeck(pptx({ title: 't', slides: [{ kind: 'text', title: 'a\u0001b ' + special, paragraphs: [special, 'two\nlines'], notes: special }], date }));
  assert.equal(d.slides[0].title, 'ab ' + special);
  assert.equal(d.slides[0].notes, special);
  assert.deepEqual(fitBox({ width: 100, height: 50 }, { x: 0, y: 0, cx: 1000, cy: 1000 }), { x: 0, y: 250, cx: 1000, cy: 500 });
  assert.equal(layoutSlides({ slides: [] }).length, 0);
});

console.log('PASS', n);
