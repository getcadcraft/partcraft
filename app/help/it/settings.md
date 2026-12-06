---
title: Impostazioni di PartCraft
summary: Scegliere quale pulsante del mouse ruota la vista, far ruotare e spostare il pezzo con lo scorrimento del trackpad, attivare o disattivare le relazioni automatiche durante lo schizzo, e impostare quanti thread usano i risolutori della simulazione.
keywords: impostazioni, preferenze, opzioni, mouse, tasto centrale, pulsante della rotellina, orbita, ruota, trackpad, touchpad, scorrimento, scorri, pizzico, relazioni, vincoli, vincolo automatico, relazioni automatiche, aggancio, coincidente, thread, thread del solutore, core, processori, multithread, risoluzione più rapida, parallelo, cerca impostazioni, trova un'impostazione
from: 54c9fc66
---

Aprire {{ui:Impostazioni}} con l'ingranaggio nella barra dell'app oppure con {{key:Mod+,}}. La prima scheda, {{ui:PartCraft}}, contiene le impostazioni proprie di questa app; {{ui:Generali}} contiene quelle che condividono tutte le app di CadCraft (tema, barra degli strumenti, pannelli). Le impostazioni di PartCraft esistono solo nell'app: si cambiano qui, e questo browser le ricorda. {{ui:Ripristina le impostazioni di PartCraft}} riporta tutto all'inizio.

## Ruotare la vista

- **Pulsante sinistro** (l'impostazione iniziale): trascinare con il pulsante sinistro per ruotare il pezzo; trascinare con il pulsante destro o centrale per spostarlo.
- **Pulsante centrale**: premere la rotellina e trascinare per ruotare il pezzo; tenere premuto {{key:Shift}} (oppure {{key:Ctrl}}, oppure ⌘) con il pulsante centrale, oppure trascinare con il pulsante destro, per spostare. Il pulsante sinistro si limita a scegliere facce, spigoli e piani, quindi un clic che si muove un poco non ruota mai il pezzo. Molti programmi CAD funzionano così.

La rotellina ingrandisce comunque nel punto del puntatore. In uno schizzo, i pulsanti destro e centrale spostano come prima.

## Scorrimento: rotellina del mouse o trackpad

- **Rileva automaticamente** (l'impostazione iniziale): PartCraft osserva lo scorrimento. Lo scorrimento laterale o fine, come lo invia un trackpad, ruota il pezzo; le tacche intere della rotellina ingrandiscono.
- **Rotellina del mouse**: lo scorrimento ingrandisce sempre verso il puntatore.
- **Trackpad**: scorrere con due dita per ruotare il pezzo, tenere premuto {{key:Shift}} e scorrere per spostarlo, pizzicare per ingrandire. In uno schizzo, lo scorrimento a due dita sposta lo schizzo.

Un pizzico ingrandisce in ogni scelta. Se "Rileva automaticamente" indovina male per il proprio mouse o trackpad, scegliere quello che si ha. Altro in [Trackpad, tocco e schermi piccoli](topic:trackpad-and-touch).

## Schizzare: aggiungere relazioni mentre si disegna

**Aggiungi relazioni mentre si disegna** (attivo all'inizio): un clic che si aggancia a un punto rende il nuovo punto coincidente con esso, un clic su una curva mette il punto su quella curva, e una linea disegnata quasi in piano o in verticale diventa orizzontale o verticale. Vedere [Relazioni e quote](topic:relations-dimensions).

Disattivarlo quando si vuole collocare geometria vicino ad altra geometria senza legarla ad essa. Il puntatore si aggancia ancora a punti e curve, ma nulla viene unito: le linee disegnate in una catena non condividono le estremità, quindi un trascinamento può separarle. Aggiungere da sé le relazioni che si vogliono dal pannello destro. Un profilo chiuso viene ancora estruso quando le sue estremità si toccano.

:::note
L'impostazione cambia solo ciò che il nuovo disegno aggiunge. Le relazioni già presenti in uno schizzo restano, e lo strumento Raccordo continua a creare il suo arco tangente e il suo raggio.
:::

## Schizzare: quotare mentre si disegna

**Quota mentre si disegna** (attivo all'inizio): mentre si disegna una linea, un rettangolo, un cerchio o un arco, digitare un numero riempie la casella della misura accanto al puntatore ({{key:Tab}} va alla casella successiva) e {{key:Enter}} disegna la forma a quella misura, con una quota guida per ogni misura digitata. Disattivato: digitare un numero mentre si disegna non fa nulla, e le forme si disegnano solo con i clic. Vedere [Digitare la misura mentre si disegna](topic:sketch-basics#type-the-size-as-you-draw).

## Indicatore d'angolo

Cosa compare nell'angolo della vista 3D: **Cubo di vista** (l'impostazione iniziale; in alto a destra — cliccare una faccia, uno spigolo o un angolo per guardare da lì, trascinarlo per ruotare l'orbita, trascinare il suo anello della bussola per ruotare il modello), **Icona degli assi** (un piccolo indicatore X, Y, Z in basso a sinistra che ruota con la vista: X rosso, Y verde, Z blu) oppure **Nessuno**. Nessuno dei due compare mentre si schizza o sul foglio di disegno. Vedere [Il cubo di vista](topic:view-cube).

## Thread del solutore

Quanti thread possono usare i risolutori della simulazione. **Automatico** (l'impostazione iniziale) ne usa uno in meno dei processori logici del computer (al massimo 16), così la pagina resta reattiva mentre uno studio si risolve; oppure scegliere un numero. Gli studi voxel grandi, l'instabilità, lo sforzo nel tempo e il flusso si risolvono più in fretta su più thread (circa 2× su 4 thread per 80.000 cubi nelle nostre misure, di più su un computer inattivo); i modelli sotto circa 20.000 incognite restano su un thread, perché avviare i thread costa più di quanto fanno risparmiare. Una soluzione con thread dà la stessa risposta di un thread (a meno di arrotondamenti: le somme vengono fatte in un ordine diverso). I risultati di ogni studio elencano **N thread** oppure **1 thread** con il motivo sotto **Solutore**.

I thread richiedono che la pagina sia **isolata tra origini** (il browser permette ai worker di condividere la memoria solo in quel caso). La pagina del laboratorio lo è; dove non lo è, l'impostazione lo dice ("Questa pagina non è isolata tra origini, quindi i solutori girano su un thread qualunque cosa sia scelta qui.") e ogni risoluzione usa un thread. Tutto il resto funziona allo stesso modo, e le risposte sono le stesse.

Anche gli studi di flusso laminare usano i thread (circa 2,5× su 4 thread per 54.000 celle di fluido, la stessa risposta fino all'ultima cifra). Il risolutore del tetraedro quadratico e il trasferimento di calore girano su un thread: renderli multithread è risultato più lento sul nostro computer di prova (i loro risolutori sono limitati dalla velocità della memoria e da un passo che non può essere diviso).

### Sul proprio server web

Se si esegue PartCraft dal proprio server, funziona così come viene servito. Per i thread del solutore, far inviare al server due intestazioni con la pagina di PartCraft:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Su Apache, nel file `.htaccess` della cartella (richiede mod_headers):

```
Header set Cross-Origin-Opener-Policy "same-origin"
Header set Cross-Origin-Embedder-Policy "require-corp"
```

Su nginx, nel `location` che serve PartCraft:

```
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header Cross-Origin-Embedder-Policy "require-corp" always;
```

Ricaricare la pagina: Impostazioni › Thread del solutore offre allora **Automatico** con il numero di processori del computer. La seconda intestazione fa rifiutare al browser qualunque cosa la pagina carichi da un altro sito che non lo consenta, il che va bene per PartCraft da solo (carica tutto dalla propria cartella).

## Cercare nelle impostazioni

Digitare nella casella **Cerca impostazioni** in cima a {{ui:Impostazioni}} (oppure premere {{key:Ctrl+F}} mentre Impostazioni è aperto) per trovare un'impostazione senza sapere in quale scheda o sezione si trova. La ricerca guarda il nome dell'impostazione, il suo testo di aiuto e il nome della sezione in cui si trova, su entrambe le schede. Ogni parola digitata restringe l'elenco; una sezione il cui nome corrisponde mostra tutto ciò che contiene. Mentre si cerca, l'elenco delle sezioni si fa da parte e ogni corrispondenza viene mostrata una dopo l'altra, con le parti ripiegate che contengono una corrispondenza aperte. Se nulla corrisponde, Impostazioni dice "Nessuna impostazione corrisponde". Premere {{key:Esc}} per svuotare la casella (premerlo di nuovo per chiudere Impostazioni), oppure scegliere una scheda per tornare alla vista normale.
