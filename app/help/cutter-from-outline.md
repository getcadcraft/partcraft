---
title: Cutter from outline: a printable cutter round a sketched shape
summary: Draw a closed shape in a sketch and get a cutter with a thin wall, a sharp lower edge and a flat rim to press on. Shapes inside the outline, like the eyes of a face, are tied to the outside with bridges so the cutter is one piece.
section: tasks
order: 65
keywords: cutter, cookie, cookie cutter, outline, sketch, rim, wall, edge, bridge, island, stencil, face, star, print, 3d print, clay, dough
---

**Cutter from outline** turns the closed outlines of a sketch into a cutter you can print: a thin wall along the outline with a sharp edge at the top, standing on a flat rim you press on. It is under **More** in the Features group, next to Box and lid.

## Steps

1. Draw a closed outline in a sketch: a circle, a polygon, a spline shape or text. Shapes drawn **inside** it count as inner outlines (the eyes of a face).
2. Choose {{ui:Cutter from outline}}. It takes the sketch you are editing, the one selected, or else the newest one with a closed outline.
3. Set the sizes under the panel and read the overall size, the cutting length (the total length of all the outlines), the volume and whether the cutter is one piece.

## The sizes

- **Wall height** is measured above the rim. **Wall** is its thickness. **Edge thickness** is how thin it gets at the top, and **Edge taper length** is how far down from the top the wall narrows to it. The narrowing is built in thin steps, none thinner than the edge thickness.
- **Rim width** and **Rim thickness** make the flat ring the wall stands on. The rim must be at least as wide as the wall.
- **Wall lies**: **Outside the outline** puts the cutting edge on the outline and the wall outside it, so a 60 mm circle cuts a 60 mm disc. **Inside the outline** puts the wall inside, the outer face on the outline. **Centered on the outline** runs the outline down the middle of the wall.

The rim lies on the sketch's plane and the wall stands on it, so a cutter sketched on the Top plane prints rim down with no supports.

## Bridges for inner shapes

A cutter with an inner outline (the eye of a face) would drop that piece, because its wall and rim are not joined to the rest. The cutter ties each inner outline to the rim round it with flat bars at rim level, **Bridge width** wide. **Bridges per inner outline** (0 to 12) makes them for you, from the nearest point of the inner outline across to the outline round it, spread evenly round it.

- **Click the rim** beside an inner outline to add a bridge there. It appears as a marker and is listed under the panel.
- **Drag a marker** (the blue ones, placed by hand) along the outline to move it. A drag is one undo step. **Remove** takes one away.
- If an inner outline has no bridge at all, or a bridge does not reach the rim round it, the cutter is refused and the message names the outline.

## Refused in words

An open outline (the message says where the gap is), an outline that crosses itself or another, an outline inside an inner outline, an edge thicker than the wall, a rim narrower than the wall, an inner outline with no bridge, and a wall or rim thicker than half the narrowest place of an outline: the message names the outline, the place and how thick it may be.

## Good to know

- The cutter follows the sketch: edit the sketch, or drive the sizes from a parameter, and the cutter is built again. It can be suppressed like any feature.
- Round outlines are built from facets (the Curves setting), so volumes are a little under the exact value (a 60 mm circle, 0.05 percent).
- The cutter has named faces for the underside of the rim, the top of the rim and the top of the cutting edge. The sides of the wall and of the bridges are not named.
- Corners sharper than 60 degrees come out square-cut on the wall's outer side, and very sharp corners at a thin wall have not been tried.
- A real print, the Exact Solids setting (the standard kernel builds the part and shows it as a fallback) and the Studio windows have not been tried.
- An outline in an SVG file can be brought into the sketch with {{ui:More}} › {{ui:SVG, PDF, EPS or STEP curves}} (see [SVG drawings, STEP curves, airfoils and formula curves](topic:sketch-from)). Making a cutter from an SVG outline has not been tried.

Not built: a stamp plate with raised detail, and a handle.

See also [Box and lid](topic:box-and-lid), [Sketch text](topic:sketch-text) and [Printing in 3D](topic:print-3d).
