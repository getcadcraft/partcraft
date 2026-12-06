---
title: Stückliste, Explosionsdarstellungen und bewegliche Bauteile
summary: Bauteilen eine Nummer, Bezeichnung und einen Werkstoff geben, die Stückliste lesen und herunterladen, Explosionsdarstellungen mit Schritten oder automatisch erstellen, Bauteile ohne Verbindung von Hand bewegen, Gelenkgrenzen setzen und die ganze Baugruppe als STL, 3MF oder Stückliste exportieren.
keywords: Stückliste, bom, Teileliste, Teilenummer, Werkstoff, Dichte, csv, Explosionsdarstellung, explodieren, zusammenklappen, Spurlinien, Bauteil bewegen, ziehen, Gizmo, verschieben, drehen, Gelenkgrenzen, Baugruppenexport, Montageschritt, Baugruppenzeichnung, Ballons
from: a59001ac
---

Diese Werkzeuge befinden sich im rechten Bereich einer Baugruppe (siehe [Baugruppe aufbauen](topic:build-assembly)).

## Bauteileigenschaften

Wählen Sie ein Bauteil in der Liste links. Unter **Bauteileigenschaften** legen Sie fest:

- **Teilenummer** (bis zu 40 Zeichen) und **Beschreibung** (bis zu 200).
- **Werkstoff**: ein gängiger Werkstoff mit seiner Dichte, oder **Eigene Dichte…**, um eine Dichte in g/cm³ einzutippen. Der Bereich zeigt dann die Masse des Bauteils.

Die Eigenschaften gehören zum Bauteil, daher teilen sich alle Kopien davon dieselben Werte. Sie werden in der Baugruppendatei gespeichert.

## Stückliste

Ist nichts ausgewählt ({{key:Esc}}), zeigt der Bereich die **Stückliste**: eine Zeile pro Bauteil mit Positionsnummer, Menge (wie viele Kopien es gibt), Teilenummer, Name, Werkstoff und Masse. Die Positionsnummern folgen der Reihenfolge, in der die Bauteile erstmals in der Liste erscheinen. Massen ergeben sich aus dem Volumen jedes Bauteils (des facettierten Volumenkörpers, den der Mesh-Kernel erstellt, bei runden Bauteilen etwas zu niedrig) und seinem Werkstoff. Ein Bauteil ohne Werkstoff hat keine Masse, und dann gibt es auch keine Gesamtmasse.

Enthält die Baugruppe [Unterbaugruppen](topic:build-assembly), bietet **Liste** drei Formen: **Nur Bauteile (jedes Bauteil)** (jedes Bauteil einmal, wo immer es sitzt), **Oberste Ebene** (die eigenen Bauteile der Baugruppe und je eine Zeile für jede verschiedene Unterbaugruppe mit ihrer Menge) und **Eingerückt** (jede Unterbaugruppe, gefolgt von dem, was eine davon enthält, nummeriert 2.1, 2.2 …). Die Masse einer Unterbaugruppe ist die Summe ihrer Bauteile und wird nur angezeigt, wenn alle einen Werkstoff haben.

{{ui:CSV herunterladen}} speichert die angezeigte Liste als CSV-Datei (auch über **Exportieren › Stückliste (CSV)**). Sie öffnet sich in jedem Tabellenprogramm. Text, der mit = oder + beginnt, erhält einen vorangestellten Apostroph, damit ein Tabellenprogramm ihn nicht als Formel ausführt.

## Explosionsdarstellungen

Eine Explosionsdarstellung zieht die Bauteile für Bilder auseinander. Sie ändert nie die Verbindungen oder die tatsächlichen Positionen der Bauteile: Speichern, Kollisionsprüfungen und Exporte verwenden die echten Positionen.

1. Wählen Sie bei nichts Ausgewähltem unter **Explosionsdarstellungen** {{ui:Neue Ansicht}}.
2. Setzen Sie unter **Schritt hinzufügen** einen Haken bei den Bauteilen, die der Schritt bewegt. Wählen Sie eine **Richtung** (+X … −Z, die Normale einer Fläche, die Sie anklicken, oder **Pfeil in der Ansicht ziehen**) und eine **Strecke**, dann {{ui:Schritt hinzufügen}}. Mit **Ziehen** ziehen Sie den Pfeil und lassen ihn los: Der Schritt übernimmt die Richtung und die Strecke, die Sie gezogen haben.
3. Fügen Sie weitere Schritte hinzu. Sie laufen nacheinander ab.
4. Ziehen Sie den Schieber zwischen **Montiert** und **Explodiert**, um die Ansicht zu animieren. Gestrichelte Spurlinien laufen von der Ruheposition jedes Bauteils zu seiner jetzigen Lage.

{{ui:Auto (radial)}} bewegt jedes Bauteil außer dem festen von der Mitte der Baugruppe weg. {{ui:Auto (Verbindungen)}} bewegt jedes verbundene Bauteil (mit allem, was darunter verbunden ist) entlang der Flächennormale seiner Verbindung nach außen. Sie können mehrere benannte Ansichten behalten. Wählen Sie eine unter **Ansicht** aus, oder **Montiert**, um die Bauteile zurückzusetzen. Ansichten werden in der Baugruppendatei gespeichert.

## Ein Bauteil von Hand bewegen

Nur ein Bauteil ohne Verbindung zum festen Bauteil lässt sich von Hand bewegen. Das feste Bauteil bleibt stehen, Verbindungen setzen den Rest. Wählen Sie es aus und unter **Von Hand bewegen**:

- Geben Sie **ΔX, ΔY, ΔZ** ein und wählen Sie {{ui:Bewegen}}, oder wählen Sie eine Achse und einen **Winkel** und dann {{ui:Drehen}} (um die Mitte des Bauteils).
- {{ui:Zum Bewegen ziehen}} zeigt Pfeile am Bauteil: Ziehen Sie einen Pfeil, um entlang dieser Achse zu bewegen, oder ein Quadrat, um in einer Ebene zu bewegen. {{ui:Zum Drehen ziehen}} zeigt Ringe zum Drehen. Jeder Zug ist ein Schritt für {{ui:Rückgängig}}. {{key:Esc}} blendet die Pfeile aus.

## Gelenkgrenzen

Wählen Sie ein Gelenk aus, das sich bewegt, und setzen Sie unter **Grenzen** einen Haken bei **… zwischen den Grenzen halten** für einen seiner Werte. Legen Sie dann **Minimum** und **Maximum** fest. Jeder Wert bleibt innerhalb seiner eigenen Grenzen, sein Schieber deckt nur diesen Bereich ab, und **Die Bewegung auf Kollisionen prüfen** läuft nur zwischen ihnen. Ein Zylindergelenk kann seinen Winkel, seinen Versatz oder beides begrenzen. Ändern Sie den Typ des Gelenks, fallen Grenzen für Werte weg, die der neue Typ nicht hat.

## Die ganze Baugruppe exportieren

In einer Baugruppe schreibt das Menü {{ui:Exportieren}} die ganze Baugruppe mit jedem Bauteil an seiner Stelle:

- **Zeichnung (PDF)** öffnet das Zeichnungsblatt der Baugruppe und speichert es: [Baugruppenzeichnungen, Ballons, Stückliste und Revisionen](topic:assembly-drawing). {{ui:Zeichnungsblatt}} in der Symbolleiste und unter der Stückliste öffnet es zum Bearbeiten.
- **STEP AP242 / AP214** ist in dieser Version noch nicht umgesetzt: Sie brauchen einen exakten Kernel, daher sind sie ausgegraut. Exportieren Sie stattdessen das STEP (exakter Volumenkörper) jedes Bauteils direkt aus dem Bauteil.
- **STL**: ein Netz aus allen Bauteilen. **3MF**: jedes Bauteil einmal, an jeder Kopie platziert.
- Um die Bauteile zu drucken, jedes flach auf dem Druckbett liegend, verwenden Sie {{ui:Exportieren}} › {{ui:Bauteile zum Drucken (Baugruppe auf dem Druckbett)…}}: siehe [Bauteile einer Baugruppe drucken](topic:print-assembly-parts).
- **Stückliste (CSV)**.
- **Robotbeschreibung (URDF, MJCF, SDF)**: siehe [Robotbeschreibung exportieren](topic:export-robot).

## Grenzen

- Das STEP der Baugruppe ist in dieser Version noch nicht umgesetzt (es braucht einen exakten Kernel).
- Eine Explosionsdarstellung ist ein Bild: auf dem Bildschirm und in der isometrischen Ansicht der [Baugruppenzeichnung](topic:assembly-drawing).
