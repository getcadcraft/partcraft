---
title: Provenienza da un altro modellatore parametrico
summary: Come le abitudini dei modellatori parametrici di pezzi per desktop corrispondono a PartCraft, e le differenze che mettono in difficoltà gli utenti esperti nella prima ora.
keywords: passaggio, migrazione, familiare, gestione funzioni, albero di progettazione, quota intelligente, estrusione sporgente, taglio estruso, procedura foro, accoppiamenti, rilevamento interferenze, barra di rollback, gestore proprietà, mouse, differenze
from: 8c4f9b5f
---

Se si progettano pezzi in SolidWorks, la maggior parte delle idee di PartCraft sarà familiare: schizzi sui piani Anteriore, Superiore e Destro, relazioni e quote intelligenti, una cronologia delle funzioni con una barra di rollback, e assiemi posizionati con accoppiamenti. Il modo in cui vi si arriva è diverso in alcuni punti, e questa prima versione fa meno cose. Questa pagina mette in corrispondenza le vostre abitudini ed elenca le sorprese.

## Abitudini, in corrispondenza

| Si è abituati a | In PartCraft |
|---|---|
| L'albero di progettazione a sinistra | La cronologia a sinistra: piani, poi funzioni, con gli schizzi rientrati sotto la funzione che li usa |
| I piani Anteriore, Superiore e Destro | Gli stessi tre, passanti per l'origine. Anteriore è il piano XY, Superiore è XZ, Destro è YZ; Y punta in alto |
| Schizzo su un piano o una faccia, poi l'angolo di conferma per uscire | {{ui:Schizzo}} ({{key:S}}) su un piano o una faccia piana selezionati; {{ui:Esci}} o {{key:Esc}} finché si chiude |
| Quota intelligente | {{ui:Quota}} ({{key:D}}). Cliccare uno o due elementi, poi dove va il numero. Dove si posiziona il numero determina orizzontale, verticale o allineata |
| Aggiungi relazioni nel pannello delle proprietà | Selezionare gli elementi, poi i pulsanti delle relazioni nel pannello destro (Coincidente, Orizzontale, Parallela, Tangente, Uguale e così via) |
| Relazioni automatiche durante lo schizzo | Gli aggancio aggiungono relazioni di coincidenza, punto su curva, orizzontale e verticale |
| Colori dello schizzo blu / nero / rosso | La stessa idea: blu sottodefinito, nero completamente definito, rosso sovradefinito. Il riquadro mostra i gradi di libertà rimasti |
| Linea di mezzeria per le rivoluzioni | {{ui:Linea di mezzeria}} ({{key:N}}); {{ui:Rivoluzione}} usa la prima linea di mezzeria a meno che non si scelga un altro asse |
| Raccordo di schizzo | {{ui:Raccordo}} ({{key:F}}) in uno schizzo: cliccare sullo spigolo, digitare il raggio |
| Interruttore della geometria di costruzione | {{ui:Costruzione}} ({{key:Q}}) |
| Sporgenza estrusa | {{ui:Estrudi}}: Cieca, Piano medio, Fino alla faccia / alla successiva / al vertice, Offset dalla faccia, seconda direzione, svasatura, un contorno (Scegli regioni) |
| Taglio estruso | {{ui:Taglia}}: inizia come Attraverso tutto; passare a Cieco per una tasca |
| Sporgenza / taglio per rivoluzione | {{ui:Rivoluzione}} / {{ui:Altro}} › {{ui:Taglio di rivoluzione}} |
| Piano / asse / punto di riferimento | {{ui:Altro}} › {{ui:Piano}}, {{ui:Asse}}, {{ui:Punto}} (vedere [Piani, assi e punti di riferimento](topic:reference-geometry)) |
| Sporgenza o taglio per sweep / loft, sformo | {{ui:Altro}} › {{ui:Sformo}} su facce piane (vedere [Sweep, loft e sformo](topic:sweep-loft-draft)). {{ui:Sweep}} e {{ui:Loft}} non sono ancora implementati in questa versione (richiedono un kernel esatto) |
| Procedura guidata dei fori | {{ui:Foro}} in ogni punto libero dello schizzo: semplice, svasato, svasatura (90° / 82°) o filettato ISO metrico M2–M24, passante o cieco |
| Serie lineare / circolare, specchio | {{ui:Lineare}}, {{ui:Circolare}}, {{ui:Specchio}} (funzioni o l'intero corpo) |
| Raccordo e smusso sugli spigoli | {{ui:Raccordo}} / {{ui:Smusso}}: cliccare uno spigolo, {{key:Shift}}+clic per altri, poi il pulsante. Un solo raggio; smussi uguali, a due distanze o distanza-angolo. In questa versione solo spigoli rettilinei tra due facce piane, e gli arrotondamenti che si incontrano in un angolo vengono smussati a 45°. Arrotondare o smussare spigoli curvi nello schizzo ({{ui:Raccordo}} in uno schizzo, {{key:F}}) |
| Guscio | {{ui:Svuota}}: scegliere le facce piane da aprire, poi il pulsante. Uno spessore di parete |
| Aprire un file STEP | {{ui:Apri}}: letto come triangoli, un corpo solido su cui costruire ([Aprire un file STEP](topic:import-step)) |
| Aprire i file di pezzo o assieme | {{ui:Apri}} legge i file `.sldprt` e `.sldasm`: le forme arrivano come triangoli, senza la cronologia delle funzioni né gli accoppiamenti ([Aprire file .sldprt e .sldasm](topic:open-solidworks-files)) |
| Modifica funzione, poi OK | Cliccare la funzione; cambiare i numeri a destra; si ricostruisce mentre si digita. Nessun OK, nessun Annulla: usare {{key:Mod+Z}} |
| Modifica schizzo | Doppio clic sullo schizzo nella cronologia |
| Ricostruzione | Automatica dopo ogni modifica. Non esiste un tasto di ricostruzione |
| Sopprimi / ripristina | {{ui:Sopprimi}} / {{ui:Ripristina}} nel pannello destro |
| Trascinare la barra di rollback | {{ui:Torna qui}} su una funzione; cliccare "Barra di rollback · vai avanti" per tornare |
| Trascinare una funzione nell'albero per riordinarla | {{ui:Sposta su}} / {{ui:Sposta giù}} oppure {{key:Alt+Up}} / {{key:Alt+Down}}; rifiutato con il motivo quando romperebbe una dipendenza |
| Modificare le quote con doppio clic sul modello | Selezionare la funzione: le quote del suo schizzo sono elencate nel pannello destro |
| Accoppiamenti: coincidente, concentrico, distanza, angolo | {{ui:Giunto}} ({{key:J}}): scegliere una faccia piana su ogni pezzo; il giunto li mette faccia a faccia. **Centra su** un asse si comporta come concentrico; **Offset** come distanza; **Angolo** come angolo |
| Componente fisso | Il primo pezzo è fissato a terra; {{ui:Imposta come pezzo fissato a terra}} lo cambia |
| Inserire un componente | {{ui:Aggiungi copia}} oppure {{ui:Duplica}} (un'altra copia) oppure {{ui:Inserisci}} (da un file di pezzo) |
| Modificare un pezzo nell'assieme | {{ui:Modifica parte}}, poi {{ui:Indietro}} |
| Rilevamento interferenze | {{ui:Interferenza}} |
| Muovere un componente per vedere il movimento | Trascinare il cursore dell'angolo o dell'offset di un giunto rotoidale o a scorrimento; {{ui:Verifica il movimento per le interferenze}} lo scansiona. Un pezzo senza giunti: **Sposta a mano** (frecce da trascinare, oppure valori digitati) |
| Misura / ispezione | {{ui:Viste}}, poi {{ui:Misura}} ({{key:M}}): distanze, angoli, raggi, aree; {{ui:Proprietà di massa}} |
| Vista esplosa, distinta base | In un assieme con nulla selezionato: **Viste esplose** e **Distinta base** nel pannello destro |
| Proprietà di massa | La casella **Pezzo**: volume, area superficiale, dimensioni, del solido sfaccettato (un po' basso sulle parti tonde). Nessuna massa: non ci sono ancora materiali |
| Salvare, Salva con nome STEP | {{ui:Salva}} scarica un `.partcraft.json`; {{ui:Esporta}} ha STL, 3MF, STEP esatto (AP242 o AP214), STEP sfaccettato, DXF e un disegno PDF |
| Creare un disegno dal pezzo | {{ui:Disegno}}: un foglio A3 automatico con tre viste e un'isometrica; aggiungere quante sezioni e dettagli si vuole, viste ausiliarie, interrotte, sviluppo lamiera, interruzione e serie piatta, spostarle, usare più fogli, proiezione al primo o terzo diedro, riferimenti, cornici di controllo delle caratteristiche e simboli di finitura; il menu {{ui:Quota}} aggiunge quote con tolleranze dimensionali, indicazioni di fori e linee di mezzeria e porta le quote del pezzo sul foglio ([Quotare un disegno](topic:drawing-dimensions)); il menu {{ui:Annota}} aggiunge note, tabelle, tratteggi, immagini, simboli di saldatura e revisioni ([Note, tabelle, tratteggi, immagini e simboli](topic:drawing-notes)); un assieme ha un proprio disegno con palloncini ed elenco pezzi ([Disegni di assieme](topic:assembly-drawing)) |
| Trascinare col tasto centrale per ruotare | Qui **trascinare con il sinistro** ruota. Trascinare col centrale o col destro sposta. La rotellina ingrandisce nel punto del puntatore |
| Orientamento della vista, Normale a | Menu {{ui:Viste}}; {{ui:Normale a}} per una faccia, un piano o uno schizzo scelto |
| Adatta alla finestra (F) | {{key:F}}, oppure {{ui:Adatta}} (in uno schizzo, {{key:F}} è lo strumento Raccordo) |
| Menu di scelta rapida | Nessun menu a elenco. Trascinare con il destro sposta; in uno schizzo, il clic destro termina una catena di linee. Attivato nelle Impostazioni, un clic destro apre una corona di comandi intorno al puntatore: vedere [Menu a corona](topic:marking-menu) |

:::tip
Se le mani conoscono SolidWorks, scegliere lo stile di menu {{ui:Albero delle funzioni}} in {{ui:Impostazioni}} › {{ui:PartCraft}} › {{ui:Menu, tasti e mouse}}: una barra multifunzione con le schede Funzioni, Schizzo, Superfici, Valuta, Disegno, Assieme e Vista, il tasto centrale ruota la vista, {{key:Shift}} e il tasto centrale spostano, e il tasto sinistro si limita a scegliere. Vedere [Menu, tasti e mouse](topic:menus-keys-and-mouse).
:::

## Differenze che mettono in difficoltà

**L'intero schizzo è il profilo.** Estrudi e Rivoluzione usano ogni anello chiuso dello schizzo. Non si può scegliere una sola regione o un solo contorno di uno schizzo per una funzione. Usare uno schizzo per ogni funzione.

**Quale schizzo prende una funzione.** Una funzione usa lo schizzo appena chiuso oppure quello selezionato nella cronologia. Senza nulla selezionato, prende lo schizzo più recente che nessuna funzione usa ancora. Se se ne prende uno sbagliato, selezionare lo schizzo giusto e scegliere di nuovo la funzione.

**Le modifiche si applicano mentre si digita.** Non c'è una finestra di funzione con OK e Annulla. Ogni numero ricostruisce subito, e {{key:Mod+Z}} è la via di ritorno. L'elenco di annullamento copre modifiche allo schizzo, funzioni e impostazioni.

**Una sovradefinizione non viene mai lasciata passare in silenzio.** Non ci sono quote guidate (di riferimento). Una quota che le altre relazioni già fissano viene segnalata come sovradefinita ("è già implicita. Eliminarla."). Una quota in conflitto lascia la geometria intatta e diventa rossa. Eliminarne una, oppure annullare.

**Sweep e loft non sono ancora implementati; raccordi, smussi, gusci e sformi hanno dei limiti.** Questa versione di PartCraft costruisce ogni pezzo con un kernel a mesh; il chip della barra di stato dice sempre "Kernel a mesh". Raccordi e smussi funzionano su spigoli rettilinei tra due facce piane, e dove gli arrotondamenti si incontrano in un angolo vengono smussati a 45°, non fusi. I gusci si aprono e gli sformi inclinano solo facce piane. Le funzioni che richiedono un kernel esatto restano cliccabili, ma dicono "non ancora implementato" quando vengono scelte. Vedere [Il kernel a mesh](topic:solid-kernels) e [Cosa non è ancora implementato](topic:not-built-yet).

**Due pulsanti chiamati Raccordo.** In uno schizzo, {{ui:Raccordo}} ({{key:F}}) arrotonda un angolo dello schizzo. Sul pezzo, il {{ui:Raccordo}} del gruppo Feature arrotonda gli spigoli solidi (spigoli rettilinei tra facce piane in questa versione). Non ci sono sweep o loft in questa versione: vedere [Cosa non è ancora implementato](topic:not-built-yet).

**I fori richiedono punti liberi.** {{ui:Foro}} fora nei punti creati con lo strumento Punto. Non contano i centri dei cerchi né le estremità delle linee.

**Attraverso tutto vale solo per i tagli.** Una sporgenza richiede una profondità, oppure una delle opzioni Fino alla faccia o al piano, Fino alla faccia successiva, Fino al vertice e Offset dalla faccia.

**Il solido è sfaccettato.** Il kernel a mesh costruisce le facce tonde a partire da piccole facce piane, quindi la vista, i volumi e le esportazioni STL e 3MF sono fatti di esse: **Curve** nel pannello del pezzo le rende più fini. L'esportazione STEP esatta non lo è: scrive le facce tonde sulle loro vere superfici.

**Solo millimetri.** Non c'è ancora un'impostazione in pollici. Moltiplicare le misure in pollici per 25,4 quando si digitano.

**Y è verso l'alto.** Il piano Anteriore guarda verso di voi e Superiore guarda dall'alto sul pezzo, come ci si aspetta, ma l'asse verso l'alto del mondo è Y. Le esportazioni STL, 3MF e STEP esatto sono ruotate con Z verso l'alto; lo STEP sfaccettato mantiene Y verso l'alto.

**Gli accoppiamenti sono facce, non coppie di geometrie.** Un giunto parte sempre da due facce piane messe faccia a faccia. Per un perno in un foro, scegliere la faccia piana attorno al foro e lo spallamento del perno, poi impostare **Centra su** sull'asse del foro e sull'asse di rivoluzione del perno. I pezzi non raggiunti dai giunti restano dove erano stati inseriti; non si possono trascinare. I giunti in un anello non vengono risolti.

**Il salvataggio è un download.** Non c'è un file che si sovrascrive sempre. Ogni salvataggio è un nuovo file nella cartella dei download. Dare prima un nome al pezzo, e tenere i file in una cartella di progetto.

**Nessun menu di scelta rapida a elenco, nessuna scheda di gestione comandi.** (Una corona di comandi opzionale al puntatore è descritta in [Menu a corona](topic:marking-menu).) Tutto è nella barra degli strumenti e nel pannello destro, e la barra degli strumenti cambia con ciò che si sta facendo: gli strumenti di schizzo compaiono solo in uno schizzo, quelli dell'assieme solo in un assieme.

**Nello schizzo i tasti sono singole lettere.** {{key:L}}, {{key:R}}, {{key:C}}, {{key:A}}, {{key:P}}, {{key:N}}, {{key:F}}, {{key:D}}, {{key:Q}} e {{key:S}} scelgono gli strumenti senza modificatori. Vedere [Tasti e mouse](topic:keyboard).
