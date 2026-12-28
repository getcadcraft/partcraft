---
title: Tool groove
summary: Cut or build the groove that a flat, ball or bull-nose tool leaves when it follows a path of lines, arcs and splines, or turn a milling operation's moves into a body. Needs Exact Solids.
section: tasks
order: 81
keywords: tool groove, swept tool, cutter path, slot along a curve, ball nose channel, bull nose, end mill, router bit, groove along a spline, cam groove, groove as a body, machined shape, tool sweep, round tube along a path
---

:::note
**Tool groove needs Exact Solids.** Switch it on in the kernel menu of the status bar. With it off, the card says so and the step is left out; the rest of the part is built.
:::

A sweep moves a drawn profile along a path. **Tool groove** moves a whole tool along it, standing upright, so the ends and corners come out as a real cutter leaves them: a flat tool leaves half round ends, a ball-end tool a round floor. It sits beside [Sweep](topic:sweep-loft-draft#sweep) in the Features group's {{ui:More}} menu.

## Make one

1. Draw the path: a sketch of lines, arcs and splines, or a [3D sketch](topic:sketch-3d). The path is where the tool's **tip** runs.
2. Choose **Tool groove**. Pick the tool from the Manufacture tool table, or choose the kind and type the diameter (and the corner radius of a bull-nose).
3. Set **Depth below the path** when the path lies on the face you cut.
4. Choose what to do with it: **Cut**, **Join**, **New body** or **Intersect**.

| Tool | What it is |
|---|---|
| Flat | An end mill: flat floor, upright walls |
| Ball-end | Round floor of half the diameter |
| Bull-nose | Flat floor with the corner radius you type |
| Plain ball | A ball with no shank, moving in space: a round tube with ball ends |

**Shank height** is how far above the tip the tool goes on upwards. Left empty it reaches past the top of the body, so the groove opens upward.

Level straight lines and level arcs are exact. A spline, a helix or a sloped arc is fitted within 0.001 mm, and the card says so. A path may cross itself or turn back.

## Groove as a body

In [Manufacture](topic:manufacture#simulate), select a milling operation and choose **Groove as a body**. The feed and arc moves and the plunges of the operation become a Tool groove step with that operation's tool, cut from the part. Fast moves are left out. An operation of more than 500 moves is refused and the number is said.

## Limits

- Passes may overlap, as in a zigzag or a pocket, with a flat, ball-end or bull-nose tool: the groove is one body, with the ridges a round tool leaves between passes.
- A plain ball's passes side by side, and a plain ball or ball-end helix of a full turn or more, may be refused: the message says the pieces did not join.
- Overlapping passes of a ball-end or bull-nose tool take longer to build than a flat end mill's: a small pocket can take a minute or more.
- The tool always stands upright (or along the axis of the setup the moves came from). A tilted tool is not built.
- A spline that bends more tightly than the tool's radius is built from many short straight pieces. It is exact to the same 0.001 mm but slow: about a minute for one such spline.
- A spline that both turns and rises then falls may be refused, as may some sharp turns or mixed level and sloping moves with a ball-end or bull-nose tool. The message says the pieces did not join.
- **Export STEP** of a flat or bull-nose groove cut into a body writes a faceted file. A ball-end cut and a New body keep their true surfaces.
- A long operation can take minutes to build (500 overlapping passes took about two minutes). **Stop** ends it.
