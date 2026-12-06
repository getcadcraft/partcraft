---
title: Eine Baugruppe auf Kollisionen und Bewegung prüfen
summary: Bauteile finden, die sich mit „Kollision“ überschneiden, die Werte jeder Verbindung ziehen, um die Bewegung zu beobachten, und ein Gelenk durch seinen Bereich fahren, um die Stellen zu finden, an denen Bauteile zusammenstoßen.
keywords: Überschneidung, Interferenzprüfung, Kollision, Überlappung, Gewindepassung, Gewindetiefe unpassend, berührende Flächen, ausblenden, Filter, Bewegung, Bewegungsstudie, Durchfahren, Bewegungsbereich, prüfen, langsame Baugruppe, Leistung, große Baugruppe, Dreiecke, Bauzeit, Diagnose
from: 9c39b098
---

Zwei Prüfungen laufen auf den Bauteilen, wie sie platziert sind: **Kollision** sucht nach sich überlappendem Material genau jetzt, und die **Bewegungsprüfung** bewegt ein Gelenk durch seinen Bereich und sucht unterwegs nach Überlappungen.

## Auf Überschneidungen prüfen

1. Öffnen oder erstellen Sie eine Baugruppe (siehe [Baugruppe aufbauen](topic:build-assembly)).
2. Wählen Sie {{ui:Kollision}}.

Die Statusleiste meldet das Ergebnis:

- „Keine Überschneidung zwischen 3 Bauteilen (… ms).“ Nichts überlappt.
- „Überschneidung: Flange1 und Flange2: Überlappung, 2.5 mm³.“ Jedes Paar, welche Art Ergebnis es ist und das gemeinsame Volumen.

Die Box **Baugruppe** links zeigt **Überschneidung**: „Keine“, „2 Ergebnisse“ (die angezeigten) oder „Nicht geprüft“. Ist nichts ausgewählt, listet der rechte Bereich jedes Ergebnis unter **Überschneidung** auf.

Das Ergebnis wird gelöscht, sobald sich die Baugruppe ändert. Führen Sie {{ui:Kollision}} nach dem Bewegen eines Gelenks erneut aus. Jedes Paar von Bauteilen wird gegen jedes andere geprüft, daher dauern große Baugruppen länger.

### Arten von Ergebnissen

| Art | Bedeutet |
|---|---|
| **Überlappung** | Die Bauteile teilen sich Volumen: eine echte Kollision. |
| **Gewindetiefe passt nicht** | Das gemeinsame Volumen liegt im Gewinde des einen Bauteils, aber jenseits des anderen: eine Schraube, die tiefer gewindet ist als ihre Bohrung, oder ein glatter Schaft in einer Gewindebohrung. |
| **Gewindepassung (kosmetische Gewinde)** | Das gemeinsame Volumen liegt in den Gewinden beider Bauteile: eine Schraube in einer Gewindebohrung. Kosmetische Gewinde werden in voller Gewindegröße gezeichnet und überlappen daher immer ein wenig. |
| **Berührende Flächen** | Kein gemeinsames Volumen, aber Flächen in Kontakt (innerhalb von 0,001 mm). |

Modellierte Gewinde (siehe [Gewinde an Wellen und Bohrungen, gezeichnet oder modelliert](topic:threads)) sind echte Geometrie: Was sie gemeinsam haben, ist eine **Überlappung**.

### Nicht Nötiges ausblenden

Unter **Überschneidung** hat **Anzeigen** ein Kästchen für jede Art: Entfernen Sie den Haken bei **Gewindepassung** und **Berührende Flächen**, um nur die Kollisionen zu sehen, die zählen. **Dieses Paar ausblenden** neben einem Ergebnis blendet dieses Paar von Bauteilen aus, welche Art es auch hat. Ausgeblendete Ergebnisse werden gezählt („2 Ergebnisse durch diese Filter ausgeblendet“), und **Die ausgeblendeten Paare wieder anzeigen** bringt die Paare zurück. Die Statusleiste zählt ausgeblendete Ergebnisse mit.

Die Filter werden mit der Baugruppe gespeichert, und jede Änderung ist ein Schritt für {{key:Mod+Z}}. **Eine Gelenkbewegung auf Kollisionen prüfen** (unten) verwendet sie ebenfalls. Eine Baugruppe mit Filtern wird als Version 4 gespeichert, daher lehnen ältere PartCraft-Versionen sie ab, statt die Filter zu verlieren.

## Die Bewegung beobachten

1. Wählen Sie ein Gelenk, das sich bewegt (jedes außer starr), in der Liste links.
2. Ziehen Sie den Schieber unter einem seiner Werte, etwa **Winkel (°)** oder **Versatz (mm)**. Das Bauteil bewegt sich, während Sie ziehen.
3. Lassen Sie los. Die neue Lage bleibt erhalten und kann mit {{key:Mod+Z}} rückgängig gemacht werden.

Sie können auch einen Winkel oder Versatz in das Feld tippen und {{key:Enter}} drücken.

Ein Gelenk auf einer geschlossenen Schleife (einem Gestänge) bewegt die ganze Schleife: Der Wert, den Sie ziehen, bleibt erhalten, und die übrigen Gelenke der Schleife folgen (siehe [Geschlossene Schleifen](topic:build-assembly#closed-loops-linkages)).

## Ein Gelenk auf Kollisionen durchfahren

1. Wählen Sie ein Gelenk, das sich bewegt.
2. Hat ein Gelenk mehrere Werte (Zylinder, Ebene, Kugel, Stift im Langloch), wählen Sie unter **Bewegungen prüfen**, welchen Sie durchfahren wollen.
3. Wählen Sie {{ui:Die Bewegung auf Kollisionen prüfen}}.

PartCraft bewegt diesen Wert durch 25 Stellungen in 24 gleichen Schritten, die übrigen bleiben, wie sie sind: ein Winkel von −180° bis 180° (eine Neigung von −90° bis 90°), eine Länge von minus bis plus der Größe des größten Bauteils. Es meldet:

- „Keine Kollision überall für Winkel (°) von -180 bis 180 (25 Stellungen geprüft).“
- „6 von 25 Stellungen kollidieren, zuerst bei Winkel (°) 45 (12,4 mm³).“ Die erste kollidierende Stellung und die Überlappung dort.

Ein Wert, den eine Kopplung antreibt, kann nicht durchfahren werden: Durchfahren Sie den Wert, der ihn antreibt. Der Knopf ist für starre Gelenke ausgegraut, da sie sich nicht bewegen. Die Prüfung sieht nur die Stellungen an, nicht den Weg dazwischen: Ein dünnes Bauteil könnte zwischen zwei Schritten durch ein anderes hindurchgehen.

:::note
Diese Prüfung hält nicht beim Berühren an (eine Bewegungsstudie kann das, siehe unten), und die Schwerkraft ist nicht gebaut. Ohne Grenzen deckt die Prüfung den ganzen Bereich ab; geben Sie dem Wert **Grenzen** (siehe [Stückliste, Explosionsdarstellungen und bewegliche Bauteile](topic:assembly-bom-explode)), dann deckt die Prüfung nur diese ab, sodass ein Scharnier, das sich um 90° öffnet, über 90° geprüft wird.
:::

## Eine Bewegungsstudie

**Baugruppe › Bewegung** treibt den Wert eines Gelenks von einem Anfang zu einem Ende über eine Zeit, die Sie angeben (konstante Geschwindigkeit, weich, sinusförmig oder hin und zurück). Dabei platziert es die Baugruppe in jedem Schritt mit ihren Verbindungen und geschlossenen Schleifen und meldet, welche Bauteile kollidieren und wie nah sie sich kommen. **Einen Punkt hinzufügen** folgt der Mitte eines Bauteils oder einem Punkt, den Sie darauf anklicken. Die Karte zeichnet seine Lage, Geschwindigkeit und Beschleunigung, den Wert des Gelenks und den Abstand über der Zeit. **CSV speichern** und **Diagramm speichern** schreiben sie heraus. Geschwindigkeit und Beschleunigung ergeben sich aus den aufgezeichneten Lagen, daher wirkt eine scharfe Spitze zwischen den Schritten zu niedrig: Verwenden Sie mehr Schritte.

Nach **Ausführen** bewegt die Leiste **Durch den Lauf schalten** die Baugruppe zu jedem beliebigen Schritt (die Zeit, der Wert und ob Bauteile dort kollidieren, werden daneben gezeigt). Das Gelenk behält seinen eigenen Wert, und **Zurück zum Modell** setzt die Baugruppe wieder zurück. Die Einstellungen der Studie werden in der Baugruppendatei gespeichert; ihre Ergebnisse werden bei **Ausführen** neu erstellt.

### Anhalten, wenn sich Bauteile berühren

Setzen Sie einen Haken bei **Anhalten, wenn sich Bauteile berühren** und wählen Sie **Ausführen**. Die Studie betrachtet die Bauteile bei jedem Schritt. Berühren sich zwei Bauteile, die vorher getrennt waren, oder stoßen zwei aufeinander liegende ineinander, grenzt sie diesen Schritt ein und **endet dort**: Die Karte sagt bei welchem Wert und welcher Zeit und welche zwei Bauteile, und die Ansicht steht an dieser Stelle.

- Bauteile, die schon am Anfang berühren (Flächen an ihren Verbindungen aufeinander), halten die Studie nicht an.
- **Überlappung erlaubt zu wachsen (mm³)** ist, wie stark sich zwei Bauteile, die sich schon berühren, ineinander schieben dürfen, bevor es zählt (zu Beginn 0,01).
- **Für dieses Paar nicht anhalten und erneut ausführen** ignoriert dieses Paar. Paare, die durch die Kollisionsfilter ausgeblendet sind, und Gewindepassungen halten die Studie nie an. Der Schalter und die ignorierten Paare werden mit der Studie gespeichert.
- Berührungen werden **bei den Schritten** gesucht: Ein dünnes Bauteil, das ganz zwischen zwei Schritten durchgegangen ist, wird übersehen. Verwenden Sie für dünne Bauteile mehr Schritte.
- Die Studie hält an; sie schiebt, springt oder gleitet die Bauteile nicht und berechnet keine Kräfte.
- Die Prüfung verwendet die facettierten Bauteile des Mesh-Kernels. Zwei runde Flächen gleicher Größe, die ineinander drehen, können sich um Splitter überlappen: Erlauben Sie mehr Überlappung oder ignorieren Sie das Paar.

## Eine Kontaktstudie

**Baugruppe › Kontakt** zeigt, wie eine Baugruppe ihre Lasten dort trägt, wo Bauteile aufeinander drücken. Jedes Bauteil bringt seine eigenen Auflager, Lasten und seinen Werkstoff aus seiner eigenen Studie **Simulation** mit (eine feste Fläche an einem Bauteil, eine Kraft an einem anderen). Hier wählen Sie die Paare. **Paar hinzufügen**, dann **Seite A wählen** und auf Flächen eines Bauteils klicken, **Seite B wählen** und auf Flächen eines anderen Bauteils klicken (ein Klick auf eine gewählte Fläche nimmt sie weg; Esc oder Fertig beendet das Wählen). Ein Paar ist **reibungsfrei** (die Bauteile drücken, rutschen aber) oder **verklebt** (sie bleiben zusammen). Der Steifigkeitsfaktor legt fest, wie stark sich der Kontakt dem Einsinken widersetzt (20 ist ein guter Start, 1000 für einen steifen Stahlstapel).

**Lösen** führt die Last in Schritten aus und zeigt die Kontaktkraft, die größte Einsenkung, die größte Bewegung und die größte Spannung. Ein Bauteil ohne Paar wird ausgelassen, und die Karte sagt das. Reibungsfreier Kontakt hält ein Bauteil nicht seitlich: Geben Sie jedem Bauteil eine Lagerung in seiner eigenen Simulationsstudie oder verkleben Sie es, sonst kommen die Schritte möglicherweise nicht zur Ruhe. Die Paare und Einstellungen werden in der Baugruppendatei gespeichert.

**CalculiX-Datei exportieren** schreibt dasselbe Modell als Eingabedatei für CalculiX (.inp). CalculiX ist ein eigenes Programm, das Sie selbst installieren und ausführen. **CalculiX-Ergebnisse (.frd) lesen** liest danach die Verschiebungen auf das Netz dieser Baugruppe zurück und lehnt eine Datei ab, die für ein anderes Netz erstellt wurde. Der Löser hier kann plastisch rechnen, ist aber keine explizite Dynamik, und nichts hier ist eine zertifizierte Analyse: Lassen Sie alles, was wichtig ist, von einer Ingenieurin oder einem Ingenieur prüfen.

Notizen an einem Bauteil (Notizen am Bauteil) bleiben am Bauteil; Notizen an Bauteilen, die in einer Baugruppe platziert sind, werden in der Baugruppe noch nicht angezeigt.

## Was macht es langsam?

Wenn eine Baugruppe zu langsam geworden ist, um sie zu öffnen oder zu drehen, wählen Sie {{ui:Was macht es langsam?}} in der Gruppe Baugruppe. Über der Ansicht öffnet sich eine Karte mit einer Zeile für jedes Bauteil, das schwerste zuerst. An der Baugruppe ändert sich nichts: Es wird kein Rückgängig-Schritt hinzugefügt, und die Datei gilt nicht als geändert.

Die Zeile oben sagt, dass die Werte auf diesem Computer in dieser Sitzung gemessen wurden: Die Zeiten ändern sich von Lauf zu Lauf, vergleichen Sie sie daher nur mit anderen Läufen auf demselben Computer. Darunter stehen die Summen: Bauteile, Kopien, Dreiecke insgesamt, die Zeit, um die Bauteile zu bauen, und die Zeit, die die Verbindungen zum Platzieren brauchten.

| Spalte | Was sie bedeutet |
|---|---|
| Bauteil | Der Name des Bauteils. Klicken Sie darauf, um eine Kopie des Bauteils in der Ansicht und im Baum auszuwählen. |
| Features | Wie viele Features der Verlauf des Bauteils enthält. |
| Bauzeit (ms) | Wie lange das Bauteil beim letzten Bauen gebraucht hat. Mit dem Exact-Solids-Kernel enthält die Zeit das Warten auf seinen Arbeitsprozess, weil sie um die Anfrage herum gemessen wird. |
| Dreiecke je | Die Dreiecke einer Kopie. Ein Strich bedeutet, dass die Zahl nicht gelesen werden konnte: Er wird nie als 0 angezeigt. |
| Kopien | Wie viele Kopien des Bauteils die Baugruppe enthält. Die Bauteile einer Unterbaugruppe sind eigene Zeilen, und ihre Mitglieder zählen als Kopien. |
| Dreiecke insgesamt | Dreiecke je mal Kopien. |
| Anteil | Der größere von Anteil des Bauteils an der Bauzeit und seinem Anteil an den Dreiecken. |

Die drei Zeilen mit dem größten Anteil tragen eine Warnmarke, mit dem Wort „schwerste“ im Tooltipp und für Bildschirmleser. Bei weniger Bauteilen werden weniger Zeilen markiert. Bei mehr als 300 Bauteilen listet die Karte die ersten 300 Zeilen und sagt, wie viele weggelassen sind; {{ui:CSV speichern}} enthält alle.

### Was zu versuchen ist

Unter der Tabelle steht je ein Satz für jede zutreffende Regel, mit dem Namen des Bauteils. Trifft keine zu, steht dort „Nichts fällt auf.“

- **Viele Dreiecke in vielen Kopien:** Ein Bauteil hat mehr als 30 % aller Dreiecke und mehr als 10 Kopien.
- **Langsamer Bau:** Ein Bauteil braucht mehr als 40 % der Bauzeit und mehr als 200 ms.
- **Details in Kopien:** Ein Bauteil mit mehr als 10 Kopien hat Verrundungen, Fasen, Gewinde oder Muster (linear, kreisförmig oder entlang eines Pfads) in seinem Verlauf.
- **Lose Kopien:** Mehr als 20 Kopien eines Bauteils, von denen keine durch ein Musterkomponente gehalten wird.
- **Verbindungen mit Problemen:** Einige Verbindungen haben Probleme (die als frei markierten zählen nicht).
- **Vereinfachte Anzeige ist aus:** Die Baugruppe hat insgesamt mehr als 200.000 Dreiecke. {{ui:Ansichten}} › {{ui:Vereinfachte Anzeige}} zeichnet beim Drehen der Ansicht Boxen: siehe [Große Baugruppen](topic:build-assembly).

### Die Schaltflächen

- {{ui:Erneut messen}} löscht die gebauten Bauteile und baut jedes einmal neu, um frische Zeiten zu erhalten. Die Statuszeile sagt, dass neu gebaut wird; die neuen Zeiten werden eingetragen, wenn es fertig ist.
- {{ui:Kopieren}} kopiert die Tabelle als Text; {{ui:CSV speichern}} speichert dieselben Zeilen als CSV-Datei mit einer Kopfzeile und einer Summenzeile.
- {{ui:Schließen}} schließt die Karte.

### Nicht gebaut

Der Bericht nennt, was zu versuchen ist; er ändert nichts für Sie. Er zeigt nicht die Zeit jedes Features innerhalb eines Bauteils, keine Speicherwerte und keinen Vergleich zweier Läufe, und eine Unterbaugruppe wird nicht eine Ebene tiefer geöffnet: Ihre Bauteile werden wie alle anderen aufgelistet.
