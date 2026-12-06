---
title: Medir distâncias, ângulos e massa
summary: Clique em dois itens na vista para ver a distância mínima, o ângulo e ΔX ΔY ΔZ; leia o comprimento de uma aresta, o diâmetro de um furo, a área de uma face ou as coordenadas de um ponto; obtenha volume, massa, centro de massa e inércia de uma peça ou de uma montagem.
keywords: medir, medição, distância, distância mínima, ângulo, comprimento, raio, diâmetro, área, coordenadas, delta, inspecionar, propriedades de massa, massa, peso, centro de massa, inércia, momento de inércia, densidade, material
from: c4dd9c7c
---

**{{ui:Medir}}** funciona sobre o modelo em todos os ambientes (Projeto, Forma, Simulação, Generativo, Manufatura) e em uma montagem. Fica no menu {{ui:Vistas}} do grupo **Exibir**, ou pressione {{key:M}}. Um cartão abre sobre o canto superior esquerdo da vista.

## Medir um item

Clique em um vértice, uma aresta ou uma face. O cartão mostra:

- **Um ponto** (um vértice, o ponto médio de uma aresta ou o centro de um círculo): o seu X, Y, Z.
- **Uma aresta**: reta, circular ou curva, e o seu comprimento; para um círculo, também o raio, o diâmetro e o centro.
- **Uma face**: plana, cilindro, cone e assim por diante, e a sua área; a normal de uma face plana; o raio e o diâmetro de um cilindro (o tamanho de um furo). As áreas são das facetas que o kernel de malha constrói.
- **O corpo inteiro**: segure {{key:Shift}} e clique na peça. Você obtém o seu volume, área, massa e inércia (veja abaixo).

O ponteiro encaixa em vértices, pontos médios de arestas e centros de círculos a menos de 10 pixels; um pequeno ponto azul mostra o encaixe antes de você clicar. Para escolher o centro de um furo, aponte para o meio do furo; para escolher a sua borda (o círculo), aponte para a borda.

## Medir entre dois itens

Clique em um segundo item. O cartão acrescenta:

- **Distância mínima** e os dois pontos mais próximos, desenhados na vista com uma linha entre eles.
- **ΔX, ΔY, ΔZ** do primeiro ponto mais próximo ao segundo.
- **Ângulo** entre duas faces planas (entre as suas normais, 0–180°), entre duas arestas retas ou eixos (0–90°), ou entre uma aresta e uma face.
- **Folga entre os planos** para duas faces planas paralelas, **Centro a centro** para dois círculos ou furos, **Eixo a eixo** para dois furos ou cilindros paralelos.

Um terceiro clique inicia um novo par. {{key:Esc}} limpa as seleções; mais um {{key:Esc}} (ou {{ui:Fechar}}) fecha Medir. {{ui:Copiar}} coloca os resultados na área de transferência como texto separado por tabulações, pronto para colar em uma planilha.

### Quão exato é

O PartCraft constrói a peça com o kernel de malha, então as distâncias são calculadas sobre as facetas da malha e o cartão diz **aproximado: pelas facetas**: correto para faces planas e entre vértices, levemente impreciso para superfícies curvas. Uma configuração **Curvas** mais fina as aproxima. A medição exata sobre as superfícies verdadeiras precisa de um kernel exato: ainda não implementado nesta versão.

## Propriedades de massa

Escolha {{ui:Propriedades de massa}} no cartão ou no menu {{ui:Vistas}}. Em uma peça, escolha um **Material** no cartão (aço, alumínio, plásticos e outros, com as suas densidades habituais). Em uma montagem, cada peça usa o material definido nas suas propriedades (selecione a peça e depois **Material**), e o resultado vale para todas as peças juntas.

O cartão mostra massa, volume, área, centro de massa, o tensor de inércia (Ixx, Iyy, Izz e os produtos Ixy, Iyz, Ixz, em kg·mm², em torno do centro de massa, nos eixos do mundo) e os momentos principais. Sem material, mostra o mesmo valor por unidade de densidade (mm⁵) e nenhuma massa.

Os números são exatos para o sólido tesselado que o kernel de malha constrói (faces curvas como facetas), então uma peça redonda sai um pouco baixa, e o cartão informa isso. As densidades dos materiais são valores típicos de manuais; uma liga ou um grau real pode diferir em alguns por cento.

## Notas

Para deixar uma observação em uma face, em uma aresta ou em um canto em vez de ler um número, veja Notas na peça.

## Limites

- Os encaixes podem achar um ponto oculto atrás de outra geometria; verifique se o cartão mostra o que você quis medir.
- Medir é fechado quando você abre um esboço ou a folha de desenho, ou muda de ambiente.
