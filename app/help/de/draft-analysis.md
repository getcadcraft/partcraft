---
title: Formschräge für Gießen und Formen prüfen
summary: Das Bauteil nach seinem Formschrägenwinkel gegen die Zugrichtung einer Form einfärben, sehen, welche Flächen sich lösen, welche mehr Formschräge brauchen und welche von der anderen Formhälfte lösen, jeweils mit ihrem Anteil an der Fläche.
keywords: Formschrägenanalyse, Formschräge, Schräge, Form, Gießform, Druckguss, Spritzguss, Zugrichtung, Trennebene, Hinterschnitt, Entformung, Formschräge prüfen, Spritzgießen
from: 32c57f0f
---

Bauteile, die in einer Form, einem Gesenk oder einem Sandguss entstehen, brauchen **Formschräge**: leicht geneigte Wände, damit das Teil herausgleitet. Die **Formschrägenanalyse** färbt jede Fläche danach, wie stark sie von der Richtung abweicht, in die sich die Form öffnet (der **Zug**).

## Einschalten

1. Öffnen Sie die Registerkarte {{ui:Auswerten}} und klicken Sie in der Gruppe Prüfen auf {{ui:Formschrägenanalyse}}. (Im klassischen Layout öffnen Sie {{ui:Ansichten}} und wählen es dort.)
2. Stellen Sie **Zug** ein: die Richtung, in der sich die Form öffnet, entlang X, Y oder Z in beide Richtungen, oder **Senkrecht zu einer gewählten Fläche**: Drücken Sie {{ui:Fläche wählen}} und klicken Sie auf eine ebene Fläche des Bauteils.
3. Stellen Sie **Minimale Formschräge** in Grad ein: die geringste Neigung, die Ihr Verfahren braucht (oft 1° bis 3°).

Das Bauteil wird eingefärbt:

| Farbe | Bedeutet |
|---|---|
| Grün: **Positive Formschräge** | Zum Zug hin geneigt um mindestens das Minimum: löst sich von dieser Hälfte der Form |
| Ocker: **Braucht Formschräge** | Innerhalb des Minimums in beide Richtungen, wie eine senkrechte Wand: Hier Formschräge hinzufügen |
| Rot: **Negative Formschräge** | Vom Zug weg geneigt um mindestens das Minimum: löst sich von der anderen Formhälfte, oder ist ein Hinterschnitt, wenn das Teil aus einer Hälfte kommen soll |

Der Anteil jeder Klasse an der Oberfläche des Bauteils wird neben ihr angezeigt. **Zug umkehren** schaut von der anderen Formhälfte aus: Grün und Rot tauschen die Plätze.

Gekrümmte Flächen werden Punkt für Punkt beurteilt, daher zeigt ein quer zum Zug liegender Zylinder an seinen Seiten ein Band, das Formschräge braucht.

Die Farben folgen dem Bauteil, während Sie es ändern. {{key:Esc}} oder {{ui:Schließen}} schaltet die Analyse aus; nichts wird im Bauteil gespeichert.

:::tip
Um Formschräge hinzuzufügen, verwenden Sie das Feature {{ui:Formschräge}} auf den ockerfarbenen Flächen (siehe [Sweep, Loft und Formschräge](topic:sweep-loft-draft)), und prüfen Sie danach erneut.
:::
