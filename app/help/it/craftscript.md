---
title: Scrivere ed eseguire script (area di lavoro Script)
summary: L'area di lavoro Script passo dopo passo: scrivere uno script CraftScript o Lua, eseguirlo con F5, leggere la console, conservare i risultati nelle variabili per lo script successivo, mostrare mesh, campi e grafici, fermare un'esecuzione, e salvare gli script con il pezzo.
keywords: script, scripting, script mentre si modella, estrai, secondo schermo, secondo monitor, param, params, parametri negli script, CraftScript, Lua, codice, programma, editor, console, REPL, riga di comando, esegui, F5, esegui selezione, ferma, variabili, area di lavoro, grafico, campo, mesh, legenda, sotto-finestra, analisi, automazione, matrice, numerico, script mentre si modella
from: 9d927f68
---

**Anteprima.** Lo scripting è nuovo in PartCraft 0.3 ed è un'anteprima: il linguaggio, la libreria e il modo in cui gli script vengono salvati possono ancora cambiare, e gli script scritti ora potrebbero richiedere piccole modifiche in seguito. Segnalare ciò che non funziona.

L'area di lavoro Script esegue i propri calcoli accanto al pezzo: piccole somme, analisi complete, oppure gli script della [libreria di analisi](topic:craftscript-library). Gli script sono scritti in **CraftScript** (un linguaggio a matrici molto simile a MATLAB, vedere [Il linguaggio CraftScript](topic:craftscript-language)) oppure in **Lua** (vedere [Script in Lua](topic:craftscript-lua)) o **Python** (vedere [Script in Python](topic:craftscript-python)).

Scegliere **Script** nella casella **Area di lavoro** nella barra degli strumenti, dopo File, Modifica e Vista. Il pezzo non viene modificato. Il pannello destro diventa il pannello degli script (più largo del solito; trascinarne il bordo per cambiarlo, oppure spostarlo su un secondo schermo con il suo menu {{ui:⋯}}, vedere [Disporre i pannelli](common:arrange-panels)).

## Scrivere script mentre si modella

Non occorre lasciare l'area di lavoro Progettazione per scrivere uno script. In Progettazione, la scheda {{ui:Script}} del pannello destro contiene lo stesso editor, la stessa console, le stesse variabili e la stessa libreria, con gli stessi script. La cronologia delle funzioni e la vista continuano a funzionare: cliccare una funzione per selezionarla, fare doppio clic su uno schizzo per modificarlo, ruotare la vista, poi tornare alla scheda {{ui:Script}} e premere {{key:F5}}.

Ciò che uno script **mostra** (mesh, campi, grafici, tabelle) non viene disegnato sopra il modello in Progettazione: la console lo dice, e l'area di lavoro Script mostra tutto quando si passa ad essa.

{{ui:Estrai}}, accanto a {{ui:Esegui}}, sposta l'intero pannello in una finestra propria, per esempio su un secondo schermo, così l'editor e la vista completa stanno affiancati. {{ui:Rimetti a posto}} lo riancora. Vedere [Disporre i pannelli](common:arrange-panels).

## Eseguire il primo script

1. Scrivere nell'editor, per esempio:

   ```
   x = linspace(0, 2*pi, 50);
   y = sin(x);
   plot(x, y, 'title', 'Un seno')
   disp(max(y))
   ```

2. Premere {{key:F5}} (oppure {{ui:Esegui}}). La console sotto l'editor mostra ciò che lo script ha stampato, e "Fatto in … s". Il grafico compare nelle **visualizzazioni secondarie** lungo il fondo della vista 3D.
3. Una riga senza punto e virgola stampa il suo valore, come in MATLAB: `a = 3` stampa `a = 3`; `a = 3;` non stampa nulla.
4. Per eseguire solo una parte dello script, selezionare le righe e premere {{key:Mod+Enter}} ({{ui:Selezione}}). Senza nulla selezionato esegue la riga su cui si trova il cursore.
5. La riga in fondo alla console (dopo `>>`) esegue un'istruzione alla volta quando si preme {{key:Enter}}. {{key:Up}} e {{key:Down}} richiamano le righe precedenti.

## Trovare, ripiegare e completare

- **Trova e sostituisci.** Premere {{key:Mod+F}} (oppure {{key:Mod+H}} per sostituire anche). Si apre una barra sopra il codice: digitare ciò che si cerca; le corrispondenze si evidenziano e il conteggio dice dove si è. I pulsanti accanto alla casella fanno corrispondere le maiuscole (**Aa**), cercano solo parole intere (**W**) e usano un'espressione regolare (**.\***; nella sostituzione, `$1` rimette ciò che ha trovato il primo gruppo). {{ui:Sostituisci}} sostituisce la corrispondenza corrente, {{ui:Tutti}} sostituisce ogni corrispondenza come un unico passo di {{key:Mod+Z}}.
- **Ripiegamento.** Cliccare il ▾ accanto al numero di riga, oppure premere {{key:Mod+Shift+[}} con il cursore su una riga `function`, `if`, `for`, `while`, `switch` o `try` (Lua: `function`, `do`, `if`, `repeat`), per nascondere le sue righe interne; la riga indica quante sono. ▸ oppure {{key:Mod+Shift+]}} le riapre. Il ripiegamento nasconde solo le righe: Esegui, Salva, la copia e i numeri di riga contano comunque ogni riga, e scrivere su una riga ripiegata la apre prima.
- **Completamenti.** Digitare due lettere di un nome, oppure premere {{key:Mod+Space}}: una lista mostra le variabili che si hanno, le funzioni del linguaggio (con i loro argomenti), le parole chiave e i nomi già presenti nello script. Scegliere con le frecce e premere {{key:Enter}} oppure {{key:Tab}}.

## Quando qualcosa va storto

- Un errore indica il problema e la sua riga: la riga diventa rossa nell'editor, e **Riga n** nella console ci porta lì.
- Un ciclo che non finisce mai: premere {{ui:Ferma}} (barra degli strumenti o pannello). Lo script si ferma subito; le variabili mantengono i valori che avevano prima di quell'esecuzione.
- Ogni esecuzione ha anche un limite di passi (2 miliardi per impostazione predefinita; modificarlo in **Opzioni di esecuzione** nel pannello). Un'esecuzione che lo supera si ferma con un messaggio.

## Le variabili passano da uno script all'altro

Ogni variabile di primo livello creata da uno script finisce nella scheda **Variabili** (nome, tipo, dimensione, valore più piccolo e più grande) e resta lì per lo script successivo, in qualunque linguaggio. È così che una mesh viene creata da uno script, risolta dal successivo e tracciata da un terzo.

- Cliccare una variabile per mostrarla: mesh, campi e modelli nella vista 3D, array come tabella (più un grafico a linee per un vettore o una mappa di colori per una matrice) nelle visualizzazioni secondarie.
- {{ui:Salva come JSON}}, {{ui:Salva come CSV}} (una tabella di numeri) e {{ui:Salva come HDF5}} la scaricano; {{ui:Elimina}} la rimuove; {{ui:Cancella tutto}} svuota lo spazio di lavoro.
- Spuntare **Salva le variabili con il pezzo** per conservarle nel file del pezzo (fino a 32 MB; quelle più grandi restano solo per questa sessione). Quando si apre un pezzo del genere, il pannello propone di caricarle.

## Mesh, campi e grafici

- `show(m)` disegna una mesh; `show(f)` colora un campo sulla sua mesh con una legenda. La lista **Mostrati** in alto a sinistra della vista nasconde ({{ui:occhio}}) o rimuove ciascun elemento, e nasconde o mostra il pezzo stesso. Sotto la legenda digitare un intervallo (**Da**, **a**) oppure premere {{ui:Automatico}}; un campo vettoriale o di tensione offre anche quale componente mostrare.
- `show(f, 'deform', u, 'scale', 50)` disegna la mesh spostata da un campo di spostamento `u`, ingrandito 50 volte (senza `scale`, circa l'8 % della dimensione del modello).
- Cliccare una mesh mostrata: il nodo più vicino, l'elemento e i valori del campo in quel punto compaiono nelle visualizzazioni secondarie (**Selezionato**).
- `plot`, `imagesc` e `table` mettono un grafico a linee, una mappa di colori di un array 2D o una tabella nelle visualizzazioni secondarie. Un grafico con lo stesso `'id'` (o titolo) di uno precedente lo sostituisce, così un ciclo può aggiornare un solo grafico di convergenza; `'append', true` aggiunge una curva. {{ui:Pulisci}} svuota le visualizzazioni secondarie; la freccia le ripiega.
- Con due o più grafici, {{ui:Affiancati}} li mostra tutti insieme (i sei più recenti); cliccando la scheda di una tabella o di un'immagine, quella torna a mostrarsi da sola.
- Ogni grafico ha sotto {{ui:PNG}}, {{ui:SVG}} e {{ui:CSV}}. PNG e SVG lo stampano su bianco con i colori della carta, a prescindere dal tema (PNG 1600 × 1000 pixel; SVG scala senza sfocare); CSV contiene i suoi numeri con ogni cifra: una colonna di x e una colonna per curva quando le curve condividono x, altrimenti una riga per punto con il nome della curva.
- {{key:F}} oppure {{ui:Adatta}} adatta la vista a ciò che è mostrato.

## File

- {{ui:Apri}} nel gruppo Script (o trascinare file sulla vista o sul pannello): i file `.craft`, `.lua` e `.py` si aprono come nuovi script (non vengono eseguiti); i file di dati (STL, OBJ, CSV, JSON, NPY, HDF5) vengono caricati nelle variabili con il nome del file.
- {{ui:Salva}} nel gruppo Script scarica lo script corrente come file.
- {{ui:Nuovo}} nel gruppo Script (oppure {{ui:+}} accanto alle schede) avvia un altro script. Fare doppio clic su una scheda per rinominarla; il suo {{ui:×}} la rimuove (ed è annullabile).

## Leggere i parametri del pezzo

Uno script legge i parametri del pezzo (vedere [Guidare un pezzo con parametri](topic:parameters)) per nome:

```
w = param('width');     % il valore di un parametro, in mm (o gradi, o un numero semplice)
p = params();           % tutti, come struttura: p.width, p.height
```

In Lua e Python sono `cs.param('width')` e `cs.params()`. Gli script leggono soltanto i parametri: cambiarli nella scheda {{ui:Parametri}}. Sotto la scheda dello script, una riga elenca i parametri che legge con `param('…')`, e segna quelli che il pezzo non ha; la scheda {{ui:Parametri}} elenca lo script sotto ciascuno di essi. Un nome costruito durante l'esecuzione dello script, come `param(name)`, non viene elencato.

## Gli script sono salvati nel pezzo

Ogni script nelle schede viene conservato nel pezzo, quindi {{ui:Salva}} nel gruppo File lo salva con esso, e le modifiche agli script possono essere annullate. Aprire un pezzo **non esegue mai i suoi script**: la console dice quanti ne contiene, e vengono eseguiti solo quando si preme Esegui. Un pezzo di qualcun altro può contenere qualsiasi script: leggerlo prima di eseguirlo. Gli script vengono eseguiti in background su questo computer, senza accesso alla rete, e non possono toccare la pagina.

## Esempi da copiare

Gli esempi della libreria (example_cantilever, example_capacitor, example_channel) sono anche su [github.com/getcadcraft/examples](https://github.com/getcadcraft/examples), ciascuno con ciò che dovrebbe stampare e un'immagine dell'esecuzione finita, insieme a routine LISP per CadCraft e ricette per la riga di comando.

## Collegamenti

- [Il linguaggio CraftScript](topic:craftscript-language)
- [Script in Lua](topic:craftscript-lua)
- [Script in Python](topic:craftscript-python)
- [La libreria di analisi](topic:craftscript-library)
- [Scrivere un'analisi propria](topic:craftscript-own-analysis)
