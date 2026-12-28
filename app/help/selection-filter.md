---
title: Selection filter
summary: Choose what the pointer can pick in a part (faces, edges, points, bodies, sketch items), turn it on with a key or the button on the view, and see what it lets through.
section: tasks
order: 96
keywords: selection filter, filter, select, pick, faces, edges, points, vertices, corners, bodies, sketch items, reference planes, hover, snap to corner, select only edges, parallel edges, tangent chain, loop edges, sharp edges, select all vertical edges, edges in the same direction
---

Picking in the 3D view takes whatever is under the pointer: an edge when the pointer is right on one, otherwise the face. The **selection filter** limits that to the kinds you choose, so you can reach an edge on a crowded part, take a corner, or click a whole body, without the other things getting in the way. Hover and click follow the same filter: what lights up under the pointer is what a click takes.

## Turn it on

The button **Select: All** sits at the top left of the view. Click it for a menu with a check box for each kind, or press {{key:Shift+F}} to step through them one at a time: Faces, Edges, Points, Bodies, Sketch items, Relations, then back to All. {{key:Shift+Alt+F}} goes straight back to All, and so does **Pick everything (filter off)** in the menu.

While the filter is on, the button turns solid and reads **Select: Edges only** (or the kinds you chose), an outline runs round the view, and the status line says what can be picked. Nothing is remembered: a new session starts with the filter off.

## What each kind picks

| Kind | Hover and click | Right panel |
|---|---|---|
| Faces | Faces only. An edge is passed over to the face behind it | The face, as always |
| Edges | Edges only. Edges hidden behind the part are not offered | The edge, with Fillet and Chamfer |
| Points | The corners of the part, within about 10 pixels of the pointer. Corners behind the part are not offered. The corner shows as a ball | Point, with X, Y and Z in mm |
| Bodies | The whole body under the pointer lights as one. A body is a separate solid: pieces that do not touch are separate bodies (**Body 1 of 2**), pieces that touch are one. With the exact kernel's own bodies, the body keeps its name | Body, with its name and volume |
| Sketch items | Reference planes, axes, points and 3D sketches that the view shows; the base planes while you are choosing where to sketch | The feature, selected in the history |
| Relations | Nothing in the 3D view. Inside an open sketch, the relation marks and dimension labels | The picked relations and dimensions, with their count |

Choose several kinds in the menu and the pointer picks any of them: Faces and Edges together give back the ordinary behavior without corners, bodies or reference items.

To pick single curves of a sketch for a path, use {{ui:Pick sketch curves}} in the path field, whatever the filter is set to: see [Part of a sketch as the path](topic:sweep-loft-draft#part-of-a-sketch-as-the-path).

## Select parallel edges

To round or bevel every edge that runs one way (all the upright edges of a housing, say), pick one of them and let PartCraft find the rest.

1. Click one **straight** edge. If you have collected several with Shift+click, the first one counts.
2. Choose {{ui:Select parallel edges}}. On a ribbon it is on the {{ui:View}} tab, under the arrow of the {{ui:Clipboard}} panel; with menus it is in the Edit group's {{ui:More}} menu. The command search finds it too.
3. Every other straight edge of the same body that runs the same way, in either direction and within half a degree, joins the picks. Edges you had picked stay picked, and the status line says how many were added.
4. Choose {{ui:Fillet}} or {{ui:Chamfer}} to make one feature with all of them. {{key:Shift}}+click drops an edge you do not want; {{key:Esc}} clears the picks.

A round or curved edge cannot be the starting edge, and curved edges are never added. Edges of other bodies and of hidden bodies are left alone. The inside of a completely closed hollow can count as a body of its own on the mesh kernel: pick an edge there and run the command again. Nothing is changed or saved until you make a feature.

## Select by rule

To pick faces or edges by what they are (the top face, the upright edges, the top rim) rather than by clicking each one, choose {{ui:Select by rule}} (ribbon: {{ui:View}} tab, {{ui:Clipboard}} panel's arrow; menus: Edit group, {{ui:More}}).

1. Type `faces where sides` or `edges where vertical` in the small box. The matches light up in the view as you type, and the count says how many.
2. Choose {{ui:Select}} to make them the selection. Then {{ui:Fillet}}, {{ui:Chamfer}} or {{ui:Shell}} takes them like any other picks.
3. Choose {{ui:Copy for script}} to put the line on the clipboard, to paste into a part script, where the rule is found again at every rebuild.

The rule words are listed in [Part scripts and the command line](topic:scripts-and-cli). The count is what the script would pick on the same part. Nothing in the part changes until you add a feature.

## Tangent chains, loops and sharp edges

Three more commands pick by how edges and faces run into each other. They add to the picks; nothing in the part changes until you make a feature. Ribbon: {{ui:View}} tab, {{ui:Clipboard}} panel's arrow; menus: Edit group, {{ui:More}}.

- {{ui:Select tangent chain}}: pick one edge and every edge that carries on from it without a corner joins the picks. A line that runs into an arc, an arc into the next line, round a whole outline. An edge carries on when it starts where the other ends, leaves in the same direction (within 2 degrees) and shares a face with it. Pick a **face** instead and every face that runs on smoothly from it joins (a flat face into the fillet beside it, round the whole rounded top).
- {{ui:Select loop edges}}: pick one edge and the whole loop it is on joins the picks: the border of its flat face, or the border of one hole in it.
- {{ui:Select sharp edges}}: opens the rule box on `edges where sharp > 30`. Type another angle to change it; the edges whose two faces meet at a turn of more than that many degrees light up. The turn is measured in the middle of the edge, 0 where the faces run on smoothly and 90 at a square corner.

In a rule, `sharp` and `sharp > 45` pick the sharp edges, `sharp < 10` the nearly smooth ones, and `tangent` the edges between faces that run on smoothly (a turn of up to 1 degree between flat faces, up to 5 against a curved face). Edges between two flat faces always have a turn. Edges against a curved face have one when the part is built (the rule box and the commands read it from the built part); a rule inside a part script that meets a curved face without a built part skips that edge.

## In a sketch

Inside an open sketch the filter acts on the sketch, with the **Select** tool ({{key:S}}): **Points** picks only points, **Edges** only the lines, arcs, circles, splines and text, **Sketch items** everything, including relation marks and dimension labels, **Relations** only the relation marks and dimension labels. A box drag follows the same kinds. **Faces** and **Bodies** say nothing about a sketch, so a filter of only those leaves the sketch as it was. The drawing tools (Line, Dimension, Trim and the rest) pick what they need and are not changed by the filter.

### Relations

Turn **Relations** on alone and drag a box to collect the relations and dimensions in one go, then press {{key:Delete}} to remove them all. The lines and points stay, and one {{ui:Undo}} brings everything back. A relation or dimension is taken when its mark or label lies wholly inside the box. {{key:Shift}}+drag adds to what is already picked, and the right panel lists the picks with their count.

While Relations is the only kind on, every relation mark and every dimension is drawn, including the coincident marks and those hidden by **Hide relations**, so a box can reach them. They go back to how they were when you change the filter or close the sketch.

With other kinds on too (Edges and Relations, say), a box takes both, among the marks that are drawn. With every kind on, or the filter off, a box takes lines, points and text as usual and no relations.

## When it steps aside

The filter stands aside while something is waiting for a click of its own, so a pick is never blocked: choosing a plane or face for a new Sketch, a feature's Pick button for faces, edges, points or axes, Measure, Section, Draft analysis, an add-on picking faces, and the assembly view. It comes back when that is done.

Nothing the filter does changes the part: it only decides what is picked. A pick made earlier stays selected when you change the filter.

In a sketch, two commands select by what is still loose rather than by kind: Select free points and Select surplus relations. See Sketch relations.

To keep a selection of faces, edges, points or bodies under a name and bring it back later, see [Named selections](topic:named-selections).
