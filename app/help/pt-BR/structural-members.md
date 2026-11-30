---
title: Estruturas com perfis de aço
summary: Coloque perfis de aço ao longo das linhas de um ou mais esboços para fazer uma estrutura soldada: cantos em meia-esquadria, de topo ou recortados, barras cortadas para se encaixar onde se encontram, tampas de extremidade, cantoneiras e uma lista de corte com comprimentos e ângulos de extremidade.
keywords: elemento estrutural, estrutura, estrutura de aço, quadro, tubo, tubo quadrado, hss, rhs, shs, tubo, chs, perfil I largo, viga I, ipe, hea, heb, perfil U, upn, cantoneira, meia-esquadria, topo, recorte, tampa de extremidade, cantoneira de reforço, gusset, lista de corte
from: 81d105e4
---

Um **Perfil estrutural** coloca um perfil de aço ao longo de cada linha dos esboços que você escolher. Desenhe a estrutura como linhas (cada linha é um elemento), depois escolha o perfil: os elementos são construídos, seus cantos aparados e estendidos, e uma lista de corte diz qual o comprimento de cada peça e em que ângulo cortá-la.

## Fazer uma estrutura

1. Desenhe a estrutura como linhas em um esboço, por exemplo um retângulo no plano superior. Linhas marcadas como construção ficam de fora.
2. Com o esboço selecionado, escolha {{ui:Mais}} › {{ui:Perfil estrutural}}. Cada linha do esboço recebe um elemento.
3. No painel, escolha a **Família** e o **Tamanho** do perfil. As famílias são as tabelas AISC (W, S, C, L, tubos HSS, Tubo) e EN 10365 (IPE, HEA, HEB, UPN).

### Uma estrutura em 3D

Linhas de vários esboços formam uma só estrutura: um retângulo superior sobre um plano acima, e os pés esboçados em planos que ficam em pé, se encontram nas suas extremidades em 3D. Em **Ao longo das linhas de** no painel, marque cada esboço cujas linhas os elementos devem seguir. Extremidades que se encontram dentro de um micrômetro são unidas.

## Defina o perfil sobre a sua linha

- **Girar (°)** gira o perfil em torno da sua linha. Uma viga fica em pé com sua altura para cima (em um elemento vertical, sua altura aponta para a frente).
- **Sobre a linha** escolhe qual ponto do perfil fica sobre a linha: o centro, ou um canto, ou o meio de um lado do contorno do perfil. "Meio inferior" põe uma estrutura sobre o plano do esboço em vez de atravessá-lo.

## Cantos e junções

| Onde os elementos se encontram | O que acontece |
|---|---|
| Dois elementos ponta a ponta, **Cantos: Meia-esquadria** | Ambos são cortados no plano a meio caminho entre eles, como uma moldura de quadro |
| Dois elementos ponta a ponta, **Cantos: Topo** | O primeiro segue até a face distante do segundo; o segundo é cortado em esquadro na face próxima do primeiro |
| Dois elementos ponta a ponta, **Cantos: Recortado (cortado para encaixar)** | O primeiro segue até a face distante do segundo; o segundo é cortado segundo o contorno externo do primeiro, então, em um perfil aberto como uma viga larga ou um U, ele entra entre as abas |
| Um elemento termina no meio de outro (um T) | Ele é cortado para encaixar contra o contorno externo do outro elemento |
| Três ou mais terminam em um ponto | O primeiro segue em esquadro além dos outros; os outros são cortados para encaixar contra ele |

O primeiro elemento é aquele cuja linha vem primeiro: as linhas mantêm a ordem em que foram desenhadas, esboço por esboço, na ordem em que os esboços foram marcados.

## Tampas de extremidade e cantoneiras

- **Tampas de extremidade** fecham cada extremidade livre com uma placa do contorno do perfil, com a espessura que você definir, por fora da extremidade.
- **Cantoneiras** põem uma placa triangular em cada canto onde dois elementos se encontram em ângulo: **Tamanho da cantoneira** ao longo de cada elemento a partir do canto, **Espessura da cantoneira** através, centrada no plano do canto.

## A lista de corte

O painel lista cada peça, com peças idênticas agrupadas: o perfil, o comprimento (de ponta longa a ponta longa, como você marcaria para a serra), como cada extremidade é cortada (reta, um ângulo em relação ao esquadro, ou recortada para encaixar), e quais elementos elas são. Tampas de extremidade e cantoneiras são listadas com seus tamanhos. {{ui:Salvar a lista de corte (CSV)}} a salva para uma planilha.

Um elemento recortado para encaixar contra um tubo de cantos arredondados entra um pouco no raio do canto desse tubo, então o comprimento de ponta longa a ponta longa é alguns milímetros maior que a distância entre as faces.

## Limites

- Os elementos seguem somente linhas retas; arcos e splines no esboço ficam de fora.
- As junções são cortadas, não soldadas: nenhum cordão de solda é desenhado, e a estrutura é um sólido só.
- Os perfis são desenhados a partir das dimensões das tabelas: perfis W com o seu filete de raiz, perfis S e canais com abas paralelas, tubos com raios de canto; furos, preparações de extremidade e folgas de solda não são feitos por você.
- Perfis estruturais são construídos pelo kernel de malha. Com o kernel exato ativo (somente desenvolvedores), eles informam isso e não são construídos.
