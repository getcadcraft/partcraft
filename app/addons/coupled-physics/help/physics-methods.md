---
title: Coupled physics: methods, checks and limits
summary: How each Coupled physics calculator works, the textbook case it is checked against, and what it leaves out.
section: reference
order: 2
keywords: equivalent circuit, single particle model, Butler-Volmer, ray tracing, Seidel, transfer matrix, ABCD law, Scharfetter-Gummel, ideal diode law, Butterworth-Van Dyke, limits, accuracy
---

## Battery cell

Equivalent circuit: open-circuit voltage from your table, a series resistance and one resistor-capacitor pair, stepped exactly for constant current. Heat is current times the gap between open-circuit and terminal voltage. Single particle: diffusion in one sphere per electrode with reaction kinetics at the surface; checked against the exact series for a sphere under constant flux, and it conserves lithium. No electrolyte transport, no aging, one temperature for the cell.

## Lens system and reflector

A paraxial trace gives the focal data; exact rays through conic surfaces give the spot; the Seidel sums give the third-order aberrations. Checks: the lens maker's formula, the thin-lens spherical aberration formula, and the exact place where a sphere's edge ray crosses the axis. The stop is the first surface, the object is far away, and there is one wavelength.

## Thin-film stack

The characteristic matrix of each film at any angle and polarization, with absorbing layers. Checks: the bare-surface formula, the quarter-wave layer, the quarter-wave mirror, and energy conservation. Flat, uniform, fully coherent films.

## Gaussian beam

The complex beam parameter carried through free space and a thin lens. Checked against the published closed form for the new waist.

## Semiconductor junction

Poisson's equation and the two carrier continuity equations on a mesh that is fine across the junction, with the Scharfetter-Gummel flux. Checks: the built-in potential, the peak field, and the ideal diode law at moderate forward voltage. Constant mobilities, one dimension, no breakdown.

## Piezo element

The exact impedance of a plate vibrating through its thickness, and the four-element circuit fitted to its first resonance. Checks: the two resonances and the coupling factor recovered from them. No side modes, no load.

## Round two calculators

Joule heating: finite volumes, a loop between the electrical and the thermal problem, checked against the 1-D parabola, the lumped balance and the lumped time constant. Porous-electrode cell: the standard electrode equations with a surface film; the open-circuit curves and parameters are generic, not any real cell; lithium and charge are conserved. Sensors: closed forms with a finite-element cross-check; the squeeze-film formula was recalled from memory. Drive: force waves from the field harmonics you give, a ring for the stator, radiation of a long cylinder. Junction in 2-D: nonlinear Poisson at reverse bias. Waveguides: the slab exactly, a rectangular core by the effective-index method and by a scalar solver. Stray light: seeded Monte Carlo with diffuse surfaces.
