---
title: Lista de peças, vistas explodidas e movimento manual de peças
summary: Dê às peças da montagem um número, uma descrição e um material, leia e baixe a lista de materiais, crie vistas explodidas com etapas ou automaticamente, mova à mão as peças que não estão unidas, defina limites de junta e exporte a montagem inteira como STL, 3MF ou lista de materiais.
keywords: lista de materiais, lista de peças, número da peça, material, densidade, csv, vista explodida, explodir, recolher, linhas de rastro, mover peça, arrastar, manipulador, transladar, girar, limites de junta, exportar montagem, etapa de montagem, desenho de montagem, balões
from: a59001ac
---

Estas ferramentas ficam no painel direito de uma montagem (veja [Montar uma montagem](topic:build-assembly)).

## Propriedades da peça

Selecione uma peça na lista à esquerda. Em **Propriedades da peça**, defina:

- **Número da peça** (até 40 caracteres) e **Descrição** (até 200).
- **Material**: um material comum com a sua densidade, ou **{{ui:Densidade personalizada…}}** para digitar uma densidade em g/cm³. O painel então mostra a massa da peça.

As propriedades pertencem à peça, então todas as cópias dela as compartilham. Elas são salvas no arquivo da montagem.

## Lista de materiais

Sem nada selecionado ({{key:Esc}}), o painel mostra a **Lista de materiais**: uma linha por peça, com o número do item, a quantidade (quantas cópias), o número da peça, o nome, o material e a massa. Os números dos itens seguem a ordem em que as peças aparecem pela primeira vez na lista. As massas usam o volume de cada peça (do sólido facetado que o kernel de malha constrói, um pouco baixo em peças redondas) e o seu material; uma peça sem material não tem massa, e então não há total.

Com [submontagens](topic:build-assembly) na montagem, **Lista** oferece três formas: **Somente peças (cada peça)** (cada peça uma vez, onde quer que esteja), **Nível superior** (as peças da própria montagem e uma linha para cada submontagem diferente, com a sua quantidade) e **Recuada** (cada submontagem seguida do que uma delas contém, numerada 2.1, 2.2 …). A massa de uma submontagem é a soma das suas peças e só aparece quando todas têm material.

{{ui:Baixar CSV}} salva a lista mostrada como arquivo CSV (também em **{{ui:Exportar}} › Lista de materiais (CSV)**). Ele abre em qualquer planilha; texto que começa com = ou + recebe um apóstrofo à frente, para que a planilha não o execute como fórmula.

## Vistas explodidas

Uma vista explodida separa as peças para ilustrações. Ela nunca altera as juntas nem a posição real das peças: salvar, verificar colisões e exportar usam as posições reais.

1. Sem nada selecionado, escolha {{ui:Nova vista}} em **{{ui:Vistas}} explodidas**.
2. Em **{{ui:Adicionar etapa}}**, marque as peças que a etapa move, escolha uma **Direção** (+X … −Z, a normal de uma face que você clicar, ou **Arrastar uma seta na vista**) e uma **Distância**, depois {{ui:Adicionar etapa}}. Com **Arrastar**, arraste a seta e solte: a etapa assume a direção e a distância que você arrastou.
3. Adicione mais etapas. Elas são executadas uma após a outra.
4. Arraste o controle deslizante entre **Montada** e **Explodida** para animar a vista. Linhas de rastro tracejadas vão da posição de repouso de cada peça até onde ela está agora.

{{ui:Auto (radial)}} afasta cada peça, exceto a peça fixa, do centro da montagem. {{ui:Auto (juntas)}} afasta cada peça unida (junto com tudo o que estiver unido abaixo dela) ao longo da normal da face da sua junta. Você pode manter várias vistas nomeadas; escolha uma em **{{ui:Exibir}}**, ou **Montada** para devolver as peças às posições originais. As vistas são salvas no arquivo da montagem.

## Mover uma peça manualmente

Só uma peça sem junta com a peça fixa pode ser movida à mão (a peça fixa fica parada; as juntas posicionam o restante). Selecione-a e, em **Mover manualmente**:

- Digite **ΔX, ΔY, ΔZ** e escolha {{ui:Mover}}, ou escolha um eixo e um **Ângulo** e {{ui:Girar}} (em torno do centro da peça).
- {{ui:Arrastar para mover}} mostra setas na peça: arraste uma seta para mover ao longo desse eixo, ou um quadrado para mover em um plano. {{ui:Arrastar para girar}} mostra anéis para girá-la. Cada arrasto é uma etapa de desfazer. {{key:Esc}} oculta as setas.

## Limites da junta

Selecione uma junta que se move e, em **Limites**, marque **Manter … entre os limites** para qualquer um dos seus valores; depois defina o **Mínimo** e o **Máximo**. Cada valor fica contido nos seus próprios limites, o seu controle deslizante cobre apenas essa faixa, e **Verificar o movimento quanto a colisões** varre somente entre eles. Uma junta cilíndrica pode limitar o seu ângulo, o seu deslocamento ou ambos. Ao mudar o tipo da junta, os limites de valores que o novo tipo não tem são removidos.

## Exportar a montagem inteira

Em uma montagem, o menu **{{ui:Exportar}}** grava a montagem inteira, com cada peça onde ela está posicionada:

- **Desenho (PDF)** abre a {{ui:Folha de desenho}} da montagem e a salva: [Desenhos de montagem, balões, lista de peças e revisões](topic:assembly-drawing). {{ui:Folha de desenho}}, na barra de ferramentas e abaixo da lista de materiais, a abre para trabalhar nela.
- **STEP AP242 / AP214** ainda não estão implementados nesta versão: precisam de um kernel exato, por isso estão acinzentados. Exporte o STEP (sólido exato) de cada peça a partir da própria peça.
- **STL**: uma malha com todas as peças. **3MF**: cada peça uma vez, posicionada uma vez por cópia.
- Para imprimir as peças, cada uma deitada na mesa, use {{ui:Exportar}} › {{ui:Peças para impressão (montagem na mesa)…}}: veja [Imprimir as peças de uma montagem](topic:print-assembly-parts).
- **Lista de materiais (CSV)**.
- **Descrição de robô (URDF, MJCF, SDF)**: veja [Exportar uma montagem como descrição de robô](topic:export-robot).

## Limites

- O STEP da montagem ainda não está implementado nesta versão (precisa de um kernel exato).
- Uma vista explodida é uma imagem: na tela e na vista isométrica do [desenho de montagem](topic:assembly-drawing).
