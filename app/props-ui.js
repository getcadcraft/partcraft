/* SPDX-License-Identifier: Apache-2.0 */
/**
 * props-ui.js: partcraft.js's 15 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountProps(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { fileInfoRows, setDescription } from './file-info-ui.js';   // 0.16 MW.1490
import { el, fillDl } from './ui-util.js';
import { t } from './i18n.js';
import { MATERIALS, presetOf } from './bom.js';
import * as OM from './own-materials.js';   // 0.14 own materials
import { openMyMaterials, restoreFolder, cardMark } from './own-materials-ui.js';
import { openBendTest, offerBendTest } from './bend-test-ui.js';   // 0.16 MW.1636
import * as P from './part.js';
import { SWATCHES, matchFaces } from './face-colors.js';   // 0.15 MW.746
import * as PU from './part-units.js';   // 0.14 MW.358
import { wallRuleBlock } from './wallrule-ui.js';   // ORS4.29: the part's Wall rule
import { mountPartProps } from './partprops-ui.js';   // 0.14 MW.146: a person's own properties on the part
import { fitView } from './print-fit.js';   // 0.13 MW.68: the Fit line of the part
import { nameFeatures, refForName } from './brep.js';
import { fileNames } from './step-face-names.js';   // MW.1378
import { faceTicks } from './pmi-out-ui.js';   // MW.1378
import * as V from './vec.js';
import { planeFrame } from './kernel.js';
import * as S from './sketch.js';
import * as FA from './face-actions.js';
import './design-ui.js';
import './sheet-ui.js';
import './gen-ui.js';
import './weld-ui.js';
import './rib-ui.js';
import './bodies-ui.js';
import './surface-ui.js';
import './meshimport.js';
import { mountSketchProps } from './sketch-props-ui.js';
import { mountFeatureProps } from './feature-props-ui.js';
import { mountPatternSkip } from './pattern-skip-ui.js';   // 0.13 MW.5
import { krnAddon, krnNote } from './krn-host.js';   // 0.12 KRN.1 phase 3: the Exact Solids add-on's note on the part
import { chordPref, cleanChord, CHORD_MIN, CHORD_MAX, FACET_GRADES, FACET_CHOICES } from './export-chord.js';   // 0.15 MW.856
import { UP_SETTINGS, upPref } from './mesh-up.js';   // 0.16 MW.1142
import { usdWord } from './usd-up-words.js';   // MW.1695
import { MESH_UNITS, meshUnitPref, GLTF_UNITS, gltfUnitPref } from './export-mesh.js';   // 0.16 MW.1087; MW.1714
import { uw } from './mesh-unit-words.js';
import { readSize } from './typed-size.js';
import { takesNumber, typed } from './decimal-comma.js';   // MW.1746

export function mountProps(ctx) {
  const { hist, editor, tokens, status, exact, exactOff, named, exactWhy, editingFeature, built, commit, describeC, showMarks, startPick, endPick, startSketchOn, sketchFacingView, editSketch, exitSketch, planeLabel, newFeature, setFeature, deleteSelected, moveSelected, rollTo, sketchStateWord, field, numInput, selectInput, check, renderProps, numericEntry, constraintList, renderAll } = ctx;

  /** 0.8 PANEL-COMPACT: label + control pairs (what field() / check() make) as the shared property grid (window.ccPropGrid); any other node, and a
   *  field driven by an equation (its ƒ button needs the label), is kept as DOM in a block under it. The grid's box stands in for the old control: a
   *  change is written to that control and its own change handler runs (the same setFeature / paramsUI code path, the same undo step), and the box
   *  carries the control's data-* (data-param-key: the digit-typing and tree-editing shortcuts find it) so nothing else changes. Without the grid the
   *  old block is returned. */
  function propGridBlock(items, key, category) {
    const flat = items.filter(Boolean);
    if (!window.ccPropGrid) return [el('div', { className: 'pc-props' }, ...flat)];
    const rows = [], bind = new Map(), rest = [];
    const ctl = (x) => x && ((x.tagName === 'INPUT' && (x.type === 'text' || x.type === 'number')) || x.tagName === 'SELECT');
    for (let i = 0; i < flat.length; i++) {
      const a = flat[i], b = flat[i + 1], id = 'r' + rows.length;
      if (a.tagName === 'LABEL' && !a.classList.contains('pc-check') && ctl(b) && !b.classList.contains('is-driven')) {
        const label = a.textContent.trim() || '?';
        if (b.tagName === 'SELECT') rows.push({ id, category, label, type: 'select', value: b.value, readonly: b.disabled, options: [...b.options].map((o) => ({ value: o.value, label: o.textContent, ...(o.disabled ? { disabled: true } : {}), ...(o.title ? { title: o.title } : {}) })) });
        else rows.push({ id, category, label, type: 'text', value: b.value, readonly: b.disabled || b.readOnly });
        bind.set(id, { el: b, orig: b.value, kind: 'value' });
        i++;
      } else if (a.tagName === 'LABEL' && a.classList.contains('pc-check') && a.querySelector('input[type="checkbox"]')) {
        const cb = a.querySelector('input[type="checkbox"]');
        rows.push({ id, category, label: a.textContent.trim() || '?', type: 'checkbox', value: cb.checked, readonly: cb.disabled });
        bind.set(id, { el: cb, orig: cb.checked, kind: 'check' });
      } else if (a.tagName === 'SPAN' && a.classList.contains('k') && b && b.tagName === 'SPAN' && b.classList.contains('v')) {
        rows.push({ id, category, label: a.textContent.trim() || '?', type: 'readonly', value: b.textContent });
        i++;
      } else rest.push(a);
    }
    if (!rows.length) return [el('div', { className: 'pc-props' }, ...flat)];
    const host = el('div', { className: 'pc-grid' });
    const g = ccPropGrid.create(host, { label: t('app.grid.label'), key, rows, onChange: (id, v) => {
      const b = bind.get(id); if (!b) return;
      if (b.kind === 'check') b.el.checked = !!v; else b.el.value = takesNumber(b.el) ? typed(v) : String(v);   // MW.1746: the grid's box stands in for a size box
      b.el.dispatchEvent(new Event('change', { bubbles: true }));
      // refused (out of range, an unknown name): the panel does not rebuild, so the box goes back to what the model holds
      setTimeout(() => { if (host.isConnected && b.kind === 'value') g.setValue(id, b.orig); }, 400);
    } });
    for (const [id, b] of bind) { const n = host.querySelector('[data-pg-row="' + id + '"]'); if (n) for (const k of Object.keys(b.el.dataset)) n.dataset[k] = b.el.dataset[k]; }
    // MW.4: the grid's own box for a number that takes an expression gets the name list, the first time it is focused (the grid redraws its rows on sort and filter)
    const completed = new WeakSet();
    host.addEventListener('focusin', (e) => {
      const inp = e.target;
      if (!ctx.complete || inp.tagName !== 'INPUT' || inp.type !== 'text' || completed.has(inp) || !inp.closest('[data-param-key]')) return;
      completed.add(inp); ctx.complete(inp);
    });
    return [host, ...(rest.length ? [el('div', { className: 'pc-props' }, ...rest)] : [])];
  }

  /** Add-ons' Properties sections for the selection (heading + rows; a field with edit() gets a box whose change calls it). */
  function addonSections() {
    const out = [];
    for (const sct of ctx.addons?.propsSections(ctx.sel, ctx.part) || []) {
      const rows = [];
      for (const fl of sct.fields) {
        if (fl.edit) {
          const inp = el('input', { type: 'text', className: 'pc-input', value: fl.value });
          inp.addEventListener('change', () => { try { fl.edit(inp.value); } catch (e) { status(e && e.message ? e.message : String(e)); } });
          rows.push(...field(fl.label, inp));
        } else rows.push(el('span', { className: 'k' }, fl.label), el('span', { className: 'v' }, fl.value));
      }
      out.push(el('div', { className: 'pc-block', dataset: { addonSection: sct.key } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, sct.label), el('div', { className: 'pc-props' }, ...rows)));
    }
    return out;
  }

  let partPropsUI = null, folderTried = false;
  // 0.16 MW.1636: the Bend test from the command search (typed word BENDTEST), with the part's material picked
  offerBendTest(async () => {
    await restoreFolder();   // the cards of remembered library folders are offered too
    await openBendTest({ ask: (o) => ctx.ask(o), status, partMaterial: ctx.part?.material, onSaved: updatePartCard });
    renderAll();
  });
  /** A card was saved in My materials: a part that carries a card of that name (or the new one) asks before taking the new values. */
  async function updatePartCard(card, wasName, before) {
    const own = ctx.part.material?.card;
    if (!card || !own || !(OM.sameName(own.name, wasName || card.name)) || JSON.stringify(own) === JSON.stringify(card)) { renderAll(); return; }
    // MW.804: the part's card is another one of the same name (another library), still listed as it was: nothing to ask
    const is = JSON.stringify(own), listed = () => [...OM.loadCards(), ...OM.shelf.libs.flatMap((l) => l.cards)].some((c) => JSON.stringify(c) === is);
    if (is !== JSON.stringify(before) && listed()) { renderAll(); return; }
    const key = await ctx.ask({ title: t('mat.own.update_title'), text: t('mat.own.update_q', { name: card.name }), buttons: [['cancel', t('mat.own.update_no'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mat.own.update_yes'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    // 0.16 MW.1273: No is "Keep": the newer card is noted, so the part carries no mark until the card changes again
    hist.push(ctx.part, t('part.material.undo')); ctx.part.material = key === 'ok' ? OM.partMaterial(card, ctx.part.material.lib) : OM.keptMaterial(ctx.part.material, card); ctx.dirty = true;
    renderAll();
  }
  function partProps() {
    partPropsUI ||= mountPartProps({ hist, status, commit, renderAll, field, selectInput, btn: (...a) => ctx.btn(...a), ask: (o) => ctx.ask(o), download: (...a) => ctx.download(...a), get part() { return ctx.part; }, set dirty(v) { ctx.dirty = v; } });
    const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-part-name', value: ctx.part.name, maxLength: 120 });
    name.addEventListener('change', () => { const v = name.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120); if (v) commit(t('app.undo.rename_part'), () => { ctx.part.name = v; }); });
    const cards = OM.loadCards(), own = ctx.part.material?.card, libs = OM.shelf.libs, at = OM.findCard(own, cards);   // MW.777: folder libraries
    if (!folderTried) { folderTried = true; restoreFolder().then((got) => { if (got) renderAll(); }); }
    const matSel = selectInput([['', t('part.material.none')], ...MATERIALS.map((m, i) => [String(i), t('part.material.option', { name: m.name, d: m.density })]),
      ...cards.map((c, i) => ['c' + i, t('part.material.option', { name: c.name, d: c.density / 1000 })]),
      ...(own && !at ? [['own', t('part.material.option', { name: own.name, d: own.density / 1000 })]] : [])],
      own ? (at ? (at.lib === null ? 'c' + at.i : 'f' + libs.findIndex((l) => l.key === at.lib) + ':' + at.i) : 'own') : presetOf(ctx.part.material) >= 0 ? String(presetOf(ctx.part.material)) : '', (v) => {
      if (v === 'own') return;
      const [li, ci] = v.slice(1).split(':').map(Number);
      const m = v === '' ? null : v[0] === 'c' ? OM.partMaterial(cards[li]) : v[0] === 'f' ? OM.partMaterial(libs[li].cards[ci], libs[li].file) : MATERIALS[Number(v)];
      OM.shelf.picked = v[0] === 'f' ? libs[li].key : null;
      hist.push(ctx.part, t('part.material.undo')); if (m) ctx.part.material = m.card ? m : { name: m.name, density: m.density }; else delete ctx.part.material; ctx.dirty = true; renderAll();
    });
    // MW.777: a folder's cards, under their library's name (and the folder's, when more than one is open)
    libs.forEach((l, li) => { if (l.cards.length) matSel.append(el('optgroup', { label: OM.libTitle(l) }, ...l.cards.map((c, ci) => el('option', { value: 'f' + li + ':' + ci }, t('part.material.option', { name: c.name, d: c.density / 1000 }))))); });
    if (at && at.lib !== null) matSel.value = 'f' + libs.findIndex((l) => l.key === at.lib) + ':' + at.i;
    const myBtn = ctx.btn(t('mat.own.open'), () => openMyMaterials({ ask: (o) => ctx.ask(o), download: (...a) => ctx.download(...a), onSaved: updatePartCard }).then(() => renderAll()), 'pc-btn btn-line btn-xs-cc', { dataset: { partMyMaterials: '1' } });
    matSel.dataset.partMaterial = '1';
    matSel.setAttribute('aria-label', t('part.material'));
    // 0.16 MW.1273: the part's own card, checked when the panel is drawn (so on open too)
    const partMark = cardMark(ctx.part.material, 'part', (next) => { hist.push(ctx.part, t('part.material.undo')); ctx.part.material = next; ctx.dirty = true; renderAll(); });
    const res = selectInput([['32', t('app.part.res_coarse')], ['64', t('app.part.res_normal')], ['128', t('app.part.res_fine')], ['256', t('app.part.res_very_fine')]], String(ctx.part.resolution), (v) => commit(t('app.undo.resolution'), () => { ctx.part.resolution = Number(v); }));
    // 0.15 MW.856: beside Curves, the chord tolerance of mesh exports (export-chord.js; kept with the settings, not in the part)
    const chordRows = () => {
      const have = cleanChord(chordPref.own ? chordPref.own() : chordPref.get());
      const inp = ctx.textInput(have === null ? '' : String(have), (v) => {
        const text = String(v).trim().replace(/^(\d+),(\d+)$/, '$1.$2');
        const r = text === '' ? null : readSize(text);
        const next = r && r.ok ? cleanChord(r.value) : null;
        if (text !== '' && next === null) { status(t('app.input.number_from_to', { min: CHORD_MIN, max: CHORD_MAX }), true); inp.value = have === null ? '' : String(have); renderProps(); return; }
        chordPref.set(next);
        inp.value = next === null ? '' : String(next);
        status(next === null ? t('mw856.status.off') : t('mw856.status.on', { tol: next }));
        renderProps();
      }, { max: 24, placeholder: t('mw856.field.ph'), attrs: { 'data-chord-tol': '', inputmode: 'decimal', autocomplete: 'off' } });
      const meshUnit = selectInput(MESH_UNITS.map((u) => [u, t('mw1087.opt.' + u)]), meshUnitPref.get(), (v) => { meshUnitPref.set(v); status(uw('mw1714.unit.set', { unit: t('mw1087.unit.' + meshUnitPref.get()) })); });   // 0.16 MW.1087; MW.1714: every mesh format
      meshUnit.dataset.meshUnit = '';
      const gltfWord = (u) => uw('mw1714.gltf.opt.' + u);
      const gltfUnit = selectInput(GLTF_UNITS.map((u) => [u, gltfWord(u)]), gltfUnitPref.get(), (v) => { gltfUnitPref.set(v); status(uw('mw1714.gltf.set', { what: gltfWord(gltfUnitPref.get()) })); });
      gltfUnit.dataset.gltfUnit = '';
      // 0.16 MW.1142: Facets (a grade of the chord tolerance) and Up axis of the mesh files, beside the two fields above
      const facetWords = (g) => (g ? t('mw1142.facets.opt.' + g, { tol: FACET_GRADES[g] }) : t('mw1142.facets.opt.own'));
      const facets = selectInput(FACET_CHOICES.map((g) => [g, facetWords(g)]), chordPref.facets ? chordPref.facets() : '', (v) => { chordPref.setFacets(v); status(t('mw1142.facets.set', { what: facetWords(chordPref.facets()) })); });
      facets.dataset.meshFacets = '';
      const upWord = (u) => t('mw1142.up.opt.' + u);
      const meshUp = selectInput(UP_SETTINGS.map((u) => [u, upWord(u)]), upPref.get(), (v) => { upPref.set(v); status(t('mw1142.up.set', { what: upWord(upPref.get()) })); });
      meshUp.dataset.meshUp = '';
      return [...field(t('mw856.field'), inp), el('p', { className: 'pc-note span', dataset: { chordNote: '' } }, t('mw856.field.note')), ...field(uw('mw1714.field'), meshUnit), el('p', { className: 'pc-note span' }, uw('mw1714.field.note')), ...field(uw('mw1714.gltf.field'), gltfUnit), el('p', { className: 'pc-note span', dataset: { gltfNote: '' } }, uw('mw1714.gltf.note')), ...field(t('mw1142.facets.field'), facets), el('p', { className: 'pc-note span' }, t('mw1142.facets.note')), ...field(t('mw1142.up.field'), meshUp), el('p', { className: 'pc-note span' }, t('mw1142.up.note') + ' ' + usdWord('mw1695.setting.note')),
        el('div', { className: 'span', dataset: { stepFaceTicks: '' } }, ...faceTicks(el)), el('p', { className: 'pc-note span' }, t('mw1378.note'))];   // MW.1378: STEP export choices
    };
    // 0.14 MW.358: the unit sizes are shown and typed in (no geometry changes: one undo step, no rebuild)
    const setUnits = (c, s, p) => ctx.chooseUnit(c, s, p);   // 0.15 MW.620: one place (partcraft.js), also used by the status bar's unit switch
    const ownU = ctx.part.ownUnit || (ctx.part.sizeUnits?.unit === 'own' ? ctx.part.sizeUnits : null);
    const choice = PU.choiceOf(ctx.part.sizeUnits), step = ctx.part.sizeUnits?.step || 16, places = ctx.part.sizeUnits?.places;
    const unitSel = selectInput([...['mm', 'cm', 'm', 'ft', 'in', 'infrac', 'ftin'].map((k) => [k, t('pc.units.' + k)]), ...(ownU ? [['own', ownU.name]] : []), ['own-new', t('pc.units.own_new')]], choice, (v) => setUnits(v, step, places));
    unitSel.dataset.partUnits = '1';
    const stepSel = selectInput([2, 4, 8, 16, 32, 64].map((n) => [String(n), t('pc.units.step_option', { n })]), String(step), (v) => setUnits(choice, Number(v), places));
    const placesSel = selectInput([['', t('pc.units.places.auto')], ...[0, 1, 2, 3, 4].map((n) => [String(n), t('pc.units.places.n', { n })])], places === undefined ? '' : String(places), (v) => setUnits(choice, step, v === '' ? undefined : Number(v)));
    placesSel.dataset.partUnitPlaces = '1';
    stepSel.dataset.partUnitStep = '1';
    const unitRows = [...field(t('pc.units.label'), unitSel), ...(choice === 'infrac' || choice === 'ftin' ? field(t('pc.units.step'), stepSel) : []), ...field(t('pc.units.places'), placesSel), el('p', { className: 'pc-note span' }, t('pc.units.note'))];
    const fv = fitView(ctx.part);
    const fitRow = fv.has ? field(t('pfit.prop.label'), el('span', { dataset: { partFit: fv.state } }, fv.stale.length ? t('pfit.prop.changed', { state: t('pfit.state.untested'), names: fv.stale.map((x) => x.name).join(', ') }) : fv.place && fv.state !== 'untested' && fv.state !== 'fits' ? t('pfit.prop.place', { state: t('pfit.state.' + fv.state), place: fv.place }) : t('pfit.state.' + fv.state))) : [];
    return [
      ...propGridBlock([...field(t('app.props.name'), name), ...fileInfoRows({ el, field, doc: ctx.part, set: (w) => commit(t('mw1490.undo'), () => setDescription(ctx.part, w)) }), ...(ctx.work?.rows({ el, field, doc: ctx.part }) || []), ...field(t('part.material'), el('span', { className: 'pc-mat-row' }, matSel, myBtn, partMark)), ...field(t('app.part.curves'), res), ...chordRows(), ...unitRows, ...fitRow], 'part', t('app.grid.part')),
      partPropsUI.block(),   // 0.14 MW.146, under the material
      wallRuleBlock({ commit, status, field, part: ctx.part }),   // ORS4.29
      faceColorSummary(),   // 0.15 MW.746
      ctx.attachBlock(),   // 0.15 MW.691
      ctx.newDesignBlock(),   // 0.15 MW.675: the part's settings as the default for new designs
      el('p', { className: 'pc-note', ...(krnAddon() ? { dataset: { krnNote: '' } } : {}) }, krnAddon() && !ctx.useExact ? krnNote(ctx.regen, krnAddon()) : ctx.useExact ? t('app.part.note_exact') : exactOff() ? t('kernel.part.note') : exact.state === 'loading' ? t('app.part.note_mesh_loading') : t('app.part.note_mesh_off')),
      el('p', { className: 'pc-note' }, t('app.part.start_note')),
      ctx.BUI.bodiesBlock(),
    ].filter(Boolean);
  }

  /** 0.15 MW.746: the color of the picked faces: filament swatches, any color, or none. */
  function faceColorBlock(indexes) {
    const faces = ctx.regen?.faces || [], of = matchFaces(ctx.part.faceColors, faces).of;
    const now = indexes.every((i) => of[i] === of[indexes[0]]) ? of[indexes[0]] || '' : '';
    const sw = (hex, name) => el('button', { type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(now === hex), dataset: { faceSwatch: hex },
      style: 'width:1.5rem;height:1.5rem;padding:0;border:1px solid var(--ink, currentColor);background:' + hex + (now === hex ? ';outline:2px solid var(--ink, currentColor);outline-offset:1px' : ''), onclick: () => ctx.colorFaces(indexes, hex) });
    const used = [...new Set((ctx.part.faceColors || []).map((e) => e.color))].filter((c) => !SWATCHES.some(([, hex]) => hex === c));
    const custom = el('input', { type: 'color', id: 'pc-face-color', value: now || '#c62828', dataset: { faceColorCustom: '' } });
    custom.addEventListener('change', () => ctx.colorFaces(indexes, custom.value));
    const none = ctx.btn(t('facecolor.none'), () => ctx.colorFaces(indexes, null), 'pc-btn btn-line btn-xs-cc', { dataset: { faceColorNone: '' } });
    if (!indexes.some((i) => of[i])) none.disabled = true;
    return el('div', { className: 'pc-block', dataset: { faceColor: now } },
      el('p', { className: 'pc-props-sub' }, t('facecolor.h')),
      el('div', { className: 'd-flex flex-wrap gap-1 mb-2' }, ...SWATCHES.map(([key, hex]) => sw(hex, t('facecolor.swatch.' + key))), ...used.map((hex) => sw(hex, hex))),
      el('div', { className: 'd-flex flex-wrap align-items-center gap-2 mb-1' }, el('label', { for: 'pc-face-color' }, t('facecolor.custom')), custom, none),
      el('p', { className: 'pc-note' }, t('facecolor.note')));
  }

  /** The part's colored faces: how many, how many of them are gone, and Remove all. */
  function faceColorSummary() {
    const list = ctx.part.faceColors;
    if (!list?.length) return null;
    const r = ctx.regen, gone = !r ? 0 : !r.mesh ? list.length : r.faces && named() ? matchFaces(list, r.faces).missing : 0;
    return el('div', { className: 'pc-block', dataset: { faceColorSummary: String(list.length), faceColorGone: String(gone) } },
      el('p', { className: 'pc-note' }, t('facecolor.summary', { n: list.length }) + (gone ? ' ' + t('facecolor.gone', { n: gone }) : '')),
      ctx.btn(t('facecolor.remove_all'), () => { commit(t('facecolor.undo_clear'), () => { delete ctx.part.faceColors; }); }, 'pc-btn btn-line btn-xs-cc'));
  }

  function faceProps() {
    const out = [];
    const d = el('dl', { className: 'pc-dl' });
    const owner = ctx.pick.feature ? P.featureById(ctx.part, ctx.pick.feature) : null;
    const fi = ctx.pick.info;
    if (fi) {
      const kind = { plane: () => t('app.face.flat'), cylinder: () => t('app.face.cylinder'), cone: () => t('app.face.cone'), sphere: () => t('app.face.sphere'), torus: () => t('app.face.torus'), spline: () => t('app.face.spline') }[fi.type]?.() || t('app.face.curved');
      const maker = fi.name ? P.featureById(ctx.part, nameFeatures(fi.name)[0]) : null;
      const inFile = ctx.pick.face !== undefined ? fileNames(ctx.part, ctx.regen).get(ctx.pick.face) : '';   // MW.1378
      fillDl(d, [[t('mw1378.in_file'), inFile || ''], [t('app.props.kind'), t('app.props.exact', { kind })], [t('app.props.radius'), fi.r ? PU.measureWords(fi.r, 1, ctx.f3) + ' (⌀' + PU.measureWords(2 * fi.r, 1, ctx.f3).replace(/ [^ ]+$/, '') + ')' : ''], [t('app.props.area'), PU.measureWords(fi.area, 2, ctx.f3)], [t('app.props.made_by'), maker ? maker.name : ''], [t('app.props.face'), fi.name ? faceWords(fi.name) : ''],
        [t('app.props.normal'), fi.type === 'plane' ? fi.n.map((v) => V.fmt(v, 4)).join(', ') : ''], [t('app.props.axis'), fi.axis ? fi.axis.d.map((v) => V.fmt(v, 4)).join(', ') : ''],
        [t('app.props.reference'), fi.type === 'plane' ? (ctx.pick.ref.kind === 'face' ? t('app.face.follows', { name: maker ? maker.name : t('app.face.its_feature') }) : t('app.face.fixed_where_picked')) : '']]);
    } else fillDl(d, [[t('app.props.kind'), ctx.pick.flat ? t('app.face.flat') : t('app.face.curved_faceted')], [t('app.props.made_by'), owner ? owner.name : ''], [t('app.props.normal'), ctx.pick.normal.map((v) => V.fmt(v, 4)).join(', ')],
      [t('app.props.reference'), ctx.pick.flat ? (ctx.pick.ref.kind === 'face' ? t('app.face.follows', { name: owner ? owner.name : t('app.face.its_feature') }) : t('app.face.fixed_where_picked')) : '']]);
    out.push(d);
    {   // MW.1378: the faces a file gave one name are one group
      const all = ctx.pick.face !== undefined ? fileNames(ctx.part, ctx.regen) : null, mine = all?.get(ctx.pick.face);
      const group = mine ? [...all].filter(([, n]) => n === mine).map(([i]) => i) : [];
      if (group.length > 1) out.push(el('p', { className: 'pc-note', dataset: { fileNameGroup: String(group.length) } }, t('mw1378.group', { n: group.length })),
        el('div', { className: 'pc-actions', style: 'margin-bottom:.5rem' }, ctx.btn(t('mw1378.select_group', { n: group.length }), () => ctx.selectFaces(group), 'pc-btn btn-line btn-xs-cc', { dataset: { fileNameSelect: '' } })));
    }
    if (fi && fi.name && ctx.pick.face !== undefined && named()) out.push(faceColorBlock([ctx.pick.face]));   // 0.15 MW.746
    if (fi && fi.name) out.push(el('div', { className: 'pc-actions', style: 'margin-bottom:.5rem' }, ctx.btn(t('app.face.shell_opening'), () => newFeature('shell', {}), 'pc-btn btn-line btn-xs-cc')));
    if (ctx.pick.flat) {
      out.push(el('div', { className: 'pc-actions' },
        ctx.btn(t('app.face.sketch_on'), () => startSketchOn(ctx.pick.ref), 'pc-btn btn-plot btn-xs-cc is-primary'),
        ctx.btn(t('app.face.normal_to'), () => { const fr = V.frameFor(ctx.pick.normal, ctx.pick.point); ctx.view.normalTo(fr); }),
        ctx.btn(t('app.face.export_dxf'), () => ctx.exportDxf()),
        ctx.btn(t('app.face.outline'), () => ctx.exportOutline())));   // MW.231
      // one click from the face to the feature (0.6 PU.3)
      const fb = (key, kind) => { const b = ctx.btn(t(key), () => faceAction(kind)); b.title = t(key + '.title'); b.dataset.faceAction = kind; return b; };
      out.push(el('div', { className: 'pc-actions', style: 'margin-top:.4rem' }, fb('app.face.extrude_from', 'extrude'), fb('app.face.cut_into', 'cut'), fb('app.face.hole_here', 'hole')));
      out.push(ctx.keep.tickRow('hole'));   // 0.15 MW.468
      if (ctx.pick.ref.kind === 'fixed') out.push(el('p', { className: 'pc-note' }, t('app.face.fixed_note')));
    } else out.push(el('div', { className: 'pc-actions' }, ctx.btn(t('app.face.sketch_facing'), () => sketchFacingView(), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { sketchFacing: '' } })));   // MW.1351
    return out;
  }

  /** The picked flat face's one-click features (0.6 PU.3): 'extrude' pulls the face out and 'cut' pushes it in (a sketch on the
   *  face holding its outline, face-actions.js, then an Extrude), 'hole' drills where it was clicked (a sketch with one point,
   *  then a Hole through). The sketch and the feature are one undo step; the feature is selected, so a typed number goes into
   *  its main box. An outline with curves that can't be copied opens the sketch to finish by hand instead. */
  function faceAction(kind) {
    if (ctx.mode !== 'model' || ctx.pick?.kind !== 'face' || !ctx.pick.flat || !ctx.regen?.mesh) return;
    if (kind === 'hole' && ctx.keep?.fromFace()) return;   // 0.15 MW.468: Keep placing: this spot is the first hole
    document.activeElement?.blur();   // the button goes with the panel: no box should inherit its focus, so a typed number reaches the feature
    const ref = ctx.pick.ref, frame = planeFrame(ref, ctx.regen, ctx.part), name = ctx.pick.info?.name;
    if (!frame) { status(t('app.sketch.no_plane')); return; }
    const sk = S.newSketch();
    if (kind === 'hole') FA.pointAt(sk, frame, ctx.pick.point);
    else {
      const r = name && ctx.regen.edges ? FA.faceOutline(sk, frame, ctx.regen.edges, name) : { made: 0, skipped: 0 };
      if (!r.made && !r.skipped) { status(t('app.face.no_outline')); return; }
      if (r.skipped || S.profile(sk).error) {
        const f = commit(t('app.undo.new_sketch'), () => P.addFeature(ctx.part, 'sketch', { plane: ref, sketch: sk }));
        editSketch(f.id);
        status(t('app.face.outline_open', { n: r.skipped || 1 }), true);
        return;
      }
    }
    const depth = kind === 'cut' ? FA.cutDepth(ctx.regen.stats?.bbox, frame.n) : 10;
    let s = null;
    const f = commit(t({ extrude: 'app.undo.face_extrude', cut: 'app.undo.face_cut', hole: 'app.undo.face_hole' }[kind]), () => {
      s = P.addFeature(ctx.part, 'sketch', { plane: ref, sketch: sk });
      return kind === 'hole' ? P.addFeature(ctx.part, 'hole', { sketch: s.id, through: true }) : P.addFeature(ctx.part, 'extrude', { sketch: s.id, op: kind === 'cut' ? 'cut' : 'add', end: 'blind', depth });
    });
    ctx.sel = { kind: 'feature', id: f.id }; ctx.pick = null; ctx.multi = []; ctx.view.setHighlight(null); showMarks();
    renderAll();
    built().then(() => {
      const r = ctx.regen.results.get(f.id);
      status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message })
        : kind === 'hole' ? t('app.face.added_hole', { name: f.name, sketch: s.name }) : t(kind === 'cut' ? 'app.face.added_cut' : 'app.face.added_extrude', { name: f.name, depth: ctx.f3(depth) }), true);
    });
  }

  // ---- MW.1050: Extrude / Revolve straight from the edges picked on the part ----
  /** The records of the picked edges (the Shift-picked set, else the one picked edge) in a build that names its edges. */
  function pickedEdgeRecords() {
    if (ctx.mode !== 'model' || !named() || !ctx.regen?.edges) return [];
    const list = ctx.multi?.length ? ctx.multi : ctx.pick?.kind === 'edge' ? [ctx.pick] : [];
    return list.filter((m) => m.kind === 'edge' && m.edge !== undefined && ctx.regen.edges[m.edge]).map((m) => ctx.regen.edges[m.edge]);
  }
  const edgeSizeOf = () => { const bb = ctx.regen?.stats?.bbox; return bb ? Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) || 100 : 100; };
  /** What the picked edges would make, worked out on a scratch sketch that is never added to the part. → null | { edges, kind: 'solid' | 'open' | 'notflat' | 'line', pl, ref, frame, skipped } */
  function edgeAnalysis() {
    const edges = pickedEdgeRecords();
    if (!edges.length) return null;
    const pl = FA.edgesPlane(edges, { size: edgeSizeOf(), faces: ctx.regen.faces });
    if (pl.why) return { edges, kind: pl.why === 'line' ? 'line' : 'notflat', pl, skipped: 0 };
    const face = pl.face ? ctx.regen.faces.find((f) => f.name === pl.face && f.type === 'plane') : null;
    const ref = face ? refForName(face.name) : { kind: 'fixed', o: pl.frame.o.map((v) => +v.toFixed(9)), n: pl.frame.n.map((v) => +v.toFixed(12)) };
    const frame = planeFrame(ref, ctx.regen, ctx.part);
    if (!frame) return { edges, kind: 'notflat', pl, skipped: 0 };
    const sk = S.newSketch(), r = FA.edgesOutline(sk, frame, edges);
    const closed = !r.skipped && r.made && !S.profile(sk).error;
    const axis = !closed && !r.skipped && edges.length > 1 ? edgeAxisIndex(edges, frame) : -1;   // a closed loop and one straight edge beside it
    return { edges, kind: closed || axis >= 0 ? 'solid' : 'open', axis, pl, ref, frame, skipped: r.skipped };
  }
  /** The straight edge that is the axis of a Revolve: exactly one straight edge whose removal leaves a closed loop (so it is not needed to close it). -1 for none. */
  function edgeAxisIndex(edges, frame) {
    const cand = [];
    edges.forEach((e, i) => {
      if (e.type !== 'line' || edges.length < 2) return;
      const sk = S.newSketch(), r = FA.edgesOutline(sk, frame, edges.filter((_, k) => k !== i));
      if (!r.skipped && r.made && !S.profile(sk).error) cand.push(i);
    });
    return cand.length === 1 ? cand[0] : -1;
  }
  /** The line under the edge buttons: what the picked edges will make. */
  function edgeBlock() {
    const A = edgeAnalysis();
    if (!A) return null;
    const n = A.edges.length;
    const says = el('p', { className: 'pc-note', dataset: { edgeSays: A.kind } }, t({ solid: A.axis >= 0 ? 'app.edge.says.axis' : 'app.edge.says.solid', open: 'app.edge.says.open', notflat: 'app.edge.says.notflat', line: 'app.edge.says.line' }[A.kind], { n }));
    const eb = (key, kind) => { const b = ctx.btn(t(key), () => edgeAction(kind)); b.title = t(key + '.title'); b.dataset.edgeAction = kind; return b; };
    return el('div', { className: 'pc-block', dataset: { edgeActions: String(n) } }, says,
      el('div', { className: 'pc-actions' }, eb('app.edge.extrude_from', 'extrude'), eb('app.edge.revolve_from', 'revolve'), removeEdgeBtn()));
  }
  /** 0.16 MW.1393: Remove edge on the picked edges (a seam goes, a corner is refused in words). */
  function removeEdgeBtn() {
    const b = ctx.btn(t('removeedge.menu'), () => ctx.removeEdge());
    b.title = t('removeedge.title'); b.dataset.removeEdge = '';
    return b;
  }
  /** Extrude from these edges / Revolve from these edges. A flat closed loop: a sketch (on the face they share, else a fixed plane) holding the edges that follow the part,
   *  then the feature, one undo step. Otherwise a surface in Surfaces (its own undo list). */
  function edgeAction(kind) {
    const A = edgeAnalysis();
    if (!A) return;
    document.activeElement?.blur();
    if (A.kind === 'solid' || (A.kind === 'open' && A.skipped)) {
      let axis = A.axis >= 0 ? A.axis : -1;
      if (kind === 'revolve' && axis < 0 && A.kind === 'solid') axis = edgeAxisIndex(A.edges, A.frame);
      const sk = S.newSketch();
      const body = axis < 0 ? A.edges : A.edges.filter((_, i) => i !== axis);
      const r = FA.edgesOutline(sk, A.frame, body);
      if (axis >= 0 && kind === 'revolve') FA.edgesOutline(sk, A.frame, [A.edges[axis]], { construction: true });
      const fixedNote = A.ref.kind === 'fixed' ? ' ' + t('app.edge.fixed_note') : '';
      if (A.skipped || r.skipped || S.profile(sk).error) {
        const f = commit(t('app.undo.new_sketch'), () => P.addFeature(ctx.part, 'sketch', { plane: A.ref, sketch: sk }));
        editSketch(f.id);
        status(t('app.edge.outline_open', { n: r.skipped || A.skipped || 1 }) + fixedNote, true);
        return;
      }
      let s = null;
      const f = commit(t(kind === 'revolve' ? 'app.undo.edge_revolve' : 'app.undo.edge_extrude'), () => {
        s = P.addFeature(ctx.part, 'sketch', { plane: A.ref, sketch: sk });
        return kind === 'revolve' ? P.addFeature(ctx.part, 'revolve', { sketch: s.id, op: 'add', angle: 360 }) : P.addFeature(ctx.part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 10 });
      });
      ctx.sel = { kind: 'feature', id: f.id }; ctx.pick = null; ctx.multi = []; ctx.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const res = ctx.regen.results.get(f.id);
        if (kind === 'revolve' && axis < 0) { status(t('app.edge.axis_needed', { name: f.name, sketch: s.name }) + fixedNote, true); return; }
        status((res?.status === 'error' ? t('app.feature.error', { name: f.name, error: res.message })
          : kind === 'revolve' ? t('app.edge.added_revolve', { name: f.name, sketch: s.name }) : t('app.edge.added_extrude', { name: f.name, depth: ctx.f3(10) })) + fixedNote, true);
      });
      return;
    }
    // a surface: the edges go to Surfaces as one curve, then a surface stands on it
    const mean = FA.faceNormalMean(A.edges, ctx.regen.faces);
    let dir = A.kind === 'open' ? A.frame.n : mean;
    if (A.pl?.frame && A.kind === 'open') dir = A.pl.frame.n;
    if (!dir) dir = [0, 1, 0];
    const picks = ctx.multi?.length ? ctx.multi : [ctx.pick];
    const res = ctx.surfaceFromEdges({ refs: picks.map((m) => m.ref), kind, dir: dir.map((v) => v * 10), label: t(kind === 'revolve' ? 'app.undo.edge_revolve_surface' : 'app.undo.edge_extrude_surface') });
    if (!res || !res.ok) { status(res?.error ? t(res.error.key, res.error.vars || {}) : t('app.edge.surface_failed'), true); return; }
    status(t('app.edge.surface_made', { n: A.edges.length }), true);
  }

  const { sketchDimsBlock, sketchProps } = mountSketchProps({
    numInput, selectInput, status, renderProps, commit, built, editingFeature, describeC, tokens, editor, constraintList, numericEntry, exitSketch, entityName, check, ctx,   // MW.1251: check
  });

  const GRID_FEATURES = new Set(['extrude', 'revolve', 'hole', 'fillet', 'chamfer', 'shell']);
  const patternSkip = mountPatternSkip({ setFeature, field, check, textInput: ctx.textInput, status, btn: (...a) => ctx.btn(...a), renderProps, getRegen: () => ctx.regen, getSel: () => ctx.sel, getPart: () => ctx.part });
  const { featureProps, faceWords, refList, renameStep } = mountFeatureProps({
    setFeature, field, planeLabel, sketchStateWord, editSketch, selectInput, numInput, check, rollTo, moveSelected, deleteSelected, named, endPick, startPick, exactWhy, propGridBlock, sketchDimsBlock, GRID_FEATURES, ctx,
    textInput: ctx.textInput, status, patternSkip,   // 0.12 ORS4.18: an add-on feature's panel; 0.13 MW.5: the pattern's skip rows
  });







  function entityName(sk, id) {
    if (id === S.ORIGIN) return t('app.entity.origin');
    const e = S.byId(sk, id);
    if (!e) return id;
    const kind = e.type === 'point' ? t('app.entity.point') : e.type === 'line' ? (e.construction ? t('app.entity.centerline') : t('app.entity.line')) : e.type === 'circle' ? t('app.entity.circle') : e.type === 'arc' ? t('app.entity.arc') : e.type === 'spline' ? t('app.entity.spline') : e.type === 'ellipse' ? (e.s ? t('app.entity.ellipse_arc') : t('app.entity.ellipse')) : e.type === 'conic' ? t('app.entity.conic') : e.type;   // ORS4.20
    return t('app.entity.named', { kind, id });
  }

  return { sketchDimsBlock, edgeBlock, addonSections, partProps, faceProps, faceColorBlock, featureProps, faceWords, refList, renameStep, sketchProps, entityName, patternSkip };
}
