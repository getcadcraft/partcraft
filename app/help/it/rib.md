---
title: Nervature e rinforzi
summary: Irrigidire un pezzo con una nervatura disegnata come una linea: si riempie dalla linea alle pareti, con uno spessore fissato attraverso il piano dello schizzo, dal lato che si sceglie.
keywords: nervatura, rinforzo, web, irrigidimento, puntone, staffa, supporto d'angolo, parete sottile, rafforzare
from: 39727a81
---

:::note
**Le nervature richiedono il complemento Solidi esatti.** Attivarlo nel menu del kernel nella barra di stato. Il kernel predefinito non mantiene pareti esatte, quindi con esso la riga Nervatura dice "richiede Solidi esatti" e la nervatura viene lasciata fuori; il resto del pezzo viene comunque costruito.
:::

Una **nervatura** (o rinforzo a squadretta) è una parete sottile che irrigidisce un pezzo, come il triangolo nell'angolo interno di una staffa a L. Si disegna solo il suo bordo libero: PartCraft riempie lo spazio tra quella linea e le pareti. Richiede **Solidi esatti** (vedere [Il kernel a mesh](topic:solid-kernels)) e un pezzo con un solo corpo.

## Aggiungere una nervatura

1. Creare un piano attraverso il centro di dove va la nervatura (per una staffa a L profonda 40, un piano 20 davanti al suo schizzo: vedere [Piani, assi e punti di riferimento](topic:reference-geometry)).
2. Schizzare su di esso **una linea** da parete a parete — oppure alcune linee di seguito, da un'estremità all'altra, per un bordo di nervatura piegato. La linea può fermarsi prima delle pareti: le sue estremità vengono prolungate finché non le incontrano.
3. Selezionare lo schizzo e scegliere {{ui:Altro}} › {{ui:Nervatura}}.

La nervatura si riempie dalla linea alle pareti sul lato verso il centro del pezzo, così un rinforzo finisce nell'angolo interno. Se quel lato è aperto e l'altro è chiuso, PartCraft lo rovescia e lo dice.

## Impostazioni

- **Spessore (mm)** è lo spessore della nervatura attraverso il piano dello schizzo. Può essere pilotato da un parametro.
- **Spessore** (la scelta sotto di esso): **Centrato sul piano dello schizzo**, **Davanti al piano** (lungo la sua normale) oppure **Dietro al piano**.
- **Inverti** riempie l'altro lato della linea.

## Messaggi

- **Da questo lato il bordo della nervatura non incontra mai il corpo** — non si chiude nulla nello spazio da quel lato: spuntare o togliere la spunta a **Inverti**, oppure spostare la linea in modo che le pareti la delimitino.
- **Una nervatura richiede una sola catena aperta di linee nel suo schizzo** — lo schizzo ha una forma chiusa, un arco o una spline, oppure linee che non si uniscono da un'estremità all'altra.
- **Il bordo della nervatura passa dentro il corpo in quel punto** — la linea giace dentro il solido; disegnarla nello spazio libero tra le pareti.
