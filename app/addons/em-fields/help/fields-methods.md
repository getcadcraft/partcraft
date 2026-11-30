---
title: Fields: methods, checks and limits
summary: How each Fields calculator works, the textbook case it is checked against, and what it leaves out.
section: reference
order: 2
keywords: method of moments, finite element, skin depth, Bessel, capacitance matrix, equivalent circuit, Churchill and Chu, thermal network, limits, accuracy
---

## Wire antenna

The thin-wire electric-field integral equation, solved by the method of moments with triangle-shaped current pieces along each wire. The check is the thin half-wave dipole: 73.1 + j42.5 ohms and 2.15 dBi. A real wire has thickness, so the calculated resistance is a few ohms above the formula and gets closer as the wire thins. Wires are perfect conductors; ground is perfect and flat or absent. No insulation, no real earth, no matching network.

## Eddy currents and skin effect

Finite elements on the cross-section for the magnetic vector potential at one frequency, with each conductor carrying the total current you give. The check for a round wire is the exact formula with Bessel functions. Straight, long conductors only; constant permeability; the air box wall is several widths away.

## Capacitance

Finite elements for the electric potential. The capacitance matrix is the charge on each conductor when one is at 1 V and the rest are grounded. Checks: the coaxial formula and the plate formula without edges. Flat cross-sections only; round conductors are not offered among traces.

## Motor and transformer sheets

Textbook formulas with the source of each in the calculator's code: the magnet-and-gap circuit, the EMF equation, the per-phase equivalent circuits, the open-circuit and short-circuit tests, the area-product method. The induction motor and transformer examples reproduce worked examples from a standard machines textbook. No saturation, no slot detail, no temperature rise.

## Cooling

Nodes joined by conductances: natural convection from published correlations for upright and flat plates, forced flow along a flat plate, radiation to the room, and a fan as an energy balance. Each node is one temperature, so there are no hot spots and no flow pattern. Use it to see whether a design is roughly comfortable or clearly not.

## 3-D full-wave solver

Finite differences in the time domain on a Yee grid, in 64-bit numbers, with convolutional absorbing layers. Checks: the resonances of an empty metal box against the closed form and against the exact dispersion relation of the grid, and a short dipole's radiated power against the textbook formula. Cubic cells, perfect metal and staircase edges; the layers are good to about 60 dB at right angles. Frequencies are as sharp as the run is long.

## Board in an enclosure

The same solver, run with and without a thin metal box that has one slot, with a current stub inside for the board. The shielding is the ratio of the field at a point outside. By reciprocity the same number describes a field coming in from that point. The slot rule of thumb is shown as a guide only. The result is a comparison of designs, not a test.

## Surge and discharge waveforms

Double exponentials (and a Heidler function for the 8/20 current) fitted to the stated front and half-value times; the discharge current fitted to its four specified numbers. The numbers were written from memory and have not been checked against the standards. The loop voltage uses the mutual inductance of a wire and a rectangle.

## Magnet rotor in 3-D

Surface poles on the block faces, integrated by Gauss quadrature; flux through the coil by quadrature; the back voltage from the change of flux linkage with angle. Checks: a current loop, a long wire, the on-axis closed form of a block magnet and the far dipole. No iron.

## Generator sheet

The per-phase circuit with a complex solution; round rotor only. Check: the power limit against a sweep of the load angle.
