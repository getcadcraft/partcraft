// A 60 x 40 x 6 mm plate with three holes and rounded upright edges.
//   node tools/partcraft-cli/partcraft.mjs run tools/partcraft-cli/examples/plate.ts --new --out plate.partcraft.json
const outline = part.sketch('top', { name: 'Outline' });
outline.rect(0, 0, 60, 40);
const plate = part.extrude(outline, 6, { name: 'Plate' });
const hole = part.hole({ on: plate, face: 'end', at: [10, 20], diameter: 5 });
part.pattern(hole, { kind: 'linear', count: 3, step: [20, 0] });
part.fillet({ where: 'vertical', radius: 3 });
