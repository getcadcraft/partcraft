---
title: Dividere, combinare, spostare, scalare e rimuovere corpi; serie su percorso
summary: Con i Solidi esatti, creare corpi separati, dividere un corpo in due con un piano, una faccia piana o una linea, poi unire, tagliare o intersecare dopo, spostare, ruotare, allineare o copiare, scalare, rimuovere un corpo dal pezzo ed esportarne uno da solo.
keywords: dividi, dividi corpo, taglia in due, affetta, metà, pezzi, corpo, corpi, multi-corpo, nuovo corpo, combina, booleana, unisci, taglia, interseca, sottrai, unione, mantieni utensili, sposta corpo, copia corpo, ruota corpo, allinea, trasla, scala, scala non uniforme, stira, rimuovi corpo, elimina corpo, anima, parete sottile, celle, celle chiuse, piani, corpo di delimitazione, grezzo, imballaggio, involucro, nascondi corpo, escludi corpi nascosti, serie su percorso, serie lungo una curva, array lungo percorso, serie guidata da curva, solidi esatti
from: c00f360f
---

:::note
**I corpi richiedono l'add-on Solidi esatti.** Attivarlo nel menu del kernel nella barra di stato (oppure {{ui:Impostazioni}} › {{ui:Generali}} › {{ui:Add-on}}). Il kernel predefinito mantiene un solo solido: con esso disattivato, gli strumenti qui sotto dicono "richiede Solidi esatti", un pezzo che li contiene viene comunque costruito, e quei passi vengono omessi. [Cosa non è ancora implementato](topic:not-built-yet) elenca ciò che i Solidi esatti non costruiscono.
:::

Un pezzo può contenere più di un solido. Ogni solido separato è un **corpo**. La maggior parte delle funzioni aggiunge o taglia da ogni corpo che tocca; gli strumenti di questa pagina lavorano su interi corpi scelti. Si trovano nel menu {{ui:Altro}} del gruppo Feature: {{ui:Combina}}, {{ui:Sposta corpo}}, {{ui:Scala corpo}}, {{ui:Dividi}}, {{ui:Celle}}, {{ui:Anima}}, {{ui:Corpo di delimitazione}} e {{ui:Rimuovi corpo}} (anche nel gruppo Corpi della barra multifunzione). {{ui:Serie su percorso}} copia lungo una curva.

## Creare un corpo separato

Impostare l'**Operazione** di un'estrusione o di una rivoluzione su **Nuovo corpo** nel suo pannello destro (anche sweep e loft lo hanno). Il nuovo solido resta separato anche dove si sovrappone agli altri. **Interseca** mantiene solo la sovrapposizione della nuova forma con ciò che c'è già.

I corpi prendono il nome dalla funzione che li ha creati: "Extrude2". Una copia prende il nome dall'originale e dalla funzione che l'ha copiata: "Extrude2, copia 1 di Move1". I nomi restano gli stessi quando si cambiano le dimensioni a monte, così le funzioni che usano un corpo continuano a trovarlo. Con due o più corpi, il pannello del pezzo (cliccare sullo spazio vuoto) li elenca con i loro volumi.

## Rinominare o nascondere un corpo

Cliccare sullo spazio vuoto nella vista per vedere il pannello del pezzo. Il suo elenco di corpi (mostrato quando il pezzo ha due o più corpi) ha una casella del nome e un pulsante {{ui:Nascondi}} su ogni riga.

- **Rinomina:** digitare un nuovo nome nella casella e premere {{key:Enter}} o cliccare altrove. Da quel momento ogni pannello lo usa: Combina, Sposta corpo, le serie. Svuotare la casella per tornare al nome della funzione che ha creato il corpo.
- **Nascondi:** cliccare {{ui:Nascondi}} sulla sua riga. Il corpo esce dalla vista e i clic lo attraversano, così si possono scegliere le facce dietro di esso. {{ui:Mostra}} lo riporta; {{ui:Mostra tutti}} riporta ogni corpo nascosto.

Nascondere cambia solo la vista. Un corpo nascosto viene comunque costruito, conteggiato nel volume e nelle misure, e scritto dalle esportazioni. Nomi e corpi nascosti sono salvati nel file del pezzo, e ogni modifica è un passo di {{ui:Annulla}}.

**Escludi i corpi nascosti dalle esportazioni.** Sotto l'elenco dei corpi c'è una casella con questo nome. Disattivata (il valore predefinito, e il comportamento di ogni file più vecchio), STL, 3MF e STEP scrivono ogni corpo, nascosto o no. Attivata, questi tre formati lasciano fuori i corpi nascosti, e la riga di stato indica quanti. Cambiano solo le tre esportazioni: lo schermo, il volume, l'elenco dei corpi e le altre esportazioni del pezzo restano come sono. La scelta è salvata nel file del pezzo (versione file 8) ed è un passo di {{ui:Annulla}}.

## Combinare corpi

1. Shift+clic su una faccia del corpo **bersaglio**, poi su una faccia di ogni corpo **utensile**.
2. Scegliere {{ui:Altro}}, poi {{ui:Combina}}.
3. Nel pannello destro scegliere l'**Operazione**:

| Operazione | Risultato |
|---|---|
| Unisci | Il bersaglio e gli utensili diventano un solo corpo |
| Taglia | Gli utensili vengono sottratti dal bersaglio |
| Interseca | Resta solo ciò che il bersaglio e tutti gli utensili condividono |

Il **corpo bersaglio** è quello che mantiene il suo nome. Spuntare o togliere **Corpi utensili**, oppure usare **Scegli nella vista** e cliccare sulle loro facce. **Mantieni i corpi utensili** lascia anche gli utensili al loro posto (utile per uno stampo e il suo nucleo). Se un corpo utensile è già stato consumato da una Combina precedente, il pannello lo segnala invece di sceglierne un altro.

## Dividere un corpo

{{ui:Dividi}} taglia un corpo in due con un piano e conserva entrambi i pezzi come corpi nella cronologia, così è possibile assegnare loro un nome, nasconderli e continuare a lavorare su uno dei due. Richiede i Solidi esatti. Con il kernel predefinito la riga Dividi dice "Dividi richiede Solidi esatti", la funzione viene omessa e il resto del pezzo viene comunque costruito.

1. Scegliere {{ui:Altro}}, poi {{ui:Dividi}}. Prima fare Shift+clic su una faccia: il suo corpo sarà quello da dividere.
2. **Corpo:** un corpo, oppure **Ogni corpo attraversato dal piano**. {{ui:Scegli}} prende un clic sul corpo nella vista.
3. **Piano di taglio:** un piano base, un piano di riferimento dall'elenco, uno schizzo con una sola linea retta dall'elenco, oppure {{ui:Scegli}} e poi un clic su una faccia piana o su un piano nella vista. Un piano di riferimento può essere sfalsato, inclinato o a metà tra due piani ([Piani, assi e punti di riferimento](topic:reference-geometry)).
4. **Mantieni:** entrambi i pezzi, solo il lato verso cui punta la normale del piano (la sua freccia), oppure solo l'altro lato.

Il pezzo 1 è sul lato verso cui punta la normale, e il pezzo 2 è sull'altro lato. Si chiamano "Extrude1, lato positivo di Split1" e "Extrude1, lato negativo di Split1". Ogni pezzo mantiene il proprio id quando si cambia una dimensione a monte o si aggiunge una funzione, così un raccordo o un taglio fatto su un pezzo resta su quel pezzo. I due volumi sommati danno esattamente il volume del corpo diviso, e un corpo cavo mantiene la sua cavità su entrambi i lati. Un corpo che il piano non attraversa resta com'è; un piano che non attraversa alcun corpo viene rifiutato con un messaggio.

**Uno schizzo come utensile di taglio.** Uno schizzo che contiene una sola linea retta taglia lungo quella linea: il piano che la contiene, lungo la normale dello schizzo, con il pezzo 1 a sinistra della direzione della linea guardando lungo la normale dello schizzo. Più linee, archi, cerchi o curve in uno stesso schizzo non sono ancora tagliati dai Solidi esatti: l'intero pezzo viene allora costruito con il kernel predefinito, la riga Dividi lo indica e la riga di stato ne nomina il passo.

**Esportare un pezzo.** Con due o più corpi, ogni riga dell'elenco dei corpi nel pannello del pezzo ha un menu {{ui:Esporta…}}: scegliere STL, 3MF o STEP e quel solo corpo viene scritto da solo, con il nome del pezzo e del frammento. Con i Solidi esatti attivi, lo STEP contiene le vere superfici del frammento (la riga di stato dice "come solido esatto"); se il pezzo è stato costruito con il kernel predefinito è un solido a facce e la riga di stato lo dice. I comandi {{ui:Esporta}} dell'intero pezzo scrivono ogni corpo, nascosto o no, a meno che non si sia spuntato **Escludi i corpi nascosti dalle esportazioni**.

Cosa non c'è in Dividi: più linee o una curva di uno schizzo come utensile, una faccia curva o un altro corpo come utensile, pezzi uguali con connettori, e dividere solo una faccia (non un solido). Nascondere un pezzo cambia solo la vista. Il file di un pezzo con una Dividi viene salvato come versione più recente (8), così un PartCraft più vecchio lo segnala invece di scartare la funzione.

## Spostare o copiare un corpo

1. Scegliere {{ui:Altro}}, poi {{ui:Sposta corpo}}. Il corpo più recente è spuntato; spuntare quelli da spostare.
2. Scegliere il tipo di **Spostamento**:

| Spostamento | Cosa si imposta |
|---|---|
| Traslazione | **ΔX**, **ΔY**, **ΔZ** in millimetri |
| Da punto a punto | **Da** e **A**: cliccare vicino alla fine di uno spigolo, su una funzione punto, o su un punto di una faccia |
| Ruota attorno a un asse | **Asse** (X, Y, Z, una funzione asse, oppure **Scegli**: una linea retta, un cerchio o un cilindro) e **Angolo (°)** |
| Allinea una faccia a una faccia o a un piano | **Faccia da spostare** (una faccia piana del corpo), **Su** (una faccia piana o un piano) |

Allinea ruota il corpo in modo che la sua faccia poggi sull'altra faccia, faccia a faccia, poi lo fa scorrere lungo la normale di quella faccia soltanto. **Stesso verso** lo ruota nel senso opposto. **Copia** mantiene l'originale e aggiunge la copia spostata come nuovo corpo.

## Scalare un corpo

1. Scegliere {{ui:Altro}}, poi {{ui:Scala corpo}}, e spuntare i corpi.
2. Digitare una **Scala**, oppure togliere **Uniforme** e digitare **Scala X**, **Scala Y** e **Scala Z** (lungo gli assi globali).
3. **Rispetto a** è il punto che resta fermo: il centro del riquadro dei corpi, oppure un punto scelto.

Lo stesso fattore sui tre assi è esatto per ogni forma: un cilindro resta un cilindro, una sfera una sfera. Fattori diversi sono esatti per corpi a facce piane e spigoli rettilinei (un parallelepipedo, un prisma, un cuneo). Un cerchio diventerebbe un'ellisse, cosa che i Solidi esatti non costruiscono, quindi un corpo curvo scalato con fattori diversi non viene approssimato: l'intero pezzo viene costruito con il kernel predefinito, la riga Scala lo indica e la riga di stato ne nomina il passo. I fattori di scala devono essere maggiori di zero (per specchiare usare {{ui:Specchio}}).

## Corpo di delimitazione

{{ui:Corpo di delimitazione}} (Altro) crea un **nuovo corpo**, un parallelepipedo o un cilindro, attorno ai corpi spuntati, oppure attorno all'intero pezzo se non ne è spuntato nessuno: grezzo da cui tagliare, oppure imballaggio. È costruito negli assi X, Y e Z propri del pezzo a partire dal riquadro esatto di quei corpi (una parte tonda non viene misurata dalle sue facce), e viene ricostruito quando il pezzo cambia, quindi continua ad avvolgerlo. I corpi avvolti restano come sono.

- **Forma:** Parallelepipedo, oppure Cilindro con un **asse** X, Y o Z. Il raggio di un cilindro è metà della diagonale del parallelepipedo attraverso il suo asse, più il margine.
- **Margine:** un numero per ogni lato, oppure spuntare **Margine diverso su ogni lato** e digitare -X, +X, -Y, +Y, -Z e +Z. Un cilindro prende i suoi due lati assiali da questi e il raggio dal primo numero.
- Esempio: un parallelepipedo 100 x 60 x 20 con margine 5 dà un parallelepipedo 110 x 70 x 30 = 231000 mm³; un cilindro attorno a Z senza margine ha il volume di pi greco (50² + 30²) x 20.

Richiede i Solidi esatti (crea un secondo corpo); il kernel predefinito dice "richiede Solidi esatti" e omette il passo. Il volume del pezzo conta ogni corpo, incluso il corpo di delimitazione; usare {{ui:Nascondi}} o {{ui:Rimuovi corpo}} per tenerlo fuori da ciò che si esporta.

## Celle da piani

{{ui:Celle}} (Altro) taglia un corpo, o ogni corpo, con due o più piani e mantiene **ogni cella** che i piani ritagliano come corpo a sé. È la Dividi ripetuta piano dopo piano in un solo passo, così le celle condividono le facce di taglio e i loro volumi sommati danno quelli del corpo.

1. Scegliere {{ui:Altro}}, poi {{ui:Celle}}. Un clic su una faccia prima sceglie il corpo di quella faccia; senza, prende ogni corpo. I piani partono come gli ultimi due piani di riferimento.
2. In **Piani** aggiungerne altri dall'elenco (piani base e piani di riferimento), oppure {{ui:Scegli nella vista}} e cliccare facce piane o piani (la scelta resta attiva per altri); {{ui:Rimuovi}} ne toglie uno. Fino a dieci piani.

Ogni cella si chiama "Extrude1, cella 3 di Cells1". Il suo numero è 1, più 1 per il piano 1, più 2 per il piano 2, più 4 per il piano 3 e così via, per ogni piano la cui normale (freccia) punta lontano dalla cella. Così una cella mantiene il suo numero quando un'altra cella è vuota o un piano si sposta, e una cella che non esiste lascia il suo numero inutilizzato. Esempio: un parallelepipedo 100 x 60 x 20 tagliato dai suoi due piani mediani dà quattro celle da 30000; la cella 1 è quella sul lato normale di entrambi i piani. Un piano che non attraversa un corpo non aggiunge cella; i piani che non attraversano nulla vengono rifiutati con un messaggio. Richiede i Solidi esatti; con il kernel predefinito il passo viene omesso e dice "richiede Solidi esatti".

## Anima

{{ui:Anima}} (Altro) crea pareti sottili dalle linee e dagli archi aperti di uno schizzo, più d'una alla volta: dentro un pezzo cavo, nervature che vanno da parete a parete.

1. Disegnare le curve in uno schizzo su un piano che attraversa il pezzo (linee e archi, ogni catena aperta; più catene separate vanno bene). Le pareti salgono lungo la normale dello schizzo attraverso tutto il pezzo, come lo spessore di una nervatura nell'altra direzione.
2. Selezionare lo schizzo e scegliere {{ui:Altro}}, poi {{ui:Anima}}. Impostare lo **Spessore** e il lato della curva su cui si trova: **centrata**, **a sinistra**, **a destra**, oppure **su entrambi i lati** (il doppio dello spessore). Una catena si legge dal suo estremo in basso a sinistra, quindi sinistra e destra seguono il disegno. Gli angoli tra linee vengono smussati a 45°; un arco deve incontrare i vicini in modo tangente.
3. **Unisci al corpo** aggiunge le pareti al corpo; disattivato, ogni parete è un corpo a sé.

Ogni catena viene prolungata oltre entrambe le estremità da una linea tangente e tagliata dal corpo, come una nervatura: le pareti sono i pezzi che il corpo chiude, quindi una parete continua fino a incontrare le facce che la delimitano; i pezzi che uscirebbero dal pezzo vengono scartati. Un parallelepipedo 100 x 60 x 20 svuotato di 2 mm con una linea attraverso in x 50 e un'anima centrata di 4 mm guadagna 4 x 56 x 18 = 4032 mm³. Un cerchio, un'ellisse, una spline o una conica nello schizzo non vengono costruiti: l'intero pezzo viene costruito con il kernel predefinito e la riga di stato ne nomina il passo. Non viene costruito nemmeno un pezzo con più corpi. Su un blocco pieno non c'è spazio libero e il passo lo dice. Richiede i Solidi esatti.

## Rimuovere un corpo

{{ui:Rimuovi corpo}} è un passo della cronologia che lascia i corpi scelti fuori da tutto ciò che viene dopo e dalle esportazioni, senza cancellare ciò che li ha creati. Scegliere {{ui:Altro}}, poi {{ui:Rimuovi corpo}} (un clic su una faccia prima sceglie il corpo di quella faccia), e spuntare i **Corpi da rimuovere**. Le funzioni prima del passo costruiscono ancora il corpo, quindi lo si può vedere riportando indietro la cronologia o sopprimendo il passo; eliminare o sopprimere il passo lo riporta. Rimuovi corpo viene salvato come versione file 8.

## Copiare lungo un percorso

Con i Solidi esatti il percorso è fatto di linee, archi e cerchi dello schizzo e di spigoli rettilinei o circolari del pezzo, uniti da un'estremità all'altra (o chiusi). Un percorso con una spline, un'ellisse o una conica non viene costruito: l'intero pezzo viene invece costruito con il kernel predefinito, la riga Serie su percorso lo dice e la riga di stato ne nomina il passo. Le copie di corpi sono nuovi corpi; le copie di funzioni vengono unite o tagliate come l'originale. Una serie su percorso di funzioni di un pezzo con più corpi taglia ogni corpo e unisce una forma aggiunta ai corpi che tocca.

1. Selezionare nella cronologia la funzione da copiare, oppure non selezionare nulla per copiare il corpo più recente.
2. Scegliere {{ui:Altro}}, poi {{ui:Serie su percorso}}. Lo schizzo inutilizzato più recente viene preso come percorso.
3. Nel pannello destro impostare:

| Impostazione | Cosa fa |
|---|---|
| **Copia** | Corpi (ogni copia un nuovo corpo) o Funzioni (unite o tagliate come l'originale) |
| **Percorso** | Spuntare gli schizzi, oppure **Scegli spigoli del modello**; i pezzi devono unirsi da un'estremità all'altra |
| **Conteggio** | Numero totale, incluso l'originale |
| **Spaziatura** | Uguale (distribuita fino alla fine di un percorso aperto, o tutto attorno a uno chiuso) oppure una distanza fissa |
| **Orientamento** | Segue il percorso (ogni copia ruota con esso) oppure Fisso (le copie restano parallele) |
| **Inverti direzione** | Procede nell'altro senso lungo il percorso |

Le copie partono dal punto in cui il percorso passa più vicino all'originale e sono distanziate per lunghezza lungo la curva.

Anche le serie lineari e circolari copiano i corpi, con i Solidi esatti: spuntare **Copia corpi** nel loro pannello e scegliere i corpi; ogni copia è un nuovo corpo con il nome della sua origine e della serie ("Extrude1, copia 2 di LPattern1"), anche dove le copie si sovrappongono.

## Limiti

- I corpi richiedono i Solidi esatti; il kernel predefinito mantiene un solo solido e lo dice.
- I Solidi esatti costruiscono un Nuovo corpo su estrusione, rivoluzione, sweep e loft, e Combina, Sposta corpo, Scala corpo, Dividi, Celle, Anima, Corpo di delimitazione e Rimuovi corpo. Non costruiscono una serie su percorso lungo una spline, un'ellisse o una conica, una Dividi con più linee o una curva, una Scala con fattori diversi di un corpo curvo, né un taglio o un'intersezione con uno sweep o un loft quando il pezzo ha più corpi; ciascuno di questi fa ricadere l'intero pezzo sul kernel predefinito, come indicato nel passo e nella riga di stato.
- Un pezzo con più corpi non può ancora essere specchiato nel suo insieme, e una {{ui:Nervatura}} richiede un pezzo con un solo corpo; specchiare invece le funzioni.
- Un'estrusione che aggiunge una forma che resta libera dal corpo (o dai corpi) inizia un corpo a sé; una che tocca un corpo lo unisce, e una che ne tocca due li unisce in uno. Scegliere **Nuovo corpo** per mantenere una forma separata anche dove tocca.
- Combina lavora solo su solidi. I corpi di superficie si uniscono con {{ui:Cuci}}.

Vedere anche [Piani, assi e punti di riferimento](topic:reference-geometry) per punti e piani "tra oggetti", e [Funzioni di serie e specchio](topic:patterns-mirror).
