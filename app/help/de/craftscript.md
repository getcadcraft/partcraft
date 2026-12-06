---
title: Skripte schreiben und ausführen (Skript-Arbeitsbereich)
summary: Der Skript-Arbeitsbereich Schritt für Schritt: ein CraftScript- oder Lua-Skript schreiben, mit F5 ausführen, die Konsole lesen, Ergebnisse in den Variablen für das nächste Skript behalten, Netze, Felder und Diagramme anzeigen, einen Lauf anhalten und Skripte mit dem Bauteil speichern.
keywords: Skript, Skripte, Scripting, Skripterstellung beim Modellieren, herausklappen, zweiter Bildschirm, zweiter Monitor, param, params, Parameter in Skripten, CraftScript, Lua, Code, Programm, Editor, Konsole, REPL, Befehlszeile, ausführen, F5, Auswahl ausführen, anhalten, Variablen, Arbeitsbereich, Diagramm, Feld, Netz, Legende, Unteranzeige, Analyse, Automatisierung, Matrix, numerisch, Skript beim Modellieren
from: 9d927f68
---

**Vorschau.** Das Skripten ist neu in PartCraft 0.3 und eine Vorschau: Die Sprache, die Bibliothek und die Art, wie Skripte gespeichert werden, können sich noch ändern, und heute geschriebene Skripte brauchen später vielleicht kleine Anpassungen. Teilen Sie uns mit, was kaputtgeht.

Der Skript-Arbeitsbereich führt Ihre eigenen Berechnungen neben dem Bauteil aus: kleine Summen, ganze Analysen oder die Skripte der [Analysebibliothek](topic:craftscript-library). Skripte werden in **CraftScript** geschrieben (einer Matrixsprache, ähnlich MATLAB, siehe [Die CraftScript-Sprache](topic:craftscript-language)) oder in **Lua** (siehe [Skripte in Lua](topic:craftscript-lua)) oder **Python** (siehe [Skripte in Python](topic:craftscript-python)).

Wählen Sie **Skript** im Feld **Arbeitsbereich** der Symbolleiste, nach Datei, Bearbeiten und Ansicht. Das Bauteil wird nicht verändert. Der rechte Bereich wird zum Skriptbereich (breiter als üblich; ziehen Sie an seiner Kante, um die Breite zu ändern, oder verschieben Sie ihn mit seinem Menü {{ui:⋯}} auf einen zweiten Bildschirm, siehe [Bereiche anordnen](common:arrange-panels)).

## Skripte während des Modellierens schreiben

Sie müssen den Konstruktionsarbeitsbereich nicht verlassen, um ein Skript zu schreiben. In der Konstruktion enthält die Registerkarte {{ui:Skript}} des rechten Bereichs denselben Editor, dieselbe Konsole, dieselben Variablen und dieselbe Bibliothek, mit denselben Skripten. Der Feature-Baum und die Ansicht funktionieren weiter: Klicken Sie auf ein Feature, um es auszuwählen, doppelklicken Sie auf eine Skizze, um sie zu bearbeiten, drehen Sie die Ansicht, und kehren Sie dann zur Registerkarte {{ui:Skript}} zurück und drücken Sie {{key:F5}}.

Was ein Skript **zeigt** (Netze, Felder, Diagramme, Tabellen), wird in der Konstruktion nicht über Ihr Modell gezeichnet: Die Konsole sagt das, und der Skript-Arbeitsbereich zeigt alles, sobald Sie dorthin wechseln.

{{ui:Herausklappen}} neben {{ui:Ausführen}} verschiebt den ganzen Bereich in ein eigenes Fenster, zum Beispiel auf einen zweiten Bildschirm, damit der Editor und die volle Ansicht nebeneinander stehen. {{ui:Zurücklegen}} dockt ihn wieder an. Siehe [Bereiche anordnen](common:arrange-panels).

## Ihr erstes Skript ausführen

1. Tippen Sie in den Editor, zum Beispiel:

   ```
   x = linspace(0, 2*pi, 50);
   y = sin(x);
   plot(x, y, 'title', 'A sine')
   disp(max(y))
   ```

2. Drücken Sie {{key:F5}} (oder {{ui:Ausführen}}). Die Konsole unter dem Editor zeigt, was das Skript ausgegeben hat, und „Fertig in … s“. Das Diagramm erscheint in den **Unteranzeigen** entlang des unteren Rands der 3D-Ansicht.
3. Eine Zeile ohne Semikolon gibt ihren Wert aus, wie in MATLAB: `a = 3` gibt `a = 3` aus; `a = 3;` gibt nichts aus.
4. Um nur einen Teil eines Skripts laufen zu lassen, wählen Sie die Zeilen aus und drücken Sie {{key:Mod+Enter}} ({{ui:Auswahl}}). Ohne Auswahl läuft die Zeile, auf der der Cursor steht.
5. Die Zeile unten in der Konsole (nach `>>`) führt eine Anweisung aus, sobald Sie {{key:Enter}} drücken. {{key:Up}} und {{key:Down}} holen frühere Zeilen zurück.

## Suchen, einklappen und vervollständigen

- **Suchen und ersetzen.** Drücken Sie {{key:Mod+F}} (oder {{key:Mod+H}}, um auch zu ersetzen). Über dem Code öffnet sich eine Leiste: Geben Sie ein, was Sie finden wollen; die Treffer leuchten auf, und die Anzahl zeigt, wo Sie stehen. Die Schaltflächen neben dem Feld beachten Groß- und Kleinschreibung (**Aa**), suchen nur ganze Wörter (**W**) und verwenden einen regulären Ausdruck (**.\***; im Ersatztext stellt `$1` wieder her, was die erste Gruppe getroffen hat). {{ui:Ersetzen}} ersetzt den aktuellen Treffer, {{ui:Alle}} ersetzt jeden Treffer als einen Schritt für {{key:Mod+Z}}.
- **Einklappen.** Klicken Sie auf das ▾ neben einer Zeilennummer, oder drücken Sie {{key:Mod+Shift+[}}, wenn der Cursor auf einer Zeile mit `function`, `if`, `for`, `while`, `switch` oder `try` steht (Lua: `function`, `do`, `if`, `repeat`), um ihre inneren Zeilen wegzuklappen; die Zeile sagt, wie viele es sind. ▸ oder {{key:Mod+Shift+]}} klappt sie wieder auf. Einklappen blendet nur Zeilen aus: Ausführen, Speichern, Kopieren und die Zeilennummern zählen trotzdem jede Zeile, und Tippen in einer eingeklappten Zeile klappt sie zuerst auf.
- **Vervollständigung.** Tippen Sie zwei Buchstaben eines Namens oder drücken Sie {{key:Mod+Space}}: Eine Liste zeigt die Variablen, die Sie haben, die Funktionen der Sprache (mit ihren Argumenten), Schlüsselwörter und Namen, die schon im Skript vorkommen. Wählen Sie mit den Pfeiltasten und drücken Sie {{key:Enter}} oder {{key:Tab}}.

## Wenn etwas schiefgeht

- Ein Fehler benennt das Problem und seine Zeile: Die Zeile wird im Editor rot markiert, und **Zeile n** in der Konsole bringt Sie dorthin.
- Eine Schleife, die nie endet: Drücken Sie {{ui:Stopp}} (Symbolleiste oder Bereich). Das Skript hält sofort an; die Variablen behalten die Werte, die sie vor diesem Lauf hatten.
- Jeder Lauf hat außerdem ein Schrittbudget (standardmäßig 2 Milliarden Schritte; ändern Sie es unter **Laufoptionen** im Bereich). Ein Lauf, der es überschreitet, hält mit einer Meldung an.

## Variablen wandern von Skript zu Skript

Jede Variable auf oberster Ebene, die ein Skript erzeugt, landet in der Registerkarte **Variablen** (Name, Typ, Größe, kleinster und größter Wert) und bleibt dort für das nächste Skript, in beiden Sprachen. So vernetzt ein Skript, das nächste löst, und ein drittes zeichnet.

- Klicken Sie auf eine Variable, um sie anzuzeigen: Netze, Felder und Modelle in der 3D-Ansicht, Arrays als Tabelle (plus ein Liniendiagramm für einen Vektor oder eine Farbkarte für eine Matrix) in den Unteranzeigen.
- {{ui:Als JSON speichern}}, {{ui:Als CSV speichern}} (eine Zahlentabelle) und {{ui:Als HDF5 speichern}} laden sie herunter; {{ui:Löschen}} entfernt sie; {{ui:Alles leeren}} leert den Arbeitsbereich.
- Setzen Sie einen Haken bei **Variablen mit dem Bauteil speichern**, um sie in der Bauteildatei zu behalten (bis zu 32 MB; größere bleiben nur für diesen Besuch). Wenn Sie eine solche Datei öffnen, bietet das Panel an, sie zu laden.

## Netze, Felder und Diagramme

- `show(m)` zeichnet ein Netz; `show(f)` färbt ein Feld auf seinem Netz mit einer Legende ein. Die Liste **Angezeigt** oben links in der Ansicht blendet jedes Element aus ({{ui:Auge}}) oder entfernt es und blendet das Bauteil selbst ein oder aus. Unter der Legende geben Sie einen Bereich ein (**Von**, **bis**) oder drücken {{ui:Auto}}; ein Vektor- oder Spannungsfeld bietet außerdem an, welche Komponente gezeigt wird.
- `show(f, 'deform', u, 'scale', 50)` zeichnet das Netz, verschoben um ein Verschiebungsfeld `u` und 50-mal vergrößert (ohne `scale` etwa 8 % der Modellgröße).
- Klicken Sie auf ein angezeigtes Netz: Der nächste Knoten, das Element und die Feldwerte dort erscheinen in den Unteranzeigen (**Gewählt**).
- `plot`, `imagesc` und `table` legen ein Liniendiagramm, eine Farbkarte eines 2D-Arrays oder eine Tabelle in die Unteranzeigen. Ein Diagramm mit derselben `'id'` (oder demselben Titel) wie ein früheres ersetzt es, sodass eine Schleife ein Konvergenzdiagramm aktualisieren kann; `'append', true` fügt einer Kurve eine weitere hinzu. {{ui:Leeren}} leert die Unteranzeigen; der Pfeil klappt sie weg.
- Bei zwei oder mehr Diagrammen zeigt {{ui:Nebeneinander}} alle auf einmal (die neuesten sechs); ein Klick auf die Registerkarte einer Tabelle oder eines Bildes zeigt es wieder allein.
- Jedes Diagramm hat {{ui:PNG}}, {{ui:SVG}} und {{ui:CSV}} darunter. PNG und SVG drucken es auf Weiß in den Papierfarben, unabhängig vom Thema (PNG 1600 × 1000 Pixel; SVG skaliert ohne Unschärfe). CSV enthält seine Zahlen mit allen Stellen: eine Spalte für x und eine Spalte je Kurve, wenn die Kurven dasselbe x teilen, sonst eine Zeile pro Punkt mit dem Namen der Kurve.
- {{key:F}} oder {{ui:Einpassen}} passt die Ansicht an das an, was angezeigt wird.

## Dateien

- {{ui:Öffnen}} in der Gruppe Skript (oder Dateien auf die Ansicht oder den Bereich ziehen): `.craft`-, `.lua`- und `.py`-Dateien öffnen sich als neue Skripte (sie laufen nicht); Datendateien (STL, OBJ, CSV, JSON, NPY, HDF5) werden unter ihrem Dateinamen in die Variablen geladen.
- {{ui:Speichern}} in der Gruppe Skript lädt das aktuelle Skript als Datei herunter.
- {{ui:Neu}} in der Gruppe Skript (oder {{ui:+}} neben den Registerkarten) beginnt ein weiteres Skript. Doppelklicken Sie auf eine Registerkarte, um sie umzubenennen; ihr {{ui:×}} entfernt sie (das können Sie rückgängig machen).

## Die Parameter des Bauteils lesen

Ein Skript liest die Parameter des Bauteils (siehe [Ein Bauteil mit Parametern steuern](topic:parameters)) über den Namen:

```
w = param('width');     % one parameter's value, in mm (or degrees, or a plain number)
p = params();           % all of them, as a struct: p.width, p.height
```

In Lua und Python sind sie `cs.param('width')` und `cs.params()`. Skripte lesen Parameter nur: Ändern Sie sie auf der Registerkarte {{ui:Parameter}}. Unter der Registerkarte des Skripts listet eine Zeile die Parameter auf, die es mit `param('…')` liest, und markiert alle, die das Bauteil nicht hat. Die Registerkarte {{ui:Parameter}} listet das Skript unter jedem davon auf. Ein Name, der beim Ausführen des Skripts gebildet wird, etwa `param(name)`, wird nicht aufgelistet.

## Skripte werden im Bauteil gespeichert

Jedes Skript in den Registerkarten wird im Bauteil aufbewahrt, daher speichert {{ui:Speichern}} in der Gruppe Datei sie mit, und Änderungen an ihnen lassen sich rückgängig machen. Ein Bauteil zu öffnen **führt nie seine Skripte aus**: Die Konsole sagt, wie viele es enthält, und sie laufen erst, wenn Sie Ausführen drücken. Ein Bauteil von jemand anderem kann jedes beliebige Skript enthalten: Lesen Sie es, bevor Sie es ausführen. Skripte laufen im Hintergrund auf diesem Computer ohne Netzwerkzugriff und können die Seite nicht berühren.

## Beispiele zum Abkupfern

Die Beispiele der Bibliothek (example_cantilever, example_capacitor, example_channel) stehen auch unter [github.com/getcadcraft/examples](https://github.com/getcadcraft/examples), jeweils mit dem, was sie ausgeben sollen, und einem Bild des fertigen Laufs, zusammen mit LISP-Routinen für CadCraft und Rezepten für die Befehlszeile.

## Verwandt

- [Die CraftScript-Sprache](topic:craftscript-language)
- [Skripte in Lua](topic:craftscript-lua)
- [Skripte in Python](topic:craftscript-python)
- [Die Analysebibliothek](topic:craftscript-library)
- [Eine eigene Analyse schreiben](topic:craftscript-own-analysis)
