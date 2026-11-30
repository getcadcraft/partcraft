---
title: Exportar para impressão, STEP e DXF
summary: Exporte a peça como STL ou 3MF para impressão 3D, como sólido STEP exato para outros programas de CAD e CAM, e um esboço ou uma face plana como DXF para corte a laser e jato d'água.
keywords: exportar, salvar como, ifc, bim, conjuntos de propriedades, stl, 3mf, impressão 3D, fatiador, step, stp, step exato, b-rep, ap242, ap214, cam, oficina mecânica, fresagem, dxf, laser, jato d'água, cnc, planificação, perfil, malha, facetado
from: 1060a00e
---

Exportações são cópias em outros formatos. Guarde também o arquivo `.partcraft.json`: ele é o único que o PartCraft pode abrir de novo e editar.

Todas as exportações trabalham sobre a peça na tela, em milímetros. Em uma montagem, STL, 3MF, STEP e Desenho (PDF) exportam a montagem inteira: veja [Lista de peças, vistas explodidas e peças em movimento](topic:assembly-bom-explode). Se ainda não há sólido: "Ainda não há sólido para exportar."

## Para impressão 3D: STL ou 3MF

1. Opcional: para superfícies redondas e lisas, clique em um espaço vazio para que nada esteja selecionado e defina **Curvas** como **Fina (128 por volta)** ou **Muito fina (256 por volta)** no painel da direita. STL e 3MF são sempre feitos de triângulos.
2. Escolha {{ui:Exportar}}, depois {{ui:STL, para impressão 3D}} ou {{ui:3MF, para impressão 3D}}.
3. O arquivo é baixado. A barra de status diz, por exemplo, "Exportado Peca1.stl (binário, mm, Z para cima, 1536 triângulos)."

Os dois formatos são **Z para cima**, como impressoras e fatiadores esperam. O próprio mundo do PartCraft é Y para cima, então a exportação gira a peça: o que aponta para cima no PartCraft (perpendicular ao plano Superior) aponta para cima no fatiador, e uma peça esboçada no plano Superior fica deitada na mesa. Ajuste a orientação final no seu fatiador, se precisar.

3MF é um formato mais novo e menor, que os fatiadores leem com as unidades incluídas. Use STL se um programa não aceitar 3MF.

Para verificar antes que a peça está fechada, cabe na mesa da sua impressora e se apoia em uma face plana, use {{ui:Exportar}} › {{ui:Verificar para impressão 3D (STL ou 3MF)…}}: veja [Preparar uma peça para impressão 3D](topic:print-3d).

## Para outros programas de CAD: STEP

Escolha {{ui:Exportar}}, depois {{ui:STEP AP242 (sólido exato)}}. Ele grava a peça como um único sólido exato, em milímetros, girado para Z para cima. Faces redondas são gravadas como cilindros, cones, esferas e toros verdadeiros, com círculos verdadeiros para suas arestas, então o outro programa pode selecionar um furo como furo. Um corpo aberto a partir de um arquivo STEP mantém as faces planas, cilindros, cones, esferas e toros daquele arquivo, então eles também saem exatos. Faces sem tal superfície (a lateral de uma spline, uma rosca modelada, um corpo vindo de uma malha STL, OBJ ou 3MF, as splines de um arquivo STEP, faces varridas e reveladas) permanecem facetas planas no mesmo sólido, e a barra de status diz quantas são. A barra de status diz, por exemplo, "Exportado Flange.step (AP242, sólido exato, mm, Z para cima): 14 faces em suas superfícies verdadeiras (10 cilíndricas, 1 cônica, 0 esféricas, 0 toroidais), 0 arestas de curva ajustadas." Ele guarda somente o sólido: sem histórico, sem esboços, sem desenho. Se o outro programa lê somente AP214, escolha {{ui:STEP AP214 (sólido exato)}}: o mesmo sólido nesse esquema mais antigo.

O que é exato e o que não é:

- Faces planas, cilindros (furos, saliências, arredondamentos em arestas retas), cones (escareados, afunilamentos), esferas e toros são exatos, e também suas arestas retas, circulares e elípticas. A configuração **Curvas** não os altera.
- Onde duas faces redondas se cruzam (um furo perfurado através de um eixo), a aresta é uma curva suave ajustada às duas superfícies com precisão de 0,00001 mm; "arestas de curva ajustadas" as conta.
- Uma cavidade fechada dentro da peça é gravada como um vazio do sólido. Vários corpos separados são gravados como vários sólidos.
- Uma montagem ainda não é gravada como STEP exato: exporte cada peça.

Foi verificado relendo os arquivos no OpenCascade, que informa sólidos válidos com volumes calculados à mão. Ainda não foi aberto em todos os programas de CAD ou CAM; se algum recusar um arquivo, {{ui:STEP (facetado, kernel de malha)}} grava a mesma forma como faces planas (nos próprios eixos do PartCraft, Y para cima), e por favor nos informe por {{ui:Ajuda}} › {{ui:Relatar um problema}}.

Para usinagem, o ambiente Fabricação também grava o sólido exato nas próprias coordenadas de trabalho do setup: veja [Gerar trajetórias de ferramenta e G-code](topic:manufacture#step-exato-para-a-oficina).

## Para programas BIM: IFC com todas as propriedades

Escolha {{ui:Exportar}}, depois {{ui:IFC 4 (com todas as propriedades)}}, e escolha a {{ui:Versão do IFC}}: {{ui:IFC 4.3 (ADD2)}} ou {{ui:IFC4 (ADD2 TC1)}} (a última escolha fica destacada; o pacote de Variantes tem a mesma escolha). IFC 4.3 é gravado como IFC4, depois passado para 4.3 com cada valor verificado contra o esquema 4.3; a barra de status diz quantas observações a passagem gerou e mostra as primeiras. Ele grava a peça como um elemento IFC 4 para modelos de edifícios e de plantas industriais, com sua forma como triângulos (Z para cima, milímetros), e com o que o PartCraft sabe sobre ela como conjuntos de propriedades:

| Conjunto de propriedades | Contém |
|---|---|
| **PartCraft_Part** | Nome, material e sua densidade, a configuração ativa, quantos corpos; em uma montagem também o número e a descrição da peça |
| **PartCraft_Parameters** | Cada parâmetro da peça com seu valor; a expressão de uma fórmula e uma nota ficam na descrição da propriedade |
| **PartCraft_TitleBlock** | Os campos da legenda do desenho que você preencheu (título, número do desenho, revisão, empresa, desenhado, verificado e aprovado por, data, acabamento, tolerância geral) e o tamanho da folha |
| **Qto_BuildingElementProxyQuantities**, **PartCraft_Quantities** | Volume, área superficial, massa (com um material) e o tamanho total |

O material é anexado como material IFC, e o número do desenho é a etiqueta do elemento. Em uma montagem, cada peça é gravada uma vez como um tipo que contém suas propriedades, e cada cópia é posicionada onde a montagem a coloca, com seus próprios valores em **PartCraft_Instance**: seu nome, seu número de item na lista de materiais e se é a peça fixa.

## Para perfis de laser, jato d'água ou CNC: DXF

Dois tipos de DXF, na versão R12 (que todo programa de CAD e CAM abre) ou DXF 2000 ({{ui:DXF 2000}} no menu Exportar, que grava splines e polilinhas verdadeiras para programas mais novos; uma planificação tem seu próprio {{ui:Salvar DXF 2000}}):

### Um esboço

1. Selecione o esboço no histórico (ou tenha-o aberto).
2. Escolha {{ui:Exportar}}, depois {{ui:DXF do esboço ou da face plana}}. (O painel da direita do esboço também tem {{ui:Exportar como DXF}}.)

Você obtém `<peça> - <esboço>.dxf` nas próprias coordenadas do esboço: linhas, arcos e círculos verdadeiros na camada **PROFILE**, geometria de construção na **CONSTRUCTION**, pontos soltos na **POINTS**.

### Uma face plana do sólido

1. Clique em uma face plana na vista (por exemplo, o topo de uma placa com furos).
2. Escolha {{ui:Exportar face como DXF}} no painel da direita, ou {{ui:Exportar}}, depois {{ui:DXF do esboço ou da face plana}}.

Você obtém `<peça> - face.dxf`: o contorno da face e cada furo nela. Um furo redondo (um círculo inteiro onde um cilindro encontra a face: um furo perfurado, ou um furo de um arquivo STEP aberto) é gravado como círculo verdadeiro com o próprio centro e raio do furo. Todo outro contorno é uma polilinha fechada, e suas arestas arredondadas (cantos de arredondamento, rasgos, arcos) são suas facetas, então defina **Curvas** como Fina primeiro se a ferramenta de corte as segue de perto. A barra de status diz quantos contornos há, quantos são círculos verdadeiros e a área da face.

Se nem um esboço nem uma face plana estiver selecionado: "Abra ou selecione um esboço, ou escolha uma face plana, para exportar DXF."

## Um desenho

O desenho em PDF tem seu próprio passo a passo: [Fazer uma folha de desenho](topic:drawing-pdf).

## Formatos indisponíveis

glTF, OBJ, IGES e Parasolid não são exportados nesta versão. DWG é gravado somente pelo pacote de variantes, como uma folha de desenho: veja [Fazer um pacote de variantes a partir das suas configurações](topic:variant-pack). Veja [Formatos de arquivo](topic:file-formats).
