---
title: Shape the edge of a board with a router bit
summary: Round the four top edges of a board as a router bit would, change the shape and depth of the cut, and keep a bit of your own in the tool library.
section: tasks
order: 86
keywords: edge profile, router bit, routed edge, round-over, roundover, cove, ogee, Roman ogee, bead, rabbet, rebate, chamfer, V-groove, woodworking, furniture, table top, edge moulding, tool library
---

**Edge profile** cuts straight edges the way a router bit would, so a table top or a shelf gets the edge your own bit leaves. It is in the lab build. You end up with a board whose four top edges are profiled and mitered at the corners, and a bit of your own in the tool library.

The ribbon names here are those of the PRO-cad1 Ribbon layout. In other layouts, choose {{ui:Edge profile}} from the More list of the Features tools.

## Make the board

1. In a new part, open the **Features** tab and choose {{ui:Box}} in the Ready shapes group.
2. In Properties, type 200 for the length, 100 for the width and 18 for the height.

## Cut the top edges

1. On the **Features** tab, open the More list of the Dress-up group and choose {{ui:Edge profile}}. The status bar asks for edges.
2. Hold {{key:Alt}} and click the top face. All four of its straight edges are picked, and the material that will be cut away is shaded.
3. Look at **Router bit** in Properties. It starts on Round-over 6; leave it for now.
4. Choose {{ui:Done picking}}. The four edges are rounded, and the profiles meet in a miter at each corner.

## Change the shape

1. With the Edge profile step selected, choose **Ogee 4 + 4** in **Router bit**. The edge takes the S shape, and the small drawing in Properties shows the section across the edge.
2. Look at **Profile depth (mm)**. It reads 8, the full height of this bit.
3. Type 5 and press {{key:Enter}}. The bit is raised, so less is cut and a flat is left on the side of the board.
4. Type 10 and press {{key:Enter}}. The bit goes deeper and cuts a step into the top face.
5. Type 8 again to go back to the full profile.

## Add a bit of your own

1. Switch to the {{ui:Manufacture}} workspace. In a new part, choose {{ui:New setup}} first.
2. Open the {{ui:Tools}} tab and find **Router bits (profile)**.
3. Choose the shape **Round-over** and then {{ui:Add router bit}}.
4. Type 8 for the radius and `My 8 round` for the name.
5. Go back to the Design workspace, select the Edge profile step and choose **My 8 round** in **Router bit**.

The part keeps its own copy of the bit. Changing or deleting the bit in the library later does not change this board.

## Outward: a foot or a brim

Tick **Outward (add a foot or brim)** and the step adds material along the picked edges instead of cutting it. The shape list then holds **Cove** and **Wedge** only, the router bit list and **Profile depth** are not used.

1. Make a box 60 × 40 × 30 and choose {{ui:Edge profile}}. Hold {{key:Alt}} and click the bottom face to pick its four edges.
2. Tick **Outward (add a foot or brim)**, choose **Cove** and type a radius of 5. The box stands on a foot 70 × 50 that sweeps up into the walls in a concave round, mitered at the four corners.
3. Choose **Wedge** and a height of 5 for a 45 degree slope instead (the angle at the base is typed too). Pick the top edges for a brim.

The bottom face grows by the width of the foot and keeps its name, so later steps can still pick it. On one picked edge the foot ends square; where two picked edges meet the sweeps are cut to a miter, outside corners and inside corners alike. **Base rides on the other face** turns the foot into a collar on the wall. An inside (concave) edge is refused: there is no outside to add to, use Fillet there. A file with Outward is refused by an older PartCraft, which would cut the edge instead.

## Good to know

- Edge profile takes straight edges between flat faces. Curved edges are not built yet, and an inside corner edge is refused.
- A bit that reaches further than a face is wide, or deeper than the other face, is refused and the message names the edge. Pick a smaller bit or less depth.
- The bit's base rides on the larger of the two faces at each edge. Tick **Base rides on the other face** to turn it round.
- The bits are kept in this browser. {{ui:Export tools…}} and {{ui:Import tools…}} move them to another one.
- The bits shape the model. No toolpath is made for them yet.
- Every size and every message is in [Round, bevel and hollow](topic:fillet-chamfer-shell#edge-profile-the-cut-of-a-router-bit). The list of bits is in [The tool library](topic:tool-library#router-bits).
