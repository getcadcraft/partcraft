---
title: Geometrie per Koordinaten eingeben
summary: Exakte Punkte beim Zeichnen oder im Bereich „Per Koordinaten hinzufügen“ der Skizze eingeben: absolute, relative und polare Koordinaten für Linien, Bögen, Kreise, Ellipsen, Kegelschnitte und Splines.
keywords: relative Koordinaten, polare Koordinaten, getippter Bogen, @, Koordinaten, Texteingabe, Tastatureingabe, numerische Eingabe, genaue Position, x y, absolute Koordinaten, Barrierefreiheit, ohne Maus
from: 1586a06c
---

Wenn Sie die Zahlen kennen, ist das Eintippen schneller als Anklicken und Bemaßen. **Per Koordinaten hinzufügen** steht im rechten Bereich, sobald eine Skizze geöffnet ist. Damit lässt sich eine Skizze auch ganz ohne Zeigegerät aufbauen.

Koordinaten sind in Millimetern angegeben, im eigenen Achsensystem der Skizze: x nach rechts und y nach oben, wenn Sie auf die Skizze blicken, mit (0, 0) im Ursprung (dem roten Kreis mit Kreuz).

## So geben Sie einen Punkt ein

| Sie tippen | Bedeutet |
|---|---|
| `x, y` oder `#x, y` | Diese Stelle, gemessen vom Ursprung. Ein Leerzeichen funktioniert genauso wie das Komma |
| `@dx, dy` | So weit vom letzten Punkt entfernt |
| `d<a` | Ein Abstand `d` vom Ursprung unter `a` Grad, gegen den Uhrzeigersinn von der X-Achse aus |
| `@d<a` | Dasselbe, vom letzten Punkt aus |

Der letzte Punkt ist der, den Sie zuvor eingegeben oder angeklickt haben. Im Formular zählt jedes Feld ab dem Feld darüber. Wenn noch nichts eingegeben ist, ist es das Ende der letzten Linie oder des letzten Bogens.

## Beim Zeichnen eingeben

Mit einem gewählten Zeichenwerkzeug können Sie einen Punkt eingeben, wo Sie ihn sonst anklicken würden.

- Vor dem ersten Punkt tippen Sie eine Zahl, `-`, `@` oder `#`: Am Zeiger öffnet sich ein Feld. Geben Sie den Punkt ein und drücken Sie {{key:Enter}}.
- Nach dem ersten Punkt öffnet eine Zahl das Maßfeld (Länge, Radius und so weiter). Tippen Sie darin ein Komma oder `<`, dann wird es als Punkt gelesen. Ein `@` öffnet immer das Punktfeld.
- Ein Punkt, den Sie genau auf einen vorhandenen Punkt setzen, wird mit ihm verbunden.

Beispiel: Mit {{ui:Linie}} tippen Sie `0,0`, dann `@30<0`, dann `@0,20`.

## Eine Form aus dem Bereich hinzufügen

1. Öffnen Sie eine Skizze (siehe [Erste Skizze zeichnen](topic:sketch-basics)).
2. Scrollen Sie im rechten Bereich zu **Per Koordinaten hinzufügen**.
3. Wählen Sie die Form unter **Hinzufügen**.
4. Füllen Sie die Felder aus:

| Form | Felder |
|---|---|
| Linie, Mittellinie | **Von**, **Bis** |
| Rechteck | **Ecke**, **Gegenecke** |
| Kreis | **Mittelpunkt**, **Radius** |
| Punkt | **Bei** |
| Bogen durch drei Punkte | **Anfang**, **Durch**, **Ende** |
| Bogen aus Mittelpunkt, Anfang und Öffnungswinkel | **Mittelpunkt**, **Anfang**, **Öffnungswinkel** (ein negativer Winkel läuft im Uhrzeigersinn) |
| Bogen aus Anfang, Ende und Radius | **Anfang**, **Ende**, **Radius** |
| Tangentialbogen | **Ende**: Der Bogen verlässt das Ende der letzten Linie oder des letzten Bogens |
| Ellipse | **Mittelpunkt**, **Ende der großen Achse**, **Kleiner Radius** |
| Kegelschnitt | **Anfang**, **Scheitel**, **Ende**, **Rho** (leer bedeutet 0,5, also eine Parabel) |
| Spline | **Punkte**, durch Semikolons getrennt: `0,0; @10,5; @10<-30` |

5. Wählen Sie {{ui:Hinzufügen}}, oder drücken Sie {{key:Enter}} in einem beliebigen Feld.

Die Form erscheint, und die Statusleiste zeigt, von wo das nächste `@` zählt. Jede Ergänzung ist ein Schritt für {{ui:Rückgängig}}. Ein Feld, das nicht gelesen werden kann, benennt die Statusleiste.

## Beispiel: eine Platte mit Langlöchern, eingetippt

1. Öffnen Sie eine Skizze auf der **Vorderebene**.
2. **Hinzufügen**: Rechteck. **Ecke**: `-50, -30`. **Gegenecke**: `50, 30`. {{key:Enter}}.
3. **Hinzufügen**: Kreis. **Mittelpunkt**: `-30, 0`. **Radius**: `5`. {{key:Enter}}.
4. **Mittelpunkt**: `30, 0`. **Radius**: `5`. {{key:Enter}}.
5. Wählen Sie {{ui:Skizze beenden}}, dann {{ui:Extrusion}}: eine 100 × 60 mm große Platte mit zwei Bohrungen von 10 mm.

## Eingetippte Geometrie ist platziert, nicht festgelegt

Eingegebene Koordinaten setzen die Geometrie an die richtige Stelle, sind aber **keine Abhängigkeiten**. Die Formen bleiben blau (unterbestimmt) und können sich bewegen, wenn Sie sie ziehen oder ein anderes Maß ändern:

- Ein eingegebenes Rechteck erhält seine Eckpunkte sowie horizontale und vertikale Abhängigkeiten wie ein gezeichnetes, aber nichts bindet es an den Ursprung;
- eine eingegebene Linie hat keine horizontale oder vertikale Abhängigkeit, auch wenn Sie eine waagerechte Linie eingegeben haben;
- der Mittelpunkt eines eingegebenen Kreises ist frei.

Um die Skizze vollständig zu bestimmen, fügen Sie danach Bemaßungen und Abhängigkeiten hinzu (siehe [Skizze vollständig bestimmen](topic:relations-dimensions)). Wählen Sie zum Beispiel eine Rechteckecke und den Ursprung aus und klicken Sie auf {{ui:• Deckungsgleich}}, oder bemaßen Sie die Kreismittelpunkte vom Ursprung aus.

:::note
Ohne Zeigegerät kommen Sie so weit: Mit {{key:Tab}} und den Pfeiltasten gehen Sie zu einer Ebenenzeile im Verlauf, drücken {{key:Enter}}, um sie auszuwählen, drücken {{key:S}} zum Skizzieren, fügen hier Formen hinzu und erreichen mit {{key:Tab}} **Bearbeiten** neben jeder Bemaßung sowie {{ui:Skizze beenden}}. Geometrie auszuwählen und damit Abhängigkeiten oder neue Bemaßungen hinzuzufügen braucht in diesem Stand weiterhin einen Klick oder ein Antippen.
:::

## Grenzen

- Eingegebene Rechtecke, Kreise und Seiten sind nicht am Ursprung festgelegt. Fügen Sie dafür Abhängigkeiten oder Bemaßungen hinzu.
- Ein Ende, das genau auf einem vorhandenen Punkt eingegeben ist, wird mit ihm verbunden (wenn **Abhängigkeiten beim Zeichnen** in den Einstellungen eingeschaltet ist). Die Ecken eines Rechtecks nicht.
- Winkel sind in Grad und Längen in Millimetern angegeben. Summen wie `10+5` werden in diesen Feldern nicht gelesen.
