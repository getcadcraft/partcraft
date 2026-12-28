/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-setup-sheet.js — the page a machine operator reads at the machine (DOM-free; 0.16 MW.902): stock, origin, tools, operations
 * and times. It works out nothing of its own: the operations are the ones Post writes (program() of the Manufacture workspace).
 *
 *   sheetData(study, result, {partName, units, date, …}) → plain data (lengths in mm, feeds in mm/min, times in s)
 *       study    the study the toolpaths were made from
 *       result   {paths [{op, tool, speeds, moves, warnings, error, sim, kind, lines, frame}], stock {min, max, kind, r}, partBox, time}
 *       options  units (part.sizeUnits, or null for mm), material, control, machine, note, stale, findings [words], flagged [op ids],
 *                toolName(tool), setupNow (the setup as it is now, for the control and coolant words)
 *   sheetHtml(data, {pictures: [{src, caption}]}) → one self-contained HTML text (no script, no outside link)
 */
import { segments, segPoints } from './cam-paths.js';
import { originLabel, OP_TYPES, turnLine, pinTwin, pinDiaOf } from './cam.js';
import { KINDS, describeTool } from './cam-tools.js';
import * as PU from './part-units.js';
import { fixtureName, FIXTURE_SIZES, sizeKey } from './cam-fixtures.js';   // 0.16 MW.993
import { t, locale, isRtl } from './i18n.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Times in whole seconds that add up to the rounded total (the largest remainders are rounded up). */
export function wholeSeconds(list, total = list.reduce((a, b) => a + b, 0)) {
  const out = list.map((v) => Math.floor(v));
  let left = Math.round(total) - out.reduce((a, b) => a + b, 0);
  const order = list.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0 && order.length; k++, left--) out[order[k % order.length][1]]++;
  return out;
}

/** Lowest and highest X Y Z of the moves as posted → {min, max}, or null. Tilted paths are in frames of their own and are left out. */
function extents(paths) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const s of segments(paths.filter((p) => !p.frame?.Q))) {
    for (const q of segPoints(s, 0.01)) for (let k = 0; k < 3; k++) { if (q[k] < min[k]) min[k] = q[k]; if (q[k] > max[k]) max[k] = q[k]; }
  }
  return isNum(min[0]) ? { min, max } : null;
}

function margins(stock, box) {
  if (!box || !stock) return null;
  return {
    above: stock.max[2] - box.max[2], below: box.min[2] - stock.min[2],
    xLo: box.min[0] - stock.min[0], xHi: stock.max[0] - box.max[0], yLo: box.min[1] - stock.min[1], yHi: stock.max[1] - box.max[1],
  };
}

export function sheetData(study, result, opts = {}) {
  const setup = opts.setupNow || study.setup;
  const stock = result.stock;
  const written = (result.paths || []).filter((p) => !p.suppressed && !p.error && ((p.moves && p.moves.length) || (p.kind === 'manual' && p.lines?.length)));
  const sided = !!study.setup.sides;
  const flagged = new Set(opts.flagged || []);
  const toolName = opts.toolName || ((x) => x.name || describeTool(x));
  const toolOf = (p) => (p.kind === 'manual' ? null : p.tool);

  // time of each operation, the tool change before it included, as cam-sim.js counts them
  const change = study.setup.machine.toolChange || 0;
  const perOp = result.time?.perOp || {};
  const extra = new Map();
  let prev = null, changes = 0;
  const changesBy = { a: 0, b: 0 };
  for (const p of written) {
    if (!p.moves?.length || !p.tool || p.tool.id === prev) continue;
    if (prev !== null) { changes++; changesBy[p.op.side === 'b' ? 'b' : 'a']++; extra.set(p.op.id, (extra.get(p.op.id) || 0) + change); }
    prev = p.tool.id;
  }

  const sideKeys = sided ? ['a', 'b'] : [null];
  const sides = sideKeys.map((side) => {
    const mine = written.filter((p) => !side || (p.op.side === 'b' ? 'b' : 'a') === side);
    const byOp = new Map();
    for (const p of mine) { if (!byOp.has(p.op.id)) byOp.set(p.op.id, []); byOp.get(p.op.id).push(p); }   // one row for an operation cut at more places
    const tools = [];
    const ops = [...byOp.values()].map((list, i) => {
      const p = list[0], op = p.op, tool = toolOf(p), sp = p.speeds || null, prm = op.params || {};
      if (tool) {
        let row = tools.find((x) => x.id === tool.id);
        if (!row) {
          row = {
            id: tool.id, number: tool.number, name: toolName(tool), kind: KINDS[tool.kind]?.label || tool.kind, d: tool.d,
            cornerR: tool.kind === 'bull' || tool.kind === 'turn' || tool.kind === 'groove' ? tool.cornerR : tool.kind === 'ball' ? tool.d / 2 : 0,
            flutes: tool.flutes, stickout: tool.holder ? tool.holder.stickout : null, holder: tool.holder ? tool.holder.name || '' : null, ops: [],
          };
          tools.push(row);
        }
        row.ops.push(i + 1);
      }
      const ext = extents(list);
      const even = prm.clearing === 'even';   // 0.16 MW.1804: the deep step and the cutting width stand for step-down and stepover
      const over = even ? p.info?.evenWidth ?? null : isNum(prm.stepover) && tool ? prm.stepover * tool.d : isNum(prm.engagement) && tool ? prm.engagement * tool.d : null;
      return {
        n: i + 1, id: op.id, name: op.name, kind: OP_TYPES[op.type] || op.type, manual: p.kind === 'manual' ? (p.lines || op.lines || []).length : null,
        tool: tool ? tool.number : null,
        rpm: sp && !sp.probe && !sp.lathe ? sp.rpm : null, css: sp?.lathe && sp.css != null ? sp.css : null, latheRpm: sp?.lathe && sp.css == null ? sp.rpm : null,
        feed: sp ? sp.feed : null, perRev: !!sp?.lathe, plunge: sp && !sp.probe && !sp.lathe ? sp.plunge : null,
        stepdown: p.kind === 'manual' || p.info?.chamferDepth !== undefined ? null : even ? p.info?.deepStep ?? null : isNum(prm.stepdown) ? prm.stepdown : isNum(prm.peck) && (prm.cycle === 'peck' || prm.cycle === 'chipbreak') ? prm.peck : null,
        // MW.1751: tap, ream or bore, and a tap's pitch
        cycle: p.info?.cycle || null, pitch: p.info?.pitch ?? null,
        // 0.16 MW.1013: a Drill operation's hole order (when not the usual one) and its chamfer at the rim
        order: p.info?.order && p.info.order !== 'near' ? p.info.order : null, chamferDia: p.info?.chamferDepth !== undefined ? prm.chamferDia : null,
        stepover: p.kind === 'manual' ? null : over,
        deepest: ext ? ext.min[2] : (() => { const all = segments(list).flatMap((s) => [s.a[2], s.b[2]]); return all.length ? Math.min(...all) : null; })(),
        tilted: list.some((x) => !!x.frame?.Q),
        coolant: p.kind === 'manual' || p.kind === 'probe' ? null : setup.coolant,
        seconds: (perOp[op.id] || 0) + (extra.get(op.id) || 0),
        warn: flagged.has(op.id) || list.some((x) => (x.warnings || []).length || x.sim?.gouges),
        warnings: [...new Set(list.flatMap((x) => x.warnings || []))],
      };
    });
    const total = side ? result.time?.sides?.[side] ?? ops.reduce((a, o) => a + o.seconds, 0) : result.time?.seconds ?? ops.reduce((a, o) => a + o.seconds, 0);
    const whole = wholeSeconds(ops.map((o) => o.seconds), total);
    ops.forEach((o, i) => { o.seconds = whole[i]; });
    const plain = side ? result.time?.plainSides?.[side] : result.time?.plain;   // 0.16 MW.1757: present only when acceleration was planned
    return { side, tools, ops, totals: { seconds: Math.round(total), ...(plain ? { plain: Math.round(plain) } : {}), toolChanges: side ? changesBy[side] : changes, extents: extents(mine) } };
  });

  let pins = null;
  const sd = study.setup.sides;
  if (sd?.pins?.length) {
    const tool = (study.tools || []).find((x) => x.id === sd.pinTool);
    const model = { stock0: stock };
    turnLine(model, sd);
    // the positions as the machine sees them once the stock is turned over
    pins = { d: pinDiaOf(sd, tool), depth: sd.pinDepth ?? 6, at: sd.pins.map((p) => (pinTwin(model, sd, p) || p).slice()) };
  }

  return {
    part: String(opts.partName || ''), date: String(opts.date || ''), units: opts.units || null,
    control: opts.control || '', machine: opts.machine || '', material: opts.material || '', program: setup.program,
    stock: { kind: stock.kind === 'cylinder' ? 'cylinder' : 'box', d: stock.kind === 'cylinder' ? 2 * stock.r : null, size: [0, 1, 2].map((k) => stock.max[k] - stock.min[k]), margins: margins(stock, result.partBox) },
    origin: originLabel(study.setup.origin), offset: 'G54',   // i18n-ignore: work offset code
    note: String(opts.note ?? setup.note ?? ''), stale: !!opts.stale, findings: (opts.findings || []).map(String),
    leftOut: (result.paths || []).filter((p) => p.error && !p.suppressed).map((p) => p.op.name),
    turnAbout: sd ? sd.about.toUpperCase() : null, pins, sides,
    // 0.16 MW.993: places from the work origin, sizes in the order the panel asks for them
    fixtures: (setup.fixtures || []).map((f) => {
      const o = result.origin || [0, 0, 0];
      return { name: fixtureName(f), kind: f.kind, x: f.x - o[0], y: f.y - o[1], z: f.z - o[2], turn: f.turn, sizes: FIXTURE_SIZES[f.kind].map(([k]) => [k, f[k]]) };
    }),
  };
}

// ---------------------------------------------------------------- the page

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const e = escapeHtml;

export const timeWords = (s) => {
  const m = Math.floor(s / 60), r = Math.round(s - m * 60);
  return m >= 60 ? t('mfg.time.h_min', { h: Math.floor(m / 60), m: m % 60 }) : t('mfg.time.min_s', { m, s: r });
};

const CSS = `
:root{color-scheme:light}
@page{margin:9mm}
*{box-sizing:border-box}
body{margin:0;padding:12px;background:#fff;color:#111;font:9.5pt/1.3 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.page{max-width:190mm;margin:0 auto}
.page+.page{break-before:page;page-break-before:always;margin-top:12mm}
h1{font-size:15pt;margin:0 0 1mm;overflow-wrap:anywhere}
h2{font-size:10pt;margin:3mm 0 1mm;border-bottom:1px solid #111}
p{margin:1mm 0}
.sub{color:#444}
.alert{border:2px solid #111;padding:1.5mm 2mm;margin:2mm 0;font-weight:600;break-inside:avoid}
.alert ul{margin:1mm 0 0;padding-inline-start:5mm}
.note{border:1px solid #111;padding:1.5mm 2mm;margin:2mm 0;white-space:pre-wrap;overflow-wrap:anywhere}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.3mm 4mm;margin:2mm 0}
dt{font-weight:600}dd{margin:0;overflow-wrap:anywhere}
.pics{display:flex;gap:3mm;margin:2mm 0;break-inside:avoid}
figure{margin:0;flex:1;min-width:0;text-align:center}
figure img{max-width:100%;max-height:58mm;object-fit:contain;border:1px solid #bbb}
figcaption{font-size:8pt;color:#444}
table{width:100%;border-collapse:collapse;font-size:8pt}
th,td{border:1px solid #999;padding:.6mm 1mm;text-align:start;vertical-align:top;overflow-wrap:anywhere}
th{background:#eee;font-weight:600;overflow-wrap:normal}
thead{display:table-header-group}
tr{break-inside:avoid}
.r{text-align:end;white-space:nowrap}
.bar{display:flex;gap:4mm;align-items:center;justify-content:center;margin:0 0 4mm}
.bar button,.bar a{font:inherit;padding:1.5mm 4mm;border:1px solid #111;border-radius:2px;background:#fff;color:#111;text-decoration:none;cursor:pointer}
@media print{.bar{display:none}body{padding:0}.page+.page{margin-top:0}}
`;

export function sheetHtml(data, { pictures = [] } = {}) {
  const u = data.units;
  const len = (v) => (isNum(v) ? PU.num(+v.toFixed(3), 'len', u) : '–');
  const lu = PU.isMm(u) ? 'mm' : u.unit === 'ftin' ? 'in' : PU.markOf(u);   // i18n-ignore: unit mark
  const fu = PU.isImperial(u) ? 'in' : 'mm';   // i18n-ignore: unit mark
  const L = (v) => (isNum(v) ? `${len(v)} ${lu}` : '–');
  const feed = (v, dp = 1) => (isNum(v) ? PU.num(v, 'feed', u, dp) : '–');
  const th = (key, unit = '') => `<th>${e(t(key))}${unit ? ' (' + e(unit) + ')' : ''}</th>`;
  const row = (k, v, id) => `<dt>${e(k)}</dt><dd data-s="${id}">${v}</dd>`;

  const stockWords = () => {
    const s = data.stock;
    return s.kind === 'cylinder' ? `⌀${e(len(s.d))} × ${e(len(s.size[2]))} ${e(lu)}` : `${s.size.map((v) => e(len(v))).join(' × ')} ${e(lu)}`;
  };
  const marginWords = () => {
    const m = data.stock.margins;
    if (!m) return '';
    const sides = [m.xLo, m.xHi, m.yLo, m.yHi];
    const even = sides.every((v) => Math.abs(v - sides[0]) < 0.0005);
    const around = even ? L(sides[0]) : `X ${len(m.xLo)} / ${len(m.xHi)}, Y ${len(m.yLo)} / ${len(m.yHi)} ${lu}`;
    return e(t('mfg.sheet.margins', { above: L(m.above), around, below: L(m.below) }));
  };
  const xyz = (p) => `X ${len(p[0])}  Y ${len(p[1])}  Z ${len(p[2])}`;

  const page = (sd, i) => {
    const two = !!sd.side;
    const out = ['<section class="page" data-s="page">'];
    out.push(`<h1 data-s="title">${e(data.part)}</h1><p class="sub">${e(t('mfg.sheet.title'))}${two ? ' · ' + e(t(sd.side === 'b' ? 'mfg.sides.b' : 'mfg.sides.a')) : ''} · ${e(data.date)}</p>`);
    if (data.stale) out.push(`<div class="alert" data-s="stale">${e(t('mfg.sheet.stale'))}</div>`);
    if (i === 0 && (data.findings.length || data.leftOut.length)) {
      out.push(`<div class="alert" data-s="findings">${e(t('mfg.sheet.findings'))}<ul>`
        + data.findings.map((f) => `<li>${e(f)}</li>`).join('')
        + (data.leftOut.length ? `<li>${e(t('mfg.post.left_out', { n: data.leftOut.length, names: data.leftOut.join(', ') }))}</li>` : '')
        + '</ul></div>');
    }
    if (sd.side === 'b') out.push(`<div class="alert" data-s="turn">${e(t('mfg.sides.turn_comment', { axis: data.turnAbout }))}</div>`);
    if (data.note) out.push(`<div class="note" data-s="note"><strong>${e(t('mfg.sheet.note'))}</strong><br>${e(data.note)}</div>`);
    const m = marginWords();
    out.push('<dl>'
      + row(t('mfg.stock'), stockWords() + (m ? '<br>' + m : ''), 'stock')
      + row(t('mfg.sheet.origin'), `${e(data.origin)} (${e(data.offset)})`, 'origin')
      + (data.material ? row(t('mfg.setup.material'), e(data.material), 'material') : '')
      + (data.machine ? row(t('mfg.machine'), e(data.machine), 'machine') : '')
      + row(t('mfg.control'), e(data.control) + ' · ' + e(t('mfg.setup.program')) + ' ' + e(data.program), 'control')
      + '</dl>');
    if (i === 0 && pictures.length) {
      out.push('<div class="pics">' + pictures.filter((p) => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.src)).map((p) => `<figure><img alt="${e(p.caption)}" src="${p.src}"><figcaption>${e(p.caption)}</figcaption></figure>`).join('') + '</div>');
    }
    if (sd.side === 'b' && data.pins) {
      out.push(`<h2>${e(t('mfg.sheet.pins'))}</h2><p data-s="pinsize">${e(t('mfg.sheet.pin_size', { d: L(data.pins.d), depth: L(data.pins.depth) }))}</p>`
        + `<table data-s="pins"><thead><tr><th>#</th><th>X (${e(lu)})</th><th>Y (${e(lu)})</th></tr></thead><tbody>`
        + data.pins.at.map((p, k) => `<tr><td>${k + 1}</td><td class="r">${e(len(p[0]))}</td><td class="r">${e(len(p[1]))}</td></tr>`).join('') + '</tbody></table>');
    }
    if (i === 0 && data.fixtures?.length) {
      out.push(`<h2>${e(t('mfg.fix.title'))}</h2><table data-s="fixtures"><thead><tr>${th('mfg.fix.name')}${th('mfg.sheet.kind')}${th('mfg.sheet.fix_place', lu)}${th('mfg.sheet.fix_sizes', lu)}</tr></thead><tbody>`
        + data.fixtures.map((x) => `<tr><td>${e(x.name)}</td><td>${e(t('mfg.fix.kind.' + x.kind))}</td><td data-s="place">${e(xyz([x.x, x.y, x.z]))}${x.turn ? e(' · ' + t('mfg.fix.turn') + ' ' + +x.turn.toFixed(3) + '°') : ''}</td><td data-s="sizes">${x.sizes.map(([k, v]) => e(t(sizeKey(k)) + ' ' + len(v))).join(', ')}</td></tr>`).join('') + '</tbody></table>');
    }
    out.push(`<h2>${e(t('mfg.tab.tools'))}</h2><table data-s="tools"><thead><tr>${th('mfg.sheet.tool_no')}${th('mfg.sheet.tool_name')}${th('mfg.sheet.kind')}${th('mfg.sheet.diameter', lu)}${th('mfg.sheet.corner', lu)}${th('mfg.sheet.flutes')}${th('mfg.sheet.stickout', lu)}${th('mfg.sheet.holder')}${th('mfg.sheet.used_by')}</tr></thead><tbody>`
      + sd.tools.map((x) => `<tr data-tool="${e(x.number)}"><td>T${e(x.number)}</td><td>${e(x.name)}</td><td>${e(x.kind)}</td><td class="r" data-s="d">${e(len(x.d))}</td><td class="r">${x.cornerR ? e(len(x.cornerR)) : '–'}</td><td class="r">${e(x.flutes)}</td><td class="r">${x.stickout === null ? '–' : e(len(x.stickout))}</td><td>${x.holder === null ? '–' : e(x.holder || t('mfg.sheet.holder_unnamed'))}</td><td>${e(x.ops.join(', '))}</td></tr>`).join('')
      + '</tbody></table>');
    out.push(`<h2>${e(t('mfg.tb.ops'))}</h2><table data-s="ops"><thead><tr><th>#</th>${th('mfg.sheet.operation')}${th('mfg.sheet.tool_no')}${th('mfg.sheet.rpm')}${th('mfg.feed', fu + '/min')}${th('mfg.plunge', fu + '/min')}${th('mfg.sheet.stepdown', lu)}${th('mfg.sheet.stepover', lu)}${th('mfg.sheet.deepest', lu)}${th('mfg.setup.coolant')}${th('mfg.op.time')}</tr></thead><tbody>`
      + sd.ops.map((o) => {
        const head = `<td>${o.n}${o.warn ? ' <strong data-s="warn" title="' + e(t('mfg.sheet.warn')) + '">⚠</strong>' : ''}</td><td><span data-s="name">${e(o.name)}</span><br><span class="sub">${e(o.kind)}</span>`
          + (o.order ? `<br><span class="sub" data-s="order">${e(t('mfg.sheet.order', { order: t('mfg.choice.order.' + o.order) }))}</span>` : '')
          + (o.cycle ? `<br><span class="sub" data-s="cycle">${e(t('mfg.choice.cycle.' + o.cycle))}${o.pitch ? ' · ' + e(t('mfg.sheet.pitch', { pitch: L(o.pitch) })) : ''}</span>` : '')
          + (o.chamferDia ? `<br><span class="sub" data-s="chamfer">${e(t('mfg.sheet.chamfer', { dia: L(o.chamferDia) }))}</span>` : '') + '</td>';
        if (o.manual !== null) return `<tr data-op>${head}<td colspan="8">${e(t('mfg.sheet.own_lines', { n: o.manual }))}</td><td class="r" data-s="time">${e(timeWords(o.seconds))}</td></tr>`;
        const rpm = o.rpm !== null ? e(o.rpm) : o.latheRpm !== null ? e(o.latheRpm) : o.css !== null ? e(PU.sentence(o.css + ' m/min', u)) : '–';
        const f = o.perRev ? e(feed(o.feed, 3)) + ' ' + e(fu) + '/' + e(t('mfg.sheet.rev')) : e(feed(o.feed));
        return `<tr data-op>${head}<td>${o.tool === null ? '–' : 'T' + e(o.tool)}</td><td class="r" data-s="rpm">${rpm}</td><td class="r" data-s="feed">${f}</td><td class="r" data-s="plunge">${e(feed(o.plunge))}</td><td class="r">${e(len(o.stepdown))}</td><td class="r">${e(len(o.stepover))}</td><td class="r" data-s="deepest">${e(len(o.deepest))}${o.tilted ? ' *' : ''}</td><td>${o.coolant === null ? '–' : e(t(o.coolant === 'off' ? 'mfg.setup.coolant_off' : o.coolant === 'mist' ? 'mfg.setup.mist' : 'mfg.setup.flood'))}</td><td class="r" data-s="time" data-seconds="${o.seconds}">${e(timeWords(o.seconds))}</td></tr>`;
      }).join('') + '</tbody></table>');
    if (sd.ops.some((o) => o.tilted)) out.push(`<p class="sub">* ${e(t('mfg.sheet.tilted'))}</p>`);
    const warned = sd.ops.filter((o) => o.warnings.length);
    if (warned.length) out.push('<p class="sub" data-s="warnings">' + warned.slice(0, 6).map((o) => `⚠ ${o.n}: ${e(o.warnings.slice(0, 2).join(' '))}`).join('<br>') + '</p>');
    const x = sd.totals.extents;
    out.push('<dl>'
      + row(t(two ? (sd.side === 'b' ? 'mfg.sides.time_b' : 'mfg.sides.time_a') : 'mfg.sim.cycle'), `<strong>${e(sd.totals.plain ? t('mfg.time.both', { time: timeWords(sd.totals.seconds), plain: timeWords(sd.totals.plain) }) : timeWords(sd.totals.seconds))}</strong> <span class="sub">${e(t('mfg.sheet.time_note'))}</span>`, 'total')
      + row(t('mfg.sim.tool_changes'), e(sd.totals.toolChanges), 'changes')
      + (x ? row(t('mfg.sheet.deepest'), e(L(x.min[2])), 'totaldeep') + row(t('mfg.sheet.lowest'), e(xyz(x.min) + ' ' + lu), 'lowest') + row(t('mfg.sheet.highest'), e(xyz(x.max) + ' ' + lu), 'highest') : '')
      + '</dl>');
    out.push('</section>');
    return out.join('');
  };

  const lang = locale();
  return `<!doctype html>\n<html lang="${e(lang)}" dir="${isRtl(lang) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(data.part + ' ' + t('mfg.sheet.title'))}</title><style>${CSS}</style></head><body>${data.sides.map(page).join('')}</body></html>\n`;
}
