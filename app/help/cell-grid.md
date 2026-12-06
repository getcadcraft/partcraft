---
title: Cell grid: fill an outline with cells and cut them through the part
summary: Pick a sketch outline or a flat face, choose round, square, hexagonal or slot cells with a wall between them, and cut every cell that fits through the part in one step. For vents, grilles and lightening.
section: tasks
order: 65
keywords: cell grid, vent, vents, ventilation, grille, speaker grille, honeycomb, hexagon, perforate, perforation, lightening, holes in a pattern, fill, slots, enclosure, bracket, pocket
---

**Cell grid** fills an outline with cells and cuts them out of the part in one history step: a vent in an enclosure, a grille over a speaker, lightening holes in a bracket. You choose the shape and the size; the cells that fit are cut, and they follow the outline when you change it.

It is under **Pattern** in the ribbon, in the Features toolbar group, and under **More** in the Features group, as {{ui:Cell grid}}.

## The outline

- **A sketch**: draw one or more closed shapes in a sketch (on a face of the part, or on a plane) and choose {{ui:Cell grid}}. A shape inside another is a hole: the cells keep out of it. Several separate shapes are filled with one grid.
- **A flat face**: select a flat face of the part and choose {{ui:Cell grid}}. The outline is the face's outer edge less its holes, so the cells keep clear of a hole that is already there. The rows run along the longest straight edge of the face.

An open sketch, a sketch that crosses itself and a face that is gone are refused in words.

## Cells

- **Cell shape**: circle, square, hexagon (a honeycomb) or slot. The size is the diameter of a circle, the side of a square, the width across the flats of a hexagon, or the width of a slot. A slot also has a **Slot length**, end to end.
- **Wall between cells**: the material left between two cells.
- **Margin to the outline**: the material kept between the cells and the outline. The outline is taken in by the margin first, and the cells are laid in what is left.
- **Layout**: straight rows, or staggered rows (every second row shifted by half a cell). A hexagon grid is always a honeycomb. **Turn** rotates the grid about the middle of the area, and **Shift across** and **Shift along** move it.
- **At the edge**: *Keep whole cells only* drops every cell that would cross the margin. *Cut cells off at the margin* keeps the part of such a cell inside, and drops any piece thinner than the wall (or half the cell when the wall is bigger).
- **Cut**: through the part, or to a **Pocket depth** (the underside stays closed). **Direction** says which way from the outline plane the cells go: into the part (the default for a face or a sketch on a face), out of the plane, or both ways.

The sizes take parameters and equations, so you can drive the cell size from a variable.

## What the panel tells you

Under the panel: the number of cells, the percent of the outline that is open, and the smallest wall in millimeters. The open share is the cell area over the area left after the margin.

## Worked example

1. Extrude a plate 100 by 60 by 3. Sketch a 60 by 30 rectangle on its top face.
2. Choose {{ui:Cell grid}}: hexagon, size 6, wall 1.5, margin 2, through. The plate gets a honeycomb of 19 holes inside the rectangle, none closer than 2 mm to its edge.
3. Change the rectangle to 80 by 30: more cells, the same step. Give the size a parameter and change it: the grid follows.
4. Try circles with staggered rows turned by 30 degrees, squares in straight rows, or slots. On a circular outline try *Cut cells off at the margin*.

## Refused in words

A margin that takes in the whole outline, a size or wall of zero or less, a slot shorter than it is wide, no cell that fits, more than 5,000 cells (the message says how many and suggests a larger size), a cut that goes away from the part, and a grid that would cut the part in two. The part is left as it was.

## Good to know

- All the cells are cut in one step. Walls are named for later features while there are not too many cells; a very large grid leaves its walls unnamed (the panel says so).
- Round cells are built from facets, so the open area follows the Curves setting and is a little under the exact value.
- Saving a part with a Cell grid writes a version 8 file, which older versions refuse instead of losing the step.

## Not built yet

Raised cells, a grid on a curved wall such as a tube, and random or Voronoi cell shapes are not built. The Exact Solids setting does not build this feature: the part is built by the standard kernel as a whole and shown as a fallback. Not tried: a Cell grid on a sheet-metal part and its flat pattern, and Manufacture of a part with a Cell grid.

See also [Pattern and mirror features](topic:patterns-mirror), [Features](topic:features) and [Box and lid](topic:box-and-lid).
