---
title: Export für den Druck, STEP und DXF
summary: Das Bauteil als STL oder 3MF für den 3D-Druck exportieren, als exakten STEP-Volumenkörper für andere CAD- und CAM-Programme und eine Skizze oder ebene Fläche als DXF für das Laser- und Wasserstrahlschneiden.
keywords: Export, speichern unter, ifc, bim, Eigenschaftssätze, stl, 3mf, 3D-Druck, Slicer, step, stp, brep, opencascade, exaktes STEP, B-Rep, AP242, AP214, CAM, Werkstatt, Fräsen, dxf, Laser, Wasserstrahl, CNC, Abwicklung, Profil, Netz, facettiert
from: 5ea83ae3
---

Exporte sind Kopien in anderen Formaten. Bewahren Sie auch die Datei `.partcraft.json` auf: Sie ist die einzige Datei, die PartCraft wieder öffnen und bearbeiten kann.

Alle Exporte arbeiten am Bauteil auf dem Bildschirm, in Millimetern. In einer Baugruppe exportieren STL, 3MF, FBX, STEP und Zeichnung (PDF) stattdessen die ganze Baugruppe: siehe [Stückliste, Explosionsdarstellungen und bewegliche Bauteile](topic:assembly-bom-explode). Um die Bauteile einer Baugruppe zu drucken, jedes auf dem Druckbett liegend, verwenden Sie {{ui:Bauteile zum Drucken (Baugruppe auf dem Druckbett)…}}: siehe [Die Bauteile einer Baugruppe drucken](topic:print-assembly-parts). Gibt es noch keinen Volumenkörper: „Es gibt noch keinen Volumenkörper zum Exportieren.“

## Für den 3D-Druck: STL oder 3MF

1. Optional: Damit runde Flächen glatt werden, klicken Sie auf leeren Raum, sodass nichts ausgewählt ist, und stellen Sie im rechten Bereich **Kurven** auf **Fein (128 pro Umdrehung)** oder **Sehr fein (256 pro Umdrehung)**. STL und 3MF bestehen immer aus Dreiecken.
2. Wählen Sie {{ui:Exportieren}}, dann {{ui:STL, für den 3D-Druck}} oder {{ui:3MF, für den 3D-Druck}}.
3. Die Datei wird heruntergeladen. Die Statusleiste sagt zum Beispiel „Part1.stl exportiert (binär, mm, Z oben, 1536 Dreiecke).“

Beide Formate sind **Z oben**, wie Drucker und Slicer es erwarten. Die eigene Welt von PartCraft ist Y oben, daher dreht der Export das Bauteil: Was in PartCraft nach oben zeigt (rechtwinklig zur Draufsichtebene), zeigt im Slicer nach oben, und ein auf der Draufsichtebene skizziertes Bauteil liegt flach auf dem Bett. Stellen Sie die endgültige Ausrichtung bei Bedarf im Slicer ein.

3MF ist ein neueres, kleineres Format, das Slicer mit den Einheiten liest. Verwenden Sie STL, wenn ein Programm 3MF nicht annimmt.

Um vorab zu prüfen, ob das Bauteil geschlossen ist, auf Ihren Druckerbett passt und auf einer ebenen Fläche steht, verwenden Sie {{ui:Exportieren}} › {{ui:Auf 3D-Druck prüfen (STL oder 3MF) …}}: siehe [Ein Bauteil für den 3D-Druck vorbereiten](topic:print-3d).

## Für Animations- und Spieleprogramme: FBX

Wählen Sie {{ui:Exportieren}} › {{ui:FBX, mit Materialien und Namen (.fbx)}}. Die Datei wird heruntergeladen, und die Statusleiste sagt zum Beispiel „Part1.fbx exportiert (FBX binär 7.4, Millimeter, Y oben, 12 Dreiecke, mit Normalen und einem Material).“

- Die Datei ist **binäres FBX 7.4**, in Millimetern mit den eigenen Zahlen des Modells, **Y oben** wie PartCraft zeichnet. Einheit und Richtung nach oben stehen in der Datei, daher erhält ein Programm, das in seine eigene Einheit umrechnet, die richtige Größe.
- Ein Bauteil ist ein benanntes Objekt mit seinen Normalen (ebene Flächen bleiben eben, runde sind glatt, scharfe Kanten bleiben scharf) und einem Material, das nach dem Werkstoff des Bauteils benannt ist, in einem hellen Stahlgrau. Das Bauteil hat keine Texturkoordinaten, und die Datei hat keine.
- In einer Baugruppe exportiert jede Platzierung als Objekt, benannt nach der Instanz, unter einem Objekt, das nach der Baugruppe benannt ist. Ein mehrfach platziertes Bauteil ist eine geteilte Form.

## Für andere CAD-Programme: STEP

Wählen Sie {{ui:Exportieren}}, dann {{ui:STEP AP242 (exakter Volumenkörper)}}. Es schreibt das Bauteil als einen exakten Volumenkörper in Millimetern, auf Z oben gedreht. Runde Flächen werden als echte Zylinder, Kegel, Kugeln und Tori geschrieben, mit echten Kreisen als Kanten, damit das andere Programm eine Bohrung als Bohrung wählen kann. Ein Körper, der aus einer STEP-Datei geöffnet wurde, behält die ebenen Flächen, Zylinder, Kegel, Kugeln und Tori dieser Datei, daher gehen sie ebenfalls exakt heraus. Flächen ohne eine solche Form (die Seite eines Splines, ein modelliertes Gewinde, ein Körper aus einer STL-, OBJ- oder 3MF-Netzdatei, ein Spline einer STEP-Datei, gesweepte und gedrehte Flächen) bleiben ebene Facetten im selben Volumenkörper, und die Statusleiste sagt, wie viele es sind. Die Statusleiste sagt zum Beispiel „Flange.step (AP242, exakter Volumenkörper, mm, Z oben) exportiert: 14 Flächen auf ihren wahren Oberflächen (10 zylindrisch, 1 konisch, 0 sphärisch, 0 torisch), 0 angepasste Kantenkurven.“ Es enthält nur den Volumenkörper: keinen Verlauf, keine Skizzen, keine Zeichnung. Wenn das andere Programm nur AP214 liest, wählen Sie {{ui:STEP AP214 (exakter Volumenkörper)}}: derselbe Volumenkörper im älteren Schema.

Was exakt ist und was nicht:

- Ebene Flächen, Zylinder (Bohrungen, Aufsätze, Verrundungen an geraden Kanten), Kegel (Senkungen, Verjüngungen), Kugeln und Tori sind exakt, ebenso ihre geraden, kreisförmigen und elliptischen Kanten. Die Einstellung **Kurven** ändert sie nicht.
- Wo sich zwei runde Flächen kreuzen (eine Bohrung, die quer durch eine Welle geht), ist die Kante eine glatte Kurve, die auf beide Flächen angepasst ist, innerhalb von 0.00001 mm; „angepasste Kantenkurven“ zählt sie.
- Ein geschlossener Hohlraum im Bauteil wird als Lunker des Volumenkörpers geschrieben. Mehrere getrennte Körper werden als mehrere Volumenkörper geschrieben.
- Eine Baugruppe wird noch nicht als exaktes STEP geschrieben: Exportieren Sie jedes Bauteil einzeln.

Er wurde geprüft, indem die Dateien in OpenCascade zurückgelesen wurden, das gültige Volumenkörper mit Volumen meldet, die von Hand nachgerechnet wurden. Er wurde noch nicht in jedem CAD- oder CAM-Programm geöffnet. Lehnt eines eine Datei ab, schreibt {{ui:STEP (facettiert, Netzkernel)}} dieselbe Form als ebene Flächen (in den eigenen Achsen von PartCraft, Y oben). Bitte melden Sie es über {{ui:Hilfe}} › {{ui:Problem melden}}.

Für die Bearbeitung schreibt der Arbeitsbereich Fertigung den exakten Volumenkörper auch in die eigenen Werkstückkoordinaten der Aufspannung: siehe [Werkzeugwege und G-Code erstellen](topic:manufacture#exact-step-for-the-shop).

## Für OpenCASCADE-basierte Programme: BREP

Wählen Sie {{ui:Exportieren}}, dann {{ui:BREP (OpenCASCADE B-rep)}}. Es schreibt denselben exakten Volumenkörper wie das STEP oben als eigenes Textformat B-rep von OpenCASCADE (`.brep`), in Millimetern, Z oben, mit den Kurven auf jeder Fläche und den Nähten, die das Format braucht. [Eine OpenCASCADE-BREP-Datei öffnen und speichern](topic:brep-files) beschreibt, was sie enthält und wie sie sich von STEP unterscheidet.

## Für BIM-Programme: IFC mit jeder Eigenschaft

Wählen Sie {{ui:Exportieren}}, dann {{ui:IFC 4 (mit allen Eigenschaften)}}, und wählen Sie die {{ui:IFC-Version}}: {{ui:IFC 4.3 (ADD2)}} oder {{ui:IFC4 (ADD2 TC1)}} (die letzte Wahl ist markiert; das Variantenpaket hat dieselbe Wahl). IFC 4.3 wird als IFC4 geschrieben und dann auf 4.3 gehoben, wobei jeder Wert gegen das Schema 4.3 geprüft wird; die Statusleiste sagt, wie viele Hinweise die Umstellung hatte, und zeigt die ersten paar. Es schreibt das Bauteil als IFC-4-Element für Gebäude- und Anlagenmodelle, seine Form als Dreiecke (Z oben, Millimeter), mit dem, was PartCraft darüber weiß, als Eigenschaftssätze:

| Eigenschaftssatz | Enthält |
|---|---|
| **PartCraft_Part** | Name, Werkstoff und seine Dichte, die aktive Konfiguration, wie viele Körper; in einer Baugruppe außerdem Teilenummer und Beschreibung |
| **PartCraft_Parameters** | Jeder Parameter des Bauteils mit seinem Wert; der Ausdruck einer Formel und eine Notiz stehen in der Beschreibung der Eigenschaft |
| **PartCraft_TitleBlock** | Die Felder des Schriftfelds der Zeichnung, die Sie ausgefüllt haben (Titel, Zeichnungsnummer, Revision, Firma, gezeichnet, geprüft und freigegeben von, Datum, Oberfläche, Allgemeintoleranz) und die Blattgröße |
| **Qto_BuildingElementProxyQuantities**, **PartCraft_Quantities** | Volumen, Oberflächeninhalt, Masse (mit Werkstoff) und die Gesamtgröße |

Der Werkstoff wird als IFC-Material angehängt, und die Zeichnungsnummer ist die Kennzeichnung des Elements. In einer Baugruppe wird jedes Bauteil einmal als Typ geschrieben, der seine Eigenschaften enthält, und jede Kopie wird dort platziert, wo die Baugruppe sie hinsetzt, mit ihren eigenen Werten in **PartCraft_Instance**: Name, Positionsnummer in der Stückliste und ob sie das feste Bauteil ist.

## Für Laser-, Wasserstrahl- oder CNC-Profile: DXF

Zwei Arten von DXF, in Version R12 (die jedes CAD- und CAM-Programm öffnet) oder DXF 2000 ({{ui:DXF 2000}} im Exportmenü, das echte Splines und Polylinien für neuere Programme schreibt; eine Abwicklung hat ihr eigenes {{ui:DXF 2000 speichern}}):

### Eine Skizze

1. Wählen Sie die Skizze im Verlauf aus (oder haben Sie sie geöffnet).
2. Wählen Sie {{ui:Exportieren}}, dann {{ui:DXF der Skizze oder ebenen Fläche}}. (Das rechte Panel der Skizze hat außerdem {{ui:Als DXF exportieren}}.)

Sie erhalten `<Bauteil> - <Skizze>.dxf` in den eigenen Koordinaten der Skizze: Linien, echte Bögen und Kreise auf dem Layer **PROFILE**, Konstruktionsgeometrie auf **CONSTRUCTION**, lose Punkte auf **POINTS**.

### Eine ebene Fläche des Volumenkörpers

1. Klicken Sie in der Ansicht auf eine ebene Fläche (zum Beispiel die Oberseite einer Platte mit Löchern).
2. Wählen Sie im rechten Bereich {{ui:Fläche als DXF exportieren}} oder {{ui:Exportieren}}, dann {{ui:DXF der Skizze oder ebenen Fläche}}.

Sie erhalten `<Bauteil> - face.dxf`: den Umriss der Fläche und jedes Loch darin. Ein rundes Loch (ein ganzer Kreis, wo ein Zylinder auf die Fläche trifft: eine gebohrte Bohrung oder ein Loch einer geöffneten STEP-Datei) wird als echter Kreis mit dem eigenen Mittelpunkt und Radius des Lochs geschrieben. Jeder andere Umriss ist eine geschlossene Polylinie, und seine runden Kanten (Verrundungsecken, Langlöcher, Bögen) sind ihre Facetten. Stellen Sie deshalb **Kurven** zuerst auf Fein, wenn der Fräser ihnen eng folgt. Die Statusleiste sagt, wie viele Umrisse es sind, wie viele davon echte Kreise sind, und den Flächeninhalt.

Ist weder eine Skizze noch eine ebene Fläche gewählt: „Öffnen oder wählen Sie eine Skizze oder wählen Sie eine ebene Fläche, um DXF zu exportieren.“

## Eine Zeichnung

Die PDF-Zeichnung hat ihre eigene Anleitung: [Ein Zeichnungsblatt erstellen](topic:drawing-pdf).

## Nicht verfügbare Formate

glTF, OBJ, IGES und Parasolid werden in dieser Version nicht exportiert. DWG schreibt nur das Variantenpaket, als Zeichnungsblatt: siehe [Ein Variantenpaket aus Ihren Konfigurationen erstellen](topic:variant-pack). Siehe [Dateiformate](topic:file-formats).
