---
title: Costruire un assieme con giunti
summary: Avviare un assieme da un pezzo, inserire copie e altri file di pezzi, unirli con giunti rigidi, rotoidali, a scorrimento, cilindrici, piani, a sfera e perno in asola su facce piane, centrare i giunti su assi, modificare un pezzo sul posto e salvare l'assieme.
keywords: serie di componenti, serie lineare, serie circolare, componenti in serie, array di collegamento, ripeti un pezzo, assieme, stato assieme, stati, stato con nome, istantanea, stato di visualizzazione, accoppiamento, accoppiamenti, giunto, anello, anello chiuso, cinematismo, quadrilatero articolato, meccanismo, rigido, rotoidale, scorrimento, cilindrico, piano, sfera, giunto sferico, perno in asola, inserisci componente, fissato a terra, bloccato, concentrico, coincidente, modifica pezzo, nel contesto, partcraft-asm
from: 99581878
---

Un assieme riunisce i pezzi. In PartCraft, i **giunti** posizionano i pezzi: ogni giunto si appoggia su una faccia piana di ciascuno di due pezzi e li mette faccia a faccia. Un giunto rotoidale fa ruotare un pezzo, uno a scorrimento lo fa scorrere, un giunto rigido lo blocca.

## Avviare un assieme

1. Costruire un pezzo con un solido (un pezzo vuoto non può entrare in un assieme: "Costruire prima un solido, poi inserirlo in un assieme.").
2. Scegliere {{ui:Assieme}} nella barra degli strumenti.

La barra di stato indica "Assieme avviato con Part1 come pezzo fissato a terra. Inserire altri pezzi ({{ui:Aggiungi copia}}, {{ui:Inserisci}} oppure Modifica › {{ui:Duplica}}), poi unirli con {{ui:Giunto}}." Il pannello a sinistra ora elenca **Pezzi** e **Giunti**, e la barra degli strumenti mostra gli strumenti dell'assieme. Gli strumenti di schizzo e di funzione si nascondono.

Il primo pezzo è **fissato a terra**: non si muove mai, e tutto il resto viene posizionato rispetto ad esso.

## Inserire pezzi

- {{ui:Aggiungi copia}} inserisce un'altra copia del pezzo selezionato (oppure dell'ultimo). Le copie condividono un solo pezzo: modificarne una e tutte cambiano.
- {{ui:Duplica}} ({{key:Mod+D}}) nel gruppo Modifica fa lo stesso per il pezzo selezionato. {{key:Mod+C}} e {{key:Mod+V}} copiano un pezzo e lo incollano accanto agli altri, in questo assieme o in un altro; {{key:Mod+Shift+V}} lo incolla nello stesso punto. Vedere [Copia, incolla e duplica](topic:copy-paste).
- {{ui:Inserisci}} inserisce un pezzo da un file `.partcraft.json` del proprio computer. Il pezzo viene copiato nell'assieme.

I nuovi pezzi compaiono 20 mm a destra di tutto ciò che c'è già, e restano lì finché un giunto non li posiziona. Un pezzo senza giunti può anche essere spostato a mano: valori digitati o frecce da trascinare (vedere [Elenco pezzi, viste esplose e pezzi mobili](topic:assembly-bom-explode)).

## Unire due pezzi

1. Scegliere {{ui:Giunto}} oppure premere {{key:J}}. Il pannello destro dice **Nuovo giunto**.
2. Cliccare una faccia piana del primo pezzo. Si illumina.
3. Cliccare una faccia piana del secondo pezzo.

Il secondo pezzo salta in modo che la sua faccia appoggi contro la faccia del primo, rivolta verso di essa. Il giunto compare sotto **Giunti**, per esempio "Rotoidale1", e il pannello destro mostra le sue impostazioni.

- Se entrambe le facce sono state create da rivoluzioni, il giunto parte come **rotoidale**; altrimenti come **rigido**. Cambiarlo dopo.
- Le facce curve non si possono scegliere: "Quella faccia è curva. Scegliere una faccia piana (per ruotare attorno a un foro o all'asse di una rivoluzione, sceglierlo poi nel giunto)."
- {{key:Esc}} annulla un giunto già iniziato (oppure cliccare un pezzo nell'elenco a sinistra).

### Impostazioni del giunto

| Impostazione | Cosa fa |
|---|---|
| **Tipo** | Uno dei giunti nella tabella qui sotto |
| **Angolo (°)** | Fa ruotare il secondo pezzo attorno all'asse del giunto (perpendicolare alle facce) |
| **Offset (mm)** | Sposta il secondo pezzo lungo l'asse, allontanandolo dalla faccia (valori negativi lo spingono dentro) |
| **Lungo X**, **Lungo Y**, **Inclina attorno a X**, **Inclina attorno a Y**, **Lungo l'asola**, **Direzione asola** | Gli altri valori, mostrati per i giunti che li usano |
| **Centra su** (per ciascun lato) | Dove l'asse del giunto attraversa la faccia: "L'origine della faccia stessa", l'asse di una rivoluzione ("Asse di Rivoluzione1") o l'asse di un foro ("Foro1, foro 2") |

Ogni valore che un giunto lascia muovere ha un cursore di trascinamento sotto la sua casella; gli altri si impostano una volta sola.

| Giunto | Cosa si muove | Si imposta una volta |
|---|---|---|
| **Rigido** | nulla | Angolo, Offset |
| **Rotoidale** | Angolo (una cerniera) | Offset |
| **A scorrimento** | Offset (un cassetto) | Angolo |
| **Cilindrico** | Angolo e Offset (un albero in un cuscinetto a strisciamento) | |
| **Piano** | Lungo X, Lungo Y sulla faccia, e Angolo (un pezzo che scorre su un tavolo) | |
| **Sfera** | Angolo (rotazione) e Inclina attorno a X e Y, attorno al centro del giunto (un giunto a sfera) | |
| **Perno in asola** | Lungo l'asola e Angolo (un perno in un'asola rettilinea) | Direzione asola: l'angolo dell'asola rispetto a X della faccia |

Gli assi X e Y di una faccia sono quelli della faccia del primo pezzo; il centro del giunto è impostato da **Centra su**.

"L'origine della faccia stessa" è l'origine del pezzo proiettata sulla faccia, che spesso non è dove si vogliono allineare i pezzi. Per pezzi tondi e perni, impostare **Centra su** sull'asse della rivoluzione o del foro da entrambi i lati: gli assi si allineano, come un accoppiamento concentrico.

### Esempio: due flange unite faccia a faccia con bulloni

1. Aprire il pezzo della flangia (una rivoluzione con una serie circolare di fori) e scegliere {{ui:Assieme}}.
2. Scegliere {{ui:Aggiungi copia}}.
3. Premere {{key:J}}, cliccare la faccia piana del disco della prima flangia (la faccia da cui partono i fori dei bulloni), poi la stessa faccia sulla seconda flangia. Le facce sono state create dalla rivoluzione, quindi il giunto è rotoidale.
4. Impostare **Centra su** su "Asse di Rivoluzione1" per entrambi i lati. Le flange ora condividono un asse.
5. Digitare `22.5` in **Angolo (°)** per allineare i fori dei bulloni, oppure trascinare il cursore.

## Viti e pezzi che si agganciano

{{ui:Fissa}} posiziona la vite, le rondelle e il dado per un foro, e un pezzo può ricordare come si accoppia in modo da agganciarsi lì quando lo si rilascia: vedere [Fissare un foro, e pezzi che si agganciano](topic:fasten-and-snap).

## Sottoassiemi: un assieme dentro un assieme

In un assieme, scegliere {{ui:Sottoassieme}} (oppure {{ui:Inserisci}}) e selezionare un file `.partcraft-asm.json`. PartCraft dice cosa contiene il file e chiede come importarlo:

- {{ui:Inserisci una copia}}: i pezzi e i giunti diventano parte di questo assieme.
- {{ui:Inserisci collegato}}: anche una copia, quindi questo assieme si apre ancora da solo, ma ricorda il file. Dopo aver modificato quel file, selezionare il sottoassieme, scegliere {{ui:Aggiorna dal file}} e selezionare di nuovo il file. **Nulla si aggiorna da solo:** una pagina web non può osservare un file sul disco.

L'elenco mostra un sottoassieme come una riga, con i suoi pezzi sotto, e i sottoassiemi che contiene (fino a 12 livelli) sotto di essi. I pezzi uguali in più punti sono un solo pezzo nell'elenco dei pezzi.

- **Posizionamento.** Un giunto verso uno qualsiasi dei suoi pezzi posiziona tutto il sottoassieme. Finché nulla lo unisce, selezionarlo e usare **Sposta a mano**: tutti i suoi pezzi si muovono insieme. Un pezzo che nessun giunto teneva nel suo file resta accanto agli altri.
- **I suoi giunti** si muovono ancora, ciascuna occorrenza per conto proprio: un riduttore gira dentro una macchina. I loro valori si possono cambiare qui; per cambiare tipo o facce di un giunto, o per rimuoverlo, bisogna sciogliere il sottoassieme o modificare il suo file.
- **Aggiornare un sottoassieme collegato** rimette il contenuto del file: i valori dei giunti e le modifiche ai pezzi fatte qui vengono sostituiti (PartCraft chiede prima se un pezzo è stato modificato qui; un annullamento le riporta). I giunti che si sono fatti verso i suoi pezzi restano. Se il file non ha più un pezzo, i giunti verso di esso vengono rimossi e segnalati. Ogni occorrenza della stessa versione del file si aggiorna insieme. Un sottoassieme dentro un altro cambia con quello che lo contiene.
- Il pannello ha anche {{ui:Inserisci una copia}} (un'altra occorrenza), {{ui:Salva come file autonomo}}, {{ui:Scollega}}, {{ui:Sciogli}} (i pezzi e i giunti restano come normali) e {{ui:Rimuovi}}.

Un assieme con sottoassiemi o accoppiamenti viene salvato come versione 7, che le versioni precedenti di PartCraft rifiutano di aprire invece di perdere i dati. I file senza nessuno dei due vengono salvati come prima.

## Accoppiamenti: ingranaggi, cremagliera e pignone, viti e camme

Un **accoppiamento** fa sì che un valore di un giunto ne guidi un altro. Selezionare un giunto che si muove e scegliere {{ui:Accoppia a un altro giunto…}}, oppure scegliere {{ui:Accoppia}} nella barra degli strumenti.

| Tipo | Cosa fa | Si digita |
|---|---|---|
| **Ingranaggio** | Una rotazione guida una rotazione: il guidato gira di denti del guida ÷ denti del guidato, in senso contrario | i due numeri di denti |
| **Cremagliera e pignone** | Una rotazione guida uno scorrimento: un giro sposta π × il diametro primitivo. Entrambi i lati possono essere quello che si muove | il diametro primitivo del pignone |
| **Vite** | Una rotazione guida uno scorrimento: un giro sposta il passo. Entrambi possono stare su un solo giunto cilindrico | il passo |
| **Camma** | L'angolo della camma guida un seguace (uno scorrimento o una rotazione) tramite una tabella, che si ripete a ogni giro | righe di "valore angolo", rettilinee o addolcite tra di esse |

- Impostare o trascinare uno qualsiasi dei valori di un ingranaggio, di una cremagliera o di una vite muove l'altro. Il seguace di una camma non può far girare la camma, quindi la sua casella è disattivata.
- Aggiungere un ingranaggio, una cremagliera o una vite mantiene entrambi i giunti dove sono (**Valore guidato quando il guida è 0** mostra lo scostamento). Ogni giunto ruota attorno alla direzione della propria faccia, quindi spuntare **Inverti la direzione** se il pezzo guidato va nel verso sbagliato.
- Gli accoppiamenti si concatenano (un ingranaggio che guida una vite). Un valore può essere guidato da un solo accoppiamento, e gli accoppiamenti non possono guidarsi in cerchio.
- Se un valore guidato dovesse superare i limiti del suo giunto, il giunto viene tenuto al limite e il pannello lo dice.
- {{ui:Verifica il movimento per le interferenze}} e {{ui:Movimento}} guidano il **guida**; i valori accoppiati seguono.

Un accoppiamento è un'aritmetica sui valori dei giunti. PartCraft non verifica che le forme dei pezzi corrispondano ai numeri, e non calcola il contatto tra denti, il gioco o le forze.

## Anelli chiusi: cinematismi

I pezzi uniti in un anello (un quadrilatero articolato, una manovella e un cursore, un telaio controventato da entrambi i lati) formano un **anello**. PartCraft risolve ogni anello in modo che si chiuda: i giunti sull'anello assumono i valori che lo chiudono, muovendosi il meno possibile rispetto a dove erano.

- **Impostare o trascinare** un valore di un giunto su un anello, e il resto dell'anello segue. Per un quadrilatero articolato, trascinare l'**Angolo** della manovella e la biella e il bilanciere si muovono con essa. Il valore impostato viene mantenuto; gli altri vengono calcolati da esso.
- Nell'elenco, un giunto su un anello che può ancora muoversi è **blu**: si potrebbe ancora impostare un altro valore. Un anello che non può muoversi (un telaio controventato) resta nero. Un anello che non può chiudersi è **rosso**.
- La casella **Pezzo** mostra **Anelli**: quanti sono chiusi e quanti valori possono ancora muoversi, per esempio "1 chiuso; 1 valore può ancora muoversi".
- {{ui:Verifica il movimento per le interferenze}} esegue la scansione di un giunto su un anello con l'anello che lo segue, passo dopo passo (vedere [Verificare un assieme per interferenze e movimento](topic:check-assembly)).

Un cinematismo piano fatto di barre piatte impilate deve concordare in profondità: due pezzi uniti faccia a faccia su entrambi i lati di un anello richiedono la stessa altezza di pila in entrambi i sensi. Usare l'**Offset** di un giunto per sollevare un pezzo dove la pila non torna, altrimenti l'anello non si chiude.

## Lavorare con i pezzi

Cliccare un pezzo nella vista o nell'elenco per selezionarlo. Il pannello destro mostra il suo nome, quante copie ci sono, il suo volume, i suoi giunti, e se è fissato a terra, impostato dai suoi giunti, oppure "Non unito: resta dove è stato messo". Pulsanti:

- {{ui:Modifica questo pezzo}} (oppure {{ui:Modifica parte}} nella barra degli strumenti, oppure doppio clic sul pezzo nell'elenco): apre il pezzo per la modifica;
- {{ui:Inserisci una copia}};
- {{ui:Imposta come pezzo fissato a terra}};
- {{ui:Rimuovi}}: rimuove anche i suoi giunti, dopo aver chiesto conferma.

Un assieme conserva almeno un pezzo: "Un assieme conserva almeno un pezzo. Chiuderlo invece."

### Modificare un pezzo sul posto

1. Selezionare un pezzo e scegliere {{ui:Modifica parte}}. Il pezzo si apre con la sua cronologia; il titolo dice "Staffa (nell'assieme Staffa)".
2. Modificarlo come un qualsiasi pezzo.
3. Scegliere {{ui:Indietro}} nella barra degli strumenti. L'assieme si aggiorna: ogni copia di quel pezzo cambia, e i giunti su facce create da spigoli di schizzo seguono.

Riportare la modifica è un passo nell'elenco di annullamento dell'assieme.

## Stati: salvare come appare l'assieme e tornarvi

Uno **stato** è un'istantanea con nome dell'assieme: dove si trova ogni pezzo, il valore di ogni giunto (l'angolo di una cerniera, l'offset di uno scorrimento) e quali pezzi sono mostrati. Usare gli stati per "chiuso" e "aperto", "trasporto" e "lavoro", oppure "con il coperchio nascosto".

1. Mettere l'assieme come si vuole: spostare i pezzi liberi, ruotare o far scorrere i giunti, nascondere pezzi con l'occhio.
2. Cliccare sullo spazio vuoto in modo che nulla sia selezionato. Nel pannello destro, sotto **Stati**, digitare un nome e scegliere {{ui:Salva come nuovo stato}}. Compare sotto **Stati** nell'elenco a sinistra.
3. Per tornarvi, cliccare la sua riga nell'elenco. Un clic rimette tutto a posto, in un solo passo di annullamento ({{key:Mod+Z}} riporta a ciò che si aveva prima). La riga che corrisponde all'assieme in questo momento dice "ora".
4. Scegliere uno stato, poi usare il pannello destro: {{ui:Aggiorna con la situazione attuale}} salva l'assieme come è sopra quello stato, {{ui:Rinomina stato}} gli dà il nome scritto nella casella, {{ui:Elimina stato}} lo rimuove (annullabile). Due stati non possono avere lo stesso nome.

Gli stati sono salvati nel file dell'assieme insieme ai pezzi. Un file con stati dichiara la versione 10, quindi PartCraft 0.12.1 e precedenti lo rifiutano con un messaggio che dice che è più recente, invece di aprire l'assieme senza i suoi stati.

### Stati e giunti: i giunti hanno sempre la precedenza

Uno stato non prevale mai su un giunto. Uno stato salva il valore di ogni giunto (il suo angolo o offset) e riscrive quei valori, poi l'assieme viene posizionato nel modo consueto, attraverso i suoi giunti. Quindi:

- Un pezzo che i giunti tengono verso il pezzo fissato a terra si trova dove lo mettono i suoi giunti. La sua posizione salvata non viene usata; sono i valori dei giunti a riportarlo.
- Un pezzo che nessun giunto tiene ("Non unito") torna alla posizione salvata nello stato.
- Un giunto aggiunto dopo il salvataggio dello stato continua a tenere i suoi pezzi quando si passa a quello stato, e lo stato non tocca i valori di quel giunto. Un pezzo aggiunto dopo lo stato resta dov'è, e mostrato.
- Un giunto con limiti, un anello chiuso o un accoppiamento viene risolto come sempre. Se i valori salvati non possono essere rispettati tutti insieme, il problema compare sotto Giunti, esattamente come se si fossero digitati quei valori.
- Gli stati cambiano solo la posizione e la visibilità dei pezzi dell'assieme. Non sono viste esplose: una vista esplosa sposta solo ciò che viene disegnato e funziona su qualsiasi stato.

## Serie di componenti: ripetere un pezzo lungo una linea o attorno a un asse

Una **serie di componenti** ripete un pezzo (la **sorgente**) come diverse copie in un solo passo: bulloni lungo una guida, bulloni attorno a una flangia, gambe attorno a un tavolo. Le copie di una serie sono veri pezzi dell'assieme, quindi compaiono nell'elenco dei pezzi e nella distinta base con la quantità giusta, e le esportazioni e le nascondigliature li trattano come pezzi.

1. Selezionare il pezzo nell'elenco, e nel pannello destro, sotto **Serie**, scegliere {{ui:Serie lineare}} o {{ui:Serie circolare}}. L'elenco mostra una riga per la serie (con il suo conteggio, per esempio "× 4") e la sorgente e le sue copie sotto di essa. Il pannello destro ora mostra la serie.
2. **Lineare:** il conteggio (la sorgente conta come uno), la spaziatura in mm da una copia alla successiva, e la direzione come tre numeri (viene resa un vettore di lunghezza unitaria, quindi 0, 2, 0 è uguale a 0, 1, 0).
3. **Circolare:** il conteggio, l'angolo, la direzione dell'asse e un punto sull'asse, tutto negli assi dell'assieme. 360 gradi distribuisce i pezzi tutto intorno a passi uguali. Meno di 360 li distribuisce dalla sorgente lungo quell'angolo, quindi con 4 pezzi e 90 gradi l'ultimo è a 90 gradi dalla sorgente. Ogni copia viene anche ruotata oltre che spostata. Un asse che passa per l'origine del pezzo sorgente viene rifiutato (le copie finirebbero sopra la sorgente).
4. Cambiare un numero qualsiasi e le copie si muovono; abbassare il conteggio e le ultime copie vengono tolte; alzarlo e se ne aggiungono di nuove alla fine. Ogni modifica è un passo di annullamento.

Cosa segue cosa:

- **La sorgente e il pezzo.** Le copie sono istanze del pezzo sorgente. Modificare il pezzo ({{ui:Modifica parte}}) e ogni copia cambia, come con qualsiasi copia.
- **Il posto della sorgente.** Le copie vengono posizionate a partire da dove è posizionata la sorgente: dai suoi giunti, oppure a mano se nulla la unisce. Spostare la sorgente (o ruotarne la cerniera) e ogni copia la segue, mantenendo le direzioni e la spaziatura della serie.
- **Accoppiamenti.** Una copia non può essere accoppiata, spostata a mano o rimossa da sola: è la serie a posizionarla. Per accoppiare una copia, scegliere {{ui:Interrompi la serie}}, che trasforma le copie in pezzi normali nel punto in cui sono. {{ui:Elimina la serie}} rimuove le copie e conserva la sorgente. Rimuovere la sorgente rimuove le sue copie.
- **Quando una copia ha pezzi propri.** I pezzi accoppiati a una copia non sono supportati: interrompere prima la serie.
- **Stati.** Uno stato salvato conserva il posto e la visibilità di ogni pezzo, copie comprese, e passare a esso sposta la sorgente, quindi le copie la seguono. Uno stato non salva il conteggio o la spaziatura della serie: dopo averli cambiati, passare a uno stato fa sì che le copie nuove o scomparse non facciano parte dello stato (una copia nuova resta dove la serie la mette, mostrata se la sorgente è mostrata). Poiché la serie posiziona una copia, la posizione salvata nello stato per una copia non viene mai usata: stessa regola di un pezzo tenuto dai giunti.
- **Elenco dei pezzi e distinta base.** La quantità del pezzo conta la sorgente e ogni copia (e il pezzo fissato a terra e altre copie dello stesso pezzo). Sotto la tabella, il pannello dice quante sono copie di serie. Il CSV della distinta base e l'elenco pezzi del disegno mostrano la stessa quantità.
- **Limiti.** Una serie per sorgente; la sorgente è un solo pezzo (non un membro di un sottoassieme e non una copia); da 2 a 500 pezzi in una serie; 200 serie in un assieme. Non si può saltare singole copie, non esiste una serie di una serie, e non esiste una serie lungo una curva.

Un file con una serie dichiara la versione 10, come uno con stati, quindi PartCraft 0.12.1 e precedenti lo rifiutano per la sua versione invece di aprire l'assieme senza il significato della serie.

## Annullare, salvare e chiudere

- L'assieme ha un proprio elenco di annullamento: {{key:Mod+Z}} e {{key:Mod+Y}} agiscono su giunti, inserimenti e impostazioni.
- {{ui:Salva}} oppure {{key:Mod+S}} scarica `<nome assieme>.partcraft-asm.json`, con ogni pezzo all'interno. Riaprirlo più tardi con {{ui:Apri}}.
- {{ui:Chiudi}} chiude l'assieme e torna al pezzo da cui si è partiti. Se l'assieme non è salvato, lo chiede: {{ui:Annulla}}, {{ui:Scarta l'assieme}} oppure {{ui:Salva prima}}.
- Per rinominare l'assieme, cliccare sullo spazio vuoto in modo che nulla sia selezionato e modificare **Nome** nel pannello destro.

## Assiemi grandi

Un assieme può contenere migliaia di copie di pochi pezzi. Le copie di uno stesso pezzo vengono disegnate insieme, un giunto che si gira posiziona solo i pezzi dietro di esso, e l'elenco dei pezzi mostra le sue prime righe con un pulsante "Mostra altri" sotto di esse (il pezzo selezionato è sempre elencato).

- Mentre si ruota o si ingrandisce la vista, i pezzi restano disegnati con le loro forme reali. PartCraft misura i fotogrammi: solo se il computer disegna meno di circa 20 al secondo tralascia le linee degli spigoli mentre la vista si muove, poi disegna a una risoluzione più bassa. Ricorre a una sola scatola per pezzo solo se i fotogrammi richiedono più di un quinto di secondo. Un attimo dopo che ci si ferma, tutto viene di nuovo disegnato per intero.
- {{ui:Viste}} › {{ui:Visualizzazione leggera}} mantiene le scatole sempre attive. La scelta di pezzi e giunti usa ancora i pezzi reali.
- La velocità di rotazione dipende anche dalla scheda grafica. I numeri misurati da PartCraft sono nelle note di rilascio, con la macchina da cui provengono.

## Problemi con i giunti

- Un pezzo che nessun giunto raggiunge viene elencato come **libero** e il pannello dice "Staffa2 non è unita al pezzo fissato a terra, quindi resta dove è stata messa."
- Un anello che non può chiudersi (le lunghezze non arrivano, un limite blocca un giunto, le facce non concordano in profondità): "Rotoidale3 chiude un anello che non può chiudersi: è fuori di 2.000 mm. Controllare facce, offset e limiti dei giunti dell'anello." I suoi giunti diventano rossi.
- Se una faccia o un asse usato da un giunto scompare dopo aver modificato un pezzo: "La faccia usata da questo giunto non esiste più in Staffa." Rimuovere il giunto e rifarlo.

Avanti: [Verificare un assieme per interferenze e movimento](topic:check-assembly).
