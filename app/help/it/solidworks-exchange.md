---
title: Portare i pezzi da e verso altri modellatori di pezzi
summary: Inviare un pezzo a un altro modellatore di pezzi come macro che lo ricostruisce con un albero delle feature attivo. Lo STEP con nomi e l'apertura dell'elenco delle feature scritto da un altro modellatore non sono ancora implementati in questa versione.
keywords: macro, non ancora implementato, swb, vba, albero delle feature, andata e ritorno, esporta macro, cadcraft-sw.json, step con nomi, ap214, variabili globali, equazioni, pezzo nativo
from: f2f5ac6d
---

PartCraft può aprire i file `.sldprt` e `.sldasm` da sé: le forme arrivano come triangoli, senza cronologia delle feature ([Aprire file .sldprt e .sldasm](topic:open-solidworks-files)). Per spostare una cronologia di feature, PartCraft usa le macro, senza un formato di file che nessun altro possa leggere:

- **In uscita:** una macro (`.swb`, testo semplice) che SolidWorks esegue per costruire il pezzo da sé, feature per feature, con i suoi schizzi, relazioni, quote, variabili globali ed equazioni. Si ottiene un pezzo nativo con un albero delle feature attivo, non un solido inerte.
- **In entrata:** una macro da eseguire dentro SolidWorks scrive le feature e le equazioni del pezzo in un file `.cadcraft-sw.json`. Aprire quel file in PartCraft non è ancora implementato in questa versione (richiede un kernel esatto).

:::warning
Nulla di tutto questo è stato ancora provato in SolidWorks. SolidWorks gira solo su Windows e con una licenza, e PartCraft non ha mai eseguito queste macro al suo interno. Le macro sono state scritte dalla documentazione dell'API di SolidWorks e verificate qui nella struttura. Mettere in conto di segnalare dei problemi; il registro che la macro scrive dice quale passo è fallito.
:::

PartCraft non può scrivere un file `.sldprt`: quel formato è chiuso. La macro è il modo per ottenere un pezzo nativo.

## Inviare un pezzo come macro

1. Aprire il pezzo.
2. Scegliere {{ui:Esporta}}, poi {{ui:Macro per SolidWorks (.swb)}}. PartCraft scarica `<pezzo>.swb`; la barra di stato dice che è stato scritto "senza il kernel esatto".
3. Una finestra dice quante feature, variabili globali ed equazioni costruisce la macro, ed elenca ciò che lascia fuori. In questa versione non viene messo accanto nessuno STEP: usare {{ui:Esporta}}, poi {{ui:STEP (a facce, kernel a mesh)}} se ne serve uno.
4. In SolidWorks, scegliere **Strumenti › Macro › Esegui**, scegliere il file `.swb` e attendere. Crea un nuovo pezzo dal proprio modello predefinito, imposta i millimetri e costruisce ogni feature.
5. Alla fine un messaggio dice quanti passi sono stati eseguiti, quanti sono falliti e quanti corrispondono al corpo di PartCraft. Il registro completo, `<pezzo> macro log.txt`, viene scritto accanto alla macro.

Cosa costruisce la macro:

| PartCraft | Nel nuovo pezzo |
|---|---|
| Schizzo sul Piano anteriore, Superiore o Destro | Uno schizzo su quel piano, con le sue linee, archi, cerchi, punti, relazioni e quote (con il nome di PartCraft, come `k7`) |
| Schizzo su una faccia | Uno schizzo sulla stessa faccia, scelta con un punto su di essa |
| Schizzo su un piano fisso | Un piano di riferimento per tre punti, e lo schizzo su di esso |
| Estrudi, taglia (cieco, passante, a metà piano, due direzioni, rastremazione) | Estrusione-base o estrusione-taglio |
| Rivoluzione, taglio di rivoluzione | Rivoluzione attorno alla stessa linea di mezzeria |
| Foro (semplice, svasato, svasatura conica, filettato) | Uno o due tagli con i loro schizzi (un foro filettato è il suo foro di maschiatura; nessuna filettatura) |
| Serie lineare e circolare, specchio | Serie lineare, serie circolare, specchio (funzioni o corpo) |
| Raccordo, smusso, guscio | Raccordo, smusso e guscio sugli stessi spigoli e facce, scelti con punti |
| Parametri ed equazioni | Variabili globali ed equazioni sulle quote rinominate |
| Funzioni soppresse, barra di riavvolgimento | Soppresse allo stesso modo; la barra di riavvolgimento nello stesso punto |

Dopo ogni funzione solida la macro confronta volume e dimensione del corpo con quelli di PartCraft. Quando differiscono, gira una volta la direzione di quella funzione e ricontrolla; se non è migliore, la riporta indietro e scrive "Controllare" nel registro.

### Cosa viene lasciato fuori

La finestra e la parte iniziale della macro elencano tutto ciò che non viene portato, con il motivo. Oggi sono: solidi importati (inserire lo STEP), sweep, loft, sformi, assi e punti di riferimento, condizioni di fine "fino a", estrusioni di solo alcuni contorni, e tutto ciò che ne dipende. Le spline diventano curve attraverso i loro punti. Questa versione non ha un kernel esatto, quindi vengono lasciati fuori anche gli schizzi su facce e le funzioni che scelgono spigoli o facce.

## Inviare uno STEP con nomi

Non ancora implementato in questa versione: {{ui:STEP per SolidWorks (con nomi, AP214)}} richiede un kernel esatto, e sceglierlo dice "STEP per SolidWorks: non ancora implementato. …". Con un kernel esatto, il file porta il nome del pezzo, i millimetri e il colore del pezzo, e tiene Y in alto, come SolidWorks mostra i pezzi (l'esportazione semplice {{ui:STEP AP214 (solido esatto)}} tiene Z in alto). Le lettere accentate perdono gli accenti nel nome, e gli altri caratteri fuori dall'ASCII semplice diventano `_`.

## Riportare un pezzo indietro

Aprire il file in PartCraft (passo 3) non è ancora implementato in questa versione: dice "Apertura di un'esportazione SolidWorks: non ancora implementato. …". L'app di disegno CadCraft apre ancora il file e ne prende gli schizzi.

1. Scegliere {{ui:File}} › {{ui:Esporta}} › {{ui:Esporta macro per riportare le parti (.swb)}} per scaricare `CadCraftExport.swb`, e metterlo accanto ai propri pezzi.
2. In SolidWorks, aprire il pezzo, scegliere **Strumenti › Macro › Esegui** e scegliere `CadCraftExport.swb`. Scrive `<pezzo>.cadcraft-sw.json` accanto al pezzo e non modifica nulla.
3. In PartCraft, scegliere {{ui:Apri}} e scegliere quel file, oppure trascinarlo sulla vista 3D.
4. Con un kernel esatto, PartCraft ricostruisce il pezzo feature per feature e mostra cosa ha fatto: per esempio "5 feature su 5 portate da SolidWorks (Flangia.SLDPRT)", ogni feature che non è riuscito a portare ("Non portata: Sweep1 (Sweep)."), e se il volume corrisponde a quello che ha scritto SolidWorks.
5. Salvarlo come pezzo PartCraft con {{ui:Salva}}.

Gli schizzi finiscono su un piano base quando stanno su uno, sulla faccia piana corrispondente del pezzo quando ce n'è una (così seguono le modifiche successive), e su un piano fisso altrimenti. Spigoli e facce di raccordi, smussi e gusci vengono trovati dai punti e mantenuti come riferimenti con nome. Le variabili globali diventano parametri (i nomi con spazi ricevono trattini bassi: "Numero bulloni" diventa `Numero_bulloni`) e le equazioni diventano equazioni sulle stesse quote. Nulla viene indovinato: ciò che non ha un corrispettivo viene elencato.

L'app di disegno CadCraft apre lo stesso file e ne prende gli schizzi.

:::note
Il formato è `cadcraft-sw-export` versione 1, JSON semplice in millimetri e gradi. Un file di una macro più recente, o uno non valido, viene rifiutato con il motivo.
:::
