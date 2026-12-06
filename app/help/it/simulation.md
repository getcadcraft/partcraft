---
title: Verificare sforzo e deformazione (Simulazione)
summary: Scegliere un materiale, vincolare le facce, aggiungere forze, pressioni o il peso proprio del pezzo, risolvere, e leggere sul modello lo sforzo di von Mises, lo spostamento, il coefficiente di sicurezza, le reazioni e le frequenze naturali, con ciò che il metodo può e non può dire.
keywords: simulazione, FEA, analisi in tempo reale, aggiorna mentre modifico, rompi, cosa cede per primo, fattore di carico, non lineare, plasticità, snervamento, deformazione plastica, bilineare, contatto, coppia di contatto, penalità, incollato, contatto senza attrito, CalculiX, .inp, .frd, elementi finiti, sforzo, deformazione, von Mises, spostamento, deformazione, coefficiente di sicurezza, fattore di sicurezza, snervamento, reazione, carico, forza, pressione, gravità, peso proprio, vincolato, senza attrito, supporto, vincolo, materiale, acciaio, alluminio, titanio, ABS, PLA, nylon, frequenza naturale, modale, vibrazione, mesh, dimensione dell'elemento, tetraedrico, tetraedri, mesh tetraedrica, voxel, qualità della mesh, esaedri, mesh esaedrica, mesh esaedrica prevalente, mattone, jacobiano scalato, sforzo principale, deformazione equivalente, stima dell'errore, facce curve, fori, raccordi, adattivo, raffinamento adattivo, raffinamento automatico, h-adattivo, convergenza, convergenza della mesh, superficie esatta, sfera, cono, toro, spline, forma libera
from: a22e8680
---

L'area di lavoro Simulazione risponde alla domanda "si piega o si rompe sotto questo carico?" per il pezzo che si sta modellando. È uno studio **statico lineare** (piccole deformazioni, il materiale resta elastico) oppure uno studio di **frequenze naturali**, risolto su una mesh di tetraedri quadratici che segue le facce del pezzo (oppure, se si sceglie, di piccoli cubi uguali). Lavora sulle facce con nome che il kernel a mesh dà al pezzo (vedere [Il kernel a mesh](topic:solid-kernels)).

Scegliere **Simulazione** nella casella **Area di lavoro** a sinistra della barra degli strumenti. Il pezzo non viene modificato; lo studio viene salvato dentro il file del pezzo e ogni modifica a esso può essere annullata.

## Impostare uno studio

1. Premere **Nuovo studio** nel pannello destro.
2. Scegliere il **Materiale**. Il pannello mostra la sua rigidezza (E), il coefficiente di Poisson, la densità e la tensione di snervamento. I valori sono cifre tipiche da manuale; i valori certificati del fornitore possono differire.
3. Scegliere la **Mesh**:
   - **Tetraedrica (accurata)**, l'impostazione predefinita: tetraedri a 10 nodi le cui facce esterne giacciono sulle facce del pezzo, con spigoli curvi su fori, raccordi e altre facce tonde. I nodi su facce piane, cilindriche, coniche, sferiche e toriche, su facce di rotazione ed estrusione e su facce a forma libera (B-spline) stanno sulla superficie esatta; ogni altro tipo di faccia segue la propria mesh di visualizzazione, e la tabella dei risultati dice quante facce lo hanno fatto. La mesh viene infittita da sola vicino alle facce curve, alle pareti sottili e agli spigoli vivi.
   - **Esaedri (curvi, prevalentemente esaedrici)**, per studi statici: mattoni quadratici a 20 nodi le cui facce esterne giacciono sulle facce del pezzo, così un foro o una parete tonda è una curva liscia e non una scala. Ogni elemento è oggi un esaedro (non vengono mescolati tetraedri). PartCraft prova prima una griglia regolare di mattoni con i nodi sulla superficie spostati sulle facce esatte; un pezzo a facce piane, o un foro la cui dimensione si adatta alla griglia, risultano in mattoni puliti e quasi quadrati. Quando la griglia non può dare elementi puliti (un pezzo fortemente curvo o sottile), ogni tetraedro della mesh tetraedrica curva viene invece tagliato in quattro esaedri, che funziona sempre e segue ogni curva. La tabella dei risultati dice quale metodo è stato usato e quanto sono buoni i mattoni (vedere "La mesh" sotto i limiti). Gli studi di frequenze naturali, calore, instabilità e non lineari usano tetraedri: con uno di questi tipi la casella mostra Tetraedrica.
   - **Cubi voxel (veloce)**: il pezzo riempito di cubi uguali. Rapido, ma le facce curve diventano scalini. Gli studi salvati prima che esistesse la mesh tetraedrica mantengono questa.
4. Lasciare **Dimensione dell'elemento** vuota per una dimensione automatica (circa 12.000 tetraedri, 3.000 esaedri, oppure 20.000 cubi), oppure digitarne una in millimetri. Il pannello mostra quanti elementi circa risulteranno prima che vengano aggiunti i punti più fini. Con i tetraedri, **Elementi più piccoli sulle facce curve** (attivo per impostazione predefinita) raffina fori e raccordi, dove lo sforzo di solito raggiunge il picco.

### Raffinare automaticamente

Con i tetraedri, uno studio statico o di instabilità (senza un carico termico), uno studio di frequenze naturali e uno studio termico stazionario offrono **Raffina automaticamente (adattivo)**. Spuntarlo e impostare:

- **Errore obiettivo (%)**: la risoluzione si ferma quando l'errore stimato scende sotto questo valore (1 % per iniziare).
- **Passate massime**: il numero massimo di risoluzioni che può eseguire (5 per iniziare, al massimo 10).

Ogni passata risolve, trova gli elementi con il più grande errore stimato, li divide (e i pochi vicini necessari a mantenere la mesh integra), e risolve di nuovo. I nuovi nodi sulle facce curve vanno sulla superficie esatta. I risultati mostrano poi una tabella e un grafico con, per ogni passata, gli elementi, le incognite, l'errore stimato e lo sforzo di picco (o la temperatura) e lo spostamento (o il flusso di calore), e una riga che dice perché si è fermato: l'obiettivo è stato raggiunto, le passate sono finite, la mesh successiva sarebbe troppo grande, oppure una passata è fallita (si vede allora l'ultima passata buona).

Leggere la stima come una stima. Essa (Zienkiewicz–Zhu; confrontata con risposte esatte, legge circa da 0,6 a 0,95 dell'errore vero) misura l'errore su **tutto il pezzo**, quindi un picco di sforzo in un foro o in un raccordo di solito è ancora un po' impreciso quando la stima sembra piccola: per una concentrazione di sforzo, impostare l'obiettivo sotto l'1 % e osservare il picco stabilizzarsi di passata in passata. In uno spigolo interno vivo o sul bordo di una faccia vincolata lo sforzo vero è infinito, quindi la stima non ci arriva mai: le passate finiscono invece.

**Frequenze naturali e instabilità.** Per uno studio di frequenze naturali la stima copre ogni modo richiesto, ciascuno contato allo stesso modo; la tabella e il grafico seguono le prime due frequenze. Su un pezzo con sole facce piane una frequenza può solo scendere di passata in passata (ogni mesh contiene quella precedente); anche le facce curve si avvicinano alla loro forma vera, il che può spostare una frequenza un po' in un senso o nell'altro. Per l'instabilità la stima copre lo stato di precarico e i modi di instabilità, e la tabella segue i fattori di carico. Verificato su una barra d'acciaio di 100 × 10 × 10 mm: la prima frequenza si stabilizza da 812,4 a 811,9 Hz in quattro passate, 0,4 % sotto Eulero–Bernoulli (che ignora il taglio), e il fattore di carico della colonna entro lo 0,5 % di Eulero.

## Vincolare e caricare

Ogni studio richiede almeno un vincolo e, per lo sforzo, un carico.

1. Premere {{ui:Vincolo}} nella barra degli strumenti. Il nuovo vincolo è selezionato e aspetta le facce: cliccare le facce che restano ferme (cliccare di nuovo una faccia per toglierla). Premere **Fine selezione** o {{key:Esc}} quando si è finito. Coni blu segnano le facce vincolate.
2. Premere {{ui:Forza}} e cliccare le facce su cui agisce la forza. Nel pannello digitare la **Forza totale** in newton e scegliere la sua **Direzione**: entrante nella faccia, oppure lungo un asse. La forza viene ripartita sulle facce scelte in proporzione all'area. Frecce arancioni la mostrano.
3. Premere {{ui:Pressione}} per una pressione in MPa (N/mm²) che spinge nelle facce scelte; una pressione negativa tira.

Altri tipi sono nell'elenco **Aggiungi** del pannello: una **Faccia senza attrito** (la faccia può scorrere lungo sé stessa ma non allontanarsi da sé — usarla per piani di simmetria e supporti lisci) e la **Gravità** (il peso proprio del pezzo, 9,81 m/s², nella direzione che si sceglie).

Un vincolo che lascia il pezzo libero di scorrere o ruotare viene rifiutato, dicendo quale movimento resta libero.

## Risolvere e leggere i risultati

Premere {{ui:Risolvi}}. Il lavoro gira in secondo piano; {{ui:Ferma}} lo annulla. Poi:

- Il pezzo è colorato dallo **sforzo di von Mises**; scegliere **Spostamento** oppure **Coefficiente di sicurezza** in **Mostra**. La legenda dà la scala.
- Puntare il pezzo per leggere i valori sotto il puntatore.
- Spuntare **Forma deformata** per vedere il pezzo piegato (il movimento è ingrandito dalla **Scala**; quello reale è nella tabella).
- La tabella elenca lo sforzo massimo e dove si trova, lo spostamento massimo, il più piccolo **coefficiente di sicurezza** (tensione di snervamento ÷ sforzo di von Mises; sotto 1 il materiale cede), il carico applicato e le **reazioni** nei vincoli (bilanciano il carico), e la mesh usata.

Per le **frequenze naturali**, scegliere quel **Tipo**, impostare quanti **Modi**, e risolvere. Ogni modo mostra la propria frequenza e forma (le forme sono scalate a 1 nel loro movimento massimo).

Se si modifica il pezzo, i risultati vengono segnati come non aggiornati: risolvere di nuovo.

## Snervamento e contatto (studi non lineari)

Altri due tipi di studio vanno oltre "il materiale resta elastico":

- **Non lineare (il materiale cede)** segue la retta del materiale fino alla sua tensione di snervamento, poi una pendenza più piatta (**Pendenza dopo lo snervamento**, 1 % di E se lasciata vuota). Il carico continua in **Passi di carico**; un passo che non si stabilizza viene dimezzato da solo. I risultati aggiungono **Deformazione plastica** ai grafici e dicono quanto carico è stato portato. Se un passo non si stabilizza ancora, lo studio si ferma all'ultimo passo buono e il pannello dei Problemi ⚠ dice dove: il pezzo ha esaurito la resistenza in quel punto (un collasso), oppure i passi sono troppo grandi.
- **Contatto tra pezzi** permette a pezzi separati del pezzo di spingersi a vicenda. Aggiungere una **Coppia di contatto**, scegliere le facce del lato A (quelle che premono) con {{ui:Scegli facce}}, poi il lato B con {{ui:Seleziona le facce del lato B}}. I pezzi **senza attrito** spingono, scorrono e si separano; i pezzi **incollati** restano attaccati. Ogni pezzo viene messo in mesh da solo, quindi un piccolo spazio tra di essi va bene. Il contatto è un metodo a penalità: i pezzi si affondano un po' l'uno nell'altro (il **fattore di penalità** × E ÷ dimensione dell'elemento imposta quanto il contatto è rigido). La tabella mostra l'affondamento più profondo, e il pannello dei Problemi avvisa quando supera l'1 % della dimensione dell'elemento: aumentare il fattore o usare elementi più piccoli.

Entrambi usano la mesh tetraedrica. Attrito, grandi scorrimenti e grandi rotazioni non vengono risolti qui.

## Eseguire in CalculiX

**Esporta › Deck CalculiX (.inp)** (oppure {{ui:Salva un deck CalculiX (.inp)}} nel pannello) salva lo studio come file di input per CalculiX, un programma separato che si installa e si esegue da sé: la stessa mesh, materiale, vincoli, carichi e coppie di contatto, in mm, N e MPa. Eseguirlo, poi **Esporta › Risultati CalculiX (.frd)** rilegge il suo file di risultati sulla stessa mesh e mostra lo spostamento (e lo sforzo di von Mises quando il file contiene gli sforzi). Se nel frattempo si è modificato il pezzo o la dimensione dell'elemento, la mesh non è più la stessa e PartCraft lo dice: salvare un nuovo deck.

## Quanto fidarsi

PartCraft verifica il proprio risolutore contro formule a mano (la freccia dell'estremità di una mensola PL³/3EI entro l'1 %, l'allungamento di una barra PL/AE esatto, la prima frequenza di una mensola entro il 3 %, lo sforzo attorno a un foro in una piastra). Tuttavia, tenere a mente questi limiti:

- **La mesh.** Con i tetraedri, PartCraft verifica la freccia e lo sforzo di flessione di una mensola (entro lo 0,3 %), lo sforzo in un foro di una piastra (Kt, entro circa l'1 %), un tubo spesso sotto pressione (Lamé, entro lo 0,3 %) e la prima frequenza (entro lo 0,4 %). La tabella mostra la **qualità della mesh** (gli angoli più piccoli e più grandi tra le facce degli elementi; sotto circa 10° un elemento è scarso) e un **errore stimato sullo sforzo**: se supera di qualche percento, risolvere di nuovo con una dimensione dell'elemento più piccola, oppure lasciare che lo faccia **Raffina automaticamente**. Su una piastra con un foro e una barra con due intagli sui bordi, il raffinamento automatico ha raggiunto entro l'1 % il Kt del manuale con circa un sesto delle incognite che serviva per infittire tutta la mesh. Con i cubi voxel un foro o un raccordo è una scala alla dimensione del cubo, quindi lo sforzo lì è approssimativo.
- **La mesh esaedrica.** Verificata in laboratorio contro il manuale e contro i tetraedri: la freccia dell'estremità di una mensola (0,10 % alta su 4.992 incognite; tetraedri: 0,14 % su 7.515), lo sforzo di picco sul bordo di un foro in una piastra (Kt di Heywood: 0,44 % basso su 28.671 incognite; tetraedri: 2,4 % alto su circa 135.000) e un tubo spesso sotto pressione (Lamé: sforzo circonferenziale 0,06 % alto e movimento radiale 0,05 % alto su 27.225 incognite; tetraedri: 0,05 % su 17.844, quindi lì gli esaedri coincidono ma usano più incognite). La riga **Qualità della mesh esaedrica** della tabella dà il metodo, il *jacobiano scalato* più piccolo e medio (1 è un cubo perfetto; sotto circa 0,1 un elemento è scarso), gli angoli degli spigoli, il rapporto tra lo spigolo più lungo e quello più corto, e quanto è lontano dalla sua superficie esatta il nodo più distante. I mattoni fatti dalla griglia sono spesso da 0,7 a 1; i mattoni fatti tagliando tetraedri sono da 0,15 a 0,5 (angoli da circa 20° a 160°), il che costa un po' di precisione a parità di incognite, e sono più numerosi. La dimensione dell'elemento è la dimensione del mattone; la dimensione automatica punta a circa 3.000 mattoni (fino al doppio quando si tagliano tetraedri). La mesh esaedrica ha una dimensione unica ovunque (senza raffinamento automatico né errore stimato), e il metodo a griglia richiede circa tre mattoni attraverso una parete sottile.
- **Gli angoli interni vivi e gli spigoli delle facce vincolate non hanno un vero picco di sforzo.** Il valore lì continua a crescere man mano che gli elementi diventano più piccoli. Leggere gli sforzi un po' lontano da questi punti, oppure arrotondare l'angolo nel modello.
- **Risultati da leggere.** Oltre allo sforzo di von Mises, allo spostamento e al coefficiente di sicurezza, uno studio tetraedrico mostra lo **sforzo principale massimo e minimo** (trazione e compressione) e la **deformazione equivalente**. Spuntare **Mostra mesh** per vedere gli elementi.
- **Gli studi statici sono lineari ed elastici.** Per snervamento e contatto usare i tipi di studio non lineari qui sopra; grandi deformazioni e fatica non vengono risolte. Calore, sforzo termico e instabilità lineare sono tipi di studio a sé: vedere [Calore, sforzo termico e instabilità](topic:thermal-and-buckling).
- **Ogni materiale è uguale in tutte le direzioni.** Le plastiche stampate in 3D sono più deboli attraverso i loro strati, spesso di un terzo o più.
- Questa è una versione di laboratorio: verificare in altro modo i pezzi che contano.

## Aggiornare mentre si modifica (Live)

Spuntare **Aggiorna mentre modifico** nel blocco Risolvi e le risposte della Simulazione seguono le modifiche. Cambiare una quota, un carico, il materiale o l'ambiente e appare subito una **risposta rapida**, calcolata con elementi quattro volte più grandi di quelli dello studio; quando ci si ferma per un momento (circa un secondo) la **risposta raffinata** dello studio la sostituisce. I risultati dicono quale si sta guardando ("Risposta rapida" oppure "Risposta raffinata") e la dimensione dell'elemento. La risposta rapida è buona per direzione e ordine di grandezza: su una mensola d'acciaio era entro l'1 % nella freccia e circa il 4 % nello sforzo rispetto a quella raffinata. Fidarsi di quella raffinata per i numeri che si useranno. Gli studi statici, di frequenze naturali, termici e di instabilità funzionano così; Live è un'impostazione di vista e non viene salvata nel pezzo. Una Risolvi premuta a mano resta com'è fino alla modifica successiva.

## Scoprire cosa cede per primo (Rompi)

Per uno studio statico o di instabilità, premere **Cosa cede per primo?** nel blocco **Rompi**. PartCraft scala i carichi dello studio (forze, pressioni e peso insieme) finché il pezzo cede ed elenca, dal peggiore, **il fattore di carico allo snervamento** (il fattore sui carichi di oggi al quale lo sforzo di von Mises più alto raggiunge la tensione di snervamento del materiale, con un segno rosso dove succede) e **il fattore di carico all'instabilità** con gli stessi vincoli e carichi. Un fattore di 4,3 vuol dire che il pezzo sopporta 4,3 volte il suo carico prima di snervarsi; **un fattore sotto 1 vuol dire che cede già così caricato**, e compare nell'elenco dei Problemi come errore (il risultato più debole è mostrato come nota anche quando tutto è rispettato). I fattori vengono da uno studio lineare sui tetraedri alla propria dimensione dell'elemento, quindi valgono quanto vale quello studio: lo sforzo su una faccia vincolata o su un angolo vivo non ha un vero picco (vedere sopra), e il fattore di snervamento lì sarà dal lato prudente. Il proprio assistente può eseguire lo stesso controllo con lo strumento `break_run`.

## Correlati

- [Calore, sforzo termico e instabilità](topic:thermal-and-buckling)
- [Far crescere una forma dai carichi (Generativa)](topic:generative-design)
- [Misurare distanze, angoli e massa](topic:measure)
- [Cosa non è ancora implementato](topic:not-built-yet)
