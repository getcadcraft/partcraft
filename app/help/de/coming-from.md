---
title: Umstieg von einem anderen parametrischen Modellierer
summary: Wie sich die Gewohnheiten parametrischer Bauteil-Modellierer auf PartCraft abbilden und welche Unterschiede erfahrene Nutzerinnen und Nutzer in der ersten Stunde stolpern lassen.
keywords: Umstieg, migrieren, vertraut, Feature-Manager, Konstruktionsbaum, intelligente Bemaßung, Aufsatz-Extrusion, Ausschnitt-Extrusion, Bohrungsassistent, Abhängigkeiten, Kollisionsprüfung, Rollback-Leiste, Eigenschaften-Manager, Maus, Unterschiede
from: 8c4f9b5f
---

Wenn Sie Bauteile in SolidWorks konstruieren, werden Ihnen die meisten Ideen von PartCraft vertraut vorkommen: Skizzen auf den Ebenen Vorne, Oben und Rechts, Abhängigkeiten und intelligente Bemaßungen, ein Feature-Verlauf mit einer Rollback-Leiste und Baugruppen, die über Verbindungen platziert werden. Wie Sie dorthin gelangen, unterscheidet sich an einigen Stellen, und dieser erste Aufbau kann weniger. Diese Seite ordnet Ihre Gewohnheiten zu und listet die Überraschungen auf.

## Gewohnheiten, zugeordnet

| Das kennen Sie | In PartCraft |
|---|---|
| Der Konstruktionsbaum links | Der Verlauf links: Ebenen, dann Features, Skizzen eingerückt unter dem Feature, das sie verwendet |
| Vorderebene, Draufsichtebene und Rechte Ebene | Dieselben drei, durch den Ursprung. Vorderebene ist die XY-Ebene, Draufsichtebene ist XZ, Rechte Ebene ist YZ; Y zeigt nach oben |
| Skizze auf einer Ebene oder Fläche, dann die Bestätigungsecke zum Beenden | {{ui:Skizze}} ({{key:S}}) auf einer gewählten Ebene oder ebenen Fläche; {{ui:Beenden}} oder {{key:Esc}}, bis sie sich schließt |
| Intelligente Bemaßung | {{ui:Bemaßung}} ({{key:D}}). Klicken Sie auf ein oder zwei Objekte, dann auf die Stelle, an die die Zahl kommt. Wo Sie sie platzieren, bestimmt waagerecht, senkrecht oder ausgerichtet |
| Abhängigkeiten hinzufügen im Eigenschaften-Manager | Objekte auswählen, dann die Abhängigkeitsschaltflächen im rechten Bereich (Deckungsgleich, Horizontal, Parallel, Tangential, Gleich und so weiter) |
| Automatische Abhängigkeiten beim Skizzieren | Fänge fügen Deckungsgleichheit, Punkt-auf-Kurve, Horizontale und Vertikale Abhängigkeiten hinzu |
| Blaue / schwarze / rote Skizzenfarben | Dieselbe Idee: blau bei unterbestimmt, Tinte bei vollständig bestimmt, rot bei überbestimmt. Der Chip zeigt die verbleibenden Freiheitsgrade |
| Mittellinie für Drehungen | {{ui:Mittellinie}} ({{key:N}}); {{ui:Drehung}} verwendet die erste Mittellinie, außer Sie wählen eine andere Achse |
| Skizzenverrundung | {{ui:Verrundung}} ({{key:F}}) in einer Skizze: Klicken Sie auf die Ecke und geben Sie den Radius ein |
| Umschalter für Konstruktionsgeometrie | {{ui:Konstruktion}} ({{key:Q}}) |
| Extrudierter Aufsatz | {{ui:Extrusion}}: Blind, Mittelebene, Bis Fläche / nächste / Ecke, Versatz von Fläche, zweite Richtung, Schräge, eine Kontur (Bereiche wählen) |
| Extrudierter Ausschnitt | {{ui:Ausschneiden}}: beginnt mit Durch alle; auf Blind umstellen für eine Tasche |
| Gedrehter Aufsatz / Ausschnitt | {{ui:Drehung}} / {{ui:Mehr}} › {{ui:Dreh-Schnitt}} |
| Bezugsebene / Achse / Punkt | {{ui:Mehr}} › {{ui:Ebene}}, {{ui:Achse}}, {{ui:Punkt}} (siehe [Bezugsebenen, Achsen und Punkte](topic:reference-geometry)) |
| Gesweepter oder gelofteter Aufsatz oder Ausschnitt, Formschräge | {{ui:Mehr}} › {{ui:Formschräge}} auf ebenen Flächen (siehe [Sweep, Loft und Formschräge](topic:sweep-loft-draft)). {{ui:Sweep}} und {{ui:Loft}} sind in dieser Version noch nicht umgesetzt (sie brauchen einen exakten Kernel) |
| Bohrungsassistent | {{ui:Bohrung}} an jedem losen Skizzenpunkt: einfach, Senkbohrung, Senkung (90° / 82°) oder Gewinde nach ISO metrisch M2–M24, durchgehend oder Sackloch |
| Lineares / kreisförmiges Muster, Spiegeln | {{ui:Linear}}, {{ui:Kreisförmig}}, {{ui:Spiegeln}} (Features oder der ganze Körper) |
| Verrundung und Fase an Kanten | {{ui:Verrundung}} / {{ui:Fase}}: klicken Sie auf eine Kante, {{key:Shift}}+Klick für weitere, dann die Schaltfläche. Ein Radius; gleiche, zweiabständige oder abstand-winkelige Fasen. In dieser Version nur gerade Kanten zwischen zwei ebenen Flächen, und Verrundungen, die sich an einer Ecke treffen, werden auf Gehrung geschnitten. Gekrümmte Kanten in der Skizze runden oder abfasen ({{ui:Verrundung}} in einer Skizze, {{key:F}}) |
| Schale | {{ui:Schale}}: klicken Sie auf die ebenen Flächen, die geöffnet werden, dann die Schaltfläche. Eine Wandstärke |
| STEP-Datei öffnen | {{ui:Öffnen}}: als Dreiecke gelesen, ein Volumenkörper, auf dem Sie aufbauen ([STEP-Datei öffnen](topic:import-step)) |
| Ihre Bauteil- oder Baugruppendateien öffnen | {{ui:Öffnen}} liest `.sldprt`- und `.sldasm`-Dateien: Die Formen kommen als Dreiecke herein, ohne Feature-Verlauf oder Verbindungen ([.sldprt- und .sldasm-Dateien öffnen](topic:open-solidworks-files)) |
| Feature bearbeiten, dann OK | Klicken Sie auf das Feature; ändern Sie die Zahlen rechts; es baut sich beim Tippen neu auf. Kein OK, kein Abbrechen: Verwenden Sie {{key:Mod+Z}} |
| Skizze bearbeiten | Doppelklick auf die Skizze im Verlauf |
| Neu aufbauen | Automatisch nach jeder Änderung. Es gibt keine Taste zum Neuaufbauen |
| Unterdrücken / Unterdrückung aufheben | {{ui:Unterdrücken}} / {{ui:Unterdrückung aufheben}} im rechten Bereich |
| Rollback-Leiste verschieben | {{ui:Bis hierhin zurückrollen}} an einem Feature; klicken Sie auf „Rückrollleiste · vorwärts rollen“, um zurückzukehren |
| Feature im Baum ziehen, um es zu ordnen | {{ui:Nach oben}} / {{ui:Nach unten}} oder {{key:Alt+Up}} / {{key:Alt+Down}}; mit Begründung abgelehnt, wenn es eine Abhängigkeit brechen würde |
| Maße durch Doppelklick im Modell bearbeiten | Wählen Sie das Feature: Die Bemaßungen seiner Skizze stehen im rechten Bereich |
| Verbindungen: deckungsgleich, konzentrisch, Abstand, Winkel | {{ui:Verbindung}} ({{key:J}}): wählen Sie an jedem Bauteil eine ebene Fläche; die Verbindung setzt sie Fläche auf Fläche. **Zentrieren auf** an einer Achse wirkt wie konzentrisch; **Versatz** wie Abstand; **Winkel** wie Winkel |
| Feste Komponente | Das erste Bauteil ist fest; {{ui:Zum festen Bauteil machen}} ändert es |
| Komponente einfügen | {{ui:Kopie}} oder {{ui:Duplizieren}} (weitere Kopie) oder {{ui:Einfügen}} (aus einer Bauteildatei) |
| Bauteil in der Baugruppe bearbeiten | {{ui:Bauteil bearbeiten}}, dann {{ui:Zurück}} |
| Kollisionsprüfung | {{ui:Kollision}} |
| Eine Komponente bewegen, um die Bewegung zu sehen | Ziehen Sie den Winkel- oder Versatzschieber eines Dreh- oder Schubgelenks; {{ui:Die Bewegung auf Kollisionen prüfen}} fährt es ab. Ein Bauteil ohne Verbindung: **Von Hand bewegen** (Pfeile zum Ziehen oder eingegebene Werte) |
| Messen / Prüfen | {{ui:Ansichten}}, dann {{ui:Messen}} ({{key:M}}): Abstände, Winkel, Radien, Flächen; {{ui:Masseneigenschaften}} |
| Explosionsdarstellung, Stückliste | In einer Baugruppe, bei nichts Ausgewähltem: **Explosionsdarstellungen** und **Stückliste** im rechten Bereich |
| Masseneigenschaften | Das Feld **Bauteil**: Volumen, Oberflächeninhalt, Größe des facettierten Volumenkörpers (bei runden Bauteilen etwas zu niedrig). Keine Masse: Es gibt noch keine Werkstoffe |
| Speichern, STEP speichern unter | {{ui:Speichern}} lädt eine `.partcraft.json` herunter; {{ui:Exportieren}} bietet STL, 3MF, exaktes STEP (AP242 oder AP214), facettiertes STEP, DXF und eine PDF-Zeichnung |
| Eine Zeichnung aus dem Bauteil erstellen | {{ui:Zeichnung}}: ein automatisches A3-Blatt mit drei Ansichten und einer Isometrie; fügen Sie beliebig viele Schnitte und Details, Hilfsansichten, Teilschnitte, Unterbrechungen und Abwicklungsansichten hinzu, verschieben Sie sie, nutzen Sie mehrere Blätter, Projektion nach erstem oder drittem Winkel, Bezüge, Toleranzrahmen und Oberflächenangaben. Das Menü {{ui:Bemaßung}} fügt Bemaßungen mit Maßtoleranzen, Lochbeschriftungen und Mittellinien hinzu und bringt die eigenen Bemaßungen des Bauteils auf das Blatt ([Eine Zeichnung bemaßen](topic:drawing-dimensions)). Das Menü {{ui:Beschriften}} fügt Notizen, Tabellen, Schraffuren, Bilder, Schweißsymbole und Revisionsmarken hinzu ([Notizen, Tabellen, Schraffuren, Bilder und Symbole](topic:drawing-notes)). Eine Baugruppe hat eine eigene Zeichnung mit Ballons und Stückliste ([Baugruppenzeichnungen](topic:assembly-drawing)) |
| Mit der mittleren Taste ziehen, um zu drehen | **Ziehen mit der linken Taste** dreht hier. Mit der mittleren oder rechten Taste ziehen verschiebt. Das Mausrad zoomt am Zeiger |
| Ansichtsausrichtung, Senkrecht ansehen | Menü {{ui:Ansichten}}; {{ui:Senkrecht ansehen}} für eine gewählte Fläche, Ebene oder Skizze |
| Zoom auf Einpassen (F) | {{key:F}}, oder {{ui:Einpassen}} (in einer Skizze ist {{key:F}} das Werkzeug Verrundung) |
| Rechtsklick-Menüs | Keine listenartigen Menüs. Rechtsziehen verschiebt; in einer Skizze beendet ein Rechtsklick eine Linienkette. Mit der Einstellung aktiviert, öffnet ein Rechtsklick einen Befehlsring um den Zeiger: siehe [Markierungsmenü](topic:marking-menu) |

:::tip
Wenn Ihre Hände SolidWorks kennen, wählen Sie den Menüstil {{ui:Feature-Baum}} in {{ui:Einstellungen}} › {{ui:PartCraft}} › {{ui:Menüs, Tasten und Maus}}: ein Menüband mit den Registerkarten Features, Skizze, Flächen, Auswerten, Zeichnung, Baugruppe und Ansicht. Die mittlere Taste dreht die Ansicht, {{key:Shift}} mit der mittleren Taste verschiebt, und die linke Taste wählt nur aus. Siehe [Menüs, Tasten und Maus](topic:menus-keys-and-mouse).
:::

## Unterschiede, über die Leute stolpern

**Die ganze Skizze ist das Profil.** Extrusion und Drehung verwenden jede geschlossene Schleife der Skizze. Sie können für ein Feature nicht eine Fläche oder eine Kontur einer Skizze wählen. Verwenden Sie eine Skizze pro Feature.

**Welche Skizze ein Feature nimmt.** Ein Feature verwendet die Skizze, die Sie gerade geschlossen haben, oder die im Verlauf gewählte. Ist nichts ausgewählt, nimmt es die neueste Skizze, die noch kein Feature verwendet. Haben Sie die falsche erwischt, wählen Sie die richtige Skizze und wählen Sie das Feature erneut.

**Änderungen wirken, während Sie tippen.** Es gibt kein Feature-Dialogfeld mit OK und Abbrechen. Jede Zahl baut sofort neu auf, und {{key:Mod+Z}} ist der Weg zurück. Die Rückgängig-Liste umfasst Skizzenänderungen, Features und Einstellungen gleichermaßen.

**Überbestimmt wird nie stillschweigend geduldet.** Es gibt keine getriebenen (Referenz-)Bemaßungen. Eine Bemaßung, die die übrigen Abhängigkeiten schon festlegen, wird als überbestimmt gemeldet („ist bereits impliziert. Löschen Sie sie.“). Eine widersprüchliche lässt die Geometrie unberührt und wird rot. Löschen Sie eine oder machen Sie rückgängig.

**Sweeps und Lofts sind noch nicht umgesetzt; Verrundungen, Fasen, Schalen und Formschrägen haben Grenzen.** Diese Version baut jedes Bauteil mit einem Mesh-Kernel; der Chip in der Statusleiste sagt immer „Mesh-Kernel“. Verrundungen und Fasen funktionieren an geraden Kanten zwischen zwei ebenen Flächen, und wo Rundungen an einer Ecke zusammentreffen, werden sie auf Gehrung geschnitten statt verschliffen. Schalen öffnen sich, und Formschrägen neigen nur ebene Flächen. Features, die einen exakten Kernel brauchen, bleiben anklickbar, sagen aber „noch nicht umgesetzt“, wenn Sie sie wählen. Siehe [Der Mesh-Kernel](topic:solid-kernels) und [Was noch nicht umgesetzt ist](topic:not-built-yet).

**Zwei Schaltflächen heißen Verrundung.** In einer Skizze rundet {{ui:Verrundung}} ({{key:F}}) eine Skizzenecke. Am Bauteil rundet die {{ui:Verrundung}} in der Gruppe Features feste Kanten (in dieser Version gerade Kanten zwischen ebenen Flächen). Es gibt in dieser Version weder Sweep noch Loft: siehe [Was noch nicht umgesetzt ist](topic:not-built-yet).

**Bohrungen brauchen lose Punkte.** {{ui:Bohrung}} bohrt an Punkten, die mit dem Werkzeug Punkt erstellt wurden. Kreismittelpunkte und Linienenden zählen nicht.

**Durch alle gilt nur für Ausschnitte.** Ein Aufsatz braucht eine Tiefe oder eine der Optionen Bis Fläche oder Ebene, Bis nächste Fläche, Bis Ecke und Versatz von Fläche.

**Der Volumenkörper ist facettiert.** Der Mesh-Kernel baut runde Flächen aus ebenen Facetten. Ansicht, Volumen, STL- und 3MF-Exporte bestehen daraus: **Kurven** im Panel des Bauteils macht sie feiner. Der exakte STEP-Export ist nicht so: Er schreibt runde Flächen auf ihren wahren Flächen.

**Nur Millimeter.** Es gibt noch keine Einstellung für Zoll. Multiplizieren Sie Zollmaße mit 25.4, wenn Sie sie eintippen.

**Y zeigt nach oben.** Die Vorderebene zeigt zu Ihnen, und Oben blickt von oben auf das Bauteil, wie Sie es erwarten. Die Welt hat aber Y als oben. STL-, 3MF- und exakte STEP-Exporte werden auf Z oben gedreht; das facettierte STEP behält Y oben.

**Verbindungen sind Flächen, keine Geometriepaare.** Eine Verbindung startet immer von zwei ebenen Flächen, die Fläche auf Fläche gelegt werden. Für einen Stift in einer Bohrung wählen Sie die ebene Fläche um das Loch und die Schulter des Stifts und stellen dann **Zentrieren auf** auf die Achse der Bohrung und die Drehachse des Stifts. Bauteile, die keine Verbindung erreicht, bleiben dort, wo sie eingefügt wurden; Sie können sie nicht ziehen. Verbindungen in einer Schleife werden nicht gelöst.

**Speichern ist ein Download.** Es gibt keine Datei, die Sie immer wieder überschreiben. Jedes Speichern ist eine neue Datei in Ihrem Downloadordner. Benennen Sie das Bauteil zuerst und bewahren Sie Ihre Dateien in einem Projektordner auf.

**Keine listenartigen Kontextmenüs, keine Befehlsmanager-Registerkarten.** (Ein optionaler Befehlsring am Zeiger ist in [Markierungsmenü](topic:marking-menu) beschrieben.) Alles befindet sich in der Symbolleiste und im rechten Bereich, und die Symbolleiste ändert sich mit dem, was Sie tun: Die Skizzenwerkzeuge erscheinen nur in einer Skizze, die Baugruppenwerkzeuge nur in einer Baugruppe.

**Tasten sind in einer Skizze einzelne Buchstaben.** {{key:L}}, {{key:R}}, {{key:C}}, {{key:A}}, {{key:P}}, {{key:N}}, {{key:F}}, {{key:D}}, {{key:Q}} und {{key:S}} wählen Werkzeuge ohne Zusatztaste. Siehe [Tasten und Maus](topic:keyboard).
