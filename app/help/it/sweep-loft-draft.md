---
title: Sweep, loft e sformo
summary: Far scorrere un profilo chiuso lungo un percorso di curve di schizzo o spigoli del modello, creare un loft attraverso sezioni su piani diversi, e aggiungere lo sformo alle facce; con le opzioni, i risultati esatti e i messaggi.
keywords: sweep, risalto a sweep, taglio a sweep, tubo, percorso, loft, risalto a loft, fondi sezioni, rigata, sformo, angolo di sformo, facce rastremate, piano neutro, direzione di estrazione, stampaggio
from: 7982963e
---

:::note
**In questa versione** sweep e loft non sono ancora implementati: richiedono un kernel di geometria esatto, che questa versione di PartCraft non ha. [Cosa non è ancora implementato](topic:not-built-yet) dice cosa fare invece; le sezioni Sweep e Loft le descrivono come funzionano con un kernel esatto. **Lo sformo funziona** sulle facce piane: lo costruisce il kernel a mesh, con lo stesso risultato che dà un kernel esatto.
:::

Tutti e tre sono nel menu {{ui:Altro}} del gruppo Feature (vedere [Il kernel a mesh](topic:solid-kernels)). Ciascuno può unire materiale, tagliarlo, mantenere solo la parte in comune (**Interseca**) oppure creare un **Nuovo corpo** (sweep e loft: **Operazione** nel pannello).

## Sweep

Uno sweep sposta un profilo chiuso lungo un percorso: tubi, manici, guide. (Le molle di filo sono una [Bobina](topic:helix-and-coil): uno sweep non può ancora seguire un'elica.)

1. Disegnare il **percorso** in uno schizzo: linee e archi uniti da un'estremità all'altra (oppure usare spigoli del modello, più sotto).
2. Disegnare il **profilo** in un altro schizzo il cui piano passa per un'estremità del percorso, per esempio un cerchio sul piano superiore all'inizio di un percorso disegnato sul piano anteriore.
3. Selezionare lo schizzo del profilo e scegliere {{ui:Altro}}, poi {{ui:Sweep}}. Lo schizzo altro più recente diventa il percorso.

Nel pannello:

| Impostazione | Cosa fa |
|---|---|
| **Percorso** | Spuntare gli schizzi che fanno il percorso (più schizzi si uniscono da un'estremità all'altra in un unico percorso 3D); **Scegli spigoli del modello** aggiunge spigoli del pezzo |
| **Orientamento** | Segue il percorso (predefinito), Frenet, Fisso (le sezioni restano parallele al profilo), Mantieni una direzione, Lungo una curva guida |
| **Scala finale** | Il profilo cresce o si restringe linearmente fino a questa dimensione alla fine (1 = costante) |

Gli angoli vivi nel percorso vengono smussati a onglet. Un cerchio di raggio 5 fatto scorrere lungo una linea di 100 mm è un cilindro di esattamente 2500π mm³; lungo un arco di quarto di raggio 50, un quarto di toro di 625π² mm³.

## Loft

Un loft fonde due o più sezioni su piani diversi.

1. Disegnare ogni sezione nel proprio schizzo (un anello chiuso ciascuno), su piani base, piani di riferimento (vedere [Piani, assi e punti di riferimento](topic:reference-geometry)) o facce.
2. Scegliere {{ui:Altro}}, poi {{ui:Loft}}. Ogni schizzo con un solo anello non usato diventa una sezione, nell'ordine della cronologia.

Il pannello elenca le sezioni in ordine (**Su** le riordina, **Rimuovi** ne toglie una); **Aggiungi uno schizzo** ne aggiunge un'altra, **Scegli una faccia** aggiunge una faccia piana del pezzo. **Rigata** crea facce piane tra le sezioni invece di una fusione liscia. Tra due quadrati, entrambi sono lo stesso tronco di piramide (un quadrato di 40 mm verso un quadrato di 20 mm su 30 mm: esattamente 28000 mm³).

Le sezioni con numeri diversi di lati (un quadrato verso un triangolo) vengono appaiate da OpenCascade, che può torcere le facce laterali; la funzione avverte. Disegnare sezioni con lo stesso numero di lati, partendo da angoli corrispondenti, per il risultato più pulito.

### Guide

Le guide sono curve che i lati del loft devono seguire dalla prima sezione all'ultima, per un rigonfiamento, una vita o una svasatura che si disegna da sé.

1. Disegnare due o più guide: curve aperte (linee, archi, spline) che vanno dalla prima sezione all'ultima e attraversano ogni sezione una volta. Uno schizzo può contenerne più di una: ogni catena separata è una propria guida. Disegnare una guida in modo che incontri davvero ogni sezione: agganciare le sue estremità ai punti delle sezioni.
2. Nel pannello Loft, sotto **Guide**, spuntare gli schizzi che le contengono, oppure cliccare {{ui:Scegli spigoli del modello come guide}} e cliccare spigoli del pezzo (Esc termina).

Con le guide il loft è una superficie di Gordon attraverso le sezioni e le guide (vedere [Superfici attraverso una rete di curve](topic:gordon-surfaces)), chiusa piatta alle due estremità in un solido. Il pannello dice quanto la segue da vicino. Ogni sezione deve allora essere uno schizzo (un punto o una faccia non può accettare una guida), e **Rigata** non si applica. Una guida che manca una sezione di più di 0,01 mm viene rifiutata, con lo scarto.

Verificato: due cerchi (20 mm e 10 mm di diametro, a 40 mm di distanza) con quattro guide rettilinee danno il volume del tronco di cono con uno scarto inferiore allo 0,000002 %; archi che sporgono di 5 mm danno una botte che segue ogni guida entro 0,00001 mm.

## Sformo

Lo sformo inclina le facce perché un pezzo esca da uno stampo.

1. Scegliere {{ui:Altro}}, poi {{ui:Sformo}} (oppure {{key:Shift}}+clic sulle facce prima). Senza nulla scelto si è in modalità di selezione: cliccare ogni faccia da inclinare, poi {{ui:Fine}}.
2. Impostare **Angolo (°)**, il **Piano neutro** (dove le facce mantengono la loro dimensione) e la **Direzione di estrazione** (per impostazione predefinita la normale del piano neutro).

Un angolo positivo inclina la faccia verso l'interno lungo la direzione di estrazione e toglie materiale; uno negativo ne aggiunge. Il piano neutro inizia come Piano superiore. In questa versione si possono sformare solo facce piane: una faccia cilindrica, conica o a forma libera dice "Sformo: in questa versione solo facce piane (lo costruisce il kernel a mesh)." I quattro lati di un blocco di 100 × 100 × 50 sformato di 5° attorno alla sua base diventano un tronco di piramide di esattamente h/3·(a² + b² + ab), con b = a − 2h·tan 5°.

## Messaggi

| Messaggio | Cosa fare |
|---|---|
| "Il piano del profilo deve passare per un'estremità del percorso …" | Spostare lo schizzo del profilo all'inizio (o alla fine) del percorso |
| "Il percorso ha un vuoto: le sue curve non si uniscono da un'estremità all'altra …" | Unire le curve del percorso; in schizzi separati le loro estremità devono incontrarsi esattamente |
| "Una sezione di loft richiede esattamente un anello chiuso" | Dividere lo schizzo, oppure togliere l'anello in più |
| "… non può essere sformata attorno a questo piano neutro …" | La faccia è parallela al piano neutro oppure non lo incontra |
| "Sformo: in questa versione solo facce piane (lo costruisce il kernel a mesh)." | Una faccia scelta è curva. Toglierla; sformare solo facce piane |

:::note
Non ancora implementato: sweep con torsione, sweep a parete sottile e di superficie, guide del loft e tangenza finale, sformo su cilindri, coni e facce a forma libera.
:::
