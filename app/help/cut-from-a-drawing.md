---
title: Cut a name plate straight from a drawing
summary: Draw a plate in a sketch, then pocket a recess back and forth, let a finer bit finish its corners, cut the plate and its screw holes out with tabs, and download the G-code, with no solid.
section: tasks
order: 141
keywords: cut from a drawing, name plate, sign, DXF to G-code, 2D, sheet, router, CNC, pocket, back and forth, detail bit, corner cleanup, contour, profile, cut out, tabs, engraving plate, no extrude
---

{{ui:Pocket}} and {{ui:Contour}} in the Manufacture workspace can cut the closed shapes of a sketch directly, so a flat part needs no extrude. Here you make a name plate 120 by 70 mm with a shallow recess, a round boss left standing in it and two screw holes. This is in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout.

**Check every program in your control's own simulator, and run it in the air above the stock before you cut.** No program from this walkthrough has been run on a machine.

## Draw the plate

1. In a new part choose {{ui:Sketch}} and click **Top plane** in the feature tree.
2. Press {{key:R}}, click for a corner, type 120, press {{key:Tab}}, type 70 and press {{key:Enter}}. This is the outline of the plate.
3. Inside it, draw a second rectangle the same way, 70 by 30. This is the recess.
4. Press {{key:C}}, click in the middle of the recess, type 14 and press {{key:Enter}}. This circle will stand as a boss.
5. Draw two circles of diameter 8, one at each end between the recess and the outline. These are the screw holes.
6. Choose {{ui:Exit the sketch}}.

The positions need not be exact. The shapes must not cross each other.

If you have the drawing as a DXF file, open it as a sketch instead ([Open a DXF drawing as a sketch](topic:open-dxf-sketch)) and carry on from the next step.

## Set up the sheet

1. On the **Studies** tab choose {{ui:Manufacture workspace}}.
2. In the panel on the left choose {{ui:New setup}}.
3. On the **Setup** tab check **Sheet thickness (mm)** is 6 and **Margin round the shapes (mm)** is 10.

The stock is now a sheet 140 by 90 by 6 mm, with the drawing on its top. The work origin (G54) starts at the front left corner of the stock, on its top face.

## Pocket the recess

1. Choose {{ui:Pocket}} on the ribbon, then choose **Top** under the view.
2. Click an edge of the 70 by 30 rectangle, then {{ui:Done picking}}. The circle inside it is left standing without being picked.
3. Type 3 in **Depth (mm)**.
4. Set **Pattern** to **Back and forth**. The floor is cleared in straight passes, then once round the wall and the boss.
5. Set **Detail bit** to the T2 3 mm flat end mill.

A second operation, **2D pocket 1 detail**, appears after the pocket. It cuts only the corners the 6 mm bit could not reach.

## Cut out the plate

1. Choose {{ui:Contour}} on the ribbon.
2. Click the outline of the plate, then each of the two screw holes, then {{ui:Done picking}}.
3. Type 4 in **Tabs**.

The side is chosen for you: inside the holes, outside the outline. The holes are cut first. **Depth (mm)** is left blank, so the cut goes through the sheet and 1 mm further (**Breakthrough**): put something under the sheet that you can cut into. The four tabs on the outline are 2 mm high and keep the plate in the sheet until you break it out.

Leave **Ramp in along the path** unticked unless you set the lead-in to 0. To move the tabs to where you want them, drag them along the outline in the view (see [Tabs where you want them](topic:manufacture#tabs-where-you-want-them)).

## Check it and write the G-code

1. Choose {{ui:Simulate}}.
2. Tick **Show the simulated stock (after the whole program)** and untick **Show toolpaths** to see what is left of the sheet. Drag **Playback** to watch the tool go along the program.
3. Choose your control under **Post**, then {{ui:Post G-code}} on the ribbon.

With no solid there is no part to check the cut against, so look at the simulated stock yourself. The program changes tools twice: to the 3 mm bit and back. GRBL has no tool changer, so its program pauses (M0) at each change. Make sure each new bit's tip is at the same Z zero before you carry on; how you do that depends on your sender.

## Good to know

- Only closed shapes can be picked, and the sketch must be square to the tool axis. With no solid, only Pocket and Contour work.
- For one shape you can choose **Main and detail bit**, **Main bit only** or **Detail bit only** from the list beside its name.
- Text is not cut along its center line, shapes are not nested on the sheet, and you cannot pick shapes by layer or color.
- Feeds and speeds are starting values for the material chosen on the **Setup** tab.
- Everything else about operations, tools and posts: [Make toolpaths and G-code](topic:manufacture).
