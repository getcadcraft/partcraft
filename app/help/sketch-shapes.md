---
title: More rectangles, circles, polygons, slots, chamfers and construction lines
summary: Draw a rectangle from its center, at an angle or with rounded corners; a circle through two or three points or tangent to three; a polygon from a side or around a circle; slots by overall length, from the center or along an arc; a line from its midpoint; chamfer a sketch corner; and add endless construction lines.
section: tasks
order: 16
keywords: center rectangle, centre rectangle, three point rectangle, rotated rectangle, angled rectangle, rounded rectangle, corner radius, two point circle, three point circle, tangent circle, incircle, inscribed circle, polygon, side length, circumscribed, inscribed, around a circle, hexagon, octagon, slot, overall slot, center slot, arc slot, curved slot, midpoint line, symmetric line, sketch chamfer, chamfer corner, bevel corner, construction line, infinite line, xline, endless line, bisector, parallel line, perpendicular line, tangent line
---

These tools are under {{ui:More}} at the end of the sketch tools, in the group after {{ui:Polygon}} and {{ui:Slot}}. In the Feature tree style's ribbon, the rectangle and circle buttons on the Sketch tab are split buttons: click the arrow beside them for the other ways to draw one; the rest are under {{ui:More}} in the Draw panel, the chamfers under {{ui:More}} in the Edit panel, and the endless lines in the Construction lines panel. Each shape is one undo step, and {{key:Esc}} drops a shape you have started. The status bar says what to click next.

Every shape is made of the plain sketch geometry (points, lines, circles and arcs) with the relations that keep its shape, so it builds on the mesh kernel and in the Exact Solids add-on like anything you draw yourself. With **Add relations** on, a click on a point or a line joins the shape to it.

## Rectangles

| Tool | How to draw | Relations it adds |
|---|---|---|
| {{ui:Rectangle from center}} | Click the center, then a corner | Horizontal and vertical sides, a construction diagonal and a center point held at its middle (Midpoint). Drag or place the center point and the rectangle stays around it. Hold {{key:Shift}} at the corner click for a square (in the lab) |
| {{ui:Rectangle at an angle}} | Click both ends of one side, then a point the opposite side passes through | One Perpendicular and two Parallel relations, so it stays a rectangle at any angle |
| {{ui:Rounded rectangle}} | Click two opposite corners, then type the corner radius | Four corner arcs, tangent to the sides; one Radius dimension drives all four (the other three are Equal) |

The corner radius must be less than half the shorter side.

## Circles

| Tool | How to draw |
|---|---|
| {{ui:Circle, two points}} | Click both ends of a diameter |
| {{ui:Circle, three points}} | Click three points the circle passes through. Three points in one line make no circle, and the status bar says so |
| {{ui:Circle tangent to three}} | Click three lines, circles or arcs, each near where the circle should touch it. Of all the circles that touch all three, you get the one whose touching points are nearest your clicks: click inside a triangle for the circle inside it, outside one side for the circle out there. It gets a Tangent relation to each |

## Polygons

{{ui:Polygon}} draws a regular polygon from its center and one corner. Two more ways:

- **{{ui:Polygon from a side}}**: click both ends of one side, then type the number of sides (3 to 64). The polygon lies on the left of the side as you drew it (from the first click toward the second): draw the side the other way round to put it on the other side.
- **{{ui:Polygon around a circle}}**: click the center, then the middle of one side, then type the number of sides. The construction circle touches every side (its radius is the distance across flats divided by two). A second construction circle runs through the corners and keeps the polygon regular.

## Slots

{{ui:Slot}} draws a straight slot from the centers of its two round ends. Three more ways:

| Tool | How to draw |
|---|---|
| {{ui:Slot, overall length}} | Click the two tips of the slot (its overall length), then a point that sets the width. The slot must be longer than it is wide |
| {{ui:Slot from center}} | Click the middle of the slot, then the center of one end, then a point that sets the width. A construction axis joins the two end centers, and the middle point stays at its middle |
| {{ui:Arc slot}} | Click the center of the arc the slot follows, then the center of its first end. Move the pointer the way the slot should turn, click the center of its other end, then click a point that sets the width. The slot is two arcs about the same center and two half-circle ends, tangent where they meet. It may turn more than half a circle; the ends must not meet |

## Line from its midpoint

{{ui:Line from midpoint}}: click the middle of the line, then one end. The other end goes as far the other way, and a point at the middle keeps it there (Midpoint relation). Drag that point and the line moves with it.

## Chamfer a sketch corner

A sketch chamfer cuts a corner where two lines meet with a straight line, as {{ui:Fillet}} rounds one. Click the corner **just inside the line the first distance runs along**, then type the sizes.

| Tool | What you type |
|---|---|
| {{ui:Chamfer, equal distances}} | One distance, taken along both lines |
| {{ui:Chamfer, two distances}} | The distance along the first line, then along the other |
| {{ui:Chamfer, distance and angle}} | The distance along the first line, then the chamfer's angle to that line in degrees. The angle must leave room for the corner's own angle |

A distance longer than its line is refused. The chamfer line has no dimension of its own yet: give it one with {{ui:Dimension}} if you want it to stay that size when the corner moves. To bevel edges of the solid, use the {{ui:Chamfer}} feature on the part: see [Round, bevel and hollow](topic:fillet-chamfer-shell).

## Endless construction lines

An endless construction line runs across the whole sketch, edge to edge of the view however far you zoom out. It is construction geometry: it never becomes part of a profile, and features ignore it. Use it to line things up, as a mirror line or as a reference for dimensions and relations. Two of its points are stored (the second only gives its direction); a line through them is all that counts.

| Tool | How to draw | Relation it adds |
|---|---|---|
| {{ui:Endless line, two points}} | Click two points it passes through | |
| {{ui:Endless horizontal line}}, {{ui:Endless vertical line}} | Click one point | Horizontal or Vertical |
| {{ui:Endless line at an angle}} | Click one point, then type the angle in degrees (counter-clockwise from the right) | |
| {{ui:Endless bisector}} | Click two lines that cross. It halves the angle on the side between your two clicks, and its point stays where the lines cross | |
| {{ui:Endless parallel line}}, {{ui:Endless perpendicular line}} | Click a line, then a point it passes through | Parallel or Perpendicular |
| {{ui:Endless tangent line}} | Click a circle or an arc where the line should touch it | Tangent |

A part with an endless line is saved as file version 8, so versions before 0.13, which would draw it as a short line, say the file is from a newer version.
