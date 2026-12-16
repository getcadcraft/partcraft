---
title: Merge faces: remove the seam between faces in one plane
summary: Touching flat faces that lie in one plane become one face, so the seam line goes and a sketch on the face covers all of it. Picked faces, every seam of a body, or every seam of the part. A step in the history.
section: tasks
order: 72
keywords: merge faces, combine faces, remove seam, remove edge line, split face, coplanar, one face, imported solid, step, clean up
---

A flat side of a part can carry a **seam**: two faces in one plane with a line between them, for instance where two boxes meet or in a file from another program. **Merge faces** makes them one face. The seam line goes, the face takes a sketch as one, and the shape of the solid does not change.

## Worked example

1. Start a part and add two boxes side by side with the same height (**More**, Ready shapes, {{ui:Box}}): one 30 long, one 10 long placed 30 along.
2. Click one top face and Shift-click the other, then open **More** in the Features group and choose {{ui:Merge faces}}. You can also right click a face and choose it from the menu.
3. The line on the top is gone. Click the top and choose **Extrude from it**: the sketch takes the whole outline.
4. One Undo brings the seam back.

## Which faces it takes

| You picked | What is merged |
|---|---|
| Two or more faces | Those faces, where they lie in one plane and touch along an edge |
| One face | Every such group on the body that face belongs to |
| Nothing | Every such group on the part |

The checkbox **Every flat seam** in Properties switches between the picked faces and all the seams.

## What follows and what is refused

- The merged face keeps the name of its largest piece. A later step that pointed at one of the other names finds the merged face.
- Refused in words: faces in different planes, faces in one plane that do not touch along an edge, and curved faces.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.
