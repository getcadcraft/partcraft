---
title: Relações e cotas do esboço
summary: Cada relação e cota de um esboço do PartCraft, o que selecionar para cada uma, seu símbolo e como ela se comporta ao resolver.
keywords: relações, restrições, coincidente, horizontal, vertical, paralela, perpendicular, tangente, igual, concêntrica, ponto médio, fixar, distância, distância horizontal, distância vertical, raio, diâmetro, ângulo, símbolos, glifos
from: de6cf2c6
---

As relações fixam como a geometria fica em relação a outra geometria. As cotas fixam tamanhos. Para adicionar uma relação, selecione itens com a ferramenta Selecionar ({{key:S}}) e escolha o botão dela no painel da direita; para adicionar uma cota, use a ferramenta Cota ({{key:D}}) ou os botões de cota do painel da direita. Como trabalhar com elas: [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions).

"Curva" abaixo significa um círculo ou um arco, a não ser que uma linha diga outro tipo. A origem conta como um ponto.

## Relações

| Botão | Símbolo | Selecione | Efeito |
|---|---|---|---|
| {{ui:• Coincidente}} | • (mostrado somente quando selecionado ou com problema) | Dois pontos | Os pontos se encontram |
| {{ui:• Coincidente}} | • | Um ponto e uma linha | O ponto fica sobre a linha (ou sua extensão) |
| {{ui:• Coincidente}} | • | Um ponto e uma curva | O ponto fica sobre o círculo ou arco |
| {{ui:• Coincidente}} | • | Um ponto e uma elipse, spline ou cônica | O ponto fica sobre essa curva e pode deslizar ao longo dela |
| {{ui:≡ Colinear}} | ≡ | Duas linhas | Ambas ficam sobre uma mesma reta |
| {{ui:H Horizontal}} | H | Uma linha, ou dois pontos | A linha está nivelada, ou os dois pontos estão na mesma altura |
| {{ui:V Vertical}} | V | Uma linha, ou dois pontos | A linha está em prumo, ou os pontos estão um sobre o outro |
| {{ui:∥ Paralela}} | ∥ | Duas linhas | As linhas seguem na mesma direção |
| {{ui:⊥ Perpendicular}} | ⊥ | Duas linhas | As linhas se encontram em ângulo reto |
| {{ui:T Tangente}} | T | Uma linha e uma curva | A linha toca a curva sem cruzá-la |
| {{ui:T Tangente}} | T | Duas curvas | Elas se tocam, por fora ou por dentro, como foram desenhadas |
| {{ui:T Tangente}} | T | Uma spline, cônica ou arco elíptico e uma curva que encontra uma das suas extremidades | As duas saem dessa junta na mesma direção |
| {{ui:T Tangente}} | T | Uma linha e uma elipse inteira | A linha toca a elipse |
| {{ui:G2 Curvatura igual}} | G2 | Duas curvas que se encontram ponta a ponta, uma delas uma spline, cônica ou arco elíptico | Mesma direção e mesma curvatura na junta |
| {{ui:= Igual}} | = | Duas linhas | Mesmo comprimento |
| {{ui:= Igual}} | = | Duas curvas | Mesmo raio |
| {{ui:◎ Concêntrica}} | ◎ | Duas curvas | Mesmo centro |
| {{ui:◎ Concêntrica}} | ◎ | Um ponto e uma curva | O ponto fica no centro da curva |
| {{ui:M Ponto médio}} | M | Um ponto e uma linha | O ponto fica no meio da linha |
| {{ui:↔ Simétrica}} | ↔ | Dois pontos e uma linha | Os pontos são imagens espelhadas em relação à linha (Espelhar as adiciona) |
| {{ui:⚓ Fixar}} | ⚓ | Um ponto, uma linha, uma curva ou uma spline | Mantém exatamente onde está agora (uma spline: os seus pontos) |

As linhas aqui incluem linhas de centro. O desenho adiciona algumas relações para você: encaixar em um ponto torna-o coincidente, encaixar em uma curva põe o ponto sobre ela, linhas quase niveladas ou em prumo recebem H ou V, e um retângulo vem com seus quatro cantos unidos, dois H e dois V.

**Fixar** é uma maneira rápida de impedir que algo se mova, mas a peça então não pode acompanhar uma alteração de cota em outro lugar. Prefira cotas até a origem.

## Cotas

| Botão | Selecione | Mede | Mostrado como |
|---|---|---|---|
| {{ui:Distância}} | Uma linha | Seu comprimento | Distância 40 |
| {{ui:Distância}} | Dois pontos | A distância reta entre eles | Distância 40 |
| {{ui:Distância}} | Um ponto e uma linha | A distância do ponto até a linha, perpendicular a ela | Distância 40 |
| {{ui:Distância}} | Duas linhas paralelas | O espaço entre elas | Distância 40 |
| {{ui:Distância horizontal}} | Dois pontos, ou uma linha | Somente a distância esquerda-direita | Distância horizontal 40 |
| {{ui:Distância vertical}} | Dois pontos, ou uma linha | Somente a distância cima-baixo | Distância vertical 40 |
| {{ui:Raio}} | Um círculo ou arco | Seu raio | Raio R10 |
| {{ui:Diâmetro}} | Um círculo ou arco | Seu diâmetro | Diâmetro ⌀20 |
| {{ui:Ângulo}} | Duas linhas que não são paralelas | O ângulo entre elas, de 0 a 180 graus | Ângulo 30° |
| {{ui:Raio maior}} | Uma elipse | Metade do eixo longo, do centro até a ponta do eixo | a 25 |
| {{ui:Raio menor}} | Uma elipse | Seu raio perpendicular a esse eixo | b 10 |

Com a ferramenta Cota, o PartCraft escolhe o tipo a partir do que você clica e de onde posiciona o número:

| Você clica em | Você obtém |
|---|---|
| Uma linha | Seu comprimento; para uma linha inclinada, horizontal se o número for acima ou abaixo dela, vertical se for ao lado |
| Um círculo | Diâmetro |
| Um arco | Raio |
| Dois pontos | Distância; horizontal ou vertical como em uma linha inclinada |
| Um ponto e uma linha | Distância do ponto até a linha |
| Duas linhas | Ângulo, ou a distância se forem paralelas |
| Um ponto e um círculo | Nada: "Esses itens não podem ser cotados juntos." Cote até o ponto central do círculo |

**Deslocamento** (mostrado como a distância) é feito pela ferramenta Deslocar: ele mantém uma linha copiada paralela àquela distância, ou um arco ou círculo copiado concêntrico com um raio maior ou menor dessa mesma quantidade. As outras peças do mesmo deslocamento recebem uma relação **O** e acompanham a única cota de Deslocamento. Veja [Splines, aparar, deslocar e outras ferramentas de esboço](topic:sketch-tools).

Valores de cotas são em milímetros (ou graus), nunca negativos. Raio e diâmetro devem ser maiores que zero. Um valor de 0 é aceito para distâncias: dois pontos a 0 de distância são coincidentes.

## Como o resolvedor se comporta

- **Menor movimento.** Quando um valor muda, o resolvedor move a geometria o mínimo possível. Uma linha cujo comprimento muda cresce igualmente nas duas pontas se nenhuma delas estiver presa.
- **Sem inverter.** Distâncias de um ponto a uma linha, distâncias horizontais e verticais, ângulos e tangências lembram de que lado foram feitos. Alterar um valor nunca vira a geometria para o outro lado.
- **Conflitos deixam as coisas como estão.** Se as relações se contradizem, o esboço permanece exatamente como estava e as relações em conflito ficam vermelhas.
- **Relações redundantes** (implicadas por outras) são indicadas na barra de status ("já está implícita. Exclua-a.") e o recurso ainda é construído, com um aviso.
- **Junções tangentes.** Onde um arco de arredondamento encontra suas linhas em um ponto final comum, a tangência é resolvida de uma forma que permanece bem definida ali, então arredondamentos de esboço não aparecem como sobredefinidos.

## Cotas de referência (dirigidas)

Uma cota de referência mostra um tamanho e não segura nada. Seu número fica entre colchetes, e ela acompanha a geometria.

- Uma cota que você adiciona com a ferramenta {{ui:Cota}} e que outras relações já fixam é adicionada como referência por conta própria, e a barra de status informa isso.
- Na lista do painel da direita, **Tornar referência** transforma uma cota dirigida em referência. **Tornar dirigida** a devolve. Isso é recusado enquanto sobredefiniria o esboço.
- Uma equação não pode dirigir uma cota de referência.

## Ainda não disponível

Relações coradiais e de perfuração; cotas ordenadas e de comprimento de arco; equações entre cotas.
