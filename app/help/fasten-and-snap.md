---
title: Fasten a hole, and parts that snap into place
summary: Pick a hole in an assembly and place the screw, washers and nut sized to it and to the parts it goes through; make a part remember how it mates so that it snaps there when you drop it.
section: tasks
order: 111
keywords: fasten, fastener, fastener stack, bolt, screw, washer, nut, bolted joint, hole, tapped hole, counterbore, grip, screw length, snap, smart part, mate reference, placement rule, bearing on shaft, drag and drop
---

Both tools work in an [assembly](topic:build-assembly). They use the mesh kernel, which is the kernel PartCraft ships with.

## Fasten a hole

1. Choose {{ui:Fasten}} in the toolbar.
2. Click the flat face beside a hole, on the side where the screw's head goes. You can also click the hole's wall: the head then goes on the side you are looking from.
3. The window shows what it measured and what it will place. Change anything, then choose {{ui:Place them}}.

One {{key:Mod+Z}} takes all the new parts out again. {{key:Esc}} stops the tool before you click.

### What it measures

PartCraft measures along the hole's center line, just outside the hole's edge. The parts there that touch each other, one after the other (within 0.01 mm), are the stack. The window lists them, head side first, with the thickness of each and the total that is clamped.

- A **counterbore** seats the head on its floor. The window gives the counterbore's diameter and says when it is too narrow for the head and washer. Room for a wrench or socket is not checked.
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

**PartCraft does not check** strength, preload, torque, hole clearance classes, the thread engagement a material needs, or tool access. Check those yourself.

### What you get

Each screw, washer and nut is an ordinary part of the assembly, with its designation as its part number and steel as its material, so they appear in the parts list. Two washers of one size share one part. Rigid joints hold the washer on the face, the screw on the washer, the far washer on the far face and the nut on its washer. Metric screws carry a drawn thread, so {{ui:Clash}} reads a screw in a tapped hole as a threaded fit.

A joint places a part only when a chain of joints reaches the grounded part. If the plates themselves are not joined, the fastener parts stay where they were put, and moving a loose plate by hand leaves them behind. Join the plates first.

The stack is placed once. If you later change a plate's thickness or a hole's size, the sizes and the length do not change by themselves: remove the fastener parts and fasten the hole again. A hole that already has a fastener from this tool is not filled a second time.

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

The part now accepts a hole or shaft within 0.05 mm of that diameter. Select the part to change {{ui:Smallest diameter (mm)}} and {{ui:Largest diameter (mm)}}, or to choose {{ui:Forget how it mates}}. Save the part from {{ui:Edit part}} to keep the memory in its own file.

### Snap it into place

A part that remembers snaps only while no joint holds it, and only to a free place: a hole of an accepted size with a flat face round its opening, or a shaft of an accepted size standing on a shoulder.

- **Insert it** with {{ui:Insert}} or {{ui:Add copy}}, then click the part it belongs to, near the hole or shaft. {{key:Esc}} leaves it where it is.
- **Drag it** with {{ui:Drag to move}} and let go near a matching place. Near means within the part's own size, and at least 15 mm. Typed moves do not snap.
- **Drop its file** from your computer onto a part in the 3D view. It comes in and snaps there. A part file without a memory, or one dropped anywhere else, opens as it always did.
- **From its panel**, choose {{ui:Snap to the nearest}} or {{ui:Click where it goes}}.

Snapping makes an ordinary joint that you can change or remove. A drag and its snap are one step to undo.

An assembly that uses either tool is saved as version 8. Earlier PartCraft versions refuse to open it instead of losing the information.
