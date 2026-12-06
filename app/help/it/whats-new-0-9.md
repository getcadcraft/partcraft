---
title: Novità della 0.9 (precedente)
summary: PartCraft 0.9 aggiunge raccordi tra facce e ispessimento in solidi, assiemi di migliaia di pezzi, un archivio Documenti con revisioni, un complemento Solid FEM per lo sforzo, dieci metodi per gli archi, dimensioni UK dei profilati in acciaio, una fase di stampa e complementi per la stampa in resina.
keywords: novità 0.9, versione precedente, novità, registro modifiche, note di rilascio, 0.9, raccordo tra facce, sfera rotolante, raccordo di più spigoli, ispessisci, solido da superfici, guscio step, solido iges, raccordi da scansione, assieme grande, visualizzazione leggera, 20000 pezzi, documenti, archivio, estrazione, revisione, rilascio, dove è usato, link rhino, grasshopper, 3dm, cursori, officina, coda di lavoro, solid fem, elementi finiti, von mises, frequenza naturale, metodi degli archi, 3 punti, profilati UK, libro blu, fase di stampa, resina, goo, ctb, piano, appiattisci, novità, registro modifiche, cambiamenti, 0.8, 0.8.1, versione, nuove funzioni, analisi dal vivo, aggiorna mentre modifico, rompi, cosa cede per primo, fattore di carico, non lineare, snervamento, deformazione plastica, contatto, calculix, studio di moto, gioco, superfici, nurbs, fair, scafo, zebra, engineer, generatore, corpo generato, schizzo da una foto, scala per la stampa, dividi per la stampa, ritiro, lastre annidate, g-code, disegno, quota i fori, assistente, mcp, linguaggi, righe della barra degli strumenti
from: 303f539d
---

Questo è ciò che è cambiato in PartCraft 0.9, rispetto alla 0.8.1. Le superfici a forma libera ora si chiudono in solidi, gli assiemi di migliaia di pezzi restano utilizzabili, un archivio Documenti conserva le revisioni, e un complemento Solid FEM verifica lo sforzo in un pezzo. Ogni voce dice dove trovarla.

## Novità nella 0.9.1

- **Esportazione STEP esatta.** {{ui:Esporta}} › {{ui:STEP AP242 (solido esatto)}} e {{ui:STEP AP214 (solido esatto)}} ora funzionano. Fori, risalti, raccordi, coni, sfere e tori vengono scritti sulle loro superfici vere con cerchi veri come spigoli, così un altro programma CAD o CAM può riconoscere un foro come foro. I lati a spline, le filettature modellate e le mesh importate restano facce sfaccettate nello stesso solido. Vedere [Esportare per la stampa, STEP e DXF](topic:export-files#for-other-cad-programs-step).
- **STEP dentro, STEP esatto fuori.** Un file STEP aperto mantiene le proprie facce piane, cilindri, coni, sfere e tori, quindi {{ui:Esporta}} › {{ui:STEP AP242 (solido esatto)}} li riscrive come superfici vere invece che come facce sfaccettate: una trave di un fornitore con fori per bulloni esce con le stesse facce con cui è entrata, più ciò che vi si è tagliato. Le facce a spline, di sweep e di rivoluzione del file restano facce sfaccettate, e così i corpi da STL, OBJ e 3MF. Aprire di nuovo il file STEP per un pezzo salvato in precedenza. Vedere [Aprire un file STEP e costruirci sopra](topic:import-step).
- **Cerchi veri nel DXF della faccia.** {{ui:Esporta}} › {{ui:DXF dello schizzo o della faccia piana}} con una faccia piana scelta ora scrive i fori tondi come cerchi, con il centro e il raggio propri del foro, per una tavola di taglio laser, plasma o a getto d'acqua. Gli altri spigoli tondi restano sfaccettati.
- **STEP esatto per l'officina.** In {{ui:Produzione}}, {{ui:STEP esatto (coordinate di lavoro)}} scrive il pezzo con la sua origine nell'origine di lavoro dell'impostazione e la Z lungo l'asse utensile, le coordinate che usa il G-code. Vedere [Creare percorsi utensile e G-code](topic:manufacture#exact-step-for-the-shop).

## Novità

### Superfici e solidi

- **Raccordo tra facce.** Scegliere {{ui:Superfici}} nella casella {{ui:Area di lavoro}}, poi {{ui:Raccordo tra facce}}. Scegliere le due facce di uno stesso solido, digitare il raggio (e {{ui:Raggio all'estremità (mm, 0 = uguale)}} per un raggio che cambia lungo lo spigolo). La riga del risultato dice quanto il raccordo è lontano dalla sfera rotolante ideale, e un raggio che non entra viene rifiutato con la faccia nominata. {{ui:Raccordo di più spigoli}} arrotonda molti spigoli in un solo passo; spuntare {{ui:Angoli (patch di sfera dove se ne incontrano tre)}} per un angolo a sfera dove tre spigoli arrotondati di facce piane si incontrano. Vedere [Superfici a forma libera (NURBS)](topic:nurbs-surfaces).
- **Ispessisci in un solido.** {{ui:Ispessisci in un solido}} nella stessa area di lavoro dà a una superficie uno spessore; {{ui:Lato opposto}} la fa crescere dall'altro lato. Una piega o un auto-incrocio viene rifiutato con la superficie e il punto nominati.
- **Solidi da superfici.** Le superfici rifilate possono essere unite con unione, sottrazione e intersezione e incorporate nel pezzo come un solo passo di annullamento. STEP scrive un solido come un guscio chiuso e IGES come un solo solido; entrambi si rileggono come solido. Se le facce non si accoppiano spigolo per spigolo, il file riceve facce separate e la riga di stato lo dice. I solidi si possono anche creare nell'editor dei nodi; vedere [Editor dei nodi](topic:nodes).
- **Raccordi di bordo e variabili nelle scansioni.** Quando si adattano superfici a una scansione, anche i raccordi di bordo (tori) e i raccordi a raggio variabile lungo uno spigolo abbastanza rettilineo vengono cercati ed elencati con il loro raggio. È stato provato solo su scansioni inventate.

### Assiemi, documenti e collegamenti

- **Assiemi grandi.** I pezzi che sono copie condividono una mesh, e {{ui:Viste}} › {{ui:Visualizzazione leggera}} disegna scatole così che la vista resti fluida (si attiva da sola per assiemi molto grandi; la selezione e i giunti usano ancora i pezzi veri). L'albero dei pezzi mostra le sue prime righe e un pulsante {{ui:Mostra altri 700}} per il resto. I file di assieme possono contenere fino a 50.000 istanze e 100.000 giunti. Vedere [Costruire un assieme](topic:build-assembly).
- **Documenti.** {{ui:Documenti…}} nel gruppo **File** apre una finestra su una cartella di progetto: estrazione e restituzione, lettere di revisione, stati (lavoro in corso, per revisione, rilasciato, obsoleto), cronologia, dove è usato e distinta base. Vedere [Documenti e revisioni (l'archivio)](topic:documents-walkthrough).
- **Collegamento live con Rhino.** Uno script, `cadcraft_link.py`, osserva un documento Rhino o Grasshopper e invia in PartCraft solo ciò che è cambiato, dove una funzione importata si ricostruisce sulla nuova forma. È a senso unico e richiede Studio. Vedere [Collegamento live .3dm](topic:live-3dm-link).
- **Vedere i cursori degli altri.** In una sessione condivisa il cursore di ciascuno mostra il suo nome e la feature che ha selezionato. Vedere [Lavorare in tempo reale con altri](topic:work-live).
- **Area di officina.** Attivare il complemento Area di officina in {{ui:Impostazioni}} › {{ui:Add-on}}. Dopo aver inviato un programma in {{ui:Produzione}}, la sua scheda può {{ui:Aggiungi alla coda di lavoro dell'officina}} oppure {{ui:Salva come file di lavoro}}. Non invia né avvia mai una macchina.

### Analisi e pezzi

- **Complemento Solid FEM.** Attivare {{ui:Solid FEM}} in {{ui:Impostazioni}} › {{ui:Add-on}} (è disattivato finché non lo si fa) e nel pannello destro compare una scheda {{ui:Solid FEM}}. {{ui:Crea la mesh del pezzo}}, scegliere le facce vincolate e i carichi nella vista 3D, {{ui:Risolvi}}, e disegnare lo spostamento, lo sforzo di von Mises o una forma modale con {{ui:Mostra sul modello}}. Vedere [Solid FEM: una verifica dello sforzo](topic:solid-fem-check).
- **Arco negli schizzi, in dieci modi.** La freccia accanto a {{ui:Arco}} nella barra degli strumenti di schizzo elenca 3 punti, Inizio Centro Fine, Inizio Centro Angolo, Inizio Centro Lunghezza, Inizio Fine Angolo, Inizio Fine Direzione, Inizio Fine Raggio, Centro Inizio Fine, Centro Inizio Angolo, Centro Inizio Lunghezza e Continua. Vedere [Disegnare un arco con dieci metodi](topic:sketch-arc-methods).
- **Profilati UK in acciaio.** Gli elementi strutturali possono usare 976 profili UK (UB, UC, PFC, EA, UEA, CHS, SHS, RHS); digitare una misura come `305x165x40 UB`. Vedere [Telai da profilati in acciaio](topic:structural-members).

### Stampa

- **Fase di stampa.** Il pulsante {{ui:Fase di stampa}} nella barra degli strumenti (complemento Stampa 3D, attivo per impostazione predefinita) mette i corpi del pezzo su un piano tratteggiato: {{ui:Stendi piana}}, {{ui:Ruota di 90°}}, {{ui:Disponi sul piano}}, {{ui:Adatta tutto sul piano}}, {{ui:Anteprima degli strati}}, poi {{ui:Invia alla stampante 3D}} via USB, Klipper (Moonraker), OctoPrint o PrusaLink. Nulla viene inviato finché non si conferma, e il pezzo non viene mai modificato. Per un file STL o 3MF invece, vedere [Preparare un pezzo per la stampa 3D](topic:print-3d).
- **Stampa in resina.** Complementi in {{ui:Impostazioni}} › {{ui:Add-on}}, tutti disattivati finché non li si attiva: uno slicer per resina, un test di esposizione, e formati di file Elegoo GOO, SL1, Chitubox CBDDLP/CTB e Anycubic. La generazione delle sezioni gira su un thread di lavoro, quindi la pagina resta reattiva.

## In ogni app

- Ogni suggerimento al passaggio del mouse è un suggerimento Bootstrap.
- Il suggerimento d'avvio ha un pulsante di chiusura; resta chiuso.
- Una riga di schede di un pannello che non entra scorre di lato invece di essere tagliata.
- La scheda del browser mostra il nome del documento aperto prima di PartCraft | CadCraft.
- {{ui:Impostazioni}} mostra la {{ui:Disposizione}} dell'area di lavoro come elenco a discesa di scelte, e la casella delle lingue elenca ogni lingua presente nella versione.
- Peso e Temperatura sono tipi di unità nelle impostazioni delle Unità.

## Corretto

- Il menu Arco dello schizzo ora elenca ogni metodo.
- La barra degli strumenti dei complementi e il titolo della scheda del browser sono stati corretti il 2026-11-09.

## Limiti dichiarati

- Lo STEP esatto è stato riletto in OpenCascade (solidi validi, volumi uguali a quelli calcolati a mano). Non è ancora stato aperto in ogni programma CAD o CAM, e un assieme non viene scritto come STEP esatto.
- Nulla è stato stampato su una stampante reale. Sezionatura, G-code e file di resina sono stati riletti dai nostri programmi o da una stampante simulata; nessuno dei formati di resina è stato caricato su una stampante, e le dimensioni e le esposizioni delle stampanti sono punti di partenza.
- Solid FEM è lineare, isotropo ed elastico, un materiale per pezzo, senza contatto, snervamento o instabilità. Lo sforzo nelle facce vincolate e negli angoli vivi dipende dalla mesh. È un ausilio di verifica, non rivisto da un ingegnere.
- I tempi per gli assiemi grandi vengono da un server senza GPU; un fotogramma a dettaglio pieno di 20.000 pezzi richiede ancora secondi lì.
- I raccordi funzionano su coppie di facce; non c'è una fusione di vertice generale né un raccordo tra facce che non si incontrano.
- Il collegamento con Rhino non è mai stato eseguito dentro Rhino o Grasshopper reali. Documenti è stato provato da due programmi su una cartella, non da due persone su una condivisione di rete.
- L'adattamento di superfici a una scansione reale non ha ancora avuto la sua verifica a mano. Le lingue diverse dall'inglese sono bozze automatiche.
- Gli installatori per Windows non sono firmati digitalmente, e l'immagine disco per macOS non è notarizzata. Vedere [Risoluzione dei problemi](topic:troubleshooting).

Le modifiche precedenti sono in [Novità della 0.7](topic:whats-new-0-7).

## Precedente: 0.8 e 0.8.1

Questo è ciò che è cambiato in PartCraft 0.8 e 0.8.1, rispetto alla 0.7. La simulazione risponde mentre si modifica e dice cosa cede per primo, gli assiemi ottengono studi di moto, e nuove aree di lavoro creano superfici a forma libera e pezzi dimensionati dalla fisica. La 0.8.1 è una piccola versione di correzione.

### Novità

**Simulazione**

- **Aggiorna mentre modifico.** Spuntare {{ui:Aggiorna mentre modifico}} nel blocco Risolvi e le risposte seguono le modifiche. Cambiare una quota, un carico o il materiale e appare subito una risposta rapida, calcolata con elementi quattro volte più grandi; quando ci si ferma per circa un secondo, la risposta raffinata dello studio la sostituisce. I risultati dicono quale si sta guardando. Su una mensola d'acciaio la risposta rapida era entro l'1 % nella freccia e circa il 4 % nello sforzo rispetto a quella raffinata. Vedere [Verificare sforzo e deformazione](topic:simulation#update-while-you-edit-live).
- **Cosa cede per primo.** Per uno studio statico o di instabilità, {{ui:Cosa cede per primo?}} nel blocco **Rompi** scala i carichi finché il pezzo cede. Elenca, dal peggiore, il fattore di carico allo snervamento (con un segno rosso dove lo sforzo raggiunge il picco) e il fattore di carico all'instabilità. Un fattore sotto 1 vuol dire che il pezzo cede già così caricato, e i Problemi mostrano un errore. I fattori vengono da uno studio lineare, quindi valgono quanto esso. Vedere [Verificare sforzo e deformazione](topic:simulation#find-out-what-breaks-first-break-it).
- **Snervamento e contatto.** Altri due tipi di studio: uno non lineare dove il materiale segue la sua retta fino alla tensione di snervamento e poi una pendenza più piatta, con la deformazione plastica tracciata; e uno di contatto dove pezzi separati si spingono a vicenda (senza attrito) o restano attaccati (incollati). Un passo di carico che non si stabilizza, o pezzi che affondano troppo l'uno nell'altro, compaiono nel pannello dei Problemi. Attrito, grandi scorrimenti, grandi rotazioni, grandi deformazioni e fatica non sono risolti. Vedere [Verificare sforzo e deformazione](topic:simulation#yielding-and-contact-nonlinear-studies).
- **Deck per CalculiX.** {{ui:Esporta}} › {{ui:Deck CalculiX (.inp)}} salva lo studio per CalculiX, un programma separato che si installa ed esegue da sé; {{ui:Esporta}} › {{ui:Risultati CalculiX (.frd)}} rilegge il suo file di risultati sulla stessa mesh. PartCraft non avvia mai quel programma, e lo dice se il pezzo è cambiato dal salvataggio del deck.

**Assiemi**

- **Studi di moto.** {{ui:Assieme}} › {{ui:Moto}} fa variare il valore di un giunto nel tempo che si dà (velocità costante, ammorbidita, sinusoidale, o andata e ritorno), posiziona l'assieme a ogni passo con i suoi giunti e anelli chiusi, e riporta quali pezzi si urtano e quanto si avvicinano. {{ui:Aggiungi un punto}} traccia nel tempo la posizione, la velocità e l'accelerazione di un punto, il valore del giunto e il gioco; {{ui:Salva CSV}} e {{ui:Salva grafico}} li scrivono. Dopo {{ui:Esegui}}, il Passo nella barra di esecuzione sposta l'assieme a qualunque passo. Le impostazioni dello studio sono salvate nel file dell'assieme. Velocità e accelerazione vengono dalle posizioni registrate, quindi usare più passi se un picco stretto risulta basso. Vedere [Verificare un assieme per interferenze e movimento](topic:check-assembly#a-motion-study).

**Superfici e pezzi dalla fisica**

- **Un'area di lavoro Superfici.** Scegliere {{ui:Superfici}} nella casella {{ui:Area di lavoro}} per curve e superfici NURBS accanto al pezzo: {{ui:Curva}}, {{ui:Loft}}, {{ui:Sweep}}, {{ui:Corrispondenza}} e {{ui:Zebra}}, con la continuità (G0, G1 o G2) misurata sulle superfici esatte, e uno spigolo peggiore di quanto richiesto elencato nei Problemi con una correzione di Corrispondenza. {{ui:Fair}} misura le linee di scafo per flessi e salti di curvatura e ricostruisce quelle non lisce entro la tolleranza impostata. Le superfici sono salvate nel file del pezzo e non cambiano le feature del pezzo. Vedere [Superfici a forma libera (NURBS)](topic:nurbs-surfaces).
- **L'area di lavoro Engineer.** Scegliere {{ui:Engineer}} nel selettore delle aree di lavoro, scegliere un generatore e cliccare {{ui:Nuovo}}: uno script dimensiona un pezzo da ciò che deve fare (calore da trasferire, flussi, pressione, materiale, processo di stampa) con formule classiche e lo costruisce, poi restituisce i numeri usati con le loro fonti, i suoi controlli di produzione e file per gli strumenti di analisi. Gli stessi dati danno lo stesso pezzo su qualunque computer. Il generatore è conservato nel pezzo, e aprire un pezzo non esegue mai uno script. Vedere [Pezzi dalla fisica: generatori](topic:engineer-generators) e [Scrivere un generatore](topic:write-a-generator).

**Schizzi, disegni e produzione**

- **Uno schizzo da una foto.** {{ui:Feature}} › {{ui:Altro}} › {{ui:Schizzo da una foto…}} traccia la foto di un pezzo piano su un fondo semplice (contorno e fori) oppure un disegno a penna in linee, archi e cerchi. Si dà una lunghezza, si controlla l'anteprima e si crea lo schizzo. Vedere [Disegnare il primo schizzo](topic:sketch-basics#a-sketch-from-a-photo).
- **Scala e dividi per la stampa.** {{ui:Esporta}} › {{ui:Scala per la stampa (STL o 3MF)…}} scala per asse senza cambiare il pezzo, per esempio con una tolleranza di ritiro. {{ui:Esporta}} › {{ui:Dividi per la stampa (zip di pezzi)…}} taglia un pezzo troppo grande per il piano in pezzi numerati uniti da perni, chiavette, code di rondine, fori per spine o tasche per magneti. Vedere [Stampare in 3D](topic:print-3d).
- **Lastre annidate in G-code.** {{ui:Esporta}} › {{ui:Lastre annidate in G-code}} legge un DXF annidato e crea un programma per lastra attraverso il post scelto: prima fori e ritagli, poi i contorni. Non pianifica attacchi, ordine di taglio o spigoli in comune. Vedere [Disporre pezzi piani sulle lastre](topic:nest-flat-parts#cut-the-sheets-g-code).
- **Disegni che fanno più da soli.** {{ui:Foglio}} › {{ui:Automatico}} sceglie il foglio di formato A più piccolo che contiene le viste alla scala standard più grande fino a 1:1. {{ui:Quota i fori}} mette un segno di centro su ogni foro, un'indicazione per misura e le posizioni dall'angolo in basso a sinistra della vista. Vedere [Fare un disegno](topic:drawing-pdf).

**In ogni app**

- **Lingue.** Le app sono disponibili in 54 lingue. Quelle diverse dall'inglese sono bozze automatiche finché un madrelingua non le rilegge.
- **Righe della barra degli strumenti.** {{ui:Impostazioni}} › {{ui:Generali}} › {{ui:Righe della barra degli strumenti}} sceglie A capo (come prima), 2 righe o 1 riga; una barra che non entra scorre di lato. La barra multifunzione delle Feature di PartCraft mostra lo strumento più usato in grande e nasconde le varianti dietro un pulsante diviso.
- **Collegare la propria AI.** Studio è il centro per collegare un proprio assistente a tutte e otto le app, con permesso di sola lettura, suggerimento o modifica per ciascuna app. Un assistente connesso può dimensionare un pezzo da una frase come una staffa per un carico, mostrare il proprio lavoro e ogni verifica, e costruirlo; dice cosa non ha verificato (concentrazione di sforzo, fatica, scorrimento nelle plastiche). Vedere [Usare PartCraft con un assistente AI](topic:use-with-ai-assistants).

### Corretto nella 0.8.1

- **Blocco del cursore a schermo intero.** La selezione al passaggio del mouse ora è limitata. La causa è la nostra lettura migliore e non è stata confermata con chi l'ha segnalato.
- **Lingua durante l'esecuzione.** Studio e le edizioni confezionate possono cambiare lingua mentre girano; prima erano solo in inglese. Non è ancora stato provato su ogni piattaforma: segnalare se la lingua non cambia.

### Non ancora in questa versione

- Collegare la propria AI non è finito: il collegamento con un clic dentro Studio, il connettore ospitato per l'AI nel browser, la propria chiave API dentro Studio e il pacchetto MCP pubblicato non sono garantiti. Studio non ha un'AI propria.
- Studio non è firmato digitalmente: Windows può avvisare, e macOS chiede clic destro e poi Apri. Vedere [Risoluzione dei problemi](topic:troubleshooting).
- Le tolleranze (stack-up) sono ancora in una sola direzione: vedere [Catene di tolleranze](topic:tolerance-stackup).
- Il resto è elencato in [Cosa non è ancora implementato](topic:not-built-yet).

Le modifiche precedenti sono in [Novità della 0.7](topic:whats-new-0-7).
