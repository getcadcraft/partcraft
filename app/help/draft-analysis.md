---
title: Check draft for molding and casting
summary: Color the part by its draft angle against the pull direction of a mold, see which faces release, which need more draft and which release from the other half, with each one's share of the area.
section: tasks
order: 96
keywords: draft analysis, draft, taper, mould, mold, die casting, injection moulding, pull direction, parting line, undercut, release, check draft, injection molding
---

Parts made in a mold, a die or a sand casting need **draft**: walls tilted a little so the part slides out. **Draft analysis** colors every face by how much it tilts away from the direction the mold opens (the **pull**).

## Turn it on

1. Open the {{ui:Evaluate}} tab and click {{ui:Draft analysis}} in the Inspect group. (In the classic layout, open {{ui:Views}} and choose it.)
2. Set **Pull**: the direction the mold opens, along X, Y or Z either way, or **Square to a picked face**: press {{ui:Pick a face}} and click a flat face of the part.
3. Set **Minimum draft**, in degrees: the least tilt your process needs (often 1° to 3°).

The part is colored:

| Color | Means |
|---|---|
| Green: **Positive draft** | Tilted toward the pull by at least the minimum: releases from this half of the mold |
| Ochre: **Needs draft** | Within the minimum either way, such as a vertical wall: add draft here |
| Red: **Negative draft** | Tilted away from the pull by at least the minimum: releases from the other half, or is an undercut if the part is to come out of one half |

Each class's share of the part's surface area is shown beside it. **Reverse the pull** looks from the other half of the mold: green and red swap.

Curved faces are judged point by point, so a cylinder lying across the pull shows a band that needs draft along its sides.

The colors follow the part as you change it. {{key:Esc}} or {{ui:Close}} turns the analysis off; nothing is saved in the part.

:::tip
To add draft, use the {{ui:Draft}} feature on the ochre faces (see [Sweep, loft and draft](topic:sweep-loft-draft)), then check again.
:::

To test a part against a least draft, undercuts and wall thickness in one list, with every problem marked on the part, see [Check for machining and Check for molding](topic:check-for-making).
