---
title: Printed hardware: standoffs, snap clips, a two-leaf hinge, knobs, corner brackets and wall hooks from typed sizes
summary: Make a standoff, a snap clip, a two-leaf hinge or a knob from sizes in millimeters, as a feature you can edit later. The hinge prints in place or with a separate pin; the clip tells you its strain.
section: tasks
order: 65
keywords: wall hook, coat hook, hook, back plate, corner bracket, angle bracket, gusset, shelf bracket, slot, knob, dial, D shaft, potentiometer, set screw, standoff, spacer, hinge, snap clip, snap fit, clip, hook, cantilever, strain, pin, knuckle, print in place, enclosure, board, screw, tap drill, clearance, flange, stud, countersunk
---

**Printed hardware** makes the small parts an enclosure needs: four standoffs for a board, a hinge for the door and a clip to hold it shut. Choose it under **More** in the Features group, pick the **Kind** (Standoff, Snap clip, Hinge, Knob, Corner bracket or Wall hook), type sizes in millimeters and get a solid that prints. Every length can be a parameter, and the part stays in the history to edit later.

Like a gear, it stands on a plane or a flat face you picked, at a point you type, turned by an angle. **Operation** is Add (joins what it touches), Cut (goes into the part) or New piece (added beside the part when it does not touch it). Pieces of one feature that do not touch each other (the hinge's two leaves and its pin, the clip's catch) are separate pieces in one part: the volume, the STL export and the print check all see every one.

## Worked example: a standoff, a clip with its catch, a hinge, a knob and a bracket

You can repeat this in a few minutes in the lab build. Start a new part; no sketch is needed.

### Make the standoff

1. Open **More** in the Features group and choose {{ui:Standoff}} under Printed hardware. (The **Kind** box in the properties switches between the four kinds later.)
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

## Snap clip

A cantilever hook lying flat: the beam tapers from the **thickness at the root** to the **thickness at the tip**; the hook stands **hook depth** above the tip. The **lead-in angle** is the ramp the mating part slides over, and the **return angle** is the catching face (90 degrees is square). An optional root block with a fillet holds the beam. With **With catch** the matching slot piece is made beside the clip, its slot wider than the hook by twice the clearance.

The panel shows the **strain at the root**: 1.5 · t · y / L², with the textbook factor for a beam that tapers, where y is the hook depth. A 20 long, 6 wide, 2 thick beam with a 1.5 hook reads 1.125 %. Type an **allowed strain** for your material to be told when it is passed; we ship no material numbers, so the box starts at 0 (not typed). This is a first estimate from the rectangular cantilever formula, not a design check: print a sample and test it.

## Two-leaf hinge

Drawn opened flat, the way it prints, with the pin along the length. Type the length, the leaf width (pin to edge), the leaf thickness, the odd number of knuckles (3 to 15), the knuckle's outside diameter, the pin diameter and the **clearance**. The clearance is both the gap between a knuckle and the pin and the gap between knuckles.

- **Printed in place**: two pieces. The pin is one piece with one leaf's knuckles and turns freely in the other's. The clearance is the gap, so it must be above zero.
- **Separate pin**: three pieces, two leaves and a pin beside them. The pin is the bore less twice the clearance.

Optional countersunk holes (a count and a screw size) go in each leaf. Facets: round shapes are drawn with straight facets (the Curves setting), so a measured gap is the clearance within about 0.1 % for the default setting.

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

## Clearance advice

Start at 0.3 mm for a hinge printed in place on a typical printer, and make a short test hinge first. Too small and the pieces fuse; too large and the hinge is loose. The bore of an in-place hinge needs support or a printer that bridges well. The clearance you need depends on your printer and material; we do not ship values.

## Refused in words

A hole too wide for the body, a hole deeper than the standoff, a stud or flange that does not fit, a root fillet with no flange or on a hex body, a tip thicker than the root, a hook longer than the beam, a clearance of 0 for a hinge printed in place, a knuckle wall thinner than the least wall, an even knuckle count, and countersunk holes that the leaf is too thin or narrow for. For a knob: a wall under the least wall, a shaft hole deeper than the knob allows, a D flat that is not under the hole size or is under half of it, a set screw above the shaft hole, flutes too deep for their count, and a skirt that is not wider than the grip. For a bracket: a hole too wide for the width, holes off the leg or overlapping, a round too large, a gusset over a hole. For a wall hook: a bend that is too tight, a lip or tip that closes the opening, a hole behind the tip or loop or behind the arm, a plate too short.

## Not built yet

Threads in the standoff (use [Thread](topic:threads)), a printed sample to test the fit, living hinges, ball and ring snaps, clips on a curved wall or added to an existing wall, named faces on the hardware, and the Exact Solids setting (the part is built by the standard kernel as a whole and shown as a fallback).

See also [Box and lid](topic:box-and-lid), [Gears](topic:gear-and-knurl) and [Printing in 3D](topic:print-3d).

Before a long print, a snap clip's hook (and a standoff or hinge) can be tried on a small plate first: see **Try the fit first** in [3D printing](topic:print-3d).
