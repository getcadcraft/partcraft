---
title: Printed hardware: standoffs, clips, hinges, knobs, brackets, hooks, wall mounts, board pegs, perforated boards and more from typed sizes
summary: Make a keyhole slot, a French cleat, an adhesive strip seat, zip-tie slots and anchors, a slot back and wall pegs, a standoff, a snap clip, a hinge, a knob, a bracket, a wall hook, a ball bearing, a pulley, a splined shaft and hub, a cable clip, a cable channel, a cable chain, a round or six-sided magnet pocket, an NFC tag pocket, a honeycomb panel, an open box, a pipe clamp, a folding handle, a perforated wall board, a printed spring or an adapter between two shapes from sizes in millimeters, as a feature you can edit later.
section: tasks
order: 65
keywords: adapter, round to rectangle, hose adapter, duct adapter, reducer, transition piece, collar, curved tooth pulley, plain bearing, V ridge bearing, board openings, diamond openings, octagon openings, random cells, plastic saved, curved timing belt, 2 mm curved tooth, 3 mm curved tooth, perforated board, slotted board, slot board, tongues, label holder, grip notch, cup holder, peg board, wall board, tool wall, screw spacing, boss, stand-off, split for the bed, keep placing, several in one go, several magnets, two pipes, double pipe clamp, stand-off plate, pipe spacer plate, slotted bore, bending fingers, grooved clamp, pulley, idler, timing belt, toothed pulley, belt pitch, synchronous belt, belt length, idler wheel, rope pulley, rope wheel, sheave, V groove, groove angle, bearing seat, thrust collar, thrust ring, belt guide, printed spring, flat spring, spiral spring, clock spring, serpentine spring, zig-zag spring, leaf spring, centering spring, stiffness, NFC tag, NFC sticker, tag pocket, pause the print, cable channel, cable duct, cable raceway, snap-on lid, cable chain, drag chain, moving cable, keyhole, keyhole slot, slot back, wall peg, screw-on peg, hanging pegs, 25 mm grid, hang on a screw, wall mount, French cleat, cleat, bevel, adhesive strip, mounting strip, zip tie, cable tie, zip-tie slot, tie anchor, tie bridge, board pegs, pegboard, perforated board, peg, lock tongue, locking peg, board joiner, joiner, join two boards, edge clip, wire grid, grid wall, fan mount, fan holes, fan grille, finger guard, cooling fan, fan blank, monitor plate, monitor arm, 75 mm, 100 mm, seating pad, flat pad, flat seat, level seat, screw seat, rubber foot seat, rubber feet, bumper, bumper size, printed pad, TPU foot, pipe clamp, wall strap, band with tabs, P clip, pipe strap, saddle clamp, tube clamp, rod clamp, pipe holder, folding handle, carry handle, flat handle, recessed handle, finger notch, living hinge, click-on hinge, snap-on hinge, lid hinge, hinge print check, cable clip, cable holder, USB cable, magnet pocket, magnet hole, hexagon magnet pocket, six-sided pocket, glue well, embedded magnet, honeycomb panel, hex panel, open box, tray, insert tray, box insert, drawer insert, ball bearing, bearing, print in place bearing, turntable, race, balls, spline, splined shaft, splined hub, teeth, wall hook, coat hook, hook, back plate, corner bracket, angle bracket, gusset, shelf bracket, slot, knob, dial, D shaft, potentiometer, set screw, standoff, spacer, hinge, snap clip, snap fit, clip, hook, cantilever, strain, pin, knuckle, print in place, enclosure, board, screw, tap drill, clearance, flange, stud, countersunk, screw boss, boss, ribs, stiffening ribs, rib draft, wall rule
---

**Printed hardware** makes the small parts an enclosure needs: four standoffs for a board, a hinge for the door and a clip to hold it shut. Choose it under **More** in the Features group, pick the **Kind** (Standoff, Snap clip, Hinge, Knob, Corner bracket, Wall hook, Ball bearing, Plain bearing, Pulley, Spline shaft, Cable clip, Magnet pocket, Honeycomb panel, Open box, [Insert tray](topic:printed-hardware#insert-tray), Pipe clamp, Folding handle, Perforated board, Fan mount, Fan blank, Monitor plate, [Adapter](topic:printed-hardware#adapter), [Printed spring](topic:printed-hardware#printed-spring), or one of the [wall mounts and zip-tie slots](topic:printed-hardware#wall-mounts-and-zip-tie-slots)), type sizes in millimeters and get a solid that prints. Every length can be a parameter, and the part stays in the history to edit later.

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

## Several in one go

Tick {{ui:Keep placing}} to put one piece after another without choosing the tool again, for example eight magnet pockets in a lid. The tick is at the top of the printed hardware in the **More** menu, and in the properties of a piece you already placed (ticking it there starts with that piece's sizes).

1. Tick {{ui:Keep placing}}, then choose a piece, for example {{ui:Magnet pocket}}.
2. Click a flat face where the first one goes (a seating pad also takes a curved face). Each click makes one feature, with its own step in the history.
3. The line under the view counts: "3 placed. Click the next spot, or Done."
4. Change a size in the properties at any time. It applies to the next piece; those already placed keep theirs.
5. Choose {{ui:Done}}, or press {{key:Enter}} or {{key:Esc}} (not while you are typing in a box). What was placed stays. Choosing another tool or selecting something in the history also ends it.

{{ui:Undo}} takes away the last piece and the tool stays on. A piece that cannot be built (for example a glue well wider than the magnet) is not placed: the reason is shown and you can click again. A piece that is built with a warning (for example one that breaks through an edge) is placed, and the warning is shown; use {{ui:Undo}} if you do not want it. With the tick cleared the tool makes one piece and ends. PartCraft remembers the tick, separately for printed hardware and for {{ui:Hole}}.

## Standoff

A round body, or a hex body with the size across flats, with a height. The hole is chosen by screw size from a small table (M2 to M8): **Tap drill** is for a self-tapping screw or a cut thread (M3: 2.5 mm), **Clearance** is for a screw that passes through (M3: 3.4 mm), or you type a diameter. Give a depth, or 0 for through. Options: a **flange** at the foot (diameter and thickness), a **stud** on top (diameter and height) and, on a round body with a flange, a **root fillet** between them. With a stud the hole opens at the foot; otherwise at the top.

A hole wider than the body less two least walls is refused in words. The volume is shown under the panel from the closed form.

**Ribs.** Set **Ribs** to 2, 3, 4 or 6 to stiffen the boss with triangular ribs standing on the face the standoff sits on, fused with it. **Rib thickness**, **Rib height** (0 means two thirds of the standoff's height) and **Rib reach** (how far past the boss, measured from its widest point) are typed; **Turn of the first rib** turns them all. The starting sizes are ours, not a recommendation: nothing is claimed about how strong a ribbed boss is. Refused in words: ribs thicker than the least wall, taller than the standoff, reaching past a flange under them, or so thick that they would touch each other round the boss. The volume under the panel is for the standoff without its ribs.

**Rib draft.** When the part's [Wall rule](topic:part-properties) has a draft angle, a standoff that follows the rule leans both sides of each rib in by that angle, so a rib is thinner at its top than at its foot: foot less twice the rib height times the tangent of the angle. The panel says the angle and both thicknesses. With no draft angle in the rule the sides are straight. A draft that would close a rib before its top is refused.

**The face under the ribs.** With no flange, each rib is checked against the flat face the standoff stands on: a rib that reaches past the face's edge, or crosses a hole in the face, is refused in words that name the rib and the longest reach that fits there (ribs are numbered round the boss from the first one). Where no flat face of the part lies in the standoff's plane under the boss (a plane off the part, or inside it), there is nothing to read and nothing is refused. On a flange the flange carries the ribs and the face is not read.

**Try it.** In a new part, with nothing selected, type **Draft angle** 1 and **Wall thickness** 2.5 under [Wall rule](topic:part-properties#wall-rule). Add a standoff from **More**: it starts with a least wall of 2.5 and **Follow the wall rule** ticked. Make the body round, size 10, with no hole, then set **Ribs** 4, **Rib thickness** 1.2 and **Rib height** 8. With the standoff 12 high and a reach of 4, opposite rib tips are 18 mm apart, and the panel reads 1.2 mm thick at the foot and about 0.92 mm at the top. Type a rib thickness of 5 to see the refusal, then {{ui:Undo}}.

Not built: ribs shaped to a curved floor, and draft on the sides of the boss itself (only the ribs lean).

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

A wall hook is built by the standard kernel under Exact Solids too (the part is shown as a fallback). Not built: a hook on a curved wall, double or triple hooks, a keyhole in the hook's own plate (cut one as a separate [keyhole slot](topic:printed-hardware#keyhole-slot) feature), a hook with a thread or a rotating arm, and a plate with a pattern.

## Ball bearing printed in one piece

An inner ring, an outer ring and the balls between them, printed together in one go. Choose {{ui:Ball bearing}} under Printed hardware and type the **bore**, the **outside diameter** and the **width**. For a small turntable try bore 8, outside 40, width 12: the defaults give 7 balls of 9.6 mm with 0.3 mm to the race.

- **Balls.** **Balls** 0 puts in as many as fit; type a number to set it. **Ball diameter** 0 takes 0.6 of the space between bore and outside radius. The balls sit evenly on the pitch circle, halfway between the bore and the outside, at half the width.
- **Clearance, ball to race.** The groove in each ring is round, with a radius of half the ball plus the clearance. The two rings stand apart and never touch: as close as leaves the **least wall** between the groove and each face.
- **Race.** **Closed** holds the balls and both rings together. **Open at the top** cuts both grooves straight up from the ball centres, so the grooves have no overhang; then nothing holds the balls or the inner ring from above, the bearing comes apart when lifted, and it takes a side load only. A ball wider than the width less two walls needs the open race.
- **Edge chamfer** takes the sharp edges off the bore and the outside; 0 leaves them.

Printing: the bearing stands on a face, as drawn. The balls print over open space, so the print check reports their undersides as overhang (and, with the closed race, the upper part of the grooves). After printing, turn the inner ring to break the balls free. Use it for light loads and low speeds only. The clearance that turns freely without rattling depends on your printer and material: print a sample first. A bearing that touches another solid joins it and cannot turn, so keep it clear.

## Plain bearing printed in one piece

This is in the lab build. Two rings printed together in one go, with no balls: the inner ring has a V ridge round its middle and the outer ring has a V groove that the ridge runs in. Choose {{ui:Plain bearing}} under Printed hardware.

- **Size.** The list has 8 × 22 × 7, 10 × 26 × 8, 12 × 28 × 8, 15 × 32 × 9 and 20 × 42 × 12 (bore × outside diameter × width, in millimeters) and **Own sizes**. Choosing a size fills the three numbers; typing a number that is not one of the listed sizes shows Own sizes. The sizes are our own list of common outlines, not a standard.
- **Gap.** The least distance between the two rings, measured square to each face: radially on the straight faces and square to the 45° flanks of the V, not radially there. (A radial 0.3 mm would leave only about 0.21 mm square to a flank.) At least 0.1. The rings are drawn with flat sides, so between their corners the gap is very slightly less.
- **Ridge depth.** How far the V stands off the inner ring. Its flanks are at 45°, so the ridge is twice as high as it is deep, and nothing overhangs more than 45° with the bearing lying flat.
- **Least wall** and **Edge chamfer.** The wall is the least ring wall allowed; the chamfer takes the sharp edges off the bore and the outside.

**Refused in words:** a gap under 0.1, an outside diameter too small for two walls and the gap, a ridge no deeper than the gap (the inner ring would fall out), a ridge deeper than 0.4 of the width or than the outer wall less 0.8 mm, and a chamfer too large for the rings.

The bearing lies flat on the face it is placed on, and the print check finds two shells that do not touch. A first layer that spreads can join them: turn the inner ring to free it. **Nothing is claimed about load or wear**, and it has not been tried on a printer: the gap that turns freely depends on your printer and material, so print a sample first. A part with a plain bearing needs this version of PartCraft or a newer one.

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

A seat for a round (disc) magnet, for a door or a lid, with a round or a six-sided pocket. Click a flat face, choose {{ui:Magnet pocket}} and type the **magnet diameter** and **height** (6 and 3 to start). It is always a Cut.

- **Clearance on the diameter** (0.1) widens the pocket. The pocket is as deep as the magnet is high.
- **Pocket shape.** **Round** (to start) or **Hexagon**. A hexagon measures the magnet diameter plus the clearance **across its flats**, so the magnet sits on the six flats and the six corners stay free for glue. Pick it when you glue the magnet in and want room for the glue. The corners reach 1.155 times farther than the flats (a 6.1 pocket is 7.04 across the corners). **Turn the hexagon** (degrees, 0 to start) turns it; at 0 two flats run along the face's first direction, and the feature's own angle adds to it. The wall check, the ring on the face and **Four corners** use the corners, so a corner near an edge is warned about or refused even when the flats are well clear. With **Cover** above 0 the closed cavity is six-sided. The glue well stays round and must be narrower than the width across the flats.
- **Four corners** puts a pocket in all four corners of a rectangular face at once: tick it and type the two edge distances, measured to the pocket's center (5 and 5 to start). **Center across** and **Center along** then only say which face. The wall read-out reports the thinnest of the four. The refusals are the same as for [a hole in four corners](topic:holes#four-corners).
- **Glue well.** A narrower, shallow hole under the magnet takes the spare glue so the magnet sits flat: **glue well diameter** (0 = 60 % of the magnet) and **depth** (0.6). A depth of 0 leaves it out.
- **Cover.** 0 leaves the pocket open at the face. Above 0 the pocket starts that far under the face, closed inside the part, for a magnet dropped in while the print is paused.
- **Wall left.** The panel says how much material is left under the pocket and beside it, against the **least wall to keep** (1.2): enough (green), thin (amber) or breaks through (red). A ring on the face shows the same color while the pocket is selected, and a thin or broken wall also marks the feature in the history. A 6 x 3 magnet in a 5 mm plate leaves 1.4 mm: the pocket and its well are 3.6 deep.

For a magnet or a nut pushed in from the side, make it as a body of its own and use [Slide-in pocket](topic:bodies#slide-in-pocket).

The wall is measured straight out from the pocket's side and straight down from its floor, in the part as it is at that step of the history. A feature added later can still thin the wall. Both pocket shapes are for disc magnets. For a bar or cube magnet, use [Slide-in pocket](topic:bodies#slide-in-pocket).

## NFC tag pocket

A covered pocket for an NFC tag that you drop in while the print is paused. Click a flat face, open **More** in the Features group and choose {{ui:NFC tag pocket}}. It is always a Cut. It is in the lab build.

1. Click the flat face the tag sits under. The click places the pocket; **At u** and **At v** move it.
2. Pick the **tag size**, then set the **layer height** you will print with and the number of cover layers.
3. Read the pause height and layer in the panel, and any warning.
4. To print with the pause, open the [3D Print](topic:print-3d) add-on and, under **Vase mode, pauses and stronger regions**, press {{ui:Add pause}} beside the pocket's height. With another slicer, add a pause at that height or layer there.

- **Tag size.** Round stickers of 25, 30 or 35 mm and a square one of 25 mm (1 mm thick at most), coin tags of 25 and 30 mm (2 mm), or **Custom** with your own shape, diameter or side and thickness. Typing a size makes it Custom.
- **Clearance on the width** (0.4) and **room above the tag** (0.2) widen and deepen the pocket.
- **Cover.** A whole number of layers (3) of the **layer height** you print with (0.2): the pocket starts that far under the face.
- **Where to pause.** The panel gives the height and layer at which the pocket is finished and not yet covered, measured from the lowest point of the part with the pocket's face up. A 40 x 40 x 6 block with 3 layers of 0.2 pauses at 5.4 mm, layer 27. The same line is in the Print check, and the 3D Print stage offers the top of the closed pocket as a pause.
- **Closed pocket.** The panel warns when the pocket breaks out of the part, or the wall beside or under it is below the **least wall to keep**.
- **Metal.** A warning appears when metal is closer than the set distance (10 mm) to the pocket: a magnet pocket, a heat-set insert hole, a feature or imported solid whose name says metal (steel, aluminium, brass and so on), or a metal part material. Patterns and mirrors of these count too. Reference bodies and other parts of an assembly are not looked at.

Set the layer height to the one you slice with, or the pause height falls on a different layer. **Check the tag with a phone** through a test print before printing many: how well it reads depends on the tag, the phone, the filament and the cover. A pocket goes into a flat face; curved faces are not supported.

The pause is not added for you: you press {{ui:Add pause}} yourself. Pauses in 3D Print go into the G-code that CadCraft basic makes and last while the page is open, and not every printer stops on the pause line. A saved part with a tag pocket needs this version of PartCraft or a newer one: an older one says the file is newer and does not open it.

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

### Rubber feet by size

Pick **Rubber foot (bumper) size** to make the seat for a stick-on rubber foot without working out the sizes. The list has round feet from 6.4 × 2 to 22 × 10 mm and square ones from 10 × 3 to 20.5 × 7.5 mm (diameter or side × height). These are usual nominal sizes: measure the feet you have.

The size turns the pad into a sunk (**Cut**) seat, so the operation, shape and size fields are hidden. The seat is 0.2 mm wider than the foot on every side, and its depth is the foot's height less **Foot stands proud** (1 mm to start). A 12.7 × 3.5 mm foot standing 1 mm proud gets a seat 13.1 mm wide and 2.5 mm deep. The panel reads these figures. The depth is measured below the picked point, so on a curved wall the foot's edge stands a little differently from its middle. Choose **None** to type the sizes again: the seat stays as it was.

A seat that would leave less than 0.4 mm of wall under it is refused, with the wall's thickness. **Foot stands proud** can be driven by an equation, as **Round up to** and the roof angle of a [hole](topic:holes) can.

**Printed pad** also makes the foot itself, as a second body: the nominal size, lying flat beside the part (5 mm to the +X side) at the same bed level. STL and 3MF have both bodies. To print the foot in a soft material (TPU, for example), export it alone under **Bodies**, or split the objects in your slicer and give the foot the soft filament. A feature you add later that reaches the spot beside the part can touch or cut the foot: check the view.

## Honeycomb panel

A light, stiff plate for the back or side of an enclosure. Choose {{ui:Honeycomb panel}} and type **length**, **width** and **thickness** (120, 80 and 6 to start), the **cell across flats** (8), the **wall between cells** (1.2) and the **solid rim** (3). Only whole cells are cut, inside the rim, with the pattern centered. **Cell turn** is 0 or 30 degrees. A **skin** above 0 leaves a solid sheet of that thickness on the side that sits on the plane, closing the cells there.

The panel reads the number of cells and how much of a solid panel's material it uses. One panel holds at most 5,000 cells. To cut cells into a part you already have, use [Cell grid](topic:cell-grid).

## Open box

A tray or a sleeve: walls and, if you want it, a bottom. Choose {{ui:Open box}} and type the outside **length**, **width** and **height** (80, 60 and 40 to start), the **wall** (2), the **outside corner radius** and the **bottom thickness** (0 = no bottom). The inside corner radius is the outside radius less the wall, never below 0.

Changing the length, width or height never changes the wall or the radius. A radius over half the shorter side is limited to it, and the panel says so. For a box with a lid use [Box and lid](topic:box-and-lid).

Its flat outside walls can be picked, so another feature (such as [Board pegs](topic:printed-hardware#board-pegs)) can stand on one. **Front** is the side toward smaller width, **Back** the other; **Left** and **Right** are the ends of the length.

**Outline.** **Rectangle**, or **Round** for a cup: type its outside **diameter** (70 to start). A round wall is curved, so to hang a cup give it a **flat back width** (50 to start, 0 for a plain round cup): a flat at the back, wide enough for the tongues, joined to the circle. The inside stays round.

**Label holder.** A shallow frame on the chosen wall for a paper label: two side rails and a bottom lip, open at the top so the label slides in. Type the label's **width**, **height** and **thickness** (50 by 20 by 0.3 to start). The frame's own sizes are ours: 1.6 mm sides, lips that overlap the label by 1.5 mm, 0.4 mm side play. It is centered up the wall, below a grip notch on the same wall. On a cup it goes on the flat back only.

**Grip notch.** A cut in the top of the chosen wall, with round bottom corners: type its **width** and **depth** (30 by 12 to start).

Refused in words: a notch wider than the wall's flat part (on a cup, wider than the inside) or deeper than the inside, a label holder wider or higher than the wall has room for, and a flat back wider than the cup.

A Honeycomb panel and an Open box start as **New piece**; Add, Cut and any plane or flat face work as for the other kinds. A saved part with a cable clip, magnet pocket, honeycomb panel or open box needs this version of PartCraft or a newer one: an older one says the file is newer and does not open it. The same goes for a slotted board, tongues for slots, a cup, a label holder and a grip notch. A printed sample of these four has not been tested, and they are built by the standard kernel under Exact Solids too (the part is shown as a fallback).

## Drawer box

A box open at the front with a drawer that runs on rails: two printed pieces. Choose {{ui:Drawer box}} and type the outside **width** (80 to start), **depth** front to back (90) and **height** (45), the **side and back wall** (2), **floor** (2), **top** (2), the **corner radius** of the corners that run front to back (3, 0 = square) and the **clearance on each sliding face** (0.2). The drawer is a tray with square corners that fills the inside less the clearance; its own **wall** and **floor** are 4 mm to start, because the grooves are cut into them. The panel reads the drawer's outside and inside sizes.

**Show.** **Both, ready to print** lays the box on its back with the opening up and the drawer beside it on its floor, a gap apart. **Box only** and **Drawer only** lay one piece that way. **In place** puts the drawer in the box, to look at; it is not for printing.

**Rails.** **Under the drawer**: two rails on the floor of the box. **On the side walls**: one rail on each wall, halfway up the drawer. The rails are part of the box, and the drawer has the matching grooves. Type the **rail width**, 2 to 10 mm. A rail is a V: it stands half as high as it is wide, so both flanks lean at 45 degrees. The drawer floor (rails under) or wall (rails on the sides) must be thick enough for the groove and 0.8 mm behind it; if not, the panel says how thick it has to be.

**Stop.** A small four-sided point near the front of each rail, and two notches in each groove. The drawer clicks shut, and clicks again when pulled out as far as the second notch; pull a little harder to take it out. Untick **Stop** for a drawer that slides freely.

**Front.** The front plate is one with the drawer. **Flat**; **Bevelled** (its front edges are cut back at 45 degrees by the **bevel**, 1.5); or **Framed** (a field sunk by the **field depth**, 1, inside a border of the **frame width**, 6; the field's top wall leans 45 degrees). **Front over the sides and top** (2) is how far the plate covers the edges of the box, which hides the gaps there; 0 makes a front that fits inside the opening. The lower edge of the front is always level with the underside of the drawer, so that the drawer prints standing on its floor: the gap under it is the clearance.

**Pull.**

- **None**.
- **Knob**: a round knob (12 across) that points up and out at 45 degrees, so it prints without support.
- **Grip bar**: a bar on two posts, typed **length** (40) and **finger room** (12). Its underside rises 45 degrees from the front; the bar begins as a short bridge between the posts, so it is at most 70 mm long.
- **Bow**: a fixed arch with the same two numbers and the same 45 degree underside.
- **Finger cup**: a half-round hollow (30 wide, 4 deep) cut into the front, with a 45 degree roof. The front must be at least the cup's depth plus 1.2 mm thick (plus the field depth when framed): on the starting 3 mm front it is refused until the front is thicker.
- **Finger notch**: a notch with round corners in the top edge of the front (25 wide, 10 deep).

**Pull up from the middle** moves a knob, bar, bow or cup up or down; one that would run off the front is refused.

**Printing.** Print the box standing on its back with the opening up: the rails run straight up. Print the drawer standing on its floor. In those positions rails, grooves, stop, fronts and pulls need no supports; the grip bar's bridge is the one span. No fit is promised until it is printed: print once, then change the clearance if the drawer is tight or loose. No printed sample has been tried.

Every face is a flat or a cylinder, so a STEP export keeps them exact. A saved part with a drawer box needs this version of PartCraft or a newer one. It is built by the standard kernel under Exact Solids too.

## Insert tray

A loose tray that drops into a box: an [open box](topic:printed-hardware#open-box), the box of a [Box and lid](topic:box-and-lid), the drawer of a [drawer box](topic:printed-hardware#drawer-box), or any body you have hollowed that has a flat rim. Choose {{ui:Insert tray}} under {{ui:More}} in the Features group.

**What it is for.** With a flat face selected, the tray is made for the hollow inside that rim; a face made by an open box, box with a lid or drawer box step chooses that step. With no face selected it is made for the box step you have selected, else the last box step. {{ui:For}} changes it; {{ui:Click a rim face}} picks a rim in the view. Where one rim goes round several hollows, the one you click gets the tray.

**What you type.** {{ui:Clearance per side}} (0.2), {{ui:Floor plate}} (0.8), {{ui:Wall thickness}} (1.2), {{ui:Wall height}} (counted from the underside of the tray; 0 means up to the rim, or to just under the plug of a box's lid), {{ui:Compartments along}} and {{ui:across}} with their {{ui:Divider thickness}}, and {{ui:Finger notches}} (none, or two opposite, with their width). The corners follow the box. Every number can be a parameter and reads in the part's unit. Change the box, its wall or the shell's thickness and the tray refits.

**Under a rim you clicked**, the tray is as large as what stays free all the way from the rim to the floor, so it passes a narrowing and drops in. A body narrower at the rim than lower down gets a tray sized by the rim.

**Rests at** (0 = on the floor) puts the tray on a ledge that height above the floor, where the hollow has one; it is then sized by the wider part above the ledge. Without a ledge the number is refused: to use the height above, stack trays on each other instead. The plain boxes have no ledge.

**Printing and saving.** The tray lies beside the box, floor down, so both print without turning. {{ui:Save the tray alone (STL)}} or {{ui:(3MF)}} writes only the tray; exporting the part writes box and tray side by side. {{ui:Show in place}} stands the tray inside the box, raised 0.05 mm so the two stay separate, to look at the fit in a section view (needs a clearance above 0). Untick it before printing.

**Refused in words:** no room left after the clearance and walls, a wall height above the rim or into the lid's plug, a rim face that is not flat, a body that is not hollow under the rim, an island or post inside the hollow, a floor under the tray that is not flat within 0.2 mm, dividers or screw posts inside a box, and a finger notch wider than its wall. No fit is promised until it is printed: print once and change the clearance if it is too tight or too loose.

Insert tray is in the lab build. A saved part with one does not open in earlier versions of PartCraft.

**Try it: a parts tray for an open box**

1. On a new part add an {{ui:Open box}}: length 100, width 60, height 40, wall 2.
2. With no face selected, open {{ui:More}} and choose {{ui:Insert tray}}. A tray 95.6 × 55.6 and 38 high appears beside the box.
3. Set {{ui:Compartments along}} to 3, {{ui:across}} to 2 and {{ui:Finger notches}} to two opposite. The panel reads 6 compartments, each 30.27 × 26.
4. Select the box, make its length 120 and select the tray again: it has followed, and is now 115.6 long.
5. To see a refusal, type 50 in {{ui:Wall height}}: the tray would stick out above the rim, and at most 38 can be made. Set it back to 0.
6. Choose {{ui:Save the tray alone (STL)}} to print the tray by itself.

## Adapter

A hollow piece from one outline to another, open right through, for joining a round hose to a flat slot, two tubes of different sizes, and the like. It is in the lab build. Open **More** in the Features group and choose {{ui:Adapter}} under Printed hardware, or switch the **Kind** of a Printed hardware feature to Adapter. It starts as a **New piece**. **End A** stands on the chosen plane and **end B** is above it.

**Shapes.** Each end is a **circle**, a **rectangle**, a **rounded rectangle** (type the **corner radius**) or a **polygon** (type the **sides**, 3 to 64; its diameter is across the corners and one flat side faces -Y). It starts with a 40 mm circle on A and a 60 × 30 mm rectangle on B. A circle is made of as many flats as the part's facet setting, with its corners on the diameter you type.

**Sizes.** **Typed sizes are** says whether your sizes are the **inside** of the piece (the opening) or the **outside**. The other skin is worked out from the **wall** (2).

**Lengths.** Each end has a straight **collar** (10, 0 = none). Between the collars is the transition; type its **height** (50). **B offset X** and **Y** move end B sideways and **B turn** turns its outline.

**The wall.** A leaning skin is made thicker sideways, so that the wall is nowhere thinner than typed; where it meets a collar the thicker part reaches one wall's length into the collar. Collars otherwise keep exactly the typed wall. The panel reads the opening of each end, the thinnest wall as measured on the finished surfaces, the volume and the steepest lean from upright. A lean over 45 degrees may need support when the piece is printed standing on end A.

**Refused in words:** a wall that would lean more than 70 degrees from upright (a large offset, or ends very different for the height), a wall more than half of the smallest size, no height with different shapes, a polygon under 3 sides, a corner radius that does not fit.

**STEP.** Flat ends and ledges are exact faces. Two circles on one axis export as true cylinders and cones; two unturned rectangles, or two unturned polygons with the same number of sides, export as flat faces. Collar sides that are flat export as flat faces; every other part of the skin exports as flat facets. PartCraft opens a faceted solid of more than 500 faces as separate faces, not as one solid: lower the part's facet setting before exporting if you need it back as one solid.

Set **Operation** to **Add** to join the adapter to the part, then cut it with other features as usual. A saved part with an adapter needs this version of PartCraft or a newer one. It is built by the standard kernel under Exact Solids too. No printed sample has been tried, and no standard hose or duct sizes are built in: type your own.

**Try it: a round to rectangle adapter, then a reducer**

1. On a new part open **More** and choose {{ui:Adapter}}. You get a 40 mm round end, a 60 × 30 mm rectangle end, a height of 50, a wall of 2 and two collars of 10. The panel reads a thinnest wall of 2 mm, a volume of about 31,333 mm³ and a steepest lean of 15.2° (with the Curves setting of a new part).
2. Type 15 in **B offset X** and 30 in **B turn**. The rectangle moves aside and turns, the piece stays one hollow body, and the steepest lean reads about 29.7°.
3. Set both back to 0. Set **End B** to **Circle**, then type 32 for the **A diameter** and 50 for the **B diameter**: a cone with a collar at each end, about 19,132 mm³.
4. To see a refusal, type 500 in **B offset X**: the wall would lean 84° from upright, and at most 70° can be made. Set it back to 0.

## Pipe clamp

A ring that holds a pipe or rod, sized from the pipe. Choose {{ui:Pipe clamp}} and type the **pipe diameter** (22 to start), the **play** on the diameter (0.3), the **wall** (3), the **width** along the pipe (15), the **gap** (2) and the **screw**, M3 to M8 (M4). The ring's inside is the pipe plus the play.

- **One piece** is a ring with a slit and one pair of ears; the screw closes the slit, and the **gap** is the width of the slit.
- **Two halves** have an ear at each end of each half. They lie side by side, the **gap** apart, as they print, and two screws join them. One ear of each half holds a nut.
- One ear has a clearance hole for the screw; the other has a hex pocket for the nut, as wide across the flats as the nut in the table plus the **clearance** (0.2). The panel names the screw and nut that fit, for example "M4 × 16 and an M4 nut": the length is the two ears plus the gap, rounded up to a usual length.
- Tick **Flat foot with two holes** for a plate with two countersunk holes behind the ring (opposite the ears; with two halves, on the back of the first half). Choose its own screw.
- **Second pipe diameter** (0 = one pipe) puts a second ring beside the first, with the same play, wall, gap and screw. Both pipes touch the plane of the back, so they sit on one foot. In **one piece** the two rings stand along the foot, each with its own slit and ears; the screw heads face outward and the nuts go in between the rings; without a foot a back strip as thick as the wall joins them. In **two halves** the pipes lie side by side and the ears between them are one, clamping both; the nuts go in the half with the foot side, and on a foot the pipes must be large enough that the ears stay below it.
- **Screws per ear** (1 to 3) sets screws side by side along the pipe, each with its hole and nut pocket. The **width** must hold them: the nut's width times the number, plus the wall at both ends and between them (for two M4 screws and a 3 mm wall, at least 23.4 mm). A narrower clamp is refused with the width needed.

The second pipe and more screws per ear are in the lab build, and no sample of them has been printed: try one before you rely on it. Both pipes run the same way; crossing pipes are not built. A part using either does not open in earlier versions of PartCraft.

**Try it.** Add a Pipe clamp, type a **pipe diameter** of 20 and a **second pipe diameter** of 12, then set **Screws per ear** to 2: the width of 15 is refused, with 23.4 as the least. Type a width of 25 and it builds, with bores of 20.3 and 12.3.

Print it standing on its end. A wall under 1.2 mm, ears too narrow to hold the nut, a foot the width cannot hold, and a gap of 0 are refused in words.

### Slotted bore

This is in the lab build. It is under **Features**, **More**, {{ui:Pipe clamp}}. Tick **Slotted bore** (ring style, one piece or two halves) to cut grooves along the pipe direction into the bore. The thin fingers left between the grooves bend a little, so the clamp grips a pipe that is not quite its nominal size.

- **Slot width** (0.6 to 5 mm, 1.2 to start) and **Slot spacing round the bore** (4 mm to start). The number of places is the whole number that fits the circle at about that spacing; the panel shows the number of grooves cut and their true spacing.
- **Slot depth** (2 mm to start, measured from the bore). At least 1.2 mm of ring stays behind the grooves, so the depth can be at most the **wall** less 1.2: with a wall of 3 the box starts at 1.8, and a depth of 2 needs a wall of 3.2 or more.
- No groove comes within one slot width of the slit, of the split between two halves, or of the place where an ear joins the ring, so there are fewer grooves than places.
- Fingers narrower than 0.8 mm, and grooves too deep for the wall, are refused in words. With two pipes both bores are slotted.

Use a tough material for the fingers, and print the clamp with the pipe axis upright. No slotted clamp has been printed yet: try one before you rely on it.

**Try it.** Add a Pipe clamp, type a **wall** of 3.2 and tick **Slotted bore**: with the 22 mm pipe you get 14 grooves, about 3.89 mm apart. Then type a **slot spacing** of 1.5: it is refused, with fingers 0.291 mm wide.

### Wall strap

Set **Style** to **Wall strap** for a strap that fixes a pipe to a wall with screws. It is one piece: a U band over the pipe and two flat ears that lie on the wall. It prints on its side.

- Type the **pipe diameter**, the **play**, the strap **width** along the pipe, the **thickness** (at least 1.2 mm) and the **ear length** (12 mm to start).
- **Hole** is either the clearance hole for a screw (M3 to M8) or a diameter you type.
- Tick **Counterbore the screw heads** for stepped holes. A diameter of 0 is worked out from the screw (twice its size plus 0.4 mm, or twice a typed hole), and a depth of 0 is half the thickness. At least 0.6 mm stays under the head.
- Ears or a width too small for the hole, a counterbore no wider than the hole or too deep, and a strap under 1.2 mm are refused in words.

**Try it.** Add a Pipe clamp, choose **Wall strap** and type a **pipe diameter** of 25: the inside is 25.3 mm across. Tick the counterbore to get stepped holes. The strap has not been tried on a printer or a wall. It is in the lab build, and a part with a wall strap, a stand-off plate or a slotted bore does not open in earlier versions of PartCraft.

### Band with tabs

This is in the lab build. Set **Style** to **Band with tabs** for a thin band that wraps the pipe and is open on one side. A flat tab runs out from each side of the opening, the two parallel, and one screw through both pulls them together.

- Type the **pipe diameter** and the **play** (the inside is the two added), the **band thickness** (0.8 mm at least), the **width** along the pipe, the **tab length** (measured from the outside of the band, 12 mm to start) and the **gap between the tabs** before the screw closes them (0 up to the pipe's radius). At a gap of 0 the two faces touch and print as one.
- **Hole** is the clearance hole for a screw (M3 to M8) or a diameter you type, halfway along the tabs. **Screws per ear** (1 to 3) sets them side by side along the pipe.
- The tabs join the band with an inside round as large as the band is thick.
- The tabs must be at least the hole plus 4 mm long, so the screw head clears the band; shorter tabs are refused with the least length. A width too small for the screws is refused the same way.
- This style takes one pipe and one piece: no second pipe, two halves, screw foot, stand-off plate, slotted bore or counterbore.
- Print it standing, with the pipe's axis upright. It needs no support.

**Try it.** Add a Pipe clamp, choose **Band with tabs** with a **pipe diameter** of 20, **play** 0.4, **band thickness** 2, **width** 12, **tab length** 14, **gap** 1.5 and M4: the inside measures 20.4 mm and the outside 24.4 mm. No printed band has been tried on a pipe. A part with this style does not open in earlier versions of PartCraft.

### Stand-off plate

This is in the lab build. Under **Features**, **More**, {{ui:Pipe clamp}} with **Style** set to **Wall strap**, tick **Stand-off plate** to keep the pipe off the wall. A flat plate goes between the wall and the strap, as long as the strap from ear end to ear end and as wide as the strap, **Stand-off plate thickness** thick (1 to 200 mm, 10 to start), with plain holes in line with the screw holes of the ears. The strap moves out by the thickness; the point you placed the clamp on stays on the wall. Use screws longer by the thickness.

The plate is a body of its own, listed under Bodies, and touches the ears. Added onto an existing body, plate and strap join it. An STL or 3MF export holds the two touching, as they mount: split them into separate objects in your slicer and lay each flat before printing, and check that the split worked.

The wall strap also takes a **Second pipe diameter** (the two bores share a middle ear with its own screw holes, and one plate spans both) and **Screws per ear** (1 to 3, side by side along the pipe; the width must hold them).

Unticking either box gives the plain clamp again. Neither the plate nor a slotted bore has been tried on a printer.

**Try it.** Add a Pipe clamp, choose **Wall strap** with a **pipe diameter** of 22 and tick **Stand-off plate**, leaving the thickness at 10. Bodies lists two: the strap, and a plate 50.3 mm long and 15 mm wide with two 4.5 mm holes under the ear holes. The panel tells you to use screws 10 mm longer.

## Folding handle

A carry handle that lies flat and prints in place. Choose {{ui:Folding handle}} and type the **width** between the two eyes (80), the **bow length** from the pivot to the far end (60), the **bar thickness** (8, also the eye's diameter), the **pin** diameter (3) and the **clearance** (0.3). The bow turns on two pins printed inside its eyes; a stop on each eye meets the rear bar when you lift the bow upright. It is built folded flat, the way it prints.

- **On the face** (Add) puts the stand on the face and the bow just above it. Place it on a face large enough for it: a handle longer or wider than the part there is refused.
- **Recessed** cuts a pocket the size of the folded handle plus the clearance into the part, stands the handle on the pocket's floor, and the folded bow lies flush with the face. The stops stand a little above it. A **finger notch** radius cuts a half-round scoop beside the bow's end so a fingertip can lift it (0 = none). Recessed needs a part to cut into; as **New piece** it only builds the handle.
- The panel reads the folded size, the upright height and the eye wall.

Check the pins turn on a short test print first. A clearance under 0.1 mm (the pins would fuse to the eyes), a pin under 1.5 mm, an eye too thin round the pin, a bow shorter than two bar thicknesses, and a Cut handle are refused in words. A saved part with a clamp or a handle needs a newer version to open.

## Fan mount

The holes and the air opening for a square cooling fan, cut into a face. Click the wall, choose {{ui:Fan mount}}, then pick the **Fan frame size**. The mount lands where you clicked; **At U** and **At V** move it and the angle turns it. Sizes used, in millimeters:

| Frame | Screw spacing | Screw hole | Opening |
|---|---|---|---|
| 40 | 32 | 3.4 | 37 |
| 50 | 40 | 4.3 | 47 |
| 60 | 50 | 4.3 | 57 |
| 70 | 60 | 4.3 | 67 |
| 80 | 71.5 | 4.3 | 76 |
| 92 | 82.5 | 4.3 | 87 |
| 120 | 105 | 4.3 | 115 |
| 140 | 124.5 | 4.3 | 134 |

The spacing is the distance between hole centers along a side of the square. These are the usual sizes; check them against your fan. A typed **screw spacing**, **screw hole diameter** or **opening diameter** above 0 replaces the table's value.

- **Air opening.** *Round* is one open circle. *Rings* are open rings with a bar between each, held by a cross. *Bars* are straight slats. *Hexagon cells* use the [Cell grid](topic:cell-grid) pattern, cut off at the opening's edge. Type the **bar width** (1.6), the **open gap** (5) for rings and bars, or the **cell across flats** (8) for hexagons.
- **Finger guard bars** (0 to 6) are extra bars across the middle of the opening.
- **Cut depth.** 0 cuts through the wall under the face and no further, so the far wall of a box is left alone. The panel says how deep it cut. Type a depth where the wall is not the same thickness under the fan.
- **Least wall** (1.2) is the least material between a screw hole and the opening.

**Refused in words:** a face too small for the screw holes and the opening at the point you chose, an opening that reaches the screw holes, screw holes that leave the frame, and a grille that would leave nothing open.

## Fan blank

The space a fan takes, to check it against the rest of an assembly: a square block of the frame size with rounded corners, the four screw holes, and a ring-shaped recess round a hub disc on the far face. Choose {{ui:Fan blank}}, pick the frame size and type the **fan depth** (25 to start; 10, 15, 20 and 25 are common). The screw spacing and hole sizes are those of the table above. It is a New piece; move it with **At U** and **At V**.

## Monitor plate

A flat plate that bolts to a monitor arm: **length**, **width** (120 by 120), **thickness** (5), **corner radius** (5), **screw hole diameter** (4.5) and the **hole square**: 75 mm, 100 mm, or both (eight holes). Choose {{ui:Monitor plate}}. A plate too small for the chosen square with the least wall round each hole, corners rounded so far that a hole comes too close to the edge, and Cut are refused in words. The strength of the plate and the weight it can carry are not worked out.

A saved part with a fan mount, fan blank or monitor plate needs a newer version to open. Airflow through a grille is not worked out, and a printed sample has not been tested.

## Printed spring

Flat springs that lie on the print bed, so every layer runs along the strip. Choose **Printed spring** under **More** in the Features group (or switch the **Kind** of a Printed hardware feature) and pick the **Spring type**. It starts as a **New piece**; **Add** joins it to what it touches. It cannot be a cut. All sizes are millimeters and the starting sizes are our own.

- **Spiral**: a hub with a hole, a strip wound **Turns** times with a **Gap between turns**, and an outer mount with a screw hole. Starting sizes: 4 turns, strip 1.2 wide, 3 thick, gap 1.5, hub 12 with a 5 hole.
- **Serpentine**: a zig-zag between two end blocks. **Bends** is the number of U-turns, **Run spacing** the distance from one run to the next, **Width across** the overall width. Starting sizes: 4 bends, runs 4 apart, 20 across.
- **Leaf**: a curved strip with a round eye and a mounting hole at each end. **Length between holes** is measured straight, **Camber** is the rise of the curve. Starting sizes: 60 long, camber 8.
- **Centering**: S-shaped **Arms** between a hub and an outer ring; the **Arm curve** is how far each arm swings to the side. Starting sizes: 3 arms, **Ring diameter** 60, **Ring thickness** 3 (the width of the ring seen from above), hub 12.

**Limits.** A spiral takes 1 to 40 turns, a serpentine 1 to 60 bends and a centering spring 2 to 12 arms. **Mounting hole** (3.4 to start) and **Hub hole** (5) can be 0 for none. **Thickness (height)** (3 to start) is how tall the spring is printed. A part with a printed spring needs this version of PartCraft or a newer one: an older one says the file is newer and does not open it. In the lab; very soft materials have not been tried.

**Worked example.** Add a Printed spring and leave it as a spiral: a flat spiral with its hub and mount appears on the top plane. Type 6 in **Turns** and the body grows. Type 0.5 in **Strip width** and the panel warns that the strip is under two nozzle lines.

**Rough stiffness.** The panel gives the stiffness worked out from beam formulas along the middle of the strip, with the modulus of the part's material: N·mm for each degree of turn for a spiral (hub turned, mount held), N for each mm for the others. For a serpentine the end blocks are pulled or pushed and stay square; a leaf is pushed at its middle with one end free to slide; a centering spring's hub is pushed sideways while the ring is held. With no material on the part, PLA is assumed and the panel says so. **It is an estimate**: printed layers, infill, temperature and creep change it, and it has not been compared with printed springs.

**Warnings.** A strip narrower than two **Nozzle line width** (0.4 to start, so 0.8) and a free gap under **Warn below gap** (0.4 to start) are said in words; the spring is still built. Sizes that would cross or merge (turns with no gap, runs closer than the strip is wide, arms that run into each other, arms bent too sharply, a camber over half the length, a hole too wide for its end) are refused in words.

## Wall mounts and zip-tie slots

Seven more kinds, in the lab build, hang a printed part on a wall or tie things to it. Choose one under **More** in the Features group, or switch the **Kind** of a Printed hardware feature. Each starts from sizes of our own, not from a standard: type the sizes of your screw, strip and tie. **How much a mount or a tie holds is not worked out, and nothing is claimed about it.** They go on flat faces and planes; curved faces are not supported.

To cut into a part, pick the face first, then choose the kind: it lands at the point you picked. **Center across** and **Center along** move it and **Turn** turns it.

### Worked example: a 4 mm wall plate

1. On the front plane draw a rectangle 60 by 40 and extrude it 4 mm.
2. Pick the plate's face, then choose {{ui:Keyhole slot}}. With screw M4 you get a round entry 8.4 mm across, a slot 4.4 mm wide running 10 mm up from it, and behind a face 1 mm thick a pocket 8.4 mm wide and 2.4 mm deep for the head. The panel reads the wall the part has there and what is left behind the pocket (0.6 mm). Cut the part with a section view to see the pocket behind the slot.
3. Change the plate to 2 mm: the keyhole is refused in words, saying how thick the wall is and how deep the cut goes.
4. Choose {{ui:Adhesive strip seat}} and type the length, width and depth of your strip: a flat recess of that size.

### Keyhole slot

Always a Cut. The **screw** sets the head (twice the screw's diameter), the slot (the screw plus the clearance) and the head pocket's depth (0.6 of the screw's diameter); type your own entry diameter, slot width or pocket depth, or leave 0 to follow the screw. The **slot length** runs from the middle of the entry to the end of the slot and must take the head past the entry. The **least wall left** is kept behind the pocket. Put it on the face that goes against the wall, with the slot running up from the entry (set **Turn** for that).

### Slot back and wall peg

A pair that hangs a part on pegs: a **grid of slots** cut into the back of the part and **pegs** screwed to the wall on the same spacing. The sizes are our own, not a standard, and no load is claimed.

1. Draw a rectangle 100 by 80 on the front plane, extrude it 6 mm, pick its face, then choose {{ui:Slot back}}. Type **3** columns and **2** rows: six slots, 25 mm apart, each with a round entry below and a narrower slot above it. **Columns** and **rows** go from 1 to 12 and **spacing** holds both ways. The grid is centered on the picked point and the slots run up (set **Turn** for another way).
2. Choose {{ui:Wall peg}}, type **3** under **Pegs** and tick **Stand the pegs on one bar**: one print that holds a row at the spacing. Without the tick each peg has its own round base. With nothing picked it is a **new body**; it prints standing on its base. To join pegs to a part, pick its face and use **Add**.
3. Screw the pegs to the wall through the countersunk hole down the middle (choose the screw), then hang the part over the heads and let it slide down.

**Both cards show the pair's numbers under the same labels, and they must be the same on both:** peg head diameter, peg neck diameter, face thickness over the head (**lip**), pocket depth, clearance and spacing. The entry is the head plus the clearance and the slot is the neck plus the clearance. The neck is as long as the face over the head plus the clearance, and the head is as high as the pocket depth less the clearance.

A slot back is always a Cut. It is refused in words, and nothing is cut, when a slot leaves the face, when the wall left behind the pocket would be under **least wall left** (with the starting sizes the part needs to be at least 5.4 mm thick), or when the slots would run into each other. A wall peg is refused when the neck is too thin round the screw hole, the head is too small or too low for the screw, or pegs would run into each other.

Not tested: how a printed pair fits, and Exact Solids (the standard kernel builds these).

### French cleat

Two strips whose slopes match: the **wall strip** with countersunk screw holes and the **part strip**. **Bevel angle** is measured from the mounting face, from 30 to 60 degrees; **height** is the long face, **thick** the strip's thickness. Both strips lie on their mounting faces, as they print. With **Both strips** they are two separate pieces beside each other on a plane. To put the part strip on the back of a part, pick that face and choose {{ui:French cleat}}: you get the **Part strip** alone, joined to the part (set **Turn** so the slope is at the bottom). Make the **Wall strip** as its own feature on the Top plane, with the same sizes. Screw the wall strip up with its slope on top, leaning away from the wall; the part strip drops behind it. Both strips cannot stand on a face, because the wall strip would be joined to the part.

### Adhesive strip seat

Always a Cut: a flat recess of the typed **length**, **width** and **depth**, with at least the least wall left under it.

### Zip-tie slots and anchor

Type the **tie width**, **tie thickness** and **clearance**. The tie runs across the face in the direction set by **Turn**.

- {{ui:Zip-tie slots}}, made as **Two slots through the wall**: a Cut of two slots, their centers **spacing** apart, through the first wall under the face. The tie goes in one and out the other.
- {{ui:Zip-tie slots}}, made as **Bridge on the face**: an arch standing on the face for the tie to pass under.
- {{ui:Zip-tie anchor}}: a block with a tunnel through it, its floor, sides and roof each the least wall thick. Pick the floor of a box and add it there.

Slots that would run off the face (a tie wider than the wall allows), slots too close together and a wall left too thin are refused in words. A tie head's room, and what is beside the piece (a box wall next to an anchor), are not checked.

### Perforated board

{{ui:Perforated board}} makes the board itself: a plate with a grid of round holes, with screw holes to fix it to a wall and, if the printer is too small, cut into pieces. Choose it under **More** in the Features group. It is a part of its own (**New piece** only). The starting sizes (board 200 by 150 and 5 thick, holes 6.35 on a 25.4 spacing) match the starting sizes of [Board pegs](topic:printed-hardware#board-pegs). They are our own, not a standard: **measure what you want to hang** and type its sizes.

**The holes.** Type **Width**, **Height**, **Board thickness**, **Hole diameter**, **Spacing** (hole center to hole center, the same both ways), **Edge margin** (the least distance from a hole edge to the board edge, at least 0.4) and **Corner radius**. The grid is centered and holds as many holes as fit; the panel says how many across and up. A grid hole that a round corner would break is left out.

**Slots instead of round holes.** This is in the lab build. Set **Holes** to **Slot** and type the **Slot width**, **Slot height**, **Spacing across** and **Spacing up** (center to center). Each slot has round ends on its longer side. Choosing **Slot** fills in the starting slot sizes and spacings; going back to **Round** removes them and sets **Spacing** to 25.4 again, so note a spacing you typed before you switch. The starting sizes (5 by 15 at 40 by 40) are ours: **measure your board**, or what you want to hang on it. **Least web between slots** is the narrowest strip of board you allow between two slots (1.2 mm to start); a spacing that leaves less is refused in words. Everything else works as with round holes: the margin, the corners, the screw bosses (slots they would cover or cut are left out) and the split for the bed, whose cuts run midway between slots and never cut one. A 200 by 160 board with the starting slot sizes and an 8 mm margin holds 5 across and 4 up.

**Screw holes.** Tick **Screw holes**, then choose a screw (or type a diameter) and whether the hole is **Plain** or **Countersunk on the front face**. **Screw spacing** 0 puts one at each of the four corners of the grid. A typed spacing adds screw holes about that far apart across and up: in each direction there are round(span / spacing) + 1 of them in even steps, each on a grid position, and the panel gives the real steps. Behind each screw hole stands a round **boss**: **Boss diameter** (0 = two and a half screw diameters) and **Stand-off** (starts at 10 mm; 0 = no boss). The boss holds the board off the wall, so a peg has room behind it. Grid holes that a boss or a screw hole would cover or cut are left out.

**Openings.** This is in the lab build. To save plastic, set **Openings** to **Diamond**, **Octagon** or **Random cells**: the board between the holes (or slots) is cut through. **None** is the solid board, as before.

- **Rib width** is the material left between two openings (at least 0.8). **Opening size** is a diamond from point to point, an octagon across its flats, or about the width of a random cell (at least 3).
- **Solid ring** is the material kept round every hole, slot, screw boss, the board's edge and, on a split board, along each cut (at least 0.4). Openings are cut back to keep it, and a piece narrower than 2 mm is left out.
- **Seed** (Random cells) decides the pattern: the same board and the same seed give the same cells.

The panel says **Plastic saved**: the openings' share of the board's outline area. A board may have up to 2,000 openings. A rib under 0.8, an opening size under 3, a solid ring under 0.4 or too many openings are refused in words. The opening fields take plain numbers, not equations. Openings make the board **less stiff**, and nothing is claimed about the load it holds. A part with openings needs this version of PartCraft or a newer one.

**Split for the bed.** Type **Bed width** and **Bed depth**, or pick **Bed of my printer**; 0 means no split that way. The board is cut into as few pieces as fit, each cut midway between two rows or columns of holes. A cut that would pass through a boss or too close to a screw hole moves to another gap, and the panel says so. Pieces are separate closed bodies laid side by side. A piece with fewer than two screw holes is still made, and the panel names it. The width of the board is always matched to the bed width: pieces are not turned.

The board lies as it prints: front face on the plane and bosses up (**Reverse** turns it over). Each hole is drawn with up to 32 flat sides, set by the part's Curves setting.

**Refused in words:** a hole not smaller than the spacing, a margin that leaves no hole, bosses that would run into each other or reach past the board edge, a boss too narrow for its screw, a board too thin for the countersink, more than 4,000 holes or too many triangles, and a piece that cannot fit the bed whatever the cut.

**Not built:** named board systems, joints that lock the pieces together ([Board joiner](topic:printed-hardware#board-joiner) is for that), a frame or a shelf on the board. **How much the board holds is not worked out, and nothing is claimed about it.** A printed sample has not been tried: print one piece and test the fit first.

### Board pegs

{{ui:Board pegs}}, in the lab build, hangs a tool holder or a small shelf on a board of round holes, on a board with slots or on a wire grid, from sizes you measure. The starting sizes are our own, not a standard: **measure your board**. Choose **Made for**: **Pegs: a board of round holes**, **Slots: a board with slots** or **Wire: a wire grid**. It is Add onto a face (the back of your part) or a New piece.

**Worked example: pegs on the back of a plate**

1. Draw a rectangle 80 by 60 on the front plane and extrude it 4 mm.
2. Turn the view to the back, pick the back face near the middle and above it, and choose {{ui:Board pegs}} under **More**. With the starting sizes (hole 6.35, spacing 25.4, board 5, fit 0.35) you get four pegs 6 mm across: two upper pegs that pass through the board and turn up, and two straight lower pegs one spacing below. The panel reads the peg diameter, where each peg sits from the point, and how to tilt the part to hang it.
3. Measure your board and type the **Hole diameter**, the **Spacing** (hole center to hole center, the same both ways) and the **Board thickness**, for example 5, 15 and 3: the pegs move and resize.

The point you picked is the middle of the row of upper pegs. On an upright face "up" is the world's up; **Turn** turns the whole set, and **Columns** puts 1 to 6 pegs side by side, one spacing apart. **Lower peg** off leaves only the upper pegs.

**Rows and places.** Under **Columns**, **Rows** (1 to 4) and a grid show every place on the back, **seen from the front**: the left of the grid is the left of the part's front, which is on the right when you look at the back. Click a place to step it from **hook** (the bent peg) to **peg** (a straight one) to **nothing** and back. With the keyboard the arrow keys move between places and Space steps. A new row starts as pegs, a new column takes the kind of its row's first place, and changing **Columns** keeps the choices of the columns that stay. **Lower peg** fills the second row with pegs or takes them away.

The first row is at the point you picked; each further row is one **Spacing** lower (on a slotted board, one slot spacing up and down). Refused in words: no hook anywhere; two hooks in one column so close that the bent end of one would meet the other (the end reaches the **Tip rise** plus about half the peg's thickness above its middle, and a tongue turned down reaches the same way downward); and a row that runs off the face. How a part with hooks in more than one row gets onto the board has not been worked out: print one and try it. The wire hook has no grid.

**Fit clearance** is taken off the hole to give the peg. The upper peg goes straight out for the board thickness plus the fit and then bends up on a round curve; **Tip rise** is how far the end of the tip ends up above the middle of the peg. The lower peg is 0.8 of the board thickness, so the part can be tilted on and dropped.

The rule for the tip: with **g** the fit clearance, **T** the board thickness and **d** the peg diameter, the curve's radius is d/2 + T²/(8g) + g/2 (measured to the middle of the peg). That is the tightest curve of this thickness that still turns through the hole. The largest tip rise is that radius (a quarter turn), and a longer tip is refused in words that name the largest one. A smaller fit clearance needs a wider curve, so the peg reaches farther behind the board. Also refused: a peg under 2 mm, no fit clearance, spacing no wider than a peg, columns wider than the face, and a face too short for the upper and lower peg.

The panel says about how far to tilt the part and how far the part may reach above the upper pegs while the tips go in. A part that reaches higher may touch the board first: put the pegs near the top of the part.

**Board with slots**

Type what you measured on the board: the **slot width**, **slot height**, the **slot spacing** across and up and the **board thickness**. Choosing **Slots** fills in the starting sizes of the slot, the tongue and the spacings (40 across and up); going back to **Pegs** or **Wire** removes the tongue's and slot's sizes and sets **Spacing** to 25.4 again. Then the tongue: **Tongue thickness** (across the slot), **Tongue width** (up the slot), the **Fit clearance** and the **Turned end length**. The starting sizes (slot 5 by 15 at 40 by 40, tongue 4.6 by 8, end 6) are our own.

- **Columns** puts 1 to 6 upper tongues side by side, one slot spacing apart. Each goes straight through the board (thickness plus the fit) and turns behind it on a round curve, **Down behind the board** or **Up behind the board** (**Tongue end turns**).
- **Lower tongues** are short straight ones one spacing below. They stop the part swinging.
- A slot with round ends does not give a square tongue its whole height; the panel says how much is left, and a tongue that does not fit is refused. So are a tongue thicker than the slot, thinner than 2 mm, tongues that would run into each other, and columns or lower tongues off the face.
- An end turned up only holds if it rises above the slot; a shorter one is refused, with the length it needs. An end turned down catches below the slot's lower edge.
- The panel says whether the ends push straight through or the part must be tilted in, and how far the ends reach behind the face.

**Hanging a box or a cup:** draw an [Open box](topic:printed-hardware#open-box), pick its back wall near the top and choose {{ui:Board pegs}}. The point is the middle of the row of upper tongues, so it must be far enough below the rim for the tongue and far enough above the bottom for the lower one (48 mm with the starting sizes). On a 50 mm high box put the point 45 mm up.

**Try it: a box on a slotted board** (lab build)

1. On a new part open **More**, choose {{ui:Open box}} and set **Height** to 50. Length 80 and width 60 are already there.
2. Tick **Label holder** and **Grip notch**. Both go on the front wall.
3. Turn the view to the back, pick the back wall near the top and choose {{ui:Board pegs}} under **More**.
4. Set **Made for** to **Slots** and **Center along** to 45. You get two upper tongues 40 apart that turn down, and two straight lower tongues. The box and the tongues are one piece.
5. Read the panel: it says where the tongues are, how far the ends reach behind the face and whether they push straight through or the box must be tilted in. Then type your own board's slot and thickness.

The board itself is a part of its own: a new part, {{ui:Perforated board}}, **Holes** set to **Slot**. With the starting slot sizes, a board 200 by 160 has 20 slots, 5 across and 4 up.

**Printing the turned end:** it is an overhang when the part stands. Lay the part on its side, so the tongue's hooked shape lies flat on the bed.

**Lock tongue** (lab build)

For pegs in round holes, tick {{ui:Lock tongue (holds the part on the board)}} to keep a knock from lifting the part off the board. A springy tongue appears above each hook of the top row, in the hole one spacing up, with a small catch at its end that drops in behind the board. A hook in a lower row gets one only when the place above it is nothing. The panel says how many are made.

- **To hang it**, hold the part flat to the board and push it straight on until the catches click. Do not swing it on: with a tongue the part reaches up the board and would meet it first. For that reason the upper pegs' tips rise no more than the fit clearance while the tick is on. Your typed **Tip rise** is kept and comes back when you untick.
- **To take it off**, pull it straight out, firmly. Both slopes of the catch are 45°, so it comes out on a pull.
- **Catch depth** (0.6 to start) is how high the catch is and how far the tongue bends. **Tongue thickness** (1.6 to start, at least 0.8) is the springy part. The tongue is narrow (2 mm with the starting sizes) because it sits just under the top of a round hole. Behind the board the catch passes the edge of the hole by less than its depth; the panel says by how much, with the pegs centered and with the part hanging at its lowest.
- **The check.** The panel reads the bend, the strain at the root of the tongue (the textbook cantilever formula used for the snap clip) and the **Allowed strain**, which starts at 0, not typed: type your material's value. Refused in words: a tongue and catch too thick for the hole, a catch too shallow to reach past the edge, a strain over the allowed one (with the sizes that would do), a tongue under 0.8 mm, and a face with too little room above the pegs (about 28 mm with the starting sizes).
- **Printing:** lay the plate on its front face with the pegs up. The tongues stand upright and the catch is a small bump; **Check for 3D printing** gives no overhang warning with the starting sizes.

No printed sample has been tried on a real board, no load and no number of times on and off are worked out, and nothing is claimed about them. It does not make the part impossible to pull off.

**Wire grid**

Type the **Wire diameter**, the **Spacing** of the wires, the **Fit clearance**, the hook **Width** and the **Thickness around the slot** (at least 0.8 mm). The hook's slot is open downward, as wide as the wire plus the fit, and drops over a wire that runs across. **Lower rest** adds a pad on the next wire down, so the part hangs flat. Refused: a slot narrower than the wire, a wall under 0.8 mm, wires closer than twice their diameter with the rest on, and a face too short.

**Not built:** named board systems, pegs straight on a curved face (give a cup a flat back). **How much a peg or a hook holds is not worked out, and nothing is claimed about it.** A printed sample has not been tried on a real board: print one and test the fit before you print a set. **Printing the turned-up tip:** with the starting sizes, **Check for 3D printing** gives no overhang warning when the plate lies on its front face with the pegs up, and warns of overhang when the plate stands. That is not a promise of a print without supports: check your own part the way you lay it.

### Slot peg

{{ui:Slot peg}}, in the lab build, makes a plug that clicks into **one** slot of a slotted board and stays there when you lift things off it, with a peg, a hook or nothing in front. Choose it under **More** in the Features group. The starting sizes are our own, not a standard: **measure your board** and type its slot and thickness.

It is one solid piece. From the front: a **flange** wider than the slot; the **body**, which goes through the board and fills the slot less the **fit** (with the slot's round ends); and behind it a middle stem to a bar, from which one or two springy **legs** run back toward the board, each ending in a **catch** behind it.

**Try it**

1. On a new part choose {{ui:Slot peg}}. With the starting sizes (slot 5 by 15, board 5 thick, fit 0.4) the body is 4.6 by 14.6 and each catch stands 0.6 past the end of the slot.
2. Read the panel: the body, the catch, how far a leg bends and the strain, the volume, which way it goes in and how to print it.
3. Type your board's **Slot width**, **Slot length** and **Board thickness** (1 to 30 mm). **On the front** takes **Peg** (length, diameter, tilt upward and end lip), **Hook** (reach, tip height, thickness and width) or **Nothing**.

**In and out.** With **Two** legs, push it straight in from the front until the catches click behind the board; to take it out, squeeze the two legs together behind the board and pull. With **One, and a fixed lip**, hook the lip through the bottom of the slot first, then push the top in; to take it out, press the leg down, pull the top out and unhook the lip.

**Why it stays.** The catches behind the board hold against a pull. Against lifting, the body fills the length of the slot less the fit, with a catch at the top and at the bottom.

**The check.** Going in, a leg bends inward. The strain is 1.5 times the leg thickness times that bend, divided by the leg length squared. **Allowed strain** starts at 2.5 %, a value of our own and **not a material figure**: type your material's, or 0 for no check. Refused in words: a strain over the allowed one (with the leg length or thickness that would do), a catch that does not stand past the slot by more than the fit, a leg thinner than 0.8 mm or too short for its catch, no room between the legs to press them, a flange that does not cover the slot, and a board outside 1 to 30 mm.

**Printing.** Print it lying on its side, so the legs are not built across the layers. **Flat on the side it prints on** (ticked to start) makes the flange flush with the body on that side and flattens the front piece there, so it needs no support. Untick it for a flange wider than the slot on all four sides; the body then sits off the bed and needs a support.

**Added to a face.** With **Add**, the picked face takes the place of the flange, so your own part clicks into the slot. Set **On the front** to **Nothing**. How the part prints then decides how the legs are built.

The [Perforated board](topic:printed-hardware#perforated-board) with **Holes** set to **Slot** starts with the same slot sizes. The piece has not been printed or tried on a real board, and how much it holds is not worked out: nothing is claimed about it.

## Cable channel

A surface channel for cables, with a lid that snaps on. Choose **Cable channel** under Printed hardware and pick the **Piece**:

- **Straight run**: type the **Run length** and the **Bed length** of your printer (when you keep printers under 3D printer, **Bed of my printer** fills it in). The run is split into as few equal pieces as fit the bed with their tongue. **Longest piece** makes them shorter; 0 fills the bed. A 600 mm run on a 250 mm bed gives three pieces of 200 mm and three lids.
- **Corner** or **Tee**: one piece with a lid. **Arm length from the centre** sets how far each arm reaches.
- **Along a path**: a channel that follows legs and bends you type, with a lid of the same shape. See [Along a path](topic:printed-hardware#along-a-path).

Each piece has a tongue at one end and a socket at the other (a tee has one socket and two tongues). The tongue is the floor's lower half and the inner half of the walls, so the pieces butt into a run and the cable space stays the typed **Inside width** and **Inside height**. The floor has two screw holes (one in each arm of a corner or tee), or is flat for adhesive tape (**Base**).

The lid is a plate with two skirts and a bead on each, which catches in a groove along the outside of each wall. It is laid out beside the channel the way it prints, plate down. Untick **Make the snap-on lids** for the channel alone.

The panel reads the lid's strain while it snaps on, from the textbook cantilever formula used for the snap clip: the skirt is pushed out by the bead depth less the clearance. Type your material's **Allowed strain** and the line turns red when the lid passes it. To lower it, make the skirt deeper, the lid thinner or the bead shallower.

Refused in words: a side wall too thin for the groove and tongue, a bead no deeper than the clearance, a skirt too short for its bead or reaching the floor, a screw hole wider than the channel, pieces too short, and a corner or tee longer than the bed.

### Along a path

Choose **Piece: Along a path** and fill the table. Each row is a straight leg (**Leg mm**), then a bend (**Bend °**, **Radius mm**, **Turns**). A bend of 0 is no bend. **Add a row**, the arrows and ✕ add, reorder and remove rows; a path takes up to 40. The rows take numbers only: a parameter name or formula cannot be typed in them.

**Turns** is Left, Right, Up, Down or a **Roll angle**: 0 turns toward the channel's opening (up), 90 right, 180 down, 270 left. Directions are those of the channel as it lies at that row, and the path starts at the feature's place with the opening up. The leg is measured along the middle of the floor's underside, and so is the bend radius.

The channel and its lid are two bodies, so you can hide or export each; when the run is cut for the bed, every piece of channel and of lid is a body of its own. **Lid position** lays the lid turned over **Beside the channel** (the way it prints) or shows it **On the channel**. A path that leaves one plane cannot lie flat, so its lid is always shown on the channel; export the lid on its own and turn it in your slicer.

Try it: rows of leg 60, bend 90 radius 30 left; leg 40, bend 90 radius 30 right; leg 60 give an S shape 254.25 mm long. Change the second bend to 45 up and the lid moves onto the channel.

The tongue, socket, screw holes and cutting for the bed use the straight end legs only. An end leg shorter than the panel states gets no socket, tongue or hole, and the panel says so. When the piece is longer than the bed (or **Longest piece**), straight pieces are cut off the end legs; the bends stay in one piece, and the panel says when that piece still does not fit.

A bend is refused when it is tighter than the channel allows: sideways against half the lid's width, up or down against its height with the lid. A path that runs into itself is refused too. Bends are built as flat facets (the part's **Curves** setting). The strain estimate holds for the straight legs only, and the fit of a lid over a bend has not been printed and tried.

## Cable chain

A chain for a cable that moves, printed already joined. Choose **Cable chain** and type the **Cable space width** and **height** and the number of **Links**. Each link is two side plates joined by a floor and a roof bar. Round pins on one link stand in holes of the next with the **Clearance** all round, so the links come off the bed as one chain, lying flat.

- **Link pitch** 0 picks one from the height and the wall.
- **Bend radius** is the tightest curve you want the chain to take; a radius too tight for the links is refused.
- **Clearance follows the part's Print clearance** takes the number set for your printer (see [3D printing](topic:print-3d)). Typing a clearance of your own turns that off.

Under the numbers, a side view draws the chain over its bend. Drag **Roll the bend along the chain** to see it roll. It is a drawing to check the radius, not a motion study, and it does not change the part.

Refused in words: a link wall under 1.2 mm, a clearance under twice the layer height (the links would print fused), a pin too big or small for the link, links too short to turn, and a bend too tight.

Not tried yet: printing a chain or a lid and testing fit and wear, and chains longer than the bed.

### End brackets

Choose **End brackets**: **Both ends**, **Fixed end only** (the first link, which stays still) or **Moving end only** (the last link). Each bracket is the half of a link that its end of the chain is missing: the fixed one carries pins that stand in the first link's holes, the moving one carries the holes that take the last link's pins. The gaps are the chain's **Clearance**, so chain and brackets print joined. A bracket has a floor and two side plates and no roof bar, so you lay the cable in from the top.

The floor has four screw holes, two across and two along, countersunk from inside, so the screw heads end below the cable. **Bracket screw** is M3 or M4: a hole of 3.4 or 4.5 mm with a 90 degree countersink 6 or 8 mm across. Drill the machine for the screw you use (tapped holes, or clearance holes and nuts) at the two spacings the panel gives, across and along. **Bracket length** is measured from the joint; 0 makes it as short as the holes allow. A longer bracket spreads the two rows of holes.

To start: the 15 x 10 chain with its 1.6 mm wall takes **M3**: the holes are 8 mm apart across. M4 needs a cable space at least 18.2 mm wide and a link wall of at least 2.05 mm (the wall is also the bracket's floor).

**Sliding cover** adds a flat cover for each bracket, **Cover thickness** 1.6 mm to start. It slides into a groove near the top of both side plates from the end away from the chain, and stops at the chain end of the grooves. The side plates are taller with covers, so the cable has the same height under a cover as in the links. The cover is printed lying beside its bracket, wide side down. The grooves have a flat floor and a 45 degree roof, so bracket and cover print lying flat without supports.

Refused in words: two screw heads that do not fit between the side plates, a floor too thin for the countersink, a cover under 1.2 mm, and a bracket shorter than its holes need.

No sample of the brackets or covers has been printed, and no load or screw torque is given: try the fit of pins and cover before you rely on them.

## Pulley

A wheel for a belt to run over or a rope to run in, from your sizes; with **Teeth** it drives a timing belt ([below](topic:printed-hardware#a-toothed-pulley-for-a-timing-belt)). Choose {{ui:Pulley}} under Printed hardware. Set the **Outside diameter** and the **Wheel width**. The starting sizes (40 across, 10 wide) are ours. There are no belt presets or groove tables: measure your belt or rope and type what you measured.

**Groove.** **V groove** takes the **Groove width at the rim**, the **Groove angle** between its two sides (10 to 150 degrees) and the **Groove depth**; the floor is flat where the sides have not met, and a depth at which they would cross is refused. **Round (rope)** takes the **Groove width for the rope** and a depth: the sides run straight down from the rim and end in a half circle of that width, so the depth is at least half of it. Type a little more than the rope's diameter if it should run loose.

**Center.** With **Shaft hole** the hole is round, D (one flat) or hexagon, with a clearance per side, as on a knob. The hole can also be **Splined**: type the **Splines** (4 to 60) and the **Spline root diameter**, the shaft's diameter across the bottoms of its grooves (more than half the bore and less than the bore). The bore is the diameter across the tips, the clearance is added along the radius on every side, and the hole prints tight, so try the clearance on a test ring first. Measure your shaft or read its data sheet. A set screw presses on the ridges. **Bore turn (degrees)** turns a D, hexagon or splined hole about the axis, counter-clockwise seen from the top, without moving the wheel; the set screw hole turns with it, so it stays square to the flat. A toothed belt pulley also has **Half tooth**, which sets the turn to 180 ÷ belt teeth degrees. A part with a turned hole saves as file version 159. The second pulley of a belt drive stays round. A **Hub** on the top face has its own diameter and length (a length of 0 leaves it off), and **Set screw hole** drills the hub on the flat's side, at the height you type above the wheel's face. With **Bearing seat** you type the outside diameter and width of the bearing: a pocket of that size opens at the top, and under it a stop lip reaches inward by the **Stop lip reach**. **Seat clearance per side** widens the pocket; it starts at 0, so the pocket is the size you typed. Make a short test ring first: what presses in or falls through depends on your printer. A bearing pulley has no hub.

**Thrust collars** are low rings on one face (the top) or on both, to keep the wheel off the frame. A collar under the wheel leaves the wheel hanging above the bed, so it needs support when printed flat.

Refused in words: less than the least wall between the bottom of the groove and the shaft hole or bearing seat (the message gives the deepest groove that fits); a groove that leaves less than the least wall on each side of it; V sides that cross; a rope groove shallower than half the rope; a thin or oversized hub; a set screw with no hub or off the hub; a collar smaller than the hole plus two walls, wider than the wheel or hidden under the hub; and a stop lip that is too thin or closes the hole. The toothed pulley has its own list below.

The panel shows the groove's bottom diameter, the wall left under it, the overall height and, without a set screw, the volume from the closed form.

A frame of slotted profile can add a belt drive to one of its members from its own panel and list it in its cut list: see [Drives on the frame](topic:structural-members#drives-on-the-frame).

### Try a pulley

In the lab build, on a new part:

1. Open **More** in the Features group and choose {{ui:Pulley}} under Printed hardware. You get a wheel 40 across and 10 wide with a V groove 6 deep at 40 degrees, and a hub 16 across and 8 long round an 8 mm hole. The panel gives a groove bottom diameter of 28 mm and an overall height of 18 mm.
2. Change **Groove** to **Round (rope)** and type 4 for the rope width. The groove is 4 mm across.
3. Change **Center** to **Bearing seat** and type 22 and 7 for the bearing. A pocket 22 across and 7 deep opens at the top, over a lip 3 mm thick with a 19 mm hole.
4. For a timing pulley, add another pulley on a new part, set **Groove** to **Teeth (timing belt)** and read the pitch diameter 12.732 and outside diameter 12.232 in the panel. Type 40 for the second pulley and 60 for the center distance to see the belt length.
5. To see a refusal, go back to the first pulley, set **Center** to **Shaft hole** and **Groove** to **V groove**, then type an outside diameter of 30 and a groove depth of 20. The message says the deepest groove that fits. A depth of 5 with a diameter of 40 builds again.

## A toothed pulley for a timing belt

Choose {{ui:Pulley}} and set **Groove** to **Teeth (timing belt)**. The grooves run along the axis, and the solid is one piece with its hub, shaft hole and flanges. You type every measure of the belt; there are no belt names, presets or tables. In Properties the belt's own numbers are further down than the **Groove** list, after **Least wall**.

**Measure the belt.** Lay it flat. Measure from one tooth to the same side of the eleventh tooth along and divide by ten: that is the **Belt pitch**. Measure how far a tooth stands out (the **Groove depth**) and how wide it is. A data sheet for your belt gives the same numbers, and usually the distance from the pulley's rim to the belt's **pitch line**, the line in the belt that keeps its length when it bends.

**Type them.** **Belt teeth on the pulley** (10 to 200), **Belt pitch**, **Rim to the belt's pitch line**, and the **Tooth form**:

- **Round**: the **Groove radius** and the **Groove depth**. The groove's floor is an arc of that radius; a groove deeper than the radius has straight sides up to the rim.
- **Flat-sided**: the **Groove width at the bottom**, the **Groove depth** and the **Angle between the groove sides** (0 to 60 degrees; 0 makes the sides parallel).
- **Curved (three arcs)**: the groove is a bottom arc (**Bottom arc radius**, its lowest point is the floor), a larger side arc on each side (**Side arc radius**) and a small rounding (**Rim rounding radius**) where the side meets the rim. Each arc is tangent to the next, so there is no corner. Choose a **Profile** to fill the measures for a **2 mm curved tooth** or a **3 mm curved tooth** belt (belt pitch, groove depth, the three radii and the rim to pitch line distance); typing over any of them changes Profile to **Typed**. These measures are those of the belt's tooth, and the two profiles are **starting values, not checked against a belt maker's data sheet**: print one and try it on your belt. A pulley groove for such a belt is in practice a little wider than the belt's tooth; this form cuts the tooth's shape and leaves the clearance to **Groove fit**, which offsets the curve (wider and deeper by the fit; the rim rounding gets smaller by the same amount). A part in inches shows these boxes in inches. A groove whose arcs cannot join (a side arc not larger than the bottom arc, a groove too shallow or too deep for its arcs, a rim rounding larger than the room above the bottom arc) is refused in words with the limit to use. The belt drive's belt gets teeth of the same curved shape. Not tried on a real belt.

**Groove fit** is added to each side of every groove and to its depth, so a tooth has room. **Width for the belt** is the belt's width plus the play you want. For flanges, set **Thrust collars** to **One side (top)** or **Both sides** and type a **Flange (collar) diameter** wider than the wheel.

**You do not type the outside diameter.** The pitch diameter is teeth × pitch ÷ π, and the outside diameter is that less twice the pitch line distance. The starting numbers (20 teeth, pitch 2, offset 0.25, radius 0.6, depth 0.8, fit 0.1) are our own round values, **not a belt maker's**. Print a short test wheel and try your belt on it.

**Worked example.** Ten teeth of a belt measure 20 mm, so the pitch is 2. With 20 teeth the pitch diameter is 12.732 mm; with the pitch line 0.25 mm outside the rim, the outside diameter is 12.232 mm.

**Belt length.** Type the **Second pulley teeth** and the **Center distance**. The panel gives the belt length round the two pitch circles and along the two straight runs, the nearest whole number of belt teeth, and the center distance that belt needs. For 20 and 40 teeth at pitch 2 and 60 mm between centers the belt is about 180.68 mm; the nearest belt has 90 teeth (180 mm) and needs about 59.66 mm. These read-outs do not change the solid until you tick **Belt drive** (below).

**Starting sizes change with the groove.** Choosing Teeth sets the groove depth to 0.8, and the shaft hole (8 to 5, flat 4.5), hub (16 to 10) and collar (20 to 16) only if you had not changed them. Leaving Teeth puts them back the same way.

**Refused in words:** fewer than 10 or more than 200 teeth; grooves that run into each other; a groove so deep that less than the least wall is left over the shaft hole or bearing seat; a pitch line distance that leaves no outside diameter; flanges not wider than the wheel (the message gives the least diameter); a hub wider than the wheel; a side angle above 60 degrees.

### Belt drive

Tick **Belt drive** under the belt read-out (it needs a second pulley of 10 to 200 teeth) and the part becomes the whole drive: the first pulley, a second pulley at the center distance used, and the belt round both. They are **three bodies of one part**, named apart in the Bodies list and exported one by one; none shares any volume with another, so you can look at them, section them, measure them and print them.

- **Center distance.** *Typed* keeps the distance you typed. *Fit to a whole belt* uses the center distance the nearest whole number of belt teeth needs (from the read-out above).
- **Belt.** *With teeth* puts one belt tooth in every groove: the tooth is the groove shape less the fit, so a tooth sits in a groove of both wheels. *Plain* is a smooth band. With a typed distance whose belt length is not a whole number of pitches the teeth cannot close round the loop, so a plain band is made and the read-out says why.
- **Belt thickness** is the band behind the teeth: its inside face lies on the pitch line and its back is that far outside it. It may not be thinner than the least wall. The belt is a little narrower than the wheel (by the fit on each side) so it clears the flanges.
- **Second pulley bore** is the shaft hole of the second pulley. The second pulley has the first one's width, groove and flange overhang (its flanges are as much wider than its wheel as the first one's), its own tooth count, and no hub or set screw.

**Worked example.** 20 teeth, pitch 2, second pulley 40 teeth, center distance 60, Belt drive on and Fit to a whole belt: the read-out gives a belt of 90 teeth, 180 mm long on its pitch line; the second pulley's axis is 59.66 mm from the first and its pitch diameter is 25.465 mm. With Typed 60 and teeth asked, the belt would be 180.68 mm, which is not a whole number of 2 mm pitches, so you get a plain band of the thickness you typed. The starting belt thickness (1.5) and bore (5) are our own round numbers, not a belt maker's.

**Refused in words:** a center distance smaller than the two outside radii plus two belt thicknesses; a second pulley under 10 or over 200 teeth; a belt thinner than the least wall; a second pulley whose shaft hole leaves too little wall; flanges of the two pulleys that would touch. A part with a belt drive is saved with a newer file version, so an older PartCraft refuses it instead of showing one pulley. With Exact Solids on, the drive is built by the standard kernel (shown as a fallback). A long belt has many teeth: it takes the facet count from Curves like the wheels do.

**Not built:** V and rope pulleys on a belt drive, idlers and tensioners, crossed belts, named belt profiles and their tables, curved tooth flanks, teeth on the flanges' inner faces, and anything about load, speed or belt life. We have not tried a printed one on a real belt.

### Board joiner

{{ui:Board joiner}} is for two perforated boards hung side by side that you want flush, with the holes of both on one grid. It is a part of its own (**New piece** only): you print it and fit it to the boards. Both boards need holes of one kind, one size and spacing, with their rows level: round holes, or upright slots (see **Made for** below). The starting sizes are our own, not a standard: **measure your boards**. Choose it under **More** in the Features group, then choose the **Style**.

**What to measure**

- **Hole diameter** and **Spacing** (hole center to hole center).
- **Board thickness**.
- **Board edge to first hole center**: on each board, from the edge at the seam to the middle of its first column of holes. Both boards are taken to have the same distance.
- **Gap between the boards**: what is left between the two edges once they hang. 0 when they touch.

**Plate: pegs behind the seam**

A flat plate with two columns of straight pegs. The columns are **twice the edge distance plus the gap** apart, so with an edge distance of 12.7 and no gap they are 25.4 apart, and with a gap of 1 and an edge distance of 10 they are 21 apart. **Rows of peg pairs** puts 1 to 6 pairs of pegs, one spacing apart. A peg is the hole less the **Fit clearance** across and 0.8 of the board thickness long, so nothing stands proud of the front. **Plate thickness** is the plate's, and **Wall around pegs or channel** is the margin of plate round the pegs. The starting sizes (hole 6.35, spacing 25.4, board 5, fit 0.35, edge distance 12.7, 2 rows, plate 3, margin 2.4) give four pegs 6 mm across on a plate 36.2 by 36.2. Print it flat, pegs up.

**Made for: Slots (plate only)**

For two slotted boards, choose **Made for: Slots** under the plate style. The plate then carries flat **tongues** instead of round pegs, one column on each board, that go into the nearest slots of both. Measure your boards and type **Board's slot width** and **Slot height**, **Slot spacing across** and **up**, the thickness, and the distance from each board's edge to the middle of its first column of slots. The starting sizes (slot 5 x 15, spacing 40 both ways, edge distance 20, 2 rows, plate 3, margin 2.4) put the columns 40 apart, so the slot grid carries on across a closed seam, and the panel says so. A tongue is the slot less the **Fit clearance** wide and high (4.65 x 14.65 for the starting sizes), 0.8 of the board's thickness long, square to the plate, with a small lead-in at its tip. **Rows** (1 to 6) puts that many tongues on each board, one **slot spacing up** apart. Nothing in the plate stops it sliding out of the slots: fix it with a hook or a screw on a board. There is no turned end on these tongues. Choosing **Round holes** again gives the round-hole plate exactly as before, and the clip does not use this choice.

A file with a slot joiner opened by an older PartCraft is read as a round-hole joiner: it knows nothing of the slot sizes, so check the plate before printing. The slot choice and sizes are written to the file only when Slots is chosen.

**Clip: over the outer edges**

A U channel that goes over the top or bottom edge of both boards, across the seam. It uses no holes. The **inside width is the board thickness plus the fit clearance**: the fit is the whole play, both sides together, so a 5 mm board with 0.2 fit gives 5.2. **Reach over the boards** is how deep the channel is, **Length along the edges** runs across the seam, and **Wall around pegs or channel** is the channel's wall. It is made lying on its back with the channel open upward.

The panel reads the peg diameter, the distance between the columns and the plate size, or the channel's inside width and the outside size. Every length can be a parameter.

**Refused in words:** a peg under 2 mm, no fit clearance on a plate, a tongue under 2 mm in either size, an edge distance under half the slot width plus 0.8 mm, an edge distance so small that the two columns of pegs touch, rows closer than a peg is wide, more than 6 rows, a plate, margin or channel wall under 0.8 mm, a reach of 0, and a channel narrower than the board.

**Not built:** a turned end on the slot tongues, named board systems, boards of two different thicknesses, a corner or an angled joint. **How much the plate or the clip holds is not worked out, and nothing is claimed about it.** A printed sample has not been tried on real boards: print one and try the fit first.

## Clearance advice

Start at 0.3 mm for a hinge printed in place on a typical printer, and make a short test hinge first. Too small and the pieces fuse; too large and the hinge is loose. The bore of an in-place hinge needs support or a printer that bridges well. The clearance you need depends on your printer and material; we do not ship values.

## Refused in words

A hole too wide for the body, a hole deeper than the standoff, a stud or flange that does not fit, a root fillet with no flange or on a hex body, a tip thicker than the root, a hook longer than the beam, a clearance of 0 for a hinge printed in place, a knuckle wall thinner than the least wall, an even knuckle count, and countersunk holes that the leaf is too thin or narrow for. For a knob: a wall under the least wall, a shaft hole deeper than the knob allows, a D flat that is not under the hole size or is under half of it, a set screw above the shaft hole, flutes too deep for their count, and a skirt that is not wider than the grip. For a bracket: a hole too wide for the width, holes off the leg or overlapping, a round too large, a gusset over a hole. For a ball bearing: a ring wall under the least wall, a ball too wide for the width, rings too far apart to hold the ball, fewer than 3 balls or balls that would touch, and a chamfer too big. For a spline: teeth that run into each other, a chamfer taller than a tooth, a thin hub, and Cut with anything but Hub. For a wall hook: a bend that is too tight, a lip or tip that closes the opening, a hole behind the tip or loop or behind the arm, a plate too short. For a cable clip: a screw hole too wide for the clip's width. For a magnet pocket: a glue well that is not narrower than the pocket. For a honeycomb panel: a skin as thick as the panel, no whole cell inside the rim, and more than 5,000 cells. For an open box: a wall too thick for the box and a bottom as thick as the box is high. For a seating pad: see that section.

## Not built yet

A cable chain longer than the bed in one go, a sharp (unrounded) cable channel corner at an angle other than 90° (use a bend of **Along a path**), a tee on a path, parameters in the path's rows, roller and thrust bearings, a bearing cage, involute splines to a standard, sizes by a standard designation, threads in the standoff (use [Thread](topic:threads)), a printed sample to test the fit, strain limits by material for a hinge, a click-on hinge placed on a box and lid in one step, ball and ring snaps, clips on a curved wall or added to an existing wall, magnets that are not round, a seating pad facing a reference plane or axis of your own (only the base planes and the world axes), named faces on the hardware (an open box's flat walls can be picked), and the Exact Solids setting (the part is built by the standard kernel as a whole and shown as a fallback).

See also [Box and lid](topic:box-and-lid), [Gears](topic:gear-and-knurl) and [Printing in 3D](topic:print-3d).

Before a long print, a snap clip's hook (and a standoff or hinge) can be tried on a small plate first: see **Try the fit first** in [3D printing](topic:print-3d).
