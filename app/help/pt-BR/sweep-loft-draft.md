---
title: Varredura, loft e saída
summary: Varra um perfil fechado ao longo de um caminho de curvas de esboço ou de arestas do modelo, faça um loft através de seções em planos diferentes e acrescente saída às faces; com as opções, os resultados exatos e as mensagens.
keywords: varredura, boss varrido, corte varrido, tubo, caminho, loft, boss de loft, seções de mistura, reglado, saída, ângulo de saída, faces cônicas, plano neutro, direção de puxada, moldagem
from: 7982963e
---

:::note
**Nesta versão** varredura e loft ainda não estão implementados: precisam de um kernel de geometria exato, que esta versão do PartCraft não tem. [O que ainda não está implementado](topic:not-built-yet) diz o que fazer no lugar; as seções de Varredura e Loft descrevem esses recursos como funcionam com um kernel exato. **Saída funciona** em faces planas: o kernel de malha a constrói, com o mesmo resultado que um kernel exato daria.
:::

Os três estão no menu {{ui:Mais}} do grupo Recursos (veja [O kernel de malha](topic:solid-kernels)). Cada um pode unir material, cortá-lo, manter só a sobreposição ({{ui:Interseção}}) ou criar um {{ui:Novo corpo}} (varredura e loft: **{{ui:Operação}}** no painel).

## Varredura

Uma varredura move um perfil fechado ao longo de um caminho: tubos, alças, trilhos. (Molas de arame são uma [Bobina](topic:helix-and-coil): uma varredura ainda não consegue seguir uma hélice.)

1. Desenhe o **caminho** em um esboço: linhas e arcos unidos ponta a ponta (ou use arestas do modelo, abaixo).
2. Desenhe o **perfil** em outro esboço cujo plano passa por uma extremidade do caminho, por exemplo um círculo no plano superior, no início de um caminho desenhado no plano frontal.
3. Selecione o esboço do perfil e escolha {{ui:Mais}}, depois {{ui:Varredura}}. O esboço de outro tipo mais recente se torna o caminho.

No painel:

| Configuração | O que faz |
|---|---|
| **Caminho** | Marque os esboços que formam o caminho (vários esboços se unem ponta a ponta em um caminho 3D); **Selecionar arestas do modelo** acrescenta arestas da peça |
| **Orientação** | Seguir o caminho (padrão), Frenet, Fixa (as seções permanecem paralelas ao perfil), Manter uma direção, Ao longo de uma curva-guia |
| **Escala final** | O perfil cresce ou diminui linearmente até esse tamanho no fim (1 = constante) |

Cantos vivos no caminho são cortados em meia-esquadria. Um círculo de raio 5 varrido ao longo de uma linha de 100 mm é um cilindro de exatamente 2500π mm³; ao longo de um quarto de arco de raio 50, um quarto de toro de 625π² mm³.

## Loft

Um loft mistura através de duas ou mais seções em planos diferentes.

1. Desenhe cada seção no seu próprio esboço (um laço fechado cada), sobre planos base, planos de referência (veja [Planos, eixos e pontos de referência](topic:reference-geometry)) ou faces.
2. Escolha {{ui:Mais}}, depois {{ui:Loft}}. Cada esboço de um só laço ainda não usado se torna uma seção, na ordem do histórico.

O painel lista as seções em ordem (**{{ui:Subir}}** reordena, **{{ui:Remover}} tira uma**); **Adicionar um esboço** acrescenta outro, **{{ui:Selecionar uma face}}** acrescenta uma face plana da peça. **Reglado** cria faces planas entre as seções em vez de uma mistura suave. Entre dois quadrados, ambos são o mesmo tronco de pirâmide (um quadrado de 40 mm para um quadrado de 20 mm ao longo de 30 mm: exatamente 28000 mm³).

Seções com números diferentes de lados (um quadrado para um triângulo) são casadas pelo OpenCascade, que pode torcer as faces laterais; o recurso avisa você. Desenhe as seções com o mesmo número de lados, começando por cantos correspondentes, para o resultado mais limpo.

### Trilhos-guia

Trilhos-guia são curvas que os lados do loft devem seguir da primeira seção até a última, para um abaulamento, uma cintura ou um alargamento que você desenha por conta própria.

1. Desenhe dois ou mais trilhos: curvas abertas (linhas, arcos, splines) que vão da primeira seção até a última e cruzam cada seção uma vez. Um esboço pode conter vários trilhos: cada cadeia separada nele é um trilho próprio. Desenhe um trilho de modo que ele realmente encontre cada seção: encaixe as suas extremidades nos pontos das seções.
2. No painel do Loft, em **Trilhos-guia**, marque os esboços que contêm os trilhos, ou clique em {{ui:Selecionar arestas do modelo como trilhos}} e clique em arestas da peça (Esc termina).

Com trilhos, o loft é uma superfície de Gordon através das seções e dos trilhos (veja [Superfícies através de uma rede de curvas](topic:gordon-surfaces)), fechada com tampas planas nas duas extremidades para formar um sólido. O painel diz o quão de perto ela segue os trilhos. Então toda seção precisa ser um esboço (um ponto ou uma face não pode receber um trilho), e **Reglado** não se aplica. Um trilho que passa a mais de 0,01 mm de uma seção é recusado, com a folga informada.

Verificado: dois círculos (20 mm e 10 mm de diâmetro, separados por 40 mm) com quatro trilhos retos dão o volume do tronco de cone com uma diferença de 0,000002 %; arcos que abaulam 5 mm dão um barril que segue cada trilho dentro de 0,00001 mm.

## Saída

A saída inclina faces para que uma peça saia de um molde.

1. Escolha {{ui:Mais}}, depois {{ui:Saída}} (ou segure {{key:Shift}} e clique nas faces antes). Sem nada escolhido você está no modo de seleção: clique em cada face a inclinar e depois em {{ui:Concluir}}.
2. Defina o **Ângulo (°)**, o **Plano neutro** (onde as faces mantêm o seu tamanho) e a **Direção de puxada** (a normal do plano neutro, por padrão).

Um ângulo positivo inclina a face para dentro ao longo da puxada e remove material; um negativo o acrescenta. O plano neutro começa como o Plano Superior. Nesta versão só faces planas podem receber saída: um cilindro, um cone ou uma face de forma livre diz "Saída: nesta versão somente faces planas (o kernel de malha a constrói)." As quatro laterais de um bloco de 100 × 100 × 50 com saída de 5° em torno da sua base viram um tronco de exatamente h/3·(a² + b² + ab), com b = a − 2h·tan 5°.

## Mensagens

| Mensagem | O que fazer |
|---|---|
| "O plano do perfil precisa passar por uma extremidade do caminho …" | Mova o esboço do perfil para o início (ou o fim) do caminho |
| "O caminho tem uma folga: as suas curvas não se unem ponta a ponta …" | Una as curvas do caminho; em esboços separados as suas extremidades precisam se encontrar exatamente |
| "Uma seção de loft precisa de exatamente um laço fechado" | Divida o esboço, ou remova o laço extra |
| "… não pode receber saída em torno deste plano neutro …" | A face é paralela ao plano neutro ou não o encontra |
| "Saída: nesta versão somente faces planas (o kernel de malha a constrói)." | Uma face escolhida é curva. Remova-a; aplique saída só em faces planas |

:::note
Ainda não implementado: varreduras com torção, varreduras de paredes finas e de superfície, trilhos-guia de loft e tangência final, saída em cilindros, cones e faces de forma livre.
:::
