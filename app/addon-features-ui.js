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

export function addonFeaturePanel(f, out, { part, setFeature, field, selectInput, numInput, check, textInput, status }) {
  const reg = AF.lookup(f.addon, f.kind);
  const st = AF.stateOf(part, f);
  const kept = () => {
    const dl = el('dl', { className: 'pc-dl' });
    fillDl(dl, Object.entries(f.inputs).map(([k, v]) => [k, typeof v === 'boolean' ? t(v ? 'addonfeat.yes' : 'addonfeat.no') : String(v)]));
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
    if (d.type === 'select') node = selectInput(d.options, values[d.key], (v) => set({ [d.key]: v }, label));
    else if (d.type === 'text') node = textInput(values[d.key], (v) => set({ [d.key]: v }, label), { max: AF.LIMITS.text });
    else node = numInput(values[d.key], (v) => set({ [d.key]: d.type === 'integer' ? Math.round(v) : v }, label), { min: d.min ?? null, max: d.max ?? null, step: d.type === 'integer' ? 1 : 'any' });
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
