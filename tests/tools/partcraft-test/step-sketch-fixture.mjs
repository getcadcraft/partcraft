/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-sketch-fixture.mjs — STEP files of loose curves, written here as text (ISO 10303-21), for test-step-sketch.mjs and
 * browser-step-sketch.mjs. No outside file is used.
 */
export function writer({ inch = false, degrees = false } = {}) {
  const lines = [];
  let n = 100;
  const add = (body) => { const id = '#' + (++n); lines.push(id + '=' + body + ';'); return id; };
  const num = (v) => { const s = String(v); return /[.e]/i.test(s) ? s.replace(/^(-?\d+)e/, '$1.e') : s + '.'; };
  const pt = (p) => add(`CARTESIAN_POINT('',(${p.map(num).join(',')}))`);
  const dir = (d) => add(`DIRECTION('',(${d.map(num).join(',')}))`);
  const axis = (o, z = [0, 0, 1], x = [1, 0, 0]) => add(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`);
  const line = (a, b) => {   // a trimmed line, by parameters and points
    const d = b.map((v, i) => v - a[i]), m = Math.hypot(...d);
    const basis = add(`LINE('',${pt(a)},${add(`VECTOR('',${dir(d.map((v) => v / m))},1.)`)})`);
    return add(`TRIMMED_CURVE('',${basis},(${pt(a)},PARAMETER_VALUE(0.)),(${pt(b)},PARAMETER_VALUE(${num(m)})),.T.,.PARAMETER.)`);
  };
  const circle = (o, r, z, x) => add(`CIRCLE('',${axis(o, z, x)},${num(r)})`);
  const angle = (rad) => (degrees ? rad * 180 / Math.PI : rad);
  /** An arc by parameters (angles in radians here), or by the two points when `points` is given. */
  const arc = (o, r, a0, a1, { sense = true, points = null, z, x } = {}) => {
    const c = circle(o, r, z, x);
    const trim = (i, a) => (points ? `(${pt(points[i])})` : `(PARAMETER_VALUE(${num(angle(a))}))`);
    return add(`TRIMMED_CURVE('',${c},${trim(0, a0)},${trim(1, a1)},.${sense ? 'T' : 'F'}.,.${points ? 'CARTESIAN' : 'PARAMETER'}.)`);
  };
  const file = (items, { solidsOnly = false } = {}) => {
    const len = inch
      ? (() => { const mm = add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`); const dim = add(`DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.)`); const m = add(`LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),${mm})`); return add(`(CONVERSION_BASED_UNIT('INCH',${m})LENGTH_UNIT()NAMED_UNIT(${dim}))`); })()
      : add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`);
    let ang = add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`);
    if (degrees) { const dim = add(`DIMENSIONAL_EXPONENTS(0.,0.,0.,0.,0.,0.,0.)`); const m = add(`PLANE_ANGLE_MEASURE_WITH_UNIT(PLANE_ANGLE_MEASURE(${Math.PI / 180}),${ang})`); ang = add(`(CONVERSION_BASED_UNIT('DEGREE',${m})NAMED_UNIT(${dim})PLANE_ANGLE_UNIT())`); }
    const ctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((${len},${ang}))REPRESENTATION_CONTEXT('',''))`);
    if (!solidsOnly) {
      const set = add(`GEOMETRIC_CURVE_SET('',(${items.join(',')}))`);
      add(`GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION('',(${set}),${ctx})`);
    } else {
      const shell = add(`CLOSED_SHELL('',())`);
      add(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${add(`MANIFOLD_SOLID_BREP('',${shell})`)}),${ctx})`);
    }
    return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('t.stp','',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${lines.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
  };
  return { add, num, pt, dir, axis, line, circle, arc, file };
}

/**
 * The 60 x 40 plate outline (corner radius 5) with a 10 mm circle inside, its points mapped by `map` (3D) with the plane's
 * axis z and the direction x. One corner is a composite curve with a segment running backwards, one is trimmed by points,
 * one is written clockwise (sense .F.).
 */
export function plate({ degrees = false, inch = false, map = (p) => p, z = [0, 0, 1], x = [1, 0, 0], extra = null } = {}) {
  const w = writer({ degrees, inch });
  const k = inch ? 1 / 25.4 : 1;
  const P = (u, v) => map([u * k, v * k, 0]);
  const Q = Math.PI / 2, o = { z, x };
  const r = 5 * k;
  const items = [
    w.line(P(5, 0), P(55, 0)),
    w.arc(P(55, 5), r, 3 * Q, 4 * Q, o),
    w.line(P(60, 5), P(60, 35)),
    w.arc(P(55, 35), r, 0, Q, { ...o, points: [P(60, 35), P(55, 40)] }),
    w.line(P(55, 40), P(5, 40)),
    w.arc(P(5, 35), r, 2 * Q, Q, { ...o, sense: false }),   // from 180° down to 90°
  ];
  const l = w.line(P(0, 5), P(0, 35)), a = w.arc(P(5, 5), r, 2 * Q, 3 * Q, o);
  const seg = (c, same) => w.add(`COMPOSITE_CURVE_SEGMENT(.CONTINUOUS.,.${same ? 'T' : 'F'}.,${c})`);
  items.push(w.add(`COMPOSITE_CURVE('',(${seg(l, false)},${seg(a, true)}),.F.)`));
  items.push(w.circle(P(30, 20), r, z, x));
  if (extra) items.push(...extra(w, P));
  return w.file(items);
}

/** A rational and a non-rational spline (one unclamped) and an ellipse, in the plane z = 0. */
export function splines() {
  const w = writer();
  const pts = (list) => '(' + list.map((p) => w.pt(p)).join(',') + ')';
  const a = w.add(`B_SPLINE_CURVE_WITH_KNOTS('',3,${pts([[0, 0, 0], [10, 20, 0], [20, -5, 0], [30, 10, 0], [40, 0, 0]])},.UNSPECIFIED.,.F.,.F.,(4,1,4),(0.,0.3,1.),.UNSPECIFIED.)`);
  const b = w.add(`(BOUNDED_CURVE()B_SPLINE_CURVE(2,${pts([[0, 30, 0], [10, 50, 0], [20, 30, 0]])},.UNSPECIFIED.,.F.,.F.)B_SPLINE_CURVE_WITH_KNOTS((3,3),(0.,1.),.UNSPECIFIED.)CURVE()GEOMETRIC_REPRESENTATION_ITEM()RATIONAL_B_SPLINE_CURVE((1.,0.5,1.))REPRESENTATION_ITEM(''))`);
  const c = w.add(`UNIFORM_CURVE('',2,${pts([[0, 60, 0], [10, 75, 0], [20, 60, 0], [30, 75, 0]])},.UNSPECIFIED.,.F.,.F.)`);
  const e = w.add(`ELLIPSE('',${w.axis([60, 20, 0], [0, 0, 1], [1, 1, 0])},12.,6.)`);
  return w.file([a, b, c, e]);
}
