---
title: Estrudere una sporgenza e tagliarla attraverso
summary: Trasformare uno schizzo in un solido con Estrudi, impostare profondità cieca, a piano medio, fino a una faccia o a due direzioni, uno sformo, o un solo contorno dello schizzo, poi disegnare su una faccia e Tagliare una tasca o un'asola passante.
keywords: inizio offset, inizia da faccia, inizia a distanza, diverse funzioni da uno schizzo, estrudi, sporgenza, sporgenza estrusa, taglio, taglio estruso, tasca, attraverso tutto, cieco, piano medio, inverti, profondità, taglia-estrudi, sporgenza-estrudi, pad, fino alla faccia, fino alla successiva, fino al vertice, offset dalla superficie, direzione 2, due direzioni, sformo durante l'estrusione, svasatura, contorno, regione, contorni selezionati
from: cae1a47f
---

{{ui:Estrudi}} spinge il profilo chiuso di uno schizzo dritto fuori dal suo piano per creare materiale. {{ui:Taglia}} fa lo stesso ma rimuove materiale. Sono la stessa funzione in fondo; si può passare dall'una all'altra più tardi.

## Estrudere una sporgenza

1. Disegnare un profilo chiuso e chiudere lo schizzo (vedere [Disegnare il primo schizzo](topic:sketch-basics)). Resta selezionato.
2. Scegliere {{ui:Estrudi}}.

Compare un solido di 10 mm, "Extrude1" si aggiunge alla cronologia con "Sketch1" rientrato sotto di essa, e la barra di stato dice "Extrude1 aggiunto. Modificarne i numeri a destra."

**Quale schizzo viene usato:** lo schizzo appena chiuso, oppure lo schizzo selezionato nella cronologia. Senza nulla selezionato, PartCraft prende lo schizzo più recente che nessuna funzione usa ancora. Se non ce n'è nessuno: "Creare prima uno schizzo: scegliere un piano, Schizzo, disegnare un profilo chiuso, Esci."

### Impostare profondità e direzione

Nel pannello destro:

| Impostazione | Scelte | Predefinito |
|---|---|---|
| **Operazione** | Sporgenza (aggiunge materiale), Taglio (rimuove materiale), Interseca (mantiene la sovrapposizione), Nuovo corpo (non ancora implementato in questa versione: richiede un kernel esatto) | Sporgenza |
| **Fine** | Cieca (una profondità), Piano medio (in entrambi i sensi), Attraverso tutto, Fino a faccia o piano, Fino alla faccia successiva, Fino al vertice, Offset dalla faccia | Cieca |
| **Profondità (mm)** | Una misura qualsiasi maggiore di zero (mostrata per Cieca e Piano medio) | 10 |
| **Inverti direzione** | Cresce verso l'altro lato del piano dello schizzo (non mostrato per Piano medio) | Disattivato |
| **Inizio** | Dal piano dello schizzo, Offset dal piano dello schizzo, Da una faccia o un piano (vedere sotto) | Dal piano dello schizzo |

Digitare un numero e premere {{key:Enter}} oppure {{key:Tab}}: il pezzo si ricostruisce subito. **Piano medio** mette metà della profondità su ciascun lato dello schizzo.

### Dove inizia

**Inizio** indica da dove comincia la funzione. L'impostazione predefinita, **Dal piano dello schizzo**, parte dallo schizzo. Le altre due permettono di costruire più funzioni da uno schizzo senza disegnare piani di offset aggiuntivi:

- **Offset dal piano dello schizzo**: digitare **Offset di inizio (mm)**. Un numero positivo sposta l'inizio nel verso in cui la funzione procede (una sporgenza cresce lontano dal piano dello schizzo, un taglio entra nel corpo); uno negativo lo sposta indietro. **Inverti direzione** inverte entrambi, la funzione e il verso di un offset positivo.
- **Da una faccia o un piano**: scegliere una faccia piana (Scegli, poi cliccarla) oppure un piano di riferimento. Deve essere parallelo allo schizzo. Se non lo è: "La faccia o il piano da cui parte non è parallelo allo schizzo." L'inizio segue la faccia quando il modello cambia.

Il profilo è quello dello schizzo, soltanto spostato all'inizio. Tutto il resto viene misurato dall'inizio: una profondità **Cieca**, **Piano medio** (centrato sull'inizio), una **Seconda direzione**, **Attraverso tutto**, e le fini fino-a qui sotto. Una fine che sta dietro l'inizio fallisce con lo stesso messaggio "dietro" di prima, per esempio una faccia che l'offset ha già superato. Con **Fino alla faccia successiva**, le facce superate dall'inizio non vengono contate. Una Rivoluzione ha le stesse scelte **Dal piano dello schizzo** e **Offset** (un offset positivo va lungo la normale dello schizzo); non ha l'inizio da faccia. Entrambi i kernel la costruiscono, con o senza i Solidi esatti.

### Fino a una faccia, alla faccia successiva o a un vertice

Queste fini funzionano in ogni versione, con o senza l'add-on Solidi esatti:

- **Fino alla faccia o al piano**: **Fino a** accetta una faccia piana (Scegli, poi cliccarla) oppure un piano di riferimento. Una faccia parallela allo schizzo dà una profondità esatta; una inclinata taglia la fine sulla pendenza. Se la faccia sta dietro lo schizzo: "… Provare Inverti direzione."
- **Fino alla faccia successiva**: si ferma alla prima faccia piana del corpo che l'estrusione incontra, davanti allo schizzo (la faccia su cui poggia lo schizzo non conta). Se quella faccia è curva lo dice: usare una profondità, oppure Fino alla faccia su una faccia piana.
- **Fino al vertice**: si ferma allo stesso livello di un vertice (cliccare vicino alla fine di uno spigolo) oppure di una funzione punto.
- **Offset dalla faccia**: come Fino alla faccia, fermandosi **Offset (mm)** prima di essa (misurato perpendicolarmente alla faccia).

Queste fini funzionano per **Aggiungi** e **Taglia**, e con **Inverti direzione**. Hanno una sola direzione, quindi una seconda direzione non vi si accompagna (la funzione lo dice), e uno sformo non viene costruito con esse. Fino a una faccia curva non è ancora implementato: vedere [Cosa non è ancora implementato](topic:not-built-yet).

### Due direzioni, sformo, un solo contorno

- **Seconda direzione** (Cieca): estrude anche di **Seconda profondità (mm)** dall'altro lato dello schizzo.
- **Sformo (°)**: i fianchi si inclinano verso l'interno man mano che procedono (negativo: verso l'esterno), come uno sformo; una sola direzione. Non è ancora implementato in questa versione (richiede un kernel esatto): lasciarlo a 0.
- **Regioni**: **Scegli regioni**, poi cliccare all'interno dei cicli da estrudere; vengono usate solo quelle regioni (un cerchio dentro un quadrato: cliccare dentro il cerchio per un cilindro, tra i due per una piastra con foro). **Tutti** torna a ogni ciclo.

Sotto queste, **Quote dello schizzo** elenca le quote guida dello schizzo, così si possono cambiare le dimensioni del profilo senza aprire lo schizzo.

:::note
**Attraverso tutto vale solo per i tagli.** Una sporgenza impostata su Attraverso tutto fallisce con "Attraverso tutto è per i tagli. Usare una profondità per una sporgenza." Passare una funzione da Taglio a Sporgenza cambia Attraverso tutto in Cieca per voi.
:::

## Tagliare una tasca

1. Cliccare la faccia piana in cui si vuole tagliare. Si illumina, e il pannello destro dice **Faccia**.
2. Scegliere {{ui:Schizzo su questa faccia}} (oppure {{ui:Schizzo}} nella barra degli strumenti).
3. Disegnare il contorno della tasca, per esempio un rettangolo, e quotarlo.
4. Scegliere {{ui:Esci}}.
5. Scegliere {{ui:Taglia}}. Inizia come **Attraverso tutto**: rimuove materiale per tutto lo spessore del pezzo.
6. Per una tasca, impostare **Fine** su **Cieca (una profondità)** e digitare la **Profondità (mm)**.

Un taglio entra nel materiale, lontano dalla faccia su cui si è disegnato. Se la barra di stato dice "Non c'è nulla da tagliare da quel lato dello schizzo. Provare l'altra direzione.", spuntare **Inverti direzione**.

Uno schizzo sul fondo della tasca segue il fondo: cambiando la profondità della tasca, lo schizzo si sposta con essa.

## Spingere o tirare un'intera faccia

Per far sporgere o sprofondare una faccia non occorre disegnarne il contorno. Cliccare la faccia piana, poi nel pannello destro:

- {{ui:Estrudi da essa}} tira fuori la faccia: PartCraft aggiunge uno schizzo sulla faccia con il suo contorno (i fori nella faccia restano fori) e un'Estrusione di 10 mm.
- {{ui:Taglia in essa}} spinge dentro la faccia: lo stesso schizzo e un Taglio a metà del pezzo.

Sono entrambi un solo passo: {{key:Mod+Z}} toglie insieme lo schizzo e la funzione. La nuova funzione è selezionata, quindi digitare subito un numero e premere {{key:Enter}} per la sua profondità. Il contorno viene copiato come linee e archi fissi: non segue le modifiche successive alla faccia. Se una parte del contorno non può essere copiata (una curva a forma libera), si apre invece lo schizzo con ciò che si è potuto copiare; completarlo, poi scegliere {{ui:Esci}} e {{ui:Estrudi}} oppure {{ui:Taglia}}.

## Profili con isole

Uno schizzo può contenere più cicli chiusi. Cicli affiancati diventano sporgenze (o tagli) separati; un ciclo dentro un altro diventa un foro attraverso la sporgenza. Per esempio, un rettangolo con due cerchi al suo interno si estrude come una piastra con due fori.

Per usare solo alcuni cicli, sceglierli con **Regioni** (sopra); un'altra funzione può usare gli altri cicli dello stesso schizzo.

## Modificarla in seguito

- Cliccare "Extrude1" nella cronologia per riportare le sue impostazioni.
- Fare doppio clic sul suo schizzo (rientrato sotto di essa) per aprire lo schizzo; chiuderlo per ricostruire.
- Vedere [Modificare un pezzo attraverso la sua cronologia](topic:edit-history) per sopprimere, riportare indietro, riordinare ed eliminare.

## Messaggi comuni

| Messaggio | Cosa fare |
|---|---|
| "Lo schizzo non ha un profilo chiuso da estrudere." | Lo schizzo non ha un ciclo chiuso di linee piene. Chiudere le lacune, oppure riportare le linee di costruzione a normali con {{key:Q}} |
| "Il profilo è aperto: un'estremità in (x, y) non è unita a nulla." | Aprire lo schizzo e unire quell'estremità alla linea successiva |
| "Non c'è ancora nulla da tagliare." | Un taglio richiede un solido da tagliare. Creare prima una sporgenza |
| "Dopo questo non resta nulla del pezzo." | Il taglio ha rimosso tutto. Controllarne dimensione e direzione |

Altro in [Risoluzione dei problemi](topic:troubleshooting).
