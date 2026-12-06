---
title: Preparare un pezzo per la stampa 3D
summary: Verificare che un pezzo o un assieme sia chiuso, che entri nel piano della stampante e che stia su una base, poi scaricarlo come STL o 3MF per il proprio slicer.
keywords: pezzo di prova, prova di montaggio, stampa di prova, tolleranza, prova di gioco, stampa 3d, stampante 3d, stampa, stampante, slicer, stl, 3mf, a tenuta d'acqua, chiuso, varietà, piano, dimensione del piano, piano di stampa, sbalzo, supporti, base, millimetri, esportazione, filettature, gioco
from: 6ffa1d61
---

Uno slicer ha bisogno di una forma chiusa: nessun foro, ogni faccia rivolta verso l'esterno, nulla che passi attraverso sé stesso. I pezzi costruiti da PartCraft sono chiusi per costruzione, quindi il controllo dice soprattutto la dimensione, se il pezzo entra nel piano della stampante, se sta appoggiato su una faccia piana e quanto sporge.

## Verificare e scaricare

1. Facoltativo, una volta: impostare il piano della propria stampante in {{ui:Impostazioni}} › PartCraft › **Stampante 3D**: larghezza, profondità e altezza in millimetri. Lasciarli vuoti per saltare quel controllo.
2. Scegliere {{ui:Esporta}}, poi {{ui:Verifica per la stampa 3D (STL o 3MF)…}}.

   La finestra dice "Pronto per la stampa" oppure "Non pronto per la stampa", elenca ciò che non va, e dà la dimensione sul piano (X × Y × Z, in millimetri), il volume e il numero di triangoli.

3. Cliccare {{ui:Scarica 3MF}} oppure {{ui:Scarica STL}}. Il file è lo stesso di {{ui:Esporta}} › {{ui:3MF, per la stampa 3D}} oppure {{ui:STL, per la stampa 3D}}.

In un assieme, il controllo e i file prendono l'intero assieme, ogni copia dove è posizionata.

Il pezzo viene controllato come l'esportazione lo scrive: ciò che in PartCraft punta in alto (perpendicolare al Piano superiore) punta in alto sul piano. Un pezzo schizzato sul Piano superiore giace piatto.

## Cosa può dire la finestra

**Non pronto per la stampa** (uno slicer potrebbe rifiutarlo o stamparlo male): fori (spigoli con una faccia su un solo lato), spigoli condivisi da tre o più facce, facce rivolte in senso opposto, un corpo rovesciato, oppure un corpo che attraversa sé stesso. Un pezzo costruito in PartCraft non dovrebbe mai mostrarli; se ne mostra uno, vedere [Risoluzione dei problemi](topic:troubleshooting).

**Avvisi** (si stampa, ma conviene dare un'occhiata prima):

- **Più grande del piano della stampante**, anche ruotato di 90°.
- **Nulla è piatto in basso**: ruotare il pezzo nello slicer così una faccia appoggia sul piano, altrimenti servono supporti o una zattera.
- **Sporge più di 45° dalla verticale**: quelle facce richiedono supporti, così com'è. Un altro verso può richiederne meno.
- **Corpi separati si sovrappongono** oppure **si toccano faccia a faccia**: gli slicer di solito li fondono. {{ui:Combina}} in Funzioni › Altro li unisce in un solo corpo. Vedere [Corpi](topic:bodies).
- **Sotto 1 mm di larghezza**: verificare le dimensioni del pezzo.

## Filettature che si stampano

Una filettatura modellata si stampa come una vera filettatura. Darle un po' di **Gioco** perché una vite stampata entri in un dado stampato: vedere [Filettature](topic:threads).

## Smussare le facce tonde

STL e 3MF sono fatti di triangoli. Per facce tonde più lisce, cliccare uno spazio vuoto in modo che nulla sia selezionato, e impostare **Curve** su **Fine (128 per giro)** oppure **Molto fine (256 per giro)** nel pannello destro prima di esportare. Più triangoli significano file più grandi.

## Più grande, più piccolo, o in pezzi

- **Esporta › Scala per la stampa (STL o 3MF)…** salva il pezzo scalato per asse senza cambiarlo: una **tolleranza di ritiro** in percento (dimensione × (1 + s), oppure la dimensione esatta ÷ (1 − s)) per un modello di fusione, oppure fattori semplici, rispetto al centro, all'angolo più basso, al centro del fondo o all'origine.
- **Esporta › Dividi per la stampa (zip di pezzi)…** taglia un pezzo troppo grande per la stampante in pezzi che entrano ciascuno nel piano indicato, uniti da perni, chiavette, code di rondine, fori per spine o tasche per magneti (con la tolleranza impostata), ogni pezzo e ogni giunto numerati, e salva i pezzi come STL o 3MF in uno zip con un foglio di assieme. Il pezzo stesso non cambia.

## Pareti troppo sottili per stampare

Sotto i controlli, **Spessore parete** misura ogni faccia attraverso il solido fino all'altro lato. Digitare il **Spessore minimo da consentire** (0,8 mm all'inizio, che sono due linee di un ugello da 0,4 mm; da 0,2 a 10 mm). PartCraft mantiene ciò che si digita.

- Le facce sotto il limite sono **rosse** sul pezzo mentre la finestra è aperta; le facce sotto 1,5 volte il limite sono **arancio**: si stampano ma possono venire deboli. I colori spariscono quando si chiude la finestra.
- I punti sono elencati dal più sottile con la funzione che li ha creati. **Mostra** gira la vista su uno di essi.
- Su un pezzo grande vengono misurate solo alcune facce, e la riga dice quante; le altre prendono lo spessore dei loro vicini.
- Un pezzo che non è chiuso non viene misurato: correggere prima ciò che il controllo elenca.

Questo è solo un avviso: STL e 3MF vengono comunque scritti con la parete sottile così com'è.

## Provare prima il montaggio

Un supporto che richiede sei ore di stampa è un modo scomodo per scoprire che i suoi fori M4 sono troppo stretti. In **Esporta › Verifica per la stampa 3D** il pulsante **Pezzo di prova del montaggio…** crea una piccola piastra con solo i punti che devono combaciare, così la si può stampare in pochi minuti prima.

1. Aprire **Esporta › Verifica per la stampa 3D** e premere **Pezzo di prova del montaggio…**. L'elenco mostra i punti che PartCraft ha trovato dalle funzioni, non indovinandoli sulle facce: fori e tagli tondi (un foro di prova per ogni misura, con il numero, come *Foro 4,3 (2)*), fori filettati e filettature, risalti e perni, asole e linguette piccole, e ferramenta stampata come un gancio a scatto. Per provare una faccia, sceglierla nella vista prima di aprire la finestra e viene aggiunta come *Faccia scelta*.
2. Spuntare i punti da includere. **Margine attorno a ciascun punto** (3 mm all'inizio) è il materiale mantenuto intorno a ciascuno. **Altezza mantenuta di un foro passante** (4 mm) mantiene solo quella profondità; una filettatura o un gancio mantengono la loro altezza intera. **Piano X** e **Piano Y** sono i limiti della piastra. La finestra dice quanto è grande la prova: *La prova è il 4 % del pezzo*.
3. Premere **Scarica 3MF** (ogni pezzo come oggetto con nome) oppure **Scarica STL**. I pezzi stanno affiancati con la faccia di taglio in basso. Un piccolo numero in rilievo viene messo sulla parte superiore di un pezzo dove c'è un punto piano libero; dove non c'è, la riga di stato dice quale pezzo è quale dalla sua posizione sulla piastra. Un punto che non può essere ritagliato come pezzo chiuso viene lasciato fuori ed elencato.

### Il pezzo ricorda la risposta

Dopo un download la finestra di stampa dice **Montaggio: non provato**, e la stessa riga compare nel blocco **Pezzo** delle proprietà. La volta successiva in cui si apre **Verifica per la stampa 3D**, PartCraft chiede **Ha combaciato?**: **Combacia**, **Troppo stretto** o **Troppo largo** (scegliere il punto) oppure **Non ancora provato**. La domanda non blocca mai l'esportazione; **Non ancora provato** chiude la finestra e la domanda torna la volta successiva. La risposta viene salvata nel file e viaggia in uno script (come uno studio chiamato montaggio).

Quando si modifica una funzione coperta dal pezzo di prova (il foro a 4,5, per esempio), la riga torna a **non provato** e nomina la funzione, e il vecchio pezzo di prova non è più quello di cui fidarsi: stamparne uno nuovo oppure rispondere di nuovo per il pezzo che si ha in mano.

PartCraft non cambia alcun gioco in base alla propria risposta, e non dà un tempo di stampa in ore: non ha uno slicer dentro. Il controllo di laboratorio riguarda i file, non una stampa reale. I fori creati da una serie vengono contati una volta, e i giunti lasciati da Dividi per la stampa non vengono elencati.

## Non controllato

Dettagli più piccoli di quanto il proprio ugello può disegnare, spazi sottili tra le pareti, e come lo slicer disporrà i supporti. Lo slicer li mostra.

{{ui:Scatola e coperchio}} (Funzioni, Altro) crea una scatola da dimensioni digitate con un coperchio che combacia, oppure un coperchio dall'apertura di qualunque pezzo aperto, in stili a tappo, a cappello, a doppia parete e piatto con un gioco scelto. Il coperchio è un pezzo separato accanto alla scatola, orientato come si stampa. Vedere [Scatola e coperchio](topic:box-and-lid).

{{ui:Taglierina da contorno}} (Funzioni, Altro) crea una taglierina da un contorno disegnato, con il bordo in basso: una parete sottile con un bordo vivo su un bordo piano, con ponti che legano le forme interne all'esterno. Vedere [Taglierina da contorno](topic:cutter-from-outline).

{{ui:Distanziale}}, {{ui:Gancio a scatto}} e {{ui:Cerniera}} (Funzioni, Altro) creano ferramenta stampata da dimensioni digitate: distanziali con un foro per vite, un gancio a scatto con una lettura della tensione, e una cerniera che si stampa in posizione oppure con un perno separato. Vedere [Ferramenta stampata](topic:printed-hardware).
