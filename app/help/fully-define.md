---
title: Fully define a plate sketch in one step
summary: Sketch a rectangle and a circle, accept the five dimensions PartCraft lists, and change the width while the hole stays where it is.
section: tasks
order: 21
keywords: tutorial, fully define, auto dimension, add dimensions, constrain sketch, fully constrain, under defined, degrees of freedom, relations, straighten, imported dxf
---

A sketch that can still move may shift when you drag it or change a size. **Fully define** lists what is still missing and adds it when you accept. Here you do it on a small plate with one hole. **This is in the lab**, not in a released PartCraft yet.

## Sketch the plate

1. Choose the {{ui:Front plane}} and start a {{ui:Sketch}}.
2. Press {{key:R}}. Click the origin, then click up and to the right, about 60 × 40 mm.
3. Press {{key:C}}. Click inside the rectangle to the right of the middle, then click again about 8 mm away.

The rectangle already has its Horizontal, Vertical and Coincident relations from drawing it. It is still blue: the chip says **Under defined · 5 degrees of freedom** (the width, the height, and the circle's position and size).

## Finish the sketch and take the offer

Choose {{ui:Exit the sketch}}. A small offer appears at the bottom of the view: **Fully define this sketch?** Choose {{ui:Fully define}}. The sketch opens again with the list.

## Read the list and accept

The window shows **5 now, 0 after Accept** and five dimensions: the circle's diameter, the two sides of the rectangle, and the horizontal and vertical distances of the circle's center from the origin. Each has the size it has now, so your numbers may differ a little. Choose {{ui:Accept}}.

## Use the dimensions

The chip says **Fully defined** and the drawing turns to ink. Nothing has moved. One {{key:Mod+Z}} would take all five dimensions away again.

Double-click the width, type `80` and press {{key:Enter}}. The plate gets wider and the hole stays where it was, because its position is measured from the origin.

## More

In the classic layout the command is also under {{ui:More}} in the sketch toolbar. Relations that are only nearly true, tolerances, imported outlines and the limits are in [Fully define in one step](topic:relations-dimensions#fully-define-in-one-step). Switch the offer off in [Settings](topic:settings).
