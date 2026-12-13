---
title: Show and type sizes in millimeters, centimeters, meters or inches
summary: Pick a unit for the part once (millimeters, centimeters, meters, inches as decimals or fractions, or feet and inches) and every size box, sketch dimension and parameter value reads and takes that unit, while the part itself stays exactly as it was.
section: tasks
order: 103
keywords: centimeters, cm, meters, m, unit switch, status bar, sketch grid, grid snap, units, part units, inches, millimeters, mm, in, fractions, 1/16, feet and inches, imperial, metric, size box, sketch dimension, parameter value, new part unit, display unit
---

A part keeps every size in millimeters inside. **Part units** only changes how sizes are shown and typed, so you can work in inches and a colleague can open the same part and flip it to millimeters. Nothing in the part moves when you change it.

## Pick the unit

1. Click an empty place in the model so the right panel shows the part's own properties (the {{ui:Properties}} tab).
2. Under **Units**, choose {{ui:Millimeters}}, {{ui:Centimeters}}, {{ui:Meters}}, {{ui:Inches (decimal)}}, {{ui:Inches (fractions)}} or {{ui:Feet and inches}}.
3. For fractions and feet and inches, choose **Fraction down to** the smallest fraction you want shown (1/2 inch down to 1/64 inch).

4. Under **Units** also pick **Decimal places**: as needed (up to four, trailing zeros left off, as before) or 0 to 4 places. With 3 places a 25.4 mm length reads 2.540 in a centimeter part. Fractions keep their step. The places apply to the size boxes, the history rows, the sketch labels and Measure; angles and counts do not change. A part in millimeters can keep places too (a 12.3456 mm length reads 12.35 with 2 places). The choice is stored with the part (no file version change); a part saved without it behaves as before.

The same choices sit at the bottom of the window, on the status bar (also in the Manufacture workspace): the unit switch changes the part unit and the decimal places choice beside it changes the places, each in one click.

The change is one undo step. The unit is saved in the part file. A part saved before this existed, or opened in an older PartCraft, is in millimeters.

## What follows the unit

- Every length box of a feature (an extrude's depth, a hole's diameter, a pattern's spacing).
- The sketch's dimension labels and the box that opens when you double-click one, and the size boxes of fillet, chamfer, offset and rounded corners.
- The value column of the Parameters list, for the parameters that are lengths (an equation with a length unit in it, a parameter that drives a length box, or a parameter built from one). A count or a plain ratio stays a plain number. The equation text is kept exactly as you typed it, and its result is shown in the unit.

## Typing

A number with no unit is read in the part's unit. In an inch part, `2` is two inches and `1 1/2` is one and a half; in a centimeter part `2` is 20 millimeters, and in a meter part `2` is 2000 millimeters. The conversions are exact (10, 1000 and 25.4 millimeters), so a number typed and shown again gives back the same size. A number with a unit is taken as typed: `10mm` is exactly 10 millimeters, `3/8in` is three eighths of an inch, whatever the part's unit. The box then shows the answer in the part's unit; with fractions it is the nearest fraction (10 mm shows as 3/8" at 1/16 inch and 25/64" at 1/64 inch), but the part keeps its exact size until you edit that box.

## New parts

A new part starts in the unit you picked last, kept in this browser (or this Studio profile).

## What does not change

- Angles stay in degrees and thread sizes keep their standard names.
- Scripts and G-code keep millimeters, and the assistant's tools take and give millimeters. Measure, drawings and the printed sheets keep their own unit settings; see [Dimension a drawing](topic:drawing-dimensions).
- Mass in the properties stays metric (grams and kilograms).
- A custom unit, a custom grid spacing, and the readouts of Hairs, Draft and Compare are not built yet; drawings stay in their own units.
- Parts of an add-on panel may still show millimeters.

## Measure follows the unit

Until you pick a unit in Measure itself, it answers in the part's unit: lengths, points, areas and volumes (for example 10 cm, 4 cm² and 2 cm³). Measure's own {{ui:Units}} choice (millimeters, centimeters, meters, inches, feet and inches) replaces it and is kept in the file. Mass stays in grams and kilograms. Drawings keep their own unit (millimeters, inches, feet and inches).

## A sketch grid in the part unit

On the sketch bar, press {{ui:Grid}} to show a grid on the sketch plane and snap to it. The lines are whole steps of the part unit (for example 10 mm, 1 cm, 1/4 in or 1 ft) and the spacing follows the zoom: zoom in and the grid gets finer, zoom out and it gets coarser. The button names the spacing now. A point you click lands on the nearest line unless it is near an existing point or curve, which win. The grid starts at the sketch's own origin. It is a display and a snap only: switching it off leaves what you drew where it is. Whether it is on is kept in this browser.
