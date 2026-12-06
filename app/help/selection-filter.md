---
title: Selection filter
summary: Choose what the pointer can pick in a part (faces, edges, points, bodies, sketch items), turn it on with a key or the button on the view, and see what it lets through.
section: tasks
order: 96
keywords: selection filter, filter, select, pick, faces, edges, points, vertices, corners, bodies, sketch items, reference planes, hover, snap to corner, select only edges
---

Picking in the 3D view takes whatever is under the pointer: an edge when the pointer is right on one, otherwise the face. The **selection filter** limits that to the kinds you choose, so you can reach an edge on a crowded part, take a corner, or click a whole body, without the other things getting in the way. Hover and click follow the same filter: what lights up under the pointer is what a click takes.

## Turn it on

The button **Select: All** sits at the top left of the view. Click it for a menu with a check box for each kind, or press {{key:Shift+F}} to step through them one at a time: Faces, Edges, Points, Bodies, Sketch items, then back to All. {{key:Shift+Alt+F}} goes straight back to All, and so does **Pick everything (filter off)** in the menu.

While the filter is on, the button turns solid and reads **Select: Edges only** (or the kinds you chose), an outline runs round the view, and the status line says what can be picked. Nothing is remembered: a new session starts with the filter off.

## What each kind picks

| Kind | Hover and click | Right panel |
|---|---|---|
| Faces | Faces only. An edge is passed over to the face behind it | The face, as always |
| Edges | Edges only. Edges hidden behind the part are not offered | The edge, with Fillet and Chamfer |
| Points | The corners of the part, within about 10 pixels of the pointer. Corners behind the part are not offered. The corner shows as a ball | Point, with X, Y and Z in mm |
| Bodies | The whole body under the pointer lights as one. A body is a separate solid: pieces that do not touch are separate bodies (**Body 1 of 2**), pieces that touch are one. With the exact kernel's own bodies, the body keeps its name | Body, with its name and volume |
| Sketch items | Reference planes, axes, points and 3D sketches that the view shows; the base planes while you are choosing where to sketch | The feature, selected in the history |

Choose several kinds in the menu and the pointer picks any of them: Faces and Edges together give back the ordinary behavior without corners, bodies or reference items.

## In a sketch

Inside an open sketch the filter acts on the sketch, with the **Select** tool ({{key:S}}): **Points** picks only points, **Edges** only the lines, arcs, circles, splines and text, **Sketch items** everything, including dimension labels. A box drag follows the same kinds. **Faces** and **Bodies** say nothing about a sketch, so a filter of only those leaves the sketch as it was. The drawing tools (Line, Dimension, Trim and the rest) pick what they need and are not changed by the filter.

## When it steps aside

The filter stands aside while something is waiting for a click of its own, so a pick is never blocked: choosing a plane or face for a new Sketch, a feature's Pick button for faces, edges, points or axes, Measure, Section, Draft analysis, an add-on picking faces, and the assembly view. It comes back when that is done.

Nothing the filter does changes the part: it only decides what is picked. A pick made earlier stays selected when you change the filter.
