---
title: SVG drawings, STEP curves, airfoils and formula curves
summary: Bring an SVG drawing, a PDF page, an EPS drawing or the curves of a STEP file in as sketch curves, draw a NACA four-digit airfoil or one from a coordinate file you have, and draw a curve from a formula x(t), y(t) that you can change later.
section: tasks
order: 17
keywords: pdf, import pdf, pdf page, insert pdf, eps, epsf, postscript, encapsulated postscript, drawing scale, step curves, stp, wireframe, geometric curve set, import curves, airfoil, aerofoil, wing section, naca, naca 0012, naca 2412, four digit, selig, lednicer, dat file, coordinates, chord, formula, equation, parametric curve, x(t), y(t), function curve, math curve, sine wave, spiral, cycloid, involute, ellipse formula, svg, svg file, import svg, insert svg, vector drawing, logo, inkscape, illustrator, path, bezier, outline from svg
---

These tools are under {{ui:More}} at the end of the sketch tools (in the Feature tree style's ribbon: {{ui:More}} in the Draw panel). The airfoil and formula tools each make one fit spline that passes exactly through the points it computes, so it builds like any spline you draw: a closed one is a profile for {{ui:Extrude}}, {{ui:Cut}} and the other features. On the Exact Solids add-on a spline profile is built on the mesh kernel, as for other splines (see [Ellipses, conics, tangent arcs and splines](topic:sketch-curves)).

A photo or a scanned drawing is not brought in as curves; keep it in view and draw over it with [Reference pictures](topic:reference-pictures).

## An SVG drawing

1. Choose {{ui:SVG, PDF, EPS or STEP curves}} and pick the `.svg` file. The status line says how many curves the file has and its size in mm, as the file sizes it.
2. The drawing's outline now follows the pointer at that size, with its lower-left corner at the pointer (it snaps to the origin, points and curves as other tools do). Before you click you can change it:
   - type a width and press **Enter** (the height follows, so the drawing keeps its shape);
   - **R** turns it 90° counter-clockwise, **Shift+R** clockwise; **A** asks for any angle, counter-clockwise from the file's own;
   - **H** mirrors what you see left to right, **V** top to bottom;
   - **O** turns **Strokes as outlines** on or off (off to start; offered when the file has strokes, see below).
3. Click to put the curves where the outline is. One {{ui:Undo}} takes them all out again. **Esc** leaves without adding anything.

You can also type `#x, y` to place the corner at exact coordinates. On a touch screen, hold a finger still to type a width, then tap to place; turning and mirroring need a keyboard. The outline of a large file is drawn thinned so it moves easily; what is placed is complete.

What comes in is the same geometry, not a tracing: lines stay lines; the curves of a path (cubic and quadratic Béziers) become control splines on the file's own control points; circles and round arcs become sketch circles and arcs; an ellipse, or a circle the file stretches, becomes pieces of at most 90° that are the ellipse exactly. Rectangles (also rounded ones), polygons, polylines, groups with their transforms and copies made with `<use>` all come in. Ends that meet in the file share one sketch point, so a closed outline is a profile you can extrude, and a shape inside another one is a hole. The status line says how many closed loops it found.

Sizes: a file whose root gives a width and height in mm, cm, inches or points with a view box comes in at that size. A file that gives no unit is read as screen pixels, 96 to the inch, and the status line says so: type the width you want. The SVG's y runs down the page and the sketch's runs up, so the drawing is turned over to look as it did. Pictures and anything hidden are left out and counted (keep a picture in view with [Reference pictures](topic:reference-pictures)).

**Text** comes in as sketch text, one text for each line: the words, the place, the size from `font-size`, the angle from the transforms, `text-anchor` as left, centre or right, bold and italic. The family becomes sans, serif or mono (Arial, Times, Courier and the generic names are known; any other name is drawn in sans and the status line names it). You can change the words later like any sketch text, and Extrude builds the letters. A text that is skewed, stretched unevenly or mirrored, text on a path, and text with no font size are left out; the status line counts them with the reason. Up to 200 texts, 500 characters each. Size, family and style are read from the element, its `tspan` and the groups around it, and from a `style` attribute; classes and `<style>` blocks are not read. Right-to-left and vertical text are not handled.

**Strokes as outlines**: by default a stroked line or shape comes in as its centre line. Press **O** while placing and every element with a stroke width above zero comes in as the closed outline of that width instead: butt, round or square ends and miter, round or bevel corners are followed, a closed shape gives an outer and an inner loop, and a shape that also has a fill keeps its fill outline too. A curved centre line is cut into short straight pieces for the outline (within 0.2 % of the half width). Where a bend is tighter than half the width the outline would fold over itself: that element keeps its centre line and the status line counts it. Dashes are not applied. A file over 20 MB or with more than 50,000 curves is refused.

The pieces have no relations between them except their shared ends. To make them editable with dimensions, use {{ui:Add missing relations}} (see [Move, rotate, scale, split and check a sketch](topic:sketch-edit)). Lines and arcs build on the mesh kernel and in Exact Solids like drawn ones; splines build as other splines do.

## PDF and EPS

The same {{ui:SVG, PDF, EPS or STEP curves}} tool takes a `.pdf`, `.eps` or `.epsf` file and brings in the line work of one page as exact curves. This is in the lab build.

1. Choose the tool and pick the file.
2. A PDF with several pages asks for the page first: type the number in the {{ui:Page}} box (the number of pages and that page's size in mm stand beside it) and press **Enter**, or click {{ui:Bring in}}.
3. The outline follows the pointer, as for an SVG. Two boxes stand over the sketch: {{ui:Width in mm}} and {{ui:Scale}}. Type either one and the other follows. **R**, **H**, **V** and **A** turn and mirror as for an SVG, and typing a digit in the sketch goes to the width box.
4. Click to place the lower-left corner of what is drawn. One {{ui:Undo}} takes it all out. **Esc** leaves without adding anything.

**True size and scale.** At 1:1 the curves have the size they have on the printed page (PDF and EPS measure in points, 1/72 inch). For a drawing made to scale, type the drawing's scale: at **1:50** a 40 mm line on paper is 2000 mm in the sketch.

**What comes in.** Straight pieces become lines. Curves become control splines of degree 3 on the file's own control points; both formats draw a circle as four such curves, so a circle arrives as four splines that are the file's curves exactly, not as a sketch circle. Closed outlines share their points, so they are profiles for {{ui:Extrude}}. A curve that ends in nothing keeps the profile open: delete it, or join it, before you extrude. A shape that is filled and stroked comes in once. A shape that is only filled gives its outline.

**What is left out** is counted in the status line by kind: text, pictures, shaded fills, clipping (the curves come in uncut) and a white rectangle that only paints the page. In an EPS file, shaded fills are counted with the pictures. Line widths, dashes and colors are not kept.

**Refused:** a PDF protected with a password; a file that is none of the accepted kinds; a page that draws more than 20,000 curves; a page number the file does not have; a file over 20 MB. A page with nothing that can become a curve adds nothing.

**Not built:** text as outlines, pictures, choosing layers of a PDF, and PostScript files of several pages (only EPS, one drawing). An EPS file is read by the app's own small interpreter; a file that draws in unusual ways may come in incomplete.

## The curves of a STEP file

The same {{ui:SVG, PDF, EPS or STEP curves}} tool takes a `.step` or `.stp` file that holds **loose curves**: an outline or construction lines written on their own (a geometric curve set or a wireframe), not the edges of a solid. They come in exact: lines as lines, circles and arcs as sketch circles and arcs, a spline as a control spline on the file's own control points, degree and weights, and an ellipse as an SVG ellipse does (pieces of at most 90° that are the ellipse exactly). Ends that meet are joined, and the status line says how many closed loops there are. A file in inches or other units comes in at its true size.

- The curves are laid flat from the plane they lie in. A plane parallel to the file's XY keeps the file's X and Y; a tilted or upright plane is seen from one side, and it may arrive turned in the sketch (**R** and **A** turn it). Sizes do not change.
- If the curves lie in more than one plane, the plane with the most curves comes in and the status line counts the curves left out.
- The outline follows the pointer as for a drawing, but it goes by **the start of the first curve**, not by the lower-left corner: click where that point belongs (`#0, 0` puts it on the origin). One {{ui:Undo}} takes the curves out again.
- A file with solids and no loose curves is refused: open or import it as a solid instead (see [Open a STEP file and build on it](topic:import-step)).

To insert them, in an open sketch:

1. Choose {{ui:SVG, PDF, EPS or STEP curves}} and pick the `.step` or `.stp` file. The status line gives the number of curves, their size in mm and anything left out.
2. Move the pointer to place the outline. Type a width and press **Enter** to scale it, press **R** or **A** to turn it, **H** or **V** to mirror it.
3. Click to put the curves in the sketch.

This is in the lab build. The limits: a file of up to 300 MB and 50,000 curves. Curves placed by an assembly structure are read where the file stores them. A kind of curve that is not read is skipped and named. The tests used small files written by hand; files saved by other programs, very large files, touch screens and the Studio windows have not been tried.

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

For a 3D curve, x(t), y(t) and z(t) in the {{ui:Surfaces}} workspace, see the help "Freeform surfaces (NURBS)", section Curve from formulas: there the angles are in **radians**, unlike here.

1. Choose {{ui:Formula curve}} and click where the formula's origin (x = 0, y = 0) goes.
2. Type x(t), then y(t). Use `t` for the variable; the same functions and units as the parameter table work, and **trigonometry is in degrees** (`sin(90)` is 1).
3. Type where t starts and ends and, if you like, how many steps: for example `0, 360, 72`.

When the curve ends where it starts, it is closed. Examples: `20*cos(t)` and `10*sin(t)` from 0 to 360 is an ellipse 40 × 20; `t/10` and `5*sin(t)` from 0 to 720 is two waves of a sine curve; `t/36*cos(t)` and `t/36*sin(t)` from 0 to 1080 is a spiral. A formula that has no value somewhere in the range (it divides by zero, or takes the root of a negative number) is refused, and the message says at which t.

**Change it later:** select the curve, choose {{ui:Formula curve}} again and click anywhere in the sketch. The boxes start with its formula; the new curve takes the old one's place. If you drag its points by hand, the curve keeps the formula it came from: changing it through {{ui:Formula curve}} puts the whole curve back on the formula.

A part with a formula curve is saved as file version 8, so versions before 0.13, which would drop the formula, say the file is from a newer version.
