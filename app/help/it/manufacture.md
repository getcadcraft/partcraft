---
title: Creare percorsi utensile e G-code (Produzione)
summary: Impostare il grezzo e un'origine di lavoro, scegliere gli utensili, aggiungere operazioni di spianatura, tasca, contorno, foratura e smusso scegliendo facce, rifinire tutto il modello in 3D (parallelo, cresta), simulare il grezzo contro il modello per trovare urti e tempo ciclo, e scaricare il G-code da uno dei tre post integrati o da uno che si modifica.
keywords: step esatto, step per l'officina, coordinate di lavoro, passaggio al cam, parallelo, cresta, finitura 3d, finitura, fresa a palla, libreria utensili, modifica post, post personalizzato, editor post, adattiva, asportazione adattiva, ingaggio costante, trocoidale, hsm, lavorazione ad alta velocità, produzione, CAM, percorso utensile, G-code, NC, CNC, fresatura, tasca, contorno, profilo, spianatura, foratura, beccheggio, G83, G81, G73, smusso, grezzo, offset di lavoro, G54, post processor, GRBL, LinuxCNC, avanzamenti e velocità, simulazione, urto, tempo ciclo
from: ec87b3af
---

L'area di lavoro Produzione trasforma il pezzo in percorsi utensile e li scrive come G-code. La maggior parte delle operazioni è fresatura a **2,5 assi**: l'utensile resta verticale, le pareti vengono tagliate dritte verso il basso e i fondi sono piani. **Sgrossatura 3D** e **Residuo** asportano i pezzi curvi in 3D ([Sgrossatura 3D e lavorazione del residuo](topic:rough-3d)); **Parallelo** e **Cresta** li rifiniscono ([Finitura 3D](topic:finish-3d)). Su una macchina con assi rotativi, ogni operazione può avere un utensile inclinato, e due operazioni muovono gli assi rotativi durante il taglio ([Lavorazione a 4 e 5 assi](topic:multi-axis)). Ci sono operazioni per un tornio ([Tornitura](topic:turning)) e per un tastatore ([Tastatura](topic:probing)). Lavora sulle facce con nome che il kernel a mesh dà al pezzo (vedere [Il kernel a mesh](topic:solid-kernels)).

Versione di laboratorio: verificare ogni programma nel simulatore del proprio controllo, e farlo girare prima a vuoto sopra il grezzo.

## Impostazione

1. Scegliere **Produzione** nel selettore delle aree di lavoro, poi {{ui:Nuova impostazione}}.
2. Nella scheda **Impostazione** scegliere:
   - **Asse utensile (+Z)**: da che parte l'utensile punta verso il pezzo. Y globale (il verso in alto di PartCraft) è l'impostazione predefinita; allora l'X della macchina è l'X globale e la Y della macchina è il −Z globale.
   - **Origine di lavoro (G54)**: un angolo o il centro del grezzo, sopra o sotto, il centro in alto del modello, oppure l'origine del modello.
   - **Grezzo**: un parallelepipedo o un cilindro, o il modello più degli scostamenti (lati, sopra, sotto), oppure una dimensione fissa.
   - **Materiale** (imposta gli avanzamenti e le velocità di partenza), il **post** (controllo), la velocità massima del mandrino della macchina, la velocità di movimento rapido e il tempo di cambio utensile, il refrigerante e il numero di programma.

## Utensili

La scheda **Utensili** contiene la libreria: frese a candela piane, a palla e a raggio, punte, frese per smussi e frese per spianare, ciascuna con un numero T, diametro, numero di denti e lunghezza dei denti (più raggio d'angolo, angolo di punta o di smusso dove si applicano).

Gli utensili propri si possono salvare nel browser e spostare tra computer come file: vedere [La libreria utensili](topic:tool-library).

La velocità del mandrino e l'avanzamento vengono dal materiale: n = 1000 × velocità di taglio / (π × diametro), avanzamento = n × denti × carico del truciolo (punte: n × avanzamento per giro). I numeri sono valori di partenza prudenti da intervalli pubblicati, non tarati sulla propria macchina; digitare la velocità di taglio, il carico del truciolo, i giri o l'avanzamento del costruttore dell'utensile per sostituirli. Quando la velocità supera il massimo della macchina, viene tenuta a quel valore e l'avanzamento la segue, mantenendo il carico del truciolo.

## Aggiungere operazioni

Ogni pulsante della barra aggiunge un'operazione e, dove serve una geometria, inizia la selezione: cliccare facce o spigoli nella vista (cliccare di nuovo per toglierne uno), poi {{ui:Fine selezione}} oppure {{key:Esc}}.

| Operazione | Selezione | Cosa fa |
|---|---|---|
| {{ui:Faccia}} | niente | Passate a zig-zag su tutto il grezzo, oltre i suoi bordi, fino al lato superiore del modello |
| {{ui:Tasca}} | una faccia di fondo piana, un foro tondo, oppure una catena chiusa di spigoli | Asporta la zona con passate a offset dall'interno verso l'esterno, a ogni passo in profondità; le isole (facce che sporgono dentro il fondo) restano; un fondo aperto tutt'intorno (niente più alto fuori) viene asportato fino al bordo del grezzo |
| {{ui:Adattiva}} | come Tasca | Asporta la stessa zona con passate che ciascuna taglia una larghezza fissata (**Ingaggio**, una frazione del diametro), così l'utensile non prende mai una scanalatura a larghezza piena, neanche negli angoli; entra con un'elica e rifinisce le pareti a ogni livello. I tagli stretti permettono un passo in profondità maggiore e un avanzamento più alto |
| {{ui:Contorno}} | una faccia piana (il suo contorno), una faccia tonda, oppure spigoli | Segue il contorno con un offset pari al raggio dell'utensile, all'esterno o all'interno, con archi di attacco e di uscita e linguette facoltative |
| {{ui:Foratura}} | fori (cliccare la parete o il bordo di un foro) | Fora ogni foro con un ciclo fisso: a becco (G83), foratura (G81) o rottura del truciolo (G73); oppure dare un diametro per forare ogni foro di quella misura |
| {{ui:Smusso}} | il contorno o gli spigoli di una faccia | Passa una fresa per smussi lungo lo spigolo, così taglia la larghezza impostata |
| {{ui:Parallelo}} | niente (tutto il modello) | Finitura 3D con passate parallele a qualunque angolo, seguendo la superficie con una fresa a palla, a raggio o piana. Vedere [Finitura 3D](topic:finish-3d) |
| {{ui:Cresta}} | niente (tutto il modello) | Finitura 3D con passate a una distanza fissata sulla superficie, così la cresta tra di esse ha l'altezza richiesta |

Selezionare un'operazione nell'elenco per cambiarne l'utensile, le altezze (sicurezza, ritorno, altezza di avanzamento, sommità, fondo), il passo in profondità, lo sbalzo, il materiale da lasciare, la passata di finitura, l'entrata (elica, rampa o affondamento), la fresatura in concordanza, le linguette o il ciclo. {{ui:Su}} e {{ui:Giù}} riordinano, {{ui:Sopprimi}} la esclude, {{ui:Elimina}} la toglie. Tutto è nella cronologia di annullamento e viene salvato nel file del pezzo.

Lo sbalzo di una tasca è al massimo metà del diametro dell'utensile, così ogni punto del suo fondo sta entro un raggio di utensile da una passata. Gli angoli interni mantengono il raggio dell'utensile.

**Scarichi d'angolo** su una Tasca o su un Contorno interno (l'impostazione è **Scarichi d'angolo (solo percorso utensile)**, predefinita **Nessuno**) sovrataglia ogni angolo interno vivo con una mossa a osso di cane o a T a ogni passata in profondità, così una parte squadrata entra. Cambia il percorso utensile e la simulazione, non il modello. Vedere [Scarico d'angolo](topic:corner-relief), che dice anche cosa non è stato provato.

**L'asportazione adattiva** mantiene l'ingaggio dell'utensile vicino a un valore. Un ingaggio di 0,15 del diametro corrisponde a un angolo di ingaggio di circa 46°: l'arco del bordo dell'utensile nel materiale. Una tasca a offset, al contrario, taglia a piena larghezza nella prima passata e avvolge più attorno a ogni angolo interno. Tra le passate l'utensile resta giù dove si muove nell'aria di taglio, e si alza e riscende nell'aria di taglio in altri punti. Le passate sono calcolate su una griglia fine sulla zona (celle di circa un dodicesimo del raggio dell'utensile), quindi l'ingaggio può superare di circa una cella quello impostato; le pareti vengono rifinite esattamente. Una grande zona aperta produce un programma lungo con molti movimenti brevi.

## Simulare

I percorsi utensile vengono rifatti dopo ogni modifica (anche quelli del pezzo). {{ui:Simula}} mostra anche il grezzo rimasto dopo l'intero programma. Il pannello mostra:

- **Tempo ciclo**: i movimenti di lavoro al loro avanzamento, i rapidi come linee rette alla velocità di movimento rapido dell'impostazione, più il tempo di cambio utensile. Le macchine reali accelerano, quindi impiegano di più.
- **Urti**: punti in cui l'utensile è andato più di 0,02 mm sotto la superficie del pezzo. Segni rossi li mostrano nella vista.
- **Materiale rimasto sul pezzo**.

Il grezzo è una mappa in altezza della parte superiore (una mappa Z), quindi non può mostrare sottosquadri. Trascinare **Riproduzione** per muovere l'utensile lungo il programma. Nella vista, i movimenti di lavoro sono pieni e i rapidi tratteggiati, con un colore per operazione.

Con **Mostra il grezzo simulato** attivo, il grezzo viene colorato rispetto al modello, cella per cella: **verde** dove sta sul modello (entro 0,02 mm), **rosso** dove l'utensile è entrato nel modello, e dove resta del grezzo sul modello **giallo** per una pellicola sottile, **arancio** per di più, sfumando nel **grigio** del grezzo non lavorato a 1 mm o più. I colori vengono rifatti con ogni modifica, dalla stessa mappa in altezza dei numeri del pannello, quindi verde e rosso concordano con la riga Urti. Uno smusso entra nel modello di proposito e mostra rosso lungo il suo bordo.

## Generare il G-code

Scegliere il controllo sotto **Post** e premere {{ui:Scarica G-code}} (oppure {{ui:Post}} nella barra):

| Controllo | File | Note |
|---|---|---|
| ISO in stile Fanuc | .nc | %, numero O, numeri di riga, T M6 con G43 H, cicli fissi |
| GRBL | .nc | Niente cambio utensile né cicli fissi: un cambio utensile si ferma con M0, la foratura viene scritta come movimenti semplici |
| LinuxCNC | .ngc | T M6 con G43 H, cicli fissi, M2 |
| Tornio in stile Fanuc | .nc | Per programmi di tornitura: X come diametro, avanzamento per giro, G96 sotto un limite G50, filettatura G32 |
| Tornio LinuxCNC | .ngc | Per programmi di tornitura: diametri G7, G95, G96, filettatura G33; non scrive alcun movimento di riferimento |
| Il proprio | qualunque | Un post scritto o modificato: {{ui:Modifica post…}}, {{ui:Nuovo post…}}, {{ui:Importa file di post…}} |

Ogni file inizia con commenti per il programma, il grezzo, lo spostamento di lavoro e gli utensili. Le coordinate sono in millimetri con 3 decimali. {{ui:CSV dei percorsi}} e {{ui:JSON dei percorsi}} esportano i movimenti stessi.

**Verificare l'uscita nel simulatore della propria macchina prima di tagliare, e farla girare prima a vuoto sopra il grezzo.** I tre post integrati sono punti di partenza che seguono il comportamento documentato dei controlli; non sono stati provati su alcuna macchina specifica. Un post modificato è responsabilità di chi lo modifica. Come scriverne uno: [Post processor](topic:post-processors).

## STEP esatto per l'officina

Sotto i pulsanti del G-code nella scheda **Operazioni**, {{ui:STEP esatto (coordinate di lavoro)}} scarica `<pezzo>-work.step`: il pezzo come solido esatto (cilindri veri per fori e risalti, cerchi veri per i loro bordi) con l'origine nell'origine di lavoro di questa impostazione e la Z lungo l'asse utensile. Sono le coordinate che usa il G-code, quindi il programma CAM o il controllo dell'officina allinea il modello al programma senza spostarlo. Il file contiene solo il pezzo, non il grezzo né i percorsi utensile.

{{ui:Esporta}} › {{ui:STEP AP242 (solido esatto)}} scrive lo stesso solido nella sua posizione (Z in alto): vedere [Esportare per la stampa, STEP e DXF](topic:export-files#for-other-cad-programs-step).

## Limiti

- Tasche, contorni, foratura e smussi sono a 2,5 assi. I pezzi curvi vengono sgrossati e rifiniti in 3D dalle loro operazioni ([Sgrossatura 3D e lavorazione del residuo](topic:rough-3d), [Finitura 3D](topic:finish-3d)). L'asportazione adattiva è 2D (fondi piani).
- Utensili inclinati, la finitura a 5 assi e a 4° asse, la tornitura e la tastatura ci sono, ciascuna con limiti propri, e **nessuna è stata eseguita su una macchina**: vedere [Lavorazione a 4 e 5 assi](topic:multi-axis), [Tornitura](topic:turning) e [Tastatura](topic:probing).
- Portautensili e gambi non vengono controllati per gli urti; compare un avviso quando un taglio è più profondo della lunghezza dei denti.
- Avanzamenti e velocità sono valori di partenza. Un post è testo che si può modificare, ma decide solo come vengono scritti i movimenti; non può cambiare il percorso utensile, aggiungere assi o conoscere la propria macchina ([Post processor](topic:post-processors) elenca ciò che non può fare).

## Inviare il programma a una macchina

In CadCraft Studio su desktop, con una macchina impostata in Studio, **Invia a una macchina…** compare accanto a **Scarica G-code** e carica lo stesso programma sulla macchina nella propria rete. Non viene mai avviato da PartCraft: avviarlo alla macchina quando è tutto chiaro. In un browser il pulsante non compare (una pagina web non può raggiungere una macchina nella propria rete): scaricare invece il programma.
