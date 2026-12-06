---
title: Exportar para impressão, STEP e DXF
summary: Exporte a peça como STL ou 3MF para impressão 3D, como sólido STEP exato para outros programas de CAD e CAM, e um esboço ou uma face plana como DXF para corte a laser e jato d'água.
keywords: exportar, salvar como, ifc, bim, conjuntos de propriedades, stl, 3mf, impressão 3D, fatiador, step, stp, brep, opencascade, step exato, b-rep, ap242, ap214, cam, oficina mecânica, fresamento, dxf, laser, jato d'água, cnc, padrão planificado, perfil, malha, facetado
from: 5ea83ae3
---

Exportações são cópias em outros formatos. Mantenha também o arquivo `.partcraft.json`: ele é o único que o PartCraft pode abrir novamente e editar.

Todas as exportações trabalham sobre a peça na tela, em milímetros. Em uma montagem, STL, 3MF, FBX, STEP e Desenho (PDF) exportam a montagem inteira: veja [Lista de peças, vistas explodidas e movimento manual de peças](topic:assembly-bom-explode). Para imprimir as peças de uma montagem, cada uma deitada na mesa, use {{ui:Peças para impressão (montagem na mesa)…}}: veja [Imprimir as peças de uma montagem](topic:print-assembly-parts). Se ainda não houver sólido: "Ainda não há sólido para exportar."

## Para impressão 3D: STL ou 3MF

1. Opcional: para superfícies redondas mais lisas, clique em um espaço vazio para não deixar nada selecionado e defina **Curvas** como **Fina (128 por volta)** ou **Muito fina (256 por volta)** no painel direito. STL e 3MF são sempre feitos de triângulos.
2. Escolha {{ui:Exportar}}, depois {{ui:STL, para impressão 3D}} ou {{ui:3MF, para impressão 3D}}.
3. O arquivo é baixado. A barra de status diz, por exemplo, "Exportado Part1.stl (binário, mm, Z para cima, 1536 triângulos)."

Os dois formatos são **Z para cima**, como as impressoras e os fatiadores esperam. O mundo do PartCraft é Y para cima, então a exportação gira a peça: o que aponta para cima no PartCraft (perpendicular ao plano Superior) aponta para cima no fatiador, e uma peça esboçada no plano Superior fica deitada sobre a mesa. Ajuste a orientação final no seu fatiador, se necessário.

O 3MF é um formato mais novo e menor, que os fatiadores leem com as unidades incluídas. Use STL se um programa não aceitar 3MF.

Para verificar antes se a peça é fechada, cabe na mesa da sua impressora e fica apoiada em uma face plana, use {{ui:Exportar}} › {{ui:Verificar para impressão 3D (STL ou 3MF)…}}: veja [Preparar uma peça para impressão 3D](topic:print-3d).

## Para animação e programas de jogos: FBX

Escolha {{ui:Exportar}} › {{ui:FBX, com materiais e nomes (.fbx)}}. O arquivo é baixado e a barra de status diz, por exemplo, "Exportado Part1.fbx (FBX binário 7.4, milímetros, Y para cima, 12 triângulos, com normais e um material)."

- O arquivo é **FBX 7.4 binário**, em milímetros com os números próprios do modelo, **Y para cima** como o PartCraft desenha. A unidade e o eixo para cima são gravados no arquivo, então um programa que converte para a sua própria unidade obtém o tamanho certo.
- Uma peça é um objeto nomeado com as suas normais (faces planas permanecem planas, as redondas são lisas; arestas vivas permanecem vivas) e um material com o nome do material da peça, em cinza-aço claro. A peça não tem coordenadas de textura, e o arquivo também não tem.
- Em uma montagem, ele exporta cada posicionamento como um objeto com o nome da instância, dentro de um objeto com o nome da montagem. Uma peça posicionada várias vezes é uma única forma compartilhada.

## Para outros programas de CAD: STEP

Escolha {{ui:Exportar}}, depois {{ui:STEP AP242 (sólido exato)}}. Ele grava a peça como um único sólido exato, em milímetros, girado para Z para cima. Faces redondas são gravadas como cilindros, cones, esferas e toros verdadeiros, com círculos verdadeiros nas arestas, para que o outro programa possa reconhecer um furo como furo. Um corpo aberto a partir de um arquivo STEP mantém as faces planas, cilindros, cones, esferas e toros desse arquivo, então eles também saem exatos. Faces sem essa superfície (a lateral de uma spline, uma rosca modelada, um corpo de malha STL, OBJ ou 3MF, uma spline de arquivo STEP, faces varridas e de revolução) permanecem como facetas planas no mesmo sólido, e a barra de status informa quantas. A barra de status diz, por exemplo, "Exportado Flange.step (AP242, sólido exato, mm, Z para cima): 14 faces em suas superfícies verdadeiras (10 cilíndricas, 1 cônica, 0 esférica, 0 toroidal), 0 curvas de aresta ajustadas." Ele contém apenas o sólido: sem histórico, sem esboços, sem desenho. Se o outro programa ler apenas AP214, escolha {{ui:STEP AP214 (sólido exato)}}: o mesmo sólido nesse esquema mais antigo.

O que é exato e o que não é:

- Faces planas, cilindros (furos, saliências, arredondamentos em arestas retas), cones (escareados, conicidades), esferas e toros são exatos, assim como as suas arestas retas, circulares e elípticas. A configuração **Curvas** não os altera.
- Onde duas faces redondas se cruzam (um furo perfurado através de um eixo), a aresta é uma curva suave ajustada às duas superfícies com precisão de 0.00001 mm; "curvas de aresta ajustadas" as conta.
- Uma cavidade fechada dentro da peça é gravada como um vazio do sólido. Vários corpos separados são gravados como vários sólidos.
- Uma montagem ainda não é gravada como STEP exato: exporte cada peça.

Foi verificado relendo os arquivos no OpenCascade, que informa sólidos válidos com os volumes calculados à mão. Ele ainda não foi aberto em todos os programas de CAD ou CAM; se algum recusar um arquivo, {{ui:STEP (facetado, kernel de malha)}} grava a mesma forma como faces planas (nos eixos próprios do PartCraft, Y para cima), e conte-nos pelo menu {{ui:Ajuda}} › {{ui:Relatar um problema}}.

Para usinagem, o ambiente {{ui:Manufatura}} também grava o sólido exato nas coordenadas de trabalho da própria preparação: veja [Criar trajetórias e G-code](topic:manufacture#exact-step-for-the-shop).

## Para programas baseados em OpenCASCADE: BREP

Escolha {{ui:Exportar}}, depois {{ui:BREP (OpenCASCADE B-rep)}}. Ele grava o mesmo sólido exato do STEP acima como o B-rep de texto próprio do OpenCASCADE (`.brep`), em milímetros, Z para cima, com as curvas em cada face e as costuras que esse formato exige. [Abrir e salvar um arquivo BREP do OpenCASCADE](topic:brep-files) explica o que ele contém e como difere do STEP.

## Para programas BIM: IFC com todas as propriedades

Escolha {{ui:Exportar}}, depois {{ui:IFC 4 (com todas as propriedades)}}, e selecione a {{ui:Versão do IFC}}: {{ui:IFC 4.3 (ADD2)}} ou {{ui:IFC4 (ADD2 TC1)}} (a última escolha fica destacada; o Pacote de variantes tem a mesma escolha). O IFC 4.3 é gravado como IFC4 e depois convertido para 4.3, com cada valor verificado contra o esquema 4.3; a barra de status informa quantas observações a conversão teve e mostra as primeiras. Ele grava a peça como um elemento IFC 4 para modelos de edificações e de plantas industriais, com a sua forma como triângulos (Z para cima, milímetros), e com o que o PartCraft sabe sobre ela como conjuntos de propriedades:

| Conjunto de propriedades | Contém |
|---|---|
| **PartCraft_Part** | Nome, material e a sua densidade, a configuração ativa, quantos corpos; em uma montagem também o número e a descrição da peça |
| **PartCraft_Parameters** | Cada parâmetro da peça com o seu valor; a expressão de uma fórmula e uma nota ficam na descrição da propriedade |
| **PartCraft_TitleBlock** | Os campos da legenda do desenho que você preencheu (título, número do desenho, revisão, empresa, desenhado, verificado e aprovado por, data, acabamento, tolerância geral) e o tamanho da folha |
| **Qto_BuildingElementProxyQuantities**, **PartCraft_Quantities** | Volume, área superficial, massa (com um material) e o tamanho total |

O material é anexado como material IFC, e o número do desenho é a etiqueta do elemento. Em uma montagem, cada peça é gravada uma vez como um tipo que contém as suas propriedades, e cada cópia é posicionada onde a montagem a coloca, com os seus próprios valores em **PartCraft_Instance**: o seu nome, o número do item na lista de materiais e se é a peça fixa.

## Para perfis de laser, jato d'água ou CNC: DXF

Dois tipos de DXF, na versão R12 (que todo programa de CAD e CAM abre) ou DXF 2000 ({{ui:DXF 2000}} no menu Exportar, que grava splines e polilinhas verdadeiras para programas mais novos; um padrão planificado tem o seu próprio {{ui:Salvar DXF 2000}}):

### Um esboço

1. Selecione o esboço no histórico (ou deixe-o aberto).
2. Escolha {{ui:Exportar}}, depois {{ui:DXF do esboço ou da face plana}}. (O painel direito do esboço também tem {{ui:Exportar como DXF}}.)

Você obtém `<peça> - <esboço>.dxf` nas coordenadas próprias do esboço: linhas, arcos e círculos verdadeiros na camada **PROFILE**, geometria de construção na **CONSTRUCTION**, pontos soltos na **POINTS**.

### Uma face plana do sólido

1. Clique em uma face plana na vista (por exemplo, a parte superior de uma chapa com furos).
2. Escolha {{ui:Exportar face como DXF}} no painel direito, ou {{ui:Exportar}}, depois {{ui:DXF do esboço ou da face plana}}.

Você obtém `<peça> - face.dxf`: o contorno da face e cada furo nela. Um furo redondo (um círculo inteiro onde um cilindro encontra a face: um furo perfurado, ou um furo de um arquivo STEP aberto) é gravado como um círculo verdadeiro com o centro e o raio do próprio furo. Cada outro contorno é uma polilinha fechada, e as suas arestas redondas (cantos arredondados, rasgos, arcos) são as suas facetas, então defina **Curvas** como Fina antes, se a ferramenta de corte as seguir de perto. A barra de status informa quantos contornos há, quantos deles são círculos verdadeiros e a área da face.

Se nem um esboço nem uma face plana estiver selecionado: "Abra ou selecione um esboço, ou escolha uma face plana, para exportar DXF."

## Um desenho

O desenho em PDF tem o seu próprio passo a passo: [Criar uma folha de desenho](topic:drawing-pdf).

## Formatos indisponíveis

glTF, OBJ, IGES e Parasolid não são exportados nesta versão. DWG é gravado apenas pelo pacote de variantes, como folha de desenho: veja [Criar um pacote de variantes a partir das suas configurações](topic:variant-pack). Veja [Formatos de arquivo](topic:file-formats).
