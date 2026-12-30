#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-param-form.mjs — the parameter form (0.16 MW.1419; param-form.js): cleaning and limits, rename, delete, sizes, the value
 * check, rows from the web page picks and the part file both ways.
 *   node tools/partcraft-test/test-param-form.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev') + '/';
const F = await import(DEV + 'param-form.js');
const PR = await import(DEV + 'params.js');
const P = await import(DEV + 'part.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);

const params = PR.emptyParams();
PR.setVar(params, 'width', '40'); PR.setVar(params, 'height', '30'); PR.setVar(params, 'hole', '5');
PR.setTextVar(params, 'finish', { kind: 'choice', text: 'matte', choices: ['matte', 'gloss'] });

// cleaning
const raw = { title: ' Bracket ', junk: 1, rows: [
  { kind: 'var', name: 'width', label: 'Width', min: 20, max: 80, step: 5, extra: 'x' },
  { kind: 'var', name: 'hole', sizes: [8, 4, 6, 5, 4, 'x', Infinity], min: 1, max: 2 },
  { kind: 'var', name: 'finish', min: 1, max: 3, sizes: [1] },
  { kind: 'var', name: 'nothere' }, { kind: 'var', name: 'width' }, { kind: 'heading', text: 'Other' }, { kind: 'heading', text: '' },
  { kind: 'var', name: 'height', min: 9, max: 2 }, { kind: 'picture' }, null,
] };
const c = F.cleanParamForm(raw, params);
same(c.dropped, 1, 'one row for a missing variable is counted');
same(c.form, { title: 'Bracket', rows: [{ kind: 'var', name: 'width', label: 'Width', min: 20, max: 80, step: 5 }, { kind: 'var', name: 'hole', sizes: [4, 5, 6, 8] },
  { kind: 'var', name: 'finish' }, { kind: 'heading', text: 'Other' }, { kind: 'var', name: 'height' }] }, 'cleaned');
same(F.cleanParamForm(null, params).form, null, 'nothing');
same(F.cleanParamForm({ rows: [] }, params).form, null, 'an empty form is no form');
ok(F.cleanParamForm({ rows: Array.from({ length: 90 }, () => ({ kind: 'heading', text: 'h' })) }, params).form.rows.length === 60, '60 rows');
ok(F.cleanParamForm({ rows: [{ kind: 'var', name: 'hole', sizes: Array.from({ length: 80 }, (_, i) => i) }] }, params).form.rows[0].sizes.length === 50, '50 sizes');

// rename and delete
same(F.followRename(c.form, 'width', 'w').rows[0], { kind: 'var', name: 'w', label: 'Width', min: 20, max: 80, step: 5 }, 'followRename keeps the label');
const renamed = PR.cloneParams(params); PR.setVar(renamed, 'w', '40', { rename: 'width' });
const r = F.followParams(c.form, params, renamed);
ok(renamed.vars[0].name === 'w' && r.rows[0].name === 'w' && r.rows.length === 5 && !r.lost, 'a rename in the parameters is followed');
const del = PR.cloneParams(params); ok(PR.removeVar(del, 'hole').ok, 'hole deleted');
const d = F.followParams(c.form, params, del);
ok(!d.rows.some((x) => x.name === 'hole') && d.rows.length === 4, 'its row is gone');
same(d.lost, ['hole'], 'and said');
same(F.followParams(d, del, del).lost, ['hole'], 'said once');
ok(F.followParams(c.form, params, params) === c.form, 'an edit of values changes nothing');

// value check
const width = c.form.rows[0], hole = c.form.rows[1];
ok(F.checkValue(width, 20, {}).ok && F.checkValue(width, 80, {}).ok && F.checkValue(width, 37, {}).ok, 'inside the range');
const bad = F.checkValue(width, 95, { unit: 'mm' });
ok(!bad.ok && bad.error, 'refused, with words (Node has no language file: the browser test reads them)');
ok(!F.checkValue(width, NaN, {}).ok, 'no number');
ok(F.checkValue(hole, 6, {}).ok && !F.checkValue(hole, 7, {}).ok, 'sizes only');
ok(!F.checkValue({ kind: 'var', name: 'a', min: 3 }, 2, {}).ok && !F.checkValue({ kind: 'var', name: 'a', max: 3 }, 4, {}).ok && F.checkValue({ kind: 'var', name: 'a' }, 4, {}).ok, 'one-sided and no limits');

// from the web page picks
same(F.fromWebPage({ picks: [{ name: 'width', min: 20, max: 80, steps: 5 }, { name: 'hole', min: 4, max: 4, steps: 3 }] }), [{ kind: 'var', name: 'width', min: 20, max: 80, step: 15 }], 'picks as rows');
same(F.fromWebPage(undefined), [], 'no picks');

// the part file both ways
const part = P.newPart('Bracket');
part.params = params; part.paramForm = c.form;
const back = P.readPart(JSON.stringify(part));
same(back.paramForm, c.form, 'the form is kept in the file');
const old = P.newPart('Old'); old.params = params;
ok(P.readPart(JSON.stringify(old)).paramForm === undefined, 'a part without a form reads without one');
ok(P.readPart(JSON.stringify({ ...part, paramForm: 'junk' })).paramForm === undefined, 'junk is left out');

// 0.16 MW.1504: tick boxes, sections, columns, pictures
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: (await import('node:fs')).default ? JSON.parse((await import('node:fs')).readFileSync(DEV + 'lang/en.json', 'utf8')) : {} });
PR.setVar(params, 'holes', '0');
const PIC = 'data:image/jpeg;base64,' + 'A'.repeat(40);
const lay = F.cleanParamForm({ columns: 2, picture: PIC, rows: [
  { kind: 'heading', text: 'Options', fold: 'closed' }, { kind: 'heading', text: 'H', fold: 'maybe' },
  { kind: 'var', name: 'holes', tick: true, min: 0, max: 9, pic: PIC },
  { kind: 'var', name: 'finish', tick: true, pics: { matte: PIC, gloss: 'data:image/png;base64,AAAA', nope: PIC } },
  { kind: 'var', name: 'width', pic: 'x' } ] }, params).form;
same(lay, { columns: 2, picture: PIC, rows: [{ kind: 'heading', text: 'Options', fold: 'closed' }, { kind: 'heading', text: 'H' },
  { kind: 'var', name: 'holes', pic: PIC, tick: true }, { kind: 'var', name: 'finish', pics: { matte: PIC } }, { kind: 'var', name: 'width' }] }, 'layout keys cleaned');
ok(F.checkValue({ name: 'holes', tick: true }, 1).ok && F.checkValue({ name: 'holes', tick: true }, 0).ok && !F.checkValue({ name: 'holes', tick: true }, 2).ok, 'a tick takes 0 and 1 only');
ok(F.picturesOf(lay).length === 3 && F.pictureRefusal(lay) === null, 'pictures counted');
ok(F.pictureRefusal({ rows: Array.from({ length: 25 }, () => ({ pic: PIC })) }) !== null, '25 pictures refused');
const big = 'data:image/jpeg;base64,' + 'A'.repeat(89000);
ok(F.pictureRefusal({ rows: Array.from({ length: 17 }, () => ({ pic: big })) }) !== null, 'too many characters refused');
ok(F.picturesOf(F.cleanParamForm({ rows: Array.from({ length: 30 }, () => ({ kind: 'var', name: 'width', pic: PIC })).concat({ kind: 'var', name: 'hole', pic: PIC }) }, params).form).length === 2, 'one row per variable keeps two pictures');
const lp = P.newPart('Lay'); lp.params = params; lp.paramForm = lay;
same(P.readPart(JSON.stringify(lp)).paramForm, lay, 'the layout is kept in the file');
// the build before this row (MW.1419's param-form.js, when given) opens the form and loses only the layout
if (process.env.OLD_PARAM_FORM) {
  const O = await import(process.env.OLD_PARAM_FORM);
  const o = O.cleanParamForm(lay, params).form;
  same(o.rows.map((r) => r.name || r.text), ['Options', 'H', 'holes', 'finish', 'width'], 'the earlier build keeps every row');
}

console.log(`test-param-form: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
