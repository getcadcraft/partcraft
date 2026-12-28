/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-objects-ui.js — 0.16 MW.1302: the "Print objects" list of the 3MF window: which bodies go into the file as one object, why, and
 * the changes by hand. The grouping itself is print-objects.js.
 *
 *   printObjectsSection({ el, t, objects, design }) → null (fewer than two bodies) | { node, entries(objects), keep() }
 *       objects  the objects the 3MF would hold, each with its body id; design { get() → the part's kept choice, set(choice | null) }
 *       entries  the list to write (groups as { name, parts }); keep() writes a choice changed here to the part, once, when the window closes
 */
import { autoGroups, applyChoice, cleanPrintObjects, groupEntries, oneEntry } from './print-objects.js';

const BTN = 'pc-btn btn-line btn-xs-cc';

export function printObjectsSection({ el, t, objects, design, name = 'part' }) {
  const able = objects.filter((o) => o.id !== undefined && o.indices?.length);
  if (able.length < 2) return null;
  const ids = able.map((o) => String(o.id)), found = autoGroups(objects);
  const foundHost = new Map(found.flatMap((g) => g.parts.map((id) => [id, g.host])));
  const had = cleanPrintObjects(design.get());
  const st = { mode: had?.off ? 'each' : had?.one ? 'one' : 'setup', alone: new Set(had?.alone || []), into: { ...(had?.into || {}) } };
  let touched = false;
  const choice = () => cleanPrintObjects({ off: st.mode === 'each', one: st.mode === 'one', alone: [...st.alone].filter((id) => ids.includes(id)), into: Object.fromEntries(Object.entries(st.into).filter(([k, v]) => ids.includes(k) && ids.includes(v))) });
  const entries = (list) => (st.mode === 'each' ? list : st.mode === 'one' ? oneEntry(list, name) : groupEntries(list, applyChoice(found, choice(), ids)));
  const nameOf = (id) => able.find((o) => String(o.id) === id)?.name || id;

  const listBox = el('div', { dataset: { printObjectList: '' } });
  const modeRow = (mode) => {
    const radio = el('input', { type: 'radio', name: 'pc-print-objects', value: mode, checked: st.mode === mode, dataset: { printMode: mode }, onchange: () => { if (radio.checked) { st.mode = mode; touched = true; draw(); } } });
    return el('label', { className: 'pc-check' }, radio, t('mw1761.mode.' + mode));
  };
  const alone = (id) => {
    delete st.into[id];
    if (foundHost.has(id)) st.alone.add(id);
    touched = true; draw();
  };
  const putInto = (id, host) => {
    st.alone.delete(id);
    if (foundHost.get(id) === host) delete st.into[id]; else st.into[id] = host;
    touched = true; draw();
  };
  function draw() {
    const groups = st.mode === 'setup' ? applyChoice(found, choice(), ids) : [], shown = entries(able);
    if (st.mode === 'one') { listBox.replaceChildren(el('p', { dataset: { printObjectOne: String(able.length) } }, t('mw1761.one_line', { name, n: able.length }))); return; }
    const rows = shown.map((e) => {
      const id = String(e.id), g = groups.find((x) => x.host === id);
      const li = el('li', { dataset: { printObject: id, printParts: String(e.parts?.length || 1) } });
      li.append(el('span', { dataset: { printObjectName: '' } }, e.parts ? t('mw1302.object', { name: e.name, n: e.parts.length, parts: e.parts.map((p) => p.name).join(', ') }) : e.name));
      if (e.parts) {
        li.append(el('ul', {}, ...e.parts.slice(1).map((p) => {
          const pid = String(p.id);
          return el('li', { dataset: { printPart: pid } },
            el('span', { dataset: { printWhy: g.why[pid] } }, t('mw1302.why.' + g.why[pid], { part: p.name, host: nameOf(id) })), ' ',
            el('button', { type: 'button', className: BTN, 'aria-label': t('mw1302.alone_for', { name: p.name }), dataset: { printAlone: pid }, onclick: () => alone(pid) }, t('mw1302.alone')));
        })));
      } else if (st.mode === 'setup') {
        const sel = el('select', { className: 'pc-select', 'aria-label': t('mw1302.into_for', { name: e.name }), dataset: { printInto: id }, onchange: () => { if (sel.value) putInto(id, sel.value); } },
          el('option', { value: '' }, t('mw1302.into')), ...shown.filter((x) => x !== e).map((x) => el('option', { value: String(x.id) }, x.name)));
        li.append(' ', sel);
      }
      return li;
    });
    listBox.replaceChildren(el('ul', {}, ...rows));
  }
  draw();
  return {
    node: el('div', { dataset: { printObjects: '' } },
      el('h3', { className: 'mc-prep-h' }, t('mw1302.title')),
      el('div', { role: 'radiogroup', 'aria-label': t('mw1302.title'), dataset: { printModes: '' } }, modeRow('setup'), modeRow('each'), modeRow('one')),
      listBox,
      el('p', { className: 'mc-note' }, t('mw1302.note'))),
    entries,
    keep() {
      if (!touched) return;
      touched = false;
      const next = choice();
      if (JSON.stringify(next) !== JSON.stringify(had)) design.set(next);
    },
  };
}
