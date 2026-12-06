---
title: Aprire un pezzo normalizzato
summary: Avviare un pezzo da una vite, un bullone, un dado, una rondella, una spina, un cuscinetto o una chiavetta dimensionati dalla loro norma, con ogni misura della tabella della norma come configurazione.
keywords: pezzo normalizzato, pezzi normalizzati, bullone, vite, esagono, dado, rondella, spina, perno, cuscinetto, cuscinetto a sfere, chiavetta, elemento di fissaggio, iso 4017, iso 4014, iso 4032, iso 7089, iso 2338, iso 15, din 6885, asme, modello, libreria
from: 38972acc
---

PartCraft apre pezzi meccanici comuni già pronti: le dimensioni vengono dalle tabelle delle norme, e ogni misura della tabella è una configurazione a cui si può passare.

## Aprirne uno

1. Cliccare {{ui:Parte standard}} nel gruppo File.
2. In {{ui:Pezzo}}, scegliere il tipo, per esempio {{ui:Vite a testa esagonale (ISO 4017)}}.
3. In {{ui:Formato}}, scegliere la misura, per esempio `M10 × 40`.
4. Cliccare {{ui:Apri}}.

Il pezzo si apre come nuovo pezzo non salvato. Salvarlo per conservarlo ({{key:Mod+S}}).

| Pezzo | Norma | Parametri |
|---|---|---|
| Vite a testa esagonale, bullone esagonale | ISO 4017, ISO 4014, ASME B18.2.1 (pollici) | `d` misura del filetto, `s` distanza tra i piani, `k` altezza della testa, `l` lunghezza |
| Dado esagonale | ISO 4032, ASME B18.2.2 (pollici) | `d`, `s`, `height` |
| Rondella piana | ISO 7089 | `d1` interno, `d2` esterno, `h` spessore |
| Spina cilindrica | ISO 2338 | `d`, `l` |
| Cuscinetto radiale a sfere | ISO 15 | `d` alesaggio, `D` esterno, `B` larghezza |
| Chiavetta parallela | DIN 6885-1, forma A | `b` larghezza, `h` altezza, `l` lunghezza |

In un assieme, viti, bulloni, rondelle, dadi e cuscinetti a sfere aperti in questo modo ricordano come si accoppiano e scattano in posizione; {{ui:Fissa}} posiziona in un solo passo una vite dimensionata, le rondelle e il dado per un foro. Vedere [Fissare un foro e pezzi che scattano in posizione](topic:fasten-and-snap).

## Cambiare misura

Ogni misura è una configurazione (vedere [Configurazioni e tabelle di progetto](topic:design-tables)): aprire {{ui:Parametri}} e sceglierne un'altra, oppure cambiare un parametro, come `l` per una vite più lunga, e salvarlo come configurazione propria.

## Cosa è modellato

- Viti e bulloni: la testa esagonale e un gambo liscio. Dadi: l'esagono con un foro della misura nominale del filetto. I filetti non sono modellati; aggiungerne uno con {{ui:Filettatura}} se serve (vedere [Filettature](topic:threads)).
- Spine: un cilindro liscio; le smussature delle estremità sono omesse.
- Cuscinetti: solo l'ingombro esterno (un anello dell'alesaggio, il diametro esterno e la larghezza), che è ciò che serve per posizionarne uno.
- Chiavette: la chiavetta a estremità tonde.

Il materiale del pezzo è acciaio, quindi il pannello della massa ne mostra il peso. La ruota dentata cilindrica è una funzione Ingranaggio con denti a evolvente (modulo, 20 denti, una larghezza di 10 moduli, una configurazione per modulo): vedere [Ingranaggi e zigrinatura](topic:gear-and-knurl).
