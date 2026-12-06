---
title: Baugruppe mit Verbindungen aufbauen
summary: Eine Baugruppe aus einem Bauteil beginnen, Kopien und andere Bauteildateien einfügen, sie mit starren, Dreh-, Schub-, Zylinder-, Ebenen-, Kugel- und Stift-im-Langloch-Verbindungen an ebenen Flächen verbinden, Verbindungen auf Achsen zentrieren, ein Bauteil direkt in der Baugruppe bearbeiten und die Baugruppe speichern.
keywords: Musterkomponente, lineares Muster, kreisförmiges Muster, Komponenten mustern, Verknüpfungs-Array, Bauteil wiederholen, Baugruppe, Baugruppenzustand, Zustand, benannter Zustand, Momentaufnahme, Anzeigezustand, Verbindung, Verbindungen, Schleife, geschlossene Schleife, Getriebe, Viergelenk, Mechanismus, starr, Drehgelenk, Schubgelenk, Zylindergelenk, Ebenengelenk, Kugelgelenk, Stift im Langloch, Komponente einfügen, geerdet, fest, konzentrisch, deckungsgleich, Bauteil bearbeiten, im Kontext, partcraft-asm
from: 99581878
---

Eine Baugruppe fügt Bauteile zusammen. In PartCraft **positionieren Verbindungen** die Bauteile: Jede Verbindung sitzt auf einer ebenen Fläche jedes von zwei Bauteilen und legt sie Fläche auf Fläche. Ein Drehgelenk lässt ein Bauteil drehen, ein Schubgelenk lässt es gleiten, eine starre Verbindung hält es fest.

## Eine Baugruppe beginnen

1. Erstellen Sie ein Bauteil mit einem Volumenkörper (ein leeres Bauteil kann nicht in eine Baugruppe: „Erst einen Volumenkörper erstellen, dann in eine Baugruppe einfügen.“).
2. Wählen Sie {{ui:Baugruppe}} in der Symbolleiste.

Die Statusleiste sagt „Baugruppe mit Part1 als festem Bauteil begonnen. Weitere Bauteile einfügen ({{ui:Kopie}}, {{ui:Einfügen}} oder Bearbeiten › Duplizieren), dann mit Verbindungen verbinden.“ Der linke Bereich listet jetzt **Bauteile** und **Verbindungen**, und die Symbolleiste zeigt die Werkzeuge der Baugruppe. Die Werkzeuge für Skizzen und Features werden ausgeblendet.

Das erste Bauteil ist **fest**: Es bewegt sich nie, und alles andere wird relativ dazu platziert.

## Bauteile einfügen

- {{ui:Kopie}} fügt eine weitere Kopie des gewählten Bauteils (oder des zuletzt gewählten) ein. Kopien teilen sich ein Bauteil: Bearbeiten Sie es, ändert sich jede Kopie.
- {{ui:Duplizieren}} ({{key:Mod+D}}) in der Gruppe Bearbeiten tut dasselbe für das gewählte Bauteil. {{key:Mod+C}} und {{key:Mod+V}} kopieren ein Bauteil und fügen es neben die anderen ein, in dieser Baugruppe oder einer anderen. {{key:Mod+Shift+V}} fügt es an derselben Stelle ein. Siehe [Kopieren, Einfügen und Duplizieren](topic:copy-paste).
- {{ui:Einfügen}} fügt ein Bauteil aus einer Datei `.partcraft.json` auf Ihrem Computer ein. Das Bauteil wird in die Baugruppe kopiert.

Neue Bauteile erscheinen 20 mm rechts von allem, was schon da ist, und bleiben dort, bis eine Verbindung sie platziert. Ein Bauteil ohne Verbindung können Sie auch von Hand bewegen: mit eingegebenen Werten oder mit Pfeilen, die Sie ziehen (siehe [Stückliste, Explosionsdarstellungen und bewegliche Bauteile](topic:assembly-bom-explode)).

## Zwei Bauteile verbinden

1. Wählen Sie {{ui:Verbindung}} oder drücken Sie {{key:J}}. Der rechte Bereich sagt **Neue Verbindung**.
2. Klicken Sie auf eine ebene Fläche des ersten Bauteils. Sie wird hervorgehoben.
3. Klicken Sie auf eine ebene Fläche des zweiten Bauteils.

Das zweite Bauteil springt so, dass seine Fläche an der Fläche des ersten anliegt und ihr zugewandt ist. Die Verbindung erscheint unter **Verbindungen**, zum Beispiel „Revolute1“, und der rechte Bereich zeigt ihre Einstellungen.

- Wurden beide Flächen durch Drehungen erzeugt, beginnt die Verbindung als **Drehgelenk**, sonst als **starr**. Ändern Sie es danach.
- Gekrümmte Flächen können nicht gewählt werden: „Diese Fläche ist gekrümmt. Wählen Sie eine ebene Fläche (um um ein Loch oder die Achse einer Drehung zu drehen, wählen Sie sie danach bei der Verbindung).“
- {{key:Esc}} bricht eine begonnene Verbindung ab (oder klicken Sie links in der Liste auf ein Bauteil).

### Einstellungen der Verbindung

| Einstellung | Was sie bewirkt |
|---|---|
| **Typ** | Eines der Gelenke in der Tabelle unten |
| **Winkel (°)** | Dreht das zweite Bauteil um die Achse der Verbindung (rechtwinklig zu den Flächen) |
| **Versatz (mm)** | Verschiebt das zweite Bauteil entlang der Achse, weg von der Fläche (negative Werte drücken hinein) |
| **Entlang X**, **Entlang Y**, **Neigung um X**, **Neigung um Y**, **Entlang des Langlochs**, **Richtung des Langlochs** | Die übrigen Werte, gezeigt für die Gelenke, die sie verwenden |
| **Zentrieren auf** (für jede Seite) | Wo die Achse der Verbindung die Fläche kreuzt: „Der eigene Ursprung der Fläche“, die Achse einer Drehung („Achse von Revolve1“) oder die Achse einer Bohrung („Hole1, Bohrung 2“) |

Jeder Wert, den eine Verbindung bewegen lässt, hat einen Ziehschieber unter seinem Feld. Die anderen werden einmal festgelegt.

| Verbindung | Was sich bewegt | Einmal festlegen |
|---|---|---|
| **Starr** | nichts | Winkel, Versatz |
| **Drehgelenk** | Winkel (ein Scharnier) | Versatz |
| **Schubgelenk** | Versatz (eine Schublade) | Winkel |
| **Zylindergelenk** | Winkel und Versatz (eine Welle in einem Gleitlager) | |
| **Ebenengelenk** | Entlang X, Entlang Y über die Fläche und Winkel (ein Bauteil, das auf einem Tisch gleitet) | |
| **Kugelgelenk** | Winkel (Drehen) und Neigung um X und Y um den Mittelpunkt der Verbindung (ein Kugelgelenk) | |
| **Stift im Langloch** | Entlang des Langlochs und Winkel (ein Stift in einem geraden Langloch) | Richtung des Langlochs: der Winkel des Langlochs zum X der Fläche |

Das X und Y einer Fläche sind die der ersten Fläche; der Mittelpunkt der Verbindung wird mit **Zentrieren auf** festgelegt.

„Der eigene Ursprung der Fläche“ ist der Ursprung des Bauteils, auf die Fläche projiziert. Das ist oft nicht die Stelle, an der Sie die Bauteile fluchten wollen. Bei runden Bauteilen und Stiften stellen Sie **Zentrieren auf** für beide Seiten auf die Achse der Drehung oder der Bohrung. Die Achsen fluchten dann, wie bei einer konzentrischen Abhängigkeit.

### Beispiel: zwei Flansche, Fläche auf Fläche verschraubt

1. Öffnen Sie das Flanschbauteil (eine Drehung mit einem kreisförmigen Muster von Bohrungen) und wählen Sie {{ui:Baugruppe}}.
2. Wählen Sie {{ui:Kopie}}.
3. Drücken Sie {{key:J}}, klicken Sie auf die ebene Fläche der Scheibe des ersten Flanschs (die Fläche, von der die Schraubenlöcher ausgehen), dann auf dieselbe Fläche des zweiten Flanschs. Die Flächen wurden durch die Drehung erzeugt, daher ist die Verbindung ein Drehgelenk.
4. Stellen Sie **Zentrieren auf** für beide Seiten auf „Achse von Revolve1“. Die Flansche teilen sich jetzt eine Achse.
5. Tippen Sie `22.5` in **Winkel (°)**, um die Schraubenlöcher auszurichten, oder ziehen Sie den Schieber.

## Befestigungen und Bauteile, die einrasten

{{ui:Befestigen}} setzt die Schraube, die Unterlegscheiben und die Mutter für eine Bohrung. Ein Bauteil kann sich merken, wie es sich paart, sodass es beim Ablegen dort einrastet: Siehe [Eine Bohrung befestigen und Bauteile, die einrasten](topic:fasten-and-snap).

## Unterbaugruppen: eine Baugruppe in einer Baugruppe

In einer Baugruppe wählen Sie {{ui:Unterbaugruppe}} (oder {{ui:Einfügen}}) und eine Datei `.partcraft-asm.json`. PartCraft sagt, was die Datei enthält, und fragt, wie sie eingebracht werden soll:

- {{ui:Eine Kopie einfügen}}: Die Bauteile und Verbindungen werden Teil dieser Baugruppe.
- {{ui:Verknüpft einfügen}}: ebenfalls eine Kopie, aber diese Baugruppe öffnet sich weiterhin von allein, und sie merkt sich die Datei. Nach einer Änderung an dieser Datei wählen Sie die Unterbaugruppe, wählen {{ui:Aus der Datei aktualisieren}} und dann die Datei erneut. **Nichts aktualisiert sich von selbst:** Eine Webseite kann eine Datei auf Ihrer Festplatte nicht beobachten.

Die Liste zeigt eine Unterbaugruppe als eine Zeile mit ihren Bauteilen darunter und Unterbaugruppen darin (bis zu 12 Ebenen) darunter. Bauteile, die an mehreren Stellen gleich sind, sind in der Teileliste ein Bauteil.

- **Platzierung.** Eine Verbindung zu einem beliebigen ihrer Bauteile platziert die ganze Unterbaugruppe. Solange nichts sie verbindet, wählen Sie sie aus und verwenden **Von Hand bewegen**: Alle ihre Bauteile bewegen sich zusammen. Ein Bauteil, das keine Verbindung in seiner eigenen Datei gehalten hat, bleibt neben den anderen.
- **Eigene Verbindungen** bewegen sich weiterhin, jedes Vorkommen für sich: Ein Getriebe dreht sich in einer Maschine. Ihre Werte lassen sich hier ändern. Um den Typ oder die Flächen einer Verbindung zu ändern oder sie zu entfernen, lösen Sie die Unterbaugruppe auf oder bearbeiten Sie ihre Datei.
- **Eine verknüpfte aktualisieren** stellt den Inhalt der Datei wieder her: Hier gemachte Verbindungswerte und Bauteiländerungen werden ersetzt (PartCraft fragt zuerst, wenn ein Bauteil hier bearbeitet wurde; ein Rückgängig holt sie zurück). Verbindungen, die Sie zu ihren Bauteilen gemacht haben, bleiben. Enthält die Datei ein Bauteil nicht mehr, werden die Verbindungen dazu entfernt und benannt. Jedes Vorkommen derselben Version dieser Datei wird zusammen aktualisiert. Eine Unterbaugruppe in einer anderen ändert sich mit der sie umgebenden.
- Das Panel hat außerdem {{ui:Eine Kopie einfügen}} (ein weiteres Vorkommen), {{ui:Als eigene Datei speichern}}, {{ui:Lösen}}, {{ui:Auflösen}} (die Bauteile und Verbindungen bleiben gewöhnliche) und {{ui:Entfernen}}.

Eine Baugruppe mit Unterbaugruppen oder Kopplungen wird als Version 7 gespeichert. Ältere PartCraft-Versionen öffnen sie nicht, statt sie zu verlieren. Dateien ohne beides werden wie zuvor gespeichert.

## Kopplungen: Zahnräder, Zahnstange und Ritzel, Schrauben und Kurvenscheiben

Eine **Kopplung** lässt einen Verbindungswert einen anderen antreiben. Wählen Sie ein Gelenk, das sich bewegt, und wählen Sie {{ui:Mit anderem Gelenk koppeln…}}, oder wählen Sie {{ui:Koppeln}} in der Symbolleiste.

| Art | Was sie bewirkt | Sie tippen |
|---|---|---|
| **Zahnrad** | Eine Drehung treibt eine Drehung an: Das getriebene dreht sich um Zähne des Antriebs ÷ Zähne des Getriebenen so weit, in die andere Richtung | die beiden Zähnezahlen |
| **Zahnstange und Ritzel** | Eine Drehung treibt einen Schub an: Eine Umdrehung verschiebt π × den Teilkreisdurchmesser. Jede Seite kann diejenige sein, die Sie bewegen | den Teilkreisdurchmesser des Ritzels |
| **Schraube** | Eine Drehung treibt einen Schub an: Eine Umdrehung verschiebt um die Steigung. Beide können auf einem Zylindergelenk liegen | die Steigung |
| **Kurvenscheibe** | Der Winkel der Kurvenscheibe treibt einen Mitnehmer an (einen Schub oder eine Drehung) über eine Tabelle, die sich mit jeder Umdrehung wiederholt | Zeilen mit „Winkel Wert“, gerade oder dazwischen ausgeglichen |

- Das Setzen oder Ziehen eines der Werte eines Zahnrads, einer Zahnstange oder einer Schraube bewegt den anderen. Der Mitnehmer einer Kurvenscheibe kann die Kurvenscheibe nicht drehen, daher ist sein Feld aus.
- Beim Hinzufügen eines Zahnrads, einer Zahnstange oder einer Schraube bleiben beide Verbindungen, wo sie sind (**Getriebenen Wert, wenn der Antrieb 0 ist** zeigt den Versatz). Jede Verbindung dreht sich um die Richtung ihrer eigenen Fläche. Setzen Sie einen Haken bei **Richtung umkehren**, wenn sich das getriebene Bauteil in die falsche Richtung bewegt.
- Kopplungen lassen sich verketten (ein Zahnrad treibt eine Schraube an). Ein Wert kann nur von einer Kopplung angetrieben werden, und Kopplungen können einander nicht im Kreis antreiben.
- Würde ein getriebener Wert die Grenzen seiner Verbindung überschreiten, wird die Verbindung an der Grenze gehalten, und das Panel sagt es.
- {{ui:Die Bewegung auf Kollisionen prüfen}} und {{ui:Bewegung}} treiben den **Antrieb** an; die gekoppelten Werte folgen.

Eine Kopplung ist Rechnen mit Verbindungswerten. PartCraft prüft nicht, ob die Formen Ihrer Bauteile zu den Zahlen passen, und berechnet keinen Zahnkontakt, kein Flankenspiel und keine Kräfte.

## Geschlossene Schleifen: Getriebe

Bauteile, die in einem Ring verbunden sind (ein Viergelenk, eine Kurbel mit Schieber, ein Rahmen, der auf beiden Seiten verstrebt ist), bilden eine **Schleife**. PartCraft löst jede Schleife, damit sie sich schließt: Die Verbindungen auf ihr nehmen die Werte an, die den Ring schließen, und bewegen sich dabei so wenig wie möglich von ihren bisherigen Lagen.

- **Setzen oder ziehen** Sie einen Wert einer Verbindung auf einer Schleife, dann folgt der Rest der Schleife. Bei einem Viergelenk ziehen Sie den **Winkel** der Kurbel, und Koppel und Schwinge bewegen sich mit. Der Wert, den Sie setzen, bleibt erhalten; die anderen werden aus ihm berechnet.
- In der Liste ist eine Verbindung auf einer Schleife, die sich noch bewegen kann, **blau**: Ein anderer Wert könnte noch gesetzt werden. Eine Schleife, die sich nicht bewegen kann (ein verstrebter Rahmen), bleibt schwarz. Eine Schleife, die sich nicht schließen kann, ist **rot**.
- Das Feld **Bauteil** zeigt **Schleifen**: wie viele geschlossen sind und wie viele Werte sich noch bewegen können, zum Beispiel „1 geschlossen; 1 Wert kann sich noch bewegen“.
- {{ui:Die Bewegung auf Kollisionen prüfen}} fährt eine Verbindung auf einer Schleife ab, wobei die Schleife ihr folgt, Schritt für Schritt (siehe [Eine Baugruppe auf Kollisionen und Bewegung prüfen](topic:check-assembly)).

Ein flaches Gestänge aus flachen Stäben muss in der Tiefe übereinstimmen: Zwei Bauteile, die auf beiden Seiten eines Rings Fläche auf Fläche verbunden sind, brauchen in beiden Richtungen dieselbe Stapelhöhe. Verwenden Sie den **Versatz** einer Verbindung, um ein Bauteil anzuheben, wenn die Stapelhöhe nicht aufgeht, sonst kann die Schleife sich nicht schließen.

## Mit den Bauteilen arbeiten

Klicken Sie in der Ansicht oder in der Liste auf ein Bauteil, um es auszuwählen. Der rechte Bereich zeigt seinen Namen, wie viele Kopien es gibt, sein Volumen, seine Verbindungen und ob es fest ist, durch seine Verbindungen festgelegt wird oder „Nicht verbunden: bleibt, wo es abgelegt wurde“. Schaltflächen:

- {{ui:Dieses Bauteil bearbeiten}} (oder {{ui:Bauteil}} in der Symbolleiste, oder Doppelklick auf das Bauteil in der Liste): öffnet das Bauteil zum Bearbeiten.
- {{ui:Eine Kopie einfügen}}.
- {{ui:Zum festen Bauteil machen}}.
- {{ui:Entfernen}}: entfernt auch seine Verbindungen, nach Rückfrage.

Eine Baugruppe behält mindestens ein Bauteil: „Eine Baugruppe behält mindestens ein Bauteil. Schließen Sie sie stattdessen.“

### Ein Bauteil in der Baugruppe bearbeiten

1. Wählen Sie ein Bauteil und wählen Sie {{ui:Bauteil bearbeiten}}. Das Bauteil öffnet sich mit seinem Verlauf; die Überschrift sagt „Bracket (in Baugruppe Bracket)“.
2. Ändern Sie es wie jedes andere Bauteil.
3. Wählen Sie {{ui:Zurück}} in der Symbolleiste. Die Baugruppe aktualisiert sich: Jede Kopie dieses Bauteils ändert sich, und Verbindungen auf Flächen, die aus Skizzenkanten entstanden sind, folgen.

Das Zurückbringen der Änderung ist ein Schritt in der Rückgängig-Liste der Baugruppe.

## Zustände: die Baugruppe speichern und zu ihr zurückkehren

Ein **Zustand** ist eine benannte Momentaufnahme der Baugruppe: wo jedes Bauteil steht, der Wert jeder Verbindung (der Winkel eines Scharniers, der Versatz eines Schiebers) und welche Bauteile sichtbar sind. Verwenden Sie Zustände für „geschlossen“ und „offen“, „Transport“ und „Arbeit“ oder „mit abgenommener Abdeckung“.

1. Stellen Sie die Baugruppe so, wie Sie sie wollen: Bewegen Sie freie Bauteile, drehen oder schieben Sie Verbindungen, blenden Sie Bauteile mit dem Auge aus.
2. Klicken Sie auf leeren Raum, damit nichts ausgewählt ist. Geben Sie im rechten Bereich unter **Zustände** einen Namen ein und wählen Sie {{ui:Als neuen Zustand speichern}}. Er erscheint unter **Zustände** in der Liste links.
3. Um zu ihm zurückzukehren, klicken Sie auf seine Zeile in der Liste. Ein Klick stellt alles wieder her, in einem Schritt für Rückgängig ({{key:Mod+Z}} führt zu dem zurück, was Sie vorher hatten). Die Zeile, die jetzt zur Baugruppe passt, sagt „jetzt“.
4. Wählen Sie einen Zustand und verwenden Sie dann den rechten Bereich: {{ui:Auf jetzt aktualisieren}} speichert die Baugruppe, so wie sie ist, über diesen Zustand, {{ui:Zustand umbenennen}} gibt ihm den Namen aus dem Feld, {{ui:Zustand löschen}} entfernt ihn (rückgängig machbar). Zwei Zustände können nicht denselben Namen haben.

Zustände werden mit den Bauteilen in der Baugruppendatei gespeichert. Eine Datei mit Zuständen trägt die Dateiversion 10, daher lehnen PartCraft 0.12.1 und ältere sie mit einer Meldung ab, dass sie neuer ist, statt die Baugruppe ohne ihre Zustände zu öffnen.

### Zustände und Verbindungen: Verbindungen gewinnen immer

Ein Zustand setzt sich nie über eine Verbindung hinweg. Ein Zustand speichert den Wert jeder Verbindung (ihren Winkel oder Versatz) und schreibt diese Werte zurück. Danach wird die Baugruppe auf die übliche Weise über ihre Verbindungen platziert. Also:

- Ein Bauteil, das Verbindungen am festen Bauteil halten, steht dort, wo seine Verbindungen es hinsetzen. Seine gespeicherte Lage wird nicht verwendet; die Verbindungswerte bringen es zurück.
- Ein Bauteil, das keine Verbindung hält („Nicht verbunden“), kehrt zu der Lage zurück, die der Zustand gespeichert hat.
- Eine Verbindung, die nach dem Speichern des Zustands hinzugefügt wurde, hält ihre Bauteile weiterhin, wenn Sie zu diesem Zustand wechseln, und der Zustand lässt die Werte dieser Verbindung in Ruhe. Ein Bauteil, das nach dem Zustand hinzugefügt wurde, bleibt, wo es ist, und wird angezeigt.
- Eine Verbindung mit Grenzen, eine geschlossene Schleife oder eine Kopplung wird wie immer gelöst. Lassen sich die gespeicherten Werte nicht alle erfüllen, erscheint das Problem unter Verbindungen, genau so, als hätten Sie diese Werte eingetippt.
- Zustände ändern nur die Platzierung und Sichtbarkeit der Baugruppe selbst. Sie sind keine Explosionsdarstellungen: Eine Explosionsdarstellung bewegt nur, was gezeichnet wird, und funktioniert bei jedem Zustand.

## Musterkomponenten: ein Bauteil entlang einer Linie oder um eine Achse wiederholen

Eine **Musterkomponente** wiederholt ein Bauteil (die **Quelle**) in einem Schritt als mehrere Kopien: Schrauben entlang einer Schiene, Schraubenlöcher um einen Flansch, Beine um einen Tisch. Kopien eines Musters sind echte Bauteile der Baugruppe, daher erscheinen sie in der Teileliste und der Stückliste mit der richtigen Menge, und Exporte und Ausblenden behandeln sie als Bauteile.

1. Wählen Sie das Bauteil in der Liste und wählen Sie im rechten Bereich unter **Muster** {{ui:Lineares Muster}} oder {{ui:Kreismuster}}. Die Liste zeigt eine Zeile für das Muster (mit seiner Anzahl, zum Beispiel „× 4“) und die Quelle sowie ihre Kopien darunter. Der rechte Bereich zeigt jetzt das Muster.
2. **Linear:** die Anzahl (die Quelle zählt als eine), der Abstand in mm von einer Kopie zur nächsten und die Richtung als drei Zahlen (sie wird auf eine Einheitslänge gebracht, daher ist 0, 2, 0 dasselbe wie 0, 1, 0).
3. **Kreisförmig:** die Anzahl, der Winkel, die Richtung der Achse und ein Punkt auf der Achse, alles in den Achsen der Baugruppe. 360 Grad verteilen die Bauteile gleichmäßig rundherum. Weniger als 360 verteilt sie von der Quelle aus über diesen Winkel, bei 4 Bauteilen und 90 Grad ist also das letzte 90 Grad von der Quelle entfernt. Jede Kopie wird gedreht und verschoben. Eine Achse, die durch den Ursprung des Quellbauteils läuft, wird abgelehnt (die Kopien säßen auf der Quelle).
4. Ändern Sie eine beliebige Zahl, und die Kopien bewegen sich mit. Senken Sie die Anzahl, verschwinden die letzten Kopien; erhöhen Sie sie, werden am Ende neue hinzugefügt. Jede Änderung ist ein Schritt für Rückgängig.

Was was bestimmt:

- **Die Quelle und das Bauteil.** Die Kopien sind Instanzen des Bauteils der Quelle. Bearbeiten Sie das Bauteil ({{ui:Bauteil bearbeiten}}), und jede Kopie ändert sich, wie bei jeder Kopie.
- **Der Platz der Quelle.** Kopien werden von dort aus platziert, wo die Quelle steht: durch ihre Verbindungen oder von Hand, wenn nichts sie verbindet. Bewegen Sie die Quelle (oder drehen Sie ihr Scharnier), folgt jede Kopie und behält die Richtungen und Abstände des Musters.
- **Abhängigkeiten.** Eine Kopie kann nicht allein verbunden, von Hand bewegt oder entfernt werden: Das Muster platziert sie. Um eine Kopie zu verbinden, wählen Sie {{ui:Muster auflösen}}, das die Kopien an ihrer Stelle in gewöhnliche Bauteile verwandelt. {{ui:Muster löschen}} entfernt die Kopien und behält die Quelle. Entfernt man die Quelle, werden ihre Kopien mit entfernt.
- **Wo eine Kopie eigene Bauteile hat.** Bauteile, die Sie mit einer Kopie verbinden, werden nicht unterstützt: Lösen Sie zuerst das Muster auf.
- **Zustände.** Ein gespeicherter Zustand behält Platz und Sichtbarkeit jedes Bauteils, auch der Kopien, und der Wechsel zu ihm bewegt die Quelle, sodass die Kopien folgen. Ein Zustand speichert nicht Anzahl oder Abstand des Musters: Wechseln Sie, nachdem Sie diese geändert haben, sind neue oder weggefallene Kopien nicht Teil des Zustands (eine neue Kopie bleibt dort, wo das Muster sie hinsetzt, und ist sichtbar, wenn die Quelle sichtbar ist). Da das Muster eine Kopie platziert, wird der gespeicherte Platz einer Kopie in einem Zustand nie verwendet: dieselbe Regel wie für ein Bauteil, das durch Verbindungen gehalten wird.
- **Stückliste und Teileliste.** Die Menge eines Bauteils zählt die Quelle und jede Kopie (und das feste Bauteil und andere Kopien desselben Bauteils). Unter der Tabelle sagt das Panel, wie viele davon Musterkopien sind. Die CSV der Stückliste und die Teileliste der Zeichnung zeigen dieselbe Menge.
- **Grenzen.** Ein Muster pro Quelle; die Quelle ist ein einzelnes Bauteil (kein Mitglied einer Unterbaugruppe und selbst keine Kopie). 2 bis 500 Bauteile in einem Muster; 200 Muster in einer Baugruppe. Kein Überspringen einzelner Kopien, kein Muster eines Musters und kein Muster entlang einer Kurve.

Eine Datei mit einem Muster trägt die Dateiversion 10, wie eine mit Zuständen. PartCraft 0.12.1 und ältere lehnen sie daher anhand ihrer Version ab, statt die Baugruppe ohne die Bedeutung des Musters zu öffnen.

## Rückgängig, speichern und schließen

- Die Baugruppe hat ihre eigene Rückgängig-Liste: {{key:Mod+Z}} und {{key:Mod+Y}} arbeiten mit Verbindungen, Einfügungen und Einstellungen.
- {{ui:Speichern}} oder {{key:Mod+S}} lädt `<Name der Baugruppe>.partcraft-asm.json` herunter, mit jedem Bauteil darin. Öffnen Sie sie später mit {{ui:Öffnen}}.
- {{ui:Schließen}} schließt die Baugruppe und kehrt zu dem Bauteil zurück, mit dem Sie begonnen haben. Ist die Baugruppe nicht gespeichert, fragt es nach: {{ui:Abbrechen}}, {{ui:Baugruppe verwerfen}} oder {{ui:Zuerst speichern}}.
- Um die Baugruppe umzubenennen, klicken Sie auf leeren Raum, damit nichts ausgewählt ist, und ändern Sie **Name** im rechten Bereich.

## Große Baugruppen

Eine Baugruppe kann Tausende Kopien weniger Bauteile enthalten. Kopien eines Bauteils werden zusammen gezeichnet, ein Gelenk, das Sie drehen, bewegt nur die Bauteile dahinter, und die Bauteilliste zeigt ihre ersten Zeilen mit einer Schaltfläche „Mehr anzeigen“ darunter (das ausgewählte Bauteil steht immer in der Liste).

- Während Sie die Ansicht drehen oder zoomen, bleiben die Bauteile als ihre echten Formen gezeichnet. PartCraft misst die Bilder: Nur wenn Ihr Computer weniger als etwa 20 pro Sekunde zeichnet, lässt es die Kantenlinien weg, während sich die Ansicht bewegt, und zeichnet dann mit geringerer Auflösung. Es fällt nur auf eine Box pro Bauteil zurück, wenn Bilder länger als ein Fünftel einer Sekunde brauchen. Kurz nachdem Sie anhalten, wird alles wieder voll gezeichnet.
- {{ui:Ansichten}} › {{ui:Vereinfachte Anzeige}} hält die Boxen dauerhaft an. Das Auswählen eines Bauteils und der Verbindungen verwendet weiterhin die echten Bauteile.
- Wie schnell sich die Ansicht dreht, hängt auch von Ihrer Grafikkarte ab. Die Zahlen, die PartCraft gemessen hat, stehen in den Versionshinweisen zusammen mit dem Rechner, auf dem sie gemessen wurden.

## Probleme mit Verbindungen

- Ein Bauteil, das keine Verbindung erreicht, wird als **frei** aufgelistet, und das Panel sagt „Bracket2 ist nicht mit dem festen Bauteil verbunden und bleibt, wo es abgelegt wurde.“
- Eine Schleife, die sich nicht schließen kann (die Längen reichen nicht, eine Grenze hält ein Gelenk an, die Flächen stimmen in der Tiefe nicht überein): „Revolute3 schließt eine Schleife, die sich nicht schließen kann: Sie ist um 2,000 mm daneben. Prüfen Sie die Flächen, Versätze und Grenzen der Gelenke der Schleife.“ Ihre Verbindungen werden rot.
- Ist eine Fläche oder Achse, die eine Verbindung verwendet, nach einer Bearbeitung des Bauteils verschwunden: „Die Fläche, die diese Verbindung verwendet, fehlt in Bracket.“ Entfernen Sie die Verbindung und erstellen Sie sie neu.

Weiter: [Eine Baugruppe auf Kollisionen und Bewegung prüfen](topic:check-assembly).
