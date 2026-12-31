#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-surface-moves.mjs — control point moves kept on their surface (MW.1749): the record and its replay
 * (nurbs/moves.js), a move's distance as a parameter target (params-part.js + kept-moves.js), a formula typed in Move points, the
 * part file and the script.
 *
 *   node bin/test-partcraft-surface-moves.mjs [--verbose]
 *
 * The surface is a flat bicubic patch with its control points 10 mm apart, so a move along Z puts the moved points at
 * z = the distance, exactly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });   // no page here to carry the words
const N = await import(DEV + 'nurbs/index.js');
const MV = await import(DEV + 'nurbs/moves.js');
const PR = await import(DEV + 'params.js');
const PP = await import(DEV + 'params-part.js');
const P = await import(DEV + 'part.js');
const SC = await import(DEV + 'script.js');
const KM = await import(DEV + 'kept-moves.js');
const AG = await import(DEV + 'agents.js');
// the reader of the surface set (surfaces-pc.js registers it in the app; that file needs the page)
P.registerStudyReader('nurbs', (raw) => JSON.parse(N.doc.toJSON(N.doc.fromJSON(JSON.stringify(raw)))));

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);

const patch = () => ({ degU: 3, degV: 3, knotsU: [0, 0, 0, 0, 1, 1, 1, 1], knotsV: [0, 0, 0, 0, 1, 1, 1, 1], cvs: [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => [i * 10, j * 10, 0])), w: null });
const fresh = () => N.doc.add(N.doc.newDoc(), 'surface', patch(), { name: 'Deck' }).doc;
const move = (doc, poles, dir, distance, id = 's1') => N.tools.run(doc, 'surface.movePoles', { surface: id, poles, dir, distance }).doc;
const it = (doc, id = 's1') => N.doc.item(doc, id);
const z = (doc, i, j) => it(doc).surface.cvs[i][j][2];
const zs = (surface) => surface.cvs.map((r) => r.map((p) => p[2]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const inner = [[1, 1], [1, 2], [2, 1], [2, 2]];

section('a move is kept: the net before it, and the move');
let doc = move(fresh(), inner, 'z', 5);
const first = it(doc).moves;
ok(!!first && first.list.length === 1 && first.list[0].dir === 'z' && first.list[0].distance === 5 && first.list[0].poles.length === 4, 'the record holds the move as made');
ok(!!first && first.base.cvs.every((r) => r.every((p) => p[2] === 0)) && z(doc, 1, 1) === 5 && z(doc, 0, 0) === 0, 'the base is the net before the move; the surface is moved');
const ones = it(doc).surface.cvs.map((r) => r.map(() => 1));
ok(MV.holds({ ...it(doc), moves: { ...first, base: { ...first.base, w: ones } } }, N.tools.movedNet), 'weights of all 1 are the same as none (a saved surface leaves them out)');
doc = move(doc, [[1, 1]], 'z', 2);
ok(it(doc).moves.list.length === 2 && z(doc, 1, 1) === 7 && z(doc, 2, 2) === 5, 'a second move joins the list');
ok(MV.holds(it(doc), N.tools.movedNet), 'the list made again gives the surface');
ok(new Set(it(doc).moves.list.map((m) => m.id)).size === 2, 'each move has its own id');
ok(!it(move(fresh(), inner, 'z', 0)).moves, 'a move of 0 mm keeps nothing');

section('a kept move can be changed, taken out or baked in');
const [a, b] = it(doc).moves.list;
let r = MV.setDistance(doc, 's1', a.id, -3, N.tools.movedNet);
ok(!r.error && z(r.doc, 1, 1) === -1 && z(r.doc, 2, 2) === -3, 'changing the first distance shapes the surface again (-3, then +2 on one point)');
r = MV.remove(doc, 's1', a.id, N.tools.movedNet);
ok(!r.error && z(r.doc, 1, 1) === 2 && z(r.doc, 2, 2) === 0 && it(r.doc).moves.list.length === 1, 'taking the first out leaves the second');
r = MV.remove(r.doc, 's1', b.id, N.tools.movedNet);
ok(!r.error && !it(r.doc).moves && same(zs(it(r.doc).surface), zs(patch())), 'the last one out: the surface is the base again, with no list');
ok(MV.remove(doc, 's1', 'nope', N.tools.movedNet).error && MV.setDistance(doc, 's1', a.id, NaN, N.tools.movedNet).error, 'an unknown move or a bad number changes nothing');
const baked = MV.bake(doc, 's1');
ok(!it(baked).moves && same(it(baked).surface, it(doc).surface), 'bake in: the shape stays, the list goes');

section('any other change to the shape bakes the list in');
const rebuilt = N.tools.run(doc, 'surface.rebuild', { surface: 's1', nu: 5, nv: 5, du: 3, dv: 3 }).doc;
ok(!it(rebuilt).moves, 'rebuild drops the list');
const knotted = N.tools.run(doc, 'surface.insertKnot', { surface: 's1', dir: 'u', at: 0.5 }).doc;
ok(!it(knotted).moves, 'insert knot drops the list');
const spread = { ...doc, items: doc.items.map((i) => ({ ...i, surface: { ...i.surface, cvs: i.surface.cvs.map((row) => row.map((p) => [p[0] + 1, p[1], p[2]])) } })) };
const t1 = MV.tidy(spread, N.tools.movedNet);
ok(!it(t1.doc).moves && t1.baked.length === 1, 'a shape changed around the list is found by tidy');
const copy = { ...doc, items: [...doc.items, { ...it(doc), id: 's2', name: 'Copy' }] };
const t2 = MV.tidy(copy, N.tools.movedNet);
ok(!!it(t2.doc).moves && !it(t2.doc, 's2').moves, 'a copy of a surface does not keep the same moves');
ok(!it(MV.tidy({ ...doc, solids: [{ id: 'b1', name: '', faces: ['s1'] }] }, N.tools.movedNet).doc).moves, 'a surface stitched into a solid keeps no moves');

section('the list holds at most MAX_MOVES moves; older ones become part of the base');
let many = fresh();
for (let k = 0; k <= MV.MAX_MOVES; k++) many = move(many, [[1, 1]], 'z', 1);
ok(it(many).moves.list.length === MV.MAX_MOVES && z(many, 1, 1) === MV.MAX_MOVES + 1 && it(many).moves.base.cvs[1][1][2] === 1 && MV.holds(it(many), N.tools.movedNet), 'the oldest is baked into the base and the list still gives the surface');

section('the file keeps the list; a list that is not right is left out');
const read = N.doc.fromJSON(N.doc.toJSON(doc));
ok(same(it(read).moves, it(doc).moves), 'read back as written');
const broken = JSON.parse(N.doc.toJSON(doc));
broken.items[0].moves.list[0].poles = [[9, 9]];
const rb = N.doc.cleanDoc(broken);
ok(!it(rb).moves && same(it(rb).surface, it(doc).surface), 'a pole outside the net: the list is dropped, the surface stays');
for (const bad of [{}, { base: {}, list: [1] }, { base: { cvs: [] }, list: [] }]) {
  const x = JSON.parse(N.doc.toJSON(doc));
  x.items[0].moves = bad;
  ok(!it(N.doc.cleanDoc(x)).moves, 'a record shaped ' + JSON.stringify(bad) + ' is dropped');
}
ok(!it(N.doc.replace(doc, 's1', it(doc).surface)).moves, 'replace() drops the list');

section('a distance takes an equation of the part');
const part = P.newPart('Boat');
part.studies = { nurbs: JSON.parse(N.doc.toJSON(doc)) };
part.params = PR.emptyParams();
ok(PR.setVar(part.params, 'h', '4').ok, 'a parameter h = 4');
const key = PP.MOVE_KEY + a.id;
const targets = PP.partAdapter.targets(part);
ok(targets.has(key) && targets.get(key).kind === 'length' && targets.get(key).get() === 5, 'the move is a length that can be driven');
ok(targets.get(key)?.label === 'Deck move 1', 'its label names the surface and the move');
ok(PP.targetName(part, key) === targets.get(key).label, 'a kept move is named by its label (it belongs to no feature)');
ok(PP.resolveTarget(part, PP.targetName(part, key)) === key && PP.resolveTarget(part, key) === key, 'and is found by that name');
ok(PR.setLink(part.params, PP.partAdapter, part, key, 'h*2').ok, 'link the distance to h*2');
let ap = PP.applyPartParams(part);
const study = () => part.studies.nurbs.items[0];
ok(ap.errors.length === 0 && study().surface.cvs[1][1][2] === 10 && study().surface.cvs[2][2][2] === 8, 'the surface is shaped again from its base: 8, then +2 on one point');
ok(PR.setVar(part.params, 'h', '1.5').ok, 'h = 1.5');
ap = PP.applyPartParams(part);
ok(ap.errors.length === 0 && study().surface.cvs[1][1][2] === 5 && study().surface.cvs[2][2][2] === 3 && study().moves.list[0].distance === 3, 'it follows the parameter');

section('the Surfaces panel: the set takes the shape, and an equation goes and comes back with its move');
const session = N.doc.cleanDoc(JSON.parse(N.doc.toJSON(doc)));   // the panel's own copy, still at 5 mm
const taken = KM.takeMoves(session, part);
ok(taken !== session && it(taken).moves.list[0].distance === 3 && z(taken, 2, 2) === 3, 'the panel takes the shape the equations made');
ok(KM.takeMoves(taken, part) === taken, 'nothing to take the second time');
const lost = { ...taken, items: taken.items.map((i) => { const c = { ...i }; delete c.moves; return c; }) };
ok(it(KM.takeMoves(lost, part)).moves?.list.length === 2, 'a list the part has and the set does not comes back (a part Undo)');
const aside = new Map(), deleted = MV.remove(taken, 's1', a.id, N.tools.movedNet).doc;
const write = (next) => { part.studies.nurbs = JSON.parse(N.doc.toJSON(next)); };
// as the panel does it: the equations follow the changed set, then the set is written to the part
const edit = (next) => { const dropped = KM.followLinks(part, next, aside); write(next); return dropped; };
ok(same(edit(deleted), ['h*2']) && !(part.params.links || []).length, 'deleting the move drops its equation');
edit(taken);
ok(part.params.links?.some((l) => l.target === key && l.expr === 'h*2'), 'the panel\'s Undo (the move back) brings it back');
edit(deleted);
PR.setVar(part.params, 'h', '1.25');
edit(taken);
ok(!(part.params.links || []).length, 'not after a parameter changed');
PR.setVar(part.params, 'h', '1.5');
ok(PR.setLink(part.params, PP.partAdapter, part, key, 'h*2').ok, 'linked again');
edit(deleted);
write(taken);   // the part's own Undo: the move is back in the part before the panel changes anything
edit(taken);
ok(!(part.params.links || []).length && !aside.size, 'a move the part\'s Undo brought back does not get its equation back by itself');
ok(PR.setLink(part.params, PP.partAdapter, part, key, 'h*2').ok, 'linked once more');

section('Move points takes a formula: the panel, on a stand-in for the page');
const { Session } = await import(DEV + 'nurbs-ui/session.js');
class El {
  constructor(tag) { this.nodeType = 1; this.tagName = tag; this.children = []; this.dataset = {}; this.attrs = {}; this.listeners = {}; }
  set textContent(t) { this.text = String(t); this.children = []; }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this.text || ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener(k, f) { this.listeners[k] = f; }
  append(...c) { this.children.push(...c); }
  replaceChildren(...c) { this.children = c; }
  remove() {}
  querySelector() { return null; }
  find(pred) { if (pred(this)) return this; for (const c of this.children) { const hit = c.find?.(pred); if (hit) return hit; } return null; }
}
globalThis.document = { createElement: (t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }) };
const { mountSurfacesPanel } = await import(DEV + 'nurbs-ui/panel.js');
/** The Move points card of a part with these parameters, one control point picked; the set is written to the part as surfaces-pc.js does it. */
function card(vars, { formulas = true } = {}) {
  const own = P.newPart('Net'), put = new Map(), el = new El('div');
  if (vars) { own.params = PR.emptyParams(); for (const [n, e] of Object.entries(vars)) PR.setVar(own.params, n, e); }
  let panel = null;
  const ss = new Session(N, { doc: fresh(), onChange: (why) => {
    if (why === 'doc') { KM.followLinks(own, ss.doc, put); (own.studies ||= {}).nurbs = JSON.parse(N.doc.toJSON(ss.doc)); PP.applyPartParams(own); ss.doc = KM.takeMoves(ss.doc, own); }
    panel?.refresh();
  } });
  panel = mountSurfacesPanel(el, { t: I18N.t, poles: true, session: ss, view: { mode: 'shaded', cvs: true }, setView() {}, print() {}, ...(formulas ? { moveFormula: (x) => KM.newDistance?.(own, x, put) ?? null } : {}) });
  ss.pickPoleList('s1', [[1, 1]]);
  const at = (k) => el.find((e) => e.dataset?.[k] !== undefined);
  at('nurbsMoveDir').listeners.change({ target: { value: 'z' } });
  return {
    own, ss, links: () => (own.params?.links || []).map((l) => l.expr).join(), z: () => z(ss.doc, 1, 1), kept: () => it(ss.doc).moves?.list || [],
    move: (text) => { at('nurbsMoveDist').listeners.input({ target: { value: text } }); at('nurbsMove').listeners.click({}); return at('nurbsError')?.textContent || ''; },
    set: (n, e) => { PR.setVar(own.params, n, e); PP.applyPartParams(own); ss.doc = KM.takeMoves(ss.doc, own); },
  };
}
let c = card({ h: '5' });
ok(c.move('=h*2') === '' && c.z() === 10 && c.links() === 'h*2', '=h*2 moves the point by 10 mm and the move keeps the formula');
ok(!!c.ss.undo('') && c.z() === 0 && c.links() === '' && !!c.ss.redo() && c.z() === 10 && c.links() === 'h*2', 'one Undo takes back the move and its formula, Redo brings both back');
c.set('h', '6');
ok(c.z() === 12 && c.kept()[0]?.distance === 12, 'the move follows the parameter');
ok(c.move('h/2') === '' && c.z() === 15 && c.links() === 'h*2,h/2', 'a parameter named without = is a formula too, as in other boxes');
ok(c.move('2,5') === '' && c.z() === 17.5 && c.kept().length === 3 && c.links() === 'h*2,h/2', 'a plain number moves as before, without a formula');
const still = JSON.stringify(c.ss.doc);
const why = [c.move('=w*2'), c.move('='), c.move('=h*1e9')];
ok(/\bw\b/.test(why[0]) && why[1].includes('width / 2') && why[2].includes('Distance (mm)') && new Set(why).size === 3, 'an unknown name, nothing after = and a distance out of range are each refused in words');
ok(JSON.stringify(c.ss.doc) === still && c.links() === 'h*2,h/2', 'and change nothing');
c = card({ h: '0' });
ok(c.move('=h') === '' && c.z() === 0 && c.links() === 'h', 'a formula that gives 0 mm now is kept');
c.set('h', '4');
ok(c.z() === 4, 'and moves the point when its parameter changes');
c = card(null);
ok(c.move('=2+3') === '' && c.z() === 5 && c.links() === '2+3', 'a part without parameters takes a sum with =');
c = card({ h: '5' }, { formulas: false });
ok(c.move('=h*2') === I18N.t('nurbs.err.pole_value') && c.z() === 0 && c.move('3') === '' && c.z() === 3, 'an app that reads no formulas takes numbers, as before');
ok(/moveFormula: \(text\) => newDistance\(host\.part, text, S\.stash\)/.test(fs.readFileSync(DEV + 'surfaces-pc.js', 'utf8')), 'PartCraft gives its panel the formulas of the part');

section('a direct set of a kept move shapes the surface');
const loose = P.newPart('Loose');
loose.studies = { nurbs: JSON.parse(N.doc.toJSON(doc)) };
const set = AG.setParameter(loose, key, 9);
ok(set.ok && loose.studies.nurbs.items[0].surface.cvs[1][1][2] === 11 && loose.studies.nurbs.items[0].surface.cvs[2][2][2] === 9, 'the assistant sets 9 mm: the surface follows');

section('the part file and the script keep the equation');
const file = P.toJSON(part);
ok(JSON.parse(file).version === 273, 'a part with an equation on a kept move says a newer version (273 here; the public source wrote 160)', String(JSON.parse(file).version));
{ const pub = JSON.parse(file); pub.version = 160; const back = P.readPart(JSON.stringify(pub)); ok(back.params?.links?.some((l) => l.target === key && l.expr === 'h*2'), 'a file the public source saved as version 160 opens with its equation'); }
const again = P.readPart(file);
ok(again.params?.links?.some((l) => l.target === key && l.expr === 'h*2') && again.studies.nurbs.items[0].moves.list.length === 2, 'read back with the link and the list');
const plain = P.newPart('Plain');
plain.studies = { nurbs: JSON.parse(N.doc.toJSON(doc)) };
ok(JSON.parse(P.toJSON(plain)).version < 272, 'kept moves with plain numbers do not raise the version (an older reader keeps the shape)');
const gone = JSON.parse(file);
delete gone.studies;
let opened = null;
try { opened = P.readPart(gone); } catch { opened = null; }
ok(!!opened && !(opened.params?.links || []).length, 'an equation whose move is gone is left out; the part opens');
const script = SC.partToScript(part).text;
ok(script.includes('"formula":"h*2"'), 'the script writes the equation beside its move');
const back = SC.scriptToPart(script).part;
ok(back.params?.links?.some((l) => l.target === key && l.expr === 'h*2'), 'the script carries the equation back');
ok(back.studies.nurbs.items[0].moves.list[0].formula === undefined && back.studies.nurbs.items[0].surface.cvs[1][1][2] === 5, 'and the surface as it was');
// numbers changed by hand in a script that no longer give its surface are refused, also when they agree with the equation
const studyLine = script.split('\n').find((l) => l.startsWith('study nurbs json '));
const byHand = (change) => {
  const data = JSON.parse(studyLine.slice('study nurbs json '.length));
  change(data.items[0]);
  return script.replace(studyLine, () => 'study nurbs json ' + JSON.stringify(data));
};
const refusal = (text) => { try { SC.scriptToPart(text); return ''; } catch (e) { return String((e.errors || [e])[0].message); } };
ok(refusal(byHand((x) => { x.moves.list[0].distance = 8; }).replace(/^param h = .*$/m, 'param h = 4')).includes('stored numbers'), 'a parameter and its stored distance changed together by hand: refused');
ok(refusal(byHand((x) => { x.surface.cvs[0][0][2] = 3; })).includes('stored numbers'), 'a point changed by hand next to an equation: refused');
ok(refusal(byHand((x) => { x.moves.list[0].distance = '=h*3'; })).includes('stored numbers'), 'an equation typed as the distance: refused, not dropped');
ok(refusal(byHand((x) => { x.moves.list[0].distance = '8'; })).includes('stored numbers'), 'a distance that is not a number: refused');
ok(refusal(byHand((x) => { x.moves.list[0].distance = '=h*3'; delete x.moves.list[0].formula; })).includes('stored numbers'), 'the equation moved into the distance: refused, though nothing drives it any more');
ok(refusal(script.replace('"formula":"h*2"', '"formula":"h*3"')) === '', 'the equation itself can be edited');
ok(SC.scriptToPart(byHand((x) => { x.moves.list[0].formula = 8; })).part.params.links.some((l) => l.expr === '8'), 'a plain number as the equation is kept as one');
ok(refusal(byHand((x) => { delete x.id; })) === '', 'a surface written without its id keeps its moves');
ok(refusal(byHand((x) => { delete x.moves.list[0].formula; x.surface.cvs[0][0][2] = 3; })) === '', 'no equation: a point changed by hand is accepted, as before');

section('a part Undo brings a trimmed surface back whole');
let held = move(fresh(), inner, 'z', 8);
held = N.doc.setTrim(held, 's1', { outer: N.trim.rectLoop(it(held).surface, 0, 0.3, 0, 1) });
const turned = N.tools.run(held, 'surface.reverseNormal', { surface: 's1' }).doc;   // mirrors the surface and its trim, drops the list
ok(!it(turned).moves && !same(it(turned).trim, it(held).trim), 'reversed: the trim is mirrored and the list is gone');
const undone = it(KM.takeMoves(turned, { studies: { nurbs: JSON.parse(N.doc.toJSON(held)) } }));
ok(!!undone.moves && same(undone.surface, it(held).surface) && same(undone.trim, it(held).trim), 'surface, trim and list come back together');
const retrimmed = N.doc.setTrim(held, 's1', { outer: N.trim.rectLoop(it(held).surface, 0, 0.5, 0, 1) });   // trimmed again in the panel
const further = MV.setDistance(held, 's1', it(held).moves.list[0].id, 9, N.tools.movedNet).doc;
const followed = it(KM.takeMoves(retrimmed, { studies: { nurbs: JSON.parse(N.doc.toJSON(further)) } }));
ok(followed.moves.list[0].distance === 9 && same(followed.trim, it(retrimmed).trim), 'a new distance alone leaves the panel\'s trim');

section('a list that stopped being true is baked in, not replayed over the newer shape');
study().surface.cvs[0][0][2] = 1;
PR.setVar(part.params, 'h', '2');
ap = PP.applyPartParams(part);
ok(ap.errors.length === 1 && !study().moves && study().surface.cvs[0][0][2] === 1 && study().surface.cvs[1][1][2] === 5, 'the newer shape stays and the user is told');
ok(!(part.params.links || []).some((l) => l.target === key), 'its equation goes with it');

section('the library copies are the same');
for (const f of ['moves.js', 'doc.js', 'tools.js', 'index.js']) ok(fs.readFileSync(path.join(DEV, 'nurbs', f), 'utf8') === fs.readFileSync(path.join(REPO, 'lib/nurbs', f), 'utf8'), 'lib/nurbs/' + f + ' is the app copy');
for (const f of ['panel.js', 'session.js']) ok(fs.readFileSync(path.join(DEV, 'nurbs-ui', f), 'utf8') === fs.readFileSync(path.join(REPO, 'lib/nurbs-ui', f), 'utf8'), 'lib/nurbs-ui/' + f + ' is the app copy');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
