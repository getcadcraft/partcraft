---
title: Creare un disegno con viste, una sezione e GD&T
summary: Aprire il foglio di disegno, aggiungere sezioni, dettagli, viste ausiliarie, interrotte e di sviluppo, spostarle, usare più fogli, posizionare simboli GD&T, compilare il cartiglio e le revisioni, ed esportare il disegno come PDF.
keywords: sezione allineata, sezione parziale interrotta, vista ausiliaria, vista interrotta, vista di sviluppo, proiezione al primo diedro, proiezione al terzo diedro, verticale, orizzontale, fogli, più fogli, sposta vista, allinea viste, vista posteriore, copia vista, tabella dei fori, tabella delle forature, posizioni dei fori, etichette, disegno, disegno 2d, foglio, formato foglio, a4, a3, a2, a1, a0, ansi, cartiglio, revisione, blocco revisioni, numero disegno, materiale, pdf, viste, ortogonale, proiezione al terzo diedro, isometrica, vista in sezione, vista di dettaglio, gd&t, riferimento, cornice di controllo, tolleranza, posizione, planarità, finitura superficiale, rugosità, cartiglio, stampa
from: cd3ac609
---

PartCraft crea un disegno dal pezzo: vista anteriore, superiore e destra, una vista isometrica, le dimensioni complessive e un cartiglio su un foglio da A4 ad A0 oppure da ANSI A ad E. Oltre a questo si possono aggiungere quante sezioni e dettagli servono, viste ausiliarie, interrotte e standard, più fogli e simboli GD&T. Il disegno si aggiorna quando cambia il pezzo, e le sue viste, i suoi fogli e le sue impostazioni sono salvati nel file del pezzo.

## Aprire il foglio di disegno

1. Costruire il pezzo. (Se non è costruito nulla: "Costruire prima un solido, poi il suo disegno.")
2. Scegliere {{ui:Disegno}} nella barra degli strumenti.

La vista 3D viene sostituita dal foglio. La barra degli strumenti mostra {{ui:Riferimento}}, {{ui:Riquadro}}, {{ui:Finitura}}, {{ui:Dettaglio}}, {{ui:PDF}}, {{ui:Indietro}} e il menu {{ui:Aggiungi vista}}, e il pannello destro è intitolato **Disegno**. La barra di stato dice come sono state create le viste: "Disegno (le curve sono disegnate come facce). Riferimento, Riquadro e Finitura posizionano GD&T su una vista; il pannello imposta una vista in sezione e un dettaglio." Le viste sono disegnate dalle facce del kernel a mesh, quindi i bordi tondi sono brevi tratti rettilinei; gli archi veri richiedono un kernel esatto, che questa versione non ha.

Muoversi sul foglio: rotellina per ingrandire, trascinare col tasto destro o centrale per spostarsi, premere {{key:F}} per adattare il foglio. Con il foglio a fuoco, {{key:Plus}} e {{key:Minus}} ingrandiscono e {{key:Shift}} con i tasti freccia sposta.

Scegliere {{ui:Indietro}}, {{ui:Torna al modello}} oppure premere {{key:Esc}} (con nulla selezionato e nessuno strumento attivo) per tornare al modello 3D.

## Cosa c'è sul foglio

- **Il foglio scelto** (A3 orizzontale se non si sceglie altro), con un bordo e un **cartiglio**: titolo, azienda, numero del disegno, revisione, materiale, disegnato / controllato / approvato da, data, scala, formato del foglio, "Unità: millimetri" con la proiezione (terzo o primo diedro), il numero del foglio quando ce n'è più di uno, e se le viste sono esatte o sfaccettate.
- Un **blocco revisioni** nell'angolo in alto a destra una volta aggiunta una revisione.
- **Viste anteriore, superiore e destra**: nella proiezione al terzo diedro la vista superiore è sopra quella anteriore e la vista destra alla sua destra; nel primo diedro sono sotto e a sinistra. Spigoli nascosti tratteggiati.
- Una **vista isometrica** dove c'è spazio.
- **Dimensioni complessive**: larghezza e altezza sulla vista anteriore, profondità sulla vista superiore.
- **Quote**, indicazioni di fori e linee di mezzeria, dal menu {{ui:Quota}}: vedere [Quotare un disegno, e tenerlo con il pezzo](topic:drawing-dimensions), che spiega anche cosa succede quando il pezzo cambia.
- Una **scala** unica per le viste principali dalla serie ISO (1:1, 1:2, 1:5 … 2:1, 5:1, 10:1), scelta in modo che stiano nel foglio.

## Scegliere il formato del foglio

Sul foglio di disegno, con nulla selezionato, scegliere {{ui:Foglio}} nel pannello destro: **A4, A3, A2, A1, A0** (ISO 216) oppure **ANSI A, B, C, D, E** (da 11 × 8,5 a 44 × 34 pollici). Le viste vengono ridisposte alla scala ISO più grande che entra, quindi un foglio più grande può mostrare il pezzo più grande.

## Compilare il cartiglio

I campi **Cartiglio** del pannello destro vanno direttamente sul foglio: {{ui:Titolo}}, {{ui:N. disegno}}, {{ui:Revisione}}, {{ui:Azienda}}, {{ui:Disegnato da}}, {{ui:Controllato da}}, {{ui:Approvato da}}, {{ui:Data}} (anno-mese-giorno), {{ui:Tolleranza generale}} e {{ui:Finitura}} (gli ultimi due si stampano appena sopra il cartiglio). Digitare in una casella e premere {{key:Enter}} oppure cliccare altrove. Una casella vuota lascia vuota la sua cella, tranne che:

- **Titolo** mostra il nome del pezzo finché non se ne digita uno.
- **Data** mostra la data odierna finché non se ne digita una.
- **Revisione** mostra la revisione più recente nell'elenco finché non se ne digita una.

**Materiale** viene dal pezzo: cliccare sullo spazio vuoto del modello, poi scegliere {{ui:Materiale}} nel pannello Pezzo. Lo stesso materiale fornisce la densità alle proprietà di massa di Misura.

## Aggiungere revisioni

Sotto **Revisioni**, cliccare {{ui:Aggiungi revisione}}. Ogni nuova riga prende la lettera successiva (A, B, C …; dopo la Z viene AA) e la data odierna. Digitare cosa è cambiato e chi ha fatto la modifica. {{ui:Elimina}} rimuove una riga. Il blocco revisioni nell'angolo in alto a destra del foglio le elenca, dalla più vecchia, fino a 20.

Formato del foglio, cartiglio, revisioni e materiale sono salvati nel file del pezzo, e ogni modifica è un passo di {{ui:Annulla}}.

## Aggiungere una vista in sezione

Il pezzo viene tagliato da un piano e il taglio viene tratteggiato. Come le altre viste, una sezione è disegnata dalle facce, quindi i bordi tondi sono brevi tratti rettilinei.

**La prima sezione, dal pannello:**

1. Nel pannello destro, impostare **Sezione A-A** su **Della vista anteriore**, **Della vista superiore** o **Della vista destra**.
2. La sezione compare sul foglio, tratteggiata dove il taglio passa nel materiale, con la linea di taglio e le frecce "A" sulla vista da cui è presa.
3. Impostare **Taglia a (mm)** per spostare il piano di taglio. Parte dal centro del pezzo.

Impostare **Sezione A-A** di nuovo su **Nessuna** per rimuoverla (anche le viste prese da essa vengono rimosse).

**Quante altre se ne servono, disegnando la linea di taglio:**

1. Scegliere {{ui:Aggiungi vista}}, poi {{ui:Vista in sezione}}.
2. Cliccare due punti su una vista. Una linea entro pochi gradi dall'orizzontale o dalla verticale diventa esattamente orizzontale o verticale.
3. La nuova sezione (C-C, D-D …) viene posizionata in linea con la vista da cui è stata tagliata, quando c'è spazio, altrimenti nello spazio libero.

Cliccare la nuova vista per impostare dove taglia (**Taglia all'altezza (mm)** oppure **Taglia trasversalmente (mm)**, misurati come le coordinate proprie del pezzo in quella vista) oppure per spuntare **Guarda dall'altro lato**. Una sezione può essere tagliata dalla vista anteriore, superiore, destra o da qualunque vista standard, in sezione o ausiliaria.

## Aggiungere una sezione allineata

Una sezione allineata ha una linea di taglio con una piega, per funzioni che si trovano ad angolo tra loro, come i fori attorno a una flangia. La seconda gamba viene ribaltata piana, così entrambe mostrano la loro lunghezza reale.

Scegliere {{ui:Aggiungi vista}}, poi {{ui:Sezione allineata}}, e cliccare tre punti: un'estremità, la piega, l'altra estremità. Le due gambe devono piegarsi di meno di 90°.

## Aggiungere viste di dettaglio

1. Scegliere {{ui:Dettaglio}} nella barra degli strumenti. Per il primo si può anche impostare **Dettaglio B** nel pannello sulla vista da ingrandire.
2. Cliccare il centro dell'area da ingrandire, su quella vista. Un cerchio la segna, e la vista ingrandita compare con la sua lettera e la sua scala, per esempio "Dettaglio B (2:1)".
3. Impostare **Raggio del dettaglio (mm)** per la dimensione del cerchio e **Scala del dettaglio** per l'ingrandimento: 2, 4, 5 o 10 volte il foglio. Le impostazioni del primo dettaglio sono nel pannello Disegno; per gli altri, cliccare la vista.

Scegliere {{ui:Dettaglio}} di nuovo per ciascun altro. Un dettaglio può essere preso da qualunque vista tranne l'isometrica, uno sviluppo lamiera o un altro dettaglio.

## Aggiungere una vista ausiliaria

Una vista ausiliaria guarda perpendicolarmente a uno spigolo inclinato, così una faccia inclinata mostra la sua forma reale. Scegliere {{ui:Aggiungi vista}}, poi {{ui:Vista ausiliaria}}, e cliccare lo spigolo su una vista. La nuova vista viene posizionata in linea con quella vista, dal lato da cui è vista, con una freccia e la sua lettera sullo spigolo. **Guarda dall'altro lato** nel suo pannello la gira.

## Aprire una sezione parziale

Una sezione parziale apre una finestra tonda in una vista per mostrare ciò che c'è dentro, senza una vista separata.

1. Scegliere {{ui:Aggiungi vista}}, poi {{ui:Sezione parziale}}, e cliccare il centro dell'area su una vista.
2. Cliccare la vista per impostare il centro della finestra, il **Raggio del dettaglio (mm)** e **Taglia fino a (mm)**: fin dove il materiale verso chi guarda viene mantenuto, misurato lungo la direzione di vista. Parte dal centro del pezzo.

La finestra è tratteggiata dove taglia il materiale e ha un bordo ondulato. La piccola x nel pannello la rimuove.

## Accorciare una vista lunga con un'interruzione

1. Scegliere {{ui:Aggiungi vista}}, poi {{ui:Interrompi una vista}}.
2. Cliccare dove inizia la parte omessa del pezzo, poi dove finisce, sulla stessa vista. Due clic uno accanto all'altro omettono una larghezza; uno sopra l'altro, un'altezza.

La vista viene disegnata con uno spazio di 6 mm tra due linee a zigzag, e la scala del foglio viene scelta per la vista più corta. Le quote mantengono le vere dimensioni del pezzo. Un'interruzione sulla vista anteriore viene riportata sulla vista superiore (larghezze) e sulla vista destra (altezze) mentre sono allineate con essa. Cliccare la vista per digitare esattamente inizio e fine, oppure per rimuovere l'interruzione con la piccola x. Una vista può avere più interruzioni che non si sovrappongono.

## Aggiungere lo sviluppo piano di una lamiera

Scegliere {{ui:Aggiungi vista}}, poi {{ui:Vista dello sviluppo}}. La vista mostra il contorno piano con le linee di piega come linee a catena, ciascuna con la sua direzione, angolo e raggio, e le dimensioni complessive dello sviluppo sotto di esso. È lo stesso sviluppo di [Lamiera](topic:sheet-metal), quindi serve un pezzo di lamiera; se lo sviluppo non può essere fatto, il disegno lo dice e non disegna alcuno sviluppo.

## Aggiungere altre viste

Nel pannello Disegno, **Aggiungi una vista** mette sul foglio mostrato una vista anteriore, posteriore, sinistra, destra, superiore, inferiore o isometrica. Usarla per costruire altri fogli.

## Spostare, allineare e rimuovere viste

- **Trascinare** una vista per spostarla. Cliccarla per selezionarla; i tasti freccia la spostano di 1 mm, e {{key:Delete}} la rimuove (con le viste che ne derivano). {{ui:Annulla}} la riporta.
- Una **vista proiettata** (superiore e destra dalla anteriore; una sezione o una vista ausiliaria dalla vista da cui è presa) si sposta solo lungo la sua linea di proiezione, e spostare il genitore la porta con sé. Nel pannello della vista, **Allinea** può interrompere questo (**Non allineata**), ripristinarlo (**Proiettata da …**), oppure impostare la vista **Allineata con** o **Sopra o sotto** un'altra vista.
- **Scala vista** dà alla vista una scala propria, scritta sotto di essa. **Centro in orizzontale (mm)** e **Centro in verticale (mm)** la collocano esattamente.
- Una vista principale eliminata compare nel pannello come rimossa, con **Mostra** per riportarla.

## Usare più di un foglio

- Scegliere {{ui:Aggiungi foglio}} (nel pannello o nel menu {{ui:Aggiungi vista}}). **Mostrato** sceglie il foglio su cui si sta lavorando.
- Ogni foglio ha il proprio formato **Foglio**, **Orientamento** (orizzontale o verticale) e **Scala del foglio**.
- Selezionare una vista e usare **Sul foglio** per spostarla, oppure **Copia su** per metterne una seconda copia su un foglio (funziona anche lo stesso foglio). Una copia di una sezione o di un dettaglio mantiene la sua lettera: è la stessa vista mostrata di nuovo, e le si può dare una scala propria.
- {{ui:Elimina foglio}} rimuove un foglio; le sue viste tornano sul foglio 1.

## Proiezione al primo diedro

Impostare **Proiezione** su **Primo diedro** nel pannello. Vengono disegnate le stesse viste, posizionate dall'altro lato: la vista superiore sotto quella anteriore, la vista destra alla sua sinistra. Le viste che si erano trascinate vengono ridisposte. L'impostazione vale per l'intero disegno, e il cartiglio dice quale è.

## Aggiungere una tabella dei fori

Una tabella dei fori elenca i fori del pezzo con le loro posizioni, per forature o CNC: scegliere **Tabella dei fori** › **Della vista superiore** (oppure anteriore, o destra) nel pannello.

- Ogni foro visto di punta in quella vista riceve un'etichetta accanto: **A1**, **A2** … per la prima dimensione, **B1** … per la successiva.
- La tabella elenca ogni etichetta, la sua **X** e la sua **Y** in millimetri, e la sua dimensione: "Ø14 PASSANTE", "Ø6.6 × 10 PROFONDO", una svasatura o un'imbutitura, oppure la descrizione del filetto di un foro filettato.
- X e Y sono misurate dall'angolo in basso a sinistra del contorno della vista, contrassegnato **X0 Y0** sul foglio.
- Sono inclusi i fori creati da serie. I fori non perpendicolari alla vista sono contati nel pannello e omessi dalla tabella.

La tabella va in un'area libera del foglio e nel PDF.

## Posizionare simboli GD&T e di finitura superficiale

1. Scegliere {{ui:Riferimento}}, {{ui:Riquadro}} (un riquadro di controllo delle caratteristiche) o {{ui:Finitura}} (un simbolo di finitura superficiale).
2. Cliccare il punto su una vista in cui si aggancia. Si aggancia alla linea disegnata più vicina entro 2,5 mm. Un simbolo messo su un angolo, uno spigolo o uno spigolo tondo lo mantiene e si sposta con esso quando il pezzo cambia.
3. Il simbolo compare con una linea di riferimento, selezionato, e il pannello destro mostra le sue impostazioni.

Trascinare un simbolo per spostarlo; la sua linea di riferimento resta sul punto. Con un simbolo selezionato, i tasti freccia lo spostano di 1 mm. {{key:Delete}} o {{key:Backspace}} (oppure {{ui:Elimina}} nel pannello) lo rimuove; {{ui:Fine}} o {{key:Esc}} lo deseleziona. Ogni modifica è nell'elenco di annullamento.

### Riferimento

**Lettera**: da A a Z, senza I, O e Q (si leggono come 1, 0 e O). Ogni nuovo riferimento prende la prima lettera libera.

### Cornice di controllo delle caratteristiche

| Impostazione | Scelte |
|---|---|
| **Tolleranza** | Rettilineità, Planarità, Circolarità, Cilindricità, Profilo di una linea, Profilo di una superficie, Perpendicolarità, Inclinazione, Parallelismo, Posizione, Concentricità e Simmetria (entrambe rimosse nella Y14.5-2018, e contrassegnate come tali), Oscillazione circolare, Oscillazione totale |
| **Zona (mm)** | Il valore della tolleranza, predefinito 0,1 |
| **Zona di diametro (⌀)** | Per caratteristiche con una zona cilindrica; attivo per impostazione predefinita per la Posizione |
| **Materiale** | RFS (nessuno), MMC (Ⓜ), LMC (Ⓛ), dove la caratteristica lo consente |
| **Riferimento primario / secondario / terziario** | Fino a tre lettere di riferimento, ciascuna con un **modificatore …** (MMB, LMB) dove consentito |

PartCraft verifica la cornice secondo le regole di ASME Y14.5 e dice cosa non va in cima al pannello, per esempio "La planarità è una tolleranza di forma: non prende riferimenti." oppure "La posizione richiede almeno un riferimento." La riga **Legge** spiega la cornice per esteso.

### Finitura superficiale

| Impostazione | Scelte | Predefinito |
|---|---|---|
| **Ra (µm)** | Media della rugosità | 1,6 |
| **Processo** | qualunque processo, lavorato, senza asportazione di materiale | lavorato |
| **Nota** | Fino a 40 caratteri, come una direzione o un processo | |
| **Valore di rugosità**, **Direzione della trama superficiale**, **Sovrametallo di lavorazione** | Ra oppure Rz; il simbolo di direzione; un sovrametallo in mm | Ra, non indicato, nessuno |

I simboli si copiano e incollano ({{key:Ctrl+C}}, {{key:Ctrl+V}}). Note, note con linea di riferimento, tabelle, tratteggi, immagini, simboli di saldatura e linee libere si trovano nel menu {{ui:Annota}}: [Note, tabelle, tratteggi, immagini e simboli](topic:drawing-notes). Tag di revisione e Emissione revisione: [Disegni di assieme e revisioni](topic:assembly-drawing).

Con nulla selezionato, il pannello elenca **Note sul foglio**, ciascuna con **Seleziona**.

## Esportare il PDF

Scegliere {{ui:PDF}} nella barra degli strumenti, {{ui:Esporta PDF}} nel pannello, oppure {{ui:Esporta}}, poi {{ui:Disegno (PDF): viste, sezione, dettaglio, GD&T}} dal modello. Il PDF viene scaricato come `<nome pezzo> - disegno.pdf` con una pagina per ogni foglio, ciascuna alla sua dimensione, e la barra di stato elenca ciò che c'è su ognuna.

Stamparlo a "Dimensione reale" su carta del formato del foglio per mantenere la scala corretta.

## Limiti

| Non ancora implementato | Da fare oggi |
|---|---|
| Quote ordinate e di lunghezza d'arco piazzate con un clic, e tabelle di accoppiamento integrate | Vedere i limiti in [Quotare un disegno](topic:drawing-dimensions) |
| Una vista assonometrica in prospettiva; una linea di taglio con più di una piega o con gradini (sezione a scostamento); un'area di sezione parziale di forma diversa dal cerchio | Usare due sezioni o due finestre di sezione parziale |
| Archi veri nelle viste con il kernel a mesh | Le viste sono disegnate dalle facce |
| Corsivo o altri caratteri nelle note del foglio, riempimenti pieni, ed esportazione DWG o DXF di note e tabelle del foglio | Esportare il PDF |

I caratteri fuori dall'insieme dell'Europa occidentale vengono stampati come "?" (il PDF usa il tipo Helvetica del lettore). I simboli GD&T sono disegnati come linee, quindi si stampano con qualunque lettore. Un file di pezzo con viste o fogli aggiunti è pensato per questa versione o per una successiva: un PartCraft più vecchio non li mostra.

## Lasciare fare al foglio

- **Foglio › Automatico** sceglie la carta per voi: la scala standard più grande fino a 1:1, sul foglio di formato A più piccolo che contiene le viste a quella scala (l'elenco mostra quale ha scelto).
- **Quota i fori** quota i fori sulla vista che ne vede di più di punta: un segno di centro su ciascuno, un'indicazione per dimensione ("2× Ø6 PASSANTE" con una linea di riferimento), e le loro posizioni misurate dall'angolo in basso a sinistra della vista. Larghezza, altezza e profondità complessive ci sono a meno che non si tolga la spunta a {{ui:Dimensioni complessive disegnate dal foglio}}.
