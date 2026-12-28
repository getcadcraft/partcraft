---
title: Warp estimate
summary: Before you print, see roughly how much a part may bend and lift off the bed, and whether a corner may come loose, in the lab build.
section: tasks
order: 135
keywords: warp, warping, warped, curl, curling, corner lifting, lifted corners, bed adhesion, comes loose, shrink, shrinkage, bend, brim, warm bed, ABS, ASA, PLA, PETG, polycarbonate, 3d printing, print estimate, compare
---

A long flat part can curl while it prints: every new layer shrinks as it sets and pulls on the ones below. **Warp estimate**, in [Check for 3D printing](topic:print-3d), builds the part up in bands of layers from the bed and works out how far it may bend. It is in the lab build.

**It is an estimate, not a prediction of your print.** It uses one shrink figure per material. Use it to compare: one material with another, one way of laying the part with another, this shape with a changed one.

## Work it out

1. Choose {{ui:Export}}, then {{ui:Check for 3D printing (STL or 3MF)…}}.
2. Scroll to **Warp estimate** and click **Work it out**. A large part can take a minute or more; **Cancel** stops it.
3. Read the line: the largest bend off the bed in millimetres and as a share of the part's longest side, and whether a corner is likely to come loose.
4. Click **Show** for the window.

The material is the part's print material, or PLA when it has none. PLA, PETG, ABS, ASA and polycarbonate have typical figures. TPU, nylon and other materials have none here: type your own.

## What the window shows

- **Off the bed** draws the part as it would be once you lift it off; **On the bed** as it is held while it prints. The bend is drawn enlarged; the factor is shown and you can change it. Drag the picture to turn it.
- **Color by** bend or by stress.
- **Built so far** is a slider through the build: each step is a band of several print layers.
- **The bed, seen from below** colors the bottom face by how hard the part pulls up (red) or presses down (blue). Red at the ends is where it wants to lift.
- The figures: bend, the pull on the bed and where, the largest stress, and the cube size, bands and temperatures used.
- **Material and settings**: stiffness, Poisson ratio, expansion, the temperature the material sets at, bed and room temperature, build steps and cube size. Figures you change are kept with the material on this computer.
- **Compare** appears after you work out a second case. It draws the earlier one beside the new one. To compare two ways of lying, use [Lay it down](topic:print-3d#lay-it-down), then **Work it out** again.

## Whether a corner comes loose

This is a rule of thumb. The upward pull near a corner is compared with a fixed limit of 2.2 MPa, chosen so that a flat PLA plate on a warm bed holds and the same plate in ABS does not. It is not a measured grip of your bed: a clean textured plate, glue or a dirty bed change the outcome.

## What it leaves out

Heat history and print speed; softening and creep, which relieve stress in a real print; the cooling after the part leaves the warm bed; infill and walls (the part is taken as solid); supports, brims and drafts; and how well your bed grips. The bed holds the bottom face down, and the part may draw in across it.

## If a part is likely to warp

- Lay it another way, so less of a long flat face is on the bed or it is shorter along the bed.
- Add a brim in your slicer.
- Use a warmer bed, or a closed printer that keeps the air warm.
- Round sharp corners of the bottom face, or try a material that shrinks less.

Change one thing, work it out again and use **Compare**. A brim is not part of the estimate.
