---
title: Risoluzione dei problemi
summary: Problemi che si possono incontrare in PartCraft, dall'app che non si avvia alle funzioni che falliscono, dagli schizzi che non si risolvono ai file che non si aprono e alle giunzioni che si comportano male, con il messaggio che si vede e la correzione.
keywords: problema, errore, aiuto, non funziona, fallisce, che fallisce, crash, vuoto, webgl, webassembly, kernel, non costruito, sovra-definito, profilo aperto, impossibile aprire, non succede nulla, direzione sbagliata, lento
from: 25577c95
---

Quando qualcosa non funziona, leggere prima la **barra di stato** in basso: PartCraft dice lì perché ha rifiutato o cosa si aspetta dopo. Una funzione che fallisce mostra anche il suo messaggio in cima al pannello destro e quando si passa il mouse sulla sua riga nella cronologia.

## L'app non si avvia

### "Questo browser non può mostrare il 3D (WebGL è disattivato o mancante), quindi PartCraft non può funzionare qui."

**Causa:** nel browser la grafica 3D (WebGL) è disattivata, bloccata o non supportata dal driver grafico.

**Correzione:**

:::chromium
Aprire `chrome://settings/system` (oppure `edge://settings/system` in Edge) e attivare "Usa l'accelerazione grafica quando disponibile", poi riavviare il browser. Se è già attiva, controllare `chrome://gpu` per lo stato di WebGL, e aggiornare il driver grafico.
:::

:::firefox
Aprire `about:support` e guardare Graphics, WebGL. Se è bloccato, aggiornare il driver grafico. In `about:config`, `webgl.disabled` deve essere `false`.
:::

:::safari
WebGL è sempre attivo nelle versioni recenti di Safari. Aggiornare macOS (Safari si aggiorna con esso). Se fallisce ancora, provare Chrome o Firefox sullo stesso Mac per escludere l'hardware grafico.
:::

I desktop remoti e alcune macchine virtuali non hanno WebGL. Provare sul computer stesso.

### "Il kernel di solidi non si è caricato: …"

**Causa:** il kernel di geometria (un programma WebAssembly) non è stato scaricato né avviato. Di solito la connessione è caduta mentre l'app si caricava, WebAssembly è disattivato da una politica aziendale o da un'impostazione di sicurezza del browser, oppure il browser è molto vecchio.

**Correzione:** ricaricare la pagina mentre si è online. Se continua a fallire, provare un altro browser recente. In Firefox, `javascript.options.wasm` in `about:config` deve essere `true`. Offline, l'app e il suo kernel si caricano solo se la barra dell'app diceva **Pronto offline** prima di perdere la connessione ({{ui:Salva per l'uso offline}} mentre si è online; vedere [Lavorare offline](common:offline)).

### Il pulsante offline dice "Impossibile salvare" o "Uso offline non disponibile"

**Impossibile salvare**: alcuni file non sono stati scaricati. Cliccare per riprovare mentre si è online; una connessione lenta o a consumo può richiedere un secondo tentativo. **Uso offline non disponibile**: questa finestra del browser non può conservare una copia offline (le finestre private e alcuni computer gestiti lo bloccano). Usare una finestra normale, oppure tenere aperta la scheda.

### PartCraft è offline ma non aggiornato

Cliccare **Pronto offline** mentre si è online e scegliere {{ui:Salva di nuovo (scarica la versione più recente)}}.

### "Sweep: non ancora implementato. Richiede un kernel esatto, …"

Il messaggio completo è "<Nome>: non ancora implementato. Richiede un kernel esatto, che questa versione di PartCraft non ha. Guida › Cosa non è ancora implementato dice cosa fare invece." Lo si vede quando si sceglie Sweep, Loft, Nervatura, una funzione di superficie o Serie su percorso, e per le altre cose che solo un kernel esatto fa. Combina, Sposta corpo, Scala corpo, Dividi e Rimuovi corpo dicono invece "richiede Solidi esatti": attivare il complemento Solidi esatti nel menu del kernel nella barra di stato e vengono costruiti. Nulla non va nel browser o nel pezzo: questa versione di PartCraft costruisce ogni pezzo con il kernel a mesh. Vedere [Cosa non è ancora implementato](topic:not-built-yet) per cosa fare invece, e [Il kernel a mesh](topic:solid-kernels).

### "Caricamento del kernel di solidi…" non scompare mai

Attendere un po' su una connessione lenta: il kernel e la libreria 3D vengono scaricati la prima volta. Poi ricaricare. Se la pagina stessa mostra un errore, vedere sopra.

## Non succede nulla quando premo un tasto

- I tasti non funzionano mentre il cursore è in una casella di un pannello. Cliccare nella vista 3D oppure premere {{key:Esc}} dopo aver digitato (oppure {{key:Tab}} per uscire).
- I tasti freccia e {{key:Plus}}/{{key:Minus}} ruotano e ingrandiscono la vista solo dopo aver cliccato nella vista.
- È aperta una finestra di dialogo: rispondere prima a quella.
- In uno schizzo, {{key:F}} è lo strumento Raccordo, non Adatta. Usare il pulsante {{ui:Adatta}}.

## Un pulsante della barra degli strumenti è in grigio

- I pulsanti delle feature sono in grigio mentre uno schizzo è aperto. Chiudere prima lo schizzo.
- Gli strumenti di schizzo funzionano solo dentro uno schizzo.
- {{ui:Annulla}} e {{ui:Ripristina}} sono in grigio quando non c'è nulla da annullare o ripristinare.
- {{ui:Assieme}} richiede un pezzo con un solido. {{ui:Giunto}} richiede due pezzi nell'assieme. {{ui:Modifica parte}} richiede un pezzo selezionato.
- {{ui:STEP AP242 (solido esatto)}} e {{ui:STEP AP214 (solido esatto)}} sono in grigio in un assieme: esportare ogni pezzo. Un altro programma rifiuta il file esatto: provare {{ui:STEP AP214 (solido esatto)}}, poi {{ui:STEP (a facce, kernel a mesh)}}, e segnalarlo tramite {{ui:Guida}} › {{ui:Segnala un problema}}.
- {{ui:Sweep}}, {{ui:Loft}} e le altre funzioni che richiedono un kernel esatto non sono in grigio: restano cliccabili, i loro suggerimenti terminano con "non ancora implementato (richiede un kernel esatto)", e cliccarne una lo dice nella barra di stato. Vedere [Cosa non è ancora implementato](topic:not-built-yet).
- {{ui:Disegno}} richiede un pezzo con un solido, ed è in grigio mentre uno schizzo è aperto.
- Le voci di {{ui:Esporta}} sono in grigio in un assieme: gli assiemi non si possono ancora esportare. Chiuderlo, oppure modificare un pezzo, per esportare.

## Problemi con gli schizzi

### Lo schizzo non mi lascia aggiungere una relazione

"Nessuna relazione si adatta a questa selezione. Seleziona uno o due elementi (Shift+clic aggiunge)." La relazione richiede una selezione diversa. Vedere [Relazioni e quote dello schizzo](topic:sketch-relations) per ciò che richiede ciascuna.

### "Sovra-definito: … non possono essere tutte soddisfatte. Annulla, oppure elimina una di esse."

**Causa:** la nuova relazione o quota contraddice quelle già presenti. Lo schizzo non si è mosso.

**Correzione:** {{key:Mod+Z}}, oppure eliminare uno degli elementi rossi nell'elenco del pannello destro (scegliere **Elimina** accanto ad esso).

### "Sovra-definito: … è già implicito. Eliminarlo."

**Causa:** la relazione non aggiunge nulla: altre la impongono già (per esempio Parallelo su due lati di un rettangolo, oppure una quota già fissata). In questa versione non ci sono quote guidate.

**Correzione:** eliminarla. La funzione viene comunque costruita, con un avviso.

### "Quegli elementi non possono essere quotati insieme."

Si è cliccato, per esempio, un punto e un cerchio. Quotare invece al punto centrale del cerchio.

### "Un raccordo richiede un angolo dove si incontrano esattamente due linee." / "Quel raggio è troppo grande per queste linee."

Cliccare esattamente sul punto d'angolo di due linee solide. Usare un raggio più piccolo di quello che la linea più corta consente.

### La geometria torna indietro quando la trascino

Il trascinamento romperebbe una relazione o una quota, quindi PartCraft la riporta. Solo la geometria blu (sotto-definita) può muoversi.

### "Questo schizzo non può aprirsi: richiede Estrudi2, che sta fallendo."

Lo schizzo si trova su una faccia di una funzione che non è costruita. Correggere prima quella funzione, oppure riattivarla, oppure andare avanti nella barra di riavvolgimento.

## Problemi con le funzioni

| Messaggio | Causa | Correzione |
|---|---|---|
| "Crea prima uno schizzo: scegli un piano, Schizzo, disegna un profilo chiuso, Esci." | Nessuno schizzo non usato con curve, e nessuno selezionato | Disegnare uno schizzo, oppure selezionare lo schizzo da usare nella cronologia |
| "Lo schizzo non ha un profilo chiuso da estrudere." (oppure "da far ruotare") | Nessun anello chiuso di linee solide | Chiudere i vuoti; riportare le linee di costruzione con {{key:Q}} |
| "Il profilo è aperto: un'estremità in (x, y) non è unita a nulla." | Un vuoto in quel punto | Aprire lo schizzo, trascinare l'estremità sul suo vicino in modo che si aggancia |
| "Il profilo si ramifica in (x, y): più di due estremità si incontrano lì." | Tre o più linee si incontrano in un punto | Eliminare la linea in più, oppure renderla di costruzione |
| "Un anello chiuso richiede almeno tre lati o una curva." | Due linee avanti e indietro | Ridisegnare l'anello |
| "Passante è per i tagli. Usare una profondità per un risalto." | Un risalto impostato su Passante | Impostare Fine su Cieco oppure A metà piano |
| "Non c'è nulla da tagliare da quel lato dello schizzo. Provare l'altra direzione." | Il taglio punta lontano dal materiale | Spuntare Inverti direzione |
| "Non c'è ancora nulla da tagliare." / "Non c'è ancora nulla da forare." | Nessun solido prima di questa funzione | Fare prima un risalto, oppure spostare la funzione più in basso |
| "Disegnare una linea di mezzeria (una linea di costruzione) nello schizzo attorno a cui ruotare." | Rotazione senza un asse | Aggiungere una linea di mezzeria, oppure scegliere una linea in Asse |
| "Il profilo attraversa l'asse. Tenerlo da un solo lato della linea di mezzeria." | Profilo su entrambi i lati dell'asse | Ridisegnare metà profilo |
| "Mettere i punti dello schizzo dove vanno i fori (strumento Punto), poi fare il foro." | Nessun punto libero nello schizzo | Aggiungere punti con {{key:P}} |
| "La svasatura deve essere più larga del foro." | Diametro della svasatura non maggiore di Diametro | Rendere la svasatura più larga |
| "La svasatura deve essere meno profonda del foro." | Svasatura più profonda di un foro cieco | Renderla meno profonda, oppure il foro più profondo |
| "Scegliere le funzioni da copiare." | Una serie o uno specchio con nulla spuntato | Spuntare una funzione in Funzioni da copiare |
| "Estrudi2 non ha alcun solido da copiare." | La funzione copiata è fallita o è disattivata | Correggerla oppure riattivarla |
| "Richiede Schizzo3, che sta fallendo." | Una funzione da cui dipende non è costruita | Correggere la funzione che nomina |
| "La faccia su cui poggia non esiste più (Estrudi1 non è costruita)." | La faccia dello schizzo non esiste più | Correggere quella funzione, oppure eliminare lo schizzo e disegnarlo di nuovo |
| "Non rimane nulla del pezzo dopo questo." | Un taglio ha rimosso tutto il materiale | Controllare la dimensione e la direzione del taglio |
| "Il kernel di solidi non ha potuto costruire questo (…)." oppure "Il kernel di solidi non ha potuto combinare questo con il corpo." | Il kernel ha rifiutato la geometria | Annullare, oppure cambiare un po' le misure; facce che si toccano esattamente possono causarlo |
| "Sweep: non ancora implementato. Richiede un kernel esatto, che questa versione di PartCraft non ha." (anche Loft, Nervatura e le altre) | Una funzione creata in una versione precedente che solo un kernel esatto può costruire. Resta nella cronologia e viene salvata invariata | Sopprimerla o eliminarla; vedere [Cosa non è ancora implementato](topic:not-built-yet) per cosa fare invece |
| "Un raccordo di 5 mm non entra qui (…)." / "Uno smusso di 2 mm …" | La misura è troppo grande per una faccia accanto allo spigolo, oppure l'angolo non può essere fuso | Misura più piccola, oppure meno spigoli per funzione |
| "Raccordo: in questa versione solo spigoli rettilinei tra due facce piane (lo costruisce il kernel a mesh). Arrotondare o smussare gli spigoli curvi nello schizzo." (anche Smusso) | Uno spigolo scelto è tondo, come il bordo di un foro, oppure giace su una faccia curva | {{ui:Scegli spigoli}} e toglierlo; arrotondare o smussare invece quell'angolo nello schizzo |
| "Un raggio che cambia lungo lo spigolo: non ancora implementato (richiede un kernel esatto). Dare un solo raggio." | È spuntato **Raggio variabile** | Toglierlo la spunta e dare un solo raggio |
| "Raccordo con il kernel a mesh: dove si incontrano spigoli arrotondati vengono smussati, non fusi." (⚠, un avviso) | Gli spigoli scelti si incontrano in un angolo; i raccordi si incontrano lì in una piega vivace | Niente da correggere: il pezzo è costruito. Raccordare meno spigoli se la piega conta |
| "Uno spigolo che arrotonda non esiste più: lo spigolo tra Estrudi1 e Taglia2." | Una modifica precedente ha rimosso lo spigolo | {{ui:Scegli spigoli}}, togliere lo spigolo rosso, sceglierne il nuovo |
| "Scegliere gli spigoli nella vista, poi aggiungerli." | Il raccordo o lo smusso non ha spigoli | {{ui:Scegli spigoli}} |
| "Scegliere le facce da rimuovere (aperte), poi svuotare." | Lo svuotamento non ha facce aperte | {{ui:Scegli facce}} |
| "Il guscio non ha potuto essere creato con questo spessore (…)." | La parete è più spessa di una parte sottile del modello o di un raggio di raccordo | Una parete più sottile, oppure raccordi più grandi |
| "Svuota: in questa versione apre solo facce piane (lo costruisce il kernel a mesh)." | Una faccia aperta è curva | {{ui:Scegli facce}} e toglierla; aprire solo facce piane |
| "Sformo: in questa versione solo facce piane (lo costruisce il kernel a mesh)." | Una faccia sformata è un cilindro, un cono o una faccia a forma libera | Toglierla; sformare solo facce piane |
| "Una faccia che apre è sparita (…)." | Una modifica precedente ha rimosso la faccia | {{ui:Scegli facce}} di nuovo |
| "Raccordo1 modifica gli spigoli o le pareti del corpo; non può essere copiato. …" | Una serie o uno specchio copia un raccordo, uno smusso o un guscio | Deselezionarlo; prima fare la serie dei tagli, poi il raccordo |
| "Si appoggia su una faccia che solo un kernel esatto può trovare: non ancora implementato in questa versione." | Uno schizzo su una faccia che il kernel a mesh non trova, come una creata in una versione precedente | Schizzare su un piano base o su una faccia piana di un'estrusione, e posizionarlo con le quote |
| "Usa una faccia o uno spigolo del solido, che solo un kernel esatto può trovare: non ancora implementato in questa versione." | Un piano di riferimento, un asse o un punto su una faccia o uno spigolo del solido | Crearlo da piani base, punti di schizzo o coordinate |
| "Una rastremazione: non ancora implementata (richiede un kernel esatto)." | Una rastremazione che solo un kernel esatto costruisce | Lasciare Rastremazione a 0 |
| "La faccia fino a cui va è dietro lo schizzo o attraversa il profilo. Provare Inverti direzione." / "La faccia fino a cui va è parallela alla direzione di estrusione, quindi l'estrusione non la incontra mai." / "La faccia successiva che incontra è curva; 'fino al successivo' si ferma solo alle facce piane. …" | Una fine "Fino a" la cui faccia è dietro lo schizzo, parallela all'estrusione, oppure (Fino al successivo) tonda | Attivare Inverti direzione, scegliere una faccia che attraversa il percorso dell'estrusione, oppure usare una profondità |

## Problemi con la selezione

- "Quella faccia è curva. Scegliere una faccia piana o un piano su cui schizzare." Gli schizzi richiedono una faccia piana. Schizzare su un piano base e posizionare lo schizzo con le quote.
- Una faccia dice "Fissa dove è stata scelta": non è stata creata da uno spigolo di schizzo (per esempio una faccia di una copia di serie), quindi uno schizzo su di essa resta fermo quando il pezzo cambia.
- Gli spigoli sono difficili da colpire: ingrandire. Uno spigolo ha la precedenza sulla faccia accanto quando il puntatore è esattamente su di esso.

## Problemi con i file

| Messaggio | Correzione |
|---|---|
| 'PartCraft apre i propri file .partcraft.json, le esportazioni della macro CadCraft per SolidWorks (.cadcraft-sw.json) e i file STEP. "bracket.igs" non è nessuno di questi.' | Vengono riconosciuti solo quei file (e le mesh STL, OBJ e 3MF e i file `.3dm`) |
| '"part.stp" non è un file STEP (non inizia con ISO-10303-21).' | Il file non è testo STEP |
| "Quel file STEP è troppo grande (oltre 60 MB) per essere importato qui." | Semplificarlo alla fonte |
| "Quel file è troppo grande per essere un pezzo PartCraft." sul proprio pezzo salvato | Un solido STEP grande importato in una versione precedente ha portato il file del pezzo oltre 50 MB. Usare una copia precedente senza di esso |
| "Quel file è troppo grande per essere un pezzo PartCraft." | Il file supera 50 MB; non è un file PartCraft |
| "Questo non è un file PartCraft (non è JSON)." / "Questo non è un file PartCraft." | Il file è danneggiato oppure appartiene a un altro programma |
| "Questo file è stato salvato da un PartCraft più recente (versione del file …); questo legge la versione …" | Aprirlo nel PartCraft più recente |
| "Extrude2: la profondità non è valida." (o un altro valore) | Il file è stato modificato a mano o danneggiato. Usare una copia precedente |
| Inserire in un assieme dice "Part1.partcraft.json non ha un solido da inserire." | Il file del pezzo non ha un solido. Aprirlo, costruire un solido, salvare e inserire di nuovo |

**Il mio file salvato non è dove mi aspettavo.** Il salvataggio è un download: guardare nella cartella dei download del browser, oppure aprire l'elenco dei download dalla barra del browser. Vedere [Dove vanno i propri file](common:your-files).

**Ho aperto un pezzo ma sullo schermo c'è ancora l'assieme.** Il pezzo si è caricato dietro l'assieme. Scegliere {{ui:Chiudi}} per chiudere l'assieme e vedere il pezzo. Chiudere gli assiemi prima di aprire i file dei pezzi.

## Problemi con il disegno

| Messaggio | Correzione |
|---|---|
| "Costruire prima un solido, poi fare il suo disegno." | Costruire prima il pezzo |
| "Non c'è spazio sul foglio per: dettaglio. Rendere il dettaglio più piccolo o togliere una vista." | **Raggio del dettaglio** o **Scala del dettaglio** più piccoli, oppure rimuovere la sezione |
| "Una vista non può essere presa da Isometrica." (oppure da un dettaglio o da uno sviluppo piano) | Cliccare su una vista anteriore, superiore, destra, standard, in sezione o ausiliaria |
| "Le due parti di una sezione allineata devono piegarsi di meno di 90 gradi." | Cliccare i tre punti in modo che la linea si pieghi dolcemente |
| "Nessuno spigolo lì. Cliccare su una linea disegnata di una vista." | Per una vista ausiliaria, cliccare esattamente su uno spigolo |
| "Non è stato possibile ricavare queste dal pezzo: …" | Il taglio o la finestra non incontrano più il pezzo; spostarli o eliminarli |
| "Non è stato possibile creare la vista dello sviluppo piano." | Richiede un pezzo di lamiera che si costruisce; vedere [Lamiera](topic:sheet-metal) |
| "Cliccare su una delle viste." | Il clic è stato sulla carta vuota |
| "La posizione richiede almeno un riferimento di riferimento." e altri messaggi del riquadro | Impostare i riferimenti che il pannello chiede, oppure scegliere un'altra caratteristica |
| "Non è stato possibile creare le viste del disegno: …" | Annullare l'ultima modifica. Se continua, salvare, ricaricare e riaprire il pezzo |

## Problemi con gli assiemi

| Messaggio | Correzione |
|---|---|
| "Costruire prima un solido, poi inserirlo in un assieme." | Il pezzo non ha ancora un solido |
| "Inserire prima un secondo pezzo (Aggiungi copia, Inserisci, oppure Modifica › Duplica)." | Un giunto richiede due pezzi |
| "Scegliere una faccia di un altro pezzo." | Le due facce di un giunto devono stare su pezzi diversi |
| "Quella faccia è curva. Scegliere una faccia piana …" | I giunti partono da facce piane. Poi usare **Centra su** per un foro o un asse di rotazione |
| "Staffa2 non è unita al pezzo fissato a terra, quindi resta dove è stata messa." | Aggiungere un giunto da esso a un pezzo posizionato |
| "Rotativo3 chiude un anello che non può chiudersi: è fuori di 2.000 mm. Controllare le facce, gli offset e i limiti dei giunti dell'anello." | I pezzi non possono incontrarsi tutti: controllare le lunghezze, le facce che usa ogni giunto, gli offset (i pezzi impilati faccia a faccia devono concordare in profondità) e i limiti; oppure togliere un giunto dell'anello |
| "La faccia che usa questo giunto è sparita da Staffa." / "L'asse che usa questo giunto è sparito da Staffa." | Il pezzo è stato modificato. Rimuovere il giunto e rifarlo |
| "L'asse corre lungo la faccia, quindi non può impostare il centro del giunto." | Scegliere un asse che attraversa la faccia, oppure "L'origine propria della faccia" |
| "Un assieme mantiene almeno un pezzo. Chiuderlo invece." | Usare {{ui:Chiudi}} |

**I pezzi sono uniti ma nel punto sbagliato.** Impostare **Centra su** per entrambi i lati del giunto sui fori o gli assi di rotazione che dovrebbero allinearsi, poi regolare **Angolo (°)** e **Offset (mm)**.

## È lento

- Impostare **Curve** su Normale o Grossolana mentre si modella; passare a Fine prima di esportare.
- Numeri di serie grandi (centinaia di copie) richiedono tempo per essere ricostruiti a ogni modifica. Sopprimere la serie mentre si lavora su altre funzioni.
- Il controllo delle interferenze e del movimento confronta ogni coppia di pezzi; gli assiemi grandi richiedono più tempo.
- Chiudere le altre schede pesanti. PartCraft usa il processore e la grafica del proprio computer.

## Ancora bloccati

Salvare prima il file ({{key:Mod+S}}), poi ricaricare la pagina e riaprirlo. Se una funzione continua a fallire, selezionarla, leggere il suo messaggio, e provare {{key:Mod+Z}} per tornare all'ultimo stato buono.
