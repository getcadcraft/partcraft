---
title: Sheet metal: flanges, hems, bends and the flat pattern
summary: Start a sheet metal part from a sketch or from a thin solid, set its thickness, bend radius, K-factor or bend table once, add flanges, hems, jogs and sketched bends, close corners, and lay it flat as a DXF for cutting.
section: tasks
order: 94
keywords: flat pattern, unfold, development, developed length, bend allowance, bend deduction, bend table, bend line, dxf for laser, laser cutting, sheet metal, base flange, edge flange, flange, miter flange, mitre flange, contour flange, hem, teardrop hem, rolled hem, jog, joggle, sketched bend, corner closure, convert to sheet metal, curved flange, flanged hole, bend, bend radius, k-factor, k factor, thickness, gauge, relief, bend relief, channel, bracket, enclosure, box, bent sheet
---

Sheet metal parts start with a **Base flange** (or with a thin solid you convert: see below). It sets the sheet for the whole part: its **thickness**, the **inside bend radius**, the **K-factor** and, if you have one, your **bend table**. Everything bent after it uses those, so the part stays one sheet that can be laid flat.

Sheet metal is built by the mesh kernel, PartCraft's own (see [The mesh kernel](topic:solid-kernels)): the bends are drawn as small flat facets, so the solid and its volume are a little approximate. The **flat pattern is not measured from those facets**: its lengths come from the sheet's own numbers and the bend allowance. The Exact Solids add-on does not build sheet metal; a part with it is built by the mesh kernel.

All the commands are under {{ui:More}} in the Features group, in the Sheet metal list.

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

## Convert a thin solid

For a solid made another way (an extruded L, a shelled-out bracket, a part from a file): click the flat face you want the flat seen from and choose {{ui:Convert to sheet metal}}. The solid must be **one thickness**, made of flat faces and bends. PartCraft finds the thickness and the bends; the solid itself is not changed.

- A rounded bend is unfolded with its own inside radius.
- A **sharp** corner stays sharp in the solid; the flat treats it as a bend with the radius in the panel.
- A shape that closes on itself (a tube, a box with every side joined) cannot be laid flat: cut a slot along one corner first.

After converting you can add flanges and hems to it.

## Lay it flat

Every sheet panel ends with **Flat pattern**. Press {{ui:Lay flat}}:

- A preview shows the blank, with each bend's centre line dashed (an arc for a curved flange).
- **Size** and **Area** are those of the blank.
- Each bend is listed with its direction (**up** or **down**), angle, inside radius, allowance and, under 180°, deduction.

A bend adds its **bend allowance** to the flat: angle (in radians) × (inside radius + K-factor × thickness), or the figure from your table. So a 90° bend of a 2 mm sheet with a 2 mm radius and K-factor 0.44 adds 4.524 mm.

Holes, cuts and reliefs show in the flat wherever they are, flanges and bent base flanges included. Round holes square to the sheet stay true circles. A hole or cut **through a bend** comes out as many short straight pieces, close to the true curve but not exact.

If the flat pieces lie over each other, the flat says so: that blank cannot be cut as one piece.

{{ui:Save DXF}} and {{ui:Save DXF 2000}} save the flat in millimetres: the outline on layer **OUTLINE**, bend lines on **BEND** (dashed) and a note such as "UP 90° R2" on **BEND_NOTES**. {{ui:Nest on sheets…}} lays out many (see [Nest flat parts on sheets](topic:nest-flat-parts)). A drawing can show the flat as a view (see [Drawings](topic:drawing-pdf)).

:::note
Check the K-factor or bend table with your shop before cutting: the flat's length depends on it, and it varies with material, thickness and tooling.
:::

## Not built

Forming tools (louvres, dimples), lofted bends, flanges added to a curved flange's leg, hems on curved edges, relief shapes other than rectangular, and unfolding a selected bend in the 3D view.

## Messages

- **Sheet metal needs a base flange before it**: move the feature below a base flange, or convert a solid first.
- **That edge is not on a flat part of the sheet**: pick an edge of a face of the sheet. A solid made another way needs Convert to sheet metal first.
- **The sheet must have straight sides across the whole bend**: a hole, notch or corner falls inside the bend.
- **No face lies behind the picked one** or **too thick to be taken as a sheet**: pick one of the large faces of a thin solid.
- **The bend table has no row for…**: that bend uses the K-factor.
