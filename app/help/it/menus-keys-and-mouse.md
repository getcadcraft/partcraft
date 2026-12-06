---
title: Menu, tasti e mouse
summary: Scegliere uno stile di menu che corrisponda al modo in cui si lavora già, assegnare a ogni comando un proprio tasto, spostare i comandi tra le schede della barra multifunzione, e impostare cosa fanno la rotellina e ciascun pulsante del mouse nella vista 3D.
keywords: stile di menu, menu, barra multifunzione, barra degli strumenti, albero degli elementi, scorciatoie da tastiera, tasti rapidi, tasti, personalizza, riassegna, mouse, rotellina, inverti, direzione zoom, tasto centrale, orbita, sposta, esporta, importa, passaggio, familiare
from: 9ac89281
---

I comandi di PartCraft sono gli stessi qualunque sia il modo in cui si raggiungono. Uno **stile di menu** decide soltanto dove si trovano sullo schermo, come si chiamano lì e con quali tasti si eseguono. Sceglierne uno in {{ui:Impostazioni}} ({{key:Mod+,}}) › {{ui:PartCraft}} › {{ui:Menu, tasti e mouse}}; il cambio è immediato, e questo browser lo ricorda.

## I due stili

| Stile | Cosa si ottiene |
|---|---|
| {{ui:PartCraft}} | La barra degli strumenti propria di PartCraft: File, Modifica, Vista, il selettore delle aree di lavoro, poi Schizzo, Feature, Disegno e Assieme (o gli strumenti dell'area di lavoro in uso). Tasti {{key:S}} schizzo, {{key:F}} adatta, {{key:M}} misura, {{key:X}} vista in sezione. Il punto di partenza. |
| {{ui:Albero degli elementi}} | Una barra multifunzione disposta come quella dei programmi CAD meccanici basati su feature: un menu {{ui:File}} (con ogni esportazione), pulsanti rapidi, e le schede {{ui:Features}}, {{ui:Sketch}}, {{ui:Surfaces}}, {{ui:Evaluate}}, {{ui:Drawing}}, {{ui:Assembly}}, {{ui:Studies}} (le aree di lavoro e i loro strumenti), {{ui:Illustrate}} (gli strumenti manuali dell'area di lavoro Illustrate; i suoi strumenti passano prima a Illustrate) e {{ui:View}}. {{ui:Features}} inizia con {{ui:Sketch}}, perché un pezzo inizia da uno schizzo. Tasti in più: {{key:E}} estrudi, {{key:H}} foro, e {{key:V}} seguito da una lettera per una vista: {{key:V}} {{key:F}} anteriore, {{key:V}} {{key:B}} posteriore, {{key:V}} {{key:T}} superiore, {{key:V}} {{key:O}} inferiore, {{key:V}} {{key:R}} destra, {{key:V}} {{key:L}} sinistra, {{key:V}} {{key:I}} isometrica, {{key:V}} {{key:N}} normale a. Nella vista 3D il tasto centrale ruota l'orbita, {{key:Shift}} con il tasto centrale sposta, il tasto destro sposta e il tasto sinistro si limita a scegliere. |

Ogni stile mantiene {{key:Mod+Z}}, {{key:Mod+Y}}, {{key:Mod+S}}, {{key:Mod+O}}, {{key:Mod+C}}, {{key:Mod+X}}, {{key:Mod+V}}, {{key:Mod+D}} e {{key:Mod+A}}.

Uno strumento di un'altra area di lavoro passa prima a quella; uno strumento di Progettazione scelto in un'altra area di lavoro torna prima a Progettazione. Gli strumenti di schizzo aspettano uno schizzo, quelli del disegno un foglio di disegno, quelli dell'assieme un assieme: la barra di stato dice cosa fare prima.

:::tip
In uno schizzo, sul foglio di disegno, in un assieme e nelle altre aree di lavoro, le lettere mantengono lì il loro significato ({{key:L}} linea, {{key:R}} rettangolo, {{key:J}} giunto …) in ogni stile. {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} e le frecce mantengono sempre il loro. Un tasto della disposizione propria di PartCraft che lo stile ha dato a un altro comando non fa nulla, e la barra di stato dice dove è andato il suo comando.
:::

## Personalizzarlo

1. Scegliere lo stile più vicino a ciò che si vuole, poi cliccare {{ui:Personalizza…}}.
2. Su {{ui:Tasti e menu}}, trovare un comando (la casella di ricerca aiuta). {{ui:Aggiungi un tasto}} e premere il tasto, o due tasti di seguito. Cliccare un tasto per toglierlo.
3. Con la barra multifunzione, {{ui:Dove si trova}} sposta il comando in un'altra scheda e in un altro gruppo, nel menu {{ui:File}}, oppure su {{ui:Solo tasti}}.
4. Su {{ui:Mouse}}, impostare la rotellina, i pulsanti che spostano uno schizzo, e cosa fa ciascun pulsante nella vista 3D.
5. Dare un nome e cliccare {{ui:Salva}}.

Salvare uno stile integrato crea una copia propria ("La mia Albero degli elementi"); quello integrato non cambia mai. Un tasto assegnato a due comandi, oppure uno che verrebbe eseguito prima che si possa digitare un tasto di due lettere, è mostrato in rosso e va corretto prima di poter salvare.

## Mouse

- **Rotellina del mouse**: {{ui:Scorrere in avanti ingrandisce}} (il punto di partenza) oppure {{ui:Scorrere in avanti riduce}}, e quanto rapidamente. Un pizzico sul trackpad ingrandisce sempre nel verso in cui si muovono le dita.
- **Sposta lo schizzo con**: il tasto centrale, il tasto destro, oppure entrambi. Un clic destro in uno schizzo termina comunque il passo dello strumento. Con il [menu a corona](topic:marking-menu) opzionale attivo, un clic destro che non si muove apre invece un anello di comandi (uno strumento di schizzo in corso riceve comunque la fine del suo passo).
- **Trascinamento nella vista 3D**: {{ui:Ogni vista ha la propria}} mantiene l'impostazione di PartCraft ({{ui:Impostazioni}} › {{ui:PartCraft}}: sinistro ruota l'orbita, oppure centrale ruota l'orbita). Oppure impostare ciascun pulsante per ruotare l'orbita, spostare, ingrandire o niente; {{key:Shift}} con il pulsante dell'orbita sposta. Un clic senza trascinamento sceglie ancora.

## Portarlo con sé

{{ui:Esporta}} salva lo stile in uso come un piccolo file `.ccinput.json`; {{ui:Importa…}} ne aggiunge uno, da un altro computer o da un collega. Un file importato può puntare solo ai comandi propri di PartCraft: tutto il resto viene lasciato fuori e contato nella barra di stato. {{ui:Elimina questo stile}} rimuove uno dei propri.

:::note
Queste impostazioni restano in questo browser. {{ui:Usa questo stile in ogni app}} sotto le schede degli stili fa aprire ogni app nel suo stile corrispondente (la propria barra degli strumenti, oppure una barra multifunzione), con le modifiche fatte in ciascuna app. Scegliere un altro stile in un'app cambia solo quella app.
:::

Correlati: [Tasti e mouse](topic:keyboard) · [Impostazioni di PartCraft](topic:settings) · [Provenienza da un altro modellatore parametrico](topic:coming-from)
