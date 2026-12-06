---
title: Aggiungere geometria allo schizzo digitando le coordinate
summary: Digitare punti esatti mentre si disegna, oppure nel pannello dello schizzo: coordinate assolute, relative e polari per linee, archi, cerchi, ellissi, coniche e spline.
keywords: coordinate relative, coordinate polari, arco digitato, @, coordinate, input digitato, inserimento da tastiera, inserimento numerico, posizione esatta, x y, coordinate assolute, accessibilità, senza mouse
from: 1586a06c
---

Quando si conoscono i numeri, digitarli è più rapido che fare clic e quotare. **Aggiungi per coordinate** si trova nel pannello destro ogni volta che è aperto uno schizzo. Permette anche di costruire uno schizzo senza alcun puntatore.

Le coordinate sono in millimetri, negli assi dello schizzo: x verso destra e y verso l'alto guardando lo schizzo, con (0, 0) nell'origine (il cerchio rosso con una croce).

## Come digitare un punto

| Si digita | Significa |
|---|---|
| `x, y` o `#x, y` | Quel punto, misurato dall'origine. Uno spazio funziona come la virgola |
| `@dx, dy` | A quella distanza dall'ultimo punto |
| `d<a` | A una distanza `d` dall'origine con un angolo di `a` gradi, in senso antiorario dall'asse X |
| `@d<a` | Lo stesso, dall'ultimo punto |

L'ultimo punto è quello digitato o cliccato prima. Nel modulo, ogni casella conta a partire dalla casella sopra di essa. Quando non si è ancora digitato nulla, è la fine dell'ultima linea o dell'ultimo arco.

## Digitare mentre si disegna

Con uno strumento di disegno scelto, si può digitare un punto dove lo si cliccherebbe.

- Prima del primo punto, digitare un numero, `-`, `@` o `#`: si apre una casella al puntatore. Digitare il punto e premere {{key:Enter}}.
- Dopo il primo punto, un numero apre la casella della dimensione (lunghezza, raggio e così via). Digitare una virgola o `<` al suo interno e viene letto come punto. Digitare `@` apre sempre la casella del punto.
- Un punto digitato esattamente su un punto esistente viene unito ad esso.

Per esempio, con {{ui:Linea}}: digitare `0,0`, poi `@30<0`, poi `@0,20`.

## Aggiungere una forma dal pannello

1. Aprire uno schizzo (vedere [Disegnare il primo schizzo](topic:sketch-basics)).
2. Nel pannello destro, scorrere fino a **Aggiungi per coordinate**.
3. Scegliere la forma in **Aggiungi**.
4. Compilare le caselle:

| Forma | Caselle |
|---|---|
| Linea, Linea di mezzeria | **Da**, **A** |
| Rettangolo | **Angolo**, **Angolo opposto** |
| Cerchio | **Centro**, **Raggio** |
| Punto | **In** |
| Arco per tre punti | **Inizio**, **Passante per**, **Fine** |
| Arco da centro, inizio e ampiezza | **Centro**, **Inizio**, **Angolo di apertura** (un angolo negativo va in senso orario) |
| Arco da inizio, fine e raggio | **Inizio**, **Fine**, **Raggio** |
| Arco tangente | **Fine**: l'arco parte dalla fine dell'ultima linea o dell'ultimo arco |
| Ellisse | **Centro**, **Fine dell'asse maggiore**, **Raggio minore** |
| Conica | **Inizio**, **Apice**, **Fine**, **Rho** (vuoto significa 0,5, cioè una parabola) |
| Spline | **Punti**, separati da punto e virgola: `0,0; @10,5; @10<-30` |

5. Scegliere {{ui:Aggiungi}}, oppure premere {{key:Enter}} in una casella qualsiasi.

La forma compare e la barra di stato indica da dove conterà la prossima `@`. Ogni aggiunta è un passo di annullamento. Una casella che non può essere letta viene indicata nella barra di stato.

## Esempio: contorno di una piastra con asola, digitato

1. Aprire uno schizzo su **Piano anteriore**.
2. **Aggiungi**: Rettangolo. **Angolo**: `-50, -30`. **Angolo opposto**: `50, 30`. {{key:Enter}}.
3. **Aggiungi**: Cerchio. **Centro**: `-30, 0`. **Raggio**: `5`. {{key:Enter}}.
4. **Centro**: `30, 0`. **Raggio**: `5`. {{key:Enter}}.
5. Scegliere {{ui:Esci dallo schizzo}}, poi {{ui:Estrudi}}: una piastra di 100 × 60 con due fori da 10 mm.

## La geometria digitata viene posizionata, non vincolata

Le coordinate digitate mettono la geometria nel punto giusto, ma **non sono relazioni**. Le forme restano blu (sottodefinite) e potrebbero spostarsi se le si trascina o si cambia un'altra quota:

- un rettangolo digitato ha i suoi angoli e le sue relazioni orizzontali e verticali, come uno disegnato, ma nulla lo lega all'origine;
- una linea digitata non ha una relazione orizzontale o verticale, anche se si è digitata una linea orizzontale;
- il centro di un cerchio digitato è libero.

Per rendere lo schizzo completamente definito, aggiungere quote e relazioni in seguito (vedere [Definire completamente uno schizzo](topic:relations-dimensions)). Per esempio, selezionare un angolo del rettangolo e l'origine e scegliere {{ui:• Coincidente}}, oppure quotare i centri dei cerchi dall'origine.

:::note
Senza puntatore si può arrivare fin qui: spostarsi su una riga di piano nella cronologia con {{key:Tab}} e i tasti freccia, premere {{key:Enter}} per selezionarla, premere {{key:S}} per disegnare lo schizzo, aggiungere le forme, e raggiungere **Modifica** accanto a ogni quota e {{ui:Esci dallo schizzo}} con {{key:Tab}}. Selezionare la geometria, e quindi aggiungere relazioni o nuove quote, richiede ancora un clic o un tocco in questa versione.
:::

## Limiti

- I rettangoli, i cerchi e i lati digitati non sono vincolati all'origine. Per questo aggiungere relazioni o quote.
- Una fine digitata esattamente su un punto esistente viene unita ad esso (quando **Aggiungi relazioni mentre si disegna** è attiva nelle Impostazioni). Gli angoli di un rettangolo no.
- Angoli in gradi e lunghezze in millimetri. Somme come `10+5` non vengono lette in queste caselle.
