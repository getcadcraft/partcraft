---
title: Emboss and engrave: raise or sink a sketch or text on a face
summary: Raise a sketch or text from a face, or sink it into the face, on a flat face, wrapped round a cylinder or a cone, or laid over a free-form face. Wrapping keeps lengths along the surface, so a 20 mm letter is 20 mm of arc. The pattern is a sketch, so editing the sketch or the words rebuilds the part.
section: tasks
order: 67
keywords: sketch on a round face, sketch on a cylinder, sketch on a cone, flat view, seam, emboss, engrave, free-form face, dome, ellipsoid, curved surface, sphere, torus, ring, ball, tangent chain, mirrored, mirror writing, deboss, wrap, wrap onto face, text on cylinder, lettering, logo, label, name plate, raised text, sunk text, cylinder, cone, curved face, unroll, develop, arc length, cut off, trim, rim, hole, vase
---

An **Emboss** is a feature in the history, like Extrude. You pick the faces, choose a sketch (closed shapes, text, or both) and a depth, and PartCraft raises the pattern out of the face or sinks it into the face. This page walks through a plate, a cylinder and a cone first, then lists every setting. In the lab build only. The pictures were taken in the lab.

## Worked example: a name on a plate, a name round a pipe, a name on a cone

### Raise text on a flat face

1. Make a plate: a rectangle sketch 80 by 30, extruded 6 mm.
2. Make a second sketch on the same plane, choose {{ui:Text}} (Sketch tools, More), type CADCRAFT, size 8, alignment center. Exit the sketch.
3. Click the top of the plate, then choose {{ui:Emboss}} (Features, More). The panel says Raised, Project, depth 1. The volume of the part grows by the area of the letters times 1 mm; the panel prints that area.
4. Set **Mode** to Cut and the depth to 0.5: the letters are engraved and the volume drops by the area times 0.5 mm. Edit the text in its sketch: the part rebuilds with the new word.

The sketch does not have to lie on the face. The pattern is cut out along the sketch's normal and kept between the face's plane and the depth, so a sketch on the front plane can raise its shape on the top face.

### Wrap round a cylinder

5. Start a new part with a {{ui:Cylinder}} (diameter 40, height 60, Ready shapes). Add a sketch with a rectangle 20 wide and 10 high, centered on the origin.
6. Click the round side, then choose {{ui:Emboss}}. Because the face is round, **Method** says Wrap. Raised, depth 1.
7. The pattern is unrolled onto the surface: its x runs along the arc and its y along the axis. The panel says "wrapped, 20 by 10 mm, 57.3 degrees round the axis". 20 mm of arc on a 20 mm radius is one radian. The volume grows by 205 mm3 (height 10 x half of one radian x (21 squared minus 20 squared)); the result is a little more than that because the cylinder itself is made of flat facets (see Good to know).
8. Change **Angle round the axis** to turn the pattern about the cylinder, and **Shift along the axis** to slide it up or down. Both are measured from where it starts: the reference direction is the world X axis (the world Y axis when the cylinder lies along X), turning counter-clockwise looking against the axis; the shift is from the middle of the face.
9. Change the cylinder's diameter (a parameter, or its panel): the emboss follows the face and is rebuilt.

### Wrap round a cone

10. A {{ui:Cone}} (base 40, top 30, height 100) is wrapped the same way. A cone cannot be rolled out as a sheet without bending, so PartCraft uses its developed (flat pattern) shape: lengths along the surface stay true, so a letter 8 mm high is 8 mm high along the slant, and a word narrows or widens a little in angle as the cone narrows. Nothing is projected from the axis, so the letters do not stretch.

## A sketch on the round face itself (in the lab)

Instead of drawing on a plane and placing the pattern afterwards, you can draw straight on a cylinder or a cone, with the face laid flat.

1. Make a {{ui:Cylinder}} (diameter 60, height 80, Ready shapes).
2. Click the round side and choose {{ui:Sketch}}. The face is shown laid flat: a rectangle 188.50 by 80 mm with the **Seam** marked at both ends (the line where the face was cut open, opposite the point you clicked). The status line gives the size. The middle of the rectangle, the sketch's origin, is the point of the face round from where you clicked, half way up.
3. Draw as on any plane: all the sketch tools, relations and dimensions work. Draw a circle 20 mm across and a text in the middle, then exit the sketch. In the 3D view the curves are laid on the face, within 0.01 mm of the true wrapped shape.
4. With the sketch selected choose {{ui:Emboss}}. The face and the place come from the sketch, so there is nothing to pick or place: choose **Raised** or **Cut** and the depth. Lengths are kept along the surface, so the 20 mm circle is 20 mm measured round the cylinder, and the cut is where the sketch shows. A letter drawn inside the circle counts as a hole in it, so here the circle is sunk and the letters are left standing.
5. Change the cylinder's diameter or height: the sketch stays at its flat distances from the middle, and the emboss follows.
6. Try a cone ({{ui:Cone}}, base 60, top 30, height 60). It is laid flat as part of a ring (a ring sector): the status line gives its two radii, measured from the cone's tip (61.85 and 123.69 mm), and its angle (87.31 degrees). A shape drawn there is raised or cut square to the cone's surface.

The sketch is for Emboss. {{ui:Extrude}}, {{ui:Revolve}} and the other features that need a flat sketch refuse it in words. {{ui:Project}} and snapping to other sketches are not available on a round face. Flush lettering is for flat faces only. A part with such a sketch is built by the mesh kernel, also with Exact Solids on. Not built: other curved faces (spheres, tori, free-form and oval faces), a pattern that wraps past a full turn, and moving an existing sketch onto a round face.

## The settings

| Setting | What it does |
|---|---|
| Sketch | The pattern: its closed loops, its text, or both. Use the closed shapes the sketch tools make, and text from the Text tool. A hole inside a loop stays a hole. |
| Source (0.15, in the lab) | **The sketch's own shapes**, or **Picture: name**: the chosen drawing of a [picture parameter](topic:parameters) is fitted into the box around the sketch's shapes, proportions kept. Choosing another drawing in the Parameters table swaps the artwork. Shown once the part has a picture parameter. |
| Mode | **Raised** adds material above the face; **Cut** removes material below it. A raised pattern on a bore wall stands out towards the axis. **Flush** (0.14, in the lab) cuts like Cut and keeps the removed volume as a separate piece in the **Fill color** you choose, so the top stays level and the letters are a second color. |
| Fill color (Flush) | The color of the inlay piece. The card prints the inlay's volume on its own line; the part's volume stays the part without the inlay. |
| Method | **Project** for a flat face, **Wrap** for a curved face. The first face you pick sets it. A flat face with Wrap, or a round face with Project, says so in words and builds nothing. |
| Depth | How far the pattern stands out of the face or sinks into it, along the face's normal (on a round face, along the radius or the cone's normal). |
| Angle, Shift (wrap) | Where the pattern sits on a round face: degrees round the axis and mm along the axis or slant from the middle of the face. |
| Mirrored (0.14, in the lab) | Writes the pattern as mirror writing: it is flipped across its own middle line before it is placed. The result and the preview show the flipped pattern. It works on flat faces, round faces, spheres, tori and tangent chains. |
| Cut off at the face edges (in the lab) | Cylinders, cones, spheres, tori and the sides a spline makes with Revolve: the part of the pattern past the edges and holes of the face is left out instead of the whole feature being refused (see below). Off unless you tick it. |
| Center the pattern | On: the middle of the pattern's box is at that place. Off: the sketch's own origin is. |
| On a torus, keep lengths | **Round the tube** or **Along the ring** (spheres and tori only; see below). |
| Tangent chain (0.14, in the lab) | Takes the picked flat or cylinder face together with the faces that meet it smoothly, and lays one pattern across them (see below). |
| Faces | The faces to emboss. Pick several: each gets the pattern (flat faces by projecting, round faces by wrapping). |

### A sphere or a torus (0.14, in the lab)

Pick the face of a sphere or a torus (the outside) and choose {{ui:Emboss}}. The pattern's place is not set by a click: it is the point of the surface nearest the sketch's center along the sketch's normal (so put the sketch beside the ball or ring, facing it). **Angle** turns the pattern about that point. A sphere cannot be rolled out flat, so some lengths must stretch, and the card says by how much:

- **Sphere.** Distances from that point are kept, and so are directions from it: a line through the point keeps its length, a circle round the point is a little shorter on the ball. The card prints the largest stretch across the pattern in percent (at 8 mm letters on a 40 mm ball, under 1 %). A pattern that reaches more than 120 degrees from its point (as an angle at the center) is refused, with the face named.
- **Torus.** Choose **Round the tube** (lengths kept round the tube, and along the ring at the pattern's middle line) or **Along the ring** (lengths kept along the ring at the middle line, and round the tube). The middle line is where the point sits. Lengths in the other direction change with the ring's radius, and the card gives the largest stretch in percent. A pattern that would go once round the ring or the tube is refused.

The pattern reads correctly from outside the surface. Spheres and tori are faceted like the other round faces on the default kernel. With Exact Solids on, a part with an Emboss is built by the mesh kernel, as before.

### Free-form faces (in the lab)

A face that curves two ways and is none of the shapes above, such as an {{ui:Ellipsoid}} or a domed face made with {{ui:Dome}}, takes a pattern too. So does the side that a spline makes with {{ui:Revolve}} (a vase) or {{ui:Extrude}} (a curved wall): it is a face of its own, apart from the flat ends.

1. Click the face **where you want the middle of the pattern**, then choose {{ui:Emboss}}. Method says Wrap. The place you clicked is saved with the part.
2. The pattern is laid along the surface from that point: a point of the sketch 6 mm up and to the right of its middle lands 6 mm along the surface in that direction. Letters stand upright (on a level face, upright as seen from the top view).
3. The height is measured at right angles to the surface all over, so letters raised 1 mm are 1 mm high on the crown and on the slope. **Cut** engraves the same shape.
4. **Angle** turns the pattern about the point, **Shift** moves it up the face, **Mirrored** writes it backwards. Change the sketch or the text and the emboss follows.

A surface that curves two ways cannot be flattened without stretching, so the panel prints the largest stretch across the pattern in percent. A pattern that would stretch more than 50 %, fold over itself or run off the face is refused, with the face named. If a face was chosen without a click on it (for example from a named selection), the pattern is laid from the point under the sketch's middle, along the sketch's normal.

### One pattern across faces that meet smoothly (Tangent chain, 0.14, in the lab)

On a box with rounded vertical edges a label can run round the corner. Pick a side face, tick **Tangent chain** in the panel: PartCraft takes the neighbours that meet it with no crease (flat faces and cylinders whose lines run the same way, within a hundredth of a radian), lays the whole chain out as one flat strip (these faces unroll with no stretch), places the pattern once on the strip, and maps it back. A letter that crosses a join is whole. The place is the point of the picked face nearest the sketch's center, and the height is the sketch's height along the lines, so put the sketch's center on the picked face near the corner and the letters run on past it. Only as many faces as the pattern needs are taken. It is refused, with the face named, when the pattern is longer than the faces (it ends at a crease, or goes on into a cone, sphere or torus, which does not unroll) or when it would overlap itself going all the way round.

### Flush: letters level with the face in a second color (0.14, in the lab)

Set **Mode** to Flush on a flat face and pick a **Fill color**. The pocket is the same as Cut. The volume it removed is kept as its own closed piece (the inlay), drawn in the fill color with its top on the face. The inlay is not part of the part's solid, so later features do not cut it. Change the words in the sketch and both the pocket and the fill rebuild. {{ui:Export}} to 3MF writes the part and the inlay as two objects with their own colors that touch with no gap or overlap; GLB and OBJ write the inlay as a second colored piece; STL and STEP leave it out and the status line says so. The Print stage's own 3MF writer does not carry the inlay yet.

### Cut off at the face edges (turned faces, in the lab)

A pattern that runs past the rim of a cup or over a hole in its wall is cut off there when you tick **Cut off at the face edges** in the panel. It works on turned faces: a cylinder, a cone, a sphere, a torus, and the side a spline makes with {{ui:Revolve}} (a vase). The face's real outline is followed: a level, slanted or notched rim, holes in the wall, and the side edges of a face that is only part of a turn. Following the real outline, and the tick on spheres, tori and spline-revolved sides, come with the 0.17 lab build.

1. Make a {{ui:Tube}} (diameter 60, wall 3, height 80, Ready shapes) and a sketch with a few slanted bars, the upper ones reaching past the top.
2. Click the outer side and choose {{ui:Emboss}}. Untick **Center the pattern** so the bars stay where you drew them, measured from the middle of the face (or leave it on and push the pattern up with **Shift along the axis**). PartCraft says the pattern runs off the end of the face and names the tick.
3. Tick **Cut off at the face edges**. The ribs are made and stop at the rim. With **Mode** Cut the grooves run out through the rim.

The status line and the panel say what share of the pattern was kept, for example "80 % of the pattern is kept". Where the pattern is cut, the end of a rib or groove follows the edge itself, carried straight out at right angles to the wall. On a slanted rim or round a hole the end is therefore square to the wall, not flat in one plane, and where the wall leans (near the top of a vase) a raised rib can stand a little above the rim.

Small clearances keep the solid clean. A cut runs 0.01 mm past every edge so that no skin is left. A raised rib stops 0.02 mm short of an edge that is slanted, notched or round a hole, and 0.02 mm short of the rim plane of a cone with level rims. On a cylinder with level rims raised ribs end in the rim's own plane.

**A vase.** Click the side where you want the pattern, choose {{ui:Emboss}} and tick the box. The pattern is then laid round the axis from the point you clicked: its width is kept at the height of that point (it is narrower where the vase is narrower and wider where it is wider) and lengths up the wall are kept along the curve. It may go nearly all the way round. Without the tick the pattern is laid along the surface as on any free-form face (above), and one that does not fit is refused with a sentence that names the tick.

The tick is saved with the part. Editing the sketch, the rim or the hole rebuilds the trimmed pattern. A pattern that is wholly off the face is refused. A pattern wider than one turn is still refused, with or without the tick. Without the tick a cylinder or cone only checks how high and how low the face reaches and its side angles, so a raised pattern can pass over a hole.

Not followed: flat faces (a cut there may already run past the edge), free-form faces that are not turned (an ellipsoid, a dome, the side of a spline extrusion: the panel says so) and tangent chains. If the edges of a cylinder or cone face cannot be read, the panel says so and the pattern is cut at the lowest and highest points only.

## When PartCraft says no

- **The pattern does not fit once round the face.** A wrapped pattern wider than the circumference is refused, with the width and the circumference in the message. A pattern that would run off the end of the face is refused too, and one that runs off the edge of a face that is only part of a turn or of a vase, unless **Cut off at the face edges** is ticked. With the tick, a pattern that is wholly off the face is refused.
- **A raised pattern runs off a flat face.** It would float in the air. Make it smaller or move the sketch. A cut may run past the edge: it makes a notch.
- **The sketch plane is edge-on to the face.** A pattern cannot be projected along a direction that lies in the face's plane.

## Good to know

- The result is **faceted**, like every round face on the default kernel: the wrapped pattern is cut into small steps of the part's Curves setting, so a letter on a 40 mm cylinder is made of short flat pieces. At the default (64 facets round) the added volume of the 20 by 10 example is 205.4 mm3 against the exact 205 (0.2 %); at 256 facets it is 205.00. The cylinder's own facets sit inside the true circle, which is why a faceted body raises a little more than the exact figure.
- **Exact Solids** does not build the Emboss: with the add-on on, a part that holds one is built by the mesh kernel and the status line says so (it is shown as "fallback", never as an exact solid).
- The print check reads the part as closed (no open or shared edges, one shell). On a densely wrapped pattern it can also list a few self-crossing triangles, up to about 25 in the checks we ran: they are thin slivers on the round face, one rounding step apart in the stored numbers, and the part itself is still one closed solid.
- Naming: the raised tops (or sunk floors) and the walls are named faces, so a later fillet or sketch can find them.
- Not built: the faces of a Loft or a Sweep (the default kernel does not build those features, and with Exact Solids on a part with an Emboss is built by the default kernel, so the face is not there to emboss); a spline's side made with a twist, a taper or a lean, which cannot be selected; Flush on a free-form face; the inside of a sphere or a torus; a tangent chain that holds a cone, a sphere or a torus, or whose lines do not all run the same way; a pattern wrapped past a full turn; color in STL and STEP files (the Flush fill is left out of those, the pocket stays, and the status line says so); several fill colors in one Emboss; Flush on a round face (refused in words, use Cut); embossing without a face (use Extrude); an exact (not faceted) wrap with Exact Solids.
- A pattern comes from a sketch: closed shapes or text. A drawing in a DXF file comes in as a sketch through the DXF sketch import (see [Open a DXF as a sketch](topic:open-dxf-sketch)), and can then be the pattern. An SVG drawing comes into a sketch with {{ui:More}} › {{ui:SVG, PDF, EPS or STEP curves}} (see [SVG drawings, STEP curves, airfoils and formula curves](topic:sketch-from)); turn its text into paths first.
- A file with an Emboss needs this version or a later one: an older version refuses the file instead of opening it without the emboss.

See also [Text in a sketch](topic:sketch-text), [Features](topic:features) and [What is not built yet](topic:not-built-yet).

A text with **Stencil bridges** ticked is embossed or engraved with its bridged outlines (see [Sketch text](topic:sketch-text)); the bars are full depth, a bridge height is not used here.
