/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-measure-ui.js — parameters measured on the part, on the page (0.16 MW.899). The math is params-measure.js.
 *
 *   createMeasured(ctx) → {
 *     after()               called after a build of the whole part: measures again; writes what moved and builds once more
 *     busy                  true while that runs (built() waits for it)
 *     problems()            [{ name, why: 'unsettled' | 'gone' }] for the Problems list
 *     offers(picks)         what Make parameter can keep of Measure's picks → { list, why }
 *     make(name, offer)     one undo step → { ok } | { ok: false, error }
 *     describe(measure)     what is measured, in words
 *     show(name)            the measured faces / edges / corners in the view (again: put away)
 *     stop(params, name)    a plain typed parameter with its last value (mutates params) → { ok } | { ok: false, error } }
 *   ctx = { THREE, view, part(), regen(), key() → what the person last did, on() → may measure now, commit, rebuild,
 *           changed() (the file has a change), settled() (nothing more to build), problemsSync(), status(msg, keep),
 *           exact() → the exact worker's client or null }
 */
import * as PM from './params-measure.js';
import * as PP from './params-part.js';
import * as PR from './params.js';
import * as ME from './measure.js';
import { paramUses, usesCount } from './params-uses.js';   // 0.16 MW.1191
import { t } from './i18n.js';

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const SHOW = 'measured-show';

export function createMeasured(ctx) {
  const settler = PM.createSettler();
  let busy = 0, seq = 0, trouble = [], said = '', shown = null;

  const exactFn = () => {
    const exact = ctx.exact(), part = ctx.part();
    if (!exact || !ctx.regen()?.exact) return null;
    return (a, b) => exact.call('measureDistance', { a: { part, matrix: IDENT, sub: ME.exactSub(a) }, b: { part, matrix: IDENT, sub: ME.exactSub(b) } }).catch(() => null);
  };

  function setTrouble(list) {
    const sig = JSON.stringify(list);
    if (sig === said) return;
    said = sig; trouble = list; ctx.problemsSync();
    if (list.length) ctx.status(list.map(words).join(' '), true);
  }
  const words = (p) => t(p.why === 'gone' ? 'measured.gone' : 'measured.unsettled', { name: p.name });

  function hide() {
    if (!shown) return false;
    shown = null; ctx.view.setOverlay(SHOW, null); ctx.view.render();
    return true;
  }

  async function after() {
    hide();
    const part = ctx.part();
    if (!PM.measuredVars(part.params).length) { setTrouble([]); return; }
    if (!ctx.on()) return;
    const regen = ctx.regen(), mine = ++seq;
    busy++;
    let again = false;
    try {
      const r = await PM.remeasure(part.params, regen, exactFn());
      if (mine !== seq || ctx.part() !== part || ctx.regen() !== regen) return;   // a newer build measures itself
      const step = settler.step(ctx.key(), r.moved);
      const gone = r.gone.map((name) => ({ name, why: 'gone' }));
      if (step === 'again') {
        PM.write(part.params, r.moved);
        PP.applyPartParams(part);
        ctx.changed();
        again = true;
      }
      setTrouble([...gone, ...(step === 'stuck' ? r.moved.map((m) => ({ name: m.name, why: 'unsettled' })) : [])]);
    } catch (e) {
      console.warn('measuring the parameters failed', e);   // i18n-ignore: a developer's console line
    } finally {
      busy--;
      // after this turn, so that the build that called us has finished its own work
      if (again) ctx.rebuild(); else if (!busy) ctx.settled();
    }
  }

  function make(name, offer) {
    const part = ctx.part();
    const p = part.params || PR.emptyParams();
    const bad = PR.nameProblem(name, { vars: PR.allVars(p) });
    if (bad) return { ok: false, error: bad };
    if (p.vars.length >= PR.LIMITS.vars) return { ok: false, error: t('param.part_holds_parameters_most', { vars: PR.LIMITS.vars }) };
    const measure = PR.cleanMeasure(offer);
    if (!measure) return { ok: false, error: t('measured.why.unnamed') };
    ctx.commit(t('measured.undo.make', { name }), () => {
      const q = ctx.part();
      if (!q.params) q.params = PR.emptyParams();
      q.params.vars.push({ name, expr: String(offer.value), from: { kind: 'measured' }, measure });
      return PP.applyPartParams(q);
    });
    ctx.status(t('measured.made', { name }));
    return { ok: true };
  }

  /** 0.16 MW.1191: the depth of an Extrude or Cut taken from the part: a measured parameter named after the step, and the depth is set to it. */
  function makeLength(f, offer) {
    const part = ctx.part(), p = part.params || PR.emptyParams();
    const root = (f.name || f.id).replace(/[^A-Za-z0-9_]/g, '') + '_length', base = /^[A-Za-z_]/.test(root) ? root : 'L' + root;
    let name = base, n = 1;
    while (PR.nameProblem(name, { vars: PR.allVars(p) }) && n < 100) name = base + '_' + (++n);
    const bad = PR.nameProblem(name, { vars: PR.allVars(p) });
    if (bad) return { ok: false, error: bad };
    if (p.vars.length >= PR.LIMITS.vars) return { ok: false, error: t('param.part_holds_parameters_most', { vars: PR.LIMITS.vars }) };
    const measure = PR.cleanMeasure(offer);
    if (!measure) return { ok: false, error: t('measured.why.unnamed') };
    const key = f.id + '.depth';
    ctx.commit(t('app.undo.length_part'), () => {
      const q = ctx.part();
      if (!q.params) q.params = PR.emptyParams();
      q.params.vars.push({ name, expr: String(offer.value), from: { kind: 'measured' }, measure });
      PR.setLink(q.params, PP.partAdapter, q, key, name);
      return PP.applyPartParams(q);
    });
    ctx.status(t('app.extrude.length_set', { name, value: String(offer.value) }));
    return { ok: true, name };
  }

  /** The measured depth back to the number it shows; its parameter goes when nothing else uses it. */
  function lengthOff(f) {
    const part = ctx.part(), key = f.id + '.depth', link = part.params?.links.find((l) => l.target === key);
    const v = link && PR.varByName(part.params, link.expr.trim());
    if (!v?.measure) return { ok: false, error: t('param.there_no_parameter_called', { name: link?.expr || key }) };
    const name = v.name, value = Number(part.features.find((g) => g.id === f.id)?.depth);
    let removed = false;
    ctx.commit(t('app.undo.length_typed'), () => {
      const q = ctx.part();
      PR.removeLink(q.params, key);
      const u = paramUses(q).get(name);   // params-uses.js: equations, other parameters, configurations, scripts and Build when
      if (!u || usesCount(u) === 0) removed = PR.removeVar(q.params, name).ok;
      PP.tidyParams(q);
      return PP.applyPartParams(q);
    });
    setTrouble(trouble.filter((x) => x.name !== name));
    return { ok: true, value, removed };
  }

  function stop(params, name) {
    const v = PR.varByName(params, name);
    if (!v?.measure) return { ok: false, error: t('param.there_no_parameter_called', { name }) };
    delete v.measure;
    setTrouble(trouble.filter((x) => x.name !== name));
    return { ok: true };
  }

  const refWords = (ref) => t('measured.ref.' + (ref.pt || ref.kind || 'face'));   // i18n-keys: measured.ref.face measured.ref.edge measured.ref.vertex measured.ref.mid measured.ref.center
  const kindWords = (kind) => t('measured.kind.' + kind);   // i18n-keys: measured.kind.distance measured.kind.length measured.kind.diameter measured.kind.radius measured.kind.angle
  const kindOf = (m) => (m.main ? t('measured.kind.main.' + m.main) : kindWords(m.kind));   // MW.1252; i18n-keys: measured.kind.main.nearest measured.kind.main.centre measured.kind.main.farthest
  const describe = (m) => (m.b ? t('measured.what.two', { kind: kindOf(m), a: refWords(m.a), b: refWords(m.b) }) : t('measured.what.one', { kind: kindWords(m.kind), a: refWords(m.a) }));

  function show(name) {
    const was = shown;
    hide();
    if (was === name) return { ok: true };
    const v = ctx.part().params && PR.varByName(ctx.part().params, name), build = ctx.regen();
    const picks = v?.measure && PM.picksOf(build, v.measure);
    if (!picks) return { ok: false, error: t('measured.gone', { name }) };
    const { THREE, view } = ctx, g = new THREE.Group(), color = new THREE.Color('#d9822b');
    const geo = (list) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3));
    for (const pk of picks) {
      const q = ME.geometryOf(build, pk);
      let o;
      if (q.tris.length) o = new THREE.Mesh(geo(q.tris), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      else if (q.segs.length) o = new THREE.LineSegments(geo(q.segs), new THREE.LineBasicMaterial({ color, depthTest: false }));
      else o = new THREE.Points(geo(q.pts), new THREE.PointsMaterial({ color, size: 11, sizeAttenuation: false, depthTest: false }));
      o.renderOrder = 12;
      g.add(o);
    }
    view.setOverlay(SHOW, g); view.render();
    shown = name;
    ctx.status(t('measured.showing', { name, what: describe(v.measure) }));
    return { ok: true };
  }

  return {
    after, make, makeLength, lengthOff, stop, show, hide, describe, kindWords,
    get busy() { return busy > 0; },
    get shown() { return shown; },
    problems: () => trouble.filter((x) => ctx.part().params?.vars.some((v) => v.name === x.name && v.measure)),
    offers: (picks, main) => PM.offers(ctx.regen(), picks, exactFn(), main),
  };
}
