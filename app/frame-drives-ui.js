/* SPDX-License-Identifier: Apache-2.0 */
/**
 * frame-drives-ui.js — 0.16 MW.1174: the Drives block of a slotted-profile frame's panel (weld-ui.js) and its Add dialog.
 * A UI module (text through el()); the geometry is frame-drives.js. `host` adds to weld-ui's: ask (the app's dialog),
 * addStep(type, props, label), editStep(id), removeStep(id).
 */
import { driveStep } from './slot-frame.js';
import {
  BELT_START, GEAR_START, faceList, driveReach, wholeCentre, longestCentre, driveSpot, newBeltDrive, newGearPair, driveProblem,
} from './frame-drives.js';
import { driveFacts } from './pulley.js';
import { builtCount } from './part.js';
import { t } from './i18n.js';

export function installFrameDrivesUI(host) {
  const { el, btn, fmt } = host;

  const faceName = (c) => t('weld.drive.face.' + c.look) + (c.outer ? ' ' + t('weld.drive.face.outer') : c.inner ? ' ' + t('weld.drive.face.inner') : '');
  const what = (s) => (s.type === 'gear' ? (s.pair ? 'gears' : 'gear') : s.drive === true && s.groove === 'teeth' ? 'belt' : 'pulley');
  const warnText = (list) => list.map((w) => t('weld.drive.warn.' + w)).join(' ');

  /** The member (0-based) a drive step stands on, or -1. */
  function memberOf(info, step) {
    const entity = String(step.plane.entity).replace(/~$/, '');
    return (info?.drive?.faces || []).findIndex((l) => l.some((c) => c.entity === entity));
  }

  function listRows(f, info, grid) {
    const part = host.part, built = builtCount(part);
    const steps = part.features.filter((s) => driveStep(s, f.id));
    if (!steps.length) { grid.push(el('p', { className: 'pc-note', dataset: { driveNone: '' } }, t('weld.drive.none'))); return; }
    for (const s of steps) {
      const r = host.regen?.results.get(s.id), i = memberOf(info, s);
      const state = s.suppressed ? 'suppressed' : part.features.indexOf(s) >= built || r?.status === 'rolled' ? 'rolled' : r && r.status !== 'ok' ? 'failed' : '';
      const text = i < 0 ? t('weld.drive.row_lost', { what: t('weld.drive.kind.' + what(s)), name: s.name })
        : t('weld.drive.row', { what: t('weld.drive.kind.' + what(s)), name: s.name, n: i + 1, d: fmt(s.at[0]) });
      grid.push(el('p', { className: 'pc-note span' + (state ? ' is-off' : ''), style: state ? 'opacity:.55' : '', dataset: { driveRow: s.id, driveState: state || 'ok' } },
        state ? text + ' ' + t('weld.drive.state.' + state) : text));
      if (state === 'failed' && r.message) grid.push(el('p', { className: 'pc-note pc-warn span' }, r.message));
      grid.push(btn(t('weld.drive.edit'), () => host.editStep(s.id), 'pc-btn btn-line btn-xs-cc', { dataset: { driveEdit: s.id }, 'aria-label': t('weld.drive.edit_name', { name: s.name }) }));
      grid.push(btn(t('weld.drive.remove'), () => host.removeStep(s.id), 'pc-btn btn-line btn-xs-cc', { dataset: { driveRemove: s.id }, 'aria-label': t('weld.drive.remove_name', { name: s.name }) }));
    }
  }

  /** The dialog, again with what was typed until the drive fits or it is cancelled. */
  async function add(frameId, kind) {
    const info = () => host.regen?.results.get(frameId)?.info;
    if (!info()?.drive) { host.status(t('weld.drive.no_frame'), true); return; }
    // a face of the frame picked in the view chooses the member and the face
    const pk = host.pick;
    const picked = pk?.ref?.kind === 'face' && pk.ref.feature === frameId ? String(pk.ref.entity).replace(/~$/, '') : '';
    let member = Math.max(0, info().drive.faces.findIndex((l) => l.some((c) => c.entity === picked)));
    let dir = info().drive.faces[member].find((c) => c.entity === picked)?.dir || faceList(info(), member)[0].dir;
    const v = { ...(kind === 'gear' ? GEAR_START : BELT_START) };
    let distance = null, error = '';   // distance null: the middle of the member chosen
    for (;;) {
      const body = el('div', { className: 'pc-props', dataset: { driveDialog: kind } });
      const note = el('p', { className: 'pc-note span', dataset: { driveNote: '' }, role: 'status' });
      const warn = el('p', { className: 'pc-note pc-warn span', dataset: { driveWarn: '' }, role: 'alert' });
      const at = () => (distance ?? Math.round(info().members[member].length * 5) / 10);
      const check = () => {
        const reach = driveReach(kind, v);
        const spot = driveSpot(info(), member, at(), dir, reach);
        if (spot.error === 'past_end') return { error: t('weld.drive.err.past_end', { d: fmt(at()), length: fmt(spot.length) }) };
        if (spot.error === 'too_long') return { error: t('weld.drive.err.too_long', { c: fmt(reach.centre), max: fmt(longestCentre(info(), member, at(), reach.r2)) }) };
        if (spot.error) return { error: t('weld.drive.no_frame') };
        const props = kind === 'gear' ? newGearPair(spot, v) : newBeltDrive(spot, v);
        const bad = driveProblem(kind, props);
        return bad ? { error: bad } : { spot, props };
      };
      const refresh = () => {
        const r = check();
        const d = driveReach(kind, v).centre;
        if (kind === 'gear') note.textContent = t('weld.drive.note_gear', { c: fmt(d) });
        else {
          const facts = driveFacts({ ...newBeltDrive({ plane: {}, at: [0, 0], angle: 0 }, v) });
          note.textContent = facts ? t('weld.drive.note_belt', { c: fmt(facts.centre), n: facts.n, length: fmt(facts.length) }) : '';
        }
        warn.textContent = r.error || warnText(r.spot.warnings);
      };
      const faces = () => {
        const list = faceList(info(), member);
        if (!list.some((c) => c.dir === dir)) dir = list[0].dir;
        return host.selectInput(list.map((c) => [c.dir, faceName(c)]), dir, (x) => { dir = x; refresh(); });
      };
      let faceBox = faces();
      const distBox = host.numInput(at(), (x) => { distance = x; refresh(); }, { min: 0, max: 1e6 });
      const memberBox = host.selectInput(info().members.map((m, i) => [String(i), t('weld.drive.member_n', { n: i + 1, length: fmt(m.length) })]), String(member), (x) => {
        member = +x;
        const next = faces(); faceBox.replaceWith(next); faceBox = next;
        if (distance === null) distBox.value = String(at());
        refresh();
      });
      memberBox.dataset.driveMember = ''; distBox.dataset.driveDistance = '';
      const num = (key, label, opts) => {
        const i = host.numInput(v[key], (x) => { v[key] = x; refresh(); }, opts);
        i.dataset.driveNum = key;
        return host.field(t(label), i);
      };
      const teeth = { min: kind === 'gear' ? 3 : 10, max: kind === 'gear' ? 2000 : 200, step: 1 };
      body.append(
        ...host.field(t('weld.drive.member'), memberBox),
        ...host.field(t('weld.drive.distance'), distBox),
        ...host.field(t('weld.drive.face'), faceBox),
        ...(kind === 'gear'
          ? [...num('module', 'weld.drive.module', { min: 0.05, max: 100 }), ...num('teeth', 'weld.drive.teeth_1', teeth), ...num('mateTeeth', 'weld.drive.teeth_2', teeth), ...num('width', 'weld.drive.width', { min: 0.1, max: 1000 })]
          : [...num('teeth', 'weld.drive.teeth_1', teeth), ...num('mateTeeth', 'weld.drive.teeth_2', teeth), ...num('pitch', 'weld.drive.pitch', { min: 0.5, max: 100 }), ...num('centre', 'weld.drive.centre', { min: 1, max: 1e6 })]),
        note, warn);
      if (kind === 'belt' && v.centre === BELT_START.centre) v.centre = wholeCentre(v.teeth, v.mateTeeth, v.pitch);
      refresh();
      if (error) warn.textContent = error;
      const choice = await host.ask({
        title: t(kind === 'gear' ? 'weld.drive.title_gear' : 'weld.drive.title_belt'), body,
        buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['add', t('weld.drive.add'), 'pc-btn btn-plot btn-xs-cc is-primary']],
      });
      if (choice !== 'add') return;
      const r = check();
      if (r.error) { error = r.error; host.status(r.error, true); continue; }
      const label = t(kind === 'gear' ? 'weld.drive.undo_gear' : 'weld.drive.undo_belt');
      host.addStep(kind === 'gear' ? 'gear' : 'hardware', r.props, label, warnText(r.spot.warnings));
      return;
    }
  }

  /** The block in the frame's panel: the list, then the two Add buttons. */
  function rows(f, info, grid) {
    grid.push(el('span', { className: 'pc-props-sub' }, t('weld.drive.title')));
    listRows(f, info, grid);
    grid.push(btn(t('weld.drive.add_belt'), () => add(f.id, 'belt'), 'pc-btn btn-line btn-xs-cc', { dataset: { driveAdd: 'belt' } }));
    grid.push(btn(t('weld.drive.add_gear'), () => add(f.id, 'gear'), 'pc-btn btn-line btn-xs-cc', { dataset: { driveAdd: 'gear' } }));
  }

  return { rows };
}
