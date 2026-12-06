---
title: Verificar saída para moldagem e fundição
summary: Colora a peça pelo seu ângulo de saída em relação à direção de puxada de um molde, mostra quais faces desmoldam, quais precisam de mais saída e quais desmoldam pela outra metade, com a parcela da área de cada uma.
keywords: análise de saída, saída, conicidade, molde, moldagem, moldagem por injeção, fundição sob pressão, direção de puxada, linha de partição, contrassalientes, desmoldagem, verificar saída
from: 32c57f0f
---

Peças feitas em molde, matriz ou fundição em areia precisam de **saída**: paredes levemente inclinadas para que a peça deslize para fora. **{{ui:Análise de ângulo de saída}}** colore cada face conforme o quanto ela se inclina em relação à direção em que o molde abre (a **puxada**).

## Ativar

1. Abra a aba {{ui:Avaliar}} e clique em {{ui:Análise de ângulo de saída}} no grupo Inspecionar. (No layout clássico, abra {{ui:Vistas}} e escolha-a.)
2. Defina **Puxada**: a direção em que o molde abre, ao longo de X, Y ou Z em qualquer sentido, ou **Perpendicular a uma face selecionada**: pressione {{ui:Selecionar uma face}} e clique em uma face plana da peça.
3. Defina **Saída mínima**, em graus: a menor inclinação que o seu processo precisa (muitas vezes de 1° a 3°).

A peça é colorida:

| Cor | Significa |
|---|---|
| Verde: **Saída positiva** | Inclinada na direção da puxada por pelo menos o mínimo: desmolda desta metade do molde |
| Ocre: **Precisa de saída** | Dentro do mínimo nos dois sentidos, como uma parede vertical: adicione saída aqui |
| Vermelho: **Saída negativa** | Inclinada para longe da puxada por pelo menos o mínimo: desmolda pela outra metade do molde, ou é um contrassalientes se a peça tiver de sair de uma só metade |

A parcela da área superficial da peça de cada classe é mostrada ao lado dela. **Inverter a puxada** olha a partir da outra metade do molde: verde e vermelho trocam de lugar.

Faces curvas são avaliadas ponto a ponto, então um cilindro deitado sobre a puxada mostra uma faixa que precisa de saída ao longo das suas laterais.

As cores acompanham a peça conforme você a altera. {{key:Esc}} ou {{ui:Fechar}} desliga a análise; nada é salvo na peça.

:::tip
Para adicionar saída, use o recurso {{ui:Saída}} nas faces ocre (veja [Varredura, loft e ângulo de saída](topic:sweep-loft-draft)) e depois verifique de novo.
:::
