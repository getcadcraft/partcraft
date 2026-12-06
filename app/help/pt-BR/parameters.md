---
title: Controlar uma peça com parâmetros
summary: Nomeie as medidas que importam (largura, espessura, tamanho do parafuso), vincule qualquer número de recurso ou cota de esboço a elas com =, e altere a peça inteira a partir de uma tabela.
keywords: parâmetros, onde é usado, usado por, variáveis globais, variáveis, equações, intenção de projeto, cotas de controle, vínculo, expressão, fórmula, nomear uma cota, valores vinculados
from: 4f0a7abc
---

Um parâmetro é um número com nome, como `width = 120` ou `margin = bolt * 1.5`. Vincule uma profundidade, um diâmetro de furo, uma contagem de matriz ou uma cota de esboço a ele, e alterar o parâmetro muda todos de uma vez, em uma etapa. É assim que você mantém a intenção de projeto na peça, em vez de na sua cabeça.

## Adicionar parâmetros

1. No painel direito, clique na aba {{ui:Parâmetros}}.
2. Em **Variáveis**, digite um nome na caixa "nome", por exemplo `width`.
3. Digite o valor na caixa seguinte, por exemplo `120`, e pressione {{key:Enter}} (ou clique em {{ui:Adicionar}}).

Um valor pode ser um número ou uma expressão de outros parâmetros: `bolt * 1.5`, `width / 2 - 10`, `if(width > 100, 6, 4)`. A coluna **Valor** mostra o resultado. Um nome começa com uma letra ou `_` e tem apenas letras, dígitos e `_`; nomes de funções e unidades (`sin`, `mm`, `pi`) são recusados, e também um laço como `a = b` com `b = a`.

## Vincular um número a um parâmetro

1. Clique em um recurso no histórico, por exemplo "Extrude1". As configurações dele aparecem na aba {{ui:Propriedades}}.
2. Em uma caixa de número, como **Profundidade (mm)**, digite `=` e uma expressão: `=thick` ou `=width / 4`.
3. Pressione {{key:Enter}}.

A caixa agora mostra o resultado, e um botão **ƒ** aparece ao lado do seu rótulo. Aponte para ele para ver a equação. Cotas de esboço funcionam da mesma forma, tanto na lista **Cotas do esboço** de um recurso quanto na caixa de cota de um esboço aberto (clique duas vezes em uma cota, digite `=width`, pressione {{key:Enter}}).

Números que você pode vincular: profundidade de extrusão, ângulo de revolução, diâmetro de furo, profundidade e tamanhos de rebaixo, contagem de matriz, espaçamento e ângulo, raio de arredondamento, distância de chanfro, espessura de parede de casca, cada cota de esboço, e os tamanhos dos recursos mais novos (segunda profundidade, afilamento, escareado, distância de plano de referência, ângulo de saída e outros).

## Alterar um parâmetro

Na aba {{ui:Parâmetros}}, digite um novo valor ou expressão na coluna **Expressão** e pressione {{key:Enter}}. Tudo o que está vinculado a ele muda e a peça é reconstruída, em uma única etapa: {{key:Mod+Z}} desfaz.

Para alterar um número pela outra ponta, veja [Equações nos dois sentidos](topic:equations-two-way).

## Ver onde um parâmetro é usado

Sob cada parâmetro na aba {{ui:Parâmetros}}, uma linha diz o que o usa:

- os números que ele controla, como **Extrude1 depth** ou **Sketch1 D2 (distance)**. Clique em um para selecionar o recurso e mostrar as propriedades dele;
- os números que ele controla **por meio** de outros parâmetros, como **Hole1 diameter (through h, d)** quando `d = h + 2` e `h = w / 2`;
- os **parâmetros** cujas expressões o usam, as **configurações** que o definem, e os **scripts** que o leem (veja [Escrever e executar scripts](topic:craftscript)).

"Ainda não usado." significa que nada o usa: você pode excluí-lo sem confirmação.

## Desvincular, renomear, excluir

- **Desvincular um número:** clique no seu botão **ƒ**, ou em {{ui:Desvincular}} na lista **Equações**. Ele mantém o valor atual, e nenhum parâmetro o altera mais.
- **Renomear um parâmetro:** digite um novo nome na caixa **Nome** dele. Toda expressão que o usa é reescrita.
- **Excluir um parâmetro:** clique em × na sua linha. Se algo o usa, o PartCraft pergunta se deve escrever o valor atual nessas expressões antes.
- **Excluir um recurso** remove as equações dos seus números; a barra de status informa quais.

:::note
Os parâmetros são salvos no arquivo `.partcraft.json` (como versão de arquivo 3). Uma peça sem parâmetros é salva exatamente como antes.
:::

## Expressões

| Escreva | Significa |
|---|---|
| `120`, `12.5`, `1e3` | um número (milímetros, ou graus para um ângulo) |
| `2in`, `1ft`, `3"`, `1.5cm`, `0.2m` | um comprimento em outra unidade, convertido em milímetros |
| `30deg`, `0.5rad` | um ângulo, convertido em graus |
| `+ - * / %` e `^` | aritmética; `^` é potência, `-2^2` é −4 |
| `sin cos tan asin acos atan atan2` | trigonometria em graus |
| `sqrt pow exp ln log abs sign` | outras funções |
| `ceil floor int round(x, digits) min max` | arredondamento e limites |
| `if(test, a, b)` com `< <= > >= == !=` | uma escolha: `if(bolt >= 16, 6, 8)` |
| `pi` | 3.14159… |

Os nomes diferenciam maiúsculas de minúsculas: `Width` e `width` são dois parâmetros.

## Declarar o que a peça precisa atender

Abaixo das equações, a lista **Expectativas** contém condições sobre a peça construída: um tamanho, o volume, a área, a massa, a parede mais fina ou o número de peças separadas. Escolha a medição e uma comparação (`<`, `<=`, `>`, `>=`, `=` ou `between`), digite um número ou uma expressão dos seus parâmetros (`width + 20`), e escolha **Adicionar**.

Após cada reconstrução, cada linha mostra um visto com o valor medido ou, quando não atendida, o que era esperado e o que a peça dá: "Expected size x <= 120, it is 150". Uma peça que não atende a uma expectativa ainda é construída; a falha também aparece na lista de Problemas, e o comando `check` na linha de comando a informa como erro.

- Tamanhos, parede e volume estão em milímetros, área em milímetros quadrados, massa em gramas. A massa precisa de um material com densidade; sem ele, a linha diz "não medido", que não é uma falha nem um visto.
- A parede é a mais fina encontrada por raios através do sólido, então um bloco sólido dá o seu menor tamanho. Em uma peça grande, pode levar um momento para medir; ela só é medida quando uma expectativa a pede.
- `=` aceita uma diferença de um milionésimo do número, a menos que você dê uma tolerância no script (`within 0.5`).
- Com a barra de reversão antes do fim, as expectativas são verificadas na peça como construída até a barra, e a lista informa isso.
- As expectativas são salvas na peça e no seu script (linhas `expect`, veja [Scripts e a linha de comando](topic:scripts-and-cli)).

## Completar nomes

Toda caixa que aceita uma expressão sugere nomes enquanto você digita: a coluna **Expressão**, a caixa do novo parâmetro, as caixas de equação, as caixas de número dos painéis de recursos e a caixa de cota de esboço. Digite algumas letras de um nome, e uma lista se abre sob a caixa com os parâmetros (e seus valores), funções e `pi` que correspondem. As letras só precisam aparecer em ordem: `bw` encontra `bolt_width`, `cd` encontra `cutDepth`. Nomes que começam com as suas letras, ou cujo início de palavra corresponde, vêm primeiro.

- {{key:Down}} e {{key:Up}} percorrem a lista (o primeiro {{key:Down}} a abre de novo após {{key:Esc}}); {{key:Ctrl}}+{{key:Space}} lista todos os nomes.
- {{key:Tab}} escolhe a melhor correspondência, ou a que você percorreu. {{key:Enter}} escolhe uma correspondência apenas depois que você a alcançou com as setas; caso contrário, {{key:Enter}} define o que você digitou, como sempre.
- {{key:Esc}} fecha a lista e deixa a caixa como está; clique em um nome para escolhê-lo. Uma função é inserida com o colchete de abertura.
- Números nunca abrem a lista: `12.5`, `1e3` e `2in` são deixados em paz. O parâmetro cuja própria expressão você está editando não é oferecido, para que não possa usar a si mesmo.

A completação oferece os nomes que uma expressão pode usar: parâmetros, funções e `pi`. Uma expressão não pode ler o tamanho de um recurso nem uma medição, então eles não aparecem; dê ao tamanho um parâmetro e use esse.

Veja também [Configurações e tabelas de projeto](topic:design-tables) e [Scripts e a linha de comando](topic:scripts-and-cli).
