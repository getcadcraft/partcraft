---
title: Disegnare il primo schizzo
summary: Aprire uno schizzo su un piano o su una faccia piana, disegnare linee, rettangoli, cerchi, archi, punti e linee di mezzeria, raccordare un angolo, selezionare, trascinare ed eliminare.
keywords: schizzo, disegno, linea, rettangolo, cerchio, arco, punto, linea di mezzeria, costruzione, raccordo, raccordo di schizzo, arrotonda angolo, aggancio, seleziona, finestra, trascina, profilo
from: 81c705a7
---

Ogni solido inizia come uno schizzo: un disegno piano su un piano. Questa guida copre gli strumenti di disegno. Fissare lo schizzo con relazioni e quote è in [Definire completamente uno schizzo](topic:relations-dimensions).

## Avviare uno schizzo

Si può schizzare su un piano base o su una qualunque faccia piana del pezzo.

1. Scegliere dove schizzare:
   - un piano base: cliccare **Piano anteriore**, **Piano superiore** o **Piano destro** nella cronologia, oppure cliccare il piano nella vista;
   - una faccia piana: cliccare la faccia nella vista. L'intera faccia si evidenzia.
2. Scegliere {{ui:Schizzo}} nella barra degli strumenti oppure premere {{key:S}}. (Con una faccia scelta si può anche scegliere {{ui:Schizzo su questa faccia}} nel pannello destro; con un piano, {{ui:Schizzo su di esso}}.)

La vista si gira perpendicolare al piano, gli strumenti di schizzo compaiono nella barra degli strumenti e lo strumento Linea è pronto. Se si preme {{ui:Schizzo}} senza aver scelto nulla, compaiono i piani base e la barra di stato dice "Clicca un piano o una faccia piana su cui schizzare. Esc si ferma."

:::note
Una faccia curva non può ospitare uno schizzo: "Quella faccia è curva. Scegliere una faccia piana o un piano su cui schizzare."
:::

**Uno schizzo su una faccia segue quella faccia.** Se la faccia è stata creata da uno spigolo di schizzo o dalla fine di un'estrusione, il nuovo schizzo si sposta quando la funzione cambia (una tasca più profonda porta con sé lo schizzo sul suo fondo). Se il pannello dice che la faccia è "Fissa dove è stata scelta", lo schizzo resta dove si trova ora la faccia.

## Gli strumenti di disegno

Ogni strumento ha un pulsante nella barra degli strumenti e un tasto. Scegliere di nuovo lo stesso pulsante, premere {{key:S}}, oppure premere {{key:Esc}} per tornare a Seleziona.

| Strumento | Tasto | Come si disegna |
|---|---|---|
| {{ui:Linea}} | {{key:L}} | Cliccare l'inizio, poi cliccare ogni punto successivo. Le linee si concatenano da un'estremità all'altra. Terminare la catena con {{key:Esc}}, {{key:Enter}}, un clic destro o un doppio clic. Cliccare un punto esistente la termina anche |
| {{ui:Rettangolo}} | {{key:R}} | Cliccare un angolo, poi l'angolo opposto. Si ottengono quattro linee unite agli angoli, due orizzontali e due verticali |
| {{ui:Cerchio}} | {{key:C}} | Cliccare il centro, poi un punto sul cerchio |
| {{ui:Arco}} | {{key:A}} | Cliccare il centro, poi l'inizio, poi la fine. L'arco va nel verso in cui si muove il puntatore attorno al centro |
| {{ui:Punto}} | {{key:P}} | Cliccare. Un punto da solo segna un centro di foro per {{ui:Foro}} |
| {{ui:Linea di mezzeria}} | {{key:N}} | Come una linea, un segmento alla volta. Disegnata tratteggiata; è geometria di costruzione, usata come asse di rotazione o riferimento |
| {{ui:Raccordo}} | {{key:F}} | Cliccare un angolo dove si incontrano due linee, digitare il raggio, premere {{key:Enter}} |
| {{ui:Spline}} | {{key:B}} | Cliccare i punti per cui passa la curva; {{key:Enter}} termina, un clic sul primo punto la chiude. Vedere [Spline, rifila, offset e altri strumenti di schizzo](topic:sketch-tools) |
| {{ui:Rifila}} | {{key:T}} | Cliccare il pezzo di una curva da togliere, fino ai incroci più vicini |
| {{ui:Quota}} | {{key:D}} | Vedere [Definire completamente uno schizzo](topic:relations-dimensions) |

Mentre si disegna, una piccola casella accanto al puntatore mostra la lunghezza, la misura, il diametro o il raggio.

### Digitare la misura mentre si disegna

Dopo il primo clic di una linea, un rettangolo, un cerchio o un arco, si può digitare la misura invece di cliccarla. Digitare un numero apre la casella accanto al puntatore con quel numero dentro:

| Strumento | Caselle ({{key:Tab}} passa alla successiva) | Cosa succede con {{key:Enter}} |
|---|---|---|
| {{ui:Linea}}, {{ui:Linea di mezzeria}} | Lunghezza, poi Angolo (°) dall'asse X dello schizzo | La linea viene disegnata di quella lunghezza, verso il puntatore oppure all'angolo digitato; la catena prosegue dalla sua fine |
| {{ui:Rettangolo}} | Larghezza, poi Altezza | Il rettangolo viene disegnato dal primo angolo verso il puntatore; una misura che non si è digitata viene dal puntatore |
| {{ui:Cerchio}} | Diametro | Il cerchio viene disegnato a quel diametro |
| {{ui:Arco}} | Raggio dopo il centro, poi Angolo dell'arco (°) dopo l'inizio | L'inizio è a quella distanza dal centro; poi l'arco prosegue per quell'angolo, nel verso in cui si è mosso il puntatore |

Ogni misura digitata diventa una **quota guida** nello stesso passo, così lo schizzo esce quotato: {{key:Mod+Z}} toglie la forma e le sue quote insieme. Cliccare invece di premere {{key:Enter}} mantiene ciò che si è digitato e prende il resto dal clic. {{key:Esc}} chiude la casella e torna al puntatore.

Per disattivarlo, in {{ui:Impostazioni}} › {{ui:PartCraft}} › **Quota mentre si disegna**, se si vuole disegnare solo con i clic. Vedere [Impostazioni di PartCraft](topic:settings).

{{ui:Altro}}, alla fine degli strumenti di schizzo, contiene la spline a punti di controllo, Estendi, Offset, Specchio, Poligono, Asola, Ellisse, Arco ellittico, Arco tangente, Conica, Testo, le serie di schizzo collegate e Proietta spigolo: vedere [Spline, rifila, offset e altri strumenti di schizzo](topic:sketch-tools), [Ellissi, coniche, archi tangenti e spline](topic:sketch-curves) e [Testo in uno schizzo](topic:sketch-text).

### Agganci

L'aggancio aggiunge relazioni da sé, così lo schizzo resta unito quando si sposta:

- Su un **punto finale o sull'origine**, compare un piccolo quadrato. Il nuovo punto diventa coincidente con esso.
- Su una **linea, un cerchio o un arco**, compare una piccola croce. Il nuovo punto viene messo su quella curva.
- Una linea entro 3 gradi dall'orizzontale o dalla verticale si aggancia ad essa e riceve una relazione orizzontale o verticale. L'etichetta mostra "H" oppure "V".

Per evitare un aggancio, ingrandire così da cliccare più lontano dal punto o dalla curva.

## Raccordare un angolo

1. Premere {{key:F}} oppure scegliere {{ui:Raccordo}}.
2. Cliccare il punto d'angolo dove si incontrano due linee.
3. Si apre una casella con un raggio suggerito. Digitare il raggio e premere {{key:Enter}}.

Entrambe le linee vengono rifilate e unite da un arco tangente con una quota di raggio. Messaggi che si possono vedere: "Un raccordo richiede un angolo dove si incontrano esattamente due linee." e "Quel raggio è troppo grande per queste linee."

:::tip
Un raccordo di schizzo arrotonda un angolo del profilo, quindi l'estrusione ottiene spigoli verticali arrotondati. Per arrotondare gli spigoli del solido stesso (per esempio i bordi superiori di una piastra), usare invece la funzione {{ui:Raccordo}} sul pezzo: vedere [Arrotondare, smussare e svuotare](topic:fillet-chamfer-shell). Nello schizzo, il Raccordo della barra degli strumenti è lo strumento di schizzo; sul pezzo, è la funzione.
:::

## Geometria di costruzione

Le linee, i cerchi e gli archi di costruzione sono tratteggiati e grigi. Guidano lo schizzo ma non fanno parte del profilo che viene estruso o fatto ruotare.

1. Selezionare le linee, i cerchi o gli archi.
2. Premere {{key:Q}} oppure scegliere {{ui:Costruzione}}. Premerlo di nuovo per riportarli a normali.

## Selezionare, trascinare ed eliminare

Premere {{key:S}} (oppure {{key:Esc}} finché nessuno strumento è attivo) per Seleziona.

- Cliccare un punto, una linea, un cerchio, un arco, un simbolo di relazione o una quota per selezionarlo. {{key:Shift}}+clic aggiunge alla selezione oppure toglie. Su Windows e Linux {{key:Ctrl}}+clic fa lo stesso; su Mac, ⌘+clic.
- Trascinare sullo spazio vuoto per disegnare una finestra: tutto ciò che sta completamente dentro viene selezionato.
- Trascinare un punto o una linea per spostarli. Il risolutore mantiene ogni relazione e quota mentre si muove, quindi si muove solo la geometria libera. Trascinare il bordo di un cerchio per cambiarne il raggio.
- Trascinare il numero di una quota per spostarne l'etichetta.
- Premere {{key:Delete}} o {{key:Backspace}}, oppure scegliere {{ui:Elimina}} nel pannello destro, per eliminare la selezione. Eliminare geometria elimina le relazioni su di essa.

## Zoom e spostamento nello schizzo

- Girare la rotellina per ingrandire nel punto del puntatore.
- Trascinare con il pulsante centrale o destro per spostare.
- {{ui:Adatta}} nella barra degli strumenti o nel pannello destro adatta lo schizzo alla vista. In uno schizzo il tasto {{key:F}} è lo strumento Raccordo, non Adatta.

## Chiudere lo schizzo

Scegliere {{ui:Esci}} nella barra degli strumenti oppure {{ui:Esci dallo schizzo}} nel pannello destro, oppure premere {{key:Esc}} finché lo schizzo si chiude. Ogni {{key:Esc}} annulla prima ciò che è in corso, poi torna a Seleziona, poi cancella la selezione, e quello successivo chiude lo schizzo.

Lo schizzo resta selezionato, quindi la prossima {{ui:Estrudi}} o {{ui:Rivoluzione}} lo usa.

## Che cosa rende buono un profilo

{{ui:Estrudi}} e {{ui:Rivoluzione}} usano **ogni anello chiuso** delle linee, dei cerchi, degli archi e delle spline solidi (non di costruzione) dello schizzo. Gli anelli dentro altri anelli diventano fori.

- Ogni estremità deve incontrare esattamente un'altra estremità. "Il profilo è aperto: un'estremità in (12.5, 40) non è unita a nulla." indica il punto.
- Nessun tre estremità possono incontrarsi in un solo punto: "Il profilo si ramifica in (0, 20): più di due estremità si incontrano lì."
- I punti e la geometria di costruzione vengono ignorati dal profilo.

Avanti: [Definire completamente uno schizzo con relazioni e quote](topic:relations-dimensions).

## Uno schizzo da una foto

**Funzioni › Altro › Schizzo da una foto…** (oppure il gruppo Schizzo nella barra multifunzione dell'Albero degli elementi) traccia la foto di un pezzo piano su un fondo semplice — il suo contorno e i suoi fori — oppure un disegno a penna, in uno schizzo di linee, archi e cerchi. Indicare una lunghezza (la larghezza, l'altezza o il lato più lungo) perché lo schizzo abbia la misura giusta, controllare ciò che ha trovato nell'anteprima, e scegliere **Crea lo schizzo**; può anche estruderlo, nello stesso passo di annullamento. Viene tracciato su questo computer. I raggi d'angolo tornano entro circa il 5 %, i dettagli di uno o due pixel si perdono, e una foto scattata inclinata o con ombre sul pezzo non viene raddrizzata: fotografare il pezzo di fronte, con luce uniforme.
