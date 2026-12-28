---
title: Sheet metal: flanges, hems, bends and the flat pattern
summary: Start a sheet metal part from a sketch or from a thin solid, set its thickness, bend radius, K-factor or bend table once, add flanges, hems, jogs and sketched bends, close corners, rip a corner or a wall so it can unfold, and lay it flat as a DXF for cutting.
section: tasks
order: 94
keywords: cut on the flat, projected cut, cut across a bend, tube, holes in a tube, rolled part, lofted sheet, loft, lofted bend, square to round, transition piece, duct transition, cone, flat pattern, unfold, development, developed length, bend allowance, bend deduction, bend table, bend line, dxf for laser, laser cutting, sheet metal, base flange, edge flange, flange, flange segments, segmented flange, split flange, several flanges on one edge, trim to bend, flange up to a point, flange length from a sketch point, flange outline sketch, shaped flange, tab with holes, rounded flange, perforate, perforated sheet, hole field, guard, speaker cover, filter plate, miter flange, mitre flange, contour flange, contour roll, rolled sheet, cone flat pattern, roll a profile, hem, teardrop hem, rolled hem, jog, joggle, sketched bend, bump bending, bump forming, step bending, make as small bends, large radius bend, corner closure, corner seam, seam between walls, join by bend, join two walls with a bend, corner gap, corner relief at bends, rip, rip a corner, slit, open a box to unfold, closes on itself, convert to sheet metal, collar, tongue, lanced tab, pre-pierced hole, curved flange, flanged hole, bend, bend radius, k-factor, k factor, thickness, gauge, relief, bend relief, slit relief, tear relief, rip relief, channel, bracket, enclosure, box, bent sheet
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

## Sheet rules of your own

In the lab. A sheet rule is a set of your shop's figures under a name: material, thickness, inside radius, K-factor or bend table, and the flange relief. Open {{ui:Sheet rules}} in the Base flange or Convert panel, type a name and a material, and choose {{ui:Save these figures as a rule}}. On another part, choose it under {{ui:Use a rule}}: its figures are copied into the part, and flanges you add afterwards start with its relief. Flanges already there keep theirs. On a converted solid the thickness stays the solid's own, and the status line says so if the rule is for another. The list is kept in this browser only, and it is empty until you add to it: PartCraft ships no gauge or allowance figures. Deleting a rule changes no part.

## Bend tables

Under {{ui:Bend table}} in the Base flange or Convert panel, paste your shop's figures, one row a line: **thickness, inside radius, bend angle, value**. Say whether the value is a bend **allowance**, a bend **deduction** or the **K-factor** for that bend, then press {{ui:Use these rows}}. PartCraft comes with no table of its own. The rows are saved in the part.

- A bend uses the rows for its own thickness and radius. Between two angles in the table, the value is taken in a straight line.
- A bend with no row (another radius, or an angle outside the rows) uses the K-factor. The feature and the flat pattern both say so.
- A deduction cannot be given for 180° or more. Use an allowance or a K-factor there.

### One bend with its own figure

In the lab. Sometimes one bend comes out differently from the rest, for example when it is made with other tooling or your shop has measured it. Select that edge flange and choose under {{ui:Unfold this bend by}}:

- {{ui:The sheet's setting}}: the sheet's K-factor or bend table, as for every other bend.
- {{ui:K-factor of its own}}: a K-factor from 0 to 0.5 for this flange.
- {{ui:Bend allowance}}: the length of the neutral layer through this bend, in the part's length unit. It belongs to the angle the flange has. If you change the angle later, the typed length stays as it is, so check it.

With a figure of its own the bend does not read the bend table. The folded part does not change: only the flat length across this bend, the place of everything beyond it and the figure in the bend list, which says where it came from. Both numbers can be driven by a parameter. A flange split into segments uses the one K-factor for every piece; one typed allowance is refused when the pieces have different angles.

In the tab example under **Try it: a tab with a round end and two holes** below the blank is 100 × 94.524 mm with the sheet's K of 0.44. A K-factor of 0.33 for the flange makes it 100 × 94.178 mm, and a bend allowance of 5 mm makes it 100 × 95 mm.

Only edge flanges take a figure of their own. Hems, contour and miter flanges, jogs, sketched bends, joined bends, converted solids and the bends of a bent base flange use the sheet's setting. An older PartCraft does not open a part that has such a flange.

## Edge flange

1. Click an edge of the sheet: a straight edge or a circular one, on a face of the sheet (the flat, a flange's leg, or a bent base flange's leg).
2. Choose {{ui:Edge flange}}. With no edge picked, PartCraft waits for you to click one; Esc cancels.

- **Angle (°)** from 1 to 180. **Length (mm)** is the straight leg after the bend.
- **Bend the other way** bends it from the other face.
- **Offset at the start** and **Offset at the end** shorten a straight flange from each end of the edge. **Bend relief** says what happens to the plate beside an offset end: {{ui:Rectangular slot}} cuts a slot of the **Relief width**, its depth the bend radius plus the thickness; {{ui:Slit}} removes no material and only slits the sheet; {{ui:None}} does neither. A slit is one cut line in the flat pattern, from the plate's edge inward, square to the edge and as long as the slot would be deep. It is on the cut layer of the DXF, and the area and outline are those of the plate with no slot. A slit has no width, so the 3D part looks as it does with {{ui:None}}. It gives the bend no extra room, so it suits thin sheet. A nest of flat patterns (Nest on sheets) holds closed outlines only and leaves slits out; the app says so.

### Several flange pieces on one edge

In the lab. One Edge flange can be split into several pieces along its straight edge, each with its own place, width, length and angle.

1. Select the flange and tick {{ui:Split into segments}}. The first piece takes the flange's length and angle.
2. Press {{ui:Add segment}} for each further piece. It goes into the widest free stretch of the edge. One flange takes up to 64 pieces.
3. Set **Start along edge (mm)**, **Width (mm)**, **Length (mm)** and **Angle (°)** for each. **Edge length** above the list shows how much edge there is. The small × removes a piece.

- With a **Rectangular slot** relief, a slot is cut beside every piece end that is not an end of the edge. Where two slots would meet, the whole space between the pieces is cut. **Slit** puts one cut line at each of those ends.
- Pieces that overlap or touch, or run past the end of the edge, are refused, and the feature says which and why. Leave at least 2 % of the thickness (never under 0.01 mm) between two pieces.
- Segments replace the offsets, the single length and angle, and {{ui:Up to point}}. Untick {{ui:Split into segments}} to go back to one flange. A flange on a curved edge cannot be split.
- The flat pattern and its DXF show every piece with its own bend line.
- Weld beads are left out of the flat pattern, and its card says so when the part has any. See [Bodies](topic:bodies) for welding a sheet metal part.
- A part with segments cannot be opened by an older PartCraft.

:::note
Not tried: segments with {{ui:Bend the other way}}.
:::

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

## A flange with a shape of its own

In the lab. The flat leg of an edge flange can take its outline and its holes from a sketch, so a tab with a rounded end and two screw holes is drawn once and comes out bent in the part and unbent in the flat pattern.

Pick the flange. Then either:

- press {{ui:Sketch an outline}}: a sketch opens that starts as the present rectangle. Change it to the shape you want and finish the sketch; or
- choose a sketch you already have in the {{ui:Outline}} list. A sketch drawn after the flange is moved above it.

**How the sketch is read.** The sketch stands for the flat leg itself, whatever plane it was drawn on:

- **X** runs along the picked edge, from its left end as seen from inside the bend. {{ui:Bend the other way}} turns the flange over, so X then starts at the other end.
- **Y** runs out from the end of the bend. Y = 0 is the bend line.

A sketch made with {{ui:Sketch an outline}} shows the bend line and the two ends of the edge as fixed reference lines.

**What the sketch needs.**

- One closed outline with **one straight side on Y = 0**, between the ends of the edge. That side sets how wide the bend is, and the bend reliefs are cut where it stops short of an end.
- Nothing below Y = 0.
- Closed shapes inside the outline are holes through the leg. They may not touch the outline, the bend line or each other.

An open or crossing outline, a second separate shape, a side past the end of the edge or a hole across the bend line is refused, and the flange says why. A curved edge cannot take an outline, a flange with an outline cannot be split into segments, and {{ui:Corner}} closure needs rectangular flanges.

{{ui:Offset at the start}}, {{ui:Offset at the end}}, {{ui:Length}} and {{ui:Up to point}} are not used with an outline. Choose {{ui:Rectangle}} in the {{ui:Outline}} list to have them, and the rectangle, back. Editing the sketch rebuilds the flange and the flat pattern. Deleting the sketch deletes the flange with it, as for other features. A part with a flange like this cannot be opened by an older PartCraft.

### Try it: a tab with a round end and two holes

1. Sketch a 100 × 60 rectangle and make it a {{ui:Base flange}}, 2 mm thick with a bend radius of 2 mm and a K-factor of 0.44.
2. Click one of its 100 mm edges and add an {{ui:Edge flange}} at 90°.
3. In the flange's panel press {{ui:Sketch an outline}}. Select the four sides of the rectangle and press {{key:Delete}}. Leave the reference lines.
4. With the line tool, draw up from the bend line and back: a 10 mm side 30 mm from the left end of the edge, 40 mm along the bend line, and a second 10 mm side up.
5. With the arc tool, join the tops of the two sides with a half circle of radius 20 mm, so the tab is 30 mm high.
6. Draw two circles of 5 mm diameter, 12 mm above the bend line, 10 mm and 30 mm in from the tab's left side. Finish the sketch.

The bend is 40 mm long with a relief slot at each end, and the tab has both holes. Press {{ui:Lay flat}}: the blank is 100 × 94.524 mm, and each hole center lies 14.262 mm beyond the bend line (12 mm plus half the bend allowance). Open the sketch again, drag a hole and finish: the flange and the flat pattern follow.

## Miter flange

Pick two or more edges that join each other on one face (Shift+click, or click them one after another after choosing {{ui:Miter flange}}), and set the angle, length and **gap**. The ends are cut **square to the sheet**, the way a flat blank is cut by a laser: at an outside corner the flanges close on their inner faces and a small V stays open on the outside. At an inside corner the two flanges also share one square of the blank, so each stops at its diagonal.

## Contour flange

Draw the section as **one open chain of lines** in a sketch: X runs out from the edge, Y toward the face you pick the edge on, and the chain starts near the sketch origin. Pick an edge and choose {{ui:Contour flange}}. Every corner becomes a bend. The **first line is measured from the end of its bend** (like an edge flange's Length); every later corner is measured to the sharp corner, as in a bent base flange.

## Lofted sheet

In the lab. {{ui:Lofted sheet}} (Sheet metal group) makes a wall between two profiles and lays it flat: a square to round duct piece, a transition between two rectangles, a half cone. A lofted sheet is left open along a seam; for a closed solid piece with a wall and collars, see the [Adapter](topic:printed-hardware#adapter).

**The profiles.** Draw two sketches on two different planes, parallel or not. Each is one chain of lines, arcs and splines, or one circle; both open or both closed. Choose {{ui:Lofted sheet}}: it takes the last two sketches not used yet, and {{ui:Profile A}} and {{ui:Profile B}} change them. As a sheet feature of its own it carries the thickness, inside radius and K-factor, like a base flange, and the bend table and sheet rules work as they do there.

**The chord tolerance** is how far a flat strip may stand off the true curve. An arc is cut into the fewest chords that keep within it. A smaller tolerance follows the curve more closely and needs more bends; the panel says how many. {{ui:Check sheet metal}} lists strips narrower than the smallest flange of your limits table, so you see when a tolerance asks for bends your brake cannot make.

**Bends or formed.** With {{ui:Bends}} the wall is flat four-sided strips, or two triangles where four points do not lie in one plane, and each line between two of them is a bend with its own angle. Lines under half a degree are not bends. With {{ui:Formed}} the wall is the smooth surface between the profiles, for a wall that is rolled or pressed into shape: it has no bend lines, the chord tolerance only sets how fine the model is, and the flat pattern is its development without any allowance for stretching.

**Where profiles differ.** When both profiles have the same number of corners, the stretches between corners are matched one to one. When they do not (a square and a circle), they are matched by share of length, and each corner facing a curve gets a fan of strips that all run to that corner.

**The seam.** A closed wall has to be cut open to lie flat. {{ui:Seam at (% of profile A)}} places the seam, or click the small drawing of profile A in the panel (it snaps to corners and to the middle of a side); {{ui:Seam gap (mm)}} is the width of the opening. The same corner can give quite different flat blanks with the seam somewhere else. For open profiles, {{ui:Start profile A at its other end}} and {{ui:Start profile B at its other end}} turn the match; {{ui:Turn the other way}} runs profile B in the opposite direction. On closed profiles the start on profile B is found opposite the seam; clear {{ui:Start on profile B opposite the seam}} to type it in {{ui:Start on B (% of profile B)}}. {{ui:Thickness on the other side}} puts the metal on the other side of the profiles.

**Corner reliefs.** Where two bend lines meet at a point, the bend strips would run into each other, so a round relief is cut there. {{ui:Corner relief size (mm)}} is its smallest diameter at a fan corner; it is made larger when the bends need it. The reliefs are part of the solid and of the flat pattern.

**The flat.** {{ui:Lay it flat}} shows the strips one after another with the bend allowance at each bend, the bend lines with their angles and up or down, the bend order, the bend table CSV and DXF with the bend lines on their own layer. A pattern that would lie over itself is refused: move the seam. An edge flange can be added on a straight top or side edge of a flat strip.

### Try it: square to round

1. On the Front plane sketch a rectangle 100 by 100 around the origin.
2. Add a reference plane offset 80 mm from Front, and on it sketch a circle of 60 mm across around the origin.
3. Choose {{ui:Lofted sheet}}. The seam starts in the middle of one side of the square.
4. Change the {{ui:Chord tolerance (mm)}} from 0.5 to 0.25 and watch the bend count rise.
5. Open {{ui:Lay it flat}} and save the DXF.
6. Set {{ui:Wall}} to {{ui:Formed}}: the wall turns smooth and the flat pattern says it is formed, not bent.

Not built: more than two profiles, guide curves, and conical bends that narrow to nothing (the corner reliefs stand in for them). Not tried: cuts across many strips of a lofted wall, profiles of several splines, and very large walls.

A strongly twisted wall, such as a spline against a straight line or an ellipse against a circle, can be refused because the bends crowd a corner: two corner reliefs would run into each other on one short side. A larger chord tolerance sometimes helps; {{ui:Formed}} builds it without bends.

## Contour roll

In the lab. {{ui:Contour roll}} (Sheet metal group) takes an open profile, gives it the sheet's thickness and turns it round an axis into a sheet: a half tube, a cone, a flat ring, or a curved shape with bends.

**Alone, from a sketch.** Draw one open chain of lines and arcs, and a centerline for the axis. Choose {{ui:Contour roll}}. The {{ui:Axis}} list also offers a reference axis or a picked straight edge; the axis has to lie in the plane of the sketch, and the profile has to stay on one side of it. Set the {{ui:Angle}} (1 to 360 degrees). A full turn needs a {{ui:Seam gap}}, measured at the neutral layer (on a cone, at its smaller end). Sharp corners of the profile become bends of the sheet's inside radius. The thickness goes away from the axis; {{ui:Thickness on the other side}} and {{ui:Turn the other way}} change that. As the first sheet feature of a part, the roll carries the part's thickness, inside radius and K-factor, like a base flange.

**On a sheet edge.** Pick a straight edge of the sheet and choose {{ui:Contour roll}} (or set {{ui:Start from}} to a sheet edge). The sheet leaves the edge tangent, curving at the {{ui:Roll radius}} (the inside radius) to the side of the face you picked the edge on; {{ui:Roll to the other side}} turns it over. It becomes one body with the sheet. {{ui:Offset at the start}} and {{ui:Offset at the end}} shorten it, with rectangular reliefs as on a flange. Instead of the edge's own cross section you can choose a sketch drawn on the end face at that edge: its first line lies along the edge in one face of the sheet.

**Try it: a quarter roll on a plate.**

1. Make a {{ui:Base flange}} from a 100 by 60 rectangle, with thickness 2, inside radius 2 and K-factor 0.44.
2. Click one of the 100 mm edges, then choose {{ui:Contour roll}}.
3. Set {{ui:Roll radius}} to 20 and {{ui:Angle}} to 90. The plate and the roll are one body.
4. Choose {{ui:Lay it flat}}: one rectangle of 100 × 92.798 mm (the 60 mm plate and 32.798 mm of roll), with the two "roll R20" lines.

**The flat pattern.**

- One straight line along the axis: a rectangle. Its length is the arc at the neutral layer, found like the allowance of a bend of that inside radius (K-factor, or a bend table row for that radius). This is exact.
- One leaning line: the ring sector of the cone at its neutral layer, with the slant lengths as radii. A line square to the axis gives a flat ring sector. This is exact.
- A profile with corners or arcs cannot lie flat without stretching. It is first unrolled to a straight section, then unfolded with its bends. {{ui:Unroll}} picks the length, which is the angle times a radius: {{ui:Middle of the section}} (the default, the distance from the axis of the middle of the neutral line), {{ui:A typed radius}} or {{ui:A typed length}}. The panel and the flat pattern's notes say how much longer and shorter the formed sheet is than the flat, and {{ui:Check sheet metal}} lists it over the {{ui:Roll stretch limit, %}} (5 to start with). Make a test piece before cutting a batch.

The flat pattern, its DXF files and drawing views mark where rolling starts and ends on the bend layer, with the text "roll R…". An edge flange or a hem can be put on a straight end edge of a roll; it takes the tangent wall there. A flat leg on the inner side of a curved wall can run into it (a long hem, for one): the flat then comes out in two pieces, so turn it to the outer face.

Not built: rolling a spline or a closed profile, and a flange on a curved edge of a roll. Not tried: holes cut across a bend of a rolled profile, and rolls joined end to end.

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

## Make as small bends

In the lab. A wide radius that no tool of yours makes in one hit can be pressed as a row of small bends. It is a setting of the **sketched bend** (flanges and the other steps do not have it).

1. Add a sketched bend as above, or select one in the feature history.
2. In its panel, tick {{ui:Make as small bends}}. It starts with 8 bends and a radius wanted of 30 times the thickness.
3. Type the {{ui:Radius wanted}}: the inside radius of the wide curve.
4. Under {{ui:Given by}}, choose {{ui:Number of bends}} (2 to 60), or {{ui:Widest step (die opening)}}, from which PartCraft takes the fewest bends whose lines are no further apart than that.
5. Check the figures below, then {{ui:Lay flat}} to see the bend lines and the bend table.

Untick the box to have one plain bend again.

The panel shows the number of bends, the angle of each, the distance between bends and **Strays from the true curve by at most** so many millimeters. The row is centered on the drawn line, and each small bend has the step's own bend radius (the sheet's, unless you set one). The flat pattern has one bend line and one row of the bend table for each; the metal is kept, so the flat outline does not change.

The figures: the neutral radius R is the radius wanted + K-factor × thickness. With n bends of angle a each (the whole angle divided by n), the lines are 2 × R × sin(a / 2) apart and the metal strays from the true curve by R × (1 − cos(a / 2)).

A strip between two bends is measured like a flange, on the outside face from one sharp corner to the next, and may not be shorter than the smallest flange of the material in use in [Check sheet metal](topic:sheet-metal#check-sheet-metal) (factor × thickness). A row with shorter strips is refused, with the largest number of bends that works. A hole or notch inside the row, or a sheet that ends inside it, refuses the whole row.

Changing these settings gives the step's bends new numbers: their places in a [bend order](topic:sheet-metal#bend-order) you saved are forgotten and they go to the end of the list, so set the order again.

The radius and the widest step are numbers you type for your own tools. PartCraft has no punch or die library and does not check that a tool fits, reaches or can make the radius.

## Round or bevel a panel's corners

In the lab. To take the sharp corners off a panel, choose {{ui:Fillet}} or {{ui:Chamfer}}, tick **Sheet corners** in the right panel and click the face of the panel: its free corners are picked, on the flat or on a flange's leg. See [Fillet, chamfer and shell](topic:fillet-chamfer-shell). The flat pattern shows the round or bevelled corners, and a flange can still be added on a free side afterwards. A radius that does not fit is refused, with the largest that does.

## Corner closure

With two **90° edge flanges** on edges square to each other, choose {{ui:Corner closure}}: the first covers the second, the second covers the first, or both stop where their inner faces meet. For those three choices only the legs are lengthened, so a small opening stays at the foot of the corner. For other corners use a miter flange.

In the lab. {{ui:Trim to bend}} goes the other way: both walls, bend and leg, are cut back to where the other wall bends, so they do not run into each other. It works with any angle, on edges square to each other that meet at an outside corner.

- **Gap (mm)** is the shortest distance between the two walls. With walls up to 90° it is exactly the gap; walls that lean back over the sheet are cut further so that they clear each other.
- With flanges in segments, the two pieces that reach the corner are trimmed.
- The flat pattern and its DXF show the shorter walls and bend lines.
- A wall too narrow for what has to come off it is refused, with the length.
- A part with this choice cannot be opened by an older PartCraft.

:::note
Tried with walls of 90° and 135°. Not tried: other angles, and an exported solid of a trimmed corner.
:::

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

## Join two walls with a bend

In the lab. **Join by bend** takes two separate sheet metal walls that do not touch and joins them with one bend, so the part is one body and unfolds as one sheet.

1. Make each wall with its own {{ui:Base flange}}, of the same thickness.
2. Choose {{ui:Join by bend}} in the Sheet metal list.
3. Click the **end edge** of one wall (one of the two long edges of the face that will meet the bend), then the end edge of the other wall. {{key:Esc}} cancels. You can also pick both first with {{key:Shift}}+click.

Each wall is trimmed or extended to where the bend starts. The panel shows the **Bend angle** and what was done to each wall. The bend has the radius of the first wall's sheet; switch off {{ui:Use the sheet's bend radius}} to type another. Change a wall or the radius later and the join is rebuilt. The bend allowance follows the first wall's K-factor or bend table, and the bend is in the flat pattern and the bend table like any other.

If you extend the walls, the new strip and the bend are as wide as the part of the two edges that lie beside each other. Join by bend refuses, and says why, when the edges are not parallel, when the walls differ in thickness, when a wall is too short for the bend, or when both edges are on the same sheet.

### Try it: two plates at a right angle

1. On the front base plane, sketch a rectangle from 10, 0 to 30, 50 and make a {{ui:Base flange}} 2 thick with radius 2.
2. On the right base plane, sketch a second rectangle that stands above the first plate without touching it, and make another {{ui:Base flange}} 2 thick.
3. Choose {{ui:Join by bend}} and click the two edges that face each other.
4. Press {{ui:Lay flat}}: one outline with one bend line.

:::note
Not built: edges that are not parallel, two bends with a wall between them (a jog between walls), walls of different thickness, and the exact kernel.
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

For a solid made another way (an extruded L, a shelled-out bracket, a part from a file): click the flat face you want the flat seen from and choose {{ui:Convert to sheet metal}}. The solid must be **one thickness**, made of flat faces and bends (for a round shell see [A tube or a cone](topic:sheet-metal#a-tube-or-a-cone) below). PartCraft finds the thickness and the bends; the solid itself is not changed unless you give the bends a new inside radius (below). The panel also lists the inside bend radii it found in the solid.

- A rounded bend is unfolded with its own inside radius, unless you gave the bends a new one (see *New inside radius*).
- A **sharp** corner stays sharp in the solid; the flat treats it as a bend with the radius in the panel.
- A shape that closes on itself (a tube, a box with every side joined) cannot be laid flat as it is: [Rip](topic:sheet-metal#rip) the corners that have to open.
- A **tongue** (a tab cut on three sides inside a face and bent up out of it) is read as a leg hinged by one bend. When its other sides border one opening of the face it hangs from, the flat lays it back in that opening and shows the three-side cut and the bend line. The panel counts it.
- A **collar** (a short round wall on the edge of a hole, joined to the face by a round bend) is laid flat as a hole pierced **before** bending. Its diameter comes from the length of the neutral fibre: the bend allowance (inside radius, thickness and K-factor) plus the straight height of the wall, taken off the radius where the bend starts. The panel says it: *Found: 2 mm thick, 0 bends, 0 tongues, 1 collars (pre-pierced hole 10.952 mm)*.
- A collar is refused, with the reason, when its wall is not the thickness of the sheet, when it is not square to its face, or when its corner is sharp (give the corner a bend radius in the solid first). Collars on curved faces and parts from a file whose walls are not exactly one thickness are not covered yet.

### New inside radius for the bends

A part from a file often comes with a bend radius the shop does not use. Convert can give the bends a new one, in the solid itself:

- Tick {{ui:New inside radius for the bends}} and type the radius in {{ui:Inside radius of all bends}}. Every bend of the solid is rebuilt with that inside radius (the outside radius is that plus the thickness); the walls stay on their planes. A **sharp** corner becomes a real round bend of that radius. Leave the box unticked and the solid is read as it is, exactly as before.
- For single bends, click the round face of a bend (or the edge of a sharp corner) in the view, press {{ui:Pick a bend}} and type its radius in the list {{ui:Single bends}}. A bend in the list keeps its own radius; the other bends take the radius of the box above, or stay as they are when it is not ticked. {{ui:Remove}} takes a bend out of the list.
- The line under the panel says how many bends were rebuilt and from which radii. The flat, the bend lines, flanges and hems added later, and {{ui:Check sheet metal}} use the new radii. The setting changes the solid (its faces and its volume), not only the flat; one undo step takes it back.
- A new radius is refused, in words, when its tangent line would pass the end of a wall (the message names the wall and the largest radius that fits), when a hole, a cut-out or another bend lies within its reach, when the bend is under 5° or over 175°, and when the bend is a collar or the hinge of a tongue.
- The wall faces keep their names; the two new round faces are named from the two walls they join, so a flange or a reference to them still finds them when another bend is added.

After converting you can add flanges and hems to it.

### A tube or a cone

Click the round face of a thin tube or cone shell and choose {{ui:Convert to sheet metal}}. The shell becomes one rolled piece and lies flat: a tube as a rectangle, a cone as a ring sector, both measured at the neutral layer (the K-factor in the panel). The panel shows the wall's thickness, read from the solid, and the size of the flat. Holes and cutouts already in the wall, and ends cut at an angle or notched, come along to the flat.

- A **closed** tube or cone has to be ripped. The point you click is where: the rip runs along the straight line of the wall through it. {{ui:Pick the rip line}} moves it. {{ui:Gap at the rip}} cuts a slot that wide out of the wall; 0 leaves the two edges meeting.
- A shell that is already open along one straight line needs no rip.
- Refused, with the reason: a wall whose thickness is not the same all round, an oval or free-form shell, a ball or a ring, a shell with more than one opening, and a cone that runs to its tip (the inside radius must be at least the thickness everywhere).
- A round face that runs on into flat walls is a bend of a bent part: click a flat face for that.
- Flanges and hems on the ends of a converted round shell are not offered.

## Cut on the flat

{{ui:Cut on the flat}} (Sheet metal group) draws holes and cutouts on the flat pattern and cuts them into the formed part. It works on a rolled piece (a converted tube or cone, or a contour roll) and on a flat wall (click the wall first; with nothing picked the first rolled piece is taken).

1. Choose {{ui:Cut on the flat}}. A sketch opens with the outline of the piece, laid flat, as reference lines. Its x and y are the flat pattern's own coordinates.
2. Draw closed loops: circles, slots, any shape.
3. Finish the sketch. The loops are cut through the wall, square to its surface: on a tube each hole points at the axis.

- The flat pattern and its DXF show the loops exactly as drawn, with true circles, arcs and lines. On the formed wall a circle is as wide as it was drawn when measured round the neutral layer and along the axis.
- The drawing stays at its flat coordinates when the tube or cone changes size.
- A loop that leaves the piece is trimmed to it (a notch in the edge). Loops that overlap are joined; a loop inside another leaves an island, and a cut that would part the sheet is refused.
- On a closed tube a loop may not cross the rip line: move the loop, or the rip.
- The cut sketch is hidden in the 3D view. {{ui:Edit the drawing on the flat}} in the properties opens it again.
- A worked example with pictures: [Cut holes in a tube by drawing them on the flat](topic:cut-holes-on-the-flat).


## Projected cut

In the lab. {{ui:Projected cut}} (Sheet metal group) takes the closed loops of a sketch, projects them straight onto the sheet and cuts them through the wall **square to the sheet**, across bends too. Use it for an opening you lay out on the formed part; [Cut on the flat](topic:sheet-metal#cut-on-the-flat) is for one you lay out on the blank.

1. Draw closed loops on a plane that faces the sheet, and finish the sketch.
2. Choose {{ui:Projected cut}}. It takes the selected sketch, else the newest one no feature uses.
3. In the properties set {{ui:Cut}} to {{ui:Through all}} or {{ui:First wall only}}, and tick {{ui:Other direction}} if the sheet is on the other side of the sketch.

- The loops are projected square to the sketch plane, against its normal (the way a cut extrudes). The face each wall shows to the sketch first sets the shape there: on a channel seen from outside that is the outer face, from inside the inner face.
- From that shape the cut goes through the thickness square to the sheet, so the edges of the opening are ready to fold: no slanted walls.
- The flat pattern shows the opening as one outline, drawn with arcs and lines within {{ui:Flat outline tolerance}} (0.005 mm to start with). A circle on a flat wall square to the sketch stays a true circle. Across a bend the outline follows the bend: it is laid out by the bend allowance, so it measures differently from the sketch there.
- It works on flat walls, straight bends (a jog is two of them) and rolls. A curved wall is divided into narrow cones for this, within 0.002 mm.
- Refused, with the reason: a flange on a curved edge, a lofted sheet, a closed hem, an outline that reaches over a wall seen edge-on (for example past the outer face of a side flange), an outline that meets a gusset or a formed shape, and a cut that would part the sheet.
- {{ui:Edit the sketch}} changes the loops; the cut follows.

A part with a Projected cut cannot be opened by an older PartCraft.

### Try it: an opening across a bend

1. On the Front plane draw three lines as an upside-down U, 40 mm wide with 30 mm sides, and make it a {{ui:Base flange}}: thickness 2 mm, bend radius 2 mm, depth 100 mm.
2. Make a reference plane 40 mm above the Top plane.
3. On that plane draw a circle of 3 mm radius, halfway along the channel and 16 mm to one side of its middle, so that it lies over a bend. Finish the sketch.
4. Choose {{ui:Projected cut}}. One opening runs from the web round onto the bend.
5. Press {{ui:Lay flat}}: the opening is one outline across the bend line.

## Perforate a sheet face

In the lab. **Perforate** fills a face of the sheet with holes, for a guard, a speaker cover or a filter plate, and the flat pattern has every one of them.

1. Click a flat face of the sheet: the first plate, a flange's leg, any flat part. (Or select a sketch drawn on such a face, to fill its outline instead.)
2. Choose {{ui:Perforate}} in the Sheet metal list (in the PRO-cad1 Ribbon layout: the {{ui:Surfaces}} tab, {{ui:Sheet metal}} group). The command waits until a flat face or a sketch is picked.

The panel is the one of a [Cell grid](topic:cell-grid), with these differences:

- It starts with round holes, size 5 mm, on a **pitch** of 8 mm, staggered, with a margin of 5 mm.
- **Size by** says how the spacing is typed: **Wall**, the metal left between two holes, or **Pitch**, center to center. With a pitch the panel shows the wall it leaves. For slots the pitch is the distance between rows.
- The cut goes through the thickness of the sheet and no deeper, so the other leg of a channel is not drilled. There is no pocket depth or direction.
- The **margin** is kept to the edges of the face, to holes already there, and to where a bend starts. A sketch outline that runs past a free edge is filled only up to the margin from that edge.
- **Holes across a bend:** draw the sketch outline on the face and let it run past a straight bend line. The sheet is read unrolled: the holes go round the bend and on up the flange, keep the margin from the flange's edges, and lie whole in the flat pattern. In the flat they are the outlines you set out; in the bent part each follows the bend's facets. Holes on the bend or the flange are drawn in the DXF as closed outlines, those on the flat face as circles. A picked face (no sketch) still stops where its bends start.

Under the panel: the number of holes, the open share and the smallest wall. Change the sheet and the field follows.

{{ui:Lay flat}} puts every hole where its face lies in the blank. Round holes are true circles, in the preview and in the DXF; the other shapes are closed outlines.

### Try it: a perforated guard

1. Sketch a 200 × 120 rectangle and make it a {{ui:Base flange}} with a thickness of 1.5 mm.
2. Click one of its long edges and add an {{ui:Edge flange}} with a length of 40 mm.
3. Click the large face of the first plate and choose {{ui:Perforate}}. Set the margin to 6 mm and leave the rest: round 5 mm holes, pitch 8 mm, staggered.
4. The panel counts 337 holes, 32.54 % open, with a smallest wall of 3 mm. The flange has none, and the holes stop 6 mm short of the bend.
5. Press {{ui:Lay flat}}, then {{ui:Save DXF}}: the file has the outline, the bend line and 337 circles.

:::note
Also not built: perforation across a curved flange's bend, an outline that runs over two bends, curved or rolled faces, punched shapes in a perforated field and tables of standard patterns. Not tried: fields near the 5,000 hole limit, the Exact Solids add-on, Studio windows. A large field of round holes takes several seconds to build.
:::

A part with a Perforate, or with a grid sized by pitch, cannot be opened by an older PartCraft.

## Formed shapes: dimple, emboss, louver, bridge, knockout, lance, flanged hole, own outline

Choose **Formed shape** in the Sheet metal list to put a shape at every point of a sketch drawn on a flat wall of the sheet. The sketch holds only free points (a point used by a line, arc or circle is not a place). Pick the kind and type the sizes; the part rebuilds at once, and the panel says how many places it found.

| Kind | Sizes | What it makes |
|---|---|---|
| Dimple | diameter, depth | a rounded cap pressed out of the wall. Depth is at most half the diameter. |
| Round emboss | diameter, depth, flat top diameter | a bump with sloping sides and a flat top. |
| Louver | length, width, height, turn | a tab pressed out, cut open along one long side; the other side and the two ends slope into the wall. |
| Bridge | length, width, height, turn | the same, cut open along both long sides. |
| Knockout | diameter, tabs (1 to 6), tab width, offset | a disc standing out of the wall by the offset, held by its tabs, with a thin slit through the wall round the rest of its rim. The offset is at most nine tenths of the thickness, so the disc stays held; it starts at half. |
| Lance | length, width, height, turn | a tongue cut on three sides and bent up along the fourth (the hinge, at the start of its length) to the height at its free end. The height is at most half the length. |
| Flanged hole | hole diameter, collar height | a through hole whose rim stands out of one side as a collar with the thickness of the sheet and a rounded foot. |
| Own outline | outline, depth, side lean, open top | an outline you draw, raised by the depth with sides that lean in by the lean angle (5 to 60 degrees) at every point. With **Open top** on, the top is cut away and only the leaning rim stays. |

The shape stands out on the side the sketch is drawn on; **Flip to the other side** presses it the other way. **Turn** rotates a louver or bridge about its middle, in degrees from the sketch's x direction. The wall keeps the sheet thickness straight through the shape (measured across the wall), and the part stays one solid.

Sizes are checked against the thickness and refused in words: a diameter under twice the thickness, a depth under a quarter of it, a louver or bridge lower than 1.25 times the thickness, too narrow or too short for its height.

Each shape is refused when its footprint plus the thickness would reach an edge or a bend (the message names the bend and how far it is), a hole or cut, another shape, or a wall that is not flat. A bend, jog or rip line drawn through a shape's footprint afterwards is refused, naming the shape. Suppress, delete and Undo work as for any feature, and moving a sketch point moves the shape.

**Lay it flat** fills each footprint back in as sheet (the sheet is whole there before it is formed), so the outline and the area are those of the same part without the shapes. The flat view draws each footprint in a thin line with a cross at its centre, and the DXF has them on the layer FORMS beside the bend layers. **Check sheet metal** warns when a footprint is nearer a bend line than the factor times thickness plus bend radius, as it does for a hole.

### Knockout, lance and flanged hole

A knockout leaves the sheet whole in the flat pattern: the footprint is drawn as a thin circle with a mark at each tab and a cross at the center. The slit is as wide as five hundredths of the thickness (at least 0.02 mm) and stops at each tab; the tabs together may take at most three quarters of the rim.

A lance is a real cut in the flat sheet: its three free sides are cut lines (on the outline layer of the DXF), and the hinge side is a mark on the layer FORMS. The tongue keeps the sheet thickness measured across the wall, as the other shapes do.

A flanged hole has a real hole in the flat pattern, smaller than the finished hole. The size is our own rule, not a standard: the metal of the ring between the pre-punch hole and the finished hole, and as much again drawn in from around it, makes the collar. So the pre-punch radius squared is the finished radius squared less (twice the finished radius plus the thickness) times the collar height, divided by two. A collar higher than a pre-punch hole of a quarter of the thickness allows is refused, and so is one lower than the thickness. The finished hole is drawn as a circle on the layer FORMS. Check your shop's own figures before cutting metal from this flat.

### Own outline and Your forms

Choose **Own outline**, then **Outline from** a second sketch holding one closed outline (an outline that crosses itself, or with inner outlines, is refused). The outline is placed at every point with its own origin: the origin of its sketch, as seen from the front of that sketch. Depth is how far it stands out; the top is the outline moved in by depth times the tangent of the lean, and a shape whose top would be empty or split in two is refused. A convex outline is built exactly; any other outline is built in ten thin steps.

**Save as a form** keeps the outline, depth, lean and open top under a name in **Your forms**, where its origin is the middle of its box. Your forms are kept in this browser (not on any server), at most 100 forms and 400 points each. A saved form is listed in the **Shape** list by its name and places like any shape. A part that uses a form carries it, so it opens on a computer without your list; a form in the part and one in your list with the same name use the part's numbers. **Save list** writes a file (`.pcforms.json`), **Read list** reads one back and asks what to do with names that clash, and **Remove** takes a form out of the list (parts that use it keep their own copy). A file is checked number by number and its names are cleaned; nothing in it is ever run.

An older PartCraft opening a part with a knockout, lance, flanged hole or own outline says that a number in the shape is out of range and does not open the part; a part with a form from a body or a shape across a bend makes it say that the file is from a newer PartCraft. With Exact Solids on, formed shapes are built by the mesh kernel as before.

### A form from a body

The sheet can be pressed over a solid body of your own, the punch. In the Formed shape panel set **Shape** to **From a body**, then take the body one of two ways:

- **From a part file** reads a part you saved, for example one that holds only the punch.
- **Body** lists the bodies of this part that do not touch the sheet, and **Pick it in the view** takes the one you click. The one you choose is used as the punch and is left out of the sheet: it is not joined to it, not laid flat and not counted in its volume.

Either way the body's triangles are copied into the step, so the part builds on a computer without the other file. If you change the original body later, pick it again.

**Rests on** is the flat face the punch stands on against the sheet (the largest one to begin with). The punch's longest side lies along the sketch's x direction; **Turn** rotates it. Tick a face under **Cuts through** and the metal over that face is cut away, leaving that side open like a louver; the flat pattern shows a cut line there. The wall keeps its thickness over the punch (within 5 percent on sides leaning up to 60 degrees). **Save as a form** keeps the punch in **Your forms** with a small picture; a list that holds such a form cannot be read by an older PartCraft, which says it is from a newer one.

A punch is refused, in words, when it is not one closed solid, when the face it rests on is not flat or part of the body lies below it, when it has an undercut (part of it faces back toward the sheet, so it could not come out again), when it is higher than half the width of its base, narrower than twice the sheet thickness, lower than a quarter of it, or has more than 4000 triangles.

### A shape across a bend

Every kind of formed shape, a form from a body included, can be pressed across a bend. Set **Place** to **On a bend**, press **Pick** and click the round face of the bend. **Distance from the end** is measured along the bend to the middle of the shape, **Offset across** moves it toward one wall, and **Turn** rotates it (at 90 degrees a louver or a bridge lies across the bend). **Count** makes a row, spread evenly or at a distance you type. A point of the sketch that lies on the strip of the bend as the flat pattern has it is taken as a place too.

The shape follows the round of the bend and runs onto both walls. It stands out on the outside of the bend; **Flip to the other side** raises it toward the inside, where it may be no higher than the inside radius allows. The flat pattern has the sheet whole under it, with the mark across the bend line and any cut lines or holes; in a DXF the mark is on the layer FORMS.

A shape on a bend is offered on a bend of 30 to 150 degrees between two flat walls made by an edge flange, miter flange, contour flange, sketched bend or a converted solid. It is refused, in words, when it is wider than the bend is long there, reaches past the flat length of a wall, meets a hole, a cut, a gusset or another shape, or is too high for the inside of the bend. **Check sheet metal** names a shape that no longer fits after the bend changed.

### Try it: three raised bars and one across the bend

1. Make a punch: draw a half circle of radius 3 closed by its diameter, extrude it 20 mm and save the part.
2. In another part make a base flange 100 by 60 mm, 1 mm thick, and an edge flange 30 mm high at 90 degrees. Draw a sketch with three points on the base wall.
3. Choose **Formed shape**, set **Shape** to **From a body** and take the punch **From a part file**. Three raised bars appear, the wall 1 mm thick through each. Tick an end face under **Cuts through** to open that end of each.
4. **Save as a form**, name it, then add another formed shape, choose your form, set **Place** to **On a bend**, pick the bend and set **Turn** to 90.

Not built: shapes on a hem, a jog, a rolled or lofted wall or a bend along a curved edge, a punch with undercuts, a die side shaped differently from the punch, makers' size tables, an outline with inner outlines, and a flat that shows the stretch of the metal inside a shape.

## A gusset across a bend

A gusset is a small stiffening rib a shop presses across a bend. {{ui:Bend gusset}} adds it as a step: in the folded part it is real shape, standing inside the bend and showing as a dent outside, and on the flat pattern it is a mark.

1. Choose {{ui:Bend gusset}}, then click the round face of a bend, inside or outside. ({{ui:Pick}} in the panel picks another bend.)
2. Set {{ui:Style}} ({{ui:Flat}}: a flat sloping crest; {{ui:Round}}: a rounded one), {{ui:Width}} along the bend and {{ui:Reach}}: how far it runs out on each wall, measured from the inside corner where the two walls would meet.
3. Set {{ui:Count}}. With {{ui:Spacing}} {{ui:Even}} the gussets are spread with equal gaps over the whole bend. With {{ui:A distance}}, set the {{ui:Distance}} from middle to middle and {{ui:From the end}}, the distance from the end of the bend to the first middle; {{ui:Measure from the other end}} starts at the other end.

The wall keeps its thickness through the crest. The sides are thinner, as pressed metal is: the dent is made a little narrower than the rib, so no metal is added or lost. Width, reach, count and the distances take parameters. The gussets are worked out again from the bend at every rebuild, so they follow a changed flange length, angle or thickness. The step is suppressed, undone and deleted like any other.

### Try it: three ribs in a bracket

1. Make a base flange 100 by 60 mm, 1.5 mm thick, and an edge flange on a long edge, 30 mm long at 90°.
2. Choose {{ui:Bend gusset}}, click the bend, keep {{ui:Flat}}, width 6 and reach 8, and set the count to 3. Three ribs show inside the bend and three dents outside.
3. Choose {{ui:Lay it flat}}: the outline is whole, with one mark across the bend line for each gusset (its outline and a center line). In a DXF they are on the layer FORMS with the formed shapes.

A gusset is refused, in words, when the reach is longer than a flat wall, the gussets overlap or do not fit on the bend, the bend is under 60° or over 120°, the width is under three thicknesses, or a hole, a cut or another shape is in the way. A hem, a jog, a sharp corner of a converted solid and a bend along a curved edge take none. {{ui:Check sheet metal}} names a gusset that no longer fits.

## Lay it flat

Every sheet panel ends with **Flat pattern**. Press {{ui:Lay flat}}:

- A preview shows the blank, with each bend's center line dashed (an arc for a curved flange).
- **Size** and **Area** are those of the blank.
- Each bend is listed with its direction (**up** or **down**), angle, inside radius, allowance and, under 180°, deduction.

A bend adds its **bend allowance** to the flat: angle (in radians) × (inside radius + K-factor × thickness), or the figure from your table. So a 90° bend of a 2 mm sheet with a 2 mm radius and K-factor 0.44 adds 4.524 mm.

Holes, cuts and reliefs show in the flat wherever they are, flanges and bent base flanges included. Round holes square to the sheet stay true circles. A {{ui:Projected cut}} keeps a true outline across a bend. Another hole or cut **through a bend** (an extruded cut) comes out as many short straight pieces, close to the true curve but not exact.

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

A flat pattern view on a drawing takes dimensions on its holes, slot ends, edges and bend lines; see [Dimensions on a drawing](topic:drawing-dimensions), "On a flat pattern view".

## Check sheet metal

In the lab. Before a part goes to the shop, press {{ui:Check sheet metal}} in the Sheet metal group (the Surfaces tab in the PRO-cad1 Ribbon layout). A panel opens on the model and lists what a shop would send back or what will not bend or lay flat. The list runs again after every change while the panel is open; {{ui:Run}} runs it by hand. It never stops you saving, exporting or laying the part flat.

Each line says what is wrong, the measured value and the limit. Click a line to zoom to the bend, flange or hole and mark it. The rules:

- **Small radius**: the inside bend radius is under the smallest (factor × thickness).
- **Short flange**: a flange is shorter than factor × thickness + the bend radius.
- **Hole near a bend**: a hole or cutout lies nearer a bend line than factor × thickness + the bend radius. It is measured on the flat pattern, from the edge of the hole to the middle line of the bend.
- **No relief**: a flange that stops short of the edge (an offset) with its relief set to none (a slit counts as a relief), so the bend ends inside the sheet.
- **Roll radius** and **roll stretch**: a [contour roll](topic:sheet-metal#contour-roll) is curved tighter than the smallest inside radius, or its unrolled section stretches more than the limit.
- **Short strips**: a bend [made as small bends](topic:sheet-metal#make-as-small-bends) has strips shorter than the smallest flange of the material.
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

Ending a flange at a face or a plane; ending hems, jogs, miter and contour flanges at a point; forms from a solid body and shapes across a bend other than a gusset (a gusset across a bend is built: see A gusset across a bend; a dimple, louver, bridge, round emboss, knockout, lance, flanged hole and an outline of your own are built on flat walls: see Formed shapes), flanges added to a curved flange's leg, hems on curved edges, a sketched outline on a curved edge or on miter and contour flanges, holes across a bend drawn in an outline, rounded and obround flange reliefs, a slit with a width, and unfolding a selected bend in the 3D view.

## Messages

- **Closed profiles need a seam**, **The seam needs a gap above 0** or **longer than half a profile**: set {{ui:Seam at (% of profile A)}} and {{ui:Seam gap (mm)}}.
- **The two profiles lie on one plane**, **touch**, or **must both be open or both be closed**: change the sketches.
- **Each profile of a lofted sheet must be one chain**: no branches and only one piece.
- **The wall between these profiles crosses itself**: change the start on profile A or profile B, or choose {{ui:Turn the other way}}.
- **This chord tolerance needs more than 720 strips**, **The bends crowd a corner**: use a larger chord tolerance or a smaller radius.
- **The flat pattern would lie over itself**: move the seam.
- **A contour roll takes lines and arcs only**, **needs an open profile**, or the profile **is in several pieces** or **branches**: draw one open chain of lines and arcs.
- **The profile touches or crosses the axis**: keep it all on one side.
- **A contour roll needs an axis** or **The axis has to lie in the plane of the profile's sketch**: draw a centerline in that sketch.
- **A full turn needs a seam gap**: type a gap above 0.
- **Piece … is too short for the bend radius** or **An arc … is too tight**: make the piece longer or the arc larger.
- **The sketch of a joined roll has to be on the end face** or **The first line … has to lie along the picked edge**: draw the sketch on the sheet's end face at that edge.
- **Sheet metal needs a base flange before it**: move the feature below a base flange, or convert a solid first.
- **Segments … overlap** or **touch**, or **Segment … ends at … mm**: move or narrow a piece.
- **Trim to bend works on two flanges on edges square to each other**, or **The wall is too narrow to trim**: pick two such flanges, or make the wall wider.
- **That edge is not on a flat part of the sheet**: pick an edge of a face of the sheet. A solid made another way needs Convert to sheet metal first.
- **The sheet must have straight sides across the whole bend**: a hole, notch or corner falls inside the bend.
- **No face lies behind the picked one** or **too thick to be taken as a sheet**: pick one of the large faces of a thin solid.
- **The bend table has no row for…**: that bend uses the K-factor.
- **The sheet closes on itself**: rip the corners that have to open.
- **That rip would leave a piece of the part on its own**: draw the line from a free edge toward a bend, not along the wall.
- **These two edges are not the ends of two walls that meet at a corner**: pick the edges running up the walls at the open corner.

For a cone, chute or other surface that is not a sheet metal part, **Unroll flat** in the Surfaces tools lays it flat at true size: see the topic Freeform surfaces (NURBS), section Unroll a surface flat.
