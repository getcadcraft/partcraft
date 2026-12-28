---
title: 3D finishing: parallel, scallop, waterline, radial, spiral, flat floors and blend
summary: Finish the whole model's curved surface with a ball, bull-nose or flat end mill, in parallel lines at any angle or in passes a set distance apart so the ridges between them keep the height you ask for. Waterline cuts steep walls in level lines, Radial and Spiral suit domes and bowls, and Flat floors finishes every level face. What the paths guarantee, and what they do not.
section: tasks
order: 142
keywords: radial, spokes, spiral, dome, bowl, flat floors, floor finishing, flat area, waterline, constant z, z level, level lines, steep walls, ramp, slope limit, blend, morph, between two curves, drive curves, steer, 3d finishing, finishing, parallel, raster, scallop, constant scallop, cusp, ball nose, bull nose, surface, tolerance, stepover, slope, stock to leave, drop cutter, gouge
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

## Waterline

For **steep walls**. {{ui:Waterline}} cuts level lines round the model at one height after another, top down, with a ball, bull-nose or flat end mill. It takes no picks: it works on all of the model seen from above. It follows one wall from its top to its bottom before it goes to the next one, and a wall that stands on another is finished after it.

- **Top** and **Bottom**: the heights cut lie between them. Empty means the model's highest point and its lowest.
- **Maximum step-down**: the height between two passes. Each flat floor of the model is also a height, so that a wall is cut right down to the floor it stands on.
- **Slope limit**: only the parts of a level line where the surface is at least this many degrees from level are cut. The default, 30°, leaves flat and gently sloped areas to Parallel or Scallop. 0 keeps everything.
- **Between heights**: {{ui:Step}} leads out, lifts, moves and leads in at each height. {{ui:Ramp}} goes down one step for each turn as one unbroken path, with a flat first turn and a flat last turn. Where the outline splits, merges or is open (at the model's edge, or after the slope limit), that pair of heights is cut as steps, and a note on the operation says how many.
- **Climb**, **Stock to leave** and **Tolerance** work as for the other finishing operations. **Lead-in/out radius** is the size of the quarter circle that brings the tool onto a pass and off it; it is made smaller, or left out, where there is no room.

The tool center stays over the model, so a level line that runs to the model's edge is cut as an open line and the outer walls of a block are not cut unless there is material beyond them. Undercuts stay uncut. Rough the part first. The paths follow the mesh of the model; check the output in your machine's own simulator before cutting.

**Adding it.** Switch to the Manufacture workspace, make a setup if the part has none, and press {{ui:Waterline}} among the operations. Choose the tool, set the step-down and, under {{ui:Between heights}}, {{ui:Step}} or {{ui:Ramp}}, then press {{ui:Simulate}}.

### Try it: two bosses that join

Waterline is in the lab. This shows both a ramp and the place where a ramp falls back to steps.

1. On the top plane, sketch a 60 × 36 mm rectangle centered on the origin and extrude it 4 mm.
2. On the top plane again, sketch two 10 × 10 mm squares, centered 11 mm to the left and to the right of the origin, and extrude them 12 mm.
3. In a third sketch on the top plane, draw a 12 × 10 mm rectangle centered on the origin, which joins the two squares, and extrude it 8 mm.
4. In the Manufacture workspace make a setup and press {{ui:Waterline}}. Choose the 6 mm flat end mill, set {{ui:Maximum step-down}} to 1 and {{ui:Between heights}} to {{ui:Ramp}}.
5. Press {{ui:Simulate}}. There are no gouges, and a note on the operation says that the ramp is cut as steps where the outline splits: above the web there are two walls, below it one. A warning that the pass would cut deep into uncut stock is expected here: on a real job, rough the part first.

## Radial and Spiral

For **domes and bowls**, and anything else with a middle. {{ui:Radial}} runs passes like spokes from a center; {{ui:Spiral}} runs one unbroken spiral about it. Both take no picks, follow the surface as Parallel does, and use a ball, bull-nose or flat end mill.

- **Center**: the middle of the model when the two boxes are empty. Type X and Y (measured from the work origin), or press {{ui:Pick center}} and click the model. {{ui:Use the middle of the model}} clears it.
- **Inner radius** and **Outer radius**: empty means from the center to as far as the model reaches. The tool center stays over the model, so a pass ends where the model does.
- **Stepover**: for Spiral, how much farther out each turn is. For Radial, the distance between two spokes at the outer radius. Both are a fraction of the tool diameter.
- **Angle between spokes** (Radial): type it instead of a stepover; changing the stepover empties it again. Near the center the spokes would crowd, so every second, fourth and so on starts farther out: they are never closer than a quarter of the spacing at the outer radius.
- **Start angle**, **Angle covered** and **Spoke direction** (Radial): where the first spoke is, how much of a turn is cut, and whether the tool runs out, in, or back and forth.
- **Direction** (Spiral): from the center out, or from outside in. A full circle is cut at the outer radius (and at the inner radius when there is one) so that no wedge of stock stays. **Climb** sets which way round the spiral turns.
- **Slope limit**, **Tolerance**, **Stock to leave**, **Bottom** and the heights work as for Parallel. A stepover that would make tens of thousands of spokes is refused.

## Flat floors

{{ui:Flat floors}} finishes **every flat face that looks up at the tool**, with nothing to pick: pocket floors, ledges, the tops of bosses and the top of the part. It uses a flat or bull-nose end mill (a ball would leave ridges, so it is refused).

- At a **wall** (where the part rises) the tool stays off by its radius plus **Stock to leave on walls**. At an **open side** (where the part falls away or ends) the center runs up to the edge, so the tool passes over it by half its width.
- **Stepover** is a fraction of the tool diameter (of its flat end, for a bull-nose). **Stock to leave on the floor** raises the cut by that much.
- A floor with an open side is entered from outside it. A floor with walls all round is entered down a ramp at **Ramp angle** and cut from the middle out, with the pass along the walls last.
- Floors are cut from the top down.
- A floor that is **covered from above**, or too narrow for the tool, is left out, and a note on the operation names its height. A floor that is only partly covered is finished where the tool can go, with a note.

Rough the part first. Floors are the faces that are exactly level; a gently sloped face is finished by Parallel or Scallop. The paths follow the model; check the output in your machine's own simulator before cutting.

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

- Not built: pencil and corner clean-up and projecting a curve onto the surface. The shank and holder are checked when the tool has a holder ([Tool holders](topic:manufacture#tool-holders)). Roughing and rest machining are their own operations ([3D roughing and rest machining](topic:rough-3d)); a tool that leans is [5-axis finishing](topic:multi-axis#5-axis-finishing).
- The tool center stays over the model: the paths stop at the model's edge instead of running off it, so a vertical wall right at the edge is not finished to its foot.
- Undercuts are not seen (the surface is what the tool meets from above).
- The model is the mesh from the kernel, so the paths follow the mesh (its chord tolerance is about 0.0002 of the part's diagonal), not the exact surface.
- Finishing a large model at a fine tolerance makes a long program with many short moves. Check the output in your machine's own simulator before cutting.
