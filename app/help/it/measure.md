---
title: Misurare distanze, angoli e massa
summary: Cliccare due elementi nella vista per la distanza minima, l'angolo e ΔX ΔY ΔZ; leggere la lunghezza di uno spigolo, il diametro di un foro, l'area di una faccia o le coordinate di un punto; ottenere volume, massa, centro di massa e inerzia di un pezzo o di un assieme.
keywords: misura, distanza, distanza minima, angolo, lunghezza, raggio, diametro, area, coordinate, delta, ispezione, proprietà di massa, massa, peso, centro di massa, baricentro, inerzia, momento d'inerzia, densità, materiale
from: c4dd9c7c
---

**Misura** funziona sul modello in ogni area di lavoro (Progettazione, Forma, Simulazione, Generativa, Produzione) e in un assieme. Si trova nel menu {{ui:Viste}} del gruppo **Vista**, oppure premere {{key:M}}. Una scheda si apre in alto a sinistra della vista.

## Misurare una cosa

Cliccare un vertice, uno spigolo o una faccia. La scheda mostra:

- **Un punto** (un vertice, il punto medio di uno spigolo o il centro di un cerchio): le sue coordinate X, Y, Z.
- **Uno spigolo**: rettilineo, circolare o curvo, e la sua lunghezza; per un cerchio anche il raggio, il diametro e il centro.
- **Una faccia**: piana, cilindrica, conica e così via, e la sua area; la normale di una faccia piana; il raggio e il diametro di un cilindro (la misura di un foro). Le aree sono quelle delle facce della mesh che costruisce il kernel a mesh.
- **Il corpo intero**: tenere premuto {{key:Shift}} e cliccare il pezzo. Si ottengono volume, area, massa e inerzia (vedere sotto).

Il puntatore si aggancia a vertici, punti medi di spigoli e centri di cerchi entro 10 pixel; un piccolo punto blu mostra l'aggancio prima del clic. Per scegliere il centro di un foro, puntare al centro del foro; per scegliere il suo bordo (il cerchio), puntare sul bordo.

## Misurare tra due cose

Cliccare un secondo elemento. La scheda aggiunge:

- **Distanza minima** e i due punti più vicini, disegnati nella vista con una linea tra di essi.
- **ΔX, ΔY, ΔZ** dal primo punto più vicino al secondo.
- **Angolo** tra due facce piane (tra le loro normali, 0–180°), tra due spigoli rettilinei o assi (0–90°), oppure tra uno spigolo e una faccia.
- **Distanza tra i piani** per due facce piane parallele, **Centro a centro** per due cerchi o fori, **Asse ad asse** per due fori o cilindri paralleli.

Un terzo clic inizia una nuova coppia. {{key:Esc}} cancella le selezioni; un altro {{key:Esc}} (oppure {{ui:Chiudi}}) chiude Misura. {{ui:Copia}} mette i risultati negli appunti come testo separato da tabulazioni, pronto da incollare in un foglio di calcolo.

### Quanto è precisa

PartCraft costruisce il pezzo con il kernel a mesh, quindi le distanze si calcolano sulle facce triangolari della mesh e la scheda dice **approssimato: sulle facce**: giusto per le facce piane e tra vertici, leggermente impreciso per le facce curve. Un'impostazione **Curve** più fine le avvicina. Una misura esatta sulle superfici vere richiede un kernel esatto: non ancora implementato in questa versione.

## Proprietà di massa

Scegliere {{ui:Proprietà di massa}} nella scheda o nel menu {{ui:Viste}}. Su un pezzo, scegliere un **Materiale** nella scheda (acciaio, alluminio, materie plastiche e altri con le loro densità abituali). In un assieme ogni pezzo usa il materiale impostato nelle sue proprietà (selezionare il pezzo, poi **Materiale**), e il risultato vale per tutti i pezzi insieme.

La scheda mostra massa, volume, area, centro di massa, il tensore d'inerzia (Ixx, Iyy, Izz e i prodotti Ixy, Iyz, Ixz, in kg·mm², rispetto al centro di massa lungo gli assi globali) e i momenti principali. Senza un materiale mostra gli stessi valori per unità di densità (mm⁵) e nessuna massa.

I numeri sono esatti per il solido tassellato che costruisce il kernel a mesh (le facce curve come facce triangolari), quindi un pezzo tondo esce un po' basso, e la scheda lo dice. Le densità dei materiali sono valori tipici da manuale; una lega o una qualità reale può differire di qualche percento.

## Note

Per lasciare un'annotazione su una faccia, uno spigolo o un angolo invece di leggere un numero, vedere Note sul pezzo.

## Limiti

- Gli aggancini possono trovare un punto nascosto dietro altra geometria; verificare che la scheda mostri ciò che si intendeva.
- Misura si chiude quando si apre uno schizzo o il foglio di disegno, o si cambia area di lavoro.
