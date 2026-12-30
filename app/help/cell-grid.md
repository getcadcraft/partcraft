---
title: Cell grid: fill an outline with cells and cut them through the part
summary: Pick a sketch outline or a flat face, choose round, square, hexagonal or slot cells with a wall between them, and cut every cell that fits through the part in one step. For vents, grilles and lightening.
section: tasks
order: 65
keywords: cell grid, vent, vents, ventilation, grille, speaker grille, honeycomb, hexagon, perforate, perforation, lightening, holes in a pattern, fill, slots, enclosure, bracket, pocket
---

**Cell grid** fills an outline with cells and cuts them out of the part in one history step: a vent in an enclosure, a grille over a speaker, lightening holes in a bracket. You choose the shape and the size; the cells that fit are cut, and they follow the outline when you change it.

For a six-sided panel on its own, from typed sizes, use Honeycomb panel in [Printed hardware](topic:printed-hardware).

It is under **Pattern** in the ribbon, in the Features toolbar group, and under **More** in the Features group, as {{ui:Cell grid}}.

## The outline

- **A sketch**: draw one or more closed shapes in a sketch (on a face of the part, or on a plane) and choose {{ui:Cell grid}}. A shape inside another is a hole: the cells keep out of it. Several separate shapes are filled with one grid.
- **A round wall**: select the outside or inside wall of a tube (or any straight round wall) and choose {{ui:Cell grid}}: see *A grid round a wall* below.
- **A flat face**: select a flat face of the part and choose {{ui:Cell grid}}. The outline is the face's outer edge less its holes, so the cells keep clear of a hole that is already there. The rows run along the longest straight edge of the face.

An open sketch, a sketch that crosses itself and a face that is gone are refused in words.

## Cells

- **Cell shape**: circle, square, hexagon (a honeycomb), slot or teardrop. The size is the diameter of a circle, the side of a square, the width across the flats of a hexagon, or the width of a slot. A slot also has a **Slot length**, end to end. A teardrop is a circle of that size with two straight sides meeting at a point: the **Tip angle** (60 to 120 degrees, 90 by default) sets the point, and **Point toward** turns it up the rows, down, or to a typed angle. A hole with a point on top prints standing without support. The point makes the cell reach farther than its size, so the rows are spaced wider to keep the wall.
- **Wall between cells**: the material left between two cells.
- **Margin to the outline**: the material kept between the cells and the outline. The outline is taken in by the margin first, and the cells are laid in what is left.
- **Layout**: straight rows, or staggered rows (every second row shifted by half a cell). A hexagon grid is always a honeycomb. *Random* scatters the cells with no two nearer than their size plus the wall, from a **Seed**: the same seed gives the same part on every machine and after saving, **New seed** picks another scatter. *Voronoi* makes irregular cells: the seeds are spread as for random, each cell is the area nearest its seed, taken in by half the wall so every wall is as thick as you typed. The cell shape is not used by Voronoi (it is greyed), and **Round the corners** rounds each cell. Cells thinner than the wall are dropped. Slot cells cannot be scattered at random. **Turn** rotates the grid about the middle of the area, and **Shift across** and **Shift along** move it.
- **At the edge**: *Keep whole cells only* drops every cell that would cross the margin. *Cut cells off at the margin* keeps the part of such a cell inside, and drops any piece thinner than the wall (or half the cell when the wall is bigger).
- **Cut**: through the part, or to a **Pocket depth** (the underside stays closed). **Direction** says which way from the outline plane the cells go: into the part (the default for a face or a sketch on a face), out of the plane, or both ways.

The sizes take parameters and equations, so you can drive the cell size from a variable.

## Pointed tops

With a random or Voronoi layout, **Pointed tops** gives every cell a point at the top for printing standing: the top of each cell is cut to two edges, none flatter than the **Overhang angle** (45 degrees by default) from level. The top is the way **Point toward** faces (up the rows by default). The cut only takes material off a cell, so no wall gets thinner than the wall you typed. Switched off, the cells are plain polygons.

## A grid round a wall

Pick the outside or inside wall of a tube and choose {{ui:Cell grid}}. The wall is unrolled to a rectangle (once round by the height), less the margin at both ends, the layout is laid on it, and every cell is put back on the wall and cut along the radial direction through the wall (or to the **Pocket depth**). Used all the way round, the step between cells round the wall is made a little larger so a whole number of cells fits and no seam shows. **From angle** and **To angle** (degrees round the wall) and **From height** and **To height** (0 = to the top) limit the band. Round cells are built from facets that follow the Curves setting. The walls of these cells are not named. A cone is refused in words, as is a turned grid, a random layout or a Voronoi layout over a full turn (limit the band with the angles first); a band that would cut the part in two is refused as before. Cells wider than a third of the way round the wall are refused: use a smaller size.

## A set number of holes

Under **Layout**, **Holes per row** and **Rows** (shown for straight and staggered layouts; 0 = as many as fit) set the count yourself. The block of that many cells, at the same steps as always, is centered on the middle of the area inside the margin, then turned by **Angle** and shifted by the position fields. A staggered grid with **Holes per row** 6 and **Rows** 3 has rows of 6, 5 and 6 (17 holes): the shorter rows sit half a step in so the sides of the block are even. A straight one has 18. A honeycomb of hexagons takes the counts the same way.

Type only one and the other is as many as fit with the block centered. Every cell of a typed block is whole; *Cut cells off at the margin* has no meaning for it. If a cell would reach past the margin or land on a hole in the outline, the grid is refused in words that say how many holes fit in a row and how many rows fit. On a Perforate face the margin to the sheet's edges and bend lines is kept too. On a round wall the counts work their own way (below). They are not used with a random or Voronoi layout. Saving a part with counts on a flat face or sketch writes file version 151, which older versions refuse.

### A set number of holes round a wall

On a picked round wall, **Holes per row** is how many holes go round it and **Rows** is how many rows go up it. **Row spacing (mm)** sets the distance from one row to the next, center to center; 0 takes it from the size and the wall, as for any grid.

- All the way round, the holes are spread evenly: 24 holes per row are 15 degrees apart everywhere, across the seam too. The size stays as you typed it, and the wall between holes is what is left.
- Every row holds the full count. With staggered rows each second row is turned by half a step.
- The rows are centered between the two margins, so an even number of rows sits level as well.
- **Wall between cells** is the least wall kept. If the holes would leave less, the grid is refused in words that say how many fit around. Too many rows are refused with the number that fits, and a row spacing that brings rows too close says the least you can use.
- On part of a turn (**From angle** and **To angle**) the holes per row are spread across that band, inside the margin, and every row holds the full count.
- Type only one of the two counts and the other is as many as fit.

The panel shows the holes around, the rows, the wall left between holes (measured on the picked wall) and the total. Saving a part with these writes file version 227, which older versions refuse.

Example: a tube 60 mm across with a 2 mm wall, 40 mm high. Choose its outside wall, {{ui:Cell grid}}, circle 4, straight rows, **Holes per row** 24 and **Rows** 5: 120 holes in five level rings.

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
- Saving a part with a Cell grid writes a version 8 file, which older versions refuse instead of losing the step. A teardrop, a random or Voronoi layout, pointed tops or a band on a wall write a newer file version that older versions refuse in the same way.

## Not built yet

Raised cells and a grid on a doubly curved face are not built. Not tried: a grid on a cone (refused), a very dense Voronoi field, a wall that already has holes. The Exact Solids setting does not build this feature: the part is built by the standard kernel as a whole and shown as a fallback. Not tried: Manufacture of a part with a Cell grid. On a sheet-metal part use [Perforate](topic:sheet-metal#perforate-a-sheet-face), which keeps the field to the sheet and its bends.

See also [Pattern and mirror features](topic:patterns-mirror), [Features](topic:features) and [Box and lid](topic:box-and-lid).
