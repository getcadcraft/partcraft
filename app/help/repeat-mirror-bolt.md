---
title: Lay clips along a rail, mirror a part and bolt a flange
summary: A worked example for assemblies: repeat a part along a sketched curve, make its opposite hand, and fasten eight holes in one step.
section: tasks
order: 113
keywords: component pattern, pattern along a path, curve pattern, mirror component, opposite hand, left hand, right hand, all matching holes, fasten all holes, bolt circle, flange, rail, clip, assembly example
---

This example uses three assembly tools on four small parts. You end up with six clips that follow a curve on a rail, a mirrored hook and a flange with eight bolts in it. It is in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout.

## Make four parts

Build each part on the **Top** plane, give it the name shown, and save it as its own file. Sizes are in mm. See [Sketch basics](topic:sketch-basics) and [Extrude and cut](topic:extrude-and-cut) if these tools are new to you.

| Part | What to draw |
|---|---|
| Flange | A circle of radius 60 on the origin, extruded 10. On its top face, a through {{ui:Hole}} of diameter 9, 45 from the center along X. Then a circular pattern of that hole: 8 around the vertical axis |
| Rail | A rectangle from X 0, Y -40 to X 300, Y 40, extruded 4. Then a second sketch on the **Top** plane with one spline through (0, 0), (90, 30), (210, -30) and (300, 0). Leave this sketch unused: it is the path |
| Clip | A 16 by 10 rectangle centered on the origin, extruded 8 |
| Hook | A 30 by 14 rectangle centered on the origin, extruded 6. Then a circle of radius 3 at (9, 3), extruded 16 |

## Put them together

1. Open the Flange, and on the {{ui:Assembly}} tab choose {{ui:Assembly}}. The Flange is the grounded part.
2. Choose {{ui:Insert a part…}} and pick the Rail file. Then insert the Clip the same way. Each lands 20 mm to the right of what is already there.
3. Select the Clip. Under **Move by hand**, type -328 for ΔX and 4 for ΔY, and choose {{ui:Move}}. The clip now sits on the rail, where the spline starts.
4. Insert the Hook.

Insert the parts in this order, or the distance in step 3 will not match.

## Lay clips along the rail

1. Select the Clip.
2. In the right panel under **Pattern**, choose {{ui:Along a path}}.
3. Check that **Path** shows the Rail's second sketch.
4. Type 6 for the count and press {{key:Enter}}.
5. Leave **Even, over the whole path** and **Turn with the path** chosen.

Six clips run from one end of the spline to the other, each turned as the curve turns. The panel says the path is about 328 mm long. Change the spline in the Rail later and the clips follow.

## Mirror the hook

1. Select the Hook.
2. Under **Mirror**, choose {{ui:Mirror component…}}.
3. For **Mirror plane** choose the assembly XY plane (front and back), and move it 40.
4. Keep **Opposite hand (a new part)** and choose {{ui:Mirror}}.

**Hook (mirrored)** appears 80 mm from the Hook. Its peg is on the other side, and the parts list gives it a line of its own. Edit the Hook and the mirrored one changes with it.

## Bolt the flange

1. Choose {{ui:Fasten a hole}} on the {{ui:Assembly}} tab.
2. Click the Flange's top face just beside one hole.
3. Tick **All matching holes**. The window finds 8 holes and lists an M8 × 25 screw, two washers and a nut for each.
4. Choose {{ui:Place them}}.

The flange gets 8 screws, 16 washers and 8 nuts as one set. Select the Flange to see the set, untick a hole to empty it, or change the hole pattern to 6 and watch the set follow.

## Good to know

- Pattern copies, mirrored copies and the fasteners of a set are placed for you. They cannot be moved or mated on their own. Break the pattern, mirror or set to get plain parts.
- A path must be one unbroken run of a sketch in another part of the assembly.
- Fasten does not check strength, preload, torque or hole clearance classes.
- An assembly with any of these three is saved as file version 12. Earlier PartCraft versions refuse to open it instead of losing the information.
- Full details: [component patterns](topic:build-assembly#component-patterns-repeat-a-part-along-a-line-around-an-axis-or-along-a-path), [mirror a component](topic:build-assembly#mirror-a-component), [fasten all matching holes](topic:fasten-and-snap#fasten-all-matching-holes) and [parts lists](topic:assembly-bom-explode).
