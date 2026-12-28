---
title: Try it: weld an upright to a base plate
summary: A worked example for weld beads: make a base plate and an upright as two bodies, weld the two long joints with a fillet, then change the beads to tacks.
section: tasks
order: 169
keywords: weld, weld bead, fillet weld, tack weld, welding, joint, base plate, upright, T joint, weldment example
---

You end up with an upright plate welded to a base plate, first with two continuous fillet beads and then with six tacks. It is in the lab build and needs the Exact Solids add-on. The names below are those of the PRO-cad1 Ribbon layout.

## Make the two bodies

Sizes are in mm. Switch Exact Solids on first, in the kernel menu of the status bar. See [Sketch basics](topic:sketch-basics) and [Extrude and cut](topic:extrude-and-cut) if these tools are new to you.

1. Start a new part. Sketch a 200 by 50 rectangle on the **Top** plane: choose {{ui:Rectangle}}, click one corner, type 200, press {{key:Tab}}, type 50 and press {{key:Enter}}. Exit the sketch.
2. Choose {{ui:Extrude}} and set the depth to 10. This is the base plate.
3. Click the top face of the plate and choose {{ui:Sketch on this face}}. Draw a 100 by 5 rectangle the same way, clear of the plate's edges. Exit the sketch.
4. Choose {{ui:Extrude}}, set {{ui:Operation}} to {{ui:New body}} and the depth to 50. This is the upright.

{{ui:New body}} matters: if the upright is added to the plate, there is one body and no joint to weld.

## Start the Weld tool

1. Press {{key:Ctrl+K}} to open the command search and type **weld**.
2. Choose {{ui:Weld}} (not the drawing's welding symbol).

The beads appear at once on every joint found, and the panel lists four: two of 100 mm along the sides of the upright and two of 5 mm across its ends. It says **Beads: 4. Weld length in all: 210 mm.**

A bead that touches no joint, or runs round the edge of a single body, is made with {{ui:Bead}} set to {{ui:Along a path}}: see [Bodies](topic:bodies).

To see how the welds will look, set {{ui:Process}} in the panel to {{ui:Stick}}, {{ui:Wire feed}}, {{ui:TIG}} or {{ui:Spot or tack}}: the beads get that surface. See [Bodies](topic:bodies).

## Weld only the long sides

1. In the list under {{ui:Joints}}, untick the two 5 mm joints.
2. Leave {{ui:Fillet leg (mm)}} at 4.

The panel says **Beads: 2. Weld length in all: 200 mm.** Each bead is a body of its own with a volume of 800 mm³.

## Change to tacks

1. Set {{ui:Bead}} to {{ui:Tacks}}.
2. Type 10 in {{ui:Tack length (mm)}} and 40 in {{ui:Tack pitch (mm)}}.

Three tacks are spread over each long joint, and the panel says **Tacks: 6. Total tack length: 60 mm.** Set {{ui:Bead}} back to {{ui:Continuous}} whenever you want the full beads again.

## What to try next

Change the fillet leg to 6 and watch the beads grow. The welds are worked out again at every rebuild, so they also follow when the plates change. For edge welds, the largest gap a bead may bridge and the limits, see [Weld beads](topic:bodies#weld-beads-015-in-the-lab).
