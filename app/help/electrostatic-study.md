---
title: Electrostatic study of a section (0.14, in the lab)
summary: Turn the closed profiles of your sketches into a flat or turned electrostatic model: say which metal is at which voltage, then read the capacitance, the field, the largest field and where it is, and the force on a conductor.
section: tasks
order: 72
keywords: electrostatic, electric field, voltage, potential, capacitance, capacitor, permittivity, dielectric, breakdown, insulator, electrode, bushing, connector, sensor, coaxial, parallel plates, equipotential, field strength, force, energy
---

Use {{ui:More}} in the Features toolbar › {{ui:Electrostatic study of sketches…}}. Each closed shape in the sketches you tick is one region: metal at a voltage (or floating), or an insulator. The study works out the voltage everywhere, the electric field, the capacitance between the metal parts, the stored energy and the force on a conductor.

## Steps

1. Draw the metal parts and the insulators as closed shapes in sketches. Parts that touch share an edge, so put them in different sketches; parts that stand apart or sit inside one another (a rod in a sleeve) can share one.
2. Open the study and tick the sketches. Every closed profile gets a row. Choose {{ui:Conductor}} and type its voltage, or tick {{ui:Floating (no net charge)}}; or choose {{ui:Insulator}} and pick a material from the list (air, PTFE, PE, FR-4, glass, alumina, oil, water; the numbers are typical, type your own relative permittivity over them) with an optional breakdown strength in kV/mm.
3. Tick {{ui:Force on it}} for the conductors you want a force on. Choose the edge of the model box: grounded, open space (grounded far away) or insulated (no field through the edge, for a part that goes on past the edge). For a turned part tick {{ui:Turned part (axisymmetric, x is the radius)}}: the sketch is the section, x is the radius and y runs along the axis.
4. Give the depth, choose the mesh, then {{ui:Run}}.

You can also pick a ready case in {{ui:Ready case}} and press {{ui:Load case}}: parallel plates with and without the edge field, a coaxial pair, a coaxial length of a turned part, two layers between plates. Its result is shown beside the textbook formula.

## What you should see

- The voltage (or the field strength) as colors over the model, with equipotential lines and field arrows. {{ui:Arrow spacing}} thins the arrows and {{ui:Hide arrows under}} hides the weak ones; the picture follows at once.
- The capacitance matrix between the conductors, found from the charge on each when it is at 1 V and the others at 0 V; with two conductors, the capacitance between the two with nothing else connected. The stored energy.
- The largest field, its place (marked in the picture) and the profile it is beside. A breakdown strength you gave is checked: a region past it is outlined in red, named in the summary and raised as a ⚠ in the Problems list.
- The force on each conductor you ticked, from the Maxwell stress on a path round it, for the depth you gave (a turned part: along the axis).
- {{ui:Save results (CSV)}} writes the numbers. The study is saved with the part, with its inputs and the numbers of the last run; run it again to draw the picture.

## Alternating voltages and playing a cycle

Each conductor has {{ui:Phase (degrees)}} beside {{ui:Voltage}}; empty means 0, and a number from -360 to 360 is accepted (anything else is refused in words). With every phase 0 nothing changes. With a phase, the conductor's voltage at an angle of the cycle is V cos(angle + phase): a conductor at phase 90 is at 0 V at angle 0 and at +V at angle 270.

1. Give three conductors 100 V and the phases 0, 120 and 240, then {{ui:Run}}. The study solves the problem twice (the cosine part and the sine part), so the wait is about twice as long. The picture shows angle 0.
2. Under the picture, {{ui:Play}} runs the cycle round and round (about 100 degrees a second); the slider sets an angle and stops it, and the arrow keys on the slider step 5 degrees. "Largest field now" follows the angle. The color scale is fixed over the whole cycle and its legend does not change, so frames can be compared. The arrows stay where they are and change length and direction.
3. The numbers give {{ui:Largest field over the cycle}} with its angle and place; a breakdown strength is checked against that value. Stored energy and force are the mean over the cycle. The capacitance matrix does not depend on the voltages, so no phase changes it.
4. {{ui:Save as GIF}} paints 36 frames (one for each 10 degrees) at the size of the picture, with the angle in a corner, into a looping GIF file that opens in a browser as a moving picture. {{ui:Cancel}} stops it.
5. A floating conductor works too: its voltage at each moment follows from zero net charge.
6. If the system asks for reduced motion, Play is still offered but nothing moves until you press it.

This is slow alternation: every moment is the steady field of the voltages at that moment. It says nothing of losses, currents or radiation, and there is no frequency box.

## Good to know

- It is a steady, linear model with no charge in the insulators. A flat model is per meter of depth, times the depth you give.
- The largest field at a sharp corner depends on the mesh: a finer mesh gives a higher value there. With {{ui:Fine}} the study also solves the normal mesh and shows both values. Round the corner in the sketch for a value you can rely on. Along a smooth conductor the value is steady.
- A grounded edge close to the profiles adds capacitance to ground; open space puts the grounded edge at least four sizes away.
- A drafting aid, not an engineering approval.

## Next

- [Magnet study of a sketch](topic:magnet-study)
- [Magnetic fields in 2-D (tutorial)](topic:magnetic-fields-2d)
