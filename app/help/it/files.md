---
title: File: apertura, salvataggio ed esportazione
summary: I file di pezzi e assiemi che PartCraft apre e salva, ogni formato di esportazione e ciò che mantiene, dove finiscono i file, e cosa cambia offline o tra browser diversi.
keywords: apri, salva, esporta, scarica, file, partcraft.json, file di assieme, stl, 3mf, step, dxf, pdf, dove sono i miei file, offline, salva con nome
from: b104fb50
---

PartCraft lavora su file del proprio computer. Non carica mai un pezzo, e non sono coinvolti account o archiviazione cloud. Il salvataggio in cloud non è ancora disponibile.

## Cosa apre PartCraft

| File | Estensione | Come |
|---|---|---|
| Un pezzo PartCraft | `.partcraft.json` | {{ui:Apri}}, {{key:Mod+O}}, oppure trascinarlo sulla vista 3D |
| Un assieme PartCraft | `.partcraft-asm.json` | Lo stesso: PartCraft riconosce di che tipo è |
| Un solido STEP | `.step`, `.stp` | Un corpo solido letto come triangoli: [Aprire un file STEP e costruirci sopra](topic:import-step) |

Le mesh STL, OBJ e 3MF si aprono anch'esse come corpi solidi ([Aprire un STL, OBJ o 3MF](topic:open-meshes)), e così i file `.3dm` ([Aprire un modello .3dm](topic:open-3dm-files)). I file FreeCAD `.FCStd` si aprono come nuovo pezzo con i loro corpi e schizzi, e una cronologia delle funzioni dove corrisponde ([Aprire un file FreeCAD](topic:open-fcstd-files)). I file di progetto `.sc` e `.solidcraft` si aprono dai solidi salvati al loro interno, come assieme o come pezzo ([Aprire un file di progetto .sc](topic:open-sc-files)). Un DXF si apre come schizzo ([Aprire un disegno DXF come schizzo](topic:open-dxf-sketch)). I pezzi `.sldprt` e gli assiemi `.sldasm` si aprono come corpi fatti di triangoli ([Aprire file .sldprt e .sldasm](topic:open-solidworks-files)). IGES, OpenUSD, Fusion, Inventor, CATIA, NX, Creo, ACIS, Alibre, IronCAD e alcuni altri file di pezzi di programmi diversi si aprono come corpi solidi tramite il motore di conversione ([Aprire IGES, Inventor, Fusion, CATIA e altri file CAD](topic:open-other-cad-files)). Gli altri file non si possono aprire (vedere [Cosa non è ancora implementato](topic:not-built-yet)).

Regole all'apertura:

- Il nome di un file di pezzo o di assieme deve terminare con `.json`, e il file deve essere sotto i 50 MB.
- I file vengono verificati prima che qualcosa venga mostrato. Un file danneggiato o modificato viene rifiutato con un motivo chiaro, per esempio "Questo non è un file PartCraft."
- Un file salvato da un PartCraft più recente viene rifiutato: "Questo file è stato salvato da un PartCraft più recente (versione file 3); questo legge la versione 2." I file più vecchi si aprono.
- Se il pezzo a schermo ha modifiche non salvate, PartCraft lo chiede prima: {{ui:Annulla}}, {{ui:Scarta modifiche}} oppure {{ui:Salva prima}}.

## Salvataggio

{{ui:Chiudi}} nel gruppo {{ui:File}} chiude il pezzo aperto e ne lascia uno nuovo e vuoto, chiedendo prima se ci sono modifiche non salvate.

{{ui:Salva}} oppure {{key:Mod+S}} salva ciò che è a schermo:

- Su un pezzo: `<nome pezzo>.partcraft.json`, la cronologia completa (schizzi, relazioni, quote, funzioni, la posizione di rollback), le sezioni, i dettagli e le note GD&T del foglio di disegno, e il testo completo di ogni solido STEP importato in una versione precedente. Le funzioni che questa versione non può costruire vengono salvate inalterate. Il solido in sé non viene memorizzato; PartCraft lo ricostruisce dalla cronologia quando il file si apre.
- In un assieme: `<nome assieme>.partcraft-asm.json`, con **ogni pezzo al suo interno**. Un solo file contiene l'intero assieme, quindi lo si può inviare da solo.

Il salvataggio è un **download**. Il browser mette il file nella sua cartella dei download, oppure chiede dove metterlo se è impostato così. Salvando di nuovo si crea un nuovo download; il browser può chiamarlo `Part1 (1).partcraft.json` invece di sostituire il vecchio. Rinominare o spostare i file in {{pick:mac=Finder|windows=Esplora file|linux=il gestore di file}} come si preferisce.

Nel nome del file, i caratteri diversi da lettere, cifre, spazi, `_`, `.` e `-` nel nome del pezzo diventano `_`.

:::tip
La maggior parte dei browser ha un'impostazione che chiede dove salvare ogni download. Attivarla se si vuole una scelta "Salva con nome" ogni volta: in Chrome e Edge si trova in Download nelle impostazioni; in Firefox in Generale, File e applicazioni; in Safari in Generale, posizione di download dei file.
:::

Per saperne di più su dove vanno i download e come tenere i file al sicuro: [Dove finiscono i file](common:your-files).

## Esportazione

Il menu {{ui:Esporta}} scrive altri formati. Ciascuno è un download, con il nome del pezzo.

| Voce di menu | File | Cosa contiene |
|---|---|---|
| {{ui:STL, per la stampa 3D}} | `<nome>.stl` | STL binario dei triangoli del solido, in millimetri, **Z verso l'alto** |
| {{ui:3MF, per la stampa 3D}} | `<nome>.3mf` | 3MF con il solido come un oggetto, in millimetri, **Z verso l'alto** |
| {{ui:STEP AP242 (solido esatto)}} | `<nome>.step` | Un solido esatto, in millimetri, Z verso l'alto: facce tonde come veri cilindri, coni, sfere e tori. Lo STEP da usare per altri programmi CAD e CAM |
| {{ui:STEP AP214 (solido esatto)}} | `<nome>.step` | Lo stesso solido esatto nel più vecchio schema AP214 |
| {{ui:STEP (sfaccettato, kernel a mesh)}} | `<nome>.step` | Un solido fatto di facce piane dalla mesh: **le superfici tonde sono tante piccole facce piane**. In millimetri, negli assi propri di PartCraft (Y verso l'alto). Per un programma che rifiuta il file esatto |
| {{ui:DXF dello schizzo o della faccia piana}} | `<nome> - <schizzo>.dxf` oppure `<nome> - faccia.dxf` | DXF R12. Uno schizzo: linee, archi, cerchi e punti nelle coordinate proprie dello schizzo, sui layer PROFILE, CONSTRUCTION e POINTS. Una faccia piana scelta: i suoi contorni come polilinee chiuse (spigoli tondi come le loro facce) |
| {{ui:Disegno (PDF): viste, sezione, dettaglio, GD&T}} | `<nome> - disegno.pdf` | Il foglio di disegno A3: tre viste, isometrica, sezione e dettaglio se impostati, dimensioni complessive, simboli GD&T, cartiglio |

:::note
{{ui:STEP AP242 (solido esatto)}} scrive fori, sporgenze, raccordi, coni, sfere e tori sulle loro superfici vere, così un altro programma può selezionare un foro come cilindro; **Curve** non lo cambia. I fianchi a spline, i filetti modellati e le mesh importate non hanno una superficie esatta e restano facce piane nello stesso solido; la barra di stato dice quante sono. {{ui:STEP (sfaccettato, kernel a mesh)}} scrive ogni faccia tonda come facce.
:::

- Le esportazioni riguardano il pezzo a schermo. L'esportazione è disattivata in un assieme; non esiste ancora un'esportazione di assieme.
- STL, 3MF, lo STEP sfaccettato e il DXF di faccia sono sempre fatti di facce. L'impostazione **Curve** (nel pannello destro con nulla selezionato) ne stabilisce la finezza, da 32 a 256 facce per giro. Scegliere Fine o Molto fine prima di esportare STL o 3MF per una stampa liscia.
- Il PDF del disegno usa il carattere Helvetica integrato del lettore. I caratteri che non può mostrare vengono stampati come "?".

Passo per passo: [Esportare per la stampa, STEP e DXF](topic:export-files) e [Creare un foglio di disegno](topic:drawing-pdf).

## Lavoro non salvato

- PartCraft conserva una copia di recupero del pezzo o dell'assieme aperto in questo browser un attimo dopo ogni modifica, così un arresto anomalo o una scheda chiusa non fanno perdere nulla: la volta successiva che si apre PartCraft chiede "Recuperare il lavoro?". Non è un salvataggio: salvare su un file per conservare il lavoro. Vedere [Recuperare il lavoro non salvato](common:recover).
- Se si tenta di chiudere la scheda o di ricaricare con modifiche non salvate, il browser chiede "Lasciare il sito?". È la finestra del browser; PartCraft non può cambiarne il testo.
- {{ui:Nuovo}}, {{ui:Apri}} e la chiusura di un assieme chiedono prima di scartare modifiche non salvate.

## Online e offline

Tutto avviene sul proprio computer: il kernel a mesh (un programma WebAssembly) viene scaricato con l'app e costruisce la geometria localmente, e i file vengono letti e scritti sul disco. Nessun dato di pezzi passa per la rete. Vedere [Il kernel a mesh](topic:solid-kernels).

Per lavorare senza alcuna connessione, salvare PartCraft per l'uso offline mentre si è online: scegliere {{ui:Salva per l'uso offline}} nella barra dell'app e attendere mentre conta ("Salvataggio 40 di 212") finché non dice **Offline pronto**. La copia salvata comprende la libreria 3D e il kernel a mesh, quindi dopo funzionano modellazione, salvataggio, ogni esportazione e i disegni, senza rete. Se dice **Impossibile salvare**, cliccarlo per riprovare mentre si è online; **Offline non disponibile** significa che questa finestra del browser non può conservare una copia (finestre private e alcuni computer gestiti). Con la copia salvata, cliccare **Offline pronto** offre {{ui:Salva di nuovo (scarica la versione più recente)}} e {{ui:Rimuovi la copia offline}}. Dettagli: [Lavorare offline](common:offline).

:::online
Sei online. Anche senza aver salvato per l'uso offline, una volta che PartCraft è caricato e il chip della barra di stato dice "Kernel a mesh", si può continuare a lavorare se la connessione cade. Basta non ricaricare la pagina finché non si torna online.
:::

:::offline
Sei offline. Se PartCraft è già aperto, continuare a lavorare; salvataggio ed esportazione funzionano ancora. Se la barra dell'app dice **Offline pronto**, PartCraft si apre anche da zero senza connessione; altrimenti non ricaricare questa scheda.
:::

## Differenze tra browser

- **Download.** Ogni browser ha la propria cartella dei download e il proprio modo di chiedere. Se un browser chiede se questo sito può scaricare file, consentirlo, altrimenti salvataggio ed esportazione non funzionano.
- **Trascinamento** di un file sulla vista funziona in Chrome, Edge, Firefox e Safari.
- **File da telefono o tablet.** Su iPhone e iPad, Apri mostra l'app File; i file salvati vanno in File, Download. Su Android vanno nella cartella Download.

Il contenuto dei file non cambia tra browser o sistemi operativi.
