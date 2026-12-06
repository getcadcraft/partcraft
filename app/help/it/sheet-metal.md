---
title: Lamiera: flange, orli, pieghe e sviluppo piano
summary: Avviare un pezzo di lamiera da uno schizzo o da un solido sottile, impostare una volta lo spessore, il raggio di piega, il fattore K o la tabella delle pieghe, aggiungere flange, orli, gradini e pieghe da schizzo, chiudere gli angoli, e distenderlo come DXF per il taglio.
keywords: sviluppo piano, distendere, sviluppo, lunghezza sviluppata, tolleranza di piega, detrazione di piega, tabella delle pieghe, linea di piega, dxf per il laser, taglio laser, lamiera, flangia di base, flangia di spigolo, flangia, flangia a taglio obliquo, flangia a profilo, orlo, orlo a goccia, orlo arrotolato, gradino, piega da schizzo, chiusura d'angolo, converti in lamiera, flangia curva, foro con flangia, piega, raggio di piega, fattore k, spessore, calibro, scarico, scarico di piega, canale, staffa, involucro, scatola, lamiera piegata
from: 0455ba8d
---

I pezzi di lamiera iniziano con una **Flangia di base** (oppure con un solido sottile che si converte: vedere sotto). Imposta la lamiera per tutto il pezzo: il suo **spessore**, il **raggio di piega interno**, il **fattore K** e, se se ne ha uno, la propria **tabella delle pieghe**. Tutto ciò che viene piegato dopo usa questi valori, così il pezzo resta un'unica lamiera che si può distendere.

La lamiera è costruita dal kernel a mesh di PartCraft (vedere [Il kernel a mesh](topic:solid-kernels)): le pieghe sono disegnate come piccole facce piane, quindi il solido e il suo volume sono un po' approssimati. Lo **sviluppo piano non viene misurato da quelle facce**: le sue lunghezze vengono dai numeri della lamiera e dalla tolleranza di piega. Il complemento Solidi esatti non costruisce lamiera; un pezzo con esso viene costruito dal kernel a mesh.

Tutti i comandi sono sotto {{ui:Altro}} nel gruppo Feature, nell'elenco Lamiera.

## Partire da una flangia di base

1. Creare uno schizzo. Usare un **profilo chiuso** per una piastra piana (un rettangolo, oppure un qualunque contorno chiuso con fori). Usare **una sola catena aperta di linee** per una lamiera piegata, come una L, una U o una Z disegnate come vista di spigolo della lamiera.
2. Selezionare lo schizzo nella cronologia delle funzioni.
3. Scegliere {{ui:Flangia di base}}.

Nel pannello a destra:

- **Spessore (mm)** è il calibro della lamiera.
- **Raggio di piega (mm)** è il raggio interno di ogni piega. Un raggio sotto il 2 % dello spessore viene disegnato come 2 % nel solido; lo sviluppo usa il raggio che si imposta.
- **Fattore K** dice dove sta lo strato neutro all'interno della lamiera, da 0 (la faccia interna) a 0,5 (il centro). 0,44 è il valore di partenza; la propria officina o il fornitore del materiale possono dare il proprio.
- **Profondità (mm)** è di quanto un profilo piegato si estende fuori dal piano dello schizzo. Una piastra la ignora.
- **Spessore fuori dalle pieghe**: per impostazione predefinita lo spessore va sul lato interno della prima piega, quindi le linee disegnate sono l'esterno del canale.

## Tabelle delle pieghe

Sotto {{ui:Tabella delle pieghe}} nel pannello Flangia di base o Converti, incollare i valori della propria officina, una riga per linea: **spessore, raggio interno, angolo di piega, valore**. Dire se il valore è una **tolleranza** di piega, una **detrazione** di piega oppure il **fattore K** per quella piega, poi premere {{ui:Usa queste righe}}. PartCraft non ha una tabella propria. Le righe vengono salvate nel pezzo.

- Una piega usa le righe per il proprio spessore e raggio. Tra due angoli della tabella, il valore viene preso in linea retta.
- Una piega senza riga (un altro raggio, oppure un angolo fuori dalle righe) usa il fattore K. La funzione e lo sviluppo piano lo dicono entrambi.
- Una detrazione non può essere data per 180° o più. Lì usare una tolleranza o un fattore K.

## Flangia di spigolo

1. Cliccare uno spigolo della lamiera: uno spigolo rettilineo o circolare, su una faccia della lamiera (la piana, il lato di una flangia, oppure il lato di una flangia di base piegata).
2. Scegliere {{ui:Flangia di spigolo}}. Senza uno spigolo scelto, PartCraft aspetta che se ne clicchi uno; {{key:Esc}} annulla.

- **Angolo (°)** da 1 a 180. **Lunghezza (mm)** è il lato dritto dopo la piega.
- **Piega dall'altro lato** la piega dall'altra faccia.
- **Scostamento all'inizio** e **Scostamento alla fine** accorciano una flangia dritta da ciascuna estremità dello spigolo. **Scarico di piega** taglia una fessura accanto a un'estremità scostata; la sua profondità è il raggio di piega più lo spessore.

### Su uno spigolo curvo

Una flangia su uno spigolo circolare (intorno a un disco, un'estremità arrotondata o un foro) percorre l'intero spigolo. Il metallo non può piegarsi lungo una curva senza allungarsi o accorciarsi, quindi il suo piano è **una stima** misurata radialmente con la stessa tolleranza di piega. PartCraft lo dice sulla funzione e sotto il piano. Tagliare un pezzo di prova prima di tagliarne molti.

## Flangia a taglio obliquo

Scegliere due o più spigoli che si uniscono tra loro su una faccia (Shift+clic, oppure cliccarli uno dopo l'altro dopo aver scelto {{ui:Flangia a taglio obliquo}}), e impostare angolo, lunghezza e **spazio**. Le estremità sono tagliate **squadrate rispetto alla lamiera**, come un grezzo piano viene tagliato dal laser: in un angolo esterno le flange si chiudono sulle loro facce interne e resta aperta una piccola V all'esterno. In un angolo interno le due flange condividono anche un quadretto del grezzo, quindi ciascuna si ferma sulla propria diagonale.

## Flangia a profilo

Disegnare la sezione come **una sola catena aperta di linee** in uno schizzo: X esce dallo spigolo, Y va verso la faccia su cui si è scelto lo spigolo, e la catena inizia vicino all'origine dello schizzo. Scegliere uno spigolo e scegliere {{ui:Flangia a profilo}}. Ogni angolo diventa una piega. La **prima linea è misurata dalla fine della sua piega** (come la Lunghezza di una flangia di spigolo); ogni angolo successivo è misurato fino allo spigolo vivo, come in una flangia di base piegata.

## Orlo

Scegliere uno spigolo rettilineo e scegliere {{ui:Orlo}}:

- **Chiuso**: ripiegato piatto all'indietro. Lo sviluppo usa un raggio di 0; il solido mantiene uno spazio del 2 % dello spessore perché i due strati restino separati.
- **Aperto**: 180° con lo spazio che si imposta tra gli strati.
- **A goccia**: oltre 180° con il proprio raggio, con un lato che torna indietro; un lato che entrerebbe nella lamiera viene rifiutato, con il più lungo che entra.
- **Arrotolato**: un rotolo con il proprio raggio e angolo, senza lato.

## Piega da schizzo e gradino

Disegnare **una linea** in uno schizzo su una faccia della lamiera, poi scegliere {{ui:Piega da schizzo}} oppure {{ui:Gradino}}.

- Una **piega da schizzo** ha la linea disegnata nel suo mezzo e attraversa tutta quella parte piana. Il lato lontano da ciò che la regge si piega (sulla prima piastra, il lato più piccolo). {{ui:Sposta l'altro lato}} li scambia. Le flange sul lato che si piega la seguono. Il metallo viene mantenuto, quindi il contorno piano non cambia.
- Un **gradino** sono due pieghe: la prima inizia dalla linea, la seconda torna indietro. **Scostamento** si misura da una faccia prima del gradino alla stessa faccia dopo, e deve essere almeno (2 × raggio + spessore) × (1 − cos angolo).

La lamiera deve avere lati dritti per tutta la larghezza di una piega. Un foro o un intaglio al suo interno viene rifiutato: tagliarlo dopo la piega, oppure spostare la linea.

## Chiusura d'angolo

Con due **flange di spigolo a 90°** su spigoli squadrati tra loro, scegliere {{ui:Chiusura d'angolo}}: la prima copre la seconda, la seconda copre la prima, oppure entrambe si fermano dove si incontrano le loro facce interne. Si allungano solo i lati, quindi resta una piccola apertura alla base dell'angolo. Per altri angoli usare una flangia a taglio obliquo.

## Convertire un solido sottile

Per un solido fatto in altro modo (una L estrusa, una staffa svuotata, un pezzo da un file): cliccare la faccia piana da cui si vuole vedere lo sviluppo e scegliere {{ui:Converti in lamiera}}. Il solido deve avere **uno spessore unico**, fatto di facce piane e pieghe. PartCraft trova lo spessore e le pieghe; il solido stesso non viene modificato.

- Una piega arrotondata viene distesa con il proprio raggio interno.
- Un angolo **vivo** resta vivo nel solido; lo sviluppo lo tratta come una piega con il raggio nel pannello.
- Una forma che si chiude su sé stessa (un tubo, una scatola con ogni lato unito) non può essere distesa: prima tagliare una fessura lungo un angolo.

Dopo la conversione si possono aggiungere flange e orli.

## Distendere

Ogni pannello di lamiera termina con **Sviluppo piano**. Premere {{ui:Stendi piana}}:

- Un'anteprima mostra il grezzo, con la linea centrale di ogni piega tratteggiata (un arco per una flangia curva).
- **Dimensione** e **Area** sono quelle del grezzo.
- Ogni piega è elencata con la sua direzione (**su** oppure **giù**), angolo, raggio interno, tolleranza e, sotto i 180°, detrazione.

Una piega aggiunge la propria **tolleranza di piega** allo sviluppo: angolo (in radianti) × (raggio interno + fattore K × spessore), oppure il valore della propria tabella. Quindi una piega di 90° su una lamiera di 2 mm con raggio 2 mm e fattore K 0,44 aggiunge 4,524 mm.

Fori, tagli e scarichi compaiono nello sviluppo ovunque si trovino, comprese le flange e le flangie di base piegate. I fori tondi squadrati rispetto alla lamiera restano cerchi veri. Un foro o un taglio **attraverso una piega** diventa molti brevi tratti rettilinei, vicini alla curva vera ma non esatti.

Se i pezzi piani si sovrappongono, lo sviluppo lo dice: quel grezzo non può essere tagliato come un solo pezzo.

{{ui:Salva DXF}} e {{ui:Salva DXF 2000}} salvano lo sviluppo in millimetri: il contorno sul layer **OUTLINE**, le linee di piega su **BEND** (tratteggiate) e una nota come "SU 90° R2" su **BEND_NOTES**. {{ui:Disponi su lastre…}} ne dispone molti (vedere [Disporre pezzi piani sulle lastre](topic:nest-flat-parts)). Un disegno può mostrare lo sviluppo come vista (vedere [Disegni](topic:drawing-pdf)).

:::note
Verificare il fattore K o la tabella delle pieghe con la propria officina prima di tagliare: la lunghezza dello sviluppo dipende da essi, e varia con il materiale, lo spessore e l'attrezzatura.
:::

## Non ancora implementato

Utensili di formatura (feritoie, ammaccature), pieghe a loft, flange aggiunte sul lato di una flangia curva, orli su spigoli curvi, forme di scarico diverse da quelle rettangolari, e distendere una piega scelta nella vista 3D.

## Messaggi

- **La lamiera richiede prima una flangia di base**: spostare la funzione sotto una flangia di base, oppure convertire prima un solido.
- **Quello spigolo non è su una parte piana della lamiera**: scegliere uno spigolo di una faccia della lamiera. Un solido fatto in altro modo richiede prima Converti in lamiera.
- **La lamiera deve avere lati dritti per tutta la piega**: un foro, un intaglio o un angolo cade dentro la piega.
- **Nessuna faccia giace dietro quella scelta** oppure **troppo spesso per essere preso come lamiera**: scegliere una delle facce grandi di un solido sottile.
- **La tabella delle pieghe non ha una riga per…**: quella piega usa il fattore K.
