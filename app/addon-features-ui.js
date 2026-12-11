/* SPDX-License-Identifier: Apache-2.0 */
/**
 * addon-features-ui.js — the Properties panel of an add-on's history feature (0.12 ORS4.18): fields made from the type's declared
 * inputs, the sketch it reads, and the add-on's own panel under them. When the add-on is not there (or is older than the feature)
 * the settings are shown as kept, read-only. The history buttons (suppress, roll back, move, delete) are the app's, as for any
 * feature (feature-props-ui.js).
 */
import { el, fillDl } from './ui-util.js';
import * as P from './part.js';
import * as AF from './addon-features.js';
import { t } from './i18n.js';

const refText = (v) => (Array.isArray(v) ? v.map((r) => r.name).join(', ') || t('addonfeat.ref_none') : null);
let activePick = null;   // { id, key, stop }: the one reference input being picked in the view (0.13 MW.13)

export function addonFeaturePanel(f, out, { part, setFeature, field, selectInput, numInput, check, textInput, status }) {
  const reg = AF.lookup(f.addon, f.kind);
  const st = AF.stateOf(part, f);
  const kept = () => {
    const dl = el('dl', { className: 'pc-dl' });
    fillDl(dl, Object.entries(f.inputs).map(([k, v]) => [k, typeof v === 'boolean' ? t(v ? 'addonfeat.yes' : 'addonfeat.no') : refText(v) ?? String(v)]));
    return dl;
  };
  const sketchName = typeof f.sketch === 'string' ? P.featureById(part, f.sketch)?.name || t('app.props.gone') : null;
  if (st) {
    // a built shape's warning is already on top of the panel (the rebuild's); a feature with nothing built says it here
    out.push(el('div', { className: 'pc-block', dataset: { addonMissing: st.state } },
      el('p', { className: 'pc-note' }, t('addonfeat.kept_note', { addon: f.addonName, id: f.addon, version: f.by, feature: f.label })),
      sketchName ? el('p', { className: 'pc-note' }, t('addonfeat.reads_sketch', { name: sketchName })) : null,
      kept()));
    return;
  }
  const def = reg.def;
  const values = AF.effective(def, f.inputs);
  const set = (changes, label) => {
    try { AF.checkValues(def, changes); } catch (err) { status(String(err.message)); return false; }
    setFeature(f.id, label || f.name, (g) => { g.inputs = { ...g.inputs, ...changes }; });
    return true;
  };
  const grid = [el('span', { className: 'k' }, t('addonfeat.from')), el('span', { className: 'v', dataset: { addonFrom: f.addon } }, reg.addonName)];
  if (def.sketch || typeof f.sketch === 'string') {
    const i = P.indexOf(part, f.id);
    const opts = part.features.slice(0, i).filter((g) => g.type === 'sketch').map((g) => [g.id, g.name]);
    const sel = selectInput(opts, f.sketch || '', (v) => setFeature(f.id, t('addonfeat.sketch'), (g) => { g.sketch = v; }));
    sel.dataset.addonSketch = '1';
    grid.push(...field(t('addonfeat.sketch'), sel));
  }
  for (const d of def.inputs) {
    if (d.hidden) continue;
    const label = d.label;
    let node;
    if (d.type === 'boolean') {
      const c = check(label, values[d.key], (v) => set({ [d.key]: v }, label));
      (c.querySelector?.('input') || c).dataset.addonInput = d.key;
      grid.push(c);
      continue;
    }
    if (d.type === 'face' || d.type === 'edge' || d.type === 'vertex') {
      grid.push(...field(label, refInput(f, d, values[d.key], set, status)));
      continue;
    }
    if (d.type === 'select') node = selectInput(d.options, values[d.key], (v) => set({ [d.key]: v }, label));
    else if (d.type === 'text') node = textInput(values[d.key], (v) => set({ [d.key]: v }, label), { max: AF.LIMITS.text });
    else node = numInput(values[d.key], (v) => set({ [d.key]: d.type === 'integer' ? Math.round(v) : v }, label), { min: d.min ?? null, max: d.max ?? null, step: d.type === 'integer' ? 1 : 'any', kind: d.type === 'integer' ? 'count' : 'number' });   // 0.14 MW.164: no unit is declared, so none is converted
    node.dataset.addonInput = d.key;
    grid.push(...field(label, node));
  }
  out.push(el('div', { className: 'pc-props' }, ...grid));
  if (def.panel) {
    const box = el('div', { className: 'pc-block', dataset: { addonPanel: f.addon } });
    try {
      def.panel(box, Object.freeze({
        values: Object.freeze({ ...values }),
        set: (key, value, label) => set({ [key]: value }, label),
        setAll: (changes, label) => set(changes, label),
        sketch: typeof f.sketch === 'string' && P.featureById(part, f.sketch) ? AF.sketchView(P.featureById(part, f.sketch).sketch, part.resolution) : null,
      }));
    } catch (err) {
      console.warn('add-on feature panel failed:', err);   // i18n-ignore: a developer's console line
      box.replaceChildren(el('p', { className: 'pc-note' }, t('addonfeat.panel_failed', { addon: reg.addonName })));
    }
    out.push(box);
  }
}

/** An input of type face, edge or vertex (API 1.5): the picked references with a remove button each, "Pick in the view" and Clear. */
function refInput(f, d, list, set, status) {
  const box = el('div', { className: 'pc-refs', dataset: { addonInput: d.key, addonRefs: d.type } });
  const live = activePick && activePick.id === f.id && activePick.key === d.key;
  if (!list.length) box.append(el('span', { className: 'pc-note' }, t('addonfeat.ref_none')));
  list.forEach((r, i) => {
    const gone = AF.resolveNow(d.type, r, f.id, d.key) === null;
    box.append(el('div', { className: 'pc-ref', dataset: { addonRef: r.name, ...(gone ? { gone: '1' } : {}) } },
      el('span', {}, r.name + (gone ? ' (' + t('addonfeat.ref_gone') + ')' : '')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: t('addonfeat.ref_remove', { name: r.name }), 'aria-label': t('addonfeat.ref_remove', { name: r.name }), onclick: () => set({ [d.key]: list.filter((_, j) => j !== i) }, d.label) }, '\u00d7')));
  });
  const pick = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { addonPick: d.key }, onclick: () => {
    if (activePick) { const a = activePick; activePick = null; a.stop(); if (a.id === f.id && a.key === d.key) { pick.textContent = t('addonfeat.ref_pick'); return; } }
    const api = typeof window !== 'undefined' ? window.ccAddons : null;
    if (!api || !api.startPick) return;
    let now = list;
    const stop = api.startPick(d.type, ({ ref }) => {
      if (now.some((r) => r.name === ref.name && r.at.every((v, k) => Math.abs(v - ref.at[k]) < 1e-6))) return;
      if (now.length >= d.max) { if (d.max === 1) now = []; else { status(t('addonfeat.ref_full', { n: d.max })); return; } }
      now = [...now, ref];
      set({ [d.key]: now }, d.label);
    });
    activePick = { id: f.id, key: d.key, stop };
    pick.textContent = t('addonfeat.ref_stop');
    status(t('addonfeat.ref_hint_' + d.type));
  } }, live ? t('addonfeat.ref_stop') : t('addonfeat.ref_pick'));
  box.append(el('div', { className: 'pc-row' }, pick, list.length ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { addonClear: d.key }, onclick: () => set({ [d.key]: [] }, d.label) }, t('addonfeat.ref_clear')) : null));
  return box;
}
