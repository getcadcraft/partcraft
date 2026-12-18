---
title: 3D finishing: parallel, scallop and blend
summary: Finish the whole model's curved surface with a ball, bull-nose or flat end mill, in parallel lines at any angle or in passes a set distance apart so the ridges between them keep the height you ask for. What the paths guarantee, and what they do not.
section: tasks
order: 142
keywords: blend, morph, between two curves, drive curves, steer, 3d finishing, finishing, parallel, raster, scallop, constant scallop, cusp, ball nose, bull nose, surface, tolerance, stepover, slope, stock to leave, drop cutter, gouge
---

Three operations in Manufacture finish curved surfaces with the tool kept vertical (three axes). Parallel and Scallop take no picks: they work on all of the model that can be seen from above. [Blend](topic:finish-3d#blend) works between lines of edges you pick. Rough the part first (adaptive or pocket); a finishing pass over uncut stock warns that it would cut deep.

## Parallel

Straight lines across the model at the **angle** you set, **stepover** apart (a fraction of the tool diameter). Each line follows the surface: the tool tip is as high as it must be so that no part of the cutter goes below the model, and the line is cut finer wherever the surface bends. With **Zig-zag** on, the tool stays down between lines where it can do so safely (checked along the move); otherwise it lifts.

- **Tolerance**: how far a straight piece of a line may be from the true tip height (half of it is used as the limit at the middle of each piece). Default 0.01 mm.
- **Only where the surface is at least … and at most … (°)**: finish only shallow areas or only steep ones. Where the surface is outside the range the line is left out and the tool lifts.
- **Stock to leave**: the model offset by that distance (the cutter grown by it: exact for ball and bull-nose tools; a flat tool leaves at least that much).
- **Bottom**: nothing is cut below this z.

## Scallop

Passes that keep a constant distance over the surface from each other, so the ridge (the scallop) left between two neighboring passes has the **height** you ask for. The distance follows from the height and the ball's radius: s = 2·√(2·R·h − h²), for example about 0.69 mm between passes for a Ø6 ball and a 0.02 mm ridge. A bull-nose tool uses its corner radius. A flat end mill is refused: it has no ridge to size.

The passes start **from the model's edge, going in** or **from its top, going down**. They are contours of the distance over the surface (not of height), so on a slope they are close in plan and on a flat they are wide apart. The distance is measured on a grid over the surface and is good to about 1 %; the ridge height is exact where the surface is flat or gently curved and approximate where it curves quickly. **Climb** keeps the higher side of the surface on the cutter's right.

## Blend

Passes that turn gradually from the shape of one line of edges into the shape of another. Use it on a fillet, on a face between two edges that are not parallel, or on a band between two loops, where straight parallel lines would cross the shape at a changing angle.

**Adding a Blend.** In the Manufacture workspace choose {{ui:Blend}} among the operations. In the Ribbon layout, add a first operation such as {{ui:Parallel finishing}}, choose {{ui:Blend}} under {{ui:New operation after…}} and delete the first one if you do not want it.

**Picking the lines.** With the Blend selected, click the edges of the first line and then of the last. {{ui:Alt}}-click an edge to take the tangent chain it belongs to, or use {{ui:Add the chain}}. Edges that meet end to end make one line. A third line, or more, steers the passes: each picked line is itself a pass. A newly picked line goes to the end of the list, so move it up to put it **in between**. The {{ui:Lines}} list shows them in the order they are blended (first, in between, last) with their lengths; the up and down buttons change the order, and {{ui:Reverse}} runs one line the other way. Lines are turned to run the same way by themselves, so a warning that passes cross means a Reverse tick that should not be there.

- **Passes run along the lines** (on): from the first line to the last, each a mix of the two lines round it. Off: the passes run across, from the first line through the others to the last.
- **Stepover**: the widest distance between neighboring passes, a fraction of the tool diameter. Between two lines the number of passes is the widest gap divided by it, rounded up.
- **Zig-zag**, **Tolerance**, **Stock to leave**, **Bottom** and the heights work as for Parallel. The tools are ball, bull-nose and flat end mills.
- Two closed loops give closed passes between them. One open and one closed line is refused.

The stepover is measured **seen from the tool** (in the XY plane), as for Parallel: on a steep flank the passes are farther apart along the surface, and no ridge height is promised. Lines that lie one above the other (a vertical wall) have no width there and are refused. A pass that leaves the model is cut short and a warning counts them. A Blend makes at most 2000 passes and says so when more would be needed. A line is matched to the next by the share of its length, so lines of very different shape can give passes that bunch or fold: add a line in between. Not done: picking sketch curves, holding a set angle to a curve, and scallop-height spacing. Check the output in your machine's own simulator before cutting.

### Try it: finish a fillet

Blend is in the lab. This takes a block and finishes its rounded edge.

1. Make the block: sketch a 40 × 60 mm rectangle on the top plane, extrude it 20 mm, and fillet one of the 60 mm top edges with a radius of 15 mm.
2. Switch to the Manufacture workspace, make a setup and add a Blend (see above). Keep the 6 mm ball end mill.
3. Click the upper edge of the fillet, then the lower one. {{ui:Geometry}} reads 2 edges.
4. Stop picking and look at {{ui:Lines}}: the upper edge is {{ui:First}}, the lower one {{ui:Last}}, both 60 mm.
5. Press {{ui:Simulate}}. The passes run the length of the fillet, evenly spaced over it, and the simulation reports no gouges. A warning that the pass would cut deep into uncut stock is expected here: on a real job, rough the part first.
6. Turn off {{ui:Passes run along the lines (off: across them)}} and simulate again: the passes now run from the upper edge down to the lower one.

## How good the paths are

What the tests check, with closed forms or an independent brute-force search of the cutter's footprint:

- The tip height under the tool is exact for a ball, bull-nose and flat tool on faces, edges and corners of the mesh, and never above the true height; for parallel lines the path stays within the tolerance of it, with no gouge deeper than that.
- Path lengths on a tilted plane agree with the closed form; scallop passes on a plane are the asked distance apart and the ridge between them comes out at the height asked.
- The stock simulation shows no gouge after a pass and shows the ridges that remain.

What these paths are not: they are basic finishing passes, not the whole of what a production system offers.

- Not built: waterline (constant z) finishing, pencil and corner clean-up, radial and spiral passes, projecting a curve onto the surface, flat-area detection. The shank and holder are checked when the tool has a holder ([Tool holders](topic:manufacture#tool-holders)). Roughing and rest machining are their own operations ([3D roughing and rest machining](topic:rough-3d)); a tool that leans is [5-axis finishing](topic:multi-axis#5-axis-finishing).
- The tool center stays over the model: the paths stop at the model's edge instead of running off it, so a vertical wall right at the edge is not finished to its foot.
- Undercuts are not seen (the surface is what the tool meets from above).
- The model is the mesh from the kernel, so the paths follow the mesh (its chord tolerance is about 0.0002 of the part's diagonal), not the exact surface.
- Finishing a large model at a fine tolerance makes a long program with many short moves. Check the output in your machine's own simulator before cutting.
