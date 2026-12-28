/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: file readers put together; errors carry codes the page turns into words. */
/**
 * open-read-kinds.js: the reading of STEP, BREP, .3dm, NASTRAN, DXF / DWG, KiCad and native design files, DOM-free (0.16), so that
 * open-read-worker.js can do it off the page and Stop on the card can end it. open-read.js runs the same code on the page when no
 * worker can start.   run(kind, bytes, name, data, stage) → plain data (no functions, so it can cross to the page)
 */
export const KINDS = {
  /** STEP, BREP, .3dm, NASTRAN: read and repaired, as importMesh did on the page. A STEP tree of shapes is reported ({ trees: true }) for the page's own dialog. */
  async solid(bytes, name, { fmt, skipTrees = false }, stage) {
    const MI = await import('./meshimport.js');
    let read;
    if (fmt === 'step') {
      const S = await import('./step/read.js');
      if (!skipTrees) {
        let trees = null;
        try { trees = S.readStep(bytes, { treesOnly: true }).trees; } catch { /* the full read below says why */ }
        if (trees && trees.length) return { trees: true };
      }
      read = MI.meshFromStep(S.readStep(bytes));
    } else if (fmt === 'brep') read = { ...MI.meshFromStep((await import('./brep-file/read.js')).readBrep(bytes)), format: 'brep', unit: null };
    else if (fmt === '3dm') read = (await import('./mesh3dm.js')).meshFrom3dm(bytes);
    else read = (await import('./nas-part.js')).readNas(bytes);
    stage?.('repair');
    let fixed = read.nas?.solids ? MI.sealedMesh(read) : MI.repairMesh(read);   // NASTRAN solids are closed shells each: checked, never welded
    if (read.nas?.solids && !fixed.report.closed) fixed = MI.repairMesh(read, { gap: 1e-7 });
    let styles = null, stepMat = null;
    if (fmt === 'step') {
      stepMat = read.step?.material || null;
      if (read.step) {
        styles = MI.stepColourRuns(read.step);
        if (styles && styles.solids[0].tris !== fixed.indices.length / 3) styles = null;
        const { ownNamed } = await import('./step-names.js');   // MW.922
        const own = ownNamed(read.step, new TextDecoder().decode(bytes)), kept = own && MI.stepStyles(own);
        if (kept && kept.solids.reduce((n, x) => n + x.tris, 0) === fixed.indices.length / 3) styles = kept;
      }
    }
    return { read, fixed, styles, stepMat };
  },

  /** DXF / DWG: the file's model, whether it holds 3D content, and (when it does) the solids gathered from it. */
  async drawing(bytes, name, { isDxf }, stage) {
    const acis = await import('./acis/index.js');
    const D = await import('./dwg3d.js');
    let model, extra = null, binary = false;
    const DS = await import('./dxf-sketch.js');
    if (isDxf) {
      let r;
      try { r = DS.dxfModelOf(bytes); } catch (e) { throw Object.assign(new Error('dxf'), { code: e && e.code && /^dxf\.sk\./.test(e.code) ? e.code : 'ccd3.err.not_dxf' }); }
      model = r.model; binary = r.binary;
      extra = r.binary ? null : D.scan3dDxf(r.text);
    } else {
      if (!/^AC\d{4}$/.test(new TextDecoder().decode(bytes.subarray(0, 6)))) throw Object.assign(new Error('dwg'), { code: 'ccd3.err.not_dwg' });
      model = (await import('./dwg/read.js')).readDwg(bytes);
      if (!model.blocks || !model.blocks.length) throw Object.assign(new Error('dwg'), { code: 'ccd3.err.unreadable', vars: { why: model.report?.notes?.[0] || '' } });
    }
    const { has3d, hasFlatCurves } = await import('./dwg3d-read.js');
    const solid = has3d(model, extra);
    const flatOk = !isDxf && hasFlatCurves(DS, model);
    const out = { model, binary, size: bytes.length, has3d: solid, flatOk, gathered: null };
    if (isDxf ? !solid : (flatOk && !has3d(model, null))) return out;   // a sketch: nothing more to work out
    stage?.('shapes');
    out.gathered = D.gather(model, { acis, extra });
    return out;
  },

  async kicad(bytes, name) { return { made: (await import('./kicad.js')).importKicad(new TextDecoder().decode(bytes), name) }; },
  async sc(bytes) { return { doc: await (await import('./sc-part.js')).readScBytes(bytes) }; },
  async fcstd(bytes) { return { doc: await (await import('./fcstd-part.js')).readFcstdBytes(bytes) }; },
  async sw(bytes) { return { doc: await (await import('./sldprt-part.js')).readSwBytes(bytes) }; },
};

export function run(kind, bytes, name, data = {}, stage = null) { return KINDS[kind](bytes, name, data, stage); }
