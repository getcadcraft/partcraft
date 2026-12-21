/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-materials-ui.js — the Setup tab's cutting materials of the person's own (0.16 MW.1038): the Material list with the person's
 * materials after the six ready ones, and the "Your cutting materials" block (New, Copy, Edit, Delete, Save to file, Read file).
 * Helpers of the Manufacture panel come in as `H` ({ edit, pickFile, baseName }) so this file stays apart from that big one.
 */
import { t } from './i18n.js';
import { MATERIALS } from './cam-tools.js';
import {
  CUTMAT_LIMITS, readMaterial, newMaterial, exportMaterials, readMaterials, savedMaterials, saveMaterial, saveMaterials, removeMaterial,
  mergeMaterials, sameMaterial,
} from './cam-materials.js';

const S = { draft: null, old: '', pick: '', from: 'aluminum' };
const clone = (o) => JSON.parse(JSON.stringify(o));

/** The Material field of the Setup tab: [field nodes]. `set(label, fn)` edits the setup in one undo step. */
export function materialPick(host, s, K, set, H) {
  const { el } = host;
  const mine = savedMaterials(), own = s.materialOwn || null;
  const hit = own ? mine.find((m) => sameMaterial(m, own)) : null;
  const opts = Object.entries(MATERIALS).map(([k, v]) => [k, v.label]);
  if (mine.length || own) opts.push(['-', t('mfg.cutmat.divider')]);
  if (own && !hit) opts.push(['p', t('mfg.cutmat.in_part', { name: own.name })]);
  mine.forEach((m, i) => opts.push(['u:' + i, m.name]));
  const cur = own ? (hit ? 'u:' + mine.indexOf(hit) : 'p') : s.material;
  const sel = K.sel(opts, cur, (v) => {
    if (v === 'p' || v === '-') { host.renderPanel(); return; }
    if (v[0] === 'u' && v[1] === ':') {
      const m = mine[Number(v.slice(2))];
      if (m) set(t('mfg.cutmat.pick'), (x) => { x.materialOwn = clone(m); x.material = m.base; });
    } else set(t('mfg.setup.material'), (x) => { x.material = v; delete x.materialOwn; });
    host.renderPanel();
  });
  sel.dataset.mmaterial = '1';
  const dv = [...sel.options].find((o) => o.value === '-'); if (dv) dv.disabled = true;
  const out = [...K.field(t('mfg.setup.material'), sel)];
  if (own && !hit) {
    out.push(el('div', { className: 'pc-actions span' }, K.btn(t('mfg.cutmat.keep'), () => {
      if (saveMaterial(own)) { host.status(t('mfg.cutmat.kept', { name: own.name })); S.pick = own.name; host.renderPanel(); } else host.status(t('mfg.lib.no_storage'), true);
    }, 'pc-btn btn-line btn-xs-cc', { dataset: { mmatkeep: '1' } })));
  }
  if (own) out.push(el('p', { className: 'pc-note span', dataset: { mmatown: own.name } }, t('mfg.cutmat.in_use', { name: own.name, base: MATERIALS[own.base].label })));
  return out;
}

/** The "Your cutting materials" block and the editor of the one being made. */
export function renderMaterials(host, box, st, K, H) {
  const { el } = host;
  const mine = savedMaterials();
  if (!mine.some((m) => m.name === S.pick)) S.pick = mine.length ? mine[0].name : '';
  const open = (rec, old) => { S.draft = clone(rec); S.old = old; host.renderPanel(); };
  const cur = () => mine.find((m) => m.name === S.pick);
  const list = K.sel(mine.length ? mine.map((m) => [m.name, m.name]) : [['', t('mfg.cutmat.empty')]], S.pick, (v) => { S.pick = v; });
  list.dataset.mmatlist = '1';
  const baseSel = K.sel(Object.entries(MATERIALS).map(([k, v]) => [k, v.label]), S.from, (v) => { S.from = v; });
  baseSel.dataset.mmatfrom = '1';
  const free = (name) => newMaterial(S.from, '', mine.map((m) => m.name));
  box.append(el('div', { className: 'pc-block', dataset: { mmaterials: '1' } },
    el('p', { className: 'pc-props-sub' }, t('mfg.cutmat.title')), el('p', { className: 'pc-note' }, t('mfg.cutmat.note')),
    el('div', { className: 'pc-props' }, ...K.field(t('mfg.cutmat.mine'), list), ...K.field(t('mfg.cutmat.new_from'), baseSel)),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.cutmat.new'), () => open(free(), ''), 'pc-btn btn-line btn-xs-cc', { dataset: { mmatnew: '1' } }),
      K.btn(t('mfg.cutmat.copy'), () => { const m = cur(); if (m) open({ ...m, name: newMaterial(m.base, t('mfg.cutmat.copy_name', { name: m.name }), mine.map((x) => x.name)).name }, ''); }, 'pc-btn btn-line btn-xs-cc', { disabled: !mine.length, dataset: { mmatcopy: '1' } }),
      K.btn(t('mfg.cutmat.edit'), () => { const m = cur(); if (m) open(m, m.name); }, 'pc-btn btn-line btn-xs-cc', { disabled: !mine.length, dataset: { mmatedit: '1' } }),
      K.btn(t('mfg.cutmat.delete'), async () => {
        const name = S.pick;
        if (!name) return;
        if (!(await host.confirm(t('mfg.cutmat.delete'), t('mfg.cutmat.delete_text', { name }), t('app.btn.delete')))) return;
        if (removeMaterial(name)) { host.status(t('mfg.cutmat.deleted', { name })); host.renderPanel(); }
      }, 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: !mine.length, dataset: { mmatdelete: '1' } })),
    el('div', { className: 'pc-actions' },
      K.btn(t('mfg.cutmat.export'), () => host.downloadBlob(H.baseName(host) + '-cutting-materials.json', new Blob([exportMaterials(mine, H.baseName(host))], { type: 'application/json' }), 'application/json'), 'pc-btn btn-line btn-xs-cc', { disabled: !mine.length, dataset: { mmatexport: '1' } }),
      K.btn(t('mfg.cutmat.import'), () => H.pickFile(host, '.json,application/json', async (f) => {
        try { await readFromText(host, await f.text()); } catch (e) { host.status(e.message, true); }
      }), 'pc-btn btn-line btn-xs-cc', { dataset: { mmatimport: '1' } }))));
  const d = S.draft;
  if (!d) return;
  const g = el('div', { className: 'pc-props', dataset: { mmatdraft: '1' } }, el('p', { className: 'pc-props-sub' }, t('mfg.cutmat.editor')));
  const nm = el('input', { type: 'text', className: 'pc-input', id: 'pc-mmatname', value: d.name, maxLength: 60 }); nm.addEventListener('change', () => { d.name = nm.value; }); nm.dataset.mmatname = '1';
  g.append(...K.field(t('mfg.cutmat.name'), nm), ...K.field(t('mfg.cutmat.base'), K.sel(Object.entries(MATERIALS).map(([k, v]) => [k, v.label]), d.base, (v) => { d.base = v; })));
  const f = (key, label, q) => { const [min, max] = CUTMAT_LIMITS[key]; const e = K.num(d[key], (v) => { d[key] = v; }, { min, max, q }); e.dataset.mmatf = key; g.append(...K.field(label, e)); };
  f('vc', t('mfg.cutmat.vc'), 'speed'); f('fzk', t('mfg.cutmat.fzk'), null); f('fzMin', t('mfg.cutmat.fz_min'), 'feed'); f('fzMax', t('mfg.cutmat.fz_max'), 'feed'); f('drillVc', t('mfg.cutmat.drill_vc'), null); f('frk', t('mfg.cutmat.frk'), null);
  const note = el('input', { type: 'text', className: 'pc-input', id: 'pc-mmatnote', value: d.note || '', maxLength: 200 }); note.addEventListener('change', () => { d.note = note.value; }); note.dataset.mmatnote = '1';
  g.append(...K.field(t('mfg.cutmat.note_field'), note),
    el('p', { className: 'pc-note span' }, t('mfg.cutmat.unchecked')),
    el('div', { className: 'pc-actions span' },
      K.btn(t('mfg.cutmat.save'), async () => {
        nm.dispatchEvent(new Event('change')); note.dispatchEvent(new Event('change'));
        const rec = readMaterial(d);
        if (!rec) { host.status(t('mfg.cutmat.err.bad'), true); return; }
        const clash = mine.some((m) => m.name === rec.name && m.name !== S.old);
        if (clash && !(await host.confirm(t('mfg.cutmat.replace_title'), t('mfg.cutmat.replace_text', { name: rec.name }), t('mfg.cutmat.replace')))) return;
        const old = S.old, used = st.setup.materialOwn && st.setup.materialOwn.name === (old || rec.name) ? st.setup.materialOwn : null;
        if (!saveMaterial(rec, old)) { host.status(t('mfg.lib.no_storage'), true); return; }
        S.pick = rec.name; S.draft = null;
        host.status(t('mfg.cutmat.saved', { name: rec.name }));
        if (used && !sameMaterial(used, rec) && await host.confirm(t('mfg.cutmat.use_title'), t('mfg.cutmat.use_text', { name: rec.name }), t('mfg.cutmat.use_yes'))) {
          H.edit(host, t('mfg.cutmat.use_title'), (x) => { x.setup.materialOwn = clone(rec); x.setup.material = rec.base; });
        }
        host.renderPanel();
      }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { mmatsave: '1' } }),
      K.btn(t('mfg.cutmat.cancel'), () => { S.draft = null; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mmatcancel: '1' } })));
  box.append(el('div', { className: 'pc-block' }, g));
}

/** A file's text → merged into the list; a clash with a name already there asks first. Words for everything; never throws. */
export async function readFromText(host, text) {
  let r;
  try { r = readMaterials(text); } catch (e) { host.status(e.message, true); return; }
  const have = savedMaterials(), clash = r.list.filter((m) => have.some((x) => x.name === m.name && !sameMaterial(x, m)));
  let incoming = r.list;
  if (clash.length && !(await host.confirm(t('mfg.cutmat.replace_title'), t('mfg.cutmat.replace_many', { n: clash.length, names: clash.map((m) => m.name).slice(0, 5).join(', ') }), t('mfg.cutmat.replace')))) {
    incoming = r.list.filter((m) => !clash.includes(m));
  }
  const s = saveMaterials(incoming);
  const extra = (r.skipped ? ' ' + t('mfg.cutmat.skipped', { n: r.skipped }) : '') + (r.cut ? ' ' + t('mfg.cutmat.cut', { n: 200 }) : '');
  host.status((s.ok ? t('mfg.cutmat.loaded', { added: s.added, replaced: s.replaced }) : t('mfg.lib.no_storage')) + extra, !s.ok || !!r.skipped || r.cut);
  host.renderPanel();
}
