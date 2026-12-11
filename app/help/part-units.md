---
title: Show and type sizes in inches or millimeters
summary: Pick a unit for the part once (millimeters, inches as decimals or fractions, or feet and inches) and every size box, sketch dimension and parameter value reads and takes that unit, while the part itself stays exactly as it was.
section: tasks
order: 103
keywords: units, part units, inches, millimeters, mm, in, fractions, 1/16, feet and inches, imperial, metric, size box, sketch dimension, parameter value, new part unit, display unit
---

A part keeps every size in millimeters inside. **Part units** only changes how sizes are shown and typed, so you can work in inches and a colleague can open the same part and flip it to millimeters. Nothing in the part moves when you change it.

## Pick the unit

1. Click an empty place in the model so the right panel shows the part's own properties (the {{ui:Properties}} tab).
2. Under **Units**, choose {{ui:Millimeters}}, {{ui:Inches (decimal)}}, {{ui:Inches (fractions)}} or {{ui:Feet and inches}}.
3. For fractions and feet and inches, choose **Fraction down to** the smallest fraction you want shown (1/2 inch down to 1/64 inch).

The change is one undo step. The unit is saved in the part file. A part saved before this existed, or opened in an older PartCraft, is in millimeters.

## What follows the unit

- Every length box of a feature (an extrude's depth, a hole's diameter, a pattern's spacing).
- The sketch's dimension labels and the box that opens when you double-click one, and the size boxes of fillet, chamfer, offset and rounded corners.
- The value column of the Parameters list, for the parameters that are lengths (an equation with a length unit in it, a parameter that drives a length box, or a parameter built from one). A count or a plain ratio stays a plain number. The equation text is kept exactly as you typed it, and its result is shown in the unit.

## Typing

A number with no unit is read in the part's unit. In an inch part, `2` is two inches and `1 1/2` is one and a half. A number with a unit is taken as typed: `10mm` is exactly 10 millimeters, `3/8in` is three eighths of an inch, whatever the part's unit. The box then shows the answer in the part's unit; with fractions it is the nearest fraction (10 mm shows as 3/8" at 1/16 inch and 25/64" at 1/64 inch), but the part keeps its exact size until you edit that box.

## New parts

A new part starts in the unit you picked last, kept in this browser (or this Studio profile).

## What does not change

- Angles stay in degrees and thread sizes keep their standard names.
- Scripts and G-code keep millimeters, and the assistant's tools take and give millimeters. Measure, drawings and the printed sheets keep their own unit settings; see [Dimension a drawing](topic:drawing-dimensions).
- Mass and volume in the properties stay metric.
- Parts of an add-on panel may still show millimeters.
- PartCraft has no sketch grid or snap step yet, so there is nothing of that kind to follow the unit.
