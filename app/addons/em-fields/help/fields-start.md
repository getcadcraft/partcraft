---
title: Fields: getting started
summary: Thirteen calculators in one tab: wire antennas, eddy currents, capacitance, motor and transformer sheets, cooling, a 3-D full-wave solver, a board in an enclosure, surge waveforms, magnet rotors in 3-D, a generator sheet and a comparison with a measurement. Each shows its check against a formula.
section: start
order: 1
keywords: full-wave, FDTD, cavity resonance, shielding effectiveness, enclosure, slot, surge, lightning, ESD, discharge, generator, synchronous machine, magnet rotor, back EMF, measured comparison, antenna, dipole, monopole, Yagi, method of moments, feed impedance, gain, pattern, eddy current, skin depth, skin effect, bus bar, capacitance, coaxial, parallel plate, capacitance matrix, motor, permanent magnet, induction motor, transformer, cooling, enclosure, thermal, convection, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **Fields** tab in the right panel.
2. Pick a **Calculator**. The boxes under **Inputs** change to what that calculator needs, filled with an example.
3. Type your own values and press **Calculate**.
4. Read **Results**: the figures, then **Checked against a closed form** where a textbook formula exists for your case, then the pictures and notes.
5. Press **Save as CSV** to keep the figures and the curves.

## The calculators

- **Wire antenna.** A dipole, a monopole over ground, a folded dipole, a three-element Yagi or an inverted V. You get the feed impedance, the standing wave ratio on your line, the gain, the pattern in two cuts and the impedance across a band.
- **Eddy currents and skin effect.** A round wire, a rectangular bar or two bars carrying current out and back. You get the skin depth, the resistance at your frequency, the loss per meter and a picture of where the current flows.
- **Capacitance in a cross-section.** A coaxial line, parallel plates with one or two insulating layers, or up to four flat traces over a ground plane with their capacitance matrix.
- **Permanent-magnet motor sheet**, **Induction motor sheet**, **Transformer sheet.** First sizing and equivalent-circuit sheets.
- **Cooling of an enclosure or a board.** Steady temperatures by a thermal network, in still air or with a fan.

- **3-D full-wave solver.** A metal box rung with a pulse (its resonances against the closed form) or a short dipole radiating through absorbing layers (its power against the textbook value).
- **Board in an enclosure.** A trace stub in a thin metal box with a slot: shielding effectiveness at a point outside, by frequency. It takes some seconds.
- **Surge and discharge waveforms.** The lightning voltage impulse, the surge current, the lightning current and the discharge current at your peak, the voltage they induce in a loop and the energy a clamp takes. Values are marked not checked against the standard.
- **Magnet rotor in 3-D.** Block magnets turning past a coil in air: flux linkage, back voltage and harmonics. No iron.
- **Generator sheet.** A three-phase synchronous generator from its reactance, or from the open and short circuit tests.
- **Compare with a measurement.** Paste two curves and read the differences.

## Good to know

- Your inputs are remembered per calculator in this browser. **Reset these inputs** brings back the example.
- Everything is calculated in the page. Nothing is sent anywhere.
- It is an aid for early design, not an approval.
