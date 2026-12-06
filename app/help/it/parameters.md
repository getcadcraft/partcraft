---
title: Pilotare un pezzo con parametri
summary: Dare un nome alle misure che contano (larghezza, spessore, misura della vite), collegare ogni numero di una funzione o una quota di schizzo a esse con =, e cambiare l'intero pezzo da una sola tabella.
keywords: parametri, dove usato, usato da, variabili globali, variabili, equazioni, intento di progetto, quote guida, collegamento, espressione, formula, nomina una quota, valori collegati
from: 4f0a7abc
---

Un parametro è un numero con nome, come `width = 120` o `margin = bolt * 1.5`. Collegare una profondità, il diametro di un foro, il numero di una serie o una quota di schizzo al parametro, e cambiando il parametro si cambiano tutti in un solo passo. È così che si conserva l'intento di progetto nel pezzo invece che nella propria testa.

## Aggiungere parametri

1. Nel pannello destro, cliccare la scheda {{ui:Parametri}}.
2. Sotto **Variabili**, digitare un nome nella casella "nome", per esempio `width`.
3. Digitare il suo valore nella casella successiva, per esempio `120`, e premere {{key:Enter}} (oppure cliccare {{ui:Aggiungi}}).

Un valore può essere un numero o un'espressione di altri parametri: `bolt * 1.5`, `width / 2 - 10`, `if(width > 100, 6, 4)`. La colonna **Valore** mostra il risultato del calcolo. Un nome inizia con una lettera o `_` e ha solo lettere, cifre e `_`; i nomi di funzioni e unità (`sin`, `mm`, `pi`) vengono rifiutati, e lo è anche un ciclo come `a = b` con `b = a`.

## Collegare un numero a un parametro

1. Cliccare una funzione nella cronologia, per esempio "Estrudi1". Le sue impostazioni compaiono nella scheda {{ui:Proprietà}}.
2. In una casella numerica, come **Profondità (mm)**, digitare `=` e un'espressione: `=thick` oppure `=width / 4`.
3. Premere {{key:Enter}}.

La casella ora mostra il risultato, e accanto alla sua etichetta compare un pulsante **ƒ**. Puntarci sopra per vedere l'equazione. Le quote di schizzo funzionano allo stesso modo, sia nell'elenco **Quote di schizzo** di una funzione sia nella casella della quota di uno schizzo aperto (fare doppio clic su una quota, digitare `=width`, premere {{key:Enter}}).

Numeri che si possono collegare: profondità di estrusione, angolo di rotazione, diametro del foro, profondità e misure di svasatura, numero di una serie, spaziatura e angolo, raggio di raccordo, distanza di smusso, spessore di parete del guscio, ogni quota di schizzo, e le misure delle funzioni più recenti (seconda profondità, rastremazione, svasatura a cono, distanza del piano di riferimento, angolo di sformo e altre).

## Cambiare un parametro

Nella scheda {{ui:Parametri}}, digitare un nuovo valore o una nuova espressione nella colonna **Espressione** e premere {{key:Enter}}. Tutto ciò che è collegato cambia e il pezzo si ricostruisce, come un solo passo: {{key:Mod+Z}} lo annulla.

Per cambiare un numero dall'altro lato, vedere [Equazioni nei due sensi](topic:equations-two-way).

## Vedere dove è usato un parametro

Sotto ogni parametro nella scheda {{ui:Parametri}}, una riga dice cosa lo usa:

- i numeri che pilota, come **Estrudi1 profondità** o **Schizzo1 D2 (distanza)**. Cliccarne uno per selezionare la sua funzione e mostrarne le proprietà;
- i numeri che pilota **attraverso** altri parametri, come **Foro1 diametro (tramite h, d)** quando `d = h + 2` e `h = w / 2`;
- i **parametri** le cui espressioni lo usano, le **configurazioni** che lo impostano, e gli **script** che lo leggono (vedere [Scrivere ed eseguire script](topic:craftscript)).

"Non ancora usato." significa che nulla lo usa: si può eliminare senza chiedere.

## Scollegare, rinominare, eliminare

- **Scollegare un numero:** cliccare il suo pulsante **ƒ**, oppure {{ui:Scollega}} nell'elenco **Equazioni**. Mantiene il valore attuale e nessun parametro lo cambia più.
- **Rinominare un parametro:** digitare un nuovo nome nella sua casella **Nome**. Ogni espressione che lo usa viene riscritta.
- **Eliminare un parametro:** cliccare × sulla sua riga. Se qualcosa lo usa, PartCraft chiede se prima scrivere il suo valore attuale in quelle espressioni.
- **Eliminare una funzione** toglie le equazioni dei suoi numeri; la barra di stato dice quali.

:::note
I parametri sono salvati nel file `.partcraft.json` (come versione 3 del file). Un pezzo senza parametri viene salvato esattamente come prima.
:::

## Espressioni

| Scrivere | Significa |
|---|---|
| `120`, `12.5`, `1e3` | un numero (millimetri, oppure gradi per un angolo) |
| `2in`, `1ft`, `3"`, `1.5cm`, `0.2m` | una lunghezza in altre unità, convertita in millimetri |
| `30deg`, `0.5rad` | un angolo, convertito in gradi |
| `+ - * / %` e `^` | aritmetica; `^` è una potenza, `-2^2` è −4 |
| `sin cos tan asin acos atan atan2` | trigonometria in gradi |
| `sqrt pow exp ln log abs sign` | altre funzioni |
| `ceil floor int round(x, digits) min max` | arrotondamenti e limiti |
| `if(test, a, b)` con `< <= > >= == !=` | una scelta: `if(bolt >= 16, 6, 8)` |
| `pi` | 3,14159… |

I nomi distinguono maiuscole e minuscole: `Width` e `width` sono due parametri.

## Dichiarare ciò che il pezzo deve rispettare

Sotto le equazioni, l'elenco **Aspettative** contiene condizioni sul pezzo costruito: una misura, il volume, l'area, la massa, la parete più sottile, o il numero di pezzi separati. Scegliere la grandezza e un confronto (`<`, `<=`, `>`, `>=`, `=` o `tra`), digitare un numero o un'espressione dei propri parametri (`width + 20`), e scegliere Aggiungi.

Dopo ogni ricostruzione ogni riga mostra un segno di spunta con il valore misurato, oppure, quando non è rispettata, ciò che ci si aspettava e ciò che dà il pezzo: "Attesa dimensione x <= 120, è 150". Un pezzo che non rispetta un'aspettativa si costruisce comunque; la mancanza compare anche nell'elenco dei Problemi, e il comando `check` nella riga di comando lo segnala come errore.

- Dimensioni, parete e volume sono in millimetri, l'area in millimetri quadrati, la massa in grammi. La massa richiede un materiale con una densità; senza uno la riga dice "non misurata", che non è né un fallimento né un segno di spunta.
- La parete è lo spessore minimo trovato con raggi attraverso il solido, quindi un blocco pieno dà la sua dimensione più piccola. Su un pezzo grande può richiedere un momento per essere misurata; viene misurata solo quando un'aspettativa lo chiede.
- `=` ammette una differenza di un milionesimo del numero, a meno che non si dia una tolleranza nello script (`within 0.5`).
- Con la barra di riavvolgimento sopra la fine, le aspettative vengono verificate sul pezzo come costruito fino alla barra, e l'elenco lo dice.
- Le aspettative vengono salvate nel pezzo e nel suo script (righe `expect`, vedere [Script e riga di comando](topic:scripts-and-cli)).

## Completamento dei nomi

Ogni casella che accetta un'espressione suggerisce nomi mentre si digita: la colonna **Espressione** e la casella del nuovo parametro, le caselle delle equazioni, le caselle numeriche dei pannelli delle funzioni e la casella della quota di schizzo. Digitare alcune lettere di un nome e sotto la casella si apre un elenco con i parametri (e i loro valori), le funzioni e `pi` che corrispondono. Le lettere devono solo comparire in ordine: `bw` trova `bolt_width`, `cd` trova `cutDepth`. I nomi che iniziano con le proprie lettere, o la cui parola inizia così, vengono per primi.

- {{key:Down}} e {{key:Up}} si muovono nell'elenco (il primo {{key:Down}} lo riapre dopo {{key:Esc}}); {{key:Ctrl}}+{{key:Space}} elenca tutti i nomi.
- {{key:Tab}} prende la corrispondenza migliore, oppure quella su cui ci si è spostati. {{key:Enter}} prende una corrispondenza solo dopo essersi spostati su di essa con le frecce; altrimenti {{key:Enter}} imposta ciò che si è digitato, come sempre.
- {{key:Esc}} chiude l'elenco e lascia la casella com'è; cliccare un nome per sceglierlo. Una funzione viene inserita con la sua parentesi di apertura.
- I numeri non aprono mai l'elenco: `12.5`, `1e3` e `2in` vengono lasciati stare. Il parametro di cui si sta modificando l'espressione non viene proposto, così non può essere fatto usare da sé stesso.

Il completamento propone i nomi che un'espressione può usare: parametri, funzioni e `pi`. Un'espressione non può leggere la misura di una funzione o una misurazione, quindi non vengono elencate; dare alla misura un parametro e usare quello.

Vedere anche [Configurazioni e tabelle di progetto](topic:design-tables) e [Script e riga di comando](topic:scripts-and-cli).
