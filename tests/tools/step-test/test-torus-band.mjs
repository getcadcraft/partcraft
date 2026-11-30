#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-torus-band.mjs — cc-step (lib/step/): a TOROIDAL_SURFACE face bounded by two circles round the torus's axis.
 * Two bands of the torus lie between two such circles; which one the face is comes only from the bounds' sense (ISO 10303-42:
 * the face is on the left of each bound as the face's normal sees it). The files are written here by hand (no kernel, no other
 * library): a torus (major R, minor r, axis z) cut by the plane z = h, as the part below the plane and as the part above it,
 * with the surface's axis either way up and the bounds in either order.
 *   - the volume within 2 % of the closed form (tolerance 0.05 mm on a 10 mm tube; the wrong band is 45 % or more off): below z = h, V = 2π²Rr² − 4πR[F(r) − F(h)], F(z) = (z√(r² − z²) + r² asin(z/r)) / 2;
 *   - every point of the mesh on the right side of the plane (the other band is on the wrong side);
 *   - the whole torus as one face with no bound keeps its volume.
 *   node tools/step-test/test-torus-band.mjs [--verbose] [--lib <folder holding read.js>]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const VERBOSE = process.argv.includes('--verbose');
const libAt = process.argv.indexOf('--lib');
const LIB = libAt > 0 ? path.resolve(process.argv[libAt + 1]) : path.join(REPO, 'lib/step');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);

const { readStep } = await import(path.join(LIB, 'read.js'));

const R = 30, r = 10, TOL = 0.05;
const WHOLE = 2 * Math.PI * Math.PI * R * r * r;
const Fz = (z) => (z * Math.sqrt(r * r - z * z) + r * r * Math.asin(z / r)) / 2;
const below = (h) => WHOLE - 4 * Math.PI * R * (Fz(r) - Fz(h));

const HEAD = (name) => `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('cc-step torus band test'),'2;1');
FILE_NAME('${name}','2026-11-24T00:00:00',(''),(''),'test','test','');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));
ENDSEC;
DATA;
#1=APPLICATION_CONTEXT('automotive design');
#3=PRODUCT_CONTEXT('',#1,'mechanical');
#4=PRODUCT('${name}','${name}','',(#3));
#5=PRODUCT_DEFINITION_FORMATION('','',#4);
#6=PRODUCT_DEFINITION_CONTEXT('part definition',#1,'design');
#7=PRODUCT_DEFINITION('design','',#5,#6);
#8=PRODUCT_DEFINITION_SHAPE('','',#7);
#9=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
#10=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));
#11=(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT());
#12=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),#9,'distance_accuracy_value','');
#13=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#12))GLOBAL_UNIT_ASSIGNED_CONTEXT((#9,#10,#11))REPRESENTATION_CONTEXT('',''));
#14=CARTESIAN_POINT('',(0.,0.,0.));
#15=AXIS2_PLACEMENT_3D('',#14,$,$);
#16=DIRECTION('',(0.,0.,1.));
#17=DIRECTION('',(0.,0.,-1.));
#18=DIRECTION('',(1.,0.,0.));
`;
const TAIL = (name, faces) => `#90=CLOSED_SHELL('',(${faces}));
#91=MANIFOLD_SOLID_BREP('${name}',#90);
#92=ADVANCED_BREP_SHAPE_REPRESENTATION('${name}',(#15,#91),#13);
#93=SHAPE_DEFINITION_REPRESENTATION(#8,#92);
ENDSEC;
END-ISO-10303-21;
`;

/**
 * The torus cut at z = h. part 'below' | 'above'; axisUp: the surface's own axis +z or −z (the solid is the same: only the
 * surface's parameters turn, and its normal stays outward); innerFirst: the inner circle's bound listed first.
 * Both circles run counter-clockwise seen from +z (axis +z, ref +x), each a closed edge on one vertex.
 */
function cutTorus({ h, part, axisUp = true, innerFirst = false }) {
  const d = Math.sqrt(r * r - h * h), ro = R + d, ri = R - d, name = `torus-${part}-${h}`;
  // seen from outside the torus (normal Su × Sv, outward for either axis), the part below the plane is on the left of the outer
  // circle run clockwise (seen from +z) and of the inner circle run counter-clockwise; the part above is the other way round
  const outerT = part === 'below' ? '.F.' : '.T.', innerT = part === 'below' ? '.T.' : '.F.';
  // the flat face at z = h: its normal is +z for the part below (outer bound counter-clockwise), −z for the part above
  const planeSame = part === 'below' ? '.T.' : '.F.';
  const outerP = part === 'below' ? '.T.' : '.F.', innerP = part === 'below' ? '.F.' : '.T.';
  const tb = innerFirst ? '#42,#40' : '#40,#42';
  return HEAD(name) + `#20=CARTESIAN_POINT('',(0.,0.,${h}));
#21=AXIS2_PLACEMENT_3D('',#20,#16,#18);
#22=CIRCLE('',#21,${ro});
#23=CIRCLE('',#21,${ri});
#24=CARTESIAN_POINT('',(${ro},0.,${h}));
#25=VERTEX_POINT('',#24);
#26=CARTESIAN_POINT('',(${ri},0.,${h}));
#27=VERTEX_POINT('',#26);
#28=EDGE_CURVE('',#25,#25,#22,.T.);
#29=EDGE_CURVE('',#27,#27,#23,.T.);
#30=AXIS2_PLACEMENT_3D('',#14,${axisUp ? '#16' : '#17'},#18);
#31=TOROIDAL_SURFACE('',#30,${R}.,${r}.);
#36=ORIENTED_EDGE('',*,*,#28,${outerT});
#37=EDGE_LOOP('',(#36));
#38=ORIENTED_EDGE('',*,*,#29,${innerT});
#39=EDGE_LOOP('',(#38));
#40=FACE_OUTER_BOUND('',#37,.T.);
#42=FACE_BOUND('',#39,.T.);
#43=ADVANCED_FACE('torus',(${tb}),#31,.T.);
#50=AXIS2_PLACEMENT_3D('',#20,#16,#18);
#51=PLANE('',#50);
#52=ORIENTED_EDGE('',*,*,#28,${outerP});
#53=EDGE_LOOP('',(#52));
#54=ORIENTED_EDGE('',*,*,#29,${innerP});
#55=EDGE_LOOP('',(#54));
#56=FACE_OUTER_BOUND('',#53,.T.);
#57=FACE_BOUND('',#55,.T.);
#58=ADVANCED_FACE('flat',(#56,#57),#51,${planeSame});
` + TAIL(name, '#43,#58');
}

/** The whole torus as one face with no bound at all. */
const wholeTorus = () => HEAD('torus-whole') + `#30=AXIS2_PLACEMENT_3D('',#14,#16,#18);
#31=TOROIDAL_SURFACE('',#30,${R}.,${r}.);
#43=ADVANCED_FACE('torus',(),#31,.T.);
` + TAIL('torus-whole', '#43');

/** Signed volume (tetrahedra from the origin) and the z range of every solid's mesh. */
function measure(text) {
  const read = readStep(new TextEncoder().encode(text), { tol: TOL });
  let vol = 0, zmin = Infinity, zmax = -Infinity, tris = 0;
  for (const s of read.solids) {
    const P = s.positions, I = s.indices;
    for (let k = 0; k < I.length; k += 3) {
      const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2];
      vol += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
      tris++;
    }
    for (let k = 2; k < P.length; k += 3) { zmin = Math.min(zmin, P[k]); zmax = Math.max(zmax, P[k]); }
  }
  return { vol, zmin, zmax, tris, solids: read.solids.length, failed: read.counts.failedFaces };
}

section('cc-step: a torus face between two circles round its axis');
for (const h of [4, -4, 0, 7]) {
  for (const part of ['below', 'above']) {
    for (const axisUp of [true, false]) {
      for (const innerFirst of [false, true]) {
        const want = part === 'below' ? below(h) : WHOLE - below(h);
        const label = `torus ${part} z = ${h}, surface axis ${axisUp ? '+z' : '−z'}, ${innerFirst ? 'inner' : 'outer'} bound first`;
        let m = null, why = '';
        try { m = measure(cutTorus({ h, part, axisUp, innerFirst })); } catch (e) { why = String(e && (e.code || e.message)); }
        if (!m) { ok(false, `${label}: read (${why})`); continue; }
        const rel = Math.abs(m.vol - want) / want;
        // the right side of the plane: the band on the other side reaches r from the plane's far side
        const side = part === 'below' ? m.zmax <= h + 1e-6 && m.zmin < -r + 0.5 : m.zmin >= h - 1e-6 && m.zmax > r - 0.5;
        ok(m.solids === 1 && m.failed === 0 && rel < 2e-2 && side,
          `${label}: one solid, volume ${m.vol.toFixed(1)} (${want.toFixed(1)}, rel ${rel.toExponential(2)}), z ${m.zmin.toFixed(3)} … ${m.zmax.toFixed(3)}, ${m.tris} triangles`);
      }
    }
  }
}

section('cc-step: the whole torus');
{
  const m = measure(wholeTorus());
  const rel = Math.abs(m.vol - WHOLE) / WHOLE;
  ok(m.solids === 1 && m.failed === 0 && rel < 2e-2, `a torus face with no bound: volume ${m.vol.toFixed(1)} (${WHOLE.toFixed(1)}, rel ${rel.toExponential(2)}), ${m.tris} triangles`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
