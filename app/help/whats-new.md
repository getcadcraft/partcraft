---
title: What's new in 0.12.1
summary: A patch release to 0.12: a guided tour, menus that stay on screen, a full-screen crosshair, tear-off toolbars, the finished PRO-cad1 layout with a compact ribbon, a faster first paint and new Settings.
section: start
order: 5
keywords: whats new, what's new, 0.12.1, patch, release notes, changelog, changes, version, new features, guided tour, tour, start card, menus, crosshair, tear-off toolbars, pro-cad1, ribbon, compact ribbon, settings, tooltips, units, add-ons, problems panel, pen, stylus
---

This is what changed in PartCraft 0.12.1, a patch release to 0.12. It switches on a set of interface features that were finished but until now ran only in our test builds. Everything in 0.12 is still there: see What's new in 0.12 (earlier).

## Fixed

- **Take the tour.** The start card's Take the tour button did nothing. It now opens the guided tour.

## Getting around

- **A guided tour.** "I'm new…" walks you through the app on your first session, from the start card.
- **Menus that stay on screen.** Menus and pop-up panels move back inside the window instead of running off an edge. When the toolbars leave the drawing too little room on a short or zoomed window, the app offers to tighten the layout (one row of tools, a folded ribbon, then icons only). Nothing changes without your Yes.
- **Tear-off toolbars.** In the classic layout, a toolbar's "…" pulls it into its own window.
- **A full-screen crosshair**, with its own switch in Settings.
- **Type anywhere.** In layouts with a docked command line (Duncan, Rhino), start typing with the pointer over the drawing and the letters land in the command line, with the matching commands listed above it.
- **Tooltips in two stages:** the tool's name and shortcut first, one line of description a moment later.
- **Units on import.** A file with no units set asks for its units once, and the answer is kept for that file.

## The finished PRO-cad1 layout

- Smaller typed fields, fonts and close, pin and menu marks in panels; one zoom, one inset and one text size for panels and menus.
- A panel's caret folds only its own section, and what you left open stays open next time.
- The ribbon gets ‹ › scroll buttons when its tools run past the edge, a group's close mark that shows when you point at the group, and shorter labels. With Settings › Toolbar buttons › Icons only, the whole ribbon gets compact.
- Menus, pop-ups and dialogs have drop shadows.
- Pick a layout for this app only or for every app. Toolbar rows (Wrap, 1 row, Automatic) work inside a layout's tool rows.
- The window paints faster at start: the layout's frame is drawn from the first bytes of the page and the app bar stays up while the layout loads.

## Settings

- The sections sit in a new order: Interface first, then Language and units, Input, Other; Input devices is under Input.
- Hardware specs shows the exact report the app would send before you share it.
- The view cube sits at the top or the bottom, the same in every app.
- One list of every "Don't show this again" and "Don't ask again", each with Show again.

## Add-ons and more

- The add-ons on your account load in every app when you are signed in, and an add-on can no longer start twice after a reload.
- An add-on that opens its own screen clears the start card.
- A new version of the Problems panel, one shared pen and stylus handler, About › Report a problem that can add the steps you took, the icon set on every button, and larger icons in the browser tab.

## 0.15 (in the lab)

- PartCraft: a standoff can have ribs, and a wall rule per part (thickness, draft, clearance) sets where Shell, Draft, Lip and groove and Printed hardware start.
- PartCraft: Split cuts a body into up to ten equal pieces in one step, with pegs or dowels where they meet.

## 0.14 (in the lab)

- Assemblies and Move body: a free part's turn handle gets a Pivot (type it or click a face point, then Reset pivot), and Move body can turn about a line through two points.
- Assemblies: unload the parts you are not working on, and open a big assembly with only chosen parts loaded.
- Patterns: copies at the points of a sketch (Point pattern), skips on a Path pattern, and the spacing of a Linear pattern (or the angle of a part-turn Circular one) dragged with an arrow in the view.
- Harness in 3-D: lead a bundle through points you place and hold it with clips on the parts; clips are counted in the parts list.
- PartCraft: an assembly can have configurations in a table: which parts are in, which configuration each uses, and joint values.
- Parameters: a shared parameter file can be updated for every part of an assembly that links it, in one step. (Linking a file to the assembly itself, formulas in joints and patterns, and following the file are not built yet.)
- In a section of a part with several bodies each body has its own hatch, and a body can be left uncut.
- Move body lays an edge onto a face or a main plane, so a tilted block sits along another body where you point.
- Match size makes one body as big as another where you point: an edge length, a diameter or a distance between two faces, and it follows when the other body changes.
- Laser: one switch turns the output of every layer on or off, and Only this layer sends one layer for a test.
- Your own properties can be typed in the bill of materials and shown in the configuration table, which assembly drawings can now hold.
- Holes and hole presets can follow the part's Print clearance, so a printed hole fits the pin it was drawn for.
- Surfaces fillet: Swap sides for a round with two distances.
- Surfaces: Control net shows a surface's control points, saves them as a table and checks for doubled points, kinks and spare knots.
- Extrude and Cut along a line: a sketch line, an edge or an axis sets the direction.
- Reference pictures take BMP, GIF and AVIF files, and HEIC photos where your system can read them.
- A parameter's source takes a link, a page and a quote, and Precise mode refuses sizes with no source.
- Printed hardware: Seating pad, a flat pad on a curved or sloped wall.
- partcraft check --report writes pictures of the part, its measured sizes and a STEP file, and fails when the solid is not sound.
- Threads: add sizes of your own, use them like the built-in ones, and share the list as a file.
- Assembly states keep each part's color.
- Insert SVG into a sketch reads text as sketch text, and can bring thick strokes in as their outlines.
- In a sketch, Select free points and Select surplus relations show what is still loose and what is said twice.
- PartCraft assemblies: a joint can have a rest position, the value it returns to after a drag or with Back to rest.
- A curvature comb on sketch curves, with the tightest bend marked, a radius limit and adjustable teeth.
- Every app: Esc stops slow work, the same as the Stop button on the working card.
- Surface analysis: Curvature hairs, short lines on the surface that show how tightly it bends.
- Engineer: five more example generators for frames: a ribbed vault, a space frame, radial ribs, a lattice over a surface and a tiered frame.
- Sweep can follow a Helix: your own profile carried round the axis, on the mesh kernel.
- Path pattern: copies spread over a length you type (Spacing, Over a length), with Exact Solids.
- Assemblies: component patterns in two directions, any joined part repeated on every matching hole, and mirrored sub-assemblies.
- Sketch text: kerning from the font, letter spacing and equal-width figures.
- Sketches and the parts of an assembly can be set Not pickable, so you click through them to what is behind.
- Fasten works out preload, tightening torque and the thread engagement a tapped material needs for each screw, and warns when a tapped hole is too shallow.
- Help: the phone layout of PartCraft and DetailCraft is described as it now works.
- PartCraft Manufacture: Contour cuts along open lines of edges on the side you choose, can ramp steadily to depth, and takes a side for each outline.
- PartCraft Manufacture: the stock simulation in a window of its own beside the model.
- PartCraft Manufacture: machines saved by name with travel and limits; the simulation warns when a program leaves the travel.
