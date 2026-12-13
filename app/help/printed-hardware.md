---
title: Printed hardware: standoffs, clips, hinges, knobs, brackets, hooks, bearings, splines, clamps, handles and seating pads from typed sizes
summary: Make a standoff, a snap clip, a hinge, a knob, a bracket, a wall hook, a ball bearing, a splined shaft and hub, a cable clip, a magnet pocket, a honeycomb panel, an open box, a pipe clamp or a folding handle from sizes in millimeters, as a feature you can edit later.
section: tasks
order: 65
keywords: seating pad, flat pad, flat seat, level seat, screw seat, rubber foot seat, pipe clamp, tube clamp, rod clamp, pipe holder, folding handle, carry handle, flat handle, recessed handle, finger notch, living hinge, click-on hinge, snap-on hinge, lid hinge, hinge print check, cable clip, cable holder, USB cable, magnet pocket, magnet hole, glue well, embedded magnet, honeycomb panel, hex panel, open box, tray, ball bearing, bearing, print in place bearing, turntable, race, balls, spline, splined shaft, splined hub, teeth, wall hook, coat hook, hook, back plate, corner bracket, angle bracket, gusset, shelf bracket, slot, knob, dial, D shaft, potentiometer, set screw, standoff, spacer, hinge, snap clip, snap fit, clip, hook, cantilever, strain, pin, knuckle, print in place, enclosure, board, screw, tap drill, clearance, flange, stud, countersunk
---

**Printed hardware** makes the small parts an enclosure needs: four standoffs for a board, a hinge for the door and a clip to hold it shut. Choose it under **More** in the Features group, pick the **Kind** (Standoff, Snap clip, Hinge, Knob, Corner bracket, Wall hook, Ball bearing, Spline shaft, Cable clip, Magnet pocket, Honeycomb panel, Open box, Pipe clamp or Folding handle), type sizes in millimeters and get a solid that prints. Every length can be a parameter, and the part stays in the history to edit later.

Like a gear, it stands on a plane or a flat face you picked, at a point you type, turned by an angle. **Operation** is Add (joins what it touches), Cut (goes into the part) or New piece (added beside the part when it does not touch it). Pieces of one feature that do not touch each other (the hinge's two leaves and its pin, the clip's catch) are separate pieces in one part: the volume, the STL export and the print check all see every one.

## Worked example: a standoff, a clip with its catch, a hinge, a knob and a bracket

You can repeat this in a few minutes in the lab build. Start a new part; no sketch is needed.

### Make the standoff

1. Open **More** in the Features group and choose {{ui:Standoff}} under Printed hardware. (The **Kind** box in the properties switches the kind later.)
2. Set **Body** to Hex, **Hole** to Tap drill for the screw, **Screw size** M3, the outside size (across flats) to 8 and the **Height** to 12. The solid is 12 high and 8 across flats, with a 2.5 mm hole.
3. To see a refusal, set **Hole** to a typed diameter and type 9: a hole wider than the 8 mm body less two walls is refused in words. Put the hole back to the M3 tap drill.

### Make the snap clip and its catch

4. Choose {{ui:Snap clip}} under Printed hardware. Beam length 20, width 6, thickness 2 at the root and at the tip, hook depth 1.5. The read-out under the panel says the strain at the root is 1.125 %.
5. Tick **With catch**. A slot piece appears beside the clip. Type the allowed strain for your material to be told when the clip passes it.

### Make the hinge

6. Choose {{ui:Hinge}} under Printed hardware, with the pin set to Printed in place. Length 60, leaf width 25, leaf thickness 3, 5 knuckles, knuckle outside diameter 7, pin 3 and clearance 0.3. The hinge is drawn opened flat, in two pieces with a gap of 0.3 between them. Switch the pin to Separate pin to get three pieces. Export the STL: every piece is in the file.

### Make a knob for a D shaft

7. Choose {{ui:Knob}} under Printed hardware. Set **Grip** to Fluted with 12 flutes, the diameter to 24 and the **Height** to 15.
8. Set **Shaft hole** to D with a bore of 6, **D flat to far side** 4.5, a depth of 10 and a clearance of 0.1. The panel reads the hole as 6.2 across the round part and 4.6 from flat to far side.
9. Set **Set screw** to Tap drill, **Screw size** M3, at a height of 6: a hole goes through the wall into the shaft hole, square to the flat. Turn the **Angle** and the flat, the screw hole and the pointer (on a Pointer grip) turn together. To see a refusal, type a bore of 20 and a D flat of 15: the wall left (0.9 mm) is under the 1.2 mm least wall and it is refused in words.

### Make a corner bracket

10. Choose {{ui:Corner bracket}} under Printed hardware. Set **Leg A** 40, **Leg B** 30, **Width** 20 and **Leg thickness** 4. The panel reads the outside sizes and where the inside corner is.
11. Set 2 holes on each leg, **Clearance for the screw** M4, **Hole shape** Countersunk, **First hole from the inside corner** 10 and **Hole pitch** 0 (spread evenly). The panel lists each hole's distance from the inside corner, A1, A2 then B1, B2. The countersinks open on the inside faces, where the screw heads go.
12. Set **Gusset** to Middle. It fills the inside corner and joins both legs. To see a refusal, raise the **gusset size** to 1 so it reaches a hole: it is refused in words, naming the leg and the hole. Lower the size again.


### Make a wall hook

13. Choose {{ui:Wall hook}} under Printed hardware. The defaults are a plate 60 high, 25 wide and 4 thick, a J hook with a reach of 30, a bend of 8, a tip height of 20 and an arm that tapers from 6 to 4. The panel reads the opening (plate to tip), the overall size and where the screw holes are.
14. Set **Screw holes** to 1 or 2 and pick a screw (**Clearance for the screw** M4). The holes are countersunk on the front, where the heads go: hole 1 is above the arm and hole 2, when you ask for it, below it. Type a **Lip** of 2 and the opening is 2 mm smaller. Raise the lip until the opening is under the **least opening**: it is refused in words.
15. Switch **Hook shape** to U. The hook now closes back into the plate as a loop. Set the **tip height** to 30 so the loop reaches the screw hole: it is refused, naming hole 1, because a screwdriver straight from the front cannot reach it.

## Standoff

A round body, or a hex body with the size across flats, with a height. The hole is chosen by screw size from a small table (M2 to M8): **Tap drill** is for a self-tapping screw or a cut thread (M3: 2.5 mm), **Clearance** is for a screw that passes through (M3: 3.4 mm), or you type a diameter. Give a depth, or 0 for through. Options: a **flange** at the foot (diameter and thickness), a **stud** on top (diameter and height) and, on a round body with a flange, a **root fillet** between them. With a stud the hole opens at the foot; otherwise at the top.

A hole wider than the body less two least walls is refused in words. The volume is shown under the panel from the closed form.

**Ribs.** Set **Ribs** to 2, 3, 4 or 6 to stiffen the boss with triangular ribs standing on the face the standoff sits on, fused with it. **Rib thickness**, **Rib height** (0 means two thirds of the standoff's height) and **Rib reach** (how far past the boss, measured from its widest point) are typed; **Turn of the first rib** turns them all. The starting sizes are ours, not a recommendation: nothing is claimed about how strong a ribbed boss is. Refused in words: ribs thicker than the least wall, taller than the standoff, reaching past a flange under them, or so thick that they would touch each other round the boss. The volume under the panel is for the standoff without its ribs. Ribs have straight sides (no draft), and PartCraft does not check that they stay on the face under them or clear of holes in the part.

A standoff stands on the flat face you pick, or else on the top plane. On the standard kernel some faces cannot be found again (the floor a Shell makes inside a box, for one) and the standoff says so; put it on the top plane there and give it the floor's thickness more height.

A part's [Wall rule](topic:part-properties) can give a standoff its least wall and rib thickness.

## Snap clip

A cantilever hook lying flat: the beam tapers from the **thickness at the root** to the **thickness at the tip**; the hook stands **hook depth** above the tip. The **lead-in angle** is the ramp the mating part slides over, and the **return angle** is the catching face (90 degrees is square). An optional root block with a fillet holds the beam. With **With catch** the matching slot piece is made beside the clip, its slot wider than the hook by twice the clearance.

The panel shows the **strain at the root**: 1.5 · t · y / L², with the textbook factor for a beam that tapers, where y is the hook depth. A 20 long, 6 wide, 2 thick beam with a 1.5 hook reads 1.125 %. Type an **allowed strain** for your material to be told when it is passed; we ship no material numbers, so the box starts at 0 (not typed). This is a first estimate from the rectangular cantilever formula, not a design check: print a sample and test it.

## Two-leaf hinge

Drawn opened flat, the way it prints, with the pin along the length. Type the length, the leaf width (pin to edge), the leaf thickness, the odd number of knuckles (3 to 15), the knuckle's outside diameter, the pin diameter and the **clearance**. The clearance is both the gap between a knuckle and the pin and the gap between knuckles.

- **Printed in place**: two pieces. The pin is one piece with one leaf's knuckles and turns freely in the other's. The clearance is the gap, so it must be above zero.
- **Separate pin**: three pieces, two leaves and a pin beside them. The pin is the bore less twice the clearance.
- **Click-on** and **Living**: see below.

Optional countersunk holes (a count and a screw size) go in each leaf. Facets: round shapes are drawn with straight facets (the Curves setting), so a measured gap is the clearance within about 0.1 % for the default setting.

### Click-on lid hinge

Choose **Hinge pin: Click-on lid hinge** for a hinge with no pin to lose. It is two pieces lying **Gap** apart. One leaf carries the pin as short sections between its own knuckles; the other leaf's knuckles are open clips, opening upward, that click on from above. **Clip opening narrower than the pin** (the snap, default 15 % of the pin) is how much narrower the mouth is than the pin: 15 % of a 3 mm pin leaves a 2.55 mm mouth. Properties shows the strain an arm sees while it opens, worked out with the snap clip's formula for a beam of one thickness (arm thickness × the push-out ÷ arm length squared). Type an **Allowed strain** under it and the figure turns red when the clip passes it; we list no materials, you type the number you trust.

### Living hinge

Choose **Hinge pin: Living hinge** for two leaves joined by a thin strip, all one solid. Type the **Strip thickness**, the **Strip length across the bend**, the **Angle it must fold** and a **Strip relief**: flat (a square groove), V (45° walls) or round (a circular groove whose lowest line is the strip). The bend radius is the strip length divided by the fold angle (in radians), and the strain in the strip is the strip thickness ÷ (2 × bend radius), shown as a percent beside your typed allowed strain, red when over. A round relief thickens toward the leaves, so its figure is for the thinnest line. **Print with the strip flat on the plate**, so the layers run along the bend, not across it. A living hinge has no pin, clearance, knuckle or screw hole numbers.

### Check a hinge before printing

**Check for printing** under a hinge's numbers lists what will not print or will not move, or says nothing was found. Its inputs are the **Nozzle line width** (0.4), the **Layer height** (0.1) and the **Overhang angle** (45°), kept with the feature. The least gap is the part's Print clearance when you set one, else twice the layer. The lines:

- the clearance is under the least gap (the pieces may fuse);
- the pin, the strip or a click-on arm is thinner than two lines;
- printed in place, the gap between neighbouring knuckles is under one layer;
- a bore's ceiling is steeper than the overhang angle over more than 12 lines (about 4.8 mm at 0.4); a shorter span the printer bridges. This line is not made for the click-on clip, whose mouth opens the ceiling.

Click a line and a red dot lights the place in the view; it goes at the next change of the numbers. The check reads your numbers, not a printer test: make a short test hinge first.

## Knob

A knob for a potentiometer or a machine screw. Choose **Knob** as the Kind, pick the **Grip**, type the grip's size and the shaft hole, and get one solid that stands on the plane with its underside down.

- **Grip.** Round; Fluted (a count of 6 to 60 scallops, each with a depth); Lobed (3 to 8 lobes, the depth is peak to valley); or Pointer (round, with a raised line from the center to the rim). Only the chosen grip's fields are shown. The **top edge** can be left alone, chamfered or rounded by one size, and an optional **skirt** (a wider foot, with its own height) can be added.
- **Shaft hole**, cut from the underside: Round (the diameter), D (one flat) or Hexagon (the size across flats), to a depth, with a **clearance** added on each side. The shaft hole is a blind hole: a bore deeper than the height less the least wall is refused.
- **Measuring a D shaft.** Close a caliper across the flat and the far round side of the shaft and type that number as **D flat to far side**. It must be under the shaft diameter and at least half of it. The clearance widens the round part and the far side; the flat stays where you typed it, so the flat still drives the knob. With a bore of 6, flat 4.5 and clearance 0.1 the hole is 6.2 across the round part and 4.6 from flat to far side, to within the facet error of the round side.
- **Which way things face.** In the feature's own frame the D flat and the set screw face +x and the pointer points along -x, away from the flat. Turn rotates all of them together, and the preview shows it.
- **Set screw.** None, Tap drill for a screw size from the table (the same table as the standoff), or a typed diameter, at a height above the underside. It is drilled straight through the wall into the shaft hole; on a D hole that is square to the flat. A hole above the end of the shaft hole, or one that would break out of the underside, is refused.
- **Read-out.** The least wall between the shaft hole and the grip (at the flute bottoms or lobe valleys for those grips) and the hole size are shown. A wall under the **least wall** you typed is refused in words. A skirt that is not wider than the grip is refused.

**Clearance advice.** Start near 0.1 mm per side for a snug fit and make a short test knob first, and raise it if your printer swells holes shut. The right clearance depends on your printer and material; we do not ship values. We state no strength, load or torque figure for a knob or its set screw.

Knobs are built by the standard kernel under Exact Solids too (the part is shown as a fallback). Not built: a threaded insert pocket, a knurled grip (use [Gears](topic:gear-and-knurl) knurling on a round knob), text or a dial scale on the top, and a knob that follows a curved panel.

## Corner bracket

A bracket that joins two boards or carries a shelf: two legs at an angle, screw holes in each, and an optional gusset. Choose **Corner bracket** as the Kind and type the sizes in millimeters. It is one solid and you can edit every number later.

- **Legs.** **Leg A** and **Leg B** are outside lengths, measured from the outer corner. **Width** and **Leg thickness** are the same for both. The **angle between the legs** is 90 by default and can be 45 to 135. An **inside corner round** of 0 leaves the corner sharp; a round is refused when it is larger than the shorter leg allows (at 90 degrees, the shorter leg less the thickness).
- **Which way it lies.** The bracket is built as one flat L outline pushed to its width, so it lies on its side on the plane: leg A runs along +x with its outside face on y = 0 of the feature, and the width stands up. That is how you print it, so the layers run along the width and the L shape is not split across layers. The holes then run through the thickness, flat in the print.
- **Holes.** Up to 6 per leg, in 1 or 2 rows across the width. Choose **Clearance for the screw** (a size from the screw table, the same one as the standoff: ISO 273 medium clearance) or a **typed diameter**. **Hole shape** is Plain, Countersunk or Slot. A countersink is a 90 degree cone with a head twice the screw's nominal size (twice the typed diameter for a typed hole) and it opens on the inside faces, where the screw heads go. A slot is as long as the **slot travel** you type plus the hole diameter, measured end to end. **First hole from the inside corner** is the distance from where the inside faces meet to the first center, along the leg. **Hole pitch** is the distance between centers; at 0 the holes are spread evenly so that the last hole's edge is one hole diameter from the end of the leg.
- **Gusset.** None, one in the middle of the width, or one at each edge. It is a triangle that fills the inside corner, as thick as you type, reaching the **gusset size** (0.2 to 1) of the shorter leg from the inside corner along each leg. It is joined to both legs, so the bracket stays one piece. A gusset that covers a hole is refused, naming the leg and the hole number; nothing is moved for you.
- **Read-out.** The outside sizes, where the inside corner is, each hole's distance from the inside corner along its leg (A1, A2 ... then B1, B2 ...) and the volume as a closed form (not shown when a round and a gusset are used together).
- **Refused in words.** A hole wider than the width less two least walls (per row), holes that run off the leg or into the corner or its round, holes that overlap, a countersink in a leg that is too thin, a gusset thicker than the width allows, and a gusset over a hole.

We state no strength, load or torque figure for a bracket. How much it carries depends on your printer, material and print direction: print a sample and test it. The countersink table is the hinge's: a 90 degree cone with a head of twice the nominal size; we ship no other table of numbers.

Brackets are built by the standard kernel under Exact Solids too (the part is shown as a fallback). Not built: a bracket with feet or ribs, a T or Z shape, holes with a counterbore, and a bracket that follows a curved face.

## Wall hook

A hook for a coat, a cable or a tool: a back plate with screw holes and a J or U hook. Choose **Wall hook** as the Kind and type the sizes in millimeters. It is one solid and you can edit every number later.

- **Plate.** **Plate height**, **width** and **plate thickness**, with a **corner round** (0 leaves the corners square) on the four corners seen from the front. The plate's back face, the one against the wall, is on x = 0 of the feature. **Arm height** is where the arm's underside is above the plate's lower end.
- **Hook.** **Reach** is the distance from the wall to the inside of the tip. **Bend** is the inside radius. **Tip height** is how high the tip stands above the arm's top face. **Arm thickness** is the thickness at the plate and **tip thickness** the thickness at the tip; it tapers evenly in between, along the curve. J ends in a round tip. An optional **lip** is a small bump on the tip's inside face that holds a loop in; its underside is at 45 degrees. U runs on round the far side and back into the plate, one closed loop: its tip thickness is at the far side, and the tip height is the loop's inside height.
- **Holes.** 1 above the arm, or 2 with one below it. Choose a screw size (the screw table the standoff uses, ISO 273 medium clearance) or a typed diameter. They are always countersunk on the front face with a 90 degree cone and a head twice the screw's nominal size (twice the typed diameter for a typed hole): the hinge's countersink; we ship no other table. A hole sits a head radius plus the least wall from its end of the plate, in the middle of the width.
- **Which way it lies.** The hook is one flat side outline (plate, arm, bend, tip) pushed to the width, so it lies on its side on the plane: the plate runs along +y with its back on x = 0, the hook leaves toward +x and the width stands up. That is how you print it. The layers then run along the arm and round the bend, and nothing hangs in the air, so it prints with no supports. The print check sees one piece and no overhang that needs support.
- **Read-out.** The opening (the plate's front face to the tip's inside, less the lip), the overall size and the volume (a closed form), and each hole's height above the plate's lower end.
- **Refused in words.** A bend radius under half the thickest part of the hook; a reach too short for the plate and the bend; a tip too low for the bend; a lip or tip that leaves the opening under the least opening you typed (it starts at 5 mm); a lip longer than the tip's straight part; a screw head wider than the width allows; a plate too short for the arm root and its hole; a hole 2 that does not fit under the arm; a hole that a screwdriver cannot reach straight from the front because the tip, or the loop of a U, stands in front of its head (the hole is named); and a U loop too tall for the plate.

We state no strength, load or torque figure for a hook. How much it holds depends on your printer, material and print direction, and on the wall and the screws: print a sample and test it.

A wall hook is built by the standard kernel under Exact Solids too (the part is shown as a fallback). Not built: a hook on a curved wall, double or triple hooks, a hanging-hole key slot instead of screws, a hook with a thread or a rotating arm, and a plate with a pattern.

## Ball bearing printed in one piece

An inner ring, an outer ring and the balls between them, printed together in one go. Choose {{ui:Ball bearing}} under Printed hardware and type the **bore**, the **outside diameter** and the **width**. For a small turntable try bore 8, outside 40, width 12: the defaults give 7 balls of 9.6 mm with 0.3 mm to the race.

- **Balls.** **Balls** 0 puts in as many as fit; type a number to set it. **Ball diameter** 0 takes 0.6 of the space between bore and outside radius. The balls sit evenly on the pitch circle, halfway between the bore and the outside, at half the width.
- **Clearance, ball to race.** The groove in each ring is round, with a radius of half the ball plus the clearance. The two rings stand apart and never touch: as close as leaves the **least wall** between the groove and each face.
- **Race.** **Closed** holds the balls and both rings together. **Open at the top** cuts both grooves straight up from the ball centres, so the grooves have no overhang; then nothing holds the balls or the inner ring from above, the bearing comes apart when lifted, and it takes a side load only. A ball wider than the width less two walls needs the open race.
- **Edge chamfer** takes the sharp edges off the bore and the outside; 0 leaves them.

Printing: the bearing stands on a face, as drawn. The balls print over open space, so the print check reports their undersides as overhang (and, with the closed race, the upper part of the grooves). After printing, turn the inner ring to break the balls free. Use it for light loads and low speeds only. The clearance that turns freely without rattling depends on your printer and material: print a sample first. A bearing that touches another solid joins it and cannot turn, so keep it clear.

## Splined shaft and hub

A shaft with straight-sided teeth and the hub it pushes into, for a knob, a crank or a drive that must not slip round. Choose {{ui:Spline shaft}} under Printed hardware and type the **shaft root diameter**, the number of **teeth** (4 to 40), the **tooth height** and the **shaft length**. **Tooth width** 0 is half the pitch at the root.

- **Pieces.** Shaft, Hub, or **Both, side by side** with the **gap** you type between them.
- **Clearance per side.** The hub's hole is the shaft's outline grown by this on every side: at the root, at the tip and on the flanks. With 0.2 and a 10 mm root, 1.5 high teeth, the hole is 10.4 mm at the root and 13.4 mm at the tip for a 10 and 13 mm shaft.
- **Hub.** **Hub outside diameter** and **length**. The wall outside the hole must be at least the **least hub wall**.
- **Entry chamfer.** A 45 degree lead on the top end of the shaft and on the mouth of the hole, so the two find each other.
- **A splined hole in your own part.** Set **Pieces** to Hub and **Operation** to Cut, on a face of the part: the hole goes in to the **hub length**.

The shaft and hub print standing on end. A good fit depends on your printer: print a short pair first. We state no torque figure.

A saved part with a ball bearing or a spline needs this version of PartCraft or a newer one: an older one says the file is newer and does not open it.

The sizes of a bearing and a spline are the ones you type. There is no table of standard bearings or splines. Both are built by the standard kernel under Exact Solids too (the part is shown as a fallback).

## Cable clip

A clip that holds one cable or several side by side. Choose {{ui:Cable clip}} under Printed hardware and type the **cable diameter** (5 to start), the number of **cables side by side** (1 to 6) and the **ring wall**. Each cable gets a C-shaped ring on one base, open upward.

- **Mouth** is the share of the cable's diameter the ring is open at the top, 0.3 to 0.95. At 0.7 a 5 mm cable passes a 3.5 mm mouth and snaps in. The panel reads the mouth's width and the clip's overall length and height.
- **Base.** **Screw tab** adds a tab at one end with a **screw hole** (3.4 mm, clearance for M3, to start). **Flat** leaves a plain base for glue or tape.
- **Width along the cable**, **gap between rings** and **base thickness** are typed. The inside of a ring is the cable diameter you type, so type a little over it for a loose fit.

How firmly the cable snaps in is not worked out and no strain is shown for it: print one and try it.

## Magnet pocket

A seat for a round magnet, for a door or a lid. Click a flat face, choose {{ui:Magnet pocket}} and type the **magnet diameter** and **height** (6 and 3 to start). It is always a Cut.

- **Clearance on the diameter** (0.1) widens the pocket. The pocket is as deep as the magnet is high.
- **Glue well.** A narrower, shallow hole under the magnet takes the spare glue so the magnet sits flat: **glue well diameter** (0 = 60 % of the magnet) and **depth** (0.6). A depth of 0 leaves it out.
- **Cover.** 0 leaves the pocket open at the face. Above 0 the pocket starts that far under the face, closed inside the part, for a magnet dropped in while the print is paused.
- **Wall left.** The panel says how much material is left under the pocket and beside it, against the **least wall to keep** (1.2): enough (green), thin (amber) or breaks through (red). A ring on the face shows the same color while the pocket is selected, and a thin or broken wall also marks the feature in the history. A 6 x 3 magnet in a 5 mm plate leaves 1.4 mm: the pocket and its well are 3.6 deep.

The wall is measured straight out from the pocket's side and straight down from its floor, in the part as it is at that step of the history. A feature added later can still thin the wall. Magnets that are not round are not built.

## Seating pad

A flat place on a curved or sloped wall, made in one step: for a screw head, a rubber foot, a label or a part that must sit level. Click the wall of the part (any face, flat or curved), then choose {{ui:Seating pad}}. The point you clicked is kept, and on every rebuild the wall is found again by a line through it, so the pad follows the wall when you change its size.

- **Body.** Round (**diameter**, 12 to start) or rectangle (**length** by **width**).
- **Facing.** *Square to the wall at the point* turns the pad to the wall's slope there. *Along a plane's normal* and *Along an axis* keep it level to a base plane or a world axis, for a wall that is not square to it.
- **Add** raises a pad: the flat top is **height** (3) above the picked point, the **draft** (0) tapers the sides, and the **foot radius** (0 = none; round pads) rounds the pad where it meets the wall. The pad runs 0.4 mm into the wall below its lowest point under the footprint, so the part stays one solid.
- **Hole.** None, or a typed diameter, through the pad or to a **hole depth**. The hole goes through the pad only: the wall under it is not cut.
- **Cut** sinks a flat seat **seat depth** (1) below the picked point instead, with straight sides.

On a curved wall the wall falls away from the flat top toward the edge of the pad, so the pad is thicker there: a 12 mm pad on an 80 mm cylinder is 0.45 mm longer at its edge than in the middle. The foot radius is measured where the pad meets the wall at the highest point of its outer ring, so it is exact only there. A pad on a thin wall can reach through to the inside: the panel then warns by how much.

**Refused in words:** a point with no wall under it any more, a footprint that is partly off the wall (over an edge, say), a flat top at or below the highest wall point under the pad, a foot taller than the pad, a facing almost along the wall, a draft over 30 degrees, a hole too wide for the pad. A saved part with a seating pad needs a newer version to open.

Not tested: walls curved in two directions tighter than the pad, and a pad across the edge between two faces.

## Honeycomb panel

A light, stiff plate for the back or side of an enclosure. Choose {{ui:Honeycomb panel}} and type **length**, **width** and **thickness** (120, 80 and 6 to start), the **cell across flats** (8), the **wall between cells** (1.2) and the **solid rim** (3). Only whole cells are cut, inside the rim, with the pattern centered. **Cell turn** is 0 or 30 degrees. A **skin** above 0 leaves a solid sheet of that thickness on the side that sits on the plane, closing the cells there.

The panel reads the number of cells and how much of a solid panel's material it uses. One panel holds at most 5,000 cells. To cut cells into a part you already have, use [Cell grid](topic:cell-grid).

## Open box

A tray or a sleeve: walls and, if you want it, a bottom. Choose {{ui:Open box}} and type the outside **length**, **width** and **height** (80, 60 and 40 to start), the **wall** (2), the **outside corner radius** and the **bottom thickness** (0 = no bottom). The inside corner radius is the outside radius less the wall, never below 0.

Changing the length, width or height never changes the wall or the radius. A radius over half the shorter side is limited to it, and the panel says so. For a box with a lid use [Box and lid](topic:box-and-lid).

A Honeycomb panel and an Open box start as **New piece**; Add, Cut and any plane or flat face work as for the other kinds. A saved part with a cable clip, magnet pocket, honeycomb panel or open box needs this version of PartCraft or a newer one: an older one says the file is newer and does not open it. A printed sample of these four has not been tested, and they are built by the standard kernel under Exact Solids too (the part is shown as a fallback).

## Pipe clamp

A ring that holds a pipe or rod, sized from the pipe. Choose {{ui:Pipe clamp}} and type the **pipe diameter** (22 to start), the **play** on the diameter (0.3), the **wall** (3), the **width** along the pipe (15), the **gap** (2) and the **screw**, M3 to M8 (M4). The ring's inside is the pipe plus the play.

- **One piece** is a ring with a slit and one pair of ears; the screw closes the slit, and the **gap** is the width of the slit.
- **Two halves** have an ear at each end of each half. They lie side by side, the **gap** apart, as they print, and two screws join them. One ear of each half holds a nut.
- One ear has a clearance hole for the screw; the other has a hex pocket for the nut, as wide across the flats as the nut in the table plus the **clearance** (0.2). The panel names the screw and nut that fit, for example "M4 × 16 and an M4 nut": the length is the two ears plus the gap, rounded up to a usual length.
- Tick **Flat foot with two holes** for a plate with two countersunk holes behind the ring (opposite the ears; with two halves, on the back of the first half). Choose its own screw.

Print it standing on its end. A wall under 1.2 mm, ears too narrow to hold the nut, a foot the width cannot hold, and a gap of 0 are refused in words.

## Folding handle

A carry handle that lies flat and prints in place. Choose {{ui:Folding handle}} and type the **width** between the two eyes (80), the **bow length** from the pivot to the far end (60), the **bar thickness** (8, also the eye's diameter), the **pin** diameter (3) and the **clearance** (0.3). The bow turns on two pins printed inside its eyes; a stop on each eye meets the rear bar when you lift the bow upright. It is built folded flat, the way it prints.

- **On the face** (Add) puts the stand on the face and the bow just above it. Place it on a face large enough for it: a handle longer or wider than the part there is refused.
- **Recessed** cuts a pocket the size of the folded handle plus the clearance into the part, stands the handle on the pocket's floor, and the folded bow lies flush with the face. The stops stand a little above it. A **finger notch** radius cuts a half-round scoop beside the bow's end so a fingertip can lift it (0 = none). Recessed needs a part to cut into; as **New piece** it only builds the handle.
- The panel reads the folded size, the upright height and the eye wall.

Check the pins turn on a short test print first. A clearance under 0.1 mm (the pins would fuse to the eyes), a pin under 1.5 mm, an eye too thin round the pin, a bow shorter than two bar thicknesses, and a Cut handle are refused in words. A saved part with a clamp or a handle needs a newer version to open.

## Clearance advice

Start at 0.3 mm for a hinge printed in place on a typical printer, and make a short test hinge first. Too small and the pieces fuse; too large and the hinge is loose. The bore of an in-place hinge needs support or a printer that bridges well. The clearance you need depends on your printer and material; we do not ship values.

## Refused in words

A hole too wide for the body, a hole deeper than the standoff, a stud or flange that does not fit, a root fillet with no flange or on a hex body, a tip thicker than the root, a hook longer than the beam, a clearance of 0 for a hinge printed in place, a knuckle wall thinner than the least wall, an even knuckle count, and countersunk holes that the leaf is too thin or narrow for. For a knob: a wall under the least wall, a shaft hole deeper than the knob allows, a D flat that is not under the hole size or is under half of it, a set screw above the shaft hole, flutes too deep for their count, and a skirt that is not wider than the grip. For a bracket: a hole too wide for the width, holes off the leg or overlapping, a round too large, a gusset over a hole. For a ball bearing: a ring wall under the least wall, a ball too wide for the width, rings too far apart to hold the ball, fewer than 3 balls or balls that would touch, and a chamfer too big. For a spline: teeth that run into each other, a chamfer taller than a tooth, a thin hub, and Cut with anything but Hub. For a wall hook: a bend that is too tight, a lip or tip that closes the opening, a hole behind the tip or loop or behind the arm, a plate too short. For a cable clip: a screw hole too wide for the clip's width. For a magnet pocket: a glue well that is not narrower than the pocket. For a honeycomb panel: a skin as thick as the panel, no whole cell inside the rim, and more than 5,000 cells. For an open box: a wall too thick for the box and a bottom as thick as the box is high. For a seating pad: see that section.

## Not built yet

Roller and thrust bearings, a bearing cage, involute splines to a standard, sizes by a standard designation, threads in the standoff (use [Thread](topic:threads)), a printed sample to test the fit, strain limits by material for a hinge, a click-on hinge placed on a box and lid in one step, ball and ring snaps, clips on a curved wall or added to an existing wall, magnets that are not round, a seating pad facing a reference plane or axis of your own (only the base planes and the world axes), named faces on the hardware, and the Exact Solids setting (the part is built by the standard kernel as a whole and shown as a fallback).

See also [Box and lid](topic:box-and-lid), [Gears](topic:gear-and-knurl) and [Printing in 3D](topic:print-3d).

Before a long print, a snap clip's hook (and a standoff or hinge) can be tried on a small plate first: see **Try the fit first** in [3D printing](topic:print-3d).
