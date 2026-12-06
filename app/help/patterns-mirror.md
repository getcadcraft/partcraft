---
title: Pattern and mirror features
summary: Repeat features in a row with Linear, round an axis with Circular, and copy features or the whole body across a plane with Mirror.
section: tasks
order: 70
keywords: skip copies, suppress instance, leave out copy, pattern, linear pattern, circular pattern, polar array, array, mirror, symmetric, copy features, bolt circle, seed, mirror body
---

Patterns and mirrors copy features you have already built. The copies are part of the history: change the original and the copies follow.

What gets copied is what the feature does: a boss pattern adds material, a cut or hole pattern removes it. Patterns can be patterned and mirrored again. An imported STEP solid can be copied too; fillets, chamfers and shells cannot.

## Linear pattern

1. Select the feature to copy in the history (for example a Hole or a Cut). With nothing selected, the last solid feature is used.
2. Choose {{ui:Linear}}. Three copies appear 20 mm apart along X.
3. In the right panel, set:

| Setting | What it does | Default |
|---|---|---|
| **Features to copy** | Tick every feature to copy. Only features above the pattern are listed | The selected feature |
| **Direction** | X axis, Y axis, Z axis, a line or centerline from any earlier sketch, the axis of a revolve, or a picked edge | X axis |
| **Spacing (mm)** | Distance between neighbors | 20 |
| **Count** | Total number, **including the original** (1 to 1000) | 3 |
| **Reverse direction** | Copies go the other way | Off |

### Use an edge as the direction

1. Click a straight edge of the part in the view. The right panel says **Edge** and shows its length.
2. Choose {{ui:Linear}}: the pattern runs along that edge.

Or select the pattern, pick an edge, and choose "Picked edge (use the one picked now)" in **Direction**. A picked edge is fixed in space: it does not follow later changes. A sketch line follows its sketch.

## A second direction (a grid)

A linear pattern can repeat in a second direction too. In its panel, give **Second direction: copies** a number above 1 (1 means none). Then choose the **Second direction** (the first direction's choices) and its **spacing**; a negative spacing goes the other way. A 3 x 2 grid has six places, the original included. Copies are numbered along the first direction and then along the second: copy 4 of a 3 x 2 grid is the first one in the second row, and the skip list below uses these numbers. It works the same on the default kernel and on Exact Solids; with **Copy bodies** on (Exact Solids) every place is a new body. A pattern with a second direction is saved as file version 8, so an older PartCraft says so instead of building one row; a pattern without it is unchanged.

## Circular pattern

1. Select the feature to copy (for example one hole near the rim of a disc).
2. Choose {{ui:Circular}}. Six copies appear equally spaced all the way round.
3. Set:

| Setting | What it does | Default |
|---|---|---|
| **Features to copy** | As for Linear | The selected feature |
| **Axis** | X, Y or Z axis, a sketch line, the axis of a revolve, or a picked edge | The last revolve's axis if there is one, else the Y axis |
| **Angle (°)** | 360 spaces the copies equally all round. Less spreads them over that angle, first and last at the ends | 360 |
| **Count** | Total number, including the original | 6 |
| **Reverse direction** | Turns the other way | Off |

The world axes pass through the origin. For a disc not centered on the origin, use a sketch centerline or a revolve's axis.

### Example: the eight bolt holes of a flange

1. Revolve the flange (see [Revolve a turned part](topic:revolve)) about the Y axis.
2. Sketch on the flange's flat top face, put one point on the bolt circle, and make a Hole.
3. With the Hole selected, choose {{ui:Circular}}. The axis is already "Axis of Revolve1".
4. Set **Count** to `8`.

## Skip single copies

A Linear or Circular pattern can leave out some of its copies, for example a bolt circle with one hole missing. Select the pattern in the history; the right panel has a **Skip copies** group. Copies are numbered from 1: copy 1 is the first copy after the original, and the last copy is **Count** minus 1. The original is the feature itself and cannot be skipped: turn that feature off instead.

There are three ways to the same list:

- **Type the numbers** in the **Skip copies** box: `2, 4-6` skips copies 2, 4, 5 and 6. Clear the box to bring every copy back. Something that is not a number or a range is refused and says so.
- **Tick a copy** in the list under it (**Copy 1**, **Copy 2** …). Ticked means skipped. The list is shown for patterns of up to 61 copies; for more, type the numbers.
- **Click copies in the view**: press the button, then click a copy in the 3D view. That copy is skipped and the page says which. Clicking the original, or anything that is not a copy of this pattern, changes nothing and says so. Press the button again to stop. To bring a copy back, untick it in the list.

What happens when you edit the pattern:

- **Spacing, angle, direction and reverse**: the numbers stay the same. Copy 3 is still copy 3, in its new place, and a skipped copy leaves a gap.
- **Count smaller**: the list is kept in the file, but only the numbers below the new count act. The panel says "Kept for later, beyond the count" for the others. Make the count larger again and the same copies are skipped again.
- **Undo** brings back the previous list, like any other change.

The skip list works the same on the mesh kernel and on Exact Solids, and is kept in the part file. A part with a skip list needs PartCraft 0.13 or later: an older version refuses the file instead of building every copy. A SolidWorks macro made from the part still builds the whole pattern (the macro report says which copies PartCraft skips). Skipping copies of a Path pattern is not built. (A pattern that copies bodies, which needs Exact Solids, also takes the list; that case is not covered by a check yet.)

## Mirror

1. Select the feature to mirror in the history, or select nothing to mirror **the whole body as built so far**.
2. Choose {{ui:Mirror}}. It mirrors across the **Right plane**.

To mirror the whole body across a face of the part instead, click that flat face first, then choose {{ui:Mirror}}. (Clicking a face clears the history selection, so this always mirrors the whole body.)

Settings in the right panel:

- **Mirror**: tick **The whole body (as built so far)**, or clear it and tick the features to copy.
- **Mirror plane**: Front plane, Top plane, Right plane, the face it uses now ("A face of Extrude1" or "A fixed plane"), or "The face picked now". To mirror chosen features across a face: select the Mirror in the history, click the face in the view, and choose "The face picked now".

Mirroring the whole body across a face doubles the part, for example a half bracket into a full one.

## Fill an outline with cells

To repeat a hole across a whole area (a vent, a grille, lightening), use {{ui:Cell grid}} instead of a pattern of one hole: it fills an outline with cells, keeps them inside a margin, and cuts them in one step. See [Cell grid](topic:cell-grid).

## Messages

- "Build a feature to copy first." or "Build a solid first." There is nothing solid to copy yet.
- "Choose the features to copy." Every **Features to copy** box is cleared.
- "Extrude2 has no solid to copy." That feature failed or is suppressed.
- "Fillet1 changes the body's edges or walls; it cannot be copied. Copy the features that make solids (extrudes, revolves, holes, imports)." Fillets, chamfers and shells cannot be patterned or mirrored; pattern first, then fillet.
- "There is no body to mirror yet."

:::note
A pattern cannot follow a sketch curve (use {{ui:Path pattern}}). Sketch patterns and mirrors are not built yet either: draw repeated sketch geometry by hand or with **Add by coordinates**.
:::
