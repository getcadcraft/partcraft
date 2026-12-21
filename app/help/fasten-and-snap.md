---
title: Fasten a hole, and parts that snap into place
summary: Pick a hole in an assembly and place the screw, washers and nut sized to it and to the parts it goes through; make a part remember how it mates so that it snaps there when you drop it.
section: tasks
order: 111
keywords: hole stacks, find hole stacks, grip length, unfastened holes, all matching holes, fasten all holes, hole pattern, bolt circle, hole set, fasten, fastener, fastener stack, bolt, screw, washer, nut, bolted joint, hole, tapped hole, counterbore, grip, screw length, snap, smart part, mate reference, placement rule, bearing on shaft, drag and drop, modeled thread, modelled thread, printable thread, 3D print bolt, clearance
---

Both tools work in an [assembly](topic:build-assembly). They use the mesh kernel, which is the kernel PartCraft ships with.

## Fasten a hole

1. Choose {{ui:Fasten}} in the toolbar.
2. Click the flat face beside a hole, on the side where the screw's head goes. You can also click the hole's wall: the head then goes on the side you are looking from.
3. The window shows what it measured and what it will place. Change anything, then choose {{ui:Place them}}.

One {{key:Mod+Z}} takes all the new parts out again. {{key:Esc}} stops the tool before you click.

### What it measures

PartCraft measures along the hole's center line, just outside the hole's edge. The parts there that touch each other, one after the other (within 0.01 mm), are the stack. The window lists them, head side first, with the thickness of each and the total that is clamped.

- A **counterbore** seats the head on its floor. The window gives the counterbore's diameter and says when it is too narrow for the head and washer. To see whether a socket can get onto the head or nut, use [Socket reach](topic:check-assembly#can-a-socket-reach-it).
- A **gap** ends the stack, and the window names the part that lies further on.
- A **tapped hole** ends the stack: no nut is placed, and the screw goes into the thread.
- Holes made with {{ui:Hole}} and round holes cut with an extrude both work.

### What it chooses

| Choice | How |
|---|---|
| {{ui:Size}} | The largest thread in the table that is not larger than the narrowest hole. For a tapped hole, that hole's own thread. You can pick another size. A size that does not fit is refused |
| {{ui:Length}} | The shortest length in PartCraft's list that reaches: the clamped parts, the washers, the nut, and the thread you want past the nut. In a tapped hole: down to the thread you want engaged, never deeper than the thread. Your supplier may not stock every length |
| {{ui:Screw}} | ISO 4017 (threaded to the head), ISO 4014 (partly threaded: refused or warned about when its plain shank would reach past the nut), or the inch hex bolt of ASME B18.2.1 |
| Washers | ISO 7089 plain washers. PartCraft has no inch washer table, so an inch stack has none |
| Nuts | ISO 4032, or ASME B18.2.2 for inch |

{{ui:Thread past the nut (pitches)}} starts at 2, and {{ui:Thread in a tapped hole (diameters)}} starts at 1. These are PartCraft's own starting values, not a standard's. Change them to suit your design rules.

### Real threads, for printing

This is in the lab build. Tick **Modeled thread (for printing)** to give the screw and the nut a real thread, for parts you print. The window remembers the box and the clearance until you close the page. **Clearance (mm)** starts at 0.1: the screw's thread is made that much smaller all round and the nut's that much larger. It is PartCraft's own starting value, not a standard's, so check the fit on a test print. Washers do not change, and the part numbers stay the standard designations.

The nut is turned to match the screw's thread where the stack puts it. In a tapped hole, the screw is not turned to the hole's thread. If you move the nut along the screw later, turn it too, one turn to a pitch, or {{ui:Clash}} reports an overlap. With a clearance of 0 the two threads touch, and the check can report an overlap of a small fraction of a cubic millimeter.

**What is checked, and what is not.** The card of a placed screw works out preload, tightening torque and the thread a tapped hole needs, from textbook formulas (see below). PartCraft does **not** check loads in use, fatigue, gaskets, inserts or hole clearance classes, and it never calls a joint safe. Room for a tool is a separate check: [Can a socket reach it?](topic:check-assembly#can-a-socket-reach-it)

### What you get

Each screw, washer and nut is an ordinary part of the assembly, with its designation as its part number and steel as its material, so they appear in the parts list. Two washers of one size share one part. Rigid joints hold the washer on the face, the screw on the washer, the far washer on the far face and the nut on its washer. Metric screws carry a drawn thread, so {{ui:Clash}} reads a screw in a tapped hole as a threaded fit.

A joint places a part only when a chain of joints reaches the grounded part. If the plates themselves are not joined, the fastener parts stay where they were put, and moving a loose plate by hand leaves them behind. Join the plates first.

A single stack is placed once (for a set that follows its holes, see below). If you later change a plate's thickness or a hole's size, the sizes and the length do not change by themselves: remove the fastener parts and fasten the hole again. A hole that already has a fastener from this tool is not filled a second time.

### Torque, preload and thread engagement

Select a screw that Fasten placed. Its card shows **Class**, **Thread condition** and **Preload share**, then **Preload**, **Torque** and, in a tapped hole, **Thread engagement**. The line under the rows says: from textbook formulas; not a design check of the joint.

- **Class.** Metric: 4.6, 8.8 (the default), 10.9, 12.9. Tensile strength is the first number × 100 MPa; yield is tensile × the second number / 10. Stainless A2-70 and A4-80 give only tensile strength (the number in tens of MPa): no yield rule is stated, so no preload or torque is worked out for them. Inch screws offer SAE grade 5 (the default) and 8 with their common published tensile and proof; check inch results against your standard.
- **Preload** = share × proof × stress area. The stress area is π/4 × (d − 0.9382 × P)², with the diameter and pitch of the size table. Proof is taken as 0.9 × yield (an approximation). The share starts at 0.75; you can set 0.5 to 0.9. An M8 8.8 screw: 0.75 × 0.9 × 640 MPa × 36.6 mm² = 15.8 kN.
- **Torque** = K × d × preload, with K 0.20 dry, 0.15 oiled, 0.12 coated or with paste. The card also shows the range of a hand wrench, 25 percent either way. The condition is yours to choose; real friction varies more than the textbook value.
- **Thread engagement** (tapped hole only; a through hole with a nut has no row, the nut is taken as matched to the screw). The length so the screw breaks before the thread strips: the larger of the lengths for the screw's thread and for the tapped part's thread, never under 0.8 × the diameter, with simplified shear areas (external 0.5π(d − 0.64952 P) per length, internal 0.5π d) and shear strength 0.6 × tensile for the screw and 0.6 × yield for the tapped part's material. The card compares it with the length engaged now and warns when it is short, by how much. If the tapped part has no material (or one without a yield value) the card asks you for steel, aluminium or plastic; those use the Simulation material rows.
- A part's class, condition and share are kept in the screw's part, so every copy of that screw shares them; for a set the card shows the worst screw. They are saved in the assembly file; a file without them opens as 8.8 (SAE 5 for inch), dry, share 0.75.
- The parts list shows **Class**, **Torque (N m)** and **Engagement ok** for these screws, and so does its CSV.

Not covered: loads in use, fatigue, gaskets, inserts, hole clearance, thread tolerance and the variation of friction. Use the numbers as a starting point, not a verdict.

## Find hole stacks

This is in the lab build. {{ui:Find hole stacks}} lists every set of holes lined up through two or more parts, so you can see which bolted places still have nothing in them.

1. Open an assembly.
2. Choose {{ui:Find hole stacks}} in the Assembly group of the toolbar, or type its name in the command search.
3. Click the parts in a row to see where its holes are.
4. Choose {{ui:Fasten}} on a row that says {{ui:Not fastened}}, check what the window will place, and choose {{ui:Place them}}.

Each row gives:

- the **parts** the holes go through, head side first;
- the **hole** size in each (with a counterbore's diameter, or the thread of a tapped hole);
- the **grip**: the thickness a screw clamps, from the seat of the head to the far face, or to the tapped part;
- the **fastener**: {{ui:Not fastened}}, the screw with its washers and nut, or "No screw" when only a washer or nut is there.

Click the parts in a row to draw its holes through the model. {{ui:Fasten}} on the row opens the same window as above, already on those holes. The list is read again after every change.

The parts of a stack must touch (within 0.01 mm): a gap ends it. Holes that miss each other by up to 1 mm are listed as **off by** that distance, and {{ui:Fasten}} waits until you line them up. Holes further apart, or tilted against each other, are not paired.

A screw, washer or nut is one when you marked it, when PartCraft placed it, or when its shape says so (see [Find fasteners](topic:check-assembly#find-fasteners)). A part that only has the shape of a washer or nut counts as a clamped part unless a screw of its size goes through it.

A part that is only a triangle mesh (an STL, OBJ or 3MF import) is listed under {{ui:Not checked}}: its holes are flat facets, and PartCraft cannot tell them from the rest. Round holes you added to it yourself are still read. A part from a STEP file that keeps its surfaces does not count as a mesh. A part that is unloaded or not built is listed there too.

The list looks for holes that run from one part into another, not between the bodies inside one part. It only reads: it changes no setting and saves nothing in the file, and it does not judge whether a joint is strong enough.

### Try it: two plates

1. Make a plate with four 8.4 mm holes and save it. In an assembly, insert it twice and join the two so that one lies on the other with the holes in line.
2. Choose {{ui:Find hole stacks}}. It lists four stacks, each {{ui:Not fastened}}.
3. Choose {{ui:Fasten}} on the first row and then {{ui:Place them}}. That row now reads as fastened and names the parts in it.
4. Press {{key:Mod+Z}}, then set the joint's {{ui:Offset X (mm)}} to 0.3. The four stacks are listed as off by 0.3 mm, and {{ui:Fasten}} waits until the holes line up again.

## Fasten all matching holes

To repeat a part that is not a fastener (a pin, a bush, a bracket) on matching holes, see [Repeat a joined part on matching holes](topic:build-assembly#repeat-a-joined-part-on-matching-holes).

For a worked example with pictures, see [Lay clips along a rail, mirror a part and bolt a flange](topic:repeat-mirror-bolt).

Tick **All matching holes** in the Fasten window to fill, in one step, every hole that goes with the one you clicked:

- the holes made by the same feature or its pattern (a bolt circle, a row of holes), or, when the clicked hole was made on its own, every hole of the same size and shape that opens on the same face.

The window says how many it found, marks them in the view and lists what each one gets. Each hole is measured by itself, so a hole over a thicker part gets a longer screw. Untick any hole you want left empty. A hole that cannot be fastened says why. Then choose {{ui:Place them}}.

The fasteners are one **set** that follows the holes. Change the pattern from 8 holes to 6 and six sets remain; change a plate's thickness and the lengths are chosen again. Select the part with the holes to see the set, tick or untick holes, choose {{ui:Break the set}} or {{ui:Delete the fasteners}}.

- The fasteners of a set have no joints. They move with the part that has the holes, and cannot be moved or mated on their own.
- {{ui:Break the set}} leaves them as plain parts, without joints, where they are. They no longer follow the holes.
- Only holes whose axes are parallel to the first one are taken.
- Removing the part with the holes removes its fasteners.

## Parts that remember how they mate

A part can remember one mate: the face it sits on, the size of the hole or shaft it belongs to, and the kind of joint. The memory is saved in the part, so it comes with the part's file into any assembly.

### Which parts already know

Parts from {{ui:Standard part}} know:

- a **screw or bolt** goes into a hole for which it is the largest size in its table that fits, or into a tapped hole of its own thread;
- a **washer** goes onto such a hole;
- a **nut** goes onto a shaft of its thread's diameter;
- a **ball bearing** goes onto a shaft of its bore, with a revolute joint.

### Teach your own part

1. Join the part once with {{ui:Joint}} (rigid, revolute or cylindrical), centered on the hole or shaft.
2. Select the joint and choose {{ui:Remember this on}} followed by the part's name.

A joint that ends on a [connector](topic:connectors) cannot be remembered this way; the button is not offered for it.

The part now accepts a hole or shaft within 0.05 mm of that diameter. Select the part to change {{ui:Smallest diameter (mm)}} and {{ui:Largest diameter (mm)}}, or to choose {{ui:Forget how it mates}}. Save the part from {{ui:Edit part}} to keep the memory in its own file.

### Snap it into place

A part that remembers snaps only while no joint holds it, and only to a free place: a hole of an accepted size with a flat face round its opening, or a shaft of an accepted size standing on a shoulder.

- **Insert it** with {{ui:Insert}} or {{ui:Add copy}}, then click the part it belongs to, near the hole or shaft. {{key:Esc}} leaves it where it is.
- **Drag it** with {{ui:Drag to move}} and let go near a matching place. Near means within the part's own size, and at least 15 mm. Typed moves do not snap.
- **Drop its file** from your computer onto a part in the 3D view. It comes in and snaps there. A part file without a memory, or one dropped anywhere else, opens as it always did.
- **From its panel**, choose {{ui:Snap to the nearest}} or {{ui:Click where it goes}}.

Snapping makes an ordinary joint that you can change or remove. A drag and its snap are one step to undo.

An assembly that uses either tool is saved as version 8, and one with a set of fasteners on matching holes as version 12. Earlier PartCraft versions refuse to open it instead of losing the information.

## Mount a part on a frame member

A bracket or a plate sits on a tube of a frame. {{ui:Mount on this part}} cuts the holes of the bracket in the tube under it and fastens each one, in one step.

1. Put the part on the member with {{ui:Place a part on a face…}} (or any way that leaves a flat face of the part against a flat face of the member).
2. Select the part and choose {{ui:Mount on this part}} in the {{ui:Assembly}} tab, or right-click the part and choose it there. Nothing is moved.
3. Choose {{ui:Holes}}: {{ui:Through}} cuts every wall of the member under each hole (both walls of a tube) and places a screw with washers and a nut in each; {{ui:One wall}} cuts the first wall only.
4. Choose {{ui:Hole diameter}} ({{ui:As the part's holes}} or a typed one) and whether {{ui:Screws}} are placed. The screw series, kind and washers are the ones of {{ui:Fasten a hole}}. The window counts the holes and screws before you press {{ui:Mount}}.

The count and the result line say how many holes were cut and how many screws were placed. {{ui:Mount}} is one step to undo. The holes follow the part: slide it along the member and the holes and screws are under it again, and the old places are whole. {{ui:Remove mount}} in the part's panel takes the holes and screws away and leaves the part placed.

Good to know:

- The holes are a cut made in the assembly only ([assembly cuts](topic:fasten-and-snap)); the member's own part file is never changed.
- With {{ui:One wall}} no screws are placed: one wall has no room for a nut, and rivet nuts and tapped threads are not made here. The result line says so.
- The screws are a group that follows the part with the holes. As with {{ui:All matching holes}} in {{ui:Fasten a hole}}, they cannot be moved by hand.
- If the part is moved off its member, the panel says its mount makes no holes there.
- Not made: socket head and countersunk screws, rivet nuts, tapped threads, and placing at the nearest end of the member. For a row or grid of mounted parts, make the copies with the component pattern first and mount each one.
- A mount adds no new file version: it ties assembly cuts and a set of screws that an older PartCraft already reads, so an older version shows the holes and screws as they are and ignores the mount.
