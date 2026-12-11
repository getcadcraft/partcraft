---
title: Deform: twist, taper, bend, bulge or stretch a body
summary: Twist a bar, bend a strip, taper a handle, swell or stretch a part after it is modeled, as one step in the history. Choose the axis and where along it the change starts and ends. Edit, suppress and drive it from a parameter.
section: tasks
order: 70
keywords: deform, twist, taper, bend, bulge, stretch, bar, strip, handle, spiral, curl, swell, narrow, lengthen, limits, axis, symmetric, flex, warp
---

**Deform** is a feature in the history, like Fillet or Scale face. It changes the shape of the whole body so far in one of five ways, between two limits you set along an axis. Nothing is redrawn: change the angle or a limit later and the part rebuilds.

Open **More** in the Features group and choose {{ui:Deform}}.

## Worked example: a twisted bar

1. Start a part with a box 10 wide, 10 deep and 100 high (**More**, Ready shapes, {{ui:Box}}).
2. Choose {{ui:Deform}}. In Properties set **Axis** to Y axis (the length of the bar), **From** 0, **To** 100 and **Angle** 90.
3. The far end face is turned 90° and the near one stays; the four walls spiral. The panel shows the volume before and after: 10 000 to about 9 974 mm³ (within 1 percent).
4. Change **Kind** to Taper with a factor of 0.5: the far end measures 5 by 5.
5. Change **Kind** to Bend, **From** 30, **To** 70, **Angle** 90: the first 30 mm are straight, the last 30 are straight and at a right angle to the first.
6. Bulge with a factor of 1.5 and **Symmetric about the middle** on: the bar is widest in the middle and the ends keep their size.

A twist at one end only: a box 20 by 20 by 60, Twist 45° with **From** 40 and **To** 60. The first 40 mm are unchanged, the end face is turned 45°, the walls between spiral.

## The five kinds

| Kind | What it does | Amount |
|---|---|---|
| Twist | Turns each section about the axis, a little more along the way. The section at **From** stays, the section at **To** is turned by the angle, and everything beyond turns with it | Angle in degrees, up to ±3600 |
| Taper | The section shrinks (or grows) evenly from **From** to **To**; beyond it the section keeps its new size | Factor 0.01 to 100 (0.5 halves the far end) |
| Bend | The axis becomes an arc between the limits and the part beyond goes on straight at the new angle. The part must be thinner than the bend radius | Angle in degrees, up to ±350; **Bend direction** turns the side it curls to |
| Bulge | The middle between the limits swells (or narrows) smoothly. Both limits keep their shape and there is no step | Factor 0.05 to 100 (1.5 is half as wide again in the middle) |
| Stretch | The part between the limits is made longer or shorter and thinner or thicker so its volume stays; what lies beyond moves along | Length factor 0.55 to 100 |

**Symmetric about the middle**: the middle of the limits stays put and each half takes its share (a twist turns −half and +half, a bend curls both ends the same way, a stretch moves both ends out). A Taper narrows towards both limits instead. A Bulge is always symmetric.

## Handles in the view

With the Deform selected, three round markers show in the 3D view: two on the axis at **From** and **To**, and an orange one for the amount. Drag a marker and the body follows on a coarse copy (fewer splits along the axis, so it stays quick); let go and it is built in full, as one undo step. Esc while dragging puts the old value back. The amount marker for Twist and Bend turns round the axis (keep going past a half turn); for Taper and Bulge its distance from the axis is the factor; for Stretch it slides along the axis. Typing in the From, To or amount box shows the same coarse copy until you press Enter. A value driven by a parameter or equation has no marker.

## Settings

| Setting | Notes |
|---|---|
| Kind | Twist, Taper, Bend, Bulge or Stretch. Changing it sets a usual amount for that kind |
| Axis | A main axis, an Axis reference, a plane's normal or a sketch line. To use the normal of a flat face through its middle, click that face in the view first and then choose {{ui:Deform}}: the step starts with that axis (shown as the picked direction). Clicking the end face of a box and choosing Deform twists about the box's own length |
| Angle / Factor | By kind, see the table. Takes a parameter or an equation |
| From, To | Where the change starts and ends, in mm along the axis from the near end of the body. Takes a parameter or an equation. Limits outside the body change nothing and the step says so |
| Fineness | The longest edge along the axis inside the limits after the body is split so it can move smoothly. 0 chooses it from the size of the change (about 3° of twist or bend a step) |

## What to know

- The result is a **faceted** body. The step runs on the body as triangles and curved faces are not kept exact; later steps (a hole, a cut, another Deform) see an ordinary body. With the Exact Solids add-on on, this step is built by the default kernel and the history says so.
- The body is split along the axis inside the limits, so it gets more triangles. A step that would pass 400 000 triangles is refused in words: raise the Fineness or shorten the limits.
- Faces: an end face that is still flat (a turned or bent end) stays a flat face with its name. A wall that is no longer flat loses its name, so a later step that needs a flat face there is refused with a message.
- Refused in words: a bend whose radius is smaller than the part, a result that folds through itself, a stretch below 0.55, limits in the wrong order.
- The step works on the body so far, one body a part.

Not built: exact curved faces after a deform, flow along a curve and deforming one face only. A body of several hundred thousand triangles and a fillet after a deform are not tested yet.
