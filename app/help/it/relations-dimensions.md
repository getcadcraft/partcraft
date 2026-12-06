---
title: Definire completamente uno schizzo con relazioni e quote
summary: Aggiungere relazioni dal pannello destro e quote con lo strumento Quota, leggere i colori di schizzo sotto-definito, completamente definito e sovra-definito, e correggere uno schizzo sovra-definito.
keywords: relazioni, vincoli, quote, quota intelligente, completamente definito, sotto-definito, sovra-definito, gradi di libertà, coincidente, orizzontale, verticale, parallelo, perpendicolare, tangente, uguale, concentrico, punto medio, fissa, conflitto, ridondante
from: a71c3e44
---

Uno schizzo è **completamente definito** quando ogni punto e ogni dimensione sono fissati da relazioni e quote. Uno schizzo completamente definito cambia solo quando si cambia un numero, quindi il pezzo si comporta in modo prevedibile quando lo si modifica più tardi. PartCraft non obbliga a definire completamente uno schizzo, ma mostra sempre quanto si è vicini.

## Leggere lo stato dello schizzo

Lo stato compare in tre posti: l'etichetta in alto a sinistra della vista, il messaggio in cima al pannello destro e il contrassegno nella cronologia.

| Stato | Etichetta | Colore della geometria | Cosa significa |
|---|---|---|---|
| Sotto-definito | "Sotto-definito · 3 gradi di libertà" | Blu | Qualche geometria può ancora muoversi. Trascinare la geometria blu per vedere in quale direzione |
| Completamente definito | "Completamente definito" | Inchiostro (nero su Carta, chiaro su Modello) | Ogni punto e ogni dimensione sono fissati |
| Sovra-definito | "Sovra-definito" | Rosso sulle relazioni coinvolte | Alcune relazioni si contraddicono, oppure una è già implicata da altre |

La geometria di costruzione è grigia e tratteggiata, qualunque sia il suo stato. Gli elementi selezionati sono arancioni. Un "grado di libertà" è un modo in cui qualcosa può ancora muoversi: un punto libero ne ha due (sinistra-destra e su-giù), un cerchio libero ne ha tre (il suo centro e il suo raggio).

La legenda sotto il messaggio nel pannello destro ripete i colori.

## Aggiungere una quota

1. Premere {{key:D}} oppure scegliere {{ui:Quota}}.
2. Cliccare ciò che si vuole misurare:
   - **una linea**: la sua lunghezza;
   - **un cerchio**: il suo diametro; **un arco**: il suo raggio;
   - **due punti** (un punto finale, un centro, un punto libero o l'origine): la distanza tra di essi;
   - **un punto e una linea**: la distanza dal punto alla linea;
   - **due linee parallele**: la distanza tra di esse; **due linee ad angolo**: l'angolo tra di esse.
3. Dopo un elemento, la barra di stato dice "Clicca un secondo elemento, oppure clicca dove deve andare la quota." Cliccare un secondo elemento, oppure cliccare nello spazio vuoto dove si vuole il numero.
4. Si apre una casella numerica con il valore attuale. Digitare la misura e premere {{key:Enter}}. {{key:Esc}} mantiene il valore misurato.

**Il punto in cui si colloca il numero decide il tipo** per una linea inclinata o per due punti: collocarlo sopra o sotto per ottenere una distanza orizzontale, a sinistra o a destra per ottenere una distanza verticale, e altrove per la distanza vera (allineata).

La casella accetta numeri semplici in millimetri o gradi, come `25`, `12.5` o `1e3`. Un `⌀`, `Ø` o `R` iniziale, oppure un `mm` o `°` finale, vengono ignorati. Gli angoli vanno da 0 a 180 gradi. Un'operazione come `20+5` non è accettata; per collegare una misura a una variabile o a una formula, iniziare con `=`.

Per cambiare una quota in seguito, fare doppio clic sul suo numero nello schizzo, oppure scegliere **Modifica** accanto ad essa nell'elenco del pannello destro.

:::tip
Si può anche selezionare prima la geometria (strumento Seleziona) e scegliere un pulsante di quota nel pannello destro: {{ui:Distanza}}, {{ui:Distanza orizzontale}}, {{ui:Distanza verticale}}, {{ui:Raggio}}, {{ui:Diametro}} o {{ui:Angolo}}. Vengono mostrati solo quelli adatti alla selezione. Questo è il modo per dare a un cerchio un raggio invece di un diametro.
:::

## Aggiungere una relazione

Le relazioni si aggiungono dal pannello destro, non con uno strumento.

1. Premere {{key:S}} per Seleziona.
2. Cliccare un elemento, poi {{key:Shift}}+clic su un secondo se la relazione ne richiede due. Anche l'origine può essere selezionata.
3. Il pannello destro dice "Selezionato: linea l3, punto p1" e mostra un pulsante per ogni relazione adatta, come {{ui:∥ Parallelo}} o {{ui:• Coincidente}}.
4. Scegliere il pulsante. Lo schizzo si risolve subito.

Se nessuna relazione si adatta, il pannello dice "Nessuna relazione si adatta a questa selezione. Seleziona uno o due elementi (Shift+clic aggiunge)."

L'elenco completo delle relazioni, ciò che ciascuna richiede e cosa fa, è in [Relazioni e quote dello schizzo](topic:sketch-relations).

Le relazioni compaiono nello schizzo come piccoli simboli accanto alla geometria (H, V, ∥, ⊥, T, =, ◎, M, ⚓). I punti di coincidenza sono nascosti a meno che la geometria non sia selezionata o la relazione non sia in difficoltà. Cliccare un simbolo per selezionare la relazione.

## Un esempio svolto: il profilo di una staffa a L

1. Schizzare sul **Piano anteriore**. Con lo strumento Linea, partire dall'origine e cliccare sei angoli di una L, terminando di nuovo sull'origine. La catena finisce da sola quando si clicca il primo punto.
2. Le linee disegnate quasi orizzontali o verticali hanno già le relazioni H e V, tranne l'ultima: una linea che termina su un punto esistente non riceve alcuna relazione automatica. Premere {{key:S}}, cliccare quell'ultima linea e scegliere {{ui:V Verticale}} nel pannello destro. L'etichetta dice "Sotto-definito · 4 gradi di libertà".
3. Premere {{key:D}}. Cliccare la linea inferiore, cliccare sotto di essa, digitare `80`, {{key:Enter}}.
4. Cliccare la linea sinistra, cliccare a sinistra di essa, digitare `60`, {{key:Enter}}.
5. Quotare allo stesso modo la linea corta superiore con `20` e la linea verticale interna con `45`.
6. L'etichetta ora dice **Completamente definito** e l'intera L diventa inchiostro.

## Correggere uno schizzo sovra-definito

Quando una nuova relazione o quota contraddice le altre, PartCraft non sposta nulla. La geometria resta esattamente com'era, le relazioni coinvolte diventano rosse e la barra di stato le nomina:

- "Sovra-definito: Orizzontale, Distanza 40 non possono essere tutte soddisfatte. Annulla, oppure elimina una di esse." Le relazioni sono in conflitto.
- "Sovra-definito: Parallelo è già implicito. Eliminarlo." La relazione non aggiunge nulla: le altre la impongono già. (I lati di un rettangolo, per esempio, sono già paralleli.)

Per correggerlo:

1. Premere {{key:Mod+Z}} per annullare l'ultima modifica, oppure
2. Trovare l'elemento rosso nell'elenco **Relazioni e quote** nel pannello destro (un gruppo che lo contiene è aperto e rosso) e scegliere **Elimina** accanto ad esso. Si può anche cliccare il suo simbolo o numero nello schizzo e premere {{key:Delete}}.

:::note
Una quota che si limiterebbe a riportare una misura già fissata dalle altre relazioni viene aggiunta come quota di **riferimento**: il suo numero è tra parentesi, non vincola nulla e segue la geometria. Vedere [Relazioni e quote dello schizzo](topic:sketch-relations).
:::

Uno schizzo sovra-definito con un vero conflitto fa fallire la funzione che lo usa ("Sovra-definito: 1 relazione non può essere soddisfatta."), e la cronologia la segna **⚠ errore**. Uno schizzo solo ridondante viene ancora costruito, con un avviso ⚠.

## Trascinare per trovare ciò che è libero

In Seleziona, trascinare qualunque punto o linea blu. Il risolutore la sposta il meno possibile mantenendo ogni relazione. Se un trascinamento romperebbe una relazione, la geometria torna indietro. È il modo più rapido per vedere quale quota manca ancora.

## L'elenco delle relazioni

Quando non c'è nulla di selezionato, il pannello destro elenca **Relazioni e quote**. Ogni riga ha:

- **Modifica** (solo per le quote): apre la casella numerica;
- **Seleziona**: la seleziona nello schizzo;
- **Elimina**: la rimuove.

Le relazioni di un tipo che compaiono più di una volta condividono una riga, come "Coincidente × 5" per un rettangolo legato all'origine. Cliccare la riga per aprirla: ogni relazione è elencata con ciò che lega ("punto p2, punto p4") con il proprio **Seleziona** ed **Elimina**. La riga stessa ha:

- **Seleziona**: le seleziona tutte nello schizzo;
- **Elimina tutto**: le rimuove tutte in un solo passo ({{key:Mod+Z}} le riporta).

Un gruppo che contiene una relazione sovra-definita si apre da solo, con il suo nome in rosso. Le quote sono sempre elencate una per riga, con i loro valori.

Con della geometria selezionata, l'elenco mostra solo le **Relazioni sulla selezione**.
