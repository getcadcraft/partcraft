---
title: Relazioni e quote dello schizzo
summary: Ogni relazione e quota che ha uno schizzo di PartCraft, cosa selezionare per ciascuna, il suo simbolo e come si comporta durante la risoluzione.
keywords: relazioni, vincoli, coincidente, orizzontale, verticale, parallelo, perpendicolare, tangente, uguale, concentrico, punto medio, fissa, distanza, distanza orizzontale, distanza verticale, raggio, diametro, angolo, simboli, glifi
from: de6cf2c6
---

Le relazioni fissano come la geometria si colloca rispetto ad altra geometria. Le quote fissano le misure. Per aggiungere una relazione, selezionare gli elementi con lo strumento Seleziona ({{key:S}}) e scegliere il suo pulsante nel pannello destro; per aggiungere una quota, usare lo strumento Quota ({{key:D}}) oppure i pulsanti delle quote nel pannello destro. Come lavorarci: [Definire completamente uno schizzo](topic:relations-dimensions).

"Curva" qui sotto indica un cerchio o un arco, salvo dove una riga nomina un altro tipo. L'origine conta come un punto.

## Relazioni

| Pulsante | Simbolo | Selezionare | Effetto |
|---|---|---|---|
| {{ui:• Coincidente}} | • (mostrato solo quando selezionato o in difficoltà) | Due punti | I punti si incontrano |
| {{ui:• Coincidente}} | • | Un punto e una linea | Il punto giace sulla linea (o sul suo prolungamento) |
| {{ui:• Coincidente}} | • | Un punto e una curva | Il punto giace sul cerchio o sull'arco |
| {{ui:• Coincidente}} | • | Un punto e un'ellisse, una spline o una conica | Il punto giace su quella curva e può scorrere lungo di essa |
| {{ui:≡ Collineare}} | ≡ | Due linee | Entrambe giacciono su un'unica retta |
| {{ui:H Orizzontale}} | H | Una linea, oppure due punti | La linea è in piano, oppure i due punti sono alla stessa altezza |
| {{ui:V Verticale}} | V | Una linea, oppure due punti | La linea è ritta, oppure i punti sono uno sopra l'altro |
| {{ui:∥ Parallelo}} | ∥ | Due linee | Le linee vanno nello stesso verso |
| {{ui:⊥ Perpendicolare}} | ⊥ | Due linee | Le linee si incontrano ad angolo retto |
| {{ui:T Tangente}} | T | Una linea e una curva | La linea tocca la curva senza attraversarla |
| {{ui:T Tangente}} | T | Due curve | Si toccano, all'esterno o all'interno, come disegnate |
| {{ui:T Tangente}} | T | Una spline, una conica o un arco ellittico e una curva che incontra una delle sue estremità | I due lasciano quella giunzione nella stessa direzione |
| {{ui:T Tangente}} | T | Una linea e un'ellisse intera | La linea tocca l'ellisse |
| {{ui:G2 Curvatura uguale}} | G2 | Due curve che si incontrano da un'estremità all'altra, una delle quali è una spline, una conica o un arco ellittico | Stessa direzione e stessa curvatura nella giunzione |
| {{ui:= Uguale}} | = | Due linee | Stessa lunghezza |
| {{ui:= Uguale}} | = | Due curve | Stesso raggio |
| {{ui:◎ Concentrico}} | ◎ | Due curve | Stesso centro |
| {{ui:◎ Concentrico}} | ◎ | Un punto e una curva | Il punto sta nel centro della curva |
| {{ui:M Punto medio}} | M | Un punto e una linea | Il punto sta a metà della linea |
| {{ui:↔ Simmetrico}} | ↔ | Due punti e una linea | I punti sono immagini speculari rispetto alla linea (Specchio le aggiunge) |
| {{ui:⚓ Fissa}} | ⚓ | Un punto, una linea, una curva o una spline | La tiene esattamente dove si trova ora (una spline: i suoi punti) |

Le linee qui includono le linee di mezzeria. Il disegno aggiunge alcune relazioni da sé: agganciare a un punto lo rende coincidente, agganciare a una curva mette il punto su di essa, le linee quasi in piano o in verticale ricevono H o V, e un rettangolo arriva con i suoi quattro angoli uniti, due H e due V.

**Fissa** è un modo rapido per impedire che qualcosa si muova, ma il pezzo allora non può seguire una modifica di quota altrove. Preferire le quote rispetto all'origine.

## Quote

| Pulsante | Selezionare | Misura | Mostrata come |
|---|---|---|---|
| {{ui:Distanza}} | Una linea | La sua lunghezza | Distanza 40 |
| {{ui:Distanza}} | Due punti | La distanza in linea retta tra di essi | Distanza 40 |
| {{ui:Distanza}} | Un punto e una linea | La distanza dal punto alla linea, squadrata rispetto ad essa | Distanza 40 |
| {{ui:Distanza}} | Due linee parallele | Lo spazio tra di esse | Distanza 40 |
| {{ui:Distanza orizzontale}} | Due punti, oppure una linea | Solo la distanza sinistra-destra | Distanza orizzontale 40 |
| {{ui:Distanza verticale}} | Due punti, oppure una linea | Solo la distanza su-giù | Distanza verticale 40 |
| {{ui:Raggio}} | Un cerchio o un arco | Il suo raggio | Raggio R10 |
| {{ui:Diametro}} | Un cerchio o un arco | Il suo diametro | Diametro ⌀20 |
| {{ui:Angolo}} | Due linee non parallele | L'angolo tra di esse, da 0 a 180 gradi | Angolo 30° |
| {{ui:Raggio maggiore}} | Un'ellisse | Metà del suo asse lungo, dal centro alla fine dell'asse | a 25 |
| {{ui:Raggio minore}} | Un'ellisse | Il suo raggio squadrato rispetto a quell'asse | b 10 |

Con lo strumento Quota, PartCraft sceglie il tipo da ciò che si clicca e da dove si colloca il numero:

| Si clicca | Si ottiene |
|---|---|
| Una linea | La sua lunghezza; per una linea inclinata, orizzontale se il numero va sopra o sotto, verticale se di lato |
| Un cerchio | Diametro |
| Un arco | Raggio |
| Due punti | Distanza; orizzontale o verticale come per una linea inclinata |
| Un punto e una linea | Distanza dal punto alla linea |
| Due linee | Angolo, oppure la distanza se sono parallele |
| Un punto e un cerchio | Niente: "Quegli elementi non possono essere quotati insieme." Quotare invece al punto centrale del cerchio |

**Offset** (mostrato come distanza) è creato dallo strumento Offset: mantiene una linea copiata parallela a quella distanza, oppure un arco o un cerchio copiato concentrico con un raggio più grande o più piccolo di quella quantità. Gli altri pezzi dello stesso offset portano una relazione **O** e seguono l'unica quota di Offset. Vedere [Spline, rifila, offset e altri strumenti di schizzo](topic:sketch-tools).

I valori delle quote sono in millimetri (o gradi), mai negativi. Raggio e diametro devono essere maggiori di zero. Un valore di 0 è ammesso per le distanze: due punti distanti 0 sono coincidenti.

## Come si comporta la risoluzione

- **Movimento minimo.** Quando un valore cambia, il risolutore sposta la geometria il meno possibile. Una linea la cui lunghezza cambia cresce in egual misura a entrambe le estremità se nessuna delle due è vincolata.
- **Nessun ribaltamento.** Le distanze da un punto a una linea, le distanze orizzontali e verticali, gli angoli e le tangenze ricordano da quale lato sono state fatte. Cambiare un valore non ribalta mai la geometria dall'altro lato.
- **I conflitti lasciano le cose come stanno.** Se le relazioni si contraddicono, lo schizzo resta esattamente com'era e quelle in conflitto diventano rosse.
- **Relazioni ridondanti** (implicate da altre) vengono indicate nella barra di stato ("è già implicita. Eliminarla.") e la funzione viene comunque costruita, con un avviso.
- **Giunzioni tangenti.** Dove un arco di raccordo incontra le sue linee in un punto finale condiviso, la tangenza viene risolta in una forma che resta ben definita lì, così i raccordi di schizzo non risultano sovra-definiti.

## Quote di riferimento (guidate)

Una quota di riferimento mostra una misura e non vincola nulla. Il suo numero è tra parentesi, e segue la geometria.

- Una quota che si aggiunge con lo strumento {{ui:Quota}} e che altre relazioni fissano già viene aggiunta come riferimento da sola, e la barra di stato lo dice.
- Nell'elenco nel pannello destro, **Rendi di riferimento** trasforma una quota guida in una di riferimento. **Rendi guida** la riporta indietro. Il comando viene rifiutato mentre sovra-definirebbe lo schizzo.
- Un'equazione non può pilotare una quota di riferimento.

## Non ancora disponibile

Relazioni coradiali e di foratura; quote ordinate e di lunghezza d'arco; equazioni tra quote.
