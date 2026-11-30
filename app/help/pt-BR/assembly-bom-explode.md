---
title: Lista de peças, vistas explodidas e peças em movimento
summary: Dê às peças da montagem um número, descrição e material, leia e baixe a lista de materiais, faça vistas explodidas com etapas ou automaticamente, mova à mão as peças que não estão unidas, defina limites de juntas e exporte a montagem inteira como STL, 3MF ou lista de materiais.
keywords: lista de materiais, bom, lista de peças, número da peça, material, densidade, csv, vista explodida, explodir, recolher, linhas de trajetória, mover peça, arrastar, gizmo, transladar, girar, limites de junta, exportação de montagem, etapa de montagem, desenho de montagem, balões
from: 9ab601ff
---

Estas ferramentas ficam no painel da direita de uma montagem (veja [Montar uma montagem com juntas](topic:build-assembly)).

## Propriedades da peça

Selecione uma peça na lista à esquerda. Em **Propriedades da peça**, defina:

- **Número da peça** (até 40 caracteres) e **Descrição** (até 200).
- **Material**: um material comum com a sua densidade, ou **Densidade personalizada…** para digitar uma em g/cm³. O painel então mostra a massa da peça.

As propriedades pertencem à peça, portanto todas as cópias dela as compartilham. Elas são salvas no arquivo da montagem.

## Lista de materiais

Com nada selecionado ({{key:Esc}}), o painel mostra a **Lista de materiais**: uma linha por peça, com seu número de item, quantidade (quantas cópias), número da peça, nome, material e massa. Os números de item seguem a ordem em que as peças aparecem pela primeira vez na lista. As massas usam o volume de cada peça (do sólido facetado que o kernel de malha constrói, um pouco baixo em peças redondas) e o seu material; uma peça sem material não tem massa e, então, não há total.

Com [subconjuntos](topic:build-assembly) na montagem, **Lista** oferece três formas: **Somente peças (cada peça)** (cada peça uma vez, onde quer que esteja), **Nível superior** (as peças da própria montagem, e uma linha para cada subconjunto diferente com sua quantidade) e **Recuada** (cada subconjunto seguido do que um deles contém, numerados 2.1, 2.2 …). A massa de um subconjunto é a soma das suas peças e só aparece quando todas têm material.

{{ui:Baixar CSV}} salva a lista mostrada como um arquivo CSV (também **Exportar › Lista de materiais (CSV)**). Ele abre em qualquer planilha; texto que começa com = ou + recebe um apóstrofo à frente para que a planilha não o execute como fórmula.

## Vistas explodidas

Uma vista explodida afasta as peças para ilustrações. Ela nunca altera as juntas nem o lugar real das peças: salvar, verificações de colisão e exportações usam as posições reais.

1. Com nada selecionado, escolha {{ui:Nova vista}} em **Vistas explodidas**.
2. Em **Adicionar uma etapa**, marque as peças que a etapa move, escolha uma **Direção** (+X … −Z, a normal de uma face que você clicar, ou **Arrastar uma seta na vista**) e uma **Distância**, depois {{ui:Adicionar etapa}}. Com **Arrastar**, arraste a seta e solte: a etapa assume a direção e a distância que você arrastou.
3. Adicione mais etapas. Elas são executadas uma após a outra.
4. Arraste o controle deslizante entre **Montada** e **Explodida** para animar a vista. Linhas de trajetória tracejadas vão da posição de repouso de cada peça até onde ela está agora.

{{ui:Automática (radial)}} afasta cada peça, exceto a fixa, do centro da montagem. {{ui:Automática (juntas)}} afasta cada peça unida (com tudo o que está unido abaixo dela) ao longo da normal da face da sua junta. Você pode manter várias vistas nomeadas; escolha uma em **Vista**, ou **Montada** para recolocar as peças. As vistas são salvas no arquivo da montagem.

## Mover uma peça à mão

Somente uma peça sem junta com a peça fixa se move à mão (a peça fixa permanece no lugar; as juntas posicionam as demais). Selecione-a e, em **Mover à mão**:

- Digite **ΔX, ΔY, ΔZ** e escolha {{ui:Mover}}, ou escolha um eixo e um **Ângulo** e {{ui:Girar}} (em torno do meio da peça).
- {{ui:Arrastar para mover}} mostra setas na peça: arraste uma seta para mover ao longo desse eixo, ou um quadrado para mover em um plano. {{ui:Arrastar para girar}} mostra anéis para girá-la. Cada arrasto é uma etapa de {{ui:Desfazer}}. {{key:Esc}} oculta as setas.

## Limites de juntas

Selecione uma junta que se move e, em **Limites**, marque **Manter … entre os limites** para qualquer um dos seus valores, depois defina o **Mínimo** e o **Máximo**. Cada valor é mantido dentro dos seus próprios limites, seu controle deslizante cobre somente essa faixa, e **Verificar o movimento quanto a colisões** percorre somente entre eles. Uma junta cilíndrica pode limitar seu ângulo, seu deslocamento ou ambos. Trocar o tipo da junta remove os limites de valores que o novo tipo não tem.

## Exportar a montagem inteira

Em uma montagem, o menu **Exportar** grava a montagem inteira com cada peça onde ela está posicionada:

- **Desenho (PDF)** abre a folha de desenho da montagem e a salva: [Desenhos de montagem, balões, lista de peças e revisões](topic:assembly-drawing). {{ui:Folha de desenho}}, na barra de ferramentas e abaixo da lista de materiais, a abre para trabalhar nela.
- **STEP AP242 / AP214** ainda não foram implementados nesta versão: precisam de um kernel exato, por isso estão desativados. Exporte o STEP (sólido exato) de cada peça a partir da própria peça.
- **STL**: uma malha com todas as peças. **3MF**: cada peça uma vez, posicionada uma vez por cópia.
- **Lista de materiais (CSV)**.
- **Descrição de robô (URDF, MJCF, SDF)**: veja [Exportar uma montagem como descrição de robô](topic:export-robot).

## Limites

- O STEP da montagem ainda não foi implementado nesta versão (precisa de um kernel exato).
- Uma vista explodida é uma ilustração: na tela e na vista isométrica do [desenho de montagem](topic:assembly-drawing).
