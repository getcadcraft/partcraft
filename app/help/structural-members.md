---
title: Frames from steel sections
summary: Put steel sections along the lines of one or more sketches to make a welded frame: mitered, butt or coped corners, members cut to fit where they meet, end caps, gussets and a cut list with lengths and end angles.
section: tasks
order: 93
keywords: weldment, structural member, frame, steel frame, tube, square tube, hss, rhs, shs, pipe, chs, wide flange, i-beam, w beam, ipe, hea, heb, channel, upn, angle, miter, mitre, butt joint, cope, end cap, gusset, joint plate, gusset plate, node plate, truss, cut list
---

A **Structural member** puts a steel section along every line of the sketches you choose. Draw the frame as lines (each line is one member), then choose the section: the members are built, their corners trimmed and extended, and a cut list says how long to cut each piece and at what angle.

## Make a frame

1. Draw the frame as lines in a sketch, for example a rectangle on the top plane. Lines marked as construction are left out.
2. With the sketch selected, choose {{ui:More}} › {{ui:Structural member}}. Every line of the sketch gets a member.
3. In the panel, pick the **Family** and **Size** of the section. The families are the AISC tables (W, S, C, L, HSS tubes, Pipe) and EN 10365 (IPE, HEA, HEB, UPN).

### A frame in 3D

Lines from several sketches make one frame: a top rectangle sketched on a plane above, and the legs sketched on planes that stand upright, meet at their ends in 3D. Under **Along the lines of** in the panel, tick each sketch whose lines the members follow. Ends that meet within a micrometer are joined.

## Set the section on its line

- **Rotate (°)** turns the section about its line. A beam stands with its depth upright (on a vertical member, its depth points toward the front).
- **On the line** chooses which point of the section sits on the line: the center, or a corner or the middle of a side of the section's outline. "Bottom middle" puts a frame on top of the sketch plane instead of through it.

## Corners and joints

| Where members meet | What happens |
|---|---|
| Two members end to end, **Corners: Mitered** | Both are cut on the plane halfway between them, like a picture frame |
| Two members end to end, **Corners: Butt** | The first member runs on to the far face of the second; the second is cut square at the first's near face |
| Two members end to end, **Corners: Coped (cut to fit)** | The first member runs on to the far face of the second; the second is cut to the first's outside shape, so on an open section such as a wide flange or channel it reaches in between the flanges |
| A member ends on the middle of another (a T) | It is cut to fit against the other member's outside |
| Three or more end at one point | The first runs on square past the others; the others are cut to fit against it |

The first member is the one whose line comes first: lines keep the order they were drawn in, sketch by sketch in the order the sketches were ticked.

## End caps and gussets

- **End caps** close every free end with a plate of the section's outline, the thickness you set, outside the end.
- **Gussets** put a triangular plate in every corner where two members meet at an angle: **Gusset size** along each member from the corner, **Gusset thickness** across, centered on the corner's plane.

## End plates

**End plates** finish a frame with real plates, drilled for bolts. Tick **End plates** and set the **Plate thickness**, then the size: an **Overhang** (how far the plate stands out beyond the section's box on every side) or a **Width and height** centered on the section.

- **Plates on** chooses the ends: the free ends, the ends you tick in the list (**Picked ends**), the ends that meet the side of another member (a T: the plate sits between the member's end and the other member's face), or all of these. Picking is by the list of member ends in the panel; picking in the 3D view is not built yet.
- **Bolt holes** make a grid of **Rows** and **Columns** of round holes of the **Hole diameter**, the outer ones **Hole centre to plate edge** from the plate's edges, through the plate. A pattern that does not fit (holes closer to the edge than half their diameter, or touching each other) is refused with a message. Holes that fall inside the section's own material are still made; the panel counts them ("4 holes are behind the section").
- The member is shortened by the plate's thickness at a plated end, so the frame's overall size stays as drawn: on a free end the plate's outside face stands on the line's end point.
- A plated end gets no end cap (the panel says so). Mitered, butt and coped corners get no plate: the panel lists the ends that were skipped and why. A T end that does not meet the other member square is skipped too.
- Thickness, overhang or width and height, hole diameter and edge distance take **parameters** like other fields. End plates are made on steel and EN sections, not on slotted aluminium profile. Not built: plates on mitered ends, matching holes in the other member, bolts, welds, a strength check.
- A file with end plates opens only in a PartCraft that knows them; files without them are unchanged.

## Joint plates

A **joint plate** is one flat plate that joins the members at a point: where three or more members end at one point, or where members land on one that runs through (a chord with its diagonals, a post on a beam). Two members that only meet at a corner are not a joint here; use **Gussets** for those. Tick **Joint plates**:

- The plate's outline follows the members. Each one is covered for the **Reach along each member** from the joint (less where the member stops sooner), with the **Margin beside each member** on both sides of its section, and the pieces are one plate. A **Corner radius** rounds its inside and outside corners; it can be at most half the width of the narrowest strip (a member's section and both margins) and half the reach (less where every member at a joint is very short), over all the plates. A large radius can round off part of the end of a very short member.
- **Plate thickness** and **Plate position**: on the middle plane of the members (the plate passes through them), or against their **+ face** or their **− face**. The + face is the one toward the positive direction of the axis the joint's plane faces most. Where members stand out by different amounts, the plate lies against the one that stands out furthest.
- **Joints** chooses **Every joint** or **Only the joints ticked**. The panel lists each joint with the numbers of its members; tick or untick a joint, and tick **own sizes** to give it its own thickness, reach and margin.
- A joint gets no plate when its members do not lie in one plane or are all in one line, or when their strips do not meet (a rotated section held well off its line can do that); the panel says why.
- Joints close together get separate plates, which can overlap; the panel says which. Shorten the reach there, or give one joint its own sizes.
- The reach, margin, thickness and corner radius take **parameters** like other fields. A joint's own sizes are typed numbers. A joint is remembered by where it is: if you move it in the sketch, its own settings start again.
- The plate is a shape in the model and a line in the cut list. It has no holes or welds, the members are not slotted or trimmed for it, and its strength is not checked.
- A file with joint plates opens only in a PartCraft that knows them; files without them are unchanged.

## The cut list

The panel lists every piece, with identical pieces grouped: the section, the length (long point to long point, as you would mark it for the saw), how each end is cut (square, an angle from square, or cut to fit), and which members they are. End caps, end plates and gussets are listed with their sizes; an end plate line also shows its hole pattern ("4 x Ø18") and the members it belongs to. A joint plate is listed with the smallest rectangle it can be cut from, its thickness and its area; identical plates, mirrored ones too, are one line. {{ui:Save the cut list (CSV)}} saves it for a spreadsheet.

A member cut to fit against a round-cornered tube reaches a little into that tube's corner radius, so its long-point length is a few millimeters more than the gap between the faces.

## Frames from slotted aluminium profile

Pick the family **Slotted aluminium** for a machine base, a printer enclosure or a workbench. Sizes are 20x20, 20x40, 30x30, 30x60, 40x40, 40x80, 45x45 and 45x90 (slot opening 5 mm for the 20 series, 8 for 30 and 40, 10 for 45). Each face has a slot (a 20x40 has two on its long faces) and each square cell a round bore. Tick **Plain outline** for a plain rounded rectangle, which builds faster on large frames.

The outline is nominal: drawn from the outside size, slot opening, bore and corner radius. A maker's exact profile differs in its slot shape and wall thickness, so use the outline for fit, lengths and counts, not for a drawing you send to a maker.

Set **Corners** to **Butt**. Where members meet, the most upright one runs through and the others are cut square at its face; press **Member n runs through** on a joint to change which one. Miters stay possible, but connectors are for square butt joints only.

**Joints.** Choose one connector for **All joints**, then change single joints in the list:

| Connector | What it adds to the list | What is cut |
|---|---|---|
| Corner bracket | 1 bracket, 4 screws and 4 slot nuts (2 of each on each leg), sized by the series | Nothing; with **Show hardware** ticked the bracket is drawn in the inside of the corner |
| End fastener | 1 screw; the butting member's centre bore is marked tapped at that end | A cross hole through the member that runs through, at the joint, for the screw |
| Hidden corner piece | 1 piece and 2 set screws | Nothing |

The tap is a note (a cosmetic thread): it is in the cut list, not cut into the solid. Drawing the hardware or not does not change the counts.

**Panels.** Under **Panels**, each bay the lines make (four members in one flat rectangle) has an **Add panel** button. A panel is a sheet of the **Thickness** you type, its edges **Slot depth** minus **Gap** into the slots, on the slot nearest the members' line. A sheet thicker than the slot opening gets a warning (a 9 mm sheet in a slot of 8), and so does a slot depth beyond the slot. The sheet is part of the frame's one solid; it is listed with its width, height and thickness.

**Ends on a face.** Pick a flat face of the part in the 3D view, choose the member's number under **Ends on a face**, and press **Bind start to picked face** or **Bind end to picked face**: the line's end moves to where it meets that face and the member is cut flush there. It follows when the face moves. **Release the ends** frees it.

**The cut list** groups the lengths by size and end work (plain, tapped at one end or both, cross-drilled with the positions from the member's start), then the panels, then the hardware by count. {{ui:Save the cut list (CSV)}} saves all of it.

Changing a sketch (a height from 500 to 600) rebuilds everything: lengths, panels and counts follow.

## Limits

- Members follow straight lines only; arcs and splines in the sketch are left out.
- The joints are cut, not welded: the frame is one solid and no beads are made along its joints. [Weld beads](topic:bodies#weld-beads-015-in-the-lab) are made between separate bodies of a part.
- The sections are drawn from the table's dimensions: W shapes with their root fillet, S and channels with parallel flanges, tubes with corner radii; holes, end preparations and weld gaps are not made for you.
- Structural members are built by the mesh kernel. With the exact kernel on (developers only), they say so and are not built.

### Put a part on a member

To bolt a bracket or a plate to a tube of the frame, place it on the member and choose {{ui:Mount on this part}}: the holes of the part are cut in the member and screws are placed, as one step. See [Mount a part on a frame member](topic:fasten-and-snap#mount-a-part-on-a-frame-member).
