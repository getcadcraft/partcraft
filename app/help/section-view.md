---
title: Look inside with a section view
summary: Cut the part or an assembly with a plane to see inside it, with the cut faces filled. Move the plane with a slider, cut on a flat face you click, flip which side is cut away.
section: tasks
order: 126
keywords: section, section view, cut, cutaway, cross section, clipping, inside, slice, plane, caps, hatch, assembly section, follow the view, follows the camera, view aligned, screen plane, clipping plane, facing the view, freeze
---

The **section view** cuts the model with a plane so you can see inside: holes, pockets, wall thicknesses, how parts in an assembly sit together. It works in every workspace and in an assembly. Open it from the **View** group's {{ui:Views}} menu, {{ui:Section view}}, or press {{key:X}}. A card opens at the bottom left of the view.

Only the view is cut. The part, its volume, measurements and exports stay whole, and nothing is saved in the file.

For the area and outlines of a cut as figures, use [Slice at a height](topic:measure#slice-at-a-height) in Measure.

## Cut through the middle

1. Press {{key:X}}. The part is cut by the front plane through its middle, and the cut faces are filled with a tinted color.
2. Drag the {{ui:Position}} slider, or type a distance in mm, to move the cut.
3. Choose another {{ui:Plane}}: {{ui:Front (XY)}}, {{ui:Top (XZ)}} or {{ui:Right (YZ)}}.
4. Tick {{ui:Cut away the other side}} to keep the half that was cut away instead.

## Cut on a face

1. Click {{ui:Pick a face}} on the card.
2. Click a flat face in the view. The cut starts flush with it, with the plane on that face.
3. Move the {{ui:Position}} to go deeper. The number is the distance along the face's outward direction.

## A cut that turns with the view

In the lab. Choose {{ui:Plane}} {{ui:Facing the view}} and the cut stays square to your screen: turn the view and the cut turns with it, so you always look straight at the cut face.

1. The plane first passes through the middle of the model.
2. Drag {{ui:Position}} or type a depth in mm. It is the distance from the middle of the model toward you: 5 is 5 mm nearer than the middle, -5 is 5 mm further. The slider runs from the far side of the model to the near side as you see it now.
3. Turn the view. The depth you set stays, measured along the new line of sight. Panning and zooming do not move the cut.
4. Click {{ui:Freeze}} to keep the cut where it is. The plane becomes a {{ui:Custom plane}} fixed in the model, so you can turn the view and look at it from the side. Its position is then a distance along the plane's own direction, counted from the model's zero point, and the slider moves it that way.

The near side is always the one cut away, so {{ui:Cut away the other side}} is off for this plane. After {{ui:Freeze}} you can use it again. The model view is drawn without perspective, so the cut face is square to you all over the screen.

Arcs of the cut outline picked in Measure are let go when the cut moves. Freeze the cut first to keep them while you turn the view.

## Clicks and the cut

Clicks in the view go to what is left after the cut, so you can pick a face or an edge inside the part, start a sketch on it, or measure across it. Untick {{ui:Fill the cut faces}} to see through the cut into the hollow parts.

In the lab, Measure also picks the arcs and circles of the cut outline: see [Arcs in a section cut](topic:measure#arcs-in-a-section-cut).

## Close it

Press {{key:Esc}}, press {{key:X}} again, or click {{ui:Close}}. Opening a sketch or the drawing sheet closes it too.

:::tip
For a section on the drawing sheet (hatched, with its cutting-plane line), use {{ui:Drawing}}: see [Make a drawing (PDF)](topic:drawing-pdf).
:::

## A part with several bodies: a hatch for each body

In the lab. With [Exact Solids](topic:bodies) a part can hold several bodies, for example a housing with a pressed-in bush and a pin. On the drawing sheet, with nothing selected, the panel has **Hatching and uncut bodies**:

- **A hatch of its own for each body**: tick it and every body is hatched at its own angle and spacing (45°, 135°, 30°, 120°, 60°, 150°, then wider). The hatch comes from the body, not from its place in the list, so removing a body does not change the others.
- Click a body's angle and spacing to choose its **Pattern**, angle and **Line spacing (mm)** by hand. **Automatic** puts it back.
- **Left uncut**: tick a pin and it is drawn whole in every section; the other bodies' cut faces stop at it.
- Select a section view and tick **This view has its own list** to give it its own uncut bodies.

A body has the same hatch in every section and broken-out section of the drawing, and the choices are saved with the drawing. A drawing saved before this, or opened in an older PartCraft, hatches the whole part alike. With the default kernel the part is one solid: the panel says so and a section has one hatch. A section through a body with a curved face shared with another body, and a broken-out section of such a part, are not checked yet.

