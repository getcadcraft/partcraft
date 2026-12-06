---
title: Elenco parti, viste esplose e parti mobili
summary: Assegnare alle parti dell'assieme un numero, una descrizione e un materiale, leggere e scaricare la distinta base, creare viste esplose con passi o in automatico, spostare a mano le parti non collegate, impostare i limiti dei giunti ed esportare l'intero assieme come STL, 3MF o distinta base.
keywords: distinta base, bom, elenco parti, numero parte, materiale, densità, csv, vista esplosa, esplodi, comprimi, linee di traccia, sposta parte, trascina, gizmo, traslazione, ruota, limiti giunto, esportazione assieme, passo assieme, disegno assieme, palloncini
from: a59001ac
---

Questi strumenti si trovano nel pannello destro di un assieme (vedere [Costruire un assieme](topic:build-assembly)).

## Proprietà del pezzo

Selezionare un pezzo nell'elenco a sinistra. In **Proprietà del pezzo** impostare:

- **Numero parte** (fino a 40 caratteri) e **Descrizione** (fino a 200).
- **Materiale**: un materiale comune con la sua densità, oppure **Densità personalizzata…** per digitarne una in g/cm³. Il pannello mostra poi la massa del pezzo.

Le proprietà appartengono al pezzo, quindi tutte le sue copie le condividono. Sono salvate nel file dell'assieme.

## Distinta base

Senza nulla selezionato ({{key:Esc}}), il pannello mostra la **Distinta base**: una riga per pezzo, con il suo numero d'ordine, la quantità (quante copie), il numero parte, il nome, il materiale e la massa. I numeri d'ordine seguono l'ordine in cui i pezzi compaiono per la prima volta nell'elenco. Le masse usano il volume di ciascun pezzo (del solido a facce che costruisce il kernel a mesh, un po' basso sulle parti tonde) e il suo materiale; un pezzo senza materiale non ha massa, e allora non c'è un totale.

Con [sottoassiemi](topic:build-assembly) nell'assieme, **Elenco** offre tre forme: **Solo pezzi (ogni pezzo)** (ogni pezzo una volta, dovunque si trovi), **Primo livello** (i pezzi dell'assieme stesso, e una riga per ogni sottoassieme diverso con la sua quantità) e **Rientrato** (ogni sottoassieme seguito da ciò che ne contiene uno, numerato 2.1, 2.2 …). La massa di un sottoassieme è la somma dei suoi pezzi e compare solo quando tutti hanno un materiale.

{{ui:Scarica CSV}} salva l'elenco visualizzato come file CSV (anche **Esporta › Distinta base (CSV)**). Si apre in qualsiasi foglio di calcolo; il testo che inizia con = o + riceve un apostrofo iniziale, così il foglio di calcolo non lo esegue come formula.

## Viste esplose

Una vista esplosa separa i pezzi per le immagini. Non cambia mai i giunti né la posizione reale dei pezzi: salvataggio, controlli di interferenza ed esportazioni usano le posizioni reali.

1. Senza nulla selezionato, scegliere {{ui:Nuova vista}} sotto **Viste esplose**.
2. Sotto **Aggiungi un passo**, spuntare i pezzi che il passo sposta, scegliere una **Direzione** (da +X a −Z, la normale di una faccia cliccata, oppure **Trascina una freccia nella vista**) e una **Distanza**, poi {{ui:Aggiungi passo}}. Con **Trascina**, trascinare la freccia e rilasciare: il passo prende la direzione e la distanza trascinate.
3. Aggiungere altri passi. Vengono eseguiti uno dopo l'altro.
4. Trascinare il cursore tra **Assemblato** ed **Esploso** per animare la vista. Linee tratteggiate di traccia vanno dalla posizione di riposo di ciascun pezzo a quella attuale.

{{ui:Automatica (radiale)}} sposta ogni pezzo, tranne quello fissato a terra, lontano dal centro dell'assieme. {{ui:Automatica (giunti)}} sposta ogni pezzo unito (con tutto ciò che è unito sotto di esso) lungo la normale della faccia del suo giunto. Si possono conservare più viste con nome; sceglierne una in **Vista**, oppure **Assemblato** per rimettere i pezzi al loro posto. Le viste sono salvate nel file dell'assieme.

## Spostare un pezzo a mano

Solo un pezzo senza un giunto verso il pezzo fissato a terra si sposta a mano (il pezzo fissato è fermo; i giunti posizionano il resto). Selezionarlo e, sotto **Sposta a mano**:

- Digitare **ΔX, ΔY, ΔZ** e scegliere {{ui:Spostamento}}, oppure scegliere un asse e un **Angolo** e {{ui:Ruota}} (attorno al centro del pezzo).
- {{ui:Trascina per spostare}} mostra frecce sul pezzo: trascinare una freccia per muoversi lungo quell'asse, o un quadrato per muoversi in un piano. {{ui:Trascina per ruotare}} mostra anelli per ruotarlo. Ogni trascinamento è un passo di annullamento. {{key:Esc}} nasconde le frecce.

## Limiti dei giunti

Selezionare un giunto che si muove e, sotto **Limiti**, spuntare **Mantieni … tra i limiti** per uno dei suoi valori, poi impostare il **Minimo** e il **Massimo**. Ogni valore è mantenuto entro i propri limiti, il suo cursore copre solo quell'intervallo, e **Verifica il movimento per le interferenze** esegue la scansione solo tra di essi. Un giunto cilindrico può limitare il suo angolo, il suo offset o entrambi. Cambiare il tipo di giunto elimina i limiti sui valori che il nuovo tipo non ha.

## Esportare l'intero assieme

In un assieme il menu **Esporta** scrive l'intero assieme con ogni pezzo dove è posizionato:

- **Disegno (PDF)** apre il foglio di disegno dell'assieme e lo salva: [Disegni di assieme, palloncini, elenco parti e revisioni](topic:assembly-drawing). {{ui:Foglio di disegno}}, nella barra degli strumenti e sotto la distinta base, lo apre per lavorarci.
- **STEP AP242 / AP214** non sono ancora implementati in questa versione: richiedono un kernel esatto, quindi sono disattivati. Esportare invece lo STEP (solido esatto) di ogni pezzo dal pezzo stesso.
- **STL**: una mesh di tutti i pezzi. **3MF**: ogni pezzo una volta, posizionato una volta per ogni copia.
- Per stampare i pezzi, ciascuno appoggiato sul piano di stampa, usare {{ui:Esporta}} › {{ui:Parti per la stampa (assieme sul piano)…}}: vedere [Stampare i pezzi di un assieme](topic:print-assembly-parts).
- **Distinta base (CSV)**.
- **Descrizione del robot (URDF, MJCF, SDF)**: vedere [Esportare un assieme come descrizione di robot](topic:export-robot).

## Limiti

- Lo STEP dell'assieme non è ancora implementato in questa versione (richiede un kernel esatto).
- Una vista esplosa è un'immagine: sullo schermo, e sulla vista isometrica del [disegno di assieme](topic:assembly-drawing).
