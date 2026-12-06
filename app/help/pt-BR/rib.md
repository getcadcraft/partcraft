---
title: Nervuras e chapas de ligação
summary: Reforce uma peça com uma nervura desenhada como uma linha: ela preenche o espaço da linha até as paredes, com uma espessura definida através do plano do esboço, do lado que você escolher.
keywords: nervura, chapa de ligação, teia, reforço, travessa, suporte, cantoneira, apoio de canto, parede fina, reforçar
from: 39727a81
---

:::note
**Nervuras precisam do complemento Exact Solids.** Ative-o no menu de kernel da barra de status. O kernel padrão não mantém paredes exatas; com ele, a linha Nervura diz "precisa de Exact Solids" e a nervura é deixada de fora; o restante da peça continua sendo construído.
:::

Uma **nervura** (ou chapa de ligação) é uma parede fina que enrijece uma peça, como o triângulo dentro do canto de uma cantoneira em L. Você desenha apenas a sua borda livre: o PartCraft preenche o espaço entre essa linha e as paredes. Precisa de **Exact Solids** (veja [O kernel de malha](topic:solid-kernels)) e de uma peça com um corpo.

## Adicionar uma nervura

1. Crie um plano no meio do lugar onde a nervura vai (para uma cantoneira em L de 40 de profundidade, um plano 20 à frente do seu esboço: veja [Planos, eixos e pontos de referência](topic:reference-geometry)).
2. Esboce nele **uma linha** de parede a parede, ou algumas linhas ponta a ponta para uma borda de nervura dobrada. A linha pode parar antes das paredes: as extremidades são prolongadas até encontrá-las.
3. Selecione o esboço e escolha {{ui:Mais}} › {{ui:Nervura}}.

A nervura preenche a partir da linha até as paredes, do lado em direção ao meio da peça, então uma chapa de ligação cai no canto interno. Se esse lado estiver aberto e o outro fechado, o PartCraft o inverte para você e informa isso.

## Configurações

- **Espessura (mm)** é a espessura da nervura através do plano do esboço. Pode ser controlada por um parâmetro.
- **Espessura** (a opção abaixo dela): **Centralizada no plano do esboço**, **Na frente do plano** (ao longo da sua normal) ou **Atrás do plano**.
- **Inverter** preenche o outro lado da linha.

## Mensagens

- **Deste lado, a borda da nervura nunca encontra o corpo** — nada fecha o espaço desse lado: marque ou desmarque **Inverter**, ou mova a linha para que haja paredes que a limitem.
- **Uma nervura precisa de uma cadeia aberta de linhas no seu esboço** — o esboço tem uma forma fechada, um arco ou uma spline, ou linhas que não se unem ponta a ponta.
- **A borda da nervura passa por dentro do corpo ali** — a linha está dentro do sólido; desenhe-a no espaço aberto entre as paredes.
