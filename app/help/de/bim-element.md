---
title: Ein BimCraft-Element entwerfen und zurückspeichern
summary: Ein aus BimCraft gesendetes Bauteil öffnet sich mit dem Gebäude drumherum, grau und nur lesbar. Ändern Sie es, dann speichern Sie es zurück, damit BimCraft die neue Form übernehmen kann.
keywords: bimcraft, Volumenkörper, Extrusion, CSG, bim, Element, senden, zurückspeichern, Verknüpfung, Gebäude, Kontext, Nachbarn, Auflager, Halterung, ifc, übernehmen, Nachbarn
from: 9f6aae6a
---

## Was Sie tun

Sie arbeiten an einem Bauteil, das aus einem BimCraft-Modell stammt, an seinem Platz im Gebäude, und senden die neue Form zurück.

## Schritte

1. Wählen Sie in BimCraft ein Element und dann {{ui:Bauteilverknüpfungen}} › {{ui:An PartCraft senden}}. PartCraft öffnet es als neues Bauteil. Die Statusleiste zeigt, dass es ein BIM-Element ist.
2. Die Elemente rundherum (innerhalb von 3 m) sind grau gezeichnet. Sie dienen als Bezug für Ihren Entwurf. Sie können sie nicht auswählen oder ändern, und sie werden nicht in der Bauteildatei gespeichert.
3. Ändern Sie das Bauteil wie jedes andere: schneiden, ergänzen, bohren, spiegeln. Sein Ursprung und seine Achsen gehören dem Element selbst, daher kehrt das Bauteil an seinen Platz zurück.
4. Wählen Sie {{ui:Datei}} › {{ui:Exportieren}} › {{ui:Zurück an BimCraft speichern}}. Die Statusleiste zeigt, welche Revision Sie gesendet haben.
5. In BimCraft erscheint das Element als geändert, bis die zuständige Person es übernimmt.

## Was Sie sehen sollten

- Das Bauteil behält seine Verknüpfung in der Datei. Öffnen Sie es später, zeigt die Statusleiste weiterhin, dass es ein BIM-Element ist. Das graue Gebäude kommt zurück, solange der Browser das Paket noch hat, mit dem es gesendet wurde.
- Erneutes Zurückspeichern sendet Revision 2, 3 und so weiter. BimCraft behält immer die neueste.

## Gut zu wissen

- Die Form geht immer als Netz in Millimetern zurück, in den eigenen Achsen des Elements. War das Element ein gerades Prisma und haben Sie nur Extrusionen und Bohrungen hinzugefügt, geht auch der Verlauf des Bauteils mit, als Volumenkörper. BimCraft kann das Element dann als Extrusion mit jedem hinzugefügten oder ausgeschnittenen Feature behalten. Die Statusleiste zeigt, was übernommen wurde.
- Verrundungen, Fasen, Muster, Spiegelungen, Drehungen und alles Übrige bleiben in PartCraft. Die Form geht dann nur als Netz zurück.
- {{ui:Zurück an BimCraft speichern}} tut nichts für ein Bauteil, das nicht aus BimCraft stammt.
- Ein Bauteil ohne Volumenkörper hat nichts zum Senden.
- Beide Apps müssen im selben Browser geöffnet sein. Nichts wird hochgeladen: Die beiden Seiten geben das Element untereinander weiter.
