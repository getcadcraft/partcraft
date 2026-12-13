---
title: Sheet metal: flanges, hems, bends and the flat pattern
summary: Start a sheet metal part from a sketch or from a thin solid, set its thickness, bend radius, K-factor or bend table once, add flanges, hems, jogs and sketched bends, close corners, rip a corner or a wall so it can unfold, and lay it flat as a DXF for cutting.
section: tasks
order: 94
keywords: flat pattern, unfold, development, developed length, bend allowance, bend deduction, bend table, bend line, dxf for laser, laser cutting, sheet metal, base flange, edge flange, flange, flange up to a point, flange length from a sketch point, perforate, perforated sheet, hole field, guard, speaker cover, filter plate, miter flange, mitre flange, contour flange, hem, teardrop hem, rolled hem, jog, joggle, sketched bend, corner closure, corner seam, seam between walls, corner gap, corner relief at bends, rip, rip a corner, slit, open a box to unfold, closes on itself, convert to sheet metal, collar, tongue, lanced tab, pre-pierced hole, curved flange, flanged hole, bend, bend radius, k-factor, k factor, thickness, gauge, relief, bend relief, channel, bracket, enclosure, box, bent sheet
---

Sheet metal parts start with a **Base flange** (or with a thin solid you convert: see below). It sets the sheet for the whole part: its **thickness**, the **inside bend radius**, the **K-factor** and, if you have one, your **bend table**. Everything bent after it uses those, so the part stays one sheet that can be laid flat.

Sheet metal is built by the mesh kernel, PartCraft's own (see [The mesh kernel](topic:solid-kernels)): the bends are drawn as small flat facets, so the solid and its volume are a little approximate. The **flat pattern is not measured from those facets**: its lengths come from the sheet's own numbers and the bend allowance. The Exact Solids add-on does not build sheet metal; a part with it is built by the mesh kernel.

All the commands are under {{ui:More}} in the Features group, in the Sheet metal list (in the PRO-cad1 Ribbon layout: the {{ui:Surfaces}} tab, {{ui:Sheet metal}} group).

## Start with a base flange

1. Draw a sketch. Use a **closed profile** for a flat plate (a rectangle, or any closed outline with holes). Use **one open chain of lines** for a bent sheet, such as an L, a U or a Z drawn as the sheet's edge view.
2. Select the sketch in the feature history.
3. Choose {{ui:Base flange}}.

In the panel on the right:

- **Thickness (mm)** is the sheet's gauge.
- **Bend radius (mm)** is the inside radius of every bend. A radius under 2 % of the thickness is drawn as 2 % in the solid; the flat uses the radius you set.
- **K-factor** says where the neutral layer sits inside the sheet, from 0 (the inside face) to 0.5 (the middle). 0.44 is the starting value; your shop or material supplier can give you theirs.
- **Depth (mm)** is how far a bent profile runs out of the sketch plane. A plate ignores it.
- **Thickness outside the bends**: by default the thickness goes on the inside of the first bend, so the lines you drew are the outside of the channel.

## Bend tables

Under {{ui:Bend table}} in the Base flange or Convert panel, paste your shop's figures, one row a line: **thickness, inside radius, bend angle, value**. Say whether the value is a bend **allowance**, a bend **deduction** or the **K-factor** for that bend, then press {{ui:Use these rows}}. PartCraft comes with no table of its own. The rows are saved in the part.

- A bend uses the rows for its own thickness and radius. Between two angles in the table, the value is taken in a straight line.
- A bend with no row (another radius, or an angle outside the rows) uses the K-factor. The feature and the flat pattern both say so.
- A deduction cannot be given for 180° or more. Use an allowance or a K-factor there.

## Edge flange

1. Click an edge of the sheet: a straight edge or a circular one, on a face of the sheet (the flat, a flange's leg, or a bent base flange's leg).
2. Choose {{ui:Edge flange}}. With no edge picked, PartCraft waits for you to click one; Esc cancels.

- **Angle (°)** from 1 to 180. **Length (mm)** is the straight leg after the bend.
- **Bend the other way** bends it from the other face.
- **Offset at the start** and **Offset at the end** shorten a straight flange from each end of the edge. **Bend relief** cuts a slot beside an offset end; its depth is the bend radius plus the thickness.

### End a flange at a point

In the lab. An edge flange can end level with a point instead of having a typed length, for example at the center of a mounting hole drawn in a sketch. Move the point and the flange follows.

1. Draw the point in a sketch that comes **before** the flange in the history. Draw it where the flange has to reach: for a 90° flange that is its height above or below the sheet, so use a sketch standing square to the sheet (a base plane or a plane of your own). If you drew it after adding the flange, select the sketch and choose {{ui:Move up}} until it is above the flange (see [Edit history](topic:edit-history)).
2. Select the flange and set {{ui:Length}} to {{ui:Up to point}}.
3. Click the point in the view: a sketch point (the center of a circle counts), a point feature, or an edge near the end you mean. Or choose a sketch point or point feature in the {{ui:Point}} list. {{key:Esc}} cancels the pick. To change the point later, press the button beside the list.

- The length is the distance from the end of the bend to the point, **measured along the leg**. The point need not lie on the leg: only how far along it counts.
- **Past the point (mm)** carries the leg on past the point; a negative number stops short of it.
- **Length used** shows the length the flange was built with. The flat pattern uses the same number.
- If the point is level with the end of the bend or behind it, was removed from its sketch, or its sketch is deleted or suppressed, the flange says so and is built with the **last typed length**. A parameter that drives the flange's Length sets that typed length.
- A part with a flange like this cannot be opened by an older PartCraft.

### On a curved edge

A flange on a circular edge (round a disc, a rounded end or a hole) runs the whole edge. Metal cannot bend along a curve without stretching or shrinking, so its flat is **an estimate** measured radially with the same bend allowance. PartCraft says so on the feature and under the flat. Cut a test piece before cutting many.

## Miter flange

Pick two or more edges that join each other on one face (Shift+click, or click them one after another after choosing {{ui:Miter flange}}), and set the angle, length and **gap**. The ends are cut **square to the sheet**, the way a flat blank is cut by a laser: at an outside corner the flanges close on their inner faces and a small V stays open on the outside. At an inside corner the two flanges also share one square of the blank, so each stops at its diagonal.

## Contour flange

Draw the section as **one open chain of lines** in a sketch: X runs out from the edge, Y toward the face you pick the edge on, and the chain starts near the sketch origin. Pick an edge and choose {{ui:Contour flange}}. Every corner becomes a bend. The **first line is measured from the end of its bend** (like an edge flange's Length); every later corner is measured to the sharp corner, as in a bent base flange.

## Hem

Pick a straight edge and choose {{ui:Hem}}:

- **Closed**: folded flat back. The flat uses a radius of 0; the solid keeps a gap of 2 % of the thickness so the two layers stay apart.
- **Open**: 180° with the gap you set between the layers.
- **Teardrop**: past 180° at your radius, with a leg running back; a leg that would run into the sheet is refused, with the longest that fits.
- **Rolled**: a roll at your radius and angle, with no leg.

## Sketched bend and jog

Draw **one line** in a sketch on a face of the sheet, then choose {{ui:Sketched bend}} or {{ui:Jog}}.

- A **sketched bend** has the drawn line in its middle and goes right across that flat part. The side away from what holds it turns (on the first plate, the smaller side). {{ui:Move the other side}} swaps them. Flanges on the turning side go with it. The metal is kept, so the flat outline does not change.
- A **jog** is two bends: the first starts at the line, the second turns back. **Offset** is measured from a face before the jog to the same face after it, and must be at least (2 × radius + thickness) × (1 − cos angle).

The sheet must have straight sides across the whole width of a bend. A hole or notch inside it is refused: cut it after the bend, or move the line.

## Corner closure

With two **90° edge flanges** on edges square to each other, choose {{ui:Corner closure}}: the first covers the second, the second covers the first, or both stop where their inner faces meet. Only the legs are lengthened, so a small opening stays at the foot of the corner. For other corners use a miter flange.

## Corner seam between walls

In the lab. **Corner seam** closes the corner between any two walls of the sheet that meet there: two edge flanges, or the leg of a bent base flange and a flange added later.

1. Choose {{ui:Corner seam}} in the Sheet metal list.
2. Click the **end edge** of one wall at the corner (the edge running up the wall, not the one across its thickness), then the end edge of the other wall. {{key:Esc}} cancels. You can also pick both edges first with {{key:Shift}}+click.

- **Seam**: {{ui:First over second}} runs the first wall on to the far face of the second, and ends the second short of the first by the gap. {{ui:Second over first}} is the other way round. {{ui:Both stop where the inner faces meet}} ends both so their inside corners are the gap apart.
- **Gap (mm)** starts at 0.2. The smallest is 2 % of the thickness, and never under 0.01 mm: a smaller number is built at the smallest, the feature says so, and the app's list of problems shows it.
- **Bend relief**: {{ui:Round}} or {{ui:Square}} cuts a hole or a square of the **Relief size** (its diameter or side) where the two bend lines cross. It needs both walls bent from the same flat part.

Only the walls are lengthened or cut back. The bends are not changed, so a small opening stays at the foot of the corner. To choose other walls, press the button beside {{ui:Wall edges}} and click both again.

:::note
Not tried: walls that meet at other than a right angle. Not built: seams on rolled walls or on a flange of a curved edge.
:::

## Rip

In the lab. A **Rip** opens the sheet so that it can unfold.

**A corner of a thin solid** (a shelled box, a square tube): click an edge where two walls meet, on the inside or the outside, and choose {{ui:Rip}}. The corner is cut along the middle of its angle, half the gap from each wall. A rip belongs **before** {{ui:Convert to sheet metal}} in the history. If Convert has already said that the sheet closes on itself, just rip: PartCraft puts the Rip before that Convert.

**A wall of a sheet metal part**: draw **one line** in a sketch on a face of the wall, select the sketch and choose {{ui:Rip}}. The line is carried right across that flat part, which becomes two, the gap apart. The bends are not cut, so both halves must stay joined to the rest; a line that would leave a piece on its own is refused.

{{ui:Smallest gap}} is on to start with: 2 % of the thickness, and never under 0.01 mm. Switch it off to type a gap. Both edges of the gap are in the flat pattern and the DXF.

### Try it: unfold a box

1. Extrude a 60 × 60 square 60 mm, then {{ui:Shell}} it 1 mm with the top face open.
2. Turn the box, click its bottom face and choose {{ui:Convert to sheet metal}}. It says the sheet closes on itself.
3. Click one upright corner edge and choose {{ui:Rip}}. Do the same for the other three.
4. Select the Convert feature and press {{ui:Lay flat}}: the blank is a cross.

:::note
Not tried: a rip near or across a bend. Not built: a rip along a curved line, or along an edge inside a part that is already sheet metal (there each wall hangs from one bend).
:::

A part with a Rip or a Corner seam cannot be opened by an older PartCraft.

## Convert a thin solid

For a solid made another way (an extruded L, a shelled-out bracket, a part from a file): click the flat face you want the flat seen from and choose {{ui:Convert to sheet metal}}. The solid must be **one thickness**, made of flat faces and bends. PartCraft finds the thickness and the bends; the solid itself is not changed.

- A rounded bend is unfolded with its own inside radius.
- A **sharp** corner stays sharp in the solid; the flat treats it as a bend with the radius in the panel.
- A shape that closes on itself (a tube, a box with every side joined) cannot be laid flat as it is: [Rip](topic:sheet-metal#rip) the corners that have to open.
- A **tongue** (a tab cut on three sides inside a face and bent up out of it) is read as a leg hinged by one bend. When its other sides border one opening of the face it hangs from, the flat lays it back in that opening and shows the three-side cut and the bend line. The panel counts it.
- A **collar** (a short round wall on the edge of a hole, joined to the face by a round bend) is laid flat as a hole pierced **before** bending. Its diameter comes from the length of the neutral fibre: the bend allowance (inside radius, thickness and K-factor) plus the straight height of the wall, taken off the radius where the bend starts. The panel says it: *Found: 2 mm thick, 0 bends, 0 tongues, 1 collars (pre-pierced hole 10.952 mm)*.
- A collar is refused, with the reason, when its wall is not the thickness of the sheet, when it is not square to its face, or when its corner is sharp (give the corner a bend radius in the solid first). Collars on curved faces and parts from a file whose walls are not exactly one thickness are not covered yet.

After converting you can add flanges and hems to it.

## Perforate a sheet face

In the lab. **Perforate** fills a face of the sheet with holes, for a guard, a speaker cover or a filter plate, and the flat pattern has every one of them.

1. Click a flat face of the sheet: the first plate, a flange's leg, any flat part. (Or select a sketch drawn on such a face, to fill its outline instead.)
2. Choose {{ui:Perforate}} in the Sheet metal list (in the PRO-cad1 Ribbon layout: the {{ui:Surfaces}} tab, {{ui:Sheet metal}} group). The command waits until a flat face or a sketch is picked.

The panel is the one of a [Cell grid](topic:cell-grid), with these differences:

- It starts with round holes, size 5 mm, on a **pitch** of 8 mm, staggered, with a margin of 5 mm.
- **Size by** says how the spacing is typed: **Wall**, the metal left between two holes, or **Pitch**, center to center. With a pitch the panel shows the wall it leaves. For slots the pitch is the distance between rows.
- The cut goes through the thickness of the sheet and no deeper, so the other leg of a channel is not drilled. There is no pocket depth or direction.
- The **margin** is kept to the edges of the face, to holes already there, and to where a bend starts. A sketch outline that runs past a free edge is filled only up to the margin from that edge.

Under the panel: the number of holes, the open share and the smallest wall. Change the sheet and the field follows.

{{ui:Lay flat}} puts every hole where its face lies in the blank. Round holes are true circles, in the preview and in the DXF; the other shapes are closed outlines.

### Try it: a perforated guard

1. Sketch a 200 × 120 rectangle and make it a {{ui:Base flange}} with a thickness of 1.5 mm.
2. Click one of its long edges and add an {{ui:Edge flange}} with a length of 40 mm.
3. Click the large face of the first plate and choose {{ui:Perforate}}. Set the margin to 6 mm and leave the rest: round 5 mm holes, pitch 8 mm, staggered.
4. The panel counts 337 holes, 32.54 % open, with a smallest wall of 3 mm. The flange has none, and the holes stop 6 mm short of the bend.
5. Press {{ui:Lay flat}}, then {{ui:Save DXF}}: the file has the outline, the bend line and 337 circles.

:::note
A sketch outline that crosses a bend line is refused ("the field reaches into a bend"): holes across a bend are not built. Also not built: curved or rolled faces, formed punch shapes and tables of standard patterns. Not tried: fields near the 5,000 hole limit, the Exact Solids add-on, Studio windows. A large field of round holes takes several seconds to build.
:::

A part with a Perforate, or with a grid sized by pitch, cannot be opened by an older PartCraft.

## Lay it flat

Every sheet panel ends with **Flat pattern**. Press {{ui:Lay flat}}:

- A preview shows the blank, with each bend's center line dashed (an arc for a curved flange).
- **Size** and **Area** are those of the blank.
- Each bend is listed with its direction (**up** or **down**), angle, inside radius, allowance and, under 180°, deduction.

A bend adds its **bend allowance** to the flat: angle (in radians) × (inside radius + K-factor × thickness), or the figure from your table. So a 90° bend of a 2 mm sheet with a 2 mm radius and K-factor 0.44 adds 4.524 mm.

Holes, cuts and reliefs show in the flat wherever they are, flanges and bent base flanges included. Round holes square to the sheet stay true circles. A hole or cut **through a bend** comes out as many short straight pieces, close to the true curve but not exact.

If the flat pieces lie over each other, the flat says so: that blank cannot be cut as one piece.

{{ui:Save DXF}} and {{ui:Save DXF 2000}} save the flat in millimeters: the outline on layer **OUTLINE**, bend lines on **BEND** (dashed) and a note such as "1 UP 90° R2" (the bend's number first) on **BEND_NOTES**. {{ui:Nest on sheets…}} lays out many (see [Nest flat parts on sheets](topic:nest-flat-parts)). A drawing can show the flat as a view (see [Drawings](topic:drawing-pdf)).

To mark the sheet out by hand, {{ui:Export}} › {{ui:Template at full size (tiled PDF)…}} prints the flat pattern at 1:1 over several pages, with its bend lines dash-dot: see [A template at full size](topic:export-files#a-template-at-full-size-over-several-pages).

:::note
Check the K-factor or bend table with your shop before cutting: the flat's length depends on it, and it varies with material, thickness and tooling.
:::

### Bend order

The bends are listed as a numbered list, 1, 2, 3 …, and each number is shown in a small circle on its bend line in the preview, the same in the DXF notes, in a bend table and on a drawing view of the flat. Until you set an order, they are numbered in the order of the features.

To make an inner bend first, press {{ui:Move up}} or {{ui:Move down}} beside a bend. The numbers and the preview change at once; you do not need to press {{ui:Lay flat}} again. Each move is one undo step. {{ui:Number again}} forgets your order and goes back to feature order. A bend you add later gets the next number; if you delete a bend, the rest close up with no gap.

The order is saved with the sheet (on the base flange or the Convert feature). A PartCraft that does not know about it opens the part and ignores the order.

{{ui:Save bend table}} saves a CSV file, UTF-8: a first row of column names, then one row a bend in your order, with its number, name, direction, angle in degrees, inside radius, allowance and deduction (empty from 180°), and below them lines for the thickness and the K-factor or the kind of bend table. Numbers have a point as the decimal mark and the unit is in the column name. The figures are those the part already computes from your own values.

PartCraft does not check that your order can be bent without a collision, and it does not suggest an order or give tool or back-gauge positions. On a drawing the numbers follow the order when the drawing is refreshed.

## Check sheet metal

In the lab. Before a part goes to the shop, press {{ui:Check sheet metal}} in the Sheet metal group (the Surfaces tab in the PRO-cad1 Ribbon layout). A panel opens on the model and lists what a shop would send back or what will not bend or lay flat. The list runs again after every change while the panel is open; {{ui:Run}} runs it by hand. It never stops you saving, exporting or laying the part flat.

Each line says what is wrong, the measured value and the limit. Click a line to zoom to the bend, flange or hole and mark it. The rules:

- **Small radius**: the inside bend radius is under the smallest (factor × thickness).
- **Short flange**: a flange is shorter than factor × thickness + the bend radius.
- **Hole near a bend**: a hole or cutout lies nearer a bend line than factor × thickness + the bend radius. It is measured on the flat pattern, from the edge of the hole to the middle line of the bend.
- **No relief**: a flange that stops short of the edge (an offset) with its relief set to none, so the bend ends inside the sheet.
- **Walls cross**: two walls of the folded part that are not joined to each other cross. Walls closed with a Corner feature are left out.
- **Flat overlaps**: the flat pattern lies over itself.
- **Flat too big**: the flat is larger than the stock sheet typed in the panel. It is tried turned 90 degrees first. Left empty, the rule is skipped.
- **Does not unfold**: the part cannot be laid flat; the reason is the one {{ui:Lay flat}} gives. If the part closes on itself, use {{ui:Rip}} to open a corner.

The plain cases have a button: {{ui:Set radius}} to the smallest allowed, {{ui:Lengthen}} the flange to its smallest length, or switch the flange's relief on. Each is one undo step and changes only that feature's own number. A hole or cutout has no button: move it.

Open {{ui:Limits}} to see the table: a row per material with the three factors, the row in use, and the stock sheet size in millimeters. Change a number and the list changes. The table and the stock size are saved in the part; a file without them opens with the starting values.

:::note
The starting values are our own figures, not a standard and not a maker's number: check with your shop and type theirs in the table.
:::

Not checked: press brake tooling or collisions with the tool, assemblies, and the bend order. Not tried: converted thin solids with many bends. A part that is not sheet metal says so.

## Not built

Ending a flange at a face or a plane; ending hems, jogs, miter and contour flanges at a point; forming tools (louvres, dimples), lofted bends, flanges added to a curved flange's leg, hems on curved edges, flange bend reliefs other than rectangular, and unfolding a selected bend in the 3D view.

## Messages

- **Sheet metal needs a base flange before it**: move the feature below a base flange, or convert a solid first.
- **That edge is not on a flat part of the sheet**: pick an edge of a face of the sheet. A solid made another way needs Convert to sheet metal first.
- **The sheet must have straight sides across the whole bend**: a hole, notch or corner falls inside the bend.
- **No face lies behind the picked one** or **too thick to be taken as a sheet**: pick one of the large faces of a thin solid.
- **The bend table has no row for…**: that bend uses the K-factor.
- **The sheet closes on itself**: rip the corners that have to open.
- **That rip would leave a piece of the part on its own**: draw the line from a free edge toward a bend, not along the wall.
- **These two edges are not the ends of two walls that meet at a corner**: pick the edges running up the walls at the open corner.

For a cone, chute or other surface that is not a sheet metal part, **Unroll flat** in the Surfaces tools lays it flat at true size: see the topic Freeform surfaces (NURBS), section Unroll a surface flat.
