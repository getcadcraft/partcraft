---
title: Verificare lo sformo per stampaggio e colata
summary: Colorare il pezzo in base all'angolo di sformo rispetto alla direzione di estrazione di uno stampo, vedere quali facce si sfilano, quali richiedono più sformo e quali si sfilano dall'altra metà, con la quota di area di ciascuna.
keywords: analisi dello sformo, sformo, conicità, stampo, pressofusione, stampaggio a iniezione, direzione di estrazione, linea di divisione, sottosquadro, sformatura, verifica sformo, stampaggio a iniezione
from: 32c57f0f
---

I pezzi realizzati in uno stampo, in una matrice o in una colata in sabbia richiedono **sformo**: pareti leggermente inclinate in modo che il pezzo scivoli fuori. **Analisi dello sformo** colora ogni faccia in base a quanto si inclina rispetto alla direzione in cui lo stampo si apre (l'**estrazione**).

## Attivarla

1. Aprire la scheda {{ui:Valuta}} e cliccare {{ui:Analisi dello sformo}} nel gruppo Ispeziona. (Nel layout classico, aprire {{ui:Viste}} e sceglierla.)
2. Impostare **Estrazione**: la direzione in cui lo stampo si apre, lungo X, Y o Z in entrambi i sensi, oppure **Perpendicolare a una faccia scelta**: premere {{ui:Scegli una faccia}} e cliccare una faccia piana del pezzo.
3. Impostare **Sformo minimo**, in gradi: l'inclinazione minima di cui il proprio processo ha bisogno (spesso da 1° a 3°).

Il pezzo viene colorato:

| Colore | Significa |
|---|---|
| Verde: **Sformo positivo** | Inclinata verso l'estrazione almeno del minimo: si sfila da questa metà dello stampo |
| Ocra: **Richiede sformo** | Entro il minimo in entrambi i sensi, come una parete verticale: aggiungere sformo qui |
| Rosso: **Sformo negativo** | Inclinata lontano dall'estrazione di almeno il minimo: si sfila dall'altra metà, oppure è un sottosquadro se il pezzo deve uscire da una metà sola |

La quota di ciascuna classe sull'area superficiale del pezzo è mostrata accanto ad essa. **Inverti l'estrazione** guarda dall'altra metà dello stampo: verde e rosso si scambiano.

Le facce curve vengono giudicate punto per punto, quindi un cilindro disposto attraverso l'estrazione mostra una fascia che richiede sformo lungo i suoi fianchi.

I colori seguono il pezzo mentre lo si modifica. {{key:Esc}} oppure {{ui:Chiudi}} spegne l'analisi; nulla viene salvato nel pezzo.

:::tip
Per aggiungere sformo, usare la funzione {{ui:Sformo}} sulle facce ocra (vedere [Sweep, loft e sformo](topic:sweep-loft-draft)), poi verificare di nuovo.
:::
