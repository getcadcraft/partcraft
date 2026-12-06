---
title: Emboss and engrave: raise or sink a sketch or text on a face
summary: Raise a sketch or text from a face, or sink it into the face, on a flat face or wrapped round a cylinder or a cone. Wrapping keeps lengths along the surface, so a 20 mm letter is 20 mm of arc. The pattern is a sketch, so editing the sketch or the words rebuilds the part.
section: tasks
order: 67
keywords: emboss, engrave, deboss, wrap, wrap onto face, text on cylinder, lettering, logo, label, name plate, raised text, sunk text, cylinder, cone, curved face, unroll, develop, arc length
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

## The settings

| Setting | What it does |
|---|---|
| Sketch | The pattern: its closed loops, its text, or both. Use the closed shapes the sketch tools make, and text from the Text tool. A hole inside a loop stays a hole. |
| Mode | **Raised** adds material above the face; **Cut** removes material below it. A raised pattern on a bore wall stands out towards the axis. |
| Method | **Project** for a flat face, **Wrap** for a cylinder or a cone. The first face you pick sets it. A flat face with Wrap, or a round face with Project, says so in words and builds nothing. |
| Depth | How far the pattern stands out of the face or sinks into it, along the face's normal (on a round face, along the radius or the cone's normal). |
| Angle, Shift (wrap) | Where the pattern sits on a round face: degrees round the axis and mm along the axis or slant from the middle of the face. |
| Center the pattern | On: the middle of the pattern's box is at that place. Off: the sketch's own origin is. |
| Faces | The faces to emboss. Pick several: each gets the pattern (flat faces by projecting, round faces by wrapping). |

## When PartCraft says no

- **The pattern does not fit once round the face.** A wrapped pattern wider than the circumference is refused, with the width and the circumference in the message. A pattern that would run off the end of the face is refused too, and one that runs off the edge of a face that is only part of a turn.
- **A raised pattern runs off a flat face.** It would float in the air. Make it smaller or move the sketch. A cut may run past the edge: it makes a notch.
- **The sketch plane is edge-on to the face.** A pattern cannot be projected along a direction that lies in the face's plane.

## Good to know

- The result is **faceted**, like every round face on the default kernel: the wrapped pattern is cut into small steps of the part's Curves setting, so a letter on a 40 mm cylinder is made of short flat pieces. At the default (64 facets round) the added volume of the 20 by 10 example is 205.4 mm3 against the exact 205 (0.2 %); at 256 facets it is 205.00. The cylinder's own facets sit inside the true circle, which is why a faceted body raises a little more than the exact figure.
- **Exact Solids** does not build the Emboss: with the add-on on, a part that holds one is built by the mesh kernel and the status line says so (it is shown as "fallback", never as an exact solid).
- The print check reads the part as closed (no open or shared edges, one shell). On a densely wrapped pattern it can also list a few self-crossing triangles, up to about 25 in the checks we ran: they are thin slivers on the round face, one rounding step apart in the stored numbers, and the part itself is still one closed solid.
- Naming: the raised tops (or sunk floors) and the walls are named faces, so a later fillet or sketch can find them.
- Not built: spheres, tori and free-form (B-spline) faces; one pattern across a chain of tangent faces (flat, cylinder, flat) as one piece (each picked face gets its own copy); a pattern wrapped past a full turn; flush lettering in a second color; embossing without a face (use Extrude); an exact (not faceted) wrap with Exact Solids.
- A pattern comes from a sketch: closed shapes or text. A drawing in a DXF file comes in as a sketch through the DXF sketch import (see [Open a DXF as a sketch](topic:open-dxf-sketch)), and can then be the pattern. Other file types (SVG, for example) are not read.
- A file with an Emboss needs this version or a later one: an older version refuses the file instead of opening it without the emboss.

See also [Text in a sketch](topic:sketch-text), [Features](topic:features) and [What is not built yet](topic:not-built-yet).

A text with **Stencil bridges** ticked is embossed or engraved with its bridged outlines (see [Sketch text](topic:sketch-text)); the bars are full depth, a bridge height is not used here.
