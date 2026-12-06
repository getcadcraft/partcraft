---
title: Eine Zeichnung mit Ansichten, einem Schnitt und GD&T erstellen
summary: Das Zeichnungsblatt öffnen, Schnitte, Details, Hilfs-, Teil- und Abwicklungsansichten hinzufügen, sie verschieben, mehrere Blätter nutzen, GD&T-Symbole setzen, das Schriftfeld und die Revisionen ausfüllen und die Zeichnung als PDF exportieren.
keywords: Ausgerichteter Schnitt, Teilschnitt, Hilfsansicht, Unterbrechungsansicht, Abwicklungsansicht, Projektion nach erstem Winkel, nach drittem Winkel, Hochformat, Querformat, Blätter, mehrere Blätter, Ansicht verschieben, Ansichten ausrichten, Rückansicht, Ansicht kopieren, Lochtabelle, Lochliste, Lochpositionen, Markierungen, Zeichnung, 2D-Zeichnung, Blatt, Blattgröße, A4, A3, A2, A1, A0, ANSI, Schriftfeld, Revision, Revisionsblock, Zeichnungsnummer, Werkstoff, PDF, Ansichten, orthografisch, dritter Winkel, Isometrie, Schnittansicht, Detailansicht, GD&T, Bezug, Toleranzrahmen, Positionstoleranz, Ebenheit, Oberflächengüte, Rauheit, Schriftfeld, drucken
from: cd3ac609
---

PartCraft erstellt aus dem Bauteil eine Zeichnung: Vorder-, Drauf- und Rechtsansicht, eine Isometrie, Gesamtmaße und ein Schriftfeld auf einem Blatt von A4 bis A0 oder ANSI A bis E. Darüber hinaus können Sie beliebig viele Schnitte und Details, Hilfs-, Teil- und Standardansichten, weitere Blätter und GD&T-Symbole hinzufügen. Die Zeichnung aktualisiert sich, wenn sich das Bauteil ändert, und ihre Ansichten, Blätter und Einstellungen werden in der Bauteildatei gespeichert.

## Das Zeichnungsblatt öffnen

1. Bauen Sie das Bauteil. (Ist nichts gebaut: „Erst einen Volumenkörper erstellen, dann seine Zeichnung erstellen.“)
2. Wählen Sie {{ui:Zeichnung}} in der Symbolleiste.

Die 3D-Ansicht wird durch das Blatt ersetzt. Die Symbolleiste zeigt {{ui:Bezug}}, {{ui:Rahmen}}, {{ui:Oberfläche}}, {{ui:Detail}}, {{ui:PDF}}, {{ui:Zurück}} und das Menü {{ui:Ansicht hinzufügen}}, und der rechte Bereich trägt die Überschrift **Zeichnung**. Die Statusleiste sagt, wie die Ansichten erstellt wurden: „Zeichnung (Kurven werden als Facetten gezeichnet). Bezug, Rahmen und Oberfläche setzen GD&T auf eine Ansicht; das Panel legt einen Schnitt und eine Detailansicht fest.“ Die Ansichten werden aus den Facetten des Mesh-Kernels gezeichnet, daher sind runde Kanten kurze gerade Stücke; echte Bögen brauchen einen exakten Kernel, den diese Version nicht hat.

Bewegen Sie sich auf dem Blatt: Rollen Sie das Mausrad zum Zoomen, ziehen Sie mit der rechten oder mittleren Taste zum Verschieben, drücken Sie {{key:F}}, um das Blatt einzupassen. Wenn das Blatt den Fokus hat, zoomen {{key:Plus}} und {{key:Minus}}, und {{key:Shift}} mit den Pfeiltasten verschiebt.

Wählen Sie {{ui:Zurück}}, {{ui:Zurück zum Modell}} oder drücken Sie {{key:Esc}} (wenn nichts ausgewählt und kein Werkzeug aktiv ist), um zum 3D-Modell zurückzukehren.

## Was auf dem Blatt ist

- **Das Blatt, das Sie wählen** (standardmäßig A3 quer), mit einem Rahmen und einem **Schriftfeld**: Titel, Firma, Zeichnungsnummer, Revision, Werkstoff, gezeichnet / geprüft / freigegeben von, Datum, Maßstab, Blattgröße, „Einheiten: Millimeter“ mit der Projektion (dritter oder erster Winkel), die Blattnummer, wenn es mehr als eines gibt, und ob die Ansichten exakt oder facettiert sind.
- Ein **Revisionsblock** in der oberen rechten Ecke, sobald Sie eine Revision hinzufügen.
- **Vorder-, Drauf- und Rechtsansicht**: Im dritten Winkel steht die Draufsicht über der Vorderansicht und die Rechtsansicht rechts davon; im ersten Winkel stehen sie darunter und links. Verdeckte Kanten sind gestrichelt.
- Eine **Isometrie**, wo Platz ist.
- **Gesamtmaße**: Breite und Höhe an der Vorderansicht, Tiefe an der Draufsicht.
- Ihre **Bemaßungen**, Lochbeschriftungen und Mittellinien aus dem Menü {{ui:Bemaßung}}: siehe [Eine Zeichnung bemaßen und mit dem Bauteil verbinden](topic:drawing-dimensions), das auch beschreibt, was geschieht, wenn sich das Bauteil ändert.
- Ein **Maßstab** für die Hauptansichten aus der ISO-Reihe (1:1, 1:2, 1:5 … 2:1, 5:1, 10:1), gewählt, damit sie passen.

## Die Blattgröße wählen

Wählen Sie auf dem Zeichnungsblatt bei nichts Ausgewähltem im rechten Bereich {{ui:Format}}: **A4, A3, A2, A1, A0** (ISO 216) oder **ANSI A, B, C, D, E** (11 × 8.5 bis 44 × 34 Zoll). Die Ansichten werden auf den größten ISO-Maßstab neu gelegt, der passt, daher kann ein größeres Blatt das Teil größer zeigen.

## Das Schriftfeld ausfüllen

Die Felder **Schriftfeld** im rechten Bereich gelangen direkt auf das Blatt: {{ui:Titel}}, {{ui:Zeichnungsnr.}}, {{ui:Revision}}, {{ui:Firma}}, {{ui:Gezeichnet von}}, {{ui:Geprüft von}}, {{ui:Freigegeben von}}, {{ui:Datum}} (Jahr-Monat-Tag), {{ui:Allgemeintoleranz}} und {{ui:Oberfläche}} (die letzten beiden erscheinen direkt über dem Schriftfeld). Tippen Sie in ein Feld und drücken Sie {{key:Enter}} oder klicken Sie woanders hin. Ein leeres Feld lässt seine Zelle leer, außer:

- **Titel** zeigt den Namen des Bauteils, bis Sie einen eintippen.
- **Datum** zeigt das heutige Datum, bis Sie eines eintippen.
- **Revision** zeigt die neueste Revision in der Liste, bis Sie eine eintippen.

**Werkstoff** kommt vom Bauteil: Klicken Sie im Modell auf leeren Raum und wählen Sie dann {{ui:Werkstoff}} im Bauteilpanel. Derselbe Werkstoff gibt den Masseneigenschaften von Messen ihre Dichte.

## Revisionen hinzufügen

Klicken Sie unter **Revisionen** auf {{ui:Revision hinzufügen}}. Jede neue Zeile bekommt den nächsten Buchstaben (A, B, C …; nach Z kommt AA) und das heutige Datum. Tippen Sie ein, was sich geändert hat und wer die Änderung gemacht hat. {{ui:Löschen}} entfernt eine Zeile. Der Revisionsblock in der oberen rechten Ecke des Blatts listet sie auf, älteste zuerst, bis zu 20.

Blattgröße, Schriftfeld, Revisionen und Werkstoff werden in der Bauteildatei gespeichert, und jede Änderung ist ein Schritt von {{ui:Rückgängig}}.

## Eine Schnittansicht hinzufügen

Das Bauteil wird von einer Ebene geschnitten, und der Schnitt wird schraffiert. Wie die übrigen Ansichten wird ein Schnitt aus Facetten gezeichnet, daher sind runde Kanten kurze gerade Stücke.

**Der erste Schnitt, aus dem Panel:**

1. Stellen Sie im rechten Bereich **Schnitt A-A** auf **Von der Vorderansicht**, **Von der Draufsicht** oder **Von der Rechtsansicht**.
2. Der Schnitt erscheint auf dem Blatt, schraffiert dort, wo die Schnittebene durch Material geht, mit der Schnittlinie und ihren Pfeilen „A“ auf der Ansicht, von der er genommen ist.
3. Stellen Sie **Schnitt bei (mm)** ein, um die Schnittebene zu verschieben. Sie beginnt mitten durch das Bauteil.

Stellen Sie **Schnitt A-A** auf **Keine** zurück, um ihn zu entfernen (Ansichten, die von ihm genommen sind, gehen mit).

**Beliebig viele weitere, indem Sie die Schnittlinie zeichnen:**

1. Wählen Sie {{ui:Ansicht hinzufügen}}, dann {{ui:Schnittansicht}}.
2. Klicken Sie auf zwei Punkte einer Ansicht. Eine Linie, die innerhalb weniger Grad waagerecht oder senkrecht liegt, wird genau waagerecht oder senkrecht gemacht.
3. Der neue Schnitt (C-C, D-D …) wird in einer Linie mit der Ansicht platziert, aus der er geschnitten wurde, wenn Platz ist, sonst im freien Raum.

Klicken Sie auf die neue Ansicht, um festzulegen, wo sie schneidet (**Schnitt bei Höhe (mm)** oder **Schnitt bei Breite (mm)**, gemessen wie die Koordinaten des Bauteils in dieser Ansicht), oder setzen Sie einen Haken bei **Von der anderen Seite schauen**. Ein Schnitt kann von der Vorder-, Draufsicht, Rechtsansicht oder jeder Standard-, Schnitt- oder Hilfsansicht genommen werden.

## Einen ausgerichteten Schnitt hinzufügen

Ein ausgerichteter Schnitt hat eine Schnittlinie mit einem Knick, für Merkmale, die schräg zueinander stehen, etwa Löcher rund um einen Flansch. Der zweite Schenkel wird flach gedreht, sodass beide Schenkel in ihrer wahren Länge erscheinen.

Wählen Sie {{ui:Ansicht hinzufügen}}, dann {{ui:Ausgerichteter Schnitt}}, und klicken Sie auf drei Punkte: ein Ende, den Knick und das andere Ende. Die beiden Schenkel müssen um weniger als 90° knicken.

## Detailansichten hinzufügen

1. Wählen Sie {{ui:Detail}} in der Symbolleiste. Für das erste können Sie auch **Detail B** im Panel auf die Ansicht stellen, die vergrößert werden soll.
2. Klicken Sie auf die Mitte des Bereichs, der vergrößert werden soll, auf dieser Ansicht. Ein Kreis markiert ihn, und die vergrößerte Ansicht erscheint mit eigenem Buchstaben und Maßstab, zum Beispiel „Detail B (2:1)“.
3. Stellen Sie **Detailradius (mm)** für die Größe des Kreises und **Detailmaßstab** für die Vergrößerung ein: 2, 4, 5 oder 10 × des Blatts. Die Einstellungen des ersten Details stehen im Zeichnungspanel; für die anderen klicken Sie auf die Ansicht.

Wählen Sie {{ui:Detail}} erneut für jedes weitere. Ein Detail kann von jeder Ansicht außer der Isometrie, einer Abwicklung oder einem anderen Detail genommen werden.

## Eine Hilfsansicht hinzufügen

Eine Hilfsansicht blickt senkrecht auf eine schräge Kante, sodass eine schräge Fläche ihre wahre Form zeigt. Wählen Sie {{ui:Ansicht hinzufügen}}, dann {{ui:Hilfsansicht}}, und klicken Sie auf die Kante in einer Ansicht. Die neue Ansicht wird in einer Linie mit dieser Ansicht platziert, auf der Seite, von der aus sie gesehen wird, mit einem Pfeil und seinem Buchstaben an der Kante. **Von der anderen Seite schauen** in ihrem Panel dreht sie um.

## Einen Teilschnitt öffnen

Ein Teilschnitt öffnet ein rundes Fenster in einer Ansicht, um zu zeigen, was innen liegt, ohne eine eigene Ansicht.

1. Wählen Sie {{ui:Ansicht hinzufügen}}, dann {{ui:Teilschnitt}}, und klicken Sie auf die Mitte des Bereichs in einer Ansicht.
2. Klicken Sie auf die Ansicht, um die Mitte des Fensters, **Detailradius (mm)** und **Schnitt bis (mm)** festzulegen: wie weit zum Betrachter hin das Material erhalten bleibt, gemessen entlang der Blickrichtung. Es beginnt in der Mitte des Bauteils.

Das Fenster ist dort schraffiert, wo es Material schneidet, und hat einen welligen Rand. Das kleine x im Panel entfernt es.

## Eine lange Ansicht mit einer Unterbrechung verkürzen

1. Wählen Sie {{ui:Ansicht hinzufügen}}, dann {{ui:Ansicht unterbrechen}}.
2. Klicken Sie dort, wo der ausgelassene Teil beginnt, dann dort, wo er endet, auf derselben Ansicht. Zwei Klicks nebeneinander lassen eine Breite aus; einer über dem anderen eine Höhe.

Die Ansicht wird mit einem 6 mm breiten Spalt zwischen zwei Zickzacklinien gezeichnet, und der Maßstab des Blatts wird für die kürzere Ansicht gewählt. Bemaßungen behalten die wahren Maße des Bauteils. Eine Unterbrechung an der Vorderansicht wird auf die Draufsicht (Breiten) und die Rechtsansicht (Höhen) übertragen, solange sie damit in einer Linie liegen. Klicken Sie auf die Ansicht, um Anfang und Ende genau einzugeben oder um die Unterbrechung mit dem kleinen x zu entfernen. Eine Ansicht kann mehrere Unterbrechungen haben, die sich nicht überschneiden.

## Die Abwicklung eines Blechteils hinzufügen

Wählen Sie {{ui:Ansicht hinzufügen}}, dann {{ui:Abwicklungsansicht}}. Die Ansicht zeigt den flachen Umriss mit den Biegelinien als Strich-Punkt-Linien, jede mit Richtung, Winkel und Radius beschriftet, und die Gesamtgröße der Abwicklung darunter. Es ist dieselbe Abwicklung wie in [Blech](topic:sheet-metal), daher braucht es ein Blechteil; wo sich die Abwicklung nicht erstellen lässt, sagt die Zeichnung warum und zeichnet keine Abwicklung.

## Weitere Ansichten hinzufügen

Im Zeichnungspanel fügt **Eine Ansicht hinzufügen** eine Vorder-, Rück-, Links-, Rechts-, Drauf-, Unten- oder Isometrieansicht auf das gerade gezeigte Blatt. Verwenden Sie das, um weitere Blätter aufzubauen.

## Ansichten verschieben, ausrichten und entfernen

- **Ziehen** Sie eine Ansicht, um sie zu verschieben. Klicken Sie darauf, um sie auszuwählen; die Pfeiltasten verschieben sie dann um 1 mm, und {{key:Delete}} entfernt sie (mit den Ansichten, die von ihr erstellt wurden). {{ui:Rückgängig}} bringt sie zurück.
- Eine **projizierte Ansicht** (Draufsicht und Rechtsansicht von der Vorderansicht; eine Schnitt- oder Hilfsansicht von der Ansicht, aus der sie genommen ist) bewegt sich nur entlang ihrer Projektionslinie, und das Verschieben der übergeordneten Ansicht nimmt sie mit. Im Panel der Ansicht kann **Ausrichten** das lösen (**Nicht ausgerichtet**), wiederherstellen (**Projiziert von …**) oder die Ansicht **Auf gleicher Höhe mit** oder **Über oder unter** einer anderen Ansicht setzen.
- **Ansichtsmaßstab** gibt einer Ansicht einen eigenen Maßstab, der darunter steht. **Mitte quer (mm)** und **Mitte hoch (mm)** setzen sie genau.
- Eine Hauptansicht, die Sie löschen, wird im Panel als entfernt aufgeführt, mit **Anzeigen**, um sie zurückzuholen.

## Mehr als ein Blatt verwenden

- Wählen Sie {{ui:Blatt hinzufügen}} (im Panel oder im Menü {{ui:Ansicht hinzufügen}}). **Angezeigt** wählt das Blatt, an dem Sie gerade arbeiten.
- Jedes Blatt hat eine eigene **Blattgröße**, **Ausrichtung** (quer oder hoch) und einen **Blattmaßstab**.
- Wählen Sie eine Ansicht und verwenden Sie **Auf Blatt**, um sie zu verschieben, oder **Kopieren nach**, um eine zweite Kopie auf ein Blatt zu legen (dasselbe Blatt geht auch). Eine Kopie eines Schnitts oder Details behält seinen Buchstaben: Es ist dieselbe Ansicht noch einmal gezeigt, und Sie können ihr einen eigenen Maßstab geben.
- {{ui:Blatt löschen}} entfernt ein Blatt; seine Ansichten gehen zurück auf Blatt 1.

## Erster Winkel als Projektion

Stellen Sie im Panel **Projektion** auf **Erster Winkel**. Dieselben Ansichten werden gezeichnet, nur auf der anderen Seite platziert: die Draufsicht unter der Vorderansicht, die Rechtsansicht links davon. Ansichten, die Sie verschoben hatten, werden neu angeordnet. Die Einstellung gilt für die ganze Zeichnung, und das Schriftfeld sagt, welche Projektion es ist.

## Eine Lochtabelle hinzufügen

Eine Lochtabelle listet die Löcher des Bauteils mit ihren Positionen auf, zum Bohren oder für CNC: Wählen Sie im Panel **Lochtabelle** › **Von der Draufsicht** (oder Vorder- oder Rechtsansicht).

- Jedes Loch, das in dieser Ansicht von vorn zu sehen ist, erhält eine Markierung daneben: **A1**, **A2** … für die erste Größe, **B1** … für die nächste.
- Die Tabelle listet jede Markierung mit ihrem **X** und **Y** in Millimetern und ihrer Größe auf: „Ø14 DURCH“, „Ø6.6 × 10 TIEF“, eine Senkbohrung oder eine Senkung oder die Gewindeangabe einer Gewindebohrung.
- X und Y werden von der unteren linken Ecke des Umrisses der Ansicht gemessen, die auf dem Blatt **X0 Y0** markiert ist.
- Löcher, die von Mustern erstellt werden, sind enthalten. Löcher, die nicht rechtwinklig zur Ansicht stehen, werden im Panel gezählt und aus der Tabelle weggelassen.

Die Tabelle kommt in einen freien Bereich des Blatts und in das PDF.

## GD&T- und Oberflächensymbole setzen

1. Wählen Sie {{ui:Bezug}}, {{ui:Rahmen}} (ein Toleranzrahmen) oder {{ui:Oberfläche}} (ein Oberflächensymbol).
2. Klicken Sie auf den Punkt einer Ansicht, an dem es ansetzt. Er rastet auf die nächste gezeichnete Linie innerhalb von 2.5 mm ein. Ein Symbol, das auf eine Ecke, eine Kante oder eine runde Kante gesetzt wird, hält daran fest und bewegt sich mit, wenn sich das Bauteil ändert.
3. Das Symbol erscheint mit einer Hinweislinie und ist ausgewählt, und der rechte Bereich zeigt seine Einstellungen.

Ziehen Sie ein Symbol, um es zu verschieben; seine Hinweislinie bleibt an ihrem Punkt. Bei ausgewähltem Symbol verschieben die Pfeiltasten es um 1 mm. {{key:Delete}} oder {{key:Backspace}} (oder {{ui:Löschen}} im Panel) entfernt es; {{ui:Fertig}} oder {{key:Esc}} hebt die Auswahl auf. Jede Änderung steht in der Rückgängig-Liste.

### Bezug

**Buchstabe**: A bis Z, ohne I, O und Q (sie werden als 1, 0 und O gelesen). Jeder neue Bezug erhält den nächsten freien Buchstaben.

### Toleranzrahmen

| Einstellung | Auswahl |
|---|---|
| **Toleranz** | Geradheit, Ebenheit, Rundheit, Zylindrizität, Profil einer Linie, Profil einer Fläche, Rechtwinkligkeit, Winkligkeit, Parallelität, Position, Koaxialität und Symmetrie (beide in Y14.5-2018 entfernt und so markiert), Rundlauf, Gesamtlauf |
| **Zone (mm)** | Der Toleranzwert, Standard 0.1 |
| **Durchmesserzone (⌀)** | Für Merkmale mit einer zylindrischen Zone; standardmäßig an bei Position |
| **Werkstoff** | RFS (keiner), MMC (Ⓜ), LMC (Ⓛ), wo das Merkmal es erlaubt |
| **Primärer / Sekundärer / Tertiärer Bezug** | Bis zu drei Bezugsbuchstaben, jeweils mit einem **… Modifikator** (MMB, LMB), wo erlaubt |

PartCraft prüft den Rahmen gegen die Regeln von ASME Y14.5 und sagt oben im Panel, was falsch ist, zum Beispiel „Ebenheit ist eine Formtoleranz: Sie nimmt keine Bezugsangaben.“ oder „Positionstoleranz braucht mindestens einen Bezug.“ Die Zeile **Liest sich** beschreibt den Rahmen in Worten.

### Oberfläche

| Einstellung | Auswahl | Standard |
|---|---|---|
| **Ra (µm)** | Mittlere Rauheit | 1.6 |
| **Verfahren** | jedes Verfahren, spanend, kein Material abgetragen | spanend |
| **Notiz** | Bis zu 40 Zeichen, etwa eine Riefenrichtung oder ein Verfahren | |
| **Rauheitsangabe**, **Riefenrichtung der Oberfläche**, **Bearbeitungszugabe** | Ra oder Rz; das Riefensymbol; eine Zugabe in mm | Ra, nicht angegeben, keine |

Symbole lassen sich kopieren und einfügen ({{key:Ctrl+C}}, {{key:Ctrl+V}}). Notizen, Hinweisnotizen, Tabellen, Schraffuren, Bilder, Schweißsymbole und freie Linien befinden sich im Menü {{ui:Beschriften}}: [Notizen, Tabellen, Schraffuren, Bilder und Symbole](topic:drawing-notes). Revisionsmarken und Revision ausgeben: [Baugruppenzeichnungen und Revisionen](topic:assembly-drawing).

Ist nichts ausgewählt, listet das Panel **Notizen auf dem Blatt**, jede mit **Auswählen**.

## Das PDF exportieren

Wählen Sie {{ui:PDF}} in der Symbolleiste, {{ui:PDF exportieren}} im Panel oder {{ui:Exportieren}}, dann {{ui:Zeichnung (PDF): Ansichten, Schnitt, Detail, GD&T}} am Modell. Das PDF wird als `<Name des Bauteils> - drawing.pdf` heruntergeladen, mit einer Seite für jedes Blatt, jede in ihrer eigenen Größe, und die Statusleiste listet auf, was darauf steht.

Drucken Sie es mit „Tatsächliche Größe“ auf Papier der Blattgröße, damit der Maßstab stimmt.

## Grenzen

| Noch nicht umgesetzt | Heute so machen |
|---|---|
| Ordinatenbemaßungen, die durch Klicken gesetzt werden, und Bogenlängenbemaßungen sowie eingebaute Passungstabellen | Die Grenzen in [Eine Zeichnung bemaßen](topic:drawing-dimensions) lesen |
| Eine perspektivische Ansicht; eine Schnittlinie mit mehr als einem Knick oder mit Stufen (Versatzschnitt); ein Teilschnitt-Bereich einer anderen Form als ein Kreis | Zwei Schnitte oder zwei Teilschnitt-Fenster verwenden |
| Echte Bögen in Ansichten mit dem Mesh-Kernel | Ansichten werden aus den Facetten gezeichnet |
| Kursive oder andere Schriften in Blattnotizen, Vollflächen und DWG- oder DXF-Export der Notizen und Tabellen des Blatts | Das PDF exportieren |

Zeichen außerhalb des westeuropäischen Zeichensatzes werden als „?“ gedruckt (das PDF verwendet die eingebaute Helvetica des Lesers). Die GD&T-Symbole sind als Linien gezeichnet, daher drucken sie in jedem Reader. Eine Bauteildatei mit hinzugefügten Ansichten oder Blättern ist für diese Version oder neuer gedacht: Ein älteres PartCraft zeigt sie nicht.

## Das Blatt übernimmt Arbeit

- **Blatt › Automatisch** wählt das Papier für Sie: den größten Standardmaßstab bis 1:1, auf dem kleinsten A-Format, das die Ansichten in diesem Maßstab hält (die Liste zeigt, welches gewählt wurde).
- **Löcher bemaßen** bemaßt die Löcher auf der Ansicht, die die meisten von ihnen von vorn sieht: eine Mittelmarke auf jedem, eine Beschriftung pro Größe („2× Ø6 DURCH“ mit einer Hinweislinie), und ihre Positionen, gemessen von der unteren linken Ecke der Ansicht. Die Gesamtbreite, -höhe und -tiefe sind dabei, außer Sie entfernen den Haken bei {{ui:Gesamtbemaßungen, die das Blatt zeichnet}}.
