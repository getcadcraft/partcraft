---
title: Ein Bauteil über seinen Verlauf ändern
summary: Features und Skizzen nachträglich bearbeiten, unterdrücken, zurückrollen, früher einfügen, umordnen, umbenennen und löschen und alles rückgängig machen.
keywords: Verlauf, Feature-Baum, Konstruktionsbaum, Feature bearbeiten, Skizze bearbeiten, unterdrücken, Unterdrückung aufheben, Rollback, zurückrollen, vorwärts rollen, umordnen, Feature verschieben, löschen, umbenennen, rückgängig, wiederholen, neu aufbauen, regenerieren, Eltern-Kind, großes Bauteil, viele Features, langsamer Neuaufbau, 750 Features
from: ce9a398a
---

Ein PartCraft-Bauteil ist sein Verlauf: die Liste der Ebenen, Skizzen und Features links. PartCraft baut den Volumenkörper bei jeder Änderung von oben nach unten aus dieser Liste neu auf. Eine Änderung einer Zahl weit oben ändert alles, was darauf aufbaut.

## Ein Feature bearbeiten

1. Klicken Sie im Verlauf auf das Feature (oder die darunter eingerückte Skizze).
2. Ändern Sie seine Einstellungen im rechten Bereich. Jede Änderung baut sofort neu auf.

Es gibt kein OK und kein Abbrechen: Jede Änderung wird angewendet. Wenn sie Ihnen nicht gefällt, drücken Sie {{key:Mod+Z}}.

## Ändern, welche Kanten oder Flächen eine Verrundung, Fase oder Schale verwendet

Doppelklicken Sie auf das Feature im Verlauf, oder wählen Sie es aus und wählen Sie {{ui:Kanten wählen}} (oder {{ui:Flächen wählen}}). Klicken Sie auf Kanten oder Flächen, um sie hinzuzufügen oder wegzunehmen, dann {{ui:Fertig}} oder {{key:Esc}}. Siehe [Verrunden, Abfasen und Aushöhlen](topic:fillet-chamfer-shell).

## Eine Skizze bearbeiten

1. Doppelklicken Sie auf die Skizze im Verlauf, oder wählen Sie sie aus und wählen Sie {{ui:Skizze bearbeiten}} im rechten Bereich (oder {{ui:Skizze}} in der Symbolleiste).
2. Das Bauteil geht in den Zustand zurück, den es hatte, als die Skizze erstellt wurde: Features nach ihr sind beim Bearbeiten ausgeblendet.
3. Ändern Sie die Geometrie, die Abhängigkeiten oder die Bemaßungen.
4. Schließen Sie die Skizze. Das ganze Bauteil baut sich mit der Änderung neu auf.

Um nur ein Maß zu ändern, müssen Sie die Skizze nicht öffnen. Wählen Sie das Feature oder die Skizze aus und ändern Sie die Zahl unter **Skizzenbemaßungen** (oder **Treibende Bemaßungen**) im rechten Bereich. Siehe [Maße ändern, ohne die Skizze zu öffnen](topic:change-sizes).

## Wenn ein Feature fehlschlägt

Macht eine Änderung ein Feature unmöglich, baut PartCraft alles andere und markiert das Problem:

- das Feature zeigt **⚠ Fehler** im Verlauf, und seine Meldung steht oben in seinem rechten Bereich (fahren Sie auch mit der Maus über die Zeile, um sie zu lesen);
- Features, die es brauchen, zeigen **⚠ nicht gebaut**, mit „Braucht Extrude2, das fehlschlägt.“;
- der Statuschip sagt „1 Feature schlägt fehl“.

Beheben Sie die Ursache (oder machen Sie rückgängig), dann baut sich das Bauteil wieder auf. Häufige Meldungen und was zu tun ist, stehen in [Fehlerbehebung](topic:troubleshooting).

## Ein Feature unterdrücken

Unterdrücken schaltet ein Feature aus, ohne es zu löschen: nützlich, um ein Bauteil ohne eine Bohrung oder ein Muster auszuprobieren.

1. Wählen Sie das Feature aus.
2. Wählen Sie {{ui:Unterdrücken}}. Seine Zeile zeigt **aus**. Features, die es brauchen, werden auch nicht gebaut.
3. Wählen Sie {{ui:Unterdrückung aufheben}}, um es wieder einzuschalten.

## Zurückrollen

Zurückrollen baut das Bauteil nur bis zu einem Punkt, damit Sie es so sehen können, wie es vorher war, oder ein Feature weiter oben im Verlauf hinzufügen können.

1. Wählen Sie ein Feature und wählen Sie {{ui:Bis hierhin zurückrollen}}. Dieses Feature und jedes darunter sind ausgegraut und nicht gebaut. Eine Zeile **Rückrollleiste · vorwärts rollen** markiert die Stelle.
2. Jedes Feature, das Sie jetzt hinzufügen, kommt **an der Leiste** hinein, vor die ausgegrauten.
3. Klicken Sie auf **Rückrollleiste · vorwärts rollen**, um wieder alles zu bauen.

Die Position des Zurückrollens wird in der Datei gespeichert.

## Features umordnen

1. Wählen Sie das Feature aus.
2. Wählen Sie {{ui:Nach oben}} oder {{ui:Nach unten}}, oder drücken Sie, wenn seine Verlaufszeile den Fokus hat, {{key:Alt+Up}} oder {{key:Alt+Down}}.

Ein Feature kann nie über etwas rücken, das es verwendet. Die Schaltfläche ist ausgegraut, und wenn Sie mit der Maus darüber fahren (oder die Taste versuchen), erhalten Sie den Grund, zum Beispiel „Extrude2 verwendet Sketch2, also muss Sketch2 zuerst kommen.“

Was ein Feature verwendet: seine Skizze; die Fläche, auf der seine Skizze liegt; die Features, die ein Muster oder eine Spiegelung kopiert; eine Skizzenlinie oder Drehung, die als Richtung oder Achse dient.

## Ein Feature löschen

1. Wählen Sie das Feature aus und wählen Sie {{ui:Löschen}} im rechten Bereich oder in der Symbolleiste, oder drücken Sie {{key:Delete}}.
2. Verwenden andere Features es, fragt PartCraft: „Extrude3, Hole1 verwenden Extrude1 und werden auch gelöscht.“ Wählen Sie {{ui:Alle löschen}} oder {{ui:Abbrechen}}.

Das Löschen eines Features löscht nicht seine Skizze: Die Skizze erscheint wieder in der Ansicht als nicht verwendete Skizze, bereit für ein weiteres Feature. Löschen Sie die Skizze separat, wenn Sie sie nicht brauchen.

## Umbenennen

Wählen Sie das Feature aus und tippen Sie einen neuen **Namen** unten im rechten Bereich ein (bis zu 60 Zeichen). Der eigene Name des Bauteils steht im rechten Bereich, wenn nichts ausgewählt ist.

## Ordner

Ein langer Verlauf ist leichter zu lesen, wenn Schritte, die zusammengehören, in einem Ordner liegen.

1. Klicken Sie auf einen Schritt, dann Umschalt-Klick auf einen anderen, um die Schritte dazwischen auszuwählen, oder Strg-Klick (⌘-Klick auf einem Mac), um einzelne Schritte hinzuzufügen oder zu entfernen. Eine Leiste über der Liste zeigt, wie viele ausgewählt sind.
2. Wählen Sie {{ui:Gruppieren}}. Nur Schritte, die aufeinander folgen, lassen sich gruppieren; hat die Auswahl eine Lücke, ist die Schaltfläche aus, und die Leiste sagt, welcher Schritt dazwischen liegt. Ein Schritt, der schon in einem Ordner liegt, kann keinem anderen Ordner beitreten (Ordner verschachteln sich nicht).
3. Tippen Sie einen Namen und drücken Sie {{key:Enter}}. Um später umzubenennen, doppelklicken Sie auf den Ordner oder drücken Sie {{key:F2}} darauf.

Die Ordnerzeile hat einen Pfeil zum Ein- und Ausklappen, die Anzahl der Schritte darin und Schaltflächen, um jeden Schritt darin aus- oder einzuschalten, um die Gruppierung aufzuheben (die Schritte bleiben, der Ordner geht) und um zu löschen (die Schritte gehen mit; PartCraft fragt vorher). Hat ein Schritt darin einen Fehler oder eine Warnung, zeigt die Ordnerzeile eine Markierung, damit ein zugeklappter Ordner nie einen Fehler verbirgt. Ein- und Ausklappen funktioniert auch mit {{key:Left}} und {{key:Right}}.

Ein Ordner ändert nur, wie die Liste aussieht. Er ändert nie die Reihenfolge, in der das Bauteil gebaut wird, und Volumen und Modell sind gleich, ob der Ordner offen, zugeklappt oder entfernt ist. Um einen Schritt in einen Ordner zu verschieben, ziehen Sie ihn auf den Ordner, wenn er direkt daneben liegt; um den ersten oder letzten Schritt herauszunehmen, ziehen Sie ihn auf seinen eigenen Ordner. Verschieben, Löschen oder Hinzufügen von Schritten nahe einem Ordner hält den Ordner bei den Schritten, die weiterhin aufeinander folgen. Jede dieser Aktionen ist ein Schritt für Rückgängig; das Ein- und Ausklappen nicht.

Ordner werden in der Bauteildatei gespeichert. Ein älteres PartCraft öffnet das Bauteil und zeigt die Schritte ohne Ordner. Stimmen die Ordner einer Datei nicht mit ihren Schritten überein, lässt PartCraft den kaputten Ordner beim Öffnen der Datei weg und sagt es.

## Schritte finden

Das Feld über der Liste findet Schritte nach Namen; es passt auch auf die Namen von Bemaßungen in der Skizze eines Schritts. Daneben schränkt {{ui:Filter}} die Liste ein:

- **Fehler und Warnungen**: Schritte, die fehlgeschlagen sind oder warnen.
- **Unterdrückt**: Schritte, die ausgeschaltet sind.
- **Skizzen**: nur Skizzen.
- **Verwendet einen Parameter**: Schritte mit einem Maß oder einer Gleichung, die einen Parameter nennt, oder deren Skizze das tut. Wählen Sie einen Parameter in der Liste, um nur die Schritte zu sehen, die ihn verwenden.

Filter wirken zusammen und mit dem Text, den Sie tippen: Ein Schritt muss alle erfüllen. Während ein Filter aktiv ist, sagt die Liste „n von m Schritten“, und ein Ordner mit einem Treffer darin wird offen gezeigt (sein gespeicherter Zustand ändert sich nicht). Drücken Sie {{key:Esc}}, um den Text und die Filter zu löschen.

## Bauteile mit Hunderten von Features

Ein Bauteil mit Hunderten von Features wird bis 750 getestet. PartCraft behält den Volumenkörper, den es auf halbem Weg durch den Verlauf hatte, daher baut eine Änderung weit unten nur die Features danach neu auf; eine Änderung weit oben baut alles neu, was darauf aufbaut, und das dauert am längsten. Rückgängig und Wiederholen bauen nur von dem Punkt neu auf, an dem sich die beiden Zustände unterscheiden. Um an einem großen Bauteil schneller zu arbeiten, rollen Sie bis zu der Stelle zurück, an der Sie arbeiten (siehe Zurückrollen oben), oder unterdrücken Sie, was Sie im Moment nicht brauchen. Mehrere Schnitte und Aufsätze, die einander nicht berühren, werden zusammen angewendet, daher baut sich ein Bauteil aus vielen getrennten Löchern und Aufsätzen schneller, als die Anzahl der Features vermuten lässt.

Ein großes Bauteil baut sich im Hintergrund neu auf: Die Baustatusanzeige unten zeigt **Wird neu aufgebaut…** mit dem Fortschritt, und Ansicht, Panels und Menüs arbeiten während dessen weiter. Das Bauteil auf dem Bildschirm ist der zuletzt fertig gebaute, bis der neue bereit ist. Ändern Sie während des Neuaufbaus erneut etwas, baut PartCraft die neueste Version und verwirft die laufende. Ein kleines Bauteil baut sich sofort neu auf.

## Rückgängig und Wiederholen

- {{key:Mod+Z}} oder {{ui:Rückgängig}} macht die letzte Änderung rückgängig: ein Feature, eine Einstellung, eine Skizzenbearbeitung, ein Ziehen. Die Statusleiste sagt, was, zum Beispiel „Rückgängig gemacht: Bemaßung ändern.“
- {{key:Mod+Y}}, {{key:Mod+Shift+Z}} oder {{ui:Wiederholen}} führt sie erneut aus.
- PartCraft behält die letzten 200 Schritte (ein so großes Bauteil, dass 200 Kopien viel Speicher brauchen würden, behält weniger, niemals weniger als die neuesten 20). Änderungen auf dem Zeichnungsblatt (ein Schnitt, ein verschobenes GD&T-Symbol) stehen in derselben Liste. Eine Datei öffnen oder ein neues Bauteil beginnen leert sie.

:::mac
Auf einem Mac verwenden Sie ⇧⌘Z zum Wiederholen. In Safari kann ⌘Y den Browserverlauf öffnen.
:::
