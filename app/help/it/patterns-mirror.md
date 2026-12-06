---
title: Funzioni di serie e specchio
summary: Ripetere funzioni in fila con Lineare, attorno a un asse con Circolare, e copiare funzioni o l'intero corpo attraverso un piano con Specchio.
keywords: saltare copie, ometti istanza, lascia fuori la copia, serie, serie lineare, serie circolare, schiera polare, schiera, specchio, simmetrico, copia funzioni, cerchio di fori, seme, specchia corpo
from: 1f71963f
---

Serie e specchi copiano funzioni già costruite. Le copie fanno parte della cronologia: se si modifica l'originale, le copie la seguono.

Ciò che viene copiato è ciò che fa la funzione: una serie di risalti aggiunge materiale, una serie di tagli o di fori ne toglie. Le serie possono essere ripetute e specchiate di nuovo. Anche un solido STEP importato può essere copiato; raccordi, smussi e gusci no.

## Serie lineare

1. Selezionare la funzione da copiare nella cronologia (per esempio un Foro o un Taglio). Se non è selezionato nulla, si usa l'ultima funzione solida.
2. Scegliere {{ui:Lineare}}. Compaiono tre copie distanziate di 20 mm lungo X.
3. Nel pannello destro, impostare:

| Impostazione | Cosa fa | Predefinito |
|---|---|---|
| **Funzioni da copiare** | Spuntare ogni funzione da copiare. Sono elencate solo le funzioni sopra la serie | La funzione selezionata |
| **Direzione** | Asse X, asse Y, asse Z, una linea o una linea di mezzeria di qualunque schizzo precedente, l'asse di una rotazione, oppure uno spigolo scelto | Asse X |
| **Spaziatura (mm)** | Distanza tra vicini | 20 |
| **Quantità** | Numero totale, **compreso l'originale** (da 1 a 1000) | 3 |
| **Inverti direzione** | Le copie vanno nell'altro verso | Disattivato |

### Usare uno spigolo come direzione

1. Cliccare uno spigolo rettilineo del pezzo nella vista. Il pannello destro dice **Spigolo** e mostra la sua lunghezza.
2. Scegliere {{ui:Lineare}}: la serie corre lungo quello spigolo.

Oppure selezionare la serie, scegliere uno spigolo, e scegliere "Spigolo scelto (usa quello scelto ora)" in **Direzione**. Uno spigolo scelto è fisso nello spazio: non segue le modifiche successive. Una linea di schizzo segue il suo schizzo.

## Una seconda direzione (una griglia)

Una serie lineare può ripetersi anche in una seconda direzione. Nel suo pannello, dare a **Seconda direzione: copie** un numero maggiore di 1 (1 significa nessuna). Poi scegliere la **Seconda direzione** (le scelte della prima direzione) e la sua **spaziatura**; una spaziatura negativa va nell'altro verso. Una griglia 3 x 2 ha sei posizioni, compreso l'originale. Le copie sono numerate lungo la prima direzione e poi lungo la seconda: la copia 4 di una griglia 3 x 2 è la prima della seconda riga, e l'elenco di salto qui sotto usa questi numeri. Funziona allo stesso modo sul kernel predefinito e su Solidi esatti; con **Copia corpi** attivo (Solidi esatti) ogni posizione è un nuovo corpo. Una serie con una seconda direzione viene salvata come versione 8 del file, quindi una versione più vecchia di PartCraft lo dice invece di costruire una sola riga; una serie senza di essa resta invariata.

## Serie circolare

1. Selezionare la funzione da copiare (per esempio un foro vicino al bordo di un disco).
2. Scegliere {{ui:Circolare}}. Compaiono sei copie equamente distanziate lungo tutto il giro.
3. Impostare:

| Impostazione | Cosa fa | Predefinito |
|---|---|---|
| **Funzioni da copiare** | Come per la Lineare | La funzione selezionata |
| **Asse** | Asse X, Y o Z, una linea di schizzo, l'asse di una rotazione, oppure uno spigolo scelto | L'asse dell'ultima rotazione se c'è, altrimenti l'asse Y |
| **Angolo (°)** | 360 distribuisce le copie in modo uniforme su tutto il giro. Meno le distribuisce su quell'angolo, prima e ultima alle estremità | 360 |
| **Quantità** | Numero totale, compreso l'originale | 6 |
| **Inverti direzione** | Gira nell'altro verso | Disattivato |

Gli assi del mondo passano per l'origine. Per un disco non centrato sull'origine, usare una linea di mezzeria dello schizzo oppure l'asse di una rotazione.

### Esempio: gli otto fori di bullone di una flangia

1. Far ruotare la flangia (vedere [Far ruotare un pezzo tornito](topic:revolve)) attorno all'asse Y.
2. Schizzare sulla faccia superiore piana della flangia, mettere un punto sulla circonferenza dei bulloni e fare un Foro.
3. Con il Foro selezionato, scegliere {{ui:Circolare}}. L'asse è già "Asse di Rotazione1".
4. Impostare **Quantità** a `8`.

## Saltare singole copie

Una serie Lineare o Circolare può lasciare fuori alcune delle sue copie, per esempio una circonferenza di fori con un foro mancante. Selezionare la serie nella cronologia; il pannello destro ha un gruppo **Salta copie**. Le copie sono numerate da 1: la copia 1 è la prima dopo l'originale, e l'ultima copia è **Quantità** meno 1. L'originale è la funzione stessa e non si può saltare: disattivare invece quella funzione.

Ci sono tre modi per arrivare alla stessa lista:

- **Digitare i numeri** nella casella **Salta copie**: `2, 4-6` salta le copie 2, 4, 5 e 6. Svuotare la casella per riportare ogni copia. Qualcosa che non è un numero o un intervallo viene rifiutato, e il programma lo dice.
- **Spuntare una copia** nell'elenco sotto di essa (**Copia 1**, **Copia 2** …). Spuntata significa saltata. L'elenco è mostrato per serie fino a 61 copie; per di più, digitare i numeri.
- **Cliccare le copie nella vista**: premere il pulsante, poi cliccare una copia nella vista 3D. Quella copia viene saltata e la pagina dice quale. Cliccare l'originale, o qualcosa che non è una copia di questa serie, non cambia nulla e lo dice. Premere di nuovo il pulsante per fermarsi. Per riportare una copia, togliere la spunta nell'elenco.

Cosa succede modificando la serie:

- **Spaziatura, angolo, direzione e inversione**: i numeri restano gli stessi. La copia 3 è ancora la copia 3, nella sua nuova posizione, e una copia saltata lascia uno spazio vuoto.
- **Quantità minore**: l'elenco viene conservato nel file, ma solo i numeri sotto la nuova quantità hanno effetto. Il pannello dice "Conservato per dopo, oltre la quantità" per gli altri. Se si riporta la quantità più alta, le stesse copie vengono di nuovo saltate.
- **Annulla** riporta l'elenco precedente, come ogni altra modifica.

L'elenco di salto funziona allo stesso modo sul kernel a mesh e su Solidi esatti, e viene conservato nel file del pezzo. Un pezzo con un elenco di salto richiede PartCraft 0.13 o successivo: una versione più vecchia rifiuta il file invece di costruire ogni copia. Una macro SolidWorks ricavata dal pezzo costruisce ancora l'intera serie (il rapporto della macro dice quali copie PartCraft salta). Saltare copie di una Serie su percorso non è costruito. (Una serie che copia corpi, che richiede Solidi esatti, prende anch'essa l'elenco; quel caso non è ancora coperto da un controllo.)

## Specchio

1. Selezionare la funzione da specchiare nella cronologia, oppure non selezionare nulla per specchiare **l'intero corpo com'è costruito finora**.
2. Scegliere {{ui:Specchio}}. Specchia attraverso il **Piano destro**.

Per specchiare l'intero corpo attraverso una faccia del pezzo, cliccare prima quella faccia piana, poi scegliere {{ui:Specchio}}. (Cliccare una faccia cancella la selezione della cronologia, quindi questo specchia sempre l'intero corpo.)

Impostazioni nel pannello destro:

- **Specchio**: spuntare **L'intero corpo (com'è costruito finora)**, oppure togliere la spunta e spuntare le funzioni da copiare.
- **Piano dello specchio**: Piano anteriore, Piano superiore, Piano destro, la faccia che usa ora ("Una faccia di Estrudi1" oppure "Un piano fisso"), oppure "La faccia scelta ora". Per specchiare funzioni scelte attraverso una faccia: selezionare lo Specchio nella cronologia, cliccare la faccia nella vista, e scegliere "La faccia scelta ora".

Specchiare l'intero corpo attraverso una faccia raddoppia il pezzo, per esempio una mezza staffa diventa una staffa intera.

## Riempire un contorno con celle

Per ripetere un foro su un'intera area (una griglia di ventilazione, una grata, alleggerimenti), usare invece {{ui:Griglia di celle}} anziché una serie di un solo foro: riempie un contorno con celle, le tiene dentro un margine e le taglia in un solo passo. Vedere [Griglia di celle](topic:cell-grid).

## Messaggi

- "Costruire prima una funzione da copiare." oppure "Costruire prima un solido." Non c'è ancora nulla di solido da copiare.
- "Scegliere le funzioni da copiare." Ogni casella **Funzioni da copiare** è stata svuotata.
- "Estrudi2 non ha alcun solido da copiare." Quella funzione è fallita oppure è soppressa.
- "Raccordo1 modifica gli spigoli o le pareti del corpo; non può essere copiato. Copiare le funzioni che creano solidi (estrusioni, rotazioni, fori, importazioni)." Raccordi, smussi e gusci non possono essere in serie o specchiati; fare prima la serie, poi il raccordo.
- "Non c'è ancora alcun corpo da specchiare."

:::note
Una serie non può seguire una curva di schizzo (usare {{ui:Serie su percorso}}). Anche le serie e gli specchi di schizzo non sono ancora costruiti: disegnare a mano la geometria ripetuta di uno schizzo, oppure con **Aggiungi per coordinate**.
:::
