---
title: Show and type sizes in millimeters, centimeters, meters or inches
summary: Pick a unit for the part once (millimeters, centimeters, meters, inches as decimals or fractions, or feet and inches) and every size box, sketch dimension and parameter value reads and takes that unit, while the part itself stays exactly as it was.
section: tasks
order: 103
keywords: centimeters, cm, meters, m, decimal feet, ft, your own unit, custom unit, grid spacing, drawings in centimeters, unit switch, status bar, sketch grid, grid snap, units, part units, inches, millimeters, mm, in, fractions, 1/16, feet and inches, imperial, metric, size box, sketch dimension, parameter value, new part unit, display unit
---

A part keeps every size in millimeters inside. **Part units** only changes how sizes are shown and typed, so you can work in inches and a colleague can open the same part and flip it to millimeters. Nothing in the part moves when you change it.

## Pick the unit

1. Click an empty place in the model so the right panel shows the part's own properties (the {{ui:Properties}} tab).
2. Under **Units**, choose {{ui:Millimeters}}, {{ui:Centimeters}}, {{ui:Meters}}, {{ui:Decimal feet}}, {{ui:Inches (decimal)}}, {{ui:Inches (fractions)}}, {{ui:Feet and inches}} or {{ui:Your own unit…}} (see below).
3. For fractions and feet and inches, choose **Fraction down to** the smallest fraction you want shown (1/2 inch down to 1/64 inch).

4. Under **Units** also pick **Decimal places**: as needed (up to four, trailing zeros left off, as before) or 0 to 4 places. With 3 places a 25.4 mm length reads 2.540 in a centimeter part. Fractions keep their step. The places apply to the size boxes, the history rows, the sketch labels and Measure; angles and counts do not change. A part in millimeters can keep places too (a 12.3456 mm length reads 12.35 with 2 places). The choice is stored with the part (no file version change); a part saved without it behaves as before.

The same choices sit at the bottom of the window, on the status bar (also in the Manufacture workspace): the unit switch changes the part unit and the decimal places choice beside it changes the places, each in one click.

The change is one undo step. The unit is saved in the part file. A part saved before this existed, or opened in an older PartCraft, is in millimeters.

## What follows the unit

- Every length box of a feature (an extrude's depth, a hole's diameter, a pattern's spacing).
- The sketch's dimension labels and the box that opens when you double-click one, and the size boxes of fillet, chamfer, offset and rounded corners.
- The part's volume, area and size, and a picked face's radius and area or a body's volume, in the panels.
- The value column of the Parameters list, for the parameters that are lengths (an equation with a length unit in it, a parameter that drives a length box, or a parameter built from one). A count or a plain ratio stays a plain number. The equation text is kept exactly as you typed it, and its result is shown in the unit.

## Typing

A number with no unit is read in the part's unit. In a decimal feet part `1` is 304.8 millimeters. In an inch part, `2` is two inches and `1 1/2` is one and a half; in a centimeter part `2` is 20 millimeters, and in a meter part `2` is 2000 millimeters. The conversions are exact (10, 1000 and 25.4 millimeters), so a number typed and shown again gives back the same size. Type feet with inches without a hyphen, `3'6"`: in a box a hyphen subtracts, so `3'-6"` is three feet less six inches, even though a size is shown that way. A number with a unit is taken as typed: `10mm` is exactly 10 millimeters, `3/8in` is three eighths of an inch, whatever the part's unit. The box then shows the answer in the part's unit; with fractions it is the nearest fraction (10 mm shows as 3/8" at 1/16 inch and 25/64" at 1/64 inch), but the part keeps its exact size until you edit that box.

## A unit of your own

Choose {{ui:Your own unit…}} in the list of units (on the status bar or under {{ui:Units}}). Give it a name, a short mark written after a number, and the length of one in millimeters (or with a unit, such as `4in`), then the decimal places. For example a hand of 101.6 mm: a 203.2 mm length reads 2 in the size boxes and 2 hand in the history, on sketch dimensions and in Measure. A number typed without a unit is taken in your unit; a number with a unit is taken as typed. The part itself stays in millimeters. The unit is kept with the part and stays in the list after you switch to another. An older PartCraft shows the part in millimeters.

### In equations and parameters

In an equation put a unit right after a number (`2in`, `1.5cm`, `3ft`); a number without one is millimeters there. Lengths can be written the shop way:

- A mixed number takes the unit as a whole: `1 1/2in` is 38.1 mm.
- So does a fraction: `width + 1/2in` adds half an inch.
- Feet followed by inches are one length: `3' 6"`, `3ft 6in` and `3' 6 1/2"`. A hyphen still subtracts.

A fraction with no unit (`1/2`) is a division as always, and so is a fraction written right after a `/` or before a `^`. An equation saved by an earlier PartCraft with a fraction like `w + 1/2in` divided by two inches; it now adds half an inch.

## New parts

A new part starts in the unit you picked last, kept in this browser (or this Studio profile).

## What does not change

- Angles stay in degrees and thread sizes keep their standard names.
- Scripts and G-code keep millimeters, and the assistant's tools take and give millimeters (the part information they read also says which unit and places you see); a STEP file they export is in the part's unit, as below. Measure, drawings and the printed sheets keep their own unit settings; see [Dimension a drawing](topic:drawing-dimensions).
- Mass in the properties stays metric (grams and kilograms).
- A part drawing keeps its own unit: millimeters, centimeters, meters, decimal feet, inches, feet and inches, or your own unit (offered when the part has one). An assembly drawing stays in millimeters.
- Exported files (STL, 3MF, CSV lists) keep millimeters. A STEP file is written in the unit of the part or assembly: see below.
- Parts of an add-on panel, the Simulation workspace and a few notes outside an operation's own panel may still show millimeters.

## STEP files follow the unit

A STEP file names its length unit and holds its numbers in it. A part in inches gives a file that says inches and holds inch values, so the program that opens it shows the numbers you typed; centimeters, meters and decimal feet work the same way. Feet and inches is written in inches. A part in a unit of your own is written in millimeters, and so is the STEP file a saved web page writes.

To keep millimeters in every STEP file, tick **Write STEP files in millimeters** in Settings. From the command line, `partcraft build` and `cadcraft convert` take `--step-mm`. STEP for SolidWorks is a STEP file and follows the same rule. IGES, FreeCAD, Fusion, Rhino, USD and SolidWorks part files are not changed by any of this.

## Manufacture follows the unit

The stock, depth, step-down, tool and machine boxes and the figures beside them show and take the part's unit, and the labels name it. A box takes what a size box takes: `1/4`, `0.25`, or a length with its own unit such as `6mm`. In a part in inches, feet and inches or decimal feet, feeds read in in/min, chip load in in/tooth, cutting speed in ft/min and volumes in in³. In a centimeter, meter or own-unit part the lengths follow and feeds stay in mm/min and m/min.

Only what you see changes. The study is stored in millimeters and the G-code and toolpath files are the same, character for character, whichever unit is showing. A tool you named yourself keeps its name.

## An assembly has its own unit

A new assembly starts in the unit of the part it was made from. Switch it on the status bar while the assembly is open: its boxes (move, turn point, joint values, clearance gap, patterns, packing and print bed) and readouts follow, and the choice is saved in the assembly file. The parts inside keep their own units. An assembly file saved before this opens in millimeters.

## Measure follows the unit

Until you pick a unit in Measure itself, it answers in the part's unit: lengths, points, areas and volumes (for example 10 cm, 4 cm² and 2 cm³). Measure's own {{ui:Units}} choice (millimeters, centimeters, meters, decimal feet, inches, feet and inches) replaces it and is kept in the file. Mass stays in grams and kilograms. Drawings keep their own unit.

The readouts of {{ui:Curvature hairs}}, the curvature maps and point readings, and {{ui:Compare with a file}} (distances, the table and the tolerance box) are in the same unit as Measure: its own choice if one was made, else the drawing's unit, else the part's.

## A sketch grid in the part unit

On the sketch bar, press {{ui:Grid}} to show a grid on the sketch plane and snap to it. The lines are whole steps of the part unit (for example 10 mm, 1 cm, 1/4 in or 1 ft) and the spacing follows the zoom: zoom in and the grid gets finer, zoom out and it gets coarser. The button names the spacing now. A point you click lands on the nearest line unless it is near an existing point or curve, which win. In a decimal feet part the darker lines fall on whole feet while the lines are closer than a foot.

### A spacing of your own

Press {{ui:Spacing…}} beside {{ui:Grid}}. Type the distance between lines in the part's unit (`1/16` in an inch part, or a length with its unit such as `5mm`) and how many of those lines make one darker line, then {{ui:Set spacing}}. The grid turns on and clicks snap to that spacing at every zoom; when the lines would be too close to see, only every few are drawn, and the snap stays the same. {{ui:Automatic}} follows the zoom again. The spacing is kept with the part and is one undo step. To start new designs with it too, save it with the other [defaults for new designs](topic:settings#defaults-for-new-designs).

On a sketch the grid is off until you press {{ui:Grid}}. It starts at the sketch's own origin. It is a display and a snap only: switching it off leaves what you drew where it is. Whether it is on is kept in this browser.

## An empty part opens on a grid

A part with no features yet shows a grid on the Top plane, in its unit: 10 mm lines with a darker one every 100 mm, 1/4 in lines with a darker inch, 1 in lines with a darker foot, or 0.1 ft lines with a darker foot; a spacing of your own is used as it is. It goes away with the first feature. If you turn {{ui:Grid}} off in a sketch, empty parts open without it too.
