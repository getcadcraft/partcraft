---
title: La schermata di PartCraft
summary: Un giro di ogni barra e pannello: la barra degli strumenti e come cambia, la cronologia, i dati del pezzo, la vista 3D, il pannello delle proprietà e la barra di stato.
keywords: schermo, disposizione, barra degli strumenti, cronologia, albero delle feature, proprietà, pannello, barra di stato, interfaccia, ui, giro, schermo intero
from: b447f8f3
---

La schermata ha cinque parti: la barra degli strumenti in alto, la cronologia a sinistra, la vista 3D al centro, il pannello delle proprietà a destra e la barra di stato lungo il fondo. Sopra tutte c'è la barra dell'app CadCraft.

## La barra dell'app

La sottile barra in cima appartiene al sito CadCraft, non a PartCraft stesso. Mostra il nome dell'app e dove gira, un menu di versione, **Informazioni su PartCraft**, il pulsante di modalità schermo e l'interruttore del tema Carta / Modello.

- **Carta** sono linee scure su un foglio chiaro. **Modello** sono linee chiare su uno sfondo scuro. I colori dello schizzo seguono il tema.
- {{ui:Impostazioni}} (l'ingranaggio, oppure {{key:Mod+,}}) ha una scheda {{ui:PartCraft}}: quale pulsante del mouse ruota la vista, rotellina o trackpad, e le relazioni mentre si schizza. Vedere [Impostazioni di PartCraft](topic:settings).
- Il pulsante di modalità schermo, oppure {{key:Ctrl+Shift+F}}, passa tra normale, schermo intero e schermo intero con le barre nascoste. Con le barre nascoste, spostare il puntatore sul bordo superiore (oppure toccare lì) per farle riapparire. {{key:Esc}} torna al normale. Questo tasto è {{key:Ctrl+Shift+F}} anche su Mac, non ⌘.

## La barra degli strumenti

La barra degli strumenti è raggruppata. {{ui:File}}, {{ui:Modifica}} e {{ui:Vista}} vengono per primi, poi il selettore {{ui:Area di lavoro}}, poi gli strumenti dell'area di lavoro in cui si è: gli strumenti di un'altra area di lavoro non vengono mostrati. In una disposizione con righe di strumenti, File, Modifica, Vista e Area di lavoro sono la prima riga e gli strumenti dell'area di lavoro la seconda. La tabella qui sotto è quella degli strumenti di Progettazione. La barra degli strumenti cambia con ciò che si sta facendo:

| Gruppo | Pulsanti | Mostrato |
|---|---|---|
| File | {{ui:Nuovo}}, {{ui:Apri}}, {{ui:Salva}}, {{ui:Esporta}} (un menu) | Sempre |
| Schizzo | {{ui:Schizzo}} | Quando nessuno schizzo è aperto |
| Schizzo | {{ui:Esci}}, {{ui:Linea}}, {{ui:Rettangolo}}, {{ui:Cerchio}}, {{ui:Arco}}, {{ui:Punto}}, {{ui:Linea di mezzeria}}, {{ui:Raccordo}}, {{ui:Quota}}, {{ui:Costruzione}} | Solo mentre uno schizzo è aperto |
| Feature | {{ui:Estrudi}}, {{ui:Taglia}}, {{ui:Rivoluzione}}, {{ui:Foro}}, {{ui:Lineare}}, {{ui:Circolare}}, {{ui:Specchio}}, {{ui:Raccordo}}, {{ui:Smusso}}, {{ui:Svuota}}, {{ui:Altro}} (un menu: Taglio di rivoluzione, Piano, Asse, Punto, Sweep, Loft, Sformo) | Sul pezzo, non mentre uno schizzo o il disegno è aperto. Raccordo e Smusso funzionano su spigoli rettilinei tra due facce piane; Svuota e Sformo su facce piane. Sweep e Loft non sono ancora implementati in questa versione (richiedono un kernel esatto); cliccarne uno lo dice |
| Feature | {{ui:Fine}} | Solo mentre si scelgono spigoli o facce per un raccordo, uno smusso, uno svuotamento o uno sformo |
| Disegno | {{ui:Disegno}} | Sul pezzo (utilizzabile quando il pezzo ha un solido) |
| Disegno | {{ui:Riferimento}}, {{ui:Riquadro}}, {{ui:Finitura}}, {{ui:Dettaglio}}, {{ui:PDF}}, {{ui:Indietro}} | Solo sul foglio di disegno |
| Assieme | {{ui:Assieme}} | Sul pezzo (utilizzabile quando il pezzo ha un solido) |
| Assieme | {{ui:Aggiungi copia}}, {{ui:Inserisci}}, {{ui:Giunto}}, {{ui:Interferenza}}, {{ui:Modifica parte}}, {{ui:Chiudi}} | Solo in un assieme |
| Assieme | {{ui:Indietro}} | Mentre si modifica un pezzo da un assieme |
| Modifica | {{ui:Annulla}}, {{ui:Ripristina}}, {{ui:Copia}}, {{ui:Incolla}}, {{ui:Altro}} (un menu: Taglia, Copia, Incolla, Incolla sul posto, Duplica, Elimina, Seleziona tutto, Deseleziona tutto) | Sempre; ogni voce agisce sullo schizzo, sulla cronologia o sull'assieme in cui si è |
| Vista | {{ui:Adatta}}, {{ui:Normale a}}, {{ui:Viste}} (un menu: Misura, Proprietà di massa, Sezione, Sformo, Zebra, Curvatura, {{ui:Piani base}}, poi Isometrica, Anteriore, Posteriore, Superiore, Inferiore, Destra, Sinistra) | Sempre |

Passare sopra un pulsante per vedere cosa fa e il suo tasto. Un pulsante in grigio non si può usare in questo momento: per esempio i pulsanti delle feature mentre uno schizzo è aperto, oppure {{ui:Giunto}} prima che l'assieme abbia due pezzi.

Il menu {{ui:Altro}} nel gruppo Modifica elenca ogni azione di modifica con il suo tasto. Su cosa agiscono copia e incolla dipende da dove si è; vedere [Copia, incolla e duplica](topic:copy-paste). Il suggerimento di una voce in grigio dice perché non può agire in questo momento.

Il menu {{ui:Esporta}} contiene {{ui:STL, per la stampa 3D}}, {{ui:3MF, per la stampa 3D}}, {{ui:STEP AP242 (solido esatto)}}, {{ui:STEP AP214 (solido esatto)}}, {{ui:STEP (a facce, kernel a mesh)}}, {{ui:STEP AP214 (a facce, kernel a mesh)}}, {{ui:DXF dello schizzo o della faccia piana}} e {{ui:Disegno (PDF): viste, sezione, dettaglio, GD&T}}. Le voci STEP esatte scrivono le facce tonde sulle loro superfici vere; quelle a facce le scrivono come facce piane sfaccettate.

## La cronologia (a sinistra)

Il pannello a sinistra è la cronologia delle feature del pezzo, l'elenco che PartCraft ricostruisce dall'alto verso il basso.

- L'intestazione è il nome del pezzo ("Part1" finché non lo si rinomina).
- **Piano anteriore**, **Piano superiore** e **Piano destro** vengono per primi. Cliccarne uno per selezionarlo; si evidenzia nella vista.
- Sotto di essi ci sono le proprie feature nell'ordine in cui sono state create. Uno schizzo usato da una feature è rientrato sotto quella feature.
- Un contrassegno all'estremità destra di una riga indica il suo stato:

| Contrassegno | Significato |
|---|---|
| (nessuno) | Costruito, e lo schizzo è completamente definito |
| − | Uno schizzo sotto-definito (può ancora muoversi) |
| + | Uno schizzo sovra-definito |
| ⚠ | Costruito, con un avviso (passare sopra per leggerlo) |
| ⚠ errore | La feature è fallita. Passare sopra per capire perché, oppure cliccarla |
| ⚠ non costruito | La feature richiede un'altra che è fallita o è disattivata |
| off | Soppressa |

- Ogni feature mostra il suo numero principale dopo il nome, come "25 mm" per un'Estrusione o "Ø6.6 passante" per un foro. Fare doppio clic sul numero, oppure premere {{key:F2}} sulla riga, per cambiarlo lì. Vedere [Cambiare le misure](topic:change-sizes).
- Cliccare una feature per modificarla a destra. Fare doppio clic su uno schizzo per aprirlo.
- Quando si riavvolge, nell'elenco compare una riga **Barra di riavvolgimento · vai avanti**. Le feature sotto di essa sono in grigio e non costruite.
- Con una riga selezionata, {{key:Up}} e {{key:Down}} si spostano tra le righe, e {{key:Alt+Up}} / {{key:Alt+Down}} spostano la feature stessa, dove la cronologia lo consente.

In un assieme lo stesso pannello elenca invece **Pezzi** (il primo è contrassegnato "fissato a terra") e **Giunti**.

### Dati del pezzo

Sotto la cronologia, il riquadro **Pezzo** elenca **Volume**, **Area superficiale**, **Dimensione (X × Y × Z)**, **Fori passanti**, **Corpi**, **Triangoli**, il numero di **Feature** e quante sono **In errore**. Volumi e aree sono quelli del solido sfaccettato costruito dal kernel a mesh, un po' sotto il valore vero per forme tonde (vedere [Feature e loro opzioni](topic:features#curves-resolution)).

In un assieme il riquadro ha come intestazione **Assieme**: Pezzi, Istanze, Giunti, Non uniti e Interferenza.

## La vista 3D (al centro)

La vista mostra il solido, i piani base e ogni schizzo non ancora usato da una feature.

I piani base vengono disegnati per intero mentre il pezzo è vuoto. Una volta che ha un solido si ritirano: disegnati tenui, così non coprono il pezzo, e i clic passano attraverso di essi fino al pezzo. Tornano per intero mentre si sceglie dove schizzare ({{ui:Schizzo}} senza nulla scelto) e quando se ne seleziona uno nella cronologia. {{ui:Viste}} › {{ui:Piani base}} li nasconde del tutto; si mostrano comunque mentre si sceglie dove schizzare. PartCraft ricorda questa scelta.

- Trascinare per ruotare il pezzo, trascinare con il pulsante destro o centrale per spostare, girare la rotellina per ingrandire nel punto del puntatore. Dettagli in [Tasti e mouse](topic:keyboard).
- Passare sopra una faccia, uno spigolo o un piano per vederlo illuminarsi. Cliccare per sceglierlo. Le facce si evidenziano intere e gli spigoli vengono disegnati e scelti interi. {{key:Shift}}+clic ne raccoglie più di uno. Restano segnati.
- Il cubo di vista in alto a destra ruota con il pezzo: cliccare una faccia, uno spigolo o un angolo per guardare da lì, trascinarlo per ruotare, il pulsante casa riporta all'inizio. Vedere [Il cubo di vista](topic:view-cube).
- Un'Estrusione selezionata mostra una freccia arancione sulla sua faccia finale, una Rivoluzione una freccia curva alla fine della sua rotazione: trascinarla per cambiare la profondità o l'angolo, oppure digitare nella casella accanto ad essa. Vedere [Cambiare le misure](topic:change-sizes#drag-it-in-the-view).
- Quando un pezzo è vuoto, una casella intitolata **Iniziare un pezzo** elenca i primi passi.
- Trascinare un file `.partcraft.json` o `.partcraft-asm.json` in un punto qualunque della vista per aprirlo. Un file `.step`, `.stp`, `.stl`, `.obj`, `.3mf` o `.3dm` trascinato lì si apre come corpo solido.

### Mentre si scelgono spigoli o facce

Dopo {{ui:Raccordo}}, {{ui:Smusso}} o {{ui:Svuota}} senza nulla scelto (oppure {{ui:Scegli spigoli}} su una tale feature), il pezzo si mostra com'era prima di quella feature. Cliccare spigoli o facce per aggiungerli o toglierli; i loro segni mostrano cosa è dentro. {{ui:Fine}} oppure {{key:Esc}} termina. Vedere [Arrotondare, smussare e svuotare](topic:fillet-chamfer-shell).

### Sul foglio di disegno

{{ui:Disegno}} sostituisce la vista 3D con il foglio di disegno A3. La rotellina ingrandisce, il trascinamento con il pulsante destro o centrale sposta, {{key:F}} adatta. Vedere [Fare un disegno](topic:drawing-pdf).

### Mentre uno schizzo è aperto

La vista si gira per guardare dritto il piano dello schizzo e sopra compare uno strato di schizzo 2D. Il pezzo mostra solo le feature create prima di questo schizzo. Una striscia in alto a sinistra mostra l'etichetta di stato dello schizzo ("Completamente definito", "Sotto-definito · 3 gradi di libertà" e così via) e il suo nome, come "Schizzo2 su una faccia di Estrudi1".

## Il pannello delle proprietà (a destra)

Il pannello a destra mostra ciò che è selezionato, e la sua intestazione lo nomina:

- **Pezzo** (nulla selezionato): il **Nome** del pezzo e l'impostazione **Curve**.
- Un piano: un pulsante {{ui:Schizzo su di esso}}.
- Una **Faccia**: di che tipo è (Faccia piana, Cilindro con il suo raggio e il suo asse, Cono, Sfera o Toro), la sua area, quale funzione l'ha creata, e per una faccia piana {{ui:Schizzo su questa faccia}}, {{ui:Normale a}}, {{ui:Esporta faccia come DXF}}, {{ui:Estrudi da essa}}, {{ui:Taglia in essa}} e {{ui:Foro qui}} (vedere [Tirare o spingere un'intera faccia](topic:extrude-and-cut#pull-or-push-a-whole-face)).
- Uno **Spigolo**: il suo tipo (rettilineo, un cerchio con il suo centro e raggio, oppure una curva), la sua lunghezza e le due facce tra cui si trova (come "faccia finale di Estrudi1 e lato di Estrudi1"), con i pulsanti {{ui:Raccordo}} e {{ui:Smusso}}.
- Più spigoli o facce scelti con {{key:Shift}}: quanti sono, con {{ui:Raccordo}} e {{ui:Smusso}} per gli spigoli, e {{ui:Deseleziona}}.
- Una feature: i suoi numeri e le sue opzioni, le quote del suo schizzo, poi {{ui:Sopprimi}}, {{ui:Torna qui}}, {{ui:Sposta su}}, {{ui:Sposta giù}}, {{ui:Elimina}} e il suo **Nome**.
- Uno schizzo aperto: il suo stato, le relazioni che si possono aggiungere alla selezione, l'elenco delle relazioni e delle quote, **Aggiungi per coordinate**, e {{ui:Esci dallo schizzo}}, {{ui:Adatta}} e {{ui:Esporta come DXF}}.
- Sul foglio di disegno: le impostazioni di sezione e dettaglio, oppure il simbolo GD&T selezionato.
- In un assieme: l'assieme, il pezzo selezionato, oppure il giunto selezionato.

Ogni casella numerica ha effetto quando si preme {{key:Enter}} o {{key:Tab}}, oppure quando si clicca altrove. Il pezzo si ricostruisce subito; non c'è un pulsante OK. Usare {{key:Mod+Z}} per tornare indietro.

## La barra di stato (in basso)

- A sinistra, le coordinate del puntatore nello schizzo (solo mentre uno schizzo è aperto).
- Al centro, i messaggi: cosa fare dopo, e perché qualcosa è stato rifiutato. Leggerla quando non sembra succedere nulla.
- Vicino a destra, il riquadro del kernel: sempre "Kernel a mesh" in questa versione. Passare sopra per sapere cosa significa. Vedere [Il kernel a mesh](topic:solid-kernels).
- A destra, un riquadro: "Ricostruzione…" mentre il pezzo si ricostruisce, poi "Ricostruito in … ms" quando tutto va bene, oppure "1 feature in errore". In un assieme dice "Posizionato in … ms" oppure conta i problemi dei giunti.

Vedere anche [Avviare un manuale in Illustrate](topic:illustrate): l'area di lavoro che crea manuali di assiemi dai propri pezzi e assiemi.

## Su uno schermo stretto

Fino a 760 pixel di larghezza, come su un telefono, la vista mantiene lo schermo: la barra degli strumenti è una riga che scorre di lato, e i pannelli si aprono come fogli da una barra in basso. {{ui:Strumenti}} nasconde la barra degli strumenti e {{ui:Spostamento}} la mette in fondo. Vedere [Trackpad, tocco e schermi piccoli](topic:trackpad-and-touch).
