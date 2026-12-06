---
title: Illustrazioni tecniche: disegni al tratto, immagini e fogli
summary: Esportare qualsiasi vista come disegno vettoriale al tratto (SVG o PDF) con tre spessori di linea, spigoli nascosti tratteggiati o omessi, facce di taglio tratteggiate e riempimenti facoltativi, oppure come PNG; mettere più viste su un unico foglio.
keywords: illustrate, disegno al tratto, illustrazione tecnica, svg, pdf, png, spigoli nascosti, silhouette, tratteggio, foglio, esportazione
from: d4d3d9ea
---

{{ui:Esporta}} nel gruppo {{ui:Uscita}} apre la finestra di esportazione:

- {{ui:Cosa}}: la scena com'è ora, una vista, oppure ogni vista.
- {{ui:Come}}: **PDF** oppure **SVG** (disegno vettoriale al tratto; entrambi sono scritti dallo stesso disegno), **PNG del disegno al tratto**, oppure un **PNG della vista 3D** (fino a 4096 pixel di larghezza), e il [file 3D interattivo](topic:illustrate-interactive).
- {{ui:Pagine}}: una vista per pagina, oppure ogni vista su un unico foglio con il suo nome sotto. {{ui:Carta}}: A4, A3, Letter o Tabloid.
- {{ui:Linee nascoste}}: tratteggiate oppure omesse. {{ui:Riempimenti}}: come appare la vista, nessuno, colori piatti o ombreggiati. {{ui:Disegna anche gli spigoli morbidi}} aggiunge linee di dettaglio.

Il disegno al tratto ha tre spessori: contorni (silhouette, spigoli aperti e contorni di taglio), spigoli vivi e linee di dettaglio. Le facce di taglio di una sezione o di un ritaglio sono tratteggiate. Le esplosioni hanno tracce a linea a catena da dove si trova ciascun pezzo; anche i palloncini, le annotazioni, l'elenco dei pezzi e la lente d'ingrandimento vengono disegnati.

Il disegno al tratto viene calcolato dalle forme dei pezzi con il metodo a mesh (lo stesso che usa il foglio di disegno di PartCraft senza il kernel esatto), quindi le facce curve sono disegnate dalle loro facce, così come il modello le contiene.

## Non ancora implementato

- Le immagini PNG esportate qui hanno l'aspetto proprio del manuale. Per un'immagine renderizzata, crearla in [l'area di lavoro Render](topic:render), poi metterla su una vista con {{ui:Immagine renderizzata}}.
