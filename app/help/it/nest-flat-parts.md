---
title: Disporre pezzi piani sulle lastre
summary: Disporre pezzi piani su lastre o su un rotolo con il minimo scarto che PartCraft riesce a trovare, mai più vicini della spaziatura indicata, e salvare la disposizione come DXF per laser, plasma, getto d'acqua o fresatrice.
keywords: annidamento, nesting, lastra, rotolo, laser, plasma, getto d'acqua, fresatrice, taglio, resa, uso del materiale, scarto, spreco, spaziatura, kerf, grana, direzione di laminazione, dxf, sviluppo piano, contorni
from: d63b67d8
---

L'**annidamento** dispone molti pezzi piani su una lastra in modo che resti il meno possibile di materiale. PartCraft posiziona i pezzi uno alla volta, ciascuno dove mantiene più corta la lunghezza usata della lastra, prova diversi ordini e rotazioni in pochi secondi, e tiene il migliore. I pezzi possono stare nei fori l'uno dell'altro e nel vuoto di una L o di una U.

## Aprirlo

- {{ui:Esporta}} › {{ui:Disponi i pezzi piani sulle lastre…}} lo apre con lo sviluppo piano del pezzo, oppure — in un assieme — con lo sviluppo piano di ogni pezzo di lamiera, tante volte quante sono le copie.
- Su un pezzo di lamiera, {{ui:Stendi piana}} e poi {{ui:Disponi su lastre…}} sotto lo sviluppo piano.
- {{ui:Aggiungi contorni da un DXF…}} aggiunge ogni contorno chiuso in un file DXF come un pezzo: un disegno di CadCraft salvato come DXF, oppure un file del proprio software della macchina da taglio. Un contorno dentro un altro è un foro in esso. Linee e archi che si uniscono da estremità a estremità contano come un solo contorno. I file in pollici, centimetri o metri vengono convertiti in millimetri.

:::note
I pezzi di lamiera vengono distesi come descritto in [Lamiera](topic:sheet-metal). Anche i contorni di un file DXF funzionano.
:::

## Impostarlo

Per ogni pezzo indicare **quanti** ne servono e la sua **grana**: {{ui:Qualsiasi direzione}}, {{ui:Lungo la lamiera (come disegnato)}} per lamiera spazzolata o laminata che deve correre in un solo verso, oppure {{ui:Attraverso la lamiera}}.

Sotto **Lastre**:

- **Scorta**: {{ui:Lastre}} di una data lunghezza e larghezza (e quante se ne hanno; 0 = quante servono), oppure {{ui:Un rotolo}} di una data larghezza, lungo quanto serve.
- Il **margine dal bordo** resta libero su ogni bordo della lastra (per le morse, o per un bordo irregolare).
- Lo **spazio tra i pezzi** è la distanza minima tra due linee di taglio: almeno il kerf della propria fresa, più ciò che il materiale richiede.
- **Rotazioni**: gli angoli di cui un pezzo può essere ruotato, ogni 90° in predefinito. Meno rotazioni vanno più veloci; di più possono usare meglio la lastra.
- **I pezzi possono essere capovolti** permette di disporre un pezzo a testa in giù. Lasciarlo disattivato per la lamiera: uno sviluppo piano capovolto si piega nell'altro verso.

Premere {{ui:Disponi}}. L'anteprima mostra ogni lastra; i dati dicono quante lastre (o quanto del rotolo) sono state usate e quanto del materiale occupano i pezzi. Ciò che non è entrato viene indicato per nome.

## Salvarlo

{{ui:Salva DXF}} scrive la disposizione come DXF (R12, millimetri), una lastra sotto l'altra: i contorni delle lastre sul layer SHEET, i pezzi su PARTS (gli archi restano archi), il nome di ciascun pezzo su LABELS.

:::tip
Mescolare più pezzi di solito si annida meglio che molte copie di uno solo: i pezzi piccoli riempiono gli spazi tra quelli grandi.
:::

## Tagliare le lastre (G-code)

**Esporta › Lastre annidate in G-code** legge un DXF annidato (questo, oppure le lastre del complemento Mobili in CadCraft) e crea un programma per lastra attraverso il post scelto: prima fori e ritagli, poi i contorni, ciascuno tagliato con un raggio di fresa all'esterno del pezzo, attraverso la lastra e 1 mm in più, con linguette se le si chiede. L'elenco dei post è quello integrato più quello del proprio studio di Produzione. Verificare ogni programma in un simulatore prima di eseguirlo: foratura e tasche non vengono eseguite.

## Cosa verificare

PartCraft controlla di nuovo ogni disposizione sulle forme vere (non sulla griglia in cui ha cercato): nessuna coppia di pezzi più vicina della spaziatura, nulla nei margini. Non pianifica il taglio: attacchi, ordine di taglio, taglio dei bordi in comune una sola volta e conservazione della lastra residua sono compito del software della macchina da taglio. Controllare lì il DXF prima di tagliare.
