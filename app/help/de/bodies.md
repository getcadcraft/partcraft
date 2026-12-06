---
title: Körper teilen, verbinden, verschieben, skalieren und entfernen; Pfadmuster
summary: Mit exakten Volumenkörpern eigene Körper erzeugen, einen Körper mit einer Ebene, einer ebenen Fläche oder einer Linie in zwei Teile schneiden, danach verbinden, ausschneiden oder schneiden, verschieben, drehen, ausrichten oder kopieren, skalieren, aus dem Bauteil entfernen und jeden einzeln exportieren.
keywords: teilen, Körper teilen, in zwei schneiden, Scheibe, Hälften, Teile, Körper, mehrere Körper, neuer Körper, kombinieren, boolesch, verbinden, ausschneiden, schneiden, Werkzeugkörper behalten, Körper verschieben, Körper kopieren, Körper drehen, ausrichten, verschieben, skalieren, ungleichmäßig skalieren, strecken, Körper entfernen, löschen, Steg, dünne Wand, Zellen, geschlossene Zellen, Ebenen, Hüllkörper, Rohteil, Verpackung, Hülle, Körper ausblenden, ausgeblendete Körper aus Exporten lassen, Pfadmuster, Muster entlang einer Kurve, kurvengesteuertes Muster, exakte Volumenkörper
from: c00f360f
---

:::note
**Körper brauchen den Add-on Exact Solids.** Schalten Sie ihn im Kernel-Menü der Statusleiste ein (oder unter {{ui:Einstellungen}} › {{ui:Allgemein}} › {{ui:Add-ons}}). Der Standard-Kernel behält einen Volumenkörper. Ist der Add-on ausgeschaltet, sagen die Werkzeuge unten „braucht Exact Solids“. Ein Bauteil mit solchen Schritten wird trotzdem gebaut, aber diese Schritte werden ausgelassen. [Was noch nicht umgesetzt ist](topic:not-built-yet) listet auf, was Exact Solids nicht baut.
:::

Ein Bauteil kann mehr als einen Volumenkörper enthalten. Jeder einzelne, getrennte Volumenkörper ist ein **Körper**. Die meisten Features ergänzen oder schneiden jeden Körper, den sie berühren. Die Werkzeuge auf dieser Seite arbeiten auf ganzen Körpern, die Sie auswählen. Sie befinden sich im Menü {{ui:Mehr}} der Gruppe Features: {{ui:Kombinieren}}, {{ui:Körper bewegen}}, {{ui:Körper skalieren}}, {{ui:Teilen}}, {{ui:Zellen}}, {{ui:Steg}}, {{ui:Hüllkörper}} und {{ui:Körper entfernen}} (auch in der Gruppe Körper des Menübands). {{ui:Pfadmuster}} kopiert entlang einer Kurve.

## Einen eigenen Körper erstellen

Stellen Sie die **Operation** einer Extrusion oder einer Drehung in deren rechtem Bereich auf **Neuer Körper** (Sweeps und Lofts haben sie auch). Der neue Volumenkörper bleibt getrennt, auch dort, wo er die anderen überlappt. **Schnittmenge** behält nur die Überlappung der neuen Form mit dem, was schon vorhanden ist.

Körper werden nach dem Feature benannt, das sie begonnen hat: „Extrude2“. Eine Kopie wird nach ihrem Original und dem Feature benannt, das sie kopiert hat: „Extrude2, Kopie 1 von Move1“. Die Namen bleiben gleich, wenn Sie Maße weiter oben ändern, sodass die Features, die einen Körper verwenden, ihn weiterhin finden. Bei zwei oder mehr Körpern listet das Bauteilpanel (Klick auf leeren Raum) sie mit ihren Volumen auf.

## Einen Körper umbenennen oder ausblenden

Klicken Sie in der Ansicht auf leeren Raum, um das Bauteilpanel zu sehen. Seine Körperliste (sie erscheint, wenn das Bauteil zwei oder mehr Körper hat) hat in jeder Zeile ein Namensfeld und eine Schaltfläche {{ui:Ausblenden}}.

- **Umbenennen:** Tippen Sie einen neuen Namen in das Feld und drücken Sie {{key:Enter}} oder klicken Sie woanders hin. Alle Panels verwenden ihn dann: Kombinieren, Körper bewegen, die Muster. Leeren Sie das Feld, um zum Namen des Features zurückzukehren, das den Körper erstellt hat.
- **Ausblenden:** Klicken Sie in seiner Zeile auf {{ui:Ausblenden}}. Der Körper verschwindet aus der Ansicht, und Klicks gehen durch ihn hindurch, sodass Sie Flächen dahinter wählen können. {{ui:Einblenden}} holt ihn zurück. {{ui:Alle einblenden}} holt alle ausgeblendeten Körper zurück.

Ausblenden ändert nur die Ansicht. Ein ausgeblendeter Körper wird weiterhin gebaut, im Volumen und in den Messungen gezählt und von den Exporten geschrieben. Namen und ausgeblendete Körper werden in der Bauteildatei gespeichert, und jede Änderung ist ein Schritt von {{ui:Rückgängig}}.

**Ausgeblendete Körper aus Exporten lassen.** Unter der Körperliste steht ein Kontrollkästchen mit diesem Namen. Ist es aus (der Standard, und so verhalten sich alle älteren Dateien), schreiben STL, 3MF und STEP jeden Körper, ausgeblendet oder nicht. Ist es an, lassen diese drei die ausgeblendeten Körper weg, und die Statuszeile sagt, wie viele es sind. Nur die drei Exporte ändern sich: Bildschirm, Volumen, Körperliste und die übrigen Exporte des Bauteils bleiben, wie sie sind. Die Wahl wird in der Bauteildatei gespeichert (Dateiversion 8) und ist ein Schritt von {{ui:Rückgängig}}.

## Körper kombinieren

1. Halten Sie {{key:Shift}} und klicken Sie auf eine Fläche des **Zielkörpers**, dann auf eine Fläche jedes **Werkzeugkörpers**.
2. Wählen Sie {{ui:Mehr}}, dann {{ui:Kombinieren}}.
3. Wählen Sie im rechten Bereich die **Operation**:

| Operation | Ergebnis |
|---|---|
| Verbinden | Der Zielkörper und die Werkzeugkörper werden zu einem Körper |
| Ausschneiden | Die Werkzeugkörper werden vom Zielkörper abgezogen |
| Schnittmenge | Nur was Zielkörper und alle Werkzeugkörper gemeinsam haben, bleibt erhalten |

**Zielkörper** ist der, der seinen Namen behält. Setzen oder entfernen Sie den Haken bei **Werkzeugkörper**, oder verwenden Sie **In der Ansicht wählen** und klicken Sie auf ihre Flächen. **Werkzeugkörper behalten** lässt die Werkzeuge zusätzlich an ihrem Platz (praktisch für eine Form und ihren Kern). Wurde ein Werkzeugkörper schon von einem früheren Kombinieren verbraucht, sagt das Panel es, statt einen anderen Körper zu wählen.

## Einen Körper teilen

{{ui:Teilen}} schneidet einen Körper mit einer Ebene in zwei Teile und behält beide Stücke als Körper im Verlauf, damit Sie sie benennen, ausblenden und an einem von beiden weiterarbeiten können. Dafür brauchen Sie Exact Solids. Im Standard-Kernel steht in der Zeile „Teilen“ „Teilen braucht Exact Solids“, das Feature wird ausgelassen, und der Rest des Bauteils wird gebaut.

1. Wählen Sie {{ui:Mehr}}, dann {{ui:Teilen}}. Halten Sie vorher {{key:Shift}} und klicken Sie auf eine Fläche, dann ist deren Körper der zu teilende.
2. **Körper:** ein Körper oder **Jeder Körper, den die Ebene schneidet**. {{ui:Wählen}} nimmt einen Klick auf den Körper in der Ansicht.
3. **Schneidebene:** eine Grundebene, eine Bezugsebene aus der Liste, eine Skizze mit einer geraden Linie aus der Liste oder {{ui:Wählen}}, dann klicken Sie auf eine ebene Fläche oder eine Ebene in der Ansicht. Eine Bezugsebene kann versetzt, geneigt oder genau zwischen zwei Ebenen liegen ([Bezugsebenen, Achsen und Punkte](topic:reference-geometry)).
4. **Behalten:** beide Teile, nur die Seite, in die die Normale der Ebene (ihr Pfeil) zeigt, oder nur die andere Seite.

Teil 1 liegt auf der Seite, in die die Normale zeigt, und Teil 2 auf der anderen Seite. Sie heißen „Extrude1, positive Seite von Split1“ und „Extrude1, negative Seite von Split1“. Jedes Teil behält seine eigene Kennung, wenn Sie eine Größe weiter oben ändern oder ein Feature hinzufügen. So bleibt eine Verrundung oder ein Schnitt, den Sie an einem Teil gemacht haben, an diesem Teil. Die beiden Volumen ergeben zusammen genau das Volumen des geteilten Körpers, und ein hohler Körper behält seinen Hohlraum auf beiden Seiten. Ein Körper, den die Ebene nicht schneidet, bleibt unverändert. Eine Ebene, die keinen Körper schneidet, wird mit Worten abgelehnt.

**Eine Skizze als Schneidwerkzeug.** Eine Skizze mit genau einer geraden Linie schneidet entlang dieser Linie: die Ebene durch sie, entlang der Normalen der Skizze, Teil 1 links von der Richtung der Linie, wenn Sie entlang der Skizzennormalen blicken. Mehrere Linien, Bögen, Kreise oder Kurven in einer Skizze schneidet Exact Solids noch nicht: Dann wird das ganze Bauteil mit dem Standard-Kernel gebaut, die Zeile „Teilen“ sagt das, und die Statuszeile nennt den Schritt.

**Ein Teil exportieren.** Bei zwei oder mehr Körpern hat jede Zeile der Körperliste im Bauteilpanel ein Menü {{ui:Exportieren…}}: Wählen Sie STL, 3MF oder STEP, und nur dieser Körper wird allein geschrieben, benannt nach dem Bauteil und dem Teil. Mit eingeschaltetem Exact Solids enthält das STEP die echten Flächen des Teils (die Statuszeile sagt „als exakter Volumenkörper“). Wurde das Bauteil mit dem Standard-Kernel gebaut, ist es ein facettierter Volumenkörper, und die Statuszeile sagt das. Die Exportbefehle des ganzen Bauteils schreiben jeden Körper, ausgeblendet oder nicht, es sei denn, Sie haben **Ausgeblendete Körper aus Exporten lassen** angehakt.

Was beim Teilen nicht geht: mehrere Linien oder eine Kurve einer Skizze als Schneidwerkzeug, eine gekrümmte Fläche oder ein anderer Körper als Schneidwerkzeug, gleich große Teile mit Verbindern und das Teilen nur einer Fläche (nicht eines Volumenkörpers). Das Ausblenden eines Teils ändert nur die Ansicht. Die Datei eines Bauteils mit einem Teilen wird als neuere Version (8) gespeichert, damit ein älteres PartCraft das sagt, statt das Feature wegzulassen.

## Körper verschieben oder kopieren

1. Wählen Sie {{ui:Mehr}}, dann {{ui:Körper bewegen}}. Der neueste Körper ist angehakt. Haken Sie die an, die Sie verschieben wollen.
2. Wählen Sie die Art **Verschieben**:

| Verschieben | Was Sie festlegen |
|---|---|
| Verschieben (Translation) | **ΔX**, **ΔY**, **ΔZ** in Millimetern |
| Punkt zu Punkt | **Von** und **Bis**: klicken Sie nahe am Ende einer Kante, auf ein Punkt-Feature oder eine Stelle auf einer Fläche |
| Drehen um eine Achse | **Achse** (X, Y, Z, ein Achsen-Feature oder **Wählen**: eine gerade Kante, ein Kreis oder ein Zylinder) und **Winkel (°)** |
| Fläche auf Fläche oder Ebene ausrichten | **Zu verschiebende Fläche** (eine ebene Fläche des Körpers), **Auf** (eine ebene Fläche oder eine Ebene) |

Ausrichten dreht den Körper, sodass seine Fläche auf der anderen Fläche liegt, Fläche auf Fläche, und schiebt ihn dann nur entlang der Normalen dieser Fläche. **Gleiche Richtung** dreht ihn in die andere Richtung. **Kopieren** behält das Original und fügt die verschobene Kopie als neuen Körper hinzu.

## Einen Körper skalieren

1. Wählen Sie {{ui:Mehr}}, dann {{ui:Körper skalieren}}, und setzen Sie Haken bei den Körpern.
2. Geben Sie einen **Maßstab** ein, oder entfernen Sie den Haken bei **Gleichmäßig** und geben Sie **Maßstab X**, **Maßstab Y** und **Maßstab Z** ein (entlang der Weltachsen).
3. **Um** ist der Punkt, der unverändert bleibt: die Mitte des Kastens der Körper oder ein Punkt, den Sie wählen.

Derselbe Faktor auf allen drei Achsen ist für jede Form exakt: Ein Zylinder bleibt ein Zylinder, eine Kugel eine Kugel. Verschiedene Faktoren sind für Körper mit ebenen Flächen und geraden Kanten exakt (ein Quader, ein Prisma, ein Keil). Ein Kreis würde zur Ellipse, und die kann Exact Solids nicht bauen. Ein gekrümmter Körper mit verschiedenen Faktoren wird deshalb nicht angenähert, sondern das ganze Bauteil wird mit dem Standard-Kernel gebaut. Die Zeile „Skalieren“ sagt das, und die Statuszeile nennt den Schritt. Skalierungsfaktoren müssen größer als null sein (zum Spiegeln verwenden Sie {{ui:Spiegeln}}).

## Hüllkörper

{{ui:Hüllkörper}} (unter Mehr) macht einen **neuen Körper**, einen Quader oder einen Zylinder, um die angehakten Körper herum, oder um das ganze Bauteil, wenn nichts angehakt ist: Rohteil zum Ausschneiden oder Verpackung. Er wird in den eigenen X-, Y- und Z-Achsen des Bauteils aus dem exakten Kasten dieser Körper gebaut (ein rundes Bauteil wird nicht nach seinen Facetten gemessen). Er wird neu erstellt, wenn sich das Bauteil ändert, sodass er es weiter umschließt. Die umschlossenen Körper bleiben unverändert.

- **Form:** Quader, oder Zylinder mit einer **Achse** X, Y oder Z. Der Radius eines Zylinders ist die halbe Diagonale des Kastens quer zu seiner Achse, plus das Übermaß.
- **Übermaß:** eine Zahl für alle Seiten, oder setzen Sie einen Haken bei **Unterschiedliches Übermaß auf jeder Seite** und tippen Sie −X, +X, −Y, +Y, −Z und +Z ein. Ein Zylinder nimmt seine beiden axialen Seiten aus diesen Werten und seinen Radius aus der ersten Zahl.
- Beispiel: Ein Quader 100 x 60 x 20 mit einem Übermaß von 5 ergibt einen Quader 110 x 70 x 30 = 231000 mm³. Ein Zylinder um Z ohne Übermaß hat das Volumen π (50² + 30²) x 20.

Er braucht Exact Solids (er erzeugt einen zweiten Körper). Der Standard-Kernel sagt „braucht Exact Solids“ und lässt den Schritt aus. Das Volumen des Bauteils zählt jeden Körper, auch den Hüllkörper. Verwenden Sie {{ui:Ausblenden}} oder {{ui:Körper entfernen}}, um ihn von dem fernzuhalten, was Sie exportieren.

## Zellen aus Ebenen

{{ui:Zellen}} (unter Mehr) schneidet einen Körper oder jeden Körper mit zwei oder mehr Ebenen und behält **jede Zelle**, die die Ebenen ausschneiden, als eigenen Körper. Es ist das Teilen, mehrfach Ebene für Ebene in einem Schritt, daher teilen sich die Zellen ihre Schnittflächen und ihre Volumen ergeben zusammen das Volumen des Körpers.

1. Wählen Sie {{ui:Mehr}}, dann {{ui:Zellen}}. Ein Klick auf eine Fläche wählt zuerst deren Körper; ohne Auswahl nimmt er jeden Körper. Die Ebenen beginnen als die letzten beiden Bezugsebenen.
2. Fügen Sie unter **Ebenen** weitere aus der Liste hinzu (Grundebenen und Bezugsebenen), oder wählen Sie {{ui:In der Ansicht wählen}} und klicken Sie auf ebene Flächen oder Ebenen (die Auswahl bleibt für weitere aktiv). {{ui:Entfernen}} nimmt eine weg. Bis zu zehn Ebenen.

Jede Zelle heißt „Extrude1, Zelle 3 von Cells1“. Ihre Nummer ist 1, plus 1 für Ebene 1, plus 2 für Ebene 2, plus 4 für Ebene 3 und so weiter, für jede Ebene, deren Normale (Pfeil) von der Zelle weg zeigt. So behält eine Zelle ihre Nummer, wenn eine andere Zelle leer ist oder eine Ebene sich verschiebt, und eine Zelle, die nicht existiert, lässt ihre Nummer frei. Beispiel: Ein Quader 100 x 60 x 20, geschnitten mit seinen beiden Mittelebenen, ergibt vier Zellen zu je 30000. Zelle 1 ist die, die auf der Seite der Normalen beider Ebenen liegt. Eine Ebene, die keinen Körper schneidet, fügt keine Zelle hinzu. Ebenen, die nichts schneiden, werden mit Worten abgelehnt. Es braucht Exact Solids. Mit dem Standard-Kernel wird der Schritt ausgelassen und sagt „braucht Exact Solids“.

## Steg

{{ui:Steg}} (unter Mehr) macht dünne Wände aus den offenen Linien und Bögen einer Skizze, mehrere auf einmal: im Inneren eines hohlen Bauteils, Rippen, die von Wand zu Wand laufen.

1. Zeichnen Sie die Kurven in einer Skizze auf einer Ebene quer durch das Bauteil (Linien und Bögen, jede Kette offen; mehrere getrennte Ketten sind in Ordnung). Die Wände steigen entlang der Normalen der Skizze durch das ganze Bauteil, wie die Dicke einer Rippe in der anderen Richtung.
2. Wählen Sie die Skizze und dann {{ui:Mehr}}, dann {{ui:Steg}}. Stellen Sie die **Dicke** ein und auf welcher Seite der Kurve sie liegt: **zentriert**, **nach links**, **nach rechts** oder **auf beiden Seiten** (doppelte Dicke). Eine Kette wird von ihrem unteren linken Ende aus gelesen, daher folgen links und rechts der Zeichnung. Ecken zwischen Linien werden auf Gehrung geschnitten. Ein Bogen muss tangential an seine Nachbarn anschließen.
3. **Mit dem Körper verbinden** fügt die Wände dem Körper hinzu. Ist es aus, wird jede Wand ein eigener Körper.

Jede Kette wird an beiden Enden durch eine Tangentenlinie weitergeführt und vom Körper geschnitten, wie eine Rippe: Die Wände sind die Stücke, die der Körper einschließt. Eine Wand läuft so lange weiter, bis sie auf die Flächen trifft, die sie begrenzen. Stücke, die aus dem Bauteil herauslaufen würden, fallen weg. Ein Kasten 100 x 60 x 20, mit 2 mm ausgehöhlt und mit einer Linie bei x 50 quer hindurch sowie einem zentrierten Steg von 4 mm, gewinnt 4 x 56 x 18 = 4032 mm³. Ein Kreis, eine Ellipse, ein Spline oder ein Kegelschnitt in der Skizze wird nicht gebaut: Dann wird das ganze Bauteil mit dem Standard-Kernel gebaut, und die Statuszeile nennt den Schritt. Ein Bauteil mit mehreren Körpern wird ebenfalls nicht gebaut. Bei einem vollen Block gibt es keinen freien Raum, und der Schritt sagt das. Er braucht Exact Solids.

## Einen Körper entfernen

{{ui:Körper entfernen}} ist ein Schritt im Verlauf, der gewählte Körper von allem danach und von den Exporten fernhält, ohne das zu löschen, was sie erzeugt hat. Wählen Sie {{ui:Mehr}}, dann {{ui:Körper entfernen}} (ein Klick auf eine Fläche wählt vorher deren Körper), und setzen Sie einen Haken bei den **Zu entfernenden Körpern**. Features vor dem Schritt bauen den Körper weiterhin, sodass Sie ihn sehen können, indem Sie den Verlauf zurückrollen oder den Schritt unterdrücken. Das Löschen oder Unterdrücken des Schritts bringt ihn zurück. Körper entfernen wird als Dateiversion 8 gespeichert.

## Entlang eines Pfads kopieren

Mit Exact Solids besteht der Pfad aus Skizzenlinien, Bögen und Kreisen sowie aus geraden oder kreisförmigen Kanten des Bauteils, die Ende an Ende verbunden sind (oder geschlossen). Ein Pfad mit einem Spline, einer Ellipse oder einem Kegelschnitt wird nicht gebaut: Dann wird das ganze Bauteil mit dem Standard-Kernel gebaut, die Zeile „Pfadmuster“ sagt das, und die Statuszeile nennt den Schritt. Kopien von Körpern sind neue Körper. Kopien von Features werden wie das Original verbunden oder ausgeschnitten. Ein Pfadmuster von Features eines Bauteils mit mehreren Körpern schneidet jeden Körper, und eine hinzugefügte Form verbindet sich mit den Körpern, die sie berührt.

1. Wählen Sie das Feature zum Kopieren im Verlauf aus, oder wählen Sie nichts, um den neuesten Körper zu kopieren.
2. Wählen Sie {{ui:Mehr}}, dann {{ui:Pfadmuster}}. Die neueste ungenutzte Skizze wird als Pfad genommen.
3. Stellen Sie im rechten Bereich ein:

| Einstellung | Was sie bewirkt |
|---|---|
| **Kopieren** | Körper (jede Kopie ein neuer Körper) oder Features (verbunden oder ausgeschnitten wie das Original) |
| **Pfad** | Skizzen anhaken oder **Modellkanten wählen**; die Stücke müssen Ende an Ende anschließen |
| **Anzahl** | Gesamtzahl, das Original eingeschlossen |
| **Abstand** | Gleich (verteilt bis zum Ende eines offenen Pfads oder rundum bei einem geschlossenen) oder ein fester Abstand |
| **Ausrichtung** | Dem Pfad folgen (jede Kopie dreht sich mit ihm) oder Fest (Kopien bleiben parallel) |
| **Richtung umkehren** | In die andere Richtung entlang des Pfads gehen |

Die Kopien beginnen dort, wo der Pfad dem Original am nächsten kommt, und sind entlang der Kurve nach ihrer Länge verteilt.

Lineare Muster und kreisförmige Muster kopieren mit Exact Solids auch Körper: Setzen Sie im Panel einen Haken bei **Körper kopieren** und wählen Sie die Körper. Jede Kopie ist ein neuer Körper, benannt nach ihrer Quelle und dem Muster („Extrude1, Kopie 2 von LPattern1“), auch dort, wo sich Kopien überlappen.

## Grenzen

- Körper brauchen Exact Solids. Der Standard-Kernel behält einen Volumenkörper und sagt das.
- Exact Solids erstellt einen neuen Körper bei Extrusion, Drehung, Sweep und Loft sowie bei Kombinieren, Körper bewegen, Körper skalieren, Teilen, Zellen, Steg, Hüllkörper und Körper entfernen. Nicht gebaut werden: ein Pfadmuster entlang eines Splines, einer Ellipse oder eines Kegelschnitts, ein Teilen durch mehrere Linien oder eine Kurve, eine Skalierung mit verschiedenen Faktoren eines gekrümmten Körpers, sowie ein Ausschneiden oder eine Schnittmenge durch einen Sweep oder Loft, wenn das Bauteil mehrere Körper hat. Jeder davon lässt das ganze Bauteil auf den Standard-Kernel zurückfallen; das wird am Schritt und in der Statuszeile gesagt.
- Ein Bauteil mit mehreren Körpern kann noch nicht als Ganzes gespiegelt werden, und eine {{ui:Rippe}} braucht ein Bauteil mit einem Körper. Spiegeln Sie stattdessen die Features.
- Eine Extrusion, die eine Form hinzufügt, die vom Körper (oder den Körpern) getrennt bleibt, beginnt einen eigenen Körper. Eine, die einen Körper berührt, verbindet sich mit ihm, und eine, die zwei berührt, verbindet beide zu einem. Wählen Sie **Neuer Körper**, um eine Form getrennt zu halten, auch wo sie berührt.
- Kombinieren arbeitet nur mit Volumenkörpern. Flächenkörper werden mit {{ui:Vernähen}} verbunden.

Siehe auch [Bezugsebenen, Achsen und Punkte](topic:reference-geometry) für Punkte und Ebenen „zwischen Objekten“ sowie [Muster und Spiegelungen](topic:patterns-mirror).
