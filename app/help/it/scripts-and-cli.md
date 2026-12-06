---
title: Script e riga di comando
summary: Il formato script di PartCraft (.pcscript) che scrive un intero pezzo come testo leggibile, e lo strumento a riga di comando partcraft che costruisce, modifica, riavvolge e verifica i pezzi senza lo schermo.
keywords: script, pcscript, testo, riga di comando, cli, terminale, batch, automatizzare, verifica, lint, costruire, esportare, controllo di versione, differenza, script parametrico
from: 00a20ec0
---

Modellare con cura è più questione di disciplina che di pulsanti. Un pezzo scritto come testo può essere letto, rivisto, confrontato riga per riga e ricostruito da uno script. PartCraft funziona in entrambi i sensi: ogni pezzo può essere scritto come script, e uno script costruisce il pezzo.

## Nell'app

Nella scheda {{ui:Parametri}}, sotto **Script**:

- {{ui:Salva come script}} scarica il pezzo aperto come `<nome>.pcscript`.
- {{ui:Apri script}} costruisce un pezzo da un file `.pcscript`. Un errore viene segnalato con il suo numero di riga e non viene sostituito nulla.

## Il formato script

```
pcscript 1
part "Bracket"
  resolution 64

param width = 120
  note Plate width
param thick = 8
param bolt = 8.5
param margin = bolt * 1.5

sketch Plate
  on top
  point a 0, 0
  point b 120, 0
  point c 120, 60
  point d 0, 60
  line bottom a b
  line right b c
  line top c d
  line left d a
  coincident a O
  horizontal bottom
  horizontal top
  vertical left
  vertical right
  distance bottom = width
  distance left 60

extrude Base
  sketch Plate
  depth = thick

sketch HoleCentres
  on face Base end
  point h1 12, 12
  hdistance O h1 = margin
  vdistance O h1 = margin

hole Bolts
  sketch HoleCentres
  d = bolt
  through
```

Le regole:

- Una riga che inizia nella prima colonna apre un'istruzione: `pcscript`, `part`, `param`, un tipo di funzione (`sketch`, `extrude`, `revolve`, `hole`, `lpattern`, `cpattern`, `mirror`, `fillet`, `chamfer`, `shell`, `import` e i tipi più recenti) seguito dal suo nome, oppure `rollback <funzione>`.
- Le righe rientrate sono le impostazioni dell'istruzione sopra. Un'impostazione da sola (`through`, `reverse`, `suppressed`) vuol dire sì.
- Un'impostazione numerica è un numero, oppure `=` e un'espressione, che crea un'equazione: `depth = thick`.
- In uno schizzo: `on` nomina il piano (`front`, `top`, `right`, `face Base end`, `face Revolve1 side l3`); la geometria è `point <nome> x, y`, `line <nome> <punto> <punto>`, `circle <nome> <centro> <raggio>`, `arc <nome> <centro> <inizio> <fine>` (antiorario) oppure `spline <nome> fit|control <punti>`; le relazioni sono il loro tipo e i nomi che uniscono (`O` è l'origine); una quota termina con il suo valore oppure con `= espressione`.
- Le impostazioni facoltative di una riga di geometria o di relazione vanno tra parentesi quadre alla fine, separate da `;`: `[construction]`, `[side -1; label 5, 3]`.
- `expect` dichiara ciò che il pezzo costruito deve rispettare, nella prima colonna dopo le funzioni: `expect size x <= 120`, `expect volume between 39000, 41000`, `expect wall >= 1.2`, `expect bodies = 1`. Le misure sono `volume` (mm³), `area` (mm²), `size x`, `size y`, `size z` e `wall` (mm), `mass` (g, richiede un materiale) e `bodies`. I confronti sono `<`, `<=`, `>`, `>=`, `=` (aggiungere `within 0.5` per ammettere una differenza) e `between a, b`. Il lato destro è un numero o un'espressione dei parametri: `expect size x <= width + 20`. Una riga `note` rientrata spiega il perché. Una misura sconosciuta è un errore con il suo numero di riga. Vedere [Pilotare un pezzo con parametri](topic:parameters).
- `#` inizia un commento (a inizio riga o dopo uno spazio). I nomi con spazi vanno tra "virgolette doppie".
- Gli ID delle funzioni contano da f1 nell'ordine in cui sono scritte. I riferimenti a spigoli e facce li usano, per esempio `edge f2.side:l3 f2.end [at 50, 0, 10]`.
- Le impostazioni per cui il formato non ha parole vengono scritte `json` seguito da un valore; vengono rilette così come sono.

Salvato dall'app, lo script include ogni impostazione, quindi si apre come lo stesso pezzo. Un solido STEP importato viene scritto dentro lo script dall'app, e come file `.step` separato indicato da `step-file` dalla riga di comando.

## Lo strumento a riga di comando

Lo strumento gira su un computer con Node.js 24, da una copia del codice sorgente di CadCraft: `node tools/partcraft-cli/partcraft.mjs <comando>`. È uno strumento per sviluppatori e usa gli stessi moduli dell'app. I pezzi sono file `.partcraft.json` oppure script `.pcscript`.

| Comando | Cosa fa |
|---|---|
| `info <pezzo>` | Funzioni, parametri, barra di riavvolgimento, il volume e la dimensione del solido costruito, e ogni riga `expect` rispettata o no |
| `params <pezzo>` | Ogni parametro ed equazione con il suo valore |
| `set <pezzo> width=150 Base.depth==thick` | In avanti: cambia parametri, collega numeri (`==` oppure un'espressione), imposta numeri semplici |
| `drive <pezzo> Base.depth=12` | All'indietro: risolve il parametro dietro un numero pilotato (`--prefer width` ne sceglie uno) |
| `build <pezzo> --out x.step` | Scrive `.step`, `.stl`, `.3mf`, `.json`, `.pcscript` oppure una macro (`.swb`) |
| `build <pezzo> --table sizes.csv --out-dir sizes` | Un file per ogni riga di una tabella di progetto |
| `variants <pezzo> --out-dir d` oppure `--zip f.zip` | Ogni configurazione come STEP, IFC, DWG e un'anteprima, una tabella delle varianti e un elemento di libreria (`--only "A,B"`, `--formats step,ifc,dwg,preview`, `--no-item`); vedere [Creare un pacchetto di varianti](topic:variant-pack) |
| `script <in.pcscript> -o part.json` | Da script a pezzo |
| `to-script <pezzo> -o part.pcscript` | Da pezzo a script |
| `rollback <pezzo> [<funzione>]`, `forward <pezzo> [--end]` | Spostano la barra di riavvolgimento nel file |
| `check <pezzo> [--strict]` | Il controllo di disciplina (sotto), incluse le righe `expect` del pezzo |

`build` accetta anche `--set nome=valore` (solo per questa costruzione) e `--upto <funzione>`. Ogni comando accetta `--json`. Codici di uscita: 0 tutto bene, 1 è stato trovato un problema, 2 il comando è stato digitato male. Uno script non viene mai riscritto sul posto: usare `-o` per salvare una copia modificata.

## Il controllo

`check` segnala ciò che rende un pezzo difficile da cambiare in seguito:

| Risultato | Conta come |
|---|---|
| Uno schizzo sovra-definito (relazioni in conflitto o ripetute) | errore |
| Una funzione che non si costruisce | errore |
| Un parametro o un'equazione con un errore, oppure parametri che si usano a vicenda | errore |
| Una riga `expect` che il pezzo costruito non rispetta, con il valore misurato (una misura che non si può fare, come la massa senza materiale, non è un risultato) | errore |
| Uno schizzo sotto-definito, con i suoi gradi di libertà | avviso |
| Numeri digitati direttamente nelle funzioni e nelle quote che nessun parametro pilota | avviso |
| Un parametro che nulla usa | avviso |
| Una funzione soppressa; la barra di riavvolgimento non alla fine | avviso |

`--strict` trasforma ogni avviso in errore, così uno script di costruzione può rifiutare un pezzo che non è completamente pilotato.

:::note
L'output della macro `.swb` è per il modellatore di pezzi che usa la maggior parte delle officine: eseguito dentro quel programma, costruisce lì il pezzo. Non è stato eseguito in quel programma qui (non è disponibile sui nostri server), quindi consideratelo non provato.
:::
