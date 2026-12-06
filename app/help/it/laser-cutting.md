---
title: Inviare un disegno a un laser
summary: Scegliere cosa fa ciascun layer (taglio, incisione a linee, incisione di un'immagine, riempimento), visualizzare i movimenti della testa, salvare il G-code laser in modalità GRBL, oppure inviarlo dal browser dopo aver inquadrato il lavoro.
keywords: inizio dell'attacco, uscita dell'attacco, perforazione, sovrataglio, perforazione, punto di inizio, direzione di taglio, laser, taglierina laser, incisore laser, GRBL, G-code, incisione, riempimento, dithering, incisione di un'immagine, tracciatura, Web Serial, Linux, inquadra il lavoro, potenza, velocità, passate
from: 97728358
---

Il pannello {{ui:Laser}} trasforma i layer di un disegno in un programma per un laser che usa GRBL (la maggior parte dei controllori amatoriali e delle piccole officine con diodi e CO2). In PartCraft, scegliere {{ui:Esporta}} › {{ui:Programma laser…}}, poi {{ui:Aggiungi contorni da un DXF…}}: i contorni e i fori entrano sul layer CUT. Anche gli sviluppi piani delle parti di lamiera entrano, con le loro linee di piega sul layer BEND (vedere [Lamiera](topic:sheet-metal)). Le impostazioni sono salvate nel file del pezzo o dell'assieme.

:::warning
Provare ogni impostazione prima su uno scarto, indossare una protezione per gli occhi adatta al proprio laser, tenere chiuso il coperchio dove ce n'è uno, e non lasciare mai un laser acceso senza sorveglianza. I numeri con cui parte un layer sono segnaposto, non raccomandazioni per alcun materiale.
:::

## Scegliere cosa fa ogni layer

Ogni layer del disegno è una riga. {{ui:Fa}} lo imposta su **Taglio**, **Tracciatura**, **Incidi linee**, **Riempi forme**, **Incidi immagine** oppure **Non inviato**, con una {{ui:Potenza %}}, una {{ui:Velocità mm/min}} e un numero di {{ui:Passate}}.

- **Riempi** brucia l'interno delle forme chiuse con linee, distanti {{ui:Interlinea}}, con un {{ui:Angolo}}, in entrambi i sensi o in uno solo, con un margine di sovracorsa perché la testa sia già in velocità quando il laser si accende; il tratteggio incrociato aggiunge una seconda passata a 90°. Una forma con un foro resta aperta al foro.
- **Incidi immagine** trasforma un'immagine in punti (Floyd–Steinberg, Atkinson, ordinato, oppure semplice bianco e nero con una soglia) o, con *Livelli di grigio*, in potenza variabile.
- Ordine: prima immagini e riempimenti, poi incisione a linee, poi tracciature, poi tagli, così un pezzo tagliato non si muove mentre viene inciso. Dentro uno stesso layer i percorsi vanno **dall'interno verso l'esterno** (un foro prima della piastra che lo contiene), con il più vicino dopo.

## Conservare ciò che ha funzionato: le mie impostazioni

Quando si trovano numeri che funzionano, conservarli con un nome. Sulla riga di un layer, {{ui:Salva come…}} chiede un nome e una nota e mantiene la modalità, la potenza, la velocità e le passate di quel layer (per i layer di riempimento e immagine anche l'interlinea, l'angolo, la sovracorsa e la direzione). L'elenco {{ui:Le mie impostazioni}} su ogni riga lo offre; sceglierne uno copia i suoi numeri in quel layer, come un solo passo di annullamento. Le voci che corrispondono al tipo del layer compaiono per prime.

- L'app non fornisce valori: l'elenco è vostro, e all'inizio è vuoto. Provare su uno scarto e annotare ciò che funziona.
- {{ui:Le mie impostazioni…}} sotto la tabella rinomina una voce, ne modifica la nota, la elimina, ed esporta o importa l'elenco come file. Importando un nome già presente chiede se tenere entrambi (il nuovo diventa "(2)") o sostituire.
- L'elenco è conservato in questo browser, per ogni disegno e per entrambe le app CadCraft e PartCraft qui. Non è salvato in un disegno: un disegno mantiene i propri numeri di layer, quindi si apre allo stesso modo su un altro computer. Per spostare l'elenco su un altro computer, esportarlo e importarlo.
- Non ancora provato: le finestre di CadCraft Studio, e un laser reale.

## Trovare i numeri per un nuovo materiale: griglie di prova

Un foglio nuovo e nessun numero? Premere {{ui:Griglia di prova…}} sotto i layer. Il pannello crea una piccola griglia etichettata, da incidere su uno scarto. Il disegno e i suoi layer non vengono toccati: l'anteprima, {{ui:Salva G-code…}}, {{ui:Inquadra il lavoro}} e {{ui:Invia lavoro}} lavorano tutti sulla griglia finché il blocco è aperto, e {{ui:Chiudi griglia di prova}} riporta il lavoro del disegno. L'invio resta disattivato finché la testa non ha inquadrato questa griglia, come per ogni lavoro. L'app non fornisce valori per i materiali: ogni intervallo parte vuoto e si digita. Una potenza superiore al 100 % o più di 20 righe o colonne viene limitata, e il pannello lo dice. Il blocco mostra la dimensione che la griglia occupa sul piano e avvisa quando è più grande del piano inserito in {{ui:Macchina}}.

- **Potenza e velocità**: le righe variano la potenza, le colonne variano la velocità (o il numero di passate). Ogni casella viene tagliata, tracciata o riempita, e i numeri accanto alle righe e alle colonne vengono incisi come tratti alla potenza e velocità di etichetta (partono dal valore più basso dei vostri intervalli). Guardare la griglia, scegliere la casella che ha funzionato, e digitarne riga e colonna in {{ui:Salva una casella come mia impostazione}} per conservarla in Le mie impostazioni.
- **Interlinea**: caselle riempite a una potenza e velocità, dalla spaziatura più stretta alla più larga. Scegliere la più larga che riempie ancora in modo uniforme.
- **Kerf**: una striscia con fessure di larghezze a gradini intorno a una larghezza nominale, e una striscia di linguette della larghezza nominale, entrambe numerate. Tagliarle entrambe, trovare la fessura in cui una linguetta entra stretta: la larghezza di taglio è circa (nominale − larghezza di quella fessura) ÷ 2 per quelle impostazioni. Questo misura solo il kerf; non sposta alcun percorso.
- **Fuoco**: linee parallele numerate a una potenza e velocità. La testa si ferma prima di ogni linea (`M0`): spostarla a mano a una nuova altezza, riprendere dal controllore, e la linea più sottile e nitida mostra il fuoco migliore. Su una macchina con un asse Z la griglia può invece far variare l'altezza da sola (vedere [Una macchina con un asse Z](topic:laser-cutting#a-machine-with-a-z-axis)).

Non ancora provato: una macchina reale e le finestre di CadCraft Studio.

## Più operazioni su un layer

Un layer può eseguire più di un'operazione sulle proprie forme, per esempio riempire un logo e poi tagliarvi intorno, senza copiare le forme su un secondo layer. Sotto un layer che è Taglio, Tracciatura, Incidi linee o Riempi forme, premere {{ui:Aggiungi operazione}}: compare una riga rientrata con i propri campi {{ui:Fa}}, {{ui:Potenza %}}, {{ui:Velocità mm/min}} e {{ui:Passate}}, le impostazioni che vanno con quella modalità, e la propria lista {{ui:Le mie impostazioni}}. Un layer può avere fino a tre operazioni aggiuntive (quattro in tutto). Un layer che è {{ui:Non inviato}} o un layer {{ui:Incidi immagine}} non può avere operazioni aggiuntive: se si passa un tale layer a una di quelle modalità, le sue operazioni aggiuntive vengono tolte e il pannello lo dice; {{ui:Annulla}} le riporta.

- {{ui:Rimuovi}} toglie un'operazione aggiuntiva. {{ui:Sposta su}} e {{ui:Sposta giù}} scambiano un'operazione con la vicina (la prima aggiuntiva scambia con la riga del layer).
- L'anteprima disegna ogni operazione, per esempio le linee di riempimento e il contorno di taglio insieme, e il tempo e la lunghezza della bruciatura si sommano.
- Il G-code salvato ha una riga di commento per ciascuna, come `; layer A, operazione 2 di 2: taglio potenza 80% velocità 300 x1`, e le parole S e F cambiano tra di esse.
- Ordine: a meno che non si spunti {{ui:Tieni insieme questo layer}}, l'intero lavoro esegue ancora prima i riempimenti, poi l'incisione a linee, poi le tracciature, poi i tagli, su tutti i layer. Con la spunta, tutte le operazioni di quel layer vengono eseguite una dopo l'altra, nell'ordine delle righe, prima del layer successivo; il gruppo sta dove si trova la sua modalità più precoce.
- Inizi e fini (sotto) : attacchi, perforazione, sovracorsa e perforazione a punti sono impostati su ogni operazione di Taglio o Tracciatura; un punto di inizio o una direzione scelta nell'anteprima si applica a ogni operazione di taglio o tracciatura di quel layer.
- Un'operazione di riempimento richiede forme chiuse; linee aperte sul layer restano alle altre operazioni, e il pannello lo segnala.

Non ancora provato: una macchina reale e le finestre di CadCraft Studio. Non ancora implementato: operazioni aggiuntive su un layer di immagine, un offset del kerf per ogni operazione.

## Bruciare un'immagine solo dentro una forma

Un layer immagine può essere mascherato con forme. Disegnare forme chiuse (un cerchio per un sottobicchiere, per esempio) su un layer proprio. Sulla riga dell'immagine, sotto {{ui:Maschera layer}}, scegliere quel layer, poi scegliere {{ui:Dentro le forme}} oppure {{ui:Fuori dalle forme}}. Brucia solo la parte scelta, e l'anteprima, il tempo e il G-code salvato la seguono.

- Una forma dentro un'altra forma è un foro, quindi due cerchi uno dentro l'altro fanno un anello.
- {{ui:Bordo sfumato (mm)}} sfuma la bruciatura per quella distanza (da 0 a 20 mm) invece di fermarsi alla linea. Il bordo sfumato viene applicato prima che l'immagine sia trasformata in punti, quindi la sfumatura appare come punti che si assottigliano.
- Contano solo le forme chiuse. Le linee aperte sul layer maschera vengono ignorate, e il pannello dice quante sono. Se il layer maschera non ha alcuna forma chiusa (o non esiste più), l'immagine viene bruciata per intero, con una nota.
- Il layer maschera non viene tagliato a meno che non gli si dia un'operazione (per esempio Taglio), e in quel caso viene tagliato dopo che l'immagine è stata incisa.

Non ancora provato: una macchina reale e le finestre di CadCraft Studio. Non ancora implementato: una seconda immagine come maschera, le parti trasparenti di un'immagine come maschera.

## Profondità di incisione a gradini

Un'immagine in grigio in cui il scuro significa profondo (una moneta, una mappa, un volto) può essere incisa con passate a gradini, così le parti scure vengono ripassate più volte di quelle chiare. Sulla riga dell'immagine, sotto {{ui:Passate di profondità (0 = disattivato)}}, digitare il numero di gradini (da 2 a 32). Otto gradini danno otto bruciature, ciascuna più piccola della precedente: il gradino 1 copre tutto ciò che non è bianco, e ogni gradino successivo copre solo la parte più profonda del precedente.

- {{ui:Profondo dove}} sceglie tra {{ui:Lo scuro è profondo}} e {{ui:Il chiaro è profondo}}.
- {{ui:Potenza, primo passo %}} e {{ui:Potenza, ultimo passo %}} danno la potenza del gradino 1 e dell'ultimo, che salgono in modo uniforme tra di essi. Valori uguali bruciano ogni gradino alla stessa potenza.
- {{ui:Pausa tra i passi (s)}} ferma la testa con il laser spento per quel numero di secondi tra i gradini (da 0 a 600), per esempio per rimettere a fuoco a mano.
- Con le passate di profondità attive, il metodo dell'immagine e i livelli di potenza non vengono usati: ogni gradino è una semplice bruciatura. Le {{ui:Passate}} del layer ripetono ciascun gradino. Una maschera sul layer si applica a ogni gradino.
- {{ui:Anteprima passo}} mostra tutti i gradini impilati oppure uno solo. Il G-code ha un commento `; passo di profondità k di n` prima di ogni gradino. Un gradino senza nulla da bruciare viene saltato, e il pannello lo dice.

Le passate di profondità richiedono un layer immagine, e il pannello Laser di PartCraft non ha layer immagine, quindi questa parte riguarda CadCraft.

Il tempo è la somma dei gradini e delle pause. Non ancora provato: una macchina reale, la profondità raggiunta in un materiale, e le finestre di CadCraft Studio. Non ancora implementato: rimettere a fuoco da soli tra i gradini, una mappa di profondità ricavata da un modello 3D.

## Dove inizia e finisce un taglio

Sotto ogni layer di **Taglio** o **Tracciatura** c'è una riga, {{ui:Inizi e fini}}, vuota all'inizio:

- {{ui:Attacco iniziale}} e {{ui:Attacco finale}}: **Dritto** oppure **Arco**, con una lunghezza in mm. Un attacco sta dal lato dello scarto: fuori da un pezzo, dentro un foro, così il segno di perforazione e la piccola sbavatura finale cadono sul rifiuto. Un arco è un quarto di cerchio che si unisce al contorno in modo liscio; un attacco dritto incontra il contorno a 45°. Un attacco che incrocerebbe un'altra linea, oppure entrerebbe nel pezzo (un arco troppo grande per un foro piccolo), viene omesso per quella forma, e il pannello dice quante.
- {{ui:Ritardo di foratura (s)}}: la testa si ferma all'inizio di ogni percorso e il laser resta acceso per quel tempo. Questo viene scritto come `M3`, `G4 P` e la parola di modo di nuovo, perché in modalità dinamica (`M4`) una testa ferma brucia a potenza zero. Aggiunge il ritardo alla stima del tempo per ogni percorso.
- {{ui:Sovrataglio (mm)}}: il percorso continua oltre il suo inizio di questa distanza prima dell'attacco finale, così la giunzione viene bruciata completamente.
- {{ui:Perforazione: incisione (mm)}} e {{ui:Salto (mm)}}: la linea viene bruciata per la prima lunghezza, saltata (laser spento) per la seconda, e così via; l'ultimo tratto viene accorciato. Funziona su percorsi aperti e chiusi. Un contorno perforato non ha attacchi né sovrataglio.

Con più passate, gli attacchi e il ritardo di foratura sono solo sulla prima passata; le passate successive partono dal contorno.

Per scegliere dove inizia un contorno e in che verso va, fare clic destro su di esso nell'anteprima: {{ui:Inizia qui}}, {{ui:Percorri in senso orario}}, {{ui:Percorri in senso antiorario}}, {{ui:Come disegnato}} oppure {{ui:Reimposta questa forma}}. Un piccolo punto viola con una freccia indica ogni inizio e la sua direzione; gli attacchi sono disegnati in un grigio più scuro. {{ui:Reimposta tutti gli inizi}} cancella ogni scelta. Le scelte sono salvate con il lavoro e vengono ritrovate tramite il contorno più vicino: se si modifica il disegno in modo che un inizio non sia più su una forma, il pannello dice che è stato omesso. Una pressione lunga su uno schermo touch non apre ancora il menu.

Non ancora provato: una macchina reale, offset del kerf insieme agli attacchi (non c'è offset del kerf), linguette, attacchi su percorsi aperti, le finestre di CadCraft Studio e gli schermi touch.

## Una macchina con un asse Z

Se la testa del laser sale e scende con un motore, spuntare {{ui:Questa macchina ha un asse Z}} sotto {{ui:Macchina}}. Digitare la {{ui:Avanzamento Z (mm/min)}} e la {{ui:Z minima (mm)}} e la {{ui:Z massima (mm)}} che la testa può raggiungere. Compaiono allora due campi su ciascun layer (e su ogni operazione aggiuntiva):

- {{ui:Offset del fuoco (mm)}}: la Z a cui il layer brucia, una volta, per esempio per mettere a fuoco su una tavola spessa senza spessori.
- {{ui:Discesa per passata (mm)}}: la testa scende di questo valore prima di ogni passata dopo la prima, così un compensato di 6 mm tagliato in tre passate con una discesa di 2 brucia a Z 0, -2 e -4, e il raggio resta a fuoco mano a mano che il taglio si approfondisce. Sotto il layer il pannello elenca la Z di ogni passata.

Z 0 è dove si imposta lo zero di lavoro sulla macchina, e una Z negativa è più in basso. Il file non imposta mai lo zero di Z da solo, e sposta Z solo con il laser spento (il controllore riceve `M5` prima, e l'avanzamento della bruciatura successiva viene riscritto). Alla fine la testa torna a Z 0 e poi a X0 Y0. Se una passata andasse oltre la Z minima o massima digitata, il pannello indica il layer e la passata, e non viene salvato né inviato nulla finché non si cambia. L'inquadratura non sposta mai Z.

Con passi di profondità attivi per un'immagine, la discesa si applica alle passate di ciascun passo. In {{ui:Griglia di prova…}}, la griglia di fuoco offre {{ui:Gestisci il passo Z in autonomia}} con un {{ui:Passo Z (mm)}}: la linea 1 brucia a Z 0, la linea 2 un passo più in alto, e così via, senza pausa. Provarla prima su uno scarto. Provata in laboratorio leggendo il file; non provata su una macchina reale.

## Un accessorio rotativo

Un accessorio rotativo fa girare un pezzo tondo (un bicchiere, una tazza, una penna) sotto il laser. Va inserito dove c'era un motore di un asse, quindi il controllore continua a contare il movimento su quell'asse, e il file deve chiederne di più o di meno. Spuntare {{ui:Accessorio rotativo (rullo o mandrino)}} sotto {{ui:Macchina}}, e le dimensioni del disegno risultano come dimensioni sulla superficie: un nome disegnato alto 60 mm è alto 60 mm attorno al bicchiere, non schiacciato né allungato.

- {{ui:Tipo di accessorio}}: un {{ui:Rullo}} fa girare il pezzo per attrito, quindi il pezzo si muove alla velocità della superficie del rullo e conta il {{ui:Diametro del rullo (mm)}}, qualunque sia il pezzo. Un {{ui:Mandrino}} tiene il pezzo stesso, quindi conta il {{ui:Diametro del pezzo (mm)}}.
- {{ui:Sostituisce l'asse}}: l'asse che l'accessorio ha preso (di solito Y). Solo quell'asse viene scalato.
- {{ui:Millimetri per giro (come li conta il controllore)}}: la corsa che il controllore riceve su quell'asse per un giro completo del rullo (rullo) o del mandrino (mandrino). Per trovarlo, inviare un breve spostamento di prova su quell'asse, annotare quanto si è inviato e l'angolo di cui il pezzo ha ruotato, digitarli entrambi in {{ui:Calcola}} e premere il pulsante: il valore viene compilato (100 mm inviati che fanno ruotare di 90° danno 400 mm per giro).

Il file scrive l'asse di rotazione per la scala, e rallenta o accelera ogni movimento in modo che la velocità in superficie resti quella digitata. L'intestazione del file dice cosa è stato usato. Una griglia di prova passa dallo stesso scrittore, quindi viene scalata anche lei. Il pannello mostra la scala, il giro del pezzo e quanti millimetri e gradi copre il lavoro. Se il lavoro è più lungo del giro, un avviso lo dice (una banda piena è un lavoro voluto, quindi salvare e inviare funzionano comunque). Con un rullo, il diametro del pezzo è facoltativo e serve solo per questo controllo.

Le linee di scansione che corrono lungo l'asse di rotazione farebbero oscillare l'accessorio avanti e indietro alla velocità di scansione: il pannello lo dice per un layer di riempimento o di immagine; ruotare l'angolo di scansione di 90°. La lunghezza del piano sull'asse di rotazione non viene verificata.

Mettere a fuoco su una superficie tonda è compito vostro, come lo è controllare le impostazioni dell'accessorio nel controllore. Provare tutto prima su uno scarto. Non provato: un accessorio rotativo reale e una macchina reale, e le finestre di CadCraft Studio. Non ancora implementato: uscita come angolo su un asse A, coni, e un rotativo con un taglierino al plasma (la spunta non viene offerta lì).

## Anteprima, poi salvataggio

Il pannello mostra cosa fa la testa: linee che bruciano in colore, movimenti rapidi in grigio, e un riquadro verde attorno a tutto ciò che brucia. Sotto ci sono le dimensioni, la lunghezza della bruciatura e una stima del tempo (senza accelerazione; una macchina reale impiega di più). {{ui:Salva G-code…}} scrive G-code laser in modalità GRBL: `$32=1`, `M4` (oppure `M3`) con valori S, movimenti `G0` e `G1`, `M5` alla fine. X0 Y0 è l'angolo in basso a sinistra del lavoro, a meno di scegliere l'origine del disegno: impostare lo zero di lavoro della propria macchina lì. Il G-code segue la modalità laser documentata da GRBL; non è ancora stato provato su un laser reale.

## Inviare dal browser

In Chrome e Edge, {{ui:Connetti…}} chiede di scegliere la porta USB del laser. Non si connette né invia nulla finché non si preme un pulsante. Premere prima {{ui:Inquadra il lavoro}}: la testa traccia il riquadro del lavoro con il laser **spento** (oppure alla bassa potenza impostata per un puntatore) così si vede dove brucerà. Solo allora {{ui:Invia lavoro}} si accende, e si spegne di nuovo se si cambia qualcosa. {{ui:Pausa}} trattiene la testa, {{ui:Ferma}} la trattiene, reimposta il controllore (il laser si spegne) e invia `M5`. Dove manca Web Serial (Firefox, Safari, e CadCraft Studio, la cui vista web non lo ha ancora), salvare il G-code e inviarlo con il programma del proprio laser.

Una taglierina al plasma richiede un file diverso (torcia accesa e spenta, una pausa di perforazione, tre altezze): vedere [Salvare un disegno per una taglierina al plasma](topic:plasma-cutting).

## Non ancora implementato

Formati di altri controllori (Ruida, laser Marlin, file di fornitori), linguette, attacchi su percorsi aperti, offset del kerf (la griglia di prova misura il kerf, non sposta i percorsi), tabelle dei materiali (l'app non ne fornisce; conservare le proprie in Le mie impostazioni), uscita come angolo su un asse A, coni, allineamento con la fotocamera.
