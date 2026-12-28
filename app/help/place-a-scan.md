---
title: Put a scan where it belongs
summary: Make a practice block, bring it back as a scan, move it away, then put it back by best fit, by three points and by a flat area.
section: tasks
order: 89
keywords: place a scan, align scan, move a scan, scan to model from, reverse engineer, reference mesh, three point, best fit, flat area, stl
---

A scan rarely opens where your design is. {{ui:Place a scan}} moves and turns it, without changing its size. This walkthrough makes its own practice file, so you need nothing to start. It is in the lab build.

## Make the practice file

1. Start a new part and choose {{ui:Box}} on the Features tab. Set the length to 60, the width to 40 and the height to 20.
2. Choose {{ui:Top}} under the view, then {{ui:Fit}}.
3. Click the top face near one corner, about 14 mm and 12 mm in from the edges, and choose {{ui:Hole here}}. The hole off center lets you, and the best fit, tell one end of the block from the other.
4. Press {{key:Mod+K}}, type **Export STL** and choose it. Keep the file.

## Bring it back as a scan

1. In the same part, choose {{ui:Open}} or press {{key:Mod+O}}, and pick the file.
2. Tick {{ui:Import as a reference body}} and choose {{ui:Add to this part}}. The scan is shown see-through, on top of the block.
3. A small card asks whether to put it where it belongs. Choose {{ui:Place a scan}}. Later, the same button is in the properties of the imported mesh.

## Move it away

1. On the {{ui:Typed}} tab, set **Move X (mm)** to 75 and press {{key:Enter}}.
2. Set **Turn about Y (degrees)** to 25 and press {{key:Enter}}. The Y axis points up. The scan now stands clear of the block, as a real scan often does.

## Best fit

1. Choose the {{ui:Best fit}} tab, then {{ui:Fit to the part}}.
2. The scan goes back onto the block and the panel shows the distance left. For this practice file it is 0. A real scan has some scatter, so expect a small number.

## Three points

1. Choose {{ui:Clear placement}}, move and turn the scan away again as above, then choose the {{ui:Three points}} tab.
2. Click three corners of the scan's top face. A dot marks each one.
3. Click the three corners of the block's top face that belong to them, in the same order. The scan moves onto the block, and each pair shows what is left over.

## Flat area

1. Choose {{ui:Clear placement}}. On the {{ui:Typed}} tab set **Move X (mm)** to 75 and **Move Y (mm)** to 15.
2. Choose the {{ui:Flat area}} tab and click the top of the scan. The flat area around your click turns orange.
3. Click the top face of the block. The scan drops so that its top lies on that face. It keeps its place from side to side: a flat area fixes the height and the tilt, not where the scan sits along the face. Use {{ui:Typed}} or {{ui:Three points}} for the rest.

## Keep it or put it back

- {{ui:OK}} keeps the position. Undo takes it back in one step.
- {{ui:Cancel}} or {{key:Esc}} leaves the scan where it was before you opened the panel.
- {{ui:Clear placement}} puts it back where the file has it.

What each way does in full, and its limits, are in [Place a scan](topic:open-meshes#place-a-scan-0-16-in-the-lab).
