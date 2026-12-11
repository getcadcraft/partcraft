---
title: Try it: place stops on a plate and fill a grid
summary: A worked example for assemblies: see a part on a face before you click, then fill a grid of positions on the same face in one step.
section: tasks
order: 114
keywords: place a part, place on a face, preview, ghost, grid of positions, fill positions, fill all, standoffs, feet, baseboard, assembly example
---

You end up with a plate that carries fifteen small stops in five columns and three rows. You place the first one by pointing at the face, and the grid places the rest. It is in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout.

## Make two parts

Build each part on the **Top** plane, give it the name shown, and save it as its own file. Sizes are in mm. See [Sketch basics](topic:sketch-basics) and [Extrude and cut](topic:extrude-and-cut) if these tools are new to you.

| Part | What to draw |
|---|---|
| Plate | A 200 by 120 rectangle centered on the origin, extruded 10 |
| Stop | A 24 by 12 rectangle centered on the origin, extruded 8 |

## Place the first stop

1. Open the Plate, and on the {{ui:Assembly}} tab choose {{ui:Assembly}}. The Plate is the grounded part.
2. Choose {{ui:Place a part on a face…}} on the {{ui:Assembly}} tab. The **Place a part** card opens.
3. Under {{ui:Part}} choose {{ui:Part file…}} and pick the Stop file.
4. Move over the top of the plate, to its middle. A see-through stop follows the pointer, and the card says "At the face center of Plate<1>."
5. Hold {{key:Shift}} and press {{key:R}}. The stop turns 90°.
6. Click. The stop is placed, with a planar joint to the top face.

Nothing goes into the assembly before the click, so move about as long as you like.

## Lay out the grid

1. In the card, choose {{ui:Grid on a face…}}.
2. Click the top of the plate, beside the stop.
3. Type 40 for {{ui:Spacing X (mm)}} and press {{key:Tab}}. Type 40 for {{ui:Spacing Y (mm)}} and press {{key:Tab}}.
4. Read the count in the card: 5 × 3, 15 positions, 1 taken. The stop you placed holds the middle position.
5. Choose {{ui:Keep grid}}. **Grid 1** appears under **Position grids** in the tree.

## Fill the positions

1. Point at an empty position. The see-through stop jumps to it. Click to fill that one.
2. Choose {{ui:Fill all}}. Every free position takes a stop.
3. Press {{key:Esc}} to end.

The status line says how many were placed. One {{key:Mod+Z}} takes back everything {{ui:Fill all}} placed, and {{key:Mod+Y}} puts it back. The parts list counts 15 stops.

## Good to know

- The stops keep the turn you chose. Turn the preview before you choose {{ui:Fill all}} to lay them another way.
- A stop placed with a planar joint can still be dragged along the face: select it and drag. Choose {{ui:Rigid (held where placed)}} under {{ui:Joint}} first if it should not move.
- {{ui:Fill row}} fills only the row you last pointed at.
- If a face has a regular field of equal holes or pockets, {{ui:Read from the part}} takes the spacing and positions from them.
- Full details: [place a part with a preview](topic:build-assembly#place-a-part-on-a-face-with-a-preview), [a grid of positions](topic:build-assembly#a-grid-of-positions) and [parts lists](topic:assembly-bom-explode).
