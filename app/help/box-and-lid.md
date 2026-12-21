---
title: Box and lid: a box from typed sizes, a lid that fits any open part
summary: Type the sizes and get a box with a lid beside it, or pick the flat rim of an open part and get a lid made from its opening. Plug, cap, both-walls, flat, screw-in, snap-on, sliding or slide-over lids, screw-on and bayonet caps with a tether, with a tight, normal or loose fit, snap latches, boxes that stack and a groove for an O-ring seal.
section: tasks
order: 64
keywords: compartment, compartments, divider, dividers, divided box, organiser, lid for each, screw-on cap, screw cap, bayonet, bayonet lock, quarter turn, twist lock, lug, tether, tethered cap, jar, latch, latches, catch, hook, stack, stacking box, stackable, tray, foot, snap-on lid, snap fit, sliding lid, slide lid, slide over, lid with grooves, rails, o-ring, seal, gasket, waterproof, strain, project box, screw post, boss, mounting post, standoff, board, box, lid, cover, cap, plug, enclosure, case, tray, pot, fit, clearance, tight, loose, tolerance, print, 3d print, opening, rim, groove, skirt, step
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
- **Snap-on**: a skirt with a bead that clicks into a groove round the box; see [A lid that snaps on](topic:box-and-lid#a-lid-that-snaps-on).
- **Sliding**: a flat plate that runs in grooves; see [A lid that slides in](topic:box-and-lid#a-lid-that-slides-in).
- **Slides on over the box**: skirts outside the walls with rails in grooves; see [A lid that slides on over the box](topic:box-and-lid#a-lid-that-slides-on-over-the-box).
- **Screw-on cap**: for a round box; a thread outside the neck and a cap over it; see [A cap that screws on](topic:box-and-lid#a-cap-that-screws-on).
- **Bayonet cap**: for a round box; lugs on the neck and L slots in the cap; see [A cap with a bayonet lock](topic:box-and-lid#a-cap-with-a-bayonet-lock).

**Lid thickness** is the plate. **Step or skirt depth** is how far the step or skirt reaches.

## Compartments and a lid for each

A box from typed sizes can be divided. Open **Compartments** in the properties:

- **Along the length** and **Across the width**: 1 to 12 compartments each way. All compartments are the same size: the inside length less the dividers, shared equally.
- **Divider thickness**: starts at the box wall; 0.6 mm is the least. The dividers stand on the floor and reach the rim. With a sliding lid they stop under the plate.
- **Lids**: **One** (a single lid over the whole box), **One for each compartment**, or **One for every …** with the number of compartments under each lid (2 to 12, counted along the length; a last group may be smaller). With two or more compartments across the width each lid still covers one compartment in that direction.

The line under the properties gives the number of compartments, the inside size of one and the number of lids.

**One lid.** Every lid style except screw-in works. On a **Plug** or **Both** lid the step is cut where the dividers stand, with the clearance on each side, so the lid seats.

**Separate lids** come as **Plug**, **Cap** or **Flat** lids. A lid reaches the outside of the box on an outer side. Between two neighbouring lids there is a gap of 0.3 mm over the middle of the divider. A plug lid has one step for each compartment under it, so a lid over two compartments has two steps and bridges the divider. Only the corners of the box are rounded.

**Printing.** The lids lie beside the box in a row along the length, in the order of the compartments, turned the way they print (plate on the bed). The first is the gap from the box and the others half the gap from each other (at least 0.1 mm). Seen from above the printed lids are mirrored in the width direction: turn each one over towards you or away from you, not end for end.

**Cap lids.** With **Cap** each lid has a skirt that stands on the rim just inside a lip. The box gets the lip, as high as the lid depth: along the outside of the walls and in the middle of each divider that stands between two lids (a divider inside a lid that covers two compartments gets none). The lip and the skirt are 0.8 mm thick and the clearance is left between them. An outside wall must be at least 1.8 mm with the Normal fit, and a divider between two cap lids at least 2.8 mm; the message gives the size when it is too thin.

**Latch.** Tick **Latches** and each lid gets one hook in the middle of its free long side, on the outside wall of the box, with a catch for it on the box. The hook and the catch are the single lid's (see Latches). A lid with no side on an outside wall (a middle row of three or more rows) is refused with the reason, and so is a box that is wider than long.

**Magnets.** Tick **Magnets in the lids** and type the magnet diameter and thickness (start 6 x 2 mm) and the room round it (start 0.1 mm on each side). Each lid gets a blind pocket in its underside and the rim under it gets one on the same axis: the pocket is the magnet plus the room, so a 6 x 2 magnet gives a pocket 6.2 wide and 2.1 deep. The rim must be at least the pocket and 0.6 mm each side wide and the lid the pocket and 0.6 mm thick; the message gives the size. Glue the two magnets of each lid in with opposite faces up. The pocket is on the side opposite the hinge. Cap lids are refused: the lip is too thin. No holding force is claimed.

**Label.** Tick **Label on each lid**: a rectangular recess with rounded corners (1 mm) in the middle of the top, 0.4 mm deep, starting at 70 % of the lid (typed length and width replace it). It is refused when less than 0.6 mm of lid would be left, when it does not fit the smallest lid with 0.6 mm round it, or when it would run into a magnet pocket (the start size shrinks to keep clear of the pocket).

**Hinge.** Tick **Hinge on each lid** (one row, or two rows across the width; the two rows hinge on opposite outside walls): a click-on hinge in the middle of the lid's back edge, on the long outside wall. The box gets two open clips and the lid a tab with a pin that snaps into them (pin 3 mm, clearance 0.3 mm, the numbers of the printed hinge). The turning axis lies in the plane of the lid's underside, so the lid swings back to 180 degrees without touching the box or its neighbors, and plug lids need no relief. The hinge is 24 mm long on a long lid and shorter on a short one: a lid must be at least 16.6 mm long, and the hinge must stay on the straight wall. A hinge and a latch on the same lid need the front on an outside wall, so two rows with hinges take no latch. The lids need to be at least 1.5 mm thick.

The line under the properties then also gives the number of magnets and the angle the lids open.

Worked example: {{ui:Box and lid}}, length 120, width 40, height 25, corner radius 4. Set **Along the length** to 4 and **Divider thickness** to 1.6: three dividers, four compartments of 27.8 x 36 mm inside. Choose **One for each compartment**: four lids. Choose **One for every …** with 2: two lids, each with two steps.

## A lid that snaps on

Choose **Snap-on** (only with {{ui:Box and lid}} from typed sizes). The lid has a skirt that goes down the outside of the box, with a bead on the inside of its free end. The box's outside wall gets a groove of the same shape, the clearance away. Both have 45° flanks.

- **Skirt length** is how far the skirt reaches down (8 mm when you first choose Snap-on and the box allows it). **Skirt wall** starts at 1.2 mm. **Bead depth** starts at 0.6 mm and must be deeper than the clearance, or the bead would not catch.
- The panel shows how far the skirt opens as the bead passes the rim (bead depth less clearance), the bending length (rim to the middle of the bead) and the **strain**: 1.5 · t · y / L², the same cantilever formula as the [snap clip](topic:printed-hardware#snap-clip), with t the skirt wall.
- Type your plastic's **Allowed strain** under it. When the strain passes it the line turns red. We ship no material numbers, so it starts at 0 (not typed). A closed skirt is stiffer than a free clip, so treat the figure as a first estimate and print a sample.
- The box wall left behind the groove must be at least 0.6 mm, and the skirt length at least three times the bead depth plus 0.5 mm.

Worked example: a new box, **Lid style** Snap-on. The strain reads about 1.43 %. Type 1 into Allowed strain: the line turns red. Make the skirt longer or the bead shallower until it is within.

## A lid that slides in

Choose **Sliding** (typed sizes only). The lid is a flat plate whose two long edges run in grooves cut into the two long walls. The wall at one end of the box is cut down to the floor of the grooves, the plate slides in there and stops against the wall at the other end. A lip one lid thickness high stands above the grooves.

- **Groove depth** starts at 1 mm; 0.6 mm of wall must be left behind it, and it must be at least 0.3 mm more than the clearance. **Lid thickness** and the **Fit** set the groove height (thickness plus twice the clearance).
- A shallow scoop near the low end takes a finger nail. **Click bumps** add a small 45° ridge on each edge of the plate and a dimple in the roof of each groove, so the lid holds shut.
- The plate prints flat, the same way up as it is used.
- Click bumps are refused on a plate too thin for the ridge or a box too short for it.
- Refused in words: an opening with no straight walls (a round box, or ends that are half circles), screw posts, a box too low for the grooves. Board mounts still work.

## A lid that slides on over the box

This is in the lab build. Choose **Slides on over the box** (typed sizes and square corners only). The lid is a plate over the whole box with a skirt down the outside of both long walls and of one end. Inside each side skirt a rail runs in a groove cut along the outside of the wall, so the lid slides on and cannot be lifted off.

- The grooves are open at one end of the box and stop one wall thickness short of the other. Slide the lid on from the open end. The lid's end skirt is at that end too: it closes against the box, and the other end of the lid has no skirt.
- Both faces of the groove and the rail are at 45°, so nothing overhangs steeper than that.
- **Groove depth** starts at 1 mm; 0.8 mm of wall must be left behind it, and it must be at least 0.3 mm more than the clearance. **Skirt wall** starts at 1.2 mm. The **Fit** sets the play on every face of the rail.
- The panel shows how deep the rails reach, the play and how far the lid travels to come off.
- Print the box standing and the lid upside down, plate on the bed. Neither needs support.
- Refused in words: rounded corners, **Lid from opening**, latches, a stacking rim, a seal groove, separate lids, screw posts, and a box too low or a wall too thin for the grooves. One lid over compartments and board mounts work.

Worked example: length 80, width 50, height 30, wall 2.4, groove depth 1, clearance 0.2: the rails reach 0.8 mm into the grooves and the lid travels 77.4 mm. No printed lid has been tried, so print a short test first. A part with this lid does not open in earlier versions of PartCraft.

## Latches

In {{ui:Box and lid}} tick **Latches** on a **Plug**, **Cap** or **Flat** lid. The lid gets a flexible hook that hangs down outside the box wall, with a 45° barb at its end, and the box gets a matching 45° catch on that wall. Choose **Latched sides** (long or short) and **Latches** (two on opposite sides, or one side).

- **Hook width** starts at 10 mm, **Hook length from the rim** at 12 mm, **Hook thickness** at 1.2 mm and **Catch depth** at 0.8 mm. The hook's inner face stands the catch depth plus the clearance off the wall, so the catch must be deeper than the clearance.
- The panel shows how far the hook moves as it passes the catch (catch depth less clearance), the bending length (rim to the middle of the barb) and the **strain**: 1.5 · t · y / L², the same formula as the [snap clip](topic:printed-hardware#snap-clip), with t the hook thickness. Type your plastic's **Allowed strain** and a latch over it is refused, with the strain named. We ship no material numbers, so it starts at 0 (not typed).
- A cap lid's skirt is slit 1 mm each side of the hook so the hook can bend.
- With one latch on a flat lid nothing holds the other side; use two, or a plug or cap lid.
- Refused in words: round boxes, snap-on, sliding, screw-in and both-walls lids, **Lid from opening**, a side with too little straight wall for the hook, a wall under 1 mm or under the catch depth, a hook shorter than five times the catch depth plus 0.5 mm, and a box lower than the hook length plus 1 mm (a 6 mm box is too low for the starting hook).

The latch has not been tried on a printer. No life or holding force is claimed: print a sample.

Worked example: a new box 60 x 40 x 30, tick Latches. The long sides get a hook and a catch each, and the panel reads a strain of 0.93 %. Set the height to 6: the message says the box must be at least 13 mm high.

## Boxes that stack

Tick **Stack** and the lid gets a rim, 1.2 mm wide, round the box's outline on its outer face, and the bottom of the box gets a matching foot: the lowest part is stepped in so that a second box stands in the rim.

- **Tray depth** (2 mm) is the height of the rim and of the foot. **Stack gap** (0.2 mm) is the space between the foot and the rim on every side.
- The floor must be at least the tray depth plus 0.6 mm thick, or the wall at least 2 mm with the starting gap (the rim width, the gap and 0.6 mm), so that the foot does not cut into the inside.
- The tray is at most half the box height. Offered with every lid style but sliding, whose plate would run into the rim. Not offered on **Lid from opening**.
- Printing: a flat lid (without latches) is turned over so its rim points up. On the other lids the rim lies on the bed, so turn supports on for the plate above it, or turn the lid over and support its inner side.
- Screw heads that stand proud of the lid would hold the upper box off: use countersunk lid holes.

Worked example: a new box 60 x 40 x 30, tick Stack. The panel reads a rim on the lid 57.6 x 37.6 mm inside and a foot under the box 57.2 x 37.2 mm, both 2 mm high and 0.2 mm apart. Set **Tray depth** to 3 and the wall to 1.5: the message says the foot would cut through. Make the floor 4 mm: it builds.

To check a stack, put two copies of the part in an assembly, turn one so its lid's rim faces up, stand the other's box in the rim and press {{ui:Clash}}; see [Check an assembly for clashes and motion](topic:check-assembly).

## A seal groove

On a **Plug**, **Both**, **Snap-on** or **Screw-in** lid tick **Seal (groove for an O-ring)**. Give the **Cord diameter** (2 mm to start with), the **Squeeze** (20 %) and the **Groove fill** (80 %). The groove is the cord pressed by the squeeze: its depth is cord × (1 − squeeze), and its width is the cord's cross section divided by the fill and the depth. The panel shows both. The cord itself is not drawn.

- Plug and Both: the groove goes round the plug, half way down the step, and the cord presses outward on the box wall. The cut into the plug is the depth less the clearance. The step must be at least the groove width plus 1 mm.
- Snap-on and Screw-in: the groove is cut into the flat of the box rim and the lid plate presses the cord down. The rim needs at least 0.6 mm each side of the groove, so a 2 mm cord needs a wall of about 3.7 mm (more on a screw thread cut into the wall).
- A groove that would leave less than 0.6 mm of wall is refused and the message says the wall needed.
- On {{ui:Lid from opening}} a seal is offered on Plug and Both lids only.

Worked example: a new box, **Plug** lid, tick Seal: a groove 2.45 mm wide appears round the plug, cut 1.4 mm. Make the wall 1 mm: the message says the plug wall must be at least 2 mm.

Water or dust tightness is not claimed: print a sample and test it.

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

**Grip** shapes the plate's edge: **Plain**, **Knurled** (small grooves round the edge, about one every 2.5 mm) or **Flats** (6 to start with; 3 to 24) or **Finger notches**. Neither goes inside the plug's thread, so a plate with only a little rim past the thread gets shallow flats or grooves.

**Finger notches** cut round scallops into the rim of a round lid, with a ridge left between each pair: the screw-in lid, the screw-on cap and the bayonet cap take them. **Notches** is how many (3 to 48; one for about every 18 mm of edge to start with), **Notch width** is the width of each scallop at the rim (10 mm to start with) and **Notch depth** how far it cuts in (1.5 mm). The notches may not overlap (at most 85 % of the rim is notch, and the message says how many fit), a notch must be less deep than half its width, and it never cuts closer than 0.4 mm to the thread, so the wall at the thread stays whole (the message gives the deepest notch; a thicker cap wall allows deeper ones). With a tether, the first notch is turned half a step so a ridge sits at the strip. The notches run the whole height of the plate. An older PartCraft refuses a file that uses them.

## A cap that screws on

Choose **Screw-on cap**. The box must be round (length equal to width, corner radius half of it) and made with {{ui:Box and lid}} from typed sizes. The thread stands out from the outside of the box's top, the neck, and the cap has the same thread inside, moved out by the **clearance**. The cap is printed beside the box, plate down.

- **Pitch**, **thread depth** and **turns** work as for [a lid that screws in](topic:box-and-lid#a-lid-that-screws-in), with the same 45° thread. The **wall** of the box is also the wall of the cap, and **lid thickness** is its top.
- **Grip on the edge** can be plain, knurled or flats.
- The panel states the neck, the thread's outside diameter, the cap's inside and outside, the skirt and the gap between the threads.

## A cap with a bayonet lock

Choose **Bayonet cap** (round boxes, typed sizes). The neck carries **two or three lugs** and the cap has an L slot for each. Put the cap on with the lugs in the open ends of the slots, push down until the cap rests on the rim, and turn it **clockwise a quarter turn**, seen from above.

- **Lug width**, **lug height** and **lug reach** (how far a lug stands out) start at 5, 2 and 1.2 mm. The lug's top is one lug height below the rim.
- The **clearance** you type is the gap round each lug: outward, above, below and at the end of the slot.
- There is no click that holds the cap at the end of the turn: friction holds it.

## A tether for the cap

Tick **Tether** on a screw-on or bayonet cap. The cap then prints as one flat piece with a **strip** and a **ring**. After printing, push the ring over the neck once (past the thread or the lugs): it sits above a small bead the box gets for it, and turns freely. When you unscrew or turn the cap, the ring turns with it, so the strip does not wind up and no swivel is needed. The strip is fixed to the edge of the cap's top.

- **Strip length** 0 works out a length from the skirt and the cap's size. A typed length too short to take the cap off is refused with the least length.
- **Strip width** starts at 6 mm and **strip thickness** at 1 mm (no thicker than the lid).
- Use a filament that bends without snapping, such as PETG, PP or TPU. A small box stretches the ring more when you push it on.

Latches, a stacking tray, screw posts and board mounts do not go with these caps. There is no seal and no child lock, and the fit has not been tried on a printer: print a short test first. A file with one of these caps needs a newer version of PartCraft to open.

**Try it.** Add Box and lid, set length and width to 50 and the corner radius to 25, choose **Screw-on cap** and tick **Tether**. The panel states the strip and ring sizes. Change the height to 40: box, cap and tether rebuild.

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

How the lid styles meet the posts: the posts reach the rim for flat, cap and snap-on lids. A sliding lid takes no screw posts. For plug and both-walls lids the posts stop below the rim by the step depth and the lid's step is cut back round each post and its web by the clearance, so the lid seats. The cap skirt is not touched. The lid is still a separate piece that never touches a post. Straight faces are cut back by exactly the clearance; round faces are made of facets, so a gap on a round post can differ by a few thousandths of a millimeter.

**Board mounts** add 2 to 6 posts on the floor only, for a circuit board. Give each one its place as the distance from the inside corner (x, y), plus the height, diameter and hole. A mount that meets a wall post, another mount or the wall is refused.

Refused in words: posts that would meet each other (the box is too small), a post wider than the inside of the box, a hole deeper than the post is tall, a hole wider than the post less two walls, a countersink that is wider than the lid edge over the post or deeper than the lid is thick, a mount taller than the room under the lid.

Screw posts are not offered in {{ui:Lid from opening}}, which only makes a lid for an existing part. No holding strength is claimed for a post or a thread; test a print before relying on it. A file saved with screw posts and opened in an earlier lab build gives the plain box.

## Lid from opening

1. Click the top face of the wall of an open part so it is selected, then choose {{ui:Lid from opening}}.
2. The rim must be **one flat face around one opening**. Its outer edge is the outside of the wall and its inner edge is the opening. Round, rectangular and free outlines all work. A rim with two openings, a rim that is not flat, or a face that is gone is refused in words.
3. The lid follows the part when you change it, because it holds the face by name and not by position. If the face disappears, the feature says its rim is lost: pick the rim again.

Outlines are moved by the clearance with straight offsets, so straight edges and arcs move exactly; corners sharper than 60 degrees come out square-cut. Round shapes are built from facets, so volumes follow the Curves setting and are a little under the exact value.

## Saved files

A part whose box has compartments or separate lids is saved in a newer file version (in the lab), and an earlier PartCraft refuses it. A cap, latch, magnets, label or hinge on separate lids is saved in a still newer one. A box with one compartment and one lid is saved as before.

A part that uses a snap-on lid, a sliding lid, a seal groove, latches or a stacking rim is saved in a newer file version (in the lab). An earlier PartCraft refuses the file and does not open it without the lid, the groove, the latches or the rim.

## Refused in words

Compartments narrower inside than two walls, two clearances and 1 mm (the message gives the box size needed), a divider under 0.6 mm, a screw-in lid with compartments, and a seal groove on a plug or both-walls lid with compartments. Separate lids in any style but plug, cap or flat, or with a stacking rim, a seal groove or screw posts; magnets with cap lids; a latch or magnets where a lid has no free side on an outside wall; a label that is too deep, too big or runs into a magnet pocket; a hinge on a lid shorter than 16.6 mm or thinner than 1.5 mm. A divider that would run through a screw post or a board mount. These choices are greyed in the lists where picking them would be refused.

The wall is too thick for the size, the corner radius is more than half the short side, the floor is as thick as the box is high, the step or skirt is deeper than the box allows, or the clearance leaves nothing of the step.

## Not built yet

Compartments of different sizes, a lid for each compartment with more than two rows hinged, magnets in cap lids, and printed tries of the cap, latch, magnet, label and hinge on separate lids. A thread or a bayonet on a lid that is not round, a child lock, a printed swivel for the tether, hinged lids, snap-on or sliding lids made from the opening of an existing part, screw bosses or snap fits on an existing wall of any part, printed tries of the snap-on lid, the sliding lid, the latches, the stacking rim, the seal, the screw-on and bayonet caps and the tether, rims that are not flat, lids on imported meshes, a see-through preview of the lid seated on the box, and Manufacture of the lid have not been tried or are not built. The Exact Solids setting does not build this feature: the part is built by the standard kernel as a whole and shown as a fallback.

To put a locating lip and groove on the rims of two parts you have modelled yourself, see [Lip and groove](topic:lip-and-groove).

To make a box that fits a circuit board file, with posts and connector openings, switch on the **Board to enclosure** add-on and use its **Box for this board** section.

See also [Ready shapes](topic:ready-shapes), [Cutter from outline](topic:cutter-from-outline) and [Printing in 3D](topic:print-3d).
