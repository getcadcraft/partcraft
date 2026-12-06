---
title: Piani, assi e punti di riferimento
summary: Creare piani distanziati da una faccia, inclinati, per tre punti, a metà strada, tangenti a un cilindro, squadrati su uno spigolo o per uno spigolo e un punto; assi; punti a metà degli spigoli, negli incroci e negli angoli dei piani; schizzare su di essi e usarli come assi di rotazione, direzioni di serie e piani di specchio.
keywords: riferimento, tra oggetti, punto medio, punto di intersezione, piano per spigolo e punto, piano di riferimento, piano di lavoro, piano di costruzione, piano di riferimento, piano di offset, piano inclinato, piano medio, piano tangente, asse di riferimento, asse di costruzione, asse di riferimento, punto di riferimento, punto di lavoro, schizzo su piano
from: 878e8039
---

La geometria di riferimento è l'impalcatura su cui si costruiscono le funzioni: un **piano** su cui schizzare dove non c'è una faccia, un **asse** attorno a cui ruotare o fare una serie, un **punto** su cui fermare un'estrusione. Non ha materiale proprio. I piani compaiono nella vista come quadrati chiari, gli assi come linee tratteggiate, i punti come piccole croci; tutti e tre entrano nella cronologia e seguono ciò da cui sono stati creati quando si cambia una misura a monte.

Sono nel menu {{ui:Altro}} del gruppo Feature: {{ui:Piano}}, {{ui:Asse}}, {{ui:Punto}}. Un'**Elica** è anch'essa geometria di riferimento, una curva: vedere [Elica e Bobina](topic:helix-and-coil).

## Creare un piano

1. Cliccare una faccia piana, oppure un piano base nella cronologia, per partire da esso (facoltativo).
2. Scegliere {{ui:Altro}}, poi {{ui:Piano}}. Parte come piano di offset distante il 20 % della dimensione del pezzo da ciò che si è scelto (o dal piano superiore).
3. Nel pannello destro scegliere il **Tipo** e i suoi riferimenti:

| Tipo | Riferimenti | Numeri |
|---|---|---|
| Offset da un piano o una faccia | **Da piano** | **Distanza (mm)**, negativa per l'altro lato |
| Inclinato, per uno spigolo o un asse | **Da piano**, **Ruota attorno a** (un asse del mondo, una funzione asse, oppure uno spigolo rettilineo scelto) | **Angolo (°)** |
| Per tre punti | **Punto 1**, **Punto 2**, **Punto 3** | — |
| Piano medio tra due | **Primo piano**, **Secondo piano** (paralleli: a metà strada; incidenti: il piano che divide a metà l'angolo) | — |
| Tangente a un cilindro | **Cilindro** (una faccia cilindrica), **Punto vicino** (da quale lato) | — |
| Squadrato su uno spigolo, in un punto | **Spigolo**, **In punto** (il piano passa per il punto dello spigolo più vicino ad esso, e anche per il punto) | — |
| Per uno spigolo e un punto | **Spigolo rettilineo** (oppure un asse), **Per punto** | — |
| Squadrato su uno spigolo nel suo punto medio | **Spigolo** (a metà della sua lunghezza, squadrato su di esso in quel punto), oppure senza spigolo **Punto 1** e **Punto 2** (il piano a metà strada tra di essi) | — |

Ogni riferimento ha un pulsante **Scegli**: sceglierlo, poi cliccare nella vista. Uno slot per piano accetta un piano base, un piano di riferimento o una faccia piana; uno slot per punto accetta l'estremità di uno spigolo (cliccare vicino a quell'estremità), una funzione punto, o un punto su una faccia; uno slot per spigolo accetta uno spigolo. {{key:Esc}} annulla una selezione. **Inverti normale** rovescia il piano (verso cui guarda uno schizzo su di esso).

In questa versione uno slot che richiede uno spigolo o una faccia cilindrica (Tangente a un cilindro, e gli slot Spigolo) risponde "non ancora implementato": usare invece punti o un asse.

## Schizzare su un piano

Selezionare il piano (nella cronologia o cliccando il suo quadrato nella vista) e scegliere {{ui:Schizzo}}, oppure **Schizzo su di esso** nel suo pannello. Lo schizzo segue il piano: se si cambia la distanza del piano, lo schizzo e ogni funzione su di esso si spostano.

## Assi e punti

- {{ui:Asse}}: per due punti, l'asse di un cilindro o di un cono, dove si incontrano due piani, lungo uno spigolo rettilineo (oppure l'asse di uno spigolo circolare), o squadrato su una faccia attraverso un punto.
- {{ui:Punto}}: a coordinate, in un vertice o in un punto di schizzo, o al centro di uno spigolo circolare, più i punti "tra oggetti":

| Tipo di punto | Riferimenti |
|---|---|
| A metà di uno spigolo (o tra due punti) | **Spigolo** (a metà della sua lunghezza, anche per archi e curve), oppure senza spigolo **Punto 1** e **Punto 2** |
| Dove uno spigolo o un asse incontra una faccia o un piano | **Spigolo** (rettilineo o curvo) oppure un asse, e **Incontra piano** (un piano o una faccia piana) oppure **Oppure una faccia** (una faccia piana o un cilindro). Un cerchio attraversa un piano due volte e una linea attraversa un cilindro due volte: **L'altro incrocio** prende il secondo |
| Dove si incontrano tre piani | **Primo**, **Secondo** e **Terzo piano** (piani o facce piane) |

Ognuno fallisce con un messaggio semplice quando i suoi riferimenti non vanno bene: una linea parallela al piano, una linea che manca il cilindro, uno spigolo che non raggiunge il piano, tre piani che non si incontrano in un solo punto, un punto sulla linea con cui dovrebbe fissare un piano.

Usarli in altre funzioni:

| Dove | Come |
|---|---|
| Rotazione | **Asse**: scegliere la funzione asse dalla lista (deve giacere nel piano dello schizzo) |
| Serie circolare | **Asse**: la funzione asse |
| Serie lineare | **Direzione**: una funzione asse, oppure un piano (la sua normale) |
| Specchio | **Piano dello specchio**: un piano di riferimento |
| Estrusione | **Fine**: Fino a faccia o piano, Offset da faccia, Fino a vertice (una funzione punto) |
| Sformo | **Piano neutro** |

## Quando un riferimento scompare

Un piano creato da una faccia che non esiste più fallisce con un messaggio che la nomina, come "La faccia su cui poggia non esiste più in Estrudi1." Non viene mai spostato su un'altra faccia. Gli schizzi e le funzioni su di esso sono segnati "non costruiti" finché non si sceglie un nuovo riferimento; il resto del pezzo resta com'era.

:::note
Questa versione costruisce ogni pezzo con il kernel a mesh, che crea piani, assi e punti a partire da piani base, facce piane create da un'Estrusione o una Rotazione, punti di schizzo, coordinate e altre funzioni di riferimento. Tutto ciò che richiede uno spigolo, l'estremità di uno spigolo o una faccia curva richiede un kernel esatto: non ancora implementato in questa versione ("Usa una faccia o uno spigolo del solido, che solo un kernel esatto può trovare: non ancora implementato in questa versione.").
:::
