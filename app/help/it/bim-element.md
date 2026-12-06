---
title: Progettare un elemento BimCraft e salvarlo di nuovo
summary: Un pezzo inviato da BimCraft si apre con l'edificio intorno, grigio e in sola lettura. Modificarlo, poi salvarlo di nuovo così BimCraft può accettare la nuova forma.
keywords: bimcraft, solido, estrusione, csg, bim, elemento, invia, salva di nuovo, collegamento, edificio, contesto, vicini, supporto, staffa, ifc, accetta, vicini
from: 9f6aae6a
---

## Cosa si farà

Lavorare su un pezzo che proviene da un modello BimCraft, al suo posto nell'edificio, e rimandare a casa la nuova forma.

## Passi

1. In BimCraft selezionare un elemento e scegliere {{ui:Collegamenti pezzo}} › {{ui:Invia a PartCraft}}. PartCraft lo apre come nuovo pezzo. La barra di stato indica che è un elemento BIM.
2. Gli elementi intorno ad esso (entro 3 m) sono disegnati in grigio. Servono per progettare in relazione ad essi. Non si possono selezionare né modificare, e non sono salvati nel file del pezzo.
3. Modificare il pezzo come qualsiasi altro: tagliare, aggiungere, forare, specchiare. La sua origine e i suoi assi sono quelli dell'elemento stesso, quindi il pezzo torna dove si trovava.
4. Scegliere {{ui:File}} › {{ui:Esporta}} › {{ui:Salva in BimCraft}}. La barra di stato indica quale revisione è stata inviata.
5. In BimCraft l'elemento risulta modificato finché la persona lo accetta.

## Cosa si dovrebbe vedere

- Il pezzo conserva il suo collegamento nel file. Riaprendolo più tardi, la barra di stato indica ancora che è un elemento BIM. L'edificio grigio ricompare finché il browser conserva il pacchetto con cui è stato inviato.
- Salvando di nuovo si invia la revisione 2, 3 e così via. BimCraft conserva la più recente.

## Da sapere

- La forma torna sempre come mesh in millimetri, negli assi propri dell'elemento. Quando l'elemento era un prisma dritto e si sono aggiunte solo estrusioni e fori, anche la cronologia del pezzo va perduta, come solidi: BimCraft può allora mantenere l'elemento come estrusione con ogni funzione aggiunta o tagliata. La barra di stato indica quale è stata usata.
- Raccordi, smussi, serie, specchi, rivoluzioni e il resto restano in PartCraft, e la forma va come sola mesh.
- {{ui:Salva in BimCraft}} non fa nulla per un pezzo che non proviene da BimCraft.
- Un pezzo senza ancora un solido non ha nulla da inviare.
- Entrambe le app devono essere aperte nello stesso browser: non si carica nulla, le due pagine si passano l'elemento tra loro.
