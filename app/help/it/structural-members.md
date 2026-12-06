---
title: Telai da profilati in acciaio
summary: Posizionare profilati in acciaio lungo le linee di uno o più schizzi per fare un telaio saldato: angoli a taglio obliquo, di testa o a sagomatura, elementi tagliati su misura dove si incontrano, tappi d'estremità, squadrette e un elenco di taglio con lunghezze e angoli di estremità.
keywords: carpenteria, elemento strutturale, telaio, telaio in acciaio, tubo, tubo quadrato, hss, rhs, shs, tubo, chs, trave ad ali larghe, doppio T, trave w, ipe, hea, heb, profilato a U, upn, angolare, taglio obliquo, giunto di testa, sagomatura, tappo d'estremità, squadretta, elenco di taglio
from: b1f1ba18
---

Un **Elemento strutturale** posiziona un profilato in acciaio lungo ogni linea degli schizzi scelti. Si disegna il telaio come linee (ogni linea è un elemento), poi si sceglie il profilato: gli elementi vengono costruiti, i loro angoli rifilati ed estesi, e un elenco di taglio dice quanto lungo tagliare ogni pezzo e a quale angolo.

## Fare un telaio

1. Disegnare il telaio come linee in uno schizzo, per esempio un rettangolo sul piano superiore. Le linee contrassegnate come costruzione vengono lasciate fuori.
2. Con lo schizzo selezionato, scegliere {{ui:Altro}} › {{ui:Elemento strutturale}}. Ogni linea dello schizzo riceve un elemento.
3. Nel pannello, scegliere la **Famiglia** e la **Misura** del profilato. Le famiglie sono le tabelle AISC (W, S, C, L, tubi HSS, Tubi) e EN 10365 (IPE, HEA, HEB, UPN).

### Un telaio in 3D

Le linee di più schizzi fanno un solo telaio: un rettangolo superiore schizzato su un piano sopra, e le gambe schizzate su piani che stanno in verticale, si incontrano in 3D alle loro estremità. Sotto **Lungo le linee di** nel pannello, spuntare ogni schizzo le cui linee gli elementi devono seguire. Le estremità che si incontrano entro un micrometro vengono unite.

## Impostare il profilato sulla sua linea

- **Ruota (°)** gira il profilato attorno alla sua linea. Una trave sta con l'altezza in verticale (su un elemento verticale, la sua altezza punta verso il davanti).
- **Sulla linea** sceglie quale punto del profilato sta sulla linea: il centro, oppure un angolo o il centro di un lato del contorno del profilato. "Centro in basso" mette un telaio sopra il piano dello schizzo invece che attraverso di esso.

## Angoli e giunzioni

| Dove si incontrano gli elementi | Cosa succede |
|---|---|
| Due elementi di testa, **Angoli: a taglio obliquo** | Entrambi vengono tagliati sul piano a metà strada tra di essi, come una cornice |
| Due elementi di testa, **Angoli: di testa** | Il primo prosegue fino alla faccia lontana del secondo; il secondo viene tagliato a squadra sulla faccia vicina del primo |
| Due elementi di testa, **Angoli: a sagomatura (tagliato su misura)** | Il primo prosegue fino alla faccia lontana del secondo; il secondo viene tagliato sulla forma esterna del primo, quindi su un profilo aperto come una trave ad ali larghe o un profilato a U arriva tra le ali |
| Un elemento finisce sul centro di un altro (una T) | Viene tagliato per aderire all'esterno dell'altro elemento |
| Tre o più finiscono in un punto | Il primo prosegue a squadra oltre gli altri; gli altri vengono tagliati per aderire ad esso |

Il primo elemento è quello la cui linea viene per primo: le linee mantengono l'ordine in cui sono state disegnate, schizzo per schizzo nell'ordine in cui gli schizzi sono stati spuntati.

## Tappi d'estremità e squadrette

- I **tappi d'estremità** chiudono ogni estremità libera con una piastra del contorno del profilato, dello spessore impostato, all'esterno dell'estremità.
- Le **squadrette** mettono una piastra triangolare in ogni angolo dove due elementi si incontrano con un'angolazione: **Misura squadretta** lungo ciascun elemento dall'angolo, **Spessore squadretta** attraverso, centrato sul piano dell'angolo.

## L'elenco di taglio

Il pannello elenca ogni pezzo, con i pezzi identici raggruppati: il profilato, la lunghezza (dal punto lungo a punto lungo, come lo si segnerebbe per la sega), come è tagliata ciascuna estremità (a squadra, un angolo rispetto alla squadra, oppure tagliata su misura), e a quali elementi appartengono. I tappi e le squadrette sono elencati con le loro misure. {{ui:Salva l'elenco di taglio (CSV)}} lo salva per un foglio di calcolo.

Un elemento tagliato su misura contro un tubo con angoli arrotondati entra un po' nel raggio d'angolo di quel tubo, quindi la sua lunghezza da punto lungo a punto lungo è di qualche millimetro in più della distanza tra le facce.

## Limiti

- Gli elementi seguono solo linee rette; archi e spline nello schizzo vengono lasciati fuori.
- Le giunzioni sono tagliate, non saldate: non vengono disegnati cordoni di saldatura, e il telaio è un solo solido.
- I profilati sono disegnati dalle dimensioni della tabella: profili a W con il raccordo di radice, profili a S e a U con ali parallele, tubi con raggi d'angolo; fori, preparazioni delle estremità e spazi di saldatura non vengono fatti per conto proprio.
- Gli elementi strutturali sono costruiti dal kernel a mesh. Con il kernel esatto attivo (solo per gli sviluppatori), lo dicono e non vengono costruiti.
