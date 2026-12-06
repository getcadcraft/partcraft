---
title: Verificare un assieme per interferenze e movimento
summary: Trovare i pezzi che si sovrappongono con Interferenza, trascinare i valori di un giunto per osservare il movimento, e scorrere un giunto su tutto il suo intervallo per trovare dove i pezzi collidono.
keywords: interferenza, rilevamento interferenze, interferenza, collisione, sovrapposizione, accoppiamento filettato, profondità filetto non corrispondente, facce a contatto, nascondi, filtro, movimento, studio di movimento, scansione, intervallo di movimento, verifica, assieme lento, prestazioni, assieme grande, triangoli, tempo di costruzione, diagnosi
from: 9c39b098
---

Due verifiche si eseguono sui pezzi così come sono posizionati: **Interferenza** cerca materiale che si sovrappone in questo momento, e la verifica del movimento sposta un giunto attraverso il suo intervallo e cerca sovrapposizioni lungo il percorso.

## Verificare le interferenze

1. Aprire o costruire un assieme (vedere [Costruire un assieme](topic:build-assembly)).
2. Scegliere {{ui:Interferenza}}.

La barra di stato riporta il risultato:

- "Nessuna interferenza tra 3 pezzi (… ms)." Nulla si sovrappone.
- "Interferenza: Flangia1 e Flangia2: Sovrapposizione, 2.5 mm³." Ogni coppia, che tipo di risultato è e il volume che condividono.

La casella **Assieme** a sinistra mostra **Interferenza**: "Nessuna", "2 risultati" (quelli visualizzati), oppure "Non verificato". Con nulla selezionato, il pannello destro elenca ogni risultato sotto **Interferenza**.

Il risultato viene cancellato ogni volta che l'assieme cambia. Eseguire di nuovo {{ui:Interferenza}} dopo aver spostato un giunto. Ogni coppia di pezzi viene confrontata con ogni altra, quindi gli assiemi grandi richiedono più tempo.

### Tipi di risultato

| Tipo | Significa |
|---|---|
| **Sovrapposizione** | I pezzi condividono volume: un'interferenza reale. |
| **Profondità filetto non corrispondente** | Il volume condiviso è dentro il filetto di un pezzo ma oltre quello dell'altro: un bullone filettato più in profondità del suo foro, oppure un gambo liscio in un foro filettato. |
| **Accoppiamento filetto (filetti convenzionali)** | Il volume condiviso è dentro i filetti di entrambi i pezzi: un bullone in un foro filettato. I filetti convenzionali vengono disegnati alla dimensione piena del filetto, quindi si sovrappongono sempre un po'. |
| **Facce a contatto** | Nessun volume condiviso, ma facce a contatto (entro 0,001 mm). |

I filetti modellati (vedere [Filetti su alberi e fori, disegnati o modellati](topic:threads)) sono geometria reale: ciò che condividono è una **Sovrapposizione**.

### Nascondere ciò che non serve vedere

Sotto **Interferenza**, **Mostra** ha una casella per ciascun tipo: deselezionare **Accoppiamento filetto** e **Facce a contatto** per vedere solo le interferenze che contano. **Nascondi questa coppia** accanto a un risultato nasconde quella coppia di pezzi qualunque sia il tipo. I risultati nascosti vengono contati ("2 risultati nascosti da questi filtri"), e **Mostra di nuovo le coppie nascoste** le riporta. La barra di stato conta anche i risultati nascosti.

I filtri sono salvati con l'assieme, e ogni modifica è un passo di {{key:Mod+Z}}. Anche **Scansiona un giunto per interferenze** (sotto) li usa. Un assieme con filtri viene salvato come versione 4, che le versioni precedenti di PartCraft rifiutano di aprire invece di perdere i filtri.

## Osservare il movimento

1. Selezionare un giunto che si muove (qualunque tranne rigido) nell'elenco a sinistra.
2. Trascinare il cursore sotto uno dei suoi valori, come **Angolo (°)** o **Offset (mm)**. Il pezzo si muove mentre si trascina.
3. Rilasciare. La nuova posizione viene mantenuta e può essere annullata con {{key:Mod+Z}}.

Si può anche digitare un angolo o un offset nella casella e premere {{key:Enter}}.

Un giunto su un anello chiuso (un cinematismo) muove l'intero anello: il valore trascinato viene mantenuto e gli altri giunti dell'anello seguono (vedere [Anelli chiusi](topic:build-assembly#closed-loops-linkages)).

## Scansionare un giunto per interferenze

1. Selezionare un giunto che si muove.
2. Per un giunto con più valori (cilindrico, piano, sfera, perno in asola), scegliere quale scansionare in **Verifica movimenti**.
3. Scegliere {{ui:Verifica il movimento per le interferenze}}.

PartCraft sposta quel valore attraverso 25 posizioni in 24 passi uguali, gli altri restando come sono: un angolo da −180° a 180° (un'inclinazione da −90° a 90°), una lunghezza da meno a più la dimensione del pezzo più grande. Riporta:

- "Nessuna interferenza in alcun punto per Angolo (°) da -180 a 180 (25 posizioni verificate)."
- "6 di 25 posizioni interferiscono, la prima a Angolo (°) 45 (12.4 mm³)." La prima posizione che interferisce e la sovrapposizione in quel punto.

Un valore guidato da un accoppiamento non può essere scansionato: scansionare il valore che lo guida. Il pulsante è disattivato per i giunti rigidi, che non si muovono. La scansione controlla solo le posizioni, non il percorso tra di esse: un pezzo sottile potrebbe passare attraverso un altro tra due passi.

:::note
Questa scansione non si ferma al contatto (uno studio di movimento può farlo, più sotto), e la gravità non è implementata. Senza limiti la scansione copre l'intero intervallo; assegnare al valore i **Limiti** (vedere [Elenco pezzi, viste esplose e pezzi mobili](topic:assembly-bom-explode)) e la scansione copre solo quelli, quindi una cerniera che si apre di 90° viene verificata su 90°.
:::

## Uno studio di movimento

**Assieme › Movimento** guida il valore di un giunto da un inizio a una fine in un tempo che si indica (velocità costante, addolcita, sinusoidale, oppure andata e ritorno), posiziona l'assieme a ogni passo con i suoi giunti e anelli chiusi, e riporta quali pezzi interferiscono e quanto si avvicinano. **Aggiungi un punto** segue il centro di un pezzo o un punto cliccato su di esso, e la scheda traccia la sua posizione, velocità e accelerazione, il valore del giunto e la distanza libera nel tempo; **Salva CSV** e **Salva grafico** li scrivono su file. Velocità e accelerazione si calcolano dalle posizioni registrate, quindi un picco brusco tra due passi risulta basso: usare più passi.

Dopo {{ui:Esegui}}, la barra **Scorri l'esecuzione** porta l'assieme a qualunque passo (vengono mostrati accanto il tempo, il valore e se i pezzi interferiscono in quel punto); il giunto mantiene il proprio valore, e **Torna al modello** rimette a posto l'assieme. Le impostazioni dello studio sono salvate nel file dell'assieme; i suoi risultati vengono rifatti da {{ui:Esegui}}.

### Fermarsi quando i pezzi si toccano

Spuntare **Fermati quando i pezzi si toccano** e scegliere {{ui:Esegui}}. Lo studio osserva i pezzi a ogni passo. Quando due pezzi che erano separati si toccano, o due che erano solo appoggiati l'uno sull'altro vanno l'uno nell'altro, restringe quel passo e **si ferma lì**: la scheda dice a quale valore e tempo e quali due pezzi, e la vista resta su quella posizione.

- I pezzi che si toccano già all'inizio (facce insieme nei loro giunti) non lo fermano.
- **Sovrapposizione consentita che può crescere (mm³)** è quanto due pezzi che già si toccano possono entrare l'uno nell'altro prima che conti (0,01 per cominciare).
- **Non fermare per questa coppia, ed eseguire di nuovo** ignora quella coppia. Le coppie nascoste dai filtri di interferenza e gli accoppiamenti filettati non lo fermano mai. L'interruttore e le coppie ignorate sono salvati con lo studio.
- Il contatto viene cercato **ai passi**: un pezzo sottile passato interamente tra due passi viene perso, quindi usare più passi per i pezzi sottili.
- Lo studio si ferma; non spinge, non fa rimbalzare né scivolare i pezzi, e non calcola forze.
- La verifica usa i pezzi sfaccettati del kernel a mesh. Due facce tonde della stessa dimensione che ruotano l'una nell'altra possono sovrapporsi di poco: consentire più sovrapposizione o ignorare quella coppia.

## Uno studio di contatto

**Assieme › Contatto** mostra come un assieme trasmette i carichi dove i pezzi si premono l'uno sull'altro. Ogni pezzo porta i propri vincoli, carichi e materiale dal proprio studio **Simulazione** (una faccia fissa su un pezzo, una forza su un altro); qui si scelgono le coppie. **Aggiungi una coppia**, poi **Scegli lato A** e cliccare le facce di un pezzo, **Scegli lato B** e cliccare le facce di un pezzo diverso (un clic su una faccia già scelta la toglie; {{key:Esc}} o {{ui:Fine}} termina la scelta). Una coppia è **Senza attrito** (i pezzi si premono ma scorrono) oppure **Incollata** (restano uniti); il fattore di rigidezza stabilisce quanto il contatto resiste a sprofondare (20 è un buon punto di partenza, 1000 per una pila di acciaio rigido).

**Risolvi** esegue il carico a passi e mostra la forza di contatto, il massimo affondamento, lo spostamento più grande e la tensione più grande. Un pezzo senza coppia viene escluso e la scheda lo dice. Il contatto senza attrito non trattiene un pezzo lateralmente: dare a ogni pezzo un vincolo nel proprio studio Simulazione, oppure incollarlo, altrimenti i passi potrebbero non stabilizzarsi. Coppie e impostazioni sono salvate nel file dell'assieme.

**Esporta file di input CalculiX** scrive lo stesso modello come file di input CalculiX (.inp). CalculiX è un programma separato che si installa ed esegue da soli; **Leggi i risultati CalculiX (.frd)** legge poi gli spostamenti sulla mesh di questo assieme e rifiuta un file preparato per un'altra mesh. Il risolutore qui è capace di plasticità, ma non di dinamica esplicita, e nulla di questo è un'analisi certificata: far verificare da un ingegnere tutto ciò che conta.

Le note appuntate a un pezzo (Note sul pezzo) restano con il pezzo; le note sui pezzi posizionati in un assieme non sono ancora mostrate nell'assieme.

## Cosa lo rende lento?

Quando un assieme è diventato lento da aprire o da ruotare, scegliere {{ui:Cosa lo rende lento?}} nel gruppo Assieme. Si apre una scheda sopra la vista con una riga per ogni pezzo, dal più pesante. Nulla nell'assieme cambia: non si aggiunge alcun passo di annullamento e il file non viene segnato come modificato.

La riga in alto dice che i valori sono stati misurati su questo computer in questa sessione: i tempi cambiano da un'esecuzione all'altra, quindi confrontarli solo con altre esecuzioni sullo stesso computer. Sotto ci sono i totali: pezzi, copie, triangoli in tutto, il tempo per costruire i pezzi e il tempo impiegato dai giunti per posizionarsi.

| Colonna | Significato |
|---|---|
| Pezzo | Il nome del pezzo. Cliccarlo per selezionare una copia del pezzo nella vista e nell'albero. |
| Funzioni | Quante funzioni contiene la cronologia del pezzo. |
| Tempo di costruzione (ms) | Quanto ha richiesto l'ultima costruzione del pezzo. Con il kernel Solidi esatti il tempo include l'attesa del suo worker, perché viene misurato intorno alla richiesta. |
| Triangoli per copia | I triangoli di una copia. Un trattino significa che il numero non è stato possibile leggerlo: non viene mai mostrato come 0. |
| Copie | Quante copie del pezzo contiene l'assieme. I pezzi di un sottoassieme sono righe a sé, e i suoi membri contano come copie. |
| Triangoli in tutto | Triangoli per copia moltiplicati per le copie. |
| Quota | Il maggiore tra la quota del pezzo nel tempo di costruzione e la sua quota nei triangoli. |

Le tre righe con la quota più grande portano un segno di avviso, con la parola "più pesante" nel suggerimento e per i lettori di schermo. Con meno pezzi, meno righe vengono contrassegnate. Con più di 300 pezzi la scheda elenca le prime 300 righe e dice quante ne sono escluse; {{ui:Salva CSV}} le ha tutte.

### Cosa provare

Sotto la tabella, una frase per ogni regola che si applica, con il nome del pezzo. Se nessuna si applica, dice "Nulla spicca."

- **Molti triangoli in molte copie:** un pezzo contiene più del 30 % di tutti i triangoli e ha più di 10 copie.
- **Costruzione lenta:** un pezzo richiede più del 40 % del tempo di costruzione e più di 200 ms.
- **Dettaglio nelle copie:** un pezzo con più di 10 copie ha raccordi, smussi, filetti o serie (lineari, circolari o lungo un percorso) nella sua cronologia.
- **Copie sciolte:** più di 20 copie dello stesso pezzo, nessuna delle quali è tenuta da una serie di componenti.
- **Giunti con problemi:** alcuni giunti hanno problemi (quelli segnati come liberi non contano).
- **La visualizzazione leggera è disattivata:** l'assieme contiene più di 200.000 triangoli in tutto. {{ui:Viste}} › {{ui:Visualizzazione leggera}} disegna scatole mentre si ruota la vista: vedere [Assiemi grandi](topic:build-assembly).

### I pulsanti

- {{ui:Misura di nuovo}} cancella i pezzi costruiti e ricostruisce ognuno di essi una volta, per prendere tempi nuovi. La riga di stato dice che sta ricostruendo; i nuovi tempi vengono riempiti al termine.
- {{ui:Copia}} copia la tabella come testo; {{ui:Salva CSV}} salva le stesse righe come file CSV con una riga di intestazione e una riga di totali.
- {{ui:Chiudi}} chiude la scheda.

### Non implementato

Il rapporto dice cosa provare; non cambia nulla al posto dell'utente. Non mostra il tempo di ciascuna funzione all'interno di un pezzo, né cifre di memoria, né un confronto tra due esecuzioni, e un sottoassieme non viene aperto di un livello: i suoi pezzi sono elencati come tutti gli altri.
