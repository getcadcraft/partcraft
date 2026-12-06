---
title: Superfici a forma libera (NURBS)
summary: Curve e superfici lisce accanto al pezzo — loft, sweep, reti di curve, patch a quattro spigoli, raccordi, rifilature — con continuità G0, G1 e G2 misurate sulle superfici esatte, solidi con unione, sottrazione e intersezione incorporati nel pezzo, viste zebra e di curvatura, facce adattate a una scansione con errore misurato, e file STEP o IGES. Conservato nel file del pezzo.
keywords: nurbs, scansione, ingegneria inversa, adattamento, mesh in superficie, nuvola di punti, stl, rifila, rifilata, foro, taglio, solido, solidi, booleana, unione, sottrazione, intersezione, differenza, cucire, chiuso, incorporare, forma libera, superficie, superfici, b-spline, bspline, curva, spline, loft, sweep, guida, rete, coons, patch, raccordo, corrispondenza, continuità, g0, g1, g2, tangente, curvatura, zebra, punti di controllo, nodi, grado, step, iges, classe a, scafo, fairing, isocurva, curva isoparametrica, curva su superficie, estrai curva, u, v
from: f3af2c34
---

L'area di lavoro **Superfici** crea curve e superfici lisce del tipo usato per gusci di prodotti, carrozzerie e scafi: NURBS, la stessa matematica di altri modellatori di superfici. Tutto viene misurato sulle superfici esatte, mai sui triangoli che si vedono. Le dimensioni sono in millimetri, come nel resto di PartCraft.

Scegliere **Superfici** nella casella **Area di lavoro**. La barra degli strumenti ha {{ui:Curva}}, {{ui:Loft}}, {{ui:Sweep}}, {{ui:Corrispondenza}} e {{ui:Zebra}}; ogni comando è nel pannello a destra. Un comando dice cosa gli serve ancora: cliccare curve o superfici nella vista (vicino a uno spigolo o a un'estremità quando lo chiede) oppure sceglierle nell'elenco; digitare punti, oppure cliccarli sulle facce del pezzo (fuori dal pezzo cadono sul piano di terra), poi premere Invio.

Le curve e le superfici vengono salvate nel file del pezzo accanto al solido. Non cambiano le funzioni del pezzo: il pannello ha il proprio **Annulla** e **Ripristina**, un passo per comando.

## Curve

- **Curva per punti** passa per ogni punto cliccato. **Curva per punti di controllo** segue invece una gabbia di punti.
- **Inserisci nodo**, **Alza grado** e **Abbassa grado** cambiano come una curva è descritta senza spostarla (l'abbassamento si rifiuta quando la curva si sposterebbe più della tolleranza). **Ricostruisci curva** le dà un nuovo numero di punti di controllo e dice di quanto si è spostata.
- **Raccorda curva** fa coincidere un'estremità di una curva con un'altra con G0 (toccante), G1 (stessa direzione) o G2 (stessa curvatura anche). **Curva di raccordo** aggiunge una nuova curva tra due estremità, G1 o G2.

## Superfici

- **Loft** attraverso due o più curve, **Superficie piana** da curve piane chiuse, **Superficie rigata** tra due, **Estrudi curva**, **Ruota curva**.
- **Sweep lungo una guida** trascina un profilo lungo un percorso senza torcerlo; **Sweep lungo due guide** mantiene le estremità del profilo su entrambe le guide. Gli sweep sono adattati: il risultato dice quanto è rimasto vicino allo sweep vero.
- **Superficie da una rete di curve** passa per una griglia di curve (ciascuna che incrocia ciascuna delle altre una volta). **Patch da quattro spigoli** riempie quattro curve che si incontrano nei loro angoli.
- **Raccorda superficie** fa incontrare uno spigolo di superficie con un vicino con G0, G1 o G2; **Superficie di raccordo** aggiunge una superficie tra due spigoli.
- **Superficie di offset**, **Estendi superficie** (la superficie prosegue come stava andando), **Ricostruisci superficie**.

## Una superficie piana da curve chiuse

Disegnare il contorno di un coperchio, e i fori in esso, come curve chiuse, poi scegliere **Superficie piana**, scegliere il contorno e ogni curva interna (cliccarle nella vista o nell'elenco) e premere **Crea**. Si ottiene la faccia piana in un solo passo: una curva dentro un'altra curva è un foro, una curva dentro un foro inizia una faccia propria, e due curve affiancate danno due facce. La riga di stato dà l'area di ciascuna faccia.

- Tutte le curve devono essere chiuse e devono giacere su un unico piano (qualunque piano, non solo i piani degli assi) entro la **Tolleranza** (0,01 mm per iniziare). Se una è aperta o fuori dal piano, non si crea nulla e il messaggio nomina la curva e di quanto è fuori.
- Le curve non devono incrociarsi né toccarsi tra loro o con sé stesse; il messaggio nomina le due curve.
- La faccia viene rifilata dalle curve scelte e si orienta come corre la curva esterna (regola della mano destra: antiorario visto dal davanti). **Inverti normale** la rovescia.
- Accetta **Offset**, **Ispessisci**, **Unisci** e i file STEP e IGES come ogni altra superficie.
- Non segue le sue curve quando le si modificano dopo, e non riempie curve che non sono piane.

## Verificare la qualità

La tabella **Spigoli condivisi** elenca ogni spigolo che due superfici condividono, con il distacco (mm), l'angolo tra di esse (°) e il salto di curvatura (1/mm), e se questo lo rende G0, G1 o G2. Uno spigolo peggiore di quanto richiesto compare in **Problemi** con una correzione **Corrispondenza**.

Le **strisce zebra** e i **colori di curvatura** vengono dalla superficie esatta: strisce che proseguono senza interruzioni attraverso uno spigolo indicano G1; strisce che mantengono anche la loro larghezza indicano G2.

G0–G2 sono misurate, su 33 punti per spigolo. **G3 e la qualità "classe A" non sono misurate** e non sono dichiarate.

### Estrarre un'isocurva

**Isocurva** (nel gruppo Superfici) mantiene la curva di una superficie a un punto digitato, come curva propria. Usarla come guida o sezione per un altro comando, oppure per misurare lungo la superficie. Scegliere la superficie, impostare le opzioni e premere Esegui.

- **Direzione**: **Lungo u** dà una curva che corre nella direzione u, **Lungo v** una che corre nella direzione v, **Entrambe** crea i due insiemi.
- **Dove (da 0 a 1)**: la quota dell'intervallo proprio della superficie nell'altra direzione (0,5 è a metà). Viene usata quando **Quante** è 1; fuori da 0 a 1 viene rifiutata a parole e non si crea nulla.
- **Quante** (da 1 a 64): con più di una, le curve sono distribuite in modo uniforme. **Includi gli spigoli** attivo mette la prima e l'ultima sui due spigoli; disattivato lascia fuori gli spigoli.

Le curve sono esatte (nessun punto viene adattato) e ciascuna è una curva libera nell'elenco: ogni comando di curva la accetta. La curva non segue la superficie quando la superficie cambia dopo. Su una superficie rifilata la curva corre su tutta la superficie sotto il taglio, e il pannello lo dice. È ammessa una faccia di un solido; il solido non cambia. Annulla rimuove tutte le curve di una esecuzione.

Non ancora implementato: una curva legata alla superficie, un clic sulla superficie per indicare dove, isocurve in uno schizzo PartCraft, una curva tagliata sul taglio.

## Rifilare una superficie

Il gruppo **Rifila** taglia una superficie senza cambiarne la forma: la superficie mantiene tutti i suoi punti di controllo, e viene mostrata, contata e scritta solo la parte dentro il contorno. **Rifila in un rettangolo** e **Rifila con un cerchio** lavorano su una quota (da 0 a 1) della superficie in ciascuna direzione, quindi non richiedono selezioni nella vista; **Rifila con una curva** prende una curva chiusa che giace sulla superficie (viene proiettata nella superficie, e rifiutata a parole se è aperta o più lontana della tolleranza). Spuntare **Taglia un foro** per rimuovere l'interno del contorno; lasciarlo disattivato per tenere solo l'interno. Una superficie può avere un contorno mantenuto e un numero qualunque di fori; un contorno che ne incrocia un altro viene rifiutato. **Rimuovi la rifila** mostra di nuovo l'intera superficie. Annulla del pannello riporta indietro una rifila come ogni altro passo.

STEP porta la rifila come limiti della faccia e IGES come superficie rifilata (entità 144); entrambi la rileggono.

## Solidi e booleane

Il gruppo **Solidi** trasforma le superfici in corpi chiusi e li combina. Un solido qui è un insieme di superfici del pannello che insieme chiudono un volume; le sue facce restano superfici NURBS esatte con i loro tagli.

- **Solido cubo**, **Solido cilindro** e **Solido sfera** ne creano uno da dimensioni digitate (in mm): un cubo di sei facce piane, un cilindro con un lato tondo e due estremità piane rifilate sul cerchio, una sfera di una superficie di rivoluzione.
- **Solido da superfici** raggruppa superfici create da sé. Sceglierle, oppure non sceglierne nessuna per usare ogni superficie mostrata che non è ancora in un solido. Vengono cucite insieme entro la tolleranza: se non si chiudono, nulla cambia e il pannello dice quanti spigoli restano aperti e quanto devono coincidere.
- **Unione**, **Sottrai** (il secondo solido viene tolto dal primo) e **Interseca** (solo ciò che hanno in comune entrambi) prendono due solidi: cliccare una faccia di ciascuno nella vista, oppure premere **Scegli** nell'elenco **Solidi**. Spuntare **Mantieni i due solidi** per lasciarli accanto al risultato.

Una booleana mantiene ogni faccia sulla propria superficie esatta e la taglia con nuovi contorni di rifila lungo l'intersezione. La riga del risultato dà i numeri misurati: di quanto i punti del motore di solidi hanno dovuto spostarsi per stare sulle superfici esatte (mai più della tolleranza), quanto sono vicini i punti di intersezione a entrambe le superfici (di solito pochi milionesimi di millimetro), il volume, e se le nuove facce si richiudono quando vengono cucite di nuovo dalle loro superfici esatte. I volumi sono misurati su triangoli entro la tolleranza (0,05 mm se non ne si imposta un'altra), quindi il volume di una sfera o di un cilindro risulta leggermente sotto quello esatto: una tolleranza più piccola si avvicina. Una booleana che non si può fare in modo pulito (i solidi non hanno nulla in comune, un contorno si incrocerebbe da sé) viene rifiutata a parole e non cambia nulla. Una booleana è un passo dell'**Annulla** del pannello.

Nell'elenco **Solidi**, **Scioglì** mantiene le facce come superfici semplici; il cestino rimuove il solido e le sue facce.

## Raccordi e ispessimento

**Raccordo tra facce** arrotonda lo spigolo dove si incontrano due facce di uno stesso solido: scegliere le due facce (nella vista, oppure con **Scegli** nell'elenco), digitare il **raggio** e, per un raggio che cambia lungo lo spigolo, il **raggio all'estremità** (0 mantiene un solo raggio). Una sfera di quel raggio viene fatta rotolare lungo lo spigolo toccando entrambe le facce; il raccordo è l'arco circolare esatto che lascia in ogni punto, unito in una sola superficie, e le due facce vengono rifilate dove la sfera le tocca. Uno spigolo esterno perde materiale, un angolo interno ne guadagna. La riga del risultato dà ciò che è stato misurato: quanto la superficie di raccordo dista dalla sfera rotolante tra i punti da cui è stata costruita (si aggiungono punti finché è entro un quarto della tolleranza), l'angolo massimo tra il raccordo e ciascuna faccia lungo le linee di contatto, e gli stessi numeri di un'Unione. Un raggio che non entra (la sfera uscirebbe da una faccia, o una faccia curva più stretta del raggio) viene rifiutato, nominando la faccia, e non cambia nulla.

**Raccordo di più spigoli** arrotonda molti spigoli in un solo passo: scegliere le due facce del primo spigolo, poi le due facce del successivo, e così via (una faccia può stare in più coppie, per esempio la faccia superiore di un cubo in quattro di esse); tutti gli spigoli ricevono il raggio digitato. Ogni arrotondamento viene calcolato sul solido com'era, poi vengono tagliati uno dopo l'altro, quindi l'ordine non conta. Dove due spigoli arrotondati si incontrano in un angolo i cui altri spigoli restano vivi, i due raccordi si incontrano lungo la loro curva di intersezione (una piega). Dove tre spigoli esterni arrotondati di tre facce piane che si squadrano tra loro si incontrano con un solo raggio, l'angolo diventa una **patch di sfera** tangente a tutti e tre i raccordi (togliere la spunta a **Angoli** per ottenere invece l'angolo a piega); uno spigolo deve essere lungo almeno il doppio del raggio dove entrambe le sue estremità sono tali angoli. La riga del risultato dice quanti spigoli sono stati arrotondati e come sono venuti gli angoli. Anche gli spigoli interni possono essere arrotondati insieme, ma un risultato che non si richiude viene solo segnalato (la riga lo dice), quindi verificarlo.

**Ispessisci in un solido** dà a una superficie uno spessore: sceglierla, digitare lo **spessore**, e spuntare **Lato opposto** per crescerla dall'altra parte. La faccia di offset viene adattata alla superficie e misurata rispetto ad essa (la riga del risultato dà la differenza massima dallo spessore); le pareti seguono ogni spigolo e ogni contorno di rifila. Se la superficie si curva più stretta dello spessore da quel lato, o un'altra parte di essa giace più vicina dello spessore, viene rifiutata, nominando la superficie e il punto, e non cambia nulla.

## Incorporare un solido nel pezzo

**Incorpora** (nella barra degli strumenti Superfici), oppure **Incorpora nel pezzo** nell'elenco **Solidi**, fa del solido un corpo del pezzo, come un STL aperto diventa uno: scegliere il solido, se è **aggiunto** al pezzo, **tagliato** da esso o **intersecato** con esso, e la tolleranza (quanto i triangoli possono distare dalle superfici esatte). È un passo dell'Annulla del pezzo e compare nell'elenco delle funzioni come un'importazione con il nome del solido. Il pezzo mantiene i triangoli, quindi si apre e si ricostruisce senza le superfici; il solido esatto resta in Superfici, quindi si può incorporare di nuovo dopo una modifica.

## File

Esportare **STEP** (AP242) o **IGES** con le curve e le superfici esattamente come sono (curve e superfici B-spline, niente trasformato in triangoli). Ogni superficie è una faccia propria, con la sua rifila; un solido viene scritto come un guscio chiuso, con ogni spigolo condiviso dalle sue due facce come si aspettano gli altri programmi CAD (la riga di stato dice quanti solidi sono usciti così). In IGES lo stesso solido è un solido B-rep manifold (entità 186 sul guscio chiuso 514, facce 510, anelli 508, una lista di spigoli 504 e una lista di vertici 502); un solido le cui facce non si accoppiano spigolo per spigolo viene scritto come facce separate, e la riga lo dice. **Importa…** rilegge un tale solido come solido, da STEP e da IGES.

## Linee di scafo

**Fair** (nella barra degli strumenti Superfici) misura ogni curva sulla sua forma esatta — i flessi (dove passa da una curvatura all'altra), la curvatura massima, i salti di curvatura nei suoi nodi e la sua ruvidezza — e ricostruisce quelle con un flesso o un salto con il minor numero di punti di controllo che restano entro la tolleranza che si dà e non aggiungono flessi. Disegnare le stazioni, le linee d'acqua e i buttocks come curve, rifinirle con Fair, poi **Loft** lo scafo attraverso le stazioni e verificarlo con **Zebra**. Le curve non rifinite compaiono anche in **Problemi** con una correzione **Rifinisci questa curva**. Una linea che deve cambiare direzione (una sezione a S) mantiene quell'unico flesso. Il dislocamento, i centri e i bracci di raddrizzamento dello scafo vengono dal pezzo solido: vedere lo strumento di idrostatica.

## Superfici da una scansione (ingegneria inversa)

Aprire il pezzo che contiene la mesh scansionata (uno STL aperto o un corpo incorporato), scegliere **Superfici** nella casella **Area di lavoro**, e nel gruppo **Scansione** scegliere **Adatta superfici alla scansione**; la mesh costruita del pezzo è la scansione. Lo strumento cerca **piani**, **cilindri**, **sfere** e **coni** (le superfici esatte di cui è fatto un pezzo lavorato; ogni riga mostra il raggio o il semiangolo trovato), trova **raccordi** (spigoli e angoli arrotondati: un piccolo cilindro o una sfera che corre tangente in due o più altre facce, mostrato con il suo raggio e le facce che unisce), **raccordi di bordo** (un toro: lo spigolo arrotondato dove una faccia piana incontra un cilindro o un cono, mostrato con il suo raggio e il raggio del suo anello) e **raccordi variabili** (uno spigolo arrotondato il cui raggio cambia lungo di esso, mostrato con il raggio a ciascuna estremità), adatta **una patch a forma libera** a un pezzo liscio e leggermente curvo, e taglia ogni faccia sul contorno della parte di scansione da cui proviene, così fori e angoli restano. Opzioni: la **tolleranza** (quanto, in mm, un punto della scansione può stare da un piano o da un cilindro e restare suo, e l'obiettivo per una patch a forma libera), il **pezzo più piccolo** (una quota dell'area della superficie) e le **facce più numerose**. La stessa scansione e le stesse opzioni danno sempre le stesse facce.

Il risultato è una tabella, una riga per faccia: il suo tipo, da quanti triangoli deriva, e l'errore **misurato dalla scansione alla faccia** (rms, il massimo, e la quota di punti entro la tolleranza). I punti misurati sono i vertici della scansione e il centro di ciascun triangolo. L'errore non viene misurato nell'altro verso (faccia verso scansione), quindi una faccia che si estende oltre la scansione non apparirebbe. La nota sotto la tabella dice anche quanta area era troppo piccola per essere adattata. Nella vista, i punti della scansione sono colorati dalla loro **mappa di deviazione**: blu sulla faccia, verde a metà della tolleranza, rosso alla tolleranza o oltre (togliere la spunta a **Mostra la mappa di deviazione** per nasconderla). I pezzi che si ripiegano su sé stessi (un tubo chiuso adattato con patch a forma libera, per esempio) vengono elencati come non adattati, senza mai essere forzati in una sola superficie.

**Cuci le superfici in un solido** cuce ogni superficie mostrata che non è in un solido in un solo solido chiuso. Le facce di scansione si incontrano solo entro l'errore proprio della scansione, quindi prova la più piccola distanza di giunzione che chiude (mai più della **distanza di cucitura** impostata) e si rifiuta a parole quando le facce non si chiudono. Non copre mai un vuoto. Una scatola con spigoli arrotondati si cuce quando i suoi raccordi sono stati trovati come facce proprie; la distanza di giunzione che si è chiusa è nel risultato. Il solido poi funziona con Unione, Sottrai, Interseca e **Incorpora nel pezzo**.

Cosa non fa: un **raccordo di bordo** (un toro) viene cercato solo intorno all'asse di un cilindro o di un cono già trovato, e un **raccordo variabile** solo lungo uno spigolo abbastanza rettilineo (le sue sezioni sono tagliate squadrate rispetto a una direzione); altrove vengono fuori come patch a forma libera quando sono abbastanza lisce, e altrimenti lasciati fuori; sfere, coni e raccordi vengono trovati per campionamento casuale, quindi uno molto piccolo (pochi triangoli) può sfuggire; la mappa di deviazione mostra la distanza dalla scansione alle facce, non nell'altro verso; scansioni molto grandi (oltre 300.000 triangoli) vengono rifiutate qui. Le facce di un cilindro a giro completo vengono tagliate attorno ai fori, con la cucitura messa dove non c'è un foro. Verificare ogni faccia contro la scansione prima di farci affidamento.

## Non ancora implementato

Arrotondare spigoli che si incontrano in un angolo di facce curve o con raggi diversi (una fusione di vertice), un raccordo tra facce che non si incontrano, un raccordo interno che finisce su una faccia inclinata o curva, booleane e raccordi calcolati sulle superfici senza triangoli (qui il motore di solidi lavora su triangoli entro la tolleranza, e ogni punto viene poi rimesso sulle superfici esatte), un corpo incorporato che segue le superfici quando cambiano, rifilare una superficie con un'altra superficie fuori da una booleana, riempire fori con più di quattro lati, proiettare curve su superfici.
