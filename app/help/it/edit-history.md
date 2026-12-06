---
title: Modificare un pezzo attraverso la sua cronologia
summary: Modificare funzioni e schizzi a posteriori, sopprimere, riportare indietro, inserire funzioni prima, riordinare, rinominare ed eliminare, e annullare ciascuna di queste operazioni.
keywords: cronologia, albero delle funzioni, albero di progettazione, modifica funzione, modifica schizzo, sopprimi, ripristina, rollback, torna indietro, vai avanti, riordina, sposta funzione, elimina, rinomina, annulla, ripeti, ricostruisci, rigenera, padre figlio, pezzo grande, molte funzioni, ricostruzione lenta, 750 funzioni
from: ce9a398a
---

Un pezzo PartCraft è la sua cronologia: l'elenco di piani, schizzi e funzioni a sinistra. PartCraft ricostruisce il solido dall'alto di quell'elenco ogni volta che qualcosa cambia. Cambiare un numero all'inizio dell'elenco cambia tutto ciò che è costruito su di esso.

## Modificare una funzione

1. Cliccare la funzione nella cronologia (oppure lo schizzo rientrato sotto di essa).
2. Cambiarne le impostazioni nel pannello destro. Ogni modifica ricostruisce subito.

Non c'è OK né Annulla: ogni modifica viene applicata. Se non piace, premere {{key:Mod+Z}}.

## Cambiare quali spigoli o facce usa un raccordo, uno smusso o un guscio

Fare doppio clic sulla funzione nella cronologia, oppure selezionarla e scegliere {{ui:Scegli spigoli}} (oppure {{ui:Scegli facce}}). Cliccare spigoli o facce per aggiungerli o toglierli, poi {{ui:Fine}} oppure {{key:Esc}}. Vedere [Arrotondare, smussare e svuotare](topic:fillet-chamfer-shell).

## Modificare uno schizzo

1. Fare doppio clic sullo schizzo nella cronologia, oppure selezionarlo e scegliere {{ui:Modifica schizzo}} nel pannello destro (oppure {{ui:Schizzo}} nella barra degli strumenti).
2. Il pezzo torna com'era quando lo schizzo è stato creato: le funzioni successive sono nascoste mentre si modifica.
3. Cambiare la geometria, le relazioni o le quote.
4. Chiudere lo schizzo. L'intero pezzo si ricostruisce con la modifica.

Per cambiare solo una dimensione non occorre aprire lo schizzo. Selezionare la funzione o lo schizzo e cambiare il numero sotto **Quote dello schizzo** (oppure **Quote guida**) nel pannello destro. Vedere [Cambiare le dimensioni senza aprire lo schizzo](topic:change-sizes).

## Quando una funzione fallisce

Se una modifica rende impossibile una funzione, PartCraft costruisce tutto il resto e segnala il problema:

- la funzione mostra **⚠ errore** nella cronologia, e il suo messaggio è in cima al suo pannello destro (passare sulla riga per leggerlo anche lì);
- le funzioni che ne hanno bisogno mostrano **⚠ non costruita**, con "Richiede Extrude2, che non riesce.";
- il chip della barra di stato dice "1 funzione in errore".

Risolvere la causa (oppure annullare), e il pezzo torna a costruirsi. I messaggi più comuni e cosa fare sono in [Risoluzione dei problemi](topic:troubleshooting).

## Sopprimere una funzione

Sopprimere spegne una funzione senza eliminarla: utile per provare un pezzo senza un foro o una serie.

1. Selezionare la funzione.
2. Scegliere {{ui:Sopprimi}}. La sua riga mostra **off**. Anche le funzioni che ne hanno bisogno non vengono costruite.
3. Scegliere {{ui:Ripristina}} per riaccenderla.

## Riportare indietro

Riportare indietro costruisce il pezzo solo fino a un certo punto, così lo si può vedere com'era, oppure aggiungere una funzione più in alto nella cronologia.

1. Selezionare una funzione e scegliere {{ui:Torna qui}}. Quella funzione e ogni altra sotto di essa diventano grigie e non vengono costruite. Una riga **Barra di rollback · vai avanti** segna il punto.
2. Qualsiasi funzione si aggiunga ora va **alla barra**, prima di quelle grigie.
3. Cliccare **Barra di rollback · vai avanti** per costruire di nuovo tutto.

La posizione di rollback è salvata nel file.

## Riordinare le funzioni

1. Selezionare la funzione.
2. Scegliere {{ui:Sposta su}} o {{ui:Sposta giù}}, oppure, con la sua riga della cronologia a fuoco, premere {{key:Alt+Up}} oppure {{key:Alt+Down}}.

Una funzione non può mai salire sopra qualcosa che usa. Il pulsante è disattivato, e passarci sopra (o provare il tasto) dà il motivo, per esempio "Extrude2 usa Schizzo2, quindi Schizzo2 deve venire prima."

Cosa usa una funzione: il suo schizzo; la faccia su cui poggia il suo schizzo; le funzioni che una serie o uno specchio copia; una linea di schizzo o una rivoluzione usata come direzione o asse.

## Eliminare una funzione

1. Selezionare la funzione e scegliere {{ui:Elimina}} nel pannello destro o nella barra degli strumenti, oppure premere {{key:Delete}}.
2. Se altre funzioni la usano, PartCraft chiede: "Extrude3, Hole1 usano Extrude1 e saranno eliminate anch'esse." Scegliere {{ui:Elimina tutto}} oppure {{ui:Annulla}}.

Eliminare una funzione non elimina il suo schizzo: lo schizzo ricompare nella vista come schizzo inutilizzato, pronto per un'altra funzione. Eliminare lo schizzo separatamente se non serve.

## Rinominare

Selezionare la funzione e digitare un nuovo **Nome** in fondo al pannello destro (fino a 60 caratteri). Il nome del pezzo è nel pannello destro quando non è selezionato nulla.

## Cartelle

Una cronologia lunga è più facile da leggere quando i passi che appartengono insieme stanno in una sola cartella.

1. Cliccare un passo, poi Shift-cliccare un altro per selezionare i passi tra di essi, oppure Ctrl-cliccare (⌘-clic su Mac) per aggiungere o togliere singoli passi. Una barra sopra l'elenco mostra quanti sono selezionati.
2. Scegliere {{ui:Raggruppa}}. Si possono raggruppare solo passi che si susseguono; se la selezione ha un buco, il pulsante è disattivato e la barra dice quale passo si trova in mezzo. Un passo già in una cartella non può entrarne in un'altra (le cartelle non si annidano).
3. Digitare un nome e premere {{key:Enter}}. Per rinominare in seguito, fare doppio clic sulla cartella o premere {{key:F2}} su di essa.

La riga della cartella ha una freccia che la ripiega, il numero di passi al suo interno, e pulsanti per spegnere o accendere tutti i passi al suo interno, per disgregarla (i passi restano, la cartella va via) e per eliminarla (anche i passi vanno via: PartCraft lo chiede prima). Se un passo al suo interno ha un errore o un avviso, la riga della cartella mostra un segnale, così una cartella ripiegata non nasconde mai un guasto. Ripiegare e distendere funziona anche con {{key:Left}} e {{key:Right}}.

Una cartella cambia solo l'aspetto dell'elenco. Non cambia mai l'ordine in cui il pezzo viene costruito, e il volume e il modello sono gli stessi con una cartella aperta, ripiegata o rimossa. Per spostare un passo in una cartella, trascinarlo sulla cartella quando è proprio accanto ad essa; per togliere il primo o l'ultimo passo, trascinarlo sulla propria cartella. Spostare, eliminare o aggiungere passi vicino a una cartella mantiene la cartella sui soli passi che ancora si susseguono. Ognuna di queste operazioni è un passo di annullamento; ripiegare no.

Le cartelle sono salvate nel file del pezzo. Un PartCraft più vecchio apre il pezzo e mostra i passi senza le cartelle. Se le cartelle di un file non corrispondono ai suoi passi, PartCraft lascia fuori la cartella guasta e lo segnala aprendo il file.

## Trovare passi

La casella sopra l'elenco trova i passi per nome; corrisponde anche ai nomi delle quote nello schizzo di un passo. Accanto ad essa, {{ui:Filtro}} restringe l'elenco:

- **Errori e avvisi**: passi falliti o con avvisi.
- **Soppressi**: passi spenti.
- **Schizzi**: solo schizzi.
- **Usa un parametro**: passi con una dimensione o un'equazione che nomina un parametro, oppure il cui schizzo lo nomina. Scegliere un parametro nell'elenco per vedere solo i passi che lo usano.

I filtri funzionano insieme, e con il testo che si digita: un passo deve soddisfarli tutti. Mentre un filtro è attivo, l'elenco dice "n di m passi", e una cartella con una corrispondenza al suo interno viene mostrata aperta (il suo stato salvato non cambia). Premere {{key:Esc}} per cancellare il testo e i filtri.

## Pezzi con centinaia di funzioni

Un pezzo con centinaia di funzioni è verificato fino a 750. PartCraft conserva il solido che aveva a metà della cronologia, quindi una modifica tardiva ricostruisce solo le funzioni successive; una modifica vicino all'inizio ricostruisce tutto ciò che vi è costruito sopra, e richiede più tempo. Annullamento e ripristino ricostruiscono solo da dove differiscono i due stati. Per lavorare più velocemente su un pezzo grande, riportare indietro fino al punto in cui si lavora (vedere Torna indietro sopra) oppure sopprimere ciò che non serve per ora. Più tagli e sporgenze che non si toccano vengono applicati insieme, quindi un pezzo fatto di molti fori e sporgenze separati si costruisce più in fretta di quanto suggerisca il numero di funzioni.

Un pezzo grande si ricostruisce in sottofondo: il chip in basso dice **Ricostruzione…** con quanto è avanzata, e la vista, i pannelli e i menu continuano a funzionare mentre gira. Il pezzo sullo schermo è l'ultimo costruito finché il nuovo non è pronto. Se si cambia qualcosa di nuovo mentre si ricostruisce, PartCraft costruisce la versione più recente e scarta quella in corso. Un pezzo piccolo si ricostruisce subito.

## Annulla e ripristina

- {{key:Mod+Z}} oppure {{ui:Annulla}} annulla l'ultima modifica: una funzione, un'impostazione, una modifica allo schizzo, un trascinamento. La barra di stato dice cosa, per esempio "Annullato: modifica quota."
- {{key:Mod+Y}}, {{key:Mod+Shift+Z}} oppure {{ui:Ripristina}} lo rifanno.
- PartCraft conserva gli ultimi 200 passi (un pezzo così grande che 200 copie occuperebbero troppa memoria ne conserva di meno, mai meno dei 20 più recenti). Le modifiche sul foglio di disegno (una sezione, un simbolo GD&T spostato) sono nello stesso elenco. Aprire un file o avviare un pezzo nuovo lo svuota.

:::mac
Su un Mac, usare ⇧⌘Z per ripristinare. In Safari, ⌘Y può aprire la cronologia del browser.
:::
