---
title: Deform: twist, taper, bend, bulge or stretch a body
summary: Twist a bar, bend a strip, taper a handle, swell or stretch a part after it is modeled, as one step in the history. Choose the axis and where along it the change starts and ends. Edit, suppress and drive it from a parameter.
section: tasks
order: 70
keywords: deform, flow along a curve, flow, handle, ring, bent handle, follow a curve, follow a sketch, twist, taper, bend, bulge, stretch, bar, strip, handle, spiral, curl, swell, narrow, lengthen, limits, axis, symmetric, flex, warp
---

**Deform** is a feature in the history, like Fillet or Scale face. It changes the shape of the whole body so far (a Bend can also take [several bodies, each staying a body](topic:deform#wrap-several-bodies-together)) in one of six ways, between two limits you set along an axis. Nothing is redrawn: change the angle or a limit later and the part rebuilds.

Open **More** in the Features group and choose {{ui:Deform}}.

## Worked example: a twisted bar

1. Start a part with a box 10 wide, 10 deep and 100 high (**More**, Ready shapes, {{ui:Box}}).
2. Choose {{ui:Deform}}. In Properties set **Axis** to Y axis (the length of the bar), **From** 0, **To** 100 and **Angle** 90.
3. The far end face is turned 90° and the near one stays; the four walls spiral. The panel shows the volume before and after: 10 000 to about 9 974 mm³ (within 1 percent).
4. Change **Kind** to Taper with a factor of 0.5: the far end measures 5 by 5.
5. Change **Kind** to Bend, **From** 30, **To** 70, **Angle** 90: the first 30 mm are straight, the last 30 are straight and at a right angle to the first.
6. Bulge with a factor of 1.5 and **Symmetric about the middle** on: the bar is widest in the middle and the ends keep their size.

A twist at one end only: a box 20 by 20 by 60, Twist 45° with **From** 40 and **To** 60. The first 40 mm are unchanged, the end face is turned 45°, the walls between spiral.

## The six kinds

| Kind | What it does | Amount |
|---|---|---|
| Twist | Turns each section about the axis, a little more along the way. The section at **From** stays, the section at **To** is turned by the angle, and everything beyond turns with it | Angle in degrees, up to ±3600 |
| Taper | The section shrinks (or grows) evenly from **From** to **To**; beyond it the section keeps its new size | Factor 0.01 to 100 (0.5 halves the far end) |
| Bend | The axis becomes an arc between the limits and the part beyond goes on straight at the new angle. The part must be thinner than the bend radius | Angle in degrees, up to ±350, or a radius (see "Bend by a radius, or round an axis"); **Bend direction** turns the side it curls to |
| Bulge | The middle between the limits swells (or narrows) smoothly. Both limits keep their shape and there is no step | Factor 0.05 to 100 (1.5 is half as wide again in the middle) |
| Stretch | The part between the limits is made longer or shorter and thinner or thicker so its volume stays; what lies beyond moves along | Length factor 0.55 to 100 |
| Flow along a curve | The body is laid along a curve you pick instead of a straight axis, so a straight bar becomes a bent handle or a ring (see below) | Twist from the start of the curve to its end, in degrees (0 = none) |

**Symmetric about the middle**: the middle of the limits stays put and each half takes its share (a twist turns −half and +half, a bend curls both ends the same way, a stretch moves both ends out). A Taper narrows towards both limits instead. A Bulge is always symmetric.

## Flow along a curve

Choose **Kind**, Flow along a curve, and give it a curve under **Curve**:

- tick one or more **sketches**: their lines, arcs, circles and splines, joined end to end, are the curve (the sketches can be on different planes);
- or click {{ui:Pick model edges}} and click edges of the body in the view (straight edges, circles and arcs, and curved edges that are a chain of facets). {{ui:Remove}} takes one out.

{{ui:Pick sketch curves}} takes part of a sketch here too (flat sketches; in the lab): see [Part of a sketch as the path](topic:sweep-loft-draft#part-of-a-sketch-as-the-path).

The **Axis** is the direction of the body that runs along the curve; the section of the body at **From** is put on the start of the curve and every section stays square to the curve. The bar is turned by the smallest turn that puts its axis on the curve's first direction, so a bar that already lies along the start of the curve is not turned. **Length** is either *Keep its length* (the body is laid along the curve as long as it is; where it is longer than the curve, or the curve ends, it goes on straight) or *Stretch to the curve* (the part between **From** and **To** is fitted onto the whole length of the curve). **Twist from start to end** turns the body about its axis along the way.

Example: a 10 by 10 by 100 mm bar, axis Y, From 0, To 100, laid along a quarter circle of radius 63.66 mm (an arc sketch, center at -63.66 mm on the sketch's X axis, from the origin to 63.66 mm up): the bar bends round the quarter circle. Its volume stays 10 000 mm³ (a section kept square to a curve, centered on it, keeps its volume), within the faceting, and the panel reads *Curve 100 mm long*.

It is a history step like the other kinds, with the same handles and a live preview, and the result is faceted. It is refused with the reason when the curve turns tighter than the body is thick (a sharp corner has no radius, so it always is), when the pieces do not join end to end, and when the curve closes on itself and the body would meet its own start (a closed curve takes a body shorter than the loop, with the length kept). A part with this step opens in an older PartCraft with a message about the kind.

## Handles in the view

With the Deform selected, three round markers show in the 3D view: two on the axis at **From** and **To**, and an orange one for the amount. Drag a marker and the body follows on a coarse copy (fewer splits along the axis, so it stays quick); let go and it is built in full, as one undo step. Esc while dragging puts the old value back. The amount marker for Twist and Bend turns round the axis (keep going past a half turn); for Taper and Bulge its distance from the axis is the factor; for Stretch it slides along the axis. Typing in the From, To or amount box shows the same coarse copy until you press Enter. A value driven by a parameter or equation has no marker.

## Settings

| Setting | Notes |
|---|---|
| Kind | Twist, Taper, Bend, Bulge or Stretch. Changing it sets a usual amount for that kind |
| Axis | A main axis, an Axis reference, a plane's normal or a sketch line. To use the normal of a flat face through its middle, click that face in the view first and then choose {{ui:Deform}}: the step starts with that axis (shown as the picked direction). Clicking the end face of a box and choosing Deform twists about the box's own length |
| Bend by (Bend only) | **Angle** or **Radius**. On Radius the amount line is the radius, in the part's unit, and a quiet line under it shows the angle that follows. Switching keeps the body where it is: the radius that gives the present angle is filled in, and back |
| Angle / Factor | By kind, see the table. Takes a parameter or an equation |
| From, To | Where the change starts and ends, in mm along the axis from the near end of the body. Takes a parameter or an equation. Limits outside the body change nothing and the step says so |
| Fineness | The longest edge along the axis inside the limits after the body is split so it can move smoothly. 0 chooses it from the size of the change (about 3° of twist or bend a step) |

## Bend by a radius, or round an axis

A bend can be given by its **radius** instead of its angle. Set **Bend by** to Radius and type the radius; the angle follows: the length between **From** and **To**, divided by the radius (a symmetric bend takes half the angle on each side and keeps the same radius). Changing **From** or **To** keeps the radius, so the bar bends over a shorter or longer stretch and the rest runs on straight. The radius takes a parameter or an equation like From and To.

To wrap the body round something already in the model, press **Wrap around an axis** and click a straight model edge or an Axis reference in the view. It must be square to the bend's axis (within 1°) and beside the body, not through it. The radius becomes the distance to that line, and **Bend direction** turns so the bend curls toward it. This is one undo step. Esc leaves the pick with nothing changed. The line is used once: it is not stored, and the bend does not follow it if you move it later.

Example: a strip 2 thick, 20 wide and 100 long, and a pin of 15 mm radius beside it. Add Deform, Bend, press Wrap around an axis and click the pin's center line: the strip curls round the pin and the radius reads the distance from the bend's axis to that line, 16 mm here. Radius 16 over To 100 needs a bend of 358.1°, which is refused, so set **To** 80: the strip wraps 286.5° and the last 20 mm run on straight. Change the radius to 25 and the strip opens up.

A bend by radius has no amount marker in the view; **From** and **To** still have theirs and keep the radius when dragged. The saved step also holds the angle, so an earlier release opens it as a plain angle bend.

## Wrap several bodies together

In a part of several bodies, a **Bend** can wrap chosen bodies round one axis in one step, each staying a body of its own with its name and color: a sign made of a plate, raised letters and a frame stays aligned. It needs {{ui:Exact Solids}}.

1. Ctrl+click (⌘ on a Mac) the bodies in the Bodies list, then choose {{ui:Deform}}. The step starts as a Bend of those bodies along the X axis, over their whole length, curling upwards. Or add the Deform first, set **Kind** to Bend and tick the bodies under **Bodies wrapped together** (**Pick in the view** takes clicks on the model).
2. Set **Bend by** to Radius and type the radius, or press **Wrap around an axis** and click a line: the one line is the axis for every ticked body.

All ticked bodies start at one shared point, so they keep their places beside each other, their distance from the wall and their height above each other: letters that sat on a plate still sit on it. An unticked body stays as it is. Face colors and step colors stay. A radius too small for one of the bodies is refused, the message names that body, and no body changes.

Example: a plate 120 by 40 by 2, the text SIGN extruded 1.5 on it as new bodies, and a frame strip beside it, all wrapped at radius 40. The underside of the plate is at radius 40 and the letters are 1.5 high above it.

With no body ticked the step works on the whole part, as before. A wrapped body is faceted and keeps its name; a later step cannot work on it (move that step before the wrap). Without Exact Solids a wrap of separate bodies is refused.

In a part script the step has a line such as `bodies Extrude1, "Extrude2 (2)"`. In the TypeScript and Python commands and for an assistant, give the names: `part.add('deform', { kind: 'bend', dir: { kind: 'world', axis: 'x' }, lo: 0, hi: 120, amount: 90, turn: -90, bodies: ['Extrude1', 'Extrude2'] })`.

## What to know

- The result is a **faceted** body. The step runs on the body as triangles and curved faces are not kept exact; later steps (a hole, a cut, another Deform) see an ordinary body. With the Exact Solids add-on on, this step is built by the default kernel and the history says so.
- The body is split along the axis inside the limits, so it gets more triangles. A step that would pass 400 000 triangles is refused in words: raise the Fineness or shorten the limits.
- Faces: an end face that is still flat (a turned or bent end) stays a flat face with its name. A wall that is no longer flat keeps its name but is not flat any more, so a later step that needs a flat face there is refused with a message.
- Refused in words: a bend whose radius is smaller than the part (when you typed a radius, it says to use a larger radius or a thinner part), a radius that needs more than 350° (the words name the angle it would take and the shortest radius that fits), a wrap line that is not square to the bend's axis or that crosses it, a result that folds through itself, a stretch below 0.55, limits in the wrong order.
- Twist, Taper, Bulge, Stretch and Flow work on the body so far (the whole part). Only a Bend takes a list of bodies.

Not built: exact curved faces after a deform, deforming one face only, and a flow that pulls the body onto a surface instead of a curve. Flow along a curve whose curve passes through the body itself, and very long curves, are not tested. A body of several hundred thousand triangles and a fillet after a deform are not tested yet.
