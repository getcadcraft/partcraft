---
title: Frames from steel sections
summary: Put steel sections along the lines of one or more sketches to make a welded frame: mitered, butt or coped corners, members cut to fit where they meet, end caps, gussets and a cut list with lengths and end angles.
section: tasks
order: 93
keywords: weld gap, corner clearance, weldment, structural member, frame, steel frame, tube, square tube, hss, rhs, shs, pipe, chs, wide flange, i-beam, w beam, ipe, hea, heb, channel, upn, angle, miter, mitre, butt joint, cope, end cap, gusset, joint plate, gusset plate, node plate, truss, cut list, hole for a bar, profile hole, cut with a section
---

A **Structural member** puts a steel section along every line of the sketches you choose. Draw the frame as lines (each line is one member), then choose the section: the members are built, their corners trimmed and extended, and a cut list says how long to cut each piece and at what angle.

## Make a frame

1. Draw the frame as lines in a sketch, for example a rectangle on the top plane. Lines marked as construction are left out.
2. With the sketch selected, choose {{ui:More}} › {{ui:Structural member}}. Every line of the sketch gets a member.
3. In the panel, pick the **Family** and **Size** of the section. The families are the AISC tables (W, S, C, L, HSS tubes, Pipe) and EN 10365 (IPE, HEA, HEB, UPN).

### A frame in 3D

Lines from several sketches make one frame: a top rectangle sketched on a plane above, and the legs sketched on planes that stand upright, meet at their ends in 3D. Under **Along the lines of** in the panel, tick each sketch whose lines the members follow. Ends that meet within a micrometer are joined.

## A section of your own

In the lab. When the standard tables do not have your profile, draw its cross-section in a sketch of its own (or import a drawing into a sketch), one closed outline with holes if it is hollow. Select the member, open {{ui:Your own section from a sketch}}, choose the sketch, type a name and press {{ui:Make section and use it}}. The section is centered on its box, so the position on the line works as for any other. It is kept inside the part, and this browser remembers it for your other parts, under the family {{ui:Your own}}. A section of your own has no published area or mass, so {{ui:Check this frame}} leaves those members out; the cut list and the measured volume include them.

## Set the section on its line

- **Rotate (°)** turns the section about its line. A beam stands with its depth upright (on a vertical member, its depth points toward the front).
- **On the line** chooses which point of the section sits on the line: the center, or a corner or the middle of a side of the section's outline. "Bottom middle" puts a frame on top of the sketch plane instead of through it.

## A hole in the shape of a section

To let a bar, an angle or a tube pass through a body, cut its section out of that body: set **Operation** in the member's panel to **Cut (remove material)**. {{ui:Combine}} cannot do this, because it needs Exact Solids, which does not build members.

1. Make the body first: the cut works on what the steps before it built.
2. In a sketch, draw a line where the bar goes. The hole is as long as the line; for a hole right through, let the line run past the body on both sides.
3. Choose {{ui:More}} › {{ui:Structural member}}, pick the **Family** and **Size**, and set **Operation** to **Cut (remove material)**.

- The hole is the section's outside shape, so a tube leaves no core standing in it. A slotted aluminium profile leaves the material in its slots; tick **Plain outline** for a plain rectangle.
- The hole has the exact size of the section, with no clearance. For a loose fit, draw the outline larger and use it as [a section of your own](topic:structural-members#a-section-of-your-own).
- **Rotate**, **On the line** and the kinds of corner work as for members that add material. End caps, end plates, gussets, joint plates, connectors and panels are not cut, and a weld gap or corner clearance leaves nothing standing in the hole: the panel hides these settings, and they are back when you set **Operation** to **Boss (add material)**.
- A member that cuts is a hole, not a piece: it is not in the cut list and {{ui:Check this frame}} leaves it out.
- A file with such a member opens only in a PartCraft that knows it; files without one are unchanged.

## Corners and joints

| Where members meet | What happens |
|---|---|
| Two members end to end, **Corners: Mitered** | Both are cut on the plane halfway between them, like a picture frame |
| Two members end to end, **Corners: Butt** | The first member runs on to the far face of the second; the second is cut square at the first's near face |
| Two members end to end, **Corners: Coped (cut to fit)** | The first member runs on to the far face of the second; the second is cut to the first's outside shape, so on an open section such as a wide flange or channel it reaches in between the flanges |
| A member ends on the middle of another (a T) | It is cut to fit against the other member's outside |
| Three or more end at one point | The first runs on square past the others; the others are cut to fit against it |

The first member is the one whose line comes first: lines keep the order they were drawn in, sketch by sketch in the order the sketches were ticked.

## Corners one by one

In the lab. The **Corners** select above sets every corner of the frame. To give some corners their own setting, use the list below it. The frame also has a **Weld gap** and a **Coped clearance** of its own: every corner without its own setting follows them.

The list has one row for each place two members meet, with a tick box, the member numbers and the settings in force, and whether they are the frame's or the corner's own. Tick rows, or click a member near a corner in the view while the panel is open: the corner on the nearer half of that member is ticked (Ctrl or Shift and click adds another). A ring marks each ticked corner. Pointing at a member names its corner in the status line.

Above the list, set **Type** (Mitered, Butt or Coped), **Runs through** (which member runs on at a butt or coped corner; **As now** leaves it), **Weld gap** and **Coped clearance**, then press **Apply to ticked**. **Tick all**, **Tick none** and **Back to the frame's setting** do what they say.

| Setting | What it does |
|---|---|
| Mitered, weld gap | Each member is cut back half the gap, square to the miter plane |
| Butt, weld gap | The member that stops is shortened by the gap |
| Coped, clearance | The other member's outline is grown by the clearance before the coped end is cut to fit it |
| Coped, weld gap | The coped end is also moved back along its own member by the gap |

A T joint (a member ending on another's middle) can be **Butt** or **Coped** with a gap and clearance; a miter cannot be cut there. A point where three or more ends meet follows the frame's setting and is listed as not settable. Each setting stays with its two sketch lines, so moving a sketch corner keeps it. If a line is deleted, or the two no longer meet, the row reads **no longer a corner** and has a **Remove** button; a member whose line is gone is left out.

With a gap the members no longer touch, so the frame can be several loose pieces in one body; measuring and export work on them as they are. Slotted aluminium frames do not have these settings. A file that uses them opens only in a PartCraft that knows them.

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

## Drives on the frame

In the lab build. A frame of slotted profile has a block **Drives** under its panels. It holds {{ui:Add a belt drive…}}, {{ui:Add a pair of gears…}} and a list of the drives on this frame.

In the dialog choose the **Member** by its number, the **Distance from its start** (where the first wheel stands; the middle of the member to begin with) and the **Face**. The first face offered is the one that looks out of the frame. A face of the frame picked in the 3D view before you press Add chooses the member and the face for you.

- A **belt drive** takes the teeth of both pulleys (20 and 20), the belt pitch (2) and the distance between centers (100). The belt is always a whole number of teeth: the centers are set to the nearest distance such a belt allows, and the dialog shows it. It makes one step, a [toothed pulley](topic:printed-hardware#a-toothed-pulley-for-a-timing-belt) with its belt drive, with a belt 6 wide.
- A **pair of gears** takes the module (1), the teeth (20 and 40) and the face width (8). It makes one [Gear](topic:gear-and-knurl) step with **Pair** on; the centers are as far apart as the two gears need.

The second wheel stands further along the member. Each drive stands 0.5 mm off the face, so it stays a body of its own, and stays with its member when the sketch changes: the same distance from the member's start. **Edit** opens the step's own panel, where every size can be changed; **Remove** takes the step away. Each is one Undo step. A pulley or gear step that you made yourself on a face of a member is listed too. A face of a slotted member that you pick in the view now belongs to that member: a sketch, a hole or a part you put on it moves with the member.

A drive longer than what is left of the member is refused, with the longest distance between centers that fits. A face that a panel or a connector covers at that place gets a warning, and the drive is built all the same. Suppressing the frame leaves its drive steps saying that the frame is not there.

**In the cut list** and its CSV, after the rows above: each pulley with its teeth, pitch and bore, the belt with its teeth, pitch, length and width, and each gear with its module, teeth and face width. {{ui:Parts list}} on a drawing places this cut list for a frame with drives. A table already on a sheet keeps the rows it was placed with: after adding a drive, delete it and place it again.

Not built: shafts, bearings, a motor plate, a tensioning slot and chains.

## Limits

- Members follow straight lines only; arcs and splines in the sketch are left out.
- The joints are cut, not welded: the frame is one solid and no beads are made along its joints. [Weld beads](topic:bodies#weld-beads-015-in-the-lab) are made between separate bodies of a part.
- The sections are drawn from the table's dimensions: W shapes with their root fillet, S and channels with parallel flanges, tubes with corner radii; holes and end preparations are not made for you. A weld gap is left only where you ask for one (see [Corners one by one](topic:structural-members#corners-one-by-one)).
- Structural members are built by the mesh kernel. With the exact kernel on (developers only), they say so and are not built.

### Put a part on a member

To bolt a bracket or a plate to a tube of the frame, place it on the member and choose {{ui:Mount on this part}}: the holes of the part are cut in the member and screws are placed, as one step. See [Mount a part on a frame member](topic:fasten-and-snap#mount-a-part-on-a-frame-member).
