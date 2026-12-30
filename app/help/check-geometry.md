---
title: Check geometry
summary: See what is wrong with each solid of a part and where its surfaces leave gaps, paint it in the view, and read what the repair did when a mesh file was opened.
section: tasks
order: 132
keywords: surfaces, gaps, gap check, free edges, join surfaces, alongside, overlap, heal, repair a body, check geometry, faults, crossing faces, self intersection, folded faces, sliver, loose pieces, open edges, inside out, flipped, closed, watertight, manifold, repair report, opened file, problems list, after rebuild, stl, obj, 3mf
---

A solid can look right and still carry faults: faces that pass through each other, faces folded back over a neighbour, slivers, pieces that float free of the rest. {{ui:Check geometry…}} looks at each solid of the part and lists what it finds.

## Check a part

1. Choose {{ui:Export}}, then {{ui:Check geometry…}}, or find it with Find a command.
2. The panel lists each solid. A solid with nothing wrong reads "No faults found: closed, volume …".
3. Otherwise each line gives a count: faces that cross each other, faces folded back, slivers or faces of no area, loose pieces, pieces turned inside out, open edges, and edges shared by more than two faces. Press {{ui:Show}} on a line: those faces turn red, open edges are drawn as a thick red line, and the view turns to them.
4. Press {{ui:Esc}} or {{ui:Close}}: the colours go.

**Smallest feature** is the size under which a face counts as a sliver (its area is less than the size squared). Type a value and the lists are made again.

Only the first 2000 places of a line are painted; the count is always the whole.

## Surfaces and gaps

Surfaces drawn in the Surfaces workspace are checked too. That workspace is in the lab build, so use this at /lab/partcraft. The panel lists them under **Surfaces and gaps**, after the solids; a part without surfaces shows nothing extra.

1. Each surface is checked alone for faces that cross each other, folds and slivers. An open edge is not a fault on a surface.
2. The edges of the surfaces are compared. Two edges that lie within the search distance and run within 30 degrees of each other make a **gap**, with its widest and mean width and its length. When one surface runs past the other one's edge the line reads **edges run alongside**, with the width of the overlap.
3. Edges closer than the joining distance (0.05 mm) everywhere count as **joined** and are not listed.
4. An edge with no partner is listed as a **free edge** with its length, so you can see the open rim.
5. Press {{ui:Show}}. The panel moves to the left so the view shows. A gap is painted as a band between the two edges, colored by its width on the scale above the list, and the view turns to it. Free edges are drawn in red.

**Look for gaps up to** is the search distance. Left empty it is one hundredth of the size of the surfaces together; the field shows the number in use.

The line **These surfaces would close into a solid** shows when no edge would be left free after the listed gaps are joined.

### Join at this distance

{{ui:Join at this distance}} on a gap, or **Join all gaps** under the list, moves the two edges to the middle between them. This changes the shape of both surfaces by up to half the gap. A set of surfaces that then closes becomes one solid; otherwise two surfaces with nothing else to join become one surface. It is one step: take it back with Undo in the Surfaces panel. The check runs again at once.

- The joining distance can be at most one hundredth of the largest surface. A wider gap is refused and nothing changes.
- Only a gap that runs along a whole untrimmed edge of both surfaces can be joined. Gaps along part of an edge, trimmed edges and overlaps are listed and left alone; match or trim those surfaces in the Surfaces panel.
- The check looks for crossing faces within one surface. Two separate surfaces that pass through each other are not reported.
- Hidden surfaces are not checked.

The tick **Check surfaces too** (off by default) adds surfaces to the check after each rebuild: gaps and surfaces that cross themselves add one line to the Problems list. It runs when the part rebuilds, not after each edit in the Surfaces panel, and it can make rebuilds slower when there are many surfaces.

## When it was opened

An STL, OBJ or 3MF file is repaired as it is opened: holes closed, faces turned the right way out, points that nearly meet joined. The report you saw in the open box is kept with the body and shown here under **When it was opened**.

A file that cannot be closed is not made into a body. The box that says so lists its openings, each with the length of its rim, and draws the rims in red.

## After each rebuild

The tick **Check bodies after each rebuild** (on by default) runs a quick part of the check on every solid after a rebuild: closed, faces the right way out, loose pieces. A solid that fails adds one line to the Problems list; click it to open Check geometry.

- The default kernel always makes closed solids, so this line should never appear on a part built from features. It is there for what comes from a file or an add-on.
- The quick check takes about a microsecond for each triangle. It is left off for a part of more than 45 000 triangles, where it would slow the rebuild; Check geometry still works on it when you ask.
- The tick is a setting of this browser. It adds no history step and changes no part.

## Heal a body

A solid with a loose piece, a piece turned inside out, slivers or open edges has a {{ui:Heal…}} button on its line in the panel. A solid with nothing to heal shows no button.

1. Press {{ui:Heal…}}. A small form opens under the line with what will be tried and four values.
2. Leave the values as offered, or change them, and press {{ui:Heal}}.
3. A report lists what was done, for example "Loose pieces removed: 1 (0.0003 % of the volume)", "Pieces turned: 1", "Slivers taken out: 14", "Openings left: 0". The list is made again, and a healed solid reads "No faults found: closed, volume …".

The four repairs run in this order:

- **Loose pieces.** A free piece whose volume is under the share you type (0.1 % to start; 0 keeps every piece) is removed. The biggest piece is never removed.
- **Pieces turned inside out.** A closed piece with negative volume is turned the right way out, unless it is a hollow inside another piece: a hollow already points the right way for the body and stays a hollow.
- **Slivers.** A face with less area than **smallest feature** squared (the same number Check geometry uses) is taken out by joining its shortest edge, where the neighbours stay a surface and no face turns over.
- **Openings.** Weld, duplicate faces and openings the first steps left are closed, up to the size the mesh repair closes when a file is opened.

### Join points closer than

The form has one more value, **Join points closer than** (mm), after the four repairs' own values. Left empty it reads **Automatic**: Heal joins points that sit within a very small fixed fraction of the body's size, as it always has, and nothing changes for a part saved before this value existed.

Type a distance when a body has points that should be one but sit a little apart, for example the two sides of a seam that are 0.02 mm away from each other, so the body reads "Not closed" with open edges. With 0.05 typed the points closer than 0.05 mm become one point before the pieces are found, so the seam is sewn without filling any opening with new faces. A face that loses its whole area through the joining is taken out; it is never left as a sliver. The report says how many points were joined and the distance, for example "5 points joined (within 0.05 mm)".

- **The limit** is one hundredth of the body's largest size (for a body 40 mm long, 0.4 mm). A larger distance is refused in words that name the limit, and nothing is added to the history.
- A distance smaller than the points' gap joins nothing: what happens next is what Automatic would do.
- Points are moved by up to the distance typed, so the volume can change by about that distance times the area of the faces involved. The rule that Heal refuses a repair that would take away more than half of the volume still holds.
- The distance is saved with the Heal step. Edit the step in the properties to see it or change it; empty goes back to Automatic. A larger distance can make two pieces into one, because the pieces are found after the joining.

Heal is a step in the history. Edit it in the properties to change the values; Undo or Delete gives the body back as it was. The step and its report are saved with the part, and when anything earlier changes the body is healed again as it comes in.

Heal refuses, and changes nothing, when the result would not be closed, would have no volume, or when more than half of the volume would go. It leaves crossing faces alone: the report says how many still cross. Faces that were taken out or joined lose their names, so a later step that picked one of them says the reference is lost.

Heal works on the default kernel's bodies; the button is off, with a tip, when the Exact Solids add-on builds the part. It has no setting that changes anything outside the part.

## Heal on exact faces

A STEP file can hold faces that do not close into one body: loose faces a hair apart, a face turned the wrong way, an edge loop with a small gap. When the file you open does not close, the import box offers {{ui:Heal}} with **Join points closer than** (mm). Nothing is healed until you press it.

1. Open the STEP file. The box says the faces do not close and lists the openings.
2. Type a joining distance, or leave it empty for Automatic, and press {{ui:Heal}}. It works on the file's exact faces, with or without the Exact Solids add-on.
3. If the faces close, the box opens again with **What Heal did** at the top of the report, and {{ui:Open}} brings in one solid. The report is kept with the import step and shown again in {{ui:Check geometry}} under the opened files.
4. If they do not close, a window says the faces stay open and draws the free edges in red. Nothing was made up; try a larger distance (the largest is one hundredth of the file's largest size) or fix the file.

What the report says, each line counted by comparing before and after:

- **Free edges sewn**: edges that belonged to one face and now meet the edge of the face beside them.
- **Faces turned** and **The whole shell was inside out**: faces that pointed against the others, and a shell turned as a whole when its volume came out negative.
- **Edge loops closed** and **turned**: a loop whose ends were a little apart, or that ran the wrong way.
- **Tiny edges removed**: edges shorter than the smallest feature, and faces narrower than it.
- **Closed into one solid** with its volume, or the number of free edges that stay open; and the **Joining distance used**.
- **Edges**: exact when every edge is an exact line or circle between exact faces; some are fitted curves (a surface result) when an edge between free-form faces had to be found from points.

What it never does: make up a face, fill an opening, or keep a repair that would leave an invalid body or less than half of the volume (it says why and changes nothing). A distance larger than one hundredth of the largest size is refused. A typed distance can move points by up to that far, so the volume can change by about that distance times the area involved. Curves that miss each other by less than the distance are joined into one closed outline in the same way; a gap larger than the distance is reported with its two ends.

A **Heal step** in a part built by the exact kernel is healed by the same routine: the part stays on the exact kernel, and a sound body comes back as it was with the report saying nothing needed repair. A body held by the fillet and shell engine is repaired by that engine's own repair call, so its rounds and shells stay exactly as built. That call takes no joining distance, so the step's distance and tiny-edge values do not apply to such a body, and the report lists only what can be counted (free edges before and after, faces, edges and points merged, valid before and after, volume). If the repair would leave the body invalid or with less than half of its volume, the step says so and the body stays as it was. This needs the lab build of the engine; with an older build the body is left as it is and the report says why: the engine.

## Every fault by the face that carries it

A fault line that has faces behind it (slivers, folds, crossing faces, loose pieces and the like) has **By face** under it, closed at first. Open it for one row for each face of the part that carries places of that fault, for example "Extrude 2, face 5: 3". Click a row to paint only that face's places in the view, with the same colors as {{ui:Show}}; Esc or closing the panel clears the paint.

- The counts of the rows add up to the count of the line, including places beyond the first 2000 that Show paints.
- Places on faces that belong to no feature, such as a mesh file you opened, are added up in one row, "Faces with no feature: …".
- When the Exact Solids add-on builds the body, the same list is shown: the check runs on the facets, and the faces are the add-on's own. Heal stays off for such a body, with its tip.
- Edge faults (open and non-manifold edges) have no faces to list, so they have no By face.

## Not built

Bodies that stay open (Heal refuses them), a joining distance above one hundredth of the body's size, joining gaps along trimmed or partial edges of surfaces, and repairing crossing faces where the solid cannot be rebuilt are not built. See [What is not built yet](topic:not-built-yet).

See also [Get a part ready for 3D printing](topic:print-3d).
