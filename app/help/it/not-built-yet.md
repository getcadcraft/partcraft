---
title: Cosa non è ancora implementato
summary: Tutto ciò che questa versione di PartCraft non fa ancora, dai sweep con torsione alla visualizzazione in pollici, dalle quote ordinate sui disegni alle forze di contatto tra pezzi in movimento, con cosa fare invece oggi.
keywords: mancante, non ancora, limiti, limitazioni, tabella di marcia, kernel esatto, raccordo, smusso, guscio, sweep, loft, importazione step, simulazione, produzione, sweep con torsione, tangenza alla fine del loft, raccordo di faccia, equazioni, pollici, quote del disegno, sotto-assiemi, cloud, tablet, telefono
from: b81b5bc7
---

PartCraft è una versione iniziale. Questa pagina elenca ciò che non fa ancora, così non lo si cerca, e cosa fare invece oggi. Nulla qui ha una data.

## Richiede un kernel esatto

Questa versione costruisce ogni pezzo con il kernel a mesh (vedere [Il kernel a mesh](topic:solid-kernels)). Tutto ciò che segue richiede un kernel di geometria esatto, che questa versione non ha ancora. I pezzi salvati con queste funzioni si aprono comunque: le funzioni restano nella cronologia, segnate come non costruite, e vengono conservate al salvataggio.

| Non ancora implementato | Invece, oggi |
|---|---|
| {{ui:Raccordo}} e {{ui:Smusso}} su spigoli tondi; raccordi il cui raggio cambia lungo lo spigolo; arrotondamenti fusi dolcemente dove si incontrano (il kernel a mesh li raccorda a spigolo vivo) | Raccordo e Smusso funzionano su spigoli rettilinei tra facce piane; arrotondare gli altri angoli nello schizzo prima di estrudere ({{ui:Raccordo}} in uno schizzo, {{key:F}}) |
| {{ui:Guscio}} che apre facce curve; pareti di spessori diversi | Aprire facce piane; aggiungere materiale con estrusioni dove una parete deve essere più spessa |
| {{ui:Sweep}}, {{ui:Loft}}, {{ui:Sformo}} su facce curve; estrusioni rastremate | Estrudere o far ruotare, a gradini dove serve; estrudere a una profondità misurata |
| {{ui:Nervatura}} sul kernel predefinito | Estrudere il profilo della nervatura, oppure attivare Solidi esatti |
| Un {{ui:Elicoidale}} come percorso di uno {{ui:Sweep}}; una Bobina costruita in modo esatto da Solidi esatti (lo sweep elicoidale del motore è una spline adattata, leggera dell'1,8 % su sei giri) | {{ui:Bobina}} sul kernel a mesh fa molle e scanalature elicoidali; un pezzo con una bobina viene costruito interamente dal kernel a mesh |
| Superfici: finire una {{ui:Forma}} nel pezzo, {{ui:Patch}}, {{ui:Loft superficie}}, {{ui:Superficie Gordon}}, {{ui:Cuci}}, {{ui:Ispessisci}}, {{ui:Offset superficie}}, {{ui:Estendi superficie}}, {{ui:Rifila superficie}} | Non disponibile |
| Più corpi sul kernel predefinito: ne tiene uno solo. Con il complemento Solidi esatti attivo, {{ui:Combina}}, {{ui:Sposta corpo}}, {{ui:Scala corpo}}, {{ui:Dividi}}, {{ui:Rimuovi corpo}} e Nuovo corpo sono costruiti ([Corpi](topic:bodies)); una Serie su percorso lungo linee, archi e cerchi, e {{ui:Nervatura}} (un corpo) sono costruite; una Serie su percorso lungo una spline, una Divisione con più linee o una curva, e una Scala di un corpo curvo con fattori diversi non sono costruite | Sul kernel predefinito, un solido; serie e specchio copiano le funzioni. Attivare Solidi esatti per il resto |
| Schizzi, piani, assi e punti su facce che solo un kernel esatto può trovare (una faccia creata da un raccordo, una parete di foro, una faccia di un solido importato) | Schizzare su piani base, piani di riferimento e le facce piane di estrusioni e rotazioni |
| Un esito di progettazione generativa aperto come pezzo o aggiunto ad esso (diventa un solido importato) | Scaricare l'esito come STL o STEP |
| Modificare le facce curve di un file STEP aperto come superfici esatte; STEP esatto di facce a spline, sweep e di rivoluzione da un file STEP; lati a spline; filettature modellate; corpi STL / OBJ / 3MF e assiemi; STEP per altri modellatori di pezzi | {{ui:Apri}} legge lo STEP come triangoli e mantiene le facce piane, i cilindri, i coni, le sfere e i tori del file per l'esportazione ([Aprire un file STEP](topic:import-step)); {{ui:Esporta}} › {{ui:STEP AP242 (solido esatto)}} scrive ogni faccia analitica in modo esatto e mantiene quelle come facce triangolari ([Esporta](topic:export-files#for-other-cad-programs-step)); la macro per un altro modellatore di pezzi scrive ancora |
| {{ui:Rilievo}} su una sfera, un toro o una faccia a forma libera; una serie su una catena di facce tangenti (piana, cilindro, piana); una serie che gira oltre un giro completo; un rilievo come solido esatto | Le facce piane vengono proiettate e i cilindri e i coni vengono avvolti, come facce triangolari: vedere [Rilievo e incisione](topic:emboss); per tutto il resto mettere le lettere su una faccia piana o un cilindro |
| Archi veri nelle viste del disegno | Le viste e le viste in sezione sono disegnate dalle facce triangolari |
| Volumi, aree e distanze esatti | {{ui:Misura}} dà i numeri del solido a facce, un po' bassi sui pezzi tondi; un'impostazione **Curve** più fine li avvicina |

Alcune righe nelle tabelle seguenti suggeriscono una di queste funzioni come modo per aggirare qualcos'altro. Quei suggerimenti valgono quando tornerà un kernel esatto.

## Funzioni

| Non ancora implementato | Invece, oggi |
|---|---|
| Funzioni dei complementi che leggono l'intero solido del pezzo, leggono più di uno schizzo, o hanno i loro numeri guidati da equazioni | La funzione di un complemento legge le proprie impostazioni, uno schizzo e le facce, gli spigoli e gli angoli scelti per essa: vedere [Funzioni e loro opzioni](topic:features) |
| Raccordi di faccia, raccordi a tutto tondo, raccordi con raggi fissati in punti lungo uno spigolo | {{ui:Raccordo}} a raggio costante o variabile lineare; più funzioni di raccordo |
| Gusci con spessori di parete diversi | Un solo spessore di {{ui:Guscio}}; aggiungere materiale con estrusioni dove una parete deve essere più spessa |
| Sformo su facce a forma libera (spline) | {{ui:Sformo}} funziona su facce piane, cilindriche e coniche |
| Sweep con torsione, sweep a parete sottile e di superficie; tangenza finale sulla funzione Loft; un loft con una sola guida; percorsi a spline | {{ui:Sweep}} con orientamento fisso o una scala finale; un loft con due o più guide: vedere [Sweep, loft e sformo](topic:sweep-loft-draft) |
| Un {{ui:Web}} da cerchi, ellissi, spline o coniche; un Web o una Nervatura in un pezzo di più corpi | Un web da linee e archi viene costruito ([Corpi](topic:bodies)); disegnare la curva come linee e archi |
| Nervature da archi o spline; nervature cresciute squadrate rispetto allo schizzo (da una vista dall'alto); sformo sulle nervature; più nervature da uno schizzo | {{ui:Nervatura}} da una catena di linee sul piano della nervatura: vedere [Nervature e rinforzi](topic:rib) |
| "Fino a" una superficie curva, "fino al successivo" che si ferma su una faccia curva | Fino a una faccia piana o a un piano di riferimento |
| Fori svasati, filettature in pollici o per tubi, filettature coniche, uscite di filettatura e inizi di filettatura smussati | Svasatura con una piccola profondità; filettature metriche ISO e trapezoidali, decorative o modellate: vedere [Filettature su alberi e fori, disegnate o modellate](topic:threads) |
| Estrusioni di funzioni a parete sottile | Disegnare entrambe le pareti del profilo |
| Saltare copie di una Serie su percorso | Le copie singole di Serie lineari e circolari si possono saltare: vedere [Funzioni di serie e specchio](topic:patterns-mirror). Per una Serie su percorso usare funzioni separate; serie lungo una curva: {{ui:Serie su percorso}} |
| {{ui:Griglia di celle}} con celle in rilievo, su una parete curva come un tubo, oppure con celle casuali e di Voronoi | Celle tonde, quadrate, esagonali e asole tagliate attraverso un contorno piano: vedere [Griglia di celle](topic:cell-grid) |
| Copiare serie, specchi, raccordi, smussi, gusci e solidi importati | Copiare lo schizzo o la funzione su cui sono costruiti, oppure farne una serie |
| Tangenza esatta (G1) nei punti straordinari di una forma; fondere le patch di una forma in facce più grandi | Alzare il Livello della forma: le patch approssimate diventano più piccole; vedere [Forme a superficie libera con Forma](topic:form-surfaces) |
| Una forma fatta di più pezzi chiusi separati in una sola funzione; ponti tra forme | Un solo pezzo chiuso per funzione Forma; unirli con Unisci |
| Selezionare corpi di superficie nella vista (tranne i punti di rifila e patch); raccordi di superficie; annullare la rifila; patch G2; superfici Gordon tangenti a vicini curvi (tangenti a piani e facce piane sono costruite) | Sceglierli per nome nel pannello della funzione; ispessire prima, poi raccordare il solido |
| Un elenco dei corpi nella cronologia sul kernel predefinito | Con Solidi esatti, il pannello del pezzo elenca i corpi: rinominare, nascondere, esportarne uno solo, e lasciare fuori quelli nascosti da STL, 3MF e STEP |
| Una scala non uniforme di un corpo curvo che mantiene analitici cilindri e coni; scala non uniforme di superfici di offset | {{ui:Scala corpo}} con Solidi esatti mantiene esatti i corpi a facce piane per qualunque fattore e ogni forma per fattori uguali; un corpo curvo scalato con fattori diversi ricade sul kernel predefinito, che salta il passo |
| Combinare corpi di superficie; somme di Minkowski | {{ui:Cuci}} oppure {{ui:Ispessisci}} prima, poi {{ui:Combina}} |
| Analisi delle tolleranze: catene di tolleranze che girano angoli (catene vettoriali 2D e 3D), sensibilità calcolate dalla geometria, Monte Carlo con altre distribuzioni, tolleranze di misura sulle quote di schizzo, tolleranza di bonus dalla condizione del materiale | {{ui:Catena di tolleranze}} in un assieme: una direzione, caso peggiore e RSS, tolleranze digitate, dalla tolleranza generale del cartiglio o dai riquadri GD&T: vedere [Catene di tolleranze](topic:tolerance-stackup) |
| Annidamento: ordine di taglio e attacchi, taglio dei bordi in comune una sola volta, pezzi che devono restare insieme; residui di rotoli, scorte condivise tra progetti | {{ui:Disponi i pezzi piani sulle lastre…}} con spaziatura, margini, rotazioni e grana: vedere [Disporre pezzi piani sulle lastre](topic:nest-flat-parts); le lastre residue vengono conservate e usate per prime: vedere [Conservare e riusare i ritagli](topic:nest-offcuts); pianificare il taglio nel proprio software della macchina |
| Lamiera: utensili di formatura (feritoie, ammaccature), pieghe a loft, orli su bordi curvi, flange sul lato di una flangia curva, forme di scarico diverse da quelle rettangolari, distendere una piega nella vista 3D; una piana esatta per una flangia su un bordo curvo o per un taglio attraverso una piega | Flange, orli, gradini, flange a taglio obliquo e a profilo, pieghe da schizzo, chiusure d'angolo, conversione di un solido sottile, tabelle delle pieghe e lo sviluppo piano sono costruiti: vedere [Lamiera](topic:sheet-metal) |
| Analisi dello sformo su assiemi; ricerca della linea di divisione; analisi dello spessore di parete | {{ui:Analisi dello sformo}} sul pezzo in Progettazione: vedere [Verificare lo sformo per stampaggio e fusione](topic:draft-analysis); aprire ogni pezzo di un assieme per verificarlo |

## Schizzi

| Non ancora implementato | Invece, oggi |
|---|---|
| Estendere ellissi, spline e coniche; raccordi di schizzo tra curve diverse da due linee | Disegnare la curva fino a dove deve finire, oppure rifilarla |
| Copie per offset di ellissi, coniche e spline che seguano le modifiche successive; offset di catene con spigoli vivi su spline | Offsettare di nuovo dopo la modifica; arrotondare prima lo spigolo |
| Relazioni coradiali e di foratura; quote ordinate e di lunghezza d'arco | Concentrico con Uguale; quotare da un punto d'origine |
| Solidi esatti da un profilo ellittico, conico o a spline nel complemento Solidi esatti | Il pezzo viene costruito sul kernel a mesh, e il complemento lo dice |
| Proiettare spigoli a forma libera (proiettano solo spigoli rettilinei e circolari) | Disegnare una spline sopra lo spigolo |
| Serie collegate, collegamenti a spigoli proiettati e curve pesate nel testo di script di PartCraft oltre le curve stesse (uno script elenca le copie di una serie come semplice geometria, non mantiene ciò che una curva proiettata segue e non scrive il testo di uno schizzo) | Conservare il file del pezzo |
| Incollare in un altro programma (gli appunti di sistema) | Esportare DXF, STEP, STL o 3MF |
| Selezionare geometria senza un puntatore | Serve un clic o un tocco |

## Parametri e unità

| Non ancora implementato | Invece, oggi |
|---|---|
| Configurazioni che cambiano i materiali; una tabella di progetto CSV che disattiva funzioni | Le configurazioni impostano parametri e attivano e disattivano funzioni: vedere [Configurazioni e tabelle di progetto](topic:design-tables); `partcraft variants` costruisce le configurazioni salvate per nome, incluse quelle con funzioni disattivate: vedere [Creare un pacchetto di varianti dalle configurazioni](topic:variant-pack) |
| Equazioni sui numeri dei pannelli delle funzioni più recenti (piano, sweep, sformo e simili) | Scriverle in uno script o con `partcraft set` ([Script e riga di comando](topic:scripts-and-cli)) |
| Un pezzo mostrato in pollici | Le misure vengono mostrate in millimetri; digitare `2in` in un campo numerico o in un'espressione e diventa 50,8 |

## File

| Non ancora implementato | Invece, oggi |
|---|---|
| Modificare le funzioni proprie di un solido STEP importato (arriva senza cronologia) | Aggiungere o togliere materiale con le proprie funzioni |
| Leggere colori e PMI dallo STEP. I nomi dei prodotti e la posizione negli assiemi vengono letti solo da {{ui:Apri più STEP}}, appiattiti a un solo livello di pezzi (i sotto-assiemi del file non diventano sotto-assiemi di PartCraft) | Colori e PMI: non disponibili. Nomi e posizione: [Aprire più file STEP insieme](topic:open-many-step-files) |
| BREP: la forma binaria; parabole, iperboli e curve di offset come spigoli all'apertura (disegnate diritte); una faccia con un solo anello tondo che non sia il vertice di un cono o la calotta di una sfera, e un pezzo di toro, in esportazione (nessun giunto; la riga di stato lo dice); con il complemento Solidi esatti attivo, un solido i cui spigoli sono curve approssimate o le cui facce non sono piane, cilindriche, coniche, sferiche o toroidali (il file viene allora scritto dal modello del pezzo del kernel a mesh, dove una tale faccia può diventare facce piane, e la riga di stato lo dice) | [Aprire e salvare un file BREP di OpenCASCADE](topic:brep-files); lo STEP contiene lo stesso solido |
| glTF, OBJ, IGES, esportazione Parasolid; DWG di un pezzo 3D (solo il pacchetto di varianti scrive un DWG: il foglio di disegno) | STL o 3MF per le mesh; STEP per i solidi; DXF per il 2D |
| Aprire file nativi di altri programmi non nominati in [Aprire file IGES, Inventor, Fusion, CATIA e altri file CAD](topic:open-other-cad-files) (IGES, Fusion, Inventor, CATIA, NX, Creo, ACIS e gli altri lì si aprono come corpi solidi senza cronologia; i file `.3dm` si aprono come un corpo: [Aprire un modello .3dm come corpo solido](topic:open-3dm-files); i file FreeCAD `.FCStd` si aprono come pezzo: [Aprire un file FreeCAD](topic:open-fcstd-files); i progetti `.sc` si aprono dai loro solidi salvati: [Aprire un file di progetto .sc](topic:open-sc-files); un DXF si apre come schizzo: [Aprire un disegno DXF come schizzo](topic:open-dxf-sketch); i pezzi `.sldprt` e gli assiemi `.sldasm` si aprono come corpi fatti di triangoli: [Aprire file .sldprt e .sldasm](topic:open-solidworks-files)) | Chiedere uno STEP, oppure una mesh STL, OBJ o 3MF chiusa: [Aprire un STL, OBJ o 3MF](topic:open-meshes) |
| Da un file `.sldprt` o `.sldasm`: una cronologia di funzioni modificabile, schizzi, equazioni, vincoli, colori e materiali; disegni (`.slddrw`); componenti specchiati o scalati; corpi di superficie che non si chiudono; alcuni pezzi le cui facce PartCraft non riesce a chiudere in un solido | [Aprire file .sldprt e .sldasm](topic:open-solidworks-files) dice cosa arriva; chiedere uno STEP |
| Da un file FreeCAD (`.FCStd`): una cronologia per più di un corpo; cronologie con funzioni di foro, estrusioni fino a una faccia, rastremazioni, sweep, loft, trasformazioni multiple, funzioni booleane o raccordi su spigoli curvi; spline e coniche nei suoi schizzi; formule, fogli di calcolo, colori, copie collegate, assiemi e disegni; forme salvate in formato binario | Quei corpi arrivano come forme salvate: [Aprire un file FreeCAD](topic:open-fcstd-files) |
| Da un progetto `.sc` o `.solidcraft`: una cronologia di funzioni modificabile, schizzi, giunti, disegni, colori di singole facce; la forma finita di un progetto salvato senza i suoi solidi (PartCraft non ricostruisce la sua lista di funzioni) | [Aprire un file di progetto .sc](topic:open-sc-files) dice cosa arriva; salvare il progetto come pacchetto `.sc` con il suo modello salvato, oppure chiedere uno STEP |
| Struttura di un assieme (un albero con i nomi dei pezzi) nello STEP esportato | Lo STEP di un assieme è un solo composto dei solidi posizionati |
| Salvare in una cartella a scelta senza il download del browser | Attivare "chiedi dove salvare" nelle impostazioni di download del browser |

## Disegni

| Non ancora implementato | Invece, oggi |
|---|---|
| Quote ordinate piazzate con un clic, quote di lunghezza d'arco, tabelle di tolleranze per i codici di accoppiamento, oggetti di quota DWG | Quote di livello, a catena e di base, oppure l'impostazione del foglio {{ui:Quota i fori}}: [Quotare un disegno](topic:drawing-dimensions) |
| Portare sul foglio gli angoli di rotazione, le spaziature delle serie e la seconda profondità di un'estrusione su due lati dal pezzo | Aggiungere la quota con un clic |
| Un controllo del disegno che giudica se il pezzo è completamente quotato o se una tolleranza è corretta | {{ui:Controlla disegno}} elenca solo elementi persi, incrociati, fuori foglio e mancanti |
| Una vista prospettica pittorica; una linea di taglio con più di una piega o con gradini; un'area spezzata diversa da un cerchio | Sono costruite le sezioni (quante ne servono, diritte o allineate), i dettagli, le viste ausiliarie, le sezioni parziali e le viste interrotte: [Fare un disegno](topic:drawing-pdf) |
| Corsivo o altri caratteri nelle note del foglio; riempimenti a tinta unita o sfumati; un tratteggio del disegno che segue il pezzo; copia di quote; simbolo di saldatura verificato secondo ISO 2553 o AWS A2.4 | Note, tabelle, tratteggi, immagini, simboli di saldatura e di finitura superficiale e linee libere sono costruiti: [Note, tabelle, tratteggi, immagini e simboli](topic:drawing-notes) |
| Vista in sezione dal vivo: più piani o una scatola di sezione insieme, un contorno intorno al taglio, salvare la sezione nel file | Un piano alla volta da {{ui:Viste}} › {{ui:Vista in sezione}}; vedere [Guardare dentro con una vista in sezione](topic:section-view) |
| Sui disegni di assieme: quote, esportazione DWG o DXF, un elenco dei pezzi con righe di sotto-assieme o diviso su più fogli | Sono costruite più viste, palloncini, l'elenco dei pezzi e le revisioni: [Disegni di assieme](topic:assembly-drawing) |
| Manuali: file STEP in {{ui:Da un altro file…}} di Illustrate, un modello passato direttamente da ModelCraft o BimCraft, 3D interattivo dentro un PDF | Aprire lo STEP in Progettazione e avviare il manuale {{ui:Dalla parte aperta}}; salvare il modello come glTF (.glb); immagini PNG della vista 3D, oppure immagini renderizzate dall'[area di lavoro Render](topic:render); il file 3D interattivo: vedere [Avviare un manuale in Illustrate](topic:illustrate) |
| Rendering: propri set di illuminazione o materiali salvati, una finitura diversa su singole facce o su singoli corpi di un pezzo, sezioni riempite in un'immagine renderizzata, una giostrina con path tracing, finiture mostrate nella vista 3D stessa, e mantenere le immagini renderizzate dopo la chiusura della pagina | Una finitura per pezzo (in un assieme, per pezzo); salvare le immagini come PNG; vedere [Renderizzare un pezzo o un assieme](topic:render) |

## Assiemi

| Non ancora implementato | Invece, oggi |
|---|---|
| Saltare singole copie di una serie di componenti, una serie di una serie, una serie lungo una curva, serie di pezzi dentro un sotto-assieme, e vincoli verso una copia di serie | Rompere la serie per ottenere pezzi semplici a cui applicare vincoli: vedere [Costruire un assieme con giunti](topic:build-assembly) |
| Un giunto sferico limitato a un cono; giunti su facce curve o tra punti; una camma o un ingranaggio calcolati dalle forme dei pezzi (contatto di dente o di superficie); contatti che spingono, scorrono o rimbalzano i pezzi | Giunti rigidi, rotativi, prismatici, cilindrici, piani, sferici e perno-in-asola su facce piane, ciascuno con i propri limiti; accoppiamenti di ingranaggi, cremagliera e pignone, vite e camme da numeri digitati; uno studio di moto che si ferma dove i pezzi si toccano: vedere [Costruire un assieme](topic:build-assembly) e [Verificare un assieme per interferenze e movimento](topic:check-assembly) |
| Fissare un'intera serie di fori in un solo passo; pile di elementi di fissaggio che si ridimensionano quando cambia un pezzo; rondelle elastiche e di bloccaggio, rondelle in pollici, viti con altre teste; classi di gioco dei fori, verifiche di coppia o di resistenza; agganciare su un albero senza spalla, o con due facce insieme | {{ui:Fissa}} un foro alla volta e fissarlo di nuovo dopo una modifica; un pezzo ricorda un solo vincolo: vedere [Fissare un foro e pezzi che scattano in posizione](topic:fasten-and-snap) |
| Istruzioni di esplosione che ruotano i pezzi, e trascinare pezzi che i giunti posizionano | Passi di esplosione diritti; rimuovere un giunto per spostare un pezzo a mano |
| Un sotto-assieme collegato che si aggiorna da solo o da un percorso; modificare in luogo i tipi o le facce dei giunti di un sotto-assieme; leggere URDF, MJCF o SDF in un assieme | {{ui:Aggiorna dal file}} e scegliere di nuovo il file; {{ui:Salva come file autonomo}} oppure {{ui:Sciogli}} per cambiare i suoi giunti ([Costruire un assieme](topic:build-assembly)); PartCraft scrive solo descrizioni di robot ([Esportare una descrizione di robot](topic:export-robot)) |

## Produzione

| Non ancora implementato | Invece, oggi |
|---|---|
| Asportazione adattiva 3D e sgrossatura a offset in 3D; finitura a linea d'acqua, a matita, radiale e a spirale; passate adattive scritte come archi | Sgrossatura 3D in file diritte e lavorazione del residuo: vedere [Sgrossatura 3D e lavorazione del residuo](topic:rough-3d); finitura Parallela e Cresta: vedere [Finitura 3D](topic:finish-3d); spianatura, tasca, adattiva 2D, contorno, foratura e smusso a 2,5 assi: vedere [Creare percorsi utensile e G-code](topic:manufacture) |
| Taglio di fianchi, percorsi a linee di flusso e di sgrossatura a più assi, codici di piano di lavoro inclinato (G68.2), controlli di urto del portautensile e della macchina; una simulazione di tagli a 5 assi e rotativi | Un utensile inclinato per qualunque operazione, finitura a 5 assi con fresa a palla e finitura a 4° asse rotativo: vedere [Lavorazione a 4 e 5 assi](topic:multi-axis) |
| Alesatura e filettature interne su un tornio, cicli G71/G76, archi nei percorsi di tornitura, utensili motorizzati, un sotto-mandrino | Tornitura esterna: spianatura, sgrossatura, finitura, scanalatura, troncatura, filettatura, foratura al centro: vedere [Tornitura su un tornio](topic:turning) |
| Tastatura di un angolo o di uno spigolo, un tasta-utensile, misura di una quota rispetto a una tolleranza | Tastatura di una faccia, un lato, un foro o un risalto per impostare lo spostamento di lavoro: vedere [Tastatura](topic:probing) |
| Controlli di urto del portautensile e del gambo | Osservare gli avvisi di lunghezza dei denti e controllare nel simulatore del proprio controllo |
| Cicli di vita utensile e sottoprogrammi in un post; caricare file di post di altri programmi | Scrivere o modificare un post nel formato proprio di PartCraft: vedere [Post processor modificabili](topic:post-processors) |
| G-code in pollici (G20) | Solo millimetri (G21) |

## Simulazione e progettazione generativa

| Non ancora implementato | Invece, oggi |
|---|---|
| Studi non lineari: snervamento, grandi deformazioni, contatto tra pezzi, fatica | Statico lineare e frequenze naturali: vedere [Verificare sforzo e deformazione](topic:simulation); tenere il coefficiente di sicurezza ben sopra 1 |
| Instabilità non lineare (imperfezioni, post-instabilità, scatto) | Fattori di carico di instabilità lineari con un margine generoso: vedere [Calore, sforzo termico e instabilità](topic:thermal-and-buckling) |
| Irraggiamento tra facce (fattori di vista), resistenza di contatto, materiali che dipendono dalla temperatura, inerzia nello sforzo termico (onde d'urto termiche) | Irraggiamento verso l'ambiente, sforzo termico stazionario o quasi statico nel tempo, proprietà costanti: vedere [Calore, sforzo termico e instabilità](topic:thermal-and-buckling) |
| Raffinamento automatico per il calore transitorio e per studi con un carico termico; rendere la mesh più grossolana dove l'errore è piccolo; un obiettivo su una grandezza locale (la tensione massima in un punto) | **Affina automaticamente** per studi statici, di instabilità, di frequenze naturali e termici stazionari, sull'errore su tutto il pezzo: vedere [Verificare sforzo e deformazione](topic:simulation); altrimenti ridurre la dimensione degli elementi |
| Carichi su cuscinetti e bulloni, forze remote, momenti, molle, spostamenti imposti | Forze e pressioni su facce, gravità; facce fisse e senza attrito |
| Simulazione di assiemi; materiali che variano con la direzione (strati stampati, compositi) | Un pezzo, un materiale isotropo |
| Mesh esaedriche per studi di frequenze naturali, calore, instabilità e non lineari; una mesh mista di esaedri e tetraedri per pezzi che la griglia non riesce a gestire; mattoni che diventano più piccoli vicino ai fori o nelle pareti sottili, un errore stimato e raffinamento automatico per gli esaedri; esaedri nell'esportazione CalculiX | Gli esaedri risolvono studi statici; gli altri tipi di studio, il raffinamento e l'esportazione CalculiX usano tetraedri: vedere [Verificare sforzo e deformazione](topic:simulation) |
| Più thread del solutore per studi tetraedrici, trasferimento di calore e progettazione generativa; thread su una pagina non isolata tra origini | Gli studi a voxel, l'instabilità, lo sforzo nel tempo e il flusso laminare usano i thread dove la pagina lo consente: vedere [Impostazioni di PartCraft](topic:settings) |
| Flusso turbolento con precisione di progetto (il modello Spalart–Allmaras è incluso come sperimentale: attrito nei tubi più alto del 30–34 %, riattacco dopo un gradino più corto del 21–39 %; previsto: celle più fini vicino alle pareti), calore nel flusso, flusso non stazionario (accurato nel tempo), superfici libere, fluidi non newtoniani, pezzi rotanti | Flusso laminare, stazionario, isotermo di un fluido newtoniano, oppure il modello turbolento sperimentale per andamenti qualitativi: vedere [Simulare il flusso di fluidi](topic:flow-simulation); il pannello avvisa quando il numero di Reynolds supera il regime laminare |
| Limiti di sforzo e regole di produzione (sbalzi, direzioni di fresatura) nella progettazione generativa; più materiali in una forma | La forma più rigida per un volume; verificare l'esito in Simulazione: vedere [Far crescere una forma dai carichi](topic:generative-design) |
| Un esito come solido modificabile (liscio, parametrico) | STL, STEP a facce, oppure un pezzo con l'esito come solido a facce importato |
| Progettazione di macchine elettriche: un rotore che gira in uno statore, coppia in funzione dell'angolo, acciaio che satura, magneti che perdono forza oltre il loro ginocchio, correnti parassite e perdite nel ferro e nel rame; campi magnetici in 3D o su mesh curve | Magnetostatica 2D lineare su una griglia nella libreria di analisi: bobine, ferro, magneti permanenti sulla loro retta di recupero, traferri, induttanza e attrazione: vedere [Campi magnetici in 2D](topic:magnetic-fields-2d) |

## Script

| Non ancora implementato | Invece, oggi |
|---|---|
| Aiuto al passaggio del mouse, punti di interruzione e avanzamento passo passo nell'editor di script | Trova, ripiega e completa sono presenti (vedere [Scrivere ed eseguire script](topic:craftscript)); per il resto, il proprio editor: {{ui:Salva}} e {{ui:Apri}} nel gruppo Script portano gli script dentro e fuori; le funzioni integrate sono elencate in [Il linguaggio CraftScript](topic:craftscript-language) |
| Punti di interruzione e avanzamento passo passo in uno script | `disp` e `fprintf` lungo il percorso; {{key:Mod+Enter}} esegue alcune righe selezionate alla volta |
| Campi e grafici che uno script mostra disegnati nell'area di lavoro Progettazione; script che cambiano i parametri del pezzo | Compaiono nell'area di lavoro Script; gli script leggono i parametri con `param` (vedere [Scrivere ed eseguire script](topic:craftscript)), e li cambiano nella scheda {{ui:Parametri}} |
| Immagini e tabelle affiancate ai grafici; modificare un grafico (zoom, limiti degli assi) prima di salvarlo | Affianca mostra i grafici; salvare un grafico come PNG, SVG o CSV e completarlo altrove |
| numpy e altri pacchetti Python; Python offline; ripiegare Python nell'editor; Pascal Script | La libreria standard di Python, CraftScript e Lua: vedere [Script in Python](topic:craftscript-python) |
| Passare funzioni Lua alle funzioni integrate; chiamare una funzione di libreria da Lua con un nome costruito mentre lo script gira | Scrivere il nome della funzione di libreria nello script (`cs.static_tet(…)`), oppure chiamarla da uno script CraftScript |

## L'app

| Non ancora implementato | Invece, oggi |
|---|---|
| Salvataggio nel cloud, condivisione e cronologia delle versioni | Non ancora disponibile. Salvare i file sul proprio computer e conservare le versioni con il nome |
| PartCraft come app installata su iPad e iPhone | Usare PartCraft nel browser del dispositivo; su Android e su desktop funziona anche in CadCraft Studio (getcadcraft.com/download) |
| Menu di elenco contestuali (clic destro) | Barra degli strumenti e pannello destro. Un anello di comandi al puntatore è costruito, disattivato finché non lo si attiva: [Menu a corona](topic:marking-menu) |
| Lavoro completo offline a partire da un avvio pulito | Solo quando l'app è stata salvata per l'uso offline: vedere [Lavorare offline](common:offline) |

Segnalare ciò che manca di più tramite la pagina di supporto del sito: indirizza ciò che viene dopo.

## Engineer (generatori e campi)

| Non ancora implementato | Invece, oggi |
|---|---|
| Collettori, raccordi e attacchi sullo scambiatore di calore generato; curve di temperatura per la resistenza dei materiali; perdite nei tee nel collettore | I generatori costruiscono il nucleo e i tubi; aggiungere i raccordi in Progettazione; usare i valori a temperatura ambiente del materiale con un coefficiente di sicurezza |
| Aggiungere generatori dalla directory dei complementi con un clic | {{ui:Apri}} nell'area di lavoro Engineer aggiunge un generatore da un file |
| Un file di campo più fine della dimensione di voxel del generatore; leggere file `.vdb` | Salvare un campo più fine da uno script; `.vdb` viene scritto, non letto |
| Calcoli per recipienti a pressione secondo codice | Le formule classiche per parete sottile e parete spessa, con il coefficiente di sicurezza che si sceglie; non un margine di codice |
| Generatori per le altre app | Solo PartCraft in questa versione |
