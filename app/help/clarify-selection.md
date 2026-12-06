---
title: Pick what is hidden (clarify selection)
summary: List everything under the pointer, front to back, see through the faces in front, and pick a face, edge, corner or body that is hidden behind another.
section: tasks
order: 97
keywords: clarify selection, list at the pointer, hidden face, behind, see through, transparent, pick through, overlapping, select behind, cycle selection, Shift+L
---

Some things cannot be reached with one click: the face on the far side of a part, a pocket floor behind a wall, an edge or a corner a face covers. **Clarify selection** lists everything under the pointer, front to back, makes the things in front see-through while you choose, and picks the one you want. It works the way {{ui:List at the pointer}} does in the CadCraft drawing app.

## Open the list

1. Put the pointer over the place you want to look through.
2. Press {{key:Shift+L}}, or press the left button and **hold it still for half a second**. Moving the mouse before then turns the view as usual.
3. A list opens at the pointer. Each row is one thing the pointer's line passes through, nearest first: **Face**, **Edge**, **Corner**, **Body**, and sketches or reference planes.

## Choose

- The row you are on is lit in the view. **Up** and **Down** (or {{key:Tab}} and {{key:Shift+Tab}}) move down and up the list; pointing at a row does the same.
- On any row below the first, the faces in front of it are drawn as a pale veil and left out of the solid, so you can see the face, edge or corner you are on, even though it is behind them.
- {{key:Enter}} or a click on a row picks it, exactly as clicking that thing would: the right panel shows it, and a face can start a sketch. {{key:Esc}}, or a click anywhere else, closes the list and picks nothing. The view goes back to normal either way.

## With the selection filter

The list follows the [Selection filter](topic:selection-filter). With the filter on, only the kinds you chose are listed (with **Bodies** alone, each body once). With it off, every kind under the pointer is listed; **Body** rows show only when the part has more than one body. Edges and corners that a face hides are listed too, which a plain click would never reach.

## Good to know

- It works in the model view. While a feature waits for a face or edge, in a sketch, in an assembly or in Measure, use the pick those already give you.
- Nothing is changed in the part and nothing is saved: the see-through view is only there while the list is open.
