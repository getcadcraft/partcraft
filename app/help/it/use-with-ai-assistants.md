---
title: Usare PartCraft con un assistente AI
summary: Lasciare che un proprio assistente AI o uno script lavori sul pezzo aperto: leggerne le feature, i parametri e la massa, cambiare un parametro e ricostruire, eseguire uno script, esportare e salvare. Disattivato finché non lo si attiva.
keywords: ai, assistente, agente, mcp, model context protocol, script, automazione, parametri, proprietà di massa, stl, step, 3mf, permessi, disconnettere, attività, cartelle
from: 1642dac9
---

## Cosa si imparerà

Come lasciare che un assistente AI (oppure uno script scritto da sé) guardi il pezzo aperto, ne cambi i parametri, esegua uno script e lo esporti, e come si decide cosa può toccare.

PartCraft **non ha un'AI propria** e non invia nulla da nessuna parte. Si porta l'assistente: qualunque programma che parla il Model Context Protocol (MCP). PartCraft gli fornisce solo strumenti, e si sceglie quali.

## Attivarlo

1. Aprire {{ui:Impostazioni}} (l'ingranaggio nella barra dell'app, oppure {{key:Mod+,}}) e andare alla scheda {{ui:PartCraft}}.
2. Sotto {{ui:Assistenti}}, spuntare **Consenti agli assistenti AI e agli script di usare PartCraft**. È disattivato finché non lo si fa.
3. Scegliere cosa può fare. **Lettura** è spuntato all'inizio; spuntare gli altri solo quando servono.
4. Per consentirgli di esportare e salvare in una cartella, scegliere {{ui:Aggiungi una cartella…}} sotto **Cartelle che può usare** e scegliere la cartella nella finestra di Studio.

Gli assistenti si connettono tramite **CadCraft Studio** sul proprio computer: Studio mostra l'indirizzo e il token da incollare nell'assistente. Una scheda del browser non può aprire una connessione per un assistente.

## Cosa può chiedere un assistente

| Strumento | Permesso | Cosa fa |
|---|---|---|
| `part_describe`, `features_list` | Lettura | Le feature in ordine con ciò che è stato costruito e ciò che è fallito, il materiale, il volume e la dimensione del solido |
| `params_list` | Lettura | I parametri e ogni numero che un'equazione può pilotare, con i loro valori |
| `mass_properties` | Lettura | Volume, area, centro di massa, l'inerzia rispetto a esso; la massa quando il pezzo ha un materiale |
| `param_set` | Modifica | Imposta un parametro o il numero di una feature e ricostruisce. Un passo che si può annullare |
| `feature_get`, `feature_kinds`, `sketches_list`, `sketch_get`, `configs_list`, `bodies_list`, `faces_list`, `edges_list`, `part_rebuild` | Lettura | Una feature per intero, i tipi di feature, gli schizzi e la geometria, le quote e le relazioni di uno schizzo, le configurazioni, i corpi separati con volume e ingombro, le facce e gli spigoli che si possono scegliere (con un riferimento per ciascuno), e una ricostruzione che riporta lo stato di ogni feature. `features_list` può anche restituire gli ingressi di ogni feature |
| `sketch_add`, `sketch_edit`, `feature_add`, `feature_edit` | Modifica | Aggiungere uno schizzo (linee, rettangoli, cerchi, archi, quote e relazioni), aggiungere una feature di qualunque tipo che la cronologia contiene con gli ingressi che il suo pannello accetta, modificare uno schizzo o gli ingressi di una feature. Una modifica che lascia una feature in errore viene annullata e viene restituito il motivo, a meno che `allow_failure` non sia vero. Un passo di annullamento ciascuna |
| `feature_rename`, `feature_suppress`, `feature_move`, `feature_delete`, `history_rollback` | Modifica | Rinominare, disattivare o riattivare, riordinare (rifiutato con il motivo quando qualcosa verrebbe prima di ciò di cui ha bisogno), eliminare (rifiutato mentre altre feature ne hanno bisogno, a meno che `cascade` non sia vero) e spostare la barra di riavvolgimento. Un passo di annullamento ciascuna |
| `param_add`, `param_rename`, `param_delete`, `param_link`, `config_save`, `config_switch`, `config_delete` | Modifica | Aggiungere, rinominare ed eliminare parametri (un parametro in uso non viene eliminato), pilotare un numero con un'equazione, e aggiungere, passare ed eliminare configurazioni. Un passo di annullamento ciascuna |
| `script_run` | Modifica | Esegue uno script CraftScript, Lua o Python come lo fa l'area di lavoro {{ui:Script}}: isolato, senza file e senza rete. Il pezzo non cambia |
| `part_export` | Esporta | STL, 3MF, STEP oppure OpenUSD (.usdz, .usda, .usdc), come li scrivono {{ui:File}} › {{ui:Esporta}} |
| `link_push` | Modifica | Aggiorna un modello collegato da un altro programma (vedere [Tenere vivo un modello .3dm](topic:live-3dm-link)) |
| `link_status` | Lettura | Dice se un modello collegato è ancora qui e quando è stato aggiornato l'ultima volta |
| `part_save` | Salva | Il {{ui:Salva}} proprio di PartCraft |
| `illustrate_export` | Esporta | Un manuale dell'area di lavoro {{ui:Illustrate}} come disegno al tratto in PDF o SVG delle sue viste, come file 3D interattivo, oppure le sue istruzioni in PDF o come pagina web, come li scrivono i menu {{ui:Esporta}} e {{ui:Istruzioni}} dell'area di lavoro ([Manuali](topic:illustrate)) |

Le facce e gli spigoli sono nominati come li mantiene la cronologia. `faces_list` e `edges_list` danno a ciascuno un identificativo come `F3` o `E7` e un `ref` (il nome e un punto). Un identificativo è una posizione nella costruzione attuale e vale fino alla modifica successiva; il `ref` è ciò che conservano un raccordo, uno smusso, un guscio o uno schizzo, e viene ritrovato dopo una ricostruzione dal suo nome e dal punto più vicino. Sopravvive a una modifica di una misura o di un parametro. Non sopravvive all'eliminazione della feature o della linea di schizzo da cui viene il nome, né a una modifica che rimuove la faccia.

:::note
Questa versione usa il kernel a mesh: i volumi vengono dai triangoli (un po' sotto a quello di un solido curvo vero), e lo STEP è scritto a facce, con triangoli al posto delle superfici esatte.
:::

## Restate al comando

- **Ogni modifica è un passo di annullamento**, etichettato per l'assistente, per esempio "Assistente: impostato l = 45". Premere {{key:Mod+Z}} per annullarla.
- **Si sa quando ne è connesso uno.** Un pulsante nella barra dell'app indica l'assistente mentre è connesso. Cliccarlo per vedere cosa può fare, oppure per **Disconnetterlo**.
- **Attività.** {{ui:Impostazioni}} › {{ui:PartCraft}} › {{ui:Assistenti}} › {{ui:Attività}} elenca ogni chiamata; {{ui:Salva il registro}} ne conserva una copia.
- **Cartelle.** Legge e scrive file solo nelle cartelle aggiunte; {{ui:Rimuovi}} ritira subito una cartella.

## Senza aprire PartCraft

Il server di file CadCraft per gli assistenti (`npx @getcadcraft/mcp`) e la riga di comando `cadcraft` aprono i pezzi `.partcraft.json` con il codice proprio di PartCraft e il kernel a mesh, senza finestra: gli stessi strumenti di lettura, impostazione dei parametri, script CraftScript, esportazioni (anche OpenUSD) e salvataggio. `cadcraft convert bracket.partcraft.json bracket.stl` costruisce un pezzo e lo scrive dalla riga di comando. Anche i manuali (`.partcraft-manual.json`) si esportano lì: `illustrate_export`, oppure `cadcraft convert linkage.partcraft-manual.json linkage.pdf` (aggiungere `--instructions` per le istruzioni).

## Su un server senza schermo

Studio può girare su un computer Linux senza schermo: `cadcraft-studio --headless --root ~/parts --allow read,edit,save,export`. Non serve aprire Impostazioni né scegliere una cartella: le app si attivano da sole. Il proprio assistente apre PartCraft con `studio_apps_open`, crea un pezzo da un generatore (`design_make`: una staffa da un carico e un braccio, oppure un albero), lo legge (`part_describe`, `mass_properties`) e scrive STEP, STL o 3MF nella cartella `--root` con `part_export`. Può raggiungere solo quella cartella, e solo ciò che `--allow` nomina. I passi completi, la riga di comando e come un assistente si connette sono nella guida di Studio: **Eseguire Studio su un server senza schermo** (dalla finestra principale di Studio, premere {{key:F1}}).

## Se qualcosa non funziona

- **"richiede il permesso di modifica":** spuntare **Modifica** sotto {{ui:Assistenti}}, poi chiedere di nuovo.
- **"pilotato dall'equazione":** quel numero segue un parametro; chiedere all'assistente di impostare il parametro.
- **La sua modifica era sbagliata:** premere {{key:Mod+Z}}.

## Partire da ciò che sa fare, e i lavori lunghi

Prima di iniziare, un assistente connesso tramite Studio può chiedere una panoramica: quali app sono aperte e accettano assistenti, cosa si è consentito in ciascuna, cosa possono leggere, modificare, salvare o esportare gli strumenti di ciascuna app (una riga per ciascuno), quali servono solo a verificare, le unità con cui lavora l'app, i flussi di lavoro pronti che la accompagnano, e quali strumenti vanno insieme (per esempio: provare prima una modifica con un'anteprima, poi eseguire un controllo). È costruita da ciò che le app e i complementi consentiti offrono in questo momento, quindi non è mai superata.

L'assistente viene anche informato quando quell'elenco cambia. Quando si apre un'app, si attivano o disattivano gli assistenti, si cambia ciò che è consentito, oppure si consentono o si ritirano gli strumenti di un complemento, un assistente connesso con il comando di connessione di Studio ne viene avvisato entro pochi secondi e chiede da sé il nuovo elenco. Uno che si connette tramite indirizzo e token vede la modifica alla richiesta successiva.

I lavori lunghi dicono a che punto sono e possono essere fermati. Quando un assistente smette di attendere una chiamata lunga, anche Studio smette di attendere e dice all'app di fermarsi. Una modifica già in corso viene terminata, mai lasciata a metà, quindi resta un solo passo che si può annullare. Le note di avanzamento arrivano agli assistenti che girano sul server a riga di comando; tramite Studio non ancora.

## Vedere anche

- [Ricette per assistenti AI](common:assistants-recipes): esempi svolti, ciascuno con gli strumenti che chiama.
