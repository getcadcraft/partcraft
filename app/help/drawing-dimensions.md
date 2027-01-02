---
title: Dimension a drawing, and keep it with the part
summary: Add dimensions with size tolerances to any view, bring the part's own dimensions onto the sheet, call out holes, add center marks and center lines, tidy them, and keep the drawing right when the part changes.
section: tasks
order: 141
keywords: along an edge, square to an edge, aligned to an edge, parallel to an edge, perpendicular to an edge, rotated dimension, near side, far side, tangent dimension, edge to hole, dimension, dimensions, drawing dimension, linear, aligned, angle, angular, radius, diameter, chain dimension, baseline dimension, ordinate dimension, ordinate, datum dimensioning, from one origin, jog, tolerance, plus minus, limits, deviation, fit code, reference dimension, model dimensions, drawing in one step, one-step drawing, automatic drawing, first draft, hole callout, chamfer note, center mark, center line, centre mark, bolt circle, pitch circle, ring of holes, center line dashes, tidy, update drawing, check drawing, replace model, lost dimension, dangling dimension, attach again, stale view, inches, inch drawing, fractional inches, fractions, feet and inches, imperial, decimal inches, dual dimensions, drawing units, text height, dimension text size, bigger dimensions, arrowhead size, dimension ends, arrow style, open arrow, slash, tick, architectural tick, dot at the end, no arrowhead, leader end, extension line, hide extension line, half dimension, tolerance frame on a dimension, supplementary angle, flip angle, other angle, angle to a drawn line
---

## Drawing in one step

Choose {{ui:One-step drawing}} in the toolbar's {{ui:Drawing}} group, from the model or from the sheet. (The command search calls it **Drawing in one step**.) PartCraft makes a first-draft drawing (in the lab):

- front, top, right and isometric views on a sheet picked from the part's size, at a standard scale (1:1, 1:2, 1:5, 2:1 …);
- the part's sketch and feature dimensions, each on a view that shows it true;
- one callout for each hole size, with the count (such as 4×), and center marks and center lines;
- the dimension lines laid out in rows.

The status bar says how many dimensions were placed and names the features whose dimensions no view shows true. The whole drawing is one step of {{ui:Undo}}. A part that already has a drawing is asked about first, then gets a new sheet; the sheets you have stay as they are.

A small part goes on A4, A3 or A2 at full size or enlarged; a larger one usually on A3, reduced. When the part's own dimensions already give its width, height and depth, the sheet's overall dimensions are switched off so those sizes are not written twice (tick {{ui:Overall dimensions drawn by the sheet}} in the panel to bring them back). The sheet size, scale and view positions are fixed in the drawing: change them in the panel if the part grows.

It places only dimensions the part holds, so a size nobody dimensioned is yours to add. Check the drawing before you send it out: figures on a crowded part may need to be dragged apart. It is for parts in the {{ui:Design}} workspace, not assemblies. Very long, thin parts and sheet metal parts with a flat pattern have not been tried; add a flat pattern view yourself.

## Dimension by hand

On the drawing sheet the {{ui:Dimension}} menu in the toolbar holds the dimension tools. The right panel has the same automatic commands as buttons. Every change is one step of {{ui:Undo}}. In the lab a dimension can have a color of its own: [Color for notes, dimensions and symbols](topic:drawing-notes#color-for-notes-dimensions-and-symbols).

A dimension holds the corner, edge or circle of the part you clicked, not a spot on the paper. When the part changes, the dimension moves with it and shows the new size. The figure is always measured from the part, so a view at another scale, or a broken view, still prints the true size. The views come from the mesh kernel: curved edges are drawn as short straight pieces. A radius or diameter is read from the round face the circle belongs to.

## Add a dimension

1. Choose {{ui:Dimension}}, then {{ui:Dimension}} in the menu.
2. Click a corner, the center of a circle, an edge or a circle on a view.
3. For a distance between two things, click the second one.
4. Click where the figure goes.

What you get depends on what you click:

- Two points: a level, upright or aligned dimension. Put the figure above or below the points for level, to the side for upright, anywhere else for aligned.
- One straight edge, then a place: its length.
- Two edges: the distance between them when they are parallel, else the angle between them.
- A point and an edge: the distance square to the edge.
- A circle, then a place: its diameter (an arc: its radius). Click a second point instead to measure from the circle's center.
- A circle seen from the side: the distance between its two ends, marked Ø.

{{ui:Level dimension}}, {{ui:Upright dimension}} and {{ui:Aligned dimension}} fix the direction. {{ui:Angle dimension}} takes two edges, or a corner and then a point on each side; where you put the figure picks which of the angles is read. One of the two lines may also be a straight line drawn in the view: one you drew with {{ui:Line}}, {{ui:Polyline}} or {{ui:Rectangle}} on that view, or a drawn line that is no edge of the part. Click it away from its ends. With the dimension selected, {{ui:Flip to the other angle}} shows the other angle of the pair (60° becomes 120°) on the neighboring side, and {{ui:Undo}} puts it back. When an edge stops short of the corner, you can also click empty space in line with it, past its end and within a few millimeters of its line (about 60 mm on the sheet at most): the edge is taken, and the angle sits where the two lines meet, with the edges carried on to the corner as extension lines. Click right on an edge and that edge is taken as before; a click near no edge's line still says to click an edge. Two parallel lines are refused. An angle to a drawn line makes a file that an older PartCraft cannot open. {{ui:Radius}} and {{ui:Diameter}} take a circle.

### Along an edge, or square to it (in the lab)

A dimension between two points can be measured in the direction of a straight edge instead of level, upright or straight between the points. Dimension the two points, then in the dimension's panel choose **Along an edge** or **Square to an edge** under {{ui:Measured}} and click the edge. The figure is the distance between the two points measured in that direction, and the dimension line runs that way. The edge is followed: when the part's angle changes, the dimension turns with it. If the edge is gone, the dimension keeps the direction it had, its figure ends in "(?)" and it is listed as lost; **Attach again** asks for a new edge. An edge that points straight out of the view gives no direction and is refused. The two choices are for two points in a flat view, not the isometric one. {{ui:Chain dimensions}} and {{ui:Baseline dimensions}} are level or upright only. In DXF and DWG, as for every dimension, the result is lines and text. A file with such a dimension cannot be opened by an older PartCraft.

On the isometric view an aligned dimension reads the true length. On a flat pattern, on an aligned section, and on a drawn line that is no edge of the part (the outline of a round face seen from the side, for example), the dimension holds a point of the view. It is flagged if the drawn lines move.

**To the axis of a round face (in the lab).** For {{ui:Angle dimension}}, a leg may also be a round face seen from the side: a hole, a boss or a cone. Click anywhere over the face and its axis is taken (the same axis a center line is drawn on, but no center line is added to the sheet). Click a straight edge, or the axis of another round face, for the second leg. Where an edge crosses the round face, the edge is taken; click away from the edge to take the face. A hole drilled at 30° to the top face, taken with the top edge, reads 30°; change the hole to 40° and choose {{ui:Update drawing}}, and the same dimension reads 40°. A round face seen end-on (looking into the hole) has no axis in that view: the tool says so, and you can take it from a view that sees it from the side. The smart {{ui:Dimension}} tool is not changed: a round face seen from the side still gives its diameter. If the face is deleted, the dimension is flagged and can be attached again by a click on another round face.

Press {{key:Esc}} to give up a tool.

### On a flat pattern view (in the lab)

A flat pattern view takes the same dimensions as the other views, and its figures are the true sizes in millimeters at any view scale.

- **A hole or a slot end:** with {{ui:Dimension}}, {{ui:Radius}} or {{ui:Diameter}} click on the circle or arc (a small hole may be clicked inside). A hole gives its diameter (Ø6) and an arc such as a slot end its radius.
- **A straight outer edge:** one click gives its length. A click close to a corner still takes the corner, so a corner to corner dimension works as before.
- **A bend line:** click the bend line. An edge and then a bend line that run parallel give the distance between them; two lines that do not run parallel give the angle (also with {{ui:Angle dimension}}). A hole and then a bend line give the distance from the hole's center to the line.
- **Not offered:** a bend along a curved edge, the marks of a formed shape such as a dimple or louver, and slit reliefs. {{ui:Hole callout}}, {{ui:Center mark}} and the automatic dimension commands do not work on a flat pattern view and say so.

A flat pattern has no named edges. A dimension on a circle, arc or edge holds only while the pattern still has a circle or arc of that center and size (within 0.01 mm), or a bend line with the same ends; a bend that has a number keeps its dimension when it moves. Make a hole larger and choose {{ui:Update drawing}}: the dimension is flagged **(?)**; choose {{ui:Attach again}} and click the hole to clear the flag. A drawing with these dimensions opens in this PartCraft or a newer one; an older PartCraft says the file is newer.

### Center, near side or far side of a circle

A distance between a circle or arc and a straight edge or another circle goes to the circle's center. Select the dimension and set **Measure to**:

- **Center** (as placed).
- **Near side**: to the side of the circle nearest the other thing. Against an edge the figure is smaller by the radius; between two circles it is the gap between them.
- **Far side**: to the far side; larger by the radius (or by both radii).

The figure and its extension line follow the part, so a bigger hole gives a new figure. The choice is offered where the circle is seen face on and, against an edge, where the dimension runs square to that edge.

## When edges lie over each other

This is in the lab. In a view, one line can be several edges of the part: a front edge and the back edge behind it, or a pocket's floor behind the face in front. While a dimension, symbol or leader tool waits for a pick and more than one thing lies under the pointer, a small mark beside the pointer says **1 of 2** (or more), and the one you would get is drawn thick in the view, dashed when it is hidden.

- Press {{key:Tab}} to step to the next one, {{key:Shift+Tab}} to go back. The status line says what it is: hidden or visible, how deep it lies, and the two faces that meet in the edge.
- Click to take the one shown. Moving the pointer to another place starts again at the first, which is the one nearest you.
- {{key:Shift+L}}, or pressing and holding the mouse button still, opens a list of them, front to back. Point at a row to see that edge; click it, or use Up, Down and {{key:Enter}}, to take it. {{key:Esc}} closes the list.
- A hidden edge can be taken whether or not the view draws its hidden lines. A dimension to it stays attached and is still drawn when the hidden lines are switched off.
- The dimension holds that edge of the part, so when the part changes it follows its own edge and not the one drawn over it.
- With {{ui:Ordinate dimension}}, {{key:Tab}} still takes the other axis while you place the numbers, and steps through overlapping things when the pointer is over them.

Hidden and visible are worked out for the edges under the pointer. In a section view, what was cut away hides nothing, but the cut face is not counted as something in front. Flat patterns have nothing behind them. On an [assembly drawing](topic:assembly-drawing#dimensions) the edge nearest to you is taken and {{key:Tab}} does not step.

## Dimensions to lines you draw

A {{ui:Line}}, {{ui:Joined lines}}, {{ui:Rectangle}} or {{ui:Circle}} you drew on a view (a parting line, a label area) takes dimensions like the part's own edges (in the lab). With a dimension tool, the pointer snaps to the ends and the middle of a drawn line, to the four corners and four side middles of a drawn rectangle, and to the center of a drawn circle. A corner of the part wins when both are within reach; the free snap to a view's lines is used only where no drawn point is near.

- Click two points for a level, upright or aligned dimension, between drawn points or between a drawn point and a point of the part. A click on a drawn line away from its ends gives the length of that one line. {{ui:Chain dimensions}} and {{ui:Baseline dimensions}} take drawn points too.
- {{ui:Radius dimension}} and {{ui:Diameter dimension}} take the rim of a drawn circle.
- The figure is a true size in the view, so it stays the same when the view's scale changes.
- When you move the drawn shape, the dimension follows it at once, and one {{key:Ctrl+Z}} puts both back. A dimension to a drawn point and a corner of the part follows the part when the part changes and the shape when it moves.
- Delete the shape and its dimensions stay, marked (?) at their last place, and are counted in the status bar. {{ui:Attach again}} takes a point of the part, or a point of a shape you draw again, for each lost end.
- Copying a drawn shape does not copy its dimensions.

A drawn shape on the paper itself (started outside every view) has no scale and takes no dimensions. Ordinate series, hole callouts, center marks and angle dimensions between a point and two lines do not take drawn points; an angle takes a drawn line as before. Hatch outlines are not offered either. A part with such a dimension opens in this version of PartCraft or newer: an older one says the file is from a newer version and does not open it.

## Chain and baseline dimensions

Choose {{ui:Chain dimensions}} or {{ui:Baseline dimensions}} and click the points one after another. Then click away from the points to place the row. A chain measures from each point to the next, in one row. A baseline measures everything from the first point you clicked, the longer dimensions further out. Each one is its own dimension afterwards.

## Ordinate dimensions

An ordinate dimension gives a point its distance from one origin, so a plate full of holes and steps needs no stacked dimension lines (in the lab). To learn it on a plate you make yourself, with pictures, see [Ordinate dimensions from one corner](topic:ordinate-dimensions).

1. Choose {{ui:Ordinate dimensions}} and click the origin in a view, such as the lower left corner.
2. Move the pointer. A thin line through the origin shows the axis that will be measured: across, with the numbers above or below the view, or up, with the numbers left or right of it. {{key:Tab}} takes the other axis. Click where the numbers go.
3. Click point after point: corners, edge middles, hole centers, or a straight edge square to the axis. Each number appears at once. {{key:Backspace}} takes the last one away; {{key:Enter}} or {{key:Esc}} ends the series.

**A worked plate.** Take a plate 120 × 80 mm with holes at X 15, 40, 40.8 and 100. Click the lower left corner, click below the view, then the four hole centers and the right edge. The row reads 0, 15, 40, 40.8, 100, 120. The 40 and the 40.8 would lie on each other, so they are moved apart and their witness lines bend. For the heights, start a second series at the same corner and click left of the view.

- The numbers are true sizes in the drawing's units, whatever the view's scale. A point left of or below the origin reads its distance too, without a minus sign.
- Click a number to select its series. {{ui:Add points}} goes on from the same origin.
- Drag a number to slide it along the row. {{ui:Delete number}}, or the {{key:Delete}} key, removes the picked number alone; deleting the origin's 0 deletes the series, after asking.
- The arrow keys move the picked number along the row, or the row nearer to or further from its view.
- Each point you add is one undo step.
- A series follows the part. If a point's edge or hole is gone, its number ends in **(?)** and {{ui:Check drawing}} lists it: delete that number and add the point again. If the origin is gone, every number is flagged.
- The PDF, SVG, DXF and DWG show the series as the sheet does. A part file whose drawing has ordinate dimensions opens in this version of PartCraft or newer.

## Inches, fractions, and feet and inches

In the lab. With the sheet open and nothing selected, choose {{ui:Units}} in the Drawing panel:

- **Millimeters**, as before.
- **Decimal feet** and **your own unit**: offered in {{ui:Units}} of a part drawing (your own unit when the part has one). The title block names it, for your own unit with its length, such as hand (1 hand = 101.6 mm). Such a file opens only in this PartCraft or a newer one.
- **Centimeters** and **Meters**: decimals without trailing zeros (25.4 mm reads 2.54 in centimeters); a dimension's own {{ui:Decimals}} changes that. The title block names the unit. A drawing in centimeters or meters needs this PartCraft or a newer one to open.
- **Inches, decimal**: three decimals (2.000, 0.375). A dimension's own {{ui:Decimals}} changes that.
- **Inches, fractions**: rounded to the nearest {{ui:Nearest}} step, from 1/2 to 1/64 inch, and reduced (3/8", not 6/16").
- **Feet and inches**: long sizes as 2'-3 9/16", with the same steps.

An inch is exactly 25.4 mm. The choice is for every sheet of the drawing: the dimensions, the sheet's overall sizes, hole callouts, the hole table and hole positions, chamfer notes, flat pattern bend radii and the title block's units note. The PDF, SVG, DXF and DWG files carry what the sheet shows. {{ui:Show the other unit in brackets}} gives both, such as 2.000 [50.8].

To set one dimension apart, select it and choose {{ui:Units of this dimension}}. A dimension in a unit other than the sheet's is written with that unit after it (mm, cm or m); inches on a metric sheet carry ".

**A fraction is a rounding.** When a size is not on the step, rest the pointer on the figure to see the exact size, or select the dimension. Pick a finer step, or decimals, when the figure must state the size.

A level, upright or aligned dimension with a tolerance can feed a tolerance stack-up: see [Tolerance stack-up](topic:tolerance-stackup). The link follows the dimension's size and tolerance when the drawing or the part changes.

**Tolerances are always decimals.** In inches they are printed to four decimals (±0.0039"), and limits of size the same way. A size with a size tolerance or a fit code is never shown as a rounded fraction: if it is not on the step, it is written in decimal inches. The tolerance boxes are millimeters; you can type `0.005in`.

Thread names, screw sizes and the words you type (a general tolerance, notes) are printed as they are. Feature and sketch boxes and the parameter list follow the part's own unit, not the drawing's: see [Show and type sizes](topic:part-units). To enter an inch size in a box of a part in another unit, type it with `in`: `2in`, `0.375in`, `3/8in` or `1 1/2in`. In an equation that uses parameter names (or starts with `=`), write a fraction as `(3/8)*1in`; there `3/8in` is read as 3 divided by 8 inches. An assembly drawing stays in millimeters. A part whose drawing shows inches or both units needs this PartCraft or a newer one to open.

## How figures are written

The standard of the drawing sets whether a figure runs along its line or stands level in a break of it, the decimal mark, and whether zeros at the end are kept: see [Drawing settings](topic:drawing-pdf#drawing-settings).

## Text height

With nothing selected, {{ui:Dimension text height (mm)}} in the Drawing panel sets the height of every dimension figure on the drawing, from 1.5 to 20 mm. Left empty, dimensions are 3.5 mm and ordinate and hole dimensions 2.5 mm, as before. Arrowheads, gaps and tolerance figures grow and shrink with the height, the overall dimensions stand further from their view when it is taller, and notes and the title block do not change.

One dimension can have its own: click its figure and type {{ui:Text height (mm)}}. Empty it again to follow the drawing. A dimension already placed stays where you dragged it, so after a much larger height, drag figures apart or choose Tidy. An assembly drawing has no dimensions to size.

## Dimension ends

In the lab. A dimension line can end in an **Arrow** (filled, as before), an **Open arrow** (two strokes), a **Slash** (a short tick at 45 degrees), a **Dot**, or **None**. A leader (the line from a note or a symbol to the part) has the same five.

You can choose at four places. The first one set, counting from the top of this list, is what is drawn:

1. **One end of one dimension.** Click its figure and choose {{ui:Start end}} or {{ui:Far end}}. A radius, a diameter and a hole callout have one {{ui:End}}.
2. **A dimension.** {{ui:Both ends}} in the same panel sets both and clears what each end had. Select several dimensions with {{key:Shift}} to change them together.
3. **A sheet.** With nothing selected, {{ui:Dimension ends}} and {{ui:Leader ends}} beside the paper size are for the sheet shown. {{ui:As the drawing}} follows the next level. A copy of the sheet takes the choice along.
4. **The drawing.** {{ui:Dimension ends}} and {{ui:Leader ends}} under Dimensions apply to every sheet, and a template keeps them.

Nothing chosen anywhere gives arrows. A leader note or a symbol has its own {{ui:Leader ends}} (or {{ui:Arrowhead}}) in its panel; {{ui:As the sheet}} follows the sheet, then the drawing. A datum symbol keeps its triangle. The overall width and height and the hole dimensions follow the sheet and the drawing. Ordinate dimensions have no ends. The arrows of a section line and of an auxiliary view show which way you look; they are not dimension ends and stay arrows. Where a dimension is too short for arrows inside it, slashes and dots sit on the extension lines and no tail is drawn. The same ends are in the PDF, SVG, PNG, DXF and DWG.

A part whose drawing uses any of these choices, or has a note leader with no end of its own, is saved in a newer file version, which an older PartCraft refuses to open and says why.

### Hide an extension line

In the lab. Select a linear or angle dimension (or several with Shift): **Extension line: start side** and **Extension line: far side** are **Shown** or **Hidden**, each on its own, whatever its end is. Hide one side of a dimension across a diameter and set that end to **None** for a half dimension. The PDF, SVG, DXF and DWG show the same. In a chain or a baseline each dimension is its own, so the neighbor's line at that point still shows until you hide it there too. Overall sizes and hole position dimensions have no sides to hide; radius, diameter and callouts have no extension lines.

A tolerance frame can also hang on a dimension: see [A frame on a dimension](topic:drawing-pdf#frame-on-a-dimension).

## Size tolerances and the words of a figure

Click a figure to select its dimension. In the panel:

- {{ui:Size tolerance}}: **Plus or minus** (40 ±0.02), **Two deviations** (stacked), **Limits of size** (the largest and smallest size, stacked) or **Fit code** (the code you type, such as H7). PartCraft prints a fit code as typed. It holds no fit tables, so it works out no limits from it.
- {{ui:Decimals}}, {{ui:Text before}}, {{ui:Text after}}, {{ui:Reference dimension (in brackets)}} and {{ui:Basic dimension (in a box)}}.
- {{ui:Measured}} changes a distance between level, upright and aligned.

Drag a figure to move it. The arrow keys move the selected one 1 mm and {{key:Delete}} removes it. The sheet's own three overall sizes can be left off with {{ui:Overall dimensions drawn by the sheet}} in the Drawing panel.

### Basic dimensions

Tick {{ui:Basic dimension (in a box)}} for a theoretically exact size: the figure, with its Ø, R, degree sign or unit, stands in a thin rectangle. Text before and after stay outside it. A basic dimension has no tolerance and no brackets, so ticking it unticks {{ui:Reference dimension (in brackets)}}, and the other way round. A tolerance it already had is not drawn and its fields are disabled; it comes back when you untick the box. With two units shown, the box goes round the first figure only.

Ordinate dimensions have the same check box, which boxes every number of the series. Hole callouts have none, and a driven dimension of the part stays in brackets. PDF, SVG, PNG and DXF or DWG files show the box. In DXF and DWG it is a closed polyline beside the text, not a dimension style setting.

## Bring the part's own dimensions onto the sheet

Choose {{ui:Dimensions from the part}}. Each sketch dimension, each extrude depth, fillet radius and chamfer is put on the first view that shows it true. The figure is the part's own number: change it in the part and the drawing follows. A driven sketch dimension comes in brackets. A [tolerance given in the sketch](topic:relations-dimensions) comes with the figure and follows the sketch until you choose a tolerance, or **None**, for that dimension on the drawing. A fillet or chamfer needs a view that looks along its edge.

The status bar names the features whose dimensions no view on the sheet shows true. Add a view that faces them (a section or an auxiliary view) and run it again; what is already there is not added twice. Select a view first to bring dimensions onto that view only. Revolve angles, pattern spacings and the second depth of a two-way extrude are not brought.

## Hole callouts

{{ui:Callouts for all holes}} adds one callout for each Hole feature on a view that sees it end-on, for example "2× Ø6 THRU, CBORE Ø12 × 4". To place one yourself, choose {{ui:Hole callout}}, click a hole, then click where the text goes. The words and the count come from the Hole feature and follow it. For a round cut made another way, use {{ui:Diameter}}.

## Center marks and center lines

{{ui:All center marks and lines}} puts a center mark on each whole round edge seen face-on and a center line on each whole round face seen from the side. {{ui:Center mark}} adds one by clicking a circle. {{ui:Center line}} takes a round face seen from the side, or two centers. To remove one, choose {{ui:Select}} beside it in the panel's dimension list, then {{ui:Delete}}.

**Bolt circles** (in the lab). Choose {{ui:Bolt circle}} and click one hole of a ring. A ring is three or more holes of the same diameter, on one face, whose centers lie on one circle (within 0.01 mm); they need not be evenly spaced, and it is found only in a view that sees the holes face-on. PartCraft draws one chain-line circle through the centers, a radial mark at each hole and a cross at the middle. {{ui:Diameter}} (or {{ui:Radius}}) on that circle gives its size. The bolt circle and its dimension follow the holes when they move. If one of its holes goes, or leaves the circle, both are kept where they were and flagged, and the figure ends in **(?)**; select one and choose {{ui:Attach again}}. Holes added to the ring later are not taken in: delete the bolt circle and make it again.

With {{ui:Bolt circles for rings of holes}} on, {{ui:All center marks and lines}} and {{ui:One-step drawing}} give each ring one bolt circle instead of a mark on each hole. Any three equal holes that are not in a row lie on one circle, so four holes at the corners of a rectangle count as a ring too. New drawings have the setting on. Drawings made before keep it off until you switch it on. Marks already placed stay as they are.

**Sizes and dashes.** Open {{ui:Center marks and lines}} in the drawing panel (with nothing selected). All sizes are millimeters on the sheet:

- {{ui:Past the edge (mm)}}: how far marks and lines run past the circle or the part. Empty = 2 mm for center marks and bolt circles, 3 mm for center lines. One mark can have its own value: select it and type it there.
- {{ui:Middle cross (mm)}}: half the length of a small cross at the middle of a center mark, with the strokes broken off it, and of the cross at the middle of a bolt circle (empty = 3 mm there).
- {{ui:Long dash (mm)}}, {{ui:Gap (mm)}}, {{ui:Short dash (mm)}} and {{ui:Second gap (mm)}}: the dash pattern of center marks, center lines and bolt circles (empty = 8, 1.5, 1.5, 1.5). Section lines and bend lines keep the usual pattern.

The PDF, SVG, DXF and DWG show the same; in a DXF or DWG they are on the layer PC-CHAIN. A part file whose drawing has a bolt circle opens in this version of PartCraft or newer.

## Tidy dimensions

{{ui:Tidy dimensions}} puts the level and upright dimensions in rows outside their view, on the side with more room. A chain shares a row and longer dimensions go further out. Callouts and radius figures are fanned out so they do not lie on each other, inside the border. With a view selected, only that view is tidied. Tidy works with the figures and view outlines: look over the sheet afterwards, and drag what it could not clear.

## What happens when the part changes

The views are drawn from the part as it is each time, so their lines are always current. Three things keep the rest right.

**Changed views are named.** From your first dimension or symbol, the drawing remembers how its views looked. After the part changes, the panel names the views that look different and the sheet outlines them. Look them over, then choose {{ui:Update drawing}} to accept the part as it is.

**A dimension whose edge is gone is kept.** If you delete or suppress what a dimension holds, it stays where it was with its last figure marked **(?)**, outlined in red on screen. It is never moved to another edge. The PDF prints the **(?)** too and the status bar says how many there are. Bring the feature back and the dimension attaches itself again. Or select it, choose {{ui:Attach again}} and click what it should hold now. Center marks and lines work the same way. So does an ordinate series: its panel has {{ui:Attach again}}, which asks only for the lost points (the origin first when it is lost), or for the origin and every point in order when nothing is lost. A point must be a corner or a circle center of the same view; the other numbers, the row and the tolerances stay. GD&T and finish symbols and leader notes (in the lab) have {{ui:Attach again}} in their panels too: click a corner, an edge middle or a round edge of their view; the text, the size and the offset stay, so the symbol moves with its new place, and one that held nothing gains an anchor. A symbol made in an earlier version stays at its spot on the view until you do. Escape leaves it as it was.

PartCraft knows a face by the feature and sketch line that made it. Redrawing a sketch line (delete it and draw a new one) makes new faces, so what held the old ones is flagged.

**Check the drawing.** {{ui:Check drawing}} lists the problems on every sheet, each with {{ui:Select}}: dimensions, marks and symbols not attached; views that changed, do not fit or could not be made; cutting lines that miss the part; empty details; breaks outside the part; figures off the sheet or lying on each other; the same dimension twice; holes with no callout; and an empty drawing number or "drawn by". It checks these things only. It does not judge whether the part is fully dimensioned or whether a tolerance is right.

## Replace the model with a variant

{{ui:Replace model}} puts another part file under this drawing: for example a copy of this part that you saved and changed. The model, parameters and material come from that file; the drawing stays. Dimensions hold on where the variant has the same features, and the rest are flagged. The dialog says how many features the two share before you choose. One {{ui:Undo}} brings your part back.

## Limits

- No geometric tolerance is worked out from a size tolerance, and no fit table is built in.
- No arc-length dimensions. An ordinate series stays on one view and has no size tolerances, and {{ui:Tidy dimensions}} does not move it.
- Bolt circles (in the lab) are for a part's drawing and for holes seen face-on. There are none on assembly drawings or across several parts, and none for slots.
- The variant pack's DWG shows sheet 1's dimensions on the front, top and right views, drawn as lines and text, not as dimension objects.
- An older PartCraft opens the part but does not show the dimensions.
- A dimension to a line, rectangle or circle you drew follows the shape it was made to; the shape's own sides cannot be stretched point by point, only moved.
