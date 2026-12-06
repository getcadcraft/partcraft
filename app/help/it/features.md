---
title: Funzioni e loro opzioni
summary: Ogni funzione nella barra degli strumenti con le sue impostazioni, i valori predefiniti e i limiti, da estrudi a raccordo, guscio e solidi importati da STEP, le azioni comuni a tutte le funzioni e le impostazioni del pezzo.
keywords: funzioni, non ancora implementato, estrudi, taglia, rivoluzione, taglio di rivoluzione, foro, svasatura, serie lineare, serie circolare, specchio, raccordo, smusso, guscio, importa, opzioni, predefiniti, impostazioni, risoluzione, curve, facce, sopprimi, rollback
from: d1b4be3d
---

Le funzioni sono elencate nella cronologia nell'ordine in cui sono state create e ricostruite dall'alto in basso. Ciascuna prende il nome dal suo tipo con un numero: Schizzo1, Extrude1, Revolve1, Hole1, LPattern1, CirPattern1, Mirror1, Fillet1, Chamfer1, Shell1, Imported1.

PartCraft costruisce ogni funzione con il kernel a mesh. Raccordo e Smusso funzionano su spigoli rettilinei tra due facce piane, e Guscio apre facce piane. I solidi importati richiedono un kernel esatto, che questa versione non ha: non sono ancora costruiti, e la loro sezione qui sotto descrive ciò che accade a un pezzo creato con una versione precedente che li contiene. Vedere [Il kernel a mesh](topic:solid-kernels) e [Cosa non è ancora implementato](topic:not-built-yet).

## Schizzo

| Impostazione | Note |
|---|---|
| Piano | Piano Anteriore, Superiore o Destro, oppure una faccia piana. Mostrato, non cambiato: per spostare uno schizzo, farne uno nuovo |
| Stato | Completamente definito, Sottodefinito (con i gradi di libertà), Sovradefinito, oppure Vuoto |
| Geometria, Relazioni | Quante curve, punti e relazioni ci sono |
| Quote guida | Ogni quota dello schizzo, modificabile |

Pulsanti: {{ui:Modifica schizzo}}, {{ui:Esporta come DXF}}.

## Estrudi e Taglia

{{ui:Estrudi}} e {{ui:Taglia}} creano la stessa funzione, che parte con impostazioni diverse.

| Impostazione | Scelte | Estrudi parte da | Taglia parte da |
|---|---|---|---|
| Operazione | Sporgenza (aggiunge materiale), Taglio (rimuove materiale), Interseca (mantiene la sovrapposizione), Nuovo corpo (richiede l'add-on Solidi esatti) | Sporgenza | Taglio |
| Fine | Cieca (una profondità), Piano medio (in entrambi i sensi), Attraverso tutto | Cieca | Attraverso tutto |
| Profondità (mm) | Maggiore di 0, fino a 1.000.000 | 10 | 10 |
| Inverti direzione | Disattivato / attivato | Disattivato | Disattivato |
| Inizio | Dal piano dello schizzo, Offset dal piano dello schizzo (Offset di inizio in mm, positivo nel verso della funzione), Da una faccia o un piano (piano, parallelo allo schizzo); profondità e fini sono misurate da esso | Dal piano dello schizzo | Dal piano dello schizzo |

- Profilo: ogni ciclo chiuso di linee piene, cerchi e archi nello schizzo. I cicli dentro cicli sono fori.
- Attraverso tutto funziona solo per i tagli. Raggiunge l'intero pezzo sul lato scelto.
- Un taglio entra nel materiale, lontano dal lato esterno del piano dello schizzo; Inverti lo capovolge.

## Rivoluzione e taglio di rivoluzione

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Operazione | Sporgenza, Taglio | Sporgenza ({{ui:Rivoluzione}}), Taglio ({{ui:Altro}} › {{ui:Taglio di rivoluzione}}) |
| Angolo (°) | Maggiore di 0, fino a 360 | 360 |
| Asse | Prima linea di mezzeria, qualunque linea o linea di mezzeria dello schizzo, oppure una funzione asse che giace nel piano dello schizzo (con un offset di inizio, nel piano di inizio) | Prima linea di mezzeria |
| Inizio | Dal piano dello schizzo, oppure Offset da esso (Offset di inizio in mm, positivo lungo la normale dello schizzo; il profilo e il suo asse si muovono insieme) | Dal piano dello schizzo |

- Il profilo deve restare su un lato dell'asse. Può toccarlo.
- L'asse di una rivoluzione può essere usato dalle serie circolari e dai giunti di assieme.

## Foro

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Tipo | Semplice, Svasato | Semplice |
| Diametro (mm) | Maggiore di 0 | 6 |
| Attraverso tutto | Attivo / disattivo | Attivo |
| Profondità (mm) | Quando Attraverso tutto è disattivo | 10 |
| Diametro svasatura ⌀ | Più largo del foro | 11 |
| Profondità svasatura | Meno profonda di un foro cieco | 6 |
| Inverti direzione | Disattivato / attivato | Disattivato |

- Un foro in ogni punto libero dello schizzo (punti creati con lo strumento Punto). Il pannello mostra quanti sono.
- I fori vengono praticati perpendicolari al piano dello schizzo, nel materiale.
- L'asse di ciascun foro può essere usato dai giunti di assieme ("Foro1, foro 2").

## Serie lineare

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Funzioni da copiare | Qualsiasi funzione solida sopra di essa | La funzione selezionata, altrimenti l'ultima funzione solida |
| Direzione | Asse X, Asse Y, Asse Z; una linea di uno schizzo precedente; l'asse di una rivoluzione; uno spigolo scelto | Asse X (oppure lo spigolo scelto quando è stata aggiunta) |
| Spaziatura (mm) | Qualsiasi numero | 20 |
| Conteggio | Da 1 a 1000, incluso l'originale | 3 |
| Inverti direzione | Disattivato / attivato | Disattivato |

## Serie circolare

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Funzioni da copiare | Come per Lineare | Come per Lineare |
| Asse | Come per Direzione sopra | L'asse dell'ultima rivoluzione, altrimenti l'asse Y (oppure lo spigolo scelto) |
| Angolo (°) | Maggiore di 0, fino a 360. 360 spazia le copie in modo uguale tutto intorno; meno le distribuisce sull'angolo | 360 |
| Conteggio | Da 1 a 1000, incluso l'originale | 6 |
| Inverti direzione | Disattivato / attivato | Disattivato |

## Specchio

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Specchio | L'intero corpo (come costruito finora), oppure funzioni scelte | La funzione selezionata, altrimenti l'intero corpo |
| Piano dello specchio | Piano Anteriore, Superiore o Destro; una faccia piana | Piano Destro, oppure la faccia piana scelta quando è stata aggiunta |

## Raccordo e Smusso

In questa versione il kernel a mesh li costruisce su spigoli rettilinei tra due facce piane (spigoli esterni o interni), con un solo raggio. Uno spigolo tondo dice "Raccordo: in questa versione solo spigoli rettilinei tra due facce piane (li costruisce il kernel a mesh). Arrotondare o smussare spigoli curvi nello schizzo."; dove gli spigoli arrotondati si incontrano in un angolo vengono smussati a 45°, e la funzione avvisa "Raccordo con il kernel a mesh: dove gli spigoli arrotondati si incontrano vengono smussati, non fusi." Tutti i tipi di smusso (distanza uguale, due distanze, distanza e angolo, con **Inverti lati**) funzionano. Vedere [Arrotondare, smussare e svuotare](topic:fillet-chamfer-shell).

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Raggio (mm) (Raccordo) | Maggiore di 0 | 2 |
| Distanza (mm) (Smusso) | Maggiore di 0, uguale su entrambe le facce | 1 |
| Spigoli | Gli spigoli scelti, ciascuno elencato con le due facce che unisce ("faccia finale di Extrude1 × Lato di Extrude1"), con **Rimuovi** | Gli spigoli scelti quando è stata aggiunta |

- Scegliere gli spigoli prima del pulsante ({{key:Shift}}+clic per più spigoli), oppure sceglierlo senza nulla selezionato e cliccare poi gli spigoli.
- {{ui:Scegli spigoli}} (oppure doppio clic sulla funzione) cambia gli spigoli.
- Gli spigoli sono mantenuti dalle due facce che uniscono, quindi sopravvivono alle modifiche di dimensione a monte.

## Guscio

Il kernel a mesh lo costruisce. Si possono aprire solo facce piane ("Guscio: in questa versione apre solo facce piane (lo costruisce il kernel a mesh)."); pareti di spessore diverso non sono ancora costruite. Vedere [Arrotondare, smussare e svuotare](topic:fillet-chamfer-shell).

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Parete (mm) | Maggiore di 0 | 2 |
| Le pareti crescono verso l'esterno (le facce restano dentro) | Disattivato: le pareti vanno verso l'interno. Attivato: vanno verso l'esterno | Disattivato |
| Facce aperte | Le facce rimosse, almeno una, con **Rimuovi** | Le facce scelte quando è stata aggiunta |

{{ui:Scegli facce}} cambia le facce aperte.

## Solido importato

Creato aprendo un file STEP, STL, OBJ o 3MF: un corpo solido di triangoli senza una cronologia propria ([Aprire un file STEP](topic:import-step), [Aprire un STL, OBJ o 3MF](topic:open-meshes)). Mostra il file da cui proviene e ciò che l'importazione ha riparato; **Unità nel file**, **Verso l'alto nel file** e **Da usare per** restano modificabili. Uno solido STEP importato da una versione precedente che aveva il kernel esatto resta nella cronologia segnato come non costruito; aprire di nuovo il file STEP per importarlo come triangoli.

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Verso l'alto nel file | Z verso l'alto (la maggior parte dei CAD), Y verso l'alto | Z verso l'alto |

Serie e specchi possono copiare un solido importato, ma non un raccordo, uno smusso o un guscio.

## Elica e spirale

{{ui:Elica}} è una curva di riferimento (asse, punto di partenza, raggio, passo, giri o altezza, angolo iniziale, verso, svasatura); {{ui:Spirale}} fa scorrere un filo tondo o un contorno disegnato lungo un'elica: una molla, una nervatura, oppure con **Taglia** una scanalatura elicoidale. Entrambe sono costruite dal kernel a mesh; un pezzo con una spirale resta su di esso anche quando i Solidi esatti sono attivi. Vedere [Elica e spirale](topic:helix-and-coil).

## Forme pronte

{{ui:Parallelepipedo}}, {{ui:Cilindro}}, {{ui:Cono}}, {{ui:Sfera}} e {{ui:Toro}} (Feature, Altro) creano un solido da dimensioni digitate, posizionato su un piano o una faccia piana senza uno schizzo, con Aggiungi, Taglia o Interseca. Le forme tonde seguono l'impostazione Curve. Vedere [Forme pronte](topic:ready-shapes).

## Cupola

{{ui:Cupola}} (Feature, Altro) alza una cupola su ciascuna faccia piana scelta da un'altezza digitata, oppure infossa un piatto con un'altezza negativa; Tonda o con cima piatta. Vedere [Cupola](topic:dome).

{{ui:Scatola e coperchio}} e {{ui:Coperchio da apertura}} (Feature, Altro) creano una scatola con un coperchio che si incastra da dimensioni digitate, oppure un coperchio dal bordo scelto di un pezzo aperto, come secondo pezzo accanto a essa, in stili a tappo, a calotta, a doppia parete e piatto con un adattamento stretto, normale o largo. Vedere [Scatola e coperchio](topic:box-and-lid).

{{ui:Taglierina da contorno}} (Feature, Altro) crea una taglierina stampabile dai contorni chiusi di uno schizzo: una parete sottile con un bordo affilato su un bordo piatto, con ponti che tengono le forme interne come gli occhi di un volto. Vedere [Taglierina da contorno](topic:cutter-from-outline).

{{ui:Distanziale}}, {{ui:Gancio a scatto}} e {{ui:Cerniera}} (Feature, Altro, Ferramenta stampata) creano un distanziale, un gancio a scatto a sbalzo con la sua deformazione calcolata, e una cerniera a due ante (con perno separato o stampata sul posto) da dimensioni digitate, come funzioni modificabili più tardi. Vedere [Ferramenta stampata](topic:printed-hardware).

{{ui:Griglia di celle}} (Pattern, e il gruppo Feature della barra degli strumenti) riempie il contorno di uno schizzo o una faccia piana con celle tonde, quadrate, esagonali o a asola e le taglia attraverso il pezzo in un solo passo, per sfiatatoi, griglie e alleggerimenti. Vedere [Griglia di celle](topic:cell-grid).

## Difetti

Rimuove le facce scelte, oppure ogni foro, sporgenza, tasca, raccordo e smusso sotto una certa dimensione, e chiude la lacuna in modo che il solido resti chiuso. Lavora su un solido STEP aperto e sui propri pezzi, ed è costruito dal kernel a mesh (con i Solidi esatti attivi il pezzo ripiega su di esso e lo dice). Vedere [Difetti](topic:defeature).

## Scarico d'angolo

Taglia un foro tondo (osso di cane o a T) in ogni angolo interno di una tasca o di un ritaglio, attraverso la sua profondità, così un pezzo quadrato entra. È una funzione nella cronologia e segue la tasca quando la si modifica; per il solo percorso utensile usare **Scarichi d'angolo** su un'operazione di Produzione. Costruito dal kernel a mesh (con i Solidi esatti attivi il pezzo ripiega su di esso e lo dice). Vedere [Scarico d'angolo](topic:corner-relief).

## Impronta

Imprime un sketch chiuso e il testo su una faccia, in rilievo o incavato: proiettato su una faccia piana, avvolto intorno a un cilindro o a un cono con le lunghezze mantenute lungo la superficie. Costruito dal kernel a mesh (con i Solidi esatti attivi il pezzo ripiega su di esso e lo dice). Vedere [Impronta e incisione](topic:emboss).

## Ingranaggi e zigrinatura

{{ui:Ingranaggio cilindrico a denti dritti}}, {{ui:Ingranaggio elicoidale}}, {{ui:Ingranaggio a spina di pesce}}, {{ui:Corona dentata}} e {{ui:Cremagliera}} (Feature, Altro) creano un solido dentato da un modulo, un numero di denti e un angolo di pressione, con denti a evolvente, gioco, foro e larghezza di fascia. {{ui:Zigrinatura}} taglia scanalature dritte o a rombo intorno a un albero scelto. Costruiti dal kernel a mesh (con i Solidi esatti attivi il pezzo ripiega su di esso e lo dice). Vedere [Ingranaggi e zigrinatura](topic:gear-and-knurl).

## Funzioni dagli add-on

Alcuni add-on portano tipi di funzione propri. Se ne crea una con il pulsante dell'add-on. Compare nella cronologia come qualunque altra funzione: viene ricostruita con il pezzo, le sue impostazioni sono a destra, e può essere soppressa, riportata indietro, spostata, rinominata, usata in una serie ed eliminata, con Annulla per ogni modifica. Una funzione che legge uno schizzo ha una casella **Schizzo** e segue quello schizzo e la faccia su cui poggia. Una funzione può anche prendere **facce, spigoli o vertici** del pezzo come ingressi: la sua casella elenca ciò che è stato scelto, **Scegli nella vista** permette di cliccarli nella vista 3D (cliccare di nuovo il pulsante quando si è finito) e **Svuota** lo svuota. Ciò che si sceglie viene ricordato per nome, non per posizione, quindi la funzione segue una modifica a monte: rendere la piastra più profonda e un'asta sul suo spigolo o un tampone sulla sua faccia si muovono con essa. Un nome che non esiste più, per esempio quando la funzione che ha creato la faccia è soppressa, viene mostrato come **non più trovato** e la funzione lo dice; riportare quella funzione e ritrova il suo spigolo, senza nulla da scegliere. Una funzione può usare solo ciò che ha creato una funzione precedente. Un pezzo che contiene un ingresso del genere viene salvato come versione più recente del file, e PartCraft 0.12 dice che è troppo nuovo invece di scartare le scelte. Il kernel a mesh costruisce queste funzioni, quindi le facce curve sono fatte di piccole facce piane. Con l'add-on Solidi esatti attivo, un pezzo che ne contiene una viene costruito dal kernel a mesh, e la riga di stato lo dice.

Il pezzo conserva le impostazioni della funzione e la forma che ha costruito l'ultima volta. Quando l'add-on non è aggiunto o è disattivato, il pezzo si apre, si costruisce e si salva comunque, e la funzione è segnata **add-on mancante** nella cronologia. Le sue impostazioni sono mostrate ma non si possono cambiare. Si può ancora sopprimerla, spostarla, rinominarla o eliminarla. Se il suo schizzo cambia mentre l'add-on manca, la forma memorizzata resta come era e la funzione dice che potrebbe essere superata. Aggiungere di nuovo l'add-on e la funzione viene costruita dal proprio schizzo e dalle impostazioni. Una funzione creata da una versione più recente di un add-on è segnata **add-on più recente** e trattata allo stesso modo. Un pezzo con una funzione del genere non si apre in un PartCraft più vecchio, che dice che il file è più recente.

## Ciò che ogni funzione ha

In fondo al pannello di ogni funzione:

| Pulsante | Fa |
|---|---|
| {{ui:Sopprimi}} / {{ui:Ripristina}} | Spegne o accende. Le funzioni che ne hanno bisogno non vengono costruite mentre è spenta |
| {{ui:Torna qui}} | Costruisce solo le funzioni sopra questa. Le nuove funzioni vanno alla barra di rollback |
| {{ui:Sposta su}} / {{ui:Sposta giù}} | Riordina, quando ciò che usa non finirebbe sotto di essa. Altrimenti grigio con il motivo |
| {{ui:Elimina}} | Elimina, e (dopo aver chiesto) ogni funzione che la usa |
| Nome | Rinomina (fino a 60 caratteri) |

Le funzioni con uno schizzo elencano anche **Quote dello schizzo**, modificabili sul posto.

## Stati nella cronologia

| Stato | Mostrato come | Significato |
|---|---|---|
| Costruita | Normale | Tutto a posto |
| Avviso | ⚠ | Costruita, con qualcosa da verificare: "Sovradefinito: 1 relazione non serve." oppure "Dopo questo non resta nulla del pezzo." |
| Errore | ⚠ errore, rosso | Non può essere costruita; il messaggio dice perché |
| Non costruita | ⚠ non costruita | Richiede una funzione fallita, soppressa o riportata indietro, oppure richiede un kernel esatto che questa versione non ha ("Sweep: non ancora implementato. …") |
| Soppressa | off | Spenta |
| Riportata indietro | grigia, sotto la barra di rollback | Non costruita finché non si va avanti |

## Impostazioni del pezzo

Cliccare lo spazio vuoto in modo che nulla sia selezionato. Il pannello destro mostra **Pezzo**:

- **Nome**: il nome del pezzo, usato per i nomi dei file e per il cartiglio del disegno (fino a 120 caratteri).
- **Curve**: vedere sotto.

### Risoluzione delle curve

Il kernel a mesh costruisce il solido da solo a partire da facce piane, quindi la vista, STL, 3MF, lo STEP sfaccettato, il volume e le viste del disegno seguono **Curve**: quante facce per giro completo.

| Impostazione | Facce per giro | Volume di una forma tonda |
|---|---|---|
| Grossolana (32 per giro) | 32 | Circa lo 0,64 % sotto il valore reale |
| Normale (64 per giro) | 64 | Circa lo 0,16 % sotto (il predefinito) |
| Fine (128 per giro) | 128 | Circa lo 0,04 % sotto |
| Molto fine (256 per giro) | 256 | Circa lo 0,01 % sotto |

Curve più fini danno esportazioni e viste più lisce, e ricostruzioni più lente. L'impostazione è salvata nel file del pezzo.

## Non ancora implementato

Raccordi a raggio variabile, raccordi e smussi su spigoli tondi, gusci che aprono facce curve, sformo su facce curve, sweep, loft, nervatura, solidi STEP con facce curve esatte, coni conici, e riferimenti sulle facce e sugli spigoli del solido richiedono un kernel esatto, che questa versione non ha. Non ancora implementati anche: fori filettati e svasati. Vedere [Cosa non è ancora implementato](topic:not-built-yet).
