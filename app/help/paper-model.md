---
title: Make a paper model of a part
summary: Unfold a solid into flat pieces with fold lines and glue tabs, print them at true size, then cut, fold and glue the model.
section: tasks
order: 95
keywords: paper model, card model, papercraft, unfold, unfold body, flatten, flat pattern, net, glue tabs, fold lines, cut lines, mountain fold, valley fold, print at true size, template, pattern, mockup
---

In this walkthrough you draw a small pyramid, lay it flat and print a pattern you can cut and glue. The same steps work for any part. It is in the lab build.

## Make the pyramid

1. Start a new part. On the Features tab, in the Ready shapes group, choose {{ui:Pyramid}}.
2. Set **Diameter across corners** to 60 and press Enter.
3. Set **Height** to 50 and press Enter.

See [Ready shapes](topic:ready-shapes) for the other shapes and sizes.

## Open Unfold body

1. On the Studies tab, choose the Surfaces workspace. In the classic layout, choose **Surfaces** in the **Workspace** box.
2. In the Surfaces group of the panel, press **Unfold body**.

## Read the drawing

The pyramid comes out as one piece: the square base with a triangle on each side.

- Black lines are cut.
- Blue dashed lines are mountain folds. Red dash-dot lines, when there are any, are valley folds.
- The narrow flaps are glue tabs.
- Two edges with the same number are glued to each other.

Under the drawing you read: 1 piece, 5 faces, 4 folds, 4 tabs, and a drawing 112 by 112 mm at true size. The largest stretch is 0 %, because every face is flat.

## Move a cut

1. Click one of the blue fold lines round the base. It is cut there, and the triangle joins the piece along another edge.
2. Press **Automatic cuts** to go back to the first layout.

You can also click a cut edge to join there, or Shift+click it to move its tabs to the other side. **Tab width** and **Tab shape** change the tabs.

## Print, cut and glue

1. Choose your paper size in the list beside **PDF, tiled** (for this model, A4), then press **PDF, tiled**. The file is saved as `unfolded-body.pdf`, one page.
2. Print the file at 100 % ("actual size"). Do not let the printer fit it to the page. Measure one edge of the base: it is 42.4 mm.
3. Cut along the black lines.
4. Run a blunt point along each fold line, then fold.
5. Glue each tab under the edge with the same number.

For a cutting machine or a laser, save **DXF** or **SVG** instead; both are true size.

## Good to know

- Nothing in your part is changed.
- The whole part is unfolded. Picking single faces is not possible.
- A curved side is made of the narrow flat strips of the part's mesh. On a curved rim the tabs are short, and the summary says how much edge has no room for a tab, so you can tape it.
- A shape curved both ways, such as a sphere, comes out as strips side by side.
- Bodies of more than 20,000 triangles are refused.
- For metal that is bent, use [Sheet metal](topic:sheet-metal), which allows for the bends.
- More on the command: [Freeform surfaces](topic:nurbs-surfaces).
