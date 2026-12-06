---
title: Spline, rifila, offset e altri strumenti di schizzo
summary: Disegnare spline a punti di passaggio e a punti di controllo, rifilare ed estendere curve, creare l'offset di una catena, specchiare rispetto a una linea di mezzeria, aggiungere poligoni e asole, creare serie di geometria di schizzo e proiettare spigoli del modello.
keywords: spline, punto di passaggio, punto di controllo, b-spline, nurbs, curva, rifila, estendi, offset, specchio, simmetrico, poligono, esagono, asola, serie, serie lineare, serie circolare, proietta, proietta spigolo, includi, converti entità
from: 6dcdcdb5
---

Questi strumenti lavorano in uno schizzo aperto. Per ellissi, coniche e spline pesate vedere [Ellissi, coniche, archi tangenti e spline](topic:sketch-curves). Per rettangoli dal centro, inclinati o arrotondati, altri cerchi, poligoni e asole, smussi di schizzo e linee di costruzione infinite vedere [Altri rettangoli, cerchi, poligoni, asole, smussi e linee di costruzione](topic:sketch-shapes). Per spostare, ruotare, scalare o dividere ciò che è disegnato, trovare estremità aperte o aggiungere relazioni a un DXF vedere [Spostare, ruotare, scalare, dividere e verificare uno schizzo](topic:sketch-edit). {{ui:Spline}} e {{ui:Rifila}} sono nella barra degli strumenti. Gli altri sono sotto {{ui:Altro}}, alla fine degli strumenti di schizzo. Ogni strumento è un passo di annullamento, e {{key:Esc}} lo ferma. Per gli strumenti di disegno di base vedere [Disegnare il primo schizzo](topic:sketch-basics).

## Spline

Una spline è una curva liscia. Ce ne sono due tipi.

| Strumento | Tasto | Come si disegna |
|---|---|---|
| {{ui:Spline}} | {{key:B}} | Cliccare i punti per cui passa la curva. Terminare con {{key:Enter}}, {{key:Esc}}, un clic destro o un doppio clic. Cliccare di nuovo il primo punto per chiudere la spline |
| {{ui:Spline a punti di controllo}} (sotto {{ui:Altro}}) | | Cliccare i punti di controllo. La curva è tirata verso di essi ma tocca solo il primo e l'ultimo. Il poligono di controllo tratteggiato compare mentre si disegna e poi |

- **I punti sono punti di schizzo.** Trascinarli, oppure dar loro relazioni e quote come a ogni altro punto. Il primo punto di una spline può agganciarsi all'estremità di una linea, unendole con una relazione coincidente.
- **Tangente a un'estremità.** Selezionare una linea, un arco o una spline che incontra un'estremità di una spline, poi la spline, e scegliere {{ui:T Tangente}}. La direzione dell'estremità della spline segue allora la linea. Una tangente lontana dalle estremità della spline viene rifiutata: "Una tangente a una spline richiede che la linea, l'arco o la spline incontrino una delle sue estremità."
- **Estremità.** Senza una relazione di tangenza, le estremità di una spline a punti di passaggio sono naturali (nessuna curvatura proprio all'estremità). La curva è cubica e passa per ogni punto, con la sua spaziatura data dalle distanze tra i punti.
- **Le spline chiuse** formano da sole un profilo. Le spline aperte si uniscono a linee e archi in un anello chiuso come ogni altra curva.
- Eliminare un punto dentro una spline rimuove quel punto e mantiene la spline, finché ne ha almeno due (tre se chiusa).

Estrusione e rotazione costruiscono la spline con il kernel a mesh da brevi tratti rettilinei (le curve vere richiedono un kernel esatto: non ancora implementato in questa versione). L'esportazione DXF scrive una spline come polilinea che resta entro 0,01 mm dalla curva, perché il DXF R12 non ha un'entità spline.

## Rifila ed estendi

| Strumento | Tasto | Come |
|---|---|---|
| {{ui:Rifila}} | {{key:T}} | Puntare una curva: il pezzo che verrebbe tolto appare in rosso, fino ai incroci più vicini. Cliccare per toglierlo. Una curva che non incrocia nulla viene tolta intera. Per togliere più pezzi insieme, tenere premuto il pulsante e trascinare attraverso di essi: ogni pezzo attraversato dal tratto appare in rosso, e tutti spariscono quando si rilascia, come un solo passo di annullamento |
| {{ui:Estendi}} (sotto {{ui:Altro}}) | {{key:E}} | Cliccare una linea o un arco vicino all'estremità da estendere. Cresce fino alla curva successiva che incontra. "Non c'è nulla che quell'estremità possa raggiungere." quando nulla è in mezzo |

Rifila funziona su linee, archi, cerchi, ellissi, spline e coniche. Estendi funziona su linee e archi.

- Un **cerchio** rifilato diventa un arco. La sua quota di raggio o di diametro passa all'arco.
- Un'**ellisse** rifilata resta un'ellisse: un arco ellittico tra nuove estremità. Una **conica** rifilata diventa una spline a punti di controllo che la segue esattamente.
- Rifilare il centro di una linea lascia due linee che restano sulla stessa retta. Rifilare il centro di un arco lascia due archi con lo stesso centro e una relazione uguale.
- Una **spline** rifilata diventa una spline a punti di controllo che segue esattamente la vecchia curva. Una relazione di tangenza a un'estremità che viene mantenuta resta.
- La nuova estremità viene messa sulla curva che l'ha tagliata, oppure resa coincidente con la sua estremità.

**Le relazioni che non vanno più bene vengono rimosse**, e la barra di stato dice quante. Per esempio, una quota di lunghezza su una linea rifilata viene rimossa, ma le relazioni orizzontali o parallele restano.

## Offset

1. Scegliere {{ui:Offset}} sotto {{ui:Altro}} oppure premere {{key:O}}.
2. Cliccare una linea, un arco, un cerchio o una spline. L'intera catena si evidenzia: tutte le curve unite da un'estremità all'altra, fino a un punto dove se ne incontrano tre o più. Per fare l'offset solo di una parte di una catena, selezionare prima quelle curve, poi scegliere Offset e cliccarne una.
3. Spostare il puntatore dal lato dove va la copia. Compare un'anteprima tratteggiata. Premere {{key:B}} per entrambi i lati.
4. Cliccare, digitare la distanza e premere {{key:Enter}}.

Linee e archi vengono offsettati esattamente. Gli angoli vengono prolungati o rifilati finché si incontrano. La copia ha una quota **Offset**, e gli altri pezzi la seguono: fare doppio clic sulla quota per cambiare l'intera copia. Una distanza troppo grande per la catena viene rifiutata, per esempio "Quella distanza è troppo grande per questa catena: un lato si rovescerebbe."

Una **spline**, un'**ellisse** o una **conica** viene offsettata con una nuova spline a punti di passaggio entro 0,001 mm dall'offset vero. Questa copia sta da sola: non segue le modifiche successive, e non ha una quota di Offset. Una spline in una catena richiede giunzioni lisce (tangenti) alle sue estremità.

## Specchio

1. Con Seleziona, scegliere ciò che si vuole specchiare.
2. Scegliere {{ui:Specchio}} sotto {{ui:Altro}} oppure premere {{key:M}}.
3. Cliccare la linea oppure la linea di mezzeria rispetto a cui specchiare.

Ogni punto specchiato riceve una relazione **Simmetrico** con il suo originale, quindi la copia segue quando l'originale cambia. I punti che giacciono sulla linea di specchio sono condivisi, i cerchi specchiati ricevono una relazione Uguale e le ellissi specchiate mantengono lo stesso raggio minore. Se non era selezionato nulla, cliccare gli elementi da specchiare, premere {{key:Enter}}, poi cliccare la linea di specchio.

## Poligoni e asole

| Strumento | Come |
|---|---|
| {{ui:Poligono}} | Cliccare il centro, poi un angolo, poi digitare il numero di lati (da 3 a 64). I lati sono uguali e gli angoli stanno su un cerchio di costruzione. Quotare il cerchio per dimensionare il poligono |
| {{ui:Asola}} | Cliccare il centro di una estremità, poi il centro dell'altra estremità, poi cliccare per impostare la larghezza. Due linee, tangenti a due semicerchi uguali |

## Serie di schizzo collegate

Selezionare prima la geometria, poi scegliere una di queste voci sotto {{ui:Altro}}:

| Strumento | Come |
|---|---|
| {{ui:Serie lineare}} | Cliccare un punto di partenza, poi dove va la prima copia, poi digitare il numero di copie (compreso l'originale) |
| {{ui:Serie circolare}} | Cliccare il centro, poi digitare il numero di copie, distribuite in modo uniforme su un giro completo. Un centro cliccato su un punto segue quel punto |
| {{ui:Serie lungo una curva}} | Cliccare il percorso (una linea, un arco, un cerchio, un'ellisse, una spline o una conica), poi digitare il numero di copie |

**Le copie restano collegate.** Cambiare l'originale, la sua dimensione o le sue quote, e ogni copia segue. Una copia non ha libertà propria: trascinare una copia, oppure mettere su di essa una relazione o una quota, e l'originale si sposta per adattarsi.

Selezionare l'originale o una qualunque copia per vedere **Serie collegata** nel pannello destro:

- il numero di copie;
- il passo in X e Y (lineare) oppure l'angolo totale (circolare);
- lungo una curva: la spaziatura lungo la curva (0 distribuisce le copie da dove sta l'originale fino all'estremità lontana, oppure in modo uniforme attorno a un percorso chiuso), **Ruota le copie con la curva**, e **Percorri la curva nell'altro verso**. La spaziatura si misura lungo la curva;
- **Scollega le copie**, che le lascia come geometria ordinaria.

Le copie lungo una curva vengono collocate a partire dal punto del percorso più vicino all'originale. Mettere l'originale sul percorso per avere le copie su di esso. Una serie di copie di serie viene rifiutata. Eliminare un originale libera le sue copie. Eliminare il percorso o il centro termina il collegamento. Una copia e incolla non porta con sé il collegamento.

## Proiettare spigoli del pezzo

1. Scegliere {{ui:Proietta spigolo}} sotto {{ui:Altro}}.
2. Cliccare uno spigolo rettilineo o circolare del pezzo dietro lo schizzo.

Lo spigolo viene copiato sul piano dello schizzo e fissato (relazione Fissa). **Segue il pezzo**: quando una funzione precedente cambia, la copia si sposta con il suo spigolo alla ricostruzione successiva. PartCraft ritrova lo spigolo tramite le due facce che si incontrano in esso. Se quello spigolo non esiste più, o è diventato un altro tipo di curva, la copia resta dov'era e lo schizzo mostra un avviso.

Un cerchio o un arco il cui piano è inclinato rispetto allo schizzo si proietta come una vera **ellisse** o un vero arco ellittico. Un cerchio visto esattamente di taglio viene rifiutato, così come gli spigoli a forma libera e gli spigoli che puntano dritti fuori dallo schizzo. Premere {{key:Q}} per rendere la copia geometria di costruzione. Per smettere che una copia segua, eliminarla e disegnare la forma da sé. La proiezione funziona con il kernel a mesh ovunque le facce del pezzo abbiano un nome.
