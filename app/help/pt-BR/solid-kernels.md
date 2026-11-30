---
title: O kernel de malha
summary: Esta versão do PartCraft constrói cada peça com um kernel de malha que roda no seu navegador. O que isso significa para faces redondas, volumes e arquivos, como saber que está funcionando, e quais recursos esperam por um kernel exato.
keywords: kernel, malha, variedade, exato, b-rep, facetado, curvas, opencascade, occt, arredondamento precisa de exato, não implementado, offline, webassembly
from: 50bf54a3
---

Um kernel geométrico é o motor que transforma o seu histórico em um sólido. Esta versão do PartCraft tem um: o **kernel de malha** (manifold-3d). Ele roda no seu computador como um pequeno programa WebAssembly e está pronto um momento depois que o aplicativo abre. Nada sobre a sua peça é enviado a lugar nenhum.

| | Kernel de malha |
|---|---|
| Formas redondas | Facetas planas. **Curvas** no painel da peça define quão finas |
| Volumes e áreas | Do sólido facetado, um pouco baixos em peças redondas |
| Esboços, extrusão, corte, revolução, furos, padrões, espelho, planos de referência | Sim |
| Arredondamento e Chanfro | Em arestas retas entre faces planas; arredondamentos que se encontram são chanfrados em meia-esquadria |
| Casca e Saída | A casca abre faces planas (espessura de parede exata); a Saída inclina faces planas |
| Exportações | STL, 3MF, STEP (exato: faces redondas gravadas em suas superfícies verdadeiras; ou facetado), PDF de desenho e DXF |
| Vistas do desenho | Desenhadas a partir das facetas, incluindo as vistas de corte |
| Faces e arestas | Nomeadas e conhecidas por tipo (plana, cilindro, cone, esfera, toro; reta, círculo), obtidas dos esboços: os ambientes Simulação, Generativo e Fabricação, Medir, a escolha e a tabela de furos as utilizam |

O chip perto do canto direito da barra de status diz **Kernel de malha** enquanto constrói a sua peça.

## O que espera por um kernel exato

Um kernel exato (B-rep) mantém círculos, cilindros e cones verdadeiros, e arredondamentos suaves em qualquer aresta; varreduras, lofts, superfícies, nervuras, vários corpos e a importação STEP com faces curvas mantidas exatas são construídos sobre ele. (A exportação STEP exata não espera por ele: o kernel de malha conhece a superfície verdadeira de cada face a partir do esboço, e a exportação as grava.) Versões de laboratório anteriores do PartCraft usavam o OpenCascade para isso. A licença dele (a LGPL) não se encaixa nesta versão, em que todos os aplicativos são Apache-2.0 e usam somente bibliotecas de licença permissiva, então ele não está incluído. Nada aqui tem data.

Até lá, esses recursos dizem **Ainda não implementado** quando você os escolhe: a barra de status dá o motivo, e as dicas das ferramentas terminam com "ainda não implementado (precisa de um kernel exato)". [O que ainda não foi implementado](topic:not-built-yet) lista cada um, com o que fazer em vez disso.

Uma peça feita com eles em uma versão anterior ainda abre. Esses recursos permanecem no histórico marcados como não implementados (passe o mouse sobre um para ver o motivo), o restante da peça é construído, e salvar os mantém inalterados.

## Faces redondas e Curvas

O kernel de malha desenha um círculo como um polígono. **Curvas** no painel da peça define quantos lados uma circunferência completa recebe; mais lados ficam mais suaves e medem mais perto do valor verdadeiro, e levam mais tempo para construir. Volumes, áreas e distâncias obtidos com {{ui:Medir}} são desse sólido facetado: para um furo ou uma saliência, são um pouco menores que os da forma redonda.

## Online e offline

O kernel de malha faz parte do próprio download do aplicativo. Para trabalhar sem conexão, salve o PartCraft para uso offline enquanto estiver online: escolha {{ui:Salvar para uso offline}} na barra do aplicativo e aguarde até dizer **Pronto para offline**. Detalhes: [Trabalhar offline](common:offline).
