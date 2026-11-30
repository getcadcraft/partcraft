---
title: Chapa metálica: abas, dobras, bainhas e a planificação
summary: Comece uma peça de chapa metálica a partir de um esboço ou de um sólido fino, defina a espessura, o raio de dobra, o fator K ou a tabela de dobras uma vez, adicione abas, bainhas, degraus e dobras esboçadas, feche cantos e planifique-a como DXF para corte.
keywords: planificação, desdobrar, desenvolvimento, comprimento desenvolvido, tolerância de dobra, dedução de dobra, tabela de dobras, linha de dobra, dxf para laser, corte a laser, chapa metálica, aba base, aba de aresta, flange, aba em meia-esquadria, aba de contorno, bainha, bainha em gota, bainha enrolada, degrau, dobra esboçada, fechamento de canto, converter em chapa metálica, aba curva, furo com aba, dobra, raio de dobra, fator k, fator K, espessura, calibre, alívio, alívio de dobra, canal, suporte, gabinete, caixa, chapa dobrada
from: 0cf2c04f
---

Peças de chapa metálica começam com uma **Aba base** (ou com um sólido fino que você converte: veja abaixo). Ela define a chapa para a peça inteira: sua **espessura**, o **raio interno de dobra**, o **fator K** e, se você tiver uma, sua **tabela de dobras**. Tudo o que for dobrado depois usa esses valores, então a peça continua sendo uma chapa que pode ser planificada.

A chapa metálica é construída pelo kernel de malha, do próprio PartCraft (veja [O kernel de malha](topic:solid-kernels)): as dobras são desenhadas como pequenas facetas planas, então o sólido e o seu volume são um pouco aproximados. A **planificação não é medida a partir dessas facetas**: seus comprimentos vêm dos números da própria chapa e da tolerância de dobra. O complemento Sólidos Exatos não constrói chapa metálica; uma peça com ele é construída pelo kernel de malha.

Todos os comandos estão em {{ui:Mais}} no grupo Recursos, na lista Chapa metálica.

## Comece com uma aba base

1. Desenhe um esboço. Use um **perfil fechado** para uma placa plana (um retângulo, ou qualquer contorno fechado com furos). Use **uma cadeia aberta de linhas** para uma chapa dobrada, como um L, um U ou um Z desenhado como a vista de perfil da chapa.
2. Selecione o esboço no histórico.
3. Escolha {{ui:Aba base}}.

No painel da direita:

- **Espessura (mm)** é o calibre da chapa.
- **Raio de dobra (mm)** é o raio interno de cada dobra. Um raio menor que 2 % da espessura é desenhado como 2 % no sólido; a planificação usa o raio que você definiu.
- **Fator K** diz onde fica a camada neutra dentro da chapa, de 0 (a face interna) a 0,5 (o meio). 0,44 é o valor inicial; sua oficina ou o fornecedor do material podem informar o seu.
- **Profundidade (mm)** é quão longe um perfil dobrado vai para fora do plano do esboço. Uma placa ignora isso.
- **Espessura fora das dobras**: por padrão, a espessura fica do lado interno da primeira dobra, então as linhas que você desenhou são o lado externo do canal.

## Tabelas de dobras

Em {{ui:Tabela de dobras}}, no painel da Aba base ou Converter, cole os valores da sua oficina, uma linha por vez: **espessura, raio interno, ângulo de dobra, valor**. Diga se o valor é uma **tolerância** de dobra, uma **dedução** de dobra ou o **fator K** dessa dobra, depois pressione {{ui:Usar estas linhas}}. O PartCraft não traz tabela própria. As linhas são salvas na peça.

- Uma dobra usa as linhas da sua própria espessura e raio. Entre dois ângulos da tabela, o valor é obtido em linha reta.
- Uma dobra sem linha (outro raio, ou um ângulo fora das linhas) usa o fator K. O recurso e a planificação dizem isso.
- Uma dedução não pode ser dada para 180° ou mais. Use uma tolerância ou um fator K ali.

## Aba de aresta

1. Clique em uma aresta da chapa: uma aresta reta ou circular, em uma face da chapa (a plana, a perna de uma aba, ou a perna de uma aba base dobrada).
2. Escolha {{ui:Aba de aresta}}. Sem aresta escolhida, o PartCraft espera que você clique em uma; Esc cancela.

- **Ângulo (°)** de 1 a 180. **Comprimento (mm)** é a perna reta depois da dobra.
- **Dobrar para o outro lado** dobra a partir da outra face.
- **Deslocamento no início** e **Deslocamento no fim** encurtam uma aba reta a partir de cada extremidade da aresta. **Alívio de dobra** corta uma ranhura ao lado de uma extremidade deslocada; sua profundidade é o raio de dobra mais a espessura.

### Em uma aresta curva

Uma aba em uma aresta circular (em volta de um disco, de uma extremidade arredondada ou de um furo) percorre a aresta inteira. O metal não pode dobrar ao longo de uma curva sem esticar ou encolher, então sua planificação é **uma estimativa** medida radialmente com a mesma tolerância de dobra. O PartCraft informa isso no recurso e sob a planificação. Corte uma peça de teste antes de cortar muitas.

## Aba em meia-esquadria

Escolha duas ou mais arestas que se unem em uma mesma face (Shift+clique, ou clique uma após a outra depois de escolher {{ui:Aba em meia-esquadria}}), e defina o ângulo, o comprimento e a **folga**. As extremidades são cortadas **perpendiculares à chapa**, como um corte a laser faria em uma peça plana: em um canto externo as abas se fecham pelas faces internas e um pequeno V permanece aberto por fora. Em um canto interno, as duas abas também dividem um quadrado da peça, então cada uma para na sua diagonal.

## Aba de contorno

Desenhe a seção como **uma cadeia aberta de linhas** em um esboço: X sai da aresta, Y vai para a face em que você escolheu a aresta, e a cadeia começa perto da origem do esboço. Escolha uma aresta e escolha {{ui:Aba de contorno}}. Cada canto vira uma dobra. A **primeira linha é medida a partir do fim da sua dobra** (como o Comprimento de uma aba de aresta); cada canto seguinte é medido até o canto vivo, como em uma aba base dobrada.

## Bainha

Escolha uma aresta reta e escolha {{ui:Bainha}}:

- **Fechada**: dobrada plana para trás. A planificação usa um raio de 0; o sólido mantém uma folga de 2 % da espessura para que as duas camadas fiquem separadas.
- **Aberta**: 180° com a folga que você definir entre as camadas.
- **Em gota**: além de 180° com o seu raio, com uma perna voltando; uma perna que entraria na chapa é recusada, com o maior comprimento que cabe.
- **Enrolada**: um rolo com o seu raio e ângulo, sem perna.

## Dobra esboçada e degrau

Desenhe **uma linha** em um esboço em uma face da chapa, depois escolha {{ui:Dobra esboçada}} ou {{ui:Degrau}}.

- Uma **dobra esboçada** tem a linha desenhada no meio e atravessa toda a parte plana. O lado longe do que a segura gira (na primeira placa, o lado menor). {{ui:Mover o outro lado}} troca os lados. As abas do lado que gira vão junto. O metal é mantido, então o contorno plano não muda.
- Um **degrau** são duas dobras: a primeira começa na linha, a segunda volta. **Deslocamento** é medido de uma face antes do degrau até a mesma face depois dele, e deve ser pelo menos (2 × raio + espessura) × (1 − cos ângulo).

A chapa deve ter lados retos em toda a largura de uma dobra. Um furo ou entalhe dentro dela é recusado: corte-o depois da dobra, ou mova a linha.

## Fechamento de canto

Com duas **abas de aresta de 90°** em arestas perpendiculares entre si, escolha {{ui:Fechamento de canto}}: a primeira cobre a segunda, a segunda cobre a primeira, ou ambas param onde as faces internas se encontram. Só as pernas são alongadas, então uma pequena abertura permanece na base do canto. Para outros cantos, use uma aba em meia-esquadria.

## Converter um sólido fino

Para um sólido feito de outra forma (um L extrudado, um suporte escavado, uma peça de um arquivo): clique na face plana de onde quer ver a planificação e escolha {{ui:Converter em chapa metálica}}. O sólido deve ter **uma espessura só**, feito de faces planas e dobras. O PartCraft encontra a espessura e as dobras; o próprio sólido não é alterado.

- Uma dobra arredondada é desdobrada com o seu próprio raio interno.
- Um canto **vivo** continua vivo no sólido; a planificação o trata como uma dobra com o raio do painel.
- Uma forma que se fecha sobre si mesma (um tubo, uma caixa com todos os lados unidos) não pode ser planificada: corte uma ranhura ao longo de um canto antes.

Depois de converter, você pode adicionar abas e bainhas a ela.

## Planifique

Todo painel de chapa termina com **Planificação**. Pressione {{ui:Planificar}}:

- Uma pré-visualização mostra a peça bruta, com a linha central de cada dobra tracejada (um arco para uma aba curva).
- **Tamanho** e **Área** são os da peça bruta.
- Cada dobra é listada com sua direção (**para cima** ou **para baixo**), ângulo, raio interno, tolerância e, abaixo de 180°, dedução.

Uma dobra adiciona sua **tolerância de dobra** à planificação: ângulo (em radianos) × (raio interno + fator K × espessura), ou o valor da sua tabela. Assim, uma dobra de 90° em uma chapa de 2 mm, com raio de 2 mm e fator K 0,44, adiciona 4,524 mm.

Furos, cortes e alívios aparecem na planificação onde quer que estejam, incluindo abas e bases dobradas. Furos redondos perpendiculares à chapa continuam círculos verdadeiros. Um furo ou corte **através de uma dobra** aparece como muitos trechos retos curtos, próximos da curva verdadeira mas não exatos.

Se as peças planas ficarem sobrepostas, a planificação informa: aquela peça bruta não pode ser cortada como uma única peça.

{{ui:Salvar DXF}} e {{ui:Salvar DXF 2000}} salvam a planificação em milímetros: o contorno na camada **OUTLINE**, as linhas de dobra na **BEND** (tracejadas) e uma anotação como "UP 90° R2" na **BEND_NOTES**. {{ui:Encaixar em chapas…}} dispõe várias (veja [Encaixar peças planas em chapas](topic:nest-flat-parts)). Um desenho pode mostrar a planificação como uma vista (veja [Desenhos](topic:drawing-pdf)).

:::note
Confira o fator K ou a tabela de dobras com a sua oficina antes de cortar: o comprimento da planificação depende deles, e eles variam com o material, a espessura e a ferramenta.
:::

## Ainda não implementado

Ferramentas de conformação (persianas, amassados), dobras em loft, abas adicionadas à perna de uma aba curva, bainhas em arestas curvas, formas de alívio que não sejam retangulares, e desdobrar uma dobra selecionada na vista 3D.

## Mensagens

- **A chapa metálica precisa de uma aba base antes dela**: mova o recurso para baixo de uma aba base, ou converta um sólido antes.
- **Essa aresta não está em uma parte plana da chapa**: escolha uma aresta de uma face da chapa. Um sólido feito de outra forma precisa primeiro de Converter em chapa metálica.
- **A chapa deve ter lados retos em toda a dobra**: um furo, entalhe ou canto cai dentro da dobra.
- **Nenhuma face está atrás da escolhida** ou **espessa demais para ser tomada como chapa**: escolha uma das faces grandes de um sólido fino.
- **A tabela de dobras não tem linha para…**: essa dobra usa o fator K.
