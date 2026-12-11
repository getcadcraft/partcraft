---
title: Box and lid: a box from typed sizes, a lid that fits any open part
summary: Type the sizes and get a box with a lid beside it, or pick the flat rim of an open part and get a lid made from its opening. Plug, cap, both-walls or flat lids, with a tight, normal or loose fit.
section: tasks
order: 64
keywords: project box, screw post, boss, mounting post, standoff, board, box, lid, cover, cap, plug, enclosure, case, tray, pot, fit, clearance, tight, loose, tolerance, print, 3d print, opening, rim, groove, skirt, step
---

**Box and lid** makes the things people print most often: a box, and a lid that fits it, without drawing offsets by hand. There are two ways in, both under **More** in the Features group.

- {{ui:Box and lid}}: type the outside length, width and height, the wall, the floor and the corner radius, and get a box and its lid.
- {{ui:Lid from opening}}: click the flat top face of the wall of any open part (a box, a pot, a tray) and get a lid made from its opening.

For a tray or sleeve with no lid, use Open box in [Printed hardware](topic:printed-hardware).

## The lid is a second piece beside the box

A part here is one solid, and a lid that touched the box would fuse with it. So the lid is added as its own piece **beside** the box, **Gap between box and lid** apart (10 mm to start with), and turned the way it prints: the plate lies flat on the bed and the step or skirt points up. It never touches the box. Export to STL or 3MF carries both pieces. For Lid from opening the lid goes to the right of the part, on the same bed plane.

## Lid styles

- **Plug**: a plate the size of the box with a step under it that goes into the opening. The step is a wall-thick ring, the opening less the clearance on every side.
- **Cap**: a plate with a skirt that goes over the outside of the wall. The skirt is one wall thick and stands the clearance away from the outside of the wall.
- **Both**: the cap's skirt plus a core that goes into the opening. The groove between them takes the wall; its width is the wall plus twice the clearance.
- **Flat**: a plate the size of the rim.
- **Screw-in**: for a round opening only; see [A lid that screws in](topic:box-and-lid#a-lid-that-screws-in).

**Lid thickness** is the plate. **Step or skirt depth** is how far the step or skirt reaches.

## A lid that screws in

Choose **Screw-in** for a round box (length equal to width, the corner radius half of it) or for the round opening of an open part. A square or oval opening is refused with "A screw-in lid needs a round opening".

The lid's plug carries an outside thread and the opening an inside one. The thread form is our own print-friendly trapezoid: both flanks at 45° to the axis, so a thread printed standing up never overhangs more than 45°. Its depth is 0.3 of the pitch. The numbers are shown under the properties.

- **Pitch** starts at 2 mm for an opening up to 40 mm across, 3 mm up to 80 mm and 4 mm above; type your own to change it. **Thread depth** starts at 0.3 of the pitch.
- **Turns** (2.5 to start with) sets how long the plug is: turns times the pitch. The box thread is one pitch deeper.
- The fit presets Tight, Normal and Loose are the **radial** gap between the two threads, the same at every angle.
- Both threads start with a 45° lead-in, and the plate's underside against the rim is the stop.
- The thread in the box is cut into the wall when the wall is at least the thread depth plus 1 mm thick; else it stands on a thin collar inside the rim (a wall of 0.6 mm is the least). On **Lid from opening** the thread always goes on a collar added inside the rim, fused with your part; the opening needs room below the rim for the thread.
- A thread that would leave the plug under 1 mm of core, or a wall too thin, is refused and the message says the size needed.
- Choosing Screw-in switches screw posts and board mounts off.

## An open ring

Tick **Open ring** and the plug is hollow with the hole going through the plate as well: the piece is a threaded ring you can see through, for tubes built from sections that screw together and stay open. The hole is the thread's root diameter less **Ring wall** (2 mm to start with) on each side.

## Grip on the edge

**Grip** shapes the plate's edge: **Plain**, **Knurled** (small grooves round the edge, about one every 2.5 mm) or **Flats** (6 to start with; 3 to 24). Neither goes inside the plug's thread, so a plate with only a little rim past the thread gets shallow flats or grooves.

## Fit

The fit is the clearance on each side where lid and wall meet: **Tight** 0.1 mm, **Normal** 0.2 mm, **Loose** 0.4 mm, or a value you type (the typed value wins). A bigger clearance widens the space between lid and wall on every mating side, so a 76 by 46 opening takes a 75.6 by 45.6 plug step at Normal and 75.2 by 45.2 at Loose. Which fit prints well depends on your printer, so try a small test lid first.

## Worked example

1. Choose {{ui:Box and lid}}. A box 80 by 50 by 30 with wall 2, floor 2 and corner radius 4 stands on the top plane, with a plug lid at Normal fit beside it.
2. Check the numbers under the panel: opening 76 x 46, plug step 75.6 x 45.6, cap skirt inside 80.4 x 50.4, groove width 2.4.
3. Change **Style** to Cap and back. Change **Length** to 100, or give it a parameter: the box and the lid both follow.

## Screw posts

For a case that closes with screws, set **Screw posts** to 4, 6 or 8 in {{ui:Box and lid}}. Each post stands on the floor in an inside corner, joined to the two walls by a web so the box stays one solid. 6 adds a post in the middle of each long side and 8 adds one in the middle of each short side too.

1. Choose the **Screw** (M2 to M8). The hole in each post is the tap drill for that screw, as for a screw that cuts its own thread in plastic (the table is the one the Hardware feature uses), or a **Typed diameter**. Give the **Post hole depth**.
2. The lid gets a clearance hole over every post, the size for that screw. **Lid holes** can be Plain or Countersunk (a cone on the outside face, head twice the screw size, 90 degrees).
3. Read the line under the panel: the number of posts and the longest screw that fits, which is the lid thickness plus the hole depth. With a plug or both-walls lid the step depth adds room in the gap above the post.

How the lid styles meet the posts: the posts reach the rim for flat and cap lids. For plug and both-walls lids the posts stop below the rim by the step depth and the lid's step is cut back round each post and its web by the clearance, so the lid seats. The cap skirt is not touched. The lid is still a separate piece that never touches a post. Straight faces are cut back by exactly the clearance; round faces are made of facets, so a gap on a round post can differ by a few thousandths of a millimeter.

**Board mounts** add 2 to 6 posts on the floor only, for a circuit board. Give each one its place as the distance from the inside corner (x, y), plus the height, diameter and hole. A mount that meets a wall post, another mount or the wall is refused.

Refused in words: posts that would meet each other (the box is too small), a post wider than the inside of the box, a hole deeper than the post is tall, a hole wider than the post less two walls, a countersink that is wider than the lid edge over the post or deeper than the lid is thick, a mount taller than the room under the lid.

Screw posts are not offered in {{ui:Lid from opening}}, which only makes a lid for an existing part. No holding strength is claimed for a post or a thread; test a print before relying on it. A file saved with screw posts and opened in an earlier lab build gives the plain box.

## Lid from opening

1. Click the top face of the wall of an open part so it is selected, then choose {{ui:Lid from opening}}.
2. The rim must be **one flat face around one opening**. Its outer edge is the outside of the wall and its inner edge is the opening. Round, rectangular and free outlines all work. A rim with two openings, a rim that is not flat, or a face that is gone is refused in words.
3. The lid follows the part when you change it, because it holds the face by name and not by position. If the face disappears, the feature says its rim is lost: pick the rim again.

Outlines are moved by the clearance with straight offsets, so straight edges and arcs move exactly; corners sharper than 60 degrees come out square-cut. Round shapes are built from facets, so volumes follow the Curves setting and are a little under the exact value.

## Refused in words

The wall is too thick for the size, the corner radius is more than half the short side, the floor is as thick as the box is high, the step or skirt is deeper than the box allows, or the clearance leaves nothing of the step.

## Not built yet

A screw-on cap (a lid that goes over the outside), a bayonet lock, a seal groove for a gasket, a thread on a lid that is not round, hinged and snap lids, screw bosses or snap fits on an existing wall of any part, rims that are not flat, lids on imported meshes, a see-through preview of the lid seated on the box, and Manufacture of the lid have not been tried or are not built. The Exact Solids setting does not build this feature: the part is built by the standard kernel as a whole and shown as a fallback.

To put a locating lip and groove on the rims of two parts you have modelled yourself, see [Lip and groove](topic:lip-and-groove).

See also [Ready shapes](topic:ready-shapes), [Cutter from outline](topic:cutter-from-outline) and [Printing in 3D](topic:print-3d).
