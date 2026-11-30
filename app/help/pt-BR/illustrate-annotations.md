---
title: Anotações que ficam presas
summary: Rótulos, chamadas, setas, medições, formas e imagens. Anotações em uma peça ficam presas a um ponto dela e se movem com a peça quando ela é explodida; o texto pode preencher o número, o nome, o material e a quantidade da peça.
keywords: illustrate, anotação, rótulo, chamada, linha de chamada, seta, seta de giro, medir, cota, raio, ângulo, forma, imagem, campos
from: 8843a504
---

Escolha uma ferramenta na seção {{ui:Anotar}} do painel e clique:

- **Rótulo** e **chamada**: clique em um ponto de uma peça. O texto fica ao lado, com uma linha de chamada até esse ponto; arraste o texto para posicioná-lo. O texto é editado no painel e pode usar campos: `{number}`, `{name}`, `{material}`, `{description}`, `{qty}` e `{item}` (o número do balão) são preenchidos a partir da peça.
- **Setas**: clique em uma face; a seta começa ali e aponta para fora da face. Reta, curva ou uma **seta de giro** em volta da normal da face ("girar aqui"). Seu comprimento, estilo e direção ficam no painel.
- **Medições**: uma distância (dois pontos), um ângulo (três pontos, o canto em segundo) ou um raio (três pontos em uma aresta redonda). O valor é obtido de onde as peças estão montadas, então uma explosão não altera o valor.
- **Formas e imagens**: um retângulo, elipse, linha ou seta presa à imagem (dois cliques), ou uma imagem PNG ou JPEG. {{ui:Imagem renderizada}} pega uma feita no [ambiente Render](topic:render) desde que você abriu a página, e a coloca em um canto da vista ou sobre toda ela, mantendo sua proporção.

As anotações de uma peça se movem com ela quando ela é explodida ou movida em uma vista, e não são desenhadas enquanto ela estiver oculta. Cada vista mostra as anotações na sua lista: o botão de olho no painel mostra ou oculta uma nesta vista; a lixeira a exclui do manual.
