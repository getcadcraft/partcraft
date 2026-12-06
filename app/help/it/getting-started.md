---
title: Iniziare con PartCraft
summary: Cosa fa oggi PartCraft, cosa richiede il browser, e un primo pezzo in dieci minuti, dallo schizzo al file salvato.
keywords: inizio, primo avvio, avvio rapido, introduzione, guida, primo pezzo, piastra, parametrico, modellatore di pezzi
from: 15ba743c
---

PartCraft è l'app per pezzi e assiemi parametrici della famiglia CadCraft. Si disegna uno schizzo 2D, lo si vincola con relazioni e quote, lo si trasforma in un solido con funzioni come estrudi, rivoluzione e foro, e si cambia in seguito qualsiasi numero: il pezzo si ricostruisce dalla sua cronologia. I pezzi poi entrano negli assiemi, dove i giunti li posizionano e permettono di verificarne il movimento.

Cosa fa questa versione:

| Lavoro | Cosa si ottiene |
|---|---|
| Schizzi | Linee, rettangoli, cerchi, archi, punti e linee di mezzeria, con relazioni e quote, e uno stato in tempo reale: sottodefinito, completamente definito o sovradefinito |
| Funzioni solide | Estrudi, taglia, rivoluzione, taglio di rivoluzione, fori semplici e svasati, serie lineari e circolari, specchio, raccordi e smussi su spigoli rettilinei tra facce piane, e gusci e sformi su facce piane. Sweep, loft e le altre funzioni che richiedono un kernel esatto non sono ancora implementate in questa versione: vedere [Cosa non è ancora implementato](topic:not-built-yet) |
| Cronologia | Modificare i numeri di ogni funzione, sopprimere, riportare indietro, riordinare ed eliminare, con annullamento |
| Assiemi | Pezzi uniti con giunti rigidi, rotoidali e a scorrimento, un controllo di interferenze e un controllo del movimento |
| Disegni | Uno o più fogli con viste frontali, superiori, destre e isometriche, sezioni, dettagli, viste ausiliarie, interrotte e di sviluppo che si possono spostare, dimensioni complessive, riferimenti, cornici di controllo delle caratteristiche e simboli di finitura superficiale, esportati come PDF |
| File | Propri file di pezzi e assiemi; in uscita STL, 3MF, STEP esatto, DXF e PDF |

Tutto funziona nel browser, sul proprio computer. **Nulla viene caricato.** Per sapere dove finiscono i file: [File: apertura, salvataggio ed esportazione](topic:files).

## Cosa serve

- Un Chrome, Edge, Firefox o Safari aggiornato con **WebGL** (grafica 3D) e **WebAssembly** attivi. Entrambi sono attivi per impostazione predefinita. La geometria solida è costruita da un kernel a mesh WebAssembly che si carica con l'app: vedere [Il kernel a mesh](topic:solid-kernels).
- Il mouse è la scelta più facile. Un trackpad funziona, e gli schermi touch vanno bene per guardare e per schizzi semplici: vedere [Trackpad, tocco e schermi piccoli](topic:trackpad-and-touch).
- Uno schermo largo almeno 1280 pixel mostra tutta la barra degli strumenti su una riga. Le finestre più strette fanno scorrere la barra di lato; su un telefono i pannelli si aprono come fogli da una barra in basso.

Altro sui browser: [Browser e computer](common:browsers).

:::note
PartCraft gira nel browser, e sul desktop dentro CadCraft Studio. Il salvataggio in cloud non è ancora disponibile: si aprono pezzi dal proprio computer e li si salvano di nuovo lì come file.
:::

## Aprire PartCraft

1. Aprire PartCraft.
2. Attendere mentre lo schermo dice "Caricamento del kernel solido…". La prima volta richiede un momento.
3. Si vede una vista 3D vuota con tre piani base, la cronologia a sinistra ("Part1", poi Piano anteriore, Piano superiore, Piano destro) e un riquadro nella vista intitolato "Avvia un pezzo".
4. Il chip vicino all'estremità destra della barra di stato dice "Kernel a mesh": PartCraft costruisce ogni pezzo con il kernel a mesh in questa versione, quindi le facce tonde sono facce piane. Si può iniziare subito a modellare.

Se la vista dice che il browser non può mostrare il 3D, o che il kernel non si è caricato, vedere [Risoluzione dei problemi](topic:troubleshooting#the-app-does-not-start).

## Il primo pezzo: una piastra con un foro

Si farà una piastra di 60 × 40 mm, spessa 10 mm, con un foro passante da 6 mm. Le unità sono millimetri.

### Schizzare il contorno

1. Cliccare **Piano anteriore** nella cronologia a sinistra. Il piano si evidenzia nella vista.
2. Scegliere {{ui:Schizzo}} nella barra degli strumenti, oppure premere {{key:S}}. La vista si gira per guardare il piano direttamente, e lo strumento Linea è attivo.
3. Premere {{key:R}} per lo strumento Rettangolo.
4. Spostare il puntatore sull'origine (la piccola croce rossa circondata da un cerchio). Compare un piccolo quadrato che indica l'aggancio. Cliccare.
5. Spostarsi in alto e a destra e cliccare di nuovo. Si ha un rettangolo. Le sue linee sono blu: il blu significa che possono ancora muoversi.

### Dare le dimensioni

1. Premere {{key:D}} per lo strumento Quota.
2. Cliccare la linea superiore, poi cliccare un po' sopra di essa. Si apre una casella numerica con la lunghezza attuale.
3. Digitare `60` e premere {{key:Enter}}. Il rettangolo diventa largo 60 mm.
4. Cliccare la linea sinistra, poi cliccare un po' a sinistra di essa. Digitare `40` e premere {{key:Enter}}.

Il chip in alto a sinistra della vista ora dice **Completamente definito** e le linee diventano nere (nere sul tema Carta, chiare sul tema Modello). Ogni punto e ogni misura è fissato.

:::tip
Se si è iniziato il rettangolo lontano dall'origine, il chip dice ancora "Sottodefinito · 2 gradi di libertà". Premere {{key:S}} per Seleziona, cliccare un angolo, {{key:Shift}}+clic sull'origine, poi scegliere {{ui:• Coincidente}} nel pannello destro.
:::

### Estrudere

1. Scegliere {{ui:Esci}} nella barra degli strumenti, oppure premere {{key:Esc}} finché lo schizzo si chiude (di solito due volte).
2. Scegliere {{ui:Estrudi}}. Compare un solido di 10 mm. "Extrude1" si aggiunge alla cronologia, con "Sketch1" rientrato sotto di essa.
3. Il pannello destro mostra le impostazioni dell'estrusione. Per cambiare lo spessore, digitare un nuovo numero in **Profondità (mm)** e premere {{key:Enter}} oppure {{key:Tab}}. Il pezzo si ricostruisce subito.

### Aggiungere il foro

1. Cliccare la grande faccia piana sulla parte anteriore della piastra (la fine dell'estrusione). L'intera faccia si evidenzia e il pannello destro dice **Faccia**.
2. Scegliere {{ui:Schizzo su questa faccia}} nel pannello destro.
3. Premere {{key:P}} per lo strumento Punto e cliccare vicino al centro della faccia.
4. Scegliere {{ui:Esci}}.
5. Scegliere {{ui:Foro}}. Un foro da 6 mm attraversa la piastra. Cambiare **Diametro (mm)** nel pannello destro se si vuole.

Il riquadro **Pezzo** in basso a sinistra ora riporta un volume, un'area superficiale, le dimensioni (60 × 40 × 10 mm) e "Fori passanti: 1".

### Salvare

1. Premere {{key:Mod+S}} oppure scegliere {{ui:Salva}}.
2. Il browser scarica `Part1.partcraft.json` nella sua cartella dei download. Il file contiene l'intera cronologia: riaprirlo con {{ui:Apri}} per continuare a modificare.

Per rinominare prima il pezzo, cliccare uno spazio vuoto nella vista in modo che nulla sia selezionato, e digitare un nuovo **Nome** nel pannello destro.

## Dove andare dopo

- [Disegnare il primo schizzo](topic:sketch-basics) e [Definire completamente uno schizzo](topic:relations-dimensions) spiegano bene lo schizzatore.
- [Modificare un pezzo attraverso la sua cronologia](topic:edit-history) mostra come modificare ciò che si è costruito.
- [Arrotondare, smussare e svuotare](topic:fillet-chamfer-shell) e [Creare un disegno](topic:drawing-pdf) completano il pezzo. [Cosa non è ancora implementato](topic:not-built-yet) elenca ciò che questa versione non fa, come sweep e loft.
- [Provenienza da un altro modellatore parametrico](topic:coming-from) elenca le abitudini che qui funzionano diversamente.
- [Tasti e mouse](topic:keyboard) è l'elenco completo delle scorciatoie.
- [Usare la guida](common:help).
