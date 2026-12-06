---
title: Einen Aufsatz extrudieren und durch ihn ausschneiden
summary: Eine Skizze mit Extrusion in einen Volumenkörper verwandeln, Tiefe und Richtung als Blind, Mittelebene, Bis oder zweite Richtung festlegen, eine Schräge oder eine Kontur der Skizze wählen, dann auf einer Fläche skizzieren und eine Tasche oder einen Durchschnitt ausschneiden.
keywords: Startversatz, Start von einer Fläche, Start in einer Entfernung, mehrere Features aus einer Skizze, extrudieren, Aufsatz, extrudierter Aufsatz, Ausschnitt, extrudierter Ausschnitt, Tasche, durch alle, blind, Mittelebene, umkehren, Tiefe, Ausschnitt-Extrusion, Aufsatz-Extrusion, Pad, bis Fläche, bis nächste, bis Ecke, Versatz von Oberfläche, Richtung 2, zwei Richtungen, Formschräge beim Extrudieren, Schräge, Kontur, Bereich, ausgewählte Konturen
from: cae1a47f
---

{{ui:Extrusion}} schiebt das geschlossene Profil einer Skizze gerade aus ihrer Ebene heraus und erzeugt Material. {{ui:Ausschneiden}} tut dasselbe, entfernt aber Material. Beides ist unter der Haube dasselbe Feature; Sie können später das eine in das andere umstellen.

## Einen Aufsatz extrudieren

1. Zeichnen Sie ein geschlossenes Profil und schließen Sie die Skizze (siehe [Erste Skizze zeichnen](topic:sketch-basics)). Sie bleibt ausgewählt.
2. Wählen Sie {{ui:Extrusion}}.

Ein 10 mm großer Volumenkörper erscheint, „Extrude1“ kommt in den Verlauf, mit „Sketch1“ eingerückt darunter, und die Statusleiste sagt „Extrude1 hinzugefügt. Ändern Sie die Zahlen rechts.“

**Welche Skizze verwendet wird:** Die Skizze, die Sie gerade geschlossen haben, oder die im Verlauf ausgewählte. Ist nichts ausgewählt, nimmt PartCraft die jüngste Skizze, die noch kein Feature verwendet. Gibt es keine: „Erst eine Skizze erstellen: eine Ebene wählen, Skizze, ein geschlossenes Profil zeichnen, Beenden.“

### Tiefe und Richtung festlegen

Im rechten Bereich:

| Einstellung | Auswahl | Standard |
|---|---|---|
| **Operation** | Aufsatz (Material hinzufügen), Ausschneiden (Material entfernen), Schnittmenge (die Überlappung behalten), Neuer Körper (in dieser Version noch nicht umgesetzt: er braucht einen exakten Kernel) | Aufsatz |
| **Ende** | Blind (eine Tiefe), Mittelebene (in beide Richtungen), Durch alle, Bis Fläche oder Ebene, Bis nächste Fläche, Bis Ecke, Versatz von Fläche | Blind |
| **Tiefe (mm)** | Jede Größe über null (gezeigt bei Blind und Mittelebene) | 10 |
| **Richtung umkehren** | Wächst zur anderen Seite der Skizzenebene (nicht bei Mittelebene gezeigt) | Aus |
| **Start** | Von der Skizzenebene, Versatz von der Skizzenebene oder Von einer Fläche oder Ebene (siehe unten) | Von der Skizzenebene |

Tippen Sie eine Zahl und drücken Sie {{key:Enter}} oder {{key:Tab}}: Das Bauteil baut sich sofort neu auf. **Mittelebene** legt die Hälfte der Tiefe auf jede Seite der Skizze.

### Wo sie beginnt

**Start** legt fest, wo das Feature anfängt. Die Vorgabe, **Von der Skizzenebene**, beginnt auf der Skizze. Die beiden anderen lassen Sie mehrere Features aus einer Skizze bauen, ohne zusätzliche versetzte Ebenen zu zeichnen:

- **Versatz von der Skizzenebene**: Tippen Sie **Startversatz (mm)**. Eine positive Zahl verschiebt den Start in die Richtung, in der das Feature verläuft (ein Aufsatz wächst von der Skizzenebene weg, ein Ausschnitt geht in den Körper hinein); eine negative verschiebt ihn zurück. **Richtung umkehren** dreht beides um: das Feature und die Richtung, in die ein positiver Versatz läuft.
- **Von einer Fläche oder Ebene**: Wählen Sie eine ebene Fläche (Wählen, dann klicken Sie darauf) oder eine Bezugsebene. Sie muss parallel zur Skizze sein. Ist sie es nicht: „Die Fläche oder Ebene, von der es startet, ist nicht parallel zur Skizze.“ Der Start folgt der Fläche, wenn sich das Modell ändert.

Das Profil ist das der Skizze, nur an den Start verschoben. Alles Übrige wird vom Start aus gemessen: eine **Blind**-Tiefe, **Mittelebene** (zentriert auf den Start), eine **zweite Richtung**, **Durch alle** und die Bis-Enden unten. Ein Ende, das hinter dem Start liegt, schlägt mit derselben Meldung „hinter“ fehl wie zuvor, zum Beispiel eine Fläche, die der Versatz schon passiert hat. Bei **Bis nächste Fläche** zählen Flächen, die der Start schon passiert hat, nicht. Eine Drehung hat dieselben Auswahlen **Von der Skizzenebene** und **Versatz** (ein positiver Versatz verläuft entlang der Normalen der Skizze); sie hat keinen Start von einer Fläche. Beide Kernel bauen sie, mit oder ohne Exact Solids.

### Bis zu einer Fläche, der nächsten Fläche oder einer Ecke

Diese Enden funktionieren in jeder Version, mit oder ohne den Add-on Exact Solids:

- **Bis Fläche oder Ebene**: **Bis** nimmt eine ebene Fläche (Wählen, dann klicken Sie darauf) oder eine Bezugsebene. Eine Fläche parallel zur Skizze ergibt eine exakte Tiefe; eine schräge schneidet das Ende an der Schräge. Liegt die Fläche hinter der Skizze: „… Versuchen Sie Richtung umkehren.“
- **Bis nächste Fläche**: hält an der ersten ebenen Fläche des Körpers, den die Extrusion trifft, vor der Skizze (die Fläche, auf der die Skizze liegt, zählt nicht). Ist diese Fläche gekrümmt, sagt es das: Verwenden Sie eine Tiefe oder Bis Fläche auf einer ebenen Fläche.
- **Bis Ecke**: hält auf der Höhe einer Ecke (klicken Sie nahe dem Ende einer Kante) oder eines Punkt-Features.
- **Versatz von Fläche**: wie Bis Fläche, hält aber **Versatz (mm)** davor an (senkrecht zur Fläche gemessen).

Diese Enden gelten für **Aufsatz** und **Ausschneiden** und bei **Richtung umkehren**. Sie haben eine Richtung, daher geht eine zweite Richtung mit ihnen nicht (das Feature sagt es), und eine Schräge wird mit ihnen nicht gebaut. Bis zu einer gekrümmten Fläche ist noch nicht umgesetzt: siehe [Was noch nicht umgesetzt ist](topic:not-built-yet).

### Zwei Richtungen, Schräge, eine Kontur

- **Zweite Richtung** (Blind): extrudiert außerdem **Zweite Tiefe (mm)** auf die andere Seite der Skizze.
- **Schräge (°)**: Die Seiten neigen sich, während sie laufen (negativ: nach außen), wie eine Formschräge; nur eine Richtung. In dieser Version noch nicht gebaut (sie braucht einen exakten Kernel): Lassen Sie sie auf 0.
- **Bereiche**: **Bereiche wählen**, dann in die Schleifen klicken, die extrudiert werden sollen; nur diese Bereiche werden verwendet (ein Kreis innerhalb eines Quadrats: in den Kreis klicken für einen Zylinder, dazwischen für eine Platte mit Loch). **Alle** geht zurück zu jeder Schleife.

Darunter listet **Skizzenbemaßungen** die treibenden Bemaßungen der Skizze, sodass Sie die Größen des Profils ändern können, ohne die Skizze zu öffnen.

:::note
**Durch alle ist nur für Ausschnitte.** Ein Aufsatz mit Durch alle schlägt fehl mit „Durch alle ist für Ausschnitte. Verwenden Sie für einen Aufsatz eine Tiefe.“ Wechseln Sie ein Feature von Ausschneiden zurück auf Aufsatz, wird Durch alle für Sie auf Blind geändert.
:::

## Eine Tasche ausschneiden

1. Klicken Sie auf die ebene Fläche, in die Sie schneiden wollen. Sie wird hervorgehoben, und der rechte Bereich sagt **Fläche**.
2. Wählen Sie {{ui:Auf dieser Fläche skizzieren}} (oder {{ui:Skizze}} in der Symbolleiste).
3. Zeichnen Sie den Umriss der Tasche, zum Beispiel ein Rechteck, und bemaßen Sie ihn.
4. Wählen Sie {{ui:Beenden}}.
5. Wählen Sie {{ui:Ausschneiden}}. Er beginnt als **Durch alle**: Er entfernt Material durch das ganze Bauteil.
6. Für eine Tasche stellen Sie **Ende** auf **Blind (eine Tiefe)** und tippen die **Tiefe (mm)** ein.

Ein Ausschnitt geht ins Material, weg von der Fläche, auf der Sie skizziert haben. Sagt die Statusleiste „Auf dieser Seite der Skizze gibt es nichts zum Ausschneiden. Versuchen Sie die andere Richtung.“, setzen Sie einen Haken bei **Richtung umkehren**.

Eine Skizze auf dem Boden einer Tasche folgt dem Boden: Ändern Sie die Taschentiefe, und die Skizze bewegt sich mit.

## Eine ganze Fläche ziehen oder drücken

Um eine Fläche weiter herausstehen oder einsinken zu lassen, müssen Sie ihren Umriss nicht zeichnen. Klicken Sie auf die ebene Fläche und dann im rechten Bereich:

- {{ui:Davon extrudieren}} zieht die Fläche heraus: PartCraft fügt eine Skizze auf der Fläche hinzu, die ihren Umriss enthält (Löcher in der Fläche bleiben Löcher), und eine Extrusion von 10 mm.
- {{ui:Hineinschneiden}} drückt die Fläche hinein: dieselbe Skizze und ein Ausschnitt, halb in das Bauteil hinein.

Beides ist ein Schritt: {{key:Mod+Z}} nimmt die Skizze und das Feature zusammen weg. Das neue Feature ist ausgewählt, daher tippen Sie sofort eine Zahl und drücken {{key:Enter}} für seine Tiefe. Der Umriss wird als feste Linien und Bögen kopiert: Er folgt späteren Änderungen an der Fläche nicht. Kann ein Teil des Umrisses nicht kopiert werden (eine Freiformkurve), öffnet sich stattdessen die Skizze mit dem, was kopiert werden konnte; beenden Sie sie, wählen Sie dann {{ui:Beenden}} und {{ui:Extrusion}} oder {{ui:Ausschneiden}}.

## Profile mit Inseln

Eine Skizze kann mehrere geschlossene Schleifen enthalten. Nebeneinanderliegende Schleifen werden zu getrennten Aufsätzen (oder Ausschnitten); eine Schleife innerhalb einer anderen wird zu einem Loch durch den Aufsatz. Zum Beispiel extrudiert ein Rechteck mit zwei Kreisen darin als Platte mit zwei Löchern.

Um nur einige Schleifen zu verwenden, wählen Sie sie mit **Bereiche** (siehe oben); ein anderes Feature kann die übrigen Schleifen derselben Skizze verwenden.

## Später bearbeiten

- Klicken Sie auf „Extrude1“ im Verlauf, um seine Einstellungen zu öffnen.
- Doppelklicken Sie auf seine Skizze (eingerückt darunter), um die Skizze zu öffnen; schließen Sie sie, um neu aufzubauen.
- Siehe [Ein Bauteil über seinen Verlauf ändern](topic:edit-history) zum Unterdrücken, Zurückrollen, Umordnen und Löschen.

## Häufige Meldungen

| Meldung | Was zu tun ist |
|---|---|
| „Die Skizze hat kein geschlossenes Profil zum Extrudieren.“ | Die Skizze hat keine geschlossene Schleife aus vollen Linien. Schließen Sie die Lücken oder stellen Sie Konstruktionslinien mit {{key:Q}} zurück |
| „Das Profil ist offen: Ein Ende bei (x, y) ist mit nichts verbunden.“ | Öffnen Sie die Skizze und verbinden Sie dieses Ende mit der nächsten Linie |
| „Es gibt noch nichts zum Ausschneiden.“ | Ein Ausschnitt braucht einen Körper zum Schneiden. Erstellen Sie zuerst einen Aufsatz |
| „Nach diesem Schritt ist nichts vom Bauteil übrig.“ | Der Ausschnitt hat alles entfernt. Prüfen Sie seine Größe und Richtung |

Mehr in [Fehlerbehebung](topic:troubleshooting).
