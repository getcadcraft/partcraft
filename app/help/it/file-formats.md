---
title: Formati di file
summary: Ogni file che PartCraft legge e scrive, con estensioni, unità, assi e ciò che ciascuno mantiene o perde.
keywords: formati, tipi di file, estensioni, usd, usdz, 3dm, ifc, bim, partcraft.json, partcraft-asm.json, stl, 3mf, obj, mesh, step, stp, brep, opencascade, ap242, dxf, r12, pdf, gltf, obj, iges, unità, z verso l'alto
from: b5c3d32c
---

| Formato | Estensione | Apri | Salva o esporta | Unità | Asse verticale | Mantiene |
|---|---|---|---|---|---|---|
| Pezzo PartCraft | `.partcraft.json` | Sì | {{ui:Salva}} | mm | Y | L'intera cronologia: schizzi, relazioni, quote, funzioni, soppressioni, rollback, impostazione delle curve, impostazioni del disegno e GD&T, testo STEP importato in una versione precedente |
| Assieme PartCraft | `.partcraft-asm.json` | Sì | {{ui:Salva}} in un assieme | mm | Y | Ogni pezzo (incorporato), le copie e le loro posizioni, i giunti |
| STL (binario o testo) | `.stl` | Sì, come corpo solido: [Aprire un STL, OBJ o 3MF](topic:open-meshes) | {{ui:STL, per la stampa 3D}} | mm (chiesto all'apertura) | Z | Solo i triangoli del solido |
| 3MF | `.3mf` | Sì, come corpo solido | {{ui:3MF, per la stampa 3D}} | mm (indicato nel file) | Z | Il solido come un oggetto mesh |
| FBX | `.fbx` | No | {{ui:FBX, con materiali e nomi}} | mm (indicato nel file) | Y | Nomi, normali, un materiale e (in un assieme) i posizionamenti |
| OBJ | `.obj` | Sì, come corpo solido (solo facce) | No | chiesto all'apertura | Z o Y | |
| STEP (AP203, AP214, AP242) | `.step`, `.stp` | Sì, come corpo solido letto come triangoli (le facce curve sono disegnate come facce; le facce piane, i cilindri, i coni, le sfere e i tori del file sono conservati per l'esportazione esatta): [Aprire un file STEP](topic:import-step) | | mm (dall'unità del file) | Z, o Y se lo si indica | I solidi e i corpi di superficie, assiemi con ogni pezzo nella sua posizione; nessun colore, nome, albero dell'assieme o PMI |
| BREP (OpenCASCADE) | `.brep` | Sì, come corpo solido letto come triangoli (le facce curve sono disegnate come facce; le facce piane, i cilindri, i coni, le sfere e i tori del file sono conservati per l'esportazione esatta): [Aprire e salvare un file BREP di OpenCASCADE](topic:brep-files) | {{ui:BREP (OpenCASCADE B-rep)}} | mm (il formato non ne ha: chiesto) | Z, o Y se lo si indica | I solidi, le shell e le facce con i loro posizionamenti e vuoti; nessun colore, nome o albero dell'assieme |
| `.3dm` | `.3dm` | Sì, come un solo corpo solido dalle sue mesh e superfici (mesh di resa salvate, altrimenti tessellate): [Aprire un modello .3dm](topic:open-3dm-files) | | Dall'unità del file | Z, o Y se lo si indica | Mesh, polisuperfici, estrusioni e posizionamenti di blocchi come un solo corpo; nessuna curva, colore, layer o nome |
| Progetto .sc | `.sc` `.solidcraft` | Sì, dai solidi salvati nel file, come assieme o come un pezzo, costruito con il kernel a mesh (sfaccettato, non esatto); la geometria esatta si può salvare come STEP: [Aprire un file di progetto .sc](topic:open-sc-files) | No | mm | Z | Corpi con nomi e un colore ciascuno, e l'elenco delle funzioni da leggere; nessuna cronologia modificabile, schizzi, giunti o disegni. Un file senza solidi salvati mostra solo il suo elenco di funzioni e i file importati |
| Pezzo e assieme SolidWorks | `.sldprt` `.sldasm` | Sì, come nuovo pezzo o assieme, costruito con il kernel a mesh (sfaccettato, non esatto): [Aprire file .sldprt e .sldasm](topic:open-solidworks-files) | No | mm | Y | Corpi solidi; i pezzi di un assieme nelle loro posizioni quando si scelgono anche i file dei pezzi; l'elenco delle funzioni da leggere. Nessuna cronologia modificabile, schizzi, accoppiamenti, colori o disegni. Non tutti i file si aprono |
| FreeCAD | `.FCStd` | Sì, come nuovo pezzo, costruito con il kernel a mesh (sfaccettato, non esatto): [Aprire un file FreeCAD](topic:open-fcstd-files) | No | mm | Z | Corpi solidi dalle loro forme memorizzate, schizzi, e la cronologia delle funzioni di un corpo quando ogni passo corrisponde; nessun colore, formula, assieme o disegno |
| STEP AP242, esatto | `.step` | | {{ui:STEP AP242 (solido esatto)}} | mm | Z | Un solido esatto: facce piane, cilindri, coni, sfere e tori sulle loro superfici vere, cerchi e rette veri come spigoli; i fianchi a spline, i filetti modellati, i corpi da file mesh e le facce a spline di un file STEP restano facce. Lo STEP da usare per altri programmi CAD e CAM |
| BREP, esatto | `.brep` | | {{ui:BREP (OpenCASCADE B-rep)}} | mm | Z | Lo stesso solido esatto dello STEP esatto, come B-rep testuale di OpenCASCADE: superfici e curve di spigolo vere, una curva su ogni faccia, cuciture dove una faccia tonda si chiude su se stessa: [Aprire e salvare un file BREP di OpenCASCADE](topic:brep-files) |
| STEP AP214, esatto | `.step` | | {{ui:STEP AP214 (solido esatto)}} | mm | Z | Lo stesso solido esatto nel più vecchio schema AP214, per programmi che leggono solo quello |
| STEP AP242, sfaccettato | `.step` | | {{ui:STEP (sfaccettato, kernel a mesh)}} | mm | Y | Un solido chiuso di facce piane: superfici tonde come facce. Per un programma che rifiuta il file esatto |
| STEP AP214, sfaccettato | `.step` | | {{ui:STEP AP214 (sfaccettato, kernel a mesh)}} | mm | Y | Lo stesso solido nel più vecchio schema AP214, per programmi che leggono solo quello |
| Pacchetto USD | `.usdz` | No | {{ui:Pacchetto USD (.usdz)}} | m | Z | Il solido con il suo materiale, volume e massa; un assieme con ogni pezzo una volta e ogni copia posizionata: [Esportare come USD](topic:usd) |
| IFC 4 | `.ifc` | No | {{ui:IFC 4 (con ogni proprietà)}} | mm | Z | La forma come triangoli, il materiale, ogni parametro, il cartiglio, le quantità; i pezzi di un assieme come tipi e le copie posizionate |
| DXF, come schizzo | `.dxf` | Sì, come schizzo su un piano scelto: linee, archi, cerchi, polilinee, ellissi, spline, punti, copie di blocchi; unità dal file o dalla scelta: [Aprire un disegno DXF come schizzo](topic:open-dxf-sketch) | | mm (dall'unità del file) | Gli assi x, y del piano dello schizzo | DXF testuale e binario; nessun testo, quote o tratteggi |
| DXF 2000, schizzo o faccia | `.dxf` | No | {{ui:DXF 2000}} | mm | Assi x, y propri dello schizzo o della faccia | Come R12, con spline vere (uno schizzo) e polilinee chiuse (una faccia) |
| DXF R12, schizzo | `.dxf` | No | {{ui:DXF dello schizzo o della faccia piana}} con uno schizzo selezionato | mm | Assi x, y propri dello schizzo | Linee, archi e cerchi veri, punti; layer PROFILE, CONSTRUCTION, POINTS |
| DXF R12, faccia | `.dxf` | No | {{ui:DXF dello schizzo o della faccia piana}} con una faccia piana scelta | mm | Assi x, y propri della faccia | I contorni della faccia: fori tondi come cerchi veri, il resto come polilinee chiuse (spigoli tondi come facce) |
| PDF disegno | `.pdf` | No | {{ui:Disegno (PDF): viste, sezione, dettaglio, GD&T}} | mm su un foglio A3 | | Viste frontali, superiori, destre, isometriche, in sezione e di dettaglio disegnate dalle facce, spigoli nascosti, dimensioni complessive, simboli GD&T, cartiglio |

## I file di PartCraft

Sono entrambi testo semplice (JSON). Il solido non viene mai memorizzato: PartCraft lo ricostruisce dalla cronologia, quindi i file restano piccoli e corrispondono sempre alla cronologia.

- Ogni file ha un numero di versione. Questa build scrive ogni file di pezzo con la versione più bassa che contiene ciò che usa (da 2 a 5; un corpo ricavato da una mesh richiede 5) e apre ogni versione più vecchia. Un file di un PartCraft più recente viene rifiutato con un messaggio che indica entrambe le versioni.
- Ogni valore viene verificato all'apertura del file. I nomi perdono i caratteri di controllo; numeri fuori intervallo, riferimenti a funzioni mancanti e tipi di funzione sconosciuti vengono rifiutati con un motivo chiaro.
- Non modificare questi file a mano, a meno di conoscerne il formato. Un file che non supera le verifiche non si apre.
- Un pezzo con un grande solido STEP importato in una versione precedente può superare i 50 MB, il massimo che PartCraft apre come file di pezzo (vedere [Risoluzione dei problemi](topic:troubleshooting#file-problems)).

## Facce ed esattezza

STL e 3MF sono sempre fatti di facce, all'impostazione **Curve**, e così lo è il DXF di faccia tranne per i fori tondi, che sono cerchi veri. Il DXF dello schizzo ha archi e cerchi veri, perché viene direttamente dallo schizzo. Questa versione costruisce ogni pezzo con il kernel a mesh, quindi anche le viste del disegno (sezioni comprese) sono sfaccettate. L'esportazione STEP esatta è l'eccezione: il kernel conosce la superficie vera di ogni faccia dallo schizzo (o dal file STEP da cui è stato aperto un corpo), quindi le facce tonde vengono scritte come veri cilindri, coni, sfere e tori, qualunque sia l'impostazione di **Curve** (vedere [Esportare per la stampa, STEP e DXF](topic:export-files#for-other-cad-programs-step)).

## Non supportato in questa versione

| Formato | Stato |
|---|---|
| IGES, OpenUSD, Fusion, Inventor, CATIA V5, NX, Creo, Solid Edge, ACIS, Creo View, eDrawings, Alibre, IronCAD (solo apertura) | Sì, come corpo solido fatto di triangoli, tramite il motore di conversione (build di laboratorio): [Aprire IGES, Inventor, Fusion, CATIA e altri file CAD](topic:open-other-cad-files). Millimetri. Nessuna cronologia, schizzo, colore o nome; i corpi che sono solo superfici o mesh vengono esclusi; il rapporto di ogni lettore dice quanto è stato provato |
| glTF, Parasolid (in entrata o uscita); salvataggio di IGES e ACIS; esportazione OBJ | Non implementato |
| DWG | Scritto solo dal [pacchetto di varianti](topic:variant-pack), come foglio di disegno di ogni configurazione. Non letto, e nessun'altra esportazione. Esportare DXF; ogni programma CAD apre il DXF R12 |
| STEP di assieme e disegno di un assieme | Non ancora implementati. Esportare ogni pezzo come STEP esatto; STL, 3MF e distinta base si esportano da un assieme |
| File nativi di pezzi e assiemi di altri programmi (tranne `.3dm`, che si apre come un corpo, `.FCStd` di FreeCAD, che si apre come pezzo, progetti `.sc` / `.solidcraft`, che si aprono dai solidi salvati, e `.sldprt` / `.sldasm`, che si aprono come corpi di triangoli) | Non implementato |

Vedere [Cosa non è ancora implementato](topic:not-built-yet).
