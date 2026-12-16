---
title: Tab and slot: join two flat plates
summary: Put tabs on the end of one plate and matching slots in the other, with a typed fit gap, in one step. For flat parts that are laser cut, routed or printed and pushed together.
section: tasks
order: 65
keywords: tab and slot, tab, tabs, slot, slots, mortise, tenon, finger joint, interlock, flat pack, laser cut, router, cnc, plywood, acrylic, sheet, plate, plates, joint, fit, gap, clearance, kerf, dogbone, corner relief, dxf
---

**Tab and slot** joins two flat plates that stand square to each other. One plate gets tabs on the edge that touches, the other gets slots for them; or, with the Finger joint style (below), two plates meeting at a corner interlock along the whole edge. It is one step in the history, so one Undo takes it away. It is in the lab build, for 0.15.

## Make the joint

1. Make the two plates so they touch, for example a base 3 mm thick and a wall 3 mm thick standing on it. On the default kernel plates that touch are one solid; that is expected.
2. Click a large face of **plate A**, the one that gets the tabs.
3. Hold Ctrl (⌘ on a Mac) and click the face of **plate B** that plate A stands on.
4. Choose {{ui:Tab and slot}}: on the {{ui:Features}} tab of the ribbon it is in the {{ui:Box and lid}} group (scroll the ribbon sideways if the window is narrow); in the classic layout it is under **More** in the Features group.

Three tabs are made, as long as the spaces between them, with 5 mm kept free at each end of the joint and a 0.1 mm fit gap. Change the numbers in the Properties panel.

## A worked example

A wall on a base, both 3 mm thick. First make the two plates: sketch a 60 × 40 mm rectangle on the Top plane and {{ui:Extrude}} it 3 mm. Click the top face, press {{ui:Sketch on this face}}, draw a 60 × 3 mm rectangle along the long side, about 10 mm in from one edge, and extrude it 37 mm. Then:

1. Click a large face of the wall, then hold Ctrl (⌘ on a Mac) and click the top of the base.
2. Choose {{ui:Tab and slot}}.
3. Turn the view to look from underneath. The base has three slots with the wall's tabs in them, and the panel reads: 3 tabs, each 10 mm long, on a joint 60 mm long; slots 10.2 × 3.2 mm.

Then press {{ui:Flat plates as DXF…}} for the two drawings to cut. Cutters and materials differ, so try the fit on a small test piece and change {{ui:Fit gap}} to suit before you cut the whole job.

## The settings

- {{ui:Place by}}: {{ui:Number of tabs}} spreads that many evenly between the end margins. {{ui:Spacing}} fits as many as there is room for at that pitch, centered on the joint.
- {{ui:Tab length (0 = even)}}: type a length, or leave 0 for tabs as long as the spaces (with {{ui:Spacing}}, half the spacing).
- {{ui:End margin}}: the length kept free of tabs at each end.
- {{ui:Fit gap}}: the room left on every side of a tab inside its slot. A slot is the tab length plus twice the gap, by the plate thickness plus twice the gap.
- {{ui:Corner relief diameter}}: opens the inside corners of the slots and the tab roots for a round cutter of that diameter. 0 makes square corners.

Tabs are as long as plate B is thick. When plate A gets longer, or a plate thicker, the tabs and slots follow.

## Good to know

- A joint flush with an edge of plate B makes open slots (notches).
- Up to 100 tabs on one joint, with at least 0.2 mm of material left between two slots; numbers that do not fit are refused with the reason.
- A part with this step cannot be opened by an older PartCraft.
- A hole beside a slot is allowed. A tab with no plate B under it at all is named in a warning.
- If walls meet at the joint, pick the large face of plate A: the joint is as long as that face.
- {{ui:Swap plates}} exchanges which plate gets the tabs.
- The step says so plainly when the plates do not touch, are not flat, or do not stand square.
- Plates at other angles, and curved plates, are not built.

## Finger joint

Use this where two plates meet at a corner, standing square, and should interlock along the whole edge. The plates can be drawn overlapping at the corner, or with one standing on the other or against it, flush with its edge: the result is the same.

1. Click a large face of one plate, then hold Ctrl (⌘ on a Mac) and click a large face of the other. Choose {{ui:Tab and slot}}.
2. In the Properties panel set {{ui:Style}} to {{ui:Finger joint}}.
3. Set {{ui:Number of fingers}}, for example 5.

The corner is split along its length into equal fingers, which go to plate A and plate B in turn, starting with plate A at one end. No margin is left at the ends. With 5 fingers, plate A gets 3 and plate B gets 2. {{ui:Swap plates}} gives the first finger to the other plate.

For example, make a base and a wall as in the worked example above, but draw the wall's 60 × 3 mm rectangle flush with one long edge of the base. Pick a large face of the wall and the top of the base, and set 5 fingers with the 0.1 mm fit gap: each finger's place is 12 mm long on a corner 60 mm long, plate A gets 3 fingers and plate B 2, and each plate's flat DXF is one outline with its own fingers.

- {{ui:Place by}}: {{ui:Number of fingers}} (odd or even, from 2), or {{ui:Finger width}}, which makes the whole number of equal fingers nearest to the width you type.
- {{ui:Fit gap}}: the room left between the facing sides. Each finger is the gap narrower than its place, and each notch is the gap wider and deeper. With a gap above 0 the two plates are two separate pieces; with 0 they touch.
- The fit gap is not the kerf, the width of the cut your laser or router takes away. Allow for the kerf in the cutting settings, and try a small test piece.
- {{ui:Corner relief diameter}} opens the inside corners of the notches for a round cutter.
- The finger joint is refused, with the reason, when the plates do not stand square, are not flat, do not meet at a corner (one stands in the middle of the other, or they do not touch), are not flush at the corner, do not end together along the edge, or are asked for more fingers than suit their thickness: a finger is at least half as wide as the thinner plate is thick.
- One joint is one corner. Plates at other angles and whole boxes in one step are not built.

## One flat drawing per plate

{{ui:Flat plates as DXF…}} in the Properties panel (or Export, Flat parts as DXF) writes one DXF for each plate, with its tabs or slots, zipped with a list of parts. Plates that are not part of a Tab and slot step are not in that zip. See [Cut flat parts with a laser](topic:laser-cutting).
