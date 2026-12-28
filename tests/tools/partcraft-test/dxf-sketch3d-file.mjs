// MW.1509: the test drawing of the brief, shared by the Node and the browser test (no imports: plain text DXF).
export const dxf = (units, entities) => [[0, 'SECTION'], [2, 'HEADER'], [9, '$ACADVER'], [1, 'AC1015'], [9, '$INSUNITS'], [70, units], [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES'], ...entities, [0, 'ENDSEC'], [0, 'EOF']].map(([c, v]) => c + '\n' + v).join('\n') + '\n';
export const LINE = (l, a, b) => [[0, 'LINE'], [8, l], [10, a[0]], [20, a[1]], [30, a[2]], [11, b[0]], [21, b[1]], [31, b[2]]];
export const LW = (l, pts, z, closed = true, bulges = []) => [[0, 'LWPOLYLINE'], [8, l], [90, pts.length], [70, closed ? 1 : 0], [38, z], ...pts.flatMap(([x, y], i) => [[10, x], [20, y], ...(bulges[i] ? [[42, bulges[i]]] : [])])];
export const P3 = (l, pts) => [[0, 'POLYLINE'], [8, l], [66, 1], [70, 8], [10, 0], [20, 0], [30, 0], ...pts.flatMap((p) => [[0, 'VERTEX'], [8, l], [70, 32], [10, p[0]], [20, p[1]], [30, p[2]]]), [0, 'SEQEND']];
export const ARC = (l, c, r, a0, a1, ex = [0, 0, 1]) => [[0, 'ARC'], [8, l], [10, c[0]], [20, c[1]], [30, c[2]], [40, r], [210, ex[0]], [220, ex[1]], [230, ex[2]], [50, a0], [51, a1]];
export const CIRCLE = (l, c, r) => [[0, 'CIRCLE'], [8, l], [10, c[0]], [20, c[1]], [30, c[2]], [40, r]];

const turn = 10 * Math.PI / 180;
export const BOTTOM = [[-20, -10], [20, -10], [20, 10], [-20, 10]];
export const TOP = BOTTOM.map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
export const HEIGHT = 25;
export const PATH = [[60, 0, 0], [60, 0, 20], [75, 0, 35], [75, 20, 35], [95, 20, 35]];
/** The two rectangles (the top one turned 10°), four joining lines, an arc in a tilted plane, a circle at z 40, a 3D polyline. */
export const MAIN = [
  ...LW('BASE', BOTTOM, 0), ...LW('TOP', TOP, HEIGHT),
  ...BOTTOM.flatMap((p, i) => LINE('POSTS', [p[0], p[1], 0], [TOP[i][0], TOP[i][1], HEIGHT])),
  ...ARC('ARC', [-50, 0, 4], 8, 0, 120, [0, -0.6, 0.8]),
  ...CIRCLE('RING', [0, 0, 40], 10),
  ...P3('PATH', PATH),
];
export const MAIN_TEXT = dxf(4, MAIN);
