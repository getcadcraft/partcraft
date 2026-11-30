---
title: Definir totalmente um esboço com relações e cotas
summary: Adicione relações pelo painel da direita e cotas com a ferramenta Cota, leia as cores de subdefinido, totalmente definido e sobredefinido, e corrija um esboço sobredefinido.
keywords: relações, restrições, cotas, cota inteligente, totalmente definido, subdefinido, sobredefinido, graus de liberdade, coincidente, horizontal, vertical, paralela, perpendicular, tangente, igual, concêntrica, ponto médio, fixar, conflito, redundante
from: a71c3e44
---

Um esboço é **totalmente definido** quando cada ponto e cada tamanho estão fixados por relações e cotas. Um esboço totalmente definido só muda quando você altera um número, então a peça se comporta de forma previsível quando você a edita depois. O PartCraft não obriga você a definir totalmente um esboço, mas sempre mostra o quão perto você está.

## Leia o estado do esboço

O estado aparece em três lugares: o chip no canto superior esquerdo da vista, a mensagem no topo do painel da direita, e a marca no histórico.

| Estado | Chip | Cor da geometria | O que significa |
|---|---|---|---|
| Subdefinido | "Subdefinido · 3 graus de liberdade" | Azul | Alguma geometria ainda pode se mover. Arraste a geometria azul para ver em que direção |
| Totalmente definido | "Totalmente definido" | Tinta (preto no Papel, claro no Modelo) | Cada ponto e tamanho está fixo |
| Sobredefinido | "Sobredefinido" | Vermelho nas relações envolvidas | Algumas relações se contradizem, ou uma já está implícita pelas outras |

A geometria de construção é cinza e tracejada, qualquer que seja o seu estado. Os itens selecionados ficam laranja. Um "grau de liberdade" é uma maneira pela qual algo ainda pode se mover: um ponto livre tem dois (esquerda-direita e cima-baixo), um círculo livre tem três (seu centro e seu raio).

A legenda sob a mensagem no painel da direita repete as cores.

## Adicionar uma cota

1. Pressione {{key:D}} ou escolha {{ui:Cota}}.
2. Clique no que medir:
   - **uma linha**: seu comprimento;
   - **um círculo**: seu diâmetro; **um arco**: seu raio;
   - **dois pontos** (uma extremidade, um centro, um ponto solto ou a origem): a distância entre eles;
   - **um ponto e uma linha**: a distância do ponto até a linha;
   - **duas linhas paralelas**: a distância entre elas; **duas linhas em ângulo**: o ângulo entre elas.
3. Depois de um item, a barra de status diz "Clique em um segundo item, ou clique onde a cota vai." Clique em um segundo item, ou clique em um espaço vazio onde quer o número.
4. Uma caixa de número abre com o valor atual. Digite o tamanho e pressione {{key:Enter}}. {{key:Esc}} mantém o valor medido.

**Onde você posiciona o número decide o tipo** para uma linha inclinada ou dois pontos: posicione-o acima ou abaixo para obter uma distância horizontal, à esquerda ou à direita para obter uma distância vertical, e em outro lugar para a distância verdadeira (alinhada).

A caixa aceita números simples em milímetros ou graus, como `25`, `12.5` ou `1e3`. Um `⌀`, `Ø` ou `R` no início, ou um `mm` ou `°` no fim, é ignorado. Ângulos vão de 0 a 180 graus. Operações como `20+5` não são aceitas; para vincular um tamanho a uma variável ou fórmula, comece-o com `=`.

Para alterar uma cota depois, clique duplo no número dela no esboço, ou escolha **Editar** ao lado dela na lista do painel da direita.

:::tip
Você também pode selecionar a geometria primeiro (ferramenta Selecionar) e escolher um botão de cota no painel da direita: {{ui:Distância}}, {{ui:Distância horizontal}}, {{ui:Distância vertical}}, {{ui:Raio}}, {{ui:Diâmetro}} ou {{ui:Ângulo}}. Só aparecem os que cabem na seleção. É assim que você dá a um círculo um raio em vez de um diâmetro.
:::

## Adicionar uma relação

As relações são adicionadas pelo painel da direita, não com uma ferramenta.

1. Pressione {{key:S}} para Selecionar.
2. Clique em um item, depois {{key:Shift}}+clique em um segundo se a relação precisar de dois. A origem também pode ser selecionada.
3. O painel da direita diz "Selecionado: linha l3, ponto p1" e mostra um botão para cada relação que cabe, como {{ui:∥ Paralela}} ou {{ui:• Coincidente}}.
4. Escolha o botão. O esboço resolve de imediato.

Se nenhuma relação couber, o painel diz "Nenhuma relação se aplica a esta seleção. Selecione um ou dois itens (Shift+clique adiciona)."

A lista completa de relações, o que cada uma precisa e o que faz está em [Relações e cotas do esboço](topic:sketch-relations).

As relações aparecem no esboço como pequenos símbolos junto à geometria (H, V, ∥, ⊥, T, =, ◎, M, ⚓). Os pontos de coincidência ficam ocultos, a não ser que a geometria esteja selecionada ou a relação esteja com problema. Clique em um símbolo para selecionar a relação.

## Um exemplo: um perfil de suporte em L

1. Esboce no **Plano frontal**. Com a ferramenta Linha, comece na origem e clique em seis cantos de um L, terminando de novo na origem. A cadeia termina sozinha quando você clica no primeiro ponto.
2. Linhas desenhadas quase horizontais ou verticais já têm relações H e V, exceto a última: uma linha que termina em um ponto existente não recebe relação automática. Pressione {{key:S}}, clique nessa última linha e escolha {{ui:V Vertical}} no painel da direita. O chip diz "Subdefinido · 4 graus de liberdade".
3. Pressione {{key:D}}. Clique na linha de baixo, clique abaixo dela, digite `80`, {{key:Enter}}.
4. Clique na linha da esquerda, clique à esquerda dela, digite `60`, {{key:Enter}}.
5. Cote a linha curta de cima com `20` e a linha vertical interna com `45`, do mesmo modo.
6. O chip agora diz **Totalmente definido** e o L inteiro fica em tinta.

## Corrigir um esboço sobredefinido

Quando uma nova relação ou cota contradiz as outras, o PartCraft não move nada. A geometria permanece exatamente como estava, as relações envolvidas ficam vermelhas, e a barra de status as nomeia:

- "Sobredefinido: Horizontal, Distância 40 não podem ser todas atendidas. Desfaça, ou exclua uma delas." As relações estão em conflito.
- "Sobredefinido: Paralela já está implícita. Exclua-a." A relação não acrescenta nada: as outras já a forçam. (Os lados de um retângulo já são paralelos, por exemplo.)

Para corrigir:

1. Pressione {{key:Mod+Z}} para desfazer a última alteração, ou
2. Encontre o item vermelho na lista **Relações e cotas** do painel da direita (um grupo que o contém fica aberto e vermelho) e escolha **Excluir** ao lado dele. Você também pode clicar no símbolo ou número dele no esboço e pressionar {{key:Delete}}.

:::note
Uma cota que apenas informaria um tamanho que as outras relações já fixam é adicionada como cota **de referência**: o número fica entre colchetes, ela não segura nada e acompanha a geometria. Veja [Relações e cotas do esboço](topic:sketch-relations).
:::

Um esboço sobredefinido com um conflito real faz o recurso que o usa falhar ("Sobredefinido: 1 relação não pode ser atendida toda."), e o histórico o marca como **⚠ erro**. Um esboço apenas redundante ainda constrói, com um aviso ⚠.

## Arraste para descobrir o que está livre

Em Selecionar, arraste qualquer ponto ou linha azul. O resolvedor a move o mínimo possível mantendo todas as relações. Se um arrasto quebrar uma relação, a geometria volta. Esta é a forma mais rápida de ver qual cota ainda falta.

## A lista de relações

Com nada selecionado, o painel da direita lista **Relações e cotas**. Cada linha tem:

- **Editar** (somente cotas): abre a caixa de número;
- **Selecionar**: seleciona-a no esboço;
- **Excluir**: remove-a.

Relações de um mesmo tipo que aparecem mais de uma vez compartilham uma linha, como "Coincidente × 5" para um retângulo preso à origem. Clique na linha para abri-la: cada relação é listada pelo que une ("ponto p2, ponto p4") com seu próprio **Selecionar** e **Excluir**. A própria linha tem:

- **Selecionar**: seleciona todas elas no esboço;
- **Excluir todas**: remove todas em uma única etapa ({{key:Mod+Z}} as traz de volta).

Um grupo que contém uma relação sobredefinida abre sozinho, com seu nome em vermelho. As cotas são sempre listadas uma por linha, com seus valores.

Com a geometria selecionada, a lista mostra somente as **Relações da seleção**.
