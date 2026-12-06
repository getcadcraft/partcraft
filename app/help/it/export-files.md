---
title: Esportare per la stampa, STEP e DXF
summary: Esportare il pezzo come STL o 3MF per la stampa 3D, come solido STEP esatto per altri programmi CAD e CAM, e uno schizzo o una faccia piana come DXF per il taglio laser e a getto d'acqua.
keywords: esporta, salva con nome, ifc, bim, set di proprietà, stl, 3mf, stampa 3d, slicer, step, stp, brep, opencascade, step esatto, b-rep, ap242, ap214, cam, officina meccanica, fresatura, dxf, laser, getto d'acqua, cnc, sviluppo piano, profilo, mesh, sfaccettato
from: 5ea83ae3
---

Le esportazioni sono copie in altri formati. Conservare anche il file `.partcraft.json`: è l'unico file che PartCraft può riaprire e modificare.

Tutte le esportazioni lavorano sul pezzo a schermo, in millimetri. In un assieme, STL, 3MF, FBX, STEP e Disegno (PDF) esportano invece l'intero assieme: vedere [Elenco pezzi, viste esplose e pezzi mobili](topic:assembly-bom-explode). Per stampare i pezzi di un assieme, ciascuno appoggiato sul piano, usare {{ui:Parti per la stampa (assieme sul piano)…}}: vedere [Stampare i pezzi di un assieme](topic:print-assembly-parts). Se non c'è ancora un solido: "Non c'è ancora alcun solido da esportare."

## Per la stampa 3D: STL o 3MF

1. Facoltativo: per superfici tonde lisce, cliccare lo spazio vuoto in modo che nulla sia selezionato, e impostare **Curve** su **Fine (128 per giro)** o **Molto fine (256 per giro)** nel pannello destro. STL e 3MF sono sempre fatti di triangoli.
2. Scegliere {{ui:Esporta}}, poi {{ui:STL, per la stampa 3D}} oppure {{ui:3MF, per la stampa 3D}}.
3. Il file viene scaricato. La barra di stato dice, per esempio, "Esportato Part1.stl (binario, mm, Z verso l'alto, 1536 triangoli)."

Entrambi i formati sono **Z verso l'alto**, come si aspettano stampanti e slicer. Il mondo di PartCraft è Y verso l'alto, quindi l'esportazione ruota il pezzo: ciò che punta in alto in PartCraft (perpendicolare al piano Superiore) punta in alto nello slicer, e un pezzo schizzato sul piano Superiore giace piatto sul piano di stampa. Impostare l'orientamento finale nello slicer, se serve.

3MF è un formato più recente e più piccolo che gli slicer leggono con le unità incluse. Usare STL se un programma non accetta 3MF.

Per verificare prima che il pezzo sia chiuso, entri nel piano di stampa della stampante e stia appoggiato su una faccia piana, usare {{ui:Esporta}} › {{ui:Verifica per la stampa 3D (STL o 3MF)…}}: vedere [Preparare un pezzo per la stampa 3D](topic:print-3d).

## Per animazione e programmi di gioco: FBX

Scegliere {{ui:Esporta}} › {{ui:FBX, con materiali e nomi (.fbx)}}. Il file viene scaricato e la barra di stato dice, per esempio, "Esportato Part1.fbx (FBX binario 7.4, millimetri, Y verso l'alto, 12 triangoli, con normali e un materiale)."

- Il file è **FBX 7.4 binario**, in millimetri con i numeri propri del modello, **Y verso l'alto** come lo disegna PartCraft. L'unità e l'asse verticale sono scritti nel file, quindi un programma che converte nella propria unità ottiene la dimensione giusta.
- Un pezzo è un oggetto con nome con le sue normali (le facce piane restano piane, quelle tonde sono lisce; gli spigoli vivi restano vivi) e un materiale con il nome del materiale del pezzo, in grigio acciaio chiaro. Il pezzo non ha coordinate di texture, e il file non ne ha.
- In un assieme esporta ogni posizionamento come oggetto con il nome dell'istanza, sotto un oggetto con il nome dell'assieme. Un pezzo posizionato più volte è una sola forma condivisa.

## Per altri programmi CAD: STEP

Scegliere {{ui:Esporta}}, poi {{ui:STEP AP242 (solido esatto)}}. Scrive il pezzo come un solido esatto, in millimetri, ruotato con Z verso l'alto. Le facce tonde sono scritte come veri cilindri, coni, sfere e tori, con cerchi veri per i loro spigoli, così l'altro programma può selezionare un foro come foro. Un corpo aperto da un file STEP mantiene le facce piane, i cilindri, i coni, le sfere e i tori di quel file, quindi escono esatti anche loro. Le facce senza una tale superficie (il fianco di una spline, un filetto modellato, un corpo da una mesh STL, OBJ o 3MF, la spline di un file STEP, facce per sweep e rivoluzione) restano facce piane sfaccettate nello stesso solido, e la barra di stato dice quante sono. La barra di stato dice, per esempio, "Esportato Flangia.step (AP242, solido esatto, mm, Z verso l'alto): 14 facce sulle loro vere superfici (10 cilindriche, 1 conica, 0 sferiche, 0 toriche), 0 spigoli di curva adattata." Contiene solo il solido: nessuna cronologia, nessuno schizzo, nessun disegno. Se l'altro programma legge solo AP214, scegliere {{ui:STEP AP214 (solido esatto)}}: lo stesso solido in quello schema più vecchio.

Che cosa è esatto e che cosa no:

- Facce piane, cilindri (fori, sporgenze, raccordi su spigoli rettilinei), coni (svasature, conicità), sfere e tori sono esatti, e lo sono anche i loro spigoli rettilinei, circolari ed ellittici. L'impostazione **Curve** non li cambia.
- Dove due facce tonde si incrociano (un foro praticato attraverso un albero), lo spigolo è una curva liscia adattata a entrambe le superfici entro 0,00001 mm; "spigoli di curva adattata" le conta.
- Una cavità chiusa dentro il pezzo viene scritta come vuoto del solido. Più corpi separati vengono scritti come più solidi.
- Un assieme non viene ancora scritto come STEP esatto: esportare ogni pezzo.

È stato verificato rileggendo i file in OpenCascade, che riporta solidi validi con i volumi calcolati a mano. Non è ancora stato aperto in ogni programma CAD o CAM; se uno rifiuta un file, {{ui:STEP (sfaccettato, kernel a mesh)}} scrive la stessa forma come facce piane (negli assi propri di PartCraft, Y verso l'alto), e segnalarlo tramite {{ui:Guida}} › {{ui:Segnala un problema}}.

Per la lavorazione meccanica, l'area di lavoro Produzione scrive anche il solido esatto nelle coordinate di lavoro proprie della predisposizione: vedere [Creare percorsi utensile e G-code](topic:manufacture#exact-step-for-the-shop).

## Per programmi basati su OpenCASCADE: BREP

Scegliere {{ui:Esporta}}, poi {{ui:BREP (OpenCASCADE B-rep)}}. Scrive lo stesso solido esatto dello STEP qui sopra come B-rep testuale di OpenCASCADE (`.brep`), in millimetri, Z verso l'alto, con le curve su ogni faccia e le cuciture che quel formato richiede. [Aprire e salvare un file BREP di OpenCASCADE](topic:brep-files) spiega cosa contiene e in cosa si differenzia dallo STEP.

## Per programmi BIM: IFC con ogni proprietà

Scegliere {{ui:Esporta}}, poi {{ui:IFC 4 (con ogni proprietà)}}, e scegliere la {{ui:Versione IFC}}: {{ui:IFC 4.3 (ADD2)}} oppure {{ui:IFC4 (ADD2 TC1)}} (l'ultima scelta è evidenziata; il Pacchetto varianti ha la stessa scelta). IFC 4.3 viene scritto come IFC4, poi portato alla 4.3 con ogni valore verificato rispetto allo schema 4.3; la barra di stato dice quante note ha prodotto lo spostamento e mostra le prime. Scrive il pezzo come elemento IFC 4 per modelli di edifici e impianti, la sua forma come triangoli (Z verso l'alto, millimetri), con ciò che PartCraft sa di esso come set di proprietà:

| Set di proprietà | Contiene |
|---|---|
| **PartCraft_Part** | Nome, materiale e sua densità, la configurazione attiva, quanti corpi; in un assieme anche il numero parte e la descrizione |
| **PartCraft_Parameters** | Ogni parametro del pezzo con il suo valore; l'espressione di una formula e una nota stanno nella descrizione della proprietà |
| **PartCraft_TitleBlock** | I campi del cartiglio del disegno che avete compilato (titolo, numero del disegno, revisione, azienda, disegnato, controllato e approvato da, data, finitura, tolleranza generale) e il formato del foglio |
| **Qto_BuildingElementProxyQuantities**, **PartCraft_Quantities** | Volume, area superficiale, massa (con un materiale) e dimensioni complessive |

Il materiale è collegato come materiale IFC, e il numero del disegno è il tag dell'elemento. In un assieme, ogni pezzo viene scritto una volta come tipo che contiene le sue proprietà, e ogni copia viene posizionata dove la posiziona l'assieme con i propri valori in **PartCraft_Instance**: il suo nome, il suo numero d'ordine nella distinta base, e se è il pezzo fissato a terra.

## Per profili di taglio laser, a getto d'acqua o CNC: DXF

Due tipi di DXF, nella versione R12 (che ogni programma CAD e CAM apre) oppure DXF 2000 ({{ui:DXF 2000}} nel menu Esporta, che scrive spline e polilinee vere per i programmi più recenti; uno sviluppo piano ha il suo {{ui:Salva DXF 2000}}):

### Uno schizzo

1. Selezionare lo schizzo nella cronologia (oppure averlo aperto).
2. Scegliere {{ui:Esporta}}, poi {{ui:DXF dello schizzo o della faccia piana}}. (Il pannello destro dello schizzo ha anche {{ui:Esporta come DXF}}.)

Si ottiene `<pezzo> - <schizzo>.dxf` nelle coordinate proprie dello schizzo: linee, archi e cerchi veri sul layer **PROFILE**, la geometria di costruzione su **CONSTRUCTION**, i punti liberi su **POINTS**.

### Una faccia piana del solido

1. Cliccare una faccia piana nella vista (per esempio la parte superiore di una piastra con fori).
2. Scegliere {{ui:Esporta faccia come DXF}} nel pannello destro, oppure {{ui:Esporta}}, poi {{ui:DXF dello schizzo o della faccia piana}}.

Si ottiene `<pezzo> - faccia.dxf`: il contorno della faccia e ogni foro al suo interno. Un foro tondo (un intero cerchio dove un cilindro incontra la faccia: un foro praticato, oppure un foro di un file STEP aperto) viene scritto come cerchio vero con il centro e il raggio propri del foro. Ogni altro contorno è una polilinea chiusa, e i suoi spigoli tondi (angoli arrotondati, asole, archi) sono le loro facce, quindi impostare prima **Curve** su Fine se la fresa li segue da vicino. La barra di stato dice quanti contorni, quanti sono cerchi veri, e l'area della faccia.

Se non è selezionato né uno schizzo né una faccia piana: "Aprire o selezionare uno schizzo, oppure scegliere una faccia piana, per esportare il DXF."

## Un disegno

Il disegno PDF ha la sua guida: [Creare un foglio di disegno](topic:drawing-pdf).

## Formati non disponibili

glTF, OBJ, IGES e Parasolid non vengono esportati in questa versione. DWG viene scritto solo dal pacchetto di varianti, come foglio di disegno: vedere [Creare un pacchetto di varianti dalle configurazioni](topic:variant-pack). Vedere [Formati di file](topic:file-formats).
