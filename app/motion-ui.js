/* SPDX-License-Identifier: Apache-2.0 */
/**
 * motion-ui.js — Motion study in an assembly (0.8 EG.7, session part_PART_2): Assembly › Motion. A card over the stage, like Stack-up. The
 * maths is motion.js (Node-tested); this file is the card and the point picking.
 *
 *   createMotion(ctx) → { active, picking, start(), stop(), toggle(), pick(hit, ev) → bool, keydown(ev) → bool, refresh(), show(settings), video(settings, videoSettings) }
 *   ctx = { el, btn, stage, status(msg, keep), asm() → the assembly | null, builds() → Map(pid → build), M() → manifold-3d,
 *           save(settings), changed(), commit(label, fn) (an assembly undo step),
 *           instName(id), download(text, name, type), fileBase() }
 * Choose the joint and the value to drive, from / to, how long and by which law; Add a point follows the middle of a part or a point you
 * click on it; Run. The card shows the clashes and the least clearance along the way and draws position, speed, acceleration, the value
 * and the clearance against time. Save CSV / Save plot write what is on the card. The study's settings are kept in the assembly file
 * (asm.motion, 0.8 EG.7 round 3: ctx.save), its results are not (Run makes them again); a scrub bar moves the assembly through the run
 * (ctx.pose / ctx.unpose: shown only, the joint's own value is not changed). Keep the trace (ctx.keepTrace, 0.14 MW.262) keeps the path of
 * a followed point as a curve in the assembly, seen from the fixed part or from a chosen part (trace-ui.js).
 */
import * as A from './assembly.js';
import * as MO from './motion.js';
import * as MV from './motion-video.js';   // 0.14 MW.342: Save video
import * as MS from './motion-studies.js';   // 0.17 ORS4.43: several named studies
import { studySpec } from './motion-tools.js';   // 0.15 MW.67: the card and the script tools make the same spec
import { t } from './i18n.js';

const f = (v, dp = 3) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp)));
const PLOTS = ['position', 'speed', 'acceleration', 'value', 'clearance'];

export function createMotion(ctx) {
  const { el, btn } = ctx;
  const st = { scrub: null, scrubbing: false, active: false, picking: false, joint: null, key: null, from: 0, to: 90, duration: 2, steps: 24, law: 'linear', clearance: true, limit: '', tracks: [], rel: '', video: MV.videoSettings(null), videoOpen: false, videoRun: null, stop: false, stopSets: false, stopVolume: 0.01, stopIgnore: [], inst: null, plot: 'position', result: null, error: '' };
  let card = null, uid = 0, playing = null;
  const id = () => 'pc-mot-' + (++uid);
  const joints = () => (ctx.asm()?.joints || []).filter((j) => A.dofOf(j).length);
  const cur = () => joints().find((j) => j.id === st.joint) || joints()[0] || null;

  /** The settings kept in the assembly file (asm.motion) back into the card. */
  function load() {
    const m = ctx.asm()?.motion;
    st.loaded = JSON.stringify(m || null);
    if (!m) return false;
    Object.assign(st, { joint: m.joint, key: m.key, from: m.from, to: m.to, duration: m.duration, steps: m.steps, law: MO.LAWS[m.law] ? m.law : 'linear', clearance: m.clearance,
      limit: m.limit === null || m.limit === undefined ? '' : String(m.limit), tracks: m.tracks.map((q) => ({ ...q })), stop: !!m.stop, stopSets: !!m.stopSets, stopIgnore: (m.stopIgnore || []).map((p) => [...p]), video: MV.videoSettings(m.video), videoSet: !!m.video });   // ORS4.4
    return true;
  }
  /** The settings into the assembly file (outside undo, like a view setting; the file is marked changed). */
  const save = () => { if (!ctx.asm()) return; ctx.save?.(spec()); st.loaded = JSON.stringify(ctx.asm().motion || null); };
  const spec = () => ({ joint: st.joint, key: st.key, from: st.from, to: st.to, duration: st.duration, steps: st.steps, law: st.law, clearance: st.clearance,
    limit: st.limit !== '' && Number.isFinite(+st.limit) ? +st.limit : null, tracks: st.tracks.map((q) => ({ inst: q.inst, at: q.at, name: q.name })), ...(st.videoSet ? { video: { ...st.video } } : {}), ...(st.stop || st.stopSets ? { stop: true, ...(st.stopSets ? { stopSets: true } : {}), stopIgnore: st.stopIgnore } : {}) });

  // ---------------------------------------------------------------- 0.17 ORS4.43: several named studies
  /** The card shows the chosen study again (after another was chosen, or an Undo). */
  function reload() {
    pause();
    if (st.scrub !== null && st.scrub !== undefined) { st.scrub = null; ctx.unpose?.(); }
    st.result = null; st.error = ''; st.stop = false; st.stopSets = false; st.stopIgnore = []; st.tracks = []; st.videoSet = false;
    if (!load()) return;
    st.of = ctx.asm().name;
    st.tracks = st.tracks.filter((q) => ctx.asm().instances.some((i) => i.id === q.inst));
    if (!cur() || cur().id !== st.joint) fit();
  }
  /** One undo step on the assembly, then the card reads the chosen study. */
  function studyEdit(label, fn) { ctx.commit(label, fn); reload(); render(); }
  function studyRow() {
    const asm = ctx.asm(), list = MS.studyList(asm), at = MS.studyAt(asm);
    const missing = (s) => (s.joint && !asm.joints.some((j) => j.id === s.joint) ? ' ' + t('ors443.study.no_joint') : '');
    const word = (s, i) => (s.name || t('ors443.study.n', { n: i + 1 })) + missing(s);
    const kids = [];
    if (list.length > 1 || list[0]?.name) {
      kids.push(labelled(t('ors443.study'), select(list.map((s, i) => [String(i), word(s, i)]), String(at), (v) => { if (MS.chooseStudy(asm, +v)) { ctx.changed?.(); reload(); render(); } }, { dataset: { motStudy: '1' } })));
      const name = el('input', { type: 'text', className: 'pc-input', value: list[at].name || '', maxLength: MS.STUDY_NAME_MAX, id: id(), dataset: { motStudyName: '1' } });
      name.addEventListener('change', () => { const v = MS.cleanStudyName(name.value); if (v && v !== list[at].name && !list.some((s, i) => i !== at && s.name === v)) studyEdit(t('ors443.undo.rename'), () => MS.renameStudy(ctx.asm(), v)); else { if (v && v !== list[at].name) ctx.status(t('ors443.study.name_used', { name: v }), true); name.value = list[at].name || ''; } });
      kids.push(labelled(t('ors443.study.name'), name));
    }
    kids.push(btn(t('ors443.study.new'), () => {
      if (MS.studyList(ctx.asm()).length >= MS.MAX_STUDIES) { ctx.status(t('ors443.study.full', { n: MS.MAX_STUDIES }), true); return; }
      const from = spec(), n = Math.max(2, MS.studyList(ctx.asm()).length + 1);
      studyEdit(t('ors443.undo.new'), () => { const a = ctx.asm(); if (!a.motion) MS.saveStudy(a, from); MS.addStudy(a, from, t('ors443.study.n', { n }), t('ors443.study.n', { n: 1 })); });
    }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motStudyNew: '1' }, title: t('ors443.study.new_title') }));
    if (list.length > 1) kids.push(btn(t('ors443.study.delete'), () => { const n = list[at].name; studyEdit(t('ors443.undo.delete'), () => MS.removeStudy(ctx.asm())); ctx.status(t('ors443.study.deleted', { name: n })); }, 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', { dataset: { motStudyDelete: '1' } }));
    return el('div', { className: 'pc-stk-row', dataset: { motStudies: String(list.length) } }, ...kids);
  }
  /** 0.14 MW.262: points followed in another assembly are not this one's. */
  function own() { const a = ctx.asm(); if (st.of !== a.name) { st.tracks = []; st.loaded = JSON.stringify(a.motion || null); } st.of = a.name; st.tracks = st.tracks.filter((q) => a.instances.some((i) => i.id === q.inst)); }
  function start() { if (!ctx.asm()) { ctx.status(t('motion.needs_asm'), true); return; } own(); st.active = true; st.result = null; st.stop = false; st.stopIgnore = []; if (!load() || !cur() || cur().id !== st.joint) fit(); else { const keep = { from: st.from, to: st.to, key: st.key }; fit(); Object.assign(st, keep); } render(); }
  function stop() { pause(); if (st.videoRun) st.videoRun.cancelled = true; if (st.scrub !== null && st.scrub !== undefined) { st.scrub = null; ctx.unpose?.(); } st.active = false; st.picking = false; card?.remove(); card = null; }
  const toggle = () => (st.active ? stop() : start());

  /** The defaults for the chosen joint: its first value, over its limits or a usual span. */
  function fit() {
    const j = cur();
    if (!j) return;
    st.joint = j.id;
    const dof = A.dofOf(j);
    if (!dof.includes(st.key)) st.key = dof[0];
    const L = A.limitOf(j, st.key);
    const deg = A.VALUE_UNIT[st.key] === 'deg';
    st.from = L ? L.min : 0; st.to = L ? L.max : deg ? 90 : 50;
    if (!st.inst || !ctx.asm().instances.some((i) => i.id === st.inst)) st.inst = ctx.asm().instances[0]?.id || null;
  }

  // ---------------------------------------------------------------- 0.14 MW.342: Save video
  const unit = () => (st.result?.unit === 'deg' ? '°' : ' mm');
  /** Put the view back where it was before the video: the stopped step, or the model itself. */
  function repose() {
    const r = st.result;
    if (r && st.scrub !== null && st.scrub !== undefined && r.rows[st.scrub]) ctx.pose?.(r.spec.joint, r.key, r.rows[st.scrub].value);
    else ctx.unpose?.();
  }
  /** The frames of study r drawn into a file with settings v (the Save video button and a script's assembly_motion_video):
   *  { blob, ext, mime, frames, fps, duration, width, height }, null when cancelled. Throws { code: 'no_encoder' }. */
  async function makeVideo(r, v) {
    const plan = MV.framePlan(r, v.fps), n = plan.frames.length;
    const run = st.videoRun = { cancelled: false, i: 0, n };
    pause();
    st.scrubbing = true;
    render();
    let sink = null;
    const say = (key, vals) => t(key, vals);
    try {
      const wanted = v.width === 'view' ? 0 : v.width;
      const probe = ctx.capture(wanted, null);
      const w = Math.max(2, Math.round(probe.width / 2) * 2), h = Math.max(2, Math.round(probe.height / 2) * 2);
      const ww = v.format === 'gif' ? Math.min(w, 640) : w, hh = v.format === 'gif' ? Math.max(2, Math.round(h * ww / w / 2) * 2) : h;
      const VID = await import('./render/video.js');
      const kind = v.format;
      if (kind === 'webm' || kind === 'mp4') {
        const sup = await VID.videoSupport(ww, hh, plan.fps);
        if (!sup[kind]) throw Object.assign(new Error(t('motion.video.noenc', { format: kind.toUpperCase() })), { code: 'no_encoder' });
      }
      if (kind === 'gif') {
        const G = await import('./gif-write.js');
        const raw = [];
        const c2 = Object.assign(document.createElement('canvas'), { width: ww, height: hh }), g2 = c2.getContext('2d', { willReadFrequently: true });
        sink = {
          async add(canvas) { g2.drawImage(canvas, 0, 0, ww, hh); raw.push(g2.getImageData(0, 0, ww, hh).data.slice()); },
          async finish() { const enc = G.gifEncoder({ w: ww, h: hh, palette: G.gifPalette(raw), delayMs: 1000 / plan.fps }); for (const d of raw) enc.add(d); return { blob: new Blob([enc.finish()], { type: 'image/gif' }), ext: 'gif', mime: 'image/gif' }; },   // i18n-ignore: media types
          abort() { raw.length = 0; },
        };
      } else sink = await VID.createVideoSink({ kind, w: ww, h: hh, fps: plan.fps });
      for (const fr of plan.frames) {
        if (run.cancelled) break;
        ctx.pose?.(r.spec.joint, r.key, fr.value);
        const text = v.text ? MV.overlayText(fr, r, say) : '';
        await sink.add(ctx.capture(wanted, text), fr.i);
        run.i = fr.i + 1;
        if (fr.i % 4 === 0 || run.i === n) { updateProgress(); await new Promise((res) => setTimeout(res, 0)); }
      }
      if (run.cancelled) { sink.abort?.(); sink = null; return null; }
      const out = await sink.finish(); sink = null;
      return { ...out, frames: n, fps: plan.fps, duration: plan.duration, width: ww, height: hh };
    } finally {
      sink?.abort?.();
      st.videoRun = null; st.scrubbing = false;
      repose();
      render();
    }
  }
  async function saveVideo() {
    const r = st.result;
    if (!r || st.videoRun || !ctx.capture) return;
    try {
      const out = await makeVideo(r, st.video);
      if (!out) { ctx.status(t('motion.video.cancelled'), true); return; }
      const name = t('motion.video.file', { name: ctx.fileBase() }) + '.' + out.ext;
      ctx.downloadBlob(name, out.blob, out.mime);
      st.lastVideo = { name, ext: out.ext, bytes: out.blob.size, frames: out.frames, fps: out.fps };
      ctx.status(t('motion.video.saved', { file: name, n: out.frames, mb: (out.blob.size / 1e6).toFixed(2) }), true);
    } catch (e) {
      ctx.status(e?.code === 'no_encoder' ? e.message : t('motion.video.failed', { error: String(e?.message || e) }), true);
    }
  }
  function updateProgress() {
    const p = card?.querySelector('[data-mot-vprog]');
    if (!p || !st.videoRun) return;
    p.max = st.videoRun.n; p.value = st.videoRun.i;
    const s = card.querySelector('[data-mot-vsay]'); if (s) s.textContent = t('motion.video.progress', { i: st.videoRun.i, n: st.videoRun.n });
  }
  function videoNodes() {
    const r = st.result, kids = [];
    if (st.videoRun) {
      kids.push(el('div', { className: 'pc-stk-row', dataset: { motVideoBusy: '1' } }, el('progress', { max: String(st.videoRun.n), value: String(st.videoRun.i), dataset: { motVprog: '1' }, 'aria-label': t('motion.video') }),
        el('span', { className: 'pc-props-sub', dataset: { motVsay: '1' } }, t('motion.video.progress', { i: st.videoRun.i, n: st.videoRun.n })),
        btn(t('app.btn.cancel'), () => { st.videoRun.cancelled = true; }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motVcancel: '1' } })));
      return kids;
    }
    kids.push(el('div', { className: 'pc-actions' }, btn(t('motion.video'), () => { st.videoOpen = !st.videoOpen; render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motVideo: '1' }, title: t('motion.video.title') })));
    if (!st.videoOpen) return kids;
    const set = (k, val) => { st.video = { ...st.video, [k]: val }; st.videoSet = true; save(); render(); };
    const plan = MV.framePlan(r, st.video.fps);
    kids.push(el('div', { className: 'pc-stk-row', dataset: { motVideoDialog: '1' } },
      labelled(t('motion.video.format'), select(MV.VIDEO.formats.map((x) => [x, t('motion.video.format.' + x)]), st.video.format, (x) => set('format', x), { dataset: { motVformat: '1' } })),
      labelled(t('motion.video.width'), select(MV.VIDEO.widths.map((x) => [String(x), x === 'view' ? t('motion.video.width.view') : x + ' px']), String(st.video.width), (x) => set('width', x === 'view' ? 'view' : +x), { dataset: { motVwidth: '1' } })),
      labelled(t('motion.video.fps'), select(MV.VIDEO.fps.map((x) => [String(x), x ? t('motion.video.fps.n', { n: x }) : t('motion.video.fps.own')]), String(st.video.fps), (x) => set('fps', +x), { dataset: { motVfps: '1' } }))));
    const tb = el('input', { type: 'checkbox', id: id(), checked: st.video.text, dataset: { motVtext: '1' } });
    tb.addEventListener('change', () => set('text', tb.checked));
    kids.push(el('div', { className: 'pc-stk-row' }, el('label', { className: 'pc-stk-field', htmlFor: tb.id }, el('span', {}, t('motion.video.text_label')), tb)));
    kids.push(el('p', { className: 'pc-props-sub', dataset: { motVplan: String(plan.frames.length) } }, t('motion.video.plan', { n: plan.frames.length, s: f(plan.duration, 2), fps: f(plan.fps, 1) }) + (st.video.format === 'gif' ? ' ' + t('motion.video.gif_note') : '')));
    kids.push(el('div', { className: 'pc-actions' }, btn(t('motion.video.go'), () => saveVideo(), 'pc-btn btn-plot btn-xs-cc is-primary pc-btn-sm', { dataset: { motVgo: '1' } })));
    return kids;
  }

  function run({ keep = true } = {}) {
    pause();
    const asm = ctx.asm(), j = cur();
    st.error = '';
    if (!asm || !j || st.videoRun) return;
    if (keep) save();
    if (st.scrub !== null && st.scrub !== undefined) { st.scrub = null; ctx.unpose?.(); }
    try {
      st.result = MO.motionStudy(asm, ctx.builds(), ctx.M(), studySpec({ ...st, joint: j.id }));   // ORS4.4; 0.14 MW.448
      const s = st.result.summary;
      if (s.stopped) { st.scrub = st.result.rows.length - 1; ctx.pose?.(j.id, st.result.key, s.stopped.value); }   // ORS4.4: the view shows where it stopped
      ctx.status(s.stopped ? t('motion.stop.status', { value: f(s.stopped.value), unit: st.result.unit === 'deg' ? '°' : ' mm', a: ctx.instName(s.stopped.a), b: ctx.instName(s.stopped.b) }) : s.clashSteps ? t('motion.done_clash', { n: s.clashSteps, of: st.result.rows.length, value: f(s.firstClash.value) }) : t('motion.done_ok', { n: st.result.rows.length }), true);
    } catch (e) {
      if (!(e instanceof MO.MotionError)) throw e;
      st.result = null; st.error = e.message + (e.next.length ? ' ' + e.next.join(' ') : '');
    }
    render();
  }

  // ---------------------------------------------------------------- 0.15 MW.67: playing a study, and a study a script or an assistant shows
  /** Put the view at step k and say so beside the scrub bar. */
  function at(k) {
    const r = st.result, row = r.rows[k];
    st.scrub = k; st.scrubbing = true;
    ctx.pose?.(r.spec.joint, r.key, row.value);
    st.scrubbing = false;
    const bar = card?.querySelector('[data-mot-scrub]'), say = card?.querySelector('[data-mot-scrub-at]');
    if (bar) bar.value = String(k);
    if (say) { say.dataset.motScrubAt = String(k); say.textContent = t('motion.scrub.at', { time: f(row.time, 3), value: f(row.value), unit: unit(), clash: row.clashes.length ? t('motion.scrub.clash') : '' }); }
  }
  const playLabel = () => { const b = card?.querySelector('[data-mot-play]'); if (b) { b.textContent = t(playing ? 'mw67.pause' : 'mw67.play'); b.setAttribute('aria-pressed', String(!!playing)); } };
  function pause() { if (!playing) return; clearTimeout(playing.timer); playing = null; playLabel(); }
  /** The steps in the study's own time, from the stopped step (or the start when it is at the end). */
  function play() {
    const r = st.result;
    if (!r || st.videoRun) return;
    pause();
    const rows = r.rows, last = rows.length - 1;
    const from = st.scrub !== null && st.scrub !== undefined && st.scrub < last ? st.scrub : 0;
    const t0 = performance.now() - rows[from].time * 1000;
    let k = from;
    const me = playing = { timer: 0 };
    const tick = () => {
      if (playing !== me || st.result !== r || !st.active) return;
      const now = (performance.now() - t0) / 1000;
      while (k < last && rows[k + 1].time <= now) k++;
      at(k);
      if (k >= last) { playing = null; playLabel(); return; }
      me.timer = setTimeout(tick, Math.max(16, Math.min(200, (rows[k + 1].time - now) * 1000)));
    };
    tick();
    playLabel();
  }
  /** Open the card with a script's settings (not written to the file) and run the study. Returns the study, or { error }. */
  function apply(s) {
    if (!ctx.asm()) return { error: t('motion.needs_asm') };
    if (st.videoRun) return { error: t('mw67.busy') };
    own(); st.active = true;
    Object.assign(st, { joint: s.joint, key: s.key, from: s.from, to: s.to, duration: s.duration, steps: s.steps, law: MO.LAWS[s.law] ? s.law : 'linear', clearance: !!s.clearance,
      limit: s.limit === null || s.limit === undefined ? '' : String(s.limit), tracks: (s.tracks || []).map((q) => ({ ...q })), stop: !!s.stop, stopSets: false, stopIgnore: [], result: null });
    if (!st.inst || !ctx.asm().instances.some((i) => i.id === st.inst)) st.inst = ctx.asm().instances[0]?.id || null;
    run({ keep: false });
    return st.result || { error: st.error };
  }
  /** As apply, then play it. */
  function show(s) {
    const result = apply(s);
    if (result.error) return result;
    st.scrub = 0;
    render(); play();
    return result;
  }
  /** A script's assembly_motion_video: the study of settings s saved with video settings v. */
  async function video(s, v) {
    const r = apply(s);
    if (r.error !== undefined) throw new Error(r.error);
    if (!ctx.capture) throw new Error('There is no view to draw the video from.');   // i18n-ignore: read by the script
    const n = MV.framePlan(r, v.fps).frames.length;
    if (n < 1) throw new Error('The study has no steps to draw.');   // i18n-ignore: read by the script
    const asked = v.fps > 0 ? Math.round(r.rows[r.rows.length - 1].time * v.fps) + 1 : n;
    if (asked > MV.MAX_FRAMES) throw new Error('The video would be ' + asked + ' frames; at most ' + MV.MAX_FRAMES + '. Use a shorter time or fewer frames per second.');   // i18n-ignore: read by the script
    let out;
    try { out = await makeVideo(r, v); } catch (e) {
      if (e.code === 'no_encoder') throw new Error('This browser cannot encode ' + v.format.toUpperCase() + ' video at this size: use webm, gif or png.');   // i18n-ignore: read by the script
      throw e;
    }
    if (!out) throw new Error('The video was cancelled.');   // i18n-ignore: read by the script
    return out;
  }

  /** 0.14 MW.262: the path of followed point i, with the card's settings, kept in the assembly. */
  function keepTrace(i) {
    const j = cur();
    if (!j) return;
    save();
    if (st.scrub !== null && st.scrub !== undefined) { st.scrub = null; ctx.unpose?.(); }
    const rel = ctx.asm().instances.some((x) => x.id === st.rel) ? st.rel : null;
    ctx.keepTrace({ track: st.tracks[i], relativeTo: rel, study: { joint: j.id, key: st.key, from: st.from, to: st.to, duration: st.duration, steps: st.steps, law: st.law, stop: st.stop, stopVolume: st.stopVolume, stopIgnore: st.stopIgnore } });
    render();
  }

  // ---------------------------------------------------------------- following a point
  function beginPick() { st.picking = true; ctx.status(t('motion.pick.status'), true); render(); }
  function pick(h) {
    if (!st.picking) return false;
    if (!h || h.kind !== 'face' || !h.inst) { ctx.status(t('motion.pick.face'), true); return true; }
    st.picking = false;
    st.tracks.push({ inst: h.inst, at: h.point.slice(0, 3), name: ctx.instName(h.inst) + ' ' + (st.tracks.length + 1) });
    st.result = null; ctx.status(''); render();
    return true;
  }
  function keydown(e) {
    if (!st.active) return false;
    if (e.key === 'Escape') { if (st.picking) { st.picking = false; ctx.status(''); render(); } else stop(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- the card
  const num = (value, onchange, attrs = {}) => { const i = el('input', { type: 'number', className: 'pc-input pc-mot-num', value: f(value), step: 'any', id: id(), ...attrs }); i.addEventListener('change', () => { const v = parseFloat(i.value); if (Number.isFinite(v)) onchange(v); else render(); }); return i; };
  const select = (opts, value, onchange, attrs = {}) => { const s = el('select', { className: 'pc-select pc-select-sm', id: id(), ...attrs }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l))); s.addEventListener('change', () => onchange(s.value)); return s; };
  const labelled = (label, input) => el('label', { className: 'pc-stk-field', htmlFor: input.id }, el('span', {}, label), input);
  const valueName = (k) => t('asm.joint.value.' + k.toLowerCase());
  /** The smallest allowed gap: an emptied box turns it off (0.14 MW.174). */
  function limitInput() {
    const i = el('input', { type: 'number', className: 'pc-input pc-mot-num', value: st.limit === '' ? '' : f(+st.limit), step: 'any', min: '0', id: id(), dataset: { motLimit: '1' } });
    i.addEventListener('change', () => { const v = parseFloat(i.value); st.limit = Number.isFinite(v) && v >= 0 ? String(v) : ''; st.result = null; });
    return i;
  }

  /** The smallest allowed gap, drawn on the clearance plot only (0.14 MW.174). */
  const limitOn = (r) => (st.plot === 'clearance' ? r.spec.clearance?.limit ?? null : null);

  function plotNode(r) {
    const list = MO.series(r, st.plot, (i) => ctx.instName(i));
    if (!list.length || !list.some((s) => s.points.some((p) => p[1] !== null))) return el('p', { className: 'pc-props-sub' }, t('motion.plot.none'));
    const svg = MO.plotSvg(list, { title: t('motion.plot.' + st.plot), xLabel: t('motion.plot.time'), yLabel: list[0].unit, limit: limitOn(r) });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const node = document.importNode(doc.documentElement, true);
    node.setAttribute('class', 'pc-mot-plot'); node.removeAttribute('width'); node.removeAttribute('height');
    node.dataset.motPlot = st.plot;
    return node;
  }

  function resultNodes(r) {
    const kids = [];
    const s = r.summary, dl = el('dl', { className: 'pc-dl pc-measure-dl', dataset: { motResult: '1' } });
    const add = (k, v) => dl.append(el('dt', {}, k), el('dd', {}, v));
    const un = r.unit === 'deg' ? '°' : ' mm';
    if (r.spec.stop) add(t('motion.stop.result'), s.stopped ? t('motion.stop.result_v', { value: f(s.stopped.value, 3), unit: r.unit === 'deg' ? '°' : ' mm', time: f(s.stopped.time, 3), a: ctx.instName(s.stopped.a), b: ctx.instName(s.stopped.b) }) : t('motion.stop.none'));   // ORS4.4
    add(t('motion.r.range'), t('motion.r.range_v', { key: valueName(r.key), from: f(r.spec.from), to: f(r.spec.to), unit: un, time: f(r.spec.duration, 2), n: r.rows.length }));
    add(t('motion.r.clash'), s.clashSteps ? t('motion.r.clash_v', { n: s.clashSteps, of: r.rows.length, value: f(s.firstClash.value), unit: un, a: ctx.instName(s.firstClash.pair[0]), b: ctx.instName(s.firstClash.pair[1]) }) : t('motion.r.clash_none'));
    if (st.clearance) add(t('motion.r.gap'), s.minGap ? t('motion.r.gap_v', { gap: f(s.minGap.gap), value: f(s.minGap.value), unit: un, a: ctx.instName(s.minGap.a), b: ctx.instName(s.minGap.b) }) : t('motion.r.gap_far'));
    if (st.clearance && st.limit !== '' && Number.isFinite(+st.limit)) add(t('motion.r.flag'), t('motion.r.flag_v', { n: s.gapFlags, of: r.rows.length, limit: f(+st.limit) }));
    for (const p of s.peaks) add(p.name, t('motion.r.peak', { speed: f(p.speed), at: f(p.speedAt, 2), acc: f(p.acc), travel: f(p.travel) }));
    if (s.open) add(t('motion.r.open'), t('motion.r.open_v', { n: s.open }));
    kids.push(dl);
    const under = MO.gapBreaches(r);   // 0.14 MW.174: each step under the smallest allowed gap, with the pair and the joint value
    if (under.length) kids.push(el('p', { className: 'pc-props-sub' }, t('motion.under.title')), el('ul', { className: 'pc-mot-tracks', dataset: { motUnder: String(under.length) } },
      ...under.slice(0, 60).map((u) => el('li', { dataset: { motUnderStep: String(u.k) } }, t('motion.under.row', { k: u.k, value: f(u.value), unit: un, a: ctx.instName(u.a), b: ctx.instName(u.b), gap: f(u.gap, 4) })))),
      ...(under.length > 60 ? [el('p', { className: 'pc-props-sub' }, t('motion.under.more', { n: under.length - 60 }))] : []));
    if (s.stopped) kids.push(el('div', { className: 'pc-actions' }, btn(t('motion.stop.ignore'), () => { st.stopIgnore.push([s.stopped.a, s.stopped.b]); run(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motStopIgnore: '1' } })));   // ORS4.4
    // the scrub bar: the assembly at a step of the run (shown only; the joint keeps its own value)
    const k0 = st.scrub ?? 0, row0 = r.rows[k0];
    const scrub = el('input', { type: 'range', className: 'span pc-range', min: '0', max: String(r.rows.length - 1), step: '1', value: String(k0), id: id(), dataset: { motScrub: '1' }, 'aria-label': t('motion.scrub') });
    const at = el('span', { className: 'pc-props-sub', dataset: { motScrubAt: String(k0) } }, t('motion.scrub.at', { time: f(row0.time, 3), value: f(row0.value), unit: un, clash: row0.clashes.length ? t('motion.scrub.clash') : '' }));
    scrub.addEventListener('input', () => {
      pause();
      const k = Number(scrub.value), row = r.rows[k];
      st.scrub = k; st.scrubbing = true;
      ctx.pose?.(r.spec.joint, r.key, row.value);
      st.scrubbing = false;
      at.dataset.motScrubAt = String(k);
      at.textContent = t('motion.scrub.at', { time: f(row.time, 3), value: f(row.value), unit: un, clash: row.clashes.length ? t('motion.scrub.clash') : '' });
    });
    kids.push(el('div', { className: 'pc-stk-row pc-mot-scrub' }, labelled(t('motion.scrub'), scrub), at,
      btn(t(playing ? 'mw67.pause' : 'mw67.play'), () => { if (playing) pause(); else play(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motPlay: '1' }, 'aria-pressed': String(!!playing) }),
      btn(t('motion.scrub.back'), () => { pause(); st.scrub = null; ctx.unpose?.(); render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motScrubBack: '1' } })));
    kids.push(el('div', { className: 'pc-stk-row' }, labelled(t('motion.plot.which'), select(PLOTS.map((p) => [p, t('motion.plot.' + p)]), st.plot, (v) => { st.plot = v; render(); }, { dataset: { motPlotSel: '1' } }))));
    kids.push(plotNode(r));
    kids.push(...videoNodes());
    kids.push(el('p', { className: 'pc-props-sub' }, r.notes.join(' ')));
    kids.push(el('div', { className: 'pc-actions' },
      btn(t('motion.csv'), () => ctx.download(MO.csv(r, (i) => ctx.instName(i)), t('motion.csv.file', { name: ctx.fileBase() }), 'text/csv'), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motCsv: '1' } }),
      btn(t('motion.svg'), () => ctx.download(MO.plotSvg(MO.series(r, st.plot, (i) => ctx.instName(i)), { title: t('motion.plot.' + st.plot), xLabel: t('motion.plot.time'), limit: limitOn(r) }), t('motion.svg.file', { name: ctx.fileBase(), plot: t('motion.plot.' + st.plot) }), 'image/svg+xml'), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motSvg: '1' } })));
    return kids;
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk pc-mot', role: 'region', 'aria-label': t('motion.title'), 'data-motion': '' }); ctx.stage.append(card); }
    const asm = ctx.asm();
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('motion.title')), btn(t('app.btn.close'), () => stop(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motClose: '1' } }))];
    const js = joints();
    if (!js.length) { kids.push(el('p', { className: 'pc-props-sub' }, t('motion.no_joint'))); card.replaceChildren(...kids); return; }
    const j = cur();
    const dof = A.dofOf(j), deg = A.VALUE_UNIT[st.key] === 'deg';
    kids.push(studyRow());   // 0.17 ORS4.43
    kids.push(el('div', { className: 'pc-stk-row' },
      labelled(t('motion.joint'), select(js.map((x) => [x.id, x.name || x.id]), j.id, (v) => { st.joint = v; st.key = null; fit(); st.result = null; render(); }, { dataset: { motJoint: '1' } })),
      ...(dof.length > 1 ? [labelled(t('motion.value'), select(dof.map((k) => [k, valueName(k)]), st.key, (v) => { st.key = v; const keep = st.joint; fit(); st.joint = keep; st.result = null; render(); }, { dataset: { motKey: '1' } }))] : [])));
    kids.push(el('div', { className: 'pc-stk-row' },
      labelled(t('motion.from', { unit: deg ? '°' : 'mm' }), num(st.from, (v) => { st.from = v; st.result = null; }, { dataset: { motFrom: '1' } })),
      labelled(t('motion.to', { unit: deg ? '°' : 'mm' }), num(st.to, (v) => { st.to = v; st.result = null; }, { dataset: { motTo: '1' } })),
      labelled(t('motion.duration'), num(st.duration, (v) => { st.duration = Math.max(0.001, v); st.result = null; }, { min: 0.001, dataset: { motDuration: '1' } })),
      labelled(t('motion.steps'), num(st.steps, (v) => { st.steps = Math.max(1, Math.min(MO.LIMITS.steps, Math.round(v))); st.result = null; render(); }, { min: 1, max: MO.LIMITS.steps, step: 1, dataset: { motSteps: '1' } })),
      labelled(t('motion.law'), select(Object.keys(MO.LAWS).map((k) => [k, t('motion.law.' + k)]), st.law, (v) => { st.law = v; st.result = null; }, { dataset: { motLaw: '1' } }))));
    // the points followed
    const insts = asm.instances;
    kids.push(el('div', { className: 'pc-stk-row' },
      labelled(t('motion.follow'), select(insts.map((i) => [i.id, i.name]), st.inst, (v) => { st.inst = v; }, { dataset: { motInst: '1' } })),
      btn(t('motion.follow.middle'), () => { st.tracks.push({ inst: st.inst, at: null, name: ctx.instName(st.inst) + ' ' + (st.tracks.length + 1) }); st.result = null; render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motAddMid: '1' } }),
      btn(t(st.picking ? 'app.btn.cancel' : 'motion.follow.point'), () => { if (st.picking) { st.picking = false; ctx.status(''); render(); } else beginPick(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motAddPoint: '1' }, title: t('motion.follow.point.title') })));
    if (st.tracks.length) kids.push(el('ul', { className: 'pc-mot-tracks' }, ...st.tracks.map((q, i) => el('li', {}, q.name + (q.at ? ' (' + q.at.map((v) => f(v, 2)).join(', ') + ')' : ' ' + t('motion.follow.middle_of')), btn(t('trace.keep'), () => keepTrace(i), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('trace.keep.title'), dataset: { motKeep: String(i) } }), btn('×', () => { st.tracks.splice(i, 1); st.result = null; render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('motion.follow.remove'), 'aria-label': t('motion.follow.remove'), dataset: { motRemove: String(i) } })))));
    if (st.tracks.length) kids.push(el('div', { className: 'pc-stk-row' }, labelled(t('trace.f.from'), select([['', t('trace.from_fixed')], ...insts.map((i) => [i.id, i.name])], insts.some((i) => i.id === st.rel) ? st.rel : '', (v) => { st.rel = v; }, { dataset: { motRel: '1' } }))));   // 0.14 MW.262
    const clr = el('input', { type: 'checkbox', id: id(), checked: st.clearance, dataset: { motClearance: '1' } });
    clr.addEventListener('change', () => { st.clearance = clr.checked; st.result = null; render(); });
    kids.push(el('div', { className: 'pc-stk-row' }, el('label', { className: 'pc-stk-field', htmlFor: clr.id }, el('span', {}, t('motion.clearance')), clr),
      ...(st.clearance ? [labelled(t('motion.limit'), limitInput())] : [])));
    // ORS4.4: contact that stops the study
    const stopBox = el('input', { type: 'checkbox', id: id(), checked: st.stop, dataset: { motStop: '1' } });
    stopBox.addEventListener('change', () => { st.stop = stopBox.checked; st.result = null; render(); });
    kids.push(el('div', { className: 'pc-stk-row' }, el('label', { className: 'pc-stk-field', htmlFor: stopBox.id }, el('span', {}, t('motion.stop.label')), stopBox),
      ...(st.stop ? [labelled(t('motion.stop.volume'), num(st.stopVolume, (v) => { st.stopVolume = Math.max(0, v); st.result = null; }, { min: 0, dataset: { motStopVolume: '1' } }))] : []),
      ...(st.stop && st.stopIgnore.length ? [btn(t('motion.stop.ignored', { n: st.stopIgnore.length }), () => { st.stopIgnore = []; st.result = null; render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { motStopClear: '1' } })] : [])));
    if (ctx.asm()?.contactSets?.some((s) => s.on !== false)) {   // 0.14 MW.448: stop where the parts of a contact set touch
      const setBox = el('input', { type: 'checkbox', id: id(), checked: st.stopSets, dataset: { motStopSets: '1' } });
      setBox.addEventListener('change', () => { st.stopSets = setBox.checked; st.result = null; render(); });
      kids.push(el('div', { className: 'pc-stk-row' }, el('label', { className: 'pc-stk-field', htmlFor: setBox.id }, el('span', {}, t('mw448.motion_stop')), setBox)));
    }
    kids.push(el('div', { className: 'pc-actions' }, btn(t('motion.run'), () => run(), 'pc-btn btn-plot btn-xs-cc is-primary pc-btn-sm', { dataset: { motRun: '1' } })));
    if (st.picking) kids.push(el('p', { className: 'pc-props-sub', dataset: { motPicking: '1' } }, t('motion.pick.status')));
    if (st.error) kids.push(el('p', { className: 'pc-note', role: 'alert', dataset: { motError: '1' } }, st.error));
    if (st.result) kids.push(...resultNodes(st.result));
    card.replaceChildren(...kids);
  }

  return {
    get active() { return st.active; }, get picking() { return st.picking; }, get busy() { return !!st.videoRun; }, get lastVideo() { return st.lastVideo || null; },
    start, stop, toggle, pick, keydown, show, video, refresh: () => { if (!st.active || st.scrubbing) return; if (ctx.asm() && st.of === ctx.asm().name && st.loaded !== JSON.stringify(ctx.asm().motion || null)) reload(); render(); },
  };
}
