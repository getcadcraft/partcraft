---
title: A crowned top on a block (Form from edges)
summary: A short walk through From edges in the lab: put a form sheet on the four edges of a block's top face, raise its middle, and watch it follow when the block changes.
section: tasks
order: 204
keywords: form, from edges, walkthrough, tutorial, crown, domed lid, curved top, replace face, close an opening, form fill, freeform
---

## What you will do

You will turn the flat top of a block into a gentle crown. The border of the new surface stays on the block's own edges, so it follows when the block changes. From edges is in the lab. For every rule in one place, see [A form on the part](topic:form-surfaces#a-form-on-the-part-close-an-opening-or-reshape-a-face).

## 1. Put a cage on the top edges

1. Make a block: a rectangle of 80 × 50 mm on the Top plane, extruded 20 mm (see [Get started](topic:getting-started)).
2. Open the Form workspace. In the toolbar layouts, choose **Form** in the **Workspace** list. In a ribbon layout, open the **Studies** tab and click **Form workspace**.
3. In the panel, click **From edges**.
4. Click the four edges of the top face. The panel counts as you go and ends with 4 sides.
5. Leave **Points along sides 1 and 3** and **Points along sides 2 and 4** at 2, and **Mode** at **Replace the faces inside the loop**.
6. Click **Make the cage**.

The cage has nine faces. Its border points lie on the block's edges, and four points are inside.

## 2. Raise the middle

1. Click one inside point. {{key:Shift}}+click the other three.
2. Drag the arrow that points up by about 10 mm.

The surface bulges upward. The border stays on the edges: a border point cannot be moved.

## 3. Finish the form

1. Click {{ui:Finish}} (in a ribbon layout, {{ui:Finish the form}}).

The flat top is gone and the crown takes its place. The block is still one closed solid, and the history has a new step, **FormFill1**.

## 4. Make the block taller

1. In the feature tree, click **Extrude1**.
2. In its properties, set **Depth (mm)** to 35 and press {{key:Enter}}.

The crown moves up with the top edges and keeps its height above them.

## Try it on a round

Round one upright edge of a block with a large radius, click **From edges** and click the round face. The cage takes its shape, and the panel gives the largest distance left. Pull one inside point out, finish, then change the radius: the bump comes along. See [From a curved face](topic:form-surfaces#from-a-curved-face).

## Good to know

- A loop needs 3 to 8 sides. A round hole mouth counts as one edge and is split into four.
- Use the same steps on the mouth of a hole or pocket to close it.
- To reshape the crown later, select **FormFill1** and click **Edit in Form**.
- **Sheet only** leaves the block as it is and makes a separate surface body, which {{ui:Thicken}} can take.
- The crown meets the sides of the block in position, not tangentially.
- With the Exact Solids add-on on, a part that was exact asks before it becomes triangles.
