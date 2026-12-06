---
title: Recursos de matriz e espelhamento
summary: Repita recursos em fileira com Linear, em volta de um eixo com Circular, e copie recursos ou o corpo inteiro através de um plano com Espelhar.
keywords: pular cópias, suprimir instância, deixar de fora uma cópia, matriz, matriz linear, matriz circular, matriz polar, array, espelho, simétrico, copiar recursos, círculo de furos, semente, espelhar corpo
from: 1f71963f
---

Matrizes e espelhamentos copiam recursos que você já construiu. As cópias fazem parte do histórico: altere o original e as cópias o acompanham.

O que é copiado é o que o recurso faz: uma matriz de saliência adiciona material, e uma matriz de corte ou de furo o remove. Matrizes podem ser copiadas em matriz e espelhadas de novo. Um sólido STEP importado também pode ser copiado; arredondamentos, chanfros e cascas não.

## Matriz linear

1. Selecione o recurso a copiar no histórico (por exemplo, um Furo ou um Recorte). Sem nada selecionado, o último recurso sólido é usado.
2. Escolha {{ui:Linear}}. Três cópias aparecem a 20 mm uma da outra, ao longo de X.
3. No painel direito, defina:

| Configuração | O que faz | Padrão |
|---|---|---|
| **Recursos a copiar** | Marque cada recurso a copiar. Apenas recursos acima da matriz são listados | O recurso selecionado |
| **Direção** | Eixo X, eixo Y, eixo Z, uma linha ou linha de centro de qualquer esboço anterior, o eixo de uma revolução, ou uma aresta escolhida | Eixo X |
| **Espaçamento (mm)** | Distância entre vizinhos | 20 |
| **Contagem** | Número total, **incluindo o original** (1 a 1000) | 3 |
| **Inverter direção** | As cópias vão no sentido contrário | Desligado |

### Usar uma aresta como direção

1. Clique em uma aresta reta da peça na vista. O painel direito diz **Aresta** e mostra o comprimento dela.
2. Escolha {{ui:Linear}}: a matriz segue essa aresta.

Ou selecione a matriz, escolha uma aresta e escolha "Picked edge (use the one picked now)" em **Direção**. Uma aresta escolhida fica fixa no espaço: não acompanha mudanças posteriores. Uma linha de esboço acompanha o seu esboço.

## Uma segunda direção (uma grade)

Uma matriz linear também pode se repetir em uma segunda direção. No painel dela, dê a **Segunda direção: cópias** um número acima de 1 (1 significa nenhuma). Depois escolha a **Segunda direção** (as opções da primeira direção) e o seu **espaçamento**; um espaçamento negativo vai no sentido contrário. Uma grade de 3 x 2 tem seis posições, incluindo o original. As cópias são numeradas ao longo da primeira direção e depois ao longo da segunda: a cópia 4 de uma grade 3 x 2 é a primeira da segunda fileira, e a lista de pulos abaixo usa esses números. Funciona igual no kernel padrão e no Exact Solids; com **Copiar corpos** ligado (Exact Solids), cada posição é um novo corpo. Uma matriz com segunda direção é salva como versão de arquivo 8, então um PartCraft mais antigo informa isso em vez de construir uma só fileira; uma matriz sem ela não muda.

## Matriz circular

1. Selecione o recurso a copiar (por exemplo, um furo perto da borda de um disco).
2. Escolha {{ui:Circular}}. Seis cópias aparecem igualmente espaçadas em volta.
3. Defina:

| Configuração | O que faz | Padrão |
|---|---|---|
| **Recursos a copiar** | Como em Linear | O recurso selecionado |
| **Eixo** | Eixo X, Y ou Z, uma linha de esboço, o eixo de uma revolução, ou uma aresta escolhida | O eixo da última revolução, se houver, senão o eixo Y |
| **Ângulo (°)** | 360 espaça as cópias igualmente em volta. Menos as espalha por esse ângulo, a primeira e a última nas extremidades | 360 |
| **Contagem** | Número total, incluindo o original | 6 |
| **Inverter direção** | Gira no sentido contrário | Desligado |

Os eixos do mundo passam pela origem. Para um disco não centralizado na origem, use uma linha de centro de esboço ou o eixo de uma revolução.

### Exemplo: os oito furos de parafuso de uma flange

1. Faça uma revolução da flange (veja [Revolver uma peça torneada](topic:revolve)) em torno do eixo Y.
2. Esboce na face superior plana da flange, coloque um ponto no círculo de furos e faça um Furo.
3. Com o Furo selecionado, escolha {{ui:Circular}}. O eixo já é "Axis of Revolve1".
4. Defina a **Contagem** como `8`.

## Pular cópias isoladas

Uma matriz Linear ou Circular pode deixar de fora algumas das suas cópias, por exemplo um círculo de furos com um furo faltando. Selecione a matriz no histórico; o painel direito tem um grupo **Pular cópias**. As cópias são numeradas a partir de 1: a cópia 1 é a primeira cópia depois do original, e a última cópia é **Contagem** menos 1. O original é o próprio recurso e não pode ser pulado: desligue esse recurso.

Há três maneiras de chegar à mesma lista:

- **Digite os números** na caixa **Pular cópias**: `2, 4-6` pula as cópias 2, 4, 5 e 6. Apague a caixa para trazer todas as cópias de volta. Algo que não seja número ou intervalo é recusado, e a mensagem informa isso.
- **Marque uma cópia** na lista abaixo (**Cópia 1**, **Cópia 2** …). Marcado significa pulado. A lista é mostrada para matrizes de até 61 cópias; para mais, digite os números.
- **Clique nas cópias na vista**: clique no botão, depois clique em uma cópia na vista 3D. Essa cópia é pulada, e a página informa qual. Clicar no original, ou em algo que não seja uma cópia desta matriz, não muda nada e informa isso. Clique no botão de novo para parar. Para trazer uma cópia de volta, desmarque-a na lista.

O que acontece quando você edita a matriz:

- **Espaçamento, ângulo, direção e inversão**: os números permanecem os mesmos. A cópia 3 continua sendo a cópia 3, no seu novo lugar, e uma cópia pulada deixa uma lacuna.
- **Contagem menor**: a lista é mantida no arquivo, mas apenas os números abaixo da nova contagem atuam. O painel diz "Kept for later, beyond the count" para as demais. Aumente a contagem de novo e as mesmas cópias são puladas de novo.
- **Desfazer** traz de volta a lista anterior, como qualquer outra alteração.

A lista de pulos funciona igual no kernel de malha e no Exact Solids, e é mantida no arquivo da peça. Uma peça com lista de pulos precisa do PartCraft 0.13 ou mais recente: uma versão anterior recusa o arquivo em vez de construir cada cópia. Uma macro do SolidWorks feita a partir da peça ainda constrói a matriz inteira (o relatório da macro informa quais cópias o PartCraft pula). Pular cópias de uma matriz por caminho não é construído. (Uma matriz que copia corpos, o que exige Exact Solids, também usa a lista; esse caso ainda não tem verificação.)

## Espelhar

1. Selecione o recurso a espelhar no histórico, ou não selecione nada para espelhar **o corpo inteiro como construído até agora**.
2. Escolha {{ui:Espelhar}}. Ele espelha através do **Plano Direito**.

Para espelhar o corpo inteiro através de uma face da peça, clique antes nessa face plana e depois escolha {{ui:Espelhar}}. (Clicar em uma face limpa a seleção do histórico, então isso sempre espelha o corpo inteiro.)

Configurações no painel direito:

- **Espelhar**: marque **O corpo inteiro (como construído até agora)**, ou desmarque e marque os recursos a copiar.
- **Plano de espelhamento**: Plano Frontal, Plano Superior, Plano Direito, a face que ele usa agora ("Uma face de Extrude1" ou "Um plano fixo"), ou "A face escolhida agora". Para espelhar recursos escolhidos através de uma face: selecione o Espelhar no histórico, clique na face na vista e escolha "A face escolhida agora".

Espelhar o corpo inteiro através de uma face dobra a peça, por exemplo transformando um suporte de meia peça em uma peça inteira.

## Preencher um contorno com células

Para repetir um furo em uma área inteira (um respiro, uma grade, alívio de peso), use {{ui:Grade de células}} em vez de uma matriz de um furo: ela preenche um contorno com células, mantém-nas dentro de uma margem e as corta em uma etapa. Veja [Grade de células](topic:cell-grid).

## Mensagens

- "Build a feature to copy first." ou "Build a solid first." Ainda não há nada sólido a copiar.
- "Choose the features to copy." Todas as caixas **Recursos a copiar** estão vazias.
- "Extrude2 has no solid to copy." Esse recurso falhou ou está suprimido.
- "Fillet1 changes the body's edges or walls; it cannot be copied. …" Arredondamentos, chanfros e cascas não podem ser copiados em matriz ou espelhados; faça a matriz primeiro e depois o arredondamento.
- "There is no body to mirror yet." Ainda não há corpo a espelhar.

:::note
Uma matriz não pode seguir uma curva de esboço (use {{ui:Matriz por caminho}}). Matrizes e espelhos de esboço também ainda não são construídos: desenhe geometria de esboço repetida à mão ou com **Adicionar por coordenadas**.
:::
