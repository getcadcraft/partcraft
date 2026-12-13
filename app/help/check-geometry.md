---
title: Check geometry
summary: See what is wrong with each solid of a part, paint it in the view, and read what the repair did when a mesh file was opened.
section: tasks
order: 132
keywords: check geometry, faults, crossing faces, self intersection, folded faces, sliver, loose pieces, open edges, inside out, flipped, closed, watertight, manifold, repair report, opened file, problems list, after rebuild, stl, obj, 3mf
---

A solid can look right and still carry faults: faces that pass through each other, faces folded back over a neighbour, slivers, pieces that float free of the rest. {{ui:Check geometry…}} looks at each solid of the part and lists what it finds.

## Check a part

1. Choose {{ui:Export}}, then {{ui:Check geometry…}}, or find it with Find a command.
2. The panel lists each solid. A solid with nothing wrong reads "No faults found: closed, volume …".
3. Otherwise each line gives a count: faces that cross each other, faces folded back, slivers or faces of no area, loose pieces, pieces turned inside out, open edges, and edges shared by more than two faces. Press {{ui:Show}} on a line: those faces turn red, open edges are drawn as a thick red line, and the view turns to them.
4. Press {{ui:Esc}} or {{ui:Close}}: the colours go.

**Smallest feature** is the size under which a face counts as a sliver (its area is less than the size squared). Type a value and the lists are made again.

Only the first 2000 places of a line are painted; the count is always the whole.

## When it was opened

An STL, OBJ or 3MF file is repaired as it is opened: holes closed, faces turned the right way out, points that nearly meet joined. The report you saw in the open box is kept with the body and shown here under **When it was opened**.

A file that cannot be closed is not made into a body. The box that says so lists its openings, each with the length of its rim, and draws the rims in red.

## After each rebuild

The tick **Check bodies after each rebuild** (on by default) runs a quick part of the check on every solid after a rebuild: closed, faces the right way out, loose pieces. A solid that fails adds one line to the Problems list; click it to open Check geometry.

- The default kernel always makes closed solids, so this line should never appear on a part built from features. It is there for what comes from a file or an add-on.
- The quick check takes about a microsecond for each triangle. It is left off for a part of more than 45 000 triangles, where it would slow the rebuild; Check geometry still works on it when you ask.
- The tick is a setting of this browser. It adds no history step and changes no part.

## Not built

Heal on a body (repair a body on request with a report), bodies that stay open, and the gap check of surfaces are not built. See [What is not built yet](topic:not-built-yet).

See also [Get a part ready for 3D printing](topic:print-3d).
