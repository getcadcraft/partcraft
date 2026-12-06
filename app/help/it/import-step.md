---
title: Aprire un file STEP e costruirci sopra
summary: Portare in PartCraft un modello STEP di un fornitore o di un altro programma CAD come corpo solido, come nuovo pezzo oppure aggiunto a quello attuale, impostare quale verso è in alto, e aggiungere schizzi e funzioni.
keywords: step, stp, importa, apri step, ap203, ap214, ap242, modello del fornitore, solido muto, solido importato, asse verso l'alto, z verso l'alto, y verso l'alto, triangoli, sfaccettato, assieme step
from: b7923e59
---

PartCraft apre i file STEP (`.step` o `.stp`, AP203, AP214 e AP242) come **corpi solidi** su cui si può disegnare, tagliare, forare e combinare con le proprie funzioni. Il corpo non ha una cronologia propria: non si possono cambiare le dimensioni con cui è stato creato, solo aggiungere o tagliare.

Questa versione costruisce ogni pezzo con il kernel a mesh, quindi un file STEP viene **letto come triangoli**: le facce piane restano piane, e le facce curve (cilindri, coni, sfere, tori, superfici B-spline) diventano tante piccole facce piane. Il suo volume rientra entro una frazione percentuale di quello esatto. Mantenere esatte le facce curve richiede un kernel esatto, che non c'è in questa versione.

## Aprire un file STEP

1. Scegliere {{ui:Apri}} oppure premere {{key:Mod+O}}, e scegliere il file `.step` o `.stp`. Oppure trascinarlo sulla vista 3D.
2. PartCraft legge il file e mostra ciò che ha trovato, per esempio: "File AP214: 1 solido, 10 facce, letto come triangoli." Sotto ci sono il numero di triangoli, eventuali cose omesse o unite, e se il risultato si chiude.
3. Verificare **Verso l'alto nel file**. Un file STEP dichiara la propria unità (millimetri, pollici, metri…); PartCraft la converte in millimetri, quindi **Unità nel file** mostra Millimetri, "il file lo dice". **Dimensione qui** mostra quanto sarà grande.
4. Scegliere {{ui:Apri come corpo}} per un pezzo vuoto, oppure {{ui:Aggiungi a questo pezzo}} / {{ui:Nuovo pezzo}} quando il pezzo ha già delle funzioni. Aggiungere chiede cosa **Da usare per** fare: aggiungere, tagliare oppure mantenere solo la sovrapposizione.

Una funzione **Imported1** compare nella cronologia, e la barra di stato dice, per esempio, "plate.step è un corpo solido: 57995.937 mm³, 6 facce piane su cui disegnare."

## Un assieme STEP

Un assieme entra come **un solo corpo** con ogni pezzo dove il file lo posiziona ("3 pezzi posizionati nel file entrano dove stanno"). Un pezzo usato due volte entra due volte. I nomi dei pezzi e l'albero dell'assieme non vengono conservati.

## Impostare quale verso è in alto

La maggior parte dei programmi CAD usa Z verso l'alto; PartCraft usa Y verso l'alto. Per impostazione predefinita PartCraft ruota il file in modo che la sua Z punti in alto qui. Se il pezzo arriva coricato su un fianco, selezionare **Imported1** e impostare **Verso l'alto nel file** su **Y verso l'alto**. **Unità nel file** e **Da usare per** si possono cambiare anche lì; ogni modifica è un passo di annullamento.

## Costruire sopra

- Cliccare una faccia piana del corpo e scegliere {{ui:Schizzo su questa faccia}}. Le facce piane del modello STEP mantengono il loro posto quando il corpo viene ricostruito.
- Aggiungere tagli, fori, sporgenze, serie e specchi come su qualunque pezzo.
- Controllare la sua dimensione nel riquadro **Pezzo**: volume, area superficiale, dimensioni.

Raccordi, smussi e gusci richiedono il kernel esatto, come su qualunque pezzo in questa versione ([Il kernel a mesh](topic:solid-kernels)).

## Dove viene conservato

I triangoli sono memorizzati **dentro** il file `.partcraft.json`, quindi il file del pezzo è autosufficiente: non serve più il file STEP.

## Messaggi

| Messaggio | Significato |
|---|---|
| '"part.stp" non è un file STEP (non inizia con ISO-10303-21).' | Il file non è testo STEP. Chiedere al mittente un file STEP AP203, AP214 o AP242 |
| "Il file STEP non può essere letto: la sua sezione dati manca o è danneggiata." | Il file è troncato o danneggiato. Copiarlo di nuovo |
| "Il file STEP non contiene alcun corpo solido o di superficie: non c'è nulla da importare." | Il file contiene solo disegni, punti o dati. Chiedere un solido |
| "Quel file STEP è troppo grande (oltre 60 MB) per essere importato qui." e gli altri limiti del lettore (elementi, facce, triangoli) | Semplificare il modello alla fonte, oppure inviare i pezzi uno alla volta |
| "… righe danneggiate nel file sono state saltate." | Alcune righe non si sono potute leggere; il resto è entrato. Verificare il corpo |
| "… facce non si sono potute trasformare in triangoli e sono state omesse." | Quelle facce lasciano buchi, che PartCraft cerca di chiudere; se il corpo non si chiude, non viene aggiunto |
| "… facce di un tipo non letto (…) sono state saltate." | Un tipo di superficie raro. Chiedere il modello con superfici semplici o B-spline |
| "Non si chiude …" | Le facce non formano un solido chiuso (un modello di superficie, o facce omesse). PartCraft mostra le aperture e non aggiunge nulla |

## Limiti

- Le facce curve vengono disegnate e misurate come facce piane, come in ogni pezzo costruito da questa versione. PartCraft conserva con il corpo le facce piane, i cilindri, i coni, le sfere e i tori del file, quindi {{ui:Esporta}} › {{ui:STEP AP242 (solido esatto)}} li riscrive come superfici vere, i fori come fori, insieme alle funzioni aggiunte. Le facce che il file dà come spline, sweep o superfici di rivoluzione restano facce nell'esportazione. Un pezzo salvato prima della 0.9.1 non ha superfici conservate: aprire di nuovo il file STEP per ottenerle.
- {{ui:Esporta}} › {{ui:DXF dello schizzo o della faccia piana}} con una faccia piana scelta scrive un foro tondo del file come cerchio vero.
- Colori e PMI (tolleranze nel file) non vengono letti. {{ui:Apri}} non conserva neppure i nomi dei prodotti del file né la struttura dell'assieme; {{ui:Apri molti STEP}} li conserva insieme alla posizione di ciascun pezzo: [Aprire più file STEP insieme](topic:open-many-step-files).
- Oltre allo STEP, PartCraft apre come corpi solidi le mesh STL, OBJ e 3MF ([Aprire un STL, OBJ o 3MF](topic:open-meshes)) e i file `.3dm` ([Aprire un modello .3dm](topic:open-3dm-files)). I file FreeCAD `.FCStd` si aprono come nuovo pezzo ([Aprire un file FreeCAD](topic:open-fcstd-files)), e i progetti `.sc` e `.solidcraft` dai loro solidi salvati ([Aprire un file di progetto .sc](topic:open-sc-files)). I file `.sldprt` e `.sldasm` si aprono anch'essi ([Aprire file .sldprt e .sldasm](topic:open-solidworks-files)). IGES e gli altri file nativi di programmi diversi non sono supportati.
- Un pezzo con un solido STEP importato da una versione che aveva il kernel esatto mantiene il testo STEP; questa versione salta quella funzione ("non implementato"). Aprire di nuovo il file STEP per importarlo come triangoli.
