---
title: SVG drawings, airfoils and formula curves
summary: Bring an SVG drawing in as sketch curves, draw a NACA four-digit airfoil or one from a coordinate file you have, and draw a curve from a formula x(t), y(t) that you can change later.
section: tasks
order: 17
keywords: airfoil, aerofoil, wing section, naca, naca 0012, naca 2412, four digit, selig, lednicer, dat file, coordinates, chord, formula, equation, parametric curve, x(t), y(t), function curve, math curve, sine wave, spiral, cycloid, involute, ellipse formula, svg, svg file, import svg, insert svg, vector drawing, logo, inkscape, illustrator, path, bezier, outline from svg
---

These tools are under {{ui:More}} at the end of the sketch tools (in the Feature tree style's ribbon: {{ui:More}} in the Draw panel). The airfoil and formula tools each make one fit spline that passes exactly through the points it computes, so it builds like any spline you draw: a closed one is a profile for {{ui:Extrude}}, {{ui:Cut}} and the other features. On the Exact Solids add-on a spline profile is built on the mesh kernel, as for other splines (see [Ellipses, conics, tangent arcs and splines](topic:sketch-curves)).

## An SVG drawing

1. Choose {{ui:SVG drawing}} and click where the drawing's lower-left corner goes, then pick the `.svg` file.
2. The status line says how many curves the file has and its size in mm, as the file sizes it. Type the width you want (the box starts at the file's own width); the height follows, so the drawing keeps its shape.

What comes in is the same geometry, not a tracing: lines stay lines; the curves of a path (cubic and quadratic Béziers) become control splines on the file's own control points; circles and round arcs become sketch circles and arcs; an ellipse, or a circle the file stretches, becomes pieces of at most 90° that are the ellipse exactly. Rectangles (also rounded ones), polygons, polylines, groups with their transforms and copies made with `<use>` all come in. Ends that meet in the file share one sketch point, so a closed outline is a profile you can extrude, and a shape inside another one is a hole. The status line says how many closed loops it found.

Sizes: a file whose root gives a width and height in mm, cm, inches or points with a view box comes in at that size. A file that gives no unit is read as screen pixels, 96 to the inch, and the status line says so: type the width you want. The SVG's y runs down the page and the sketch's runs up, so the drawing is turned over to look as it did. Text, pictures and anything hidden are left out and counted; turn text into paths in your drawing program first, or use {{ui:Text}} in the sketch. A file over 20 MB or with more than 50,000 curves is refused.

The pieces have no relations between them except their shared ends. To make them editable with dimensions, use {{ui:Add missing relations}} (see [Move, rotate, scale, split and check a sketch](topic:sketch-edit)). Lines and arcs build on the mesh kernel and in Exact Solids like drawn ones; splines build as other splines do.

## A NACA four-digit airfoil

1. Choose {{ui:NACA airfoil}} and click where the leading edge goes.
2. Type the four digits, for example `2412`: the first is the camber in percent of the chord, the second where the camber is highest in tenths of the chord, the last two the thickness in percent. `0012` is a symmetric section 12 % thick.
3. Type the chord length.

The section comes from the published four-digit formulas (mean line and thickness), with the trailing edge closed (the formula's last coefficient −0.1036), as 81 points spaced closer together at both edges. The chord lies along the sketch's x direction: rotate it with {{ui:Rotate}} for an angle of attack (see [Move, rotate, scale, split and check a sketch](topic:sketch-edit)).

## An airfoil from a coordinate file

1. Choose {{ui:Airfoil from a file}}, click where the leading edge goes, and pick the file.
2. Type the chord length.

The file is plain text with one point per line, x then y. Both common layouts are read: **Selig** (from the trailing edge over the top to the leading edge and back under it; the first line may be a name) and **Lednicer** (a line with the number of points on each side, then the upper side and the lower side, each from the leading edge). The points are scaled to the chord you type, with the leading edge at your click. When the file's trailing edge is open, a straight line closes it.

## A curve from a formula

1. Choose {{ui:Formula curve}} and click where the formula's origin (x = 0, y = 0) goes.
2. Type x(t), then y(t). Use `t` for the variable; the same functions and units as the parameter table work, and **trigonometry is in degrees** (`sin(90)` is 1).
3. Type where t starts and ends and, if you like, how many steps: for example `0, 360, 72`.

When the curve ends where it starts, it is closed. Examples: `20*cos(t)` and `10*sin(t)` from 0 to 360 is an ellipse 40 × 20; `t/10` and `5*sin(t)` from 0 to 720 is two waves of a sine curve; `t/36*cos(t)` and `t/36*sin(t)` from 0 to 1080 is a spiral. A formula that has no value somewhere in the range (it divides by zero, or takes the root of a negative number) is refused, and the message says at which t.

**Change it later:** select the curve, choose {{ui:Formula curve}} again and click anywhere in the sketch. The boxes start with its formula; the new curve takes the old one's place. If you drag its points by hand, the curve keeps the formula it came from: changing it through {{ui:Formula curve}} puts the whole curve back on the formula.

A part with a formula curve is saved as file version 8, so versions before 0.13, which would drop the formula, say the file is from a newer version.
