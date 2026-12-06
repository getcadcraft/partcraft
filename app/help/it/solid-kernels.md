---
title: Il kernel a mesh
summary: Questa versione di PartCraft costruisce ogni pezzo con un kernel a mesh che gira nel browser. Cosa significa per le facce tonde, i volumi e i file, come capire che funziona, e quali funzioni aspettano un kernel esatto.
keywords: kernel, mesh, varietà, esatto, b-rep, a facce, curve, opencascade, occt, raccordo richiede esatto, non costruito, offline, webassembly
from: 944f1742
---

Un kernel geometrico è il motore che trasforma la cronologia in un solido. Questa versione di PartCraft ne ha uno: il **kernel a mesh** (manifold-3d). Gira sul computer come un piccolo programma WebAssembly ed è pronto un istante dopo l'apertura dell'app. Nulla del pezzo viene inviato da nessuna parte.

| | Kernel a mesh |
|---|---|
| Forme tonde | Facce piane sfaccettate. **Curve** nel pannello del pezzo ne imposta la finezza |
| Volumi e aree | Del solido a facce, un po' bassi sui pezzi tondi |
| Schizzi, estrudi, taglia, rivoluzione, fori, serie, specchio, piani di riferimento | Sì |
| Raccordo e Smusso | Su spigoli rettilinei tra facce piane; i raccordi che si incontrano vengono smussati a spigolo vivo |
| Svuota e Sformo | Svuota apre facce piane (spessore di parete esatto); Sformo inclina le facce piane |
| Esportazioni | STL, 3MF, STEP (esatto: le facce tonde scritte sulle loro superfici vere; oppure a facce), PDF del disegno e DXF |
| Viste del disegno | Disegnate dalle facce sfaccettate, comprese le viste in sezione |
| Facce e spigoli | Con nome e riconosciuti per tipo (piano, cilindro, cono, sfera, toro; retto, cerchio), presi dagli schizzi: le aree di lavoro Simulazione, Generativa e Produzione, Misura, la scelta e la tabella dei fori li usano |

Il riquadro vicino all'estremità destra della barra di stato dice **Kernel a mesh** mentre costruisce il pezzo.

## Cosa aspetta un kernel esatto

Un kernel esatto (B-rep) mantiene cerchi, cilindri e coni veri, e raccordi lisci su qualunque spigolo, sweep, loft, superfici, nervature, più corpi e l'importazione STEP con facce curve mantenute esatte sono costruiti su di esso. (L'esportazione STEP esatta non aspetta: il kernel a mesh conosce la superficie vera di ogni faccia dallo schizzo, e l'esportazione la scrive.) Le precedenti versioni di laboratorio di PartCraft usavano OpenCascade per questo. La sua licenza (LGPL) non si adatta a questa versione, in cui ogni app è Apache-2.0 e usa solo librerie con licenza permissiva, quindi non è inclusa. Nulla qui ha una data.

Fino ad allora quelle funzioni dicono **Non ancora implementato** quando le si sceglie: la barra di stato dà il motivo, e i suggerimenti dei loro pulsanti terminano con "non ancora implementato (richiede un kernel esatto)". [Cosa non è ancora implementato](topic:not-built-yet) le elenca una per una con cosa fare invece.

Un pezzo fatto con esse in una versione di laboratorio precedente si apre comunque. Quelle funzioni restano nella cronologia segnate come non costruite (passare il mouse su una per il motivo), il resto del pezzo viene costruito, e il salvataggio le mantiene invariate.

## Facce tonde e Curve

Il kernel a mesh disegna un cerchio come un poligono. **Curve** nel pannello del pezzo imposta quanti lati ha un cerchio completo; più lati lo rendono più liscio e lo misurano più vicino al valore vero, ma richiedono più tempo per la costruzione. I volumi, le aree e le distanze da {{ui:Misura}} sono quelli del solido sfaccettato: per un foro o un risalto sono un po' più piccoli di quelli della forma tonda.

## Online e offline

Il kernel a mesh fa parte dello scaricamento proprio dell'app. Per lavorare senza connessione, salvare PartCraft per l'uso offline mentre si è online: scegliere {{ui:Salva per l'uso offline}} nella barra dell'app e attendere finché non dice **Pronto offline**. Dettagli: [Lavorare offline](common:offline).
