---
title: Named selections
summary: Keep the faces, edges, points, bodies or parts you have selected under a name in the file, bring them back with one click, show, hide, add to them and take from them, and hand them to Fillet, Chamfer or Shell.
section: tasks
order: 97
keywords: named selection, selection set, save selection, selections list, saved selection, select again, keep selection, group of faces, set of edges, highlight, hide parts, show parts, add to selection, remove from selection, lost, fillet edges set, hole faces
---

A **named selection** is a selection you keep under a name, so you do not have to pick the same four hole faces, the same rim edges or the same two parts again. The names are listed under **Selections**, next to the feature tree (in the left panel).

## Keep a selection

1. Select what you want to keep: faces, edges and points with {{key:Ctrl}}+click (or {{key:Shift}}+click for one kind), a body with the selection filter on Bodies (see [Selection filter](topic:selection-filter)), or, in an assembly, a part.
2. Choose {{ui:Save selection…}}, type a name and press {{key:Enter}}. The name is offered as Selection 1, Selection 2 and so on; a name already used gets a number.

A set can hold one kind or a mix of faces, edges, points and bodies. In an assembly it holds parts. The row shows its name and how many it holds.

## Bring it back

- Click the row: the faces, edges, points or bodies are selected. {{key:Shift}}+click adds them to what is selected now.
- The ⋯ button (or a right click) on a row opens its menu:
  - {{ui:Highlight}} lights the members for a moment without selecting them.
  - {{ui:Show}} and {{ui:Hide}} show or hide the bodies of the set, or the parts of an assembly. Faces, edges and points cannot be hidden: the two entries are greyed, with the reason in their tooltip.
  - {{ui:Add the selection}} puts what is selected now into the set; {{ui:Remove the selection}} takes it out. Nothing is saved again, and what is in the set already is not added twice.
  - {{ui:Rename}} and {{ui:Delete}} change only the set, never the part.
- In an assembly, drag a part from the tree onto a row to add it.

Each change of a set (saving, adding, removing, renaming, deleting, Show and Hide) is one undo step. Clicking a row and Highlight are not.

## Fillet, Chamfer, Shell and the others

While a feature is asking for edges or faces, click a row: the feature takes the members of the kind it asks for (edges for Fillet and Chamfer, faces for Shell) as if you had clicked each one, in one undo step. Members it has already are not added twice. A set that holds none of the right kind says so.

## When the part changes

Faces and edges are kept the way features keep their own picks, so a set follows a rebuild: lengthen the plate and the set still finds its four holes. A member that is no longer found (its hole was deleted, say) is not guessed at. The row shows **n lost** beside the count, and the members that remain are selected. {{ui:Remove lost}} in the menu clears the lost ones. Points are kept as positions and always count as found.

When an early step changes how many faces there are, a set of faces may find other faces than before: check the selection after such a change.

## In the file

The sets are saved in the part or assembly file. A file made before this opens as it was, and an older version of PartCraft opens a file that has sets and leaves them out. Sets are not shared between files, and there are no sets made by a rule; see [Select by a rule](topic:selection-filter) for those.
